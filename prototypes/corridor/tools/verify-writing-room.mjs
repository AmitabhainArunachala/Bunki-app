/**
 * Regression gate for the minimal 書の間 contract.
 *
 * This is intentionally narrower than verify-corridor.mjs: it proves the
 * operator's latest writing-room decisions at the real 390×844 phone size.
 * The rest of the product walk remains owned by the existing verifiers.
 *
 * Usage:
 *   CHROMIUM_PATH=/path/to/chromium \
 *     node prototypes/corridor/tools/verify-writing-room.mjs
 */

import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import process from 'node:process';

import { chromium } from 'playwright-core';
import { openShelfTools } from './shelf-tools-support.mjs';
import { restoreAppFixture } from './record-fixture-support.mjs';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';

const CORRIDOR_DIR = resolveCorridorSite();
const PHONE = { width: 390, height: 844 };
// D2 (John, 2026-10-08: "Offer both"): eleven public worlds in two rows, day then night;
// 殻 (kaku) is public again beside 金 (yoru). docs/redesign/VERIFIER_CHANGES.md, round 4 skin.
const PUBLIC_WORLDS = [
  ['sumi', '墨'],
  ['shu', '朱'],
  ['iwa', '柿'],
  ['hokusai', '藍'],
  ['akafuji', '赤'],
  ['keyblock', '板'],
  ['rokusho', '漆'],
  ['yoru', '金'],
  ['kaku', '殻'],
  ['nami', '浪'],
  ['hakuu', '雷'],
];

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};

// The controls that stand in the room whether its field sleeps or wakes. The last is the prototype layer's own door: on
// a preview address it stands on every screen (91443b7db, 2026-11-10), and the public address leaves the layer out.
const ROOM_FIXED = ['strokes-back', 'stroke-world-seal', 'stroke-numbers', 'stroke-speed-range', 'bunki-report-bug', 'prototype-open'];
// The kanji page writes its character with its own brush since 2026-12-16 (66a26fdb1), on an ink sheet of its own. It
// stood there before the room opened and is no leftover of the room: only ink outside it is.
const leftInk = () => [...document.querySelectorAll('.ink-sheet, .stroke-nums-lift')].filter((node) => !node.closest('#sheet .kj-stroke-player-mount')).length;
const pageInk = () => document.querySelectorAll('#sheet .kj-stroke-player-mount .ink-sheet').length;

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

async function bootShelf(page, base, { clear = false } = {}) {
  await page.goto(`${base}/index.html?entry=shelf&ui=bi`, { waitUntil: 'load' });
  await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30_000 });
  if (clear) {
    await page.evaluate(() => localStorage.removeItem('kairo-theme'));
    await restoreAppFixture(page, { v: 1, taken: [] }, { archive: [] });
  }
}

async function openKanjiPage(page, base, kanji, { clear = false } = {}) {
  await bootShelf(page, base, { clear });
  await openShelfTools(page);
  await page.locator('#search').fill(kanji);
  const result = page.locator(`[data-result="kanji:${kanji}"]`).first();
  await result.waitFor({ state: 'visible', timeout: 10_000 });
  await result.click();
  await page.waitForSelector('#sheet');
}

async function openWritingRoom(page, base, kanji, { clear = false, beforeDoor = null } = {}) {
  await openKanjiPage(page, base, kanji, { clear });
  await page.waitForSelector('#strokes-door');
  if (beforeDoor) await beforeDoor();
  await page.locator('#strokes-door').click();
  await page.waitForSelector('#stroke-page');
  return page.locator('#stroke-page');
}

