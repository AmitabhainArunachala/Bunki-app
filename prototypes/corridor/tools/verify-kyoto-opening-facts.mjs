#!/usr/bin/env node
/**
 * Canonical Kyoto v14.1 opening facts recorder & verifier.
 *
 * Unlike `gold.mjs` (which tests `star7`), this harness records (`--record --out <file>`)
 * and verifies (`--against <file>`) the canonical Kyoto Night Alley -> Amanogawa Cosmos
 * v14.1 opening invariants against any served URL (`--base <url>`):
 *   1. Opening viewport (1440x900), zero page errors, zero console errors
 *   2. WebGL canvas rendered with non-clear pixels (not solid black / empty)
 *   3. Opening camera pose, zone, altitude tier, and 8-realm facts from `window.__SKY_LAB__`
 *   4. Loaded corpus facts (kanji, words, constellations, grammar, `near.json`, `iji-dokun`)
 *   5. Interactive opening flow: click a visible shop sign -> Word Beat 1 split ->
 *      constituent Kanji Beat 1 split (non-empty reading, meaning, lexical neighbours) ->
 *      Escape back to opening rest pose cleanly.
 *
 * Usage:
 *   node prototypes/corridor/tools/verify-kyoto-opening-facts.mjs --base http://127.0.0.1:19741/ --record --out prototypes/corridor/tools/kyoto-v14.1-opening-facts.json
 *   node prototypes/corridor/tools/verify-kyoto-opening-facts.mjs --base http://127.0.0.1:19741/ --against prototypes/corridor/tools/kyoto-v14.1-opening-facts.json
 */
/* global console, document, fetch, Image, process, requestAnimationFrame, window */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { URL } from 'node:url';
import { chromium } from 'playwright-core';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';

const VIEWPORT = Object.freeze({ width: 1440, height: 900 });
const DEVICE_SCALE_FACTOR = 2;

const CANVAS_THRESHOLDS = Object.freeze({
  minNonClearRatio: 0.25,
  minBrightRatio: 0.01,
  minMeanLuma: 5.0,
  minColorBuckets: 24,
});

function parseArgs(argv) {
  const opts = {
    base: 'http://127.0.0.1:19741/',
    route: '/',
    record: false,
    out: null,
    against: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base') {
      opts.base = argv[++i];
    } else if (arg === '--path') {
      opts.route = argv[++i];
    } else if (arg === '--record') {
      opts.record = true;
    } else if (arg === '--out') {
      opts.out = argv[++i];
    } else if (arg === '--against') {
      opts.against = argv[++i];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!opts.base) {
    throw new Error('--base <url> is required');
  }
  if (opts.record && opts.against) {
    throw new Error('Use either --record --out <file> or --against <file>, not both');
  }
  if (opts.record && !opts.out) {
    throw new Error('--out <file> is required with --record');
  }
  return opts;
}

function vecClose(actual, expected, tol = 0.05) {
  if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length) {
    return false;
  }
  return actual.every((v, i) => typeof v === 'number' && Math.abs(v - expected[i]) <= tol);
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

async function analyzeCanvasScreenshot(page) {
  const canvasBox = await page.evaluate(() => {
    const el = document.getElementById('gl-canvas');
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const lab = window.__SKY_LAB__;
    return {
      cssWidth: Math.round(rect.width),
      cssHeight: Math.round(rect.height),
      bufferWidth: el.width,
      bufferHeight: el.height,
      renderCalls: lab?._renderer?.info?.render?.calls ?? null,
    };
  });
  if (!canvasBox) {
    throw new Error('Canvas #gl-canvas not found');
  }
  const pngBuffer = await page.locator('#gl-canvas').screenshot({ type: 'png' });
  const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
  const pixelStats = await page.evaluate(
    (src) =>
      new Promise((resolveStats, rejectStats) => {
        const img = new Image();
        img.onload = () => {
          const sampleW = 360;
          const sampleH = 225;
          const cv = document.createElement('canvas');
          cv.width = sampleW;
          cv.height = sampleH;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, sampleW, sampleH);
          const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
          const total = sampleW * sampleH;
          let nonClear = 0;
          let bright = 0;
          let lumaSum = 0;
          const buckets = new Set();
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];
            if (a > 0 && r + g + b > 15) nonClear += 1;
            if (a > 0 && Math.max(r, g, b) > 60) bright += 1;
            lumaSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
            buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
          }
          resolveStats({
            screenshotWidth: img.naturalWidth,
            screenshotHeight: img.naturalHeight,
            nonClearRatio: Number((nonClear / total).toFixed(4)),
            brightRatio: Number((bright / total).toFixed(4)),
            meanLuma: Number((lumaSum / total).toFixed(2)),
            colorBuckets: buckets.size,
          });
        };
        img.onerror = () => rejectStats(new Error('Failed to decode canvas PNG screenshot'));
        img.src = src;
      }),
    dataUrl,
  );
  return { ...canvasBox, ...pixelStats };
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

