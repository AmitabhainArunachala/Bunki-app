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
    ? 'Spread two fingers on anything, or click it, to go into it  ·  again, and its page opens  ·  Esc goes back'
    : 'Spread two fingers on anything, or click it, to go into it  ·  Esc goes back';
  const ctrl = { externalPaused: false, sync: null, rafActive: () => false, isPaused: () => !!(ctrl.externalPaused || (opt.paused && opt.paused())) };
  const api = { ok: true, destroyed: false, wrap: root, S: { foot: 0, paused: ctrl.isPaused(), view: { over: null } }, cleanup: [], front: null, ownShown: 0, moon: 1, setLook() {}, setFront(list) { api.front = list; },
    setPaused(on) { ctrl.externalPaused = !!on; api.S.paused = ctrl.isPaused(); if (ctrl.sync) ctrl.sync(); },
    isPaused() { return ctrl.isPaused(); },
    rafActive() { return ctrl.rafActive(); },
    destroy() { if (api.destroyed) return; api.destroyed = true; api.ok = false; for (const fn of api.cleanup) { try { fn(); } catch (e) { /* going anyway */ } } root.remove(); } };
  run(host, opt, root, api, ctrl).catch((err) => { api.ok = false; console.error('one sky', err); if (opt.onFail && !api.destroyed) opt.onFail(err); });
  return api;
}

