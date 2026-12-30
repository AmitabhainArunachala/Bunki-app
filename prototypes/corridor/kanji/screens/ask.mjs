/**
 * The three questions on the screen. Each builder returns { el, focus, stop } and calls `settle({ right, given })` once.
 * What the learner should have answered is shown only after that.
 */
import { isReading, typedKana } from '../questions.mjs';
import { mountPad } from '../pad.mjs';
import { h, jp, count, plainLabel } from './dom.mjs';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const none = () => {};

function askKnow({ question, settle }) {
  let open = true;
  const choose = (label, el) => {
    if (!open) return;
    open = false;
    const right = label === question.answer;
    for (const button of buttons) {
      button.disabled = true;
      if (button.dataset.label === question.answer) button.classList.add('is-right');
    }
    if (!right) el.classList.add('is-wrong');
    settle({ right, given: label });
  };
  const buttons = question.options.map((label, i) =>
    h('button', { type: 'button', 'data-label': label, 'data-key': i + 1, onclick: (e) => choose(label, e.currentTarget) }, plainLabel(label)));
  return {
    el: h('div', { class: 'ask know' },
      h('p', { class: 'what' }, 'What does it mean?'),
      h('div', { class: 'big', lang: 'ja' }, question.char),
      h('div', { class: 'options' }, buttons)),
    focus: none,
    stop: none,
  };
}

function askRead({ question, row, settle }) {
  let open = true;
  /** the kana the page understands, shown while typing in Latin letters */
  const heard = h('output', { class: 'heard', lang: 'ja' });
  const field = h('input', {
    type: 'text', lang: 'ja', 'aria-label': 'Its reading, in kana or in Latin letters', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
    spellcheck: 'false', enterkeyhint: 'done', placeholder: 'kana or romaji',
    oninput: () => { heard.textContent = /[a-z]/iu.test(field.value) ? typedKana(field.value)[0] ?? '' : ''; },
  });
  const send = (e) => {
    e.preventDefault();
    const typed = typedKana(field.value);
    if (!open || !typed.length) return;
    open = false;
    const right = isReading(question, field.value);
    const given = typed.find((way) => right && isReading(question, way)) ?? typed[0];
    field.value = given;
    heard.textContent = '';
    field.disabled = true;
    form.classList.add('is-sent');
    settle({ right, given });
  };
  const form = h('form', { onsubmit: send }, field, h('button', { type: 'submit', class: 'go' }, 'Check'), heard);
  const word = [...question.word].map((char) => (char === question.char ? h('b', { class: 'hot' }, char) : char));
  return {
    el: h('div', { class: 'ask read' },
      h('p', { class: 'what' }, 'How is it read?'),
      h('div', { class: 'big long', lang: 'ja', style: `--n:${[...question.word].length}` }, word),
      question.sentence && h('p', { class: 'around', lang: 'ja' }, jp(question.sentence.parts, { mark: row.sentence.at, bare: row.sentence.at })),
      form),
    focus: () => field.focus({ preventScroll: true }),
    stop: none,
  };
}

function askWrite({ question, paths, settle, reveal }) {
  let open = true;
  const sheet = h('div', { class: 'sheet' });
  const says = h('p', { class: 'strokes-said', role: 'status' });
  const pad = { now: null };
  const drawn = () => pad.now?.count() ?? 0;
  const refresh = () => { for (const button of [undo, clear, compare]) button.disabled = drawn() === 0; };
  const undo = h('button', { type: 'button', class: 'also', disabled: true, onclick: () => pad.now.undo() }, 'Undo');
  const clear = h('button', { type: 'button', class: 'also', disabled: true, onclick: () => pad.now.clear() }, 'Clear');
  const verdict = (right) => {
    if (!open) return;
    open = false;
    judge.remove();
    settle({ right, given: `${drawn()} strokes` });
  };
  /** the likelier answer leads: with another number of strokes that is 'not yet' */
  const judge = h('div', { class: 'judge' });
  const offer = (likely) => judge.replaceChildren(...[[true, 'It is the same'], [false, 'Not yet']].map(([right, text]) =>
    h('button', { type: 'button', class: right === likely ? 'go' : 'also', 'data-key': right ? 1 : 2, onclick: () => verdict(right) }, text)));
  const compare = h('button', { type: 'button', class: 'go', disabled: true, 'data-enter': true, onclick: () => {
    const mine = drawn();
    pad.now.reveal();
    offer(mine === question.strokes);
    reveal();
    tools.replaceWith(judge);
    says.textContent = mine === question.strokes ? `${count(mine, 'stroke')}, as it should be.` : `You drew ${count(mine, 'stroke')}. It has ${question.strokes}.`;
    judge.querySelector('.go').focus({ preventScroll: true });
  } }, 'Compare');
  const tools = h('div', { class: 'tools' }, undo, clear, compare);
  const gap = () => h('span', { class: 'gap' }, h('span', { class: 'sr' }, 'the kanji to write'));
  const masked = (around) => around.flatMap((text, i) => (i ? [gap(), text] : [text]));
  const cue = question.cue.map((part) => (part.gap ? h('ruby', { class: 'hot' }, masked(part.around), h('rt', {}, part.kana)) : jp([[part.text, part.kana]])));
  return {
    el: h('div', { class: 'ask write' },
      h('div', { class: 'cue' },
        h('p', { class: 'what' }, 'Write it.'),
        h('p', { class: 'label' }, plainLabel(question.label)),
        h('p', { class: 'word' }, h('span', { lang: 'ja' }, cue), question.gloss !== question.label && h('span', { class: 'en' }, question.gloss))),
      h('div', { class: 'hand' }, sheet, says, tools)),
    focus: () => { pad.now = mountPad(sheet, { char: question.char, paths, reducedMotion: calm(), onChange: refresh, label: 'Sheet to write on' }); },
    stop: () => pad.now?.destroy(),
  };
}

const BUILD = { know: askKnow, read: askRead, write: askWrite };
export const askScreen = (given) => BUILD[given.question.skill](given);
