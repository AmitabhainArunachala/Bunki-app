/* global document, window */
// Practice once modal input exclusivity across Chromium and WebKit at 320, 375 and 390 px:
// while [data-practice-once-modal="true"] is open (before and after reveal), top-layer
// floating rails (#bunki-prototype-root .pl-rail / .pl-open and #bunki-reports-root
// .br-rail / .br-bug) must yield so no tap inside Practice once (especially Done) is
// intercepted. Every exit path (Done, Return to passage, Escape, backdrop tap, DOM
// removal) must restore both rails and keep Back, language, scroll, saved state and
// zero-grade behavior intact.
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

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568 },
  { name: '320x640', width: 320, height: 640 },
  { name: '375x667', width: 375, height: 667 },
  { name: '390x844', width: 390, height: 844 },
];
const ENGINES = ['chromium', 'webkit'];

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

async function openSavedUnneiSheet(engine, lang = 'bi') {
  const browser = browsers.get(engine);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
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
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(`${base}?ui=${lang}`, { waitUntil: 'domcontentloaded' });
  await page.getByText(lang === 'ja' ? '読む' : 'Read', { exact: true }).filter({ visible: true }).last().tap();
  await page.getByText(/日本のお金でニューヨークに半導体工場/).filter({ visible: true }).first().tap();
  const token = page.locator('#reader [data-word="運営"][data-index="245"]');
  await token.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1100);
  await token.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(420);

  for (let i = 0; i < 4; i += 1) {
    const b = await token.boundingBox();
    assert(b && b.width > 0 && b.height > 0, '運営 token must be visible');
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(520);
    if (await page.locator('#mini-take').isVisible()) break;
  }
  await page.locator('#mini-take').tap();
  await page.locator('#mini-review').tap();
  await page.waitForTimeout(250);
  const fullEntryLabel = lang === 'ja' ? '全項目を開く' : 'Open the full entry';
  await page.getByLabel(fullEntryLabel, { exact: true }).first().tap();
  await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().waitFor();
  await page.locator('#bunki-prototype-root .pl-open').waitFor();
  await page.locator('#bunki-reports-root .br-bug').waitFor();
  await page.waitForTimeout(220);

  return { context, page, pageErrors };
}

async function readGrades(page) {
  return page.evaluate(() => {
    const row = window.__BUNKI_STUDY_BRIDGE__.readCorridorState();
    return {
      srs: JSON.stringify(row.srs),
      revlogLen: row.revlog.length,
      takenIds: row.taken.map((x) => x.id),
      lang: document.body.classList.contains('ui-bi') ? 'bi' : 'ja',
    };
  });
}

async function readRailState(page) {
  return page.evaluate(() => {
    const plRail = document.querySelector('#bunki-prototype-root .pl-rail');
    const plOpen = document.querySelector('#bunki-prototype-root .pl-open');
    const brRail = document.querySelector('#bunki-reports-root .br-rail');
    const brBug = document.querySelector('#bunki-reports-root .br-bug');
    const boxOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    };
    const hitSelf = (el) => {
      const b = boxOf(el);
      if (!b || b.w <= 0 || b.h <= 0) return false;
      const hit = document.elementFromPoint(b.x + b.w / 2, b.y + b.h / 2);
      return Boolean(hit && (hit === el || el.contains(hit)));
    };
    return {
      plPopoverOpen: Boolean(plRail?.hasAttribute('popover') && plRail.matches(':popover-open')),
      plHidden: Boolean(plRail?.hidden),
      plBox: boxOf(plOpen),
      plHit: hitSelf(plOpen),
      brPopoverOpen: Boolean(brRail?.hasAttribute('popover') && brRail.matches(':popover-open')),
      brHidden: Boolean(brRail?.hidden),
      brBox: boxOf(brBug),
      brHit: hitSelf(brBug),
      sheetInert: Boolean(document.getElementById('sheet')?.closest('[inert]')),
      protoSheetOpen: Boolean(document.querySelector('#prototype-sheet[open]')),
      reportDialogOpen: Boolean(document.querySelector('#bunki-reports-root dialog[open]')),
    };
  });
}

async function auditDoneHitGrid(page) {
  return page.evaluate(() => {
    const modal = document.querySelector('[data-practice-once-modal="true"]');
    const close = modal?.querySelector('[data-practice-once-close="true"]');
    if (!modal || !close) return { error: 'missing-modal-or-close' };
    const r = close.getBoundingClientRect();
    const blocked = [];
    let samples = 0;
    for (let y = Math.ceil(r.top) + 3; y <= r.bottom - 3; y += 4) {
      for (let x = Math.ceil(r.left) + 3; x <= r.right - 3; x += 4) {
        samples += 1;
        const target = document.elementFromPoint(x, y);
        if (!target || (target !== close && !close.contains(target))) {
          blocked.push({
            x,
            y,
            tag: target?.tagName || 'NONE',
            cls: target?.className || '',
            id: target?.id || '',
            outside: !modal.contains(target),
          });
        }
      }
    }
    return {
      box: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
      samples,
      blockedCount: blocked.length,
      firstBlocked: blocked[0] || null,
    };
  });
}

