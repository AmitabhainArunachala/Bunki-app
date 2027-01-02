/* global document, window, crypto, getComputedStyle, localStorage, console, process, URL */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;
const STYLES = ['depth.css', 'tighten.css'];

// Colour, ground, border, corner and height of the computed style.
const FINISH_KEYS = [
  'color',
  'backgroundColor',
  'borderColor',
  'borderWidth',
  'borderRadius',
  'height',
];
// Historical CSS is optional and used only for manual before/after pictures.
const BASE = process.env.SAVED_LOOK_BASE || '';
const DAY_THEME = '';
const NIGHT_THEME = 'yoru';
const LOOKS = [
  ['day', DAY_THEME],
  ['night', NIGHT_THEME],
];
const WIDTHS = [320, 336, 339, 359, 360, 361, 393, 430, 520, 521, 1440];
const LANGS = ['en', 'ja'];

const SECONDARY_SELECTOR =
  '.chip:not(.btn-primary, .btn-tertiary, .on, .list-open, .t-kanji, .t-word):not([aria-pressed="true"]):not(:disabled), .btn-secondary:not(:disabled)';
const HINT_SELECTOR =
  'input[placeholder]:not([placeholder=""]), textarea[placeholder]:not([placeholder=""])';
const REF_FIELD_SELECTOR = '.list-maker-field';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

// Recreate the original single row and omitted Browse finish without needing Git history.
function roomCss(name, mode) {
  const css = readFileSync(join(CORRIDOR, name), 'utf8');
  if (name === 'depth.css' && (mode === 'before' || mode === 'plant-room-browse')) {
    return css.replaceAll(", [data-room='browse']", '');
  }
  if (name === 'tighten.css' && mode === 'before') {
    return css.replace(/(\.browse-bar\s*\{\s*flex-wrap:\s*)wrap;/u, '$1nowrap;');
  }
  return css;
}

/** Serve prototypes/corridor from source, as tools/bars-floats-clear.test.mjs does. state.mode picks the CSS. */
function startSite(state) {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(file))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    if (STYLES.includes(rel)) {
      res.end(state.pictures?.get(rel) ?? roomCss(rel, state.mode));
      return;
    }
    res.end(compiled.get(rel) ?? readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, origin: `http://127.0.0.1:${server.address().port}/` }),
    ),
  );
}

function rgbParts(value) {
  return (
    String(value)
      .match(/[\d.]+/gu)
      ?.map(Number) || [0, 0, 0]
  );
}

