/** One kanji as it is taught: large, drawn stroke by stroke, with its meaning, its readings and real words. */
import { SKILLS } from '../contract.mjs';
import { mountStrokes } from '../pad.mjs';
import { LOOKS } from '../looks.mjs';
import { h, jp, count, plainLabel } from './dom.mjs';
import { SKILL_NAME } from './bars.mjs';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 'た.べる' as た with its ending set apart */
const kunReading = (reading) => {
  const [stem, ending] = reading.split('.');
  return h('span', {}, stem, ending && h('span', { class: 'ending' }, ending));
};
const readings = (row) => h('p', { class: 'readings', lang: 'ja' }, row.on.map((r) => h('span', {}, r)), row.kun.map(kunReading));

/** the sheet with the model; returns { el, stop } */
function modelSheet(row, paths, play) {
  if (!paths) return { el: h('div', { class: 'glyph', lang: 'ja' }, row.c), stop() {} };
  const sheet = h('div', { class: 'sheet' });
  let drawn = null;
  const again = h('button', { type: 'button', class: 'also', onclick: () => drawn?.play() }, 'Draw it again');
  const start = () => {
    drawn = mountStrokes(sheet, { char: row.c, paths, reducedMotion: calm() });
    if (play) drawn.play();
  };
  return { el: h('div', { class: 'model' }, sheet, again), start, stop: () => drawn?.destroy() };
}

/** the teaching of one kanji, used on its own page and inside a sitting; returns { el, start, stop } */
export function teach(row, paths, { play = true, more = false } = {}) {
  const model = modelSheet(row, paths, play);
  const [first, ...others] = row.words;
  // a kanji that is a word by itself carries its reading on the large form, and is not said twice
  const alone = first?.w === row.c;
  const el = h('article', { class: 'teach' }, model.el,
    h('div', { class: 'about' },
      h('h1', {}, h('span', { class: 'big', lang: 'ja' }, alone ? jp(first.split) : row.c), h('span', { class: 'label' }, plainLabel(row.label))),
      readings(row),
      first && !alone && h('p', { class: 'word' }, h('span', { lang: 'ja' }, jp(first.split)), h('span', { class: 'en' }, first.gloss)),
      row.sentence && h('p', { class: 'sentence' }, h('span', { lang: 'ja' }, jp(row.sentence.parts, { mark: row.sentence.at })), h('span', { class: 'en' }, row.sentence.en)),
      more && others.map((word) => h('p', { class: 'word other' }, h('span', { lang: 'ja' }, jp(word.split)), h('span', { class: 'en' }, word.gloss)))));
  return { el, start: () => model.start?.(), stop: () => model.stop() };
}

/** the kanji before and after this one in its level */
function neighbours(chars, char) {
  const at = chars.indexOf(char);
  const link = (other, says) => other && h('a', { href: `#kanji/${other}`, 'aria-label': `${says}: ${other}` }, h('small', {}, says), h('span', { lang: 'ja' }, other));
  return h('nav', { class: 'beside' }, link(chars[at - 1], 'Before') || h('span'), link(chars[at + 1], 'After') || h('span'));
}

const TIMES = ['not yet', 'once', 'on two days'];

export async function kanjiScreen({ store, days, place, onLeave }) {
  const level = await store.levelOf(place.char);
  if (!level) return null;
  const row = (await store.rows(level)).find((r) => r.c === place.char);
  const strokes = row.gaps.includes('strokes') ? null : await store.strokes(level).catch(() => null);
  const lesson = teach(row, strokes?.[row.c], { more: true });
  onLeave(lesson.stop);
  const mine = days.get(row.c);
  const { sitting, chars } = (await store.path()).find((l) => l.id === level);
  const el = h('main', { class: 'one', 'data-ground': LOOKS[level].key },
    h('a', { class: 'back', href: `#level/${level}` }, h('span', { lang: 'ja' }, level)),
    lesson.el,
    h('p', { class: 'mine' }, h('span', {}, count(row.strokes, 'stroke')), sitting && SKILLS.map((skill) => h('span', {}, `${SKILL_NAME[skill]}: ${TIMES[Math.min(2, mine?.[skill].length ?? 0)]}`))),
    neighbours(chars, row.c));
  return Object.assign(el, { ready: lesson.start });
}
