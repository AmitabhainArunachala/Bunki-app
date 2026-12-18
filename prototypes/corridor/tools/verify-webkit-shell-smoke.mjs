#!/usr/bin/env node
/** Playwright-WebKit shell smoke test for Bunki Corridor + sky/one pause/rAF discipline. */
/* global document, window */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, URL } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { startStaticHost } from '../../bunki-desktop/lib/static-host.cjs';
import { resolveCorridorEvidence, resolveCorridorSite } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio, TEST_AUDIO_OUTPUT } from './browser-audio-silence.mjs';

const args = process.argv.slice(2);
assert(
  args.length === 0 || (args.length === 2 && args[0] === '--out'),
  'Usage: verify-webkit-shell-smoke.mjs [--out <external-evidence>]',
);
if (args.length) process.env.KAIRO_EVIDENCE_DIR = args[1];

const OUT = resolveCorridorEvidence();
const results = [];
let host;
let browser;
let fallbackBrowser;
let site;
let webkitVersion = null;
let fallbackEngine = null;

function check(name, run) {
  return Promise.resolve()
    .then(run)
    .then((detail) => {
      results.push({ name, pass: true, detail: detail ?? null });
      console.log('ok ' + name);
      return detail;
    })
    .catch((error) => {
      results.push({ name, pass: false, detail: error.message });
      throw error;
    });
}

async function installRafProbe(context) {
  await context.addInitScript(() => {
    // This check specifically mounts the standalone One canvas. Ordinary
    // archived URLs now open the same sky as a new visit. Declare the
    // document's renderer before the module loads and keep all frame checks.
    const requestOne = () => { document.documentElement.dataset.bunkiSkyEngine = 'one'; };
    if (document.documentElement) requestOne();
    else document.addEventListener('readystatechange', requestOne, { once: true });
    const origRaf = window.requestAnimationFrame.bind(window);
    const origCancel = window.cancelAnimationFrame.bind(window);
    const pendingOne = new Set();
    const probe = (window.__RAF_PROBE__ = {
      recording: false,
      oneTotalFired: 0,
      oneScheduledDuringPause: 0,
      oneFiredDuringPause: 0,
      allScheduledDuringPause: 0,
      allFiredDuringPause: 0,
      pendingOneCount() {
        return pendingOne.size;
      },
      resetPauseWindow() {
        this.oneScheduledDuringPause = 0;
        this.oneFiredDuringPause = 0;
        this.allScheduledDuringPause = 0;
        this.allFiredDuringPause = 0;
      },
    });
    window.requestAnimationFrame = (cb) => {
      const isOneDraw = typeof cb === 'function' && cb.name === 'draw';
      if (probe.recording) {
        probe.allScheduledDuringPause += 1;
        if (isOneDraw) probe.oneScheduledDuringPause += 1;
      }
      let id = 0;
      id = origRaf((ts) => {
        if (isOneDraw) {
          pendingOne.delete(id);
          probe.oneTotalFired += 1;
        }
        if (probe.recording) {
          probe.allFiredDuringPause += 1;
          if (isOneDraw) probe.oneFiredDuringPause += 1;
        }
        return cb(ts);
      });
      if (isOneDraw) pendingOne.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      pendingOne.delete(id);
      return origCancel(id);
    };
  });
}

async function attachContainment(context, origin) {
  await silenceBrowserAudio(context);
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('blob:') || url.startsWith('data:')) return route.continue();
    return new URL(url).origin === origin ? route.continue() : route.abort();
  });
}

