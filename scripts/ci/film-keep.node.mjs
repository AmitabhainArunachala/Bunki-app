// 今の, without a browser: one sentence of a film becomes one card, the way the app writes its own. The real store of
// sentences, contexts and sources; a made-up learner, dictionary and helper. Where the page of a sentence writes, its own
// function is asked (commitSentenceChoice, lifted by name out of corridor.js) and compared with what it wrote before its
// writing part moved into film-keep.mjs (asBefore, below, word for word).
import assert from 'node:assert/strict';
import { Blob } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { after, beforeEach, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { buildCorridorModules } from '../build-reading-module.mjs';
import {
  filmMoment,
  filmSource,
  handIn,
  sceneOf,
  sentenceCard,
} from '../../prototypes/corridor/modules/rooms/films/film-keep.mjs';
import { filmKeeper } from '../../prototypes/corridor/modules/rooms/films/index.mjs';
import { fakeDocument } from '../../tools/support/fake-dom.mjs';

const CORRIDOR = fileURLToPath(new URL('../../prototypes/corridor/', import.meta.url));
// the build asks for its own checkout, also when this file was reached through a link
const ROOT = dirname(
  dirname(realpathSync(fileURLToPath(new URL('../build-reading-module.mjs', import.meta.url)))),
);
const built = mkdtempSync(join(tmpdir(), 'film-keep-'));
after(() => rmSync(built, { recursive: true, force: true }));
mkdirSync(join(built, 'modules'));
const put = (path, bytes) => writeFileSync(join(built, path), bytes);
for (const { path, bytes } of buildCorridorModules(ROOT)) put(path, bytes);
for (const path of [
  'sentence-practice.mjs',
  'teacher-context.mjs',
  'teacher-drafts.mjs',
  'sentence-drafts.mjs',
  'source-inbox.mjs',
  'modules/article-source.mjs',
  'modules/word-examples.mjs',
])
  put(path, readFileSync(join(CORRIDOR, path)));
const load = (path) => import(pathToFileURL(join(built, path)));
const practice = await load('sentence-practice.mjs');
const contexts = await load('teacher-context.mjs');
const sources = await load('source-inbox.mjs');

const authored = readFileSync(join(CORRIDOR, 'corridor.js'), 'utf8');
const { body: statements } = parse(authored, { ecmaVersion: 'latest', sourceType: 'module' });
const functions = new Map(
  statements
    .filter(({ type }) => type === 'FunctionDeclaration')
    .map(({ id, start, end }) => [id.name, authored.slice(start, end)]),
);
/** One function of the app, as it stands in corridor.js, with what it reaches for handed in. */
const lifted = (name, given) =>
  new Function(...Object.keys(given), `${functions.get(name)}\nreturn ${name};`)(
    ...Object.values(given),
  );

// ------------------------------------------------------------------ a learner, a dictionary, two films

const CAT = 'kkkkkkkkkkk';
const DOG = 'ddddddddddd';
const AT = '2027-01-01T09:00:00.000Z';
const noun = (head, r, m, more) => ({
  head,
  r,
  m,
  p: 'noun',
  seq: `1${head.codePointAt(0)}`,
  ...more,
});
const DICTIONARY = Object.fromEntries(
  [
    noun('電車', 'でんしゃ', ['train']),
    noun('切符', 'きっぷ', ['ticket']),
    noun('改札', 'かいさつ', ['ticket gate']),
    noun('窓', 'まど', ['window']),
    { head: '買う', r: 'かう', m: ['to buy'], p: 'godan verb', seq: '9' },
  ].map((one) => [one.head, one]),
);
const LISTED = { 電車: 5, 窓: 5, 買う: 5, 切符: 4 };
const find = (piece) =>
  DICTIONARY[piece] ??
  Object.values(DICTIONARY).find(({ head }) => head === '買う' && piece === '買っ') ??
  null;

const clone = (value) => JSON.parse(JSON.stringify(value));
const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
};
const EMPTY = {
  v: 1,
  taken: [],
  lists: {},
  srs: {},
  revlog: [],
  obslog: [],
  suspended: {},
  sourceInbox: null,
  sentencePractice: null,
  teacherContexts: null,
};

let S;
let known;
let refusing;
const D = { dict: DICTIONARY, words: {}, passages: [], dictionaryCompleteForms: new Set() };
for (const [word, jlpt] of Object.entries(LISTED)) D.words[word] = { jlpt };

/** The record's own door: one write after the other, a frozen record in, a checked one out. */
let writing = Promise.resolve();
function commitStorePatch(producer) {
  const job = () => {
    let patch;
    try {
      patch = clone(producer({ ...EMPTY, ...freeze(clone(raw())) }));
    } catch (error) {
      if (error.code !== 'producer-declined') refusing.push(error.message);
      return false;
    }
    const next = { ...raw(), ...patch };
    if (next.sentencePractice || next.taken.some(({ t }) => t === 'sentence'))
      assert.ok(practice.validateSentencePracticeRecord(next), 'the store would refuse this');
    Object.assign(
      S,
      patch,
      'sourceInbox' in patch && { sourceInbox: sources.parseSourceInbox(patch.sourceInbox) },
    );
    return true;
  };
  const done = writing.then(job);
  writing = done.catch(() => {});
  return done;
}
const raw = () => Object.fromEntries(Object.keys(EMPTY).map((key) => [key, S[key]]));
const bytes = () => JSON.stringify(raw());

const assertLearningSource = lifted('assertLearningSource', {
  D,
  sentencePracticeModule: practice,
  sourceInboxModule: sources,
  publisherModule: null,
  assessmentContextSource: () => assert.fail('no test question here'),
});
const time = (ms) => new Date(ms).toISOString().slice(11, 23);

/** A film with its words in the record, as the door stores them. */
function film(id, lines, { name = 'YouTube・作者の字幕.vtt', inbox = S.sourceInbox, from } = {}) {
  const sourceId = from ?? randomUUID();
  let next = inbox;
  if (!from) {
    const url = `https://www.youtube.com/watch?v=${id}`;
    next = sources.acceptSourceCapture(
      next,
      sources.createSourceCapture({ id: sourceId, capturedAt: AT, title: '駅の話', url, text: '' }),
    );
    next = sources.registerListeningSource(next, { sourceId, kind: 'video', creator: 'だれか' });
  }
  const text = `WEBVTT\n\n${lines
    .map(({ fromMs, toMs, text: said }) => `${time(fromMs)} --> ${time(toMs)}\n${said}\n`)
    .join('\n')}`;
  const captureId = randomUUID();
  const input = { origin: 'paste', format: 'webvtt', name, text };
  next = sources.addListeningTranscript(next, sourceId, { id: captureId, capturedAt: AT, input });
  return { id, sourceId, captureId, lines, inbox: next };
}
const said = (...texts) =>
  texts.map((text, i) => ({ fromMs: 1000 + i * 5000, toMs: 4000 + i * 5000, text }));

