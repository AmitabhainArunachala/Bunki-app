// The sky's hand, measured. A muted instrument of the author of sky/star6's hand (2026-11-24): not a gate, and no check list runs it.
// It opens Star Sky 6 on a served build, sends every kind of input once from inside the page (a mouse wheel, a Mac mouse wheel, Safari's
// trackpad pinch, a touch while the sky still glides, two fingers on glass, a drag and its glide, another order), prints what happened beside
// what should, and then measures seven trackpad strokes frame by frame: how far the star the stroke began on went, and whether it ever went back.
// (Since 2026-11-25 two fingers carry what stands under the POINTER, frame by frame: the star a long stroke began on leaves the pointer and then passes
// slower than the fingers, as this eye shows the edge of the view. How closely the sky stays with the hand is measured by sky-hold-probe.mjs.)
// A real hand on a real trackpad is the only judge of how it feels; this tells whether the directions, the measures and the states are right.
//   node prototypes/corridor/tools/sky-nav-probe.mjs --base http://127.0.0.1:PORT [--out file.json]
// Silent by its own file: the browser is started muted and nothing here plays or speaks.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const a = process.argv.slice(2); const one = (n, d) => { const i = a.lastIndexOf(n); return i >= 0 ? a[i + 1] : d; };
const base = one('--base'); if (!base) { console.error('need --base'); process.exit(2); }
const W = 1440, H = 900;
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'en-US', serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { const P = HTMLMediaElement.prototype, play = P.play; P.play = function () { this.muted = true; this.volume = 0; return play.call(this); }; if (window.speechSynthesis) window.speechSynthesis.speak = () => {}; localStorage.setItem('bunki-prototype-intro', '1'); localStorage.setItem('kairo-word-ladder-demo-v1', '1'); } catch (e) {} });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
const fresh = async (q = '') => { await page.goto(base + '/?sky=1&skydir=star6' + q, { waitUntil: 'load' }); await page.waitForTimeout(6500); try { await page.getByRole('button', { name: 'OK', exact: true }).click({ timeout: 600 }); } catch (e) {} await page.waitForTimeout(400);
  await page.evaluate(() => { const A = window.__SKY__, Wd = A.W, st = Wd.star, cv = A.canvas, r = A.wrap.getBoundingClientRect(); const T = window.__t = {};
    T.frames = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); requestAnimationFrame(f); });
    T.wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    T.near = (x, y) => { let best = -1, bd = 1e9; for (const k of st.hits) { const d = Math.hypot(st.sx[k] - x, st.sy[k] - y); if (d < bd && st.ss[k] > 0) { bd = d; best = k; } } return best; };
    T.snap = (k) => ({ x: st.sx[k], y: st.sy[k], s: st.ss[k], yaw: Wd.cam.a + Wd.cam.yaw.x, pitch: Wd.cam.pitch.x, fz: st.fz.x, sel: st.sel, offZ: Wd.cam.offZ.x, a: Wd.cam.a, ov: Wd.tgt.ov });
    T.wheel = (x, y, dx, dy, o = {}) => cv.dispatchEvent(new WheelEvent('wheel', Object.assign({ deltaX: dx, deltaY: dy, deltaMode: 0, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true }, o)));
    T.ptr = (type, id, x, y, kind = 'mouse') => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: kind, isPrimary: id === 1, clientX: r.left + x, clientY: r.top + y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
    T.gest = (type, scale, x, y) => { const e = new Event(type, { bubbles: true, cancelable: true }); e.scale = scale; e.clientX = r.left + x; e.clientY = r.top + y; cv.dispatchEvent(e); return e.defaultPrevented; }; }); };
const rows = []; const row = (name, want, got, ok) => rows.push([ok ? 'ok  ' : 'FAIL', name, want, got]);
const f2 = (v) => +v.toFixed(2);

await fresh();
let r = await page.evaluate(async () => { const T = window.__t, k = T.near(720, 405), s0 = T.snap(k); for (let i = 0; i < 3; i++) { T.wheel(720, 405, 0, -100); await T.wait(110); } await T.wait(900); const s1 = T.snap(k); for (let i = 0; i < 3; i++) { T.wheel(720, 405, 0, 100); await T.wait(110); } await T.wait(900); return [s0, s1, T.snap(k)]; });
row('mouse wheel away from him, 3 notches of 100', 'nearer, no turn', `size x${f2(r[1].s / r[0].s)}, turned ${f2(r[1].yaw - r[0].yaw)}`, r[1].s / r[0].s > 1.3 && Math.abs(r[1].yaw - r[0].yaw) < 0.01);
row('mouse wheel toward him, 3 notches of 100', 'back where it was', `size x${f2(r[2].s / r[0].s)}`, Math.abs(r[2].s / r[0].s - 1) < 0.12);

