/* global URL, performance, TextEncoder */
/**
 * "Did you mean" for a search that found nothing (port of origin/agent/bunki-pillars-dict-srs, 82d04591d, near-miss.ts
 * and romaji.ts, rebuilt for today's search). The served app keeps the 70,890-entry index inside dictionary-worker.js,
 * so the near misses are found there: bounded Damerau–Levenshtein, a romaji query against romanised readings, a kana
 * query against readings, a kanji query against spellings; at most five; none for a query of one or two characters,
 * none when no word is close, none when the search found anything. The shipped worker runs here on the real index.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import { beforeAll, describe, expect, it } from 'vitest';

import { corridorDeclarations } from './corridor-declarations.mjs';
import {
  addArticleWordDetails,
  articleWordAt,
  articleWordRows,
  entryCredit,
  isArticleWord,
} from '../prototypes/corridor/modules/article-words.mjs';
import { READER_SENSE_OFFSETS } from '../prototypes/corridor/modules/reader-sense-boundaries.mjs';
import * as wordGuide from '../prototypes/corridor/modules/word-guide.mjs';

const corridor = new URL('../prototypes/corridor/', import.meta.url);
const read = (path) => readFileSync(new URL(path, corridor), 'utf8');

let worker;
let romaji;
beforeAll(async () => {
  let handler = null;
  const replies = [];
  worker = {
    replies,
    self: {
      addEventListener: (_type, fn) => {
        handler = fn;
      },
      postMessage: (message) => replies.push(message),
    },
    fetch: async (url) => {
      const text = readFileSync(fileURLToPath(url), 'utf8');
      return { ok: true, status: 200, text: async () => text };
    },
    performance,
    TextEncoder,
  };
  runInNewContext(read('dictionary-worker.js'), worker);
  worker.ask = async (type, payload) => {
    const id = replies.length + 1;
    await handler({ data: { id, generation: 1, type, ...payload } });
    const reply = replies.find((message) => message.id === id);
    if (!reply?.ok) throw new Error(reply?.error || 'no reply');
    return reply.result;
  };
  await worker.ask('init', {
    indexUrl: new URL('data/share_alike/dict-v2/index.json', corridor).href,
    coreUrl: new URL('data/share_alike/dict.json', corridor).href,
    articleWords: articleWordRows(),
  });
  const source = read('corridor.js');
  const start = source.indexOf('const ROMAJI = (() => {');
  const end = source.indexOf('\n})();\n', start);
  const box = {};
  runInNewContext(`${source.slice(start, end)}\n})();\nout = ROMAJI;`, box);
  romaji = box.out;
}, 60000);

/** The search context dictionarySearchContext builds (modules/dictionary.mjs), for the query kinds used here. */
function context(query) {
  const q = query.trim();
  const hasKanji = /[一-鿌]/u.test(q);
  const hasKana = /[぀-ゖァ-ヺ]/u.test(q);
  const qh = hasKana
    ? q.replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    : romaji(q);
  return {
    q,
    hasKanji,
    hasKana,
    qh,
    qk: null,
    ql: q.toLowerCase(),
    qn: hasKanji || hasKana ? '' : q.toLowerCase(),
    inflections: [],
  };
}
const search = (query) => worker.ask('search', { context: context(query), matchingCoreIds: [] });

/** The spellings a query can be built from, as the shipped search asks for them (modules/dictionary.mjs
 * dictionaryInflectionCandidates, cut from the module and run as it is). */
let inflectionCandidates;
beforeAll(() => {
  const source = read('modules/dictionary.mjs');
  const from = source.indexOf('let INFLECTION_ROWS = null;');
  const to = source.indexOf('function dictionarySearchContext(query) {');
  if (from < 0 || to < from)
    throw new Error('the inflection rules moved in modules/dictionary.mjs');
  const corridorSource = read('corridor.js');
  const rowAt = corridorSource.indexOf('const GODAN_ROW = {');
  const rowEnd = corridorSource.indexOf('};', rowAt);
  if (rowAt < 0 || rowEnd < 0) throw new Error('GODAN_ROW moved in corridor.js');
  const box = {
    kataToHira: (text) =>
      String(text).replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)),
  };
  runInNewContext(
    `${corridorSource.slice(rowAt, rowEnd + 2)}\n${source.slice(from, to)}\nout = dictionaryInflectionCandidates;`,
    box,
  );
  inflectionCandidates = box.out;
});

