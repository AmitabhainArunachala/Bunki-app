/**
 * 案内つきの稽古 — the guided session, walked in real browsers against a built site.
 *
 * One script for the prototype's key checks (check-samurai, check-rematch-live,
 * check-restart, check-integrated-moments), plus the port's own claims:
 *   D  doors: the study hall and the JLPT room each open the room in one tap
 *   J  the journey: arrival → six questions → explanation, word and grammar branches that
 *      return to the same place → results and Learn → a fresh context → a sentence of
 *      one's own → the return field; progress survives a reload
 *   S  Session follow-ups are saved in the deck. A separate learner action starts review; a word saved from its own
 *      page is a card in Review at once.
 *   P  promotion: a word kept earlier and never started is started by the slip's Save, as the same one row
 *   M  moments: the samurai cut, the rematch (block and bow), the crane, quiet · playful ·
 *      dramatic, the off switch, reduced motion, Escape/Skip, no stacking, report reachable
 *   R  restart and restore keep sessions exact and leave other storage alone
 *   H  held: the room mounted on a blank page of the built site with a stub deck whose writes the
 *      script holds open — 外す during enrolment, a later FINISH, unreadable saved bytes and set
 *      fields that carry markup (the fusion review of 2026-09-28)
 *
 * Browsers: Chromium and WebKit (playwright-core), 390×844 and 1280×800, headless.
 * GUIDED_MOMENTS=0 skips the M checks, for a build that ships without the moments module.
 * Usage:
 *   KAIRO_EVIDENCE_DIR=~/.dharma/... node prototypes/corridor/tools/verify-guided-session.mjs
 *   KAIRO_SITE_DIR pins a staged site; GUIDED_SHOTS_DIR sets the screenshot folder;
 *   KAIRO_BROWSER=chromium|webkit|all (default all); GUIDED_PORT (default 57091).
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { chromium, webkit } from 'playwright-core';
import AxeBuilder from '@axe-core/playwright';
import { readAppRecord, waitForAppRecord } from './record-test-support.mjs';
import { loadGuidedIndex, loadGuidedSet } from '../guided-session-content.mjs';
import { setUpDeviceTutor } from './tutor-fixture-support.mjs';
import {
  resolveCorridorEvidence,
  resolveCorridorSite,
} from '../../../scripts/resolve-corridor-site.mjs';

const require = createRequire(import.meta.url);
const { startStaticHost } = require('../../bunki-desktop/lib/static-host.cjs');

const SITE = resolveCorridorSite();
const EVIDENCE = resolveCorridorEvidence();
const SHOTS =
  process.env.GUIDED_SHOTS_DIR ||
  join(EVIDENCE, 'shots');
const PORT = Number(process.env.GUIDED_PORT || 57091);
const WHICH = process.env.KAIRO_BROWSER || 'all';
// GUIDED_MOMENTS=0 verifies a build without guided-moments.mjs: the journey and the deck only
const MOMENTS = process.env.GUIDED_MOMENTS !== '0';
const ONLY_VIEWPORTS = process.env.GUIDED_VIEWPORTS
  ? process.env.GUIDED_VIEWPORTS.split(',')
  : null;
const PARTS = new Set((process.env.GUIDED_PARTS || 'journey,promotion,moments,restart,held').split(','));
/* Negative controls: GUIDED_FAULT serves one deliberately broken file, so a run can show that
 * the checks catch the fault. The anchor must exist, or the control would prove nothing. */
const FAULTS = {
  // the bridge claims a card it never wrote: the session says 'added', the deck stays empty
  'deck-lies': {
    file: 'corridor.js',
    from: "if (status.state !== 'take') return 'held';",
    to: "if (status.state !== 'take') return 'held'; return 'added';",
  },
  // the page's Save keeps the word and leaves it out of Review
  'page-save-waits': {
    file: 'corridor.js',
    from: 'const start = !personalHost && !completes;',
    to: 'const start = false;',
  },
  // a word kept earlier is called saved and never started
  'no-promotion': {
    file: 'corridor.js',
    from: 'if (shouldPromote && savedItemNeedsStart(existing)) {',
    to: 'if (false) {',
  },
  // progress is never written: a reload must lose it
  'no-save': {
    file: 'guided-session-engine.mjs',
    from: 'storage.setItem(key, JSON.stringify(state));',
    to: 'void key;',
  },
  // Render markup from the source label instead of displaying it as text.
  'raw-source-label': {
    file: 'guided-session.mjs',
    from: 'esc(shownAttribution(q.source.label))}</p><p class="gs-source-id">',
    to: 'shownAttribution(q.source.label)}</p><p class="gs-source-id">',
  },
  // the samurai never plays
  'no-samurai': {
    file: 'guided-moments.mjs',
    from: 'function play(request = {}) {',
    to: 'function play(request = {}) {\n    return false;',
  },
};
const FAULT = process.env.GUIDED_FAULT ? FAULTS[process.env.GUIDED_FAULT] : null;
assert(!process.env.GUIDED_FAULT || FAULT, `unknown GUIDED_FAULT ${process.env.GUIDED_FAULT}`);
async function newContext(browser, options) {
  const context = await browser.newContext(options);
  if (FAULT) {
    await context.route(`**/${FAULT.file}`, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      assert.equal(
        body.split(FAULT.from).length,
        2,
        `fault anchor must occur once in ${FAULT.file}`,
      );
      await route.fulfill({ response, body: body.replace(FAULT.from, FAULT.to) });
    });
  }
  return context;
}
const KEY = 'kairo-guided-session-v1:kairo-guided-n2-living-thread-01';
const readGuidedJson = async path => JSON.parse(readFileSync(join(SITE, path), 'utf8'));
const guidedSet = await loadGuidedSet((await loadGuidedIndex(readGuidedJson)).find(entry => KEY.endsWith(entry.id)), readGuidedJson);
const Q = [
  'kairo-original-jlpt-n2-short-01:q01',
  'kairo-original-jlpt-n2-short-01:q03',
  'kairo-original-jlpt-n2-short-01:q05',
  'kairo-original-jlpt-n2-short-01:q06',
  'kairo-original-jlpt-n2-short-01:q09',
  'kairo-original-jlpt-n2-short-01:q10',
];
const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '1280', width: 1280, height: 800 },
];

const results = [];
const problems = [];
let current = '';
function check(name, pass, detail = '') {
  results.push({ run: current, name, pass: !!pass, detail: String(detail).slice(0, 300) });
  console.log(
    `  ${pass ? 'ok  ' : 'FAIL'} ${current} · ${name}${detail ? `  — ${String(detail).slice(0, 160)}` : ''}`,
  );
  return !!pass;
}

const host = await startStaticHost({ site: SITE, port: PORT });
const origin = host.origin;
const room = (page) => page.locator('.guided-room');
const act = (page, action, extra = '') =>
  page.locator(`.guided-room [data-action="${action}"]${extra}`).first();
/** Settings contains both the session actions and its motion controls.
 * A view change or a restarted session can close the disclosure. */
async function openSettings(page) {
  const settings = room(page).locator('details.gs-settings');
  await settings.waitFor({ state: 'visible' });
  if (!(await settings.evaluate((node) => node.open))) await settings.locator(':scope > summary').click();
  await room(page).locator('details.gs-settings[open]').waitFor({ state: 'visible' });
}
const stored = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) || 'null'), KEY);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const activeAction = (page) =>
  page.evaluate(
    () => document.activeElement?.dataset?.action || document.activeElement?.tagName || '',
  );

/** A native press on one exact occurrence. Every printed glyph of it (its readings excluded) must hit-test to this
 * occurrence at its own centre before the press lands on the first: a neighbour's region over any one of them is red,
 * never routed around by choosing a glyph that survived. A wrapped word's union box is no target. */
async function pressOccurrence(page, door) {
  const handle = await door.elementHandle();
  await handle.scrollIntoViewIfNeeded();
  const glyphs = await handle.evaluate((node) => {
    const out = [], walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.parentElement.closest('rt, .gs-reading')) continue;
      for (let at = 0; at < text.data.length;) {
        const ch = String.fromCodePoint(text.data.codePointAt(at));
        if (ch.trim()) {
          const range = document.createRange();
          range.setStart(text, at); range.setEnd(text, at + ch.length);
          const box = [...range.getClientRects()].find((rect) => rect.width > 0 && rect.height > 0);
          const x = box ? box.left + box.width / 2 : NaN, y = box ? box.top + box.height / 2 : NaN;
          const hit = box ? document.elementFromPoint(x, y) : null;
          out.push({ ch, x, y, owned: !!hit && node.contains(hit) && !hit.closest('rt, .gs-reading'),
            hit: hit ? `${hit.tagName.toLowerCase()}.${hit.className || ''}:${(hit.textContent || '').slice(0, 6)}` : null });
        }
        at += ch.length;
      }
    }
    return out;
  });
  assert(glyphs.length > 0 && glyphs.every((glyph) => glyph.owned),
    `Every printed glyph of ${await handle.getAttribute('data-word')} is its own occurrence's: ${JSON.stringify(glyphs)}`);
  await page.mouse.click(glyphs[0].x, glyphs[0].y);
}

/** Activate one known teaching occurrence through its exact visible-reading branch, never a retry loop. */
async function teachingStage(page, door) {
  const id = await door.getAttribute('data-word'), word = guidedSet.words[id];
  assert(word?.reading, `The teaching fixture supplies the exact reading for ${id}`);
  const printed = await door.locator('.gs-reading').evaluateAll(nodes => nodes.some(n => {
    const style = getComputedStyle(n); return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
  }));
  const before = await stored(page);
  await pressOccurrence(page, door);
  if (!printed && word.reading !== word.surface) {
    await page.waitForFunction(id => document.querySelector(`.guided-room .gs-word[data-word="${id}"][data-ladder-rung="reading"]`), id);
    assert.equal(await door.getAttribute('data-ladder-rung'), 'reading');
    assert.equal(await page.locator('#mini').count(), 0, 'A hidden reading appears before the teaching stage');
    assert.equal(await door.locator('rt').textContent(), word.reading);
    assert.equal(await door.locator('rt').evaluate(n => {
      const style = getComputedStyle(n); return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
    }), true, 'The exact teaching reading is visible');
    await pressOccurrence(page, door);
  }
  await page.locator('#mini[data-from="guided"]').waitFor({ timeout: 5_000 });
  assert.equal(await door.getAttribute('data-ladder-rung'), 'stage');
  assert.deepEqual(await stored(page), before, 'Teaching lookup preserves the already recorded answer and help');
}

