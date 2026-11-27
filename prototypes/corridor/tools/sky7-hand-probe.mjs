#!/usr/bin/env node
/** The hand's law in the sky's seventh engine, measured on what is DRAWN, in every frame and for seconds after.
 *
 *   node prototypes/corridor/tools/sky7-hand-probe.mjs <base url> [--shots <dir>] [--size 1440x900] [--json <file>]
 *
 * Opens <base>/?sky=1&skydir=star7 in a muted browser on the Mac's own graphics card and reads, frame by frame, where
 * the engine drew each watched kanji and how large (W.star: sx + dx, sy + dy, cs). No sound can be made: the browser
 * is launched muted and the page is never asked to play anything.
 *
 * The law (John, 26 November: "spread my fingers and squeeze into that one kanji"; the steering note of that night:
 * "2.000x pinch, 0 drift, Option+two-finger orbit, 60fps"):
 *   a pinch makes what is held larger by exactly as much as the fingers spread, and it stays under them, for as long
 *   as the fingers are on the pad; fingers that brake to a stop end it there, and nothing follows;
 *   fingers that let go while still moving leave the eye its momentum: it glides on the same way about the same held
 *   place and settles within a second (27 November: a dead stop after a fast spread is stiff, and he asked for a sky
 *   that is fluid and alive); any new touch ends the glide, and it never opens a kanji by itself;
 *   what stands nearer grows more and what stands farther grows less (a real space);
 *   two fingers carry what is under the pointer as far as they go;
 *   Option and two fingers swing the view about what is held, which keeps its place;
 *   wherever the sky has been carried and has come to rest, the family now in the middle of the view stands forward
 *   with the two beside it, and those left behind go back to the wall (Star Sky 6 did this with its lens; the unified
 *   sky did it only at the resting place, and two thirds of the view stood empty after a carry of 1,200 px: found
 *   in pictures on 27 November, no measure had looked there). Nothing changes its plane while a hand holds the sky;
 *   when the hand stops, nothing follows it: no size changes and nothing jumps. The sky's own slow drift goes on, as it
 *   always did (John, 27 November: the universe is to be deeply alive; a rule of mine had stilled it to 2.5 px);
 *   no kanji is ever drawn larger than the cap (a kanji is entered, not blown up).
 * Every measure prints "ok" or "FAIL"; the exit code is 1 if one fails. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(fileURLToPath(new URL('../../../package.json', import.meta.url)));
const { chromium } = require('playwright-core');
const args = process.argv.slice(2), base = (args[0] || '').replace(/\/$/, '');
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
if (!base) { console.error('usage: sky7-hand-probe.mjs <base url> [--shots dir] [--size WxH] [--json file]'); process.exit(2); }
const [VW, VH] = opt('--size', '1440x900').split('x').map(Number), shots = opt('--shots', ''), jsonOut = opt('--json', '');
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, locale: 'en-US', serviceWorkers: 'block' });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
const results = [], out = { base, size: [VW, VH], measures: results };
const say = (name, ok, text) => { results.push({ name, ok: !!ok, text }); console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}: ${text}`); };
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const sleep = (ms) => page.waitForTimeout(ms);

const open = async () => {
  await page.goto(`${base}/?sky=1&skydir=star7`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const a = window.__SKY__, st = a && a.W && a.W.star; return !!(st && st.ok && st.home && a.W.lens === 'star' && st.kk > 0.99 && a.W.starStats); }, null, { timeout: 30000 });
  await sleep(2600);
  /* the prototype's first-visit note covers a corner of the sky: it is closed with its own button if it is there */
  const okBtn = page.locator('button', { hasText: /^OK$/ }).first(); if (await okBtn.count()) { try { await okBtn.click({ timeout: 1500 }); } catch (e) { /* not there */ } }
  await sleep(500);
  await page.evaluate(() => {
    const R = (window.__rec = { on: false, rows: [], watch: [] });
    const loop = () => { const a = window.__SKY__, st = a && a.W && a.W.star; if (st && R.on) { const row = [performance.now()]; for (const k of R.watch) row.push(st.sx[k] + st.dx[k], st.sy[k] + st.dy[k], st.cs[k], st.ca[k]); R.rows.push(row); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
};
/* every kanji that is written just now, as it is drawn */
const written = () => page.evaluate(() => { const a = window.__SKY__, st = a.W.star, D = a.W.D, o = []; for (let k = 0; k < st.cs.length; k += 1) if (st.ca[k] > 0.9 && st.cs[k] > 0 && st.con[k] >= 0) o.push({ k, ch: D.kanji[k][0], x: st.sx[k] + st.dx[k], y: st.sy[k] + st.dy[k], cs: st.cs[k], ci: st.con[k], fam: st.cons[st.con[k]].key, fig: st.role[k] === 0, ab: st.cons[st.con[k]].ab }); return o; });
const state = () => page.evaluate(() => { const a = window.__SKY__, st = a.W.star; return { unit: st.unit, far: !!st.far, fz: st.fzTo, sel: st.sel, lead: a.W.starStats.lead, stood: (st.stood || []).map((i) => (i >= 0 ? st.cons[i].key : '')), eye: [st.E[0].x, st.E[1].x, st.E[2].x], a: a.W.cam ? a.W.cam.a : null, dive: st.dive || null }; });
/* the sky has settled: no family is on its way forward or back, and none is about to be sent (see standAgain) */
const settle = async () => { await page.waitForFunction(() => { const st = window.__SKY__.W.star; return !st.panned7 && !st.zoomed7 && !st.recheck7 && !(st.moving7 > 0); }, null, { timeout: 6000 }).catch(() => {}); };
const rec = async (watch) => { await settle(); await page.evaluate((w) => { const R = window.__rec; R.rows = []; R.watch = w; R.on = true; }, watch); };
const stop = async () => page.evaluate(() => { const R = window.__rec; R.on = false; return R.rows; });
/* one stroke: n steps, one a frame, as wheel events made in the page itself with exactly these numbers. (The browser's own driver is not used for them: on a screen of two device
 * pixels to one it delivers half of every step it is asked for. Measured on 26 November: ten steps of -6.93 arrived as ten of -3.47, and every measure read half a gesture.) What
 * arrived is counted and returned, so a stroke can be checked against what was sent. */
/* A pinch is sent as a hand makes it: fast at first, braking to a stop (shape 'eased': the steps fall off as a square, their sum is exactly what was asked). 'even' steps that end at
 * full speed are fingers that let go while still moving: the glide's own measures use them. A step of null is a frame in which the pad sent nothing. */
const stroke = async (x, y, list, keys = []) => { await page.mouse.move(x, y); await sleep(40);
  return page.evaluate(({ x, y, list, ctrl, alt }) => new Promise((done) => { const a = window.__SKY__, cv = a.wrap.querySelector('canvas'), r = a.wrap.getBoundingClientRect(), n = list.length; let i = 0, got = 0, t0 = 0, tl = 0; const seen = (e) => { got += ctrl ? e.deltaY : Math.hypot(e.deltaX, e.deltaY); };
    a.wrap.addEventListener('wheel', seen, true);
    const step = () => { if (i >= n) { a.wrap.removeEventListener('wheel', seen, true); done({ got, t0, t1: performance.now(), tl }); return; } if (!i) t0 = performance.now(); const d = list[i]; if (d) { tl = performance.now(); cv.dispatchEvent(new WheelEvent('wheel', { deltaX: d[0], deltaY: d[1], deltaMode: 0, ctrlKey: ctrl, altKey: alt, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true })); } i += 1; requestAnimationFrame(step); };
    requestAnimationFrame(step); }), { x, y, list, ctrl: keys.includes('Control'), alt: keys.includes('Alt') }); };
const steps = (dx, dy, n, shape) => { const w = []; for (let i = 0; i < n; i += 1) w.push(shape === 'eased' ? Math.pow(1 - (i + 0.5) / n, 2) : 1); const sw = w.reduce((p, q) => p + q, 0); return w.map((v) => [dx * v * n / sw, dy * v * n / sw]); };
const wheel = (x, y, dx, dy, n, keys = [], shape) => stroke(x, y, steps(dx, dy, n, shape || (keys.includes('Control') ? 'eased' : 'even')), keys);
const cols = (rows, i) => rows.map((r) => ({ t: r[0], x: r[1 + i * 4], y: r[2 + i * 4], cs: r[3 + i * 4], ca: r[4 + i * 4] }));
/* after the hand has stopped: how far a thing drifts in all, the largest step it makes from one frame to the next (the drift is slow: a jump would show here), and how much its size changes */
const restOf = (h, tEnd) => { const a = h.filter((r) => r.t > tEnd + 60); if (a.length < 3) return { drift: 0, jump: 0, size: 0, n: a.length }; let jump = 0; for (let i = 1; i < a.length; i += 1) jump = Math.max(jump, Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y)); return { drift: Math.max(...a.map((r) => Math.hypot(r.x - a[0].x, r.y - a[0].y))), jump, size: Math.max(...a.map((r) => Math.abs(r.cs / a[0].cs - 1))), n: a.length }; };
const strayOf = (h, w, more = 400) => { const ref = h.filter((r) => r.t <= w.t0).pop() || h[0]; return Math.max(0, ...h.filter((r) => r.t > w.t0 && r.t <= w.t1 + more).map((r) => Math.hypot(r.x - ref.x, r.y - ref.y))); };
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : String(v));
const inFrame = (o, m = 60) => o.x > m && o.x < VW - m - 120 && o.y > m + 30 && o.y < VH - 260;

await open();
await shot('01-arrive');
let all = await written();
const st0 = await state();
out.arrive = { state: st0, written: all.length };
say('arrival', all.length >= 12 && st0.stood[0] === st0.lead, `${all.length} kanji written; ${st0.lead} stands forward and has the light, ${st0.stood.slice(1).join(' and ')} beside it; one unit of the wall is ${fmt(st0.unit, 1)} px`);

/* ---------------------------------------------------------------- 1. a pinch of twice the spread on a kanji of the family that stands forward */
const leadFig = all.filter((o) => o.fam === st0.lead && o.fig && inFrame(o)).sort((a, b) => b.cs - a.cs);
const held = leadFig[Math.min(2, leadFig.length - 1)], mate = leadFig.find((o) => o.k !== held.k && Math.hypot(o.x - held.x, o.y - held.y) > 90) || leadFig[0];
const farOnes = all.filter((o) => o.fam !== st0.lead && !st0.stood.includes(o.fam) && inFrame(o, 20)).sort((a, b) => Math.hypot(a.x - held.x, a.y - held.y) - Math.hypot(b.x - held.x, b.y - held.y));
const midOnes = all.filter((o) => st0.stood.slice(1).includes(o.fam) && o.fig).sort((a, b) => b.cs - a.cs);
const farK = farOnes[0] || null, midK = midOnes[0] || null;
const watch1 = [held.k, mate.k].concat(farK ? [farK.k] : []).concat(midK ? [midK.k] : []);
await page.mouse.move(held.x, held.y); await sleep(300);
await rec(watch1);
await sleep(120);
const STEP = -Math.log(2) * 100 / 10;   // ten steps whose sum is the browser's report of fingers spread to twice their distance
const w1 = await wheel(held.x, held.y, 0, STEP, 10, ['Control']), sent1 = w1.got;
say('the instrument', Math.abs(sent1 + Math.log(2) * 100) < 1e-6, `ten wheel steps reached the sky with ${fmt(sent1, 4)} in all (fingers spread to twice their distance are -${fmt(Math.log(2) * 100, 4)})`);
const tEnd1 = w1.t1;
await sleep(2400);
const rows1 = await stop();
{ const h = cols(rows1, 0), m = cols(rows1, 1), first = h[0], atEnd = h.filter((r) => r.t <= tEnd1 + 40).pop(), last = h[h.length - 1];
  const stray = strayOf(h, w1, 50);
  const rest1 = restOf(h, tEnd1), restMove = rest1.drift, restSize = rest1.size;
  out.pinch = { held: held.ch, from: first.cs, atEnd: atEnd.cs, atRest: last.cs, stray, restMove, restSize, frames: h.filter((r) => r.t <= tEnd1 + 120).map((r) => [Math.round(r.t - h[0].t), +(r.x - held.x).toFixed(2), +(r.y - held.y).toFixed(2), +r.cs.toFixed(2)]) };
  say('pinch ×2: what is held', Math.abs(atEnd.cs / first.cs - 2) < 0.004 && Math.abs(last.cs / first.cs - 2) < 0.004, `${held.ch} ${fmt(first.cs, 1)} px → ${fmt(atEnd.cs, 1)} px when the fingers stop (×${fmt(atEnd.cs / first.cs, 3)}), ${fmt(last.cs, 1)} px 2.4 s later (×${fmt(last.cs / first.cs, 3)})`);
  say('pinch ×2: it stays under the fingers', stray < 0.6, `${held.ch} strays at most ${fmt(stray)} px from where the fingers took it, in every frame of the stroke`);
  say('pinch ×2: nothing follows the hand', rest1.jump < 0.4 && restMove <= 10 && restSize < 0.002, `in the 2.4 s after the last step ${held.ch}'s size changes by ${fmt(restSize * 100, 3)} %; it drifts ${fmt(restMove)} px in all, ${fmt(rest1.jump)} px at most from one frame to the next (the sky's own slow float; a jump would be whole px)`);
  const m0 = m[0], m1 = m[m.length - 1], d0 = Math.hypot(m0.x - first.x, m0.y - first.y), d1 = Math.hypot(m1.x - last.x, m1.y - last.y);
  out.pinch.mate = { ch: mate.ch, size: m1.cs / m0.cs, dist: d1 / d0 };
  say('pinch ×2: its own family, one body', Math.abs(m1.cs / m0.cs - 2) < 0.05 && Math.abs(d1 / d0 - 2) < 0.06, `${mate.ch}, of the same family: ×${fmt(m1.cs / m0.cs, 3)} in size, ×${fmt(d1 / d0, 3)} in distance from ${held.ch}`);
  if (farK) { const f = cols(rows1, 2), f0 = f[0], f1 = f[f.length - 1]; out.pinch.far = { ch: farK.ch, fam: farK.fam, size: f1.cs > 0 && f0.cs > 0 ? f1.cs / f0.cs : null };
    say('pinch ×2: what stands farther grows less', f0.cs > 0 && f1.cs > 0 ? f1.cs / f0.cs < 1.75 && f1.cs / f0.cs > 1.02 : true, f1.cs > 0 ? `${farK.ch} (${farK.fam}, on the wall behind): ×${fmt(f1.cs / f0.cs, 3)}` : `${farK.ch} (${farK.fam}) left the view`); }
}
await shot('02-pinch-x2');

/* ---------------------------------------------------------------- 2. and back: half the spread returns the size it had */
await rec([held.k]);
await sleep(100);
const w2 = await wheel(held.x, held.y, 0, -STEP, 10, ['Control']);
await sleep(900);
{ const h = cols(await stop(), 0), a = h[0], b = h[h.length - 1], stray = strayOf(h, w2, 50);
  out.pinchBack = { ratio: b.cs / a.cs, stray };
  say('pinch ×½: the way back', Math.abs(b.cs / a.cs - 0.5) < 0.002 && stray < 0.6, `${held.ch} ${fmt(a.cs, 1)} px → ${fmt(b.cs, 1)} px (×${fmt(b.cs / a.cs, 3)}), ${fmt(stray)} px from where the fingers took it at most`); }

/* ---------------------------------------------------------------- 2b. fingers that let go while still moving: the eye keeps its momentum */
{ const logOf = (h) => h.map((r) => ({ t: r.t, L: Math.log(r.cs / h[0].cs), x: r.x, y: r.y }));
  /* (a) a frame in which the pad sent nothing is filled, and the sum is still exactly the fingers' */
  await page.mouse.move(held.x, held.y); await sleep(250); await rec([held.k]); await sleep(100);
  const listA = steps(0, -5, 6, 'even').concat([null], steps(0, -5, 6, 'even'), steps(0, -10 / 6, 6, 'eased')), sumA = 0.7;
  const wA = await stroke(held.x, held.y, listA, ['Control']); await sleep(1200);
  { const h = cols(await stop(), 0), L = logOf(h), end = L[L.length - 1].L, inStroke = L.filter((r) => r.t > wA.t0 + 20 && r.t < wA.t0 + (wA.tl - wA.t0) * 0.6), g = []; for (let i = 1; i < inStroke.length; i += 1) g.push(inStroke[i].L - inStroke[i - 1].L);
    const med = g.slice().sort((p, q) => p - q)[g.length >> 1] || 0, least = Math.min(...g), stray = strayOf(h, wA, 50);
    out.glideFill = { sent: wA.got, end, least, med, stray };
    say('a missed frame: filled and paid back', Math.abs(wA.got + sumA * 100) < 1e-6 && Math.abs(end - sumA) < 0.004 && least > 0.02 * med && stray < 0.6, `the pad sent nothing for one frame in a fast spread of ×${fmt(Math.exp(sumA), 3)}: ${held.ch} ends at ×${fmt(Math.exp(end), 3)} when the fingers have braked to a stop (what ran ahead was paid back: the sum is the fingers'); in that frame it does not stand still (${fmt(least / med * 100, 0)} % of its usual step: the rest of the step before, or the glide); ${fmt(stray)} px from the fingers at most`);
    await wheel(held.x, held.y, 0, end * 100 / 10, 10, ['Control']); await sleep(700); }
  /* (b) let go at speed: it glides on the same way, about the same place, and settles */
  await page.mouse.move(held.x, held.y); await sleep(250); await rec([held.k]); await sleep(100);
  const zB = Math.log(1.3), wB = await stroke(held.x, held.y, steps(0, -zB * 100 / 5, 5, 'even'), ['Control']); await sleep(2200);
  { const h = cols(await stop(), 0), L = logOf(h), end = L[L.length - 1].L, after = L.filter((r) => r.t > wB.tl + 8), stray = strayOf(h, wB, 700);   // (while it glides the eye still holds it; afterwards the sky's own drift carries it, as it carries everything)
    let back = 0, peak = 0; for (let i = 1; i < after.length; i += 1) { back = Math.min(back, after[i].L - after[i - 1].L); peak = Math.max(peak, after[i].L - after[i - 1].L); }
    const settled = after.filter((r) => r.t > wB.tl + 1500), still = settled.length > 2 ? Math.abs(settled[settled.length - 1].L - settled[0].L) : 1;
    /* how the glide dies away: the time in which the way still to go falls to 1/e, read between 60 ms and 360 ms after the last step */
    const at = (ms) => after.filter((r) => r.t <= wB.tl + ms).pop() || after[0], r1 = end - at(60).L, r2 = end - at(360).L, tau = r1 > 1e-4 && r2 > 1e-5 ? 0.3 / Math.log(r1 / r2) : 0;
    out.glide = { fingers: zB, end, glide: end - zB, stray, back, peak, still, tau };
    say('let go at speed: the eye glides on', end - zB > 0.08 && end - zB < 1.2 && back > -1e-4 && peak <= zB / 5 * 1.05 && still < 0.002 && stray < 0.6 && Math.abs(tau - 0.28) < 0.07, `fingers spread ×${fmt(Math.exp(zB), 3)} in five even steps and let go: ${held.ch} goes on to ×${fmt(Math.exp(end), 3)} (the glide adds ×${fmt(Math.exp(end - zB), 3)}), never faster than the fingers were and never back, dying away in ${fmt(tau, 2)} s; while it glides it stays within ${fmt(stray)} px of where the fingers held it, and its size stands still after 1.5 s (${fmt(still * 100, 3)} %)`);
    await wheel(held.x, held.y, 0, end * 100 / 10, 10, ['Control']); await sleep(700); }
  /* (c) any touch ends the glide */
  await page.mouse.move(held.x, held.y); await sleep(250); await rec([held.k]); await sleep(100);
  const wC = await stroke(held.x, held.y, steps(0, -zB * 100 / 5, 5, 'even').concat([null, null, null, null, null, null, [0, 0.2]]), ['Control']); await sleep(900);
  { const h = cols(await stop(), 0), L = logOf(h), end = L[L.length - 1].L, afterTouch = L.filter((r) => r.t > wC.tl + 40), moved = afterTouch.length > 2 ? Math.max(...afterTouch.map((r) => Math.abs(r.L - afterTouch[0].L))) : 1, atTouch = (L.filter((r) => r.t <= wC.tl).pop() || L[0]).L;
    out.glideTouch = { atTouch, end, moved };
    say('the glide: a touch ends it', atTouch > zB + 0.03 && moved < 0.003, `gliding at ×${fmt(Math.exp(atTouch), 3)} (the fingers had spread ×1.300), the pad is touched with the smallest step the other way: ${held.ch} stands at ×${fmt(Math.exp(end), 3)} from then on (${fmt(moved * 100, 3)} % of change in the 0.9 s after)`);
    await wheel(held.x, held.y, 0, end * 100 / 10, 10, ['Control']); await sleep(700); } }

/* ---------------------------------------------------------------- 3. two fingers: what is under the pointer goes as far as they go */
all = await written();
const under = all.filter((o) => inFrame(o, 200)).sort((a, b) => Math.hypot(a.x - VW / 2, a.y - VH * 0.42) - Math.hypot(b.x - VW / 2, b.y - VH * 0.42))[0];
await page.mouse.move(under.x, under.y); await sleep(250);
await rec([under.k]);
await sleep(100);
const w3 = await wheel(under.x, under.y, 12, 5, 10);   // the fingers go 120 px left and 50 px up: the sky under them goes with them
const tEnd3 = w3.t1; await sleep(2300);
{ const h = cols(await stop(), 0), a = h.filter((r) => r.t <= w3.t0).pop() || h[0], e = h.filter((r) => r.t <= tEnd3 + 40).pop(), b = h[h.length - 1], rest3 = restOf(h, tEnd3), restMove = rest3.drift;
  out.pan = { ch: under.ch, moved: [e.x - a.x, e.y - a.y], restMove, size: b.cs / a.cs };
  say('two fingers: the sky goes with them', Math.abs(e.x - a.x + 120) < 0.6 && Math.abs(e.y - a.y + 50) < 0.6, `${under.ch} went ${fmt(e.x - a.x, 1)} px and ${fmt(e.y - a.y, 1)} px for fingers that went −120 and −50`);
  say('two fingers: nothing follows the hand', rest3.jump < 0.4 && restMove <= 10, `in the 2.3 s after the last step ${under.ch} drifts ${fmt(restMove)} px in all, ${fmt(rest3.jump)} px at most from one frame to the next (the float)`);
  say('two fingers: nothing changes size', Math.abs(b.cs / a.cs - 1) < 0.03, `${under.ch} is ×${fmt(b.cs / a.cs, 3)} as large after the stroke`); }
await wheel(under.x - 120, under.y - 50, -12, -5, 10); await sleep(500);

/* ---------------------------------------------------------------- 4. Option and two fingers: the view swings about what is held */
all = await written();
const piv = all.filter((o) => o.fam === st0.lead && o.fig && inFrame(o, 120)).sort((a, b) => b.cs - a.cs)[0] || all.filter((o) => inFrame(o, 120))[0];
const back = all.filter((o) => o.fam !== piv.fam && !st0.stood.includes(o.fam)).sort((a, b) => Math.hypot(a.x - piv.x, a.y - piv.y) - Math.hypot(b.x - piv.x, b.y - piv.y))[0] || null;
await page.mouse.move(piv.x, piv.y); await sleep(250);
const e0 = await state();
await rec([piv.k].concat(back ? [back.k] : []));
await sleep(100);
const w4 = await wheel(piv.x, piv.y, 10, 0, 20, ['Alt']);
await sleep(1500);
{ const rows = await stop(), h = cols(rows, 0), a = h[0], b = h.filter((r) => r.t <= w4.t1 + 40).pop() || h[h.length - 1], stray = strayOf(h, w4, 50), e1 = await state();   // (b: as the swing ends. Once the sky has come to rest, who stands forward is decided anew: section 4b)
  const turned = e0.a != null && e1.a != null ? Math.abs(e1.a - e0.a) * 180 / Math.PI : NaN, eyeWent = Math.hypot(e1.eye[0] - e0.eye[0], e1.eye[1] - e0.eye[1], e1.eye[2] - e0.eye[2]);
  out.swing = { ch: piv.ch, stray, turned, eyeWent, size: b.cs / a.cs };
  say('the swing: what is held keeps its place', stray < 0.8 && Math.abs(b.cs / a.cs - 1) < 0.04 && eyeWent > 40, `${piv.ch} strays ${fmt(stray)} px at most while the view turns ${fmt(turned, 1)}° about it (the eye travels ${fmt(eyeWent, 0)} of the sky's own units); its size ×${fmt(b.cs / a.cs, 3)} as the swing ends`);
  if (back) { const f = cols(rows, 1), f0 = f[0], f1 = f[f.length - 1]; out.swing.back = { ch: back.ch, went: Math.hypot(f1.x - f0.x, f1.y - f0.y) };
    say('the swing: the sky behind it passes', Math.hypot(f1.x - f0.x, f1.y - f0.y) > 25, `${back.ch} (${back.fam}), behind it, went ${fmt(Math.hypot(f1.x - f0.x, f1.y - f0.y), 0)} px across the view`); } }
await shot('03-swung');
await wheel(piv.x, piv.y, -10, 0, 20, ['Alt']); await sleep(600);

/* ---------------------------------------------------------------- 4b. carried far and come to rest: what is there stands forward; nothing changes its plane under the hand */
{ await settle();
  const standing = () => page.evaluate(() => { const a = window.__SKY__, st = a.W.star, S = a.S, D = a.W.D, c = st.stood && st.stood.length ? st.cons[st.stood[0]] : null; let n = 0, mid = 0; for (let k = 0; k < st.cs.length; k += 1) if (st.ca[k] > 0.9 && st.cs[k] >= 12 && st.con[k] >= 0) { const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k]; if (x > 40 && x < S.W - 160 && y > 60 && y < S.H - S.foot - 40) { n += 1; if (x > S.W * 0.3 && x < S.W * 0.75) mid += 1; } }
    return { stood: (st.stood || []).map((i) => st.cons[i].key), lead: c ? c.key : '', ab: c ? c.ab : 0, unit: st.unit, x: c ? c.qx : 0, y: c ? c.qy : 0, W: S.W, written: n, mid, sum: (st.act7 || []).reduce((p, ci) => { const o = st.cons[ci].o7; return p + (o ? Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) : 0); }, 0) }; });
  const s0 = await standing(), yaw = () => page.evaluate(() => window.__SKY__.W.cam.a), yaw0 = await yaw();
  /* three strokes of two fingers, 400 px each, with the pad's own rests between them */
  await page.mouse.move(700, 430); await sleep(200);
  await page.evaluate(() => { window.__sum = []; window.__sumOn = true; const loop = () => { if (!window.__sumOn) return; const a = window.__SKY__, st = a.W.star; window.__sum.push([performance.now(), a.W.hand.kind || '', (st.act7 || []).reduce((p, ci) => { const o = st.cons[ci].o7; return p + (o ? Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) : 0); }, 0)]); requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  for (let q = 0; q < 3; q += 1) { await wheel(700, 430, 20, 0, 20); await sleep(120); }
  const sums = await page.evaluate(() => { window.__sumOn = false; return window.__sum; });
  let held = 0, moved = 0; for (let i = 1; i < sums.length; i += 1) if (sums[i][1] && sums[i - 1][1]) { held += 1; moved = Math.max(moved, Math.abs(sums[i][2] - sums[i - 1][2])); }
  await sleep(500); await settle(); await sleep(200);
  const s1 = await standing(); await shot('03b-carried');
  out.carried = { before: s0, after: s1, heldFrames: held, movedUnderHand: moved };
  say('carried: nothing changes its plane under the hand', held > 20 && moved < 1e-6, `in ${held} frames with two fingers on the pad, over 1,200 px, no family came forward or went back (the largest change of any family's place from one frame to the next: ${fmt(moved, 6)} units)`);
  say('carried and come to rest: what is there stands forward', s1.lead !== '' && s1.lead !== s0.lead && Math.abs(s1.ab / (s1.unit * 2) - 1) < 0.1 && Math.abs(s1.x - s1.W * 0.5) < s1.W * 0.36 && s1.written >= 8 && s1.mid >= 3, `after 1,200 px the family ${s1.lead} leads (before: ${s0.lead}), as near as the leading family stands at the resting place (${fmt(s1.ab, 1)} px to its unit for ${fmt(s1.unit * 2, 1)}), ${fmt(Math.abs(s1.x - s1.W / 2), 0)} px from the middle; beside it ${s1.stood.slice(1).join(' and ') || 'none'}; ${s1.written} kanji are written on the stage, ${s1.mid} of them in its middle part`);
  /* and back again: the sky is carried until the eye faces the way it faced (in a deep sky the same px back are not the same way back: what is near travels faster under the fingers than what is far), and the family that led there leads again */
  { const turn = (a) => { let d = a - yaw0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }; let left = turn(await yaw()), sign = -1, n = 0;
    while (Math.abs(left) > 0.012 && n < 24) { const px = Math.max(12, Math.min(400, Math.abs(left) * 900)); await wheel(700, 430, sign * px / 12, 0, 12); await sleep(140); const now = turn(await yaw()); if (Math.abs(now) > Math.abs(left) + 1e-4) sign = -sign; left = now; n += 1; }
    await sleep(500); await settle(); await sleep(200);
    const s2 = await standing(); out.carried.back = Object.assign({ strokes: n, yawOff: left }, s2);
    say('carried back: the family that led there leads again', Math.abs(left) <= 0.012 && s2.lead === s0.lead && Math.abs(s2.ab / (s2.unit * 2) - 1) < 0.1, `carried back in ${n} strokes until the eye faces as it did (${fmt(Math.abs(left), 4)} rad off), ${s2.lead} leads again at ${fmt(s2.ab, 1)} px to its unit (${fmt(s2.unit * 2, 1)}); beside it ${s2.stood.slice(1).join(' and ') || 'none'} (before the journey: ${s0.stood.slice(1).join(' and ')})`); } }

/* ---------------------------------------------------------------- 5. a pinch on a kanji of the wall, off the middle of the view */
all = await written();
const stoodNow = (await state()).stood;
const wallK = all.filter((o) => !stoodNow.includes(o.fam) && o.x > 80 && o.x < VW - 220 && o.y > 90 && o.y < VH - 280).sort((a, b) => b.cs - a.cs)[0];
if (wallK) { await page.mouse.move(wallK.x, wallK.y); await sleep(250); await rec([wallK.k]); await sleep(100);
  const w5 = await wheel(wallK.x, wallK.y, 0, STEP, 10, ['Control']), tE = w5.t1; await sleep(1800);
  const h = cols(await stop(), 0), a = h[0], e = h.filter((r) => r.t <= tE + 40).pop(), b = h[h.length - 1], stray = strayOf(h, w5, 50), rest5 = restOf(h, tE), restMove = rest5.drift;
  out.pinchWall = { ch: wallK.ch, fam: wallK.fam, at: [wallK.x, wallK.y], end: e.cs / a.cs, rest: b.cs / a.cs, stray, restMove };
  say('pinch ×2 on the wall, off the middle', Math.abs(e.cs / a.cs - 2) < 0.004 && Math.abs(b.cs / a.cs - 2) < 0.004 && stray < 0.6 && rest5.jump < 0.4 && restMove <= 10, `${wallK.ch} (${wallK.fam}) at ${fmt(wallK.x, 0)}, ${fmt(wallK.y, 0)}: ×${fmt(e.cs / a.cs, 3)} when the fingers stop, ×${fmt(b.cs / a.cs, 3)} at rest, ${fmt(stray)} px from where the fingers took it at most, ${fmt(restMove)} px of drift after (${fmt(rest5.jump)} px a frame at most)`);
  await wheel(wallK.x, wallK.y, 0, -STEP, 10, ['Control']); await sleep(500); }

/* ---------------------------------------------------------------- 6. the frames: how long each took while the hand moved */
{ const dts = []; for (let i = 1; i < rows1.length; i += 1) if (rows1[i][0] <= tEnd1 + 40) dts.push(rows1[i][0] - rows1[i - 1][0]); dts.sort((a, b) => a - b);
  const med = dts[Math.floor(dts.length / 2)], p95 = dts[Math.floor(dts.length * 0.95)] || med; out.frames = { median: med, p95, n: dts.length };
  say('frames while pinching', med < 17.5 && p95 < 34, `median ${fmt(med, 1)} ms, 95th percentile ${fmt(p95, 1)} ms over ${dts.length} frames`); }

/* ---------------------------------------------------------------- 7. the end of the way in: a kanji is never drawn larger than the cap */
all = await written();
const deep = all.filter((o) => o.fam === st0.lead && o.fig && inFrame(o, 150)).sort((a, b) => b.cs - a.cs)[0];
if (deep) { await page.mouse.move(deep.x, deep.y); await sleep(250); await rec([deep.k]); await sleep(100);
  const n7 = 20, tot7 = Math.log(320 / deep.cs) * 100 + 10;   // to the cap and a tenth of a spread past it: the kanji must stop at the cap (a third of a spread past it is the dive, measured below)
  const w7 = await wheel(deep.x, deep.y, 0, -tot7 / n7, n7, ['Control']); await sleep(700);
  const h = cols(await stop(), 0), big = Math.max(...h.map((r) => r.cs)), stray = strayOf(h, w7, 50), w = await written(), top = Math.max(...w.map((o) => o.cs)), s = await state();
  out.deep = { ch: deep.ch, largest: big, stray, topInView: top, dive: s.dive };
  say('the way in ends at the kanji', big <= 322 && top <= 322 && stray < 1.5, `${deep.ch} grows to ${fmt(big, 1)} px and no further; nothing in view is larger than ${fmt(top, 1)} px; it stays within ${fmt(stray)} px of where the fingers took it`);
  await shot('04-close');
  await wheel(deep.x, deep.y, 0, (tot7 - 10) / n7, n7, ['Control']); await sleep(900); }

/* ---------------------------------------------------------------- 7b. the stages: a kanji brought near is framed where it stands; a pinch that goes on enters it */
all = await written();
const hero = all.filter((o) => o.fam === st0.lead && o.fig && inFrame(o, 150) && o.ch !== st0.lead).sort((a, b) => b.cs - a.cs)[0];
if (hero) {
  await page.evaluate(() => { window.__dives = []; window.addEventListener('bunki:sky-dive', (e) => window.__dives.push(e.detail)); });
  await page.mouse.move(hero.x, hero.y); await sleep(250);
  const stage = () => page.evaluate((k) => { const a = window.__SKY__, st = a.W.star, sheet = document.getElementById('sheet'); return { sel: st.sel, byHand: st.byHand, cs: st.cs[k], x: st.sx[k] + st.dx[k], y: st.sy[k] + st.dy[k], dive: st.diveZ || 0, ring: st.lay ? st.lay.items.filter((it) => it.placed && it.step < st.lay.open).length : 0, line: st.lay ? [st.lay.rdT, st.lay.glT] : null, parts: st.lay && st.lay.pts ? st.lay.pts.map((p) => p.ch + (p.rad ? '*' : '')) : null, eye: [st.E[0].x, st.E[1].x, st.E[2].x, a.W.cam ? a.W.cam.a : 0], sheet: !!sheet && sheet.getClientRects().length > 0 && getComputedStyle(sheet).visibility !== 'hidden', head: sheet ? (sheet.querySelector('h1, h2, .headword, .entry-head') || {}).textContent || '' : '', dives: window.__dives }; }, hero.k);
  const s0 = await stage();
  /* (a) to about 180 px: framed in place */
  await rec([hero.k]); await sleep(80);
  const wa = await wheel(hero.x, hero.y, 0, -Math.log(180 / s0.cs) * 100 / 16, 16, ['Control']); await sleep(700);
  const strayA = strayOf(cols(await stop(), 0), wa, 50), s1 = await stage(); out.close = { ch: hero.ch, from: s0.cs, cs: s1.cs, framed: s1.sel === hero.k, ring: s1.ring, line: s1.line, parts: s1.parts, stray: strayA };
  say('near: the kanji is framed where it stands', s1.sel === hero.k && s1.ring >= 1 && Math.abs(s1.cs - 180) < 1.5 && strayA < 0.6, `${hero.ch} at ${fmt(s1.cs, 1)} px is framed without a flight (${fmt(strayA)} px at most from where the fingers took it, in every frame of the stroke): ${s1.line ? s1.line.filter(Boolean).join(' · ') : 'no line'}${s1.parts ? '; made of ' + s1.parts.join(' ＋ ') : ''}; ${s1.ring} of its words round it`);
  await shot('06-framed');
  /* (a2) let go at speed toward the end of the way in: the glide ends there and opens nothing */
  await rec([hero.k]); await sleep(80);
  const wG = await stroke(hero.x, hero.y, steps(0, -7, 6, 'even'), ['Control']); await sleep(1300);
  { const h = cols(await stop(), 0), big = Math.max(...h.map((r) => r.cs)), sG = await stage(), atLift = (h.filter((r) => r.t <= wG.tl + 20).pop() || h[0]).cs;
    out.glideCap = { atLift, largest: big, cs: sG.cs, dive: sG.dive, sheet: sG.sheet, dives: sG.dives.length };
    say('the glide ends at the kanji and opens nothing', atLift < 300 && Math.abs(sG.cs - 320) < 1 && big <= 321 && sG.dive < 0.001 && !sG.sheet && sG.dives.length === 0, `${hero.ch} was ${fmt(atLift, 1)} px when the fingers let go; the glide carried it to ${fmt(sG.cs, 1)} px and no further (largest ${fmt(big, 1)} px); the way into it is ${fmt(sG.dive / 0.3 * 100, 0)} % open, no page, the window was told nothing`); }
  /* (b) on to the cap, and a little into the dive */
  { const sB = await stage(); await wheel(hero.x, hero.y, 0, -Math.log(320 / sB.cs) * 100 / 12, 12, ['Control']); await sleep(200); }
  await wheel(hero.x, hero.y, 0, -3, 6, ['Control']);
  await page.evaluate(({ x, y }) => { const a = window.__SKY__, cv = a.wrap.querySelector('canvas'), r = a.wrap.getBoundingClientRect(); let i = 0; window.__keep = true; const step = () => { if (!window.__keep) return; cv.dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: i % 2 ? 0.001 : -0.001, deltaMode: 0, ctrlKey: true, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true })); i += 1; requestAnimationFrame(step); }; requestAnimationFrame(step); }, { x: hero.x, y: hero.y });   // the fingers rest on the glass, spread as they are
  await sleep(150); const s2 = await stage(); await shot('07-threshold');
  out.threshold = { cs: s2.cs, dive: s2.dive, sheet: s2.sheet };
  say('the threshold: the kanji stops growing and opens', Math.abs(s2.cs - 320) < 1 && s2.dive > 0.1 && s2.dive < 0.3 && !s2.sheet, `${hero.ch} stands at ${fmt(s2.cs, 1)} px while the fingers go on; the way into it is ${fmt(s2.dive / 0.3 * 100, 0)} % open, the page not yet`);
  /* (c) the fingers come back: the paper closes and nothing else changes */
  await page.evaluate(() => { window.__keep = false; }); await wheel(hero.x, hero.y, 0, 3, 6, ['Control']); await sleep(300);
  const s3 = await stage();
  say('the threshold: back out before the page', s3.dive < 0.01 && Math.abs(s3.cs - 320) < 1 && !s3.sheet && Math.hypot(s3.x - s2.x, s3.y - s2.y) < 2.6, `the way in is closed again (${fmt(s3.dive, 3)}), ${hero.ch} still ${fmt(s3.cs, 1)} px, ${fmt(Math.hypot(s3.x - s2.x, s3.y - s2.y))} px from where it stood`);
  /* (d) all the way: its page opens */
  await wheel(hero.x, hero.y, 0, -4, 12, ['Control']); await sleep(900);
  const s4 = await stage(); await shot('08-page');
  out.dive = { sheet: s4.sheet, head: s4.head.slice(0, 40), dives: s4.dives };
  say('the dive: its own page opens', s4.sheet && s4.dives.length === 1 && s4.dives[0].char === hero.ch && s4.dives[0].stage === 'page', `the page ${s4.sheet ? 'is open' : 'did not open'}; the window was told once: ${JSON.stringify(s4.dives[0] || null)}`);
  /* (e) the page is closed: the sky is exactly as it was left */
  const s4b = await stage();
  const overPage = (dy, n) => page.evaluate(({ dy, n }) => new Promise((done) => { const el = document.getElementById('sheet'); let i = 0; const step = () => { if (i >= n) { done(); return; } el.dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: dy, deltaMode: 0, ctrlKey: true, clientX: 700, clientY: 400, bubbles: true, cancelable: true })); i += 1; requestAnimationFrame(step); }; requestAnimationFrame(step); }), { dy, n });
  if (s4.sheet) { await overPage(-4, 9); await sleep(200); const sD = await stage();
    say('over the page: fingers spread further ask for what lies deeper', sD.sheet && sD.dives.length === 2 && sD.dives[1].stage === 'deeper' && sD.dives[1].char === hero.ch, `the page stays; the window was told: ${JSON.stringify(sD.dives[1] || null)}`);
    /* (e2) what lies deeper, in a build that has it: the kanji's living scene opens over its page, and fingers drawn together leave it for the page */
    const hasRoom = await page.evaluate(() => fetch('living-world/lw-modal.mjs', { method: 'HEAD' }).then((r) => r.ok, () => false));
    if (hasRoom) {
      const room = () => page.evaluate(() => { const d = document.querySelector('dialog.lw-dialog[open]'); return { open: !!d && document.documentElement.hasAttribute('data-lens-open'), of: d ? d.getAttribute('aria-label') || '' : '' }; });
      let r1 = await room(); for (let i = 0; i < 20 && !r1.open; i += 1) { await sleep(200); r1 = await room(); }
      await sleep(900); await shot('08b-living-scene'); out.room = r1;
      say('deeper: the living scene of that kanji opens over its page', r1.open && r1.of.includes(hero.ch), r1.open ? `open: ${r1.of}` : 'no living scene opened within 4 s');
      await overPage(3, 9); await sleep(900); const r2 = await room(), sR = await stage();
      say('the living scene: fingers drawn together leave it, and the page stands', !r2.open && sR.sheet, `the scene is ${r2.open ? 'still open' : 'closed'}, the page ${sR.sheet ? 'still open' : 'closed too'}`);
      if (r2.open) { await page.evaluate(() => { const b = document.querySelector('dialog.lw-dialog[open] [data-act="close"]'); if (b) b.click(); }); await sleep(700); }
    }
    await overPage(3, 9); await sleep(500); const sC = await stage();
    say('over the page: fingers drawn together close it', !sC.sheet, `the page is ${sC.sheet ? 'still open' : 'closed'} after a pinch out of ${fmt(Math.exp(-0.27), 2)} of the spread`);
    if (sC.sheet) { for (const sel of ['#sheet-back', '#sheet-close']) { const cl = page.locator(sel).first(); if (await cl.count() && await cl.isVisible()) { await cl.click(); break; } } await sleep(300); } }
  await page.mouse.move(hero.x, hero.y); await sleep(1100);   // the pointer back where the fingers were: the pointer itself carries the near sky a little
  const s5 = await stage(); await shot('09-back');
  const eyeD = Math.hypot(s5.eye[0] - s4b.eye[0], s5.eye[1] - s4b.eye[1], s5.eye[2] - s4b.eye[2]);
  out.back = { sheet: s5.sheet, dive: s5.dive, cs: s5.cs, eyeMoved: eyeD, turned: Math.abs(s5.eye[3] - s4b.eye[3]), placeMoved: Math.hypot(s5.x - s4b.x, s5.y - s4b.y) };
  say('back from the page: the exact place in the sky', !s5.sheet && s5.dive < 0.01 && eyeD < 1e-6 && Math.abs(s5.eye[3] - s4b.eye[3]) < 1e-9 && Math.abs(s5.cs - 320) < 1 && Math.hypot(s5.x - s4b.x, s5.y - s4b.y) <= 5, `the eye stands ${fmt(eyeD, 6)} of the sky's units from where it stood when the page opened and looks the same way; ${hero.ch} is ${fmt(s5.cs, 1)} px, ${fmt(Math.hypot(s5.x - s4b.x, s5.y - s4b.y))} px from where it stood (the float)`);
  /* (f) drawn back: it is let go */
  await page.mouse.move(hero.x, hero.y); await sleep(200);
  await wheel(hero.x, hero.y, 0, Math.log(320 / 60) * 100 / 20, 20, ['Control']); await sleep(700);
  const s6 = await stage(); out.letGo = { sel: s6.sel, cs: s6.cs };
  say('drawn back: the kanji is let go', s6.sel < 0 && Math.abs(s6.cs - 60) < 1.2, `${hero.ch} is ${fmt(s6.cs, 1)} px and no longer framed`);
}

