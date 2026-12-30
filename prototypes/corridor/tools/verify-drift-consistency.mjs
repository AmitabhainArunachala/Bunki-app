/**
 * The Drift interaction-consistency sweep — the charter's instrument.
 * (docs/prompts/DRIFT_CONSISTENCY_CHARTER_2026-08-08.md)
 *
 * Drives the FUSED app with real CDP touch at 390×844 and runs a gesture
 * battery against a stratified sample of words, recording expected vs
 * observed for every case, classifying each into the charter's outcome
 * taxonomy, and screenshotting every divergence. The report is JSON; the
 * console prints the cluster table the fix phase works from.
 *
 * Usage:
 *   node verify-drift-consistency.mjs [--mode fast|full] [--words N]
 *     [--chain-hops N] [--fuzz-seeds N,N,N] [--fuzz-gestures N]
 *     [--soak-ms N] [--shots DIR] [--out FILE]
 *     [--scale-navigation hosted|legacy]
 *   hosted (default): surface spread enters shelf; native inverse must restore sky.
 *   legacy: camera-only pinch contract for an explicitly selected pre-G6 artifact.
 *
 * Battery per word (charter §2, v1 slice — the operator-reported cases):
 *   tap            → unfolds + blooms (C1, C2)   [kana words included]
 *   tap again      → shared stage; then page, Back → stage, Escape → bare (C1)
 *   slow drag →    → word MOVES and SURVIVES (C3) — never graded
 *   pinch over it  → constellation survives, camera zooms (C4, C5)
 *   water tap      → deliberate release works (C5)
 *   fast flick →   → grade fires (the flick IS the judgment gesture)
 *   pointercancel  → next gesture still clean (C6)
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright-core';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { evaluateAppRecord } from './record-fixture-support.mjs';
import { readAppRecordSnapshot } from './record-test-support.mjs';

const TOOL_DIR = dirname(fileURLToPath(import.meta.url));
const CORRIDOR = resolveCorridorSite();
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : fallback;
};
const numberArg = (name, fallback, { min = 0 } = {}) => {
  const value = Number(arg(name, fallback));
  if (!Number.isFinite(value) || value < min) throw new Error(`${name} must be a number >= ${min}`);
  return value;
};
const MODE = arg('--mode', 'fast');
const SCALE_NAVIGATION = arg('--scale-navigation', 'hosted');
assert(['hosted','legacy'].includes(SCALE_NAVIGATION), '--scale-navigation must be hosted or legacy');
if (!['fast', 'full'].includes(MODE)) throw new Error('--mode must be fast or full');

// `fast` is the bounded PR gate. `full` selects the binding A0 quantities,
// but the receipt below still refuses to promote obligations the instrument
// does not yet encode (notably the complete node × gesture × state matrix and
// randomized fuzz). A selected mode is never itself evidence.
const N_WORDS = numberArg('--words', MODE === 'full' ? 200 : 3, { min: 1 });
const CHAIN_HOPS = numberArg('--chain-hops', MODE === 'full' ? 25 : 3, { min: 1 });
const SOAK_MS = numberArg('--soak-ms', MODE === 'full' ? 300_000 : 0);
const FUZZ_GESTURES = numberArg('--fuzz-gestures', MODE === 'full' ? 400 : 12);
const FUZZ_SEEDS = String(arg('--fuzz-seeds', MODE === 'full' ? '1729,2718,3141' : '1729'))
  .split(',')
  .filter(Boolean)
  .map((seed) => Number(seed));
if (FUZZ_SEEDS.some((seed) => !Number.isSafeInteger(seed))) throw new Error('--fuzz-seeds must be comma-separated integers');
const SHOTS = resolve(arg('--shots', join(resolveCorridorEvidence(), 'screenshots')));
const OUT = resolve(arg('--out', join(resolveCorridorEvidence(), 'drift-consistency-report.json')));
mkdirSync(SHOTS, { recursive: true });
mkdirSync(dirname(OUT), { recursive: true });

const startedAt = new Date().toISOString();
const sourceSha256 = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex');
const cases = [];
const pageErrors = [];
let currentTheme = '北斎';
let fatalError = null;
let matrixWordsTested = 0;
let chainCompleted = 0;
const chainStrata = new Set();
let strataProbe = { status: 'not-run' };
let soakProbe = { status: SOAK_MS ? 'pending' : 'not-run', durationMs: SOAK_MS };
const fuzzCompleted = new Map(FUZZ_SEEDS.map((seed) => [seed, 0]));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};
const server = createServer((q, r) => {
  const p = decodeURIComponent((q.url ?? '/').split('?')[0]);
  const f = resolve(CORRIDOR, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (!f.startsWith(CORRIDOR) || !existsSync(f)) {
    r.writeHead(404);
    r.end();
    return;
  }
  r.writeHead(200, { 'cache-control': 'no-store', 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
  r.end(readFileSync(f));
});
const base = await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}`)));

let browser;
let page;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
await ctx.addInitScript(`(() => {
  const raw = new URL(location.href).searchParams.get('__fuzzSeed');
  if (raw == null) return;
  let state = (Number(raw) >>> 0) || 0x9e3779b9;
  Math.random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
})()`);
page = await ctx.newPage();
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (m) => m.type() === 'error' && pageErrors.push(m.text()));
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, radiusX: 5, radiusY: 5, force: 1 })) });
const tapAt = async (x, y) => {
  await touch('touchStart', [[x, y]]);
  await page.waitForTimeout(65);
  await touch('touchEnd', []);
};
const dragAt = async (x0, y0, x1, y1, ms, steps = 8) => {
  await touch('touchStart', [[x0, y0]]);
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(ms / steps);
    await touch('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]);
  }
  await touch('touchEnd', []);
};
const pinchAt = async (cx, cy, r0, r1, ms = 320, steps = 8) => {
  const pts = (r) => [
    [cx - r, cy],
    [cx + r, cy],
  ];
  await touch('touchStart', [pts(r0)[0]]);
  await touch('touchStart', pts(r0));
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(ms / steps);
    const r = r0 + ((r1 - r0) * i) / steps;
    await touch('touchMove', pts(r));
  }
  await touch('touchEnd', []);
};

let shotN = 0;
const file = async (word, gesture, expected, outcome, detail, extra = {}) => {
  const bad = outcome !== 'ok';
  const entry = {
    word: word.w,
    kanji: word.kanji ?? null,
    theme: currentTheme,
    gesture,
    expected,
    outcome,
    detail,
    shot: null,
    ...extra,
  };
  if (bad && shotN < 40 && page) {
    const safeGesture = gesture.replace(/[^a-z0-9-]+/gi, '-');
    entry.shot = `case-${String(++shotN).padStart(2, '0')}-${safeGesture}.png`;
    try {
      await page.screenshot({ path: join(SHOTS, entry.shot) });
    } catch (error) {
      entry.screenshotError = error instanceof Error ? error.message : String(error);
      pageErrors.push(`failure screenshot failed for ${gesture}: ${entry.screenshotError}`);
      entry.shot = null;
    }
  }
  cases.push(entry);
  const mark = bad ? ' !! ' : ' ok ';
  console.log(`${mark}${word.w.padEnd(12)} ${gesture.padEnd(18)} ${outcome}${detail ? ' — ' + detail : ''}`);
};

const boot = async (theme = '北斎', fuzzSeed = null) => {
  const seedQuery = Number.isSafeInteger(fuzzSeed) ? `&__fuzzSeed=${fuzzSeed}` : '';
  await page.goto(`${base}/index.html?entry=drift&dials=0,1,0${seedQuery}`);
  await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  await page.waitForSelector('#drift-layer[data-record-state="active"]');
  await page.waitForTimeout(2100);
  for (let attempts = 0; attempts < 5; attempts++) {
    const observed = await page.locator('#theme').textContent();
    if (observed === theme) {
      currentTheme = theme;
      return;
    }
    // The drift's #theme seal still cycles the world, but the 銀河 hero hides it
    // (body.ginga) so Playwright's visibility-gated click refuses it. Fire the
    // element's own click handler directly — the same cycle, without the seal
    // needing to be on-screen.
    await page.evaluate(() => document.getElementById('theme').click());
    await page.waitForTimeout(80);
  }
  throw new Error(`theme ${theme} was not reachable through the visible theme control`);
};
await boot();

/* ------------------- the level tide (operator ruling, said twice — law) */
{
  const WBIG = JSON.parse(readFileSync(resolve(TOOL_DIR, '..', '..', 'drift', 'data', 'wbig.json'), 'utf8'));
  const LVL = new Map(WBIG.map((e) => [e[0], e[3]]));
  const lvlBox = await page.evaluate(
    `(() => { const r = document.getElementById('lvl').getBoundingClientRect(); return { x: r.left + r.width / 2, top: r.top, w: r.width, h: r.height }; })()`,
  );
  await touch('touchStart', [[lvlBox.x, lvlBox.top + lvlBox.h * 0.2]]);
  await page.waitForTimeout(320);
  const hot = await page.evaluate(
    `(() => { const el = document.getElementById('lvl'); return { hot: el.classList.contains('hot'), width: el.getBoundingClientRect().width }; })()`,
  );
  await touch('touchEnd', []);
  await page.waitForTimeout(2600);
  const words = await page.evaluate(
    `[...document.querySelectorAll('#drift-layer .word')].map((el) => el.querySelector('.base')?.textContent ?? '').filter(Boolean)`,
  );
  const levelled = words.map((w) => LVL.get(w)).filter(Boolean);
  const n1Share = levelled.length ? levelled.filter((l) => l === 1).length / levelled.length : 0;
  const tideOk = lvlBox.w >= 44 && hot.hot && hot.width >= 44 && n1Share >= 0.8;
  console.log(
    `${tideOk ? '  ok  ' : ' FAIL '}tide · the slider answers the finger and the field obeys the stop — ` +
      `rest=${lvlBox.w.toFixed(0)}px hot=${hot.hot}/${hot.width.toFixed(0)}px, N1 share ${(n1Share * 100).toFixed(0)}% of ${levelled.length}`,
  );
  await file(
    { w: 'level tide', kanji: null },
    'tide-stop',
    'hot control >=44px and selected level >=80% of visible words',
    tideOk ? 'ok' : 'misfired',
    `restWidth=${lvlBox.w.toFixed(1)}px; hot=${hot.hot}; hotWidth=${hot.width.toFixed(1)}px; N1=${(n1Share * 100).toFixed(1)}% (${levelled.length} levelled words)`,
    { state: 'surface', coordinates: { x: lvlBox.x, y: lvlBox.top + lvlBox.h * 0.2 } },
  );
  await boot(); // back to the default field for the batteries
}

