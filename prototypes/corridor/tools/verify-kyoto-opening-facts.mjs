#!/usr/bin/env node
/**
 * Canonical Kyoto v14.1 opening facts recorder & verifier.
 *
 * Unlike `gold.mjs` (which tests `star7`), this harness records (`--record --out <file>`)
 * and verifies (`--against <file>`) the canonical Kyoto Night Alley -> Amanogawa Cosmos
 * v14.1 opening invariants against any served URL (`--base <url>`):
 *   1. Opening viewport (1440x900), zero page errors, zero console errors
 *   2. Live `#gl-canvas` WebGL2 context with `renderCalls > 0` and non-clear pixels read
 *      directly from the WebGL2 framebuffer (`gl.readPixels`, zero DOM overlay contamination)
 *   3. Complete opening camera pose, zone, altitude tier, and 8-realm facts from `window.__SKY_LAB__`
 *   4. Genuine app-initiated boot loads for `near.json` and `iji-dokun-in-the-sky.json`
 *      plus corpus counts (kanji, words, constellations, grammar, parts)
 *   5. Interactive opening flow: click a visible shop sign -> Word Beat 1 split ->
 *      constituent Kanji Beat 1 split (non-empty reading, meaning, lexical neighbours) ->
 *      Escape back to exact word identity -> Escape back to complete opening rest pose.
 *
 * Usage:
 *   node prototypes/corridor/tools/verify-kyoto-opening-facts.mjs --base http://127.0.0.1:19743/ --record --out prototypes/corridor/tools/kyoto-v14.1-opening-facts.json
 *   node prototypes/corridor/tools/verify-kyoto-opening-facts.mjs --base http://127.0.0.1:19743/ --against prototypes/corridor/tools/kyoto-v14.1-opening-facts.json
 */
/* global console, document, HTMLCanvasElement, process, requestAnimationFrame, WebGL2RenderingContext, window */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { clearTimeout, setTimeout } from 'node:timers';
import { URL } from 'node:url';
import { chromium } from 'playwright-core';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';

const SCHEMA_VERSION = 2;
const VIEWPORT = Object.freeze({ width: 1440, height: 900 });
const DEVICE_SCALE_FACTOR = 2;

const CANVAS_THRESHOLDS = Object.freeze({
  minNonClearRatio: 0.25,
  minBrightRatio: 0.01,
  minMeanLuma: 5.0,
  minColorBuckets: 24,
});

function requireValue(argv, index, flag) {
  if (index >= argv.length) {
    throw new Error(`Missing value for ${flag}`);
  }
  const value = argv[index];
  if (typeof value !== 'string' || !value.trim() || value.startsWith('--')) {
    throw new Error(`Invalid or missing value for ${flag}: ${JSON.stringify(value)}`);
  }
  return value;
}

