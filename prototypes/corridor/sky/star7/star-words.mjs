// A small screen has room for a few legible words, even in a family of hundreds.
// Keep the engine's order (including the word we came through) and insist on the
// same reciprocal evidence as the chart. Never invent a reading or a connection.
export function wordsAround(index, lay) {
  const star = index.character(lay.k);
  if (!star) return [];
  const seen = new Set(), rows = [];
  for (const { wi } of lay.items) {
    if (seen.has(wi) || !star.words.includes(wi)) continue;
    const entry = index.word(wi, lay.k);
    if (!entry?.members.includes(lay.k) || !entry.text.includes(star.text) || !entry.reading) continue;
    seen.add(wi);
    rows.push(entry);
  }
  return rows;
}

export function wordSpace(width, height, foot, cy, radius, top = 130) {
  if (![width, height, foot, cy, radius, top].every(Number.isFinite) || width < 286 || width > 600) return null;
  // #lvl owns the first 56px on phones; keep the stem in the readable gutter.
  const x = 56, w = width - 70 - x;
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

// Only the selected example is mounted on the phone. The source of the
// camera's incoming flight is its real ink, so layout stays in world CSS px.
// Keep the reading and word together, even if the pager has to move below
// the selected character and the native lines beneath it.
const EXAMPLE = 56, TURN_ROW = 44, FAMILY = 44;
function encounterSpace(S, head, lay, cx, cy, size) {
  const boxes = S.clear ?? [], floor = S.H - S.foot - 6;
  let left = 56, right = S.W - 70;
  for (const [x,,w,h] of boxes) {
    if (x <= 1 && h > 60 && w > 0 && w < S.W / 3) left = Math.max(left, Math.ceil(x+w));
  }
  if (S.toolsBox && S.toolsBox[0] > S.W / 2)
    right = Math.min(right, Math.floor(S.toolsBox[0]-S.toolsBox[2]-4));
  // Both rails need clearance, but the lettering follows the optical axis.
  const half = S.W / 2;
  const centered = 2*Math.min(half-left,right-half);
  const width = Math.min(260, centered >= 174 ? centered : right-left);
  if (!(width >= 150)) return null;
  const x = Math.max(left,Math.min(right-width,Math.round((S.W-width)/2)));
  // A button in the host (in particular, the Kyoto door) is an exclusion,
  // even when the controls in the sky have not had to move at all.
  function lane(x,w,top,bottom) {
    if (w < 128) return null;
    let parts = [[Math.ceil(top),Math.floor(bottom)]];
    function reserve(box) {
      const [a,b,c,d] = box;
      if (!(a+c > x && a < x+w && c > 0 && d > 0)) return;
      parts = parts.flatMap(([start,end]) => [
        [start, Math.min(end,Math.floor(b)-4)],
        [Math.max(start,Math.ceil(b+d)+4),end],
      ].filter(([l,r]) => r-l >= TURN_ROW));
    }
    for (const box of boxes) reserve(box);
    if (S.chartBar) reserve(S.chartBar);
    let best;
    for (const [y,end] of parts) if (end-y > (best?.h ?? 0)) best = {x,w,y,h:end-y};
    return best;
  }
  const extent = Math.max(lay.cs,size), radius = Math.ceil(extent*.58);
  const bottom = Math.min(floor, Math.min(cy+3,S.py)-radius-7);
  const headY = head.familyY;
  const top = lane(x,width,headY,bottom);
  const lastLine = (lay.py || lay.ry || 0) + (extent-lay.cs)*.58 + 18;
  const base = Math.ceil(cy+Math.max(radius+10,lastLine));
  const low = lane(x,width,Math.max(headY,base),floor);
  // Reserve the same room for every word of the current letter. Paging
  // across forms of different lengths must not move either arrow.
  const controls = lay.items.length > 1 ? TURN_ROW : 0;
  const block = EXAMPLE + controls;
  const fits = (slot,h) => !!slot && slot.h >= h;
  function layout(family,ink,nav) {
    const high = ink.y + (family === ink ? FAMILY : 0);
    const rest = ink.h - (high-ink.y) - EXAMPLE - (ink === nav ? controls : 0);
    const wordY = high + Math.round(Math.max(0,rest)*.52);
    const navW = Math.min(nav.w,184);
    return {x:ink.x,w:ink.w,wordY,base:ink === nav ? wordY+EXAMPLE : nav.y,
      navX:nav.x + Math.round((nav.w-navW)/2),navW,
      familyX:family.x,familyW:family.w,familyY:family.y};
  }
  if (fits(top,FAMILY+block)) return layout(top,top,top);
  if (fits(top,FAMILY+EXAMPLE) && fits(low,TURN_ROW)) return layout(top,top,low);
  if (fits(top,block) && fits(low,TURN_ROW)) return layout(low,top,top);
  if (fits(top,TURN_ROW) && fits(low,block)) return layout(top,low,low);
  // In landscape there is more air on either side than above the letter.
  // End these lanes above the native full-width reading, even on a pinch.
  const rim = Math.ceil(extent*.62) + 8;
  const end = Math.min(floor, Math.floor(cy+radius));
  const west = lane(left,Math.floor(cx-rim-left),headY,end);
  const east = lane(Math.ceil(cx+rim),Math.floor(right-cx-rim),headY,end);
  if (fits(west,block) && fits(east,TURN_ROW)) return layout(east,west,west);
  if (fits(east,block) && fits(west,TURN_ROW)) return layout(west,east,east);
  if (fits(low,FAMILY+block)) return layout(low,low,low);
  // When landscape leaves a single pocket beside the character, put the
  // sign beside the native picker. Both stay one full tap wide. Releasing
  // this companion altogether would bring every native label back at once.
  for (const slot of [top,west,east,low]) {
    if (!fits(slot,50+TURN_ROW)) continue;
    const {x,w,y}=slot;
    return {x,w,wordY:y,base:y+50,navX:x+50,navW:w-50,
      familyX:x,familyY:y+50,familyW:controls ? 50 : w,compact:true};
  }
  return null;
}

function fanSpace(S,head,lay,y,size) {
  const space = wordSpace(S.W,S.H,S.foot,S.py,Math.max(lay.cs,size)*.56,head.top);
  if (!space) return null;
  // A hand can lift the star above S.py. Drop whole rows before the ink meets it.
  const clear = y-size*.5-4, gap = Math.floor((space.pitch-48)/2);
  const fit = Math.floor((clear-space.top-gap-48)/space.pitch)+1;
  const n = Math.min(space.n,fit);
  if (n < 1 || y > space.base-60) return null;
  return n === space.n ? space : {...space,n};
}

export function makeStarWords({ S, W, ui, index, ja, browse = () => index, presentation = 'fan' }) {
  const single = presentation === 'encounter';
  const doc = ui.ownerDocument, svgNS = 'http://www.w3.org/2000/svg';
  const positions = new WeakMap();
  let active = null, root, style, destroyed = false;
  // The trail and word page share the same positioned parent. Its offset
  // includes the phone's real top inset, even when the whole sky is scaled.
  // Measure on the host's control pass, never on each moving projection.
  let header;
  function headerSpace(lay) {
    const trail = ui.querySelector?.('.trail.on');
    if (header?.lay === lay && header.pass === S.maskBoxes && header.trail === trail &&
        header.w === S.W && header.h === S.H && header.first === trail?.firstElementChild) return header;
    const sideY = Math.max(58, trail?.offsetTop || 0);
    // Installing the fan raises a 26px native trail to at least 44px.
    // Reserve the second tier even when a short name might fit alongside it.
    const familyY = trail ? sideY + Math.max(44, trail.offsetHeight || 0) + 4 : 86;
    const top = trail ? familyY + 48 : 130;
    return header = { lay, pass:S.maskBoxes, trail, first:trail?.firstElementChild,
      w:S.W, h:S.H, sideY, familyY, top };
  }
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
    if (single) root.dataset.presentation = 'encounter';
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
  function place(model, book, force, focus = null) {
    const { star, family, space, k, lay, rows, pages, stamp } = model;
    const page = Math.max(0, Math.min(book.page, pages.length - 1));
    const heart = projection(k) ?? { x: model.heartX, y: model.heartY };
    book.page = page;
    const token = {};
    const current = () => !destroyed && active?.token === token && !S.paused && !S.dead &&
      W.star?.lay === lay && W.star.sel === k && !W.star.wv && !W.star.far &&
      !(W.star.fzS > .24 || W.star.diveZ > 0) && W.star.selA > .54 &&
      W.studyBand === book.band && W.lens === 'star' && !W.web?.isOpen?.() &&
      W.ready !== false && W.star.ok !== false && S.W === model.header.w && S.H === model.header.h;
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
      if (!delta || !current() || !pages[page + delta]) return false;
      book.page = page + delta;
      place(model, book, true);
      return true;
    }
    const { x, w, top, pitch, base } = space;
    const middle = x + w / 2;
    const links = single ? null : doc.createElementNS(svgNS, 'svg');
    if (links) {
      links.setAttribute('width', String(S.W));
      links.setAttribute('height', String(S.H));
      links.setAttribute('aria-hidden', 'true');
    }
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
      // Exactly one moving filament for each shared letter.
      const path = doc.createElementNS(svgNS, 'path');
      path.setAttribute('class','nc-thread');
      path.setAttribute('pathLength','1');
      links.append(path);
      let ink = '';
      const paint = (hx, hy) => {
        const d = make(hx, hy);
        if (d !== ink) { ink = d; path.setAttribute('d', d); }
      };
      paint(heart.x, heart.y);
      const spark = doc.createElementNS(svgNS, 'circle');
      spark.setAttribute('cx', String(cx));
      spark.setAttribute('cy', String(cy));
      spark.setAttribute('r', '1.7');
      links.append(spark);
      veins.push(paint);
    };
    const content = links ? [links] : [];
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
      if (single) group.lang = ja ? 'ja' : 'en';
      if (single && space.familyW < 128) group.append(node('span','','›'));
      else {
        const letters = [...(subtitle || '')].length;
        if (letters && letters <= 10 && (!single || space.familyW >= 110+(ja ? 18 : 9)*letters))
          group.append(node('span','',subtitle));
        group.append(node('span','', (ja ? n + '字' : n + ' kanji') + '  ›'));
      }
      if (single) frame(group, space.familyX, space.familyY, space.familyW);
      else if (stops?.length === 2 && [...stops].every(stop => [...stop.textContent].length === 1) &&
          typeof family.sign === 'string' && [...family.sign].length === 1 && doc.defaultView?.CSS?.supports?.('selector(:has(*))')) {
        side = group;
        group.classList.add('nc-family-aside');
        frame(group, x + 64, model.header.sideY, w - 64);
      } else frame(group, x, model.header.familyY, w);
    }
    const shown = pages[page], previous = pages.slice(0,page).flat(2).length;
    if (force || !shown.some(row => row.some(w => w.id === book.anchor))) book.anchor = shown[0][0].id;
    const count = shown.flat().length;
    const entries = [];
    const y0 = single ? space.wordY : top + Math.round((space.n - shown.length) * pitch * .46);
    shown.forEach((row, r) => row.forEach((entry, col) => {
      const left = row.length === 1 ? x : col === 0 ? x : middle + 10;
      const width = row.length === 1 ? w : w / 2 - 10;
      const y = single ? y0 : y0 + pitch * r + Math.floor((pitch - 48)/2) + (row.length > 1 && col ? 3 : 0);
      const text = node('span', 'nc-star-label');
      let target;
      for (const ch of entry.text) {
        const same = ch === star.text;
        const glyph = node('span', same ? 'nc-star-same' : '', ch);
        text.append(glyph);
        if (same && !target) target = glyph;
      }
      const btn = button('nc-star-word',entry.text + '、' + entry.reading, () => {
        if (W.star.hid?.has(entry.id) || (single && book.band && W.lvl && W.lvl[entry.id] !== book.band)) return;
        // If a fresh world no longer supports this exact spelling, an old
        // press must not take the reader to a different form of the word.
        const live = index.word(entry.id, k);
        if (!live?.members.includes(k) || live.text !== entry.text || live.reading !== entry.reading) return;
        const outer = ui.getBoundingClientRect(), glyph = text.getBoundingClientRect();
        const sx = outer.width > 0 ? S.W / outer.width : 1;
        const sy = outer.height > 0 ? S.H / outer.height : sx;
        const size = parseFloat(doc.defaultView?.getComputedStyle?.(text)?.fontSize || text.style.fontSize) || 23;
        // A CSS transform on the host scales the ink but not the camera coordinates.
        book.word = entry.id;
        book.restoreFocus = single && (root.getRootNode?.()?.activeElement ?? doc.activeElement) === btn;
        W.starWordOpen(entry.id, { letter:k, from: { x:(glyph.left+glyph.width/2-outer.left)*sx,
          y:(glyph.top+glyph.height/2-outer.top)*sy, size } });
      });
      btn.lang = 'ja';
      btn.dataset.word = String(entry.id);
      const sound = node('span', 'nc-star-sound', entry.reading);
      if (single) {
        // Allow room for the actual reading and letter spacing. A long
        // compound never loses its ending or the highlighted character.
        const fit = (value,cap,min) => Math.max(min,Math.min(cap,Math.floor((width-3)/([...value].length*1.04))));
        text.style.fontSize = fit(entry.text,28,18)+'px';
        const kana = fit(entry.reading,space.compact ? 13 : 16,13);
        sound.style.fontSize = kana+'px';
        const tracking = (width-2)/([...entry.reading].length*kana)-1;
        if (tracking < .03) sound.style.letterSpacing = Math.max(-.12,tracking)+'em';
      }
      btn.append(sound, text);
      frame(btn, left, y, width);
      entries.push(btn);
      if (!single) tips.push({ target, sound, text, row: r, cx: left + width / 2, cy: y + 49 });
    }));
    const label = ja ? star.text + 'を含む言葉' : 'Words with ' + star.text;
    const navX = single ? space.navX : x, navW = single ? space.navW : w;
    const arrows = !single || navW >= 164;
    if (single && pages.length > 1) {
      // An established word can have dozens of neighbours. The count is
      // also a native picker, so no one has to walk the list to reach one.
      const counter = node('label','nc-star-count');
      const value = node('span','nc-star-position',(page+1)+' / '+rows.length);
      value.setAttribute('aria-hidden','true');
      const picker = node('select','nc-star-pick');
      picker.setAttribute('aria-label', ja ? star.text+'を含む言葉を選ぶ' : 'Choose a word with '+star.text);
      for (const [i,row] of rows.entries()) {
        const option = node('option','',row.text+'　'+row.reading);
        option.lang = 'ja';
        option.value = String(i);
        picker.append(option);
      }
      picker.selectedIndex = page;
      picker.addEventListener('change', e => {
        e.stopPropagation();
        move(picker.selectedIndex-page);
      });
      counter.append(value,picker);
      frame(counter,arrows ? navX+44 : navX,base,arrows ? navW-88 : navW);
    } else if (!single) {
      const status = node('div', 'nc-star-count');
      status.setAttribute('role','status');
      status.append(node('span','',label), node('span','', (previous + 1) + '–' + (previous + count) + ' / ' + rows.length));
      frame(status,x + 44,base,w - 88);
    }
    const nav = (delta, title) => {
      const el = button('nc-star-turn', title, () => move(delta));
      el.textContent = delta < 0 ? '‹' : '›';
      el.disabled = !pages[page + delta];
      frame(el,delta < 0 ? navX : navX + navW - 44,base,44);
    };
    if (pages.length > 1 && arrows) {
      nav(-1,ja ? '前の言葉' : single ? 'Previous word' : 'Previous words');
      nav(1,ja ? '次の言葉' : single ? 'Next word' : 'Next words');
    }
    if (single) root.dataset.fit = space.compact ? 'tight' : 'open';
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
        side.style.top = model.header.familyY + 'px';
        side.style.width = w + 'px';
      }
    }
    if (links) {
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
    }
    const anchor = (hx, hy) => { for (const paint of veins) paint(hx, hy); };
    if (model.shared) {
      // A filtered picker and a native page need not have the same
      // ordinal. Publish only the word that actually made it to the page.
      lay.pageWord = shown[0][0].id;
      const item = lay.items.find(it => it.wi === lay.pageWord);
      if (item?.placed) lay.open = item.step + 1;
    }
    active = { token, k, lay, stamp, trailHead:model.header.first, next: () => move(1), page, count, total: rows.length, anchor, move };
    if (force || model.backToWord) entries[0].focus({ preventScroll: true });
    else if (focus) {
      const same = focus.dataset.word != null
        ? entries.find(b => b.dataset.word === focus.dataset.word)
        : focus.tagName === 'SELECT' ? root.querySelector?.('.nc-star-pick')
        : content.find(b => b.tagName === 'BUTTON' && b.getAttribute('aria-label') === focus.getAttribute('aria-label'));
      if (same && !same.disabled) same.focus({ preventScroll: true });
    }
  }
  function sync(allowed) {
    const st = W.star, k = st?.sel, lay = st?.lay;
    if (!allowed || destroyed || W.lens !== 'star' || !(k >= 0) || !lay || lay.k !== k ||
        st.wv || st.far || st.fzS > .24 || st.diveZ > 0 || !(st.selA > .54) ||
        typeof W.starWordOpen !== 'function') return hide();
    const shared = single && 'pageBand' in lay;
    if (shared && lay.pageBand !== W.studyBand) return hide();
    // A held gesture defers native reflow. Do not repaginate the target
    // out from under the pointer while the engine still has its old room.
    if (active?.lay === lay && lay.room &&
        (lay.room.w !== S.W || lay.room.h !== S.H || lay.room.foot !== S.foot)) return active;
    const x = st.sx[k] + st.dx[k], y = st.sy[k] + st.dy[k], size = st.cs[k];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(size > 0) || x < 24 || x > S.W - 40) return hide();
    if (S.W < 318 || S.W > 600) return hide();
    const room = headerSpace(lay);
    const fitSpace = single ? encounterSpace(S,room,lay,x,y,size) : fanSpace(S,room,lay,y,size);
    if (!fitSpace) return hide();
    const stamp = [S.W,S.H,S.foot,room.sideY,room.top,...Object.values(fitSpace),S.look,W.studyBand,S.reduced].join('/');
    const hx = Math.round(x), hy = Math.round(y - size * .47);
    if (active?.lay === lay && active.stamp === stamp && active.trailHead === room.first) {
      active.anchor(hx, hy);
      return active;
    }
    const star = index.character(k);
    if (!star) return hide();
    // The engine orders a deliberate arrival first. The active level owns
    // all recommendations, even when its old buttons have not repainted.
    const projected = browse();
    const allowedWords = single && W.studyBand ? new Set(projected.character(k)?.words ?? []) : null;
    const rows = wordsAround(index,lay).filter(row =>
      !allowedWords || (allowedWords.has(row.id) && (!W.lvl || W.lvl[row.id] === W.studyBand)));
    if (!rows.length) return hide();
    // If the native example has no supported picker entry, leave that
    // example with the native painter until the next deliberate turn.
    if (shared && lay.pageWord != null && !rows.some(row => row.id === lay.pageWord)) return hide();
    const family = projected.families.get(star.ci);
    if (!family) return hide();
    const pages = single ? rows.map(row => [[row]]) : wordPages(rows,fitSpace);
    const placeKey = st.places?.at(-1);
    const key = placeKey?.k === k ? placeKey : lay;
    // Returning through a word, rotating, or previewing a different grade
    // reuses the place. An intentional new visit starts a fresh encounter.
    const books = positions.get(key) ?? new Map();
    positions.set(key,books);
    const saved = books.get(W.studyBand);
    const book = saved ?? {page:0,word:null,band:W.studyBand};
    books.set(W.studyBand,book);
    // Rotation can halve the number of rows. Preserve the actual word, not
    // a page number, and return focus only to a button we are replacing.
    const held = root?.getRootNode?.()?.activeElement ?? doc.activeElement;
    const focus = held && active?.k === k && saved === book && root?.contains?.(held) ? held : null;
    const backToWord = book.restoreFocus && (!shared || book.word === lay.pageWord) && (!held || held === doc.body);
    book.restoreFocus = false;
    // On a new visit or deliberate level change the engine starts fresh.
    // A preview cancellation instead carries the exact prior selection.
    if (shared) book.page = 0;
    const anchor = shared ? lay.pageWord : book.word ?? (focus?.dataset?.word != null ? Number(focus.dataset.word) : book.anchor);
    if (anchor != null) {
      const page = pages.findIndex(p => p.some(row => row.some(w => w.id === anchor)));
      if (page >= 0) book.page = page;
      book.anchor = anchor;
      book.word = null;
    }
    if (!root) build();
    root.dataset.ground = S.look === 'paper' ? 'paper' : 'night';
    root.dataset.motion = S.reduced ? 'still' : 'flight';
    place({star,family,space:fitSpace,header:room,k,lay,rows,pages,stamp,heartX:hx,heartY:hy,backToWord,shared},book,false,focus);
    return active;
  }
  // The sky listens in capture phase. Leave the native picker in charge
  // of all its keyboard input. Elsewhere only this example turns a page.
  function key(e,el) {
    if (!single || !active || !el || !root.contains(el)) return false;
    if (el.tagName === 'SELECT') return true;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing || e.keyCode === 229) return false;
    const { page, total, move } = active;
    const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 :
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 :
      e.key === 'Home' ? -page : e.key === 'End' ? total-1-page : null;
    if (delta == null) return false;
    e.preventDefault();
    move(delta);
    return true;
  }
  return {sync,key,contains(el){return !!active && !!el && root.contains(el)},destroy(){
    if (destroyed) return;
    hide(); destroyed = true;
    style?.remove();root?.remove();
  }};
}