/* (what follows is the whole sky, as one function; it is not indented) */
async function run(host, opt, root, api, ctrl) {
const $ = (id) => root.querySelector(`[data-one="${id}"]`);
const cv = $('c'), gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('one sky: this browser gives no WebGL2');
const Q = new URLSearchParams(location.search), times = {}, T0 = performance.now(), lap = (name) => { times[name] = Math.round(performance.now() - T0); };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ------------------------------------------------------------------ the data: the sky's own files, read and not changed */
const [ST, SK, KN, CX] = await Promise.all([fetch(opt.starsUrl || new URL('../star6/sky-stars.json', import.meta.url)).then((r) => r.json()), fetch(opt.dataUrl || new URL('../../data/share_alike/sky.json', import.meta.url)).then((r) => r.json()),
  fetch(opt.kanaUrl || new URL('../star6/sky-kana.json', import.meta.url)).then((r) => r.json()).catch(() => null),   /* (without the kana file the sky stands without its river) */
  opt.contextUrl ? fetch(opt.contextUrl).then((r) => r.json()).catch(() => null) : null]);   /* (the app's reading: sentences, and where each word stands in them; without it the sky is silent) */
if (api.destroyed) return;
lap('data');
const UA = ST.unitsAround, UH = ST.unitsHigh, NK = ST.stars.length, RD = Math.sqrt(UA * UH / Math.PI) * 1.04, wrapX = (d) => d - UA * Math.round(d / UA);

/* ------------------------------------------------------------------ the world: one round sky, made once */
const famByI = new Map();
const FAM = ST.constellations.map((c) => { const th = TAU / 4 - TAU * c.at[0] / UA, rho = RD * Math.sqrt(clamp(c.at[1] / UH, 0.01, 1));
  const f = { c, x: rho * Math.cos(th), y: rho * Math.sin(th), tx: 0, ty: 0, r: 1, fr: 0.6, lo: 0, k: [], z: [12, 0, -16, -36][clamp((c.tier || 4) - 1, 0, 3)] + (hash(c.i + 1) - 0.5) * [3, 6, 9, 12][clamp((c.tier || 4) - 1, 0, 3)] };   /* (DEPTH IS WEIGHT: the 24 great families float nearest, the 71 smallest about 48 units behind them; met at 17 units, a great family's kanji stand 45 px tall and a small family behind it is a far constellation) */ famByI.set(c.i, f); return f; });
const SIZE = new Float32Array(NK), PIN = new Uint8Array(NK), OX = new Float32Array(NK), OY = new Float32Array(NK), PX = new Float64Array(NK), PY = new Float64Array(NK), PZ = new Float32Array(NK), NN = new Float32Array(NK), FOF = new Array(NK);
for (let k = 0; k < NK; k += 1) { const s = ST.stars[k], f = famByI.get(s[0]), b = clamp(s[5], 0, 1.2); FOF[k] = f; f.k.push(k); OX[k] = wrapX(s[2] - f.c.at[0]); OY[k] = s[3] - f.c.at[1]; PIN[k] = s[1] === 0 ? 1 : 0;
  SIZE[k] = PIN[k] ? 0.46 + 0.14 * b : 0.34 + 0.13 * b; if (PIN[k]) { f.fr = Math.max(f.fr, Math.hypot(OX[k], OY[k]) + 0.4); f.lo = Math.min(f.lo, OY[k]); } }
for (const f of FAM) { for (const stroke of f.c.figure || []) for (const pt of stroke) { const dx = wrapX(pt[0] - f.c.at[0]), dy = pt[1] - f.c.at[1]; f.fr = Math.max(f.fr, Math.hypot(dx, dy) + 0.2); f.lo = Math.min(f.lo, dy); }
  f.r = Math.max(f.fr + 0.7, 0.99 * Math.sqrt(f.k.length)); f.tx = f.x; f.ty = f.y; }
/* the families find room in the disc: no two closer than their sizes allow, each as near its own place on the clock as that leaves (the smaller yields more) */
for (let it = 0; it < 700; it += 1) { for (let i = 0; i < FAM.length; i += 1) { const a = FAM[i]; for (let j = i + 1; j < FAM.length; j += 1) { const b = FAM[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); const need = a.r + b.r + 0.5; if (d >= need) continue;
      if (d < 1e-6) { dx = hash(i * 7 + j) - 0.5; dy = hash(i * 13 + j) - 0.5; d = Math.hypot(dx, dy); } const push = (need - d) * 0.5, wa = b.r / (a.r + b.r), wb = 1 - wa; a.x -= dx / d * push * wa * 2; a.y -= dy / d * push * wa * 2; b.x += dx / d * push * wb * 2; b.y += dy / d * push * wb * 2; } }
  const pull = it < 560 ? 0.012 : 0; for (const f of FAM) { f.x += (f.tx - f.x) * pull; f.y += (f.ty - f.y) * pull; const rho = Math.hypot(f.x, f.y), lim = RD - f.r * 0.85; if (rho > lim && rho > 0) { f.x *= lim / rho; f.y *= lim / rho; } } }
for (let k = 0; k < NK; k += 1) { const f = FOF[k], s = ST.stars[k]; PX[k] = f.x + OX[k]; PY[k] = f.y + OY[k]; PZ[k] = PIN[k] ? f.z : f.z - 1.5 - 7.5 * clamp((s[4] - 0.42) / 0.475, 0, 1); }   /* (30 Nov: 1.5 to 9 units behind its figure (first 0.6 to 4: too timid to be seen), the rarer the deeper, now that whatever stands in front of the thing the hand holds dissolves as one flies past it. His word on the flat sky of 28 Nov: "I don:t get it..". Before that: 0.15 to 0.75 units behind its figure, the rarer the deeper. At 0.6 to 3 units the figure's own kanji stood huge in the way of a flight to one of them, seen 28 Nov; at 0.25 to 1.2 two critics still named the figure's kanji beside it as a second place to look) */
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
const ZRIM = -6, RK0 = RD + 1.5, RK1 = NKA ? RD * Math.sqrt(((KN && KN.riverTo) || 32) / UH) + 2.6 : RD + 1.7;   /* (RK1: the frame of the whole sky, where the realms' arcs run) */
for (let i = 0; i < NKA; i += 1) { const w = KANA[i], th = TAU / 4 - TAU * w[5] / UA, rho = RD * Math.sqrt(w[6] / UH) + 1.4; KX[i] = rho * Math.cos(th); KY[i] = rho * Math.sin(th); KZ[i] = -22 - 16 * w[7]; KS[i] = 0.40 + 0.16 * clamp(w[8], 0, 1); KR[i] = 0.27 * [...w[0]].length * KS[i] + 0.3; }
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
for (const pt of SK.parts || []) { want(pt[0] || ''); want(pt[2] || ''); } want('·');
for (const r of ST.realms) want(r.mark + '  ' + r.name);
const glossOf = (w) => (w[1] || '').split(/[,;(]/)[0].trim().slice(0, 26);
for (const w of KANA) { want(w[0]); want(glossOf(w)); }
const glossW = (wd) => (wd[2] || '').split(/[,;(]/)[0].trim().slice(0, 28);
for (let k = 0; k < NK; k += 1) for (const wi of (ST.wordsOf[k] || []).slice(0, WORDS_ROUND + 1)) { want(SK.words[wi][0]); want(SK.words[wi][1] || ''); }
for (let c = 32; c < 127; c += 1) want(String.fromCharCode(c));
try { await document.fonts.load(`800 44px ${FACE}`, [...chars.keys()].join('')); } catch (e) { /* the page's fallback face draws them */ }
lap('font');
function makeSheet(list, CELL, GLYPH, RADIUS, face = FACE, weight = 800) { const COLS = Math.ceil(Math.sqrt(list.length)), ROWS = Math.ceil(list.length / COLS), w = COLS * CELL, h = ROWS * CELL, out = new Uint8Array(w * h), adv = new Float32Array(list.length), CUTOFF = 0.25;
  const c = document.createElement('canvas'); c.width = w; c.height = CELL; const g = c.getContext('2d', { willReadFrequently: true }), n = CELL, INF = 1e20, go = new Float64Array(n * n), gi = new Float64Array(n * n), f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint16Array(n);
  const edt1 = (grid, off, stride) => { v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[off]; let k = 0; for (let q = 1; q < n; q += 1) { f[q] = grid[off + q * stride]; const q2 = q * q; let s; do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k += 1; v[k] = q; z[k] = s; z[k + 1] = INF; }
    for (let q = 0, k2 = 0; q < n; q += 1) { while (z[k2 + 1] < q) k2 += 1; const r = v[k2], qr = q - r; grid[off + q * stride] = f[r] + qr * qr; } };
  const edt = (grid) => { for (let x = 0; x < n; x += 1) edt1(grid, x, n); for (let y = 0; y < n; y += 1) edt1(grid, y * n, 1); };
  for (let row = 0; row < ROWS; row += 1) { const i0 = row * COLS, i1 = Math.min(list.length, i0 + COLS); g.clearRect(0, 0, w, CELL); g.font = `${weight} ${GLYPH}px ${face}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    for (let i = i0; i < i1; i += 1) { const x = (i - i0) * CELL; g.save(); g.beginPath(); g.rect(x, 0, CELL, CELL); g.clip(); g.fillText(list[i], x + CELL / 2, CELL / 2 + GLYPH * 0.36); g.restore(); adv[i] = list[i].codePointAt(0) > 0x2e7f ? 1 : Math.max(0.24, g.measureText(list[i]).width / GLYPH); }
    const img = g.getImageData(0, 0, w, CELL).data;
    for (let i = i0; i < i1; i += 1) { const cx = (i - i0) * CELL; for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const a = img[(y * w + cx + x) * 4 + 3] / 255, j = y * n + x; go[j] = a === 1 ? 0 : a === 0 ? INF : Math.pow(Math.max(0, 0.5 - a), 2); gi[j] = a === 1 ? INF : a === 0 ? 0 : Math.pow(Math.max(0, a - 0.5), 2); }
      edt(go); edt(gi); const base = row * CELL * w + cx; for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const j = y * n + x, d = Math.sqrt(go[j]) - Math.sqrt(gi[j]); out[base + y * w + x] = Math.round(clamp(255 - 255 * (d / RADIUS + CUTOFF), 0, 255)); } } }
  return { data: out, w, h, COLS, ROWS, adv, CELL, GLYPH, RADIUS }; }
const LO = makeSheet([...chars.keys()], 64, 44, 8); lap('small sheet');
const HI = makeSheet(SK.kanji.map((r) => r[0]), 128, 88, 16); lap('large sheet');
/* THE GREAT SIGNS. Behind every family stands its radical, written by the brush (the app's own brush face) in ink a little darker than the night: one bold calm form in each view,
 * with weight and no light of its own. Behind every realm, farther still, its sign. They are far, so they slide and grow slower than the kanji in front of them. */
const FACEB = '"Yuji Syuku", "Shippori Mincho B1", "Noto Serif JP", serif', signs = new Map(); for (const f of FAM) if (!signs.has(f.c.key)) signs.set(f.c.key, signs.size); for (const r of ST.realms) if (!signs.has(r.mark)) signs.set(r.mark, signs.size);
try { await document.fonts.load('400 176px "Yuji Syuku"', [...signs.keys()].join('')); } catch (e) { /* the mincho writes them */ }
const BR = makeSheet([...signs.keys()], 256, 176, 28, FACEB, 400); lap('brush sheet');
const marks = []; for (const f of FAM) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const k of f.k) if (PIN[k]) { x0 = Math.min(x0, PX[k]); x1 = Math.max(x1, PX[k]); y0 = Math.min(y0, PY[k]); y1 = Math.max(y1, PY[k]); }
  f.cx = x0 <= x1 ? (x0 + x1) / 2 : f.x; f.cy = x0 <= x1 ? (y0 + y1) / 2 : f.y; const i = signs.get(f.c.key); marks.push(f.cx, f.cy, f.z - 10, 3.25 * f.fr + 1.3, i % BR.COLS, Math.floor(i / BR.COLS), 0, 0); }
for (const r of ST.realms) { let sx = 0, sy = 0, sw = 0; for (const f of FAM) if (f.c.realm === r.i) { sx += f.x * f.k.length; sy += f.y * f.k.length; sw += f.k.length; } if (!sw) continue; const i = signs.get(r.mark), area = (r.to - r.from) / UA * Math.PI * RD * RD;
  marks.push(sx / sw, sy / sw, -52, 0.90 * Math.sqrt(area), i % BR.COLS, Math.floor(i / BR.COLS), 1, 0); }
const MARKS = new Float32Array(marks), NMARK = MARKS.length / 8;   /* the kanji themselves stand up to 420 px tall: their own sheet at twice the grain */

/* ------------------------------------------------------------------ what is drawn: glyphs, each hanging from one fixed place */
const STR = 14, runs = [], threads = [], WORDS_AT = new Array(NK), WORDS = [], WSCALE = 0.07, HEROPX = 150, SOUND_AT = new Array(NK), LINE = new Array(NK);
/* THE SOUND FAMILIES of the sky's own data: kanji that share a written part and the on-reading it carries (吾 gives ゴ to 語 and 悟). At a kanji they are named on its parts line in gold, and a click on one is a flight to it. */
const SOUNDS = new Map(); for (const row of SK.sound || []) SOUNDS.set(row[0] + '|' + row[1], row[2]);
/* A WORD IS A PLACE, at a fourteenth of its kanji's scale (WSCALE): it has one fixed spot in its kanji's ring, and it grows as one comes to it like everything else. It comes as near as HEROPX tall. */
const heroPx = (w) => Math.min(HEROPX, W / (w.wide + 7.7));
/* THE SKY SPEAKS. When the hand has been still for five seconds a sentence of the reading passes: a fine light runs from kanji to kanji in the order the sentence is written with them,
 * and the sentence stands at the foot, each kanji lit as the light reaches it. Nothing changes place; any touch ends it; then the sky is quiet for a quarter of a minute. */
const KOF = new Map(); SK.kanji.forEach((r, i) => KOF.set(r[0], i)); const SENT = (CX && CX.sentences) || [], SAY = Q.get('say');
let pass = null, lastHand = performance.now(), nextPass = performance.now() + (SAY ? 1500 : 6000), atWord = -1, atKanji = -1;
const touched = () => { lastHand = performance.now(); if (pass && !pass.cut) pass.cut = lastHand; };
function passStart(now) { let best = null; for (let n = 0; n < 60; n += 1) { const s = SENT[SAY ? (n * 37 + Number(SAY)) % SENT.length : Math.floor(Math.random() * SENT.length)]; if (!s || !s[1] || s[1].length > 46) continue;
    const text = [...s[1]], stops = []; text.forEach((ch, ci) => { const k = KOF.get(ch); if (k !== undefined) stops.push([k, ci]); }); if (stops.length < 3 || stops.length > 14) continue;
    let on = 0; for (const [k] of stops) { const D = cam.z - PZ[k]; if (D <= 0.3) continue; const sx = W / 2 + F * (PX[k] - cam.x) / D, sy = H / 2 - F * (PY[k] - cam.y) / D; if (sx > 20 && sx < W - 20 && sy > 20 && sy < H - 20) on += 1; }
    const score = on / stops.length + (s[0] >= 0 ? 0.15 : 0) + (s[2] ? 0.05 : 0); if (on >= 2 && (!best || score > best.score)) best = { score, text, en: s[2] || '', stops }; }
  if (best) pass = { ...best, t0: now, cut: 0 }; else nextPass = now + 4000; }
const pushRun = (A, text, o) => { let total = 0; const cells = []; for (const ch of text) { const i = chars.get(ch); if (i === undefined) continue; cells.push(i); total += LO.adv[i]; } let x = o.align === 'left' ? 0 : o.align === 'right' ? -total : -total / 2;
  for (const i of cells) { runs.push(A[0], A[1], A[2], o.px || 0, o.py || 0, x + LO.adv[i] / 2, o.line || 0, i % LO.COLS, Math.floor(i / LO.COLS), o.size, o.kind, o.tone == null ? 1 : o.tone, total, o.room || 0); x += LO.adv[i]; } return total; };
const KHI = new Float32Array(NK * STR);
order.forEach((k, n) => { const r = SK.kanji[k], A = [PX[k], PY[k], PZ[k]], S = SIZE[k], room = NN[k] * 0.94, tone = 0.62 + 0.38 * clamp(ST.stars[k][5], 0, 1);
  KHI.set([A[0], A[1], A[2], 0, 0, 0, 0, k % HI.COLS, Math.floor(k / HI.COLS), S, PIN[k] ? 0 : 5, tone, 1, 0], n * STR);
  pushRun(A, readingOf(r), { size: S, kind: 1, py: -0.66, tone: 0.96, room }); pushRun(A, r[1] || '', { size: S, kind: 1, py: -0.66, line: -1.15, tone: 0.64, room });
  /* its parts under its meaning: the radical in red, the part that gives the sound with that sound ("言 say + 吾 i ゴ"). A third line, written only when the kanji stands large. */
  { const bits = [], sibs = r[6] >= 0 && r[7] ? (SOUNDS.get(r[6] + '|' + r[7]) || []).filter((q) => q !== k && q >= 0 && q < NK).slice(0, 4) : [];
    for (const pi of r[5] || []) { const pt = (SK.parts || [])[pi]; if (!pt || !pt[0]) continue; if (bits.length) bits.push(['  +  ', 0.5]); bits.push([pt[0], pi === r[8] ? 2 : 0.92]); if (pt[2]) bits.push([' ' + pt[2], 0.56]); if (pi === r[6] && r[7] && !sibs.length) bits.push([' ' + r[7], 0.80]); }
    if (sibs.length && bits.length) { bits.push(['  ·  ' + r[7] + ' as in ', 0.62]); for (const q of sibs) bits.push([SK.kanji[q][0], 1.3, q]); }
    let total = 0; const cells = []; for (const [text, tone, to] of bits) for (const ch of text) { const ci = chars.get(ch); if (ci === undefined) continue; cells.push([ci, tone, to]); total += LO.adv[ci]; }
    let x = -total / 2; if (cells.length > 2) { LINE[k] = { total, room }; for (const [ci, tone, to] of cells) { runs.push(A[0], A[1], A[2], 0, -0.66, x + LO.adv[ci] / 2, -2.42, ci % LO.COLS, Math.floor(ci / LO.COLS), S, 1, tone, total, room); if (to !== undefined) (SOUND_AT[k] || (SOUND_AT[k] = [])).push({ k: to, x: x + LO.adv[ci] / 2 }); x += LO.adv[ci]; } } }
  /* its words stand round it, each written outward from the kanji, in the places where no neighbour stands near (a kanji in a crowded stroke of its figure shows fewer);
   * the commonest word takes the place nearest the top */
  const free = []; for (let j = 0; j < WORDS_ROUND; j += 1) { const al = (205 - (j + 0.5) * 230 / WORDS_ROUND) * Math.PI / 180; let open = true; around(A[0], A[1], (m) => { if (!open || m === k || Math.abs(PZ[m] - PZ[k]) > 0.45) return; const dx = PX[m] - A[0], dy = PY[m] - A[1], d = Math.hypot(dx, dy); if (d > 1.2 * (S + SIZE[m]) + 0.1) return;
      let da = Math.abs(Math.atan2(dy, dx) - al) % TAU; if (da > Math.PI) da = TAU - da; if (da < 0.87) open = false; }); if (open) free.push(al); }
  free.sort((a, b) => Math.abs(a - TAU / 4) - Math.abs(b - TAU / 4) || b - a); if (!free.length) stats.kanjiWithNoWordPlace += 1;
  const ws = (ST.wordsOf[k] || []).slice(0, free.length); stats.wordsShown += ws.length; ws.forEach((wi, j) => { const al = free[j], cs = Math.cos(al), sn = Math.sin(al), rad = Math.abs(cs) > 0.9 ? 0.72 : Math.abs(cs) > 0.5 ? 0.86 : 0.80, text = SK.words[wi][0];
    let wide = 0; for (const ch of text) { const ci = chars.get(ch); if (ci !== undefined) wide += LO.adv[ci]; }
    const Sw = WSCALE * S, wx = A[0] + rad * cs * S + (cs < 0 ? -0.5 : 0.5) * wide * Sw, wy = A[1] + (rad * sn + 0.03) * S, i0 = runs.length / STR; pushRun([wx, wy, A[2]], text, { size: Sw, kind: 2, room: 16 });
    (WORDS_AT[k] || (WORDS_AT[k] = [])).push(WORDS.length); WORDS.push({ wi, k, x: wx, y: wy, z: A[2], S: Sw, wide, i0, n: runs.length / STR - i0, tone: 1, reach: 16 });
    const r0 = 0.52 / Math.max(Math.abs(cs), Math.abs(sn)) + 0.02, r1 = rad - 0.045; if (r1 > r0 + 0.02) threads.push(A[0], A[1], A[2], r0 * cs, r0 * sn + 0.015, r1 * cs, r1 * sn + 0.03, S); });   /* a fine thread from the kanji to each of its words */
  /* A SECOND RING, for a kanji with more words than the first ring has places: the next commonest, a little smaller, farther out, in the directions that are open (six: to the sides and aslant, never straight above) */
  const more = ws.length >= 3 ? (ST.wordsOf[k] || []).slice(ws.length, ws.length + 8) : []; if (more.length) { const free2 = []; for (let j = 0; j < 8; j += 1) { const al = (205 - j * 230 / 7) * Math.PI / 180; let open = true; if (Math.abs(Math.sin(al)) > 0.8) continue;   /* (no place straight above: at the distance at which a kanji is framed it lies outside the window, and its thread would run off the top to nothing) */
      around(A[0], A[1], (m) => { if (!open || m === k || Math.abs(PZ[m] - PZ[k]) > 0.45) return; const dx = PX[m] - A[0], dy = PY[m] - A[1], d = Math.hypot(dx, dy); if (d > 1.62 * S + 0.6 * SIZE[m]) return; let da = Math.abs(Math.atan2(dy, dx) - al) % TAU; if (da > Math.PI) da = TAU - da; if (da < 0.72) open = false; }); if (open) free2.push(al); }
    free2.sort((a, b) => Math.abs(Math.sin(a)) - Math.abs(Math.sin(b)) || b - a); more.slice(0, free2.length).forEach((wi, j) => { const al = free2[j], cs = Math.cos(al), sn = Math.sin(al), rad = 1.30, text = SK.words[wi][0]; let wide = 0; for (const ch of text) { const ci = chars.get(ch); if (ci !== undefined) wide += LO.adv[ci]; }
      const Sw = 0.058 * S, wx = A[0] + rad * cs * S + (cs < 0 ? -0.5 : 0.5) * wide * Sw, wy = A[1] + (rad * sn + 0.03) * S, i0 = runs.length / STR; pushRun([wx, wy, A[2]], text, { size: Sw, kind: 2, room: 30 });
      WORDS_AT[k].push(WORDS.length); WORDS.push({ wi, k, x: wx, y: wy, z: A[2], S: Sw, wide, i0, n: runs.length / STR - i0, tone: 1, reach: 30 }); stats.wordsShown += 1; threads.push(A[0], A[1], A[2], 1.12 * cs, 1.12 * sn + 0.03, (rad - 0.04) * cs, (rad - 0.04) * sn + 0.03, S); }); } });
for (const f of FAM) pushRun([f.x, f.y + f.lo - 1.25, f.z], f.c.key + '  ' + (f.c.gloss || ''), { size: 2 * f.fr, kind: 3, tone: (f.c.tier || 4) <= 2 ? 1 : 0.82 });
for (const r of ST.realms) { const th = TAU / 4 - TAU * ((r.from + r.to) / 2) / UA, cs = Math.cos(th); pushRun([(RK1 + 1.8) * cs, (RK1 + 1.8) * Math.sin(th), ZRIM], r.mark + '  ' + r.name, { size: 1, kind: 4, align: cs > 0.2 ? 'left' : cs < -0.2 ? 'right' : 'centre' }); }
for (const r of ST.realms) { const th = TAU / 4 - TAU * ((r.from + r.to) / 2) / UA; pushRun([(RK1 + 2.6) * Math.cos(th), (RK1 + 2.6) * Math.sin(th), ZRIM], r.mark, { size: 1, kind: 8 }); }
KANA.forEach((w, i) => { const A = [KX[i], KY[i], KZ[i]]; KW[i] = pushRun(A, w[0], { size: KS[i], kind: 6, tone: w[2] === 'k' ? 0.45 : 1 }); pushRun(A, glossOf(w), { size: KS[i], kind: 7, py: -1.05, tone: 0.62 }); });
const RUNS = new Float32Array(runs), NRUN = RUNS.length / STR, THREADS = new Float32Array(threads), NTHREAD = THREADS.length / 8;
/* the figures: each family's radical, stroke by stroke through its own kanji, as fine lines */
const SEG = 10, segs = []; for (const f of FAM) for (const stroke of f.c.figure || []) { const pts = stroke.map((pt) => { const k = pt[2]; return k >= 0 && k < NK && FOF[k] === f ? [PX[k], PY[k], PZ[k]] : [f.x + wrapX(pt[0] - f.c.at[0]), f.y + pt[1] - f.c.at[1], f.z]; });
  const at = [0]; for (let i = 1; i < pts.length; i += 1) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = at[at.length - 1] || 1;
  for (let i = 1; i < pts.length; i += 1) segs.push(pts[i - 1][0], pts[i - 1][1], pts[i - 1][2], pts[i][0], pts[i][1], pts[i][2], 2 * f.fr, f.c.tier || 4, at[i - 1] / len, at[i] / len); }   /* (each piece knows where along its stroke it lies, so the stroke can be thin where the brush lands and lifts and fuller between) */
/* the eight realms as arcs along the rim, each under its own name (the same critics: the names stood "far from their groups") */
for (const r of ST.realms) { const a0 = TAU / 4 - TAU * r.from / UA, a1 = TAU / 4 - TAU * r.to / UA, n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.045)), rr = RK1; for (let i = 0; i < n; i += 1) { const u = a0 + (a1 - a0) * i / n, v = a0 + (a1 - a0) * (i + 1) / n; segs.push(rr * Math.cos(u), rr * Math.sin(u), ZRIM, rr * Math.cos(v), rr * Math.sin(v), ZRIM, RD * 0.9, 1, 0.5, 0.5); } }
const SEGS = new Float32Array(segs), NSEG = SEGS.length / SEG;
/* the stars as points of light (what a kanji is from far). No dust: the rarer kanji, deep behind their figures, are the far field, and every point of light is a kanji. */
const NDOT = NK + NKA, DOTS = new Float32Array(NDOT * 6); for (let k = 0; k < NK; k += 1) DOTS.set([PX[k], PY[k], PZ[k], SIZE[k], clamp(ST.stars[k][5], 0, 1.2), PIN[k] ? 0 : 1], k * 6);
for (let i = 0; i < NKA; i += 1) DOTS.set([KX[i], KY[i], KZ[i], KS[i], 0.25 + 0.5 * clamp(KANA[i][8], 0, 1), 2], (NK + i) * 6);
lap('glyphs laid');

/* ------------------------------------------------------------------ the eye: a place over the sky and a height. It looks straight down; it never turns. */
const cam = { x: 0, y: 0, z: 45 }, FOV = 36 * Math.PI / 180; let CAP = 0.42;   /* CAP: the nearest a kanji comes is 42 % of the window's height, so that its words stand round it inside the window */
let W = 1, H = 1, DPR = 1, F = 1, ZMAX = 200, dirty = true, asleep = false;
const project = (A, o) => { const D = cam.z - A[2]; o[0] = W / 2 + F * (A[0] - cam.x) / D; o[1] = H / 2 - F * (A[1] - cam.y) / D; o[2] = D; return o; };
/** put the eye where the world's point A stands at the screen's (X, Y), at the height it has */
const hold = (A, X, Y) => { const D = cam.z - A[2]; cam.x = A[0] - (X - W / 2) * D / F; cam.y = A[1] + (Y - H / 2) * D / F; };
/** what is under the pointer: the kanji drawn on top there; or, in an empty place, the point at the depth of the nearest kanji */
const hit = { k: -1, kana: -1, word: -1, item: -1, A: [0, 0, 0], min: 2.2 };
/* THE DEPTH THE HAND HOLDS. The last thing the fingers took has a depth; whatever stands well in front of that depth is dissolved (drawn and taken alike), so a kanji deep behind
 * a figure can be flown to through the figure. It changes only when the fingers take something else, and then over a quarter of a second. */
let holdZ = 0, seaX = 0; const seaCam = [0];
function under(px, py) { let best = -1, bestD = 1e9, nearK = -1, nearPx = 1e9; for (let k = 0; k < NK; k += 1) { const D = cam.z - PZ[k], dn = SIZE[k] * F / (CAP * H); if (D < 0.5 * dn || D < 0.62 * (cam.z - holdZ)) continue;
    const sx = W / 2 + F * (PX[k] - cam.x) / D, sy = H / 2 - F * (PY[k] - cam.y) / D, dd = Math.hypot(sx - px, sy - py); if (dd < nearPx) { nearPx = dd; nearK = k; } if (dd < Math.max(11, 0.55 * SIZE[k] * F / D) && D < bestD) { bestD = D; best = k; } }
  let kana = -1, kanaD = 1e9, nearD = nearK >= 0 ? cam.z - PZ[nearK] : -1; for (let i = 0; i < NKA; i += 1) { const D = cam.z - KZ[i]; if (D < 0.3 || D < 0.62 * (cam.z - holdZ)) continue; const sx = W / 2 + F * (KX[i] - cam.x) / D, sy = H / 2 - F * (KY[i] - cam.y) / D, em = KS[i] * F / D, dd = Math.hypot(sx - px, sy - py);
    if (dd < nearPx) { nearPx = dd; nearD = D; } if (Math.abs(sx - px) < Math.max(11, 0.5 * KW[i] * em + 3) && Math.abs(sy - py) < Math.max(11, 0.62 * em) && D < kanaD) { kanaD = D; kana = i; } }
  let word = -1, wordD = 1e9; for (let i = 0; i < WORDS.length; i += 1) { const w = WORDS[i], D = cam.z - w.z; if (D <= 0.01) continue; const em = w.S * F / D; if (em < 10.5) continue; const sx = W / 2 + F * (w.x - cam.x) / D; if (Math.abs(sx - px) > 0.5 * w.wide * em + 5) continue;
    const sy = H / 2 - F * (w.y - cam.y) / D; if (Math.abs(sy - py) > 0.62 * em + 4) continue; if (D < wordD) { wordD = D; word = i; } }
  let item = -1; for (let i = 0; i < worldItems.length; i += 1) { const it = worldItems[i], D = cam.z - it.z; if (D <= 0.01) continue; const em = it.S * F / D; if (em < (it.type === 'k' ? 54 : 17)) continue;
    const sx = W / 2 + F * (it.x - cam.x) / D, sy = H / 2 - F * (it.y - cam.y) / D; if (Math.abs(sx - px) < 0.5 * it.wide * em + 5 && Math.abs(sy - py) < 0.62 * em + 4) { item = i; break; } }
  hit.word = -1; hit.item = -1;
  if (item >= 0) { const it = worldItems[item]; hit.k = -1; hit.kana = -1; hit.item = item; hit.A[0] = it.x; hit.A[1] = it.y; hit.A[2] = it.z; hit.min = it.S * F / 190; return hit; }
  if (word >= 0) { const w = WORDS[word]; hit.k = -1; hit.kana = -1; hit.word = word; hit.A[0] = w.x; hit.A[1] = w.y; hit.A[2] = w.z; hit.min = w.S * F / heroPx(w); return hit; }
  hit.k = best; hit.kana = -1; if (best >= 0 && !(kana >= 0 && kanaD < bestD)) { hit.A[0] = PX[best]; hit.A[1] = PY[best]; hit.A[2] = PZ[best]; hit.min = SIZE[best] * F / (CAP * H); return hit; }
  if (kana >= 0) { hit.k = -1; hit.kana = kana; hit.A[0] = KX[kana]; hit.A[1] = KY[kana]; hit.A[2] = KZ[kana]; hit.min = KS[kana] * F / 110; return hit; }   /* (a word of the river comes as near as 110 px to the kana) */
  const D = nearD > 0 ? nearD : Math.max(cam.z, 3); hit.A[0] = cam.x + (px - W / 2) * D / F; hit.A[1] = cam.y - (py - H / 2) * D / F; hit.A[2] = cam.z - D; hit.min = 2.2; return hit; }
/* the edges of the world: the eye's height ends where the whole sky stands in the window, and there it stands over the middle; lower, it stays over the sky */
const bound = () => { cam.z = Math.min(cam.z, ZMAX); const lim = (RK1 + 6) * clamp((ZMAX - cam.z) / (0.25 * ZMAX), 0, 1), rho = Math.hypot(cam.x, cam.y); if (rho > lim) { const s = lim / Math.max(rho, 1e-9); cam.x *= s; cam.y *= s; } };
/* ONE STROKE HOLDS ONE THING. What the fingers took when a pinch or a carry began stays theirs until they rest for a sixth of a second or go to another place (the Mac's own
 * glide after a carry is the same stroke). */
const stroke = { kind: '', t: 0, px: 0, py: 0, A: [0, 0, 0], X: 0, Y: 0, min: 2.2, k: -1, word: -1, over: 0 }, p0 = [0, 0, 0];
/* THE DOOR IS THE APP'S. This sky only says what was picked: a kanji the fingers flew into (a spread that goes on past the nearest it comes), a kanji or a word that was clicked. */
const openIt = (t) => { if (!opt.onOpen) return false; if (opt.canOpen && !opt.canOpen(t)) return false; opt.onOpen(t); return true; };
function take(kind, px, py) { const now = performance.now(); if (stroke.kind === kind && now - stroke.t < 170 && Math.hypot(px - stroke.px, py - stroke.py) < 8) { stroke.t = now; return; }
  const h = under(px, py); stroke.kind = kind; stroke.t = now; stroke.px = px; stroke.py = py; stroke.A[0] = h.A[0]; stroke.A[1] = h.A[1]; stroke.A[2] = h.A[2]; stroke.min = h.min; stroke.k = h.k; stroke.word = h.word; stroke.over = 0; project(stroke.A, p0); stroke.X = p0[0]; stroke.Y = p0[1]; }
const settle = () => { bound(); project(stroke.A, p0); stroke.X = p0[0]; stroke.Y = p0[1]; dirty = true; };   /* (where an edge of the world stopped it, the stroke goes on from where the thing really stands) */
/** A pinch: what the fingers took grows by exactly s and stays where it is on the screen. */
function pinchStroke(px, py, s) { take('pinch', px, py); const A = stroke.A, D = cam.z - A[2], floor = Math.min(stroke.min, D);
  if ((stroke.k >= 0 || stroke.word >= 0) && s > 1 && D / s < floor) { stroke.over += Math.log(s * floor / D); if (stroke.over > 0.3) { stroke.over = -1e9; if (stroke.k >= 0) openIt({ kind: 'kanji', char: SK.kanji[stroke.k][0], dive: true }); else { const wd = SK.words[WORDS[stroke.word].wi]; openIt({ kind: 'word', word: wd[0], reading: wd[1] }); } } }   /* the flight goes on into the kanji, or into the word: a third more spread than brings it as near as it comes opens the app's own page of it */
  cam.z = Math.min(ZMAX, A[2] + clamp(D / s, floor, 1e9)); hold(A, stroke.X, stroke.Y); settle(); }
/* A CLICK IS ANSWERED BY A FLIGHT to the thing clicked: under a second, eased, and any touch of the hand ends it where it is. A thing in sight is brought to the middle as it grows.
 * A thing out of sight (the other kanji of a word, far across the sky) is reached by rising until both ends are in view and coming down on it. Escape goes back the way one came. */
let flight = null, cameBy = -1; const trail = [];   /* cameBy: the word one came through to the kanji one is at (its place in THAT kanji's ring), underlined there until one goes on or back */
function flyTo(A, D1, o = {}) { cameBy = -1; if (!o.back) { trail.push({ x: cam.x, y: cam.y, z: cam.z, hold: holdZ }); if (trail.length > 32) trail.shift(); }
  project(A, p0); const D0 = Math.max(0.02, cam.z - A[2]), on = p0[2] > 0 && p0[0] > -0.15 * W && p0[0] < 1.15 * W && p0[1] > -0.15 * H && p0[1] < 1.15 * H, plan = Math.hypot(A[0] - cam.x, A[1] - cam.y);
  flight = { A: [A[0], A[1], A[2]], on, D0, D1, X0: p0[0], Y0: p0[1], x0: cam.x, y0: cam.y, t0: performance.now(), ms: on ? clamp(420 + 190 * Math.abs(Math.log(D0 / D1)), 480, 900) : clamp(900 + plan * 9, 1000, 1700), bump: on ? 0 : Math.min(plan, 0.7 * ZMAX) };
  stroke.kind = ''; stroke.A[0] = A[0]; stroke.A[1] = A[1]; stroke.A[2] = A[2]; stroke.k = -1; stroke.word = -1; return true; }
function flyStep(now) { const f = flight; if (!f) return; const u = clamp((now - f.t0) / f.ms, 0, 1), e = u * u * u * (u * (6 * u - 15) + 10), D = Math.exp(lerp(Math.log(f.D0), Math.log(f.D1), e));
  if (f.on) { cam.z = f.A[2] + D; hold(f.A, lerp(f.X0, W / 2, e), lerp(f.Y0, H / 2, e)); }
  else { cam.z = Math.min(ZMAX, f.A[2] + D + f.bump * Math.sin(Math.PI * e)); cam.x = lerp(f.x0, f.A[0], e); cam.y = lerp(f.y0, f.A[1], e); }
  dirty = true; if (u >= 1) { flight = null; project(stroke.A, p0); stroke.X = p0[0]; stroke.Y = p0[1]; } }
const famDist = (f) => Math.max(F / 90, 2.5 * f.fr * F / H, 2.3 * f.fr * F / W), flyKanji = (k) => flyTo([PX[k], PY[k], PZ[k]], SIZE[k] * F / (CAP * H)), flyWord = (i) => flyTo([WORDS[i].x, WORDS[i].y, WORDS[i].z], WORDS[i].S * F / heroPx(WORDS[i]));
/** A click. On a thing one is not yet at: the eye goes to it. On the thing one stands at (a kanji or a word as near as it comes): the app's own page of it opens. */
function clickAt(px, py) { if (atKanji >= 0 && SOUND_AT[atKanji]) { const k = atKanji, D = cam.z - PZ[k], par = SIZE[k] * F / D, L = LINE[k], em = Math.min(par * 0.18, 34, L.room * (F / D) / Math.max(L.total, 1)), sx = W / 2 + F * (PX[k] - cam.x) / D, sy = H / 2 - F * (PY[k] - cam.y) / D + 0.66 * par + 2.42 * em;
    if (par >= 300 && Math.abs(py - sy) < 0.8 * em) for (const sb of SOUND_AT[k]) if (Math.abs(px - (sx + sb.x * em)) < 0.62 * em) return flyKanji(sb.k); }   /* a kanji that shares the sound part, on the parts line: the eye goes to it */
  const h = under(px, py);
  if (h.item >= 0) { const it = worldItems[h.item]; if (it.type === 'k') { const from = atWord >= 0 ? WORDS[atWord].wi : -1, by = (WORDS_AT[it.k] || []).find((i) => WORDS[i].wi === from); flyKanji(it.k); cameBy = by === undefined ? -1 : by; return true; } const at = (WORDS_AT[it.home] || []).find((i) => WORDS[i].wi === it.wi); return at !== undefined ? flyWord(at) : flyKanji(it.home); }
  if (h.word >= 0) { const w = WORDS[h.word], em = w.S * F / (cam.z - w.z); if (em >= 0.8 * heroPx(w)) { const wd = SK.words[w.wi]; return openIt({ kind: 'word', word: wd[0], reading: wd[1] }); } return flyWord(h.word); }
  if (h.kana >= 0 && KS[h.kana] * F / (cam.z - KZ[h.kana]) >= 12) return openIt({ kind: 'word', word: KANA[h.kana][0], reading: KANA[h.kana][0] });
  if (h.k >= 0) { const par = SIZE[h.k] * F / (cam.z - PZ[h.k]); if (par >= 0.8 * CAP * H) return openIt({ kind: 'kanji', char: SK.kanji[h.k][0] }); if (par >= 16) return flyKanji(h.k); }
  /* a constellation whose kanji are still stars: the eye goes to that family, and stands where its whole figure fills the window */
  let fam = null, fd = 1e9; for (const f of FAM) { const D = cam.z - f.z; if (D <= 1) continue; const d = Math.hypot(W / 2 + F * (f.cx - cam.x) / D - px, H / 2 - F * (f.cy - cam.y) / D - py) / Math.max(26, (f.fr + 0.6) * F / D); if (d < 1 && d < fd) { fd = d; fam = f; } }
  if (fam && cam.z - fam.z > 1.25 * famDist(fam)) return flyTo([fam.cx, fam.cy, fam.z], famDist(fam));
  return false; }
/** A carry: what the fingers took follows them by (dx, dy) px. */
function carryStroke(px, py, dx, dy) { take('carry', px, py); stroke.X += dx; stroke.Y += dy; hold(stroke.A, stroke.X, stroke.Y); settle(); }

/* ------------------------------------------------------------------ the drawing */
const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src); return s; };
const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
const ulocs = new Map(), U = (p, n) => { let m = ulocs.get(p); if (!m) ulocs.set(p, m = {}); return n in m ? m[n] : (m[n] = gl.getUniformLocation(p, n)); };
const CR = (64 / 44).toFixed(5);
/* THE SKY'S OWN SLOW LIFE. Every depth floats a little by itself, on a path of its own that closes in about half a minute; the farther a thing lies behind what the hand
 * holds, the more (up to about seven pixels, at every scale); the plane the hand holds does not move at all. Places are not changed by it: it is the eye's picture of a deep thing that sways. */
const DRIFT = 'float front(float D){ float r = D/uHold; return mix(0.16, 1., smoothstep(0.50, 0.92, r))*smoothstep(0.20, 0.34, r); } vec2 drift(float z, float D){ float ph = fract(z*7.31 + 0.137)*6.2832, amp = 0.0045*D*smoothstep(1.03, 1.55, D/uHold); return amp*vec2(sin(uV.w*0.21 + ph), cos(uV.w*0.17 + ph*1.7)); }';
const pGlyph = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec2 aP; in vec2 aO; in vec2 aCell; in vec3 aS; in vec2 aR; uniform vec3 uC; uniform vec4 uV; uniform vec2 uGrid; uniform vec2 uSdf; uniform float uCap; uniform float uHold; ${DRIFT}
out vec2 vUV; out float vA; out float vTone; out float vScale; out float vHere; flat out float vKind;
void main(){ float D = uC.z - aA.z; if (D < 0.05) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float sc = uV.z/D, size = aS.x, kind = aS.y, par = size*sc, em = par, a = 0., dn = size*uV.z/(uCap*uV.y), nearK = smoothstep(0.5*dn, 0.94*dn, D), big = 1. - smoothstep(185., 215., par), here = 0.;   /* above 185 px a kanji is written by the browser's own type, laid over this one (see heroes) */
  if (kind < 0.5) a = smoothstep(8., 12., par)*nearK*big;
  else if (kind < 1.5) { em = min(min(par*0.18, 34.), aR.y*sc/max(aR.x, 1.)); a = smoothstep(60., 96., par)*nearK*smoothstep(7., 11., em); }
  else if (kind < 2.5) { em = par; a = smoothstep(10.5, 15., par)*nearK*(1. - smoothstep(112., 132., par)); }   /* a word, a place of its own: above 112 px the browser's own type writes it (see heroes) */
  else if (kind < 3.5) { em = clamp(par*0.10, 12., 30.); a = smoothstep(70., 150., par)*(1. - smoothstep(1500., 2600., par)); here = 1. - smoothstep(0.3, 1.0, length(aA.xy + vec2(0., size*0.5 + 1.) - uC.xy)/(size*0.5 + 2.5)); par = 0.; }   /* (the family the eye stands over: its name turns red, by nearness alone) */
  else if (kind < 4.5) { em = clamp(sc*1.9, 13., 19.); a = (1. - smoothstep(15., 24., sc))*step(720., uV.x); par = 0.; }
  else if (kind < 5.5) a = smoothstep(17., 24., par)*nearK*big;
  else if (kind < 6.5) a = smoothstep(8., 12., par)*nearK;                                   /* a word of the river of kana */
  else if (kind < 7.5) { em = min(par*0.5, 20.); a = smoothstep(26., 40., par)*nearK; }      /* and what it means, under it */
  else if (kind < 8.5) { em = 17.; a = (1. - smoothstep(15., 24., sc))*(1. - step(720., uV.x)); par = 0.; }   /* a realm's mark alone, where the window is too narrow for its name */
  else if (kind < 10.5) { em = clamp(0.36*par, 9.5, 40.); a = smoothstep(22., 28., par)*nearK; }  /* THE WORLD OF A WORD (sizes in the word's own em): its reading above it, from when the word is 28 px tall, */
  else if (kind < 11.5) { em = min(0.24*par, 32.); a = smoothstep(46., 74., par)*nearK; }      /* its meaning below, */
  else if (kind < 12.5) { em = 0.8*par; a = smoothstep(64., 104., par)*nearK; }                /* its kanji to its sides, */
  else if (kind < 13.5) { em = min(0.2*par, 32.); a = smoothstep(84., 124., par)*nearK; }      /* each of those kanji's other words beyond it, */
  else { em = min(0.085*par, 14.); a = smoothstep(104., 136., par)*nearK; }                    /* and the reading of each of those words above it */
  bool isKanji = kind < 0.5 || (kind > 4.5 && kind < 5.5); float far = 1. - 0.60*smoothstep(1.06, 1.75, D/uHold);
  if (isKanji) a *= front(D);                                         /* a kanji in front of the depth the hand holds thins to a ghost, and is gone before it reaches the eye: one flies through it */
  else { a *= smoothstep(0.50, 0.92, D/uHold); if (kind < 3.5 || (kind > 5.5 && kind < 7.5)) a *= 1. - smoothstep(1.12, 1.45, D/uHold); }   /* small writing in front goes altogether; and the names and words of what lies well behind are not written at all (half-written, they read as dirt: seen) */
  /* WHAT STANDS OFF THE EYE'S AXIS STEPS BACK. lat = how far a thing stands from the middle of the window, in its own size. A large kanji beside the one the eye is at dims and loses its
   * reading and words; a word's siblings dim; only the word one is at shows its world. A function of where the eye is and of nothing else: carry the eye to the neighbour and they change places. */
  float px0 = size*sc, lat = length((aA.xy - uC.xy)*sc)/max(px0, 1.), aside = 0.;
  if (isKanji) { aside = smoothstep(220., 330., px0)*smoothstep(0.8, 1.5, lat); a *= mix(1., 0.36, aside); if (kind > 4.5) a *= (1. - 0.55*smoothstep(1.04, 1.5, D/uHold))*(1. - 0.35*smoothstep(120., 260., px0)*smoothstep(1.2, 1.6, D/uHold)); }   /* (and a family's rarer kanji are fainter the deeper they lie) */
  else if (kind < 1.5) a *= (1. - smoothstep(220., 330., px0)*smoothstep(0.8, 1.5, lat))*(aO.y < -2. ? smoothstep(230., 330., px0) : 1.);
  else if (kind < 2.5) a *= (1. - smoothstep(aR.y, aR.y*1.5, lat))*mix(1., 0.3, smoothstep(60., 100., px0)*smoothstep(2.6, 4.6, lat));   /* (aR.y: how far from the middle a word of this ring may stand, in its own em: 16 for the first ring, 30 for the second) */
  else if (kind > 9.5 && kind < 10.5) a *= (1. - smoothstep(aR.y, aR.y*1.5, lat))*mix(1., 0.3, smoothstep(60., 100., px0)*smoothstep(2.6, 4.6, lat));                     /* (a word's reading goes with the word) */
  else if (kind > 10.5) a *= 1. - smoothstep(2.6, 4.6, lat);
  if (a < 0.004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 c = (aA.xy + drift(aA.z, D) - uC.xy)*sc + aP*par + aO*em + aQ*em*${CR};
  gl_Position = vec4(c*2./uV.xy, 0., 1.); vUV = (aCell + vec2(aQ.x + 0.5, 0.5 - aQ.y))/uGrid; vA = a; vTone = (kind < 0.5 || (kind > 4.5 && kind < 5.5)) ? mix(aS.z, 1., smoothstep(40., 160., size*sc))*(0.93 + 0.07*sin(uV.w*(0.45 + fract(aA.x*12.9898 + aA.y*78.233)*1.1) + aA.x*7.))*far*mix(1., 0.42, aside) : aS.z;   /* (what lies behind the depth the hand holds is dim; what lies at it stands in its full light, whatever its size) */ vScale = em/uSdf.y; vKind = kind; vHere = here; }`,   /* (a written kanji keeps its star's slow shimmer in its light: the sky's own life, with nothing changing place) */
`#version 300 es
precision highp float; in vec2 vUV; in float vA; in float vTone; in float vScale; in float vHere; flat in float vKind; uniform sampler2D uT; uniform vec2 uSdf; out vec4 o;
void main(){ float d = texture(uT, vUV).r, w = clamp(0.7/(uSdf.x*vScale), 0.003, 0.24), core = smoothstep(0.75 - w, 0.75 + w, d);
  bool kanji = vKind < 0.5 || (vKind > 4.5 && vKind < 5.5) || (vKind > 11.5 && vKind < 12.5);
  vec3 col = kanji ? mix(vec3(0.36, 0.44, 0.62), vec3(0.99, 0.955, 0.865), vTone) : vKind < 1.5 ? (vTone > 1.5 ? vec3(0.96, 0.43, 0.30) : vTone > 1.15 ? vec3(0.98, 0.82, 0.50) : vec3(0.94, 0.90, 0.79)*vTone) : vKind < 2.5 ? (vTone > 2.5 ? vec3(0.99, 0.66, 0.46) : vTone > 1.5 ? vec3(0.99, 0.84, 0.50) : vec3(0.80, 0.86, 0.96)) : vKind < 3.5 ? mix(vec3(0.96, 0.80, 0.50)*vTone, vec3(0.97, 0.40, 0.28), vHere) : vKind < 4.5 ? vec3(0.74, 0.82, 0.95) : vKind < 6.5 ? mix(vec3(0.70, 0.80, 0.96), vec3(0.97, 0.93, 0.84), vTone) : vKind < 7.5 ? vec3(0.84, 0.82, 0.76)*vTone : vKind < 8.5 ? vec3(0.80, 0.86, 0.96) : vKind < 10.5 ? vec3(0.95, 0.90, 0.78) : vKind < 11.5 ? vec3(0.66, 0.64, 0.58) : vKind < 13.5 ? vec3(0.80, 0.86, 0.96) : vec3(0.76, 0.73, 0.64);   /* (a word of the learner's own is gold, one of them that is slipping is warmer still) */
  float halo = kanji ? 0. : smoothstep(0.40, 0.72, d)*0.62;   /* small writing carries its own dark edge, so it reads over a star */
  o = vec4(col*core*vA, max(core, halo)*vA); }`);
const pDot = prog(`#version 300 es
in vec3 aA; in vec3 aS; uniform vec3 uC; uniform vec4 uV; uniform float uDpr; uniform float uHold; out float vA; ${DRIFT}
void main(){ float D = uC.z - aA.z; if (D < 0.3) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; } float par = aS.x*uV.z/D, tw = 0.86 + 0.14*sin(uV.w*(0.6 + aS.y*1.7) + aS.y*40.), g0 = aS.z < 0.5 ? 6. : aS.z < 1.5 ? 13. : 6., g1 = aS.z < 0.5 ? 10. : aS.z < 1.5 ? 19. : 10.;
  gl_Position = vec4((aA.xy + drift(aA.z, D) - uC.xy)*uV.z/D*2./uV.xy, 0., 1.); float faint = aS.z < 0.5 ? 0. : 1. - clamp(aS.y, 0., 1.), seen = aS.z < 0.5 ? 1. : smoothstep(0., 1.4, par - (1.0 + 3.4*faint));   /* (a star on a figure shows from any distance; a rarer one from the nearer the rarer it is) */
  gl_PointSize = clamp(par*0.34, 1.6, 6.5)*uDpr; vA = (0.45 + 0.55*clamp(aS.y, 0., 1.))*tw*(1. - smoothstep(g0, g1, par))*seen*front(D)*(1. - 0.5*smoothstep(1.06, 1.75, D/uHold)); }`,
`#version 300 es
precision highp float; in float vA; out vec4 o; void main(){ float r = length(gl_PointCoord - .5)*2., a = (1. - smoothstep(0.3, 1., r))*vA; o = vec4(vec3(0.985, 0.95, 0.86)*a, a); }`);
const pLine = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec3 aB; in vec2 aS; in vec2 aT; uniform vec3 uC; uniform vec4 uV; uniform float uHold; out float vA; out float vX; ${DRIFT}
void main(){ float Da = uC.z - aA.z, Db = uC.z - aB.z; if (Da < 0.3 || Db < 0.3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 a = (aA.xy + drift(aA.z, Da) - uC.xy)*uV.z/Da, b = (aB.xy + drift(aB.z, Db) - uC.xy)*uV.z/Db, t = normalize(b - a + vec2(1e-5)), n = vec2(-t.y, t.x); float fam = aS.x*uV.z/((Da + Db)*.5), tt = mix(aT.x, aT.y, aQ.x + .5), w = mix(1.0, 1.7, smoothstep(60., 500., fam))*(aT.x == aT.y ? 1. : (0.50 + 0.95*pow(sin(3.14159*clamp(tt, 0., 1.)), 0.6))*(aS.y < 2.5 ? 1.2 : 1.));
  vec2 p = mix(a, b, aQ.x + .5) + n*aQ.y*2.*(w + 1.); gl_Position = vec4(p*2./uV.xy, 0., 1.); vX = aQ.y*2.*(w + 1.)/w; vA = smoothstep(13., 36., fam)*(1. - smoothstep(1400., 3000., fam))*mix(0.80, 0.52, step(2.5, aS.y))*front((Da + Db)*.5)*(1. - 0.62*smoothstep(1.06, 1.75, (Da + Db)*.5/uHold)); }`,
`#version 300 es
precision highp float; in float vA; in float vX; out vec4 o; void main(){ float a = (1. - smoothstep(0.55, 1.25, abs(vX)))*vA; o = vec4(vec3(0.96, 0.79, 0.47)*a, a); }`);
const pThread = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec4 aP; in float aS; uniform vec3 uC; uniform vec4 uV; uniform float uCap; uniform float uHold; out float vA; out float vX; ${DRIFT}
void main(){ float D = uC.z - aA.z; if (D < 0.05) { gl_Position = vec4(2., 2., 2., 1.); return; } float sz = abs(aS), sc = uV.z/D, par = sz*sc, dn = sz*uV.z/(uCap*uV.y), a = (aS < 0. ? smoothstep(64., 104., par) : smoothstep(150., 215., par))*smoothstep(0.5*dn, 0.94*dn, D)*smoothstep(0.50, 0.92, D/uHold);
  { vec2 c0 = (aA.xy - uC.xy)*sc; float lat = length(c0)/max(par, 1.); a *= aS < 0. ? 1. - smoothstep(2.6, 4.6, lat) : 1. - smoothstep(220., 330., par)*smoothstep(0.8, 1.5, lat);
    /* a thread goes where its word goes: the word at its far end is written only within its ring's reach of the middle (16 of its own em for the first ring, 30 for the second), and so is the thread.
       (Seen by two critics of other families at 英: short strokes at the window's edge with no words attached. They were the threads of a kanji standing outside the window, to words too far off to be written.) */
    if (aS > 0.) { float ring2 = step(1., length(aP.xy)), reach = mix(16., 30., ring2); a *= 1. - smoothstep(reach, reach*1.5, length(c0 + aP.zw*par)/max(mix(0.07, 0.058, ring2)*par, 1.)); } }
  if (a < 0.004) { gl_Position = vec4(2., 2., 2., 1.); return; } vec2 c = (aA.xy + drift(aA.z, D) - uC.xy)*sc, p0 = c + aP.xy*par, p1 = c + aP.zw*par, t = normalize(p1 - p0 + vec2(1e-5)), n = vec2(-t.y, t.x);
  vec2 p = mix(p0, p1, aQ.x + .5) + n*aQ.y*4.; gl_Position = vec4(p*2./uV.xy, 0., 1.); vX = aQ.y*4.; vA = a*0.5; }`,
`#version 300 es
precision highp float; in float vA; in float vX; out vec4 o; void main(){ float a = (1. - smoothstep(0.5, 1.2, abs(vX)))*vA; o = vec4(vec3(0.72, 0.80, 0.94)*a, a); }`);
const pMark = prog(`#version 300 es
in vec2 aQ; in vec3 aA; in vec4 aS; uniform vec3 uC; uniform vec4 uV; uniform vec2 uGrid; uniform float uHold; out vec2 vUV; out float vA; out vec2 vP; ${DRIFT}
void main(){ float D = uC.z - aA.z; if (D < 0.5) { gl_Position = vec4(2., 2., 2., 1.); return; } float sc = uV.z/D, em = aS.x*sc, a;
  if (aS.w < 0.5) a = smoothstep(190., 330., em)*(1. - 0.5*smoothstep(1700., 3800., em));      /* a family's sign: ink behind the family one is at, from when it is large enough to be a form; still there, quieter, when one stands inside it */
  else a = smoothstep(60., 110., em)*(1. - smoothstep(170., 260., em));                       /* a realm's sign: from far, and gone before one is among its families */
  if (a < 0.004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 c = (aA.xy + drift(aA.z, D) - uC.xy)*sc + aQ*em*(256./176.); gl_Position = vec4(c*2./uV.xy, 0., 1.); vUV = (aS.yz + vec2(aQ.x + .5, .5 - aQ.y))/uGrid; vA = a; vP = (aQ*aS.x*(256./176.) + aA.xy)*6.; }`,
`#version 300 es
precision highp float; in vec2 vUV; in float vA; in vec2 vP; uniform sampler2D uT; uniform vec4 uInk; out vec4 o;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
void main(){ float d = texture(uT, vUV).r, body = smoothstep(0.66, 0.83, d), pool = smoothstep(0.66, 0.76, d)*(1. - smoothstep(0.80, 0.94, d));   /* the edge is soft, as ink that has bled into paper; a little darker where it pooled */
  float grain = 0.90 + 0.10*vn(vP) + 0.07*(vn(vP*4.3) - .5), a = clamp(body*grain + pool*0.10, 0., 1.)*vA*uInk.a; o = vec4(uInk.rgb*a, a); }`);
/* the sea of cloud one stands over: warm, low, at the foot of the picture; it drifts by itself and slides under a carry, fastest at the foot */
const pSea = prog(`#version 300 es
in vec2 aQ; out vec2 v; void main(){ v = aQ; gl_Position = vec4(aQ*2., 0., 1.); }`,
`#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec4 uV; uniform vec2 uSea;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }
void main(){ float y = (v.y + .5)*uV.y - uSea.y, h = 0.21*uV.y; if (y > h) { o = vec4(0.); return; } float up = clamp(y/h, 0., 1.), x = (v.x + .5)*uV.x + uSea.x*mix(1.30, 0.40, up);
  vec2 q = vec2(x/(mix(520., 300., up)) + uV.w*0.0045, y/(mix(150., 90., up)) + 3.); float n = fbm(q), n2 = fbm(q*2.1 + 9.), rise = 1. - up;
  float a = smoothstep(0.34, 0.86, rise*0.80 + (n - .5)*0.95)*rise*0.50; vec3 col = mix(vec3(0.30, 0.33, 0.44), vec3(0.88, 0.76, 0.54), smoothstep(0.30, 0.78, n2*0.55 + rise*0.50));
  o = vec4(col*a, a); }`);
/* the ground of it all: the round sky as one soft body of light with cloud in it, lying far behind the kanji (so it slides and grows slower than they do) */
const pBack = prog(`#version 300 es
in vec2 aQ; out vec2 v; void main(){ v = aQ; gl_Position = vec4(aQ*2., 0., 1.); }`,
`#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec3 uC; uniform vec4 uV; uniform float uRD; uniform float uFrame; uniform float uPaper; uniform vec2 uRiver; uniform vec4 uMoon; uniform sampler2D uP;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }
void main(){ vec2 P = uC.xy + v*uV.xy*max(uC.z + 26., 4.)/uV.z; float rho = length(P)/(uRD*1.25), body = 1. - smoothstep(0.90, 1.22, rho + (fbm(P*0.035) - .5)*0.36), cloud = fbm(P*0.022 + vec2(uV.w*0.0012, 0.));
  vec3 c = mix(vec3(0.014, 0.026, 0.066), vec3(0.046, 0.088, 0.192), body); c += vec3(0.085, 0.14, 0.27)*body*smoothstep(0.38, 0.86, cloud)*0.5;
  if (uPaper > 0.) {   /* the paper has come: one whole sheet under the whole sky, 600 units behind the kanji (so it hardly grows as one flies in, and slides slowly, as far stars do), and its own fibre once more, finer, for when one is near */
    vec2 Pf = uC.xy + v*uV.xy*(uC.z + 600.)/uV.z, u2 = vec2(Pf.x/470. + 0.37, 0.21 - Pf.y/262.2); vec2 u1 = vec2(Pf.x/941. + 0.5, 0.5 - Pf.y/525.); vec3 sheet = mix(textureLod(uP, u1, 5.).rgb, texture(uP, u1).rgb, 0.60);   /* (the sheet at six tenths of its own contrast: a ground, not a subject) */
    float fine = dot(texture(uP, u2).rgb, vec3(0.3, 0.5, 0.2))/max(dot(textureLod(uP, u2, 6.).rgb, vec3(0.3, 0.5, 0.2)), 0.012);
    vec2 P0 = uC.xy + v*uV.xy*(uC.z + 6.)/uV.z; float inside = 1. - smoothstep(0.985, 1.035, length(P0)/uFrame);   /* (inside the sky's frame the sheet is a little lighter; outside, darker) */
    float r0 = length(P0), river = uRiver.y > uRiver.x ? smoothstep(uRiver.x - 0.6, uRiver.x + 2.2, r0)*(1. - smoothstep(uRiver.y - 2.6, uRiver.y - 0.4, r0)) : 0.;   /* (the river of kana: the sheet a little lighter and bluer along it) */
    c = mix(c, sheet*clamp(fine, 0.86, 1.14)*mix(0.58, 1.10, inside)*(1. + river*vec3(0.10, 0.16, 0.26)), uPaper); }
  { vec2 Pm = uC.xy + v*uV.xy*(uC.z + 110.)/uV.z - uMoon.xy; float rm = length(Pm)/uMoon.z, disc = 1. - smoothstep(0.985, 1.02, rm);   /* THE MOON, 110 units behind the sky, upper right as the sky opens: the first sky's one great light */
    if (rm < 2.4) { vec2 m = Pm/uMoon.z; float bands = fbm(vec2(m.x*1.1 + uV.w*0.0035, m.y*4.6 + 2.)), face = fbm(m*2.6 + 7.);
      vec3 mc = mix(vec3(0.36, 0.30, 0.20), vec3(0.51, 0.44, 0.30), smoothstep(0.30, 0.78, face)); mc *= 1. - 0.40*smoothstep(0.50, 0.70, bands)*(1. - smoothstep(0.25, 0.95, abs(m.y)));   /* (old gold: a kanji in front of it must still read) */
      float lit = uMoon.w >= 0.995 ? 1. : smoothstep(-0.05, 0.05, m.x + (1. - 2.*uMoon.w)*sqrt(max(0., 1. - m.y*m.y)));   /* its lit share is the share of the learner's own words that hold */
      c = mix(c, mc*mix(0.13, 1., lit), disc*0.92); c += vec3(0.20, 0.155, 0.085)*(1. - smoothstep(1.0, 2.1, rm))*(1. - disc)*0.26*mix(0.35, 1., uMoon.w); } }
  float r = length(v*vec2(1.15, 1.)); c *= 1. - 0.30*smoothstep(0.42, 0.98, r); o = vec4(c, 1.); }`);
const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
const vaoOf = (p, data, stride, attrs, instanced = true, withQuad = true) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  if (withQuad) { gl.bindBuffer(gl.ARRAY_BUFFER, quad); const l = gl.getAttribLocation(p, 'aQ'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
  if (data) { const b = gl.createBuffer(); vao.buf = b; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); for (const [name, n, off] of attrs) { const l = gl.getAttribLocation(p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride * 4, off * 4); if (instanced && withQuad) gl.vertexAttribDivisor(l, 1); } }
  gl.bindVertexArray(null); return vao; };
const GA = [['aA', 3, 0], ['aP', 2, 3], ['aO', 2, 5], ['aCell', 2, 7], ['aS', 3, 9], ['aR', 2, 12]];
const vRuns = vaoOf(pGlyph, RUNS, STR, GA), vKanji = vaoOf(pGlyph, KHI, STR, GA), vLine = vaoOf(pLine, SEGS, SEG, [['aA', 3, 0], ['aB', 3, 3], ['aS', 2, 6], ['aT', 2, 8]]), vThread = vaoOf(pThread, THREADS, 8, [['aA', 3, 0], ['aP', 4, 3], ['aS', 1, 7]]);
const vDot = vaoOf(pDot, DOTS, 6, [['aA', 3, 0], ['aS', 3, 3]], false, false), vBack = vaoOf(pBack, null, 0, []), vSea = vaoOf(pSea, null, 0, []), vMark = vaoOf(pMark, MARKS, 8, [['aA', 3, 0], ['aS', 4, 3]]);
const texOf = (sh) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, sh.w, sh.h, 0, gl.RED, gl.UNSIGNED_BYTE, sh.data); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
const tLo = texOf(LO), tHi = texOf(HI), tBr = texOf(BR); lap('on the card');
/* THE WORLD OF A WORD. Round every word of the kanji one is at stand, in the word's own em, its reading, its meaning, and its kanji to its sides with their other words (the fork).
 * They are written for the two or three kanji nearest the eye, and are seen, like everything here, by nearness alone: going into a word, one passes its kanji and stands in this. */
const WCAP = 3600, WRUNS = new Float32Array(WCAP * STR), WKAN = new Float32Array(240 * STR), WTHR = new Float32Array(240 * 8), vWRuns = vaoOf(pGlyph, WRUNS, STR, GA), vWKan = vaoOf(pGlyph, WKAN, STR, GA), vWThr = vaoOf(pThread, WTHR, 8, [['aA', 3, 0], ['aP', 4, 3], ['aS', 1, 7]]);
let worldKey = '-', worldItems = [], NWR = 0, NWK = 0, NWT = 0;
function buildWorlds(ks) { const key = ks.join(','); if (key === worldKey) return; worldKey = key; worldItems = []; let nr = 0, nk = 0, nt = 0;
  const wrun = (A, text, o) => { let total = 0; const cells = []; for (const ch of text) { const i = chars.get(ch); if (i === undefined) continue; cells.push(i); total += LO.adv[i]; } let x = o.align === 'left' ? 0 : o.align === 'right' ? -total : -total / 2;
    for (const i of cells) { if (nr >= WCAP) break; WRUNS.set([A[0], A[1], A[2], o.px || 0, o.py || 0, x + LO.adv[i] / 2, 0, i % LO.COLS, Math.floor(i / LO.COLS), o.size, o.kind, 1, total, o.room || 0], nr * STR); nr += 1; x += LO.adv[i]; } return total; };
  for (const k of ks) for (const wIdx of WORDS_AT[k] || []) { const w = WORDS[wIdx], wd = SK.words[w.wi], A = [w.x, w.y, w.z], hw = w.wide / 2;
    wrun(A, wd[1] || '', { size: w.S, kind: 10, py: 0.76, room: w.reach }); wrun(A, glossW(wd), { size: w.S, kind: 11, py: -0.82 }); if (wd[3] >= 1 && wd[3] <= 5) wrun(A, 'N' + wd[3], { size: w.S, kind: 11, py: -1.14 });
    const ks2 = (wd[4] || []).filter((q) => q >= 0 && q < NK).slice(0, 4), n = ks2.length, slots = n === 1 ? [[-1, 0]] : n === 2 ? [[-1, 0], [1, 0]] : n === 3 ? [[-1, 0], [0, -1], [1, 0]] : [[-1, 0.72], [-1, -0.72], [1, 0.72], [1, -0.72]], rows = n === 4 ? 4 : 5;
    ks2.forEach((k2, j) => { const side = slots[j][0], sx = side * (hw + 1.35), sy = side === 0 ? -2.15 : slots[j][1];
      if (nk < 240) { WKAN.set([A[0], A[1], A[2], sx, sy, 0, 0, k2 % HI.COLS, Math.floor(k2 / HI.COLS), w.S, 12, 1, 1, 0], nk * STR); nk += 1; }
      worldItems.push({ type: 'k', k: k2, x: w.x + sx * w.S, y: w.y + sy * w.S, z: w.z, S: 0.8 * w.S, wide: 1 });
      if (nt < 240) { WTHR.set(side === 0 ? [A[0], A[1], A[2], 0, -1.14, 0, sy + 0.5, -w.S] : [A[0], A[1], A[2], side * (hw + 0.14), 0, side * (hw + 0.83), sy, -w.S], nt * 8); nt += 1; }
      (ST.wordsOf[k2] || []).filter((q) => q !== w.wi).slice(0, rows).forEach((wi2, i) => { const y = sy + 0.31 * ((rows - 1) / 2 - i), x = side < 0 ? sx - 0.64 : sx + 0.64, tot = wrun(A, SK.words[wi2][0], { size: w.S, kind: 13, px: x, py: y, align: side < 0 ? 'right' : 'left' }); wrun(A, SK.words[wi2][1] || '', { size: w.S, kind: 14, px: x, py: y + 0.158, align: side < 0 ? 'right' : 'left' });
        worldItems.push({ type: 'w', wi: wi2, home: k2, x: w.x + (x + (side < 0 ? -0.1 : 0.1) * tot) * w.S, y: w.y + y * w.S, z: w.z, S: 0.2 * w.S, wide: tot }); }); }); }
  NWR = nr; NWK = nk; NWT = nt; gl.bindBuffer(gl.ARRAY_BUFFER, vWRuns.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, WRUNS, 0, Math.max(STR, nr * STR)); gl.bindBuffer(gl.ARRAY_BUFFER, vWKan.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, WKAN, 0, Math.max(STR, nk * STR));
  gl.bindBuffer(gl.ARRAY_BUFFER, vWThr.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, WTHR, 0, Math.max(8, nt * 8)); }
/* THE GROUND IS THE APP'S OWN PAPER: print/konshi.webp, indigo-dyed paper with gold flecks, the ground of a gold-ink sutra (the app's sheet rule: one paper per look, no grain made in code).
 * Kanji in shell white and figures in gold line on it. Until the picture has come, and if it never comes, the plain ground drawn in code stands. */
const tPaper = gl.createTexture(); let paperAt = 0; { const img = new Image(); img.onload = () => { if (api.destroyed) return; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPaper); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.activeTexture(gl.TEXTURE0); paperAt = performance.now(); }; img.src = (opt.paperUrl || new URL('../../print/konshi.webp', import.meta.url)).toString(); }
/* THE LEARNER'S OWN WORDS, as the app hands them ([[word, slipping], ...]): where one of them is written round its kanji it is written in gold. Nothing else of a learner is read here. */
function setFront(list) { const own = new Map(); for (const it of list || []) if (it && it[0]) own.set(it[0], it[1] ? 3 : 2); let n = 0; for (const w of WORDS) { const tone = own.get(SK.words[w.wi][0]) || 1; if (tone > 1) n += 1; w.tone = tone; for (let i = 0; i < w.n; i += 1) RUNS[(w.i0 + i) * STR + 11] = tone; }
  gl.bindBuffer(gl.ARRAY_BUFFER, vRuns.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, RUNS); api.ownShown = n;
  let slipping = 0; for (const v of own.values()) if (v === 3) slipping += 1; api.moon = own.size ? 0.35 + 0.65 * (1 - slipping / own.size) : 1; }
api.setFront = setFront; { const first = Q.get('front') ? Q.get('front').split(',').map((w) => [w, false]) : api.front || opt.front; if (first && first.length) setFront(first); }
const eyeTo = (p, t) => { gl.uniform3f(U(p, 'uC'), cam.x, cam.y, cam.z); gl.uniform4f(U(p, 'uV'), W, H, F, t); gl.uniform1f(U(p, 'uHold'), Math.max(0.02, cam.z - holdZ)); };
function size() { const box = root.getBoundingClientRect(); if (box.width < 2 || box.height < 2) { asleep = true; syncPause(); return; } asleep = false;   /* (a host that is put away has no size: the sky keeps what it had and waits) */
  DPR = Math.min(2, window.devicePixelRatio || 1); W = box.width; H = box.height; api.S.foot = opt.foot ? Math.max(0, opt.foot() || 0) : 0; $('hint').style.bottom = (18 + api.S.foot) + 'px';
  /* the line that says where one is stands under whatever of the app lies over the top middle of the sky (its buttons there), never under it */
  { let top = 12; for (const dx of [-150, 0, 150]) { const el = document.elementsFromPoint(box.left + W / 2 + dx, box.top + 30)[0]; if (el && !root.contains(el) && !el.contains(root)) top = Math.max(top, el.getBoundingClientRect().bottom - box.top + 8); } $('where').style.top = Math.min(top, 140) + 'px'; }
  CAP = Math.min(0.42, 0.46 * W / H);   /* (in a tall narrow window the nearest is set by the width, so the kanji and its nearer words stay inside it) */
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); hv.width = cv.width; hv.height = cv.height; heroDrawn = false; F = (H / 2) / Math.tan(FOV / 2); ZMAX = Math.max(2.1 * (RK1 + 5.5) * F / H, 2.0 * (RK1 + (W < 720 ? 5 : 44)) * F / W);   /* (a wide window leaves room at the sides for the realms' names; a narrow one shows their marks only) */ bound(); dirty = true; syncPause(); }
const glyphs = (vao, sheet, tex, count) => { gl.uniform2f(U(pGlyph, 'uGrid'), sheet.COLS, sheet.ROWS); gl.uniform2f(U(pGlyph, 'uSdf'), sheet.RADIUS, sheet.GLYPH); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); };
/* LARGE KANJI IN THE BROWSER'S OWN TYPE. A distance field rounds every corner once it is drawn at several times its grain (seen 28 Nov: a kanji at 420 px looked melted).
 * So from 150 px a kanji is written by the browser itself on a clear sheet over the sky, at exactly the place and size the sky gives it; the field's copy stays under it
 * until the written one is whole (185 px) and then goes. By size alone, as everything here. */
