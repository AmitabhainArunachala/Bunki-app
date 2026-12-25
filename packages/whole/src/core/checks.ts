import { gate, isCount, isObj, isText } from './gate';
import type { Checked, Gate } from './gate';
import { EFFECT_WORDS } from './decision';
import { BY, TARGET_NAME, contrastId, inOrder, isNoteId, isRef, noteId } from './keys';
import { checkRange } from './letters';
import type {
  Attempt,
  Card,
  Decision,
  Due,
  Encounter,
  Help,
  Item,
  Judgment,
  Note,
  Place,
  Receipt,
  Return,
  Target,
} from './types';

/** The form of a note this version writes. */
export const NOTE_FORM = 1;

type Obj = Record<string, unknown>;

function obj(v: unknown, at: string, d: Gate, keys: readonly string[]): v is Obj {
  if (!isObj(v)) return d.no(at, 'not-a-record', 'a record is needed here');
  for (const key of Object.keys(v))
    if (!keys.includes(key)) d.no(`${at}.${key}`, 'unknown-field', 'nobody knows this field');
  return true;
}
function ref(v: unknown, at: string, d: Gate): boolean {
  return (
    isRef(v) || d.no(at, 'not-a-pointer', 'a pointer of the form id@version, never the text itself')
  );
}
function name(v: unknown, at: string, d: Gate): boolean {
  return isText(v) || d.no(at, 'no-name', 'a name is needed here');
}
function count(v: unknown, at: string, d: Gate): v is number {
  return isCount(v) || d.no(at, 'not-whole', 'a whole number, zero or more');
}
function oneOf(v: unknown, of: readonly unknown[], at: string, d: Gate): boolean {
  return of.includes(v) || d.no(at, 'not-in-the-list', `one of: ${of.join(', ')}`);
}
function flag(v: unknown, at: string, d: Gate): boolean {
  return typeof v === 'boolean' || d.no(at, 'not-yes-or-no', 'yes or no');
}
function note(v: unknown, at: string, d: Gate): boolean {
  return isNoteId(v) || d.no(at, 'not-a-note', 'device letter : running number');
}
function each(
  v: unknown,
  at: string,
  d: Gate,
  one: (v: unknown, at: string, d: Gate) => void,
): void {
  if (!Array.isArray(v)) d.no(at, 'not-a-list', 'a list is needed here');
  else v.forEach((x, i) => one(x, `${at}[${i}]`, d));
}

function target(v: unknown, at: string, d: Gate, side = false): void {
  if (!isObj(v) || typeof v['id'] !== 'string')
    return void d.no(at, 'not-a-target', 'a target has a kind and a name');
  const kind = v['kind'];
  if (kind === 'word' || kind === 'kanji' || kind === 'part' || kind === 'pattern') {
    obj(v, at, d, ['kind', 'id']);
    if (!TARGET_NAME[kind].test(v['id']))
      d.no(`${at}.id`, 'wrong-name', `not the name of a ${kind}`);
    return;
  }
  if (kind !== 'contrast')
    return void d.no(`${at}.kind`, 'not-in-the-list', 'five kinds of thing can be learned');
  obj(v, at, d, ['kind', 'id', 'a', 'b', 'by']);
  if (side) return void d.no(at, 'not-a-side', 'a side of a contrast is never a contrast');
  target(v['a'], `${at}.a`, d, true);
  target(v['b'], `${at}.b`, d, true);
  if (!oneOf(v['by'], BY, `${at}.by`, d)) return;
  const a = v['a'];
  const b = v['b'];
  if (!isObj(a) || !isObj(b) || typeof a['id'] !== 'string' || typeof b['id'] !== 'string') return;
  const sides = { a: a as unknown as Target, b: b as unknown as Target };
  if (a['id'] === b['id']) d.no(at, 'one-side', 'a contrast needs two different sides');
  else if (!inOrder(sides.a, sides.b))
    d.no(
      at,
      'out-of-order',
      'the two sides stand in the order of their names, so nobody writes it twice',
    );
  else if (v['id'] !== contrastId(sides.a, sides.b))
    d.no(`${at}.id`, 'wrong-name', 'the name of a contrast is made from its two sides');
}

function pair(v: unknown): v is [unknown, unknown] {
  return Array.isArray(v) && v.length === 2;
}