// Light grazing two inclined surfaces behind the open letter. Project a
// short arc of each into the camera, sorting its samples far to near.
// Only the reflection is visible. The glyph has no drawn frame.
const TURN = Math.PI * 2;
export function armillaryBands(phase, tilt = 0) {
  const facets = [];
  if (!Number.isFinite(phase) || !Number.isFinite(tilt)) return facets;
  const count = 64;
  for (let hoop = 0; hoop < 2; hoop++) {
    const a = phase + (hoop ? 1.22 : -.38);
    const b = (hoop ? -.91 : .77) + tilt;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    let previous;
    for (let j = 0; j <= count; j++) {
      const t = j * TURN / count, u = Math.cos(t), v = Math.sin(t);
      const z = v * sb, scale = (hoop ? .86 : .95) / (1 - .205 * z);
      const x = ca * u - sa * v * cb, y = sa * u + ca * v * cb;
      const point = { x: x * scale, y: y * scale, z };
      if (previous) facets.push({ from: previous, to: point, hoop,
        depth: (previous.z + z) * .5,
        light: Math.max(0, -.49 * x - .73 * y + .47 * z) });
      previous = point;
    }
  }
  return facets.sort((a,b) => a.depth - b.depth);
}

function reflections(ctx, r, phase, tilt, paper) {
  const scale = Math.min(1, r/90);
  ctx.lineCap = 'round';
  for (const f of armillaryBands(phase,tilt)) {
    // A grazing reflection disappears before it could close a contour.
    const side = Math.max(0, (Math.abs(f.to.x)-.56)/.44);
    const glint = side * side * (.24 + .6*f.light + .13*f.depth);
    if (glint < .025) continue;
    ctx.beginPath();
    ctx.moveTo(f.from.x*r,f.from.y*r); ctx.lineTo(f.to.x*r,f.to.y*r);
    ctx.strokeStyle = f.hoop ? (paper ? '#486d71' : '#ade5ed') : (paper ? '#75512d' : '#ffdda6');
    ctx.lineWidth = 8*scale;
    ctx.globalAlpha = glint * .09;
    ctx.stroke();
    ctx.lineWidth = 1.5*scale;
    ctx.globalAlpha = glint * .6;
    ctx.stroke();
  }
}


