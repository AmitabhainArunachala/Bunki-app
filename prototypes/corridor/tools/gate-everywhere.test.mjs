// The gate on every bar (frame, 2026-11-10). John: the three marks at the top of the first screen are "the TOORI, and
// portal to the menu and navigation the whole app"; "we need a bar but the whole top is quite crowded". In the current
// layout with the tabs every bar carries the first screen's gate, opening the same menu over the screen it stands on;
// the bar holds Back, Home, the gate, search and the language (and Save in an article); the cap and the bookmark leave
// it while the tabs show, the bookmark's count moving to the Today tab; the look moves into the menu; the language is
// one compact control; Back says Back everywhere; the trail row waits for a second step.
// The new bars (bars.css, the owner's yes of 2026-12-27) set the head like a printed running head, every item in its
// place on every page: the gate is the word Menu, third from the left after Back and Home, at one x on every page of
// one width; its panel opens in the middle of the window; the language prints both names; on a phone Back is its
// drawn stroke, and the word joins it from 900 px.
// Nothing stands beside the gate: the 耳 that did was taken off every screen (the owner, 2026-12-22).
// Served from the source folder at 390x844 (touch) and 1440x900, Chromium only, silent (--mute-audio, media muted,
// speech stubbed). Run: node --test prototypes/corridor/tools/gate-everywhere.test.mjs
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { buildCorridorModules } from '../../../scripts/build-reading-module.mjs';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(CORRIDOR, '../..');
const { chromium } = createRequire(join(CORRIDOR, '../../package.json'))('playwright-core');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
// John's Mac window (about 1728 wide), the phone, a smaller Mac window; the wide one again with the interface in 日本語
const WIDE = { viewport: { width: 1728, height: 1050 }, deviceScaleFactor: 1 };
const SIZES = [['1728', WIDE, 'bi'], ['390', PHONE, 'bi'], ['1440', DESK, 'bi'], ['1728ja', WIDE, 'ja']];
const withLang = (address, lang) => (lang === 'bi' ? address : `${address}${address ? '&' : '?'}ui=ja`);
const ARTICLE = 'wikinews:1403';
// [name, address, the bar's visible controls in order]. Home stands beside Back on every bar (John, 2026-12-17).
const SCREENS = [
  ['today', '?room=tray', ['back', 'bar-home', 'bar-gate', 'chrome-search', 'lang']],
  ['read', '?room=shelf', ['back', 'bar-home', 'bar-gate', 'chrome-search', 'lang']],
  ['article', `?read=${ARTICLE}`, ['back', 'bar-home', 'bar-gate', 'chrome-search', 'lang', 'chrome-keep']],
  ['learn', '?room=dojo', ['back', 'bar-home', 'bar-gate', 'chrome-search', 'lang']],
  ['words', '?room=search', ['back', 'bar-home', 'bar-gate', 'lang']],
  ['me', '?room=me', ['back', 'bar-home', 'bar-gate', 'chrome-search', 'lang']],
  ['word', `?read=${ARTICLE}&word=開催`, ['sheet-back', 'sheet-home', 'sheet-gate', 'sheet-search', 'sheet-take']],
  ['kanji', '?room=shelf&kanji=産', ['sheet-back', 'sheet-home', 'sheet-gate', 'sheet-search', 'sheet-take']],
];
// The gate keeps one place: third from the left, right after Back and Home, and at the same x on every page of one
// width (`place` is the gate's left edge on the first page read at that width).
function assertGatePlace(bar, place, where) {
  const [back, home, third] = bar.items;
  const order = bar.items.map((item) => `${item.id} ${item.l}..${item.r}`).join(', ');
  assert.ok(/back$/.test(back?.id) && /home$/.test(home?.id) && /gate/.test(third?.id), `${where}: Back, Home, then the gate (${order})`);
  assert.ok(Math.abs(bar.gate.l - home.r) <= 1, `${where}: the gate follows Home (${order})`);
  assert.ok(Math.abs(bar.gate.l - place) <= 1, `${where}: gate x ${bar.gate.l} vs ${place} on the first page of this width`);
}

