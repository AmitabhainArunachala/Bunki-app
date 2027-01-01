import { advice, lessonPutOffToday, noteOffer, type Advice } from '../advice';
import { acceptChoose, acceptOwn, makeLesson, ownLineOf, type Lesson } from '../lesson';
import * as s from '../session';
import type { Book, Page } from '../types';
import { desk, draw, keep, mayQuote, now, pageOf } from './desk';
import { both, el } from './dom';

interface Going {
  pageId: string;
  lesson: Lesson;
  step: 0 | 1 | 2;
  wrong: boolean;
  done: boolean;
  typed: string;
}
let going: Going | null = null;
/** What was typed in a lesson that had to end. It stays on that page, to be read, and goes nowhere. */
let left: { pageId: string; lines: string[] } | null = null;

/** What was tried on the page's corrections, in the writer's own words. No mark takes it away. */
export function besideBlock(p: Page): HTMLElement | null {
  const tried = [...p.looks, ...p.more].flatMap((l) => [...l.tries, l.again?.line ?? '']);
  const said = [...new Set(tried)].filter((x) => x.trim() !== '');
  return said.length === 0
    ? null
    : el(
        'details',
        { className: 'beside' },
        el('summary', {}, both('横に書いたこと', 'What you typed beside the page')),
        ...said.map((x) => el('p', { lang: 'ja' }, x)),
      );
}

export const ownLinesBlock = (p: Page, book: Book | null = desk.book): HTMLElement | null =>
  p.ownLines && p.ownLines.length > 0
    ? el(
        'section',
        { className: 'own-lines' },
        el('h2', {}, both('自分の文', 'Lines of your own')),
        ...p.ownLines.map((l) =>
          el('p', { className: 'own-line', lang: 'ja' }, ownPart(p, l, book)),
        ),
      )
    : null;

/** Of a line that goes on from another page only what was added, once that page may not be quoted. */
const ownPart = (p: Page, l: NonNullable<Page['ownLines']>[number], book: Book | null): string => {
  const { ja, from = p.id, seal, lent = 0 } = l;
  return from === p.id || (book && s.holds(book, [{ page: from, seal }])) ? ja : ja.slice(lent);
};

function lessonDoneCard(): HTMLElement {
  return el(
    'div',
    { className: 'lesson-card' },
    el('p', {}, both('あなたの一文が、下にあります。', 'Your own line stands below.')),
    el(
      'button',
      {
        className: 'quiet',
        set: { type: 'button' },
        on: {
          click: () => {
            going = null;
            draw();
          },
        },
      },
      both('とじる', 'Close'),
    ),
  );
}

function lessonCard(p: Page, adv: Advice, g: Going): HTMLElement {
  const [one, two, three] = g.lesson.steps;
  const card = el('div', { className: 'lesson-card' });
  if (g.step === 0) {
    card.append(
      el('p', {}, both('ひとつ違いの、二つです。', 'Two lines. One thing differs.')),
      el(
        'div',
        { className: 'pair-lines' },
        el('p', { lang: 'ja' }, one.a),
        el('p', { lang: 'ja' }, one.b),
      ),
      el(
        'button',
        {
          className: 'small',
          set: { type: 'button' },
          on: {
            click: () => {
              g.step = 1;
              draw();
            },
          },
        },
        both('次へ', 'Next'),
      ),
    );
  } else if (g.step === 1) {
    card.append(
      el('p', {}, both('どう続きますか。', 'How does it go on?')),
      el('p', { lang: 'ja' }, `${two.before}……`),
      el(
        'div',
        { className: 'foot' },
        ...two.options.map((opt) =>
          el(
            'button',
            {
              className: 'plain',
              set: { type: 'button' },
              lang: 'ja',
              on: {
                click: () => {
                  if (acceptChoose(two, opt)) {
                    g.step = 2;
                    g.wrong = false;
                  } else g.wrong = true;
                  draw();
                },
              },
            },
            opt,
          ),
        ),
      ),
    );
    if (g.wrong) card.append(el('p', { className: 'soft' }, both('もう一度。', 'Once more.')));
  } else {
    const input = el('input', {
      lang: 'ja',
      attr: { 'aria-label': 'Finish this line alone', autocomplete: 'off', spellcheck: 'false' },
      set: { maxLength: 160, value: g.typed },
      on: { input: () => (g.typed = input.value) },
    });
    desk.line = () => (input.value ? { ja: input.value, target: adv.target } : null);
    const { page, seal } = g.lesson.from.at(-1)!;
    card.append(
      el('p', {}, both('ひとつ、自分で終わらせてください。', 'Finish one line alone.')),
      el('p', { lang: 'ja' }, `${three.prompt}……`),
      el('p', { className: 'soft' }, three.en),
      el(
        'form',
        {
          className: 'lesson-own',
          on: {
            submit: (e) => {
              e.preventDefault();
              if (!acceptOwn(three, input.value)) return;
              const ja = ownLineOf(three, input.value);
              const fresh = pageOf(p.id) ?? p;
              const ownLines = fresh.ownLines ?? [];
              const line = { ja, target: adv.target, from: page, lent: three.prompt.length };
              const added = [...ownLines, { ...line, ...(seal !== undefined && { seal }) }];
              let next = ownLines.some((l) => l.ja === ja)
                ? desk.book
                : s.put(desk.book, { ...fresh, ownLines: added });
              const alreadyAlone = next.notes.some(
                (n) =>
                  n.kind === 'offer' &&
                  n.of === 'lesson' &&
                  n.event === 'alone' &&
                  n.pageId === p.id &&
                  n.target === adv.target,
              );
              if (!alreadyAlone)
                next = noteOffer(
                  next,
                  { of: 'lesson', target: adv.target, pageId: p.id, event: 'alone' },
                  now(),
                );
              keep(next);
              g.done = true;
              draw();
            },
          },
        },
        input,
        el('button', { className: 'small', set: { type: 'submit' } }, both('書いた', 'I wrote it')),
      ),
    );
  }
  return card;
}

