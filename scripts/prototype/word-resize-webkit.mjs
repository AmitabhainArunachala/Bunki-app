// Standalone reproducer for the saved-word step of tools/bars-floats-clear.test.mjs.
// Run with node scripts/prototype/word-resize-webkit.mjs after the usual WebKit setup.
// No retries. The original suite, its step limits and its page assertions are unchanged.
/* global window, document, MutationObserver, EventTarget, localStorage, requestAnimationFrame */
import { setTimeout, clearTimeout } from 'node:timers';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { webkit } from 'playwright-core';
import { buildCorridorModules } from '../build-reading-module.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const LANGUAGES = ['ja', 'en', 'bi'];
const TRIPS = 200;
const HEIGHT = { 320: 568, 375: 667, 390: 844 };

// Serialized into a new page before any app code. Do not depend on module scope.
export function watchFrames() {
  const nativeFrame = window.requestAnimationFrame.bind(window);
  const writes = new MutationObserver(() => {});
  writes.observe(document, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  let frame = 0;
  let burst = 0;
  let peak = 0;
  let busiest;
  let lastChange;
  let failure;
  const totals = {};
  const counts = new Map();
  const tick = () => {
    frame++;
    burst = 0;
    counts.clear();
    nativeFrame(tick);
  };
  nativeFrame(tick);
  const summary = () => ({ frame, burst, peak, busiest, lastChange, totals, failure });
  Object.defineProperty(window, '__wordResizeReport', { value: summary });

  function describe(record) {
    const target = record.target;
    const name = target.nodeName + (target.id ? '#' + target.id : '');
    if (record.type === 'attributes') {
      const key = record.attributeName;
      return name + '.' + key + '=' + String(target.getAttribute(key)).slice(0, 160);
    }
    if (record.type === 'childList')
      return name + ' +' + record.addedNodes.length + ' -' + record.removedNodes.length;
    return name + ' ' + record.type;
  }

  function trace(kind, fn) {
    const site = kind + ' ' + (fn.name || 'anonymous') + '\n' + new Error().stack;
    let changed;
    return function measured(...args) {
      if (failure) return;
      const count = (counts.get(site) || 0) + 1;
      counts.set(site, count);
      totals[kind] = (totals[kind] || 0) + 1;
      if (++burst > peak) {
        peak = burst;
        busiest = { site, count };
      }
      if (burst > 2000) {
        const leaders = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
        failure = { frame, burst, site, count, changed, lastChange, leaders };
        const message = 'WEBKIT_CALLBACK_LIMIT ' + JSON.stringify(failure);
        console.error(message);
        throw new Error(message);
      }
      // takeRecords observes actual DOM writes without replacing style or forcing layout.
      writes.takeRecords();
      try {
        return Reflect.apply(fn, this, args);
      } finally {
        const records = writes.takeRecords();
        if (records.length) {
          changed = describe(records.at(-1));
          lastChange = { site, changed, frame };
        }
        if (burst === 500 || burst === 1500)
          console.warn('WEBKIT_CALLBACK_BURST ' + JSON.stringify(summary()));
      }
    };
  }

  for (const kind of ['MutationObserver', 'ResizeObserver']) {
    const Original = window[kind];
    window[kind] = class extends Original {
      constructor(fn) {
        super(typeof fn === 'function' ? trace(kind, fn) : fn);
      }
    };
  }
  window.requestAnimationFrame = (fn) =>
    nativeFrame(typeof fn === 'function' ? trace('requestAnimationFrame', fn) : fn);

  // Reuse wrappers for native duplicate detection and removal, including capture.
  const events = EventTarget.prototype;
  const add = events.addEventListener;
  const remove = events.removeEventListener;
  const listeners = new WeakMap();
  function listener(target, type, fn, options, register) {
    if (
      (type !== 'resize' && type !== 'scroll') ||
      !fn ||
      (typeof fn !== 'function' && typeof fn !== 'object')
    )
      return fn;
    let byFunction = listeners.get(target);
    if (!byFunction) listeners.set(target, (byFunction = new WeakMap()));
    let byType = byFunction.get(fn);
    if (!byType) byFunction.set(fn, (byType = new Map()));
    const key = type + ':' + (typeof options === 'boolean' ? options : !!options?.capture);
    if (register && !byType.has(key)) {
      const callback = typeof fn === 'function' ? fn : (event) => fn.handleEvent(event);
      byType.set(key, trace(type, callback));
    }
    const measured = byType.get(key);
    if (!register) byType.delete(key);
    return measured || fn;
  }
  events.addEventListener = function (type, fn, options) {
    return add.call(this, type, listener(this, type, fn, options, true), options);
  };
  events.removeEventListener = function (type, fn, options) {
    return remove.call(this, type, listener(this, type, fn, options, false), options);
  };
}

const STOOD_STILL = 'stood still';
/**
 * A limit for a step of the browser that has none of its own. Opening a page, waiting and pressing fail by name
 * after 30 s; reading from the page, setting its width and closing a seat or the browser wait for ever. `call` is
 * such a step, already begun: it comes back as it would, or after `ms` the walk fails and `where()` says where it
 * stood. The helper's own timer is taken away when the step comes back, so that no run waits for it at the end.
 */
function within(where, call, ms = 45_000) {
  let timer;
  const limit = new Promise((_, refuse) => {
    timer = setTimeout(
      () => refuse(new Error(`${STOOD_STILL} for ${ms / 1000} s: ${where()}`)),
      ms,
    );
  });
  return Promise.race([call, limit]).finally(() => clearTimeout(timer));
}
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The app from its source, with the compiled modules a build would add. */
function startSite() {
  const compiled = new Map(
    buildCorridorModules(REPO).map((entry) => [entry.path.replace(/^\/+/, ''), entry.bytes]),
  );
  compiled.set(
    'build-identity.json',
    JSON.stringify({ schemaVersion: 1, product: 'KAIRO', files: [] }),
  );
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(CORRIDOR, rel);
    if (!file.startsWith(CORRIDOR + sep) || (!compiled.has(rel) && !existsSync(file))) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(compiled.get(rel) ?? readFileSync(file));
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, origin: `http://127.0.0.1:${server.address().port}` }),
    ),
  );
}
function scrollPage(toEnd) {
  const scrollers = [
    document.scrollingElement,
    ...document.querySelectorAll('#sheet, #app, #app > main, #stroke-page'),
  ].filter((n) => n && n.scrollHeight - n.clientHeight > 1);
  for (const n of scrollers) n.scrollTop = toEnd ? n.scrollHeight : 0;
}
const LIST = '図書館で出会った言葉';
const WORD = '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD';
const ready = () => document.body.dataset.ready === '1' || !!document.documentElement.dataset.room;

