import { isPoint } from './points';
import type { Branch, Level, Mend, Part } from './types';

export interface Choice extends Branch {
  level: Level;
  /** where this one leads */
  then: Branch[];
}

export interface Branches {
  question: { ja: string; en: string } | null;
  mend: Mend | null;
  choices: Choice[];
}

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const PAUSE = /[、。！？「」・\s]/u;
const LONGEST = 40;

const hira = (s: string): string =>
  s.replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const KANJI = '\\p{Script=Han}々〆0-9０-９';
const RUN = new RegExp(`([${KANJI}]+)(?:\\[([ぁ-ゖー]{1,16})\\])?|[^${KANJI}]+`, 'gu');

/**
 * Reads 午後[ごご]、友達[ともだち]と. Each reading stands behind its own kanji, because it can't be
 * told from a whole sentence's reading which part of it belongs to which. A stretch without a
 * reading of its own stays without one: no reading is better than a wrong one.
 */
export function marked(text: string): Part[] | null {
  const parts = [...text.matchAll(RUN)].map(([all, kanji, kana], i, runs): Part => {
    if (kanji === undefined) return { ja: all, kana: all };
    // お茶[おちゃ]: the reading takes in the お before it, so it isn't that of 茶
    const before = runs[i - 1]?.[0].at(-1) ?? '';
    const over = 'おご'.includes(before) && before !== '' && kana?.startsWith(before);
    return { ja: kanji, kana: kana === undefined || over ? kanji : kana };
  });
  parts.forEach((_, i) => shareOut(parts, i));
  return parts.some((p) => /[[\]]/u.test(p.ja)) ? null : parts;
}

/** 買い物[かいもの]: the reading of the whole word, given at its end. Each kanji gets its share, or none does. */
function shareOut(parts: Part[], i: number): void {
  const [ahead, first, mid, last] = [parts[i - 3], parts[i - 2], parts[i - 1], parts[i]];
  if (!first || !mid || !last || last.ja === last.kana || mid.ja !== mid.kana) return;
  if (first.ja !== first.kana || !new RegExp(`^[${KANJI}]`, 'u').test(first.ja)) return;
  const o = ahead?.ja.at(-1) ?? '';
  const kana =
    'おご'.includes(o) && last.kana.startsWith(o) ? last.kana.slice(o.length) : last.kana;
  const at = kana.indexOf(hira(mid.ja), 1);
  if (at < 0 || at + mid.ja.length >= kana.length) return;
  const one = at === kana.lastIndexOf(hira(mid.ja), kana.length - mid.ja.length - 1);
  parts[i - 2] = { ja: first.ja, kana: one ? kana.slice(0, at) : first.ja };
  parts[i] = { ja: last.ja, kana: one ? kana.slice(at + mid.ja.length) : last.ja };
}

const written = (parts: Part[]): string => parts.map((p) => p.ja).join('');

/** One word with its reading: the reading is that of the whole, so it's only given to a single stretch. */
export function word(ja: string, reading: string, en: string): Branch {
  const parts = marked(ja) ?? [{ ja, kana: ja }];
  const [only] = parts;
  if (parts.length === 1 && only && reading !== '')
    return { ja, en, parts: [{ ja, kana: hira(reading) }] };
  return { ja, en, parts };
}

/** Without its first `n` letters. A stretch that is cut through loses its reading. */
function from(parts: Part[], n: number): Part[] {
  const out: Part[] = [];
  let skip = n;
  for (const p of parts) {
    const ja = p.ja.slice(skip);
    if (ja !== '') out.push(skip === 0 ? p : { ja, kana: ja });
    skip = Math.max(0, skip - p.ja.length);
  }
  return out;
}

/**
 * What is still to come of a piece after what has been typed of it, or null when something else
 * was typed. Kana that isn't converted yet counts, and so does the letter of a half-typed kana.
 */
