/** A sitting on the screen: one step at a time, then what it changed. */
import { SKILLS } from '../contract.mjs';
import { barsOf, daysRight } from '../rule.mjs';
import { beginSitting, chooseKanji, goOn, isOver, planSitting, stepOf } from '../sitting.mjs';
import { chance, questionFor } from '../questions.mjs';
import { LOOKS, artOf } from '../looks.mjs';
import { h, jp } from './dom.mjs';
import { teach } from './kanji.mjs';
import { askScreen } from './ask.mjs';
import { resultView } from './result.mjs';

/** what is said after an answer: the right one, always, and what was given when it was wrong */
function aftermath(question, row, { right, given }) {
  const word = row.words[0];
  const answer = {
    know: () => [],
    read: () => [h('span', { lang: 'ja', class: 'answer' }, word ? jp(word.split) : question.accept.join('、')), h('span', { class: 'en' }, question.gloss)],
    write: () => [],
  }[question.skill]();
  const wrote = !right && question.skill === 'read' && h('p', { class: 'wrote' }, 'You wrote ', h('span', { lang: 'ja' }, given), '.');
  const again = !right && h('p', { class: 'again' }, 'It comes once more in a moment.');
  return h('div', { class: 'after', role: 'status' }, h('p', { class: 'verdict' }, right ? 'Right.' : 'Not yet.'), answer.length > 0 && h('p', { class: 'was-right' }, answer), wrote, again);
}

/** which button a key stands for: Enter goes on, a number chooses; a focused button or field keeps its own Enter */
function wantedBy(e) {
  if (/^[1-4]$/u.test(e.key)) return `[data-key="${e.key}"]`;
  return e.key === 'Enter' && !e.target.closest?.('button, a') ? '[data-enter]' : null;
}

function listenToKeys(stage, isDone) {
  const keys = (e) => {
    const busy = e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.target.matches?.('input');
    const wanted = busy || isDone() ? null : wantedBy(e);
    const button = wanted && stage.querySelector(wanted);
    if (!button || button.disabled) return;
    e.preventDefault();
    button.click();
  };
  document.addEventListener('keydown', keys);
  return () => document.removeEventListener('keydown', keys);
}

/** what the sitting moved, kanji by kanji */
const movedSince = (chars, before, days, rowOf) =>
  chars.map((char) => ({
    char,
    label: rowOf.get(char).label,
    steps: SKILLS.filter((skill) => (days.get(char)?.[skill].length ?? 0) > (before.get(char)?.[skill].length ?? 0)),
  }));

export async function sittingScreen(app) {
  const { store, place, onLeave } = app;
  const level = (await store.path()).find((l) => l.id === place.level);
  if (!level?.sitting) return null;
  const [rows, strokes] = await Promise.all([store.rows(level.id), store.strokes(level.id)]);
  const rowOf = new Map(rows.map((row) => [row.c, row]));
  const today = app.dayOf(app.now());
  const askedToday = new Set(app.answers().filter((a) => app.dayOf(new Date(a.at)) === today).map((a) => a.char));
  const daysAtStart = daysRight(app.answers(), app.dayOf);
  const chars = chooseKanji({ chars: level.chars, days: daysAtStart, today, askedToday });
  const random = chance(app.now().getTime());
  const before = barsOf(level.chars, daysAtStart);
  const look = LOOKS[level.id];
  const back = `#level/${level.id}`;

  if (!chars.length) {
    return h('main', { class: 'sit', 'data-ground': look.key }, h('a', { class: 'back', href: back }, h('span', { lang: 'ja' }, level.id)),
      h('div', { class: 'stage' }, h('p', { class: 'done' }, 'Every kanji of this level has been answered today. The bars fill further on another day.')));
  }

  let sitting = beginSitting(planSitting({ chars, days: daysAtStart, today, teach: !place.check }));
  let stop = () => {};
  onLeave(() => stop());
  const stage = h('div', { class: 'stage' });
  const line = h('i');
  const el = h('main', { class: 'sit', 'data-ground': look.key },
    h('img', { class: 'edge', src: artOf(look.key), alt: '', style: `object-position:${look.print.at}` }),
    h('nav', {}, h('a', { class: 'back', href: back }, 'Leave'), h('div', { class: 'along', 'aria-hidden': 'true' }, line)),
    stage);

  const show = (...kids) => { stage.replaceChildren(...kids); el.scrollIntoView({ block: 'start' }); };
  const next = (result) => {
    stop();
    stop = () => {};
    sitting = goOn(sitting, result);
    render();
  };
  const nextButton = (text, result) => h('button', { type: 'button', class: 'go next', 'data-enter': true, onclick: () => next(result) }, text);

  function meet(step) {
    const lesson = teach(rowOf.get(step.char), strokes[step.char]);
    stop = lesson.stop;
    const button = nextButton('Next');
    show(lesson.el, h('div', { class: 'foot' }, button));
    lesson.start();
    button.focus({ preventScroll: true });
  }

  function ask(step) {
    const row = rowOf.get(step.char);
    const question = questionFor(step.skill, row, rows, random);
    const keep = ({ right, given }, helped) => {
      const result = { right, helped: helped || step.again };
      app.note({ at: app.now().getTime(), char: step.char, skill: step.skill, given, ...result });
      return result;
    };
    const settle = (answer) => {
      const button = nextButton('Next', keep(answer, false));
      foot.replaceChildren(aftermath(question, row, answer), button);
      button.focus({ preventScroll: true });
    };
    const showMe = () => {
      view.stop();
      const result = keep({ right: false, given: '' }, true);
      const lesson = teach(row, strokes[step.char]);
      stop = lesson.stop;
      const button = nextButton('Go on', result);
      show(lesson.el, h('div', { class: 'foot' }, button));
      lesson.start();
      button.focus({ preventScroll: true });
    };
    const view = askScreen({ question, row, paths: strokes[step.char], settle, reveal: () => foot.replaceChildren() });
    const foot = h('div', { class: 'foot' }, h('button', { type: 'button', class: 'also show-me', onclick: showMe }, 'Show me'));
    stop = view.stop;
    show(view.el, foot);
    view.focus();
  }

  function render() {
    line.style.width = `${(100 * sitting.at) / sitting.steps.length}%`;
    const step = stepOf(sitting);
    if (step?.kind === 'meet') return meet(step);
    if (step) return ask(step);
    const days = daysRight(app.answers(), app.dayOf);
    return show(resultView({ level, moved: movedSince(chars, daysAtStart, days, rowOf), days, before, after: barsOf(level.chars, days) }));
  }

  onLeave(listenToKeys(stage, () => isOver(sitting)));
  return Object.assign(el, { ready: render });
}
