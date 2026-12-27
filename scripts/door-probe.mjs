/* global window, document, addEventListener */
// A throwaway probe, never to be merged: the journal door is pressed and held while the counts arrive, as in
// tools/journal-door.test.mjs, many times on the runner. Every drawing of the room and every end of a press is
// written down with its place in the code.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { chromium, webkit } from 'playwright-core';
import { serve } from '../design/studio/dictionary/check.mjs';
import { buildCorridorModules } from './build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { ENGINE = 'webkit', LATE = 'data/assessment/catalog.json' } = process.env;
const N = Number(process.env.N || 40);
const load = Array.from(
  { length: Number(process.env.LOAD || 0) },
  () => new Worker('for (;;) Math.sqrt(Math.random());', { eval: true }),
);
const folder = mkdtempSync(join(tmpdir(), 'door-probe-'));
const put = (path, body) => {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), body);
};
for (const file of buildCorridorModules(REPO))
  put(`site/${file.path.replace(/^\/+/, '')}`, file.bytes);
put('site/build-identity.json', '{"schemaVersion":1,"product":"KAIRO","files":[]}');
put('with/journal/door.json', '{"v":1,"open":true}');
put('with/journal/index.html', '<!doctype html><title>j</title>');
const site = await serve(
  join(folder, 'with'),
  join(folder, 'site'),
  join(REPO, 'prototypes/corridor'),
);
const browser = await { chromium, webkit }[ENGINE].launch({ headless: true });

async function once() {
  const context = await browser.newContext({
    viewport: { width: 1728, height: 1040 },
    serviceWorkers: 'block',
  });
  let arrive;
  const held = new Promise((go) => (arrive = go));
  try {
    await context.addInitScript(() => {
      window.localStorage.setItem('kairo-ui-lang', 'bi');
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      window.__log = [];
      window.__say = (what) =>
        window.__log.push([
          Math.round(performance.now()),
          what,
          (new Error().stack || '')
            .split('\n')
            .slice(2, 10)
            .map((l) => l.trim().replace(/https?:\/\/[^/]+\//g, ''))
            .join(' < '),
        ]);
      for (const type of ['blur', 'focus', 'pointerdown', 'pointerup', 'pointercancel', 'click'])
        addEventListener(
          type,
          (e) => {
            if (e.target === window || !['blur', 'focus'].includes(type))
              window.__log.push([Math.round(performance.now()), `event ${type}`, '']);
          },
          true,
        );
      for (const name of ['replaceChildren', 'remove', 'replaceWith', 'append', 'prepend']) {
        const own = Element.prototype[name];
        Element.prototype[name] = function (...all) {
          const door = window.__door;
          const was = door?.isConnected;
          const back = own.apply(this, all);
          if (was && !door.isConnected) window.__say(`the door goes by ${name}`);
          return back;
        };
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    await page.route('**/corridor.js', async (route) => {
      const answer = await route.fetch();
      const body = (await answer.text())
        .replace(
          /^function render\(\) \{/m,
          (m) => `${m} window.__say?.('render held=' + pressHeld);`,
        )
        .replace(
          /^function releasePress\(event\) \{/m,
          (m) => `${m} window.__say?.('releasePress ' + (event?.type || 'blur'));`,
        )
        .replace(
          'if (event.isPrimary !== false) pressHeld = true;',
          (m) => `window.__say?.('the document hears the press'); ${m}`,
        );
      await route.fulfill({ response: answer, body });
    });
    await page.route(`**/${LATE}`, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`${site.origin}/index.html?entry=shelf`, { waitUntil: 'domcontentloaded' });
    await page.locator('#primary-tabs #tab-learn').click();
    await page.locator('[data-study-door="speak"]').waitFor();
    await page.waitForFunction(() => {
      const now = document.querySelector('[data-study-door="write"]');
      if (!now || window.__at !== now) {
        window.__at = now;
        window.__since = Date.now();
      }
      return !!now && Date.now() - window.__since > 700;
    });
    const { x, y, width, height } = await page.evaluate(() => {
      const now = document.querySelector('[data-study-door="write"]');
      now.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = now.getBoundingClientRect();
      const pressed = (e) => (window.__door = e.target.closest('[data-study-door="write"]'));
      addEventListener('pointerdown', pressed, { capture: true, once: true });
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    const answered = page.waitForResponse(`**/${LATE}`);
    arrive();
    await answered;
    await page.waitForTimeout(700);
    const { stays, log } = await page.evaluate(() => ({
      stays: !!window.__door?.isConnected,
      log: window.__log,
    }));
    const from = log.findLastIndex(([, what]) => what === 'event pointerdown');
    return { stays, log: log.slice(Math.max(0, from - 4)) };
  } finally {
    arrive?.();
    await context.close();
  }
}
let stayed = 0;
let shown = 0;
for (let i = 0; i < N; i++) {
  const { stays, log } = await once().catch((e) => ({ stays: null, log: [[0, e.message, '']] }));
  if (stays) stayed++;
  if (!stays && shown++ < 8) {
    console.log(`--- visit ${i + 1}: ${stays === null ? 'did not get there' : 'THE DOOR IS GONE'}`);
    for (const row of log) console.log('  ', row.join(' | ').slice(0, 700));
  } else if (i < 2) for (const row of log) console.log('  stays', row.join(' | ').slice(0, 300));
}
console.log(`${ENGINE}, load ${load.length}, ${LATE}: the door stayed ${stayed} of ${N} times`);
await browser.close();
await site.close();
for (const worker of load) await worker.terminate();
rmSync(folder, { recursive: true, force: true });
