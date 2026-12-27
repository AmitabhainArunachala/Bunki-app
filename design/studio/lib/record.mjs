/* global Buffer */
// What was really done for a card, written by the tool as it happens. Each line holds the hash of the one before it, so
// a line changed, added or taken out by hand shows. It stops skipping and carelessness, not somebody set on forging it.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { WORK, cardDir } from './store.mjs';

/** Made before the locks. They keep their old state words and need no record, until one of them says "ready". Never add to this list. */
export const BEFORE_LOCKS = ['まで', 'ゆっくり', '五つ', '夕立', '水面', '矛盾', '迷う'];
export const beforeLocks = (card) => BEFORE_LOCKS.includes(card.id);

export const sha = (data) => createHash('sha256').update(data).digest('hex');
const pending = (word) => join(WORK, '.pending', `${encodeURIComponent(word)}.jsonl`);
const own = (word) => join(cardDir(word), 'record.jsonl');
const fileFor = (word) => (existsSync(join(cardDir(word), 'card.json')) ? own(word) : pending(word));

/** The lines, the first one that doesn't fit the chain (0 if they all do), and the hash the next line must hold. */
export function readRecord(word) {
  const file = fileFor(word);
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
  let last = sha(word); // the chain starts from the word, so another card's record doesn't fit
  let broken = 0;
  const rows = lines.map((line, i) => {
    let row = {};
    try {
      row = JSON.parse(line) ?? {};
    } catch {
      // not JSON: the check below calls it broken
    }
    const { hash, ...body } = row;
    if (body.prev !== last || hash !== sha(JSON.stringify(body))) broken ||= i + 1;
    last = hash;
    return row;
  });
  return { rows, broken, last };
}

