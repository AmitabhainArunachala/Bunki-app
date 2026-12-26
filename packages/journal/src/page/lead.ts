import { waiting } from '../record';
import { opener, ownLead } from '../steps';
import type { Level } from '../types';
import { passLead } from '../wall';
import { desk, draw, keep, keepPage, now } from './desk';
import { both, el } from './dom';
import { say } from './line';

/** The next step. The first one is our own, so that it's there at once. */
export async function nextStep(): Promise<void> {
  const { page, book } = desk;
  if (page.text.trim() === '' && page.asked.length === 0)
    desk.lead = opener(book.pages.length, book.level);
  else {
    desk.busy = 'lead';
    draw();
    const weave = waiting(book, now().day)[0]?.point ?? null;
    const raw = await say({
      kind: 'lead',
      page: page.text,
      asked: page.asked,
      level: book.level,
      weave,
    });
    desk.lead = (raw === null ? null : passLead(raw)) ?? ownLead(page.asked, book.level);
    desk.busy = null;
  }
  keepPage({ ...desk.page, asked: [...desk.page.asked, desk.lead.ja] });
  draw();
}

function setLevel(to: number): void {
  if (to < 1 || to > 3) return;
  keep({ ...desk.book, level: to as Level });
  desk.lead = ownLead(desk.page.asked, desk.book.level);
  keepPage({ ...desk.page, asked: [...desk.page.asked, desk.lead.ja] });
  draw();
}

/** Two ways in, always side by side. Whatever is written goes onto the same page. */
export function ways(): HTMLElement {
  const way = (led: boolean, ja: string, en: string): HTMLElement =>
    el(
      'button',
      {
        className: desk.book.led === led ? 'on' : '',
        attr: { role: 'radio', 'aria-checked': String(desk.book.led === led) },
        on: {
          click: () => {
            keep({ ...desk.book, led });
            if (led && desk.lead === null) void nextStep();
            else draw();
            document.querySelector<HTMLElement>('#page')?.focus();
          },
        },
      },
      both(ja, en),
    );
  return el(
    'div',
    { className: 'ways', attr: { role: 'radiogroup', 'aria-label': 'How to write' } },
    way(true, 'いっしょに書く', 'Lead me, step by step'),
    way(false, '自由に書く', 'Write freely'),
  );
}

export function leadCard(area: HTMLTextAreaElement): HTMLElement | null {
  const l = desk.lead;
  // one thing at a time: what has come back goes first
  if (!desk.book.led || desk.drill || (!l && desk.busy !== 'lead')) return null;
  if (!l || desk.busy === 'lead')
    return el(
      'section',
      { className: 'lead', attr: { role: 'status' } },
      both('考えています……', 'Thinking of the next step'),
    );
  const put = (words: string): void => {
    const gap = area.value === '' || /[\s。！？」]$/u.test(area.value) ? '' : '。';
    area.value += (words === l.start ? gap : '') + words;
    area.dispatchEvent(new Event('input'));
    area.focus();
  };
  const level = desk.book.level;
  const words = el('div', { className: 'help' });
  if (l.start)
    words.append(
      el(
        'button',
        { on: { click: () => put(l.start) }, attr: { 'aria-label': `Begin with ${l.start}` } },
        el('b', { lang: 'ja' }, `${l.start}……`),
        el('small', {}, 'begin like this'),
      ),
    );
  for (const w of l.words)
    words.append(
      el(
        'button',
        { on: { click: () => put(w.ja) } },
        /\p{Script=Han}/u.test(w.ja)
          ? el('ruby', { lang: 'ja' }, w.ja, el('rt', {}, w.reading))
          : el('b', { lang: 'ja' }, w.ja),
        el('small', {}, w.en),
      ),
    );
  return el(
    'section',
    { className: 'lead', attr: { 'aria-live': 'polite' } },
    el('p', { className: 'ask' }, both(l.ja, l.en)),
    words,
    el(
      'div',
      { className: 'turns' },
      el(
        'button',
        { set: { disabled: level === 1 }, on: { click: () => setLevel(level - 1) } },
        both('やさしく', 'Easier'),
      ),
      el(
        'button',
        { set: { disabled: level === 3 }, on: { click: () => setLevel(level + 1) } },
        both('むずかしく', 'Harder'),
      ),
      el(
        'button',
        { className: 'go', on: { click: () => void nextStep() } },
        both('次の一歩', 'Next step'),
      ),
    ),
  );
}
