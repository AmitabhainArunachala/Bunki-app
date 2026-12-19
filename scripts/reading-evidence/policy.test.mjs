/* global structuredClone */
// Narrow, isolated tests. No package, network, persisted state or profile.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  question,
  attest,
  windows,
  exact,
  pinMatches,
  strictCandidate,
  choose,
  digest,
} from './reading-policy.mjs';
import { route, publicEntries, publicSource, authorizedSource } from './generate.mjs';
const grant = { basisRef: 'grant', status: 'allowed' };
function fixture() {
  return {
    id: 'synthetic',
    revisionId: 'assessment-item:synthetic',
    skill: 'vocabulary',
    task: 'kanji-reading',
    rights: { display: { ...grant }, adapt: { ...grant } },
    provenance: { kind: 'original-ai', processRef: 'process' },
    subjects: ['word:毎朝'],
    prompt: '【　】の読み方\n【毎朝】勉強します。',
    response: {
      kind: 'selected',
      answerOptionId: 'a',
      options: [
        { id: 'a', text: 'まいあさ' },
        { id: 'b', text: 'まいちょう' },
        { id: 'c', text: 'めいちょう' },
      ],
    },
  };
}
const form = { sha256: 'fixture', exam: { track: 'N3' } };
const q = () => ({ ...question(fixture()), form });
function entry() {
  return [
    '1000001',
    [['毎朝', 1, []]],
    [
      ['まいあさ', 1, [], ['*']],
      ['まいちょう', 0, [], ['*']],
    ],
    [[['n'], ['*'], ['*'], [], [], [], [], [], [], [], [['fixture', null, null]]]],
  ];
}
test('eligible original public material only, exact grant, no key guessing', () => {
  const item = fixture(),
    src = {
      id: 'one',
      sourceClass: 'original-ai',
      distribution: 'public-candidate',
      processRef: 'process',
      rightsBasis: 'grant',
    },
    entry = { sourceIds: ['one'] };
  assert(authorizedSource(entry, src, item));
  for (const patch of [
    { distribution: 'reference' },
    { rightsBasis: 'other' },
    { sourceClass: 'official' },
    { processRef: 'other' },
  ])
    assert(!authorizedSource(entry, { ...src, ...patch }, item));
  for (const mutate of [
    (x) => (x.response.kind = 'free'),
    (x) => (x.provenance.kind = 'official'),
    (x) => (x.rights.adapt.status = 'denied'),
    (x) => (x.response.answerOptionId = 'absent'),
    (x) => (x.response.options[1].id = 'a'),
    (x) => (x.response.options[1].text = 'まいあさ'),
    (x) => (x.prompt += '【朝】'),
    (x) => (x.prompt = '毎朝'),
    (x) => (x.prompt = '【毎朝】】'),
    (x) => (x.response.options[0].text = '毎朝'),
    (x) => (x.skill = 'listening'),
  ]) {
    const bad = fixture();
    mutate(bad);
    assert.equal(question(bad), null);
  }
  const clean = {
    id: 'f',
    availability: { ready: true },
    mode: 'written',
    sourceClass: 'original-ai',
    skillCounts: { listening: 0 },
    editorialAtStart: { status: 'ai-reviewed-practice' },
    mediaAssets: [],
    officialScoreCalibrated: false,
  };
  const body = {
    entries: [
      clean,
      { ...clean, id: 'p', privatePack: true },
      { ...clean, id: 'l', skillCounts: { listening: 1 } },
      { ...clean, id: 'u', availability: { ready: false } },
    ],
    archivedEntries: [{ ...clean, id: 'archive' }],
  };
  const catalog = { schema: 'kairo-assessment-catalog/1', revision: digest(body), ...body };
  assert.deepEqual(
    publicEntries(catalog, () => true),
    [clean],
  );
  assert.deepEqual(
    publicEntries(catalog, () => false),
    [],
  );
  catalog.entries.reverse();
  assert.throws(() => publicEntries(catalog, () => true));
});
test('spelling, reading, sense and usage restrictions cannot be bypassed by a summary hit', () => {
  assert.equal(route('1524700'), 14);
  assert.equal(route('1580490'), 4);
  const states = (rows) => attest(q(), rows).choices.map((x) => x.state);
  assert.deepEqual(states([entry()]), ['shared', 'unlisted']);
  assert.deepEqual(states([]), ['unlisted', 'unlisted']);
  assert.equal(states([entry(), entry()])[0], 'review');
  for (const mutate of [
    (d) => (d[1][0][2] = ['rK']),
    (d) => (d[2][1][2] = ['rk']),
    (d) => (d[2][1][3] = ['別']),
    (d) => (d[2][0][3] = ['別']),
    (d) => (d[3][0][1] = ['別']),
    (d) => (d[3][0][2] = ['まいあさ']),
    (d) => (d[3][0][5] = ['comp']),
    (d) => (d[3][0][6] = ['ksb']),
    (d) => (d[3][0][7] = ['arch']),
    (d) => (d[3][0][8] = ['usually ironic']),
    (d) => d[3].push(structuredClone(d[3][0])),
    (d) => (d[3][0][10][0][2] = 'fig'),
    (d) => (d[3][0][10] = []),
  ]) {
    const d = entry();
    mutate(d);
    assert(!states([d]).includes('shared'));
  }
  const item = fixture();
  item.subjects = ['word:朝'];
  assert(attest(question(item), [entry()]).choices.every((row) => row.state === 'surface-only'));
});
const article = () => ({
  id: 'public',
  file: 'public.json',
  pool: 'original',
  authorLevel: 'N4',
  title: '題',
  text: '𠮷田は毎朝走る。',
  tokens: [
    { s: '𠮷田' },
    { s: 'は', p: '助詞' },
    { s: '毎朝', b: '毎朝', r: 'まいあさ', f: [{ t: '毎朝', r: 'まいあさ' }], p: '名詞', c: true },
    { s: '走る', p: '動詞' },
    { s: '。' },
  ],
});
test('exact UTF-16 and token coordinates, repeated sentences and no retargeting a stale receipt', () => {
  const a = article(),
    item = q(),
    line = a.text;
  a.tokens.push(...structuredClone(a.tokens));
  a.text += '\n' + line;
  a.paras = [5];
  const [first, second] = windows(a, () => true);
  assert.deepEqual(
    [first.from, first.to, second.from, second.to, second.token],
    [0, line.length, line.length + 1, a.text.length, 7],
  );
  assert(exact(item, a, second));
  const pin = {
    article: a.id,
    sourceTitle: a.title,
    sourceLevel: a.authorLevel,
    sentence: line,
    term: item.term,
    reading: item.key.text,
    formSha256: form.sha256,
    questionLevel: form.exam.track,
    itemRevision: item.item.revisionId,
    sourceSha256: 'hash',
    token: 7,
    fromToken: 5,
    throughExclusive: 10,
  };
  const matches = (x, w) => pinMatches(x, item, { body: a, hash: 'hash' }, w);
  assert(matches(pin, second));
  assert(!matches(pin, first));
  for (const field of Object.keys(pin))
    assert(!matches({ ...pin, [field]: 'different' }, second), field);
  const proof = attest(item, [entry()]);
  assert(!strictCandidate(item, proof, a, second));
  const d = entry();
  d[2].pop();
  const unique = attest(item, [d]);
  assert(strictCandidate(item, unique, a, second));
  assert(!strictCandidate(item, unique, { ...a, authorLevel: 'N1' }, second));
  const row = { text: '短い。', article: 'A', distance: 0, token: 2, pinned: false };
  const reviewed = { ...row, pinned: true, article: 'Z', distance: 2 };
  assert.equal(choose([row, reviewed]), reviewed);
  assert.equal(choose([reviewed, row]), reviewed);
  assert.equal(choose([]), null);
});
test('no preview, hidden material, mismatched pronunciation, copied prompt or ambiguous target', () => {
  const api = { publicArticle: (r) => !r.private && !r.personal && !r.hidden };
  const visible = (x, h = new Set()) => publicSource(x, h, api);
  assert(visible(article()));
  assert(!visible(article(), new Set(['public'])));
  for (const bad of [
    { private: true },
    { personal: true },
    { hidden: true },
    { libraryCandidate: {} },
    { privatePack: true },
    { file: '../anything.json' },
    { file: 'archive/x.json' },
    { pool: 'unverified' },
  ])
    assert(!visible({ ...article(), ...bad }));
  assert.deepEqual(
    windows(article(), () => false),
    [],
  );
  for (const mutate of [
    (a) => (a.tokens[2].c = false),
    (a) => (a.tokens[2].b = '朝'),
    (a) => (a.tokens[2].f[0].r = 'まいちょう'),
    (a) => (a.text += '余分'),
    (a) => (a.text = '置き換え'),
    (a) => {
      a.tokens[0].s = '毎朝';
      a.text = '毎朝は毎朝走る。';
    },
  ]) {
    const a = article();
    mutate(a);
    assert.deepEqual(
      windows(a, () => true),
      [],
    );
  }
  const a = article(),
    w = windows(a, () => true)[0];
  assert(!exact({ ...q(), literal: false }, a, w));
  assert(!exact(q(), a, { ...w, sentence: '毎朝まいあさ。' }));
  assert(!exact(q(), a, { ...w, sentence: '毎朝勉強します。' }));
  a.tokens[2].r = 'まいちょう';
  assert(!exact(q(), a, w));
});
