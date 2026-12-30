/** The whole path: where you stand, and twelve levels with every one of their kanji. */
import { FULL, RULE, barsOf, isComplete, markOf, strengthOf } from '../rule.mjs';
import { SKILLS, TOTALS } from '../contract.mjs';
import { DAWN, LOOKS, artOf } from '../looks.mjs';
import { h, count } from './dom.mjs';
import { threeBars } from './bars.mjs';

const EVERYDAY = TOTALS.reduce((a, b) => a + b, 0);
const picture = (print, key, eager) =>
  h('img', { class: 'print', src: artOf(key), alt: print.alt, loading: eager ? null : 'lazy', decoding: 'async', style: `object-position:${print.at}` });

/** six shades from not met to sure: the step of a kanji on the path */
export const shadeOf = (days, char) => Math.ceil(strengthOf(days, char) * 6);
export const isSure = (days, char) => SKILLS.every((skill) => markOf(days, char, skill) === FULL);

/** the level to go on with: the lowest that is begun and not complete; for somebody new, the first */
export function levelNow(levels, days) {
  const open = levels.filter((level) => level.sitting && !isComplete(barsOf(level.chars, days)));
  return open.find((level) => level.chars.some((char) => days.has(char))) ?? open[0] ?? null;
}

function band(level, days, now) {
  const look = LOOKS[level.id];
  const field = h('p', { class: 'field', lang: 'ja', 'aria-label': `The ${level.chars.length} kanji of ${level.id}` },
    level.chars.map((char) => h('span', { class: `k s${shadeOf(days, char)}` }, char)));
  return h('a', { class: `band${now ? ' is-now' : ''}`, href: `#level/${level.id}`, 'data-ground': look.key, style: `--count:${level.chars.length}` },
    h('div', { class: 'show' }, picture(look.print, look.key)),
    h('div', { class: 'say' },
      h('h2', {}, h('span', { lang: 'ja' }, level.id), h('small', {}, `${look.school} · ${count(level.chars.length, 'kanji', 'kanji')}`)),
      level.sitting ? threeBars(barsOf(level.chars, days), { numbers: false }) : h('p', { class: 'later' }, 'To read through now. Practice opens when its words and stroke order are ready.'),
      field));
}

export function sources() {
  const line = (use, w) => h('li', {}, `${use}: ${w.maker}, `, h('cite', {}, w.title), `, ${w.date}. `, h('a', { href: w.url, target: '_blank', rel: 'noopener' }, w.holder), `, ${w.number}. CC0.`);
  return h('details', { class: 'sources' }, h('summary', {}, 'Sources'),
    h('ul', {}, line('Top', DAWN), Object.entries(LOOKS).map(([id, look]) => line(id, look.print))),
    h('ul', {},
      h('li', {}, 'Stroke order: KanjiVG, Ulrich Apel, CC BY-SA 3.0.'),
      h('li', {}, 'Words, readings and meanings: JMdict and KANJIDIC2, Electronic Dictionary Research and Development Group, CC BY-SA 4.0.'),
      h('li', {}, 'Sentences: the Tanaka Corpus and SNOW T15 and T23, CC BY 4.0.')));
}

export async function pathScreen({ store, days }) {
  const levels = await store.path();
  const now = levelNow(levels, days);
  const everyday = levels.filter((level) => level.sitting).flatMap((level) => level.chars);
  const sure = everyday.filter((char) => isSure(days, char)).length;
  const begun = everyday.filter((char) => days.has(char)).length - sure;
  const top = h('header', { class: 'top', 'data-ground': 'dawn' },
    h('div', { class: 'show' }, picture(DAWN, 'dawn', true)),
    h('div', { class: 'say' },
      h('p', { class: 'stand' }, h('strong', {}, sure.toLocaleString('en')), h('span', {}, `of the ${EVERYDAY.toLocaleString('en')} everyday kanji are yours to read, understand and write.`)),
      begun > 0 && h('p', { class: 'begun' }, `${count(begun, 'more is', 'more are')} on the way.`),
      now && h('a', { class: 'go', href: `#sitting/${now.id}` }, begun || sure ? 'Go on with ' : 'Start with ', h('span', { lang: 'ja' }, now.id)),
      h('p', { class: 'rule' }, RULE)));
  return h('main', { class: 'path' }, top, levels.map((level) => band(level, days, level === now)), sources());
}
