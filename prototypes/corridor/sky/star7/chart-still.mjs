// The chart without a renderer. The same verified map serves the first sky and the gate.
import { makeNightIndex } from './night-index.mjs';
import { makeChartShelf, chartAtLevel, chartLandmarks } from './chart-shelf.mjs';
import { learningLevel, levelCode, levelPicker } from '../../modules/learning-level.mjs';
import { nightInk } from './chart-ink.mjs';
import { riverPrint } from './river-print.mjs';

const names = ['人と体', '言葉と心', '手とその働き', '水・火・土・空・色', '草木と生き物', '糸・布・食べ物', '家・道具・武器・道', '数・線・大きさ・しるし'];

// Reuse the existing bidirectional membership checks. This view opens native sheets.
// Its labels use the unambiguous reading of that exact sheet, never a guessed reading
// from the character or a spelling-only alias of a different word.
export function stillIndex(D, stars, host) {
  if (!Array.isArray(D?.kanji) || !Array.isArray(D.words) || !Array.isArray(stars?.realms)
    || !Array.isArray(stars.constellations) || !Array.isArray(stars.stars) || !Array.isArray(stars.wordsOf)
    || !Array.isArray(stars.hide) || stars.stars.length !== D.kanji.length || stars.wordsOf.length !== D.kanji.length) return null;
  const realms = stars.realms.filter(r => Number.isInteger(r?.i) && names[r.i])
    .map(r => ({ i: r.i, mark: r.mark, ja: names[r.i], en: r.name }));
  const cons = stars.constellations.map((c, i) => {
    if (!c || c.i !== i || !c.key) return null;
    const ft = stars.familyTitles?.rows?.[i];
    return { i, key: c.key, label: c.label, nameJa: c.nameJa, gloss: c.gloss,
      realm: c.realm, ft: ft?.key === c.key ? ft : null, members: [] };
  });
  const con = stars.stars.map((row, k) => {
    const ci = row?.[0], ch = D.kanji[k]?.[0];
    if (!Number.isInteger(ci) || !cons[ci] || !ch || !host.hasGlyph(ch)) return -1;
    cons[ci].members.push(k);
    return ci;
  });
  for (const family of cons) family?.members.sort((a, b) =>
    stars.stars[a][1] - stars.stars[b][1] || stars.stars[b][5] - stars.stars[a][5] || a - b);
  const hid = new Set(stars.hide);
  const rdS = D.words.map((row, id) => {
    const key = row?.[0];
    if (hid.has(id) || typeof key !== 'string' || !/^[\p{Script=Han}ぁ-ゖァ-ヶ々ー]+$/u.test(key)) return '';
    const reading = host.reading(key);
    return typeof reading === 'string' && /^[ぁ-ゖァ-ヶー]+$/u.test(reading) ? reading : '';
  });
  const index = makeNightIndex({ D, rdS, star: { ok: true, realms, cons, con, hid, words: stars.wordsOf } });
  return index && chartLandmarks(index, k => D.kanji[k][0]);
}

