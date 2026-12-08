#!/usr/bin/env node
/**
 * Offline file:// standalone boot verifier in Playwright WebKit (and optional
 * old-vs-new DOM parity check across both Chromium and WebKit).
 *
 * Usage:
 *   node prototypes/corridor/tools/verify-standalone-webkit-boot.mjs
 *   node prototypes/corridor/tools/verify-standalone-webkit-boot.mjs --out <external-evidence>
 *   node prototypes/corridor/tools/verify-standalone-webkit-boot.mjs --compare <old-standalone.html>
 */
/* global document, window */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { resolveCorridorEvidence, resolveCorridorSite } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio, TEST_AUDIO_OUTPUT } from './browser-audio-silence.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const HERE = dirname(THIS_FILE);
const ROOT = resolve(HERE, '../../..');

function parseArgs(argv) {
  let outDir = null;
  let comparePath = null;
  const usage =
    'Usage: verify-standalone-webkit-boot.mjs [--out <external-evidence>] [--compare <old-standalone.html>]';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      assert(i + 1 < argv.length && argv[i + 1], usage);
      outDir = argv[++i];
    } else if (arg === '--compare') {
      assert(i + 1 < argv.length && argv[i + 1], usage);
      comparePath = resolve(argv[++i]);
    } else {
      assert.fail(usage);
    }
  }
  return { outDir, comparePath };
}

const { outDir, comparePath } = parseArgs(process.argv.slice(2));
if (outDir) process.env.KAIRO_EVIDENCE_DIR = outDir;

const OUT = resolveCorridorEvidence();
const results = [];
let site = null;
const browserVersions = {};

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