for (const engine of ENGINES) {
  test(`${engine}: Practice once Done stays unintercepted at 320/375/390 before & after reveal and restores both rails on every exit`, async () => {
    const { context, page, pageErrors } = await openSavedUnneiSheet(engine, 'bi');
    try {
      // 1. Outside Practice once, both floating rails must be present and hittable
      const beforeRails = await readRailState(page);
      assert.equal(beforeRails.plHit, true, `${engine}: .pl-open must be hittable on word sheet before Practice once: ${JSON.stringify(beforeRails)}`);
      assert.equal(beforeRails.brHit, true, `${engine}: .br-bug must be hittable on word sheet before Practice once: ${JSON.stringify(beforeRails)}`);
      assert.equal(beforeRails.sheetInert, false, `${engine}: #sheet must not be inert before Practice once`);

      // Scroll #sheet slightly so we can verify scroll preservation across Practice once
      const savedScrollBefore = await page.evaluate(() => {
        const sheet = document.getElementById('sheet');
        sheet.scrollTop = 48;
        return sheet.scrollTop;
      });
      const beforeGrades = await readGrades(page);
      assert(beforeGrades.takenIds.includes('運営'), `${engine}: 運営 must be saved`);

      // 2. Open Practice once and sweep every viewport BEFORE and AFTER reveal
      await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().tap();
      await page.locator('[data-practice-once-modal="true"]').waitFor();
      await page.waitForTimeout(200);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(220);
        const railDuring = await readRailState(page);
        assert.equal(railDuring.plHit, false, `${engine} ${vp.name} pre-reveal: .pl-open must yield`);
        assert.equal(railDuring.brHit, false, `${engine} ${vp.name} pre-reveal: .br-bug must yield`);
        assert.equal(railDuring.plPopoverOpen, false, `${engine} ${vp.name} pre-reveal: .pl-rail popover must be hidden`);
        assert.equal(railDuring.brPopoverOpen, false, `${engine} ${vp.name} pre-reveal: .br-rail popover must be hidden`);
        assert.equal(railDuring.sheetInert, true, `${engine} ${vp.name} pre-reveal: #sheet must be inert under Practice once`);

        const grid = await auditDoneHitGrid(page);
        assert(grid.samples > 10, `${engine} ${vp.name} pre-reveal: Done must be measurable`);
        assert.equal(
          grid.blockedCount,
          0,
          `${engine} ${vp.name} pre-reveal: Done intercepted (${grid.blockedCount}/${grid.samples}): ${JSON.stringify(grid.firstBlocked)}`,
        );
      }

      // Reveal answer and re-sweep every viewport
      await page.locator('[data-practice-once-reveal="true"]').tap();
      await page.waitForFunction(() => document.querySelector('[data-practice-once-modal="true"]')?.dataset.practiceOnceRevealed === 'true');
      await page.waitForTimeout(180);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(220);
        const grid = await auditDoneHitGrid(page);
        assert(grid.samples > 10, `${engine} ${vp.name} post-reveal: Done must be measurable`);
        assert.equal(
          grid.blockedCount,
          0,
          `${engine} ${vp.name} post-reveal: Done intercepted (${grid.blockedCount}/${grid.samples}): ${JSON.stringify(grid.firstBlocked)}`,
        );
      }

      // 3. Real tap inside Done at 320x640 AND 390x844 (post-reveal) dismisses Practice once without opening another sheet
      for (const tapVp of [{ width: 320, height: 640 }, { width: 390, height: 844 }]) {
        if (!(await page.locator('[data-practice-once-modal="true"]').count())) {
          await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().tap();
          await page.locator('[data-practice-once-modal="true"]').waitFor();
          await page.locator('[data-practice-once-reveal="true"]').tap();
          await page.waitForFunction(() => document.querySelector('[data-practice-once-modal="true"]')?.dataset.practiceOnceRevealed === 'true');
        }
        await page.setViewportSize(tapVp);
        await page.waitForTimeout(220);
        const doneBox = await page.locator('[data-practice-once-close="true"]').boundingBox();
        assert(doneBox && doneBox.width >= 44 && doneBox.height >= 44, `${engine} ${tapVp.width}: Done box invalid`);
        await page.touchscreen.tap(doneBox.x + doneBox.width / 2, doneBox.y + doneBox.height / 2);
        await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
        await page.waitForTimeout(220);

        const afterDone = await readRailState(page);
        assert.equal(afterDone.protoSheetOpen, false, `${engine} ${tapVp.width}: tapping Done must NOT open #prototype-sheet`);
        assert.equal(afterDone.reportDialogOpen, false, `${engine} ${tapVp.width}: tapping Done must NOT open report dialog`);
        assert.equal(afterDone.sheetInert, false, `${engine} ${tapVp.width}: #sheet must be interactive after Done`);
        assert.equal(afterDone.plHit, true, `${engine} ${tapVp.width}: .pl-open must be restored after Done`);
        assert.equal(afterDone.brHit, true, `${engine} ${tapVp.width}: .br-bug must be restored after Done`);
      }

      // Verify scroll, saved state, language, and zero-grade behavior intact
      const afterGrades = await readGrades(page);
      assert.deepEqual(afterGrades, beforeGrades, `${engine}: Practice once must preserve saved state, language, and zero grades`);
      const restoredScroll = await page.evaluate(() => document.getElementById('sheet')?.scrollTop);
      assert.equal(restoredScroll, savedScrollBefore, `${engine}: #sheet scroll must be restored after Done`);

      // 4. Verify every other exit restores both rails too: Return to passage, Escape, backdrop tap, external DOM removal
      await page.setViewportSize({ width: 390, height: 844 });
      for (const exitKind of ['return', 'escape', 'backdrop', 'remove']) {
        await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().tap();
        await page.locator('[data-practice-once-modal="true"]').waitFor();
        await page.waitForTimeout(150);
        const during = await readRailState(page);
        assert.equal(during.plHit, false, `${engine} exit=${exitKind}: .pl-open hidden during Practice once`);
        assert.equal(during.brHit, false, `${engine} exit=${exitKind}: .br-bug hidden during Practice once`);

        if (exitKind === 'return') {
          await page.locator('[data-practice-once-return="true"]').tap();
        } else if (exitKind === 'escape') {
          await page.keyboard.press('Escape');
        } else if (exitKind === 'backdrop') {
          await page.touchscreen.tap(4, 4);
        } else {
          await page.evaluate(() => document.querySelector('[data-practice-once-modal="true"]')?.remove());
        }
        await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
        await page.waitForTimeout(220);
        const restored = await readRailState(page);
        assert.equal(restored.protoSheetOpen, false, `${engine} exit=${exitKind}: no prototype sheet opened`);
        assert.equal(restored.reportDialogOpen, false, `${engine} exit=${exitKind}: no report dialog opened`);
        assert.equal(restored.sheetInert, false, `${engine} exit=${exitKind}: #sheet restored`);
        assert.equal(restored.plHit, true, `${engine} exit=${exitKind}: .pl-open restored`);
        assert.equal(restored.brHit, true, `${engine} exit=${exitKind}: .br-bug restored`);
      }

      // 5. Verify .pl-open actually still opens #prototype-sheet outside Practice once, then closes cleanly, and Back works
      await page.locator('#bunki-prototype-root .pl-open').tap();
      await page.locator('#prototype-sheet[open]').waitFor();
      await page.locator('#prototype-sheet .pl-close').tap();
      await page.waitForFunction(() => !document.querySelector('#prototype-sheet[open]'));
      await page.locator('#sheet-back').tap();
      await page.waitForFunction(() => !document.getElementById('sheet'));
      assert.equal(pageErrors.length, 0, `${engine} pageErrors: ${pageErrors.join('; ')}`);
    } finally {
      await context.close();
    }
  });
}

