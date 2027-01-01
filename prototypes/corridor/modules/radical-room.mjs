// One dictionary for both the finder and every detail page. Never attach
// computed membership or journey state to a saved word, review or lesson.
import { createRadicalIndex } from './radical-index.mjs';
import { createStrokeBox } from './stroke-player.mjs';

let roomCached;
export function radicalIndexFor(data) {
  const keys = ['kanji','radInfo','kanjiIndexes','referenceExtra','radicals','partsGraph'].map(k => data?.[k]);
  if (!roomCached || keys.some((v,i) => v !== roomCached.keys[i])) {
    const index = createRadicalIndex(data || {});
    roomCached = { keys, index };
  }
  return roomCached.index;
}

export function radicalDestination(number, from, example) {
  const next = { t:'catalog', id:'classical-radical:' + number, by:'classical-radical', value:number, from };
  if (example) next.radicalExample = example;
  return next;
}

export function byStroke(chars, entries) {
  const result = new Map();
  for (const c of chars) {
    const n = entries[c].strokeCounts[0];
    if (!result.has(n)) result.set(n,[]);
    result.get(n).push(c);
  }
  return result;
}

export function presentGroup(sheet, node, { data, tx, el, go, meaning, saved }) {
  const table = radicalIndexFor(data);
  const group = table.group(node.value);
  if (!group?.complete) return false;
  const { glyph, base, chars } = group;
  const example = table.forKanji(node.radicalExample);
  const parts = byStroke(chars, data.kanjiIndexes.entries);
  const family = el('section','radical-set');
  family.dataset.classicalGroup = String(group.number);
  const head = el('header','radical-set-head');
  const seal = el('h1','radical-set-seal',glyph);
  seal.lang='ja';
  const name = el('div','radical-set-title');
  name.append(el('span','radical-set-kicker',tx('部首でたどる','Dictionary radical')),
    el('div','radical-set-ruby',base || glyph),
    el('p','radical-set-total',tx('全' + chars.length + '字',chars.length + ' kanji')));
  head.append(seal,name);
  if (example?.number === group.number && example.name && example.position && example.name !== base) {
    const step = el('button','radical-set-example');
    step.type='button';
    step.setAttribute('aria-label', tx(example.char+'の位置へ', 'Locate '+example.char+' in the list'));
    step.addEventListener('click',()=>{
      const cell=family.querySelector('[data-origin="true"]');
      if (cell) { cell.scrollIntoView({block:'center',behavior:'instant'}); cell.focus({preventScroll:true}); }
    });
    step.append(el('span','radical-set-example-char',example.char),
      el('span','radical-set-reading',example.name));
    head.append(step);
  }
  family.append(head);
  const nav = el('div','radical-set-controls');
  const jump = el('select','radical-set-jump');
  jump.setAttribute('aria-label',tx('画数へ移動','Jump to stroke count'));
  const option = (label,value) => {
    const opt=el('option','',label);
    opt.value=value;
    jump.append(opt);
  };
  option(tx('画数順','By stroke count'),'');
  const targets = new Map();
  jump.addEventListener('change',() => {
    const target=targets.get(jump.value);
    if (!target) return;
    target.scrollIntoView({block:'center',behavior:'instant'});
    target.focus({preventScroll:true});
    jump.value='';
  });
  const gloss = el('button','radical-set-gloss',tx('意味','Meanings'));
  gloss.type='button';
  function toggle(show) {
    node.radicalMeanings=show;
    family.dataset.meanings=String(show);
    gloss.setAttribute('aria-pressed',String(show));
  }
  toggle(node.radicalMeanings === true);
  gloss.addEventListener('click',()=>toggle(!node.radicalMeanings));
  nav.append(jump,gloss);
  family.append(nav);
  const keptCount = chars.filter(c=>saved?.(c)).length;
  const note = el('p','radical-set-origin',keptCount
    ? tx('保存した字 '+keptCount+'字 · KANJIDIC2',keptCount+' saved · KANJIDIC2')
    : tx('漢字の画数順 · KANJIDIC2','By total strokes · KANJIDIC2'));
  if (keptCount) note.dataset.saved='true';
  family.append(note);
  for (const [count,letters] of parts) {
    const section=el('section','radical-set-row');
    const title=el('h2','radical-set-strokes',tx(count+'画',count+(count===1?' stroke':' strokes')));
    option(title.textContent+' · '+letters.length,String(count));
    const grid=el('div','radical-set-grid');
    for (const c of letters) {
      const cell=el('button','radical-set-cell');
      cell.type='button';
      cell.id='radical-letter-'+c.codePointAt(0).toString(16);
      cell.dataset.radicalLetter=c;
      const sense=meaning(c);
      const glyph=el('span','radical-set-letter',c);
      glyph.lang='ja';
      cell.append(glyph);
      const here=example?.char===c;
      const kept=!!saved?.(c);
      if (here) cell.dataset.origin='true';
      if (kept) cell.dataset.saved='true';
      const cues=[here?tx('元の字','starting character'):'', kept?tx('保存済み','saved'):''];
      cell.setAttribute('aria-label',[c,sense,...cues].filter(Boolean).join(' · '));
      if (sense) cell.append(el('span','radical-set-meaning',sense));
      cell.addEventListener('click',()=>go({t:'kanji',id:c,from:node.from},{invoker:cell}));
      if (!targets.has(String(count))) targets.set(String(count),cell);
      grid.append(cell);
    }
    section.append(title,grid);
    family.append(section);
  }
  sheet.append(family);
  return true;
}

