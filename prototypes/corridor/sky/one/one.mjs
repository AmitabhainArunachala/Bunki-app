/* ONE SKY: THE BARE CORE (28 Nov 2026). A study beside the app's sky; it replaces nothing.
 *
 * John, 28 Nov: "the navigation is still a terrible expereince. are you sure we are using the right type of code, tools, princpliels?"; and of the two earlier skies:
 * "star sky 6 was supposed to have the ocnstelations but organicaly woven in to the wky as a whiole. not jaggedly placed."
 *
 * What this file holds to, and nothing else:
 *  1. THE WORLD NEVER MOVES. Every kanji has one place for good. The places are made once, when the page loads, from the sky's own file (sky-stars.json) by a fixed rule with
 *     no chance in it: ONE ROUND SKY. The band of eight realms is laid round a disc of the same area (clockwise from the top, as a clock reads); each family stands upright in it
 *     with its figure as the file draws it; and the rarer kanji, which the file keeps in a ring close round each figure (half of that sky is empty: measured), are let spread
 *     until the gaps between families are filled and every kanji has room for its own words. A figure among stars, in one field.
 *  2. THE EYE LOOKS STRAIGHT DOWN AND NEVER TURNS. It has a place over the sky and a height, nothing else. So the whole hand is two lines of arithmetic, exact:
 *     a pinch moves the eye toward what is under the pointer so that it grows by exactly what the fingers spread (exp(-deltaY / 100), Chrome's own measure of a pinch) and
 *     stays under the pointer; two fingers slide the sky so that what is under them follows them. The Mac's own glide passes through; nothing is added.
 *     Nothing moves when the hand is still but the stars' twinkle and the slow cloud far behind.
 *  3. DEPTH IS REAL AND MEANS SOMETHING. A family's figure lies in one plane; its rarer kanji lie deeper, the rarer the deeper (the file's own depth); large families float
 *     nearer than small ones. So nearer things grow faster and slide faster, by distance alone, and the flight goes down through a figure to what lies behind it.
 *  4. DETAIL COMES BY DISTANCE ALONE, fading in and out as a function of how large a thing stands on the screen: a star becomes its kanji, a kanji shows its reading and
 *     meaning, then its words round it; a family shows its figure and its name; the whole sky shows its eight realms. The same nearness gives the same picture going in and out.
 *  5. EVERY GLYPH FROM A SHEET OF DISTANCE FIELDS made when the page loads: sharp at any size, all of them in a few draws.
 * No timers, no thresholds that flip, no state but where the eye is. */

const STYLE = `
.one-sky { position: absolute; inset: 0; overflow: hidden; background: #060b18; overscroll-behavior: none; }
.one-sky canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: default; }
.one-sky canvas[data-one="h"] { pointer-events: none; }
.one-sky .where, .one-sky .hint, .one-sky .meter { position: absolute; left: 50%; transform: translateX(-50%); color: #efe6cf; font: 500 14px/1.4 'Shippori Mincho B1', 'Noto Serif JP', serif; letter-spacing: 0.08em; pointer-events: none; white-space: nowrap; text-shadow: 0 0 8px #060b18, 0 0 2px #060b18; }
.one-sky .where { top: 12px; opacity: 0.9; padding: 5px 16px 6px; border-radius: 999px; background: rgba(6, 11, 24, 0.62); max-width: 90%; box-sizing: border-box; overflow: hidden; text-overflow: ellipsis; }
.one-sky .where:empty { display: none; }
.one-sky .where b { font-weight: 800; color: #f0563f; }
.one-sky .hint { bottom: 18px; opacity: 0; transition: opacity 600ms; padding: 6px 18px 7px; border-radius: 999px; background: rgba(6, 11, 24, 0.66); max-width: 94%; overflow: hidden; text-overflow: ellipsis; }
.one-sky .hint.on { opacity: 0.92; }
.one-sky .meter { left: auto; right: 14px; top: 14px; transform: none; font: 500 11px/1.3 ui-monospace, Menlo, monospace; opacity: 0.55; letter-spacing: 0; }
.one-sky .wait { position: absolute; inset: 0; display: grid; place-items: center; color: #c9d6e6; font: 500 15px/1.5 'Shippori Mincho B1', serif; letter-spacing: 0.1em; }
`;
const SHELL = '<canvas data-one="c"></canvas><canvas data-one="h"></canvas><div class="where" data-one="where"></div><div class="hint on" data-one="hint"></div><div class="meter" data-one="meter" hidden></div><div class="wait" data-one="wait">一 …</div>';

/** Stand the sky in `host` (an element with a size of its own). It makes its own canvases there and takes nothing from the page but the faces of fonts.css.
 *  `opt` is what the app's sky/mount.mjs hands every sky body; all of it may be left out (the page sky/one/index.html leaves all of it out):
 *    starsUrl, dataUrl   where the sky's two files are (else beside this file);
 *    paused()            true while something lies over the sky: it then draws nothing;
 *    foot()              px of the host's foot that the app's bar covers;
 *    canOpen(t), onOpen(t)   the app's own door. t is { kind: 'kanji', char } or { kind: 'word', word, reading }; `dive: true` says the fingers flew into it.
 *                        Without onOpen nothing opens. What opens, and how one comes back, is the app's and is not touched here;
 *    onFail(err)         told if the sky cannot stand.
 *  Gives back at once what mount.mjs asks of a body: { ok, destroy(), setLook(), setFront(), wrap, S }. */
export function mountOne(host, opt = {}) {
  if (!document.getElementById('one-sky-style')) { const st = document.createElement('style'); st.id = 'one-sky-style'; st.textContent = STYLE; document.head.appendChild(st); }
  const root = document.createElement('div'); root.className = 'one-sky'; root.innerHTML = SHELL; host.appendChild(root);
  root.querySelector('[data-one="hint"]').textContent = opt.onOpen
    ? 'Spread two fingers on a kanji to come nearer; spread on, or click it, and it opens  ·  slide the sky with two fingers  ·  nothing moves unless you move it'
    : 'A bare study of the hand and the placing  ·  spread two fingers on a kanji to come nearer, slide the sky with two fingers  ·  nothing opens yet, and nothing moves unless you move it';
  const api = { ok: true, destroyed: false, wrap: root, S: { foot: 0, view: { over: null } }, cleanup: [], front: null, ownShown: 0, setLook() {}, setFront(list) { api.front = list; },
    destroy() { if (api.destroyed) return; api.destroyed = true; api.ok = false; for (const fn of api.cleanup) { try { fn(); } catch (e) { /* going anyway */ } } root.remove(); } };
  run(host, opt, root, api).catch((err) => { api.ok = false; console.error('one sky', err); if (opt.onFail && !api.destroyed) opt.onFail(err); });
  return api;
}