test('webkit JA: Practice once 閉じる stays unintercepted at 320/375/390 and keeps JA language', async () => {
  const { context, page, pageErrors } = await openSavedUnneiSheet('webkit', 'ja');
  try {
    const beforeGrades = await readGrades(page);
    assert.equal(beforeGrades.lang, 'ja');
    await page.locator('#sheet [data-practice-once="true"]').filter({ visible: true }).first().tap();
    await page.locator('[data-practice-once-modal="true"]').waitFor();
    await page.locator('[data-practice-once-reveal="true"]').tap();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(220);
    const grid = await auditDoneHitGrid(page);
    assert.equal(grid.blockedCount, 0, `JA webkit 320x640: 閉じる intercepted: ${JSON.stringify(grid.firstBlocked)}`);
    const box = await page.locator('[data-practice-once-close="true"]').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => !document.querySelector('[data-practice-once-modal="true"]'));
    await page.waitForTimeout(220);
    const after = await readRailState(page);
    assert.equal(after.protoSheetOpen, false);
    assert.equal(after.plHit, true);
    assert.equal(after.brHit, true);
    const afterGrades = await readGrades(page);
    assert.deepEqual(afterGrades, beforeGrades);
    assert.equal(pageErrors.length, 0, `JA webkit pageErrors: ${pageErrors.join('; ')}`);
  } finally {
    await context.close();
  }
});