/** With the text of the edition, both ends and the letters between are checked against it. */
function place(v: unknown, at: string, d: Gate, text?: string): void {
  if (!obj(v, at, d, ['source', 'sha256', 'range', 'surface', 'cue', 'seat'])) return;
  ref(v['source'], `${at}.source`, d);
  if (typeof v['sha256'] !== 'string' || !/^[0-9a-f]{64}$/.test(v['sha256']))
    d.no(
      `${at}.sha256`,
      'not-a-fingerprint',
      'the fingerprint of the edition, 64 small hex letters',
    );
  const range = v['range'];
  const surface = v['surface'];
  if (!isText(surface)) d.no(`${at}.surface`, 'no-letters', 'the letters, or a pointer to them');
  if (!pair(range) || !isCount(range[0]) || !isCount(range[1]) || range[0] >= range[1]) {
    d.no(`${at}.range`, 'order', 'start and end in UTF-16 units, the start first');
  } else if (isText(surface)) {
    const fits = surface.length === range[1] - range[0];
    if (text !== undefined) {
      const inText = checkRange(text, [range[0], range[1]], surface, `${at}.range`);
      if (!inText.ok) d.faults.push(...inText.faults);
    } else if (!fits && !isRef(surface)) {
      d.no(
        `${at}.range`,
        'miscounted',
        'the letters do not fill the range; they are counted in UTF-16 units',
      );
    }
  }
  if (v['cue'] !== undefined) {
    const cue = v['cue'];
    if (!pair(cue) || !isCount(cue[0]) || !isCount(cue[1]) || cue[0] >= cue[1])
      d.no(`${at}.cue`, 'order', 'start and end of the sound in milliseconds, the start first');
  }
  if (v['seat'] !== undefined) ref(v['seat'], `${at}.seat`, d);
}

function help(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['cue', 'at', 'before'])) return;
  oneOf(
    v['cue'],
    ['reading', 'meaning', 'sound', 'picture', 'choices', 'clock', 'seen-today'],
    `${at}.cue`,
    d,
  );
  count(v['at'], `${at}.at`, d);
  oneOf(v['before'], ['answer', 'reveal'], `${at}.before`, d);
}

function encounter(v: unknown, at: string, d: Gate, text?: string): void {
  const keys = [
    'place',
    'on',
    'asked',
    'by',
    'gave',
    'outcome',
    'response',
    'help',
    'tryNo',
    'took',
  ];
  if (!obj(v, at, d, keys)) return;
  place(v['place'], `${at}.place`, d, text);
  if (v['on'] !== undefined) target(v['on'], `${at}.on`, d);
  if (v['asked'] !== undefined) name(v['asked'], `${at}.asked`, d);
  oneOf(v['by'], ['eye', 'ear'], `${at}.by`, d);
  oneOf(v['gave'], ['mouth', 'hand', 'keys', 'head', 'nothing'], `${at}.gave`, d);
  oneOf(v['outcome'], ['answer', 'silence-meant', 'no-answer', 'mic-dead'], `${at}.outcome`, d);
  if (v['response'] !== undefined) ref(v['response'], `${at}.response`, d);
  each(v['help'], `${at}.help`, d, help);
  if (count(v['tryNo'], `${at}.tryNo`, d) && v['tryNo'] < 1)
    d.no(`${at}.tryNo`, 'not-whole', 'the first try is 1');
  if (v['took'] !== undefined) count(v['took'], `${at}.took`, d);
}

function judgment(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['about', 'by', 'says', 'sure', 'why'])) return;
  note(v['about'], `${at}.about`, d);
  const by = v['by'];
  if (obj(by, `${at}.by`, d, ['who', 'version'])) {
    name(by['who'], `${at}.by.who`, d);
    name(by['version'], `${at}.by.version`, d);
  }
  ref(v['says'], `${at}.says`, d);
  const sure = v['sure'];
  if (sure !== null && !(typeof sure === 'number' && sure >= 0 && sure <= 1))
    d.no(`${at}.sure`, 'not-a-share', 'between 0 and 1, or null when nobody said');
  ref(v['why'], `${at}.why`, d);
}

