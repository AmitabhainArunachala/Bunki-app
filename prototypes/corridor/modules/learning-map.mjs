/** What the learning loop is told about Bunki: this learner's record as evidence, and Bunki's dictionary as a map of
 * what rests on what. Pure: no screen, no storage, no learner of its own. It writes nothing and changes no row.
 *
 * A thing to be learned is `kind:item@ability`. The ability is the one the exercise really asked for:
 *   word:電話@card       the review card: reading and meaning together
 *   word:電話@reading    how it is read              word:電話@meaning   what it means
 *   kanji:電@meaning     the kanji's core meaning    kanji:電=デン@reading   this one reading of it, not "its reading"
 *   …@using              used in the learner's own sentence (Speak)
 *   …@test, …@spelling   asked in a practice test: in a sentence, or which kanji it is written with
 *   pair:歩|足@telling    kept apart from the one it was mixed up with
 *
 * Every relation comes from the dictionary, never from a person's or a model's opinion of what is hard. How much a word
 * really fails without a part (NEED) is a guess to start from: the loop corrects it from the learner's own answers. */
import { kanjiSoundsIn } from './kanji-context.mjs';
import { sortedInParts } from './learning-loop.mjs';
import { sameSense } from './word-guide.mjs';

export const NEED = Object.freeze({ half: 0.9, sound: 0.7, sense: 0.4, piece: 0.25, both: 0.6, little: 0.25, none: 0.1 });

const ONE_KANJI = /\p{Unified_Ideograph}/u;
const itemKey = /^(word|kanji|idiom|grammar|particle):([^\n\r\u2028\u2029]+)$/u;
const kanjiOf = (word) => [...new Set([...word].filter((c) => ONE_KANJI.test(c)))];
export const itemOf = (node) => node.slice(node.indexOf(':') + 1, node.lastIndexOf('@'));
export const kindOf = (node) => node.slice(0, node.indexOf(':'));
export const abilityOf = (node) => node.slice(node.lastIndexOf('@') + 1);

/* ---------------------------------------------------------------- the loop's own rows
 * The loop's questions are kept as ordinary lesson rows, [t, 'lesson', key, 1|3, name], which every build can read. The
 * name says what was asked, how it had just been taught, and where: loop|<ability>|<method or ->|<place>. */
export function loopRow(at, node, ok, { method = '', place = 'plain' } = {}) {
  const [item, reading] = itemOf(node).split('=');
  const ability = abilityOf(node) + (reading ? `=${reading}` : '');
  return [at, 'lesson', `${kindOf(node)}:${item}`, ok ? 3 : 1, `loop|${ability}|${method || '-'}|${place}`];
}
function readLoopRow(row) {
  const [mark, asked, method, ...place] = String(row[4]).split('|');
  if (mark !== 'loop' || !/^(?:card|meaning|reading(?:=[^=|\n\r\u2028\u2029]+)?)$/u.test(asked) ||
      !['-', 'show', 'try', 'words'].includes(method) || !place[0]) return null;
  const [ability, reading] = asked.split('=');
  return { node: `${row[2]}${reading ? `=${reading}` : ''}@${ability}`, method: method === '-' ? '' : method, place: place.join('|') || 'plain' };
}

/* ---------------------------------------------------------------- the record as evidence */
const SENSEI = Object.freeze({ misread: 'reading', 'form-miss': 'using', 'sense-miss': 'meaning', 'particle-drop': 'using', 'prod-gap': 'using', collocation: 'using' });
const CHOICE = 0.25; // one answer in four is right by luck
// Used in a sentence of one's own, or asked in a test (in a sentence, or for its spelling): Bunki has no exercise of its own
// for these, so a miss leads to the word itself and to what lies under it.
const RESTS = new Set(['using', 'test', 'spelling']);
// A test whose key no person has checked yet is a reason to ask, and nothing more: a miss there opens a difficulty, and no
// answer there proves a recovery or judges a way of teaching.
const LEAD = Object.freeze({ observedOnly: true, slip: 0.2, guess: CHOICE });

/** Visits every row, and stops after every `most` of them so that a page can do something else in between. */
function* visitInParts(rows, most, visit) {
  for (let i = 0; i < rows.length; i += 1) {
    if (i > 0 && i % most === 0) yield;
    visit(rows[i], i);
  }
}

