/** The re-check of package L1's fix round 2 (head e91fdbb5d, 2026-11-12): variations of F3 and F4 the round's own checks
 * do not run. John: "when i hit play, the only thing that should stop that is hitting the pause button itself." The
 * round's rulings: the lock screen keeps the article, paused, with its play for as long as the bar offers play, and a
 * take-up that fails before it sounds changes nothing about that; the line tells the cause; a recording started from
 * outside while his read is paused is paused again at once (L1-6).
 *
 * Muted and headless, loopback only, against a built site and the repository's silent stand-in voice server. Every
 * media element is muted and its volume 0 before it plays; Chromium also runs with --mute-audio. A hidden page is the
 * builder's STAND-IN for a locked screen (document.hidden overridden, visibilitychange sent).
 *
 *   node prototypes/corridor/tools/review-pocket/fx2-review.mjs --site <built site> [--engine webkit|chromium]
 *        [--width 390] [--port 19602] [--only lock-chain,...]
 *
 *  lock-chain        hidden (timers running), a clip the server never sends in time: the read ends "voice server busy".
 *                    Three lock-screen plays inside the 15 s wait: each asks nothing, the line stays "voice server busy",
 *                    the lock screen keeps the article, paused. After the wait its play asks that sentence once and the
 *                    read goes on from it.
 *  slow-then-offline (a characterisation) the same end, then the network gone (offline) and the lock screen's play inside
 *                    the wait: the lock screen keeps the article; the line is reported.
 *  rec-outside-twice the recorded article (Chromium): paused from outside, then started from outside twice: paused again each
 *                    time; then the lock screen's play sounds that sentence again and the bar says playing.
 *  rec-old-element   the recorded article while it reads its second recording: the first recording's element started from
 *                    outside is paused at once, and the read goes on (the current recording still playing).
 *  rec-pause-instant the recorded article: the bar's pause pressed while the next recording is still loading (the file held
 *                    3 s): the read is paused at that sentence (not ended), and the bar's play then sounds it.
 *
 * The recorded cases need an engine that sounds the recording's AAC (.m4a): otherwise they report themselves not run.
 *
 * Exit code 0 when every case passes, 1 otherwise. One JSON line per case on stdout. */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { startFakeVoiceServer } from '../fake-voice-server.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const SITE = arg('--site', '');