const hv = $('h'), hx = hv.getContext('2d'), HCOL = new Array(NK); for (let k = 0; k < NK; k += 1) { const t = 0.62 + 0.38 * clamp(ST.stars[k][5], 0, 1); HCOL[k] = 'rgb(252, 244, 221)'; }   /* (a kanji large enough to be written by the browser stands in its full light, however rare) */
let heroDrawn = false, heroCount = 0;
function heroes(t) { let any = false; heroCount = 0; const uH = Math.max(0.02, cam.z - holdZ), begin = () => { if (any) return; hx.setTransform(DPR, 0, 0, DPR, 0, 0); hx.clearRect(0, 0, W, H); hx.textAlign = 'center'; hx.textBaseline = 'alphabetic'; any = true; }; for (const k of order) { const D = cam.z - PZ[k]; if (D <= 0) continue; const par = SIZE[k] * F / D; if (par < 150) continue; const dn = SIZE[k] * F / (CAP * H), r = D / uH;
    /* the same float, the same light and the same stepping back as the field's copy of it (see the glyph shader), so the two are one */
    const amp = 0.0045 * D * smooth(1.03, 1.55, r), ph = (PZ[k] * 7.31 + 0.137 - Math.floor(PZ[k] * 7.31 + 0.137)) * TAU, sx = W / 2 + F * (PX[k] + amp * Math.sin(t * 0.21 + ph) - cam.x) / D, sy = H / 2 - F * (PY[k] + amp * Math.cos(t * 0.17 + ph * 1.7) - cam.y) / D;
    if (sx < -par || sx > W + par || sy < -par || sy > H + par) continue; const aside = smooth(220, 330, par) * smooth(0.8, 1.5, Math.hypot(F * (PX[k] - cam.x) / D, F * (PY[k] - cam.y) / D) / par), tone = (1 - 0.60 * smooth(1.06, 1.75, r)) * lerp(1, 0.42, aside);
    const a = smooth(150, 185, par) * smooth(0.5 * dn, 0.94 * dn, D) * lerp(0.16, 1, smooth(0.50, 0.92, r)) * smooth(0.20, 0.34, r) * lerp(1, 0.36, aside) * (PIN[k] ? 1 : (1 - 0.55 * smooth(1.04, 1.5, r)) * (1 - 0.35 * smooth(120, 260, par) * smooth(1.2, 1.6, r))); if (a < 0.004) continue;
    begin();
    hx.globalAlpha = a; hx.fillStyle = `rgb(${Math.round(255 * lerp(0.36, 0.99, tone))}, ${Math.round(255 * lerp(0.44, 0.955, tone))}, ${Math.round(255 * lerp(0.62, 0.865, tone))})`; hx.font = `800 ${par.toFixed(2)}px ${FACE}`; hx.shadowColor = 'rgba(1, 3, 9, 0.55)'; hx.shadowBlur = par * 0.045; hx.shadowOffsetY = par * 0.016; hx.fillText(SK.kanji[k][0], sx, sy + 0.36 * par); heroCount += 1; }
  for (let i = 0; i < WORDS.length; i += 1) { const w = WORDS[i], D = cam.z - w.z; if (D <= 0) continue; const em = w.S * F / D; if (em < 112) continue; const dn = w.S * F / (CAP * H), a = smooth(112, 132, em) * smooth(0.5 * dn, 0.94 * dn, D) * smooth(0.50, 0.92, D / uH) * lerp(1, 0.3, smooth(2.6, 4.6, Math.hypot(F * (w.x - cam.x) / D, F * (w.y - cam.y) / D) / em)); if (a < 0.004) continue;
    const sx = W / 2 + F * (w.x - cam.x) / D, sy = H / 2 - F * (w.y - cam.y) / D, half = 0.5 * w.wide * em; if (sx < -half || sx > W + half || sy < -em || sy > H + em) continue;
    begin();
    hx.globalAlpha = a; hx.fillStyle = w.tone === 3 ? 'rgb(252, 168, 117)' : w.tone === 2 ? 'rgb(252, 214, 128)' : 'rgb(214, 226, 248)'; hx.font = `800 ${em.toFixed(2)}px ${FACE}`; hx.shadowColor = 'rgba(1, 3, 9, 0.55)'; hx.shadowBlur = em * 0.05; hx.shadowOffsetY = em * 0.016; hx.fillText(SK.words[w.wi][0], sx, sy + 0.36 * em); }
  if (cameBy >= 0) { const w = WORDS[cameBy], D = cam.z - w.z, em = D > 0 ? w.S * F / D : 0; if (em >= 12 && em < 110) { begin(); const sx = W / 2 + F * (w.x - cam.x) / D, sy = H / 2 - F * (w.y - cam.y) / D, half = 0.5 * w.wide * em;
      hx.shadowBlur = 0; hx.shadowOffsetY = 0; hx.globalAlpha = 0.85; hx.strokeStyle = 'rgb(240, 200, 120)'; hx.lineWidth = Math.max(1.2, em * 0.06); hx.lineCap = 'round'; hx.beginPath(); hx.moveTo(sx - half, sy + em * 0.62); hx.lineTo(sx + half, sy + em * 0.62); hx.stroke(); } }   /* (the word one came through: a short gold line under it) */
  /* a sentence the word one is at stands in, under it, the word in gold */
  if (atWord >= 0 && CX && CX.wordSent) { const w = WORDS[atWord], D = cam.z - w.z, em = D > 0 ? w.S * F / D : 0, si = (CX.wordSent[w.wi] || [])[0], a = D > 0 ? smooth(104, 136, em) * (1 - smooth(2.6, 4.6, Math.hypot(F * (w.x - cam.x) / D, F * (w.y - cam.y) / D) / Math.max(em, 1))) : 0;
    if (a > 0.01 && si !== undefined && SENT[si]) { begin(); const at = (CX.wordSentAt[w.wi] || [])[0] || [0, 0], full = [...SENT[si][1]]; let lo = 0, hi = full.length; if (full.length > 32) { lo = Math.max(0, Math.min(at[0] - 12, full.length - 32)); hi = Math.min(full.length, lo + 32); }
      const pre = (lo > 0 ? '…' : '') + full.slice(lo, at[0]).join(''), mid = full.slice(at[0], at[0] + at[1]).join(''), post = full.slice(at[0] + at[1], hi).join('') + (hi < full.length ? '…' : ''), fs = clamp(0.15 * em, 13, 23), sx = W / 2 + F * (w.x - cam.x) / D, sy = H / 2 - F * (w.y - cam.y) / D + em * 1.74;
      hx.font = `600 ${fs.toFixed(1)}px ${FACE}`; hx.textAlign = 'left'; hx.shadowColor = 'rgba(2, 5, 14, 0.9)'; hx.shadowBlur = 8; hx.shadowOffsetY = 0; const w0 = hx.measureText(pre).width, w1 = hx.measureText(mid).width, x0 = sx - (w0 + w1 + hx.measureText(post).width) / 2;
      hx.globalAlpha = 0.78 * a; hx.fillStyle = 'rgb(232, 226, 208)'; hx.fillText(pre, x0, sy); hx.fillText(post, x0 + w0 + w1, sy); hx.globalAlpha = a; hx.fillStyle = 'rgb(250, 208, 128)'; hx.fillText(mid, x0 + w0, sy);
      if (SENT[si][2]) { hx.font = `500 ${Math.max(11, fs * 0.62).toFixed(1)}px ${FACE}`; hx.textAlign = 'center'; hx.globalAlpha = 0.5 * a; hx.fillStyle = 'rgb(214, 208, 190)'; hx.fillText(SENT[si][2].length > 96 ? SENT[si][2].slice(0, 94) + '…' : SENT[si][2], sx, sy + fs * 1.15); }
      hx.textAlign = 'center'; hx.shadowBlur = 0; } }
  /* the sentence that is passing */
  if (pass) { const now = performance.now(), per = 420, n = pass.stops.length, age = now - pass.t0, total = n * per + 2600, env = Math.min(1, age / 500) * (pass.cut ? Math.max(0, 1 - (now - pass.cut) / 350) : Math.min(1, Math.max(0, (total - age) / 800)));
    if (age > total || env <= 0) { pass = null; nextPass = now + 12000 + Math.random() * 9000; }
    else { begin(); const head = Math.min(n - 1, age / per), hi = Math.floor(head), pts = pass.stops.map(([k]) => { const D = cam.z - PZ[k]; return D > 0.3 ? [W / 2 + F * (PX[k] - cam.x) / D, H / 2 - F * (PY[k] - cam.y) / D, SIZE[k] * F / D] : null; });
      hx.shadowBlur = 0; hx.shadowOffsetY = 0; hx.lineWidth = 1.3; hx.lineJoin = 'round'; hx.lineCap = 'round'; hx.strokeStyle = 'rgb(240, 200, 120)'; hx.globalAlpha = 0.55 * env; hx.beginPath(); let pen = false;
      for (let i = 0; i <= hi + 1 && i < n; i += 1) { const q = pts[i]; if (!q) { pen = false; continue; } let x = q[0], y = q[1]; if (i === hi + 1) { const a = pts[hi]; if (!a) break; x = a[0] + (q[0] - a[0]) * (head - hi); y = a[1] + (q[1] - a[1]) * (head - hi); } if (pen) hx.lineTo(x, y); else { hx.moveTo(x, y); pen = true; } }
      hx.stroke();
      for (let i = 0; i <= hi; i += 1) { const q = pts[i]; if (!q) continue; const fresh = Math.max(0.35, 1 - (head - i) * 0.22), r = Math.max(9, Math.min(40, q[2] * 0.75)), g = hx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); g.addColorStop(0, 'rgba(250, 214, 140, 0.55)'); g.addColorStop(1, 'rgba(250, 214, 140, 0)');
        hx.globalAlpha = env * fresh; hx.fillStyle = g; hx.beginPath(); hx.arc(q[0], q[1], r, 0, TAU); hx.fill(); if (q[2] < 22) { hx.fillStyle = 'rgb(252, 240, 214)'; hx.font = `800 19px ${FACE}`; hx.fillText(SK.kanji[pass.stops[i][0]][0], q[0], q[1] - 12); } }
      const fs = W < 720 ? 15 : 20, y = H - api.S.foot - (W < 720 ? 76 : 96), str = pass.text.join(''); hx.font = `600 ${fs}px ${FACE}`; hx.textAlign = 'left'; const x0 = (W - hx.measureText(str).width) / 2; hx.shadowColor = 'rgba(2, 5, 14, 0.9)'; hx.shadowBlur = 8;
      hx.globalAlpha = 0.80 * env; hx.fillStyle = 'rgb(236, 230, 212)'; hx.fillText(str, x0, y); hx.fillStyle = 'rgb(250, 208, 128)'; hx.globalAlpha = env; for (let i = 0; i <= hi; i += 1) { const ci = pass.stops[i][1]; hx.fillText(pass.text[ci], x0 + hx.measureText(pass.text.slice(0, ci).join('')).width, y); }
      if (pass.en) { hx.font = `500 13px ${FACE}`; hx.textAlign = 'center'; hx.globalAlpha = 0.55 * env; hx.fillStyle = 'rgb(214, 208, 190)'; hx.fillText(pass.en.length > 110 ? pass.en.slice(0, 108) + '…' : pass.en, W / 2, y + 22); }
      hx.textAlign = 'center'; hx.shadowBlur = 0; } }
  if (!any && heroDrawn) { hx.setTransform(DPR, 0, 0, DPR, 0, 0); hx.clearRect(0, 0, W, H); } heroDrawn = any; }