/* ---------------------------------------------------------------- 8. the end of the way out: the whole ring */
await wheel(VW / 2, VH * 0.42, 0, 14, 30, ['Control']); await sleep(2600);
{ const s = await state(); out.farEnd = s; say('the way out ends in the whole ring', s.far === true, `far view ${s.far ? 'reached' : 'not reached'} (fold ${fmt(s.fz, 2)})`); await shot('05-ring'); }

/* ---------------------------------------------------------------- 9. the wall of every kanji: a view of its own beside the sky */
{ await page.evaluate(() => window.__SKY__.W.resetView && window.__SKY__.W.resetView()); await sleep(2600);
  const before = await state();
  const sw = await page.evaluate(() => { const a = window.__SKY__, cv = a.wrap.querySelector('canvas.wall7'), lit = () => { const g = cv.getContext('2d'), d = g.getImageData(Math.round(cv.width * 0.3), Math.round(cv.height * 0.3), 300, 300).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 330) n += 1; return n; };
    const prep = a.wall.prepared(), t0 = performance.now(); a.wall.show('wall'); const ms = performance.now() - t0, n1 = lit(), hid = cv.hidden, v = a.wall.view(), f = a.wall.fit(); return { prep, ms, lit: n1, hidden: hid, atFit: Math.abs(v.k / f.k - 1) < 1e-9, n: a.wall.n(), seals: [...a.wrap.querySelectorAll('.tools button')].filter((b) => !b.hidden).map((b) => b.firstChild.textContent).join('') }; });
  out.wall = { switch: sw };
  say('the wall: its first frame is whole', sw.prep.wall && sw.prep.colour && !sw.hidden && sw.lit > 4000 && sw.atFit && sw.n === 5477, `${sw.n} kanji; both walls were painted while the sky was idle; the switch took ${fmt(sw.ms, 1)} ms and the wall stood written before it was shown (${sw.lit} lit device pixels in a patch of 300 by 300), at its resting size; seals ${sw.seals}`);
  await sleep(400); await shot('10-wall');
  /* a pinch of twice the spread on one kanji of the wall, off the middle */
  const at = (ch) => page.evaluate((c) => window.__SKY__.wall.at(c), ch);
  const wwheel = (x, y, dx, dy, n, ctrl) => page.evaluate(({ x, y, dx, dy, n, ctrl }) => new Promise((done) => { const a = window.__SKY__, cv = a.wrap.querySelector('canvas.wall7'), r = cv.getBoundingClientRect(); let i = 0; const step = () => { if (i >= n) { done(); return; } cv.dispatchEvent(new WheelEvent('wheel', { deltaX: dx, deltaY: dy, deltaMode: 0, ctrlKey: ctrl, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true })); i += 1; requestAnimationFrame(step); }; requestAnimationFrame(step); }), { x, y, dx, dy, n, ctrl });
  /* (a wheel event made in the page carries whole px only: the pointer is set on a whole px, and what is measured is the place of the wall under that very px) */
  const under = (x, y) => page.evaluate(({ x, y }) => { const w = window.__SKY__.wall; return { u: w.under(x, y), k: w.view().k }; }, { x, y });
  const a0 = await at('語'), X = Math.round(a0.x), Y = Math.round(a0.y), u0 = await under(X, Y); await wwheel(X, Y, 0, STEP, 10, true); const a1 = await at('語'), u1 = await under(X, Y); await sleep(900); const a2 = await at('語');
  const strayW = Math.hypot(u1.u[0] - u0.u[0], u1.u[1] - u0.u[1]) * u1.k;
  out.wall.pinch = { size: a1.px / a0.px, stray: strayW, after: Math.hypot(a2.x - a1.x, a2.y - a1.y) };
  say('the wall: pinch ×2', Math.abs(a1.px / a0.px - 2) < 1e-6 && strayW < 1e-6 && Math.hypot(a2.x - a1.x, a2.y - a1.y) < 1e-9, `語 ${fmt(a0.px, 2)} px → ${fmt(a1.px, 2)} px (×${fmt(a1.px / a0.px, 4)}); the wall under the pointer strayed ${fmt(strayW, 6)} px; ${fmt(Math.hypot(a2.x - a1.x, a2.y - a1.y), 3)} px in the 0.9 s after`);
  await wwheel(X, Y, 30, 12, 10, false); const a3 = await at('語'); await sleep(600); const a4 = await at('語');
  say('the wall: two fingers', Math.abs(a3.x - a1.x + 300) < 1e-6 && Math.abs(a3.y - a1.y + 120) < 1e-6 && Math.hypot(a4.x - a3.x, a4.y - a3.y) < 1e-9, `語 went ${fmt(a3.x - a1.x, 2)} px and ${fmt(a3.y - a1.y, 2)} px for fingers that went −300 and −120; ${fmt(Math.hypot(a4.x - a3.x, a4.y - a3.y), 3)} px after`);
  /* in to where it can be read, then a touch and a second touch */
  await wwheel(Math.round(a3.x), Math.round(a3.y), 0, -Math.log(190 / a3.px) * 100 / 14, 14, true); await sleep(500); const a5 = await at('語'); await shot('11-wall-near');
  await page.mouse.click(a5.x, a5.y); await sleep(250);
  const l1 = await page.evaluate(() => { const l = window.__SKY__.wrap.querySelector('.wall7-line'); return l && !l.hidden ? l.textContent : ''; });
  say('the wall: a kanji touched says what it is', /語/.test(l1) && /ゴ/.test(l1), `"${l1.replace(/\s+/g, ' ').slice(0, 80)}"`);
  await page.mouse.click(a5.x, a5.y); await sleep(900);
  const pg = await page.evaluate(() => { const sh = document.getElementById('sheet'); return !!sh && sh.getClientRects().length > 0 && getComputedStyle(sh).visibility !== 'hidden'; });
  say('the wall: touched again, its page opens', pg, pg ? 'the page of 語 is open' : 'no page');
  if (pg) { for (const sel of ['#sheet-back', '#sheet-close']) { const cl = page.locator(sel).first(); if (await cl.count() && await cl.isVisible()) { await cl.click(); break; } } await sleep(500); }
  /* the wall in colour, at once; and back to the sky, which stands where it was left */
  const sc = await page.evaluate(() => { const a = window.__SKY__, t0 = performance.now(); a.wall.show('colour'); const v = a.wall.view(), f = a.wall.fit(); return { ms: performance.now() - t0, atFit: Math.abs(v.k / f.k - 1) < 1e-9, mode: a.wall.mode() }; });
  await sleep(400); await shot('12-wall-colour');
  say('the wall in colour', sc.mode === 'colour' && sc.atFit && sc.ms < 30, `the switch took ${fmt(sc.ms, 1)} ms, at its resting size`);
  const starSeal = page.locator('.tools button', { hasText: '星' }).first(); await starSeal.click(); await sleep(900);
  const after = await state(), wm = await page.evaluate(() => window.__SKY__.wall.mode());
  const eyeD = Math.hypot(after.eye[0] - before.eye[0], after.eye[1] - before.eye[1], after.eye[2] - before.eye[2]);
  say('back to the sky by its own seal', wm === '' && eyeD < 1e-6, `the wall is down and the eye stands ${fmt(eyeD, 6)} of the sky's units from where it was`);
  await shot('13-sky-again'); }