const sheetInk = `
.nc-still.nc-sheet {
  --nc-sheet-fill: var(--ground); --nc-sheet-field: var(--ground-2);
  --nc-sheet-ink: var(--ink); --nc-sheet-muted: var(--ink);
  --nc-sheet-line: var(--line); --nc-sheet-gold: var(--gold, #c4a065);
  --nc-sheet-now: var(--ink); --nc-focus: var(--ink);
  --nc-hover: var(--ground-2);
  background-image: none;
  color-scheme: normal;
}
@supports (color:color-mix(in srgb, black, white)) {
  .nc-still.nc-sheet {
    --nc-sheet-muted: color-mix(in srgb, var(--ink-2) 65%, var(--ink));
    --nc-hover: color-mix(in srgb, var(--ink) 8%, transparent);
    background-image: radial-gradient(ellipse at 22% -10%, color-mix(in srgb, var(--nc-sheet-gold) 13%, transparent), transparent 52%);
  }
}
.nc-still .nc-head { align-items:center; gap:.5rem; }
.nc-still .nc-find { display:flex; gap:.5rem; }
.nc-still .nc-query { flex:1; min-width:0; }
.nc-still :is(.learning-level,.nc-river-toggle,.nc-river-more) {
  min-height:44px; padding:.3rem .45rem; border:1px solid var(--line); border-radius:2px;
  background:var(--ground-2); color:var(--ink); font:500 max(18px,1rem)/1.25 var(--sans);
}
.nc-still .learning-level { min-width:0; max-width:43%; margin-inline-start:auto; }
.nc-still .nc-river-toggle { border:0; border-bottom:2px solid transparent; background:transparent; }
.nc-still .nc-river-toggle[aria-pressed="true"] { border-bottom-color:var(--nc-sheet-now); }
.nc-still .nc-river-more { width:100%; margin:.5rem 0; }
.nc-still .nc-kana[aria-disabled] { cursor:default; background:transparent; }
.nc-still .nc-kana[aria-disabled] .nc-mini { font-style:italic; }
.nc-still .nc-list h3 { letter-spacing:.04em; }
@media(max-height:27rem) {
  .nc-still .nc-panel { padding:.35rem .65rem; gap:4px; overflow-y:auto; }
  .nc-still .nc-list { min-height:6rem; }
}
.nc-still .nc-query::placeholder { color:var(--nc-sheet-muted); }
.nc-still :focus-visible { outline: 3px solid var(--ink); outline-offset:-3px; }
.nc-still .nc-row { grid-template-columns:fit-content(44%) minmax(0,1fr) auto; }
.nc-still .nc-glyph { min-width:0; word-break:normal; }
.nc-still .nc-members { display:grid; grid-template-columns:repeat(auto-fill,minmax(52px,1fr)); gap:4px; }
.nc-still .nc-members :is(h3,.nc-family-back) { grid-column:1/-1; }
.nc-still .nc-members .nc-row { display:flex; align-items:center; justify-content:center; min-height:52px; }
.nc-still .nc-members .nc-mini { display:none; }
.nc-still .nc-family-back { font:500 18px/1.3 var(--sans); color:var(--ink); }
@media(max-width:22rem){
  .nc-still .nc-row { grid-template-columns:fit-content(41%) minmax(0,1fr); }
}
@media(forced-colors:active){.nc-still.nc-sheet{background:Canvas;color:CanvasText}.nc-still :focus-visible{outline-color:Highlight}}
`;

