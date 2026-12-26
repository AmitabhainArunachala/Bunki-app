import { leaveHalf } from '../came';
import { beginLead, leaveTree } from './choose';
import { desk, draw, keep, keepPage } from './desk';
import { both, el } from './dom';

/**
 * Two halves, always side by side: led, with the choices to lean on, and alone, where nothing
 * helps until the page is written. Both go onto the same page, and each sentence remembers which.
 */
export function ways(): HTMLElement {
  const way = (led: boolean, ja: string, en: string): HTMLElement =>
    el(
      'button',
      {
        className: desk.book.led === led ? 'on' : '',
        attr: { role: 'radio', 'aria-checked': String(desk.book.led === led) },
        on: {
          click: () => {
            if (desk.book.led === led) return;
            keepPage(leaveHalf(desk.page, desk.book.led ? 'led' : 'alone'));
            if (!led) leaveTree();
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
    way(false, '修行', 'On my own. Help comes after'),
  );
}
