import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { test } from 'vitest';
import { addArticleWordDetails } from '../prototypes/corridor/modules/article-words.mjs';
import {
  EXAMPLE_MANIFEST_SHA256,
  exampleIndexShard,
  readExampleIndex,
  readExampleManifest,
} from '../prototypes/corridor/modules/example-evidence.mjs';
import { shelfArticleMaterial } from '../prototypes/corridor/modules/shelf-evidence.mjs';
import { entryFacts, rowMeansEntry } from '../prototypes/corridor/modules/word-guide.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { readerPlaces } from './reader-places.mjs';

const data = (file) =>
  JSON.parse(readFileSync(new URL('data/' + file + '.json', CORRIDOR), 'utf8'));
const index = data('share_alike/dict-v2/index');
const dict = data('share_alike/dict').words;
const terms = new Set([
  '履く',
  '入る',
  'ならう',
  'とける',
  '習う',
  '下手',
  '一日',
  '緩い',
  '開く',
  '市場',
  '辛い',
  '来る',
  'えっと',
  '歩く',
  '押える',
  '代る',
  '或',
  '引きかえす',
  'こと',
  'あい',
  '首',
  '比',
  '才',
  '器械',
  '現す',
  '問',
  '因る',
  '貼る',
  'ＢＧＭ',
  'ＣＭ',
  '留まる',
  '穏和',
  '祖',
  '槽',
  'ええ',
  '安定',
  '器用',
  '規則',
  'ぶどう',
  'そう',
  'よう',
  '結婚',
  '思い切る',
  '一心',
  '全体',
  '願う',
  'たまる',
  '自動車',
  '節約',
]);
const byForm = new Map([...terms].map((k) => [k, []]));
const bySeq = new Map();
for (const row of index.entries) {
  for (const form of new Set([row[1], ...row[4], ...row[5]])) {
    if (byForm.has(form)) {
      byForm.get(form).push(row);
      bySeq.set(String(row[0]), row);
    }
  }
}
const D = {
  dict,
  dictionaryIndex: index,
  dictionaryMode: 'main',
  dictionaryByForm: byForm,
  dictionaryCompleteForms: terms,
  dictionaryBySeq: bySeq,
  dictionaryDetails: new Map(),
  exampleBank: new Map(),
  passages: [],
};
const S = {};
// The older tests here have no reader beside them: a place is what its token says (its tag, spelling, reading, sense).
// The tests of the word at a place, further down, run the reader itself.
const env = {
  D,
  S,
  learnerSourceLabel: (p) => p.id,
  isBareReading: () => false,
  readingToken: (token) => token,
  glossaryCrossRefPlan: () => null,
};
const api = runInNewContext(
  [
    corridorDeclarations('corridor.js', [
      'KATA_TO_HIRA_OFFSET',
      'GLOSS_MESSY',
      'GLOSS_LEAD',
      'READER_KANA',
      'LEMMA_ONBIN',
      'LEMMA_NIDAN',
      'GODAN_ROW',
      'kataToHira',
      'inflateExampleToken',
      'ownSentenceExample',
      'dictionaryReadingSummaries',
      'dictionaryRowBySeq',
      'readerReadingFits',
      'articleEnglish',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'normalizeGloss',
      'dictionaryReadingSupportsForm',
      'dictionaryCoreMatch',
      'dictionaryRowsForForm',
      'dictionaryRowsFor',
      'dictionaryDetailRowsFor',
      'exampleKanji',
      'exampleReadingStem',
      'exampleSenseKey',
      'exampleOwnRows',
      'exampleIdentity',
      'exampleTokenIsWord',
      'exampleHoldsWord',
      'bankExamplesFor',
      'findExamples',
      'wordExamples',
      'lemmaTakesForm',
      'lemmaReading',
      'tokenReading',
      'readerTokenAt',
      'readerJoinedToken',
      'exampleOrder',
      'wordStandsAt',
      'READER_COMPOUND_POS',
      'readerCompoundEnd',
      'readerRenderedTokens',
    ]),
    '({inflateExampleToken,exampleIdentity,exampleTokenIsWord,bankExamplesFor,wordExamples,exampleOrder,ownSentenceExample})',
  ].join('\n'),
  env,
);
const bank = (file) => data('proprietary_safe/examples/' + file);
const manifest = bank('manifest');
const ids = {};
const sentences = [];
for (let i = 0; i < manifest.sharding.indexShards; i++)
  Object.assign(ids, bank('ex-' + String(i).padStart(2, '0')));
for (let i = 0; i < manifest.sharding.sentenceShards; i++)
  sentences.push(...bank('s-' + String(i).padStart(2, '0')));
for (const term of terms) {
  const examples = (ids[term] || []).flatMap((sid) => {
    const [ts, en, src, flag] = sentences[sid];
    if (!en || flag === 'x' || flag === 'w') return [];
    const late =
      Number(manifest.sources[src].name.startsWith('ja.wikinews')) + (flag === 'g' ? 4 : 0);
    return [Object.freeze({ sid, en, tokens: ts.map(api.inflateExampleToken), late, bank: true })];
  });
  D.exampleBank.set(term, Object.freeze(examples));
}
const entry = (id, reading, seq) => ({ t: 'word', id, reading, seq });
const token = (s, r, b = s, p = '名詞') => ({ s, r, b, p, c: true });
const matches = (node, tok) => api.exampleTokenIsWord(tok, api.exampleIdentity(node.id, node));
const market = entry('市場', 'しじょう', '1308305');
const town = entry('市場', 'いちば', '1308300');

test('the actual visible bank keeps the chosen spelling and reading and supplies the exact focus token', () => {
  for (const [id, r, seq, wrong] of [
    ['履く', 'はく', '1607260', /着|到着/u],
    ['開く', 'あく', '1586270', /おなか|お腹|空腹/u],
    ['市場', 'しじょう', '1308305', /朝市/u],
  ]) {
    const node = entry(id, r, seq);
    const examples = api.wordExamples(node);
    assert(examples.length, id);
    for (const ex of examples) {
      const t = ex.tokens[ex.targetOffset];
      assert.ok(t, id + ' requires a focus');
      assert.equal(t.b, id);
      assert(matches(node, t), id + t.s);
      assert.doesNotMatch(ex.tokens.map((x) => x.s).join(''), wrong);
    }
  }
});

test('typed readings and tagged senses decide inflected and kana examples without a cross-entry fallback', () => {
  const open = entry('開く', 'あく', '1586270');
  const hold = entry('開く', 'ひらく', '1202440');
  for (const [word, reading, expected] of [
    ['開い', 'あい', true],
    ['開い', 'ひらい', false],
  ]) {
    const t = token(word, reading, '開く', '動詞');
    assert.equal(matches(open, t), expected);
    assert.equal(matches(hold, t), !expected);
  }
  assert(!matches(open, token('空い', 'あい', '空く', '動詞')));
  assert(!matches(open, token('開い', '', '開く', '動詞')));
  assert(!matches(market, { ...token('市場', 'しじょう'), sense: { seq: '1308300' } }));
  assert(!matches(market, { ...token('市場', 'しじょう'), seq: '99999999' }));
  for (const [id, reading, seq, other] of [
    ['あい', 'あい', '1150410', '藍'],
    ['こと', 'こと', '1241450', '事'],
  ]) {
    assert(!matches(entry(id, reading, seq), token(other, reading)), other);
  }
  for (const [id, b] of [
    ['首', '頭'],
    ['比', '頃'],
    ['才', '歳'],
    ['器械', '機械'],
    ['現す', '表す'],
    ['問', '問い'],
    ['因る', '依る'],
    ['貼る', '張る'],
  ]) {
    assert(!api.exampleIdentity(id).forms.has(b), id + '→' + b);
  }
  for (const r of ['こ', 'き'])
    assert(matches(entry('来る', 'くる'), token('来', r, '来る', '動詞')));
  for (const [key, alt] of [
    ['押える', '押さえる'],
    ['代る', '代わる'],
    ['或', '或る'],
    ['引きかえす', '引き返す'],
    ['こと', '事'],
  ]) {
    assert(api.exampleIdentity(key).forms.has(alt), key);
  }
  for (const key of ['来る', 'えっと', '歩く', '押える', '代る', '或', '引きかえす', 'こと'])
    assert(api.bankExamplesFor(key).length, key);
  for (const [id, r] of [
    ['ＢＧＭ', 'びーじーえむ'],
    ['ＣＭ', 'しーえむ'],
  ])
    assert(matches(entry(id), token(id, r)), id);
});

