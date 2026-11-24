// The sky's hold, measured frame by frame. A muted instrument of the author of sky/star6's hand (2026-11-25): not a gate, and no check list runs it.
// sky-nav-probe.mjs tells whether every kind of input does the right thing; this tells how closely the sky stays with the hand while it does.
//   drags    in every frame of a drag, and after it is let go, how far the star that was taken stands from the pointer (a hand that holds: 0 px)
//   strokes  two fingers on a trackpad: how far the sky passed under the resting pointer against how far the fingers went, read from the star
//            that stood nearest the pointer in each frame (within 110 px; a coarse measure, a few per cent), the star the stroke began on,
//            and whether the eye itself ever turned or tilted back (a star may: its family changes size as it comes forward or falls back)
//   throws   a drag let go at speed: the pace of the star he held in the frames before and after, how far it glided, whether it ever went back
//   touches  a click, and a finger's touch that trembles or slides a few px: is the star under it chosen
// A real hand on a real trackpad or on glass is the only judge of how it feels.
//   node prototypes/corridor/tools/sky-hold-probe.mjs --base http://127.0.0.1:PORT [--out file.json] [--only drags,strokes,throws,touches]
// Silent by its own file: the browser is started muted and nothing here plays or speaks.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const a = process.argv.slice(2); const one = (n, d) => { const i = a.lastIndexOf(n); return i >= 0 ? a[i + 1] : d; };
const base = one('--base'); if (!base) { console.error('need --base'); process.exit(2); }
const only = one('--only', ''), want = (k) => !only || only.split(',').includes(k);
const W = 1440, H = 900;
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'en-US', serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { const P = HTMLMediaElement.prototype, play = P.play; P.play = function () { this.muted = true; this.volume = 0; return play.call(this); }; if (window.speechSynthesis) window.speechSynthesis.speak = () => {}; localStorage.setItem('bunki-prototype-intro', '1'); localStorage.setItem('kairo-word-ladder-demo-v1', '1'); } catch (e) {} });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
const fresh = async () => { await page.goto(base.replace(/\/$/, '') + '/?sky=1&skydir=star6', { waitUntil: 'load' }); await page.waitForTimeout(6500); try { await page.getByRole('button', { name: 'OK', exact: true }).click({ timeout: 600 }); } catch (e) {} await page.waitForTimeout(500); };

