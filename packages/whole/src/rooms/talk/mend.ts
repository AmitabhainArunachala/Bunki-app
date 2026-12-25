/** One line to mend after a talk. A quotation that does not stand letter for letter in the learner's own line is thrown away (contracts, section 21). */
import type { Id, Proposal } from '../../core/types';

/** What the learner said or wrote, letter for letter. No model writes here. */
export interface OwnLine {
  id: Id;
  text: string;
}

export interface Mending {
  mend: { line: OwnLine; slip: Proposal } | null;
  /** what else stands; it goes on one page, not in the learner's way */
  rest: Proposal[];
  /** struck out and counted; nobody sees them */
  struck: number;
}

export function stands(own: OwnLine[], p: Proposal): OwnLine | null {
  const quotes = p.quotes ?? [];
  const holds = (text: string): boolean =>
    quotes.length > 0 && quotes.every((q) => q.length > 0 && text.includes(q));
  return own.find((l) => (!('line' in p) || l.id === p.line) && holds(l.text)) ?? null;
}

export function oneLineToMend(own: OwnLine[], proposals: Proposal[]): Mending {
  const kept: { line: OwnLine; slip: Proposal }[] = [];
  let struck = 0;
  for (const p of proposals) {
    const line = stands(own, p);
    if (line) kept.push({ line, slip: p });
    else struck += 1;
  }
  let best: { line: OwnLine; slip: Proposal } | null = null;
  const sure = (p: Proposal): number => p.signed.sure ?? 0;
  for (const k of kept) {
    if (k.slip.kind !== 'slip' || k.slip.better === undefined) continue;
    if (!best || sure(k.slip) > sure(best.slip)) best = k;
  }
  return {
    mend: best,
    rest: kept.filter((k) => k !== best).map((k) => k.slip),
    struck,
  };
}