/* ------------------------------------------------------------- probes */
const KANJI_RE = '/[\\u4e00-\\u9fff]/';
const wordProbe = (label, requiredClass = null) => `(() => {
  const K = ${KANJI_RE};
  const target = ${JSON.stringify(label)};
  const requiredClass = ${JSON.stringify(requiredClass)};
  for (const el of document.querySelectorAll('#drift-layer .word')) {
    const base = el.querySelector('.base')?.textContent ?? '';
    if (base !== target) continue;
    if (requiredClass && !el.classList.contains(requiredClass)) continue;
    const r = el.getBoundingClientRect();
    const op = parseFloat(el.style.opacity || '1');
    return {
      exists: true,
      x: r.x + r.width / 2, y: r.y + r.height / 2,
      onScreen: r.width > 0 && r.right > 0 && r.left < 390 && r.bottom > 96 && r.top < 780,
      opacity: op,
      pe: el.style.pointerEvents || '',
      unfolded: el.classList.contains('unfolded') || el.classList.contains('glossed'),
      glossed: el.classList.contains('glossed'),
      rung: el.dataset.ladderRung || null,
      reading: el.querySelector('.yomi')?.textContent || '',
      readingVisible: !!el.querySelector('.yomi')?.getClientRects().length && Number(getComputedStyle(el.querySelector('.yomi')).opacity) > 0,
      isCentre: el.classList.contains('bctr'),
    };
  }
  return { exists: false };
})()`;
// Both samples must belong to the same hit-owned occurrence on the same rung.
const aimWord = (label, requiredClass = null, requiredGlossed = null, requiredRung = null) =>
  page.evaluate(async ({ label, requiredClass, requiredGlossed, requiredRung }) => {
    const { document } = globalThis;
    let previous = null, last;
    for (let sample = 0; sample < 6; sample++) {
      const matching = [...document.querySelectorAll('#drift-layer .word')]
        .filter((el) => el.querySelector('.base')?.textContent === label);
      const candidates = matching.filter((el) =>
        (!requiredClass || el.classList.contains(requiredClass)) &&
        (requiredGlossed == null || el.classList.contains('glossed') === requiredGlossed) &&
        (!requiredRung || el.dataset.ladderRung === requiredRung));
      let point = null;
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const style = globalThis.getComputedStyle(el);
        const visible = r.width > 0 && r.height > 0 && x >= 0 && x < globalThis.innerWidth && y >= 0 && y < globalThis.innerHeight;
        const interactive = style.display !== 'none' && style.visibility !== 'hidden' &&
          style.pointerEvents !== 'none' && Number(style.opacity) >= 0.12;
        if (visible && interactive && document.elementFromPoint(x, y)?.closest('.word') === el) {
          point = { el, x, y };
          break;
        }
      }
      if (point && previous?.el === point.el &&
          Math.hypot(point.x - previous.x, point.y - previous.y) <= 2.5) {
        return { exists: true, aimable: true, x: point.x, y: point.y };
      }
      previous = point;
      last = {
        exists: matching.length > 0,
        aimable: false,
        reason: point ? 'still moving' : !matching.length ? 'not found' :
          candidates.length ? 'not safely hit-owned' : 'required state not found',
      };
      if (sample < 5) await new Promise((resolve) => globalThis.setTimeout(resolve, 120));
    }
    return last;
  }, { label, requiredClass, requiredGlossed, requiredRung });
const worldProbe = `(() => ({
  bloomCentre: document.querySelector('#drift-layer .word.bctr')?.querySelector('.base')?.textContent ?? null,
  sats: document.querySelectorAll('#drift-layer .word.bsat').length,
  tray: document.getElementById('drift-tray')?.textContent ?? '',
  depthOpen: (document.getElementById('depth')?.textContent ?? '') !== '',
  cardOpen: document.getElementById('card')?.classList.contains('open') ?? false,
  // Hosted stages belong to the exact occurrence in the field or a dive.
  slip: document.getElementById('mini')?.querySelector('.mini-word')?.textContent ?? null,
  meaning: document.getElementById('mini')?.querySelector('.mini-gloss')?.textContent ?? null,
  sheet: document.getElementById('sheet')?.dataset.node ?? null,
}))()`;

// The observed first rung is intentional: kana/absent readings skip reading,
// while a supplied hidden reading must be shown before meaning. No retry taps.
const hostedAnswer = (label, node, state) => node.exists &&
  (node.rung === 'reading' ? node.readingVisible && !state.slip && !state.sheet :
    node.rung === 'stage' && state.slip === label && !!state.meaning?.trim() && !state.sheet);
const assertFirstHostedAnswer = (label, before, node, state) => {
  const kana = value => String(value).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const needsReading = !!before.reading && kana(before.reading) !== kana(label) && !before.readingVisible;
  assert.equal(node.rung, needsReading ? 'reading' : 'stage', `First hosted answer for ${label}`);
  assert(hostedAnswer(label, node, state), `Exact hosted reading/meaning for ${label}`);
};
const finishHostedVisit = async (label) => {
  const before = await readAppRecordSnapshot(page);
  // Edge families glide toward the centre by 7% per frame. Observe that glide
  // finishing before the original six aiming samples, without a second gesture.
  if (SCALE_NAVIGATION === 'hosted') await settledSky(label);
  let node = await page.evaluate(wordProbe(label, 'bctr'));
  if (node.rung === 'reading') {
    const aim = await aimWord(label, 'bctr', null, 'reading');
    assert(aim.aimable, `Reading occurrence ${label} remains reachable: ${aim.reason}`);
    await tapAt(aim.x, aim.y); await page.locator('#mini').waitFor();
  }
  node = await page.evaluate(wordProbe(label, 'bctr'));
  const stage = await page.evaluate(worldProbe);
  assert.equal(node.rung, 'stage'); assert.equal(stage.slip, label); assert(stage.meaning?.trim());
  const aim = await aimWord(label, 'bctr', null, 'stage');
  assert(aim.aimable, `Stage occurrence ${label} remains reachable: ${aim.reason}`);
  await tapAt(aim.x, aim.y); await page.locator('#sheet').waitFor();
  assert.equal(await page.locator('#mini').count(), 0);
  assert.equal(await page.locator('#sheet').getAttribute('data-node'), `word:${label}`);
  await page.locator('#sheet-back').click(); await page.locator('#mini').waitFor();
  const restored = await page.evaluate(worldProbe);
  assert.equal(restored.slip, label); assert.equal(restored.meaning, stage.meaning);
  assert.equal(restored.bloomCentre, stage.bloomCentre); assert.equal(restored.depthOpen, stage.depthOpen);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#mini,#sheet').count(), 0);
  assert.equal((await page.evaluate(wordProbe(label))).rung, null);
  const after = await readAppRecordSnapshot(page);
  assert(isDeepStrictEqual(after.record.srs, before.record.srs), 'Lookup cannot grade or reschedule a card');
  assert(isDeepStrictEqual(after.record.taken, before.record.taken), 'Lookup cannot save a word');
  assert.equal((await page.evaluate(worldProbe)).tray, stage.tray, 'Lookup cannot judge a sky word');
  return { stage, restored };
};