/* (what follows is the whole sky, as one function; it is not indented) */
async function run(host, opt, root, api) {
const $ = (id) => root.querySelector(`[data-one="${id}"]`);
const cv = $('c'), gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('one sky: this browser gives no WebGL2');
const Q = new URLSearchParams(location.search), times = {}, T0 = performance.now(), lap = (name) => { times[name] = Math.round(performance.now() - T0); };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ------------------------------------------------------------------ the data: the sky's own files, read and not changed */
const [ST, SK, KN] = await Promise.all([fetch(opt.starsUrl || new URL('../star6/sky-stars.json', import.meta.url)).then((r) => r.json()), fetch(opt.dataUrl || new URL('../../data/share_alike/sky.json', import.meta.url)).then((r) => r.json()),
  fetch(opt.kanaUrl || new URL('../star6/sky-kana.json', import.meta.url)).then((r) => r.json()).catch(() => null)]);   /* (without the kana file the sky stands without its river) */
if (api.destroyed) return;
lap('data');
const UA = ST.unitsAround, UH = ST.unitsHigh, NK = ST.stars.length, RD = Math.sqrt(UA * UH / Math.PI) * 1.04, wrapX = (d) => d - UA * Math.round(d / UA);

/* ------------------------------------------------------------------ the world: one round sky, made once */
const famByI = new Map();
const FAM = ST.constellations.map((c) => { const th = TAU / 4 - TAU * c.at[0] / UA, rho = RD * Math.sqrt(clamp(c.at[1] / UH, 0.01, 1));
  const f = { c, x: rho * Math.cos(th), y: rho * Math.sin(th), tx: 0, ty: 0, r: 1, fr: 0.6, lo: 0, k: [], z: [0.9, 0.3, -0.3, -0.8][clamp((c.tier || 4) - 1, 0, 3)] + (hash(c.i + 1) - 0.5) * 0.6 }; famByI.set(c.i, f); return f; });
const SIZE = new Float32Array(NK), PIN = new Uint8Array(NK), OX = new Float32Array(NK), OY = new Float32Array(NK), PX = new Float64Array(NK), PY = new Float64Array(NK), PZ = new Float32Array(NK), NN = new Float32Array(NK), FOF = new Array(NK);
for (let k = 0; k < NK; k += 1) { const s = ST.stars[k], f = famByI.get(s[0]), b = clamp(s[5], 0, 1.2); FOF[k] = f; f.k.push(k); OX[k] = wrapX(s[2] - f.c.at[0]); OY[k] = s[3] - f.c.at[1]; PIN[k] = s[1] === 0 ? 1 : 0;
  SIZE[k] = PIN[k] ? 0.46 + 0.14 * b : 0.34 + 0.13 * b; if (PIN[k]) { f.fr = Math.max(f.fr, Math.hypot(OX[k], OY[k]) + 0.4); f.lo = Math.min(f.lo, OY[k]); } }
for (const f of FAM) { for (const stroke of f.c.figure || []) for (const pt of stroke) { const dx = wrapX(pt[0] - f.c.at[0]), dy = pt[1] - f.c.at[1]; f.fr = Math.max(f.fr, Math.hypot(dx, dy) + 0.2); f.lo = Math.min(f.lo, dy); }
  f.r = Math.max(f.fr + 0.7, 0.99 * Math.sqrt(f.k.length)); f.tx = f.x; f.ty = f.y; }
/* the families find room in the disc: no two closer than their sizes allow, each as near its own place on the clock as that leaves (the smaller yields more) */
for (let it = 0; it < 700; it += 1) { for (let i = 0; i < FAM.length; i += 1) { const a = FAM[i]; for (let j = i + 1; j < FAM.length; j += 1) { const b = FAM[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); const need = a.r + b.r + 0.5; if (d >= need) continue;
      if (d < 1e-6) { dx = hash(i * 7 + j) - 0.5; dy = hash(i * 13 + j) - 0.5; d = Math.hypot(dx, dy); } const push = (need - d) * 0.5, wa = b.r / (a.r + b.r), wb = 1 - wa; a.x -= dx / d * push * wa * 2; a.y -= dy / d * push * wa * 2; b.x += dx / d * push * wb * 2; b.y += dy / d * push * wb * 2; } }
  const pull = it < 560 ? 0.012 : 0; for (const f of FAM) { f.x += (f.tx - f.x) * pull; f.y += (f.ty - f.y) * pull; const rho = Math.hypot(f.x, f.y), lim = RD - f.r * 0.85; if (rho > lim && rho > 0) { f.x *= lim / rho; f.y *= lim / rho; } } }
for (let k = 0; k < NK; k += 1) { const f = FOF[k], s = ST.stars[k]; PX[k] = f.x + OX[k]; PY[k] = f.y + OY[k]; PZ[k] = PIN[k] ? f.z : f.z - 0.15 - 0.6 * clamp((s[4] - 0.42) / 0.475, 0, 1); }   /* (0.15 to 0.75 units behind its figure, the rarer the deeper. At 0.6 to 3 units the figure's own kanji stood huge in the way of a flight to one of them, seen 28 Nov; at 0.25 to 1.2 two critics still named the figure's kanji beside it as a second place to look) */
/* two kanji of one figure that the file sets on top of each other step apart along the line between them */
let figureNudges = 0; for (const f of FAM) for (let a = 0; a < f.k.length; a += 1) for (let b = a + 1; b < f.k.length; b += 1) { const i = f.k[a], j = f.k[b]; if (!PIN[i] || !PIN[j]) continue; let dx = PX[j] - PX[i], dy = PY[j] - PY[i], d = Math.hypot(dx, dy); if (d >= 0.86) continue;
  if (d < 1e-6) { dx = 1; dy = 0; d = 1; } const push = (0.9 - d) / 2; PX[i] -= dx / d * push; PY[i] -= dy / d * push; PX[j] += dx / d * push; PY[j] += dy / d * push; figureNudges += 1; }
/* the rarer kanji spread: each keeps clear of its neighbours by what their words need, and leans gently away from any neighbour within 3.4 units, until the gaps are filled.
 * The kanji on the figures do not move. The same file gives the same sky every time. */
const G = 3.4; { const cells = new Map(), fx = new Float64Array(NK), fy = new Float64Array(NK), IT = 280;
  for (let it = 0; it < IT; it += 1) { cells.clear(); for (let k = 0; k < NK; k += 1) { const q = Math.floor(PX[k] / G) * 4096 + Math.floor(PY[k] / G); let a = cells.get(q); if (!a) cells.set(q, a = []); a.push(k); }
    for (let i = 0; i < NK; i += 1) { if (PIN[i]) continue; let ax = 0, ay = 0; const gx = Math.floor(PX[i] / G), gy = Math.floor(PY[i] / G);
      for (let u = -1; u <= 1; u += 1) for (let w = -1; w <= 1; w += 1) { const a = cells.get((gx + u) * 4096 + gy + w); if (!a) continue; for (const j of a) { if (j === i) continue; let dx = PX[i] - PX[j], dy = PY[i] - PY[j], d = Math.hypot(dx, dy); if (d >= G) continue;
          if (d < 1e-5) { dx = hash(i * 3 + j) - 0.5; dy = hash(i * 5 + j * 7) - 0.5; d = Math.hypot(dx, dy); } const need = 1.15 * (SIZE[i] + SIZE[j]) + 0.3; let wgt = (1 - d / G) * (1 - d / G) * (PIN[j] ? 0.45 : 1); if (d < need) wgt += (need - d) * 2.2; ax += dx / d * wgt; ay += dy / d * wgt; } }
      const rho = Math.hypot(PX[i], PY[i]), over = rho - (RD - 0.9); if (over > 0) { ax -= PX[i] / rho * over * 1.6; ay -= PY[i] / rho * over * 1.6; }
      const len = Math.hypot(ax, ay), cap = len > 1.2 ? 1.2 / len : 1; fx[i] = ax * cap; fy[i] = ay * cap; }
    const step = lerp(0.30, 0.05, it / IT); for (let i = 0; i < NK; i += 1) if (!PIN[i]) { PX[i] += fx[i] * step; PY[i] += fy[i] * step; } } }
/* what came of it, for the record and for each kanji's room: the distance to its nearest neighbour */
const grid = new Map(); for (let k = 0; k < NK; k += 1) { const q = Math.floor(PX[k] / G) * 4096 + Math.floor(PY[k] / G); let a = grid.get(q); if (!a) grid.set(q, a = []); a.push(k); }
const around = (x, y, fn) => { const gx = Math.floor(x / G), gy = Math.floor(y / G); for (let u = -1; u <= 1; u += 1) for (let w = -1; w <= 1; w += 1) { const a = grid.get((gx + u) * 4096 + gy + w); if (a) for (const j of a) fn(j); } };
const stats = { families: FAM.length, figureNudges, nearestMin: 9, nearestMedian: 0, tooNear: 0, emptyShare: 0, wordsShown: 0, kanjiWithNoWordPlace: 0 }; {
  const near = (x, y, self) => { let best = 99; around(x, y, (j) => { if (j === self) return; const d = Math.hypot(x - PX[j], y - PY[j]); if (d < best) best = d; }); return best; };
  for (let k = 0; k < NK; k += 1) { NN[k] = near(PX[k], PY[k], k); if (!PIN[k] && NN[k] < 1.0) stats.tooNear += 1; } const sorted = Array.from(NN).sort((a, b) => a - b); stats.nearestMin = +sorted[0].toFixed(3); stats.nearestMedian = +sorted[NK >> 1].toFixed(3);
  let cellsIn = 0, empty = 0; for (let x = -RD; x < RD; x += 1) for (let y = -RD; y < RD; y += 1) { if (Math.hypot(x + 0.5, y + 0.5) > RD - 1) continue; cellsIn += 1; if (near(x + 0.5, y + 0.5, -1) > 1.5) empty += 1; } stats.emptyShare = +(empty / cellsIn).toFixed(3);
  let worst = 0; for (let i = 0; i < FAM.length; i += 1) for (let j = i + 1; j < FAM.length; j += 1) worst = Math.max(worst, FAM[i].r + FAM[j].r - Math.hypot(FAM[i].x - FAM[j].x, FAM[i].y - FAM[j].y)); stats.familiesOverlapBy = +worst.toFixed(3);
  let moved = 0; for (const f of FAM) moved = Math.max(moved, Math.hypot(f.x - f.tx, f.y - f.ty)); stats.familyMovedMost = +moved.toFixed(2); }
const P = new Float32Array(NK * 3); for (let k = 0; k < NK; k += 1) { P[k * 3] = PX[k]; P[k * 3 + 1] = PY[k]; P[k * 3 + 2] = PZ[k]; }
const order = Array.from({ length: NK }, (_, k) => k).sort((a, b) => PZ[a] - PZ[b] || a - b);   /* the eye looks straight down, so far-to-near is the same order from anywhere */
/* THE RIVER OF KANA (天の川). The words written only in kana, which the sky's own file (sky-kana.json) sets in a river over the constellations, run round the rim of the round sky
 * in the order of the kana, clockwise from the top like the realms, hiragana on the inner bank and katakana on the outer. Each has one place for good, as every kanji has. */
const KANA = (KN && KN.words) || [], NKA = KANA.length, KX = new Float64Array(NKA), KY = new Float64Array(NKA), KZ = new Float32Array(NKA), KS = new Float32Array(NKA), KR = new Float32Array(NKA), KW = new Float32Array(NKA);
const RK0 = RD + 1.5, RK1 = NKA ? RD * Math.sqrt(((KN && KN.riverTo) || 32) / UH) + 2.6 : RD + 1.7;   /* (RK1: the frame of the whole sky, where the realms' arcs run) */
for (let i = 0; i < NKA; i += 1) { const w = KANA[i], th = TAU / 4 - TAU * w[5] / UA, rho = RD * Math.sqrt(w[6] / UH) + 1.4; KX[i] = rho * Math.cos(th); KY[i] = rho * Math.sin(th); KZ[i] = -0.3 - 0.9 * w[7]; KS[i] = 0.40 + 0.16 * clamp(w[8], 0, 1); KR[i] = 0.27 * [...w[0]].length * KS[i] + 0.3; }
for (let it = 0; it < 90; it += 1) { for (let i = 0; i < NKA; i += 1) for (let j = i + 1; j < NKA; j += 1) { let dx = KX[j] - KX[i], dy = KY[j] - KY[i]; if (Math.abs(dx) > 6 || Math.abs(dy) > 6) continue; let d = Math.hypot(dx, dy); const need = KR[i] + KR[j]; if (d >= need) continue;
      if (d < 1e-6) { dx = hash(i * 3 + j) - 0.5; dy = hash(i * 5 + j * 7) - 0.5; d = Math.hypot(dx, dy); } const push = (need - d) * 0.5; KX[i] -= dx / d * push; KY[i] -= dy / d * push; KX[j] += dx / d * push; KY[j] += dy / d * push; }
  for (let i = 0; i < NKA; i += 1) { const rho = Math.hypot(KX[i], KY[i]), to = clamp(rho, RK0 + 0.4, RK1 - 1.3); if (to !== rho) { KX[i] *= to / rho; KY[i] *= to / rho; } } }
{ let touch = 0; for (let i = 0; i < NKA; i += 1) for (let j = i + 1; j < NKA; j += 1) if (Math.hypot(KX[j] - KX[i], KY[j] - KY[i]) < (KR[i] + KR[j]) * 0.9) touch += 1; stats.kana = NKA; stats.kanaTouching = touch; }
lap('world');

/* ------------------------------------------------------------------ the sheets of glyphs: every character once, as a distance field */
const chars = new Map(), want = (s) => { for (const ch of s) if (!chars.has(ch)) chars.set(ch, chars.size); };
const readingOf = (r) => { const on = (r[2] && r[2][0]) || '', kun = ((r[3] && r[3][0]) || '').replace(/[.\-]/g, ''); return on && kun ? on + '・' + kun : on || kun; };
const WORDS_ROUND = 8, FACE = '"Shippori Mincho B1", "Noto Serif JP", serif';
for (const r of SK.kanji) { want(r[0]); want(readingOf(r)); want(r[1] || ''); }
for (const c of ST.constellations) want(c.key + '  ' + (c.gloss || ''));
for (const r of ST.realms) want(r.mark + '  ' + r.name);
const glossOf = (w) => (w[1] || '').split(/[,;(]/)[0].trim().slice(0, 26);
for (const w of KANA) { want(w[0]); want(glossOf(w)); }
for (let k = 0; k < NK; k += 1) for (const wi of (ST.wordsOf[k] || []).slice(0, WORDS_ROUND)) want(SK.words[wi][0]);
for (let c = 32; c < 127; c += 1) want(String.fromCharCode(c));
try { await document.fonts.load(`800 44px ${FACE}`, [...chars.keys()].join('')); } catch (e) { /* the page's fallback face draws them */ }
lap('font');
function makeSheet(list, CELL, GLYPH, RADIUS) { const COLS = Math.ceil(Math.sqrt(list.length)), ROWS = Math.ceil(list.length / COLS), w = COLS * CELL, h = ROWS * CELL, out = new Uint8Array(w * h), adv = new Float32Array(list.length), CUTOFF = 0.25;
  const c = document.createElement('canvas'); c.width = w; c.height = CELL; const g = c.getContext('2d', { willReadFrequently: true }), n = CELL, INF = 1e20, go = new Float64Array(n * n), gi = new Float64Array(n * n), f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint16Array(n);
  const edt1 = (grid, off, stride) => { v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[off]; let k = 0; for (let q = 1; q < n; q += 1) { f[q] = grid[off + q * stride]; const q2 = q * q; let s; do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k += 1; v[k] = q; z[k] = s; z[k + 1] = INF; }
    for (let q = 0, k2 = 0; q < n; q += 1) { while (z[k2 + 1] < q) k2 += 1; const r = v[k2], qr = q - r; grid[off + q * stride] = f[r] + qr * qr; } };
  const edt = (grid) => { for (let x = 0; x < n; x += 1) edt1(grid, x, n); for (let y = 0; y < n; y += 1) edt1(grid, y * n, 1); };
  for (let row = 0; row < ROWS; row += 1) { const i0 = row * COLS, i1 = Math.min(list.length, i0 + COLS); g.clearRect(0, 0, w, CELL); g.font = `800 ${GLYPH}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    for (let i = i0; i < i1; i += 1) { const x = (i - i0) * CELL; g.save(); g.beginPath(); g.rect(x, 0, CELL, CELL); g.clip(); g.fillText(list[i], x + CELL / 2, CELL / 2 + GLYPH * 0.36); g.restore(); adv[i] = list[i].codePointAt(0) > 0x2e7f ? 1 : Math.max(0.24, g.measureText(list[i]).width / GLYPH); }
    const img = g.getImageData(0, 0, w, CELL).data;
    for (let i = i0; i < i1; i += 1) { const cx = (i - i0) * CELL; for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const a = img[(y * w + cx + x) * 4 + 3] / 255, j = y * n + x; go[j] = a === 1 ? 0 : a === 0 ? INF : Math.pow(Math.max(0, 0.5 - a), 2); gi[j] = a === 1 ? INF : a === 0 ? 0 : Math.pow(Math.max(0, a - 0.5), 2); }
      edt(go); edt(gi); const base = row * CELL * w + cx; for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const j = y * n + x, d = Math.sqrt(go[j]) - Math.sqrt(gi[j]); out[base + y * w + x] = Math.round(clamp(255 - 255 * (d / RADIUS + CUTOFF), 0, 255)); } } }
  return { data: out, w, h, COLS, ROWS, adv, CELL, GLYPH, RADIUS }; }
const LO = makeSheet([...chars.keys()], 64, 44, 8); lap('small sheet');
const HI = makeSheet(SK.kanji.map((r) => r[0]), 128, 88, 16); lap('large sheet');   /* the kanji themselves stand up to 420 px tall: their own sheet at twice the grain */

/* ------------------------------------------------------------------ what is drawn: glyphs, each hanging from one fixed place */
const STR = 14, runs = [], threads = [], WORDS_AT = new Array(NK);
const pushRun = (A, text, o) => { let total = 0; const cells = []; for (const ch of text) { const i = chars.get(ch); if (i === undefined) continue; cells.push(i); total += LO.adv[i]; } let x = o.align === 'left' ? 0 : o.align === 'right' ? -total : -total / 2;
  for (const i of cells) { runs.push(A[0], A[1], A[2], o.px || 0, o.py || 0, x + LO.adv[i] / 2, o.line || 0, i % LO.COLS, Math.floor(i / LO.COLS), o.size, o.kind, o.tone == null ? 1 : o.tone, total, o.room || 0); x += LO.adv[i]; } return total; };
const KHI = new Float32Array(NK * STR);
order.forEach((k, n) => { const r = SK.kanji[k], A = [PX[k], PY[k], PZ[k]], S = SIZE[k], room = NN[k] * 0.94, tone = 0.62 + 0.38 * clamp(ST.stars[k][5], 0, 1);
  KHI.set([A[0], A[1], A[2], 0, 0, 0, 0, k % HI.COLS, Math.floor(k / HI.COLS), S, PIN[k] ? 0 : 5, tone, 1, 0], n * STR);
  pushRun(A, readingOf(r), { size: S, kind: 1, py: -0.66, tone: 0.96, room }); pushRun(A, r[1] || '', { size: S, kind: 1, py: -0.66, line: -1.15, tone: 0.64, room });
  /* its words stand round it, each written outward from the kanji, in the places where no neighbour stands near (a kanji in a crowded stroke of its figure shows fewer);
   * the commonest word takes the place nearest the top */
  const free = []; for (let j = 0; j < WORDS_ROUND; j += 1) { const al = (205 - (j + 0.5) * 230 / WORDS_ROUND) * Math.PI / 180; let open = true; around(A[0], A[1], (m) => { if (!open || m === k) return; const dx = PX[m] - A[0], dy = PY[m] - A[1], d = Math.hypot(dx, dy); if (d > 1.2 * (S + SIZE[m]) + 0.1) return;
      let da = Math.abs(Math.atan2(dy, dx) - al) % TAU; if (da > Math.PI) da = TAU - da; if (da < 0.87) open = false; }); if (open) free.push(al); }
  free.sort((a, b) => Math.abs(a - TAU / 4) - Math.abs(b - TAU / 4) || b - a); if (!free.length) stats.kanjiWithNoWordPlace += 1;
  const ws = (ST.wordsOf[k] || []).slice(0, free.length); stats.wordsShown += ws.length; ws.forEach((wi, j) => { const al = free[j], cs = Math.cos(al), rad = Math.abs(cs) > 0.9 ? 0.72 : Math.abs(cs) > 0.5 ? 0.86 : 0.80; const i0 = runs.length / STR, wide = pushRun(A, SK.words[wi][0], { size: S, kind: 2, px: rad * cs, py: rad * Math.sin(al) + 0.03, align: cs < 0 ? 'right' : 'left' }); (WORDS_AT[k] || (WORDS_AT[k] = [])).push([wi, rad * cs, rad * Math.sin(al) + 0.03, wide, cs < 0 ? 1 : 0, i0, runs.length / STR - i0]);
    const sn = Math.sin(al), r0 = 0.52 / Math.max(Math.abs(cs), Math.abs(sn)) + 0.02, r1 = rad - 0.045; if (r1 > r0 + 0.02) threads.push(A[0], A[1], A[2], r0 * cs, r0 * sn + 0.015, r1 * cs, r1 * sn + 0.03, S); }); });   /* a fine thread from the kanji to each of its words (two critics of other families: the words "float ... without links") */
for (const f of FAM) pushRun([f.x, f.y + f.lo - 1.25, f.z], f.c.key + '  ' + (f.c.gloss || ''), { size: 2 * f.fr, kind: 3, tone: (f.c.tier || 4) <= 2 ? 1 : 0.82 });
for (const r of ST.realms) { const th = TAU / 4 - TAU * ((r.from + r.to) / 2) / UA, cs = Math.cos(th); pushRun([(RK1 + 1.8) * cs, (RK1 + 1.8) * Math.sin(th), 0], r.mark + '  ' + r.name, { size: 1, kind: 4, align: cs > 0.2 ? 'left' : cs < -0.2 ? 'right' : 'centre' }); }
for (const r of ST.realms) { const th = TAU / 4 - TAU * ((r.from + r.to) / 2) / UA; pushRun([(RK1 + 2.6) * Math.cos(th), (RK1 + 2.6) * Math.sin(th), 0], r.mark, { size: 1, kind: 8 }); }
KANA.forEach((w, i) => { const A = [KX[i], KY[i], KZ[i]]; KW[i] = pushRun(A, w[0], { size: KS[i], kind: 6, tone: w[2] === 'k' ? 0.45 : 1 }); pushRun(A, glossOf(w), { size: KS[i], kind: 7, py: -1.05, tone: 0.62 }); });
const RUNS = new Float32Array(runs), NRUN = RUNS.length / STR, THREADS = new Float32Array(threads), NTHREAD = THREADS.length / 8;
/* the figures: each family's radical, stroke by stroke through its own kanji, as fine lines */
const segs = []; for (const f of FAM) for (const stroke of f.c.figure || []) { let prev = null; for (const pt of stroke) { const k = pt[2], p = k >= 0 && k < NK && FOF[k] === f ? [PX[k], PY[k], PZ[k]] : [f.x + wrapX(pt[0] - f.c.at[0]), f.y + pt[1] - f.c.at[1], f.z]; if (prev) segs.push(prev[0], prev[1], prev[2], p[0], p[1], p[2], 2 * f.fr, f.c.tier || 4); prev = p; } }
/* the eight realms as arcs along the rim, each under its own name (the same critics: the names stood "far from their groups") */
for (const r of ST.realms) { const a0 = TAU / 4 - TAU * r.from / UA, a1 = TAU / 4 - TAU * r.to / UA, n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.045)), rr = RK1; for (let i = 0; i < n; i += 1) { const u = a0 + (a1 - a0) * i / n, v = a0 + (a1 - a0) * (i + 1) / n; segs.push(rr * Math.cos(u), rr * Math.sin(u), 0, rr * Math.cos(v), rr * Math.sin(v), 0, RD * 0.9, 1); } }
const SEGS = new Float32Array(segs), NSEG = SEGS.length / 8;
/* the stars as points of light (what a kanji is from far), and a dust of far stars that belongs to no one */
const NDOT = NK + NKA, DOTS = new Float32Array(NDOT * 6); for (let k = 0; k < NK; k += 1) DOTS.set([PX[k], PY[k], PZ[k], SIZE[k], clamp(ST.stars[k][5], 0, 1.2), PIN[k] ? 0 : 1], k * 6);
for (let i = 0; i < NKA; i += 1) DOTS.set([KX[i], KY[i], KZ[i], KS[i], 0.25 + 0.5 * clamp(KANA[i][8], 0, 1), 2], (NK + i) * 6);
const NDUST = 4200, DUST = new Float32Array(NDUST * 5); { let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < NDUST; i += 1) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * RD * (i % 5 < 3 ? 1.12 : 2.4); DUST.set([r * Math.cos(a), r * Math.sin(a), -5 - rnd() * 55, 0.05 + rnd() * 0.12, rnd()], i * 5); } }
lap('glyphs laid');

/* ------------------------------------------------------------------ the eye: a place over the sky and a height. It looks straight down; it never turns. */
const cam = { x: 0, y: 0, z: 45 }, FOV = 36 * Math.PI / 180; let CAP = 0.42;   /* CAP: the nearest a kanji comes is 42 % of the window's height, so that its words stand round it inside the window */
let W = 1, H = 1, DPR = 1, F = 1, ZMAX = 200, dirty = true, asleep = false;
const project = (A, o) => { const D = cam.z - A[2]; o[0] = W / 2 + F * (A[0] - cam.x) / D; o[1] = H / 2 - F * (A[1] - cam.y) / D; o[2] = D; return o; };
/** put the eye where the world's point A stands at the screen's (X, Y), at the height it has */
const hold = (A, X, Y) => { const D = cam.z - A[2]; cam.x = A[0] - (X - W / 2) * D / F; cam.y = A[1] + (Y - H / 2) * D / F; };
/** what is under the pointer: the kanji drawn on top there; or, in an empty place, the point at the depth of the nearest kanji */
const hit = { k: -1, kana: -1, A: [0, 0, 0], min: 2.2 };
function under(px, py) { let best = -1, bestD = 1e9, nearK = -1, nearPx = 1e9; for (let k = 0; k < NK; k += 1) { const D = cam.z - PZ[k], dn = SIZE[k] * F / (CAP * H); if (D < 0.5 * dn) continue;
    const sx = W / 2 + F * (PX[k] - cam.x) / D, sy = H / 2 - F * (PY[k] - cam.y) / D, dd = Math.hypot(sx - px, sy - py); if (dd < nearPx) { nearPx = dd; nearK = k; } if (dd < Math.max(11, 0.55 * SIZE[k] * F / D) && D < bestD) { bestD = D; best = k; } }
  let kana = -1, kanaD = 1e9, nearD = nearK >= 0 ? cam.z - PZ[nearK] : -1; for (let i = 0; i < NKA; i += 1) { const D = cam.z - KZ[i]; if (D < 0.3) continue; const sx = W / 2 + F * (KX[i] - cam.x) / D, sy = H / 2 - F * (KY[i] - cam.y) / D, em = KS[i] * F / D, dd = Math.hypot(sx - px, sy - py);
    if (dd < nearPx) { nearPx = dd; nearD = D; } if (Math.abs(sx - px) < Math.max(11, 0.5 * KW[i] * em + 3) && Math.abs(sy - py) < Math.max(11, 0.62 * em) && D < kanaD) { kanaD = D; kana = i; } }
  hit.k = best; hit.kana = -1; if (best >= 0 && !(kana >= 0 && kanaD < bestD)) { hit.A[0] = PX[best]; hit.A[1] = PY[best]; hit.A[2] = PZ[best]; hit.min = SIZE[best] * F / (CAP * H); return hit; }
  if (kana >= 0) { hit.k = -1; hit.kana = kana; hit.A[0] = KX[kana]; hit.A[1] = KY[kana]; hit.A[2] = KZ[kana]; hit.min = KS[kana] * F / 110; return hit; }   /* (a word of the river comes as near as 110 px to the kana) */
  const D = nearD > 0 ? nearD : Math.max(cam.z, 3); hit.A[0] = cam.x + (px - W / 2) * D / F; hit.A[1] = cam.y - (py - H / 2) * D / F; hit.A[2] = cam.z - D; hit.min = 2.2; return hit; }
/* the edges of the world: the eye's height ends where the whole sky stands in the window, and there it stands over the middle; lower, it stays over the sky */
const bound = () => { cam.z = Math.min(cam.z, ZMAX); const lim = (RK1 + 6) * clamp((ZMAX - cam.z) / (0.25 * ZMAX), 0, 1), rho = Math.hypot(cam.x, cam.y); if (rho > lim) { const s = lim / Math.max(rho, 1e-9); cam.x *= s; cam.y *= s; } };
/* ONE STROKE HOLDS ONE THING. What the fingers took when a pinch or a carry began stays theirs until they rest for a sixth of a second or go to another place (the Mac's own
 * glide after a carry is the same stroke). */
const stroke = { kind: '', t: 0, px: 0, py: 0, A: [0, 0, 0], X: 0, Y: 0, min: 2.2, k: -1, over: 0 }, p0 = [0, 0, 0];
/* THE DOOR IS THE APP'S. This sky only says what was picked: a kanji the fingers flew into (a spread that goes on past the nearest it comes), a kanji or a word that was clicked. */
const openIt = (t) => { if (!opt.onOpen) return false; if (opt.canOpen && !opt.canOpen(t)) return false; opt.onOpen(t); return true; };
function take(kind, px, py) { const now = performance.now(); if (stroke.kind === kind && now - stroke.t < 170 && Math.hypot(px - stroke.px, py - stroke.py) < 8) { stroke.t = now; return; }
  const h = under(px, py); stroke.kind = kind; stroke.t = now; stroke.px = px; stroke.py = py; stroke.A[0] = h.A[0]; stroke.A[1] = h.A[1]; stroke.A[2] = h.A[2]; stroke.min = h.min; stroke.k = h.k; stroke.over = 0; project(stroke.A, p0); stroke.X = p0[0]; stroke.Y = p0[1]; }
const settle = () => { bound(); project(stroke.A, p0); stroke.X = p0[0]; stroke.Y = p0[1]; dirty = true; };   /* (where an edge of the world stopped it, the stroke goes on from where the thing really stands) */
/** A pinch: what the fingers took grows by exactly s and stays where it is on the screen. */
function pinchStroke(px, py, s) { take('pinch', px, py); const A = stroke.A, D = cam.z - A[2], floor = Math.min(stroke.min, D);
  if (stroke.k >= 0 && s > 1 && D / s < floor) { stroke.over += Math.log(s * floor / D); if (stroke.over > 0.3) { stroke.over = -1e9; openIt({ kind: 'kanji', char: SK.kanji[stroke.k][0], dive: true }); } }   /* the flight goes on into the kanji: a third more spread than brings it as near as it comes */
  cam.z = Math.min(ZMAX, A[2] + clamp(D / s, floor, 1e9)); hold(A, stroke.X, stroke.Y); settle(); }
/** A click: a word if one is written there, else the kanji there if it is large enough to be read (44 px). */
function clickAt(px, py) { for (let k = 0; k < NK; k += 1) { const ws = WORDS_AT[k]; if (!ws) continue; const D = cam.z - PZ[k]; if (D <= 0) continue; const par = SIZE[k] * F / D; if (par < 170) continue;
    const sx = W / 2 + F * (PX[k] - cam.x) / D, sy = H / 2 - F * (PY[k] - cam.y) / D; if (sx < -2 * par || sx > W + 2 * par || sy < -2 * par || sy > H + 2 * par) continue; const em = Math.min(par * 0.15, 26);
    for (const w of ws) { const ax = sx + w[1] * par, ay = sy - w[2] * par, x0 = w[4] ? ax - w[3] * em : ax, x1 = w[4] ? ax : ax + w[3] * em; if (px > x0 - 5 && px < x1 + 5 && Math.abs(py - ay) < em * 0.7 + 4) return openIt({ kind: 'word', word: SK.words[w[0]][0], reading: SK.words[w[0]][1] }); } }
  const h = under(px, py); if (h.kana >= 0 && KS[h.kana] * F / (cam.z - KZ[h.kana]) >= 12) return openIt({ kind: 'word', word: KANA[h.kana][0], reading: KANA[h.kana][0] });
  if (h.k >= 0 && SIZE[h.k] * F / (cam.z - PZ[h.k]) >= 44) return openIt({ kind: 'kanji', char: SK.kanji[h.k][0] }); return false; }
/** A carry: what the fingers took follows them by (dx, dy) px. */
function carryStroke(px, py, dx, dy) { take('carry', px, py); stroke.X += dx; stroke.Y += dy; hold(stroke.A, stroke.X, stroke.Y); settle(); }

/* ------------------------------------------------------------------ the drawing */
const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src); return s; };
const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
const ulocs = new Map(), U = (p, n) => { let m = ulocs.get(p); if (!m) ulocs.set(p, m = {}); return n in m ? m[n] : (m[n] = gl.getUniformLocation(p, n)); };
const CR = (64 / 44).toFixed(5);
const pGlyph = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec2 aP; in vec2 aO; in vec2 aCell; in vec3 aS; in vec2 aR; uniform vec3 uC; uniform vec4 uV; uniform vec2 uGrid; uniform vec2 uSdf; uniform float uCap;
out vec2 vUV; out float vA; out float vTone; out float vScale; out float vHere; flat out float vKind;
void main(){ float D = uC.z - aA.z; if (D < 0.05) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float sc = uV.z/D, size = aS.x, kind = aS.y, par = size*sc, em = par, a = 0., dn = size*uV.z/(uCap*uV.y), nearK = smoothstep(0.5*dn, 0.94*dn, D), big = 1. - smoothstep(185., 215., par), here = 0.;   /* above 185 px a kanji is written by the browser's own type, laid over this one (see heroes) */
  if (kind < 0.5) a = smoothstep(8., 12., par)*nearK*big;
  else if (kind < 1.5) { em = min(min(par*0.18, 34.), aR.y*sc/max(aR.x, 1.)); a = smoothstep(60., 96., par)*nearK*smoothstep(7., 11., em); }
  else if (kind < 2.5) { em = min(par*0.15, 26.); a = smoothstep(150., 215., par)*nearK; }
  else if (kind < 3.5) { em = clamp(par*0.10, 12., 30.); a = smoothstep(38., 80., par)*(1. - smoothstep(1500., 2600., par)); here = 1. - smoothstep(0.3, 1.0, length(aA.xy + vec2(0., size*0.5 + 1.) - uC.xy)/(size*0.5 + 2.5)); par = 0.; }   /* (the family the eye stands over: its name turns red, by nearness alone) */
  else if (kind < 4.5) { em = clamp(sc*1.9, 13., 19.); a = (1. - smoothstep(15., 24., sc))*step(720., uV.x); par = 0.; }
  else if (kind < 5.5) a = smoothstep(17., 24., par)*nearK*big;
  else if (kind < 6.5) a = smoothstep(8., 12., par)*nearK;                                   /* a word of the river of kana */
  else if (kind < 7.5) { em = min(par*0.5, 20.); a = smoothstep(26., 40., par)*nearK; }      /* and what it means, under it */
  else { em = 17.; a = (1. - smoothstep(15., 24., sc))*(1. - step(720., uV.x)); par = 0.; }   /* a realm's mark alone, where the window is too narrow for its name */
  if (a < 0.004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 c = (aA.xy - uC.xy)*sc + aP*par + aO*em + aQ*em*${CR};
  gl_Position = vec4(c*2./uV.xy, 0., 1.); vUV = (aCell + vec2(aQ.x + 0.5, 0.5 - aQ.y))/uGrid; vA = a; vTone = aS.z*((kind < 0.5 || (kind > 4.5 && kind < 5.5)) ? 0.93 + 0.07*sin(uV.w*(0.45 + fract(aA.x*12.9898 + aA.y*78.233)*1.1) + aA.x*7.) : 1.); vScale = em/uSdf.y; vKind = kind; vHere = here; }`,   /* (a written kanji keeps its star's slow shimmer in its light: the sky's own life, with nothing changing place) */
`#version 300 es
precision highp float; in vec2 vUV; in float vA; in float vTone; in float vScale; in float vHere; flat in float vKind; uniform sampler2D uT; uniform vec2 uSdf; out vec4 o;
void main(){ float d = texture(uT, vUV).r, w = clamp(0.7/(uSdf.x*vScale), 0.003, 0.24), core = smoothstep(0.75 - w, 0.75 + w, d);
  bool kanji = vKind < 0.5 || (vKind > 4.5 && vKind < 5.5);
  vec3 col = kanji ? mix(vec3(0.60, 0.70, 0.90), vec3(0.985, 0.955, 0.87), vTone) : vKind < 1.5 ? vec3(0.94, 0.90, 0.79)*vTone : vKind < 2.5 ? (vTone > 2.5 ? vec3(0.99, 0.66, 0.46) : vTone > 1.5 ? vec3(0.99, 0.84, 0.50) : vec3(0.80, 0.86, 0.96)) : vKind < 3.5 ? mix(vec3(0.96, 0.80, 0.50)*vTone, vec3(0.97, 0.40, 0.28), vHere) : vKind < 4.5 ? vec3(0.74, 0.82, 0.95) : vKind < 6.5 ? mix(vec3(0.70, 0.80, 0.96), vec3(0.97, 0.93, 0.84), vTone) : vKind < 7.5 ? vec3(0.84, 0.82, 0.76)*vTone : vec3(0.80, 0.86, 0.96);   /* (a word of the learner's own is gold, one of them that is slipping is warmer still) */
  float halo = kanji ? 0. : smoothstep(0.40, 0.72, d)*0.62;   /* small writing carries its own dark edge, so it reads over a star */
  o = vec4(col*core*vA, max(core, halo)*vA); }`);
const pDot = prog(`#version 300 es
in vec3 aA; in vec3 aS; uniform vec3 uC; uniform vec4 uV; uniform float uDpr; out float vA;
void main(){ float D = uC.z - aA.z; if (D < 0.3) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; } float par = aS.x*uV.z/D, tw = 0.86 + 0.14*sin(uV.w*(0.6 + aS.y*1.7) + aS.y*40.), g0 = aS.z < 0.5 ? 6. : aS.z < 1.5 ? 13. : 6., g1 = aS.z < 0.5 ? 10. : aS.z < 1.5 ? 19. : 10.;
  gl_Position = vec4((aA.xy - uC.xy)*uV.z/D*2./uV.xy, 0., 1.); float faint = aS.z < 0.5 ? 0. : 1. - clamp(aS.y, 0., 1.), seen = aS.z < 0.5 ? 1. : smoothstep(0., 1.4, par - (1.0 + 3.4*faint));   /* (a star on a figure shows from any distance; a rarer one from the nearer the rarer it is) */
  gl_PointSize = clamp(par*0.34, 1.6, 6.5)*uDpr; vA = (0.45 + 0.55*clamp(aS.y, 0., 1.))*tw*(1. - smoothstep(g0, g1, par))*seen; }`,
`#version 300 es
precision highp float; in float vA; out vec4 o; void main(){ float r = length(gl_PointCoord - .5)*2., a = (1. - smoothstep(0.3, 1., r))*vA; o = vec4(vec3(0.985, 0.95, 0.86)*a, a); }`);
const pDust = prog(`#version 300 es
in vec3 aA; in vec2 aS; uniform vec3 uC; uniform vec4 uV; uniform float uDpr; out float vA;
void main(){ float D = uC.z - aA.z; if (D < 0.3) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; } gl_Position = vec4((aA.xy - uC.xy)*uV.z/D*2./uV.xy, 0., 1.); float tw = 0.7 + 0.3*sin(uV.w*(0.4 + aS.y*1.3) + aS.y*90.);
  gl_PointSize = clamp(aS.x*uV.z/D*2.2, 0.9, 2.4)*uDpr; vA = (0.10 + 0.30*aS.y)*tw; }`,
`#version 300 es
precision highp float; in float vA; out vec4 o; void main(){ float r = length(gl_PointCoord - .5)*2., a = (1. - smoothstep(0.2, 1., r))*vA; o = vec4(vec3(0.74, 0.82, 0.96)*a, a); }`);
const pLine = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec3 aB; in vec2 aS; uniform vec3 uC; uniform vec4 uV; out float vA; out float vX;
void main(){ float Da = uC.z - aA.z, Db = uC.z - aB.z; if (Da < 0.3 || Db < 0.3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 a = (aA.xy - uC.xy)*uV.z/Da, b = (aB.xy - uC.xy)*uV.z/Db, t = normalize(b - a + vec2(1e-5)), n = vec2(-t.y, t.x); float fam = aS.x*uV.z/((Da + Db)*.5), w = mix(1.0, 1.7, smoothstep(60., 500., fam));
  vec2 p = mix(a, b, aQ.x + .5) + n*aQ.y*2.*(w + 1.); gl_Position = vec4(p*2./uV.xy, 0., 1.); vX = aQ.y*2.*(w + 1.)/w; vA = smoothstep(13., 36., fam)*(1. - smoothstep(1400., 3000., fam))*mix(0.80, 0.52, step(2.5, aS.y)); }`,
`#version 300 es
precision highp float; in float vA; in float vX; out vec4 o; void main(){ float a = (1. - smoothstep(0.55, 1.25, abs(vX)))*vA; o = vec4(vec3(0.96, 0.79, 0.47)*a, a); }`);
const pThread = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec4 aP; in float aS; uniform vec3 uC; uniform vec4 uV; uniform float uCap; out float vA; out float vX;
void main(){ float D = uC.z - aA.z; if (D < 0.05) { gl_Position = vec4(2., 2., 2., 1.); return; } float sc = uV.z/D, par = aS*sc, dn = aS*uV.z/(uCap*uV.y), a = smoothstep(150., 215., par)*smoothstep(0.5*dn, 0.94*dn, D);
  if (a < 0.004) { gl_Position = vec4(2., 2., 2., 1.); return; } vec2 c = (aA.xy - uC.xy)*sc, p0 = c + aP.xy*par, p1 = c + aP.zw*par, t = normalize(p1 - p0 + vec2(1e-5)), n = vec2(-t.y, t.x);
  vec2 p = mix(p0, p1, aQ.x + .5) + n*aQ.y*4.; gl_Position = vec4(p*2./uV.xy, 0., 1.); vX = aQ.y*4.; vA = a*0.5; }`,
`#version 300 es
precision highp float; in float vA; in float vX; out vec4 o; void main(){ float a = (1. - smoothstep(0.5, 1.2, abs(vX)))*vA; o = vec4(vec3(0.72, 0.80, 0.94)*a, a); }`);
/* the ground of it all: the round sky as one soft body of light with cloud in it, lying far behind the kanji (so it slides and grows slower than they do) */
const pBack = prog(`#version 300 es
in vec2 aQ; out vec2 v; void main(){ v = aQ; gl_Position = vec4(aQ*2., 0., 1.); }`,
`#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec3 uC; uniform vec4 uV; uniform float uRD; uniform float uFrame; uniform float uPaper; uniform vec2 uRiver; uniform sampler2D uP;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }
void main(){ vec2 P = uC.xy + v*uV.xy*max(uC.z + 26., 4.)/uV.z; float rho = length(P)/(uRD*1.25), body = 1. - smoothstep(0.90, 1.22, rho + (fbm(P*0.035) - .5)*0.36), cloud = fbm(P*0.022 + vec2(uV.w*0.0012, 0.));
  vec3 c = mix(vec3(0.014, 0.026, 0.066), vec3(0.046, 0.088, 0.192), body); c += vec3(0.085, 0.14, 0.27)*body*smoothstep(0.38, 0.86, cloud)*0.5;
  if (uPaper > 0.) {   /* the paper has come: one whole sheet under the whole sky, 600 units behind the kanji (so it hardly grows as one flies in, and slides slowly, as far stars do), and its own fibre once more, finer, for when one is near */
    vec2 Pf = uC.xy + v*uV.xy*(uC.z + 600.)/uV.z, u2 = vec2(Pf.x/470. + 0.37, 0.21 - Pf.y/262.2); vec3 sheet = texture(uP, vec2(Pf.x/941. + 0.5, 0.5 - Pf.y/525.)).rgb;
    float fine = dot(texture(uP, u2).rgb, vec3(0.3, 0.5, 0.2))/max(dot(textureLod(uP, u2, 6.).rgb, vec3(0.3, 0.5, 0.2)), 0.012);
    vec2 P0 = uC.xy + v*uV.xy*uC.z/uV.z; float inside = 1. - smoothstep(0.985, 1.035, length(P0)/uFrame);   /* (inside the sky's frame the sheet is a little lighter; outside, darker) */
    float r0 = length(P0), river = uRiver.y > uRiver.x ? smoothstep(uRiver.x - 0.6, uRiver.x + 2.2, r0)*(1. - smoothstep(uRiver.y - 2.6, uRiver.y - 0.4, r0)) : 0.;   /* (the river of kana: the sheet a little lighter and bluer along it) */
    c = mix(c, sheet*clamp(fine, 0.72, 1.28)*mix(0.58, 1.10, inside)*(1. + river*vec3(0.10, 0.16, 0.26)), uPaper); }
  float r = length(v*vec2(1.15, 1.)); c *= 1. - 0.30*smoothstep(0.42, 0.98, r); o = vec4(c, 1.); }`);
const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
const vaoOf = (p, data, stride, attrs, instanced = true, withQuad = true) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  if (withQuad) { gl.bindBuffer(gl.ARRAY_BUFFER, quad); const l = gl.getAttribLocation(p, 'aQ'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
  if (data) { const b = gl.createBuffer(); vao.buf = b; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); for (const [name, n, off] of attrs) { const l = gl.getAttribLocation(p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride * 4, off * 4); if (instanced && withQuad) gl.vertexAttribDivisor(l, 1); } }
  gl.bindVertexArray(null); return vao; };
const GA = [['aA', 3, 0], ['aP', 2, 3], ['aO', 2, 5], ['aCell', 2, 7], ['aS', 3, 9], ['aR', 2, 12]];
const vRuns = vaoOf(pGlyph, RUNS, STR, GA), vKanji = vaoOf(pGlyph, KHI, STR, GA), vLine = vaoOf(pLine, SEGS, 8, [['aA', 3, 0], ['aB', 3, 3], ['aS', 2, 6]]), vThread = vaoOf(pThread, THREADS, 8, [['aA', 3, 0], ['aP', 4, 3], ['aS', 1, 7]]);
const vDot = vaoOf(pDot, DOTS, 6, [['aA', 3, 0], ['aS', 3, 3]], false, false), vDust = vaoOf(pDust, DUST, 5, [['aA', 3, 0], ['aS', 2, 3]], false, false), vBack = vaoOf(pBack, null, 0, []);
const texOf = (sh) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, sh.w, sh.h, 0, gl.RED, gl.UNSIGNED_BYTE, sh.data); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
const tLo = texOf(LO), tHi = texOf(HI); lap('on the card');
/* THE GROUND IS THE APP'S OWN PAPER: print/konshi.webp, indigo-dyed paper with gold flecks, the ground of a gold-ink sutra (the app's sheet rule: one paper per look, no grain made in code).
 * Kanji in shell white and figures in gold line on it. Until the picture has come, and if it never comes, the plain ground drawn in code stands. */
const tPaper = gl.createTexture(); let paperAt = 0; { const img = new Image(); img.onload = () => { if (api.destroyed) return; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPaper); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.activeTexture(gl.TEXTURE0); paperAt = performance.now(); }; img.src = (opt.paperUrl || new URL('../../print/konshi.webp', import.meta.url)).toString(); }
/* THE LEARNER'S OWN WORDS, as the app hands them ([[word, slipping], ...]): where one of them is written round its kanji it is written in gold. Nothing else of a learner is read here. */
function setFront(list) { const own = new Map(); for (const it of list || []) if (it && it[0]) own.set(it[0], it[1] ? 3 : 2); let n = 0; for (let k = 0; k < NK; k += 1) { const ws = WORDS_AT[k]; if (!ws) continue; for (const w of ws) { const tone = own.get(SK.words[w[0]][0]) || 1; if (tone > 1) n += 1; for (let i = 0; i < w[6]; i += 1) RUNS[(w[5] + i) * STR + 11] = tone; } }
  gl.bindBuffer(gl.ARRAY_BUFFER, vRuns.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, RUNS); api.ownShown = n; }
api.setFront = setFront; { const first = Q.get('front') ? Q.get('front').split(',').map((w) => [w, false]) : api.front || opt.front; if (first && first.length) setFront(first); }
const eyeTo = (p, t) => { gl.uniform3f(U(p, 'uC'), cam.x, cam.y, cam.z); gl.uniform4f(U(p, 'uV'), W, H, F, t); };
function size() { const box = root.getBoundingClientRect(); if (box.width < 2 || box.height < 2) { asleep = true; return; } asleep = false;   /* (a host that is put away has no size: the sky keeps what it had and waits) */
  DPR = Math.min(2, window.devicePixelRatio || 1); W = box.width; H = box.height; api.S.foot = opt.foot ? Math.max(0, opt.foot() || 0) : 0; $('hint').style.bottom = (18 + api.S.foot) + 'px';
  /* the line that says where one is stands under whatever of the app lies over the top middle of the sky (its buttons there), never under it */
  { let top = 12; for (const dx of [-150, 0, 150]) { const el = document.elementsFromPoint(box.left + W / 2 + dx, box.top + 30)[0]; if (el && !root.contains(el) && !el.contains(root)) top = Math.max(top, el.getBoundingClientRect().bottom - box.top + 8); } $('where').style.top = Math.min(top, 140) + 'px'; }
  CAP = Math.min(0.42, 0.46 * W / H);   /* (in a tall narrow window the nearest is set by the width, so the kanji and its nearer words stay inside it) */
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); hv.width = cv.width; hv.height = cv.height; heroDrawn = false; F = (H / 2) / Math.tan(FOV / 2); ZMAX = Math.max(2.1 * (RK1 + 5.5) * F / H, 2.0 * (RK1 + (W < 720 ? 5 : 44)) * F / W);   /* (a wide window leaves room at the sides for the realms' names; a narrow one shows their marks only) */ bound(); dirty = true; }
const glyphs = (vao, sheet, tex, count) => { gl.uniform2f(U(pGlyph, 'uGrid'), sheet.COLS, sheet.ROWS); gl.uniform2f(U(pGlyph, 'uSdf'), sheet.RADIUS, sheet.GLYPH); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); };
/* LARGE KANJI IN THE BROWSER'S OWN TYPE. A distance field rounds every corner once it is drawn at several times its grain (seen 28 Nov: a kanji at 420 px looked melted).
 * So from 150 px a kanji is written by the browser itself on a clear sheet over the sky, at exactly the place and size the sky gives it; the field's copy stays under it
 * until the written one is whole (185 px) and then goes. By size alone, as everything here. */
