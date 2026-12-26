import { isPoint, named, type PointId } from './points';
import { HOLE, type Drill } from './record';
import type { Form, Missing, Reply, Slip, Verdict } from './types';

/**
 * The wall between the model and the page. What the model sends is a proposal. A quotation that
 * doesn't stand letter for letter in the learner's page is thrown away with all that rests on it.
 */
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const LONGEST = { quote: 120, better: 160, hint: 200, why: 300, word: 60 };
/** Stands in for a hint that gives the answer away. The correction itself is not lost. */
export const PLAIN_HINT = 'ここをもう一度読んでみてください。どこを変えますか。';
export const PLAIN_HINT_EN = 'Read this bit once more. What would you change?';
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
  const answer = changed(quote, better);
  const told = (h: string): boolean => tells(h, better) || tells(h, answer);
  const en = text(v, 'hintEn', LONGEST.hint);
  return {
    quote,
    better,
    hint: told(hint) ? PLAIN_HINT : hint,
    hintEn: en === null || told(en) ? PLAIN_HINT_EN : en,
    why,
    point: isPoint(v['point']) ? v['point'] : 'other',
  };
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

/** One step for somebody who wants to be led: a question, a start to write on from, and a few words. */
export interface Lead {
  ja: string;
  en: string;
  start: string;
  words: Missing[];
}

export function passLead(raw: string): Lead | null {
  const v = read(raw);
  const ja = v && text(v, 'ja', 60);
  const en = v && text(v, 'en', 140);
  if (!v || !ja || !en || !JAPANESE.test(ja)) return null;
  const start = text(v, 'start', 40) ?? '';
  const words: Missing[] = [];
  for (const w of list(v, 'words').slice(0, 3)) {
    if (!isObject(w)) continue;
    const [jw, reading, ew] = [text(w, 'ja', 20), text(w, 'reading', 30), text(w, 'en', 40)];
    if (jw && reading && ew && JAPANESE.test(jw)) words.push({ ja: jw, reading, en: ew });
  }
  return { ja, en, start: JAPANESE.test(start) ? start : '', words };
}

/** An exercise out of the model's hand. What can't be solved or gives itself away never reaches the page. */
export function passDrill(raw: string, as: Form, point: PointId): Drill | null {
  const v = read(raw);
  if (!v) return null;
  const en = text(v, 'en', 200);
  const why = text(v, 'why', LONGEST.why) ?? named(point).rule;
  if (!en) return null;
  const base = { as, en, why, mine: false };
  if (as === 'own') {
    const line = text(v, 'line', 60);
    return line && JAPANESE.test(line) ? { ...base, line, answer: '', others: [] } : null;
  }
  const answer = text(v, 'answer', LONGEST.better);
  if (!answer || !JAPANESE.test(answer)) return null;
  const others = list(v, 'others')
    .filter((o): o is string => typeof o === 'string' && o.length <= LONGEST.better)
    .slice(0, 5);
  if (as === 'turn') return { ...base, line: '', answer, others };
  const line = text(v, 'line', LONGEST.better)?.replace(/[＿_]+/gu, HOLE) ?? '';
  if (!JAPANESE.test(line)) return null;
  const holes = line.split(HOLE).length - 1;
  if (as === 'gap')
    return holes === 1 && answer.length <= 12 ? { ...base, line, answer, others } : null;
  if (as === 'mend')
    return holes === 0 && line !== answer ? { ...base, line, answer, others } : null;
  return null;
}

export function passVerdict(raw: string): Verdict | null {
  const v = read(raw);
  if (typeof v?.['fits'] !== 'boolean' || typeof v['why'] !== 'string') return null;
  return { fits: v['fits'], why: v['why'].trim().slice(0, LONGEST.why) };
}