/** M12 (his words, 2026-10-28: "出しかねません and there is no way to look it up"): a conjugated or compound form
 * typed into the search reaches the entries it is built from, by rule — polite, negative, past, passive, causative,
 * potential, conditional, volitional, te-form chains, and a verb after a stem (かねる, 切る, 過ぎる, 始める...). */
describe('a conjugated or compound form reaches the entries it is built from', () => {
  const cases = [
    ['出しかねません', '出す', '兼ねる'],
    ['分かりかねます', '分かる', '兼ねる'],
    ['言いかねない', '言う', '兼ねる'],
    ['食べました', '食べる'],
    ['しませんでした', 'する'],
    ['書かなかった', '書く'],
    ['来なかった', '来る'],
    ['高かった', '高い'],
    ['高くない', '高い'],
    ['飲みたくなかった', '飲む'],
    ['行った', '行く'],
    ['読んで', '読む'],
    ['遊んだら', '遊ぶ'],
    ['書かれました', '書く'],
    ['行かせる', '行く'],
    ['食べさせられた', '食べる'],
    ['勉強させられた', '勉強'],
    ['死なせた', '死ぬ'],
    ['読めます', '読む'],
    ['泳げば', '泳ぐ'],
    ['帰ろう', '帰る'],
    ['待ってください', '待つ'],
    ['読んでしまいました', '読む'],
    ['食べちゃった', '食べる'],
    ['見ていませんでした', '見る'],
    ['書いておきました', '書く'],
    ['読み切った', '読む', '切る'],
    ['食べ過ぎました', '食べる', '過ぎる'],
    ['書き始めます', '書く', '始める'],
    ['使い続けている', '使う', '続ける'],
    ['忘れかけていた', '忘れる', '掛ける'],
    ['走り出した', '走る', '出す'],
    ['読みやすかった', '読む', '易い'],
    // since M12's article entries (2026-12-25) 住みつく is a word of its own (1334020 住み着く), so the search opens it
    ['住みつく', '住みつく'],
    ['タイアップします', 'タイアップ'],
  ];
  it('at least twenty forms of different kinds, each with its words', () => {
    expect(cases.length).toBeGreaterThanOrEqual(20);
  });
  it.each(cases)('%s finds %s', async (query, ...words) => {
    const result = await worker.ask('search', {
      context: { ...context(query), inflections: inflectionCandidates(query) },
      matchingCoreIds: [],
    });
    const found = result.results.map((item) => item.result.w);
    for (const word of words) expect(found).toContain(word);
    // every row it offers is a real entry the main thread can open by its sequence
    const families = new Map(result.formRows);
    for (const item of result.results)
      expect(families.get(item.result.id)?.some((row) => row[0] === item.result.seq)).toBe(true);
  });
  it('a plain word or a short query proposes nothing it is not', () => {
    expect(inflectionCandidates('')).toEqual([]);
    expect(inflectionCandidates('jikan')).toEqual([]);
    expect(inflectionCandidates('日本')).toEqual([]);
    expect(inflectionCandidates('ます')).toEqual([]);
  });
});