/** No lesson or fragment from the old book goes on the restored page. */
export function leaveLesson(): void {
  going = null;
  left = null;
}

/** Under a lesson just done the next advice doesn't stand yet. */
export const isDone = (p: Page): boolean => going?.done === true && going.pageId === p.id;

/** One quiet line of advice on a finished page, with the small lesson under it. */
export function adviceCard(p: Page): HTMLElement | null {
  if (p.id !== desk.page.id) return null;
  const today = now().day;
  const adv = advice(desk.book, p, today);
  const card = el('section', { className: 'coach', attr: { 'aria-live': 'polite' } });
  if (isDone(p)) {
    card.append(lessonDoneCard());
    return card;
  }
  // an open lesson ends by itself as soon as one of its pages may not be quoted any more
  const { target, from } = going?.lesson ?? { from: [] };
  if (going?.pageId !== p.id || adv?.target !== target || !mayQuote(from)) {
    if (going?.typed.trim()) {
      const { pageId, typed } = going;
      left = { pageId, lines: [...(left?.pageId === pageId ? left.lines : []), typed] };
    }
    going = null;
  }
  const begun = left?.pageId === p.id ? left.lines : [];
  if (begun.length > 0)
    card.append(
      el('p', {}, both('書きかけの、あなたの文です。', 'The line you had begun.')),
      ...begun.map((line) => el('p', { className: 'own-line', lang: 'ja' }, line)),
    );
  if (!adv) return begun.length > 0 ? card : null;
  card.append(el('p', { className: 'advice' }, both(adv.ja, adv.en)));
  if (going) {
    card.append(lessonCard(p, adv, going));
    return card;
  }
  const lesson = makeLesson(desk.book, p, adv);
  if (!lesson) return card;
  const putOff = lessonPutOffToday(desk.book, today);
  const lessonDone =
    (p.ownLines ?? []).some((l) => l.target === adv.target) ||
    desk.book.notes.some(
      (n) =>
        n.kind === 'offer' &&
        n.of === 'lesson' &&
        n.event === 'alone' &&
        n.pageId === p.id &&
        n.target === adv.target,
    );
  if (putOff || lessonDone) return card;
  card.append(
    el(
      'div',
      { className: 'foot coach-offer' },
      el(
        'button',
        {
          className: 'small',
          set: { type: 'button' },
          on: {
            click: () => {
              keep(
                noteOffer(
                  desk.book,
                  { of: 'lesson', target: adv.target, pageId: p.id, event: 'taken' },
                  now(),
                ),
              );
              going = { pageId: p.id, lesson, step: 0, wrong: false, done: false, typed: '' };
              draw();
            },
          },
        },
        both('いま三分', 'Three minutes now'),
      ),
      el(
        'button',
        {
          className: 'quiet',
          set: { type: 'button' },
          on: {
            click: () => {
              going = null;
              keep(
                noteOffer(
                  desk.book,
                  { of: 'lesson', target: adv.target, pageId: p.id, event: 'put-off' },
                  now(),
                ),
              );
              draw();
            },
          },
        },
        both('あとで', 'Not now'),
      ),
    ),
  );
  return card;
}