async function verifyOnePauseLifecycle(page, engineLabel) {
  await page.waitForFunction(
    () =>
      document.body.dataset.ready === '1' &&
      window.__bunkiSkyApp?.state === 'mounted' &&
      Boolean(window.__ONE__) &&
      Boolean(window.__SKY__) &&
      window.__RAF_PROBE__?.oneTotalFired >= 5,
    null,
    { timeout: 45_000 },
  );

  const beforePause = await page.evaluate(() => {
    const sky = window.__SKY__;
    const one = window.__ONE__;
    const probe = window.__RAF_PROBE__;
    const snapshot = {
      engine: window.__bunkiSkyApp.engine,
      renderer: window.__bunkiSkyApp.renderer || null,
      framesBefore: one.frames.length,
      oneTotalBefore: probe.oneTotalFired,
      rafActiveBefore: one.rafActive,
      pausedBefore: one.paused,
    };
    sky.setPaused(true);
    probe.resetPauseWindow();
    probe.recording = true;
    return {
      ...snapshot,
      pausedImmediately: one.paused,
      apiSPausedImmediately: sky.S.paused,
      rafActiveImmediately: one.rafActive,
      apiRafActiveImmediately: sky.rafActive(),
      pendingOneAfterPause: probe.pendingOneCount(),
    };
  });

  assert.equal(beforePause.engine, 'one', `${engineLabel}: expected sky/one engine`);
  assert.equal(beforePause.rafActiveBefore, true, `${engineLabel}: expected active rAF before pause`);
  assert.equal(beforePause.pausedBefore, false, `${engineLabel}: expected unpaused before setPaused(true)`);
  assert.equal(beforePause.pausedImmediately, true, `${engineLabel}: expected paused immediately`);
  assert.equal(beforePause.apiSPausedImmediately, true, `${engineLabel}: expected api.S.paused true`);
  assert.equal(beforePause.rafActiveImmediately, false, `${engineLabel}: expected rafActive false when paused`);
  assert.equal(beforePause.apiRafActiveImmediately, false, `${engineLabel}: expected api.rafActive() false when paused`);
  assert.equal(beforePause.pendingOneAfterPause, 0, `${engineLabel}: expected pending draw rAF cancelled`);

  await delay(550);

  // While explicit setPaused(true) is still active, toggling an overlay/option cover
  // (data-poster-open="1" -> removed) must NOT prematurely resume sky/one.
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-poster-open', '1');
  });
  await delay(50);
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-poster-open');
  });
  await delay(300);

  const afterPause = await page.evaluate(() => {
    const sky = window.__SKY__;
    const one = window.__ONE__;
    const probe = window.__RAF_PROBE__;
    probe.recording = false;
    const pausedStats = {
      oneScheduledDuringPause: probe.oneScheduledDuringPause,
      oneFiredDuringPause: probe.oneFiredDuringPause,
      framesAtEndOfPause: one.frames.length,
      oneTotalAtEndOfPause: probe.oneTotalFired,
      pausedAtEnd: one.paused,
      apiSPausedAtEnd: sky.S.paused,
      rafActiveAtEnd: one.rafActive,
      pendingOneAtEnd: probe.pendingOneCount(),
    };
    sky.setPaused(false);
    return {
      ...pausedStats,
      pausedAfterResume: one.paused,
      apiSPausedAfterResume: sky.S.paused,
      rafActiveAfterResume: one.rafActive,
    };
  });

  assert.equal(
    afterPause.oneScheduledDuringPause,
    0,
    `${engineLabel}: sky/one scheduled ${afterPause.oneScheduledDuringPause} rAF calls while paused (including cover toggle)`,
  );
  assert.equal(
    afterPause.oneFiredDuringPause,
    0,
    `${engineLabel}: sky/one fired ${afterPause.oneFiredDuringPause} rAF callbacks while paused (including cover toggle)`,
  );
  if (beforePause.framesBefore < 240) {
    assert.equal(
      afterPause.framesAtEndOfPause,
      beforePause.framesBefore,
      `${engineLabel}: sky/one frames array grew while paused`,
    );
  }
  assert.equal(afterPause.pausedAtEnd, true, `${engineLabel}: expected still paused after cover toggle while explicit setPaused(true)`);
  assert.equal(afterPause.apiSPausedAtEnd, true, `${engineLabel}: expected api.S.paused true after cover toggle`);
  assert.equal(afterPause.rafActiveAtEnd, false, `${engineLabel}: expected rafActive still false after cover toggle`);
  assert.equal(afterPause.pendingOneAtEnd, 0, `${engineLabel}: expected 0 pending draw rAF after cover toggle`);
  assert.equal(afterPause.pausedAfterResume, false, `${engineLabel}: expected unpaused after setPaused(false)`);
  assert.equal(afterPause.apiSPausedAfterResume, false, `${engineLabel}: expected api.S.paused false after resume`);
  assert.equal(afterPause.rafActiveAfterResume, true, `${engineLabel}: expected rafActive true after resume`);

  const targetTotal = afterPause.oneTotalAtEndOfPause + 4;
  await page.waitForFunction(
    (target) => window.__RAF_PROBE__.oneTotalFired >= target && window.__ONE__.rafActive === true,
    targetTotal,
    { timeout: 10_000 },
  );

  const afterResume = await page.evaluate(() => ({
    oneTotalAfterResume: window.__RAF_PROBE__.oneTotalFired,
    framesAfterResume: window.__ONE__.frames.length,
    rafActiveAfterWait: window.__ONE__.rafActive,
    pausedAfterWait: window.__ONE__.paused,
  }));

  assert(
    afterResume.oneTotalAfterResume >= targetTotal,
    `${engineLabel}: sky/one did not resume rendering rAF frames after setPaused(false)`,
  );
  if (afterPause.framesAtEndOfPause < 240) {
    assert(
      afterResume.framesAfterResume > afterPause.framesAtEndOfPause,
      `${engineLabel}: sky/one frames metric did not advance after resume`,
    );
  }
  assert.equal(afterResume.rafActiveAfterWait, true);
  assert.equal(afterResume.pausedAfterWait, false);

  // Verify option-only pause (data-poster-open="1" without setPaused(true)) -> 0 rAF -> remove -> resumes.
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-poster-open', '1');
  });
  await page.waitForFunction(
    () =>
      window.__ONE__.paused === true &&
      window.__SKY__.S.paused === true &&
      window.__ONE__.rafActive === false &&
      window.__RAF_PROBE__.pendingOneCount() === 0,
    null,
    { timeout: 2_000 },
  );
  const beforeOptionPause = await page.evaluate(() => {
    const probe = window.__RAF_PROBE__;
    probe.resetPauseWindow();
    probe.recording = true;
    return {
      framesBefore: window.__ONE__.frames.length,
      oneTotalBefore: probe.oneTotalFired,
    };
  });

  await delay(550);

  const afterOptionPause = await page.evaluate(() => {
    const probe = window.__RAF_PROBE__;
    probe.recording = false;
    const stats = {
      oneScheduledDuringOptionPause: probe.oneScheduledDuringPause,
      oneFiredDuringOptionPause: probe.oneFiredDuringPause,
      framesAtEndOfOptionPause: window.__ONE__.frames.length,
      oneTotalAtEndOfOptionPause: probe.oneTotalFired,
      pausedAtEnd: window.__ONE__.paused,
      rafActiveAtEnd: window.__ONE__.rafActive,
    };
    document.documentElement.removeAttribute('data-poster-open');
    return stats;
  });

  assert.equal(
    afterOptionPause.oneScheduledDuringOptionPause,
    0,
    `${engineLabel}: sky/one scheduled ${afterOptionPause.oneScheduledDuringOptionPause} rAF calls during option-only pause`,
  );
  assert.equal(
    afterOptionPause.oneFiredDuringOptionPause,
    0,
    `${engineLabel}: sky/one fired ${afterOptionPause.oneFiredDuringOptionPause} rAF callbacks during option-only pause`,
  );
  if (beforeOptionPause.framesBefore < 240) {
    assert.equal(afterOptionPause.framesAtEndOfOptionPause, beforeOptionPause.framesBefore);
  }
  assert.equal(afterOptionPause.pausedAtEnd, true);
  assert.equal(afterOptionPause.rafActiveAtEnd, false);

  const optionResumeTarget = afterOptionPause.oneTotalAtEndOfOptionPause + 4;
  await page.waitForFunction(
    (target) =>
      window.__ONE__.paused === false &&
      window.__SKY__.S.paused === false &&
      window.__ONE__.rafActive === true &&
      window.__RAF_PROBE__.oneTotalFired >= target,
    optionResumeTarget,
    { timeout: 10_000 },
  );

  const afterOptionResume = await page.evaluate(() => ({
    oneTotalAfterOptionResume: window.__RAF_PROBE__.oneTotalFired,
    framesAfterOptionResume: window.__ONE__.frames.length,
    rafActiveAfterOptionResume: window.__ONE__.rafActive,
    pausedAfterOptionResume: window.__ONE__.paused,
  }));

  assert(afterOptionResume.oneTotalAfterOptionResume >= optionResumeTarget);
  if (afterOptionPause.framesAtEndOfOptionPause < 240) {
    assert(afterOptionResume.framesAfterOptionResume > afterOptionPause.framesAtEndOfOptionPause);
  }
  assert.equal(afterOptionResume.rafActiveAfterOptionResume, true);
  assert.equal(afterOptionResume.pausedAfterOptionResume, false);

  return {
    engine: engineLabel,
    renderer: beforePause.renderer,
    pauseWindowMs: 900,
    oneScheduledDuringPause: afterPause.oneScheduledDuringPause,
    oneFiredDuringPause: afterPause.oneFiredDuringPause,
    explicitPauseSurvivedCoverToggle: true,
    framesBefore: beforePause.framesBefore,
    framesAtEndOfPause: afterPause.framesAtEndOfPause,
    framesAfterResume: afterResume.framesAfterResume,
    oneTotalResumedDelta: afterResume.oneTotalAfterResume - afterPause.oneTotalAtEndOfPause,
    optionPauseWindowMs: 550,
    oneScheduledDuringOptionPause: afterOptionPause.oneScheduledDuringOptionPause,
    oneFiredDuringOptionPause: afterOptionPause.oneFiredDuringOptionPause,
    optionResumeDelta:
      afterOptionResume.oneTotalAfterOptionResume - afterOptionPause.oneTotalAtEndOfOptionPause,
  };
}

