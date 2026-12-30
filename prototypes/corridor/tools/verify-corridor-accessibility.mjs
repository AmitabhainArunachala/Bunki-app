/**
 * KAIRO A0.5 accessibility verifier.
 *
 * Proves the reader's pointer/keyboard/switch-shaped routes, the word ladder's
 * geometry, non-hold alternatives (the word menu), dialog focus lifecycle,
 * hidden-control tab discipline, and meaningful reduced motion in real Chromium.
 *
 * Usage:
 *   CHROMIUM_PATH=/path/to/chromium node verify-corridor-accessibility.mjs
 */

import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright-core';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { entryCloseSelector } from './sheet-navigation-support.mjs';
import { cardSeat, pageAtRest, roomsBesideWord, wordKeptItsPlace } from './word-seat-support.mjs';

const TOOL_DIR = dirname(fileURLToPath(import.meta.url));
const CORRIDOR_DIR = resolveCorridorSite();
const REPO = resolve(TOOL_DIR, '..', '..', '..');
const EVIDENCE_DIR = resolveCorridorEvidence();
const SHOTS_DIR = resolve(EVIDENCE_DIR, 'screenshots');
const VIEWPORT = { width: 390, height: 844 };
// The shelf's first stories rotate once a day (stable within the day). Every
// probe below opens the first story and works its third word, so the tour
// pins the day it runs on: the same story, and the same words, on every run.
// The clock still moves forward from here; only the starting instant is fixed.
const SHELF_DAY = new Date('2026-10-12T03:00:00Z');

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
};

const results = [];
let failures = 0;

function check(name, pass, detail = '') {
  const result = { name, pass: Boolean(pass), detail: String(detail) };
  results.push(result);
  if (!result.pass) failures += 1;
  console.log(`${result.pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
}

function startServer() {
  const misses = [];
  const server = createServer((request, response) => {
    const pathname = decodeURIComponent((request.url ?? '/').split('?')[0]);
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = resolve(CORRIDOR_DIR, rel);
    if (!file.startsWith(CORRIDOR_DIR) || !existsSync(file)) {
      misses.push(pathname);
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
  return new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      accept({ server, base: `http://127.0.0.1:${address.port}`, misses });
    });
  });
}

// The reader's own hold threshold (GESTURE.MENU_MS in corridor.js): a touch this long opens the word menu.
const APP_HOLD_MS = 500;
const tapAttempts = [];

async function tapGeometry(page, selector, index = 0) {
  return page.locator(selector).nth(index).evaluate((node) => {
    const rect = node.getClientRects()[0] ?? node.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + Math.min(rect.height / 2, 12);
    const hit = document.elementFromPoint(x, y);
    return {
      x, y, reachesTarget: hit === node || node.contains(hit),
      hit: hit ? { tag: hit.tagName, id: hit.id, tokenIndex: hit.closest('.tok')?.dataset.index } : null,
      scrollY: window.scrollY,
      offsetLeft: window.visualViewport?.offsetLeft ?? 0,
      offsetTop: window.visualViewport?.offsetTop ?? 0,
    };
  });
}

/** G5 · the focused word's Shift+F10 opens its strip; its strip's Remove takes it out again and gives the keyboard back.
 * SAVE (2026-11-11): the strip asks where the word goes and keeps nothing until a place is picked; Review is picked here so
 * that Remove, the one way out, has a kept word to take out. */
async function removeKeptByStrip(page) {
  await page.keyboard.press('Shift+F10');
  await page.locator('#seal-strip[data-mode="choose"] #seal-strip-review').click();
  await page.waitForSelector('#seal-strip [data-strip-action="remove"]:not([hidden])', { timeout: 6000 });
  await page.locator('#seal-strip [data-strip-action="remove"]').click();
  await page.waitForSelector('#seal-strip', { state: 'detached', timeout: 6000 });
}
async function touchAt(page, selector, index = 0, holdMs = 0, scroll = true) {
  for (let attempt = 1; ; attempt += 1) {
    const target = page.locator(selector).nth(index);
    if (scroll) await target.scrollIntoViewIfNeeded();
    const geometry = await tapGeometry(page, selector, index);
    if (!geometry.reachesTarget) {
      tapAttempts.push({ selector, index, attempt, geometry, obstructed: true });
      check('a pointer touch reaches its intended control', false, JSON.stringify(tapAttempts.at(-1)));
      return;
    }
    await target.evaluate((node) => { window.__a11yIntendedTarget = node; });
    const [clicks, ups] = await page.evaluate(() => [window.__a11yTargetClicks ?? 0, window.__a11yPointerUps ?? 0]);
    const cdp = await page.context().newCDPSession(page);
    const point = {
      x: geometry.x - geometry.offsetLeft,
      y: geometry.y - geometry.offsetTop,
      radiusX: 5,
      radiusY: 5,
      force: 1,
    };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    if (holdMs > 0) await page.waitForTimeout(holdMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    if (holdMs > 0) {
      await page.waitForTimeout(160);
      return;
    }
    await page.waitForFunction((before) => (window.__a11yPointerUps ?? 0) > before, ups, { timeout: 5000 });
    const pressed = await lastPressMs(page);
    tapAttempts.push({ selector, index, attempt, pressedMs: pressed, geometry });
    if (pressed >= APP_HOLD_MS) {
      // A slow runner delivered the release only after the app's hold threshold: that press was a
      // hold (the word menu), not the tap under test. Put the menu away and tap again.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      if (attempt < 3) continue;
      return;
    }
    // A click elsewhere on the page is not delivery to the intended control.
    await page.waitForFunction((before) => (window.__a11yTargetClicks ?? 0) > before, clicks, { timeout: 5000 });
    tapAttempts.at(-1).click = await page.evaluate(() => window.__a11yLastClick);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    return;
  }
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
 * only an observed English rung the third. Returns the word's rooms and its glyph's foot just before that third one, and
 * waits for the page to rest after it: what wordKeptItsPlace judges (word-seat-support.mjs). */
async function openWordStage(page, selector, index = 0, scroll = true) {
  const target = page.locator(selector).nth(index);
  let before = null;
  assert.notEqual(await target.getAttribute('data-ladder-rung'), 'stage', 'Stage setup begins on a word without its stage');
  await touchAt(page, selector, index, 0, scroll);
  await page.waitForFunction(node => ['reading', 'gloss', 'stage'].includes(node?.dataset.ladderRung), await target.elementHandle());
  if (await target.getAttribute('data-ladder-rung') === 'reading') {
    assert.equal(await page.locator('#mini').count(), 0, 'Reading rung has no meaning stage');
    assert(await target.evaluate(node => [...node.querySelectorAll('rt')].some(rt => !rt.classList.contains('hidden-rt') && getComputedStyle(rt).visibility !== 'hidden')), 'Reading rung reveals the pronunciation');
    await touchAt(page, selector, index, 0, scroll);
  }
  // Ladder (John, 10-19): the English under the word comes before the stage; one more touch, only once it is seen
  await page.waitForFunction(node => node?.dataset.ladderRung === 'gloss' || !!document.getElementById('mini'), await target.elementHandle());
  if (await target.getAttribute('data-ladder-rung') === 'gloss') {
    assert.equal(await page.locator('#mini').count(), 0, 'English rung has no meaning stage yet');
    assert(await target.evaluate(node => !!node.querySelector(':scope > .tok-en .tok-en-text')), 'English rung draws the English under the word');
    before = { rooms: await roomsBesideWord(target), foot: await glyphBottom(page, index) };
    await touchAt(page, selector, index, 0, scroll);
  }
  await page.locator('#mini .mini-word').waitFor();
  assert.equal(await target.getAttribute('data-ladder-rung'), 'stage', 'The exact occurrence reached its stage');
  await pageAtRest(page);
  return before;
}

/** How long the page held the last touch down (pointerdown → pointerup), as the app measures it. */
async function lastPressMs(page) {
  return page.evaluate(() => window.__a11yLastPressMs ?? null);
}

// N (2026-10-17) rewrites the pin "the shelf's first card is a news story whose third word is an ordinary dictionary
// word": the newest drop now leads the shelf, and its lead turns daily (the third word of today's lead is 月 in a date, a
// counter held until the full dictionary answers). The walk opens one story by id — the index's own first row, as
// verify-corridor addresses its first text — never by shelf position.
const FIRST_ID = JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'data/articles/index.json'), 'utf8')).articles[0].id;
// The shelf of 2026-11-23 (0a1cbfaeb) sets a reading that was opened and not finished under 続きから / Continue as well,
// above the list of articles, which still holds every article but today's six (cf86cca29). This walk leaves its story
// unfinished, so the door is the story's one row in that list (a second row there stops the walk, as a second card did
// before), and the only other card the story may have is its one row under Continue.
const FIRST_DOOR = `#shelf-reading-results [data-shelf-section="articles"] .shelf-item[data-passage="${FIRST_ID}"]:not([data-recommendation]) .shelf-open`;
async function openReader(page, base) {
  await page.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
  await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30_000 });
  await page.locator(FIRST_DOOR).waitFor();
  const elsewhere = await page.evaluate((id) => [...document.querySelectorAll('.shelf-item:not([data-recommendation])')]
    .filter((card) => card.dataset.passage === id && !card.closest('[data-shelf-section="articles"]'))
    .map((card) => card.closest('[data-shelf-section]')?.dataset.shelfSection ?? 'outside every section'), FIRST_ID);
  assert(elsewhere.length === 0 || (elsewhere.length === 1 && elsewhere[0] === 'continue'),
    `Beside its row in the list, ${FIRST_ID} may stand once under Continue and nowhere else: ${JSON.stringify(elsewhere)}`);
  await page.locator(FIRST_DOOR).click();
  await page.waitForSelector('#reader .tok.content');
  await page.waitForFunction('document.querySelectorAll("#reader .tok.content").length > 10');
}

