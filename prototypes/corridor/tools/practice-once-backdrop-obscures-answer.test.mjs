/* global document, getComputedStyle, window */
// Practice once pre-reveal visual & accessibility occlusion proof across Chromium and WebKit:
// Opening the short-cue 運営 Practice once dialog (fresh guest, unsaved, via 試 -> 1回だけ練習/Practice once Go)
// must completely obscure the underlying word sheet's reading (うんえい) above and gloss
// (management; administration; operation) below — both visually (100% opaque backdrop across all 11 looks,
// verified on actual rendered PNG pixels) and accessibly (background siblings inert + aria-hidden="true") —
// while restoring background accessibility, focus, scroll, return path, unsaved state, and zero-grade behavior
// on every exit path.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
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

const ALL_THEMES = ['', 'hokusai', 'sumi', 'shu', 'akafuji', 'iwa', 'rokusho', 'yoru', 'nami', 'keyblock', 'hakuu', 'kaku'];
const CASES = [
  { engine: 'chromium', lang: 'ja' },
  { engine: 'chromium', lang: 'bi' },
  { engine: 'webkit', lang: 'ja' },
  { engine: 'webkit', lang: 'bi' },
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

/** Minimal standard PNG (8-bit RGB/RGBA, non-interlaced) decoder for pixel-level opacity verification. */
function decodePng(buf) {
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'valid PNG signature');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    offset += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  assert.equal(bitDepth, 8, `expected 8-bit PNG (got ${bitDepth})`);
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  assert(bpp === 3 || bpp === 4, `expected RGB/RGBA PNG (colorType=${colorType})`);
  const raw = inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const pixels = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const outStart = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const xVal = raw[rowStart + x];
      const a = x >= bpp ? pixels[outStart + x - bpp] : 0;
      const b = y > 0 ? pixels[outStart - stride + x] : 0;
      const c = y > 0 && x >= bpp ? pixels[outStart - stride + x - bpp] : 0;
      let val = xVal;
      if (filter === 1) val = (xVal + a) & 0xff;
      else if (filter === 2) val = (xVal + b) & 0xff;
      else if (filter === 3) val = (xVal + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (xVal + paeth(a, b, c)) & 0xff;
      pixels[outStart + x] = val;
    }
  }
  return { width, height, bpp, pixels };
}

function parseCssColor(str) {
  const m = String(str || '').match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
  assert(m, `unexpected computed CSS color: ${str}`);
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

function measureRectUniformity(png, rect, dpr) {
  const x0 = Math.max(0, Math.floor(rect.x * dpr));
  const y0 = Math.max(0, Math.floor(rect.y * dpr));
  const x1 = Math.min(png.width - 1, Math.ceil((rect.x + rect.w) * dpr));
  const y1 = Math.min(png.height - 1, Math.ceil((rect.y + rect.h) * dpr));
  assert(x1 > x0 && y1 > y0, `empty pixel region: ${JSON.stringify(rect)}`);
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
  let count = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const idx = (y * png.width + x) * png.bpp;
      const r = png.pixels[idx];
      const g = png.pixels[idx + 1];
      const b = png.pixels[idx + 2];
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
      if (b < minB) minB = b;
      if (b > maxB) maxB = b;
      count += 1;
    }
  }
  return {
    count,
    deltaR: maxR - minR,
    deltaG: maxG - minG,
    deltaB: maxB - minB,
    maxDelta: Math.max(maxR - minR, maxG - minG, maxB - minB),
    sampleRgb: [minR, minG, minB],
  };
}

async function openShortCueUnneiUnsaved(engine, lang) {
  const browser = browsers.get(engine);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    locale: lang === 'ja' ? 'ja-JP' : 'en-US',
    timezoneId: 'Asia/Tokyo',
  });
  contexts.push(context);
  await silenceBrowserAudio(context);
  await context.addInitScript(() => {
    if (globalThis.speechSynthesis) Object.getPrototypeOf(globalThis.speechSynthesis).speak = function () {};
  });
  const page = await context.newPage();
  const pageErrors = [];
  const ariaWarnings = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (/aria-hidden/i.test(msg.text())) ariaWarnings.push(msg.text());
  });

  // Follow Astra's exact route: Fresh guest Today -> real UI language switch (for JA) -> 試 -> 1回だけ練習/Practice once Go -> 運営 (unsaved)
  // Today loads this file on its own, after its first paint. Leaving while it is still on the way makes WebKit report a
  // page error, so the walk waits for the whole file first; every page error after that, or before it, still counts.
  const relevance = page.waitForResponse((r) => new URL(r.url()).pathname === '/data/help-relevance-catalog.json');
  await page.goto(`${base}?room=tray`, { waitUntil: 'domcontentloaded' });
  await page.locator('#bunki-prototype-root .pl-open').waitFor();
  if (lang === 'ja') {
    const langBtn = page.locator('button[aria-label="EN — switch to 日本語"]').filter({ visible: true }).first();
    await langBtn.waitFor();
    await langBtn.tap();
    await page.waitForFunction(() => !document.body.classList.contains('ui-bi'));
  }
  await page.waitForTimeout(200);
  await page.locator('#bunki-prototype-root .pl-open').tap();
  await page.locator('#prototype-sheet[open]').waitFor();

  const loaded = await relevance;
  assert.equal(loaded.status(), 200, `${engine}/${lang}: Today's own file arrives`);
  assert.equal(await loaded.finished(), null, `${engine}/${lang}: Today's own file arrives whole`);
  await page.waitForLoadState('networkidle');

  const itemTitle = lang === 'ja' ? '1回だけ練習' : 'Practice once';
  const row = page.locator('#prototype-sheet .pl-item', { hasText: itemTitle }).first();
  await row.waitFor();
  await row.locator('a, button').last().tap();

  await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  return { context, page, pageErrors, ariaWarnings };
}

