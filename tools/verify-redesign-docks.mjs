/** Public UI regressions for report clearance, live import status and deck palette controls. */
/* global document, innerWidth, innerHeight, NodeFilter, requestAnimationFrame, localStorage, getComputedStyle */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { startCorridorDev } from '../scripts/serve-corridor-dev.mjs';
import { resolveCorridorEvidence } from '../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import { entryCloseSelector } from '../prototypes/corridor/tools/sheet-navigation-support.mjs';
import { fixture, enrichmentFixture } from '../prototypes/corridor/tools/personal-fixture.mjs';

const out = resolveCorridorEvidence();
const host = await startCorridorDev(0);
const identity = JSON.parse(readFileSync(join(host.site, 'build-identity.json'), 'utf8'));
const verifierSha256 = createHash('sha256')
  .update(readFileSync(new URL(import.meta.url)))
  .digest('hex');
const results = [];
const samples = [];
const startedAt = new Date().toISOString();
const data = await fixture();
const collection = { ...data, enrichment: await enrichmentFixture(data) };
const payload = {
  name: 'public-dock-regression.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(collection)),
};

async function measure(page, selector, index) {
  // Resolve the connected control and read its geometry in the same browser
  // turn; asynchronous grade forecasting can replace earlier DOM handles.
  return page.evaluate(
    ({ selector, index }) => {
      const node = document.querySelectorAll(selector)[index];
      const rect = (element) => {
        const r = element.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };
      const describe = (element) =>
        element && {
          tag: element.tagName,
          id: element.id,
          classes: typeof element.className === 'string' ? element.className : '',
        };
      const overlap = (a, b) =>
        b
          ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
            Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
          : 0;
      const visible = (element) => {
        if (!element) return false;
        const r = rect(element),
          style = document.defaultView.getComputedStyle(element);
        return (
          r.width > 0 &&
          r.height > 0 &&
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity) > 0
        );
      };
      const bounds = rect(node);
      const report = document.querySelector('#bunki-report-bug');
      const reportRect = report && rect(report);
      const status = document.querySelector('.pc-status');
      const statusText = status?.textContent.trim() || '';
      const statusRect = statusText ? rect(status) : null;
      const points = [
        [0.2, 0.2],
        [0.8, 0.2],
        [0.5, 0.5],
        [0.2, 0.8],
        [0.8, 0.8],
      ].map(([x, y]) => {
        const px = bounds.left + x * bounds.width,
          py = bounds.top + y * bounds.height;
        const hit = document.elementFromPoint(px, py);
        return { x: px, y: py, owned: hit === node || node.contains(hit), hit: describe(hit) };
      });
      // Measure only rendered text inside the control, never unrelated page prose.
      const textRects = [],
        walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (!text.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(text);
        for (const r of range.getClientRects())
          if (r.width && r.height)
            textRects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
      return {
        control: describe(node),
        text: node.textContent.trim(),
        bounds,
        visible: visible(node),
        points,
        textRects,
        viewport: { width: innerWidth, height: innerHeight },
        gateOpen:
          !!document.querySelector('#gate-menu .nav-scrim') &&
          visible(document.querySelector('#gate-menu')) &&
          visible(document.querySelector('.world-picker[role="dialog"]')),
        report: report && { bounds: reportRect, visible: visible(report) },
        reportOverlap: overlap(bounds, reportRect),
        status: status && {
          role: status.getAttribute('role'),
          text: statusText,
          bounds: statusRect,
          visible: visible(status),
        },
        statusOverlap: overlap(bounds, statusRect),
      };
    },
    { selector, index },
  );
}

// The gate hides the report rail while Look is open (report-client.css).
// Before and after the menu, including on a study card, the sign has its own place.
function reportClear(sample) {
  const report = sample?.report;
  if (!report || sample?.reportOverlap !== 0) return false;
  const { width, height } = report.bounds ?? {};
  const gated =
    sample.kind === 'palette' && sample.stage === 'palettes' && sample.gateOpen === true;
  return gated
    ? report.visible === false && width === 0 && height === 0
    : report.visible === true && width >= 44 && height >= 44;
}

async function reachableReport(page, stage) {
  await page.locator('#bunki-report-bug').waitFor({ state: 'visible' });
  const report = await measure(page, '#bunki-report-bug', 0);
  const b = report.bounds;
  assert(
    report.visible && b.width >= 44 && b.height >= 44 && report.points.every((p) => p.owned),
    `${stage}: report is reachable at all five points: ${JSON.stringify(report)}`,
  );
  return report;
}

