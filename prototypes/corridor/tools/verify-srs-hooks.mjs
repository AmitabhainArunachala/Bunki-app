#!/usr/bin/env node
/**
 * Review hooks (HOOKS-SPEC r7, W2 PASS 4fae8c1b; lead 0057, 0128). The five approved rules, proved on the product's
 * srs-core: only a real attempt reschedules; help counts (answer-showing help is Again, other help caps at Hard); "tap
 * when you know" grades only after the reveal and a self-check; a word is graded once a day across every surface,
 * under one Web Lock with a confirmed reservation and owned rollback; leaving costs nothing. Refusals are visible.
 *
 * Three layers, all on product code. P: srs-core's decideReview, validAttempt, trustedSurface, bindTarget,
 * reserveAnswered, releaseAnswered, admitAnswer and refusalWords, with the pinned ts-fsrs scheduler, driven through thin
 * test glue. E: the deck player's and the context deck's actual admitDeckGrade / admitContextGrade. C: corridor.js's
 * actual commitStorePatchOutcome, commitStorePatch, reportHookAttempt and admitStandardGrade (with commitStandardGrade and
 * commitReviewAction), lifted by the TypeScript AST into a vm sandbox (srs-hooks-corridor-layer.mjs). Test doubles: the
 * ledgers, the record app, storage and the Web Lock. Not proved here (browser, under the disk floor): the refusal UI in
 * each mount and the phone-walk origin (HOOKS-SPEC §7 items 9 and 11).
 *
 * Negative controls: in-memory edits of srs-core.mjs, the two deck engines and corridor.js (imported from data: URLs or
 * lifted from the edited text; no disk copies), plus three edits of the P layer's test glue (GLUE). Each must turn its
 * named cases red, or this fails.
 *
 * Usage: node verify-srs-hooks.mjs [--no-controls] [--out report.json]
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import * as layer from './srs-hooks-corridor-layer.mjs';
import * as r8 from './srs-hooks-r8-cases.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CORRIDOR = join(HERE, '..');
const CORE_PATH = join(CORRIDOR, 'vendor/shared-study-engine/client/vendor/srs-core.mjs');
const CORE_SOURCE = readFileSync(CORE_PATH, 'utf8');
const UI_COPY_SOURCE = readFileSync(join(CORRIDOR, 'modules/srs-ui-copy.mjs'), 'utf8');
const fsrsApi = await import(pathToFileURL(join(CORRIDOR, 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs')));
const pin = JSON.parse(readFileSync(join(CORRIDOR, 'data/fsrs-pin.json'), 'utf8'));
const args = process.argv.slice(2);
const outPath = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
const sha = (text) => createHash('sha256').update(text).digest('hex');
const importSource = (text) => import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

/* ------------------------------------------------------------------ test models (not product) */
class MemoryStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
}
class RefusingStorage extends MemoryStorage { setItem() { throw new Error('storage refused'); } }
class FailingAfter extends MemoryStorage {
  constructor(n) { super(); this.n = n; }
  setItem(k, v) { if (this.n-- <= 0) throw new Error('storage refused'); super.setItem(k, v); }
}
/** a ledger with the three publication outcomes of a real save: failNext 'before' (nothing applied), 'after-ack'
 * (applied, acknowledgment lost), 'uncertain' (applied, then the outcome is unknown); `applied` counts landed grades */
