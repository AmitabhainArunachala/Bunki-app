#!/usr/bin/env node
/** The hand's law on the sky's seventh engine (sky/star7/sky.js), measured in a muted, driven browser.
 *
 *   node prototypes/corridor/tools/sky7-hand-probe.mjs <base url> [--shots <dir>] [--size 1440x900]
 *
 * The page is opened as <base>/?sky=1&skydir=star7. A trackpad pinch reaches a page as wheel steps with ctrlKey whose
 * deltaY sums to -100 * ln(spread): fingers spread to twice their distance send -69.3 in all, and the law answers 2.000.
 * What is measured is where things are DRAWN, in every frame of a gesture and for 2.4 s after it:
 *   in depth   a pinch of twice the spread makes the held kanji 2.000 times larger and leaves it in place; a farther kanji
 *              grows less; two fingers carry the held kanji exactly; a swing leaves it in place; afterwards only the
 *              sky's own float moves it; the flight goes on into the kanji
 *   flat       the whole sheet grows 2.000 times, near and far neighbours alike, and nothing moves after the hand stops
 *   the wall   the same, on both walls
 *   the door   a second tap on a chosen kanji opens its page through the app's own door
 * It prints one line per measure, "ok" or "FAIL", and ends with exit 1 when any failed. It is the lead's instrument, not
 * a check of the repository; it makes no sound (--mute-audio, and the engine has none). A real hand is not measured here. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const args = process.argv.slice(2), base = (args[0] || '').replace(/\/$/, ''), one = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
if (!base) { console.error('usage: sky7-hand-probe.mjs <base url> [--shots dir] [--size WxH]'); process.exit(2); }
const shots = one('--shots', ''), [VW, VH] = one('--size', '1440x900').split('x').map(Number); if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, locale: 'en-US', serviceWorkers: 'block' })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 240)));
await page.goto(`${base}/?sky=1&skydir=star7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__SKY__ && window.__SKY__.probe && window.__SKY__.probe.ready, null, { timeout: 30000 });
await page.waitForTimeout(1200); try { await page.getByRole('button', { name: 'OK', exact: true }).click({ timeout: 600 }); } catch { /* no first-visit note */ }
await page.waitForTimeout(600);
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
let failed = 0; const fx = (v, n = 3) => (v == null ? '-' : (+v).toFixed(n));
const row = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };
const settle = async (mode) => { await page.evaluate((m) => { const p = window.__SKY__.probe; if (p.mode !== m) p.go(m); else p.home(); }, mode); await page.waitForFunction(() => !window.__SKY__.probe.trans, null, { timeout: 8000 }); await page.waitForTimeout(1000); };