await fresh();
r = await page.evaluate(async () => { const T = window.__t, k = T.near(720, 405), s0 = T.snap(k), N = 4.000244140625; for (const m of [1, 2, 5, 9, 9, 5, 2, 1]) { T.wheel(720, 405, 0, -N * m); await T.wait(30); } await T.wait(900); return [s0, T.snap(k)]; });
row('Mac mouse wheel away (steps of 4.0002)', 'nearer, no tilt', `size x${f2(r[1].s / r[0].s)}, tilted ${f2(r[1].pitch - r[0].pitch)}`, r[1].s / r[0].s > 1.3 && Math.abs(r[1].pitch - r[0].pitch) < 0.02);

await fresh();
r = await page.evaluate(async () => { const T = window.__t, k = T.near(720, 405), s0 = T.snap(k); const p = []; p.push(T.gest('gesturestart', 1, 720, 405)); for (const sc of [1.05, 1.12, 1.25, 1.4, 1.6, 1.8, 2.0]) { p.push(T.gest('gesturechange', sc, 720, 405)); await T.frames(2); } p.push(T.gest('gestureend', 2, 720, 405)); await T.wait(900); return [s0, T.snap(k), p.every(Boolean)]; });
row("Safari's trackpad pinch open to 2x", 'about twice as near; the page itself not enlarged', `size x${f2(r[1].s / r[0].s)}, page zoom prevented: ${r[2]}`, r[1].s / r[0].s > 1.5 && r[1].s / r[0].s < 2.9 && r[2]);

await fresh();
r = await page.evaluate(async () => { const T = window.__t, A = window.__SKY__, st = A.W.star, k = T.near(980, 380), s0 = T.snap(k);
  for (let i = 0; i < 12; i++) { T.wheel(720, 405, 14, 0); await T.frames(1); }                       // a stroke sideways
  let v = 14; const tail = async (n) => { for (let i = 0; i < n; i++) { v *= 0.95; T.wheel(720, 405, Math.max(1, Math.round(v)), 0); await T.frames(1); } };
  await tail(6); const k2 = T.near(900, 400), b = T.snap(k2); T.ptr('pointerdown', 1, b.x, b.y); T.ptr('pointerup', 1, b.x, b.y); await tail(70);   // he touches a star while the sky still glides
  await T.wait(900); const c = T.snap(k2); T.wheel(720, 405, 30, 0); await T.frames(2); T.wheel(720, 405, 30, 0); await T.wait(300); const d = T.snap(k2);
  return [b, c, d, st.sel === k2, A.W.D.kanji[k2][0]]; });
row('a star touched while the stroke still glides', 'the star comes to the middle and stays chosen', `${r[4]} chosen: ${r[3]}, stands at ${Math.round(r[1].x)}, ${Math.round(r[1].y)}`, r[3] && Math.abs(r[1].x - 720) < 60);
row('a new stroke after that', 'the hand has the sky again', `star moved ${Math.round(r[2].x - r[1].x)} px for 60`, Math.abs((r[2].x - r[1].x) + 60) < 25);

await fresh();
r = await page.evaluate(async () => { const T = window.__t, k = T.near(720, 405), s0 = T.snap(k);
  T.ptr('pointerdown', 11, 660, 405, 'touch'); T.ptr('pointerdown', 12, 780, 405, 'touch');
  for (let i = 1; i <= 20; i++) { T.ptr('pointermove', 11, 660 - i * 3 + i * 2, 405 + i * 2, 'touch'); T.ptr('pointermove', 12, 780 + i * 3 + i * 2, 405 + i * 2, 'touch'); await T.frames(1); }
  T.ptr('pointerup', 11, 0, 0, 'touch'); T.ptr('pointerup', 12, 0, 0, 'touch'); await T.wait(900); return [s0, T.snap(k)]; });
{ const z = r[1].s / r[0].s, wx = 760 + (r[0].x - 720) * z, wy = 445 + (r[0].y - 405) * z; row('two fingers on glass: apart by 2x, and 40 px right and down', `nearer, and the place between them carried: star near ${Math.round(wx)}, ${Math.round(wy)}`, `size x${f2(z)}, star at ${Math.round(r[1].x)}, ${Math.round(r[1].y)}`, z > 1.4 && Math.hypot(r[1].x - wx, r[1].y - wy) < 40); }

