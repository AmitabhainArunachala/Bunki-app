// A small screen has room for a few legible words, even in a family of hundreds.
// Keep the engine's order (including the word we came through) and insist on the
// same reciprocal evidence as the chart. Never invent a reading or a connection.
export function wordsAround(index, lay) {
  const star = index.character(lay.k);
  if (!star) return [];
  const seen = new Set(), rows = [];
  for (const { wi } of lay.items) {
    if (seen.has(wi) || !star.words.includes(wi)) continue;
    const entry = index.word(wi);
    if (!entry?.members.includes(lay.k) || !entry.text.includes(star.text) || !entry.reading) continue;
    seen.add(wi);
    rows.push(entry);
  }
  return rows;
}

export function wordSpace(width, height, foot, cy, radius) {
  if (![width, height, foot, cy, radius].every(Number.isFinite) || width < 286 || width > 600) return null;
  // #lvl owns the first 56px on phones; keep the stem in the readable gutter.
  const x = 56, w = width - 70 - x, top = 130;
  const limit = Math.min(cy - Math.max(62, radius + 15), height - foot - 142);
  const n = Math.min(3, Math.floor((limit - top) / 53));
  if (n < 1 || w < 192) return null;
  const pitch = Math.min(78, Math.floor((limit - top) / n));
  return { x, w, top, pitch, n, base: height - foot - 54 };
}

// Each row holds a pair except for a long form or reading, which takes a row alone.
// Half-width rows only pair short glyphs so kana readings and labels stay inside
// the gutter instead of colliding with the central veins.
export function wordPages(words, space) {
  const pages = [];
  const glyphs = entry => [...entry.text].length;
  const long = entry => glyphs(entry) > 3 || [...entry.reading].length > 6;
  const paired = (a, b) => !long(a) && !long(b) && glyphs(a) + glyphs(b) <= 5;
  let i = 0;
  if (!space || !Number.isInteger(space.n) || space.n<1) return [];
  while (i < words.length) {
    const rows = [];
    for (let n = 0; n < space.n && i < words.length; ++n) {
      const row = [words[i++]];
      if (i < words.length && paired(row[0], words[i])) row.push(words[i++]);
      rows.push(row);
    }
    pages.push(rows);
  }
  return pages;
}