let server, base, browser;
const contexts = [];
before(async () => {
  const compiled = new Map(buildCorridorModules(REPO).map((m) => [m.path, m.bytes]));
  server = createServer((request, response) => {
    const path = decodeURIComponent((request.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    if (compiled.has(rel)) {
      response.writeHead(200, { 'content-type': MIME['.mjs'], 'cache-control': 'no-store' });
      response.end(compiled.get(rel));
      return;
    }
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR) || !existsSync(file) || statSync(file).isDirectory()) {
      response.writeHead(404); response.end(); return;
    }
    response.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
});
after(async () => {
  for (const context of contexts) await context.close().catch(() => {});
  await browser?.close();
  await new Promise((done) => server?.close(done) ?? done());
});

async function open(device, address, { wait = null, places = false } = {}) {
  const context = await browser.newContext({ ...device, locale: 'en-US', timezoneId: 'Asia/Tokyo' });
  contexts.push(context);
  await silenceBrowserAudio(context);
  await context.addInitScript((places) => {
    if (globalThis.speechSynthesis) Object.getPrototypeOf(globalThis.speechSynthesis).speak = function () {};
    try {
      localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      // the layout under test, as Settings or ?layout=places keeps it on this device
      if (places) localStorage.setItem('kairo-layout', 'places');
    } catch { /* storage may be blocked */ }
  }, places);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message || error)));
  await goto(page, address, wait);
  return { page, errors };
}
async function goto(page, address, wait = null) {
  await page.goto(base + address, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 45000 });
  // the voice layer is loaded beside the app and may arrive after the app says ready: a bar is read with it in
  await page.waitForFunction(() => !!document.getElementById('read-selection-style'), null, { timeout: 45000 });
  if (wait) await page.locator(wait).waitFor();
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(500);
}