// G6 changes a surface spread into an actual scale edge. Legacy donor checks
// require an explicit --scale-navigation legacy invocation; no feature is used
// to silently downgrade this hosted contract when a bridge or rail is missing.
const scaleSurfaceFacts = () => page.evaluate(() => ({
  view: document.body.dataset.view,
  active: document.getElementById('drift-layer')?.classList.contains('active'),
  inert: document.getElementById('drift-layer')?.inert,
  ready: window.__DRIFT__.canNavigate(), place: window.__DRIFT__.capturePlace(),
  mini: !!document.getElementById('mini'), sheet: !!document.getElementById('sheet'),
  centre: document.querySelector('#drift-layer .word.bctr .base')?.textContent || null,
}));
const settledSky = async (label) => {
  // Observe the existing inertia/glide until it actually rests; never freeze
  // physics or set a camera. Equality through the crossing remains exact.
  const stability = [], stabilityStarted = performance.now();
  let facts = await scaleSurfaceFacts(), equalSamples = 0;
  for (let n = 0; n < 40 && equalSamples < 2; n++) {
    await page.waitForTimeout(100);
    const next = await scaleSurfaceFacts();
    stability.push(next.place);
    equalSamples = isDeepStrictEqual(next.place, facts.place) ? equalSamples + 1 : 0;
    facts = next;
  }
  const elapsed = performance.now() - stabilityStarted;
  assert(elapsed <= 4000 && equalSamples >= 2 && facts.place?.camera, 'natural camera reaches a stable precondition within four seconds');
  assert.equal(facts.centre, label, 'the original held centre is current');
  return { facts, stability, stabilityDurationMs: elapsed };
};
const beginScaleSpread = async (label) => {
  const { facts, stability, stabilityDurationMs } = await settledSky(label);
  assert(facts.view === 'drift' && facts.active && !facts.inert && facts.ready && !facts.mini && !facts.sheet,
    'G6 spread starts in the admitted visible sky, without pending judgment or a stage');
  assert.equal(facts.place?.path, '[]', 'surface scale contract is not a private dive');
  const occurrence = await page.evaluateHandle(label => [...document.querySelectorAll('#drift-layer .word.bctr')]
    .find(n => n.querySelector('.base')?.textContent === label), label);
  assert(occurrence.asElement(), 'capture the actual held DOM occurrence');
  return { facts, occurrence, stability, stabilityDurationMs, record: await readAppRecordSnapshot(page) };
};
const returnScaleSpread = async (word, before, scope) => {
  await page.waitForFunction(() => document.body.dataset.view === 'shelf', null, { timeout: 5000 });
  const shelf = await scaleSurfaceFacts();
  const arrived = shelf.view === 'shelf' && !shelf.active && shelf.inert && !shelf.mini && !shelf.sheet &&
    shelf.centre === before.facts.centre && isDeepStrictEqual(shelf.place, before.facts.place);
  await file(word, 'scale-shelf', 'native surface spread enters the shelf and retains the exact sky place',
    arrived ? 'ok' : 'misfired', JSON.stringify({scope, before: before.facts, stability:before.stability, stabilityDurationMs:before.stabilityDurationMs, shelf}), {state:'scale', scope});
  assert(arrived, 'native spread must take the intended scale edge without resetting the sky');
  // The phone shelf's Back button is the visible inverse of a sky spread.
  const inverse = page.locator('body[data-view="shelf"] #back[data-bar-back]');
  assert.equal(await inverse.count(), 1, 'one real visible shelf-to-sky inverse');
  assert(await inverse.isVisible() && await inverse.isEnabled(), 'native inverse is reachable');
  assert(await inverse.evaluate(n => {const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===n||n.contains(hit);}), 'inverse owns its native hit');
  await inverse.tap();
  await page.waitForFunction(() => document.body.dataset.view === 'drift' && document.getElementById('drift-layer')?.classList.contains('active') && !document.getElementById('drift-layer')?.inert, null, {timeout:5000});
  const restored = await scaleSurfaceFacts(), record = await readAppRecordSnapshot(page);
  const sameOccurrence = await before.occurrence.evaluate(n => n.isConnected && n.classList.contains('bctr') && n.getBoundingClientRect().width > 0);
  const retained = restored.view === 'drift' && restored.active && !restored.inert && !restored.mini && !restored.sheet &&
    sameOccurrence && restored.centre === before.facts.centre && isDeepStrictEqual(restored.place, before.facts.place) &&
    isDeepStrictEqual(record.record, before.record.record) && record.revision === before.record.revision;
  await file(word, 'scale-return', 'native visible inverse restores the exact camera and held occurrence without a learner write',
    retained ? 'ok' : 'misfired', JSON.stringify({scope, restored, sameOccurrence, beforeRevision:before.record.revision, afterRevision:record.revision}), {state:'scale', scope});
  assert(retained, 'the scale inverse must restore the held scene, not reset or reopen it');
};


const pickOne = (exclude) => page.evaluate(`(() => {
  const done = new Set(${JSON.stringify([...exclude])});
  const K = ${KANJI_RE};
  const cands = [];
  for (const el of document.querySelectorAll('#drift-layer .word')) {
    const base = el.querySelector('.base')?.textContent ?? '';
    const r = el.getBoundingClientRect();
    if (!base || done.has(base) || !r.width) continue;
    if (r.left < 46 || r.right > 344 || r.top < 170 || r.bottom > 690) continue;
    const op = parseFloat(el.style.opacity || '1');
    if (op < 0.12) continue;
    const kanji = (base.match(/[\\u4e00-\\u9fff]/g) ?? []).length;
    cands.push({ w: base, kanji, opacity: op });
  }
  if (!cands.length) return null;
  // prefer the strata we have seen least: kana-only, then single-kanji
  cands.sort((a, b) => a.kanji - b.kanji || b.opacity - a.opacity);
  return cands[0];
})()`);

/* ------------------------------------------------------------- battery */
const legacyWaterPoint = () =>
  page.evaluate(`(() => {
    const boxes = [...document.querySelectorAll('#drift-layer .word, #drift-layer .glyph, .drift-door, #theme, #lvl')]
      .map((el) => el.getBoundingClientRect());
    const spots = [[200, 210], [330, 250], [120, 300], [260, 640], [90, 560], [340, 400]];
    for (const [x, y] of spots) {
      if (!boxes.some((b) => x > b.left - 8 && x < b.right + 8 && y > b.top - 8 && y < b.bottom + 8))
        return { x, y };
    }
    return { x: 200, y: 150 };
  })()`);
const waterPoint = async () => {
  if (SCALE_NAVIGATION === 'legacy') return legacyWaterPoint();
  const point = await page.evaluate(() => {
    if (document.body.dataset.view !== 'drift' || !document.getElementById('drift-layer')?.classList.contains('active') || document.getElementById('drift-layer')?.inert) return null;
    const ink = [...document.querySelectorAll('#drift-layer .word, #drift-layer .glyph, #drift-layer .part')]
      .map(n => n.getBoundingClientRect()).filter(r => r.width && r.height);
    const spots = [[200,210],[330,250],[120,300],[260,640],[90,560],[340,400]];
    for (let y=150;y<=690;y+=32) for(let x=54;x<=336;x+=32) spots.push([x,y]);
    for (const [x,y] of spots) {
      // The touch footprint must belong to native water. Stars and chrome are
      // real routes; a geometry exclusion list cannot stand in for ownership.
      if (ink.some(r => Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2)<44)) continue;
      const disk = [[x,y],...Array.from({length:16},(_,i)=>[x+30*Math.cos(i*Math.PI/8),y+30*Math.sin(i*Math.PI/8)])];
      if (disk.every(([px,py]) => document.elementFromPoint(px,py)?.id === 'sky')) return {x,y,ownershipRadius:30,samples:disk.length};
    }
    return null;
  });
  assert(point, 'a real native sky-owned touch footprint exists; never substitute a star or hidden scene');
  return point;
};

const settle = async () => {
  // a deliberate tap on TRUE open water, found empirically — a fixed point
  // once landed on the shelf door and quietly navigated the whole app away
  const water = await waterPoint();
  await tapAt(water.x, water.y);
  await page.waitForTimeout(450);
};

/* -------------------------------- deterministic kana/equivalence stratum */
await boot();
const strataSeed = { w: '静か', kanji: 1 };
const strataExpected = [
  { label: '穏やか', relation: 'synonym' },
  { label: 'うるさい', relation: 'kana-only antonym' },
];
const lockOpened = await page.evaluate(`window.__lockWord(${JSON.stringify(strataSeed.w)})`);
await page.waitForTimeout(1400);
const strataObserved = await page.evaluate(`(() => {
  const labels = ${JSON.stringify(strataExpected.map((entry) => entry.label))};
  const result = {};
  for (const label of labels) {
    const el = [...document.querySelectorAll('#drift-layer .word')]
      .find((candidate) => (candidate.querySelector('.base')?.textContent ?? '') === label);
    if (!el) { result[label] = { exists: false }; continue; }
    const r = el.getBoundingClientRect();
    result[label] = {
      exists: true,
      interactive: getComputedStyle(el).pointerEvents !== 'none',
      satellite: el.classList.contains('bsat'),
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      onScreen: r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 96 && r.top < innerHeight - 64,
    };
  }
  return result;
})()`);
let strataOk = Boolean(lockOpened);
for (const expected of strataExpected) {
  const observed = strataObserved[expected.label];
  const materialized = Boolean(observed?.exists && observed.interactive && observed.satellite && observed.onScreen);
  strataOk &&= materialized;
  await file(
    { w: expected.label, kanji: (expected.label.match(/[\u4e00-\u9fff]/g) ?? []).length },
    'lock-stratum',
    `${expected.relation} is a materialized, visible, interactive lock member`,
    materialized ? 'ok' : 'dead',
    observed?.exists
      ? `interactive=${observed.interactive}; satellite=${observed.satellite}; onScreen=${observed.onScreen}`
      : 'relation remained absent or canvas-only',
    { state: 'lock', relation: expected.relation },
  );
}
strataProbe = {
  status: strataOk ? 'verified' : 'failed',
  seed: strataSeed.w,
  expected: strataExpected,
  observed: strataObserved,
  note: 'The primary wbig index has zero kana-only labels; the semantic lock seam is the deterministic kana node stratum.',
};
await boot();