async function ready(page) {
  await page.waitForFunction('document.body.dataset.ready === "1"', null, { timeout: 60_000 });
}
/** The register lifts a room in over ~160 ms on arrival; shots wait for it to settle. */
async function settle(page) {
  await page
    .waitForFunction(() => !document.documentElement.dataset.roomEntering, null, { timeout: 5_000 })
    .catch(() => {});
  await page.waitForTimeout(260);
}
async function shot(page, dir, name, { full = false } = {}) {
  await settle(page);
  if (full) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: full });
}
async function traySummary(page) {
  return page.evaluate(() => {
    const tray = document.getElementById('tray');
    const tab = document.getElementById('tab-today');
    return `${tray?.textContent?.trim() || ''}|${tab?.getAttribute('aria-label') || ''}`;
  });
}
async function openLearnDoor(page) {
  const tab = page.locator('#tab-learn');
  if (await tab.isVisible().catch(() => false)) {
    await tab.click();
    return;
  }
  await page.locator('#chrome-dojo').click();
}
async function openRoomFromHall(page) {
  await openLearnDoor(page);
  await page.locator('button[data-study-door="guided"]').click();
  await room(page).waitFor({ timeout: 20_000 });
  await page.waitForSelector('.guided-room .gs-main', { timeout: 20_000 });
}
async function answer(page, value) {
  await page.locator(`.guided-room [name="answer"][value="${value}"]`).check();
  await act(page, 'check').click();
}
async function skipMoment(page) {
  if (await page.locator('.samurai-effect').count()) await page.keyboard.press('Escape');
  await page.locator('.samurai-effect').waitFor({ state: 'detached', timeout: 5_000 });
}
async function waitNoPending(page) {
  await page.waitForFunction(
    () => !document.querySelector('.guided-room .gs-card[data-deck="pending"]'),
    null,
    { timeout: 20_000 },
  );
}
/** axe-core over the room alone (the app's chrome has its own suites): no violation of any impact. */
async function axeClean(page, stage) {
  const result = await new AxeBuilder({ page }).include('.guided-room').analyze();
  for (const { id, nodes } of result.violations) {
    for (const { target, failureSummary } of nodes) {
      console.error(JSON.stringify({ stage, id, target, failureSummary }));
    }
  }
  const found = result.violations.map((v) => `${v.id}(${v.impact})×${v.nodes.length}`);
  check(`A11y ${stage}: axe finds no violation in the room`, found.length === 0, found.join(' '));
}
async function dueKeys(page) {
  return page.evaluate(() => window.__KAIRO_SRS__?.dueKeys?.() || []);
}
function watchErrors(page, sink) {
  page.on('pageerror', (error) => sink.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // Hfix-1B (H0-4): no exception for a 404 any more. It was the report client's guess at a service on this host
    // (/api/config), which the sheet no longer makes; any 404 now is a fault
    sink.push(`console: ${text}`);
  });
}

