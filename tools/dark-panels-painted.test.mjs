/* global URL, document, getComputedStyle */
/** The dark panels inside a pale page keep their ground in every look (2026-12-17). From 2026-11-24 Chromium dropped the
 * whole background of two of them, because their glow was sized `max(120%, 276px)`: it refuses % and px together inside a
 * radial size, WebKit accepts it. Their pale words then stood on pale paper: the test plate on Me, and the date and the
 * title of Learn on a phone. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { CORRIDOR, openCorridorSourcePage } from './corridor-source-page.mjs';

const index = readFileSync(new URL('../prototypes/corridor/index.html', import.meta.url), 'utf8');
const stylesheets = [...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/gu)].map(
  (match) => match[1],
);
const SKIP = new Set(['design', 'vendor', 'node_modules', 'data', 'releases']);
const sheets = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (SKIP.has(name)) return [];
    if (statSync(full).isDirectory()) return sheets(full);
    return name.endsWith('.css') ? [full] : [];
  });

/** The size of every radial gradient in a sheet: what stands before `at` or before its first comma. */
function radialSizes(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//gu, ' ');
  const sizes = [];
  for (const found of text.matchAll(/radial-gradient\(/gu)) {
    let depth = 0;
    let end = found.index + found[0].length;
    for (; end < text.length; end += 1) {
      if (text[end] === '(') depth += 1;
      else if (text[end] === ')') {
        if (depth === 0) break;
        depth -= 1;
      } else if (text[end] === ',' && depth === 0) break;
    }
    sizes.push(text.slice(found.index + found[0].length, end).split(/\sat\s/u)[0]);
  }
  return sizes;
}
const mixed = (size) =>
  [...size.matchAll(/(?:max|min|clamp|calc)\((?:[^()]|\([^()]*\))*\)/gu)]
    .map((match) => match[0])
    .filter((body) => /\d%/u.test(body) && /\d(?:px|r?em|v[wh])/u.test(body));

describe('no radial size that Chromium refuses', () => {
  test('the finder sees the old form and lets the new one pass', () => {
    const find = (css) => radialSizes(css).flatMap(mixed);
    expect(
      find('a{background:radial-gradient(90% max(120%, 276px) at 50% 130%, red, blue)}'),
    ).toEqual(['max(120%, 276px)']);
    expect(
      find(
        'a{background:radial-gradient(90% 120% at 50% 130%, red, blue) 50% 100% / 100% max(100%, 230px)}',
      ),
    ).toEqual([]);
  });
  test('no stylesheet uses it', () => {
    const bad = sheets(CORRIDOR).flatMap((file) =>
      radialSizes(readFileSync(file, 'utf8'))
        .flatMap(mixed)
        .map((size) => `${file}: ${size}`),
    );
    expect(bad).toEqual([]);
  });
});

const LOOKS = [
  'hokusai',
  'sumi',
  'shu',
  'akafuji',
  'iwa',
  'keyblock',
  'rokusho',
  'yoru',
  'nami',
  'hakuu',
  'kaku',
];
const PANELS = {
  'the test plate on Me': {
    room: 'me',
    html: '<section class="me-book"><div class="me-n1"><p class="me-n1-count"><b class="me-n1-days">200</b><span class="me-n1-unit">days to the test</span></p><p class="me-n1-date">Test expected Sun 4 Jul 2027</p></div></section>',
    panel: '.me-n1',
    words: ['.me-n1-days', '.me-n1-unit', '.me-n1-date'],
  },
  "Learn's opening": {
    room: 'learn',
    html: '<section class="learn-stage"><header class="learn-stage-head"><p class="learn-stage-eyebrow">Wednesday</p><h1 class="view-title">Up next</h1></header></section>',
    panel: '.learn-stage',
    words: ['.learn-stage-eyebrow', '.view-title'],
  },
  "the day's word inside its sentence on Today": {
    room: 'tray',
    html: '<section class="today-hero"><div class="today-dayword"><div class="dw-place"><p class="dw-sentence">工場を<mark class="dw-here">運営</mark>する</p></div></div></section>',
    panel: '#app > main',
    words: ['.dw-here', '.dw-sentence'],
    // the page itself is see-through in the night looks: its ground is the first painted thing under it
    under: true,
  },
};

/** The lowest contrast of the panel's words against every solid colour its ground is painted with. */
const measure = ({ room, html, panel, words, look, under = false }) => {
  const root = document.documentElement;
  root.dataset.room = room;
  root.dataset.liveDepth = '1';
  root.dataset.theme = look;
  document.body.className = 'ui-bi v-depth-layered';
  document.body.innerHTML = `<div id="app"><main>${html}</main></div>`;
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (colour) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data];
  };
  const light = ([r, g, b]) => {
    const part = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const solid = (element) => {
    const style = getComputedStyle(element);
    const paint = `${style.backgroundImage.replace(/url\([^)]*\)/gu, '')} ${style.backgroundColor}`;
    return (paint.match(/(?:rgba?|oklab|oklch|color|lab|lch)\([^()]*\)/gu) || [])
      .map(rgba)
      .filter((colour) => colour[3] === 255);
  };
  let layer = document.querySelector(panel);
  let ground = solid(layer);
  while (under && !ground.length && layer.parentElement) {
    layer = layer.parentElement;
    ground = solid(layer);
  }
  return {
    ground: ground.length,
    worst: Math.min(
      ...words.flatMap((sel) => {
        const ink = rgba(getComputedStyle(document.querySelector(sel)).color);
        return ground.map((colour) => ratio(ink, colour));
      }),
    ),
  };
};

for (const width of [390, 1728]) {
  describe(`the dark panels at ${width} px`, () => {
    let host;
    beforeAll(async () => {
      host = await openCorridorSourcePage({ stylesheets, viewport: { width, height: 900 } });
    }, 60000);
    afterAll(async () => {
      await host?.close();
    });
    for (const [name, panel] of Object.entries(PANELS)) {
      test(`${name} is painted and its words read in every look`, async () => {
        for (const look of LOOKS) {
          const seen = await host.page.evaluate(measure, { ...panel, look });
          expect(seen.ground, `${look}: a ground is painted`).toBeGreaterThan(0);
          expect(seen.worst, `${look}: the words read`).toBeGreaterThanOrEqual(4.5);
        }
      }, 60000);
    }
  });
}