describe('near misses for a search that found nothing', () => {
  it('the index is the full one', () => {
    expect(JSON.parse(read('data/share_alike/dict-v2/index.json')).entries.length).toBe(70890);
  });

  it('jikna (jikan, two letters swapped) offers 時間 first, at most five, each a full result row', async () => {
    const result = await search('jikna');
    expect(result.results).toEqual([]);
    expect(result.nearMisses.length).toBeGreaterThan(0);
    expect(result.nearMisses.length).toBeLessThanOrEqual(5);
    expect(result.nearMisses[0].result).toMatchObject({ t: 'word', w: '時間', r: 'じかん' });
    for (const item of result.nearMisses) {
      expect(item.result).toEqual(
        expect.objectContaining({
          t: 'word',
          seq: expect.any(String),
          w: expect.any(String),
          r: expect.any(String),
          g: expect.any(String),
        }),
      );
      expect(item.distance).toBeLessThanOrEqual(1);
    }
    // the main thread opens each row by its sequence: every near row's family travels with the reply
    const families = new Map(result.formRows);
    for (const item of result.nearMisses)
      expect(families.get(item.result.id)?.some((row) => row[0] === item.result.seq)).toBe(true);
  });

  it('a kana typo (としよかん for としょかん) offers 図書館', async () => {
    const result = await search('としよかん');
    expect(result.results).toEqual([]);
    expect(result.nearMisses.map((item) => item.result.w)).toContain('図書館');
  });

  it('a conjugated query is no near miss: 出しかねません finds its words, so nothing is offered in their place', async () => {
    const query = '出しかねません';
    const result = await worker.ask('search', {
      context: { ...context(query), inflections: inflectionCandidates(query) },
      matchingCoreIds: [],
    });
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.nearMisses).toEqual([]);
  });

  it('nothing for a one- or two-character query, nothing when no word is close, nothing when the search found words', async () => {
    expect(worker.nearMisses(context('x'))).toEqual([]);
    expect(worker.nearMisses(context('jk'))).toEqual([]);
    const far = await search('zqxwvzq');
    expect(far.results).toEqual([]);
    expect(far.nearMisses).toEqual([]);
    const found = await search('jikan');
    expect(found.results.length).toBeGreaterThan(0);
    expect(found.nearMisses).toEqual([]);
  });
});

/** M12 (2026-12-25, 12-26): the words the shelf's articles print that the pinned JMdict holds, but the base selection
 * (common, kana-only, top-151 kanji) leaves out, ship by the article-entries path as full entries: in the index under
 * the spelling and reading the receipt reads, in the shard with every sense, and found by the shipped search. */
describe('every article entry ships as a full entry', () => {
  const listed = JSON.parse(
    readFileSync(
      new URL('../prototypes/corridor/tools/dictionary-v2-article-entries.json', import.meta.url),
      'utf8',
    ),
  ).entries;
  const index = JSON.parse(read('data/share_alike/dict-v2/index.json'));
  const rows = new Map(index.entries.map((row) => [row[0], row]));
  const shardOf = (seq) => {
    let hash = index.sharding.offsetBasis;
    for (const char of seq) hash = Math.imul(hash ^ char.charCodeAt(0), index.sharding.prime) >>> 0;
    return (hash & (index.shardCount - 1)).toString(16).padStart(2, '0');
  };
  const shards = new Map();
  const shard = (name) => {
    if (!shards.has(name))
      shards.set(
        name,
        new Map(
          JSON.parse(read(`data/share_alike/dict-v2/${name}.json`)).entries.map((e) => [e[0], e]),
        ),
      );
    return shards.get(name);
  };

  it('894 listed entries, the 709 of M12 among them, each once', () => {
    expect(listed.length).toBe(894);
    expect(new Set(listed.map((entry) => entry.seq)).size).toBe(894);
    expect(index.counts.selectedAdditionalArticleEntries).toBe(894);
  });
  it('each is in the index under its own spelling and reading', () => {
    const missing = listed.filter(({ seq, spelling, reading }) => {
      const row = rows.get(seq);
      return !row || ![...row[4], ...row[5]].includes(spelling) || !row[5].includes(reading);
    });
    expect(missing.map(({ seq, spelling }) => `${seq} ${spelling}`)).toEqual([]);
  });
  it('each has its full entry in its shard: forms, senses and the glosses the index lists', () => {
    const thin = listed.filter(({ seq }) => {
      const entry = shard(shardOf(seq)).get(seq);
      const glosses = entry?.[3].flatMap((sense) => sense[10].map(([text]) => text));
      return (
        !entry || !entry[3].length || JSON.stringify(glosses) !== JSON.stringify(rows.get(seq)?.[6])
      );
    });
    expect(thin.map(({ seq, spelling }) => `${seq} ${spelling}`)).toEqual([]);
  });
  // the worker scans the whole index for each query (about 65 ms here), so it is asked for every twentieth entry
  it('the shipped search finds them by the form the article prints (every twentieth entry)', async () => {
    const lost = [];
    for (const { seq, spelling } of listed.filter((_, i) => i % 20 === 0)) {
      const result = await search(spelling);
      if (!result.results.some((item) => item.result.seq === seq)) lost.push(`${seq} ${spelling}`);
    }
    expect(lost).toEqual([]);
  }, 30000);
});

/** A form the dictionary does not list opens the word it belongs to: a verb's potential form (書ける), a spelling only the
 * text uses (受売), a word the tokenizer cut in pieces (探照|灯). The reader's own functions run over the real articles. */
