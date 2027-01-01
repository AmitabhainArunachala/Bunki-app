import { from } from '../belongings';
import { alternatives, drafts, type DraftPage } from '../drafts';
import { ownLinesBlock } from './coach';
import { chooseDraft, desk, protectedBook, shelf } from './desk';
import { both, el } from './dom';
import { dayInWords, noDate } from './stations';
import { readableDay } from '../record';
import type { Note, Page } from '../types';

/** Outside the editor. A preview never becomes desk.page or desk.reading. */
export const otherPages = el('div', { className: 'drafts', hidden: true });

// A note points into the learner’s own text. No suggested wording or internal label belongs here.
function annotations(page: Page, notes: Note[]): HTMLElement[] {
  return notes.map((n) => {
    if ('text' in n && typeof n.text === 'string')
      return el('p', { className: 'own-line' }, n.text);
    const [start, end] = Array.isArray(n.place.range) ? n.place.range : [0, 0];
    const label =
      n.kind === 'written'
        ? both('書いた文', 'You wrote')
        : n.kind === 'judgment'
          ? n.says === 'stands'
            ? both('このままにしたところ', 'Kept as written')
            : both('直すところ', 'Marked for correction')
          : n.kind === 'encounter'
            ? both('練習したところ', 'Practised here')
            : both('練習の提案', 'Practice offered');
    return el('p', {}, label, el('span', { lang: 'ja' }, page.text.slice(start, end)));
  });
}

function row(choice: DraftPage, unfinished: () => Page | null): HTMLElement {
  const { page } = choice;
  const body = el('div', { className: 'draft-reading' });
  let expanded = false;
  let top = 0;
  const fold = (): void => {
    expanded = false;
    button.setAttribute('aria-expanded', 'false');
    body.replaceChildren();
    button.focus({ preventScroll: true });
    window.scrollTo({ top });
    button.scrollIntoView?.({ block: 'nearest' });
  };
  const open = (): void => {
    expanded = true;
    top = window.scrollY;
    const opened = desk.book;
    button.setAttribute('aria-expanded', 'true');
    const message = el('p', { attr: { role: 'status' } });
    const apply = (): void => {
      try {
        if (chooseDraft(choice, opened, unfinished())) return;
      } catch {
        // Nothing was replaced. Leave the preview and both writings where they are.
      }
      message.replaceChildren(
        both(
          '入れ替えられませんでした。どちらも残っています。もう一度お試しください。',
          'The page didn’t change. Both drafts are still here. Try again.',
        ),
      );
      use.replaceChildren(both('もう一度', 'Try again'));
    };
    const use = el(
      'button',
      { className: 'small', on: { click: apply } },
      both('こちらを使う', 'Use this one'),
    );
    const back = el('button', { className: 'plain', on: { click: fold } }, both('戻る', 'Back'));
    const tries = [...page.looks, ...page.more].flatMap((l) => [
      ...l.tries,
      ...(l.again ? [l.again.line] : []),
    ]);
    const text = el('div', { className: 'printed', lang: 'ja', set: { tabIndex: -1 } }, page.text);
    body.replaceChildren(
      text,
      ...annotations(page, choice.notes),
      ...tries.map((line) => el('p', { className: 'own-line', lang: 'ja' }, line)),
      ...[ownLinesBlock(page, protectedBook(desk.book))].filter((x) => x !== null),
      message,
      el('div', { className: 'foot' }, back, use),
    );
    text.focus({ preventScroll: true });
    text.scrollIntoView?.({ block: 'nearest' });
  };
  const button = el(
    'button',
    {
      className: 'draft-toggle',
      attr: { 'aria-expanded': 'false' },
      on: { click: () => (expanded ? fold() : open()) },
    },
    choice.extra
      ? both('このページのほかのメモと練習', 'More notes and practice for this page')
      : both('この日の別の書きかけ', 'Another draft of this day'),
  );
  return el('div', {}, button, body);
}

// Typing can reveal a formerly identical copy. Don't read every stored book
// or rebuild all the buttons on each keystroke. Use always checks the shelf.
let copies: DraftPage[] = [];
let visible: DraftPage[] = [];
let unread = false;
let annotated: Page | undefined;

export function showDrafts(unfinished: () => Page | null, editOnly = false): void {
  if (!editOnly) {
    unread = false;
    try {
      copies = drafts(shelf, () => {
        unread = true;
      });
      protectedBook(desk.book);
    } catch {
      unread = true;
      copies = [];
    }
  }
  const all = alternatives(copies, desk.book);
  const on = desk.reading ?? desk.page;
  const shown = copies.some(({ page }) => page.day === on.day && page.text === on.text)
    ? on
    : undefined;
  if (
    editOnly &&
    annotated === shown &&
    all.length === visible.length &&
    all.every((d, i) => d === visible[i])
  )
    return;
  visible = all;
  annotated = shown;
  const days: HTMLElement[] = [];
  if (shown) days.push(...annotations(shown, from(desk.book, shown).notes));
  if (unread)
    days.push(
      el(
        'p',
        { attr: { role: 'status' } },
        both(
          '一部の書きかけが読めませんが、そのまま残しています。',
          'Some writing could not be read, but it is still here.',
        ),
      ),
    );
  let last: string | undefined;
  for (const choice of all) {
    const { day } = choice.page;
    if (last !== day) {
      last = day;
      const date = readableDay(day)
        ? el(
            'time',
            { set: { dateTime: day } },
            both(
              dayInWords(day),
              new Date(day + 'T12:00:00').toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }),
            ),
          )
        : both(dayInWords(day), noDate);
      days.push(el('section', {}, el('h2', {}, date)));
    }
    days.at(-1)!.append(row(choice, unfinished));
  }
  otherPages.hidden = days.length === 0;
  otherPages.replaceChildren(...days);
}