/* ------------------------------------------------------------ D + J + S + M */
async function journey(browser, browserName, viewport) {
  current = `${browserName}-${viewport.name}`;
  const dir = join(SHOTS, current);
  mkdirSync(dir, { recursive: true });
  const context = await newContext(browser, {
    viewport: { width: viewport.width, height: viewport.height },
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  watchErrors(page, errors);
  const overflowAt = [];
  const noOverflow = async (stage) => {
    const extra = await overflow(page);
    if (extra > 0) overflowAt.push(`${stage}:${extra}`);
  };
  try {
    await page.goto(`${origin}/index.html?entry=shelf&ui=bi`);
    await ready(page);
    await page.evaluate(() => localStorage.setItem('unrelated-data', 'keep'));

    // D · two doors, one tap each
    await openLearnDoor(page);
    const hallDoor = page.locator('button[data-study-door="guided"]');
    await hallDoor.waitFor({ state: 'visible', timeout: 20_000 });
    check('D1 the study hall lists the guided session as a door', await hallDoor.isVisible());
    await shot(page, dir, '00-study-hall-door');
    await page.locator('button[data-study-door="mock"]').click();
    const jlptDoor = page.locator('button[data-guided-door="mock"]');
    await jlptDoor.waitFor({ timeout: 20_000 });
    check(
      'D2 the JLPT room offers the guided session beside its chooser',
      await jlptDoor.isVisible(),
    );
    await shot(page, dir, '00-jlpt-room-door');
    await jlptDoor.click();
    await room(page).waitFor();
    await page.waitForSelector('.guided-room .gs-main', { timeout: 20_000 });
    check(
      'D3 the JLPT door opens the room in one tap',
      (await room(page).getAttribute('data-stage')) === 'home',
    );
    await page.locator('#back').click();
    await page.locator('.exam-levels').waitFor({ state: 'visible', timeout: 20_000 });
    check(
      'D4 戻る from the room front returns to the JLPT room',
      await page.locator('.exam-levels').isVisible(),
    );
    await openRoomFromHall(page);
    check(
      'D5 the study hall door opens the room in one tap',
      (await room(page).getAttribute('data-stage')) === 'home',
    );

    // J · arrival and setup
    check('J1 arrival names the set and its size', /N2/u.test(await room(page).innerText()));
    // Hfix-1B · the room's doors are plain words in the interface's language, never its views' internal names (field,
    // learn, sensei, about: H-hokusai-05 and kin), and with no tutor set up there is no tutor's door (item 11)
    const roomDoors = () => page.locator('.guided-room .gs-bar .gs-nav').evaluateAll((ns) => ns.map((n) => ({ view: n.dataset.view, label: n.innerText.trim() })));
    const bare = await roomDoors();
    check('J1b the room\'s doors read Map · Revisit · Sources (no internal name, no tutor\'s door while no tutor is set up)',
      JSON.stringify(bare) === JSON.stringify([{ view: 'field', label: 'Map' }, { view: 'learn', label: 'Revisit' }, { view: 'about', label: 'Sources' }]), JSON.stringify(bare));
    await shot(page, dir, '01-arrival', { full: true });
    await axeClean(page, 'arrival');
    await noOverflow('arrival');
    // precondition now: a tutor set up (J15 walks the prepared question to the tutor room); the next view shows its door
    await setUpDeviceTutor(page);
    await act(page, 'setup').click();
    const tutored = await roomDoors();
    check('J1c with a tutor set up the doors read Map · Revisit · Tutor · Sources',
      JSON.stringify(tutored.map((d) => d.label)) === JSON.stringify(['Map', 'Revisit', 'Tutor', 'Sources']) && tutored[2].view === 'sensei', JSON.stringify(tutored));
    await shot(page, dir, '02-setup', { full: true });
    await act(page, 'start').click();
    check(
      'J2 the first question opens',
      (await room(page).getAttribute('data-stage')) === 'question',
    );
    check(
      'J3 the chrome recedes during the attempt (T8)',
      (await page.evaluate(() => document.documentElement.dataset.register)) === 'attempt',
    );
    await shot(page, dir, '03-question-1');
    await axeClean(page, 'question');
    await noOverflow('question');

    // M · the samurai on a wrong answer (check-samurai)
    const before = await stored(page);
    await answer(page, 1);
    const t0 = Date.now();
    if (MOMENTS) {
      await page.locator('.samurai-effect').waitFor({ timeout: 3_000 });
      check(
        'M1 a wrong answer launches the samurai',
        (await page.locator('.samurai-effect').count()) === 1,
      );
      check(
        'M2 the verdict stays explicit',
        (await page.locator('#samurai-effect-title').innerText()).trim() === 'Incorrect.',
      );
      for (const ms of [650, 1350, 1950]) {
        await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
        await page.screenshot({ path: join(dir, `04-samurai-${ms}.png`) });
        if (ms === 1350) {
          check(
            'M3 impact and paper break-up phases occur',
            (await page.locator('.samurai-effect--impact.samurai-effect--resolve').count()) === 1,
          );
        }
      }
      await page.locator('.samurai-effect').waitFor({ state: 'detached', timeout: 5_000 });
    } else {
      await page.waitForTimeout(400);
      check(
        'J3b without the moments module no overlay plays',
        (await page.locator('.samurai-effect').count()) === 0,
      );
    }
    const afterCut = await stored(page);
    check(
      'M4 the moment never changes the saved response',
      JSON.stringify(afterCut.answers) ===
        JSON.stringify({
          ...before.answers,
          [Q[0]]: { ...before.answers[Q[0]], choice: 1, correct: false },
        }),
    );
    check('M5 focus returns to the explanation door', (await activeAction(page)) === 'explain');
    check(
      'M6 the chosen wrong option carries the on-sheet cut',
      (await page.locator('.guided-room .gs-choice.is-wrong .gs-slash').count()) === 1,
    );
    await shot(page, dir, '05-verdict-cut');
    if (MOMENTS) {
      await act(page, 'samurai-replay').click();
      await page.locator('.samurai-effect').waitFor();
      await page.keyboard.press('Escape');
      check('M7 Escape dismisses a replay', (await page.locator('.samurai-effect').count()) === 0);
      check(
        'M8 Escape returns focus to the replay door',
        (await activeAction(page)) === 'samurai-replay',
      );
    }

    // J · the explanation, and a word door with the crane (check-integrated-moments)
    await act(page, 'explain').click();
    check(
      'J4 the explanation is the lacquer sheet',
      (await page.locator('.guided-room .gs-lacquer').count()) === 1,
    );
    check(
      'J5 the target carries its reading',
      (await page.locator('.guided-room .gs-target').innerText()).includes('てんけん'),
    );
    await shot(page, dir, '06-explanation', { full: true });
    await axeClean(page, 'explanation');
    await noOverflow('explanation');
    const doors = page.locator('.guided-room .gs-word[data-word="word_62"]');
    check('J6 teaching words are doors', (await page.locator('.guided-room .gs-word').count()) > 3);
    const occurrence = (await doors.count()) - 1;
    // one slip everywhere (the one-hand pass): a word door opens the app's slip beside it, from the session,
    // with the word, its reading and its meaning, after the hidden reading rung; the next activation
    // opens the full entry, and Back restores this exact stage without another learning event.
    await doors.nth(occurrence).evaluate((n) => n.scrollIntoView({ block: 'center' }));
    const originalDoor = await doors.nth(occurrence).elementHandle();
    await teachingStage(page, doors.nth(occurrence));
    const slip = await page.evaluate(() => {
      const m = document.getElementById('mini');
      return {
        word: m.querySelector('.mini-word')?.textContent, reading: m.querySelector('.mini-reading')?.textContent,
        gloss: m.querySelector('.mini-gloss')?.textContent, door: m.querySelector('.mini-word')?.getAttribute('aria-label'),
        save: m.querySelector('#mini-take')?.textContent, stage: document.querySelector('.guided-room')?.dataset.stage,
      };
    });
    check(
      'J7 a word door opens the slip with the word, its reading and its meaning, Save, and the band into the entry; the room stays on the explanation',
      slip.word === '専門家' && slip.reading === 'せんもんか' && !!slip.gloss && slip.door === 'Open the full entry' && /^(保存|Save)$/u.test(slip.save || '') && slip.stage === 'insight',
      JSON.stringify(slip),
    );
    await shot(page, dir, '07-word');
    const beforeEntry = await stored(page);
    await doors.nth(occurrence).click();
    await page.locator('#sheet').waitFor({ timeout: 10_000 });
    check(
      'J7b the same word again opens its full dictionary entry over the room, the slip gone',
      (await page.locator('#sheet').innerText()).includes('専門家') && (await page.locator('#mini').count()) === 0,
    );
    await page.locator('#sheet-back').click();
    await page.locator('#sheet').waitFor({ state: 'detached', timeout: 5_000 });
    await page.locator('#mini[data-from="guided"]').waitFor();
    check(
      'J7c Back restores the exact teaching occurrence and stage, with focus and no extra learning event',
      (await room(page).getAttribute('data-stage')) === 'insight'
        && await originalDoor.evaluate(n => n.isConnected && n.dataset.ladderRung === 'stage' && document.activeElement === n)
        && await page.locator('#mini .mini-word').textContent() === '専門家'
        && JSON.stringify(await stored(page)) === JSON.stringify(beforeEntry),
    );
    const trayBefore = await traySummary(page);
    const answersBeforeSave = JSON.stringify((await stored(page)).answers);
    await page.locator('#mini[data-from="guided"] #mini-take').waitFor({ timeout: 5_000 });
    const keptBeforeSave = (await stored(page)).savedWords.length;
    await page.locator('#mini #mini-take').click();
    // SAVE (2026-11-11): ask first, save second: the press unfolds the chooser inside the slip and keeps nothing; the pick
    // of Review, the study queue, is the session's save
    await page.locator('#mini #vocabulary-list-popover.is-inline.is-chooser').waitFor({ timeout: 5_000 });
    const asked = {
      pressed: await page.locator('#mini-take').getAttribute('aria-pressed'),
      chooser: await page.locator('#vocabulary-list-popover').getAttribute('data-chooser'),
      kept: (await stored(page)).savedWords.length,
    };
    await page.locator('#mini #mini-review').click();
    if (MOMENTS) {
      await page.locator('.bunki-moment').waitFor({ timeout: 5_000 });
      check(
        'M9 the crane carries the saved word',
        (await page
          .locator('.bunki-moment:not(.bunki-moment--still) .bunki-moment__crane')
          .count()) === 1,
      );
      check(
        'M10 the crane says what was saved',
        (await page.locator('.bunki-moment__message').innerText()).includes('専門家'),
      );
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(dir, '08-crane.png') });
    } else {
      await page.waitForFunction(() =>
        document.querySelector('.guided-room .gs-card[data-deck="ready"]'),
      );
      await shot(page, dir, '08-saved');
    }
    await page.waitForFunction(() => document.getElementById('mini-take')?.getAttribute('aria-pressed') === 'true');
    // the one Save ▾ menu, as everywhere (John, 2026-10-15 17:20): Saved ✓ stays live. SAVE (2026-11-11): the menu is the
    // chooser, asked before anything is kept; the pick closes it and the Save names the place
    await page.locator('#vocabulary-list-popover').waitFor({ state: 'detached', timeout: 5_000 });
    check(
      'M11 saving asks first: Save unfolds the chooser inside the slip and keeps nothing; the pick of Review keeps the word and Save names its place',
      asked.pressed === 'false' && asked.chooser === 'save' && asked.kept === keptBeforeSave &&
        /^(復習に保存済み ✓|Saved in Review ✓)$/u.test(await page.locator('#mini-take').innerText()) && !(await page.locator('#mini-take').isDisabled()) &&
        (await page.locator('#mini-take').getAttribute('aria-expanded')) === 'false',
      `${JSON.stringify(asked)} ${await activeAction(page)}`,
    );
    const afterSave = await stored(page);
    check(
      'S1 the saved word is recorded once, with its source',
      afterSave.savedWords.length === 1 &&
        afterSave.savedWords[0].wordId === 'word_62' &&
        afterSave.savedWords[0].sourceId === Q[0] &&
        afterSave.savedWords[0].status === 'added',
      JSON.stringify(afterSave.savedWords),
    );
    check(
      'S2 saving never changes a recorded answer',
      JSON.stringify(afterSave.answers) === answersBeforeSave,
    );
    const trayAfter = await traySummary(page);
    check(
      'S3 覚える reached the real deck (the 覚 count moved)',
      trayAfter !== trayBefore,
      `${trayBefore} → ${trayAfter}`,
    );
    check(
      'S4 the word is in the app’s own review queue',
      (await dueKeys(page)).includes('word:専門家'),
    );
    if (MOMENTS) await page.locator('.bunki-moment').waitFor({ state: 'detached', timeout: 5_000 });
    // An explicit Remove on a word slip is the same action as in Reader.
    // This is deliberately different from undoing an automatic follow-up.
    const originalWord = (await readAppRecord(page)).taken.find((row) => row.id === '専門家');
    await page.locator('#mini #mini-place-remove').click({ timeout: 5_000 });
    const undoSave = page.locator('#saved-news-action, #reader-toast-action');
    const offered = await undoSave.waitFor({ timeout: 3_000 }).then(() => true, () => false);
    const noWord = !(await readAppRecord(page)).taken.some((row) => row.id === '専門家');
    check(
      'S4a slip Remove explicitly removes the started word and offers Undo',
      noWord && offered && (await undoSave.innerText()).trim() === 'Undo' &&
        (await undoSave.locator('..').innerText()).includes('専門家'),
    );
    check(
      'S4d after Remove the slip offers a fresh save and no second Remove',
      (await page.locator('#mini #mini-take').getAttribute('aria-pressed')) === 'false' &&
        (await page.locator('#mini #mini-place-remove').count()) === 0,
    );
    if (offered) await undoSave.click();
    const restoredSlip = await waitForAppRecord(page, (record) =>
      record.taken.some((row) => row.id === '専門家'),
    );
    check(
      'S4b slip Undo restores the exact started record, with a single Guided link',
      noWord && isDeepStrictEqual(restoredSlip.taken.filter((row) => row.id === '専門家'), [originalWord]) &&
        isDeepStrictEqual((await stored(page)).savedWords, afterSave.savedWords),
    );
    // A tap on the app bar's Undo is outside the slip, so it can close
    // the slip. Reopen the very same occurrence and check its restored state.
    if (!(await page.locator('#mini').count())) {
      await doors.nth(occurrence).evaluate((node) => node.scrollIntoView({ block: 'center' }));
      await teachingStage(page, doors.nth(occurrence));
    }
    await page.locator('#mini #mini-take[aria-pressed="true"]').waitFor({ timeout: 5_000 });
    // Escape steps out one layer at a time: the menu first, back to Save; then the slip. SAVE (2026-11-11): the pick closed
    // the chooser, so a press on the saved word's Save opens it again (to move the word) before Escape folds it
    // (a press within a breath, SAVE_PRESS_MS, of the last press on the same Save is the same press: it waits that out)
    await page.waitForTimeout(650);
    await page.locator('#mini #mini-take').click();
    await page.locator('#mini #vocabulary-list-popover.is-chooser[data-chooser="move"]').waitFor({ timeout: 5_000 });
    check(
      'S4c the word box carries the only Remove control and the move chooser does not duplicate it',
      (await page.locator('#mini #mini-place-remove').count()) === 1 &&
        (await page.locator('#mini #save-chooser-remove').count()) === 0,
    );
    await page.keyboard.press('Escape');
    await page.locator('#vocabulary-list-popover').waitFor({ state: 'detached', timeout: 5_000 });
    check('M11b Escape on the menu folds it and gives the keyboard back to Save', await page.evaluate(() => document.activeElement?.id === 'mini-take'), await activeAction(page));
    await page.locator('#mini').focus();
    await page.keyboard.press('Escape');
    await page.locator('#mini').waitFor({ state: 'detached', timeout: 5_000 });
    check(
      'J8 Escape on the slip returns focus to the exact occurrence of the word',
      await page.evaluate(
        (n) =>
          document.activeElement ===
          document.querySelectorAll('.guided-room .gs-word[data-word="word_62"]')[n],
        occurrence,
      ),
    );

    // J · Q2 correct: no samurai
    await act(page, 'next').click();
    await answer(page, 1);
    await page.waitForTimeout(400);
    check('M12 a correct answer never cuts', (await page.locator('.samurai-effect').count()) === 0);
    check(
      'J9 a correct answer puts Next first',
      (await page.locator('.guided-room .gs-button.primary[data-action="next"]').count()) === 1,
    );
    // a card added outside the room, through the app's own dictionary sheet (S: its one Save in the bar — the foot's
    // 覚える, #take, which this pinned, is gone), is read back by the room like any other real row
    await act(page, 'explain').click();
    const door58 = page.locator('.guided-room .gs-word[data-word="word_58"]').first();
    await door58.evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await teachingStage(page, door58);
    await pressOccurrence(page, door58);
    await page.locator('#sheet').waitFor({ timeout: 10_000 });
    // the room retained under a word page takes no action: a synthetic Next and the room's own keys change neither
    // the session nor the page above it
    const covered = { record: await stored(page), sheet: await page.locator('#sheet').getAttribute('data-node') };
    const coveredNext = await page.evaluate(() => {
      const next = document.querySelector('.guided-room [data-action="next"]');
      next?.click();
      return !!next;
    });
    await page.keyboard.press('1');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    check(
      'S0c a word page over the retained room holds it: a synthetic Next, 1 and ArrowRight change neither the session nor the page',
      coveredNext &&
        JSON.stringify(await stored(page)) === JSON.stringify(covered.record) &&
        (await page.locator('#sheet').getAttribute('data-node')) === covered.sheet,
      JSON.stringify({ coveredNext, sheet: covered.sheet }),
    );
    const beforePageSave = await readAppRecord(page);
    await page.locator('#sheet #sheet-take').click();
    // SAVE (2026-11-11): Save asks where the word goes first (a drawer under the bar); Review, the study queue, is picked
    await page.locator('#vocabulary-list-popover.is-drawer #mini-review').click();
    await page.waitForFunction(
      () => document.querySelector('#sheet #sheet-take')?.getAttribute('aria-pressed') === 'true',
    );
    // M6: a saved word is a card at once. One row, started and due, with no answer recorded for it
    const savedOutside = await readAppRecord(page);
    const savedRows = savedOutside.taken.filter((row) => row.id === '支障');
    check(
      'S0 entry sheet Save makes 支障 one started card, due and without a grade',
      !beforePageSave.taken.some((row) => row.id === '支障') &&
        savedRows.length === 1 && Number.isFinite(savedRows[0].started) &&
        (await dueKeys(page)).filter((key) => key === 'word:支障').length === 1 &&
        isDeepStrictEqual(savedOutside.srs, beforePageSave.srs) &&
        isDeepStrictEqual(savedOutside.revlog, beforePageSave.revlog),
      JSON.stringify(savedRows),
    );
    await page.locator('#sheet-back').click();
    await page.locator('#sheet').waitFor({ state: 'detached', timeout: 5_000 });
    // back in the room, the slip's Save knows that card: it offers to move the word and never starts it a second time
    await page.locator('#mini[data-from="guided"] #mini-take[aria-pressed="true"]').waitFor({ timeout: 5_000 });
    await page.waitForTimeout(650);
    await page.locator('#mini #mini-take').click();
    await page.locator('#mini #vocabulary-list-popover.is-chooser[data-chooser="move"]').waitFor({ timeout: 5_000 });
    const heldSlip = await readAppRecord(page);
    check(
      'S0a the slip’s Save offers to move that card and starts nothing a second time',
      isDeepStrictEqual(heldSlip.taken, savedOutside.taken) &&
        isDeepStrictEqual(heldSlip.srs, savedOutside.srs) &&
        isDeepStrictEqual(heldSlip.revlog, savedOutside.revlog) &&
        !((await page.locator('#guided-announcement').textContent()) || '').includes('支障'),
    );
    await page.keyboard.press('Escape');
    await page.locator('#vocabulary-list-popover').waitFor({ state: 'detached', timeout: 5_000 });
    check(
      'S0b the word’s slip reads that card as already saved: Saved ✓, live, its lists menu one press away',
      !(await page.locator('#mini #mini-take').isDisabled()) &&
        // SAVE (2026-11-11): a saved word's Save names its place
        /^(復習に保存済み ✓|Saved in Review ✓)$/u.test(await page.locator('#mini #mini-take').innerText()) &&
        (await page.locator('#mini #mini-take').getAttribute('data-save-menu')) === 'true' &&
        (await page.locator('#mini #mini-take').getAttribute('aria-expanded')) === 'false',
    );
    await page.locator('#mini').focus();
    await page.keyboard.press('Escape');
    await page.locator('#mini').waitFor({ state: 'detached', timeout: 5_000 });
    await act(page, 'next').click();

    // J · Q3: explanation first, a grammar branch, back to the same place
    await act(page, 'explain').click();
    const assisted = await stored(page);
    check(
      'J10 an explanation before answering marks the answer assisted',
      assisted.answers[Q[2]].helpBefore === true,
    );
    await page.locator('.guided-room [data-action="branch"][data-key="sumu"]').click();
    check(
      'J11 a branch opens as its own sheet',
      (await room(page).getAttribute('data-stage')) === 'branch',
    );
    await shot(page, dir, '09-branch');
    await page.locator('#back').click();
    check(
      'J12 戻る closes the branch and returns to the explanation',
      (await room(page).getAttribute('data-stage')) === 'insight',
    );
    check(
      'J13 focus returns to the branch door it left',
      (await page.evaluate(() => document.activeElement?.dataset?.key)) === 'sumu',
    );
    await act(page, 'question').click();
    await answer(page, 1);
    await skipMoment(page);
    await act(page, 'next').click();

    // Q4 wrong; Q5 flagged and right; Q6 right
    await answer(page, 0);
    await skipMoment(page);
    await act(page, 'next').click();
    await act(page, 'flag').click();
    await answer(page, 3);
    await shot(page, dir, '10-reading-notice', { full: true });
    await noOverflow('reading');
    await act(page, 'next').click();
    await answer(page, 0);
    await act(page, 'next').click();
    check(
      'J14 after six questions the summary gathers them',
      (await room(page).getAttribute('data-stage')) === 'summary',
    );
    await shot(page, dir, '11-summary', { full: true });

    // S · results and Learn: missed and flagged targets go into the real deck
    const takenBeforeFinishSorted = (await readAppRecord(page)).taken
      .map((card) => `${card.t}:${card.id}`)
      .sort();
    const takenBeforeFinishKeys = new Set(takenBeforeFinishSorted);
    await act(page, 'finish').click();
    await waitNoPending(page);
    const finished = await stored(page);
    check(
      'J15 Learn gathers the missed and flagged questions',
      JSON.stringify(finished.learn.map((row) => row.id)) ===
        JSON.stringify([Q[0], Q[2], Q[3], Q[4]]),
      JSON.stringify(finished.learn.map((row) => row.id)),
    );
    const statuses = Object.fromEntries(
      finished.learn.flatMap((row) => row.cards.map((card) => [card.key, card.status])),
    );
    check(
      'S5 each supported target was saved in the deck',
      statuses['word:点検'] === 'added' &&
        statuses['grammar:n2-mono-no'] === 'added' &&
        statuses['word:受付'] === 'added' &&
        statuses['word:済ませる'] === 'added',
      JSON.stringify(statuses),
    );
    check(
      'S6 a pattern Bunki has no card for says so instead of inventing one',
      (await page
        .locator('.guided-room [data-learn-row$=":q05"] .gs-card[data-deck="none"]')
        .count()) === 1,
    );
    const due = await dueKeys(page);
    const expectedFollowupKeys = ['word:点検', 'grammar:n2-mono-no', 'word:受付', 'word:済ませる'].sort();
    const afterFinishTaken = (await readAppRecord(page)).taken;
    const afterFinishSorted = afterFinishTaken.map((card) => `${card.t}:${card.id}`).sort();
    const expectedAfterFinishSorted = [...takenBeforeFinishSorted, ...expectedFollowupKeys].sort();
    // Exact sorted-multiset equality preserving multiplicity + unstarted check on every newly added row!
    const newlyAdded = afterFinishTaken.filter(
      (card) => !takenBeforeFinishKeys.has(`${card.t}:${card.id}`),
    );
    const newlyAddedKeys = newlyAdded.map((card) => `${card.t}:${card.id}`).sort();
    check(
      'S7 every automatic follow-up is saved without becoming due',
      JSON.stringify(afterFinishSorted) === JSON.stringify(expectedAfterFinishSorted) &&
        newlyAdded.length === expectedFollowupKeys.length &&
        JSON.stringify(newlyAddedKeys) === JSON.stringify(expectedFollowupKeys) &&
        newlyAdded.every((card) => card.started === undefined) &&
        due.length === 2 &&
        due.includes('word:専門家') &&
        due.includes('word:支障'),
      JSON.stringify({ afterFinishSorted, expectedAfterFinishSorted, due }),
    );
    check(
      'S8 the results rows read the real deck',
      (await page.locator('.guided-room .gs-card[data-deck="held-in-deck"]').count()) >= 4,
    );
    await shot(page, dir, '12-results', { full: true });
    await axeClean(page, 'results');
    await noOverflow('results');

    // J · the prepared question for Sensei, and the tutor room's way back
    await act(page, 'sensei-target').click();
    const prepared = await page.locator('#guided-sensei-prompt').inputValue();
    check(
      'J15b Sensei receives the sentence, the first answer and the source',
      prepared.includes('My first answer') && prepared.includes('kairo-original-jlpt-n2-short-01'),
    );
    await shot(page, dir, '12b-sensei', { full: true });
    await act(page, 'tutor').click();
    await page.waitForFunction(() => document.body.dataset.view === 'ai');
    check('J15c the tutor room opens', true);
    await page.locator('#back').click();
    check(
      'J15d 戻る from the tutor returns to the prepared question',
      (await room(page).getAttribute('data-stage')) === 'sensei',
    );
    await page.locator('.guided-room [data-action="nav"][data-view="learn"]').click();

    // undo and restore one row through the same door
    await act(page, 'undo', `[data-id="${Q[4]}"]`).click();
    await page.waitForFunction(
      (id) =>
        !!JSON.parse(
          localStorage.getItem('kairo-guided-session-v1:kairo-guided-n2-living-thread-01'),
        ).learn.find((row) => row.id === id)?.removed,
      Q[4],
    );
    const afterRemoveTaken = (await readAppRecord(page)).taken;
    const removedIds = afterRemoveTaken.map((row) => row.id);
    const afterRemoveSorted = afterRemoveTaken.map((row) => `${row.t}:${row.id}`).sort();
    const afterRemoveTypedKeys = new Set(afterRemoveSorted);
    check(
      'S9 Remove takes the session’s own cards out of the deck',
      !removedIds.includes('受付') && !removedIds.includes('済ませる'),
      JSON.stringify(removedIds),
    );
    await act(page, 'undo', `[data-id="${Q[4]}"]`).click();
    await page.waitForFunction(
      (id) =>
        JSON.parse(
          localStorage.getItem('kairo-guided-session-v1:kairo-guided-n2-living-thread-01'),
        ).learn.find((row) => row.id === id)?.removed === false,
      Q[4],
    );
    await waitNoPending(page);
    const expectedRestoredKeys = ['word:受付', 'word:済ませる'].sort();
    const afterRestoreTaken = (await readAppRecord(page)).taken;
    const afterRestoreSorted = afterRestoreTaken.map((row) => `${row.t}:${row.id}`).sort();
    const expectedAfterRestoreSorted = [...afterRemoveSorted, ...expectedRestoredKeys].sort();
    // Exact sorted-multiset equality preserving multiplicity — replacing an existing row with a duplicate fails!
    const restored = afterRestoreTaken.filter(
      (row) => !afterRemoveTypedKeys.has(`${row.t}:${row.id}`),
    );
    const restoredKeys = restored.map((row) => `${row.t}:${row.id}`).sort();
    check(
      'S10 Restore keeps the same follow-ups without starting reviews',
      JSON.stringify(afterRestoreSorted) === JSON.stringify(expectedAfterRestoreSorted) &&
        restored.length === expectedRestoredKeys.length &&
        JSON.stringify(restoredKeys) === JSON.stringify(expectedRestoredKeys) &&
        restored.every((row) => row.started === undefined),
      JSON.stringify({ afterRestoreSorted, expectedAfterRestoreSorted, restored }),
    );
    await page.locator('.guided-room [data-action="nav"][data-view="learn"]').click();
    await shot(page, dir, '13-learn', { full: true });
    await axeClean(page, 'learn');
    check(
      'S11 Learn lists the saved word with its deck state',
      (await page
        .locator('.guided-room [data-saved-word="word_62"] .gs-card[data-deck="ready"]')
        .count()) === 1,
    );

    // M · the rematch (check-rematch-live): the missed 点検, met again and answered right
    await act(page, 'practice', `[data-id="${Q[0]}"]`).click();
    check(
      'J16 a fresh context opens for the chosen target',
      (await page.locator('.guided-room [data-fresh="tenken"]').count()) === 1,
    );
    await shot(page, dir, '14-fresh');
    await page.locator('.guided-room [name="fresh-answer"][value="0"]').check();
    if (MOMENTS) await page.evaluate(() => {
      // Observe inside the page before the click. Remote assertions can miss
      // the 400ms guard phase entirely on a busy WebKit runner.
      window.__rematchPhases = [];
      window.__rematchObserver = new MutationObserver((records) => {
        let lastRoot = null;
        for (const record of records) {
          const root = record.target;
          if (!(root instanceof Element) || !root.matches('.samurai-effect--rematch')) continue;
          // oldValue preserves intermediate mutations even if callbacks batch.
          window.__rematchPhases.push(record.oldValue || '');
          lastRoot = root;
        }
        if (lastRoot) window.__rematchPhases.push(lastRoot.className);
      });
      window.__rematchObserver.observe(document.body, {
        attributes: true, attributeFilter: ['class'], attributeOldValue: true, subtree: true,
      });
    });
    await act(page, 'check-fresh').click();
    if (MOMENTS) {
      await page.locator('.samurai-effect--rematch').waitFor({ timeout: 3_000 });
      check(
        'M13 the rematch plays for a missed target answered right later',
        (await page.locator('.samurai-effect--rematch').count()) === 1,
      );
      check(
        'M14 the rematch verdict is explicit',
        (await page.locator('#samurai-effect-title').innerText()).trim() === 'Correct.',
      );
      // Require an observed guard without resolve before the first resolve.
      // Capture starts before play, so delayed driver polling loses no phases.
      check(
        'M16 the learner blocks (guard) before the samurai bows',
        await page
          .waitForFunction(
            () => {
              const phases = window.__rematchPhases || [];
              const guard = phases.findIndex(value => value.split(' ').includes('samurai-effect--guard')
                && !value.split(' ').includes('samurai-effect--resolve'));
              const resolve = phases.findIndex(value => value.split(' ').includes('samurai-effect--resolve'));
              return guard >= 0 && (resolve < 0 || guard < resolve);
            },
            null,
            { timeout: 3_000 },
          )
          .then(
            () => true,
            () => false,
          ),
      );
      await page.evaluate(() => window.__rematchObserver.disconnect());
      await page.screenshot({ path: join(dir, '15-rematch-block.png') });
      await page.waitForTimeout(900);
      await page.screenshot({ path: join(dir, '16-rematch-bow.png') });
      await page.keyboard.press('Escape');
    }
    check(
      'M15 the original answer stays wrong in the record',
      (await stored(page)).answers[Q[0]].correct === false,
    );
    check(
      'M17 after the fresh verdict, focus rests on the next step',
      (await activeAction(page)) === 'expression',
    );
    await shot(page, dir, '17-fresh-verdict');

    // J · a sentence of one's own, then the return field
    await act(page, 'expression').click();
    await page.locator('#guided-draft').fill('実物を見ないことには、何も決められない。');
    await shot(page, dir, '18-expression');
    await act(page, 'record-return').click();
    check('J17 the return field opens', (await room(page).getAttribute('data-stage')) === 'field');
    const field = await stored(page);
    check('J18 the practised target is marked practised', field.reviewed.includes(Q[0]));
    check(
      'J19 the field offers only the two deliberately started cards',
      /review what is ready · 2/u.test(await act(page, 'review').innerText()),
      await act(page, 'review').innerText(),
    );
    check(
      'J19b a target with no Learn row still shows the card the deck already holds',
      /Ready to review/u.test(
        await page.locator('.guided-room .gs-node[data-index="1"]').innerText(),
      ),
      await page.locator('.guided-room .gs-node[data-index="1"]').innerText(),
    );
    check(
      'J20 the sentence is kept as the learner’s own words',
      (await page.locator('.guided-room .gs-personal-line').innerText()).includes(
        '実物を見ないことには',
      ),
    );
    await shot(page, dir, '19-return-field', { full: true });
    await axeClean(page, 'return field');
    await noOverflow('field');
    await act(page, 'return-home').click();
    check(
      'J21 returning, the front door carries what is ready in the deck',
      (await page.locator('.guided-room .gs-duecard').count()) === 1,
    );
    await shot(page, dir, '20-return-home', { full: true });

    // J · progress survives a reload
    const beforeReload = await stored(page);
    await page.reload();
    await ready(page);
    await openRoomFromHall(page);
    const afterReload = await stored(page);
    check(
      'J22 reload keeps the whole session',
      JSON.stringify(afterReload) === JSON.stringify(beforeReload),
    );
    check(
      'S0d the word saved from its page is the same one started card after a reload',
      savedRows.length === 1 &&
        isDeepStrictEqual((await readAppRecord(page)).taken.filter((row) => row.id === '支障'), savedRows),
    );
    check(
      'J23 reload returns to the same place in the room',
      (await room(page).getAttribute('data-stage')) === 'home' &&
        (await page.locator('.guided-room .gs-duecard').count()) === 1,
    );
    await page.locator('.guided-room [data-action="nav"][data-view="learn"]').click();
    check(
      'J24 reload keeps the saved word in Learn',
      (await page.locator('.guided-room [data-saved-word="word_62"]').count()) === 1,
    );

    // S · the SRS lists page shows the session's cards
    const revealDeckTable = async () => {
      await page.waitForSelector('#deck-table', { state: 'attached', timeout: 20_000 });
      const detail = page.locator('details#today-record');
      if ((await detail.count()) && !(await detail.evaluate((d) => d.open))) {
        await detail.locator('> summary').click();
      }
      await page.locator('#deck-table').waitFor({ state: 'visible', timeout: 20_000 });
    };
    await act(page, 'deck').click();
    await revealDeckTable();
    const counts = await page.evaluate(() => {
      const all = document.querySelector('#deck-table .deck-row.deck-all');
      return {
        newCount: Number(all?.querySelector('.c-new')?.textContent || 0),
        start: document.querySelector('#review-start')?.textContent || '',
        disabled: document.querySelector('#review-start')?.disabled,
      };
    });
    check(
      'S12 #deck-table counts the two cards explicitly started',
      counts.newCount === 2,
      JSON.stringify(counts),
    );
    const dueBefore = await dueKeys(page);
    const expectedDueBefore = ['word:専門家', 'word:支障'].sort();
    const actualDueBefore = [...dueBefore].sort();
    await page.getByRole('button', { name: 'start learning 受付', exact: true }).click();
    await page.waitForFunction(
      () => window.__KAIRO_SRS__.dueKeys().includes('word:受付'),
      null,
      { timeout: 10_000 },
    );
    await page.waitForFunction(
      () => /\b3\s*cards?\b/iu.test(document.querySelector('#review-start')?.textContent || ''),
      null,
      { timeout: 10_000 },
    );
    const dueAfter = await dueKeys(page);
    const expectedDueAfter = ['word:受付', 'word:専門家', 'word:支障'].sort();
    const actualDueAfter = [...dueAfter].sort();
    const countsAfter = await page.evaluate(() => {
      const all = document.querySelector('#deck-table .deck-row.deck-all');
      return {
        newCount: Number(all?.querySelector('.c-new')?.textContent || 0),
        start: document.querySelector('#review-start')?.textContent || '',
        disabled: document.querySelector('#review-start')?.disabled,
      };
    });
    check(
      'S13 starting one saved follow-up adds only that card to review',
      actualDueBefore.length === 2 &&
        actualDueBefore.join('|') === expectedDueBefore.join('|') &&
        countsAfter.newCount === 3 &&
        countsAfter.disabled === false &&
        /\b3\s*cards?\b/iu.test(countsAfter.start) &&
        actualDueAfter.length === 3 &&
        actualDueAfter.join('|') === expectedDueAfter.join('|'),
      JSON.stringify({ before: counts, after: countsAfter, dueBefore, dueAfter }),
    );
    await shot(page, dir, '21-srs-lists', { full: true });
    await page.locator('#review-start').click();
    await page.waitForFunction(() => document.body.dataset.view === 'review');
    const face = await page.locator('#app main').innerText();
    check(
      'S14 the first review card is one the session added',
      ['専門家', '点検', 'ものの', '受付', '済ませる', '支障'].some((word) => face.includes(word)),
      face.slice(0, 80),
    );
    await shot(page, dir, '22-srs-review-card');
    await page.locator('#zen-exit').click();
    await revealDeckTable();
    await page.locator('#back').click();
    await room(page).waitFor({ state: 'visible', timeout: 20_000 });
    check('S15 戻る from the lists page returns to the guided room', await room(page).isVisible());

    // An unreviewed card can already be in active learning. Undo the
    // Learn row after reload and explicit Start, protecting that decision.
    const beforeUndo = await readAppRecord(page);
    const started = (record, id) => record.taken.find((card) => card.t === 'word' && card.id === id);
    await act(page, 'undo', `[data-id="${Q[4]}"]`).click();
    await page.waitForFunction(({ key, id }) =>
      JSON.parse(localStorage.getItem(key))?.learn.find((row) => row.id === id)?.removed,
    { key: KEY, id: Q[4] });
    const afterUndo = await readAppRecord(page);
    await page.waitForFunction(() =>
      document.getElementById('guided-announcement')?.textContent.includes('Removed from this list.'),
    );
    check(
      'S16a the announcement distinguishes the removed row from the retained card',
      (await page.locator('#guided-announcement').textContent()).includes('受付 stays in your deck') &&
        (await page.locator('.guided-room .gs-notice').first().textContent()).includes('受付 stays in your deck'),
    );
    check(
      'S16 Undo protects the started 受付 and removes only the unchanged 済ませる',
      Number.isFinite(started(beforeUndo, '受付')?.started) &&
        isDeepStrictEqual(started(afterUndo, '受付'), started(beforeUndo, '受付')) &&
        !started(afterUndo, '済ませる') &&
        isDeepStrictEqual(afterUndo.srs, beforeUndo.srs) &&
        isDeepStrictEqual(afterUndo.revlog, beforeUndo.revlog),
    );
    await act(page, 'remove-word', '[data-word="word_62"]').click();
    await page.waitForFunction((key) =>
      !JSON.parse(localStorage.getItem(key))?.savedWords.some((row) => row.wordId === 'word_62'), KEY);
    const afterWord = await readAppRecord(page);
    await page.waitForFunction(() =>
      document.getElementById('guided-announcement')?.textContent.includes('Word removed from this list.'),
    );
    check(
      'S17a the announcement confirms that the word card stays in the deck',
      (await page.locator('#guided-announcement').textContent()).includes('stays in your deck'),
    );
    check(
      'S17 removing a word from Learn leaves an explicitly started review in the deck',
      isDeepStrictEqual(afterWord.taken, afterUndo.taken) &&
        isDeepStrictEqual(afterWord.srs, afterUndo.srs) &&
        isDeepStrictEqual(afterWord.revlog, afterUndo.revlog),
    );

    check('X1 no horizontal overflow at any stage', overflowAt.length === 0, overflowAt.join(' '));
    check(
      'X2 unrelated storage is untouched',
      (await page.evaluate(() => localStorage.getItem('unrelated-data'))) === 'keep',
    );
  } catch (error) {
    check('journey completed without an exception', false, error.message);
    await page.screenshot({ path: join(dir, 'zz-failure.png') }).catch(() => {});
  } finally {
    check('X3 no page errors', errors.length === 0, errors.join(' | '));
    problems.push(...errors.map((error) => `${current}: ${error}`));
    await context.close();
  }
}