/* a stream of wheel steps on the canvas, one a frame; `read` answers what is drawn; frames go on for `rest` more */
const gesture = (spec) => page.evaluate((sp) => new Promise((done) => {
  const sky = window.__SKY__, p = sky.probe, cv = sky.canvas, box = cv.getBoundingClientRect(), deep = p.mode === 'deep', flat = p.mode === 'flat';
  const where = (d) => (deep ? (() => { const o = p.at(d); return [o.px, o.py, o.k, o.pz]; })() : flat ? [p.sx(d.fx), p.sy(d.fy), p.view.k, 0] : [p.sx(d[0]), p.sy(d[1]), p.view.k, 0]);
  let pick;
  if (deep || flat) { const seen = p.stars.map((d) => ({ d, w: where(d) })).filter((q) => q.w[2] && q.w[0] > 220 && q.w[0] < box.width - 260 && q.w[1] > 150 && q.w[1] < box.height - 220 && (!deep || q.d.size * 0.9 * q.w[2] > 5));
    const a = seen.reduce((m, q) => (Math.hypot(q.w[0] - box.width * sp.fx, q.w[1] - box.height * sp.fy) < Math.hypot(m.w[0] - box.width * sp.fx, m.w[1] - box.height * sp.fy) ? q : m));
    const others = seen.filter((q) => q !== a).sort((u, v) => Math.hypot(u.w[0] - a.w[0], u.w[1] - a.w[1]) - Math.hypot(v.w[0] - a.w[0], v.w[1] - a.w[1]));
    pick = { a: a.d, near: others[0] && others[0].d, far: deep ? (p.stars.map((d) => ({ d, w: where(d) })).filter((q) => q.w[2] && q.w[0] > 0 && q.w[0] < box.width && q.w[1] > 0 && q.w[1] < box.height && q.w[3] > a.w[3] * 1.3).sort((u, v) => v.w[3] - u.w[3])[0] || {}).d : others[Math.min(others.length - 1, 250)] && others[Math.min(others.length - 1, 250)].d, ch: a.d.ch }; }
  else { const c = [Math.round(p.view.x + 6), Math.round(p.view.y - 4)]; pick = { a: [c[0] + 0.5, c[1] + 0.5], near: [c[0] + 1.5, c[1] + 0.5], far: [c[0] - 14.5, c[1] + 9.5], ch: 'a cell' }; }
  const w0 = where(pick.a), n0 = pick.near && where(pick.near), f0 = pick.far && where(pick.far), dist = (q, w) => Math.hypot(q[0] - w[0], q[1] - w[1]);
  let f = 0, worst = 0, end = null; const gaps = []; let last = 0;
  const tick = (t) => { if (last) gaps.push(t - last); last = t;
    if (f >= 1 && f <= sp.n) cv.dispatchEvent(new WheelEvent('wheel', { deltaX: sp.dx || 0, deltaY: sp.dy || 0, deltaMode: 0, ctrlKey: !!sp.ctrl, altKey: !!sp.alt, clientX: box.left + Math.round(w0[0]), clientY: box.top + Math.round(w0[1]), bubbles: true, cancelable: true }));
    const w = where(pick.a); if (f <= sp.n + 2) worst = Math.max(worst, dist(w, w0)); if (f === sp.n + 2) end = w;
    f += 1; if (f < sp.n + sp.rest) requestAnimationFrame(tick);
    else { const w2 = where(pick.a), n2 = pick.near && where(pick.near), f2 = pick.far && where(pick.far); gaps.sort((x, y) => x - y);
      done({ ch: pick.ch, grow: end[2] / w0[2], growRest: w2[2] / w0[2], moved: [end[0] - w0[0], end[1] - w0[1]], worst, after: dist(w2, end), k: w2[2], near: n2 && (deep ? n2[2] / n0[2] : dist(n2, w2) / dist(n0, w0)), far: f2 && (deep ? f2[2] / f0[2] : dist(f2, w2) / dist(f0, w0)), size: deep || flat ? pick.a.size * 0.9 * w2[2] : w2[2], med: gaps[Math.floor(gaps.length / 2)], p95: gaps[Math.floor(gaps.length * 0.95)] }); } };
  requestAnimationFrame(tick);
}), spec);
const PINCH = { n: 24, dy: -69.3147 / 24, ctrl: true, rest: 150, fx: 0.58, fy: 0.45 };

/* ---------------------------------------------------------------- in depth */
await shot('deep-arrive');
{ const r = await gesture(PINCH);
  row(Math.abs(r.grow - 2) < 0.002 && Math.abs(r.growRest - 2) < 0.002, `depth: a pinch of twice the spread makes the held kanji ${r.ch} x ${fx(r.grow)} larger at the end and x ${fx(r.growRest)} at rest (law 2.000)`);
  row(r.worst < 0.5, `depth: while pinched it strays ${fx(r.worst, 2)} px from where it was held (under 0.5)`);
  row(r.far == null || r.far < r.grow - 0.05, `depth: a farther kanji grows x ${fx(r.far, 2)} in the same pinch (less than the held one: size comes from distance)`);
  row(r.after <= 5.2, `depth: in the 2.4 s after the hand stops it moves ${fx(r.after, 2)} px, the sky's own float (a circle of at most 2.5 px)`);
  row(r.p95 < 34, `depth: frame to frame while pinching, median ${fx(r.med, 1)} ms, 95th percentile ${fx(r.p95, 1)} ms`); }
await settle('deep');
{ const r = await gesture({ n: 30, dx: 10, dy: 4, rest: 3, fx: 0.55, fy: 0.5 });
  row(Math.abs(r.moved[0] + 300) < 0.6 && Math.abs(r.moved[1] + 120) < 0.6, `depth: two fingers 300 px left and 120 px up carry the held kanji ${fx(r.moved[0], 1)} and ${fx(r.moved[1], 1)} px (law -300.0, -120.0)`); }
await settle('deep');
{ const r = await gesture({ n: 20, dx: 10, dy: 0, alt: true, rest: 3, fx: 0.5, fy: 0.5 }); const yaw = await page.evaluate(() => window.__SKY__.probe.cam.yaw * 180 / Math.PI);
  row(r.worst < 0.5 && Math.abs(yaw) > 20, `depth: a swing of ${fx(Math.abs(yaw), 0)} degrees about the held kanji moves it ${fx(r.worst, 2)} px (law 0)`); await shot('deep-swung'); }