const MOON = [Number(Q.get('moonx') || 74.6), Number(Q.get('moony') || 35.9), Number(Q.get('moonr') || 8.5)], INK = (Q.get('ink') || '0.010,0.016,0.036,0.52').split(',').map(Number);   /* (trial numbers for looking; the defaults are the sky's) */
const frames = []; let lastT = 0;
let rafId = 0, ready = false, resting = false, inDraw = false;
const shouldPause = () => !!(ctrl.externalPaused || asleep || (opt.paused && opt.paused()));
const stopLoop = () => { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } lastT = 0; };
const startLoop = () => {
  if (api.destroyed || !ready || inDraw || rafId || ctrl.externalPaused || asleep) return;
  const pausedNow = shouldPause();
  if (pausedNow || ctrl.externalPaused || asleep || api.destroyed || !ready || inDraw || rafId) return;
  rafId = requestAnimationFrame(draw);
};
const syncPause = () => { resting = shouldPause(); api.S.paused = resting; if (api.destroyed || resting) stopLoop(); else startLoop(); };
ctrl.sync = syncPause; ctrl.rafActive = () => rafId !== 0; ctrl.isPaused = shouldPause;
api.cleanup.push(stopLoop);
function draw(now) { rafId = 0; if (api.destroyed) return; resting = shouldPause(); api.S.paused = resting; if (resting) { lastT = 0; return; }
  inDraw = true;
  try {
    const t = (now / 1000) % 3600; if (lastT) { frames.push(now - lastT); if (frames.length > 240) frames.shift(); } lastT = now;
    flyStep(now);
    { const dt = Math.min(0.05, frames.length ? frames[frames.length - 1] / 1000 : 0.016); holdZ += (stroke.A[2] - holdZ) * (1 - Math.exp(-dt * 11)); if (Math.abs(stroke.A[2] - holdZ) < 1e-3) holdZ = stroke.A[2];
      seaX += (cam.x - seaCam[0]) * F / Math.max(3, cam.z - holdZ); seaCam[0] = cam.x; }
    gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pBack); eyeTo(pBack, t); gl.uniform1f(U(pBack, 'uRD'), RD); gl.uniform1f(U(pBack, 'uFrame'), RK1); gl.uniform4f(U(pBack, 'uMoon'), MOON[0], MOON[1], MOON[2], api.moon); gl.uniform2f(U(pBack, 'uRiver'), NKA ? RK0 : 1, NKA ? RK1 : 0); gl.uniform1f(U(pBack, 'uPaper'), paperAt ? Math.min(1, (performance.now() - paperAt) / 600) : 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPaper); gl.uniform1i(U(pBack, 'uP'), 1); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(vBack); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(pMark); eyeTo(pMark, t); gl.uniform2f(U(pMark, 'uGrid'), BR.COLS, BR.ROWS); gl.uniform4f(U(pMark, 'uInk'), INK[0], INK[1], INK[2], INK[3]); gl.bindTexture(gl.TEXTURE_2D, tBr); gl.uniform1i(U(pMark, 'uT'), 0); gl.bindVertexArray(vMark); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NMARK);
    gl.useProgram(pLine); eyeTo(pLine, t); gl.bindVertexArray(vLine); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NSEG);
    gl.useProgram(pThread); eyeTo(pThread, t); gl.uniform1f(U(pThread, 'uCap'), CAP); gl.bindVertexArray(vThread); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NTHREAD); if (NWT) { gl.bindVertexArray(vWThr); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NWT); }
    gl.useProgram(pDot); eyeTo(pDot, t); gl.uniform1f(U(pDot, 'uDpr'), DPR); gl.bindVertexArray(vDot); gl.drawArrays(gl.POINTS, 0, NDOT);
    gl.useProgram(pGlyph); eyeTo(pGlyph, t); gl.uniform1f(U(pGlyph, 'uCap'), CAP); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U(pGlyph, 'uT'), 0); glyphs(vRuns, LO, tLo, NRUN); glyphs(vKanji, HI, tHi, NK); if (NWR) glyphs(vWRuns, LO, tLo, NWR); if (NWK) glyphs(vWKan, HI, tHi, NWK);
    gl.useProgram(pSea); gl.uniform4f(U(pSea, 'uV'), W, H, F, t); gl.uniform2f(U(pSea, 'uSea'), seaX, api.S.foot); gl.bindVertexArray(vSea); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!pass && !flight && SENT.length && now - lastHand > (SAY ? 1000 : 5000) && now > nextPass) passStart(now);
    gl.bindVertexArray(null); heroes(t); if (dirty) { dirty = false; where(); }
  } finally { inDraw = false; }
  resting = shouldPause(); api.S.paused = resting;
  if (!resting) startLoop(); }