const ENGINE = arg('--engine', 'webkit');
const WIDTH = Number(arg('--width', '390'));
const PORT = Number(arg('--port', '19602'));
const ONLY = new Set(String(arg('--only', 'lock-chain,slow-then-offline,rec-outside-twice,rec-old-element,rec-pause-instant')).split(',').filter(Boolean));
if (!SITE) { console.error('usage: fx2-review.mjs --site <built site>'); process.exit(2); }
const RECORDED = 'jawiki:5294446';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.m4a': 'audio/mp4', '.wasm': 'application/wasm', '.gz': 'application/gzip' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(SITE, path.endsWith('/') ? `${path}index.html` : path);
  try { if (statSync(file).isDirectory()) file = join(file, 'index.html'); statSync(file); } catch { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
const ORIGIN = `http://127.0.0.1:${PORT}`;
let clipSeconds = 0.4;
let holdNth = 0, holdFor = 0;
const fake = await startFakeVoiceServer({ origins: [ORIGIN], port: PORT + 1, missesPerMinute: 10000, capCents: 1_000_000, dayCents: 1_000_000,
  clipSeconds: () => clipSeconds, holdMs: (_text, n) => (n === holdNth ? holdFor : 0) });

const phone = WIDTH < 700;
const browser = await (ENGINE === 'webkit' ? webkit : chromium).launch({ headless: true, ...(ENGINE === 'chromium' ? { args: ['--mute-audio'] } : {}) });
const results = [];
const report = (name, problems, detail) => {
  results.push({ name, pass: !problems.length });
  console.log(JSON.stringify({ case: name, engine: ENGINE, width: WIDTH, pass: !problems.length, problems, detail }));
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function probe() {
  const P = (window.__review = { plays: [], asked: [], lit: [], frozen: false, held: [], errors: [], refusedNew: 0 });
  try {
    const proto = HTMLMediaElement.prototype, play = proto.play;
    proto.play = function () {
      this.muted = true; this.volume = 0;
      // a new start of an element other than the seam's (the recorded article's own clip) refused, as a locked phone may
      if (P.refuseNew && !this.hasAttribute('data-speak-audio')) {
        const name = P.refuseNew;
        P.refuseNew = null;
        P.refusedNew += 1;
        return Promise.reject(new DOMException('refused by the review', name));
      }
      P.plays.push({ at: performance.now(), speak: this.hasAttribute('data-speak-audio'), loop: !!this.loop, hidden: document.hidden, src: String(this.src).slice(-40) });
      if (!this.hasAttribute('data-speak-audio')) { P.recEls = (P.recEls || []).filter((x) => x !== this).concat(this).slice(-3); }
      return play.call(this);
    };
    if (window.speechSynthesis) { const sp = Object.getPrototypeOf(window.speechSynthesis); sp.speak = function () {}; sp.cancel = function () {}; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { const connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (dest, ...rest) { if (dest instanceof AudioDestinationNode) { const gain = this.context.createGain(); gain.gain.value = 0; connect.call(this, gain); return connect.call(gain, dest, ...rest); } return connect.call(this, dest, ...rest); }; }
  } catch (error) { P.errors.push(String(error)); }
  const send = window.fetch;
  window.fetch = function (input, init) {
    try {
      const url = new URL(String(input?.url || input), location.href);
      if (url.pathname === '/v1/audio/speak' && String(init?.method || input?.method || '').toUpperCase() === 'POST') {
        const body = JSON.parse(String(init?.body || '{}'));
        P.asked.push({ at: performance.now(), text: body.segments?.[0]?.text || '', key: body.voiceKey || '', lit: P.lit.length, hidden: document.hidden });
      }
    } catch { /* not a speak request */ }
    return send.apply(this, arguments);
  };
  const look = () => {
    const toks = document.querySelectorAll('#reader .tok[data-speaking]');
    if (!toks.length) { const last = P.lit[P.lit.length - 1]; if (last && !last.over) last.over = true; return; }
    const first = Number(toks[0].dataset.index), last = Number(toks[toks.length - 1].dataset.index);
    const before = P.lit[P.lit.length - 1];
    if (before && before.first === first && !before.over) return;
    P.lit.push({ first, last, at: performance.now(), bar: document.querySelector('.listen-row')?.dataset.voiceState || '', hidden: document.hidden });
  };
  new MutationObserver(look).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-speaking'] });
  const st = window.setTimeout, si = window.setInterval, raf = window.requestAnimationFrame, ct = window.clearTimeout, caf = window.cancelAnimationFrame;
  const live = new Map();
  window.setTimeout = function (fn, ms, ...args) {
    if (typeof fn !== 'function') return st.call(window, fn, ms, ...args);
    const entry = { fn, args, done: false };
    const id = st.call(window, () => { if (entry.done) return; if (P.frozen) { P.held.push(entry); return; } entry.done = true; live.delete(id); fn.apply(window, args); }, ms);
    live.set(id, entry);
    return id;
  };
  window.clearTimeout = function (id) { const entry = live.get(id); if (entry) { entry.done = true; live.delete(id); } return ct.call(window, id); };
  window.setInterval = function (fn, ms, ...args) { if (typeof fn !== 'function') return si.call(window, fn, ms, ...args); return si.call(window, () => { if (!P.frozen) fn.apply(window, args); }, ms); };
  window.requestAnimationFrame = function (fn) {
    const entry = { fn, raf: true, done: false };
    const id = raf.call(window, (t) => { if (entry.done) return; if (P.frozen) { P.held.push(entry); return; } entry.done = true; live.delete(`f${id}`); fn(t); });
    live.set(`f${id}`, entry);
    return id;
  };
  window.cancelAnimationFrame = function (id) { const entry = live.get(`f${id}`); if (entry) { entry.done = true; live.delete(`f${id}`); } return caf.call(window, id); };
  P.setHidden = (hidden, freeze = true) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
    if (hidden) P.frozen = !!freeze;
    else {
      P.frozen = false;
      for (const entry of P.held.splice(0)) if (!entry.done) { entry.done = true; try { if (entry.raf) entry.fn(performance.now()); else entry.fn.apply(window, entry.args); } catch (error) { P.errors.push(String(error)); } }
    }
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const M = (P.media = { metadata: [], states: [], handlers: {}, current: null, state: 'none' });
  const session = {
    set metadata(m) { M.current = m; M.metadata.push(m ? { title: m.title, artist: m.artist } : null); },
    get metadata() { return M.current; },
    set playbackState(v) { M.state = v; M.states.push(v); },
    get playbackState() { return M.state; },
    setActionHandler(action, fn) { M.handlers[action] = fn; },
    setPositionState() {},
  };
  Object.defineProperty(Navigator.prototype, 'mediaSession', { configurable: true, get: () => session });
  window.MediaMetadata = class { constructor(init = {}) { Object.assign(this, init); } };
}

async function freshPage() {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: phone ? 844 : 1117 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone,
    locale: 'en-US', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' });
  await context.addInitScript(probe);
  const offMachine = [];
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (['http:', 'https:'].includes(u.protocol) && !['127.0.0.1', 'localhost'].includes(u.hostname)) { offMachine.push(u.hostname); return route.abort(); }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
  const press = (target) => (typeof target === 'string' ? page.locator(target).first() : target)[phone ? 'tap' : 'click']();
  const ready = async () => {
    await page.goto(`${ORIGIN}/?ui=bi`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 45000 });
    const ok = page.locator('button', { hasText: /^(OK|はい|閉じる|わかった)$/ }).first();
    if (await ok.isVisible().catch(() => false)) { await ok.click().catch(() => {}); await wait(300); }
  };
  await ready();
  await press('#home-review').catch(() => {});
  await page.locator('#tab-me').waitFor();
  await press('#tab-me'); await wait(1000);
  await page.locator('#me-settings').scrollIntoViewIfNeeded(); await press('#me-settings'); await wait(800);
  await page.locator('#voice-pair-learner').scrollIntoViewIfNeeded();
  await page.locator('#voice-pair-learner').fill(`Bunki voice code: ${fake.issue({ learner: 'test-learner' })} (10 minutes) · learner: test-learner · server: ${fake.origin}`);
  await press('#voice-pair-submit');
  await page.waitForFunction(() => document.getElementById('settings-voice-server')?.dataset.paired === 'true', null, { timeout: 15000 });
  await page.evaluate(async () => { const m = await import('/corridor.js'); m.setWordPref(m.WORD_VOICE_KEY, 'wordVoice', m.WORD_VOICE, 'off'); });
  return { context, page, press, ready, errors, offMachine, close: () => context.close().catch(() => {}) };
}

/** An article from the shelf (the first, or `id`), its first-open word box put away; with `start` the read started. */
async function openArticle(s, { id = null, start = true } = {}) {
  const { page, press } = s;
  await s.ready();
  await press('#ginga-symbol'); await press('.bubble-shelf');
  await page.locator('.shelf-open').first().waitFor();
  const door = id ? page.locator(`[data-passage="${id}"]:not([data-recommendation]) .shelf-open`).first() : page.locator('.shelf-open').first();
  await door.scrollIntoViewIfNeeded();
  await press(door);
  await page.locator('.reader .tok.content').first().waitFor();
  await wait(1500);
  for (let i = 0; i < 3 && (await page.locator('#mini').isVisible().catch(() => false)); i += 1) { await page.keyboard.press('Escape'); await wait(500); }
  if (!start) return;
  if (!(await page.locator('#listen-toggle').isVisible().catch(() => false))) await press('#listen-open');
  await page.locator('#listen-toggle').waitFor();
  await press('#listen-toggle');
  await until(s, (v) => v.lit >= 1, 20000);
}

const look = (page) => page.evaluate(() => {
  const P = window.__review;
  const toks = [...document.querySelectorAll('#reader .tok[data-speaking]')];
  const a = document.querySelector('audio[data-speak-audio]');
  const row = document.querySelector('.listen-row');
  const others = [...document.querySelectorAll('audio')].filter((x) => !x.hasAttribute('data-speak-audio'));
  return {
    first: toks.length ? Number(toks[0].dataset.index) : -1, bar: row?.dataset.voiceState || '', silent: row?.dataset.voiceSilent || '',
    note: document.getElementById('listen-note')?.textContent?.trim() || '',
    audio: a ? { paused: a.paused, ended: a.ended, loop: a.loop, t: Math.round(a.currentTime * 100) / 100 } : null,
    lit: P.lit.length, litFirst: P.lit.at(-1)?.first ?? -1, asked: P.asked.length, plays: P.plays.length, hidden: document.hidden,
    media: { state: P.media.state, title: P.media.current?.title ?? null },
    mini: !!document.querySelector('#mini-voice.is-speaking'), others: others.length,
  };
});
async function until(s, test, ms = 15000) {
  const start = Date.now();
  let view = await look(s.page);
  while (!test(view) && Date.now() - start < ms) { await wait(100); view = await look(s.page); }
  return view;
}
const hide = (s, hidden, freeze = true) => s.page.evaluate(([hidden, freeze]) => window.__review.setHidden(hidden, freeze), [hidden, freeze]);
const callMedia = (s, action) => s.page.evaluate((action) => window.__review.media.handlers[action]?.(), action);
const recOf = (page) => page.evaluate(() => ({ lit: window.__review.lit, asked: window.__review.asked, plays: window.__review.plays, held: window.__review.held.length, errors: window.__review.errors }));
const lastToken = (page) => page.evaluate(() => {
  const toks = [...document.querySelectorAll('#reader .tok[data-index]')].filter((t) => t.dataset.readerAnnotation !== 'true' && t.textContent.trim());
  return toks.length ? Number(toks[toks.length - 1].dataset.index) : -1;
});
const title = (page) => page.evaluate(() => document.querySelector('h1.view-title')?.textContent?.trim() || '');
/** Whether the recorded article's own element is sounding (its time has moved), within `ms`. */
async function recordingSounds(s, ms = 8000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await s.page.evaluate(() => [...document.querySelectorAll('audio')].concat(window.__review.recEls || []).some((a) => !a.hasAttribute('data-speak-audio') && !a.paused && a.currentTime > 0.1))) return true;
    await wait(150);
  }
  return false;
}
const notRun = (name, why) => { console.log(JSON.stringify({ case: name, engine: ENGINE, width: WIDTH, pass: null, problems: [], detail: `not run: ${why}` })); };