await settle('deep');
{ const r = await gesture({ n: 150, dy: -5, ctrl: true, rest: 3, fx: 0.5, fy: 0.48 });
  row(r.size > 2000 && r.worst < 0.5, `depth: the flight goes on into the kanji: ${r.ch} stands ${fx(r.size, 0)} px tall after a long pinch, ${fx(r.worst, 2)} px from where it was held`); await page.waitForTimeout(500); await shot('deep-inside'); }
await settle('deep');
await page.evaluate(() => { const s = window.__SKY__, b = s.canvas.getBoundingClientRect(); for (let i = 0; i < 16; i += 1) s.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -6, ctrlKey: true, clientX: b.left + b.width * 0.5, clientY: b.top + b.height * 0.45, bubbles: true, cancelable: true })); });
await page.waitForTimeout(700); await shot('deep-among');

/* ---------------------------------------------------------------- flat, and the walls */
for (const mode of ['flat', 'wall', 'colour']) {
  await settle(mode); await shot(`${mode}-whole`);
  const r = await gesture({ ...PINCH, fx: 0.62, fy: 0.42 });
  row(Math.abs(r.grow - 2) < 0.002 && Math.abs(r.growRest - 2) < 0.002 && Math.abs(r.near - 2) < 0.004 && Math.abs(r.far - 2) < 0.004, `${mode}: a pinch of twice the spread grows the sheet x ${fx(r.grow)}, a near neighbour's distance x ${fx(r.near)}, a far one's x ${fx(r.far)} (law 2.000 for all)`);
  row(r.after < 0.05, `${mode}: after the hand stops it moves ${fx(r.after, 2)} px (law 0)`);
  row(r.p95 < 34, `${mode}: frame to frame while pinching, median ${fx(r.med, 1)} ms, 95th percentile ${fx(r.p95, 1)} ms`);
  const s = await gesture({ n: 30, dx: 10, dy: 4, rest: 3, fx: 0.5, fy: 0.5 });
  row(Math.abs(s.moved[0] + 300) < 0.6 && Math.abs(s.moved[1] + 120) < 0.6, `${mode}: two fingers 300 px left and 120 px up move it ${fx(s.moved[0], 1)} and ${fx(s.moved[1], 1)} px`);
  if (mode !== 'flat') { await page.evaluate(() => { const s2 = window.__SKY__, b = s2.canvas.getBoundingClientRect(); for (let i = 0; i < 22; i += 1) s2.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -10, ctrlKey: true, clientX: b.left + b.width * 0.45, clientY: b.top + b.height * 0.45, bubbles: true, cancelable: true })); }); await page.waitForTimeout(900); await shot(`${mode}-near`); }
}

/* ---------------------------------------------------------------- the door: a second tap on a chosen kanji opens its page */
await settle('flat');
{ const target = await page.evaluate(() => { const s = window.__SKY__, p = s.probe, b = s.canvas.getBoundingClientRect(), d = p.stars.find((q) => q.ch === '語') || p.stars[0]; Object.assign(p.view, { x: d.fx, y: d.fy, k: 60 }); return { ch: d.ch, x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await page.waitForTimeout(400); await page.mouse.click(target.x, target.y); await page.waitForTimeout(300);
  const line = await page.evaluate(() => { const l = document.querySelector('.sky7-line'); return l && !l.hidden ? l.textContent : ''; });
  row(line.includes(target.ch), `the door: one tap on ${target.ch} shows its line (${line.slice(0, 60).trim()})`); await shot('chosen');
  await page.mouse.click(target.x, target.y);
  const opened = await page.waitForFunction((ch) => { const sh = document.getElementById('sheet'); return !!sh && sh.dataset.node === `kanji:${ch}`; }, target.ch, { timeout: 6000 }).then(() => true).catch(() => false);
  row(opened, `the door: a second tap opens the page of ${target.ch} through the app's own door`); await page.waitForTimeout(600); await shot('page-open'); }
row(errs.length === 0, `no page error${errs.length ? ': ' + errs.join(' | ') : ''}`);
await browser.close();
console.log(failed ? `${failed} measure(s) FAILED` : 'every measure holds');
process.exit(failed ? 1 : 0);