// An entry of rec holds the hand after its last event and the star as the frame after that event drew it: the two belong together, whichever of the page's two frame callbacks runs first.
const drag = (spec) => page.evaluate((sp) => new Promise((done) => {
  const A = window.__SKY__, Wd = A.W, st = Wd.star, cv = A.canvas, r = A.wrap.getBoundingClientRect();
  let k = -1, bd = 1e9; for (const q of st.hits) { const d = Math.hypot(st.sx[q] - sp.x, st.sy[q] - sp.y); if (d < bd && st.ss[q] > 0 && st.cs[q] > 11) { bd = d; k = q; } }
  const x0 = st.sx[k], y0 = st.sy[k], kind = sp.kind || 'mouse', size0 = st.cs[k];
  const ptr = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: kind, isPrimary: true, clientX: r.left + x, clientY: r.top + y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
  const pts = []; for (let i = 1; i <= sp.n; i++) { const q = i / sp.n, e = sp.ease ? q * q * (3 - 2 * q) : q, wb = sp.wob || 0; pts.push([x0 + sp.dx * e + wb * Math.sin(q * 12.566), y0 + sp.dy * e + wb * Math.cos(q * 12.566) - wb]); }
  const rec = []; let i = 0, restF = sp.rest == null ? 20 : sp.rest, px = x0, py = y0, upAt = -1;
  ptr('pointerdown', x0, y0);
  const tick = () => { rec.push([px - x0, py - y0, st.sx[k] - x0, st.sy[k] - y0, Wd.cam.a + Wd.cam.yaw.x, Wd.cam.pitch.x]);
    if (i < pts.length) { [px, py] = pts[i++]; ptr('pointermove', px, py); requestAnimationFrame(tick); return; }
    if (restF-- > 0) { requestAnimationFrame(tick); return; }
    if (upAt < 0) { upAt = rec.length; ptr('pointerup', px, py); }
    if (rec.length - upAt < (sp.after || 80)) requestAnimationFrame(tick); else done({ ch: Wd.D.kanji[k] ? Wd.D.kanji[k][0] : '?', rec, upAt, hand: [px - x0, py - y0], size: st.cs[k] / size0 }); };
  requestAnimationFrame(tick);
}), spec);
const stroke = (spec) => page.evaluate((sp) => new Promise((done) => {
  const A = window.__SKY__, Wd = A.W, st = Wd.star, cv = A.canvas, r = A.wrap.getBoundingClientRect();
  let k = -1, bd = 1e9; for (const q of st.hits) { const d = Math.hypot(st.sx[q] - sp.x, st.sy[q] - sp.y); if (d < bd && st.ss[q] > 0 && st.cs[q] > 11) { bd = d; k = q; } }
  const x0 = st.sx[k], y0 = st.sy[k];
  const ev = [], n = Math.round(sp.T * sp.hz); let s = 0; const w = []; for (let i = 0; i < n; i++) { const q = Math.sin(Math.PI * (i + 0.5) / n) ** 1.2; w.push(q); s += q; }
  for (let i = 0; i < n; i++) ev.push([i / sp.hz * 1000, sp.dx * w[i] / s, sp.dy * w[i] / s]);
  if (sp.glide) { const v0x = sp.dx / n * 1.3 * (sp.hz / 60), v0y = sp.dy / n * 1.3 * (sp.hz / 60); for (let t = 0; t < 1.6; t += 1 / 60) { const g = Math.exp(-t / 0.33), ex = Math.round(v0x * g), ey = Math.round(v0y * g); if (Math.hypot(v0x * g, v0y * g) < 0.5) break; ev.push([sp.T * 1000 + t * 1000, ex, ey]); } }   // (the system's own glide after the fingers lift)
  const got = [0, 0], cov = [0, 0], odo = [0, 0], line = []; let i = 0, t0 = 0, prev = null, had = false; const endAt = ev[ev.length - 1][0] + 1100;
  const nearest = () => { let b = -1, d0 = 110; for (const q of st.hits) { const d = Math.hypot(st.sx[q] - sp.x, st.sy[q] - sp.y); if (d < d0 && st.ss[q] > 0) { d0 = d; b = q; } } return b; };   // (a star within 110 px of the pointer, or none: a far star does not tell how the sky passes here)
  const tick = (t) => { if (!t0) t0 = t; const el = t - t0;
    if (prev && st.ss[prev.k] > 0) { odo[0] += st.sx[prev.k] - prev.x; odo[1] += st.sy[prev.k] - prev.y; } { const q = nearest(); prev = q >= 0 ? { k: q, x: st.sx[q], y: st.sy[q] } : null; had = !!prev; }
    line.push([Wd.cam.a + Wd.cam.yaw.x, Wd.cam.pitch.x]);
    while (i < ev.length && ev[i][0] <= el) { const e = ev[i++]; got[0] += e[1]; got[1] += e[2]; if (had) { cov[0] += e[1]; cov[1] += e[2]; } cv.dispatchEvent(new WheelEvent('wheel', { deltaX: e[1], deltaY: e[2], deltaMode: 0, clientX: r.left + sp.x, clientY: r.top + sp.y, bubbles: true, cancelable: true })); }
    if (el < endAt) requestAnimationFrame(tick); else done({ ch: Wd.D.kanji[k] ? Wd.D.kanji[k][0] : '?', fingers: [-got[0], -got[1]], cov: [-cov[0], -cov[1]], odo, first: [st.sx[k] - x0, st.sy[k] - y0], line }); };
  requestAnimationFrame(tick);
}), spec);
const touch = (spec) => page.evaluate((sp) => new Promise((done) => {
  const A = window.__SKY__, Wd = A.W, st = Wd.star, cv = A.canvas, r = A.wrap.getBoundingClientRect();
  let k = -1, bd = 1e9; for (const q of st.hits) { const d = Math.hypot(st.sx[q] - sp.x, st.sy[q] - sp.y); if (d < bd && st.ss[q] > 0 && st.cs[q] > 14) { bd = d; k = q; } }
  const x0 = st.sx[k], y0 = st.sy[k];
  const ptr = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: sp.kind, isPrimary: true, clientX: r.left + x, clientY: r.top + y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
  ptr('pointerdown', x0, y0); let i = 0; const tick = () => { if (i < sp.path.length) { const p = sp.path[i++]; ptr('pointermove', x0 + p[0], y0 + p[1]); requestAnimationFrame(tick); return; } const last = sp.path[sp.path.length - 1]; ptr('pointerup', x0 + last[0], y0 + last[1]); setTimeout(() => done({ ch: Wd.D.kanji[k][0], chosen: st.sel === k }), 1500); };
  requestAnimationFrame(tick);
}), spec);