// Only a genuine one-step pop of this exact frame may resume its caller.
// No keys, callbacks, DOM nodes or route handles go into persistable S.stack.
export function createRadicalVisits({ read, index, push, accepts }) {
  const visits = new Map();
  function same(a, b) {
    return a.stack === b.stack && a.room === b.room && a.owner === b.owner &&
      a.lang === b.lang && a.departures === b.departures &&
      a.prefix.every((frame, i) => b.stack[i] === frame);
  }
  function settle(v, returning) {
    if (!visits.delete(v.frame)) return;
    if (returning) {
      try { if (v.origin.resume() !== false) return; } catch { /* retire it */ }
    }
    try { v.origin.discard(); } catch { /* do not strand older visits */ }
  }
  function sync() {
    if (!visits.size) return;
    const now = read();
    for (const v of [...visits.values()].reverse()) {
      const depth = v.base.prefix.length;
      if (!same(v.base, now) || (v.returning
        ? now.stack.length !== depth || now.serial !== v.serial
        : now.stack[depth] !== v.frame)) settle(v, false);
    }
  }
  function openRadical(number, example, origin) {
    if (!origin?.invoker || !['park','resume','discard'].every(k => typeof origin[k] === 'function') ||
        !Number.isInteger(number) || !accepts(origin.invoker)) return false;
    const book = index();
    if (!book?.complete || !book.group(number)?.complete ||
        (example != null && book.forKanji(example)?.number !== number)) return false;
    const base = read();
    base.prefix = base.stack.slice();
    const depth = base.prefix.length;
    const request = radicalDestination(number, base.prefix.at(-1)?.from, example);
    push(request, origin);
    const now = read(), frame = now.stack[depth];
    if (!same(base,now) || now.stack.length !== depth + 1 || frame?.t !== 'catalog' ||
        frame.by !== 'classical-radical' || frame.value !== number ||
        frame.radicalExample !== request.radicalExample || visits.has(frame)) return false;
    const v = {frame, base, origin};
    visits.set(frame, v);
    try { origin.park(); } catch { settle(v,false); }
    return true;
  }
  // Call immediately before pop, after advancing the entry serial. Invoke
  // the returned finisher only after mounting and queuing normal page focus.
  function depart(frame) {
    const v = visits.get(frame);
    if (!v || v.returning) return;
    const now = read();
    if (!same(v.base,now) || now.stack.at(-1) !== frame) { settle(v,false); return; }
    v.returning = true;
    v.serial = now.serial;
    return () => queueMicrotask(() => {
      sync();
      if (visits.get(frame) === v) settle(v, accepts(null));
    });
  }
  /** The record goes to another learner: no visit comes back, and nothing stays as the last one folded it. */
  function discard() {
    foldsByFrame = new WeakMap();
    for (const v of [...visits.values()].reverse()) settle(v, false);
  }
  return {openRadical, depart, sync, discard};
}

const RADICAL_STROKES_URL = new URL('../data/share_alike/radical-strokes.json', import.meta.url).href;
const RADICAL_ALIKES_URL = new URL('../data/original/radical-alikes.json', import.meta.url).href;
const RADICAL_SVG_NS = 'http://www.w3.org/2000/svg';

