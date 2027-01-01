/**
 * The film room: a film, and under it the one sentence that is being said. The lights are down unless the learner has
 * turned them on.
 *
 * It stands beside the page and is never moved while a film is open, because a frame that leaves the page loads again.
 * What the app does for it (words that open, keeping, the way back) comes through `host`; what both promise each other
 * is written in the host agreement of the lane. Times of `lines` are the words' own; `shift` moves them against the film.
 */
import { katakanaToHiragana, romajiToHiragana } from '../../romaji-kana.mjs';
import { lineAt } from './film-lines.mjs';
import { createFilmPlayer } from './film-player.mjs';

const JUST = 1_000; // so long after its end a sentence is still "this sentence": nobody presses faster
const SOUND_LEAD = 120; // a sentence is begun this much before its first sound
const FRESH = 6_000; // a sentence was just kept: so long the scene that goes with it can be chosen
const CHOSEN = 900; // and so long the choice stays to be seen
const STAMPED = 1_500; // so long the red sign is that sentence's, though the next one may stand there already
const HELD = 450; // a button held this long repeats
const BETWEEN = 150; // from one quick look to the next: nothing starts in between
const UNANSWERED = 900; // a word was touched and nothing opened
const ON_ITS_WAY = 1_000; // so long a film may take to start once it was pressed inside its frame
const JUMP = 900; // the clock is this far from where it should be: somebody moved the film
const QUICK_LOOK = 320; // what a quick look needs under its word
const LEAST_FILM = 200; // YouTube's own floor for its player
const LEAST_SHEET = 140; // three of its rows
const OVERSCAN = 6;
const MOST_ROWS = 4; // of a sentence in its field …
const OVER_LIST = 3; // … on a phone, where a longer one may grow over the list …
const MOST_FIELD = 0.4; // … and of the window's height
const READINGS = 0.94; // readings make a row hold a little less
const LINE_HALF = 1.5; // the fine line is three high, a kept sentence nine, the place of the film thirteen
const KEPT_HALF = 4.5;
const NOW_HALF = 6.5;
const ROUND_AIR = 3; // between the bracket and its first and last stroke
const NEAR_KEPT = 5;
const SCENES = [0, 15, 30, 40]; // seconds round a kept sentence that go onto its card; 0: the sentence alone

const laterByTimer = (then, ms) => {
  const timer = setTimeout(then, ms);
  return () => clearTimeout(timer);
};

/** 754_000 → '12:34', 3_754_000 → '1:02:34' */
function clockText(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const two = (value) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours
    ? `${hours}:${two(minutes)}:${two(seconds % 60)}`
    : `${minutes}:${two(seconds % 60)}`;
}

const isSpeech = (line) => line !== undefined && line.kind !== 'sound';

/** the last line that has begun by then, or -1 */
function begun(lines, ms) {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (lines[middle].fromMs <= ms) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** what stands under the film at that moment: the line being said, or in a silence the last one, paler */
export function standsAt(lines, ms) {
  const now = lineAt(lines, ms);
  if (now >= 0) return { k: now, quiet: false };
  for (let i = begun(lines, ms); i >= 0; i -= 1)
    if (isSpeech(lines[i])) return { k: i, quiet: true };
  return { k: lines.findIndex(isSpeech), quiet: true };
}

/**
 * The sentence a press means: the one just heard, for about a second after its end, else the one being said, else the last
 * one before the silence. since: where the film began to run without a jump; what ended before that wasn't heard.
 */
export function meantAt(lines, ms, { since = -Infinity, just = JUST } = {}) {
  const now = lineAt(lines, ms);
  const speaks = isSpeech(lines[now]);
  let heard = -1;
  let spoken = -1;
  for (let i = begun(lines, ms); i >= 0 && lines[i].fromMs > ms - 60_000; i -= 1) {
    const { toMs } = lines[i];
    if (!isSpeech(lines[i])) continue;
    if (spoken < 0) spoken = i;
    if (toMs > ms || ms - toMs > just || toMs <= since) continue;
    if (heard < 0 || toMs > lines[heard].toMs) heard = i;
  }
  if (speaks && (heard < 0 || ms - lines[now].fromMs >= just)) return now;
  if (heard >= 0) return heard;
  if (spoken >= 0) return spoken;
  for (let i = begun(lines, ms); i >= 0; i -= 1) if (isSpeech(lines[i])) return i;
  return -1;
}

const folded = (text) =>
  katakanaToHiragana(text.normalize('NFKC')).toLowerCase().replace(/\s+/gu, '');

/** what was typed, in every script it can mean */
function wantedOf(typed) {
  const plain = folded(typed);
  if (!plain) return [];
  const kana = folded(romajiToHiragana(typed.trim(), { finalize: true }));
  const begunKana = folded(romajiToHiragana(typed.trim())).replace(/(?<=[ぁ-ゖー])[a-z']+$/u, '');
  return [...new Set([plain, kana, begunKana])].filter(Boolean);
}

/** which lines hold what was typed, in any script: 'neko', 'ねこ', 'ネコ', and 猫 where the app knows how it is read.
 * @param reading (line) → the line in kana, or null */
export function linesWith(lines, typed, reading = () => null) {
  const wanted = wantedOf(typed);
  if (!wanted.length) return null;
  const found = [];
  lines.forEach((line, k) => {
    const text = folded(line.text);
    const said = folded(reading(line) ?? '');
    if (wanted.some((one) => text.includes(one) || said.includes(one))) found.push(k);
  });
  return found;
}

/** Each letter of a line's reading belongs to letters of its text: kana to themselves, the rest to the kanji between them.
 * → [[from, to], …], one for every letter of the folded reading; null where the two don't go together */
function readAlong(text, kana) {
  const runs = text.match(/[\p{Script=Han}々〆]+|[^\p{Script=Han}々〆]+/gu) ?? [];
  const places = [];
  let at = 0;
  runs.forEach((run, i) => {
    const size = [...run].length;
    if (/[\p{Script=Han}々〆]/u.test(run)) {
      const next = runs[i + 1] ? kana.indexOf(folded(runs[i + 1]), places.length + 1) : kana.length;
      while (places.length < next) places.push([at, at + size]);
    } else
      [...run].forEach((letter, j) => {
        for (const one of folded(letter))
          if (kana[places.length] === one) places.push([at + j, at + j + 1]);
      });
    at += size;
  });
  return places.length === kana.length ? places : null;
}

/** where the typed words stand in a line: [[from, to], …], counted in letters of its text */
export function hitsIn(line, typed, reading = () => null) {
  const wanted = wantedOf(typed);
  let said = '';
  let places = [];
  [...line.text].forEach((letter, i) => {
    for (const one of folded(letter)) {
      said += one;
      places.push([i, i + 1]);
    }
  });
  if (!wanted.some((one) => said.includes(one))) {
    said = folded(reading(line) ?? '');
    places = readAlong(line.text, said) ?? [];
  }
  const hits = [];
  if (!places.length) return hits;
  for (const one of wanted)
    for (let i = said.indexOf(one); i >= 0; i = said.indexOf(one, i + one.length))
      hits.push([places[i][0], places[i + one.length - 1][1]]);
  hits.sort((a, b) => a[0] - b[0]);
  return hits.reduce((all, [from, to]) => {
    const last = all.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else all.push([from, to]);
    return all;
  }, []);
}

const NOT_FIRST =
  /[、。，．・：；？！?!)）\]］}｝〉》」』】〕”〟ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々ゝゞヽヾ…‥〜～％]/u;
