/** Bunki Sky, seventh engine: THE WALL OF EVERY KANJI.
 *
 * The learner's request of 26 November, after the Kanji Museum in Kyoto: "all the kanji ... one screen, boom, clean,
 * everything all together", black and white first, then "a totally in-depth, multicoloured kanji screen" in which
 * "some were bigger, some were smaller", and through which one can "scroll in a very flat surface". He asked for it as
 * one way of seeing the same world, beside the deep sky and never in place of it.
 *
 * So this is a view of its own beside the sky: two seals in the sky's own column, 壁 (every kanji, one size, the sky's
 * own light on its own dark) and 彩 (the same kanji coloured by the level at which a learner meets them, the first
 * ones largest). 5,477 kanji: the Kanji Kentei's, levels 10 to 1, in the order of a kanji dictionary (wall.json, built
 * by tools/build-star7-wall.mjs from files this app already holds). The sky rests underneath while the wall is up.
 *
 * The hand's law is the sky's: two fingers carry the wall as far as they go; a pinch makes what is under the pointer
 * larger by exactly as much as the fingers spread, and it stays under them; nothing moves after the hand has stopped.
 * A kanji touched says how it is read and what it means; touched again (or Enter) it opens its page.
 *
 * The first frame is whole: both walls are painted at the resting size, at the screen's own resolution, while the sky
 * is idle after arriving, and the switch shows that painting at once. While the hand moves the wall is drawn from
 * sheets cut at four sizes; when it rests every kanji in view is written afresh, sharp at any size.
 *
 * Loaded after sky-web.js; sky-world.js calls BunkiSkyWall(api, options) once the sky's own seals exist. */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* a colour for each of the twelve levels: the six school years warm to cool, then the rest of common use, then beyond */
  const TIER = ['#59667e', '#f2c14e', '#f08a4b', '#e56a78', '#b98be0', '#62abe9', '#5cc4a3', '#ece4cf', '#e3dcc8', '#d5d2c6', '#c6c8c4', '#8fa0ba', '#5d6b84'];
  const TXT = {
    en: { wall: 'wall', colour: 'colour', wallTip: 'The wall: every kanji, one size', colourTip: 'The wall in colour: by the level a learner meets them', open: 'open', own: 'in your words', hint: 'Two fingers move the wall · a pinch comes nearer · touch a kanji, touch it again to open it', level: (l) => 'Kanji Kentei ' + l },
    ja: { wall: '全漢字', colour: '色分け', wallTip: '壁:すべての漢字を同じ大きさで', colourTip: '彩:習う級で色分けした漢字', open: '開く', own: 'あなたの言葉に', hint: '二本指で壁を動かす · ピンチで近づく · 漢字に触れ、もう一度触れると開く', level: (l) => '漢検' + l },
  };
  window.BunkiSky.css(`
  .wall7 { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
  .wall-up .ui > *:not(.tools) { visibility: hidden !important; }   /* while the wall is up the sky's own captions rest with it; its column of seals stays */
  .wall-up canvas.gl { filter: blur(20px) brightness(0.78) saturate(1.25); transform: scale(1.08); }   /* the sky rests behind the wall as its own light, out of focus: the wall stands in the look's own night, not on a flat field */
  .wall7[hidden] { display: none; }
  .wall7.grabbing { cursor: grabbing; }
  .wall7-line { position: absolute; left: 50%; bottom: calc(var(--sky-foot, 0px) + 18px); transform: translateX(-50%); max-width: min(92%, 56rem); display: flex; gap: 14px; align-items: baseline; padding: 9px 14px; border-radius: 4px; z-index: 3; white-space: nowrap; pointer-events: auto;
    color: var(--sky-text); background: color-mix(in srgb, var(--sky-deep) 90%, transparent); border: 1px solid color-mix(in srgb, var(--sky-text) 24%, transparent); font: 500 15px/1.4 'Shippori Mincho B1', 'Noto Serif JP', serif; }
  .wall7-line[hidden] { display: none; }
  .wall7-line b { font: 800 30px/1 'Shippori Mincho B1', 'Noto Serif JP', serif; }
  .wall7-line span { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .wall7-line i { font-style: normal; font-size: 12px; letter-spacing: 0.06em; opacity: 0.74; }
  .wall7-line button { min-height: 44px; min-width: 44px; padding: 4px 12px; border-radius: 3px; border: 1px solid currentColor; background: none; color: inherit; font: 600 13px/1.2 'Shippori Mincho B1', 'Noto Serif JP', serif; letter-spacing: 0.06em; cursor: pointer; }
  .wall7-hint { position: absolute; left: 50%; bottom: calc(var(--sky-foot, 0px) + 18px); transform: translateX(-50%); padding: 8px 16px; border-radius: 999px; z-index: 3; max-width: 92%; text-align: center; pointer-events: none; transition: opacity 600ms;
    color: var(--sky-text); background: color-mix(in srgb, var(--sky-deep) 82%, transparent); font: 500 13px/1.45 'Shippori Mincho B1', 'Noto Serif JP', serif; letter-spacing: 0.08em; }
  .wall7-hint[hidden] { display: none; }
  .wall7-hint.gone { opacity: 0; }
  .wall7-line button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  /* Keep all captions clear of the controls. On a phone the left foot holds the street entrance. */
  .wall7-line span { overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: anywhere; }
  @media (max-width: 820px) {
    .wall7-line {
      top: 56px; left: 10px; right: 70px; bottom: auto; max-width: none; transform: none;
      display: grid; grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 2px 9px; padding: 8px 9px; align-items: center;
      max-height: calc(100% - var(--sky-foot, 0px) - 198px); overflow-y: auto;
    }
    .wall7-line[hidden] { display: none; }
    .wall7-line b { grid-column: 1; grid-row: 1 / 3; }
    .wall7-line span { grid-column: 2; line-height: 1.32; }
    .wall7-line span:first-of-type { grid-row: 1; font-size: 18px; }
    .wall7-line span:last-of-type { grid-row: 2; font-size: 14px; }
    .wall7-line i { grid-row: 3; grid-column: 1 / 4; text-align: center; white-space: normal; opacity: .92; }
    .wall7-line button { grid-column: 3; grid-row: 1 / 3; padding: 4px 8px; font-size: 16px; }
    .wall7-hint { left: 10px; right: 70px; bottom: calc(var(--sky-foot, 0px) + 8px); transform: none; padding: 6px; }
  }
  `);

  window.BunkiSkyWall = function (api, opt) {
    const { S, wrap } = api, W = api.W, url = opt.wallUrl, tools = wrap.querySelector('.tools'); if (!url || !tools || !W) return;
    const L = TXT[opt.lang === 'ja' ? 'ja' : 'en'], SERIF = '"Shippori Mincho B1", "Noto Serif JP", serif', reduced = () => !!S.reduced;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const cv = el('canvas', 'wall7'); cv.hidden = true; cv.setAttribute('role', 'img'); wrap.insertBefore(cv, api.ui || null);
    const ctx = cv.getContext('2d'), line = el('div', 'wall7-line'), hint = el('div', 'wall7-hint', L.hint); line.hidden = true; hint.hidden = true; wrap.append(line, hint);
    let U = null, loading = null, mode = '', v = { x: 0, y: 0, k: 1 }, Wd = 1, Hd = 1, dpr = 1, foot = 0, P = null, own = new Set(), picked = -1, dirty = true, raf = 0, lastInput = -1e9, sharpDue = false, frameNo = 0, shownAt = 0;
    const views = { wall: null, colour: null }, home = { wall: null, colour: null, key: '' };

    /* ------------------------------------------------------------ the two seals, in the sky's own column */
    const seal = (glyph, tip, name, fn) => { const b = el('button', '', glyph), n = el('span', 'nm', name); b.type = 'button'; b.dataset.tip = tip; b.setAttribute('aria-label', tip); b.setAttribute('aria-pressed', 'false'); n.setAttribute('aria-hidden', 'true'); b.append(n); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); tools.insertBefore(b, tools.querySelector('.gap')); return b; };
    const btn = { wall: seal('壁', L.wallTip, L.wall, () => show(mode === 'wall' ? '' : 'wall')), colour: seal('彩', L.colourTip, L.colour, () => show(mode === 'colour' ? '' : 'colour')) };
    /* any other seal of the column is a way back to the sky */
    tools.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('button') : null; if (mode && b && b !== btn.wall && b !== btn.colour) show(''); }, true);

    /* ------------------------------------------------------------ the data */
    function load() { if (U) return Promise.resolve(U); if (loading) return loading;
      loading = fetch(url).then((r) => { if (!r.ok) throw new Error('wall ' + r.status); return r.json(); }).then((J) => { const w = J.wall, B = w.B; w.list = Array.from(w.chars); w.at = new Map(w.list.map((c, i) => [c, i]));
        B.cell = new Int32Array(B.cols * B.rows).fill(-1); for (let i = 0; i < w.n; i += 1) for (let y = B.y[i]; y < B.y[i] + B.s[i]; y += 1) for (let x = B.x[i]; x < B.x[i] + B.s[i]; x += 1) B.cell[y * B.cols + x] = i;
        U = J; ownSet(); return U; }).catch((err) => { loading = null; throw err; });
      return loading; }
    /* the learner's own: every kanji of the words the sky was given as his (the same words the sky writes in gold) */
    function ownSet() { own = new Set(); if (!U) return; const words = (W.frontWords && W.frontWords()) || opt.front || []; for (const w of words) for (const ch of Array.from(String(Array.isArray(w) ? w[0] : w))) { const i = U.wall.at.get(ch); if (i != null) own.add(i); } }

    /* ------------------------------------------------------------ the view: v.x, v.y the cell in the middle, v.k px to one cell */
    const layOf = (m) => (m === 'wall' ? U.wall.A : U.wall.B);
    const sx = (x, q = v) => (x - q.x) * q.k + Wd / 2, sy = (y, q = v) => (y - q.y) * q.k + (Hd - foot) / 2, wx = (px, q = v) => (px - Wd / 2) / q.k + q.x, wy = (py, q = v) => (py - (Hd - foot) / 2) / q.k + q.y;
    function fit(m) { const lay = layOf(m), top = 62, bot = 64, k = Math.min((Wd - 150) / lay.cols, (Hd - foot - top - bot) / lay.rows); return { x: lay.cols / 2 + 30 / k, y: lay.rows / 2 - (top - bot) / 2 / k, k }; }   // (the whole wall, clear of the seals at the right, of the top controls and of the line at the foot)
    const palette = () => { const cs = getComputedStyle(wrap), g = (n, d) => (cs.getPropertyValue(n) || '').trim() || d; return { deep: g('--sky-deep', '#081737'), ink: g('--sky-text', '#efe6cf'), mark: g('--sky-mark', '#f2c14e'), far: g('--sky-textFar', '#9fb0cc') }; };
    function size() { const r = wrap.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), d = Math.min(2.5, window.devicePixelRatio || 1); foot = opt.foot ? Math.max(0, Math.round(opt.foot() || 0)) : S.foot || 0;
      /* (the foot is asked of the app itself, in the sky's own rounding. The sky's kept measure S.foot is renewed every 32nd frame only, and stays nought for up to half a second after a kanji's page
       *  closes over the wall; the two resting pictures are kept under a key that holds the foot, so a switch to colour in that half second painted its picture again: 167 ms in place of 0.2 ms,
       *  and the wall stood fitted as if the app's bar were not there. Measured: universe-level-up/tools/wall-colour-key.mjs) */
      if (w === Wd && h === Hd && d === dpr && cv.width === Math.round(w * d)) return false; Wd = w; Hd = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); return true; }

    /* ------------------------------------------------------------ writing the wall */
    function glyphs(g, m, c0, r0, c1, r1, px, ox, oy) { const lay = layOf(m), colour = m === 'colour', w = U.wall; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const put = (i, cx, cy, s) => { const sz = s * px * 0.88; g.font = (colour && w.tiers[i] <= 10 ? 800 : 500) + ' ' + sz + 'px ' + SERIF; g.fillStyle = colour ? TIER[w.tiers[i]] : P.ink; g.fillText(w.list[i], ox + cx * px, oy + cy * px + sz * 0.36); };
      const ra = Math.max(0, Math.floor(r0)), rb = Math.min(lay.rows, Math.ceil(r1)), ca = Math.max(0, Math.floor(c0)), cb = Math.min(lay.cols, Math.ceil(c1));
      if (m === 'wall') { for (let r = ra; r < rb; r += 1) for (let c = ca; c < cb; c += 1) { const i = r * lay.cols + c; if (i < w.n) put(i, c + 0.5, r + 0.5, 1); } }
      else { const seen = new Set(); for (let r = ra; r < rb; r += 1) for (let c = ca; c < cb; c += 1) { const i = lay.cell[r * lay.cols + c]; if (i < 0 || seen.has(i)) continue; seen.add(i); put(i, lay.x[i] + lay.s[i] / 2, lay.y[i] + lay.s[i] / 2, lay.s[i]); } } }
    /* sheets for while the hand moves: the wall cut at four sizes, made as they are needed (a few ms of a frame at most) */
    const tiles = new Map(), TILE = 1024, LEVELS = [8, 16, 32, 64], TCAP = 28, GROUND = 0.5;   // (GROUND: how much of the look's own dark lies over the resting sky behind the wall)
    function tileOf(m, p, tx, ty, budget) { const id = m + p + '_' + tx + '_' + ty, had = tiles.get(id); if (had) { had.t = frameNo; return had.c; } if (budget.left <= 0 && budget.made) return null; const t0 = performance.now(), lay = layOf(m), span = TILE / p, q = Math.max(p, 16), wc = Math.min(span, lay.cols - tx * span), hc = Math.min(span, lay.rows - ty * span);
      let c = document.createElement('canvas'); c.width = Math.ceil(wc * q); c.height = Math.ceil(hc * q); glyphs(c.getContext('2d'), m, tx * span, ty * span, tx * span + wc, ty * span + hc, q, -tx * span * q, -ty * span * q);
      for (let s = q / p; s > 1; s /= 2) { const h = document.createElement('canvas'); h.width = Math.max(1, Math.round(c.width / 2)); h.height = Math.max(1, Math.round(c.height / 2)); const g = h.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, h.width, h.height); c = h; }
      tiles.set(id, { c, t: frameNo }); if (tiles.size > TCAP) { let old = null; for (const [k, t] of tiles) if (!old || t.t < old[1].t) old = [k, t]; tiles.delete(old[0]); } budget.left -= performance.now() - t0; budget.made = true; return c; }
    function drawTiles(m, budget) { const lay = layOf(m), need = v.k * dpr; let top = LEVELS.findIndex((p) => p >= need); if (top < 0) top = LEVELS.length - 1; let missing = false;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; const c0 = Math.max(0, wx(0)), c1 = Math.min(lay.cols, wx(Wd)), r0 = Math.max(0, wy(0)), r1 = Math.min(lay.rows, wy(Hd));
      for (const li of top ? [0, top] : [0]) { const p = LEVELS[li], span = TILE / p; for (let ty = Math.floor(r0 / span); ty * span < r1; ty += 1) for (let tx = Math.floor(c0 / span); tx * span < c1; tx += 1) { const c = tileOf(m, p, tx, ty, li ? budget : { left: 1e9 }); if (!c) { missing = true; continue; } ctx.drawImage(c, sx(tx * span), sy(ty * span), c.width / p * v.k, c.height / p * v.k); } }
      if (missing) dirty = true; }
    const cellAt = (m, px, py) => { const lay = layOf(m), c = Math.floor(wx(px)), r = Math.floor(wy(py)); if (c < 0 || r < 0 || c >= lay.cols || r >= lay.rows) return -1; return m === 'wall' ? (r * lay.cols + c < U.wall.n ? r * lay.cols + c : -1) : lay.cell[r * lay.cols + c]; };
    const boxOf = (m, i) => (m === 'wall' ? [i % U.wall.A.cols, Math.floor(i / U.wall.A.cols), 1] : [U.wall.B.x[i], U.wall.B.y[i], U.wall.B.s[i]]);
    const resting = (now) => now - lastInput > 150;
    /* the resting picture of a wall, painted once at the screen's own resolution: what the switch shows in its first frame */
    function homeOf(m) { const key = Wd + 'x' + Hd + '@' + dpr + '/' + foot + '/' + P.deep + P.ink; if (home.key !== key) { home.key = key; home.wall = null; home.colour = null; }
      if (home[m]) return home[m]; const c = document.createElement('canvas'), g = c.getContext('2d'), q = fit(m); c.width = cv.width; c.height = cv.height; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = GROUND; g.fillStyle = P.deep; g.fillRect(0, 0, Wd, Hd); g.globalAlpha = 1;
      const keep = v; v = q; glyphs(g, m, wx(0), wy(0), wx(Wd) + 1, wy(Hd) + 1, q.k, sx(0), sy(0)); v = keep; home[m] = c; return c; }
    const atHome = (m) => { const q = fit(m); return Math.abs(v.k / q.k - 1) < 1e-6 && Math.abs(v.x - q.x) * v.k < 0.01 && Math.abs(v.y - q.y) * v.k < 0.01; };

    function draw(now) { frameNo += 1; const m = mode, lay = layOf(m), need = v.k * dpr, rest = resting(now);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (atHome(m)) { ctx.drawImage(homeOf(m), 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
      else { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = GROUND; ctx.fillStyle = P.deep; ctx.fillRect(0, 0, Wd, Hd); ctx.globalAlpha = 1;
        const cells = (Math.min(lay.cols, wx(Wd)) - Math.max(0, wx(0))) * (Math.min(lay.rows, wy(Hd)) - Math.max(0, wy(0))), live = cells < 90 || (rest && cells < 6200);
        if (live) glyphs(ctx, m, wx(0), wy(0), wx(Wd) + 1, wy(Hd) + 1, v.k, sx(0), sy(0)); else { drawTiles(m, { left: 6 }); sharpDue = true; } }
      /* a fine line under each of the learner's own */
      if (own.size && v.k > 5) { ctx.fillStyle = P.mark; ctx.globalAlpha = 0.9; for (const i of own) { const b = boxOf(m, i), x = sx(b[0]), y = sy(b[1] + b[2]); if (x < -40 || y < 0 || x > Wd || y > Hd + 40) continue; ctx.fillRect(x + b[2] * v.k * 0.18, y - Math.max(1, v.k * 0.06), b[2] * v.k * 0.64, Math.max(1, v.k * 0.06)); } ctx.globalAlpha = 1; }
      if (picked >= 0) { const b = boxOf(m, picked); ctx.globalAlpha = 0.95; ctx.strokeStyle = P.mark; ctx.lineWidth = 1.5; ctx.strokeRect(sx(b[0]) + 1, sy(b[1]) + 1, b[2] * v.k - 2, b[2] * v.k - 2); ctx.globalAlpha = 1; }
      /* near enough to read: how each kanji is read, and what it means, written in its own cell */
      if (v.k > 36) { ctx.textAlign = 'center'; const seen = new Set(), w = U.wall;
        for (let r = Math.max(0, Math.floor(wy(0))); r < Math.min(lay.rows, wy(Hd)); r += 1) for (let c = Math.max(0, Math.floor(wx(0))); c < Math.min(lay.cols, wx(Wd)); c += 1) { const i = m === 'wall' ? r * lay.cols + c : lay.cell[r * lay.cols + c]; if (i < 0 || i >= w.n || seen.has(i)) continue; seen.add(i);
          const b = boxOf(m, i), px = b[2] * v.k; if (px < 110) continue; const d = U.info[w.list[i]], a = clamp((px - 110) / 90, 0, 1); if (!d) continue;
          ctx.globalAlpha = a * 0.86; ctx.fillStyle = P.ink; ctx.font = '500 ' + clamp(px * 0.055, 9, 15) + 'px ' + SERIF; ctx.fillText([d[0], d[1]].filter(Boolean).join(' · '), sx(b[0] + b[2] / 2), sy(b[1] + b[2]) - px * 0.035);
          if (d[2] && px > 190) { ctx.globalAlpha = a * 0.66; ctx.font = 'italic 500 ' + clamp(px * 0.05, 9, 14) + 'px "Noto Serif", ' + SERIF; ctx.fillText(d[2], sx(b[0] + b[2] / 2), sy(b[1]) + px * 0.075); } } ctx.globalAlpha = 1; }
      if (!atHome(m)) scrims(); }
    /* the sky's seals at the right and the app's own controls at the top stand over the wall. When the wall has been brought nearer and runs under them, it steps back into the dark there, so no control ever sits on a kanji */
    const rgbOf = (v) => { const t = String(v || '').trim(); let m = /^#([0-9a-f]{6})$/i.exec(t); if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]; m = /rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(t); return m ? [+m[1], +m[2], +m[3]] : [8, 23, 55]; };
    function scrims() { const c = rgbOf(P.deep).join(','), tb = S.toolsBox, x0 = tb ? Math.min(Wd - 240, tb[0] - tb[2] - 150) : Wd - 330, g1 = ctx.createLinearGradient(x0, 0, x0 + 140, 0); g1.addColorStop(0, 'rgba(' + c + ',0)'); g1.addColorStop(0.7, 'rgba(' + c + ',0.82)'); g1.addColorStop(1, 'rgba(' + c + ',0.97)'); ctx.fillStyle = g1; ctx.fillRect(x0, 0, Wd - x0, Hd);
      const g2 = ctx.createLinearGradient(0, 0, 0, 92); g2.addColorStop(0, 'rgba(' + c + ',0.94)'); g2.addColorStop(0.6, 'rgba(' + c + ',0.7)'); g2.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = g2; ctx.fillRect(0, 0, Wd, 92);
      const y1 = Hd - foot - 74, g3 = ctx.createLinearGradient(0, y1, 0, Hd - foot); g3.addColorStop(0, 'rgba(' + c + ',0)'); g3.addColorStop(1, 'rgba(' + c + ',0.9)'); ctx.fillStyle = g3; ctx.fillRect(0, y1, Wd, 74); }
    function frame(now) { raf = 0; if (!mode || !U || S.paused || S.dead) return; if (size()) { home.key = ''; dirty = true; } if (sharpDue && resting(now)) { sharpDue = false; dirty = true; }
      if (dirty) { dirty = false; draw(now); } if ((sharpDue || dirty) && !S.paused && !S.dead) raf = requestAnimationFrame(frame); }
    const wake = () => { dirty = true; if (!raf && mode && !S.paused && !S.dead) raf = requestAnimationFrame(frame); };

    /* ------------------------------------------------------------ the hand */
    const KMAX = 420, bound = () => { const lay = layOf(mode), q = fit(mode); v.k = clamp(v.k, q.k * 0.6, KMAX); v.x = clamp(v.x, -lay.cols * 0.1, lay.cols * 1.1); v.y = clamp(v.y, -lay.rows * 0.1, lay.rows * 1.1); };
    const touched = () => { lastInput = performance.now(); hint.classList.add('gone'); wake(); };
    const pan = (dx, dy) => { v.x -= dx / v.k; v.y -= dy / v.k; bound(); touched(); };
    function zoom(px, py, f) { const k0 = v.k, k1 = clamp(k0 * f, fit(mode).k * 0.6, KMAX), ax = wx(px), ay = wy(py); v.k = k1; v.x = ax - (px - Wd / 2) / k1; v.y = ay - (py - (Hd - foot) / 2) / k1; bound(); touched(); }   // (what is under the pointer stays under it, and is larger by exactly f)
    const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const NOTCH = 4.000244140625, notched = (d) => { const a = Math.abs(d); if (a < 4) return false; const q = a / NOTCH; return (Math.abs(q - Math.round(q)) < 1e-4 && Math.abs(a - Math.round(a)) > 1e-6) || (a >= 100 && (a % 100 === 0 || a % 120 === 0)); };
    cv.addEventListener('wheel', (e) => { if (!mode || !U) return; e.preventDefault(); e.stopPropagation();   /* (the sky under the wall hears none of this: its own ears are on the box both stand in) */ const [x, y] = local(e), u = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? Hd : 1, dx = e.deltaX * u, dy = e.deltaY * u;
      if (e.ctrlKey) zoom(x, y, Math.exp(-dy / 100)); else if (!e.deltaX && notched(e.deltaY)) zoom(x, y, Math.exp(-Math.sign(dy) * 0.2)); else pan(-dx, -dy); }, { passive: false });
    let gs = 1; const onGesture = (e) => { if (!mode || !U) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'gesturestart') { gs = 1; return; } const sc = e.scale > 0 ? e.scale : 1, r = cv.getBoundingClientRect(); zoom(Number.isFinite(e.clientX) ? e.clientX - r.left : Wd / 2, Number.isFinite(e.clientY) ? e.clientY - r.top : Hd / 2, sc / gs); gs = sc; };
    cv.addEventListener('gesturestart', onGesture, { passive: false }); cv.addEventListener('gesturechange', onGesture, { passive: false });
    const ptrs = new Map(); let drag = null, pinchD = 0, lastTap = { i: -1, t: 0 };
    cv.addEventListener('pointerdown', (e) => { if (!mode || e.button > 0) return; e.stopPropagation(); const [x, y] = local(e); ptrs.set(e.pointerId, [x, y]); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      if (ptrs.size === 1) drag = { x, y, x0: x, y0: y, moved: 0 }; else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = null; } });
    cv.addEventListener('pointermove', (e) => { e.stopPropagation(); if (!ptrs.has(e.pointerId)) return; const [x, y] = local(e), was = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [x, y]);
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; pan((x - was[0]) / 2, (y - was[1]) / 2); if (pinchD > 0 && d > 0) zoom(mx, my, d / pinchD); pinchD = d; return; }
      if (drag) { drag.moved = Math.max(drag.moved, Math.hypot(x - drag.x0, y - drag.y0)); if (drag.moved > 4) { cv.classList.add('grabbing'); pan(x - drag.x, y - drag.y); } drag.x = x; drag.y = y; } });
    const up = (e) => { e.stopPropagation(); if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); cv.classList.remove('grabbing'); const d = drag; drag = null; pinchD = 0; if (!d || d.moved > (e.pointerType === 'touch' ? 10 : 4) || e.type === 'pointercancel') return;
      const i = cellAt(mode, d.x0, d.y0), now = performance.now(); if (i < 0) { pick(-1); return; } if (i === picked && (i !== lastTap.i || now - lastTap.t > 60)) { openPage(i); lastTap = { i, t: now }; return; } pick(i); lastTap = { i, t: now }; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    function pick(i) { picked = i; if (i < 0) { line.hidden = true; wake(); return; } const w = U.wall, ch = w.list[i], d = U.info[ch] || ['', '', ''], can = !opt.canOpen || opt.canOpen({ kind: 'kanji', char: ch });
      line.textContent = ''; line.append(el('b', '', ch), el('span', '', [d[0], d[1]].filter(Boolean).join(' · ')), el('span', '', opt.lang === 'ja' ? '' : d[2] || ''), el('i', '', L.level(w.levels[w.tiers[i] - 1]) + (own.has(i) ? ' · ' + L.own : '')));
      if (can && opt.onOpen) { const b = el('button', '', L.open); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage(i); }); line.append(b); } line.hidden = false; hint.hidden = true; wake(); }
    function openPage(i) { const ch = U.wall.list[i], t = { kind: 'kanji', char: ch }; if (opt.onOpen && (!opt.canOpen || opt.canOpen(t))) opt.onOpen(t); }
    const onKey = (e) => { if (!mode || S.paused || e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.metaKey || e.ctrlKey || e.altKey) return; const ae = document.activeElement; if (ae && ae !== document.body && ae !== document.documentElement && !(wrap.getRootNode().host && ae === wrap.getRootNode().host) && !line.contains(ae)) return;
      if (e.key === 'Escape') { if (picked >= 0) pick(-1); else show(''); }
      else if (e.key === 'Enter' && picked >= 0) {
        const target = e.composedPath?.()[0] || e.target;
        if (target?.closest?.('button, a, input, textarea, select, [contenteditable]')) return;
        openPage(picked);
      } else if (e.key === '0') { v = fit(mode); touched(); }
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);

    /* ------------------------------------------------------------ the switch */
    function show(m) { if (m === mode) return; if (!m) { if (mode) views[mode] = { x: v.x, y: v.y, k: v.k }; mode = ''; cv.hidden = true; line.hidden = true; hint.hidden = true; picked = -1; for (const k of Object.keys(btn)) btn[k].setAttribute('aria-pressed', 'false'); S.running = true; wrap.classList.remove('wall-up'); if (W.onLens && W.lens) W.onLens(W.lens); if (W.wake) W.wake(); return; }
      const go = () => { if (!U) return; if (mode) views[mode] = { x: v.x, y: v.y, k: v.k }; mode = m; P = palette(); size(); v = views[m] || fit(m); picked = -1; line.hidden = true; for (const k of Object.keys(btn)) btn[k].setAttribute('aria-pressed', k === m ? 'true' : 'false'); for (const b of tools.querySelectorAll('button')) if (b !== btn.wall && b !== btn.colour && b.getAttribute('aria-pressed') === 'true') b.setAttribute('aria-pressed', 'false');
        ownSet(); lastInput = -1e9; draw(performance.now()); cv.hidden = false; shownAt = performance.now(); hint.hidden = false; hint.classList.remove('gone'); setTimeout(() => hint.classList.add('gone'), 5200); S.running = false; wrap.classList.add('wall-up'); dirty = false; };   // (the wall is painted before it is shown: its first frame is whole)
      if (U) go(); else load().then(go).catch(() => { /* the sky stands without the wall */ }); }
    /* while the sky is idle after arriving: fetch the wall and paint both resting pictures, so the switch has nothing to wait for */
    const prep = () => { if (S.paused || S.dead) return; load().then(() => { if (mode || S.paused || S.dead) return; P = palette(); size(); const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60)); idle(() => { if (!mode && U && !S.paused && !S.dead) { const keep = v; homeOf('wall'); idle(() => { if (!mode && U && !S.paused && !S.dead) homeOf('colour'); }); v = keep; } }); }).catch(() => { /* the sky stands without the wall */ }); };
    setTimeout(prep, 2400);
    const prevSetPaused = typeof api.setPaused === 'function' ? api.setPaused.bind(api) : null;
    api.setPaused = (on) => { if (prevSetPaused) prevSetPaused(on); else S.paused = !!on; if (S.paused) { if (raf) { cancelAnimationFrame(raf); raf = 0; } } else if (mode && (dirty || sharpDue) && !raf && !S.dead) raf = requestAnimationFrame(frame); };
    api.wall = { show, mode: () => mode, ready: () => !!U, view: () => ({ x: v.x, y: v.y, k: v.k }), fit: (m) => fit(m || mode), at: (ch) => { if (!U || !mode) return null; const i = U.wall.at.get(ch); if (i == null) return null; const b = boxOf(mode, i); return { i, x: sx(b[0] + b[2] / 2), y: sy(b[1] + b[2] / 2), px: b[2] * v.k }; }, under: (px, py) => [wx(px), wy(py)], shownAt: () => shownAt, picked: () => picked, n: () => (U ? U.wall.n : 0), prepared: () => ({ wall: !!home.wall, colour: !!home.colour }) };
  };
})();