const rows = [], out = { base, drags: {}, strokes: {}, throws: {}, touches: {} }; const row = (ok, name, got) => rows.push([ok ? 'ok  ' : 'FAIL', name, got]);
const f1 = (v) => +v.toFixed(1), cx = W / 2, cy = H * 0.45, flips = (v, lim = 0.3) => { let n = 0, last = 0; for (const d of v) { if (Math.abs(d) < lim) continue; const sg = Math.sign(d); if (last && sg !== last) n += 1; last = sg; } return n; };

if (want('drags')) for (const [name, sp] of [
  ['drag 200 left and 80 down, from the middle', { x: cx, y: cy, dx: -200, dy: 80, n: 20 }],
  ['drag 420 right, a star of the family at the left', { x: 250, y: 560, dx: 420, dy: 0, n: 40, ease: true }],
  ['drag 240 up, from the middle', { x: cx, y: cy + 120, dx: 0, dy: -240, n: 24 }],
  ['drag 240 down, from the middle', { x: cx, y: cy - 60, dx: 0, dy: 240, n: 24 }],
  ['slow drag with a wobble, 300 left', { x: cx + 150, y: cy, dx: -300, dy: 0, n: 90, wob: 14 }],
  ['one finger on glass, 260 left and 120 up', { x: cx, y: cy, dx: -260, dy: -120, n: 26, kind: 'touch' }],
  ['drag 500 left, a star of the family at the right', { x: 1220, y: 480, dx: -500, dy: 40, n: 50, ease: true }],
]) { await fresh(); const r = await drag(sp); let worst = 0, sum = []; for (let i = 0; i < r.upAt; i++) { const e = Math.hypot(r.rec[i][2] - r.rec[i][0], r.rec[i][3] - r.rec[i][1]); worst = Math.max(worst, e); sum.push(e); } sum.sort((p, q) => p - q);
  const L = r.rec[r.rec.length - 1], end = Math.hypot(L[2] - r.hand[0], L[3] - r.hand[1]); out.drags[name] = { star: r.ch, hand: r.hand.map(f1), worst: f1(worst), median: f1(sum[sum.length >> 1]), afterLetGo: f1(end), size: +r.size.toFixed(2) };
  row(worst <= 1 && end <= 1, name, `${r.ch}: from the pointer ${f1(sum[sum.length >> 1])} px in the middle frame, ${f1(worst)} px at the worst, ${f1(end)} px a second after it was let go (its family then x${r.size.toFixed(2)})`); }

if (want('strokes')) for (const [name, sp, onStar] of [
  ['two fingers sideways, 761 px with their glide', { dx: 300, dy: 0, T: 0.28, glide: true }],
  ['two fingers up, 761 px with their glide', { dx: 0, dy: 300, T: 0.28, glide: true }],
  ['two fingers down, 761 px with their glide', { dx: 0, dy: -300, T: 0.28, glide: true }],
  ['two fingers on the slant, 554 and 503 px with their glide', { dx: 220, dy: 200, T: 0.28, glide: true }],
  ['a slow small stroke, 60 px sideways', { dx: 60, dy: 0, T: 0.5 }, true],
  ['a slow long stroke, 400 px sideways', { dx: -400, dy: 0, T: 1.4 }],
  ['a slow stroke, 150 px left and 200 up', { dx: 150, dy: 200, T: 1.0 }, true],
]) { await fresh(); const r = await stroke(Object.assign({ x: cx, y: cy, hz: 120 }, sp)); const ax = Math.abs(r.fingers[0]) >= Math.abs(r.fingers[1]) ? 0 : 1, ratio = Math.abs(r.cov[ax]) > 40 ? r.odo[ax] / r.cov[ax] : null;
  const dv = [[], []]; for (let i = 1; i < r.line.length; i++) { dv[0].push(r.line[i][0] - r.line[i - 1][0]); dv[1].push(r.line[i][1] - r.line[i - 1][1]); } const back = flips(dv[ax], 2e-5), firstErr = Math.hypot(r.first[0] - r.fingers[0], r.first[1] - r.fingers[1]);
  out.strokes[name] = { star: r.ch, fingers: r.fingers.map(f1), fingersWhileAStarStoodNear: r.cov.map(f1), skyUnderThePointer: r.odo.map(f1), ratio: ratio == null ? null : +ratio.toFixed(3), starItBeganOn: r.first.map(f1), wentBack: back };
  row(ratio != null && Math.abs(ratio - 1) <= 0.09 && back === 0 && (!onStar || firstErr <= 1.5), name, `fingers ${r.fingers.map(f1)}; while a star stood near the pointer they went ${r.cov.map(f1)} and the sky there ${r.odo.map(f1)} (x${ratio == null ? '?' : ratio.toFixed(3)}); the star it began on, ${r.ch}, went ${r.first.map(f1)}${onStar ? ` (${f1(firstErr)} px from the fingers)` : ''}; the eye went back ${back}`); }