const hv = $('h'), hx = hv.getContext('2d'), HCOL = new Array(NK); for (let k = 0; k < NK; k += 1) { const t = 0.62 + 0.38 * clamp(ST.stars[k][5], 0, 1); HCOL[k] = `rgb(${Math.round(255 * lerp(0.60, 0.985, t))}, ${Math.round(255 * lerp(0.70, 0.955, t))}, ${Math.round(255 * lerp(0.90, 0.87, t))})`; }
let heroDrawn = false, heroCount = 0;
function heroes() { let any = false; heroCount = 0; for (const k of order) { const D = cam.z - PZ[k]; if (D <= 0) continue; const par = SIZE[k] * F / D; if (par < 150) continue; const dn = SIZE[k] * F / (CAP * H), a = smooth(150, 185, par) * smooth(0.5 * dn, 0.94 * dn, D); if (a < 0.004) continue;
    const sx = W / 2 + F * (PX[k] - cam.x) / D, sy = H / 2 - F * (PY[k] - cam.y) / D; if (sx < -par || sx > W + par || sy < -par || sy > H + par) continue;
    if (!any) { hx.setTransform(DPR, 0, 0, DPR, 0, 0); hx.clearRect(0, 0, W, H); hx.textAlign = 'center'; hx.textBaseline = 'alphabetic'; any = true; }
    hx.globalAlpha = a; hx.fillStyle = HCOL[k]; hx.font = `800 ${par.toFixed(2)}px ${FACE}`; hx.fillText(SK.kanji[k][0], sx, sy + 0.36 * par); heroCount += 1; }
  if (!any && heroDrawn) { hx.setTransform(DPR, 0, 0, DPR, 0, 0); hx.clearRect(0, 0, W, H); } heroDrawn = any; }
