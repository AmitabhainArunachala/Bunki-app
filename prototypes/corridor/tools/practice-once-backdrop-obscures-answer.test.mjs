/* global document, getComputedStyle, window */
// Practice once pre-reveal visual & accessibility occlusion proof across Chromium and WebKit:
// 1. Short-cue 運営 word sheet (fresh guest, unsaved, via 試 -> 1回だけ練習/Practice once Go) at BOTH
//    390x844 phone and 1728x1050 desktop in BOTH JA and EN: completely obscures the underlying word
//    sheet's reading (うんえい) above and gloss (management; administration; operation) below —
//    visually (100% opaque backdrop across all 11 looks, verified on actual decoded PNG pixels via
//    scripts/taste-lint.mjs decodePng) and accessibly (background siblings inert + aria-hidden="true").
// 2. Reader overlay (corridor.js:35881, articlePractice) & Words-list Reading Encounters card
//    (corridor.js:41260, printing reading beside the tapped word) in Chromium and WebKit at both
//    390x844 and 1728x1050: completely obscures underlying text and restores cleanly.
// 3. Preserves return path, focus, scroll, unsaved state, language, and zero-grade behavior on every exit.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { buildCorridorModules } from '../../../scripts/build-reading-module.mjs';
import { decodePng } from '../../../scripts/taste-lint.mjs';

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