describe('a form the dictionary does not list opens the word it belongs to', () => {
  const S = 'data/share_alike/';
  const json = (path) => JSON.parse(read(path));
  const ownRows = articleWordRows();
  const entries = [...json(`${S}dict-v2/index.json`).entries, ...ownRows];
  const byForm = new Map();
  for (const row of entries)
    for (const form of new Set([row[1], ...row[4], ...row[5]])) {
      if (!byForm.has(form)) byForm.set(form, []);
      byForm.get(form).push(row);
    }
  const details = new Map();
  for (let shard = 0; shard < 16; shard += 1)
    for (const entry of json(`${S}dict-v2/${shard.toString(16).padStart(2, '0')}.json`).entries)
      details.set(String(entry[0]), entry);
  addArticleWordDetails(details);
  const answered = { has: () => true, add: () => {} };
  const env = {
    D: {
      dict: json(`${S}dict.json`).words,
      words: json(`${S}words.json`).words,
      kanji: {},
      passages: [],
      dictionaryMode: 'worker',
      dictionaryIndex: { entries, shardCount: 16 },
      dictionaryBySeq: new Map(entries.map((row) => [String(row[0]), row])),
      dictionaryByForm: { has: () => true, get: (form) => byForm.get(form) || [] },
      dictionaryCompleteForms: answered,
      dictionaryDetails: details,
      senseSidecar: json('data/articles/senses.json').articles,
    },
    TOKEN_CONTEXT: new WeakMap(),
    READER_SENSE_OFFSETS,
    readerStudyNote: () => null,
    articleWordAt,
    ...wordGuide,
  };
  const words = (text) => text.trim().split(/\s+/u);
  const source = [
    corridorDeclarations(
      'corridor.js',
      words(`boxLeadGloss kataToHira KATA_TO_HIRA_OFFSET READER_KANA GODAN_ROW LEMMA_ONBIN LEMMA_NIDAN readerReadingFits
        WRITTEN_GLOSS_INDEX writtenGlosses dictionaryReadingSummaries dictionaryRowBySeq TE_FORM_AUXILIARY TE_FORM_NOTE
        SOUND_PLAIN SOUND_VOICED markSenseContext markTeFormAuxiliaries senseLed senseGlosses senseWeekdayBracket
        SENSE_CLASS LOOKUP_HELPER_POS SENSE_LATE SENSE_WEEKDAY SENSE_NUMBER SENSE_NUMBER_WORD SENSE_MUST_NOT
        SENSE_MUST_END senseNumberBefore`),
    ),
    corridorDeclarations(
      'modules/dictionary.mjs',
      words(`lookup entryFactsFor dictionaryRowsForForm dictionaryReadingSupportsForm dictionarySummaryFor readingAsksIndex
        readyTokenReading readingForm kanaIru teFormAnswer teFormSenseGlosses teFormRecord dictionaryAnsweredForm
        readingTokenEntry tokenReading lemmaReading lemmaTakesForm dictionaryRowsReadAs narrowLemmaEntries kanjiReadingsOf
        soundChangeReadings soundChangeDoor OTHER_SPELLINGS otherLemmas alternateLemmaDoor READER_COMPOUND_POS
        readerCompoundEnd readerJoinedToken readerRenderedTokens glossaryCrossRefPlan senseNeighbours readerDoorLead
        senseRecord sidecarSense senseNegation senseChoice senseDoor senseIsQuick CUT_WORDS senseExpression senseMustRun
        senseSpelledReading dictionaryShardId dictionaryShardNumber`),
    ),
    corridorDeclarations('modules/capture.mjs', words('readerQuickRecord readerQuickRecordAsRead')),
    `return { markSenseContext, readerRenderedTokens, glossaryCrossRefPlan, readingTokenEntry, senseDoor, senseRecord, readerDoorLead,
      lookup, OTHER_SPELLINGS, CUT_WORDS, otherLemmas };`,
  ].join('\n');
  const reader = new Function(...Object.keys(env), source)(...Object.values(env));
  const files = new Map(json('data/articles/index.json').articles.map((row) => [row.id, row.file]));
  const pressed = new Map();
  /** What a tap on token `at` of an article opens: the word's label, its reading and its first meaning. */
  const press = (id, at) => open(id, at).slice(0, 4);
  const open = (id, at) => {
    if (!pressed.has(id)) {
      const passage = { ...json(`data/articles/${files.get(id)}`), id };
      reader.markSenseContext(passage.tokens, id);
      pressed.set(id, reader.readerRenderedTokens(passage, reader.glossaryCrossRefPlan(passage)));
    }
    const token = pressed
      .get(id)
      .find((row) => row.index <= at && at <= (row.token.readerSourceEnd ?? row.index)).token;
    const door = reader.senseDoor(token, reader.readingTokenEntry(token));
    const record = reader.lookup(door.b, door.seq ?? null, door.r);
    return [
      token.s,
      door.b,
      door.r,
      reader.senseRecord(record, door.sense)?.m?.[0] || '',
      door.seq,
    ];
  };

  it('article phrases keep the attested sense from the inline gloss through the saved reference', () => {
    const fixtures = json('tools/reader-english-rung-expectations.json').entries;
    const words = ['先生', 'まだ', '神宮', '願い', '以下', '画面', '古典', '水'];
    const rows = fixtures.filter((row) => row.usage === 'native' && words.includes(row.surface));
    expect(rows.map((row) => row.surface).sort()).toEqual(words.sort());
    for (const row of rows) {
      const { id, occurrenceIndex, surface, sourceReading, english, dictionary } = row;
      const { tokens } = json(`data/articles/${files.get(id)}`);
      reader.markSenseContext(tokens, id);
      const token = tokens[occurrenceIndex];
      const door = reader.senseDoor(token, reader.readingTokenEntry(token));
      expect(reader.readerDoorLead(door, token), surface).toBe(english);
      const ref = wordGuide.wordSenseRef(door.sense);
      expect(ref).toEqual({ seq: dictionary.seq, k: dictionary.senseIndex });
      const node = { id: surface, sense: ref };
      expect(wordGuide.wordSenseLead(node, surface, sourceReading, [details.get(ref.seq)])).toBe(
        english,
      );
      expect(press(id, occurrenceIndex)).toEqual([surface, surface, sourceReading, english]);
    }
  });

  it('article hints leave generic senses, explicit annotations and other readings intact', () => {
    const resolve = (id, at, mutate, side) => {
      const { tokens } = json(`data/articles/${files.get(id)}`);
      mutate(tokens, at);
      const passage = 'phrase-control';
      if (side) env.D.senseSidecar[passage] = { [at]: side };
      try {
        reader.markSenseContext(tokens, passage);
        const token = tokens[at];
        return reader.senseDoor(token, reader.readingTokenEntry(token)).sense;
      } finally {
        delete env.D.senseSidecar[passage];
      }
    };
    const teacher = 'bunki-graded-n3-hidden-deity';
    expect(
      resolve(teacher, 1, (t) => {
        t[2].s = 'は';
      }).k,
    ).toBe(0);
    expect(
      resolve(teacher, 1, (t) => {
        t[1].r = 'せんしょう';
      }),
    ).toBeUndefined();
    expect(resolve(teacher, 1, () => {}, ['1387990', 0, 'explicit']).why).toEqual([
      'sidecar:explicit',
    ]);
    expect(
      resolve('bunki-graded-n3-thanks-before-help', 1, (t) => {
        t[7].s = 'た';
      }).k,
    ).toBe(0);
    expect(
      resolve('bunki-essay-n2-feel-jingu-musubi', 1, (t) => {
        t[0].s = '明治';
      }).k,
    ).toBe(0);
    expect(
      resolve('bunki-essay-n2-thanks-first', 1, (t) => {
        t[0].s = '強い';
      }).k,
    ).toBe(0);
    expect(
      resolve('bunki-essay-n1-prayer-reality', 0, (t) => {
        t[1].s = 'の';
      }).k,
    ).toBe(0);
  });

  it('a potential form opens its verb, in the sense the sentence uses', () => {
    expect(press('bunki-essay-n2-handwriting', 144)).toEqual([
      '書ける',
      '書く',
      'かく',
      'to write',
    ]);
    expect(press('wikinews:42478', 86)).toEqual(['打て', '打つ', 'うつ', 'to hit']);
    expect(press('aozora:049966-1', 837)).toEqual(['過せる', '過す', 'すごす', 'to spend (time)']);
    expect(press('bunki-read-n1-optogenetics-nobel', 699)).toEqual([
      '呼び起こせる',
      '呼び起こす',
      'よびおこす',
      'to call (to mind)',
    ]);
    expect(press('bunki-read-n2-kokugo-survey', 504).slice(0, 3)).toEqual(['来れ', '来る', 'くる']);
  });

  it('a spelling only the text uses opens the dictionary’s, and a word cut in pieces opens whole from every piece', () => {
    expect(press('wikinews:45089', 305)).toEqual(['対じ', '対峙', 'たいじ', 'confrontation']);
    expect(press('aozora:000772-1', 983).slice(0, 3)).toEqual(['受売', '受け売り', 'うけうり']);
    expect(press('aozora:000772-1', 77)).toEqual([
      '探照',
      '探照灯',
      'たんしょうとう',
      'searchlight',
    ]);
    for (const at of [181, 182, 183])
      expect(press('mhlw:stf-newpage_76095', at).slice(1)).toEqual([
        '割増賃金',
        'わりましちんぎん',
        'extra pay',
      ]);
    // 庶民ニ至ル: 至る "to reach", never the 至り "utmost" the word list has for 至
    expect(press('real-gokajo', 66).slice(1, 3)).toEqual(['至る', 'いたる']);
    // ジャイナ|教|徒: the first piece names the faith, and 教徒 stays the word it is
    expect(press('bunki-read-n2-kobe-jain', 465).slice(0, 2)).toEqual(['ジャイナ', 'ジャイナ教']);
    expect(press('bunki-read-n2-kobe-jain', 466).slice(0, 2)).toEqual(['教徒', '教徒']);
  });

  it('every listed spelling and every cut word names an entry with that spelling and reading, in a sense it has', () => {
    const wrong = [];
    const named = (form, reading, seq, k = 0) => {
      const rows = (byForm.get(form) || []).filter(
        (row) => (!seq || String(row[0]) === seq) && row[5].includes(reading),
      );
      const core = env.D.dict[form];
      if (
        seq ? rows.length !== 1 || !details.get(seq)?.[3][k] : !rows.length && core?.r !== reading
      )
        wrong.push(`${form} ${reading}`);
    };
    for (const [form, reading, seq, k] of Object.values(reader.OTHER_SPELLINGS))
      named(form, reading, seq, k);
    for (const [pieces, reading, seq] of reader.CUT_WORDS) named(pieces.join(''), reading, seq);
    expect(wrong).toEqual([]);
  });

  it('leaves alone a form the word list explains, a study card’s word, and a piece of a name', () => {
    expect(reader.otherLemmas({ b: '作れる', r: 'つくれる', p: '動詞' })).toEqual([]);
    expect(reader.otherLemmas({ b: '欠かせる', r: 'かかせる', k: '語' })).toEqual([]);
    expect(reader.otherLemmas({ b: '呼子', r: 'よぶこ', p: '名詞' })).toEqual([]);
  });

  /** The entry behind a tap: one the tap names, or one listed under its word. */
  const entryBehind = ([, form, , , seq]) => Boolean(seq || env.D.dict[form] || byForm.has(form));

  // M12: "Any tapped word, conjugated forms included, opens a full dictionary entry"
  it('every content word of every article opens an entry', () => {
    const content = /^(?:名詞|動詞|形容詞|副詞|形状詞|連体詞)/u;
    const known = (form) =>
      env.D.dict[form] || (byForm.get(form) || []).some((row) => !isArticleWord(row[0]));
    let asked = 0;
    const nothing = [];
    for (const [id, file] of files) {
      json(`data/articles/${file}`).tokens.forEach((token, at) => {
        if (!content.test(token.p || '') || token.c === false || !token.b || known(token.b)) return;
        if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(token.s)) return;
        asked += 1;
        if (!entryBehind(open(id, at))) nothing.push(`${id} ${at} ${token.s}`);
      });
    }
    expect(asked).toBeGreaterThan(200);
    expect(nothing).toEqual([]);
  }, 60000);

  it('a name or a new word in pieces opens whole from every piece, and a form with two readings by its reading', () => {
    const at = (id, run) => {
      const { tokens } = json(`data/articles/${files.get(id)}`);
      return tokens.findIndex((_, i) => run.every((piece, k) => tokens[i + k]?.s === piece));
    };
    const dome = at('wikinews:1403', ['フレー', 'デ', 'フォート', '・', 'ドーム']);
    for (const piece of [0, 2, 4])
      expect(press('wikinews:1403', dome + piece)[1]).toBe('フレーデフォート・ドーム');
    // 行って is 行く or 行う: ごん狐 has the one, a ministry's page the other
    expect(press('aozora:000628', at('aozora:000628', ['行っ', 'て']))[1]).toBe('行く');
    expect(articleWordAt({ s: '行っ', r: 'おこなっ' }, { at: () => null })?.b).toBe('行う');
    expect(articleWordAt({ s: '行っ', r: 'いっ' }, { at: () => null })).toBe(null);
    // a particle inside the name keeps its own card
    expect(articleWordAt({ s: 'デ', p: '助詞' }, { at: () => null })).toBe(null);
  });

  it('嗅がす opens its own entry, to let someone smell, and not 嗅ぐ, to smell', () => {
    // aozora:053224-1: 土の香を嗅がして, he lets the cat smell the earth
    const at = json(`data/articles/${files.get('aozora:053224-1')}`).tokens.findIndex(
      ({ s }) => s === '嗅がし',
    );
    const [, form, reading, , seq] = press('aozora:053224-1', at);
    const row = byForm.get(form).find((one) => !seq || one[0] === seq);
    expect([form, reading, row[6]]).toEqual(['嗅がす', 'かがす', ['to let (someone) smell']]);
  });

  it('the added entries are whole, numbered above JMdict’s, and repeat none of its words', () => {
    const wrong = [];
    let last = 90000000;
    for (const row of ownRows) {
      const detail = details.get(row[0]);
      const glosses = detail[3].flatMap((sense) => sense[10].map(([text]) => text));
      const twin = (byForm.get(row[1]) || []).find(
        (other) => !isArticleWord(other[0]) && other[5].includes(row[2]),
      );
      if (!isArticleWord(row[0]) || Number(row[0]) <= last) wrong.push(`${row[0]} number`);
      if (
        JSON.stringify(glosses) !== JSON.stringify(row[6]) ||
        !glosses.every((text) => /\S/u.test(text))
      )
        wrong.push(`${row[1]} meanings`);
      if (glosses.some((text) => text.split('(').length !== text.split(')').length))
        wrong.push(`${row[1]} a meaning cut in two`);
      if (!detail[3].every((sense) => sense[0].length && sense[0].every(Boolean)))
        wrong.push(`${row[1]} part of speech`);
      if (!row[5].every((kana) => /^[\p{Script=Hiragana}\p{Script=Katakana}ー・＝]+$/u.test(kana)))
        wrong.push(`${row[1]} reading`);
      if (twin && row[1] !== 'ごん') wrong.push(`${row[1]} is JMdict ${twin[0]}`);
      for (const [see] of detail[3].flatMap((sense) => sense[3]))
        if (!env.D.dict[see] && !byForm.has(see))
          wrong.push(`${row[1]} points at ${see}, which opens nothing`);
      last = Number(row[0]);
    }
    expect(wrong).toEqual([]);
    expect(ownRows.length).toBeGreaterThan(200);
  });

  it('the shipped search finds an added entry by its spelling and by its reading', async () => {
    for (const query of ['フレーデフォート・ドーム', '習近平', 'しゅうきんぺい']) {
      const { results } = await search(query);
      expect(
        results.some((item) => isArticleWord(item.result.seq)),
        query,
      ).toBe(true);
    }
  }, 30000);

  it('says once who wrote an added entry, and credits JMdict only for JMdict’s', () => {
    const el = (tag, className, text = '') => ({
      tag,
      className,
      textContent: text,
      append(...parts) {
        for (const part of parts) this.textContent += part.textContent ?? part;
      },
    });
    const tx = (_ja, en) => en;
    globalThis.document = { createTextNode: (text) => ({ textContent: text }) };
    try {
      expect(entryCredit([details.get(ownRows[0][0])], { el, tx }).textContent).toBe(
        'Entry: Bunki',
      );
      expect(entryCredit([details.get('1589060')], { el, tx }).textContent).toBe(
        'JMdict · EDRDG · CC BY-SA 4.0',
      );
    } finally {
      delete globalThis.document;
    }
  });
});
