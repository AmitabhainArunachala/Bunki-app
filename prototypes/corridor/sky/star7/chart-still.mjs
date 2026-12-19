// The chart without a renderer. Loaded from the home gate only after the sky gave the screen back.
import { makeNightIndex } from './night-index.mjs';
import { makeChartShelf } from './chart-shelf.mjs';
import { nightInk } from './chart-ink.mjs';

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
  return makeNightIndex({ D, rdS, star: { ok: true, realms, cons, con, hid, words: stars.wordsOf } });
}

const sheetInk = `
.nc-still.nc-sheet {
  --nc-sheet-fill: var(--ground); --nc-sheet-field: var(--ground-2);
  --nc-sheet-ink: var(--ink); --nc-sheet-muted: var(--ink-2);
  --nc-sheet-line: var(--line); --nc-sheet-gold: var(--red);
  --nc-sheet-now: var(--red); --nc-focus: var(--ink); --nc-hover: var(--red-wash);
  background-image: linear-gradient(165deg, var(--red-wash), transparent 35%);
  color-scheme: normal;
}
.nc-still .nc-query::placeholder { color:var(--ink-2); }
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

async function source(path) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 12000);
  try {
    const res = await fetch(new URL(path, import.meta.url), { signal: abort.signal });
    if (!res.ok) throw Error('Chart data unavailable');
    return await res.json();
  } finally { clearTimeout(timer); }
}

export async function showStillChart(host) {
  const [D, stars] = await Promise.all([source('../../data/share_alike/sky.json'), source('../star6/sky-stars.json')]);
  if (!host.fresh()) return;
  const index = stillIndex(D, stars, host);
  if (!index || index.regions.length !== names.length) throw Error('Chart index unavailable');
  return presentChart(document, index, host);
}

export function presentChart(doc, index, host) {
  const root = doc.createElement('div'), style = doc.createElement('style');
  style.textContent = nightInk + sheetInk;
  root.append(style);
  const shelf = makeChartShelf(root, { index, ja: host.ja, pages: true, choose });
  const dialog = shelf.dialog;
  dialog.classList.add('nc-still');
  const observer = new MutationObserver(inspect);
  let pending = null, disposed = false, timer;

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    pending = null;
    observer.disconnect();
    shelf.destroy();
    root.remove();
  }
  function restore(missed) {
    if (disposed || !pending) return;
    if (!host.current() || doc.getElementById('sheet')) return dispose();
    const { resume } = pending;
    pending = null;
    clearTimeout(timer);
    resume(host.gate());
    if (missed) host.miss(dialog);
  }
  function inspect() {
    if (disposed) return;
    if (!host.current()) return dispose();
    const sheet = doc.getElementById('sheet');
    if (!pending) { if (sheet) dispose(); return; }
    if (!sheet) { if (pending.seen) restore(false); return; }
    if (pending.seen) return; // a nested page shares this return
    if (sheet.dataset.node !== pending.node) return dispose();
    clearTimeout(timer);
    pending.seen = true;
  }
  function choose(kind, id, resume) {
    if (disposed || !host.current()) return dispose();
    if (kind === 'family') { index.visit(id); return; }
    const hit = kind === 'word' ? index.word(id) : index.character(id);
    pending = { node: kind + ':' + hit?.text, seen: false, resume };
    try {
      if (!hit || hit.kind !== kind || !host.open(hit)) return restore(true);
      timer = setTimeout(() => restore(true), 3500);
      inspect();
    } catch { restore(true); }
  }
  dialog.addEventListener('close', () => queueMicrotask(() => {
    if (!dialog.open && !pending) dispose();
  }));
  try {
    doc.body.append(root);
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-view'] });
    shelf.show(0, host.gate());
  } catch (error) { dispose(); throw error; }
  return dispose;
}
