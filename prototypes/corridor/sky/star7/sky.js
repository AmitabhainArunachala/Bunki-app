/* 宙, the sky's seventh engine: the universe under the hand (John, 2026-11-26: "spread my fingers and squeeze into that one
 * kanji ... navigate this whole world ... via just the trackpad and fingers"; "the main first universe is still depth, 3d,
 * interactive and navigable and deeply alive and dynamic"; "5000 will do").
 *
 * One file, mounted by sky/mount.mjs when the address says ?skydir=star7. It keeps the contract of the engines before it:
 * window.BunkiSky.mount(host, options) answers { ok, wrap, destroy, setLook, setFront }. It draws on a 2D canvas, reads
 * sky/star7/universe.json (tools/build-star7-universe.mjs builds it from files the app already holds), opens a kanji's
 * page through the app's own door (options.canOpen, options.onOpen), reads nothing of the learner's record but the words
 * the mount hands it (options.front), and makes no sound.
 *
 * FOUR WAYS TO SEE THE SAME KANJI
 *   宙  the universe in depth: Star Sky 6's 194 families at true distances, the great ones near, the small ones far
 *   図  the same kanji and families on one flat sheet
 *   壁  a wall of the Kanji Kentei's kanji in dictionary order (radical, then strokes), one cell each
 *   彩  that wall with the kanji a learner meets first set larger, a colour for each level
 *
 * THE HAND'S LAW, the same in all four (measured by tools/sky7-hand-probe.mjs):
 *   what is under the fingers is carried by them, exactly;
 *   a pinch makes what is under the fingers larger by exactly what the fingers spread (in depth the eye flies toward it:
 *   nearer kanji grow more and farther ones less, by distance alone);
 *   Option with two fingers, or a right drag, swings the deep view about what is held, and what is held keeps its place;
 *   no family changes place or size by itself, and nothing moves after the hand stops except the sky's own slow float,
 *   which holds still while the hand is on it;
 *   the flight goes on into the kanji: close in, it says its readings, then its meaning, then where it belongs. */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
  const rnd = (i, n = 1) => { const x = Math.sin(i * 91.7 + n * 47.3) * 43758.5453; return x - Math.floor(x); };
  /* a colour for each of the twelve levels of the wall: the six school years warm to cool, then the rest of common use, then beyond */
  const TIER = ['#59667e', '#f2c14e', '#f08a4b', '#e56a78', '#b98be0', '#62abe9', '#5cc4a3', '#ece4cf', '#e3dcc8', '#d5d2c6', '#c6c8c4', '#8fa0ba', '#5d6b84'];
  const SEALS = [['deep', '宙', 'universe', '宇宙'], ['flat', '図', 'flat', '平面'], ['wall', '壁', 'every kanji', '全漢字'], ['colour', '彩', 'in colour', '色分け'], ['home', '始', 'home', '初めへ']];
  const CSS = `
.sky7{position:absolute;inset:0;overflow:hidden;-webkit-user-select:none;user-select:none;font:500 13px/1.4 var(--font-ui,system-ui,sans-serif)}
.sky7 canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}
.sky7 canvas.grabbing{cursor:grabbing}
.sky7-seals{position:absolute;right:max(12px,env(safe-area-inset-right,0px));top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:8px;align-items:flex-end;z-index:2}
.sky7-seals button{display:flex;align-items:center;gap:8px;min-height:44px;padding:0;border:0;background:none;color:var(--color-lacquer-ink,#f3ead2);cursor:pointer;font:inherit}
.sky7-seals button .n{font:500 12px/1 var(--font-ui,system-ui,sans-serif);letter-spacing:.04em;padding:5px 8px;border-radius:5px;background:color-mix(in srgb,var(--color-lacquer,#0b1424) 72%,transparent)}
.sky7-seals button .k{width:36px;height:36px;display:grid;place-items:center;border-radius:6px;border:1px solid color-mix(in srgb,var(--color-lacquer-ink,#f3ead2) 38%,transparent);background:color-mix(in srgb,var(--color-lacquer,#0b1424) 78%,transparent);font:600 18px/1 var(--font-headword,serif)}
.sky7-seals button[aria-pressed="true"] .k{background:var(--color-lacquer-ink,#f3ead2);color:var(--color-lacquer,#0b1424)}
.sky7-seals button:focus-visible{outline:2px solid var(--color-lacquer-ink,#f3ead2);outline-offset:3px;border-radius:6px}
.sky7.on-paper .sky7-seals button .n{color:var(--color-lacquer-ink,#f3ead2);background:color-mix(in srgb,var(--color-lacquer,#0b1424) 88%,transparent)}
.sky7-line{position:absolute;left:50%;transform:translateX(-50%);max-width:min(92%,56rem);display:flex;gap:14px;align-items:baseline;padding:9px 14px;border-radius:10px;z-index:2;white-space:nowrap;
  color:var(--color-lacquer-ink,#f3ead2);background:color-mix(in srgb,var(--color-lacquer,#0b1424) 84%,transparent);border:1px solid color-mix(in srgb,var(--color-lacquer-ink,#f3ead2) 22%,transparent);font:500 15px/1.4 var(--font-reading,serif)}
.sky7-line[hidden],.sky7-hint[hidden]{display:none}
.sky7-line b{font:600 22px/1 var(--font-headword,serif)}
.sky7-line span{overflow:hidden;text-overflow:ellipsis;min-width:0}
.sky7-line i{font:500 12px/1.4 var(--font-ui,system-ui,sans-serif);font-style:normal;opacity:.72}
.sky7-line button{min-height:32px;padding:4px 12px;border-radius:7px;border:1px solid currentColor;background:none;color:inherit;font:600 13px/1.2 var(--font-ui,system-ui,sans-serif);cursor:pointer}
.sky7-hint{position:absolute;left:50%;transform:translateX(-50%);padding:8px 14px;border-radius:10px;z-index:2;max-width:92%;text-align:center;pointer-events:none;transition:opacity .6s;
  color:var(--color-lacquer-ink,#f3ead2);background:color-mix(in srgb,var(--color-lacquer,#0b1424) 80%,transparent);font:500 13px/1.45 var(--font-ui,system-ui,sans-serif)}
.sky7-hint.gone{opacity:0}`;

  function mount(host, opts) {
    opts = opts || {};
    const wrap = document.createElement('div'); wrap.className = 'sky7';
    const style = document.createElement('style'); style.textContent = CSS;
    const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img');
    const seals = document.createElement('div'); seals.className = 'sky7-seals'; seals.setAttribute('role', 'group');
    const line = document.createElement('div'); line.className = 'sky7-line'; line.setAttribute('role', 'status'); line.hidden = true;
    const hint = document.createElement('div'); hint.className = 'sky7-hint';
    const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    wrap.append(style, canvas, seals, line, hint, probe); host.appendChild(wrap);
    const ctx = canvas.getContext('2d', { alpha: false });
    const en = () => (opts.lang || 'en') !== 'ja', tx = (ja, e) => (en() ? e : ja);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dead = false, U = null, W = 0, H = 0, dpr = 1, foot = 0, mode = 'deep', dirty = true, frameNo = 0;
    let trans = null, anim = null, hover = null, picked = null, lastInput = 0, sharpDue = false, glide = null, drag = null, grabbed = null;
    let life = 0, lifeRate = 0, lastFrame = 0, BX = null, pinchD = 0, pinchC = null, gs = 1, gr = 0, own = new Set();
    const pointers = new Map(), view = { x: 0, y: 0, k: 1 }, cam = { p: [0, 0, 0], yaw: 0, pitch: 0 }, HOME = { p: [0, 0, 0], yaw: 0, pitch: 0 };
    const P = {}, SERIF = () => P.font;
    const resting = (now) => !anim && !trans && !glide && now - lastInput > 130;
    const paused = () => !!(opts.paused && opts.paused());

    /* ------------------------------------------------------------ the look: every colour from the app's own tokens */
    const css = (name, fallback) => { probe.style.color = fallback; probe.style.color = `var(${name}, ${fallback})`; return getComputedStyle(probe).color || fallback; };
    function setLook() {
      P.night0 = css('--color-lacquer-2', '#16294a'); P.night1 = css('--color-lacquer', '#070d1a'); P.star = css('--color-lacquer-ink', '#f3ead2');
      P.paper = css('--tone-raised', '#f4efe2'); P.ink = css('--color-ink', '#16202c'); P.mark = css('--color-seal', '#b03a2e');
      P.font = (getComputedStyle(document.documentElement).getPropertyValue('--font-headword') || '').trim() || '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
      wrap.style.setProperty('--sky-deep', P.night0);
      for (const k of Object.keys(SHEET)) delete SHEET[k]; BIG.clear(); tiles.clear(); dirty = true;
    }
    function label() {
      canvas.setAttribute('aria-label', tx('漢字の宇宙。二本の指で動かし、つまんで近づく。', 'A universe of kanji. Two fingers carry it, a pinch flies in and out.'));
      seals.setAttribute('aria-label', tx('見かた', 'Ways to see it')); seals.textContent = '';
      for (const [id, k, e, ja] of SEALS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.mode = id; if (id !== 'home') b.setAttribute('aria-pressed', String(id === (trans ? trans.to : mode)));
        const n = document.createElement('span'); n.className = 'n'; n.textContent = tx(ja, e); const g = document.createElement('span'); g.className = 'k'; g.textContent = k; g.setAttribute('aria-hidden', 'true'); b.append(n, g); b.addEventListener('click', () => (id === 'home' ? home() : go(id))); seals.appendChild(b); }
      hint.textContent = tx('二本の指で動かす ・ つまんで近づく ・ Option と二本の指で回す ・ ダブルクリックで字の中へ', 'two fingers carry it · pinch flies in and out · Option + two fingers swings the view · double click dives into a kanji');
    }
    const pressed = () => { for (const b of seals.querySelectorAll('button[aria-pressed]')) b.setAttribute('aria-pressed', String(b.dataset.mode === (trans ? trans.to : mode))); wrap.classList.toggle('on-paper', (trans ? trans.to : mode) === 'wall'); };

    /* ------------------------------------------------------------ sizes */
    function resize() { const r = wrap.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 3); W = Math.max(1, r.width); H = Math.max(1, r.height); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); layout(); dirty = true; }
    function layout() { foot = opts.foot ? Math.max(0, +opts.foot() || 0) : 0; line.style.bottom = `${foot + 14}px`; hint.style.bottom = `${foot + 62}px`; }
    const boxOf = (m) => (m === 'wall' ? [0, 0, U.wall.A.cols, U.wall.A.rows] : m === 'colour' ? [0, 0, U.wall.B.cols, U.wall.B.rows] : U.flat);
    const kMax = (m) => (m === 'flat' ? 4200 : 6000);
    function fit(m) { const [x0, y0, x1, y1] = boxOf(m), k = Math.min(W / (x1 - x0), (H - foot - 70) / (y1 - y0)) * 0.95; return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + (foot - 34) / 2 / k, k }; }
    const sx = (wx, v = view) => W / 2 + (wx - v.x) * v.k, sy = (wy, v = view) => H / 2 + (wy - v.y) * v.k;
    const wx = (px, v = view) => v.x + (px - W / 2) / v.k, wy = (py, v = view) => v.y + (py - H / 2) / v.k;
    function bound() { const f = fit(mode), [x0, y0, x1, y1] = boxOf(mode); view.k = clamp(view.k, f.k * 0.55, kMax(mode)); view.x = clamp(view.x, x0, x1); view.y = clamp(view.y, y0, y1); }
    function touched(z) { lastInput = performance.now(); anim = null; dirty = true; hint.classList.add('gone'); if (lifeRate > 0) { for (const [d, h] of holds) { h.ox = d.ox || 0; h.oy = d.oy || 0; } lifeRate = 0; } }   // the hand is on it: the sky holds its breath at once, and what was taken before stays where it is drawn

    /* ------------------------------------------------------------ the hand on a sheet (flat, and both walls) */
    function zoomAt(px, py, f) { const ax = wx(px), ay = wy(py); view.k = clamp(view.k * f, fit(mode).k * 0.55, kMax(mode)); view.x = ax - (px - W / 2) / view.k; view.y = ay - (py - H / 2) / view.k; bound(); touched(true); }
    function panBy(dx, dy) { view.x -= dx / view.k; view.y -= dy / view.k; bound(); touched(false); }
    function flyTo(to, ms = 480) { if (reduced) { Object.assign(view, to); dirty = true; return; } const from = { ...view }, t0 = performance.now(); anim = (now) => { const t = clamp((now - t0) / ms, 0, 1), e = ease(t); view.k = Math.exp(lerp(Math.log(from.k), Math.log(to.k), e)); view.x = lerp(from.x, to.x, e); view.y = lerp(from.y, to.y, e); dirty = true; return t < 1; }; dirty = true; }

    /* ------------------------------------------------------------ the hand in depth */
    function basis() { const cy = Math.cos(cam.yaw), sn = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), fwd = [sn * cp, sp, cy * cp], right = [cy, 0, -sn];
      return (BX = { fwd, right, down: [fwd[1] * right[2] - fwd[2] * right[1], fwd[2] * right[0] - fwd[0] * right[2], fwd[0] * right[1] - fwd[1] * right[0]], F: H * 1.15 }); }
    function proj(x, y, z, o) { const b = BX, vx = x - cam.p[0], vy = y - cam.p[1], vz = z - cam.p[2], zz = vx * b.fwd[0] + vy * b.fwd[1] + vz * b.fwd[2]; o.pz = zz; if (zz < 0.004) { o.k = 0; return false; }
      o.k = b.F / zz; o.px = W / 2 + (vx * b.right[0] + vy * b.right[1] + vz * b.right[2]) * o.k; o.py = (H - foot) / 2 + (vx * b.down[0] + vy * b.down[1] + vz * b.down[2]) * o.k; return true; }
    /* Where a kanji is drawn: its resting place as the eye sees it, plus its float, a slow circle of at most FLOAT px on the
     * screen (less for a far one). The float is the sky's own life: it runs only while the hand rests (lifeRate), and a
     * kanji the hand has taken keeps the offset it was drawn with until the hand has rested again (holds). So the eye can
     * fly toward a held kanji's resting place and the kanji stays exactly where the fingers have it, at any nearness. */
    const FLOAT = 2.5, holds = new Map();
    function place(d, o) { if (!proj(d.x, d.y, d.z, o)) return false; const amp = Math.min(FLOAT, 0.22 * o.k); let ox = amp * Math.sin(life * d.w + d.a), oy = amp * Math.cos(life * d.w * 0.83 + d.b); const h = holds.get(d); if (h) { ox = lerp(h.ox, ox, lifeRate); oy = lerp(h.oy, oy, lifeRate); } o.ox = ox; o.oy = oy; o.px += ox; o.py += oy; return true; }
    function unproj(px, py, zz) { const b = BX, u = (px - W / 2) * zz / b.F, v = (py - (H - foot) / 2) * zz / b.F; return [0, 1, 2].map((i) => cam.p[i] + b.right[i] * u + b.down[i] * v + b.fwd[i] * zz); }
    function deepAt(px, py) { let best = null, bd = 1e9; for (const d of U.deep) { if (!d.k) continue; const dd = Math.hypot(d.px - px, d.py - py); if (dd < Math.max(9, d.size * 0.9 * d.k * 0.56) && d.pz < bd) { bd = d.pz; best = d; } } return best; }
    /* what the hand takes: the kanji under it; where there is none, the place under it at the depth of the kanji nearest to it. One stream of steps keeps what it took */
    function grab(px, py, fresh) { const now = performance.now(); if (!fresh && grabbed && now - grabbed.t < 170 && Math.hypot(px - grabbed.px, py - grabbed.py) < 5) { grabbed.t = now; return grabbed; }
      basis(); const d = deepAt(px, py); let G; if (d) { const o = {}; place(d, o); holds.set(d, { ox: o.ox, oy: o.oy }); d.ox = o.ox; d.oy = o.oy; lifeRate = 0; G = [d.x, d.y, d.z]; } else { let zz = 0, near = 1e9; for (const m of U.deep) { if (!m.k) continue; const dd = Math.hypot(m.px - px, m.py - py) / Math.max(24, m.size * m.k); if (dd < near) { near = dd; zz = m.pz; } } G = unproj(px, py, zz || U.Z0 * 2); }
      return (grabbed = { G, px, py, t: now }); }
    function deepZoom(px, py, f, g = grab(px, py)) { const G = g.G, v = [cam.p[0] - G[0], cam.p[1] - G[1], cam.p[2] - G[2]], dist = Math.hypot(v[0], v[1], v[2]), nd = clamp(dist / f, 0.03, U.Z0 * 16), q = nd / dist; cam.p = [G[0] + v[0] * q, G[1] + v[1] * q, G[2] + v[2] * q]; touched(true); }
    function deepPan(dx, dy, px, py, g = grab(px, py)) { basis(); const G = g.G, zz = (G[0] - cam.p[0]) * BX.fwd[0] + (G[1] - cam.p[1]) * BX.fwd[1] + (G[2] - cam.p[2]) * BX.fwd[2], u = dx * zz / BX.F, v = dy * zz / BX.F; for (let i = 0; i < 3; i += 1) cam.p[i] -= BX.right[i] * u + BX.down[i] * v; touched(false); }
    function deepOrbit(dyaw, dpitch, px, py, g = grab(px, py)) { basis(); const G = g.G, v = [G[0] - cam.p[0], G[1] - cam.p[1], G[2] - cam.p[2]], dot = (a) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2], gx = dot(BX.right), gy = dot(BX.down), gz = dot(BX.fwd);
      cam.yaw += dyaw; cam.pitch = clamp(cam.pitch + dpitch, -1.25, 1.25); basis(); for (let i = 0; i < 3; i += 1) cam.p[i] = G[i] - (BX.right[i] * gx + BX.down[i] * gy + BX.fwd[i] * gz); touched(false); }
    function deepFly(to, ms = 560) { if (reduced) { cam.p = [...to.p]; cam.yaw = to.yaw; cam.pitch = to.pitch; dirty = true; return; } const from = { p: [...cam.p], yaw: cam.yaw, pitch: cam.pitch }, t0 = performance.now(); anim = (now) => { const t = clamp((now - t0) / ms, 0, 1), e = ease(t); for (let i = 0; i < 3; i += 1) cam.p[i] = lerp(from.p[i], to.p[i], e); cam.yaw = lerp(from.yaw, to.yaw, e); cam.pitch = lerp(from.pitch, to.pitch, e); dirty = true; return t < 1; }; dirty = true; }
    function deepDive(d) { basis(); const G = [d.x, d.y, d.z], zz = BX.F * d.size * 0.9 / Math.min((H - foot) * 0.42, 520); deepFly({ p: [0, 1, 2].map((i) => G[i] - BX.fwd[i] * zz), yaw: cam.yaw, pitch: cam.pitch }); }
    const hz = (px, py, f) => (mode === 'deep' ? deepZoom(px, py, f) : zoomAt(px, py, f));
    const hp = (dx, dy, px, py, g) => (mode === 'deep' ? deepPan(dx, dy, px, py, g) : panBy(dx, dy));

    /* ------------------------------------------------------------ kanji while the hand moves: from prepared sheets, so no glyph is cut anew in every frame of a pinch */
    const SHEET = {}, BIG = new Map(), BIGCAP = { 128: 600, 256: 200, 512: 60, 1024: 16 };
    function sheetOf(b) { let a = SHEET[b]; if (a) return a; const cols = 48, c = document.createElement('canvas'); c.width = cols * b; c.height = Math.ceil(U.stars.length / cols) * b; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = P.star; g.font = `600 ${b * 0.9}px ${SERIF()}`; for (const s of U.deep) g.fillText(s.ch, (s.i % cols + 0.5) * b, (Math.floor(s.i / cols) + 0.5) * b + b * 0.9 * 0.36); return (SHEET[b] = { c, cols }); }
    function bigOf(s, b, budget) { const id = s.i * 8192 + b; let c = BIG.get(id); if (c) { BIG.delete(id); BIG.set(id, c); return c; } if (budget.left <= 0) return null; const t = performance.now(); c = document.createElement('canvas'); c.width = c.height = b; c.b = b; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = P.star; g.font = `600 ${b * 0.9}px ${SERIF()}`; g.fillText(s.ch, b / 2, b / 2 + b * 0.9 * 0.36); BIG.set(id, c); let n = 0; for (const v of BIG.values()) if (v.b === b) n += 1; if (n > BIGCAP[b]) for (const [k, v] of BIG) if (v.b === b) { BIG.delete(k); break; } budget.left -= performance.now() - t; return c; }
    function stamp(s, x, y, px, budget) { const need = px * dpr, cell = px / 0.9; if (need <= 64) { const b = need <= 16 ? 16 : need <= 32 ? 32 : 64, a = sheetOf(b); ctx.drawImage(a.c, (s.i % a.cols) * b, Math.floor(s.i / a.cols) * b, b, b, x - cell / 2, y - cell / 2, cell, cell); return true; }
      const b = need <= 128 ? 128 : need <= 256 ? 256 : need <= 512 ? 512 : 1024, c = bigOf(s, b, budget); if (c) { ctx.drawImage(c, x - cell / 2, y - cell / 2, cell, cell); return true; }
      const a = sheetOf(64); ctx.drawImage(a.c, (s.i % a.cols) * 64, Math.floor(s.i / a.cols) * 64, 64, 64, x - cell / 2, y - cell / 2, cell, cell); return false; }

    /* ------------------------------------------------------------ drawing: the families, and what a kanji says close in */
    const lit = (s) => (own.size ? (own.has(s.ch) ? 1 : 0.62) : 1);   // the learner's own kanji stand a little brighter, once the mount has named them
    function family(f, x, y, R, alpha) { const M = Math.min(W, H), inside = clamp((R - M * 0.42) / (M * 0.5), 0, 1); if (x + R < 0 || y + R < 0 || x - R > W || y - R > H) return;
      ctx.globalAlpha = alpha * 0.11 * (1 - inside); ctx.strokeStyle = P.star; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.stroke();
      if (f.n >= 6 && R > 26) { ctx.globalAlpha = alpha * 0.055 * (1 - inside); ctx.fillStyle = P.star; ctx.font = `600 ${Math.round(R * 1.5)}px ${SERIF()}`; ctx.fillText(f.rad, x, y + R * 0.54); }
      if (R > 18 && R < 360) { ctx.globalAlpha = alpha * clamp((R - 18) / 30, 0, 0.8); ctx.fillStyle = P.star; ctx.font = `500 ${clamp(R * 0.12, 10, 13)}px system-ui, sans-serif`; ctx.fillText(R > 70 ? `${f.label} · ${en() ? f.en : f.ja}` : f.label, x, y - R - 6); } }
    function notes(s, x, y, px, alpha) { const d = U.info[s.ch]; if (!d) return; const a = clamp((px - 84) / 70, 0, 1) * alpha;
      ctx.globalAlpha = a * 0.95; ctx.fillStyle = P.star; ctx.font = `500 ${clamp(px * 0.085, 10, 26)}px ${SERIF()}`; ctx.fillText([d[0], d[1]].filter(Boolean).join('  ·  '), x, y + px * 0.66);
      if (px > 150) { ctx.globalAlpha = a * clamp((px - 150) / 80, 0, 0.8); ctx.font = `500 ${clamp(px * 0.06, 10, 20)}px system-ui, sans-serif`; ctx.fillText(d[2], x, y + px * 0.66 + clamp(px * 0.105, 14, 34)); }
      if (px > 320) { const f = U.families[s.fam]; ctx.globalAlpha = a * clamp((px - 320) / 160, 0, 0.66); ctx.fillText(en() ? `family ${f.label} · ${f.en} · one of ${f.n}` : `${f.label}（${f.ja}）の仲間 · ${f.n}字`, x, y - px * 0.6); } }
    function glyph(s, x, y, px, a, moving, budget, state) { const hot = s === hover || s === picked;
      if (px < 3.2) { ctx.globalAlpha = a * clamp(px / 3.2, 0.2, 1); ctx.fillStyle = P.star; ctx.fillRect(x - px * 0.3, y - px * 0.3, Math.max(1, px * 0.6), Math.max(1, px * 0.6)); return; }
      const size = px * (hot ? 1.07 : 1); ctx.globalAlpha = hot ? Math.max(a, 0.95) : a;
      if (px * dpr <= 64 || (moving && px * dpr <= 1100)) { if (!stamp(s, x, y, size, budget)) state.more = true; }
      else { if (size !== state.font) { ctx.font = `600 ${size}px ${SERIF()}`; state.font = size; } ctx.fillStyle = P.star; ctx.fillText(s.ch, x, y + size * 0.36); }
      if (s === picked && px > 9) { ctx.globalAlpha = 0.9; ctx.strokeStyle = P.star; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, px * 0.74, 0, 6.2832); ctx.stroke(); } }
    function drawDeep(alpha, now) { basis(); const hand = !resting(now), moving = hand || lifeRate > 0.002, budget = { left: 7 }, o = {}, state = { font: 0, more: false }; if (hand) sharpDue = true;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      for (const p of U.dust) { if (!proj(p[0], p[1], p[2], o) || o.px < -4 || o.py < -4 || o.px > W + 4 || o.py > H + 4) continue; const r = clamp(o.k * 0.45, 0.7, 2); ctx.globalAlpha = alpha * clamp(0.16 + o.k * 0.09, 0.16, 0.5); ctx.fillStyle = P.star; ctx.fillRect(o.px, o.py, r, r); }
      for (const g of U.fams) proj(g.x, g.y, g.z, g);
      for (const g of U.fams.slice().sort((a, b) => b.pz - a.pz)) { const fog = clamp(1.32 - g.pz / (U.Z0 * 4.4), 0.16, 1); if (g.k) family(g.f, g.px, g.py, g.f.R * g.k, alpha * fog); state.font = 0;
        for (const d of g.members) { if (!place(d, d)) continue; const px = d.size * 0.9 * d.k; if (d.px < -px || d.py < -px || d.px > W + px || d.py > H + px) continue;
          const near = clamp((d.pz - 0.03) / 0.12, 0, 1); glyph(d, d.px, d.py, px, alpha * clamp(0.72 + (d.size - 0.5) * 0.7, 0, 1) * fog * near * lit(d), moving, budget, state); if (px > 84) { notes(d, d.px, d.py, px, alpha * near); state.font = 0; } } }
      if (state.more && hand) dirty = true; ctx.globalAlpha = 1; }
    function drawFlat(v, alpha, now, skip) { const moving = !resting(now), budget = { left: 7 }, state = { font: 0, more: false }; if (moving) sharpDue = true; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      for (const g of U.fams) family(g.f, sx(g.f.fx, v), sy(g.f.fy, v), g.f.R * v.k, alpha);
      for (const s of U.deep) { if (skip && s.wi >= 0) continue; const x = sx(s.fx, v), y = sy(s.fy, v), px = s.size * v.k * 0.9; if (x < -px || y < -px || x > W + px || y > H + px) continue; glyph(s, x, y, px, alpha * (0.6 + (s.size - 0.5) * 0.9) * lit(s), moving, budget, state); if (px > 84) { notes(s, x, y, px, alpha); state.font = 0; } }
      if (state.more) dirty = true; ctx.globalAlpha = 1; }
    const flatAt = (px, py) => { let best = null, bd = 1e9; for (const s of U.deep) { const d = Math.hypot(sx(s.fx) - px, sy(s.fy) - py); if (d < Math.max(9, s.size * view.k * 0.9 * 0.56) && d < bd) { bd = d; best = s; } } return best; };

    /* ------------------------------------------------------------ the wall: tiles drawn when first seen, the sharp text when the hand rests */
    const tiles = new Map(), TILE = 1024, LEVELS = [8, 16, 32, 64], TCAP = 28;
    const layOf = (m) => (m === 'wall' ? U.wall.A : U.wall.B);
    function wallGlyphs(g, m, c0, r0, c1, r1, px, ox, oy) { const lay = layOf(m), colour = m === 'colour'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const put = (i, cx, cy, s) => { const size = s * px * 0.88; g.font = `${colour && U.wall.tiers[i] <= 10 ? 600 : 400} ${size}px ${SERIF()}`; g.fillStyle = colour ? TIER[U.wall.tiers[i]] : P.ink; g.fillText(U.wall.list[i], ox + cx * px, oy + cy * px + size * 0.36); };
      if (m === 'wall') { for (let r = Math.max(0, Math.floor(r0)); r < Math.min(lay.rows, r1); r += 1) for (let c = Math.max(0, Math.floor(c0)); c < Math.min(lay.cols, c1); c += 1) { const i = r * lay.cols + c; if (i < U.wall.n) put(i, c + 0.5, r + 0.5, 1); } }
      else { const seen = new Set(); for (let r = Math.max(0, Math.floor(r0)); r < Math.min(lay.rows, r1); r += 1) for (let c = Math.max(0, Math.floor(c0)); c < Math.min(lay.cols, c1); c += 1) { const i = lay.cell[r * lay.cols + c]; if (i < 0 || seen.has(i)) continue; seen.add(i); put(i, lay.x[i] + lay.s[i] / 2, lay.y[i] + lay.s[i] / 2, lay.s[i]); } } }
    function tileOf(m, p, tx, ty, budget) { const id = `${m}${p}_${tx}_${ty}`, had = tiles.get(id); if (had) { had.t = frameNo; return had.c; } if (budget.left <= 0 && budget.made) return null; const t0 = performance.now(), lay = layOf(m), span = TILE / p, q = Math.max(p, 16), wc = Math.min(span, lay.cols - tx * span), hc = Math.min(span, lay.rows - ty * span);
      let c = document.createElement('canvas'); c.width = Math.ceil(wc * q); c.height = Math.ceil(hc * q); wallGlyphs(c.getContext('2d'), m, tx * span, ty * span, tx * span + wc, ty * span + hc, q, -tx * span * q, -ty * span * q);
      for (let s = q / p; s > 1; s /= 2) { const h = document.createElement('canvas'); h.width = Math.max(1, Math.round(c.width / 2)); h.height = Math.max(1, Math.round(c.height / 2)); const g = h.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, h.width, h.height); c = h; }
      tiles.set(id, { c, t: frameNo }); if (tiles.size > TCAP) { let old = null; for (const [k, v] of tiles) if (!old || v.t < old[1].t) old = [k, v]; tiles.delete(old[0]); } budget.left -= performance.now() - t0; budget.made = true; return c; }
    function drawTiles(m, v, alpha, budget) { const lay = layOf(m), need = v.k * dpr; let top = LEVELS.findIndex((p) => p >= need); if (top < 0) top = LEVELS.length - 1; let missing = false;
      ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; const c0 = Math.max(0, wx(0, v)), c1 = Math.min(lay.cols, wx(W, v)), r0 = Math.max(0, wy(0, v)), r1 = Math.min(lay.rows, wy(H, v));
      for (const li of top ? [0, top] : [0]) { const p = LEVELS[li], span = TILE / p; for (let ty = Math.floor(r0 / span); ty * span < r1; ty += 1) for (let txx = Math.floor(c0 / span); txx * span < c1; txx += 1) { const c = tileOf(m, p, txx, ty, li ? budget : { left: 1e9 }); if (!c) { missing = true; continue; } ctx.drawImage(c, sx(txx * span, v), sy(ty * span, v), c.width / p * v.k, c.height / p * v.k); } }
      ctx.globalAlpha = 1; if (missing) dirty = true; }
    const wallAt = (m, px, py) => { const lay = layOf(m), c = Math.floor(wx(px)), r = Math.floor(wy(py)); if (c < 0 || r < 0 || c >= lay.cols || r >= lay.rows) return -1; return m === 'wall' ? (r * lay.cols + c < U.wall.n ? r * lay.cols + c : -1) : lay.cell[r * lay.cols + c]; };
    const wallBox = (m, i) => (m === 'wall' ? [i % U.wall.A.cols, Math.floor(i / U.wall.A.cols), 1] : [U.wall.B.x[i], U.wall.B.y[i], U.wall.B.s[i]]);
    function drawWall(m, v, alpha, now) { const lay = layOf(m), need = v.k * dpr, rest = resting(now), cells = (Math.min(lay.cols, wx(W, v)) - Math.max(0, wx(0, v))) * (Math.min(lay.rows, wy(H, v)) - Math.max(0, wy(0, v)));
      const live = need > 40 && (cells < 90 || (cells < 5200 && rest));
      if (live) { ctx.globalAlpha = alpha; wallGlyphs(ctx, m, wx(0, v), wy(0, v), wx(W, v) + 1, wy(H, v) + 1, v.k, sx(0, v), sy(0, v)); ctx.globalAlpha = 1; } else { drawTiles(m, v, alpha, { left: 6 }); if (need > 40) sharpDue = true; }
      if (own.size && v.k > 5) { ctx.fillStyle = m === 'wall' ? P.mark : P.star; for (const i of U.wall.own) { const [bx, by, bs] = wallBox(m, i), x = sx(bx, v), y = sy(by + bs, v); if (x < -40 || y < 0 || x > W || y > H + 40) continue; ctx.globalAlpha = alpha * 0.85; ctx.fillRect(x + bs * v.k * 0.18, y - Math.max(1, v.k * 0.05), bs * v.k * 0.64, Math.max(1, v.k * 0.05)); } ctx.globalAlpha = 1; }   // a line under each of the learner's own
      if (picked != null && typeof picked === 'number') { const [bx, by, bs] = wallBox(m, picked); ctx.globalAlpha = alpha * 0.9; ctx.strokeStyle = m === 'wall' ? P.mark : P.star; ctx.lineWidth = 1.5; ctx.strokeRect(sx(bx, v) + 1, sy(by, v) + 1, bs * v.k - 2, bs * v.k - 2); ctx.globalAlpha = 1; }
      if (v.k > 110) { ctx.textAlign = 'center'; const seen = new Set();
        for (let r = Math.max(0, Math.floor(wy(0, v))); r < Math.min(lay.rows, wy(H, v)); r += 1) for (let c = Math.max(0, Math.floor(wx(0, v))); c < Math.min(lay.cols, wx(W, v)); c += 1) { const i = m === 'wall' ? r * lay.cols + c : lay.cell[r * lay.cols + c]; if (i < 0 || i >= U.wall.n || seen.has(i)) continue; seen.add(i);
          const [bx, by, bs] = wallBox(m, i), px = bs * v.k; if (px < 110) continue; const d = U.info[U.wall.list[i]], a = clamp((px - 110) / 90, 0, 1) * alpha; if (!d) continue;
          ctx.globalAlpha = a * 0.8; ctx.fillStyle = m === 'colour' ? P.star : P.ink; ctx.font = `500 ${clamp(px * 0.055, 9, 15)}px system-ui, sans-serif`; ctx.fillText([d[0], d[1]].filter(Boolean).join(' · '), sx(bx + bs / 2, v), sy(by + bs, v) - px * 0.035);
          if (d[2] && px > 190) { ctx.globalAlpha = a * 0.62; ctx.fillText(d[2], sx(bx + bs / 2, v), sy(by, v) + px * 0.075); } } ctx.globalAlpha = 1; } }

    /* ------------------------------------------------------------ one frame */
    function ground(m, alpha) { ctx.globalAlpha = alpha; if (m === 'wall') { ctx.fillStyle = P.paper; ctx.fillRect(0, 0, W, H); } else { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.night0); g.addColorStop(1, P.night1); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const d = ctx.createLinearGradient(0, 0, 0, H); d.addColorStop(0, 'rgba(0,0,0,0.12)'); d.addColorStop(1, 'rgba(0,0,0,0.46)'); ctx.fillStyle = d; ctx.fillRect(0, 0, W, H); } ctx.globalAlpha = 1; }
    const part = (m, v, a, now, skip) => (m === 'deep' ? drawDeep(a, now) : m === 'flat' ? drawFlat(v, a, now, skip) : drawWall(m, v, a, now));
    function draw(now) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!trans) { ground(mode, 1); part(mode, view, 1, now, false); return; }
      const t = clamp((now - trans.t0) / trans.ms, 0, 1), e = ease(t), flying = trans.fly; ground(trans.from, 1); ground(trans.to, e); part(trans.from, trans.v0, 1 - e, now, flying); part(trans.to, trans.v1, e * e, now, flying);
      if (flying) { const fromFlat = trans.from === 'flat', flatV = fromFlat ? trans.v0 : trans.v1, wallM = fromFlat ? trans.to : trans.from, wallV = fromFlat ? trans.v1 : trans.v0, u = fromFlat ? e : 1 - e; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        for (const s of U.deep) { if (s.wi < 0) continue; const [bx, by, bs] = wallBox(wallM, s.wi), x = lerp(sx(s.fx, flatV), sx(bx + bs / 2, wallV), u), y = lerp(sy(s.fy, flatV), sy(by + bs / 2, wallV), u), px = lerp(s.size * flatV.k * 0.9, bs * wallV.k * 0.88, u); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
          ctx.globalAlpha = 0.9; ctx.fillStyle = wallM === 'colour' ? TIER[U.wall.tiers[s.wi]] : u < 0.5 ? P.star : P.ink; if (px < 3) { ctx.fillRect(x, y, 1.2, 1.2); continue; } ctx.font = `600 ${px}px ${SERIF()}`; ctx.fillText(s.ch, x, y + px * 0.36); } ctx.globalAlpha = 1; }
      if (t >= 1) { mode = trans.to; if (mode !== 'deep') Object.assign(view, trans.v1); trans = null; pressed(); } dirty = true; }
    function frame(now) { if (dead) return; requestAnimationFrame(frame); frameNo += 1; if (!U || paused()) { lastFrame = 0; dirty = true; return; }   // it rests while another view or the app's page is in front of it, and is drawn anew when it comes back
      const dtf = lastFrame ? Math.min(50, now - lastFrame) : 16; lastFrame = now;
      if (frameNo % 30 === 0) { const f = opts.foot ? Math.max(0, +opts.foot() || 0) : 0; if (Math.abs(f - foot) > 0.5) { layout(); dirty = true; } }
      if (!reduced && (mode === 'deep' || (trans && (trans.to === 'deep' || trans.from === 'deep')))) { const want = resting(now) && !pointers.size ? 1 : 0; lifeRate += (want - lifeRate) * Math.min(1, dtf / (want ? 700 : 80)); if (lifeRate > 0.002) { life += dtf / 1000 * lifeRate; dirty = true; } if (lifeRate > 0.995 && holds.size) holds.clear(); }
      if (anim && !anim(now)) anim = null;
      if (glide && !pointers.size) { const dt = Math.min(40, now - glide.t); glide.t = now; const f = Math.exp(-dt / 320); hp(glide.vx * dt, glide.vy * dt, glide.px, glide.py); lastInput = 0; glide.vx *= f; glide.vy *= f; if (Math.hypot(glide.vx, glide.vy) < 0.012) glide = null; }
      if (sharpDue && resting(now)) { sharpDue = false; dirty = true; }
      if (dirty || trans || anim) { dirty = false; draw(now); } }

    /* ------------------------------------------------------------ the hand */
    const NOTCH = 4.000244140625;
    const mouseWheel = (e) => e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 4 && ((Math.abs(Math.abs(e.deltaY) / NOTCH - Math.round(Math.abs(e.deltaY) / NOTCH)) < 1e-4 && !Number.isInteger(e.deltaY)) || (Math.abs(e.deltaY) >= 100 && (e.deltaY % 100 === 0 || e.deltaY % 120 === 0))));
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const under = (x, y) => (mode === 'deep' ? deepAt(x, y) : mode === 'flat' ? flatAt(x, y) : wallAt(mode, x, y));
    const onWheel = (e) => { e.preventDefault(); if (!U || trans || paused()) return; const [x, y] = at(e);
      if (e.altKey && mode === 'deep') deepOrbit(-e.deltaX * 0.004, e.deltaY * 0.004, x, y);        // Option and two fingers: the view swings about what is held
      else if (e.ctrlKey) hz(x, y, Math.exp(-e.deltaY / 100));                                       // a trackpad pinch: the browser sends -100 * ln(spread)
      else if (mouseWheel(e)) hz(x, y, Math.exp(-Math.sign(e.deltaY) * 0.2));                        // a notch of a mouse wheel
      else hp(-e.deltaX, -e.deltaY, x, y); };                                                        // two fingers: it goes where they go; macOS adds its own glide and this engine adds none
    const onGesture = (e) => { e.preventDefault(); if (!U || trans || paused()) return; const [x, y] = at(e); if (e.type === 'gesturestart') { gs = 1; gr = 0; } else if (e.type === 'gesturechange' && e.scale > 0) { hz(x, y, e.scale / gs); gs = e.scale; if (mode === 'deep' && Number.isFinite(e.rotation)) { deepOrbit((e.rotation - gr) * Math.PI / 180, 0, x, y); gr = e.rotation; } } };   // Safari's own pinch and turn
    const onDown = (e) => { if (!U || trans || paused()) return; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } const [x, y] = at(e); pointers.set(e.pointerId, [x, y]); glide = null; anim = null;
      if (pointers.size === 1) drag = { x, y, moved: 0, hist: [], g: mode === 'deep' ? grab(x, y, true) : null, swing: e.altKey || e.button === 2 }; else { drag = null; const [a, b] = [...pointers.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); pinchC = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } };
    const onMove = (e) => { if (!U || paused()) return; const [x, y] = at(e), had = pointers.has(e.pointerId); if (had) pointers.set(e.pointerId, [x, y]);
      if (pointers.size === 2 && had) { const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], g2 = mode === 'deep' ? grab(pinchC[0], pinchC[1]) : null; hp(c[0] - pinchC[0], c[1] - pinchC[1], c[0], c[1], g2); if (g2) { g2.px = c[0]; g2.py = c[1]; } if (pinchD > 0 && d > 0) hz(c[0], c[1], d / pinchD); pinchD = d; pinchC = c; return; }   // two fingers on glass: where they go and how far they spread, exactly
      if (drag && had) { const dx = x - drag.x, dy = y - drag.y; drag.moved += Math.hypot(dx, dy); drag.x = x; drag.y = y; if (drag.moved > 3) { canvas.classList.add('grabbing'); if (mode === 'deep' && drag.swing) deepOrbit(-dx * 0.005, dy * 0.005, x, y, drag.g); else hp(dx, dy, x, y, drag.g); const now = performance.now(); drag.hist.push([now, x, y]); while (drag.hist.length > 2 && now - drag.hist[0][0] > 90) drag.hist.shift(); } return; }
      if (!pointers.size && !trans) { const h = under(x, y); if (h !== hover) { hover = h; dirty = true; if (picked == null) say(h); } } };
    const onUp = (e) => { const had = pointers.delete(e.pointerId); canvas.classList.remove('grabbing'); if (!had || !U) return; const [x, y] = at(e);
      if (drag && drag.moved <= 3) { const h = under(x, y), none = h == null || h === -1; if (!none && h === picked) open(h); else { picked = none ? null : h; say(picked, true); } dirty = true; }
      else if (drag && !drag.swing && !reduced && drag.hist.length > 1) { const a = drag.hist[0], b = drag.hist[drag.hist.length - 1], dt = b[0] - a[0]; if (dt > 12 && performance.now() - b[0] < 60) glide = { vx: (b[1] - a[1]) / dt, vy: (b[2] - a[2]) / dt, t: performance.now(), px: x, py: y }; }   // a thrown drag glides on; a trackpad's two fingers never get a glide from here
      drag = null; if (pointers.size === 1) { const [p] = [...pointers.values()]; drag = { x: p[0], y: p[1], moved: 9, hist: [], g: mode === 'deep' ? grab(p[0], p[1], true) : null }; } };
    const onDbl = (e) => { if (!U || trans || paused()) return; const [x, y] = at(e);
      if (mode === 'deep') { const d = deepAt(x, y); if (d) deepDive(d); else { const g = grab(x, y, true); deepFly({ p: [0, 1, 2].map((i) => g.G[i] + (cam.p[i] - g.G[i]) / 2.2), yaw: cam.yaw, pitch: cam.pitch }, 300); } }
      else if (mode === 'flat') { const s = flatAt(x, y); if (s) flyTo({ x: s.fx, y: s.fy + 0.08, k: Math.min((H - foot) * 0.42, 520) / (s.size * 0.9) }); else { const ax = wx(x), ay = wy(y), k = clamp(view.k * 2.2, 0, kMax(mode)); flyTo({ k, x: ax - (x - W / 2) / k, y: ay - (y - H / 2) / k }, 260); } }
      else { const i = wallAt(mode, x, y); if (i >= 0) { const [bx, by, bs] = wallBox(mode, i); flyTo({ x: bx + bs / 2, y: by + bs / 2, k: Math.min((H - foot) * 0.5, 560) / bs }); } } };
    const onKey = (e) => { if (!U || paused() || e.metaKey || e.ctrlKey || e.altKey) return; const a = document.activeElement; if (a && a !== document.body && !wrap.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; const k = e.key;
      if (k === 'Enter' && picked != null) open(picked); else if (k === 'Escape' && picked != null) { picked = null; say(null, true); dirty = true; }
      else if (k === '+' || k === '=') hz(W / 2, (H - foot) / 2, 1.5); else if (k === '-') hz(W / 2, (H - foot) / 2, 1 / 1.5);
      else if (k.startsWith('Arrow')) { const s = 90; hp(k === 'ArrowLeft' ? s : k === 'ArrowRight' ? -s : 0, k === 'ArrowUp' ? s : k === 'ArrowDown' ? -s : 0, W / 2, (H - foot) / 2); e.preventDefault(); } else return; };

    /* ------------------------------------------------------------ what is chosen: its line, and the way to its page */
    const charOf = (h) => (typeof h === 'number' ? U.wall.list[h] : h.ch);
    function open(h) { const t = { kind: 'kanji', char: charOf(h) }; if (opts.onOpen && (!opts.canOpen || opts.canOpen(t))) opts.onOpen(t); }
    function say(h) { if (h == null || h === -1) { line.hidden = true; return; } const ch = charOf(h), d = U.info[ch], t = { kind: 'kanji', char: ch }, can = !!(opts.onOpen && (!opts.canOpen || opts.canOpen(t)));
      line.hidden = false; line.textContent = ''; const b = document.createElement('b'); b.textContent = ch; b.lang = 'ja'; const s = document.createElement('span'); s.textContent = d ? [d[0], d[1]].filter(Boolean).join(' · ') + (d[2] ? `   ${d[2]}` : '') : ''; const i = document.createElement('i');
      i.textContent = typeof h === 'number' ? `${U.wall.levels[U.wall.tiers[h] - 1]} · ${h + 1} / ${U.wall.n}` : `${U.families[h.fam].label}`; line.append(b, s, i);
      if (can && h === picked) { const o = document.createElement('button'); o.type = 'button'; o.textContent = tx('開く', 'open its page'); o.addEventListener('click', () => open(h)); line.appendChild(o); } }
    function home() { if (!U || trans) return; if (mode === 'deep') deepFly(HOME, 700); else flyTo(fit(mode), 420); }
    function go(m) { if (!U || trans || m === mode) return; hover = picked = null; line.hidden = true; glide = null; anim = null; const walls = (x) => x === 'wall' || x === 'colour', v1 = m === 'deep' ? { ...view } : fit(m);
      if (walls(mode) && walls(m)) { const f0 = fit(mode), b0 = boxOf(mode), b1 = boxOf(m); v1.k = clamp(v1.k * (view.k / f0.k), v1.k * 0.55, kMax(m)); v1.x = b1[0] + (view.x - b0[0]) / (b0[2] - b0[0]) * (b1[2] - b1[0]); v1.y = b1[1] + (view.y - b0[1]) / (b0[3] - b0[1]) * (b1[3] - b1[1]); }
      const fly = !reduced && ((mode === 'flat' && walls(m)) || (walls(mode) && m === 'flat'));
      trans = { from: mode, to: m, v0: { ...view }, v1, t0: performance.now(), ms: reduced ? 1 : fly ? 1100 : 560, fly }; pressed(); dirty = true; }

    /* ------------------------------------------------------------ the data, once */
    function init(u) { U = u; const w = u.wall; w.list = Array.from(w.chars); w.B.cell = new Int32Array(w.B.cols * w.B.rows).fill(-1);
      for (let i = 0; i < w.n; i += 1) for (let dy = 0; dy < w.B.s[i]; dy += 1) for (let dx = 0; dx < w.B.s[i]; dx += 1) w.B.cell[(w.B.y[i] + dy) * w.B.cols + w.B.x[i] + dx] = i;
      const wi = new Map(w.list.map((c, i) => [c, i]));
      u.fams = u.families.map((f) => ({ f, x: f.x, y: f.y, z: f.z, members: [], px: 0, py: 0, pz: 0, k: 0 }));
      u.deep = u.stars.map(([ch, x, y, z, size, fam, fx, fy], i) => { const d = { i, ch, x, y, z, size, fam, fx, fy, wi: wi.has(ch) ? wi.get(ch) : -1, a: rnd(i, 3) * 6.2832, b: rnd(i, 4) * 6.2832, w: 0.2 + rnd(i, 5) * 0.22, px: 0, py: 0, pz: 0, k: 0 }; u.fams[fam].members.push(d); return d; });
      u.dust = Array.from({ length: 5200 }, (_, i) => { const z = u.Z0 * (3.6 + rnd(i, 6) * 6.4); return [(rnd(i, 8) - 0.5) * z * 2.7, (rnd(i, 9) - 0.5) * z * 1.8, z]; });
      const zs = u.families.map((f) => f.z).sort((a, b) => a - b); HOME.p = [0, 0, zs[0] - u.Z0 * 1.2]; cam.p = [...HOME.p];
      setFront(opts.front); resize(); Object.assign(view, fit('flat')); label(); pressed(); window.setTimeout(() => hint.classList.add('gone'), 12000); }
    function setFront(words) { own = new Set(); if (Array.isArray(words)) for (const row of words) for (const c of String(Array.isArray(row) ? row[0] : row)) if (c >= '㐀' && c <= '鿿') own.add(c); if (U) U.wall.own = U.wall.list.map((c, i) => (own.has(c) ? i : -1)).filter((i) => i >= 0); dirty = true; }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (!U) return; const m = mode === 'deep' ? 'flat' : mode, rel = view.k / fit(m).k; resize(); view.k = fit(m).k * rel; if (mode !== 'deep') bound(); }) : null;
    if (ro) ro.observe(wrap);
    canvas.addEventListener('wheel', onWheel, { passive: false }); for (const t of ['gesturestart', 'gesturechange', 'gestureend']) canvas.addEventListener(t, onGesture, { passive: false });
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('dblclick', onDbl); canvas.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('keydown', onKey);
    setLook();
    const api = { ok: true, engine: 'star7', wrap, canvas,
      destroy() { dead = true; if (ro) ro.disconnect(); window.removeEventListener('keydown', onKey); wrap.remove(); },
      setLook(look) { opts.look = look; setLook(); }, setFront,
      /* for the probe that measures the hand (tools/sky7-hand-probe.mjs): where things stand, and nothing that changes them */
      probe: { get mode() { return mode; }, get trans() { return trans; }, get ready() { return !!U; }, get life() { return life; }, cam, view, go, home, fit, sx, sy, at: (d) => { basis(); const o = {}; place(d, o); return o; }, get stars() { return U ? U.deep : []; }, get data() { return U; } } };
    fetch(opts.starsUrl).then((r) => { if (!r.ok) throw new Error(`sky: the universe answered ${r.status}`); return r.json(); }).then((u) => { if (dead) return; init(u); requestAnimationFrame(frame); }).catch((err) => { api.ok = false; if (opts.onFail) opts.onFail(err); });
    return api;
  }
  window.BunkiSky = { mount };
})();