function zone(v: unknown): boolean {
  if (!isText(v)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

function noteRecord(v: unknown, at: string, d: Gate, text?: string): void {
  const keys = [
    'form',
    'id',
    'learner',
    'epoch',
    'base',
    'seen',
    'at',
    'zone',
    'rules',
    'kind',
    'must',
    'attempt',
    'body',
  ];
  if (!obj(v, at, d, keys)) return;
  if (v['form'] !== NOTE_FORM)
    d.no(`${at}.form`, 'other-form', `this version writes form ${NOTE_FORM}`);
  const id = v['id'];
  let own: string | null = null;
  if (obj(id, `${at}.id`, d, ['device', 'n'])) {
    try {
      own = noteId({ device: String(id['device']), n: Number(id['n']) });
    } catch {
      d.no(`${at}.id`, 'not-a-note', 'device letter and running number');
    }
    if (typeof id['n'] !== 'number')
      d.no(`${at}.id.n`, 'not-whole', 'a running number, not a text');
  }
  name(v['learner'], `${at}.learner`, d);
  count(v['epoch'], `${at}.epoch`, d);
  count(v['base'], `${at}.base`, d);
  each(v['seen'], `${at}.seen`, d, note);
  if (Array.isArray(v['seen'])) {
    if (own !== null && v['seen'].includes(own))
      d.no(`${at}.seen`, 'rests-on-itself', 'a note cannot rest on itself');
    if (new Set(v['seen']).size !== v['seen'].length)
      d.no(`${at}.seen`, 'twice', 'the same note is named twice');
  }
  count(v['at'], `${at}.at`, d);
  if (!zone(v['zone'])) d.no(`${at}.zone`, 'no-zone', 'the zone of the device, such as Asia/Tokyo');
  name(v['rules'], `${at}.rules`, d);
  if (v['must'] !== undefined) each(v['must'], `${at}.must`, d, name);
  const attempt = v['attempt'];
  if (attempt !== undefined && obj(attempt, `${at}.attempt`, d, ['device', 'id'])) {
    name(attempt['device'], `${at}.attempt.device`, d);
    name(attempt['id'], `${at}.attempt.id`, d);
  }
  if (v['kind'] === 'encounter') encounter(v['body'], `${at}.body`, d, text);
  else if (v['kind'] === 'judgment') judgment(v['body'], `${at}.body`, d);
  else if (v['kind'] === 'control') {
    if (!isObj(v['body'])) d.no(`${at}.body`, 'not-a-record', 'a record is needed here');
  } else d.no(`${at}.kind`, 'not-in-the-list', 'one of: encounter, judgment, control');
}

function due(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['at', 'unit', 'because', 'policy', 'provisional', 'reason'])) return;
  count(v['at'], `${at}.at`, d);
  oneOf(v['unit'], ['minutes', 'days'], `${at}.unit`, d);
  note(v['because'], `${at}.because`, d);
  ref(v['policy'], `${at}.policy`, d);
  flag(v['provisional'], `${at}.provisional`, d);
  name(v['reason'], `${at}.reason`, d);
}

function item(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['id', 'on', 'ability', 'contract', 'places', 'oldKeys'])) return;
  name(v['id'], `${at}.id`, d);
  target(v['on'], `${at}.on`, d);
  oneOf(v['ability'], ['read', 'hear', 'say', 'write'], `${at}.ability`, d);
  name(v['contract'], `${at}.contract`, d);
  each(v['places'], `${at}.places`, d, place);
  each(v['oldKeys'], `${at}.oldKeys`, d, name);
}

function card(v: unknown, at: string, d: Gate): void {
  const keys = [
    'key',
    'item',
    'revision',
    'head',
    'state',
    'stability',
    'difficulty',
    'reps',
    'lapses',
    'suspended',
    'known',
    'due',
  ];
  if (!obj(v, at, d, keys)) return;
  name(v['key'], `${at}.key`, d);
  name(v['item'], `${at}.item`, d);
  ref(v['revision'], `${at}.revision`, d);
  if (v['head'] !== null) note(v['head'], `${at}.head`, d);
  oneOf(v['state'], [0, 1, 2, 3], `${at}.state`, d);
  for (const key of ['stability', 'difficulty'] as const) {
    const n = v[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0)
      d.no(`${at}.${key}`, 'not-a-number', 'a number, zero or more');
  }
  count(v['reps'], `${at}.reps`, d);
  count(v['lapses'], `${at}.lapses`, d);
  flag(v['suspended'], `${at}.suspended`, d);
  flag(v['known'], `${at}.known`, d);
  if (v['due'] !== null) due(v['due'], `${at}.due`, d);
}

function decision(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['note', 'effect', 'reason', 'due'])) return;
  note(v['note'], `${at}.note`, d);
  oneOf(v['effect'], Object.keys(EFFECT_WORDS), `${at}.effect`, d);
  name(v['reason'], `${at}.reason`, d);
  if (v['due'] === undefined) return;
  due(v['due'], `${at}.due`, d);
  if (v['effect'] === 'practice' || v['effect'] === 'left-out')
    d.no(`${at}.due`, 'moves-nothing', 'practice and what is left out carry no date');
}

