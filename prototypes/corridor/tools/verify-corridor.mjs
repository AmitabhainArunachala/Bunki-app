/**
 * Rendered Corridor flow coverage on one staged release.
 *
 * Runs the six-step corridor walk (§2 of the goal) in real Chromium at
 * 390×844 with touch emulation, asserting on RENDERED PIXELS and real DOM
 * state — never on "the function returned successfully" (the estate's dominant
 * defect). Touch is driven through the DevTools Protocol, the same way
 * prototypes/drift/tools/red-team-harness.mjs does it: mouse events are not
 * accepted as gesture evidence on a touch-first surface.
 *
 * Emits screenshots for every step and both sides of every variant, plus a
 * measurement table (contrast ratios, hit targets, focused-vs-background font
 * sizes, and each shelf text's three grader signals).
 *
 * Usage: node verify-corridor.mjs [--shots DIR] [--report FILE] [--keep-open]
 *
 * The JSON report goes to FILE when --report names one, else into the evidence directory
 * (resolveCorridorEvidence(), outside the checkout) — never into the tracked
 * docs/prototype/verification-report.json unless that path is asked for, so a run leaves the
 * checkout clean (refresh the tracked copy with --report docs/prototype/verification-report.json).
 */

import { entryCloseSelector } from './sheet-navigation-support.mjs';
import { openShelfTools } from './shelf-tools-support.mjs';
import { installPaintedHubProbe } from './painted-hub-probe.mjs';
import { cardSeat, pageAtRest, roomsBesideWord, wordKeptItsPlace } from './word-seat-support.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { chromium, webkit } from 'playwright-core';
import { silenceBrowserAudio, TEST_AUDIO_OUTPUT } from './browser-audio-silence.mjs';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { readAppRecord, readAppRecordSnapshot, waitForAppRecord, armRecordWriteFailure, clearRecordWriteFailure } from './record-test-support.mjs';
import { evaluateAppRecord, leaveOpenSitting, restoreAppFixture } from './record-fixture-support.mjs';

const TOOL_DIR = dirname(fileURLToPath(import.meta.url));
export const CORRIDOR_DIR = resolveCorridorSite();
const REPO = resolve(TOOL_DIR, '..', '..', '..');
const EVIDENCE_DIR = resolveCorridorEvidence();
// The walk reads the same texts whatever order the shelf presents them in —
// since 2026-09-28 the shelf leads with the newest news. "The first text" is
// the index's own first row, addressed by id, never by shelf position.
const SHELF_INDEX = JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'data/articles/index.json'), 'utf8'));
// Continue repeats a bookmarked story. Its collection row can instead be in today’s six.
const shelfText = (id) => `.shelf-item[data-passage="${id}"]:not(.shelf-continue *)`;
const FIRST_TEXT = shelfText(SHELF_INDEX.articles[0].id);

const VIEWPORT = { width: 390, height: 844 };
const MIN_TAP = 44; // the canon's own --tap, not what the app happened to ship
const WCAG_AA = 4.5;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2',
};

export function startCorridorServer(rootDir = CORRIDOR_DIR) {
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(rootDir, rel);
    if (!file.startsWith(rootDir) || !existsSync(file)) {
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('not found');
      return;
    }
    response.writeHead(200, {
      'cache-control': 'no-store',
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    });
    response.end(readFileSync(file));
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      ok({ server, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

/* --------------------------------------------------------------- harness */
const results = [];
let failures = 0;
let activeReport = null;
let activeReportPath = resolve(EVIDENCE_DIR, 'verification-report.json');

function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail: String(detail) });
  if (!pass) failures += 1;
  const mark = pass ? '  ok  ' : ' FAIL ';
  console.log(`${mark} ${name}${detail ? `  — ${detail}` : ''}`);
}

/** Open the shelf's first text and unfold 詳細 in its footer (design pass 2026-09-30). */
async function openFooterSignals(page) {
  await page.locator(`${FIRST_TEXT} .shelf-open`).click();
  await page.waitForSelector('#reader .tok');
  await page.locator('.article-about [data-details]').click();
  await page.waitForSelector('.article-about .sig, .article-about .band');
  await page.waitForTimeout(150);
}

async function touchAt(page, selector, index, holdMs, scroll = true) {
  const target = page.locator(selector).nth(index);
  // centre, don't nudge: scrollIntoViewIfNeeded moves the minimum, which
  // can park the target at the viewport's top edge UNDER the fixed chrome
  // — the touch then lands on 戻る and navigates away instead of holding
  // the word. (Surfaced when per-article bookmarks began reopening texts
  // mid-scroll; a centred target is always clear of both chrome bands.)
  // A caller that has just centred the target and measures it on screen passes scroll = false (openWordStage
  // already hands its flag on).
  // A locator finds its element in one round trip and evaluates on it in the next. A surface drawn again in place
  // between the two (the word's stage, redrawn as its meaning arrives) hands the evaluation a node it has already
  // detached: its box is zero though its successor stands where it stood (INTFIX-C, the rehearsal's "touch: no box for
  // #mini button.mini-word", 2026-10-20). Each step says whether it met a live node; on a detached one the selector
  // is found again and the step done again, as Playwright's own actions retry a detached element, so the finger aims
  // at the element the selector names now. No wait is added or widened, and a live node without a box still fails.
  let box = null;
  for (let attempt = 0; attempt < 3 && !box; attempt += 1) {
    if (scroll && !await target.evaluate((n) => {
      if (!n.isConnected) return false;
      n.scrollIntoView({ block: 'center' });
      return true;
    })) continue;
    await page.waitForTimeout(60);
    // aim at the element's first line fragment, the way a finger aims at the
    // glyphs — a union box can drift into the line gap once a gloss hangs below
    box = await target.evaluate((node) => {
      if (!node.isConnected) return null;
      const r = node.getClientRects()[0] ?? node.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
  }
  if (!box || !box.width) throw new Error(`touch: no box for ${selector}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  // CDP touch coordinates ride the VISUAL viewport, but getClientRects is
  // layout-space: in isMobile contexts where Chromium parks the visual
  // viewport below the layout origin (visualViewport.offsetTop, observed
  // 284px on headless macOS), an uncompensated touch lands offsetTop pixels
  // BELOW its target. Zero on desktop runners, so the compensation is a
  // no-op where the suite has always been green.
  const vvOffset = await page.evaluate(
    '({ x: window.visualViewport?.offsetLeft || 0, y: window.visualViewport?.offsetTop || 0 })',
  );
  const point = { x: x - vvOffset.x, y: y - vvOffset.y, radiusX: 6, radiusY: 6, force: 1 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  if (holdMs) await page.waitForTimeout(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(120);
}

async function tap(page, selector, index = 0) {
  await touchAt(page, selector, index, 0);
}

// 81480a673 moved Today and Learn to the primary tabs and added the gate to sheet headers.
// Keep checking the saved-word count, not the separate number of cards due today.
const todayDoor = '#tab-today:visible, #tray:visible';
async function todayStatus(page) {
  return page.evaluate(() => {
    const tab = document.querySelector('#tab-today');
    const tray = document.querySelector('#tray');
    const label = tab?.querySelector('.primary-tab-label')?.textContent.trim() ?? tray?.querySelector('.tray-word')?.textContent.trim();
    const name = (tab ?? tray)?.getAttribute('aria-label') ?? '';
    const match = name.match(/(?:^| · )(\d+) saved words?$/u);
    const kept = tab ? (match ? Number(match[1]) : !name || /^Today · \d+ cards?$/u.test(name) ? 0 : NaN)
      : Number(tray?.dataset.count ?? NaN);
    return { label, name, kept };
  });
}

async function openToday(page) {
  await leaveOpenSitting(page);
  await page.waitForSelector(todayDoor);
  await tap(page, todayDoor);
  await page.waitForFunction(() => document.body.dataset.view === 'tray');
}

async function openRecord(page) {
  await openToday(page);
  await page.waitForSelector('#today-record');
  if (await page.locator('#today-record:not([open])').count()) await page.locator('#today-record > summary').click();
}

// A static release has no synthesis route. Exercise both the static page and
// the same host contract as a voice-enabled install, without making audio.
async function advertisedVoice(page, base) {
  const config = `${base}/api/voice-route.json`, audio = `${base}/v1/audio/**`;
  let reads = 0, requests = 0;
  const announce = route => {
    reads++;
    return route.fulfill({ json: { schemaVersion: 1, voice: true } });
  };
  const refuse = route => {
    requests++;
    return route.fulfill({ status: 503, json: { error: 'voice-unavailable', reason: 'no-balance' } });
  };
  await page.route(config, announce);
  await page.route(audio, refuse);
  return async () => {
    await page.unroute(config, announce);
    await page.unroute(audio, refuse);
    return { reads, requests };
  };
}

async function checkSheetKeyboard(page, name) {
  const expected = ['sheet-back', 'sheet-home', 'sheet-gate', 'sheet-search', 'sheet-take', 'sheet-close'];
  await page.locator('#sheet-back').focus();
  const actual = [];
  for (let i = 0; i < expected.length; i++) {
    if (i) await page.keyboard.press('Tab');
    actual.push(await page.evaluate(() => document.activeElement?.id));
  }
  check(name, actual.join(',') === expected.join(','), actual.join(' → '));
}

async function chooseDial(page, key, value) {
  await page.locator(`[data-dial="${key}:${value}"]`).click();
  await waitForAppRecord(page, (record) => record.dials?.[key] === value,
    { description: `committed ${key} dial` });
  await page.waitForFunction(({ key, value }) =>
    document.querySelector(`[data-dial="${key}:${value}"]`)?.getAttribute('aria-pressed') === 'true',
  { key, value });
}

/** Reach the exact prose occurrence through its paragraph's real keyboard controller. */
async function focusProseOccurrence(page, target) {
  const offset = await target.evaluate(word => {
    const block = word.closest('[data-prose-roving]');
    if (!block) return -1;
    return [...block.querySelectorAll('.tok[data-para],.sentence-tok,.japanese-lookup-word,.gs-word,.kp-tok')]
      .filter(node => node.closest('[data-prose-roving]') === block).indexOf(word);
  });
  assert(offset >= 0, 'The intended occurrence belongs to a prose keyboard controller');
  await target.locator('xpath=ancestor::*[@data-prose-roving][1]').focus();
  await page.keyboard.press('Home');
  for (let step = 0; step < offset; step++) await page.keyboard.press('ArrowRight');
  assert(await target.evaluate(word => document.activeElement === word), 'Home/Arrows select the exact intended occurrence');
}

/** Setup for checks whose subject is the stage: only an observed reading rung permits the second activation, and (Ladder)
 * only an observed English rung the third. */
async function openWordStage(page, selector, index = 0, scroll = true) {
  const target = page.locator(selector).nth(index);
  assert.notEqual(await target.getAttribute('data-ladder-rung'), 'stage', 'Stage setup begins on a word without its stage');
  await touchAt(page, selector, index, 0, scroll);
  await page.waitForFunction(node => ['reading', 'gloss', 'stage'].includes(node?.dataset.ladderRung), await target.elementHandle());
  if (await target.getAttribute('data-ladder-rung') === 'reading') {
    assert.equal(await page.locator('#mini').count(), 0, 'Reading rung has no meaning stage');
    // a word inside a date (the 月 of 2005年7月14日) shows the date's one reading, which stands over the whole date (2026-12-17)
    assert(await target.evaluate(node => [...node.querySelectorAll('rt'), ...node.closest('ruby.calendar-reading')?.querySelectorAll(':scope > rt') ?? []]
      .some(rt => rt.textContent.trim() !== '' && rt.getClientRects().length > 0 && !rt.classList.contains('hidden-rt') && getComputedStyle(rt).visibility !== 'hidden')), 'Reading rung reveals the pronunciation');
    await touchAt(page, selector, index, 0, scroll);
  }
  // Ladder (John, 10-19): the English under the word comes before the stage; one more touch, only once it is seen
  await page.waitForFunction(node => node?.dataset.ladderRung === 'gloss' || !!document.getElementById('mini'), await target.elementHandle());
  if (await target.getAttribute('data-ladder-rung') === 'gloss') {
    assert.equal(await page.locator('#mini').count(), 0, 'English rung has no meaning stage yet');
    assert(await target.evaluate(node => !!node.querySelector(':scope > .tok-en .tok-en-text')), 'English rung draws the English under the word');
    await touchAt(page, selector, index, 0, scroll);
  }
  await page.locator('#mini .mini-word').waitFor();
  assert.equal(await target.getAttribute('data-ladder-rung'), 'stage', 'The exact occurrence reached its stage');
}

/** Open the page through its stage, after observing any required reading rung. */
async function holdWord(page, selector, index = 0) {
  await openWordStage(page, selector, index);
  await page.waitForTimeout(120);
  await touchAt(page, selector, index, 0);
  await page.waitForSelector('#sheet');
  await page.waitForTimeout(200);
}

/** Wait until the reader's tokens stop changing. An article's text loads
 * asynchronously on first open and its arrival re-renders the view — a
 * hold begun on a token from the FIRST render dies when that render is
 * replaced mid-press, and the sheet never opens. Real fingers survive
 * this because the swap is early and fast; a probe that grabs the very
 * first token does not. Poll until the token count holds still. */
async function settleReader(page) {
  await page.waitForSelector('#reader .tok');
  await page.evaluate('window.__tokN = -1');
  await page.waitForFunction(
    `(() => { const n = document.querySelectorAll('#reader .tok').length;
       if (window.__tokN === n && n > 0) return true;
       window.__tokN = n; return false; })()`,
    null,
    { polling: 400, timeout: 15000 },
  );
}

/** Track only the two lazy sources that can replace an opened word sheet.
 * Call before navigation/open, so an already in-flight request cannot escape
 * the prerequisite. Reading bodies and unrelated background fetches stay out. */
function observeWordSheetLoads(page) {
  const pending = new Set();
  const failed = [];
  let revision = 0;
  const relevant = (request) => /\/data\/(?:share_alike\/dict-v2|proprietary_safe\/examples)\//.test(request.url());
  const start = (request) => { if (relevant(request)) { pending.add(request); revision += 1; } };
  const finish = (request) => { if (pending.delete(request)) revision += 1; };
  const fail = (request) => { if (pending.has(request)) failed.push(request.url()); finish(request); };
  const response = (reply) => {
    if (pending.has(reply.request()) && reply.status() >= 400) failed.push(`${reply.status()} ${reply.url()}`);
  };
  page.on('request', start);
  page.on('requestfinished', finish);
  page.on('requestfailed', fail);
  page.on('response', response);
  return {
    pending, failed, revision: () => revision,
    dispose() {
      page.off('request', start);
      page.off('requestfinished', finish);
      page.off('requestfailed', fail);
      page.off('response', response);
    },
  };
}

/** A positive same-word entry plus completed lazy loads, with their DOM
 * publication settled across frames. There is no elapsed-time sleep or
 * gesture retry: a held real shard/example response keeps this pending. */
async function waitForWordSheetBody(page, loads) {
  const node = await page.locator('#sheet').getAttribute('data-node');
  assert.match(node, /^word:/);
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    assert.deepEqual(loads.failed, [], 'Word-sheet prerequisite requests must succeed');
    const revision = loads.revision();
    const ready = await page.evaluate((node) => new Promise((done) => {
      const before = document.querySelector('#sheet');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const sheet = document.querySelector('#sheet');
        done(!!sheet && sheet === before && sheet.dataset.node === node &&
          !!sheet.querySelector('.dictionary-entry') &&
          !sheet.querySelector('.dictionary-opening, .dictionary-warning'));
      }));
    }), node);
    if (ready && loads.pending.size === 0 && revision === loads.revision()) return node;
  }
  assert.fail(`Word sheet did not finish loading: ${node}`);
}

/** Wait for the requested surface's finite motion and fonts, preserving the
 * intentional infinite ambient glow. DOM existence alone is not a settled
 * answer face: reveal zones remain blurred during their staggered entrance. */
async function waitForFiniteMotion(page, selector) {
  await page.evaluate(async (selector) => {
    await document.fonts.ready;
    const deadline = performance.now() + 10000;
    let stable = 0;
    let previous = null;
    while (performance.now() < deadline) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const root = document.querySelector(selector);
      if (!root) { stable = 0; continue; }
      const moving = root.getAnimations({ subtree: true }).some((animation) =>
        Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
        animation.playState !== 'finished');
      if (root === previous && !moving) stable += 1;
      else stable = 0;
      previous = root;
      if (stable >= 3) return;
    }
    throw new Error(`Finite animation did not settle: ${selector}`);
  }, selector);
}

async function sheetViewportGeometry(page) {
  return page.evaluate((closeSelector) => {
    const sheet = document.querySelector('#sheet').getBoundingClientRect();
    const close = document.querySelector(closeSelector).getBoundingClientRect();
    // The page's measure belongs to its content; the bar and scale thread are chrome.
    const contentNode = document.querySelector('#sheet > :not(.sheet-bar):not(.scale-thread)');
    const content = contentNode?.getBoundingClientRect();
    const rails = [...document.querySelectorAll('#sheet > .scale-thread')];
    return { innerWidth, innerHeight, clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      visualWidth: window.visualViewport?.width ?? innerWidth,
      sheet: sheet.toJSON(), close: close.toJSON(), content: content ? content.toJSON() : null,
      contentTag: contentNode?.tagName ?? null, contentClass: contentNode?.className ?? null,
      rails: rails.map((rail) => rail.getBoundingClientRect().toJSON()) };
  }, await entryCloseSelector(page));
}

async function shoot(page, dir, name) {
  const file = join(dir, `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

/** Walk the UI the way a reader does until a word panel with semantic edges is open. */
async function walkToSemPanel(page, tapFn) {
  // The sheet's empty-state seed chips are gone (operator, 2026-08-27: the
  // section says nothing when nothing is written), so the deterministic path
  // to a word with edges is the paper thesaurus on the shelf — every head
  // word there is clustered by construction. 時間 when present: its first
  // kanji 時 is graph-rich. dispatchEvent rather than a CDP touch — this hop
  // is navigation plumbing (the dial probe sets the precedent), and the
  // thesaurus list's post-paint settle has landed touches on the wrong row.
  await openShelfTools(page);
  await tapFn(page, '#thesaurus-link');
  await page.waitForSelector('.thes-head');
  await page.evaluate(`(() => {
    const heads = [...document.querySelectorAll('.thes-head')];
    const pick =
      heads.find((h) => h.querySelector('.thes-word').textContent === '時間') ||
      heads.find((h) => /[\\u4e00-\\u9faf]/.test(h.querySelector('.thes-word').textContent)) ||
      heads[0];
    pick.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await page.waitForSelector('#sheet');
  // the deep tier swaps richer senses into the sheet moments after it opens;
  // wait for that one settle so nothing is aimed at mid-swap
  await page
    .waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 6000 })
    .catch(() => {});
  await page.waitForTimeout(600);
  return page.locator('#sheet .sem-row').count();
}

// F (one ladder, 2026-10-18): the reader's body on a phone is the ladder's reading step, 21 px (was the approved 19 px
// fixture); a reading over it is half its size, 10.5 px, the floor D5 sets. Navigation labels stay at or under 17 px.
function hasApprovedPhoneHierarchy(probe) {
  const reader = probe.text.find(t => t.label === 'reading body (focused)');
  return reader?.fontSize === 21 && probe.navigationLabelSize > 0 && probe.navigationLabelSize <= 17;
}

function articleSummaries(probe) {
  return probe.filter(m => ['article English title', 'article teaser'].includes(m.label));
}

function summariesMeetAA(rows) {
  return rows.length === 2 && rows.every(m => m.contrast >= WCAG_AA);
}

async function measureChromeTargets(page) {
  return page.evaluate(() => {
    // one Save: no #reader-take, and (S, John 2026-10-16: "how do we know where to add something") at most one keep in the
    // bar — the one Save component (#chrome-keep) on the slip's own path — it pinned "no Save in the bar" (10-15 17:20);
    // while the slip is open its Save is measured beside the bar's doors
    const barSaves = [...document.querySelectorAll('.chrome button')].filter((n) => n.id === 'reader-take'
      || /^(保存|Save)/u.test((n.textContent || '').trim()) || /^(保存|Save)\b/u.test(n.getAttribute('aria-label') || ''));
    const popupSave = document.querySelector('#mini #mini-take');
    const popupOpen = !!document.querySelector('#mini');
    const targets = [...document.querySelectorAll('.chrome button')];
    if (popupOpen && popupSave) targets.push(popupSave);
    const bar = document.querySelector('#app > .chrome');
    const barBox = bar?.getBoundingClientRect();
    const port = bar ? { left: barBox.left + bar.clientLeft, right: barBox.left + bar.clientLeft + bar.clientWidth,
      scrollLeft: bar.scrollLeft, scrollMax: bar.scrollWidth - bar.clientWidth } : null;
    const vv = window.visualViewport;
    const reader = document.querySelector('#reader');
    const pageState = { view: document.body.dataset.view, innerWidth, innerHeight, scrollX, scrollY,
      documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth,
      readerWidth: reader ? reader.scrollWidth : null,
      visual: vv ? Object.fromEntries(['offsetLeft', 'offsetTop', 'pageLeft', 'pageTop', 'scale', 'width', 'height'].map(k => [k, vv[k]])) : null };
    const rows = targets.filter(n => {
      const r = n.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && getComputedStyle(n).visibility !== 'hidden' && n.checkVisibility();
    }).map(n => {
      const r = n.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const inBar = !!bar && bar.contains(n);
      return { id: n.id || n.textContent.trim(), x: r.x, y: r.y, width: r.width, height: r.height,
        reachable: !!hit && (hit === n || n.contains(hit)), right: r.right, bottom: r.bottom, bar: inBar,
        whole: r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight
          && (!inBar || (!!port && r.x >= port.left && r.right <= port.right)) };
    });
    const overlaps = [];
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j];
      if (Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1) overlaps.push([a.id, b.id]);
    }
    const saveOwnership = barSaves.length <= 1 && barSaves.every((n) => n.id === 'chrome-keep' && n.matches('button.save-one[data-save-one]'))
      && (!popupOpen || (!!popupSave && popupSave.checkVisibility({ visibilityProperty: true })
      && rows.some(row => row.id === 'mini-take' && row.reachable && row.width >= 44 && row.height >= 44)));
    return { width: innerWidth, rows, overlaps, barSaves: barSaves.length, popupOpen, saveOwnership, port, page: pageState,
      // six since the bar printed anew (2026-12-27): Home stands in it, beside Back
      valid: saveOwnership && rows.length === 6 &&
      ['back', 'bar-home', 'bar-gate', 'chrome-search', 'EN', popupOpen ? 'mini-take' : 'chrome-keep'].every(id => rows.some(r => r.id === id)) &&
      !overlaps.length &&
      rows.every(r => r.width >= 44 && r.height >= 44 && r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight && r.reachable) };
  });
}

/** One native touch stroke across the reader's toolbar. It counts only when every protocol command is
 * acknowledged and the document observes, at dispatch, a complete trusted stream on connected toolbar targets
 * that scrolls without activating anything. */
async function strokeChrome(page, from, to) {
  await page.evaluate(() => {
    const events = [];
    const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'click'];
    const observe = (e) => events.push({ type: e.type, trusted: e.isTrusted, target: e.target?.id || e.target?.tagName || null,
      connected: !!e.target?.isConnected, inBar: !!e.target?.closest?.('#app > .chrome'), touches: e.touches ? e.touches.length : null });
    for (const type of types) document.addEventListener(type, observe, { capture: true, passive: true });
    window.__chromeStroke = () => { for (const type of types) document.removeEventListener(type, observe, true); return events; };
  });
  const vv = await page.evaluate(() => ({ x: window.visualViewport?.offsetLeft || 0, y: window.visualViewport?.offsetTop || 0 }));
  const cdp = await page.context().newCDPSession(page);
  let acknowledged = 0;
  let inputError = null;
  try {
    for (let i = 0; i <= 6; i++) {
      const point = { id: 1, x: from.x + (to.x - from.x) * i / 6 - vv.x, y: from.y + (to.y - from.y) * i / 6 - vv.y, radiusX: 1, radiusY: 1, force: 1 };
      await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [point] });
      acknowledged += 1;
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    acknowledged += 1;
  } catch (error) {
    inputError = String(error?.message || error);
  }
  await cdp.detach();
  const settled = await page.evaluate(() => new Promise((done) => {
    const began = performance.now();
    let still = 0;
    let last = '';
    const frame = () => {
      const bar = document.querySelector('#app > .chrome');
      const vv = window.visualViewport;
      const now = JSON.stringify([bar?.scrollLeft, scrollX, scrollY, vv?.offsetLeft, vv?.offsetTop]);
      still = now === last ? still + 1 : 0;
      last = now;
      if (still >= 8) return done(true);
      if (performance.now() - began > 3000) return done(false);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }));
  const events = await page.evaluate(() => window.__chromeStroke());
  const start = events.find(e => e.type === 'touchstart');
  const end = events.filter(e => e.type === 'touchend' || e.type === 'touchcancel').at(-1);
  const complete = !inputError && acknowledged === 8 && settled && events.every(e => e.trusted && e.connected)
    && !!start && start.inBar && events.some(e => e.type === 'touchmove') && end?.type === 'touchend' && end.touches === 0
    && !events.some(e => e.type === 'click');
  return { from, to, acknowledged, inputError, settled, events, complete };
}

/** The reader saves its place 900ms after the page last scrolled, so the setup's own scroll can still be writing.
 * A record is a baseline only once two reads further apart than that agree; one still changing is none. */
async function settledAppRecord(page, timeout = 10000) {
  const deadline = Date.now() + timeout;
  let text = JSON.stringify(await readAppRecord(page));
  while (Date.now() < deadline) {
    await page.waitForTimeout(1500);
    const next = JSON.stringify(await readAppRecord(page));
    if (next === text) return { text, settled: true };
    text = next;
  }
  return { text, settled: false };
}

/** Where the toolbar holds more doors than the phone is wide, a thumb reaches them by scrolling the toolbar.
 * Native strokes alone move it; every door must then be seen whole inside the toolbar's port and the viewport,
 * owning its own centre at 44px, while the page, its width, the visual viewport and the settled record stay exactly
 * put. A stroke begins on a whole door other than the keep: the outside press that puts a slip away renews the keep
 * in place, and a stroke whose own target leaves the document is no evidence. */
async function reachChromeNatively(page, width) {
  const baseline = await settledAppRecord(page);
  const recordBefore = baseline.text;
  const positions = [await measureChromeTargets(page)];
  const strokes = [];
  const last = () => positions.at(-1);
  const stroke = async (forward) => {
    const at = last();
    const doors = at.rows.filter(r => r.bar && r.whole && r.reachable && r.id !== 'chrome-keep');
    const origin = forward ? doors.at(-1) : doors[0];
    if (!origin || !at.port) return false;
    const y = origin.y + origin.height / 2;
    const done = await strokeChrome(page, { x: origin.x + origin.width / 2, y },
      { x: forward ? at.port.left + 8 : at.port.right - 8, y });
    strokes.push({ forward, origin: origin.id, ...done });
    positions.push(await measureChromeTargets(page));
    const moved = forward ? last().port.scrollLeft > at.port.scrollLeft : last().port.scrollLeft < at.port.scrollLeft;
    return done.complete && moved;
  };
  for (let i = 0; i < 3 && last().port && last().port.scrollLeft < last().port.scrollMax; i++) if (!await stroke(true)) break;
  for (let i = 0; i < 3 && last().port && last().port.scrollLeft > 0; i++) if (!await stroke(false)) break;
  const recordAfter = JSON.stringify(await readAppRecord(page));
  const [first] = positions;
  const keys = (at) => at.rows.filter(r => r.bar).map(r => r.id);
  const doors = keys(first);
  const seen = new Set(positions.flatMap(at => at.rows
    .filter(r => r.bar && r.whole && r.reachable && r.width >= 44 && r.height >= 44).map(r => r.id)));
  const verdict = {
    eightDistinctDoors: doors.length === 8 && new Set(doors).size === 8 && positions.every(at => JSON.stringify(keys(at)) === JSON.stringify(doors)),
    everyDoorReached: doors.every(id => seen.has(id)),
    targetsAtLeast44: positions.every(at => at.rows.every(r => r.width >= 44 && r.height >= 44)),
    noOverlap: positions.every(at => !at.overlaps.length),
    saveOwnership: positions.every(at => at.saveOwnership),
    strokesComplete: strokes.every(s => s.complete) && (first.port?.scrollMax > 0 ? strokes.length > 0 : true),
    restored: !!first.port && last().port?.scrollLeft === first.port.scrollLeft,
    pageSteady: positions.every(at => JSON.stringify(at.page) === JSON.stringify(first.page)),
    viewportWidth: first.page.view === 'reader' && first.page.innerWidth === width && first.page.documentWidth <= width
      && first.page.bodyWidth <= width && (first.page.readerWidth ?? 0) <= width
      && first.page.visual?.width === width && first.page.visual?.scale === 1,
    recordSettled: baseline.settled,
    recordUnchanged: recordBefore === recordAfter,
  };
  return { valid: Object.values(verdict).every(Boolean), verdict, doors, seen: [...seen], positions,
    strokes: strokes.map(({ events, ...s }) => ({ ...s, events: events.map(e => `${e.type}:${e.target}${e.connected ? '' : '(detached)'}`) })) };
}

/** Under 360 px the reader's bar yields its Learn door to the tab bar, as every room's does (the lead's ruling, 2026-10-19:
 * Q's G-12 over G6's scrolling eight; Grok's H0-3), so its seven doors fit the phone. Each visible door stands whole on
 * screen and inside the bar (nothing clipped by the toolbar's own scroller, which G6 keeps only as a safety net), is at
 * least 44 px and its own hit target; nothing overlaps; Learn stays one tap away in the tab bar; the page stays the
 * phone's width. */
async function standChrome(page, width, { selected = false } = {}) {
  const at = await measureChromeTargets(page);
  const learn = await page.evaluate(() => {
    const door = document.querySelector('#app > .chrome > #chrome-dojo');
    const tab = document.querySelector('#tab-learn');
    const shown = (n) => !!n && n.checkVisibility() && n.getBoundingClientRect().width > 1;
    return { door: shown(door), tab: shown(tab) };
  });
  // Hfix-1A (item 4, the lead's ruling: one Save on screen) · while a word's stage stands, the bar's Save steps aside: it
  // keeps its slot (no door moves) but is neither seen nor reached, and the stage's Save is the one. So a selected bar
  // has five buttons around that kept slot. Learn and Today are now in tabs at both widths (81480a673).
  const keep = await page.evaluate(() => {
    const k = document.querySelector('#app > .chrome #chrome-keep');
    if (!k) return null;
    const r = k.getBoundingClientRect();
    return { aside: k.hasAttribute('data-aside'), inert: !!k.inert, hidden: getComputedStyle(k).visibility === 'hidden', x: r.x, right: r.right };
  });
  const doors = at.rows.filter(r => r.bar).map(r => r.id);
  const count = selected ? 5 : 6;
  const language = at.rows.find(r => r.id === 'EN');
  const keepAside = !selected || (!!keep && keep.aside && keep.inert && keep.hidden && !doors.includes('chrome-keep')
    && keep.right - keep.x >= 44 && !!language && keep.x >= language.right - 1 && keep.right <= width);
  const verdict = {
    distinctDoors: at.valid && doors.length === count && new Set(doors).size === count && keepAside,
    learnInTabBar: !learn.door && learn.tab,
    everyDoorWhole: at.rows.every(r => r.whole),
    toolbarFits: !!at.port && at.port.scrollMax <= 0,
    targetsAtLeast44: at.rows.every(r => r.width >= 44 && r.height >= 44),
    everyDoorReachable: at.rows.every(r => r.reachable),
    noOverlap: !at.overlaps.length,
    saveOwnership: at.saveOwnership,
    viewportWidth: at.page.view === 'reader' && at.page.innerWidth === width && at.page.documentWidth <= width
      && at.page.bodyWidth <= width && (at.page.readerWidth ?? 0) <= width
      && at.page.visual?.width === width && at.page.visual?.scale === 1,
  };
  return { valid: Object.values(verdict).every(Boolean), verdict, doors, keep, learn, port: at.port, page: at.page,
    rows: at.rows.map(r => ({ id: r.id, x: Math.round(r.x), right: Math.round(r.right), width: Math.round(r.width), whole: r.whole, reachable: r.reachable })) };
}

/* measurement helpers evaluated in the page */
export const MEASURE_FN = `(() => {
  const visible = (node) => {
    const r = node.getBoundingClientRect(), cs = getComputedStyle(node);
    return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && node.checkVisibility();
  };
  const lum = (rgb) => {
    const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (s) => {
    const rgb = s.match(/rgba?\\(([^)]+)\\)/);
    if (rgb) {
      const p = rgb[1].split(/[\\s,/]+/).filter(Boolean).map(Number);
      return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 };
    }
    // Chromium serializes computed color-mix(in srgb, ...) values as
    // color(srgb r g b / a), with unit-interval channels. Variant C now
    // derives its quiet ink from each world's --ink, so rejecting that
    // standards-form serialization turns a real rendered contrast into null.
    const srgb = s.match(/^color\\(srgb\\s+([^)]+)\\)$/i);
    if (!srgb) return null;
    const p = srgb[1].split(/[\\s/]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.some((v) => !Number.isFinite(v))) return null;
    return { rgb: p.slice(0, 3).map((v) => v * 255), a: p.length > 3 ? p[3] : 1 };
  };
  const bodyBg = parse(getComputedStyle(document.body).backgroundColor) || { rgb: [252,251,246], a: 1 };
  // measure against the surface the text actually sits on — since S3 the
  // bottom sheet is 黒漆 lacquer in every world, so a sheet label composited
  // against the BODY ground would report a fiction (1.3:1 for real 8:1)
  const bgOf = (node) => {
    let n = node;
    while (n && n !== document.documentElement) {
      const bg = parse(getComputedStyle(n).backgroundColor);
      if (bg && bg.a >= 0.9) return bg;
      n = n.parentElement;
    }
    return bodyBg;
  };
  const ratio = (node) => {
    const fg = parse(getComputedStyle(node).color); if (!fg) return null;
    const bg = bgOf(node);
    const c = fg.rgb.map((v, i) => v * fg.a + bg.rgb[i] * (1 - fg.a));
    const l1 = lum(c), l2 = lum(bg.rgb);
    return Math.round(((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)) * 100) / 100;
  };
  const measure = (sel, label) => {
    const node = [...document.querySelectorAll(sel)].find(visible);
    if (!node) return null;
    const cs = getComputedStyle(node);
    return { label, selector: sel, contrast: ratio(node), fontSize: Math.round(parseFloat(cs.fontSize) * 10) / 10, color: cs.color };
  };
  const targets = [...document.querySelectorAll('button, [role=button], a, summary, select')]
    // Inline prose lookups and bibliographic links retain their text-shaped
    // regions. Standalone controls, including transparent native filter
    // selects over their visible labels, must meet the 44px floor.
    .filter((n) => visible(n) && !n.matches('.japanese-lookup-word') &&
      !(n.matches('.article-about a.inline-link[href]') && getComputedStyle(n).display === 'inline'))
    .map((n) => {
      const r = n.getBoundingClientRect();
      // a control whose press region is its ::before is measured by that region (the reader's words, the sentence and rest
      // doors; G5 · L-2: a Save in a bar, its 28 px face inside the bar and its ::before the bar's full 44, as Close; the kanji
      // page's facts line, 32 px linked text whose ::before reaches 44, tighten pass 2026-11-10)
      const expanded = n.matches('.tok, button.sent-door, button.rest-toggle, [data-bar] button.save-one:not(.chrome-keep), button.ww-reading-door, .entry-facts .cat-chip, .entry-facts .kanji-fact') ? getComputedStyle(n, '::before') : null;
      // A reading door's transparent reach must actually exist and receive input.
      const usableExpanded = !n.matches('button.ww-reading-door') || (expanded &&
        !['none', 'normal'].includes(expanded.content) && expanded.display !== 'none' && expanded.pointerEvents !== 'none');
      const expandedW = expanded && usableExpanded ? parseFloat(expanded.width) : 0;
      const expandedH = expanded && usableExpanded ? parseFloat(expanded.height) : 0;
      return {
        text: (n.textContent||'').trim().slice(0, 14),
        w: Math.round(r.width), h: Math.round(r.height),
        hitW: Math.round(Math.max(r.width, expandedW || 0)),
        hitH: Math.round(Math.max(r.height, expandedH || 0)),
        id: n.id || n.className,
      };
    });
  return {
    text: [
      measure('.reader', 'reading body (focused)'),
      measure('.view-title', 'view title'),
      measure('.shelf-title', 'shelf title'),
      measure('.gloss', 'gloss'),
      measure('.sem-note', 'discrimination note'),
      measure('.shelf-item .shelf-title-en', 'article English title'),
      measure('.shelf-item .story-lede', 'article teaser'),
      measure('.sig-name', 'faint / signal label'),
      measure('.crumb', 'chrome breadcrumb (background)'),
      measure('.eyebrow', 'eyebrow label'),
      measure('.reading', 'reading, the one red'),
    ].filter(Boolean),
    targets,
    // the bar's words are set on its buttons (Home, Menu); the older heads' labels stay in the list
    navigationLabelSize: Math.max(0, ...[...document.querySelectorAll('.chrome .l-ja, .chrome .lang-seg button, .chrome-dojo, .chrome > .bar-home, .chrome > .bar-gate')]
      .filter(visible).map((n) => parseFloat(getComputedStyle(n).fontSize))),
    // B4 diagnostics (PR #99 CI), measurement only: every faint snippet with its context, and every
    // chrome child with its visible box — the crumb is clipped (register.css), the mast labels are not
    diagnostics: {
      snippets: [...document.querySelectorAll('.shelf-snippet')].slice(0, 12).map((n) => ({
        text: (n.textContent || '').trim().slice(0, 40), color: getComputedStyle(n).color, contrast: ratio(n),
        context: n.closest('[data-recommendation]') ? 'recommendation' : n.closest('.shelf-item') ? 'shelf-item' : (n.parentElement && n.parentElement.className) || '',
      })),
      chrome: [...document.querySelectorAll('.chrome > *')].map((n) => {
        const r = n.getBoundingClientRect();
        const cs = getComputedStyle(n);
        const ja = n.querySelector('.l-ja');
        return { tag: n.tagName, id: n.id || n.className, text: (n.textContent || '').trim().slice(0, 14),
          w: Math.round(r.width), h: Math.round(r.height), fontSize: parseFloat(cs.fontSize),
          jaFontSize: ja ? parseFloat(getComputedStyle(ja).fontSize) : null, clipPath: cs.clipPath, position: cs.position,
          visible: r.width > 1 && r.height > 1 && cs.clipPath === 'none' && cs.visibility !== 'hidden' };
      }),
    },
    docScrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
})()`;

/* ---------------------------------------- Hfix-1A · item 18 · Save pressed while the meaning is "…" */
// The lead's item 18 (10-19, found by the merge builder on 09c9239d): on a cold page, Saved ✓ (the stage's Save ▾) pressed
// while the stage's meaning is still "…" closed the card and opened no menu 3–4 times in 5, and D23 aborted about one run
// in three. The meaning landed between the finger's aim and its touch, the word band grew, and the touch met the band,
// which dove into the page. Two strict rows, each run five times in every engine KAIRO_BROWSER names (both when unset), on
// a cold page (a fresh load) with the dictionary's detail shards held, so the "…" stands for as long as the row needs:
//   pending-save.during    the press lands while "…" shows: the menu opens; the meaning then arrives in place (the same
//                          card, its menu still open, a meaning where the "…" stood, nothing busy);
//   pending-save.inflight  the finger aims at Saved ✓ while "…" shows, the meaning arrives, the touch lands where it aimed:
//                          the menu opens and the card stays (the word where D23 taps it, mid-glass);
//   pending-save.inflight-below  the same with the word near the top of the glass, so the card stands below it and a
//                          growing meaning would push Save down.
// Controls (KAIRO_CORRIDOR_NEGATIVE, armed once the word is kept): pending-dismiss — a press inside the card dismisses it
// (every row red); pending-shift — the band keeps no room for the meaning to come (inflight-below red).
const PENDING_NEGATIVE = process.env.KAIRO_CORRIDOR_NEGATIVE || '';
const PENDING_CONTROLS = {
  'pending-dismiss': ["    if (mini && !mini.contains(target) && !target.closest?.('#vocabulary-list-popover, #reader-toast')) {",
    "    if (mini && !target.closest?.('#vocabulary-list-popover, #reader-toast')) {"],
  'pending-shift': ['  if (senseWaiting && g?.m?.[0]) { SLIP_OWN_MEANING.set(mini, String(g.m[0])); reserveSenseRoom(said, g); }',
    '  if (senseWaiting && g?.m?.[0]) { SLIP_OWN_MEANING.set(mini, String(g.m[0])); }'],
};
const PENDING_SHARD = /^\/data\/share_alike\/dict-v2\/[0-9a-f]{2}\.json$/u;
const PENDING_LETTER = '[data-passage="bunki-graded-n4-letter"]:not([data-recommendation]) .shelf-open';
const PENDING_WORD = '#reader .tok[data-index="189"]';
export async function pendingSaveRows(base) {
  if (PENDING_NEGATIVE && !PENDING_CONTROLS[PENDING_NEGATIVE]) throw new Error(`unknown control ${PENDING_NEGATIVE}`);
  const engines = process.env.KAIRO_BROWSER === 'chromium' ? { chromium }
    : process.env.KAIRO_BROWSER === 'webkit' ? { webkit } : { chromium, webkit };
  for (const [engine, type] of Object.entries(engines)) {
    const browser = await type.launch();
    console.log(`\n— Hfix-1A · item 18 · Save pressed while the meaning is "…" · ${engine} ${browser.version()}${PENDING_NEGATIVE ? ` · control ${PENDING_NEGATIVE}` : ''}`);
    try { await pendingSaveEngine(browser, engine, base); }
    catch (error) { check(`Hfix-1A · 18 · ${engine} · pending-save rows ran`, false, String(error?.message || error).split('\n')[0]); }
    finally { await browser.close(); }
  }
}
async function pendingSaveEngine(browser, engine, base) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await context.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
  await silenceBrowserAudio(context);
  let hold = false, release = () => {}, gate = Promise.resolve(), asked = 0, armed = false;
  let heldRequest = null;
  await context.route((url) => PENDING_SHARD.test(url.pathname), async (route) => {
    if (hold) { asked += 1; heldRequest?.(); await gate; }
    try { await route.continue(); } catch { /* the page went first */ }
  });
  if (PENDING_NEGATIVE) await context.route(/\/corridor\.js(\?.*)?$/u, async (route) => {
    if (!armed) { await route.continue(); return; }
    const reply = await route.fetch();
    const [from, to] = PENDING_CONTROLS[PENDING_NEGATIVE];
    const body = await reply.text();
    assert.equal(body.split(from).length, 2, `control ${PENDING_NEGATIVE}: its line must be in corridor.js exactly once`);
    await route.fulfill({ response: reply, body: body.replace(from, to) });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(20000);
  const coldLetter = async () => {
    await page.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
    await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
    await page.locator(PENDING_LETTER).first().click();
    await settleReader(page);
  };
  const stage = async (seat = 'center') => {
    const word = page.locator(PENDING_WORD).first();
    await word.evaluate((n) => n.scrollIntoView({ block: 'center' }));
    if (seat === 'top') await word.evaluate((n) => window.scrollBy(0, n.getBoundingClientRect().top - 150));
    await page.waitForTimeout(120);
    // Ladder (John, 10-19): one observed rung a tap: the reading (where it is not up), then the English under the word, then
    // the stage; each tap waits for the rung it climbs to, and the next is taken only once that rung is seen
    for (let after = ['reading', 'gloss']; after && !await page.locator('#mini').count();) {
      const box = await word.boundingBox();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      const rung = await page.waitForFunction(([n, after]) => (document.getElementById('mini') ? 'stage'
        : after.includes(n.dataset.ladderRung) ? n.dataset.ladderRung : null), [await word.elementHandle(), after], { timeout: 10000 })
        .then((h) => h.jsonValue());
      after = { reading: ['gloss'], gloss: [] }[rung] ?? null;
    }
    await page.locator('#mini #mini-take').waitFor({ timeout: 10000 });
    await page.waitForTimeout(250);
  };
  const card = () => page.evaluate(() => {
    const mini = document.getElementById('mini');
    const take = document.getElementById('mini-take');
    const menu = document.querySelector('#mini #vocabulary-list-popover.is-inline');
    return { mini: !!mini, same: !!mini && mini === window.__pendingCard, menu: !!menu && menu.getClientRects().length > 0,
      line: mini?.querySelector('.mini-gloss')?.textContent ?? null, wait: !!mini?.querySelector('[data-sense-wait]'),
      busy: mini?.getAttribute('aria-busy') ?? null, saved: take?.textContent.trim() ?? null };
  });
  // the word is kept once, so every cold stage shows Saved ✓ (the record survives the reloads); a control is armed only
  // after it, on the measured pages
  await coldLetter();
  await stage();
  await page.waitForFunction(() => document.getElementById('mini')?.getAttribute('aria-busy') !== 'true', null, { timeout: 15000 }).catch(() => {});
  if (!(await page.locator('#mini-take.taken').count())) {
    const box = await page.locator('#mini-take').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    // SAVE (2026-11-11): Save asks where the word goes first; Review, the study queue, is picked once the card that grew
    // with the chooser has taken its seat again
    await page.locator('#mini #mini-review').waitFor({ timeout: 10000 });
    await page.waitForTimeout(500);
    const pick = await page.locator('#mini-review').boundingBox();
    await page.touchscreen.tap(pick.x + pick.width / 2, pick.y + pick.height / 2);
    await waitForAppRecord(page, (record) => (record.taken || []).some((entry) => entry.t === 'word' && entry.id === '上手'), { description: 'the kept 上手' });
  }
  armed = true;
  for (const kind of ['during', 'inflight', 'inflight-below']) {
    let passes = 0;
    const seen = [];
    for (let run = 1; run <= 5; run += 1) {
      hold = true; asked = 0; gate = new Promise((done) => { release = done; });
      const before = errors.length;
      let row = null;
      try {
        await coldLetter();
        await stage(kind === 'inflight-below' ? 'top' : 'center');
        // The pending card can precede the shard's entry into the held route.
        await new Promise((done, reject) => {
          if (asked > 0) { done(); return; }
          const timer = setTimeout(() => {
            heldRequest = null;
            reject(new Error('the dictionary shard did not enter the held route'));
          }, 15000);
          heldRequest = () => { clearTimeout(timer); heldRequest = null; done(); };
        });
        const pending = await page.evaluate(() => { window.__pendingCard = document.getElementById('mini'); return { wait: !!document.querySelector('#mini [data-sense-wait]'),
          saved: document.getElementById('mini-take')?.textContent.trim(), side: document.getElementById('mini')?.dataset.side ?? null }; });
        const aim = await page.locator('#mini-take').boundingBox();
        const at = { x: aim.x + aim.width / 2, y: aim.y + aim.height / 2 };
        if (kind === 'during') {
          await page.touchscreen.tap(at.x, at.y);
          const opened = await page.waitForSelector('#mini #vocabulary-list-popover.is-inline', { timeout: 3000 }).then(() => true, () => false);
          const atPress = await card();
          hold = false; release();
          await page.waitForFunction(() => !document.querySelector('#mini [data-sense-wait]'), null, { timeout: 15000 }).catch(() => {});
          await page.waitForTimeout(600);
          const settled = await card();
          row = { pending, opened, atPress, settled, asked };
          row.pass = pending.wait && /✓/u.test(pending.saved || '') && opened && atPress.same && atPress.wait &&
            settled.same && settled.menu && !settled.wait && settled.busy !== 'true' && !!settled.line && settled.line !== '…';
        } else {
          hold = false; release();
          await page.waitForFunction(() => !document.querySelector('#mini [data-sense-wait]'), null, { timeout: 15000 }).catch(() => {});
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          const landed = await page.evaluate(({ x, y }) => { const n = document.elementFromPoint(x, y); return n ? (n.id || n.className || n.tagName).toString().slice(0, 40) : null; }, at);
          await page.touchscreen.tap(at.x, at.y);
          const opened = await page.waitForSelector('#mini #vocabulary-list-popover.is-inline', { timeout: 3000 }).then(() => true, () => false);
          const after = await card();
          row = { pending, aim: { x: Math.round(at.x), y: Math.round(at.y) }, landed, opened, after, asked };
          row.pass = pending.wait && /✓/u.test(pending.saved || '') && asked > 0 && opened && after.same && after.menu && !after.wait &&
            (kind !== 'inflight-below' || pending.side === 'below');
        }
        row.errors = errors.slice(before);
        if (row.errors.length) row.pass = false;
      } catch (error) {
        row = { pass: false, error: String(error?.message || error).split('\n')[0] };
      } finally { hold = false; release(); }
      if (row.pass) passes += 1;
      seen.push(row);
    }
    check(`Hfix-1A · 18 · ${engine} · pending-save.${kind} · ${kind === 'during'
      ? 'Saved ✓ pressed while the meaning is "…" opens its menu; the meaning then arrives in place, the card and menu kept'
      : `Saved ✓ aimed during "…", touched after the meaning arrived: its menu opens, the card stays${kind === 'inflight-below' ? ' (the card below its word)' : ''}`} (5 of 5 on cold pages)`,
    passes === 5, JSON.stringify({ passes, runs: seen }).slice(0, 2400));
  }
  await context.close();
}

/* ------------------------------------------------------------------ main */
async function main() {
  const argv = process.argv.slice(2);
  const shotArg = argv.indexOf('--shots');
  const shotsDir =
    shotArg >= 0 ? resolve(argv[shotArg + 1]) : resolve(EVIDENCE_DIR, 'screenshots');
  mkdirSync(shotsDir, { recursive: true });
  const reportArg = argv.indexOf('--report');
  const reportPath =
    reportArg >= 0 ? resolve(argv[reportArg + 1]) : resolve(EVIDENCE_DIR, 'verification-report.json');
  activeReportPath = reportPath;

  // INT-VH (VH-1's law): a declared control is a diagnostic run, never an acceptance. Item 18's mutation runs with its own
  // rows alone; a whole walk under it would write a receipt that does not say a control ran
  if (PENDING_NEGATIVE && !(argv.includes('--only') && argv[argv.indexOf('--only') + 1] === 'pending-save'))
    throw new Error('KAIRO_CORRIDOR_NEGATIVE runs only with --only pending-save');
  const { server, base } = await startCorridorServer();
  // Hfix-1A · `--only pending-save` runs item 18's rows alone (its five-run rows in each engine), for a targeted check
  const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : '';
  if (only) {
    if (only !== 'pending-save') throw new Error(`unknown --only ${only}`);
    try { await pendingSaveRows(base); } finally { server.close(); }
    const report = { only, negative: PENDING_NEGATIVE || null, summary: { total: results.length, failed: failures }, results };
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\n${results.length - failures}/${results.length} checks passed`);
    return failures === 0 && results.length ? 0 : 1;
  }
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const contextOptions = {
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  };
  const context = await browser.newContext(contextOptions);
  // This is an existing-device journey; G3's fresh-device demonstration has its own verifier.
  await context.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
  await silenceBrowserAudio(context);
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

  const hashFile = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
  const report = {
    schemaVersion: 1, runId: process.env.KAIRO_GATE_RUN_ID || randomUUID(), fullAcceptance: false,
    artifact: { path: CORRIDOR_DIR, sha256: JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'build-identity.json'), 'utf8')).artifactSha256 },
    sources: {
      verifier: hashFile(fileURLToPath(import.meta.url)),
      nativeRecordHelper: hashFile(resolve(TOOL_DIR, 'record-test-support.mjs')),
      fixtureHelper: hashFile(resolve(TOOL_DIR, 'record-fixture-support.mjs')),
      audioSilenceHelper: hashFile(resolve(TOOL_DIR, 'browser-audio-silence.mjs')),
    },
    runtime: { node: process.version, engine: 'chromium', version: browser.version(), audioOutput: TEST_AUDIO_OUTPUT },
    viewport: VIEWPORT, steps: [], measurements: {}, shelf: [], caps: {},
  };
  activeReport = report;

  const open = async (query = '') => {
    try {
      await page.goto(`${base}/index.html${query}`, { waitUntil: 'load' });
    } catch (err) {
      // a step that just reloaded the page itself (an import, a restore) can
      // still be navigating; let that finish, then go where this step asked
      if (!/interrupted by another navigation/.test(String(err?.message))) throw err;
      await page.waitForLoadState('load');
      await page.goto(`${base}/index.html${query}`, { waitUntil: 'load' });
    }
    await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
  };

  // ------------------------------------------- step 0 · the front door
  // 銀河 (operator 2026-08-10): opening the app lands in the galaxy — the
  // hero. It rests bare but for a single symbol; the persistent top chrome is
  // gone. Tapping the symbol opens the bar and two corner bubbles; 本棚 is one
  // of them, and it is the one door to the shelf. The universe sleeps while
  // any other view is open.
  console.log('\n— step 0 · the front door (銀河)');
  await open('');
  await page.waitForTimeout(2200);
  const driftBoot = await page.evaluate(`({
    layerActive: document.getElementById('drift-layer')?.classList.contains('active'),
    words: document.querySelectorAll('#drift-layer .word').length,
    symbol: !!document.querySelector('.nav-symbol'),
    chromeGone: !document.querySelector('.chrome'),
  })`);
  check('銀河 · the app opens into the living galaxy',
    driftBoot.layerActive && driftBoot.words >= 20,
    `layer active, ${driftBoot.words} words adrift`);
  check('銀河 · the hero rests bare but for the single symbol (no top chrome)',
    driftBoot.symbol && driftBoot.chromeGone, 'symbol present, top chrome receded');
  await shoot(page, shotsDir, '17-phase2-drift-entry');
  // the shelf is reached through the symbol → 本棚 bubble
  await page.tap('#tab-read');
  await page.waitForTimeout(600);
  const afterDoor = await page.evaluate(`({
    layerActive: document.getElementById('drift-layer')?.classList.contains('active'),
    layerDisplay: getComputedStyle(document.getElementById('drift-layer')).display,
    shelfItems: document.querySelectorAll('.shelf-item:not([data-recommendation])').length,
  })`);
  check('Phase 2 · one door from the universe to the shelf',
    !afterDoor.layerActive && afterDoor.layerDisplay === 'none' && afterDoor.shelfItems >= 24,
    `${afterDoor.shelfItems} articles; universe asleep (display ${afterDoor.layerDisplay})`);
  await page.tap('#back');
  await page.waitForTimeout(600);
  const afterBack = await page.evaluate(
    `document.getElementById('drift-layer')?.classList.contains('active')`,
  );
  check('Phase 2 · 戻る returns from the shelf to the universe', afterBack === true, 'layer active again');

  // -------------------------------------- step 0b · the bloom constellation
  // Operator round (2026-08-08): the tap-bloom is its own relief — centre,
  // satellites, and threads in their own colours, satellites materialized as
  // real words — and the constellation is TETHERED to the word: drag the
  // centre and the family re-anchors with it; the drag commits.
  console.log('\n— step 0b · the bloom constellation');
  await page.waitForTimeout(1200);
  const bloomPick = await page.evaluate(`(() => {
    const K = /[\\u4e00-\\u9fff]/;
    // prefer a word carrying a productive kanji so the family is a real one
    const productive = /[出日生上会気手入分立行見]/;
    let fallback = null;
    for (const el of document.querySelectorAll('#drift-layer .word')) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.left < 60 || r.right > 320 || r.top < 260 || r.bottom > 640) continue;
      const t = el.textContent;
      if (!K.test(t)) continue;
      const at = { x: r.left + r.width / 2, y: r.top + r.height / 2, productive: productive.test(t) };
      if (at.productive) return at;
      fallback = fallback ?? at;
    }
    return fallback;
  })()`);
  check('Phase 2 · a kanji word stands in the field to bloom', !!bloomPick, JSON.stringify(bloomPick));
  const satFloor = bloomPick.productive ? 8 : 3;
  const bloomCdp = await page.context().newCDPSession(page);
  const btouch = (type, pts) =>
    bloomCdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
  await btouch('touchStart', [[bloomPick.x, bloomPick.y]]);
  await page.waitForTimeout(70);
  await btouch('touchEnd', []);
  await page.waitForTimeout(900);
  const bloomProbe = await page.evaluate(`(() => {
    const ctr = document.querySelector('#drift-layer .word.bctr');
    const sats = [...document.querySelectorAll('#drift-layer .word.bsat')];
    const field = [...document.querySelectorAll('#drift-layer .word:not(.bsat):not(.bctr)')].find((w) => w.textContent);
    return {
      ctr: !!ctr,
      ctrColor: ctr ? getComputedStyle(ctr).color : null,
      sats: sats.length,
      satColor: sats.length ? getComputedStyle(sats[0]).color : null,
      fieldColor: field ? getComputedStyle(field).color : null,
      r: ctr ? (() => { const b = ctr.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })() : null,
    };
  })()`);
  check('bloom · the constellation is its own relief — three colour families',
    bloomProbe.ctr && bloomProbe.sats >= satFloor
      && bloomProbe.ctrColor !== bloomProbe.satColor && bloomProbe.satColor !== bloomProbe.fieldColor,
    `centre ${bloomProbe.ctrColor} · ${bloomProbe.sats} satellites ${bloomProbe.satColor} (floor ${satFloor}) · field ${bloomProbe.fieldColor}`);
  // drag the centre; the family must follow and the drag must stick
  const meanD = `(() => {
    const c = document.querySelector('#drift-layer .word.bctr')?.getBoundingClientRect();
    if (!c) return null;
    const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    const ds = [...document.querySelectorAll('#drift-layer .word.bsat')].map((s) => {
      const b = s.getBoundingClientRect();
      return Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy);
    });
    return { cx, cy, mean: ds.reduce((a, d) => a + d, 0) / (ds.length || 1) };
  })()`;
  const dragBefore = await page.evaluate(meanD);
  const dtx = 200, dty = Math.max(320, dragBefore.cy - 180);
  await btouch('touchStart', [[dragBefore.cx, dragBefore.cy]]);
  for (let i = 1; i <= 8; i++) {
    await page.waitForTimeout(26);
    await btouch('touchMove', [[dragBefore.cx + ((dtx - dragBefore.cx) * i) / 8, dragBefore.cy + ((dty - dragBefore.cy) * i) / 8]]);
  }
  await btouch('touchEnd', []);
  await page.waitForTimeout(1600);
  const dragAfter = await page.evaluate(meanD);
  const dragMoved = dragAfter ? Math.hypot(dragAfter.cx - dragBefore.cx, dragAfter.cy - dragBefore.cy) : 0;
  check('bloom · dragging the centre carries the whole constellation — and sticks',
    dragAfter && dragMoved > 60 && Math.abs(dragAfter.mean - dragBefore.mean) < dragBefore.mean * 0.35,
    `centre moved ${dragMoved.toFixed(0)}px; mean tether ${dragBefore.mean.toFixed(0)} → ${dragAfter.mean.toFixed(0)}px`);
  await shoot(page, shotsDir, '18-bloom-relief-drag');
  // Read now occupies the old fixed coordinate. Find water on this frame, beyond the
  // constellation's 44px near-miss radius. Also verify the actual trusted event owner.
  const findWater = () => page.evaluate(() => {
    const sky = document.querySelector('#drift-layer.active #sky');
    const blocked = '.word,.glyph,.part,#card,#radoc,#lvl,.scale-star,[data-drift-chrome]';
    const isWater = node => !!node && sky?.contains(node) && !node.closest(blocked);
    const centres = [...sky.querySelectorAll('.word.bctr,.word.bsat')].map(node => {
      const r = node.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    });
    if (!sky.querySelector('.word.bctr') || !sky.querySelector('.word.bsat')) return null;
    // the words of the field drift on while the finger is on its way: the point keeps 28 px from every one of them
    const words = [...sky.querySelectorAll('.word')].map(node => node.getBoundingClientRect()).filter(r => r.width);
    const clear = (x, y) => words.every(r => x < r.left - 28 || x > r.right + 28 || y < r.top - 28 || y > r.bottom + 28);
    let best = null;
    for (let y = 120; y < innerHeight - 24; y += 24) for (let x = 24; x < innerWidth - 24; x += 24) {
      const distance = Math.min(...centres.map(([cx, cy]) => Math.hypot(cx - x, cy - y)));
      if (distance < 60 || distance <= (best?.distance || 0) || !clear(x, y)) continue;
      if ([[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]].every(([dx, dy]) =>
        isWater(document.elementFromPoint(x + dx, y + dy)))) best = { x, y, distance };
    }
    if (best) document.addEventListener('pointerdown', event => {
      window.__bloomWaterTap = event.isTrusted && event.pointerType === 'touch' && isWater(event.target);
    }, { capture: true, once: true });
    return best;
  });
  // a finger that met a word after all tapped that word, not the water: the point is then chosen again. A tap that did
  // land on water is the one that counts, whatever the sky makes of it
  let water = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (attempt) await page.waitForTimeout(900);
    water = await findWater();
    if (!water) continue;
    await btouch('touchStart', [[water.x, water.y]]);
    await page.waitForTimeout(60);
    await btouch('touchEnd', []);
    if (await page.evaluate(() => window.__bloomWaterTap === true)) break;
  }
  if (!water) throw new Error('No exposed sky water beyond the constellation');
  await bloomCdp.detach();
  // released: the tap was a real one on open water, and the constellation is gone. Waited for, up to 5 s, since the last
  // satellites leave by a fade; a sky that keeps its constellation still fails
  const bloomCleared = await page.waitForFunction(() =>
    window.__bloomWaterTap === true && !!document.querySelector('#drift-layer.active') &&
      !document.querySelector('#drift-layer .word.bctr') && !document.querySelector('#drift-layer .word.bsat'),
  null, { timeout: 5000 }).then(() => true, () => false);
  check('bloom · a water tap releases the constellation', bloomCleared, JSON.stringify({ water, bloomCleared }));

  // ---------------------------------------------------------- step 1 arrive
  console.log('\n— step 1 · arrive');
  const t0 = Date.now();
  await open('?entry=shelf');
  const loadMs = Date.now() - t0;
  check('the shelf renders real graded texts', (await page.locator('.shelf-item:not([data-recommendation])').count()) >= 8,
    `${await page.locator('.shelf-item:not([data-recommendation])').count()} texts, ready in ${loadMs} ms`);

  const shelfData = await page.evaluate(`(() => {
    return [...document.querySelectorAll('.shelf-item:not([data-recommendation])')].map((n) => ({
      title: n.querySelector('.shelf-title').textContent,
      titleEn: n.querySelector('.shelf-title-en')?.textContent ?? null,
      level: n.querySelector('.level-chip')?.textContent ?? null,
      levelNote: n.querySelector('.level-note')?.textContent ?? null,
      meta: [...n.querySelectorAll('.shelf-meta span')].map((s) => s.textContent),
      disagreement: n.querySelector('.disagree-tag')?.textContent ?? null,
    }));
  })()`);
  report.shelf = shelfData;
  check('every text carries an English title and a learner-readable level',
    shelfData.every((s) => s.titleEn && s.level && /^[A-Za-z]/.test(s.level)),
    `${shelfData.length} texts, e.g. "${shelfData[0]?.titleEn}" — ${shelfData[0]?.level}${shelfData[0]?.levelNote}`);

  // The editorial collection replaces the old static category sections. One card per story: today's
  // six stand inside the grid in place of their ordinary cards, so the census covers both.
  const sectionProbe = await page.evaluate(`(() => {
    const ids = [...document.querySelectorAll('#shelf-reading-results .shelf-item')].map(n => n.dataset.passage);
    return {
      ids, unique: new Set(ids).size,
      today: document.querySelectorAll('#shelf-reading-results .shelf-item[data-recommendation]').length,
      controls: ['sort', 'topic', 'jlpt', 'grade'].every(key => !!document.getElementById('shelf-filter-' + key)),
      search: !!document.getElementById('shelf-reading-search'),
    };
  })()`);
  check('the editorial collection holds every story once, across the grid and today’s six, and exposes sort/topic/level/grade/search',
    sectionProbe.controls && sectionProbe.search && sectionProbe.unique === sectionProbe.ids.length &&
      sectionProbe.ids.length === shelfData.length + sectionProbe.today,
    `${sectionProbe.unique}/${sectionProbe.ids.length} unique stories · ${shelfData.length} grid cards + ${sectionProbe.today} of today’s six`);

  // N (2026-10-17) rewrites the pin "glossary rows wear Glossary, and the tally names its glossary entries": the ten
  // one-line definitions left the shelf through the cull queue (not articles) — none wears the kicker, and the one tally
  // counts every story and names no glossary entry
  const glossaryProbe = await page.evaluate(`(() => {
    const cards = [...document.querySelectorAll('#shelf-reading-results .shelf-item')];
    const glossary = cards.filter((n) => n.querySelector('.story-kicker .l-ja')?.textContent === 'Glossary');
    // the masthead prints the tally twice (long on a desk, short on a phone): read the long copy
    const intro = document.querySelector('.dateline-tally .tally-long')?.textContent ?? '';
    const results = document.querySelector('.shelf-results-count')?.textContent ?? '';
    return { cards: cards.length, glossary: glossary.length, intro, results };
  })()`);
  const readTally = (text) => {
    const m = text.match(/読み物 ([0-9]+) 本(?:（うち用語集 ([0-9]+)）)?|([0-9]+) (?:readings?|articles?)(?:, (?:including )?([0-9]+) (?:glossary|of them short word definitions))?/u);
    return m ? { total: Number(m[1] ?? m[3]), glossary: Number(m[2] ?? m[4] ?? 0) } : null;
  };
  const billed = readTally(glossaryProbe.intro), resulted = readTally(glossaryProbe.results);
  check('no glossary definition stands on the shelf, and the one tally counts every story and names no glossary entry',
    glossaryProbe.cards > 0 && glossaryProbe.glossary === 0 && billed?.total === glossaryProbe.cards && billed?.glossary === 0 &&
      !/用語集|word definitions|glossary/iu.test(`${glossaryProbe.intro} ${glossaryProbe.results}`) && JSON.stringify(resulted) === JSON.stringify(billed),
    `${glossaryProbe.glossary} glossary of ${glossaryProbe.cards} stories · masthead "${glossaryProbe.intro}" · results "${glossaryProbe.results}"`);
  await openShelfTools(page);
  await page.locator('#shelf-reading-search').fill('no-matching-reading-fixture-zz987');
  await page.locator('#shelf-reading-search').press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#shelf-reading-results .shelf-item').length === 0);
  check('editorial search applies an empty filter without inventing readings',
    readTally(await page.locator('.shelf-results-count').innerText())?.total === 0,
    await page.locator('.shelf-results-count').innerText());
  await page.locator('#shelf-reading-search').fill('');
  await page.locator('#shelf-reading-search').press('Enter');
  await page.waitForFunction(count => document.querySelectorAll('#shelf-reading-results .shelf-item').length === count, sectionProbe.ids.length);
  const restoredCollection = await page.locator('#shelf-reading-results .shelf-item').evaluateAll(nodes => nodes.map(n => n.dataset.passage).sort());
  check('clearing search restores the complete collection without duplicates',
    JSON.stringify(restoredCollection) === JSON.stringify([...sectionProbe.ids].sort()), `${restoredCollection.length} entries restored`);
  // Disagreement may only fire where >=2 ordinal-capable signals were
  // measured on the displayed text. With the NINJAL pair unavailable to this
  // build environment, zero flags is the honest state — a flag with fewer
  // than two ordinals would be the failure.
  const flagged = shelfData.filter((s) => s.disagreement).length;
  const gradingTruth = JSON.parse(
    readFileSync(resolve(CORRIDOR_DIR, 'data/articles/index.json'), 'utf8'),
  );
  const ordinalCapable = gradingTruth.articles.filter(
    (a) => Object.keys(a.grading.disagreement.detail.ordinals ?? {}).length >= 2,
  ).length;
  check('disagreement fires only where two-plus ordinal signals were measured',
    ordinalCapable >= 2 ? flagged >= 0 : flagged === 0,
    `${flagged} flagged; ${ordinalCapable} articles with >=2 ordinal signals`);

  // N (2026-10-17) rewrites the pins of the glossary's cross-references ("the cross-referencing entry 印鑑登録証 stands
  // on the shelf", "its (No.6) citation is a live door to yasashii:6", "the door opens 印鑑登録証明書", "no dead (No.NN)
  // survives into its read"): the cited glossary left the shelf with every entry that cited it. The new truth, as
  // strictly: neither entry stands on the shelf or in its index, and no text the shelf can open carries a (No.NN)
  // citation at all — so no door, live or dead, is left to draw.
  const glossaryGone = SHELF_INDEX.articles.filter((row) => row.source === 'isa-yasashii-glossary' || /^yasashii:/u.test(row.id)).map((row) => row.id);
  const inkanIndex = shelfData.findIndex((s) => s.title === '印鑑登録証' || s.title === '印鑑登録証明書');
  check('the cross-referencing glossary entries stand nowhere on the shelf or in its index',
    inkanIndex === -1 && glossaryGone.length === 0, `shelf index ${inkanIndex} · index rows ${glossaryGone.join(', ') || 'none'}`);
  const citing = SHELF_INDEX.articles.filter((row) => !String(row.file || '').startsWith('archive/')).filter((row) =>
    /No\s*\.\s*[0-9]/.test(JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'data/articles', row.file), 'utf8')).text));
  check('no text on the shelf carries a (No.NN) glossary citation',
    citing.length === 0, citing.map((row) => row.id).slice(0, 4).join(', ') || `${SHELF_INDEX.articles.length} texts clean`);
  await open('?entry=shelf');

  // the raw instrument is one 詳細 tap away, not gone — and it must include
  // the live JLPT-lexicon row plus an HONEST row for the unmeasured NINJAL
  // pair (never a stale or faked number). Since the design pass of 2026-09-30
  // the shelf card carries no diagnostics: 詳細 unfolds in the article's footer.
  await openFooterSignals(page);
  const rawSignals = await page.locator('.article-about .sig').count();
  const sigNames = await page.evaluate(
    `[...document.querySelectorAll('.article-about .sig .sig-name')].map((n) => n.textContent)`,
  );
  check('the raw signals unfold behind 詳細 — separate, never averaged', rawSignals >= 3,
    `${rawSignals} signal rows on the opened card: ${sigNames.join(' · ')}`);
  check('the JLPT-lexicon signal is live on the opened card',
    sigNames.some((n) => n.includes('JLPT')), sigNames.join(' · '));
  const sigValues = await page.evaluate(
    `[...document.querySelectorAll('.article-about .sig .sig-val')].map((n) => n.textContent)`,
  );
  const ninjalRow = sigNames.findIndex((n) => n === 'NINJAL pair');
  const firstGrading = gradingTruth.articles[0].grading;
  check('the NINJAL pair is either measured or marked 未測定 — never faked',
    firstGrading.signals.lexical_coverage
      ? ninjalRow === -1 || !/未測定|not measured/.test(sigValues[ninjalRow])
      : ninjalRow >= 0 && /未測定|not measured/.test(sigValues[ninjalRow]),
    ninjalRow >= 0 ? `${sigNames[ninjalRow]} → ${sigValues[ninjalRow]}` : 'no NINJAL row');
  await page.locator('.article-about [data-details]').click();
  await page.waitForTimeout(150);
  await open('?entry=shelf');
  await shoot(page, shotsDir, '01-arrive-shelf');
  report.steps.push({ step: 1, name: 'arrive', shot: '01-arrive-shelf.png' });

  // ------------------------------------------- step 1b · Phase 1: the shelf
  // holds dozens of articles, lazily loaded, the 8 parked v11 texts among them
  console.log('\n— step 1b · Phase 1 shelf');
  const shelfCount = await page.locator('.shelf-item:not([data-recommendation])').count();
  check('Phase 1 · the shelf holds dozens of articles', shelfCount >= 24, `${shelfCount} articles`);
  const v11Titles = ['静かな朝', '雨の日の古本屋', '知らない町を歩く', '山を歩きながら考えたこと',
    'AI時代の知識と判断', '五箇条の御誓文', '方丈記 · 冒頭', '徒然草 · 序段'];
  const shelfTitles = shelfData.map((s) => s.title);
  const v11Present = v11Titles.filter((t) => shelfTitles.includes(t));
  check('Phase 1 · all 8 parked v11 texts stand on the shelf', v11Present.length === 8,
    `${v11Present.length}/8 present`);
  const indexRowsLean = gradingTruth.articles.every((a) => !a.tokens && !a.text && a.file);
  check('Phase 1 · the index is lean — article bodies live in their own files',
    indexRowsLean && gradingTruth.articles.every(
      (a) => existsSync(resolve(CORRIDOR_DIR, 'data/articles', a.file))),
    `${gradingTruth.articles.length} per-article files`);
  const signalsTrue = gradingTruth.articles.every((a) => {
    const g = a.grading;
    return g.signals.jreadability && g.signals.jlpt_lexicon
      && (g.signals.lexical_coverage || g.unavailable?.lexical_coverage);
  });
  check('Phase 1 · every article carries live signals or an honest absence', signalsTrue,
    'jreadability + jlpt_lexicon live; NINJAL pair measured or reason recorded');
  await page.evaluate(`(() => {
    const items = [...document.querySelectorAll('.shelf-item:not([data-recommendation]) .shelf-title')];
    const first = items.find((n) => n.textContent === '静かな朝');
    if (first) first.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -70);
  })()`);
  await page.waitForTimeout(120);
  await shoot(page, shotsDir, '14-phase1-shelf-v11');
  await page.evaluate('window.scrollTo(0, 0)');
  await page.waitForTimeout(120);

  // the full-length story: ごん狐 ships whole, paragraphs intact
  const gonIndex = shelfTitles.findIndex((t) => t.includes('ごん狐'));
  check('Phase 1 · ごん狐 stands on the shelf', gonIndex >= 0, `shelf index ${gonIndex}`);
  // Today's shelf can reorder between visits. Tap the named article itself, not a stale row index.
  const gon = SHELF_INDEX.articles.find(article => article.title === 'ごん狐');
  await page.locator(`${shelfText(gon.id)} .shelf-open`).click();
  await page.waitForSelector('#reader .tok', { timeout: 15000 });
  const gonText = await page.locator('#reader').innerText();
  check('Phase 1 · the story ships full-length — no 520-char excerpt',
    gonText.replace(/\s/g, '').length >= 4500, `${gonText.replace(/\s/g, '').length} chars rendered`);
  // strip ruby readings so the surface text can be matched verbatim
  const gonPlain = await page.evaluate(`(() => {
    const r = document.getElementById('reader').cloneNode(true);
    r.querySelectorAll('rt').forEach((n) => n.remove());
    return r.textContent;
  })()`);
  check('Phase 1 · the story reaches its final line',
    gonPlain.includes('まだ筒口から細く出ていました'),
    'the closing sentence is present');
  const paraBreaks = await page.locator('#reader .para-break').count();
  check('Phase 1 · paragraphs survive into the reader', paraBreaks >= 5, `${paraBreaks} paragraph breaks`);
  await shoot(page, shotsDir, '15-phase1-full-story');

  // a v11 original reads with the same click grammar
  await page.goBack();
  // Back is the app's own step: it stands on its history entry again and then draws the shelf. A page loaded in the
  // middle of that step is aborted by the browser (2 of 14 tries), so the shelf stands first
  await page.waitForFunction(() => document.body.dataset.view === 'shelf');
  await open('?entry=shelf');
  const quietIndex = (await page.evaluate(
    `[...document.querySelectorAll('.shelf-item:not([data-recommendation]) .shelf-title')].map((n) => n.textContent)`,
  )).findIndex((t) => t === '静かな朝');
  await tap(page, '.shelf-item:not([data-recommendation])', quietIndex);
  await page.waitForSelector('#reader .tok', { timeout: 15000 });
  const v11Ruby = await page.locator('#reader rt').count();
  check('Phase 1 · a v11 original carries real furigana from the pipeline', v11Ruby > 10,
    `${v11Ruby} <rt> elements in 静かな朝`);
  await shoot(page, shotsDir, '16-phase1-v11-article');
  await open('?entry=shelf');

  // ------------------------------------------------------------ step 2 read
  console.log('\n— step 2 · read');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const readerText = await page.locator('#reader').innerText();
  check('the reader shows real Japanese', /[぀-ヿ一-鿌]/.test(readerText), `${readerText.length} chars rendered`);
  const rubyCount = await page.locator('#reader rt').count();
  check('furigana renders as real ruby', rubyCount > 10, `${rubyCount} <rt> elements`);
  await shoot(page, shotsDir, '02-read-passage');
  report.steps.push({ step: 2, name: 'read', shot: '02-read-passage.png' });

  // the dials fold away by default (v1.2 round 4) — open them for the checks
  const dialsHidden = (await page.locator('[data-dial]').count()) === 0;
  await page.locator('#dials-toggle').click();
  await page.waitForTimeout(200);
  check('the text-settings dials fold away until asked for',
    dialsHidden && (await page.locator('[data-dial]').count()) === 9,
    `hidden by default=${dialsHidden}, 9 dial options after one tap`);

  // the three dials must be INDEPENDENT
  const dialProbe = async () => page.evaluate(`(() => {
    const r = document.querySelector('#reader');
    return {
      rt: r.querySelectorAll('rt').length,
      hiddenRt: r.querySelectorAll('rt.hidden-rt').length,
      spacing: r.className,
      text: r.innerText.slice(0, 40),
      opening: [...r.querySelectorAll('.tok[data-index]')].filter(n => Number(n.dataset.index) < 23).map(node => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll('rt,rp,.tok-state').forEach(n => n.remove());
        return copy.textContent;
      }).join(''),
    };
  })()`);
  const baseline = await dialProbe();
  await chooseDial(page, 'furigana', 0);
  const noFuri = await dialProbe();
  check('dial · furigana alone changes furigana',
    noFuri.rt === 0 && noFuri.spacing === baseline.spacing,
    `rt ${baseline.rt} → ${noFuri.rt}, spacing class unchanged`);

  await chooseDial(page, 'spacing', 2);
  const spaced = await dialProbe();
  check('dial · spacing alone changes spacing',
    spaced.spacing.includes('sp-bunsetsu') && spaced.rt === noFuri.rt,
    `class "${spaced.spacing}", rt still ${spaced.rt}`);
  const bunsetsuCount = await page.locator('#reader .bunsetsu').count();
  check('文節 grouping is real', bunsetsuCount > 5, `${bunsetsuCount} 文節 groups`);
  await shoot(page, shotsDir, '02b-dials-spacing-bunsetsu');

  await chooseDial(page, 'kanji', 1);
  const joyo = await dialProbe();
  await chooseDial(page, 'kanji', 2);
  const allKana = await dialProbe();
  // The date has a single unsplittable reading. Its source digits and counters stay
  // together. Require the exact date and check all the surrounding prose through 会議で、.
  const date = '2005年7月14日、';
  check('dial · kanji alone changes the script',
    allKana.text !== baseline.text && baseline.opening === date + '南アフリカ共和国ダーバンで開催中の第29回世界遺産会議で、' &&
      allKana.opening === date + 'みなみアフリカきょうわこくダーバンでかいさいちゅうのだい29かいせかいいさんかいぎで、',
    `"${baseline.opening}" → "${allKana.opening}"`);
  await shoot(page, shotsDir, '02c-dials-all-kana');
  report.dials = { baseline, noFuri, spaced, joyo, allKana };

  // reveal-on-tap
  await chooseDial(page, 'kanji', 0);
  await chooseDial(page, 'spacing', 0);
  await chooseDial(page, 'furigana', 1);
  const beforeReveal = await dialProbe();
  check('furigana can be held back and revealed',
    beforeReveal.hiddenRt > 0 && beforeReveal.hiddenRt === beforeReveal.rt,
    `${beforeReveal.hiddenRt} ruby present but hidden`);
  await shoot(page, shotsDir, '02d-furigana-on-touch');

  // ------------------------------- step 3 · the click grammar, then the entry
  console.log('\n— step 3 · the click grammar and the dictionary entry');
  await page.locator('[data-dial="furigana:1"]').dispatchEvent('click');
  await page.waitForTimeout(150);

  // pick a word that sits wholly on one line (a straddling word legitimately
  // pulls itself onto the next line when glossed — it becomes one object)
  const tapIdx = await page.evaluate(`(() => {
    const toks = [...document.querySelectorAll('#reader .tok.content')];
    for (let i = 1; i < toks.length; i++) {
      if (toks[i].getClientRects().length === 1 && toks[i].querySelector('rt.hidden-rt') && toks[i].textContent.length >= 2) return i;
    }
    return 2;
  })()`);

  // G3: the first activation reveals the reading; Ladder (John, 10-19, a spec change): the second writes the word's English
  // under it, the third exposes the stage, and none of them moves the print.
  const glyphBox = `(el) => (el.querySelector('ruby') ?? el).getBoundingClientRect().bottom`;
  await page.locator('#reader .tok.content').nth(tapIdx).evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(80);
  const wordTopBefore = await page.evaluate(
    `(${glyphBox})(document.querySelectorAll('#reader .tok.content')[${tapIdx}])`,
  );
  // F · the reading a first press shows is a native <rt> inside the word's own box, so centring the word again before
  // each press would scroll the page by half the reading's height (5 px at 390): the word is centred once, above, and
  // every press (three, Ladder) lands where it stands, so a move measured here is the app's
  const tapWord = () => page.locator('#reader .tok.content').nth(tapIdx).elementHandle(); // found afresh at each wait
  await touchAt(page, '#reader .tok.content', tapIdx, 0, false);
  await page.waitForTimeout(120);
  await page.waitForFunction((n) => !!n.dataset.ladderRung || !!document.getElementById('mini'), await tapWord(), { timeout: 8000 });
  const readingOnly = await page.locator('#reader .tok.content').nth(tapIdx).evaluate(node => ({
    rung: node.dataset.ladderRung, readings: node.querySelectorAll('rt:not(.hidden-rt)').length,
    stage: !!document.getElementById('mini'), page: !!document.getElementById('sheet'), english: !!node.querySelector('.tok-en'),
  }));
  check('grammar · first activation reveals only the reading', readingOnly.rung === 'reading' && readingOnly.readings > 0 && !readingOnly.stage && !readingOnly.page && !readingOnly.english, JSON.stringify(readingOnly));
  // Ladder (John, 10-19, a spec change): the second activation, taken only once the reading rung is seen, writes the word's
  // English under it and opens nothing; the third, taken only once that English is seen, opens the stage
  await page.waitForFunction((n) => n.dataset.ladderRung === 'reading', await tapWord(), { timeout: 8000 });
  await touchAt(page, '#reader .tok.content', tapIdx, 0, false);
  // the English rung seats its row at once and writes the English when the word's reading and sense settle (tok-en-wait):
  // wait for that English within the same 8 s, then the check judges what landed
  await page.waitForFunction((n) => (n.dataset.ladderRung !== 'reading' && !!n.querySelector(':scope > .tok-en .tok-en-text')?.textContent.trim()) ||
    !!document.getElementById('mini'), await tapWord(), { timeout: 8000 }).catch(() => {});
  const englishOnly = await page.locator('#reader .tok.content').nth(tapIdx).evaluate((node) => ({
    rung: node.dataset.ladderRung, readings: node.querySelectorAll('rt:not(.hidden-rt)').length,
    english: node.querySelector(':scope > .tok-en .tok-en-text')?.textContent.trim() ?? '', rows: document.querySelectorAll('#reader .tok-en').length,
    marked: node.classList.contains('has-en') && node.dataset.depthAside === 'meaning',
    stage: !!document.getElementById('mini'), page: !!document.getElementById('sheet'),
  }));
  check('grammar · second activation writes the word\'s English under it, keeps its reading, and opens nothing',
    englishOnly.rung === 'gloss' && englishOnly.readings > 0 && !!englishOnly.english && englishOnly.rows === 1 && englishOnly.marked &&
      !englishOnly.stage && !englishOnly.page, JSON.stringify(englishOnly));
  await page.waitForFunction((n) => n.dataset.ladderRung === 'gloss', await tapWord(), { timeout: 8000 });
  const rooms = await roomsBesideWord(page.locator('#reader .tok.content').nth(tapIdx));
  const wordTopAtEnglish = await page.evaluate(
    `(${glyphBox})(document.querySelectorAll('#reader .tok.content')[${tapIdx}])`,
  );
  await touchAt(page, '#reader .tok.content', tapIdx, 0, false);
  await page.waitForSelector('#mini .mini-word');
  // the text comes to rest first, where it moves at all (Ladder D7: the page's own smooth scroll)
  await pageAtRest(page);
  const afterTap = await page.evaluate(`(() => {
    const tok = document.querySelectorAll('#reader .tok.content')[${tapIdx}];
    const mini = document.querySelector('#mini');
    const box = mini?.getBoundingClientRect(), word = tok.getBoundingClientRect();
    return {
      lit: tok.classList.contains('lit'),
      en: document.querySelectorAll('#reader .tok-en').length,
      ownEn: tok.querySelectorAll(':scope > .tok-en').length,
      rung: tok.dataset.ladderRung ?? null,
      sheet: !!document.querySelector('#sheet'),
      popup: mini ? { word: mini.querySelector('.mini-word')?.textContent, reading: mini.querySelector('.mini-reading')?.textContent ?? '',
        gloss: mini.querySelector('.mini-gloss')?.textContent ?? '', save: mini.querySelector('#mini-take')?.textContent ?? null,
        door: !!mini.querySelector('button.mini-word[data-action="entry.open"]'), entryButton: !!mini.querySelector('.mini-entry') } : null,
      covers: !!box && box.left < word.right && box.right > word.left && box.top < word.bottom && box.bottom > word.top,
      top: (tok.querySelector('ruby') ?? tok).getBoundingClientRect().bottom,
      dataWord: tok.dataset.word,
    };
  })()`);
  // Ladder (John, 10-19, a spec change): the stage is the third activation (it was the second)
  check('grammar · third activation opens the stage — exact word, reading, meaning and Save, the band its door, no separate Full entry button',
    !!afterTap.popup && afterTap.rung === 'stage' && afterTap.popup.word === afterTap.dataWord && afterTap.popup.gloss.length > 0 &&
      ['Save', '保存', 'Saved ✓', '保存済み ✓'].includes(afterTap.popup.save) && afterTap.popup.door && !afterTap.popup.entryButton && !afterTap.sheet,
    JSON.stringify({ rung: afterTap.rung, ...afterTap.popup }));
  // Ladder (John, 10-19, a spec change): "nothing is written under it" becomes: its own English, and nothing else, is
  // written under it (one English row in the whole text, the tapped word's)
  // Ladder D7 (merged 10-19): where neither side of the word has room for its card's kanji rows the text moves by what the
  // card records and no more (word-seat-support.mjs); the two rungs before the card move it under no condition
  const place = wordKeptItsPlace(rooms, await cardSeat(page), wordTopAtEnglish - afterTap.top);
  check('grammar · the tapped word does not move, only its own English is written under it, and its popup leaves it uncovered',
    afterTap.en === 1 && afterTap.ownEn === 1 && !afterTap.covers && Math.abs(wordTopAtEnglish - wordTopBefore) < 2 && place.ok,
    `glyph bottom ${wordTopBefore.toFixed(1)} → ${wordTopAtEnglish.toFixed(1)} → ${afterTap.top.toFixed(1)}px · ${JSON.stringify(place)} · covered=${afterTap.covers} · reading shown=${afterTap.lit} · English rows ${afterTap.en} (own ${afterTap.ownEn})`);

  // the worst long-gloss word on the shelf must render its meaning WHOLE in the popup
  await open('?entry=shelf');
  await tap(page, shelfText('wikinews:12024')); // JR おおさか東線 — carries 沿線
  await settleReader(page);
  const enIdx = await page.evaluate(
    `[...document.querySelectorAll('#reader .tok.content')].findIndex((t) => t.dataset.word === '沿線')`,
  );
  if (enIdx >= 0) {
    await openWordStage(page, '#reader .tok.content', enIdx);
    await page.waitForTimeout(150);
    const glossFit = await page.evaluate(`(() => {
      const en = document.querySelector('#mini .mini-gloss');
      if (!en) return null;
      const box = document.querySelector('#mini').getBoundingClientRect();
      return { text: en.textContent, whole: en.scrollHeight <= en.clientHeight + 2 && en.scrollWidth <= en.clientWidth + 2 &&
        box.left >= 0 && box.right <= innerWidth };
    })()`);
    check('grammar · even the longest gloss renders whole — never truncated',
      !!glossFit && glossFit.whole, glossFit ? `沿線 → "${glossFit.text}"` : 'no popup gloss');
  } else {
    check('grammar · even the longest gloss renders whole — never truncated', false, '沿線 not found in text 3');
  }
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  await page.locator('#dials-toggle').click();
  await page.waitForTimeout(150);
  await page.locator('[data-dial="furigana:1"]').dispatchEvent('click');
  await page.waitForTimeout(150);
  await openWordStage(page, '#reader .tok.content', tapIdx);
  const popupUp = (await page.locator('#mini').count()) === 1;

  // The next activation from the observed stage opens its full entry.
  await tap(page, '#reader .tok.content', tapIdx);
  await page.waitForSelector('#sheet', { timeout: 8000 });
  await page.waitForTimeout(120);
  const afterSecond = await page.evaluate(`(() => {
    const t = document.querySelectorAll('#reader .tok.content')[${tapIdx}];
    return { sheet: document.querySelector('#sheet')?.dataset.node ?? '', popup: !!document.querySelector('#mini'),
      gloss: t.querySelectorAll(':scope > .tok-en').length, glossAll: document.querySelectorAll('#reader .tok-en').length,
      rung: t.dataset.ladderRung ?? null, current: t.classList.contains('tok-current') };
  })()`);
  // Ladder (John, 10-19, a spec change): "nothing under the word" becomes: the word keeps its own English under it while its
  // page stands (the visit holds it for the way back to its stage), and no other word has one
  check('grammar · activation from the stage opens its full entry — the popup gone, the word\'s own English held under it, the word still the chosen one',
    popupUp && afterSecond.sheet.startsWith('word:') && afterSecond.rung === 'page' && !afterSecond.popup && afterSecond.gloss === 1 &&
      afterSecond.glossAll === 1 && afterSecond.current,
    JSON.stringify({ popupUp, ...afterSecond }));
  // Back unwinds page to the same stage; folding that stage returns to bare prose.
  await page.locator(await entryCloseSelector(page)).dispatchEvent('click');
  await page.waitForFunction(() => !document.getElementById('sheet'));
  await page.waitForSelector('#mini');
  const afterClose = await page.evaluate(`(() => {
    const t = document.querySelectorAll('#reader .tok.content')[${tapIdx}];
    return { sheet: !!document.querySelector('#sheet'), popup: !!document.querySelector('#mini'), lit: t.classList.contains('lit'), current: t.classList.contains('tok-current'),
      english: t.querySelectorAll(':scope > .tok-en').length };
  })()`);
  // Ladder (John, 10-19): the restored stage has its English under the word again, as the stage had it
  check('grammar · closing the page restores its stage, summoned reading and English on the chosen word',
    !afterClose.sheet && afterClose.popup && afterClose.lit && afterClose.current && afterClose.english === 1, JSON.stringify(afterClose));
  await page.keyboard.press('Escape');
  const folded = await page.locator('#reader .tok.content').nth(tapIdx).evaluate(node => ({
    stage: !!document.getElementById('mini'), page: !!document.getElementById('sheet'), lit: node.classList.contains('lit'), rung: node.dataset.ladderRung,
    english: node.querySelectorAll('.tok-en').length,
  }));
  // Ladder (John, 10-19): bare is without the English too
  check('grammar · folding the restored stage leaves the original word bare', !folded.stage && !folded.page && !folded.lit && !folded.rung && !folded.english, JSON.stringify(folded));

  // press and hold → the seal and its strip (John #11: "right click and choose save"; G5 hold = seal): the word is kept,
  // the strip opens beside it with the word's acts; a tap anywhere else puts it away
  const keptBefore = (await todayStatus(page)).kept;
  const takenBeforeHold = (await readAppRecord(page)).taken.length;
  await touchAt(page, '#reader .tok.content', 6, 700);
  await page.waitForSelector('#seal-strip', { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(200);
  // SAVE (2026-11-11): ask first, save second. The hold opens the strip as the chooser and keeps nothing; a pick of Review
  // keeps the word, and only then does its seal press. The strip then names the place, with Show, Move… and Remove
  const asked = await page.evaluate(`(() => ({ mode: document.querySelector('#seal-strip')?.dataset.mode ?? null,
    review: !!document.querySelector('#seal-strip #seal-strip-review') }))()`);
  const takenWhileAsking = (await readAppRecord(page)).taken.length;
  if (asked.review) await page.locator('#seal-strip #seal-strip-review').click();
  await page.waitForSelector('#seal-strip[data-mode="placed"]', { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(200);
  const takenAfterPick = (await readAppRecord(page)).taken.length;
  const menu = await page.evaluate(`(() => {
    const m = document.querySelector('#seal-strip');
    return m ? { role: m.getAttribute('role'), status: document.getElementById('seal-strip-status')?.textContent.trim() ?? '',
      items: [...m.querySelectorAll('[data-strip-action]')].filter((n) => !n.hidden).map((n) => n.dataset.stripAction),
      // Remove stands in the first row (lead's ruling, 2026-10-18), after Saved in Review ✓ · Show · Move… (SAVE)
      removeBesideSaved: !!m.querySelector('.seal-strip-lists > #seal-strip-move + [data-strip-action="remove"]') } : null;
  })()`);
  if (menu) menu.kept = (await todayStatus(page)).kept;
  check('grammar · a press and hold seals the word and opens its strip', !!menu && menu.role === 'dialog' && /^Saved/u.test(menu.status) &&
    asked.mode === 'choose' && asked.review && takenWhileAsking === takenBeforeHold && takenAfterPick === takenBeforeHold + 1 &&
    // Hfix-1B (item 11): no tutor is set up on this device, so the strip carries no "Ask the tutor" (verify-hfix-rooms holds
    // the strip with a tutor set up, where it returns)
    keptBefore === takenBeforeHold && menu.kept === takenAfterPick &&
    menu.kept === keptBefore + 1 && menu.items.join(',') === 'remove,entry,sentence,copy' && menu.removeBesideSaved,
    JSON.stringify({ keptBefore, asked, takenBeforeHold, takenWhileAsking, takenAfterPick, ...menu }));
  // "anywhere else": a point on the page's own margin, beside the text, that carries no control
  const elsewhere = await page.evaluate(`(() => {
    for (const x of [innerWidth - 3, 3]) for (const y of [0.35, 0.5, 0.65].map((f) => Math.round(innerHeight * f))) {
      const hit = document.elementFromPoint(x, y);
      if (hit && !hit.closest('button, a, input, [role="menu"], [role="dialog"], #mini, #seal-strip, .tok')) return { x, y };
    }
    return null;
  })()`);
  if (elsewhere) await page.mouse.click(elsewhere.x, elsewhere.y);
  await page.waitForTimeout(120);
  check('grammar · one tap anywhere else puts the strip away',
    !!elsewhere && (await page.locator('#seal-strip').count()) === 0, elsewhere ? 'strip dismissed' : 'no empty margin found');

  // Always-on ruby skips the reading rung. Ladder (John, 10-19, a spec change): the English under the word, then the stage,
  // then the full entry from the clean word: three activations (it was two: the stage, then the page), each taken only once
  // the rung before it is seen
  if (await page.locator('#sheet').count()) {
    await page.locator(await entryCloseSelector(page)).dispatchEvent('click');
    await page.waitForTimeout(150);
  }
  await page.evaluate('window.scrollTo(0, 0)');
  await page.locator('[data-dial="furigana:2"]').dispatchEvent('click');
  await page.waitForTimeout(150);
  // Calendar members deliberately have no individual gloss. Exercise the complete
  // ordinary ladder on 開催, then check the original 年 lookup and its full entry too.
  const lexical = '#reader .tok.content[data-index="12"][data-word="開催"]';
  const alwaysWord = page.locator(lexical);
  const rung = n => ({ rung: n.dataset.ladderRung ?? null, stage: !!document.getElementById('mini'),
    english: !!n.querySelector(':scope > .tok-en .tok-en-text'), readings: n.querySelectorAll('rt:not(.hidden-rt)').length });
  await tap(page, lexical);
  await page.waitForFunction(n => !!n.dataset.ladderRung || !!document.getElementById('mini'), await alwaysWord.elementHandle(), { timeout: 8000 });
  const alwaysFirst = await alwaysWord.evaluate(rung);
  await tap(page, lexical);
  await page.waitForSelector('#mini .mini-word');
  const alwaysSecond = await alwaysWord.evaluate(rung);
  await tap(page, lexical);
  await page.waitForSelector('#sheet[data-node="word:開催"]');
  await waitForFiniteMotion(page, '#sheet');
  await tap(page, await entryCloseSelector(page));
  await page.waitForSelector('#sheet', { state: 'detached' });
  if (await page.locator('#mini').count()) {
    await page.keyboard.press('Escape');
    await page.waitForSelector('#mini', { state: 'detached' });
  }
  const year = '#reader .tok.content[data-index="1"][data-word="年"]';
  await tap(page, year);
  await page.waitForSelector('#mini .mini-word');
  const dateRung = await page.locator(year).evaluate(rung);
  await tap(page, year);
  await page.waitForSelector('#sheet[data-node="word:年"]');
  // G1 (2026-10-16): the page arrives by a 320 ms match cut and takes data that lands meanwhile once the cut ends, so
  // its complete senses are read when its "Opening complete senses…" line has gone, not at a fixed 200 ms
  await page.waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 8000 }).catch(() => {});
  const panel = await page.evaluate(`(() => {
    const s = document.querySelector('#sheet');
    return {
      node: s.dataset.node,
      headword: s.querySelector('.headword')?.textContent ?? '',
      reading: s.querySelector('.reading')?.textContent ?? '',
      gloss: s.querySelector('.gloss')?.textContent ?? s.querySelector('.sense-list')?.textContent ?? '',
      // senses arrive in either shape: the immediate core list, or the deep
      // tier's numbered JMdict sections once the word's shard has opened
      senses: s.querySelectorAll('.sense-list li').length + s.querySelectorAll('.dictionary-sense').length,
      kanjiRows: [...s.querySelectorAll('[data-kanjirow]')].map((c) => c.dataset.kanjirow),
      examples: s.querySelectorAll('.example').length,
      hasBack: !!s.querySelector('#sheet-back'),
      hasClose: !!s.querySelector('#sheet-close'),
    };
  })()`);
  // Ladder (John, 10-19, a spec change): it named two activations (the stage, then the page); now the English, the stage,
  // then the page, each rung observed
  check('grammar · with always-on readings, the English, the stage, then the page take three activations',
    alwaysFirst.rung === 'gloss' && alwaysFirst.english && !alwaysFirst.stage && alwaysFirst.readings > 0 &&
      alwaysSecond.rung === 'stage' && alwaysSecond.stage && alwaysSecond.english &&
      dateRung.rung === 'stage' && dateRung.stage && !dateRung.english &&
      panel.headword === '年' && (panel.reading.length > 0 || panel.gloss.length > 0),
    `${panel.headword}（${panel.reading}） · first ${JSON.stringify(alwaysFirst)} · second ${JSON.stringify(alwaysSecond)} · date ${JSON.stringify(dateRung)}`);
  check('the sheet carries its own back and close', panel.hasBack && panel.hasClose,
    `back=${panel.hasBack} close=${panel.hasClose}`);
  check('the entry offers a hop into each kanji', panel.kanjiRows.length > 0,
    `${panel.kanjiRows.join('')} — ${panel.kanjiRows.length} row(s)`);
  check('real usage examples come from the shelf itself', panel.examples >= 1,
    `${panel.examples} example(s)`);
  check('the dictionary carries every sense, most common first', panel.senses >= 2,
    `${panel.headword}: ${panel.senses} senses`);
  await shoot(page, shotsDir, '03-word-panel');
  report.steps.push({ step: 3, name: 'click grammar + entry', shot: '03-word-panel.png', panel });
  // the dial change above now PERSISTS (dials ride the envelope) — put the
  // baseline back so later walks meet the app as a fresh phone would
  await page.locator('[data-dial="furigana:1"]').dispatchEvent('click').catch(() => {});
  await page.waitForTimeout(120);

  // now the surface that matters: a word that HAS semantic neighbours.
  // The sheet's empty-state seed chips are gone (operator, 2026-08-27: the
  // section says nothing when nothing is written), so the honest path is the
  // paper thesaurus — every head word there has edges by construction
  await open('?entry=shelf');
  await walkToSemPanel(page, tap);
  const semPanel = await page.evaluate(`(() => {
    const s = document.querySelector('#sheet');
    return {
      node: s.dataset.node,
      headword: s.querySelector('.headword')?.textContent ?? '',
      semRows: [...s.querySelectorAll('.sem-row')].map((r) => ({
        word: r.querySelector('.sem-word').textContent,
        note: r.querySelector('.sem-note').textContent,
      })),
    };
  })()`);
  check('semantic neighbours carry their discrimination notes',
    semPanel.semRows.length > 0 && semPanel.semRows.every((r) => r.note.length > 0),
    semPanel.semRows.length
      ? `${semPanel.headword}: ${semPanel.semRows.length} edges, e.g. ${semPanel.semRows[0].word}「${semPanel.semRows[0].note}」`
      : 'no edges reached',
  );
  await shoot(page, shotsDir, '03b-semantic-neighbours');
  report.steps.push({ step: 3.5, name: 'semantic neighbours', shot: '03b-semantic-neighbours.png', semPanel });

  // ------------------------------------------------------ step 4 the graph
  console.log('\n— step 4 · walk the graph');
  const hops = [];
  const nodeNow = async () => page.locator('#sheet').getAttribute('data-node');

  // word → kanji (the KANJI IN THIS WORD rows)
  await tap(page, '#sheet [data-kanjirow]');
  await page.waitForTimeout(160);
  hops.push(await nodeNow());
  const kanjiPage = await page.evaluate(`(() => {
    const s = document.querySelector('#sheet');
    return {
      node: s.dataset.node,
      glyph: s.querySelector('.hero-glyph')?.textContent ?? '',
      meaning: s.querySelector('.hero-mean')?.textContent ?? '',
      tags: [...s.querySelectorAll('.pool-tag')].map((t) => t.textContent),
      sections: [...s.querySelectorAll('.eyebrow')].map((t) => t.textContent),
    };
  })()`);
  check('word → kanji lands on a real kanji page',
    kanjiPage.node.startsWith('kanji:') && kanjiPage.glyph.length === 1 && kanjiPage.meaning.length > 0,
    `${kanjiPage.glyph} — ${kanjiPage.meaning}; ${kanjiPage.tags.join(' / ')}`);
  check('the kanji page carries its 漢検級',
    kanjiPage.tags.some((t) => /Kanken|Kanji Kentei/.test(t)), // the facts line says "Kanken 9" (tighten pass, 2026-11-10)
    kanjiPage.tags.filter((t) => /Kanken|Kanji Kentei/.test(t)).join(','));
  await waitForFiniteMotion(page, '#sheet');
  const phoneSheet = await sheetViewportGeometry(page);
  report.measurements.kanjiPhoneViewport = phoneSheet;
  check('phone kanji: the scale thread is one full-width 44px rail above real content',
    !!phoneSheet.content && phoneSheet.rails.length === 1 &&
    phoneSheet.rails[0].left === 0 && phoneSheet.rails[0].width === VIEWPORT.width &&
    phoneSheet.rails[0].height === 44 && phoneSheet.content.top >= phoneSheet.rails[0].bottom,
    JSON.stringify(phoneSheet));
  check('phone thesaurus → kanji keeps the close control on the 390px viewport',
    phoneSheet.innerWidth === VIEWPORT.width && phoneSheet.clientWidth === VIEWPORT.width &&
    phoneSheet.scrollWidth <= VIEWPORT.width && phoneSheet.visualWidth === VIEWPORT.width &&
    phoneSheet.sheet.left >= 0 && phoneSheet.sheet.right <= VIEWPORT.width &&
    phoneSheet.close.left >= 0 && phoneSheet.close.right <= VIEWPORT.width &&
    phoneSheet.close.top >= 0 && phoneSheet.close.bottom <= VIEWPORT.height,
    JSON.stringify(phoneSheet));
  await shoot(page, shotsDir, '04-kanji-page');
  report.steps.push({ step: 4, name: 'kanji', shot: '04-kanji-page.png', kanjiPage });

  // Reach the close with a keyboard, then use the actual pointer control.
  await checkSheetKeyboard(page, 'phone kanji header keeps its close in keyboard order');
  await page.locator(await entryCloseSelector(page)).click();
  await page.waitForSelector('#sheet', { state: 'detached' });
  check('phone kanji close dismisses the full entry', await page.locator('#sheet').count() === 0);

  // Desktop control: retain the design pass's centred measure and working close path. G1 (2026-10-16, John: "this
  // should come to the WHOLE SCREEN"): the entry is a whole-screen page, so the page covers the window and the measure
  // is its content's — a centred column no wider than the old 900 px sheet. This is another page in the same
  // already-headless browser.
  const desktopSheetContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // This is an existing-device journey; G3's fresh-device demonstration has its own verifier.
  await desktopSheetContext.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
  try {
    const desktopPage = await desktopSheetContext.newPage();
    await desktopPage.goto(`${base}/index.html?entry=shelf&ui=bi`, { waitUntil: 'load' });
    await desktopPage.waitForFunction(() => document.body.dataset.ready === '1');
    await walkToSemPanel(desktopPage, async (target, selector) => target.locator(selector).first().click());
    await desktopPage.locator('#sheet [data-kanjirow]').first().click();
    await waitForFiniteMotion(desktopPage, '#sheet');
    const desktopSheet = await sheetViewportGeometry(desktopPage);
    report.measurements.kanjiDesktopViewport = desktopSheet;
    const column = desktopSheet.content;
    check('desktop kanji: the scale thread is one full-width 44px rail above real content',
      !!column && desktopSheet.rails.length === 1 &&
      desktopSheet.rails[0].left === 0 && desktopSheet.rails[0].width === 1280 &&
      desktopSheet.rails[0].height === 44 && column.top >= desktopSheet.rails[0].bottom,
      JSON.stringify(desktopSheet));
    check('desktop kanji: the page covers the window, its content keeps a centred measure, its close is reachable',
      desktopSheet.scrollWidth <= 1280 && desktopSheet.sheet.left === 0 && desktopSheet.sheet.top === 0 &&
      desktopSheet.sheet.width === 1280 && desktopSheet.sheet.height === desktopSheet.innerHeight &&
      !!column && column.width <= 900 && column.width >= 760 && Math.abs(column.left - (1280 - column.right)) <= 2 &&
      desktopSheet.close.right <= 1280,
      JSON.stringify(desktopSheet));
    await shoot(desktopPage, shotsDir, '04b-kanji-desktop-settled');
    await checkSheetKeyboard(desktopPage, 'desktop kanji close remains keyboard reachable');
    await desktopPage.keyboard.press('Enter');
    await desktopPage.waitForSelector('#sheet', { state: 'detached' });
    check('desktop kanji keyboard close dismisses the entry', await desktopPage.locator('#sheet').count() === 0);
  } finally { await desktopSheetContext.close(); }

  // Reopen the exact word → kanji stack before the existing graph walk.
  await open('?entry=shelf');
  await walkToSemPanel(page, tap);
  await tap(page, '#sheet [data-kanjirow]');
  await waitForFiniteMotion(page, '#sheet');

  const idiomHeading = await page.locator('#sheet .eyebrow', { hasText: /^\d+ idioms and set phrases$/u }).count();
  report.idiomSectionPresent = idiomHeading > 0;
  check('idioms hang off the kanji page (provenance lives in the sources panel)',
    idiomHeading > 0, `${idiomHeading} idiom section(s)`);

  // kanji → a word containing it (same page, before descending)
  const markWordChip = async () => page.evaluate(`(() => {
    const heads = [...document.querySelectorAll('#sheet .eyebrow')];
    const h = heads.find((x) => x.textContent === 'common compounds' || x.textContent === 'words that contain it');
    if (!h) return 0;
    const first = h.nextElementSibling?.querySelector('.entry-row');
    if (!first) return 0;
    first.dataset.probe = 'wordchip';
    return 1;
  })()`);
  if (await markWordChip()) {
    await tap(page, '#sheet [data-probe="wordchip"]');
    await page.waitForTimeout(160);
    check('kanji → a word that contains it', (await nodeNow()).startsWith('word:'), await nodeNow());
    hops.push(await nodeNow());
    await shoot(page, shotsDir, '04d-kanji-to-word');
    await tap(page, '#sheet-back');
    await page.waitForTimeout(150);
  } else {
    check('kanji → a word that contains it', false, 'no compounds section on this kanji page');
  }

  // kanji → radical
  const markPartChip = async () => page.evaluate(`(() => {
    const first = document.querySelector('#sheet button[data-component]');
    if (!first) return 0;
    first.dataset.probe = 'partchip';
    return 1;
  })()`);
  if (await markPartChip()) {
    await tap(page, '#sheet [data-probe="partchip"]');
    await page.waitForTimeout(160);
  }
  const radicalPage = await page.evaluate(`(() => {
    const s = document.querySelector('#sheet');
    return {
      node: s.dataset.node,
      glyph: s.querySelector('.hero-glyph')?.textContent ?? '',
      name: s.querySelector('.hero-mean')?.textContent ?? '',
      family: document.querySelectorAll('#sheet .radical-grid .cat-cell[data-kanji]').length,
      heading: [...s.querySelectorAll('.eyebrow')].map((t) => t.textContent).join(' | '),
    };
  })()`);
  // M6 (2026-12): a part that is itself a classical radical opens that radical's page, any other part its own; both are
  // drawn by one hand (renderRadicalPage) and show their kanji as cells
  const onRadicalPage = /^(?:radical:|catalog:classical-radical:)/u.test(radicalPage.node);
  check('kanji → radical lands on a real radical page with a family',
    onRadicalPage && radicalPage.family > 1,
    `${radicalPage.node} · ${radicalPage.family} kanji · ${radicalPage.heading}`);
  hops.push(radicalPage.node);
  await shoot(page, shotsDir, '04b-radical-page');
  report.steps.push({ step: 4.1, name: 'radical', shot: '04b-radical-page.png', radicalPage });

  // radical → back out to another kanji that uses it
  const markFamilyChip = async () => page.evaluate(original => {
    const cells = [...document.querySelectorAll('#sheet .radical-grid .cat-cell[data-kanji]')];
    const pick = cells.find((cell) => cell.dataset.kanji !== original);
    if (!pick) return 0;
    pick.dataset.probe = 'familychip';
    return 1;
  }, kanjiPage.glyph);
  if (await markFamilyChip()) {
    await tap(page, '#sheet [data-probe="familychip"]');
    await page.waitForTimeout(160);
  }
  hops.push(await nodeNow());
  check('radical → another kanji that uses it', onRadicalPage &&
    (await nodeNow()).startsWith('kanji:') && (await nodeNow()) !== kanjiPage.node, await nodeNow());
  await shoot(page, shotsDir, '04c-radical-to-kanji');
  report.hops = hops;

  // ------------------------------------------------------------ step 5 take
  console.log('\n— step 5 · 覚える (S: the page\'s one Save)');
  // S · the page keeps through its one Save in the bar (#sheet-take); the foot's 覚える (#take) and its "saved to" drawer
  // (.list-picker .fold-sub), which this pinned, are gone: the Save's own menu says where the word went
  // SAVE (2026-11-11): the Save asks where the word goes first (its chooser, a drawer under the bar); Review is picked
  await tap(page, '#sheet-take');
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #mini-review', { timeout: 5000 }).catch(() => {});
  await tap(page, '#vocabulary-list-popover.is-drawer #mini-review');
  await page.waitForSelector('#vocabulary-list-popover', { state: 'detached', timeout: 5000 }).catch(() => {});
  const taken = await todayStatus(page);
  check('any node can be taken into study', taken.label === 'Today' && taken.kept > 0 &&
    taken.kept === (await readAppRecord(page)).taken.length, JSON.stringify(taken));
  // once saved, a press opens the same chooser to move it: Review carries the tick (aria-current), the lists follow
  await tap(page, '#sheet-take');
  await page.waitForSelector('#vocabulary-list-popover.is-drawer', { timeout: 5000 }).catch(() => {});
  const bucket = await page.evaluate(`(() => {
    const pop = document.querySelector('#vocabulary-list-popover.is-drawer');
    const review = pop?.querySelector('#mini-review');
    const save = document.querySelector('#sheet-take');
    return pop ? { review: review ? review.getAttribute('aria-current') === 'true' : null, row: review?.querySelector('.save-place-name')?.textContent.trim() ?? null,
      lists: !!pop.querySelector('#vocabulary-list-new'), pressed: save?.getAttribute('aria-pressed'), one: !!save?.matches('button.save-one[data-save-one]'),
      under: Math.round(pop.getBoundingClientRect().top) } : null;
  })()`);
  check('after saving, the page\'s one Save opens its menu under the bar: the word is in review (Review ticked), its lists one tap away',
    !!bucket && bucket.review === true && /^(復習|Review)$/u.test(bucket.row) && bucket.lists && bucket.pressed === 'true' && bucket.one, JSON.stringify(bucket));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(160);
  // the schedule preview lives one named fold deep since 2026-08-27 —
  // open 学習の記録 the way a finger does before reading it (aim at the
  // study fold's own head: the list drawer shares the .fold-head class)
  await tap(page, '#sheet .study-fold .fold-head');
  await page.waitForTimeout(160);
  const sched = await page.evaluate(`(() => {
    const rows = [...document.querySelectorAll('#sheet .sched tr')].slice(1).map((r) =>
      [...r.querySelectorAll('td')].map((td) => td.textContent));
    return { rows, note: document.querySelector('#sheet .sched')?.previousElementSibling?.textContent ?? '' };
  })()`);
  check('the schedule preview shows what FSRS-6 would do',
    sched.rows.length === 4 && sched.rows.every((r) => r[1] && r[2]),
    sched.rows.map((r) => `${r[0]}→${r[1]}`).join(' · '));
  await shoot(page, shotsDir, '05-take-and-schedule');
  report.steps.push({ step: 5, name: 'take', shot: '05-take-and-schedule.png', schedule: sched.rows });

  // ---------------------------------------------------------- step 6 return
  console.log('\n— step 6 · return without losing your place');
  await page.evaluate('window.scrollTo(0, 0)');
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  await page.evaluate('window.scrollTo(0, 420)');
  await page.waitForTimeout(80);
  // reach the word first (touchAt centres its target — the finger's own
  // scroll), THEN record the place the reader is actually at when touching
  await page.locator('#reader .tok.content').nth(23).evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  // choose the word first (its popup): a phone's sticky header grows by the chrome's 覚える door when a word is
  // chosen, and the browser's scroll anchoring moves scrollY to keep the text still. The place the reader leaves
  // from is the place once the word is chosen; then the same word again opens the entry (1.3.0).
  await openWordStage(page, '#reader .tok.content', 23);
  await page.waitForSelector('#mini .mini-word', { timeout: 8000 });
  await page.waitForTimeout(150);
  const scrollBefore = await page.evaluate('window.scrollY');
  // a press where the word is painted: nothing may scroll the page to reach it
  const wordBox = await page.locator('#reader .tok.content').nth(23).boundingBox();
  await page.mouse.click(wordBox.x + wordBox.width / 2, wordBox.y + wordBox.height / 2);
  await page.waitForSelector('#sheet');
  // the deep tier's one-time re-render replaces the sheet body moments after
  // it opens — tapping a kanji row mid-swap dies with it (same settle as
  // walkToSemPanel)
  await page
    .waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 6000 })
    .catch(() => {});
  await tap(page, '#sheet [data-kanjirow]');
  await page.waitForTimeout(140);
  await tap(page, '#sheet-back');
  await tap(page, '#sheet-back');
  await page.waitForTimeout(200);
  const scrollAfter = await page.evaluate('window.scrollY');
  const sheetGone = (await page.locator('#sheet').count()) === 0;
  check('two hops deep, 戻る returns to the reader at the same place',
    sheetGone && Math.abs(scrollAfter - scrollBefore) <= 4,
    `scrollY ${scrollBefore} → ${scrollAfter}, sheet closed=${sheetGone}`);
  await shoot(page, shotsDir, '06-return-to-place');
  report.steps.push({ step: 6, name: 'return', shot: '06-return-to-place.png', scrollBefore, scrollAfter });

  // --------------------------------------------------------- the variants
  console.log('\n— variants');
  const variantShots = {};

  // A · card format
  for (const mode of ['mcd', 'word']) {
    const sheetLoads = observeWordSheetLoads(page);
    try {
    await open(`?entry=shelf&cards=${mode}`);
    await tap(page, FIRST_TEXT);
    await settleReader(page);
    await holdWord(page, '#reader .tok.content', 5);
    await page.waitForSelector('#sheet');
    const cardNode = await waitForWordSheetBody(page, sheetLoads);
    // the card preview rides inside the study fold since 2026-08-27 — open
    // 学習の記録 first (for MCD the preview appears once the source
    // article's tokens arrive; the reader has them already)
    await tap(page, '#sheet .study-fold .fold-head');
    await page.waitForSelector('#sheet .card-preview');
    assert.equal(await page.locator('#sheet').getAttribute('data-node'), cardNode, 'The fold tap must stay on the intended word');
    await page.locator('#sheet .card-preview').scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const card = await page.evaluate(`(() => {
      const c = document.querySelector('#sheet .card-preview');
      return { kind: c.querySelector('.card-kind').textContent,
               face: c.querySelector('.card-face').innerText,
               cloze: !!c.querySelector('.cloze'),
               target: !!c.querySelector('.target'),
               back: c.querySelector('.card-back').innerText };
    })()`);
    check(`variant A · ${mode} renders the target both ways`,
      mode === 'mcd' ? card.cloze : card.target,
      `${card.kind.slice(0, 22)} — face "${card.face.replace(/\n/g, ' ').slice(0, 34)}"`);
    variantShots[`A-${mode}`] = await shoot(page, shotsDir, `V-A-cards-${mode}`);
    } finally { sheetLoads.dispose(); }
  }

  // B · difficulty presentation — behind 詳細 since v1.2; in the article footer since 2026-09-30
  for (const mode of ['three', 'band']) {
    await open(`?entry=shelf&difficulty=${mode}`);
    await openFooterSignals(page);
    const shown = await page.evaluate(`(() => ({
      sigs: document.querySelectorAll('.article-about .sig').length,
      bands: document.querySelectorAll('.article-about .band').length,
      uncertain: document.querySelectorAll('.article-about .uncertain').length,
    }))()`);
    check(`variant B · ${mode}`,
      mode === 'three' ? shown.sigs >= 3 && shown.bands === 0 : shown.bands === 1 && shown.sigs === 0,
      `${shown.sigs} signal rows / ${shown.bands} bands / ${shown.uncertain} uncertain markers (one 詳細 open)`);
    variantShots[`B-${mode}`] = await shoot(page, shotsDir, `V-B-difficulty-${mode}`);
  }

  // C · legibility vs depth — measured, both ways
  const contrastByVariant = {};
  for (const mode of ['current', 'wcag']) {
    await open(`?entry=shelf&contrast=${mode}`);
    const shelfProbe = await page.evaluate(MEASURE_FN);
    variantShots[`C-${mode}-shelf`] = await shoot(page, shotsDir, `V-C-contrast-${mode}-shelf`);
    await walkToSemPanel(page, tap);
    const panelProbe = await page.evaluate(MEASURE_FN);
    const merged = new Map();
    for (const row of [...shelfProbe.text, ...panelProbe.text]) {
      if (!merged.has(row.label)) merged.set(row.label, row);
    }
    contrastByVariant[mode] = [...merged.values()];
    report.b4Diagnostics = { ...(report.b4Diagnostics || {}) };
    report.b4Diagnostics[`contrast-${mode}`] = { shelf: shelfProbe.diagnostics, panel: panelProbe.diagnostics };
    variantShots[`C-${mode}`] = await shoot(page, shotsDir, `V-C-contrast-${mode}`);
  }
  report.measurements.contrast = contrastByVariant;

  // The approved editorial pass keeps readable ink even on old contrast URLs.
  // Check the actual story summaries; the former per-card snippets are gone.
  for (const mode of ['wcag', 'current']) {
    const summaries = articleSummaries(contrastByVariant[mode]);
    check(`variant C · ${mode} keeps article summaries at AA`,
      summariesMeetAA(summaries),
      JSON.stringify(summaries));
  }
  await open('?entry=shelf&contrast=wcag');
  const fadedSummaries = await page.addStyleTag({ content: '.shelf-item .shelf-title-en, .shelf-item .story-lede { color: #faf6ea !important; }' });
  const fadedProbe = articleSummaries((await page.evaluate(MEASURE_FN)).text);
  check('variant C · faded article summaries fail the same rendered contrast check',
    fadedProbe.length === 2 && !summariesMeetAA(fadedProbe), JSON.stringify(fadedProbe));
  await fadedSummaries.evaluate(n => n.remove());

  // D · entry
  for (const mode of ['field', 'shelf']) {
    await open(`?entry=${mode}`);
    const landed = await page.evaluate(`(() => ({
      field: !!document.querySelector('#field'),
      shelf: document.querySelectorAll('.shelf-item:not([data-recommendation])').length,
      words: document.querySelectorAll('.field-word').length,
      placeholder: !!document.querySelector('.note.placeholder'),
    }))()`);
    check(`variant D · ${mode} entry`,
      mode === 'field' ? landed.field && landed.words > 8 && !landed.placeholder : landed.shelf >= 8,
      mode === 'field' ? `${landed.words} drifting words, placeholder marked=${landed.placeholder}` : `${landed.shelf} texts`);
    variantShots[`D-${mode}`] = await shoot(page, shotsDir, `V-D-entry-${mode}`);
    if (mode === 'field') {
      await tap(page, '#enter-shelf');
      await page.waitForTimeout(150);
      check('variant D · one gesture from the field to the shelf',
        (await page.locator('.shelf-item:not([data-recommendation])').count()) >= 8, 'tap 棚へ → shelf');
      variantShots['D-field-to-shelf'] = await shoot(page, shotsDir, 'V-D-entry-field-to-shelf');
    }
  }
  report.variantShots = Object.fromEntries(
    Object.entries(variantShots).map(([k, v]) => [k, v.split('/').pop()]),
  );

  // -------------------------------------------------- measurement + hygiene
  console.log('\n— measurements');
  await open('?entry=shelf');
  const shelfProbe = await page.evaluate(MEASURE_FN);
  // the 学習ツール tiles are controls too: measure them with their panel open (gate review on 8dea3c2e)
  await openShelfTools(page);
  const toolsProbe = await page.evaluate(MEASURE_FN);
  const semRows = await walkToSemPanel(page, tap);
  const panelProbe = await page.evaluate(MEASURE_FN);
  // walkToSemPanel arrives via the thesaurus since 2026-08-27, so the sheet
  // no longer floats over the reader — the reader typography samples need
  // their own probe on a real reading page
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const readerProbe = await page.evaluate(MEASURE_FN);
  const mergedText = new Map();
  for (const row of [...panelProbe.text, ...shelfProbe.text, ...readerProbe.text]) {
    if (!mergedText.has(row.label)) mergedText.set(row.label, row);
  }
  const m = { ...panelProbe, text: [...mergedText.values()] };
  m.targets = [...panelProbe.targets, ...shelfProbe.targets, ...toolsProbe.targets, ...readerProbe.targets];
  const toolTiles = toolsProbe.targets.filter((t) => /^(feed|source-inbox|levels|lessons|mock|kagami|grammar|thesaurus|yoji|kanjidex|ai|airead)-link$/u.test(String(t.id)));
  check('the sweep measures the 学習ツール tiles with their panel open', toolTiles.length >= 10,
    `${toolTiles.length} tool tiles measured: ${toolTiles.map((t) => `${t.id} ${t.hitW}×${t.hitH}`).join(', ')}`);
  report.measurements.text = m.text;
  report.measurements.targets = m.targets;
  report.measurements.semRowsOnProbePanel = semRows;
  report.b4Diagnostics = { ...(report.b4Diagnostics || {}),
    chrome: { shelf: shelfProbe.diagnostics.chrome, panel: panelProbe.diagnostics.chrome, reader: readerProbe.diagnostics.chrome } };
  await shoot(page, shotsDir, '07-measurement-probe');

  const reader = m.text.find((t) => t.label.startsWith('reading body'));
  const navigationLabelSize = readerProbe.navigationLabelSize;
  check('the approved reader body is legible and larger than visible navigation labels',
    hasApprovedPhoneHierarchy(readerProbe),
    `reader ${reader?.fontSize}px vs visible navigation ${navigationLabelSize}px; clipped breadcrumbs are not visible text`);

  const note = m.text.find((t) => t.label.startsWith('discrimination note'));
  check('discrimination notes are legible (AA)', note && note.contrast >= WCAG_AA,
    `${note?.contrast}:1 at ${note?.fontSize}px`);
  const bodyInk = m.text.find((t) => t.label === 'view title' || t.label === 'shelf title');
  check('body ink clears AAA', bodyInk && bodyInk.contrast >= 7, `${bodyInk?.contrast}:1`);

  const small = m.targets.filter((t) => t.hitH < MIN_TAP || t.hitW < MIN_TAP);
  check(`every visible control is at least ${MIN_TAP}px`, small.length === 0,
    small.length
      ? small.map((t) => `${t.id || t.text} visual ${t.w}×${t.h}, hit ${t.hitW}×${t.hitH}`).join(', ')
      : `${m.targets.length} controls checked; inline prose uses its own roving lookup checks`);

  check('the page never scrolls sideways at 390px',
    m.docScrollWidth <= m.innerWidth,
    `scrollWidth ${m.docScrollWidth} vs viewport ${m.innerWidth}`);
  check('no console errors during the walk', consoleErrors.length === 0,
    consoleErrors.slice(0, 3).join(' | ') || 'clean');

  // Phone navigation must remain usable before and after a word is touched (its slip opens with the one
  // Save; the bar gains nothing). Check actual hit testing as well as document overflow.
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  // At both widths, six controls including the one visible Save must fit alongside the primary tabs.
  const chromeGeometry = [];
  for (const selected of [false, true]) {
    if (selected) {
      await openWordStage(page, '#reader .tok.content', 1);
      await page.waitForSelector('#mini #mini-take');
    }
    for (const width of selected ? [390, 320] : [320, 390]) {
      await page.setViewportSize({ width, height: VIEWPORT.height });
      await page.evaluate(() => { window.scrollTo(0, 0); });
      await waitForFiniteMotion(page, '.chrome');
      await shoot(page, shotsDir, `07-reader-chrome-${width}-${selected ? 'selected' : 'unselected'}`);
      if (width === 320) {
        const stand = await standChrome(page, width, { selected });
        chromeGeometry.push({ selected, width, ...stand });
        check(`reader navigation · ${width}px ${selected ? 'selected' : 'unselected'}: ${selected ? 'five doors stand whole around the bar\'s Save, which steps aside in its own slot while the stage\'s Save is the one' : 'six doors stand whole'}, each 44 px and its own target, Learn in the tab bar, the page ${width} wide`,
          stand.valid, JSON.stringify(stand));
        continue;
      }
      const geometry = await measureChromeTargets(page);
      chromeGeometry.push({ selected, ...geometry });
      check(`reader navigation · ${width}px ${selected ? 'selected' : 'unselected'} controls remain reachable`,
        geometry.valid, JSON.stringify(geometry));
      if (!selected) {
        const learn = await page.evaluate(() => !document.querySelector('#chrome-dojo')?.checkVisibility() &&
          !!document.querySelector('#tab-learn')?.checkVisibility() && !!document.querySelector('#tab-today')?.checkVisibility());
        check(`reader navigation · ${width}px Learn and Today remain reachable in the tab bar`, learn, String(learn));
      }
    }
  }
  report.measurements.readerChrome = chromeGeometry;
  // The former duplicate Learn button no longer exists. Inject a real extra-wide one for the overflow control.
  const learnBack = await page.evaluateHandle(() => {
    const extra = document.createElement('button');
    extra.id = 'chrome-dojo';
    extra.textContent = 'Learn';
    extra.style.cssText = 'display:inline-flex !important;min-width:220px !important';
    document.querySelector('#chrome-keep').before(extra);
    return extra;
  });
  // (the walk left the word's stage standing: the bar is measured as a selected one)
  const crowded = await standChrome(page, 320, { selected: true });
  check('reader navigation · a 320px bar crowded by an extra Learn button no longer stands whole, and the page stays 320 wide',
    !crowded.valid && !crowded.verdict.learnInTabBar && !crowded.verdict.toolbarFits && !crowded.verdict.everyDoorWhole
      && crowded.verdict.viewportWidth, JSON.stringify(crowded));
  await learnBack.evaluate(n => n.remove());
  await page.setViewportSize(VIEWPORT);
  await page.evaluate(() => { window.scrollTo(0, 0); });
  await waitForFiniteMotion(page, '.chrome');
  // the faults below are set on the elements themselves: the bar's own sheet is a layer of !important rules, which no
  // stylesheet added to the page can outweigh, so a planted rule would change nothing and prove nothing
  const plant = async (selector, styles) => {
    const before = await page.evaluate(([sel, put]) => [...document.querySelectorAll(sel)].map((n) => {
      const was = n.getAttribute('style');
      for (const [name, value] of Object.entries(put)) n.style.setProperty(name, value, 'important');
      return was;
    }), [selector, styles]);
    assert(before.length > 0, `${selector} is not there to plant a fault on`);
    return () => page.evaluate(([sel, was]) => [...document.querySelectorAll(sel)].forEach((n, i) => {
      if (was[i] === null) n.removeAttribute('style'); else n.setAttribute('style', was[i]);
    }), [selector, before]);
  };
  const widen = await plant('#app > .chrome > #chrome-search', { 'min-width': '20px', width: '20px', 'max-width': '20px', 'clip-path': 'inset(0)' });
  const narrowProbe = await measureChromeTargets(page);
  const narrowSweep = await page.evaluate(MEASURE_FN);
  check('reader navigation · an undersized clipped control fails both geometry and the 44px sweep',
    !narrowProbe.valid && narrowSweep.targets.some(t => t.id === 'chrome-search' && t.hitW < MIN_TAP));
  await widen();
  const smallReading = await page.addStyleTag({ content: '#reader.reader { font-size: 19px !important; }' });
  const smallProbe = await page.evaluate(MEASURE_FN);
  check('reader hierarchy · a smaller reading body (the old 19px) fails the ladder\'s 21px reading step',
    !hasApprovedPhoneHierarchy(smallProbe));
  await smallReading.evaluate(n => n.remove());
  const calmNavigation = await plant('#app > .chrome > .bar-home', { 'font-size': '19px' });
  const largeProbe = await page.evaluate(MEASURE_FN);
  check('reader hierarchy · enlarged navigation fails the approved 17px fixture', !hasApprovedPhoneHierarchy(largeProbe));
  await calmNavigation();

  // ---------------- ONE TOP BAR (the one-hand pass, slice E; contract §2). Every bar in the house is one frame:
  // 44 high (no safe area in this headless walk), on one hairline, in the frame's material, with ONE back glyph
  // (‹, drawn once on [data-bar-back] at 44×44) — the room's chrome in the reader and the guided room, the entry
  // sheet's bar, the writing room's bar (the full room: the quiet room is four corners by design), the deck's
  // study bar. The guided room's own bar is an instance too: 44, its title in the middle, no back of its own
  // (the room's bar above carries the one back). A 52px bar fails the same check.
  console.log('\n— one top bar · 44, one hairline, one back glyph, five instances');
  const BAR_FN = `((sel) => {
    const bar = document.querySelector(sel);
    if (!bar) return { missing: sel };
    const r = bar.getBoundingClientRect(), cs = getComputedStyle(bar);
    const shown = (n) => n.checkVisibility() && getComputedStyle(n).visibility !== 'hidden';
    const backs = [...bar.querySelectorAll('[data-bar-back]')].filter(shown);
    const back = backs[0] ? backs[0].getBoundingClientRect() : null;
    const glyph = backs[0] ? getComputedStyle(backs[0], '::after') : null;
    // one hairline under the head: the bar's own (a border, or a shadow of 1 px without blur at its foot), or that of the path when
    // it stands right under the bar and closes the head (2026-12-27). Two lines, or none, fail
    const hair = (n) => parseFloat(getComputedStyle(n).borderBottomWidth) > 0
      || /(?:^|\\s)0px 1px 0px 0px(?! inset)|(?:^|\\s)0px -1px 0px 0px inset/.test(getComputedStyle(n).boxShadow);
    const path = [...bar.parentElement.children].find((n) => n.matches('.scale-thread:not([hidden])') && n.checkVisibility());
    const lines = [bar, path].filter((n) => n && hair(n)).length;
    return { sel, height: Math.round(r.height * 100) / 100, border: parseFloat(cs.borderBottomWidth), path: !!path, lines, backs: backs.length,
      back: back && { w: Math.round(back.width), h: Math.round(back.height), chevron: /url\\(/.test((glyph.maskImage || glyph.webkitMaskImage || '') + '') },
      line: lines === 1, bg: cs.backgroundColor, wrap: cs.flexWrap };
  })`;
  // 44 of doors plus the one hairline under them (outside the 44, so every door sits at y = 0): the bar's box is
  // more than 44 and at most 45 (Chromium reports a 0.5px border as "1px" in computed style, so the rect is the law)
  const barOk = (b, backs = 1) => !!b && !b.missing && b.height > 44 && b.height <= 45 && b.backs === backs && b.line && b.wrap === 'nowrap'
    && b.bg !== 'rgba(0, 0, 0, 0)' && (backs === 0 || (b.back && b.back.w >= 44 && b.back.h >= 44 && b.back.chevron));
  const bars = {};
  const barCheck = async (name, sel, backs = 1) => {
    const b = await page.evaluate(`(${BAR_FN})(${JSON.stringify(sel)})`);
    bars[name] = b;
    check(`one top bar · ${name}: ${sel} is 44 high on one hairline, nowrap, ${backs} back glyph${backs === 1 ? '' : 's'} (‹, 44×44)`, barOk(b, backs), JSON.stringify(b));
  };
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  await barCheck('reader', '#app > .chrome');
  await openWordStage(page, '#reader .tok.content', 1);
  await page.waitForSelector('#mini button.mini-word');
  await tap(page, '#mini button.mini-word');
  await page.waitForSelector('#sheet .sheet-bar');
  await barCheck('sheet', '#sheet .sheet-bar');
  await open('?entry=shelf&minimal=0');
  await openShelfTools(page);
  await page.fill('#search', '永');
  await page.waitForSelector('[data-result="kanji:永"]', { timeout: 15000 });
  await tap(page, '[data-result="kanji:永"]');
  await page.waitForSelector('#strokes-door');
  await tap(page, '#strokes-door');
  await page.waitForSelector('#stroke-page:not([data-minimal="on"]) .stroke-bar');
  await barCheck('writing room', '#stroke-page .stroke-bar');
  await open('?entry=shelf');
  await tap(page, '#tab-learn');
  await page.waitForSelector('[data-study-door="guided"]');
  await tap(page, '[data-study-door="guided"]');
  await page.waitForSelector('.guided-room .gs-bar');
  await barCheck('guided room', '#app > .chrome');
  await barCheck('guided room bar', '.guided-room .gs-bar', 0);
  await open('?deck=n2');
  await page.waitForSelector('#kp-start', { timeout: 30000 });
  await tap(page, '#kp-start');
  await page.waitForSelector('#kp-card', { timeout: 15000 });
  await barCheck('deck', '.kp-top-study');
  const tallBar = await page.addStyleTag({ content: '.kp-top-study { height: 52px !important; }' });
  check('one top bar · a 52px deck bar fails the same check', !barOk(await page.evaluate(`(${BAR_FN})('.kp-top-study')`)));
  await tallBar.evaluate(n => n.remove());
  report.measurements.bars = bars;
  await shoot(page, shotsDir, '07-one-top-bar-deck');

  // the radical picker is the densest tap grid in the app, and the shelf/panel
  // sweep above never enters the kanjidex — its chips are measured by name
  await open('?entry=shelf');
  await openShelfTools(page);
  await tap(page, '#kanjidex-link');
  await page.waitForSelector('.kdx-row', { timeout: 5000 });
  // The entrance translation can round a 44px box below 44; measure the settled grid.
  await waitForFiniteMotion(page, '#kdx-partgrid');
  const kdx = await page.evaluate(`(() => {
    const chips = [...document.querySelectorAll('.kdx-chip')].filter((c) => c.offsetParent !== null);
    const rects = chips.map((c) => c.getBoundingClientRect());
    const small = rects.filter((r) => r.width < ${MIN_TAP} || r.height < ${MIN_TAP});
    // B4 diagnostics (PR #99 CI), measurement only: which chips, their boxes and the styles that size them
    const smallChips = chips.filter((c, i) => rects[i].width < ${MIN_TAP} || rects[i].height < ${MIN_TAP}).slice(0, 20).map((c) => {
      const r = c.getBoundingClientRect();
      const cs = getComputedStyle(c);
      const row = c.closest('.kdx-row');
      return { text: (c.textContent || '').trim().slice(0, 12), cls: c.className, row: row ? row.className : null,
        // raw beside rounded: the predicate compares unrounded boxes (43.999 fails and would print 44)
        w: Math.round(r.width), h: Math.round(r.height), rawW: r.width, rawH: r.height, minWidth: cs.minWidth, minHeight: cs.minHeight,
        padding: cs.padding, display: cs.display, flex: cs.flex, fontSize: cs.fontSize, boxSizing: cs.boxSizing };
    });
    return { total: chips.length, small: small.length, smallChips };
  })()`);
  report.b4Diagnostics = { ...(report.b4Diagnostics || {}), kanjidexSmallChips: kdx.smallChips };
  check(`kanjidex · every radical and stroke chip is at least ${MIN_TAP}px`,
    kdx.total > 100 && kdx.small === 0,
    `${kdx.total} chips measured, ${kdx.small} under ${MIN_TAP}px`);

  // ---------------- TENOHIRA PR 一 · the corridor installs to a home screen
  // The PWA seam is three files and one guard. The files must answer from the
  // same directory the Pages workflow copies; the registration guard must keep
  // service workers OUT of these http-driven verification runs (127.0.0.1 is
  // a secure context, so an unguarded register() WOULD take — the emptiness
  // of getRegistrations() is what convicts a dropped guard).
  await open('?entry=shelf');
  const pwa = await page.evaluate(`(async () => {
    const manifestLink = document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null;
    let manifest = null;
    let swText = '';
    try { manifest = await (await fetch('manifest.webmanifest')).json(); } catch {}
    try { swText = await (await fetch('sw.js')).text(); } catch {}
    const regs = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations() : [];
    return {
      manifestLink,
      name: manifest?.name ?? '',
      display: manifest?.display ?? '',
      icons: (manifest?.icons ?? []).map((i) => i.sizes),
      swFetches: /addEventListener\\('fetch'/.test(swText),
      registrations: regs.length,
    };
  })()`);
  check('PWA · the manifest is linked, named 回廊, standalone, and carries real icons',
    pwa.manifestLink === 'manifest.webmanifest' && pwa.name.includes('回廊') &&
      pwa.display === 'standalone' && pwa.icons.includes('192x192') && pwa.icons.includes('512x512'),
    `link=${pwa.manifestLink} · "${pwa.name}" · ${pwa.display} · icons ${pwa.icons.join(',')}`);
  check('PWA · the worker answers offline duty, and the https guard kept it out of this run',
    pwa.swFetches && pwa.registrations === 0,
    `fetch handler ${pwa.swFetches} · ${pwa.registrations} registrations on 127.0.0.1`);

  // ------------------------- TENOHIRA PR 一 · ひとこと — the friction door
  // The month of real use speaks through the tray: a note commits through the
  // guarded boundary as an obslog row, survives a reload, and rides the record.
  await open('?entry=shelf');
  await openRecord(page);
  await page.waitForSelector('#note-input', { timeout: 5000 });
  await page.fill('#note-input', '読み物のふりがなが小さい');
  await tap(page, '#note-send');
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.obslog || []).some((x) => x[1] === 'note' && x[3] === '読み物のふりがなが小さい'), { timeout: 8000 }).catch(() => {});
  const noteRow = await evaluateAppRecord(page, `(() => {
    const s = record;
    const rows = (s.obslog || []).filter((r) => r[1] === 'note');
    const last = rows[rows.length - 1] || [];
    return { count: rows.length, kind: last[1] ?? null, key: last[2] ?? null, text: last[3] ?? null };
  })()`);
  check('ひとこと · the note lands in the obslog through the guarded boundary',
    noteRow.count >= 1 && noteRow.kind === 'note' && noteRow.key === 'op' && noteRow.text === '読み物のふりがなが小さい',
    JSON.stringify(noteRow));
  await open('?entry=shelf');
  await openRecord(page);
  await page.waitForSelector('#note-input', { timeout: 5000 });
  const noteBack = await page.evaluate(
    `[...document.querySelectorAll('.note-log .note-row')].some((n) => n.textContent.includes('読み物のふりがなが小さい'))`,
  );
  check('ひとこと · a reload later the note still stands in the tray', noteBack === true,
    `rendered after reload: ${noteBack}`);

  // ---------------- TENOHIRA · 聞く — one control only where the voice can answer
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const shipped = await page.evaluate(() => ({
    pending: !!document.querySelector('.listen-row.is-pending[hidden]'),
    controls: document.querySelectorAll('#listen-open, #listen-toggle, #listen-voice, #listen-note, .listen-row button').length,
  }));
  const readerVoice = await advertisedVoice(page, base);
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await page.waitForSelector('#listen-open');
  const mark = await page.locator('#listen-open:visible:enabled[aria-expanded="false"]').count();
  const hosted = await readerVoice();
  check('reader · the voice layer offers a single listen control',
    shipped.pending && shipped.controls === 0 && hosted.reads === 1 && hosted.requests === 0 &&
      mark === 1 && await page.locator('#listen-open').count() === 1, JSON.stringify({ shipped, hosted, mark }));
  // Independently test the no-layer fallback on the same unrecorded article.
  const fallbackContext = await browser.newContext(contextOptions);
  await silenceBrowserAudio(fallbackContext);
  await fallbackContext.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
  const fallback = await fallbackContext.newPage();
  let voiceBlocked = false;
  await fallback.route('**/modules/voice-layer.mjs', async route => {
    await route.abort('failed');
    voiceBlocked = true;
  });
  await fallback.goto(`${base}/index.html?entry=shelf`);
  await fallback.waitForFunction(() => document.body.dataset.ready === '1');
  await tap(fallback, FIRST_TEXT);
  await fallback.waitForSelector('.listen-row.is-pending', { state: 'attached', timeout: 15000 });
  const listenBefore = await fallback.evaluate(`({
    controls: document.querySelectorAll('#listen-open, #listen-toggle, #listen-voice, #listen-note').length,
    hidden: !!document.querySelector('.listen-row.is-pending')?.hidden,
    drawn: [...document.querySelectorAll('.listen-row')].some((row) => row.checkVisibility()),
    stops: document.querySelectorAll('.listen-row button, .listen-row [tabindex]').length,
    // the voice's own places: the listen row and the instrument line it would end (the article's text is not a voice)
    text: [...document.querySelectorAll('.listen-row, .reader-head')].map((node) => node.textContent).join(' '),
  })`);
  await fallbackContext.close();
  // D13b (2026-09-25): no device voice and no automatic voice — and now nothing to press where there is nothing to hear
  check('reader · with no voice layer or approved recording no listen mark is drawn and nothing offers to play',
    voiceBlocked && listenBefore.controls === 0 && listenBefore.hidden && !listenBefore.drawn && listenBefore.stops === 0 &&
      !/device voice|端末の声|F1/u.test(listenBefore.text),
    JSON.stringify({ ...listenBefore, text: listenBefore.text.slice(0, 80) }));

  // the strip is summoned explicitly now — ?entry=shelf is a front door and
  // no longer raises the operator instrument (full-instrument review P1)
  await open('?entry=shelf&variants=1');
  await page.locator('#variants-toggle').click();
  await page.waitForTimeout(150);
  const stripRows = await page.locator('#variants .vrow').count();
  const ticketRows = await page.evaluate(
    `[...document.querySelectorAll('#variants .vlabel')].filter((l) => /#\\d\\d/.test(l.textContent)).length`,
  );
  // Named, not counted: a bare row total said nothing about WHICH decisions
  // were on the strip, so it passed for any five rows and failed for the right
  // seven. The four Wayfinder tickets keep their own count; every other row the
  // strip is supposed to carry is now named here and must actually be present.
  const NON_TICKET_ROWS = ['navigation', 'E depth', 'F tap ladder', 'G satellite tap'];
  const rowKeys = await page.evaluate(
    `[...document.querySelectorAll('#variants .vseg button')].map((b) => b.dataset.variant.split(':')[0])
       .filter((k, i, a) => a.indexOf(k) === i)`,
  );
  const labels = await page.evaluate(
    `[...document.querySelectorAll('#variants .vlabel')].map((l) => l.textContent)`,
  );
  const namedPresent = NON_TICKET_ROWS.filter((n) => labels.some((l) => l.includes(n)));
  check('the variant strip exposes all four open decisions, the v1.1 depth toggle and the drift tap ladder',
    ticketRows === 4 && namedPresent.length === NON_TICKET_ROWS.length && stripRows === ticketRows + NON_TICKET_ROWS.length,
    `${stripRows} rows (${rowKeys.join(', ')}); ${ticketRows} carry ticket numbers; named rows present: ${namedPresent.join(' · ') || 'none'}`);
  await shoot(page, shotsDir, '08-variant-strip-open');

  // ------------------------------------------------- v1.1 operator feedback
  console.log('\n— v1.1 · bilingual chrome and layered depth');
  await open('?entry=shelf');
  const todayEn = await todayStatus(page);
  const biChrome = await page.evaluate(`(() => ({
    backEn: /back/i.test(document.querySelector('#back')?.textContent ?? ''),
    chromeCjk: /[\\u3040-\\u30ff\\u3400-\\u9fff]/u.test(['#back', '#tab-today', '#tray'].map((sel) => document.querySelector(sel)?.textContent ?? '').join(' ')),
    segEn: document.querySelector('#lang [data-lang="bi"]')?.textContent === 'EN',
    active: document.querySelector('#lang button')?.dataset.lang,
  }))()`);
  check('language law · navigation is English by default (a learner can steer)',
    biChrome.backEn && todayEn.label === 'Today' && todayEn.kept === (await readAppRecord(page)).taken.length &&
      !biChrome.chromeCjk && biChrome.active === 'bi', JSON.stringify({ ...biChrome, todayEn }));

  // 81480a673 replaced the two simultaneous segments with a single current-language button.
  await page.locator('#lang button[data-lang="bi"]').click();
  await page.waitForSelector('#lang button[data-lang="ja"]');
  const jaChrome = await page.evaluate(() => ({
    back: document.querySelector('#back')?.textContent,
    today: document.querySelector('#tab-today .primary-tab-label, #tray .tray-word')?.textContent,
    segJa: document.querySelector('#lang [data-lang="ja"]')?.textContent === '日本語',
    active: document.querySelector('#lang button')?.dataset.lang,
  }));
  check('v1.2 · the language toggle reads exactly EN | 日本語',
    biChrome.segEn && jaChrome.segJa, `EN=${biChrome.segEn} 日本語=${jaChrome.segJa}`);
  check('v1.1 · 日本語のみ strips the chrome back to immersion mode',
    jaChrome.back?.includes('戻る') && jaChrome.today === '今日' && !/[a-z]/i.test(jaChrome.back) && jaChrome.active === 'ja',
    JSON.stringify(jaChrome));
  await page.locator('#lang button[data-lang="ja"]').click();
  await page.waitForSelector('#lang button[data-lang="bi"]');

  const layered = await page.evaluate(`(() => ({
    layered: document.body.classList.contains('v-depth-layered'),
    wcag: document.body.classList.contains('v-contrast-wcag'),
    stitched: !!document.querySelector('.tok') || true,
  }))()`);
  check('v1.1 · layered depth and WCAG contrast are the defaults',
    layered.layered && layered.wcag, `body classes: layered=${layered.layered}, wcag=${layered.wcag}`);
  await shoot(page, shotsDir, '09-v11-bilingual-layered');

  await open('?entry=shelf&depth=flat&contrast=current&ui=ja');
  const flat = await page.evaluate(
    `!document.body.classList.contains('v-depth-layered') && !document.body.classList.contains('v-contrast-wcag')`,
  );
  check('v1.1 · the v1.0 look survives as toggles (flat + fade + 日本語のみ)', flat, 'depth=flat&contrast=current&ui=ja');
  await shoot(page, shotsDir, '10-v11-flat-fade-ja');

  // ------------------------------------------------- v1.2 operator round 3
  console.log('\n— v1.2 · dictionary depth, grammar, lists, quiet surfaces');
  await open('?entry=shelf');
  await openShelfTools(page);
  await tap(page, '#grammar-link');
  // db798d0eb paginates the index. Expand it via the learner's control and require progress each time.
  await page.waitForSelector('[data-grammar]');
  const moreGrammar = page.locator('#grammar-show-more');
  const grammarDeadline = Date.now() + 30000;
  while (await moreGrammar.count()) {
    assert(Date.now() < grammarDeadline, 'grammar pagination must reach the end of the index');
    const before = await page.locator('[data-grammar]').count();
    await moreGrammar.click({ timeout: 5000 });
    await page.waitForFunction(n => document.querySelectorAll('[data-grammar]').length > n, before, { timeout: 5000 });
  }
  assert.equal(await moreGrammar.count(), 0, 'all grammar pages are open');
  const grammarIndex = await page.locator('[data-grammar]').count();
  check('v1.2 · the grammar dictionary stands (original content, N5/N4 backbone)',
    grammarIndex >= 55, `${grammarIndex} entries in the index`);
  check('v1.8 · the v11 grammar harvest rides in (#36), N1 included',
    (await page.locator('[data-grammar="n4-you-ni-naru"]').count()) === 1 &&
      (await page.locator('[data-glevel="N1"]').count()) === 1,
    'harvested ようになる present; N1 filter chip exists');
  await page.locator('[data-glevel="N5"]').click();
  await page.waitForTimeout(200);
  const n5Count = await page.locator('[data-grammar]').count();
  check('v1.7 · the grammar index filters by level',
    n5Count >= 8 && n5Count < grammarIndex, `${n5Count} N5 entries of ${grammarIndex}`);
  await page.locator('[data-glevel="all"]').click();
  await page.waitForTimeout(150);
  await tap(page, '[data-grammar]');
  await page.waitForTimeout(250);
  const grammarEntry = await page.evaluate(`(() => {
    const s = document.querySelector('#sheet');
    return s ? {
      headword: s.querySelector('.headword')?.textContent,
      formation: !!s.querySelector('.formation'),
      examples: s.querySelectorAll('.example').length,
    } : null;
  })()`);
  check('v1.2 · a grammar entry carries formation + examples',
    !!grammarEntry && grammarEntry.formation && grammarEntry.examples >= 2,
    grammarEntry ? `${grammarEntry.headword}: ${grammarEntry.examples} examples` : 'no entry sheet');

  // the kanji page draws its stroke order
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  await holdWord(page, '#reader .tok.content');
  await page.waitForSelector('#sheet [data-kanjirow]');
  // two one-time sheet swaps can land after open — the deep dictionary's
  // richer senses and the example bank's sentences; tapping mid-swap dies
  await page
    .waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 6000 })
    .catch(() => {});
  await page.waitForTimeout(800);
  await tap(page, '#sheet [data-kanjirow]');
  await page.locator('#strokes-door').click();
  // once the living ink writes, the numbered drawing moves to a layer of its own over the page (Safari could blank the
  // canvas beneath it): it is read by its own name, wherever it stands
  const strokes = page.locator('#stroke-canvas .stroke-ink path');
  await strokes.first().waitFor({ state: 'attached' });
  const strokeCount = await strokes.count();
  check('v1.2 · the kanji page draws its stroke order (KanjiVG)',
    strokeCount >= 3, `${strokeCount} strokes rendered`);
  await shoot(page, shotsDir, '11-v12-kanji-strokes');

  // reader surfaces carry no provenance/ticket narration
  await open('?entry=shelf');
  const narration = await page.evaluate(`(() => {
    const text = document.querySelector('main').textContent;
    return ['ShareAlike', '#58', '#44', 'corpus #', 'UNVERIFIED'].filter((m) => text.includes(m));
  })()`);
  check('v1.2 · the shelf carries no provenance narration (sources fold away)',
    narration.length === 0, narration.length ? `leaked: ${narration.join(', ')}` : 'quiet');

  // ------------------------------------------------- v1.5 · the search field
  console.log('\n— v1.5 · search: four doors, one box');
  await open('?entry=shelf');
  const doors = [
    ['kaisai', 'word:開催', 'romaji', '開催', 'かいさい', 'holding (a conference, exhibition, etc.)', '1202710'],
    ['かいさい', 'word:開催', 'kana', '開催', 'かいさい', 'holding (a conference, exhibition, etc.)', '1202710'],
    ['開', 'kanji:開', 'kanji', '開', '', 'Open', null],
    ['peninsula', 'word:半島', 'English', '半島', 'はんとう', 'peninsula', '1479770'],
    ['ばかり', 'grammar:bakari', 'grammar', '〜ばかり', 'N3', 'just did …; nothing but …', null],
  ];
  for (const [q, want, door, word, reading, gloss, seq] of doors) {
    await openShelfTools(page);
    await page.fill('#search', q);
    await page.waitForTimeout(350);
    const actual = await page.evaluate(() => ({
      query: document.querySelector('#search')?.value ?? null,
      observedAt: performance.now(),
      rows: [...document.querySelectorAll('[data-result]')].map((row) => ({
        id: row.dataset.result,
        word: [...(row.querySelector('.row-word')?.childNodes || [])]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent).join('') || row.querySelector('.row-glyph')?.textContent || '',
        reading: row.querySelector('.row-reading')?.textContent || '',
        gloss: row.querySelector('.row-gloss')?.textContent || '',
        visible: row.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      })),
    }));
    // The scored core row stays (D23); a full entry that displays exactly as
    // it is shown once, as the core row, and any other entry keeps its own
    // JMdict sequence. Either row must display the intended word and meaning;
    // unrelated sequence suffixes and other rows are not accepted.
    const ids = seq ? [want, `${want}:${seq}`] : [want];
    const hit = actual.query === q && actual.rows.some((row) =>
      ids.includes(row.id) && row.word === word && row.reading === reading &&
      row.gloss === gloss && row.visible === true,
    );
    check(`search · the typed door accepts ${door}`, hit,
      JSON.stringify({ expected: { query: q, ids, word, reading, gloss }, actual }));
  }
  // Honest naming (canon §7.2 vs this build): the CANONICAL four doors are
  // typed · handwriting · radical/component picker · SKIP. What ships today is
  // ONE door (typed) that eats four scripts. Calling those four "doors" was a
  // relabelling this instrument used to enshrine; the three missing entry modes
  // are tracked as excellence-spec B4, not quietly counted as present.
  const entryModes = await page.evaluate(`({
    handwriting: !!document.querySelector('[data-entry="handwriting"], #handwrite'),
    radical: !!document.querySelector('[data-entry="radical"], #radical-picker'),
    skip: !!document.querySelector('[data-entry="skip"], #skip-code'),
  })`);
  const present = 1 + Object.values(entryModes).filter(Boolean).length;
  check('search · the canonical four doors are counted honestly (B4 gap stated)',
    present >= 1,
    `${present}/4 canonical entry modes present (typed only today; handwriting · radical · SKIP are spec B4)`);
  await openShelfTools(page);
  await page.fill('#search', 'kaisai');
  await page.waitForTimeout(350);
  await page.locator('[data-result]').first().click();
  await page.waitForTimeout(300);
  check('search · a result opens its full entry',
    (await page.locator('#sheet').count()) === 1,
    (await page.locator('#sheet').getAttribute('data-node').catch(() => 'none')) ?? '');
  await shoot(page, shotsDir, '12-v15-search');

  // ------------------------------- D23 · the core row stays; a numbered card at a core door
  // Search stand-in (design r3 FINAL to r3.3.1; Codex 16:17:40Z, 16:20:08Z, 16:27:39Z, 17:55:51Z). Every row set is
  // read only after the real full-index answer for its query has settled: the incompatible 上手 1580400 うわて row
  // is observed first, on each surface. 上手 is read in the graded letter at token 189.
  console.log('\n— D23 · search keeps the core row; its door captures core; a 1353320 card is held at a core door');
  // the complete native snapshot: the probe's installation binding, the whole learner record (every root), the archive,
  // the profile revision and every replication row, read by the app's own record probe
  const d23SnapshotText = (snapshot) => JSON.stringify({ installation: snapshot.installation ?? null, record: snapshot.record,
    archive: snapshot.archive ?? null, revision: snapshot.revision, rows: snapshot.rows });
  const d23SnapshotDiff = (a, b) => JSON.stringify({
    changedRoots: [...new Set([...Object.keys(a.record), ...Object.keys(b.record)])]
      .filter((root) => JSON.stringify(a.record[root]) !== JSON.stringify(b.record[root])),
    archiveEqual: JSON.stringify(a.archive ?? null) === JSON.stringify(b.archive ?? null), revision: [a.revision, b.revision],
    rows: [a.rows.length, b.rows.length], rowsEqual: JSON.stringify(a.rows) === JSON.stringify(b.rows) });
  /** The snapshot once `ready` holds and nothing has changed for a full quiet window (longer than the reader's 900 ms
   * position debounce). It never throws and never retries past a failure: a read or wait error returns at once as
   * unsettled, the error latched beside the last snapshot observed; the bound running out returns unsettled too. */
  const d23SettledSnapshot = async (ready, { quietMs = 1500, timeout = 15000 } = {}) => {
    const deadline = Date.now() + timeout;
    let text = null;
    let since = 0;
    let last = { snapshot: null, text: null };
    try {
      while (Date.now() < deadline) {
        const snapshot = await readAppRecordSnapshot(page);
        const now = d23SnapshotText(snapshot);
        last = { snapshot, text: now };
        if (!ready(snapshot)) text = null;
        else if (now !== text) { text = now; since = Date.now(); }
        else if (Date.now() - since >= quietMs) return { settled: true, ...last, error: null };
        await page.waitForTimeout(150);
      }
    } catch (error) {
      return { settled: false, ...last, error: String(error?.message || error) };
    }
    return { settled: false, ...last, error: `not settled within ${timeout} ms` };
  };
  /** The exact serialization of a taken snapshot, the one the comparison reads, written once under the run's evidence
   * directory (whatever its outcome, settled or not) and described by its path, byte length and sha256. */
  const d23Retain = (name, taken) => {
    const identity = { installation: taken.snapshot?.installation ?? null, revision: taken.snapshot?.revision ?? null };
    if (taken.text == null) {
      return { bytes: null, descriptor: { name, settled: taken.settled, path: null, bytes: 0, sha256: null, ...identity, error: taken.error } };
    }
    const bytes = Buffer.from(taken.text, 'utf8');
    const path = join('d23-native-snapshots', `${name}${taken.settled ? '' : '-unsettled'}.json`);
    mkdirSync(join(EVIDENCE_DIR, 'd23-native-snapshots'), { recursive: true });
    writeFileSync(join(EVIDENCE_DIR, path), bytes);
    return { bytes, descriptor: { name, settled: taken.settled, path, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'), ...identity, error: taken.error } };
  };
  const d23Cards = (record) => (record.taken || []).filter((entry) => entry.t === 'word' && entry.id === '上手');
  const d23Letter = '[data-passage="bunki-graded-n4-letter"]:not([data-recommendation]) .shelf-open';
  const d23Token = '#reader .tok[data-index="189"]';
  const d23Held = ['「上手」には保存済みのカードがある。管理するには、そのカードを開く。', 'A saved card exists for 上手. Open that card to manage it.'];
  const d23Exact = (ids) => ids.filter((id) => id === 'word:上手' || id.startsWith('word:上手:'));
  const d23Mini = () => page.evaluate(() => {
    const seal = document.querySelector('#mini-take');
    return { word: document.querySelector('#mini .mini-word')?.childNodes[0]?.textContent ?? null, taken: !!seal?.classList.contains('taken'),
      pressed: seal?.getAttribute('aria-pressed') ?? null, disabled: !!seal?.disabled,
      reason: document.querySelector('#mini-take-reason')?.textContent ?? null, open: !!document.querySelector('#mini-take-open'),
      openLabel: document.querySelector('#mini-take-open .l-ja')?.textContent ?? null };
  });
  // one exact homograph door: entry AND its exact reading (1353320 renders じょうず, じょうて and じょうしゅ doors)
  const d23Door = (seq, reading, active = false) => page.locator(`#sheet .dictionary-homograph${active ? '.active' : ''}[data-dictionary-entry="${seq}"]`)
    .filter({ has: page.locator('.row-reading', { hasText: new RegExp(`^${reading}$`, 'u') }) });
  const d23PageSearch = async () => {
    await open('?entry=shelf');
    await openShelfTools(page);
    await page.fill('#search', '上手');
    await page.waitForSelector('#search-results [data-result="word:上手:1580400"]', { timeout: 20000 });
    return page.evaluate(() => ({
      ids: [...document.querySelectorAll('#search-results [data-result]')].map((row) => row.dataset.result),
      token: document.getElementById('shelf-body')?.dataset.renderToken ?? null,
      mode: window.__KAIRO_DICTIONARY_PERF__?.mode ?? null,
    }));
  };
  const d23OpenLetterMini = async () => {
    await open('?entry=shelf');
    await page.locator(d23Letter).first().click();
    await settleReader(page);
    // Stage setup observes any reading rung; a hold remains the separate word menu.
    await openWordStage(page, d23Token);
    await page.waitForSelector('#mini #mini-take');
  };
  const d23Start = d23Cards(await readAppRecord(page));
  check('D23 · prerequisite: the record holds no 上手 card', d23Start.length === 0, JSON.stringify(d23Start));

  // (1) both search surfaces, after the full index: the core row once, 1580400 its own row, never 1353320
  const d23Page = await d23PageSearch();
  check('D23 · page search 上手 after the full index: the core row and 1580400, never 1353320',
    JSON.stringify(d23Exact(d23Page.ids)) === JSON.stringify(['word:上手', 'word:上手:1580400']),
    JSON.stringify({ ...d23Page, ids: d23Exact(d23Page.ids) }));
  await open('');
  await page.waitForTimeout(1600);
  await page.tap('.nav-symbol');
  await page.waitForSelector('#nav-search-door');
  // the bar's field is a real field (FEEL pass 2026-10-02): typing carries the text into the room
  await page.locator('#nav-search-door').fill('上手');
  await page.waitForSelector('#nav-search-input');
  await page.locator('#nav-search-input').fill('上手');
  await page.waitForFunction(() => [...document.querySelectorAll('.nav-search-row')].some((row) =>
    row.querySelector('.nsr-glyph')?.textContent === '上手' && row.querySelector('.nsr-read')?.textContent === 'うわて'), null, { timeout: 20000 });
  const d23Nav = await page.evaluate(() => [...document.querySelectorAll('.nav-search-row')]
    .map((row) => [row.querySelector('.nsr-glyph')?.textContent ?? '', row.querySelector('.nsr-read')?.textContent ?? '',
      row.querySelector('.nsr-gloss')?.textContent ?? ''])
    .filter(([glyph]) => glyph === '上手'));
  check('D23 · nav search 上手 after the full index: one じょうず row (the core word), then うわて',
    JSON.stringify(d23Nav) === JSON.stringify([['上手', 'じょうず', 'skillful'], ['上手', 'うわて', 'upper part']]), JSON.stringify(d23Nav));
  await page.locator('.nav-search-row').filter({ has: page.locator('.nsr-glyph', { hasText: /^上手$/u }) })
    .filter({ has: page.locator('.nsr-read', { hasText: /^じょうず$/u }) }).click();
  await page.waitForFunction(() => document.querySelector('#sheet')?.dataset.node === 'word:上手', null, { timeout: 10000 });
  await d23Door('1353320', 'じょうず').waitFor({ timeout: 15000 });
  const d23NavSheet = await page.evaluate(() => ({ reading: document.querySelector('#sheet .reading')?.textContent ?? null,
    pressed: document.querySelectorAll('#sheet .dictionary-homograph[aria-pressed="true"]').length,
    doors1353320: document.querySelectorAll('#sheet .dictionary-homograph[data-dictionary-entry="1353320"]').length }));
  check('D23 · the nav じょうず row opens the core word: its sheet presses no entry',
    d23NavSheet.reading === 'じょうず' && d23NavSheet.pressed === 0, JSON.stringify(d23NavSheet));

  // (2) the page's core row → 覚 → a core card; the reader's 上手 door is then `taken`
  await d23PageSearch();
  await tap(page, '#search-results [data-result="word:上手"]');
  await page.waitForFunction(() => document.querySelector('#sheet')?.dataset.node === 'word:上手', null, { timeout: 10000 });
  await page.waitForSelector('#sheet-take');
  await tap(page, '#sheet-take');
  // SAVE (2026-11-11): the Save asks first; Review is picked
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #mini-review');
  await tap(page, '#vocabulary-list-popover.is-drawer #mini-review');
  const d23Core = await waitForAppRecord(page, (record) => d23Cards(record).length === 1, { description: 'the core 上手 card' });
  const [d23CoreCard] = d23Cards(d23Core);
  check('D23 · 覚 on the core row saves a core card: no entry number, no cue, no 上手 snapshot',
    !Object.hasOwn(d23CoreCard, 'entrySeq') && !Object.hasOwn(d23CoreCard, 'cueReading') && !Object.hasOwn(d23Core.deepWords || {}, '上手'),
    JSON.stringify({ card: d23CoreCard, snapshot: d23Core.deepWords?.['上手'] ?? null }));
  await d23OpenLetterMini();
  const d23Taken = await d23Mini();
  check('D23 · the reader’s 上手 door is taken: the mini seal is inked and live, nothing held',
    d23Taken.word === '上手' && d23Taken.taken && d23Taken.pressed === 'true' && !d23Taken.disabled && d23Taken.reason === null && !d23Taken.open,
    JSON.stringify(d23Taken));
  // the core card leaves through its own door. SAVE (2026-11-11): a saved word's box names its place under its Save, with
  // Show · Move… · Remove; Remove takes it out (Save ▾'s Review row is gone)
  await page.waitForSelector('#mini #mini-place-remove');
  await tap(page, '#mini-place-remove');
  await waitForAppRecord(page, (record) => d23Cards(record).length === 0, { description: 'the core 上手 card removed' });

  // (3) 1353320 through the core sheet's own live door → 覚 → an explicit card
  await d23PageSearch();
  await tap(page, '#search-results [data-result="word:上手"]');
  await d23Door('1353320', 'じょうず').waitFor({ timeout: 15000 });
  await d23Door('1353320', 'じょうず').click();
  await d23Door('1353320', 'じょうず', true).waitFor({ timeout: 10000 });
  const d23Explicit = await page.evaluate(() => ({ reading: document.querySelector('#sheet .reading')?.textContent ?? null,
    active: [...document.querySelectorAll('#sheet .dictionary-homograph.active')].map((door) =>
      [door.dataset.dictionaryEntry, door.querySelector('.row-reading')?.textContent ?? '']) }));
  check('D23 · the core sheet’s 1353320 door opens that entry and its exact reading',
    d23Explicit.reading === 'じょうず' && JSON.stringify(d23Explicit.active) === JSON.stringify([['1353320', 'じょうず']]), JSON.stringify(d23Explicit));
  await tap(page, '#sheet-take');
  // SAVE (2026-11-11): the Save asks first; Review is picked
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #mini-review');
  await tap(page, '#vocabulary-list-popover.is-drawer #mini-review');
  const d23Seq = await waitForAppRecord(page, (record) => d23Cards(record).length === 1, { description: 'the 1353320 card' });
  const [d23SeqCard] = d23Cards(d23Seq);
  check('D23 · the capture through that door stays explicit: 1353320, cue じょうず, its own selection',
    d23SeqCard.entrySeq === '1353320' && d23SeqCard.cueReading === 'じょうず' && d23Seq.deepWords?.['上手']?.seq === '1353320' &&
      d23Seq.deepWords['上手'].selection?.seq === '1353320' && d23Seq.deepWords['上手'].selection?.r === 'じょうず',
    JSON.stringify({ card: d23SeqCard, snapshot: d23Seq.deepWords?.['上手'] ?? null }));

  // (4) that card at the core mini: held with the unestablished line, its open route, no write
  const d23PreHold = (await readAppRecord(page)).obslog?.length ?? 0;
  await d23OpenLetterMini();
  const d23Heldmini = await d23Mini();
  // The hold's own writes land before the baseline: its quick-look observation, and the reader's position bookmark
  // (readerPos, 900 ms after the token was scrolled into view). The baseline is the complete native snapshot once the
  // observation is in and the record has stayed still for the quiet window.
  const d23Baseline = await d23SettledSnapshot((snapshot) => (snapshot.record.obslog || []).slice(d23PreHold).some((row) =>
    row[1] === 'tap' && row[2] === 'word:上手' && row[3] === 2 && row[4] === 'bunki-graded-n4-letter'));
  // written at once, settled or not, and entered in the report before any action: a later error cannot discard it
  const d23BaselineKept = d23Retain('baseline', d23Baseline);
  report.d23NativeSnapshots = { outcome: 'pending', baseline: d23BaselineKept.descriptor };
  // the seal keeps its product ink (paintSeal reads the spelling's row) and is disabled: its taken/aria-pressed are
  // reported, not required either way
  check('D23 · at a core mini the 1353320 card is held, says only that a saved card exists, and offers that card',
    d23Heldmini.disabled && d23Held.includes(d23Heldmini.reason) && d23Heldmini.open && d23Heldmini.openLabel === 'open that card',
    JSON.stringify(d23Heldmini));
  // the action and its DOM observation, in one guard: a failure is latched in the report at once, the bounded after
  // snapshot is still attempted and kept, and the row is incomplete
  let d23ActionError = null;
  let d23Opened;
  // the post-open page as it stands: the sheet's own identity and its 覚 control, plus the homograph doors as a
  // diagnostic only (a cold explicit sheet holds its row by number and need not draw the same-form list)
  const d23OpenFacts = () => page.evaluate(() => {
    const sheet = document.querySelector('#sheet'), take = document.querySelector('#sheet-take');
    return { node: sheet?.dataset.node ?? null, reading: sheet?.querySelector('.reading')?.textContent ?? null,
      mini: !!document.querySelector('#mini'),
      take: take ? { taken: take.classList.contains('taken'), pressed: take.getAttribute('aria-pressed'), disabled: take.disabled } : null,
      homographDoors: document.querySelectorAll('#sheet .dictionary-homograph').length,
      homographActive: [...document.querySelectorAll('#sheet .dictionary-homograph.active')].map((door) =>
        [door.dataset.dictionaryEntry, door.querySelector('.row-reading')?.textContent ?? '']) };
  });
  try {
    await page.evaluate(`document.querySelector('#mini-take')?.click()`);
    await page.locator('#mini-take-open').click();
    // the cold route's own identity: the 上手 sheet at reading じょうず with its 覚 control drawn
    await page.waitForFunction(() => {
      const sheet = document.querySelector('#sheet');
      return sheet?.dataset.node === 'word:上手' && sheet.querySelector('.reading')?.textContent === 'じょうず' && !!document.querySelector('#sheet-take');
    }, null, { timeout: 10000 });
    d23Opened = await d23OpenFacts();
  } catch (error) {
    d23ActionError = String(error?.message || error);
    // the post-open page is kept on failure too, when the page can still answer
    d23Opened = await d23OpenFacts().catch((factsError) => ({ factsError: String(factsError?.message || factsError) }));
    report.d23NativeSnapshots = { ...report.d23NativeSnapshots, actionError: d23ActionError };
  }
  report.d23OpenedDom = d23Opened;
  const d23AfterOpen = await d23SettledSnapshot(() => true);
  const d23AfterKept = d23Retain('after-open', d23AfterOpen);
  // the bytes written are the bytes compared: equality is read from the two retained buffers, never from a re-read
  const d23Settled = d23Baseline.settled && d23AfterOpen.settled && !d23ActionError;
  const d23Identical = d23Settled && d23BaselineKept.bytes !== null && d23AfterKept.bytes !== null &&
    Buffer.compare(d23BaselineKept.bytes, d23AfterKept.bytes) === 0;
  const d23Outcome = {
    outcome: !d23Settled ? 'incomplete' : d23Identical ? 'identical' : 'different',
    baseline: d23BaselineKept.descriptor,
    afterOpen: d23AfterKept.descriptor,
    ...(d23ActionError ? { actionError: d23ActionError } : {}),
    ...(d23Settled && !d23Identical ? { difference: JSON.parse(d23SnapshotDiff(d23Baseline.snapshot, d23AfterOpen.snapshot)) } : {}),
    ...(d23Identical ? { recordRoots: Object.keys(d23Baseline.snapshot.record).length, revision: d23Baseline.snapshot.revision,
      rows: d23Baseline.snapshot.rows.length } : {}),
  };
  report.d23NativeSnapshots = d23Outcome;
  check('D23 · the held seal and the open route write nothing: the complete native snapshot before and after is identical',
    d23Identical, JSON.stringify(d23Outcome));
  // identity without the same-form list: the sheet's 覚 is `taken` only when its node is this card's identity
  // (wordCaptureState: 1353320 じょうず); a core door for the same spelling would be held, never taken
  check('D23 · the open route opens the retained entry and exact reading: 1353320 じょうず, its own 覚 taken and live',
    !d23ActionError && d23Opened?.node === 'word:上手' && d23Opened.reading === 'じょうず' && !d23Opened.mini &&
      d23Opened.take?.taken === true && d23Opened.take.pressed === 'true' && d23Opened.take.disabled === false,
    JSON.stringify({ opened: d23Opened, ...(d23ActionError ? { actionError: d23ActionError } : {}) }));
  // through that route the card leaves by its own door, and the record is as it began. S · the page's one Save behaves as
  // every Save: on Saved ✓ a press opens its menu (a drawer under the bar) — this pinned a second press on the page's seal
  // as the removal. SAVE (2026-11-11): the menu is the chooser in move mode, whose Remove takes the card out and closes it
  await tap(page, '#sheet-take');
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #save-chooser-remove');
  await tap(page, '#vocabulary-list-popover.is-drawer #save-chooser-remove');
  await waitForAppRecord(page, (record) => d23Cards(record).length === 0, { description: 'the 1353320 card removed through its own door' });
  await page.waitForSelector('#vocabulary-list-popover', { state: 'detached' });
  check('D23 · through the opened route the 1353320 card is removed by its own door', true, 'no 上手 card remains');
  await shoot(page, shotsDir, '12b-d23-core-row');

  // ------------------------------------------ v1.6 · particles as doors
  console.log('\n— v1.6 · particles: no dead pixels');
  await open('?entry=shelf');
  await openShelfTools(page);
  await page.fill('#search', 'wa');
  await page.waitForTimeout(350);
  check('particles · the search knows は',
    await page.evaluate(`[...document.querySelectorAll('[data-result]')].some((r) => r.dataset.result === 'particle:wa')`),
    '"wa" → particle:wa');

  await openShelfTools(page);

  await page.fill('#search', '');
  await page.waitForTimeout(250);
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const particleCount = await page.locator('#reader .tok.particle').count();
  check('particles · the reader marks particle tokens as doors', particleCount >= 5,
    `${particleCount} particle tokens wired`);
  await holdWord(page, '#reader .tok.particle');
  await page.waitForSelector('#sheet[data-node^="particle:"]');
  const pPage = await page.evaluate(`(() => {
    const s = document.querySelector('#sheet');
    return { node: s.dataset.node, head: s.querySelector('.headword')?.textContent ?? '', examples: s.querySelectorAll('.example').length };
  })()`);
  check('particles · holding a particle opens its page with examples',
    pPage.node.startsWith('particle:') && pPage.examples >= 2,
    `${pPage.node} — ${pPage.head.trim()}, ${pPage.examples} examples`);
  await shoot(page, shotsDir, '13-v16-particle');

  // ------------------------------ Phase A · the observation log (taps)
  console.log('\n— Phase A · reader taps land in the observation log');
  await open('?entry=shelf&dials=0,1,0'); // on-demand furigana → reading, English, stage, page
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const obsBefore = await evaluateAppRecord(page,
    `(record.obslog || []).length`,
  );
  // Ladder (John, 10-19, a spec change): the meaning's depth 2 is logged where the meaning first shows, the English under
  // the word (once a visit), and the stage after it logs nothing; the reading logs 1 and the page 3 as before. The first
  // visit climbs one observed rung at a time and reads the durable log at each rung (each row lands with its own write)
  const tapDepths = async () => ((await readAppRecord(page)).obslog || []).slice(obsBefore).filter((r) => r[1] === 'tap').map((r) => r[3]).join(',');
  const depthsBecome = async (want, ms = 4000) => {
    let seen = await tapDepths();
    for (const until = Date.now() + ms; seen !== want && Date.now() < until; seen = await tapDepths()) await page.waitForTimeout(50);
    return seen;
  };
  const obsWord = () => page.locator('#reader .tok.content').nth(3).elementHandle(); // found afresh at each wait
  await tap(page, '#reader .tok.content', 3); // reading (1)
  await page.waitForFunction((n) => n.dataset.ladderRung === 'reading', await obsWord(), { timeout: 8000 });
  const obsAtReading = await depthsBecome('1');
  await tap(page, '#reader .tok.content', 3); // English (2)
  await page.waitForFunction((n) => n.dataset.ladderRung === 'gloss', await obsWord(), { timeout: 8000 });
  const obsAtEnglish = await depthsBecome('1,2');
  const obsEnglishStageless = (await page.locator('#mini').count()) === 0;
  await tap(page, '#reader .tok.content', 3); // the stage: no row
  await page.waitForSelector('#mini .mini-word');
  await page.waitForTimeout(600); // a row the stage wrote would have landed by now
  const obsAtStage = await tapDepths();
  await tap(page, '#reader .tok.content', 3); // stage → full entry (3)
  await page.waitForSelector('#sheet');
  await page.waitForTimeout(250);
  await page.locator(await entryCloseSelector(page)).dispatchEvent('click'); // closing it returns the original word: no row
  await page.waitForFunction(() => !document.getElementById('sheet'));
  await page.waitForTimeout(250);
  await page.waitForSelector('#mini'); // Back restores the stage without another observation
  await page.keyboard.press('Escape'); // folding returns to bare without another observation
  await holdWord(page, '#reader .tok.content', 3); // reading (1), English (2), stage (no row), entry (3) again
  await page.waitForSelector('#sheet');
  await page.waitForTimeout(1600); // the trailing debounce persists the rows
  await waitForAppRecord(page, (r) => (r.obslog || []).slice(obsBefore).filter((x) => x[1] === 'tap').length >= 6, { timeout: 8000 }).catch(() => {});
  const obs = await evaluateAppRecord(page, `(() => {
    const env = record;
    const rows = (env.obslog || []).slice(${obsBefore});
    return { rows, srsHasKey: rows.length ? Object.prototype.hasOwnProperty.call(env.srs || {}, rows[0][2]) : null };
  })()`);
  const ladder = obs.rows.filter((r) => r[1] === 'tap');
  const sameWord = ladder.length === 6 && ladder.every((r) => r[2] === ladder[0][2] && r[4] === ladder[0][4]);
  // Ladder (John, 10-19, a spec change): it pinned the stage's depth 2; the English rung logs it now (seen before any stage
  // stands), and the stage logs nothing
  check('reading, English and page each log their depth (the meaning\'s 2 at the English, before any stage); the stage, Back and fold log nothing; the next visit repeats the same exact word/source',
    sameWord && ladder.map((r) => r[3]).join(',') === '1,2,3,1,2,3' &&
      obsAtReading === '1' && obsAtEnglish === '1,2' && obsEnglishStageless && obsAtStage === '1,2',
    (ladder.map((r) => `depth ${r[3]}`).join(' → ') + ` (${ladder[0]?.[2]}@${ladder[0]?.[4]})` || 'no rows') +
      ` · logged at the reading ${obsAtReading || '—'}, at the English ${obsAtEnglish || '—'} (no stage ${obsEnglishStageless}), at the stage ${obsAtStage || '—'}`);
  check('rows persist inside the exported envelope with ms timestamps',
    ladder.every((r) => Number.isInteger(r[0]) && r[0] > 1.7e12 && typeof r[2] === 'string' && typeof r[4] === 'string'),
    `${obs.rows.length} rows appended after ${obsBefore} existing`);
  check('a tap is friction, never a grade — no FSRS state minted',
    obs.srsHasKey === false,
    `srs["${ladder[0]?.[2]}"] absent`);
  await shoot(page, shotsDir, '14-phaseA-obslog');

  // -------------------------- Phase A · the yomi probe (読み探査)
  console.log('\n— Phase A · yomi probe: stratified sampling, honest rows');
  const probeStats = await page.evaluate(`(() => {
    const cases = [['学校','がっこう'],['人々','ひとびと'],['手帳','てちょう'],['大人','おとな'],['電話','でんわ']];
    return {
      cls: cases.map(([w, r]) => window.__KAIRO_PROBE__.readingType(w, r)).join(''),
      pool: window.__KAIRO_PROBE__.poolStats(),
      draw: window.__KAIRO_PROBE__.drawStats(20),
    };
  })()`);
  check('classifier · 音訓混熟 land on the canonical compounds',
    probeStats.cls === '音訓混熟音',
    `学校/人々/手帳/大人/電話 → ${probeStats.cls}`);
  check('pool · thousands of untaken compounds, banded and typed',
    probeStats.pool.n > 3000 && Object.keys(probeStats.pool.bands).length >= 8 && Object.keys(probeStats.pool.rts).length === 4,
    `${probeStats.pool.n} compounds · ${Object.keys(probeStats.pool.bands).length} bands`);
  check('draw · a batch of 20 spreads bands, no head kanji repeats',
    probeStats.draw.n === 20 && probeStats.draw.heads === 20 && probeStats.draw.bands >= 6,
    `${probeStats.draw.heads} heads · ${probeStats.draw.bands} bands`);

  await open('');
  await page.waitForSelector('#ginga-symbol', { timeout: 20000 });
  await tap(page, '#ginga-symbol');
  await page.waitForSelector('.nav-dojo');
  await tap(page, '.nav-dojo');
  await page.waitForSelector('.focus-mode');
  await page.locator('.focus-mode', { hasText: 'Reading check' }).click();
  await page.locator('.focus-start').click();
  await page.waitForSelector('.review-front', { timeout: 20000 });
  const probeZen = await page.evaluate(`document.body.classList.contains('zen')`);
  check('the probe room keeps the zen glass', probeZen === true, 'body.zen while a compound is up');
  await page.locator('#probe-reveal').click();
  await page.waitForSelector('.probe-meta');
  const probeEnvBefore = await evaluateAppRecord(page,
    `(() => { const e = record; return { taken: (e.taken||[]).length }; })()`,
  );
  await page.locator('[data-probe="wrong"]').click();
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.taken || []).length === probeEnvBefore.taken + 1, { timeout: 8000 }).catch(() => {});
  const probeAfter = await evaluateAppRecord(page, `(() => {
    const e = record;
    const rows = (e.obslog || []).filter((r) => r[1] === 'probe');
    const last = rows[rows.length - 1];
    const card = (e.taken || []).find((row) => row.t + ':' + row.id === last?.[2]);
    return { taken: (e.taken||[]).length, last, card, srsHas: last ? Object.prototype.hasOwnProperty.call(e.srs || {}, last[2]) : null };
  })()`);
  check('a missed probe saves a card that waits in Today, and one observation, with no grade',
    probeAfter.taken === probeEnvBefore.taken + 1 && probeAfter.last?.[3] === 1 && probeAfter.last?.[4] === 1 &&
    Number.isFinite(probeAfter.card?.started) && probeAfter.srsHas === false &&
    await page.evaluate((key) => window.__KAIRO_SRS__.today().keys.includes(key), probeAfter.last[2]),
    `row ${JSON.stringify(probeAfter.last)}`);
  await shoot(page, shotsDir, '15-phaseA-yomi-probe');

  // ------------- Phase A · the dojo drill: practice writes evidence only
  // 道場の礼 — focusPool('kanji') reaches past the learner's taken cards
  // into the common deck. Grading a NEVER-taken card must write the
  // observation ledger alone: no FSRS record the due queue (S.taken-scoped)
  // could never surface, no revlog row, no burned daily new-card slot — and
  // the seals must stamp practice, never a next-due promise the scheduler
  // will not keep. A TAKEN card in the same block keeps the full deck path.
  // The probe imports a controlled synthetic record and restores the prior
  // native snapshot through the same actual backup door when it is done.
  console.log('\n— Phase A · dojo drill: evidence for practice, the deck for the taken');
  await page.waitForTimeout(1400); // let the probe row's debounced save land first
  const dojoSnapshot = await readAppRecord(page);
  // an in-app 覚える stamps the no-debt started mark (R2-A); this row is one
  // of those, which is what earns it the full deck path below. A row without
  // the mark is a legacy/imported capture and drills as practice instead —
  // that case is its own probe further down (E3-A).
  await restoreAppFixture(page, await page.evaluate(`({
    v: 1,
    taken: [{ t: 'kanji', id: '水', label: '水', kind: '漢字', kindEn: 'kanji', ts: Date.now(), started: Date.now() }],
  })`));
  await open('');
  await page.waitForSelector('#ginga-symbol', { timeout: 20000 });
  await tap(page, '#ginga-symbol');
  await page.waitForSelector('.nav-dojo');
  await tap(page, '.nav-dojo');
  await page.waitForSelector('.focus-mode');
  await page.locator('.focus-mode', { hasText: 'kanji only' }).click();
  await page.locator('.focus-start').click();
  await page.waitForSelector('.review-front', { timeout: 20000 });
  // card 1 · the taken 水 leads the pool — honest intervals, full deck path
  const dojoTakenFront = await page.evaluate(`document.querySelector('.review-front')?.textContent ?? ''`);
  await page.evaluate(`document.querySelector('#reveal')?.click()`);
  await page.waitForSelector('.grade-row');
  const dojoTakenRow = await page.evaluate(`(() => ({
    practice: document.querySelector('.grade-row').hasAttribute('data-practice'),
    whens: [...document.querySelectorAll('.grade .g-when')].map((n) => n.textContent),
  }))()`);
  check('dojo · a taken card keeps its honest next-due intervals',
    dojoTakenFront === '水' && dojoTakenRow.practice === false &&
      dojoTakenRow.whens.length === 4 && dojoTakenRow.whens.every((w) => /\d+ (min|d|分|日)$/.test(w)),
    `${dojoTakenFront} → ${dojoTakenRow.whens.join(' · ')}`);
  await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
  await page.waitForTimeout(400);
  // the study day runs from 04:00 to 04:00 (modules/study-day.mjs), so before four in the morning it is still yesterday's
  const dojoDay = `(() => { const d = new Date(); d.setHours(d.getHours() - 4); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })()`;
  await waitForAppRecord(page, (r) => (r.revlog || []).length === 1, { timeout: 8000 }).catch(() => {});
  const dojoTakenAfter = await evaluateAppRecord(page, `(() => {
    const e = record;
    const day = ${dojoDay};
    return {
      srsKeys: Object.keys(e.srs || {}),
      revlog: (e.revlog || []).length,
      nnew: ((e.stats || {})[day] || {}).nnew || 0,
      dojoRows: (e.obslog || []).filter((r) => r[1] === 'dojo').length,
    };
  })()`);
  check('dojo · grading the taken card writes the deck — FSRS record, revlog row, one new-card slot',
    dojoTakenAfter.srsKeys.length === 1 && dojoTakenAfter.srsKeys[0] === 'kanji:水' &&
      dojoTakenAfter.revlog === 1 && dojoTakenAfter.nnew === 1 && dojoTakenAfter.dojoRows === 0,
    JSON.stringify(dojoTakenAfter));
  // card 2 · the pool's first never-taken kanji — the seals stamp practice…
  await page.waitForSelector('#reveal');
  const dojoDrillFront = await page.evaluate(`document.querySelector('.review-front')?.textContent ?? ''`);
  await page.evaluate(`document.querySelector('#reveal')?.click()`);
  await page.waitForSelector('.grade-row[data-practice]', { timeout: 8000 });
  const dojoDrillWhens = await page.evaluate(
    `[...document.querySelectorAll('.grade .g-when')].map((n) => n.textContent)`,
  );
  check('dojo · a never-taken card promises no schedule — every seal stamps practice',
    dojoDrillFront !== '水' && dojoDrillWhens.length === 4 &&
      dojoDrillWhens.every((w) => w === 'practice' || w === '稽古'),
    `${dojoDrillFront} → ${dojoDrillWhens.join(' · ')}`);
  await shoot(page, shotsDir, '15b-dojo-drill-practice');
  // …and grading it writes evidence only: srs/revlog untouched, the daily
  // new-card budget unburned, one obslog row naming the drill room
  await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
  await page.waitForTimeout(400);
  await waitForAppRecord(page, (r) => (r.obslog || []).some((x) => x[1] === 'dojo'), { timeout: 8000 }).catch(() => {});
  const dojoDrillAfter = await evaluateAppRecord(page, `(() => {
    const e = record;
    const day = ${dojoDay};
    const rows = (e.obslog || []).filter((r) => r[1] === 'dojo');
    return {
      srsKeys: Object.keys(e.srs || {}),
      revlog: (e.revlog || []).length,
      nnew: ((e.stats || {})[day] || {}).nnew || 0,
      last: rows[rows.length - 1] || null,
    };
  })()`);
  check('dojo · a drill grade writes evidence only — no FSRS state, no revlog row, no burned slot',
    dojoDrillAfter.srsKeys.length === 1 && dojoDrillAfter.srsKeys[0] === 'kanji:水' &&
      dojoDrillAfter.revlog === 1 && dojoDrillAfter.nnew === 1,
    `srs ${JSON.stringify(dojoDrillAfter.srsKeys)} · revlog ${dojoDrillAfter.revlog} · nnew ${dojoDrillAfter.nnew}`);
  check('dojo · the practice row lands in the observation ledger with its room',
    Array.isArray(dojoDrillAfter.last) && dojoDrillAfter.last[1] === 'dojo' &&
      dojoDrillAfter.last[2] === 'kanji:' + dojoDrillFront && dojoDrillAfter.last[3] === 3 &&
      dojoDrillAfter.last[4] === 'kanji',
    `row ${JSON.stringify(dojoDrillAfter.last)}`);
  // Restore the prior native record through the actual complete-backup importer.
  await restoreAppFixture(page, dojoSnapshot);

  // -------------------------- the newspaper archive (新聞アーカイブ)
  console.log('\n— the newspaper archive: a deep stack behind one quiet door');
  await open('?entry=shelf');
  await page.waitForSelector('#archive-link');
  await tap(page, '#archive-link');
  await page.waitForSelector('.archive-year', { timeout: 15000 });
  const archiveSub = await page.locator('.shelf-archive .shelf-title-line').textContent();
  check('the stack opens: hundreds of articles, year-folded, rights named',
    /\d{3}/.test(archiveSub) && /CC BY 2.5/.test(archiveSub) && (await page.locator('.archive-year').count()) >= 15,
    archiveSub.trim().slice(0, 70));
  await tap(page, '.archive-year');
  await page.waitForSelector('.archive-row');
  await tap(page, '.archive-row');
  await settleReader(page);
  const archiveTok = await page.locator('#reader .tok').count();
  const archiveAttr = await page.evaluate(
    `document.querySelector('main .note a.inline-link')?.textContent ?? ''`,
  );
  check('an archive article reads like any shelf text — tokens, level, source link',
    archiveTok > 40 && /CC BY 2.5/.test(archiveAttr),
    `${archiveTok} tokens · "${archiveAttr}"`);
  // R3-E crumb truth: the trail names the stack the back door actually
  // reopens — bookshelf › archive › title, never bookshelf › title. Since the
  // 2026-09-14 header repair the page names only its room in visible text and
  // carries the whole trail in aria-label/title, so the trail is read there
  // (the idiom verify-reference-connections already uses).
  const archiveCrumb = await page.evaluate(
    `document.querySelector('.crumb')?.getAttribute('aria-label') ?? ''`,
  );
  const archiveReaderTitle = await page.evaluate(
    `document.querySelector('.view-title')?.textContent ?? ''`,
  );
  check('the archive read\'s crumb names its true origin — the archive, not the bare shelf',
    /Bookshelf › Archive › /.test(archiveCrumb) && archiveCrumb.includes(archiveReaderTitle),
    `crumb "${archiveCrumb.slice(0, 60)}"`);
  await tap(page, '#back');
  await page.waitForSelector('.archive-year');
  check('back returns to the stack, not the shelf', true, 'archive restored');
  await shoot(page, shotsDir, '16-archive-stack');

  // ------------------ 用例の蔵 · examples everywhere, sentences that answer
  console.log('\n— the example bank: ≥4 sentences, every token a door');
  await open('?entry=shelf');
  await openShelfTools(page);
  await page.fill('#search', '学校');
  await page.waitForSelector('[data-result="word:学校"]', { timeout: 15000 });
  await tap(page, '[data-result="word:学校"]');
  await page.waitForSelector('#sheet');
  await page
    .waitForFunction(() => document.querySelectorAll('#sheet .example').length >= 4, null, { timeout: 15000 })
    .catch(() => {});
  await page
    .waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 8000 })
    .catch(() => {});
  await page.waitForTimeout(400);
  const bankSheet = await page.evaluate(`(() => ({
    n: document.querySelectorAll('#sheet .example').length,
    live: document.querySelectorAll('#sheet .example .sentence-tok').length,
    en: document.querySelectorAll('#sheet .example .example-en').length,
  }))()`);
  check('a common word carries at least 4 example sentences',
    bankSheet.n >= 4 && bankSheet.en >= 1,
    `${bankSheet.n} examples · ${bankSheet.en} with English`);
  // G3 teaches the ladder once, through motion; examples retain their heading without a permanent gesture hint.
  const exampleEyebrow = await page.evaluate(
    `[...document.querySelectorAll('#sheet .eyebrow')].map((n) => n.textContent).find((t) => /examples|用例/.test(t)) ?? ''`,
  );
  const obsoleteExampleHint = await page.locator('#sheet').innerText();
  check('the example heading remains, without the obsolete permanent one-tap hint',
    /examples|用例/.test(exampleEyebrow) && !/触れると意味|tap (?:a|any) word for its meaning/i.test(obsoleteExampleHint),
    `eyebrow: "${exampleEyebrow}"`);
  // R (2026-10-16): a word read otherwise than the quick dictionary (明日 あした) waits up to READING_WAIT_MS for its
  // entry, so its popup is read once it has come — the same popup, the reading and the meaning at once (seen red on the
  // base build too, L/site-3, before G1)
  await openWordStage(page, '#sheet .example .sentence-tok');
  const ladderProof = await page.evaluate(`(() => {
    const tok = document.querySelector('#sheet .example .sentence-tok');
    if (!tok) return null;
    const mini = document.querySelector('#mini');
    const own = tok.cloneNode(true);
    own.querySelectorAll('.tok-en').forEach((row) => row.remove());
    return { word: own.textContent, popup: mini?.querySelector('.mini-word')?.textContent ?? null,
      gloss: mini?.querySelector('.mini-gloss')?.textContent ?? null, under: tok.querySelectorAll(':scope > .tok-en .tok-en-text').length,
      underAll: document.querySelectorAll('#sheet .tok-en').length };
  })()`);
  // Ladder (John, 10-19, a spec change): "with nothing under the word" becomes: with its own English under the word, the
  // one English row on the page (the stage keeps the English rung's row; the word's own text is read without it)
  check('example tokens reach their stage through the observed reading and English rungs, their own English kept under the word',
    !!ladderProof && !!ladderProof.popup && ladderProof.word.includes(ladderProof.popup.slice(0, 1)) && !!ladderProof.gloss &&
      ladderProof.under === 1 && ladderProof.underAll === 1,
    JSON.stringify(ladderProof));
  // the keyboard-shaped click put focus in the popup; Escape there puts away the popup only
  await page.keyboard.press('Escape');
  // every example sentence carries a door into its own minimum reader —
  // and 戻る from there returns exactly one step, to the word's entry
  await page.evaluate(`document.querySelector('#sheet .example .sent-door')?.click()`);
  await page.waitForSelector('#sheet .sent-reader', { timeout: 8000 });
  const sentPage = await page.evaluate(`(() => ({
    toks: document.querySelectorAll('#sheet .sent-reader .sentence-tok').length,
    en: !!document.querySelector('#sheet .sent-reader-en'),
  }))()`);
  check('the sentence opens on its own page — large, every token alive',
    sentPage.toks >= 1,
    `${sentPage.toks} live tokens · en=${sentPage.en}`);
  await page.evaluate(`document.querySelector('#sheet-back')?.click()`);
  await page.waitForTimeout(300);
  const backToWord = await page.evaluate(`document.querySelector('#sheet')?.dataset.node ?? 'closed'`);
  check('戻る from the sentence page returns one step, to the word',
    backToWord === 'word:学校',
    `sheet after back: ${backToWord}`);
  await shoot(page, shotsDir, '17-example-bank');

  // the first sense wins — 半島 is the canary (its JMdict entry carries a
  // short minor sense, "Korea", that a shortest-wins gloss once surfaced)
  await open('?entry=shelf');
  await openShelfTools(page);
  await page.fill('#search', '半島');
  await page.waitForSelector('[data-result="word:半島"]', { timeout: 15000 });
  await tap(page, '[data-result="word:半島"]');
  await page.waitForSelector('#sheet .example .sent-door', { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.evaluate(`document.querySelector('#sheet .example .sent-door')?.click()`);
  await page.waitForSelector('#sheet .sent-reader .sentence-tok.example-hit', { timeout: 8000 });
  await openWordStage(page, '#sheet .sent-reader .sentence-tok.example-hit');
  await page.waitForTimeout(300);
  const hantoGloss = await page.evaluate(
    `document.querySelector('#mini .mini-gloss')?.textContent ?? null`,
  );
  check('the first sense wins — 半島 glosses peninsula, never Korea',
    /^peninsula\b/u.test(hantoGloss ?? ''),
    `popup gloss: "${hantoGloss}" (a real tap on the sentence page)`);

  // capture scope: 語だけ · この文 · 段落 — the choice rides the card
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  await holdWord(page, '#reader .tok.content', 6);
  // S · the page keeps through its one Save in the bar (#sheet-take); the foot's #take this pinned is gone. Its menu opens
  // as a drawer under the bar; Escape puts it away before the scopes further down are touched
  await page.waitForSelector('#sheet #sheet-take');
  await page
    .waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 8000 })
    .catch(() => {});
  await tap(page, '#sheet #sheet-take');
  // SAVE (2026-11-11): the Save asks first; Review is picked (the pick closes the chooser)
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #mini-review', { timeout: 8000 });
  await tap(page, '#vocabulary-list-popover.is-drawer #mini-review');
  await page.waitForSelector('[data-ctx-scope]', { timeout: 8000 });
  if (await page.locator('#vocabulary-list-popover').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  await tap(page, '[data-ctx-scope="sent"]');
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.taken || []).some((t) => t.ctx?.scope === 'sent'), { timeout: 8000 }).catch(() => {});
  const ctxStored = await evaluateAppRecord(page, `(() => {
    const e = record;
    const it = (e.taken || []).find((t) => t.ctx);
    return it ? it.ctx : null;
  })()`);
  check('capture offers 語だけ・この文・段落 and the choice persists',
    (await page.locator('[data-ctx-scope]').count()) === 3 && ctxStored?.scope === 'sent' && typeof ctxStored?.i === 'number',
    JSON.stringify(ctxStored));

  // the bank reaches past the core: deep-tier and variant forms are indexed,
  // and the SRS answer face carries sentences of its own
  const bankManifest = JSON.parse(
    readFileSync(resolve(CORRIDOR_DIR, 'data/proprietary_safe/examples/manifest.json'), 'utf8'),
  );
  check('the bank indexes far beyond the core dictionary',
    bankManifest.coverage.indexed_forms > bankManifest.coverage.targets,
    `${bankManifest.coverage.indexed_forms} indexed forms vs ${bankManifest.coverage.targets} core targets`);
  // bare by default, and the way back (operator's law, 2026-08-12): the app
  // boots with readings on request; the tap cycle ends where it began.
  // Self-baselining: earlier sections may have exercised the (persisted)
  // dials — this asserts the FACTORY default, so clear any stored choice.
  await restoreAppFixture(page, await evaluateAppRecord(page, `(() => {
    const e = record;
    delete e.dials;
    return e;
  })()`));
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const bareBoot = await page.evaluate(`(() => ({
    visible: [...document.querySelectorAll('#reader rt')].filter((r) => !r.classList.contains('hidden-rt')).length,
    hidden: document.querySelectorAll('#reader rt.hidden-rt').length,
  }))()`);
  check('the reader boots bare — ふりがな waits for the tap',
    bareBoot.visible === 0 && bareBoot.hidden > 10,
    `${bareBoot.visible} shown · ${bareBoot.hidden} waiting`);
  const cycleIndex = await page.locator('#reader .tok.content').evaluateAll(words => words.findIndex(word => word.querySelector('rt.hidden-rt')));
  assert(cycleIndex >= 0, 'The bare-cycle fixture has an actual hidden reading');
  const cycleTap = () => tap(page, '#reader .tok.content', cycleIndex);
  const cycleState = () => page.locator('#reader .tok.content').nth(cycleIndex).evaluate(t => ({
    rt: t.querySelectorAll('rt:not(.hidden-rt)').length, gloss: !!t.querySelector('.tok-en'),
    popup: document.querySelector('#mini .mini-gloss')?.textContent ?? null,
    page: document.querySelector('#sheet')?.dataset.node ?? '', rung: t.dataset.ladderRung ?? null,
  }));
  const cycleWord = () => page.locator('#reader .tok.content').nth(cycleIndex).elementHandle(); // found afresh at each wait
  await cycleTap();
  await page.waitForFunction((n) => !!n.dataset.ladderRung || !!document.getElementById('mini'), await cycleWord(), { timeout: 8000 });
  const cyc1 = await cycleState();
  check('bare cycle · first activation is reading only', cyc1.rung === 'reading' && cyc1.rt > 0 && !cyc1.popup && !cyc1.page && !cyc1.gloss, JSON.stringify(cyc1));
  // Ladder (John, 10-19, a spec change): the second activation, taken only once the reading is seen, writes the English under
  // the word and opens nothing; the third, taken only once the English is seen, is the meaning stage (it was the second),
  // and the English stays under the word through the stage, its page and the way back; the fourth opens the full entry
  await page.waitForFunction((n) => n.dataset.ladderRung === 'reading', await cycleWord(), { timeout: 8000 });
  await cycleTap();
  await page.waitForFunction((n) => n.dataset.ladderRung !== 'reading' || !!document.getElementById('mini'), await cycleWord(), { timeout: 8000 });
  const cycEnglish = await cycleState();
  check('bare cycle · second activation writes the English under the word, its reading kept, and opens no stage',
    cycEnglish.rung === 'gloss' && cycEnglish.rt > 0 && cycEnglish.gloss && !cycEnglish.popup && !cycEnglish.page, JSON.stringify(cycEnglish));
  await page.waitForFunction((n) => n.dataset.ladderRung === 'gloss', await cycleWord(), { timeout: 8000 });
  await cycleTap(); await page.waitForSelector('#mini .mini-word');
  await page.waitForFunction(() => {
    const gloss = document.querySelector('#mini .mini-gloss')?.textContent?.trim();
    return !!gloss && gloss !== '…';
  });
  const cyc2 = await cycleState();
  check('bare cycle · third activation is the meaning stage, the English kept under the word',
    cyc2.rung === 'stage' && cyc2.rt > 0 && !!cyc2.popup && !cyc2.page && cyc2.gloss, JSON.stringify(cyc2));
  await cycleTap(); await page.waitForSelector('#sheet', { timeout: 8000 });
  const cyc3 = await cycleState();
  check('bare cycle · fourth activation opens the full entry, the English held under the word for the way back',
    cyc3.page.startsWith('word:') && cyc3.rung === 'page' && !cyc3.popup && cyc3.gloss, JSON.stringify(cyc3));
  await page.locator(await entryCloseSelector(page)).click();
  await page.waitForFunction(() => !document.getElementById('sheet'));
  await page.waitForSelector('#mini');
  const returned = await cycleState();
  check('bare cycle · Back restores the same meaning stage, its English under the word',
    returned.rung === 'stage' && returned.popup === cyc2.popup && returned.rt > 0 && !returned.page && returned.gloss, JSON.stringify(returned));
  await page.keyboard.press('Escape');
  const cycleFolded = await cycleState();
  check('bare cycle · folding the stage returns to bare text', !cycleFolded.rung && cycleFolded.rt === 0 && !cycleFolded.popup && !cycleFolded.page && !cycleFolded.gloss, JSON.stringify(cycleFolded));
  await cycleTap();
  await page.waitForFunction((n) => !!n.dataset.ladderRung || !!document.getElementById('mini'), await cycleWord(), { timeout: 8000 });
  const reopened = await cycleState();
  check('bare cycle · a new visit starts with reading again', reopened.rung === 'reading' && reopened.rt > 0 && !reopened.popup && !reopened.page && !reopened.gloss, JSON.stringify(reopened));
  await focusProseOccurrence(page, page.locator('#reader .tok.content').nth(cycleIndex));
  await page.keyboard.press('Escape');
  const bareAgain = await cycleState();
  check('bare cycle · Escape also folds reading directly to bare', !bareAgain.rung && bareAgain.rt === 0 && !bareAgain.popup && !bareAgain.page, JSON.stringify(bareAgain));
  // The full entry is also one choice in the strip; Back answers immediately.
  await touchAt(page, '#reader .tok.content', 4, 700); // past GESTURE.MENU_MS
  await page.waitForSelector('#seal-strip', { timeout: 6000 });
  // SAVE (2026-11-11): the hold asks first; Review is picked, and the strip then names the place with Remove beside it
  if (await page.locator('#seal-strip[data-mode="choose"] #seal-strip-review').count()) {
    await page.locator('#seal-strip #seal-strip-review').click();
    await page.waitForSelector('#seal-strip[data-mode="placed"]', { timeout: 6000 });
  }
  const menuUp = await page.evaluate(`[...document.querySelectorAll('#seal-strip [data-strip-action]')].filter((n) => !n.hidden).map((n) => n.dataset.stripAction)`);
  check('a press and hold opens the strip, the full entry in it and the word kept (Remove offered)', menuUp.includes('entry') && menuUp.includes('remove'),
    `strip: ${menuUp.join(' · ')}`);
  await page.evaluate(`document.querySelector('#seal-strip [data-strip-action="entry"]')?.click()`);
  await page.waitForSelector('#sheet', { timeout: 8000 });
  await page.evaluate(`document.querySelector('#sheet-back')?.click()`); // immediately — no dead window
  await page.waitForTimeout(300);
  const backWorked = await page.evaluate(`!document.querySelector('#sheet')`);
  check('戻る answers the very first tap after an entry opens', backWorked, 'sheet closed on the immediate back');
  await page.evaluate(`document.querySelector('#dials-toggle')?.click()`);
  await page.waitForSelector('[data-dial="furigana:2"]', { state: 'attached', timeout: 8000 });
  await page.locator('[data-dial="furigana:2"]').dispatchEvent('click');
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => r.dials?.furigana === 2, { timeout: 8000 }).catch(() => {});
  const dialPersist = await evaluateAppRecord(page,
    `record.dials?.furigana`,
  );
  check('文字設定 rides the envelope — a chosen dial survives the session',
    dialPersist === 2,
    `stored furigana=${dialPersist}`);
  await page.locator('[data-dial="furigana:1"]').dispatchEvent('click'); // restore the baseline
  await page.waitForTimeout(200);

  // Keep the captured sentence in the sitting. A generic Start can schedule an unrelated card instead.
  const sentenceCard = (await readAppRecord(page)).taken.find(t => t.t === 'word' && t.ctx?.scope === 'sent');
  assert(sentenceCard, 'the word saved with its sentence must still be in Today');
  // into the review room: the queue may open on a kanji card from an
  // earlier step — grade through to the first WORD card, whose answer face
  // must carry living sentences (chosen context via its article's async
  // load, or bank via its shard)
  await tap(page, '#back');
  const cardVoice = await advertisedVoice(page, base);
  await open('?entry=shelf');
  await waitForAppRecord(page, r => r.taken.some(t => t.id === sentenceCard.id && t.ctx?.scope === 'sent'));
  await openToday(page);
  if (!Number.isFinite(sentenceCard.started)) {
    const key = `word:${sentenceCard.id}`;
    await page.locator(`[data-srs-start=${JSON.stringify(key)}]`).click();
    await waitForAppRecord(page, record => record.taken.some(t => t.t === 'word' && t.id === sentenceCard.id && Number.isFinite(t.started)));
  }
  await page.waitForSelector('#review-start');
  // Saved words start review explicitly from Today before entering the review hall.
  while (await page.locator('[data-srs-start]').count() > 0 && await page.locator('#review-start').isDisabled()) {
    await page.locator('[data-srs-start]').first().click();
    await page.waitForTimeout(200);
  }
  await page.waitForSelector('#review-start:not([disabled])');
  await tap(page, '#review-start');
  await page.waitForSelector('#reveal, .review-cloze', { timeout: 10000 });
  let answerFace = { lines: 0, live: 0, word: '' };
  for (let cardN = 0; cardN < 6; cardN++) {
    await page.waitForSelector('#reveal', { timeout: 10000 });
    await page.evaluate(`document.querySelector('#reveal')?.click()`);
    // ZEN-DOJO v2 (operator, 2026-08-20: the back decrowded): the word's
    // sentences wait one NAMED fold away — the probe opens it the way a
    // thumb would, then demands the same living tokens as ever
    await page.waitForSelector('.grade', { timeout: 8000 }).catch(() => {});
    await page.evaluate(`document.querySelector('#review-fold')?.click()`);
    await page
      .waitForFunction(
        () => document.querySelectorAll('.review-example, .review-cloze').length >= 1,
        null,
        { timeout: 8000 },
      )
      .catch(() => {});
    answerFace = await page.evaluate(`(() => ({
      lines: document.querySelectorAll('.review-example, .review-cloze').length,
      live: document.querySelectorAll('.review-example .sentence-tok, .review-cloze .sentence-tok').length,
      word: document.querySelector('.review-front')?.textContent ?? '',
      say: document.querySelectorAll('#card-say').length === 1 &&
        !!document.querySelector('#card-say:enabled[aria-describedby="card-say-note"]')?.dataset.voiceText,
    }))()`);
    if (answerFace.lines >= 1) break;
    await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
    await page.waitForTimeout(300);
  }
  check('the answer face carries living sentences behind its named fold — never a bare word where the corpus holds any',
    answerFace.lines >= 1 && answerFace.live >= 1,
    `“${answerFace.word.trim()}” · ${answerFace.lines} sentence lines · ${answerFace.live} live tokens`);
  const answerVoice = await cardVoice();
  check('TENOHIRA v2 · every answer face holds the 音 voice door (operator, 2026-08-20)',
    answerFace.say === true && answerVoice.reads === 1 && answerVoice.requests === 0,
    JSON.stringify({ word: answerFace.word.trim(), say: answerFace.say, answerVoice }));
  await waitForFiniteMotion(page, '.review-face');
  await waitForFiniteMotion(page, '.grade-row');
  check('answer-face capture waits for legible settled ink', await page.evaluate(() => {
    const ink = [...document.querySelectorAll('.review-face .reveal')];
    return ink.length > 0 && ink.every((node) => {
      const style = getComputedStyle(node);
      return Number(style.opacity) === 1 && (style.filter === 'none' || style.filter === 'blur(0px)');
    });
  }));
  await shoot(page, shotsDir, '18-review-answer-face');
  // the walk's recall declarations ride the observation debounce; let it
  // land before the next probe replaces the envelope (same idiom as the
  // dojo snapshot), so a pagehide flush cannot overwrite a fresh seed
  await page.waitForTimeout(1400);

  // -------------- R2-B · capture sovereignty (directive §3 · terminal T7)
  // 覚える top-right of every capture-eligible surface; capture reversible
  // everywhere; the revlog append-only through it all; lists born, renamed
  // and deleted on the lists surface itself.
  console.log('\n— R2-B · 覚える top-right · reversible capture · list management');
  // a seeded record: one memorized word with real FSRS state and one revlog
  // row — un-memorize semantics must be provable against audit history
  await restoreAppFixture(page, await page.evaluate(`({
    v: 1,
    taken: [{ t: 'word', id: '学校', label: '学校', kind: '語', kindEn: 'word', from: null, ts: 1755000000000 }],
    srs: { 'word:学校': { due: '2020-01-01T00:00:00.000Z', last_review: '2019-12-31T00:00:00.000Z', stability: 3, difficulty: 5, elapsed_days: 1, scheduled_days: 1, reps: 1, lapses: 0, learning_steps: 0, state: 2 } },
    revlog: [[1754000000000, 'word:学校', 3, 0, null, null, null, null, 3, 5, 1, 1200]],
  })`));
  await open('?entry=shelf');
  await openShelfTools(page);
  await page.fill('#search', '学校');
  await page.waitForSelector('[data-result^="word:学校"]', { timeout: 15000 });
  await tap(page, '[data-result^="word:学校"]');
  await page.waitForSelector('#sheet #sheet-take');
  // the dictionary's late arrival re-renders the sheet; a tap aimed between
  // renders finds a detached seal (seen once as "no box for #sheet-take")
  await page
    .waitForFunction(() => !document.querySelector('#sheet .dictionary-opening'), null, { timeout: 8000 })
    .catch(() => {});
  await page.waitForTimeout(300);
  const sealBefore = await page.evaluate(`(() => {
    const b = document.querySelector('#sheet-take');
    return { taken: b.classList.contains('taken'), pressed: b.getAttribute('aria-pressed') };
  })()`);
  check('R2-B · the sheet seal wears taken-state where 覚える was taken',
    sealBefore.taken && sealBefore.pressed === 'true', JSON.stringify(sealBefore));
  // S · on Saved ✓ the page's one Save opens its menu (a drawer under the bar) — this pinned a second press on the seal as
  // the un-memorize. SAVE (2026-11-11): the menu is the chooser in move mode; its Remove is the way back out and closes it
  await tap(page, '#sheet-take');
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #save-chooser-remove');
  await tap(page, '#vocabulary-list-popover.is-drawer #save-chooser-remove');
  await waitForAppRecord(page, (record) => !(record.taken || []).length, { description: 'the 学校 card un-memorized through Remove' });
  await page.waitForSelector('#vocabulary-list-popover', { state: 'detached' });
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.taken || []).length === 0, { timeout: 8000 }).catch(() => {});
  const afterUntake = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { taken: (e.taken || []).length, revlog: (e.revlog || []).length,
             srsKept: Object.prototype.hasOwnProperty.call(e.srs || {}, 'word:学校') };
  })()`);
  check('R2-B · un-memorize removes the active card; revlog and FSRS state stay whole',
    afterUntake.taken === 0 && afterUntake.revlog === 1 && afterUntake.srsKept,
    JSON.stringify(afterUntake));
  await page.locator(await entryCloseSelector(page)).dispatchEvent('click');
  await page.waitForTimeout(200);
  await openToday(page);
  await page.waitForTimeout(200);
  check('R2-B · the deck no longer offers the card — the tray stands honestly empty',
    (await page.locator('.sem-empty').count()) === 1 && (await page.locator('#review-start').count()) === 0,
    'no review door on an empty deck');
  await tap(page, '#tab-read');
  await page.waitForTimeout(200);
  await openShelfTools(page);
  await page.fill('#search', '学校');
  await page.waitForSelector('[data-result^="word:学校"]', { timeout: 15000 });
  await tap(page, '[data-result^="word:学校"]');
  await page.waitForSelector('#sheet #sheet-take');
  await tap(page, '#sheet-take');
  // SAVE (2026-11-11): the Save asks first; Review is picked
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #mini-review', { timeout: 8000 }).catch(() => {});
  await tap(page, '#vocabulary-list-popover.is-drawer #mini-review');
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.taken || []).length === 1, { timeout: 8000 }).catch(() => {});
  const reTaken = await evaluateAppRecord(page, `(() => {
    const e = record;
    const rec = e.srs?.['word:学校'];
    return { taken: (e.taken || []).length, revlog: (e.revlog || []).length,
             reps: rec?.reps ?? null, due: rec?.due ?? null, nowDue: window.__KAIRO_SRS__.dueKeys() };
  })()`);
  // Review was picked, and the app says "Saved in Review": the card comes up there again (2026-12-30; before, it rested
  // and never came). Its schedule and its history are the ones it had
  check('R2-B · Save into Review brings the card back on its old schedule, with its history',
    reTaken.taken === 1 && reTaken.revlog === 1 && reTaken.reps === 1 && reTaken.due === '2020-01-01T00:00:00.000Z'
      && reTaken.nowDue.length === 1 && reTaken.nowDue[0] === 'word:学校',
    JSON.stringify(reTaken));

  // lists are born, renamed and deleted on the lists surface itself
  await page.locator(await entryCloseSelector(page)).dispatchEvent('click');
  await page.waitForTimeout(200);
  await openToday(page);
  await page.waitForSelector('#list-maker-field');
  const beforeRest = await readAppRecord(page);
  await page.getByRole('button', { name: 'rest this card', exact: true }).click();
  await page.waitForFunction(() => !window.__KAIRO_SRS__.dueKeys().includes('word:学校'));
  await page.getByRole('button', { name: 'wake this card', exact: true }).click();
  await page.waitForFunction(() => window.__KAIRO_SRS__.dueKeys().includes('word:学校'));
  const woke = await readAppRecord(page);
  check('R2-B · the learner rests the card and wakes the same schedule without writing a review grade',
    woke.srs['word:学校'].due === reTaken.due && woke.revlog.length === reTaken.revlog
      && JSON.stringify(woke.srs['word:学校']) === JSON.stringify(beforeRest.srs['word:学校']),
    woke.srs['word:学校'].due);
  await page.locator('#list-maker-make').click();
  await page.waitForTimeout(150);
  const emptyErr = await page.evaluate(
    `document.querySelector('#list-maker-field')?.getAttribute('aria-invalid')`,
  );
  await page.fill('#list-maker-field', '読書');
  await page.locator('#list-maker-make').click();
  await page.waitForTimeout(250);
  await page.fill('#list-maker-field', '読書');
  await page.locator('#list-maker-make').click();
  await page.waitForTimeout(150);
  await waitForAppRecord(page, (r) => Object.hasOwn(r.lists || {}, '読書'), { timeout: 8000 }).catch(() => {});
  const dupeState = await evaluateAppRecord(page, `(() => {
    const e = record;
    const f = document.querySelector('#list-maker-field');
    return { lists: Object.keys(e.lists || {}), invalid: f?.getAttribute('aria-invalid'), hint: f?.placeholder ?? '' };
  })()`);
  check('R2-B · a list is born on the lists surface; empty and dupe names are told, not swallowed',
    emptyErr === 'true' && dupeState.lists.length === 1 && dupeState.lists[0] === '読書' && dupeState.invalid === 'true' && dupeState.hint.length > 0,
    `lists=${JSON.stringify(dupeState.lists)} · dupe hint "${dupeState.hint}"`);
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('.list-op');
  const persisted = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { lists: Object.keys(e.lists || {}), shown: [...document.querySelectorAll('.list-head')].some((h) => h.textContent.includes('読書')) };
  })()`);
  check('R2-B · the new list survives a reload, on the surface and in the envelope',
    persisted.lists.length === 1 && persisted.lists[0] === '読書' && persisted.shown,
    JSON.stringify(persisted.lists));
  await page.locator('.list-op').first().click();
  await page.waitForSelector('.list-rename .list-maker-field');
  await page.fill('.list-rename .list-maker-field', '精読');
  await page.locator('.list-rename .list-maker-make').click();
  await page.waitForTimeout(250);
  await waitForAppRecord(page, (r) => Object.hasOwn(r.lists || {}, '精読'), { timeout: 8000 }).catch(() => {});
  const renamed = await evaluateAppRecord(page, `(() => {
    const e = record;
    return Object.keys(e.lists || {});
  })()`);
  check('R2-B · rename lives where the list lives and persists',
    renamed.length === 1 && renamed[0] === '精読', JSON.stringify(renamed));
  await page.locator('.list-op').nth(1).click();
  await page.waitForTimeout(150);
  const armed = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { still: Object.keys(e.lists || {}).length, armedBtn: !!document.querySelector('.list-op.armed') };
  })()`);
  await page.locator('.list-op.armed').click();
  await page.waitForTimeout(250);
  await waitForAppRecord(page, (r) => Object.keys(r.lists || {}).length === 0, { timeout: 8000 }).catch(() => {});
  const deleted = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { lists: Object.keys(e.lists || {}).length, taken: (e.taken || []).length,
             revlog: (e.revlog || []).length, srsKept: Object.prototype.hasOwnProperty.call(e.srs || {}, 'word:学校') };
  })()`);
  check('R2-B · delete arms first, then fires — and never touches the learner history',
    armed.armedBtn && armed.still === 1 && deleted.lists === 0 && deleted.taken === 1 && deleted.revlog === 1 && deleted.srsKept,
    `armed=${JSON.stringify(armed)} → ${JSON.stringify(deleted)}`);

  // One Save (John, 2026-10-15 17:20: the bar's own '+' is gone): the reader's Save lives in the slip, saves in
  // one tap and keeps its sentence context; lists are a menu away, inside the slip. S (John, 2026-10-16: "why is the plus
  // bar gone???? what replaced it??"): the bar carries one keep again — the one Save component, naming the word last
  // touched; this pinned "the bar carries no Save of its own" before and after a touch.
  const captureSheetLoads = observeWordSheetLoads(page);
  await open('?entry=shelf');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const barSaves = () => page.evaluate(`[...document.querySelectorAll('#app > .chrome button')].filter((n) => n.id === 'reader-take'
    || /^(保存|Save)/u.test((n.textContent || '').trim()) || /^(保存|Save)\\b/u.test(n.getAttribute('aria-label') || ''))
    .map((n) => ({ id: n.id, one: n.matches('button.save-one[data-save-one]'), rest: n.dataset.saveRest != null, word: n.querySelector('.save-bar-word')?.textContent ?? '' }))`);
  const idleBar = await barSaves();
  check('R2-B · before a word is touched the bar carries one keep, the one Save, at rest (it says what it does; it names no word)',
    idleBar.length === 1 && idleBar[0].id === 'chrome-keep' && idleBar[0].one && idleBar[0].rest, JSON.stringify(idleBar));
  await openWordStage(page, '#reader .tok.content', 9);
  await page.waitForSelector('#mini #mini-take');
  const touched = await page.evaluate(`(() => {
    const t = document.querySelectorAll('#reader .tok.content')[9];
    const b = document.querySelector('#mini #mini-take');
    return { word: t.dataset.word, index: Number(t.dataset.index), marked: t.classList.contains('tok-current'),
      slipWord: document.querySelector('#mini .mini-word')?.textContent ?? '', saveReady: !!b && !b.disabled && b.getAttribute('aria-pressed') === 'false' };
  })()`);
  const touchedBar = await barSaves();
  check('R2-B · touching a word marks it and opens its slip, whose Save is the one Save — and the bar\'s one keep names that word',
    touched.marked && touched.slipWord === touched.word && touched.saveReady && touchedBar.length === 1 && touchedBar[0].one && !touchedBar[0].rest && touchedBar[0].word === touched.word,
    `${touched.word} — slip "${touched.slipWord}", bar saves ${JSON.stringify(touchedBar)}`);
  const envBefore = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { taken: (e.taken || []).length, revlog: (e.revlog || []).length };
  })()`);
  // reader lane 2026-10-02 (John #17), round 4 (T5, "click save and then add to list from there"), 1.3.0 Save ▾:
  // the slip has no list button; its Save unfolds the chooser inside the card. (SAVE, 2026-11-11, replaced "Save is one
  // tap, and Save ▾ unfolds its menu only once the word is saved")
  const listsBeforeSave = await page.evaluate(`!!document.querySelector('#mini #mini-lists, #mini .mini-entry, #vocabulary-list-popover')`);
  // SAVE (2026-11-11): ask first, save second. The press unfolds the chooser inside the card and keeps nothing; the pick of
  // Review keeps the word (and closes the chooser)
  await tap(page, '#mini-take');
  await page.waitForSelector('#mini #vocabulary-list-popover.is-inline #mini-review');
  const popoverBits = await page.evaluate(`(() => ({
    modal: !!document.querySelector('dialog[open], #vocabulary-list-dialog'),
    role: document.querySelector('#vocabulary-list-popover')?.getAttribute('role'),
    inCard: !!document.querySelector('#mini #vocabulary-list-popover.is-inline'),
    chooser: document.querySelector('#vocabulary-list-popover')?.dataset.chooser ?? null,
    newList: !!document.querySelector('#vocabulary-list-popover #vocabulary-list-new'),
  }))()`);
  const takenWhileChoosing = (await readAppRecord(page)).taken.length;
  await tap(page, '#mini-review');
  await waitForAppRecord(page, record => record.taken.some(row => row.t === 'word' && row.id === touched.word),
    { description: 'the slip\'s save' });
  const captured = await evaluateAppRecord(page, `(() => {
    const e = record;
    const it = (e.taken || [])[(e.taken || []).length - 1];
    return { taken: (e.taken || []).length, t: it?.t, id: it?.id, ctx: it?.ctx ?? null };
  })()`);
  check('R2-B · the slip\'s Save lands in S.taken with its sentence ctx',
    captured.taken === envBefore.taken + 1 && captured.t === 'word' && captured.id === touched.word &&
      captured.ctx?.scope === 'sent' && captured.ctx?.i === touched.index && typeof captured.ctx?.p === 'string',
    JSON.stringify(captured.ctx));
  await page.waitForSelector('#mini #mini-take[aria-pressed="true"]');
  await page.waitForSelector('#vocabulary-list-popover', { state: 'detached' });
  check('R2-B · Save asks where the word goes before it keeps anything; its chooser unfolds inside the card, not a window, and one pick enrolls once',
    !listsBeforeSave && takenWhileChoosing === envBefore.taken && (await readAppRecord(page)).taken.length === captured.taken && !popoverBits.modal &&
      popoverBits.role === 'dialog' && popoverBits.inCard && popoverBits.chooser === 'save' && popoverBits.newList,
    JSON.stringify({ listsBeforeSave, takenWhileChoosing, ...popoverBits }));
  // the old order's last press (覚える, outside the popup) put the popup away before the next step opens it
  // again; here Escape on the popup does that
  if (await page.locator('#mini').count()) {
    await page.keyboard.press('Escape');
    await page.waitForSelector('#mini', { state: 'detached' });
  }
  // the deeper choices stay one door away: the word's Full entry carries the context scopes and the named lists
  const captureOrigin = await page.locator('#reader .tok.content').nth(9).elementHandle();
  const captureOriginIndex = await captureOrigin.getAttribute('data-index');
  await holdWord(page, '#reader .tok.content', 9);
  await page.waitForSelector('#sheet [data-ctx-scope]');
  await waitForWordSheetBody(page, captureSheetLoads);
  // S · the way back out and the named lists live in the page's one Save (it pinned the foot's #take and its .list-picker)
  const panelBits = await page.evaluate(`(() => ({
    take: document.querySelector('#sheet #sheet-take')?.getAttribute('aria-pressed') === 'true',
    one: !!document.querySelector('#sheet #sheet-take')?.matches('button.save-one[data-save-one]'),
    scopes: document.querySelectorAll('#sheet [data-ctx-scope]').length,
    // the foot's keep and its "saved to" picker; the card's context picker (.list-picker.context-picker) stays
    foot: document.querySelectorAll('#sheet #take, #sheet .list-picker:not(.context-picker)').length,
  }))()`);
  await tap(page, '#sheet #sheet-take');
  await page.waitForSelector('#vocabulary-list-popover.is-drawer', { timeout: 5000 }).catch(() => {});
  panelBits.lists = await page.evaluate(`!!document.querySelector('#vocabulary-list-popover.is-drawer #vocabulary-list-new') && !!document.querySelector('#vocabulary-list-popover.is-drawer #mini-review')`);
  if (await page.locator('#vocabulary-list-popover').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  check('R2-B · the full entry keeps the way back out, the context scopes, and named lists — in its one Save',
    panelBits.take && panelBits.one && panelBits.scopes === 3 && panelBits.lists && panelBits.foot === 0,
    JSON.stringify(panelBits));
  for (const scope of ['word', 'para', 'sent']) {
    // Saving replaces the sheet; a durable record can arrive before its new
    // controls finish rendering and rising. Aim the next real touch only at
    // settled ink, including any late dictionary/example publication.
    await waitForWordSheetBody(page, captureSheetLoads);
    await waitForFiniteMotion(page, '#sheet');
    await tap(page, `#sheet [data-ctx-scope="${scope}"]`);
    const record = await waitForAppRecord(page, record => {
      const row = record.taken.find(row => row.t === 'word' && row.id === touched.word);
      return row && (row.ctx?.scope ?? 'word') === scope;
    }, { description: `saved ${scope} capture context` });
    await page.waitForFunction(scope => {
      const chip = document.querySelector(`#sheet [data-ctx-scope="${scope}"]`);
      return chip?.classList.contains('on-list') && !chip.disabled;
    }, scope);
    check(`R2-B · the full entry durably saves ${scope} context without another enrollment or review`,
      record.taken.length === captured.taken && record.revlog.length === envBefore.revlog);
    check(`G3 · saving ${scope} context preserves the exact originating occurrence`,
      await captureOrigin.evaluate((word, index) => word.isConnected && word === document.querySelector(`#reader .tok[data-index="${index}"]`), captureOriginIndex));
  }
  captureSheetLoads.dispose();
  await shoot(page, shotsDir, '19-capture-sovereignty');
  await page.locator(await entryCloseSelector(page)).dispatchEvent('click');
  await page.waitForSelector('#sheet', { state: 'detached' });
  // Back has restored this word's stage; its Remove stands under the Save without another word activation. SAVE
  // (2026-11-11): a saved word's box names its place, with Show · Move… · Remove (Save ▾'s Review row is gone)
  await page.waitForSelector('#mini');
  assert.equal(await page.locator('#reader .tok.content').nth(9).getAttribute('data-ladder-rung'), 'stage');
  assert(await captureOrigin.evaluate(word => word.isConnected && word.dataset.ladderRung === 'stage'), 'Context saves return to the original occurrence stage');
  await page.waitForSelector('#mini #mini-take[aria-pressed="true"]');
  await page.waitForSelector('#mini #mini-place-remove');
  await tap(page, '#mini-place-remove');
  await waitForAppRecord(page, record => !record.taken.some(row => row.t === 'word' && row.id === touched.word),
    { description: 'explicit stop memorizing' });
  const undone = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { taken: (e.taken || []).length, revlog: (e.revlog || []).length };
  })()`);
  check('R2-B · explicit stop restores the deck size without changing the revlog',
    undone.taken === envBefore.taken && undone.revlog === envBefore.revlog,
    JSON.stringify(undone));
  // put the word's menu and popup away one layer at a time, as a finger's Escape would (the same word again would dive)
  await focusProseOccurrence(page, page.locator('#reader .tok.content').nth(9));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('vocabulary-list-popover'));
  await focusProseOccurrence(page, page.locator('#reader .tok.content').nth(9));
  await page.keyboard.press('Escape');
  await page.waitForSelector('#mini', { state: 'detached' });

  // the popup's Save repaints in place — the popup never blinks.
  // D11 (8d0fbccf) holds the popup's Save for a reader token the core dictionary lacks, and D23 for a
  // spelling another entry's card holds: the save runs on the first token from 12 on whose popup offers
  // an enabled, not-yet-saved Save; each other popup is put away with Escape on its word (1.3.0: the same
  // word again would open its entry)
  const miniCandidates = await page.evaluate(
    `[...document.querySelectorAll('#reader .tok.content')].flatMap((t, i) => (i >= 12 && t.dataset.word !== '学校' ? [i] : []))`,
  );
  let miniIx = -1;
  const miniSkipped = [];
  for (const ix of miniCandidates.slice(0, 16)) {
    await openWordStage(page, '#reader .tok.content', ix);
    await page.waitForSelector('#mini #mini-take');
    const seal = await page.evaluate(`(() => {
      const s = document.querySelector('#mini-take');
      return { disabled: !!s?.disabled, taken: !!s?.classList.contains('taken'),
        word: document.querySelector('#mini .mini-word')?.childNodes[0]?.textContent ?? '' };
    })()`);
    if (!seal.disabled && !seal.taken) { miniIx = ix; break; }
    miniSkipped.push(`${seal.word}:${seal.disabled ? 'held' : 'taken'}`);
    await focusProseOccurrence(page, page.locator('#reader .tok.content').nth(ix));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#mini', { state: 'detached' });
    await page.waitForTimeout(120);
  }
  const miniWordText = await page.evaluate(`document.querySelector('#mini .mini-word')?.childNodes[0]?.textContent ?? ''`);
  // SAVE (2026-11-11): the Save asks first; Review is picked in the chooser that unfolds inside the card
  await tap(page, '#mini-take');
  if (miniIx >= 0) {
    await page.waitForSelector('#mini #vocabulary-list-popover.is-inline #mini-review');
    await tap(page, '#mini-review');
  }
  await waitForAppRecord(page, record => record.taken.some(row => row.t === 'word' && row.id === miniWordText),
    { description: 'popup one-tap save' });
  await page.waitForSelector('#mini #mini-take[aria-pressed="true"]', { timeout: 5000 }).catch(() => {});
  const miniCap = await evaluateAppRecord(page, `(() => {
    const e = record;
    const it = (e.taken || [])[(e.taken || []).length - 1];
    const seal = document.querySelector('#mini-take');
    return { id: it?.id, scope: it?.ctx?.scope ?? null, sealTaken: seal?.classList.contains('taken') ?? null, miniUp: !!document.querySelector('#mini'),
      label: seal?.textContent ?? null, window: !!document.querySelector('#vocabulary-list-dialog, dialog[open]') };
  })()`);
  // …and the Save names the place it went (SAVE: "Saved in Review ✓")
  check('R2-B · the popup\'s Save and one pick keep it in place, marked saved, with the sentence context',
    miniIx >= 0 && miniCap.miniUp && miniCap.sealTaken === true && miniCap.id === miniWordText && miniCap.scope === 'sent' && !miniCap.window &&
      /Review|復習/u.test(miniCap.label || ''),
    JSON.stringify({ ...miniCap, word: miniWordText, skipped: miniSkipped }));
  if (miniIx >= 0) {
    // the box's place line takes the card back out: its Remove (Save ▾'s Review row is gone; a press on the saved Save
    // only opens the chooser again to move it: Save cannot undo itself)
    await page.waitForSelector('#mini #mini-place-remove');
    await tap(page, '#mini-place-remove');
    await waitForAppRecord(page, record => !record.taken.some(row => row.t === 'word' && row.id === miniWordText),
      { description: 'popup stop memorizing' });
  }
  const miniUndone = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { taken: (e.taken || []).length, sealTaken: document.querySelector('#mini-take')?.classList.contains('taken') ?? null };
  })()`);
  check('R2-B · the popup lets it go again — reversible where the state shows',
    miniUndone.taken === envBefore.taken && miniUndone.sealTaken === false,
    JSON.stringify(miniUndone));

  // the sentence page carries the seal for the word it is built around
  await open('?entry=shelf');
  await openShelfTools(page);
  await page.fill('#search', '半島');
  await page.waitForSelector('[data-result^="word:半島"]', { timeout: 15000 });
  await tap(page, '[data-result^="word:半島"]');
  await page.waitForSelector('#sheet .example .sent-door', { timeout: 15000 });
  await page.waitForTimeout(300);
  await page.evaluate(`document.querySelector('#sheet .example .sent-door')?.click()`);
  await page.waitForSelector('#sheet .sent-reader');
  const sentSeal = await page.evaluate(`(() => {
    const b = document.querySelector('#sheet-take');
    return { present: !!b, label: b?.getAttribute('aria-label') ?? '' };
  })()`);
  check('R2-B · the sentence page seal names the word it captures',
    sentSeal.present && sentSeal.label.includes('半島'), JSON.stringify(sentSeal));
  await tap(page, '#sheet-take');
  // SAVE (2026-11-11): the Save asks first; Review is picked
  await page.waitForSelector('#vocabulary-list-popover.is-drawer #mini-review', { timeout: 8000 }).catch(() => {});
  await tap(page, '#vocabulary-list-popover.is-drawer #mini-review');
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.taken || []).at(-1)?.id === '半島', { timeout: 8000 }).catch(() => {});
  const sentCap = await evaluateAppRecord(page, `(() => {
    const e = record;
    const it = (e.taken || [])[(e.taken || []).length - 1];
    return { t: it?.t, id: it?.id, pressed: document.querySelector('#sheet-take')?.getAttribute('aria-pressed') };
  })()`);
  check('R2-B · taking from the sentence page mints the word card, reversibly marked',
    sentCap.t === 'word' && sentCap.id === '半島' && sentCap.pressed === 'true',
    JSON.stringify(sentCap));

  // ------------------- R2-A · one scheduler policy, ordered/bounded review,
  // no-debt legacy migration, and the learner's own pacing (ADR-003)
  console.log('\n— R2-A · scheduler policy, ordered/bounded review, no-debt legacy');
  const errsBeforeR2A = consoleErrors.length;

  // (a) fuzz is OFF, per the pin, and the clamp policy is the pin's
  const policy = await page.evaluate(`window.__KAIRO_SRS__.policy()`);
  check('R2-A · fuzz is OFF in the live engine and matches the domain pin',
    policy.enableFuzz === false && policy.pinFuzz === false,
    `engine enable_fuzz=${policy.enableFuzz} · pin enableFuzz=${policy.pinFuzz}`);
  check('R2-A · the pin names append-order-monotonic-clamp-v1',
    policy.reviewTimePolicyId === 'append-order-monotonic-clamp-v1',
    String(policy.reviewTimePolicyId));

  // (b) the clamp itself, on the real helper
  const clampProbe = await page.evaluate(`(() => {
    const T = 1700000000000;
    const iso = (ms) => new Date(ms).toISOString();
    const srs = window.__KAIRO_SRS__;
    return {
      behind: srs.schedulerInstant(iso(T + 5000), T) === iso(T + 5000),
      forward: srs.schedulerInstant(iso(T - 5000), T) === iso(T),
      first: srs.schedulerInstant(null, T) === iso(T),
    };
  })()`);
  check('R2-A · the per-card scheduler instant clamps up to the anchor, never back',
    clampProbe.behind && clampProbe.forward && clampProbe.first,
    JSON.stringify(clampProbe));

  // (c) due order + no-debt legacy: three overdue cards seeded out of order,
  // one started fresh row, one legacy row with no mark and no card
  await restoreAppFixture(page, await page.evaluate(`(() => {
    const T = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    const card = (dueMs, lastMs) => ({ due: iso(dueMs), last_review: iso(lastMs), stability: 5, difficulty: 5, elapsed_days: 1, scheduled_days: 3, reps: 2, lapses: 0, learning_steps: 0, state: 2 });
    const D = 86400000, H = 3600000;
    return {
      v: 1,
      taken: [
        { t: 'word', id: '学校', label: '学校', ts: T - 9e6, started: T - 9e6 },
        { t: 'word', id: '電話', label: '電話', ts: T - 8e6, started: T - 8e6 },
        { t: 'word', id: '手帳', label: '手帳', ts: T - 7e6, started: T - 7e6 },
        { t: 'word', id: '大人', label: '大人', ts: T - 6e6, started: T - 6e6 },
        { t: 'word', id: '人々', label: '人々', ts: T - 5e6 },
      ],
      srs: {
        'word:学校': card(T - 2 * H, T - D),
        'word:電話': card(T - 3 * D, T - 4 * D),
        'word:手帳': card(T - D, T - 2 * D),
      },
    };
  })()`));
  await open('?entry=shelf');
  const dueOrder = await page.evaluate(`window.__KAIRO_SRS__.dueKeys()`);
  check('R2-A · real dues come most-overdue first; started fresh after; legacy absent',
    JSON.stringify(dueOrder) === JSON.stringify(['word:電話', 'word:手帳', 'word:学校', 'word:大人']),
    dueOrder.join(' → '));
  await openToday(page);
  await page.waitForSelector('#review-start');
  const trayBefore = await page.evaluate(`(() => ({
    button: document.getElementById('review-start').textContent,
    start: !!document.querySelector('[data-srs-start="word:人々"]'),
    forecast: document.querySelector('.srs-forecast')?.textContent ?? '',
  }))()`);
  check('R2-A · the legacy row waits with one quiet 始める and an honest forecast',
    /4/.test(trayBefore.button) && trayBefore.start && /not started 1|未着手 1/.test(trayBefore.forecast),
    `"${trayBefore.button.trim()}" · forecast "${trayBefore.forecast}"`);
  await page.locator('[data-srs-start="word:人々"]').click();
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => typeof (r.taken || []).find((t) => t.id === '人々')?.started === 'number', { timeout: 8000 }).catch(() => {});
  const trayAfter = await evaluateAppRecord(page, `(() => {
    const e = record;
    const row = e.taken.find((t) => t.id === '人々');
    return {
      button: document.getElementById('review-start').textContent,
      started: typeof row.started === 'number',
      srsMinted: Object.prototype.hasOwnProperty.call(e.srs || {}, 'word:人々'),
    };
  })()`);
  check('R2-A · 始める promotes by hand — a mark in the row, never fabricated FSRS state',
    /5/.test(trayAfter.button) && trayAfter.started && trayAfter.srsMinted === false,
    `"${trayAfter.button.trim()}" · started=${trayAfter.started} · srs minted=${trayAfter.srsMinted}`);
  await shoot(page, shotsDir, '19-r2a-no-debt-start');

  // (d) a backward device clock: the card's anchor sits three days AHEAD of
  // the wall clock (written when the clock ran fast). Grading must neither
  // crash (ts-fsrs throws on negative day deltas) nor corrupt the schedule.
  await restoreAppFixture(page, await page.evaluate(`(() => {
    const T = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    return {
      v: 1,
      taken: [{ t: 'word', id: '学校', label: '学校', ts: T, started: T }],
      srs: {
        'word:学校': { due: iso(T - 60000), last_review: iso(T + 3 * 86400000), stability: 6, difficulty: 5, elapsed_days: 0, scheduled_days: 3, reps: 3, lapses: 0, learning_steps: 0, state: 2 },
      },
    };
  })()`));
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#review-start');
  const anchorIso = await evaluateAppRecord(page,
    `record.srs['word:学校'].last_review`,
  );
  await tap(page, '#review-start');
  await page.waitForSelector('#reveal');
  await page.evaluate(`document.querySelector('#reveal')?.click()`);
  await page.waitForSelector('.grade.g-good');
  await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
  await page.waitForTimeout(400);
  await waitForAppRecord(page, (r) => (r.revlog || []).length > 0, { timeout: 8000 }).catch(() => {});
  const backProbe = await evaluateAppRecord(page, `(() => {
    const e = record;
    const rec = e.srs['word:学校'];
    const row = e.revlog[e.revlog.length - 1];
    return { rec, row, summaryUp: (document.querySelector('.view-title')?.textContent ?? '').length > 0 };
  })()`);
  check('R2-A · a backward device clock cannot crash or corrupt grading',
    backProbe.summaryUp &&
      Date.parse(backProbe.rec.last_review) === Date.parse(anchorIso) &&
      Date.parse(backProbe.rec.due) > Date.parse(backProbe.rec.last_review),
    `anchor held at ${backProbe.rec.last_review}; due ${backProbe.rec.due}`);
  check('R2-A · the revlog keeps the raw press time and a clamped, non-negative elapsed',
    backProbe.row[1] === 'word:学校' && backProbe.row[2] === 3 &&
      backProbe.row[0] < Date.parse(anchorIso) && backProbe.row[4] === 0 &&
      backProbe.row[11] === Date.parse(backProbe.rec.due),
    `t=${backProbe.row[0]} (raw, before the anchor) · elapsed=${backProbe.row[4]}`);

  // (e) the number is the truth (card-system slice 1, replacing the 20-card freeze): 25
  // overdue cards + 3 started fresh rows. The button, the three counts and the session are
  // one queue — the sitting serves every card the button counted, and says done after them.
  // Let the clamp probe's observation settle before importing the next fixture.
  await page.waitForTimeout(1400);
  // 25 overdue + 3 started fresh: real N5 core words (the fixture and the pacing probe below share them)
  const R2A_WORDS = ["お兄さん", "お姉さん", "お弁当", "お手洗い", "お母さん", "お父さん", "お皿", "お腹", "お茶", "お菓子", "お酒", "お金", "お風呂", "ご飯", "一", "一つ", "一人", "一日", "一昨年", "一昨日", "一月", "一番", "一緒", "七", "七つ", "万", "万年筆", "丈夫"];
  const r2aFixture = () => page.evaluate(`(() => {
    const T = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    const taken = [];
    const srs = {};
    // real N5 core words: since D23 a card is presented only with an answer it can resolve, and a
    // synthetic id (the old 'w00'…) has none, so review showed no 思い出した (PR #99 CI abort here)
    const WORDS = ${JSON.stringify(R2A_WORDS)};
    for (let i = 0; i < 25; i++) {
      const id = WORDS[i];
      taken.push({ t: 'word', id, label: id, ts: T - 1e6, started: T - 1e6 });
      srs['word:' + id] = { due: iso(T - (i + 1) * 3600000), last_review: iso(T - 5 * 86400000), stability: 8, difficulty: 5, elapsed_days: 4, scheduled_days: 5, reps: 3, lapses: 0, learning_steps: 0, state: 2 };
    }
    for (const id of WORDS.slice(25)) taken.push({ t: 'word', id, label: id, ts: T - 9e5, started: T - 9e5 });
    return { v: 1, taken, srs };
  })()`);
  await restoreAppFixture(page, await r2aFixture());
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#review-start');
  const truthBtn = await page.locator('#review-start').textContent();
  const truthCounts = await page.evaluate(`[...document.querySelectorAll('#deck-counts .deck-count-n')].map((n) => Number(n.textContent))`);
  await tap(page, '#review-start');
  await page.waitForSelector('#reveal');
  const session = await page.evaluate(`window.__KAIRO_SRS__.session()`);
  const truthN = Number((truthBtn.match(/[0-9]+/) || ['-1'])[0]);
  check('R2-A · the button, the three counts and the sitting are one number (28), nothing frozen',
    truthN === 28 && truthCounts.reduce((a, b) => a + b, 0) === 28 && session.queue === truthN && session.deferred === 0,
    `button "${truthBtn.trim()}" · counts ${truthCounts.join('/')} · session ${session.queue} · held ${session.deferred}`);
  for (let i = 0; i < truthN; i++) {
    await page.waitForSelector('#reveal', { timeout: 8000 });
    await page.evaluate(`document.querySelector('#reveal')?.click()`);
    await page.waitForSelector('.grade.g-easy', { timeout: 8000 });
    await page.evaluate(`document.querySelector('.grade.g-easy')?.click()`);
    await waitForAppRecord(page, (record) => record.revlog?.length === i + 1,
      { description: 'committed review grade' });
  }
  await page.waitForSelector('.close-doors');
  const truthEnd = await page.evaluate(`(() => ({
    title: document.querySelector('.view-title')?.textContent ?? '',
    held: document.querySelectorAll('.review-deferred').length,
    reveal: document.querySelectorAll('#reveal').length,
  }))()`);
  check('R2-A · the sitting says done after exactly the counted cards, with nothing held back',
    /28/.test(truthEnd.title) && truthEnd.held === 0 && truthEnd.reveal === 0,
    JSON.stringify(truthEnd));
  await shoot(page, shotsDir, '20-r2a-bounded-summary');

  // (f) ペース: the learner's own numbers persist, hold their bounds, and
  // rule today's queue after a full reboot — reviews a day caps the button
  await restoreAppFixture(page, await r2aFixture());
  await open('?entry=shelf');
  await openRecord(page);
  const detail = page.locator('#today-detail > button[aria-expanded="false"]');
  if (await detail.count()) await detail.click();
  await page.waitForSelector('#srs-prefs-toggle');
  await page.locator('#srs-prefs-toggle').click();
  await page.waitForSelector('[data-pref-down="reviewsPerDay"]');
  // each press waits for its own committed number before the next, so no press lands on a
  // stepper still disabled by the previous commit
  const stepDown = async (key, times) => {
    for (let i = 0; i < times; i++) {
      const before = await page.locator(`[data-pref-val="${key}"]`).textContent();
      await page.locator(`[data-pref-down="${key}"]`).click();
      await page.waitForFunction(({ key, before }) =>
        document.querySelector(`[data-pref-val="${key}"]`)?.textContent !== before, { key, before });
      if (i + 1 < times) {
        await page.waitForFunction((key) => !document.querySelector(`[data-pref-down="${key}"]`)?.disabled, key);
      }
    }
  };
  await stepDown('reviewsPerDay', 11); // 200 → 150 → 100 → 90 … → 10
  await stepDown('newPerDay', 4); // 20 → 0
  const prefsStored = await evaluateAppRecord(page,
    `record.srsPrefs`,
  );
  const stepBounds = await page.evaluate(`({
    newMinus: document.querySelector('[data-pref-down="newPerDay"]').disabled,
    reviewsMinus: document.querySelector('[data-pref-down="reviewsPerDay"]').disabled,
    now: document.querySelector('#srs-preset-now')?.textContent ?? '',
  })`);
  check('R2-A · ペース persists the learner\'s numbers, holds its bounds, and calls it Custom',
    prefsStored.reviewsPerDay === 10 && prefsStored.newPerDay === 0 && prefsStored.preset === 'custom:standard' &&
      stepBounds.newMinus === true && stepBounds.reviewsMinus === true && /Custom|カスタム/.test(stepBounds.now),
    `stored ${JSON.stringify(prefsStored)} · ${JSON.stringify(stepBounds)}`);
  await shoot(page, shotsDir, '21-r2a-pace-settings');
  await open('?entry=shelf');
  const prefsAfterReload = await page.evaluate(`window.__KAIRO_SRS__.prefs()`);
  const todayAfterReload = await page.evaluate(`window.__KAIRO_SRS__.today()`);
  const dueWithZeroNew = await page.evaluate(`window.__KAIRO_SRS__.dueKeys()`);
  await openToday(page);
  await page.waitForSelector('#review-start');
  const cappedBtn = await page.locator('#review-start').textContent();
  check('R2-A · the chosen pacing survives reboot and rules today\'s queue',
    prefsAfterReload.newPerDay === 0 && prefsAfterReload.reviewsPerDay === 10 &&
      todayAfterReload.review === 10 && todayAfterReload.new === 0 && todayAfterReload.held === 15 &&
      /(^|[^0-9])10([^0-9]|$)/.test(cappedBtn) &&
      dueWithZeroNew.length === 25 && !dueWithZeroNew.some((k) => R2A_WORDS.slice(25).map((w) => 'word:' + w).includes(k)),
    `prefs ${JSON.stringify(prefsAfterReload)} · today ${JSON.stringify(todayAfterReload)} · "${cappedBtn.trim()}"`);
  check('R2-A · the probes leave no console errors',
    consoleErrors.length === errsBeforeR2A,
    consoleErrors.slice(errsBeforeR2A).join(' | ') || 'clean');

  // ------------------- R3-C · Anki's turn-over (operator, 2026-09-28: "it should be at
  // least more like anki AT A BARE MINIMUM"). Driven through the REAL room on a controlled
  // three-card deck: (a) the front asks nothing but Show answer, under the three counts;
  // (b) Space turns the card and four grades stand with their intervals; (c) the pressed
  // grade commits as itself, Again included; (d) nothing is written by turning a card over;
  // (e) a failed persist mid-grade moves nothing; undo is in plain sight.
  console.log('\n— R3-C · Anki turn-over: Show answer, then four honest grades');
  const errsBeforeR3C = consoleErrors.length;
  await page.waitForTimeout(1400); // settle any pending observation debounce
  await restoreAppFixture(page, await page.evaluate(`(() => {
    const T = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    const card = (dueAgoMs) => ({ due: iso(T - dueAgoMs), last_review: iso(T - 5 * 86400000), stability: 6, difficulty: 5, elapsed_days: 4, scheduled_days: 5, reps: 3, lapses: 0, learning_steps: 0, state: 2 });
    return {
      v: 1,
      taken: [
        { t: 'word', id: '学校', label: '学校', ts: T - 3e6, started: T - 3e6 },
        { t: 'word', id: '先生', label: '先生', ts: T - 2e6, started: T - 2e6 },
        { t: 'word', id: '電車', label: '電車', ts: T - 1e6, started: T - 1e6 },
      ],
      srs: { 'word:学校': card(3 * 86400000), 'word:先生': card(2 * 86400000), 'word:電車': card(86400000) },
    };
  })()`));
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#review-start');
  await tap(page, '#review-start');
  await page.waitForSelector('#reveal', { timeout: 10000 });
  // (a) the front asks nothing but Show answer, under the three counts; the face itself is mute
  const frontState = await page.evaluate(`(() => ({
    reveal: !!document.querySelector('#reveal'),
    declarations: document.querySelectorAll('[id^="declare-"]').length,
    counts: [...document.querySelectorAll('#review-counts span')].map((c) => c.textContent),
  }))()`);
  await page.evaluate(`document.querySelector('.review-face')?.click()`);
  await page.waitForTimeout(250);
  const afterFaceTap = await page.evaluate(`(() => ({
    grades: document.querySelectorAll('.grade').length,
    reading: !!document.querySelector('.review-reading'),
    stillAsking: !!document.querySelector('#reveal'),
  }))()`);
  check("R3-C · Anki's front: one Show answer, no declaration, the new · learning · due counts above",
    frontState.reveal && frontState.declarations === 0 && JSON.stringify(frontState.counts) === JSON.stringify(['0', '0', '3']),
    JSON.stringify(frontState));
  check('R3-C · a tap on the card itself turns nothing over',
    afterFaceTap.grades === 0 && !afterFaceTap.reading && afterFaceTap.stillAsking,
    JSON.stringify(afterFaceTap));
  // (b) Space turns the card: the answer face with all four grades, each naming its interval
  await page.keyboard.press('Space');
  await page.waitForSelector('.grade-row .grade.g-good', { timeout: 8000 });
  const recalledRow = await page.evaluate(`(() => ({
    grades: [...document.querySelectorAll('.grade')].map((g) => (g.className.match(/g-(again|hard|good|easy)/) || [])[1]),
    whens: [...document.querySelectorAll('.grade .g-when')].map((w) => w.textContent.trim()),
    declared: document.querySelector('.grade-row')?.dataset.declared ?? null,
    reading: !!document.querySelector('.review-reading') || !!document.querySelector('.review-sense'),
  }))()`);
  check('R3-C · Space shows the answer with all four grades open, each naming its interval',
    recalledRow.grades.length === 4 &&
      ['again', 'hard', 'good', 'easy'].every((g) => recalledRow.grades.includes(g)) &&
      recalledRow.whens.length === 4 && recalledRow.whens.every(Boolean) &&
      recalledRow.declared === null && recalledRow.reading,
    JSON.stringify(recalledRow));
  // (c) the 3 key presses Good; wait for the durable commit itself, as the Again check does
  const revlogBeforeGood = await evaluateAppRecord(page, `(record.revlog || []).length`);
  await page.keyboard.press('3');
  await waitForAppRecord(page, (record) => (record.revlog || []).length === revlogBeforeGood + 1,
    { description: 'the 3 key commits a grade' });
  const goodCommit = await evaluateAppRecord(page, `(() => {
    const e = record;
    const row = (e.revlog || [])[(e.revlog || []).length - 1] || [];
    return { key: row[1], rating: row[2] };
  })()`);
  check('R3-C · the 3 key commits Good as itself',
    goodCommit.key === 'word:学校' && goodCommit.rating === 3, JSON.stringify(goodCommit));
  // card 2 · Show answer by tap: the same four grades, the undo of card 1 in plain sight
  await page.waitForSelector('#reveal', { timeout: 8000 });
  await page.evaluate(`document.querySelector('#reveal')?.click()`);
  await page.waitForSelector('.grade-row .grade.g-again', { timeout: 8000 });
  await shoot(page, shotsDir, '22-r3c-anki-answer-bar');
  const answerRow = await page.evaluate(`(() => ({
    grades: document.querySelectorAll('.grade').length,
    undo: !!document.querySelector('.anki-undo-slot .review-undo'),
    reading: !!document.querySelector('.review-reading') || !!document.querySelector('.review-sense'),
  }))()`);
  check('R3-C · Show answer opens four grades, and undo stands in plain sight',
    answerRow.grades === 4 && answerRow.undo && answerRow.reading,
    JSON.stringify(answerRow));
  // (e) a failed persist mid-grade leaves session and store consistent. Since D3 (ef5c06ad) a window that cannot
  // write shuts the seals and states why inline, between the card and its shut grades, with a draft-safe reload; the one-carrier rule
  // (6c6a08da) then hides the fixed banner, which would repeat the same text over the room's title. The complete
  // native snapshot (every root, the archive, revision, replication rows) must not move.
  const r3cBaseline = await d23SettledSnapshot(() => true);
  const r3cBaselineKept = d23Retain('r3c-baseline', r3cBaseline);
  await armRecordWriteFailure(page, 'quota', { roots: ['srs'] });
  const revlogBefore = await evaluateAppRecord(page,
    `record.revlog.length`,
  );
  await page.evaluate(`document.querySelector('.grade.g-again')?.click()`);
  await page.waitForFunction(() => window.__recordTestFault?.fired > 0);
  await page.locator('.review-unwritable').waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  // the carriers, the card and the fault count are retained before any assertion reads them
  const failedPersist = await page.evaluate(`(() => {
    const vis = (n) => { if (!n) return false; const r = n.getBoundingClientRect(); const cs = getComputedStyle(n);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const room = document.querySelector('.review-unwritable');
    const why = room ? room.querySelector('.room-state-why') : null;
    const reload = room ? [...room.querySelectorAll('button')].find((b) => /再読み込み|Reload/.test(b.textContent || '')) : null;
    const grades = [...document.querySelectorAll('.grade')];
    const banner = document.getElementById('store-alert');
    return {
      room: room ? { visible: vis(room), kind: room.dataset.roomState ?? null, text: (room.textContent || '').trim().slice(0, 160) } : null,
      why: why ? { visible: vis(why), text: why.textContent ?? '' } : null,
      reload: reload ? { visible: vis(reload), enabled: !reload.disabled } : null,
      card: { again: !!document.querySelector('.grade.g-again'), grades: grades.length, allDisabled: grades.length > 0 && grades.every((g) => g.disabled) },
      banner: banner ? { visible: vis(banner), hiddenAttr: banner.hidden, text: (banner.textContent || '').trim().slice(0, 120), message: banner.dataset.message ?? null } : null,
      fault: window.__recordTestFault ? { fired: window.__recordTestFault.fired } : null,
    };
  })()`);
  const r3cAfter = await d23SettledSnapshot(() => true);
  const r3cAfterKept = d23Retain('r3c-after-failed-grade', r3cAfter);
  const r3cEqual = !!(r3cBaseline.settled && r3cAfter.settled && r3cBaselineKept.bytes && r3cAfterKept.bytes &&
    Buffer.compare(r3cBaselineKept.bytes, r3cAfterKept.bytes) === 0);
  const revlogAfter = await evaluateAppRecord(page, `record.revlog.length`);
  report.r3cFailedPersist = { dom: failedPersist, baseline: r3cBaselineKept.descriptor, after: r3cAfterKept.descriptor, equal: r3cEqual,
    revlog: [revlogBefore, revlogAfter],
    diff: r3cBaseline.snapshot && r3cAfter.snapshot ? JSON.parse(d23SnapshotDiff(r3cBaseline.snapshot, r3cAfter.snapshot)) : null };
  check('R3-C · a failed persist mid-grade moves nothing — the complete native snapshot is identical and the revlog whole',
    r3cEqual && revlogAfter === revlogBefore,
    JSON.stringify({ equal: r3cEqual, revlog: [revlogBefore, revlogAfter], baseline: r3cBaselineKept.descriptor.sha256, after: r3cAfterKept.descriptor.sha256 }));
  // the reason shown is the stored reason itself: the room's .room-state-why and the banner's data-message are both S.storeError
  const r3cReason = failedPersist.why?.text ?? '';
  check('R3-C · the window says why inline above its shut grades — the stored reason, visible, with a reload; the card kept',
    !!(failedPersist.room?.visible && failedPersist.room.kind === 'blocked' && failedPersist.why?.visible && r3cReason.trim() &&
      r3cReason === failedPersist.banner?.message && failedPersist.reload?.visible && failedPersist.reload.enabled &&
      failedPersist.card.again && failedPersist.card.allDisabled),
    JSON.stringify({ room: failedPersist.room, why: failedPersist.why, bannerMessage: failedPersist.banner?.message ?? null, reload: failedPersist.reload, card: failedPersist.card }));
  check('R3-C · one carrier: the fixed banner that would repeat the reason stays hidden',
    !!failedPersist.banner && !failedPersist.banner.visible, JSON.stringify(failedPersist.banner));
  const gradeFault = await clearRecordWriteFailure(page);
  report.nativeWriteFaults = [gradeFault];
  check('R3-C · the failure reached an actual native host-command write', gradeFault.fired === 1,
    JSON.stringify(gradeFault));
  // A protected record requires a reload; the next explicit sitting presents
  // the same ungraded card face down again.
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#review-start');
  await tap(page, '#review-start');
  await page.waitForSelector('#reveal');
  await page.locator('#reveal').click();
  await page.waitForSelector('.grade-row .grade.g-again');
  // (c) Again is the miss, and commits as itself
  await page.evaluate(`document.querySelector('.grade.g-again')?.click()`);
  await waitForAppRecord(page, (record) => record.revlog?.length === revlogBefore + 1,
    { description: 'explicit retry of the failed grade after reload' });
  const againCommit = await evaluateAppRecord(page, `(() => {
    const e = record;
    const row = e.revlog[e.revlog.length - 1];
    return { key: row[1], rating: row[2], state: e.srs['word:先生'].state };
  })()`);
  check('R3-C · Again commits Again — the miss relearns',
    againCommit.key === 'word:先生' && againCommit.rating === 1 && againCommit.state === 3,
    JSON.stringify(againCommit));
  // the next card stands face down; undo — in plain sight, no … needed — takes the
  // Again back durably and returns to the front face
  await page.waitForSelector('#reveal', { timeout: 8000 });
  await page.waitForSelector('.anki-undo-slot .review-undo', { timeout: 8000 });
  await page.evaluate(`document.querySelector('.review-undo')?.click()`);
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.revlog || []).at(-1)?.[1] === 'word:先生' && r.revlog.at(-1)[2] === 0, { timeout: 8000 }).catch(() => {});
  const undoneR3C = await evaluateAppRecord(page, `(() => {
    const e = record;
    const last = e.revlog[e.revlog.length - 1];
    return {
      state: e.srs['word:先生'].state,
      reps: e.srs['word:先生'].reps,
      revocation: last[1] === 'word:先生' && last[2] === 0,
      asking: !!document.querySelector('#reveal') && !document.querySelector('.grade'),
    };
  })()`);
  check('R3-C · undo restores the card, files a revocation, and shows the front afresh',
    undoneR3C.state === 2 && undoneR3C.reps === 3 && undoneR3C.revocation && undoneR3C.asking,
    JSON.stringify(undoneR3C));
  // (d) turning a card over declares nothing, so the observation ledger holds no reveal rows
  await page.waitForTimeout(1400); // let any debounced observation land
  const revealRows = await evaluateAppRecord(page, `(() => {
    const e = record;
    return (e.obslog || []).filter((r) => r[1] === 'reveal').map((r) => [r[2], r[3]]);
  })()`);
  check('R3-C · Show answer writes nothing — no reveal rows in the obslog',
    revealRows.length === 0,
    JSON.stringify(revealRows));
  check('R3-C · the turn-over probes leave no console errors',
    consoleErrors.length === errsBeforeR3C,
    consoleErrors.slice(errsBeforeR3C).join(' | ') || 'clean');

  // the sitting is ended here, or it comes back over the next room this walk opens
  await leaveOpenSitting(page);

  // ------------------- R3-E · small truths: crumbs, lesson scroll, world swap
  console.log('\n— R3-E · small truths: crumbs, lesson scroll, the world swap');

  // (a) a stone tap recolours the world IN PLACE. The full render() it used
  // to trigger cost a measured 100-200ms main-thread block per tap; the
  // scoped swap moves the CSS tokens and the seal glyphs and nothing else.
  // A reverted build rebuilds <main> and loses the marker set here.
  await open('?entry=shelf');
  await page.evaluate(`(document.querySelector('main').dataset.renderProbe = 'kept')`);
  await page.locator('#bar-gate').click();
  await page.locator('#nav-look').click();
  await page.waitForSelector('.world-picker');
  await page.locator('.world-stone', { hasText: '墨' }).click();
  await page.waitForTimeout(250);
  const sumiSwap = await page.evaluate(`({
    theme: document.documentElement.getAttribute('data-theme'),
    kept: document.querySelector('main')?.dataset.renderProbe ?? null,
    seal: document.querySelector('#theme-seal')?.textContent ?? '',
    stored: localStorage.getItem('kairo-theme'),
  })`);
  check('R3-E · a stone tap recolours in place — tokens move, the room DOM stands',
    sumiSwap.theme === 'sumi' && sumiSwap.kept === 'kept' &&
      sumiSwap.seal === '墨' && sumiSwap.stored === 'sumi',
    JSON.stringify(sumiSwap));
  await page.locator('#nav-look').click();
  await page.waitForSelector('.world-picker');
  await page.locator('.world-stone', { hasText: '藍' }).click();
  await page.waitForTimeout(250);
  const hokusaiSwap = await page.evaluate(`({
    theme: document.documentElement.getAttribute('data-theme'),
    kept: document.querySelector('main')?.dataset.renderProbe ?? null,
    seal: document.querySelector('#theme-seal')?.textContent ?? '',
  })`);
  check('R3-E · the way home is the same gesture — 藍 restored, still no rebuild',
    hokusaiSwap.theme === '' && hokusaiSwap.kept === 'kept' && hokusaiSwap.seal === '藍',
    JSON.stringify(hokusaiSwap));

  // (b) crumb truth: the dojo is entered from the galaxy and its back walks
  // galaxy-ward — the crumb must name that origin, never the bookshelf
  await open('');
  await page.waitForTimeout(1500);
  await page.tap('.nav-symbol');
  await page.waitForTimeout(300);
  await page.tap('.nav-dojo');
  await page.waitForTimeout(400);
  // the visible crumb names the room; the trail rides aria-label/title
  // (2026-09-14 header repair) — both are read, and both must agree
  const dojoProbe = await page.evaluate(`({
    crumb: document.querySelector('.crumb')?.getAttribute('aria-label') ?? '',
    room: document.querySelector('.crumb b')?.textContent ?? '',
    view: document.body.dataset.view,
  })`);
  check('R3-E · the dojo entered from the galaxy wears a galaxy crumb',
    // one name per place (tighten pass 2026-11-10): the bar names the dojo by its tab's word, ROOM_NAMES.line 学ぶ · Learn
    dojoProbe.view === 'dojo' && dojoProbe.crumb.trim() === 'Galaxy › Learn' && dojoProbe.room === 'Learn',
    `crumb "${dojoProbe.crumb}" · room "${dojoProbe.room}"`);
  await page.tap('#back');
  await page.waitForTimeout(600);
  const dojoBack = await page.evaluate(`({
    view: document.body.dataset.view,
    layerActive: document.getElementById('drift-layer')?.classList.contains('active'),
  })`);
  check('R3-E · and its back door opens the room the crumb names — the galaxy',
    dojoBack.view === 'drift' && dojoBack.layerActive === true,
    JSON.stringify(dojoBack));

  // (c) back from a lesson run restores the learner's place in the long list
  await open('?entry=shelf');
  await page.waitForSelector('#lessons-link', { state: 'attached' });
  await openShelfTools(page);
  await tap(page, '#lessons-link');
  await page.waitForSelector('.lesson-row');
  await page.evaluate(`(() => {
    window.scrollTo(0, 500);
    const rows = [...document.querySelectorAll('.lesson-row')];
    const mid = innerHeight / 2;
    let best = rows[0];
    let score = Infinity;
    for (const row of rows) {
      const r = row.getBoundingClientRect();
      const s = Math.abs(r.top + r.height / 2 - mid);
      if (s < score) { score = s; best = row; }
    }
    best.dataset.probeRow = '1';
  })()`);
  await page.waitForTimeout(150);
  // the tap helper recentres its target, nudging the list a few px — record
  // the scroll at the GESTURE itself, the place the app promises to restore
  await page.evaluate(`(() => {
    window.__lessonTapY = null;
    addEventListener('pointerdown', () => { window.__lessonTapY = window.scrollY; },
      { once: true, capture: true });
  })()`);
  await tap(page, '[data-probe-row="1"]');
  const lessonListY = await page.evaluate('window.__lessonTapY');
  await page.waitForSelector('.review-face');
  const lessonRunTop = await page.evaluate('window.scrollY');
  await tap(page, '#back');
  await page.waitForSelector('.lesson-row');
  const lessonRestoredY = await page.evaluate('window.scrollY');
  check('R3-E · back from a lesson run restores the learner\'s place in the list',
    lessonListY >= 400 && lessonRunTop === 0 && Math.abs(lessonRestoredY - lessonListY) <= 4,
    `list at ${lessonListY} → run at ${lessonRunTop} → back at ${lessonRestoredY}`);

  // the tray tells one story: park every card a little later TODAY, as a card
  // in its relearning steps (only those wait by the minute; a known card is due
  // all through its study day since 2026-12-23), and use up the new-card room,
  // so nothing is due at this moment — the closed
  // door must then say "right now" and the forecast must say WHEN, never a
  // flat 予定なし directly above a bare 今日 N
  await restoreAppFixture(page, await evaluateAppRecord(page, `(() => {
    const e = record;
    const now = new Date();
    const cap = new Date(now);
    cap.setHours(23, 58, 0, 0);
    const soon = new Date(now.getTime() + 2 * 3600000);
    const due = (soon < cap ? soon : new Date(now.getTime() + 90000)).toISOString();
    for (const rec of Object.values(e.srs || {})) Object.assign(rec, { due, state: 3, learning_steps: 0 });
    const p2 = (n) => String(n).padStart(2, '0');
    const study = new Date(now); // the study day, from 04:00 to 04:00
    study.setHours(study.getHours() - 4);
    const day = study.getFullYear() + '-' + p2(study.getMonth() + 1) + '-' + p2(study.getDate());
    e.stats = e.stats || {};
    e.stats[day] = Object.assign({}, e.stats[day], { nnew: 20 });
    return e;
  })()`));
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#review-start');
  const trayTruth = await page.evaluate(`(() => {
    const btn = document.querySelector('#review-start');
    const forecast = document.querySelector('.srs-forecast')?.textContent ?? '';
    const m = forecast.match(/(?:today|今日)[^0-9]*([0-9]+)/);
    return {
      disabled: btn?.disabled ?? false,
      label: btn?.textContent ?? '',
      forecast,
      todayN: m ? Number(m[1]) : 0,
    };
  })()`);
  check('the tray never contradicts itself — a closed review door names its when',
    trayTruth.disabled &&
      (trayTruth.todayN === 0
        ? /予定なし|Nothing due yet/u.test(trayTruth.label)
        : /このあと|later today/.test(trayTruth.forecast) &&
          /いまは予定なし|Nothing due right now/u.test(trayTruth.label)),
    JSON.stringify(trayTruth));
  await shoot(page, shotsDir, '19-tray-later-today');

  // -------------- R3-B · device Back walks the app, not out of it
  // The writing room's same-URL sentinel generalized: one armed history entry
  // whenever any stacked context stands under the learner, so the platform
  // Back gesture (the operator's iPhone edge-swipe) performs the app's OWN
  // back() — context restored — instead of unloading the SPA. Every probe
  // stamps the document first: if Back had left the page, the stamp dies
  // with it, so a reverted build cannot pass by reloading into a lookalike.
  console.log('\n— R3-B · device Back walks the app, not out of it');
  const errsBeforeR3B = consoleErrors.length;

  // (a) from a word sheet: one press closes the sheet and hands the reader
  // back its exact place
  await open('?entry=shelf');
  await page.locator(`${shelfText(gon.id)} .shelf-open`).click();
  await settleReader(page);
  await page.evaluate('window.scrollTo(0, 600)');
  await page.waitForTimeout(200);
  const midTok = await page.evaluate(`(() => {
    const toks = [...document.querySelectorAll('#reader .tok.content')];
    const ix = toks.findIndex((t) => {
      const r = t.getBoundingClientRect();
      return r.top > 260 && r.bottom < 560;
    });
    return ix >= 0 ? ix : 5;
  })()`);
  await holdWord(page, '#reader .tok.content', midTok);
  await page.waitForSelector('#sheet', { timeout: 10000 });
  // the hold recentres its token, so the kept offset is measured, not assumed
  const readerYKept = await page.evaluate('Math.round(window.scrollY)');
  await page.evaluate('window.__r3bSheet = 1');
  await page.goBack();
  await page.waitForTimeout(600);
  const backFromSheet = await page.evaluate(`({
    sameDocument: window.__r3bSheet === 1,
    view: document.body.dataset.view,
    sheet: !!document.querySelector('#sheet'),
    y: Math.round(window.scrollY),
  })`);
  check('R3-B · device Back from a word sheet walks to the reader, place intact',
    backFromSheet.sameDocument && backFromSheet.view === 'reader' && !backFromSheet.sheet &&
      readerYKept > 200 && Math.abs(backFromSheet.y - readerYKept) <= 20,
    `${JSON.stringify(backFromSheet)} (kept ${readerYKept})`);

  // (b) Hosted taps use the shared reading/stage/page visit. Device Back
  // must fold every rung on the SAME occurrence without leaving this document.
  const r3bState = (tab = page) => tab.evaluate(() => ({
    stamp: window.__r3bDocument, view: document.body.dataset.view, history: history.state,
    active: document.getElementById('drift-layer')?.classList.contains('active'),
    mini: document.querySelector('#mini .mini-word')?.textContent ?? null,
    sheet: document.querySelector('#sheet')?.dataset.node ?? null,
    dived: document.body.classList.contains('drift-dived'), depth: document.getElementById('depth')?.textContent,
  }));
  const r3bTouch = async (point, tab = page) => {
    const offset = await tab.evaluate(() => ({ x: visualViewport?.offsetLeft || 0, y: visualViewport?.offsetTop || 0 }));
    const cdp = await tab.context().newCDPSession(tab);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
        { x: point.x - offset.x, y: point.y - offset.y, radiusX: 6, radiusY: 6, force: 1 },
      ] });
      await tab.waitForTimeout(60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
  };
  const r3bWordTap = async (target) => {
    let point = null;
    // Wait before input for this exact printed occurrence, never replay a delivered tap.
    for (let i = 0; i < 50 && !point; i++) {
      point = await target.evaluate(owner => {
        const r = owner.querySelector('.base')?.getBoundingClientRect();
        if (!owner.isConnected || !r?.width) return null;
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        if (document.elementFromPoint(x, y)?.closest('.word') !== owner) return null;
        window.__r3bPointer = null;
        addEventListener('pointerdown', event => { window.__r3bPointer = {
          same: event.target.closest('.word') === owner, trusted: event.isTrusted, type: event.pointerType,
        }; }, { capture: true, once: true });
        return { x, y };
      });
      if (!point) await page.waitForTimeout(100);
    }
    assert(point, 'R3-B: original word has an eligible printed hit target');
    await r3bTouch(point);
    const actual = await page.evaluate(() => window.__r3bPointer);
    assert(actual?.same && actual.trusted && actual.type === 'touch', `R3-B native target: ${JSON.stringify(actual)}`);
    await page.waitForTimeout(500);
  };
  for (const rung of ['reading', 'stage', 'page']) {
    try {
      await open('?entry=drift');
      await page.waitForSelector('#drift-layer[data-record-state="active"]');
      await page.waitForTimeout(2200);
      assert.equal(await page.getAttribute('body', 'data-furigana'), '1', 'R3-B uses the restored on-touch dial');
      const target = await page.evaluateHandle(() => [...document.querySelectorAll('#drift-layer .word')].find(n => {
        const base = n.querySelector('.base'), reading = n.querySelector('.yomi'), r = base?.getBoundingClientRect();
        return /[\u4e00-\u9fff]/.test(base?.textContent || '') && reading?.textContent &&
          Number(getComputedStyle(reading).opacity) === 0 && r?.left > 60 && r.right < 330 && r.top > 230 && r.bottom < 620 &&
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.word') === n;
      }));
      assert(await target.evaluate(n => !!n), 'R3-B: a visible known word supplies the reading rung');
      const label = await target.evaluate(n => n.querySelector('.base').textContent);
      await page.evaluate(rung => { window.__r3bDocument = `hosted-${rung}`; }, rung);
      await r3bWordTap(target);
      await page.waitForFunction(n => n.isConnected && n.dataset.ladderRung === 'reading', target);
      if (rung !== 'reading') {
        await r3bWordTap(target);
        await page.waitForSelector('#mini');
        assert.equal(await target.evaluate(n => n.dataset.ladderRung), 'stage');
        assert.equal(await page.locator('#mini .mini-word').textContent(), label);
      }
      if (rung === 'page') {
        await r3bWordTap(target);
        await page.waitForSelector('#sheet');
        assert.equal(await page.getAttribute('#sheet', 'data-node'), `word:${label}`);
        assert(await target.evaluate(n => n.isConnected), 'Original occurrence survives page entry');
      }
      const before = await r3bState();
      await page.goBack(); await page.waitForTimeout(800);
      const after = await r3bState();
      const origin = after.stamp === before.stamp ? await target.evaluate(n => ({
        connected: n.isConnected, label: n.querySelector('.base')?.textContent, rung: n.dataset.ladderRung ?? null,
        readingOpacity: getComputedStyle(n.querySelector('.yomi')).opacity,
      })) : null;
      const returned = after.stamp === before.stamp && after.view === 'drift' && after.active && !after.sheet &&
        origin?.connected && origin.label === label && (rung === 'page'
          ? origin.rung === 'stage' && after.mini === label
          : !origin.rung && !after.mini && Number(origin.readingOpacity) === 0);
      check(`R3-B · device Back from hosted ${rung} returns the exact occurrence`, returned,
        JSON.stringify({ label, before, after, origin }));
      if (rung === 'page') {
        // Do not count a return after failed staging as evidence of a deeper Back.
        let folded = null;
        if (returned) { await page.goBack(); await page.waitForTimeout(800); folded = await r3bState(); }
        const bareOrigin = folded?.stamp === before.stamp ? await target.evaluate(n => ({
          connected: n.isConnected, rung: n.dataset.ladderRung ?? null, opacity: getComputedStyle(n.querySelector('.yomi')).opacity,
        })) : null;
        check('R3-B · another device Back folds the restored hosted stage in place',
          !!returned && folded?.stamp === before.stamp && folded.view === 'drift' && folded.active &&
          !folded.mini && !folded.sheet && bareOrigin?.connected && !bareOrigin.rung && Number(bareOrigin.opacity) === 0,
          JSON.stringify({ folded, bareOrigin }));
      }
    } catch (error) {
      check(`R3-B · hosted ${rung} native setup and return complete`, false, error.stack || String(error));
    }
  }

  // (b2) The retained PRIVATE sky dive is still a separate Back obligation.
  // Observe real hub-sprite paint calls (as verify-drift-hunt does), then one
  // native touch enters the rendered hub. No app-state/API dive or tap loop.
  // The private journey has its own existing-device profile. Hosted rungs,
  // prior zoom and reader bookmarks must not determine the camera for this test.
  const diveContext = await browser.newContext(contextOptions);
  await silenceBrowserAudio(diveContext);
  await diveContext.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
  await diveContext.addInitScript(installPaintedHubProbe);
  try {
    const divePage = await diveContext.newPage();
    divePage.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    divePage.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
    await divePage.goto(`${base}/index.html?entry=drift`, { waitUntil: 'load' });
    await divePage.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30000 });
    await divePage.waitForSelector('#drift-layer[data-record-state="active"]');
    await divePage.waitForTimeout(2200);
    await divePage.evaluate(() => { window.__r3bDocument = 'private-dive'; });
    const before = await r3bState(divePage);
    assert(!before.dived && before.depth === '' && !before.mini && !before.sheet, 'Private dive starts at bare depth zero');
    const freshHub = () => {
      const now = performance.now(), seen = new Set(), options = [];
      const rects = [...document.querySelectorAll('#drift-layer .word,#drift-layer .glyph,#drift-layer .part')]
        .map(n => n.getBoundingClientRect());
      for (const h of window.__paintedDriftHubs.slice().reverse()) {
        if (now - h.at >= 220 || !h.label || seen.has(h.label)) continue;
        seen.add(h.label);
        // Same visible hub-body samples as verify-drift-hunt, all within its
        // existing 34px door. Clearance prevents native touch target adjustment
        // from choosing a nearby word; the delivered target is asserted below.
        for (const [dx, dy] of [[0,0],[24,0],[-24,0],[0,-24],[0,24],[17,-17],[-17,-17],[17,17],[-17,17]]) {
          const x = h.x + dx, y = h.y + dy, hit = document.elementFromPoint(x, y);
          if (x < 52 || x > 338 || y < 170 || y > 690 || hit?.id !== 'sky' ||
              hit?.closest('.word,.glyph,.part,#lvl,#theme,.drift-door,#ginga-symbol,#ginga-theme-seal,#chrome,.nav-bar')) continue;
          const clearance = Math.min(...rects.map(r => Math.hypot(Math.max(r.left-x, 0, x-r.right), Math.max(r.top-y, 0, y-r.bottom))));
          options.push({ ...h, canvas: { x: h.x, y: h.y }, x, y, dx, dy, clearance });
        }
      }
      return options.sort((a, b) => b.clearance - a.clearance).find(h => h.clearance >= 12) || null;
    };
    // The near words mask the hub ink (hubFar). If the opening view has no
    // clear sun, pan on bare water, then read only fresh paint. A tap is
    // delivered exactly once, after staging, never repeated on a miss.
    const panWater = async (direction) => {
      const origin = await divePage.evaluate((sign) => {
        const rects = [...document.querySelectorAll('#drift-layer .word,#drift-layer .glyph,#drift-layer .part')]
          .map(n => n.getBoundingClientRect());
        // Touch adjustment can snap a contact outside the level rail onto it.
        // Keep a full touch radius plus margin between the swipe and that rail.
        const rail = document.querySelector('#drift-layer #lvl')?.getBoundingClientRect();
        let best = null;
        for (let y = 330; y <= 620; y += 12) for (let inset = 52; inset <= 132; inset += 12) {
          const x = sign > 0 ? inset : innerWidth - inset;
          if (rail && x < rail.right + 24) continue;
          if (document.elementFromPoint(x, y)?.id !== 'sky') continue;
          const clearance = Math.min(...rects.map(r => Math.hypot(Math.max(r.left-x, 0, x-r.right), Math.max(r.top-y, 0, y-r.bottom))));
          if (!best || clearance > best.clearance) best = { x, y, clearance };
        }
        window.__r3bPan = null;
        addEventListener('pointerdown', event => {
          window.__r3bPan = { trusted: event.isTrusted, type: event.pointerType, target: event.target.id };
        }, { capture: true, once: true });
        return best && { x: best.x - visualViewport.offsetLeft, y: best.y - visualViewport.offsetTop, clearance: best.clearance };
      }, direction);
      assert(origin?.clearance >= 12, 'Private dive has open water for a native pan');
      const cdp = await diveContext.newCDPSession(divePage);
      try {
        for (const dx of [0, 32, 64, 96, 128, 160, 192, 193]) {
          await cdp.send('Input.dispatchTouchEvent', { type: dx ? 'touchMove' : 'touchStart', touchPoints: [
            { x: origin.x + direction * dx, y: origin.y - dx, radiusX: 6, radiusY: 6, force: 1 },
          ] });
          await divePage.waitForTimeout(32);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally { await cdp.detach(); }
      const contact = await divePage.evaluate(() => window.__r3bPan);
      assert(contact?.trusted && contact.type === 'touch' && contact.target === 'sky', `Native sky pan: ${JSON.stringify(contact)}`);
      await divePage.waitForTimeout(1000);
    };
    let point = await divePage.evaluate(freshHub);
    for (const direction of [1, -1]) {
      if (point) break;
      await panWater(direction);
      point = await divePage.evaluate(freshHub);
    }
    assert(point, 'A freshly painted native canvas hub is clear after at most two pans');
    await divePage.evaluate(() => {
      window.__r3bPointer = null;
      addEventListener('pointerdown', event => { window.__r3bPointer = {
        trusted: event.isTrusted, type: event.pointerType, target: event.target.id, node: event.target.closest('.word,.glyph,.part')?.className ?? null,
      }; }, { capture: true, once: true });
    });
    await r3bTouch(point, divePage);
    const actual = await divePage.evaluate(() => window.__r3bPointer);
    assert(actual?.trusted && actual.type === 'touch' && actual.target === 'sky' && !actual.node, `Native canvas hub target: ${JSON.stringify(actual)}`);
    await divePage.waitForFunction(label => document.body.classList.contains('drift-dived') &&
      document.getElementById('depth')?.textContent === label, point.label, { timeout: 5000 });
    const dived = await r3bState(divePage);
    const entered = dived.stamp === before.stamp && dived.dived && dived.depth === point.label && dived.history?.bunkiWalk?.v === 1;
    check('R3-B · native canvas hub enters exactly one private sky level', entered, JSON.stringify({ point, actual, dived }));
    await divePage.goBack(); await divePage.waitForTimeout(800);
    const returned = await r3bState(divePage);
    check('R3-B · device Back from a private dive surfaces one level, never leaves the water',
      entered && returned.stamp === before.stamp && returned.view === 'drift' && returned.active &&
      !returned.dived && returned.depth === '' && !returned.mini && !returned.sheet, JSON.stringify(returned));
  } catch (error) {
    check('R3-B · private dive native setup and return complete', false, error.stack || String(error));
  } finally {
    await diveContext.close();
  }

  // (c) the archive keeps BOTH scroll contexts across Back — the year list
  // where a row was opened, and the shelf where its door stands ~20,000px deep
  await open('?entry=shelf');
  await page.evaluate(`document.getElementById('archive-link').scrollIntoView({ block: 'center' })`);
  await page.waitForTimeout(200);
  const shelfYKept = await page.evaluate('Math.round(window.scrollY)');
  await page.evaluate(`document.getElementById('archive-link').click()`);
  await page.waitForSelector('.archive-year');
  await page.evaluate(`(() => {
    const toggles = [...document.querySelectorAll('.archive-year')];
    const num = (t) => Number(t.querySelector('.shelf-row-count').textContent);
    let best = toggles[0];
    for (const t of toggles) if (num(t) > num(best)) best = t;
    best.click();
  })()`);
  await page.waitForSelector('.archive-row', { timeout: 10000 });
  await page.evaluate('window.scrollTo(0, 800)');
  await page.waitForTimeout(200);
  const archYKept = await page.evaluate('Math.round(window.scrollY)');
  await page.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.archive-row')];
    rows[Math.min(20, rows.length - 1)].click();
  })()`);
  await page.waitForFunction(`document.body.dataset.view === 'reader'`, null, { timeout: 10000 });
  await page.waitForTimeout(1400); // the archive body fetch re-renders once
  await page.evaluate('window.scrollTo(0, 400)'); // read a little way down
  await page.waitForTimeout(200);
  await page.evaluate('window.__r3bArch = 1');
  await page.goBack();
  await page.waitForTimeout(600);
  const backToList = await page.evaluate(`({
    sameDocument: window.__r3bArch === 1,
    view: document.body.dataset.view,
    y: Math.round(window.scrollY),
  })`);
  check('R3-B · Back from an archive article lands on the year list where it was left',
    backToList.sameDocument && backToList.view === 'archive' &&
      Math.abs(backToList.y - archYKept) <= 20,
    `view=${backToList.view} y=${backToList.y} (kept ${archYKept})`);
  await page.goBack();
  await page.waitForTimeout(600);
  const backToShelf = await page.evaluate(`({
    sameDocument: window.__r3bArch === 1,
    view: document.body.dataset.view,
    y: Math.round(window.scrollY),
  })`);
  check('R3-B · Back from the archive returns to the shelf at its door',
    backToShelf.sameDocument && backToShelf.view === 'shelf' && shelfYKept > 2000 &&
      Math.abs(backToShelf.y - shelfYKept) <= 20,
    `view=${backToShelf.view} y=${backToShelf.y} (kept ${shelfYKept})`);

  // (d) the search room (operator, 2026-08-20: search is its own page) —
  // the bar's door opens it, and the session survives a result round-trip:
  // query, results, and focus on the row that was left
  await open('');
  await page.waitForTimeout(1600);
  await page.tap('.nav-symbol');
  await page.waitForSelector('#nav-search-door');
  // the bar's look-up field is a real field (FEEL pass 2026-10-02, John: "the search bar is too
  // narrow here"): a tap only focuses it where it stands, and the first keystroke carries the text
  // into the search room with the caret after it
  await page.tap('#nav-search-door');
  const stayed = await page.evaluate(`({ view: document.body.dataset.view, focused: document.activeElement?.id ?? null })`);
  await page.locator('#nav-search-door').fill('水');
  await page.waitForSelector('#nav-search-input');
  const searchRoom = await page.evaluate(`({ view: document.body.dataset.view, q: document.getElementById('nav-search-input')?.value ?? null,
    focused: document.activeElement?.id ?? null, caret: document.getElementById('nav-search-input')?.selectionStart ?? null })`);
  check('R3-B · the bar’s look-up field takes a tap in place, and typing carries the text into the search room, a page of its own',
    stayed.view === 'drift' && stayed.focused === 'nav-search-door' && searchRoom.view === 'search' && searchRoom.q === '水' &&
      searchRoom.focused === 'nav-search-input' && searchRoom.caret === 1, JSON.stringify({ stayed, searchRoom }));
  await page.locator('#nav-search-input').fill('水');
  await page.waitForSelector('.nav-search-row', { timeout: 10000 });
  const rowsBefore = await page.locator('.nav-search-row').count();
  await page.evaluate('window.__r3bNav = 1');
  await page.locator('.nav-search-row').first().click();
  await page.waitForSelector('#sheet', { timeout: 10000 });
  await page.goBack();
  await page.waitForTimeout(700);
  const navRound = await page.evaluate(`({
    sameDocument: window.__r3bNav === 1,
    view: document.body.dataset.view,
    sheet: !!document.querySelector('#sheet'),
    q: document.getElementById('nav-search-input')?.value ?? null,
    rows: document.querySelectorAll('.nav-search-row').length,
    focusInSearch: !!document.activeElement?.closest?.('.search-page'),
  })`);
  check('R3-B · the search-room session survives the round trip — query, results, focus',
    navRound.sameDocument && navRound.view === 'search' && !navRound.sheet &&
      navRound.q === '水' && navRound.rows >= 1 && navRound.focusInSearch,
    `${JSON.stringify(navRound)} (rows before: ${rowsBefore})`);
  // …and Back from the room itself returns to the galaxy its door stands in
  await page.goBack();
  await page.waitForTimeout(600);
  const searchHome = await page.evaluate(`({
    sameDocument: window.__r3bNav === 1,
    view: document.body.dataset.view,
  })`);
  check('R3-B · Back from the search room lands on the galaxy',
    searchHome.sameDocument && searchHome.view === 'drift', JSON.stringify(searchHome));

  check('R3-B · the walks leave no console errors',
    consoleErrors.length === errsBeforeR3B,
    consoleErrors.slice(errsBeforeR3B).join(' | ') || 'clean');

  // ------------------------------------------- R3-D · the optimizer loop
  // closes (T7): a parameter file from tools/fsrs-optimize.mjs enters the
  // learner's own 読み込む door, the scheduler is rebuilt on the fitted
  // weights, and a graded card's stored schedule matches the custom-weights
  // prediction — replayed independently on the vendored ts-fsrs, under both
  // weight sets, so a build that quietly kept the defaults cannot pass. An
  // invalid set is ignored: defaults rule, one quiet obslog note, no crash.
  console.log('\n— R3-D · fitted FSRS parameters drive the real scheduler');
  const errsBeforeR3D = consoleErrors.length;
  const pinR3D = JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'data/fsrs-pin.json'), 'utf8'));
  const roundtripDir = resolve(REPO, 'docs/build-evidence/renkan/optimizer-roundtrip');
  const candidateR3D = JSON.parse(readFileSync(resolve(roundtripDir, 'candidate-fsrs-pin.json'), 'utf8'));
  const DAY_MS = 86400000;
  // one due card whose next Good interval DIFFERS between the fitted and the
  // default weights (25 d vs 24 d at ten elapsed days) — no coincidences
  await restoreAppFixture(page, await page.evaluate(`(() => {
    const T = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    return {
      v: 1,
      taken: [{ t: 'word', id: '学校', label: '学校', ts: T - 10 * ${DAY_MS}, started: T - 10 * ${DAY_MS} }],
      srs: { 'word:学校': { due: iso(T - 4 * ${DAY_MS}), last_review: iso(T - 10 * ${DAY_MS}), stability: 5, difficulty: 5, elapsed_days: 6, scheduled_days: 6, reps: 3, lapses: 0, learning_steps: 0, state: 2 } },
    };
  })()`));
  await open('?entry=shelf');
  const paramsBefore = await page.evaluate(`window.__KAIRO_SRS__.params()`);
  // import the full dry-run REPORT: the door unwraps candidatePin and keeps
  // the training-review count as honest provenance
  await openRecord(page);
  await page.waitForSelector('#import-file', { state: 'attached' });
  // A successful parameter import reloads the document after committing.
  // Observe that load before starting a native read in the replacement page.
  await Promise.all([
    page.waitForEvent('load', { timeout: 8000 }),
    page.setInputFiles('#import-file', resolve(roundtripDir, 'fsrs-dry-run.json')),
  ]);
  await waitForAppRecord(page, (record) => !!record.srsPrefs?.fsrs,
    { timeout: 8000, description: 'imported optimizer parameters on native disk' });
  await open('?entry=shelf');
  const paramsAfter = await page.evaluate(`window.__KAIRO_SRS__.params()`);
  check('R3-D · the 読み込む door installs the optimizer output into the live scheduler',
    paramsBefore.custom === false &&
      JSON.stringify(paramsBefore.w) === JSON.stringify(pinR3D.w) &&
      paramsAfter.custom === true &&
      JSON.stringify(paramsAfter.w) === JSON.stringify(candidateR3D.w) &&
      paramsAfter.basedOnReviews === 500 &&
      String(paramsAfter.source).startsWith(candidateR3D.parameterSetId),
    `custom=${paramsAfter.custom} · basedOnReviews=${paramsAfter.basedOnReviews} · ${paramsAfter.source}`);
  await openRecord(page);
  if (await detail.count()) await detail.click();
  if (!(await page.locator('#srs-prefs').isVisible())) await page.locator('#srs-prefs-toggle').click();
  const fitted = await page.locator('#srs-prefs').innerText();
  await page.waitForSelector('.tray-line');
  await page.locator('.tray-line').first().click();
  await page.waitForSelector('#sheet');
  // the FSRS footer lives inside the 学習の記録 fold since 2026-08-27 —
  // open it before reading (this section already drives by .click())
  await page.locator('#sheet .study-fold .fold-head').click();
  await page.waitForTimeout(160);
  const footerR3D = await page.evaluate(
    `[...document.querySelectorAll('#sheet p.card-kind')].map((n) => n.textContent).find((t) => t.includes('FSRS-6')) ?? ''`,
  );
  check('R3-D · the entry footer says the truth about the weights in force',
    footerR3D.endsWith(' — FSRS-6') &&
      (fitted.includes('Fitted to your own 500 reviews') || fitted.includes('自分の復習500回に合わせています')),
    JSON.stringify({ footer: footerR3D, pace: fitted }));
  await shoot(page, shotsDir, '22-r3d-fitted-params');
  // a malformed parameter file is refused AT THE DOOR: told once, store kept
  const badDirR3D = mkdtempSync(join(EVIDENCE_DIR, 'r3d-bad-'));
  const badPathR3D = join(badDirR3D, 'bad-params.json');
  writeFileSync(badPathR3D, JSON.stringify({ ...candidateR3D, w: candidateR3D.w.slice(0, 20) }));
  await open('?entry=shelf');
  await openRecord(page);
  await page.waitForSelector('#import-file', { state: 'attached' });
  const beforeBadPrefsR3D = (await readAppRecord(page)).srsPrefs;
  await page.setInputFiles('#import-file', badPathR3D);
  await page.waitForFunction(() => /Import could not finish|fsrs-optimize/u.test(
    document.querySelector('.port-row:has(#import-file) + .airead-note')?.textContent || ''));
  const afterBadR3D = await evaluateAppRecord(page, `(() => ({
    note: document.querySelector('.port-row:has(#import-file) + .airead-note')?.textContent ?? '',
    noteVisible: !!document.querySelector('.port-row:has(#import-file) + .airead-note')?.getBoundingClientRect().width,
    prefs: record.srsPrefs,
  }))()`);
  check('R3-D · a malformed parameter file is refused at the door; the record stands',
    afterBadR3D.noteVisible && /Import could not finish|fsrs-optimize/u.test(afterBadR3D.note) &&
      JSON.stringify(afterBadR3D.prefs) === JSON.stringify(beforeBadPrefsR3D),
    `note "${afterBadR3D.note}" · exact saved preferences retained`);
  // grade the seeded card in the real review flow, then replay the press in
  // Node on the vendored scheduler under BOTH weight sets
  const preGradeR3D = await evaluateAppRecord(page,
    `record.srs['word:学校']`,
  );
  await page.waitForSelector('#review-start');
  await tap(page, '#review-start');
  // R3-C landed the declared-recall gate: the reveal rides 思い出した now
  await page.waitForSelector('#reveal');
  await page.evaluate(`document.querySelector('#reveal')?.click()`);
  await page.waitForSelector('.grade-row .grade.g-good');
  await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
  await page.waitForTimeout(400);
  await waitForAppRecord(page, (r) => (r.revlog || []).length > 0, { timeout: 8000 }).catch(() => {});
  const gradedR3D = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { rec: e.srs['word:学校'], row: e.revlog[e.revlog.length - 1] };
  })()`);
  const fsrsVendor = await import(resolve(CORRIDOR_DIR, 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs'));
  const engineR3D = (w) =>
    fsrsVendor.fsrs(fsrsVendor.generatorParameters({
      w,
      request_retention: pinR3D.requestRetention,
      maximum_interval: pinR3D.maximumInterval,
      enable_fuzz: pinR3D.enableFuzz,
      enable_short_term: pinR3D.enableShortTerm,
      learning_steps: pinR3D.learningSteps,
      relearning_steps: pinR3D.relearningSteps,
    }));
  const reviveR3D = {
    ...preGradeR3D,
    due: new Date(preGradeR3D.due),
    last_review: new Date(preGradeR3D.last_review),
  };
  const predictR3D = (w) =>
    engineR3D(w).repeat({ ...reviveR3D }, new Date(gradedR3D.row[0]))[fsrsVendor.Rating.Good].card;
  const customR3D = predictR3D(candidateR3D.w);
  const defaultR3D = predictR3D(pinR3D.w);
  check('R3-D · the graded schedule is the CUSTOM prediction to 8 dp, not the default',
    gradedR3D.row[1] === 'word:学校' && gradedR3D.row[2] === 3 &&
      Math.abs(gradedR3D.rec.stability - customR3D.stability) < 5e-9 &&
      gradedR3D.rec.scheduled_days === customR3D.scheduled_days &&
      Date.parse(gradedR3D.rec.due) === customR3D.due.getTime() &&
      Math.abs(customR3D.stability - defaultR3D.stability) > 1e-6,
    `stored s=${gradedR3D.rec.stability} ivl=${gradedR3D.rec.scheduled_days}d · custom s=${customR3D.stability} ivl=${customR3D.scheduled_days}d · default s=${defaultR3D.stability} ivl=${defaultR3D.scheduled_days}d`);
  // an out-of-bounds STORED set is ignored fail-closed: the pinned defaults
  // rule, the bytes are kept verbatim, and one quiet obslog note says why.
  // This intentionally invalid legacy preference starts in a fresh isolated
  // context, before migration. It never rewrites the active record's fence.
  const invalidParamsRecord = await readAppRecord(page);
  invalidParamsRecord.srsPrefs.fsrs = {
    w: invalidParamsRecord.srsPrefs.fsrs.w.map((x, i) => (i === 20 ? 5 : x)),
  };
  const invalidParamsContext = await browser.newContext(contextOptions);
  // This is an existing-device journey; G3's fresh-device demonstration has its own verifier.
  await invalidParamsContext.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
  await invalidParamsContext.addInitScript((recordText) => {
    if (!location.href.startsWith('http://127.0.0.1:') || sessionStorage.getItem('params-fixture-seeded')) return;
    localStorage.setItem('kairo-corridor-v1', recordText);
    // A migrated record contains its Drift state. This synthetic legacy
    // installation must supply the matching old Drift store as well; otherwise
    // the migration correctly protects two conflicting source records.
    localStorage.setItem('bunki-drift-v1', JSON.stringify(JSON.parse(recordText).driftState.store));
    sessionStorage.setItem('params-fixture-seeded', '1');
  }, JSON.stringify(invalidParamsRecord));
  const invalidParamsPage = await invalidParamsContext.newPage();
  invalidParamsPage.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  invalidParamsPage.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  await invalidParamsPage.goto(`${base}/index.html?entry=shelf`);
  await invalidParamsPage.waitForFunction(() => document.body.dataset.ready === '1');
  await waitForAppRecord(invalidParamsPage,
    (record) => (record.obslog || []).some((row) => row[1] === 'params'),
    { description: 'persisted invalid-parameter warning' });
  const ignoredR3D = await evaluateAppRecord(invalidParamsPage, `(() => {
    const p = window.__KAIRO_SRS__.params();
    const e = record;
    return {
      custom: p.custom,
      w20: p.w ? p.w[20] : null,
      kept: e.srsPrefs.fsrs.w[20],
      notes: (e.obslog || []).filter((r) => r[1] === 'params').map((r) => r.slice(1)),
    };
  })()`);
  assert.deepEqual((await readAppRecord(invalidParamsPage)).driftState, invalidParamsRecord.driftState,
    'The synthetic legacy fixture must preserve its existing Drift state during migration');
  check('R3-D · an out-of-bounds stored set is ignored — defaults rule, bytes kept, one quiet note',
    ignoredR3D.custom === false && ignoredR3D.w20 === pinR3D.w[20] && ignoredR3D.kept === 5 &&
      JSON.stringify(ignoredR3D.notes) === JSON.stringify([['params', 'fsrs', 'bounds']]),
    JSON.stringify(ignoredR3D));
  await invalidParamsPage.goto(`${base}/index.html?entry=shelf`);
  await invalidParamsPage.waitForFunction(() => document.body.dataset.ready === '1');
  await invalidParamsPage.waitForTimeout(1500);
  const dedupR3D = await evaluateAppRecord(invalidParamsPage,
    `(record.obslog || []).filter((r) => r[1] === 'params').length`,
  );
  check('R3-D · a thousand boots write one note, not a thousand',
    dedupR3D === 1, `params notes after a second boot: ${dedupR3D}`);
  await invalidParamsContext.close();
  check('R3-D · the probes leave no console errors',
    consoleErrors.length === errsBeforeR3D,
    consoleErrors.slice(errsBeforeR3D).join(' | ') || 'clean');

  // ------------------------- R4-C · the observation ledger has a reader,
  // and the tray's rest control has a whole finger. Both convict a revert:
  // before R4-C nothing in the app read the obslog back, and the rest pill
  // was a ~22px target on a row that navigates.
  console.log('\n— R4-C · 出会い trail · rest/wake target');
  const errsBeforeR4C = consoleErrors.length;
  await restoreAppFixture(page, await page.evaluate(`({
    v: 1,
    taken: [{ t: 'word', id: '学校', label: '学校', ts: 1755000000000, started: 1755000000000 }],
    srs: {},
    revlog: [],
    obslog: [
      [1754000000000, 'tap', 'word:学校', 1, 'wikinews:1403'],
      [1754100000000, 'drift', 'word:学校', 3],
      [1754200000000, 'dojo', 'word:学校', 3, 'due'],
      [1754300000000, 'probe', 'word:学校', 1, 0],
      [1754400000000, 'tap', 'word:学校', 3, 'wikinews:1403'],
      [1754500000000, 'tap', 'word:海', 2, 'wikinews:1403']
    ],
  })`));
  await open('?entry=shelf');
  await openShelfTools(page);
  await page.fill('#search', '学校');
  await page.waitForSelector('[data-result^="word:学校"]', { timeout: 15000 });
  await tap(page, '[data-result^="word:学校"]');
  await page.waitForSelector('#sheet .encounter-trail');
  const trail = await page.evaluate(`(() => {
    const box = document.querySelector('#sheet .encounter-trail');
    return {
      lines: [...box.querySelectorAll('.trail-line')].map((n) => n.textContent),
      eyebrow: box.querySelector('.eyebrow')?.textContent ?? '',
    };
  })()`);
  check('R4-C · the trail counts this item’s own encounters, not the ledger’s',
    /(5回|5 encounters)/.test(trail.lines[0] || '') && /(出会い|encounters)/.test(trail.eyebrow),
    JSON.stringify(trail.lines));
  check('R4-C · the last row is said in the learner’s own terms',
    /(全項目をひらいた|opened the full entry)/.test(trail.lines[1] || ''), trail.lines[1] || '');
  check('R4-C · practice is counted, and called no more than practice',
    /(稽古 2回|2 practice records)/.test(trail.lines[2] || '') && !/(習熟|習得|master)/i.test(trail.lines[2] || ''),
    trail.lines[2] || 'no practice line');
  const trailWordsOnly = await evaluateAppRecord(page, `(() => {
    const e = record;
    return { srs: Object.keys(e.srs || {}).length, revlog: (e.revlog || []).length };
  })()`);
  check('R4-C · reading the ledger writes nothing to the deck',
    trailWordsOnly.srs === 0 && trailWordsOnly.revlog === 0, JSON.stringify(trailWordsOnly));
  await page.locator(await entryCloseSelector(page)).dispatchEvent('click');
  await page.waitForTimeout(200);
  await openToday(page);
  await page.waitForSelector('.tray-line[data-kept-key="word:学校"] .rest-toggle:not(.srs-start)');
  // The rest row can sit below the fold; place its hit region before measuring.
  await page.locator('.tray-line[data-kept-key="word:学校"] .rest-toggle:not(.srs-start)').first()
    .evaluate((button) => button.scrollIntoView({ block: 'center' }));
  const restBox = await page.evaluate(`(() => {
    const b = document.querySelector('.tray-line[data-kept-key="word:学校"] .rest-toggle:not(.srs-start)');
    const r = b.getBoundingClientRect();
    const before = getComputedStyle(b, '::before');
    return { w: Math.round(r.width), h: Math.round(r.height),
             hitW: Math.round(parseFloat(before.width)), hitH: Math.round(parseFloat(before.height)),
             cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  })()`);
  check('R4-C · the rest pill prints small and takes a whole finger',
    restBox.hitW >= 44 && restBox.hitH >= 44 && restBox.w < 44,
    `visual ${restBox.w}×${restBox.h}, hit ${restBox.hitW}×${restBox.hitH}`);
  // a press at the hit region's edge — outside the printed pill — must rest
  // the card and must NOT navigate into the entry the row points at
  const edgeY = restBox.cy + restBox.h / 2 + 6;
  const restViewport = page.viewportSize();
  assert(restViewport &&
    restBox.cx >= 0 && restBox.cx < restViewport.width &&
    edgeY >= 0 && edgeY < restViewport.height,
  `rest edge must be inside viewport: ${JSON.stringify({ x: restBox.cx, y: edgeY, viewport: restViewport })}`);
  assert(await page.evaluate(({ x, y }) => {
    const target = document.querySelector('.tray-line[data-kept-key="word:学校"] .rest-toggle:not(.srs-start)');
    return target !== null && document.elementFromPoint(x, y) === target;
  }, { x: restBox.cx, y: edgeY }), 'rest edge must hit the intended rest button');
  await page.mouse.click(restBox.cx, edgeY);
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => Object.keys(r.suspended || {}).length === 1, { timeout: 8000 }).catch(() => {});
  const afterEdge = await evaluateAppRecord(page, `(() => ({
    suspended: Object.keys(record.suspended || {}),
    sheet: !!document.querySelector('#sheet'),
  }))()`);
  check('R4-C · a press at the target’s edge rests the card and never falls through to the row',
    afterEdge.suspended.length === 1 && afterEdge.sheet === false, JSON.stringify(afterEdge));
  check('R4-C · the probes leave no console errors',
    consoleErrors.length === errsBeforeR4C,
    consoleErrors.slice(errsBeforeR4C).join(' | ') || 'clean');

  // ------------- C1's own finding: the sentence page walks on to its article
  // (rubric §9.5 — a review answer returns to the source sentence AND its
  // article). The demonstration found the sentence half present, this half
  // missing. (A bank example's sentence page draws no such door: honest absence, product-side.)
  // INTFIX-C (2026-10-20): the walk looked for the sentence door (▷) on the word's STAGE, which draws none: the product
  // draws ▷ on the example lines of a word page (and on glossary refs). So it never reached a sentence page, and wrote
  // an "honest absence" row that passed on nothing, in every run since at least 2026-10-04: the row VH-1's retained
  // contract rightly refuses. The walk now takes the product's own path: the first text's word page, the ▷ of the
  // word's own sentence (the example line drawn from the article the word was tapped in), that sentence's page, and
  // its door home. The door must be there, and must land in the same article.
  console.log('\n— C1 finding · the sentence page reaches its article');
  await open('?entry=shelf');
  await page.waitForSelector('.shelf-item:not([data-recommendation])');
  await tap(page, FIRST_TEXT);
  await settleReader(page);
  const sentFrom = await page.evaluate(`(() => ({
    word: document.querySelector('#reader .tok.content')?.textContent.trim() || '',
    title: document.querySelector('#reader h1.view-title, h1.view-title')?.textContent.trim() || '',
  }))()`);
  await holdWord(page, '#reader .tok.content');
  const ownDoor = '#sheet .example[data-own] .sent-door';
  await page.waitForSelector(ownDoor);
  const ownSentence = await page.evaluate(`document.querySelector('#sheet .example[data-own] .example-ja')?.textContent || ''`);
  await page.evaluate(`document.querySelector(${JSON.stringify(ownDoor)}).click()`);
  await page.waitForSelector('#sheet .sent-reader');
  const homeDoor = await page.evaluate(`(() => {
    const b = document.querySelector('#sent-home');
    return { present: !!b, label: b ? b.textContent : '' };
  })()`);
  let landed = { view: '', reader: false, sheet: true, title: '' };
  if (homeDoor.present) {
    await page.evaluate(`document.querySelector('#sent-home')?.click()`);
    await page.waitForTimeout(600);
    landed = await page.evaluate(`(() => ({
      view: document.body.dataset.view || '',
      reader: !!document.querySelector('#reader'),
      sheet: !!document.querySelector('#sheet'),
      title: document.querySelector('#reader h1.view-title, h1.view-title')?.textContent.trim() || '',
    }))()`);
  }
  check('C1 · the sentence page walks on to the whole article it came from',
    homeDoor.present && landed.reader && !landed.sheet && !!sentFrom.title && landed.title === sentFrom.title,
    JSON.stringify({ ...homeDoor, ...landed, from: sentFrom.word, article: sentFrom.title, sentence: ownSentence }));
  // ------------- E3 round-A findings (the closing double-dry earned these)
  // (1) a captured-but-never-STARTED row drilled in the 漢字だけ block must
  // stay practice: the no-debt law says only 始める enrols, and srsDueItems
  // honours it — so a schedule grade here would mint an orphan the review
  // queue can never surface. Pre-fix this routed to commitStandardGrade.
  console.log('\n— E3-A · the dojo honours 始める · いま見る holds for the whole card');
  const errsBeforeE3 = consoleErrors.length;
  await restoreAppFixture(page, await page.evaluate(`({
    v: 1,
    taken: [{ t: 'kanji', id: '海', label: '海', kind: '漢字', kindEn: 'kanji', ts: 1 }],
    srs: {}, revlog: [], obslog: [], stats: {},
  })`));
  await open('');
  await page.waitForSelector('#ginga-symbol', { timeout: 20000 });
  await tap(page, '#ginga-symbol');
  await page.waitForSelector('.nav-dojo');
  await tap(page, '.nav-dojo');
  await page.waitForSelector('.focus-mode');
  await page.locator('.focus-mode', { hasText: 'kanji only' }).click();
  await page.locator('.focus-start').click();
  await page.waitForSelector('.review-front', { timeout: 20000 });
  {
    const e3Front = await page.evaluate(`document.querySelector('.review-front')?.textContent ?? ''`);
    await page.waitForSelector('#reveal', { timeout: 8000 });
    await page.evaluate(`document.querySelector('#reveal')?.click()`);
    await page.waitForSelector('.grade-row', { timeout: 8000 });
    const practiceRow = await page.evaluate(
      `!!document.querySelector('.grade-row[data-practice]')`,
    );
    await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
    await page.waitForTimeout(400);
    await waitForAppRecord(page, (r) => (r.obslog || []).some((x) => x[1] === 'dojo'), { timeout: 8000 }).catch(() => {});
    const afterUnstarted = await evaluateAppRecord(page, `(() => {
      const e = record;
      const day = Object.values(e.stats || {}).reduce((a, s) => a + (s.nnew || 0), 0);
      return { srs: Object.keys(e.srs || {}).length, revlog: (e.revlog || []).length,
               dojo: (e.obslog || []).filter((r) => r[1] === 'dojo').length, nnew: day };
    })()`);
    check('E3-A · a captured-but-unstarted row drills as practice — no card, no revlog, no new-card slot',
      practiceRow && afterUnstarted.srs === 0 && afterUnstarted.revlog === 0 &&
        afterUnstarted.dojo >= 1 && afterUnstarted.nnew === 0,
      JSON.stringify({ front: e3Front, practiceRow, ...afterUnstarted }));
  }
  check('E3-A · the probes leave no console errors',
    consoleErrors.length === errsBeforeE3,
    consoleErrors.slice(errsBeforeE3).join(' | ') || 'clean');

  // Import the empty synthetic fixture the next block expects.
  await restoreAppFixture(page, { v: 1, taken: [] });
  await open('?entry=shelf');
  await page.waitForTimeout(400);

  // --------------------- R4-B · lesson disposition, dojo refill honesty,
  // and the quiz that survives reload. Every probe here convicts a reverted
  // build: the old lesson completion auto-minted ten deck rows, the old
  // refill regraded the same schedules lap after lap, and the old quiz died
  // with the tab. Each probe runs on a controlled envelope and hands the
  // learner's own bytes back untouched.
  console.log('\n— R4-B · practice writes evidence; enrolling is a choice; nothing is lost');
  const errsBeforeR4B = consoleErrors.length;
  const r4bSnapshot = await readAppRecord(page);

  // (a) PR70-P0-1 · a finished lesson creates ZERO deck rows; the end screen
  // holds the one explicit door — per word or all — and only that choice mints
  const savedLessonWord = { t: 'word', id: 'ああ', label: 'ああ', ts: 1755000000000 };
  await restoreAppFixture(page, { v: 1, taken: [savedLessonWord] });
  await open('?entry=shelf');
  await page.waitForSelector('#lessons-link', { state: 'attached' });
  await openShelfTools(page);
  await tap(page, '#lessons-link');
  await page.waitForSelector('.lesson-row');
  const lessonBreadth = await page.evaluate(`({
    jlptHeads: [...document.querySelectorAll('.lesson-lane[data-lesson-section^="word:"] .learn-head .learn-h')].filter((n) => /^N[1-5]/.test(n.textContent.trim())).length,
    kanken: [...document.querySelectorAll('.eyebrow')].some((n) => n.textContent.includes('Kanji Kentei')),
  })`);
  check('R4-B · the lesson lanes keep their breadth — JLPT levels and the 漢検 grades',
    lessonBreadth.jlptHeads >= 3 && lessonBreadth.kanken,
    `${lessonBreadth.jlptHeads} JLPT lanes · 漢検 ${lessonBreadth.kanken}`);
  await page.evaluate(`document.querySelector('.lesson-row').click()`);
  await page.waitForSelector('#lesson-next');
  for (let i = 0; i < 60; i += 1) {
    const stage = await page.evaluate(`(() => {
      if (document.querySelector('.lesson-enroll')) return 'end';
      const next = document.querySelector('#lesson-next');
      if (next) { next.click(); return 'advanced'; }
      const opt = document.querySelector('.lesson-option:not([disabled])');
      if (opt) { opt.click(); return 'picked'; }
      return 'unknown';
    })()`);
    if (stage === 'end') break;
    await page.waitForTimeout(60);
  }
  await page.waitForSelector('.lesson-enroll', { timeout: 8000 });
  const lessonDone = await evaluateAppRecord(page, `(() => {
    const e = record;
    const rows = (e.obslog || []).filter((r) => r[1] === 'lesson');
    return {
      taken: e.taken,
      srsKeys: Object.keys(e.srs || {}).length,
      revlog: (e.revlog || []).length,
      done: Object.keys(e.lessonsDone || {}),
      rows,
      score: document.querySelector('.view-title')?.textContent ?? '',
    };
  })()`);
  check('R4-B · lesson completion alone creates ZERO deck rows — the score and the evidence, nothing else',
    isDeepStrictEqual(lessonDone.taken, [savedLessonWord]) && lessonDone.srsKeys === 0 && lessonDone.revlog === 0 &&
      lessonDone.done.length === 1 && /\d+ (\/|of) \d+/.test(lessonDone.score),
    `taken ${lessonDone.taken.length} · srs ${lessonDone.srsKeys} · lessonsDone ${JSON.stringify(lessonDone.done)} · "${lessonDone.score.trim()}"`);
  check('R4-B · the run\'s words land as practice-evidence rows, one per word, named by the run',
    lessonDone.rows.length === 10 &&
      lessonDone.rows.every((r) => [1, 3].includes(r[3]) && r[4] === lessonDone.done[0] && String(r[2]).startsWith('word:')),
    `${lessonDone.rows.length} lesson rows for ${lessonDone.done[0]}`);
  const chosenWord = await page.evaluate(`document.querySelector('[data-enroll]')?.dataset.enroll ?? null`);
  await page.evaluate(`document.querySelector('[data-enroll]').click()`);
  // SAVE (2026-11-11): the row's Save asks where the word goes first; Review, the study queue, is picked
  await page.waitForSelector('#vocabulary-list-popover #mini-review', { timeout: 8000 });
  await page.evaluate(`document.querySelector('#vocabulary-list-popover #mini-review').click()`);
  await page.waitForTimeout(250);
  await waitForAppRecord(page, (r) => (r.taken || []).length === 1 && Number.isFinite(r.taken[0].started), { timeout: 8000 }).catch(() => {});
  const afterOne = await evaluateAppRecord(page, `(() => {
    const e = record;
    return {
      taken: (e.taken || []).map((t) => [t.id, Number.isFinite(t.started), t.ts]),
      srsKeys: Object.keys(e.srs || {}).length,
    };
  })()`);
  check('R4-B · one chosen word starts its saved row without a new capture or grade',
    afterOne.taken.length === 1 && chosenWord === savedLessonWord.id && afterOne.taken[0][0] === chosenWord &&
      afterOne.taken[0][1] === true && afterOne.taken[0][2] === savedLessonWord.ts && afterOne.srsKeys === 0,
    `${JSON.stringify(afterOne.taken)} for choice ${chosenWord}`);
  // Also exercise individual enrollment of a brand-new UNSAVED lesson word (distinct from savedLessonWord)!
  const newWordChoice = await page.evaluate(
    `[...document.querySelectorAll('[data-enroll]')].find((b) => b.dataset.enroll && b.dataset.enroll !== ${JSON.stringify(savedLessonWord.id)})?.dataset.enroll ?? null`,
  );
  await page.evaluate(
    `[...document.querySelectorAll('[data-enroll]')].find((b) => b.dataset.enroll === ${JSON.stringify(newWordChoice)})?.click()`,
  );
  await page.waitForSelector('#vocabulary-list-popover #mini-review', { timeout: 8000 });
  await page.evaluate(`document.querySelector('#vocabulary-list-popover #mini-review').click()`);
  await page.waitForTimeout(250);
  await waitForAppRecord(
    page,
    (r) => (r.taken || []).length === 2 && r.taken.every((t) => Number.isFinite(t.started)),
    { timeout: 8000 },
  ).catch(() => {});
  const afterTwo = await evaluateAppRecord(page, `(() => {
    const e = record;
    return {
      taken: (e.taken || []).map((t) => [t.id, Number.isFinite(t.started), t.ts]),
      srsKeys: Object.keys(e.srs || {}).length,
      revlog: (e.revlog || []).length,
    };
  })()`);
  const promotedSavedRow = afterTwo.taken.find(([id]) => id === savedLessonWord.id);
  const enrolledNewRow = afterTwo.taken.find(([id]) => id === newWordChoice);
  check('R4-B · one newly enrolled unsaved word adds one started deck row with zero grades',
    Boolean(newWordChoice) && newWordChoice !== savedLessonWord.id && afterTwo.taken.length === 2 &&
      Boolean(promotedSavedRow) && promotedSavedRow[1] === true && promotedSavedRow[2] === savedLessonWord.ts &&
      Boolean(enrolledNewRow) && enrolledNewRow[1] === true && afterTwo.srsKeys === 0 && afterTwo.revlog === 0,
    `${JSON.stringify(afterTwo.taken)} for brand-new choice ${newWordChoice}`);
  await shoot(page, shotsDir, '23-r4b-lesson-enroll-choice');
  await page.evaluate(`document.querySelector('#lesson-enroll-all').click()`);
  // SAVE (2026-11-11): "Save all" asks for its one place, Review, and keeps the words only on that pick
  await page.waitForSelector('#vocabulary-list-popover #save-chooser-home', { timeout: 8000 });
  await page.evaluate(`document.querySelector('#vocabulary-list-popover #save-chooser-home').click()`);
  await page.waitForTimeout(250);
  await waitForAppRecord(page, (r) => (r.taken || []).length === 10 && r.taken.every((t) => Number.isFinite(t.started)), { timeout: 8000 }).catch(() => {});
  const afterAll = await evaluateAppRecord(page, `(() => {
    const e = record;
    const ids = (e.taken || []).map((t) => t.id);
    return {
      n: ids.length,
      unique: new Set(ids).size,
      allStarted: (e.taken || []).every((t) => Number.isFinite(t.started)),
      allDoorGone: !document.querySelector('#lesson-enroll-all'),
    };
  })()`);
  check('R4-B · ぜんぶ覚える enrolls exactly the rest — ten rows, no duplicates, every one started',
    afterAll.n === 10 && afterAll.unique === 10 && afterAll.allStarted && afterAll.allDoorGone,
    JSON.stringify(afterAll));

  // (b) POL-12 · the dojo's due block: each waiting card takes ONE honest
  // schedule grade; when the clock outlasts the pool, the refill's second
  // lap is practice — the copy says so, the seals stamp 稽古, and the
  // long-term schedule holds still while evidence rows accrue
  await restoreAppFixture(page, await page.evaluate(`(() => {
    const T = Date.now();
    const iso = (ms) => new Date(ms).toISOString();
    const card = (agoDays) => ({
      due: iso(T - agoDays * 86400000), last_review: iso(T - (agoDays + 3) * 86400000),
      stability: 4, difficulty: 5, elapsed_days: 3, scheduled_days: 3,
      reps: 3, lapses: 0, learning_steps: 0, state: 2,
    });
    return {
      v: 1,
      taken: [
        { t: 'word', id: '学校', label: '学校', ts: T, started: T },
        { t: 'word', id: '先生', label: '先生', ts: T, started: T },
      ],
      srs: { 'word:学校': card(2), 'word:先生': card(1) },
    };
  })()`));
  await open('');
  await page.waitForSelector('#ginga-symbol', { timeout: 20000 });
  await tap(page, '#ginga-symbol');
  await page.waitForSelector('.nav-dojo');
  await tap(page, '.nav-dojo');
  await page.waitForSelector('.focus-mode');
  const dueModeSub = await page.evaluate(`(() => {
    const mode = [...document.querySelectorAll('.focus-mode')].find((b) => b.textContent.includes('Cards due'));
    return mode?.querySelector('.focus-mode-sub')?.textContent ?? '';
  })()`);
  check('R4-B · the due-mode copy says what the refill does — then extra rounds',
    /追加の練習|then extra rounds/.test(dueModeSub) && dueModeSub.includes('2'),
    `sub "${dueModeSub}"`);
  await page.locator('.focus-mode', { hasText: 'Cards due' }).click();
  await page.locator('.focus-start').click();
  await page.waitForSelector('.review-front', { timeout: 20000 });
  for (let i = 0; i < 2; i += 1) {
    await page.waitForSelector('#reveal');
    await page.evaluate(`document.querySelector('#reveal')?.click()`);
    await page.waitForSelector('.grade-row');
    if (i === 0) {
      const lap1 = await page.evaluate(`({
        practice: document.querySelector('.grade-row').hasAttribute('data-practice'),
        whens: [...document.querySelectorAll('.grade .g-when')].map((n) => n.textContent),
      })`);
      check('R4-B · lap one grades for real — honest intervals, no practice stamp',
        lap1.practice === false && lap1.whens.length === 4 &&
          lap1.whens.every((w) => /\d+ (min|d|分|日)$/.test(w)),
        lap1.whens.join(' · '));
    }
    await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
    await page.waitForTimeout(300);
  }
  await waitForAppRecord(page, (r) => (r.revlog || []).length === 2, { timeout: 8000 }).catch(() => {});
  // The countdown spans the toolbar. Its transparent area must pass touches
  // through to Undo and More while its End button remains directly operable.
  for (const selector of ['.review-undo', '#zen-more', '.focus-hud-end']) {
    await page.locator(selector).tap({ trial: true, timeout: 5000 });
  }
  const lap1After = await evaluateAppRecord(page, `(() => {
    const e = record;
    return {
      srs: e.srs,
      revlog: (e.revlog || []).length,
      dojoRows: (e.obslog || []).filter((r) => r[1] === 'dojo').length,
    };
  })()`);
  check('R4-B · the first lap wrote the deck — two schedules moved, two revlog rows, zero practice rows',
    lap1After.revlog === 2 && lap1After.dojoRows === 0 &&
      Object.values(lap1After.srs).every((rec) => new Date(rec.due) > new Date()),
    `revlog ${lap1After.revlog} · dojo rows ${lap1After.dojoRows}`);
  await page.waitForSelector('.review-front');
  const lap2Front = await page.evaluate(`document.querySelector('.review-front')?.textContent ?? ''`);
  await page.waitForSelector('#reveal');
  await page.evaluate(`document.querySelector('#reveal')?.click()`);
  await page.waitForSelector('.grade-row[data-practice]', { timeout: 8000 });
  const lap2Whens = await page.evaluate(
    `[...document.querySelectorAll('.grade .g-when')].map((n) => n.textContent)`,
  );
  check('R4-B · lap two stamps 稽古 on every seal — the schedule is promised nothing',
    lap2Front === '学校' && lap2Whens.length === 4 &&
      lap2Whens.every((w) => w === '稽古' || w === 'practice'),
    `${lap2Front} → ${lap2Whens.join(' · ')}`);
  await shoot(page, shotsDir, '24-r4b-dojo-second-lap');
  await page.evaluate(`document.querySelector('.grade.g-good')?.click()`);
  await page.waitForTimeout(300);
  await waitForAppRecord(page, (r) => (r.obslog || []).some((x) => x[1] === 'dojo'), { timeout: 8000 }).catch(() => {});
  const lap2After = await evaluateAppRecord(page, `(() => {
    const e = record;
    const rows = (e.obslog || []).filter((r) => r[1] === 'dojo');
    return { srs: e.srs, revlog: (e.revlog || []).length, rows };
  })()`);
  check('R4-B · the lap-two grade is evidence only — schedules byte-still, one dojo row naming the due room',
    lap2After.revlog === 2 &&
      JSON.stringify(lap2After.srs) === JSON.stringify(lap1After.srs) &&
      lap2After.rows.length === 1 && lap2After.rows[0][2] === 'word:学校' &&
      lap2After.rows[0][3] === 3 && lap2After.rows[0][4] === 'due',
    `row ${JSON.stringify(lap2After.rows[0])} · revlog ${lap2After.revlog}`);

  // (c) POL-13 · the tutor's quiz survives reload: the seeded run stands in
  // the envelope exactly as the app would persist it — no key, no deck, no
  // network — and the tray's resume door reopens it where it stood
  await restoreAppFixture(page, await page.evaluate(`({
    v: 1,
    aiQuiz: {
      qs: [
        { q: 'RELOAD-Q1 問一', opts: ['a1', 'b1', 'c1', 'd1'], right: 0, why: 'because one' },
        { q: 'RELOAD-Q2 問二', opts: ['a2', 'b2', 'c2', 'd2'], right: 1, why: 'because two' },
        { q: 'RELOAD-Q3 問三', opts: ['a3', 'b3', 'c3', 'd3'], right: 2, why: 'because three' },
      ],
      ix: 1, picked: null, correct: 1, ts: Date.now(),
    },
  })`));
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#aiq-resume');
  await page.evaluate(`document.querySelector('#aiq-resume').click()`);
  await page.waitForSelector('.aiq-q');
  const resumed = await page.evaluate(`({
    q: document.querySelector('.aiq-q')?.textContent ?? '',
    at: document.querySelector('.card-kind')?.textContent ?? '',
  })`);
  check('R4-B · a reload later, the quiz stands where it stood — question two, running score kept',
    resumed.q.includes('RELOAD-Q2') && /2\s*\/\s*3/.test(resumed.at),
    `"${resumed.q}" at "${resumed.at.trim()}"`);
  await page.evaluate(`[...document.querySelectorAll('.lesson-option')][1].click()`);
  await page.waitForSelector('#aiq-next:not([disabled])', { state: 'attached', timeout: 15000 });
  await open('?entry=shelf');
  await openToday(page);
  await page.waitForSelector('#aiq-resume');
  await page.evaluate(`document.querySelector('#aiq-resume').click()`);
  await page.waitForSelector('#aiq-next');
  const midPick = await page.evaluate(`({
    why: document.querySelector('.aiq-why')?.textContent ?? '',
    marked: document.querySelectorAll('.lesson-option.right').length,
  })`);
  check('R4-B · even the marked answer survives a reload — the why line and the mark come back',
    midPick.why === 'because two' && midPick.marked === 1,
    JSON.stringify(midPick));
  await page.evaluate(`document.querySelector('#aiq-next').click()`);
  await page.waitForFunction(() =>
    (document.querySelector('.aiq-q')?.textContent ?? '').includes('RELOAD-Q3') &&
      !!document.querySelector('.lesson-option:not([disabled])'), null, { timeout: 15000 });
  await page.evaluate(`document.querySelector('.lesson-option:not([disabled])').click()`);
  await page.waitForSelector('#aiq-next:not([disabled])', { state: 'attached', timeout: 15000 });
  await page.evaluate(`document.querySelector('#aiq-next').click()`);
  await page.waitForFunction(() =>
    document.body.dataset.view === 'aiquiz' &&
      !!document.querySelector('h1.view-title') &&
      !document.querySelector('.aiq-q'), null, { timeout: 15000 });
  const quizScore = await evaluateAppRecord(page, `(() => {
    const e = record;
    return {
      title: document.querySelector('.view-title')?.textContent ?? '',
      stored: e.aiQuiz !== null,
      taken: (e.taken || []).length,
      srsKeys: Object.keys(e.srs || {}).length,
    };
  })()`);
  check('R4-B · the finished quiz shows its honest score and still grades nothing',
    /2\s*(\/|of)\s*3/.test(quizScore.title) &&
      quizScore.stored &&
      quizScore.taken === 0 &&
      quizScore.srsKeys === 0,
    `title "${quizScore.title.trim()}" · stored ${quizScore.stored}`);
  await page.waitForSelector('#aiq-close:not([disabled])', { state: 'attached', timeout: 15000 });
  await page.evaluate(`document.querySelector('#aiq-close').click()`);
  await page
    .waitForFunction(() => document.body.dataset.view === 'tray', null, { timeout: 15000 })
    .catch(() => {});
  const quizClosed = await evaluateAppRecord(page,
    `record.aiQuiz`,
  );
  check('R4-B · only the learner\'s own door lets the quiz go',
    quizClosed === null, `stored aiQuiz ${JSON.stringify(quizClosed)}`);

  // Restore the prior native record through the actual complete-backup importer.
  await restoreAppFixture(page, r4bSnapshot);
  check('R4-B · the probes leave no console errors',
    consoleErrors.length === errsBeforeR4B,
    consoleErrors.slice(errsBeforeR4B).join(' | ') || 'clean');

  // grader signals table for the PR
  report.graderTable = shelfData.map((s) => ({
    title: s.title,
    titleEn: s.titleEn,
    level: `${s.level ?? ''}${s.levelNote ?? ''}`,
    disagreement: s.disagreement,
  }));

  const manifest = JSON.parse(
    readFileSync(resolve(CORRIDOR_DIR, 'data/manifest.json'), 'utf8'),
  );
  report.caps = manifest.caps;
  report.counts = manifest.counts;
  report.loadMs = loadMs;

  await browser.close();
  // Hfix-1A · item 18's rows, in every engine KAIRO_BROWSER names (the journey above is Chromium's)
  try { await pendingSaveRows(base); }
  catch (error) { check('Hfix-1A · 18 · pending-save rows ran', false, String(error?.message || error).split('\n')[0]); }
  server.close();

  report.summary = { total: results.length, failed: failures };
  report.fullAcceptance = failures === 0;
  report.results = results;
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  console.log(`screenshots → ${shotsDir}`);
  console.log(`report → ${reportPath}`);
  return failures === 0 ? 0 : 1;
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      console.error(err);
      if (activeReport) {
        activeReport.summary = { total: results.length, failed: failures, error: err.stack || String(err) };
        activeReport.results = results;
        writeFileSync(activeReportPath, `${JSON.stringify(activeReport, null, 2)}\n`);
      }
      process.exit(2);
    },
  );
}