const CASES = {
  async 'lock-chain'() {
    clipSeconds = 0.4;
    const s = await freshPage();
    const problems = [];
    let detail = '';
    try {
      const from = fake.speaks().length;
      holdNth = from + 5; holdFor = 45000;
      await openArticle(s);
      const name = await title(s.page);
      await hide(s, true, false);
      const ended = await until(s, (x) => x.bar === 'idle', 32000);
      const endedAt = Date.now();
      // the sentence it could not get: the request the stand-in held back
      const lost = fake.speaks().find((r) => r.nth === holdNth)?.text || '';
      if (ended.bar !== 'idle' || ended.media.state !== 'paused') problems.push(`the case did not reach its point: bar ${ended.bar} (${ended.silent}), lock screen ${JSON.stringify(ended.media)}`);
      const asked0 = fake.speaks().length;
      const presses = [];
      for (let i = 0; i < 3; i += 1) {
        await callMedia(s, 'play');
        await wait(1500);
        const v = await look(s.page);
        presses.push({ bar: v.bar, silent: v.silent, note: v.note, media: v.media });
        if (v.media.state !== 'paused' || v.media.title !== name) problems.push(`press ${i + 1} inside the wait: the lock screen shows ${JSON.stringify(v.media)}`);
        if (v.silent !== 'voice-timeout' || !/busy|混雑/u.test(v.note)) problems.push(`press ${i + 1} inside the wait: the line is ${v.silent} "${v.note}", not the slow server's`);
      }
      const askedInWait = fake.speaks().length - asked0;
      if (askedInWait) problems.push(`${askedInWait} request(s) went to the server inside the 15 s wait`);
      await wait(Math.max(0, 16500 - (Date.now() - endedAt)));
      const before = fake.speaks().length;
      await callMedia(s, 'play');
      const on = await until(s, (x) => x.lit >= ended.lit + 2, 15000);
      const after = fake.speaks().slice(before);
      const lostAsked = after.filter((r) => r.text === lost).length;
      if (on.lit < ended.lit + 2) problems.push(`after the wait the lock screen's play did not take the read on: bar ${on.bar} (${on.silent}), lit ${on.lit}`);
      if (after[0]?.text !== lost || lostAsked !== 1) problems.push(`after the wait the first sentence asked is "${String(after[0]?.text || '').slice(0, 12)}" and the lost one "${lost.slice(0, 12)}" was asked ${lostAsked} time(s)`);
      await hide(s, false);
      detail = `ended ${ended.silent} "${ended.note}", lock screen ${ended.media.state}; three presses inside the wait: ${JSON.stringify(presses.map((p) => `${p.silent}/${p.media.state}`))}, ${askedInWait} asked; after the wait: the lost sentence asked ${lostAsked} time(s), first asked "${String(after[0]?.text || '').slice(0, 10)}", lit ${on.lit}`;
    } catch (error) { problems.push(`the case broke: ${String(error.message).split('\n')[0].slice(0, 200)}`); }
    holdNth = 0; holdFor = 0;
    if (s.errors.length) problems.push(`page errors: ${s.errors.join(' | ')}`);
    report('lock-chain', problems, detail);
    await s.close();
  },

  async 'slow-then-offline'() {
    clipSeconds = 0.4;
    const s = await freshPage();
    const problems = [];
    let detail = '';
    try {
      const from = fake.speaks().length;
      holdNth = from + 5; holdFor = 45000;
      await openArticle(s);
      const name = await title(s.page);
      await hide(s, true, false);
      const ended = await until(s, (x) => x.bar === 'idle', 32000);
      await s.context.setOffline(true);
      await callMedia(s, 'play');
      await wait(1500);
      const v = await look(s.page);
      if (v.media.state !== 'paused' || v.media.title !== name) problems.push(`offline inside the wait, the lock screen's play: the lock screen shows ${JSON.stringify(v.media)}`);
      if (!v.silent) problems.push('offline inside the wait, the lock screen\'s play: the bar gives no reason');
      await s.context.setOffline(false);
      await hide(s, false);
      detail = `ended ${ended.silent}; offline, the lock screen's play inside the wait: bar ${v.bar}, line ${v.silent} "${v.note}", lock screen ${JSON.stringify(v.media)}`;
    } catch (error) { problems.push(`the case broke: ${String(error.message).split('\n')[0].slice(0, 200)}`); }
    holdNth = 0; holdFor = 0;
    if (s.errors.length) problems.push(`page errors: ${s.errors.join(' | ')}`);
    report('slow-then-offline', problems, detail);
    await s.close();
  },

  async 'rec-outside-twice'() {
    const s = await freshPage();
    const problems = [];
    let detail = '';
    try {
      await openArticle(s, { id: RECORDED });
      const name = await title(s.page);
      if (!(await recordingSounds(s))) { notRun('rec-outside-twice', 'this engine does not sound the first recording'); await s.close(); return; }
      await wait(600);
      await s.page.evaluate(() => window.__review.recEls.at(-1).pause());
      let v = await until(s, (x) => x.bar === 'paused', 3000);
      const at = v.litFirst;
      const el = () => s.page.evaluate(() => { const a = window.__review.recEls.at(-1); return { t: Math.round(a.currentTime * 100) / 100, paused: a.paused }; });
      const t0 = await el();
      const starts = [];
      for (let i = 0; i < 2; i += 1) {
        await s.page.evaluate(() => window.__review.recEls.at(-1).play().catch(() => {}));
        await wait(1000);
        starts.push(await el());
      }
      if (starts.some((x) => !x.paused) || starts.at(-1).t - t0.t > 0.4) problems.push(`started from outside twice while paused: ${JSON.stringify(starts)} (paused at ${t0.t} s)`);
      v = await look(s.page);
      if (v.bar !== 'paused' || v.media.state !== 'paused' || v.media.title !== name) problems.push(`after two starts from outside: bar ${v.bar}, lock screen ${JSON.stringify(v.media)}`);
      const els = await s.page.evaluate(() => window.__review.recEls.length);
      await callMedia(s, 'play');
      await wait(1500);
      const on = await s.page.evaluate(() => { const a = window.__review.recEls.at(-1); return { t: Math.round(a.currentTime * 100) / 100, paused: a.paused, src: String(a.src).slice(-24) }; });
      v = await look(s.page);
      if (v.bar !== 'playing' || on.paused || on.t <= 0.1 || v.litFirst !== at) problems.push(`his play after that: bar ${v.bar}, recording ${JSON.stringify(on)}, lit word ${v.litFirst} (paused at ${at})`);
      detail = `paused at word ${at} (${t0.t} s); two starts from outside: ${JSON.stringify(starts)}; the lock screen's play: bar ${v.bar}, recording ${JSON.stringify(on)} (elements before ${els})`;
    } catch (error) { problems.push(`the case broke: ${String(error.message).split('\n')[0].slice(0, 200)}`); }
    if (s.errors.length) problems.push(`page errors: ${s.errors.join(' | ')}`);
    report('rec-outside-twice', problems, detail);
    await s.close();
  },

  async 'rec-old-element'() {
    const s = await freshPage();
    const problems = [];
    let detail = '';
    try {
      await openArticle(s, { id: RECORDED });
      if (!(await recordingSounds(s))) { notRun('rec-old-element', 'this engine does not sound the first recording'); await s.close(); return; }
      await until(s, (x) => x.lit >= 2, 60000);
      await wait(800);
      const state = await s.page.evaluate(async () => {
        const els = window.__review.recEls;
        const old = els.at(-2), cur = els.at(-1);
        await old.play().catch(() => {});
        await new Promise((r) => setTimeout(r, 800));
        return { old: { paused: old.paused, t: Math.round(old.currentTime * 100) / 100 }, cur: { paused: cur.paused, t: Math.round(cur.currentTime * 100) / 100 }, n: els.length };
      });
      const v = await look(s.page);
      if (!state.old.paused) problems.push(`the first recording, started from outside while the read is on its second, plays on (${JSON.stringify(state.old)}): two sounds at once`);
      if (state.cur.paused || v.bar !== 'playing') problems.push(`the read did not go on: current ${JSON.stringify(state.cur)}, bar ${v.bar}`);
      detail = `old ${JSON.stringify(state.old)}, current ${JSON.stringify(state.cur)}, bar ${v.bar}`;
    } catch (error) { problems.push(`the case broke: ${String(error.message).split('\n')[0].slice(0, 200)}`); }
    if (s.errors.length) problems.push(`page errors: ${s.errors.join(' | ')}`);
    report('rec-old-element', problems, detail);
    await s.close();
  },

  async 'rec-pause-instant'() {
    const s = await freshPage();
    const problems = [];
    let detail = '';
    try {
      await s.context.route('**/jawiki_5294446-002.m4a', async (route) => { await wait(3000); await route.continue().catch(() => {}); });
      await openArticle(s, { id: RECORDED });
      if (!(await recordingSounds(s))) { notRun('rec-pause-instant', 'this engine does not sound the first recording'); await s.close(); return; }
      const started = await (async () => { const t = Date.now(); while (Date.now() - t < 90000) { if (await s.page.evaluate(() => window.__review.plays.some((p) => /-002\.m4a$/u.test(p.src)))) return true; await wait(100); } return false; })();
      if (!started) throw new Error('the third recording was never started');
      await wait(400);
      const loading = await s.page.evaluate(() => { const a = window.__review.recEls.at(-1); return { t: a.currentTime, paused: a.paused, ready: a.readyState }; });
      await s.press('#listen-toggle');
      await wait(3500);
      let v = await look(s.page);
      const at = v.litFirst;
      if (v.bar !== 'paused') problems.push(`the bar's pause while the recording was loading: the bar says ${v.bar}${v.silent ? ` (${v.silent}: "${v.note}")` : ''}`);
      const still = await s.page.evaluate(() => { const a = window.__review.recEls.at(-1); return { t: Math.round(a.currentTime * 100) / 100, paused: a.paused }; });
      if (!still.paused) problems.push(`after the bar's pause the recording sounds once it has loaded: ${JSON.stringify(still)}`);
      await s.press('#listen-toggle');
      await wait(2000);
      v = await look(s.page);
      const on = await s.page.evaluate(() => { const a = window.__review.recEls.at(-1); return { t: Math.round(a.currentTime * 100) / 100, paused: a.paused, src: String(a.src).slice(-12) }; });
      if (v.bar !== 'playing' || on.paused || !/-002\.m4a$/u.test(on.src)) problems.push(`the bar's play after that: bar ${v.bar}, recording ${JSON.stringify(on)}`);
      detail = `pressed while loading ${JSON.stringify(loading)}; then bar ${v.bar}, lit word ${at}, held element ${JSON.stringify(still)}; play: ${JSON.stringify(on)}`;
    } catch (error) { problems.push(`the case broke: ${String(error.message).split('\n')[0].slice(0, 200)}`); }
    if (s.errors.length) problems.push(`page errors: ${s.errors.join(' | ')}`);
    report('rec-pause-instant', problems, detail);
    await s.close();
  },
};

for (const [name, run] of Object.entries(CASES)) if (ONLY.has(name)) await run();
await browser.close();
await fake.close();
await new Promise((resolve) => server.close(resolve));
const failed = results.filter((r) => !r.pass).length;
console.log(`${results.length - failed} of ${results.length} pass (${ENGINE}-${WIDTH})`);
process.exit(failed ? 1 : 0);
