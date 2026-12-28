import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const site = resolve(process.env.KAIRO_SITE_DIR || 'prototypes/corridor');
assert(site);
const get = (file) => readFileSync(resolve(site, file), 'utf8');
const m = await import(pathToFileURL(resolve(site, 'modules/word-examples.mjs')));
const { automaticExampleLine: offer, automaticExample, discoveryArticle, createWordExamples } = m;
function actual(file, name, context) {
  const source = get(file),
    start = source.indexOf('function ' + name + '('),
    stop = source.indexOf('\n}', start);
  assert(start >= 0 && stop > start, name);
  return vm.runInNewContext('(' + source.slice(start, stop + 2) + ')', context);
}

const token = (s, r = s) => ({ s, b: s, r, c: true, p: '名詞' });
const term = '窓',
  reading = 'まど';
const make = (tail, type = 'exact') => ({
  seq: '7',
  reading: type === 'exact' ? reading : 'そう',
  fit: type,
  bank: true,
  tokens: [token(term, reading), token(tail), token('。')],
  targetOffset: 0,
  en: 'A real use.',
});
const bad = make('のそばで殺人が起きた'),
  good = make('を閉めた');
const ja = (row) => row.tokens.map((t) => t.s).join('');
function desk(rows = [bad, good]) {
  return createWordExamples({
    generation: () => 1,
    allowed: () => true,
    article: () => null,
    defaultEntry: () => ({ reading, seq: '7' }),
    resolve: async () => ({
      complete: true,
      exact: structuredClone(rows),
      alternate: [make('のそばで死亡した', 'alternate')],
    }),
  });
}
test('screening is prior to display limits and distinct from an incomplete fetch', async () => {
  const d = desk();
  const got = await d.ensure(term);
  assert.deepEqual(got.map(ja), [ja(good)]);
  assert.equal(ja(d.find(term, 1)[0]), ja(good));
  assert.deepEqual(d.alternate(term), []);
  assert.equal(d.status(term), 'ready');
  const none = desk([bad]);
  assert.deepEqual(await none.ensure(term), []);
  assert.deepEqual(none.find(term, 6), []);
  assert.equal(none.status(term), 'ready');
  // Historical proof still names the exact bank line. It is not an automatic offer.
  assert.equal(none.hasBankLine(term, ja(bad)), true);
  assert.equal(none.hasBankLine(term, '別の文。'), false);
});
test('a pending cloze survives only with an answer-bound matcher and the actual locked line', async () => {
  const d = desk([bad]);
  const req = d.forAnswer((t) => t.s === term, { status: 'available', reading, seq: '7' });
  await d.ensure(term, null, req);
  assert.deepEqual(d.find(term, 1, null, req), []);
  const unbound = (t) => t.s === term;
  assert.deepEqual(
    d.find(term, 1, null, unbound, () => true),
    [],
  );
  const match = d.find(term, 1, null, req, (x) => ja(x) === ja(bad));
  assert.equal(match.length, 1);
  assert.equal(ja(match[0]), ja(bad));
  assert.deepEqual(
    d.find(term, 1, null, req, (x) => ja(x) === ja(good)),
    [],
  );
  assert.deepEqual(d.find(term, 1, null, req), []);
});
test('same warm passage can feed legacy dictionary and kanji web without consuming a bad first slot', () => {
  const part = (row) => row.tokens.map((t) => ({ ...t }));
  const p = { id: 'legit', tokens: [...part(bad), ...part(good)] };
  const preview = { id: 'candidate', tokens: part(good), libraryCandidate: { installable: false } };
  const D = {
    automaticExample,
    discoveryArticle,
    passages: [preview, p],
    libraryDiscoverable: () => true,
  };
  const context = {
    D,
    learnerSourceLabel: (p) => p.id,
    bankExamplesFor: () => [],
    wwPassageIndex: () => ({ text: term, bases: new Set([term]) }),
  };
  context.articleEnglish = actual('corridor.js', 'articleEnglish', context);
  const find = actual('modules/dictionary.mjs', 'findExamples', context);
  context.wwSentences = actual('modules/worlds.mjs', 'wwSentences', context);
  const kanji = actual('modules/worlds.mjs', 'wwKanjiPassage', context);
  const word = actual('modules/worlds.mjs', 'wwPassages', context);
  for (const item of [find(term, 1)[0], kanji(term), word(term, 1)[0]]) {
    assert.equal(item.passage, 'legit');
    assert.equal(item.start, bad.tokens.length);
    assert.equal(ja(item), ja(good));
  }
  const own = actual('modules/dictionary.mjs', 'exampleOrder', {
    D,
    ownSentenceExample: () => ({ ...bad, passage: 'legit', start: 0 }),
    SHORT_EXAMPLE_CHARS: 40,
  });
  const page = own({ from: { passage: 'legit', index: 0 } }, find(term, 6));
  assert.equal(ja(page.first[0]), ja(bad), 'chosen origin must be kept verbatim');
  assert.equal(page.first.length, 1);
  assert.equal(ja(page.more[0]), ja(good));
  // When translations arrive, use the surviving sentence's exact token range.
  p.english = [
    [0, bad.tokens.length, 'Previous line.'],
    [bad.tokens.length, p.tokens.length, 'I closed it.'],
  ];
  assert.equal(find(term, 1)[0].en, 'I closed it.');
});