const frames = []; let lastT = 0;
let tick = 0, resting = false;
function draw(now) { if (api.destroyed) return; requestAnimationFrame(draw); if ((tick++ & 7) === 0) resting = asleep || !!(opt.paused && opt.paused()); if (resting) { lastT = 0; return; } const t = (now / 1000) % 3600; if (lastT) { frames.push(now - lastT); if (frames.length > 240) frames.shift(); } lastT = now;
  gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(pBack); eyeTo(pBack, t); gl.uniform1f(U(pBack, 'uRD'), RD); gl.uniform1f(U(pBack, 'uFrame'), RK1); gl.uniform2f(U(pBack, 'uRiver'), NKA ? RK0 : 1, NKA ? RK1 : 0); gl.uniform1f(U(pBack, 'uPaper'), paperAt ? Math.min(1, (performance.now() - paperAt) / 600) : 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPaper); gl.uniform1i(U(pBack, 'uP'), 1); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(vBack); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.useProgram(pDust); eyeTo(pDust, t); gl.uniform1f(U(pDust, 'uDpr'), DPR); gl.bindVertexArray(vDust); gl.drawArrays(gl.POINTS, 0, NDUST);
  gl.useProgram(pLine); eyeTo(pLine, t); gl.bindVertexArray(vLine); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NSEG);
  gl.useProgram(pThread); eyeTo(pThread, t); gl.uniform1f(U(pThread, 'uCap'), CAP); gl.bindVertexArray(vThread); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NTHREAD);
  gl.useProgram(pDot); eyeTo(pDot, t); gl.uniform1f(U(pDot, 'uDpr'), DPR); gl.bindVertexArray(vDot); gl.drawArrays(gl.POINTS, 0, NDOT);
  gl.useProgram(pGlyph); eyeTo(pGlyph, t); gl.uniform1f(U(pGlyph, 'uCap'), CAP); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U(pGlyph, 'uT'), 0); glyphs(vRuns, LO, tLo, NRUN); glyphs(vKanji, HI, tHi, NK);
  gl.bindVertexArray(null); heroes(); if (dirty) { dirty = false; where(); } }