class Ledger {
  constructor() { this.records = new Map(); this.failNext = null; this.applied = 0; }
  read(id) { return this.records.has(id) ? structuredClone(this.records.get(id)) : null; }
  write(id, record) {
    const mode = this.failNext;
    this.failNext = null;
    if (mode === 'before') throw Object.assign(new Error('refused before publication'), { outcome: 'not-published' });
    this.records.set(id, record);
    this.applied += 1;
    if (mode === 'after-ack') return { published: true, acknowledged: false };
    if (mode === 'uncertain') throw Object.assign(new Error('acknowledgment lost'), { outcome: 'uncertain' });
    return { published: true, acknowledged: true };
  }
}
/** navigator.locks, modelled: one holder at a time across every page of the origin */
class Locks {
  constructor() { this.tail = Promise.resolve(); }
  request(name, fn) { const r = this.tail.then(fn); this.tail = r.catch(() => {}); return r; }
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

function suite(core, glue = {}) {
  const scheduler = core.createScheduler(fsrsApi, pin);
  const no = (reason) => ({ write: false, reason });
  const D = (s) => new Date(s);
  const DAY = 864e5;
  const MIN = 60e3;
  function reviewCard(firstISO) {
    let card = fsrsApi.createEmptyCard(D(firstISO));
    for (const [t, r] of [[0, 3], [10 * MIN, 3]]) card = scheduler.next(card, new Date(D(firstISO).getTime() + t), r).card;
    return card;
  }
  const CARD = reviewCard('2026-10-10T09:00:00');
  const dueNow = new Date(new Date(CARD.due).getTime() + 3600e3);
  const WORD = { kind: 'word', term: '組織', reading: 'そしき' };
  const T = 'word:組織';
  const json = (x) => JSON.stringify(x);
  const days = (card, now) => Math.round(((new Date(card.due).getTime() - now.getTime()) / DAY) * 10) / 10;
  const clockOf = (when) => (typeof when === 'function' ? when : () => when);

  /* the record owner (model): its srs ledger, taken rows (key → { reading, seq }) and suspended keys */
  const owner = (storage = new MemoryStorage()) => ({ ledger: new Ledger(), taken: new Map(), suspended: new Set(), storage, revlog: [] });
  const enroll = (e, key, card, reading = null, seq = null) => {
    e.taken.set(key, { reading, seq });
    e.ledger.records.set(key, structuredClone(card));
  };
  const seeded = (storage) => {
    const e = owner(storage);
    enroll(e, T, CARD, 'そしき');
    return e;
  };
  /* the owner's facts about the card an item names (the corridor computes sameEntry with sameWordIdentity) */
  function facts(e, item, key) {
    const row = e.taken.get(key);
    if (!row || e.suspended.has(key)) return null;
    const sameEntry = item.kind !== 'word' ? true : item.seq == null ? true : row.seq != null && String(item.seq) === String(row.seq);
    return { enrolled: true, reading: row.reading, sameEntry };
  }
  /** a save's outcome from the write itself (GLUE: the corridor's commitStorePatchOutcome) */
  function publish(ledger, id, record) {
    try {
      const ack = ledger.write(id, record);
      if (glue.falseAckReleases && ack.acknowledged === false) return 'not-published';
      return 'published';
    } catch (err) {
      const outcome = err.outcome || 'uncertain';
      return glue.falseAckReleases && outcome === 'uncertain' ? 'not-published' : outcome;
    }
  }

  /** the hook's commit through the product admitAnswer (GLUE model of the corridor adapter) */
  async function hook(locks, e, evidence, when = dueNow) {
    const res = await core.admitAnswer({
      locks, clock: clockOf(when), storage: e.storage, where: evidence.surface,
      commit: async ({ now, answered, reserve }) => {
        const item = evidence.item;
        const named = evidence.card ?? null;
        const keyOf = item && (item.kind === 'word' ? `word:${item.term}` : `kanji:${item.literal}`);
        const bound = core.bindTarget(item, named, item ? facts(e, item, named ?? keyOf) : null);
        if (bound.refuse) return { outcome: 'not-published', decision: no(bound.refuse) };
        const record = bound.eligible ? e.ledger.read(bound.key) : null;
        const decision = core.decideReview(evidence, record, { now, answered });
        if (!decision.write) return { outcome: 'not-published', decision };
        const identity = item.kind === 'word' ? core.itemIdentity(item) : null;
        await tick(); // another page may run between this page's check and its reservation (two processes, no transaction)
        if (!glue.markAfterPublish && !reserve(identity)) return { outcome: 'not-published', decision: no('mark-unavailable') };
        await tick();
        const outcome = publish(e.ledger, bound.key, scheduler.next(record, core.reviewInstant(record.last_review, now), decision.rating).card);
        if (outcome === 'published') {
          e.revlog.push({ id: bound.key, rating: decision.rating, surface: evidence.surface });
          if (glue.markAfterPublish && identity) core.noteAnswered(e.storage, identity, evidence.surface, now);
          return { outcome, decision };
        }
        return { outcome, decision: no(outcome === 'uncertain' ? 'publish-uncertain' : 'publish-failed') };
      },
    });
    return res.admitted === false ? no(res.reason) : res.decision;
  }
  /** a deck page's word commit through the product admitAnswer (GLUE model of the deck engine): its own due gate, the
   * fresh answered re-check for the card on screen, the reservation, the write */
  async function deck(locks, d, cardId, word, rating, when = dueNow) {
    const where = `deck:${d.id}`;
    const res = await core.admitAnswer({
      locks, clock: clockOf(when), storage: d.storage, where,
      commit: async ({ now, answered, reserve }) => {
        const stored = d.ledger.read(cardId);
        if (!core.servable(stored, now, { learnAhead: true })) return { outcome: 'not-published', result: 'refused' };
        if (core.buriedHere(answered, word.term, word.reading, where)) return { outcome: 'not-published', result: 'answered-elsewhere' };
        const identity = core.wordIdentity(word.term, word.reading);
        await tick(); // another page may run between this page's check and its reservation
        if (!glue.markAfterPublish && !reserve(identity)) return { outcome: 'not-published', result: 'mark-unavailable' };
        await tick();
        const outcome = publish(d.ledger, cardId, scheduler.next(stored, now, rating).card);
        if (outcome === 'published' && glue.markAfterPublish) core.noteAnswered(d.storage, identity, where, now);
        return { outcome, result: outcome === 'published' ? 'graded' : outcome === 'uncertain' ? 'save-uncertain' : 'save-failed' };
      },
    });
    return res.admitted === false ? res.reason : res.result;
  }
  const deckOf = (storage, id = 'n2') => {
    const d = { id, ledger: new Ledger(), storage };
    d.ledger.records.set(`${id}:組織`, structuredClone(CARD));
    return d;
  };
  /** GLUE model of a quest's leave path: an item drawn but never attempted was only seen */
  const questLeave = (quest) => quest.drawn.filter((d) => !quest.attempted.includes(d.id)).map((d) =>
    glue.abandonPenalty
      ? { item: d.item, surface: `quest:${quest.id}`, kind: 'attempt', tests: 'reading', revealed: true, answer: { rating: 1 } }
      : { item: d.item, surface: `quest:${quest.id}`, kind: 'seen' });
  const attempt = (surface, extra) => ({ item: WORD, surface, kind: 'attempt', tests: 'reading', revealed: true, ...extra });
  const L = () => new Locks();

  const cases = [];
  const check = async (id, rule, fn) => {
    try {
      cases.push({ id, rule, pass: true, detail: await fn() });
    } catch (err) {
      cases.push({ id, rule, pass: false, error: err.message.split('\n')[0] });
    }
  };

  return (async () => {
    /* rule 1 */
    await check('P1', 1, async () => {
      const e = seeded();
      const before = json(e.ledger.records.get(T));
      const locks = L();
      for (const kind of ['seen', 'opened', 'saved', 'built']) await hook(locks, e, { item: WORD, surface: 'world:loom', kind });
      await hook(locks, e, { item: WORD, surface: 'ride:shiki', kind: 'seen', answer: { rating: 3 } });
      assert.equal(json(e.ledger.records.get(T)), before, 'the schedule record must not change');
      assert.equal(e.ledger.applied, 0);
      assert.equal(e.storage.getItem(core.ANSWERED_KEY), null);
      return 'seen, opened, saved, built and ride-watching: nothing written';
    });
    await check('P2', 1, async () => {
      const e = seeded();
      const d = await hook(L(), e, attempt('quest:q1', { answer: { rating: 3 } }));
      assert.deepEqual(d, { write: true, rating: 3, from: 3, capped: false });
      assert.equal(e.ledger.applied, 1);
      for (const r of [1, 2, 3, 4]) assert.equal(json(scheduler.next(CARD, dueNow, r).card), json(scheduler.repeat(CARD, dueNow)[r].card));
      return `unaided Good committed once (next due in ${days(e.ledger.records.get(T), dueNow)} days); next() equals the corridor's repeat()[r]`;
    });
    await check('P9', 1, async () => {
      const e = seeded();
      assert.deepEqual(await hook(L(), e, { item: { kind: 'kanji', literal: '戠' }, surface: 'room:parts', kind: 'attempt', tests: 'form', revealed: true, answer: { rating: 3 } }), no('no-schedule'));
      e.suspended.add(T);
      assert.deepEqual(await hook(L(), e, attempt('quest:q1', { answer: { rating: 3 } })), no('no-schedule'));
      assert.equal(e.ledger.applied, 0);
      return 'a part with no card, and a suspended card: no-schedule, nothing written';
    });
    await check('P14', 1, async () => {
      const e = seeded();
      enroll(e, 'word:記憶', CARD, 'きおく');
      const locks = L();
      assert.deepEqual(await hook(locks, e, { ...attempt('quest:q1', { answer: { rating: 3 } }), item: { kind: 'word', term: '記憶', reading: 'きおく' }, card: T }), no('target-mismatch'));
      assert.deepEqual(await hook(locks, e, attempt('quest:q1', { item: { kind: 'word', term: '組織', reading: 'くみおり' }, answer: { rating: 3 } })), no('target-mismatch'));
      assert.equal(e.ledger.applied, 0);
      assert.equal(e.storage.getItem(core.ANSWERED_KEY), null);
      assert.equal((await hook(locks, e, { ...attempt('quest:q1', { answer: { rating: 3 } }), card: T })).write, true);
      const f = owner();
      enroll(f, 'word:生', CARD, 'なま', '1590240');
      assert.deepEqual(await hook(L(), f, attempt('quest:q2', { item: { kind: 'word', term: '生', reading: 'なま', seq: '2001930' }, answer: { rating: 3 } })), no('target-mismatch'));
      assert.equal((await hook(L(), f, attempt('quest:q2', { item: { kind: 'word', term: '生', reading: 'なま', seq: '1590240' }, answer: { rating: 3 } }))).write, true);
      return 'another card, another reading, or another dictionary entry: target-mismatch, nothing written; the matching card and entry grade';
    });
    /* rule 2 */
    await check('P3', 2, async () => {
      const e = seeded();
      assert.deepEqual(await hook(L(), e, attempt('quest:q1', { answer: { rating: 3 }, help: [{ what: 'reading', about: WORD, reveals: ['reading'] }] })), { write: true, rating: 1, from: 3, capped: true });
      assert.equal(e.ledger.records.get(T).state, core.RELEARNING);
      assert.equal((await hook(L(), seeded(), attempt('quest:q1', { answer: { rating: 4 }, help: [{ what: 'part-name', about: WORD, reveals: ['form'] }, { what: 'reading', reveals: ['reading'] }] }))).rating, 1);
      assert.equal((await hook(L(), seeded(), attempt('quest:q1', { answer: { rating: 3 }, help: [{ what: 'audio', reveals: ['reading'] }] }))).rating, 1);
      assert.equal((await hook(L(), seeded(), attempt('quest:q1', { answer: { rating: 3 }, help: [{ what: 'reading', about: { kind: 'word', term: '記憶', reading: 'きおく' }, reveals: ['reading'] }] }))).rating, 2);
      return 'answer-showing help → Again (outranks other help and Easy; audio of the tested reading counts); a neighbour’s reading → Hard';
    });
    await check('P4', 2, async () => {
      const e = seeded();
      assert.deepEqual(await hook(L(), e, attempt('room:sound', { answer: { rating: 4 }, help: [{ what: 'part-name', about: WORD, reveals: ['form'] }] })), { write: true, rating: 2, from: 4, capped: true });
      assert.ok(new Date(e.ledger.records.get(T).due) < new Date(scheduler.next(CARD, dueNow, 3).card.due));
      const t = dueNow.getTime();
      assert.deepEqual(await hook(L(), seeded(), attempt('quest:q1', { answer: { rating: 3 }, answeredAt: t, help: [{ what: 'reading', about: WORD, reveals: ['reading'], at: t + 4000 }] })), { write: true, rating: 3, from: 3, capped: false });
      return 'other help caps Easy at Hard; help after the answer changes nothing';
    });
    await check('P5', 2, async () => {
      const e = seeded();
      const early = new Date(new Date(CARD.last_review).getTime() + DAY);
      assert.ok(early < new Date(CARD.due) && core.dayOf(early) !== core.dayOf(new Date(CARD.last_review)));
      assert.deepEqual(await hook(L(), e, attempt('quest:q1', { tests: 'meaning', answer: { rating: 3 }, help: [{ what: 'gloss', reveals: ['meaning'] }] }), early), no('not-due'));
      assert.deepEqual(await hook(L(), e, { item: { kind: 'word', term: '幟', reading: 'のぼり' }, surface: 'quest:q1', kind: 'attempt', tests: 'reading', revealed: true, answer: { rating: 3 } }, early), no('no-schedule'));
      assert.equal(e.ledger.applied, 0);
      assert.equal(e.storage.getItem(core.ANSWERED_KEY), null);
      return 'helped attempts on a card not due and on an unscheduled word: nothing written';
    });
    await check('P13', 2, async () => {
      const e = seeded();
      const t = dueNow.getTime();
      const shown = [{ what: 'reading', about: WORD, reveals: ['reading'] }];
      const locks = L();
      for (const ev of [
        attempt('quest:q1', { tests: undefined, answer: { rating: 4 }, help: shown }),
        attempt('quest:q1', { tests: 'sound', answer: { rating: 4 }, help: shown }),
        attempt('quest:q1', { answer: { rating: 3 }, help: [{ what: 'reading', reveals: ['sound'] }] }),
        attempt('quest:q1', { answer: { rating: 3 }, help: 'reading' }),
        attempt('quest:q1', { answeredAt: NaN, answer: { rating: 4 }, help: [{ what: 'reading', about: WORD, reveals: ['reading'], at: t - 1000 }] }),
        attempt('quest:q1', { answeredAt: Infinity, answer: { rating: 3 } }),
        attempt('quest:q1', { answer: { rating: 5 } }),
        attempt('quest:q1', { answer: { selfCheck: 'maybe' } }),
        attempt('quest:q1', { answer: { rating: 3, claim: true } }),
        attempt('quest:q1', { revealed: 'yes', answer: { rating: 3 } }),
      ]) assert.deepEqual(await hook(locks, e, ev), no('invalid-task'));
      assert.deepEqual(await hook(locks, e, { ...attempt('quest:q1', { answer: { rating: 3 } }), item: { kind: 'word', term: '組織' } }), no('invalid-task'));
      for (const surface of ['deck:n2', 'corridor', 'course', 'lesson:N5-1', 'quest:', 'world:loom quarter', undefined, 'course:../deck', 'course:a\u0000b', 'course:a/b', 'quest:.x', 'room:a..b', `ride:${'x'.repeat(65)}`, 'world:a\\b']) {
        assert.deepEqual(await hook(locks, e, attempt(surface, { answer: { rating: 3 } })), no('untrusted-surface'), `surface ${JSON.stringify(surface)}`);
      }
      assert.equal(e.ledger.applied, 0);
      for (const ok of ['course:shiki', 'quest:q1', 'world:織の街', 'room:sound-2', 'ride:line_1.a']) assert.equal(core.trustedSurface(ok), true, ok);
      return 'malformed facet, help, answer, item, a NaN or infinite answer time, a non-boolean reveal: invalid-task; unknown or unsafe surfaces (../, NUL, /, \\, leading dot, .., over 64): untrusted-surface; nothing written; safe ids pass';
    });
    /* rule 3 */
    await check('P6', 3, async () => {
      const e = seeded();
      const locks = L();
      const ride = (extra) => hook(locks, e, { item: WORD, surface: 'ride:shiki', kind: 'attempt', tests: 'meaning', ...extra });
      assert.deepEqual(await ride({ answer: { claim: true } }), no('claim-without-check'));
      assert.deepEqual(await ride({ answer: { selfCheck: 'knew' } }), no('claim-without-check'));
      assert.deepEqual(await ride({ revealed: true }), no('no-answer'));
      assert.deepEqual(await ride({ answer: { rating: 3 } }), no('claim-without-check'));
      assert.equal(e.ledger.applied, 0);
      assert.equal((await ride({ revealed: true, answer: { selfCheck: 'knew' } })).rating, 3);
      assert.deepEqual(await ride({ revealed: true, answer: { selfCheck: 'knew' } }), no('answered-today'));
      assert.equal((await hook(L(), seeded(), { item: WORD, surface: 'ride:shiki', kind: 'attempt', tests: 'meaning', revealed: true, answer: { selfCheck: 'missed' } })).rating, 1);
      return 'a tap, a self-check or rating before the reveal, the reveal alone: nothing written; reveal + knew → Good once; missed → Again';
    });
    /* rule 4 */
    await check('P7', 4, async () => {
      const e = seeded();
      core.noteAnswered(e.storage, core.wordIdentity('組織', 'ソシキ'), 'deck:n2', dueNow);
      assert.deepEqual(await hook(L(), e, attempt('world:loom', { answer: { rating: 3 } })), no('answered-today'));
      const f = seeded();
      const locks = L();
      await hook(locks, f, attempt('quest:q1', { answer: { rating: 1 } }));
      const soon = new Date(dueNow.getTime() + 20 * MIN);
      assert.equal(core.servable(f.ledger.records.get(T), soon), true);
      assert.deepEqual(await hook(locks, f, attempt('room:sound', { answer: { rating: 3 } }), soon), no('answered-today'));
      const lastSecond = new Date(core.endOfDay(dueNow) - 999); // the study day turns at 04:00
      assert.deepEqual(await hook(locks, f, attempt('world:loom', { answer: { rating: 3 } }), lastSecond), no('answered-today'));
      assert.equal((await hook(locks, f, attempt('world:loom', { answer: { rating: 3 } }), new Date(lastSecond.getTime() + 2000))).write, true);
      const c = seeded();
      assert.equal((await hook(locks, c, attempt('course:shiki', { answer: { rating: 1 } }))).write, true);
      assert.deepEqual(await hook(locks, c, attempt('course:shiki', { answer: { rating: 1 } }), soon), no('answered-today'));
      return 'a katakana alias blocks the world; after an Again a room is refused; 03:59:59 refused, 04:00:01 graded; course under the same cap';
    });
    await check('P8', 4, async () => {
      const e = owner();
      enroll(e, 'kanji:織', CARD);
      core.noteAnswered(e.storage, core.wordIdentity('織物', 'おりもの'), 'deck:n2', dueNow);
      const locks = L();
      const k = (surface, now) => hook(locks, e, { item: { kind: 'kanji', literal: '織' }, surface, kind: 'attempt', tests: 'form', revealed: true, answer: { rating: 1 } }, now);
      assert.equal((await k('world:loom', dueNow)).write, true);
      assert.deepEqual(await k('quest:q2', new Date(dueNow.getTime() + 20 * MIN)), no('answered-today'));
      assert.equal(Object.keys(core.answeredToday(e.storage, dueNow)).length, 1);
      return 'a kanji is not blocked by a word and grades once a day by its own last review; it marks no word';
    });
    await check('P12', 4, async () => {
      const e = seeded();
      const locks = L();
      const [a, b] = await Promise.all([hook(locks, e, attempt('quest:q1', { answer: { rating: 3 } })), hook(locks, e, attempt('world:loom', { answer: { rating: 4 } }))]);
      assert.equal([a, b].filter((d) => d.write).length, 1);
      assert.equal(e.ledger.applied, 1);
      return 'two hook attempts on one card issued at once: decided inside the admission, one grade';
    });
    await check('P15', 4, async () => {
      const run = async (order) => {
        const storage = new MemoryStorage();
        const world = seeded(storage);
        const dk = deckOf(storage);
        const locks = L();
        const surface = order.endsWith('course') ? 'course:shiki' : 'quest:q1';
        const w = () => hook(locks, world, attempt(surface, { answer: { rating: 3 } }));
        const k = () => deck(locks, dk, 'n2:組織', WORD, 3);
        if (order.startsWith('world-then-deck')) { await w(); await k(); }
        else await Promise.all([w(), k()]);
        return world.ledger.applied + dk.ledger.applied;
      };
      assert.equal(await run('world-then-deck'), 1);
      assert.equal(await run('world-then-deck-course'), 1);
      for (let i = 0; i < 5; i++) assert.equal(await run(i % 2 ? 'simultaneous-course' : 'simultaneous'), 1);
      return 'a deck card on screen while a quest or course grades is refused; hook and deck at once (×5) give one grade';
    });
    await check('P16', 4, async () => {
      const refusing = new RefusingStorage();
      const L1 = L();
      assert.deepEqual(await hook(L1, seeded(refusing), attempt('quest:q1', { answer: { rating: 3 } })), no('mark-unavailable'));
      assert.equal(await deck(L1, deckOf(refusing), 'n2:組織', WORD, 3), 'mark-unavailable');
      assert.deepEqual(await hook(null, seeded(), attempt('quest:q1', { answer: { rating: 3 } })), no('no-shared-admission'));
      assert.equal(await deck(null, deckOf(new MemoryStorage()), 'n2:組織', WORD, 3), 'no-shared-admission');
      const s3 = new MemoryStorage();
      const w3 = seeded(s3);
      const L3 = L();
      w3.ledger.failNext = 'before';
      assert.deepEqual(await hook(L3, w3, attempt('quest:q1', { answer: { rating: 3 } })), no('publish-failed'));
      assert.deepEqual(core.answeredToday(s3, dueNow), {});
      assert.equal(await deck(L3, deckOf(s3), 'n2:組織', WORD, 3), 'graded');
      const s4 = new FailingAfter(1);
      const w4 = seeded(s4);
      const d4 = deckOf(s4);
      const L4 = L();
      w4.ledger.failNext = 'before';
      assert.deepEqual(await hook(L4, w4, attempt('quest:q1', { answer: { rating: 3 } })), no('publish-failed'));
      assert.equal(await deck(L4, d4, 'n2:組織', WORD, 3), 'answered-elsewhere');
      assert.equal(w4.ledger.applied + d4.ledger.applied, 0);
      return 'a refused mark → no grade; no Web Locks → nothing; a failed publication releases its own reservation; a refused release leaves the word resting; never two grades';
    });
    await check('P17', 4, async () => {
      const storage = new MemoryStorage();
      const dk = deckOf(storage);
      const world = seeded(storage);
      const locks = L();
      assert.equal(await deck(locks, dk, 'n2:組織', WORD, 1), 'graded');
      const soon = new Date(dueNow.getTime() + 20 * MIN);
      dk.ledger.failNext = 'before';
      assert.equal(await deck(locks, dk, 'n2:組織', WORD, 3, soon), 'save-failed');
      assert.deepEqual(core.answeredToday(storage, soon), { [core.wordIdentity('組織', 'そしき')]: ['deck:n2'] });
      assert.deepEqual(await hook(locks, world, attempt('quest:q1', { answer: { rating: 3 } }), soon), no('answered-today'));
      assert.equal(await deck(locks, dk, 'n2:組織', WORD, 3, new Date(soon.getTime() + MIN)), 'graded');
      return 'W2’s 0125 sequence: an earlier successful mark survives a failed home step; the quest is refused; the home step still grades';
    });
    await check('P18', 4, async () => {
      const run = async (mode) => {
        const storage = new MemoryStorage();
        const world = seeded(storage);
        const dk = deckOf(storage);
        const locks = L();
        world.ledger.failNext = mode;
        const w = await hook(locks, world, attempt('quest:q1', { answer: { rating: 3 } }));
        const k = await deck(locks, dk, 'n2:組織', WORD, 3);
        return { w, k, landed: world.ledger.applied + dk.ledger.applied };
      };
      const lost = await run('after-ack');
      assert.equal(lost.w.write, true);
      assert.equal(lost.k, 'answered-elsewhere');
      assert.equal(lost.landed, 1);
      const unknown = await run('uncertain');
      assert.deepEqual(unknown.w, no('publish-uncertain'));
      assert.equal(unknown.k, 'answered-elsewhere');
      assert.equal(unknown.landed, 1);
      const refusedRun = await run('before');
      assert.deepEqual(refusedRun.w, no('publish-failed'));
      assert.equal(refusedRun.k, 'graded');
      assert.equal(refusedRun.landed, 1);
      return 'published with the acknowledgment lost keeps the mark; uncertain keeps the reservation; confirmed not-published releases its own; never two';
    });
    await check('P19', 4, async () => {
      const storage = new MemoryStorage();
      const world = seeded(storage);
      const dk = deckOf(storage);
      const dk2 = deckOf(storage, 'n1');
      const locks = L();
      const midnight = core.endOfDay(dueNow) + 1; // the study day's own turn, 04:00
      let t = midnight - 50;
      const clock = () => new Date(t);
      const d1 = deck(locks, dk, 'n2:組織', WORD, 3, new Date(midnight + 50));
      const w1 = hook(locks, world, attempt('quest:q1', { answer: { rating: 3 } }), clock);
      w1.catch(() => {}); // awaited below; on a red tree its rejection must not escape
      t = midnight + 50;
      assert.equal(await d1, 'graded');
      assert.deepEqual(await w1, no('answered-today'));
      t = midnight + 100;
      assert.equal(await deck(locks, dk2, 'n1:組織', WORD, 3, clock), 'answered-elsewhere');
      assert.equal(world.ledger.applied + dk.ledger.applied + dk2.ledger.applied, 1);
      return 'the day turns while waiting for the lock: the day is sampled inside the admission; the new day’s key survives; one grade';
    });
    await check('P20', 4, async () => {
      for (const surface of ['world:loom', 'quest:q1', 'room:sound', 'ride:shiki', 'course:shiki']) {
        const d = await hook(null, seeded(), attempt(surface, { answer: { rating: 3 } }));
        assert.deepEqual(d, no('no-shared-admission'), surface);
        for (const lang of ['en', 'ja']) assert.ok((core.refusalWords(d.reason, lang) || '').length > 20, `${surface} ${lang}`);
      }
      assert.equal(await deck(null, deckOf(new MemoryStorage()), 'n2:組織', WORD, 3), 'no-shared-admission');
      for (const reason of ['no-shared-admission', 'mark-unavailable', 'publish-failed', 'publish-uncertain']) {
        for (const lang of ['en', 'ja']) assert.ok(core.refusalWords(reason, lang), `${reason} ${lang}`);
      }
      assert.ok(!/won’t change|didn’t change/.test(core.refusalWords('publish-uncertain', 'en')));
      assert.equal(core.refusalWords('evidence-only', 'en'), null, 'a reason with no learner-facing refusal has no line');
      return 'without Web Locks every hook surface and the deck refuse with an English and a Japanese line; the uncertain line never claims the schedule is unchanged';
    });
    await check('P21', 4, async () => {
      const storage = new MemoryStorage();
      const dk = deckOf(storage);
      const world = seeded(storage);
      const locks = L();
      dk.ledger.failNext = 'uncertain';
      assert.equal(await deck(locks, dk, 'n2:組織', WORD, 1), 'save-uncertain');
      const soon = new Date(dueNow.getTime() + 20 * MIN);
      assert.equal(await deck(locks, dk, 'n2:組織', WORD, 3, soon), 'graded');
      assert.deepEqual(await hook(locks, world, attempt('quest:q1', { answer: { rating: 3 } }), soon), no('answered-today'));
      const en = core.refusalWords('publish-uncertain', 'en');
      const ja = core.refusalWords('publish-uncertain', 'ja');
      assert.ok(!/today|again/i.test(en) && !/今日|もう採点/.test(ja));
      assert.ok(/couldn’t confirm/.test(en) && /practis/.test(en) && /確かめられません/.test(ja) && /練習/.test(ja));
      return 'W2’s 0150 sequence: after an uncertain deck Again the home step grades and the quest is refused; the uncertain line promises nothing about today';
    });
    await check('P22', 4, async () => {
      // the four refusal lines, pinned word for word: English as frozen in HOOKS-SPEC r7 §3.6 (its straight ' typeset as ’, the
      // app's house style), Japanese as Kimi passed them (0155). mark-unavailable and publish-failed differ only by 安全に / “safely”
      const APPROVED_LINES = {
        "no-shared-admission": ["This page can't keep answers in step with your other Bunki pages, so this card is practice only: your answer won't change its schedule.", "このページはほかの Bunki のページと答えをそろえられないため、この札は練習だけです。答えても予定は変わりません。"],
        "mark-unavailable": ["This answer couldn't be saved safely, so it didn't change the card's schedule. You can keep practising.", "この答えは安全に保存できなかったため、札の予定は変わっていません。このまま練習を続けられます。"],
        "publish-failed": ["This answer couldn't be saved, so it didn't change the card's schedule. You can keep practising.", "この答えは保存できなかったため、札の予定は変わっていません。このまま練習を続けられます。"],
        "publish-uncertain": ["We couldn't confirm this answer was saved. You can keep practising.", "この答えが保存されたか確かめられませんでした。このまま練習を続けられます。"],
      };
      for (const [reason, [en, ja]] of Object.entries(APPROVED_LINES)) {
        assert.equal(core.refusalWords(reason, 'en'), en.replaceAll("'", '’'), `${reason} en`);
        assert.equal(core.refusalWords(reason, 'ja'), ja, `${reason} ja`);
      }
      // HOOKS r8 §4: the four decision refusals, word for word as approved by the Claude stand-in (0507, 0511) and Grok
      // (0508, 0512); owner-changed and review-unverified take approved lines
      const APPROVED_R8 = {
        'answered-today': ['You’ve already reviewed this today, so this answer is practice: it didn’t change the card’s schedule.', 'これは今日もう復習したので、この答えは練習で、札の予定を変えていません。'],
        'not-due': ['This card isn’t due yet, so this answer is practice: its schedule is unchanged.', 'この札はまだ復習の時期ではないので、この答えは練習です。予定は変わっていません。'],
        'no-schedule': ['This isn’t on your review schedule right now, so this answer is practice.', 'これは今は復習の予定に入っていないので、この答えは練習です。'],
        'not-recorded': ['This answer couldn’t be recorded for review. You can keep practising.', 'この答えは復習に記録できませんでした。このまま練習を続けられます。'],
      };
      for (const [reason, [en, ja]] of Object.entries(APPROVED_R8)) {
        assert.equal(core.refusalWords(reason, 'en'), en, `${reason} en`);
        assert.equal(core.refusalWords(reason, 'ja'), ja, `${reason} ja`);
      }
      for (const lang of ['en', 'ja']) {
        assert.equal(core.refusalWords('owner-changed', lang), core.refusalWords('publish-failed', lang));
        assert.equal(core.refusalWords('review-unverified', lang), core.refusalWords('not-recorded', lang));
      }
      return 'the eight refusal lines are the approved text, word for word: r7\u2019s four (HOOKS-SPEC r7, Kimi 0155) and r8\u2019s four (stand-in and Grok)';
    });
    await check('P23', 2, async () => {
      // HOOKS r8 rule 2: help labelled 'unrelated' exempts only under an annotation bound to this attempt with the admitted
      // policy; a shown target answer is Again whatever its label; related, unlabelled or unbound help caps at Hard
      const item = { kind: 'kanji', literal: '職' };
      const base = { kind: 'attempt', item, surface: 'course:kanji-shiki-shoku-r1', tests: 'meaning', revealed: true, answer: { selfCheck: 'knew' }, answeredAt: 100 };
      const row = (about, reveals, relevance) => ({ what: 'dictionary', ...(about ? { about } : {}), reveals, at: 50, ...(relevance ? { relevance } : {}) });
      const POLICY = `w3-help-relevance-r8-v1:${'a'.repeat(64)}`; // the admitted policy, passed in by the hook adapter
      const bound = (help, over = {}) => ({ ...base, help, helpRelevance: { policy: POLICY, attemptId: 'a1', sessionId: 's1',
        targetIdentity: `kanji:${core.itemIdentity(item)}`, tests: 'meaning', origins: help.map((_, i) => ({ eventId: `e${i}`, sessionId: 's0' })), ...over } });
      const g = (e, relevancePolicy = POLICY) => core.decideReview(e, CARD, { now: dueNow, answered: {}, relevancePolicy }).rating;
      const rain = row({ kind: 'kanji', literal: '雨' }, ['meaning'], 'unrelated');
      assert.equal(g(bound([rain])), 3, 'unrelated help under a bound annotation: Good');
      assert.equal(g(bound([row({ kind: 'kanji', literal: '耳' }, ['meaning'], 'related')])), 2, 'related: Hard');
      assert.equal(g({ ...base, help: [row({ kind: 'kanji', literal: '雨' }, ['meaning'])] }), 2, 'unlabelled: Hard (r7)');
      assert.equal(g(bound([rain], { policy: `w3-help-relevance-r8-v1:${'0'.repeat(64)}` })), 2, 'another policy: Hard');
      assert.equal(g(bound([rain]), null), 2, 'no admitted policy passed: no exemption, Hard');
      assert.equal(g(bound([rain], { tests: 'reading' })), 2, 'bound to another facet: Hard');
      assert.equal(g(bound([row(item, ['meaning'], 'unrelated')])), 1, 'the target answer shown, labelled unrelated: Again');
      assert.equal(g(bound([row(null, ['meaning'])])), 1, 'an unresolved general reveal: Again');
      return 'unrelated + bound to the admitted policy → Good; related, unlabelled, another policy, no policy, another facet → Hard; a shown target answer (even labelled unrelated) or an unresolved general reveal → Again';
    });
    /* rule 5 */
    await check('P10', 5, async () => {
      const e = seeded();
      const locks = L();
      for (const ev of questLeave({ id: 'q3', drawn: [{ id: T, item: WORD }], attempted: [] })) await hook(locks, e, ev);
      assert.equal(e.ledger.applied, 0);
      assert.equal(e.storage.getItem(core.ANSWERED_KEY), null);
      return 'a quest left unattempted writes nothing';
    });
    await check('P11', 5, async () => {
      const e = seeded();
      const locks = L();
      await hook(locks, e, attempt('quest:q4', { answer: { rating: 3 } }));
      const committed = json(e.ledger.records.get(T));
      for (const ev of questLeave({ id: 'q4', drawn: [{ id: T, item: WORD }], attempted: [T] })) await hook(locks, e, ev);
      assert.equal(json(e.ledger.records.get(T)), committed);
      assert.deepEqual(await hook(locks, e, attempt('quest:q4', { answer: { rating: 4 } }), new Date(dueNow.getTime() + 5 * MIN)), no('answered-today'));
      assert.equal(e.ledger.applied, 1);
      return 'graded, left, back the same day: the grade stays, the re-entry is refused';
    });
    return cases;
  })();
}

/* ------------------------------------------------------------------ product glue: the deck engines and the corridor */
const ENGINE_SOURCES = {
  deck: readFileSync(join(CORRIDOR, 'decks/player/engine.js'), 'utf8'),
  context: readFileSync(join(CORRIDOR, 'decks/context-dense/engine.js'), 'utf8'),
};
const CORRIDOR_SOURCE = readFileSync(join(CORRIDOR, 'corridor.js'), 'utf8');
const CORE_IMPORT = "import * as srsCore from '../../modules/srs-days.mjs';";
const DAYS_SOURCE = readFileSync(join(CORRIDOR, 'modules/srs-days.mjs'), 'utf8');
const STUDY_DAY_SOURCE = readFileSync(join(CORRIDOR, 'modules/study-day.mjs'), 'utf8');
const dataUrl = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
/** the app's door to the scheduler (modules/srs-days.mjs) over the given srs-core source, so a control's edit reaches it */
function daysSource(coreSource) {
  const swap = (text, from, to) => {
    if (!text.includes(from)) throw new Error(`srs-days: its import of ${from} changed`);
    return text.replaceAll(from, to);
  };
  return swap(swap(DAYS_SOURCE, "'../vendor/shared-study-engine/client/vendor/srs-core.mjs'", `'${dataUrl(coreSource)}'`), "'./study-day.mjs'", `'${dataUrl(STUDY_DAY_SOURCE)}'`);
}
const UI_COPY_IMPORT = "import { formatCorridorPauseWords } from '../../modules/srs-ui-copy.mjs';";
/** the actual engines, importing the given srs-core source (a control's edit reaches them too) */
async function loadEngines(coreSource, edits = {}) {
  const coreUrl = dataUrl(daysSource(coreSource));
  const uiCopyUrl = `data:text/javascript;base64,${Buffer.from(UI_COPY_SOURCE).toString('base64')}`;
  const out = {};
  for (const [name, original] of Object.entries(ENGINE_SOURCES)) {
    const text = mutate(original, edits[name] || [], name);
    if (text.split(CORE_IMPORT).length !== 2) throw new Error(`${name} engine: its srs-core import changed`);
    if (text.split(UI_COPY_IMPORT).length !== 2) throw new Error(`${name} engine: its srs-ui-copy import changed`);
    out[name] = await importSource(
      text
        .replace(CORE_IMPORT, `import * as srsCore from '${coreUrl}';`)
        .replace(UI_COPY_IMPORT, `import { formatCorridorPauseWords } from '${uiCopyUrl}';`),
    );
  }
  return out;
}

/* HOOKS r8 install and wiring: W3's rule and the one caller, imported from their text so a control can edit them */
const R8_SOURCES = r8.r8Sources(CORRIDOR);
const R8_MODS = { relevance: await importSource(R8_SOURCES.relevance), caller: await importSource(R8_SOURCES.caller) };
async function glueSuite(core, engines, corridorProgram, mods = R8_MODS) {
  const scheduler = core.createScheduler(fsrsApi, pin);
  const MIN = 60e3;
  const base = new Date('2026-10-10T09:00:00');
  let card = fsrsApi.createEmptyCard(base);
  for (const [t, r] of [[0, 3], [10 * MIN, 3]]) card = scheduler.next(card, new Date(base.getTime() + t), r).card;
  const CARD = card;
  const dueNow = new Date(new Date(CARD.due).getTime() + 3600e3);
  const stored = (c) => ({ ...c, due: new Date(c.due).toISOString(), ...(c.last_review ? { last_review: new Date(c.last_review).toISOString() } : {}) });
  const revive = (s) => ({ ...s, due: new Date(s.due), ...(s.last_review ? { last_review: new Date(s.last_review) } : {}) });
  const WORD = { term: '組織', reading: 'そしき', id: 'w-soshiki' };
  const IDENT = core.wordIdentity('組織', 'そしき');
  const KEY = core.ANSWERED_KEY;
  const marks = (storage, at = dueNow) => core.answeredToday(storage, at)[IDENT] || [];
  /* the deck mount's ledger and gate (host glue): fresh-read-then-write, refused or failed */
  const deckHost = (cards) => {
    const host = { state: { cards: structuredClone(cards) }, failNext: false, applied: 0 };
    host.write = (change) => {
      const before = host.state;
      const next = change(before);
      if (!next) return { refused: true };
      if (host.failNext) { host.failNext = false; return { failed: true }; }
      host.state = next;
      host.applied += 1;
      return { state: next, before };
    };
    host.change = (id, rating) => (fresh, now) => {
      const s = fresh.cards[id] ?? null;
      if (!core.servable(s, now, { learnAhead: true })) return null;
      return { cards: { ...fresh.cards, [id]: scheduler.next(s ? revive(s) : fsrsApi.createEmptyCard(now), now, rating).card } };
    };
    return host;
  };
  const deckGrade = (locks, storage, host, { id = 'c1', word = WORD, card = { type: 'cloze' }, rating = 3, clock = () => dueNow } = {}) =>
    engines.deck.admitDeckGrade({ locks, storage, deckId: 'n2', id, word, card, write: host.write, change: host.change(id, rating), clock });
  const corridorRecord = () => ({ taken: [{ t: 'word', id: '組織', started: 1 }], srs: { 'word:組織': stored(CARD) }, revlog: [], stats: {}, suspended: {}, deepWords: {} });
  const corridorBox = (opts = {}) => {
    if (corridorProgram instanceof Error) throw corridorProgram;
    return layer.corridorSandbox(corridorProgram, { core, fsrsApi, pin, record: corridorRecord(), dict: { 組織: { r: 'そしき', m: ['organization'] } }, clock: () => dueNow, ...opts });
  };
  const hookEvidence = (extra = {}) => ({ kind: 'attempt', item: { kind: 'word', term: '組織', reading: 'そしき' }, surface: 'quest:q1', tests: 'reading', revealed: true, answer: { rating: 3 }, ...extra });
  const reviewLine = (box) => box.S.review?.answerRefusal;
  const reviewRun = (box) => {
    const item = { t: 'word', id: '組織' };
    const rv = { queue: [item], ix: 0, revealed: true, history: [], done: { again: 0, hard: 0, good: 0, easy: 0 }, pending: null, declared: null };
    box.S.review = rv;
    return { rv, item, grade: () => box.lifted.admitStandardGrade({ rv, item, key: 'good', skey: 'word:組織', rating: 3 }) };
  };

  const cases = [];
  const check = async (id, rule, fn) => {
    const at = id[0] === 'E' ? 'engine' : 'corridor';
    try { cases.push({ id, rule, layer: at, pass: true, detail: await fn() }); }
    catch (err) { cases.push({ id, rule, layer: at, pass: false, error: err.message.split('\n')[0] }); }
  };

  /* the deck engines (actual admitDeckGrade and admitContextGrade) */
  await check('E1', 4, async () => {
    const storage = new MemoryStorage();
    const host = deckHost({ c1: stored(CARD) });
    assert.equal((await deckGrade(new Locks(), storage, host)).result, 'graded');
    assert.equal(host.applied, 1);
    assert.deepEqual(marks(storage), ['deck:n2']);
    return 'a deck word card grades under the admission and marks its word';
  });
  await check('E2', 4, async () => {
    const storage = new MemoryStorage();
    core.noteAnswered(storage, IDENT, 'quest:q1', dueNow);
    const host = deckHost({ c1: stored(CARD) });
    assert.equal((await deckGrade(new Locks(), storage, host)).result, 'answered-elsewhere');
    assert.equal(host.applied, 0);
    const host2 = deckHost({ c1: stored(scheduler.next(CARD, dueNow, 1).card) });
    assert.equal((await deckGrade(new Locks(), storage, host2, { clock: () => new Date(dueNow.getTime() + 20 * MIN) })).result, 'graded');
    return 'a word answered elsewhere since the card was shown rests; a card in its learning steps keeps them';
  });
  await check('E3', 4, async () => {
    const storage = new MemoryStorage();
    const host = deckHost({ c1: stored(CARD), k1: stored(CARD) });
    assert.equal((await deckGrade(null, storage, host)).result, 'no-shared-admission');
    assert.equal(host.applied, 0);
    assert.equal((await deckGrade(null, storage, host, { id: 'k1', card: { type: 'kanji' } })).result, 'graded');
    assert.equal(host.applied, 1);
    assert.equal(storage.getItem(KEY), null);
    return 'without Web Locks a deck word card is refused while a deck 字 card grades as before, marking nothing';
  });
  await check('E4', 4, async () => {
    const host = deckHost({ c1: stored(CARD) });
    assert.equal((await deckGrade(new Locks(), new RefusingStorage(), host)).result, 'mark-unavailable');
    assert.equal(host.applied, 0);
    return 'a deck mark that cannot be written refuses the grade';
  });
  await check('E5', 4, async () => {
    const storage = new MemoryStorage();
    const host = deckHost({ c1: stored(CARD) });
    host.failNext = true;
    assert.equal((await deckGrade(new Locks(), storage, host)).result, 'failed');
    assert.equal(marks(storage).length, 0, 'its own reservation is released');
    const s2 = new MemoryStorage();
    const h2 = deckHost({ c1: stored(CARD) });
    const locks = new Locks();
    assert.equal((await deckGrade(locks, s2, h2, { rating: 1 })).result, 'graded');
    h2.failNext = true;
    const later = new Date(dueNow.getTime() + 20 * MIN);
    assert.equal((await deckGrade(locks, s2, h2, { clock: () => later })).result, 'failed');
    assert.deepEqual(marks(s2, later), ['deck:n2'], 'the earlier successful mark is kept');
    return 'a deck write refused before storing releases its own reservation; a failed home step keeps the earlier mark (W2 0125)';
  });
  await check('E6', 4, async () => {
    const card6 = { id: 'x1', target: '組織', reading: 'そしき' };
    const ctxHost = (cards, failSave = false) => {
      const h = { state: { cards: structuredClone(cards) }, saved: 0 };
      h.load = () => structuredClone(h.state);
      h.save = (next) => { if (failSave) return false; h.state = next; h.saved += 1; return true; };
      h.change = (fresh, now) => {
        const s = fresh.cards[card6.id] ?? null;
        if (!core.servable(s, now, { learnAhead: true })) return null;
        return { cards: { ...fresh.cards, [card6.id]: scheduler.next(revive(s), now, 3).card } };
      };
      return h;
    };
    const go = (locks, storage, h) => engines.context.admitContextGrade({ locks, storage, card: card6, load: h.load, save: h.save, change: h.change, clock: () => dueNow });
    const s1 = new MemoryStorage();
    assert.equal((await go(new Locks(), s1, ctxHost({ x1: stored(CARD) }))).result, 'graded');
    assert.deepEqual(marks(s1), ['context']);
    const s2 = new MemoryStorage();
    core.noteAnswered(s2, IDENT, 'deck:n2', dueNow);
    const h2 = ctxHost({ x1: stored(CARD) });
    assert.equal((await go(new Locks(), s2, h2)).result, 'answered-elsewhere');
    assert.equal(h2.saved, 0);
    assert.equal((await go(null, new MemoryStorage(), ctxHost({ x1: stored(CARD) }))).result, 'no-shared-admission');
    const s4 = new MemoryStorage();
    assert.equal((await go(new Locks(), s4, ctxHost({ x1: stored(CARD) }, true))).result, 'failed');
    assert.equal(marks(s4).length, 0, 'a save that stored nothing releases its own reservation');
    return 'the context deck: graded and marked; answered elsewhere rests; no Web Locks refuses; a failed save releases its reservation';
  });

  /* the corridor (actual corridor.js functions, lifted into a sandbox) */
  await check('C1', 4, async () => {
    const want = { confirmed: ['published', true, true], 'ui-replay-refused': ['published', false, false], 'epoch-after-write': ['published', false, false],
      'recovery-durable': ['published', false, false], 'recovery-unknown': ['uncertain', false, false], 'not-active': ['not-published', false, false],
      'reject-after-producer': ['not-published', false, false], 'pre-write-refusal': ['not-published', false, false] };
    for (const [mode, [outcome, acknowledged, boolean]] of Object.entries(want)) {
      const a = corridorBox();
      a.box.mode = mode;
      const r = await a.lifted.commitStorePatchOutcome(() => ({ revlog: [[1, 'x', 3]] }));
      assert.equal(r.outcome, outcome, `${mode} outcome`);
      assert.equal(r.acknowledged, acknowledged, `${mode} acknowledged`);
      const b = corridorBox();
      b.box.mode = mode;
      assert.equal(await b.lifted.commitStorePatch(() => ({ revlog: [[1, 'x', 3]] })), boolean, `${mode}: commitStorePatch's boolean is unchanged`);
    }
    const d = corridorBox();
    const declined = await d.lifted.commitStorePatchOutcome(() => { throw Object.assign(new Error('producer-declined'), { code: 'producer-declined', reason: 'x' }); });
    assert.equal(declined.outcome, 'not-published');
    assert.deepEqual(d.box.failures, [], 'a declined write raises no store failure');
    return 'commitStorePatchOutcome: published (acknowledged only when owned and replayed; also recovery with a durable target), uncertain, not-published; commitStorePatch’s boolean unchanged in every mode; a decline raises no store failure';
  });
  await check('C2', 4, async () => {
    const box = corridorBox();
    assert.equal((await box.lifted.reportHookAttempt(hookEvidence())).write, true);
    assert.equal(box.box.writes, 1);
    assert.equal(box.box.record.revlog.length, 1);
    assert.ok(String(box.box.markAtWrite).includes('quest:q1'), 'the mark was reserved before the grade was published');
    return 'the hook adapter grades a saved word, reserving its mark before publication';
  });
  await check('C3', 4, async () => {
    const run = async (mode) => {
      const box = corridorBox();
      box.box.mode = mode;
      const r = await box.lifted.reportHookAttempt(hookEvidence());
      return { r, box, mark: String(box.storage.getItem(KEY)) };
    };
    const unknown = await run('recovery-unknown');
    assert.equal(unknown.r.reason, 'publish-uncertain');
    assert.ok(unknown.mark.includes('quest:q1'), 'uncertain keeps the mark');
    const durable = await run('recovery-durable');
    assert.equal(durable.r.write, true);
    assert.ok(durable.mark.includes('quest:q1'));
    const lost = await run('epoch-after-write');
    assert.equal(lost.r.write, true);
    assert.ok(lost.mark.includes('quest:q1'), 'a lost acknowledgment keeps the mark');
    const rejected = await run('reject-after-producer');
    assert.equal(rejected.r.reason, 'publish-failed');
    assert.ok(!rejected.mark.includes('quest:q1'), 'a confirmed non-publication releases its own mark');
    const inactive = await run('not-active');
    assert.equal(inactive.r.reason, 'publish-failed');
    assert.equal(inactive.box.box.producerRan, 0);
    const box = corridorBox();
    assert.equal((await box.lifted.reportHookAttempt({ ...hookEvidence(), kind: 'seen' })).write, false);
    assert.equal(box.box.writes, 0);
    assert.deepEqual(box.box.failures, [], 'a refused attempt raises no store failure');
    return 'the adapter’s outcomes: uncertain and a lost acknowledgment keep the mark; a confirmed non-publication releases it; a refusal writes nothing and raises no store failure';
  });
  await check('C4', 1, async () => {
    const box = corridorBox();
    box.box.record.taken.push({ t: 'word', id: '記憶', started: 1 });
    assert.equal((await box.lifted.reportHookAttempt(hookEvidence({ item: { kind: 'word', term: '記憶', reading: 'きおく' }, card: 'word:組織' }))).reason, 'target-mismatch');
    const seq = corridorBox();
    seq.box.record.taken[0].entrySeq = '1590240';
    assert.equal((await seq.lifted.reportHookAttempt(hookEvidence({ item: { kind: 'word', term: '組織', reading: 'そしき', seq: '2001930' } }))).reason, 'target-mismatch');
    assert.equal(seq.box.writes, 0);
    assert.equal((await seq.lifted.reportHookAttempt(hookEvidence({ item: { kind: 'word', term: '組織', reading: 'そしき', seq: '1590240' } }))).write, true);
    return 'the corridor’s own binding: another named card, or another dictionary entry than the saved one (sameWordIdentity), is a target-mismatch; the saved entry grades';
  });
  await check('C5', 4, async () => {
    const box = corridorBox({ locks: null });
    const r = await box.lifted.reportHookAttempt(hookEvidence());
    assert.equal(r.reason, 'no-shared-admission');
    assert.ok(r.line && r.line.length > 20, 'a plain line');
    assert.equal(box.box.writes, 0);
    return 'without Web Locks the hook refuses with its plain line and writes nothing';
  });
  await check('C6', 4, async () => {
    const box = corridorBox();
    const run1 = reviewRun(box);
    assert.equal(await run1.grade(), true);
    assert.equal(run1.rv.ix, 1);
    assert.equal(box.box.record.revlog.length, 1);
    assert.ok(String(box.box.markAtWrite).includes('corridor'), 'the review reserved its mark before publication');
    const b2 = corridorBox();
    core.noteAnswered(b2.storage, IDENT, 'deck:n2', dueNow);
    const run2 = reviewRun(b2);
    assert.equal(await run2.grade(), false);
    assert.equal(run2.rv.queue.length, 0, 'the card left the sitting');
    assert.equal(b2.box.writes, 0);
    assert.deepEqual(b2.box.failures, []);
    const b3 = corridorBox();
    b3.storage.refuse = true;
    const run3 = reviewRun(b3);
    assert.equal(await run3.grade(), false);
    assert.ok(run3.rv.answerRefusal?.length > 20, 'a plain line');
    assert.equal(b3.box.writes, 0);
    const b4 = corridorBox({ locks: null });
    const run4 = reviewRun(b4);
    assert.equal(await run4.grade(), false);
    assert.ok(run4.rv.answerRefusal?.length > 20, 'a plain line');
    assert.equal(b4.box.writes, 0);
    const b5 = corridorBox();
    const run5 = reviewRun(b5);
    const release = b5.locks.hold();
    const first = run5.grade();
    first.catch(() => {}); // awaited below; on a red tree its rejection must not escape
    assert.equal(await run5.grade(), false, 'a second tap while waiting for the lock is refused at once');
    release();
    assert.equal(await first, true);
    return 'the review grade under the admission (actual admitStandardGrade): graded, its mark reserved first; answered elsewhere leaves the sitting; an unwritable mark or no Web Locks keeps the card with a plain line; a double tap is refused at once';
  });
  await check('C6-reading', 4, async () => {
    const id = '上手', skey = 'word:上手';
    for (const elsewhere of [null, 'じょうず', 'うわて']) {
      const record = { ...corridorRecord(), taken: [{ t: 'word', id, started: 1, entrySeq: '1580400' }],
        deepWords: { 上手: { seq: '1580400', r: 'うわて', m: ['upper part'] } }, srs: { [skey]: stored(CARD) } };
      const box = corridorBox({ record, dict: { 上手: { r: 'じょうず', m: ['skillful'] } } });
      const { rv, item } = reviewRun(box);
      item.id = id;
      if (elsewhere) assert.ok(core.noteAnswered(box.storage, core.wordIdentity(id, elsewhere), 'deck:n2', dueNow));
      const graded = elsewhere !== 'うわて';
      assert.equal(await box.lifted.admitStandardGrade({ rv, item, key: 'good', skey, rating: 3 }), graded);
      assert.equal(box.box.record.revlog.length, Number(graded));
      const words = core.answeredToday(box.storage, dueNow);
      assert.equal((words['上手|うわて'] || []).includes('corridor'), graded);
      assert.ok(!words['上手|じょうず']?.includes('corridor'));
      if (graded) assert.ok(JSON.parse(box.box.markAtWrite).words['上手|うわて'].includes('corridor'));
    }
    return 'a saved reading rests only for that reading and reserves it before publication';
  });
  await check('C7', 4, async () => {
    for (let i = 0; i < 4; i++) {
      const storage = new MemoryStorage();
      const locks = new Locks();
      const box = corridorBox({ locks, storage });
      const host = deckHost({ c1: stored(CARD) });
      const run = reviewRun(box);
      const corridorSide = i % 2 ? run.grade() : box.lifted.reportHookAttempt(hookEvidence());
      const [r, d] = await Promise.all([corridorSide, deckGrade(locks, storage, host)]);
      const landed = box.box.writes + host.applied;
      assert.equal(landed, 1, `run ${i}: one grade across the corridor and the deck (got ${landed}: ${JSON.stringify(r)} / ${d.result})`);
    }
    return 'a corridor grade (the hook, or the review) and a deck page committing at once on one word: one grade (actual corridor code and actual deck engine)';
  });
  await check('C8', 4, async () => {
    const day = core.dayOf;
    const eve = new Date(core.endOfDay(dueNow) - 30e3); // half a minute before the study day turns, 04:00
    const after = new Date(eve.getTime() + 60e3);
    for (const side of ['review', 'hook']) {
      let t = eve;
      const box = corridorBox({ clock: () => t });
      const release = box.locks.hold();
      const pending = side === 'review' ? reviewRun(box).grade() : box.lifted.reportHookAttempt(hookEvidence());
      pending.catch(() => {}); // awaited below; on a red tree its rejection must not escape
      t = after; // the study day turns while the commit waits for the lock
      release();
      const r = await pending;
      assert.ok(side === 'review' ? r === true : r.write === true, `${side}: graded`);
      assert.equal(JSON.parse(box.storage.getItem(KEY)).day, day(after), `${side}: the answered mark is the new day's`);
      const days = Object.keys(box.box.record.stats || {});
      assert.ok(days.includes(day(after)) && !days.includes(day(eve)), `${side}: the grade counts on the new day (stats ${days.join(', ')})`);
    }
    return 'the day turns while the review grade or the hook waits for the lock: the day is sampled inside the admission on the actual corridor path (the mark and the day’s count are the new day’s)';
  });
  await check('C9', 4, async () => {
    // W3 slice5-independent (owner-wait): the record is replaced by another owner while the attempt waits for the lock
    for (const side of ['review', 'hook']) {
      for (const replaced of [false, true]) {
        const box = corridorBox();
        const release = box.locks.hold();
        const pending = side === 'review' ? reviewRun(box).grade() : box.lifted.reportHookAttempt(hookEvidence());
        pending.catch(() => {}); // awaited below; on a red tree its rejection must not escape
        if (replaced) {
          box.box.record = corridorRecord(); // owner B's record, adopted while the attempt waits
          box.sandbox.recordEpoch = 2;
        }
        release();
        const r = await pending;
        const graded = side === 'review' ? r === true : r.write === true;
        if (!replaced) {
          assert.equal(graded, true, `${side}: the same owner grades`);
          assert.equal(box.box.writes, 1);
          continue;
        }
        assert.equal(graded, false, `${side}: a stale owner's queued attempt is refused (got ${JSON.stringify(r)})`);
        assert.equal(box.box.writes, 0, `${side}: nothing is published into the adopted record`);
        assert.equal((box.box.record.revlog || []).length, 0);
        assert.ok(!String(box.storage.getItem(KEY)).includes(side === 'review' ? 'corridor' : 'quest:q1'), `${side}: no answered mark is left`);
        if (side === 'hook') assert.equal(r.reason, 'publish-failed');
        else assert.ok(reviewLine(box)?.length > 20, 'the review keeps the card with a plain line');
      }
    }
    return 'the record replaced by another owner while the review grade or the hook waits for the lock: nothing is published into the adopted record and no mark is left; the same owner grades (W3 owner-wait)';
  });
  await check('C10', 4, async () => {
    const box = corridorBox();
    box.sandbox.recordEpoch = 2;
    const stale = await box.lifted.reportHookAttempt(hookEvidence(), { epoch: 1 });
    assert.deepEqual([stale.write, box.box.writes], [false, 0]);
    const live = await box.lifted.reportHookAttempt(hookEvidence(), { epoch: 2 });
    assert.equal(live.write, true);
    return 'HOOKS r8: the caller\u2019s preparation epoch pins the hook: epoch 1 after the record moved to 2 is refused, no write; epoch 2 grades';
  });
  await check('C11', 4, async () => {
    const box = corridorBox();
    const help = [{ what: 'dictionary', about: { kind: 'kanji', literal: '雨' }, reveals: ['meaning'], at: 1, relevance: 'unrelated' }];
    const annotated = { ...hookEvidence(), help, helpRelevance: { policy: 'w3-help-relevance-r8-v1:x', attemptId: 'a', sessionId: 's', targetIdentity: 'x', tests: 'reading', origins: [null] } };
    const raw = { ...hookEvidence(), help: help.map(({ relevance, ...r }) => { void relevance; return r; }) };
    for (const admission of [undefined, { epoch: 1, attemptId: 'a', sessionId: 's', origins: [null], raw }]) {
      const r = await box.lifted.reportHookAttempt(annotated, admission);
      assert.deepEqual([r.write, r.reason, box.box.writes], [false, 'review-unverified', 0]);
      assert.equal(r.line, core.refusalWords('not-recorded', 'en'));
    }
    assert.equal((await box.lifted.reportHookAttempt(hookEvidence())).write, true, 'an unannotated candidate keeps the r7 path');
    return 'HOOKS r8: an annotated candidate without the admitted rule and a verified admission is refused (not-recorded line, no write); an unannotated one grades as in r7';
  });
  await check('C12', 4, async () => {
    const normal = corridorBox();
    assert.equal((await normal.lifted.reportHookAttempt(hookEvidence())).write, true, 'shared study off: the normal hook still grades');
    assert.equal(normal.box.writes, 1);
    const box = corridorBox();
    box.sandbox.sharedStudyActive = () => true;
    const r = await box.lifted.reportHookAttempt(hookEvidence());
    assert.deepEqual([r.write, r.reason], [false, 'unmapped-shared-contract']);
    assert.equal(r.line, 'This contract is not mapped to shared study.');
    assert.ok(r.line.length > 20, 'a plain line');
    assert.equal(box.box.writes, 0, 'no write');
    assert.equal(box.box.producerRan, 0, 'the record app never runs');
    assert.equal(box.storage.getItem(KEY), null, 'no answer mark');
    return 'shared study on: reportHookAttempt refuses unmapped-shared-contract with its line before the record app, writing nothing and leaving no mark (even though the lower shared write guard also refuses); shared study off: the normal hook grades';
  });
  await r8.r8Cases({ check, layer, program: corridorProgram, core, fsrsApi, pin, mods, sources: R8_SOURCES });
  return cases;
}

/* ------------------------------------------------------------------ negative controls */
const CORE_MUTANTS = {
  'grade-passive': [
    ["if (!plainObject(evidence) || evidence.kind !== 'attempt') return refused('evidence-only');", "if (!plainObject(evidence)) return refused('evidence-only');"],
    ["if (!validAttempt(evidence)) return refused('invalid-task');", "if (evidence.kind === 'attempt' && !validAttempt(evidence)) return refused('invalid-task');"],
    ["  } else return refused('no-answer');", '  } else rating = 3;'],
  ],
  'trust-target': [
    ["if (named != null && named !== key) return { refuse: 'target-mismatch' };", 'if (named != null && named !== key) return { key: named, eligible: true };'],
    ["if (item.kind === 'word' && (wordIdentity(item.term, card.reading) !== itemIdentity(item) || card.sameEntry === false)) {", 'if (false) {'],
  ],
  'open-surface': [["const HOOK_SURFACE = /^(world|quest|room|ride|course):(?!.*\\.\\.)[\\p{L}\\p{N}][\\p{L}\\p{N}._-]{0,63}$/u;", 'const HOOK_SURFACE = /^.+$/u;']],
  'ignore-help': [['const help = (evidence.help || []).filter(', 'const help = [].filter(']],
  'late-help-counts': [['.filter((h) => evidence.answeredAt == null || h.at == null || h.at <= evidence.answeredAt);', '.filter(() => true);']],
  'facet-optional': [['!validItem(evidence.item) || !FACETS.includes(evidence.tests) ||', '!validItem(evidence.item) ||']],
  'loose-time': [['  if (evidence.answeredAt != null && !Number.isFinite(evidence.answeredAt)) return false;\n', '']],
  'trust-tap': [
    ["  if (answer.claim) return refused('claim-without-check');\n  if (answer.selfCheck) {", '  if (answer.claim) rating = 3;\n  else if (answer.selfCheck) {'],
    ["    if (!evidence.revealed) return refused('claim-without-check');\n    rating = answer.rating;", '    rating = answer.rating;'],
  ],
  'reveal-is-recall': [["  } else return refused('no-answer');", "  } else if (evidence.revealed) rating = 3;\n  else return refused('no-answer');"]],
  'no-day-cap': [
    ["  if (gradedToday(record, now)) return refused('answered-today');\n", ''],
    ["  if (evidence.item.kind === 'word' && (answered[itemIdentity(evidence.item)] || []).length) return refused('answered-today');\n", ''],
  ],
  'stale-commit': [
    ['  return locks.request(ANSWER_LOCK, async () => {\n    const now = clock();', '  const early = answeredToday(storage, clock());\n  return locks.request(ANSWER_LOCK, async () => {\n    const now = clock();'],
    ['commit({ now, answered: answeredToday(storage, now), reserve })', 'commit({ now, answered: early, reserve })'],
  ],
  'no-shared-boundary': [['  return locks.request(ANSWER_LOCK, async () => {', '  return (async (run) => run())(async () => {']],
  'unlocked-fallback': [["  if (!locks || typeof locks.request !== 'function') return { admitted: false, reason: 'no-shared-admission' };", "  if (!locks || typeof locks.request !== 'function') locks = { request: (name, run) => run() };"]],
  'release-any': [["if (result.outcome === 'not-published' && reservation?.inserted)", "if (result.outcome === 'not-published' && reservation)"]],
  'uncertain-releases': [["if (result.outcome === 'not-published' && reservation?.inserted)", "if ((result.outcome === 'not-published' || result.outcome === 'uncertain') && reservation?.inserted)"]],
  'loose-id': [["const HOOK_SURFACE = /^(world|quest|room|ride|course):(?!.*\\.\\.)[\\p{L}\\p{N}][\\p{L}\\p{N}._-]{0,63}$/u;", 'const HOOK_SURFACE = /^(world|quest|room|ride|course):[^\\s:]+$/u;']],
  'stale-clock': [['  return locks.request(ANSWER_LOCK, async () => {\n    const now = clock();', '  const now = clock();\n  return locks.request(ANSWER_LOCK, async () => {']],
  'silent-refusal': [['  const words = REFUSAL_WORDS[REFUSAL_ALIASES[reason] ?? reason];\n  return words ?', '  const words = null;\n  return words ?']],
  'swap-safe-lines': [
    ["    ja: 'この答えは安全に保存できなかったため、札の予定は変わっていません。このまま練習を続けられます。',", "    ja: 'この答えは保存できなかったため、札の予定は変わっていません。このまま練習を続けられます。',"],
    ["    ja: 'この答えは保存できなかったため、札の予定は変わっていません。このまま練習を続けられます。',\n  },\n  'publish-uncertain'", "    ja: 'この答えは安全に保存できなかったため、札の予定は変わっていません。このまま練習を続けられます。',\n  },\n  'publish-uncertain'"],
  ],
  'drop-anzen': [['この答えは安全に保存できなかったため', 'この答えは保存できなかったため']],
  'r8-line-drift': [["    ja: 'この札はまだ復習の時期ではないので、この答えは練習です。予定は変わっていません。',", "    ja: 'この札はまだ復習の時期ではないので、この答えは練習です。予定は変わりません。',"]],
  'r7-help-cap': [["  else if (help.some((h) => !(bound && h.relevance === 'unrelated'))) rating = Math.min(rating, 2);", '  else if (help.length) rating = Math.min(rating, 2);']],
  'policy-unpinned': [['  if (!filled(policy) || !plainObject(b) || b.policy !== policy || !filled(b.attemptId) || !filled(b.sessionId)) return false;', '  if (!plainObject(b) || !filled(b.attemptId) || !filled(b.sessionId)) return false;']],
  'shown-answer-honours-label': [['  (help.about == null || itemIdentity(help.about) === itemIdentity(evidence.item)) && help.reveals.includes(evidence.tests);', "  help.relevance !== 'unrelated' && (help.about == null || itemIdentity(help.about) === itemIdentity(evidence.item)) && help.reveals.includes(evidence.tests);"]],
  'banning-uncertain-line': [
    ["    en: 'We couldn’t confirm this answer was saved. You can keep practising.',", "    en: 'We couldn’t confirm this answer was saved. This card won’t be graded again today; you can keep practising.',"],
    ["    ja: 'この答えが保存されたか確かめられませんでした。このまま練習を続けられます。',", "    ja: 'この答えが保存されたか確かめられませんでした。この札は今日はもう採点されませんが、練習は続けられます。',"],
  ],
};
/** rules that live in surface glue: proved here on the test glue, and on the product glue by its own layer */
const GLUE_MUTANTS = {
  'mark-after-publish': { markAfterPublish: true },
  'false-ack-releases': { falseAckReleases: true },
  'abandon-penalty': { abandonPenalty: true },
};
const ENGINE_MUTANTS = {
  'deck-no-recheck': { deck: [['        if (rests && srsCore.buriedHere(answered, word.term, word.reading, where)) {', '        if (false) {']] },
  'deck-no-reservation': { deck: [['        if (!reserve(srsCore.wordIdentity(word.term, word.reading))) {', '        if (false) {']] },
  'deck-kanji-locked': { deck: [["  if (card?.type === 'kanji' || !word) {", '  if (!word) {']] },
  'context-no-recheck': { context: [["      if (!inSteps && srsCore.buriedHere(answered, card.target, card.reading, 'context')) {", '      if (false) {']] },
  'context-no-reservation': { context: [['      if (!reserve(srsCore.wordIdentity(card.target, card.reading))) {', '      if (false) {']] },
};
const CORRIDOR_MUTANTS = {
  'corridor-no-reservation': [["        if (!reserve(item.kind === 'word' ? srsCore.itemIdentity(item) : null)) {", '        if (false) {']],
  'corridor-false-ack': [["    if (!recordWritable(epoch) || outcome.replayUiEffects !== true) return { outcome: 'published', acknowledged: false };", "    if (!recordWritable(epoch) || outcome.replayUiEffects !== true) return { outcome: 'not-published', acknowledged: false };"]],
  'corridor-durable-unknown': [["outcome.targetCommitDurable === true ? 'published' : 'uncertain'", "'uncertain'"]],
  'corridor-declined-alerts': [["    if (error?.code === 'producer-declined') return { outcome: 'not-published', acknowledged: false, reason: error.reason };\n", '']],
  'review-no-recheck': [["    if (answered && item.t === 'word' && (!prevRec || prevRec.state === srsCore.REVIEW) && srsWordRests(item, answered, latest)) decline('answered-elsewhere');\n", '']],
  'review-unlocked': [["      locks: globalThis.navigator?.locks || null,\n      clock: () => new Date(),\n      storage: globalThis.localStorage,\n      where: 'corridor',", "      locks: { request: (name, run) => run() },\n      clock: () => new Date(),\n      storage: globalThis.localStorage,\n      where: 'corridor',"]],
  'review-stale-clock': [["      clock: () => new Date(),\n      storage: globalThis.localStorage,\n      where: 'corridor',", "      clock: ((sampled) => () => sampled)(new Date()),\n      storage: globalThis.localStorage,\n      where: 'corridor',"]],
  'hook-owner-unpinned': [["      if (!recordWritable(epoch)) return { outcome: 'not-published' };\n", '']],
  'review-owner-unpinned': [["        if (!recordWritable(epoch)) { refusal = 'publish-failed'; return { outcome: 'not-published', graded: false }; }\n", '']],
  'hook-ignores-binding-epoch': [['  const epoch = Number.isSafeInteger(binding?.epoch) ? binding.epoch : recordEpoch;', '  const epoch = recordEpoch;']],
  'hook-skips-admission': [["    if (!admitted) return refusedWith('review-unverified');\n", '']],
  'hook-shared-study-guard': [["  if (sharedStudyActive()) return {write:false,reason:'unmapped-shared-contract',line:'This contract is not mapped to shared study.'};\n", '']],
  'hook-stale-clock': [["    clock: () => new Date(),\n    storage: globalThis.localStorage,\n    where: evidence?.surface,", "    clock: ((sampled) => () => sampled)(new Date()),\n    storage: globalThis.localStorage,\n    where: evidence?.surface,"]],
  ...r8.R8_CORRIDOR_MUTANTS,
};
const EXPECT = {
  'deck-no-recheck': ['E2'], 'deck-no-reservation': ['E1'], 'deck-kanji-locked': ['E3'], 'context-no-recheck': ['E6'], 'context-no-reservation': ['E6'],
  'corridor-no-reservation': ['C2'], 'corridor-false-ack': ['C1', 'C3'], 'corridor-durable-unknown': ['C1', 'C3'], 'corridor-declined-alerts': ['C1'],
  'review-no-recheck': ['C6'], 'review-unlocked': ['C6'], 'review-stale-clock': ['C8'], 'hook-stale-clock': ['C8'],
  'hook-owner-unpinned': ['C9'], 'review-owner-unpinned': ['C9'], 'hook-ignores-binding-epoch': ['C10'], 'hook-skips-admission': ['C11'],
  'hook-shared-study-guard': ['C12'],
  'r8-line-drift': ['P22'], 'r7-help-cap': ['P23'], 'policy-unpinned': ['P23'], 'shown-answer-honours-label': ['P23'],
  'grade-passive': ['P1'], 'trust-target': ['P14'], 'open-surface': ['P13'], 'ignore-help': ['P3', 'P4'], 'late-help-counts': ['P4'],
  'facet-optional': ['P13'], 'loose-time': ['P13'], 'trust-tap': ['P6'], 'reveal-is-recall': ['P6'], 'no-day-cap': ['P7', 'P8'],
  'stale-commit': ['P15'], 'no-shared-boundary': ['P15'], 'unlocked-fallback': ['P16', 'P20'], 'release-any': ['P17'],
  'uncertain-releases': ['P18'], 'loose-id': ['P13'], 'stale-clock': ['P19'], 'silent-refusal': ['P20'],
  'banning-uncertain-line': ['P21'], 'swap-safe-lines': ['P22'], 'drop-anzen': ['P22'], 'mark-after-publish': ['P16'], 'false-ack-releases': ['P18'], 'abandon-penalty': ['P10'],
  ...r8.R8_EXPECT,
};

function mutate(source, edits, name) {
  let out = source;
  for (const [find, replace] of edits) {
    const at = out.indexOf(find);
    if (at < 0 || out.indexOf(find, at + 1) >= 0) throw new Error(`control ${name}: its edit does not match exactly once (${find.slice(0, 60)}…)`);
    out = out.replace(find, replace);
  }
  return out;
}

const core = await importSource(daysSource(CORE_SOURCE));
const engines = await loadEngines(CORE_SOURCE);
/* a tree without the hook definitions (df617045) reports every corridor case red instead of stopping */
const liftOrError = (source) => { try { return layer.liftCorridor(source); } catch (error) { return error; } };
const corridorProgram = liftOrError(CORRIDOR_SOURCE);
const everything = async (c, e, program, glue) => [...await suite(c, glue), ...await glueSuite(c, e, program)];
const baseline = await everything(core, engines, corridorProgram);
const report = {
  format: 'kairo-srs-hooks-verification',
  spec: { path: 'one-hand/SRS/HOOKS-SPEC.md', sha256: '4fae8c1b14f844e6d6491fe4c3e7b520280f568f12ad1260ed4a02c902198a20', verdict: 'W2 PASS (design model), 2026-10-21T02:01' },
  sources: { 'vendor/shared-study-engine/client/vendor/srs-core.mjs': sha(CORE_SOURCE), 'modules/srs-days.mjs': sha(DAYS_SOURCE), 'modules/study-day.mjs': sha(STUDY_DAY_SOURCE), 'corridor.js': sha(CORRIDOR_SOURCE), 'decks/player/engine.js': sha(ENGINE_SOURCES.deck),
    'decks/context-dense/engine.js': sha(ENGINE_SOURCES.context), 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs': sha(readFileSync(join(CORRIDOR, 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs'))),
    'data/fsrs-pin.json': sha(readFileSync(join(CORRIDOR, 'data/fsrs-pin.json'))), 'kanji-course.js': sha(R8_SOURCES.course),
    'help-relevance.mjs': sha(R8_SOURCES.relevance), 'review-caller.mjs': sha(R8_SOURCES.caller), 'data/help-relevance-catalog.json': sha(R8_SOURCES.catalog) },
  scope: 'product code in three layers: srs-core (P), the deck engines (E), corridor.js lifted into a vm (C); test doubles for ledgers, the record app, storage and the Web Lock; the refusal UI and the phone-walk origin need a browser (§7 items 9, 11)',
  node: process.version,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  cases: baseline,
  controls: [],
};
for (const c of baseline) console.log(`${c.pass ? 'PASS' : 'FAIL'} ${c.id} (rule ${c.rule}${c.layer ? `, ${c.layer}` : ''}) ${c.pass ? c.detail : c.error}`);
let ok = baseline.every((c) => c.pass);
if (!args.includes('--no-controls')) {
  for (const [name, edits] of Object.entries(CORE_MUTANTS)) {
    const source = mutate(CORE_SOURCE, edits, name);
    const failed = (await everything(await importSource(daysSource(source)), await loadEngines(source), corridorProgram)).filter((c) => !c.pass).map((c) => c.id);
    const caught = EXPECT[name].every((id) => failed.includes(id));
    report.controls.push({ name, layer: 'srs-core', failed, expected: EXPECT[name], caught });
    console.log(`${caught ? 'CAUGHT' : 'MISSED'} control ${name}: red ${failed.join(', ') || 'none'} (expects ${EXPECT[name].join(', ')})`);
    ok &&= caught;
  }
  for (const [name, glue] of Object.entries(GLUE_MUTANTS)) {
    const failed = (await suite(core, glue)).filter((c) => !c.pass).map((c) => c.id);
    const caught = EXPECT[name].every((id) => failed.includes(id));
    report.controls.push({ name, layer: 'glue', failed, expected: EXPECT[name], caught });
    console.log(`${caught ? 'CAUGHT' : 'MISSED'} control ${name} (GLUE): red ${failed.join(', ') || 'none'} (expects ${EXPECT[name].join(', ')})`);
    ok &&= caught;
  }
  for (const [name, edits] of Object.entries(ENGINE_MUTANTS)) {
    const failed = (await glueSuite(core, await loadEngines(CORE_SOURCE, edits), corridorProgram)).filter((c) => !c.pass).map((c) => c.id);
    const caught = EXPECT[name].every((id) => failed.includes(id));
    report.controls.push({ name, layer: 'engine', failed, expected: EXPECT[name], caught });
    console.log(`${caught ? 'CAUGHT' : 'MISSED'} control ${name} (engine): red ${failed.join(', ') || 'none'} (expects ${EXPECT[name].join(', ')})`);
    ok &&= caught;
  }
  for (const [name, edits] of Object.entries(CORRIDOR_MUTANTS)) {
    const program = layer.liftCorridor(mutate(CORRIDOR_SOURCE, edits, name));
    const failed = (await glueSuite(core, engines, program)).filter((c) => !c.pass).map((c) => c.id);
    const caught = EXPECT[name].every((id) => failed.includes(id));
    report.controls.push({ name, layer: 'corridor', failed, expected: EXPECT[name], caught });
    console.log(`${caught ? 'CAUGHT' : 'MISSED'} control ${name} (corridor): red ${failed.join(', ') || 'none'} (expects ${EXPECT[name].join(', ')})`);
    ok &&= caught;
  }
  for (const [name, edits] of Object.entries(r8.CALLER_MUTANTS)) {
    const caller = await importSource(mutate(R8_SOURCES.caller, edits, name));
    const failed = (await glueSuite(core, engines, corridorProgram, { ...R8_MODS, caller })).filter((c) => !c.pass).map((c) => c.id);
    const caught = EXPECT[name].every((id) => failed.includes(id));
    report.controls.push({ name, layer: 'caller', failed, expected: EXPECT[name], caught });
    console.log(`${caught ? 'CAUGHT' : 'MISSED'} control ${name} (caller): red ${failed.join(', ') || 'none'} (expects ${EXPECT[name].join(', ')})`);
    ok &&= caught;
  }
}
report.status = ok ? 'passed' : 'failed';
report.passed = baseline.filter((c) => c.pass).length;
report.total = baseline.length;
if (outPath) writeFileSync(outPath, `${JSON.stringify(report, null, 1)}\n`);
console.log(`${report.passed}/${report.total} cases · ${report.controls.filter((c) => c.caught).length}/${report.controls.length} controls caught · ${report.status}`);
process.exitCode = ok ? 0 : 1;
