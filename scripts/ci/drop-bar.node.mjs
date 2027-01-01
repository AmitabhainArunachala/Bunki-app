// The bar that drops from the top edge of a word's page: what moves it, where it hangs, what it says about Save, and the
// colour of its glass. No browser: the strip's own rules, pressed one after the other. What it looks like is measured
// from pictures elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ENTRY,
  PAGE,
  REST,
  STRIP,
  brightness,
  contrast,
  inks,
  kept,
  next,
  pigment,
  place,
  pulled,
  raking,
  ribbonAt,
  shimmer,
} from '../../prototypes/corridor/modules/drop-bar.mjs';

const file = (path) =>
  readFileSync(new URL(`../../prototypes/corridor/${path}`, import.meta.url), 'utf8');
const SOURCE = file('modules/drop-bar.mjs');
/** The strip's fixed colours, each as it stands in the app's own sheet of values: written there once, and read from there. */
const SHEET = [...file('corridor.css').matchAll(/^ {2}(--strip-[\w-]+): ([^;]+);/gmu)].map((m) => [
  m[1],
  m[2],
]);
const values = inks((name) => Object.fromEntries(SHEET)[name] ?? '');
const PALE = values.word;
const GOLD = values.gold;
const coloured = (dots, onPicture) => pigment(dots, values, onPicture);

const after = (...moves) => moves.reduce((s, m) => next(s, m), REST);

test('at rest the strip is up, and everything that sends it away leaves it there', () => {
  assert.equal(REST.down, false);
  for (const move of ['beside', 'escape', 'scroll', 'chosen', 'leave', 'blur', 'shown', 'released'])
    assert.equal(next(REST, move).down, false, move);
});

test('one touch, the upper edge or the keyboard brings it down at once', () => {
  for (const move of ['press', 'edge', 'focus', 'pull', 'show'])
    assert.equal(after(move).down, true, move);
});

test('a touch beside it, Escape, scrolling on or a choice sends it up again, however it came down', () => {
  for (const came of ['press', 'edge', 'focus', 'pull', 'show']) {
    for (const goes of ['beside', 'escape', 'scroll', 'chosen'])
      assert.equal(after(came, goes).down, false, `${came} ${goes}`);
  }
  assert.equal(after('press', 'press').down, false, 'the same touch again');
});

test('a pointer that only passed the edge takes the strip along; a press keeps it', () => {
  assert.equal(after('edge', 'leave').down, false);
  assert.equal(after('press', 'leave').down, true, 'pressed: it waits');
  assert.equal(
    after('edge', 'press').down,
    true,
    'the press of a pointer that is already there is no second touch',
  );
  assert.equal(after('edge', 'press', 'leave').down, true);
  assert.equal(after('edge', 'press', 'press').down, false);
});

test('the keyboard: it stays while the focus is in it and goes when the focus goes', () => {
  assert.equal(after('focus', 'blur').down, false);
  assert.equal(after('press', 'blur').down, true, 'a finger is no focus');
  assert.equal(after('focus', 'press').down, false, 'Enter on the handle puts it up');
});

test('it holds still while the places of Save or the Menu hang under it, and goes when they are gone', () => {
  for (const came of ['press', 'edge', 'focus']) {
    for (const move of ['beside', 'escape', 'scroll', 'leave', 'blur', 'chosen', 'edge', 'focus'])
      assert.equal(after(came, 'held', move).down, true, `${came} held ${move}`);
    assert.equal(after(came, 'held', 'released').down, false, came);
    assert.equal(
      after(came, 'held', 'returned').down,
      true,
      `${came}: the keyboard goes on where it was`,
    );
    assert.equal(after(came, 'held', 'returned', 'blur').down, false, came);
  }
  assert.equal(after('held').down, true, 'opened from elsewhere, the strip comes down over them');
  assert.equal(after('press', 'released').down, true, 'nothing hung there: nothing was let go');
});

test('the first showing ends by itself and never takes away what the learner opened', () => {
  assert.equal(after('show', 'shown').down, false);
  assert.equal(
    after('show', 'press', 'shown').down,
    true,
    'touched during the showing: it is theirs now',
  );
  assert.equal(after('press', 'show', 'shown').down, true);
});