async function controls(
  page,
  caseInfo,
  stage,
  selector,
  { count, liveStatus = false, textInside = false, scroll = false, reportSlot } = {},
) {
  if (!liveStatus) {
    // Ordinary room stages include a finite entrance and a ResizeObserver
    // dock update. Observe their finished layout, without waiting on a pass
    // predicate. Import preview deliberately skips this settlement step.
    await page.evaluate(async () => {
      const finite = document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === 'running' &&
            Number.isFinite(animation.effect?.getComputedTiming().iterations),
        );
      await Promise.all(finite.map((animation) => animation.finished.catch(() => {})));
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
  }
  const nodes = page.locator(selector);
  await nodes.first().waitFor({ state: 'visible' });
  const total = await nodes.count();
  assert(total > 0, `${stage}: targeted controls must exist`);
  if (count !== undefined) assert.equal(total, count, `${stage}: full control census`);
  for (let i = 0; i < total; i++) {
    const control = nodes.nth(i);
    // Settings can scroll below the fixed tabs while still being inside the
    // viewport. Center them through native scrolling before testing real hits.
    if (scroll)
      await control.evaluate((node) =>
        node.scrollIntoView({ block: 'center', behavior: 'instant' }),
      );
    const sample = {
      ...caseInfo,
      stage,
      selector,
      index: i,
      ...(await measure(page, selector, i)),
    };
    samples.push(sample);
    const detail = JSON.stringify(sample);
    assert(sample.visible, `${stage}: control visible: ${detail}`);
    assert(
      sample.bounds.width >= 44 && sample.bounds.height >= 44,
      `${stage}: 44px target: ${detail}`,
    );
    assert(
      sample.bounds.left >= -0.5 &&
        sample.bounds.top >= -0.5 &&
        sample.bounds.right <= sample.viewport.width + 0.5 &&
        sample.bounds.bottom <= sample.viewport.height + 0.5,
      `${stage}: target inside viewport: ${detail}`,
    );
    assert(
      sample.points.every((point) => point.owned),
      `${stage}: all five hit points belong to control: ${detail}`,
    );
    if (stage === 'palettes') assert(sample.gateOpen, `Look opens inside the gate: ${detail}`);
    assert(reportClear(sample), `${stage}: report placement or overlap: ${detail}`);
    if (liveStatus) {
      assert(
        sample.status?.visible && sample.status.text,
        `${stage}: live status still visible and nonempty: ${detail}`,
      );
      assert.equal(sample.status.role, 'status', `${stage}: live status retains its role`);
      assert.equal(
        sample.statusOverlap,
        0,
        `${stage}: status cannot cover import controls: ${detail}`,
      );
      assert(
        sample.status.bounds.top >= 0 && sample.status.bounds.bottom <= sample.viewport.height,
        `${stage}: status is on screen: ${detail}`,
      );
    }
    if (textInside) {
      assert(sample.textRects.length > 0, `${stage}: palette labels cannot disappear`);
      assert(
        sample.textRects.every(
          (r) =>
            r.left >= sample.bounds.left - 0.5 &&
            r.right <= sample.bounds.right + 0.5 &&
            r.top >= sample.bounds.top - 0.5 &&
            r.bottom <= sample.bounds.bottom + 0.5,
        ),
        `${stage}: rendered label stays inside button: ${detail}`,
      );
    }
  }
  if (reportSlot) {
    const report = await reachableReport(page, stage);
    const b = report.bounds;
    if (reportSlot === 'study') {
      const bar = await page.locator('.kp-top-study').boundingBox();
      const count = await page.locator('.kp-top-study > .kp-count').boundingBox();
      assert(
        bar && count?.width && count.height,
        'Study toolbar and card count must both be visible',
      );
      assert(
        b.top >= bar.y &&
          b.bottom <= bar.y + bar.height &&
          b.left >= count.x + count.width &&
          b.right <= bar.x + bar.width,
        `${stage}: report stays at the end of the study bar`,
      );
    } else {
      assert.equal(reportSlot, 'entry');
      // The phone bars (856ebce05) reserve the last cell of the sheet header for Report.
      assert(await page.locator('#sheet .ws-sticky-footer').isVisible());
      const bar = '#sheet > .sheet-bar button';
      const visible = [];
      for (let i = 0; i < (await page.locator(bar).count()); i++) {
        const button = await measure(page, bar, i);
        if (button.visible) visible.push(button);
      }
      samples.push({ ...caseInfo, stage: 'entry-toolbar', report, visible });
      assert(visible.some((button) => button.control.id === 'sheet-search'));
      assert(visible.some((button) => button.control.classes.split(' ').includes('sheet-take')));
      for (const button of visible) {
        assert.equal(button.reportOverlap, 0, 'Report covers ' + JSON.stringify(button));
        assert(
          button.points.every((point) => point.owned),
          'Covered entry button ' + JSON.stringify(button),
        );
      }
      const header = await page.locator('#sheet > .sheet-bar[data-bar="sheet"]').boundingBox();
      assert(header && header.height >= 44, 'The sheet has a full control row');
      const slot = await page
        .locator('#bunki-reports-root > .br-rail')
        .getAttribute('data-pl-cell');
      assert.equal(slot, 'bar');
      assert.equal(b.top, header.y, 'Entry report starts at the top of the sheet bar');
      assert(b.bottom <= header.y + header.height, 'Entry report fits the sheet bar');
      assert.equal(report.viewport.width - b.right, 2, 'Entry report has its own end cell');
      assert.equal(b.width, 44);
      assert.equal(b.height, 44);
    }
  }
  await page.screenshot({
    path: join(
      out,
      `${caseInfo.engine}-${caseInfo.lang}-${caseInfo.width}-${caseInfo.kind}-${stage}.png`,
    ),
    fullPage: true,
  });
}

// The deck's nine private swatches were retired in eed19b5ef. The same picker now
// supplies every room, including deck settings. Pin both day and night rows.
const worlds = [
  ['墨', '墨・楮紙', 'Ink on kozo paper'],
  ['朱', '朱・胡粉', 'Vermilion on shell white'],
  ['柿', '焦茶・柿渋', 'Umber on persimmon paper'],
  ['藍', 'ベロ藍・浪', 'Hokusai Prussian blue'],
  ['赤', '凱風快晴', 'Red Fuji'],
  ['板', '板木・墨', 'Woodblock ink'],
  ['漆', '胡粉・黒漆', 'Shell white on black lacquer'],
  ['金', '紺紙金泥', 'Gold on indigo'],
  ['殻', '攻殻・燐光', 'Electric phosphor'],
  ['浪', '神奈川沖浪裏', 'The Great Wave'],
  ['雷', '山下白雨', 'Lightning below the summit'],
];

async function palettes(page, info) {
  // On phones the Look row inside the gate opens the same eleven choices.
  const gate = page.locator('#bar-gate');
  const seal = page.locator('#gate-menu #nav-look');
  const stones = '.world-picker[role="dialog"] button.world-stone';
  await reachableReport(page, 'before opening Look');
  await gate.tap();
  await seal.tap();
  await controls(page, info, 'palettes', stones, { count: worlds.length, textInside: true });
  const options = await page
    .locator(stones)
    .evaluateAll((nodes) =>
      nodes.map((n) => [
        n.closest('.world-row').dataset.row,
        n.textContent,
        n.getAttribute('aria-label'),
      ]),
    );
  assert.deepEqual(
    options,
    worlds.map(([glyph, ja, en], i) => [
      i < 6 ? 'day' : 'night',
      glyph,
      info.lang === 'ja' ? ja : en,
    ]),
  );
  const active = page.locator(stones + '[aria-pressed="true"]');
  assert.equal(await active.textContent(), '藍');
  await page.locator(stones).filter({ hasText: '殻' }).tap();
  await page.locator('.world-picker').waitFor({ state: 'detached' });
  const material = await page.locator('.kp').evaluate((deck) => {
    const swatch = document.createElement('i');
    swatch.style.color = 'var(--color-page)';
    document.body.append(swatch);
    const paper = getComputedStyle(swatch).color;
    swatch.remove();
    return {
      theme: document.documentElement.dataset.theme,
      saved: localStorage.getItem('kairo-theme'),
      look: deck.dataset.look ?? null,
      deck: getComputedStyle(deck).backgroundColor,
      paper,
    };
  });
  assert.equal(material.theme, 'kaku');
  assert.equal(material.saved, 'kaku');
  assert.equal(material.look, null);
  assert.equal(material.deck, material.paper);
  if (!(await seal.isVisible())) await gate.press('Enter');
  await seal.press('Enter');
  await active.waitFor({ state: 'visible' });
  assert.equal(await active.textContent(), '殻');
  assert(await active.evaluate((n) => n === document.activeElement));
  await page.keyboard.press('Escape');
  await page.locator('.world-picker').waitFor({ state: 'detached' });
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'kaku');
  if (await seal.isVisible()) await page.keyboard.press('Escape');
  await page.locator('#gate-menu').waitFor({ state: 'hidden' });
  await reachableReport(page, 'after closing Look');
}