let radicalRoomData = null;
let radicalRoomLoad = null;
const heroPlayers = new WeakMap();
const heroBound = new WeakSet();
const heroTokens = new WeakMap();
const heroPendingStops = new WeakMap();
const HERO_STROKE_SOURCE = { '爫': '爪', '⺮': '竹', '⺼': '月', '⻊': '足' };
const tileStrokeMaps = new WeakMap();
const tilePageNumbers = new WeakMap();
let foldsByFrame = new WeakMap();

function whenConnected(target, fn) {
  if (target.isConnected !== false) {
    fn();
    return () => {};
  }
  let stopped = false;
  let timer = 0;
  let observer = null;
  const started = Date.now();
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    observer?.disconnect();
  };
  const check = () => {
    if (stopped) return;
    if (target.isConnected !== false) {
      stop();
      fn();
      return;
    }
    if (Date.now() - started > 10000) {
      stop();
      return;
    }
    timer = setTimeout(check, 8);
  };
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    try {
      observer = new MutationObserver(check);
      observer.observe(document.documentElement || document, { childList: true, subtree: true });
    } catch {
      observer = null;
    }
  }
  timer = setTimeout(check, 8);
  return stop;
}

function prepareRadicalAlikes(raw) {
  const source = raw && raw.alikes && typeof raw.alikes === 'object' ? raw.alikes : raw;
  const map = new Map();
  if (source && typeof source === 'object') {
    for (const [key, list] of Object.entries(source)) {
      const from = Number(key);
      if (!Number.isInteger(from) || !Array.isArray(list)) continue;
      const out = [];
      const seen = new Set([from]);
      for (const item of list) {
        const to = Number(item?.number);
        if (!Number.isInteger(to) || seen.has(to)) continue;
        seen.add(to);
        out.push({
          number: to,
          glyph: String(item.glyph || ''),
          hintJa: String(item.hintJa || ''),
          hintEn: String(item.hintEn || ''),
        });
      }
      map.set(from, out);
    }
  }
  return map;
}

export function primeRadicalRoomData(strokesDoc, alikesDoc) {
  const signs = strokesDoc?.signs && typeof strokesDoc.signs === 'object' ? strokesDoc.signs : {};
  const parts = strokesDoc?.parts && typeof strokesDoc.parts === 'object' ? strokesDoc.parts : {};
  radicalRoomData = {
    signs,
    parts,
    alikes: prepareRadicalAlikes(alikesDoc?.alikes || alikesDoc || {}),
  };
  radicalRoomLoad = Promise.resolve(radicalRoomData);
  return radicalRoomData;
}

export function resetRadicalRoomCaches() {
  radicalRoomData = null;
  radicalRoomLoad = null;
  foldsByFrame = new WeakMap();
}

export function radicalRoomDataSync() {
  return radicalRoomData;
}

export function loadRadicalRoomData(fetchImpl) {
  if (radicalRoomData) return Promise.resolve(radicalRoomData);
  if (radicalRoomLoad) return radicalRoomLoad;
  const fetcher = fetchImpl || globalThis.fetch;
  if (typeof fetcher !== 'function') return Promise.resolve(null);
  const readJson = (url) =>
    Promise.resolve()
      .then(() => fetcher(url))
      .then((res) => (res && res.ok !== false ? res.json() : null));
  radicalRoomLoad = Promise.all([readJson(RADICAL_STROKES_URL), readJson(RADICAL_ALIKES_URL)])
    .then(([strokesDoc, alikesDoc]) => {
      if (!strokesDoc?.signs || !alikesDoc) {
        radicalRoomLoad = null;
        return null;
      }
      return primeRadicalRoomData(strokesDoc, alikesDoc);
    })
    .catch(() => {
      radicalRoomLoad = null;
      return null;
    });
  return radicalRoomLoad;
}