// each battery picks its word FRESH from the live viewport — camera drift
// between batteries then costs coverage variety, never false "vanished" rows
const tested = new Set();
for (let round = 0; round < N_WORDS; round++) {
  // Reload resets the camera and blooms while preserving the installation
  // binding, migration fences, and any judgments already committed in this run.
  if (round > 0) await boot();
  let word = await pickOne(tested);
  if (!word) {
    await dragAt(200, 300, 200 + ((round % 3) - 1) * 130, 470, 260); // pan for fresh words
    await page.waitForTimeout(700);
    word = await pickOne(tested);
    if (!word) break;
  }
  tested.add(word.w);
  let at = await page.evaluate(wordProbe(word.w));
  if (!at.exists || !at.onScreen) continue;
  matrixWordsTested++;

  // The field drifts between probe and touch, and words overlap. Aiming from
  // a stale coordinate lands the tap on a neighbour and reports the innocent
  // word "dead" — a missed aim is not a defect, so confirm what is under the
  // finger before pressing, and re-aim if the field moved.
  let aimed = false;
  for (let a = 0; a < 3 && !aimed; a++) {
    at = await page.evaluate(wordProbe(word.w));
    if (!at.exists || !at.onScreen) break;
    aimed = await page.evaluate(`(() => {
      const el = document.elementFromPoint(${at.x}, ${at.y});
      const w = el && el.closest ? el.closest('.word') : null;
      return !!w && (w.querySelector('.base')?.textContent ?? '') === ${JSON.stringify(word.w)};
    })()`);
    if (!aimed) await page.waitForTimeout(180);
  }
  if (!aimed) continue;   // never reached the word: no case, no verdict

  // C1/C2 — first hosted answer, then the exact shared page and reversible ladder.
  const firstBefore = await page.evaluate(wordProbe(word.w));
  await tapAt(at.x, at.y); await page.waitForTimeout(750);
  let s = await page.evaluate(wordProbe(word.w));
  let w0 = await page.evaluate(worldProbe);
  try {
    assertFirstHostedAnswer(word.w, firstBefore, s, w0);
    assert.equal(w0.bloomCentre, word.w); assert.equal(w0.depthOpen, false);
    await file(word, 'tap', 'exact reading or skipped-reading stage with the same family centre', 'ok', `rung=${s.rung}; satellites=${w0.sats}`);
    const visit = await finishHostedVisit(word.w);
    await file(word, 'tap-again', 'stage → same entry → same stage → bare; no save or grade', 'ok', JSON.stringify(visit));
  } catch (error) {
    await file(word, 'tap-again', 'exact hosted ladder with reversible identity and no grade', 'misfired', error.message);
    throw error;
  }
  const bloomAlive = (await page.evaluate(worldProbe)).bloomCentre === word.w;

  // G6 surface spread crosses a scale. Prove the native inverse before the
  // original slow-drag/satellite checks; retained hidden DOM is not a pass.
  if (bloomAlive && SCALE_NAVIGATION === 'hosted') {
    const before = await beginScaleSpread(word.w);
    await pinchAt(195, 430, 40, 110);
    await page.waitForTimeout(600);
    await returnScaleSpread(word, before, 'matrix');
    const restored = await scaleSurfaceFacts();
    await pinchAt(195, 430, 110, 42);
    await page.waitForTimeout(500);
    const contracted = await scaleSurfaceFacts();
    const ok = contracted.view === 'drift' && contracted.active && !contracted.inert &&
      contracted.centre === word.w && isDeepStrictEqual(contracted.place, restored.place);
    await file(word, 'pinch', 'spread crosses and returns; outermost contraction retains the same visible sky',
      ok ? 'ok' : 'misfired', JSON.stringify({restored, contracted}));
    assert(ok, 'outermost contraction cannot hide or reset the held scene');
  } else {
    // C4/C5 — pinch over the constellation: camera zooms, bloom survives
    if (bloomAlive) {
      const before = await page.evaluate(worldProbe);
      await pinchAt(195, 430, 40, 110);
      await page.waitForTimeout(600);
      const afterPinch = await page.evaluate(worldProbe);
      if (before.bloomCentre && afterPinch.bloomCentre !== before.bloomCentre)
        await file(word, 'pinch', 'bloom survives zoom', 'dismissed', 'pinch killed the constellation');
      else await file(word, 'pinch', 'bloom survives zoom', 'ok', '');
      await pinchAt(195, 430, 110, 42); // zoom back out
      await page.waitForTimeout(500);
    }

  }

  // C3 — slow horizontal drag: the word MOVES and SURVIVES (never a grade)
  s = await page.evaluate(wordProbe(word.w));
  if (s.exists && s.onScreen) {
    const trayBefore = (await page.evaluate(worldProbe)).tray;
    await dragAt(s.x, s.y, s.x + 74, s.y - 8, 520);
    await page.waitForTimeout(900);
    const s3 = await page.evaluate(wordProbe(word.w));
    const w3 = await page.evaluate(worldProbe);
    if (!s3.exists || s3.opacity < 0.05)
      await file(word, 'slow-drag', 'moves, survives', 'misfired', `word destroyed by a slow drag (tray "${trayBefore}" → "${w3.tray}")`);
    else if (w3.tray !== trayBefore)
      await file(word, 'slow-drag', 'moves, survives', 'misfired', 'slow drag graded the word');
    else await file(word, 'slow-drag', 'moves, survives', 'ok', '');
  }

  await settle();

  // I3/I4 (spec v2, ratified Q1/Q2) — the satellite chain: tapping a
  // satellite REVEALS it (never destroys); tapping again re-centres the
  // constellation on it; a flick on a satellite never grades.
  const chainStart = await aimWord(word.w);
  if (chainStart.aimable) {
    await tapAt(chainStart.x, chainStart.y);
    await page.waitForTimeout(1400); // satellites glide to their ring first
    const satPick = await page.evaluate(`(() => {
      const sats = [...document.querySelectorAll('#drift-layer .word.bsat')].map((el) => {
        const r = el.getBoundingClientRect();
        return { el, r, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      for (const s of sats) {
        if (!s.r.width || s.r.left < 30 || s.r.right > 360 || s.r.top < 150 || s.r.bottom > 700) continue;
        const crowded = sats.some((o) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 34);
        if (crowded) continue;
        return { w: s.el.querySelector('.base')?.textContent ?? '' };
      }
      return null;
    })()`);
    if (satPick && satPick.w) {
      const satWord = { w: satPick.w, kanji: (satPick.w.match(/[\u4e00-\u9fff]/g) ?? []).length };
      // flick a satellite: must NOT grade while the constellation is open
      const trayBeforeFlick = (await page.evaluate(worldProbe)).tray;
      const flickAim = await aimWord(satPick.w, 'bsat');
      if (!flickAim.aimable) {
        await file(satWord, 'sat-flick', 'no judgment on satellites', 'detached', flickAim.reason);
        await settle();
        continue;
      }
      await dragAt(flickAim.x, flickAim.y, flickAim.x + 90, flickAim.y, 90, 3);
      await page.waitForTimeout(800);
      const afterSatFlick = await page.evaluate(worldProbe);
      const satAfterFlick = await page.evaluate(wordProbe(satPick.w, 'bsat'));
      if (afterSatFlick.tray !== trayBeforeFlick)
        await file(satWord, 'sat-flick', 'no judgment on satellites', 'misfired', 'satellite was graded inside a constellation');
      else if (!satAfterFlick.exists)
        await file(satWord, 'sat-flick', 'no judgment on satellites', 'vanished', 'satellite gone after a flick');
      else await file(satWord, 'sat-flick', 'no judgment on satellites', 'ok', '');
      // The first hosted occurrence becomes its family's centre; its next
      // actions climb reading/stage/page, never a private second-tap dive.
      const sat2 = await aimWord(satPick.w, 'bsat');
      if (!sat2.aimable) throw new Error(`Satellite ${satPick.w} is not hit-owned: ${sat2.reason}`);
      const satBefore = await page.evaluate(wordProbe(satPick.w));
      await tapAt(sat2.x, sat2.y); await page.waitForTimeout(700);
      const sat3 = await page.evaluate(wordProbe(satPick.w));
      const satWorld = await page.evaluate(worldProbe);
      assertFirstHostedAnswer(satPick.w, satBefore, sat3, satWorld);
      assert.equal(satWorld.bloomCentre, satPick.w);
      assert((await page.evaluate(wordProbe(word.w))).exists, 'The prior planet survives the family walk');
      await file(satWord, 'sat-tap', 'exact first hosted answer; prior planet survives', 'ok', `rung=${sat3.rung}`);
      await finishHostedVisit(satPick.w);
      await file(satWord, 'sat-recentre', 'same family centre through page and return', 'ok', `${satWorld.sats} satellites`);
    }
    await settle();
  }

  // C6 — pointercancel mid-press, then a clean tap must still work.
  // Hermetic: its contract is cancel-then-tap on a clean field; the polluted
  // mid-battery variant becomes its own designed case later.
  await boot();
  const sc = await page.evaluate(wordProbe(word.w)).then(async (p0) => {
    if (p0.exists && p0.onScreen) return p0;
    const alt = await pickOne(new Set());
    return alt ? page.evaluate(wordProbe(alt.w)).then((p1) => ({ ...p1, alt: alt.w })) : p0;
  });
  const cancelWord = sc.alt ? { w: sc.alt, kanji: word.kanji } : word;
  if (sc.exists && sc.onScreen) {
    await touch('touchStart', [[sc.x, sc.y]]);
    await page.waitForTimeout(120);
    await touch('touchCancel', []);
    await page.waitForTimeout(250);
    const sc2 = await page.evaluate(wordProbe(cancelWord.w));
    if (sc2.exists && sc2.onScreen) {
      await tapAt(sc2.x, sc2.y);
      await page.waitForTimeout(650);
      const w4 = await page.evaluate(worldProbe);
      const sc3 = await page.evaluate(wordProbe(cancelWord.w));
      if (!sc3.exists) await file(cancelWord, 'cancel+tap', 'clean tap after cancel', 'vanished', '');
      else if (!sc3.unfolded && w4.bloomCentre !== cancelWord.w)
        await file(cancelWord, 'cancel+tap', 'clean tap after cancel', 'dead', 'gesture state dangling after pointercancel');
      else await file(cancelWord, 'cancel+tap', 'clean tap after cancel', 'ok', '');
    }
  }

  await settle();
}