// A passive layer just large enough for the selected letter. All positions
// come from the world. Discard frames in flight or without a clear aperture.
export function instrumentFrame(S, st) {
  if (!st?.ok || st.far || st.fzS > .24 || st.diveZ > 0) return null;
  const word = st.wv, k = st.sel;
  const lay = word?.lay;
  if (word ? (!(word.a >= .86) || !lay || lay.W !== S.W || lay.H !== S.H)
           : (!(k >= 0) || !(st.selA > .58) || st.lay?.k !== k)) return null;
  const x = word ? lay.cx : st.sx?.[k] + st.dx?.[k];
  const y = word ? lay.wy : st.sy?.[k] + st.dy?.[k];
  const size = word ? lay.G : st.cs?.[k];
  const half = word ? lay.n*lay.pitch*.5 : size*.52;
  const room = Math.min(x-56, S.W-70-x);
  const rx = Math.floor(Math.min(room, 254, half + size*.51 + 18));
  const ry = Math.floor(Math.min(166, y-72, S.H-S.foot-y-56, size*.96 + 16, rx));
  if (![x,y,size,half,rx,ry].every(Number.isFinite) || size < 20 || rx < half+9 || ry < size*.64+9) return null;
  return { x, y, rx, ry, size, half, word: !!word,
    strength: Math.min(1, Math.max(0, word ? (word.a-.86)/.14 : (st.selA-.58)/.42)) };
}