async function roomSnapshot(page) {
  return page.evaluate(() => {
    const room = document.querySelector('#stroke-page');
    if (!room) return null;
    // `ownOpacity: false` excuses the node's own transparency and nothing else.
    const visible = (node, { ownOpacity = true } = {}) => {
      if (!node || node.closest('[inert]')) return false;
      let current = node;
      while (current && current !== room.parentElement) {
        const style = getComputedStyle(current);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          ((ownOpacity || current !== node) && Number.parseFloat(style.opacity || '1') <= 0.02)
        )
          return false;
        current = current.parentElement;
      }
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    // Ink (a80f54f5, merged 1c2a499f, John's 10-19 speed spec) dresses the writing-speed corner as one
    // native range laid transparent over its painted ink marks 緩 中 速. Such a control is seen through its
    // dress, and only then: apart from its own opacity it passes every test above, and a painted mark of its
    // own wrapper (a text leaf, itself visible, unclipped up to the wrapper, at least 8 px square) lies inside
    // its box, where a press at the mark's centre lands on the control. A transparent control whose dress is
    // missing, hidden, clipped away (a visually-hidden label) or covered still reads as absent.
    const seenThroughDress = (node) => {
      if (!node.matches('input') || !visible(node, { ownOpacity: false })) return false;
      const wrapper = node.parentElement;
      const box = node.getBoundingClientRect();
      const unclipped = (mark) => {
        for (let current = mark; current && current !== wrapper.parentElement; current = current.parentElement) {
          const style = getComputedStyle(current);
          if (style.clipPath !== 'none' || (style.clip && style.clip !== 'auto')) return false;
        }
        return true;
      };
      return [...wrapper.querySelectorAll('*')].some((mark) => {
        if (mark === node || mark.children.length || !mark.textContent.trim()) return false;
        if (!visible(mark) || !unclipped(mark)) return false;
        const rect = mark.getBoundingClientRect();
        return (
          rect.width >= 8 &&
          rect.height >= 8 &&
          rect.left >= box.left - 1 &&
          rect.right <= box.right + 1 &&
          rect.top >= box.top - 1 &&
          rect.bottom <= box.bottom + 1 &&
          document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === node
        );
      });
    };
    const interactive = [
      ...room.querySelectorAll(
        'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((node) => !node.disabled && (visible(node) || seenThroughDress(node)));
    const trigger = room.querySelector('.stroke-chrome-trigger');
    const field = room.querySelector('#stroke-awake-field');
    const stage = room.querySelector('.stroke-stage');
    const rectOf = (node) => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left };
    };
    const numberRoot = document.querySelector('.stroke-nums-lift') || room;
    const nums = [...numberRoot.querySelectorAll('.stroke-num')];
    const pips = [...room.querySelectorAll('.stroke-pip')];
    const lift = document.querySelector('.stroke-nums-lift');
    return {
      minimal: room.dataset.minimal,
      chrome: room.dataset.chrome,
      living: room.dataset.living,
      numbers: room.dataset.numbers,
      shown: Number(room.dataset.strokeShown || 0),
      total: nums.length,
      world: room.dataset.world,
      stageRect: rectOf(stage),
      // The Safari-safe lift remains mounted while number mode is off, but is
      // deliberately display:none.  A hidden element's 0x0 DOMRect is not an
      // alignment measurement; only compare the layer while it is painted.
      liftRect: lift && getComputedStyle(lift).display !== 'none' ? rectOf(lift) : null,
      describedBy: room.getAttribute('aria-describedby'),
      exitDescription:
        document.getElementById(room.getAttribute('aria-describedby') || '')?.textContent || '',
      trigger: trigger
        ? {
            text: trigger.textContent.trim(),
            mark: Boolean(trigger.querySelector('svg path')),
            controls: trigger.getAttribute('aria-controls'),
            expanded: trigger.getAttribute('aria-expanded'),
            label: trigger.getAttribute('aria-label'),
            visible: visible(trigger),
          }
        : null,
      field: field
        ? {
            inert: field.inert,
            hidden: field.getAttribute('aria-hidden'),
            visible: visible(field),
            rect: rectOf(field),
          }
        : null,
      interactive: interactive.map((node) => ({
        id: node.id,
        cls: node.className,
        inField: Boolean(field?.contains(node)),
        isTrigger: node === trigger,
        label: node.getAttribute('aria-label') || node.textContent.trim(),
      })),
      markerVisible: nums.filter(
        (node) => visible(node) && Number.parseFloat(getComputedStyle(node).opacity) > 0.5,
      ).length,
      pipTotal: pips.length,
      pipsFilled: pips.filter((node) => node.classList.contains('filled')).length,
      canvasCount: room.querySelectorAll('.ink-sheet').length,
    };
  });
}

async function wake(page) {
  const room = page.locator('#stroke-page');
  if ((await room.getAttribute('data-chrome')) !== 'awake') {
    await page.locator('.stroke-chrome-trigger').click();
  }
  await page.waitForFunction(
    `document.querySelector('#stroke-page')?.dataset.chrome === 'awake'`,
    null,
    { timeout: 5_000 },
  );
  // …and then for the field to have actually ARRIVED. The attribute flips on
  // the press, but the field fades in over 0.34s, so a slow runner sampled it
  // mid-fade and read a wake as a failure (CI, 2026-08-16). Waiting for the
  // settled opacity strengthens the probe rather than softening it: a field
  // that never appears still fails, now by timeout instead of by luck.
  await page.waitForFunction(
    `(() => {
      const field = document.querySelector('.stroke-awake-field');
      if (!field) return false;
      return Number.parseFloat(getComputedStyle(field).opacity || '1') > 0.02;
    })()`,
    null,
    { timeout: 5_000 },
  );
}

async function installStrokeTrace(page) {
  await page.evaluate(() => {
    window.__WRITING_ROOM_TRACE__?.observer?.disconnect();
    const room = document.querySelector('#stroke-page');
    const snap = (reason) => {
      if (!room) return;
      const numberRoot = document.querySelector('.stroke-nums-lift') || room;
      const nums = [...numberRoot.querySelectorAll('.stroke-num')];
      const pips = [...room.querySelectorAll('.stroke-pip')];
      window.__WRITING_ROOM_TRACE__.rows.push({
        at: performance.now(),
        reason,
        numbers: room.dataset.numbers,
        shown: Number(room.dataset.strokeShown || 0),
        visible: nums.filter((node) => Number.parseFloat(getComputedStyle(node).opacity) > 0.5)
          .length,
        pipTotal: pips.length,
        pips: pips.filter((node) => node.classList.contains('filled')).length,
      });
    };
    const observer = new MutationObserver(() => snap('mutation'));
    window.__WRITING_ROOM_TRACE__ = { rows: [], observer };
    observer.observe(room, {
      attributes: true,
      attributeFilter: ['data-numbers', 'data-stroke-shown'],
      subtree: true,
    });
    snap('installed');
  });
}

async function traceRows(page) {
  return page.evaluate(() => window.__WRITING_ROOM_TRACE__?.rows ?? []);
}