const matrixGestures = ['tap','tap-again','pinch','slow-drag','sat-flick','sat-tap','sat-recentre','cancel+tap'];
const matrixCounts = Object.fromEntries(matrixGestures.map(name => [name, cases.filter(row => row.gesture === name).length]));

await file(
  { w: 'matrix coverage', kanji: null },
  'sample-count',
  `${N_WORDS} distinct visible words complete the encoded battery`,
  matrixWordsTested === N_WORDS && matrixGestures.every(name => matrixCounts[name] === N_WORDS) ? 'ok' : 'error',
  `${matrixWordsTested}/${N_WORDS} words completed; exact gesture counts=${JSON.stringify(matrixCounts)}`,
  { state: 'coverage' },
);

/* ------------------------------------------ endurance chain (A0 / A2) */
await boot();
const chainStartWord = await pickOne(new Set());
if (!chainStartWord) {
  await file(
    { w: 'chain', kanji: null },
    'chain-start',
    'a visible word starts the endurance walk',
    'dead',
    'no visible start word',
    { state: 'bloom' },
  );
} else {
  let centre = chainStartWord.w;
  chainStrata.add(chainStartWord.kanji === 0 ? 'kana' : chainStartWord.kanji === 1 ? 'one-kanji' : 'multi-kanji');
  const start = await aimWord(centre);
  if (!start.aimable) throw new Error(`chain start ${centre} was not safely aimable: ${start.reason}`);
  await tapAt(start.x, start.y);
  await page.waitForTimeout(1600);

  for (let hop = 1; hop <= CHAIN_HOPS; hop++) {
    const walked = new Set(cases.filter((entry) => entry.gesture === 'chain-hop').map((entry) => entry.word));
    const satellite = await page.evaluate(`(() => {
      const centre = ${JSON.stringify(centre)};
      const walked = new Set(${JSON.stringify([...walked])});
      const candidates = [...document.querySelectorAll('#drift-layer .word.bsat:not(.glossed)')].map((el) => {
        const r = el.getBoundingClientRect();
        const w = el.querySelector('.base')?.textContent ?? '';
        return { w, x: r.left + r.width / 2, y: r.top + r.height / 2, r };
      }).filter((candidate) => candidate.w && candidate.w !== centre &&
        candidate.r.width > 0 && candidate.r.left > 28 && candidate.r.right < 362 &&
        candidate.r.top > 145 && candidate.r.bottom < 710);
      candidates.sort((a, b) => Number(walked.has(a.w)) - Number(walked.has(b.w)) || a.w.localeCompare(b.w, 'ja'));
      const selected = candidates[0];
      return selected ? { w: selected.w } : null;
    })()`);
    if (!satellite) {
      await file(
        { w: centre, kanji: (centre.match(/[\u4e00-\u9fff]/g) ?? []).length },
        'chain-hop',
        `hop ${hop}/${CHAIN_HOPS} finds a visible satellite`,
        'dead',
        'no uncrowded on-screen satellite',
        { state: 'bloom', hop },
      );
      break;
    }

    const previousCentre = centre;
    const first = await aimWord(satellite.w, 'bsat');
    if (!first.aimable) throw new Error(`Chain satellite ${satellite.w} is not hit-owned: ${first.reason}`);
    const prior = await page.evaluate(wordProbe(satellite.w));
    await tapAt(first.x, first.y); await page.waitForTimeout(700);
    const revealed = await page.evaluate(wordProbe(satellite.w));
    const afterReveal = await page.evaluate(worldProbe);
    assertFirstHostedAnswer(satellite.w, prior, revealed, afterReveal);
    await finishHostedVisit(satellite.w);
    const afterRecentre = await page.evaluate(worldProbe);
    const newCentre = await page.evaluate(wordProbe(satellite.w, 'bctr'));
    const oldCentre = await page.evaluate(wordProbe(previousCentre));
    const hopOk = newCentre.exists && newCentre.isCentre && oldCentre.exists &&
      afterRecentre.bloomCentre === satellite.w && afterRecentre.sats >= 6;
    await file(
      { w: satellite.w, kanji: (satellite.w.match(/[\u4e00-\u9fff]/g) ?? []).length },
      'chain-hop', `hop ${hop}/${CHAIN_HOPS} preserves exact family and prior planet through shared page and return`,
      hopOk ? 'ok' : !newCentre.exists || !oldCentre.exists ? 'vanished' : 'detached',
      `centre=${afterRecentre.bloomCentre ?? 'none'}; sats=${afterRecentre.sats}; priorExists=${oldCentre.exists}`,
      { state: 'bloom', hop },
    );
    if (!hopOk) break;
    centre = satellite.w;
    chainCompleted++;
    const kanji = (satellite.w.match(/[\u4e00-\u9fff]/g) ?? []).length;
    chainStrata.add(kanji === 0 ? 'kana' : kanji === 1 ? 'one-kanji' : 'multi-kanji');
  }
}

/* ---------------------------------------------- theme/camera parity smoke */
for (const theme of ['北斎', '夜']) {
  await boot(theme);
  const candidate = await pickOne(new Set());
  if (!candidate) {
    await file(
      { w: `${theme} theme`, kanji: null },
      'theme-camera',
      'theme exposes an interactive word',
      'dead',
      'no visible candidate',
      { state: 'surface' },
    );
    continue;
  }
  const before = await page.evaluate(wordProbe(candidate.w));
  await tapAt(before.x, before.y);
  await page.waitForTimeout(850);
  const opened = await page.evaluate(worldProbe);
  await pinchAt(195, 430, 44, 96, 220, 6);
  await page.waitForTimeout(450);
  const navigated = await page.evaluate(worldProbe);
  const themeOk = opened.bloomCentre === candidate.w && navigated.bloomCentre === candidate.w;
  await file(
    candidate,
    'theme-camera',
    `${theme} preserves the held constellation through a camera pinch`,
    themeOk ? 'ok' : 'dismissed',
    `before=${opened.bloomCentre ?? 'none'}; after=${navigated.bloomCentre ?? 'none'}`,
    { state: 'bloom' },
  );
}