for (const { engine, lang } of CASES) {
  test(`${engine} (${lang}): short-cue Practice once completely hides underlying 運営 reading & gloss visually and accessibly`, async () => {
    const { context, page, pageErrors, ariaWarnings } = await openShortCueUnneiUnsaved(engine, lang);
    try {
      // Confirm unsaved 運営 sheet shows reading うんえい and gloss management before Practice once
      const sheetBefore = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const boxOf = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        };
        const readingEl = sheet?.querySelector('.reading, .word-reading, .hero-reading') ||
          [...(sheet?.querySelectorAll('*') || [])].find((el) => el.childElementCount === 0 && /うんえい/.test(el.textContent || ''));
        const glossEl = [...(sheet?.querySelectorAll('*') || [])].find((el) => el.childElementCount === 0 && /management/i.test(el.textContent || ''));
        const row = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
        return {
          readingText: readingEl?.textContent?.trim() || '',
          readingBox: boxOf(readingEl),
          glossText: glossEl?.textContent?.trim() || '',
          glossBox: boxOf(glossEl),
          sheetScrollTop: sheet?.scrollTop ?? 0,
          sheetAriaHidden: Boolean(sheet?.closest('[aria-hidden="true"]')),
          sheetInert: Boolean(sheet?.closest('[inert]')),
          takenCount: row.taken.length,
          revlogLen: row.revlog.length,
          srsKeys: Object.keys(row.srs).length,
          lang: document.body.classList.contains('ui-bi') ? 'bi' : 'ja',
        };
      });
      assert.match(sheetBefore.readingText, /うんえい/, `${engine}/${lang}: underlying sheet should show reading うんえい`);
      assert.match(sheetBefore.glossText, /management/i, `${engine}/${lang}: underlying sheet should show English gloss`);
      assert(sheetBefore.readingBox && sheetBefore.readingBox.w > 20 && sheetBefore.readingBox.h > 10);
      assert(sheetBefore.glossBox && sheetBefore.glossBox.w > 20 && sheetBefore.glossBox.h > 10);
      assert.equal(sheetBefore.sheetAriaHidden, false, `${engine}/${lang}: #sheet must not be aria-hidden before Practice once`);
      assert.equal(sheetBefore.sheetInert, false, `${engine}/${lang}: #sheet must not be inert before Practice once`);
      assert.equal(sheetBefore.takenCount, 0, `${engine}/${lang}: 運営 should remain unsaved on this route`);
      assert.equal(sheetBefore.lang, lang, `${engine}/${lang}: sheet must stay in requested UI language after Go navigation`);

      // Open Practice once (short cue)
      await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().tap();
      await page.locator('[data-practice-once-modal="true"]').waitFor();
      await page.waitForTimeout(200);

      // 1. Verify short cue (NOT the long article index 245 cue) and modal opacity + accessibility hiding
      const preReveal = await page.evaluate(() => {
        const modal = document.querySelector('[data-practice-once-modal="true"]');
        const card = modal?.querySelector('.ws-practice-once-card');
        const sheet = document.getElementById('sheet');
        const cs = modal ? getComputedStyle(modal) : null;
        const cardRect = card?.getBoundingClientRect();
        const modalRect = modal?.getBoundingClientRect();
        // Collect accessible text from elements NOT inside any aria-hidden="true", inert, or [hidden] subtree
        const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
        const exposedOutsideModal = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.nodeValue.trim();
          if (!text) continue;
          const el = n.parentElement;
          if (!el || modal.contains(el)) continue;
          if (el.closest('[aria-hidden="true"], [inert], [hidden]')) continue;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden') continue;
          exposedOutsideModal.push(text);
        }
        return {
          sentence: modal?.querySelector('.ws-practice-once-sentence')?.textContent?.trim() || '',
          closeLabel: modal?.querySelector('[data-practice-once-close="true"]')?.textContent?.trim() || '',
          revealLabel: modal?.querySelector('[data-practice-once-reveal="true"]')?.textContent?.trim() || '',
          revealed: modal?.dataset.practiceOnceRevealed || null,
          bgColor: cs?.backgroundColor || '',
          opacity: cs?.opacity || '',
          modalBox: modalRect ? { x: modalRect.x, y: modalRect.y, w: modalRect.width, h: modalRect.height } : null,
          cardBox: cardRect ? { x: cardRect.x, y: cardRect.y, w: cardRect.width, h: cardRect.height } : null,
          sheetAriaHidden: Boolean(sheet?.closest('[aria-hidden="true"]')),
          sheetInert: Boolean(sheet?.closest('[inert]')),
          activeInsideModal: Boolean(modal?.contains(document.activeElement)),
          exposedOutsideModal: exposedOutsideModal.join(' '),
        };
      });
      assert.equal(preReveal.revealed, 'false', `${engine}/${lang}: modal starts unrevealed`);
      assert.equal(preReveal.closeLabel, lang === 'ja' ? '閉じる' : 'Done', `${engine}/${lang}: modal close label matches UI language`);
      assert.equal(preReveal.revealLabel, lang === 'ja' ? '答えを見る' : 'Show answer', `${engine}/${lang}: modal reveal label matches UI language`);
      assert(preReveal.sentence.length > 0 && preReveal.sentence.length < 40, `${engine}/${lang}: expected short cue, got (${preReveal.sentence.length}): ${preReveal.sentence}`);
      assert.equal(preReveal.activeInsideModal, true, `${engine}/${lang}: focus must move into modal`);

      // Backdrop MUST be 100% opaque (alpha === 1)
      const bg = parseCssColor(preReveal.bgColor);
      assert.equal(bg.a, 1, `${engine}/${lang}: .ws-practice-once-overlay backdrop must be 100% opaque, got ${preReveal.bgColor}`);
      assert.equal(Number(preReveal.opacity), 1);

      // Underlying sheet MUST be both aria-hidden="true" and inert, with zero leaked accessible text outside modal
      assert.equal(preReveal.sheetAriaHidden, true, `${engine}/${lang}: #sheet must be aria-hidden="true" while Practice once is open`);
      assert.equal(preReveal.sheetInert, true, `${engine}/${lang}: #sheet must be inert while Practice once is open`);
      assert(!/うんえい|management|administration|operation/i.test(preReveal.exposedOutsideModal), `${engine}/${lang}: accessible answer leaked outside modal: ${preReveal.exposedOutsideModal}`);

      // 2. Actual rendered PNG pixel verification above & below the dialog card (where うんえい & management sit!)
      const pngBuf = await page.screenshot({ type: 'png' });
      if (process.env.PRACTICE_OPAQUE_OUT) {
        mkdirSync(process.env.PRACTICE_OPAQUE_OUT, { recursive: true });
        writeFileSync(join(process.env.PRACTICE_OPAQUE_OUT, `${engine}-${lang}-front.png`), pngBuf);
      }
      const png = decodePng(pngBuf);
      // Confirm readingBox lies above cardBox and glossBox lies below cardBox (the exact short-cue geometry!)
      const aboveBand = {
        x: Math.max(8, sheetBefore.readingBox.x),
        y: Math.max(8, sheetBefore.readingBox.y),
        w: Math.min(374, sheetBefore.readingBox.w),
        h: Math.max(12, Math.min(sheetBefore.readingBox.h, preReveal.cardBox.y - sheetBefore.readingBox.y - 32)),
      };
      // Start past the card's downward drop-shadow tail (offsetY 18 + blur 44 = 62px) while staying inside the gloss area
      const belowY = Math.max(sheetBefore.glossBox.y, preReveal.cardBox.y + preReveal.cardBox.h + 72);
      const belowBand = {
        x: Math.max(8, sheetBefore.glossBox.x),
        y: belowY,
        w: Math.min(374, sheetBefore.glossBox.w),
        h: Math.max(12, Math.min(sheetBefore.glossBox.y + sheetBefore.glossBox.h - belowY, 836 - belowY)),
      };
      const aboveStats = measureRectUniformity(png, aboveBand, 1);
      const belowStats = measureRectUniformity(png, belowBand, 1);
      assert.equal(
        aboveStats.maxDelta,
        0,
        `${engine}/${lang}: reading region ABOVE card leaked through backdrop (maxDelta=${aboveStats.maxDelta}, sample=${JSON.stringify(aboveStats.sampleRgb)})`,
      );
      assert.equal(
        belowStats.maxDelta,
        0,
        `${engine}/${lang}: gloss region BELOW card leaked through backdrop (maxDelta=${belowStats.maxDelta}, sample=${JSON.stringify(belowStats.sampleRgb)})`,
      );
      assert.deepEqual(aboveStats.sampleRgb, [bg.r, bg.g, bg.b], `${engine}/${lang}: above backdrop pixels must equal opaque backdrop color`);
      assert.deepEqual(belowStats.sampleRgb, [bg.r, bg.g, bg.b], `${engine}/${lang}: below backdrop pixels must equal opaque backdrop color`);

      // 3. Verify 100% opaque computed backdrop across ALL 11 looks
      const themeAlphas = await page.evaluate((themes) => {
        const html = document.documentElement;
        const prev = html.getAttribute('data-theme');
        const modal = document.querySelector('[data-practice-once-modal="true"]');
        const out = [];
        for (const theme of themes) {
          if (theme) html.setAttribute('data-theme', theme);
          else html.removeAttribute('data-theme');
          out.push({ theme: theme || 'default', bg: getComputedStyle(modal).backgroundColor });
        }
        if (prev === null) html.removeAttribute('data-theme');
        else html.setAttribute('data-theme', prev);
        return out;
      }, ALL_THEMES);
      for (const row of themeAlphas) {
        const c = parseCssColor(row.bg);
        assert.equal(c.a, 1, `${engine}/${lang} theme=${row.theme}: backdrop must be 100% opaque, got ${row.bg}`);
      }

      // 4. Reveal works cleanly inside modal (still opaque, no background leak), then Done restores everything
      await page.locator('[data-practice-once-reveal="true"]').tap();
      await page.waitForFunction(() => document.querySelector('[data-practice-once-modal="true"]')?.dataset.practiceOnceRevealed === 'true');
      const revealedText = await page.locator('[data-practice-once-answer="true"]').innerText();
      assert.match(revealedText, /うんえい/, `${engine}/${lang}: revealed modal shows reading うんえい`);

      await page.locator('[data-practice-once-close="true"]').tap();
      await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
      await page.waitForTimeout(180);

      const afterClose = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        const row = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
        return {
          sheetPresent: Boolean(sheet),
          sheetAriaHidden: Boolean(sheet?.closest('[aria-hidden="true"]')),
          sheetInert: Boolean(sheet?.closest('[inert]')),
          activePracticeOnce: document.activeElement?.dataset?.practiceOnce === 'true',
          sheetScrollTop: sheet?.scrollTop ?? -1,
          takenCount: row.taken.length,
          revlogLen: row.revlog.length,
          srsKeys: Object.keys(row.srs).length,
          lang: document.body.classList.contains('ui-bi') ? 'bi' : 'ja',
        };
      });
      assert.equal(afterClose.sheetPresent, true);
      assert.equal(afterClose.sheetAriaHidden, false, `${engine}/${lang}: #sheet aria-hidden must be restored on Done`);
      assert.equal(afterClose.sheetInert, false, `${engine}/${lang}: #sheet inert must be restored on Done`);
      assert.equal(afterClose.activePracticeOnce, true, `${engine}/${lang}: focus must return to Practice once invoker`);
      assert.equal(afterClose.sheetScrollTop, sheetBefore.sheetScrollTop);
      assert.equal(afterClose.takenCount, 0, `${engine}/${lang}: unsaved state preserved`);
      assert.equal(afterClose.revlogLen, 0, `${engine}/${lang}: zero reviews written`);
      assert.equal(afterClose.srsKeys, 0, `${engine}/${lang}: zero FSRS records written`);
      assert.equal(afterClose.lang, sheetBefore.lang, `${engine}/${lang}: UI language preserved`);

      // 5. Verify Escape and external DOM removal also restore aria-hidden + inert cleanly, and Back works
      for (const exit of ['escape', 'remove']) {
        await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().tap();
        await page.locator('[data-practice-once-modal="true"]').waitFor();
        if (exit === 'escape') await page.keyboard.press('Escape');
        else await page.evaluate(() => document.querySelector('[data-practice-once-modal="true"]')?.remove());
        await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
        const restored = await page.evaluate(() => ({
          ariaHidden: Boolean(document.getElementById('sheet')?.closest('[aria-hidden="true"]')),
          inert: Boolean(document.getElementById('sheet')?.closest('[inert]')),
        }));
        assert.deepEqual(restored, { ariaHidden: false, inert: false }, `${engine}/${lang} exit=${exit}: #sheet restored`);
      }

      await page.locator('#sheet-back').tap();
      await page.waitForFunction(() => !document.getElementById('sheet'));
      assert.deepEqual(pageErrors, [], `${engine}/${lang} pageErrors: ${pageErrors.join('; ')}`);
      assert.deepEqual(ariaWarnings, [], `${engine}/${lang} ariaWarnings: ${ariaWarnings.join('; ')}`);
    } finally {
      await context.close();
    }
  });
}