/* ---------------------------------------------------------------- 10. the arrival: the sky comes to meet the one who opens it, once, and any touch ends it */
{ const watchArrival = () => page.addInitScript(() => { window.__arr = []; const loop = () => { const a = window.__SKY__, st = a && a.W && a.W.star; if (st && st.ok && st.home) { const fl = st.fly, lead = st.homeCi >= 0 ? st.cons[st.homeCi] : null; window.__arr.push([performance.now(), fl && fl.arrive ? fl.t : -1, lead && lead.ok ? lead.uc * lead.m : 0, st.unit, st.E[0].x, st.E[1].x, st.E[2].x]); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  await watchArrival();
  await page.goto(`${base}/?sky=1&skydir=star7&arrive=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__arr && window.__arr.length > 3 && window.__arr[window.__arr.length - 1][1] < 0 && window.__arr.some((r) => r[1] >= 0), null, { timeout: 30000 }).catch(() => {});
  await sleep(300);
  { const rows = await page.evaluate(() => window.__arr), fly = rows.filter((r) => r[1] >= 0 && r[2] > 0), end = rows[rows.length - 1], lead0 = fly.length ? fly[0][2] : 0, wall0 = fly.length ? fly[0][3] : 0; let back = 0; for (let i = 1; i < fly.length; i += 1) back = Math.min(back, fly[i][2] - fly[i - 1][2]);
    const home = Math.hypot(end[4] - st0.eye[0], end[5] - st0.eye[1], end[6] - st0.eye[2]);
    out.arrival = { frames: fly.length, lead: lead0 ? end[2] / lead0 : 0, wall: wall0 ? end[3] / wall0 : 0, back, home };
    say('the arrival: through the depth, to the same place', fly.length > 20 && end[2] / lead0 > 1.45 && end[2] / lead0 < 1.7 && end[3] / wall0 > 1.1 && end[3] / wall0 < 1.3 && back > -1e-6 && home < 1e-6, `the family the eye opens on comes ×${fmt(end[2] / lead0, 2)} nearer while the wall behind it comes ×${fmt(end[3] / wall0, 2)} (${fly.length} frames, never back); the eye ends ${fmt(home, 6)} of the sky's units from the resting place it has without an arrival`); }
  await page.goto(`${base}/?sky=1&skydir=star7&arrive=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__arr && window.__arr.some((r) => r[1] > 0.12), null, { timeout: 30000 }).catch(() => {});
  { const r0 = await page.evaluate(() => { const a = window.__SKY__, st = a.W.star, cv = a.wrap.querySelector('canvas'), r = a.wrap.getBoundingClientRect(), was = !!(st.fly && st.fly.arrive), t = st.fly ? st.fly.t : -1;
      cv.dispatchEvent(new WheelEvent('wheel', { deltaX: 3, deltaY: 1, deltaMode: 0, clientX: r.left + 700, clientY: r.top + 400, bubbles: true, cancelable: true })); return { was, t, now: !!st.fly, kind: a.W.hand.kind || '' }; });
    await sleep(700); const r1 = await page.evaluate(() => { const st = window.__SKY__.W.star; return { fly: !!st.fly, rows: window.__arr.slice(-30) }; }), last = r1.rows[r1.rows.length - 1], first = r1.rows[0];
    const stood = Math.hypot(last[4] - first[4], last[5] - first[5], last[6] - first[6]);
    out.arrivalTouch = { was: r0.was, at: r0.t, after: r0.now, kind: r0.kind, stood };
    say('the arrival: a touch ends it', r0.was && !r0.now && !r1.fly && stood < 1, `two fingers touch the pad ${fmt(r0.t * 100, 0)} % of the way in: the arrival has ended in that step and the hand has the sky (${r0.kind || 'no hold'}); the eye does not go on by itself (${fmt(stood, 3)} units in the half second after)`); } }
  /* (c) opened for someone who is not yet looking (?arrive=wait): the sky waits farther back until the pointer first moves */
  { await page.mouse.move(5, 5); await page.goto(`${base}/?sky=1&skydir=star7&arrive=wait`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__arr && window.__arr.some((r) => r[1] >= 0), null, { timeout: 30000 }).catch(() => {});
    await sleep(900); const w0 = await page.evaluate(() => { const fl = window.__SKY__.W.star.fly; return fl ? { t: fl.t, hold: !!fl.hold } : null; });
    await page.mouse.move(640, 420, { steps: 3 }); await sleep(700); const w1 = await page.evaluate(() => { const fl = window.__SKY__.W.star.fly; return fl ? { t: fl.t, hold: !!fl.hold } : { t: 1, hold: false }; });
    out.arrivalWait = { before: w0, after: w1 };
    say('the arrival: it can wait for the eye', !!w0 && w0.hold && w0.t === 0 && !w1.hold && w1.t > 0.1, `opened with ?arrive=wait the sky stands at the beginning of its arrival for as long as nothing moves (0.9 s: ${w0 ? fmt(w0.t * 100, 0) : '?'} % of the way); the pointer moves and it comes (${fmt(w1.t * 100, 0)} % of the way 0.7 s later)`); }

/* ---------------------------------------------------------------- 11. his own hand, 27 Nov: an ordinary kanji of the family in front; out to the whole ring and back */
/* What his recording of 17:16 to 17:20 showed and this probe had not asked: section 7b takes a FIGURE kanji of the family in front, which is drawn two to three times as large
 * as an ordinary member. On an ordinary member the eye could come no nearer than about 85 px of the glyph; the hold was dropped there, a family behind was taken, the eye flew
 * on into it, the kanji was never framed and a pinch back did nothing after. And from the farthest view the fold ran a second behind the fingers. */
{ await open(); const st11 = await state(), all11 = await written();
  const inF = (o) => o.x > 220 && o.x < VW - 260 && o.y > 150 && o.y < VH - 190, pool = all11.filter((o) => o.fam === st11.lead && !o.fig && inF(o)).sort((p, q) => q.cs - p.cs), mem = pool[Math.min(2, pool.length - 1)];
  if (mem) {
    const stg = () => page.evaluate((k) => { const a = window.__SKY__, st = a.W.star, sheet = document.getElementById('sheet'); return { sel: st.sel, cs: st.cs[k], x: st.sx[k] + st.dx[k], y: st.sy[k] + st.dy[k], dive: st.diveZ || 0, unit: st.unit, sheet: !!sheet && sheet.getClientRects().length > 0 && getComputedStyle(sheet).visibility !== 'hidden' }; }, mem.k);
    await page.mouse.move(mem.x, mem.y); await sleep(250); const m0 = await stg(); let m1 = m0, spreads = 0, framed = 0, top = m0.cs;
    while (spreads < 4 && !m1.sheet) { spreads += 1; await wheel(mem.x, mem.y, 0, -Math.log(4.5) * 100 / 40, 40, ['Control'], 'even'); m1 = await stg(); if (m1.sel === mem.k && !framed) framed = spreads; top = Math.max(top, m1.cs); await sleep(650); m1 = await stg(); }   // (one spread of 4.5, the hand lifts, the next)
    await shot('11-member-page'); out.member = { ch: mem.ch, from: m0.cs, top, framed, spreads, sheet: m1.sheet };
    say('his hand: an ordinary kanji of the family in front is framed by the fingers and its page opens', framed > 0 && m1.sheet && spreads <= 3, `${mem.ch} (${fmt(m0.cs, 1)} px, family ${mem.fam}) ${framed ? 'was framed in spread ' + framed : 'was never framed'}, as large as ${fmt(top, 1)} px; its page ${m1.sheet ? 'opened in spread ' + spreads : 'did not open in ' + spreads + ' spreads'}, with no click`);
    if (m1.sheet) { await page.keyboard.press('Escape'); await sleep(1000); const m2 = await stg(), off = Math.hypot(m2.x - mem.x, m2.y - mem.y); await shot('11-member-page-closed');
      say('his hand: the page closed, the sky is where the fingers left it', !m2.sheet && m2.sel === mem.k && off < 14 && Math.abs(m2.cs - top) < 2, `${mem.ch} is ${fmt(m2.cs, 1)} px, ${fmt(off, 1)} px from the pointer, ${m2.sel === mem.k ? 'still framed' : 'no longer framed'}`); }
    for (let i = 0; i < 5; i += 1) { await wheel(mem.x, mem.y, 0, Math.log(4.5) * 100 / 30, 30, ['Control'], 'even'); await sleep(350); }
    const m3 = await stg(); say('his hand: fingers together again lead out', m3.sel < 0 && m3.unit < 12, `nothing is framed (${m3.sel}) and the sky's measure is ${fmt(m3.unit, 1)} (it stood at 778 and would not move)`);
  } else say('his hand: an ordinary kanji of the family in front is framed by the fingers and its page opens', false, 'no ordinary member of the family in front is in view');
  await open(); const fx = VW / 2, fy = VH / 2 - 40, fold = () => page.evaluate(() => { const st = window.__SKY__.W.star; return { at: st.fzS, to: st.fzTo }; });
  await page.mouse.move(fx, fy); for (let i = 0; i < 8 && (await fold()).to < 0.999; i += 1) { await wheel(fx, fy, 0, 4.2, 30, ['Control'], 'even'); await sleep(350); }
  await sleep(2500); const f0 = await fold(); await wheel(fx, fy, 0, -61 / 58, 58, ['Control'], 'even'); const f1 = await fold(); await sleep(1500); const f2 = await fold();
  const made = Math.abs(f2.at - f0.at) > 1e-6 ? (f1.at - f0.at) / (f2.at - f0.at) : 1; out.fold = { f0, f1, f2, made };
  say('his hand: back from the whole ring, the fold keeps up with the fingers', f0.at > 0.99 && f2.at < 0.6 && made > 0.7, `a spread of 1.84 in a second from the farthest view: when the fingers stop the fold has made ${fmt(made * 100, 0)} % of the way it will make (it stood at ${fmt(f1.at, 2)} and came to rest at ${fmt(f2.at, 2)}; on a one-second spring it had made 28 %)`); }

/* ---------------------------------------------------------------- 12. the other orders: the stars step back, the sky of words stands, and it takes a click */
/* From 27 Nov 00:33 to 19:00 a line comment in a patch had switched off the step that fades the stars: pressing 形 音 部 読 changed the order, the hand and the clicks,
 * and left the stars on the screen. Nothing on the screen took a click there (0 of 880 places of a grid), and a pinch moved a camera nobody could see. His hand found it:
 * 16 pinches in a row in 部 at 16:35, five clicks on one spot in 形 at 17:19. No measure of this probe had ever pressed another order. */
{ await open();
  const sealAt = (ch) => page.evaluate((ch) => { const root = window.__SKY__.wrap.getRootNode(); const all = [...root.querySelectorAll('button, [role="button"]')], b = all.find((e) => (e.textContent || '').trim() === ch) || all.find((e) => (e.textContent || '').includes(ch) && (e.textContent || '').trim().length <= 12); if (!b) return null; const r = b.getBoundingClientRect(); return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }, ch);   // (a seal is a button that carries its character, with or without its name beside it)
  const what = () => page.evaluate(() => { const W = window.__SKY__.W, st = W.star, w = window.innerWidth, h = window.innerHeight; let got = 0, n = 0; for (let x = 120; x < w - 170; x += 36) for (let y = 110; y < h - 120; y += 36) { n += 1; if (W.pick(x, y, 5)) got += 1; } return { lens: W.lens, kk: st.kk || 0, hits: (W.hits || []).length, got, n }; });
  const rows = [];
  for (const [ch, lens] of [['形', 'form'], ['音', 'sound'], ['部', 'mean'], ['読', 'read']]) { const s = await sealAt(ch); if (!s) { rows.push({ ch, missing: true }); continue; } await page.mouse.click(s.x, s.y); await sleep(3000); const w = await what(); rows.push({ ch, lens, ...w }); if (ch === '形' || ch === '部') await shot('12-order-' + lens); }
  out.orders = rows;
  say('the other orders: the stars step back and the sky of words takes a click', rows.every((r) => !r.missing && r.lens === [['形', 'form'], ['音', 'sound'], ['部', 'mean'], ['読', 'read']].find((q) => q[0] === r.ch)[1] && r.kk < 0.02 && r.hits > 40 && r.got > 40), rows.map((r) => (r.missing ? `${r.ch}: no seal` : `${r.ch}: stars ${fmt(r.kk * 100, 0)} % drawn, ${r.hits} words take a click, ${r.got} of ${r.n} places of a grid`)).join('; '));
  const sb = await sealAt('星'); if (sb) { await page.mouse.click(sb.x, sb.y); await sleep(3000); } const back = await what();
  say('the other orders: 星 brings the stars back', rows.some((r) => !r.missing && r.lens !== 'star') && back.lens === 'star' && back.kk > 0.99 && back.got > 60, `the stars are ${fmt(back.kk * 100, 0)} % drawn again and ${back.got} of ${back.n} places take a click`); }

/* ---------------------------------------------------------------- 13. the old first screen sleeps under the sky, and wakes when something of it is wanted */
/* Until 27 Nov it ran on under the sky, unseen: about 4,500 style writes a second on its words, the learner's own stars measured again and again (their hidden flag
 * flipped 72 times a second in John's Chrome), each change waking the app's watchers of the page; in his browser, which holds a real study record, the page was laid out
 * twice every 250 ms and the picture froze 40 to 50 ms each time. A test browser showed nothing of that, so this measure asks for what a test browser CAN show:
 * that nothing of the old screen changes while it sleeps, that the level control wakes it, and that it sleeps again with the sky whole. */
{ await open(); await sleep(7200);
  await page.evaluate(() => { window.__old = 0; new MutationObserver((l) => { window.__old += l.length; }).observe(document.querySelector('#drift-layer > #sky'), { subtree: true, attributes: true, childList: true }); });
  const wordsNow = () => page.evaluate(() => [...document.querySelectorAll('#drift-layer #sky > .word .base')].map((e) => e.textContent.trim()).join('|'));
  const take = () => page.evaluate(() => { const n = window.__old; window.__old = 0; const l = document.getElementById('drift-layer'); return { n, active: l.classList.contains('active'), inert: l.inert, words: document.querySelectorAll('#drift-layer #sky > .word').length, sky: !!(window.__SKY__ && window.__SKY__.W.star.ok) }; });
  const w0 = await wordsNow(); await take(); await sleep(3000); const q0 = await take();
  say('the old screen: asleep under the sky, it changes nothing in the page', q0.n === 0 && q0.active && !q0.inert && q0.words > 8 && q0.sky, `${q0.n} changes of its words and stars in 3 s (awake it makes thousands a second); its ${q0.words} words are still in the page; the layer the sky lives in is ${q0.active && !q0.inert ? 'as the app left it' : 'NOT as the app left it'}`);
  const lv = await page.evaluate(() => { const r = document.getElementById('lvl').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.3 }; });
  await page.mouse.click(lv.x, lv.y); await sleep(2600); const q1 = await take(), w1 = await wordsNow(); await sleep(3400); await take(); await sleep(3000); const q2 = await take();
  out.oldScreen = { asleep: q0, woke: q1, again: q2, wordsChanged: w1 !== w0 };
  say('the old screen: the level control wakes it, and it sleeps again', q1.n > 200 && w1 !== w0 && q2.n === 0 && q2.active && !q2.inert && q2.sky, `a press on the level control: ${q1.n} changes in 2.6 s and ${w1 !== w0 ? 'another set of words' : 'the SAME words'}; then asleep again (${q2.n} changes in 3 s), the sky ${q2.sky ? 'whole' : 'NOT whole'}`); }

if (errs.length) say('no page error', false, errs.slice(0, 3).join(' | ')); else say('no page error', true, 'none');
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 1));
await browser.close();
const bad = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - bad} of ${results.length} measures hold`);
process.exit(bad ? 1 : 0);