async function journey(page, info) {
  const deck = info.kind === 'private' ? 'personal' : info.kind === 'context' ? 'context' : 'n2';
  await page.goto(`${host.origin}/?entry=shelf&ui=${info.lang}&deck=${deck}`);
  // Personal collections mount their own cached shell and return before the public ready flag.
  await page
    .locator(
      info.kind === 'private' ? 'body[data-view="personaldeck"] .pc-file' : 'body[data-ready="1"]',
    )
    .waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  // Dismiss the first-launch status through its own button before any import.
  // The two live preview measurements below still run without a settling delay.
  const intro = page.locator('button.pl-intro-ok');
  await intro.waitFor({ state: 'attached' });
  if (await intro.isVisible()) {
    await intro.tap();
    await intro.waitFor({ state: 'hidden' });
  }
  if (info.kind === 'context') {
    await page.locator('#cd-start').click();
    await controls(page, info, 'reveal', '#cd-got', { count: 1 });
    await page.locator('#cd-got').click();
    await controls(page, info, 'grades', '.cd-dock button', { count: 4 });
    await page.locator('#cd-good').click();
    await page.locator('#cd-got').waitFor();
  } else if (info.kind === 'private') {
    await page.locator('.pc-file').setInputFiles(payload);
    // No settling delay: sample the controls while the import's live status is present.
    await controls(
      page,
      info,
      'preview-cancel',
      '[data-action="confirm-import"], [data-action="cancel-import"]',
      { count: 2, liveStatus: true },
    );
    await page.locator('[data-action="cancel-import"]').click();
    await page.locator('.pc-preview').waitFor({ state: 'hidden' });
    await page.locator('.pc-file').setInputFiles(payload);
    await controls(
      page,
      info,
      'preview-confirm',
      '[data-action="confirm-import"], [data-action="cancel-import"]',
      { count: 2, liveStatus: true },
    );
    await page.locator('[data-action="confirm-import"]').click();
    await page.locator('[data-card]').waitFor();
    await controls(page, info, 'reveal', '[data-action="reveal"]', { count: 1 });
    await page.locator('[data-action="reveal"]').click();
    await controls(page, info, 'grades', '.pc-controls [data-grade]', { count: 4 });
    await page.locator('[data-grade="3"]').click();
    await page.locator('[data-action="reveal"]').waitFor();
  } else if (info.kind === 'palette') {
    await page.locator('#kp-to-settings').click();
    await palettes(page, info);
    await controls(page, info, 'segments', '.kp-settings [role="radio"]', {
      count: 10,
      scroll: true,
      textInside: true,
    });
    await page.locator('[data-pref="mode:self"]').click();
    assert.equal(
      await page.locator('[data-pref="mode:self"]').getAttribute('aria-checked'),
      'true',
    );
  } else if (info.kind === 'grades') {
    await page.locator('#kp-start').click();
    await page.locator('#kp-reveal').click();
    await page.locator('#kp-grade-good').waitFor();
    // the first back of a new deck: no sentence and no closing × under the grades (A119)
    assert.deepEqual(
      await page
        .locator('.kp-grades > *')
        .evaluateAll((nodes) => nodes.map((node) => node.id || node.textContent)),
      ['kp-grade-again', 'kp-grade-hard', 'kp-grade-good', 'kp-grade-easy'],
      'The grade bar holds the four grades and nothing else',
    );
    // four pads since the learner's D1 (Again · Hard · Good · Easy; CARD_CONTRACT_V2 §4 as amended 2026-10-09)
    await controls(page, info, 'grades', '.kp-grades .kp-grade', {
      count: 4,
      reportSlot: 'study',
    });
  } else {
    await page.locator('#kp-start').click();
    await page.locator('#kp-reveal').click();
    await page.locator('#kp-grade-good').waitFor();
    const card = await page.locator('#kp-card').getAttribute('data-card');
    const token = page.locator('#kp-card .kp-sentence .kp-tok:not([data-deck-word])').first();
    const word = await token.getAttribute('data-prose-label');
    assert(word && card, 'A real non-deck word on the revealed card');
    await token.tap();
    // 58a170f90 replaced #kp-sheet with the shared slip and full dictionary.
    const slip = page.locator('#mini[data-from="deck"]');
    const entry = slip.locator('button.mini-word[data-action="entry.open"]');
    await entry.waitFor();
    assert.equal(await entry.textContent(), word);
    assert((await slip.locator('.mini-reading').innerText()).trim());
    assert((await slip.locator('.mini-gloss').innerText()).trim());
    await entry.press('Enter');
    const close = await entryCloseSelector(page);
    assert.equal(await page.locator('#sheet').getAttribute('data-node'), 'word:' + word);
    assert.equal(
      await page.locator('#primary-tabs').isVisible(),
      false,
      'Deck dictionary sheet hides the tabs',
    );
    // The header opens immediately. The study engine can still be loading
    // (studySurfaceReady). Check the close tap now and again with the footer.
    await controls(page, info, 'entry-opening', close, { count: 1 });
    await page.locator('#sheet .ws-sticky-footer').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.locator('#sheet').getAttribute('data-node'), 'word:' + word);
    await controls(page, info, 'dictionary-close', close, {
      count: 1,
      reportSlot: 'entry',
    });
    await page.locator(close).tap();
    await page.locator('#sheet').waitFor({ state: 'detached' });
    await entry.waitFor();
    assert.equal(await entry.textContent(), word);
    await page.keyboard.press('Escape');
    await slip.waitFor({ state: 'detached' });
    assert.equal(await page.locator('#kp-card').getAttribute('data-card'), card);
    assert(
      await page.locator('#kp-grade-good').isVisible(),
      'Real close returns to the revealed deck answer',
    );
    await controls(page, info, 'grades-after-dictionary', '.kp-grades .kp-grade', {
      count: 4,
      reportSlot: 'study',
    });
  }
}

