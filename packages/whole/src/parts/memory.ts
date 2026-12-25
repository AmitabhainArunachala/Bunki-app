import { fingerprint } from '../core/fingerprint';
import type {
  CardKey,
  Decision,
  Id,
  ItemId,
  Ms,
  NoteId,
  Ref,
  StudyDay,
  Target,
  Words,
} from '../core/types';
import type { Given, Question } from '../host/types';
import { noteNumber } from '../record/index';
import type { Answers, Asked, CardView, Mark, Sources } from '../standing/index';
import type { Study } from '../study/index';
import type { Capture } from '../words/index';
import type { Library } from './library';
import type { Ports } from './ports';

const DAY = 86_400_000;

/** One card's question: what stands on it, and which answer is the right one. */
export interface Asks {
  item: ItemId;
  on: Target;
  question: Question;
  right: Ref;
}

export function askFor(
  library: Library,
  item: ItemId,
  card: { on: Target; head: string; right: Words; wrong: readonly Words[] },
): Asks {
  const prompt = library.add(`${item}:prompt@1`, card.head);
  const [meant, ...others] = [card.right, ...card.wrong].map((one) => `${one.en} · ${one.ja}`);
  const choices = [meant, ...others]
    .map((text = '') => ({ text, print: fingerprint(text) }))
    // in the order of their fingerprints: the right one has no place of its own
    .sort((a, b) => (a.print < b.print ? -1 : 1))
    .map(({ text }, i) => library.add(`${item}:choice-${i + 1}@1`, text));
  const right = choices.find((choice) => choice.text === meant);
  if (!right) throw new RangeError(`${item} has no right answer`);
  return {
    item,
    on: card.on,
    question: {
      id: `card:${item}`,
      item,
      on: card.on,
      ability: 'read',
      prompt: prompt.source,
      choices: choices.map((choice) => choice.source),
    },
    right: right.source,
  };
}

function frozen<T>(thing: T): T {
  if (typeof thing === 'object' && thing !== null) {
    Object.values(thing).forEach(frozen);
    Object.freeze(thing);
  }
  return thing;
}

/** What this device knows of each target from the study engine's list: its cards and its look-ups. A stand-in for the
 *  engine's own list: it holds both in memory, and it moves no date itself. */
export interface Memory extends Sources, Answers {
  /** a word was opened from a text; the engine's own event, not a note */
  lookedUp(on: Target, capture: Capture): Mark;
  lookUps(): readonly { on: Target; capture: Capture; note: NoteId }[];
  /** the question of the card that is next, or null. The engine takes an answer to this very thing and to nothing
   *  that only looks like it */
  next(): Promise<Question | null>;
  /** which asking of the study engine a question is; null when the engine didn't hand it out, whatever its name */
  asking(question: Question): Id | null;
  /** gives the answer to the study engine; null when it isn't the engine's to take */
  answered(question: Question, given: Given, tryNo: number): Decision | null;
  due(): { is: Target; card: CardKey }[];
}

export function createMemory(parts: {
  /** null until the study engine is here */
  study(): Study | null;
  /** resolves when it is, or when it is clear that it won't come */
  ready: Promise<unknown>;
  asks: readonly Asks[];
  ports: Pick<Ports, 'device' | 'now' | 'zone'>;
  changed(on: Target): void;
}): Memory {
  const { study, ready, asks, ports, changed } = parts;
  const looked: { on: Target; capture: Capture; note: NoteId }[] = [];
  const marks: Mark[] = [];
  const asked: Asked[] = [];
  const answeredAt = new Map<CardKey, Ms>();
  const number = (attempt: Id): NoteId =>
    `${ports.device}:${noteNumber(ports.device, { device: ports.device, id: attempt })}`;
  const nowhere: StudyDay = { day: '', zone: ports.zone, startsAt: 0, endsAt: 0 };
  let out: { one: Asks; question: Question; asking: Id } | null = null;
  let askings = 0;

  const viewOf = (one: Asks): CardView | null => {
    const card = study()?.card(one.question.id);
    // a card nobody has answered yet stands for nothing
    if (!card || card.reps === 0) return null;
    const last = answeredAt.get(card.key) ?? 0;
    const days = card.due?.unit === 'days' ? Math.round((card.due.at - last) / DAY) : 0;
    return { card, on: one.on, ability: one.question.ability, intervalDays: days };
  };

  return {
    cardsFor: (on) =>
      asks
        .flatMap((one) => (one.on.id === on.id ? [viewOf(one)] : []))
        .filter((view) => view !== null),
    marksFor: (on) => marks.filter((mark) => mark.on.id === on.id),
    day: () => study()?.day(ports.now()) ?? nowhere,
    of: (kind) => asked.filter((one) => one.on.kind === kind),
    lookedUp(on, capture) {
      const note = number(`look-up:${looked.length + 1}:${capture.ts}`);
      looked.push({ on, capture, note });
      const mark: Mark = { note, on, by: 'eye', at: capture.ts, what: 'looked-up' };
      marks.push(mark);
      changed(on);
      return mark;
    },
    lookUps: () => looked,
    async next() {
      await ready;
      const engine = study();
      if (!engine) throw new Error('the study engine is not here');
      const key = engine.next(ports.now())?.key;
      const one = asks.find((ask) => ask.question.id === key);
      askings += 1;
      out = one
        ? {
            one,
            question: frozen(structuredClone(one.question)),
            asking: `${one.question.id}/${askings}`,
          }
        : null;
      return out?.question ?? null;
    },
    asking: (question) => (out?.question === question ? out.asking : null),
    answered(question, given, tryNo) {
      const engine = study();
      if (!engine || out?.question !== question) return null;
      const { one } = out;
      const at = ports.now();
      const right = given.outcome === 'answer' && given.response === one.right;
      const decision = engine.answer({
        note: number(given.attempt),
        card: question.id,
        grade: right ? 'good' : 'again',
        at,
        zone: ports.zone,
        help: given.help,
        tryNo,
        knew: engine.card(question.id)?.head ?? null,
      });
      if (decision.effect === 'counted') answeredAt.set(question.id, at);
      if (tryNo === 1) asked.push({ on: one.on, at, right, helped: given.help.length > 0 });
      changed(one.on);
      return decision;
    },
    due() {
      const now = ports.now();
      return asks.flatMap((one) => {
        const due = study()?.card(one.question.id)?.due;
        return due && due.at <= now ? [{ is: one.on, card: one.question.id }] : [];
      });
    },
  };
}