test('pulled: it follows the finger between its two places and falls to the nearer one, or where it was thrown', () => {
  assert.deepEqual(
    [pulled(false, 20).at, pulled(false, -30).at, pulled(false, 400).at],
    [20, 0, 44],
  );
  assert.deepEqual([pulled(true, -20).at, pulled(true, 30).at, pulled(true, -400).at], [24, 44, 0]);
  assert.equal(pulled(false, 12, 0).down, false);
  assert.equal(pulled(false, 30, 0).down, true);
  assert.equal(pulled(false, 12, 0.8).down, true, 'a short quick pull');
  assert.equal(pulled(true, -12, -0.8).down, false, 'a short quick push');
  assert.equal(pulled(true, -12, 0).down, true);
});

test('Save: kept is read from the app’s own button, and only from its pressed state', () => {
  const button = (pressed) => ({
    getAttribute: (name) => (name === 'aria-pressed' ? pressed : null),
  });
  assert.equal(kept(button('true')), true);
  for (const no of [button('false'), button(null), null, undefined]) assert.equal(kept(no), false);
});

test('beside a picture the strip begins at the picture’s edge, half the window wide, and leaves the two signs free', () => {
  for (const [width, paper] of [
    [1232, 392],
    [1280, 392],
    [1440, 392],
    [1728, 467],
    [2560, 660],
  ]) {
    const at = place({ width, paper, need: 420 });
    assert.equal(at.mode, 'margin', `${width}`);
    assert.equal(at.left, paper - 5, `${width}: where the picture ends`);
    assert.equal(at.width, Math.round(width / 2), `${width}: half the window`);
    assert.ok(at.left + at.width <= width - 120, `${width}: the two signs`);
    assert.equal(at.left + at.from, paper + 104, `${width}: the words begin after Back`);
    assert.equal(at.back, true, `${width}: Back is its first word`);
  }
  const wide = place({ width: 1280, paper: 392, need: 640 });
  assert.ok(wide.width - wide.from >= 640, 'words that need more than half the window get it');
  const alone = place({ width: 1440, paper: 0, need: 420 });
  assert.deepEqual([alone.mode, alone.left, alone.width], ['margin', 0, 720], 'no picture');
});

test('the ribbon hangs in the empty gutter beside the text, and in the middle where there is none', () => {
  const at = (more) => place({ paper: 467, need: 420, ...more });
  const beside = at({ width: 1728, column: 862, before: 831 });
  assert.equal(beside.left + beside.ribbon, 862 - 15, 'its middle 15 px left of the text');
  const middle = (one) => assert.equal(one.ribbon, one.width / 2);
  middle(at({ width: 1728, column: 862, before: 845 })); // the headings come too near
  middle(at({ width: 1728, column: 640, before: 589 })); // outside the middle half of the strip
  middle(at({ width: 1728 })); // no text to read
  middle(place({ width: 1024, paper: 347, need: 330, column: 383, before: 347 })); // left of the strip
  middle(place({ width: 393, need: 197, column: 20 }));
});

test('a paper too narrow for a margin keeps its one line; the strip hangs under it and stays on the paper', () => {
  for (const [width, paper] of [
    [768, 388],
    [1024, 340],
  ]) {
    const at = place({ width, paper, need: 330 });
    assert.equal(at.mode, 'line', `${width}`);
    assert.ok(at.left >= paper && at.left + at.width <= width, `${width}: the picture stays whole`);
    assert.ok(at.width >= 330);
  }
});

test('a phone: the middle of the screen, half of it or what five signs need, clear of the corner', () => {
  for (const width of [320, 360, 393, 430]) {
    const at = place({ width, paper: 0, need: 206 });
    assert.equal(at.mode, 'phone');
    assert.ok(
      at.width >= 206 && at.width <= Math.max(206, Math.round(width / 2)),
      `${width}: ${at.width}`,
    );
    assert.ok(
      at.left >= 44 && at.left + at.width <= width - 44,
      `${width}: the picture's own corner stays free`,
    );
  }
  assert.ok(
    place({ width: 320, paper: 0, need: 900 }).width <= 320,
    'huge type never makes it wider than the screen',
  );
});