// A native stall can prevent even the page's error reporter from running.
// Follow only this launchServer's descendants. Never sample by process name alone.
function samplePage(root) {
  const folder = process.env.BUNKI_STALL_SAMPLES;
  if (process.platform !== 'darwin' || !folder) return;
  const rows = execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,comm='], { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/u))
    .filter(Boolean);
  const tree = new Set([String(root)]);
  for (let previous = 0; previous !== tree.size;) {
    previous = tree.size;
    for (const [, pid, parent] of rows) if (tree.has(parent)) tree.add(pid);
  }
  const pages = rows.filter(
    ([, pid, , name]) => tree.has(pid) && /WebContent|WebKitWebProcess/u.test(name),
  );
  if (pages.length !== 1) {
    console.error('No unique page child of this WebKit launch. Candidates:', pages.length);
    return;
  }
  const pid = pages[0][1];
  const file = join(folder, 'word-webkit-' + pid + '-' + Date.now() + '.sample');
  execFileSync('/usr/bin/sample', [pid, '3', '1', '-file', file], { timeout: 8000 });
  console.error('Sampled WebKit child', pid, file);
}

async function closeWebKit(host, at) {
  try {
    await within(() => at + ' · closing WebKit', host.close(), 20_000);
  } catch (problem) {
    console.error(problem.message);
    await host.kill();
    throw problem;
  }
}