const homeInk = `
/* This is the surface under Bunki's existing rail and navigation. Keep the
   old field intact beneath it and remove its hit targets from the tab order. */
body.ginga #drift-layer.active[data-still-home] > :not(#lvl):not(#still-sky) {
  display:none!important;
}
#drift-layer[data-still-home] {
  touch-action:auto;
  --observatory-ink:#f2eee3; --observatory-edge:#dcb885; --observatory-faint:#c5d3e2;
  --observatory-base:#060e1c; --observatory-beam:#ffdd9e;
}
#drift-layer[data-still-home] > #lvl {
  --ai:var(--observatory-beam); --world-paper:var(--observatory-base);
  width:54px; z-index:9; opacity:1;
  height:clamp(0px,54vh,min(28rem,calc(100% - 180px - env(safe-area-inset-bottom))));
  --level-focus:var(--observatory-beam);
}
#drift-layer[data-still-home] > #lvl #lvlTrack { left:11px; width:1px; background:var(--observatory-edge); }
#drift-layer[data-still-home] > #lvl #lvlHandle {
  left:5px; width:13px; height:13px; margin-top:-6px;
  background:var(--observatory-beam); border-color:var(--observatory-base);
  box-shadow:0 0 0 2px var(--observatory-base),0 0 0 3px var(--observatory-beam);
}
#drift-layer[data-still-home] > #lvl #lvlLabels {
  left:22px; opacity:1; letter-spacing:0; font:500 13px/1.2 var(--sans);
}
#drift-layer[data-still-home] > #lvl #lvlLabels .lvlab {
  visibility:visible; color:var(--observatory-faint);
}
#drift-layer[data-still-home] > #lvl #lvlLabels .lvlab[data-current] {
  color:var(--observatory-beam); font-weight:750;
}
/* Drift's tooltip counts its own different dictionary. The heading here
   reports the current selection instead, including a changing preview. */
#drift-layer[data-still-home] > #lvl #lvlInfo { display:none; }
#still-sky {
  position:absolute; inset:0; z-index:5; overflow:hidden;
  background:
    radial-gradient(ellipse at 100% 110%,#d09b4333,transparent 47%),
    radial-gradient(ellipse at 0% 70%,#0c375771,transparent 56%),
    radial-gradient(ellipse at 93% 17%,#243d6c88,transparent 52%),
    var(--observatory-base);
}
#still-sky::before {
  content:''; position:absolute; inset:0; pointer-events:none;
  background:
    linear-gradient(149deg,transparent 12%,#679ce31a 25%,transparent 32%,#4a709c28 34%,transparent 51%),
    radial-gradient(circle at 16px 24px,#decba958 0 .7px,transparent 1.2px) 0 0 / 131px 127px,
    radial-gradient(circle at 107px 53px,#dceefa45 0 .6px,transparent 1px) 0 0 / 197px 169px;
}
#still-sky .nc-sheet {
  --nc-sheet-ink:var(--observatory-ink); --nc-sheet-muted:var(--observatory-faint);
  --nc-sheet-gold:var(--observatory-edge); --nc-sheet-now:var(--observatory-beam);
  --nc-sheet-line:#b9d1d73d; --nc-sheet-fill:var(--observatory-base);
  --nc-sheet-field:#07111f99; --nc-hover:#b9d1d716;
  color-scheme:dark; color:var(--nc-sheet-ink);
  position:absolute; display:flex; flex-direction:column; overflow:hidden;
  inset:calc(64px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right))
    calc(86px + env(safe-area-inset-bottom)) calc(64px + env(safe-area-inset-left));
  margin:auto; width:auto; height:auto; max-width:62rem; max-height:none;
  background:transparent; box-shadow:none; border:0;
}
#still-sky .nc-panel {
  padding:3px; width:100%; min-height:0; overflow-y:auto;
  box-sizing:border-box; gap:clamp(.35rem,1.2vh,.9rem); overscroll-behavior:contain;
}
#still-sky .nc-head { flex-wrap:wrap; align-items:center; gap:.35rem; }
#still-sky .nc-head h2 {
  margin:0 auto 0 0; display:flex; flex-wrap:wrap; gap:.45rem; align-items:baseline;
  font:500 clamp(20px,4.5vw,32px)/1.2 var(--serif); color:var(--nc-sheet-ink);
}
#still-sky .nc-level { font:650 16px/1.4 var(--sans); color:var(--nc-sheet-now); }
#still-sky .nc-head button {
  background:transparent; border:0; padding:0 .38rem; margin:0; width:auto;
  font:500 max(16px,1rem)/1.25 var(--sans); color:var(--nc-sheet-gold);
  min-width:44px; min-height:44px; cursor:pointer; border-bottom:0;
}
#still-sky .nc-head .nc-close { padding-inline-end:0; color:var(--nc-sheet-muted); }
#still-sky .nc-find { flex-wrap:wrap; gap:.35rem; align-items:center; }
#still-sky .nc-query {
  color:var(--nc-sheet-ink);
  flex:1 1 8rem; background:none; border:0; border-bottom:1px solid var(--nc-sheet-line);
  padding-inline:0; font-size:max(16px,1rem); box-shadow:none;
}
#still-sky .nc-query::placeholder { color:var(--nc-sheet-muted); }
#still-sky :is(.nc-river-toggle,.nc-river-more,.nc-family-back) { color:var(--nc-sheet-ink); background:transparent; }
#still-sky .nc-river-toggle { padding-inline-end:0; font-weight:500; font-size:max(16px,1rem); }
#still-sky .nc-regions {
  display:grid; grid-template-columns:repeat(8,minmax(44px,1fr));
  height:auto; max-height:none; overflow:visible; touch-action:pan-y pinch-zoom;
  border:0; padding:.4rem 0; margin:.22rem 0;
}
#still-sky .nc-regions button {
  padding:0; min-height:46px; font:500 max(24px,1.45rem)/1.15 var(--serif);
  border-bottom:0; text-decoration:underline; text-underline-offset:.25em;
  text-decoration-color:transparent;
}
@media(max-width:454px){
  #still-sky .nc-regions { grid-template-columns:repeat(4,minmax(44px,1fr)); }
}
@media(max-width:397px) {
  #still-sky .nc-head h2 { font-size:0; gap:0; }
  #still-sky .nc-head :is(.nc-wall,.nc-close) { padding-inline:.25rem; }
}
#still-sky .nc-regions button[aria-pressed=true] { color:var(--nc-sheet-now); text-decoration-color:currentColor; }
#still-sky .nc-list {
  min-height:9.5rem; max-height:none; overflow-anchor:none; scroll-padding-block:9px; touch-action:pan-y pinch-zoom;
  mask-image:linear-gradient(transparent,#000 5px calc(100% - 10px),transparent);
}
#still-sky .nc-landing {
  display:flex; flex-direction:column; align-items:stretch;
  min-width:0; text-align:center;
}
#still-sky .nc-landing:empty { display:none; }
#still-sky .nc-guide {
  grid-column:1/-1; display:flex; flex-direction:column-reverse; justify-content:center; align-items:center;
  gap:clamp(6px,1.5vh,14px); text-align:center; padding:1rem .12rem 2.1rem;
  min-height:clamp(9rem,28vh,20rem); border:0;
}
#still-sky .nc-guide .nc-glyph {
  color:var(--nc-sheet-now); font:500 max(2.4rem,min(16vw,11vh,112px))/1.14 var(--serif);
  text-wrap:balance; max-width:100%; letter-spacing:.035em;
}
#still-sky .nc-guide .nc-mini {
  display:block; font:400 max(19px,1.18rem)/1.36 var(--serif); color:var(--nc-sheet-ink);
  letter-spacing:.18em; text-wrap:balance;
}
#still-sky .nc-list h3 {
  position:static; font:500 max(14px,.875rem)/1.42 var(--sans); color:var(--nc-sheet-muted);
  background:none; letter-spacing:.018em; border:0; padding:.55rem 0; text-wrap:balance;
}
#still-sky .nc-row:not(.nc-guide) { align-items:center; padding:.74rem .15rem; }
#still-sky .nc-entries { padding-bottom:1.6rem; }
#still-sky .nc-row[data-seen=true] .nc-glyph { color:var(--nc-sheet-gold); }
#still-sky .nc-row .nc-tally { color:var(--nc-sheet-muted); }
#still-sky .nc-row .nc-sample {
  display:inline-block; font:500 max(20px,1.12rem)/1.45 var(--serif);
  color:var(--nc-sheet-ink); overflow-wrap:anywhere; max-width:100%; text-wrap:balance;
}
#still-sky .nc-row .nc-shared {
  text-decoration:underline; text-underline-offset:.23em;
  text-decoration-color:var(--nc-sheet-gold); text-decoration-thickness:1.5px;
}
#still-sky .nc-empty { color:var(--nc-sheet-muted); }
#still-sky :is(button,input):focus-visible { outline:3px solid var(--nc-sheet-now); outline-offset:-3px; }
#still-sky button:hover { background-color:var(--nc-hover); }
@media(min-width:760px) {
  #still-sky .nc-entries:not(.nc-members) {
    display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-content:start; column-gap:1.5rem;
  }
  #still-sky :is(h3,.nc-empty,.nc-river-more) { grid-column:1/-1; }
  #still-sky .nc-landing h3 { grid-column:auto; }
}
@media(max-width:22rem) {
  #still-sky .nc-row:not(.nc-guide) { grid-template-columns:fit-content(39%) minmax(0,1fr) auto; }
  #still-sky .nc-row .nc-tally { grid-column:3; max-width:4em; justify-self:end; }
}
@media(max-height:520px) {
  #still-sky .nc-sheet { top:calc(54px + env(safe-area-inset-top)); bottom:calc(64px + env(safe-area-inset-bottom)); }
  #still-sky .nc-head { position:static; }
  #drift-layer[data-still-home] > #lvl { height:calc(100% - 152px - env(safe-area-inset-bottom)); }
}
@media(max-height:650px){
  #still-sky .nc-panel { gap:0; }
  #still-sky .nc-regions { padding:0; }
}
#still-sky .nc-river-print { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; z-index:-1; }
#still-sky .nc-landing .nc-guide {
  min-height:clamp(11rem,35vh,24rem);
}
#still-sky .nc-landing .nc-guide:hover { background:none; }
#still-sky .nc-entries, #still-sky .nc-regions {
  --nc-sheet-ink:#f5ecd8; --nc-sheet-muted:#e7f1f5; --nc-sheet-now:#ffda95;
  --nc-sheet-gold:#eabf87; --nc-sheet-line:#accff746;
  color:var(--nc-sheet-ink); text-shadow:0 1px 3px #001026;
}
#still-sky .nc-regions button { text-shadow:inherit; }
#still-sky .nc-entries .nc-row { text-shadow:inherit; }
#still-sky .nc-members .nc-row .nc-mini { display:none; }
#still-sky .nc-river-print[hidden] { display:none!important; }
#still-sky[data-print]::before {
  display:block; z-index:0;
  background:
    linear-gradient(#071326f3 0%,#08152cf7 calc(var(--print-ceiling) - 13px),#0c1c3400 calc(var(--print-ceiling) + 48px)),
    linear-gradient(90deg,#041122bc,#08162880 38px,#08152700 66px);
}
#still-sky[data-print] { background:linear-gradient(#061327 24%,#0f1f36 57%,#050d1c); }
#drift-layer[data-still-home] #lvl .lvlab { text-shadow:0 1px 3px #030e24,0 0 2px #030e24; }
#still-sky .nc-landing .nc-mini, #still-sky .nc-landing h3 { color:#fff8e7; text-shadow:0 1px 3px #142949,0 0 5px #152441; }
#still-sky[data-print] .nc-sheet { z-index:1; }
#still-sky .nc-survey { text-align:center; font:400 max(14px,.9rem)/1.45 var(--sans); color:#c4d5e8; padding:.45em 0 .85em; }
#still-sky .nc-survey:empty { display:none; }
#still-sky .nc-landing:empty + .nc-regions {
  margin-top:.7rem;
}
#still-sky .nc-landing .nc-guide { padding-block:.8rem max(4.6rem,12vh); }
#still-sky .nc-landing .nc-glyph { font-size:max(2.28rem,min(15vw,10vh,100px)); }
#still-sky .nc-landing:has(.nc-family-back) {
  display:grid; grid-template-columns:minmax(0,auto) minmax(0,1fr); align-items:center;
  column-gap:.5rem;
}
#still-sky .nc-landing .nc-family-back {
  display:flex; justify-self:start; font:500 max(16px,1rem)/1.3 var(--sans); padding:0; min-height:44px;
  color:var(--nc-sheet-now); border:0; white-space:normal;
}
#still-sky .nc-landing .nc-family-back + h3 { text-align:end; overflow-wrap:anywhere; min-width:0; }
#still-sky .nc-guide { min-width:0; }
#still-sky .nc-landing .nc-guide .nc-mini { margin:0; }
#still-sky .nc-landing .nc-guide .nc-mini::after { content:' ›'; font:400 1.1em/1 var(--sans); }
#still-sky .nc-landing .nc-glyph {
  color:#ffe6aa; text-shadow:0 1px #cc9d65,0 2px #765234,0 4px 12px #10233e,0 0 4px #10233e;
}
#still-sky .nc-landing .nc-guide:hover .nc-glyph { color:#fff8dc; }
#still-sky .nc-landing .nc-guide:active .nc-glyph { transform:translateY(1px); }
#still-sky .nc-members .nc-row { justify-content:center; display:flex; min-height:52px; }
#still-sky .nc-entries { width:100%; }
#still-sky .nc-entries .nc-shared { text-decoration-color:#f7bd65; }
#still-sky .nc-entries .nc-mini { min-width:0; }
@media(max-height:610px) {
  #still-sky .nc-landing .nc-guide { min-height:max(9.25rem,28vh); padding-block:.4rem max(3.9rem,10.7vh); }
}
@media(max-height:520px) and (min-width:552px) {
  #still-sky .nc-panel {
    display:grid; grid-template-columns:minmax(190px,35%) minmax(0,1fr);
    grid-template-rows:auto 1fr; gap:.7rem 1.4rem;
  }
  #still-sky .nc-find { align-self:start; }
  #still-sky .nc-head { flex-wrap:wrap; align-self:start; }
  #still-sky .nc-head h2 { flex-basis:100%; }
  #still-sky .nc-list { grid-area:1/2/3; min-height:min(9rem,100%); }
  #still-sky .nc-regions { grid-template-columns:repeat(4,minmax(44px,1fr)); }
  #still-sky[data-print]::before {
    background:linear-gradient(90deg,#071326e8 0 38%,#08152a00 60%),
      linear-gradient(#071326ef 0,#07132600 30%);
  }
}
@media(forced-colors:active){
  #still-sky,#still-sky .nc-sheet { background:Canvas; color:CanvasText; }
  #still-sky[data-print]::before, #still-sky::before, #still-sky .nc-river-print { display:none!important; }
  #still-sky :focus-visible { outline-color:Highlight; }
}
`;