test('a detour keeps the exact source location for Back without borrowing an example from another reading', () => {
  const from = Object.freeze({ passage: 'same', index: 1 });
  const p = {
    id: 'same',
    tokens: [token('市場', 'しじょう'), token('市場', 'いちば'), token('。', '')],
    english: [[0, 3, 'Both markets.']],
  };
  D.passages = [p];
  try {
    const selected = { ...market, from };
    const local = { ...town, from };
    assert.equal(api.ownSentenceExample(selected), null);
    const own = api.ownSentenceExample(local);
    assert.equal(own.targetOffset, 1);
    assert.equal(own.en, 'Both markets.');
    const first = api.exampleOrder(local, api.wordExamples(local)).first;
    assert.equal(first[0].own, true);
    assert.equal(first[0].targetOffset, 1);
    const other = api.wordExamples(selected).find((x) => x.passage === 'same');
    assert.equal(other.targetOffset, 0);
    assert.equal(
      api.ownSentenceExample({ ...selected, from: { passage: 'same', index: 0 } }).targetOffset,
      0,
    );
    assert.equal(selected.from, from);
    assert.equal(
      api.ownSentenceExample({ ...selected, from: { passage: 'same', index: 4 } }),
      null,
    );
    const prior = D.dictionaryIndex;
    try {
      D.dictionaryIndex = null;
      assert.equal(api.ownSentenceExample(selected), null);
      assert.equal(api.ownSentenceExample(local).targetOffset, 1);
      assert(!matches(entry('履く', 'はく'), token('着い', 'つい', '着く', '動詞')));
    } finally {
      D.dictionaryIndex = prior;
    }
  } finally {
    D.passages = [];
  }
});

test('a shared gloss does not merge different readings, even while an entry loads', () => {
  const core = entry('入る');
  const getIn = entry('入る', 'はいる', '1465590');
  const everyday = token('入っ', 'はいっ', '入る', '動詞');
  assert(!matches(core, everyday));
  assert(matches(getIn, everyday));
  assert(!matches(getIn, token('入る', 'いる', '入る', '動詞')));
  assert(!matches(entry('あい', 'あい'), token('藍', 'あい')));
  assert(!matches(entry('こと', 'こと'), token('事', 'こと')));
  assert(matches(entry('市場', 'しじょう'), token('市場', 'しじょう')));
  assert(!matches(entry('市場', 'しじょう'), token('市場', 'いちば')));
  const warm = D.dictionaryIndex;
  try {
    for (const cold of [null, { shardCount: 16 }]) {
      D.dictionaryIndex = cold;
      const prior = D.dictionaryBySeq;
      try {
        D.dictionaryBySeq = new Map();
        assert(!matches(entry('市場', '', '1308305'), token('市場', 'いちば')));
        assert(!matches(entry('市場', '', '1308305'), token('市場', 'しじょう')));
        assert(matches(market, token('市場', 'しじょう')));
        assert(!matches(entry('ならう', 'ならう', '1333070'), token('ならう', 'ならう')));
      } finally {
        D.dictionaryBySeq = prior;
      }
    }
  } finally {
    D.dictionaryIndex = warm;
  }
});

test('a kana entry needs positive sense evidence on a shared reading, including in inflections and on return', () => {
  const from = Object.freeze({ passage: 'kana', index: 0 });
  const study = { ...entry('ならう', 'ならう', '1333070'), from };
  const copy = { ...entry('ならう', 'ならう', '1599680'), from };
  const plain = token('ならう', 'ならう', 'ならう', '動詞');
  const past = token('ならっ', 'ならっ', 'ならう', '動詞');
  for (const form of [plain, past]) {
    assert(!matches(study, form));
    assert(!matches(copy, form));
    assert(matches(copy, { ...form, seq: copy.seq }));
    assert(!matches(study, { ...form, seq: copy.seq }));
  }
  const lesson = token('習う', 'ならう', '習う', '動詞');
  const imitate = token('倣う', 'ならう', '倣う', '動詞');
  assert(matches(study, lesson));
  assert(matches(copy, imitate));
  assert(!matches(study, imitate));
  assert(!matches(copy, lesson));
  const stop = token('。', '');
  D.passages = [
    {
      id: 'kana',
      tokens: [{ ...plain, sense: { seq: study.seq } }, { ...plain, seq: copy.seq }, stop],
    },
    { id: 'spelled', tokens: [imitate, stop] },
    { id: 'prefer', tokens: [lesson, { ...plain, seq: study.seq }, stop] },
  ];
  try {
    assert.equal(api.ownSentenceExample(copy), null);
    assert.equal(api.ownSentenceExample(study).targetOffset, 0);
    const offered = api.wordExamples(copy);
    assert.equal(offered.find((row) => row.passage === 'kana')?.targetOffset, 1);
    assert.equal(offered.find((row) => row.passage === 'spelled')?.targetOffset, 0);
    assert.equal(api.wordExamples(study).find((row) => row.passage === 'prefer')?.targetOffset, 1);
    assert.equal(copy.from, from);
  } finally {
    D.passages = [];
  }
});

test('a saved word and an encounter only carry the context of the occurrence actually tapped', async () => {
  const from = Object.freeze({ passage: 'stocks', index: 0 });
  const p = { id: 'stocks', tokens: [token('市場', 'しじょう'), token('。', '')] };
  D.passages = [p];
  const captures = [];
  try {
    const f = runInNewContext(
      [
        corridorDeclarations('corridor.js', ['captureStorePatch', 'noteEncounter']),
        '({captureStorePatch,noteEncounter})',
      ].join('\n'),
      {
        D,
        S,
        personalHost: false,
        NODE_KIND: { word: ['語', 'Word'] },
        recordWritable: () => true,
        nonEmptyString: (s) => !!s,
        window: {},
        whenStudyEngineSettled: (fn) => fn(),
        lookup: () => null,
        getCorridorStudyBridge: () => ({ addCapture: (cap) => captures.push(cap) }),
        ownSentenceExample: api.ownSentenceExample,
        wordCapturePlan: () => ({}),
        encounterIdentity: () => null,
      },
    );
    for (const candidate of [town, market]) {
      const node = { ...candidate, from };
      const item = f.captureStorePatch({ taken: [] }, node, 'market', 10).taken[0];
      assert.equal(item.ctx?.p, candidate === market ? 'stocks' : undefined);
      assert.equal(item.from?.passage, candidate === market ? 'stocks' : undefined);
      await f.noteEncounter(node, { article: 'stocks' });
      assert.equal(captures.at(-1).contextTaskKey, candidate === market ? 'stocks' : null);
      assert.equal(captures.at(-1).contextSentence, candidate === market ? '市場。' : '');
      assert.equal(node.from, from);
    }
    p.tokens[0] = { ...token('語', 'ご'), c: false };
    assert.equal(api.ownSentenceExample({ t: 'word', id: '語', from }), null);
    p.tokens[0] = { ...token('同形語のテスト', 'てすと'), c: false };
    assert.equal(api.ownSentenceExample({ t: 'word', id: '同形語のテスト', from }), null);
  } finally {
    D.passages = [];
  }
});

// The word at a place in an article. The reader itself answers here, over the real articles, the whole dictionary
// with its details and the sense sidecar (tools/reader-places.mjs): what a tap opens there, and who keeps the sentence.
const IRU = { id: 'いる', seq: '1577980', reading: 'いる' }; // 居る, "to be"; after the te-form "to be …-ing"
const NEEDED = { id: 'いる', seq: '1546640', reading: 'いる' }; // 要る, "to be needed"
const CURVE = 'bunki-read-n2-forgetting-curve';
const NEWS = 'wikinews:1403';
/** The sentence Save would keep for `word` at a place, as text, with the example desk and without: null where none. */
const keptSentences = (word, id, at) =>
  [true, false].map(
    (desk) =>
      readerPlaces()
        .keeps(word, id, at, { desk })
        ?.tokens.map((part) => part.s)
        .join('') ?? null,
  );

