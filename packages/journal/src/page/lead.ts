import { leaveHalf } from '../came';
import { beginLead, leaveTree } from './choose';
import { desk, draw, isLed, keep, keepPage } from './desk';
import { both, el } from './dom';
import { helper } from './line';

/**
 * Two halves, always side by side: led, with the choices to lean on, and alone, where nothing
 * helps until the page is written. Both go onto the same page, and each sentence remembers which.
 */
export function ways(): HTMLElement {
  const way = (led: boolean, ja: string, en: string): HTMLElement =>
    el(
      'button',
      {
        className: isLed() === led ? 'on' : '',
        set: { disabled: led && !helper.here },
        attr: { role: 'radio', 'aria-checked': String(isLed() === led) },
        on: {
          click: () => {
            if (isLed() === led) return;
            keepPage(leaveHalf(desk.page, isLed() ? 'led' : 'alone'));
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
    way(true, 'いっしょに書く', helper.here ? 'Lead me, step by step' : 'Lead me: needs the Mac'),
    way(false, '修行', helper.here ? 'On my own. Help comes after' : 'On my own'),
  );
}