/** The whole line as the context of a card, as the door makes it. */
function sourceOf(one) {
  return async (line) => {
    const capture = sources.selectSourceCapture(S.sourceInbox, one.captureId);
    const { article } = capture.candidate;
    const { cues } = sources.selectListeningTranscript(S.sourceInbox, one.captureId).document;
    const { start, end } = cues.find(({ startMs }) => startMs === line.fromMs);
    return contexts.createTeacherContext({
      sourceKind: 'personal-reading',
      sourceId: capture.id,
      sourceDigest: article.body.contentSha256,
      unit: 'utf16-code-unit',
      start,
      end,
      index: start,
      quote: article.body.text.slice(start, end),
      title: article.title,
      attribution: article.source.attribution,
      url: capture.encounterUrl,
      target: null,
    });
  };
}
const host = () => ({
  S,
  tx: (ja) => ja,
  recordWritable: () => !S.locked,
  commitStorePatch,
  declineWrite: (reason) =>
    Object.assign(new Error('producer-declined'), { code: 'producer-declined', reason }),
  newId: randomUUID,
  sources,
});
const createFilmKeeper = await filmKeeper(); // as the room has it
const keeperOf = (one, more = {}) =>
  createFilmKeeper({ app: host(), film: one, source: sourceOf(one), ...more });
const open = (id, lines, more) => {
  const one = film(id, lines, more);
  S.sourceInbox = one.inbox;
  return one;
};
const phrases = () =>
  (S.sentencePractice?.entries ?? []).map(({ plan: { origin } }) =>
    origin.text.slice(origin.start, origin.end),
  );

beforeEach(() => {
  S = clone(EMPTY);
  known = new Set(['電車', '窓', '買う']);
  refusing = [];
  handIn({
    S,
    D,
    lookup: find,
    jaGroupSegments: (segments) => segments.map((one) => [one]),
    phoneticAnnotationRanges: () => [],
    japaneseLookupRecord: find,
    ensureJapaneseLookupRows: async () => {},
    dictionaryRowsForForm: () => [],
    ensureDictionaryRowsForForm: async (form) => void D.dictionaryCompleteForms.add(form),
    wordDepth: ({ id }) => ({ depth: known.has(id) ? 'owned' : 'unmet' }),
    learnerModel: () => ({ nodes: {} }),
    learnerLevel: () => null,
    assertLearningSource,
    currentSentenceListeningCue: () => null,
    practice,
    contexts,
  });
});

const TICKET = '電車の切符を買った';

// ------------------------------------------------------------------ one press, one card

test('今の writes one card with one word missing, and nothing else', async () => {
  const one = open(CAT, said(TICKET, '窓'));
  const before = raw();
  const answer = await keeperOf(one).keep(one.lines[0], { word: null, lines: one.lines });
  assert.equal(answer.ok, true);
  assert.deepEqual(phrases(), ['切符']);
  const [row] = S.taken;
  const [{ context, plan }] = S.sentencePractice.entries;
  assert.equal(S.taken.length, 1);
  assert.deepEqual(row, {
    t: 'sentence',
    id: plan.id,
    label: TICKET,
    kind: '文の穴埋め',
    kindEn: 'sentence cloze',
    ts: row.ts,
    started: row.ts,
    sourceContextRef: context.id,
  });
  assert.ok(Math.abs(Date.now() - row.ts) < 60_000);
  assert.deepEqual(
    plan.contracts.map(({ capability }) => capability),
    (await pageCard(one, 0, 3, 5)).candidate.plan.contracts.map(({ capability }) => capability),
  );
  assert.deepEqual(S.teacherContexts.entries, [context]);
  assert.equal(S.teacherContexts.activeRef, null);
  for (const root of ['lists', 'srs', 'revlog', 'obslog', 'suspended', 'sourceInbox'])
    assert.deepEqual(
      S[root],
      before[root],
      `${root} stands as it was: only the study engine moves a date`,
    );
});

test('the same sentence twice is one card, also when both presses come at once', async () => {
  const one = open(CAT, said(TICKET));
  const keeper = keeperOf(one);
  const answers = await Promise.all([1, 2].map(() => keeper.keep(one.lines[0], {})));
  const after = bytes();
  const third = await keeperOf(one).keep(one.lines[0], { word: '電車' });
  assert.deepEqual(
    [...answers, third].map(({ ok }) => ok),
    [true, true, true],
  );
  assert.equal(bytes(), after);
  assert.equal(S.taken.length, 1);
  assert.equal(await third.undo(), false, 'the third press added nothing');
  assert.equal(bytes(), after);
});

test('the same words at another second, or in another film, are a card of their own', async () => {
  const one = open(CAT, said(TICKET, '窓', TICKET));
  const two = open(DOG, said(TICKET));
  await keeperOf(one).keep(one.lines[0], {});
  await keeperOf(one).keep(one.lines[2], {});
  assert.equal(S.taken.length, 2);
  await keeperOf(two).keep(two.lines[0], {});
  assert.equal(S.taken.length, 3);
  assert.equal(new Set(S.taken.map(({ sourceContextRef }) => sourceContextRef)).size, 3);
});

test('a sentence kept while only part of the words was there isn’t kept again from the whole', async () => {
  const part = open(CAT, said(TICKET), { name: 'YouTube・途中まで.vtt' });
  await keeperOf(part).keep(part.lines[0], {});
  const whole = open(CAT, said('窓', TICKET), { from: part.sourceId });
  whole.lines[1].fromMs = 1200;
  whole.lines[0].fromMs = 0;
  whole.lines[0].toMs = 900;
  const again = open(CAT, whole.lines, { from: part.sourceId });
  assert.equal((await keeperOf(again).keep(again.lines[1], {})).ok, true);
  assert.equal(S.taken.length, 1);
});

// ------------------------------------------------------------------ the gap

test('the word he touched is the gap, also one he knows', async () => {
  const one = open(CAT, said(TICKET));
  await keeperOf(one).keep(one.lines[0], { word: '電車' });
  assert.deepEqual(phrases(), ['電車']);
});

test('no word to ask for: a short sentence whole, a long one not, and he is told why', async () => {
  const one = open(
    CAT,
    said('はい。', '電車の窓、電車の窓、電車の窓、電車の窓', 'ああああああああああああああああ'),
  );
  const keeper = keeperOf(one);
  assert.equal((await keeper.keep(one.lines[0], {})).ok, true);
  assert.deepEqual(phrases(), ['はい']);
  const after = bytes();
  const allKnown = await keeper.keep(one.lines[1], {});
  const nothing = await keeper.keep(one.lines[2], {});
  assert.deepEqual(
    [allKnown.ok, allKnown.undo, nothing.ok, nothing.undo],
    [false, null, false, null],
  );
  assert.match(allKnown.why, /もうみんな知っています/u);
  assert.match(nothing.why, /分かりませんでした/u);
  assert.equal(bytes(), after);
  assert.deepEqual(refusing, [], 'a refusal of ours is no fault of the store');
});

// ------------------------------------------------------------------ taking it back

test('undo leaves the record as it was, byte for byte', async () => {
  const one = open(CAT, said(TICKET, '改札の窓', '窓の改札'));
  const keeper = keeperOf(one);
  for (const line of one.lines) {
    const before = bytes();
    const answer = await keeper.keep(line, {});
    assert.notEqual(bytes(), before);
    assert.equal(await answer.undo(), true);
    assert.equal(bytes(), before);
    assert.equal(await answer.undo(), false, 'there is nothing left to take back');
    assert.equal(bytes(), before);
    await keeper.keep(line, {});
  }
  assert.equal(S.taken.length, 3);
});