test('after the te-form a kana いる is 居る: it keeps its sentence, and 要る opened from there gets none', () => {
  const R = readerPlaces();
  for (const [id, at, text] of [
    [CURVE, 431, '済んでいます'],
    [NEWS, 350, '禁止されている'],
  ]) {
    const door = R.door(id, at);
    assert.equal(door.seq, IRU.seq, `${id} ${at}`);
    assert.ok(door.te, 'the grammar names the entry: the auxiliary after the te-form');
    const opened = R.opens(id, at);
    assert.deepEqual([opened.id, opened.seq, opened.reading], ['いる', IRU.seq, 'いる']);
    for (const kept of keptSentences(opened, id, at))
      assert.ok(kept?.includes(text), `${id} ${at}: ${kept}`);
    assert.equal(
      R.keeps(opened, id, at).tokens[R.keeps(opened, id, at).targetOffset],
      R.article(id).passage.tokens[at],
    );
    assert.deepEqual(keptSentences(NEEDED, id, at), [null, null], `要る at ${id} ${at}`);
  }
  // and so at every kana いる of these two articles: the word the reader opens there has its sentence, 要る none
  let places = 0;
  for (const id of [CURVE, NEWS]) {
    R.article(id).passage.tokens.forEach((word, at) => {
      if (word.b !== 'いる' || !/^[ぁ-ん]+$/u.test(word.s)) return;
      assert.equal(R.door(id, at).seq, IRU.seq, `${id} ${at}`);
      assert.ok(keptSentences(R.opens(id, at), id, at).every(Boolean), `${id} ${at} ${word.s}`);
      assert.deepEqual(keptSentences(NEEDED, id, at), [null, null], `${id} ${at}`);
      places += 1;
    });
  }
  assert.ok(places >= 2, `${places} places`);
});

test(
  'a page opened before the dictionary has answered becomes the page of the word its place names',
  { timeout: 120_000 },
  async () => {
    const R = readerPlaces();
    const { reader, D } = R;
    const start = () => ({
      dictionaryMode: 'core',
      dictionaryIndex: null,
      dictionaryBySeq: new Map(),
      dictionaryByForm: new Map(),
      dictionaryCompleteForms: new Set(),
      dictionaryDetails: new Map(),
      senseSidecar: undefined,
    });
    const whole = Object.fromEntries(Object.keys(start()).map((key) => [key, D[key]]));
    const shards = Map.groupBy(whole.dictionaryDetails, ([seq]) => reader.dictionaryShardId(seq));
    // The dictionary as the app has it: silent until the test lets it answer, then only the rows and the parts it is
    // asked for, never the rest.
    let answer;
    Object.assign(R.net, {
      index: async () => {
        await answer;
        if (D.dictionaryIndex) return;
        Object.assign(D, { dictionaryIndex: { shardCount: 16 }, dictionaryMode: 'worker' });
        addArticleWordDetails(D.dictionaryDetails);
      },
      worker: async (kind, { form }) => {
        assert.equal(kind, 'rowsForForm');
        return { result: { form, rows: whole.dictionaryByForm.get(form) } };
      },
      senses: async () => {
        await answer;
        D.senseSidecar = whole.senseSidecar;
      },
      shard: async (id) => {
        for (const [seq, entry] of shards.get(id) || []) D.dictionaryDetails.set(seq, entry);
      },
    });
    const S = { view: 'reader', stack: [] };
    const host = {
      D,
      S,
      ...reader,
      readerSummaryFor: () => [],
      refreshWordSheet: () => {},
    };
    const resolvePage = new Function(
      ...Object.keys(host),
      [
        corridorDeclarations('corridor.js', [
          'kataToHira',
          'KATA_TO_HIRA_OFFSET',
          'READER_KANA',
          'READER_KANJI',
          'readerReadingFits',
          'resolveReaderChoice',
        ]),
        corridorDeclarations('modules/library.mjs', [
          'readerChoiceMatch',
          'readerChoicePassage',
          'readerChoiceToken',
          'readerChoiceRows',
          'readerChoiceNamed',
          'readerChoiceTokenHolds',
        ]),
        corridorDeclarations('modules/dictionary.mjs', ['readerJoinedToken']),
        'return resolveReaderChoice;',
      ].join('\n'),
    )(...Object.values(host));
    const seen = { own: 0, dictionary: 0, spelled: 0 };
    const wrong = [];
    // each word once for every page it opens: the same word with the same meaning needs no second look
    const looked = new Set();
    try {
      for (const id of R.ids) {
        const { passage, rows } = R.article(id);
        for (const { token, index } of rows) {
          Object.assign(D, whole);
          const late = reader.readerEntryNode(token, index, passage);
          if (late.t !== 'word' || !late.seq) continue;
          const opens = JSON.stringify([token.s, token.b, token.r, { ...late, from: null }]);
          if (looked.has(opens)) continue;
          looked.add(opens);
          Object.assign(D, start());
          const page = reader.readerEntryNode(token, index, passage);
          const asked = page.readerChoice && (page.readerChoice.form || page.readerChoice.b);
          if (!asked) continue;
          let arrive;
          answer = new Promise((done) => (arrive = done));
          Object.assign(S, { passageId: id, stack: [page] });
          resolvePage(page);
          assert.equal(page.readerChoice.state, 'pending', 'while it waits it says so');
          arrive();
          for (let turn = 0; turn < 50 && page.readerChoice?.state === 'pending'; turn += 1)
            await new Promise(setImmediate);
          if (page.id !== late.id || page.seq !== late.seq || page.readerChoice)
            wrong.push(
              `${id} ${index}: ${late.id} ${late.seq}, not ${page.id} ${page.seq} ${page.readerChoice?.state}`,
            );
          else assert.deepEqual(page, late, `${id} ${index}`);
          if (whole.dictionaryByForm.get(asked)?.length) seen.spelled += 1;
          else seen[/^9\d{7}$/u.test(late.seq) ? 'own' : 'dictionary'] += 1;
        }
      }
    } finally {
      Object.assign(D, whole);
    }
    assert.deepEqual(wrong, []);
    assert.ok(
      seen.own >= 50 && seen.dictionary >= 50 && seen.spelled >= 1_000,
      JSON.stringify(seen),
    );
    for (const [id, at, word] of [
      ['wikinews:44381', 178, 'スーペルリーガ'],
      ['bunki-graded-n4-letter', 202, '読み取る'],
    ])
      assert.equal(R.opens(id, at).id, word);
  },
);

const REVIEWS = JSON.parse(
  readFileSync(
    new URL('../prototypes/corridor/tools/sense-sidecar-reviews.json', import.meta.url),
    'utf8',
  ),
).review;

test('a reviewed tag of the article comes before the reader’s door: 注意がいる is 要る, 白神山地につぐ is 次ぐ', () => {
  const R = readerPlaces();
  const tsugu = (seq) => ({ id: 'つぐ', seq, reading: 'つぐ' });
  // without its tag the door reads a kana いる as 居る wherever it stands, and shows 注ぐ "to pour" for つぐ, the first
  // of three entries read alike, which no rule chooses between
  for (const [id, at, text, means, tagged, others] of [
    ['bunki-essay-n1-ise-time', 497, '注意がいる', 'to be needed', NEEDED, [IRU]],
    ['bunki-graded-n3-feel-jingu-forest', 545, '注意がいる', 'to be needed', NEEDED, [IRU]],
    [
      NEWS,
      108,
      '白神山地につぐ三番目',
      'to follow',
      tsugu('1316400'),
      [tsugu('2145240'), tsugu('1251750')],
    ],
  ]) {
    const door = R.door(id, at);
    assert.deepEqual([door.seq, door.sense?.why], [tagged.seq, ['sidecar:review']], `${id} ${at}`);
    assert.equal(R.meaning(id, at), means);
    const opened = R.opens(id, at);
    assert.deepEqual([opened.id, opened.seq], [tagged.id, tagged.seq]);
    for (const kept of keptSentences(opened, id, at))
      assert.ok(kept?.includes(text), `${id} ${at}: ${kept}`);
    for (const other of others) {
      assert.deepEqual(keptSentences(other, id, at), [null, null], `${other.seq} at ${id} ${at}`);
    }
    assert.ok(
      REVIEWS.some((r) => r.passage === id && r.index === at),
      'a tag entered by hand',
    );
  }
});

test('a review entered by hand stands where a rebuild of the sidecar reads it, in the sidecar and in its receipts', () => {
  const sidecar = data('articles/senses').articles;
  const receipts = JSON.parse(
    readFileSync(
      new URL('../prototypes/corridor/tools/sense-sidecar-receipts.json', import.meta.url),
      'utf8',
    ),
  );
  assert.ok(REVIEWS.length >= 3);
  for (const { passage, index, choice, reason } of REVIEWS) {
    const [seq, k] = choice.split(':');
    assert.deepEqual(sidecar[passage]?.[index], [seq, Number(k), 'review'], `${passage} ${index}`);
    const told = receipts.tasks.filter((task) => task.passage === passage && task.index === index);
    assert.equal(told.length, 1, `${passage} ${index}`);
    assert.deepEqual(
      [told[0].source, told[0].review.choice, told[0].review.reason],
      ['review', choice, reason],
    );
    assert.ok(reason.length > 40, 'the reason is said');
  }
  // the builder reads that file on every build, after its config's own reviews
  const builder = readFileSync(
    new URL('../prototypes/corridor/tools/build-sense-sidecar.py', import.meta.url),
    'utf8',
  );
  assert.match(builder, /REVIEWS = HERE \/ 'sense-sidecar-reviews\.json'/u);
  assert.match(builder, /for review in config\.get\('review', \[\]\) \+ later:/u);
  assert.equal(
    receipts.tally.review,
    receipts.tasks.filter((task) => task.source === 'review').length,
  );
});