/** The bar on top (the page's bar when a page stands, else the room's): its visible controls and their boxes. */
function readBar() {
  const shown = (node) => {
    if (!node.getClientRects().length) return false;
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && box.width > 1 && box.height > 1;
  };
  const bar = document.querySelector('#sheet > .sheet-bar') || document.querySelector('#app > .chrome');
  if (!bar) return null;
  const box = (node) => { const r = node.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const items = [...bar.children].filter(shown).map((node) => ({ id: node.id || node.className, ...box(node) }));
  const gate = bar.querySelector(':scope > .bar-gate');
  return {
    which: bar.matches('.sheet-bar') ? 'sheet' : 'room', bar: box(bar), items, width: innerWidth,
    gate: gate && { ...box(gate), label: gate.getAttribute('aria-label'), expanded: gate.getAttribute('aria-expanded'), tag: gate.tagName },
  };
}

// One pass over the eight screens at every size; the first three cases read it.
const seen = {};
const skyGateX = {};
let surveyed = null;
const survey = () => (surveyed ||= (async () => {
  for (const [deviceName, device, lang] of SIZES) {
    const { page, errors } = await open(device, withLang('', lang));
    await page.locator('#ginga-symbol').waitFor();
    const sky = await page.evaluate(() => {
      const gate = document.getElementById('ginga-symbol').getBoundingClientRect();
      return {
        x: (gate.left + gate.right) / 2, label: document.getElementById('ginga-symbol').getAttribute('aria-label'),
        seal: !!document.getElementById('ginga-theme-seal'), barGates: document.querySelectorAll('.bar-gate').length,
      };
    });
    skyGateX[deviceName] = sky;
    for (const [name, address, controls] of SCREENS) {
      await goto(page, withLang(address, lang), controls[0] === 'sheet-back' ? '#sheet' : null);
      seen[`${name}@${deviceName}`] = { controls, bar: await page.evaluate(readBar) };
    }
    seen[`errors@${deviceName}`] = errors.slice();
  }
})());

test('the first screen keeps its own gate and seal, and carries no bar gate', async () => {
  await survey();
  for (const [device] of SIZES) {
    assert.equal(skyGateX[device].seal, true, `${device}: the first screen keeps its seal`);
    assert.equal(skyGateX[device].barGates, 0, `${device}: the first screen has no bar gate`);
    assert.match(skyGateX[device].label, /navigation|ナビ/);
  }
});

test('every bar carries the gate at one place, third from the left, named as the first screen\'s gate', async () => {
  await survey();
  for (const [name] of SCREENS) for (const [device] of SIZES) {
    const { bar } = seen[`${name}@${device}`];
    assert.ok(bar, `${name}@${device}: a bar`);
    assert.ok(bar.gate, `${name}@${device}: the ${bar.which} bar carries the gate`);
    assert.equal(bar.gate.tag, 'BUTTON', `${name}@${device}: the gate is a real button`);
    assert.equal(bar.gate.label, skyGateX[device].label, `${name}@${device}: the same name as the first screen's gate`);
    assert.equal(bar.gate.expanded, 'false', `${name}@${device}: aria-expanded`);
    assertGatePlace(bar, seen[`${SCREENS[0][0]}@${device}`].bar.gate.l, `${name}@${device}`);
    assert.ok(bar.gate.t >= bar.bar.t - 0.5 && bar.gate.b <= bar.bar.b + 0.5, `${name}@${device}: the gate sits inside its bar`);
  }
  for (const [device] of SIZES) assert.deepEqual(seen[`errors@${device}`], [], `${device}: no page errors`);
});

test('the bar holds Back, the gate, search and the language (and Save in an article), and nothing overlaps the gate', async () => {
  await survey();
  for (const [name] of SCREENS) for (const [device] of SIZES) {
    const { controls, bar } = seen[`${name}@${device}`];
    assert.deepEqual(bar.items.map((item) => item.id), controls, `${name}@${device}: the bar's controls, in order`);
    for (const item of bar.items) {
      assert.ok(item.l >= -0.5 && item.r <= bar.width + 0.5, `${name}@${device}: ${item.id} stays on the screen`);
      if (item.id === controls[2]) continue;
      assert.ok(item.r <= bar.gate.l || item.l >= bar.gate.r, `${name}@${device}: ${item.id} [${item.l}, ${item.r}] clears the gate [${bar.gate.l}, ${bar.gate.r}]`);
    }
  }
});

test('in Japanese and with a touched word the article bar still clears the gate at 390', async () => {
  const { page } = await open(PHONE, `?read=${ARTICLE}&ui=ja`);
  await page.locator('.reader .tok.content').first().waitFor();
  await page.locator('#mini').waitFor({ timeout: 2500 }).catch(() => {});
  await page.keyboard.press('Escape');
  // a touched word: the bar's Save names it (Save 開催), so it is at its longest
  await page.locator('.reader .tok.content').nth(3).click();
  await page.locator('#chrome-keep:not([data-save-rest])').waitFor({ state: 'attached' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  for (const lang of ['ja', 'bi']) {
    const bar = await page.evaluate(readBar);
    assert.deepEqual(bar.items.map((item) => item.id), SCREENS[2][2], `${lang}: the article bar's controls`);
    for (const item of bar.items) {
      assert.ok(item.l >= -0.5 && item.r <= bar.width + 0.5, `${lang}: ${item.id} stays on the screen`);
      if (item.id !== 'bar-gate') assert.ok(item.r <= bar.gate.l || item.l >= bar.gate.r, `${lang}: ${item.id} clears the gate`);
    }
    // both names are printed, the one in use underlined: one control of at most 64 px
    const control = bar.items.find((item) => item.id === 'lang');
    assert.ok(control.r - control.l <= 64.5, `${lang}: the language control is at most 64 px (${control.r - control.l})`);
    if (lang === 'ja') { await page.locator('#lang button').click(); await page.waitForTimeout(400); }
  }
});

test('the gate opens the same menu over an article, and closing it keeps the place', async () => {
  const { page } = await open(PHONE, `?read=${ARTICLE}`);
  await page.locator('.reader .tok.content').first().waitFor();
  await page.locator('#mini').waitFor({ timeout: 2500 }).catch(() => {});
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(300);
  const y = await page.evaluate(() => window.scrollY);
  assert.ok(y > 300, 'the article is scrolled');
  // by keyboard: Enter opens, Escape closes, focus comes home
  await page.locator('#bar-gate').focus();
  await page.keyboard.press('Enter');
  await page.locator('#gate-menu .nav-bar').waitFor();
  const menu = await page.evaluate(() => ({
    expanded: document.getElementById('bar-gate').getAttribute('aria-expanded'),
    label: document.getElementById('bar-gate').getAttribute('aria-label'),
    controls: ['#nav-search-door', '#nav-wall', '#nav-review', '#gate-menu .nav-dojo', '#gate-menu .bubble-sensei', '#nav-look']
      .filter((sel) => document.querySelector(sel)?.getClientRects().length),
    rows: [...document.querySelectorAll('#gate-menu .gate-panel .nav-station')].map((row) => row.id || row.className.replace('nav-station ', '')),
    current: document.querySelector('#gate-menu .nav-station[aria-current="page"]')?.id,
    loose: document.querySelectorAll('#gate-menu .corner-bubble').length,
    langs: document.querySelectorAll('#lang').length,
    focus: document.activeElement?.id,
    view: document.body.dataset.view,
  }));
  assert.equal(menu.expanded, 'true');
  assert.match(menu.label, /close navigation/);
  assert.deepEqual(menu.controls, ['#nav-search-door', '#nav-wall', '#nav-review', '#gate-menu .nav-dojo', '#gate-menu .bubble-sensei', '#nav-look']);
  // one panel: the kanji Wall, Review, Focus, Tutor and the look; over a room the tabs name the five places and the menu does not
  // repeat them, nor the language the bar's EN holds (lean pass, 2026-11-22); nothing loose in the corners
  assert.deepEqual(menu.rows, ['nav-wall', 'nav-review', 'nav-dojo', 'bubble-sensei', 'nav-look']);
  assert.equal(menu.current, undefined, 'the tabs mark the place you are in');
  assert.equal(menu.loose, 0);
  assert.equal(menu.langs, 1, 'one #lang on the screen');
  assert.equal(menu.focus, 'nav-search-door', 'opened from the keyboard, the look-up field takes the keys');
  assert.equal(menu.view, 'reader');
  await page.keyboard.press('Escape');
  await page.locator('#gate-menu').waitFor({ state: 'detached' });
  const closed = await page.evaluate(() => ({
    y: window.scrollY, view: document.body.dataset.view, focus: document.activeElement?.id,
    expanded: document.getElementById('bar-gate').getAttribute('aria-expanded'),
  }));
  assert.deepEqual(closed, { y, view: 'reader', focus: 'bar-gate', expanded: 'false' });
  // by touch: the gate opens it with nothing focused, a tap outside closes it
  await page.locator('#bar-gate').tap();
  await page.locator('#gate-menu .nav-bar').waitFor();
  assert.equal(await page.evaluate(() => !!document.activeElement?.closest('#gate-menu')), false, 'a pointer leaves nothing focused');
  await page.touchscreen.tap(195, 830);
  await page.locator('#gate-menu').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.scrollY), y, 'the article stays where it was');
  // a door in the menu works from here: review opens Today
  await page.locator('#bar-gate').tap();
  await page.locator('#nav-review').tap();
  await page.waitForFunction(() => document.body.dataset.view === 'tray');
  assert.equal(await page.locator('#gate-menu').count(), 0, 'the menu leaves with the room');
});

test('the menu is one panel: at most 560 px and centred in the window on a wide screen, the full width under the bar on a phone', async () => {
  for (const [device, size] of [['1728', WIDE], ['390', PHONE], ['1440', DESK]]) {
    const { page } = await open(size, '?room=me');
    await page.locator('#bar-gate').click();
    await page.locator('#gate-menu .gate-panel').waitFor();
    await page.waitForTimeout(500);
    const box = await page.evaluate(() => {
      const panel = document.querySelector('#gate-menu .gate-panel').getBoundingClientRect();
      const gate = document.getElementById('bar-gate').getBoundingClientRect();
      const chrome = document.querySelector('#app > .chrome');
      // the bar's row of controls: the prototype layer may reserve a second row under it for its own tools
      // (data-pl-extra, as padding); it takes them out while the menu stands, and the panel covers that row
      const bar = chrome.getBoundingClientRect();
      const barB = bar.bottom - (parseFloat(getComputedStyle(chrome).paddingBottom) || 0);
      return { l: panel.left, r: panel.right, t: panel.top, b: panel.bottom, gateL: gate.left, barB, h: innerHeight, w: innerWidth,
        current: document.querySelector('#gate-menu .nav-station[aria-current="page"]')?.id };
    });
    assert.equal(box.current, undefined, `${device}: over Me the tabs mark the place; the menu names no place`);
    assert.ok(box.b <= box.h + 0.5, `${device}: the panel ends on the screen`);
    if (device === '390') {
      assert.ok(box.l <= 0.5 && box.r >= 389.5, `${device}: the full width (${box.l}..${box.r})`);
      assert.ok(Math.abs(box.t - box.barB) <= 1, `${device}: right under the bar (${box.t} vs ${box.barB})`);
    } else {
      assert.ok(box.r - box.l <= 560.5, `${device}: at most 560 px (${box.r - box.l})`);
      // the word Menu stands at the left of the head; its panel opens in the middle of the window, as it did
      assert.ok(Math.abs((box.l + box.r) / 2 - box.w / 2) <= 1, `${device}: centred in the window (${(box.l + box.r) / 2} vs ${box.w / 2})`);
      assert.ok(box.gateL < box.l, `${device}: the gate stands left of its panel`);
      assert.ok(box.t >= box.barB, `${device}: under the bar`);
    }
    // no language row: the bar's EN switch and Settings hold it
    assert.equal(await page.locator('#nav-lang').count(), 0, `${device}: no language row in the menu`);
    await page.keyboard.press('Escape');
    await page.locator('#gate-menu').waitFor({ state: 'detached' });
  }
  // the first screen's gate opens the same panel, and the same keys close it.
  // Because the sky hides the footer tabs while the gate menu stands open (N1 / KEEP row 43),
  // the six named rooms (the SRS Study Room among them since 2026-12-19) stand in the sky panel alongside the five
  // doors; over-room panels above keep five rows.
  const { page } = await open(PHONE, '');
  await page.locator('#ginga-symbol').tap();
  await page.locator('.gate-panel').waitFor();
  const sky = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('.gate-panel .nav-station')].map((row) => row.id || row.className.replace('nav-station ', '')),
    visibleControls: ['#nav-search-door', '#nav-today', '#nav-study-room', '#nav-read', '#nav-learn', '#nav-words', '#nav-me', '#nav-wall', '#nav-review', '.gate-panel .nav-dojo', '.gate-panel .bubble-sensei', '#nav-look']
      .filter((sel) => document.querySelector(sel)?.getClientRects().length),
    loose: document.querySelectorAll('#app .corner-bubble').length,
    shelf: !!document.querySelector('.gate-panel #nav-read.bubble-shelf'),
    langRow: document.querySelectorAll('.gate-panel #nav-lang').length,
    current: document.querySelector('.gate-panel .nav-station[aria-current="page"]')?.id,
  }));
  assert.deepEqual(sky, {
    rows: ['nav-today', 'nav-study-room', 'nav-read', 'nav-learn', 'nav-words', 'nav-me', 'nav-wall', 'nav-review', 'nav-dojo', 'bubble-sensei', 'nav-look'],
    visibleControls: ['#nav-search-door', '#nav-today', '#nav-study-room', '#nav-read', '#nav-learn', '#nav-words', '#nav-me', '#nav-wall', '#nav-review', '.gate-panel .nav-dojo', '.gate-panel .bubble-sensei', '#nav-look'],
    loose: 0,
    shelf: true,
    langRow: 0,
    current: undefined,
  });
  await page.keyboard.press('Escape');
  await page.locator('.gate-panel').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#ginga-symbol').getAttribute('aria-expanded'), 'false');
});