if (want('throws')) for (const [name, sp] of [
  ['one finger thrown left at 1,500 px a second', { x: cx, y: cy, dx: -150, dy: 0, n: 6, kind: 'touch', rest: 0, after: 150 }],
  ['a mouse thrown left at 720 px a second', { x: cx, y: cy, dx: -120, dy: 0, n: 10, rest: 0, after: 150 }],
  ['one finger thrown up at 1,200 px a second', { x: cx, y: cy + 15, dx: 0, dy: -120, n: 6, kind: 'touch', rest: 0, after: 150 }],
  ['a slow drag let go while it moves, 180 px a second', { x: cx, y: cy, dx: -90, dy: 0, n: 30, kind: 'touch', rest: 0, after: 150 }],
]) { await fresh(); const r = await drag(sp); const ax = Math.abs(sp.dx) >= Math.abs(sp.dy) ? 2 : 3, u = r.upAt, p = r.rec, pace = (i) => p[i][ax] - p[i - 1][ax], before = pace(u - 1), after = pace(u + 1), g = []; for (let i = u + 1; i < p.length; i++) g.push(pace(i));
  const eye = []; for (let i = u + 1; i < p.length; i++) eye.push(p[i][ax + 2] - p[i - 1][ax + 2]);
  const glided = p[p.length - 1][ax] - p[u - 1][ax], back = flips(eye, 2e-5), rest = g.findIndex((v, i) => i > 2 && g.slice(i, i + 6).every((q) => Math.abs(q) < 0.15));
  out.throws[name] = { star: r.ch, paceBefore: f1(before), paceAfter: f1(after), glided: f1(glided), wentBack: back, atRestAfterFrames: rest };
  row(after / before > 0.85 && after / before < 1.03 && back === 0 && rest > 0, name, `${r.ch}: ${f1(before)} px a frame before it was let go, ${f1(after)} after; glided ${f1(glided)} px and came to rest in ${rest} frames; the eye went back ${back}`); }

if (want('touches')) for (const [name, sp] of [
  ['a click, no movement', { x: cx, y: cy, kind: 'mouse', path: [[0, 0]] }],
  ['a finger that trembles (its path 9 px, ending 2 px off)', { x: cx, y: cy, kind: 'touch', path: [[1, 1], [2, 0], [1, -1], [2, 1], [1, 2], [2, 1]] }],
  ['a finger that slides 5 px', { x: cx, y: cy, kind: 'touch', path: [[2, 1], [4, 2], [5, 2]] }],
  ['a click that slides 3 px', { x: cx, y: cy, kind: 'mouse', path: [[1, 1], [2, 2], [3, 2]] }],
  ['a touch right after another star was touched once before (its word lies beside it)', { x: cx, y: cy, kind: 'touch', path: [[1, 1], [2, 1]] }],
]) { await fresh(); const r = await touch(sp); out.touches[name] = r; row(r.chosen, name, `${r.ch} chosen: ${r.chosen}`); }

for (const x of rows) console.log(x[0], x[1].padEnd(78), '|', x[2]);
if (errs.length) console.log('page errors:', JSON.stringify(errs));
out.errs = errs; out.rows = rows; if (one('--out')) writeFileSync(one('--out'), JSON.stringify(out, null, 1));
await browser.close();
process.exit(rows.every((x) => x[0].startsWith('ok')) && !errs.length ? 0 : 1);