test('a sense that only comes first among several entries decides nothing: なる in 複合遺産24となる', () => {
  const R = readerPlaces();
  assert.deepEqual(
    R.article(NEWS)
      .passage.tokens.slice(87, 91)
      .map((part) => part.s),
    ['遺産', '24', 'と', 'なる'],
  );
  const door = R.door(NEWS, 90);
  // four entries are read なる (成る "to become", 鳴る "to sound", 生る "to bear fruit", 為る); no rule and no tag chooses
  assert.equal(door.seq, undefined);
  assert.deepEqual([door.sense.why, door.sense.entries], [[], 4]);
  const entries = [...new Set(door.sense.candidates.map(([seq]) => seq))];
  assert.equal(entries.length, 4);
  assert.equal(entries[0], door.sense.seq);
  // so no entry opened from the list by its number is given the sentence, the first one no more than the others
  for (const seq of entries) {
    assert.deepEqual(
      keptSentences({ id: 'なる', seq, reading: 'なる' }, NEWS, 90),
      [null, null],
      seq,
    );
  }
  // the word as the card itself shows and saves it (the quick dictionary's なる, no entry named) is the tapped word
  const opened = R.opens(NEWS, 90);
  assert.equal(opened.seq, undefined);
  for (const kept of keptSentences(opened, NEWS, 90))
    assert.ok(kept?.includes('複合遺産24となる'), kept);
});

test('a kana word two entries share is proved by nothing but a tag of the article, with the reader’s own door', () => {
  const R = readerPlaces();
  const study = { id: 'ならう', seq: '1333070', reading: 'ならう' }; // 習う
  const copy = { id: 'ならう', seq: '1599680', reading: 'ならう' }; // 倣う
  const plain = token('ならう', 'ならう', 'ならう', '動詞');
  R.add({ id: 'test:bare', tokens: [plain, token('。', '')] });
  R.add({ id: 'test:tagged', tokens: [{ ...plain, seq: copy.seq }, token('。', '')] });
  // no sentence is better than a wrong one: the same spelling proves nothing, for either entry
  assert.deepEqual(keptSentences(study, 'test:bare', 0), [null, null]);
  assert.deepEqual(keptSentences(copy, 'test:bare', 0), [null, null]);
  assert.deepEqual(keptSentences(copy, 'test:tagged', 0), ['ならう。', 'ならう。']);
  assert.deepEqual(keptSentences(study, 'test:tagged', 0), [null, null]);
  // an entry the article itself names for the token comes before the reader's door: alone, the door reads this いる as 居る
  const iru = token('いる', 'いる', 'いる', '動詞');
  const money = (id, last) => ({
    id,
    tokens: [token('金', 'かね'), token('が', ''), last, token('。', '')],
  });
  R.add(money('test:door', iru));
  R.add(money('test:tag', { ...iru, seq: NEEDED.seq }));
  assert.equal(R.door('test:door', 2).seq, IRU.seq);
  assert.deepEqual(keptSentences(IRU, 'test:door', 2), ['金がいる。', '金がいる。']);
  assert.deepEqual(keptSentences(NEEDED, 'test:tag', 2), ['金がいる。', '金がいる。']);
  assert.deepEqual(keptSentences(IRU, 'test:tag', 2), [null, null]);
});

test('the word a tap opens keeps its sentence in whatever form the text has it, with the examples in and before', () => {
  const R = readerPlaces();
  for (const [id, at, word, text] of [
    // joined from pieces, the first of them no content word: 日本 語, 無 意味, お 父 さん
    [NEWS, 353, '日本語', '日本語'],
    ['mhlw:stf-newpage_76340', 7, '副作用', '副作用'],
    ['bunki-essay-n2-testimony-literacy', 352, '無意味', '無意味'],
    ['aozora:046605', 702, 'お父さん', 'お父さん'],
    // the card's dictionary form is not the tokenizer's: 思い出せ(る) is 思い出す
    ['bunki-essay-n2-notebook', 52, '思い出す', '思い出せ'],
    // a kana form whose sound changed: ごろ is ころ, づけ is つける, なくっ is ない
    ['wikinews:12024', 167, 'ころ', 'ごろ'],
    ['bunki-essay-n2-zoka-as-one', 509, 'つける', 'づけ'],
    ['aozora:049966-2', 892, 'ない', 'なくっ'],
    // a kanji word whose first sound changed after another word: 影 法師 (ぼうし), 第一 歩 (ぽ)
    ['aozora:000628', 2653, '法師', '法師'],
    ['bunki-graded-n3-zoka-sanjin-morning', 699, '歩', '歩'],
  ]) {
    const opened = R.opens(id, at);
    assert.deepEqual([opened.id, opened.seq], [word, undefined], `${id} ${at}`);
    // as its page asks, and as the card saves it: the quick dictionary's word, no entry and no reading named
    for (const node of [opened, { id: word }]) {
      for (const kept of keptSentences(node, id, at))
        assert.ok(kept?.includes(text), `${word} at ${id} ${at}: ${kept}`);
      assert.equal(R.reader.wordMayKeepSentence(node, { passage: id, index: at }), true, word);
    }
  }
});

test('a word that is not the one read there gets no sentence by the way its place is drawn', () => {
  const R = readerPlaces();
  // 通っ read とおっ is 通る; its dictionary form in the text's data is 通う, and かよう is not what stands there
  const walk = 'aozora:000628';
  assert.equal(R.article(walk).passage.tokens[1368].r, 'とおっ');
  assert.deepEqual(keptSentences({ id: '通う' }, walk, 1368), [null, null]);
  // 日本 is no word of its own in 日本語, nor is the お of お父さん
  assert.deepEqual(keptSentences({ id: '日本' }, NEWS, 353), [null, null]);
  assert.deepEqual(keptSentences({ id: 'お' }, 'aozora:046605', 702), [null, null]);
  // the same spelling read another way: the card there is that of the kanji 神 (しん), not of the word かみ
  assert.equal(keptSentences({ id: '神' }, 'bunki-essay-n2-creator-god', 64)[1], null);
});

test('a word the quick dictionary lacks still shows the sentence it was tapped in on its page', () => {
  const R = readerPlaces();
  for (const [id, at, word] of [
    ['bunki-graded-n3-musubi-visual', 118, '産'],
    ['wikinews:44381', 95, 'ジュピラー・プロリーグ'],
    ['aozora:058059-1', 150, '如何'],
  ]) {
    const opened = R.opens(id, at);
    assert.deepEqual([opened.id, R.D.dict[word]], [word, undefined]);
    assert.ok(keptSentences(opened, id, at)[0]?.includes(word), `${word} at ${id} ${at}`);
  }
});

test('a piece of a joined word, tapped where a sentence shows it apart, keeps that sentence', () => {
  // Outside the reader a sentence that marks 株式 or 会社 leaves the two apart (sentenceReaderCut). A learner who taps
  // one of them there reads that sentence at that moment
  const R = readerPlaces();
  const PRESS = 'env:press-press_05585';
  const { passage } = R.article(PRESS);
  assert.equal(R.rowAt(PRESS, 60).token.s, '株式会社');
  for (const kept of keptSentences({ id: '株式会社' }, PRESS, 60))
    assert.ok(kept?.includes('株式会社'), kept);
  for (const [piece, at] of [
    ['株式', 60],
    ['会社', 61], // read がいしゃ here
  ]) {
    const word = R.reader.readerEntryNode(passage.tokens[at], at, passage);
    assert.equal(word.id, piece);
    // asked at the piece's own place, with the examples in and before (keptSentences asks at the drawn word's place)
    for (const desk of [{}, undefined]) {
      R.D.exampleDesk = desk;
      try {
        const kept = R.reader.ownSentenceExample(word);
        assert.ok(
          kept?.tokens
            .map((part) => part.s)
            .join('')
            .includes('株式会社'),
          `${piece} at ${at}, examples ${desk ? 'in' : 'to come'}`,
        );
      } finally {
        R.D.exampleDesk = {};
      }
    }
  }
});