export function makeStarWords({ S, W, ui, index, ja }) {
  const doc = ui.ownerDocument, svgNS = 'http://www.w3.org/2000/svg';
  const positions = new WeakMap();
  let active = null, root, style, destroyed = false;
  const node = (tag, cls, text) => {
    const el = doc.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function hide() {
    if (active) {
      active = null;
      root.hidden = true;
      delete ui.dataset.starWords;
    }
    return null;
  }
  function build() {
    root = node('section', 'nc-star-words');
    root.hidden = true;
    root.addEventListener('pointerdown', e => e.stopPropagation());
    root.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    style = node('style', '', wordInk);
    ui.append(style, root);
  }
  // The star keeps moving after the first paint; read its live projection without
  // touching layout so sync can refresh the veins every frame.
  function projection(k) {
    const st = W.star, size = st?.cs?.[k];
    const x = st?.sx?.[k] + st?.dx?.[k], y = st?.sy?.[k] + st?.dy?.[k];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(size > 0)) return null;
    return { x: Math.round(x), y: Math.round(y - size * .47) };
  }
  function place(model, book, force) {
    const { star, family, space, k, lay, rows, pages, stamp } = model;
    const page = Math.max(0, Math.min(book.page, pages.length - 1));
    const heart = projection(k) ?? { x: model.heartX, y: model.heartY };
    book.page = page;
    const token = {};
    const current = () => !destroyed && active?.token === token && W.star.lay === lay &&
      W.star.sel === k && !W.star.wv && W.lens === 'star' && !W.web?.isOpen?.();
    function button(cls, label, act) {
      const btn = node('button', cls);
      btn.type = 'button';
      btn.setAttribute('aria-label', label);
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (current()) act();
      });
      return btn;
    }
    function move(delta) {
      if (!current() || !pages[page + delta]) return false;
      book.page += delta;
      place(model, book, true);
      return true;
    }
    const { x, w, top, pitch, base } = space;
    const middle = x + w / 2;
    const links = doc.createElementNS(svgNS, 'svg');
    links.setAttribute('width', String(S.W));
    links.setAttribute('height', String(S.H));
    links.setAttribute('aria-hidden', 'true');
    const veins = [];
    const tips = [];
    // In a pair there is a real gutter. Go round a centred reading on
    // its outside, then return to that gutter only between rows.
    const branch = ({ cx, cy, row }, bands) => {
      const side = cx < middle ? -1 : 1;
      let line = 'M' + cx + ' ' + cy, x = cx, tail = cy;
      for (let i = row + 1; i < bands.length; i++) {
        const band = bands[i];
        const tx = side < 0 ? band.left : band.right;
        const join = band.top - 1, bend = (tail + join) / 2;
        line += ' C' + x + ' ' + bend + ' ' + tx + ' ' + bend + ' ' + tx + ' ' + join;
        x = tx;
        tail = band.end;
        line += ' L' + x + ' ' + tail;
      }
      const make = (hx, hy) => {
        const run = Math.max(0, hy - tail);
        return line + ' C' + x + ' ' + (tail + run * .42) + ' ' +
          (hx + (x - hx) * .16) + ' ' + (hy - run * .36) + ' ' + hx + ' ' + hy;
      };
      const path = doc.createElementNS(svgNS, 'path');
      let ink = '';
      const paint = (hx, hy) => {
        const d = make(hx, hy);
        if (d !== ink) { ink = d; path.setAttribute('d', d); }
      };
      paint(heart.x, heart.y);
      links.append(path);
      const spark = doc.createElementNS(svgNS, 'circle');
      spark.setAttribute('cx', String(cx));
      spark.setAttribute('cy', String(cy));
      spark.setAttribute('r', '1.7');
      links.append(spark);
      veins.push(paint);
    };
    const content = [links];
    const frame = (el, left, y, width) => {
      Object.assign(el.style, { left: left + 'px', top: y + 'px', width: width + 'px' });
      content.push(el);
    };
    // Only the two short, single-glyph stops can take the taller slot.
    // Longer paths retain the full family width and horizontal scrolling.
    const stops = ui.querySelectorAll?.('.trail.on button');
    let side = null;
    if (family) {
      const n = family.members.length;
      const subtitle = ja ? family.ja : family.en;
      const label = ja ? family.sign + 'の仲間　' + n + '字' : family.sign + ' · ' + n + ' kanji';
      const group = button('nc-star-family', label, () => {
        if (W.web?.tap) W.web.tap({ t: 'sa', i: star.ci });
        else W.starFrame(star.ci);
      });
      group.append(node('b', '', family.sign));
      if (subtitle && [...subtitle].length <= 10) group.append(node('span','',subtitle));
      group.append(node('span','', (ja ? n + '字' : n + ' kanji') + '  ›'));
      if (stops?.length === 2 && [...stops].every(stop => [...stop.textContent].length === 1) &&
          typeof family.sign === 'string' && [...family.sign].length === 1 && doc.defaultView?.CSS?.supports?.('selector(:has(*))')) {
        side = group;
        group.classList.add('nc-family-aside');
        frame(group, x + 64, 82, w - 64);
      } else frame(group, x, 82, w);
    }
    const shown = pages[page], previous = pages.slice(0,page).flat(2).length;
    const count = shown.flat().length;
    const entries = [];
    const y0 = top + Math.round((space.n - shown.length) * pitch * .46);
    shown.forEach((row, r) => row.forEach((entry, col) => {
      const left = row.length === 1 ? x : col === 0 ? x : middle + 10;
      const width = row.length === 1 ? w : w / 2 - 10;
      const y = y0 + pitch * r + Math.floor((pitch - 48)/2) + (row.length > 1 && col ? 3 : 0);
      const text = node('span', 'nc-star-label');
      let target;
      for (const ch of entry.text) {
        const same = ch === star.text;
        const glyph = node('span', same ? 'nc-star-same' : '', ch);
        text.append(glyph);
        if (same && !target) target = glyph;
      }
      const btn = button('nc-star-word',entry.text + '、' + entry.reading, () => {
        book.word = entry.id;
        const outer = ui.getBoundingClientRect(), glyph = text.getBoundingClientRect();
        // Give the native word flight its actual origin, even after the phone rotates.
        W.starWordOpen(entry.id, { letter: k, from: { x: glyph.left + glyph.width / 2 - outer.left,
          y: glyph.top + glyph.height / 2 - outer.top, size: parseFloat(doc.defaultView.getComputedStyle(text).fontSize) } });
      });
      btn.lang = 'ja';
      btn.dataset.word = String(entry.id);
      const sound = node('span', 'nc-star-sound', entry.reading);
      btn.append(sound, text);
      frame(btn, left, y, width);
      entries.push(btn);
      tips.push({ target, sound, text, row: r, cx: left + width / 2, cy: y + 49 });
    }));
    const label = ja ? star.text + 'を含む言葉' : 'Words with ' + star.text;
    const status = node('div', 'nc-star-count');
    status.setAttribute('role','status');
    status.append(node('span','',label), node('span','', (previous + 1) + '–' + (previous + count) + ' / ' + rows.length));
    frame(status,x + 44,base,w - 88);
    const nav = (delta, title) => {
      const el = button('nc-star-turn', title, () => move(delta));
      el.textContent = delta < 0 ? '‹' : '›';
      el.disabled = !pages[page + delta];
      frame(el,delta < 0 ? x : x + w - 44,base,44);
    };
    if (pages.length > 1) {
      nav(-1,ja ? '前の言葉' : 'Previous words');
      nav(1,ja ? '次の言葉' : 'Next words');
    }
    root.setAttribute('aria-label',label);
    root.replaceChildren(...content);
    root.hidden = false;
    ui.dataset.starWords = 'on';
    // Check once while placing the page, never during the animated flight.
    // Reject a cramped name, missing rail space or a clipped touch target.
    if (side) {
      const strip = stops[0].parentElement;
      const room = side.getBoundingClientRect();
      if (side.scrollWidth > side.clientWidth + 1 || side.scrollHeight > side.clientHeight + 1 ||
          strip.scrollWidth > strip.clientWidth + 1 ||
          [...side.children].some(el => {
            const b = el.getBoundingClientRect();
            return b.left < room.left || b.right > room.right || b.top < room.top || b.bottom > room.bottom;
          })) {
        side.classList.remove('nc-family-aside');
        side.style.left = x + 'px';
        side.style.width = w + 'px';
      }
    }
    // Batch horizontal reads on page placement. No reflow in the moving
    // anchor. Vertical positions follow the same 48px slots as the buttons.
    const bounds = root.getBoundingClientRect?.();
    const scale = bounds?.width > 0 ? S.W / bounds.width : 0;
    const bands = shown.map((row, i) => {
      const start = y0 + pitch * i + Math.floor((pitch - 48) / 2);
      return { top: start, end: start + (row.length === 1 ? 49 : 52),
        left: middle - 3, right: middle + 3 };
    });
    for (const tip of tips) {
      const rect = tip.target?.getBoundingClientRect?.();
      if (scale && rect?.width > 0) {
        const match = (rect.left + rect.width / 2 - bounds.left) * scale;
        if (match >= x && match <= x + w) tip.cx = match;
      }
      if (shown[tip.row].length === 1) {
        const width = Math.max(tip.text.getBoundingClientRect?.().width || 0,
          tip.sound.getBoundingClientRect?.().width || 0) * scale;
        const offset = width / 2 + 8;
        const band = bands[tip.row];
        band.right = Math.min(middle + offset, x + w + 8);
        band.left = middle - offset >= x ? middle - offset : band.right;
      }
    }
    for (const tip of tips) branch(tip, bands);
    const anchor = (hx, hy) => { for (const paint of veins) paint(hx, hy); };
    active = { token, k, lay, stamp, next: () => move(1), page, count, total: rows.length, anchor };
    if (force) entries[0].focus({ preventScroll: true });
  }
  function sync(allowed) {
    const st = W.star, k = st?.sel, lay = st?.lay;
    if (!allowed || destroyed || W.lens !== 'star' || !(k >= 0) || !lay || lay.k !== k ||
        st.wv || st.far || st.fzS > .24 || st.diveZ > 0 || !(st.selA > .54) ||
        typeof W.starWordOpen !== 'function') return hide();
    const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k], size = st.cs[k];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(size > 0) || x < 24 || x > S.W - 40) return hide();
    const space = wordSpace(S.W, S.H, S.foot, S.py, Math.max(lay.cs, size) * .56);
    if (!space) return hide();
    // The star can ride above the S.py anchor. Keep the stable pitch, but give the
    // real glyph half its ink plus 4px, dropping whole rows that no longer clear it.
    const clear = y - size * .5 - 4;
    const gap = Math.floor((space.pitch - 48) / 2);
    const fit = Math.floor((clear - space.top - gap - 48) / space.pitch) + 1;
    const n = Math.min(space.n, fit);
    if (n < 1 || y > space.base - 60) return hide();
    const fitSpace = n === space.n ? space : { ...space, n };
    const stamp = [S.W,S.H,S.foot,fitSpace.n,fitSpace.pitch,S.look].join('/');
    const hx = Math.round(x), hy = Math.round(y - size * .47);
    if (active?.lay === lay && active.stamp === stamp) {
      active.anchor(hx, hy);
      return active;
    }
    const star = index.character(k);
    if (!star) return hide();
    const rows = wordsAround(index,lay);
    if (!rows.length) return hide();
    const family = index.families.get(star.ci);
    if (!family) return hide();
    const pages = wordPages(rows,fitSpace);
    const placeKey = st.places?.at(-1);
    const key = placeKey?.k === k ? placeKey : lay;
    const book = positions.get(key) ?? {page:0,word:null};
    positions.set(key,book);
    if (book.word != null) {
      const page = pages.findIndex(p => p.some(row => row.some(w => w.id === book.word)));
      if (page >= 0) book.page = page;
      book.word = null;
    }
    if (!root) build();
    root.dataset.ground = S.look === 'paper' ? 'paper' : 'night';
    place({star,family,space:fitSpace,k,lay,rows,pages,stamp,heartX:hx,heartY:hy},book,false);
    return active;
  }
  return {sync,contains(el){return !!active && !!el && root.contains(el)},destroy(){
    if (destroyed) return;
    hide(); destroyed = true;
    style?.remove();root?.remove();
  }};
}