test('a touch is measured by where the ribbon comes to rest, so a second one while it still falls means the ribbon too', () => {
  const at = { ...place({ width: 390, need: 206 }), top: 0 };
  const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  const up = ribbonAt(at, false);
  const down = ribbonAt(at, true);
  assert.deepEqual(up, { left: 185, right: 205, top: 3, bottom: 21 });
  assert.deepEqual(down, { left: 185, right: 205, top: 47, bottom: 65 });
  // and there the style puts it: in the glass, which is drawn up by its own height
  const [, top, high] = STRIP.match(
    /\n\.ribbon \{ [^}]*?top: ([\d.]+)px;[^}]*? height: ([\d.]+)px;/u,
  );
  const [, away] = STRIP.match(/\n\.glass \{ [^}]*?translateY\(-([\d.]+)px\)/u);
  assert.deepEqual([down.top, down.bottom - down.top], [Number(top), Number(high)]);
  assert.equal(up.top, top - away);
  // the same finger twice: on the ribbon at rest, and a moment later where its handle waits for it
  assert.ok(inside(up, 195, 12) && inside(down, 195, 57));
  assert.ok(!inside(down, 195, 12) && !inside(down, 240, 57), 'beside it is the page');
  const lower = ribbonAt({ ...at, top: 48 }, true, 59); // under a line of parts, on a screen with a notch
  assert.deepEqual([lower.top, lower.bottom], [47 + 48 + 59, 65 + 48 + 59]);
  assert.doesNotMatch(
    SOURCE,
    /\$\('\.ribbon'\)\.getBoundingClientRect/u,
    'nothing asks where it is flying past',
  );
});

/** A picture as the strip reads it: a few columns wide, one dot for every three lines. */
const picture = (colour, cols = 14, rows = 300) =>
  Uint8ClampedArray.from(
    Array.from({ length: cols * rows }, (_, i) => [
      ...colour(i % cols, Math.floor(i / cols)),
      255,
    ]).flat(),
  );
const PICTURES = {
  striped: picture((x, y) => (y % 8 < 4 ? [250, 246, 232] : [24, 20, 18])),
  'all white': picture(() => [255, 255, 255]),
  'all black': picture(() => [0, 0, 0]),
  'mid grey': picture(() => [128, 128, 128]),
  'all red': picture(() => [214, 40, 30]),
  'a red word on a night': picture((x, y) => (y > 200 && x < 6 ? [214, 54, 30] : [6, 6, 8])),
  'blue sea under a cream sky': picture((x, y) => (y < 180 ? [236, 228, 200] : [30, 110, 160])),
  'yellow field': picture(() => [250, 220, 40]),
  'pale green': picture(() => [190, 235, 190]),
  'a picture that cannot be read': [],
};

test('the glass: pale words and the golden one hold 4.6 to 1 on its brightest point, whatever the picture', () => {
  for (const [name, dots] of Object.entries(PICTURES)) {
    for (const onPicture of [false, true]) {
      // the glass multiplies: pure white under it shows the glass itself, everything else is darker
      const { glass } = coloured(dots, onPicture);
      for (const ink of [PALE, GOLD])
        assert.ok(contrast(ink, glass) >= 4.6, `${name}: ${glass} ${contrast(ink, glass)}`);
      assert.ok(Math.max(...glass) >= 60, `${name}: ${glass} is a colour and not black`);
    }
  }
});

test('on a dark picture itself the glass carries a film of its own light, and nowhere else', () => {
  const luminance = (colour) => contrast(colour, [0, 0, 0]) * 0.05 - 0.05;
  const dark = [
    PICTURES['all black'],
    PICTURES['a red word on a night'],
    picture((x, y) => (y % 40 < 6 ? [70, 150, 235] : [30, 22, 22])),
    picture((x, y) => (y > 60 && y < 200 ? [150, 104, 52] : [2, 2, 2])),
  ];
  for (const dots of dark) {
    const { glass, film, filmed, light } = coloured(dots, true);
    const alone = luminance(light.map((v) => v * film));
    assert.ok(
      alone >= 0.012 && alone < 0.0135,
      `over black it is a sheet and not a hole: ${alone}`,
    );
    const onWhite = filmed.map((v, k) => Math.ceil(v + (light[k] - v) * film));
    assert.ok(luminance(onWhite) <= luminance(glass), `${onWhite} is no brighter than ${glass}`);
    for (const ink of [PALE, GOLD]) assert.ok(contrast(ink, onWhite) >= 4.6, `${ink} ${onWhite}`);
    const beside = coloured(dots);
    assert.equal(beside.film, 0, 'beside the picture, on the paper');
    assert.deepEqual(beside.filmed, beside.glass);
  }
  for (const name of [
    'striped',
    'all white',
    'mid grey',
    'blue sea under a cream sky',
    'yellow field',
    'pale green',
    'a picture that cannot be read',
  ]) {
    const { glass, film, filmed } = coloured(PICTURES[name], true);
    assert.equal(film, 0, name);
    assert.deepEqual(filmed, glass, name);
  }
});