async function setRevealOnTouch(page) {
  await page.locator('#dials-toggle').click();
  // the dial is saved first and the text drawn again after, also when it stood there already: a word pressed before that
  // would lose its reading to the redraw. The pressed button goes with the old page
  const pressedDial = await page.locator('[data-dial="furigana:1"]').elementHandle();
  await pressedDial.click();
  await page.waitForFunction((dial) => !dial.isConnected, pressedDial);
  await page.locator('[data-dial="furigana:1"][aria-pressed="true"]').waitFor();
  await page.waitForTimeout(120);
}

async function glyphBottom(page, index) {
  return page.locator('#reader .tok.content').nth(index).evaluate((node) => {
    // the base glyphs themselves: a reading (rt) is not the anchor, nor is the button's touch box
    const row = node.querySelector(':scope > .tok-word') ?? node;
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
      acceptNode: (text) => (text.parentElement.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let bottom = null;
    while (walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      for (const rect of range.getClientRects()) if (rect.width > 0) bottom = Math.max(bottom ?? rect.bottom, rect.bottom);
    }
    if (bottom === null) throw new Error('Reader token is missing its glyph row');
    return bottom;
  });
}
/** Put a reader word mid-screen, clear of the phone's foot dock, before a no-scroll gesture is measured. */
async function centreWord(page, index) {
  await page.locator('#reader .tok.content').nth(index).evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(120);
}

async function openWordDialog(page) {
  // the full entry's non-hold door from the word itself: Ctrl+Enter (the word menu's Full entry is the other)
  const token = page.locator('#reader .tok.content').nth(2);
  await focusProseOccurrence(page, token);
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector('#sheet');
}

async function openQuietLabelDialog(page) {
  // The reader's third token can open a choice panel without these labels.
  // 学校 is a core N5 entry with a kanji-section eyebrow and a JLPT pool tag.
  await page.locator('#chrome-search').click();
  await page.locator('#nav-search-input').fill('学校');
  await page.locator('#nav-search-input').press('Enter');
  const sheet = page.locator('#sheet[data-node="word:学校"]');
  await sheet.locator('.eyebrow').filter({ hasText: 'kanji in this word' }).waitFor({ state: 'visible' });
  await sheet.locator('.pool-tag[data-reference-door="jlpt:N5"]').waitFor({ state: 'visible' });
}

/** The two quiet labels of 学校's page, each against what is really painted behind it. The page has grounds of its own (the
 * facts stand on the window, the sections on the paper), so the glyphs are made clear for one picture of the label's box
 * and the ink is held against every colour that fills a twentieth of it or more: the least contrast counts. */
async function quietLabelRatios(page) {
  const labels = [
    ['#sheet .eyebrow', page.locator('#sheet[data-node="word:学校"] .eyebrow').filter({ hasText: 'kanji in this word' }).first()],
    ['#sheet .pool-tag', page.locator('#sheet[data-node="word:学校"] .pool-tag[data-reference-door="jlpt:N5"]').first()],
  ];
  const out = {};
  for (const [name, label] of labels) {
    if (!(await label.count())) continue;
    await label.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(120);
    const clearInk = () => label.evaluate((node) => {
      // told in sRGB by the browser itself, whatever notation the page mixed it in (a canvas does not take oklab)
      const swatch = document.createElement('i');
      const own = getComputedStyle(node).color;
      swatch.style.color = `color-mix(in srgb, ${own}, ${own})`;
      document.body.append(swatch);
      const colour = getComputedStyle(swatch).color;
      swatch.remove();
      for (const part of [node, ...node.querySelectorAll('*')]) {
        part.dataset.a11yStyle = part.getAttribute('style') ?? '';
        for (const [name, value] of [['transition', 'none'], ['color', 'transparent'], ['-webkit-text-fill-color', 'transparent'], ['text-shadow', 'none'], ['text-decoration-color', 'transparent']])
          part.style.setProperty(name, value, 'important');
      }
      return colour;
    });
    // the page fills while it is read: a picture counts only when the label stood in one place, cleared and uncovered, before and after
    const seat = () => label.evaluate((node) => {
      const { left, top, width, height } = node.getBoundingClientRect();
      const under = document.elementFromPoint(left + width / 2, top + height / 2);
      return { at: [left, top, width, height].join(), seen: 'a11yStyle' in node.dataset && (node === under || node.contains(under)) };
    });
    let picture = null, ink = await clearInk();
    for (let look = 0; look < 12 && !picture; look += 1) {
      const before = await seat();
      const taken = (await label.screenshot({ animations: 'disabled' })).toString('base64');
      const after = await seat();
      if (before.seen && after.seen && before.at === after.at) picture = taken;
      else {
        await page.waitForTimeout(250);
        // drawn afresh by the page: its ink is back
        if (await label.evaluate((node) => !('a11yStyle' in node.dataset))) ink = await clearInk();
      }
    }
    assert(picture, `${name} never stood still and uncovered`);
    out[name] = await label.evaluate(async (node, { ink: colour, picture: png }) => {
      for (const part of [node, ...node.querySelectorAll('*')]) {
        if (part.dataset.a11yStyle) part.setAttribute('style', part.dataset.a11yStyle);
        else part.removeAttribute('style');
        delete part.dataset.a11yStyle;
      }
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      // only the ground under the words themselves: the box also holds the section's rule, drawn in the ink's own colour
      const words = document.createRange();
      words.selectNodeContents(node);
      const [box, text] = [node.getBoundingClientRect(), words.getBoundingClientRect()];
      const scale = image.width / box.width;
      const [left, top] = [Math.max(0, (text.left - box.left) * scale), Math.max(0, (text.top - box.top) * scale)];
      const canvas = Object.assign(document.createElement('canvas'), {
        width: Math.max(1, Math.floor(Math.min(image.width - left, text.width * scale))),
        height: Math.max(1, Math.floor(Math.min(image.height - top, text.height * scale))),
      });
      const brush = canvas.getContext('2d', { willReadFrequently: true });
      brush.drawImage(image, -left, -top);
      const grounds = new Map();
      const { data } = brush.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4) {
        const key = `${data[i]},${data[i + 1]},${data[i + 2]}`;
        grounds.set(key, (grounds.get(key) ?? 0) + 1);
      }
      const all = data.length / 4;
      const lum = (rgb) => {
        const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      let least = Infinity;
      // a grained ground is many near colours: when none fills a twentieth alone, the commonest one is the ground
      const wide = [...grounds].filter(([, n]) => n >= all / 20);
      for (const [key] of wide.length ? wide : [[...grounds].sort((a, b) => b[1] - a[1])[0]]) {
        // the browser itself lays the ink on the ground, so any colour notation and any clearness is read as it paints
        const ground = key.split(',').map(Number);
        brush.fillStyle = `rgb(${key})`;
        brush.fillRect(0, 0, 1, 1);
        const before = brush.fillStyle;
        brush.fillStyle = colour;
        if (brush.fillStyle === before) throw new Error(`The ink ${colour} was not taken, or is the ground itself`);
        brush.fillRect(0, 0, 1, 1);
        const laid = [...brush.getImageData(0, 0, 1, 1).data].slice(0, 3);
        const [hi, lo] = [lum(laid), lum(ground)].sort((a, b) => b - a);
        least = Math.min(least, (hi + 0.05) / (lo + 0.05));
      }
      return least;
    }, { ink, picture });
  }
  return out;
}

async function main() {
  mkdirSync(SHOTS_DIR, { recursive: true });
  const { server, base, misses } = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    // This is an existing-device journey; G3's fresh-device demonstration has its own verifier.
    await context.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
    await context.clock.setSystemTime(SHELF_DAY);
    // a passive observer: how long each press was held, as the app's own Date.now() clock sees it
    await context.addInitScript(() => {
      let downAt = 0;
      addEventListener('pointerdown', () => { downAt = Date.now(); }, true);
      // a press ends in pointerup, or pointercancel where the browser takes the touch for scrolling
      for (const kind of ['pointerup', 'pointercancel']) addEventListener(kind, () => {
        window.__a11yLastPressMs = Date.now() - downAt;
        window.__a11yPointerUps = (window.__a11yPointerUps ?? 0) + 1;
      }, true);
      addEventListener('click', (event) => {
        const intended = window.__a11yIntendedTarget;
        const reachesTarget = Boolean(intended && (event.target === intended || intended.contains(event.target)));
        if (reachesTarget) window.__a11yTargetClicks = (window.__a11yTargetClicks ?? 0) + 1;
        window.__a11yLastClick = { reachesTarget, tag: event.target.tagName, id: event.target.id,
          tokenIndex: event.target.closest('.tok')?.dataset.index };
      }, true);
    });
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

    console.log('\n— shelf cards: parallel doors, never nested controls');
    await page.goto(`${base}/index.html?entry=shelf`, { waitUntil: 'load' });
    await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30_000 });
    const shelfStructure = await page.evaluate(`(() => {
      const cards = [...document.querySelectorAll('.shelf-item')];
      return {
        cards: cards.length,
        nestedInteractive: document.querySelectorAll(
          'button button, button a, button input, a button, a a',
        ).length,
        cardsWithOwnDoor: cards.filter((card) => card.querySelector('button.shelf-open')).length,
        cardsWithSiblingDetails: cards.filter((card) => {
          const toggle = card.querySelector('button.details-toggle');
          return !!toggle && toggle.closest('button') === toggle;
        }).length,
      };
    })()`);
    check(
      'no interactive control nests inside another anywhere on the shelf',
      shelfStructure.cards > 0 && shelfStructure.nestedInteractive === 0,
      JSON.stringify(shelfStructure),
    );
    // Since the design pass of 2026-09-30 a card is one door and carries no diagnostics: 詳細
    // unfolds in the article's own footer, so no card may carry a toggle of its own either.
    check(
      'every card is one reachable text door, with 詳細 left to the article footer',
      shelfStructure.cardsWithOwnDoor === shelfStructure.cards &&
        shelfStructure.cardsWithSiblingDetails === 0,
      `${shelfStructure.cardsWithOwnDoor}/${shelfStructure.cards} text doors · ` +
        `${shelfStructure.cardsWithSiblingDetails} card toggles`,
    );

    console.log('\n— 銀河 home: the tab order names only visible controls');
    // R3-B: the drift layer's radical explainer rests at opacity:0 — invisible
    // to fingers yet its 閉じる × button stayed in the tab order, so the FIRST
    // Tab at the galaxy home landed on a control no eye can find. The layer
    // must be inert while hidden; more generally, nothing invisible anywhere
    // in the fused document may keep a tab stop.
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30_000 });
    await page.waitForFunction(
      `document.getElementById('drift-layer')?.classList.contains('active')`,
      null,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1400);
    const hiddenTabbables = await page.evaluate(`(() => {
      const offenders = [];
      for (const node of document.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')) {
        if (node.tabIndex < 0 || node.disabled) continue;
        if (node.closest('[inert]')) continue; // honestly out of the order
        const rect = node.getBoundingClientRect();
        if (!rect.width && !rect.height) continue; // collapsed: unfocusable anyway
        let invisible = false;
        for (let anc = node; anc; anc = anc.parentElement) {
          const style = getComputedStyle(anc);
          // display:none / visibility:hidden already remove focusability
          if (style.display === 'none' || style.visibility === 'hidden') break;
          if (Number.parseFloat(style.opacity) === 0) {
            invisible = true;
            break;
          }
        }
        if (invisible) {
          offenders.push({ id: node.id || null, cls: String(node.className).slice(0, 40) });
        }
      }
      return offenders;
    })()`);
    check(
      'hidden layers keep no tabbable control (the invisible 閉じる × discipline)',
      hiddenTabbables.length === 0,
      hiddenTabbables.length ? JSON.stringify(hiddenTabbables) : 'every tab stop is visible',
    );
    await page.evaluate(
      'document.activeElement instanceof HTMLElement && document.activeElement.blur()',
    );
    await page.keyboard.press('Tab');
    const firstStop = await page.evaluate(`(() => {
      const node = document.activeElement;
      if (!node || node === document.body) return { none: true };
      let opacity = 1;
      for (let anc = node; anc; anc = anc.parentElement) {
        opacity = Math.min(opacity, Number.parseFloat(getComputedStyle(anc).opacity) || 0);
      }
      const rect = node.getBoundingClientRect();
      return {
        id: node.id || String(node.className).slice(0, 40),
        opacity: Number(opacity.toFixed(3)),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      };
    })()`);
    check(
      'first Tab at the galaxy home lands on a real, visible control',
      !firstStop.none && firstStop.opacity > 0.05 && firstStop.w > 0 && firstStop.h > 0,
      JSON.stringify(firstStop),
    );

    console.log('\n— reader semantics and non-hold alternatives');
    await openReader(page, base);
    const semantics = await page.evaluate(`(() => {
      const words = [...document.querySelectorAll('#reader .tok.content')];
      const particles = [...document.querySelectorAll('#reader .tok.particle')];
      return {
        words: words.length,
        particles: particles.length,
        nativeSpans: words.filter(node => node.matches('span')).length,
        idleWords: words.filter(node => node.getAttribute('role') === 'presentation' && !node.hasAttribute('tabindex') && !node.hasAttribute('aria-label') && !node.hasAttribute('aria-describedby')).length,
        paragraphs: [...document.querySelectorAll('#reader [data-reader-prose]')].map(node => ({ tag: node.tagName, tab: node.tabIndex })),
        actionKinds: [...new Set(words.map((node) => node.dataset.action).filter(Boolean))],
        hitFloor: [...words, ...particles].reduce((floor, node) => {
          const rect = node.getBoundingClientRect();
          const expanded = getComputedStyle(node, '::before');
          const width = Math.max(rect.width, parseFloat(expanded.width) || 0);
          const height = Math.max(rect.height, parseFloat(expanded.height) || 0);
          return Math.min(floor, width, height);
        }, Infinity),
      };
    })()`);
    check(
      'reader prose has one paragraph stop and idle inline words on the common target.activate action',
      semantics.words > 10 &&
        semantics.nativeSpans === semantics.words && semantics.idleWords === semantics.words &&
        semantics.paragraphs.length > 0 && semantics.paragraphs.every(node => node.tag === 'P' && node.tab === 0) &&
        semantics.actionKinds.join(',') === 'target.activate',
      JSON.stringify(semantics),
    );
    check(
      'inline reader controls retain a real 44px hit region without widening print',
      semantics.hitFloor >= 44,
      `minimum effective hit dimension ${semantics.hitFloor.toFixed(1)}px`,
    );

    const word = page.locator('#reader .tok.content').nth(2);
    await focusProseOccurrence(page, word);
    const focusProbe = await page.evaluate(`(() => ({
      tokenFocused: document.activeElement?.matches('#reader .tok.content') ?? false,
      help: (document.activeElement?.getAttribute('aria-describedby') || '').split(/\\s+/u).map(id => document.getElementById(id)?.textContent || '').join(' '),
      role: document.activeElement?.getAttribute('role'), name: document.activeElement?.getAttribute('aria-label'),
      hiddenTabStops: [...document.querySelectorAll('#app [hidden]')].flatMap((root) =>
        [...root.querySelectorAll('button, a, input, [tabindex]')]
      ).filter((node) => node.tabIndex >= 0 && !node.disabled && node.offsetParent !== null).length,
    }))()`);
    // reader lane 2026-10-02; G5 (hold = seal, 2026-10-18): the press-and-hold's non-hold doors are the strip (Shift+F10
    // or the ContextMenu key: the word's strip opens) and the full entry (Ctrl+Enter), declared on the word. SAVE
    // (2026-11-11): the strip asks where the word goes (Review, his lists, New list…) and keeps nothing until he picks, so it
    // opens in its choose mode, names no saved place and offers no Remove
    await page.keyboard.press('Shift+F10');
    await page.waitForSelector('#seal-strip', { timeout: 6000 }).catch(() => {});
    const menuProbe = await page.evaluate(`(() => ({
      menu: document.getElementById('seal-strip')?.getAttribute('role') ?? null,
      mode: document.getElementById('seal-strip')?.dataset.mode ?? null,
      review: !!document.querySelector('#seal-strip #seal-strip-review:not([hidden])'),
      items: [...document.querySelectorAll('#seal-strip [data-strip-action]')].filter((node) => !node.hidden).map((node) => node.textContent.trim()),
      status: document.getElementById('seal-strip-status')?.textContent.trim() ?? '',
      // SAVE pass 2 (P2-2): the strip holds the one chooser, whose title asks ("Save 共和国 to"); its acts follow the
      // interface language ("Full entry")
      title: document.getElementById('seal-strip-title')?.textContent.trim() ?? '',
      focusInMenu: !!document.activeElement?.closest('#seal-strip'),
    }))()`);
    await page.keyboard.press('Escape');
    const menuBack = await page.evaluate('document.activeElement?.matches("#reader .tok.content") && !document.getElementById("seal-strip")');
    check(
      'focused word exposes the strip (Shift+F10: it asks where the word goes) and the full entry (Ctrl+Enter) as non-hold alternatives',
      focusProbe.tokenFocused && focusProbe.role === 'group' && !!focusProbe.name && /Shift\+F10/.test(focusProbe.help) && /Ctrl\+Enter/.test(focusProbe.help) &&
        menuProbe.menu === 'dialog' && menuProbe.focusInMenu && menuProbe.items.some((text) => /Full entry|全項目/u.test(text)) && menuProbe.mode === 'choose' &&
        /^Save\b/u.test(menuProbe.title) && menuProbe.review && !menuProbe.items.includes('Remove') && menuBack,
      JSON.stringify({ ...focusProbe, ...menuProbe, menuBack }),
    );
    // the strip's Review keeps the word, and Remove, the one way out, leaves the record as this walk found it
    await removeKeptByStrip(page);
    check(
      'hidden Corridor controls leave the tab order',
      focusProbe.hiddenTabStops === 0,
      `${focusProbe.hiddenTabStops} hidden tab stop(s)`,
    );
    // R4 (2026-09-30): the pill's buttons left the Tab order (one stop per paragraph); the keyboard
    // reaches them from the word itself, and assistive technology still finds them in the tree
    await page.keyboard.press('Shift+Enter');
    const alternativeReading = await word.evaluate(node => ({ rung: node.dataset.ladderRung, visible: node.querySelectorAll('rt:not(.hidden-rt)').length, stage: !!document.getElementById('mini') }));
    check('Shift+Enter first exposes only the reading', alternativeReading.rung === 'reading' && alternativeReading.visible > 0 && !alternativeReading.stage, JSON.stringify(alternativeReading));
    // Ladder (John, 10-19, a spec change): the second Shift+Enter sets the word's English under it, the reading kept and no
    // stage; only once that rung is seen does the third open the stage
    await page.keyboard.press('Shift+Enter');
    await page.waitForFunction(node => node.dataset.ladderRung !== 'reading' || !!document.getElementById('mini'), await word.elementHandle());
    const englishAlternative = await word.evaluate(node => ({ rung: node.dataset.ladderRung, english: !!node.querySelector(':scope > .tok-en .tok-en-text'),
      visible: node.querySelectorAll('rt:not(.hidden-rt)').length, stage: !!document.getElementById('mini') }));
    check('Shift+Enter next sets the English under the word, its reading kept, no stage yet',
      englishAlternative.rung === 'gloss' && englishAlternative.english && englishAlternative.visible > 0 && !englishAlternative.stage, JSON.stringify(englishAlternative));
    await page.keyboard.press('Shift+Enter');
    await page.locator('#mini').waitFor();
    const firstAlternative = await page.evaluate('document.querySelector("#mini") ? "quickLook.open" : null');
    await page.keyboard.press('Escape');
    const backOnWord = await page.evaluate('document.activeElement?.matches("#reader .tok.content") && !document.querySelector("#mini")');
    await focusProseOccurrence(page, word);
    await page.keyboard.press('Control+Enter');
    const secondAlternative = await page.evaluate('document.querySelector("#sheet") ? "entry.open" : null');
    check(
      'the keyboard reaches quick look (Shift+Enter) and full entry (Ctrl+Enter); Escape returns to the word',
      firstAlternative === 'quickLook.open' && backOnWord && secondAlternative === 'entry.open',
      `${firstAlternative} → back on word ${backOnWord} → ${secondAlternative}`,
    );
    if (await page.locator('#sheet').count()) await page.keyboard.press('Escape');
    await focusProseOccurrence(page, word);
    await page.keyboard.press('Shift+F10');
    await page.waitForSelector('#seal-strip');
    const accessibilitySession = await page.context().newCDPSession(page);
    const accessibilityTree = await accessibilitySession.send('Accessibility.getFullAXTree');
    await accessibilitySession.detach();
    // the strip is a dialog named by its word; its controls are buttons in plain full verbs
    const stripDialog = accessibilityTree.nodes.find((node) => node.role?.value === 'dialog' && node.name?.value);
    const stripIds = new Set();
    const collectStrip = (id) => {
      const node = accessibilityTree.nodes.find((candidate) => candidate.nodeId === id);
      if (!node || stripIds.has(id)) return;
      stripIds.add(id);
      for (const child of node.childIds || []) collectStrip(child);
    };
    if (stripDialog) collectStrip(stripDialog.nodeId);
    const menuItems = accessibilityTree.nodes
      .filter((node) => stripIds.has(node.nodeId) && node.role?.value === 'button' && node.name?.value)
      .map((node) => node.name.value);
    // R4: a word is named by itself; how to work it (Enter, Shift+F10, Ctrl+Enter) is its shared description
    const describedProse = accessibilityTree.nodes
      .filter((node) => ['group', 'paragraph'].includes(node.role?.value) && node.description?.value)
      .map((node) => node.description.value);
    check(
      'screen-reader tree exposes prose keyboard help and the strip\'s actions',
      describedProse.some((text) => /Shift\+F10/.test(text) && /Enter/.test(text)) && !!stripDialog &&
        // SAVE pass 2 (P2-3): the strip's acts follow the interface language ("Full entry"); the dots between them say nothing
        menuItems.some((name) => /^(全項目 · )?Full entry$|^全項目$/u.test(name)) && menuItems.includes('Save the sentence') &&
        // Hfix-1B (item 11): no tutor is set up here, so the strip names no tutor action
        // SAVE (2026-11-11): the strip asks first, so its places (Review, New list…) are its buttons and Remove is not yet one
        !menuItems.some((name) => /tutor/iu.test(name)) && menuItems.some((name) => /^Review\b/u.test(name)) && menuItems.some((name) => /^New list…/u.test(name)) &&
        !menuItems.some((name) => /^Remove\b/u.test(name)),
      `${menuItems.length} strip control(s): ${menuItems.join(' · ')}`,
    );
    // nothing was kept: Escape puts the strip away (its Remove, which stood here, needs a kept word)
    await page.keyboard.press('Escape');
    await page.waitForSelector('#seal-strip', { state: 'detached', timeout: 6000 }).catch(() => {});
    await focusProseOccurrence(page, word);
    await page.waitForTimeout(80);
    await page.screenshot({ path: resolve(SHOTS_DIR, '01-reader-focus-alternatives.png') });

    console.log('\n— reading, stage and page: parity and geometry');
    // Every layer is observed separately; setup never retries a missing stage.
    const tokenIndex = 2;
    // R3 (Grok 2029) · a slip drawn before its word's sense is at hand shows a quiet "…" (aria-busy, R2's contract) until it
    // is: the card is read once answered, up to 5 s, then asserted exactly as before (M-3)
    const popupProbe = async () => {
      await page.waitForFunction(() => document.getElementById('mini')?.getAttribute('aria-busy') !== 'true', null, { timeout: 5_000 }).catch(() => {});
      return page.evaluate(`(() => {
      const mini = document.getElementById('mini');
      const box = mini?.getBoundingClientRect();
      return { open: !!mini, reading: mini?.querySelector('.mini-reading')?.textContent ?? '', gloss: mini?.querySelector('.mini-gloss')?.textContent ?? '',
        save: mini?.querySelector('#mini-take')?.textContent ?? null, sentence: !!mini?.querySelector('.mini-sentence'),
        inside: !!box && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
        under: document.querySelectorAll('#reader .tok-en').length,
        bar: [...document.querySelectorAll('.teacher-door, #reader-context-save, #reader-teacher, #reader-sentence-practice')]
          .filter((node) => !node.closest('#mini') && node.getClientRects().length).length };
    })()`);
    };
    await openReader(page, base);
    await setRevealOnTouch(page);
    await centreWord(page, tokenIndex);
    const anchorBefore = await glyphBottom(page, tokenIndex);
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await touchAt(page, '#reader .tok.content', tokenIndex, 0, false);
    const readingOnly = await page.locator('#reader .tok.content').nth(tokenIndex).evaluate(node => ({ rung: node.dataset.ladderRung, visible: node.querySelectorAll('rt:not(.hidden-rt)').length, stage: !!document.getElementById('mini'), page: !!document.getElementById('sheet'), under: !!node.querySelector('.tok-en') }));
    check('pointer action one exposes only the reading', readingOnly.rung === 'reading' && readingOnly.visible > 0 && !readingOnly.stage && !readingOnly.page && !readingOnly.under, JSON.stringify(readingOnly));
    check('the reading reveal keeps its glyph anchor still', Math.abs(await glyphBottom(page, tokenIndex) - anchorBefore) < 2);
    await touchAt(page, '#reader .tok.content', tokenIndex, 0, false);
    // Ladder (John, 10-19, a spec change): pointer action two sets the word's English under it, its reading kept and no stage;
    // only once that rung is seen does action three open the stage
    await page.waitForFunction((i) => { const n = document.querySelectorAll('#reader .tok.content')[i];
      return n?.dataset.ladderRung !== 'reading' || !!document.getElementById('mini'); }, tokenIndex);
    const englishOnly = await page.locator('#reader .tok.content').nth(tokenIndex).evaluate(node => ({ rung: node.dataset.ladderRung,
      english: !!node.querySelector(':scope > .tok-en .tok-en-text'), visible: node.querySelectorAll('rt:not(.hidden-rt)').length,
      stage: !!document.getElementById('mini'), page: !!document.getElementById('sheet'), under: document.querySelectorAll('#reader .tok-en').length }));
    check('pointer action two sets the English under the word, its reading kept, no stage yet',
      englishOnly.rung === 'gloss' && englishOnly.english && englishOnly.visible > 0 && !englishOnly.stage && !englishOnly.page && englishOnly.under === 1,
      JSON.stringify(englishOnly));
    const rooms = await roomsBesideWord(page.locator('#reader .tok.content').nth(tokenIndex));
    const anchorAtEnglish = await glyphBottom(page, tokenIndex);
    await touchAt(page, '#reader .tok.content', tokenIndex, 0, false);
    await page.locator('#mini').waitFor();
    const firstPopup = await popupProbe();
    const firstReach = await tapGeometry(page, '#reader .tok.content', tokenIndex);
    check(
      // Ladder (John, 10-19, a spec change): the stage is action three, and "nothing under the word" becomes "only the word's
      // own English, which action two set" (one row in the whole text)
      'pointer action three opens the stage with the reading and meaning, and writes nothing under the word but its own English',
      firstPopup.open && firstPopup.reading && firstPopup.gloss && firstPopup.save === 'Save' && firstPopup.under === 1 && firstPopup.inside,
      JSON.stringify({ firstPopup, taps: tapAttempts.slice(-2) }),
    );
    // the word stays where it is on the screen. (A phone's sticky header grows by the chrome's 覚える door when a
    // word is chosen; the browser's scroll anchoring moves scrollY to keep the text still, so scrollY is not the measure.)
    await pageAtRest(page);
    const anchorAfter = await glyphBottom(page, tokenIndex);
    // (Ladder D7, merged 10-19: where neither side of the word has room for its card's kanji rows the text moves by what the
    // card records and no more; word-seat-support.mjs. The two rungs before the card move it under no condition.)
    const place = wordKeptItsPlace(rooms, await cardSeat(page), anchorAtEnglish - anchorAfter);
    check(
      'the touched word stays reachable beside its popup, its glyph anchor on screen within 2px',
      firstReach.reachesTarget && Math.abs(anchorAtEnglish - anchorBefore) < 2 && place.ok,
      JSON.stringify({ firstReach, anchorBefore, anchorAtEnglish, anchorAfter, scrollBefore, place }),
    );
    check('no sentence bar floats over the text; the sentence actions ride in the popup', firstPopup.bar === 0 && firstPopup.sentence,
      JSON.stringify(firstPopup));
    await touchAt(page, '#reader .tok.content', tokenIndex, 0, false);
    const secondState = await page.locator('#reader .tok.content').nth(tokenIndex).evaluate((node) => ({
      popup: Boolean(document.querySelector('#mini')), sheet: Boolean(document.querySelector('#sheet')),
      current: node.classList.contains('tok-current'), gloss: Boolean(node.querySelector('.tok-en')),
    }));
    // The fourth action (Ladder: it was the third) opens the page; Back restores the stage. The word's own English stays held
    // under it while its page stands (the visit keeps it for the way back to its stage)
    check(
      'a fourth action on the same word opens its full entry — the popup gone, the word\'s own English held under it, the word still the chosen one',
      secondState.sheet && !secondState.popup && secondState.gloss && secondState.current,
      JSON.stringify(secondState),
    );
    await page.locator(await entryCloseSelector(page)).click();
    await page.waitForFunction(() => !document.getElementById('sheet'));
    await page.locator('#mini').waitFor();
    const closedState = await page.locator('#reader .tok.content').nth(tokenIndex).evaluate((node) => ({
      popup: Boolean(document.querySelector('#mini')), sheet: Boolean(document.querySelector('#sheet')),
      current: node.classList.contains('tok-current'), lit: node.classList.contains('lit'),
    }));
    check(
      'Back from the entry restores its stage and reading on the chosen word',
      closedState.popup && !closedState.sheet && closedState.lit && closedState.current,
      JSON.stringify(closedState),
    );
    await page.keyboard.press('Escape');
    const bare = await page.locator('#reader .tok.content').nth(tokenIndex).evaluate(node => ({ rung: node.dataset.ladderRung, lit: node.classList.contains('lit'), stage: !!document.getElementById('mini'), page: !!document.getElementById('sheet') }));
    check('folding the restored stage returns to bare prose', !bare.rung && !bare.lit && !bare.stage && !bare.page, JSON.stringify(bare));
    await openWordStage(page, '#reader .tok.content', tokenIndex, false);
    const reopened = await popupProbe();
    check('a new visit reaches the same meaning through its reading rung', reopened.open && reopened.gloss === firstPopup.gloss && reopened.reading === firstPopup.reading, JSON.stringify(reopened));
    const pointerReceipts = await page.evaluate(
      `window.__KAIRO_INTERACTION__?.receipts?.filter((r) => r.action.kind === 'target.activate') ?? []`,
    );
    // Reading and stage activations retain pointer provenance on both visits.
    check(
      'pointer route emits target.activate envelopes with pointer provenance',
      pointerReceipts.length >= 2 && pointerReceipts.slice(-2).every((r) => r.provenance.modality === 'pointer'),
      `${pointerReceipts.length} receipt(s)`,
    );
    await page.keyboard.press('Escape');

    for (const scenario of [{ width: 320, settingsOpen: true }, { width: 390, settingsOpen: false }]) {
      await page.setViewportSize({ width: scenario.width, height: VIEWPORT.height });
      await openReader(page, base);
      await setRevealOnTouch(page);
      if (!scenario.settingsOpen) await page.locator('#dials-toggle').click();
      await centreWord(page, tokenIndex);
      const before = await glyphBottom(page, tokenIndex);
      const seat = await openWordStage(page, '#reader .tok.content', tokenIndex, false);
      const reach = await tapGeometry(page, '#reader .tok.content', tokenIndex);
      const shown = await popupProbe();
      const held = await glyphBottom(page, tokenIndex);
      const place = wordKeptItsPlace(seat?.rooms, await cardSeat(page), seat?.foot - held);
      check(`${scenario.width}px settings-${scenario.settingsOpen ? 'open' : 'closed'} selection stays reachable and still, and its popup fits the screen`,
        reach.reachesTarget && Math.abs(seat?.foot - before) < 2 && place.ok && shown.open && shown.inside,
        JSON.stringify({ before, atEnglish: seat?.foot, held, place, reach, shown }));
      const anchor = await glyphBottom(page, tokenIndex);
      const nextSeat = await openWordStage(page, '#reader .tok.content', tokenIndex + 1, false);
      const moved = await popupProbe();
      const after = await tapGeometry(page, '#reader .tok.content', tokenIndex + 1);
      // the text moves in one piece: by what the next word's card may ask for (wordKeptItsPlace), the first word with it
      const rose = nextSeat?.foot - await glyphBottom(page, tokenIndex + 1);
      const nextPlace = wordKeptItsPlace(nextSeat?.rooms, await cardSeat(page), rose);
      check(`${scenario.width}px the next word’s reading and stage move the popup there and keep both words still`,
        moved.open && moved.inside && after.reachesTarget && nextPlace.ok && Math.abs(after.scrollY - reach.scrollY - rose) < 2 &&
          Math.abs(anchor - await glyphBottom(page, tokenIndex) - rose) < 2, JSON.stringify({ moved, reach, after, nextPlace }));
    }
    await page.setViewportSize(VIEWPORT);

    await openReader(page, base);
    await setRevealOnTouch(page);
    const keyboardWord = page.locator('#reader .tok.content').nth(tokenIndex);
    await focusProseOccurrence(page, keyboardWord);
    const keyboardFocusable = await page.evaluate(
      `document.activeElement?.matches('#reader .tok.content') ?? false`,
    );
    let keyboardPopup = null;
    if (keyboardFocusable) {
      await page.keyboard.press('Enter');
      const reading = await keyboardWord.evaluate(node => ({ rung: node.dataset.ladderRung, visible: node.querySelectorAll('rt:not(.hidden-rt)').length, stage: !!document.getElementById('mini'), focused: document.activeElement === node }));
      check('keyboard Enter first reveals reading and keeps the selected occurrence', reading.rung === 'reading' && reading.visible > 0 && !reading.stage && reading.focused, JSON.stringify(reading));
      // Ladder (John, 10-19, a spec change): the second Enter sets the English under the word, the keyboard staying on it; the
      // third, taken only once that rung is seen, opens the stage
      await page.keyboard.press('Enter');
      await keyboardWord.evaluate((node) => new Promise((done) => { const t0 = performance.now(); const tick = () => (node.dataset.ladderRung !== 'reading' || document.getElementById('mini') || performance.now() - t0 > 5000 ? done() : requestAnimationFrame(tick)); tick(); }));
      const englishKey = await keyboardWord.evaluate(node => ({ rung: node.dataset.ladderRung, english: !!node.querySelector(':scope > .tok-en .tok-en-text'),
        stage: !!document.getElementById('mini'), focused: document.activeElement === node }));
      check('keyboard Enter next sets the English under the word and keeps the selected occurrence',
        englishKey.rung === 'gloss' && englishKey.english && !englishKey.stage && englishKey.focused, JSON.stringify(englishKey));
      await page.keyboard.press('Enter');
      await page.waitForSelector('#mini');
      // R3 · the stage is read once answered (aria-busy cleared, up to 5 s), as popupProbe reads the pointer's (M-3)
      await page.waitForFunction(() => document.getElementById('mini')?.getAttribute('aria-busy') !== 'true', null, { timeout: 5_000 }).catch(() => {});
      keyboardPopup = await page.evaluate(`({ focus: document.activeElement?.id ?? null, gloss: document.querySelector('#mini .mini-gloss')?.textContent ?? '' })`);
      await page.keyboard.press('Escape');
    }
    const keyboardBack = await page.evaluate(`({ word: document.activeElement?.matches('#reader .tok.content') ?? false,
      popup: !!document.getElementById('mini'), sheet: !!document.getElementById('sheet') })`);
    const keyboardReceipts = await page.evaluate(
      `window.__KAIRO_INTERACTION__?.receipts?.filter((r) => r.action.kind === 'target.activate') ?? []`,
    );
    check(
      'keyboard/switch-shaped reading then stage matches pointer meaning, focus on Save; Escape returns to the word',
      keyboardFocusable && keyboardPopup?.focus === 'mini-take' && keyboardPopup.gloss === firstPopup.gloss && keyboardBack.word && !keyboardBack.popup && !keyboardBack.sheet,
      `focusable=${keyboardFocusable} popup=${JSON.stringify(keyboardPopup)} back=${JSON.stringify(keyboardBack)}`,
    );
    check(
      'keyboard route differs only in provenance',
      keyboardReceipts.length >= 1 && keyboardReceipts.at(-1).provenance.modality === 'keyboard',
      `${keyboardReceipts.length} receipt(s)`,
    );

    console.log('\n— particle rhythm and direct accessible door');
    await openReader(page, base);
    const particle = page.locator('#reader .tok.particle').first();
    await touchAt(page, '#reader .tok.particle');
    // R4 (09b5e2a7): a particle uses the same quick-lookup door as every word; it never opens the sheet and never lights a
    // reading. Ladder (John, 10-19, a spec change): like every kana word, its first tap sets its English (its role) under
    // it, and the next, taken only once that rung is seen, opens its quick look (its role and 助詞へ)
    await particle.evaluate((node) => new Promise((done) => { const t0 = performance.now(); const tick = () => (node.dataset.ladderRung || document.getElementById('mini') || performance.now() - t0 > 5000 ? done() : requestAnimationFrame(tick)); tick(); }));
    const particleEnglish = await particle.evaluate((node) => ({ rung: node.dataset.ladderRung ?? null, english: !!node.querySelector(':scope > .tok-en .tok-en-text'),
      stage: !!document.getElementById('mini'), sheet: !!document.getElementById('sheet'), reveal: node.classList.contains('lit') }));
    check('particle pointer tap first sets its role in English under it, never the sheet, a reveal or a stage',
      particleEnglish.rung === 'gloss' && particleEnglish.english && !particleEnglish.stage && !particleEnglish.sheet && !particleEnglish.reveal,
      JSON.stringify(particleEnglish));
    if (particleEnglish.rung === 'gloss') {
      await touchAt(page, '#reader .tok.particle');
      await page.locator('#mini').waitFor({ timeout: 5000 }).catch(() => {});
    }
    const particleTap = {
      sheet: await page.locator('#sheet').count(),
      reveal: await particle.evaluate((node) => node.classList.contains('lit')),
      quickLook: await page.locator('#mini [data-action="entry.open"][data-target-kind="particle"]').count(),
    };
    check(
      'particle pointer tap (its second, Ladder) opens its quick look, never the sheet or a reveal',
      particleTap.sheet === 0 && !particleTap.reveal && particleTap.quickLook === 1,
      JSON.stringify(particleTap),
    );
    // Escape on the particle puts its quick look away, as a learner would, before the next door
    await particle.press('Escape');
    check('Escape on the particle closes its quick look', (await page.locator('#mini').count()) === 0);
    // a fresh particle, from the keyboard: the strip (Shift+F10) carries its full entry
    await focusProseOccurrence(page, page.locator('#reader .tok.particle').nth(1));
    await page.keyboard.press('Shift+F10');
    await page.waitForSelector('#seal-strip', { timeout: 6000 }).catch(() => {});
    const particleDoor = page.locator('#seal-strip [data-strip-action="entry"]');
    const hasParticleDoor = (await particleDoor.count()) === 1;
    if (hasParticleDoor) await particleDoor.click();
    check(
      'particle exposes a keyboard/switch/screen-reader full-entry alternative',
      hasParticleDoor && (await page.locator('#sheet[data-node^="particle:"]').count()) === 1,
      `direct door=${hasParticleDoor}`,
    );
    if (await page.locator('#sheet').count()) await page.keyboard.press('Escape');

    console.log('\n— named modal sheet focus lifecycle');
    await openReader(page, base);
    const invoker = page.locator('#reader .tok.content').nth(2);
    await focusProseOccurrence(page, invoker);
    const invokerIndex = await invoker.getAttribute('data-index');
    await openWordDialog(page);
    const dialog = await page.evaluate(`(() => {
      const sheet = document.querySelector('#sheet');
      const focusables = [...sheet.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')]
        .filter((node) => !node.disabled && node.offsetParent !== null);
      return {
        role: sheet.getAttribute('role'),
        modal: sheet.getAttribute('aria-modal'),
        name: sheet.getAttribute('aria-label') || sheet.getAttribute('aria-labelledby'),
        focusInside: sheet.contains(document.activeElement),
        focusables: focusables.length,
      };
    })()`);
    check(
      'entry sheet is a named modal dialog and receives focus',
      dialog.role === 'dialog' && dialog.modal === 'true' && Boolean(dialog.name) && dialog.focusInside,
      JSON.stringify(dialog),
    );
    await page.evaluate(`(() => {
      const sheet = document.querySelector('#sheet');
      const nodes = [...sheet.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')]
        .filter((node) => !node.disabled && node.offsetParent !== null);
      nodes.at(-1)?.focus();
    })()`);
    // the page's three outside tools (Notes, the report sign, the look seal) extend its ring (look-seal.js): from the last
    // control the keyboard walks over them and comes back to the page's first, and never reaches the room underneath
    const walked = [];
    for (let step = 0; step < 4; step += 1) {
      await page.keyboard.press('Tab');
      walked.push(await page.evaluate(() => {
        const here = document.activeElement;
        if (document.querySelector('#sheet')?.contains(here)) return 'page';
        return here?.matches('#prototype-open, #bunki-report-bug, #bunki-look-seal') ? 'tool' : `outside: ${here?.id || here?.className || here?.tagName}`;
      }));
      if (walked.at(-1) === 'page') break;
    }
    check('Tab is contained inside the modal sheet and its own three tools', walked.at(-1) === 'page' && walked.slice(0, -1).every((at) => at === 'tool'), JSON.stringify(walked));
    // …and Escape is the page's from a tool too: one step back onto the tool, where the ring has one
    if (walked.length > 1) await page.keyboard.press('Shift+Tab');
    await page.waitForTimeout(280);
    await page.screenshot({ path: resolve(SHOTS_DIR, '02-named-entry-dialog.png') });
    await page.keyboard.press('Escape');
    // the closed sheet hands focus back on the next animation frame (restoreDialogInvoker): wait for that frame, as
    // reader-doors does, instead of a fixed beat the renderer can miss (a late frame read as body, 2026-10-15). The
    // read after it is the same oracle: focus on the invoking token, or the row fails.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const returnProbe = await page.evaluate(`({
      closed: !document.querySelector('#sheet'),
      returned: document.activeElement?.matches('#reader .tok.content[data-index="${invokerIndex}"]') ?? false,
      // where focus landed instead, for the record
      active: document.activeElement ? document.activeElement.tagName.toLowerCase() + (document.activeElement.id ? '#' + document.activeElement.id : '') + '.' + [...document.activeElement.classList].join('.') + '[' + (document.activeElement.dataset?.index ?? '') + ']' : null,
      invoker: '${invokerIndex}',
    })`);
    check(
      'Escape dismisses the sheet and returns focus to its invoking token',
      returnProbe.closed && returnProbe.returned,
      JSON.stringify(returnProbe),
    );

    console.log('\n— meaningful reduced motion');
    const reducedContext = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    // This is an existing-device journey; G3's fresh-device demonstration has its own verifier.
    await reducedContext.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
    await reducedContext.clock.setSystemTime(SHELF_DAY);
    const reducedPage = await reducedContext.newPage();
    await openReader(reducedPage, base);
    await openWordDialog(reducedPage);
    const motion = await reducedPage.evaluate(`(() => {
      const describe = (selector) => {
        const node = document.querySelector(selector);
        if (!node) return null;
        const style = getComputedStyle(node);
        return {
          animationName: style.animationName,
          animationDuration: style.animationDuration,
          animations: node.getAnimations().filter(animation => animation.effect?.target === node).map(animation => ({
            name: animation.animationName,
            timing: animation.effect.getTiming(),
            properties: animation.effect.getKeyframes().map(frame => Object.keys(frame).filter(key => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))),
          })),
          transitionDuration: style.transitionDuration,
          scrollBehavior: style.scrollBehavior,
        };
      };
      return { sheet: describe('#sheet'), scrims: document.querySelectorAll('.scrim').length, ruby: describe('#reader rt'),
        cuts: document.getAnimations().filter(animation => animation.id === 'kairo-cut' || /\((word-hero|kairo-paper|kairo-page)\)/.test(String(animation.effect?.pseudoElement || ''))).length
          + document.querySelectorAll('.cut-word').length,
        ambient: document.getAnimations().filter(animation => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity).length };
    })()`);
    // one hand (slice C): the one reduced-motion rule gives every surviving surface a 120 ms
    // opacity cross-fade (--motion-room under reduce); the dialog is read exactly, as before. G1 (2026-10-16): the entry
    // is a whole-screen page with no dimming layer at all, so there is no scrim to cross-fade — none may exist — and the
    // page's match cut never starts under reduced motion: the page alone cross-fades. G1b: the cut is one travelling word
    // (.cut-word, animation 'kairo-cut'); under reduced motion neither it nor any of G1's view-transition names may run
    const crossfade = entry => entry && entry.animationName === 'feel-fade' && entry.animationDuration === '0.12s'
      && entry.animations.length === 1 && entry.animations.every(animation =>
        animation.name === 'feel-fade' && animation.timing.iterations === 1
        && animation.timing.duration === 120 && animation.timing.delay >= 0
        && animation.timing.delay + animation.timing.duration <= 120
        && animation.properties.length >= 2
        && animation.properties.every(properties => properties.length === 1 && properties[0] === 'opacity'));
    const stationary = [motion.sheet, motion.ruby].every(entry => entry
      && entry.transitionDuration === '0s' && entry.scrollBehavior === 'auto');
    const still = stationary && crossfade(motion.sheet) && motion.scrims === 0 && motion.cuts === 0
      && (motion.ruby.animationName === 'none' || motion.ruby.animationDuration === '0s')
      && motion.ambient === 0;
    check('reduced-motion keeps the page\'s exact short opacity-only crossfade — no dimming layer, no view transition — and removes movement', still, JSON.stringify(motion));
    await reducedPage.screenshot({ path: resolve(SHOTS_DIR, '03-reduced-motion-dialog.png') });
    await reducedContext.close();

    console.log('\n— the one press');
    // One hand (slice C, 2026-10-15): every control answers the finger the same way. The one press
    // rule in editorial.css dims a control to .55 and nothing moves under the finger. Two reads:
    // the stylesheets themselves (no :active rule may declare a transform, translate or scale;
    // exactly one declares an opacity, and it is .55, in editorial.css), and a live hold on the
    // three families John presses most — a primary button, a chip and a door.
    const pressContext = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    // This is an existing-device journey; G3's fresh-device demonstration has its own verifier.
    await pressContext.addInitScript(() => { localStorage.setItem('kairo-word-ladder-demo-v1', '1'); });
    await pressContext.clock.setSystemTime(SHELF_DAY);
    const pressPage = await pressContext.newPage();
    await openReader(pressPage, base);
    const pressRules = await pressPage.evaluate(`(() => {
      const presses = [];
      const walk = (rules, sheet) => {
        for (const rule of rules) {
          if (rule instanceof CSSStyleRule && rule.selectorText.includes(':active')) {
            const transform = rule.style.getPropertyValue('transform').trim();
            const moves = [transform !== 'none' && transform, rule.style.getPropertyValue('translate').trim(), rule.style.getPropertyValue('scale').trim()].filter(Boolean);
            presses.push({ sheet, selector: rule.selectorText.slice(0, 90), moves: moves.join(' '), opacity: rule.style.getPropertyValue('opacity').trim(), unpressed: rule.selectorText.includes(':hover:not(:active)') });
          }
          if (rule.cssRules) walk(rule.cssRules, sheet);
        }
      };
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        walk(rules, (sheet.href || 'inline').split('/').pop());
      }
      return presses;
    })()`);
    const movingPresses = pressRules.filter((rule) => rule.moves);
    const dimPresses = pressRules.filter((rule) => rule.opacity);
    check(
      'one press: no :active rule in any loaded stylesheet moves its control (transform, translate or scale)',
      pressRules.length > 0 && movingPresses.length === 0,
      movingPresses.length ? JSON.stringify(movingPresses.slice(0, 4)) : `${pressRules.length} :active rules read, none moves`,
    );
    // The two bars answer the finger with the stamp, not with the dim (bars.css, 2026-12-30): a held word of a bar
    // stands on the stamp's ground and a held station in its frame, both at full strength. So bars.css names an
    // opacity under :active in exactly two rules, and neither dims a held control: one keeps it at 1, the other is the
    // pointer's lightening (.58), which holds only while nothing is pressed (:hover:not(:active)).
    const housePresses = dimPresses.filter((rule) => rule.sheet !== 'bars.css');
    const barPresses = dimPresses.filter((rule) => rule.sheet === 'bars.css');
    const barsStayFull = barPresses.length === 2
      && barPresses.filter((rule) => rule.opacity === '1' && !rule.unpressed).length === 1
      && barPresses.filter((rule) => rule.opacity === '0.58' && rule.unpressed).length === 1;
    check(
      'one press: exactly one :active rule dims, to .55, and it lives in editorial.css',
      housePresses.length === 1 && housePresses[0].opacity === '0.55' && housePresses[0].sheet === 'editorial.css' && barsStayFull,
      JSON.stringify(dimPresses),
    );
    // a real hold on the control: read it while it is held. A pointer press (mouse down) is what
    // Chromium maps to :active deterministically; a synthetic touchStart alone never reaches it,
    // since that needs the browser's gesture pipeline — on the phone the shell's touch listener
    // gives iOS the same :active this rule styles.
    const holdSample = async (page, family, selector) => {
      await page.locator(selector).first().waitFor({ state: 'visible', timeout: 10_000 });
      // a surface may redraw once more as its data lands (the sheet does): let it settle, then
      // scroll without Playwright's stability wait, which a swapped node would fail
      await page.waitForTimeout(400);
      const candidates = page.locator(selector);
      const count = await candidates.count();
      for (let i = 0; i < count; i += 1) {
        const target = candidates.nth(i);
        if (!(await target.isVisible())) continue;
        await target.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForTimeout(120);
        // the press must land on the control itself, not on a scrim or a dock over it
        const reach = await target.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          const x = rect.x + rect.width / 2;
          const y = rect.y + rect.height / 2;
          const hit = document.elementFromPoint(x, y);
          return { x, y, reaches: hit === node || node.contains(hit), disabled: node.matches(':disabled, [aria-disabled="true"]') };
        });
        if (!reach.reaches || reach.disabled) continue;
        await page.mouse.move(reach.x, reach.y);
        await page.mouse.down();
        await page.waitForTimeout(260);
        const held = await target.evaluate((node) => {
          const style = getComputedStyle(node);
          return { active: node.matches(':active'), opacity: style.opacity, transform: style.transform, ground: style.backgroundImage };
        });
        // the finger lifts off to the side: the control is released without being clicked
        await page.mouse.move(2, 2);
        await page.mouse.up();
        await page.waitForTimeout(260);
        const released = await target.evaluate((node) => ({ active: node.matches(':active'), opacity: getComputedStyle(node).opacity, ground: getComputedStyle(node).backgroundImage }));
        return { family, selector, candidate: i, held, released };
      }
      return { family, selector, held: null, released: null, reason: 'no reachable control' };
    };
    const pressed = [];
    await openWordDialog(pressPage);
    // S · the page's primary is its one Save in the bar (button.save-one); the foot's 覚える (.take) it pinned is gone
    pressed.push(await holdSample(pressPage, 'primary button', '#sheet .save-one:visible'));
    await pressPage.keyboard.press('Escape');
    await pressPage.waitForSelector('#sheet', { state: 'detached' });
    pressed.push(await holdSample(pressPage, 'chip', '#app main .chip:visible'));
    // Learn is a station on a phone; the head's own door stands only where there are no stations
    await pressPage.locator('#tab-dojo:visible, #tab-learn:visible, #chrome-dojo:visible').first().click();
    pressed.push(await holdSample(pressPage, 'door', '.study-door:visible'));
    const samePress = (sample) => sample.held && sample.held.active && sample.held.opacity === '0.55' && sample.held.transform === 'none'
      && !sample.released.active && sample.released.opacity === '1';
    // the page's Save stands in the sheet's bar, and a bar stamps: full strength on the stamp's ground while held, none after
    const stamped = (sample) => sample.held && sample.held.active && sample.held.opacity === '1' && sample.held.transform === 'none'
      && sample.held.ground.startsWith('linear-gradient(') && !sample.released.active && sample.released.opacity === '1' && sample.released.ground === 'none';
    check(
      'one press: a held chip and door dim to .55 without moving and let go to 1; the Save in the bar is stamped at full strength instead and lets go to no stamp',
      pressed.length === 3 && stamped(pressed[0]) && pressed.slice(1).every(samePress),
      JSON.stringify(pressed),
    );
    await pressContext.close();

    // Quiet-label contrast across the exact ten public worlds and the retained
    // legacy-only 殻 world. The WCAG contrast
    // variant once pinned light-world ink values that sank every label into
    // the 夜 ground at ~1.2:1 (operator's phone, 2026-08-11) — this walk
    // measures the real composited colors so no world can regress silently.
    // Since P1 the walk ALSO measures the S1 living-paper amplitude law
    // (rebuild spec §2 S1): the grown texture's luminance must stay within
    // ±3% of the flat --ground it hangs over — measured as RMS deviation on
    // the WCAG relative-luminance scale — so the ratios measured here keep
    // describing what the eye actually meets.
    const themePage = await context.newPage();
    const WORLDS = [
      'sumi',
      'shu',
      'iwa',
      'rokusho',
      'yoru',
      'hokusai',
      'akafuji',
      'nami',
      'keyblock',
      'hakuu',
      'kaku',
    ];
    for (const theme of WORLDS) {
      await openReader(themePage, base);
      await themePage.evaluate(`localStorage.setItem('kairo-theme', '${theme}')`);
      await themePage.reload();
      await openReader(themePage, base);
      await openQuietLabelDialog(themePage);
      const ratios = await quietLabelRatios(themePage);
      const values = Object.values(ratios);
      check(
        `quiet sheet labels meet 4.5:1 in the ${theme} world`,
        values.length === 2 && values.every((r) => r >= 4.5),
        Object.entries(ratios)
          .map(([sel, r]) => `${sel.replace('#sheet .', '')} ${r.toFixed(2)}:1`)
          .join(' · '),
      );
      // the paper grows off the interaction beat — wait for the data-URL
      await themePage
        .waitForFunction(
          `getComputedStyle(document.documentElement).getPropertyValue('--paper-url').includes('data:')`,
          null,
          { timeout: 15000 },
        )
        .catch(() => {});
      const paper = await themePage.evaluate(`(async () => {
        const raw = getComputedStyle(document.documentElement).getPropertyValue('--paper-url').trim();
        const m = raw.match(/url\\("?(data:[^")]+)"?\\)/);
        if (!m) return { missing: true };
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = m[1]; });
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        const data = g.getImageData(0, 0, cv.width, cv.height).data;
        const f = new Float64Array(256);
        for (let i = 0; i < 256; i++) {
          const c = i / 255;
          f[i] = c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        }
        const groundRgb = getComputedStyle(document.body).backgroundColor.match(/[\\d.]+/g).map(Number);
        const L0 = 0.2126 * f[groundRgb[0]] + 0.7152 * f[groundRgb[1]] + 0.0722 * f[groundRgb[2]];
        let sum = 0; let sumSq = 0; let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          const L = 0.2126 * f[data[i]] + 0.7152 * f[data[i + 1]] + 0.0722 * f[data[i + 2]];
          const d = L - L0;
          sum += d; sumSq += d * d; n += 1;
        }
        return { mean: sum / n, rms: Math.sqrt(sumSq / n), ground: groundRgb.join(','), px: n };
      })()`);
      check(
        `living paper stays within ±3% of --ground in the ${theme} world`,
        !paper.missing && Math.abs(paper.mean) <= 0.03 && paper.rms <= 0.03,
        paper.missing
          ? 'no --paper-url grown'
          : `mean ${(paper.mean * 100).toFixed(2)}% · rms ${(paper.rms * 100).toFixed(2)}% vs ground rgb(${paper.ground}) over ${paper.px}px`,
      );
    }
    await themePage.close();

    check('real walk requested no missing Corridor assets', misses.length === 0, misses.join(', '));
    check('real walk emitted no console/page errors', errors.length === 0, errors.join(' | '));

    await context.close();
  } finally {
    await browser.close();
    server.close();
  }

  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim();
  const report = {
    schemaVersion: 1,
    runId: process.env.KAIRO_GATE_RUN_ID || randomUUID(),
    verifierSha256: createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
    artifact: { path: CORRIDOR_DIR, sha256: JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'build-identity.json'), 'utf8')).artifactSha256 },
    runtime: { engine: 'chromium', version: browser.version() },
    fullAcceptance: failures === 0,
    verifier: 'verify-corridor-accessibility.mjs',
    head,
    chromium: process.env.CHROMIUM_PATH || 'playwright-default',
    viewport: VIEWPORT,
    summary: { total: results.length, passed: results.length - failures, failed: failures },
    results,
    screenshots: [
      'screenshots/01-reader-focus-alternatives.png',
      'screenshots/02-named-entry-dialog.png',
      'screenshots/03-reduced-motion-dialog.png',
    ],
  };
  writeFileSync(resolve(EVIDENCE_DIR, 'verification-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\n${report.summary.passed}/${report.summary.total} checks passed`);
  console.log(`report → ${resolve(EVIDENCE_DIR, 'verification-report.json')}`);
  return failures === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(2);
  },
);