/* ------------------------------------------------------------------ where one is, in one line: the realm and the family under the middle of the window */
const whereEl = $('where'); let whereKey = '';
function where() { if (flight && !flight.on) { dirty = true; return; }   /* (on a crossing the line waits and says where one lands) */
  let best = null, bd = 1e9; for (const f of FAM) { const d = Math.hypot(f.x - cam.x, f.y - cam.y) / (f.r + 1); if (d < bd) { bd = d; best = f; } }
  /* the kanji and the word one stands at, if any: the large things nearest the middle of the window */
  const near = []; for (let k = 0; k < NK; k += 1) { const D = cam.z - PZ[k]; if (D <= 0) continue; const par = SIZE[k] * F / D; if (par < 150) continue; const d = Math.hypot(F * (PX[k] - cam.x) / D, F * (PY[k] - cam.y) / D) / par; if (d < 2.6) near.push([d, k, par]); }
  near.sort((a, b) => a[0] - b[0]); const kk = near.length && near[0][0] < 1.3 ? near[0][1] : -1; buildWorlds(near.filter((q) => q[2] >= 300).slice(0, 3).map((q) => q[1]));
  let ww = -1, wd = 1e9; if (kk >= 0) for (const i of WORDS_AT[kk] || []) { const w = WORDS[i], D = cam.z - w.z; if (D <= 0) continue; const em = w.S * F / D; if (em < 56) continue; const d = Math.hypot(F * (w.x - cam.x) / D, F * (w.y - cam.y) / D) / em; if (d < 3.2 && d < wd) { wd = d; ww = i; } }
  atWord = ww; atKanji = kk; const fam = kk >= 0 ? FOF[kk] : best, far = cam.z > 0.72 * ZMAX, realm = fam ? ST.realms[fam.c.realm] : null, named = kk >= 0 || (best && bd < 1.5 && cam.z < 0.4 * ZMAX), river = !far && kk < 0 && NKA > 0 && Math.hypot(cam.x, cam.y) > RD + 1.2;
  const key = (far ? 'all' : river ? 'river' : named ? 'f' + fam.c.i : cam.z > 0.3 * ZMAX ? 'sky' : realm ? 'r' + realm.i : '') + '/' + kk + '/' + ww; if (key === whereKey) return; whereKey = key;
  const parts = far ? [W < 720 ? '宙&ensp;the whole sky' : '宙&ensp;the whole sky: eight realms'] : river ? ['天の川&ensp;the river of kana, in the order of the kana']
    : !named && cam.z > 0.3 * ZMAX ? ['宙&ensp;the sky']
    : [realm ? realm.mark + '&ensp;' + realm.name : '', named ? fam.c.key + '&ensp;' + (fam.c.gloss || '') : '', kk >= 0 ? SK.kanji[kk][0] : '', ww >= 0 ? SK.words[WORDS[ww].wi][0] : ''].filter(Boolean);
  whereEl.innerHTML = parts.map((q, i) => (i === parts.length - 1 && parts.length > 1 ? '<b>' + q + '</b>' : q)).join('&ensp;›&ensp;'); }

