/** The parts of a dictionary page stay apart (rooms/areas.css; John, 2026-12-22: "really sharp and clear breakages
 * between areas and between themes"). No browser: the grounds are worked out from the look's own colours, in every look,
 * so a later change to a mix or to a palette cannot quietly melt two neighbours together or sink the type on them. */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { CORRIDOR_REQUIRED_ROOTS } from '../scripts/corridor-assets.mjs';

const corridor = new URL('../prototypes/corridor/', import.meta.url);
const read = (name) => readFileSync(new URL(name, corridor), 'utf8');
const areasCss = read('rooms/areas.css').replace(/\/\*[\s\S]*?\*\//gu, '');
const corridorCss = read('corridor.css');
/* the grounds as every look has them, then what the night looks change */
const [, DAY, NIGHT] = areasCss.match(
  /^\s*:is\(body, #sheet\) \{([^}]+)\}\s*:root:is\(\[data-theme='rokusho'\][^{]+\{([^}]+)\}/u,
);

const LOOKS = {
  day: ['hokusai', 'sumi', 'shu', 'akafuji', 'iwa', 'keyblock'],
  night: ['rokusho', 'yoru', 'nami', 'hakuu', 'kaku'],
};

/* ---- colour ---- */
const hex = (value) => [1, 3, 5].map((at) => Number.parseInt(value.slice(at, at + 2), 16));
const mix = (a, share, b) => a.map((v, i) => v * share + b[i] * (1 - share));
const linear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = (c) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const oklab = (c) => {
  const [r, g, b] = c.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
/** How far apart two grounds look: 0.02 is about where two flat
 * fields side by side first read as two; the rule and the open ground between them do the rest. */
const apart = (a, b) => {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

/* ---- the look's own colours, then the roles areas.css mixes from (editorial.css and depth.css name them) ---- */
function pigments(look) {
  const own = {};
  const blocks = [...corridorCss.matchAll(/^:root \{([^}]+)\}/gmu)].map((m) => m[1]);
  if (look !== 'hokusai') {
    const block = corridorCss.match(
      new RegExp(`:root\\[data-theme='${look}'\\]\\s*\\{([^}]+)\\}`, 'u'),
    );
    expect(block, `${look} has its palette`).toBeTruthy();
    blocks.push(block[1]);
  }
  for (const block of blocks)
    for (const [, name, value] of block.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/gu))
      own[name] = value;
  return Object.fromEntries(Object.entries(own).map(([name, value]) => [name, hex(value)]));
}
/* the looks whose accent is set apart from their palette (editorial.css) */
const ACCENTS = { yoru: '#9db8e6', iwa: '#2c3d5c' };
function roles(look) {
  const p = pigments(look);
  const night = LOOKS.night.includes(look);
  const shade = p['--zen-stage-deep'];
  return {
    night,
    '--tone-raised': p['--ground-0'],
    '--tone-ground': p['--ground'],
    '--tone-shade': shade,
    '--color-ink': p['--ink'],
    '--color-accent': ACCENTS[look] ? hex(ACCENTS[look]) : p['--ai'],
    '--color-signal': p['--red'],
    '--color-gold': hex(night ? '#e2bd6c' : '#94702a'),
    '--color-surface': night ? p['--ground-0'] : mix(p['--ground-0'], 0.55, hex('#fffdf8')),
    '--color-lacquer': night ? mix(p['--ground'], 0.45, shade) : mix(p['--ink'], 0.74, shade),
    '--color-lacquer-ink': night ? p['--ink'] : p['--ground-0'],
  };
}
/** Works out one of areas.css's own names in a look: a role, or a mix of two. */
function colour(name, known) {
  if (known[name]) return known[name];
  const named = new RegExp(`${name}:\\s*([^;]+);`, 'u');
  const value = ((known.night && NIGHT.match(named)) || DAY.match(named))?.[1].trim();
  expect(value, `${name} is named in areas.css`).toBeTruthy();
  if (/^#[0-9a-f]{6}$/u.test(value)) return hex(value);
  const one = value.match(/^var\((--[\w-]+)\)$/u);
  if (one) return colour(one[1], known);
  const two = value.match(/^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)$/u);
  expect(two, `${name}: ${value} is a mix this check can work out`).toBeTruthy();
  return mix(colour(two[1], known), Number(two[2]) / 100, colour(two[3], known));
}

const PAPERS = ['page', 'plate', 'amber', 'book', 'stone', 'cloth'];
/* the parts as they follow one another down each page, with every part there and with the optional ones left out */
const FOLLOWS = {
  'a word': [
    'ground',
    'plate',
    'page',
    'amber',
    'book',
    'stone',
    'plate',
    'amber',
    'stone',
    'lacquer',
    'cloth',
  ],
  'a plain word': ['plate', 'page', 'book', 'stone', 'lacquer', 'cloth'],
  'a kanji': ['plate', 'page', 'amber', 'stone', 'lacquer', 'cloth'],
  'the dictionary': ['lacquer', 'page', 'stone', 'cloth', 'plate', 'amber'],
};

describe('the parts of a dictionary page stand apart', () => {
  for (const [time, looks] of Object.entries(LOOKS)) {
    for (const look of looks) {
      it(`${look} (${time}): neighbours differ, and type reads on every ground`, () => {
        const known = roles(look);
        const area = (name) => colour(`--area-${name}`, known);
        const close = [];
        for (const [page, order] of Object.entries(FOLLOWS)) {
          order.slice(1).forEach((name, i) => {
            const gap = apart(area(order[i]), area(name));
            if (gap < 0.025) close.push(`${page}: ${order[i]} and ${name} ${gap.toFixed(3)}`);
          });
        }
        expect(close).toEqual([]);

        const faint = [];
        const reads = (type, ground, label) => {
          const ratio = contrast(type, ground);
          if (ratio < 4.5) faint.push(`${label} ${ratio.toFixed(2)}`);
        };
        for (const name of PAPERS) {
          reads(area('ink'), area(name), `ink on ${name}`);
          reads(area('quiet'), area(name), `quiet type on ${name}`);
        }
        reads(area('lacquer-ink'), area('lacquer'), 'light ink on lacquer');
        reads(area('lacquer-quiet'), area('lacquer'), 'quiet light ink on lacquer');
        // the word a sentence was chosen for is printed in the look's red, which depth.css lifts at night
        const red = known['--color-signal'];
        reads(
          time === 'night' ? mix(red, 0.7, known['--color-ink']) : red,
          area('book'),
          'red on the sentences',
        );
        reads(known['--color-accent'], area('book'), 'accent on the sentences');
        expect(faint).toEqual([]);
      });
    }
  }

  it('gives no ground by a rule another outweighs: an id inside :is() lifts the whole list', () => {
    // the rule that hands every part the plain paper must weigh less than the ones that name its own ground
    const plain = areasCss.match(
      /([^{}]*)\{\s*--area: var\(--area-page\);\s*--color-muted[^}]*border-inline/u,
    );
    expect(plain?.[1]).toContain('> :where(p.eyebrow[data-sec]');
  });

  it('is loaded last, is shipped, and is kept for reading offline', () => {
    const links = [...read('index.html').matchAll(/<link rel="stylesheet" href="([^"]+)"/gu)].map(
      (m) => m[1],
    );
    expect(links.at(-1)).toBe('rooms/areas.css');
    expect(existsSync(fileURLToPath(new URL('rooms/areas.css', corridor)))).toBe(true);
    expect(read('sw.js')).toContain("'rooms/areas.css'");
    expect(CORRIDOR_REQUIRED_ROOTS).toContain('rooms/areas.css');
    expect(read('tools/build-standalone.mjs').match(/\$\{roomStyles\.areas\}/gu)).toHaveLength(2);
  });

  it('keeps a hard edge: a rule of 3 px or more, no rounded corner, no fade, names at 24 px or more', () => {
    expect(Number(areasCss.match(/--area-rule: (\d+)px/u)[1])).toBeGreaterThanOrEqual(3);
    expect(
      [...areasCss.matchAll(/border-radius: ([^;]+);/gu)].filter(([, value]) => value !== '0'),
    ).toEqual([]);
    expect(areasCss).not.toMatch(/mask|blur|opacity/u);
    const names = [...areasCss.matchAll(/font: 800 max\((\d+)px/gu)].map((m) => Number(m[1]));
    expect(names.length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...names)).toBeGreaterThanOrEqual(24);
  });

  it('names a ground for every kind of part a word page is built with', () => {
    const built = new Set(
      ['corridor.js', 'modules/word-guide.mjs'].flatMap((file) =>
        [
          ...read(file).matchAll(
            /Label\.dataset\.sec = '([a-z-]+)'|\blabel\([^)]*, '([a-z-]+)'\)/gu,
          ),
        ].map((m) => m[1] || m[2]),
      ),
    );
    for (const sec of ['kanji', 'meaning', 'examples', 'practice']) expect(built).toContain(sec);
    // the meaning stands on the page's own paper, the one ground no rule has to name
    for (const sec of built)
      if (sec !== 'meaning') expect(areasCss, sec).toContain(`[data-sec='${sec}']`);
  });
});