/* ------------------------------------------------------------------ where one is, in one line: the realm and the family under the middle of the window */
const whereEl = $('where'); let whereKey = '';
function where() { let best = null, bd = 1e9; for (const f of FAM) { const d = Math.hypot(f.x - cam.x, f.y - cam.y) / (f.r + 1); if (d < bd) { bd = d; best = f; } }
  const far = cam.z > 0.72 * ZMAX, realm = best ? ST.realms[best.c.realm] : null, named = best && bd < 1.5 && cam.z < 0.4 * ZMAX, river = !far && NKA > 0 && Math.hypot(cam.x, cam.y) > RD + 1.2, key = far ? 'all' : river ? 'river' : named ? 'f' + best.c.i : realm ? 'r' + realm.i : ''; if (key === whereKey) return; whereKey = key;
  whereEl.innerHTML = far ? (W < 720 ? '宙&ensp;the whole sky' : '宙&ensp;the whole sky: eight realms' + (NKA ? ', and the river of kana round them' : '')) : river ? '<b>天の川</b>&ensp;the river of kana, in the order of the kana' : (realm ? realm.mark + '&ensp;' + realm.name : '') + (named ? '&ensp;›&ensp;<b>' + best.c.key + '</b>&ensp;' + (best.c.gloss || '') : ''); }

