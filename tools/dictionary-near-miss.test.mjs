/* global URL, performance, TextEncoder */
/**
 * "Did you mean" for a search that found nothing (port of origin/agent/bunki-pillars-dict-srs, 82d04591d, near-miss.ts
 * and romaji.ts, rebuilt for today's search). The served app keeps the 70,865-entry index inside dictionary-worker.js,
 * so the near misses are found there: bounded Damerau–Levenshtein, a romaji query against romanised readings, a kana
 * query against readings, a kanji query against spellings; at most five; none for a query of one or two characters,
 * none when no word is close, none when the search found anything. The shipped worker runs here on the real index.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import { beforeAll, describe, expect, it } from 'vitest';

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
    expect(JSON.parse(read('data/share_alike/dict-v2/index.json')).entries.length).toBe(70865);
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

/** M12 (2026-12-25): the words the shelf's articles print that the pinned JMdict holds, but the base selection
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

  it('869 listed entries, the 684 of M12 among them, each once', () => {
    expect(listed.length).toBe(869);
    expect(new Set(listed.map((entry) => entry.seq)).size).toBe(869);
    expect(index.counts.selectedAdditionalArticleEntries).toBe(869);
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