test('over a word page the menu stands above the page, and closing it keeps the page', async () => {
  const { page } = await open(PHONE, `?read=${ARTICLE}&word=開催`, { wait: '#sheet' });
  // the page finishes drawing first (its examples arrive a moment after it opens): a later change of height above the
  // reading place moves the scroll by itself, which is not the menu's doing
  await page.waitForFunction(() => {
    const sheet = document.getElementById('sheet'), h = sheet?.scrollHeight || 0;
    const w = (window.__sheetSettle ||= { h: -1, n: 0 });
    w.n = h === w.h ? w.n + 1 : 0;
    w.h = h;
    return w.n >= 5;
  }, null, { polling: 100, timeout: 15000 });
  await page.evaluate(() => { document.getElementById('sheet').scrollTop = 260; });
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => ({ node: document.getElementById('sheet').dataset.node, top: document.getElementById('sheet').scrollTop }));
  assert.ok(before.top > 100, 'the page is scrolled');
  await page.locator('#sheet-gate').tap();
  await page.locator('#gate-menu .nav-bar').waitFor();
  const onTop = await page.evaluate(() => {
    // hit testing passes over inert nodes, so the page under the menu is made live for the one look at what is painted on top
    const sheet = document.getElementById('sheet'), box = document.querySelector('#gate-menu .nav-bar').getBoundingClientRect();
    sheet.inert = false;
    const hits = [[0.5, 0.5], [0.1, 0.9], [0.9, 0.2]].map(([x, y]) => !!document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)?.closest('#gate-menu'));
    sheet.inert = true;
    return { onTop: hits.every(Boolean), expanded: document.getElementById('sheet-gate').getAttribute('aria-expanded') };
  });
  assert.deepEqual(onTop, { onTop: true, expanded: 'true' });
  await page.keyboard.press('Escape');
  await page.locator('#gate-menu').waitFor({ state: 'detached' });
  const after = await page.evaluate(() => ({
    node: document.getElementById('sheet')?.dataset.node, top: document.getElementById('sheet')?.scrollTop,
    focus: document.activeElement?.id, inert: document.getElementById('sheet')?.inert,
  }));
  // the place is kept to the pixel the layout allows (one device pixel of anchoring on another engine's fonts)
  assert.ok(Math.abs(after.top - before.top) <= 1, `closing keeps the scroll: ${before.top} -> ${after.top}`);
  assert.deepEqual({ ...after, top: before.top }, { ...before, focus: 'sheet-gate', inert: false });
});