/* ------------------------------------------------------------------ the hand */
const hint = $('hint'), used = () => { if (hint.classList.contains('on')) hint.classList.remove('on'); };
cv.addEventListener('wheel', (e) => { e.preventDefault(); used(); const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (e.ctrlKey) pinchStroke(px, py, Math.exp(-e.deltaY / 100));
  else if (e.deltaMode !== 0) pinchStroke(px, py, Math.exp(-e.deltaY * 0.06));       /* a mouse wheel that counts in lines: nearer and farther */
  else carryStroke(px, py, -e.deltaX, -e.deltaY); }, { passive: false });
let gs = 1; cv.addEventListener('gesturestart', (e) => { e.preventDefault(); gs = e.scale; }); cv.addEventListener('gesturechange', (e) => { e.preventDefault(); if (fingers.size) return; used(); const r = cv.getBoundingClientRect(); pinchStroke(e.clientX - r.left, e.clientY - r.top, e.scale / gs); gs = e.scale; });
/* FINGERS ON GLASS (and the mouse): one carries the sky by the point it took; two hold the point between them, which follows them and comes nearer by exactly what they spread. */
const fingers = new Map(); let grab = null, two = null;
const spot = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const grabAt = (px, py, fresh) => { const h = under(px, py), A = [h.A[0], h.A[1], h.A[2]]; project(A, p0); return { A, ox: p0[0] - px, oy: p0[1] - py, x0: px, y0: py, t0: fresh ? performance.now() : 0, moved: !fresh }; };
cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; const [px, py] = spot(e); fingers.set(e.pointerId, [px, py]); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* it has gone already */ }
  if (fingers.size === 1) { grab = grabAt(px, py, true); two = null; }
  else if (fingers.size === 2) { grab = null; const [a, b] = [...fingers.values()], h = under((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); two = { A: [h.A[0], h.A[1], h.A[2]], min: h.min, k: h.k, d0: Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])), D0: cam.z - h.A[2], opened: false }; } });
