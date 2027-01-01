import { alternatives, drafts, type DraftPage } from '../drafts';
import { ownLinesBlock } from './coach';
import { chooseDraft, desk, protectedBook, shelf } from './desk';
import { both, el } from './dom';
import { dayInWords } from './stations';
import type { Page } from '../types';

/** Outside the editor. A preview never becomes desk.page or desk.reading. */
export const otherPages = el('div', { className: 'drafts', hidden: true });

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
    both('この日の別の書きかけ', 'Another draft of this day'),
  );
  return el('div', {}, button, body);
}

// Typing can reveal a formerly identical copy. Don't read every stored book
// or rebuild all the buttons on each keystroke. Use always checks the shelf.
let copies: DraftPage[] = [];
let visible: DraftPage[] = [];
export function showDrafts(unfinished: () => Page | null, editOnly = false): void {
  if (!editOnly) {
    try {
      copies = drafts(shelf);
    } catch {
      copies = [];
    }
  }
  const all = alternatives(copies, desk.book);
  if (editOnly && all.length === visible.length && all.every((d, i) => d === visible[i])) return;
  visible = all;
  const days: HTMLElement[] = [];
  let last = '';
  for (const choice of all) {
    const { day } = choice.page;
    if (last !== day) {
      last = day;
      const en = new Date(day + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      const date = el('time', { set: { dateTime: day } }, both(dayInWords(day), en));
      days.push(el('section', {}, el('h2', {}, date)));
    }
    days.at(-1)!.append(row(choice, unfinished));
  }
  otherPages.hidden = days.length === 0;
  otherPages.replaceChildren(...days);
}
