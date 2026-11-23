// Opening the lens: a layer over the page that shows a character or word from close and gives it back.
// The page calls openLens(); a click on any element marked data-lens="<text>" does the same (attachLens).
// It is silent, reads nothing of the learner's record and writes nothing.
import { createRelief } from './relief.mjs';

const HERE = new URL('.', import.meta.url);
// Painted plates exist for these. `pan` is where the eye starts along a wide painting (-1 left, 1 right).
const PLATES = {
  '組織': { art: 'r5-towers', pan: 0 },
  '織': { art: 'r5-unravel', pan: 0.55 },
  '職': { art: 'r5-avenue', pan: -0.85 },
  '識': { art: 'r5-avenue', pan: -0.1 },
};
// One pigment per meaning part, the same everywhere it appears.
const PIGMENT = { '糸': '#c0392b', '言': '#c98a2b', '耳': '#3f7fb5', '氵': '#2f8a9e', '木': '#4f8a4b', '火': '#d0602a', '日': '#d4a019', '月': '#8f9bb8', '土': '#8a6a45', '金': '#b8962e', '人': '#b05a6a', '口': '#a8743c', '心': '#b23a55', '手': '#9a6b4f', '女': '#b0506f' };

let partData = null;
async function partsFor(text) {
  // Stroke groups are recorded for a first set of characters only. A character without them opens with no tint:
  // a wrong part would be worse than none.
  try { partData = partData || (await import('../sakai/data/universe-families.mjs')).KANJI_BY_CHAR || {}; } catch (e) { partData = {}; }
  const out = {}; let any = false, radical = '';
  for (const ch of Array.from(text)) { const k = partData[ch]; if (k && Array.isArray(k.strokes) && Array.isArray(k.radicalIndices) && k.radicalIndices.length) { out[ch] = { strokes: k.strokes, partIx: k.radicalIndices }; any = true; radical = radical || k.radical || ''; } }
  return { parts: any ? out : null, radical };
}
function ensureCss() { if (document.querySelector('link[data-lens-css]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('lens.css', HERE).href; l.setAttribute('data-lens-css', ''); document.head.append(l); }
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let open = null;
export async function openLens({ text, reading = '', gloss = '', labels = {}, opener = null } = {}) {
  if (!text || open) return null;
  ensureCss();
  const L = { close: 'Back', enter: '入', enterLabel: 'Go inside', block: '版', blockLabel: 'Back to the block', ...labels };
  // a modal dialog: it sits in the browser's top layer, above every floating control, and holds the focus
  const root = document.createElement('dialog'); root.className = 'lens'; root.setAttribute('aria-label', text);
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
  const back = document.createElement('button'); back.type = 'button'; back.className = 'lens-back'; back.setAttribute('aria-label', L.close); back.textContent = '‹';
  const foot = document.createElement('div'); foot.className = 'lens-foot';
  const words = document.createElement('div');
  if (reading) { const r = document.createElement('div'); r.className = 'lens-read'; r.lang = 'ja'; r.textContent = reading; words.append(r); }
  if (gloss) { const g = document.createElement('div'); g.className = 'lens-gloss'; g.textContent = gloss; words.append(g); }
  foot.append(words); root.append(canvas, back, foot); document.body.append(root);
  if (typeof root.showModal === 'function') root.showModal(); else root.setAttribute('open', '');
  document.documentElement.setAttribute('data-lens-open', '');   // the page's floating helpers step aside while the lens is open
  const relief = createRelief(canvas);
  if (!relief) { root.remove(); return null; }
  const family = getComputedStyle(document.body).getPropertyValue('--font-headword').trim() || getComputedStyle(document.body).getPropertyValue('--serif').trim() || 'serif';
  try { await document.fonts.load(`700 200px ${family}`, text); } catch (e) { /* the fallback face still draws */ }
  const { parts, radical } = await partsFor(text);
  relief.setGlyphs(text, { family, parts, pigment: PIGMENT[radical] || '' });
  if (parts && radical) { const p = document.createElement('div'); p.className = 'lens-parts'; const b = document.createElement('b'); b.lang = 'ja'; b.textContent = radical; p.append(b, document.createTextNode(labels.part || 'carries the meaning')); words.append(p); }

  const state = { light: [-0.45, 0.55], pan: 0, mixTo: 0, raf: 0, down: null, alive: true };
  const plate = PLATES[text];
  let enter = null;
  if (plate) {
    Promise.all([loadImage(new URL(`art/${plate.art}.jpg`, HERE).href), loadImage(new URL(`art/${plate.art}.depth.png`, HERE).href)]).then(([a, d]) => {
      if (!state.alive) return; relief.setPlate(a, d); state.pan = plate.pan; relief.setPan(state.pan);
      enter = document.createElement('button'); enter.type = 'button'; enter.className = 'lens-enter'; enter.lang = 'ja';
      const paint = () => { const inside = state.mixTo > 0.5; enter.textContent = inside ? L.block : L.enter; enter.setAttribute('aria-label', inside ? L.blockLabel : L.enterLabel); };
      enter.addEventListener('click', () => { state.mixTo = state.mixTo > 0.5 ? 0 : 1; paint(); kick(); }); paint(); foot.append(enter);
      state.canEnter = true;
    }).catch(() => { /* no plate: the block alone */ });
  }
  const frame = () => {
    state.raf = 0; if (!state.alive) return;
    const m = relief.mix + (state.mixTo - relief.mix) * 0.085; relief.setMix(Math.abs(state.mixTo - m) < 0.004 ? state.mixTo : m);
    relief.setLight(state.light[0], state.light[1]); relief.setPan(state.pan); relief.render();
    root.toggleAttribute('data-inside', relief.mix > 0.5);   // inside the painting its own caption speaks; ours steps back
    const moving = Math.abs(state.mixTo - relief.mix) > 0.003;
    if (moving || (!reduced() && relief.hasPlate && relief.mix > 0.02)) kick();   // the plate breathes; the block is still until touched
  };
  const kick = () => { if (!state.raf && state.alive) state.raf = requestAnimationFrame(frame); };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2;
    if (state.down && relief.mix > 0.5) { state.pan = Math.max(-1, Math.min(1, state.down.pan - (e.clientX - state.down.x) / (r.width * 0.9))); state.light = [x * 0.8, y * 0.5]; }
    else state.light = [x, y];
    kick();
  };
  canvas.addEventListener('pointerdown', (e) => { state.down = { x: e.clientX, y: e.clientY, t: performance.now(), pan: state.pan }; canvas.setPointerCapture?.(e.pointerId); onMove(e); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || state.down) onMove(e); });
  // a short press on the block, without a drag, goes inside it when there is a painting to go into
  const up = (e) => {
    const d = state.down; state.down = null;
    if (d && e && e.type === 'pointerup' && state.canEnter && state.mixTo < 0.5 && Math.abs(e.clientX - d.x) < 8 && Math.abs(e.clientY - d.y) < 8 && performance.now() - d.t < 450 && enter) enter.click();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  const onResize = () => kick(); addEventListener('resize', onResize);
  const close = () => {
    if (!state.alive) return; state.alive = false; root.dataset.closing = ''; removeEventListener('resize', onResize);
    const done = () => { document.documentElement.removeAttribute('data-lens-open'); if (state.raf) cancelAnimationFrame(state.raf); relief.destroy(); if (root.open && typeof root.close === 'function') root.close(); root.remove(); open = null; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); };
    if (reduced()) done(); else setTimeout(done, 240);
  };
  // Escape and Back step out one level: from the painting to the block, from the block to the page
  const stepOut = () => { if (state.mixTo > 0.5 && enter) enter.click(); else close(); };
  root.addEventListener('cancel', (e) => { e.preventDefault(); stepOut(); });
  back.addEventListener('click', stepOut);
  back.focus({ preventScroll: true }); kick();
  open = { close, root, relief, state, enterPlate() { state.mixTo = 1; kick(); } };
  return open;
}

// Open on the text an element is marked with: data-lens, and optionally data-lens-reading and data-lens-gloss.
export function openLensFromElement(el, labels = {}) {
  const text = el && el.getAttribute('data-lens'); if (!text) return null;
  return openLens({ text, reading: el.getAttribute('data-lens-reading') || '', gloss: el.getAttribute('data-lens-gloss') || '', labels, opener: el });
}

// One listener for the whole page: any element marked data-lens opens the lens on its text.
export function attachLens(read) {
  if (attachLens.done) return; attachLens.done = true;
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('[data-lens]') : null; if (!el) return;
    const text = el.getAttribute('data-lens'); if (!text) return;
    e.preventDefault(); const info = (typeof read === 'function' && read(text, el)) || {};
    void openLens({ text, reading: el.getAttribute('data-lens-reading') || info.reading || '', gloss: el.getAttribute('data-lens-gloss') || info.gloss || '', labels: info.labels || {}, opener: el });
  });
}