/* ------------------------------------------------------------------ the hand */
const hint = $('hint'), used = () => { touched(); if (hint.classList.contains('on')) hint.classList.remove('on'); };
cv.addEventListener('wheel', (e) => { e.preventDefault(); used(); flight = null; const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (e.ctrlKey) pinchStroke(px, py, Math.exp(-e.deltaY / 100));
  else if (e.deltaMode !== 0) pinchStroke(px, py, Math.exp(-e.deltaY * 0.06));       /* a mouse wheel that counts in lines: nearer and farther */
  else carryStroke(px, py, -e.deltaX, -e.deltaY); }, { passive: false });
let gs = 1; cv.addEventListener('gesturestart', (e) => { e.preventDefault(); gs = e.scale; }); cv.addEventListener('gesturechange', (e) => { e.preventDefault(); if (fingers.size) return; used(); const r = cv.getBoundingClientRect(); pinchStroke(e.clientX - r.left, e.clientY - r.top, e.scale / gs); gs = e.scale; });
/* FINGERS ON GLASS (and the mouse): one carries the sky by the point it took; two hold the point between them, which follows them and comes nearer by exactly what they spread. */
const fingers = new Map(); let grab = null, two = null;
const spot = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const grabAt = (px, py, fresh) => { const h = under(px, py), A = [h.A[0], h.A[1], h.A[2]]; project(A, p0); return { A, ox: p0[0] - px, oy: p0[1] - py, x0: px, y0: py, t0: fresh ? performance.now() : 0, moved: !fresh }; };
cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; flight = null; used(); const [px, py] = spot(e);   /* (the line of help at the foot goes with the first use of any kind: it had stayed for good under a hand that only clicks) */ fingers.set(e.pointerId, [px, py]); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* it has gone already */ }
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
const onKey = (e) => { if (e.key !== 'Escape' || !trail.length || resting) return; used(); const b = trail.pop(); flyTo([b.x, b.y, b.hold], Math.max(0.05, b.z - b.hold), { back: true }); };
window.addEventListener('keydown', onKey); api.cleanup.push(() => window.removeEventListener('keydown', onKey));
const ro = new ResizeObserver(size); ro.observe(root); window.addEventListener('resize', size); api.cleanup.push(() => { ro.disconnect(); window.removeEventListener('resize', size); });
if (opt.paused) {
  const pauseObs = new MutationObserver(syncPause);
  if (document.documentElement) pauseObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-poster-open', 'data-lens-open'] });
  if (document.body) pauseObs.observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  const sheetEl = document.getElementById('sheet');
  if (sheetEl) pauseObs.observe(sheetEl, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  document.addEventListener('visibilitychange', syncPause);
  api.cleanup.push(() => { pauseObs.disconnect(); document.removeEventListener('visibilitychange', syncPause); });
}

/* ------------------------------------------------------------------ begin */
size(); { const at = Q.get('at'), first = at ? FAM.find((f) => f.c.key === at) : null;
  const home = first || FAM.find((f) => f.c.key === '言') || FAM[0];
  if (Q.get('whole') || Q.get('inside')) { cam.x = 0; cam.y = 0; cam.z = (Q.get('whole') ? 1 : 0.44) * ZMAX; holdZ = 0; } else { cam.x = home.x; cam.y = home.y - 0.6; cam.z = home.z + F / (first ? clamp(W / 19, 40, 90) : clamp(W / 52, 18, 30)); holdZ = home.z; }
  /* THE SKY OPENS AS AN ARRIVAL at one family (言, as the app's own sky opens), near enough that it is the one bold thing in the window with its sign behind it and its neighbours round it; one spread of the
   * fingers goes into it, one pinch shows the constellations to every edge, another the whole round sky. (A critic of another family, of the opening from the middle of the sky: "the sparse center and faint labels
   * leave the eye searching for a first family to enter".) ?at=水 opens at that family, 90 px to the unit; ?inside=1 from the middle of the sky; ?whole=1 on the whole. Which family a learner's sky opens on is theirs to come. */
  bound(); stroke.A[0] = cam.x; stroke.A[1] = cam.y; stroke.A[2] = holdZ; seaCam[0] = cam.x; }   /* (34 px to the unit in a wide window, as the app's sky opens; in a narrow one farther off, so the whole figure of 言 stands in it) */
if (Q.get('fps')) { const m = $('meter'); m.hidden = false; const fpsId = setInterval(() => { if (!frames.length) return; const s = frames.slice().sort((a, b) => a - b); m.textContent = 'frame ' + s[s.length >> 1].toFixed(1) + ' ms · worst ' + s[s.length - 1].toFixed(1) + ' ms'; }, 500); api.cleanup.push(() => clearInterval(fpsId)); }
$('wait').remove(); lap('ready'); ready = true; syncPause();
window.__ONE__ = { cam, project, under, pinchStroke, carryStroke, hold, flyTo, clickAt, trail, WORDS, get items() { return worldItems; }, get flying() { return !!flight; }, SOUND_AT, LINE, get passing() { return pass ? { text: pass.text.join(''), stops: pass.stops.length } : null; }, sentences: SENT.length, P, SIZE, PIN, NN, WORDS_AT, words: SK.words, kanji: SK.kanji, FAM, frames, stats, times, RD, get F() { return F; }, get ZMAX() { return ZMAX; }, get size() { return [W, H]; }, get heroes() { return heroCount; }, get paper() { return !!paperAt; }, get holdZ() { return holdZ; }, get paused() { return shouldPause(); }, get rafActive() { return rafId !== 0; }, isPaused: () => shouldPause(), setPaused: (on) => api.setPaused(on), PZ, marks: NMARK, KX, KY, KZ, KS, KW, kanaWords: KANA, RK1, counts: { kanji: NK, kana: NKA, writing: NRUN, segments: NSEG, chars: chars.size } };
api.cleanup.push(() => { stopLoop(); const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); if (window.__ONE__ && window.__ONE__.cam === cam) delete window.__ONE__; });
}