const NOT_LAST = /[(（[［{｛〈《「『【〔“〝]/u;
const wide = (letter) => (letter.charCodeAt(0) < 0x2000 ? 0.6 : 1);
const TOGETHER = 10; // what was found stands on one line, up to so many letters

/** how many lines a sentence takes, `fits` letters wide; a line doesn't begin with 。 or っ, nor end with 「.
 * @param whole [[from, to], …] letters that stay together */
export function rowsOf(text, fits, whole = []) {
  const all = [...text];
  // Latin letters are as wide as they like, and a word of them stays whole.
  const room = /[a-z]{2}/iu.test(text) ? fits - 1 : fits;
  const inside = (i) => whole.some(([from, to]) => i > from && i < to && to - from <= TOGETHER);
  let count = 1;
  let width = 0;
  for (let i = 0; i < all.length; i += 1) {
    if (width + wide(all[i]) > room) {
      let from = i;
      while (
        from > 1 &&
        (NOT_FIRST.test(all[from]) || NOT_LAST.test(all[from - 1]) || inside(from))
      )
        from -= 1;
      count += 1;
      width = 0;
      for (let j = from; j < i; j += 1) width += wide(all[j]);
    }
    width += wide(all[i]);
  }
  return count;
}

/** how many rows the field of a film's sentences has: 95 of 100 stand in it as large as they are */
export function fieldRows(lines, fits, most = MOST_ROWS) {
  const counts = lines.filter(isSpeech).map((line) => rowsOf(line.text, fits));
  if (!counts.length) return Math.min(2, most);
  counts.sort((a, b) => a - b);
  return Math.max(1, Math.min(most, counts[Math.ceil(counts.length * 0.95) - 1]));
}

const KANA = /[ぁ-ゖゝゞァ-ヺーヽヾ、。，．・！？!?「」『』（）()…‥〜～—―\s]/u;

/**
 * A reading wider than its word hangs over the kana beside it, as in a printed book, and pries nothing apart: at most half
 * a letter, never over a kanji, and where two reach over the same kana each takes a quarter.
 * @param pieces [[letters, reading], …] in the order they stand, reading '' where there is none
 * @returns [[left, right], …] in quarters of a letter
 */
export function overhang(pieces) {
  const size = (text) => [...text].length;
  const wants = pieces.map(([letters, reading]) =>
    Math.max(0, Math.min(2, reading ? size(reading) - 2 * size(letters) : 0)),
  );
  const over = (i, way) => {
    const beside = pieces[i + way];
    if (!wants[i] || !beside) return wants[i];
    const [letters, reading] = beside;
    if (reading || !KANA.test([...letters].at(way < 0 ? -1 : 0))) return 0;
    return size(letters) === 1 && wants[i + 2 * way] ? 1 : wants[i];
  };
  return pieces.map((_, i) => [over(i, -1), over(i, 1)]);
}

/** where each sentence stands on the fine line, [from, to] on whole points of the screen; null for a sound */
export function strokesOf(lines, lengthMs, width, { shift = 0, dense = 1 } = {}) {
  const on = (ms) => Math.round(((ms + shift) / Math.max(1, lengthMs)) * width * dense) / dense;
  const spoken = lines.filter(isSpeech).length;
  const gap = width / Math.max(1, spoken) >= 4 ? 1 : 0; // no room for it between a thousand sentences
  return lines.map((line) => {
    if (!isSpeech(line)) return null;
    const from = on(line.fromMs);
    return [from, Math.max(from + 1 / dense, on(line.toMs) - gap)];
  });
}

/** Subtitle files of older programs aren't always UTF-8. */
function lettersOf(bytes) {
  for (const code of ['utf-8', 'shift_jis']) {
    const marked = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : null;
    try {
      return new TextDecoder(marked ?? code, { fatal: true }).decode(bytes);
    } catch {
      // the next one
    }
  }
  return new TextDecoder().decode(bytes);
}

// One hand for all signs: 28 units drawn as 28 pixels, a stroke of two on whole numbers, round ends. What moves the film is
// filled, as on every film; the rest is drawn.
const SIGNS = {
  back: '<path d="M17 5l-9 9 9 9"/>',
  before: '<path d="M6 6v16"/><path class="fr-full" d="M22 6v16l-12-8z"/>',
  play: '<path class="fr-full" d="M8 5v18l15-9z"/>',
  pause: '<path class="fr-full" d="M7 6h4v16H7zM17 6h4v16h-4z"/>',
  again: '<path d="M5 5v6h6"/><path d="M5.5 11A9 9 0 1 1 5 15"/>',
  keep: '<path d="M8 5h12v18l-6-5-6 5z"/>',
  find: '<circle cx="12" cy="12" r="7"/><path d="M17 17l7 7"/>',
  light:
    '<path d="M10 19c0-3-3-4-3-8a7 7 0 0 1 14 0c0 4-3 5-3 8z"/><path d="M11 23h6" class="fr-foot-of"/>',
  help: '<path d="M9 10a5 5 0 1 1 7 4.6c-1.4.7-2 1.5-2 3.4"/><circle class="fr-full" cx="14" cy="23" r=".6"/>',
  more: '<path d="M4 9h9M21 9h3M4 19h3M15 19h9"/><circle cx="17" cy="9" r="3"/><circle cx="11" cy="19" r="3"/>',
  close: '<path d="M7 7l14 14M21 7L7 21"/>',
  here: '<path d="M14 4v14M8 12l6 6 6-6M6 24h16"/>',
  machine: '<path d="M4 13v2M9 9v10M14 5v18M19 9v10M24 13v2"/>',
  out: '<path d="M8 20L20 8M10 8h10v10"/>',
  less: '<path d="M7 14h14"/>',
  plus: '<path d="M7 14h14M14 7v14"/>',
  marks: '<path d="M8 6h12M14 6v11"/><path d="M6 23h.01M11.3 23h.01M16.7 23h.01M22 23h.01"/>',
  notes: '<path d="M6 22l1-5L19 5l4 4-12 12z"/><path d="M16 8l4 4"/>',
  report:
    '<path d="M9 13a5 5 0 0 1 10 0v5a5 5 0 0 1-10 0zM10 9a4 4 0 0 1 8 0M14 13v10M9 15H4M19 15h5M9 19l-4 3M19 19l4 3M9 12L5 9M19 12l4-3"/>',
};
const drawn = (name) =>
  `<svg class="fr-${name}-drawn" viewBox="0 0 28 28" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SIGNS[name]}</svg>`;

const KEYS = [
  ['スペース', 'Space', '再生・停止', 'Play, pause'],
  ['← →', '← →', '前の文・次の文', 'Sentence before, after'],
  ['↑', '↑', 'もう一度', 'Again'],
  ['L', 'L', 'くり返す', 'Repeat'],
  ['S', 'S', '今の文を残す', 'Keep the sentence'],
  ['[ ]', '[ ]', '遅く・速く', 'Slower, faster'],
  [', .', ', .', '字幕を早く・遅く', 'Words earlier, later'],
  ['T', 'T', '字幕を耳で合わせる', 'Set the timing by ear'],
  ['F', 'F', '映画を大きく', 'Large film'],
  ['?', '?', 'この一覧', 'These keys'],
];
const STEPS = [
  [
    'YouTubeの説明文をひらき、「文字起こしを表示」を押す',
    'On YouTube, open the description and press “Show transcript”.',
  ],
  ['出てきた文を、時刻ごと全部選んでコピーする', 'Select all of it, with the times, and copy.'],
  ['ここに戻って、貼りつける', 'Come back here and paste.'],
];
const HAS_TIMES = /(?:^|[\s[(>])\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?(?=$|[\s\])<-])/u;

export function createFilmRoom(
  host,
  {
    page = globalThis.document,
    clock = () => performance.now(),
    later = laterByTimer,
    makePlayer = createFilmPlayer,
  } = {},
) {
  const view = page.defaultView;
  const say = (ja, en) => host.say(ja, en);

  /* ---- what the room is made of ---- */

  // Ten times a second the same is true as before, and a written attribute costs the app a look at its styles.
  const turn = (node, name, value) => {
    if (node[name] !== value) node[name] = value;
  };
  const mark = (node, name, value) => {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  };
  const named = []; // everything with a name in the app's language, said again when the room is shown
  const make = (tag, name, ...inside) => {
    const node = page.createElement(tag);
    if (name) node.className = name;
    if (inside.length) node.append(...inside);
    return node;
  };
  const inLanguage = (then) => {
    named.push(then);
    then();
  };
  const nameIt = (node, said, key = '') => {
    mark(node, 'aria-label', said);
    turn(node, 'title', said + (key ? ` (${key})` : ''));
  };
  const call = (node, ja, en, key = '') => inLanguage(() => nameIt(node, say(ja, en), key));
  const label = (node, ja, en) => {
    inLanguage(() => {
      node.textContent = say(ja, en);
    });
    return node;
  };
  const button = (name, press) => {
    const node = make('button', name);
    node.type = 'button';
    if (press) node.addEventListener('click', press);
    return node;
  };
  const sign = (name, which, ja, en, press, key) => {
    const node = button(`fr-sign ${name}`, press);
    node.innerHTML = drawn(which);
    call(node, ja, en, key);
    return node;
  };
  const wordButton = (ja, en, press) => label(button('fr-word', press), ja, en);

  const el = make('section', 'film-room');
  inLanguage(() => el.setAttribute('aria-label', say('映画の部屋', 'Film')));
  el.tabIndex = -1;

  const back = sign('fr-back', 'back', '戻る', 'Back', () => leave());
  const tools = make('div', 'fr-tools'); // the app's own, at the foot of the edge; on a phone in the sheet
  const title = make('h2', 'fr-title');
  const seat = make('div', 'fr-film');

  // Under the film one fine line: each sentence a stroke on it, each kept one red.
  const pen = (tag, name) => {
    const node = page.createElementNS('http://www.w3.org/2000/svg', tag);
    node.setAttribute('class', name);
    return node;
  };
  const strokes = pen('svg', 'fr-strokes');
  const gone = pen('svg', 'fr-gone');
  const [allOf, goneOf, keptOf, nowAt] = ['fr-all', 'fr-all', 'fr-kept', 'fr-now'].map((name) =>
    pen('path', name),
  );
  strokes.setAttribute('aria-hidden', 'true');
  gone.setAttribute('width', '0');
  gone.append(goneOf);
  strokes.append(allOf, gone, keptOf, nowAt);
  const round = make('i', 'fr-round'); // the bracket: what goes onto the card just made
  round.hidden = true;
  const fine = make('div', 'fr-line', strokes, round);
  fine.tabIndex = 0;
  fine.setAttribute('role', 'slider');
  fine.setAttribute('aria-valuemin', '1');
  inLanguage(() => fine.setAttribute('aria-label', say('映画のなかの文', 'Sentences of the film')));

  const text = make('p', 'fr-text');
  text.lang = 'ja';
  const told = make('p', 'fr-told'); // what stands there when no sentence does
  const ways = make('div', 'fr-ways');
  const own = make('div', 'fr-own');
  own.hidden = true;
  const place = make('div', 'fr-place', text, told, own, ways);

  const before = sign('fr-before', 'before', '前の文', 'The sentence before', () => step(-1), '←');
  const playIt = button('fr-sign fr-play', () => toggle());
  playIt.innerHTML = drawn('play') + drawn('pause');
  const again = sign('fr-again', 'again', 'もう一度', 'Again', () => pressAgain(), '↑');
  const keepIt = button('fr-sign fr-keep', () => void pressKeep());
  keepIt.innerHTML = drawn('keep');
  const rateSign = button('fr-rate', () => setSpeed(1));
  rateSign.hidden = true;
  call(rateSign, 'いつもの速さに戻す', 'Back to normal speed');
  // For a few seconds after keeping: how much of the film goes onto the card.
  const scenes = make('div', 'fr-scenes');
  scenes.hidden = true;
  scenes.setAttribute('role', 'group');
  const sceneSigns = new Map();
  inLanguage(() => {
    scenes.setAttribute('aria-label', say('カードに入れる場面', 'The scene on its card'));
    const inside = SCENES.map((seconds) => {
      const node = button('fr-scene', () => setScene(seconds));
      node.textContent = seconds ? say(`${seconds}`, `${seconds} s`) : say('文', 'Line');
      const said = seconds
        ? say(`前後${seconds}秒の場面`, `A scene of ${seconds} seconds`)
        : say('この文だけ', 'This sentence alone');
      nameIt(node, said);
      sceneSigns.set(seconds, node);
      return node;
    });
    scenes.replaceChildren(...inside);
  });
  const signs = make('div', 'fr-signs', before, playIt, again, keepIt, rateSign, scenes);

  const noteText = make('span', 'fr-note-text');
  const noteDoes = make('span', 'fr-note-does');
  const note = make('div', 'fr-note', noteText, noteDoes);
  noteText.setAttribute('role', 'status');
  const ear = make('p', 'fr-ear'); // what the signs show, for who doesn't see them
  ear.setAttribute('role', 'status');

  const machine = sign('fr-machine', 'machine', '聞き取りは機械', 'Written down by a machine', () =>
    flash(
      say(
        '機械が聞き取った字幕です。ちがう言葉が入っていることがあります。',
        'A machine wrote these words down. Some may be wrong.',
      ),
      6_000,
    ),
  );
  machine.hidden = true;
  const here = sign('fr-here', 'here', '今の文へ', 'To the sentence being said', () => toHere());
  here.hidden = true;
  const find = sign('fr-find', 'find', '文をさがす', 'Find a sentence', () => openFind());
  const typed = make('input', 'fr-typed');
  typed.type = 'search';
  typed.hidden = true;
  typed.setAttribute('enterkeyhint', 'search');
  typed.setAttribute('autocomplete', 'off');
  inLanguage(() => {
    typed.setAttribute('aria-label', say('文をさがす', 'Find a sentence'));
    typed.placeholder = say('言葉、かな、ローマ字', 'Japanese or romaji');
  });
  const findEnds = sign('fr-find-ends', 'close', 'さがすのをやめる', 'Close the search', () =>
    closeFind(),
  );
  findEnds.hidden = true;
  const lightSign = () => sign('fr-light', 'light', '明かり', 'Light', () => setLight(!lit));
  const lamps = [lightSign(), lightSign()]; // one over the list, one in the sheet of a phone
  const dots = sign('fr-marks', 'marks', '知らない言葉に点線', 'Dots under new words', () =>
    setMarks(!dotted),
  );
  const help = sign('fr-help', 'help', 'キーの一覧', 'Keys', () => openSheet(keys), '?');
  const more = sign('fr-more', 'more', '速さと字幕のずれ', 'Speed and timing', () =>
    openSheet(panel),
  );
  const head = make('div', 'fr-head', machine, here, typed, findEnds, find, lamps[0], help, more);

  const panel = make('div', 'fr-sheet fr-panel');
  const keys = make('dl', 'fr-sheet fr-keys');
  const sheets = new Map([
    [panel, more],
    [keys, help],
  ]);
  for (const [sheet, opener] of sheets) {
    sheet.hidden = true;
    opener.setAttribute('aria-expanded', 'false');
  }
  inLanguage(() => {
    const inside = KEYS.map(([ja, en, jaDoes, enDoes]) => {
      const key = make('dt', '', make('kbd', ''));
      key.childNodes[0].textContent = say(ja, en);
      const does = make('dd', '');
      does.textContent = say(jaDoes, enDoes);
      return make('div', 'fr-key', key, does);
    });
    keys.replaceChildren(...inside);
  });

  const rowsEl = make('ol', 'fr-rows');
  const nothing = label(make('p', 'fr-nothing'), '見つかりません', 'Nothing found');
  nothing.hidden = true;
  const list = make('div', 'fr-list', rowsEl, nothing);
  const side = make('div', 'fr-side', head, panel, keys, list);

  el.append(back, title, tools, seat, fine, place, signs, note, ear, side);

  /* ---- what is true now ---- */

  let film = null;
  let player = null;
  let visit = 0; // which opening this is: answers that come late belong to an earlier one
  let lines = [];
  let by = null;
  let whole = true;
  let wordsState = null; // 'coming' | 'none' | 'live'
  let phase = 'loading';
  let length = null;
  let played = false; // the film has run since it was opened
  let hidden = true;
  let shift = 0;
  let speed = 1;
  let startMs = 0;
  let sent = null; // the line a card or a word sent the learner back to

  let stay = null; // { k, busy }: this line stands there whatever the clock says, until the film has reached it
  let rest = null; // a word was touched: { ran: false | 'on' | 'line' | 'loop', k }
  let slipOpen = false;
  let fingerDown = false;
  let since = 0; // the film has run from there without a jump
  let heardAt = null; // the last second the clock told, and when
  let shown = { k: -1, quiet: true };
  let drawnLine = null; // the line whose words stand in the place
  let looping = false;
  let given = 0; // how much of its height the film has given to a quick look
  let word = null; // the word last touched, and in which line
  let timing = null; // { k }: the learner sets the seconds himself
  let touched = null; // and the word itself, while it is marked
  let large = false;
  let lit = false;
  let dotted = true;
  let bringing = null; // 'steps' | 'paste': the learner brings words
  let placed = -Infinity;

  const marks = new Map(); // name of a line → 'going' | 'kept' | 'refused'
  const undos = new Map(); // name of a line kept in this visit → what takes it back
  let fresh = null; // the name of a line just kept: its scene can be chosen
  let stamped = null; // that line itself, while the sign is still its own
  let presses = 0; // he has gone on since: then the sign is the next one's
  let flashed = null;
  let trouble = null;
  let share = null;
  let lately = false; // the button that gives back the last two sentences

  const nameOf = (line) => `${line.fromMs}·${line.text}`;
  const start = (k) =>
    Math.max(
      0,
      Math.min(lines[k].fromMs, Math.max(lines[k].fromMs - SOUND_LEAD, lines[k - 1]?.toMs ?? -Infinity)) +
        shift,
    );
  const words = () => player.now() - shift;
  const speechFrom = (k, way) => {
    for (let i = k; i >= 0 && i < lines.length; i += way) if (isSpeech(lines[i])) return i;
    return -1;
  };

  const waits = new Map();
  const drop = (...names) => {
    for (const name of names) {
      waits.get(name)?.();
      waits.delete(name);
    }
  };
  const wait = (name, ms, then) => {
    drop(name);
    waits.set(
      name,
      later(() => {
        waits.delete(name);
        then();
      }, ms),
    );
  };

  /* ---- the film ---- */

  // The learner asks for something: whatever was waiting to go on by itself doesn't.
  function settle() {
    drop('go on', 'unanswered');
    if (rest?.moved) stay = null;
    rest = null;
    looping = false;
    lately = false;
    sent = stamped = null;
    presses += 1;
    giveBack();
  }
  function moved(ms) {
    since = ms;
    heardAt = { ms, at: clock() };
  }

  /** to the beginning of that sentence, and the film runs on */
  function playFrom(k) {
    settle();
    stay = { k, busy: false };
    const ms = start(k);
    moved(ms);
    player.from(ms);
    paint();
  }

  /** exactly that sentence, then the film stands and the sentence stays */
  function playLine(k, times = 1) {
    settle();
    const mine = { k, busy: true };
    stay = mine;
    looping = times > 1;
    moved(start(k));
    const line = lines[k];
    const asked = player.line(line.fromMs + shift, line.toMs + shift, {
      times,
      floorMs: lines[k - 1] ? lines[k - 1].toMs + shift : 0,
      ceilMs: lines[k + 1] ? lines[k + 1].fromMs + shift : Infinity,
    });
    void asked.then(() => {
      mine.busy = false;
      if (stay !== mine) return;
      looping = false;
      paint();
    });
    paint();
  }

  function toggle() {
    settle();
    player.toggle();
    paint();
  }

  /** the line a press means */
  function meant() {
    if (timing) return timing.k;
    if (stay && isSpeech(lines[stay.k])) return stay.k;
    return meantAt(lines, words(), { since: since - shift, just: JUST * speed });
  }

  const noneYet = () =>
    flash(
      lines.length
        ? say('まだ何も話されていません。', 'Nothing has been said yet.')
        : say('まだ字幕がありません。', 'There are no words yet.'),
    );

  function step(way) {
    if (timing) {
      const to = speechFrom(timing.k + way, way);
      if (to >= 0) timing.k = to;
      paint();
      return;
    }
    if (!lines.length) {
      noneYet();
      return;
    }
    // Before the first sentence that one stands there already, still to come.
    const there = stay || words() >= (lines[shown.k]?.fromMs ?? Infinity);
    const next = speechFrom(there ? shown.k + way : shown.k, way);
    const to = next < 0 && way < 0 ? speechFrom(0, 1) : next;
    if (to < 0) {
      flash(say('これが最後の文です。', 'That was the last sentence.'));
      return;
    }
    following = true;
    playFrom(to);
  }

  let pressed = null; // the button is held: { k, held }
  function pressAgain() {
    const held = pressed?.held;
    const k = pressed?.k ?? meant();
    pressed = null;
    drop('held');
    if (held) return;
    if (k < 0) noneYet();
    else playLine(k);
  }
  function repeat(k = meant()) {
    if (k < 0) noneYet();
    else playLine(k, Infinity);
  }
  again.addEventListener('pointerdown', () => {
    const mine = { k: meant(), held: false };
    pressed = mine;
    wait('held', HELD, () => {
      mine.held = true;
      repeat(mine.k);
    });
  });
  for (const over of ['pointercancel', 'pointerleave'])
    again.addEventListener(over, () => {
      drop('held');
      if (!pressed?.held) pressed = null;
    });
  again.addEventListener('pointerup', () => drop('held'));

  function setSpeed(wanted) {
    speed = player.speed(wanted);
    tell(`${speed}×`);
    paintSigns();
    paintPanel();
  }
  function faster(way) {
    const steps = player.speeds();
    const next = way > 0 ? steps.find((one) => one > speed) : steps.findLast((one) => one < speed);
    setSpeed(next ?? speed);
  }

  /* ---- a word is touched, and let go ---- */

  function hold() {
    drop('go on', 'unanswered', 'scene');
    presses += 1;
    fresh = stamped = null; // he is with this sentence now
    if (!rest) {
      let ran = player.playing() ? 'on' : false;
      if (ran && stay?.busy) ran = looping ? 'loop' : 'line';
      rest = { ran, k: shown.k };
    }
    rest.at = clock(); // the last touch counts: the next word may follow before the film went on
    if (player.playing()) player.pause();
    looping = false;
    if (rest.k >= 0) stay = { k: rest.k, busy: false };
    paint();
  }

  function goOn() {
    if (slipOpen || fingerDown) return;
    giveBack();
    const was = rest;
    if (!was) return;
    rest = null;
    if (was.moved) stay = null;
    if (!was.ran) paint();
    else if (was.k < 0) player.play();
    else if (was.ran === 'on') playFrom(was.k);
    else playLine(was.k, was.ran === 'loop' ? Infinity : 1);
  }

  const isNamed = (name) => (node) => ` ${node.className ?? ''} `.includes(` ${name} `);
  const isWord = isNamed('japanese-lookup-word');
  const isWrapper = isNamed('japanese-lookup-text');

  /** the word under the finger, or null: the sentence's own ground is no word, nor is a 。 */
  function wordAt(target) {
    let found = null;
    for (let node = target; node && node !== text; node = node.parentNode) {
      if (isWord(node)) return node;
      found = node;
      if (!node.parentNode) return null;
    }
    // Words of another make stand in the place side by side; the app's own all stand in one wrapper.
    return found?.tagName && !isWrapper(found) ? found : null;
  }
  const lettersWithoutReading = (node) =>
    node.tagName === 'RT' || node.tagName === 'RP'
      ? ''
      : node.childNodes?.length
        ? [...node.childNodes].map(lettersWithoutReading).join('')
        : (node.textContent ?? '');

  /** the list in a column of its own beside the film, or null: on the Mac the quick look stands there */
  function column() {
    const box = side.getBoundingClientRect();
    return box.width > 0 && box.left >= seat.getBoundingClientRect().right - 1 ? box : null;
  }
  // Its reading and its meaning come under the finger: the sentence stays where it stands, as large as it is.
  function touch(node) {
    if (touched === node) return;
    if (!touched) {
      const edge = parseFloat(view.getComputedStyle?.(place)?.paddingTop) || 0;
      place.style.setProperty('--fr-stands', `${(text.offsetTop || edge) - edge}px`);
    }
    touched?.classList.remove('fr-touched');
    touched = node;
    touched?.classList.add('fr-touched');
    turn(place.dataset, 'touched', String(Boolean(node)));
    if (node) return;
    place.scrollTop = 0;
    fit();
  }
  function inSight() {
    const under = touched.getBoundingClientRect().bottom - place.getBoundingClientRect().bottom;
    if (under > 0) place.scrollTop += Math.ceil(under) + 4;
  }

  // A quick look stands now, and not beside the film: the film gives the room under the word, never less than its own floor.
  function giveRoom(high) {
    const film = seat.getBoundingClientRect();
    if (!touched || column() || place.getBoundingClientRect().top < film.bottom - 1) return;
    const free = view.innerHeight - touched.getBoundingClientRect().bottom;
    const wanted = Math.max(
      given,
      Math.min(given + Math.max(QUICK_LOOK, high) - free, film.height + given - LEAST_FILM),
    );
    if (!Number.isFinite(wanted) || Math.abs(wanted - given) < 1) return;
    given = Math.round(wanted);
    el.style.setProperty('--fr-given', `${given}px`);
  }
  function giveBack() {
    touch(null);
    if (!given) return;
    given = 0;
    el.style.setProperty('--fr-given', '0px');
  }

  const onPlaceDown = (event) => {
    if (drawnLine && wordAt(event.target)) hold();
  };
  // Before the app answers the press: it measures where the word stands.
  const onPlaceClick = (event) => {
    const node = drawnLine && wordAt(event.target);
    if (!node) return;
    hold();
    word = { id: nameOf(drawnLine), text: lettersWithoutReading(node).trim() };
    touch(node);
    wait('unanswered', UNANSWERED, goOn);
  };
  place.addEventListener('pointerdown', onPlaceDown, true);
  place.addEventListener('click', onPlaceClick, true);

  const onDown = () => {
    fingerDown = true;
    drop('go on', 'unanswered');
  };
  const onUp = () => {
    if (!fingerDown) return;
    fingerDown = false;
    if (rest && !slipOpen) wait('go on', BETWEEN, goOn);
  };
  el.addEventListener('pointerdown', onDown, true);

  /* ---- keeping ---- */

  const stateOf = (line) => marks.get(nameOf(line)) ?? (host.kept(line) ? 'kept' : null);

  /** the red sign: a free sentence is kept, a kept one is free again */
  function pressKeep(k = stamped ? lines.indexOf(stamped) : meant()) {
    if (k < 0 || !isSpeech(lines[k])) {
      noneYet();
      return null;
    }
    const state = stateOf(lines[k]);
    if (state === 'going') return null;
    return state === 'kept' ? takeBack(lines[k]) : keep(lines[k]);
  }

  async function keep(line) {
    const id = nameOf(line);
    const mine = visit;
    const then = presses;
    marks.set(id, 'going');
    paintMarks();
    let answer;
    try {
      answer = await host.keep(line, { word: word?.id === id ? word.text : null, lines });
    } catch {
      answer = null;
    }
    if (mine !== visit) return;
    if (!answer?.ok) {
      marks.set(id, 'refused');
      flash(
        answer?.why ||
          say(
            '残せませんでした。リストのしるしから、もう一度できます。',
            "It couldn't be kept. Press its sign in the list to try again.",
          ),
        8_000,
      );
      paintMarks();
      return;
    }
    marks.set(id, 'kept');
    undos.set(id, answer.undo);
    fresh = id;
    if (then === presses) stamped = line;
    wait('stamp', STAMPED, () => {
      stamped = null;
      paintSigns();
    });
    tell(say('残しました。もう一度押すと取り消します。', 'Kept. Press again to take it back.'));
    wait('scene', FRESH, sceneWaits);
    paintMarks();
  }

  async function takeBack(line) {
    const id = nameOf(line);
    const mine = visit;
    const undo = undos.get(id) ?? (host.takeBack && (() => host.takeBack(line)));
    if (!undo) {
      flash(
        say(
          '前に残した文です。ここでは取り消せません。',
          "You kept this one earlier. It can't be taken back here.",
        ),
      );
      return;
    }
    if (fresh === id) fresh = stamped = null;
    marks.set(id, 'going');
    paintMarks();
    let done;
    try {
      done = await undo();
    } catch {
      done = false;
    }
    if (mine !== visit) return;
    if (done === false || done?.ok === false) {
      marks.set(id, 'kept');
      flash(done?.why || say('取り消せませんでした。', "It couldn't be taken back."), 6_000);
    } else {
      undos.delete(id);
      marks.delete(id);
      tell(say('取り消しました。', 'Taken back.'));
    }
    paintMarks();
  }

  /* ---- how much of the film goes onto the card ---- */

  function setScene(seconds) {
    host.setScene(seconds);
    wait('scene', CHOSEN, sceneGoes);
    paintScenes();
    drawRound();
  }
  function sceneWaits() {
    // Under the finger it stays: a few seconds are short for a hand that is on its way.
    if (scenes.matches?.(':hover, :focus-within')) wait('scene', CHOSEN, sceneWaits);
    else sceneGoes();
  }
  function sceneGoes() {
    fresh = null;
    paintMarks();
  }
  function paintScenes() {
    turn(scenes, 'hidden', !(fresh && host.setScene));
    if (scenes.hidden) {
      turn(round, 'hidden', true);
      return;
    }
    const chosen = host.scene?.() ?? 0;
    for (const [seconds, node] of sceneSigns)
      mark(node, 'aria-pressed', String(seconds === chosen));
  }

  /* ---- one line for everything the room has to say ---- */

  /** for the ear alone: the signs say it to the eye */
  function tell(said) {
    ear.textContent = said;
  }

  /** does: { ja, en, press }: what can be done about it */
  function flash(said, ms = 3_500, does = null) {
    flashed = { said, does };
    wait('flash', ms, fadeFlash);
    paintNote();
  }
  function fadeFlash() {
    // Under the finger it stays: two seconds are short for a hand that is on its way.
    if (noteDoes.matches?.(':hover, :focus-within')) {
      wait('flash', 700, fadeFlash);
      return;
    }
    flashed = null;
    paintNote();
  }

  const sentences = () => lines.reduce((sum, line) => sum + (isSpeech(line) ? 1 : 0), 0);
  function awaits() {
    if (!lines.length) return '';
    if (!whole)
      return say(
        `${clockText(lines[0].fromMs + shift)}から${clockText(lines.at(-1).toMs + shift)}まで字幕があります。`,
        `Words so far from ${clockText(lines[0].fromMs + shift)} to ${clockText(lines.at(-1).toMs + shift)}.`,
      );
    const count = sentences();
    const parts = [
      clockText(length ?? lines.at(-1).toMs + shift),
      say(`${count}文`, `${count} sentences`),
    ];
    if (share?.all > 0) {
      const known = Math.round((share.known / share.all) * 100);
      parts.push(say(`100語のうち${known}語を知っています`, `you know ${known} of 100 words`));
    }
    return parts.join(say('　', '  ·  '));
  }

  function noteNow() {
    if (flashed) return flashed;
    if (trouble) return trouble;
    if (timing) return null;
    if (played || phase === 'playing') return null;
    if (lately && lines.length)
      return {
        said: say(`${clockText(startMs)}で止めました。`, `You stopped at ${clockText(startMs)}.`),
        does: {
          ja: '最後の二文をもう一度',
          en: 'The last two sentences again',
          press: lastTwo,
        },
      };
    return { said: awaits(), does: null };
  }

  let noteDrawn = null;
  let noteButton = null;
  function paintNote() {
    const now = noteNow();
    const said = now?.said ?? '';
    const key = said + (now?.does?.en ?? '');
    if (key !== noteDrawn || noteButton?.does !== now?.does?.press) {
      noteDrawn = key;
      noteText.textContent = said;
      const inside = [];
      noteButton = null;
      if (now?.does) {
        const { ja, en, press } = now.does;
        noteButton = { does: press };
        const node = button('fr-word', () => {
          if (flashed === now) {
            flashed = null;
            drop('flash');
          }
          press();
          paintNote();
        });
        node.textContent = say(ja, en);
        inside.push(node);
      }
      noteDoes.replaceChildren(...inside);
    }
    turn(note, 'hidden', !said);
  }

  function lastTwo() {
    const last = standsAt(lines, startMs - shift).k;
    if (last < 0) return;
    const one = speechFrom(last - 1, -1);
    following = true;
    playFrom(one >= 0 ? one : last);
  }

  /* ---- the sentence ---- */

  function sayInPlace() {
    if (phase === 'other')
      return say('広告です。終わると続きます。', 'An advertisement. Your film goes on after it.');
    if (lines.length) return '';
    if (wordsState === 'coming') return say('字幕を待っています', 'Words are coming');
    if (wordsState === 'live')
      return say('話が始まると、ここに出ます', 'Words appear here as they are said');
    if (wordsState === 'none')
      return say('この映画には、まだ字幕がありません。', 'This film has no words yet.');
    return '';
  }

  const pasteWay = wordButton('文を貼りつける', 'Paste the text', () => bring('paste'));
  const fileWay = wordButton('ファイルを選ぶ', 'Choose a file', () => file.click());
  const howWay = wordButton('写し方', 'How', () => bring(bringing === 'steps' ? null : 'steps'));
  howWay.classList.add('fr-how');
  ways.append(pasteWay, fileWay, howWay);

  function paint() {
    if (!player) return;
    const ms = words();
    let next = lines.length ? standsAt(lines, ms) : { k: -1, quiet: true };
    if (timing) next = { k: timing.k, quiet: false };
    else if (stay) next = { k: stay.k, quiet: false };
    const changed = next.k !== shown.k;
    shown = next;
    const said = sayInPlace();
    const line = said ? null : (lines[next.k] ?? null);
    turn(text, 'hidden', !line); // first: what is hidden can't be measured
    if (!slipOpen || !drawnLine) drawWords(line);
    const byHand = Boolean(said) && wordsState === 'none' && phase !== 'other';
    turn(told, 'hidden', !said || (byHand && bringing !== null));
    turn(told, 'textContent', said);
    turn(ways, 'hidden', !byHand || bringing === 'paste');
    turn(own, 'hidden', !byHand || bringing === null);
    const look = place.dataset;
    turn(look, 'quiet', String(Boolean(line && played && next.quiet)));
    turn(look, 'kind', line?.kind ?? 'speech');
    turn(look, 'unsure', String(Boolean(line?.unsure)));
    turn(look, 'sent', String(Boolean(line && sent === line)));
    paintSigns();
    paintNote();
    paintNow();
    if (changed) paintRows();
    if (changed && following && !found) scrollToNow();
  }

  function drawWords(line) {
    if (line === drawnLine) return;
    const same = line && drawnLine && nameOf(line) === nameOf(drawnLine);
    drawnLine = line;
    if (same) return;
    text.replaceChildren();
    place.scrollTop = 0;
    if (!line) return;
    try {
      host.words(text, line, lines);
    } catch {
      text.textContent = line.text; // to read at least
    }
    hang();
    fit();
    late?.takeRecords(); // those were ours
  }
  // The app may set a word or its reading a moment later.
  const late =
    view.MutationObserver &&
    new view.MutationObserver(() => {
      hang();
      if (touched) inSight();
      else fit();
    });

  /** A reading wider than its word hangs over the kana beside it instead of prying the sentence apart. */
  function hang() {
    const parts = [];
    const walk = (node) => {
      if (node.tagName === 'RUBY') {
        const reading = [...node.childNodes].find((child) => child.tagName === 'RT');
        const there = reading && reading.getClientRects?.().length !== 0; // one put away takes no room
        parts.push([node, lettersWithoutReading(node), there ? reading.textContent : '']);
      } else if (node.childNodes?.length) for (const child of node.childNodes) walk(child);
      else if (node.textContent) parts.push([null, node.textContent, '']);
    };
    walk(text);
    const over = overhang(parts.map(([, letters, reading]) => [letters, reading]));
    parts.forEach(([node], i) => {
      if (!node) return;
      const [left, right] = over[i];
      node.classList.remove('fr-left-1', 'fr-left-2', 'fr-right-1', 'fr-right-2');
      if (left) node.classList.add(`fr-left-${left}`);
      if (right) node.classList.add(`fr-right-${right}`);
    });
  }

  /** the sentence's place inside its edges; field: as high as it was chosen, though on a phone it may grow over the list */
  function inner(field = false) {
    const style = view.getComputedStyle?.(place);
    const edge = (which) => parseFloat(style?.[`padding${which}`]) || 0;
    return {
      width: place.clientWidth - edge('Left') - edge('Right'),
      height:
        ((field && parseFloat(style?.minHeight)) || place.clientHeight) -
        edge('Top') -
        edge('Bottom'),
    };
  }

  // The largest step at which the sentence stands whole in its place.
  function fit() {
    const sheet = makeRoom();
    if (!drawnLine) return;
    let over = tooLong();
    if (over && sheet) {
      makeRoom(over);
      over = tooLong();
    }
    turn(place.dataset, 'more', String(over > 0));
  }
  /** how much is missing at the smallest step, 0 when it stands whole */
  function tooLong() {
    let over = 0;
    for (const size of ['1', '2', '3', '4']) {
      place.dataset.size = size;
      over = text.scrollHeight - inner(size !== '4').height;
      if (!(over > 1)) return 0;
    }
    return over;
  }

  /** On a phone an open sheet stands at the foot of the window and the sentence whole above it. What a long one still misses
   * the sheet gives, down to three of its rows; the others are to be had by scrolling. */
  let roomMade = false;
  function makeRoom(missing = 0) {
    const sheet = [...sheets.keys()].find((one) => !one.hidden);
    if (!sheet && !roomMade) return null;
    const give = (node, name, px) => node.style.setProperty(name, px === null ? '' : `${px}px`);
    if (!missing) {
      give(place, '--fr-free', null);
      give(el, '--fr-sheet-most', null);
      roomMade = false;
    }
    if (!sheet || column()) return null;
    const box = sheet.getBoundingClientRect();
    const free = Math.floor(box.top - place.getBoundingClientRect().top);
    if (!(free > 0)) return null; // it covers the sentence, or stands beside it
    const most = missing ? Math.max(LEAST_SHEET, Math.floor(box.height - missing)) : box.height;
    if (most < box.height) give(el, '--fr-sheet-most', most);
    turn(sheet.dataset, 'more', String(most < box.height));
    give(place, '--fr-free', free + Math.max(0, Math.round(box.height - most)));
    roomMade = true;
    return sheet;
  }

  // Once for a film, from its own sentences, and again when the window changes. Never while the film runs: it would jump.
  let rowsNow = 0;
  function chooseField() {
    const { size } = place.dataset;
    place.dataset.size = '1';
    const style = view.getComputedStyle?.(text);
    const letter = parseFloat(style?.fontSize) || 38;
    const high = parseFloat(style?.lineHeight) || 60;
    place.dataset.size = size ?? '1';
    const fits = Math.max(6, Math.min(32, ((inner().width || 1_000) * READINGS) / letter));
    const most = Math.max(1, Math.floor((view.innerHeight * MOST_FIELD - 40) / high));
    const grows = parseFloat(view.getComputedStyle?.(place)?.minHeight) > 0;
    const rows = fieldRows(lines, fits, Math.min(grows ? OVER_LIST : MOST_ROWS, most));
    if (rows === rowsNow) return;
    rowsNow = rows;
    el.style.setProperty('--fr-rows', String(rows));
  }

  function paintSigns() {
    turn(again, 'ariaPressed', String(looping));
    const its = stamped ?? drawnLine;
    const his = Boolean(its && stateOf(its) === 'kept');
    turn(keepIt, 'ariaPressed', String(his));
    turn(keepIt.dataset, 'kept', String(his));
    turn(keepIt.dataset, 'fresh', String(Boolean(fresh)));
    turn(keepIt.dataset, 'going', String([...marks.values()].includes('going')));
    nameIt(
      keepIt,
      his ? say('残した文。取り消す', 'Kept. Take it back') : say('今の', 'Keep this sentence'),
      'S',
    );
    const runs = Boolean(player?.playing());
    turn(playIt.dataset, 'runs', String(runs));
    nameIt(playIt, runs ? say('止める', 'Pause') : say('再生', 'Play'), say('スペース', 'Space'));
    turn(rateSign, 'hidden', speed === 1);
    turn(rateSign, 'textContent', `${speed}×`);
    paintScenes();
  }

  /* ---- the fine line under the film ---- */

  const wholeLength = () => length ?? (lines.length ? lines.at(-1).toMs + shift : 0);
  let lineIs = null; // how it was drawn: { width, from, middle, whole }
  let strokesAt = [];

  function drawLine() {
    if (hidden) return;
    const box = fine.getBoundingClientRect();
    const dense = view.devicePixelRatio || 1;
    const whole = (at) => Math.round(at * dense) / dense;
    // The film may begin between two points of the screen; the strokes don't.
    const from = whole(box.left) - box.left;
    const middle = whole(box.top + box.height / 2) - box.top;
    strokesAt = strokesOf(lines, wholeLength(), box.width, { shift, dense });
    const stroke = ([a, b], half) =>
      `M${a + from} ${middle - half}H${b + from}V${middle + half}H${a + from}z`;
    const all = lines.length
      ? strokesAt.map((one) => (one ? stroke(one, LINE_HALF) : '')).join('')
      : stroke([0, whole(box.width)], LINE_HALF);
    const kept = lines
      .map((line, k) =>
        strokesAt[k] && stateOf(line) === 'kept'
          ? stroke([strokesAt[k][0], Math.max(strokesAt[k][1], strokesAt[k][0] + 3)], KEPT_HALF)
          : '',
      )
      .join('');
    for (const [node, d] of [
      [allOf, all],
      [goneOf, all],
      [keptOf, kept],
    ])
      mark(node, 'd', d);
    lineIs = { width: box.width, from, middle, whole };
    paintNow();
    drawRound();
  }

  /** As long as the length of the scene can be chosen: a bracket round the strokes of exactly the sentences it takes along. */
  function drawRound() {
    const line = !scenes.hidden && lineIs && lines.find((one) => nameOf(one) === fresh);
    const scene = line ? (host.around?.(line, lines) ?? []) : [];
    const its = scene.map((one) => strokesAt[lines.indexOf(one)]).filter(Boolean);
    turn(round, 'hidden', !its.length);
    if (!its.length) return;
    const from = Math.min(...its.map(([a]) => a));
    const to = Math.max(from + 3, ...its.map(([, b]) => b));
    round.style.transform = `translateX(${from + lineIs.from - ROUND_AIR}px)`;
    round.style.width = `${to - from + 2 * ROUND_AIR}px`;
  }

  function paintNow() {
    if (hidden || !player || !lineIs) return;
    const { width, from, middle, whole } = lineIs;
    const at = whole(Math.min(1, player.now() / Math.max(1, wholeLength())) * width) + from;
    mark(gone, 'width', String(Math.max(0, at)));
    mark(nowAt, 'd', `M${at - 1} ${middle - NOW_HALF}h2v${2 * NOW_HALF}h-2z`);
    mark(fine, 'aria-valuemax', String(Math.max(1, lines.length)));
    mark(fine, 'aria-valuenow', String(Math.max(1, shown.k + 1)));
    mark(fine, 'aria-valuetext', clockText(lines[shown.k]?.fromMs ?? player.now()));
  }

  function pressLine(event) {
    const box = fine.getBoundingClientRect();
    const at = event.clientX - box.left;
    if (!lines.length) {
      settle();
      moved(Math.max(0, (at / (box.width || 1)) * wholeLength()));
      player.from(since);
      paint();
      return;
    }
    // The nearest sentence; beside a red one the red one: it is small, and he means it.
    let best = -1;
    let least = Infinity;
    strokesAt.forEach((one, k) => {
      if (!one) return;
      const away = Math.max(one[0] - at, at - one[1], 0);
      const far = away <= NEAR_KEPT && stateOf(lines[k]) === 'kept' ? away - NEAR_KEPT - 1 : away;
      if (far < least) [best, least] = [k, far];
    });
    if (best < 0) return;
    following = true;
    here.hidden = true;
    playFrom(best);
  }
  fine.addEventListener('click', pressLine);

  /* ---- the list ---- */

  let following = true;
  let found = null; // the lines a search has found
  let tops = [0];
  let pool = [];
  let version = 0; // what the rows were written from
  const rowAt = (at) => (found ? found[at] : at);
  const rowsCount = () => (found ? found.length : lines.length);
  const hitsOf = (line) => (found ? hitsIn(line, typed.value, host.reading) : []);

  function addRow() {
    const time = make('span', 'fr-time');
    const said = make('span', 'fr-said');
    said.lang = 'ja';
    const open = button('fr-open', () => {
      if (row.k < 0) return;
      following = true;
      here.hidden = true;
      playFrom(row.k);
    });
    open.append(time, said);
    const kept = button('fr-mark', () => {
      if (row.k >= 0) void pressKeep(row.k);
    });
    kept.innerHTML = drawn('keep');
    const item = make('li', 'fr-row', open, kept);
    item.hidden = true;
    rowsEl.append(item);
    const row = { item, open, time, said, mark: kept, k: -1, at: -1, version: -1, looks: '' };
    pool.push(row);
    return row;
  }

  function measureRows() {
    version += 1;
    if (!pool.length) addRow();
    const [row] = pool;
    row.item.hidden = false;
    const style = view.getComputedStyle?.(row.said);
    const letter = parseFloat(style?.fontSize) || 16;
    const high = parseFloat(style?.lineHeight) || 24;
    // So many letters and a half: the style sheet sees to the half, and no line hangs on a point of the screen.
    const fits = Math.max(6, (row.said.getBoundingClientRect().width || 260) / letter);
    const count = rowsCount();
    tops = new Array(count + 1);
    tops[0] = 0;
    for (let at = 0; at < count; at += 1) {
      const line = lines[rowAt(at)];
      const rows = rowsOf(line.text, fits, hitsOf(line));
      tops[at + 1] = tops[at] + Math.max(44, rows * high + 18);
    }
    rowsEl.style.height = `${tops[count]}px`;
    nothing.hidden = !(found && !found.length);
  }

  function firstRow(top) {
    let low = 0;
    let high = rowsCount();
    while (low < high) {
      const middle = (low + high) >> 1;
      if (tops[middle + 1] <= top) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  // Only what is in sight is there. A row keeps its line while it can, so scrolling writes one or two rows, and none is
  // added once the sight is filled: every new element costs the whole app a new look at its styles.
  function paintRows() {
    if (hidden) return;
    const count = rowsCount();
    const sight = list.clientHeight || 600;
    const need = Math.min(count, Math.ceil(sight / 44) + 2 * OVERSCAN);
    while (pool.length < need) addRow();
    const first = Math.max(0, Math.min(firstRow(list.scrollTop) - OVERSCAN, count - pool.length));
    for (let i = 0; i < pool.length; i += 1) {
      const at = first + ((i - (first % pool.length) + pool.length) % pool.length);
      writeRow(pool[i], at < count ? at : -1);
    }
  }

  /** the sentence, and in it what was searched for */
  function writeSaid(node, line) {
    const hits = hitsOf(line);
    if (!hits.length) {
      node.textContent = line.text;
      return;
    }
    const letters = [...line.text];
    const pieces = [];
    let at = 0;
    for (const [from, to] of hits) {
      if (from > at) pieces.push(letters.slice(at, from).join(''));
      const hit = make('mark', to - from <= TOGETHER ? 'fr-hit' : 'fr-hit fr-hit-long');
      hit.textContent = letters.slice(from, to).join('');
      pieces.push(hit);
      at = to;
    }
    if (at < letters.length) pieces.push(letters.slice(at).join(''));
    node.replaceChildren(...pieces);
  }

  function writeRow(row, at) {
    const k = at < 0 ? -1 : rowAt(at);
    row.item.hidden = k < 0;
    row.k = k;
    if (k < 0) {
      row.version = -1;
      return;
    }
    const line = lines[k];
    if (row.version !== version || row.at !== at) {
      row.version = version;
      row.at = at;
      row.item.style.transform = `translateY(${tops[at]}px)`;
      row.item.style.height = `${tops[at + 1] - tops[at]}px`;
      row.item.setAttribute('aria-setsize', String(rowsCount()));
      row.item.setAttribute('aria-posinset', String(at + 1));
      row.time.textContent = clockText(line.fromMs + shift);
      writeSaid(row.said, line);
      row.looks = '';
    }
    const state = isSpeech(line) ? stateOf(line) : null;
    const looks = `${k === shown.k}·${state}·${fresh === nameOf(line)}·${line.unsure}`;
    if (looks === row.looks) return;
    row.looks = looks;
    row.item.dataset.kind = line.kind ?? 'speech';
    row.item.dataset.unsure = String(Boolean(line.unsure));
    row.item.dataset.mark = state ?? '';
    row.item.dataset.fresh = String(fresh === nameOf(line));
    if (k === shown.k) row.open.setAttribute('aria-current', 'true');
    else row.open.removeAttribute('aria-current');
    row.mark.hidden = !state;
    row.mark.disabled = state !== 'refused';
    const name =
      state === 'refused'
        ? say('もう一度残す', 'Try to keep it again')
        : say('残してあります', 'Kept');
    row.mark.setAttribute('aria-label', name);
    row.mark.title = name;
  }
  function paintMarks() {
    paintSigns();
    paintRows();
    drawLine();
  }

  const calm = () => view.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  function scrollToNow() {
    const at = found ? found.indexOf(shown.k) : shown.k;
    if (at < 0 || at >= rowsCount()) return;
    const sight = list.clientHeight || 600;
    const top = restFor(at, sight);
    const near = Math.abs(top - list.scrollTop) < sight * 1.5;
    list.scrollTo?.({ top, behavior: near && !calm() && !hidden ? 'smooth' : 'instant' });
    paintRows();
  }
  /** Where the list rests: at the beginning of a row, so that none is cut in two. Beside the film the sentence being said has
   * its place a third of the way down; under the film it stands large above the list, which goes on with what comes next. */
  function restFor(at, sight) {
    if (!found && !column()) return tops[at + 1];
    return tops[firstRow(Math.max(0, tops[at] - Math.round(sight * 0.3)))];
  }
  function wander() {
    if (!following || !lines.length) return;
    following = false;
    here.hidden = false;
  }
  function toHere() {
    following = true;
    here.hidden = true;
    if (found) closeFind();
    scrollToNow();
  }
  list.addEventListener('scroll', paintRows, { passive: true });
  list.addEventListener('wheel', (event) => event.deltaY && wander(), { passive: true });
  list.addEventListener('touchmove', wander, { passive: true });
  list.addEventListener('pointerdown', (event) => {
    if (event.target === list || event.target === rowsEl) wander(); // the scrollbar
  });

  function openFind() {
    closeSheet();
    el.dataset.find = 'true';
    for (const node of [typed, findEnds]) node.hidden = false;
    typed.focus();
  }
  function closeFind() {
    if (el.dataset.find !== 'true') return false;
    el.dataset.find = 'false';
    for (const node of [typed, findEnds]) node.hidden = true;
    typed.value = '';
    search();
    return true;
  }
  function search() {
    const next = linesWith(lines, typed.value, host.reading);
    if (!next && !found) return;
    found = next;
    measureRows();
    if (found) list.scrollTo?.({ top: 0, behavior: 'instant' });
    paintRows();
    if (!found && following) scrollToNow();
  }
  typed.addEventListener('input', search);

  /* ---- two small sheets: speed, timing, light, YouTube; and the keys ---- */

  const setting = (name, ja, en, ...inside) =>
    make('div', `fr-set ${name}`, label(make('span', 'fr-set-name'), ja, en), ...inside);
  const aboutEl = make('p', 'fr-about');
  const speedsEl = make('div', 'fr-speeds');
  const apartEl = make('output', 'fr-apart');
  const earlier = sign(
    'fr-tenth',
    'less',
    '字幕を0.1秒早く',
    'Words a tenth of a second earlier',
    () => moveWords(shift - 100),
  );
  const lateOne = sign(
    'fr-tenth',
    'plus',
    '字幕を0.1秒遅く',
    'Words a tenth of a second later',
    () => moveWords(shift + 100),
  );
  const byEar = button('fr-word', () => (timing ? startsNow() : openTiming()));
  const outside = button('fr-set fr-outside', () => host.outside(player.now()));
  outside.innerHTML = drawn('out');
  outside.append(label(make('span', 'fr-set-name'), 'YouTubeで見る', 'Watch on YouTube'));
  const lightToo = setting('fr-set-light', '明かり', 'Light', lamps[1]);
  const dotsToo = setting('fr-set-marks', '知らない言葉', 'New words', dots);
  panel.append(
    aboutEl,
    setting('fr-set-speed', '速さ', 'Speed', speedsEl),
    setting('fr-set-timing', '字幕のずれ', 'Timing', earlier, apartEl, lateOne),
    setting('fr-set-ear', '耳で合わせる', 'By ear', byEar),
    make('div', 'fr-last', lightToo, dotsToo, outside),
  );
  const toolsToo = make('div', 'fr-set fr-tools-too');
  panel.append(toolsToo);

  let appTools = []; // the app's own tools: [{ id, ja, en, press }]
  const paintTools = () => {
    const toolOf = (look, { id, press }) => {
      const node = button(`${look} fr-${id}`, () => {
        closeSheet();
        player?.pause();
        press();
      });
      node.innerHTML = drawn(id);
      return node;
    };
    const signOf = (tool) => {
      const node = toolOf('fr-sign', tool);
      nameIt(node, say(tool.ja, tool.en));
      return node;
    };
    const wayOf = (tool) => {
      const node = toolOf('fr-way', tool);
      const name = make('span', 'fr-set-name');
      name.textContent = say(tool.ja, tool.en);
      node.append(name);
      return node;
    };
    tools.replaceChildren(...appTools.map(signOf));
    toolsToo.replaceChildren(...appTools.map(wayOf));
    toolsToo.hidden = !appTools.length;
  };
  inLanguage(paintTools);
  /** The app's own tools stood over the signs of the room: they have their place in it. */
  function setTools(list) {
    appTools = list;
    paintTools();
  }

  function paintPanel() {
    if (panel.hidden) return;
    aboutEl.textContent = [film.title, film.creator].filter(Boolean).join('　');
    const inside = player
      .speeds()
      .filter((one) => one >= 0.5 && one <= 1.5)
      .map((one) => {
        const node = button('fr-speed', () => setSpeed(one));
        node.textContent = `${one}×`;
        node.setAttribute('aria-pressed', String(one === speed));
        return node;
      });
    speedsEl.replaceChildren(...inside);
    apartEl.textContent = apart();
    byEar.textContent = timing ? say('この文は今から', 'It starts now') : say('はじめる', 'Begin');
    turn(panel.dataset, 'words', String(lines.length > 0));
    turn(panel.dataset, 'timing', String(Boolean(timing)));
  }
  function openSheet(sheet) {
    const open = !sheet.hidden;
    closeSheet();
    if (open) return;
    sheet.hidden = false;
    sheets.get(sheet).setAttribute('aria-expanded', 'true');
    paintPanel();
    besideSheet();
  }
  // The list begins under a sheet, never behind it, and the sentence has its room.
  function besideSheet() {
    if (touched) makeRoom();
    else fit();
    paintRows();
    if (following && !found) scrollToNow();
  }
  function closeSheet() {
    const open = [...sheets].find(([sheet]) => !sheet.hidden);
    if (!open) return false;
    open[0].hidden = true;
    open[1].setAttribute('aria-expanded', 'false');
    closeTiming();
    besideSheet();
    return true;
  }

  const apart = () => {
    const seconds = (Math.abs(shift) / 1000).toFixed(1);
    const way = Number(seconds) === 0 ? '' : shift > 0 ? '+' : '−';
    return say(`${way}${seconds}秒`, `${way}${seconds} s`);
  };
  function moveWords(ms) {
    shift = Math.round(ms);
    host.setShift(shift);
    version += 1; // the seconds in the list are the film's
    if (panel.hidden) flash(say(`字幕のずれ　${apart()}`, `Timing  ${apart()}`));
    paintPanel();
    paint();
    paintRows();
    drawLine();
  }
  function startsNow() {
    if (!timing) return;
    moveWords(player.now() - lines[timing.k].fromMs);
    const next = speechFrom(timing.k + 1, 1);
    if (next >= 0) timing.k = next;
    paint();
  }
  function openTiming() {
    if (!lines.length) {
      noneYet();
      return;
    }
    if (panel.hidden) openSheet(panel);
    timing = { k: Math.max(0, shown.k) };
    flashed = null;
    drop('flash');
    paintPanel();
    paint();
  }
  function closeTiming() {
    if (!timing) return false;
    timing = null;
    paintPanel();
    paint();
    return true;
  }

  /** dark is how a film is watched; the light is his to turn on, and the app remembers it */
  function setLight(on, byHand = true) {
    lit = on;
    if (byHand) host.setLight?.(on);
    el.dataset.filmLight = on ? 'on' : 'off';
    for (const lamp of lamps) lamp.setAttribute('aria-pressed', String(on));
  }

  /** the thin dotted line under the words he doesn't know yet; who doesn't want it turns it off, and the app remembers it */
  function setMarks(on, byHand = true) {
    dotted = on;
    el.dataset.marks = on ? 'on' : 'off';
    dots.setAttribute('aria-pressed', String(on));
    if (byHand) host.setMarks?.(on);
  }

  function setLarge(on) {
    large = on;
    el.dataset.large = String(on);
    resized();
    return true;
  }

  /* ---- words the learner brings ---- */

  const file = make('input', 'fr-file');
  file.type = 'file';
  file.accept = '.vtt,.srt,.txt,.ass,.sbv,text/plain,text/vtt';
  file.hidden = true;
  file.addEventListener('change', async () => {
    const [chosen] = file.files ?? [];
    file.value = '';
    if (!chosen) return;
    await take('file', chosen.name, lettersOf(new Uint8Array(await chosen.arrayBuffer())));
  });
  const field = make('textarea', 'fr-field');
  field.rows = 4;
  field.lang = 'ja';
  inLanguage(() => {
    field.setAttribute('aria-label', say('字幕の文', 'The words of the film'));
    field.placeholder = '0:02 …';
  });
  const useIt = wordButton(
    'この文を使う',
    'Use this text',
    () => void take('paste', '', field.value),
  );
  const ownEnds = sign('fr-own-ends', 'close', 'やめる', 'Close', () => bring(null));
  const steps = make('ol', 'fr-steps');
  for (const [ja, en] of STEPS) steps.append(label(make('li', ''), ja, en));
  own.append(steps, field, useIt, ownEnds, file);
  field.addEventListener('input', () => {
    useIt.hidden = !field.value.trim();
  });
  useIt.hidden = true;

  /** the three steps, or the field for the text; null: neither */
  function bring(what) {
    if (bringing === what) return false;
    bringing = what;
    own.dataset.shows = what ?? '';
    howWay.setAttribute('aria-expanded', String(what === 'steps'));
    paint();
    if (what === 'paste') field.focus();
    return true;
  }

  async function take(origin, name, given) {
    const mine = visit;
    const earlier = { lines, by, whole, state: wordsState };
    let answer;
    try {
      answer = await host.take({ origin, name, text: given });
    } catch {
      answer = null;
    }
    if (mine !== visit) return;
    if (!answer?.ok || !answer.lines?.length) {
      flash(
        answer?.why ||
          say(
            '時刻のついた文が見つかりませんでした。時刻もいっしょに写してください。',
            'No sentences with times were found. Copy the times along with the words.',
          ),
        9_000,
      );
      return;
    }
    field.value = '';
    setWords(answer.lines, { by: 'own', whole: true });
    const count = sentences();
    const from = clockText(lines[0].fromMs);
    const to = clockText(lines.at(-1).toMs);
    // A text that only holds for this evening says so; the count would read as kept.
    flash(
      answer.why
        ? say(`この字幕は残りません。${answer.why}`, `These words won’t be kept. ${answer.why}`)
        : say(`${count}文、${from}から${to}まで。`, `${count} sentences, ${from} to ${to}.`),
      12_000,
      {
        ja: '取り消す',
        en: 'Take back',
        press: () => {
          void answer.undo?.();
          wordsState = earlier.state;
          setWords(earlier.lines, earlier);
          if (!earlier.lines.length) setWordsState(earlier.state);
        },
      },
    );
  }

  /* ---- what the app hands over ---- */

  /** the same sentence among other lines */
  function sameIn(next, line) {
    if (!line) return -1;
    const at = lineAt(next, (line.fromMs + line.toMs) / 2);
    return at >= 0 ? at : Math.max(0, begun(next, line.fromMs));
  }

  function setWords(next, { by: who = by, whole: all = true } = {}) {
    const old = lines;
    const held = [stay, rest, timing].map((one) => (one ? sameIn(next, old[one.k]) : -1));
    const sentAgain = sent ? sameIn(next, sent) : -1;
    lines = next;
    by = who;
    whole = all;
    share = null;
    [stay, rest, timing] = [stay, rest, timing].map((one, i) => {
      if (!one || held[i] < 0) return null;
      one.k = held[i];
      return one;
    });
    sent = lines[sentAgain] ?? null;
    if (lines.length) {
      wordsState = null;
      bringing = null;
    }
    machine.hidden = !(lines.length && (by === 'youtube' || by === 'ear'));
    shown = { k: -1, quiet: true };
    found = typed.value ? linesWith(lines, typed.value, host.reading) : null;
    paintBare();
    if (!played || (!old.length && !player.playing())) chooseField(); // else at the next opening
    measureRows();
    paint();
    paintRows();
    if (following && !found) scrollToNow();
    drawLine();
    askShare();
  }

  function askShare() {
    if (!whole || !lines.length) return;
    const mine = lines;
    void Promise.resolve(host.share(lines)).then(
      (answer) => {
        if (mine !== lines || !player) return;
        share = answer;
        paintNote();
      },
      () => {},
    );
  }

  function setWordsState(state) {
    wordsState = state;
    bringing = null;
    paintBare();
    paint();
    drawLine();
  }
  function paintBare() {
    turn(el.dataset, 'bare', lines.length ? 'no' : wordsState === 'none' ? 'none' : 'coming');
    for (const node of [find, list]) node.hidden = !lines.length;
    if (!lines.length) here.hidden = true;
  }

  /* ---- what the film tells ---- */

  /** the film is somewhere it couldn't have got to by running: he has moved it himself */
  function jumped(ms, at) {
    if (stay?.busy) {
      const line = lines[stay.k]; // it goes back to its beginning as often as it is said
      return ms < start(stay.k) - JUMP || ms > line.toMs + shift + JUMP;
    }
    if (!heardAt) return false;
    return ms < heardAt.ms - 100 || ms > heardAt.ms + (at - heardAt.at) * speed + JUMP;
  }

  function onClock(ms) {
    const at = clock();
    speed = player.speed(); // it may have been changed inside the film
    if (jumped(ms, at)) {
      since = ms;
      if (!rest) stay = null;
      else {
        // The sentence doesn't change under the finger. Moved while the word was open, the film goes on from there.
        rest.moved = true;
        if (at - rest.at >= ON_ITS_WAY) {
          rest.k = -1;
          stay = null;
        }
      }
    }
    heardAt = { ms, at };
    if (stay && !stay.busy && phase === 'playing' && words() >= (lines[stay.k]?.fromMs ?? 0))
      stay = null;
    if (Math.abs(ms - placed) >= 1_000) {
      placed = ms;
      if (played) host.place(ms, { leaving: false });
    }
    paint();
  }

  function onState(next) {
    phase = next;
    if (next === 'playing') played = true;
    if (next === 'playing' || next === 'still') trouble = null;
    if (next === 'playing' && rest) {
      if (clock() - rest.at < ON_ITS_WAY) {
        // He had pressed inside the film's own frame, and touched a word before it moved.
        player.pause();
        rest.ran = 'on';
        return;
      }
      settle(); // started in there while the word was open: that is his wish now
    }
    turn(el.dataset, 'film', next);
    paint();
  }

  function onProblem({ code, ja, en }) {
    const both =
      code === 'forbidden'
        ? [
            'この動画は、YouTubeでしか見られないか、もう消されています。',
            'This film plays only on YouTube, or it is gone.',
          ]
        : [ja, en];
    trouble = {
      said: say(...both),
      does:
        code === 'tap' || code === 'other' || code === 'offline'
          ? null
          : {
              ja: 'YouTubeで見る',
              en: 'Watch on YouTube',
              press: () => host.outside(player.now()),
            },
    };
    paint();
  }

  /* ---- keys ---- */

  const typing = (node) =>
    Boolean(node) &&
    (/^(?:INPUT|TEXTAREA|SELECT)$/u.test(node.tagName ?? '') || node.isContentEditable === true);

  const DEEDS = {
    ' ': toggle,
    ArrowLeft: () => step(-1),
    ArrowRight: () => step(1),
    ArrowUp: (event) => {
      if (!event.repeat) pressAgain();
      else if (!looping) repeat();
    },
    l: () => (looping ? toggle() : repeat()),
    s: () => void pressKeep(),
    f: () => setLarge(!large),
    '[': () => faster(-1),
    ']': () => faster(1),
    t: () => (timing ? closeSheet() : openTiming()),
    ',': () => lines.length && moveWords(shift - 100),
    '.': () => lines.length && moveWords(shift + 100),
    '?': () => openSheet(keys),
    Enter: () => startsNow(),
  };
  const ONCE = new Set([' ', 's', 'l', 'f', 't', '?', 'Enter']);
  let tabbed = false;

  function onKey(event) {
    tabbed = event.key === 'Tab';
    if (hidden || !player || slipOpen) return;
    if (event.defaultPrevented || event.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const { target } = event;
    if (event.key === 'Escape') {
      if (closeTop()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (typing(target)) return;
    // Something of the app outside the room has the keys: a page, a menu.
    if (target && target !== page.body && target !== page.documentElement && !el.contains(target))
      return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const deed = DEEDS[key];
    if (!deed || (key === 'Enter' && !timing)) return;
    // A button reached with the tab key is pressed by these two.
    if ((key === ' ' || key === 'Enter') && /^(?:BUTTON|A)$/u.test(target?.tagName ?? '')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat && ONCE.has(key)) return;
    deed(event);
  }

  function onPaste(event) {
    if (hidden || !player || slipOpen || (typing(event.target) && event.target !== field)) return;
    const given = event.clipboardData?.getData('text/plain') ?? '';
    if (!HAS_TIMES.test(given)) return;
    event.preventDefault();
    void take('paste', '', given);
  }

  // A press inside the film gives it the keys, and ours would stop working. They come back at once, unless he went in with
  // the tab key to use YouTube's own.
  function onBlur() {
    if (hidden || tabbed || host.phone()) return;
    wait('keys', 0, () => {
      const inFilm = page.activeElement && page.activeElement === frame();
      if (inFilm && !page.fullscreenElement) el.focus({ preventScroll: true });
    });
  }

  /* ---- layers, one after the other ---- */

  function closeTop() {
    return (
      closeTiming() || closeSheet() || closeFind() || bring(null) || (large && setLarge(false))
    );
  }
  const isGround = (target) => {
    for (let node = target; node && node !== el; node = node.parentNode) {
      if (node === seat || node === fine || node === own || sheets.has(node)) return false;
      if (/^(?:BUTTON|INPUT|TEXTAREA|A)$/u.test(node.tagName ?? '')) return false;
      if (wordAt(node)) return false;
    }
    return true;
  };
  el.addEventListener('click', (event) => {
    if (!slipOpen && !event.defaultPrevented && isGround(event.target)) closeTop();
  });
  // The mouse doesn't leave the keys on a button it has pressed: the next space is the film's.
  el.addEventListener('mousedown', (event) => {
    for (let node = event.target; node && node !== el; node = node.parentNode)
      if (node.tagName === 'BUTTON') {
        event.preventDefault();
        return;
      }
  });

  function resized() {
    if (hidden) return;
    chooseField();
    hang();
    fit();
    measureRows();
    paintRows();
    if (following && !found) scrollToNow();
    drawLine();
  }
  const onResize = () => wait('resize', 60, resized);

  const frame = () => seat.querySelector?.('iframe') ?? null;
  const leavingNow = () => {
    if (player && played) host.place(player.now(), { leaving: true });
  };

  const listeners = [
    [view, 'keydown', onKey, true],
    [view, 'paste', onPaste, false],
    [view, 'blur', onBlur, false],
    [view, 'resize', onResize, false],
    [view, 'pagehide', leavingNow, false],
    [view, 'pointerup', onUp, true],
    [view, 'pointercancel', onUp, true],
  ];
  let listens = false;
  function listen(on) {
    if (on === listens) return;
    listens = on;
    if (on) late?.observe(text, { childList: true, subtree: true });
    else late?.disconnect();
    for (const [from, type, hear, capture] of listeners)
      if (on) from.addEventListener(type, hear, capture);
      else from.removeEventListener(type, hear, capture);
  }

  function leave() {
    leavingNow();
    host.leave();
  }

  let scrolled = 0;
  function hide() {
    if (hidden) return;
    leavingNow();
    drop('go on', 'unanswered', 'held', 'flash', 'scene', 'stamp', 'keys');
    rest = null;
    flashed = fresh = stamped = null;
    looping = false;
    player?.pause();
    scrolled = list.scrollTop;
    hidden = true;
    el.dataset.hidden = 'true';
    el.inert = true;
    el.setAttribute('aria-hidden', 'true');
    listen(false);
  }
  function show() {
    if (!hidden) return;
    hidden = false;
    slipOpen = fingerDown = false;
    el.dataset.hidden = 'false';
    el.inert = false;
    el.removeAttribute('aria-hidden');
    for (const sayAgain of named) sayAgain();
    version += 1;
    noteDrawn = null;
    ear.textContent = '';
    setLight(host.light?.() === true, false);
    setMarks(host.marks?.() !== false, false);
    giveBack();
    listen(true);
    if (!player) return;
    resized();
    list.scrollTo?.({ top: scrolled, behavior: 'instant' });
    paint();
    paintRows();
  }

  function clear() {
    visit += 1;
    if (player) leavingNow();
    drop(...waits.keys());
    player?.close();
    player = null;
    marks.clear();
    undos.clear();
    stay =
      rest =
      timing =
      fresh =
      stamped =
      flashed =
      trouble =
      share =
      word =
      sent =
      heardAt =
        null;
    drawnLine = null;
    text.replaceChildren();
    looping = lately = played = slipOpen = fingerDown = false;
    found = pressed = bringing = null;
    rowsNow = 0;
    following = true;
    here.hidden = true;
    length = null;
    speed = 1;
    phase = 'loading';
    placed = -Infinity;
    closeFind();
    closeSheet();
    if (large) setLarge(false);
    giveBack();
  }

  const room = {
    el,

    /** left: he has been in this film and stopped there; a second from a link is no such place */
    open({ film: next, lines: given = [], startMs: wanted = 0, at = null, left = false }) {
      clear();
      film = next;
      shift = host.shift() || 0;
      title.textContent = film.title ?? '';
      const first = at ? at.fromMs + shift : Math.max(0, wanted || 0);
      startMs = first;
      lines = [];
      wordsState = given.length ? null : 'coming';
      lately = left && !at && first > 1_000;
      since = first;
      const mine = visit;
      player = makePlayer({
        seat,
        film: { id: film.id, startMs: first },
        startMs: first,
        title: film.title ?? '',
        lang: host.english() ? 'en' : 'ja',
        bar: false, // the sentence is the loudest thing here; what the bar did, the signs and the fine line do
        onClock,
        onState,
        onProblem,
        beforeSound: () => host.beforeSound(),
        clock,
        later,
      });
      void player.ready.then((about) => {
        if (mine !== visit || !about) return;
        length = about.lengthMs;
        if (!film.title && about.title) title.textContent = about.title;
        paintNote();
        drawLine();
      });
      show();
      if (given.length) setWords(given, { by: null, whole: true });
      else setWordsState('coming');
      if (at && lines.length) {
        const k = sameIn(lines, at);
        sent = lines[k];
        stay = { k, busy: false };
        paint();
        scrollToNow();
      }
    },

    hide,
    show,

    lines(next, about = {}) {
      if (player) setWords(next, about);
    },
    words(state) {
      if (player) setWordsState(state);
    },

    /** the app shows something of a touched word; high: how high its box is, once one stands */
    slip(open, high = 0) {
      if (player && open && high) giveRoom(high);
      if (!player || Boolean(open) === slipOpen) return;
      slipOpen = Boolean(open);
      if (slipOpen) {
        closeSheet(); // on the Mac the quick look stands where it stood
        hold();
        return;
      }
      // What came in while it was open is written now.
      paint();
      if (!fingerDown) wait('go on', BETWEEN, goOn);
    },

    tools: setTools,

    close() {
      clear();
      if (!hidden) hide();
      listen(false);
      el.remove();
    },

    /** the film's frame, or null */
    frame,

    /** where a quick look may stand without touching the film, in the window's own pixels */
    free() {
      const beside = column();
      if (beside) {
        const { left, top, right, bottom } = beside;
        return { left, top, right, bottom };
      }
      const film = seat.getBoundingClientRect();
      const under = place.getBoundingClientRect().top >= film.bottom - 1;
      return {
        left: under ? 0 : film.right,
        top: under ? Math.max(film.bottom, touched?.getBoundingClientRect().bottom ?? 0) : 0,
        right: view.innerWidth,
        bottom: view.innerHeight,
      };
    },
  };
  el.dataset.hidden = 'true';
  return room;
}