async function source(path) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 12000);
  try {
    const res = await fetch(new URL(path, import.meta.url), { signal: abort.signal });
    if (!res.ok) throw Error('Chart data unavailable');
    return await res.json();
  } finally { clearTimeout(timer); }
}

// Here the native page supplies the reading. A spelling can have a different
// graded reading in the sky. Keep ungraded hits in search and visit history.
export function stillAtLevel(index, level, grade) {
  const band = Number(levelCode(level).slice(1));
  if (!band) return index;
  const subset = chartAtLevel(index, band, wi => {
    const hit = index.word(wi);
    return Number(levelCode(hit && grade?.(hit.text, hit.reading)).slice(1));
  });
  return chartLandmarks(subset, k => subset.character(k)?.text);
}

// Kana have no parent kanji. Their source positions never enter the
// character index, and their frequency is never interpreted as a level.
export function stillKana(sourceRows, host, control = learningLevel) {
  if (!Array.isArray(sourceRows)) return null;
  const rows = [], byId = new Map(), seen = new Set();
  const exactReading = text => {
    try { return host.primaryReading?.(text) === text; }
    catch { return false; }
  };
  const fold = s => s.normalize('NFKC').replace(/[ァ-ヶ]/gu, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  sourceRows.forEach((row, id) => {
    if (!Array.isArray(row)) return;
    const [text, gloss] = row;
    if (typeof text !== 'string' || !/^[ぁ-ゖァ-ヶー]+$/u.test(text) || seen.has(text)) return;
    seen.add(text);
    const available = exactReading(text);
    const grade = available ? levelCode(host.grade?.(text, text)) : '';
    const entry = Object.freeze({ id, text, gloss: typeof gloss === 'string' ? gloss : '',
      folded: fold(text), grade, available });
    rows.push(entry);
    byId.set(id, entry);
  });
  if (!rows.length) return null;
  Object.freeze(rows);
  return {
    get level() { return control.value; },
    browse() {
      const level = control.value;
      return level ? rows.filter(row => row.grade === level) : rows;
    },
    exact: (row, value) => row.folded === fold(value.trim()),
    find(value) {
      const term = fold(value.trim());
      if (!term) return [];
      const exact = [], near = [];
      for (const row of rows) {
        if (row.folded === term) exact.push(row);
        else if (row.folded.startsWith(term) && near.length < 8) near.push(row);
      }
      return exact.concat(near);
    },
    word(id) {
      const row = byId.get(id);
      return row?.available && exactReading(row.text)
        ? { kind: 'word', text: row.text, reading: row.text } : null;
    },
  };
}

export async function showStillChart(host) {
  // The optional river must never delay or disable the regular chart.
  const kana = source('../star6/sky-kana.json').then(data => data?.words).catch(() => null);
  const [D, stars] = await Promise.all([source('../../data/share_alike/sky.json'), source('../star6/sky-stars.json')]);
  if (!host.fresh()) return;
  const index = stillIndex(D, stars, host);
  if (!index || index.regions.length !== names.length) throw Error('Chart index unavailable');
  return presentChart(document, index, host, undefined, kana);
}

export function presentChart(doc, index, host, projected, kana) {
  const root = doc.createElement('div'), style = doc.createElement('style');
  const home = host.home;
  if (home) root.id = 'still-sky';
  style.textContent = nightInk + sheetInk + (home ? homeInk : '');
  root.append(style);
  const control = host.control || learningLevel, tx = (ja, en) => host.ja ? ja : en;
  let level = control.value, unsubscribe, river;
  projected ??= host.grade ? stillAtLevel(index, level, host.grade) : index;
  const picker = host.grade && !home ? levelPicker(tx, retune, control) : null;
  const landing = home && {
    wall: home.wall, exit: home.exit,
    label: () => level || tx('全', 'All'),
    guide(ci, shown) {
      const family = projected.families.get(ci);
      // A single glyph may also be a counter or a bound form. When
      // possible let the reader see what it does in a complete word.
      let single = null;
      for (const k of family?.members || []) {
        const member = projected.character(k);
        for (const wi of member?.words || []) {
          const hit = index.word(wi, k);
          if (hit && hit.text !== shown && hit.text.includes(member.text) && hit.reading === host.reading(hit.text) &&
              (!level || levelCode(host.grade(hit.text, hit.reading)) === level)) {
            if (hit.text !== member.text) return { ...hit, letter:k };
            single ??= { ...hit, letter:k };
          }
        }
      }
      return single;
    },
  };
  const shelf = makeChartShelf(root, { index, ja: host.ja, pages: true, choose,
    browse: () => projected, picker, home: landing });
  const dialog = shelf.dialog;
  dialog.classList.add('nc-still');
  const observer = new MutationObserver(inspect);
  let pending = null, disposed = false, timer, retirePrint;

  let previewing = false;
  function retune(state = control.state) {
    if (disposed || (!home && state.preview)) return;
    if (picker) {
      picker.value = state.mode;
      picker.children[0].textContent = tx('自動', 'Auto') + (state.mode === 'auto' && state.value ? ' · ' + state.value : '');
    }
    const requested = state.preview ? state.level : state.value;
    if (level === requested && previewing === state.preview) return;
    previewing = state.preview;
    if (level !== requested) projected = stillAtLevel(index, requested, host.grade);
    level = requested;
    shelf.refresh(state);
    if ((pending?.kana || pending?.browse) && !pending.seen) {
      if (home) abandon();
      else restore(false);
    }
  }
  function offerKana(rows) {
    if (disposed || !host.current()) return;
    river = stillKana(rows, host, home ? { get value() { return level; } } : control);
    if (river) shelf.offerKana(river);
  }

  // A cold reading can outlive the closed chart. The very next gesture
  // belongs to the learner, even if the home screen itself never changes.
  const gestures = ['pointerdown', 'keydown', 'click'];
  function stopWaiting() {
    clearTimeout(timer);
    for (const type of gestures) doc.removeEventListener(type, interrupt, true);
  }
  function interrupt(event) {
    inspect();
    if (!pending || pending.seen) return;
    if (event.key === 'Escape' || event.key === 'Esc') {
      event.preventDefault();
      event.stopPropagation();
      return restore(false);
    }
    abandon();
  }
  function abandon() {
    if (!home) return dispose();
    stopWaiting();
    pending = null;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    stopWaiting();
    pending = null;
    unsubscribe?.();
    observer.disconnect();
    retirePrint?.();
    shelf.destroy();
    root.remove();
    home?.detached();
  }
  function restore(missed) {
    if (disposed || !pending) return;
    if (!host.current()) return dispose();
    if (doc.getElementById('sheet') || doc.querySelector('dialog[open]')) return abandon();
    const { resume } = pending;
    pending = null;
    stopWaiting();
    if (home && !home.available()) return;
    resume(host.gate());
    if (missed) host.miss(dialog);
  }
  function inspect() {
    if (disposed) return;
    if (!host.current()) return dispose();
    home?.sync();
    const sheet = doc.getElementById('sheet');
    if (!pending) { if (sheet && !home) dispose(); return; }
    if (!pending.seen && doc.querySelector('dialog[open]')) return abandon();
    if (!sheet) { if (pending.seen) restore(false); return; }
    if (pending.seen) return; // a nested page shares this return
    if (sheet.dataset.node !== pending.node) return abandon();
    stopWaiting();
    pending.seen = true;
  }
  function choose(kind, id, resume, route) {
    if (disposed || !host.current()) return dispose();
    if (home && (!home.available() || previewing)) return;
    if (kind === 'family') { index.visit(id); return; }
    const hit = kind === 'kana' ? river?.word(id) : kind === 'word' ? index.word(id,route?.letter) : index.character(id);
    const target = kind === 'kana' ? 'word' : kind;
    const visit = pending = { node: target + ':' + hit?.text, kana: kind === 'kana', browse:route?.browse, seen:false, resume };
    const waiting = () => pending === visit && !visit.seen;
    const current = () => waiting() && host.current() && (!home || home.available()) &&
      !doc.getElementById('sheet') && !doc.querySelector('dialog[open]') &&
      (!visit.kana || (!control.state.preview && river.word(id)?.text === hit.text));
    function fail() {
      if (!waiting()) return;
      inspect();
      if (waiting()) restore(true);
    }
    try {
      if (!hit || hit.kind !== target) return restore(true);
      const opened = host.open(hit, current);
      if (!opened) return restore(true);
      if (typeof opened.then === 'function') opened.then(ok => { if (!ok) fail(); }, fail);
      if (!waiting()) return;
      timer = setTimeout(fail, 3500);
      for (const type of gestures) doc.addEventListener(type, interrupt, true);
      inspect();
    } catch { fail(); }
  }
  dialog.addEventListener('close', () => queueMicrotask(() => {
    if (!dialog.open && !pending) dispose();
  }));
  try {
    (home?.layer || doc.body).append(root);
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-view', 'open'] });
    if (home) observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-poster-open', 'data-lens-open'] });
    shelf.show(0, home ? null : host.gate());
    if (home) {
      try { retirePrint = riverPrint(root,doc); }
      catch { /* The chart also works on hosts that refuse all canvas access. */ }
    }
    if (picker || home) unsubscribe = control.subscribe(retune);
    if (kana?.then) kana.then(offerKana).catch(() => {});
    else if (kana) offerKana(kana);
  } catch (error) { dispose(); throw error; }
  return dispose;
}