test('the glass takes the colour that carries the picture, never the red of the word', () => {
  for (const [name, dots] of Object.entries(PICTURES)) {
    const { hue } = coloured(dots);
    assert.ok(hue >= 20 && hue <= 335, `${name}: ${hue}`);
  }
  const blue = ([r, , b]) => b > r * 3;
  for (const name of [
    'striped',
    'all white',
    'all black',
    'mid grey',
    'all red',
    'a red word on a night',
    'a picture that cannot be read',
  ]) {
    assert.ok(blue(coloured(PICTURES[name]).glass), `${name}: the indigo of the page's own waves`);
  }
  assert.ok(blue(coloured(PICTURES['blue sea under a cream sky']).glass));
  const field = coloured(PICTURES['yellow field']).glass;
  assert.ok(field[0] > field[2] && field[1] > field[2], `${field}`);
  assert.ok(
    contrast(PALE, coloured(PICTURES['a red word on a night']).glass) >
      contrast(PALE, coloured(PICTURES['blue sea under a cream sky']).glass),
    'deeper beside a dark picture',
  );
});

test('the light runs along the edge as bright as the picture is there, and the waves come out where it is brightest', () => {
  const half = brightness(
    picture((x) => (x < 7 ? [20, 30, 60] : [240, 220, 120])),
    14,
  );
  assert.equal(half.length, 14);
  for (const v of half) assert.ok(v >= 0.55 && v <= 1, `${v}`);
  assert.equal(half.at(-1), 1);
  assert.ok(half[0] < 0.8);
  const waves = raking(half);
  assert.ok(Math.abs(waves[0] - 0.12) < 1e-9 && Math.abs(waves.at(-1) - 1) < 1e-9, `${waves}`);
  for (const even of [PICTURES['all black'], PICTURES['mid grey']]) {
    const glow = brightness(even, 14);
    assert.equal(new Set(glow).size, 1, 'an even picture: an even light');
    assert.ok(raking(glow).every((v) => v === 0.6));
  }
  assert.deepEqual(raking([1, 1]), [0.6, 0.6], 'no picture');
});

test('the light and the waves are mother-of-pearl: pale colours that run into each other, cool or with gold', () => {
  const cool = coloured(PICTURES['blue sea under a cream sky']).pearl;
  const warm = coloured(picture(() => [200, 140, 60])).pearl;
  assert.notDeepEqual(cool, warm);
  assert.ok(
    cool.every(([r, , b]) => b > r),
    'cool on a blue page',
  );
  assert.ok(
    warm.every(([r, , b]) => r > b),
    'gold on a warm one',
  );
  const lines = [
    coloured(PICTURES['blue sea under a cream sky']).lit,
    coloured(picture(() => [200, 140, 60])).lit,
  ];
  assert.ok(
    lines[0].every(([r, g, b]) => g >= r && b - r >= 100),
    'the lit line of a blue page has no violet',
  );
  assert.ok(
    lines[1].every(([r, g, b]) => r > g && g > b),
    'and that of a warm one no green',
  );
  for (const pearl of [cool, warm]) {
    let last = shimmer(pearl, 0);
    for (let x = 1; x <= 660; x += 1) {
      const now = shimmer(pearl, x);
      assert.ok(Math.min(...now) >= 110 && Math.max(...now) >= 224, `${x}: ${now} is pale`);
      assert.ok(
        now.every((v, k) => Math.abs(v - last[k]) <= 3),
        `${x}: no step`,
      );
      last = now;
    }
    assert.deepEqual(shimmer(pearl, 0), shimmer(pearl, 330), 'it comes round without a seam');
    assert.notDeepEqual(
      shimmer(pearl, 40, 0),
      shimmer(pearl, 40, 1),
      'each ring in a colour of its own',
    );
  }
});

