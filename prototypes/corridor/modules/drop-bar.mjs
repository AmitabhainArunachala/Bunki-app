/* global HTMLElement, MouseEvent, MutationObserver, ResizeObserver, clearTimeout, console, document, getComputedStyle, matchMedia, performance, queueMicrotask, requestAnimationFrame, setTimeout, window */
/**
 * The bar of a word's page that has an entry (art-entry.mjs): a blade of glass at the top edge, half the window wide, that
 * drops on a touch. It is one sharp sheet in the deep pigment of the word's own picture, lit along its lower edge, with old
 * waves in it like mother-of-pearl in lacquer. At rest only the lit edge shows, and a bookmark ribbon that is its handle:
 * black, and gold for a kept word.
 *
 * It has no doors of its own. Save asks where through the app's own opener (saveOneOpen); Home, search, Notes and Menu press
 * the app's own buttons, which stay in the page's bar out of sight and out of the keyboard's way; Back stays the app's own
 * button and is only put somewhere else. Where this file does not load, nothing here happens and the page's bar stands as
 * before. Its fixed colours stand in the app's sheet of values (corridor.css, --strip-…); the glass is worked out from the
 * page's own picture.
 *
 *   #sheet[data-drop-bar]   margin  wide paper: Back and the parts of the entry stand in the paper's left margin
 *                           line    a paper too narrow for that keeps its one line, with Back in it; the strip hangs under it
 *                           phone   Back stands in the line at the foot, beside the reading
 */

/* ── the rules, without a page ── */

export const REST = Object.freeze({ down: false, by: null, held: false });
const GONE = ['beside', 'escape', 'scroll', 'chosen'];
/** What a move makes of the strip. `by` is what brought it down, `held` that Save's places or the Menu hang under it. */
export function next(s, move) {
  if (move === 'held') return { ...s, down: true, held: true };
  if (move === 'released') return s.held ? REST : s;
  if (move === 'returned') return s.held ? { down: true, by: 'focus', held: false } : s; // … and the keyboard is back in the row
  if (s.held) return s;
  if (GONE.includes(move)) return REST;
  if (move === 'press') return s.down && !['edge', 'show'].includes(s.by) ? REST : { down: true, by: 'press', held: false };
  if (move === 'pull') return { down: true, by: 'press', held: false };
  if (['edge', 'focus', 'show'].includes(move)) return s.down ? s : { down: true, by: move, held: false };
  const ends = { leave: 'edge', blur: 'focus', shown: 'show' }[move];
  return ends && s.by === ends ? REST : s;
}

const ROW = 44, EDGE = 3.5, DEEP = ROW + EDGE;
/** A strip under the finger: where its row stands (0 up, 44 down), and whether it falls down when let go (speed in px/ms). */
export function pulled(wasDown, by, speed = 0) {
  const at = Math.min(ROW, Math.max(0, (wasDown ? ROW : 0) + by));
  return { at, down: Math.abs(speed) > 0.4 ? speed > 0 : at > ROW / 2 };
}

export const kept = (save) => save?.getAttribute('aria-pressed') === 'true';

const WIDE = 768, MARGIN = 840; // MARGIN: a paper that holds the list of parts beside a full measure of text
/** Where the strip hangs. `paper` is where the paper begins (0: no picture beside it), `need` what its row takes, `column`
 * where the lines of text begin and `before` where the headings left of them end. `from` is where the row begins in it, `back`
 * that the page's Back lies on its glass, `ribbon` the middle of the ribbon: in the empty gutter beside the text, so that it
 * never hangs over a letter, and in the strip's middle where there is no such gutter. */
export function place({ width, paper = 0, need = 0, column = 0, before = 0 }) {
  const hung = (at) => {
    const beside = column - 15 - at.left, free = column - before >= 24 && beside >= at.width / 4 && beside <= (at.width * 3) / 4;
    return { ...at, ribbon: free ? beside : at.width / 2 };
  };
  const half = Math.max(Math.round(width / 2), Math.ceil(need));
  if (width < WIDE) {
    const w = Math.min(half, width - 8);
    return { mode: 'phone', width: w, left: Math.round((width - w) / 2), from: 5, back: false, ribbon: w / 2 };
  }
  const sheet = width - paper;
  if (sheet < MARGIN) { // over the paper alone
    const w = Math.min(half, sheet - 24);
    return hung({ mode: 'line', width: w, left: Math.round(paper + (sheet - w) / 2), from: 2, back: false });
  }
  const word = paper + 104, w = Math.max(half, Math.ceil(need) + 113); // from the picture's edge on, Back its first word, the two signs free
  const left = Math.max(0, Math.min(paper - 5, width - w - 124));
  return hung({ mode: 'margin', width: w, left, from: word - left, back: true });
}

/** Where the ribbon hangs when it has come to rest, up or down, in a strip that `place` has put there. A touch is measured by
 * this and not by where the ribbon is flying past: a second touch soon after the first still means the ribbon. `top` is the
 * upper edge of the strip's page. */
export const ribbonAt = (at, down, top = 0) => {
  const middle = at.left + at.ribbon, edge = top + (at.top ?? 0) + (down ? DEEP : EDGE) - 0.5;
  return { left: middle - 10, right: middle + 10, top: edge, bottom: edge + 18 };
};

const LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const light = (r, g, b) => 0.2126 * LINEAR[r | 0] + 0.7152 * LINEAR[g | 0] + 0.0722 * LINEAR[b | 0];
export const contrast = (a, b) => {
  const [p, q] = [light(...a), light(...b)];
  return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
};

/* ── the picture's colours: `dots` is the picture drawn very small, a few columns wide and a dot for every three lines of the
   page, as a canvas gives it: red, green, blue and a fourth number for each dot ── */

const SPAN = 57, ROUND = 330; // dots: 170 lines; the pearl's colours come round again after so many px
/** The fixed colours that those of a picture are worked out with, as numbers. They stand in the app's sheet of values and
 * nowhere else; `read` gives the text of one. `word` and `gold` are the two inks on the glass, `lit` the line while it is down. */