try {
  for (const [engine, browserType] of Object.entries({ chromium, webkit })) {
    const browser = await browserType.launch();
    try {
      for (const lang of ['bi', 'ja']) {
        // The 320px addition is limited to labels/segments, whose repaired wrapping is width-sensitive.
        for (const [kind, width] of [
          ['context', 390],
          ['private', 390],
          ['palette', 390],
          ['sheet', 390],
          ['palette', 320],
          ['grades', 768],
        ]) {
          const info = {
            engine,
            browserVersion: browser.version(),
            lang,
            kind,
            width,
            height: 844,
          };
          const context = await browser.newContext({
            viewport: { width, height: 844 },
            hasTouch: true,
            colorScheme: 'light',
            serviceWorkers: 'block',
            reducedMotion: 'reduce',
          });
          await silenceBrowserAudio(context);
          const page = await context.newPage();
          page.setDefaultTimeout(20_000);
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          const result = { ...info, passed: false, errors };
          try {
            await journey(page, info);
            assert.deepEqual(errors, [], 'No uncaught errors during the real UI journey');
            result.passed = true;
          } catch (error) {
            result.error = error.stack || String(error);
            await page
              .screenshot({
                path: join(out, `${engine}-${lang}-${width}-${kind}-failure.png`),
                fullPage: true,
              })
              .catch(() => {});
          } finally {
            await context.close();
            results.push(result);
            console.log(
              `${result.passed ? 'PASS' : 'FAIL'} ${engine}/${lang}/${width}/${kind}${result.error ? `: ${result.error}` : ''}`,
            );
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await host.close();
  const receipt = {
    suite: 'redesign-docks',
    startedAt,
    completedAt: new Date().toISOString(),
    site: host.site,
    artifactSha256: identity.artifactSha256,
    gitSha: identity.gitSha,
    verifierSha256,
    ruleGradeCensus: {
      observedPublicContract: 4,
      judgments: ['Again', 'Hard', 'Good', 'Easy'],
      reason:
        'CARD_CONTRACT_V2 §4, amended 2026-10-09, requires all four pads; since A119 nothing else stands in their bar.',
    },
    pass: results.length === 24 && results.every((result) => result.passed),
    expectedCases: 24,
    passed: results.filter((result) => result.passed).length,
    failed: results.filter((result) => !result.passed).length,
    results,
    samples,
    scope:
      'Public UI, synthetic imported collection, five-point control ownership and measured geometry; no physical-device or learner acceptance claim.',
  };
  writeFileSync(join(out, 'redesign-docks.json'), `${JSON.stringify(receipt, null, 2)}\n`);
  console.log(`REDESIGN DOCKS ${receipt.passed}/${receipt.expectedCases} passed`);
  if (!receipt.pass) process.exitCode = 1;
}