async function readNearAndIjiCoverage(page, networkPayloads) {
  let nearObj = networkPayloads.near;
  let ijiObj = networkPayloads.iji;
  let nearLoadedFromNetwork = Boolean(nearObj);
  let ijiLoadedFromNetwork = Boolean(ijiObj);

  if (!nearObj || !ijiObj) {
    const fetched = await page.evaluate(async () => {
      const getJson = async (path) => {
        try {
          const resp = await fetch(path);
          return resp.ok ? await resp.json() : null;
        } catch {
          return null;
        }
      };
      return {
        near: await getJson('/data/near.json'),
        iji: await getJson('/data/iji-dokun-in-the-sky.json'),
      };
    });
    if (!nearObj && fetched.near) nearObj = fetched.near;
    if (!ijiObj && fetched.iji) ijiObj = fetched.iji;
  }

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
      loaded: Boolean(nearObj),
      loadedDuringBoot: nearLoadedFromNetwork,
      wordEntries: nearWordKeys.length,
      kanjiEntries: nearKanjiKeys.length,
      wordsInCorpus: coverage.nearWordsInCorpus,
      kanjiInCorpus: coverage.nearKanjiInCorpus,
    },
    ijiDokun: {
      loaded: Boolean(ijiObj),
      loadedDuringBoot: ijiLoadedFromNetwork,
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
  const networkPayloads = { near: null, iji: null };

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
    });
    await silenceBrowserAudio(context);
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
    page.on('response', async (resp) => {
      try {
        if (resp.status() !== 200) return;
        const pathname = new URL(resp.url()).pathname;
        if (pathname.endsWith('/near.json')) {
          networkPayloads.near = await resp.json();
        } else if (pathname.endsWith('/iji-dokun-in-the-sky.json')) {
          networkPayloads.iji = await resp.json();
        }
      } catch {
        // Ignore non-JSON or closed-page response reads
      }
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
    await waitAnimationFrames(page, 20);
    await page.waitForTimeout(1200);

    const opening = await readOpeningState(page);
    const canvas = await analyzeCanvasScreenshot(page);
    const coverage = await readNearAndIjiCoverage(page, networkPayloads);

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

      // First Escape steps back from Kanji Beat 1 to Word Beat 1
      await page.keyboard.press('Escape');
      await page.waitForFunction(
        () => window.__SKY_LAB__?.fractal?.getCurrent?.()?.kind === 'w',
        null,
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
      schemaVersion: 1,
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
          returnedToOpeningPose:
            vecClose(restAfterEscape.camera.pivot, opening.camera.pivot, 0.05) &&
            Math.abs(restAfterEscape.camera.dist - opening.camera.dist) <= 0.1 &&
            Math.abs(restAfterEscape.camera.yaw - opening.camera.yaw) <= 0.01 &&
            Math.abs(restAfterEscape.camera.pitch - opening.camera.pitch) <= 0.01,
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

  // 2. Canvas rendered with non-clear pixels
  const c = actual.canvas;
  assertCheck(
    'canvas-dimensions',
    c.cssWidth === 1440 && c.cssHeight === 900 && c.bufferWidth >= 1440 && c.bufferHeight >= 900,
    { css: [c.cssWidth, c.cssHeight], buffer: [c.bufferWidth, c.bufferHeight] },
  );
  assertCheck(
    'canvas-non-clear-pixels',
    c.nonClearRatio >= CANVAS_THRESHOLDS.minNonClearRatio &&
      c.brightRatio >= CANVAS_THRESHOLDS.minBrightRatio &&
      c.meanLuma >= CANVAS_THRESHOLDS.minMeanLuma &&
      c.colorBuckets >= CANVAS_THRESHOLDS.minColorBuckets,
    {
      nonClearRatio: c.nonClearRatio,
      brightRatio: c.brightRatio,
      meanLuma: c.meanLuma,
      colorBuckets: c.colorBuckets,
      thresholds: CANVAS_THRESHOLDS,
    },
  );

  // 3. Corpus liveness invariants
  assertCheck(
    'corpus-loaded-nonempty',
    actual.corpus.kanjiCount > 0 &&
      actual.corpus.wordCount > 0 &&
      actual.corpus.nearJson.loaded &&
      actual.corpus.nearJson.wordsInCorpus > 0 &&
      actual.corpus.nearJson.kanjiInCorpus > 0 &&
      actual.corpus.ijiDokun.loaded &&
      actual.corpus.ijiDokun.wordsInCorpus > 0,
    actual.corpus,
  );

  // 4. Interactive opening check invariants
  const ws = actual.interactive.wordSplit;
  const ks = actual.interactive.kanjiSplit;
  assertCheck(
    'interactive-word-beat1',
    ws.kind === 'w' &&
      Boolean(ws.wordText) &&
      Boolean(ws.reading) &&
      Boolean(ws.meaning) &&
      ws.kanjiHubCount >= 1 &&
      ws.neighbourCount >= 1,
    {
      signText: ws.signText,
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
      Boolean(ks.kanjiChar) &&
      Boolean(ks.reading) &&
      Boolean(ks.meaning) &&
      ks.neighbourCount >= 1,
    ks
      ? {
          kanjiChar: ks.kanjiChar,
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
      actual.interactive.restAfterEscape.zone.fractalOpen === false &&
      actual.interactive.restAfterEscape.zone.fractalHidden === true &&
      actual.interactive.restAfterEscape.zone.activeZone === -1 &&
      actual.interactive.restAfterEscape.returnedToOpeningPose === true,
    {
      afterFirstEscape: actual.interactive.afterFirstEscape,
      restZone: actual.interactive.restAfterEscape.zone,
      returnedToOpeningPose: actual.interactive.restAfterEscape.returnedToOpeningPose,
    },
  );

  // 5. Baseline comparison when `--against` is provided
  if (expected) {
    assertCheck(
      'baseline-opening-camera-pose',
      vecClose(actual.openingCamera.pivot, expected.openingCamera.pivot, 0.05) &&
        vecClose(actual.openingCamera.tPivot, expected.openingCamera.tPivot, 0.05) &&
        Math.abs(actual.openingCamera.dist - expected.openingCamera.dist) <= 0.1 &&
        Math.abs(actual.openingCamera.yaw - expected.openingCamera.yaw) <= 0.01 &&
        Math.abs(actual.openingCamera.pitch - expected.openingCamera.pitch) <= 0.01 &&
        Math.abs(actual.openingCamera.fov - expected.openingCamera.fov) <= 0.01 &&
        vecClose(actual.openingCamera.eye, expected.openingCamera.eye, 0.1),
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
        actual.corpus.nearJson.wordEntries === expected.corpus.nearJson.wordEntries &&
        actual.corpus.nearJson.kanjiEntries === expected.corpus.nearJson.kanjiEntries &&
        actual.corpus.nearJson.wordsInCorpus === expected.corpus.nearJson.wordsInCorpus &&
        actual.corpus.nearJson.kanjiInCorpus === expected.corpus.nearJson.kanjiInCorpus &&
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
      vecClose(
        actual.interactive.restAfterEscape.camera.pivot,
        expected.interactive.restAfterEscape.camera.pivot,
        0.05,
      ) &&
        Math.abs(
          actual.interactive.restAfterEscape.camera.dist -
            expected.interactive.restAfterEscape.camera.dist,
        ) <= 0.1 &&
        JSON.stringify(actual.interactive.restAfterEscape.zone) ===
          JSON.stringify(expected.interactive.restAfterEscape.zone),
      {
        actual: actual.interactive.restAfterEscape,
        expected: expected.interactive.restAfterEscape,
      },
    );
  }

  const passed = checks.filter((ck) => ck.ok).length;
  console.log(`${passed} of ${checks.length} checks pass`);
  return passed === checks.length;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    console.error(
      'Usage: verify-kyoto-opening-facts.mjs --base <url> [--path <route>] [--record --out <file> | --against <file>]',
    );
    process.exit(2);
  }

  const expected = opts.against ? JSON.parse(readFileSync(resolve(opts.against), 'utf8')) : null;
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
