import { isPoint } from './points';
import type { Level, Mend } from './types';

/** A stretch of a sentence that can come next. */
export interface Branch {
  ja: string;
  /** the whole piece in kana, or empty when it didn't fit the piece */
  reading: string;
  en: string;
}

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
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー、。！？「」・\s]+$/u;
const PAUSE = /[、。！？「」・\s]/u;
const LONGEST = 40;

const hira = (s: string): string =>
  s.replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export interface Part {
  ja: string;
  /** how it's typed before it's converted */
  kana: string;
}

/** The piece cut where kanji and kana meet, each kanji stretch with its own reading. */
export function parts(p: Branch): Part[] {
  const runs = p.ja.match(/[\p{Script=Han}々〆0-9０-９]+|[^\p{Script=Han}々〆0-9０-９]+/gu) ?? [];
  const read = hira(p.reading).replace(new RegExp(PAUSE, 'gu'), '');
  const pattern = runs.map((run) => {
    if (/^[\p{Script=Han}々〆0-9０-９]/u.test(run)) return '(.+?)';
    const letters = [...hira(run)].filter((c) => !PAUSE.test(c)).join('');
    return `(${letters.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')})`;
  });
  const found = read === '' ? null : new RegExp(`^${pattern.join('')}$`, 'u').exec(read);
  return runs.map((ja, i) => ({
    ja,
    kana: found && /^[\p{Script=Han}々〆0-9０-９]/u.test(ja) ? (found[i + 1] ?? ja) : ja,
  }));
}

/**
 * What is still to come of a piece after what has been typed of it, or null when something else
 * was typed. Kana that isn't converted yet counts, and so does the letter of a half-typed kana.
 */
export function rest(p: Branch, typed: string): string | null {
  const all = parts(p);
  const from = (i: number): string =>
    all
      .slice(i)
      .map((x) => x.ja)
      .join('');
  const follow = (i: number, t: string): string | null => {
    if (t === '') return from(i);
    const part = all[i];
    if (!part) return null;
    for (const form of [part.ja, part.kana]) {
      const f = hira(form);
      if (t.startsWith(f)) {
        const on = follow(i + 1, t.slice(f.length));
        if (on !== null) return on;
      } else if (f.startsWith(t)) return form.slice(t.length) + from(i + 1);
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

function piece(page: string, ja: string, reading: string, en: string): Branch | null {
  const p = {
    ja: ja.trim().replace(/を、$/u, 'を'),
    reading: KANA.test(reading) ? reading.trim() : '',
    en: en.trim(),
  };
  // the model may begin with what already stands there
  const open = unfinished(page).trim();
  if (open !== '' && p.ja.startsWith(open)) {
    p.ja = p.ja.slice(open.length);
    p.reading = '';
  }
  const fits = JAPANESE.test(p.ja) && p.ja.length <= LONGEST && p.en !== '' && p.en.length <= 140;
  return fits && !page.endsWith(p.ja) ? p : null;
}

/** 味噌汁 and みそ汁 are one choice, not two. */
export const sameWords = (a: Branch, b: Branch): boolean =>
  a.ja === b.ja || (a.reading !== '' && a.reading === b.reading);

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
      const p = piece(page, a, b, c);
      const twice = p !== null && out.choices.some((x) => sameWords(x, p));
      const choice = p && !twice ? { ...p, level: Number(head) as Level, then: [] } : null;
      numbered.push(choice);
      if (choice) out.choices.push(choice);
    }
    const of = /^>\s*(\d)$/u.exec(head);
    const parent = of ? numbered[Number(of[1]) - 1] : null;
    const next = parent ? piece(page + parent.ja, a, b, c) : null;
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