test('the look moves into the menu and opens the same picker', async () => {
  const { page } = await open(DESK, '?room=dojo');
  assert.equal(await page.locator('#app > .chrome #theme-seal').count(), 0, 'no seal in the bar');
  await page.locator('#bar-gate').click();
  const look = page.locator('#nav-look');
  await look.waitFor();
  assert.match(await look.innerText(), /look/i);
  assert.equal(await page.locator('#nav-look #theme-seal').count(), 1, 'the row carries the current seal');
  await look.click();
  await page.locator('.world-picker').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.world-picker').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'nav-look', 'focus returns to the row');
  assert.equal(await page.locator('#gate-menu').count(), 1, 'the menu is still open');
  await page.keyboard.press('Escape');
  await page.locator('#gate-menu').waitFor({ state: 'detached' });
});

test('the cap and the bookmark leave the bar with the tabs; the saved count moves to Today; without tabs they stay', async () => {
  const { page } = await open(PHONE, '?room=shelf');
  const bar = () => page.evaluate(() => ({
    cap: !!document.querySelector('#app > .chrome #chrome-dojo'), bookmark: !!document.querySelector('#app > .chrome #tray'),
    // SAVE (2026-11-11): the count above Today names itself, "Saved today · N" (#saved-today), for the words saved today
    tabs: !!document.querySelector('#primary-tabs'), count: document.querySelector('#saved-today .saved-today-count')?.textContent ?? null,
    said: document.getElementById('saved-today')?.textContent ?? null,
    name: document.getElementById('tab-today')?.getAttribute('aria-label') || '',
  }));
  assert.deepEqual(await bar(), { cap: false, bookmark: false, tabs: true, count: null, said: null, name: '' });
  await page.evaluate(async () => {
    const app = await import('/corridor.js');
    app.S.taken.push(...['開催', '世界', '遺産'].map((id, i) => ({ t: 'word', id, ts: Date.now() - i })));
    app.render();
  });
  const kept = await bar();
  assert.equal(kept.count, '3');
  assert.match(kept.said, /Saved today/);
  assert.match(kept.name, /3 saved words/);
  // where the tabs do not show (a page over the first screen), the bar keeps both doors
  await goto(page, '?kanji=産', '#sheet');
  const sky = await bar();
  assert.equal(sky.tabs, false);
  assert.equal(sky.cap, true);
  assert.equal(sky.bookmark, true);
  // a screen with neither tabs nor a trail (the Field front door) keeps the room's name in the bar: printed behind the
  // bar's fixed items and over none of them, so the gate stands where it stands on every other page of this width
  const field = await open(DESK, '?entry=field');
  const named = await field.page.evaluate(() => {
    const bar = document.querySelector('#app > .chrome');
    const crumb = bar.querySelector(':scope > .crumb'), c = crumb.getBoundingClientRect();
    const fixed = [...bar.querySelectorAll(':scope > :is(button, .lang-switch)')].filter((node) => node.getClientRects().length && node.id !== 'chrome-keep')
      .map((node) => node.getBoundingClientRect());
    return { tabs: document.body.classList.contains('has-primary-tabs'), trail: !!document.querySelector('#app > .scale-thread'),
      width: c.width, behind: fixed.every((box) => box.right <= c.left + 0.5), inBar: c.top >= bar.getBoundingClientRect().top - 0.5 && c.bottom <= bar.getBoundingClientRect().bottom + 0.5,
      gate: bar.querySelector(':scope > .bar-gate').getBoundingClientRect().left, text: crumb.textContent,
      // a name the bar prints is set in the bar's own face, as its words are
      face: getComputedStyle(crumb).fontFamily === getComputedStyle(bar.querySelector(':scope > .bar-gate')).fontFamily };
  });
  await goto(field.page, '?room=shelf');
  const place = await field.page.evaluate(() => document.querySelector('#app > .chrome > .bar-gate').getBoundingClientRect().left);
  assert.equal(named.tabs, false);
  assert.equal(named.trail, false);
  assert.ok(named.width > 10 && named.behind && named.inBar && named.face && named.text === 'Field', JSON.stringify(named));
  assert.ok(Math.abs(named.gate - place) <= 1, `the gate keeps its place beside a printed name (${named.gate} vs ${place} on the Read tab)`);
});