/** Only "context" opens a record. A command on a word nobody has opened leaves nothing behind, and says so with false. */
export function note(word, step, facts = {}) {
  const { rows, last } = readRecord(word);
  if (!rows.length && step !== 'context') return false;
  const body = { at: new Date().toISOString(), step, ...facts, prev: last };
  const file = fileFor(word);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify({ ...body, hash: sha(JSON.stringify(body)) })}\n`);
  return true;
}

/** What was looked at before the folder existed goes with the card. */
export function carryOver(word) {
  if (existsSync(pending(word))) renameSync(pending(word), own(word));
}

const NOT_THE_CARD = new Set(['build', 'raw', 'stills', 'record.jsonl', 'learned.jsonl', 'verdicts.jsonl']);

/** One hash for everything a judge sees: the page, its pictures, and card.json without its state and its cost. */
export function hashOf(card) {
  const files = readdirSync(card.dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('.'))
    .map((f) => join(f.parentPath, f.name))
    .map((path) => ({ path, name: relative(card.dir, path).replaceAll('\\', '/').normalize('NFC') }))
    .filter(({ name }) => !NOT_THE_CARD.has(name.split('/')[0]))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  const parts = files.map(({ path, name }) => {
    if (name !== 'card.json') return `${name} ${sha(readFileSync(path))}`;
    const content = JSON.parse(readFileSync(path, 'utf8'));
    for (const field of ['state', 'cost', 'verdicts']) delete content[field];
    return `${name} ${sha(JSON.stringify(content))}`;
  });
  return sha(Buffer.from(parts.join('\n')));
}

/** Changes fields of card.json and leaves the rest of the file, its indent included, as it was. */
export function writeCard(card, changes) {
  const path = join(card.dir, 'card.json');
  const text = readFileSync(path, 'utf8');
  const indent = /^\{\n([ \t]+)/u.exec(text)?.[1] ?? 2;
  writeFileSync(path, `${JSON.stringify({ ...JSON.parse(text), ...changes }, null, indent)}${text.endsWith('\n') ? '\n' : ''}`);
}

/** The way through, in order. "now": the card must not have changed since. "passes": the last run must have passed. */
const STEPS = [
  { step: 'context', run: (w) => `context ${w}` },
  { step: 'see', run: (w) => `see <what it should show> --for ${w}` },
  { step: 'hands', run: (w) => `hands ${w}, or hands --for ${w} --no-hand "why the printed letter is stronger"` },
  { step: 'opening', run: (w) => `opening ${w} <three pictures or more> --chosen <number>` },
  { step: 'plan', passes: true, run: (w) => `plan ${w}` },
  { step: 'build', now: true, run: (w) => `build ${w}` },
  { step: 'check', now: true, passes: true, run: (w) => `check ${w}` },
  { step: 'shot', now: true, run: (w) => `shot ${w}` },
  { step: 'press', now: true, passes: true, run: (w) => `press ${w}` },
  { step: 'judge', run: (w) => `judge ${w} --pack` },
];

/** From this hour a check looks at the colours too, and a card checked since then needs that look. */
const COLOUR_SINCE = '2026-12-24T23';

/** Every step before this one that is missing, failed or out of date, each with what to run. An empty list opens the gate. */
export function missing(card, before = 'ready') {
  const { rows, broken } = readRecord(card.id);
  const now = hashOf(card);
  const out = [];
  if (broken) out.push(`the record: line ${broken} was changed, added or taken out by hand. Put record.jsonl back as git has it, or do the steps again from an empty one.`);
  const end = STEPS.findIndex((s) => s.step === before);
  for (const { step, now: mustBeNow, passes, run } of end < 0 ? STEPS : STEPS.slice(0, end)) {
    const done = rows.filter((r) => r.step === step);
    const say = (why) => out.push(`${step}: ${why}. studio ${run(card.id)}`);
    if (!done.length) say('not done');
    else if (step === 'judge') out.push(...judged(done, now));
    else if (mustBeNow && done.at(-1).state !== now) say('the card has changed since');
    else if (passes && !done.at(-1).ok) say('it didn’t pass');
    else if (step === 'check' && done.at(-1).at >= COLOUR_SINCE && done.at(-1).colour !== 'sRGB') say('nobody looked whether the museums’ colours were kept');
  }
  return out;
}

/** A no on this version stands. Asking judges until one says yes isn't judging. */
function judged(done, now) {
  const out = [];
  for (const [field, about, no] of [['holds', 'the design', 'it doesn’t hold beside the approved page'], ['facts_ok', 'the facts', 'a fact is wrong']]) {
    const answers = done.filter((r) => field in r.answer);
    const current = answers.filter((r) => r.state === now);
    if (!answers.length) out.push(`judge: nobody has judged ${about}.`);
    else if (!current.length) out.push(`judge: the card has changed since ${about} was judged. Pack it again for a fresh judge.`);
    else if (current.some((r) => r.answer[field] !== true)) out.push(`judge: ${no}, says ${current.find((r) => r.answer[field] !== true).by}. Mend the card and judge it again, or hold it back.`);
  }
  return out;
}

const STATES = ['planned', 'made', 'ready', 'approved'];

/** For lint: no card may say more about itself than its record does. Approved is the owner's word, kept in picks.jsonl. */
export function lintRecords(cards, picks) {
  const bad = [];
  for (const card of cards) {
    const state = String(card.state ?? '');
    const say = (message) => bad.push(`cards/${card.id}: ${message}`);
    if (!beforeLocks(card)) {
      if (!STATES.includes(state) && !/^held back(?:: .+)?$/u.test(state)) say(`"state" is one of ${STATES.join(', ')}, or "held back: why". It says "${state}".`);
      const { rows, broken } = readRecord(card.id);
      if (!rows.length) say('it has no record.jsonl. Start a card with: studio context, then studio new.');
      else if (broken && !/\bready\b/u.test(state)) say(`line ${broken} of record.jsonl was changed, added or taken out by hand.`);
    }
    if (/approved/iu.test(state)) {
      const said = picks.some((p) => p.approves === card.id && ['a', 'b'].includes(p.kept)) || (beforeLocks(card) && card.owner);
      if (!said) say('it says approved, and only the owner approves. picks.jsonl has no choice of the owner’s with "approves" set to this word.');
    }
    if (/\bready\b/iu.test(state)) {
      for (const m of missing(card)) say(`it says ready, but ${m}`);
      const verdict = readRecord(card.id).rows.findLast((r) => ['ready', 'hold'].includes(r.step));
      if (verdict?.step !== 'ready' || verdict.state !== hashOf(card)) say('it says ready, but "studio ready" didn’t say so of this version.');
    }
  }
  return bad;
}