test('a card is offered "this sentence" only where its word stands', () => {
  const R = readerPlaces();
  const may = R.reader.wordMayKeepSentence;
  assert.equal(typeof may, 'function', 'the context picker has a question to ask');
  R.article(NEWS);
  const there = { passage: NEWS, index: 350 };
  assert.equal(may({ t: 'word', ...IRU }, there), true);
  // 要る opened at 禁止されている is not given that sentence back through the place it was opened from
  assert.equal(may({ t: 'word', ...NEEDED }, there), false);
  assert.equal(may({ t: 'word', ...NEEDED }, { passage: NEWS, index: 351 }), false); // 。 is no word
  // an article whose text is not at hand cannot be asked: only the place the card itself was saved from counts
  const away = { passage: 'test:not-loaded', index: 4 };
  assert.equal(may({ t: 'word', ...IRU }, away), false);
  assert.equal(may({ t: 'word', ...IRU }, away, { passage: 'test:not-loaded', index: 4 }), true);
  assert.equal(may({ t: 'word', ...IRU }, away, { passage: 'test:not-loaded', index: 5 }), false);
});

test('a card’s context control never writes a place that is not its word’s own', async () => {
  const R = readerPlaces();
  const ISE = 'bunki-essay-n1-ise-time';
  const FOREST = 'bunki-graded-n3-feel-jingu-forest';
  for (const id of [NEWS, ISE, FOREST]) R.article(id);
  const part = (tag, cls, text) => ({
    tag,
    cls,
    text,
    children: [],
    dataset: {},
    append(...parts) {
      this.children.push(...parts);
    },
    addEventListener(_type, press) {
      this.press = press;
    },
    querySelectorAll() {
      return this.children;
    },
  });
  const S = { taken: [] };
  const renderContextPicker = new Function(
    'S',
    'el',
    'withEn',
    'biLabel',
    'trayItemPending',
    'recordWritable',
    'commitStorePatch',
    'wordCaptureState',
    'wordMayKeepSentence',
    `${corridorDeclarations('corridor.js', ['renderContextPicker'])}; return renderContextPicker;`,
  )(
    S,
    part,
    (node) => node,
    (tag, cls, _ja, en) => part(tag, cls, en),
    new Set(),
    () => true,
    async (patch) => !!Object.assign(S, patch(S)),
    () => 'taken',
    R.reader.wordMayKeepSentence,
  );
  /** The control as the card of 要る shows it when its page is opened from `from`: its chips, by what they keep. */
  const control = (from) => {
    const sheet = part('div');
    renderContextPicker(
      sheet,
      { t: 'word', ...NEEDED, from },
      { currentSurface: () => true, onSaved() {}, onFailed() {} },
    );
    const chips = sheet.children[0]?.children.find((row) => row.cls === 'chips')?.children ?? [];
    return new Map(chips.map((chip) => [chip.dataset.ctxScope, () => chip.press()]));
  };
  // the card of 要る, saved at 注意がいる (Ise 497) with that sentence
  const own = { p: ISE, i: 497 };
  const card = (scope) => ({
    t: 'word',
    id: 'いる',
    entrySeq: NEEDED.seq,
    cueReading: 'いる',
    from: { passage: ISE, index: 497 },
    ...(scope ? { ctx: { ...own, scope } } : {}),
  });
  // … is opened at 禁止されている (news 350), the place of 居る. What the card carries still shows, lit; pressing it
  // leaves the card's own sentence where it is, and no other reach of this place is offered
  const there = { passage: NEWS, index: 350 };
  for (const scope of ['sent', 'para']) {
    S.taken = [card(scope)];
    const chips = control(there);
    assert.deepEqual([...chips.keys()], ['word', scope]);
    await chips.get(scope)();
    assert.deepEqual(S.taken[0].ctx, { ...own, scope }, `the lit "${scope}" chip, pressed`);
  }
  // it can be shed there, and then nothing of this place is offered
  await control(there).get('word')();
  assert.equal(S.taken[0].ctx, undefined);
  assert.equal(control(there).size, 0);
  // at a place of its own (注意がいる in the forest text, 545) the card may take that sentence instead
  S.taken = [card('sent')];
  const chips = control({ passage: FOREST, index: 545 });
  assert.deepEqual([...chips.keys()], ['word', 'sent', 'para']);
  await chips.get('para')();
  assert.deepEqual(S.taken[0].ctx, { p: FOREST, i: 545, scope: 'para' });
});

test('the sentence’s own page is opened for the word itself: its entry and reading travel along', () => {
  const opened = [];
  const { sentenceDoor, appendReviewSentence } = new Function(
    'el',
    'tx',
    'go',
    `${corridorDeclarations('modules/worlds.mjs', ['sentenceDoor'])}
    ${corridorDeclarations('corridor.js', ['appendReviewSentence'])}
    return { sentenceDoor, appendReviewSentence };`,
  )(
    () => ({
      setAttribute() {},
      addEventListener(_type, press) {
        this.press = press;
      },
    }),
    (_ja, en) => en,
    (node) => opened.push(node),
  );
  const ex = {
    tokens: [token('済ん', 'すん'), token('で', ''), token('い', 'い')],
    passage: CURVE,
    start: 429,
  };
  const press = (word) => {
    sentenceDoor(ex, word, 2).press({ stopPropagation() {} });
    const { target, targetWord, targetOffset, passage, start } = opened.pop();
    return { target, targetWord, targetOffset, passage, start };
  };
  const place = { targetOffset: 2, passage: CURVE, start: 429 };
  // from the page of 居る: Save on the sentence's page keeps 居る, not the quick dictionary's いる, 要る "to be needed"
  assert.deepEqual(press({ t: 'word', ...IRU }), {
    target: 'いる',
    targetWord: { seq: IRU.seq, reading: 'いる' },
    ...place,
  });
  // from a saved card in review, through the caller Review itself uses: the card, not its spelling alone
  const line = {
    append(door) {
      this.door = door;
    },
  };
  appendReviewSentence(
    line,
    ex,
    { t: 'word', id: 'いる', entrySeq: IRU.seq, cueReading: 'いる' },
    2,
    0,
  );
  line.door.press({ stopPropagation() {} });
  assert.deepEqual(
    (({ target, targetWord, targetOffset }) => ({ target, targetWord, targetOffset }))(
      opened.pop(),
    ),
    { target: 'いる', targetWord: { seq: IRU.seq, reading: 'いる' }, targetOffset: 2 },
  );
  // a spelling alone, and a word that names no entry, stay the quick dictionary's word
  assert.deepEqual(press('いる'), { target: 'いる', targetWord: undefined, ...place });
  assert.deepEqual(press({ t: 'word', id: '時間' }), {
    target: '時間',
    targetWord: undefined,
    ...place,
  });
});

test('a cached row cannot prove that the written form belongs only to that entry', () => {
  const saved = D.dictionaryIndex;
  const warmForms = D.dictionaryCompleteForms;
  const melt = entry('とける', 'とける', '1546070');
  const ambiguous = token('解ける', 'とける', '解ける', '動詞');
  assert(D.dictionaryBySeq.has(melt.seq));
  try {
    D.dictionaryIndex = { shardCount: 16 };
    D.dictionaryCompleteForms = new Set();
    assert(!matches(melt, ambiguous));
    D.dictionaryCompleteForms.add('とける');
    assert(!matches(melt, ambiguous));
    assert(matches(melt, { ...ambiguous, seq: melt.seq }));
    assert(!matches(melt, { ...ambiguous, seq: '1198910' }));
  } finally {
    D.dictionaryIndex = saved;
    D.dictionaryCompleteForms = warmForms;
  }
});