export const inks = (read) => {
  const of = (name) => read(`--strip-${name}`).match(/#[0-9a-f]{6}\b/giu).map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const both = (name) => ({ cool: of(`${name}-cool`), warm: of(`${name}-warm`) });
  return { paper: of('paper')[0], word: of('word')[0], gold: of('gold')[0], pearl: both('pearl'), lit: both('lit') };
};
/** A worked-out colour as a style or a canvas takes it; `a` is how much of it shows. */
const css = (colour, a = 1) => `#${[...colour, a * 255].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const MASK = [0, 0, 0]; // only how much of it shows counts
/** Mother-of-pearl `x` px along the strip: its three pale colours run into each other and come round again. Each ring of a
 * wave stands a little further than the one outside it. */
export const shimmer = (pearl, x, ring = 0) => {
  const t = ((x / ROUND + ring * 0.2) % 1) * 3, a = Math.floor(t), e = (t - a) ** 2 * (3 - 2 * (t - a));
  return pearl[a].map((v, k) => Math.round(v + (pearl[(a + 1) % 3][k] - v) * e));
};
const painted = (hue, full, l) => [0, 8, 4].map((n) => {
  const k = (n + hue / 30) % 12;
  return Math.round(255 * (l - full * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
});
/** The glass of this picture: the hue that carries the most colour in it, never the red of the word. Deep for a dark
 * picture, full for a bright one; a picture without colour takes the indigo of the page's own waves. On a dark picture itself
 * there is nothing for it to colour: there a `film` of its own light lies on it, so strong that it shows on black, and the glass
 * under that is so much deeper (`filmed`) that on white the two together are no brighter than the glass was alone. */
export function pigment(dots, { paper, gold, pearl, lit }, onPicture = false) {
  const hues = new Float32Array(36), n = dots.length / 4;
  let sum = 0;
  for (let i = 0; i < dots.length; i += 4) {
    const r = dots[i], g = dots[i + 1], b = dots[i + 2], top = Math.max(r, g, b), span = top - Math.min(r, g, b);
    sum += light(r, g, b);
    if (span <= 25.5) continue;
    const hue = ((top === r ? (g - b) / span + 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4) * 60) % 360;
    if (hue >= 20 && hue <= 335) hues[Math.floor(hue / 10)] += (span / 255) ** 3;
  }
  const most = hues.indexOf(Math.max(...hues)), dull = !n || hues[most] / n < 0.0004, dark = n > 0 && sum / n < 0.2;
  const hue = dull ? 205 : most * 10 + 5, full = dull ? 0.84 : dark ? 0.7 : 0.92, want = !dark ? 0.125 : onPicture ? 0.1 : 0.075;
  // the paper's own tint is taken out again, or blue turns to teal on the cream
  const glass = (l) => painted(hue, full, l).map((v, k) => Math.min(255, Math.round((v * paper[0]) / paper[k])));
  let l = 0.03;
  while (l < 0.6 && light(...painted(hue, full, l)) < want) l += 0.004;
  while (l > 0.02 && contrast(gold, glass(l)) < 4.6) l -= 0.004; // pure white under it is the worst there is, and gold the darker of its two inks
  const own = painted(hue, 1, 0.66), page = hue < 100 ? 'warm' : 'cool';
  let film = 0, under = l;
  if (dark && onPicture) {
    while (light(...own.map((v) => v * film)) < 0.012) film += 0.005;
    while (under > 0.02 && light(...glass(under).map((v, k) => Math.ceil(v + (own[k] - v) * film))) > light(...glass(l))) under -= 0.004;
  }
  return { glass: glass(l), film, filmed: glass(under), light: own, pearl: pearl[page], lit: lit[page], hue };
}
/** How bright the line of light is above each column: the picture's own brightness, in the band of it with the most colour and
 * play of light. */
export function brightness(dots, cols) {
  const rows = dots.length / cols / 4, lines = Array.from({ length: rows }, (_, y) => {
    const line = [0, 0, 0]; // colour, brightness, its squares
    for (let i = y * cols * 4; i < (y + 1) * cols * 4; i += 4) {
      const hi = Math.max(dots[i], dots[i + 1], dots[i + 2]), lo = Math.min(dots[i], dots[i + 1], dots[i + 2]), v = (hi + lo) / 510;
      line[0] += (hi - lo) / 255;
      line[1] += v;
      line[2] += v * v;
    }
    return line;
  });
  let best = 0, most = -1;
  for (let top = 0; top + SPAN <= rows; top += 2) {
    const [colour, sum, squares] = [0, 1, 2].map((k) => { let all = 0; for (let y = top; y < top + SPAN; y += 1) all += lines[y][k]; return all / SPAN / cols; });
    const score = colour * 2 + Math.sqrt(Math.max(0, squares - sum * sum)) * 1.2;
    if (score > most) [most, best] = [score, top];
  }
  const sums = Array.from({ length: cols }, (_, c) => {
    let sum = 0;
    for (let y = best; y < Math.min(rows, best + SPAN); y += 1) { const i = (y * cols + c) * 4; sum += light(dots[i], dots[i + 1], dots[i + 2]); }
    return sum;
  }), hi = Math.max(...sums);
  return sums.map((v) => 0.55 + 0.45 * Math.sqrt(hi ? v / hi : 1));
}
/** How far the etched waves come out above each column: fully where the picture is bright, hardly at all where it is dark. */
export const raking = (glow) => {
  const lo = Math.min(...glow), hi = Math.max(...glow);
  return glow.map((v) => (hi - lo < 0.02 ? 0.6 : 0.12 + 0.88 * ((v - lo) / (hi - lo)) ** 1.3));
};
/** Stops of a gradient along the strip: `paint` gives the colour `x` px along it, where the light is `v` strong. */
const along = (wide, glow, paint) => Array.from({ length: Math.ceil(wide / 15) + 1 }, (_, i) => {
  const x = Math.min(wide, i * 15), at = Math.max(0, Math.min(glow.length - 1, (x / wide) * glow.length - 0.5)), c = Math.min(glow.length - 2, Math.floor(at));
  return [x / wide, paint(x, glow[c] + (glow[c + 1] - glow[c]) * (at - c))];
});
/** What the light shows in the glass: old waves (seigaiha) inlaid in it, one device pixel a line, that go out upwards and step
 * back behind the `words` ([left, width, 1 for the one written in gold]). Two sheets of them, each drawn once for a page and a
 * width: `still` as the picture's light falls on them, `woken` as they stand where the hand is. */
const inlay = (still, woken, wide, dpr, pearl, glow, words) => {
  const width = Math.round(wide * dpr), high = Math.round(ROW * dpr), tile = document.createElement('canvas'), wave = tile.getContext('2d');
  const graded = (of, stops, ...line) => { const g = of.createLinearGradient(...line); for (const [at, colour] of stops) g.addColorStop(at, colour); return g; };
  [tile.width, tile.height] = [Math.round(ROUND * dpr), Math.round(15 * dpr)];
  wave.scale(tile.width / ROUND, tile.height / 15);
  wave.lineWidth = 1.1 / dpr;
  const rings = [15, 11.1, 7.2, 3.3].map((radius, ring) => [radius, graded(wave, along(ROUND, [1, 1], (x) => css(shimmer(pearl, x, ring))), 0, 0, ROUND, 0)]);
  for (let n = -1; n < 4; n += 1) for (let x = n & 1 ? 15 : 0; x <= ROUND; x += 30) { // each wave hides what lies behind it
    const ring = (radius) => { wave.beginPath(); wave.arc(x, n * 7.5 + 2, radius, 0, 7); };
    wave.globalCompositeOperation = 'destination-out';
    ring(15);
    wave.fill();
    wave.globalCompositeOperation = 'source-over';
    for (const [radius, colour] of rings) { ring(radius); wave.strokeStyle = colour; wave.stroke(); }
  }
  for (const sheet of [still, woken]) {
    const pen = sheet.getContext('2d'), [strong, reach, back] = sheet === still ? [1, 11, 0.8] : [0.9, 30, 0.97];
    const fill = (style, how = 'source-over', a = 1, y = 0, h = high) => { [pen.fillStyle, pen.globalCompositeOperation, pen.globalAlpha] = [style, how, a]; pen.fillRect(0, y, width, h); };
    [sheet.width, sheet.height] = [width, high];
    fill(pen.createPattern(tile, 'repeat'));
    fill(graded(pen, Array.from({ length: 12 }, (_, i) => [i / 11, css(MASK, strong * Math.exp((-i * 4) / reach))]), 0, high, 0, 0), 'destination-in');
    if (sheet === still) fill(graded(pen, along(wide, raking(glow), (x, v) => css(MASK, v)), 0, 0, width, 0), 'destination-in');
    for (const [left, span, gold] of words) {
      const from = (left - 10) * dpr, to = (left + span + 10) * dpr, soft = (10 * dpr) / (to - from), full = css(MASK, gold ? Math.min(1, back + 0.15) : back);
      const veil = graded(pen, [[0, css(MASK, 0)], [soft, full], [1 - soft, full], [1, css(MASK, 0)]], from, 0, to, 0);
      const strip = (a, top, end) => fill(veil, 'destination-out', a, Math.round(top * dpr), Math.round(end * dpr) - Math.round(top * dpr));
      strip(1, 9, 35); // the height of the letters; above and below them the waves come back
      for (let i = 1; i < 5; i += 1) { strip(1 - i / 5, 9 - i, 10 - i); strip(1 - i / 5, 34 + i, 35 + i); }
    }
    if (sheet === woken) break;
    const shine = graded(pen, along(wide, glow, (x, v) => css(shimmer(pearl, x), v)), 0, 0, width, 0);
    for (const [y, a] of [[1, 0.75], [3, 0.3]]) fill(shine, 'source-over', a, Math.round(y * dpr), 1);
  }
};

/* ── how it looks ── */

const some = (name, much) => `color-mix(in srgb, var(--strip-${name}) ${much}%, transparent)`;
const GLIDE = '.24s cubic-bezier(.3, .8, .3, 1)', LAMP = 190;
// Its own layer, and the first one of the document: bars.css speaks with !important inside a layer, and there the layer
// that is named first has the last word.
export const PAGE = `@layer drop-bar {
#sheet[data-drop-bar] { border-block-start: env(safe-area-inset-top, 0px) solid var(--bars-ground) !important; background: var(--strip-paper) !important; }
#sheet[data-drop-bar]::before { content: none !important; }
#sheet[data-drop-bar] > .scale-thread { display: none !important; }
/* the bar keeps the height the app has measured and given the page (bars.css): whatever the strip does inside it, and when it
   leaves a page again, nothing under it moves */
#sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] {
  display: block !important; position: fixed !important; z-index: 5 !important; inset: env(safe-area-inset-top, 0px) 0 auto !important;
  height: calc(45px + env(safe-area-inset-top, 0px)) !important; margin: 0 !important; padding: 0 !important;
  background: none !important; box-shadow: none !important; pointer-events: none !important; --bars-ink: var(--strip-ink);
}
#sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] > :not(#sheet-back, .drop-bar) { display: none !important; }
#sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] > #sheet-back {
  position: absolute !important; left: calc(var(--drop-paper, 0px) + 7px) !important; top: 0 !important; height: 47px !important; min-height: 47px !important;
  z-index: 1 !important; pointer-events: auto !important; font-size: 18px !important; font-weight: 600 !important;
}
/* the glass blends with the page, so it stands in the page itself and not in the bar; under it, where the text is scrolled,
   a layer of paper, so that words never stand on words */
