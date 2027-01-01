// All events and texts are invented. No user profile, storage, browser, host or scheduler.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  makeOccurrence,
  nextEncounter,
} from '../../prototypes/corridor/modules/second-encounter.mjs';
import { projectEncounterEvidence as project } from '../../prototypes/corridor/modules/encounter-evidence.mjs';

const ink = (s) => ({ s, c: false });
const w = (s, r, b = s) => ({ s, b, c: true, r });
const sky = w('空', 'そら');
const mark = ink('。');
const page = (slug, tokens) => {
  const id = 'bunki-graded-n3-' + slug;
  return {
    id,
    file: id + '.json',
    lane: 'graded',
    pool: 'original',
    licence: 'Bunki original',
    authorLevel: 'N3',
    source: 'bunki-original-reading-catalog',
    truncated: false,
    tokens,
  };
};
const blue = page('blue', [ink('青い'), sky, mark, ink('遠い'), sky, mark]);
const rain = page('rain', [ink('雨の'), sky, mark]);
const bowl = page('dish', [w('空', 'から'), ink('の皿'), mark]);
const echo = page('repeat', [
  sky,
  ink('と'),
  sky,
  mark,
  ink('夜の'),
  sky,
  mark,
  ink('夜の'),
  sky,
  mark,
]);
const song = page('song', [ink('また'), w('歌っ', 'うたっ', '歌う'), ink('た'), mark]);
const articles = [blue, rain, bowl, echo, song];
const at = makeOccurrence;
const a = at(blue, 1),
  b = at(blue, 4),
  c = at(rain, 1);
const eligible = (id) => articles.some((p) => p.id === id);
const q = { origin: a, candidates: [b, c], articles, eligible, personalHost: false };
const run = (extra = {}) => project({ ...q, ...extra });
const capture = (t, id = 'cap:1:1', ts = 10, kind = 'lookup') => ({
  id,
  ts,
  kind,
  surface: t.surface,
  lemma: t.word,
  reading: t.reading,
  targetTaskKey: null,
  contextTaskKey: t.passage,
  contextSentence: t.quote,
  source: { context: t.quote },
});
const replica = (t, id, ts, kind) => ({
  ...capture(t, id, ts, kind),
  location: 'typed',
  source: { venue: 'bunki-corridor', context: t.quote, corridorContextKey: t.passage },
});
const keep = (t, ts = 11) => ({
  t: 'word',
  id: t.word,
  ts,
  cueReading: t.reading,
  from: { passage: t.passage, index: t.index },
  ctx: { p: t.passage, i: t.index, scope: 'sent' },
});
const event = (kind, at, anchor) => ({ kind, at, anchor });
const answer = (extra = {}) => ({
  status: 'available',
  reason: null,
  source: 'core',
  seq: null,
  reading: 'そら',
  ...extra,
});

test('exact context separates raw rows despite the shared aggregate combining their signals', () => {
  const caps = [
    capture(a, 'first', 1),
    capture(b, 'second', 2, 'unsure'),
    replica(c, 'third', 3, 'known'),
    replica(a, 'fourth', 4, 'unknown'),
  ];
  const history = run({ captures: caps, taken: [keep(a, 5)] });
  assert.deepEqual(history, [
    event('seen', 1, a),
    event('confused', 2, b),
    event('seen', 3, c),
    event('confused', 4, a),
    event('kept', 5, a),
  ]);
  const aggregate = {
    id: 'first',
    timestamp: 2,
    signal: 'unsure',
    surface: a.surface,
    lemma: a.word,
    reading: a.reading,
    contextTaskKey: a.passage,
    contextSentence: a.quote,
    count: 2,
    captureIds: ['first', 'second'],
    status: 'scheduled',
  };
  assert.deepEqual(run({ captures: [aggregate], encounters: [aggregate] }), []);
  assert.deepEqual(run({ captures: [{ ...capture(a), ...aggregate }] }), []);
  assert.equal(
    nextEncounter({ mode: 'after-attempt', origin: a, candidates: [c], history }).evidence.target,
    'seen',
  );
});