/** Today and the loop read the same review indices and per-word drill stacks. */
export const lessonWithdrawals = (revlog, obslog) => withdrawalsInParts(revlog, obslog).next().value;
function* withdrawalsInParts(revlog, obslog, most = Infinity) {
  const undone = new Set();
  yield* visitInParts(revlog, most, (r) => { if (Array.isArray(r) && r[2] === 0) undone.add(r[3]); });
  const struck = new Set();
  const standing = new Map();
  yield* visitInParts(obslog, most, (row, i) => {
    if (!Array.isArray(row)) return;
    if (row[1] !== 'dojo') return;
    const stack = standing.get(row[2]) || [];
    if (row[3] === 0) stack.length && struck.add(stack.pop());
    else stack.push(i);
    standing.set(row[2], stack);
  });
  return { undone, struck };
}

// A furigana tap is not an attempt. Keep its time only to qualify later answers that require the reading.
const readingReveals = (rows, times) => revealsInParts(rows, times).next().value;
function* revealsInParts(rows, times = new Map(), most = Infinity) {
  const mixed = new Set(); // the keys whose times did not come in order
  yield* visitInParts(Array.isArray(rows) ? rows : [], most, (row) => {
    if (row?.[1] !== 'tap' || row[3] !== 1 || !Number.isFinite(row[0])) return;
    const key = row[2];
    if (!times.has(key)) times.set(key, []);
    const list = times.get(key);
    if (list.at(-1) > row[0]) mixed.add(key);
    list.push(row[0]);
  });
  let part = 0;
  for (const key of mixed) {
    const list = times.get(key);
    if (part + list.length > most) { yield; part = 0; }
    part += list.length;
    times.set(key, yield* sortedInParts(list, (a, b) => a - b, most));
  }
  return times;
}
/** The last of these times, which are in order, that is not after `at`. */
function lastUntil(times, at) {
  let from = 0;
  for (let to = times.length; from < to;) {
    const mid = (from + to) >> 1;
    if (times[mid] <= at) from = mid + 1;
    else to = mid;
  }
  return times[from - 1];
}

/** One learner's record as events. The ids are the rows' own places in their logs, which are only ever added to.
 *   record.revlog, record.obslog, record.assessmentLearning     as Bunki keeps them
 *   notYet  [{ key, at }]                                       words marked "not yet" on their page */
