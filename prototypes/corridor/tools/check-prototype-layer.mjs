#!/usr/bin/env node
/** The prototype layer's own check (integrate/everything-on-20261110): prototype-layer.mjs and prototype-layer.css,
 * driven in a SERVED build as John drives it, in headless Chromium or WebKit (Playwright's launchers only).
 *
 * At 390x844 with touch and at 1280x800 with the mouse and the keyboard:
 *   first-open   the one line shows beside the prototype button, the button covers neither the report entry nor the
 *                navigation, OK dismisses the line and a reload does not bring it back
 *   three-screens the button opens the sheet on the first screen, in the reader, and inside an open dialog
 *   go           every Go of "New in this build" that needs neither a voice nor the Study Room's own page lands on its
 *                thing (scripts/prototype/preview-gate.mjs presses every one of them, at phone size)
 *   note         a note with a pointed-at element is sent (the pointed tap does not act on the page), appears as
 *                "Received", and a reply written into the store shows in the list
 *   no-endpoint  where /__feedback is missing the box says so and keeps the text
 *   japanese     in the Japanese interface the mark reads 新
 *
 * JOHN'S REAL NOTES ARE NEVER TOUCHED (lead, 2026-11-10 17:15). Every request this check's browser makes for
 * /__feedback is answered inside the browser by a stand-in that follows the lead's contract; nothing reaches the
 * served store, to read or to write. --server proves the real endpoint code as well, on a throwaway copy: it starts a
 * second server on a free port with its own empty store in a temporary folder, sends the note there, answers it with
 * feedback.py pointed at that folder (BUNKI_FEEDBACK_DIR), then stops the server and deletes the folder. Every test
 * note's text starts with "[check]".
 *
 *   node prototypes/corridor/tools/check-prototype-layer.mjs [--site <built site folder> | --base http://127.0.0.1:18841/] [--engine webkit]
 *        [--only <name,name>] [--shots <dir>]
 *        [--server <built site folder> [--preview <folder holding serve.mjs and feedback-endpoints.mjs>]]
 */
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticHost } from '../../bunki-desktop/lib/static-host.cjs';
import { ROWS } from '../whats-new.mjs';
import { lookAgain, saidAgain } from '../../../scripts/prototype/second-try.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const SITE = arg('--site', '');
const ONLY = arg('--only', '').split(',').filter(Boolean);
const SHOTS = arg('--shots', '');
const SERVER_SITE = arg('--server', '');
const PREVIEW = resolve(arg('--preview', join(homedir(), '.dharma/bunki/PROGRAM/preview')));
const ENGINE = arg('--engine', 'chromium');
if (SHOTS) mkdirSync(resolve(SHOTS), { recursive: true });
const engines = createRequire(join(repo, 'package.json'))('playwright-core');
if (!['chromium', 'webkit'].includes(ENGINE)) { console.error('--engine is chromium or webkit'); process.exit(2); }
if (SITE && arg('--base', '')) throw new Error('Select one of --site or --base');
if (SITE && !existsSync(join(SITE, 'build-identity.json'))) throw new Error(`--site needs a built site folder: ${SITE}`);
const host = SITE ? await startStaticHost({ site: SITE, port: 0 }) : null;
const BASE = (host?.origin || arg('--base', 'http://127.0.0.1:18841/')).replace(/\/?$/, '/');
const ORIGIN = new URL(BASE).origin;
const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ENGINE === 'chromium' },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};
const results = [];
const again = []; // what was looked at once more, because the test browser gave up
let browser = await engines[ENGINE].launch({ headless: true });
const must = (ok, message) => { if (!ok) throw new Error(message); };