await fresh();
r = await page.evaluate(async () => { const T = window.__t, k = T.near(720, 405), s0 = T.snap(k);
  T.ptr('pointerdown', 1, 720, 405); for (let i = 1; i <= 20; i++) { T.ptr('pointermove', 1, 720 - i * 10, 405 + i * 4); await T.frames(1); } const s1 = T.snap(k); T.ptr('pointerup', 1, 520, 485); await T.wait(1200); return [s0, s1, T.snap(k)]; });
row('a drag of 200 px left and 80 down', 'the star goes with the hand', `moved ${Math.round(r[1].x - r[0].x)}, ${Math.round(r[1].y - r[0].y)}`, Math.abs((r[1].x - r[0].x) + 200) < 50 && Math.abs((r[1].y - r[0].y) - 80) < 40);
row('let go at speed', 'it glides on the same way and comes to rest', `glided ${Math.round(r[2].x - r[1].x)}, ${Math.round(r[2].y - r[1].y)}`, r[2].x < r[1].x - 20 && r[2].x > r[1].x - 900);

await fresh();
r = await page.evaluate(async () => { const T = window.__t, A = window.__SKY__, Wd = A.W; A.setLens('mean'); await T.wait(2600); const s0 = T.snap(0);
  for (let i = 0; i < 20; i++) { T.wheel(720, 405, 10, 0); await T.frames(1); } await T.wait(500); const s1 = T.snap(0);
  for (let i = 0; i < 20; i++) { T.wheel(720, 405, 0, 10); await T.frames(1); } await T.wait(500); const s2 = T.snap(0);
  for (let i = 0; i < 10; i++) { T.wheel(720, 405, 0, -8, { ctrlKey: true }); await T.frames(1); } await T.wait(900); const s3 = T.snap(0); return [s0, s1, s2, s3, Wd.lens]; });
row('the order 部: two fingers sideways', 'the eye travels round the ring', `travelled ${f2(r[1].a - r[0].a)} rad`, r[1].a - r[0].a > 0.02);
row('the order 部: two fingers up', 'the eye looks down a little, no flight', `tilted ${f2(r[2].pitch - r[1].pitch)}, flew ${Math.round(r[2].offZ - r[1].offZ)}`, r[2].pitch < r[1].pitch - 0.05 && Math.abs(r[2].offZ - r[1].offZ) < 5);
row('the order 部: pinch open', 'deeper', `flew ${Math.round(r[3].offZ - r[2].offZ)}`, r[3].offZ - r[2].offZ > 100);

// spec: { x, y, dx, dy, T (s of touch), glide (bool), ctrl (bool), hz }
const stroke = (spec) => page.evaluate((sp) => new Promise((done) => {
  const A = window.__SKY__, Wd = A.W, st = Wd.star, cv = A.canvas, r = A.wrap.getBoundingClientRect();
  let best = -1, bd = 1e9; for (const k of st.hits) { const d = Math.hypot(st.sx[k] - sp.x, st.sy[k] - sp.y); if (d < bd && st.ss[k] > 0) { bd = d; best = k; } }
  const ev = []; const n = Math.round(sp.T * sp.hz); let s = 0; const w = []; for (let i = 0; i < n; i++) { const q = Math.sin(Math.PI * (i + 0.5) / n) ** 1.2; w.push(q); s += q; }
  for (let i = 0; i < n; i++) ev.push([i / sp.hz * 1000, sp.dx * w[i] / s, sp.dy * w[i] / s]);
  if (sp.glide && !sp.ctrl) { const v0x = sp.dx / n * 1.3 * (sp.hz / 60), v0y = sp.dy / n * 1.3 * (sp.hz / 60); for (let t = 0; t < 1.6; t += 1 / 60) { const k = Math.exp(-t / 0.33), ex = Math.round(v0x * k), ey = Math.round(v0y * k); if (Math.hypot(v0x * k, v0y * k) < 0.5) break; ev.push([sp.T * 1000 + t * 1000, ex, ey]); } }
  const f = [], got = [0, 0]; let i = 0, t0 = 0, endAt = ev[ev.length - 1][0] + 900;
  const tick = (t) => { if (!t0) t0 = t; const el = t - t0; while (i < ev.length && ev[i][0] <= el) { const e = ev[i++]; got[0] += e[1]; got[1] += e[2]; cv.dispatchEvent(new WheelEvent('wheel', { deltaX: e[1], deltaY: e[2], deltaMode: 0, clientX: r.left + sp.x, clientY: r.top + sp.y, ctrlKey: !!sp.ctrl, bubbles: true, cancelable: true })); }
    f.push([t, st.sx[best], st.sy[best], st.ss[best], Wd.cam.a + Wd.cam.yaw.x, Wd.cam.pitch.x, st.fz.x]); if (el < endAt) requestAnimationFrame(tick); else done({ f, got, ch: Wd.D.kanji[best] ? Wd.D.kanji[best][0] : '?' }); };
  requestAnimationFrame(tick); }), spec);