test('the language switch is one compact control that still switches', async () => {
  const { page } = await open(PHONE, '?room=shelf');
  const read = () => page.evaluate(() => {
    const lang = document.getElementById('lang');
    const buttons = [...lang.querySelectorAll('button')].filter((node) => node.getClientRects().length);
    return {
      role: lang.getAttribute('role'), name: lang.getAttribute('aria-label'), shown: buttons.length,
      text: buttons[0]?.textContent, width: lang.getBoundingClientRect().width, bi: document.body.classList.contains('ui-bi'),
    };
  });
  const en = await read();
  assert.equal(en.role, 'group');
  assert.equal(en.name, 'Interface language');
  assert.equal(en.shown, 1);
  assert.equal(en.text, 'EN');
  assert.ok(en.width <= 64.5, `EN width ${en.width}`);
  await page.locator('#lang button').tap();
  await page.waitForFunction(() => !document.body.classList.contains('ui-bi'));
  const ja = await read();
  assert.equal(ja.text, '日本語');
  assert.equal(ja.shown, 1);
  assert.ok(ja.width <= 64.5, `日本語 width ${ja.width}`);
  await page.locator('#lang button').tap();
  await page.waitForFunction(() => document.body.classList.contains('ui-bi'));
  assert.equal((await read()).text, 'EN');
});