test('the restored examples stay attached to their own written form, sense and reading', () => {
  for (const [w, r, seq, sid, evidence] of [
    ['ならう', 'ならう', '1599680', 45784, '昨年の例'],
    ['ならう', 'ならう', '1333070', 5181, '読み書き'],
    ['開く', 'ひらく', '1202440', 45787, '写真展'],
    ['開く', 'あく', '1586270', 45786, 'ドア'],
    ['入る', 'いる', '1465580', 45802, '気に入る'],
    ['入る', 'はいる', '1465590', 45828, '部屋'],
    ['下手', 'したて', '1185190', 45710, '交渉'],
    ['下手', 'へた', '1185200', 45825, '料理'],
    ['一日', 'ついたち', '2225040', 45827, '休館日'],
    ['辛い', 'つらい', '1365860', 45826, '別れる'],
    ['市場', 'いちば', '1308300', 45829, '魚'],
    ['市場', 'しじょう', '1308305', 45830, '海外'],
  ]) {
    const chosen = entry(w, r, seq);
    const banked = api.bankExamplesFor(w, chosen);
    const line = banked.find((row) => row.sid === sid);
    assert(line, w + r + sid);
    assert(
      line.tokens
        .map((t) => t.s)
        .join('')
        .includes(evidence),
    );
    const hits = line.tokens.filter((t) => matches(chosen, t));
    assert.equal(hits.length, 1);
    assert.equal(hits[0].seq, seq);
    assert.equal(hits[0].r, r);
    for (const row of banked) {
      assert(row.tokens.some((t) => matches(chosen, t)));
      assert(!row.tokens.some((t) => t.b === w && t.seq && t.seq !== seq));
    }
  }
  assert(!api.bankExamplesFor('ならう').some((ex) => ex.sid === 5181));
  const loose = api.bankExamplesFor('緩い');
  for (const sid of [2222, 3652, 6806, 9344]) {
    const term = loose.find((ex) => ex.sid === sid)?.tokens.find((t) => t.b === '緩い');
    assert.equal(term?.r, 'ゆるい');
    assert.equal(term.f[0].r, 'ゆる');
  }
});

test('a full word is easier to learn outside a larger one, including a negative or hesitation', () => {
  for (const [id, reject] of [
    ['安定', /不安定/u],
    ['規則', /不規則/u],
    ['器用', /不器用/u],
    ['ええ', /ええと/u],
    ['ぶどう', /ぶどう酒/u],
  ]) {
    const node = entry(id);
    const lines = api.wordExamples(node, { includeSensitive: true, bankLimit: 8 });
    const compact = api.wordExamples(node);
    assert.deepEqual(compact, lines.slice(0, 6));
    assert.equal(lines.length, D.exampleBank.get(id).length, id + ' keeps every line');
    const render = (row) => row.tokens.map((t) => t.s).join('');
    assert(
      lines.some((ex) => reject.test(render(ex))),
      id + ' still has the compound',
    );
    assert.doesNotMatch(render(lines[0]), reject);
    assert.equal(lines[0].late, 0);
    assert.ok(matches(node, lines[0].tokens[lines[0].targetOffset]), id);
    assert.equal(api.exampleOrder(node, lines).first[0].sid, lines[0].sid);
  }
});

test('the best use can be past the cap or the second mention, without moving news ahead', () => {
  const id = '安定';
  const source = D.exampleBank.get(id);
  const target = token(id, 'あんてい');
  const prefix = { s: '不', p: '接頭辞', c: false };
  const after = (s) => ({ s, c: false, p: '助動詞' });
  const row = (sid, tokens, late = 0) =>
    Object.freeze({ sid, bank: true, tokens: Object.freeze(tokens), late, en: 'An example.' });
  const near = Array.from({ length: 8 }, (_, i) =>
    row(i, [prefix, target, after('な状態です。' + i)]),
  );
  const free = row(8, [prefix, target, after('なときでも、家計は'), target, after('していた。')]);
  const news = row(9, [target, after('した。')], 1);
  try {
    D.exampleBank.set(id, Object.freeze([news, ...near, free]));
    const result = api.wordExamples(entry(id));
    assert.equal(result.length, 6);
    assert.equal(result[0].sid, 8);
    assert.equal(result[0].targetOffset, 3);
    assert.deepEqual(
      Array.from(result, (r) => r.sid),
      [8, 0, 1, 2, 3, 4],
    );
    assert(!Object.hasOwn(free, 'targetOffset'));
    const long = row(10, [target, after('について。'.repeat(8))]);
    D.exampleBank.set(id, Object.freeze([long, ...near]));
    assert.equal(api.wordExamples(entry(id))[0].sid, 0);
    D.exampleBank.set(id, Object.freeze([long, free]));
    assert.equal(api.wordExamples(entry(id))[0].sid, 8);
    D.exampleBank.set(id, Object.freeze([news, ...near]));
    assert.equal(api.wordExamples(entry(id))[0].sid, 0);
  } finally {
    D.exampleBank.set(id, source);
  }
});

test('a numbered spelling stays on the page only when the entry allows that reading and meaning together', () => {
  const local = {
    dict,
    words: {},
    dictionaryBySeq: bySeq,
    dictionaryIndex: { shardCount: 16 },
    dictionaryDetails: new Map(),
  };
  const lookup = runInNewContext(
    [
      corridorDeclarations('corridor.js', [
        'KATA_TO_HIRA_OFFSET',
        'GLOSS_LEAD',
        'GLOSS_MESSY',
        'kataToHira',
        'dictionaryRowBySeq',
        'WRITTEN_GLOSS_INDEX',
        'writtenGlosses',
        'dictionaryReadingSummaries',
      ]),
      corridorDeclarations('modules/dictionary.mjs', [
        'dictionaryGlossSummary',
        'normalizeGloss',
        'dictionaryReadingSupportsForm',
        'dictionarySummaryFor',
        'lookup',
        'entryFactsFor',
        'dictionaryShardNumber',
      ]),
      '({lookup,dictionaryShardNumber})',
    ].join('\n'),
    { D: local, S: {}, entryFacts, rowMeansEntry },
  );
  const rows = [
    ['留まる', '1310620', 'とまる', 'to stop (moving)', true],
    ['留まる', '2657130', 'とどまる', 'to remain', true],
    ['停まる', '1310620', 'とまる', 'to stop (moving)', true],
    ['穏和', '1589620', 'おんわ', 'mild (climate)', false],
    ['祖', '1365040', 'おや', 'parent', false],
    ['槽', '1602800', 'ふね', 'ship', false],
  ];
  const prior = JSON.stringify(dict['留まる']);
  for (const [word, seq, r, gloss, allowed] of rows) {
    const indexRow = bySeq.get(seq);
    const shard = lookup.dictionaryShardNumber(seq).toString(16).padStart(2, '0');
    const detail = data('share_alike/dict-v2/' + shard).entries.find(([key]) => key === seq);
    assert(detail && indexRow);
    local.dictionaryDetails.clear();
    const cold = lookup.lookup(word, seq, r, gloss);
    assert.equal(cold.head, indexRow[1]);
    assert.equal(cold.r, r);
    local.dictionaryDetails.set(seq, detail);
    const hot = lookup.lookup(word, seq, r, gloss);
    assert.equal(hot.seq, seq);
    assert.equal(hot.m[0], gloss);
    assert.equal(hot.head, allowed ? word : indexRow[1]);
    assert.notEqual(hot.head, hot.alt);
    assert.deepEqual(
      [...hot.k],
      [...hot.head].filter((c) => /[一-鿌々]/u.test(c)),
    );
    if (allowed) {
      local.dictionaryDetails.set(seq, [seq, detail[1], [[r, 1, [], []]], detail[3]]);
      assert.equal(lookup.lookup(word, seq, r, gloss).head, indexRow[1]);
      local.dictionaryDetails.set(seq, [
        seq,
        detail[1],
        detail[2],
        detail[3].map((s) => [s[0], s[1], ['他'], ...s.slice(3)]),
      ]);
      assert.equal(lookup.lookup(word, seq, r, gloss).head, indexRow[1]);
    }
  }
  assert.equal(JSON.stringify(dict['留まる']), prior);
  assert.equal(lookup.lookup('留まる').head, '留まる');
});

test('grammatical endings and a time noun do not hide the better example', () => {
  for (const [id, expected] of [
    ['そう', '晴れそうだ。'],
    ['よう', '焼けるように熱い。'],
    ['結婚', '彼女は来年結婚する。'],
    ['思い切る', '思い切って'],
    ['一心', '彼女は一心に祈っていた。'],
    ['全体', '全体は部分からなっている。'],
    ['願う', 'ぜひお願いします。'],
    ['たまる', 'ストレスがたまってきたよ。'],
  ]) {
    const node = entry(id);
    const example = api.wordExamples(node)[0];
    const text = example.tokens.map((t) => t.s).join('');
    assert(text.includes(expected), id + ' got ' + text);
    assert(matches(node, example.tokens[example.targetOffset]));
  }
});

