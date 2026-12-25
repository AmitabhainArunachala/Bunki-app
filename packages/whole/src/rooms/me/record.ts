import type { Id, Words } from '../../core/types';

export type After = 'week' | 'month' | 'quarter';

/** Of the words asked again after that long: how many, and how many were still known. */
export interface Kept {
  after: After;
  asked: number;
  held: number;
}

export interface Setting {
  id: Id;
  name: Words;
  value: string;
  choices: readonly string[];
}

export interface Exported {
  name: string;
  notes: number;
  bytes: number;
}

/** What Me reads and the two things it can ask for. The shell hands it over; the room keeps nothing itself. */
export interface MeReads {
  known(): { eye: number; ear: number };
  kept(): readonly Kept[];
  settings(): readonly Setting[];
  choose(id: Id, value: string): void;
  exportAll(): Promise<Exported>;
}

export const MAX_SETTINGS = 5;

const AFTER: Record<After, Words> = {
  week: { en: 'After a week', ja: '一週間後' },
  month: { en: 'After a month', ja: '一か月後' },
  quarter: { en: 'After three months', ja: '三か月後' },
};
export const SPANS: readonly After[] = ['week', 'month', 'quarter'];

/** Counts, never a percentage: where nothing was asked there is nothing to divide. */
export function keptLine(after: After, kept?: Kept): string {
  const { en, ja } = AFTER[after];
  if (!kept || kept.asked <= 0) return `${en}: not asked yet · ${ja}: まだ聞かれていません`;
  const held = Math.max(0, Math.min(kept.held, kept.asked));
  return `${en}: ${held} of ${kept.asked} still known · ${ja}: ${kept.asked}語中${held}語を覚えていた`;
}