cv.addEventListener('pointermove', (e) => { if (!fingers.has(e.pointerId)) return; const [px, py] = spot(e); fingers.set(e.pointerId, [px, py]);
  if (two && fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])), floor = Math.min(two.min, two.D0), D = two.D0 * two.d0 / d; used();
    if (two.k >= 0 && !two.opened && D < floor && Math.log(floor / D) > 0.3) { two.opened = true; openIt({ kind: 'kanji', char: SK.kanji[two.k][0], dive: true }); }
    cam.z = Math.min(ZMAX, two.A[2] + clamp(D, floor, 1e9)); hold(two.A, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); bound(); dirty = true; return; }
  if (!grab) return; if (!grab.moved && Math.hypot(px - grab.x0, py - grab.y0) < 5) return; grab.moved = true; used(); hold(grab.A, px + grab.ox, py + grab.oy); bound(); dirty = true; });
const lift = (e, click) => { if (!fingers.has(e.pointerId)) return; const [px, py] = spot(e); fingers.delete(e.pointerId); const g = grab; grab = null; two = null;
  if (fingers.size === 1) { const [q] = [...fingers.values()]; grab = grabAt(q[0], q[1], false); }   /* (one finger of two stays: it goes on carrying from where it is, with no jump) */
  else if (click && g && !g.moved && performance.now() - g.t0 < 600) clickAt(px, py); };