const stat = (r) => { const f = r.f, dt = []; for (let i = 1; i < f.length; i++) dt.push(f[i][0] - f[i - 1][0]); const srt = dt.slice().sort((p, q) => p - q), pc = (p) => srt[Math.min(srt.length - 1, Math.floor(p * srt.length))];
  const dxs = [], dys = []; for (let i = 1; i < f.length; i++) { dxs.push(f[i][1] - f[i - 1][1]); dys.push(f[i][2] - f[i - 1][2]); }
  const flips = (v) => { let n = 0, last = 0; for (const d of v) { if (Math.abs(d) < 0.25) continue; const sg = Math.sign(d); if (last && sg !== last) n += 1; last = sg; } return n; };
  const jerk = (v) => { let s2 = 0, n = 0; for (let i = 2; i < v.length; i++) { const j = v[i] - 2 * v[i - 1] + v[i - 2]; s2 += j * j; n += 1; } return n ? Math.sqrt(s2 / n) : 0; };
  const L = f.length - 1, mv = [f[L][1] - f[0][1], f[L][2] - f[0][2]];
  return { star: r.ch, frames: f.length, received: r.got.map((v) => +v.toFixed(1)), starMovedPx: mv.map((v) => +v.toFixed(1)), follows: [Math.abs(r.got[0]) > 1 ? +(mv[0] / -r.got[0]).toFixed(2) : null, Math.abs(r.got[1]) > 1 ? +(mv[1] / -r.got[1]).toFixed(2) : null],
    size: +(f[L][3] / f[0][3]).toFixed(3), reversals: [flips(dxs), flips(dys)], jerk: [+jerk(dxs).toFixed(2), +jerk(dys).toFixed(2)], frameMs: { p95: +pc(0.95).toFixed(1), max: +srt[srt.length - 1].toFixed(1), over25: dt.filter((d) => d > 25).length } }; };
const out = {}; const cx = W / 2, cy = H * 0.45;
const cases = [
  ['1 two fingers sideways, 300 px, with glide', { dx: 300, dy: 0, T: 0.28, glide: true }],
  ['2 two fingers up, 300 px, with glide', { dx: 0, dy: 300, T: 0.28, glide: true }],
  ['3 two fingers down, 300 px, with glide', { dx: 0, dy: -300, T: 0.28, glide: true }],
  ['4 diagonal, 220 and 200 px, with glide', { dx: 220, dy: 200, T: 0.28, glide: true }],
  ['5 slow small stroke, 60 px sideways', { dx: 60, dy: 0, T: 0.5, glide: false }],
  ['6 pinch open (ctrl wheel -60)', { dx: 0, dy: -60, T: 0.28, ctrl: true }],
  ['7 pinch close (ctrl wheel +60)', { dx: 0, dy: 60, T: 0.28, ctrl: true }],
];
for (const [name, sp] of cases) { await fresh(); const r = await stroke(Object.assign({ x: cx, y: cy, hz: 120 }, sp)); out[name] = stat(r); }

for (const x of rows) console.log(x[0], x[1].padEnd(60), '| want:', x[2].padEnd(56), '| got:', x[3]);
console.log('');
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(46), 'page got', String(v.received).padEnd(12), 'the star it began on moved', String(v.starMovedPx).padEnd(18), 'of the fingers', String(v.follows).padEnd(14), 'went back', String(v.reversals), 'frame p95', v.frameMs.p95, 'ms');
if (errs.length) console.log('page errors:', JSON.stringify(errs));
if (one('--out')) writeFileSync(one('--out'), JSON.stringify({ errs, rows, out }, null, 1));
await browser.close();
process.exit(rows.every((x) => x[0].startsWith('ok')) && !errs.length ? 0 : 1);