const wordInk = `
.ui[data-star-words] .skey.on, .ui[data-star-words] .hint.line.star {display:none}
.nc-star-words {
  --branch-ink:#fffae9; --branch-light:#ffda84; --branch-shadow:#071125;
  --wire:#e2b65a;--radical:#ff8e7b;
  position:absolute;inset:0;pointer-events:none;color:var(--branch-ink);
  font-family:inherit;letter-spacing:.015em;
}
.nc-star-words[data-ground=paper] {
  --branch-ink:#231919;--branch-light:#8a350e;--branch-shadow:#f3e9d5;
  --wire:#875419;--radical:#ac2418;
}
.nc-star-words[hidden] {display:none}
.nc-star-words svg {position:absolute;left:0;top:0;pointer-events:none;overflow:hidden}
.nc-star-words path {fill:none;stroke:var(--wire);stroke-opacity:.82;stroke-width:1.15;stroke-linecap:round;stroke-linejoin:round}
.nc-star-words circle {fill:var(--branch-light)}
.nc-star-words button, .nc-star-count {
  box-sizing:border-box;position:absolute;margin:0;border:0;padding:0;background:transparent;
  border-radius:0;min-width:0;line-height:1.1;text-align:center;
  font:inherit;color:inherit;letter-spacing:inherit;display:flex;justify-content:center;
  align-items:center;height:44px;flex-wrap:nowrap;
  text-shadow:0 1px 4px var(--branch-shadow),0 0 9px var(--branch-shadow);
  isolation:isolate;
}
.nc-star-words button::before,.nc-star-words .nc-star-count::before {
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background:radial-gradient(ellipse closest-side,var(--branch-shadow) 0%,color-mix(in srgb,var(--branch-shadow) 72%,transparent) 62%,transparent 100%);
}
.nc-star-words button {
  pointer-events:auto;touch-action:manipulation;cursor:pointer;appearance:none;
  -webkit-tap-highlight-color:transparent;
}
.nc-star-words button:disabled {opacity:.25;cursor:default}
.nc-star-words button:focus-visible {outline:2px solid var(--branch-light);outline-offset:-2px}
.nc-star-words button:not(:disabled):active {color:var(--branch-light)}
.nc-star-words .nc-star-family {gap:8px;font-size:13px}
.nc-star-family b {color:var(--radical);font-size:23px;font-weight:500}
.nc-star-family span:last-child {border-bottom:1px solid var(--wire)}
/* The family sign stays clear of its reading and member count.
   Two short lines inside the same 44px control. */
.nc-star-words .nc-star-family.nc-family-aside {
  display:grid; align-content:center; justify-content:center;
  grid-template-columns:max-content max-content; grid-template-rows:auto auto;
  column-gap:7px; row-gap:1px; white-space:nowrap;
}
.nc-family-aside b {grid-row:1 / 3; grid-column:1}
.nc-family-aside span {grid-column:2; font-size:max(13px,.8125rem); line-height:1.18}
.nc-family-aside span:only-of-type {grid-row:1 / 3}
.nc-family-aside span:last-child {justify-self:center}
.nc-star-words button.nc-star-turn:disabled {opacity:.42}
@media(prefers-reduced-motion: reduce) {
  .nc-star-words button, .nc-star-words svg {animation:none; transition:none}
}
.nc-star-words .nc-star-word{height:48px;flex-direction:column;gap:2px}
.nc-star-sound {font-size:13.5px;letter-spacing:.025em;line-height:1.14}
.nc-star-label {font-size:23px;line-height:1.14;letter-spacing:.055em;padding-bottom:3px}
.nc-star-same {color:var(--branch-light)}
.nc-star-words .nc-star-count {font-size:13px;line-height:1.22;flex-direction:column;gap:2px}
.nc-star-words .nc-star-count::before {
  inset:0;
  background:radial-gradient(ellipse 85% 88%,var(--branch-shadow) 0%,
    color-mix(in srgb,var(--branch-shadow) 88%,transparent) 51%,transparent 100%);
}
.nc-star-count span:last-child {color:var(--branch-light);font-variant-numeric:tabular-nums}
.nc-star-words .nc-star-turn {font-size:31px;line-height:1;color:var(--branch-light)}
@media(hover:hover){.nc-star-words button:enabled:hover .nc-star-label{text-decoration:underline;text-decoration-color:var(--wire);text-underline-offset:3px}}
@media(prefers-reduced-motion:no-preference) {
  .nc-star-words svg {animation:nc-draw-in 320ms ease-out both}
  .nc-star-words .nc-star-word {animation:nc-settle 230ms ease-out both}
  @keyframes nc-draw-in {from{opacity:0}to{opacity:1}}
  @keyframes nc-settle {from{opacity:.2}to{opacity:1}}
}
`;
