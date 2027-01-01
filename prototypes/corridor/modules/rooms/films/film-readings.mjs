/** The film's sentence, word by word: one door for each word with its endings (食べちゃった), opening the entry that is meant
 * here, and over its kanji the readings the app's own dictionary is sure of (modules/line-readings.mjs). Every door is made
 * by the app's own hand (appendJapaneseLookup, as a whole word), and so are the readings, under the app's own dial:
 * 0 none · 1 over the words above the learner's level, the others on touch · 2 all. New words get their dots here (markDoors). */
import { handIn, lineReadings } from '../../line-readings.mjs';
import { filmApp } from './film-keep.mjs';

/** The lines asked for ahead: a line stands two seconds or longer, its words take a few hundredths. */
const AHEAD = 3;
/** A longer stretch may break inside, as in the app's own text. */
const LONGEST_UNIT = 12;

/** What the door calls to have a sentence drawn. `draw` is the app's appendJapaneseLookup, `source` says where a place in
 * the line comes from; what was drawn is given back. Without its words at hand the line is drawn as the app cuts it, and they
 * come later. `late`: the line stands like that already, and the room has set it. */
export function readingsOver(container, line, lines, { draw, source, late = false }) {
  const asTheAppCuts = () => (late ? null : draw(container, line.text, { source }));
  if (!filmApp) return asTheAppCuts();
  handIn(filmApp);
  const given = { text: line.text, draw, source, dial: filmApp.S.dials?.furigana ?? 0 };
  if (!late) marked.delete(container);
  const doors = late ? null : lineReadings.at(line.text);
  const drawn = doors ? wordsOf(container, doors, given) : asTheAppCuts();
  if (doors) container.append(drawn);
  else void comeLate(container, given);
  readAhead(lines, line);
  return drawn;
}

/** The sentences round `ms`, asked for as soon as the film's words are there. */
export function readingsSoon(lines, ms = 0) {
  if (!filmApp) return;
  handIn(filmApp);
  const next = lines.findIndex(({ toMs }) => toMs > (ms || 0));
  if (next >= 0) readAhead(lines, lines[next - 1] ?? null);
}

/** The lines after this one, asked for while it stands. */
export function readAhead(lines, line, ready = lineReadings.ready) {
  const next = lines.indexOf(line) + 1;
  for (const { text } of lines.slice(next, next + AHEAD)) ready(text).catch(() => {});
}

/** A line that stands already gets its words only while nobody touches it and not a letter of it moves: with its readings,
 * else without them, else it stays as it is. */
async function comeLate(container, given) {
  const doors = await lineReadings.ready(given.text).catch(() => null);
  if (!doors || container.textContent !== given.text) return;
  const held = ':focus, .fr-touched, [data-ladder-rung]';
  if (!container.isConnected || container.querySelector(held)) return;
  const was = [...container.childNodes];
  const before = lettersOf(container);
  for (const dial of new Set([given.dial, 0])) {
    container.replaceChildren(wordsOf(container, doors, { ...given, dial }));
    markAgain(container);
    await null; // the room hangs the readings and sets the line again first; nothing is painted in between
    const now = lettersOf(container);
    if (now.every((place, i) => Math.abs(place - before[i]) <= 0.5)) return;
  }
  container.replaceChildren(...was);
  markAgain(container);
}

/** What was marked last in the sentence that stands in a container: doors that come late take it over. */
const marked = new WeakMap();

/** The doors that stand for these stretches of the sentence get a name of their own, each door whole and once, whatever has
 * been laid on them since; none when another sentence stands there by now. It is a mark under the word: no letter moves.
 * A stretch may be less than its door: its beginning (食べ in 食べちゃった) or a word in it (医者 in お医者さん). An ending is no
 * word (ちゃっ), nor is what reaches out of one in kana alone (the ただ of 言ってた・だろ). */
