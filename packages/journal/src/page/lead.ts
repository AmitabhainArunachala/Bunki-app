import { beginLead } from './choose';
import { desk, draw, keep } from './desk';
import { both, el } from './dom';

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
            draw();
            if (led) beginLead();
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
