/* global document, getComputedStyle, localStorage, window */
// Word-sheet top bar clearance on narrow phones (320 px and 390 px, EN and JA):
// once a word is saved ("Saved in Review ✓" / "復習に保存済み ✓"), #sheet-take
// must stay clear of the centred torii gate (#sheet-gate), every control in
// #sheet > .sheet-bar must stay non-overlapping and inside the viewport, and
// both #sheet-gate and #sheet-take must be hit-testable and pressable.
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
const { chromium, webkit } = createRequire(join(CORRIDOR, '../../package.json'))('playwright-core');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

const ARTICLE = 'wikinews:1403';
const WORD = '開催';
const CASES = [
  { name: '320-en', width: 320, height: 640, lang: 'bi' },
  { name: '320-ja', width: 320, height: 640, lang: 'ja' },
  { name: '390-en', width: 390, height: 844, lang: 'bi' },
  { name: '390-ja', width: 390, height: 844, lang: 'ja' },
  { name: '560-en', width: 560, height: 844, lang: 'bi' },
  { name: '660-en', width: 660, height: 844, lang: 'bi' },
];
const ENGINE_CASES = [
  { engine: 'chromium', cases: CASES },
  { engine: 'webkit', cases: CASES.slice(0, 4) },
];

let server;
let base;
const browsers = new Map();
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
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}/`;
  browsers.set('chromium', await chromium.launch({ headless: true, args: ['--mute-audio'] }));
  browsers.set('webkit', await webkit.launch({ headless: true }));
});

after(async () => {
  for (const context of contexts) await context.close().catch(() => {});
  for (const b of browsers.values()) await b.close().catch(() => {});
  await new Promise((done) => server?.close(done) ?? done());
});

async function openWordSheet(engine, { width, height, lang }) {
  const browser = browsers.get(engine);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: lang === 'ja' ? 'ja-JP' : 'en-US',
    timezoneId: 'Asia/Tokyo',
  });
  contexts.push(context);
  await silenceBrowserAudio(context);
  await context.addInitScript(() => {
    if (globalThis.speechSynthesis) Object.getPrototypeOf(globalThis.speechSynthesis).speak = function () {};
    try {
      localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
    } catch { /* ignore */ }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err.message || err)));
  const qs = `?read=${ARTICLE}&word=${encodeURIComponent(WORD)}${lang === 'ja' ? '&ui=ja' : ''}`;
  await page.goto(base + qs, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => 'ear' in document.documentElement.dataset, null, { timeout: 30000 });
  await page.locator('#sheet[data-node^="word:"]').waitFor();
  await page.locator('#sheet-take:enabled').waitFor();
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(300);
  return { page, errors };
}

function measureSheetBar() {
  const bar = document.querySelector('#sheet > .sheet-bar');
  if (!bar) return null;
  const shown = (node) => {
    if (!node.getClientRects().length) return false;
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && box.width > 1 && box.height > 1;
  };
  const rect = (node) => {
    const r = node.getBoundingClientRect();
    return {
      l: Number(r.left.toFixed(1)),
      r: Number(r.right.toFixed(1)),
      t: Number(r.top.toFixed(1)),
      b: Number(r.bottom.toFixed(1)),
      w: Number(r.width.toFixed(1)),
      h: Number(r.height.toFixed(1)),
    };
  };
  const hitAt = (node) => {
    const r = node.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      cx: Number(cx.toFixed(1)),
      cy: Number(cy.toFixed(1)),
      hitId: hit?.id || hit?.closest?.('[id]')?.id || hit?.className || null,
      ownsHit: Boolean(hit && (hit === node || node.contains(hit))),
    };
  };
  const items = [...bar.children].filter(shown).map((node) => ({
    id: node.id || node.className,
    text: (node.textContent || '').trim(),
    ...rect(node),
  }));
  const gate = bar.querySelector('#sheet-gate');
  const take = bar.querySelector('#sheet-take');
  return {
    viewportWidth: window.innerWidth,
    bar: rect(bar),
    items,
    gate: gate ? { ...rect(gate), hit: hitAt(gate) } : null,
    take: take ? {
      ...rect(take),
      pressed: take.getAttribute('aria-pressed'),
      text: (take.textContent || '').trim(),
      hit: hitAt(take),
    } : null,
  };
}

for (const { engine, cases } of ENGINE_CASES) {
  for (const c of cases) {
    const label = `${engine}/${c.name}`;
    test(`saved word-sheet top bar keeps torii and Saved clear and pressable at ${label}`, async () => {
      const { page, errors } = await openWordSheet(engine, c);

      // Press Save → Review so #sheet-take transitions into its placed state ("Saved in Review ✓" / "復習に保存済み ✓")
      await page.locator('#sheet-take').tap();
      await page.locator('#mini-review').waitFor({ timeout: 5000 });
      await page.locator('#mini-review').tap();
      await page.locator('#sheet-take[aria-pressed="true"]').waitFor({ timeout: 10000 });
      if (await page.locator('#vocabulary-list-popover').isVisible()) {
        await page.keyboard.press('Escape');
        await page.locator('#vocabulary-list-popover').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
      }
      await page.waitForTimeout(250);

      const m = await page.evaluate(measureSheetBar);
      assert.ok(m?.gate && m?.take, `${label}: sheet bar has gate and take`);
      assert.equal(m.take.pressed, 'true', `${label}: word is saved (${m.take.text})`);
      assert.match(m.take.text, c.lang === 'ja' ? /復習.*保存済み/u : /Saved in Review/u, `${label}: placed label shown`);

      // 1. Every visible control stays inside the viewport
      for (const item of m.items) {
        assert.ok(
          item.l >= -0.5 && item.r <= m.viewportWidth + 0.5,
          `${label}: ${item.id} [${item.l}, ${item.r}] fits inside 0..${m.viewportWidth}`,
        );
      }

      // 2. Pairwise non-overlap across every visible bar control (allow 0.5px subpixel rounding)
      const sorted = [...m.items].sort((a, b) => a.l - b.l);
      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        assert.ok(
          a.r <= b.l + 0.5,
          `${label}: ${a.id} [${a.l}, ${a.r}] must not overlap ${b.id} [${b.l}, ${b.r}] (items=${JSON.stringify(sorted.map((x) => [x.id, x.l, x.r]))})`,
        );
      }

      // 3. Explicit gate vs take clearance + center hit-testing
      assert.ok(
        m.gate.r <= m.take.l + 0.5,
        `${label}: #sheet-gate [${m.gate.l}, ${m.gate.r}] must clear #sheet-take [${m.take.l}, ${m.take.r}]`,
      );
      assert.equal(
        m.gate.hit.ownsHit,
        true,
        `${label}: #sheet-gate center (${m.gate.hit.cx},${m.gate.hit.cy}) hit ${m.gate.hit.hitId} instead of #sheet-gate`,
      );
      assert.equal(
        m.take.hit.ownsHit,
        true,
        `${label}: #sheet-take center (${m.take.hit.cx},${m.take.hit.cy}) hit ${m.take.hit.hitId} instead of #sheet-take`,
      );

      // 4. Both controls are actually pressable by real user tap
      await page.locator('#sheet-gate').tap();
      await page.locator('#gate-menu .gate-panel').waitFor({ timeout: 5000 });
      assert.equal(await page.locator('#sheet-gate').getAttribute('aria-expanded'), 'true', `${label}: torii opens menu`);
      await page.keyboard.press('Escape');
      await page.locator('#gate-menu').waitFor({ state: 'detached', timeout: 5000 });

      await page.locator('#sheet-take').tap();
      await page.locator('#vocabulary-list-popover').waitFor({ timeout: 5000 });
      assert.equal(await page.locator('#sheet-take').getAttribute('aria-expanded'), 'true', `${label}: Saved opens drawer`);
      await page.keyboard.press('Escape');
      await page.locator('#vocabulary-list-popover').waitFor({ state: 'detached', timeout: 5000 });

      assert.deepEqual(errors, [], `${label}: no page errors`);
    });
  }
}