test('undo takes its own card out of the middle and leaves what came after', async () => {
  const one = open(CAT, said(TICKET, '改札の窓'));
  const keeper = keeperOf(one);
  const first = await keeper.keep(one.lines[0], {});
  await keeper.keep(one.lines[1], {});
  const second = [S.taken[1], S.sentencePractice.entries[1], S.teacherContexts.entries[1]].map(
    clone,
  );
  assert.equal(await first.undo(), true);
  assert.deepEqual(
    [S.taken, S.sentencePractice.entries, S.teacherContexts.entries],
    [[second[0]], [second[1]], [second[2]]],
  );
});

test('undo leaves a card that was answered, paused or changed since, and a context something else leads to', async () => {
  const one = open(CAT, said(TICKET));
  const changes = {
    answered: (id) => (S.srs = { [`sentence:${id}`]: { due: 1, state: 1 } }),
    paused: (id) => (S.suspended = { [`sentence:${id}`]: 1 }),
    listed: (id) => (S.lists = { 駅: [{ t: 'sentence', id }] }),
    changed: () => (S.taken = [{ ...S.taken[0], note: 'x' }]),
  };
  for (const [what, change] of Object.entries(changes)) {
    Object.assign(S, clone({ ...EMPTY, sourceInbox: null }), { sourceInbox: one.inbox });
    const answer = await keeperOf(one).keep(one.lines[0], {});
    change(S.taken[0].id);
    const after = bytes();
    assert.equal(await answer.undo(), false, what);
    assert.equal(bytes(), after, what);
  }
  Object.assign(S, clone({ ...EMPTY, sourceInbox: null }), { sourceInbox: one.inbox });
  const answer = await keeperOf(one).keep(one.lines[0], {});
  const [context] = S.teacherContexts.entries;
  const word = {
    t: 'word',
    id: '電車',
    label: '電車',
    ts: 1,
    started: 1,
    sourceContextRef: context.id,
  };
  S.taken = [...S.taken, word];
  assert.equal(await answer.undo(), true);
  assert.deepEqual([S.taken, S.teacherContexts.entries], [[word], [context]]);
});

test('a sentence kept on an earlier visit goes with its card, its context and its sound, and only that one', async () => {
  const one = open(CAT, said(TICKET, '改札の窓'));
  await keeperOf(one).keep(one.lines[1], {});
  const before = bytes();
  await keeperOf(one).keep(one.lines[0], {});
  const heard = [];
  const helper = { forget: async (span) => void heard.push([S.taken.length, span]) };
  const later = keeperOf(one, { helper }); // the next visit: nobody holds an undo any more
  assert.deepEqual(await later.takeBack(one.lines[0]), { ok: true });
  assert.equal(bytes(), before);
  assert.deepEqual(heard, [[1, { film: CAT, fromMs: 1000, toMs: 4000 }]]);
  assert.deepEqual(await later.takeBack(one.lines[0]), { ok: true }, 'it is gone: nothing to do');
  assert.equal(bytes(), before);
});

test('a card of an earlier visit that was used since stays, and one sentence says so', async () => {
  const one = open(CAT, said(TICKET));
  const changes = {
    answered: (id) => (S.srs = { [`sentence:${id}`]: { due: 1, state: 1 } }),
    paused: (id) => (S.suspended = { [`sentence:${id}`]: 1 }),
    listed: (id) => (S.lists = { 駅: [{ t: 'sentence', id }] }),
    changed: () => (S.taken = [{ ...S.taken[0], note: 'x' }]),
    'asked another way': () => {
      const [entry] = S.sentencePractice.entries;
      entry.plan.contracts = [...entry.plan.contracts, { ...entry.plan.contracts[0], id: 'x' }];
    },
  };
  for (const [what, change] of Object.entries(changes)) {
    Object.assign(S, clone({ ...EMPTY, sourceInbox: null }), { sourceInbox: one.inbox });
    await keeperOf(one).keep(one.lines[0], {});
    change(S.taken[0].id);
    const after = bytes();
    const answer = await keeperOf(one).takeBack(one.lines[0]);
    assert.deepEqual(
      [answer.ok, answer.why],
      [false, 'このカードはもう使っています。そのまま残ります。'],
      what,
    );
    assert.equal(bytes(), after, what);
  }
  S.locked = true;
  assert.match((await keeperOf(one).takeBack(one.lines[0])).why, /書けません/u);
  S.locked = false;
});

test('a card he once let go comes back, and undo lets go of it again with all its past', async () => {
  const one = open(CAT, said(TICKET));
  await keeperOf(one).keep(one.lines[0], {});
  S.srs = { [`sentence:${S.taken[0].id}`]: { due: 1, state: 2 } };
  S.taken = [];
  const before = bytes();
  const answer = await keeperOf(one).keep(one.lines[0], {});
  assert.equal(S.taken.length, 1);
  assert.equal(S.sentencePractice.entries.length, 1);
  assert.equal(await answer.undo(), true);
  assert.equal(bytes(), before);
});

// ------------------------------------------------------------------ the page writes as it did

/** The writing part of commitSentenceChoice as it stood in corridor.js on 039aa7a8b. */
function asBefore(latest, { state, context, start, end, modes, at, id, listeningCue }) {
  const sentencePracticeModule = practice;
  const teacherContextModule = contexts;
  let savedId = null;
  assertLearningSource(latest, context);
  const tokenSpan =
    context.sourceKind === 'bundled-passage'
      ? sentencePracticeModule.prepareBundledSentencePractice(
          context,
          D.passages.find((p) => p.id === context.sourceId).tokens.map((token) => token.s),
        ).tokenSpan
      : null;
  let candidate;
  if (state.kind === 'kanji-reading') {
    const prepared = sentencePracticeModule.prepareBundledKanjiReading(
      context,
      D.passages.find((p) => p.id === context.sourceId),
      state.readingCue.focusKanji,
    );
    if (
      JSON.stringify(prepared.readingCue) !== JSON.stringify(state.readingCue) ||
      modes.length !== 1 ||
      modes[0] !== 'kanji-reading'
    )
      throw new Error('reading-cue-changed');
    candidate = sentencePracticeModule.createKanjiReadingPractice({
      ...prepared,
      at,
      id,
      current: latest.sentencePractice,
    });
  } else
    candidate = sentencePracticeModule.createSentencePractice({
      context,
      start,
      end,
      tokenSpan,
      modes,
      at,
      id,
      current: latest.sentencePractice,
      listeningCue,
    });
  const sentencePractice = sentencePracticeModule.acceptSentencePractice(
    latest.sentencePractice,
    candidate,
  );
  const saved = sentencePractice.entries.find((row) => row.plan.id === candidate.plan.id);
  savedId = saved.plan.id;
  const selected = teacherContextModule.selectTeacherContext(latest.teacherContexts, context);
  const patch = {
    sentencePractice,
    teacherContexts: { ...selected, activeRef: latest.teacherContexts?.activeRef || null },
  };
  if (
    modes.some((mode) => ['cloze', 'kanji-reading'].includes(mode)) &&
    !latest.taken.some((row) => row.t === 'sentence' && row.id === savedId)
  ) {
    patch.taken = [
      ...latest.taken,
      {
        t: 'sentence',
        id: savedId,
        label: context.quote,
        kind: state.kind === 'kanji-reading' ? '文中の語の読み' : '文の穴埋め',
        kindEn: state.kind === 'kanji-reading' ? 'word reading in context' : 'sentence cloze',
        ts: Date.parse(at),
        started: Date.parse(at),
        sourceContextRef: context.id,
      },
    ];
  }
  return patch;
}
const pageCard = async (one, k, start, end) => ({
  candidate: practice.createSentencePractice({
    context: await sourceOf(one)(one.lines[k]),
    start,
    end,
    modes: ['cloze'],
    at: AT,
    id: randomUUID(),
    current: null,
  }),
});