/** a throwaway server for the note check: the same site, the real endpoint code, its own empty store in a temp folder */
async function throwawayServer() {
  must(existsSync(join(resolve(SERVER_SITE), 'build-identity.json')), `--server needs a built site folder: ${SERVER_SITE}`);
  must(existsSync(join(PREVIEW, 'feedback-endpoints.mjs')) && existsSync(join(PREVIEW, 'serve.mjs')), `no serve.mjs and feedback-endpoints.mjs in ${PREVIEW}`);
  const port = await new Promise((done, fail) => { const probe = createServer(); probe.on('error', fail); probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)); }); });
  const folder = mkdtempSync(join(tmpdir(), 'bunki-check-feedback-'));
  const child = spawn(process.execPath, ['--import', join(PREVIEW, 'feedback-endpoints.mjs'), join(PREVIEW, 'serve.mjs'), '--root', resolve(SERVER_SITE), '--host', '127.0.0.1', '--port', String(port), '--feedback', folder], { stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 50; i += 1) {
    const up = await fetch(`${base}__feedback`).then((r) => r.ok, () => false);
    if (up) break;
    await new Promise((wait) => setTimeout(wait, 200));
  }
  const tool = (...args) => execFileSync(join(PREVIEW, '../feedback/feedback.py'), args, { encoding: 'utf8', env: { ...process.env, BUNKI_FEEDBACK_DIR: folder } });
  const stop = () => { child.kill(); rmSync(folder, { recursive: true, force: true }); };
  return { base, folder, tool, stop };
}

/** a fresh profile; `store` is the stand-in for /__feedback ('missing' = no endpoint). Only a session given its own
 * `base` (the throwaway server) lets those requests reach a server */