export function closeMount(ui, S, W) {
  const doc = ui.ownerDocument;
  let layer, ctx, previous, disabled = false;
  const hide = () => { if (layer && !layer.hidden) layer.hidden = true; };
  function sync(allowed) {
    if (disabled) return;
    const st = W.star;
    const frame = allowed && !S.paused && W.lens === 'star' && instrumentFrame(S,st);
    if (!frame) return hide();
    if (!layer) {
      layer = doc.createElement('canvas');
      layer.className = 'nc-meridian';
      layer.setAttribute('aria-hidden','true');
      ctx = layer.getContext?.('2d');
      if (!ctx?.createRadialGradient) { disabled = true; return; }
      ui.insertBefore(layer, ui.firstChild);
    }
    const { x,y,rx,ry,size,half,strength,word } = frame;
    const px = Math.min(S.dpr || 1,1.75);
    const width = 2*(rx+3), height = 2*(ry+3);
    const paper = S.look === 'paper';
    const left = Math.round(4*x)/4-width/2, top = Math.round(4*y)/4-height/2;
    const pose = 'translate3d('+left+'px,'+top+'px,0)';
    if (previous?.pose !== pose) layer.style.transform = pose;
    const opacity = String(Math.round(strength*(word ? .66 : .8)*40)/40);
    if (previous?.opacity !== opacity) layer.style.opacity = opacity;
    if (layer.hidden) layer.hidden = false;
    // The reflection settles once with the arriving glyph. It never runs
    // on a separate clock and does no drawing while the view is at rest.
    const arrive = S.reduced ? 0 : 1-strength;
    const phase = Math.round((-.73 + .27*arrive + (S.reduced ? 0 : .35*(x/S.W-.5)))*64)/64;
    const tilt = Math.round((.26*arrive + (S.reduced ? 0 : .3*(y/S.H-.5)))*32)/32;
    // Reserve neighbouring words and readings using the world's real ink
    // boxes. No extra layout reads and no additional targets on the canvas.
    const holes = [];
    const avoid = hits => {
      for (const h of hits || []) {
        if (h.t === 'vv' || !(h.w>0 && h.h>0) ||
            Math.abs(h.x-x)>rx+h.w/2+3 || Math.abs(h.y-y)>ry+h.h/2+3) continue;
        holes.push(Math.floor(h.x-x-h.w/2-3),Math.floor(h.y-y-h.h/2-3),Math.ceil(h.w+7),Math.ceil(h.h+7));
      }
    };
    if (word) avoid(st.vHits);
    else { avoid(st.wHits); avoid(st.pHits); }
    const key = [word,rx,ry,Math.ceil(half),Math.ceil(size),px,paper,phase,tilt,
      st.wv?.lay?.rdY,st.wv?.lay?.rs,st.wv?.lay?.capY,...holes].join('/');
    const changed = previous?.key !== key;
    previous = {pose,opacity,key};
    if (!changed) return;
    if (layer.width !== Math.round(width*px) || layer.height !== Math.round(height*px)) {
      layer.width = Math.round(width*px); layer.height = Math.round(height*px);
      layer.style.width = width+'px'; layer.style.height = height+'px';
    }
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,layer.width,layer.height);
    ctx.setTransform(px,0,0,px,layer.width/2,layer.height/2);
    ctx.save();
    try {
      ctx.scale(rx/ry,1);
      // A soft point of oblique light outside the letter. Its edges fade
      // before either the text or the backing store can cut it off.
      const margin = (1-(half+5)/rx)*ry;
      const feather = Math.max(1,Math.min(.24*ry,margin*.49));
      const sx = -ry + feather, sy = -.17*ry;
      const sheen = ctx.createRadialGradient(sx,sy,0,sx,sy,feather);
      const hue = paper ? '136,87,38' : '63,190,212';
      sheen.addColorStop(0,'rgba('+hue+',.17)');
      sheen.addColorStop(.52,'rgba('+hue+',.06)');
      sheen.addColorStop(1,'rgba('+hue+',0)');
      ctx.fillStyle = sheen; ctx.beginPath(); ctx.arc(sx,sy,feather,0,TURN); ctx.fill();
      reflections(ctx,ry-3,phase,tilt,paper);
    } finally { ctx.restore(); }
    ctx.clearRect(-half-4,-size*.59-4,half*2+8,size*1.18+8);
    if (word) {
      const {rdY,rs,capY} = st.wv.lay;
      const upper = Math.min(-size*.5,rdY-y-rs*1.25);
      ctx.clearRect(-half-7,upper,2*half+14,-upper);
      ctx.clearRect(-width/2,capY-y-4,width,height);
    }
    for (let q=0; q<holes.length; q+=4) ctx.clearRect(holes[q],holes[q+1],holes[q+2],holes[q+3]);
  }
  return {
    sync(allowed) {
      if (disabled) return;
      try { sync(allowed); }
      catch { hide(); disabled = true; } // The text and existing navigation always stand on their own.
    },
    destroy() { disabled = true; layer?.remove(); layer = ctx = previous = null; }
  };
}