function receipt(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['note', 'body', 'savedAt', 'server'])) return;
  note(v['note'], `${at}.note`, d);
  name(v['body'], `${at}.body`, d);
  count(v['savedAt'], `${at}.savedAt`, d);
  if (v['server'] !== undefined) count(v['server'], `${at}.server`, d);
}

function attempt(v: unknown, at: string, d: Gate): void {
  if (!obj(v, at, d, ['id', 'question', 'parent', 'cursor', 'help', 'grade'])) return;
  name(v['id'], `${at}.id`, d);
  ref(v['question'], `${at}.question`, d);
  if (v['parent'] !== null) note(v['parent'], `${at}.parent`, d);
  count(v['cursor'], `${at}.cursor`, d);
  each(v['help'], `${at}.help`, d, help);
  if (v['grade'] !== undefined) note(v['grade'], `${at}.grade`, d);
}

function back(v: unknown, at: string, d: Gate): void {
  const keys = ['room', 'place', 'scroll', 'focus', 'draft', 'cue', 'seat', 'phase', 'attempt'];
  if (!obj(v, at, d, keys)) return;
  name(v['room'], `${at}.room`, d);
  if (v['place'] !== undefined) place(v['place'], `${at}.place`, d);
  const scroll = v['scroll'];
  if (typeof scroll !== 'number' || !Number.isFinite(scroll) || scroll < 0)
    d.no(`${at}.scroll`, 'not-a-number', 'a number, zero or more');
  if (v['focus'] !== undefined) name(v['focus'], `${at}.focus`, d);
  if (v['draft'] !== undefined) ref(v['draft'], `${at}.draft`, d);
  if (v['cue'] !== undefined) count(v['cue'], `${at}.cue`, d);
  if (v['seat'] !== undefined) ref(v['seat'], `${at}.seat`, d);
  oneOf(v['phase'], ['reading', 'editing', 'revealed'], `${at}.phase`, d);
  if (v['attempt'] !== undefined) attempt(v['attempt'], `${at}.attempt`, d);
}

function run<T>(
  check: (v: unknown, at: string, d: Gate) => void,
  at: string,
  v: unknown,
): Checked<T> {
  const d = gate();
  check(v, at, d);
  return d.end<T>(v);
}

export const checkTarget = (v: unknown): Checked<Target> =>
  run((x, at, d) => target(x, at, d), 'target', v);
/** Pass the text of the edition and both ends are checked against it. */
export const checkPlace = (v: unknown, text?: string): Checked<Place> =>
  run((x, at, d) => place(x, at, d, text), 'place', v);
export const checkHelp = (v: unknown): Checked<Help> => run(help, 'help', v);
export const checkEncounter = (v: unknown, text?: string): Checked<Encounter> =>
  run((x, at, d) => encounter(x, at, d, text), 'encounter', v);
export const checkJudgment = (v: unknown): Checked<Judgment> => run(judgment, 'judgment', v);
export const checkNote = (
  v: unknown,
  text?: string,
): Checked<Note<Encounter | Judgment | object>> =>
  run((x, at, d) => noteRecord(x, at, d, text), 'note', v);
export const checkItem = (v: unknown): Checked<Item> => run(item, 'item', v);
export const checkDue = (v: unknown): Checked<Due> => run(due, 'due', v);
export const checkCard = (v: unknown): Checked<Card> => run(card, 'card', v);
export const checkDecision = (v: unknown): Checked<Decision> => run(decision, 'decision', v);
export const checkReceipt = (v: unknown): Checked<Receipt> => run(receipt, 'receipt', v);
export const checkAttempt = (v: unknown): Checked<Attempt> => run(attempt, 'attempt', v);
export const checkReturn = (v: unknown): Checked<Return> => run(back, 'return', v);

/** One check for every record of contracts sections 1 and 2. */
export const CHECKS = {
  target: checkTarget,
  place: checkPlace,
  note: checkNote,
  encounter: checkEncounter,
  judgment: checkJudgment,
  help: checkHelp,
  item: checkItem,
  card: checkCard,
  due: checkDue,
  decision: checkDecision,
  receipt: checkReceipt,
  return: checkReturn,
  attempt: checkAttempt,
} as const;
