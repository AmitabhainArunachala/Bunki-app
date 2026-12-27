/* global document, window, localStorage, getComputedStyle */
// The SRS Study Room's focus skin (decks/player/room-skin.mjs) on a stand-in for Study: the same places it reads and
// writes (Today's counts, the theme picker, the save line), no study record and no network beyond this folder.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readableAccent, roomLookOf } from '../decks/player/room-skin.mjs';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(join(CORRIDOR, '../../package.json'))('playwright-core');
const MIME = { '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const PAGE = `<!doctype html><html lang="en" data-room-skin data-room-look="lake"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><style>:root{--ink:#1d1913;--surface:#fbf7ef;--ground:#ebe4d6}</style>
<body><div id="app"></div><script type="module">
import { mountRoomSkin } from '/decks/player/room-skin.mjs';
const root = document.querySelector('#app');
root.innerHTML = '<section class="today"><header class="screen-head"><h1>Today</h1><p>Wednesday</p></header>' +
  '<div class="today-plan"><p class="today-counts"></p></div>' +
  '<label>Theme <select data-theme-picker><option value="auto">Auto</option><option value="washi">Washi</option>' +
  '<option value="dark">Dark</option><option value="ai">Ai</option><option value="light">Light</option></select></label></section>' +
  '<p data-save-status>Saved on this device.</p>';
const state = { screen: 'today', interfaceLanguage: 'en' };
window.log = { left: 0, ready: 0, order: [], themes: [], writes: 0 };
const picker = root.querySelector('select');
picker.value = localStorage.getItem('own') || 'auto';
picker.addEventListener('change', () => { window.log.themes.push(picker.value); localStorage.setItem('own', picker.value); });
window.counts = (html) => { root.querySelector('.today-counts').innerHTML = html; };
window.counts(new URLSearchParams(location.search).get('counts') || '20 new cards');
new MutationObserver((rows) => { window.log.writes += rows.length; }).observe(root, { childList: true, subtree: true, characterData: true });
window.room = mountRoomSkin({
  app: { read: () => state, navigate: (screen) => { state.screen = screen; root.append(''); } },
  root,
  port: {
    leave: () => { window.log.left += 1; },
    barReady: () => { window.log.ready += 1; window.log.order.push(document.querySelector('.room-back') ? 'bar' : 'no bar'); },
  },
});
window.up = true;
</script></body></html>`;

let server, base, browser;
before(async () => {
  server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (path === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return response.end(PAGE);
    }
    const file = resolve(CORRIDOR, `.${path}`);
    if (!file.startsWith(CORRIDOR) || !existsSync(file) || statSync(file).isDirectory()) {
      response.writeHead(404);
      return response.end();
    }
    response.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    return response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
});
after(async () => {
  await browser?.close();
  await new Promise((done) => server.close(done));
});

async function open(t, { counts = '20 new cards', saved = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  t.after(() => context.close());
  await context.addInitScript((rows) => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    for (const [key, value] of Object.entries(rows)) localStorage.setItem(key, value);
  }, saved);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(`${base}?counts=${encodeURIComponent(counts)}`);
  await page.waitForFunction(() => window.up === true);
  return page;
}
const settled = (page) => page.waitForTimeout(150);
const look = (page) => page.evaluate(() => document.documentElement.dataset.roomLook);
const theme = (page) => page.evaluate(() => document.querySelector('select[data-theme-picker]').value);
const pick = async (page, name) => {
  await page.locator('.room-swatch').click();
  await page.locator('.room-look', { hasText: name }).click();
  await page.keyboard.press('Escape');
  await settled(page);
};

test('any accent becomes text at 7:1 or better, and keeps its own colour where that already reads', () => {
  const grounds = [['#1d1913', '#fbf7ef'], ['#12161b', '#ffffff'], ['#eeeae2', '#15181c'], ['#e8ecf6', '#121830']];
  const accents = ['#e3b566', '#ff7a59', '#8fd1a8', '#b23a26', '#2f5bd3', '#ffff00', '#000000', '#ffffff', '#808080', '#ff00ff'];
  for (const [ink, surface] of grounds) {
    for (const accent of accents) {
      const text = readableAccent({ accent, ink, surface });
      assert.ok(contrast(text, surface) >= 7, `${accent} on ${surface}: ${text} ${contrast(text, surface).toFixed(2)}`);
      if (contrast(accent, surface) >= 7) assert.equal(text, accent);
    }
  }
  assert.equal(readableAccent({ accent: 'red', ink: '#000000', surface: '#ffffff' }), null);
});

test('an unknown or old saved look opens the lake', () => {
  for (const saved of [null, '', 'classic', 'lake', 'nonsense']) assert.equal(roomLookOf(saved), 'lake');
  assert.equal(roomLookOf('washi'), 'washi');
});

test('a line of zeros settles: the room does not go on rewriting Today', async (t) => {
  for (const counts of ['0 due · 0 new', '0 due · 5 new', '20 new cards']) {
    const page = await open(t, { counts });
    await settled(page);
    const first = await page.evaluate(() => window.log.writes);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.log.writes), first, counts);
    const stood = await page.locator('.today-counts .room-num').allTextContents();
    assert.deepEqual(stood, counts.match(/\d+/g).filter((n) => n !== '0'), 'a zero never stands up as the big number');
    assert.equal((await page.locator('.today-counts').textContent()).replace(/\u00a0/g, ' '), counts);
  }
});

test('leaving a look of the room’s own gives the learner’s own theme back', async (t) => {
  const page = await open(t, { saved: { own: 'washi' } });
  assert.equal(await look(page), 'lake');
  assert.equal(await theme(page), 'washi');
  await pick(page, 'Ai');
  assert.equal(await look(page), 'ai');
  assert.equal(await theme(page), 'ai', 'the look borrows a theme for its base');
  await pick(page, 'Koke');
  await page.reload();
  await page.waitForFunction(() => window.up === true);
  assert.equal(await look(page), 'koke', 'the chosen look is kept');
  await pick(page, 'Lake');
  assert.equal(await look(page), 'lake');
  assert.equal(await theme(page), 'washi');
});

test('the host hears that the bar is up only when the way back is there, and the way back leaves', async (t) => {
  const page = await open(t);
  assert.deepEqual(await page.evaluate(() => window.log.order), ['bar']);
  await page.locator('.room-back').click();
  assert.equal(await page.evaluate(() => window.log.left), 1);
});

test('the asked word’s colour follows the look, and the lake leaves Study’s own', async (t) => {
  const page = await open(t);
  const text = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--room-accent-text').trim());
  assert.equal(await text(), '');
  await pick(page, 'Washi');
  const own = await text();
  assert.match(own, /^#[0-9a-f]{6}$/);
  await pick(page, 'Lake');
  assert.equal(await text(), '');
});

// Nothing on a card explains the app (A119): Study's line that a word of the answer can be pressed is out of sight.
test('the line that a word can be pressed stays out of sight in the room, in every look', async (t) => {
  const page = await open(t);
  // the frame links this sheet, not the skin (shared-frame.mjs); without it the line is there to see
  const seen = (what) => page.locator(what).isVisible();
  await page.evaluate(() => {
    const line = document.createElement('p');
    line.className = 'back-lookup-hint';
    line.setAttribute('data-back-lookup-hint', '');
    line.textContent = 'Click any word in the passage to see its reading and meaning.';
    const other = document.createElement('p');
    other.dataset.beside = '';
    other.textContent = '先入観なしで聞く。';
    document.querySelector('#app .today-plan').append(line, other);
  });
  assert.equal(await seen('[data-back-lookup-hint]'), true, 'without the room’s sheet the line stands');
  await page.addStyleTag({ url: '/decks/player/room-skin.css' });
  for (const name of ['Lake', 'Washi']) {
    if (name !== 'Lake') await pick(page, name);
    assert.equal(await seen('[data-back-lookup-hint]'), false, `${name}: the line is out of sight`);
    assert.equal(await seen('[data-beside]'), true, `${name}: what stands beside it is still there`);
  }
});

test('Study still marks that line the way the room looks for it', () => {
  const study = readFileSync(join(CORRIDOR, 'vendor/shared-study-engine/client/app/app.mjs'), 'utf8');
  const lines = study.split('\n').filter((line) => line.includes('to see its reading and meaning.'));
  assert.ok(lines.length > 0, 'the line is still in Study');
  for (const line of lines) assert.match(line, /'data-back-lookup-hint':''/);
});