test('節約 teaches saving water and time before the older corpus examples', () => {
  const first = 46400;
  const expected = [
    ['今月は水を節約した。', 'こんげつはみずをせつやくした', 'I used less water this month.'],
    [
      '近道をして時間を節約した。',
      'ちかみちをしてじかんをせつやくした',
      'I saved time by taking a shortcut.',
    ],
  ];
  // Earlier sentences keep their original IDs and credits for existing references.
  for (const [sid, en] of [
    [6508, 'Please use the water with economy.'],
    [17297, 'A housewife should be economical.'],
  ]) {
    assert.equal(sentences[sid][1], en);
    assert.equal(manifest.sources[sentences[sid][2]].name, 'snow-t15-t23');
    for (const [key, rows] of Object.entries(ids)) assert(!rows.includes(sid), key);
  }
  for (const key of ['節約', 'せつやく', '主婦', 'しゅふ', '努める', '力める', '勉める'])
    assert(ids[key].length >= 4, key);
  const rows = api.wordExamples(entry('節約'));
  for (const [i, [ja, reading, en]] of expected.entries()) {
    const ex = rows[i];
    assert.equal(ex.sid, first + i);
    assert.equal(ex.tokens.map((token) => token.s).join(''), ja);
    assert.equal(ex.tokens.map((token) => token.r).join(''), reading);
    assert.equal(ex.en, en);
    assert.equal(manifest.sources[sentences[ex.sid][2]].name, 'bunki-learning-originals');
    const target = ex.tokens[ex.targetOffset];
    assert.equal(target.s, '節約');
    assert.equal(target.r, 'せつやく');
    assert(matches(entry('節約'), target));
  }
});

test('the next shard opens exact bilingual examples on the first visit and after the dictionary loads', () => {
  const first = 45967;
  const upper = 2000 * 24;
  const end = Math.min(upper, sentences.length);
  assert.equal(manifest.sharding.sentsPerShard, 2000);
  assert.equal(manifest.coverage.sentences, sentences.length);
  assert.ok(end >= first + 400);
  assert.equal(bank('s-22').length, 2000);
  assert.ok(bank('s-23').length >= first + 400 - 46000);
  const hit = new Map();
  const keys = new Set();
  const examples = new Map();
  for (const [id, list] of Object.entries(ids)) {
    for (const sid of list) {
      if (sid < first || sid >= end) continue;
      const [ts, en, src, flag] = sentences[sid];
      if (manifest.sources[src].name !== 'bunki-learning-originals') continue;
      assert(!flag, id);
      assert(!hit.has(sid), id);
      hit.set(sid, id);
      keys.add(id);
      const tokens = ts.map(api.inflateExampleToken);
      const found = ts.filter(
        ([s, b, r, c]) => s === id && b === id && r === dict[id]?.r && c === 1,
      );
      assert.equal(found.length, 1, id);
      const line = tokens.map((t) => t.s).join('');
      assert.match(line, /^[^。？！<>]{7,25}[。？！]$/u);
      assert.match(en, /[a-zA-Z]{2}/u);
      assert.doesNotMatch(en, /[一-鿿ぁ-ゖァ-ヶ<>]/u);
      const row = Object.freeze({ sid, en, tokens, late: 0, bank: true });
      if (!examples.has(id)) examples.set(id, []);
      examples.get(id).push(row);
    }
  }
  assert.ok(keys.size >= 400);
  const forms = new Map([...keys].map((key) => [key, []]));
  const seqs = new Map();
  for (const row of index.entries) {
    for (const k of new Set([row[1], ...row[4], ...row[5]])) {
      if (forms.has(k)) {
        forms.get(k).push(row);
        seqs.set(String(row[0]), row);
      }
    }
  }
  const keep = { ...D };
  try {
    Object.assign(D, { exampleBank: examples, dictionaryDetails: new Map() });
    for (const warm of [false, true]) {
      D.dictionaryIndex = warm ? index : null;
      D.dictionaryByForm = warm ? forms : new Map();
      D.dictionaryBySeq = warm ? seqs : new Map();
      D.dictionaryCompleteForms = warm ? keys : new Set();
      for (const id of keys) {
        const offered = api.wordExamples({ t: 'word', id });
        assert.ok(offered.length, id);
        const t = offered[0].tokens[offered[0].targetOffset];
        assert.equal(t.s, id, id);
        assert.equal(t.r, dict[id].r, id);
        assert.equal(offered[0].en, sentences[offered[0].sid][1], id);
      }
    }
    const expected = {
      お母さん: 'きょうはおかあさんのたんじょうびだ。',
      二つ: 'えきにはでぐちがふたつあります。',
      '９日': 'らいげつのここのかにひっこします。',
      お茶: 'あたたかいおちゃをいれましょうか？',
      少しも: 'このかれーはすこしもからくない。',
      停留所: 'つぎのていりゅうじょでおります。',
      手ぬぐい: 'てぬぐいでひたいのあせをふいた。',
    };
    for (const [k, sound] of Object.entries(expected)) {
      const match = examples.get(k)?.some(
        (ex) =>
          ex.tokens
            .map((t) => t.r || t.s)
            .join('')
            .replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96)) === sound,
      );
      assert.ok(match, k);
    }
    // Check the words around the target too. A plausible reading of an isolated
    // character can still send a learner to the wrong dictionary entry.
    for (const [id, surface, lemma, reading, pos] of [
      ['必ずしも', '良い', '良い', 'よい', '形容詞'],
      ['焚く', '薪', '薪', 'まき', '名詞'],
      ['坊さん', '鳴らし', '鳴らす', 'ならし', '動詞'],
      ['違いない', 'あの', 'あの', 'あの', '連体詞'],
      ['お目に掛かる', 'また', 'また', 'また', '副詞'],
      ['お元気で', 'また', 'また', 'また', '副詞'],
      ['尤も', '尤も', '尤も', 'もっとも', '形状詞'],
      ['こうして', 'こうして', 'こうして', 'こうして', '副詞'],
      ['お金', 'ください', 'ください', 'ください', '動詞'],
    ]) {
      assert(
        examples
          .get(id)
          ?.some((ex) =>
            ex.tokens.some(
              (t) => t.s === surface && t.b === lemma && t.r === reading && t.p === pos,
            ),
          ),
        id,
      );
    }
    for (const id of ['ですから', 'だけど', 'だが']) {
      assert(
        examples.get(id)?.some((ex) => ex.tokens[0].s === id && ex.tokens[0].p === '接続詞'),
        id,
      );
    }
    for (const id of ['０', 'ＯＵＴ', '×']) {
      const mark = examples.get(id)[0].tokens.find((t) => t.b === id);
      assert.equal(mark.f[0].t, id);
      assert.equal(mark.f[0].r, dict[id].r);
    }
    assert(examples.has('留まる'));
    const example = examples.get('留まる')[0];
    assert(!example.tokens.some((t) => matches(entry('留まる', 'とどまる', '2657130'), t)));
  } finally {
    Object.assign(D, keep);
  }
});

/** The compact index names one display form per reading. The source shards
 * independently tell us which senses apply to every other printed form. */