test('a tap needs all four lexical/context fields, a matching source and an unambiguous identity', () => {
  const local = capture(a),
    paired = replica(a);
  assert.deepEqual(run({ captures: [{ ...local, reading: 'ソラ' }] }), [event('seen', 10, a)]);
  for (const delta of [
    { surface: 'から' },
    { lemma: '晴れ' },
    { reading: 'から' },
    { reading: 'そ ら' },
    { reading: '' },
    { reading: null },
    { kind: 'correction' },
    { kind: 'recalled' },
    { kind: 'grade' },
    { kind: 'right' },
    { ts: -1 },
    { ts: NaN },
    { ts: '10' },
    { ts: Infinity },
    { id: ' ' },
    { contextTaskKey: rain.id },
    { contextSentence: '別の空。' },
    { source: { context: b.quote } },
    { source: {} },
    { source: null },
    { private: true },
    { personalHost: true },
    { sourceContextRef: 'teacher-context:synthetic' },
    { undoneAt: 31 },
  ])
    assert.deepEqual(run({ captures: [{ ...local, ...delta }] }), []);
  for (const delta of [
    { venue: 'external' },
    { passage: rain.id },
    { corridorContextKey: rain.id },
    { private: true },
  ]) {
    assert.deepEqual(
      run({ captures: [{ ...paired, source: { ...paired.source, ...delta } }] }),
      [],
    );
  }
  assert.deepEqual(run({ captures: [{ ...paired, location: 'definition' }] }), []);
  assert.deepEqual(run({ captures: [local, { ...local, kind: 'unknown' }] }), []);
  const verb = at(song, 1);
  assert.deepEqual(run({ origin: verb, candidates: [], captures: [capture(verb)] }), [
    event('seen', 10, verb),
  ]);
  assert.deepEqual(
    run({ origin: verb, captures: [{ ...capture(verb), surface: '歌う', reading: 'うたう' }] }),
    [],
  );
});

test('a context string has no offset, whereas a saved Keep has an exact current index', () => {
  for (const index of [0, 2, 5, 8]) {
    const t = at(echo, index);
    const k = keep(t);
    assert.deepEqual(run({ origin: t, candidates: [], captures: [capture(t)] }), []);
    assert.deepEqual(run({ origin: t, candidates: [], taken: [k] }), [event('kept', 11, t)]);
    assert.deepEqual(run({ origin: t, candidates: [], taken: [{ ...k, from: null }] }), []);
  }
  const shifted = { ...blue, tokens: [ink('青'), ink('い'), sky, mark, ink('遠い'), sky, mark] };
  const rebound = at(shifted, 2);
  const opts = { articles: [shifted], candidates: [], captures: [capture(a)] };
  assert.deepEqual(run({ ...opts, taken: [keep(a)] }), [event('seen', 10, rebound)]);
  assert.deepEqual(run({ ...opts, taken: [keep(rebound)] }), [
    event('seen', 10, rebound),
    event('kept', 11, rebound),
  ]);
});

test('a live Keep needs a source, the chosen reading, and consistency with the stored answer', () => {
  const k = keep(a),
    noCue = { ...k };
  delete noCue.cueReading;
  const yes = [event('kept', 11, a)];
  assert.deepEqual(run({ taken: [{ ...k, cueReading: 'ソラ', started: 2 }] }), yes);
  assert.deepEqual(run({ taken: [{ ...k, from: null, ctx: { ...k.ctx, scope: 'para' } }] }), yes);
  assert.deepEqual(run({ taken: [noCue] }), []);
  const calls = [];
  assert.deepEqual(
    run({
      taken: [noCue],
      savedAnswerFor: (item) => {
        calls.push(item);
        return answer();
      },
    }),
    yes,
  );
  assert.deepEqual(calls, [{ t: 'word', id: '空' }]);
  const seq = { ...k, entrySeq: '77' };
  assert.deepEqual(run({ taken: [seq] }), []);
  assert.deepEqual(
    run({ taken: [seq], savedAnswerFor: () => answer({ seq: '77', source: 'selection' }) }),
    yes,
  );
  assert.deepEqual(
    run({ taken: [seq], savedAnswerFor: () => answer({ seq: '78', source: 'selection' }) }),
    [],
  );
  for (const resolver of [
    () => null,
    () => answer({ reading: 'から' }),
    () => answer({ status: 'mismatch' }),
    () => answer({ status: 'unavailable' }),
    () => answer({ source: 'guess' }),
    () => {
      throw Error('stale');
    },
    async () => answer(),
  ]) {
    assert.deepEqual(run({ taken: [k], savedAnswerFor: resolver }), []);
  }
  for (const delta of [
    { t: 'kanji' },
    { id: '雨' },
    { ts: NaN },
    { ts: -1 },
    { ts: '11' },
    { ctx: null },
    { ctx: { ...k.ctx, scope: 'line' } },
    { ctx: { ...k.ctx, i: '1' } },
    { ctx: { ...k.ctx, i: 4 } },
    { from: { passage: c.passage, index: 1 } },
    { cueReading: 'から' },
    { reading: 'から' },
    { entrySeq: 77 },
    { by: 'sensei' },
    { private: true },
    { personalHost: true },
    { sourceContextRef: 'teacher-context:synthetic' },
    { undoneAt: 23 },
    { removed: true },
    { suppressed: true },
  ])
    assert.deepEqual(run({ taken: [{ ...k, ...delta }] }), []);
  assert.deepEqual(run({ taken: [k, keep(b)] }), []);
});