test('Back says Back in every bar, and the trail row waits for a second step', async () => {
  // what a bar's Back shows and says: its printed word (if any), its drawn stroke, its size, and its spoken name
  const back = (page, sel) => page.evaluate((sel) => {
    const button = document.querySelector(sel), word = button?.querySelector('.l-ja');
    if (!button || !word) return null;
    const box = word.getBoundingClientRect(), stroke = getComputedStyle(button, '::before'), own = button.getBoundingClientRect();
    return {
      word: box.width > 10 && getComputedStyle(word).clipPath === 'none' ? word.textContent : null,
      stroke: parseFloat(stroke.width) >= 8 && parseFloat(stroke.height) >= 14 && (stroke.maskImage || stroke.webkitMaskImage || 'none') !== 'none' &&
        stroke.display !== 'none' && stroke.visibility === 'visible' && Number(stroke.opacity) === 1,
      size: own.width >= 44 && own.height >= 44,
      name: button.getAttribute('aria-label') || button.textContent.trim(),
    };
  }, sel);
  const thread = (page) => page.evaluate(() => [...document.querySelectorAll('#app > .scale-thread')].filter((node) => node.getClientRects().length).length);
  // a phone: Back is its drawn stroke, 44 by 44, and is named Back
  const stroke = { word: null, stroke: true, size: true, name: 'Back' };
  const { page } = await open(PHONE, `?read=${ARTICLE}`);
  assert.deepEqual(await back(page, '#back'), stroke, 'the article bar: the stroke, named Back');
  assert.equal(await thread(page), 1, 'the article keeps its trail');
  await goto(page, '?room=shelf');
  assert.equal(await thread(page), 0, 'the Read tab alone has no trail row');
  assert.deepEqual(await back(page, '#back'), stroke, 'the Read tab: the stroke, named Back');
  await goto(page, `?read=${ARTICLE}&word=開催`, '#sheet');
  assert.deepEqual(await back(page, '#sheet-back'), stroke, 'the word page: the stroke, named Back');
  // 900 px and wider: the word Back is printed beside the stroke in every bar
  const printed = { word: 'Back', stroke: true, size: true, name: 'Back' };
  const { page: desk } = await open(DESK, `?read=${ARTICLE}`);
  assert.deepEqual(await back(desk, '#back'), printed, 'wide, the article bar says Back');
  await goto(desk, '?room=shelf');
  assert.deepEqual(await back(desk, '#back'), printed, 'wide, the Read tab says Back');
  await goto(desk, `?read=${ARTICLE}&word=開催`, '#sheet');
  assert.deepEqual(await back(desk, '#sheet-back'), printed, 'wide, the word page says Back');
});

