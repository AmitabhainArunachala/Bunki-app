import type { LearnerCard, Line } from '../core/types';

/** Looks a gap up in the record. `null` means it can't be filled. */
export type Fill = (name: string, key: string) => string | null;

const GAP = /\{([a-z_]+):([^{}]+)\}/g;
const DIGIT = /[0-9０-９]/;
/** nobody says this, ever */
const NEVER = ['日本語上手', 'Your Japanese is so good'];

/** Fills every gap of a text. A text whose gap can't be filled isn't shown: `null`. */
export function fillGaps(text: string, fill: Fill): string | null {
  let open = false;
  const out = text.replace(GAP, (_all, name: string, key: string) => {
    const value = fill(name, key);
    if (value === null) open = true;
    return value ?? '';
  });
  return open ? null : out;
}

/** True when a number stands in the text outside a gap. Numbers come from the record, never from the mind. */
export function hasBareNumber(text: string): boolean {
  return DIGIT.test(text.replace(GAP, ''));
}

/** The wall for one line: no number of its own, every gap filled, nothing we never say. `null` means it isn't shown. */
export function checkLine(line: Line, fill: Fill): Line | null {
  if (hasBareNumber(line.en) || hasBareNumber(line.ja)) return null;
  if (NEVER.some((no) => line.en.includes(no) || line.ja.includes(no))) return null;
  const en = fillGaps(line.en, fill);
  const ja = fillGaps(line.ja, fill);
  if (en === null || ja === null) return null;
  if (!line.guess) return { ...line, en, ja };
  return {
    ...line,
    en: `Maybe: ${en} (have this checked)`,
    ja: ja.startsWith('たぶん') ? ja : `たぶん、${ja}（要確認）`,
  };
}

/** The gaps the learner's card can fill: `{times:<target id>}` and `{due:today}`. */
export function fillFromCard(card: LearnerCard): Fill {
  return (name, key) => {
    if (name === 'due' && key === 'today') return String(card.due.today);
    if (name === 'times') {
      const lines = [...card.hot, ...card.pairs, ...card.hand];
      const hit = lines.find((line) => line.on.id === key);
      return hit ? String(hit.times) : null;
    }
    return null;
  };
}