const PASSAGE = {
  id: 'passage-1',
  title: '駅',
  attribution: 'KAIRO',
  url: null,
  rubySource: 'tokenizer',
  tokens: [
    { s: '電車', b: '電車', r: 'でんしゃ', c: true },
    { s: 'の' },
    { s: '切符', b: '切符', r: 'きっぷ', c: true },
    { s: 'を' },
    { s: '買った', b: '買う', r: 'かった', c: true },
    { s: '。' },
  ],
};
const passageContext = async () =>
  contexts.createTeacherContext({
    sourceKind: 'bundled-passage',
    sourceId: PASSAGE.id,
    sourceDigest: await contexts.digestText(JSON.stringify(PASSAGE.tokens.map(({ s }) => s))),
    unit: 'token-index',
    start: 0,
    end: PASSAGE.tokens.length,
    index: 2,
    quote: PASSAGE.tokens.map(({ s }) => s).join(''),
    title: PASSAGE.title,
    attribution: PASSAGE.attribution,
    url: null,
    target: null,
  });

test('a card made on the page of a sentence is written exactly as before: the same record, root by root', async () => {
  D.passages = [PASSAGE];
  const one = open(CAT, said(TICKET, '改札の窓', `${TICKET}よ`, '改札の改札'));
  const from = sourceOf(one);
  const film0 = await from(one.lines[0]);
  const film1 = await from(one.lines[1]);
  const film2 = await from(one.lines[2]);
  const bundled = await passageContext();
  const plain = { kind: 'sentence' };
  const { readingCue } = practice.prepareBundledKanjiReading(bundled, PASSAGE, '符');
  const presses = [
    { state: plain, context: film0, start: 3, end: 5, modes: ['cloze'] },
    { state: plain, context: film0, start: 3, end: 5, modes: ['cloze'] }, // the same again: nothing new
    { state: plain, context: film0, start: 3, end: 5, modes: ['cloze', 'production'] }, // one more way to practise it
    { state: plain, context: film2, start: 3, end: 5, modes: ['cloze'] }, // the same words elsewhere carry their promise on
    { state: plain, context: film1, start: 0, end: 2, modes: ['production'] }, // no card for the review
    { state: plain, context: film1, start: 0, end: 2, modes: ['cloze'] }, // and now one
    { state: plain, context: bundled, start: 3, end: 5, modes: ['cloze'] },
    {
      state: { kind: 'kanji-reading', readingCue },
      context: bundled,
      start: 3,
      end: 5,
      modes: ['kanji-reading'],
    },
  ];
  let before = { ...EMPTY, sourceInbox: clone(S.sourceInbox) };
  let now = before;
  for (const [k, press] of presses.entries()) {
    const given = {
      ...press,
      at: new Date(Date.parse(AT) + k * 1000).toISOString(),
      id: randomUUID(),
    };
    const old = asBefore(freeze(clone(before)), given);
    const { patch } = sentenceCard(freeze(clone(now)), {
      ...given,
      readingCue: press.state.readingCue,
    });
    assert.deepEqual(Object.keys(patch).sort(), Object.keys(old).sort(), `press ${k}`);
    assert.equal(JSON.stringify(patch.taken), JSON.stringify(old.taken), `the row of press ${k}`);
    before = { ...before, ...clone(old) };
    now = { ...now, ...clone(patch) };
    assert.equal(JSON.stringify(now), JSON.stringify(before), `the record after press ${k}`);
  }
  assert.deepEqual(
    now.taken.map(({ kindEn }) => kindEn),
    [...Array(4).fill('sentence cloze'), 'word reading in context'],
  );
});

test('the page of a sentence still writes, shows and refuses as it did, through the one function', async () => {
  const one = open(CAT, said(TICKET));
  const context = await sourceOf(one)(one.lines[0]);
  const drawn = [];
  const state = { kind: 'sentence', pending: false };
  Object.assign(S, { sentencePracticeView: state, view: 'sentence-practice' });
  const choose = lifted('commitSentenceChoice', {
    S,
    D,
    sentenceCard,
    commitStorePatch,
    assertLearningSource,
    sentencePracticeModule: practice,
    teacherContextModule: contexts,
    recordWritable: () => true,
    recordReady: () => true,
    preserveVisibleDrafts: () => true,
    recordEpoch: 1,
    render: () => drawn.push(state.pending),
    sentencePracticeError: (error) => `said: ${error?.message}`,
    focusSentencePracticeTarget: () => {},
    currentSentenceListeningCue: () => null,
  });
  await choose(state, context, 3, 5, ['cloze']);
  assert.deepEqual([state.saved, state.entryId, state.pending], [true, S.taken[0].id, false]);
  assert.deepEqual(drawn, [true, false]);
  assert.deepEqual(phrases(), ['切符']);
  const after = bytes();
  await choose(state, { ...context, title: 'もう違う' }, 3, 5, ['cloze']);
  assert.equal(state.error, 'said: source-changed');
  assert.equal(bytes(), after);
});