#sheet[data-drop-bar] > .drop-bar-pane { box-shadow: none !important; }
#sheet[data-drop-bar] > .drop-bar-pane.on {
  display: block !important; grid-area: auto !important; position: absolute !important; z-index: 4 !important; top: var(--drop-top, 0px) !important; left: var(--drop-left) !important;
  width: var(--drop-width) !important; height: ${ROW}px !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; pointer-events: none !important; transform-origin: 0 0; transform: scaleY(0);
}
#sheet[data-drop-bar] > .drop-bar-pane.glass { mix-blend-mode: multiply; }
#sheet[data-drop-bar] > .drop-bar-pane.cloth { z-index: 3 !important; background: ${some('paper', 90)} !important; }
#sheet[data-drop-bar='margin'] > .drop-bar-pane.cloth { left: max(var(--drop-left), calc(var(--drop-paper) + 122px)) !important; width: calc(var(--drop-left) + var(--drop-width) - max(var(--drop-left), calc(var(--drop-paper) + 122px))) !important; }
#sheet[data-drop-bar] > .drop-bar-pane.down { transform: none; }
#sheet[data-drop-bar] > .drop-bar-pane.hand { transform: scaleY(var(--t)); }
@media (prefers-reduced-motion: no-preference) {
  #sheet[data-drop-bar] > .drop-bar-pane { transition: background-color .16s linear; }
  #sheet[data-drop-bar] > .drop-bar-pane:not(.hand) { transition: transform ${GLIDE}, background-color .16s linear; }
  #sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] > #sheet-back { transition: color .08s linear .03s !important; }
}
@media (prefers-reduced-transparency: reduce) { #sheet[data-drop-bar] > .drop-bar-pane.glass { mix-blend-mode: normal; } }
#sheet[data-drop-bar='margin'] > .sheet-bar[data-bar='sheet'] > #sheet-back { height: 44px !important; min-height: 44px !important; }
/* the paper's edge follows the word's picture: Back waits for it, a quarter of a second at most, and takes a touch all the while */
#sheet[data-drop-bar='margin'][data-art='opening'] > .sheet-bar[data-bar='sheet'] > #sheet-back { animation: drop-bar-wait .25s step-end !important; }
@keyframes drop-bar-wait { from { opacity: 0; } }
@media (max-width: ${WIDE - 0.02}px) {
  #sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] > #sheet-back {
    position: fixed !important; left: env(safe-area-inset-left, 0px) !important; top: auto !important; bottom: 0 !important; width: 44px !important;
    height: var(--drop-foot, 46px) !important; min-height: 44px !important; padding: 0 0 env(safe-area-inset-bottom, 0px) !important;
  }
  #sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] > #sheet-back > * { position: absolute !important; width: 1px !important; height: 1px !important; overflow: hidden !important; clip-path: inset(50%) !important; }
  #sheet[data-drop-open] > .sheet-bar[data-bar='sheet'] { --bars-ink: var(--strip-word); }
  #sheet[data-drop-open] > .sheet-bar[data-bar='sheet'] > #sheet-back { background: var(--strip-night) !important; }
}
/* Notes is in the strip, the report and the look are in its Menu */
body:has(#sheet[data-drop-bar]) > :is(#bunki-reports-root > .br-rail, #bunki-look-seal),
body:has(#sheet[data-drop-bar]) > #bunki-reports-root > .br-rail,
body:has(#sheet[data-drop-bar]) > #bunki-prototype-root > .pl-rail { visibility: hidden !important; pointer-events: none !important; }
/* Save's places and the Menu hang from the strip: a sheet of paper let down from under its lit edge */
body:has(#sheet[data-drop-bar]) :is(#vocabulary-list-popover.is-drawer[data-drawer-for='sheet'], #gate-menu .nav-bar.gate-panel) {
  background: var(--strip-paper) !important; color: var(--strip-ink) !important; border: 1px solid var(--strip-ink) !important; border-radius: 0 !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important;
}
body:has(#sheet[data-drop-bar]) :is(#vocabulary-list-popover.is-drawer[data-drawer-for='sheet'], #gate-menu .nav-bar.gate-panel) * { color: inherit !important; border-color: ${some('ink', 22)} !important; }
body:has(#sheet[data-drop-bar]) :is(#vocabulary-list-popover.is-drawer[data-drawer-for='sheet'], #gate-menu .nav-bar.gate-panel) :is(input, .nav-search-door) { background: var(--strip-field) !important; }
body:has(#sheet[data-drop-bar]) > #vocabulary-list-popover.is-drawer[data-drawer-for='sheet'] { top: var(--drop-hang-top) !important; left: var(--drop-hang-left) !important; right: auto !important; width: var(--drop-hang-width) !important; max-width: none !important; margin: 0 !important; }
html:has(#sheet[data-drop-bar]) #gate-menu .nav-bar.gate-panel { top: var(--drop-hang-top) !important; left: var(--drop-hang-left) !important; right: auto !important; translate: none !important; transform: none !important; width: var(--drop-hang-width) !important; max-height: calc(100dvh - var(--drop-hang-top) - 24px) !important; border-top-left-radius: 0 !important; border-top-right-radius: 0 !important; }
}`;

// The entry's own page (its shadow root): the line it had at the top gives way to the margin, or makes room for Back.
export const ENTRY = `
@media (min-width: ${WIDE}px) {
  .hall[data-strip='line'] > nav .m { padding-left: calc(var(--drop-back, 76px) + 14px) !important; padding-right: 12px !important; }
  .hall[data-strip='line'] > nav .jump { margin-left: 0 !important; translate: none !important; }
  .hall[data-strip='line'] #entry .b-head { padding-top: 52px !important; }

  .hall[data-strip='margin'] { --bar: 0px !important; }
  .hall[data-strip='margin'] > nav { inset: 0 !important; height: auto !important; border: 0 !important; background: none !important; pointer-events: none; }
  .hall[data-strip='margin'] > nav .m { display: flex !important; flex-direction: column; align-items: flex-start !important; height: auto !important; padding: 58px 0 0 calc(100% - var(--sheet) + 10px) !important; }
  .hall[data-strip='margin'] > nav .m :is(a, button) { pointer-events: auto; }
  .hall[data-strip='margin'] > nav .jump {
    display: flex !important; flex-direction: column; align-items: flex-start; margin: 0 !important; padding: 0; overflow: visible !important; translate: none !important; transition: none !important;
    mask-image: none !important; -webkit-mask-image: none !important; font-size: 17px;
  }
  .hall[data-strip='margin'] > nav :is(.jump a, #hear) { box-sizing: border-box; min-width: 88px !important; width: auto !important; height: 40px !important; min-height: 40px; justify-content: flex-start !important; padding: 0 10px !important; }
  /* the list stands on a sheet of its own: whatever runs beside it, Back and the names stay readable */
  .hall[data-strip='margin'] > nav::before { content: ''; box-sizing: border-box; position: absolute; inset: 0 auto 0 calc(100% - var(--sheet)); width: 122px; background: var(--strip-paper); border-right: 1px solid ${some('ink', 16)}; }
  .hall[data-strip='margin'] > nav .m > * { position: relative; }
  .hall[data-strip='margin'] > nav .jump a::after { left: 0 !important; right: auto !important; top: 11px; bottom: 11px !important; width: 2px; height: auto !important; }
  .hall[data-strip='margin'] > nav #acts { margin: 20px 0 0 !important; font-size: 17px; }
  .hall[data-strip='margin'] > nav #hear { gap: 8px !important; white-space: nowrap; }
  .hall[data-strip='margin'] > nav #top { writing-mode: vertical-rl; min-width: 0 !important; padding: 20px 10px !important; order: 3; letter-spacing: .08em; }
  .hall[data-strip='margin'] > nav #pane { position: absolute !important; top: 0; right: 14px; height: 44px; margin: 0 !important; }
  .hall[data-strip='margin'][data-strip-wave] > nav #pane { background: var(--strip-paper); outline: 1px solid ${some('ink', 50)}; } /* only while something runs under the two signs */
  .hall[data-strip='margin'] #entry .b-head { padding-top: 78px !important; }
  /* the text keeps its full measure and moves out of the list's way */
  .hall[data-strip='margin'] #entry :is(.band > .m, .band > summary > .m, #old > .m, #foot > .m) { margin-left: max(88px, calc((100% - 896px) / 2)) !important; margin-right: auto !important; }
}
@media (max-width: ${WIDE - 0.02}px) {
  .hall[data-strip='phone'] .eye { background: var(--strip-lacquer); color: var(--strip-word); opacity: 1; }
  .hall[data-strip='phone'] #gist { padding-left: 48px !important; padding-right: var(--drop-acts, 186px) !important; } /* what Back takes, the gap before the buttons gives */
}`;

export const STRIP = `
:host { position: absolute !important; inset: 0 !important; display: block !important; pointer-events: none; color: var(--strip-word); font-family: var(--bars-font, serif); -webkit-text-size-adjust: 100%; }
button { all: unset; box-sizing: border-box; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.well { position: absolute; top: var(--drop-top, 0px); left: var(--drop-left, 25%); width: var(--drop-width, 50%); height: ${DEEP + 20}px; overflow: hidden; }
/* from the first moment of the fall its place takes the touch, or a quick click would go through to the page */
.down .well::before { content: ''; position: absolute; inset: 0 0 auto; height: ${DEEP}px; pointer-events: auto; }
/* everything that falls; its box is the glass and its lit edge. The colour itself is the page's (see the page's rules): here are its cut ends and its light */
.glass { position: absolute; inset: 0 0 auto; height: ${DEEP}px; pointer-events: auto; transform: translateY(-${ROW}px); }
.dusk .glass { background: color-mix(in srgb, var(--light) var(--film), transparent); } /* on a dark picture itself: its own light, evenly; the edge below covers its end */
.glass::before {
  content: ''; position: absolute; inset: 0 0 auto; height: ${ROW}px; pointer-events: none; --cut: linear-gradient(color-mix(in srgb, var(--light) 30%, transparent), var(--light));
  background: var(--cut) 0 0 / var(--hair, 1px) 100% no-repeat, var(--cut) 100% 0 / var(--hair, 1px) 100% no-repeat;
}
canvas { position: absolute; inset: 0 auto auto 0; width: var(--drop-width, 50%); height: ${ROW}px; pointer-events: none; }
/* the light that follows the hand: a window over waves drawn once, and the waves in it. Both only shift, against each other */
.lamp { position: absolute; inset: 0 auto auto 0; width: ${LAMP}px; height: ${ROW}px; overflow: hidden; opacity: 0; pointer-events: none; will-change: transform; -webkit-mask-image: linear-gradient(90deg, transparent, currentcolor 35% 65%, transparent); mask-image: linear-gradient(90deg, transparent, currentcolor 35% 65%, transparent); }
.lamp canvas { will-change: transform; }
.lamp.on { opacity: 1; }
/* the line of light, and under it the thickness of the glass. At rest the line is pale; down it is switched on */
.edge { position: absolute; top: ${ROW}px; width: 100%; height: ${EDGE}px; background: var(--glow) 0 0 / 100% 1.5px no-repeat, var(--deep); }
.edge::before { content: ''; position: absolute; inset: 0 0 auto; height: 1.5px; background: var(--lit); }
.inlay, .edge::before { opacity: 0; }
canvas[width='0'] { opacity: 0 !important; } /* not drawn yet; once it is, the waves come in like the light */
svg { display: block; }
/* a bookmark ribbon: the handle, and once the word is kept the same ribbon in gold */
.ribbon { position: absolute; top: ${DEEP - 0.5}px; left: calc(var(--ribbon, 50%) - 10px); width: 20px; height: 18px; fill: var(--strip-lacquer); stroke: var(--strip-line); stroke-width: .75; }
.ribbon .way { fill: none; stroke: var(--strip-mark); stroke-width: 1.5; transform-origin: 0 6.5px; }
/* black on a dark picture: a full outline, whole on all its sides */
.dusk .glass:not(.is-kept) .ribbon:not(.gold) { margin-top: .75px; overflow: visible; stroke: var(--strip-line-night); stroke-width: 1.5; }
.dusk .glass:not(.is-kept) .ribbon:not(.gold) .way { stroke: var(--strip-gold); }
.ribbon.gold { fill: var(--strip-leaf); stroke: var(--strip-leaf-line); clip-path: inset(0 0 100%); }
.ribbon .fold { fill: var(--strip-leaf-fold); }
.ribbon.gold .way { stroke: var(--strip-ink); }
.is-kept .ribbon.gold { clip-path: inset(0); }
.held .ribbon { visibility: hidden; } /* what hangs there covers it */
.row { position: absolute; top: 0; left: var(--from, 2px); right: 4px; height: ${ROW}px; display: flex; visibility: hidden; transition: visibility 0s .24s; }
/* the boxes share the room, so the gaps between the words are equal */
.row button { position: relative; flex: 1 0 auto; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; justify-items: center; min-width: 44px; height: ${ROW}px; padding: 0 4px; font: 600 16px/${ROW}px var(--bars-font, serif); white-space: nowrap; }
.row button[hidden] { display: none; }
.row button:disabled { opacity: .55; cursor: default; }
.row button > * { grid-area: 1 / 2; } /* both words of Save lie in one place, so a kept word moves nothing */
.row svg { width: 21px; height: 21px; }
.row svg * { stroke-width: 2.1; }
.row [data-go='search'] { margin: 0 -5px; }
/* the word that is pointed at, or that the keyboard has reached: the lit edge under it turns to gold */
.row button::after { content: ''; grid-area: 1 / 2; align-self: end; justify-self: stretch; height: ${EDGE}px; margin: 0 -6px; transform: translateY(${EDGE}px); background: var(--strip-gold); pointer-events: none; opacity: 0; }
.row button:focus-visible::after { opacity: 1; }
.yes { visibility: hidden; color: var(--strip-gold); }
.is-kept .yes { visibility: inherit; }
.is-kept .no { visibility: hidden; }
.down .glass { transform: none; }
.down .inlay, .down .edge::before { opacity: 1; }
:is(.down, .hand) .row { visibility: visible; transition-delay: 0s; }
.down .ribbon .way { transform: scaleY(-1); }
.hand .glass { transform: translateY(calc((var(--t) - 1) * ${ROW}px)); }
.hand .inlay, .hand .edge::before { opacity: var(--t); }
.handle { position: absolute; top: var(--drop-top, 0px); left: calc(var(--drop-left, 25%) + var(--ribbon, 0px) - 60px); width: 120px; height: 44px; z-index: 1; pointer-events: auto; touch-action: none; }
.under .handle { height: 32px; }
.down .handle { top: calc(var(--drop-top, 0px) + ${ROW - 2}px); height: 30px; }
button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
.handle:focus-visible { border: 2px solid var(--strip-ink); }
@media (min-width: ${WIDE}px) {
  .row button { padding: 0 12px; font-size: 18px; }
  .row [data-go='search'] { margin: 0; }
  .under .row button { padding: 0 8px; }
}
@media (hover: hover) and (pointer: fine) {
  .handle { left: var(--drop-left, 25%); width: var(--drop-width, 50%); height: 16px !important; }
  .down .handle { height: ${EDGE + 7}px !important; }
  .handle::after { content: ''; position: absolute; left: calc(var(--ribbon, 0px) - 10px); width: 20px; height: 22px; } /* the ribbon too */
  .row button:not(:disabled):hover::after { opacity: 1; }
}
@media (prefers-reduced-motion: no-preference) {
  .glass, .edge { transition: background-color .16s linear; } /* a picture that arrives while the strip is down */
  .ribbon { transition: stroke .16s linear, stroke-width .16s linear; }
  :not(.hand) > .well .glass { transition: transform ${GLIDE}, background-color .16s linear; }
  .down:not(.hand) .inlay, .down:not(.hand) .edge::before { transition: opacity .16s linear .08s; } /* the light comes on last */
  .lamp, .lamp canvas { transition: opacity .16s linear; }
  .well { transition: top ${GLIDE}; }
  .ribbon.gold { transition: clip-path .2s linear; } /* the gold runs down the ribbon */
}
@media (prefers-reduced-motion: reduce) { .row { transition: none !important; } }`;

const MARKUP = `<div class="strip"><button type="button" class="handle" aria-expanded="false"></button><div class="well"><div class="glass">
<canvas class="inlay" width="0"></canvas><div class="lamp"><canvas width="0"></canvas></div><div class="edge"></div>
${['', ' gold'].map((leaf) => `<svg class="ribbon${leaf}" viewBox="-10 0 20 18" aria-hidden="true">${leaf && '<path d="M-9 0h9v12l-9 5z" stroke="none"/><path class="fold" d="M0 0h9v17l-9-5z" stroke="none"/>'}<path d="M-9 0H9V17L0 12-9 17z"${leaf && ' fill="none"'}/><path class="way" d="m-4 5 4 3 4-3"/></svg>`).join('')}
<div class="row"><button type="button" data-go="home"><span></span></button><button type="button" data-go="search"></button><button type="button" data-go="save"><span class="no"></span><span class="yes"></span></button><button type="button" data-go="notes"><span></span></button><button type="button" data-go="menu"><span></span></button></div></div></div></div>`;

/* ── on the page ── */

const SEEN = 'bunki.entry.bar';
const OWN = { back: '#sheet-back', home: '#sheet-home', search: '#sheet-search', save: '#sheet-take', menu: '#sheet-gate' };
const num = (v) => `${Math.round(v * 10) / 10}px`;

/** Gives back what art-entry.mjs calls each time a page's entry comes, stands or goes: `bar(sheet)`. */
export function createDropBar({ tx, keep }) {
  const look = getComputedStyle(document.documentElement), values = inks((name) => look.getPropertyValue(name)); // without them no strip: the page's bar stands
  const style = document.createElement('style');
  style.dataset.dropBar = '';
  style.textContent = PAGE;
  document.head.prepend(style);

  const strip = document.createElement('div');
  strip.className = 'drop-bar';
  const shadow = strip.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>${STRIP}</style>${MARKUP}`;
  const $ = (q) => shadow.querySelector(q);
  const root = $('.strip'), handle = $('.handle'), glass = $('.glass'), row = $('.row');
  const panes = ['cloth', 'glass'].map((name) => { const pane = document.createElement('div'); pane.className = `drop-bar-pane ${name}`; return pane; });
  const sign = (name) => $(`[data-go='${name}']`), lamp = $('.lamp');

  let sheet = null, slug = null, state = REST, now = null, off = () => {}, known = 0, timers = [], byKeys = false, tabbed = false, came = 0, went = 0, run = 0, rolled = 0, aim = null, reading = false;
  const page = () => (strip.isConnected ? sheet : null);
  const entry = () => sheet?.querySelector(':scope > .art-entry');
  const hall = () => entry()?.shadowRoot?.querySelector('.hall');
  const app = (name) => (name === 'notes' ? document.getElementById('prototype-open') : sheet?.querySelector(`:scope > .sheet-bar > ${OWN[name]}`));

  const move = (what) => {
    const was = state;
    state = next(state, what);
    if (state === was) return;
    if (what !== 'shown' && what !== 'show') quiet();
    if (!was.down) came = performance.now();
    else if (['scroll', 'blur', 'leave', 'shown'].includes(what)) went = performance.now(); // it went by itself
    if (state.down) lay(); else lifted = setTimeout(lift, 260);
    show();
    if (state.down && !drawn) soonDrawn();
  };
  /** Puts on the strip what `state` says. One that goes up takes no focus with it into the dark. */
  const show = () => {
    for (const at of [root, ...panes]) at.classList.toggle('down', state.down);
    root.classList.toggle('held', state.held);
    handle.setAttribute('aria-expanded', String(state.down));
    ink(state.down);
    if (!state.down && row.contains(shadow.activeElement)) { tabbed = false; handle.focus({ preventScroll: true }); }
    follow();
  };

  /* ── the light that follows the hand ── */
  let lies = [-1, -1, ''], finger = false, pressed = 0, reached = null;
  /** Under the pointer, under the finger, at the word the keyboard has reached; on a phone at the ribbon when nothing calls it. */
  const follow = () => {
    let to = null;
    if (now && (state.down || pull?.far)) {
      const [x, y, kind] = lies, over = x >= now.left && x < now.left + now.width && y >= now.top && y < now.top + DEEP;
      if (reached) { const q = reached.getBoundingClientRect(); to = reached === handle ? now.ribbon : q.left + q.width / 2 - now.left; }
      else if (kind === 'touch' || (!kind && now.mode === 'phone')) to = finger || state.held ? Math.max(0, Math.min(now.width, pressed - now.left)) : now.ribbon;
      else if (over) to = x - now.left;
    }
    lamp.classList.toggle('on', to !== null);
    if (to === null) return; // it goes out where it stands
    const left = Math.round(to) - LAMP / 2;
    lamp.style.transform = `translateX(${left}px)`;
    lamp.firstChild.style.transform = `translateX(${-left}px)`;
  };
  shadow.addEventListener('focusin', (e) => { reached = e.target.matches(':focus-visible') ? e.target : null; follow(); });
  shadow.addEventListener('focusout', () => { reached = null; follow(); });
  document.documentElement.addEventListener('pointerleave', () => { lies = [-1, -1, lies[2]]; follow(); }); // out of the window over its upper edge

  /* ── what the signs say: always what the app's own buttons say ── */
  const paint = () => {
    const word = (name, text) => { const s = sign(name).querySelector('span'); if (s.textContent !== text) s.textContent = text; };
    for (const name of ['home', 'search', 'save', 'notes', 'menu']) {
      const real = app(name);
      sign(name).hidden = !real || (name === 'home' && !now?.home);
      if (real) sign(name).setAttribute('aria-label', real.getAttribute('aria-label') || real.textContent.trim());
    }
    for (const name of ['home', 'notes', 'menu']) word(name, app(name)?.querySelector('.bar-home-word, .seal-caption')?.textContent.trim() ?? '');
    word('save', tx('保存', 'Save'));
    const yes = $('.yes'), said = tx('保存済', 'Saved');
    if (yes.textContent !== said) yes.textContent = said;
    if (!sign('search').firstChild && app('search')) sign('search').innerHTML = app('search').innerHTML;
    const save = app('save'), is = kept(save);
    glass.classList.toggle('is-kept', is);
    sign('save').setAttribute('aria-pressed', String(is));
    sign('save').disabled = !!save?.disabled;
    handle.setAttribute('aria-label', `${tx('ホーム・検索・保存・メモ・メニュー', 'Home, search, Save, Notes, Menu')}${is ? tx('（保存済み）', ' (this word is saved)') : ''}`);
    const hangs = [save, app('menu')].some((b) => b?.getAttribute('aria-expanded') === 'true');
    if (hangs) hang(); // also when it was opened from elsewhere
    if (hangs !== state.held) move(hangs ? 'held' : byKeys && row.contains(shadow.activeElement) ? 'returned' : 'released');
  };

  /* ── where everything stands ── */
  const set = (to, name, value) => { if (to.style.getPropertyValue(name) !== value) to.style.setProperty(name, value); };
  const measure = () => {
    if (!page()) return;
    const h = hall(), width = sheet.clientWidth, text = h?.querySelector('#entry');
    if (!width) return;
    if (h && width >= WIDE && !h.querySelector(':scope > nav')) { leave(sheet); return; } // an older form of the page has no line across its top to give way: it keeps its bar
    const wide = width >= WIDE, open = !wide && !!h && (h.classList.contains('entry-open') || h.classList.contains('plain'));
    if (h && wide) known = Math.max(0, Math.round(text.getBoundingClientRect().left));
    sign('home').hidden = !wide || !app('home');
    const room = (b) => Math.max(44, Math.max(...[...b.children].map((e) => e.getBoundingClientRect().width)) + (!wide ? 8 : width - known < MARGIN ? 16 : 24)) - (wide || b.dataset.go !== 'search' ? 0 : 10); // what a word takes with its gaps
    const need = [...row.children].filter((b) => !b.hidden).reduce((sum, b) => sum + room(b), 9);
    const column = wide ? Math.round(h?.querySelector('#entry .facts')?.getBoundingClientRect().left ?? 0) : 0, heads = column ? [...h.querySelectorAll('#entry h2')] : [];
    const ends = heads.map((el) => { const line = document.createRange(); line.selectNodeContents(el); return line.getBoundingClientRect().right; }).filter((v) => v < column);
    const at = place({ width, paper: wide ? known : 0, need, column, before: Math.max(known + (width - known < MARGIN ? 0 : 122), ...ends) });
    now = { ...at, home: wide, open, paper: at.mode === 'margin' ? known : 0 }; // `paper`: where Back stands
    // it hangs under the line of parts where there is one, so the strip never covers a part's name
    now.top = at.mode === 'line' ? 48 : open ? Math.round(h.querySelector('#entry > nav')?.offsetHeight || 0) : 0;
    if (sheet.dataset.dropBar !== at.mode) sheet.dataset.dropBar = at.mode;
    sheet.toggleAttribute('data-drop-open', open);
    root.classList.toggle('under', now.top > 0);
    const back = app('back');
    for (const [name, value] of Object.entries({ left: at.left, width: at.width, top: now.top, paper: now.paper })) set(sheet, `--drop-${name}`, num(value));
    if (at.mode === 'line' && back) set(sheet, '--drop-back', num(back.offsetWidth));
    if (!wide && h) {
      const acts = h.querySelector('#acts');
      set(sheet, '--drop-foot', num(h.querySelector('#gist')?.offsetHeight || acts?.offsetHeight || 46));
      if (acts?.offsetWidth) set(sheet, '--drop-acts', num(acts.offsetWidth + 24));
    }
    if (h && h.dataset.strip !== at.mode) h.dataset.strip = at.mode; // on the hall: a mark on its host would make the app throw the entry away at the next redraw
    for (const [name, value] of [['from', at.from], ['ribbon', at.ribbon]]) set(root, `--${name}`, num(value));
    const inside = row.getBoundingClientRect().left - at.from, own = back && at.back ? [[known + 17 - at.left, back.offsetWidth - 20]] : []; // Back, then the row's words
    now.words = own.concat([...row.children].filter((b) => !b.hidden).map((b) => { const q = [...b.children].map((e) => e.getBoundingClientRect()), from = Math.min(...q.map((e) => e.left)); return [Math.round(from - inside), Math.round(Math.max(...q.map((e) => e.right)) - from), Number(b.dataset.go === 'save')]; }));
    set(root, '--hair', `${1 / (window.devicePixelRatio || 1)}px`);
    if (paints) tint(); else colour(null);
    follow();
    // the window has changed while the strip is down: Back may stand on the paper now, or on the glass, and what hangs there moves
    if (!pull?.far) ink(state.down);
    if (state.held) hang();
    soonDrawn();
  };
  let due = 0;
  const soon = () => { due ||= requestAnimationFrame(() => { due = 0; measure(); }); };
  /** What hangs from the strip: under it, as wide as it is, a phone's over the whole width. */
  const hang = () => {
    if (!now) return;
    const top = strip.getBoundingClientRect().top + now.top + DEEP, small = now.mode === 'phone';
    for (const [name, value] of [['top', top], ['left', small ? 0 : now.left], ['width', small ? sheet.clientWidth : now.width]]) set(document.documentElement, `--drop-hang-${name}`, num(value));
  };

  /* ── the glass: laid on the page while the strip is down, taken away when it is up ── */
  let lifted = 0;
  const lay = () => {
    clearTimeout(lifted);
    const text = hall()?.querySelector('#entry'), deep = now && (now.mode !== 'phone' || now.open) && text?.scrollTop > 24;
    for (const pane of panes) { if (pane.parentElement !== sheet) sheet.append(pane); pane.classList.toggle('on', pane !== panes[0] || !!deep); }
    panes[1].getBoundingClientRect(); // from here it falls
  };
  const lift = () => {
    for (const pane of panes) pane.classList.remove('on');
    if (late) soonDrawn();
  };
  /** Back keeps its place: dark on the paper, pale while the glass lies under it. */
  const ink = (covered) => app('back')?.style.setProperty('--bars-ink', covered && now?.back ? 'var(--strip-word)' : '');
  const wave = () => { // the two view signs take a piece of paper while a wave runs under them, or text that reaches as far as they stand
    const h = hall(), box = (name) => h.querySelector(name)?.getBoundingClientRect();
    const under = now?.mode === 'margin' && ((h.querySelector('#entry').scrollTop > 24 && box('#entry .facts')?.right > box('nav #pane')?.left)
      || [...h.querySelectorAll('#entry .join')].some((w) => { const q = w.getBoundingClientRect(); return q.top < ROW && q.bottom > 0; }));
    if (h && h.hasAttribute('data-strip-wave') !== !!under) h.toggleAttribute('data-strip-wave', !!under);
  };

  /* ── its colours, read once from the picture as it stands on the page ── */
  /** The prints within the strip's reach, each with the place it is seen in, and how much of the wall is read; null where no
   * wall stands. A print of which less than a dot shows is none. */
  const prints = () => {
    const wall = hall()?.querySelector('.wall'), width = now.mode === 'phone' ? sheet.clientWidth : now.paper || known;
    const all = width > 40 && wall?.getClientRects().length ? [...wall.querySelectorAll('.sc img')] : [], down = wall?.scrollTop ?? 0;
    const places = all.map((el) => {
      const q = el.getBoundingClientRect(), own = el.closest('.sc').getBoundingClientRect(), top = Math.max(q.top, own.top) + down;
      return { el, at: [q.left, q.top + down, q.width, q.height], left: Math.max(0, q.left, own.left), top: Math.max(0, top), right: Math.min(width, q.right, own.right), end: Math.min(q.bottom, own.bottom) + down };
    });
    const rows = Math.round(Math.min(window.innerHeight, 900, Math.max(...places.map((q) => q.end)))), seen = places.filter((q) => q.right - q.left > 3 && Math.min(q.end, rows) - q.top > 3);
    return rows > 200 && seen.length ? { wall, width, rows, seen } : null;
  };
  /** The picture, very small. Each print is drawn on a clear sheet of its own, no further than its place: one that isn't
   * unpacked yet leaves that sheet clear, and then there is no picture yet (null), whatever its neighbours show. */
  const read = ({ wall, width, rows, seen }) => {
    if (seen.some(({ el }) => !el.complete || !el.naturalWidth)) return null;
    const cols = now.mode === 'phone' ? 9 : 14, lines = Math.round(rows / 3), [all, one] = [0, 1].map(() => {
      const board = document.createElement('canvas');
      [board.width, board.height] = [cols, lines];
      return board.getContext('2d', { willReadFrequently: true });
    }), dots = (pen) => pen.getImageData(0, 0, cols, lines).data;
    one.setTransform(-cols / width, 0, 0, lines / rows, cols, 0); // turned round: the strip's left end is the picture's right edge
    one.imageSmoothingQuality = 'high';
    for (const { el, at: [x, y, w, h], left, top, right, end } of seen) {
      const c = getComputedStyle(el), fit = c.objectFit === 'cover' ? Math.max(w / el.naturalWidth, h / el.naturalHeight) : 0;
      const [iw, ih] = fit ? [el.naturalWidth * fit, el.naturalHeight * fit] : [w, h], [px, py] = c.objectPosition.split(' ').map((v) => (fit ? parseFloat(v) / 100 : 0));
      one.clearRect(0, 0, width, rows);
      one.save();
      one.beginPath();
      one.rect(left, top, right - left, end - top);
      one.clip();
      one.drawImage(el, x + (w - iw) * px, y + (h - ih) * py, iw, ih);
      one.restore();
      if (!dots(one).some((v, i) => i % 4 === 3 && v)) return null;
      all.drawImage(one.canvas, 0, 0);
    }
    all.globalCompositeOperation = 'destination-over'; // the wall's own ground behind them
    all.fillStyle = getComputedStyle(wall).backgroundColor;
    all.fillRect(0, 0, cols, lines);
    return { dots: dots(all), cols };
  };
  let paints = null, glow = [1, 1];
  /** The glass's colour where it lies now: on a phone's picture, or on the paper of the opened text. */
  const tint = () => {
    const dusk = now.mode === 'phone' && !now.open && paints.film > 0;
    root.classList.toggle('dusk', dusk);
    panes[1].style.background = css(dusk ? paints.filmed : paints.glass);
  };
  /** What a picture gives the glass and its edge. Without one the quiet colours: indigo, and light even from end to end. */
  const colour = (picture) => {
    paints = pigment(picture?.dots ?? [], values, now.mode === 'phone');
    glow = picture ? brightness(picture.dots, picture.cols) : [1, 1];
    tint();
    set(root, '--light', css(paints.light));
    set(root, '--film', `${(paints.film * 100).toFixed(1)}%`);
    set(root, '--deep', css(paints.glass.map((v) => v * 0.45)));
    const line = (of, white) => `linear-gradient(90deg, ${along(now.width, glow, (x, v) => css(shimmer(of, x).map((c) => c + (255 - c) * white * v))).map(([at, c]) => `${c} ${(at * 100).toFixed(1)}%`).join(', ')})`;
    set(root, '--glow', line(paints.pearl, 0.72));
    set(root, '--lit', line(paints.lit, 0.35));
  };
  let taken = '', unpacked = null, drawn = '', late = false, waits = 0, tries = 0; // for which page: its colours read, its prints unpacked, its waves drawn
  const again = (ms) => { clearTimeout(waits); waits = setTimeout(draw, ms); };
  const draw = () => {
    if (!page() || !now || !paints) return;
    if (root.classList.contains('hand') || performance.now() - came < 260) { again(260); return; } // nothing is worked out under the finger or while it falls
    const dpr = window.devicePixelRatio || 1, of = [entry()?.dataset.slug, now.mode, now.width, now.paper].join(), from = performance.now();
    if (taken !== of) {
      const wall = prints();
      if (wall && unpacked?.of !== of) { // beside the page's own work and not in it, and asked for once: what comes for a page that has been left is nobody's
        const mine = unpacked = { of, done: false };
        Promise.all(wall.seen.map(({ el }) => el.decode().catch(() => {}))).then(() => { if (unpacked === mine) { mine.done = true; draw(); } }); // one that fails shows itself in the reading
      }
      if (!wall || unpacked.done) {
        let picture = null;
        try { picture = wall && read(wall); } catch { /* a picture that cannot be read keeps the quiet colours */ }
        performance.measure?.('drop-bar read', { start: from });
        if (picture) { [taken, tries] = [of, 0]; colour(picture); }
        else {
          unpacked = null;
          if ((tries += 1) < 40) again(Math.min(4000, 250 * 1.2 ** tries)); // ever more seldom
          if (taken) { taken = ''; colour(null); } // the page has another shape now, in which no picture stands
        }
      } else if (drawn || !state.down) return; // a strip that is down already has the quiet waves meanwhile and never blank glass
    }
    const key = [of, taken === of, dpr, now.words].join();
    if (drawn === key) return;
    late = state.down && !!drawn; // its colours come at once; waves that stand are not changed under the learner's eyes
    if (late) return;
    drawn = key;
    inlay($('.inlay'), lamp.firstChild, now.width, dpr, paints.pearl, glow, now.words);
    performance.measure?.('drop-bar drawn', { start: from });
  };
  const soonDrawn = () => { clearTimeout(waits); waits = setTimeout(() => (window.requestIdleCallback ?? ((f) => f()))(draw, { timeout: 400 }), 60); };

  /* ── a press on a sign: Save's own opener, and for the others a press on the app's own button ── */
  /** What the strip has no room for stands in the Menu it opened: the report, and on a phone the way home. */
  const more = (id, title, sub, real) => {
    const list = document.querySelector('#gate-menu .nav-more');
    if (!list || !real || list.querySelector(`#${id}`)) return;
    const station = document.createElement('button');
    station.type = 'button';
    station.id = id;
    station.className = 'nav-station';
    station.innerHTML = '<span class="nav-station-t"></span><span class="nav-station-sub"></span><i class="nav-station-go"></i>';
    [station.children[0].textContent, station.children[1].textContent] = [title, sub];
    station.addEventListener('click', () => {
      document.querySelector('#gate-menu .nav-scrim')?.click();
      real.click();
    });
    list.append(station);
  };
  let folding = false;
  const press = (name, event) => {
    const real = app(name);
    if (!real) return;
    byKeys = event.detail === 0;
    // the app folds Save's places away as soon as a finger goes down beside them: a second press on Save is that fold
    if (name === 'save' && folding) { folding = false; move('chosen'); return; }
    hang();
    if (name === 'save') { if (real.getAttribute('aria-busy') !== 'true') real.saveOneOpen({ keyboard: byKeys }); } // as its own press: not while it is still saving
    else real.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: byKeys ? 0 : 1 }));
    paint();
    if (name === 'menu') {
      if (!now.home) more('nav-home', sign('home').textContent, app('home')?.title ?? '', app('home'));
      more('nav-report', tx('報告', 'Report'), tx('この画面の不具合を知らせる', 'Something is wrong on this screen'), document.getElementById('bunki-report-bug'));
    }
    move('chosen'); // what hangs under it holds it down
  };
  row.addEventListener('pointerdown', (e) => { folding = !!e.target.closest?.('[data-go="save"]') && app('save')?.getAttribute('aria-expanded') === 'true'; }, true);
  $('.well').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    // a pointer on its way to the ribbon has brought the strip down: its click still means the ribbon, not the word that came to lie there
    if (e.detail && state.by === 'edge' && (!b || aim || e.timeStamp - came < 300)) move('press');
    else if (b && !b.disabled) press(b.dataset.go, e);
  });

  /* ── the handle: a touch, a pull, the pointer at the edge, the keyboard ── */
  let pull = null, pulledJust = false, hover = 0;
  handle.addEventListener('pointerdown', (e) => {
    if (e.button || state.held) return;
    pull = { y: e.clientY, at: performance.now(), last: e.clientY, was: state.down, far: false, speed: 0 };
    pulledJust = false;
    try { handle.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
  });
  handle.addEventListener('pointermove', (e) => {
    if (!pull) return;
    const by = e.clientY - pull.y, t = performance.now();
    if (!pull.far && Math.abs(by) < 6) return;
    if (!pull.far) { pull.far = true; quiet(); lay(); }
    if (t > pull.at) pull.speed = (e.clientY - pull.last) / (t - pull.at);
    [pull.last, pull.at] = [e.clientY, t];
    const { at } = pulled(pull.was, by);
    for (const el of [root, ...panes]) { el.classList.add('hand'); el.style.setProperty('--t', at / ROW); }
    ink(at > 30);
  });
  const drop = (e) => {
    if (!pull) return;
    const p = pull;
    pull = null;
    if (!p.far) return;
    pulledJust = e.type === 'pointerup';
    glass.getBoundingClientRect(); // from where the finger left it, not from where it stood before
    for (const el of [root, ...panes]) el.classList.remove('hand');
    const to = e.type === 'pointerup' ? pulled(p.was, e.clientY - p.y, performance.now() - p.at > 90 ? 0 : p.speed).down : p.was;
    if (to !== state.down) move(to ? 'pull' : 'chosen');
    else { ink(to); if (!to) lifted = setTimeout(lift, 260); }
    follow();
  };
  handle.addEventListener('pointerup', drop);
  handle.addEventListener('pointercancel', drop);
  const hangs = () => ribbonAt(now, state.down, strip.getBoundingClientRect().top);
  /** What of the page lies under a touch beside the ribbon itself: a word, a speaker, a link. That touch is the page's. */
  const beneath = ({ clientX: x, clientY: y }) => {
    const r = hangs();
    if (y < r.top || (x >= r.left && x <= r.right && y <= r.bottom)) return null;
    handle.style.pointerEvents = 'none';
    let at = document.elementFromPoint(x, y), inner;
    while ((inner = at?.shadowRoot?.elementFromPoint(x, y)) && inner !== at) at = inner;
    handle.style.pointerEvents = '';
    return at?.closest('a[href], button, summary, [role="button"], [data-say]');
  };
  handle.addEventListener('click', (e) => {
    if (pulledJust) { pulledJust = false; return; }
    const at = e.detail ? beneath(e) : null;
    move(at ? 'beside' : 'press');
    at?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, view: window, detail: 1, clientX: e.clientX, clientY: e.clientY }));
  });
  strip.addEventListener('pointerover', (e) => {
    clearTimeout(hover);
    // only a pointer that came here: Safari also reports the one that lies still while the handle passes under it
    if (e.pointerType === 'mouse' && !e.buttons && e.composedPath()[0] === handle && (e.clientX !== lies[0] || e.clientY !== lies[1])) {
      const r = hangs(), to = (r.left + r.right) / 2;
      aim = !state.down && Math.abs(e.clientX - to) < 12 ? [to, r.bottom + 4] : null; // it came for the ribbon, and as long as it stays there it means the ribbon
      move('edge');
    }
  });
  for (const type of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel']) document.addEventListener(type, (e) => {
    if (type !== 'pointermove' || e.clientX !== lies[0] || e.clientY !== lies[1]) reached = null; // not for one that lies still, which Safari reports too
    lies = [e.clientX, e.clientY, e.pointerType];
    finger = e.pointerType === 'touch' && (type === 'pointerdown' ? e.composedPath().includes(strip) : type === 'pointermove' && finger);
    if (finger) pressed = e.clientX;
    follow();
    if (aim && (Math.abs(e.clientX - aim[0]) > 12 || e.clientY > aim[1])) aim = null;
  }, true);
  strip.addEventListener('pointerleave', () => { hover = setTimeout(() => move('leave'), 400); });
  handle.addEventListener('focus', () => { if (tabbed) move('focus'); }); // not where the app or this file puts the focus back
  strip.addEventListener('focusout', (e) => { if (!shadow.contains(e.relatedTarget) && e.relatedTarget !== strip) move('blur'); });
  strip.addEventListener('click', (e) => e.stopPropagation()); // no press here is a touch on the page's empty paper

  /* ── the page around it ── */
  const ours = (e) => e.composedPath().includes(strip);
  const free = (e) => e.composedPath().some((el) => el instanceof HTMLElement && el.matches('#sheet-back, nav, #acts, #gist, #pane, input, textarea'));
  let swallow = false;
  document.addEventListener('pointerdown', (e) => {
    swallow = tabbed = false;
    if (!page() || ours(e)) return;
    // the touch that puts the strip away does nothing else, except on Back and the parts, which are always one touch away
    // only under a strip somebody has asked for: one that peeks out under a passing pointer (`edge`) or shows itself (`show`) was asked for by nobody, so it may eat no click that is meant for the page
    swallow = state.down && !state.held && ['press', 'focus'].includes(state.by) && sheet.contains(e.target) && !free(e);
    reading = true;
    quiet();
    move('beside');
  }, true);
  document.addEventListener('click', (e) => {
    if (!swallow || ours(e)) return;
    swallow = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  document.addEventListener('keydown', (e) => {
    tabbed = e.key === 'Tab';
    if (!page() || e.isComposing || e.defaultPrevented) return;
    const at = e.composedPath()[0];
    if (e.key === 'Escape' && !state.held && (state.down || e.timeStamp - went < 260)) { // also while it is on its way up by itself: the key meant the strip, not the page under it
      e.preventDefault();
      e.stopImmediatePropagation();
      move('escape');
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !at.matches?.('input, textarea, select, [contenteditable]') && !state.held && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      app('search')?.click();
    } else if (e.key === 'Tab') tab(e);
  }, true);
  /** The page's own ring of Tab stops ends before the entry. Here it goes on: Back, the strip, the word, then the entry. */
  const tab = (e) => {
    if (ours(e) || entry()?.contains(document.activeElement)) { e.stopPropagation(); return; }
    if (e.shiftKey || !sheet.contains(document.activeElement)) return;
    const stops = [...sheet.querySelectorAll('summary, button, a[href], input, select, textarea, [tabindex]')].filter((el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
    const first = hall()?.querySelector(now?.open ? '#entry > nav a' : now?.mode === 'phone' ? '#full' : 'nav a');
    if (!first || document.activeElement !== stops.at(-1)) return;
    if (document.activeElement.id === 'sheet-back') return; // the strip comes next, by itself
    e.preventDefault();
    e.stopPropagation();
    first.focus();
  };

  /* ── the first time: it comes down by itself once and goes up again ── */
  const quiet = () => { timers.forEach(clearTimeout); timers = []; };
  const first = () => {
    if (timers.length || reading || keep.get(SEEN) || !entry()?.shadowRoot) return;
    timers = [setTimeout(() => {
      // turned before the strip was there to hear it, the text or the pictures: that is reading too
      if (!page() || document.hidden || state.down || ['#entry', '.wall'].some((q) => hall()?.querySelector(q)?.scrollTop > 24)) { quiet(); return; }
      keep.set(SEEN, '1');
      move('show');
    }, 900), setTimeout(() => { timers = []; move('shown'); }, 2700)];
  };

  /* ── one strip, moved from page to page ── */
  const bind = () => {
    off();
    const gone = [];
    off = () => gone.forEach((f) => f());
    const bar = sheet.querySelector(':scope > .sheet-bar'), host = entry(), h = hall();
    const words = new MutationObserver(paint);
    words.observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-expanded', 'aria-label', 'disabled'] });
    const room = new ResizeObserver(soon);
    for (const el of [sheet, row, h?.querySelector('#entry')]) if (el) room.observe(el);
    const parts = new MutationObserver(() => { if (state.down && page() && !panes[1].isConnected) lay(); }); // a page drawn again keeps only its own parts
    parts.observe(sheet, { childList: true });
    gone.push(() => words.disconnect(), () => room.disconnect(), () => parts.disconnect());
    for (const name of ['save', 'menu']) { // the app gives the focus back to its own button; here that is the sign
      const real = app(name);
      if (!real) continue;
      real.focus = (how) => { if (byKeys) { if (!state.down) move('focus'); sign(name).focus(how); } else handle.focus(how); };
      gone.push(() => { delete real.focus; });
    }
    if (!h) return;
    const turns = new MutationObserver(soon);
    turns.observe(h, { attributes: true, attributeFilter: ['class', 'style'] });
    const scrolled = (e) => {
      if (!e.target.matches?.('#entry, .wall')) return;
      // Who reads already is shown the strip on the next word's page: also with the wheel over the list (it turns the text), with
      // a finger that glides, and on the way back to a remembered place, which the app scrolls itself: that page has been read.
      // But while the strip is down by itself its timer stays, or it would never go up.
      if (!state.down) { reading = true; quiet(); }
      if (e.timeStamp - rolled > 150) run = e.timeStamp;
      rolled = e.timeStamp;
      if (run - came > 120) move('scroll');
      else if (state.down) lay(); // the page was still gliding when the strip came down: that is no wish to send it up again
      wave();
    };
    // the list stands beside the text and not in it: a wheel over it turns the text all the same
    const wheel = (e) => { if (now?.mode === 'margin') h.querySelector('#entry').scrollBy({ top: e.deltaY, behavior: 'instant' }); };
    host.shadowRoot.addEventListener('scroll', scrolled, true);
    h.querySelector(':scope > nav')?.addEventListener('wheel', wheel, { passive: true });
    for (const img of h.querySelectorAll('.wall img')) if (!img.complete) img.addEventListener('load', soonDrawn, { once: true });
    gone.push(() => turns.disconnect(), () => host.shadowRoot.removeEventListener('scroll', scrolled, true), () => h.querySelector(':scope > nav')?.removeEventListener('wheel', wheel));
  };
  /** Up at once, and nothing left running: not the first showing, not the hand's light, not a pull. */
  const rest = () => {
    quiet();
    [state, reached, finger, pull] = [REST, null, false, null];
    for (const el of [root, ...panes]) el.classList.remove('hand');
    show();
    lift();
  };
  /** Another word: at rest, and nothing of the one before stays in the glass. The quiet colours stand until its own are read. */
  const anew = () => {
    rest();
    [paints, taken, unpacked, drawn, tries, reading] = [null, '', null, '', 0, false];
    root.classList.remove('dusk');
    for (const waves of [$('.inlay'), lamp.firstChild]) waves.width = 0;
  };
  const stands = (at) => ['on', 'opening'].includes(at.dataset.art) && !!at.querySelector(':scope > .sheet-bar > #sheet-back');
  const leave = (at) => {
    const h = at.querySelector(':scope > .art-entry')?.shadowRoot?.querySelector('.hall');
    for (const name of ['data-drop-bar', 'data-drop-open']) at.removeAttribute(name);
    for (const name of ['data-strip', 'data-strip-wave']) h?.removeAttribute(name);
    if (at === sheet) {
      if (document.activeElement === strip) app('back')?.focus({ preventScroll: true }); // the strip goes, Back stays
      rest();
      sheet = null;
    }
    if (at.contains(strip)) { off(); strip.remove(); }
    for (const pane of panes) if (at.contains(pane)) pane.remove();
  };
  const settle = () => {
    const at = [...document.querySelectorAll('#sheet')].at(-1);
    if (!at || !stands(at)) return;
    try {
      const bar = at.querySelector(':scope > .sheet-bar'), host = at.querySelector(':scope > .art-entry');
      const word = host?.dataset.slug ?? '';
      if (word !== slug) anew(); // the word alone decides: a page drawn again keeps everything, another word in the same sheet nothing
      [sheet, slug] = [at, word];
      if (strip.parentElement !== bar) bar.append(strip);
      if (host?.shadowRoot && !host.shadowRoot.querySelector('style[data-drop-bar]')) {
        const own = document.createElement('style');
        own.dataset.dropBar = '';
        own.textContent = ENTRY;
        host.shadowRoot.append(own);
      }
      bind();
      paint();
      measure();
      if (state.down) lay(); // the same word on a page drawn anew: its glass goes with it
      first();
    } catch (error) {
      console.warn('drop bar', error);
      leave(at);
    }
  };
  // pages are also put on the screen and taken from it without a word to this file: one built ahead, one that Back mounts again, the last one closed
  new MutationObserver(() => {
    if (!document.getElementById('sheet')) slug = null; // left for good: its next visit begins afresh
    else if (!strip.isConnected) settle();
  }).observe(document.getElementById('app'), { childList: true });
  document.fonts?.ready.then(soon);
  return (at) => {
    if (!stands(at)) { leave(at); return; }
    // at once, so that the old bar is never seen; the strip itself when the app has put the page where it belongs
    at.dataset.dropBar ||= matchMedia(`(min-width: ${WIDE}px)`).matches ? (window.innerWidth - known >= MARGIN ? 'margin' : 'line') : 'phone';
    set(at, '--drop-paper', num(at.dataset.dropBar === 'margin' ? known : 0));
    queueMicrotask(settle);
  };
}
