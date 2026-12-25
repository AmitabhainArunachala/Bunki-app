import type { Missing, Reply, Slip } from './types';

/**
 * The wall between the model and the page. What the model sends is a proposal. A quotation that
 * doesn't stand letter for letter in the learner's page is thrown away with all that rests on it.
 */
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const LONGEST = { quote: 120, better: 160, hint: 200, why: 300, word: 60 };
/** Stands in for a hint that gives the answer away. The correction itself is not lost. */
export const PLAIN_HINT = 'ここをもう一度読んでみてください。どこを変えますか。';
const MOST_SLIPS = 10;
const MOST_WORDS = 12;

export interface Passed {
  reply: Reply;
  /** counted, never shown */
  struck: number;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function text(from: Record<string, unknown>, key: string, longest: number): string | null {
  const v = from[key];
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s.length > 0 && s.length <= longest ? s : null;
}

function list(from: Record<string, unknown>, key: string): unknown[] {
  const v = from[key];
  return Array.isArray(v) ? v : [];
}

/** The first whole JSON object in what came back, or null. */
export function read(raw: string): Record<string, unknown> | null {
  const from = raw.indexOf('{');
  const to = raw.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  try {
    const v: unknown = JSON.parse(raw.slice(from, to + 1));
    return isObject(v) ? v : null;
  } catch {
    return null;
  }
}

/** The words that differ, once what both have in common at either end is taken away. */
export function changed(quote: string, better: string): string {
  let a = 0;
  while (a < quote.length && a < better.length && quote[a] === better[a]) a += 1;
  let b = 0;
  while (
    b < quote.length - a &&
    b < better.length - a &&
    quote[quote.length - 1 - b] === better[better.length - 1 - b]
  )
    b += 1;
  return better.slice(a, better.length - b);
}

/**
 * Does the hint give the answer away? Short endings stand in many a harmless question (使いますか
 * holds います), so three letters count only when the hint quotes them.
 */
function tells(hint: string, answer: string): boolean {
  if (answer.length >= 4) return hint.includes(answer);
  return answer.length === 3 && new RegExp(`[「『]〜?${answer}[」』]`, 'u').test(hint);
}

function slip(page: string, v: unknown): Slip | null {
  if (!isObject(v)) return null;
  const quote = text(v, 'quote', LONGEST.quote);
  const better = text(v, 'better', LONGEST.better);
  const hint = text(v, 'hint', LONGEST.hint);
  const why = text(v, 'why', LONGEST.why);
  if (!quote || !better || !hint || !why) return null;
  if (!page.includes(quote) || quote === better || !JAPANESE.test(better)) return null;
  const told = tells(hint, better) || tells(hint, changed(quote, better));
  return { quote, better, hint: told ? PLAIN_HINT : hint, why };
}

function missing(page: string, v: unknown): Missing | null {
  if (!isObject(v)) return null;
  const en = text(v, 'en', LONGEST.word);
  const ja = text(v, 'ja', LONGEST.word);
  const reading = text(v, 'reading', LONGEST.word);
  if (!en || !ja || !reading) return null;
  if (!page.includes(en) || JAPANESE.test(en) || !JAPANESE.test(ja)) return null;
  return { en, ja, reading };
}

export function pass(page: string, raw: string): Passed | null {
  const v = read(raw);
  if (!v) return null;
  let struck = 0;
  const slips: Slip[] = [];
  const taken: [number, number][] = [];
  for (const one of list(v, 'slips')) {
    const s = slip(page, one);
    const at = s ? page.indexOf(s.quote) : -1;
    const clear = s !== null && taken.every(([a, b]) => at + s.quote.length <= a || at >= b);
    if (s && clear && slips.length < MOST_SLIPS) {
      slips.push(s);
      taken.push([at, at + s.quote.length]);
    } else struck += 1;
  }
  const words: Missing[] = [];
  for (const one of list(v, 'missing')) {
    const m = missing(page, one);
    if (m && words.length < MOST_WORDS && words.every((w) => w.en !== m.en)) words.push(m);
    else struck += 1;
  }
  const care = v['care'] === true;
  return { reply: { slips: care ? [] : slips, missing: care ? [] : words, care }, struck };
}