/** The rules of a style text that stand by themselves: what each is for, and what it holds. */
const rules = (css) => {
  const text = css.replace(/\/\*[\s\S]*?\*\//gu, '');
  const found = [];
  let depth = 0;
  let from = 0;
  let open = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '{') {
      depth += 1;
      if (depth === 1) open = i;
    } else if (text[i] === '}') {
      depth -= 1;
      assert.ok(depth >= 0, `a brace too many after ${text.slice(Math.max(0, i - 90), i)}`);
      if (depth > 0) continue;
      found.push([text.slice(from, open).trim(), text.slice(open + 1, i)]);
      from = i + 1;
    }
  }
  assert.equal(depth, 0, 'a brace is missing');
  assert.equal(text.slice(from).trim(), '', 'something stands after the last rule');
  return found;
};

test('the style texts close every brace they open and not one more: a browser drops the rule after it without a word', () => {
  const texts = { ENTRY, PAGE, STRIP };
  const used = [...SOURCE.matchAll(/(?:textContent = |<style>\$\{)([A-Z]+)\b/gu)].map((m) => m[1]);
  assert.deepEqual(used.sort(), Object.keys(texts), 'every style text is read here');
  for (const [name, text] of Object.entries(texts)) {
    assert.ok(rules(text).length, name);
    for (const [head, body] of rules(text)) if (/^@(?:media|layer)/u.test(head)) rules(body);
    assert.throws(() => rules(`${text}}`), name);
    assert.throws(() => rules(text.replace('}', '')), name);
  }
});

test('the page’s bar keeps the height the app gave it: a page the strip leaves again stands where it stood', () => {
  const height = (css, rule) => {
    const body = css.slice(css.indexOf(rule)).match(/\{([\s\S]*?)\}/u)[1];
    return body.match(/(?<![\w-])height: (.+?) !important/u)[1];
  };
  assert.equal(
    height(PAGE, "#sheet[data-drop-bar] > .sheet-bar[data-bar='sheet'] {"),
    height(file('bars.css'), "#sheet > .sheet-bar[data-bar='sheet'])"),
  );
});

test('every fixed colour stands in the app’s sheet of values: none in the strip, none missing, none left over', () => {
  const strings = SOURCE.replace(/\/\*[\s\S]*?\*\//gu, '');
  assert.deepEqual(strings.match(/#[\da-f]{3,8}\b|(?<![\w-])(?:rgb|hsl)a?\(/giu), null);
  const named = SHEET.map(([name]) => name);
  assert.equal(new Set(named).size, named.length, 'each once');
  const used = [ENTRY, PAGE, STRIP].flatMap((css) => css.match(/--strip-[\w-]+/gu));
  inks((name) => {
    used.push(name);
    return Object.fromEntries(SHEET)[name];
  });
  assert.deepEqual([...new Set(used)].sort(), named.sort());
  for (const of of [values.pearl, values.lit])
    for (const page of ['cool', 'warm'])
      assert.equal(of[page].flat().filter((v) => v >= 0 && v <= 255).length, 9, page);
  assert.throws(
    () => inks(() => ''),
    'without the sheet there is no strip, and the page’s bar stands',
  );
});

test('Save goes through the app’s own opener, and nothing in the strip keeps or removes a word by itself', () => {
  assert.match(SOURCE, /real\.saveOneOpen\(\{ keyboard: byKeys \}\)/u);
  assert.match(file('modules/word-entry.mjs'), /button\.saveOneOpen = openMenu;/u);
  assert.doesNotMatch(SOURCE, /toggleTaken|saveOneRemove|savePaint\(/u);
});

test('with less motion asked for nothing of the strip moves by itself', () => {
  const of = (motion) =>
    rules(STRIP).filter(([head]) => head === `@media (prefers-reduced-motion: ${motion})`);
  assert.equal(of('reduce').length, 1);
  assert.match(of('reduce')[0][1], /\.row \{ transition: none !important; \}/u);
  assert.equal(of('no-preference').length, 1);
  const moving = rules(STRIP)
    .filter(([head]) => !head.includes('prefers-reduced-motion'))
    .flatMap(([head, body]) => (head.startsWith('@media') ? rules(body) : [[head, body]]))
    .filter(([, body]) => /(?:transition|animation):/u.test(body))
    .map(([head]) => head);
  assert.deepEqual(moving, ['.row'], 'whatever else moves, moves only where motion is wanted');
});