/* --------------------- edge blooms: the ring must honour the 390px glass */
// P2-2: the bloom ring is polar math wider than a phone. With a planet
// standing near each edge of the glide band (where the camera deliberately
// does NOT re-centre), every satellite must keep its whole body on the
// glass: centre inside the viewport AND the centre point actually owned by
// that satellite through document.elementFromPoint — on the fused surface
// this also convicts a satellite parked under the level tide or the
// corridor's chrome bands, which a bare bounding-box check would excuse.
const edgeZonePick = (zone) => page.evaluate(`(() => {
  const z = ${JSON.stringify(zone)};
  const out = [];
  for (const el of document.querySelectorAll('#drift-layer .word')) {
    const base = el.querySelector('.base')?.textContent ?? '';
    const r = el.getBoundingClientRect();
    if (!base || !r.width) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < z.x0 || x > z.x1 || y < z.y0 || y > z.y1) continue;
    if (document.elementFromPoint(x, y)?.closest('.word') !== el) continue;
    const op = parseFloat(el.style.opacity || '1');
    if (op < 0.12) continue;
    out.push({ w: base, x, y, op });
  }
  out.sort((a, b) => b.op - a.op);
  return out.slice(0, 3);
})()`);
// a small-step, event-dense pan that ends with the finger at rest: the
// camera's inertia integrator amplifies sparse synthetic drags, so the pan
// walks in 60Hz-sized steps and parks before lifting — it only reshuffles
// which words stand on the glass, it aims at nothing
const edgeShufflePan = async (dx, dy) => {
  const x0 = 195, y0 = 480;
  await touch('touchStart', [[x0, y0]]);
  const steps = Math.max(8, Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(16);
    await touch('touchMove', [[x0 + (dx * i) / steps, y0 + (dy * i) / steps]]);
  }
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(80);
    await touch('touchMove', [[x0 + dx + (i % 2), y0 + dy]]);
  }
  await touch('touchEnd', []);
  await page.waitForTimeout(900);
};
const edgeSatsProbe = `(() => {
  const c = document.querySelector('#drift-layer .word.bctr');
  const cr = c ? c.getBoundingClientRect() : null;
  return {
    centre: c
      ? { w: c.querySelector('.base')?.textContent ?? '', x: Math.round(cr.left + cr.width / 2), y: Math.round(cr.top + cr.height / 2) }
      : null,
    sats: [...document.querySelectorAll('#drift-layer .word.bsat')].map((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      const owned = !!hit && (hit === el || el.contains(hit));
      return {
        w: el.querySelector('.base')?.textContent ?? '',
        x: Math.round(x), y: Math.round(y),
        inView: x >= 0 && x < innerWidth && y >= 0 && y < innerHeight,
        owned,
        under: owned ? '' : hit ? (hit.closest('.word')?.querySelector('.base')?.textContent ?? hit.tagName + '#' + hit.id) : 'nothing',
      };
    }),
  };
})()`;
// zones sit just INSIDE the glide band (24-76% of x, 26-72% of y): the
// harsh honest case, because here the camera stays put by design and the
// old polar ring pushed satellites to x=-93 and under the tide slider
const EDGE_ZONES = [
  { name: 'left-edge', x0: 96, x1: 150, y0: 250, y1: 590 },
  { name: 'right-edge', x0: 240, x1: 294, y0: 250, y1: 590 },
  { name: 'top-edge', x0: 120, x1: 270, y0: 222, y1: 285 },
  { name: 'bottom-edge', x0: 120, x1: 270, y0: 545, y1: 605 },
];
for (const zone of EDGE_ZONES) {
  let verdict = null;
  for (let attempt = 0; attempt < 2 && !verdict; attempt++) {
    await boot();
    let picks = [];
    for (let i = 0; i < 8 && !picks.length; i++) {
      picks = await edgeZonePick(zone);
      if (!picks.length) await edgeShufflePan(i % 2 ? 70 : -55, i % 3 ? 45 : -60);
    }
    for (const pick of picks) {
      await tapAt(pick.x, pick.y);
      await page.waitForTimeout(1700);
      // settle: two consecutive samples with every satellite within 3px
      let prev = null, cur = null;
      for (let i = 0; i < 8; i++) {
        cur = await page.evaluate(edgeSatsProbe);
        if (
          prev && cur.centre && prev.centre && cur.sats.length && cur.sats.length === prev.sats.length &&
          cur.sats.every((s, k) => Math.hypot(s.x - prev.sats[k].x, s.y - prev.sats[k].y) <= 3)
        ) break;
        prev = cur;
        await page.waitForTimeout(300);
      }
      if (!cur.centre || cur.centre.w !== pick.w || !cur.sats.length) {
        await settle();
        continue; // this word raised no held family — not this probe's verdict
      }
      const offView = cur.sats.filter((s) => !s.inView);
      const unowned = cur.sats.filter((s) => s.inView && !s.owned);
      verdict = {
        word: cur.centre.w,
        anchor: `(${cur.centre.x},${cur.centre.y})`,
        sats: cur.sats.length,
        offView,
        unowned,
      };
      break;
    }
  }
  if (!verdict) {
    await file(
      { w: zone.name, kanji: null },
      'edge-bloom',
      'a word inside the zone raises a held constellation',
      'dead',
      'no zone word opened a bloom across two fresh boots',
      { state: 'bloom', zone: zone.name },
    );
    continue;
  }
  const edgeOk = verdict.offView.length === 0 && verdict.unowned.length === 0;
  await file(
    { w: verdict.word, kanji: (verdict.word.match(/[\u4e00-\u9fff]/g) ?? []).length },
    'edge-bloom',
    `${zone.name}: every satellite centre on the glass and hit-owned at 390x844`,
    edgeOk ? 'ok' : 'misfired',
    `anchor=${verdict.anchor}; sats=${verdict.sats}` +
      (verdict.offView.length ? `; offView=${verdict.offView.map((s) => `${s.w}@(${s.x},${s.y})`).join('・')}` : '') +
      (verdict.unowned.length ? `; unowned=${verdict.unowned.map((s) => `${s.w}@(${s.x},${s.y})→${s.under}`).join('・')}` : ''),
    { state: 'bloom', zone: zone.name },
  );
  await settle();
}

/* ----------------------- the front door's one first-touch cue (POL-1) */
// A fresh visitor at the 銀河 front door must be invited exactly once: the
// drift's own hint plaque shows until the FIRST successful touch of a word,
// which persists the seen-flag in the hosted native record so a reload never
// resurrects the cue. This context preserves the same installation throughout.
{
  const cueCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const cuePage = await cueCtx.newPage();
  cuePage.on('pageerror', (e) => pageErrors.push(`cue: ${e.message}`));
  cuePage.on('console', (m) => m.type() === 'error' && pageErrors.push(`cue: ${m.text()}`));
  const cueCdp = await cueCtx.newCDPSession(cuePage);
  const cueTap = async (x, y) => {
    await cueCdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 5, radiusY: 5, force: 1 }] });
    await cuePage.waitForTimeout(65);
    await cueCdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const cueState = `(() => {
    const el = document.querySelector('#drift-layer #hint');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const flag = record.driftState?.store?.cue ?? null;
    return {
      firstCue: el.classList.contains('first-cue'),
      display: cs.display,
      visibility: cs.visibility,
      opacity: Number(cs.opacity),
      text: (el.textContent ?? '').trim(),
      ginga: document.body.classList.contains('ginga'),
      flag,
    };
  })()`;
  const cueBoot = async () => {
    await cuePage.goto(`${base}/index.html?entry=drift`);
    await cuePage.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
    await cuePage.waitForSelector('#drift-layer[data-record-state="active"]');
    await cuePage.waitForTimeout(600); // read the cue promptly: it fades on its own after ~7s
  };
  const mainPage = page;
  page = cuePage; // failure screenshots from these cases must show THIS page
  try {
    await cueBoot();
    const freshRecord = await readAppRecordSnapshot(cuePage);
    const fresh = await evaluateAppRecord(cuePage, cueState);
    const freshOk =
      !!fresh && fresh.ginga && fresh.firstCue && fresh.display === 'block' &&
      fresh.visibility === 'visible' && fresh.opacity >= 0.5 && fresh.text.length > 0 && !fresh.flag;
    await file(
      { w: 'first-touch cue', kanji: null },
      'cue-fresh',
      'a fresh profile at the 銀河 front door shows the one first-touch cue',
      freshOk ? 'ok' : 'dead',
      JSON.stringify(fresh),
      { state: 'front-door' },
    );
    const cuePick = await cuePage.evaluate(`(() => {
      for (const el of document.querySelectorAll('#drift-layer .word')) {
        const base = el.querySelector('.base')?.textContent ?? '';
        const r = el.getBoundingClientRect();
        if (!base || !r.width) continue;
        if (r.left < 60 || r.right > 330 || r.top < 180 || r.bottom > 660) continue;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (document.elementFromPoint(x, y)?.closest('.word') !== el) continue;
        return { w: base, x, y };
      }
      return null;
    })()`);
    if (!cuePick) {
      await file(
        { w: 'first-touch cue', kanji: null },
        'cue-retire',
        'a visible word is aimable for the first touch',
        'detached',
        'no hit-owned word to tap on the fresh field',
        { state: 'front-door' },
      );
    } else {
      await cueTap(cuePick.x, cuePick.y);
      await cuePage.waitForTimeout(900);
      const touchedRecord = await readAppRecordSnapshot(cuePage);
      const expectedRecord = structuredClone(freshRecord.record);
      expectedRecord.driftState.store.cue = 1;
      const onlyCueChanged = isDeepStrictEqual(touchedRecord.record, expectedRecord) &&
        isDeepStrictEqual(touchedRecord.archive, freshRecord.archive) &&
        isDeepStrictEqual(touchedRecord.installation, freshRecord.installation);
      const touched = await evaluateAppRecord(cuePage, cueState);
      const answered = await cuePage.evaluate(`(() => ({
        bloom: !!document.querySelector('#drift-layer .word.bctr'),
        unfolded: !!document.querySelector('#drift-layer .word.unfolded'),
      }))()`);
      const retireOk =
        !!touched && !touched.firstCue && touched.display === 'none' &&
        touched.flag === 1 && (answered.bloom || answered.unfolded) && onlyCueChanged;
      await file(
        { w: cuePick.w, kanji: (cuePick.w.match(/[\u4e00-\u9fff]/g) ?? []).length },
        'cue-retire',
        'the first successful word-touch retires the cue and persists the flag in the native record',
        retireOk ? 'ok' : 'misfired',
        `state=${JSON.stringify(touched)}; answered=${JSON.stringify(answered)}; onlyCueChanged=${onlyCueChanged}`,
        { state: 'front-door' },
      );
      await cueBoot(); // a real reload on the SAME profile — the flag must hold
      const reloadedRecord = await readAppRecordSnapshot(cuePage);
      const reloaded = await evaluateAppRecord(cuePage, cueState);
      const stayOk =
        !!reloaded && !reloaded.firstCue && reloaded.display === 'none' && reloaded.flag === 1 &&
        isDeepStrictEqual(reloadedRecord.record, touchedRecord.record) &&
        isDeepStrictEqual(reloadedRecord.archive, touchedRecord.archive) &&
        isDeepStrictEqual(reloadedRecord.installation, touchedRecord.installation);
      await file(
        { w: 'first-touch cue', kanji: null },
        'cue-stays-retired',
        'a reload does not resurrect the cue: the seen-flag survives in the native record',
        stayOk ? 'ok' : 'misfired',
        JSON.stringify(reloaded),
        { state: 'front-door' },
      );
    }
  } finally {
    page = mainPage;
    await cueCtx.close();
  }
}

