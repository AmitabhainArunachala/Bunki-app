/** What a sitting changed: its kanji, and the three bars before and after. Then it is over. */
import { FULL, markOf } from '../rule.mjs';
import { h, count, plainLabel } from './dom.mjs';
import { threeBars } from './bars.mjs';

const DID = Object.freeze({ read: 'read', know: 'understood', write: 'written' });
const said = (days, char, steps) => {
  const moves = steps.filter(Boolean).map((skill) => `${DID[skill]}${markOf(days, char, skill) === FULL ? ' a second time' : ''}`);
  return moves.length ? moves.join(', ') : 'comes again another time';
};

export function resultView({ level, moved, days, before, after }) {
  const steps = moved.reduce((n, kanji) => n + kanji.steps.filter(Boolean).length, 0);
  return h('div', { class: 'result' },
    h('h1', {}, steps ? `${count(steps, 'step')} forward.` : 'Seen, and coming back.'),
    h('ul', { class: 'moved' }, moved.map(({ char, label, steps: list }) =>
      h('li', { class: list.some(Boolean) ? 'did' : null }, h('a', { href: `#kanji/${char}`, lang: 'ja' }, char), h('span', { class: 'label' }, plainLabel(label)), h('span', { class: 'moves' }, said(days, char, list))))),
    h('h2', {}, h('span', { lang: 'ja' }, level.id)),
    threeBars(after, { before }),
    h('p', { class: 'ways' }, h('a', { class: 'go', href: '#path' }, 'Done'), h('button', { type: 'button', class: 'also', onclick: () => dispatchEvent(new HashChangeEvent('hashchange')) }, 'Five more')));
}