export function rest(p: Branch, typed: string): string | null {
  const all = p.parts;
  const after = (i: number): string => written(all.slice(i));
  const follow = (i: number, t: string): string | null => {
    if (t === '') return after(i);
    const part = all[i];
    if (!part) return null;
    for (const form of [part.ja, part.kana]) {
      const f = hira(form);
      if (t.startsWith(f)) {
        const on = follow(i + 1, t.slice(f.length));
        if (on !== null) return on;
      } else if (f.startsWith(t)) return form.slice(t.length) + after(i + 1);
    }
    return null;
  };
  const whole = follow(0, hira(typed));
  if (whole !== null) return whole;
  const kana = typed.replace(/[a-zａ-ｚ]{1,3}$/iu, '');
  return kana === typed ? null : (follow(0, hira(kana))?.slice(1) ?? null);
}

/** What stands on the page after the last full stop. */
export const unfinished = (page: string): string => /[^。！？!?\n]*$/u.exec(page)?.[0] ?? '';

function piece(page: string, text: string, en: string): Branch | null {
  let parts = marked(text.trim().replace(/を、$/u, 'を'));
  if (parts === null) return null;
  // the model may begin with what already stands there
  const open = unfinished(page).trim();
  if (open !== '' && written(parts).startsWith(open)) parts = from(parts, open.length);
  const p = { ja: written(parts), parts, en: en.trim() };
  const fits = JAPANESE.test(p.ja) && p.ja.length <= LONGEST && p.en !== '' && p.en.length <= 140;
  return fits && !page.endsWith(p.ja) ? p : null;
}

const spoken = (b: Branch): string =>
  hira(b.parts.map((p) => p.kana).join('')).replaceAll(new RegExp(PAUSE, 'gu'), '');

/** 味噌汁 and みそ汁 are one choice, not two. */
export const sameWords = (a: Branch, b: Branch): boolean =>
  a.ja === b.ja || spoken(a) === spoken(b);

/**
 * The model's lines, as many as have come in. What doesn't hold is left out line by line, so that
 * a choice can stand on the page while the next one is still being written.
 */
export function passBranches(raw: string, page: string, done: boolean): Branches {
  const out: Branches = { question: null, mend: null, choices: [] };
  const lines = raw.split('\n');
  if (!done) lines.pop();
  /** by its number in the answer, also when it was left out */
  const numbered: (Choice | null)[] = [];
  for (const line of lines) {
    const [head = '', a = '', b = '', c = '', d = ''] = line.trim().split('|');
    if (head === '?' && JAPANESE.test(a) && a.length <= 60 && b !== '' && b.length <= 140)
      out.question ??= { ja: a.trim(), en: b.trim() };
    if (head === '!' && a !== '' && a !== b && page.includes(a) && JAPANESE.test(b) && d !== '')
      out.mend ??= {
        quote: a,
        better: b.slice(0, LONGEST),
        point: isPoint(c) ? c : 'other',
        why: d.trim().slice(0, 200),
      };
    if (head === '1' || head === '2' || head === '3') {
      const p = piece(page, a, b);
      const twice = p !== null && out.choices.some((x) => sameWords(x, p));
      const choice = p && !twice ? { ...p, level: Number(head) as Level, then: [] } : null;
      numbered.push(choice);
      if (choice) out.choices.push(choice);
    }
    const of = /^>\s*(\d)$/u.exec(head);
    const parent = of ? numbered[Number(of[1]) - 1] : null;
    const next = parent ? piece(page + parent.ja, a, b) : null;
    if (parent && next && parent.then.length < 3 && !parent.then.some((x) => x.ja === next.ja))
      parent.then.push(next);
  }
  return out;
}

/** The last place where the words stand, since that is where the writing is going on. */
export function putRight(page: string, m: Mend): { text: string; at: number } | null {
  const at = page.lastIndexOf(m.quote);
  if (at < 0) return null;
  return { text: page.slice(0, at) + m.better + page.slice(at + m.quote.length), at };
}