test('inactive visibility policy still excludes a loaded preview in the actual host options', () => {
  const D = {
    libraryVisibility: null,
    libraryDiscoverable: (p) => !p.libraryCandidate,
    passages: [{ id: 'official' }, { id: 'preview', libraryCandidate: { installable: false } }],
  };
  const options = actual('corridor.js', 'sentenceReadingOptions', {
    D,
    S: {},
    readingModule: { readingSettings: () => ({ startingLevel: 'N4', challenge: 'comfortable' }) },
    readingAtLevel: (settings) => settings,
  });
  assert.deepEqual([...options(null).candidateIds], ['official']);
});

test('Practice once never borrows English from a different Japanese sentence', () => {
  const raw = get('corridor.js');
  const begin = raw.indexOf('const contextExample = !node.contextSentence');
  const end = raw.indexOf('const contextVoiceSource = contextExample', begin);
  assert(begin > 0 && end > begin);
  const read = (node, ownEx = null) =>
    vm.runInNewContext(raw.slice(begin, end) + '\n[contextSentence,contextSentenceEn].join("|")', {
      node,
      ownEx,
      exampleText: ja,
      leadExamples: [good],
    });
  assert.equal(read({ contextSentence: '窓から山が見える。' }), '窓から山が見える。|');
  assert.equal(
    read({ contextSentence: '窓から山が見える。', contextSentenceEn: 'I can see a mountain.' }),
    '窓から山が見える。|I can see a mountain.',
  );
  assert.equal(read({}, bad), ja(bad) + '|' + bad.en);
  assert.equal(read({}), ja(good) + '|' + good.en);
});

test('host can derive the exact interrupted face after screening without revealing it in a new review', async () => {
  const service = desk([bad]);
  const D = { exampleDesk: service };
  const answer = { status: 'available', source: 'core', head: term, reading, seq: '7' };
  const item = { t: 'word', id: term };
  const globals = vm.createContext({
    D,
    savedAnswerFor: () => answer,
    kataToHira: (x) => x,
    tokenReading: (t) => t.r,
    exampleIdentity: (id) => ({ forms: new Set([id]) }),
    READER_KANA: /^[ぁ-ん]+$/u,
  });
  for (const name of ['reviewTokenMatcher', 'findExamples'])
    globals[name] = actual('modules/dictionary.mjs', name, globals);
  for (const name of [
    'pendingReviewFingerprint',
    'pendingReviewArticleSig',
    'cloneClozeSnapshot',
    'pendingReviewClozeRecord',
    'pendingReviewClozeMatches',
    'pendingReviewClozeCandidates',
    'derivePendingCloze',
  ])
    globals[name] = actual('corridor.js', name, globals);
  const record = globals.pendingReviewClozeRecord(bad);
  assert.equal(record.src, 'b');
  assert.equal(JSON.stringify(record).includes(term), false);
  const matches = globals.reviewTokenMatcher(term, answer);
  await service.ensure(term, null, matches);
  assert.equal(globals.findExamples(term, 4, null, matches).length, 0);
  assert.equal(ja(globals.derivePendingCloze(item, 'cloze', record)), ja(bad));
  assert.equal(
    globals.derivePendingCloze(item, 'cloze', globals.pendingReviewClozeRecord(good)),
    null,
  );
  assert.equal(
    globals.derivePendingCloze(
      item,
      'cloze',
      globals.pendingReviewClozeRecord({ ...bad, passage: 'other', start: 0 }),
    ),
    null,
  );
  assert.equal(
    globals.derivePendingCloze(
      item,
      'cloze',
      globals.pendingReviewClozeRecord({
        ...bad,
        tokens: bad.tokens.map((t, i) => (i === 0 ? { ...t, r: 'そう' } : t)),
      }),
    ),
    null,
  );
  assert.equal(globals.derivePendingCloze(item, 'printed', record), null);
  assert.equal(globals.findExamples(term, 4, null, matches).length, 0);
});
test('a following publisher is checked at the exact word, without dropping the independent noun', () => {
  const outlet = [
    token('本日'),
    token('発行'),
    token('の'),
    token('夕陽'),
    token('新聞'),
    token('です'),
    token('。'),
  ];
  assert.equal(
    automaticExample({ tokens: outlet, targetOffset: 3, en: "Today's issue of the Yuhi Shimbun." }),
    false,
  );
  assert.equal(automaticExample({ tokens: outlet, targetOffset: 4 }), true);
  assert.equal(
    automaticExample({
      tokens: [token('夕陽'), token('が'), token('きれい'), token('。')],
      targetOffset: 0,
    }),
    true,
  );
  assert.equal(offer('昨夜の報道を読む。', '', '通信によれば'), false);
  assert.equal(offer('昨日新聞を買った。', '', '新聞を買った。'), true);
});
test('the automatic teaching line screens before truncation in both languages without censoring a substring', () => {
  for (const [ja, en] of [
    ['必死に走った。', 'I ran as hard as I could.'],
    ['死ねばどうなるか。', 'What happens when you die?'],
    ['何もせず時間をつぶした。', 'I did nothing to kill time.'],
    ['裸眼で見える。', 'Visible to the naked eye.'],
    ['服はユニセックスです。', 'The clothes are unisex.'],
    ['グレイプジュースです。', 'Grape juice.'],
  ])
    assert.equal(offer(ja, en), true, ja);
  for (const [ja, en] of [
    ['お前を殺してやる。', ''],
    ['あいつを殺してくれ。', ''],
    ['事故の死因は窒息死だった。', ''],
    ['「死ね！」と言った。', ''],
    ['グラウンドで銃をあわせろ。', ''],
    ['彼はそう言った。', 'He said he would kill you.'],
  ])
    assert.equal(offer(ja, en), false, ja);
});