/* --------------------------------------- seeded invariant fuzz (A0 / A3) */
const makePrng = (seed) => {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
};
const openFuzzBloom = async (seed) => {
  await boot('北斎', seed);
  const candidate = await pickOne(new Set());
  if (!candidate) return null;
  const probe = await page.evaluate(wordProbe(candidate.w));
  await tapAt(probe.x, probe.y);
  await page.waitForTimeout(1600);
  const world = await page.evaluate(worldProbe);
  return world.bloomCentre === candidate.w ? candidate.w : null;
};

for (const seed of FUZZ_SEEDS) {
  if (FUZZ_GESTURES === 0) continue;
  const random = makePrng(seed);
  let centre = await openFuzzBloom(seed);
  if (!centre) {
    await file(
      { w: `fuzz seed ${seed}`, kanji: null },
      'fuzz-start',
      'a deterministic visible word opens a held constellation',
      'dead',
      'could not open the seeded starting bloom',
      { state: 'fuzz', seed, step: 0 },
    );
    continue;
  }

  for (let step = 1; step <= FUZZ_GESTURES; step++) {
    const actionNames = ['pinch-out', 'pinch-in', 'pan', 'cancel', 'theme', 'slow-drag', 'sat-reveal', 'water-release'];
    let action = actionNames[Math.floor(random() * actionNames.length)];
    const beforeWorld = await page.evaluate(worldProbe);
    const beforeCentre = await page.evaluate(wordProbe(centre));
    const scaleBefore = ['pinch-out','pinch-in'].includes(action) && SCALE_NAVIGATION === 'hosted' ? await beginScaleSpread(centre) : null;
    const errorsBefore = pageErrors.length;
    let actionDetail = '';
    let actionSpecificOk = true;
    let coordinates = null;

    if (action === 'pinch-out') {
      const radius = 82 + Math.floor(random() * 20);
      coordinates = { cx: 195, cy: 430, fromRadius: 42, toRadius: radius };
      await pinchAt(195, 430, 42, radius, 150, 4);
      await page.waitForTimeout(180);
      if (scaleBefore) await returnScaleSpread({w:centre,kanji:(centre.match(/[\u4e00-\u9fff]/g)??[]).length}, scaleBefore, `fuzz:${seed}:${step}`);
    } else if (action === 'pinch-in') {
      const radius = 38 + Math.floor(random() * 12);
      coordinates = { cx: 195, cy: 430, fromRadius: 94, toRadius: radius };
      await pinchAt(195, 430, 94, radius, 150, 4);
      await page.waitForTimeout(180);
      if (scaleBefore) {
        const contracted = await scaleSurfaceFacts();
        actionSpecificOk = contracted.view === 'drift' && contracted.active && !contracted.inert &&
          contracted.centre === centre && isDeepStrictEqual(contracted.place, scaleBefore.facts.place);
        actionDetail = JSON.stringify({before:scaleBefore.facts,contracted});
      }
    } else if (action === 'pan') {
      const water = await waterPoint();
      const dx = random() < 0.5 ? -36 : 36;
      const dy = random() < 0.5 ? -24 : 24;
      coordinates = { x0: water.x, y0: water.y, x1: water.x + dx, y1: water.y + dy };
      await dragAt(water.x, water.y, water.x + dx, water.y + dy, 150, 4);
      await page.waitForTimeout(180);
    } else if (action === 'cancel') {
      const x = 70 + Math.floor(random() * 250);
      const y = 190 + Math.floor(random() * 440);
      coordinates = { x, y };
      await touch('touchStart', [[x, y]]);
      await page.waitForTimeout(35);
      await touch('touchCancel', []);
      await page.waitForTimeout(120);
    } else if (action === 'theme') {
      // fire the seal's handler directly — it is hidden on the 銀河 hero
      await page.evaluate(() => document.getElementById('theme').click());
      await page.waitForTimeout(140);
      currentTheme = (await page.locator('#theme').textContent()) ?? currentTheme;
    } else if (action === 'slow-drag') {
      if (!beforeCentre.exists || !beforeCentre.onScreen) {
        actionSpecificOk = false;
        actionDetail = 'held centre was not aimable before the drag';
      } else {
        const dx = beforeCentre.x > 230 ? -30 : 30;
        coordinates = { x0: beforeCentre.x, y0: beforeCentre.y, x1: beforeCentre.x + dx, y1: beforeCentre.y + 8 };
        const trayBefore = beforeWorld.tray;
        await dragAt(beforeCentre.x, beforeCentre.y, beforeCentre.x + dx, beforeCentre.y + 8, 440, 7);
        await page.waitForTimeout(220);
        actionSpecificOk = (await page.evaluate(worldProbe)).tray === trayBefore;
        actionDetail = actionSpecificOk ? '' : 'slow drag changed the judgment tray';
      }
    } else if (action === 'sat-reveal') {
      await page.waitForTimeout(500);
      const satellite = await page.evaluate(`(() => {
        const candidates = [...document.querySelectorAll('#drift-layer .word.bsat:not(.glossed)')].map((el) => {
          const r = el.getBoundingClientRect();
          return { w: el.querySelector('.base')?.textContent ?? '', x: r.left + r.width / 2, y: r.top + r.height / 2, r };
        }).filter((candidate) => candidate.w && candidate.r.width > 0 && candidate.r.left > 28 &&
          candidate.r.right < 362 && candidate.r.top > 145 && candidate.r.bottom < 710);
        const candidate = candidates.find((entry) =>
          !candidates.some((other) => other !== entry && Math.hypot(other.x - entry.x, other.y - entry.y) < 38));
        return candidate ? { w: candidate.w } : null;
      })()`);
      const revealAim = satellite ? await aimWord(satellite.w, 'bsat', false) : null;
      if (!satellite || !revealAim?.aimable) {
        action = 'cancel-fallback';
        await touch('touchStart', [[195, 430]]);
        await page.waitForTimeout(35);
        await touch('touchCancel', []);
        await page.waitForTimeout(120);
      } else {
        coordinates = { x: revealAim.x, y: revealAim.y, satellite: satellite.w };
        await tapAt(revealAim.x, revealAim.y);
        await page.waitForTimeout(500);
        const revealed = await page.evaluate(wordProbe(satellite.w));
        const afterReveal = await page.evaluate(worldProbe);
        const priorExists = (await page.evaluate(wordProbe(centre))).exists;
        actionSpecificOk = hostedAnswer(satellite.w, revealed, afterReveal) && afterReveal.bloomCentre === satellite.w && priorExists;
        actionDetail = `satellite=${satellite.w}; rung=${revealed.rung}; priorExists=${priorExists}`;
        if (actionSpecificOk) { await finishHostedVisit(satellite.w); centre = satellite.w; }
      }
    } else {
      const water = await waterPoint();
      coordinates = { x: water.x, y: water.y };
      await tapAt(water.x, water.y);
      await page.waitForTimeout(500);
      const released = await page.evaluate(worldProbe);
      const prior = await page.evaluate(wordProbe(centre));
      actionSpecificOk = released.bloomCentre == null && !released.depthOpen && prior.exists;
      actionDetail = `centre=${released.bloomCentre ?? 'none'}; depthOpen=${released.depthOpen}; priorExists=${prior.exists}`;
    }

    const afterWorld = await page.evaluate(worldProbe);
    const afterCentre = await page.evaluate(wordProbe(centre));
    const preservesHeld =
      action === 'water-release'
        ? actionSpecificOk
        : actionSpecificOk && afterWorld.bloomCentre === centre && afterCentre.exists;
    const noNewErrors = pageErrors.length === errorsBefore;
    const actionOk = preservesHeld && noNewErrors;
    await file(
      { w: centre, kanji: (centre.match(/[\u4e00-\u9fff]/g) ?? []).length },
      `fuzz-${action}`,
      action === 'water-release'
        ? 'deliberate water tap releases the constellation without deleting its planet'
        : 'camera/state action preserves the held planet and emits no runtime error',
      actionOk ? 'ok' : actionSpecificOk ? 'dismissed' : 'misfired',
      actionDetail || `centre=${afterWorld.bloomCentre ?? 'none'}; exists=${afterCentre.exists}; newErrors=${pageErrors.length - errorsBefore}`,
      { state: 'fuzz', seed, step, coordinates },
    );
    if (!actionOk) break;
    fuzzCompleted.set(seed, step);

    if (action === 'water-release' && step < FUZZ_GESTURES) {
      centre = await openFuzzBloom(seed);
      if (!centre) {
        await file(
          { w: `fuzz seed ${seed}`, kanji: null },
          'fuzz-reopen',
          'the next deterministic fuzz segment can reopen a held constellation',
          'dead',
          `failed after step ${step}`,
          { state: 'fuzz', seed, step },
        );
        break;
      }
    }
  }
}