async function run() {
  const { server, origin } = await startSite();
  let host;
  let at = 'launch WebKit';
  let last;
  let pageError;
  let interrupt;
  const error = new Promise((_, reject) => {
    interrupt = reject;
  });
  error.catch(() => {}); // May arrive between two steps. The next race still rejects.
  function fail(reason) {
    if (!pageError) {
      pageError = new Error(at + ' ' + reason);
      console.error(pageError.message);
      interrupt(pageError);
    }
  }
  const held = (step, task) => {
    const where = at + ' · ' + step;
    return within(() => where, Promise.race([task, error]));
  };
  const started = Date.now();
  try {
    host = await webkit.launchServer({ headless: true, timeout: 30_000 });
    const browser = await held('connect', webkit.connect(host.wsEndpoint()));
    const context = await held(
      'create context',
      browser.newContext({
        viewport: { width: 320, height: HEIGHT[320] },
        hasTouch: true,
        serviceWorkers: 'block',
      }),
    );
    await held(
      'local only',
      context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.includes('/v1/audio/')
          ? route.continue()
          : route.abort();
      }),
    );
    await held('before app', context.addInitScript(watchFrames));
    await held(
      'dismiss intro',
      context.addInitScript(() => {
        localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      }),
    );
    const page = await held('create page', context.newPage());
    page.setDefaultTimeout(30_000);
    page.on('pageerror', (e) => fail(e.stack ? e.message + '\n' + e.stack : e.message));
    page.on('crash', () => fail('WebKit page crashed'));
    page.on('console', (msg) => {
      if (msg.text().startsWith('WEBKIT_CALLBACK_LIMIT ')) fail(msg.text());
      if (msg.text().startsWith('WEBKIT_CALLBACK_BURST ')) console.warn(msg.text());
    });
    at = 'keep 職業 in ' + LIST;
    const press = () =>
      held(
        'press Save',
        page.evaluate(() => document.querySelector('#sheet-take').click()),
      );
    await held('open word', page.goto(origin + '/' + WORD + '&ui=bi'));
    await held('ready', page.waitForFunction(ready));
    await held('Save visible', page.locator('#sheet-take').waitFor());
    await held('settle', page.waitForTimeout(600));
    await press();
    await held(
      'saved or chooser',
      page.waitForSelector('#vocabulary-list-popover.is-drawer, #sheet-take[aria-pressed="true"]'),
    );
    if (!(await held('chooser', page.locator('#vocabulary-list-popover.is-drawer').count())))
      await press();
    const drawer = page.locator('#vocabulary-list-popover');
    await held('new list', drawer.locator('#vocabulary-list-new').click());
    await held('name list', drawer.locator('#vocabulary-list-name').fill(LIST));
    await held('create list', drawer.locator('#vocabulary-list-create').click());
    await held(
      'confirmed',
      page.waitForFunction((name) => {
        const label = document.querySelector('#sheet-take[aria-pressed="true"] .save-place-label');
        return label?.textContent.trim() === name && label.getClientRects().length > 0;
      }, LIST),
    );

    const read = async () => {
      const state = await held(
        'read Save and counters',
        page.evaluate(() => {
          const button = document.querySelector('#sheet-take[aria-pressed="true"]');
          const label = button?.querySelector('.save-place-label');
          return {
            label: label?.getClientRects().length ? label.textContent.trim() : null,
            text: button?.innerText.trim(),
            drawerPresent: !!document.querySelector('#vocabulary-list-popover'),
            drawerOpen: !!document.querySelector('#vocabulary-list-popover.is-drawer'),
            width: window.innerWidth,
            ui: new URL(window.location.href).searchParams.get('ui'),
            report: window.__wordResizeReport(),
          };
        }),
      );
      const { report, drawerPresent, drawerOpen, width, ui } = state;
      last = { ...report, drawerPresent, drawerOpen, width, ui };
      assert.equal(state.label, LIST, at);
      assert.doesNotMatch(state.text, /\n/u, at);
      assert.ok(!last.failure, JSON.stringify(last.failure));
    };
    for (const lang of LANGUAGES) {
      at = 'open saved word · ' + lang;
      await held('open', page.goto(origin + '/' + WORD + '&ui=' + lang));
      await held(
        'saved',
        page.locator('#sheet-take .save-place-label', { hasText: LIST }).waitFor(),
      );
      await held('ready', page.waitForFunction(ready));
      await held('settle', page.waitForTimeout(700));
      await read();
      console.log(
        'Before resize',
        JSON.stringify({
          lang,
          width: last.width,
          drawerPresent: last.drawerPresent,
          drawerOpen: last.drawerOpen,
        }),
      );
      assert.equal(last.ui, lang, at);
      let visits = 0;
      for (let trip = 1; trip <= TRIPS; trip++) {
        // Include the original timing regularly, interleaved with rapid changes.
        // Each return to 320 starts the next trip. Exercise 375 in both directions.
        const slow = trip % 20 === 1;
        for (const width of trip === 1 ? [320, 375, 390, 375, 320] : [375, 390, 375, 320]) {
          at = [
            lang,
            'trip ' + trip,
            'visit ' + (visits + 1),
            width,
            slow ? 'original' : 'rapid',
          ].join(' · ');
          await held('setting the width', page.setViewportSize({ width, height: HEIGHT[width] }));
          if (slow) await held('settle after resize', page.waitForTimeout(350));
          for (const end of [false, true]) {
            await held('scrolling', page.evaluate(scrollPage, end));
            if (slow) await held('settle after scroll', page.waitForTimeout(120));
            else
              await held(
                'next frame',
                page.evaluate(() => new Promise((done) => requestAnimationFrame(done))),
              );
          }
          await held('scrolling back', page.evaluate(scrollPage, false));
          await read();
          assert.equal(last.width, width, at);
          visits++;
        }
        if (trip === 1 || trip % 10 === 0)
          console.log(
            JSON.stringify({
              lang,
              trip,
              visits,
              ms: Date.now() - started,
              frame: last.frame,
              peak: last.peak,
              totals: last.totals,
            }),
          );
      }
      assert.equal(visits, 1 + 4 * TRIPS);
      assert.ok(
        last.frame > 0 && last.totals.requestAnimationFrame > 0 && last.totals.resize > 0,
        'Missing frame or resize evidence',
      );
      console.log('Complete', lang, JSON.stringify(last));
    }
    await held('close context', context.close());
    if (pageError) throw pageError;
  } catch (e) {
    console.error('STOP', at, e.message, 'last returned frame', JSON.stringify(last));
    if (e.message.includes(STOOD_STILL) && !pageError) {
      try {
        samplePage(host.process().pid);
      } catch (problem) {
        console.error('Sample failed', problem.message);
      }
    }
    throw e;
  } finally {
    server.close();
    server.closeAllConnections();
    if (host) await closeWebKit(host, at);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run();
