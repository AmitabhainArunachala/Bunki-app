/* global document, window, process, NodeFilter, URL, URLSearchParams, getComputedStyle */
// The two bars' words on a first visit, and Notes on a deck's front page. Both were found on the build of 2026-12-27:
//   - on a first visit the bars stood with their signs alone, no Home, Menu, Today or Read, until their face had
//     arrived: the face was `font-display: block`, and the page asked for it only when its last stylesheet was read;
//   - a deck's front page kept the old Notes stamp (試 in a box, a caption under it, cut by the head's line): the
//     head's rule for Notes waited for the app to pin it, and on that page the app pins nothing.
// The face is now `swap`, as every face of the app, asked for by index.html at once, with a stand-in set to its
// measure; Notes stands in the head wherever its two neighbours do.
// A page opened by link is drawn before its data has come. Nothing holds its bar back: no timed hiding on nodes a
// render() replaces, no rule dropping Learn, Today or the crumb.
import { info } from 'node:console';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { is } from 'css-select';
import { Element } from 'domhandler';
import { chromium, webkit } from 'playwright-core';
import postcss from 'postcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const { PNG } = createRequire(import.meta.url)('pngjs');
const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const read = (file) => readFileSync(join(CORRIDOR, file), 'utf8');
const BROWSERS = !!process.env.CI || !!process.env.BUNKI_BROWSER;

describe('the bars’ face', () => {
  const css = read('bars.css');
  const html = read('index.html');
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/gu)].map((rule) => rule[1]);
  const family = (face) => /font-family:\s*"?([^";]+)"?\s*;/u.exec(face)?.[1];
  const own = faces.find((face) => family(face) === 'GM');
  const file = /url\("([^"]+)"\)/u.exec(own)?.[1];

  it('is swap, as every face of the app: the words show before it arrives', () => {
    expect(own).toMatch(/font-display:\s*swap\s*;/u);
  });

  it('is asked for by the page before any stylesheet, under the name bars.css gives it', () => {
    expect(existsSync(join(CORRIDOR, file)), file).toBe(true);
    const links = [...html.matchAll(/<link\b[^>]*>/gu)].map((link) => ({
      at: link.index,
      tag: link[0],
    }));
    const preloads = links.filter(({ tag }) => /\brel="preload"/u.test(tag));
    expect(preloads.map(({ tag }) => /\bhref="([^"]+)"/u.exec(tag)?.[1])).toEqual([file]);
    const [preload] = preloads;
    expect(preload.tag).toMatch(/\bas="font"/u);
    expect(preload.tag).toMatch(/\btype="font\/woff2"/u);
    // a face is fetched without credentials: a preload that does not say so is fetched a second time
    expect(preload.tag).toMatch(/\bcrossorigin\b/u);
    const sheet = links.find(({ tag }) => /\brel="stylesheet"/u.test(tag));
    expect(preload.at).toBeLessThan(sheet.at);
  });

  it('has a stand-in right behind it in the bars’ type: a serif of the device, Latin only, set to its measure', () => {
    const stack = /--bars-font:\s*([^;]+);/u
      .exec(css)[1]
      .split(',')
      .map((name) => name.trim());
    expect(stack[0]).toBe('GM');
    const name = stack[1].replaceAll('"', '');
    const standIns = faces.filter((face) => family(face) === name);
    expect(standIns.length, `faces named ${name}`).toBe(4);
    for (const face of standIns) {
      expect(face).toMatch(/src:\s*local\(/u);
      expect(face).not.toMatch(/url\(/u);
      expect(face).toMatch(/size-adjust:\s*[\d.]+%/u);
      // Japanese never falls to it: the words in 日本語 keep the bars' own Japanese faces
      expect(face).toMatch(/unicode-range:\s*U\+0020-024F/u);
    }
  });
});

describe('phone station names', () => {
  const script = /<script id="station-names">([\s\S]*?)<\/script>/u.exec(read('index.html'))[1];

  it('waits for the app and never compresses a name below 85 percent', () => {
    let start, resize, app, transform;
    const label = {
      parentElement: { clientWidth: 96 },
      offsetWidth: 242,
      style: {
        setProperty: (_, value) => {
          transform = value;
        },
      },
    };
    const bar = { querySelectorAll: () => [label] };
    runInNewContext(script, {
      document: {
        getElementById: (id) => (id === 'app' ? app : app && bar),
        addEventListener(event, fn) {
          expect(event).toBe('DOMContentLoaded');
          start = fn;
        },
      },
      matchMedia: () => ({ matches: true, addEventListener() {} }),
      MutationObserver: class {
        observe(node) {
          expect(node).toBeTruthy();
          expect(node).toBe(app);
        }
      },
      ResizeObserver: class {
        constructor(fn) {
          resize = fn;
        }
        observe() {}
        disconnect() {}
      },
    });
    app = {};
    start();
    resize();
    expect(transform).toBe('scaleX(0.85)');
    label.parentElement.clientWidth = 260;
    resize();
    expect(transform).toBe('');
  });
});

function append(parent, name, attrs) {
  const child = new Element(name, attrs);
  child.parent = parent;
  parent.children.push(child);
  return child;
}

// Match the actual controls against the layered rules, including nested selectors.
function importantValues(sheet, node, property, media) {
  const found = [];
  sheet.walkDecls(property, (decl) => {
    const rule = decl.parent;
    if (!decl.important || rule.selector.includes('::')) return;
    if (media && rule.parent.params !== media) return;
    let selector = rule.selector;
    for (let up = rule.parent; up && selector.includes('&'); up = up.parent)
      if (up.selector) selector = selector.replaceAll('&', `:is(${up.selector})`);
    if (is(node, selector)) found.push(decl.value);
  });
  return found;
}