export function contrastRatio(fg, bg) {
  const a = rgbParts(fg);
  const b = rgbParts(bg);
  const alpha = a[3] ?? 1;
  const fgOver = [0, 1, 2].map((i) => a[i] * alpha + b[i] * (1 - alpha));
  const lum = ([r, g, blue]) => {
    const f = (v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(blue);
  };
  const l1 = lum(fgOver);
  const l2 = lum([b[0], b[1], b[2]]);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Pure judge. Every mismatch prints the reference control and the target control as read from the page.
 * Target must match every reference given for its kind (the reference controls of one kind share their finish).
 */
export function judgeRoomReads(reads, { roomLabel }) {
  const faults = [];
  const nameOf = (s) =>
    `${s.tag}#${s.id || ''}.${String(s.cls).split(' ').filter(Boolean).join('.')}`;
  for (const group of reads.groups) {
    if (!group.samples.length)
      faults.push(`${roomLabel}: no visible sample found for ${group.kind}`);
    if (!group.refs.length) {
      faults.push(`${roomLabel}: no reference control found on Today/Words for ${group.kind}`);
    }
    for (const sample of group.samples) {
      for (const ref of group.refs) {
        const diffs = FINISH_KEYS.filter((key) =>
          key === 'height'
            ? Math.abs(Number(sample.height) - Number(ref.height)) > 0.5
            : sample[key] !== ref[key],
        );
        if (diffs.length) {
          faults.push(
            `${roomLabel} · ${group.kind} ${nameOf(sample)} differs on ${diffs.join(', ')} ` +
              `reference=${JSON.stringify(ref)} target=${JSON.stringify(sample)}`,
          );
          break;
        }
      }
      if (Number(sample.height) < 43.99) {
        faults.push(
          `${roomLabel} · ${group.kind} ${nameOf(sample)} is ${sample.height}px high, under 44px`,
        );
      }
      const ratio = sample.contrast ?? contrastRatio(sample.color, sample.effectiveBg);
      if (ratio < 4.5) {
        faults.push(
          `${roomLabel} · ${group.kind} ${nameOf(sample)} text contrast ${ratio.toFixed(2)}:1 ` +
            `under 4.5:1 (${sample.color} on ${sample.effectiveBg})`,
        );
      }
    }
  }
  for (const hint of reads.hints) {
    // under 16 px an iPhone enlarges the whole page as soon as the field is touched, and leaves it so
    if (hint.fontSize < 16) {
      faults.push(
        `${roomLabel} · field "${hint.placeholder}" (#${hint.id || hint.cls}) at ${hint.width}px has letters of ` +
          `${hint.fontSize}px: an iPhone enlarges the page under 16`,
      );
    }
    if (hint.overflowPx > 0.5 || hint.widerOverflowPx > 0.5) {
      faults.push(
        `${roomLabel} · hint "${hint.placeholder}" (#${hint.id || hint.cls}) at ${hint.width}px (${hint.lang}): ` +
          `hint needs ${hint.textWidth}px (+1/8 = ${hint.widerWidth}px), field gives ${hint.innerWidth}px`,
      );
    }
  }
  return faults;
}

/* Serialised into the page. */
function readControls(specs) {
  const shown = (el) =>
    el.getClientRects().length > 0 &&
    getComputedStyle(el).display !== 'none' &&
    getComputedStyle(el).visibility !== 'hidden';
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgbaOf = (cssColor) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = cssColor;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  };
  const lum = (rgb) => {
    const f = (v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const effectiveBgOf = (el) => {
    const chain = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      chain.push(rgbaOf(getComputedStyle(n).backgroundColor));
    }
    let acc = [255, 255, 255];
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const l = chain[i];
      const a = l[3] / 255;
      acc = [0, 1, 2].map((k) => l[k] * a + acc[k] * (1 - a));
    }
    return acc;
  };
  return specs.map((spec) => {
    const scope = document.querySelector(spec.scope || '#app > main') || document;
    let els = Array.from(scope.querySelectorAll(spec.selector)).filter(shown);
    if (spec.singleLineOnly) {
      const single = els.filter((el) => el.getBoundingClientRect().height <= 45.5);
      if (single.length) els = single;
    }
    if (spec.uniqueByFamily) {
      const seen = new Set();
      els = els.filter((el) => {
        const cs = getComputedStyle(el);
        const key = [cs.color, cs.backgroundColor, cs.borderTopColor, cs.borderRadius].join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    if (spec.limit) els = els.slice(0, spec.limit);
    return {
      kind: spec.kind,
      samples: els.map((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const bg = effectiveBgOf(el);
        const fg = rgbaOf(cs.color);
        const alpha = fg[3] / 255;
        const fgOver = [0, 1, 2].map((k) => fg[k] * alpha + bg[k] * (1 - alpha));
        const l1 = lum(fgOver);
        const l2 = lum(bg);
        const contrast =
          Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        return {
          kind: spec.kind,
          tag: el.tagName,
          id: el.id,
          label: el.getAttribute('aria-label'),
          cls: typeof el.className === 'string' ? el.className : '',
          text: (el.textContent || '').trim().replace(/\s+/gu, ' ').slice(0, 40),
          color: cs.color,
          backgroundColor: cs.backgroundColor,
          borderColor: cs.borderTopColor,
          borderWidth: cs.borderTopWidth,
          borderRadius: cs.borderTopLeftRadius,
          onScreen: r.left >= -0.5 && r.right <= window.innerWidth + 0.5,
          height: Math.round(r.height * 100) / 100,
          effectiveBg: `rgb(${bg.map(Math.round).join(', ')})`,
          contrast,
        };
      }),
    };
  });
}

async function readHints(args) {
  const [selector, meta] = args;
  await document.fonts.ready;
  const shown = (el) =>
    el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const round = (n) => Math.round(n * 10) / 10;
  return [...document.querySelectorAll(selector)].filter(shown).map((el) => {
    const cs = getComputedStyle(el);
    const ps = getComputedStyle(el, '::placeholder');
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = cs.letterSpacing;
    const ownW = ctx.measureText(el.placeholder).width;
    ctx.font = `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = ps.letterSpacing;
    const phW = ctx.measureText(el.placeholder).width;
    const textWidth = Math.max(ownW, phW);
    const rect = el.getBoundingClientRect();
    const innerWidth =
      rect.width -
      parseFloat(cs.borderLeftWidth) -
      parseFloat(cs.borderRightWidth) -
      parseFloat(cs.paddingLeft) -
      parseFloat(cs.paddingRight);
    return {
      id: el.id,
      cls: typeof el.className === 'string' ? el.className : '',
      placeholder: el.placeholder,
      label: el.getAttribute('aria-label'),
      height: rect.height,
      onScreen: rect.left >= -0.5 && rect.right <= window.innerWidth + 0.5,
      width: meta.width,
      lang: meta.lang,
      fontSize: parseFloat(cs.fontSize),
      innerWidth: round(innerWidth),
      textWidth: round(textWidth),
      ownFontWidth: round(ownW),
      widerWidth: round(textWidth * 1.125),
      overflowPx: round(textWidth - innerWidth),
      widerOverflowPx: round(textWidth * 1.125 - innerWidth),
    };
  });
}

const forceClick = (selector) => {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`missing door ${selector}`);
  el.click();
};

describe('the judge of saved-room finish and field hints', () => {
  const ref = {
    color: 'rgb(20, 23, 29)',
    backgroundColor: 'oklab(0.99 0 0.005)',
    borderColor: 'rgba(0, 0, 0, 0)',
    borderWidth: '1px',
    borderRadius: '6px',
    height: 44,
  };
  const sample = { ...ref, id: 'a', cls: 'chip', tag: 'BUTTON', effectiveBg: 'rgb(238, 238, 238)' };
  const cleanReads = () => ({
    groups: [{ kind: 'secondary', refs: [ref], samples: [{ ...sample }] }],
    hints: [
      {
        placeholder: 'Name a new list',
        id: 'f',
        width: 393,
        lang: 'en',
        fontSize: 16,
        innerWidth: 200,
        textWidth: 110,
        widerWidth: 123.75,
        overflowPx: -90,
        widerOverflowPx: -76.25,
      },
    ],
  });

  it('restores wrapping and the shared Browse finish after the single-row fault', () => {
    expect(roomCss('tighten.css', 'before')).toMatch(/\.browse-bar\s*\{\s*flex-wrap:\s*nowrap;/u);
    expect(roomCss('depth.css', 'before')).not.toContain("[data-room='browse']");
    expect(roomCss('tighten.css', 'work')).toMatch(/\.browse-bar\s*\{\s*flex-wrap:\s*wrap;/u);
    expect(roomCss('depth.css', 'work')).toContain("[data-room='browse']");
  });

  it('a matching control and a hint that fits are clean', () => {
    expect(judgeRoomReads(cleanReads(), { roomLabel: 'Saved' })).toEqual([]);
  });

  it.each([320, 339, 359, 360, 393, 430])(
    'rejects a Browse hint that fits only at its usual width on a %ipx screen',
    (width) => {
      const r = cleanReads();
      Object.assign(r.hints[0], {
        width,
        id: 'browse-q',
        placeholder: 'search a word, reading or meaning',
        textWidth: 256.4,
        widerWidth: 288.5,
        innerWidth: 258,
        overflowPx: -1.6,
        widerOverflowPx: 30.5,
      });
      expect(judgeRoomReads(r, { roomLabel: 'Browse' })).toEqual([
        expect.stringContaining('hint needs 256.4px (+1/8 = 288.5px), field gives 258px'),
      ]);
      Object.assign(r.hints[0], { innerWidth: 298, overflowPx: -41.6, widerOverflowPx: -9.5 });
      expect(judgeRoomReads(r, { roomLabel: 'Browse' })).toEqual([]);
    },
  );

  it('catches a plain grey button left on another ground or border', () => {
    const r = cleanReads();
    r.groups[0].samples[0].backgroundColor = 'rgba(0, 0, 0, 0)';
    r.groups[0].samples[0].borderColor = 'rgb(200, 200, 200)';
    const faults = judgeRoomReads(r, { roomLabel: 'Saved' });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('reference=');
    expect(faults[0]).toContain('target=');
  });

  it('catches a control under 44px, low contrast, and a hint that only fits in the narrow font', () => {
    const low = cleanReads();
    low.groups[0].samples[0].height = 36;
    expect(judgeRoomReads(low, { roomLabel: 'Browse' }).length).toBeGreaterThan(0);

    const faint = cleanReads();
    faint.groups[0].samples[0].color = 'rgb(200, 200, 200)';
    faint.groups[0].samples[0].effectiveBg = 'rgb(245, 245, 245)';
    expect(judgeRoomReads(faint, { roomLabel: 'Browse' }).length).toBeGreaterThan(0);

    const tightHint = cleanReads();
    tightHint.hints[0].textWidth = 180;
    tightHint.hints[0].overflowPx = -20;
    tightHint.hints[0].widerWidth = 202.5;
    tightHint.hints[0].widerOverflowPx = 2.5;
    const faults = judgeRoomReads(tightHint, { roomLabel: 'Browse' });
    expect(faults).toHaveLength(1);

    const smallLetters = cleanReads();
    smallLetters.hints[0].fontSize = 14;
    expect(judgeRoomReads(smallLetters, { roomLabel: 'Browse' })).toEqual([
      expect.stringContaining('an iPhone enlarges the page'),
    ]);
  });
});

const suite = 'saved, browse and a list look like Today and Words, with whole field hints';
for (const engine of BROWSERS ? [chromium, webkit] : []) {
  const engineName = engine.name();
  describe(`${engineName} · ${suite}`, () => {
    let server;
    let origin;
    let browser;
    let context;
    let page;
    let refsCache = null;
    const cssState = { mode: 'work' };
    const outDir = process.env.SAVED_LOOK_OUT ? join(process.env.SAVED_LOOK_OUT, engineName) : '';
    const wantShots = process.env.SAVED_LOOK_SHOTS === '1' && !!outDir;
    const evidence = {
      comparisons: [],
      levels: [],
      hints: [],
      baseline: null,
      planted: {},
      references: {},
      shots: [],
    };

    const setTheme = async (theme) => {
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
        document.documentElement.style.colorScheme = t === 'yoru' ? 'dark' : 'light';
        localStorage.setItem('kairo-theme', t || 'hokusai');
      }, theme);
    };

    const waitRoom = (room) =>
      page.waitForFunction((want) => document.documentElement.dataset.room === want, room, {
        timeout: 30000,
      });

    const goSaved = async (lang) => {
      await page.goto(`${origin}?layout=places&room=me&ui=${lang}`, {
        waitUntil: 'domcontentloaded',
      });
      await waitRoom('me');
      await page.waitForSelector('#me-collections', { state: 'attached' });
      await page.evaluate(forceClick, '#me-collections');
      await waitRoom('saved');
      await page.waitForSelector('#list-maker-field');
    };

    const clickList = async () => {
      await page.evaluate(() => {
        const own = document.querySelector(
          '#app > main .list-head[data-kept-section="list"] .list-open',
        );
        (own || document.querySelector('.list-open')).click();
      });
      await waitRoom('list');
      await page.waitForSelector('#app > main .list-page-ops');
    };

    const clickBrowse = async () => {
      await page.evaluate(forceClick, '#deck-browse');
      await waitRoom('browse');
      await page.waitForSelector('#browse-q');
    };

    const shootViews = async (label, tagPrefix) => {
      if (!wantShots || !tagPrefix) return;
      for (const [w, h] of [
        [393, 659],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(80);
        const file = `${tagPrefix}-${label}-${w}x${h}.png`;
        await page.screenshot({ path: join(outDir, file) });
        evidence.shots.push(file);
      }
      await page.setViewportSize({ width: 393, height: 659 });
    };

    /** Reference secondary buttons and fields on Today and in Words (Words' list keeps data-room="search"). */
    const getRefs = async () => {
      if (refsCache) return refsCache;
      const out = { day: {}, night: {} };
      await page.goto(`${origin}?layout=current&room=tray&ui=en`, {
        waitUntil: 'domcontentloaded',
      });
      await waitRoom('tray');
      await page.waitForSelector('#list-maker-field');
      await page.setViewportSize({ width: 393, height: 659 });
      for (const [lookName, theme] of LOOKS) {
        await setTheme(theme);
        const g = await page.evaluate(readControls, [
          {
            kind: 'secondary',
            selector: SECONDARY_SELECTOR,
            singleLineOnly: true,
            uniqueByFamily: true,
            limit: 3,
          },
          { kind: 'field', selector: REF_FIELD_SELECTOR, limit: 1 },
        ]);
        out[lookName].secondary = g[0].samples;
        out[lookName].field = g[1].samples;
      }
      await page.goto(`${origin}?layout=current&room=search&ui=en`, {
        waitUntil: 'domcontentloaded',
      });
      await waitRoom('search');
      await page.waitForSelector('#saved-shelf');
      await page.evaluate(forceClick, '#saved-shelf .saved-shelf-place[data-list]');
      await page.waitForSelector('#app > main .list-page-ops');
      await page.setViewportSize({ width: 393, height: 659 });
      for (const [lookName, theme] of LOOKS) {
        await setTheme(theme);
        const g = await page.evaluate(readControls, [
          { kind: 'wordsSecondary', selector: '#list-back', limit: 1 },
        ]);
        out[lookName].wordsSecondary = g[0].samples;
        const ws = g[0].samples[0];
        const same = out[lookName].secondary.filter(
          (r) => ws && FINISH_KEYS.every((k) => r[k] === ws[k]),
        );
        out[lookName].commonSecondary = same.length
          ? [same[0]]
          : out[lookName].secondary.slice(0, 1);
        out[lookName].secondary = [out[lookName].commonSecondary[0]];
      }
      evidence.references = out;
      refsCache = out;
      return out;
    };

    /**
     * One full load into Saved; everything else moves in place:
     * Saved (day & night) -> list of one's own -> back to Today -> Browse (day & night).
     * tagPrefix 'before' or 'after' takes both screenshot sizes for each room and look.
     */
    const inspectRoomsOnce = async (refs, tagPrefix = '') => {
      const faults = [];
      const listExtra = [];
      await goSaved('en');
      await page.setViewportSize({ width: 393, height: 659 });
      for (const [lookName, theme] of LOOKS) {
        await setTheme(theme);
        await page.waitForTimeout(60);
        await page.mouse.move(1, 1);
        const sg = await page.evaluate(readControls, [
          { kind: 'secondary', selector: SECONDARY_SELECTOR, uniqueByFamily: true, limit: 8 },
          { kind: 'field', selector: REF_FIELD_SELECTOR, limit: 2 },
        ]);
        const sGroups = [
          { kind: 'secondary', samples: sg[0].samples, refs: refs[lookName].commonSecondary },
          { kind: 'field', samples: sg[1].samples, refs: refs[lookName].field },
        ];
        const sf = judgeRoomReads(
          { groups: sGroups, hints: [] },
          { roomLabel: `saved ${lookName}` },
        );
        faults.push(...sf);
        evidence.comparisons.push({
          mode: tagPrefix || cssState.mode,
          room: 'saved',
          look: lookName,
          faults: sf,
          groups: sGroups,
        });
        await shootViews(`saved-${lookName}`, tagPrefix);
      }

      await clickBrowse();
      for (const [lookName, theme] of LOOKS) {
        await setTheme(theme);
        await page.setViewportSize({ width: 393, height: 659 });
        await page.waitForTimeout(60);
        await page.mouse.move(1, 1);
        const bg = await page.evaluate(readControls, [
          { kind: 'secondary', selector: SECONDARY_SELECTOR, uniqueByFamily: true, limit: 8 },
          { kind: 'search field', selector: '#browse-q', limit: 1 },
          { kind: 'sort control', selector: '#browse-sort', limit: 1 },
        ]);
        const bGroups = [
          { kind: 'secondary', samples: bg[0].samples, refs: refs[lookName].commonSecondary },
          { kind: 'search field', samples: bg[1].samples, refs: refs[lookName].field },
          { kind: 'sort control', samples: bg[2].samples, refs: refs[lookName].commonSecondary },
        ];
        const bf = judgeRoomReads(
          { groups: bGroups, hints: [] },
          { roomLabel: `browse ${lookName}` },
        );
        faults.push(...bf);
        evidence.comparisons.push({
          mode: tagPrefix || cssState.mode,
          room: 'browse',
          look: lookName,
          faults: bf,
          groups: bGroups,
        });
        await shootViews(`browse-${lookName}`, tagPrefix);
      }

      await goSaved('en');
      await clickList();
      await page.setViewportSize({ width: 393, height: 659 });
      for (const [lookName, theme] of LOOKS) {
        await setTheme(theme);
        await page.waitForTimeout(60);
        const lg = await page.evaluate(readControls, [
          { kind: 'secondary', selector: SECONDARY_SELECTOR, uniqueByFamily: true, limit: 6 },
        ]);
        for (const sample of lg[0].samples) {
          const refBtn = refs[lookName].commonSecondary[0];
          for (const key of ['color', 'borderRadius']) {
            if (refBtn && sample[key] !== refBtn[key]) {
              listExtra.push(`list ${lookName}: ${key} ${sample[key]} != reference ${refBtn[key]}`);
            }
          }
          if (sample.height < 43.99)
            listExtra.push(`list ${lookName}: height ${sample.height} < 44`);
          if (sample.contrast < 4.5)
            listExtra.push(`list ${lookName}: contrast ${sample.contrast}`);
        }
        await shootViews(`list-${lookName}`, tagPrefix);
      }
      await setTheme(DAY_THEME);
      return { faults: [...faults, ...listExtra], mainFaults: faults, listExtra };
    };

    const measureFields = async (where, selector, lang, label) => {
      const all = [];
      for (const [lookName, theme] of LOOKS) {
        await setTheme(theme);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 720 });
          await page.waitForTimeout(30);
          const rows = await page.evaluate(readHints, [selector, { width, lang }]);
          const at = `${where} ${lang} ${lookName} ${width}px`;
          expect(
            rows.map((r) => r.label),
            at,
          ).toContain(label);
          for (const r of rows) {
            expect(r.placeholder.trim(), at).not.toBe('');
            expect(r.height, at).toBeGreaterThanOrEqual(44);
            expect(r.onScreen, at).toBe(true);
            all.push({ ...r, where, look: lookName });
          }
        }
      }
      await setTheme(DAY_THEME);
      return all;
    };

    const measureHintsOnRooms = async (lang) => {
      await goSaved(lang);
      const all = await measureFields(
        'saved',
        HINT_SELECTOR,
        lang,
        lang === 'ja' ? '新しいリストの名前' : 'name for a new list',
      );
      await clickBrowse();
      all.push(
        ...(await measureFields(
          'browse',
          '#browse-q',
          lang,
          lang === 'ja' ? '札を探す' : 'search cards',
        )),
      );
      await page.setViewportSize({ width: 393, height: 659 });
      return all;
    };

    const chooserHints = async (lang) => {
      await page.goto(`${origin}?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD&ui=${lang}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('#sheet-take', { timeout: 30000 });
      await page.waitForTimeout(500);
      await page.evaluate(() => document.querySelector('#sheet-take').click());
      await page.waitForTimeout(400);
      if (!(await page.locator('#vocabulary-list-popover.is-drawer').count())) {
        await page.evaluate(() => document.querySelector('#sheet-take').click());
        await page.waitForTimeout(400);
      }
      await page.waitForSelector('#vocabulary-list-popover.is-drawer #vocabulary-list-new', {
        timeout: 15000,
      });
      await page.evaluate(() =>
        document.querySelector('#vocabulary-list-popover.is-drawer #vocabulary-list-new').click(),
      );
      await page.waitForSelector(
        '.vocabulary-list-popover .save-chooser-form .vocabulary-list-field',
        {
          state: 'visible',
          timeout: 10000,
        },
      );
      const all = await measureFields(
        'chooser',
        '.vocabulary-list-popover input[placeholder]:not([placeholder=""])',
        lang,
        lang === 'ja' ? '新しいリストの名前' : 'Name a new list',
      );
      await page.setViewportSize({ width: 393, height: 659 });
      return all;
    };

    beforeAll(async () => {
      ({ server, origin } = await startSite(cssState));
      if (outDir) mkdirSync(outDir, { recursive: true });
      browser = await engine.launch({ headless: true });
      context = await browser.newContext({
        viewport: { width: 393, height: 659 },
        hasTouch: true,
        isMobile: true,
        serviceWorkers: 'block',
        locale: 'en-US',
      });
      await context.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (
          (u.protocol === 'http:' || u.protocol === 'https:') &&
          u.origin !== new URL(origin).origin
        ) {
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      await context.addInitScript(() => {
        try {
          localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
          localStorage.setItem(
            'bunki-sky-first-v1',
            JSON.stringify({ got: { touch: 1, move: 1, find: 1 }, seen: {}, at: null }),
          );
        } catch {
          /* storage may be unavailable before origin */
        }
      });
      page = await context.newPage();
      page.setDefaultTimeout(30000);
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await page.mouse.move(1, 1);

      const readyExpr = () => {
        const x = window.__KAIRO_RECORD_SAFETY__?.state?.();
        return document.body.dataset.ready === '1' && !!(x && x.writable);
      };
      await page.goto(`${origin}?entry=shelf&ui=bi`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(readyExpr, null, { timeout: 60000 });
      await context.route('**/made-up-closed', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: '<!doctype html><title>closed</title>',
        }),
      );
      await page.goto(`${origin}made-up-closed`, { waitUntil: 'load' });
      const wrote = await page.evaluate(async (base) => {
        const dyn = new Function('u', 'return import(u)');
        const core = await dyn(`${base}modules/record-core.mjs`);
        const has = JSON.parse(localStorage.getItem('kairo-local-record-binding-v1') || 'null');
        if (!has) return { missing: 'the app made no record of its own' };
        const policy = {
          binding: has.binding,
          schemaEpoch: 1,
          deletionEpoch: 0,
          mergePolicy: 'kairo-conservative-merge/1',
        };
        const store = await core.IndexedDbReplicationStore.open({
          databaseName: has.databaseName,
          policy,
          actor: has.actor,
        });
        try {
          // A new profile with cards to review and named lists in both scripts.
          const taken = ['待つ', '持つ', '牛乳', '午後', '経験', '実験'].map((id, i) => {
            const ts = Date.now() - (i + 1) * 86400000;
            return { t: 'word', id, label: id, ts, started: ts + 1000 };
          });
          const snap0 = await store.snapshot();
          const before =
            snap0.documents.find((d) => d.collection === 'learner-record' && d.id === 'current')
              ?.value || {};
          const value = {
            ...before,
            v: before.v || 1,
            taken,
            lists: {
              仕事の言葉: taken.slice(0, 2),
              'Hard ones': taken.slice(4),
              旅行: taken.slice(2, 4),
            },
          };
          await store.commitLocal({
            changeId: `made-up-${crypto.randomUUID()}`,
            binding: policy.binding,
            expectedRevision: (await store.snapshot()).revision,
            occurredAt: new Date().toISOString(),
            mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value }],
            operations: [],
          });
          return { ok: true };
        } finally {
          await store.close();
        }
      }, origin);
      if (!wrote.ok) throw new Error(`the made-up learner could not be written: ${wrote.missing}`);
      await page.evaluate(() => {
        localStorage.setItem('kairo-exam-level-v1', 'N3');
      });
      await page.goto(`${origin}?entry=shelf&ui=bi`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(readyExpr, null, { timeout: 60000 });
      await page.waitForFunction(
        () => (window.__KAIRO_SRS__?.today?.()?.keys.length || 0) > 0,
        null,
        { timeout: 30000 },
      );
    }, 120_000);

    if (wantShots) {
      beforeAll(async () => {
        const refs = await getRefs();
        if (BASE) {
          cssState.pictures = new Map(
            STYLES.map((name) => [
              name,
              execFileSync('git', ['show', `${BASE}:prototypes/corridor/${name}`], { cwd: REPO }),
            ]),
          );
          try {
            await inspectRoomsOnce(refs, 'before');
          } finally {
            delete cssState.pictures;
          }
        }
        await inspectRoomsOnce(refs, 'after');
      }, 120_000);
    }

    afterAll(async () => {
      try {
        if (context) await context.close();
      } finally {
        try {
          if (browser) await browser.close();
        } finally {
          if (server) await new Promise((done) => server.close(done));
        }
      }
      if (outDir) {
        mkdirSync(outDir, { recursive: true });
        writeFileSync(join(outDir, 'saved-rooms-evidence.json'), JSON.stringify(evidence, null, 2));
      }
    }, 60_000);

    it('detects the missing Browse finish and clipped 320px hint, then accepts the repair', async () => {
      const refs = await getRefs();
      const hintFaults = async () => {
        await goSaved('en');
        await clickBrowse();
        await page.setViewportSize({ width: 320, height: 659 });
        const faults = [];
        for (const [look, theme] of LOOKS) {
          await setTheme(theme);
          const hints = await page.evaluate(readHints, ['#browse-q', { width: 320, lang: 'en' }]);
          expect(hints).toHaveLength(1);
          faults.push(...judgeRoomReads({ groups: [], hints }, { roomLabel: `browse ${look}` }));
        }
        return faults;
      };
      cssState.mode = 'before';
      try {
        const run = await inspectRoomsOnce(refs);
        const clipped = await hintFaults();
        evidence.baseline = {
          faultCount: run.mainFaults.length,
          hintFaultCount: clipped.length,
          sample: run.mainFaults.slice(0, 3),
          hintSample: clipped,
        };
        for (const [look] of LOOKS) {
          expect(run.mainFaults).toContainEqual(
            expect.stringMatching(
              new RegExp(
                `^browse ${look} · search field INPUT#browse-q.* differs on [^=]*backgroundColor`,
                'u',
              ),
            ),
          );
          expect(clipped).toContainEqual(
            expect.stringMatching(
              new RegExp(`^browse ${look} · hint .*#browse-q.*320px .*hint needs`, 'u'),
            ),
          );
        }
      } finally {
        cssState.mode = 'work';
      }
      expect(await hintFaults()).toEqual([]);
    }, 120_000);

    it('in day and night looks secondary button, search field and sort control match Today and Words', async () => {
      cssState.mode = 'work';
      const refs = await getRefs();
      const run = await inspectRoomsOnce(refs);
      for (const f of run.faults.slice(0, 10)) console.log('MISMATCH:', f.slice(0, 500));
      for (const c of evidence.comparisons.filter((x) => x.mode === 'work')) {
        if (!c.groups) continue;
        for (const g of c.groups) {
          const pick = (o) => JSON.stringify(Object.fromEntries(FINISH_KEYS.map((k) => [k, o[k]])));
          console.log(
            `COMPARE ${c.room} ${c.look} ${g.kind}: reference=${g.refs[0] ? pick(g.refs[0]) : 'none'} target=${g.samples[0] ? pick(g.samples[0]) : 'none'}`,
          );
        }
      }
      console.log(`repaired CSS finish faults: ${run.mainFaults.length}`);
      expect(run.mainFaults).toEqual([]);
      expect(run.faults).toEqual([]);
    }, 90_000);

    it('every field hint fits from 320px through desktop in English and Japanese, own font and an eighth wider', async () => {
      cssState.mode = 'work';
      const all = [];
      for (const lang of LANGS) {
        all.push(...(await measureHintsOnRooms(lang)));
        all.push(...(await chooserHints(lang)));
      }
      const faults = judgeRoomReads({ groups: [], hints: all }, { roomLabel: 'rooms' });
      evidence.hints = all;
      evidence.hintFaults = faults;
      for (const h of all) {
        console.log(
          `hint ${h.lang} ${h.look} ${h.where} w=${h.width} "${h.placeholder}": text=${h.textWidth} wider=${h.widerWidth} inner=${h.innerWidth}`,
        );
      }
      expect(faults).toEqual([]);
    }, 120_000);

    it('shows both sets of grades on the library front page in day and night looks', async () => {
      for (const lang of LANGS) {
        await page.setViewportSize({ width: 393, height: 659 });
        await page.goto(`${origin}?layout=places&room=me&ui=${lang}`, {
          waitUntil: 'domcontentloaded',
        });
        await waitRoom('me');
        await page.locator('#tab-tests').click();
        await page.locator('#tests-hall [data-study-door="levels"]').click();
        await waitRoom('reference');
        const library = page.locator('#reference-library');
        await library.waitFor();
        // A learner with a chosen level lands in its vocabulary list first.
        if ((await library.getAttribute('data-view')) === 'collection') {
          await library.locator('#reference-back').click();
        }
        await page.locator('#reference-library[data-view="overview"]').waitFor();
        const dayPaper = new Map();
        for (const [look, theme] of LOOKS) {
          await setTheme(theme);
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 720 });
            const at = `levels ${lang} ${look} ${width}px`;
            const paper = await page
              .locator('#app > main')
              .evaluate((el) => getComputedStyle(el).backgroundColor);
            expect(paper, at).not.toBe('rgba(0, 0, 0, 0)');
            if (theme === DAY_THEME) dayPaper.set(width, paper);
            else expect(paper, at).not.toBe(dayPaper.get(width));
            const groups = await page.evaluate(readControls, [
              { kind: 'JLPT', selector: '.reference-jlpt-grid .reference-level' },
              { kind: 'Kanken', selector: '.reference-kanken-grid .reference-level' },
            ]);
            for (const { kind, samples } of groups) {
              expect(samples.length, `${at} ${kind}`).toBeGreaterThan(0);
              for (const row of samples) {
                expect(row.label, at).toMatch(/\S/u);
                expect(row.onScreen, at).toBe(true);
                expect(row.height, at).toBeGreaterThanOrEqual(44);
                expect(row.contrast, at).toBeGreaterThanOrEqual(4.5);
              }
            }
            evidence.levels.push({ lang, look, width, paper, groups });
          }
        }
      }
      await setTheme(DAY_THEME);
      await page.setViewportSize({ width: 393, height: 659 });
    }, 90_000);

    it('on a phone the saved words, all cards and a list of one’s own lie on the same paper', async () => {
      cssState.mode = 'work';
      const paper = () =>
        page.evaluate(() => {
          const { backgroundImage, boxShadow } = getComputedStyle(
            document.querySelector('#app > main'),
          );
          return { backgroundImage, boxShadow };
        });
      for (const theme of [DAY_THEME, NIGHT_THEME]) {
        await page.setViewportSize({ width: 393, height: 659 });
        await goSaved('en');
        await setTheme(theme);
        const saved = await paper();
        expect(saved.backgroundImage).toContain('gradient');
        await clickBrowse();
        await setTheme(theme);
        expect(await paper(), `all cards, ${theme}`).toEqual(saved);
        await goSaved('en');
        await clickList();
        await setTheme(theme);
        expect(await paper(), `a list, ${theme}`).toEqual(saved);
      }
    }, 90_000);

    it('finds a planted room left out and a planted hint too long, and is clean again once each is taken out', async () => {
      cssState.mode = 'work';
      const refs = await getRefs();
      cssState.mode = 'plant-room-browse';
      let plantedRoom;
      try {
        await goSaved('en');
        await clickBrowse();
        await setTheme(DAY_THEME);
        await page.setViewportSize({ width: 393, height: 659 });
        const bg = await page.evaluate(readControls, [
          { kind: 'secondary', selector: SECONDARY_SELECTOR, uniqueByFamily: true, limit: 8 },
        ]);
        plantedRoom = judgeRoomReads(
          {
            groups: [
              {
                kind: 'secondary',
                samples: bg[0].samples,
                refs: refs.day.commonSecondary,
              },
            ],
            hints: [],
          },
          { roomLabel: 'browse with planted room omission' },
        );
      } finally {
        cssState.mode = 'work';
      }
      // take the plant out at once and confirm the room is clean again
      const cleanAfterPlant = await inspectRoomsOnce(refs);
      console.log(
        `planted room left out caught: ${plantedRoom.length}; after removal faults: ${cleanAfterPlant.mainFaults.length}`,
      );

      // planted hint too long: lengthen #browse-q's own placeholder, measure live, restore at once
      await goSaved('en');
      await clickBrowse();
      await page.setViewportSize({ width: 393, height: 720 });
      const cleanBefore = judgeRoomReads(
        {
          groups: [],
          hints: await page.evaluate(readHints, ['#browse-q', { width: 393, lang: 'en' }]),
        },
        { roomLabel: 'clean before hint plant' },
      );
      const origPh = await page.evaluate(() => {
        const el = document.querySelector('#browse-q');
        const orig = el.getAttribute('placeholder');
        el.setAttribute(
          'placeholder',
          `${orig} — ${'extra words that push this hint far past the field edge '.repeat(6)}`,
        );
        return orig;
      });
      const plantedHint = await page.evaluate(readHints, ['#browse-q', { width: 393, lang: 'en' }]);
      const plantedHintFaults = judgeRoomReads(
        { groups: [], hints: plantedHint },
        { roomLabel: 'planted long hint' },
      );
      await page.evaluate(
        (orig) => document.querySelector('#browse-q').setAttribute('placeholder', orig),
        origPh,
      );
      const cleanAfterHint = judgeRoomReads(
        {
          groups: [],
          hints: await page.evaluate(readHints, ['#browse-q', { width: 393, lang: 'en' }]),
        },
        { roomLabel: 'clean after hint restored' },
      );
      evidence.planted = {
        roomLeftOutCount: plantedRoom.length,
        roomSample: plantedRoom.slice(0, 2),
        longHintCount: plantedHintFaults.length,
        longHintSample: plantedHintFaults.slice(0, 1),
      };
      console.log(`planted long hint caught: ${plantedHintFaults.length}`);

      expect(plantedRoom.length).toBeGreaterThan(0);
      expect(cleanBefore).toEqual([]);
      expect(plantedHintFaults.length).toBeGreaterThan(0);
      expect(cleanAfterHint).toEqual([]);
      expect(cleanAfterPlant.mainFaults).toEqual([]);
    }, 120_000);
  });
}