const wordInk = `
.ui[data-star-words] .skey.on, .ui[data-star-words] .hint.line.star {display:none}
.nc-star-words {
  --branch-ink:#fffae9; --branch-light:#ffda84; --branch-shadow:#071125;
  --wire:#e1bf82;--radical:#ffe1ac;
  position:absolute;inset:0;pointer-events:none;color:var(--branch-ink);
  font-family:inherit;letter-spacing:.015em;
}
.nc-star-words[data-ground=paper] {
  --branch-ink:#231919;--branch-light:#8a350e;--branch-shadow:#f3e9d5;
  --wire:#875419;--radical:#784517;
}
.nc-star-words[hidden] {display:none}
.nc-star-words svg {position:absolute;left:0;top:0;pointer-events:none;overflow:hidden}
.nc-star-words path {fill:none;stroke:var(--wire);stroke-opacity:.82;stroke-width:1.15;stroke-linecap:round;stroke-linejoin:round}
.nc-star-words .nc-thread{stroke-width:1.1;stroke-opacity:.76}
.nc-star-words circle{fill:var(--branch-light);stroke:var(--branch-shadow);stroke-width:1.2;paint-order:stroke}
.nc-star-words[data-ground=night] .nc-star-same{
  text-shadow:0 0 9px #f5b45669,0 1px 3px #050917,0 0 10px #050917;
}
.nc-star-words[data-ground=night] .nc-star-sound{color:#e5f2f2}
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
.nc-star-family :is(b,span:last-child) {flex:none;white-space:nowrap}
.nc-star-family:not(.nc-family-aside) span:not(:last-child) {
  min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap
}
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

/* One example in the air above the open letter. The family, reading and
   turn controls share a margin with the actual ink in both light modes. */
.nc-star-words[data-presentation=encounter] .nc-star-word {
  height:56px;gap:1px;line-height:1.15;white-space:nowrap;
}
.nc-star-words[data-presentation=encounter] .nc-star-label {
  letter-spacing:.035em;line-height:1.14;font-weight:500;
}
.nc-star-words[data-presentation=encounter] .nc-star-sound {
  font-weight:500;letter-spacing:.03em;line-height:1.12;
}
.nc-star-words[data-presentation=encounter] .nc-star-word::before {
  background:radial-gradient(ellipse 62% 82%,var(--branch-shadow),color-mix(in srgb,var(--branch-shadow) 75%,transparent) 45%,transparent);
}
.nc-star-words[data-presentation=encounter] .nc-star-family {
  font-size:14px;gap:7px;
}
.nc-star-words[data-presentation=encounter] .nc-star-family b {font-size:24px}
.nc-star-words[data-presentation=encounter] .nc-star-family:lang(ja) {font-size:18px}
.nc-star-words[data-fit=tight] .nc-star-word {height:50px;gap:0}
.nc-star-words[data-fit=tight] .nc-star-label {line-height:1.08}
.nc-star-words[data-fit=tight] .nc-star-sound {line-height:1.08}
.nc-star-words[data-fit=tight] .nc-star-family {gap:4px}
.nc-star-words[data-presentation=encounter] .nc-star-family span:last-child {border:0}
.nc-star-words[data-presentation=encounter] .nc-star-count {
  font-size:14px;font-variant-numeric:tabular-nums;pointer-events:auto;
}
.nc-star-words[data-presentation=encounter] .nc-star-count::before {
  background:radial-gradient(ellipse 72% 57%,var(--branch-shadow),transparent);
}
.nc-star-position::after {
  content:'';display:inline-block;vertical-align:.23em;margin-left:7px;
  width:.32em;height:.32em;transform:rotate(45deg);
  border-right:1px solid var(--branch-light);border-bottom:1px solid var(--branch-light);
}
/* The entire printed count is the native select's 44px hit area. */
.nc-star-pick {
  position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer;
  font-family:inherit;font-size:16px;line-height:1.25;opacity:0;touch-action:manipulation;pointer-events:auto;
}
.nc-star-words .nc-star-count:focus-within {outline:2px solid var(--branch-light);outline-offset:-2px}
.nc-star-words[data-presentation=encounter] button.nc-star-turn {
  font-family:serif;font-size:29px;line-height:1;
}
@media (forced-colors:active){
  .nc-star-words[data-presentation=encounter] .nc-star-count:focus-within {outline-color:Highlight}
  .nc-star-words[data-presentation=encounter] .nc-star-position::after {border-color:ButtonText}
}
@media(hover:hover){.nc-star-words button:enabled:hover .nc-star-label{text-decoration:underline;text-decoration-color:var(--wire);text-underline-offset:3px}}
@media(prefers-reduced-motion:no-preference) {
  .nc-star-words[data-motion=flight] svg {animation:nc-draw-in 320ms ease-out both}
  .nc-star-words[data-motion=flight] .nc-thread{animation:nc-gild 460ms cubic-bezier(.3,.05,.22,1) both}
  /* Arrival draws the path. The word is already an actionable target. */
  @keyframes nc-gild{from{stroke-dasharray:1 1;stroke-dashoffset:-1}to{stroke-dasharray:1 1;stroke-dashoffset:0}}
  @keyframes nc-draw-in {from{opacity:0}to{opacity:1}}
}
`;
