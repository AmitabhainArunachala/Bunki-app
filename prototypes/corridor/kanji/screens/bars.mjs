/** The three bars, drawn the same way wherever they stand. */
import { SKILLS } from '../contract.mjs';
import { h } from './dom.mjs';

export const SKILL_NAME = Object.freeze({ read: 'Read', know: 'Know', write: 'Write' });
const share = (n, total) => `${total ? (100 * n) / total : 0}%`;

/** `before` shows, under the new state, where the bars stood when a sitting began */
export function threeBars(bars, { before = null, numbers = true } = {}) {
  return h('dl', { class: 'bars' }, SKILLS.map((skill) => {
    const { light, full, total } = bars[skill];
    const met = light + full;
    const said = `${full} of ${total}${light ? `, and ${light} once` : ''}`;
    const was = before && before[skill].light + before[skill].full;
    return h('div', { class: 'bar' },
      h('dt', {}, SKILL_NAME[skill]),
      h('dd', { 'aria-label': said },
        h('span', { class: 'track', 'aria-hidden': 'true' },
          h('i', { class: 'once', style: `width:${share(met, total)}` }),
          h('i', { class: 'full', style: `width:${share(full, total)}` }),
          was !== null && was < met && h('i', { class: 'was', style: `left:${share(was, total)}` })),
        numbers && h('span', { class: 'n', 'aria-hidden': 'true' }, h('b', {}, String(full)), light ? ` + ${light} once` : '', h('small', {}, ` of ${total}`))));
  }));
}