export const recordEvents = (record, extra) => eventsInParts(record, extra).next().value;
function* eventsInParts(record, { notYet = [], revOffset = 0, obsOffset = 0, reveals = readingReveals(record?.obslog) } = {}, most = Infinity) {
  const out = [];
  const add = (id, at, node, ok, place, more = {}) => {
    if (!Number.isFinite(at)) return;
    const e = { id, at, type: 'answer', node, ok, help: 'none', place, ...more };
    if (node.endsWith('@reading') || node.endsWith('@card')) {
      const seen = lastUntil(reveals.get(node.slice(0, node.lastIndexOf('@'))) || [], at);
      if (seen !== undefined) e.readingShownAt = seen;
    }
    out.push(e);
  };
  const revlog = Array.isArray(record?.revlog) ? record.revlog : [];
  const obslog = Array.isArray(record?.obslog) ? record.obslog : [];
  const { undone, struck } = yield* withdrawalsInParts(revlog, obslog, most);
  yield* visitInParts(revlog, most, (row, i) => {
    if (!Array.isArray(row) || undone.has(i) || !(row[2] >= 1 && row[2] <= 4) || !itemKey.test(row[1])) return;
    add(`r${revOffset + i}`, row[0], `${row[1]}@card`, row[2] >= 2, 'review');
  });
  const turns = new Map();
  yield* visitInParts(obslog, most, (row, i) => {
    if (!Array.isArray(row)) return;
    if (row[1] === 'sensei' && Object.hasOwn(SENSEI, row[4])) {
      // The miner can send several codes for one skill in one exchange. Conflicting reports settle nothing.
      const signal = JSON.stringify([row[5], row[2], SENSEI[row[4]]]);
      const first = turns.get(signal);
      if (first === undefined) turns.set(signal, i);
      else {
        struck.add(i);
        if (row[3] !== obslog[first][3]) struck.add(first);
      }
    }
  });
  yield* visitInParts(obslog, most, (row, i) => {
    if (!Array.isArray(row) || struck.has(i) || !itemKey.test(row[2] || '')) return;
    const [at, kind, key, value] = row;
    const id = `o${obsOffset + i}`;
    // A legacy reveal records the learner's declaration. Only its revocable review grade is an answer.
    if (kind === 'reveal') return;
    // a legacy test row names no revision of its question, and no help given
    if (kind === 'mock') return void (value > 0 && add(id, at, `${key}@card`, value >= 2, `test:${row[4]}`, LEAD));
    if (kind === 'dojo' && value > 0) add(id, at, `${key}@card`, value >= 2, `drill:${row[4] || ''}`);
    else if (kind === 'probe') add(id, at, `${key}@reading`, value === 3, 'reading');
    else if (kind === 'lesson') {
      const run = String(row[4]);
      if (run.startsWith('loop|')) {
        const own = readLoopRow(row);
        if (!own) return;
        // The same row represents both. Moving the teaching even 1 ms earlier can cross a study-day boundary.
        if (own.method) out.push({ id: `l${obsOffset + i}t`, at, type: 'taught', node: own.node, method: own.method });
        return void add(id, at, own.node, value === 3, own.place, { guess: CHOICE });
      }
      const reading = /:reading(:|$)/u.test(run);
      add(id, at, `${key}@${reading ? 'reading' : 'meaning'}`, value === 3, `lesson:${run.replace(/:(missed|assisted)/gu, '')}`,
        { guess: reading ? 0.05 : CHOICE, help: /:assisted/u.test(run) ? 'hint' : 'none' });
    }
    // a conversation is heard and judged by a model: it speaks more softly than an answer Bunki checked itself
    else if (kind === 'sensei' && Object.hasOwn(SENSEI, row[4])) add(id, at, `${key}@${SENSEI[row[4]]}`, value === 3,
      `talk:${row[5]}`, { observedOnly: true, slip: 0.3, guess: 0.3 });
    else if (kind === 'confuse' && itemKey.test(value || '')) {
      const pair = [key, value].map((k) => k.slice(k.indexOf(':') + 1)).sort();
      if (pair[0] !== pair[1]) add(id, at, `pair:${pair.join('|')}@telling`, false, 'talk', { observedOnly: true });
    } else if (kind === 'tap' && value >= 2) {
      // looked up: the gloss was on the screen, so an answer the same day says little
      for (const ability of ['reading', 'meaning']) out.push({ id: `${id}${ability[0]}`, at, type: 'seen', node: `${key}@${ability}` });
    }
  });
  for (const mark of notYet) if (itemKey.test(mark?.key || '') && mark.at > 0) add(`m${mark.key}`, mark.at, `${mark.key}@card`, false, 'marked', { slip: 0.2, guess: 0.2 });
  for (const sat of record?.assessmentLearning?.followups || []) {
    if (!['complete', 'pending-mapping'].includes(sat.status) || sat.editorialAtStart?.status === 'unreviewed') continue;
    // nearly every test Bunki offers is of this class (assessment-delivery.mjs): checked by machines, awaiting a person
    const lead = sat.editorialAtStart?.policyVersion === 'bunki-machine-check/1' ? LEAD : null;
    const at = typeof sat.completedAt === 'number' ? sat.completedAt : Date.parse(sat.completedAt);
    for (const e of sat.evidence || []) {
      // unanswered and not reached are about time, not about the word
      if (e.outcome !== 'correct' && e.outcome !== 'incorrect') continue;
      // A single score cannot settle several subjects. A selected reading does not settle the meaning too.
      const subjects = new Set(e.subjects || []);
      if (subjects.size !== 1) continue;
      const [subject] = subjects;
      const ability = e.task === 'kanji-reading' ? 'reading' : e.task === 'paraphrase' ? 'meaning' :
        e.task === 'orthography' ? 'spelling' : 'test';
      if (itemKey.test(subject)) add(`a${e.id}:${subject}`, at, `${subject}@${ability}`, e.outcome === 'correct',
        `test:${e.item?.id}`, { guess: CHOICE, ...lead, help: e.assistance ? 'hint' : 'none' });
    }
  }
  return out;
}