test('wrong source, stale or hidden origin and private hosts yield nothing', () => {
  const guarded = {
    get captures() {
      throw Error('private');
    },
    get articles() {
      throw Error('private');
    },
    get origin() {
      throw Error('private');
    },
  };
  for (const personalHost of [true, null, undefined, 0]) {
    assert.deepEqual(
      project(
        Object.defineProperty(guarded, 'personalHost', { value: personalHost, configurable: true }),
      ),
      [],
    );
  }
  for (const absent of [null, undefined, {}, false]) assert.deepEqual(project(absent), []);
  for (const delta of [
    { eligible: undefined },
    { eligible: () => false },
    { eligible: () => Promise.resolve(true) },
    {
      eligible: () => {
        throw Error('denied');
      },
    },
    { articles: [blue, blue, rain] },
    { articles: [rain] },
    { articles: [{ ...blue, pool: 'private' }, rain] },
    { articles: [{ ...blue, hidden: true }, rain] },
    { articles: [{ ...blue, tokens: [null] }, rain] },
    { origin: { ...a, quote: '別の空。' } },
    { origin: { ...a, word: '雨' } },
    { origin: null },
  ])
    assert.deepEqual(run({ captures: [capture(c)], ...delta }), []);
  assert.deepEqual(run({ eligible: (id) => id !== rain.id, captures: [capture(c)] }), []);
  assert.deepEqual(run({ captures: [capture(c)], candidates: [{ ...c, reading: 'から' }] }), []);
  assert.deepEqual(run({ taken: [keep(c)], candidates: [] }), []);
});

test('no scheduling or self-rating signal can become an occurrence-level recall', () => {
  const grade = {
    id: 'review',
    taskKey: a.passage,
    at: 13,
    rawRating: 4,
    effectiveRating: 4,
    undoneAt: null,
    uncued: true,
    correct: true,
    anchor: a,
    kind: 'recalled',
    committed: true,
  };
  const extra = {
    reviews: [grade],
    grades: [grade],
    proof: grade,
    fsrsProjection: { reviews: [grade] },
    history: [grade],
    met: { entries: { lookup: grade } },
    observations: [grade],
    captures: [grade],
  };
  assert.deepEqual(run(extra), []);
  assert.deepEqual(
    run({
      ...extra,
      captures: [capture(a, 'id', 11, 'known')],
      taken: [{ ...keep(a, 12), started: 12 }],
    }),
    [event('seen', 11, a), event('kept', 12, a)],
  );
});

test('no record metadata escapes, no input mutation, stable ties and idempotence', () => {
  const tagged = { ...a, privateNote: 'do not carry this', grade: 4 };
  const inputs = {
    ...q,
    origin: tagged,
    candidates: [a, b, c, null],
    captures: [
      null,
      capture(c, '3', 0),
      capture(a, '2', 0),
      capture(a, '4', 0),
      replica(b, '1', 0, 'unknown'),
    ],
    taken: [null, keep(a, 0)],
  };
  const before = structuredClone(inputs.captures);
  const out = project(inputs);
  assert.deepEqual(out, [
    event('confused', 0, b),
    event('kept', 0, a),
    event('seen', 0, a),
    event('seen', 0, c),
  ]);
  assert.notEqual(out[2].anchor, a);
  assert.deepEqual(
    project({ ...inputs, captures: [...inputs.captures].reverse(), candidates: [c, b, a] }),
    out,
  );
  assert.deepEqual(inputs.captures, before);
  assert.deepEqual(run({ captures: new Array(2), taken: [null, {}] }), []);
});

