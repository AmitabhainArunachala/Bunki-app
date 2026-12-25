/** The colours a voice control takes (the lead's ruling, 2026-11-12, after the print look came into the build).
 *
 * One language of states for every voice control: a control takes its colours from the ground it really stands on, never
 * from a guess about the look (under the print look a night look's bars and cards are pale). Speaking, it is the seal: the
 * look's own red, with a paper-coloured glyph on it; waiting, dimmed; at rest, its own ink, lifted where it would sink. The
 * reds are the look's own tokens (the red of the surface, the page's, the card's, the zen room's), taken in that order,
 * the first that meets the floor against what is really behind: 3:1 at rest and for a seal against its ground, 4.5:1 for
 * a glyph in any active state and for text. Where no token meets a floor the one that comes nearest is used.
 *
 * These lived in modules/ear.mjs until the owner had the 耳 taken off every screen (2026-12-22). */
export const FLOOR = Object.freeze({ rest: 3, active: 4.5, plate: 3, text: 4.5 });
/* What a choice aims at: a little over each floor, because a glyph's thin strokes print a little lighter than its colour
 * (the floors are measured on the pixels, tools/verify-voice-legibility.mjs). */
const AIM = Object.freeze({ rest: 3.4, active: 5.2, plate: 3.3, text: 5 });
let colourProbe = null;
/** [r, g, b, a] (0-255, alpha 0-1) of a computed CSS colour; any form a browser computes (rgb, oklab, color()) is painted
 * once on a 1 px canvas and read back. null when it is not a colour. */
export function rgbaOf(text, doc = globalThis.document) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  if (value === 'transparent') return [0, 0, 0, 0];
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/iu.exec(value);
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
  const h = /^#([0-9a-f]{3,8})$/iu.exec(value);
  if (h) {
    const x = h[1].length <= 4 ? [...h[1]].map((c) => c + c).join('') : h[1];
    return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1];
  }
  if (!doc?.createElement) return null;
  try {
    if (!colourProbe) { const c = doc.createElement('canvas'); c.width = 1; c.height = 1; colourProbe = c.getContext('2d', { willReadFrequently: true }); }
    const ctx = colourProbe;
    ctx.fillStyle = '#010203';
    ctx.fillStyle = value;
    if (ctx.fillStyle === '#010203' && value !== '#010203') return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  } catch { return null; }
}
/** `top` laid over an opaque `bottom`. */
export const over = (top, bottom) => (!top ? bottom : [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1));
const channel = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = (c) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
/** WCAG contrast of two opaque colours. */
export const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
export const cssOf = (c) => `rgb(${c.slice(0, 3).map((v) => Math.round(v)).join(' ')})`;
/** The first candidate that passes, else the one that comes nearest. */
export function pick(candidates, passes, nearness) {
  const list = candidates.filter(Boolean);
  return list.find(passes) || list.slice().sort((a, b) => nearness(b) - nearness(a))[0] || null;
}
/** The colour a CSS custom property holds where `el` stands (scoped tokens included; the computed value has its var()
 * references resolved), or null when it is not set or not a colour. Read only: nothing is added to the page. */
function tokenAt(el, name) {
  const c = rgbaOf(el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(name), el.ownerDocument);
  return c && c[3] > 0 ? c : null;
}
/** What lies behind the centre of `el`, `el` itself left out: the colours of the layers under that point, from the top
 * down to the first opaque one, laid over each other. A surface that draws its own ground (the sky, in WebGL) says
 * what it is with --voice-ground. */
export function groundOf(el) {
  const doc = el.ownerDocument, view = doc.defaultView, r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const inView = x >= 0 && y >= 0 && x < view.innerWidth && y < view.innerHeight;
  const layers = [];
  // out of view, nothing can be asked at its point: its own ancestors are its ground
  const under = inView ? doc.elementsFromPoint(x, y) : (() => { const up = []; for (let at = el.parentElement; at; at = at.parentElement) up.push(at); return up; })();
  for (const node of under) {
    if (node === el || el.contains(node)) continue;
    const own = node.style?.getPropertyValue('--voice-ground').trim();
    if (own) { const c = rgbaOf(own, doc); if (c) { layers.push([c[0], c[1], c[2], 1]); break; } }
    const bg = rgbaOf(view.getComputedStyle(node).backgroundColor, doc);
    if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.99) break; }
  }
  return layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255, 1]);
}
/** The ground of `el` from its own ancestors only (cheap: no point asked of the page). */
export function groundUp(el) {
  const doc = el.ownerDocument, view = doc.defaultView, layers = [];
  for (let at = el.parentElement; at; at = at.parentElement) {
    const bg = rgbaOf(view.getComputedStyle(at).backgroundColor, doc);
    if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.99) break; }
  }
  return layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255, 1]);
}
/** The colours of a voice control where it stands. */
export function toneFor(el) {
  const doc = el.ownerDocument, view = doc.defaultView, root = doc.documentElement;
  const ground = groundOf(el);
  const cs = view.getComputedStyle(el);
  const read = (text) => rgbaOf(text, doc);
  const { fill, line } = plateOf([cs], read);
  const own = [tokenAt(el, '--red'), tokenAt(root, '--red'), tokenAt(el, '--card-red'), tokenAt(el, '--zen-red'), tokenAt(root, '--zen-red')];
  const papers = [tokenAt(root, '--print-white'), tokenAt(root, '--ground-0'), tokenAt(el, '--ground-0'), tokenAt(root, '--ink'), tokenAt(el, '--ink'), tokenAt(root, '--ground')];
  return { ...chooseTone({ ground, plate: over(read(fill), ground), ink: read(cs.color), reds: own, papers }), fill, line };
}
/** A plate as a control's layers draw it, from plain computed styles listed top first (its ::after, its ::before, its own
 * box; null for a layer it does not draw): the fill of the first that is filled, the line colour of the
 * first that has a line. `colour(text)` reads a CSS colour as [r, g, b, a]. */