describe('the head before the app is ready', () => {
  const css = read('bars.css');

  it.each([
    ['?read=story', 'reader'],
    ['?read=story&word=%E8%81%B7%E6%A5%AD', 'word'],
    ['?kanji=生', 'kanji'],
    ['?read=&word=孤', undefined],
    ['?room=shelf', undefined, '1'],
    ['?deck=n2', undefined, '1'],
    ['?sky=0', undefined, '1'],
    ['?sky=0&read=story', 'reader'],
    ['?sky=1', undefined],
    ['', undefined],
  ])(
    'reserves only the opening bar for %s without changing the active room',
    (search, expected, room) => {
      const script = /<script id="opening-bar">([\s\S]*?)<\/script>/u.exec(read('index.html'));
      for (const base of [
        'https://preview.invalid/index.html',
        'https://live.invalid/next/',
        'file:///tmp/one.html',
      ]) {
        const body = { dataset: { view: 'drift' } };
        const home = {};
        runInNewContext(script?.[1] ?? '', {
          document: { body, getElementById: (id) => id === 'opening-home' && home },
          location: { href: base + search + '#part' },
          URL,
        });
        expect(body.dataset.openingBar).toBe(expected);
        expect(body.dataset.openingRoom).toBe(room);
        expect(body.dataset.view).toBe('drift');
        expect(home.href).toBe(expected ? base : undefined);
      }
    },
  );

  it('keeps the same room bar when Open Bunki leaves the sky switched off', () => {
    const off = corridorDeclarations('sky/mount.mjs', ['offReason']);
    const decision = read('corridor.js').match(/(?:const atSky = .*;\s*)?const heroMode = .*;/u)[0];
    for (const [search, stored, sky] of [
      ['?sky=0', null, false],
      ['', '0', false],
      ['?sky=1', '0', true],
      ['', null, true],
    ]) {
      const reason = runInNewContext(`${off}\noffReason()`, {
        location: { search },
        localStorage: { getItem: () => stored },
        navigator: {},
        URLSearchParams,
      });
      for (const ready of [false, true]) {
        const hero = runInNewContext(`${decision}\nheroMode`, {
          S: { ready, view: 'drift', stack: [] },
          window: { __bunkiSkyApp: { reason } },
        });
        expect(hero, search).toBe(ready && sky);
      }
    }
  });

  it('puts Menu and Search in flow and keeps the signs in the head even with stations', () => {
    const body = new Element('body', { 'data-view': 'drift', 'data-opening-room': '1' });
    const app = append(body, 'div', { id: 'app' });
    const bar = append(app, 'div', { class: 'chrome', 'data-bar': 'room' });
    const menu = append(bar, 'button', { class: 'bar-gate', id: 'bar-gate' });
    const search = append(bar, 'button', { id: 'chrome-search' });
    const notes = append(append(body, 'div', { id: 'bunki-prototype-root' }), 'div', {
      class: 'pl-rail',
    });
    const report = append(append(body, 'div', { id: 'bunki-reports-root' }), 'div', {
      class: 'br-rail',
    });
    const sheet = postcss.parse(css);
    const values = (node, property) => importantValues(sheet, node, property);
    for (const ready of [false, true]) {
      if (ready) Object.assign(body.attribs, { class: 'has-primary-tabs', 'data-ready': '1' });
      for (const button of [menu, search]) expect(values(button, 'position')).toEqual(['static']);
      expect(values(notes, 'inset')).toEqual([expect.stringContaining('--bars-w-bug')]);
      expect(values(report, 'inset')).toEqual([expect.stringContaining('--bars-report-top')]);
    }
  });

  it('keeps the report next to Notes while a word waits for its article file', () => {
    const waiting =
      css.split("body[data-opening-bar='word'][data-view='reader']")[1]?.split('\n}')[0] || '';
    expect(waiting).toContain('#reader:empty + .note');
    expect(waiting).toContain('#chrome-keep[data-save-rest]');
    expect(waiting).toContain(':not(:has(#sheet))');
    expect(waiting).toMatch(/--bars-w-bug:\s*44px/u);
    expect(waiting).toMatch(/\.br-rail\s*\{\s*inset: env\(safe-area-inset-top/u);
  });

  it('is never held back: no timed blankout, and Learn, Today and the crumb are not dropped before ready', () => {
    expect(css).not.toMatch(/bars-not-yet|bars-unsaid/u);
    expect(css).not.toMatch(
      /:not\(\[data-ready='1'\]\)[^{]*#app > \.chrome\[data-bar='room'\] > [^{]*display:\s*none/u,
    );
    expect(css).not.toMatch(
      /#app > \.chrome\[data-bar='room'\] > :is\(#chrome-dojo, #tray, \.crumb\)\s*\{[^}]*display:\s*none/u,
    );
  });

  it('draws no pre-ready override that could take the sky over after data-bunki-entry is released at 1.5 s', () => {
    // sky/mount.mjs deletes data-bunki-entry after 1500 ms or on first input while data-ready is still unset
    expect(css).not.toMatch(
      /html:not\(\[data-bunki-entry='stars'\]\)[^{]*body[^{]*:not\(\[data-ready='1'\]\)/u,
    );
  });
});

it('keeps the report target outside the scrolling article path', () => {
  const html = new Element('html', { 'data-new-sky': '', 'data-weave': 'sky' });
  const body = append(html, 'body', { 'data-view': 'reader' });
  const app = append(body, 'div', { id: 'app' });
  const bar = append(app, 'div', { class: 'chrome', 'data-bar': 'room' });
  const path = append(app, 'nav', {
    class: 'scale-thread',
    'data-scale-room': '',
    'data-scale': 'article',
  });
  const rail = append(append(body, 'div', { id: 'bunki-reports-root' }), 'div', {
    class: 'br-rail',
  });
  // Padding scrolls with the stops. A border takes the sign out of clientWidth,
  // including before the layer measures the row and while Save's drawer is open.
  const css = read('bars.css');
  const phone = postcss.parse(css);
  const values = (node, prop) => importantValues(phone, node, prop, '(max-width: 429.98px)');
  expect(values(path, 'border-inline-end')).toEqual([]);
  append(bar, 'button', { id: 'chrome-keep' });
  for (const drawer of [false, true]) {
    if (drawer) {
      html.attribs['data-save-drawer'] = 'room';
      path.attribs['data-pl-edge'] = '';
    }
    expect(values(path, 'border-inline-end')).toHaveLength(1);
    expect(values(path, 'box-sizing')).toEqual(['border-box']);
    expect(css).toMatch(/--bars-path-sign:\s*2\.75rem;/u);
    const [width] = values(rail, 'width');
    expect(width).toBe('var(--bars-path-sign)');
    expect(values(path, 'border-inline-end')).toEqual([
      `calc(var(--bars-pad) + ${width} + env(safe-area-inset-right, 0px) + 2px) solid transparent`,
    ]);
  }
  html.attribs['data-pl-ito'] = 'on';
  expect(values(path, 'border-inline-end')).toEqual([]);
  delete html.attribs['data-pl-ito'];
  const sheet = append(body, 'section', { id: 'sheet' });
  append(sheet, 'div', { class: 'sheet-bar', 'data-bar': 'sheet' });
  expect(values(path, 'border-inline-end')).toEqual([]);
});

it('keeps Stars in the article path and reserves the missing sentence until it arrives', () => {
  const css = postcss.parse(read('bars.css'));
  const html = new Element('html', { 'data-new-sky': '', 'data-weave': 'sky' });
  const app = append(append(html, 'body', { 'data-view': 'reader' }), 'div', { id: 'app' });
  const path = append(app, 'nav', {
    class: 'scale-thread',
    'data-scale-room': '',
    'data-scale': 'article',
  });
  const stars = append(path, 'button', { 'data-scale-out': '', 'data-night-trip': '' });
  expect(importantValues(css, stars, 'position')).toEqual(['static']);
  const row = css.nodes
    .flatMap((node) => node.nodes ?? [])
    .filter((node) => node.params === '(max-width: 599px)')
    .flatMap((node) => node.nodes)
    .find((rule) => rule.selector?.endsWith("[data-scale-room][data-scale='article']"));
  const declarations = (selector) =>
    Object.fromEntries(
      row.nodes
        .filter((node) => node.selector === selector)
        .flatMap((rule) => rule.nodes.filter((d) => d.important).map((d) => [d.prop, d.value])),
    );
  expect(declarations('&:not(:has(> .scale-in))::after')).toMatchObject({
    content: "''",
    flex: '0 0 var(--bars-sentence)',
  });
});

it('gives the current place its own width before sharing the rest of a long path', () => {
  const css = postcss.parse(read('bars.css'));
  const html = new Element('html', { 'data-weave': 'sky', 'data-new-sky': '' });
  const sheet = append(append(html, 'body', {}), 'section', { id: 'sheet' });
  const row = append(sheet, 'nav', {
    class: 'scale-thread',
    'data-scale': 'part',
    'data-pl-edge': '',
  });
  append(row, 'button', { 'data-scale-out': '' });
  append(row, 'button', { 'data-scale-home': '' });
  for (const name of ['海', '水 さんずい', '池'])
    append(row, 'button', { class: 'scale-bead', title: name });
  const current = append(row, 'span', { class: 'scale-current', 'aria-current': 'step' });
  for (const scale of ['part', 'kanji', 'word', 'entry']) {
    row.attribs['data-scale'] = scale;
    expect(importantValues(css, current, 'flex')).toEqual(['0 0 max-content']);
    expect(importantValues(css, current, 'max-width')).toContain(
      'calc(100% - var(--bars-standing) - 2px)',
    );
    expect(importantValues(css, current, 'flex-basis')).toEqual([]);
  }
  row.attribs['data-scale'] = 'article';
  expect(importantValues(css, current, 'flex')).not.toContain('0 0 max-content');
});

it('refits a radical when its name grows without a window resize and yields to a touch', () => {
  const source = corridorDeclarations(
    'modules/return.mjs',
    ['threadRest', 'refitSheetThread', 'revealMountedScaleCurrent'],
    ['refitSheetThread'],
  );
  const frames = [],
    events = {};
  let resized,
    width = 64;
  const cell = (left, size) => ({
    getClientRects: () => [1],
    getBoundingClientRect() {
      const x = left - (left < 133 ? 0 : row.scrollLeft);
      const w = size ?? width;
      return { left: x, width: w, right: x + w, height: 44 };
    },
  });
  const out = cell(0, 83),
    home = cell(83, 50),
    now = cell(325);
  const row = {
    parentElement: { id: 'sheet' },
    isConnected: true,
    clientWidth: 390,
    clientLeft: 0,
    scrollLeft: 0,
    get scrollWidth() {
      return Math.max(390, 326 + width);
    },
    dataset: { scale: 'part' },
    style: { getPropertyValue: () => '', setProperty() {} },
    children: [out, home, cell(133, 44), cell(177, 104), cell(281, 44), now],
    querySelector: (q) => (q.includes('scale-out') ? out : q.includes('scale-home') ? home : now),
    closest: () => null,
    contains: () => false,
    getBoundingClientRect: () => ({ left: 0, width: 390, height: 44 }),
    addEventListener: (key, fn) => {
      events[key] = fn;
    },
    removeEventListener: (key) => {
      delete events[key];
    },
  };
  now.parentElement = row;
  now.getAttribute = () => 'step';
  runInNewContext(source + '\nrevealMountedScaleCurrent(row)', {
    row,
    document: { documentElement: { clientWidth: 390 } },
    window: { addEventListener() {} },
    requestAnimationFrame: (fn) => frames.push(fn),
    getComputedStyle: () => ({ flexDirection: 'row' }),
    ResizeObserver: class {
      constructor(fn) {
        resized = fn;
      }
      observe() {}
      disconnect() {}
    },
  });
  const paint = () => frames.splice(0).forEach((fn) => fn());
  paint();
  width = 86;
  resized?.();
  paint();
  expect(now.getBoundingClientRect().right).toBeLessThanOrEqual(390);
  expect(now.getBoundingClientRect().left).toBeGreaterThanOrEqual(133);
  events.pointerdown();
  row.scrollLeft = 0;
  resized();
  paint();
  expect(row.scrollLeft).toBe(0);
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
// the bars' face on its way: how often it was asked for, and what a request waits for before it is answered
const face = { asked: 0, held: null };

/** The app from its source, with the compiled modules a build would add. The bars' face waits for `face.held`. */
function startSite() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(file))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const type = { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' };
    if (/^fonts\/eb-garamond-/u.test(rel)) {
      face.asked += 1;
      await face.held;
      // a face is kept by the browser, as a real host lets it
      res.writeHead(200, { ...type, 'Cache-Control': 'max-age=600' });
    } else res.writeHead(200, { ...type, 'Cache-Control': 'no-store' });
    res.end(compiled.get(rel) ?? readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, origin: `http://127.0.0.1:${server.address().port}` }),
    ),
  );
}

let server;
let origin;
beforeAll(async () => {
  if (BROWSERS) ({ server, origin } = await startSite());
}, 120_000);
afterAll(async () => {
  await new Promise((done) => (server ? server.close(done) : done()));
});

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };
const MAC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

/** The Latin words the two bars print, each with the box of its control and the box of its line of letters. */
function barWords() {
  const shown = (n) =>
    n.getClientRects().length > 0 &&
    n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const box = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
  const controls = [
    ...document.querySelectorAll(
      '#app > .chrome[data-bar="room"] > :is(button, a), #app > .chrome[data-bar="room"] > .lang-switch > button, #primary-tabs > .primary-tab',
    ),
    document.querySelector('#bunki-look-seal'),
    document.querySelector('#prototype-open'),
  ].filter((n) => n && shown(n));
  const out = [];
  for (const control of controls) {
    const walk = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const text = node.nodeValue.trim();
      // the bars' Latin words: a kanji sign is drawn in another face and is not the question here
      if (!/^[A-Za-z][A-Za-z ]*$/u.test(text) || !shown(node.parentElement)) continue;
      const style = getComputedStyle(node.parentElement);
      if (parseFloat(style.fontSize) < 9 || style.clipPath !== 'none') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const letters = range.getBoundingClientRect();
      if (letters.width < 2 || letters.height < 2) continue;
      out.push({
        word: text,
        control: box(control.getBoundingClientRect()),
        letters: box(letters),
      });
    }
  }
  return out;
}

/** Whether the bars' own face has arrived, by the face's own word. (WebKit's `document.fonts.check` answers yes for a
 * face that is still on its way, so that question is not asked.) */
function faceArrived() {
  return [...document.fonts].some(
    (font) => font.family.replace(/["']/gu, '') === 'GM' && font.status === 'loaded',
  );
}

/** Whether the device has the serif the stand-in is cut from (a face made of `local()` alone is absent without it). */
function hasStandIn() {
  const probe = document.createElement('span');
  probe.textContent = 'Homeward bound 0123';
  probe.style.cssText =
    'position:absolute;visibility:hidden;white-space:nowrap;font:700 32px "GM stand-in",monospace';
  document.body.append(probe);
  const withIt = probe.getBoundingClientRect().width;
  probe.style.fontFamily = 'monospace';
  const without = probe.getBoundingClientRect().width;
  probe.remove();
  return Math.abs(withIt - without) > 1;
}

// Probe a local face separately from the fixed line boxes. Accepting a descriptor
// and actually changing the font's metrics are different questions.
async function localMetrics(src) {
  const results = {};
  for (const [name, descriptors] of Object.entries({
    plain: {},
    adjusted: { sizeAdjust: '95.3%' },
    ascent: { ascentOverride: '200%' },
    descent: { descentOverride: '200%' },
  })) {
    const font = new window.FontFace('Probe', src, descriptors);
    if (!(await font.load().catch(() => false))) return 'local serif unavailable';
    document.fonts.add(font);
    const sample = document.createElement('span');
    sample.style.cssText =
      'position:fixed;visibility:hidden;white-space:nowrap;font:100px/normal Probe';
    sample.textContent = 'SRS Study Room';
    document.body.append(sample);
    results[name] = [sample.offsetWidth, sample.offsetHeight];
    sample.remove();
    document.fonts.delete(font);
  }
  return results;
}

async function stationRow() {
  // Allow layout and resize delivery without waiting for the withheld font.
  await new Promise((done) =>
    window.requestAnimationFrame(() => window.requestAnimationFrame(done)),
  );
  return [...document.querySelectorAll('#primary-tabs > .primary-tab > .primary-tab-label')].map(
    (label) => {
      const cell = label.parentElement.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(label);
      const text = range.getBoundingClientRect();
      // Japanese and Latin can occupy separate runs of the same line.
      const middles = [...range.getClientRects()].map((r) => r.top + r.height / 2);
      const style = getComputedStyle(label);
      return {
        name: label.textContent,
        box: [cell.x, cell.y, cell.width, cell.height],
        natural: label.offsetWidth,
        width: text.width,
        margin: Math.min(text.left - cell.left, cell.right - text.right),
        spread: Math.max(...middles) - Math.min(...middles),
        line: parseFloat(style.lineHeight),
        size: parseFloat(style.fontSize),
        scale: style.transform === 'none' ? 1 : new window.DOMMatrixReadOnly(style.transform).a,
      };
    },
  );
}

/** The ink of a word in a picture, in CSS pixels: the pixels of its line that are not the ground beside it. */
function inkOf(png, scale, { letters }) {
  const at = (x, y) => (png.width * y + x) * 4;
  const x0 = Math.max(0, Math.floor((letters.x - 1) * scale));
  const x1 = Math.min(png.width, Math.ceil((letters.x + letters.w + 1) * scale));
  const y0 = Math.max(0, Math.floor(letters.y * scale));
  const y1 = Math.min(png.height, Math.ceil((letters.y + letters.h) * scale));
  const ground = at(Math.max(0, x0 - Math.round(3 * scale)), Math.round((y0 + y1) / 2));
  const ink = { count: 0, left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1) {
      const p = at(x, y);
      const far =
        Math.abs(png.data[p] - png.data[ground]) +
        Math.abs(png.data[p + 1] - png.data[ground + 1]) +
        Math.abs(png.data[p + 2] - png.data[ground + 2]);
      if (far < 120) continue;
      ink.count += 1;
      ink.left = Math.min(ink.left, x);
      ink.right = Math.max(ink.right, x + 1);
      ink.top = Math.min(ink.top, y);
      ink.bottom = Math.max(ink.bottom, y + 1);
    }
  for (const side of ['left', 'right', 'top', 'bottom']) ink[side] /= scale;
  return ink;
}

describe.skipIf(!BROWSERS).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the bars on a first visit, %s', (name, engine, args) => {
  let browser;
  // A picture is taken as the page stands. Left to itself the driver waits until every face has come, and the
  // moment in question here is the one before the bars' face has.
  const waited = process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY;
  beforeAll(async () => {
    process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    if (waited === undefined) delete process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY;
    else process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = waited;
    await browser?.close();
  });

  async function visitor(size) {
    const context = await browser.newContext({ ...size, serviceWorkers: 'block' });
    // tests are silent: no voice request leaves the page
    await context.route('**/v1/audio/**', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );
    await context.addInitScript(() => {
      if (!window.location.origin.startsWith('http')) return;
      window.localStorage.setItem('kairo-ui-lang', 'bi');
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return { context, page, errors };
  }
  const open = async (page, address) => {
    await page.goto(`${origin}/${address}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.dataset.ready === '1');
    await page.locator('#app > .chrome[data-bar="room"] > .bar-gate').waitFor();
  };
  const picture = async (page, size, label) => {
    const bytes = await page.screenshot();
    if (process.env.BARS_PICTURES) {
      mkdirSync(process.env.BARS_PICTURES, { recursive: true });
      writeFileSync(
        join(process.env.BARS_PICTURES, `${name}-${size.viewport.width}-${label}.png`),
        bytes,
      );
    }
    return PNG.sync.read(bytes);
  };

  if (name === 'chromium') {
    it('mobile text adjustment enlarges the names without enlarging an em', async () => {
      const { context, page, errors } = await visitor({
        ...PHONE,
        isMobile: true,
        viewport: { width: 320, height: PHONE.viewport.height },
      });
      try {
        await open(page, '?room=shelf&ui=bi');
        await page.locator('#tab-words').waitFor();
        await page.addStyleTag({
          content: '#primary-tabs, #primary-tabs * { text-size-adjust: 200% !important; }',
        });
        const row = await page.evaluate(stationRow);
        expect(row).toHaveLength(6);
        expect(row[3].box[1]).toBeGreaterThanOrEqual(row[0].box[1] + row[0].box[3]);
        for (const item of row) {
          expect(item.size).toBeGreaterThanOrEqual(20);
          expect(item.scale).toBeGreaterThanOrEqual(0.85);
          expect(item.margin).toBeGreaterThanOrEqual(-0.5);
        }
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    }, 60_000);
  }

  it.each(['bi', 'ja'])(
    'six stations fit with a 12 percent wider stand-in and keep their places in %s',
    async (lang) => {
      const { context, page, errors } = await visitor(PHONE);
      let release;
      face.held = new Promise((arrive) => {
        release = arrive;
      });
      const rows = async () => {
        const result = [];
        for (const percent of [100, 150, 200]) {
          await page.evaluate((value) => {
            document.documentElement.style.fontSize =
              value === 100 ? '' : `${(16 * value) / 100}px`;
          }, percent);
          for (const width of [320, 360, 390, 430]) {
            await page.setViewportSize({ width, height: PHONE.viewport.height });
            const row = await page.evaluate(stationRow);
            expect(row).toHaveLength(6);
            expect(row[1].name).toBe(lang === 'bi' ? 'SRS Study Room' : 'SRS学習室');
            if (percent > 100)
              expect(row[3].box[1]).toBeGreaterThanOrEqual(row[0].box[1] + row[0].box[3]);
            for (const [i, item] of row.entries()) {
              const message = `${width}px at ${percent}% ${JSON.stringify(item)}`;
              const [x, y, w, h] = item.box;
              expect(y, message).toBe(row[percent === 100 || i < 3 ? 0 : 3].box[1]);
              expect(x, message).toBeGreaterThanOrEqual(0);
              expect(x + w, message).toBeLessThanOrEqual(width);
              expect(w, message).toBeGreaterThanOrEqual(44);
              expect(h, message).toBeGreaterThanOrEqual(44);
              expect(item.scale, message).toBeGreaterThanOrEqual(0.85);
              expect(item.size, message).toBeGreaterThanOrEqual(percent === 100 ? 11 : 20);
              expect(item.size, message).toBe(row[0].size);
              expect(item.width, message).toBeGreaterThan(0);
              expect(item.margin, message).toBeGreaterThanOrEqual(-0.5);
              expect(item.spread, message).toBeLessThan(item.line / 2);
            }
            result.push(row);
          }
        }
        return result;
      };
      try {
        await open(page, `?room=shelf&ui=${lang}`);
        await page.locator('#tab-words').waitFor();
        const css = read('bars.css');
        if (lang === 'bi') {
          const source = /font-weight: 550 649;[^}]*src: ([^;]+);/u.exec(css)[1];
          const metrics = await page.evaluate(localMetrics, source);
          info(name, 'local serif [width, height]', metrics);
          if (typeof metrics === 'string') {
            const system = 'local("DejaVu Serif"), local("Arial"), local("Helvetica")';
            info(
              name,
              'other local face [width, height]',
              await page.evaluate(localMetrics, system),
            );
          }
        }
        const local = await rows();
        // No Times or Liberation Serif. Shippori's "Words" alone takes nearly 47px.
        await page.addStyleTag({ content: '#primary-tabs { --bars-font: GM, var(--bars-ja); }' });
        await page.evaluate(() =>
          document.fonts.load('800 14px "Shippori Mincho B1"', 'SRS Words'),
        );
        const shippori = await rows();
        // Same font bytes, separate face. Only Latin grows, including SRS in SRS学習室.
        const file = /url\("([^"]+\.woff2)"\)/u.exec(css)[1];
        const bytes = readFileSync(join(CORRIDOR, file), 'base64');
        await page.addStyleTag({
          content: `@font-face {
          font-family: Wide; src: url(data:font/woff2;base64,${bytes});
          font-weight: 400 800; unicode-range: U+0020-024F; size-adjust: 112%;
        }
        #primary-tabs { --bars-font: GM, Wide, var(--bars-ja); }`,
        });
        await page.evaluate(() => document.fonts.load('600 14px Wide', 'SRS'));
        const wide = await rows();
        expect(await page.evaluate(faceArrived)).toBe(false);
        release();
        await page.waitForFunction(faceArrived);
        await page.evaluate(() => document.fonts.ready);
        const final = await rows();
        const boxes = (set) => set.map((row) => row.map((item) => item.box));
        expect(boxes(local)).toEqual(boxes(final));
        expect(boxes(shippori)).toEqual(boxes(final));
        expect(boxes(wide)).toEqual(boxes(final));
        const study = (set) => set[2][1].natural;
        info(
          name,
          lang,
          'Study Room widths, device / Shippori / wide / final',
          [local, shippori, wide, final].map(study),
        );
        if (lang === 'bi') {
          expect(shippori[2][4].natural).toBeGreaterThan(final[2][4].natural);
          expect(study(wide) / study(final)).toBeCloseTo(1.12, 1);
        } else expect(study(wide)).toBeGreaterThan(study(final));
        expect(errors).toEqual([]);
      } finally {
        release();
        face.held = null;
        await context.close();
      }
    },
    120_000,
  );

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'with their face held back the words stand at once on %s, and none goes elsewhere when it arrives',
    async (_where, size) => {
      const { context, page, errors } = await visitor(size);
      let release;
      face.asked = 0;
      face.held = new Promise((arrive) => {
        release = arrive;
      });
      try {
        await open(page, '?room=shelf');
        await page.locator('#primary-tabs > .primary-tab').first().waitFor();
        await page.locator('#prototype-open').waitFor();
        // the bars have just been drawn and their face is on its way: this is the moment that showed signs alone
        const drawn = Date.now();
        await page.waitForTimeout(300);
        // the test's own server holds the face back: it has been asked for and cannot have come
        expect(face.asked, 'the face is asked for').toBeGreaterThanOrEqual(1);
        expect(await page.evaluate(faceArrived), 'the face has arrived').toBe(false);
        const standIn = await page.evaluate(hasStandIn);
        // this is what the stand-in is for; a Mac and an iPhone have its serif
        if (process.platform === 'darwin') expect(standIn, 'the stand-in’s serif').toBe(true);
        const before = await page.evaluate(barWords);
        const first = await picture(page, size, 'held');
        const words = before.map((row) => row.word);
        expect(words, 'the words of the head and of the stations').toEqual(
          expect.arrayContaining(['Home', 'Menu', 'Today', 'Read', 'Learn', 'Words', 'Me']),
        );
        const inkBefore = before.map((row) => inkOf(first, size.deviceScaleFactor, row));
        before.forEach((row, i) =>
          expect(
            inkBefore[i].count,
            `${row.word} is printed while the face is on its way`,
          ).toBeGreaterThan(20),
        );

        // three seconds of a slow line, and nothing has changed in the meantime
        await page.waitForTimeout(Math.max(0, 3_000 - (Date.now() - drawn)));
        expect(await page.evaluate(faceArrived), 'the face has arrived').toBe(false);
        expect(await page.evaluate(barWords), 'the words after three seconds of waiting').toEqual(
          before,
        );

        release();
        await page.waitForFunction(faceArrived);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        const after = await page.evaluate(barWords);
        const second = await picture(page, size, 'arrived');
        expect(after.map((row) => row.word)).toEqual(words);
        const round = (n) => Math.round(n * 100) / 100;
        const moved = before.map((row, i) => {
          const ink = inkOf(second, size.deviceScaleFactor, after[i]);
          return {
            word: row.word,
            // the control: where the word can be pressed
            x: round(after[i].control.x - row.control.x),
            y: round(after[i].control.y - row.control.y),
            w: round(after[i].control.w - row.control.w),
            h: round(after[i].control.h - row.control.h),
            // the ink: where the word is seen (its left end, its middle, the line it stands on)
            left: round(ink.left - inkBefore[i].left),
            middle: round((ink.left + ink.right - inkBefore[i].left - inkBefore[i].right) / 2),
            line: round(ink.bottom - inkBefore[i].bottom),
            ink: ink.count,
          };
        });
        if (process.env.BARS_PICTURES)
          writeFileSync(
            join(process.env.BARS_PICTURES, `${name}-${size.viewport.width}-moved.json`),
            JSON.stringify({ standIn, moved }, null, 1),
          );
        for (const row of moved) expect(row.ink, `${row.word} in its own face`).toBeGreaterThan(20);
        // no bar grows or shrinks, and no control changes its row
        expect(
          moved.filter((row) => Math.abs(row.y) > 0.5 || Math.abs(row.h) > 0.5),
          'controls that changed their row or height',
        ).toEqual([]);
        // A word in another face is never the same to the pixel. With the stand-in it stays within two and a half pixels
        // of where it stood, a seventh of a letter: nothing a reader sees as a move. (On a Mac the stations stand in one
        // row, and what each word is wider or narrower adds up: 2.0 is the best one measure can do for all of them.) A device without the stand-in's serif shows its own.
        if (standIn)
          expect(
            moved.filter((row) =>
              [row.x, row.w, row.left, row.middle, row.line].some((d) => Math.abs(d) > 2.5),
            ),
            'words more than two and a half pixels from where they stood',
          ).toEqual([]);
        // asked for once: the page's early request and the stylesheet's own are one
        expect(face.asked, 'requests for the face').toBe(1);
        expect(errors).toEqual([]);
      } finally {
        release();
        face.held = null;
        await context.close();
      }
    },
    120_000,
  );

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'on a deck’s front page Notes is the word in its usual place, on %s',
    async (_where, size) => {
      const { context, page, errors } = await visitor(size);
      /** Notes as it stands: what it prints, whether it is boxed, and where from the window's right edge. */
      const notes = () =>
        page.evaluate(() => {
          const button = document.querySelector('#prototype-open');
          const caption = button.querySelector(':scope > .seal-caption');
          const style = getComputedStyle(button);
          const r = button.getBoundingClientRect();
          const c = caption.getBoundingClientRect();
          const head = document
            .querySelector('#app > .chrome[data-bar="room"]')
            .getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return {
            word: caption.textContent.trim(),
            wordSize: parseFloat(getComputedStyle(caption).fontSize),
            sign: parseFloat(style.fontSize),
            boxed:
              parseFloat(style.borderTopWidth) > 0 ||
              style.backgroundImage !== 'none' ||
              !/rgba\(0, 0, 0, 0\)|transparent/u.test(style.backgroundColor),
            fromRight: Math.round(window.innerWidth - r.right),
            top: Math.round(r.top),
            size: [Math.round(r.width), Math.round(r.height)],
            insideHead: c.top >= head.top - 0.5 && c.bottom <= head.bottom + 0.5,
            pressed: !!at && button.contains(at),
          };
        });
      try {
        await open(page, '?room=shelf');
        await page.locator('#prototype-open').waitFor();
        await page.waitForTimeout(500);
        const usual = await notes();
        expect(usual).toMatchObject({
          word: 'Notes',
          sign: 0,
          boxed: false,
          insideHead: true,
          pressed: true,
        });
        expect(usual.wordSize).toBeGreaterThanOrEqual(9);

        await open(page, '?deck=n2');
        await page.waitForFunction(() => document.documentElement.dataset.room === 'deckplay');
        await page.locator('#prototype-open').waitFor();
        await page.waitForTimeout(500);
        expect(await notes(), 'Notes on the deck’s front page').toEqual(usual);
        if (process.env.BARS_PICTURES) await picture(page, size, 'deck');
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    },
    120_000,
  );

  /** What a reader has of the head, the three signs over it and the sentence of waiting. */
  function firstMoment() {
    const shown = (n) =>
      !!n &&
      n.getClientRects().length > 0 &&
      n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const name = (n) => (n.id ? `#${n.id}` : `.${String(n.className).split(' ')[0]}`);
    // covered: its middle answers to something that is no part of it
    const covered = (n) => {
      const r = n.getBoundingClientRect();
      // At phone width the trail is a clipped 1px label for assistive technology
      // (corridor.css). It has no hit point. Still check every control and any printed trail.
      if (
        n.matches('.crumb') &&
        r.width <= 1 &&
        r.height <= 1 &&
        getComputedStyle(n).clipPath === 'inset(50%)'
      )
        return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit && (n === hit || n.contains(hit)));
    };
    const probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;background:var(--bars-ground)';
    document.body.append(probe);
    const ground = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const head = document.querySelector('#app > .chrome[data-bar="room"]');
    const carried = head ? [...head.children].filter(shown) : [];
    const said = document.querySelector('#app .loading');
    return {
      ready: document.body.dataset.ready === '1',
      error: document.body.dataset.error || '',
      barsGround: ground,
      // Personal texts have their own controls and a boot error replaces the whole room.
      // Neither has room chrome. Keep reporting a missing head to callers that require one.
      timedBlankout: (head ? [head, ...head.querySelectorAll('*')] : []).filter((n) =>
        getComputedStyle(n)
          .animationName.split(',')
          .some((a) => a.trim().startsWith('bars-')),
      ).length,
      head: head && {
        shown: shown(head),
        ground: getComputedStyle(head).backgroundColor,
        height: Math.round(head.getBoundingClientRect().height),
        carries: carried.map(name),
        covered: carried.filter(covered).map(name),
      },
      signs: ['#prototype-open', '#bunki-report-bug', '#bunki-look-seal'].filter((selector) =>
        shown(document.querySelector(selector)),
      ),
      said: said && { words: said.textContent.trim(), shown: shown(said) },
      stations: !!document.querySelector('#primary-tabs'),
    };
  }
  /** A visitor whose data is held before it takes a connection: every other file of the page still comes. */
  async function slowVisitor(size, answer = null) {
    const seat = await visitor(size);
    const data = { asked: 0, arrive: null };
    const held = new Promise((done) => {
      data.arrive = done;
    });
    await seat.context.route(/\/data\/[^?]*\.json(\?|$)/u, async (route) => {
      data.asked += 1;
      if (answer) return route.fulfill(answer);
      await held;
      return route.continue().catch(() => {});
    });
    return { ...seat, data };
  }
  const drawn = async (page, address) => {
    await page.goto(`${origin}/${address}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => !!document.querySelector('#app > .chrome[data-bar="room"]'));
    const at = Date.now();
    await page.waitForTimeout(400);
    return at;
  };

  it('keeps the second 水 さんずい whole after 海, さんずい, 池, さんずい', async () => {
    const { context, page } = await visitor(PHONE);
    try {
      await page.goto(origin + '/?kanji=海&ui=bi');
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-new-sky', '');
        document.documentElement.setAttribute('data-weave', 'sky');
      });
      const part = (kanji) =>
        page.locator(`#sheet[data-node="kanji:${kanji}"] .kj-part-tile[data-radical]`);
      await part('海').tap();
      await page.locator('#sheet .cat-grid button[data-kanji="池"]').tap();
      await part('池').tap();
      const current = page.locator(
        '#sheet[data-node^="catalog:classical-radical:"] > .scale-thread > .scale-current',
      );
      await current.waitFor();
      await page
        .locator('#sheet .radical-tile-stroke.is-radical')
        .first()
        .waitFor({ state: 'attached' });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const check = () =>
        current.evaluate((node) => {
          const box = node.getBoundingClientRect(),
            row = node.parentElement;
          const range = document.createRange();
          range.selectNodeContents(node);
          const text = range.getBoundingClientRect();
          return {
            labels: [...row.querySelectorAll('.scale-bead,.scale-current')].map((n) =>
              n.textContent.trim(),
            ),
            left: box.left,
            right: box.right,
            sky: row.querySelector('[data-scale-home]').getBoundingClientRect().right,
            fits:
              text.left >= box.left - 1 &&
              text.right <= box.right + 1 &&
              node.scrollWidth <= node.clientWidth + 1,
            line: getComputedStyle(node).textDecorationLine,
          };
        });
      const first = await check();
      expect(first.labels.slice(-4)).toEqual(['海', '水 さんずい', '池', '水 さんずい']);
      expect(first.left).toBeGreaterThanOrEqual(first.sky - 1);
      expect(first.right).toBeLessThanOrEqual(390);
      expect(first.fits).toBe(true);
      expect(first.line).toContain('underline');
      await page.waitForTimeout(400);
      expect(await check()).toEqual(first);
    } finally {
      await context.close();
    }
  }, 60000);

  it('at 320 with larger letters the last path button opens the sentence, clear of Report', async () => {
    const { context, page } = await visitor({ ...PHONE, viewport: { width: 320, height: 568 } });
    try {
      await open(page, '?read=bunki-essay-n1-city&ui=bi');
      const last = page.locator('#app > .scale-thread > [data-scale-in]:last-child');
      const report = page.locator('#bunki-report-bug');
      await last.waitFor();
      await report.waitFor();
      await page.addStyleTag({ content: 'html { font-size: 20px !important; }' });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      // The source page has no sky. Exercise its reserved first place too, with
      // the same switch the sky uses when Stars becomes available.
      const edges = await last.evaluate((button) => {
        const row = button.parentElement;
        const door = row.querySelector('[data-scale-out]');
        const root = document.documentElement;
        const start = () => button.getBoundingClientRect().left;
        root.setAttribute('data-new-sky', '');
        const waiting = start();
        door.setAttribute('data-night-trip', '');
        const stars = start();
        const title = row.querySelector('.scale-current');
        const loaded = title.getBoundingClientRect().width;
        button.remove();
        const spacer = getComputedStyle(row, '::after').content;
        const pending = title.getBoundingClientRect().width;
        row.append(button);
        row.scrollLeft = row.scrollWidth;
        return {
          position: getComputedStyle(door).position,
          spacer,
          pending,
          loaded,
          waiting,
          stars,
          end: row.getBoundingClientRect().left + row.clientWidth,
          labelFits: button.scrollWidth <= button.clientWidth + 1,
        };
      });
      const button = await last.boundingBox();
      const sign = await report.boundingBox();
      expect(edges.position).toBe('static');
      expect(edges.spacer).toBe('""');
      expect(edges.pending).toBeCloseTo(edges.loaded, 0);
      expect(edges.waiting).toBe(edges.stars);
      expect(edges.end).toBeLessThan(sign.x);
      expect(edges.labelFits).toBe(true);
      expect(button.x).toBeGreaterThanOrEqual(0);
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.x + button.width).toBeLessThan(sign.x);
      expect(Math.abs(button.y - sign.y)).toBeLessThan(2);
      // A coordinate tap cannot scroll a covered button into view for us.
      await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
      await page.locator('#sheet[data-node^="sent:"]').waitFor();
      expect(await page.locator('#bunki-reports-root dialog[open]').count()).toBe(0);
    } finally {
      await context.close();
    }
  }, 60_000);

  it('keeps Notes and Report still when only the linked word’s article is late', async () => {
    const { context, page } = await visitor({ ...PHONE, viewport: { width: 320, height: 568 } });
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    try {
      // Boot needs articles/index.json to reach the reader. Only hold the requested body.
      await context.route('**/data/articles/bunki-essay-n1-city.json', async (route) => {
        await held;
        await route.continue().catch(() => {});
      });
      await drawn(page, '?read=bunki-essay-n1-city&word=職業');
      await page.locator('body[data-ready] #reader:empty + .note').waitFor();
      const signs = ['#prototype-open', '#bunki-report-bug'];
      const boxes = () =>
        Promise.all(
          signs.map(async (id) => {
            const sign = page.locator(id);
            await sign.click({ trial: true, timeout: 5000 });
            return sign.boundingBox();
          }),
        );
      const before = await boxes();
      expect(await page.locator('#chrome-keep[data-save-rest]').isVisible()).toBe(false);
      release();
      await page.locator('#sheet-take').waitFor();
      const after = await boxes();
      for (const [i, box] of before.entries())
        for (const key of ['x', 'y', 'width', 'height'])
          expect(Math.abs(after[i][key] - box[key])).toBeLessThanOrEqual(2.5);
    } finally {
      release();
      await context.close();
    }
  }, 60_000);

  it.each(['?read=bunki-essay-n1-city', '?read=bunki-essay-n1-city&word=職業'])(
    'at 320 every door answers while %s waits, then Menu and Search stay put',
    async (address) => {
      const { context, page, data } = await slowVisitor({
        ...PHONE,
        viewport: { width: 320, height: 568 },
      });
      try {
        await drawn(page, address);
        const first = await page.evaluate(firstMoment);
        expect(first.ready).toBe(false);
        expect(first.head.ground).toBe(first.barsGround);
        const buttons = page.locator('#app > .chrome');
        const box = async (selector) => {
          const node = page.locator(selector).first();
          await node.click({ trial: true, timeout: 5000 });
          return node.boundingBox();
        };
        const menu = await box('#bar-gate');
        const search = await box('#chrome-search');
        for (const selector of ['#opening-home', '#chrome-dojo', '#tray', '#lang button'])
          await box(selector);
        await buttons.locator('.bar-gate').click();
        await page.locator('#gate-menu').waitFor();
        await page.keyboard.press('Escape');
        data.arrive();
        const word = address.includes('&word=');
        await page.locator(word ? '#sheet-take' : '#chrome-keep').waitFor();
        expect(await page.locator('#opening-home').isVisible()).toBe(false);
        for (const [before, id] of [
          [menu, word ? '#sheet-gate' : '#bar-gate'],
          [search, word ? '#sheet-search' : '#chrome-search'],
        ]) {
          const after = await box(id);
          for (const key of ['x', 'y', 'width', 'height'])
            expect(Math.abs(after[key] - before[key])).toBeLessThanOrEqual(2.5);
        }
      } finally {
        data.arrive();
        await context.close();
      }
    },
    60_000,
  );

  it.each([
    ['an article', 'a phone', '?read=bunki-essay-n1-city', PHONE],
    ['an article', 'a Mac', '?read=bunki-essay-n1-city', MAC],
    ['a kanji', 'a phone', '?kanji=%E7%94%9F', PHONE],
    ['the shelf', 'a phone', '?room=shelf', PHONE],
    ['the shelf', 'a Mac', '?room=shelf', MAC],
  ])(
    '%s opened by link on %s: from the first picture the bar stands unhidden, and stays when pressed and when ready',
    async (_what, _where, address, size) => {
      const { context, page, data, errors } = await slowVisitor(size);
      try {
        await drawn(page, address);
        const first = await page.evaluate(firstMoment);
        expect(data.asked, 'data asked for and held').toBeGreaterThan(0);
        expect(first.ready).toBe(false);
        expect(first.head.shown, 'the bar shows at once').toBe(true);
        expect(first.timedBlankout, 'no timed blankout on the bar or its children').toBe(0);
        expect(first.head.carries.length).toBeGreaterThan(0);
        expect(first.said?.words.length).toBeGreaterThan(0);
        expect(first.said.shown).toBe(true);

        // a press that renders again (the language switch) must not blank the bar either
        await page.locator('#app > .chrome[data-bar="room"] #lang button').first().click();
        const afterPress = await page.evaluate(firstMoment);
        expect(afterPress.head.shown).toBe(true);
        expect(afterPress.timedBlankout).toBe(0);
        expect(afterPress.head.carries.length).toBeGreaterThan(0);

        data.arrive();
        await page.waitForFunction(() => document.body.dataset.ready === '1');
        await page.locator('#prototype-open').waitFor();
        await page.waitForTimeout(600);
        const ready = await page.evaluate(firstMoment);
        expect(ready.signs).toEqual(
          expect.arrayContaining(['#prototype-open', '#bunki-report-bug']),
        );
        if (address !== '?kanji=%E7%94%9F') {
          expect(ready.head.ground).toBe(ready.barsGround);
          expect(ready.head.carries).toEqual(expect.arrayContaining(['#bar-gate']));
        }
        expect(errors).toEqual([]);
      } finally {
        data.arrive();
        await context.close();
      }
    },
    60_000,
  );

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'a start that hangs still has its bar at once and never blanks it, on %s',
    async (_where, size) => {
      const { context, page, data } = await slowVisitor(size);
      try {
        await drawn(page, '?read=bunki-essay-n1-city');
        const first = await page.evaluate(firstMoment);
        expect(first.head.shown).toBe(true);
        expect(first.timedBlankout).toBe(0);
        expect(first.head.carries).toEqual(expect.arrayContaining(['#bar-gate', '#chrome-search']));
        await page.waitForTimeout(1_000);
        await page.locator('#app > .chrome[data-bar="room"] #lang button').first().click();
        const later = await page.evaluate(firstMoment);
        expect(later.ready).toBe(false);
        expect(later.head.shown).toBe(true);
        expect(later.timedBlankout).toBe(0);
        expect(later.head.carries).toEqual(expect.arrayContaining(['#bar-gate', '#chrome-search']));
        expect(later.head.covered).toEqual([]);
        expect(later.said.shown).toBe(true);
      } finally {
        data.arrive();
        await context.close();
      }
    },
    60_000,
  );

  it.each([
    ['a phone', PHONE],
    ['a Mac', MAC],
  ])(
    'one’s own texts never say “ready”: Notes and the report sign are there with the page, on %s',
    async (_where, size) => {
      const { context, page, errors } = await visitor(size);
      try {
        await open(page, '?room=dojo');
        await page.locator('[data-deck="personal"]').first().click();
        await page.locator('.pc-file').waitFor({ state: 'attached' });
        await page.waitForTimeout(800);
        const there = await page.evaluate(firstMoment);
        // this page is drawn without the app's data and never says so: nothing may wait for that word here
        expect(there.ready).toBe(false);
        expect(there.signs).toEqual(
          expect.arrayContaining(['#prototype-open', '#bunki-report-bug']),
        );
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    },
    60_000,
  );

  it('after an error at the start the app’s own words are shown', async () => {
    const { context, page } = await slowVisitor(PHONE, { status: 500, body: 'no' });
    try {
      await page.goto(`${origin}/?read=bunki-essay-n1-city`, { waitUntil: 'commit' });
      await page.waitForFunction(() => !!document.body?.dataset.error);
      await page.waitForTimeout(300);
      const after = await page.evaluate(firstMoment);
      expect(after.said.words).toMatch(/could not load/u);
      expect(after.said.shown).toBe(true);
    } finally {
      await context.close();
    }
  }, 60_000);
});