async function fresh(device, { store = [], dismissed = false, base = null } = {}) {
  const context = await browser.newContext({ ...DEVICES[device], locale: 'en-US', timezoneId: 'Asia/Tokyo' });
  if (dismissed) await context.addInitScript(() => { try { localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1'); } catch { /* none */ } });
  if (!base) await context.route(/\/(api\/)?__feedback$/, async (route) => {
    if (store === 'missing') return route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><title>404</title>' });
    const request = route.request();
    if (request.method() === 'POST') {
      const note = { id: `check-${store.length + 1}`, ts: new Date().toISOString(), status: 'received', reply: null, replyTs: null, ...JSON.parse(request.postData()) };
      store.unshift(note);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, id: note.id }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: store }) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  // Safari's engine names every load that a change of page cut short this way, even one from the page's own address,
  // which no access control can refuse: that is this check walking on, not the app failing
  const cutShort = (text) => /due to access control checks/.test(text) && text.includes(new URL(base || BASE).host);
  page.on('console', (m) => { if (m.type() === 'error' && !(store === 'missing' && /404/.test(m.text())) && !cutShort(m.text())) problems.push(`console: ${m.text().slice(0, 240)}`); });
  page.on('pageerror', (e) => { if (!cutShort(String(e.message || e))) problems.push(`uncaught: ${String(e.message || e).slice(0, 240)}`); });
  const touch = !!DEVICES[device].hasTouch;
  const press = (target) => (typeof target === 'string' ? page.locator(target).first() : target)[touch ? 'tap' : 'click']();
  const tapAt = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const open = async (path = '') => {
    const response = await page.goto(`${base || BASE}${path}`, { waitUntil: 'load' }).catch((error) => {
      throw new Error(`opening ${path || '/'}: ${error.message}`, { cause: error });
    });
    must(response?.ok(), `opening ${path || '/'} returned HTTP ${response?.status()}`);
    await page.waitForFunction(() => document.body.dataset.ready === '1' || document.querySelector('[data-shared-study]'), null, { timeout: 45000 });
    await page.locator('#prototype-open').waitFor();
  };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(resolve(SHOTS), `${name}-${device}.png`) }); };
  const openSheet = async (tab) => {
    await press('#prototype-open');
    await page.locator('#prototype-sheet[open]').waitFor();
    if (tab) await press(`[data-pl-tab="${tab}"]`);
  };
  return { context, page, problems, press, tapAt, open, shot, openSheet, device, touch };
}
async function check(name, device, expected, options, fn) {
  if (ONLY.length && !ONLY.includes(name)) return;
  let session = await fresh(device, options);
  const row = { check: name, device, expected, pass: false, detail: '' };
  try {
    const freshBrowser = async () => {
      await browser.close().catch(() => {});
      browser = await engines[ENGINE].launch({ headless: true });
      session = await fresh(device, options);
    };
    row.detail = String((await lookAgain(() => fn(session), freshBrowser, () => again.push(`${name} @ ${device}`))) || '');
    row.pass = session.problems.length === 0;
    if (!row.pass) row.detail += ` | FIRST ERROR: ${session.problems[0]}${session.problems.length > 1 ? ` (+${session.problems.length - 1} more)` : ''}`;
  } catch (error) {
    row.detail = `did not work: ${String(error.message || error).split('\n')[0].slice(0, 300)}`;
    if (session.problems.length) row.detail += ` | FIRST ERROR: ${session.problems[0]}`;
    if (SHOTS) await session.page.screenshot({ path: join(resolve(SHOTS), `FAILED-${name}-${device}.png`) }).catch(() => {});
  }
  await session.context.close();
  results.push(row);
  console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${name} @ ${device}: ${row.detail}`);
}
const box = (page, selector) => page.evaluate((selector) => { const r = document.querySelector(selector)?.getBoundingClientRect(); return r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; }, selector);
const overlap = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const mark = (page, selector, pseudo = '::after') => page.evaluate(([selector, pseudo]) => { const n = document.querySelector(selector); return n ? getComputedStyle(n, pseudo).content : 'absent'; }, [selector, pseudo]);

/** where each Go must land: the list says it */
// (the sky stands aside where there is no graphics card, as here: preview-gate.mjs judges that row)
const GO = Object.fromEntries(ROWS.filter((row) => !row.needs && !row.land.room && row.land.see !== '#bunki-sky').map((row) => [row.id, { there: row.land.see }]));

for (const device of ['phone', 'desktop']) {
  await check('first-open', device, 'the line shows once, the button covers neither the report entry nor the navigation', {}, async ({ page, press, open, shot }) => {
    await open('');
    await page.locator('.pl-intro').waitFor();
    const line = (await page.locator('.pl-intro-text').innerText()).trim();
    must(/prototype/i.test(line) && /new/i.test(line) && /notes/i.test(line), `the line reads "${line}"`);
    await shot('layer-first-open');
    const places = [];
    for (const path of ['', '?entry=shelf', '?read=bunki-essay-n1-city']) {
      if (path) await open(path);
      await page.waitForTimeout(700);
      const button = await box(page, '#prototype-open'), bug = await box(page, '#bunki-reports-root .br-rail'), nav = await box(page, '#primary-tabs');
      must(button && button.x >= 0 && button.y >= 0 && button.x + button.w <= DEVICES[device].viewport.width && button.y + button.h <= DEVICES[device].viewport.height, `the button is off the screen on "${path}": ${JSON.stringify(button)}`);
      must(!overlap(button, bug), `the button covers the report entry on "${path}"`);
      must(!overlap(button, nav), `the button covers the navigation on "${path}"`);
      places.push(`${Math.round(button.x)},${Math.round(button.y)}`);
    }
    await open('');
    await press('.pl-intro-ok');
    must(!(await page.locator('.pl-intro').isVisible()), 'OK did not dismiss the line');
    await open('');
    await page.waitForTimeout(600);
    must(!(await page.locator('.pl-intro').isVisible()), 'the line came back after a reload');
    return `"${line}"; the button stands at ${places.join(' / ')} (first screen / bookshelf / reader), clear of the report entry and the navigation; OK dismisses it and a reload keeps it away`;
  });

  await check('three-screens', device, 'the button opens the sheet on the first screen, in the reader and inside an open dialog', { dismissed: true }, async ({ page, press, open, openSheet, shot, touch }) => {
    const seen = [];
    await open('');
    if (touch) await openSheet(); else { await page.locator('#prototype-open').focus(); await page.keyboard.press('Enter'); await page.locator('#prototype-sheet[open]').waitFor(); }
    const voice = await page.evaluate(async () => { try { return (await (await fetch('api/voice-route.json')).json()).voice === true; } catch { return false; } });
    const wanted = ROWS.filter((row) => row.needs !== 'voice' || voice).length, listed = await page.locator('[data-pl-item]').count();
    must(listed === wanted, `the first tab lists ${listed} new things, not ${wanted}`);
    must(voice || await page.locator('.pl-not-here li').count() >= 1, 'it does not say what this address cannot do');
    await shot('layer-sheet-new');
    await page.keyboard.press('Escape');
    await page.locator('#prototype-sheet[open]').waitFor({ state: 'detached' }).catch(() => {});
    must(await page.locator('#prototype-sheet[open]').count() === 0, 'Escape did not close the sheet');
    if (!touch) must(await page.evaluate(() => document.activeElement?.id) === 'prototype-open', 'the focus did not return to the button');
    seen.push(`first screen (${touch ? 'tap' : 'Enter key'})`);
    await open('?read=bunki-essay-n1-city');
    await page.locator('.reader .tok.content').first().waitFor();
    if (await page.locator('#mini').waitFor({ timeout: 2500 }).then(() => true, () => false)) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
    await openSheet('notes');
    const about = (await page.locator('.pl-context').innerText()).trim();
    must(/view=reader/.test(about) && /bunki-essay-n1-city/.test(about), `in the reader the note would carry "${about}"`);
    await press('.pl-close');
    seen.push('reader');
    await open(`?room=search&kanji=${encodeURIComponent('間')}`);
    await press('#kanji-world-door');
    await page.locator('#kanji-world-dialog #prototype-open').waitFor();
    await openSheet('notes');
    const inDialog = (await page.locator('.pl-context').innerText()).trim();
    must(/dialog=kanji-world-dialog/.test(inDialog), `inside the practice the note would carry "${inDialog}"`);
    await shot('layer-sheet-in-dialog');
    await press('.pl-close');
    must(await page.locator('#kanji-world-dialog[open]').count() === 1, 'closing the sheet closed the practice');
    seen.push('inside the kanji practice');
    return `opened on: ${seen.join(', ')}; in the reader a note carries "${about.slice(0, 90)}"`;
  });
}

await check('go', 'desktop', 'every Go lands on its new thing', { dismissed: true }, async (session) => {
  const { page, press, open, openSheet, shot } = session;
  const reached = [];
  for (const [id, want] of Object.entries(GO)) {
    await open('');
    await openSheet();
    await press(`[data-pl-go="${id}"]`);
    await page.locator(want.there).first().waitFor({ state: want.there.includes('iframe') ? 'attached' : 'visible', timeout: 30000 });
    await page.waitForTimeout(400);
    await page.waitForFunction(() => document.body?.dataset.ready === '1');
    await shot(`layer-go-${id}`);
    reached.push(id);
    // the Wall is the whole screen until it is closed, and its own rule puts the button away (prototype-layer.css)
    if (await page.evaluate(() => document.documentElement.hasAttribute('data-poster-open'))) continue;
    // the button is still on the glass there, and clear of the report entry
    await page.locator('#prototype-open').waitFor();
    const button = await box(page, '#prototype-open'), bug = await box(page, '#bunki-reports-root .br-rail');
    must(button && button.y >= 0 && button.y + button.h <= 800 && button.x >= 0 && button.x + button.w <= 1280, `at "${id}" the button is off the screen: ${JSON.stringify(button)}`);
    must(!overlap(button, bug), `at "${id}" the button covers the report entry`);
  }
  return `${reached.length} of ${Object.keys(GO).length}: ${reached.join(', ')}`;
});

for (const device of ['phone', 'desktop']) {
  const store = [];
  const server = SERVER_SITE ? await throwawayServer() : null;
  await check('note', device, 'a note with a pointed-at element is sent, shows as Received, and a reply shows', server ? { base: server.base, dismissed: true } : { store, dismissed: true }, async ({ page, press, tapAt, open, openSheet, shot }) => {
    const text = `[check] The wording on this door is too long. (${device})`;
    await open(`?room=search&kanji=${encodeURIComponent('職')}`);
    const thing = page.locator('.lens-door').first();
    await thing.waitFor();
    await page.waitForTimeout(1200); // the page is drawn again as its own files arrive
    await thing.scrollIntoViewIfNeeded();
    await openSheet('notes');
    await page.locator('#pl-text').fill(text);
    await press('[data-pl-action="point"]');
    await page.locator('.pl-point-hint').waitFor();
    const door = await box(page, '.lens-door');
    must(door, 'the thing to point at is not on the screen');
    await tapAt(door.x + door.w / 2, door.y + door.h / 2);
    await page.locator('#prototype-sheet[open]').waitFor();
    must(!(await page.evaluate(() => document.documentElement.hasAttribute('data-lens-open'))), 'the pointed tap opened the practice: it acted on the page');
    const pointed = (await page.locator('.pl-target').innerText()).replace(/\s+/g, ' ').trim();
    must(/Parts and practice/.test(pointed), `the note points at "${pointed}"`);
    must(await page.locator('#pl-text').inputValue() === text, 'the text was lost while pointing');
    await shot('layer-note-pointed');
    await press('[data-pl-action="send"]');
    const row = page.locator('.pl-note-row', { hasText: text }).first();
    await row.waitFor();
    must(await row.locator('.pl-status').getAttribute('data-pl-status') === 'received', 'the new note is not "received"');
    must(await page.locator('#pl-text').inputValue() === '', 'the box kept the sent text');
    const id = await row.getAttribute('data-pl-note');
    const sent = server ? JSON.parse(server.tool('list', '--json')).items.find((item) => item.id === id) : store[0];
    must(sent && sent.text === text, 'the store does not hold the note');
    must(/page=kanji:職/.test(sent.route) && /view=search/.test(sent.route), `route: ${sent.route}`);
    must(/^職 · /.test(sent.heading), `heading: "${sent.heading}"`);
    must(/^[a-f0-9]{40}$/.test(sent.build), `build: ${sent.build}`);
    must(sent.viewport.w === DEVICES[device].viewport.width && sent.viewport.h === DEVICES[device].viewport.height, `viewport: ${JSON.stringify(sent.viewport)}`);
    must(sent.target && /lens-door/.test(sent.target.path) && /Parts and practice/.test(sent.target.text) && sent.target.rect.w > 0, `target: ${JSON.stringify(sent.target)}`);
    must(sent.lang === 'en', `lang: ${sent.lang}`);
    const reply = 'Shortened on the next build.';
    if (server) server.tool('reply', id, 'working', reply);
    else Object.assign(store[0], { status: 'working', reply, replyTs: new Date().toISOString() });
    // the list refreshes every 15 s while the sheet is open
    await row.locator('.pl-reply').waitFor({ timeout: 20000 });
    must(await row.locator('.pl-status').getAttribute('data-pl-status') === 'working', 'the status did not follow the store');
    const shown = (await row.locator('.pl-reply').innerText()).replace(/\s+/g, ' ').trim();
    must(shown.includes(reply), `the reply reads "${shown}"`);
    await shot('layer-note-reply');
    return `pointed at "${sent.target.text.slice(0, 40)}" (${sent.target.path}) without opening it; sent with heading "${sent.heading}", ${sent.route.split(' address=')[0]}, ${sent.viewport.w}×${sent.viewport.h}, build ${sent.build.slice(0, 9)}; listed as Received; the reply "${reply}" showed within the 15 s refresh; ${server ? `throwaway server ${server.base} with its own store ${server.folder}, stopped and deleted afterwards` : 'stand-in store inside the browser'}`;
  });
  server?.stop();
}

await check('no-endpoint', 'phone', 'with no /__feedback the box says so and keeps the text', { store: 'missing', dismissed: true }, async ({ page, press, open, openSheet }) => {
  await open('');
  await openSheet('notes');
  const only = page.locator('[data-pl-notice="missing"]');
  await only.waitFor();
  const says = (await only.innerText()).trim();
  must(/Copy note/.test(says), `the box says "${says}"`);
  must(!(await page.locator('[data-pl-action="send"]').count()) && (await page.locator('[data-pl-action="copy"]').count()), 'there is a Send that cannot send, or no Copy');
  await page.locator('#pl-text').fill('Kept for later.');
  await press('.pl-close');
  await open('?entry=shelf');
  await openSheet('notes');
  must(await page.locator('#pl-text').inputValue() === 'Kept for later.', 'the text was not kept');
  return `"${says}"; Copy note stands in Send's place; the text is still there after a reload`;
});

await check('japanese', 'phone', 'in the Japanese interface the mark reads 新', {}, async ({ page, open, openSheet }) => {
  await open(`?ui=ja&room=search&kanji=${encodeURIComponent('間')}`);
  await page.locator('#kanji-world-door').waitFor();
  const line = (await page.locator('.pl-intro-text').innerText()).trim();
  must(/試作版/.test(line), `the line reads "${line}"`);
  await openSheet();
  const tabs = await page.locator('.pl-nav button').allInnerTexts();
  must(tabs.join('|') === 'この版の新しいもの|気になるところを書く', `the tabs read ${tabs.join(' | ')}`);
  const content = (await page.locator('.pl-new').first().innerText()).trim();
  must(content === '新', `the mark reads ${content}`);
  return `mark ${content}; line "${line.slice(0, 40)}…"; tabs ${tabs.join(' / ')}`;
});

await browser.close();
await host?.close();
const failed = results.filter((row) => !row.pass);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed. ${BASE} (${ENGINE}${SERVER_SITE ? ', notes on a throwaway server' : ''}; the served store is never asked or written)`);
if (again.length) console.log(saidAgain(again));
process.exit(failed.length ? 1 : 0);