/* ---------------------------------------------------------------- the dictionary as a map
 *   word(id)    { r, m } or null        kanji   { char: { on, kun, m, parts, kk } }
 *   words       every word form of the dictionary, the commonest first: the places a kanji can be met in
 *   lines(id)   how many sentences the app has that show this word: each is a place the word has not been met in */
export function createLearningMap({ word, kanji, words = [], lines = null, most = 6 }) {
  const known = (c) => (Object.hasOwn(kanji, c) ? kanji[c] : null);
  // 漢検 grades run from 10級 (first year of school) up to 1級: a piece helps when it is itself a kanji taught no later
  const GRADES = ['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級'];
  const taughtBefore = (c, whole) => {
    const grade = GRADES.indexOf(known(c)?.kk);
    return grade >= 0 && !!known(c).m && (GRADES.indexOf(whole.kk) < 0 || grade <= GRADES.indexOf(whole.kk));
  };
  const plainWord = /^[\p{Unified_Ideograph}\p{Script=Hiragana}\p{Script=Katakana}々ー]+$/u;
  const sounds = new Map();
  /** the reading each kanji takes in this word, or null when the dictionary does not settle it */
  function soundsIn(id) {
    if (!sounds.has(id)) {
      const rec = word(id);
      sounds.set(id, rec?.r ? kanjiSoundsIn(id, rec.r, kanji) : null);
    }
    return sounds.get(id);
  }
  let index = null;
  const wordsWith = (c) => {
    if (!index) {
      index = new Map();
      for (const w of words) if (plainWord.test(w)) for (const k of kanjiOf(w)) index.has(k) ? index.get(k).push(w) : index.set(k, [w]);
    }
    return index.get(c) || [];
  };
  /** Is this kanji read this way in this word, every time it stands there? In 日曜日 it is read にち once and び once, so the
   * word is no place to ask for either. */
  function readsIn(w, c, reading) {
    const here = (soundsIn(w) || []).filter((s) => s.char === c);
    return here.length > 0 && here.every((s) => s.as === reading);
  }
  /** Does this kanji bring its one label into this word, as far as the word's first two meanings say so? 代 is no
   * "Replace" in 時代, so that word is no place to ask for it. */
  function meansIn(w, c) {
    const glosses = word(w)?.m?.slice(0, 2) || [];
    return ([...w].length === 1 || !!soundsIn(w)) && sameSense(known(c)?.m, glosses.join('; '));
  }
  const carriers = new Map();
  /** words this kanji is met in; with a reading, only the ones where it is read that way */
  function places(node) {
    if (!carriers.has(node)) {
      const [c, reading] = itemOf(node).split('=');
      const found = [];
      for (const w of wordsWith(c)) {
        if (found.length >= most) break;
        if (reading ? readsIn(w, c, reading) : [...w].length > 1 && word(w)?.r && meansIn(w, c)) found.push(w);
      }
      carriers.set(node, found);
    }
    return carriers.get(node);
  }

  function parts(node) {
    const kind = kindOf(node);
    const ability = abilityOf(node);
    const id = itemOf(node);
    if (kind === 'pair') return id.split('|').map((one) => ({ node: `${[...one].length === 1 && known(one) ? 'kanji' : 'word'}:${one}@meaning`, need: NEED.both }));
    if (kind === 'word' || kind === 'idiom') {
      if (RESTS.has(ability)) return [{ node: `${kind}:${id}@card`, need: NEED.both }];
      if (ability === 'card') return ['reading', 'meaning'].map((a) => ({ node: `${kind}:${id}@${a}`, need: NEED.half }));
      if (ability === 'meaning') return kanjiOf(id).filter((c) => known(c)?.m).map((c) => ({ node: `kanji:${c}@meaning`, need: NEED.sense }));
      if (ability === 'reading') {
        const seen = new Set();
        return (soundsIn(id) || []).map((s) => `kanji:${s.char}=${s.as}@reading`).filter((n) => !seen.has(n) && seen.add(n))
          .map((n) => ({ node: n, need: NEED.sound }));
      }
    }
    if (kind === 'kanji') {
      const rec = known(id.split('=')[0]);
      if (RESTS.has(ability)) return [{ node: `kanji:${id}@card`, need: NEED.both }];
      if (ability === 'card' && rec) {
        const first = rec.on?.[0] || rec.kun?.[0]?.split('.')[0];
        return [{ node: `kanji:${id}@meaning`, need: NEED.half }, ...(first ? [{ node: `kanji:${id}=${first}@reading`, need: NEED.both }] : [])];
      }
      if (ability === 'meaning') return (rec?.parts || []).filter((c) => c !== id && taughtBefore(c, rec)).map((c) => ({ node: `kanji:${c}@meaning`, need: NEED.piece }));
    }
    return [];
  }

  const wordPlaces = (id) => ['plain', ...Array.from({ length: Math.min(3, lines?.(id) || 0) }, (_, i) => `line${i + 1}`)];

  /** What Bunki can ask about exactly this, and where. Nothing here for grammar, whole kanji cards or free speech yet. */
  function activities(node) {
    const kind = kindOf(node);
    const ability = abilityOf(node);
    const id = itemOf(node);
    if (kind === 'kanji' && (ability === 'reading' || ability === 'meaning')) {
      const [c, reading] = id.split('=');
      if (!known(c) || (ability === 'reading' ? !reading : !known(c).m)) return [];
      const where = places(node);
      if (ability === 'reading' && !where.length) return [];
      return [{ id: ability, guess: CHOICE, seconds: 8, places: ability === 'meaning' ? ['plain', ...where] : where }];
    }
    if (kind === 'word' || kind === 'idiom') {
      const rec = word(id);
      if (!rec?.m?.[0] || (ability !== 'meaning' && (!rec.r || rec.r === id))) return ability === 'card' && rec?.m?.[0] ? [{ id: 'meaning', guess: CHOICE, seconds: 8, places: wordPlaces(id) }] : [];
      if (['card', 'reading', 'meaning'].includes(ability)) return [{ id: ability, guess: CHOICE, seconds: ability === 'card' ? 12 : 8, places: wordPlaces(id) }];
    }
    return [];
  }
  /** Ways this can be taught here. `show`: read it through. `try`: say it first, then look. `words`: the same reading at
   * work in other words. Which is better is not decided here: the loop finds out, for this learner. */
  function methods(node) {
    if (!activities(node).length) return [];
    const ways = [{ id: 'show' }, { id: 'try' }];
    if (kindOf(node) === 'kanji' && abilityOf(node) === 'reading' && places(node).length >= 3) ways.push({ id: 'words' });
    return ways;
  }
  // before any evidence nothing is assumed about anyone, the level they chose included: what is believed comes from answers
  const start = () => 0.5;
  /** What a thing asks for beyond its parts. A review card is its reading and its meaning and nothing else; a word read
   * from its kanji (電気) has little left of its own, one read as a whole (今日) has everything. */
  const alone = (node) => {
    if (abilityOf(node) === 'card') return NEED.none;
    if (abilityOf(node) === 'reading' && kindOf(node) !== 'kanji' && parts(node).length) return NEED.little;
    return 1 - start();
  };
  return Object.freeze({ graph: Object.freeze({ parts, start, alone }), activities, methods, soundsIn, readsIn, places });
}