test('corridor.js hands in all that the two modules ask for, and no longer writes the card itself', () => {
  const handed = statements
    .map(({ expression }) => expression)
    .find((one) => one?.type === 'CallExpression' && one.callee.name === 'handIn');
  assert.ok(handed, 'corridor.js hands nothing in');
  const given = handed.arguments[0].properties;
  const declared = new Set(
    statements.flatMap(({ type, id, specifiers, declarations }) => {
      if (type === 'ImportDeclaration') return specifiers.map(({ local }) => local.name);
      return type === 'VariableDeclaration' ? declarations.map((one) => one.id.name) : [id?.name];
    }),
  );
  for (const { key, shorthand } of given)
    assert.ok(!shorthand || declared.has(key.name), `${key.name} is no name of corridor.js`);
  const names = new Set(given.map(({ key }) => key.name));
  for (const file of ['film-keep.mjs', 'film-known.mjs', '../../listening-source.mjs']) {
    const text = readFileSync(join(CORRIDOR, 'modules/rooms/films', file), 'utf8').replace(
      /\/\*[^]*?\*\//gu,
      '',
    );
    const asked = [...text.matchAll(/\b(?:filmApp|app)\??\.(\w+)/gu)].map(([, name]) => name);
    const taken = [...text.matchAll(/\{([^{}]+)\} = (?:filmApp|app);/gu)].flatMap(([, list]) =>
      list.match(/\w+/gu),
    );
    assert.ok(asked.length, file);
    for (const name of [...asked, ...taken]) assert.ok(names.has(name), `${file} asks for ${name}`);
  }
  const page = functions.get('commitSentenceChoice');
  assert.match(page, /sentenceCard\(latest/u);
  assert.doesNotMatch(
    page,
    /createSentencePractice|acceptSentencePractice|selectTeacherContext|taken/u,
  );
});

test('a full store refuses in its own words, here and there', async () => {
  const one = open(CAT, said(TICKET));
  const context = await sourceOf(one)(one.lines[0]);
  const entry = (await pageCard(one, 0, 0, 2)).candidate;
  const many = (n) => ({
    version: 1,
    entries: Array.from({ length: n }, (_, i) => ({
      ...entry,
      plan: { ...entry.plan, id: `${entry.plan.id}${i}` },
    })),
    responses: [],
    grades: [],
  });
  const press = { context, start: 3, end: 5, modes: ['cloze'], at: AT, id: randomUUID() };
  const latest = { ...EMPTY, sourceInbox: S.sourceInbox };
  assert.equal(
    sentenceCard({ ...latest, sentencePractice: many(1999) }, press).patch.sentencePractice.entries
      .length,
    2000,
  );
  assert.throws(() => sentenceCard({ ...latest, sentencePractice: many(2000) }, press));
});

// ------------------------------------------------------------------ whoever keeps the sound

test('a helper that is silent, slow, broken or absent never touches the sentence', async () => {
  const asked = [];
  const helpers = {
    none: null,
    silent: { keep: (span) => (asked.push(span), new Promise(() => {})) },
    broken: {
      keep: () => {
        throw new Error('broken');
      },
    },
    refusing: { keep: async () => Promise.reject(new Error('no')) },
    empty: { keep: () => undefined },
  };
  for (const [name, helper] of Object.entries(helpers)) {
    Object.assign(S, clone({ ...EMPTY, sourceInbox: null }));
    const one = open(CAT, said(TICKET));
    const answer = await keeperOf(one, { helper, shift: () => 250 }).keep(one.lines[0], {});
    assert.equal(answer.ok, true, name);
    assert.equal(S.taken.length, 1, name);
    assert.equal(await answer.undo(), true, name);
    assert.equal(S.taken.length, 0, name);
  }
  assert.deepEqual(asked, [{ fromMs: 1250, toMs: 4250 }], 'the film’s own seconds, asked for once');
});

test('the helper is asked after the record has the sentence, and forgets what is taken back', async () => {
  const one = open(CAT, said(TICKET));
  const heard = [];
  const helper = {
    keep: async (span) => void heard.push(['keep', S.taken.length, span]),
    forget: async (span) => void heard.push(['forget', S.taken.length, span]),
  };
  const keeper = keeperOf(one, { helper });
  const { undo } = await keeper.keep(one.lines[0], {});
  await keeper.keep(one.lines[0], {});
  await undo();
  const span = { fromMs: 1000, toMs: 4000 };
  assert.deepEqual(heard, [
    ['keep', 1, span],
    ['forget', 0, { film: CAT, ...span }],
  ]);
});

test('where nothing can be written, nothing is asked and he is told', async () => {
  const one = open(CAT, said(TICKET));
  S.locked = true;
  const answer = await keeperOf(one, { helper: { keep: () => assert.fail('asked') } }).keep(
    one.lines[0],
    {},
  );
  assert.deepEqual([answer.ok, answer.undo, S.taken.length], [false, null, 0]);
  assert.match(answer.why, /書けません/u);
});

// ------------------------------------------------------------------ the record of a long year

test('200 films and 1,000 kept sentences: the card is ready in under 100 ms', async () => {
  const films = Array.from({ length: 200 }, (_, f) =>
    film(
      String(f).padStart(11, 'a'),
      Array.from({ length: 100 }, (_x, i) => ({
        fromMs: i * 4000,
        toMs: i * 4000 + 3000,
        text: `${f}番の電車の切符を${i}枚買った`,
      })),
      { inbox: null },
    ),
  );
  const gathered = { version: 3, entries: [], listening: [], excerpts: [], transcripts: [] };
  for (const { inbox } of films)
    for (const part of ['entries', 'listening', 'transcripts']) gathered[part].push(...inbox[part]);
  S.sourceInbox = sources.parseSourceInbox(gathered);
  const rows = [];
  const entries = [];
  const kept = [];
  let first = null;
  for (let k = 0; k < 1000; k += 1) {
    const one = films[k % 200];
    const context = await sourceOf(one)(one.lines[Math.floor(k / 200)]);
    const start = context.quote.indexOf('切符');
    const given = {
      context,
      start,
      end: start + 2,
      modes: ['cloze'],
      at: AT,
      id: randomUUID(),
      current: first,
    };
    const entry = practice.createSentencePractice(given);
    first ??= { version: 1, entries: [entry], responses: [], grades: [] };
    entries.push(entry);
    kept.push(context);
    rows.push({
      t: 'sentence',
      id: entry.plan.id,
      label: context.quote,
      ts: 1,
      started: 1,
      sourceContextRef: context.id,
    });
  }
  S.sentencePractice = { version: 1, entries, responses: [], grades: [] };
  S.teacherContexts = { version: 1, activeRef: null, entries: kept };
  S.taken = rows;
  const record = freeze(clone(raw()));
  const took = [];
  const quick = {
    ...host(),
    commitStorePatch: async (producer) => !!producer({ ...EMPTY, ...record }).taken,
  };
  for (let k = 50; k < 57; k += 1) {
    const one = films[k];
    const keeper = createFilmKeeper({ app: quick, film: one, source: sourceOf(one) });
    // The processor's own time: another program's load is not ours.
    const from = process.cpuUsage();
    assert.equal((await keeper.keep(one.lines[90 - k], {})).ok, true);
    const { user, system } = process.cpuUsage(from);
    took.push((user + system) / 1000);
  }
  const middle = took.sort((a, b) => a - b)[3];
  console.log(
    `a keep among 200 films and 1,000 sentences: ${middle.toFixed(1)} ms in the middle, ${took[6].toFixed(1)} at most`,
  );
  assert.ok(middle < 100, `${middle} ms`);
});

// ------------------------------------------------------------------ the scene round a sentence

/** A talk at a station: three scenes, parted by silences of 4.1, 6.5 and 3.6 seconds. */
const STATION = [
  [0.5, 2.3, 'すみません、ちょっといいですか。'],
  [2.6, 3.4, 'はい。'],
  [3.8, 6.9, 'この電車は新宿に行きますか。'],
  [7.2, 9.8, 'いえ、これは反対ですよ。'],
  [10.1, 13.0, '新宿なら三番線です。'],
  [13.4, 15.2, 'え、そうなんですか。'],
  [15.5, 17.9, 'ありがとうございます。'],
  [22.0, 24.4, 'あ、待ってください。'],
  [24.7, 27.9, '次の電車は十五分後ですよ。'],
  [28.2, 30.8, '急がなくても大丈夫です。'],
  [31.1, 33.9, 'よかった、走るところでした。'],
  [34.3, 36.6, '日本は初めてですか。'],
  [37.0, 41.2, '二回目です。前は京都にいました。'],
  [41.5, 43.5, '京都、いいですね。'],
  [50.0, 52.7, 'まもなく、三番線に電車がまいります。'],
].map(([from, to, text]) => ({ fromMs: from * 1000, toMs: to * 1000, text }));

test('a scene is whole sentences round the kept one, about as long as he likes it', () => {
  const cut = (number, seconds) => {
    const { lines, at, fromMs, toMs } = sceneOf(STATION, STATION[number - 1], seconds);
    assert.equal(lines[at], STATION[number - 1]);
    assert.deepEqual([fromMs, toMs], [lines[0].fromMs, lines.at(-1).toMs]);
    return [STATION.indexOf(lines[0]) + 1, STATION.indexOf(lines.at(-1)) + 1];
  };
  assert.deepEqual(cut(3, 15), [1, 7]);
  assert.deepEqual(cut(1, 15), [1, 7]);
  assert.deepEqual(cut(13, 15), [10, 14]);
  assert.deepEqual(cut(11, 30), [8, 14]);
  assert.deepEqual(cut(13, 40), [1, 14]);
  assert.deepEqual(cut(9, 0), [9, 9]);
  // a question isn't left without its answer: 12 asks, 13 answers
  for (const seconds of [15, 30, 40])
    for (let i = 1; i <= 11; i += 1) assert.notEqual(cut(i, seconds)[1], 12);
});

test('a scene goes neither over a long silence nor into a song, and a song is a scene by itself', () => {
  const said = (from, to, text, more) => ({ fromMs: from * 1000, toMs: to * 1000, text, ...more });
  const talk = [
    said(0, 3, 'すみません。'),
    said(3.4, 6, 'はい。'),
    said(6.4, 13, 'どうぞ、こちらです。'),
  ];
  const later = [said(20, 28, 'では、また。'), said(28.4, 36, 'さようなら。')];
  assert.deepEqual(sceneOf([...talk, ...later], talk[1], 40).lines, talk);
  for (const song of [
    said(13.4, 20, 'ラララ、夜の歌', { kind: 'song' }),
    said(13.4, 20, '♪ 夜の歌'),
  ]) {
    const film = [...talk, song, ...later];
    assert.deepEqual(sceneOf(film, talk[1], 40).lines, talk);
    assert.deepEqual(sceneOf(film, later[0], 40).lines, later);
    assert.deepEqual(sceneOf(film, song, 40).lines, [song]);
  }
});

test('two people speak at the same second: the kept line is the marked one', () => {
  const both = ['先の文です。', '後の文です。'].map((text) => ({ fromMs: 5000, toMs: 8000, text }));
  for (const line of both) {
    const { lines, at } = sceneOf(both, { ...line }, 15);
    assert.equal(lines[at], line);
  }
});

test('whatever the film is like, a scene has the kept sentence, whole ones only, and an end', () => {
  let seed = 7;
  const chance = (most) => (seed = (seed * 48271) % 2147483647) % most;
  for (let round = 0; round < 400; round += 1) {
    let at = chance(3000);
    const lines = Array.from({ length: 1 + chance(60) }, () => {
      const fromMs = at + (chance(5) ? chance(900) : chance(20_000));
      const toMs = fromMs + 300 + chance(chance(9) ? 6_000 : 70_000);
      at = toMs;
      return { fromMs, toMs, text: chance(4) ? 'そうです。' : 'そうですか。' };
    });
    const kept = lines[chance(lines.length)];
    const seconds = [15, 30, 40][chance(3)];
    const scene = sceneOf(lines, kept, seconds);
    assert.equal(scene.lines[scene.at], kept);
    const first = lines.indexOf(scene.lines[0]);
    assert.deepEqual(scene.lines, lines.slice(first, first + scene.lines.length));
    assert.ok(scene.lines.length === 1 || scene.toMs - scene.fromMs <= seconds * 1400);
  }
  const stranger = { fromMs: 5, toMs: 9, text: 'x' };
  assert.deepEqual(sceneOf(STATION, stranger, 30).lines, [stranger]);
  assert.deepEqual(sceneOf([], stranger, 15).lines, [stranger]);
});

// ------------------------------------------------------------------ the card plays its film

/** A page with a card on it, a film player that obeys and a helper that has what it is told to have. */
function cardPage({ english = false, online = true, kept = null, scene = '15' } = {}) {
  const { doc, el } = fakeDocument();
  const log = [];
  const players = [];
  const watchers = new Set();
  const sounds = [];
  doc.removeEventListener = (type, run) => {
    doc.listeners[type] = (doc.listeners[type] ?? []).filter((one) => one !== run);
  };
  doc.defaultView = {
    navigator: { onLine: online },
    Audio: class {
      constructor(address) {
        Object.assign(this, { address, running: false });
        sounds.push(this);
      }
      async play() {
        log.push('sound');
        this.running = true;
      }
      pause() {
        this.running = false;
      }
    },
    MutationObserver: class {
      constructor(run) {
        this.run = run;
      }
      observe() {
        watchers.add(this);
      }
      disconnect() {
        watchers.delete(this);
      }
    },
  };
  const parts = async () => ({
    filmOf: (address) => {
      const id = /v=([\w-]{11})$/u.exec(address)?.[1];
      return id ? { id, startMs: 0, short: false } : null;
    },
    createFilmPlayer(given) {
      players.at(-1)?.close();
      const box = doc.createElement('iframe');
      given.seat.append(box);
      let over = null;
      const end = (how) => {
        over?.(how);
        over = null;
      };
      const player = {
        given,
        el: box,
        asked: [],
        closed: false,
        line(fromMs, toMs, options) {
          end('interrupted');
          given.beforeSound();
          log.push('film');
          player.asked.push([fromMs, toMs, options]);
          given.onState('playing');
          return new Promise((done) => (over = done));
        },
        playing: () => !!over,
        pause: () => end('interrupted'),
        done: () => end('done'),
        refuse(code) {
          end('interrupted');
          const address = 'https://www.youtube.com/watch?v=kkkkkkkkkkk&t=21s';
          given.onState('failed');
          given.onProblem({ code, ja: `だめ ${code}`, en: `no ${code}`, address });
        },
        close() {
          if (player.closed) return;
          player.closed = true;
          box.remove();
          end('interrupted');
        },
      };
      players.push(player);
      return player;
    },
    createHelper: () => ({
      copy: async (span) => {
        log.push(span);
        return { sound: null, still: null, why: kept ? '' : 'not here', ...kept };
      },
      close: () => log.push('helper closed'),
    }),
  });
  const host = {
    ...{ tx: (ja, en) => (english ? en : ja), el, quiet: () => log.push('quiet') },
    wordPref: (key, field, allowed) => (key === 'kairo-films-scene-v1' ? scene : allowed[0]),
  };
  return {
    ...{ doc, el, host, parts, log, players, sounds, watchers },
    /** the page has changed */
    changed: () => [...watchers].forEach(({ run }) => run()),
    press: (type, target, more) =>
      [...(doc.listeners[type] ?? [])].forEach((run) => run({ type, target, ...more })),
  };
}
const settled = async () => {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
};
const CAT_FILM = { address: `https://www.youtube.com/watch?v=${CAT}`, title: '駅の話' };
function momentOn(page, more = {}) {
  const moment = filmMoment({
    host: page.host,
    film: CAT_FILM,
    ...STATION[8],
    lines: STATION,
    parts: page.parts,
    ...more,
  });
  page.doc.body.append(moment);
  return moment;
}
const buttonsOf = (moment) => moment.querySelectorAll('button');
const frames = (page) => page.doc.querySelectorAll('iframe').length;
const SOUND = { sound: new Blob(['x'], { type: 'audio/mp4' }) };
const STILL = { still: new Blob(['x'], { type: 'image/webp' }) };

test('the scene leads, the sentence comes second, and nothing of YouTube is there before a press', async () => {
  const page = cardPage();
  const moment = momentOn(page);
  const labels = () => buttonsOf(moment).map((one) => one.textContent);
  assert.deepEqual(labels(), ['この場面・12 秒', 'この文・3 秒']);
  await settled();
  assert.deepEqual([frames(page), page.players.length, page.log.includes('quiet')], [0, 0, false]);

  const english = momentOn(cardPage({ english: true }));
  assert.deepEqual(
    buttonsOf(english).map((one) => one.textContent),
    ['This scene · 12 s', 'This sentence · 3 s'],
  );
  const bare = momentOn(page, { seconds: 0 });
  assert.deepEqual(
    buttonsOf(bare).map((one) => one.textContent),
    ['この文・3 秒'],
  );
});

test('a press plays the whole scene, its words stand below with the kept one marked, and it plays again', async () => {
  const page = cardPage();
  const moment = momentOn(page, { film: { ...CAT_FILM, shift: () => 400 } });
  const [scene, sentence] = buttonsOf(moment);
  scene.click();
  await settled();
  const [player] = page.players;
  const { lines, at, fromMs, toMs } = sceneOf(STATION, STATION[8], 15);
  const first = STATION.indexOf(lines[0]);
  assert.deepEqual(player.asked[0], [
    fromMs + 400,
    toMs + 400,
    {
      floorMs: STATION[first - 1].toMs + 400,
      ceilMs: STATION[first + lines.length].fromMs + 400,
    },
  ]);
  assert.deepEqual(page.log.slice(-2), ['quiet', 'film'], 'the app speaks into the film');
  const words = moment.querySelector('.film-moment-words');
  assert.equal(words.textContent, lines.map(({ text }) => text).join(''));
  assert.equal(moment.querySelector('strong').textContent, lines[at].text);
  assert.equal(words.hidden, false);
  assert.equal(scene.getAttribute('aria-pressed'), 'true');
  player.done();
  await settled();
  assert.equal(scene.getAttribute('aria-pressed'), 'false');
  scene.click();
  await settled();
  assert.equal(page.players.length, 1);
  assert.equal(player.asked.length, 2);
  scene.click(); // once more stops it
  await settled();
  assert.equal(player.playing(), false);
  assert.equal(scene.getAttribute('aria-pressed'), 'false');
  sentence.click();
  await settled();
  assert.deepEqual(player.asked[2].slice(0, 2), [STATION[8].fromMs + 400, STATION[8].toMs + 400]);
  assert.equal(frames(page), 1);
});

test('a kept sound plays at once and without a network, the film stays the other way', async () => {
  for (const online of [true, false]) {
    const page = cardPage({ online, kept: { ...SOUND, ...STILL } });
    const moment = momentOn(page, { film: { ...CAT_FILM, shift: () => -300 } });
    await settled();
    // the very seconds it was kept under, and the helper is let go of
    const { fromMs, toMs } = STATION[8];
    assert.deepEqual(page.log, [
      { film: CAT, fromMs: fromMs - 300, toMs: toMs - 300 },
      'helper closed',
    ]);
    const [scene, sentence] = buttonsOf(moment);
    sentence.click();
    await settled();
    assert.deepEqual(page.log.slice(2), ['quiet', 'sound']);
    assert.equal(page.players.length, 0);
    assert.equal(moment.querySelectorAll('img').length, 1);
    assert.equal(sentence.getAttribute('aria-pressed'), 'true');
    page.sounds[0].onended();
    assert.equal(sentence.getAttribute('aria-pressed'), 'false');
    sentence.click();
    await settled();
    scene.click();
    await settled();
    assert.equal(page.sounds[1].running, false, 'two sounds at once');
    if (online) assert.equal(page.players[0].asked.length, 1);
    else {
      assert.equal(page.players.length, 0);
      assert.equal(page.sounds[2].running, true);
      assert.match(moment.querySelector('.teacher-note').textContent, /この文だけ/u);
    }
  }
});

test('a press inside the film’s own frame ends the kept sound, and the film goes on', async () => {
  const page = cardPage({ kept: SOUND });
  const moment = momentOn(page);
  const [scene, sentence] = buttonsOf(moment);
  scene.click();
  await settled();
  sentence.click();
  await settled();
  const [sound] = page.sounds;
  assert.deepEqual([sound.running, page.players[0].playing()], [true, false]);
  void page.players[0].line(0, 9000, {}); // he pressed there: it tells us before it sounds
  assert.deepEqual([sound.running, page.players[0].playing()], [false, true]);
  assert.equal(sentence.getAttribute('aria-pressed'), 'false');
});

test('of two sentences alike only the kept one is marked', async () => {
  const lines = ['はい。', 'そうです。', 'はい。'].map((text, i) => ({
    ...{ fromMs: i * 2000, toMs: i * 2000 + 1500, text },
  }));
  const moment = momentOn(cardPage(), { ...lines[2], lines });
  const words = moment.querySelector('.film-moment-words');
  assert.deepEqual(
    words.children.map(({ tagName }) => tagName),
    ['SPAN', 'SPAN', 'STRONG'],
  );
});

test('a sound that won’t play gives way to the film', async () => {
  const page = cardPage({ kept: SOUND });
  page.doc.defaultView.Audio.prototype.play = async () => {
    throw new Error('NotSupportedError');
  };
  const moment = momentOn(page);
  await settled();
  buttonsOf(moment)[1].click();
  await settled();
  assert.equal(page.players[0].asked[0][0], STATION[8].fromMs);
});

test('no film to be had: one sentence why, the way to YouTube at that second, and no empty frame', async () => {
  for (const code of ['gone', 'forbidden', 'offline', 'silent', 'cannot']) {
    const page = cardPage();
    const moment = momentOn(page);
    const [scene] = buttonsOf(moment);
    scene.click();
    await settled();
    page.players[0].refuse(code);
    await settled();
    const note = moment.querySelector('.teacher-note');
    assert.match(note.textContent, new RegExp(`^だめ ${code}`, 'u'));
    const way = note.querySelector('a');
    assert.match(way.href, /v=kkkkkkkkkkk&t=21s$/u);
    assert.match(way.rel, /noopener/u);
    assert.deepEqual([frames(page), page.players[0].closed], [0, true]);
    assert.equal(scene.getAttribute('aria-pressed'), 'false');
    scene.click(); // and again, with a fresh one
    await settled();
    assert.equal(page.players.length, 2);
    assert.equal(note.textContent, '');
  }
  // the film waits for a finger, or for an advertisement to end: it stays
  const page = cardPage();
  const moment = momentOn(page);
  buttonsOf(moment)[0].click();
  await settled();
  const { given } = page.players[0];
  given.onProblem({ code: 'tap', ja: '一度押してください', en: 'Press it', address: 'https://x/' });
  const note = moment.querySelector('.teacher-note');
  assert.equal(note.textContent, '一度押してください');
  assert.equal(frames(page), 1);
  given.onState('playing');
  assert.equal(note.textContent, '');
});

test('one film at most on a page, silent when he turns to something else, gone with its card', async () => {
  const page = cardPage({ kept: SOUND });
  const one = momentOn(page);
  const other = momentOn(page);
  buttonsOf(one)[0].click();
  await settled();
  buttonsOf(other)[0].click();
  await settled();
  const [first, second] = page.players;
  assert.deepEqual([first.closed, second.closed, frames(page)], [true, false, 1]);
  assert.equal(buttonsOf(one)[0].getAttribute('aria-pressed'), 'false');

  // another button of the page, which may speak; moving about doesn't count
  page.press('keydown', page.doc.body, { key: 'ArrowDown' });
  page.press('click', buttonsOf(other)[0]);
  page.changed();
  assert.equal(second.playing(), true);
  page.press('click', page.doc.body);
  assert.equal(second.playing(), false);
  buttonsOf(other)[0].click();
  await settled();
  page.press('keydown', page.doc.body, { key: 'p' });
  assert.equal(second.playing(), false);

  buttonsOf(other)[0].click();
  await settled();
  other.remove(); // the card turns
  page.changed();
  assert.deepEqual([second.closed, second.playing(), page.watchers.size], [true, false, 0]);
  assert.deepEqual(Object.values(page.doc.listeners).flat(), []);

  buttonsOf(one)[1].click();
  await settled();
  const sound = page.sounds.at(-1);
  assert.equal(sound.running, true);
  one.remove();
  page.changed();
  assert.equal(sound.running, false);

  // a page that comes back as it was can play again
  page.doc.body.append(one);
  buttonsOf(one)[0].click();
  await settled();
  assert.equal(page.players.at(-1).playing(), true);
  assert.equal(frames(page), 1);
});

test('a card that turns while the sound or the film is still coming stays silent', async () => {
  for (const which of [0, 1]) {
    const page = cardPage({ kept: SOUND });
    const moment = momentOn(page);
    buttonsOf(moment)[which].click();
    moment.remove();
    page.changed();
    await settled();
    assert.deepEqual([page.log.includes('sound'), page.log.includes('film')], [false, false]);
  }
});

test('without its parts, or without a film behind the address, the card is as it was', async () => {
  const page = cardPage();
  const broken = async () => {
    throw new Error('no such module');
  };
  momentOn(page, { parts: broken });
  momentOn(page, { film: { address: 'https://www.youtube.com/@somebody', title: '' } });
  await settled();
  assert.equal(page.doc.body.childNodes.length, 0);
});

test('with the real player and the real helper: the right film, the right seconds, and all quiet afterwards', async () => {
  const page = cardPage();
  const { doc } = page;
  const view = doc.defaultView;
  const YOUTUBE = 'https://www.youtube.com';
  const hearing = new Set();
  const orders = [];
  const greeted = [];
  const frame = {
    postMessage: (data, where) => where === YOUTUBE && orders.push(JSON.parse(data)),
  };
  Object.assign(view, {
    location: { origin: 'https://example.org' },
    addEventListener: (type, run) => type === 'message' && hearing.add(run),
    removeEventListener: (type, run) => type === 'message' && hearing.delete(run),
    postMessage: (message) => greeted.push(message),
  });
  const plain = doc.createElement;
  doc.createElement = (tag) =>
    Object.assign(
      plain(tag),
      tag === 'iframe' && { contentWindow: frame, removeEventListener() {} },
    );
  const tells = (message) =>
    hearing.forEach((run) =>
      run({
        origin: YOUTUBE,
        source: frame,
        data: JSON.stringify({ channel: 'widget', ...message }),
      }),
    );
  const waitFor = async (what) => {
    for (let i = 0; i < 300 && !what(); i += 1) await pause(10);
    assert.ok(what());
  };

  const moment = momentOn(page, { parts: undefined });
  await waitFor(() => greeted.length);
  buttonsOf(moment)[0].click();
  await waitFor(() => frames(page));
  const { fromMs } = sceneOf(STATION, STATION[8], 15);
  const address = new URL(moment.querySelector('iframe').src);
  assert.equal(address.pathname, `/embed/${CAT}`);
  assert.equal(address.searchParams.get('start'), String(Math.floor(fromMs / 1000)));
  assert.equal(page.log.includes('quiet'), false, 'nothing sounds while the film loads');
  tells({ event: 'onReady' });
  const ordered = (name) => orders.filter(({ func }) => func === name);
  assert.equal(ordered('playVideo').length, 1);
  const [second] = ordered('seekTo')[0].args;
  assert.ok(second <= fromMs / 1000 && second > fromMs / 1000 - 0.2, `${second}`);
  assert.equal(page.log.includes('quiet'), true);
  moment.remove();
  page.changed();
  await waitFor(() => hearing.size === 0);
  assert.equal(frames(page), 0);
});

/** The page's own piece that shows where something was met, as it stands in corridor.js. */
function sourceOn(page, context, review = false) {
  const given = {
    S: { teacherContexts: { entries: [context] } },
    ...{ el: page.el, tx: page.host.tx },
    learningContextRef: () => context.id,
    biLabel: (tag, cls, ja) => page.el(tag, cls, ja),
    filmSource: (one) => filmSource(one, page.parts),
  };
  const box = page.el('div');
  page.doc.body.append(box);
  lifted('renderLearningSource', given)(box, {}, review, {});
  return box;
}

test('where something was met, a film’s sentence plays above the button that leads back; the rest stays', async () => {
  const one = open(CAT, STATION);
  const page = cardPage({ scene: '30' });
  S.storeExtras = { films: { version: 1, of: { [CAT]: { shift: 250 } } } };
  handIn({ S, sources, ...page.host });
  const context = await sourceOf(one)(STATION[8]);
  for (const review of [true, false]) {
    const [section] = sourceOn(page, context, review).children;
    const names = section.children.map(({ className }) => className);
    assert.deepEqual(names.slice(-3), [
      'film-moment',
      'chip learning-source-return',
      'teacher-note',
    ]);
    const [scene] = buttonsOf(section);
    const { fromMs, toMs } = sceneOf(STATION, STATION[8], 30);
    assert.equal(scene.textContent, `この場面・${Math.round((toMs - fromMs) / 1000)} 秒`);
    scene.click();
    await settled();
    assert.equal(page.players.at(-1).asked[0][0], fromMs + 250, 'the film’s own seconds');
  }

  // a card made from a part of what stood on the screen: the scene still has all of it
  const part = STATION[8].text.slice(0, 4);
  const [some] = sourceOn(page, { ...context, quote: part, end: context.start + 4 }).children;
  assert.equal(some.querySelector('strong').textContent, STATION[8].text);

  const silent = (other) => {
    const [section] = sourceOn(page, { ...context, ...other }).children;
    assert.equal(section.querySelector('.film-moment'), null);
    assert.equal(buttonsOf(section).length, 1);
  };
  silent({ sourceKind: 'bundled-passage' });
  silent({ url: 'https://example.org/a' });
  silent({ url: null });
  silent({ sourceId: randomUUID() });
  silent({ quote: '別の文' });
  S.sourceInbox = null;
  silent({});
  handIn({ S, sources: null, ...page.host });
  silent({});
});

test('in the review the film comes with the answer, never before it', () => {
  const calls = [...authored.matchAll(/renderLearningSource\([^;]*, true\);/gu)];
  assert.equal(calls.length, 1);
  const line = authored.slice(authored.lastIndexOf('\n', calls[0].index), calls[0].index);
  assert.match(line, /if \(rv\.revealed\) \{/u);
});