export function plateOf(layers, colour = rgbaOf) {
  const filled = (text) => { const c = colour(text); return c && c[3] > 0 ? text : null; };
  const fillOf = layers.find((s) => s && filled(s.backgroundColor));
  const lineOf = layers.find((s) => s && parseFloat(s.borderTopWidth) > 0 && filled(s.borderTopColor));
  return { fill: fillOf ? fillOf.backgroundColor : 'transparent', line: lineOf ? lineOf.borderTopColor : null };
}
/** The choice itself, from plain colours ([r, g, b, a]): what lies behind (`ground`), the plate the control stands on at
 * rest (`plate`), its rest ink (`ink`), the look's reds in the order they are preferred, its papers and inks. */
export function chooseTone({ ground, plate, ink, reds: given = [], papers: paperTokens = [] }) {
  const seen = new Set();
  const reds = given.filter((c) => { if (!c || !(c[3] > 0)) return false; const k = c.slice(0, 3).map(Math.round).join(); if (seen.has(k)) return false; seen.add(k); return true; }).map((c) => over(c, ground));
  const papers = paperTokens.filter((c) => c && c[3] > 0).concat([plate]).map((c) => over(c, ground)).sort((a, b) => luminance(b) - luminance(a));
  let restInk = over(ink || [0, 0, 0, 1], plate);
  if (contrast(restInk, plate) < AIM.rest) restInk = pick(papers, (c) => contrast(c, plate) >= AIM.rest, (c) => contrast(c, plate));
  const red = pick(reds, (c) => contrast(c, plate) >= AIM.active, (c) => contrast(c, plate)) || restInk;
  // on the seal: the paper or ink of the look that stands furthest from it (paper on a deep red, ink on a light one)
  const inkOn = (seal) => papers.slice().sort((a, b) => contrast(b, seal) - contrast(a, seal))[0] || restInk;
  const seal = pick(reds, (c) => contrast(c, ground) >= AIM.plate && contrast(inkOn(c), c) >= AIM.active,
    (c) => Math.min(contrast(c, ground) / AIM.plate, contrast(inkOn(c), c) / AIM.active)) || red;
  const sealInk = inkOn(seal);
  // waiting: the rest ink faded toward its ground, never under the rest floor
  let waitInk = restInk;
  for (let t = 0.4; t > 0; t -= 0.05) {
    const c = [0, 1, 2].map((i) => restInk[i] * (1 - t) + plate[i] * t).concat(1);
    if (contrast(c, plate) >= AIM.rest) { waitInk = c; break; }
  }
  const whyInk = contrast(restInk, plate) >= AIM.text ? restInk : pick(papers.concat([restInk]), (c) => contrast(c, plate) >= AIM.text, (c) => contrast(c, plate));
  return { ground, plate, restInk, red, seal, sealInk, waitInk, whyInk };
}
/** The tone as the custom properties the voice controls' styles read. */
export function toneVars(t) {
  return {
    '--vt-ink': cssOf(t.restInk), '--vt-fill': t.fill, '--vt-line': t.line || `color-mix(in oklab, ${cssOf(t.restInk)} 30%, transparent)`,
    '--vt-plate': cssOf(t.plate), '--vt-red': cssOf(t.red), '--vt-seal': cssOf(t.seal), '--vt-seal-ink': cssOf(t.sealInk),
    '--vt-wait': cssOf(t.waitInk), '--vt-wait-opacity': '1', '--vt-why-ink': cssOf(t.whyInk),
  };
}
/** Writes only what differs: a tone applied again with nothing changed touches no attribute. */
export function applyTone(target, t) {
  for (const [name, value] of Object.entries(toneVars(t))) if (target.style.getPropertyValue(name) !== value) target.style.setProperty(name, value);
}