// The layout under test (?layout=places) gets the same gate and the same panel: its bar is Back, Home, the gate, search,
// and like the owner's layout it does not print the room's name or an article's level in the head, where the tabs or
// the path say them, so the gate has its one place there too; the panel lists its own five places and, since Review is
// one of them, does not say Review twice.
const PLACES_SCREENS = [
  ['review', '?room=dojo', ['back', 'bar-home', 'bar-gate', 'chrome-search']],
  ['bookshelf', '?room=shelf', ['back', 'bar-home', 'bar-gate', 'chrome-search']],
  ['article', `?read=${ARTICLE}`, ['back', 'bar-home', 'bar-gate', 'chrome-search', 'chrome-keep']],
  ['kanji', '?room=shelf&kanji=産', ['sheet-back', 'sheet-home', 'sheet-gate', 'sheet-search', 'sheet-take']],
];
test('the layout under test: the gate on every bar, the same panel with its own places, the place kept', async () => {
  for (const [device, size] of [['1728', WIDE], ['390', PHONE]]) {
    const { page, errors } = await open(size, '', { places: true });
    await page.locator('#ginga-symbol').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.layout), 'places');
    // the first screen's gate opens the same panel
    await page.locator('#ginga-symbol').click();
    await page.locator('.gate-panel').waitFor();
    const rows = await page.evaluate(() => [...document.querySelectorAll('.gate-panel .nav-station')].map((row) => row.id || row.className.replace('nav-station ', '')));
    // the SRS Study Room is a place of its own after Review (John, 2026-12-19)
    assert.deepEqual(rows, ['nav-review', 'nav-study-room', 'nav-bookshelf', 'nav-dictionary', 'nav-tests', 'nav-progress',
      'nav-wall', 'nav-dojo', 'bubble-sensei', 'nav-look'], `${device}: the places, then the doors that are not places`);
    assert.equal(await page.locator('#app .corner-bubble').count(), 0, `${device}: nothing loose in the corners`);
    await page.keyboard.press('Escape');
    await page.locator('.gate-panel').waitFor({ state: 'detached' });
    let place = null;
    for (const [name, address, controls] of PLACES_SCREENS) {
      await goto(page, address, controls[0] === 'sheet-back' ? '#sheet' : null);
      const bar = await page.evaluate(readBar);
      assert.deepEqual(bar.items.map((item) => item.id), controls, `${name}@${device}: the bar's controls, and no name or level among them`);
      place ??= bar.gate.l;
      assertGatePlace(bar, place, `${name}@${device}`);
      for (const item of bar.items) if (!/gate/.test(item.id)) {
        assert.ok(item.r <= bar.gate.l || item.l >= bar.gate.r, `${name}@${device}: ${item.id} [${item.l}, ${item.r}] clears the gate`);
      }
    }
    // over an article: opens, closes, the place kept
    await goto(page, `?read=${ARTICLE}`);
    await page.locator('#mini').waitFor({ timeout: 2500 }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(300);
    const y = await page.evaluate(() => window.scrollY);
    await page.locator('#bar-gate').click();
    await page.locator('#gate-menu .gate-panel').waitFor();
    assert.equal(await page.locator('#gate-menu .nav-station[aria-current="page"]').count(), 0, 'over a room the tab bar marks the place');
    await page.keyboard.press('Escape');
    await page.locator('#gate-menu').waitFor({ state: 'detached' });
    const after = await page.evaluate(() => ({ y: window.scrollY, view: document.body.dataset.view, focus: document.activeElement?.id }));
    assert.deepEqual(after, { y, view: 'reader', focus: 'bar-gate' }, `${device}: the article stays where it was`);
    assert.deepEqual(errors, [], `${device}: no page errors`);
  }
});