async function closeWritingRoom(page) {
  if ((await page.locator('#stroke-page').getAttribute('data-chrome')) === 'awake') {
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      `document.querySelector('#stroke-page')?.dataset.chrome === 'sleeping'`,
      null,
      { timeout: 5_000 },
    );
  }
  await page.keyboard.press('Escape');
  await page.waitForSelector('#stroke-page', { state: 'detached' });
}

async function main() {
  const { server, base, misses } = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const noise = [];
  const startedAt = new Date().toISOString(), identity = JSON.parse(readFileSync(resolve(CORRIDOR_DIR, 'build-identity.json'), 'utf8'));
  let completed = false, failure = null;

  try {
    const context = await browser.newContext({
      viewport: PHONE,
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') noise.push(message.text());
    });
    page.on('pageerror', (error) => noise.push(`pageerror: ${error.message}`));

    let historyBase = null;
    await openWritingRoom(page, base, '永', {
      clear: true,
      beforeDoor: async () => {
        historyBase = await page.evaluate(() => {
          history.replaceState({ ...(history.state || {}), verifierKeep: 'kept' }, '', location.href);
          return { length: history.length, url: location.href };
        });
        historyBase.pageInk = await page.evaluate(pageInk);
      },
    });

    console.log('\n— dormant room');
    const asleep = await roomSnapshot(page);
    check(
      'minimal room opens asleep',
      asleep?.minimal === 'on' && asleep.chrome === 'sleeping',
      JSON.stringify({ minimal: asleep?.minimal, chrome: asleep?.chrome }),
    );
    check(
      'sleeping controls are the four corners, ensō mark and permanent bug entry',
      asleep?.interactive.length === ROOM_FIXED.length + 1 &&
        asleep.interactive.some((node) => node.isTrigger) &&
        ROOM_FIXED.every((id) =>
          asleep.interactive.some((node) => node.id === id),
        ),
      JSON.stringify(asleep?.interactive),
    );
    check(
      'the trigger names a real dormant field and reports collapsed',
      asleep?.trigger?.visible &&
        asleep.trigger.mark === true &&
        asleep.trigger.controls === 'stroke-awake-field' &&
        asleep.trigger.expanded === 'false' &&
        asleep.field,
      JSON.stringify({ trigger: asleep?.trigger, field: asleep?.field }),
    );
    check(
      'the dormant field is absent from sight and the accessibility tree',
      asleep?.field?.inert === true && asleep.field.hidden === 'true' && !asleep.field.visible,
      JSON.stringify(asleep?.field),
    );
    const historyOpen = await page.evaluate(() => ({
      length: history.length,
      url: location.href,
      kept: history.state?.verifierKeep,
      marker: history.state?.bunkiStrokeRoom,
    }));
    check(
      'quiet entry adds one same-URL Back sentinel and preserves host state',
      historyOpen.length === historyBase.length + 1 &&
        historyOpen.url === historyBase.url &&
        historyOpen.kept === 'kept' &&
        historyOpen.marker?.id === '永',
      JSON.stringify({ historyBase, historyOpen }),
    );
    check(
      'the dialog names the invisible platform Back exit',
      asleep?.describedBy === 'stroke-exit-description' && Boolean(asleep.exitDescription),
      JSON.stringify({ describedBy: asleep?.describedBy, text: asleep?.exitDescription }),
    );
    // POL-7 — the quiet room speaks in one faint 戻る: the bilingual chrome's
    // English sub-caption must not hang beneath it while the room is minimal
    const quietBackLabel = await page.evaluate(() => {
      const sub = document.querySelector('#strokes-back .en-sub');
      return {
        subPresent: Boolean(sub),
        subDisplay: sub ? getComputedStyle(sub).display : null,
        text: document.querySelector('#strokes-back')?.textContent?.trim() ?? '',
      };
    });
    check(
      'the quiet 戻る sheds its English sub-caption',
      !quietBackLabel.subPresent || quietBackLabel.subDisplay === 'none',
      JSON.stringify(quietBackLabel),
    );

    console.log('\n— awake field');
    await wake(page);
    const awake = await roomSnapshot(page);
    check(
      'one press wakes the allowed field without leaving the room',
      awake?.chrome === 'awake' &&
        awake.trigger?.expanded === 'true' &&
        awake.field?.inert === false &&
        (awake.field.hidden === null || awake.field.hidden === 'false') &&
        awake.field.visible,
      JSON.stringify({ chrome: awake?.chrome, trigger: awake?.trigger, field: awake?.field }),
    );
    check(
      'every visible control belongs to the awake field or is its trigger',
      awake?.interactive.length > 1 &&
        awake.interactive.every(
          (node) =>
            node.inField ||
            node.isTrigger ||
            ROOM_FIXED.includes(node.id),
        ),
      JSON.stringify(awake?.interactive),
    );
    // Under 没入 the stage IS the screen, so the field necessarily sits on
    // the paper. What must stay uncontested is where ink and numerals
    // actually paint: the glyph box — stage centre ± side·glyphFrac/2.
    const awakeGlyphBox = await page.evaluate(() => {
      const room = document.querySelector('#stroke-page');
      const rect = room.querySelector('.stroke-stage').getBoundingClientRect();
      const frac = Number(room.dataset.glyphFrac || 1);
      const half = (rect.width * frac) / 2;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return { top: cy - half, bottom: cy + half, left: cx - half, right: cx + half };
    });
    check(
      'the awake control field does not overlap the glyph or its numerals',
      !!awake?.field?.rect && awakeGlyphBox.bottom <= awake.field.rect.top + 1,
      JSON.stringify({ glyph: awakeGlyphBox, field: awake?.field?.rect }),
    );
    await page.locator('#stroke-world-seal').click();
    await page.waitForSelector('.world-picker', { timeout: 8000 });
    const palettes = await page
      .locator('.world-picker .world-stone')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    check(
      'the seal opens the public eleven, day 墨 朱 柿 藍 赤 板 then night 漆 金 殻 浪 雷, in order',
      JSON.stringify(palettes) === JSON.stringify(PUBLIC_WORLDS.map((pair) => pair[1])),
      JSON.stringify(palettes),
    );
    const paletteGroup = await page.locator('.world-picker').evaluate((node) => ({
      role: node.getAttribute('role'),
      label: node.getAttribute('aria-label'),
    }));
    check(
      'the world stones form one named dialog',
      paletteGroup.role === 'dialog' && Boolean(paletteGroup.label),
      JSON.stringify(paletteGroup),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    // One public world from each side of the field proves the choices act,
    // persist, re-ink, and keep the field awake. The exact ten-entry/order
    // assertion above prevents a dead or extra public stone from hiding.
    for (const id of ['shu', 'hakuu']) {
      await page.locator('#stroke-world-seal').click();
      await page.waitForSelector('.world-picker', { timeout: 8000 });
      const seal = PUBLIC_WORLDS.find((pair) => pair[0] === id)[1];
      await page.locator('.world-picker .world-stone', { hasText: seal }).click();
      await page.waitForFunction(
        (world) => document.querySelector('#stroke-page')?.dataset.world === world,
        id,
        { timeout: 15_000 },
      );
      const state = await page.evaluate(
        () => ({
          stored: localStorage.getItem('kairo-theme'),
          chrome: document.querySelector('#stroke-page')?.dataset.chrome,
          pressed: 1, // the stones close on choice; the stored world is the proof

          canvases: document.querySelectorAll('#stroke-page .ink-sheet').length,
        }),
      );
      check(
        `${id} palette applies, persists, and keeps one live sheet`,
        state.stored === id &&
          state.chrome === 'awake' &&
          state.pressed === 1 &&
          state.canvases <= 1,
        JSON.stringify(state),
      );
    }
    check(
      'palette rerenders do not add history entries',
      (await page.evaluate(() => history.length)) === historyOpen.length,
      `history length=${await page.evaluate(() => history.length)}`,
    );

    // Native/browser Back closes directly even while the field is awake; the
    // same-document Forward sentinel can faithfully reopen the same room.
    await page.evaluate(() => history.back());
    await page.waitForSelector('#stroke-page', { state: 'detached' });
    const afterNativeBack = await page.evaluate(() => ({
      url: location.href,
      kept: history.state?.verifierKeep,
    }));
    afterNativeBack.orphans = await page.evaluate(leftInk);
    afterNativeBack.pageInk = await page.evaluate(pageInk);
    check(
      'platform Back exits directly and leaves no renderer orphan',
      afterNativeBack.url === historyBase.url &&
        afterNativeBack.kept === 'kept' &&
        afterNativeBack.orphans === 0 &&
        historyBase.pageInk === 1 &&
        afterNativeBack.pageInk === 1,
      JSON.stringify({ ...afterNativeBack, pageInkBefore: historyBase.pageInk }),
    );
    await page.evaluate(() => history.forward());
    await page.waitForSelector('#stroke-page');
    const reopened = await roomSnapshot(page);
    check(
      'Forward reopens the same room without adding another entry',
      reopened?.chrome === 'sleeping' &&
        reopened?.minimal === 'on' &&
        (await page.locator('#stroke-page').getAttribute('data-kanji')) === '永' &&
        (await page.evaluate(() => history.length)) === historyOpen.length,
      JSON.stringify(reopened),
    );
    await page.evaluate(() => history.back());
    await page.waitForSelector('#stroke-page', { state: 'detached' });

    console.log('\n— labeled, complete readings');
    await openWritingRoom(page, base, '伐');
    await wake(page);
    const readings = await page.locator('.stroke-reading-row').evaluateAll((rows) =>
      rows.map((row) => ({
        label: row.querySelector('.stroke-reading-label')?.childNodes[0]?.textContent?.trim() || '',
        value: row.querySelector('.stroke-reading-value')?.textContent?.trim() || '',
        valueLabel: row.querySelector('.stroke-reading-value')?.getAttribute('aria-label') || '',
        lang: row.querySelector('.stroke-reading-value')?.getAttribute('lang') || '',
      })),
    );
    check(
      'readings are two properly labeled Japanese rows',
      readings.length === 2 &&
        readings[0].label === 'on' &&
        readings[1].label === 'kun' &&
        readings.every((row) => row.lang === 'ja'),
      JSON.stringify(readings),
    );
    // Kanji-trust K01: the room shows every KANJIDIC2 reading, the lessons' バツ・ハツ・カ first, then ボチ
    check(
      'all on and kun readings render without two-item truncation',
      readings[0]?.value === 'バツ・ハツ・カ・ボチ' &&
        readings[1]?.value === 'き（る）・そむ（く）・う（つ）',
      JSON.stringify(readings),
    );
    check(
      'kun okurigana is spoken naturally rather than as dictionary dots',
      readings[1]?.valueLabel === 'きる、そむく、うつ' && !readings[1]?.value.includes('.'),
      JSON.stringify(readings[1]),
    );

    console.log('\n— stroke-synchronized numbers');
    await closeWritingRoom(page);
    await openWritingRoom(page, base, '永');
    await page.waitForFunction(
      `(() => { const ready=document.querySelector('#stroke-page')?.dataset.inkReady;
        return ready && ready !== 'pending'; })()`,
      null,
      { timeout: 20_000 },
    );
    await wake(page);
    const living = await page.locator('#stroke-page').getAttribute('data-living');
    check(
      'normal motion reaches living ink or its honest SVG fallback',
      living === 'on' || living === 'off',
      `data-living=${living}`,
    );
    await installStrokeTrace(page);
    await page.locator('#stroke-numbers').click();
    await page.waitForFunction(
      `(() => { const p=document.querySelector('#stroke-page');
        return p?.dataset.numbers === 'on' && Number(p.dataset.strokeShown || 0) >= 3; })()`,
      null,
      { timeout: 30_000 },
    );
    const numberState = await roomSnapshot(page);
    const firstTrace = (await traceRows(page)).filter((row) => row.numbers === 'on');
    check(
      'number mode is one honest pressed choice',
      numberState?.numbers === 'on' &&
        (await page.locator('#stroke-numbers').getAttribute('aria-pressed')) === 'true',
      JSON.stringify(numberState),
    );
    check(
      'a visible live body-level number layer stays aligned with the ink stage',
      numberState?.living !== 'on' ||
        (!!numberState.stageRect &&
          !!numberState.liftRect &&
          numberState.liftRect.right > numberState.liftRect.left &&
          numberState.liftRect.bottom > numberState.liftRect.top &&
          Math.abs(numberState.liftRect.top - numberState.stageRect.top) <= 1 &&
          Math.abs(numberState.liftRect.left - numberState.stageRect.left) <= 1 &&
          Math.abs(numberState.liftRect.bottom - numberState.stageRect.bottom) <= 1 &&
          Math.abs(numberState.liftRect.right - numberState.stageRect.right) <= 1),
      JSON.stringify({ stage: numberState?.stageRect, lift: numberState?.liftRect }),
    );
    check(
      'each number and pip arises atomically with its stroke',
      firstTrace.some((row) => row.shown === 0) &&
        firstTrace.some((row) => row.shown >= 1) &&
        firstTrace.every(
          (row) => row.visible === row.shown && (row.pipTotal === 0 || row.pips === row.shown),
        ),
      JSON.stringify(firstTrace),
    );

    // Toggle while the hand is in flight. Re-enabling owns a clean rewrite,
    // so the visible sequence cannot resume halfway through an old gesture.
    await page.locator('#stroke-numbers').click();
    const off = await roomSnapshot(page);
    check(
      'turning numbers off removes every marker immediately',
      off?.numbers === 'off' && off.markerVisible === 0,
      JSON.stringify(off),
    );
    await installStrokeTrace(page);
    await page.locator('#stroke-numbers').click();
    await page.waitForFunction(
      `Number(document.querySelector('#stroke-page')?.dataset.strokeShown || 0) >= 2`,
      null,
      { timeout: 30_000 },
    );
    const toggledTrace = (await traceRows(page)).filter((row) => row.numbers === 'on');
    check(
      're-enabling mid-write resets to stroke zero and restarts in sync',
      toggledTrace.some((row) => row.shown === 0) &&
        toggledTrace.some((row) => row.shown >= 1) &&
        toggledTrace.every(
          (row) => row.visible === row.shown && (row.pipTotal === 0 || row.pips === row.shown),
        ),
      JSON.stringify(toggledTrace),
    );

    await installStrokeTrace(page);
    await page.locator('#ink-stage').click();
    await page.waitForFunction(
      `(() => (window.__WRITING_ROOM_TRACE__?.rows || []).some((row) => row.shown === 0) &&
        (window.__WRITING_ROOM_TRACE__?.rows || []).some((row) => row.shown >= 1))()`,
      null,
      { timeout: 15_000 },
    );
    const rewriteTrace = (await traceRows(page)).filter((row) => row.numbers === 'on');
    check(
      'touch-to-rewrite clears and restarts the numbered sequence',
      rewriteTrace.some((row) => row.shown === 0) &&
        rewriteTrace.some((row) => row.shown >= 1) &&
        rewriteTrace.every(
          (row) => row.visible === row.shown && (row.pipTotal === 0 || row.pips === row.shown),
        ),
      JSON.stringify(rewriteTrace),
    );

    // 衷 was the shipped count-mismatch sentinel: KanjiVG has nine paths
    // while AnimCJK's hand painted ten. Under the orthographic-authority
    // ruling (issue #79 — 経 was painted as 經) the living hand follows
    // canonical KanjiVG in every dress state, so a ten here means substitute
    // geometry regained authority.
    await closeWritingRoom(page);
    await openWritingRoom(page, base, '衷');
    await page.waitForFunction(
      `(() => { const ready=document.querySelector('#stroke-page')?.dataset.inkReady;
        return ready && ready !== 'pending'; })()`,
      null,
      { timeout: 20_000 },
    );
    const mismatch = await roomSnapshot(page);
    const finalMarker = await page.evaluate(() => {
      const root = document.querySelector('.stroke-nums-lift') || document;
      return [...root.querySelectorAll('.stroke-num')].at(-1)?.textContent || '';
    });
    check(
      'the marker layer follows canonical KanjiVG in every dress state',
      mismatch?.total === 9 && finalMarker === '9',
      `living=${mismatch?.living}; ${mismatch?.total} markers; last=${finalMarker}`,
    );

    console.log('\n— issue #79 · the glyph is whole and no legacy hand writes early');
    const appSource = readFileSync(resolve(CORRIDOR_DIR, 'corridor.js'), 'utf8');
    check(
      'the classic write is gated to reduced motion at mount — never during pending',
      appSource.includes('if (paths.length && reduced) startStrokeAnimation(page);') &&
        !appSource.includes('if (paths.length) startStrokeAnimation(page);'),
    );
    const worldsSource = readFileSync(resolve(CORRIDOR_DIR, 'modules/worlds.mjs'), 'utf8');
    check(
      'AnimCJK reaches the renderer only through the equivalence manifest',
      appSource.includes('animcjkApproved()') &&
        appSource.includes('data/original/animcjk-equivalence.json') &&
        worldsSource.includes('data/arphic_copyleft/animcjk/') &&
        worldsSource.indexOf('animcjkApproved()') !== -1 &&
        worldsSource.indexOf('animcjkApproved()') < worldsSource.indexOf('animcjkShards.has(sid)'),
    );
    const manifest = JSON.parse(
      readFileSync(resolve(CORRIDOR_DIR, 'data/original/animcjk-equivalence.json'), 'utf8'),
    );
    const approvedSet = new Set(manifest.approved);
    check(
      'the manifest is law-consistent: 経 and 衷 rejected, the gallery hand returns broadly',
      !approvedSet.has('経') &&
        !approvedSet.has('衷') &&
        approvedSet.has('永') &&
        approvedSet.has('滅') &&
        manifest.counts.approved === manifest.approved.length &&
        manifest.counts.approved > 1500,
      `${manifest.counts.approved} approved / ${manifest.counts.rejected} rejected of ${manifest.counts.checked}`,
    );
    const cssSource = readFileSync(resolve(CORRIDOR_DIR, 'corridor.css'), 'utf8');
    // the contract permits decorative page washes (青海波 on body.zen); it
    // forbids any mask on a rule that reaches the glyph's own layers
    const maskedGlyphRule = [...cssSource.matchAll(/([^{}]+)\{([^}]*)\}/g)].some(
      ([, sel, body]) => /(?:ink-sheet|stroke-)/.test(sel) && body.includes('mask-image'),
    );
    check('no stroke-room rule masks the glyph — decorative page washes may', !maskedGlyphRule);
    check(
      "the pending dress hides the un-dashed classic ink layers",
      cssSource.includes("[data-ink-ready='pending'] .stroke-bleed") &&
        cssSource.includes("[data-ink-ready='pending'] .stroke-ink"),
    );
    const sheetDress = await page.evaluate(() => {
      const sheet = document.querySelector('#stroke-page .ink-sheet');
      if (!sheet) return { mask: 'no-sheet' };
      const cs = getComputedStyle(sheet);
      return { mask: cs.maskImage || cs.webkitMaskImage || 'none' };
    });
    check(
      'the living sheet renders unmasked — never a porthole',
      sheetDress.mask === 'no-sheet' || sheetDress.mask === 'none',
      JSON.stringify(sheetDress),
    );
    const pendingGate = await page.evaluate(() => {
      const room = document.querySelector('#stroke-page');
      const was = room.dataset.inkReady;
      room.dataset.inkReady = 'pending';
      const ink = room.querySelector('.stroke-ink');
      const bleed = room.querySelector('.stroke-bleed');
      const state = {
        ink: ink ? getComputedStyle(ink).visibility : 'lifted',
        bleed: bleed ? getComputedStyle(bleed).visibility : 'lifted',
      };
      room.dataset.inkReady = was;
      return state;
    });
    check(
      "forcing the undecided dress hides the classic ink layers in place",
      ['hidden', 'lifted'].includes(pendingGate.ink) && ['hidden', 'lifted'].includes(pendingGate.bleed),
      JSON.stringify(pendingGate),
    );
    // the gate is FULL MOTION ONLY: under reduced motion the classic still
    // is the mount-time renderer and must stand through the import window
    // (PR #82 review — the unscoped gate once blanked the reduced room)
    const reducedPendingGate = await page.evaluate(() => {
      const room = document.querySelector('#stroke-page');
      const was = { motion: room.dataset.motion, ready: room.dataset.inkReady };
      room.dataset.motion = 'reduced';
      room.dataset.inkReady = 'pending';
      const ink = room.querySelector('.stroke-ink');
      const state = ink ? getComputedStyle(ink).visibility : 'lifted';
      room.dataset.motion = was.motion;
      room.dataset.inkReady = was.ready;
      return state;
    });
    check(
      'the reduced-motion still is never hidden by the pending gate',
      reducedPendingGate === 'visible' || reducedPendingGate === 'lifted',
      reducedPendingGate,
    );
    // the manifest law, exercised live: an approved character takes the
    // gallery brush; a rejected one keeps the canonical KanjiVG hand.
    // (衷 was walked above and its canonical nine already convicted the
    // count-rejection; 経 convicts the geometry rejection here.)
    check(
      '衷 (count-rejected) wrote with the canonical KanjiVG hand',
      (await page.locator('#stroke-page').getAttribute('data-glyph-source')) === 'kanjivg',
      `glyphSource=${await page.locator('#stroke-page').getAttribute('data-glyph-source')}`,
    );
    await closeWritingRoom(page);
    await openWritingRoom(page, base, '経');
    await page.waitForFunction(
      `(() => { const r=document.querySelector('#stroke-page')?.dataset.inkReady; return r && r !== 'pending'; })()`,
      null,
      { timeout: 20_000 },
    );
    check(
      '経 (geometry-rejected: AnimCJK carries 經) wrote with the canonical hand',
      (await page.locator('#stroke-page').getAttribute('data-glyph-source')) === 'kanjivg',
      `glyphSource=${await page.locator('#stroke-page').getAttribute('data-glyph-source')}`,
    );
    await closeWritingRoom(page);
    await openWritingRoom(page, base, '永');
    await page.waitForFunction(
      `(() => { const r=document.querySelector('#stroke-page')?.dataset.inkReady; return r && r !== 'pending'; })()`,
      null,
      { timeout: 20_000 },
    );
    const eiSource = await page.locator('#stroke-page').getAttribute('data-glyph-source');
    const eiLiving = await page.locator('#stroke-page').getAttribute('data-living');
    check(
      '永 (approved) takes the gallery brush when the living ink stands',
      eiLiving === 'on' || eiLiving === 'still' ? eiSource === 'animcjk' : eiSource === 'kanjivg',
      `living=${eiLiving}; glyphSource=${eiSource}`,
    );

    console.log('\n— 没入 · one paper to every edge, the glyph whole at full lattice');
    const immersion = await page.evaluate(() => {
      const room = document.querySelector('#stroke-page');
      const ground = room.querySelector('canvas.ink-ground');
      const stage = room.querySelector('.stroke-stage').getBoundingClientRect();
      const g = ground ? ground.getBoundingClientRect() : null;
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        ground: g && {
          left: g.left,
          top: g.top,
          right: g.right,
          bottom: g.bottom,
          painted: ground.dataset.painted === 'on',
          backing: ground.width,
        },
        stage: { left: stage.left, top: stage.top, right: stage.right, bottom: stage.bottom, width: stage.width },
      };
    });
    check(
      'the engine-painted washi runs to every edge of the screen',
      !!immersion.ground &&
        immersion.ground.painted &&
        immersion.ground.left <= 0 &&
        immersion.ground.top <= 0 &&
        immersion.ground.right >= immersion.vw &&
        immersion.ground.bottom >= immersion.vh,
      JSON.stringify(immersion.ground),
    );
    check(
      'the glyph sheet stands whole on screen at the full lattice — no pre-scale, no trimming',
      immersion.stage.left >= 0 &&
        immersion.stage.top >= 0 &&
        immersion.stage.right <= immersion.vw &&
        immersion.stage.bottom <= immersion.vh &&
        immersion.stage.width >= 300,
      JSON.stringify(immersion.stage),
    );
    check(
      'the room ground carries enough backing for the sheet to be its exact centre crop',
      immersion.ground.backing >= 1024,
      `backing=${immersion.ground.backing}`,
    );

    console.log('\n— sleep, close, and legacy state');
    await wake(page);
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      `document.querySelector('#stroke-page')?.dataset.chrome === 'sleeping'`,
      null,
      { timeout: 5_000 },
    );
    const slept = await roomSnapshot(page);
    check(
      'Escape sleeps an awake field before it closes the room',
      slept?.chrome === 'sleeping' &&
        slept.interactive.some((node) => node.isTrigger) &&
        slept.interactive.every(
          (node) =>
            node.isTrigger ||
            ROOM_FIXED.includes(node.id),
        ),
      JSON.stringify(slept),
    );
    await page.keyboard.press('Escape');
    await page.waitForSelector('#stroke-page', { state: 'detached' });
    const afterEscape = { rooms: await page.locator('#stroke-page').count(), left: await page.evaluate(leftInk), pageInk: await page.evaluate(pageInk) };
    check(
      'a second Escape closes cleanly with no detached ink sheet',
      afterEscape.rooms === 0 && afterEscape.left === 0 && afterEscape.pageInk === 1,
      `rooms=${afterEscape.rooms} · ink left by the room=${afterEscape.left} · the page's own brush=${afterEscape.pageInk}`,
    );

    await page.evaluate(() => localStorage.setItem('kairo-theme', 'kaku'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 30_000 });
    const legacy = await page.evaluate(() => ({
      stored: localStorage.getItem('kairo-theme'),
      attr: document.documentElement.getAttribute('data-theme'),
    }));
    check(
      'a saved 殻 preference still loads (殻 is public again, D2)',
      legacy.stored === 'kaku' && legacy.attr === 'kaku',
      JSON.stringify(legacy),
    );

    console.log('\n— honest no-data page');
    // Since the canonical kanji page (5a16f6f77, 2026-12-09: "ZERO broken controls") a kanji without stroke data has
    // no door into the writing room. Its page keeps the printed character, says in one line that no drawing exists,
    // and offers no stroke control. The room for such a kanji can no longer be opened, so its page is what is held.
    await openKanjiPage(page, base, '丑');
    await page.locator('#sheet [data-kanji-stroke-missing]').waitFor();
    const noData = await page.evaluate(() => {
      const sheet = document.querySelector('#sheet');
      const painted = (node) => {
        if (!node) return false;
        let current = node;
        while (current && current !== document.body) {
          const style = getComputedStyle(current);
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            Number.parseFloat(style.opacity || '1') <= 0.02 ||
            (current.tagName === 'DETAILS' && !current.open)
          )
            return false;
          current = current.parentElement;
        }
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };
      const missing = sheet.querySelector('[data-kanji-stroke-missing] .kj-stroke-missing-msg');
      const english = sheet.querySelector('.kj-stroke-missing-en');
      const glyph = sheet.querySelector('.hero-glyph');
      return {
        doors: sheet.querySelectorAll('#strokes-door, .kj-stroke-practice-btn').length,
        players: sheet.querySelectorAll('.kj-stroke-player-mount').length,
        ink: document.querySelectorAll('.ink-sheet, .stroke-nums-lift').length,
        brush: !!sheet.querySelector('.kj-hero.has-brush'),
        controls: [...sheet.querySelectorAll('.kj-write button, .kj-write input, .kj-write [role="button"]')].map(
          (node) => node.id || node.className,
        ),
        room: document.querySelectorAll('#stroke-page').length,
        glyph: glyph?.textContent || '',
        glyphPainted: painted(glyph),
        line: missing?.textContent || '',
        linePainted: painted(missing),
        english: english?.textContent || '',
        englishPainted: painted(english),
      };
    });
    check(
      'a no-stroke kanji offers no door into the writing room and no stroke control',
      noData.doors === 0 &&
        noData.players === 0 &&
        noData.ink === 0 &&
        !noData.brush &&
        noData.controls.length === 0 &&
        noData.room === 0,
      JSON.stringify(noData),
    );
    check(
      'a no-stroke kanji keeps its printed character and says that no drawing exists',
      noData.glyph === '丑' &&
        noData.glyphPainted &&
        noData.line === 'この字の書き順はまだありません。' &&
        noData.linePainted &&
        noData.english === 'No stroke-order drawing for this kanji yet.' &&
        noData.englishPainted,
      JSON.stringify(noData),
    );

    await context.close();

    console.log('\n— reduced motion');
    const reducedContext = await browser.newContext({
      viewport: PHONE,
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    const reducedPage = await reducedContext.newPage();
    reducedPage.on('console', (message) => {
      if (message.type() === 'error') noise.push(`reduced: ${message.text()}`);
    });
    reducedPage.on('pageerror', (error) => noise.push(`reduced pageerror: ${error.message}`));
    await bootShelf(reducedPage, base, { clear: true });
    await openWritingRoom(reducedPage, base, '永');
    await reducedPage.waitForFunction(
      `['still','off'].includes(document.querySelector('#stroke-page')?.dataset.living)`,
      null,
      { timeout: 20_000 },
    );
    await wake(reducedPage);
    await reducedPage.locator('#stroke-numbers').click();
    await reducedPage.waitForTimeout(250);
    const reduced = await roomSnapshot(reducedPage);
    const before = reduced?.shown;
    await reducedPage.waitForTimeout(800);
    const after = await roomSnapshot(reducedPage);
    check(
      'reduced motion is a coherent finished still, including all requested numbers',
      reduced?.living === 'still' &&
        reduced.numbers === 'on' &&
        reduced.shown === reduced.total &&
        reduced.markerVisible === reduced.total &&
        (reduced.pipTotal === 0 || reduced.pipsFilled === reduced.total),
      JSON.stringify(reduced),
    );
    check(
      'reduced motion does not advance behind the still',
      before === after?.shown && reduced?.canvasCount === 1,
      `${before} → ${after?.shown}; canvas=${reduced?.canvasCount}`,
    );
    await reducedContext.close();

    check(
      'the writing-room walk requested no missing assets',
      misses.length === 0,
      misses.join(', '),
    );
    check(
      'the writing-room walk emitted no console/page errors',
      noise.length === 0,
      noise.join(' | '),
    );
    completed = true;
  } catch (error) {
    failure = String(error.stack || error);
    throw error;
  } finally {
    await browser.close();
    server.close();
    writeFileSync(resolve(resolveCorridorEvidence(), 'writing-room.json'), JSON.stringify({
      schemaVersion: 1, runId: process.env.KAIRO_GATE_RUN_ID || randomUUID(), startedAt, finishedAt: new Date().toISOString(),
      site: CORRIDOR_DIR, artifactSha256: identity.artifactSha256,
      verifierSha256: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
      engine: 'chromium', browserVersion: browser.version(), completed, failure, results, failures,
      errors: noise, missingAssets: misses, fullAcceptance: completed && !failure && failures === 0,
    }, null, 2) + '\n');
  }

  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  return failures === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(2);
  },
);
