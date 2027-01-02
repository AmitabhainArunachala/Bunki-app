import type { Advice } from './advice';
import { changed } from './wall';
import { cleared, readAs, same, sentences } from './session';
import type { Book, From, Look, Page } from './types';

export interface PairStep {
  kind: 'pair';
  a: string;
  b: string;
}

export interface ChooseStep {
  kind: 'choose';
  before: string;
  options: string[];
  answer: string;
}

export interface OwnStep {
  kind: 'own';
  prompt: string;
  en: string;
  answer: string;
  token: string;
}

export interface Lesson {
  target: string;
  /** the pages its lines are quoted from; the last one is that of the line to be finished */
  from: From[];
  steps: [PairStep, ChooseStep, OwnStep];
}

const ALT_JOINT: Record<string, string> = {
  ので: 'から',
  のに: 'けど',
  けど: 'のに',
  たら: 'ば',
  ながら: 'て',
};

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

const cutAt = (line: string, token: string): { before: string; after: string } | null => {
  const at = line.indexOf(token);
  if (at < 0) return null;
  return { before: line.slice(0, at), after: line.slice(at) };
};

const cutOn = (line: string, anchor: string, token: string) => {
  const at = line.indexOf(anchor);
  const off = anchor.indexOf(token);
  if (at < 0 || off < 0) return cutAt(line, token);
  return { before: line.slice(0, at + off), after: line.slice(at + off) };
};

const otherOptions = (answer: string, alt: string): [string, string] => {
  const other = alt && alt !== answer ? alt : `${answer}から。`;
  return [answer, other];
};

/**
 * Three small steps out of the writer's own sentences: two lines that differ in the one thing,
 * how a line goes on, and one ending written alone. Made without asking anybody, and only from
 * pages that are cleared.
 */
export function makeLesson(book: Book, page: Page, adv: Advice): Lesson | null {
  if (!cleared(page)) return null;
  const pages = [page, ...book.pages.filter((p) => p.id !== page.id && cleared(p))];
  if (adv.target.startsWith('joint:')) {
    const token = adv.target.slice('joint:'.length);
    if (!token) return null;
    // each line once, with the first page it stands on
    const lines = new Map<string, From>();
    const add = (p: Page, said: string[]): void => {
      for (const s of said) if (s.includes(token) && !lines.has(s)) lines.set(s, readAs(p));
    };
    for (const p of pages) add(p, sentences(p.text));
    add(
      page,
      page.pieces.map((p) => p.put),
    );
    const [first, second] = lines;
    if (!first) return null;
    const [full] = first;
    const cut = cutAt(full, token)!;
    const altJoint = ALT_JOINT[token] ?? (token === 'で' ? 'に' : 'ので');
    const altAfter = `${altJoint}${cut.after.slice(token.length)}`;
    const [otherLine, from] = second ?? first;
    const ownCut = cutAt(otherLine, token) ?? cut;
    const pairB =
      token === 'ので'
        ? full.replace('なので', 'だから').replace('ので', 'から')
        : full.replace(token, altJoint);
    return {
      target: adv.target,
      from: [first[1], from],
      steps: [
        { kind: 'pair', a: full, b: pairB },
        {
          kind: 'choose',
          before: cut.before,
          options: otherOptions(cut.after, altAfter),
          answer: cut.after,
        },
        {
          kind: 'own',
          prompt: ownCut.before,
          en: `Finish it in Japanese with ${token}.`,
          answer: ownCut.after,
          token,
        },
      ],
    };
  }

  let source: { p: Page; l: Look } | null = null;
  for (const p of pages) {
    const l =
      p.looks.find((x) => x.point === adv.point && !x.stands) ??
      p.looks.find((x) => x.point === adv.point);
    if (l) {
      source = { p, l };
      break;
    }
  }
  if (!source) return null;
  const { p: sp, l } = source;
  const rawLine = sentenceRaw(sp, l.at, l.quote);
  const fixedLine = sentenceFixed(sp, l.at, l.quote, l.better);
  const token = changed(l.quote, l.better) || l.better;
  const cut = cutOn(fixedLine, l.better, token);
  if (!cut) return null;
  const oldBit = changed(l.better, l.quote) || l.quote;
  const alt = cut.after.startsWith(token) ? `${oldBit}${cut.after.slice(token.length)}` : '';
  return {
    target: adv.target,
    from: [readAs(sp)],
    steps: [
      { kind: 'pair', a: rawLine, b: fixedLine },
      {
        kind: 'choose',
        before: cut.before,
        options: otherOptions(cut.after, alt),
        answer: cut.after,
      },
      {
        kind: 'own',
        prompt: cut.before,
        en: `Finish it in Japanese with ${token}.`,
        answer: cut.after,
        token,
      },
    ],
  };
}

function sentenceRaw(page: Page, at: number, quote: string): string {
  const line = page.text;
  const start =
    Math.max(
      line.lastIndexOf('。', at - 1),
      line.lastIndexOf('！', at - 1),
      line.lastIndexOf('\n', at - 1),
    ) + 1;
  const endM = /[。！？\n]/u.exec(line.slice(at));
  const end = endM ? at + endM.index + 1 : line.length;
  return line.slice(start, end) || quote;
}

function sentenceFixed(page: Page, at: number, quote: string, better: string): string {
  const raw = sentenceRaw(page, at, quote);
  const i = raw.indexOf(quote);
  return i < 0 ? raw : raw.slice(0, i) + better + raw.slice(i + quote.length);
}

export const acceptChoose = (step: ChooseStep, picked: string): boolean =>
  same(picked, step.answer);

/** Written alone in Japanese and carrying the point of the lesson. */
export const acceptOwn = (step: OwnStep, text: string): boolean => {
  const t = text.trim();
  return JAPANESE.test(t) && t.includes(step.token) && t.length >= step.token.length + 1;
};

export const ownLineOf = (step: OwnStep, text: string): string => {
  const t = text.trim();
  return t.startsWith(step.prompt) || step.prompt === '' ? t : `${step.prompt}${t}`;
};
