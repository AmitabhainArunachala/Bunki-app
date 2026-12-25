import { contrast } from '../../src/core/index';
import type { Card, Ms, NoteId, Ref, StudyDay, Target } from '../../src/core/types';
import type {
  Answers,
  Asked,
  CardView,
  Cut,
  Cuts,
  Mark,
  Shelf,
  Sources,
} from '../../src/standing/types';

/** An invented learner: stand-ins for the study engine's cards, the list beside the engine, the desk's shelf and its texts. */
export const DAY: Ms = 86_400_000;
export const FOUR = Date.UTC(2027, 0, 10, 4);

const KINDS = ['word', 'kanji', 'part', 'pattern', 'contrast'] as const;

export function target(kind: (typeof KINDS)[number], n: number): Target {
  if (kind === 'word') return { kind, id: `entry:w${n}#s1` };
  if (kind === 'kanji') return { kind, id: `kanji:k${n}` };
  if (kind === 'part') return { kind, id: `part:p${n}` };
  if (kind === 'pattern') return { kind, id: `pattern:g${n}` };
  return contrast(target('word', n), target('word', n + 1), 'sound');
}

/** twenty of each kind, a hundred in all */
export const TARGETS: Target[] = KINDS.flatMap((kind) =>
  Array.from({ length: 20 }, (_, n) => target(kind, n)),
);

export function shelfOf(targets: Target[]): Shelf {
  const numbers = new Map(targets.map((t, n) => [t.id, n]));
  return {
    size: targets.length,
    numberOf: (on) => numbers.get(on.id) ?? null,
    targetAt: (n) => targets[n] ?? null,
  };
}

export interface CardWish {
  ability?: CardView['ability'];
  intervalDays?: number;
  dueAt?: Ms | null;
  suspended?: boolean;
  known?: boolean;
}

export class Learner implements Sources, Cuts, Answers {
  now: Ms = FOUR + 5 * 3_600_000;
  private cards: CardView[] = [];
  private marks: Mark[] = [];
  private cuts = new Map<Ref, Cut>();
  private asked: Asked[] = [];
  private n = 0;

  card(on: Target, wish: CardWish = {}): CardView {
    this.n += 1;
    const note: NoteId = `a:${this.n}`;
    const dueAt = wish.dueAt === undefined ? this.now + 30 * DAY : wish.dueAt;
    const card: Card = {
      key: `card-${this.n}`,
      item: `item-${this.n}`,
      revision: 'item@1',
      head: note,
      state: 2,
      stability: wish.intervalDays ?? 3,
      difficulty: 5,
      reps: 3,
      lapses: 0,
      suspended: wish.suspended ?? false,
      known: wish.known ?? false,
      due:
        dueAt === null
          ? null
          : {
              at: dueAt,
              unit: 'days',
              because: note,
              policy: 'rule@1',
              provisional: false,
              reason: 'answered',
            },
    };
    const view: CardView = {
      card,
      on,
      ability: wish.ability ?? 'read',
      intervalDays: wish.intervalDays ?? 3,
    };
    this.cards.push(view);
    return view;
  }

  mark(on: Target, what: Mark['what'], by: Mark['by'] = 'eye'): Mark {
    this.n += 1;
    const mark: Mark = { note: `a:${this.n}`, on, by, at: this.now, what };
    this.marks.push(mark);
    return mark;
  }

  text(ref: Ref, cut: Cut): void {
    this.cuts.set(ref, cut);
  }

  ask(on: Target, at: Ms, right: boolean, helped = false): void {
    this.asked.push({ on, at, right, helped });
  }

  sleep(days = 1): void {
    this.now += days * DAY;
  }

  cardsFor(on: Target): CardView[] {
    return this.cards.filter((c) => c.on.id === on.id);
  }
  marksFor(on: Target): Mark[] {
    return this.marks.filter((m) => m.on.id === on.id);
  }
  day(): StudyDay {
    const startsAt = FOUR + Math.floor((this.now - FOUR) / DAY) * DAY;
    const day = new Date(startsAt).toISOString().slice(0, 10);
    return { day, zone: 'UTC', startsAt, endsAt: startsAt + DAY };
  }
  cut(text: Ref): Cut | null {
    return this.cuts.get(text) ?? null;
  }
  of(kind: Target['kind']): Asked[] {
    return this.asked.filter((a) => a.on.kind === kind);
  }
}