function writtenRoutes() {
  const state = {
    dict: {},
    dictionaryIndex: { shardCount: index.shardCount },
    dictionaryBySeq: new Map(index.entries.map((row) => [row[0], row])),
    dictionarySearchCache: new Map(),
    dictionaryByForm: new Map(),
    dictionaryCompleteForms: new Set(),
    dictionaryDetails: new Map(),
  };
  const api = runInNewContext(
    [
      corridorDeclarations('corridor.js', [
        'KATA_TO_HIRA_OFFSET',
        'GLOSS_MESSY',
        'GLOSS_LEAD',
        'READER_KANA',
        'READER_KANJI',
        'kataToHira',
        'dictionaryRowBySeq',
        'WRITTEN_GLOSS_INDEX',
        'writtenGlosses',
        'searchSpellingHit',
        'dictionaryReadingSummaries',
        'searchResults',
        'readerReadingFits',
        'readerSummaryFor',
        'explicitWordSnapshot',
        'searchNearMisses',
        'entryKanaIndex',
      ]),
      corridorDeclarations('modules/dictionary.mjs', [
        'lookup',
        'entryFactsFor',
        'hiraToKata',
        'dictionaryReadingSupportsForm',
        'dictionaryGlossSummary',
        'dictionarySummaryFor',
        'dictionaryRowsForForm',
        'dictionaryHomographChoices',
        'normalizeGloss',
        'dictionarySearchContext',
        'dictionaryQueryKey',
        'dictionaryCoreMatch',
      ]),
      corridorDeclarations('modules/library.mjs', ['readerChoiceMatch', 'searchRowShownByCore']),
      '({lookup,explicitWordSnapshot,searchResults,searchSpellingHit,dictionaryHomographChoices,readerChoiceMatch,writtenGlosses,dictionaryReadingSummaries,searchNearMisses,WRITTEN_GLOSS_INDEX})',
    ].join('\n'),
    {
      D: state,
      S: {},
      entryFacts,
      rowMeansEntry,
      nonEmptyString: (v) => typeof v === 'string' && !!v.trim(),
      plainRecord: (v) => v && typeof v === 'object',
      owns: (v, k) => Object.hasOwn(v, k),
      wordStudied: () => false,
      nonBlankMeanings: (a) => a.filter(Boolean),
      wordSelection: () => false,
      searchIndex: [],
      buildSearchIndex() {},
      requestDictionarySearch() {},
      ROMAJI: () => '',
      dictionaryInflectionCandidates: () => [],
    },
  );
  return { state, api };
}
test('every permitted spelling and reading has a lead from a sense allowing BOTH forms', () => {
  const { api } = writtenRoutes();
  const projected = {},
    fits = (scope, form) => scope.includes('*') || scope.includes(form);
  const exact = new Map(index.entries.map((row) => [row[0], row]));
  let seen = 0,
    combinations = 0,
    changed = 0;
  for (let shard = 0; shard < index.shardCount; shard++) {
    for (const [seq, spellings, readings, senses] of data(
      'share_alike/dict-v2/' + shard.toString(16).padStart(2, '0'),
    ).entries) {
      seen++;
      const row = exact.get(seq);
      const summaries = api.dictionaryReadingSummaries(row);
      for (const [k, [word]] of spellings.entries())
        for (const [q, [reading, , , scope]] of readings.entries()) {
          if (!fits(scope, word)) continue;
          combinations++;
          const offsets = [];
          let g = 0;
          for (const sense of senses) {
            const allowed = fits(sense[1], word) && fits(sense[2], reading);
            for (const [gloss] of sense[10]) {
              assert.equal(gloss, row[6][g]);
              if (allowed) offsets.push(g);
              g++;
            }
          }
          const expected = offsets.map((offset) => row[6][offset]);
          const prior = summaries[q][2];
          const actual = api.writtenGlosses(row, word, reading);
          if (expected.includes(prior)) {
            assert.equal(actual, null);
            continue;
          }
          changed++;
          (projected[seq] ??= []).push([k, q, ...offsets]);
          assert.deepEqual([...actual], expected, word);
          const result = api.lookup(word, seq, reading);
          assert.equal(result.head, word);
          assert.equal(result.r, reading);
          assert.equal(result.m[0], expected[0]);
          assert.ok(result.m.every((gloss) => expected.includes(gloss)));
          const hit = Object.freeze({
            t: 'word',
            id: word,
            w: word,
            reading,
            r: reading,
            g: prior,
            matchedGloss: prior,
            seq,
            dictionaryRow: row,
          });
          const shown = api.searchSpellingHit(hit);
          assert.equal(shown.g, expected[0]);
          assert.equal(shown.matchedGloss, expected[0]);
          const opened = api.lookup(word, seq, reading, shown.matchedGloss);
          assert.equal(opened.head, word);
          assert.equal(opened.m[0], shown.g);
          assert.equal(opened.r, reading);
          const deliberate = Object.freeze({
            ...hit,
            g: expected.at(-1),
            matchedGloss: expected.at(-1),
          });
          assert.equal(api.searchSpellingHit(deliberate), deliberate);
        }
    }
  }
  assert.equal(seen, 70890);
  // M12 (2026-12-25): the 684 article entries add 1,184 combinations and six written leads (1408680, 1586940, 2035010);
  // the 25 of 2026-12-26 add 39 combinations and no lead
  assert.equal(combinations, 51768);
  assert.equal(changed, 112);
  assert.deepEqual(JSON.parse(JSON.stringify(api.WRITTEN_GLOSS_INDEX)), projected);
}, 15000);

test('printed form survives search, a cold click, the reader and a fresh card, and leaves old answers alone', () => {
  const { api: a, state: s } = writtenRoutes();
  for (const [word, seq, reading, expected] of [
    ['槽', '1602800', 'ふね', 'tank'],
    ['穏和', '1589620', 'おんわ', 'gentle (nature, personality, etc.)'],
    ['祖', '1365040', 'おや', 'founder'],
    ['皇女', '1693760', 'みこ', 'child of an emperor'],
    ['山型', '1755220', 'やまがた', 'mountain shape'],
    ['猫目', '1845620', 'ねこのめ', 'cat-eye style (in makeup)'],
  ]) {
    const row = s.dictionaryBySeq.get(seq);
    const before = JSON.stringify(row);
    const prior = a.dictionaryReadingSummaries(row).find(([kana]) => kana === reading)[2];
    assert.notEqual(prior, expected);
    const old = Object.freeze({
      t: 'word',
      id: word,
      seq,
      w: word,
      r: reading,
      reading,
      g: prior,
      matchedGloss: prior,
      dictionaryRow: row,
    });
    const held = Object.freeze({ r: reading, seq, m: ['my own answer'] });
    for (const worker of [false, true]) {
      if (worker) {
        s.dictionaryIndex = { shardCount: 16 };
        s.dictionarySearchCache.set(word, {
          scored: [{ e: old, score: 100, tie: 0 }],
          near: [old],
        });
        assert.equal(a.searchNearMisses(word)[0].g, expected);
      } else s.dictionaryIndex = { entries: [row] };
      const hit = a.searchResults(word).find((e) => e.seq === seq);
      assert.ok(hit, word);
      assert.equal(hit.w, word);
      assert.equal(hit.g, expected);
      assert.equal(hit.matchedGloss, expected);
      const rec = a.lookup(hit.id, hit.seq, hit.reading, hit.matchedGloss);
      assert.equal(rec.head, word);
      assert.equal(rec.m[0], expected);
      assert.equal(
        a.readerChoiceMatch({ form: word, b: word, r: reading, s: word, reading }, [row]).rows[0]
          .gloss,
        expected,
      );
      assert.equal(
        a.dictionaryHomographChoices(word).find((x) => x.summary[0] === reading).summary[2],
        expected,
      );
      assert.equal(a.explicitWordSnapshot(hit, { deepWords: { [word]: held } }), held);
      const saved = a.explicitWordSnapshot(hit, {});
      assert.equal(saved.m[0], expected);
      assert.ok(!saved.m.includes(prior));
      assert.equal(old.g, prior);
    }
    assert.equal(JSON.stringify(row), before);
  }
});

// The word page takes a sentence only from a text its index was made from, and leaves the others out without a word.
// So whoever corrects a reading in an article, or a line of the collection, has to make the indexes again:
// tools/build-shelf-evidence.mjs and tools/build-example-evidence.mjs, then the two pins in modules/.
test('every article and every shard a word page takes sentences from is the one its index was made from', () => {
  const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
  const file = new Map(
    ['articles/index', 'articles/archive-index'].flatMap((name) =>
      data(name).articles.map((row) => [row.id, row.file.replace(/\.json$/u, '')]),
    ),
  );
  const { docs } = data('articles/shelf-links');
  assert.equal(docs.length, file.size);
  assert.deepEqual(
    docs
      .filter(
        ([id, , , seal]) => sha(shelfArticleMaterial(data(`articles/${file.get(id)}`))) !== seal,
      )
      .map(([id]) => id),
    [],
  );
  const raw = readFileSync(
    new URL('data/share_alike/example-links/lex-manifest.json', CORRIDOR),
    'utf8',
  );
  assert.equal(sha(raw), EXAMPLE_MANIFEST_SHA256);
  const { packs } = JSON.parse(raw);
  assert.equal(packs.length, manifest.sharding.sentenceShards);
  packs.forEach((seal, i) =>
    assert.equal(sha(JSON.stringify(bank(`s-${String(i).padStart(2, '0')}`))), seal, `shard ${i}`),
  );
  // and the app itself accepts every shard: one stale seal and no word has a sentence any more
  const accepted = readExampleManifest(raw, sha);
  assert.ok(accepted);
  for (let i = 0, n = 0; i < 16; n += 1) {
    const form = String.fromCodePoint(0x4e00 + n);
    if (exampleIndexShard(form) !== i) continue;
    const name = `data/share_alike/example-links/lex-${String(i).padStart(2, '0')}.json`;
    assert.ok(
      readExampleIndex(readFileSync(new URL(name, CORRIDOR), 'utf8'), accepted, form, sha),
      name,
    );
    i += 1;
    n = -1;
  }
});