export function markDoors(container, text, stretches, name = 'fr-new') {
  const doors = [];
  let said = '';
  const walk = (node) => {
    if (node.nodeType === 3) said += node.data;
    else if (node.tagName !== 'RT' && node.tagName !== 'RP') {
      const at = said.length;
      for (const child of node.childNodes) walk(child);
      if (node.classList?.contains('japanese-lookup-word')) doors.push([node, at, said.length]);
    }
  };
  walk(container);
  if (said !== text) return;
  marked.set(container, [text, stretches, name]);
  for (const [node, from, to] of doors) {
    const isOne = ({ at, end }) =>
      (at === from && end <= to) ||
      /[\p{Script=Han}\p{Script=Katakana}]/u.test(
        text.slice(Math.max(at, from), Math.min(end, to)),
      );
    if (stretches.some(isOne)) node.classList.add(name);
  }
}

function markAgain(container) {
  if (marked.has(container)) markDoors(container, ...marked.get(container));
}

/** Where every letter of the sentence stands. */
function lettersOf(container) {
  const range = container.ownerDocument.createRange();
  const places = [];
  const walk = (node) => {
    if (node.tagName === 'RT') return;
    for (const child of node.childNodes) walk(child);
    for (let i = 0; i < (node.nodeType === 3 ? node.data.length : 0); i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const { left, bottom } = range.getBoundingClientRect();
      places.push(left, bottom);
    }
  };
  walk(container);
  return places;
}

/** The sentence's doors and what stands between them, in the one wrapper the app gives a text. A line may end where the
 * app's own rule lets it (jaGroupSegments), never inside a word. */
function wordsOf(container, doors, { text, draw, source, dial }) {
  const { el, phoneticAnnotationRanges } = filmApp;
  const aside = el('span');
  const wrapper = draw(aside, '', { block: container });
  const notes = phoneticAnnotationRanges(text); // a name's reading in brackets is no word
  const doorOf = (door) => {
    const own = text.slice(door.at, door.end);
    if (notes.some(([from, to]) => door.at >= from && door.at < to)) return own;
    const { firstChild: word } = draw(aside, own, {
      whole: true,
      block: container,
      source: () => source(door.at),
      ...(door.sense && { sense: door.sense }),
      ...(door.said && { surfaceReading: door.said }),
    });
    if (dial && door.ruby.length) layReading(word, own, door, dial);
    return word;
  };
  let at = 0;
  for (const end of endsOf(text, doors)) {
    const pieces = [];
    for (const door of doors.filter((one) => one.at >= at && one.end <= end)) {
      pieces.push(text.slice(at, door.at), doorOf(door));
      at = door.end;
    }
    pieces.push(text.slice(at, end));
    const unit = el('span', 'ja-unit');
    unit.append(...pieces.filter((piece) => piece !== ''));
    at = end;
    const said = unit.textContent;
    if (wrapper.lastChild && !/^\s/u.test(said) && !/\s$/u.test(wrapper.textContent))
      wrapper.append(el('wbr'));
    wrapper.append(...(said.length > LONGEST_UNIT ? unit.childNodes : [unit]));
  }
  return wrapper;
}

/** The places where a line may end: where the app's rule and the words both allow it. */
let segmenter;
function endsOf(text, doors) {
  segmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  const ends = [];
  let at = 0;
  for (const group of filmApp.jaGroupSegments(
    [...segmenter.segment(text)].map(({ segment }) => segment),
  )) {
    at += group.join('').length;
    if (!doors.some((door) => door.at < at && door.end > at)) ends.push(at);
  }
  return ends;
}

function layReading(word, own, { at, b, ruby }, dial) {
  const shown = dial === 2 || lineReadings.above(b);
  // on touch the app uncovers one hidden reading; a word with two keeps its whole reading for that
  if (!shown && ruby.length > 1) return;
  const f = [];
  let from = 0;
  for (const [start, end, r] of ruby) {
    if (start - at > from) f.push({ t: own.slice(from, start - at) });
    f.push({ t: own.slice(start - at, end - at), r });
    from = end - at;
  }
  if (from < own.length) f.push({ t: own.slice(from) });
  const pairs = lineReadings.pairs({ s: own, f });
  word.replaceChildren(lineReadings.node(pairs, { furigana: dial, revealed: shown }));
}