function parseCssColor(str) {
  const m = String(str || '').match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
  assert(m, `unexpected computed CSS color: ${str}`);
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

function measureRectUniformity(png, rect) {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(png.width - 1, Math.ceil(rect.x + rect.w));
  const y1 = Math.min(png.height - 1, Math.ceil(rect.y + rect.h));
  assert(x1 > x0 && y1 > y0, `empty pixel region: ${JSON.stringify(rect)}`);
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
  let count = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const idx = (y * png.width + x) * 4;
      const r = png.rgba[idx];
      const g = png.rgba[idx + 1];
      const b = png.rgba[idx + 2];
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
  test(`${engine} (${lang}): short-cue Practice once completely hides underlying 運営 reading & gloss at 390 and 1728`, async () => {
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

      // 1. Verify short cue, UI language, opaque backdrop, and accessibility hiding
      const preReveal = await page.evaluate(() => {
        const modal = document.querySelector('[data-practice-once-modal="true"]');
        const card = modal?.querySelector('.ws-practice-once-card');
        const sheet = document.getElementById('sheet');
        const cs = modal ? getComputedStyle(modal) : null;
        const cardRect = card?.getBoundingClientRect();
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

      const bg = parseCssColor(preReveal.bgColor);
      assert.equal(bg.a, 1, `${engine}/${lang}: .ws-practice-once-overlay backdrop must be 100% opaque, got ${preReveal.bgColor}`);
      assert.equal(Number(preReveal.opacity), 1);
      assert.equal(preReveal.sheetAriaHidden, true, `${engine}/${lang}: #sheet must be aria-hidden="true" while Practice once is open`);
      assert.equal(preReveal.sheetInert, true, `${engine}/${lang}: #sheet must be inert while Practice once is open`);
      assert(!/うんえい|management|administration|operation/i.test(preReveal.exposedOutsideModal), `${engine}/${lang}: accessible answer leaked outside modal: ${preReveal.exposedOutsideModal}`);

      // 2. Actual rendered PNG pixel proof at BOTH 390x844 phone and 1728x1050 desktop
      for (const vp of [{ name: '390', width: 390, height: 844 }, { name: '1728', width: 1728, height: 1050 }]) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(180);
        const vpBoxes = await page.evaluate(() => {
          const modal = document.querySelector('[data-practice-once-modal="true"]');
          const card = modal?.querySelector('.ws-practice-once-card');
          const sheet = document.getElementById('sheet');
          const boxOf = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, w: r.width, h: r.height };
          };
          const readingEl = sheet?.querySelector('.reading, .word-reading, .hero-reading') ||
            [...(sheet?.querySelectorAll('*') || [])].find((el) => el.childElementCount === 0 && /うんえい/.test(el.textContent || ''));
          const glossEl = [...(sheet?.querySelectorAll('*') || [])].find((el) => el.childElementCount === 0 && /management/i.test(el.textContent || ''));
          return { cardBox: boxOf(card), readingBox: boxOf(readingEl), glossBox: boxOf(glossEl) };
        });
        const pngBuf = await page.screenshot({ type: 'png' });
        if (process.env.PRACTICE_OPAQUE_OUT) {
          mkdirSync(process.env.PRACTICE_OPAQUE_OUT, { recursive: true });
          writeFileSync(join(process.env.PRACTICE_OPAQUE_OUT, `${engine}-${lang}-${vp.name}-front.png`), pngBuf);
        }
        const png = decodePng(pngBuf);
        const aboveH = Math.min(vpBoxes.readingBox.h, vpBoxes.cardBox.y - vpBoxes.readingBox.y - 32);
        const aboveBand = {
          x: Math.max(8, vpBoxes.readingBox.x),
          y: Math.max(8, vpBoxes.readingBox.y),
          w: Math.min(vp.width - 16, vpBoxes.readingBox.w),
          h: Math.max(12, aboveH),
        };
        const belowY = Math.max(vpBoxes.glossBox.y, vpBoxes.cardBox.y + vpBoxes.cardBox.h + 72);
        const belowBand = {
          x: Math.max(8, vpBoxes.glossBox.x),
          y: belowY,
          w: Math.min(vp.width - 16, vpBoxes.glossBox.w),
          h: Math.max(12, Math.min(vpBoxes.glossBox.y + vpBoxes.glossBox.h - belowY, vp.height - 8 - belowY)),
        };
        const aboveStats = measureRectUniformity(png, aboveBand);
        const belowStats = measureRectUniformity(png, belowBand);
        assert.equal(aboveStats.maxDelta, 0, `${engine}/${lang} ${vp.name}: reading region ABOVE card leaked (maxDelta=${aboveStats.maxDelta})`);
        assert.equal(belowStats.maxDelta, 0, `${engine}/${lang} ${vp.name}: gloss region BELOW card leaked (maxDelta=${belowStats.maxDelta})`);
        assert.deepEqual(aboveStats.sampleRgb, [bg.r, bg.g, bg.b], `${engine}/${lang} ${vp.name}: above pixels match opaque backdrop`);
        assert.deepEqual(belowStats.sampleRgb, [bg.r, bg.g, bg.b], `${engine}/${lang} ${vp.name}: below pixels match opaque backdrop`);
      }

      // Return to 390x844 for theme sweep + reveal + exit checks
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(120);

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

      // 4. Reveal works cleanly inside modal, then Done restores everything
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

for (const engine of ['chromium', 'webkit']) {
  test(`${engine} (ja): Reader (corridor.js:35881) & Words-list encounter card (corridor.js:41260) hide underlying reading at 390 and 1728`, async () => {
    const { context, page, pageErrors, ariaWarnings } = await openShortCueUnneiUnsaved(engine, 'ja');
    try {
      // Return to the article reader and tap a real kanji word token until its slip (#mini) opens,
      // which records a genuine Reading Encounter capture via noteEncounter -> bridge.addCapture.
      await page.locator('#sheet-back').tap();
      await page.waitForFunction(() => !document.getElementById('sheet'));
      await page.locator('#reader .tok[data-index]').first().waitFor();

      const tapped = await page.evaluate(() => {
        const tok = [...document.querySelectorAll('#reader .tok[data-index]')].find(
          (el) => /[\u4e00-\u9fff]/.test(el.textContent || '') && el.getBoundingClientRect().width > 0,
        );
        return tok ? { index: tok.dataset.index, text: (tok.textContent || '').trim() } : null;
      });
      assert(tapped, `${engine}: expected a visible kanji token in #reader`);
      const tokLoc = page.locator(`#reader .tok[data-index="${tapped.index}"]`).first();
      await tokLoc.scrollIntoViewIfNeeded();
      for (let step = 0; step < 4; step += 1) {
        if (await page.locator('#mini').count()) break;
        await tokLoc.tap();
        await page.waitForTimeout(220);
      }
      await page.locator('#mini').waitFor();
      await page.waitForFunction(() => (window.__BUNKI_STUDY_BRIDGE__?.getBridge?.()?.readCaptures?.() || []).length > 0);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('mini'));

      // A. Reader overlay entry point (corridor.js:35881, articlePractice.launch -> launchUngradedPracticeOnce(document.body, ...))
      await page.evaluate(() => {
        window.__BUNKI_STUDY_BRIDGE__.launchUngradedPracticeOnce(document.body, {
          surface: '運営',
          lemma: '運営',
          reading: 'うんえい',
          contextSentence: '運営について話す。',
        });
      });
      await page.locator('[data-practice-once-modal="true"]').waitFor();
      await page.waitForTimeout(180);

      for (const vp of [{ width: 390, height: 844 }, { width: 1728, height: 1050 }]) {
        await page.setViewportSize(vp);
        await page.waitForTimeout(160);
        const state = await page.evaluate(() => {
          const modal = document.querySelector('[data-practice-once-modal="true"]');
          const card = modal?.querySelector('.ws-practice-once-card');
          const app = document.getElementById('app');
          const cr = card?.getBoundingClientRect();
          return {
            bgColor: modal ? getComputedStyle(modal).backgroundColor : '',
            appInert: Boolean(app?.closest('[inert]')),
            appAriaHidden: Boolean(app?.closest('[aria-hidden="true"]')),
            cardBox: cr ? { x: cr.x, y: cr.y, w: cr.width, h: cr.height } : null,
          };
        });
        const bg = parseCssColor(state.bgColor);
        assert.equal(bg.a, 1, `${engine} reader ${vp.width}: backdrop must be opaque`);
        assert.equal(state.appInert, true, `${engine} reader ${vp.width}: #app must be inert`);
        assert.equal(state.appAriaHidden, true, `${engine} reader ${vp.width}: #app must be aria-hidden`);
        const png = decodePng(await page.screenshot({ type: 'png' }));
        const above = measureRectUniformity(png, { x: 8, y: 8, w: vp.width - 16, h: Math.max(20, state.cardBox.y - 40) });
        const belowY = state.cardBox.y + state.cardBox.h + 72;
        const below = measureRectUniformity(png, { x: 8, y: belowY, w: vp.width - 16, h: Math.max(20, vp.height - 8 - belowY) });
        assert.equal(above.maxDelta, 0, `${engine} reader ${vp.width}: area ABOVE card leaked (maxDelta=${above.maxDelta})`);
        assert.equal(below.maxDelta, 0, `${engine} reader ${vp.width}: area BELOW card leaked (maxDelta=${below.maxDelta})`);
        assert.deepEqual(above.sampleRgb, [bg.r, bg.g, bg.b]);
        assert.deepEqual(below.sampleRgb, [bg.r, bg.g, bg.b]);
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('[data-practice-once-close="true"]').tap();
      await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
      const afterReaderClose = await page.evaluate(() => ({
        appInert: Boolean(document.getElementById('app')?.closest('[inert]')),
        appAriaHidden: Boolean(document.getElementById('app')?.closest('[aria-hidden="true"]')),
      }));
      assert.deepEqual(afterReaderClose, { appInert: false, appAriaHidden: false });

      // B. Words-list Reading Encounters entry point (corridor.js:41260): open Words via real #tab-words
      await page.locator('#tab-words').tap();
      await page.locator('[data-words-inbox="true"]').waitFor();
      const practiceBtn = page.locator('[data-encounter-row] [data-inbox-action="practice-once"]').first();
      await practiceBtn.waitFor();

      const beforeRow = await page.evaluate(() => {
        const row = document.querySelector('[data-encounter-row]');
        row?.scrollIntoView({ block: 'start', behavior: 'instant' });
        const wd = row?.querySelector('.ws-inbox-word');
        const rd = row?.querySelector('.ws-inbox-reading');
        const r = rd?.getBoundingClientRect();
        return {
          wordText: wd?.textContent?.trim() || '',
          readingText: rd?.textContent?.trim() || '',
          readingBox: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        };
      });
      assert(beforeRow.wordText.length > 0, `${engine} Words encounter row renders tapped word`);
      assert(beforeRow.readingText.length > 0, `${engine} Words encounter row prints reading beside word (${beforeRow.wordText})`);

      await practiceBtn.tap();
      await page.locator('[data-practice-once-modal="true"]').waitFor();
      await page.waitForTimeout(180);

      for (const vp of [{ width: 390, height: 844 }, { width: 1728, height: 1050 }]) {
        await page.setViewportSize(vp);
        await page.waitForTimeout(160);
        const state = await page.evaluate(() => {
          const modal = document.querySelector('[data-practice-once-modal="true"]');
          const card = modal?.querySelector('.ws-practice-once-card');
          const app = document.getElementById('app');
          const cr = card?.getBoundingClientRect();
          return {
            bgColor: modal ? getComputedStyle(modal).backgroundColor : '',
            appInert: Boolean(app?.closest('[inert]')),
            appAriaHidden: Boolean(app?.closest('[aria-hidden="true"]')),
            cardBox: cr ? { x: cr.x, y: cr.y, w: cr.width, h: cr.height } : null,
          };
        });
        const bg = parseCssColor(state.bgColor);
        assert.equal(bg.a, 1, `${engine} Words list ${vp.width}: backdrop must be opaque`);
        assert.equal(state.appInert, true, `${engine} Words list ${vp.width}: #app must be inert`);
        assert.equal(state.appAriaHidden, true, `${engine} Words list ${vp.width}: #app must be aria-hidden`);
        const png = decodePng(await page.screenshot({ type: 'png' }));
        const above = measureRectUniformity(png, { x: 8, y: 8, w: vp.width - 16, h: Math.max(20, state.cardBox.y - 40) });
        const belowY = state.cardBox.y + state.cardBox.h + 72;
        const below = measureRectUniformity(png, { x: 8, y: belowY, w: vp.width - 16, h: Math.max(20, vp.height - 8 - belowY) });
        assert.equal(above.maxDelta, 0, `${engine} Words list ${vp.width}: area ABOVE card leaked (maxDelta=${above.maxDelta})`);
        assert.equal(below.maxDelta, 0, `${engine} Words list ${vp.width}: area BELOW card leaked (maxDelta=${below.maxDelta})`);
        assert.deepEqual(above.sampleRgb, [bg.r, bg.g, bg.b]);
        assert.deepEqual(below.sampleRgb, [bg.r, bg.g, bg.b]);
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('[data-practice-once-close="true"]').tap();
      await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
      const restored = await page.evaluate(() => ({
        appInert: Boolean(document.getElementById('app')?.closest('[inert]')),
        appAriaHidden: Boolean(document.getElementById('app')?.closest('[aria-hidden="true"]')),
        activeAction: document.activeElement?.dataset?.inboxAction || null,
      }));
      assert.deepEqual(restored, { appInert: false, appAriaHidden: false, activeAction: 'practice-once' });
      assert.deepEqual(pageErrors, [], `${engine} Words/Reader pageErrors: ${pageErrors.join('; ')}`);
      assert.deepEqual(ariaWarnings, [], `${engine} Words/Reader ariaWarnings: ${ariaWarnings.join('; ')}`);
    } finally {
      await context.close();
    }
  });
}
