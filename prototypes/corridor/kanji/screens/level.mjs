/** One level: its bars, all its kanji, and the two ways to begin. */
import { barsOf, isComplete } from '../rule.mjs';
import { LOOKS, artOf } from '../looks.mjs';
import { h, count } from './dom.mjs';
import { threeBars } from './bars.mjs';
import { shadeOf } from './path.mjs';

const SHADE_SAYS = ['not met yet', 'begun', 'begun', 'half way', 'half way', 'nearly sure', 'sure'];

export async function levelScreen({ store, days, place }) {
  const level = (await store.path()).find((l) => l.id === place.level);
  if (!level) return null;
  const look = LOOKS[level.id];
  const bars = barsOf(level.chars, days);
  const begun = level.chars.some((char) => days.has(char));
  const done = level.sitting && isComplete(bars);
  const grid = h('ul', { class: 'grid', lang: 'ja' }, level.chars.map((char) => {
    const shade = shadeOf(days, char);
    return h('li', {}, h('a', { class: `k s${shade}`, href: `#kanji/${char}`, 'aria-label': `${char}, ${SHADE_SAYS[shade]}` }, char));
  }));
  return h('main', { class: 'level', 'data-ground': look.key },
    h('a', { class: 'back', href: '#path' }, 'All levels'),
    h('div', { class: 'show' }, h('img', { class: 'print', src: artOf(look.key), alt: look.print.alt, style: `object-position:${look.print.at}` })),
    h('div', { class: 'say' },
      h('h1', {}, h('span', { lang: 'ja' }, level.id), h('small', {}, `${look.school} · ${count(level.chars.length, 'kanji', 'kanji')}`)),
      level.sitting && threeBars(bars),
      done && h('p', { class: 'done' }, 'This level is complete. It stays complete.'),
      level.sitting && !done && h('p', { class: 'ways' },
        h('a', { class: 'go', href: `#sitting/${level.id}` }, begun ? 'Next five kanji' : 'Learn the first five'),
        h('a', { class: 'also', href: `#check/${level.id}` }, 'Show what you know')),
      !level.sitting && h('p', { class: 'later' }, 'Press any kanji to read about it. Practice opens when its words and stroke order are ready.')),
    grid);
}