function drawRadicalTile(glyphSpan, c, strokeMap) {
  if (!radicalRoomData || glyphSpan.dataset.drawn === '1') return;
  const paths = Array.isArray(strokeMap?.[c]) && strokeMap[c].length ? strokeMap[c] : null;
  if (!paths?.length) return;
  const lit = new Set(radicalRoomData.signs[c]?.[tilePageNumbers.get(glyphSpan)] || []);
  const letter = document.createElement('span');
  letter.className = 'radical-tile-letter';
  letter.lang = 'ja';
  letter.textContent = c;
  const svg = document.createElementNS(RADICAL_SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 109 109');
  svg.setAttribute('class', 'radical-tile-svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (let i = 0; i < paths.length; i += 1) {
    const p = document.createElementNS(RADICAL_SVG_NS, 'path');
    p.setAttribute('d', paths[i]);
    const on = lit.has(i);
    p.setAttribute('class', on ? 'radical-tile-stroke is-radical' : 'radical-tile-stroke');
    p.dataset.lit = on ? '1' : '0';
    p.dataset.strokeIndex = String(i);
    svg.append(p);
  }
  glyphSpan.replaceChildren(letter, svg);
  glyphSpan.dataset.drawn = '1';
}

function walkElements(root, fn) {
  if (!root) return;
  fn(root);
  for (const child of root.children || []) walkElements(child, fn);
}

function paintTilesUnder(root) {
  if (!radicalRoomData) return;
  walkElements(root, (el) => {
    const c = el.dataset?.radicalTile;
    if (c && el.dataset.drawn !== '1') drawRadicalTile(el, c, tileStrokeMaps.get(el));
  });
}

function sheetRootOf(el) {
  let cur = el;
  while (cur) {
    if (cur.classList?.contains?.('radical-page')) return cur;
    cur = cur.parentNode || null;
  }
  return null;
}

export function radicalRoomTileGlyph(glyphSpan, c, node, strokeMap) {
  if (!glyphSpan || !(node?.by === 'classical-radical' || node?.t === 'radical')) return;
  glyphSpan.dataset.radicalTile = c;
  const pageNumber = Number(node.value);
  tilePageNumbers.set(glyphSpan, Number.isInteger(pageNumber) ? pageNumber : null);
  if (strokeMap) tileStrokeMaps.set(glyphSpan, strokeMap);
  if (radicalRoomData) drawRadicalTile(glyphSpan, c, tileStrokeMaps.get(glyphSpan));
}

function mountHeroNow(glyphEl, shown, strokeMap) {
  if (!radicalRoomData) return;
  const atlas = { ...(strokeMap || {}), ...radicalRoomData.parts };
  paintTilesUnder(sheetRootOf(glyphEl) || glyphEl);
  const heroChar =
    Array.isArray(atlas[shown]) && atlas[shown].length
      ? shown
      : HERO_STROKE_SOURCE[shown] || shown;
  if (!Array.isArray(atlas[heroChar]) || !atlas[heroChar].length) return;
  heroPlayers.get(glyphEl)?.destroy();
  const player = createStrokeBox(glyphEl, {
    char: heroChar,
    atlas,
    autoplay: true,
    controls: false,
    showNumbers: false,
    showNumbersWhenReduced: false,
  });
  heroPlayers.set(glyphEl, player);
  glyphEl.dataset.radicalHero = '1';
  if (!heroBound.has(glyphEl)) {
    heroBound.add(glyphEl);
    glyphEl.setAttribute('role', 'button');
    glyphEl.tabIndex = 0;
    glyphEl.addEventListener('click', () => heroPlayers.get(glyphEl)?.replay());
    glyphEl.addEventListener('keydown', (ev) => {
      if (ev?.key === 'Enter' || ev?.key === ' ') {
        ev.preventDefault?.();
        heroPlayers.get(glyphEl)?.replay();
      }
    });
  }
}

export function mountRadicalRoomHero(glyphEl, shown, strokeMap, label = '') {
  if (!glyphEl) return;
  heroPendingStops.get(glyphEl)?.();
  const token = {};
  heroTokens.set(glyphEl, token);
  if (label) glyphEl.setAttribute('aria-label', label);
  const scheduleMount = () => {
    if (heroTokens.get(glyphEl) !== token) return;
    paintTilesUnder(sheetRootOf(glyphEl) || glyphEl);
    heroPendingStops.set(glyphEl, whenConnected(glyphEl, () => mountHeroNow(glyphEl, shown, strokeMap)));
  };
  if (radicalRoomData) {
    scheduleMount();
    return;
  }
  loadRadicalRoomData().then(scheduleMount);
}

export function renderRadicalRoomAlikes(host, node, shown, tx, go, glyphFor, nameFor) {
  if (!host) return;
  const paint = () => {
    const n = Number(node?.value);
    const items = (radicalRoomData?.alikes.get(n) || []).filter((it, i, all) =>
      it.number !== n && (it.glyph || glyphFor?.(it.number)) && all.findIndex((x) => x.number === it.number) === i);
    host.replaceChildren();
    if (!items.length || !radicalRoomData) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    host.dataset.alikesFor = String(n);
    const head = document.createElement('p');
    head.className = 'eyebrow radical-alikes-head';
    head.textContent = tx('似ている部首とのちがい', 'What sets it apart');
    host.append(head);
    for (const it of items) {
      const otherGlyph = it.glyph || glyphFor?.(it.number) || '';
      const hint = tx(it.hintJa || nameFor?.(it.number) || '', it.hintEn || nameFor?.(it.number) || '');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radical-alike';
      btn.dataset.alikeNumber = String(it.number);
      btn.dataset.alikeGlyph = otherGlyph;
      btn.setAttribute('aria-label', [shown, otherGlyph, hint].filter(Boolean).join(' · '));
      const selfEl = document.createElement('span');
      selfEl.className = 'radical-alike-self';
      selfEl.lang = 'ja';
      selfEl.textContent = shown;
      const otherEl = document.createElement('span');
      otherEl.className = 'radical-alike-other';
      otherEl.lang = 'ja';
      otherEl.textContent = otherGlyph;
      const hintEl = document.createElement('span');
      hintEl.className = 'radical-alike-hint';
      hintEl.textContent = hint;
      btn.append(selfEl, otherEl, hintEl);
      btn.addEventListener('click', () => go(radicalDestination(it.number, node.from), { invoker: btn }));
      host.append(btn);
    }
  };
  if (radicalRoomData) {
    paint();
    return;
  }
  host.hidden = true;
  loadRadicalRoomData().then(() => {
    if (radicalRoomData) paint();
  });
}

/** What a learner folded open belongs to this one open page (its frame on the stack) at this level. */
export function renderRadicalRoomFold(sheet, frame, sections, tx, levelOf, wantLevel) {
  if (!foldsByFrame.has(frame)) foldsByFrame.set(frame, []);
  const openSet = (foldsByFrame.get(frame)[wantLevel ?? 0] ||= new Set());
  // The chosen level alone stands open; where the page has none of it, the nearest one, the easier of two.
  let mine = null;
  if (wantLevel != null) {
    const away = (n) => Math.abs(n - wantLevel);
    const levels = sections.flatMap((g) => g.list).map((c) => levelOf(c)).filter((n) => n != null);
    const open = levels.length ? levels.reduce((best, n) => (away(n) - away(best) || best - n) < 0 ? n : best) : null;
    mine = (c) => open === null || levelOf(c) === open;
  }
  const byLevel = mine !== null;
  for (const g of sections) {
    const foldAll = !byLevel && (g.id === 'radical-rest' || g.id === 'radical-inside');
    const ownTiles = [];
    const otherTiles = [];
    for (let i = 0; i < g.tiles.length; i += 1) {
      if (foldAll || (byLevel && !mine(g.list[i]))) otherTiles.push(g.tiles[i]);
      else ownTiles.push(g.tiles[i]);
    }
    const grid = document.createElement('div');
    grid.className = 'cat-grid radical-grid';
    grid.dataset.secGrid = g.id;
    if (ownTiles.length) grid.append(...ownTiles);
    if (otherTiles.length) {
      const details = document.createElement('details');
      details.className = 'radical-level-fold';
      details.dataset.foldFor = g.id;
      details.open = openSet.has(g.id);
      const summary = document.createElement('summary');
      summary.className = 'radical-level-fold-summary';
      summary.dataset.foldCount = String(otherTiles.length);
      summary.textContent = !byLevel
        ? g.id === 'radical-inside'
          ? tx(`中にある漢字を開く · ${otherTiles.length}字`, `Open inside kanji · ${otherTiles.length} kanji`)
          : tx(`ほかの漢字を開く · ${otherTiles.length}字`, `Open less common · ${otherTiles.length} kanji`)
        : tx(`ほかのレベルの漢字 ${otherTiles.length}字`, `Other levels · ${otherTiles.length} kanji`);
      const body = document.createElement('div');
      body.className = 'cat-grid radical-level-fold-grid';
      body.append(...otherTiles);
      details.append(summary, body);
      details.addEventListener('toggle', () => {
        if (details.open) openSet.add(g.id);
        else openSet.delete(g.id);
      });
      grid.append(details);
    }
    sheet.append(g.head, grid);
  }
}
