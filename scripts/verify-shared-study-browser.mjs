#!/usr/bin/env node
/** Headless, fresh browser profile only. No native app, screenshots or live data. */
/* global window, document, localStorage, structuredClone, frameElement, parent, navigator, fetch, caches, dispatchEvent, Event, URL, MessageChannel, MutationObserver, location, crypto */
/* global bunkiSharedStudy, __boundStudyFixture */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startStaticHost } from '../prototypes/bunki-desktop/lib/static-host.cjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import { resolveCorridorSite, resolveCorridorEvidence } from './resolve-corridor-site.mjs';
import { checkSharedBacklog } from './shared-study-backlog-browser.mjs';
import { eagerBootClosure } from '../prototypes/corridor/tools/offline-boot-closure.mjs';
import { observeSharedStudyLegacyWrites } from './shared-study-legacy-observer.mjs';
if (process.argv.includes('--if-ci') && !process.env.CI && !process.env.KAIRO_SITE_DIR) {
  console.log(
    'Shared-study browser check not requested locally; use npm run verify:shared-study:browser with an explicit built artifact.',
  );
  process.exit(0);
}
assert(
  process.env.KAIRO_SITE_DIR && process.env.KAIRO_EVIDENCE_DIR,
  'Explicit built site and external evidence directory required (mandatory in CI)',
);
const out = resolveCorridorEvidence(),
  site = resolveCorridorSite();
mkdirSync(out, { recursive: true });
const host = await startStaticHost({ site, port: 0 });
let browser;
const receipt = {
  checks: [],
  errors: [],
  sourceBuild: JSON.parse(readFileSync(resolve(site, 'build-identity.json'))).artifactSha256,
};
// The room ignores a move to another screen, and a tap on the card, while it is still saving or starting
// (bunkiSharedStudy.app.read(): busy or pendingIntent). On a slow hosted machine the check acted in that moment
// twice (2026-12-21: after the reload below, Today was never opened, and a Reveal tap was dropped) and then waited
// 30 s for a screen nobody had opened. Wait until the room is idle, ask, then wait for the screen asked for.
async function roomIdle(frame) {
  await frame.waitForFunction(
    () => {
      const room = bunkiSharedStudy.app.read();
      return !room.busy && !room.pendingIntent;
    },
    null,
    { timeout: 60000 },
  );
}
async function goToScreen(frame, screen) {
  await roomIdle(frame);
  await frame.evaluate((next) => bunkiSharedStudy.app.navigate(next), screen);
  await frame.waitForFunction((next) => bunkiSharedStudy.app.read().screen === next, screen, {
    timeout: 30000,
  });
}

// The card turns over only on a clean tap: pointerdown, pointerup and click on the card with no scroll inside it in
// between, no text selected and no popover or dialog open. On a slow hosted machine a Reveal tap was dropped while the
// room was idle (2026-12-21), and the check waited 30 s for a back nobody had asked for. Tap again, as a learner
// would, up to five times, and say each time a tap was dropped and what the room held. A card that never turns over
// still fails.
async function revealByTap(frame) {
  const back = frame.locator('[data-study=back]');
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    if (await back.isVisible()) return;
    if (!(await frame.locator('[data-card][data-reveal]').count())) break;
    await roomIdle(frame);
    await frame.evaluate(() => {
      window.__revealScrolls = 0;
      document
        .querySelector('[data-card][data-reveal]')
        ?.addEventListener('scroll', () => (window.__revealScrolls += 1));
    });
    await frame.locator('[data-card][data-reveal]').tap();
    if (
      await back.waitFor({ timeout: 5000 }).then(
        () => true,
        () => false,
      )
    )
      return;
    const held = await frame.evaluate(() => {
      const room = bunkiSharedStudy.app.read();
      return {
        busy: room.busy,
        pendingIntent: !!room.pendingIntent,
        screen: room.screen,
        revealed: !!room.current?.revealed,
        scrolls: window.__revealScrolls,
        selected: String(window.getSelection() || '').length,
        dialog: !!document.querySelector('dialog[open]'),
      };
    });
    console.error(`A tap on the Study card was dropped (try ${attempt}): ${JSON.stringify(held)}`);
  }
  await back.waitFor();
}