test('paired replay envelopes retain historical captures, and never export replica metadata', () => {
  const paired = (t, seq, kind, ts) => ({
    ...replica(t, 'synthetic-' + ts, ts, kind),
    install: 'synthetic-device',
    seq,
  });
  const rows = [
    paired(a, 12, 'lookup', 1),
    paired(b, 13, 'unsure', 2),
    paired(c, null, 'known', 3),
  ];
  const expected = [event('seen', 1, a), event('confused', 2, b), event('seen', 3, c)];
  assert.deepEqual(run({ captures: rows }), expected);
  assert.deepEqual(
    run({
      captures: rows.map(({ targetTaskKey, ...rest }) => ({
        ...rest,
        targetTaskKey: targetTaskKey ?? '["n","vocabulary.read.v1","p"]',
      })),
    }),
    expected,
  );
  for (const malformed of [
    { install: '' },
    { seq: NaN },
    { seq: '1' },
    { seq: -1 },
    { install: false },
    { signal: 'known' },
    { count: 1 },
    { private: true },
    { sourceContextRef: 'private' },
  ]) {
    assert.deepEqual(run({ captures: [{ ...rows[0], ...malformed }] }), []);
  }
  assert.deepEqual(
    run({ captures: [{ ...rows[0], source: { ...rows[0].source, private: true } }] }),
    [],
  );
});

test('the current source must be public and an explicit resolver must prove its saved identity', () => {
  for (const flags of [
    { private: true },
    { personalHost: true },
    { sourceContextRef: 'teacher-context:private' },
  ]) {
    assert.deepEqual(run({ articles: [{ ...blue, ...flags }, rain], captures: [capture(c)] }), []);
  }
  const k = keep(a);
  assert.deepEqual(run({ taken: [k], savedAnswerFor: {} }), []);
  assert.deepEqual(run({ taken: [k, { ...k, private: true }] }), []);
  const row = { ...k, entrySeq: '17' };
  const choose = () => answer({ source: 'selection', seq: '17' });
  const sequence = (seq) => [
    { ...blue, tokens: blue.tokens.map((t, i) => (i === a.index ? { ...t, seq } : t)) },
  ];
  assert.deepEqual(run({ articles: sequence(17), taken: [row], savedAnswerFor: choose }), [
    event('kept', 11, a),
  ]);
  assert.deepEqual(run({ articles: sequence('18'), taken: [row], savedAnswerFor: choose }), []);
  assert.deepEqual(
    run({ articles: sequence(17), taken: [row], savedAnswerFor: () => answer({ seq: '17' }) }),
    [],
  );
  let visits = 0;
  const denied = {
    ...q,
    eligible: () => false,
    get taken() {
      visits++;
      return [k];
    },
    get captures() {
      visits++;
      return [capture(a)];
    },
  };
  assert.deepEqual(project(denied), []);
  assert.equal(visits, 0);
});

test('follow the Reader privacy and uniqueness rules before resolving a Keep', () => {
  const row = keep(a);
  let calls = 0;
  const resolver = () => {
    calls++;
    return answer();
  };
  const teacher = { t: 'word', id: row.id, by: 'sensei', ts: 1, from: null };
  for (const delta of [
    { taken: [teacher, row] },
    { taken: [row, teacher] },
    { taken: [row, { ...row, removed: true }] },
    { taken: [{ ...row, sourceContext: { id: 'synthetic' } }] },
    { taken: [{ ...row, by: 'sensei' }] },
  ]) {
    assert.deepEqual(run({ ...delta, savedAnswerFor: resolver }), []);
  }
  assert.equal(calls, 0);
  for (const flags of [{ by: 'sensei' }, { sourceContext: { id: 'synthetic' } }]) {
    assert.deepEqual(run({ articles: [{ ...blue, ...flags }, rain], captures: [capture(c)] }), []);
    assert.deepEqual(run({ articles: [blue, { ...rain, ...flags }], captures: [capture(c)] }), []);
  }
  assert.deepEqual(run({ taken: [row, { ...teacher, t: 'kanji' }], savedAnswerFor: resolver }), [
    event('kept', 11, a),
  ]);
  assert.equal(calls, 1);
});

test('no conflicting lexical sequence can stand in for the pinned Reader identity', () => {
  const k = { ...keep(a), entrySeq: '17' };
  const choose = () => answer({ source: 'selection', seq: '17' });
  const source = (fields) => [
    { ...blue, tokens: blue.tokens.map((t, i) => (i === a.index ? { ...t, ...fields } : t)) },
  ];
  const saved = (fields, row = k, resolver = choose) =>
    run({ articles: source(fields), taken: [row], savedAnswerFor: resolver });
  const yes = [event('kept', 11, a)];
  assert.deepEqual(saved({ entrySeq: '17', seq: 17 }, { ...k, seq: 17 }), yes);
  assert.deepEqual(saved({ seq: null, entrySeq: null }), yes);
  for (const fields of [
    { seq: {} },
    { entrySeq: '18' },
    { seq: 18, entrySeq: '17' },
    { seq: '17', entrySeq: '18' },
    { seq: 17.1 },
    { seq: -17 },
  ])
    assert.deepEqual(saved(fields), []);
  assert.deepEqual(saved({}, { ...k, seq: 18 }), []);
  assert.deepEqual(saved({}, { ...keep(a), seq: 18 }), []);
  assert.deepEqual(
    saved({}, { ...keep(a), seq: 17 }, () => answer({ source: 'selection', seq: 18 })),
    [],
  );
  assert.deepEqual(
    saved({}, k, () => answer({ source: 'selection', seq: 17 })),
    yes,
  );
});

