/**
 * The kanji path as one part that any page can carry: `mountKanji({ root, host })`. It draws into `root` and reaches the
 * learner's record, the voice and the rest of the app only through `host` (see HOST in contract.mjs). It asks the address
 * bar where it is, by default through the part after '#'.
 */
import { HOST, answerFaults } from './contract.mjs';
import { daysRight } from './rule.mjs';
import { createStore } from './store.mjs';
import { studyDayKey } from '../modules/study-day.mjs';
import { h } from './screens/dom.mjs';
import { pathScreen } from './screens/path.mjs';
import { levelScreen } from './screens/level.mjs';
import { kanjiScreen } from './screens/kanji.mjs';
import { sittingScreen } from './screens/sitting.mjs';

const SCREENS = { path: pathScreen, level: levelScreen, kanji: kanjiScreen, sitting: sittingScreen };

export function placeOf(hash) {
  const [at, what] = decodeURIComponent(hash.replace(/^#/u, '')).split('/');
  if (at === 'level' && what) return { at, level: what };
  if (at === 'kanji' && what) return { at, char: what };
  if ((at === 'sitting' || at === 'check') && what) return { at: 'sitting', level: what, check: at === 'check' };
  return { at: 'path' };
}

export async function mountKanji({ root, host, now = () => new Date(), store = createStore() }) {
  const missing = HOST.filter((name) => typeof host[name] !== 'function');
  if (missing.length) throw new Error(`the host lacks ${missing.join(', ')}`);
  const answers = [...(await host.marks())];
  const scrolls = new Map();
  let leaving = [];
  let turn = 0;
  let shown = null;

  const note = (answer) => {
    const faults = answerFaults(answer);
    if (faults.length) throw new Error(`an answer without ${faults.join(', ')}`);
    answers.push(answer);
    host.note(answer);
  };

  async function render() {
    const mine = (turn += 1);
    const place = placeOf(location.hash);
    if (shown !== null) scrolls.set(shown, scrollY);
    for (const leave of leaving) leave();
    leaving = [];
    const days = daysRight(answers, studyDayKey);
    const app = { store, days, place, now, note, dayOf: studyDayKey, answers: () => answers, onLeave: (fn) => leaving.push(fn) };
    const screen = await SCREENS[place.at](app).catch((error) => {
      console.error(error);
      return h('main', { class: 'lost', 'data-ground': 'dawn' }, h('p', {}, 'This page could not be loaded.'), h('button', { type: 'button', class: 'go', onclick: render }, 'Try again'));
    });
    if (mine !== turn) return;
    root.replaceChildren(screen ?? (await pathScreen(app)));
    shown = location.hash;
    scrollTo(0, place.at === 'sitting' ? 0 : scrolls.get(shown) ?? 0);
    screen?.ready?.();
    host.leave(place);
  }
  addEventListener('hashchange', render);
  await render();
  return { destroy: () => { removeEventListener('hashchange', render); for (const leave of leaving) leave(); root.replaceChildren(); } };
}