try {
  site = resolveCorridorSite();
  host = await startStaticHost({ site, port: 0 });
  const { origin } = host;

  browser = await webkit.launch();
  webkitVersion = browser.version();

  await check('webkit-shelf-boot-clean', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await attachContainment(context, origin);
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    await page.goto(origin + '/?entry=shelf');
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30_000 });
    const detail = await page.evaluate(() => ({
      ready: document.body.dataset.ready,
      view: document.body.dataset.view,
      shelfItems: document.querySelectorAll('.shelf-item').length,
    }));
    await context.close();
    assert.equal(detail.ready, '1');
    assert(detail.shelfItems >= 24, `Expected >= 24 shelf items, got ${detail.shelfItems}`);
    assert.deepEqual(pageErrors, [], `WebKit shelf pageErrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `WebKit shelf consoleErrors: ${consoleErrors.join('; ')}`);
    return { ...detail, pageErrors: 0, consoleErrors: 0 };
  });

  await check('webkit-sky-one-live-or-fallback-and-zero-raf-pause', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await attachContainment(context, origin);
    await installRafProbe(context);
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(origin + '/?sky=1&skydir=one');
    await page.waitForFunction(
      () =>
        document.body.dataset.ready === '1' &&
        window.__bunkiSkyApp &&
        ['mounted', 'gave-back', 'stood-down', 'off'].includes(window.__bunkiSkyApp.state),
      null,
      { timeout: 30_000 },
    );

    const skyState = await page.evaluate(() => ({
      state: window.__bunkiSkyApp.state,
      reason: window.__bunkiSkyApp.reason || '',
      renderer: window.__bunkiSkyApp.renderer || '',
      engine: window.__bunkiSkyApp.engine || '',
    }));

    if (skyState.state === 'mounted') {
      const lifecycle = await verifyOnePauseLifecycle(page, 'webkit');
      await context.close();
      assert.deepEqual(pageErrors, [], `WebKit sky/one pageErrors: ${pageErrors.join('; ')}`);
      assert.deepEqual(consoleErrors, [], `WebKit sky/one consoleErrors: ${consoleErrors.join('; ')}`);
      return {
        webkitMode: 'live-webgl2',
        webkitSkyState: skyState,
        pauseVerification: lifecycle,
        pageErrors: 0,
        consoleErrors: 0,
      };
    }

    // Headless WebKit without hardware WebGL2: verify graceful fallback on WebKit
    // with zero uncaught page errors, then verify one.mjs setPaused(true) -> 0 rAF
    // on Chromium (explicitly reported in the receipt).
    assert.equal(
      skyState.state,
      'gave-back',
      `Unexpected WebKit sky state without live WebGL2: ${JSON.stringify(skyState)}`,
    );
    assert.match(skyState.reason, /no webgl2|software drawing/u);
    assert.deepEqual(pageErrors, [], `WebKit fallback pageErrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `WebKit fallback consoleErrors: ${consoleErrors.join('; ')}`);
    await context.close();

    fallbackBrowser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    fallbackEngine = `chromium ${fallbackBrowser.version()}`;
    const fbContext = await fallbackBrowser.newContext({ viewport: { width: 1280, height: 800 } });
    await attachContainment(fbContext, origin);
    await installRafProbe(fbContext);
    const fbPage = await fbContext.newPage();
    const fbPageErrors = [];
    const fbConsoleErrors = [];
    fbPage.on('pageerror', (error) => fbPageErrors.push(error.message));
    fbPage.on('console', (msg) => {
      if (msg.type() === 'error') fbConsoleErrors.push(msg.text());
    });
    await fbPage.goto(origin + '/?sky=1&skydir=one');
    const lifecycle = await verifyOnePauseLifecycle(fbPage, 'chromium-fallback');
    await fbContext.close();
    await fallbackBrowser.close();
    fallbackBrowser = undefined;
    assert.deepEqual(fbPageErrors, []);
    assert.deepEqual(fbConsoleErrors, []);
    return {
      webkitMode: 'graceful-fallback-no-hw-webgl2',
      webkitSkyState: skyState,
      webkitPageErrors: 0,
      webkitConsoleErrors: consoleErrors.length,
      pauseVerification: lifecycle,
    };
  });
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  if (fallbackBrowser) await fallbackBrowser.close();
  if (browser) await browser.close();
  if (host) await host.close();
  const report = {
    schemaVersion: 1,
    format: 'kairo-webkit-shell-smoke',
    runId: process.env.KAIRO_GATE_RUN_ID || randomUUID(),
    status: results.length > 0 && results.every((r) => r.pass) && !process.exitCode ? 'PASS' : 'FAIL',
    verifierSha256: createHash('sha256')
      .update(readFileSync(fileURLToPath(import.meta.url)))
      .digest('hex'),
    runtime: {
      primaryEngine: 'webkit',
      webkitVersion,
      fallbackEngine,
    },
    site,
    testAudioOutput: TEST_AUDIO_OUTPUT,
    summary: {
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      failed:
        results.filter((r) => !r.pass).length +
        (process.exitCode && results.every((r) => r.pass) ? 1 : 0),
    },
    results,
  };
  writeFileSync(join(OUT, 'webkit-shell-smoke.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