/* --------------------------------------------------- optional ambient soak */
if (SOAK_MS > 0) {
  await boot();
  const errorsBeforeSoak = pageErrors.length;
  await page.waitForTimeout(SOAK_MS);
  const candidate = await pickOne(new Set());
  let responsive = Boolean(candidate);
  let observed = null;
  if (candidate) {
    const before = await page.evaluate(wordProbe(candidate.w));
    await tapAt(before.x, before.y);
    await page.waitForTimeout(850);
    observed = await page.evaluate(worldProbe);
    responsive = observed.bloomCentre === candidate.w;
  }
  const soakOk = responsive && pageErrors.length === errorsBeforeSoak;
  soakProbe = {
    status: soakOk ? 'probe-verified' : 'failed',
    durationMs: SOAK_MS,
    postSoakBattery: 'single tap+bloom smoke; full matrix rerun remains a separate obligation',
    observed,
  };
  await file(
    { w: candidate?.w ?? 'ambient soak', kanji: candidate?.kanji ?? null },
    'soak-resume',
    `${SOAK_MS}ms ambient soak leaves Drift responsive and page-error-free`,
    soakOk ? 'ok' : 'error',
    `responsive=${responsive}; newPageErrors=${pageErrors.length - errorsBeforeSoak}`,
    { state: 'soak' },
  );
}

} catch (error) {
  fatalError = error instanceof Error ? { message: error.message, stack: error.stack ?? null } : { message: String(error), stack: null };
  console.error(fatalError.stack ?? fatalError.message);
} finally {
  if (browser) {
    try {
      await browser.close();
    } catch (error) {
      pageErrors.push(`browser close failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await new Promise((resolveClose) => server.close(resolveClose));

  const uniquePageErrors = [...new Set(pageErrors)];
  for (const message of uniquePageErrors) {
    cases.push({
      word: 'runtime',
      kanji: null,
      theme: currentTheme,
      gesture: 'page-error',
      expected: 'zero pageerror or console error events',
      outcome: 'error',
      detail: message,
      shot: null,
      state: 'runtime',
    });
  }
  if (fatalError) {
    cases.push({
      word: 'verifier',
      kanji: null,
      theme: currentTheme,
      gesture: 'fatal-error',
      expected: 'the complete selected sweep writes a receipt',
      outcome: 'error',
      detail: fatalError.message,
      shot: null,
      state: 'instrument',
    });
  }

  const clusters = {};
  for (const c of cases) {
    if (c.outcome === 'ok') continue;
    const key = `${c.gesture} → ${c.outcome}`;
    (clusters[key] ??= []).push(c);
  }
  const total = cases.length;
  const bad = cases.filter((c) => c.outcome !== 'ok').length;
  const chainViolations = cases.filter((entry) => entry.gesture === 'chain-hop' && entry.outcome !== 'ok').length;
  const fuzzCases = cases.filter((entry) => entry.gesture.startsWith('fuzz-'));
  const fuzzViolations = fuzzCases.filter((entry) => entry.outcome !== 'ok').length;
  const fuzzVerified =
    new Set(FUZZ_SEEDS).size >= 3 &&
    FUZZ_GESTURES >= 400 &&
    FUZZ_SEEDS.every((seed) => (fuzzCompleted.get(seed) ?? 0) >= 400) &&
    fuzzViolations === 0;
  const primaryWords = JSON.parse(readFileSync(resolve(TOOL_DIR, '..', '..', 'drift', 'data', 'wbig.json'), 'utf8'));
  const primaryKana = primaryWords.filter((entry) => !/[\u4e00-\u9fff]/.test(entry[0])).length;
  const encodedGestures = [...new Set(cases.map((entry) => entry.gesture))].sort();
  const fullMatrixGaps = [
    '>=200 nodes across family-size, residency, fragility, glyph, radical, particle, and dive-depth strata',
    'third tap, long press, four-direction/two-speed drag, both flicks, open-water pinch, twist, pan/release, and depth-1/depth-2 gestures',
    'all five themes across the full node × gesture × state matrix',
    ...(!fuzzVerified ? ['three replayable 400-gesture fuzz seeds'] : []),
    'a full encoded battery after the five-minute soak',
    'two consecutive dry full-matrix runs',
  ];
  const chainVerified = CHAIN_HOPS >= 25 && chainCompleted >= 25 && chainStrata.size >= 2 && chainViolations === 0;
  const report = {
    schemaVersion: 2,
    runId: process.env.KAIRO_GATE_RUN_ID || randomUUID(),
    runtime: { engine: 'chromium', version: browser?.version() || null },
    generated: 'drift-consistency sweep v2',
    startedAt,
    finishedAt: new Date().toISOString(),
    sourceSha: process.env.GITHUB_SHA ?? null,
    sourceSha256,
    artifact: { path: CORRIDOR, sha256: JSON.parse(readFileSync(resolve(CORRIDOR, 'build-identity.json'), 'utf8')).artifactSha256 },
    mode: MODE,
    configuration: {
      words: N_WORDS,
      scaleNavigation: SCALE_NAVIGATION,
      chainHops: CHAIN_HOPS,
      fuzzSeeds: FUZZ_SEEDS,
      fuzzGesturesPerSeed: FUZZ_GESTURES,
      soakMs: SOAK_MS,
      viewport: { width: 390, height: 844, deviceScaleFactor: 2 },
      browser: process.env.CHROMIUM_PATH ? 'explicit CHROMIUM_PATH' : 'playwright pinned chromium',
    },
    gate: {
      scope: MODE === 'fast' ? 'bounded PR regression slice' : 'expanded A0 evidence run (not full acceptance authority)',
      status: bad === 0 ? 'pass' : 'fail',
      exitCode: bad === 0 ? 0 : 1,
      promotionRule: 'pass iff every executed case is ok, no page/console/fatal errors occur, and requested sample counts complete',
    },
    totals: { total, ok: total - bad, violations: bad, pageErrors: uniquePageErrors.length },
    coverage: {
      matrix: {
        requestedWords: N_WORDS,
        completedWords: matrixWordsTested,
        encodedGestures,
        encodedStates: ['surface', 'bloom', 'lock', 'front-door', ...(SOAK_MS ? ['soak'] : [])],
        themes: ['北斎', '夜'],
      },
      lexicalInventory: { primaryWords: primaryWords.length, primaryKanaOnly: primaryKana },
      deterministicKanaAndEquivalenceStratum: strataProbe,
      chain: {
        requestedHops: CHAIN_HOPS,
        completedHops: chainCompleted,
        observedStrata: [...chainStrata].sort(),
        violations: chainViolations,
      },
      fuzz: {
        status: fuzzVerified ? 'verified' : fuzzViolations ? 'failed' : FUZZ_GESTURES ? 'sampled' : 'not-run',
        seedsRequested: FUZZ_SEEDS,
        gesturesPerSeed: FUZZ_GESTURES,
        completedBySeed: Object.fromEntries(fuzzCompleted),
        violations: fuzzViolations,
        replay: 'rerun with the recorded --fuzz-seeds and --fuzz-gestures; each seeded page also receives deterministic Math.random',
        obligation: '3 × 400 seeded, replayable gestures',
      },
      soak: soakProbe,
    },
    acceptance: {
      A1_fullMatrixTwice: { status: 'not-proven', gaps: fullMatrixGaps },
      A2_chain25: {
        status: chainVerified ? 'verified' : chainViolations ? 'failed' : 'not-proven',
        reason: chainVerified
          ? '25 consecutive hops completed across at least two observed strata'
          : `${chainCompleted}/${Math.max(25, CHAIN_HOPS)} required hops; strata=${[...chainStrata].sort().join(',') || 'none'}`,
      },
      A3_fuzz3x400: {
        status: fuzzVerified ? 'verified' : fuzzViolations ? 'failed' : 'not-proven',
        reason: fuzzVerified
          ? 'at least three distinct seeds completed 400 invariant-checked gestures each'
          : `${FUZZ_SEEDS.length} seed(s) selected at ${FUZZ_GESTURES} gestures; completed=${JSON.stringify(Object.fromEntries(fuzzCompleted))}`,
      },
      A4_soak5mThenFullBattery: {
        status: soakProbe.status === 'failed' ? 'failed' : 'not-proven',
        reason: SOAK_MS >= 300_000
          ? 'five-minute ambient probe ran, but the complete post-soak matrix remains unencoded'
          : `selected soak was ${SOAK_MS}ms; acceptance requires 300000ms plus the full battery`,
      },
      A5_corridor: { status: 'not-run', reason: 'verify-corridor.mjs is a separate gate' },
      A6_operatorWalk: { status: 'human-only', reason: 'the verifier cannot self-grant the operator criterion' },
    },
    fatalError,
    pageErrors: uniquePageErrors,
    clusters: Object.fromEntries(Object.entries(clusters).map(([key, list]) => [key, list.length])),
    cases,
  };

  console.log(`\n==== sweep: ${total} cases · ${total - bad} ok · ${bad} violations · ${uniquePageErrors.length} page errors ====`);
  for (const [key, list] of Object.entries(clusters).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`  ${String(list.length).padStart(3)} × ${key}   e.g. ${list.slice(0, 4).map((c) => c.word).join('・')}`);
  }
  writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(`report → ${OUT}\nshots  → ${SHOTS}`);
  process.exitCode = bad === 0 ? 0 : 1;
}