// A word touched on a card: the deck draws its small box, and Bunki's own page of the word opens in its place. Where the
// door to that page is shut (doorShut) the small box stays. Either way the same word, reading and meaning stand there,
// the look-up writes one look-up and nothing else, and the card is there again afterwards.
async function checkDictionaryPopup(frame, surface, label, { doorShut = false } = {}) {
  const page = frame.page(),
    entry = page.locator('#sheet');
  const prepared = await frame.evaluate((surface) => {
    const api = bunkiSharedStudy,
      entry = api.catalog.find((row) => row.noteGuid === 'nsrs-v-ee75dc6b2412');
    if (!entry || !entry.ja.startsWith('メール一本書くにも'))
      throw Error('Reviewed 一本 passage missing');
    if (!(api.dictionary?.entryCount > 0) || typeof api.dictionary.resolveExact !== 'function')
      throw Error('Canonical dictionary missing');
    const exact = api.dictionary.resolveExact('一本', 'いっぽん');
    if (!exact || !exact.glosses.length) throw Error('Bound 一本 headword missing');
    api.app.showTask(entry, true);
    return {
      taskKey: entry.taskKey,
      context: entry.ja,
      start: entry.ja.indexOf(surface),
      entryCount: api.dictionary.entryCount,
      exact,
    };
  }, surface);
  assert.equal(prepared.exact.kind, 'dictionary');
  assert.equal(prepared.exact.lemma, '一本');
  assert.equal(prepared.exact.reading, 'いっぽん');
  assert.equal(prepared.exact.source, 'JMdict');
  assert.ok(prepared.start >= 0);
  const state = () =>
    frame.evaluate(() => {
      const p = bunkiSharedStudy.backend.readProjection();
      return {
        reviews: p.reviews,
        permits: p.permits,
        introductions: p.introductions,
        settings: p.settings,
        scheduled: Object.values(p.tasks)
          .filter((task) => task.card || task.head)
          .map(({ taskKey, head, card }) => ({ taskKey, head, card })),
      };
    });
  // the learner's own events, whether they still wait or were settled as they were saved
  const ownEvents = () =>
    frame.evaluate(async () => {
      const { canonical, local } = await bunkiSharedStudy.store.readState();
      return [...Object.values(canonical), ...Object.values(local)]
        .map((row) => row.event)
        .filter((event) => event.install !== '@server');
    });
  const before = await state(),
    oldIds = (await ownEvents()).map((event) => event.id);
  await frame.locator('[data-card]').press('Enter');
  await frame.waitForSelector('[data-study=back]');
  // every small box the deck draws is kept: one that gives way is gone before a check could look at it
  await frame.evaluate(() => {
    const drawn = (window.__wordBoxes = []);
    new MutationObserver((records) => {
      for (const { addedNodes } of records)
        for (const node of addedNodes) if (node.matches?.('aside.word-popover')) drawn.push(node);
    }).observe(document.body, { childList: true, subtree: true });
  });
  const card = () =>
    frame.evaluate(() => {
      const { current, screen } = bunkiSharedStudy.app.read();
      return {
        screen,
        taskKey: current?.entry.taskKey,
        revealed: current?.revealed,
        passage: document.querySelector('[data-study=back] [data-passage=passage]')?.textContent,
      };
    });
  const cardBefore = await card();
  assert.equal(cardBefore.taskKey, prepared.taskKey);
  assert.equal(cardBefore.revealed, true);
  await frame
    .locator('[data-passage=passage] [data-word=' + JSON.stringify(surface) + ']')
    .first()
    .click();
  if (doorShut) await frame.waitForSelector('.word-popover');
  else await entry.locator('.headword').first().waitFor();
  await frame.waitForFunction(() => !bunkiSharedStudy.app.read().busy);
  const boxes = await frame.evaluate(() =>
    window.__wordBoxes.map((box) => {
      const said = (selector) => [...box.querySelectorAll(selector)].map((one) => one.textContent);
      return {
        stands: box.isConnected,
        headword: said('[data-vocabulary-entry] > .term-block > h1'),
        chunks: said('[data-lookup-chunk]').length,
        passageReading: said('[data-reviewed-passage-reading]'),
        lexicalReading: said('[data-lexical-reading]'),
        gloss: said('[data-short-gloss]'),
      };
    }),
  );
  assert.equal(boxes.length, 1, 'One touch draws one small box');
  const [box] = boxes;
  assert.equal(box.stands, doorShut, 'The small box stays only when Bunki has no page to open');
  assert.deepEqual(box.headword, ['一本']);
  assert.equal(box.chunks, 0, 'Reviewed exact compound replaces misleading morphological chunk');
  assert.equal(box.passageReading.length, 1);
  assert.match(box.passageReading[0], /一本（いっぽん）/);
  assert.equal(box.lexicalReading.length, 1);
  assert.match(box.lexicalReading[0], /いっぽん/);
  assert.deepEqual(box.gloss, [prepared.exact.glosses.join('; ')]);
  if (doorShut) assert.equal(await entry.count(), 0, 'A shut door opens no page');
  else {
    assert.equal(await entry.getAttribute('data-node'), 'word:一本');
    assert.deepEqual(await page.locator('#sheet > .headword').allTextContents(), ['一本']);
    assert.deepEqual(await page.locator('#sheet > .reading').allTextContents(), ['いっぽん']);
    const meanings = await entry.locator('.senses li').allTextContents();
    assert.equal(
      meanings.slice(0, prepared.exact.glosses.length).join('; '),
      prepared.exact.glosses.join('; '),
      'Bunki’s page gives the meanings the deck’s dictionary gives, in the same order',
    );
  }
  assert.deepEqual(
    await state(),
    before,
    'Dictionary lookup does not change reviews, schedules, permits, introductions or settings',
  );
  const added = (await ownEvents()).filter((event) => !oldIds.includes(event.id));
  assert.equal(added.length, 1);
  assert.equal(added[0].type, 'capture');
  assert.equal(added[0].data.kind, 'lookup');
  assert.equal(added[0].data.surface, surface);
  assert.equal(added[0].data.contextTaskKey, prepared.taskKey);
  assert.deepEqual(added[0].data.span, {
    start: prepared.start,
    end: prepared.start + surface.length,
    unit: 'utf16-code-unit',
  });
  if (doorShut) await frame.locator('.popover-close').click();
  else {
    // The covered card may ask for the keyboard at any moment (the engine gives it the focus with every redraw).
    await frame.evaluate(() => document.querySelector('section.study [data-card]').focus());
    await page.waitForFunction(
      () => document.hasFocus() && !!document.activeElement?.closest('#sheet'),
    );
    await page.keyboard.press('Escape');
  }
  await entry.waitFor({ state: 'detached' });
  await frame.waitForFunction(
    () =>
      !document.querySelector('.word-popover') &&
      !bunkiSharedStudy.app.read().busy &&
      document.activeElement?.matches('[data-card], [data-card] *'),
  );
  if (!doorShut)
    assert.equal(
      await page.evaluate(() => document.activeElement?.matches('[data-shared-study-frame]')),
      true,
      'The keyboard is back in the deck',
    );
  assert.deepEqual(await card(), cardBefore, 'The same card stands there again, still turned over');
  assert.deepEqual(await state(), before, 'Going back changes nothing either');
  assert.equal(
    (await ownEvents()).filter((event) => !oldIds.includes(event.id)).length,
    1,
    'Going back is no second look-up',
  );
  receipt.dictionary.popups.push({
    label,
    surface,
    entryCount: prepared.entryCount,
    headword: prepared.exact.lemma,
    reading: prepared.exact.reading,
    source: prepared.exact.source,
    sourceId: prepared.exact.sourceId,
    opened: doorShut ? 'small-box' : 'bunki-page',
    captureType: added[0].type,
    captureKind: added[0].data.kind,
    scheduleUnchanged: true,
  });
  receipt.checks.push(label);
}
try {
  const dictionaryBinding = JSON.parse(
    readFileSync(resolve(site, 'data/shared-study-content.json')),
  ).dictionary;
  assert.equal(
    dictionaryBinding?.format,
    'bunki-shared-dictionary/v2-sharded',
    'Built artifact must bind the canonical sharded v2 dictionary',
  );
  receipt.dictionary = { ...dictionaryBinding, popups: [] };
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  receipt.browser = browser.version();
  // The shared host must leave the canonical 300px minimum usable on a 320px phone.
  // Ordinary routes retain their own gutters and record; this does not relax the child UI.
  const narrowContext = await browser.newContext({
    viewport: { width: 320, height: 852 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(narrowContext);
  let fresh375Context;
  try {
    let narrowPage = await narrowContext.newPage();
    narrowPage.on('pageerror', (error) => receipt.errors.push(error.message));
    let retainedAttempt;
    for (const phase of ['fresh320', 'carry375', 'fresh375']) {
      const width = phase === 'fresh320' ? 320 : 375;
      if (phase === 'fresh375') {
        await narrowPage.close();
        fresh375Context = await browser.newContext({
          viewport: { width: 375, height: 852 },
          isMobile: true,
          hasTouch: true,
          serviceWorkers: 'block',
        });
        await silenceBrowserAudio(fresh375Context);
        narrowPage = await fresh375Context.newPage();
        narrowPage.on('pageerror', (error) => receipt.errors.push(error.message));
      }
      await narrowPage.setViewportSize({ width, height: 852 });
      if (width === 320) {
        await narrowPage.route(
          '**/data/shared-study/BUILD.json',
          (route) => route.fulfill({ contentType: 'application/json', body: '{}' }),
          { times: 1 },
        );
      }
      await narrowPage.goto(`${host.origin}/?deck=n2&sharedStudy=preview&ui=en`, {
        waitUntil: 'domcontentloaded',
      });
      await narrowPage.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
      let narrowFrame = await (
        await narrowPage.locator('[data-shared-study-frame]').elementHandle()
      ).contentFrame();
      if (width === 320) {
        await narrowFrame.getByRole('alert').waitFor();
        assert.equal(await narrowFrame.locator('[data-grade]').count(), 0);
        const reason = await narrowFrame.locator('details').textContent();
        assert.match(reason, /shared-ui-content-hash/);
        await narrowFrame.getByRole('button', { name: /Try opening again|もう一度開く/ }).click();
        receipt.checks.push('tampered-materials-block-and-retry-in-the-same-bound-frame');
      }
      await narrowFrame.waitForFunction(() => !!window.bunkiSharedStudy, null, {
        timeout: 60000,
      });
      await narrowPage.waitForFunction(
        () => window.__KAIRO_RECORD_SAFETY__?.state().writable,
        null,
        { timeout: 10000 },
      );
      const assertWidth = async () => {
        const dimensions = await narrowFrame.evaluate(() => ({
          client: document.documentElement.clientWidth,
          scroll: document.documentElement.scrollWidth,
        }));
        assert(
          dimensions.client >= 300,
          `Shared iframe squeezed below canonical minimum at ${width}px: ${JSON.stringify(dimensions)}`,
        );
        assert(
          dimensions.scroll <= dimensions.client + 1,
          `Shared child overflows horizontally at ${width}px: ${JSON.stringify(dimensions)}`,
        );
        const outer = await narrowPage.evaluate(() => ({
          client: document.documentElement.clientWidth,
          scroll: document.documentElement.scrollWidth,
        }));
        assert(
          outer.scroll <= outer.client + 1,
          'Shared host must not move overflow outside the frame',
        );
      };
      await assertWidth();
      // Embedded single-chrome mode: host owns masthead, banner, outer nav and footer; no 耳 stands anywhere.
      assert.deepEqual(
        await narrowFrame.evaluate(() => ({
          embedded: document.documentElement.dataset.embedded,
          headers: document.querySelectorAll('.app-header').length,
          banners: document.querySelectorAll('.qa-banner').length,
          navs: document.querySelectorAll('nav').length,
          footers: document.querySelectorAll('footer').length,
          ears: document.querySelectorAll('.ear-mark').length,
        })),
        { embedded: '1', headers: 0, banners: 0, navs: 0, footers: 0, ears: 0 },
      );
      // Use the shipped Words -> Extra practice -> Reveal flow in all labels.
      for (const language of ['ja', 'en', 'both']) {
        await goToScreen(narrowFrame, 'settings');
        await narrowFrame.locator('select[data-interface-language]').first().selectOption(language);
        const practiceState = () =>
          narrowFrame.evaluate(async () => ({
            projection: bunkiSharedStudy.backend.readProjection(),
            stored: await bunkiSharedStudy.store.readState(),
          }));
        const beforePractice = await practiceState();
        await goToScreen(narrowFrame, 'words');
        await narrowFrame
          .locator('.word-row')
          .first()
          .getByRole('button', { name: /追加練習|Extra practice/ })
          .click();
        // A new touch reveal respects the previous card's 400ms click-through guard.
        await narrowPage.waitForTimeout(450);
        await roomIdle(narrowFrame);
        await narrowFrame.locator('[data-card][data-reveal]').tap();
        const finish = narrowFrame.locator('[data-finish-practice]');
        await finish.waitFor({ state: 'visible' });
        await narrowFrame.evaluate(() => document.fonts.ready);
        const labels = {
          ja: '追加練習を終える',
          en: 'Finish extra practice',
          both: '追加練習を終える / Finish extra practice',
        };
        assert.equal((await finish.textContent()).replace(/\s+/g, ' ').trim(), labels[language]);
        assert.equal(await narrowFrame.locator('[data-grade]').count(), 0);
        await finish.scrollIntoViewIfNeeded();
        const box = await finish.evaluate((node) => {
          const r = node.getBoundingClientRect(),
            style = window.getComputedStyle(node);
          const range = document.createRange();
          range.selectNodeContents(node);
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
            clientWidth: node.clientWidth,
            scrollWidth: node.scrollWidth,
            clientHeight: node.clientHeight,
            scrollHeight: node.scrollHeight,
            frameWidth: document.documentElement.clientWidth,
            fontSize: parseFloat(style.fontSize),
            textRects: Array.from(range.getClientRects(), (text) => ({
              left: text.left,
              right: text.right,
              top: text.top,
              bottom: text.bottom,
            })),
          };
        });
        assert(
          box.width >= 44 && box.height >= 44 && box.fontSize >= 14,
          'Practice exit keeps its readable 44px touch target',
        );
        assert(box.left >= 0 && box.right <= box.frameWidth + 1);
        assert(
          box.scrollWidth <= box.clientWidth + 1 && box.scrollHeight <= box.clientHeight + 1,
          'Complete practice exit label fits internally',
        );
        assert(
          box.textRects.every(
            (text) =>
              text.left >= box.left - 1 &&
              text.right <= box.right + 1 &&
              text.top >= box.top - 1 &&
              text.bottom <= box.bottom + 1,
          ),
          'All practice exit text stays inside its action',
        );
        await assertWidth();
        await finish.tap();
        await narrowFrame.locator('[data-start]').waitFor();
        assert.equal(await narrowFrame.evaluate(() => bunkiSharedStudy.app.read().current), null);
        assert.deepEqual(
          await practiceState(),
          beforePractice,
          'Extra practice and Finish preserve durable observations, grades, permits and scheduling',
        );
        (receipt.narrowPractice ||= []).push({
          outerWidth: width,
          language,
          ...box,
        });
      }
      // Finish returns to Today and retains its resumable practice card in memory.
      // Reload, rather than opening a tab, preserves the in-memory attempt for carry375 continuity.
      await narrowPage.reload({ waitUntil: 'domcontentloaded' });
      await narrowPage.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
      narrowFrame = await (
        await narrowPage.locator('[data-shared-study-frame]').elementHandle()
      ).contentFrame();
      await narrowFrame.waitForFunction(() => !!window.bunkiSharedStudy, null, {
        timeout: 60000,
      });
      await goToScreen(narrowFrame, 'settings');
      await narrowFrame.locator('select[data-interface-language]').first().selectOption('en');
      await goToScreen(narrowFrame, 'today');
      await roomIdle(narrowFrame);
      await narrowFrame.locator('[data-start]').tap();
      if (phase === 'carry375') {
        await narrowFrame.locator('[data-study=back]').waitFor();
        assert.equal(await narrowFrame.locator('[data-reveal]').count(), 0);
      } else {
        await narrowFrame.locator('[data-study=front]').waitFor();
        assert.equal(await narrowFrame.locator('[data-study=front]').count(), 1);
        await revealByTap(narrowFrame);
      }
      await narrowFrame.locator('[data-study=back]').waitFor();
      assert.equal(await narrowFrame.locator('[data-grade]').count(), 4);
      assert.equal(await narrowFrame.locator('[data-grade]:enabled').count(), 4);
      const current = await narrowFrame.evaluate(() => {
        const current = bunkiSharedStudy.app.read().current;
        return {
          id: current.attempt.id,
          taskKey: current.entry.taskKey,
          mode: current.attempt.mode,
          revealed: current.revealed,
          reviews: bunkiSharedStudy.backend.readProjection().reviews.length,
        };
      });
      assert.equal(current.mode, 'scored');
      assert.equal(current.revealed, true);
      assert.ok(current.id);
      assert.ok(current.taskKey);
      assert.equal(current.reviews, 0);
      if (phase === 'fresh320') {
        retainedAttempt = { id: current.id, taskKey: current.taskKey };
      } else if (phase === 'carry375') {
        assert.deepEqual({ id: current.id, taskKey: current.taskKey }, retainedAttempt);
      }
      // Re-query on every poll: the passage node can be replaced while a
      // sample is pending, so a cached handle may read detached layout.
      const readPassage = async (multiplier) => {
        const handle = await narrowFrame.waitForFunction(
          (expected) => {
            const multiplierStyle = window.getComputedStyle(document.documentElement);
            if (multiplierStyle.getPropertyValue('--reading-multiplier').trim() !== expected) {
              return false;
            }
            const node = document.querySelector('[data-study=back] [data-passage=passage]');
            if (!node?.isConnected) return false;
            const size = parseFloat(window.getComputedStyle(node).fontSize);
            if (!Number.isFinite(size) || size <= 0) return false;
            if (!node.isConnected) return false;
            const taskKey = bunkiSharedStudy.app.read().current?.entry?.taskKey;
            if (!taskKey) return false;
            return { size, taskKey };
          },
          multiplier,
          { timeout: 10000 },
        );
        try {
          return await handle.jsonValue();
        } finally {
          await handle.dispose();
        }
      };
      const { size: baseSize, taskKey: currentTask } = await readPassage('1');
      await narrowPage.evaluate(() => {
        document.documentElement.dataset.readingSize = '150';
      });
      const enlarged = await readPassage('1.5');
      assert.equal(enlarged.size, baseSize * 1.5);
      assert.equal(enlarged.taskKey, currentTask);
      assert.equal(
        await narrowFrame.evaluate(() => bunkiSharedStudy.app.read().current.entry.taskKey),
        currentTask,
      );
      assert.equal(await narrowFrame.locator('[data-study=back] [data-grade]:enabled').count(), 4);

      await assertWidth();
      assert.equal(
        await narrowPage.evaluate(() => window.__KAIRO_RECORD_SAFETY__.state().notSaving),
        false,
      );
      await narrowPage.goto(`${host.origin}/?deck=n2&ui=en`, {
        waitUntil: 'domcontentloaded',
      });
      await narrowPage.locator('#kp-start').waitFor({ timeout: 60000 });
      assert.equal(await narrowPage.locator('[data-shared-study-frame]').count(), 0);
      assert.equal(
        await narrowPage
          .locator('#app > main')
          .evaluate((node) => window.getComputedStyle(node).paddingInlineStart),
        '18px',
        'Narrow shared fix must not alter ordinary deck gutters',
      );
      await narrowPage.waitForFunction(
        () => window.__KAIRO_RECORD_SAFETY__?.state().writable,
        null,
        { timeout: 10000 },
      );
      assert.equal(
        await narrowPage.evaluate(() => window.__KAIRO_RECORD_SAFETY__.state().notSaving),
        false,
      );
    }
    receipt.checks.push(
      'shared-320px-and-375px-layout-keeps-full-canonical-width-and-four-touch-grades',
      'shared-phone-extra-practice-ja-en-both-full-label-touch-exit-and-readonly-state',
      'normal-and-shared-routes-have-writable-record-without-protection-banner',
    );
  } finally {
    await fresh375Context?.close();
    await narrowContext.close();
  }
  const normalContext = await browser.newContext({
    viewport: { width: 1280, height: 820 },
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(normalContext);
  const normal = await normalContext.newPage(),
    normalRequests = [];
  normal.on('request', (request) => normalRequests.push(new URL(request.url()).pathname));
  normal.on('pageerror', (error) => receipt.errors.push(error.message));
  // A copied shared-only URL must neither enter the legacy loader nor poison
  // the next normal deck with a sticky load error.
  await normal.goto(`${host.origin}/?deck=shared-grammar&dojo=1&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await normal.locator('[data-deck="n2"]').waitFor({ timeout: 60000 });
  assert.equal(await normal.locator('[data-deck="shared-grammar"]').count(), 0);
  assert.equal(await normal.getByText('The deck could not be opened.', { exact: true }).count(), 0);
  await normal.locator('[data-deck="n2"]').click();
  await normal.locator('#kp-start').waitFor({ timeout: 60000 });
  assert.equal(await normal.locator('[data-shared-study-frame]').count(), 0);
  await normal.locator('#kp-start').click();
  await normal.locator('#kp-card').waitFor();
  await normal.keyboard.press('Space');
  await normal.locator('#kp-grade-again').click();
  await normal.waitForFunction(
    () =>
      Object.keys(JSON.parse(localStorage.getItem('bunki-cloze:n2') || '{}').cards || {}).length ===
      1,
  );
  const normalLedger = await normal.evaluate(() => localStorage.getItem('bunki-cloze:n2'));
  await normal.goto(`${host.origin}/?deck=n2&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await normal.locator('#kp-start').waitFor({ timeout: 60000 });
  assert.equal(await normal.evaluate(() => localStorage.getItem('bunki-cloze:n2')), normalLedger);
  const legacyCounts = await normal.evaluate(async () => {
    const player = await import('/decks/player/mount.js'),
      summary = await player.summary('n2'),
      misses = await player.missedTerms('n2', localStorage, 0);
    return { summary, misses };
  });
  assert.equal(
    legacyCounts.misses.length,
    1,
    'A normal-mode Again remains available to missed terms',
  );
  assert.equal(legacyCounts.misses[0].deck, 'n2');
  assert(legacyCounts.misses[0].term);
  await normal.goto(`${host.origin}/?dojo=1&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await normal.locator('[data-deck="n2"] .dojo-deck-bar').waitFor({ timeout: 60000 });
  const row = normal.locator('[data-deck="n2"]');
  assert.equal(
    Number(await row.locator('.dojo-deck-due b').textContent()),
    legacyCounts.summary.due,
  );
  assert.equal(
    Number(await row.locator('.dojo-deck-new b').textContent()),
    legacyCounts.summary.fresh,
  );
  assert.equal(
    await row
      .locator('.dojo-deck-bar')
      .evaluate((node) => Number(node.style.getPropertyValue('--begun'))),
    1 / legacyCounts.summary.words,
  );
  assert.equal(
    await normal.evaluate(() =>
      Object.keys(localStorage).some((key) => key.startsWith('bunki-shared-study:')),
    ),
    false,
  );
  await normal.setViewportSize({ width: 393, height: 852 });
  await normal.goto(`${host.origin}/?deck=n2&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await normal.locator('#kp-start').waitFor({ timeout: 60000 });
  assert.equal(await normal.locator('[data-shared-study-frame]').count(), 0);
  assert.equal(await normal.evaluate(() => localStorage.getItem('bunki-cloze:n2')), normalLedger);
  const canonicalSchedulerPaths = new Set([
    '/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
    '/vendor/shared-study-engine/client/vendor/srs-core.mjs',
  ]);
  const normalSharedEngineRequests = [
    ...new Set(
      normalRequests.filter(
        (path) =>
          path.includes('/vendor/shared-study-engine/') || path.includes('/data/shared-study'),
      ),
    ),
  ].sort();
  assert.deepEqual(
    normalSharedEngineRequests,
    [...canonicalSchedulerPaths].sort(),
    'Normal routes may load ONLY the two PR-5a canonical scheduler files and ZERO other shared-study engine or data files',
  );
  assert.deepEqual(
    normalRequests.filter(
      (path) =>
        path.endsWith('/dictionary.json.gz') ||
        path.includes('/data/shared-study/dictionary-v2/') ||
        path.endsWith('/data/shared-study/BUILD.json'),
    ),
    [],
  );
  receipt.checks.push('normal-route-does-not-request-dictionary-or-build');
  receipt.checks.push(
    'normal-route-ignores-shared-grammar-and-next-deck-opens',
    'normal-route-keeps-legacy-player-and-durable-history',
    'normal-deck-list-counts-begun-and-missed-terms-use-legacy-ledger',
    'normal-route-does-not-load-shared-engine-or-data',
    'normal-phone-route-keeps-legacy-player-and-history',
  );
  await normalContext.close();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 820 },
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => receipt.errors.push(e.message));
  await page.addInitScript(observeSharedStudyLegacyWrites);
  const legacy = () =>
    page.evaluate(() => ({
      keys: Object.fromEntries(
        Object.entries(localStorage).filter(
          ([k]) => k.startsWith('bunki-cloze:') || k === 'kairo-corridor-v1',
        ),
      ),
      writes: structuredClone(window.__legacyWrites),
    }));
  async function shared(deck) {
    await page.goto(`${host.origin}/?deck=${deck}&sharedStudy=preview&ui=en`, {
      waitUntil: 'domcontentloaded',
    });
    await page.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
    const frame = await (
      await page.locator('[data-shared-study-frame]').elementHandle()
    ).contentFrame();
    assert(frame, 'Canonical iframe must be mounted');
    await frame.waitForURL(/shared-frame\.html/);
    try {
      await frame.waitForFunction(
        () => !!window.bunkiSharedStudy || !!document.querySelector('[role="alert"]'),
        null,
        { timeout: 60000 },
      );
      assert(
        await frame.evaluate(() => !!window.bunkiSharedStudy),
        await frame.locator('body').innerText(),
      );
    } catch (error) {
      receipt.frameFailure = {
        url: frame.url(),
        text: await frame.locator('body').innerText(),
      };
      throw error;
    }
    return frame;
  }
  let frame = await shared('n2');
  const before = await legacy();
  assert.equal(await frame.evaluate(() => bunkiSharedStudy.catalog.length), 8512);
  assert.equal(await frame.evaluate(() => bunkiSharedStudy.app.read().module), 'n2');
  assert.equal(await frame.locator('.today-actions .primary').count(), 1);
  assert.match(await frame.locator('[data-today-counts]').innerText(), /20 new cards/);
  assert.equal(
    await frame.evaluate(() => frameElement.bunkiStudyPort.adapter.platform.canRequestNewCards()),
    true, // the unpaired trial record gives itself each day's cards (shared-study-preview-day.mjs)
  );
  assert.equal(
    await frame.evaluate(() => frameElement.bunkiStudyPort.adapter.platform.presentation),
    'desktop',
  );
  await frame.locator('[data-start]:not(:disabled)').click();
  await frame.locator('[data-reveal]').click();
  assert.equal(await frame.locator('[data-grade-key]').count(), 4);
  await frame.locator('[data-grade="3"]').click();
  await frame.waitForFunction(() => bunkiSharedStudy.backend.readProjection().reviews.length === 1);
  assert.deepEqual(await legacy(), before);
  receipt.checks.push(
    'explicit-preview-route-mounts-canonical-ui',
    'full-8512-catalog',
    'grade-durable-with-no-legacy-write',
  );
  const due = await frame.evaluate(() => {
    const p = bunkiSharedStudy.backend.readProjection(),
      r = p.reviews[0];
    return {
      taskKey: r.taskKey,
      card: p.tasks[r.taskKey].card,
      event: r.id,
      installation: bunkiSharedStudy.backend.installation,
    };
  });
  frame = await shared('n1');
  assert.equal(await frame.evaluate(() => bunkiSharedStudy.app.read().module), 'n1');
  assert.equal(
    await frame.evaluate(() => bunkiSharedStudy.backend.readProjection().reviews.length),
    1,
  );
  assert.equal(
    await frame.evaluate(
      () =>
        Object.values(bunkiSharedStudy.backend.readProjection().permits).filter((p) => !p.usedBy)
          .length,
    ),
    19,
  );
  assert.match(await frame.locator('[data-today-counts]').innerText(), /19 new/);
  assert.equal(await frame.locator('.today-actions .primary').count(), 1);
  assert.deepEqual(
    await frame.evaluate(
      (key) => bunkiSharedStudy.backend.readProjection().tasks[key].card,
      due.taskKey,
    ),
    due.card,
  );
  receipt.checks.push('deck-switch-and-restart-retain-history-and-budget');
  frame = await shared('shared-grammar');
  assert.equal(await frame.evaluate(() => bunkiSharedStudy.app.read().module), 'grammar');
  await frame.locator('[data-start]').click();
  await frame.waitForFunction(() => Boolean(bunkiSharedStudy.app.read().current));
  assert.equal(
    await frame.evaluate(() => bunkiSharedStudy.app.read().current.entry.module),
    'grammar',
  );
  assert(
    (await frame.locator('.grammar-card').count()) ||
      (await frame.locator('[class*="grammar"]').count()),
    'Canonical grammar face',
  );
  await frame.locator('[data-reveal]').click();
  await frame.locator('[data-grade="3"]').click();
  await frame.waitForFunction(() => bunkiSharedStudy.backend.readProjection().reviews.length === 2);
  receipt.checks.push('canonical-grammar-renderer-grades-shared-ledger');
  const secondContract = await frame.evaluate(() => {
    const last = bunkiSharedStudy.backend.readProjection().reviews.at(-1),
      first = bunkiSharedStudy.catalog.find((e) => e.taskKey === last.taskKey),
      wanted = first.contractId === 'grammar.cloze.v1' ? 'grammar.meaning.v1' : 'grammar.cloze.v1';
    const entry = bunkiSharedStudy.catalog.find(
      (e) =>
        e.contractId === wanted &&
        bunkiSharedStudy.backend.queue({ module: 'grammar' }).some((x) => x.taskKey === e.taskKey),
    );
    bunkiSharedStudy.app.showTask(entry);
    return wanted;
  });
  assert.equal(
    await frame
      .locator(secondContract === 'grammar.meaning.v1' ? '.grammar-pattern' : '.grammar-cue')
      .count(),
    1,
  );
  await page.keyboard.press('Enter');
  await frame.waitForSelector('[data-study=back]');
  await frame.locator('[data-grade="3"]').click();
  await frame.waitForFunction(() => bunkiSharedStudy.backend.readProjection().reviews.length === 3);
  receipt.checks.push('meaning-and-cloze-use-their-own-canonical-fronts');
  await page.goto(`${host.origin}/?deck=kotoba&sharedStudy=preview&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByText('This practice contract is not mapped to shared study.').waitFor();
  receipt.checks.push('unmapped-legacy-deck-fenced');
  receipt.checks.push('initial-module-api-preserves-host-selection-and-global-shared-counts');
  const boundContext = await browser.newContext({
    viewport: { width: 1280, height: 820 },
    serviceWorkers: 'block',
  });
  await silenceBrowserAudio(boundContext);
  const boundPage = await boundContext.newPage();
  boundPage.on('pageerror', (error) => receipt.errors.push(error.message));
  await boundPage.addInitScript(() => {
    if (window !== window.top) return;
    const api = () => import('/vendor/shared-study-engine/client/engine.mjs');
    let memory;
    const storage = () => (memory ||= api().then((module) => module.createMemoryAdapter()));
    const authority = (window.__boundStudyFixture = {
      enabled: false,
      online: true,
      refuse: false,
      calls: 0,
      release: null,
    });
    window.bunkiSharedStudyHost = {
      identity: {
        learner: 'test-bunki-host',
        environment: 'test-bunki-host',
        installation: 'test-bunki-host-install',
        mode: 'fresh',
      },
      presentation: 'phone',
      storage: {
        read: async (scope) => (await storage()).read(scope),
        compareAndSwap: async (...args) => (await storage()).compareAndSwap(...args),
      },
      canRequestNewCards: () => authority.enabled,
      isOnline: () => authority.online,
      transport: {
        reserveNewPermits: async ({ store }) => {
          authority.calls++;
          if (authority.refuse) throw Error('synthetic-reserve-refusal');
          await new Promise((resolve) => {
            authority.release = resolve;
          });
          if (
            store.scope.learner !== 'test-bunki-host' ||
            store.scope.environment !== 'test-bunki-host'
          )
            throw Error('synthetic-host-scope');
          const { dayBounds, payloadHash } = await api(),
            ts = Date.now();
          const event = {
            v: 4,
            id: '@server:1',
            learner: store.scope.learner,
            install: '@server',
            dseq: 1,
            base: 0,
            ts,
            epoch: 0,
            policy: 'nsrs-policy-v1',
            type: 'permit-grant',
            data: {
              install: store.scope.installation,
              permitIds: ['bound-fixture-1'],
              ...dayBounds(ts, 'Asia/Tokyo'),
            },
          };
          await store.reconcile({
            events: [
              {
                seq: 1,
                rt: ts,
                authority: 'server',
                event,
                bodyHash: payloadHash(event),
              },
            ],
            head: 1,
          });
          return { kind: 'reserved' };
        },
      },
    };
  });
  await boundPage.goto(`${host.origin}/?deck=senmon&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await boundPage.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
  const boundFrame = await (
    await boundPage.locator('[data-shared-study-frame]').elementHandle()
  ).contentFrame();
  await boundFrame.waitForFunction(() => !!window.bunkiSharedStudy, null, {
    timeout: 60000,
  });
  assert.equal(await boundFrame.evaluate(() => bunkiSharedStudy.app.read().module), 'senmon');
  assert.equal(
    await boundFrame.evaluate(() => frameElement.bunkiStudyPort.adapter.platform.presentation),
    'phone',
  );
  assert.equal(
    await boundFrame.evaluate(() => frameElement.bunkiStudyPort.adapter.platform.isPaired()),
    false,
  );
  assert.match(await boundFrame.locator('[data-today-counts]').innerText(), /^0 new cards$/);
  assert.equal(await boundFrame.locator('[data-start]').count(), 0);
  await boundPage.evaluate(() => {
    __boundStudyFixture.enabled = true;
    __boundStudyFixture.online = false;
  });
  await boundFrame.evaluate(() => dispatchEvent(new Event('offline')));
  assert.equal(await boundFrame.locator('[data-start]').count(), 0);
  assert.equal(await boundPage.evaluate(() => __boundStudyFixture.calls), 0);
  await boundPage.evaluate(() => {
    __boundStudyFixture.online = true;
    __boundStudyFixture.refuse = true;
  });
  await boundFrame.evaluate(() => dispatchEvent(new Event('online')));
  assert.equal(await boundFrame.locator('.today-actions .primary').count(), 1);
  await boundFrame.locator('[data-start]').click();
  await boundFrame.waitForFunction(
    () => !bunkiSharedStudy.app.read().busy && parent.__boundStudyFixture.calls === 1,
  );
  assert.equal(
    await boundFrame.evaluate(
      () => Object.keys(bunkiSharedStudy.backend.readProjection().permits).length,
    ),
    0,
  );
  await boundPage.evaluate(() => {
    __boundStudyFixture.refuse = false;
  });
  await boundFrame.locator('[data-start]').click();
  await boundPage.waitForFunction(
    () => __boundStudyFixture.calls === 2 && typeof __boundStudyFixture.release === 'function',
  );
  assert.equal(await boundFrame.evaluate(() => bunkiSharedStudy.app.read().current), null);
  assert.equal(await boundFrame.evaluate(() => bunkiSharedStudy.backend.queue().length), 0);
  await boundPage.evaluate(() => __boundStudyFixture.release());
  await boundFrame.waitForFunction(() => !!bunkiSharedStudy.app.read().current);
  assert.equal(
    await boundFrame.evaluate(() => bunkiSharedStudy.app.read().current.entry.module),
    'senmon',
  );
  assert.equal(
    await boundFrame.evaluate(
      () => Object.keys(bunkiSharedStudy.backend.readProjection().permits).length,
    ),
    1,
  );
  assert.equal(
    await boundFrame.locator('[data-first-card-hint]').innerText(),
    'Tap to show answer',
  );
  await boundFrame.locator('[data-reveal]').click();
  assert.equal(await boundFrame.locator('[data-grade-key]').count(), 0);
  assert.match(await boundFrame.locator('[data-save-status]').innerText(), /Sync is not set up/);
  assert.equal(await boundPage.evaluate(() => __boundStudyFixture.calls), 2);
  assert.equal(
    await boundPage.evaluate(() =>
      Object.keys(localStorage).some((key) => key.startsWith('bunki-cloze:')),
    ),
    false,
  );
  await checkDictionaryPopup(
    boundFrame,
    '一',
    'bound-host-real-dictionary-ippon-popup-and-neutral-lookup',
  );
  assert.equal(
    await boundPage.evaluate(() =>
      Object.keys(localStorage).some((key) => key.startsWith('bunki-cloze:')),
    ),
    false,
  );
  receipt.checks.push(
    'bound-host-requires-explicit-authority-and-online-state',
    'bound-host-refusal-does-not-grant-new-cards',
    'bound-host-awaits-real-reserve-before-selected-study',
    'explicit-phone-presentation-overrides-wide-host-without-pairing-or-permit-side-effects',
  );
  await boundContext.close();
  // The door answers false for a word Bunki has no page of. Planted here for 一本: the small box has to stay.
  const shutContext = await browser.newContext({ viewport: { width: 393, height: 852 } });
  await silenceBrowserAudio(shutContext);
  await shutContext.addInitScript(() => {
    if (window === window.top || !frameElement?.bunkiStudyPort) return;
    frameElement.bunkiStudyPort = {
      ...frameElement.bunkiStudyPort,
      openWord: async () => {
        parent.__shutDoorAsked = (parent.__shutDoorAsked || 0) + 1;
        return false;
      },
    };
  });
  const shutPage = await shutContext.newPage();
  await shutPage.goto(`${host.origin}/?deck=n2&sharedStudy=preview&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await shutPage.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
  const shutFrame = await (
    await shutPage.locator('[data-shared-study-frame]').elementHandle()
  ).contentFrame();
  await shutFrame.waitForFunction(() => !!window.bunkiSharedStudy, null, { timeout: 60000 });
  await checkDictionaryPopup(shutFrame, '一', 'shut-door-keeps-the-small-box', { doorShut: true });
  assert.equal(await shutPage.evaluate(() => window.__shutDoorAsked), 1, 'The door was asked');
  await shutContext.close();
  await checkSharedBacklog({ browser, origin: host.origin, receipt });
  const response = await fetch(`${host.origin}/decks/player/shared-frame.html`);
  assert.equal(response.headers.get('content-security-policy'), "frame-ancestors 'self'");
  const other = await fetch(`${host.origin}/index.html`);
  assert.equal(other.headers.get('content-security-policy'), "frame-ancestors 'none'");
  receipt.checks.push('only-shared-frame-allows-same-origin-embedding');
  const offlineContext = await browser.newContext({
    viewport: { width: 393, height: 852 },
  });
  await silenceBrowserAudio(offlineContext);
  const offlinePage = await offlineContext.newPage();
  await offlinePage.goto(`${host.origin}/?deck=n2`, {
    waitUntil: 'domcontentloaded',
  });
  // The product auto-registers only on HTTPS; this isolated loopback fixture
  // explicitly exercises the exact stamped service worker from the built site.
  await offlinePage.evaluate(() => navigator.serviceWorker.register('/sw.js'));
  await offlinePage.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 60000,
  });
  // Before any Study frame opens, verify precisely the parent dependency graph.
  // Read from the stamped install cache itself. A warmed older generation or
  // a fetch from the host must not make a missing boot module look present.
  const identity = JSON.parse(readFileSync(resolve(site, 'build-identity.json'), 'utf8'));
  assert.equal(identity.sourceDirty, false);
  assert.match(identity.sourceAssetSha256, /^[a-f0-9]{64}$/u);
  const parentRoots = [
    'shared-study-paired-host.mjs',
    'shared-study-runtime.mjs',
    'shared-study-preview-day.mjs',
    'decks/player/shared-mount.mjs',
    'vendor/shared-study-engine/client/app/browser-audio-pack-host.mjs',
    'vendor/shared-study-engine/client/app/accepted-audio-host.mjs',
  ];
  const parents = await eagerBootClosure(site, parentRoots);
  const initialStudy = [
    ...parents.filter((path) => path.startsWith('vendor/shared-study-engine/')),
    'vendor/shared-study-engine/client/vendor/fsrs-pin.json',
  ].sort();
  for (const name of [
    'client/vendor/ts-fsrs.mjs',
    'client/vendor/srs-core.mjs',
    'client/app/prod-native-sync.mjs',
    'client/player/passage-reading-evidence.mjs',
  ])
    assert(initialStudy.includes('vendor/shared-study-engine/' + name), name);
  assert(!initialStudy.some((name) => /\/(?:app\/app\.mjs|fonts\/)|\.woff2$/u.test(name)));
  const expectedEntries = identity.files
    .filter((row) => initialStudy.includes(row.path))
    .sort((a, b) => (a.path < b.path ? -1 : a.path === b.path ? 0 : 1));
  assert.deepEqual(
    expectedEntries.map((row) => row.path),
    initialStudy,
  );
  const observed = await offlinePage.evaluate(async (stamp) => {
    const registration = await navigator.serviceWorker.ready;
    if (registration.scope !== location.origin + '/') throw new Error('Unexpected install scope');
    const live = 'kairo:' + registration.scope + ':kairo-' + stamp;
    const names = await caches.keys();
    if (!names.includes(live)) throw new Error('Missing stamped cache');
    const entries = [];
    for (const name of names) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const url = new URL(request.url);
        if (
          !url.pathname.includes('/vendor/shared-study-engine/') &&
          !url.pathname.includes('/data/shared-study')
        )
          continue;
        if (name !== live || url.origin !== location.origin || url.search)
          throw new Error('Unexpected Study cache, origin or variant');
        const response = await cache.match(request);
        if (response?.status !== 200) throw new Error('Missing Study boot response');
        const bytes = await response.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const sha256 = Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('');
        entries.push({ path: url.pathname.slice(1), bytes: bytes.byteLength, sha256 });
      }
    }
    return entries.sort((a, b) => (a.path < b.path ? -1 : a.path === b.path ? 0 : 1));
  }, identity.sourceAssetSha256);
  assert.deepEqual(observed, expectedEntries);
  receipt.checks.push('normal-install-does-not-precache-shared-corpus-or-fonts');
  await offlineContext.setOffline(true);
  try {
    const loaded = await offlinePage.evaluate(async (roots) => {
      if (!navigator.serviceWorker.controller || navigator.onLine)
        throw new Error('Uncontrolled page or still online');
      const pair = await import(new URL(roots[0], location.origin + '/').href);
      const runtime = await import(new URL(roots[1], location.origin + '/').href);
      return (
        typeof pair.openPairedStudyHost === 'function' &&
        typeof runtime.sharedStudyRuntime === 'function'
      );
    }, parentRoots);
    assert.equal(loaded, true);
    receipt.checks.push('normal-install-offline-parent-before-frame');
  } finally {
    await offlineContext.setOffline(false);
  }
  // First bound use downloads and verifies shared content through the active
  // worker; ordinary installation no longer preloads the optional corpus.
  await offlinePage.goto(`${host.origin}/?deck=n2&sharedStudy=preview&ui=en`, {
    waitUntil: 'domcontentloaded',
  });
  await offlinePage.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
  const onlineFrame = await (
    await offlinePage.locator('[data-shared-study-frame]').elementHandle()
  ).contentFrame();
  await onlineFrame.waitForURL(/shared-frame\.html/);
  await onlineFrame.waitForFunction(() => !!window.bunkiSharedStudy, null, {
    timeout: 60000,
  });
  assert.deepEqual(
    await onlineFrame.evaluate(() => {
      const p = frameElement.bunkiStudyPort.adapter.platform;
      return {
        presentation: p.presentation,
        storageKind: p.storageKind,
        paired: p.isPaired(),
        canRequest: p.canRequestNewCards(),
        requestBound: typeof p.requestNewCards === 'function',
      };
    }),
    {
      presentation: 'phone',
      storageKind: 'bunki-shared',
      paired: false,
      // the trial record hands itself a new day's cards, and asks no server for them
      canRequest: true,
      requestBound: true,
    },
  );
  const phoneBefore = await onlineFrame.evaluate(() => ({
    permits: Object.keys(bunkiSharedStudy.backend.readProjection().permits).length,
    reviews: bunkiSharedStudy.backend.readProjection().reviews.length,
  }));
  assert.deepEqual(phoneBefore, { permits: 20, reviews: 0 });
  await onlineFrame.locator('[data-start]:not(:disabled)').click();
  assert.equal(
    await onlineFrame.locator('[data-first-card-hint]').innerText(),
    'Tap to show answer',
  );
  await onlineFrame.locator('[data-session-info]').click();
  assert.doesNotMatch(await onlineFrame.locator('#study-help').innerText(), /Space|Enter|1[–〜-]4/);
  await onlineFrame.locator('[data-session-info]').click();
  await onlineFrame.locator('[data-reveal]').click();
  assert.equal(await onlineFrame.locator('[data-grade]').count(), 4);
  assert.equal(await onlineFrame.locator('[data-grade-key]').count(), 0);
  assert.match(await onlineFrame.locator('[data-save-status]').innerText(), /Sync is not set up/);
  await onlineFrame.evaluate(() =>
    bunkiSharedStudy.app.showTask(bunkiSharedStudy.app.read().current.entry, true),
  );
  await offlinePage.keyboard.press('Enter');
  await onlineFrame.waitForSelector('[data-study=back]');
  assert.equal(await onlineFrame.locator('[data-grade]').count(), 0);
  assert.equal(await onlineFrame.locator('[data-finish-practice]').count(), 1);
  assert.deepEqual(
    await onlineFrame.evaluate(() => ({
      permits: Object.keys(bunkiSharedStudy.backend.readProjection().permits).length,
      reviews: bunkiSharedStudy.backend.readProjection().reviews.length,
    })),
    phoneBefore,
  );
  receipt.checks.push(
    'unpaired-preview-phone-controls-use-canonical-presentation',
    'phone-practice-has-no-grade-or-permit-side-effect',
  );
  // Await the shipped shared-frame app's OWN automatic SW PIN_TAB + STAGE flow
  // (zero test-injected STAGE message) so a previously unopened passage (一本)
  // works offline after reload.
  await onlineFrame.waitForFunction(
    () => document.documentElement.dataset.dictionaryOfflineReady === 'true',
    null,
    { timeout: 120000 },
  );
  const stagedOffline = await offlinePage.evaluate(async () => {
    const controller = navigator.serviceWorker.controller;
    if (!controller) throw new Error('service-worker-controller-missing');
    const rpc = (payload) =>
      new Promise((resolveRpc, rejectRpc) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => resolveRpc(event.data);
        channel.port1.onmessageerror = () => rejectRpc(new Error('sw-message-error'));
        controller.postMessage(payload, [channel.port2]);
      });
    const bindingResp = await fetch('/data/shared-study-content.json');
    const bindingJson = await bindingResp.json();
    const manifestResp = await fetch('/data/shared-study/dictionary-v2/manifest.json');
    const manifestJson = await manifestResp.json();
    const statusResult = await rpc({
      type: 'nsrs-offline-dict/v2',
      action: 'STATUS',
      buildId: bindingJson.dictionary.contentHash,
    });
    const names = await caches.keys();
    const paths = new Set(
      (await Promise.all(names.map((name) => caches.open(name).then((cache) => cache.keys()))))
        .flat()
        .map((request) => new URL(request.url).pathname),
    );
    const allCoreChunksCached = manifestJson.core.chunks.every((c) =>
      paths.has(`/data/shared-study/dictionary-v2/${c.path}`),
    );
    return {
      build: paths.has('/data/shared-study/BUILD.json'),
      manifest: paths.has('/data/shared-study/dictionary-v2/manifest.json'),
      allCoreChunksCached,
      offlineReady: statusResult?.offlineReady === true,
      verifiedCount: statusResult?.verifiedCount ?? 0,
      expectedCount: manifestJson.core.chunks.length + manifestJson.shards.length + 1,
    };
  });
  assert.deepEqual(stagedOffline, {
    build: true,
    manifest: true,
    allCoreChunksCached: true,
    offlineReady: true,
    verifiedCount: dictionaryBinding.coreChunkCount + dictionaryBinding.shardCount + 1,
    expectedCount: dictionaryBinding.coreChunkCount + dictionaryBinding.shardCount + 1,
  });
  receipt.checks.push('shipped-shared-frame-auto-stages-verified-sharded-dictionary-offline-ready');
  await offlineContext.setOffline(true);
  await offlinePage.reload({ waitUntil: 'domcontentloaded' });
  await offlinePage.locator('[data-shared-study-frame]').waitFor({ timeout: 60000 });
  const offlineFrame = await (
    await offlinePage.locator('[data-shared-study-frame]').elementHandle()
  ).contentFrame();
  await offlineFrame.waitForURL(/shared-frame\.html/);
  await offlineFrame.waitForFunction(
    () => !!window.bunkiSharedStudy || !!document.querySelector('[role="alert"]'),
    null,
    { timeout: 60000 },
  );
  assert(
    await offlineFrame.evaluate(() => !!window.bunkiSharedStudy),
    await offlineFrame.locator('body').innerText(),
  );
  receipt.checks.push('stamped-shared-module-and-full-content-reopen-offline');
  await checkDictionaryPopup(
    offlineFrame,
    '本',
    'offline-reload-real-dictionary-ippon-popup-and-neutral-lookup',
  );
  await offlineContext.close();
  assert.equal(receipt.errors.length, 0, receipt.errors.join('\n'));
  receipt.status = 'passed';
} catch (error) {
  receipt.status = 'failed';
  receipt.failure = error.stack;
  throw error;
} finally {
  writeFileSync(resolve(out, 'browser.json'), JSON.stringify(receipt, null, 2) + '\n');
  await browser?.close();
  await host.close();
  console.log(JSON.stringify(receipt));
}