cv.addEventListener('pointerup', (e) => lift(e, true)); cv.addEventListener('pointercancel', (e) => lift(e, false));
const ro = new ResizeObserver(size); ro.observe(root); window.addEventListener('resize', size); api.cleanup.push(() => { ro.disconnect(); window.removeEventListener('resize', size); });

/* ------------------------------------------------------------------ begin: the family 言 in the middle, as the app's own sky opens */
size(); { const first = FAM.find((f) => f.c.key === '言') || FAM[0]; cam.x = first.x; cam.y = first.y - 0.6; cam.z = first.z + F / clamp(W / 46, 18, 34); bound(); }   /* (34 px to the unit in a wide window, as the app's sky opens; in a narrow one farther off, so the whole figure of 言 stands in it) */
if (Q.get('fps')) { const m = $('meter'); m.hidden = false; setInterval(() => { if (!frames.length) return; const s = frames.slice().sort((a, b) => a - b); m.textContent = 'frame ' + s[s.length >> 1].toFixed(1) + ' ms · worst ' + s[s.length - 1].toFixed(1) + ' ms'; }, 500); }
$('wait').remove(); lap('ready'); requestAnimationFrame(draw);
window.__ONE__ = { cam, project, under, pinchStroke, carryStroke, hold, P, SIZE, PIN, NN, WORDS_AT, words: SK.words, kanji: SK.kanji, FAM, frames, stats, times, RD, get F() { return F; }, get ZMAX() { return ZMAX; }, get size() { return [W, H]; }, get heroes() { return heroCount; }, get paper() { return !!paperAt; }, KX, KY, KZ, KS, KW, kanaWords: KANA, RK1, counts: { kanji: NK, kana: NKA, writing: NRUN, segments: NSEG, chars: chars.size } };
api.cleanup.push(() => { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); if (window.__ONE__ && window.__ONE__.cam === cam) delete window.__ONE__; });
}