async function probeStandalone(browserEngine, htmlPath, receiptPath, label = 'probe') {
  const receipt = existsSync(receiptPath) ? JSON.parse(readFileSync(receiptPath, 'utf8')) : null;
  const launcher = browserEngine === 'webkit' ? webkit : chromium;
  const profileDir = mkdtempSync(join(OUT, `${browserEngine}-${label}-profile-`));
  const context = await launcher.launchPersistentContext(profileDir, {
    headless: true,
    viewport: { width: 390, height: 844 },
    ...(browserEngine === 'chromium' && process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  browserVersions[browserEngine] = context.browser()?.version() || browserEngine;
  try {
    await silenceBrowserAudio(context);
    // WebKit's setOffline(true) rejects local file:// navigations with an internal
    // error, so offline containment for both engines is enforced via route interception
    // (mirroring verify-assessment-standalone.mjs), plus setOffline(true) on Chromium.
    if (browserEngine === 'chromium') await context.setOffline(true);
    const page = context.pages()[0] || (await context.newPage());
    const fileUrl = pathToFileURL(htmlPath);
    fileUrl.searchParams.set('entry', 'shelf');
    const pageErrors = [];
    const consoleErrors = [];
    const blockedRequests = [];
    const requestFailed = [];
    const webSockets = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('requestfailed', (request) => {
      requestFailed.push(`${request.url()} (${request.failure()?.errorText || 'failed'})`);
    });
    page.on('websocket', (ws) => {
      webSockets.push(ws.url());
    });
    await context.route('**/*', (route) => {
      const request = route.request();
      const url = request.url();
      if (request.isNavigationRequest() && request.frame() === page.mainFrame() && url === fileUrl.href) {
        return route.continue();
      }
      if (!request.isNavigationRequest() && /^(?:blob|data):/u.test(url)) {
        return route.continue();
      }
      blockedRequests.push(url);
      return route.abort();
    });
    await page.goto(fileUrl.href, { waitUntil: 'load' });
    await page.waitForFunction(
      () => document.readyState === 'complete' && document.body.dataset.ready === '1',
      null,
      { timeout: 60_000 },
    );
    const snapshot = await page.evaluate(async () => {
      const runtimeUrl = window.__KAIRO_RECORD_RUNTIME_URL__ || '';
      const inkUrl = window.__KAIRO_INK_URL__ || '';
      const guidedUrl = window.__KAIRO_GUIDED_SESSION_URL__ || '';
      const shelfArtUrl = window.__KAIRO_SHELF_ART_URL__ || '';
      const runtime = await import(runtimeUrl);
      const runtimeBytes = await (await window.fetch(runtimeUrl)).arrayBuffer();
      const recordRuntimeSha256 = [
        ...new Uint8Array(await window.crypto.subtle.digest('SHA-256', runtimeBytes)),
      ]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      const navDoors = [...document.querySelectorAll('nav [id], #primary-tabs [id], .chrome [id], header [id]')]
        .map((node) => node.id)
        .filter(Boolean)
        .sort();
      return {
        ready: document.body.dataset.ready,
        view: document.body.dataset.view || '',
        standaloneFlag: window.__CORRIDOR_STANDALONE__ === true,
        recordRuntimeIsBlob: runtimeUrl.startsWith('blob:'),
        inkIsBlob: inkUrl.startsWith('blob:'),
        guidedIsBlob: guidedUrl.startsWith('blob:'),
        shelfArtIsBlob: shelfArtUrl.startsWith('blob:'),
        recordRuntimeSha256,
        runtimeExports: Object.keys(runtime).sort(),
        shelfItems: document.querySelectorAll('.shelf-item').length,
        navDoors,
      };
    });
    assert.equal(snapshot.ready, '1', `${browserEngine}: document.body.dataset.ready !== '1'`);
    assert.equal(snapshot.standaloneFlag, true, `${browserEngine}: __CORRIDOR_STANDALONE__ not set`);
    assert.equal(snapshot.recordRuntimeIsBlob, true, `${browserEngine}: __KAIRO_RECORD_RUNTIME_URL__ must be blob:`);
    assert.equal(snapshot.inkIsBlob, true, `${browserEngine}: __KAIRO_INK_URL__ must be blob:`);
    assert.equal(snapshot.guidedIsBlob, true, `${browserEngine}: __KAIRO_GUIDED_SESSION_URL__ must be blob:`);
    assert.equal(snapshot.shelfArtIsBlob, true, `${browserEngine}: __KAIRO_SHELF_ART_URL__ must be blob:`);
    if (receipt) {
      assert.equal(
        snapshot.recordRuntimeSha256,
        receipt.recordRuntimeSha256,
        `${browserEngine}: recordRuntimeSha256 mismatch vs build receipt`,
      );
    }
    assert(snapshot.shelfItems >= 24, `${browserEngine}: expected >= 24 shelf items, got ${snapshot.shelfItems}`);
    assert.deepEqual(pageErrors, [], `${browserEngine}: page errors: ${pageErrors.join(' | ')}`);
    assert.deepEqual(consoleErrors, [], `${browserEngine}: console errors: ${consoleErrors.join(' | ')}`);
    assert.deepEqual(blockedRequests, [], `${browserEngine}: blocked external requests: ${blockedRequests.join(' | ')}`);
    assert.deepEqual(requestFailed, [], `${browserEngine}: failed requests: ${requestFailed.join(' | ')}`);
    assert.deepEqual(webSockets, [], `${browserEngine}: unexpected websockets: ${webSockets.join(' | ')}`);
    return {
      engine: browserEngine,
      ...snapshot,
      pageErrors: 0,
      consoleErrors: 0,
      blockedRequests: 0,
      requestFailed: 0,
      webSockets: 0,
    };
  } finally {
    await context.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
}

try {
  site = resolveCorridorSite();
  const identity = JSON.parse(readFileSync(resolve(site, 'build-identity.json'), 'utf8'));
  const standalonePath = join(OUT, 'corridor-standalone.html');
  const receiptPath = standalonePath + '.build.json';

  await check('build fresh standalone with dependency-aware esbuild bundler and graph receipt', () => {
    const buildDir = join(OUT, 'standalone-build');
    mkdirSync(buildDir, { recursive: true });
    execFileSync(process.execPath, [resolve(HERE, 'build-standalone.mjs'), standalonePath], {
      cwd: ROOT,
      env: {
        ...process.env,
        KAIRO_SITE_DIR: site,
        KAIRO_ARTIFACT_SHA256: identity.artifactSha256,
        KAIRO_EVIDENCE_DIR: buildDir,
      },
      encoding: 'utf8',
      timeout: 180_000,
    });
    const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
    assert.equal(receipt.status, 'passed');
    assert(Array.isArray(receipt.inlinedAppModules) && receipt.inlinedAppModules.includes('corridor.js'));
    assert(receipt.inlinedAppModules.includes('device-voice.mjs'));
    assert(Array.isArray(receipt.dependencyGraph?.entrypoints) && receipt.dependencyGraph.entrypoints.includes('index.html'));
    assert(Array.isArray(receipt.dependencyGraph?.referencedFiles) && receipt.dependencyGraph.referencedFiles.length > 50);
    assert(receipt.dependencyGraph?.reverseRefs && typeof receipt.dependencyGraph.reverseRefs === 'object');
    return {
      standaloneSha256: receipt.standaloneSha256,
      recordRuntimeSha256: receipt.recordRuntimeSha256,
      inlinedAppModulesCount: receipt.inlinedAppModules.length,
      referencedFilesCount: receipt.dependencyGraph.referencedFiles.length,
    };
  });

  const newWebkit = await check('webkit offline file:// standalone boot clean with blob runtime', () =>
    probeStandalone('webkit', standalonePath, receiptPath, 'new'),
  );

  if (comparePath) {
    assert(existsSync(comparePath), `Comparison standalone HTML not found: ${comparePath}`);
    const compareReceiptPath = comparePath + '.build.json';
    await check('old-vs-new standalone DOM parity in WebKit and Chromium', async () => {
      const oldWebkit = await probeStandalone('webkit', comparePath, compareReceiptPath, 'old');
      const oldChromium = await probeStandalone('chromium', comparePath, compareReceiptPath, 'old');
      const newChromium = await probeStandalone('chromium', standalonePath, receiptPath, 'new');

      for (const [label, older, newer] of [
        ['webkit', oldWebkit, newWebkit],
        ['chromium', oldChromium, newChromium],
      ]) {
        assert.equal(newer.ready, older.ready, `${label}: ready parity mismatch`);
        assert.equal(newer.view, older.view, `${label}: view parity mismatch`);
        assert.equal(newer.shelfItems, older.shelfItems, `${label}: shelfItems parity mismatch`);
        assert.deepEqual(newer.navDoors, older.navDoors, `${label}: navDoors parity mismatch`);
        assert.deepEqual(newer.runtimeExports, older.runtimeExports, `${label}: runtimeExports parity mismatch`);
        assert.equal(newer.recordRuntimeSha256, older.recordRuntimeSha256, `${label}: recordRuntimeSha256 parity mismatch`);
      }

      return {
        comparePath,
        webkit: {
          shelfItems: newWebkit.shelfItems,
          navDoorsCount: newWebkit.navDoors.length,
          runtimeExportsCount: newWebkit.runtimeExports.length,
          recordRuntimeSha256Match: oldWebkit.recordRuntimeSha256 === newWebkit.recordRuntimeSha256,
        },
        chromium: {
          shelfItems: newChromium.shelfItems,
          navDoorsCount: newChromium.navDoors.length,
          runtimeExportsCount: newChromium.runtimeExports.length,
          recordRuntimeSha256Match: oldChromium.recordRuntimeSha256 === newChromium.recordRuntimeSha256,
        },
      };
    });
  }
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  const report = {
    schemaVersion: 1,
    format: 'kairo-standalone-webkit-boot',
    runId: process.env.KAIRO_GATE_RUN_ID || randomUUID(),
    status: results.length > 0 && results.every((r) => r.pass) && !process.exitCode ? 'PASS' : 'FAIL',
    verifierSha256: createHash('sha256').update(readFileSync(THIS_FILE)).digest('hex'),
    runtime: { browserVersions },
    site,
    comparePath,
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
  writeFileSync(join(OUT, 'standalone-webkit-boot.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}