const FEW = 100; // rows that can be added at once without the page standing still

/** The state of one learner, kept up with their record. A few rows added at the end of a log are added to what is already
 * worked out; a record that changed in any other way (many rows at once, an undo, a merge, another learner) is read again
 * from the start. */
export function createLearner(loop) {
  let last = null;
  // A merged log can have the same ends and different answers in the middle.
  // Snapshot only the cells that affect evidence, never the caller's mutable rows.
  const prefix = (saved, log) => {
    if (saved.length > log.length) return false;
    for (let i = 0; i < saved.length; i += 1) {
      const before = saved[i], row = log[i];
      if (!before && !Array.isArray(row)) continue;
      if (!before || !Array.isArray(row)) return false;
      for (let j = 0; j < before.length; j += 1) if (before[j] !== row[j]) return false;
    }
    return true;
  };
  const cellsOf = (row, width) => {
    if (!Array.isArray(row)) return null;
    // A note's free text and a schedule's nested step list are neither answers nor cache keys.
    if (row[1] === 'params' || row[1] === 'note') return [row[0], row[1]];
    const cells = row.slice(0, width);
    cells.length = width;
    return cells;
  };
  const remember = (saved, log, width) => { for (let i = saved.length; i < log.length; i += 1) saved.push(cellsOf(log[i], width)); };
  const logs = (record) => [record?.revlog, record?.obslog].map((log) => (Array.isArray(log) ? log : []));
  const rest = (record, extra) => JSON.stringify([record?.assessmentLearning?.scope,
    recordEvents({ assessmentLearning: record?.assessmentLearning }, extra)]);
  const revisesPractice = (tail) => {
    const turns = new Set();
    for (const row of tail) {
      if (row?.[1] === 'dojo' && row[3] === 0) return true;
      if (row?.[1] === 'tap' && row[3] === 1 && row[0] <= last.through) return true;
      if (row?.[1] === 'sensei') turns.add(row[5]);
    }
    return turns.size > 0 && last.obslog.some((r) => r?.[1] === 'sensei' && turns.has(r[5]));
  };
  const adds = (revlog, obslog, other) => !!last && last.other === other &&
    revlog.length + obslog.length - last.revlog.length - last.obslog.length <= FEW &&
    (!last.futureUndo || revlog.length === last.revlog.length) &&
    prefix(last.revlog, revlog) && prefix(last.obslog, obslog) &&
    !revlog.slice(last.revlog.length).some((r) => r?.[2] === 0) &&
    !revisesPractice(obslog.slice(last.obslog.length));
  /** Would reading this record now take no time to speak of? A long one read from the start takes about a second. */
  read.quick = (record, extra = {}) => {
    const [revlog, obslog] = logs(record);
    return revlog.length + obslog.length < 3000 || adds(revlog, obslog, rest(record, extra));
  };
  /** The record read from the start, in parts of about `most` rows: a page that waits for a long one stands still. It is
   * copied first; whatever arrives between two parts is found by the next reading, as every later row is. */
  read.inParts = function* inParts(record, extra = {}, most = Infinity) {
    const [revlog, obslog] = logs(record);
    last = null; // the old state goes first: a phone may not have room for two
    const other = rest(record, extra);
    const copy = { revlog: [], obslog: [] };
    let undoes = -1;
    yield* visitInParts(revlog, most, (row) => {
      copy.revlog.push(cellsOf(row, 4));
      if (row?.[2] === 0 && row[3] > undoes) undoes = row[3];
    });
    yield* visitInParts(obslog, most, (row) => copy.obslog.push(cellsOf(row, 6)));
    // A review undo can arrive before the row at its target index.
    const futureUndo = undoes >= copy.revlog.length;
    const reveals = yield* revealsInParts(copy.obslog, new Map(), most);
    const events = yield* eventsInParts({ ...record, ...copy }, { ...extra, reveals }, most);
    let through = -Infinity;
    yield* visitInParts(events, most, (e) => { through = Math.max(through, e.at); });
    last = { state: yield* loop.replaying(events, most), other, futureUndo, reveals, through, ...copy };
  };
  return read;
  function read(record, extra = {}) {
    const [revlog, obslog] = logs(record);
    const other = rest(record, extra);
    if (adds(revlog, obslog, other)) {
      const revOffset = last.revlog.length, obsOffset = last.obslog.length;
      if (revlog.length === revOffset && obslog.length === obsOffset) return last.state;
      const tail = { revlog: revlog.slice(revOffset), obslog: obslog.slice(obsOffset) };
      const reveals = readingReveals(tail.obslog, last.reveals);
      for (const e of recordEvents(tail, { revOffset, obsOffset, reveals })) {
        loop.apply(last.state, e);
        last.through = Math.max(last.through, e.at);
      }
      remember(last.revlog, revlog, 4);
      remember(last.obslog, obslog, 6);
    } else {
      const parts = read.inParts(record, extra);
      while (!parts.next().done);
    }
    return last.state;
  }
}
