/** The language desk's own words. It stands beside the rings: it reads the shared records and nothing of screens. */
import type { Card, ItemId, Place, Ref, Words } from '../core/types';

/** The order of work (part 5, point 6). */
export const QUEUES = ['tonight', 'n2', 'beginner-1500', 'rest'] as const;
export type Queue = (typeof QUEUES)[number];

/** One line the desk looks at: something written, and the reading shown above it. */
export interface DeskLine {
  id: string;
  written: string;
  shown: string;
  context?: string;
  queue: Queue;
  kind?: 'plain' | 'name' | 'classical';
  place?: Place;
}
export interface Batch {
  id: string;
  lines: DeskLine[];
}

/** A known mistake with the right answer beside it. Once mended, it can't come back. */
export interface Slip {
  id: string;
  written: string;
  shown: string;
  right: string;
  alsoRight?: string[];
  rule: string;
  source: 'ticket-0.3-08' | 'reading-overrides';
  note: string;
}

export type Says =
  { says: 'right' } | { says: 'wrong'; right?: string } | { says: 'unsure'; why?: string };
export type RuleSays = Says | { says: 'silent' };

export interface Rule {
  id: string;
  what: Words;
  /** null: this rule has nothing to say about the line */
  judge(line: DeskLine): Says | null;
}

/** All a checker is given. Not the other checker's answer, not whether the line was planted. */
export interface CheckerQuestion {
  written: string;
  shown: string;
  context?: string;
}
export interface Checker {
  id: string;
  family: string;
  check(question: CheckerQuestion): Promise<Says>;
}

export interface Views {
  rules: RuleSays;
  first: Says;
  second: Says;
}

/** Who stands behind a line that went in. */
export type Mark = { by: 'person'; name: string; date: string } | { by: 'machine' };
export const MARK_WORDS: Record<Mark['by'], Words> = {
  person: { en: 'checked and signed', ja: '確認・署名済み' },
  machine: { en: 'checked by machine', ja: '機械による確認' },
};
export const HELD_WORDS: Words = {
  en: 'held back until a person has looked',
  ja: '人が確認するまで保留',
};

export interface Person {
  name: string;
  /** how many of the agreed lines the person looks at, out of every hundred */
  sample: number;
  settle(line: DeskLine, views: Views): Promise<{ right: string } | { hold: string }>;
}

export type Outcome =
  | { line: string; state: 'in'; mark: Mark }
  | { line: string; state: 'mended'; was: string; right: string; mark: Mark }
  | {
      line: string;
      state: 'held';
      why: 'checkers-differ' | 'rule-unsure' | 'person-holds';
      views: Views;
    };

export interface BatchResult {
  batch: string;
  outcomes: Outcome[];
  counts: { in: number; mended: number; held: number };
  /** the planted faults: how many there were, how many were caught, and the share that got through */
  planted: { total: number; found: number; through: number; share: number };
  signature: Mark;
  sampled: string[];
  /** every mended line, as an example for the rules */
  learned: Slip[];
}

/** A correction of ours is one of three kinds, and whoever makes it says which (contracts, section 6). */
export type CorrectionKind = 'clearer' | 'invalid' | 'another';
export interface Correction {
  kind: CorrectionKind;
  item: ItemId;
  /** the old version, and the new one it points to */
  from: Ref;
  to: Ref;
  by: Mark;
  /** only for `another`: the new item that starts fresh */
  newItem?: ItemId;
}
export interface CardAfter {
  old: Card;
  fresh: Card | null;
  question: 'same' | 'withdrawn' | 'new';
  date: 'stays' | 'frozen' | 'fresh';
  /** the shared Card has no place for this yet; the desk says it here */
  frozen: boolean;
  oldCanBeRead: boolean;
  pointer: { from: Ref; to: Ref };
  says: Words;
}