function parseArgs(argv) {
  const opts = {
    base: 'http://127.0.0.1:19743/',
    route: '/',
    record: false,
    out: null,
    against: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base') {
      opts.base = requireValue(argv, ++i, '--base');
    } else if (arg === '--path') {
      opts.route = requireValue(argv, ++i, '--path');
    } else if (arg === '--record') {
      opts.record = true;
    } else if (arg === '--out') {
      opts.out = requireValue(argv, ++i, '--out');
    } else if (arg === '--against') {
      opts.against = requireValue(argv, ++i, '--against');
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  let parsedBase;
  try {
    parsedBase = new URL(opts.base);
  } catch {
    throw new Error(`Invalid --base URL: ${JSON.stringify(opts.base)}`);
  }
  if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') {
    throw new Error(`--base URL must use http: or https:, got ${parsedBase.protocol}`);
  }
  if (opts.record && opts.against) {
    throw new Error('Use either --record --out <file> or --against <file>, not both');
  }
  if (opts.record && !opts.out) {
    throw new Error('--out <file> is required with --record');
  }
  if (opts.out && !opts.record) {
    throw new Error('--out <file> requires --record');
  }
  return opts;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isVec3(value) {
  return Array.isArray(value) && value.length === 3 && value.every(isFiniteNum);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateCameraPoseSchema(cam, prefix, errs) {
  if (!isPlainObject(cam)) {
    errs.push(`${prefix} must be an object`);
    return;
  }
  for (const k of ['pivot', 'tPivot', 'eye']) {
    if (!isVec3(cam[k])) errs.push(`${prefix}.${k} must be a 3-number array`);
  }
  for (const k of ['dist', 'tDist', 'yaw', 'tYaw', 'pitch', 'tPitch', 'fov']) {
    if (!isFiniteNum(cam[k])) errs.push(`${prefix}.${k} must be a finite number`);
  }
}

function loadAndValidateBaseline(filePath) {
  const resolved = resolve(filePath);
  let raw;
  try {
    raw = readFileSync(resolved, 'utf8');
  } catch (err) {
    throw new Error(`Failed to read baseline file ${resolved}: ${err.message}`, { cause: err });
  }
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in baseline file ${resolved}: ${err.message}`, { cause: err });
  }

  const errs = [];
  if (!isPlainObject(doc)) {
    throw new Error(`Baseline ${resolved} must be a JSON object`);
  }
  if (doc.schemaVersion !== SCHEMA_VERSION) {
    errs.push(`schemaVersion must be ${SCHEMA_VERSION}, got ${JSON.stringify(doc.schemaVersion)}`);
  }
  if (!isPlainObject(doc.viewport) || !isFiniteNum(doc.viewport.width) || !isFiniteNum(doc.viewport.height)) {
    errs.push('viewport must contain numeric width and height');
  }

  if (!isPlainObject(doc.canvas)) {
    errs.push('canvas must be an object');
  } else {
    if (doc.canvas.isWebGL2 !== true) errs.push('canvas.isWebGL2 must be true');
    if (doc.canvas.pixelSource !== 'webgl2-readPixels') {
      errs.push('canvas.pixelSource must be "webgl2-readPixels"');
    }
    for (const k of [
      'cssWidth',
      'cssHeight',
      'bufferWidth',
      'bufferHeight',
      'drawingBufferWidth',
      'drawingBufferHeight',
      'glDrawCalls',
      'rendererRenderCalls',
      'nonClearRatio',
      'brightRatio',
      'meanLuma',
      'colorBuckets',
    ]) {
      if (!isFiniteNum(doc.canvas[k])) errs.push(`canvas.${k} must be a finite number`);
    }
  }

  validateCameraPoseSchema(doc.openingCamera, 'openingCamera', errs);

  if (!isPlainObject(doc.openingZone)) {
    errs.push('openingZone must be an object');
  } else {
    if (!isFiniteNum(doc.openingZone.activeZone)) errs.push('openingZone.activeZone must be a number');
    for (const k of ['zoneOrder', 'altitudeTier', 'order', 'lens', 'dockScale', 'dockCorpus']) {
      if (!isNonEmptyString(doc.openingZone[k])) errs.push(`openingZone.${k} must be a non-empty string`);
    }
    for (const k of ['zoneBarHidden', 'fractalHidden', 'fractalOpen']) {
      if (typeof doc.openingZone[k] !== 'boolean') errs.push(`openingZone.${k} must be a boolean`);
    }
  }

  if (!isPlainObject(doc.realms)) {
    errs.push('realms must be an object');
  } else {
    if (!isFiniteNum(doc.realms.count) || !Array.isArray(doc.realms.list)) {
      errs.push('realms must contain numeric count and array list');
    }
    if (!isFiniteNum(doc.realms.constellationCount)) errs.push('realms.constellationCount must be a number');
    if (!isFiniteNum(doc.realms.signTargetCount)) errs.push('realms.signTargetCount must be a number');
  }

  if (!isPlainObject(doc.corpus)) {
    errs.push('corpus must be an object');
  } else {
    for (const k of ['kanjiCount', 'wordCount', 'constellationCount', 'grammarCount', 'partCount']) {
      if (!isFiniteNum(doc.corpus[k])) errs.push(`corpus.${k} must be a finite number`);
    }
    if (!isPlainObject(doc.corpus.nearJson)) {
      errs.push('corpus.nearJson must be an object');
    } else {
      if (doc.corpus.nearJson.loaded !== true || doc.corpus.nearJson.loadedDuringBoot !== true) {
        errs.push('corpus.nearJson.loaded and loadedDuringBoot must be true');
      }
      for (const k of ['wordEntries', 'kanjiEntries', 'wordsInCorpus', 'kanjiInCorpus']) {
        if (!isFiniteNum(doc.corpus.nearJson[k])) errs.push(`corpus.nearJson.${k} must be a finite number`);
      }
    }
    if (!isPlainObject(doc.corpus.ijiDokun)) {
      errs.push('corpus.ijiDokun must be an object');
    } else {
      if (doc.corpus.ijiDokun.loaded !== true || doc.corpus.ijiDokun.loadedDuringBoot !== true) {
        errs.push('corpus.ijiDokun.loaded and loadedDuringBoot must be true');
      }
      for (const k of ['wordEntries', 'wordsInCorpus']) {
        if (!isFiniteNum(doc.corpus.ijiDokun[k])) errs.push(`corpus.ijiDokun.${k} must be a finite number`);
      }
    }
  }

  if (!isPlainObject(doc.interactive)) {
    errs.push('interactive must be an object');
  } else {
    const ws = doc.interactive.wordSplit;
    if (!isPlainObject(ws)) {
      errs.push('interactive.wordSplit must be an object');
    } else {
      if (ws.kind !== 'w' || !isFiniteNum(ws.id)) errs.push('interactive.wordSplit must have kind "w" and numeric id');
      for (const k of ['signText', 'wordText', 'reading', 'meaning']) {
        if (!isNonEmptyString(ws[k])) errs.push(`interactive.wordSplit.${k} must be a non-empty string`);
      }
      if (!isFiniteNum(ws.kanjiHubCount) || !isFiniteNum(ws.neighbourCount)) {
        errs.push('interactive.wordSplit must contain numeric kanjiHubCount and neighbourCount');
      }
      if (!Array.isArray(ws.neighbourGlyphs) || !Array.isArray(ws.neighbourColumns) || !Array.isArray(ws.trailSteps)) {
        errs.push('interactive.wordSplit must contain neighbourGlyphs, neighbourColumns, trailSteps arrays');
      }
    }

    const ks = doc.interactive.kanjiSplit;
    if (!isPlainObject(ks)) {
      errs.push('interactive.kanjiSplit must be an object');
    } else {
      if (ks.kind !== 'k' || !isFiniteNum(ks.id)) errs.push('interactive.kanjiSplit must have kind "k" and numeric id');
      for (const k of ['kanjiChar', 'reading', 'meaning']) {
        if (!isNonEmptyString(ks[k])) errs.push(`interactive.kanjiSplit.${k} must be a non-empty string`);
      }
      if (!isFiniteNum(ks.strokes) || !isFiniteNum(ks.wordCount) || !isFiniteNum(ks.neighbourCount)) {
        errs.push('interactive.kanjiSplit must contain numeric strokes, wordCount, neighbourCount');
      }
      if (!Array.isArray(ks.neighbourGlyphs) || !Array.isArray(ks.neighbourColumns) || !Array.isArray(ks.trailSteps)) {
        errs.push('interactive.kanjiSplit must contain neighbourGlyphs, neighbourColumns, trailSteps arrays');
      }
    }

    const esc1 = doc.interactive.afterFirstEscape;
    if (
      !isPlainObject(esc1) ||
      typeof esc1.fractalOpen !== 'boolean' ||
      !isNonEmptyString(esc1.currentKind) ||
      !isFiniteNum(esc1.currentId)
    ) {
      errs.push('interactive.afterFirstEscape must contain fractalOpen, currentKind, and numeric currentId');
    }

    const rest = doc.interactive.restAfterEscape;
    if (!isPlainObject(rest)) {
      errs.push('interactive.restAfterEscape must be an object');
    } else {
      validateCameraPoseSchema(rest.camera, 'interactive.restAfterEscape.camera', errs);
      if (!isPlainObject(rest.zone)) {
        errs.push('interactive.restAfterEscape.zone must be an object');
      } else {
        if (!isFiniteNum(rest.zone.activeZone)) {
          errs.push('interactive.restAfterEscape.zone.activeZone must be a finite number');
        }
        for (const k of ['altitudeTier', 'dockScale']) {
          if (!isNonEmptyString(rest.zone[k])) {
            errs.push(`interactive.restAfterEscape.zone.${k} must be a non-empty string`);
          }
        }
        for (const k of ['zoneBarHidden', 'fractalHidden', 'fractalOpen']) {
          if (typeof rest.zone[k] !== 'boolean') {
            errs.push(`interactive.restAfterEscape.zone.${k} must be a boolean`);
          }
        }
      }
      if (typeof rest.returnedToOpeningPose !== 'boolean') {
        errs.push('interactive.restAfterEscape.returnedToOpeningPose must be a boolean');
      }
    }
  }

  if (errs.length > 0) {
    throw new Error(`Invalid baseline schema in ${resolved}:\n  - ${errs.join('\n  - ')}`);
  }
  return doc;
}

function numClose(actual, expected, tol) {
  return isFiniteNum(actual) && isFiniteNum(expected) && Math.abs(actual - expected) <= tol;
}

function vecClose(actual, expected, tol = 0.05) {
  if (!isVec3(actual) || !isVec3(expected)) return false;
  return actual.every((v, i) => Math.abs(v - expected[i]) <= tol);
}

function cameraPoseClose(actual, expected) {
  if (!isPlainObject(actual) || !isPlainObject(expected)) return false;
  return (
    vecClose(actual.pivot, expected.pivot, 0.05) &&
    vecClose(actual.tPivot, expected.tPivot, 0.05) &&
    numClose(actual.dist, expected.dist, 0.1) &&
    numClose(actual.tDist, expected.tDist, 0.1) &&
    numClose(actual.yaw, expected.yaw, 0.01) &&
    numClose(actual.tYaw, expected.tYaw, 0.01) &&
    numClose(actual.pitch, expected.pitch, 0.01) &&
    numClose(actual.tPitch, expected.tPitch, 0.01) &&
    numClose(actual.fov, expected.fov, 0.01) &&
    vecClose(actual.eye, expected.eye, 0.1)
  );
}

async function installWebGL2Probe(context) {
  await context.addInitScript(() => {
    const marker = Symbol.for('bunki.kyoto.webgl2.probe.v2');
    if (window[marker]) return;
    window[marker] = true;

    const byCanvas = new WeakMap();
    const byContext = new WeakMap();
    window.__KYOTO_GL_PROBE__ = { byCanvas, byContext };

    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function hookedGetContext(type, attrs) {
      const isGlRequest = type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl';
      const effectiveAttrs = isGlRequest ? { ...(attrs || {}), preserveDrawingBuffer: true } : attrs;
      const ctx = origGetContext.call(this, type, effectiveAttrs);
      if (isGlRequest && ctx) {
        let rec = byContext.get(ctx);
        if (!rec) {
          rec = {
            gl: ctx,
            canvas: this,
            contextType: type,
            attrs: effectiveAttrs,
            isWebGL2:
              typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext,
            drawCalls: 0,
          };
          byContext.set(ctx, rec);
          for (const method of [
            'drawArrays',
            'drawElements',
            'drawArraysInstanced',
            'drawElementsInstanced',
          ]) {
            if (typeof ctx[method] === 'function') {
              const origMethod = ctx[method].bind(ctx);
              ctx[method] = (...args) => {
                rec.drawCalls += 1;
                return origMethod(...args);
              };
            }
          }
        }
        byCanvas.set(this, rec);
      }
      return ctx;
    };
  });
}

async function waitAnimationFrames(page, count = 20) {
  await page.evaluate(
    (n) =>
      new Promise((resolveFrames) => {
        let seen = 0;
        const step = () => {
          seen += 1;
          if (seen >= n) resolveFrames(seen);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    count,
  );
}

async function analyzeWebGL2Canvas(page) {
  return page.evaluate(() => {
    const el = document.getElementById('gl-canvas');
    if (!el) throw new Error('Canvas #gl-canvas not found');
    const rect = el.getBoundingClientRect();
    const lab = window.__SKY_LAB__;
    const rec = window.__KYOTO_GL_PROBE__?.byCanvas?.get(el) || null;
    if (!rec || !rec.gl) {
      throw new Error('WebGL2 probe record for #gl-canvas not captured');
    }
    const gl = rec.gl;
    if (gl.canvas !== el) {
      throw new Error('Captured WebGL2 context canvas does not match #gl-canvas');
    }

    const isWebGL2 =
      Boolean(rec.isWebGL2) &&
      typeof WebGL2RenderingContext !== 'undefined' &&
      gl instanceof WebGL2RenderingContext;
    if (!isWebGL2) {
      throw new Error('Captured #gl-canvas context is not a WebGL2RenderingContext');
    }
    const preserveDrawingBuffer = Boolean(gl.getContextAttributes?.()?.preserveDrawingBuffer);
    const drawW = gl.drawingBufferWidth;
    const drawH = gl.drawingBufferHeight;
    if (drawW <= 0 || drawH <= 0) {
      throw new Error(`Invalid WebGL2 drawingBuffer dimensions: ${drawW}x${drawH}`);
    }

    const prevReadFb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    const pixels = new Uint8Array(drawW * drawH * 4);
    try {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.readPixels(0, 0, drawW, drawH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prevReadFb);
    }

    const sampleW = 360;
    const sampleH = 225;
    const total = sampleW * sampleH;
    let nonClear = 0;
    let bright = 0;
    let lumaSum = 0;
    const buckets = new Set();

    for (let sy = 0; sy < sampleH; sy += 1) {
      const py = Math.min(drawH - 1, Math.floor(((sy + 0.5) * drawH) / sampleH));
      const rowOffset = py * drawW;
      for (let sx = 0; sx < sampleW; sx += 1) {
        const px = Math.min(drawW - 1, Math.floor(((sx + 0.5) * drawW) / sampleW));
        const idx = (rowOffset + px) * 4;
        const r = pixels[idx];
        const g = pixels[idx + 1];
        const b = pixels[idx + 2];
        const a = pixels[idx + 3];
        if (a > 0 && r + g + b > 15) nonClear += 1;
        if (a > 0 && Math.max(r, g, b) > 60) bright += 1;
        lumaSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
        buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
      }
    }

    return {
      cssWidth: Math.round(rect.width),
      cssHeight: Math.round(rect.height),
      bufferWidth: el.width,
      bufferHeight: el.height,
      drawingBufferWidth: drawW,
      drawingBufferHeight: drawH,
      contextType: rec.contextType ?? null,
      isWebGL2,
      preserveDrawingBuffer,
      glDrawCalls: rec.drawCalls,
      rendererRenderCalls: lab?._renderer?.info?.render?.calls ?? null,
      pixelSource: 'webgl2-readPixels',
      nonClearRatio: Number((nonClear / total).toFixed(4)),
      brightRatio: Number((bright / total).toFixed(4)),
      meanLuma: Number((lumaSum / total).toFixed(2)),
      colorBuckets: buckets.size,
    };
  });
}

async function readOpeningState(page) {
  return page.evaluate(() => {
    const L = window.__SKY_LAB__;
    const s = L.camCtrl.state;
    const r = (v, d = 3) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)) : null);
    const txt = (id) => {
      const el = document.getElementById(id);
      return el ? (el.innerText || '').replace(/\s+/g, ' ').trim() : null;
    };
    const zoneBar = document.getElementById('zone-bar');
    const fractalStage = document.getElementById('fractal-stage');
    return {
      camera: {
        pivot: [r(s.pivot.x), r(s.pivot.y), r(s.pivot.z)],
        tPivot: [r(s.tPivot.x), r(s.tPivot.y), r(s.tPivot.z)],
        dist: r(s.dist),
        tDist: r(s.tDist),
        yaw: r(s.yaw, 4),
        tYaw: r(s.tYaw, 4),
        pitch: r(s.pitch, 4),
        tPitch: r(s.tPitch, 4),
        fov: r(L.camera.fov, 2),
        eye: [r(L.camera.position.x), r(L.camera.position.y), r(L.camera.position.z)],
      },
      zone: {
        activeZone: L.appState.activeZone,
        zoneOrder: L.appState.zoneOrder,
        altitudeTier: L.appState.altitudeTier,
        order: L.params.order,
        lens: L.params.lens,
        zoneBarHidden: Boolean(zoneBar?.classList.contains('is-hidden')),
        fractalHidden: Boolean(fractalStage?.classList.contains('is-hidden')),
        fractalOpen: Boolean(L.fractal?.isOpen?.()),
        dockScale: txt('dock-scale'),
        dockCorpus: txt('dock-corpus'),
      },
      realms: {
        count: L.realmRecords.length,
        list: L.realmRecords.map((rm) => ({
          i: rm.i,
          mark: rm.mark,
          name: rm.name,
        })),
        constellationCount: L.constRecords.length,
        signTargetCount: L.city.signTargets.length,
      },
      corpus: {
        kanjiCount: L.starRecords.length,
        wordCount: L.wordRows.length,
        constellationCount: L.constRecords.length,
        grammarCount: L.grammarList.length,
        partCount: L.partIdxByChar.size,
      },
    };
  });
}

async function awaitWithTimeout(promise, ms) {
  if (ms <= 0) return;
  let timerId;
  try {
    await Promise.race([
      promise,
      new Promise((resolveTimer) => {
        timerId = setTimeout(resolveTimer, ms);
      }),
    ]);
  } finally {
    clearTimeout(timerId);
  }
}

async function waitForBootPayloads(page, bootPayloads, pendingReads, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    if (pendingReads.length > 0) {
      await awaitWithTimeout(Promise.allSettled([...pendingReads]), remaining);
    }
    if (bootPayloads.near.loaded && bootPayloads.iji.loaded) {
      return;
    }
    const stepMs = Math.min(100, Math.max(0, deadline - Date.now()));
    if (stepMs <= 0) break;
    await page.waitForTimeout(stepMs);
  }
  const finalRemaining = deadline - Date.now();
  if (pendingReads.length > 0 && finalRemaining > 0) {
    await awaitWithTimeout(Promise.allSettled([...pendingReads]), finalRemaining);
  }
}

async function readNearAndIjiCoverage(page, bootPayloads) {
  const nearObj = bootPayloads.near.loaded ? bootPayloads.near.data : null;
  const ijiObj = bootPayloads.iji.loaded ? bootPayloads.iji.data : null;

  const nearWordKeys = Object.keys(nearObj?.words || {});
  const nearKanjiKeys = Object.keys(nearObj?.kanji || {});
  const ijiWordKeys = Object.keys(ijiObj?.words || {});

  const coverage = await page.evaluate(
    ({ nearWords, nearKanji, ijiWords }) => {
      const L = window.__SKY_LAB__;
      let nearWordsInCorpus = 0;
      for (const w of nearWords) {
        if (L.wordByText.has(w)) nearWordsInCorpus += 1;
      }
      let nearKanjiInCorpus = 0;
      for (const ch of nearKanji) {
        if (L.kanjiByChar.has(ch)) nearKanjiInCorpus += 1;
      }
      let ijiWordsInCorpus = 0;
      for (const w of ijiWords) {
        if (L.wordByText.has(w)) ijiWordsInCorpus += 1;
      }
      return { nearWordsInCorpus, nearKanjiInCorpus, ijiWordsInCorpus };
    },
    { nearWords: nearWordKeys, nearKanji: nearKanjiKeys, ijiWords: ijiWordKeys },
  );

  return {
    nearJson: {
      loaded: bootPayloads.near.loaded,
      loadedDuringBoot: bootPayloads.near.loaded,
      wordEntries: nearWordKeys.length,
      kanjiEntries: nearKanjiKeys.length,
      wordsInCorpus: coverage.nearWordsInCorpus,
      kanjiInCorpus: coverage.nearKanjiInCorpus,
    },
    ijiDokun: {
      loaded: bootPayloads.iji.loaded,
      loadedDuringBoot: bootPayloads.iji.loaded,
      wordEntries: ijiWordKeys.length,
      wordsInCorpus: coverage.ijiWordsInCorpus,
    },
    nearWordSet: new Set(nearWordKeys),
  };
}

async function scanVisibleOpeningSigns(page) {
  return page.evaluate(() => {
    const L = window.__SKY_LAB__;
    const regSet = new Set(
      L.city.signTargets
        .filter((s) => s.text && s.text !== '電車' && L.wordByText.has(s.text))
        .map((s) => s.text),
    );
    const found = new Map();
    for (let y = 72; y <= 864; y += 12) {
      for (let x = 24; x <= 1416; x += 12) {
        let hit;
        try {
          hit = L._api.textAt(x, y);
        } catch {
          hit = null;
        }
        if (!hit || !hit.text || !regSet.has(hit.text)) continue;
        let entry = found.get(hit.text);
        if (!entry) {
          entry = { text: hit.text, pts: [], sumX: 0, sumY: 0 };
          found.set(hit.text, entry);
        }
        entry.pts.push([x, y]);
        entry.sumX += x;
        entry.sumY += y;
      }
    }
    return [...found.values()]
      .map((entry) => {
        const cx = entry.sumX / entry.pts.length;
        const cy = entry.sumY / entry.pts.length;
        let best = entry.pts[0];
        let bestDist = Infinity;
        for (const pt of entry.pts) {
          const d = (pt[0] - cx) ** 2 + (pt[1] - cy) ** 2;
          if (d < bestDist) {
            bestDist = d;
            best = pt;
          }
        }
        return {
          text: entry.text,
          x: best[0],
          y: best[1],
          points: entry.pts.length,
        };
      })
      .sort((a, b) => b.points - a.points || a.text.localeCompare(b.text));
  });
}

async function readFractalBeat1(page) {
  return page.evaluate(() => {
    const L = window.__SKY_LAB__;
    const cur = L.fractal?.getCurrent?.() || null;
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const trailSteps = [...document.querySelectorAll('#fractal-trail .ft-step')].map((el) =>
      norm(el.innerText),
    );
    const lexColumns = [...document.querySelectorAll('.fw-lex-shelf .fw-lex-col')].map((col) => ({
      headerJa: norm(col.querySelector('.fw-lex-ja')?.innerText),
      headerEn: norm(col.querySelector('.fw-lex-en')?.innerText),
      items: [...col.querySelectorAll('.fw-lex-item')].map((btn) => ({
        kind: btn.dataset.lexKind || null,
        text: norm(btn.querySelector('.fw-lex-glyph')?.innerText),
        reading: norm(btn.querySelector('.fw-lex-rd')?.innerText),
      })),
    }));
    const neighbourCount = lexColumns.reduce((acc, col) => acc + col.items.length, 0);

    if (cur?.kind === 'w') {
      const centre = document.querySelector('.fw-centre-word');
      const kanjiHubs = [...document.querySelectorAll('.fw-fork-hub')].map((hub) => ({
        meaning: norm(hub.querySelector('.fw-hub-mean')?.innerText),
        reading: norm(hub.querySelector('.fw-hub-rd')?.innerText),
      }));
      const charBtns = [...document.querySelectorAll('.fw-centre-word .fw-word-char[data-open-k]')].map(
        (btn) => ({
          ch: norm(btn.innerText),
          ki: Number(btn.dataset.openK),
        }),
      );
      return {
        isOpen: Boolean(L.fractal?.isOpen?.()),
        kind: cur.kind,
        id: cur.id,
        wordText: norm(centre?.querySelector('.fw-big-word')?.innerText),
        reading: norm(centre?.querySelector('.fw-furi')?.innerText),
        meaning: norm(centre?.querySelector('.fw-gloss')?.innerText),
        kanjiHubCount: kanjiHubs.length,
        kanjiHubs,
        charButtons: charBtns,
        neighbourCount,
        lexColumns,
        trailSteps,
      };
    }

    if (cur?.kind === 'k') {
      const centre = document.querySelector('.fw-centre-kanji');
      const sr = L.starRecords[cur.id];
      return {
        isOpen: Boolean(L.fractal?.isOpen?.()),
        kind: cur.kind,
        id: cur.id,
        kanjiChar: sr?.ch || null,
        reading: norm(centre?.querySelector('.fw-k-rd')?.innerText),
        meaning: norm(centre?.querySelector('.fw-k-mean')?.innerText),
        strokes: sr?.strokes ?? null,
        wordCount: sr?.words?.length ?? 0,
        neighbourCount,
        lexColumns,
        trailSteps,
      };
    }

    return {
      isOpen: Boolean(L.fractal?.isOpen?.()),
      kind: cur?.kind ?? null,
      id: cur?.id ?? null,
      neighbourCount,
      lexColumns,
      trailSteps,
    };
  });
}

async function captureFacts(opts, expectedBaseline = null) {
  const targetUrl = new URL(opts.route, opts.base).href;
  const baseOrigin = new URL(opts.base).origin;

  const browser = await chromium.launch({
    headless: true,
    args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });

  const pageErrors = [];
  const consoleErrors = [];
  const bootPayloads = {
    near: { loaded: false, status: null, url: null, data: null },
    iji: { loaded: false, status: null, url: null, data: null },
  };
  const pendingPayloadReads = [];

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
    });
    await silenceBrowserAudio(context);
    await installWebGL2Probe(context);
    await context.route('**/*', (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith('blob:') || reqUrl.startsWith('data:')) {
        return route.continue();
      }
      const parsed = new URL(reqUrl);
      if (parsed.origin === baseOrigin) {
        return route.continue();
      }
      if (parsed.hostname === 'fonts.googleapis.com' || parsed.hostname === 'fonts.gstatic.com') {
        return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      }
      return route.abort();
    });

    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('response', (resp) => {
      let pathname;
      try {
        pathname = new URL(resp.url()).pathname;
      } catch {
        return;
      }
      const key = pathname.endsWith('/near.json')
        ? 'near'
        : pathname.endsWith('/iji-dokun-in-the-sky.json')
          ? 'iji'
          : null;
      if (!key) return;
      const task = (async () => {
        const status = resp.status();
        bootPayloads[key].status = status;
        bootPayloads[key].url = resp.url();
        if (status !== 200) return;
        const json = await resp.json();
        bootPayloads[key].data = json;
        bootPayloads[key].loaded = true;
      })().catch((err) => {
        bootPayloads[key].error = String(err);
      });
      pendingPayloadReads.push(task);
    });

    await page.goto(targetUrl, { waitUntil: 'load', timeout: 30_000 });
    await page.waitForFunction(
      () =>
        Boolean(
          window.__SKY_LAB__ &&
            window.__SKY_LAB__._api?.ok &&
            window.__SKY_LAB__.starRecords?.length > 0 &&
            window.__SKY_LAB__.city?.signTargets?.length > 0,
        ),
      null,
      { timeout: 30_000 },
    );
    await waitForBootPayloads(page, bootPayloads, pendingPayloadReads, 10_000);
    await waitAnimationFrames(page, 20);
    await page.waitForTimeout(1200);

    const opening = await readOpeningState(page);
    const canvas = await analyzeWebGL2Canvas(page);
    const coverage = await readNearAndIjiCoverage(page, bootPayloads);

    const visibleSigns = await scanVisibleOpeningSigns(page);
    if (!visibleSigns.length) {
      throw new Error('No clickable Kyoto shop signs answered textAt() at opening view');
    }

    const desiredSignText = expectedBaseline?.interactive?.wordSplit?.signText || null;
    let chosenSign = null;
    if (desiredSignText) {
      chosenSign = visibleSigns.find((s) => s.text === desiredSignText) || null;
      if (!chosenSign) {
        throw new Error(
          `Expected opening shop sign "${desiredSignText}" not found among visible signs: ${visibleSigns.map((s) => s.text).join(', ')}`,
        );
      }
    } else {
      chosenSign =
        visibleSigns.find((s) => coverage.nearWordSet.has(s.text)) || visibleSigns[0];
    }

    await page.mouse.move(chosenSign.x, chosenSign.y, { steps: 5 });
    await page.waitForTimeout(250);
    await page.mouse.click(chosenSign.x, chosenSign.y);
    await page.waitForFunction(
      () =>
        Boolean(
          window.__SKY_LAB__?.fractal?.isOpen?.() &&
            document.querySelector('.fw-centre-word'),
        ),
      null,
      { timeout: 10_000 },
    );
    await page.waitForTimeout(700);
    const wordBeat1 = await readFractalBeat1(page);

    let kanjiBeat1 = null;
    const kanjiBtnCount = await page.locator('.fw-centre-word .fw-word-char[data-open-k]').count();
    if (kanjiBtnCount > 0) {
      await page.locator('.fw-centre-word .fw-word-char[data-open-k]').first().click();
      await page.waitForFunction(
        () =>
          Boolean(
            window.__SKY_LAB__?.fractal?.getCurrent?.()?.kind === 'k' &&
              document.querySelector('.fw-centre-kanji'),
          ),
        null,
        { timeout: 10_000 },
      );
      await page.waitForTimeout(700);
      kanjiBeat1 = await readFractalBeat1(page);

      // First Escape steps back from Kanji Beat 1 to exact Word Beat 1
      await page.keyboard.press('Escape');
      await page.waitForFunction(
        (expectedWordId) => {
          const cur = window.__SKY_LAB__?.fractal?.getCurrent?.();
          return Boolean(cur && cur.kind === 'w' && cur.id === expectedWordId);
        },
        wordBeat1.id,
        { timeout: 10_000 },
      );
      await page.waitForTimeout(400);
    }

    const afterFirstEscape = await page.evaluate(() => ({
      fractalOpen: Boolean(window.__SKY_LAB__?.fractal?.isOpen?.()),
      currentKind: window.__SKY_LAB__?.fractal?.getCurrent?.()?.kind ?? null,
      currentId: window.__SKY_LAB__?.fractal?.getCurrent?.()?.id ?? null,
    }));

    // Final Escape closes Beat 1 back to opening rest pose
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () =>
        Boolean(
          !window.__SKY_LAB__?.fractal?.isOpen?.() &&
            document.getElementById('fractal-stage')?.classList.contains('is-hidden'),
        ),
      null,
      { timeout: 10_000 },
    );
    await waitAnimationFrames(page, 15);
    await page.waitForTimeout(600);

    const restAfterEscape = await readOpeningState(page);

    return {
      schemaVersion: SCHEMA_VERSION,
      baseline: 'kyoto-v14.1-hand-mends-verified',
      viewport: { ...VIEWPORT, deviceScaleFactor: DEVICE_SCALE_FACTOR },
      errors: {
        pageErrors,
        consoleErrors,
      },
      canvas,
      openingCamera: opening.camera,
      openingZone: opening.zone,
      realms: opening.realms,
      corpus: {
        ...opening.corpus,
        nearJson: coverage.nearJson,
        ijiDokun: coverage.ijiDokun,
      },
      interactive: {
        visibleOpeningSignCount: visibleSigns.length,
        visibleOpeningSigns: visibleSigns.map((s) => s.text),
        wordSplit: {
          signText: chosenSign.text,
          kind: wordBeat1.kind,
          id: wordBeat1.id,
          wordText: wordBeat1.wordText,
          reading: wordBeat1.reading,
          meaning: wordBeat1.meaning,
          kanjiHubCount: wordBeat1.kanjiHubCount,
          neighbourCount: wordBeat1.neighbourCount,
          neighbourGlyphs: wordBeat1.lexColumns.flatMap((c) => c.items.map((it) => it.text)),
          neighbourColumns: wordBeat1.lexColumns.map((c) => ({
            headerJa: c.headerJa,
            headerEn: c.headerEn,
            count: c.items.length,
          })),
          trailSteps: wordBeat1.trailSteps,
        },
        kanjiSplit: kanjiBeat1
          ? {
              kind: kanjiBeat1.kind,
              id: kanjiBeat1.id,
              kanjiChar: kanjiBeat1.kanjiChar,
              reading: kanjiBeat1.reading,
              meaning: kanjiBeat1.meaning,
              strokes: kanjiBeat1.strokes,
              wordCount: kanjiBeat1.wordCount,
              neighbourCount: kanjiBeat1.neighbourCount,
              neighbourGlyphs: kanjiBeat1.lexColumns.flatMap((c) =>
                c.items.map((it) => it.text),
              ),
              neighbourColumns: kanjiBeat1.lexColumns.map((c) => ({
                headerJa: c.headerJa,
                headerEn: c.headerEn,
                count: c.items.length,
              })),
              trailSteps: kanjiBeat1.trailSteps,
            }
          : null,
        afterFirstEscape,
        restAfterEscape: {
          camera: restAfterEscape.camera,
          zone: {
            activeZone: restAfterEscape.zone.activeZone,
            altitudeTier: restAfterEscape.zone.altitudeTier,
            zoneBarHidden: restAfterEscape.zone.zoneBarHidden,
            fractalHidden: restAfterEscape.zone.fractalHidden,
            fractalOpen: restAfterEscape.zone.fractalOpen,
            dockScale: restAfterEscape.zone.dockScale,
          },
          returnedToOpeningPose: cameraPoseClose(restAfterEscape.camera, opening.camera),
        },
      },
    };
  } finally {
    await browser.close();
  }
}

function runChecks(actual, expected = null) {
  const checks = [];
  const assertCheck = (name, ok, detail) => {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${JSON.stringify(detail)}`);
  };

  // 1. Viewport + zero errors
  assertCheck(
    'viewport-1440x900',
    actual.viewport.width === 1440 && actual.viewport.height === 900,
    actual.viewport,
  );
  assertCheck(
    'zero-page-errors',
    actual.errors.pageErrors.length === 0,
    actual.errors.pageErrors,
  );
  assertCheck(
    'zero-console-errors',
    actual.errors.consoleErrors.length === 0,
    actual.errors.consoleErrors,
  );

  // 2. Live WebGL2 canvas dimensions, draw calls, and framebuffer pixels (zero DOM overlay contamination)
  const c = actual.canvas;
  const expectedBufW = VIEWPORT.width * DEVICE_SCALE_FACTOR;
  const expectedBufH = VIEWPORT.height * DEVICE_SCALE_FACTOR;
  assertCheck(
    'canvas-webgl2-context-and-draws',
    c.isWebGL2 === true &&
      c.preserveDrawingBuffer === true &&
      c.pixelSource === 'webgl2-readPixels' &&
      c.cssWidth === VIEWPORT.width &&
      c.cssHeight === VIEWPORT.height &&
      c.bufferWidth === expectedBufW &&
      c.bufferHeight === expectedBufH &&
      c.drawingBufferWidth === expectedBufW &&
      c.drawingBufferHeight === expectedBufH &&
      c.glDrawCalls > 0 &&
      isFiniteNum(c.rendererRenderCalls) &&
      c.rendererRenderCalls > 0,
    {
      isWebGL2: c.isWebGL2,
      contextType: c.contextType,
      preserveDrawingBuffer: c.preserveDrawingBuffer,
      css: [c.cssWidth, c.cssHeight],
      buffer: [c.bufferWidth, c.bufferHeight],
      drawingBuffer: [c.drawingBufferWidth, c.drawingBufferHeight],
      glDrawCalls: c.glDrawCalls,
      rendererRenderCalls: c.rendererRenderCalls,
      pixelSource: c.pixelSource,
    },
  );
  assertCheck(
    'canvas-webgl2-non-clear-pixels',
    c.nonClearRatio >= CANVAS_THRESHOLDS.minNonClearRatio &&
      c.brightRatio >= CANVAS_THRESHOLDS.minBrightRatio &&
      c.meanLuma >= CANVAS_THRESHOLDS.minMeanLuma &&
      c.colorBuckets >= CANVAS_THRESHOLDS.minColorBuckets,
    {
      pixelSource: c.pixelSource,
      nonClearRatio: c.nonClearRatio,
      brightRatio: c.brightRatio,
      meanLuma: c.meanLuma,
      colorBuckets: c.colorBuckets,
      thresholds: CANVAS_THRESHOLDS,
    },
  );

  // 3. Corpus liveness & genuine app-initiated boot load invariants
  assertCheck(
    'corpus-boot-loaded-nonempty',
    actual.corpus.kanjiCount > 0 &&
      actual.corpus.wordCount > 0 &&
      actual.corpus.nearJson.loaded === true &&
      actual.corpus.nearJson.loadedDuringBoot === true &&
      actual.corpus.nearJson.wordsInCorpus > 0 &&
      actual.corpus.nearJson.kanjiInCorpus > 0 &&
      actual.corpus.ijiDokun.loaded === true &&
      actual.corpus.ijiDokun.loadedDuringBoot === true &&
      actual.corpus.ijiDokun.wordsInCorpus > 0,
    actual.corpus,
  );

  // 4. Interactive opening check invariants
  const ws = actual.interactive.wordSplit;
  const ks = actual.interactive.kanjiSplit;
  assertCheck(
    'interactive-word-beat1',
    ws.kind === 'w' &&
      isFiniteNum(ws.id) &&
      Boolean(ws.wordText) &&
      Boolean(ws.reading) &&
      Boolean(ws.meaning) &&
      ws.kanjiHubCount >= 1 &&
      ws.neighbourCount >= 1,
    {
      signText: ws.signText,
      id: ws.id,
      reading: ws.reading,
      meaning: ws.meaning,
      kanjiHubCount: ws.kanjiHubCount,
      neighbourCount: ws.neighbourCount,
    },
  );
  assertCheck(
    'interactive-kanji-beat1',
    Boolean(ks) &&
      ks.kind === 'k' &&
      isFiniteNum(ks.id) &&
      Boolean(ks.kanjiChar) &&
      Boolean(ks.reading) &&
      Boolean(ks.meaning) &&
      ks.neighbourCount >= 1,
    ks
      ? {
          kanjiChar: ks.kanjiChar,
          id: ks.id,
          reading: ks.reading,
          meaning: ks.meaning,
          neighbourCount: ks.neighbourCount,
        }
      : null,
  );
  assertCheck(
    'interactive-escape-to-rest',
    actual.interactive.afterFirstEscape.fractalOpen === true &&
      actual.interactive.afterFirstEscape.currentKind === 'w' &&
      actual.interactive.afterFirstEscape.currentId === ws.id &&
      actual.interactive.restAfterEscape.zone.fractalOpen === false &&
      actual.interactive.restAfterEscape.zone.fractalHidden === true &&
      actual.interactive.restAfterEscape.zone.activeZone === -1 &&
      actual.interactive.restAfterEscape.zone.altitudeTier === 'street' &&
      actual.interactive.restAfterEscape.returnedToOpeningPose === true &&
      cameraPoseClose(actual.interactive.restAfterEscape.camera, actual.openingCamera),
    {
      expectedWordId: ws.id,
      afterFirstEscape: actual.interactive.afterFirstEscape,
      restZone: actual.interactive.restAfterEscape.zone,
      returnedToOpeningPose: actual.interactive.restAfterEscape.returnedToOpeningPose,
    },
  );

  // 5. Baseline comparison when `--against` is provided
  if (expected) {
    assertCheck(
      'baseline-opening-camera-pose',
      cameraPoseClose(actual.openingCamera, expected.openingCamera),
      { actual: actual.openingCamera, expected: expected.openingCamera },
    );

    assertCheck(
      'baseline-opening-zone',
      JSON.stringify(actual.openingZone) === JSON.stringify(expected.openingZone),
      { actual: actual.openingZone, expected: expected.openingZone },
    );

    assertCheck(
      'baseline-realms',
      JSON.stringify(actual.realms) === JSON.stringify(expected.realms),
      {
        actualCount: actual.realms.count,
        expectedCount: expected.realms.count,
        constellations: [actual.realms.constellationCount, expected.realms.constellationCount],
        signs: [actual.realms.signTargetCount, expected.realms.signTargetCount],
      },
    );

    assertCheck(
      'baseline-corpus-counts',
      actual.corpus.kanjiCount === expected.corpus.kanjiCount &&
        actual.corpus.wordCount === expected.corpus.wordCount &&
        actual.corpus.constellationCount === expected.corpus.constellationCount &&
        actual.corpus.grammarCount === expected.corpus.grammarCount &&
        actual.corpus.partCount === expected.corpus.partCount &&
        actual.corpus.nearJson.loaded === expected.corpus.nearJson.loaded &&
        actual.corpus.nearJson.loadedDuringBoot === expected.corpus.nearJson.loadedDuringBoot &&
        actual.corpus.nearJson.wordEntries === expected.corpus.nearJson.wordEntries &&
        actual.corpus.nearJson.kanjiEntries === expected.corpus.nearJson.kanjiEntries &&
        actual.corpus.nearJson.wordsInCorpus === expected.corpus.nearJson.wordsInCorpus &&
        actual.corpus.nearJson.kanjiInCorpus === expected.corpus.nearJson.kanjiInCorpus &&
        actual.corpus.ijiDokun.loaded === expected.corpus.ijiDokun.loaded &&
        actual.corpus.ijiDokun.loadedDuringBoot === expected.corpus.ijiDokun.loadedDuringBoot &&
        actual.corpus.ijiDokun.wordEntries === expected.corpus.ijiDokun.wordEntries &&
        actual.corpus.ijiDokun.wordsInCorpus === expected.corpus.ijiDokun.wordsInCorpus,
      { actual: actual.corpus, expected: expected.corpus },
    );

    assertCheck(
      'baseline-interactive-word-split',
      JSON.stringify(actual.interactive.wordSplit) ===
        JSON.stringify(expected.interactive.wordSplit),
      {
        actual: actual.interactive.wordSplit,
        expected: expected.interactive.wordSplit,
      },
    );

    assertCheck(
      'baseline-interactive-kanji-split',
      JSON.stringify(actual.interactive.kanjiSplit) ===
        JSON.stringify(expected.interactive.kanjiSplit),
      {
        actual: actual.interactive.kanjiSplit,
        expected: expected.interactive.kanjiSplit,
      },
    );

    assertCheck(
      'baseline-rest-camera-pose',
      actual.interactive.afterFirstEscape.fractalOpen ===
        expected.interactive.afterFirstEscape.fractalOpen &&
        actual.interactive.afterFirstEscape.currentKind ===
          expected.interactive.afterFirstEscape.currentKind &&
        actual.interactive.afterFirstEscape.currentId ===
          expected.interactive.afterFirstEscape.currentId &&
        cameraPoseClose(
          actual.interactive.restAfterEscape.camera,
          expected.interactive.restAfterEscape.camera,
        ) &&
        JSON.stringify(actual.interactive.restAfterEscape.zone) ===
          JSON.stringify(expected.interactive.restAfterEscape.zone),
      {
        actual: {
          afterFirstEscape: actual.interactive.afterFirstEscape,
          restAfterEscape: actual.interactive.restAfterEscape,
        },
        expected: {
          afterFirstEscape: expected.interactive.afterFirstEscape,
          restAfterEscape: expected.interactive.restAfterEscape,
        },
      },
    );
  }

  const passed = checks.filter((ck) => ck.ok).length;
  console.log(`${passed} of ${checks.length} checks pass`);
  return passed === checks.length;
}

async function main() {
  let opts;
  let expected = null;
  try {
    opts = parseArgs(process.argv.slice(2));
    if (opts.against) {
      expected = loadAndValidateBaseline(opts.against);
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    console.error(
      'Usage: verify-kyoto-opening-facts.mjs --base <url> [--path <route>] [--record --out <file> | --against <file>]',
    );
    process.exit(2);
  }

  const facts = await captureFacts(opts, expected);
  const ok = runChecks(facts, expected);

  if (opts.record) {
    if (!ok) {
      console.error('Refusing to write baseline because opening self-invariants failed.');
      process.exit(1);
    }
    const outPath = resolve(opts.out);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(facts, null, 2)}\n`, 'utf8');
    console.log(`Recorded Kyoto v14.1 opening facts baseline -> ${outPath}`);
  }

  if (!ok) {
    process.exit(1);
  }
}

await main();
