/* global window, document, addEventListener */
// A throwaway probe, never to be merged: the case "counts that arrive in the very moment of the press" of
// tools/journal-door.test.mjs, step by step as it stands there, many times on the runner. It writes down every drawing
// with its caller, whether a press was known, and which door goes: the one the test remembers or the one pressed.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { chromium, webkit } from 'playwright-core';
import { serve } from '../design/studio/dictionary/check.mjs';
import { buildCorridorModules } from './build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { ENGINE = 'chromium' } = process.env;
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
            .slice(1)
            .filter((l) => /corridor|study-doors/.test(l))
            .slice(0, 6)
            .map((l) => l.trim().replace(/https?:\/\/[^/]+\//g, ''))
            .join(' < '),
        ]);
      const near = (e) => e.target.closest?.('[data-study-door="write"]');
      const pressed = new Promise((go) =>
        window.addEventListener(
          'pointerdown',
          (e) => {
            if (!near(e)) return;
            window.__pressed = near(e);
            window.__say(
              `PRESS, the remembered door ${window.__pressed === window.__door ? 'is' : 'IS NOT'} the pressed one`,
            );
            go();
          },
          true,
        ),
      );
      const own = window.fetch;
      window.fetch = (url, ...rest) =>
        String(url).endsWith('mock/index.json')
          ? pressed.then(() => ({ ok: true, json: () => Promise.resolve({ sets: [] }) }))
          : own(url, ...rest);
      for (const name of ['replaceChildren', 'remove', 'replaceWith', 'append', 'prepend']) {
        const it = Element.prototype[name];
        Element.prototype[name] = function (...all) {
          const [d, p] = [window.__door, window.__pressed];
          const was = [d?.isConnected, p?.isConnected];
          const back = it.apply(this, all);
          if (was[0] && !d.isConnected) window.__say('the remembered door goes');
          if (was[1] && !p.isConnected) window.__say('THE PRESSED DOOR GOES');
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
          (m) => `${m} window.__say?.('render, press known: ' + pressHeld);`,
        )
        .replace(
          /^function releasePress\(event\) \{/m,
          (m) => `${m} window.__say?.('releasePress ' + (event?.type || 'blur'));`,
        )
        .replace(
          'if (event.isPrimary !== false) pressHeld = true;',
          (m) => `${m} window.__say?.('the document knows the press');`,
        );
      await route.fulfill({ response: answer, body });
    });
    await page.goto(`${site.origin}/index.html?entry=shelf`, { waitUntil: 'domcontentloaded' });
    await page.locator('#primary-tabs #tab-learn').click();
    await page.locator('[data-study-door="speak"]').waitFor();
    // from here on exactly the case's own steps
    await page.waitForFunction(() => {
      const now = document.querySelector('[data-study-door="write"]');
      if (!now || window.__door !== now) {
        window.__door = now;
        window.__since = Date.now();
      }
      return !!now && Date.now() - window.__since > 700;
    });
    await page.evaluate(() => window.__say('the test takes the room as settled'));
    const door = page.locator('[data-study-door="write"]');
    await door.scrollIntoViewIfNeeded();
    await door.hover();
    await page.mouse.down();
    await page.waitForTimeout(300);
    const { remembered, under, log } = await page.evaluate(() => ({
      remembered: window.__door.isConnected,
      under: !!window.__pressed?.isConnected,
      log: window.__log,
    }));
    const from = log.findIndex(([, what]) => what.startsWith('the test takes'));
    return { remembered, under, log: log.slice(Math.max(0, from - 3)) };
  } finally {
    await context.close();
  }
}
let remembered = 0;
let under = 0;
let shown = 0;
for (let i = 0; i < N; i++) {
  const one = await once().catch((e) => ({ log: [[0, e.message, '']] }));
  if (one.remembered) remembered++;
  if (one.under) under++;
  if ((!one.remembered || !one.under) && shown++ < 10) {
    console.log(`--- visit ${i + 1}: remembered ${one.remembered}, under the finger ${one.under}`);
    for (const row of one.log) console.log('  ', row.join(' | ').slice(0, 420));
  } else if (i < 1)
    for (const row of one.log) console.log('  stays', row.join(' | ').slice(0, 300));
}
console.log(
  `${ENGINE}, load ${load.length}: of ${N} visits the remembered door stood in ${remembered}, the pressed door in ${under}`,
);
await browser.close();
await site.close();
for (const worker of load) await worker.terminate();
rmSync(folder, { recursive: true, force: true });