test('a paragraph-bounded capture and the old full quote return the same fresh anchor', () => {
  const p = { ...page('dawn', [w('朝', 'あさ'), ink('遠い'), sky, mark]), paras: [1] };
  const morning = at(p, 0),
    t = at(p, 2);
  const seen = capture({ ...t, quote: '遠い空。' });
  const options = {
    origin: t,
    candidates: [],
    articles: [p],
    eligible: (id) => id === p.id,
    freshInvitation: true,
  };
  const read = (rows, extra = {}) => run({ ...options, captures: rows, ...extra });
  const expected = [event('seen', 10, t)];
  assert.equal(t.quote, '朝遠い空。');
  assert.deepEqual(read([capture(t)]), expected);
  assert.deepEqual(read([seen], { origin: { ...t, index: 0 } }), expected);
  assert.deepEqual(read([seen, capture(t, 'prior')]), expected);
  assert.deepEqual(read([capture({ ...morning, quote: '朝' })], { origin: morning }), [
    event('seen', 10, morning),
  ]);
  assert.deepEqual(read([replica({ ...t, quote: '遠い空。' }, 'remote', 10, 'lookup')]), expected);
  assert.deepEqual(read([capture(t, 'then', 8, 'unknown'), { ...seen, kind: 'known' }]), expected);
  assert.deepEqual(read([seen, seen]), []);
  for (const bad of [
    { reading: 'から' },
    { lemma: '朝' },
    { surface: '朝' },
    { contextTaskKey: rain.id },
    { source: { context: t.quote } },
    { private: true },
  ])
    assert.deepEqual(read([{ ...seen, ...bad }]), []);
  for (const quote of ['空。', '遠い空', '遠い空！', ' 遠い空。'])
    assert.deepEqual(read([capture({ ...t, quote })]), []);
  for (const bad of [{ quote: '遠い空。', offset: 2 }, { nth: 1 }, { offset: 0 }, { count: 2 }])
    assert.deepEqual(read([seen], { origin: { ...t, ...bad } }), []);
  for (const paras of [
    undefined,
    [],
    [2],
    ['1'],
    [1, 1],
    [2, 1],
    [1, -1],
    [1, 4],
    [1, 2.2],
    Object.assign([1], { 2: 3 }),
  ]) {
    const articles = [{ ...p, paras }];
    assert.deepEqual(read([seen], { articles }), []);
    assert.deepEqual(read([capture(t)], { articles }), expected);
  }
  const broken = {
    articles: [
      {
        ...p,
        get paras() {
          throw Error('missing');
        },
      },
    ],
  };
  assert.deepEqual(read([seen], broken), []);
  assert.deepEqual(read([capture(t)], broken), expected);
  assert.deepEqual(read([seen], { articles: [{ ...p, hidden: true }] }), []);
  assert.deepEqual(read([seen], { articles: [p, p] }), []);
  assert.deepEqual(read([seen], { personalHost: true }), []);
});

test('a clipped line cannot disambiguate repeated words, duplicate lines or a dialogue fragment', () => {
  const probes = [
    [[ink('朝'), sky, ink('と'), sky, mark], [1, 3], 3],
    [[ink('朝'), sky, mark, ink('夜'), sky, mark], [1, 4], 1],
    [[ink('朝'), sky, mark, sky, mark], [1], 1],
    [[ink('朝'), sky, mark, sky, mark], [1], 3],
    [[ink('朝'), sky, mark, ink('朝'), sky, mark], [1], 1],
    [[ink('「'), ink('朝'), sky, mark, ink('続く'), mark, ink('」')], [2], 2],
  ];
  for (const [tokens, paras, index] of probes) {
    const article = { ...page('echoing', tokens), paras };
    const origin = at(article, index);
    const captures = [capture({ ...origin, quote: '空。' })];
    assert.deepEqual(
      run({
        origin,
        articles: [article],
        eligible: (id) => id === article.id,
        candidates: [],
        captures,
      }),
      [],
    );
  }
});