/* ------------------------------------------------------------- P (promotion) */
/** A word kept before saving meant starting has a row with no start and no answers. The slip's Save starts that very row;
 * the session then links it as a word the deck already held. */
async function promotion(browser, browserName) {
  current = `${browserName}-promotion`;
  const dir = join(SHOTS, current);
  mkdirSync(dir, { recursive: true });
  const context = await newContext(browser, {
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  watchErrors(page, errors);
  try {
    await page.route('**/__guided-seed.html', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>seed</title>' }));
    await page.goto(`${origin}/__guided-seed.html`);
    await page.evaluate(() => localStorage.setItem('kairo-corridor-v1', JSON.stringify({
      v: 1, taken: [{ t: 'word', id: '支障', label: '支障', ts: 1700000000000 }], srs: {}, revlog: [], obslog: [], readDone: {},
    })));
    await page.goto(`${origin}/index.html?entry=shelf&ui=bi`);
    await ready(page);
    const kept = await readAppRecord(page);
    check(
      'P0 the word kept earlier is one row, not started and not due',
      kept.taken.length === 1 && kept.taken[0].id === '支障' && kept.taken[0].started === undefined &&
        !(await dueKeys(page)).includes('word:支障'),
      JSON.stringify(kept.taken),
    );
    await openRoomFromHall(page);
    await act(page, 'setup').click();
    await act(page, 'start').click();
    await page.locator('.guided-room .gs-progress [data-index="1"]').click();
    await act(page, 'explain').click();
    const door = page.locator('.guided-room .gs-word[data-word="word_58"]').first();
    await door.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await teachingStage(page, door);
    await page.locator('#mini #mini-take[aria-pressed="false"]').click();
    await page.locator('#mini #mini-review').click();
    const promoted = await waitForAppRecord(page, (record) =>
      record.taken.some((row) => row.id === '支障' && Number.isFinite(row.started)),
    );
    await page.waitForFunction(() => document.getElementById('guided-announcement')?.textContent.includes('支障'));
    check(
      'P1 Guided Save starts that exact row and announces the change without a grade',
      (await page.locator('#guided-announcement').textContent()) === '支障 · review started' &&
        (await dueKeys(page)).filter((key) => key === 'word:支障').length === 1 &&
        isDeepStrictEqual(promoted.taken, [{ ...kept.taken[0], started: promoted.taken[0].started }]) &&
        isDeepStrictEqual(promoted.srs, kept.srs) &&
        isDeepStrictEqual(promoted.revlog, kept.revlog),
      JSON.stringify(promoted.taken),
    );
    check(
      'P2 the session links it as a word the deck already held',
      (await stored(page)).savedWords.find((row) => row.wordId === 'word_58')?.status === 'existing',
    );
    await shot(page, dir, '50-promoted');
  } catch (error) {
    check('promotion walk completed without an exception', false, error.message);
    await page.screenshot({ path: join(dir, 'zz-failure.png') }).catch(() => {});
  } finally {
    check('X3 no page errors', errors.length === 0, errors.join(' | '));
    problems.push(...errors.map((error) => `${current}: ${error}`));
    await context.close();
  }
}

/* --------------------------------------------------- M · switches and reduced motion */
async function switches(browser, browserName) {
  current = `${browserName}-moments`;
  const dir = join(SHOTS, current);
  mkdirSync(dir, { recursive: true });
  const context = await newContext(browser, {
    viewport: { width: 390, height: 844 },
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  watchErrors(page, errors);
  try {
    // Hfix-1B · in 日本語 the room's doors are plain Japanese words (地図 · 見直す · 出典), never 場 or 覚, and no tutor's door
    await page.goto(`${origin}/index.html?entry=shelf&ui=ja`);
    await ready(page);
    await openRoomFromHall(page);
    const jaDoors = await page.locator('.guided-room .gs-bar .gs-nav').evaluateAll((ns) => ns.map((n) => n.innerText.trim()));
    check('J1d in 日本語 the room\'s doors read 地図 · 見直す · 出典 (no tutor set up)', JSON.stringify(jaDoors) === JSON.stringify(['地図', '見直す', '出典']), JSON.stringify(jaDoors));
    await page.goto(`${origin}/index.html?entry=shelf&ui=bi`);
    await ready(page);
    await openRoomFromHall(page);
    await openSettings(page);
    await page.locator('.guided-room [data-moment-mode]').selectOption('dramatic');
    await openSettings(page);
    await act(page, 'samurai-demo').click();
    await page.locator('.samurai-effect').waitFor();
    check(
      'M20 dramatic is a real style',
      (await page.locator('.samurai-effect--dramatic').count()) === 1,
    );
    check(
      'M21 the demo says no result is recorded',
      /no result recorded/iu.test(await page.locator('.samurai-effect__eyebrow').innerText()),
    );
    // dramatic cuts to black at the strike (1020 ms); the stage returns by ~1300 ms
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(dir, '30-dramatic.png') });
    await page.locator('[data-moment-skip]').click();
    check('M22 Skip dismisses', (await page.locator('.samurai-effect').count()) === 0);
    await openSettings(page);
    await page.locator('.guided-room [data-moment-mode]').selectOption('quiet');
    await act(page, 'setup').click();
    await act(page, 'start').click();
    await answer(page, 1);
    await page.waitForTimeout(500);
    check(
      'M23 quiet plays no samurai on a miss, only the cut on the sheet',
      (await page.locator('.samurai-effect').count()) === 0 &&
        (await page.locator('.guided-room .gs-slash').count()) === 1,
    );
    await act(page, 'samurai-replay').click();
    await page.locator('.samurai-effect--quiet').waitFor();
    check(
      'M24 quiet still plays an explicit replay, briefly',
      (await page.locator('.samurai-effect--quiet').count()) === 1,
    );
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, '31-quiet-replay.png') });
    await page.locator('.samurai-effect').waitFor({ state: 'detached', timeout: 3_000 });
    await openSettings(page);
    await page.locator('.guided-room [data-moment-mode]').selectOption('playful');
    await openSettings(page);
    await act(page, 'moments-toggle').click();
    await page.reload();
    await ready(page);
    await openRoomFromHall(page);
    check(
      'M25 the off switch persists across a reload',
      (await act(page, 'moments-toggle').getAttribute('aria-pressed')) === 'false',
    );
    await act(page, 'next').click();
    await answer(page, 0);
    await page.waitForTimeout(500);
    check(
      'M26 with moments off, a miss plays nothing',
      (await page.locator('.samurai-effect').count()) === 0,
    );
    await openSettings(page);
    await act(page, 'moments-toggle').click();
    const sprite = await page.evaluate(async () => {
      const probe = document.createElement('div');
      probe.className = 'samurai-effect__samurai-art';
      document.body.append(probe);
      const url = getComputedStyle(probe).backgroundImage;
      probe.remove();
      const src = url.replace(/^url\(["']?/u, '').replace(/["']?\)$/u, '');
      const image = new Image();
      image.src = src;
      await image.decode();
      return { url, width: image.naturalWidth, height: image.naturalHeight };
    });
    check(
      'M27 the sprite sheet is the provenance-noted asset and decodes',
      /guided\/samurai-sprites-v2\.png/u.test(sprite.url) &&
        sprite.width === 1226 &&
        sprite.height === 1283,
      JSON.stringify(sprite),
    );
    const provenance = await page.request.get(`${origin}/guided/SAMURAI-PROVENANCE.md`);
    check(
      'M28 the sprite’s provenance note ships beside it',
      provenance.ok() &&
        (await provenance.text()).includes(
          '4073e2511a9b7379f3736355e9cda52fd878a7b1b778e24e79bfdf9cccc67848',
        ),
    );
    await openSettings(page);
    await act(page, 'samurai-demo').click();
    await page.locator('.samurai-effect').waitFor();
    await page.locator('[data-moment-report]').click();
    await page.waitForFunction(() => !!document.querySelector('dialog.br-sheet[open]'), null, {
      timeout: 5_000,
    });
    check(
      'M29 Report a problem is reachable from the moment',
      (await page.locator('dialog.br-sheet[open]').count()) === 1,
    );
    check(
      'M30 opening a report ends the moment and lifts the glass',
      (await page.locator('.samurai-effect').count()) === 0 &&
        !(await page.evaluate(() => document.getElementById('app').hasAttribute('inert'))),
    );
    await page.locator('dialog.br-sheet [data-br="close"]').first().click();
  } catch (error) {
    check('moment switches completed without an exception', false, error.message);
    await page.screenshot({ path: join(dir, 'zz-failure.png') }).catch(() => {});
  } finally {
    check('X3 no page errors', errors.length === 0, errors.join(' | '));
    problems.push(...errors.map((error) => `${current}: ${error}`));
    await context.close();
  }

  current = `${browserName}-reduced`;
  const reducedContext = await newContext(browser, {
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  const reduced = await reducedContext.newPage();
  const reducedErrors = [];
  watchErrors(reduced, reducedErrors);
  try {
    await reduced.goto(`${origin}/index.html?entry=shelf&ui=bi`);
    await ready(reduced);
    await openRoomFromHall(reduced);
    await act(reduced, 'setup').click();
    await act(reduced, 'start').click();
    await answer(reduced, 1);
    await reduced.waitForTimeout(500);
    check(
      'M31 reduced motion suppresses the automatic samurai',
      (await reduced.locator('.samurai-effect').count()) === 0,
    );
    check(
      'M32 reduced motion still shows the cut, drawn',
      (await reduced.locator('.guided-room .gs-slash').count()) === 1,
    );
    await act(reduced, 'samurai-replay').click();
    await reduced.locator('.samurai-effect').waitFor();
    check(
      'M33 an explicit replay is still available',
      (await reduced.locator('.samurai-effect').count()) === 1,
    );
    // the run class lands on the next animation frame, which a loaded machine can hold past a
    // fixed 100 ms; the wait still asks for motion before the impact, as that read did, so a
    // replay that reduced motion stilled times out here, while the scene is still up to skip
    check(
      'M34 the explicit replay actually animates',
      await reduced
        .waitForFunction(
          () => {
            const root = document.querySelector('.samurai-effect');
            const node = root?.querySelector('.samurai-effect__samurai');
            return (
              !!node &&
              !root.classList.contains('samurai-effect--impact') &&
              getComputedStyle(node).animationName !== 'none'
            );
          },
          null,
          { timeout: 2_000 },
        )
        .then(
          () => true,
          () => false,
        ),
    );
    await reduced.locator('[data-moment-skip]').click();
    await reduced.evaluate(() => {
      document.querySelector('.guided-room [data-action="samurai-replay"]').click();
      document.querySelector('.guided-room [data-action="samurai-replay"]').click();
    });
    check('M35 replays never stack', (await reduced.locator('.samurai-effect').count()) === 1);
    await reduced.evaluate(() =>
      document.querySelector('.guided-room [data-action="next"]').click(),
    );
    check(
      'M36 navigation takes the moment off the glass',
      (await reduced.locator('.samurai-effect').count()) === 0,
    );
    await act(reduced, 'explain').click();
    // the first word door of whichever explanation is open: its slip, then Save (the walk is about the crane)
    await teachingStage(reduced, reduced.locator('.guided-room .gs-word').first());
    await reduced.locator('#mini[data-from="guided"] #mini-take').waitFor({ timeout: 5_000 });
    await reduced.locator('#mini #mini-take').click();
    // SAVE (2026-11-11): the crane flies on the pick, not the press
    await reduced.locator('#mini #mini-review').click();
    await reduced.locator('.bunki-moment').waitFor();
    check(
      'M37 under reduced motion the crane stays still: only the line',
      (await reduced.locator('.bunki-moment--still').count()) === 1,
    );
    await reduced.screenshot({
      path: join(SHOTS, `${browserName}-moments`, '32-reduced-save.png'),
    });
  } catch (error) {
    check('reduced-motion walk completed without an exception', false, error.message);
  } finally {
    check('X3 no page errors', reducedErrors.length === 0, reducedErrors.join(' | '));
    problems.push(...reducedErrors.map((error) => `${current}: ${error}`));
    await reducedContext.close();
  }
}

/* ------------------------------------------------------------------ R · restart */
async function restart(browser, browserName) {
  current = `${browserName}-restart`;
  const dir = join(SHOTS, current);
  mkdirSync(dir, { recursive: true });
  const context = await newContext(browser, {
    viewport: { width: 390, height: 844 },
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  watchErrors(page, errors);
  try {
    await page.goto(`${origin}/index.html?entry=shelf&ui=bi`);
    await ready(page);
    const original = await page.evaluate(
      async ({ key, ids }) => {
        const engine = await import('/guided-session-engine.mjs');
        const set = await (await fetch('/guided/sets/n2-living-thread-01.json')).json();
        let state = engine.createGuidedState(set.id, ids);
        const step = (event) => {
          state = engine.reduceGuidedState(state, { at: 1000, ...event });
        };
        step({ type: 'START' });
        for (const q of set.questions)
          step({
            type: 'COMMIT',
            id: q.id,
            choice: (q.correct + 1) % q.options.length,
            correct: false,
          });
        step({ type: 'DRAFT', text: '前のセッションの文章。' });
        step({
          type: 'FINISH',
          questions: set.questions.map((q) => ({ id: q.id, target: q.target.label })),
        });
        localStorage.setItem(key, JSON.stringify(state));
        localStorage.setItem('unrelated-data', 'keep');
        return state;
      },
      { key: KEY, ids: Q },
    );
    await openRoomFromHall(page);
    const state = () => stored(page);
    check('R1 a completed session is reproduced', (await state()).finished === true);
    if (MOMENTS) {
      await openSettings(page);
      await act(page, 'samurai-demo').click();
      await page.locator('.samurai-effect').waitFor();
      check(
        'R2 watch works on a completed session',
        (await page.locator('.samurai-effect').count()) === 1,
      );
      await page.keyboard.press('Escape');
    }
    check(
      'R3 watching (or opening) never regrades',
      JSON.stringify(await state()) === JSON.stringify(original),
    );
    await openSettings(page);
    await act(page, 'restart').click();
    let s = await state();
    check(
      'R4 restart opens question 1, fresh and unlocked',
      s.view === 'question' &&
        s.index === 0 &&
        s.started &&
        !s.finished &&
        Object.values(s.answers).every((a) => a.choice === null) &&
        (await page.locator('.guided-room [name="answer"]:enabled').count()) === 4,
    );
    check(
      'R5 the old Learn rows and draft do not leak',
      !s.learn.length && !s.draft && !s.fresh.revealed,
    );
    check(
      'R6 the previous session is kept exactly',
      (await page.evaluate((key) => localStorage.getItem(`${key}:previous`), KEY)) ===
        JSON.stringify(original),
    );
    await shot(page, dir, '40-restarted', { full: true });
    // check-integrated-moments: every target carries its reading, every explanation has doors
    const readings = await page.evaluate(async () =>
      (await (await fetch('/guided/sets/n2-living-thread-01.json')).json()).questions.map(
        (q) => q.target.reading,
      ),
    );
    for (const [i, reading] of readings.entries()) {
      await page.locator(`.guided-room .gs-progress [data-index="${i}"]`).click();
      await act(page, 'explain').click();
      check(
        `R6.${i + 1} Q${i + 1}’s target carries its reading`,
        (await page.locator('.guided-room .gs-target').innerText()).includes(reading),
        reading,
      );
      check(
        `R6.${i + 1} Q${i + 1}’s explanation has word doors`,
        (await page.locator('.guided-room .gs-word').count()) > 0,
      );
      await act(page, 'question').click();
    }
    await page.locator('.guided-room .gs-progress [data-index="0"]').click();
    await answer(page, 1);
    await skipMoment(page);
    s = await state();
    check('R7 a new wrong answer is recorded', s.answers[Q[0]].choice === 1);
    await page.reload();
    await ready(page);
    await openRoomFromHall(page);
    check(
      'R8 reload keeps the new answer and does not restart again',
      JSON.stringify(await state()) === JSON.stringify(s) &&
        (await page.locator('.samurai-effect').count()) === 0,
    );
    await openSettings(page);
    await act(page, 'restore-session').click();
    check(
      'R9 restore brings back results, Learn and draft exactly',
      JSON.stringify(await state()) === JSON.stringify(original),
    );
    await openSettings(page);
    await act(page, 'restart').click();
    await page.locator('.guided-room [name="answer"][value="1"]').check();
    await openSettings(page);
    await act(page, 'restart').click();
    check(
      'R10 restart also clears a tentative selection',
      (await page.locator('.guided-room [name="answer"]:checked').count()) === 0 &&
        (await act(page, 'check').isDisabled()),
    );
    check(
      'R11 unrelated storage is untouched',
      (await page.evaluate(() => localStorage.getItem('unrelated-data'))) === 'keep',
    );
    await page.locator('.guided-room [data-action="nav"][data-view="about"]').click();
    check(
      'R12 the about page carries the truthful source label',
      /not an official JLPT paper/u.test(await room(page).innerText()),
    );
    await shot(page, dir, '41-about', { full: true });
    await act(page, 'reset').click();
    await act(page, 'reset-confirm').click();
    const cleared = await state();
    check(
      'R13 a confirmed reset clears only this session',
      cleared.view === 'home' &&
        !cleared.started &&
        Object.values(cleared.answers).every((a) => a.choice === null) &&
        (await page.evaluate(() => localStorage.getItem('unrelated-data'))) === 'keep',
    );
  } catch (error) {
    check('restart walk completed without an exception', false, error.message);
    await page.screenshot({ path: join(dir, 'zz-failure.png') }).catch(() => {});
  } finally {
    check('X3 no page errors', errors.length === 0, errors.join(' | '));
    problems.push(...errors.map((error) => `${current}: ${error}`));
    await context.close();
  }
}

/* ------------------------------------------------------------------ H (held) */
const HELD_PAGE = `${origin}/__guided-held.html`;
/** Mount the real room (guided-session.mjs from the built site) over a stub host whose deck
 * writes wait until the script releases them. `source` overrides one question's source fields. */
async function mountHeld(page, { seedBytes = null, source = null, cards = [] } = {}) {
  await page.goto(HELD_PAGE);
  await page.evaluate(
    async ({ key, seedBytes, source, cards }) => {
      if (seedBytes !== null) localStorage.setItem(key, seedBytes);
      const { createGuidedSession } = await import('/guided-session.mjs');
      const deck = new Map(cards);
      const probe = { hold: true, pending: [], deck, writes: [] };
      const nodeKey = (node) => `${node.t}:${node.id}`;
      let room;
      const host = {
        english: () => true,
        storage: () => localStorage,
        render: () => {
          const main = document.getElementById('main');
          main.replaceChildren();
          room.render(main);
        },
        fetchJson: (path) =>
          fetch(new URL(path, document.baseURI))
            .then((response) => response.json())
            .then((json) => {
              if (source && Array.isArray(json.questions)) Object.assign(json.questions[0].source, source);
              return json;
            }),
        openReport: null,
        openTutor: null,
        openEntry: () => {},
        deck: {
          status: (node) => ({ state: deck.has(nodeKey(node)) ? 'taken' : 'take' }),
          info: (nodes) =>
            nodes.map((node) =>
              deck.has(nodeKey(node))
                ? { taken: true, ready: false, studied: false, kind: 'new', when: 'new' }
                : { taken: false, ready: false, studied: false, kind: null, when: '' },
            ),
          title: (node) => node.id,
          add: (node, label, { onAdded } = {}) =>
            new Promise((resolve) => {
              const finish = () => {
                const id = nodeKey(node);
                probe.writes.push(`add ${id}`);
                if (deck.has(id)) return resolve('existing');
                const receipt = crypto.randomUUID().replaceAll('-', '').repeat(2);
                deck.set(id, receipt);
                onAdded?.(receipt);
                return resolve('added');
              };
              if (probe.hold) probe.pending.push(finish);
              else finish();
            }),
          remove: async (node, receipt) => {
            if (!receipt || deck.get(nodeKey(node)) !== receipt) return 'kept';
            if (nodeKey(node) === probe.failRemove) return false;
            probe.writes.push(`remove ${nodeKey(node)}`);
            deck.delete(nodeKey(node));
            return true;
          },
          review: () => false,
          open: () => {},
        },
      };
      probe.release = () => probe.pending.splice(0).forEach((finish) => finish());
      probe.snapshot = () => room.snapshot();
      window.__heldProbe = probe;
      room = createGuidedSession(host);
      host.render();
    },
    { key: KEY, seedBytes, source, cards },
  );
  await page.waitForSelector('.guided-room .gs-main', { timeout: 20_000 });
}
const heldDeck = (page) => page.evaluate(() => [...window.__heldProbe.deck.keys()].sort());
const heldPending = (page) => page.evaluate(() => window.__heldProbe.pending.length);
async function releaseAll(page) {
  for (let round = 0; round < 20; round += 1) {
    await page.waitForTimeout(80);
    if (!(await heldPending(page))) {
      await page.waitForTimeout(120);
      if (!(await heldPending(page))) return;
    }
    await page.evaluate(() => window.__heldProbe.release());
  }
}

async function held(browser, browserName) {
  current = `${browserName}-held`;
  const context = await newContext(browser, {
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  await context.route(HELD_PAGE, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html lang="ja"><meta charset="utf-8"><title>held</title><main id="main"></main></html>',
    }),
  );
  const page = await context.newPage();
  const errors = [];
  watchErrors(page, errors);
  try {
    // 外す while the deck write of an earlier row is still out, then a later FINISH
    await mountHeld(page);
    await page.evaluate(
      async ({ key, ids }) => {
        const engine = await import('/guided-session-engine.mjs');
        const at = Date.now();
        const correct = [0, 1, 0, 2, 3, 0];
        const missed = new Set([0, 1, 4]);
        let state = engine.createGuidedState('kairo-guided-n2-living-thread-01', ids);
        state = engine.reduceGuidedState(state, { type: 'START', at, source: 'held-probe' });
        ids.forEach((id, i) => {
          const choice = missed.has(i) ? (correct[i] + 1) % 4 : correct[i];
          state = engine.reduceGuidedState(state, { type: 'COMMIT', id, choice, correct: !missed.has(i), at, source: 'held-probe' });
        });
        state = engine.reduceGuidedState(state, { type: 'NAVIGATE', view: 'summary', at, source: 'held-probe' });
        engine.saveGuidedState(localStorage, key, state);
      },
      { key: KEY, ids: Q },
    );
    await mountHeld(page);
    await act(page, 'finish').click();
    await page.waitForFunction(() => window.__heldProbe.pending.length === 1, null, { timeout: 10_000 });
    const q09 = Q[4];
    const removeDoor = page.locator(`.guided-room [data-action="undo"][data-id="${q09}"]`);
    check('H1 外す is not offered while the room is still writing its cards', await removeDoor.isDisabled());
    check('H1a Restart waits for the pending card writes', await act(page, 'restart').isDisabled());
    await page.evaluate(() => {
      const button = document.querySelector('.guided-room [data-action="restart"]');
      button.disabled = false;
      button.click();
    });
    const stillSaving = await stored(page);
    check(
      'H1b a stale Restart button cannot move a pending save into a different session',
      stillSaving.finished && stillSaving.learn.some((entry) =>
        entry.cards.some((card) => card.status === 'pending')),
    );
    await page.evaluate((id) => document.querySelector(`.guided-room [data-action="undo"][data-id="${id}"]`)?.click(), q09);
    // a later FINISH while the first write is still out: flag q10, walk to the summary, gather again
    await act(page, 'source', '[data-index="4"]').click();
    await act(page, 'source', '[data-index="5"]').click();
    await act(page, 'flag').click();
    await act(page, 'next').click();
    await act(page, 'finish').click();
    await releaseAll(page);
    const settled = await page.evaluate(() => window.__heldProbe.snapshot());
    const row = (id) => settled.learn.find((entry) => entry.id === id);
    const deckNow = await heldDeck(page);
    const originalCards = await page.evaluate(() => [...window.__heldProbe.deck]);
    check(
      'H2 a row the learner tried to remove mid-write is not left removed with its cards in the deck',
      !(row(q09)?.removed && ['word:受付', 'word:済ませる'].some((key) => deckNow.includes(key))),
      JSON.stringify({ removed: row(q09)?.removed, deck: deckNow }),
    );
    check(
      'H3 a row gathered by a later FINISH is enrolled in the same pass',
      row(Q[5])?.cards.every((card) => card.status === 'added') && deckNow.includes('word:限り'),
      JSON.stringify(row(Q[5])),
    );
    check(
      'H4 nothing is left "adding to your deck…"',
      settled.learn.every((entry) => entry.cards.every((card) => card.status !== 'pending')) &&
        (await page.locator('.guided-room .gs-card[data-deck="pending"]').count()) === 0,
      JSON.stringify(settled.learn.map((entry) => entry.cards.map((card) => card.status))),
    );
    await page.waitForFunction(
      (id) => !document.querySelector(`.guided-room [data-action="undo"][data-id="${id}"]`)?.disabled,
      q09,
      { timeout: 10_000 },
    );
    await removeDoor.click();
    await releaseAll(page);
    const after = await page.evaluate(() => window.__heldProbe.snapshot());
    const deckAfter = await heldDeck(page);
    check(
      'H5 once the deck is quiet, 外す takes exactly that row\'s cards out',
      after.learn.find((entry) => entry.id === q09)?.removed &&
        !deckAfter.includes('word:受付') &&
        !deckAfter.includes('word:済ませる') &&
        ['word:点検', 'word:支障', 'word:限り'].every((key) => deckAfter.includes(key)),
      JSON.stringify(deckAfter),
    );

    // A pre-receipt session is still useful. Removing its Learn row must
    // never remove a card with the same spelling from another visit.
    const legacy = structuredClone(settled);
    const ownRow = (s) => s.learn.find((entry) => entry.id === q09);
    for (const card of ownRow(legacy).cards) delete card.receipt;
    await mountHeld(page, { seedBytes: JSON.stringify(legacy), cards: originalCards });
    await removeDoor.click();
    await releaseAll(page);
    check(
      'H5a a legacy Remove hides the Learn row and leaves its cards in the deck',
      ownRow(await stored(page))?.removed && isDeepStrictEqual(await heldDeck(page), deckNow) &&
        (await page.evaluate(() => window.__heldProbe.writes.length)) === 0,
    );

    // Refuse the second write only. The first success is visible and
    // recoverable after reload even before trying the entire row again.
    await mountHeld(page, { seedBytes: JSON.stringify(settled), cards: originalCards });
    const [firstCard, secondCard] = ownRow(settled).cards;
    await page.evaluate((key) => { window.__heldProbe.failRemove = key; }, secondCard.key);
    await removeDoor.click();
    await releaseAll(page);
    const interrupted = await stored(page);
    const partial = await page.evaluate(() => [...window.__heldProbe.deck]);
    const retry = page.locator(`.guided-room [data-action="retry-card"][data-id="${q09}"][data-card="${firstCard.key}"]`);
    check(
      'H5d a failed second removal names the partial result and offers to save the first card again',
      !ownRow(interrupted).removed && ownRow(interrupted).cards[0].status === 'removed' &&
        ownRow(interrupted).cards[1].status === 'added' && (await retry.isVisible()) &&
        /save .*again/iu.test(await page.locator('.guided-room .gs-notice').innerText()),
    );
    await mountHeld(page, { seedBytes: JSON.stringify(interrupted), cards: partial });
    if (await retry.isVisible()) {
      await retry.click();
      await releaseAll(page);
    }
    const repaired = ownRow(await stored(page));
    check(
      'H5e a partial removal can be repaired after reload without duplicating its other card',
      repaired.cards[0].status === 'added' && repaired.cards[0].receipt !== firstCard.receipt &&
        repaired.cards[1].receipt === secondCard.receipt && isDeepStrictEqual(await heldDeck(page), deckNow),
    );

    // Reopen the same session. An independent save replaced one of
    // the two equal-looking cards while this page was closed.
    const withReplacement = originalCards.map(([key, receipt]) =>
      [key, key === 'word:受付' ? '0'.repeat(64) : receipt],
    );
    const owned = ownRow(settled).cards.map((card) => card.receipt);
    check(
      'H5b each actual save has a distinct receipt and local storage preserves both',
      owned.length === 2 && new Set(owned).size === 2 &&
        owned.every((proof) => typeof proof === 'string' && /^[a-f0-9]{64}$/u.test(proof)),
    );
    await mountHeld(page, { seedBytes: JSON.stringify(settled), cards: withReplacement });
    await removeDoor.click();
    await releaseAll(page);
    const resumed = await stored(page);
    const remaining = await heldDeck(page);
    check(
      'H5c a resumed run keeps a replacement and removes only its own unchanged card',
      ownRow(resumed)?.removed && remaining.includes('word:受付') && !remaining.includes('word:済ませる') &&
        isDeepStrictEqual(await page.evaluate(() => window.__heldProbe.writes), ['remove word:済ませる']),
      JSON.stringify(remaining),
    );
    const removedWithoutReceipt = structuredClone(resumed);
    for (const card of ownRow(removedWithoutReceipt).cards) delete card.receipt;
    await mountHeld(page, {
      seedBytes: JSON.stringify(removedWithoutReceipt),
      cards: withReplacement.filter(([key]) => remaining.includes(key)),
    });
    await removeDoor.click();
    await releaseAll(page);
    check(
      'H5c2 a row restores without reviving a card whose removal cannot be verified',
      !ownRow(await stored(page)).removed && isDeepStrictEqual(remaining, await heldDeck(page)) &&
        (await page.evaluate(() => window.__heldProbe.writes.length)) === 0,
    );
    const swapped = structuredClone(settled);
    ownRow(swapped).cards.forEach((card, index) => { card.receipt = owned[1 - index]; });
    await mountHeld(page, { seedBytes: JSON.stringify(swapped), cards: originalCards });
    await removeDoor.click();
    await releaseAll(page);
    await removeDoor.click();
    await releaseAll(page);
    check(
      'H5c3 a foreign receipt cannot remove or recreate a card when a row is toggled',
      !ownRow(await stored(page)).removed && isDeepStrictEqual(await heldDeck(page), deckNow) &&
        (await page.evaluate(() => window.__heldProbe.writes.length)) === 0,
    );

    const damaged = structuredClone(settled);
    ownRow(damaged).cards[0].receipt = 'bad';
    const damagedBytes = JSON.stringify(damaged);
    await mountHeld(page, { seedBytes: damagedBytes, cards: originalCards });
    check(
      'H5f a corrupt receipt is preserved for recovery with the deck untouched',
      (await page.evaluate((key) => localStorage.getItem(key + ':unreadable'), KEY)) === damagedBytes &&
        isDeepStrictEqual(await heldDeck(page), deckNow) &&
        (await page.evaluate(() => window.__heldProbe.writes.length)) === 0,
    );

    // saved bytes that are not JSON: kept aside, never overwritten, and saving still works
    await page.evaluate(() => localStorage.clear());
    const broken = '{"set":"kairo-guided-n2-living-thread-01","answers":{';
    await mountHeld(page, { seedBytes: broken });
    const footer = await page.locator('#guided-save-status').innerText();
    check('H6 unreadable saved bytes do not claim saving is unavailable', !/unavailable/u.test(footer), footer);
    await act(page, 'setup').click();
    await act(page, 'start').click();
    const kept = await page.evaluate((key) => localStorage.getItem(`${key}:unreadable`), KEY);
    const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
    check(
      'H7 the unreadable bytes are kept aside exactly, and the new session saves beside them',
      kept === broken && saved !== broken && JSON.parse(saved).started === true,
      JSON.stringify({ kept, saved: saved?.slice(0, 40) }),
    );

    // The credit shows the source and reference only. A label containing markup stays text.
    await page.evaluate(() => localStorage.clear());
    const label = '<b id="guided-injected">source</b>';
    const status = '<i id="guided-status">internal-status</i>';
    await mountHeld(page, { source: { label: label + ' · AI authored', status } });
    await act(page, 'setup').click();
    await act(page, 'start').click();
    const details = page.locator('.guided-room .gs-aside details');
    await details.locator('summary').click();
    const credit = await details.locator('p').allInnerTexts();
    check(
      'H8 the source label stays literal and the status stays hidden',
      (await page.locator('#guided-injected, #guided-status').count()) === 0 &&
        isDeepStrictEqual(credit, [label, Q[0]]) &&
        !(await room(page).textContent()).includes('internal-status'),
      JSON.stringify(credit),
    );
  } catch (error) {
    check('held walk completed without an exception', false, error.message);
  } finally {
    check('X4 no page errors', errors.length === 0, errors.join(' | '));
    problems.push(...errors.map((error) => `${current}: ${error}`));
    await context.close();
  }
}

try {
  const engines = { chromium, webkit };
  const names = WHICH === 'all' ? ['chromium', 'webkit'] : [WHICH];
  for (const name of names) {
    assert(engines[name], `unknown browser ${name}`);
    const browser = await engines[name].launch();
    try {
      for (const viewport of VIEWPORTS) {
        if (PARTS.has('journey') && (!ONLY_VIEWPORTS || ONLY_VIEWPORTS.includes(viewport.name))) {
          await journey(browser, name, viewport);
        }
      }
      if (PARTS.has('promotion')) await promotion(browser, name);
      if (MOMENTS && PARTS.has('moments')) await switches(browser, name);
      if (PARTS.has('restart')) await restart(browser, name);
      if (PARTS.has('held')) await held(browser, name);
    } finally {
      await browser.close();
    }
  }
} finally {
  await host.close();
  const failed = results.filter((row) => !row.pass);
  const report = {
    site: SITE,
    shots: SHOTS,
    fault: process.env.GUIDED_FAULT || null,
    moments: MOMENTS,
    passed: results.length - failed.length,
    failed: failed.length,
    results,
    problems,
  };
  writeFileSync(
    join(EVIDENCE, 'guided-session-checks.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(
    JSON.stringify({
      passed: report.passed,
      failed: report.failed,
      evidence: EVIDENCE,
      shots: SHOTS,
    }),
  );
  if (failed.length) process.exitCode = 1;
}
