// Setting type by hand. Vertical columns, headwords and lines with each reading over its own kanji.
// A card writes <jv t="水面下" r="すい|めん|か" size="92" x="258" y="205" hot="水面"></jv> and this turns it into set type.

import { INK, crispInk } from './ink.mjs';
import { speaks } from './voice.mjs';

// How much height each kana takes in a column, set by eye on the approved page. Anything missing takes .95.
const ADVANCE = {
  い: 0.78, く: 0.86, し: 0.92, に: 0.88, り: 0.92, う: 0.9, こ: 0.82, へ: 0.72, '。': 0.55, '、': 0.5, が: 0.96,
  る: 0.93, で: 0.92, れ: 0.95, か: 0.95, ん: 0.93, ま: 0.95, の: 0.9, を: 0.95, つ: 0.78, っ: 0.62, ゃ: 0.7, ゅ: 0.7,
  ょ: 0.72, ー: 0.95, 出: 0.98,
};
const isKana = (c) => c.codePointAt(0) < 0x3400;
const esc = (s) => s.replace(/&(?!\w+;)/gu, '&amp;').replace(/"/gu, '&quot;');
const readings = (t, r) => {
  const list = (r ?? '').split('|');
  return [...t].map((_, i) => list[i] ?? '');
};
/** What a line is called when it is spoken: the reading on the page, since kanji alone can be read more than one way, as むつ and むっつ. */
export const spoken = (t, r) => {
  if (!r) return t;
  const read = readings(t, r);
  return [...t].map((c, i) => (read[i] === '~' ? '' : read[i] || c)).join('');
};
/** A line speaks when touched. A comma set on its own has nothing to say, so it is no button. */
const heard = (say) => (speaks(say) ? `role="button" tabindex="0" lang="ja" data-say="${esc(say)}"` : 'lang="ja"');
const hotSpan = (t, hot) => {
  const at = hot ? t.indexOf(hot) : -1;
  const from = at < 0 ? -1 : [...t.slice(0, at)].length;
  return (i) => from >= 0 && i >= from && i < from + [...hot].length;
};

// Giant type is set in the crisp cut. Pages spaced by eye keep the cut they were approved in.
const crisp = (sz, w, spacing) => (sz >= 60 && Number(w) >= 800 && spacing !== 'eye' ? ' crisp' : '');

// Giants on newer cards (spacing "ink") are set the way a type cutter sets a title: characters are brought to the same apparent
// size, stood on one axis by their middle, and spaced from the edges that face each other, not from their squares.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const byInk = (t, sz, w, spacing) => spacing === 'ink' && sz >= 60 && Number(w) >= 800 && [...t].every((c) => crispInk(c));

/** The space between two facing edges, as a part of the size. Two narrow edges close up, a wide one or an unequal pair opens. */
export const facing = (a, b) => {
  const [small, large] = [Math.min(a, b), Math.max(a, b)];
  if (large < 0.38) return 0.055;
  if (small > 0.7) return 0.13;
  return large > small * 2 ? 0.075 : 0.095;
};

/** How large each character is drawn so that a word looks even. Kanji are brought together, kana stay a step smaller. */
export function evened(t) {
  const list = [...t].map((c) => ({ c, ink: crispInk(c) }));
  const kanji = list.filter(({ c }) => !isKana(c));
  const mean = kanji.length ? Math.exp(kanji.reduce((n, { ink }) => n + Math.log(ink.area), 0) / kanji.length) : 0;
  return list.map(({ c, ink }) => (isKana(c) ? 0.95 : clamp(Math.sqrt(mean / ink.area), 0.94, 1.08)));
}

function giant({ t, r, sz, hot, w, say, reading, cls, x, y, down }) {
  const lit = hotSpan(t, hot);
  const chars = [...t];
  const read = readings(t, r);
  const scale = evened(t);
  const lead = down || !read.some(Boolean) ? 0 : reading * 1.25;
  const place = [];
  let at = 0;
  let out = '';
  chars.forEach((c, i) => {
    const ink = crispInk(c);
    const s = sz * scale[i];
    if (i) {
      const before = crispInk(chars[i - 1]);
      at += sz * (down ? facing(before.foot * scale[i - 1], ink.top * scale[i]) : facing(before.right * scale[i - 1], ink.left * scale[i]) - 0.01);
    }
    // A flat character such as 一 keeps room around it. Packed by its ink alone, 一日 reads as 百.
    const ownInk = down ? ink.b - ink.t : ink.r - ink.l;
    const room = Math.max(0, 0.62 - ownInk) / 2;
    const long = (ownInk + room * 2) * s;
    const left = down ? sz / 2 - clamp(ink.cx, 0.44, 0.56) * s : at + (room - ink.l) * s;
    const top = down ? at + (room - ink.t) * s : lead + (sz - s) / 2;
    out += `<i${lit(i) ? ' class="h"' : ''} style="left:${left.toFixed(2)}u;top:${top.toFixed(2)}u;width:${s.toFixed(2)}u;font-size:${s.toFixed(2)}u;line-height:${s.toFixed(2)}u">${c}</i>`;
    place.push([at, long]);
    at += long;
  });
  read.forEach((word, i) => {
    if (!word || word === '~') return;
    let [p, long] = place[i];
    for (let j = i + 1; read[j] === '~'; j++) long = place[j][0] + place[j][1] - p;
    if (!down) {
      out += `<i class="rb" style="left:${(p - 20).toFixed(2)}u;top:0;width:${(long + 40).toFixed(2)}u;font-size:${reading}u;line-height:${(reading * 1.15).toFixed(2)}u">${word}</i>`;
      return;
    }
    const s = Math.min(reading, (long + sz * 0.18) / [...word].length);
    [...word].forEach((z, q) => {
      out += `<i class="rb" style="left:${(sz * 1.07).toFixed(2)}u;top:${(p + (long - s * [...word].length) / 2 + q * s).toFixed(2)}u;width:${s.toFixed(2)}u;font-size:${s.toFixed(2)}u;line-height:${s.toFixed(2)}u">${z}</i>`;
    });
  });
  const [wide, high] = down ? [sz, at] : [at, sz + lead];
  return `<div class="v crisp ${cls}" ${heard(say ?? spoken(t, r))} aria-label="${esc(t)}" style="left:${x}u;top:${y}u;width:${wide.toFixed(1)}u;height:${high.toFixed(1)}u;font-weight:${w}">${out}</div>`;
}

export function column({ t, r, size, x = 0, y = 0, hot, w = 600, say, gap = 0.035, rs, cls = '', kana = 0.94, cell, spacing }) {
  const sz = Number(size);
  const read = readings(t, r);
  const lit = hotSpan(t, hot);
  const reading = Number(rs ?? Math.max(12.5, sz * 0.36));
  if (!cell && byInk(t, sz, w, spacing)) return giant({ t, r, sz, hot, w, say, reading, cls, x, y, down: true });
  let top = 0;
  let out = '';
  const place = [];
  let foot = null; // Where the last kana's ink ended, so two kana are never packed closer than the rest.
  [...t].forEach((c, i) => {
    const s = isKana(c) ? sz * Number(kana) : sz;
    const small = 'っゃゅょぁぃぅぇぉッャュョ'.includes(c);
    const point = c === '。' || c === '、';
    const step = cell ? Number(cell) : (isKana(c) ? s * (ADVANCE[c] ?? 0.95) : s) + sz * Number(gap);
    const dx = (sz - s) / 2 + (point ? s * 0.6 : small ? s * 0.1 : 0);
    const dy = (step - s) / 2 - (point ? s * 0.3 : small ? s * 0.06 : 0);
    const ink = spacing === 'eye' || cell ? null : INK[c];
    const air = sz * 0.1;
    if (ink && !point && foot !== null) top += Math.max(0, foot + air - (top + dy + ink[1] * s));
    foot = ink && !point ? top + dy + ink[3] * s : null;
    const turn = 'ー〜（）「」『』…'.includes(c) ? ';writing-mode:vertical-rl' : '';
    out += `<i${lit(i) ? ' class="h"' : ''} style="left:${dx.toFixed(2)}u;top:${(top + dy).toFixed(2)}u;width:${s.toFixed(2)}u;font-size:${s.toFixed(2)}u;line-height:${s.toFixed(2)}u${turn}">${c}</i>`;
    place.push([top, step]);
    top += step;
  });
  read.forEach((word, i) => {
    if (!word || word === '~') return;
    let [p, step] = place[i];
    for (let j = i + 1; read[j] === '~'; j++) step += place[j][1];
    const s = Math.min(reading, (step + sz * 0.18) / [...word].length);
    const h = s * [...word].length;
    [...word].forEach((z, q) => {
      out += `<i class="rb" style="left:${(sz * 1.07).toFixed(2)}u;top:${(p + (step - h) / 2 + q * s).toFixed(2)}u;width:${s.toFixed(2)}u;font-size:${s.toFixed(2)}u;line-height:${s.toFixed(2)}u">${z}</i>`;
    });
  });
  return `<div class="v${crisp(sz, w, spacing)} ${cls}" ${heard(say ?? spoken(t, r))} aria-label="${esc(t)}" style="left:${x}u;top:${y}u;width:${sz}u;height:${top.toFixed(1)}u;font-weight:${w}">${out}</div>`;
}

export function line({ t, r, size, x = 0, y = 0, hot, w = 600, say, rs, cls = '', kana = 0.95, spacing }) {
  const sz = Number(size);
  const read = readings(t, r);
  const lit = hotSpan(t, hot);
  const reading = Number(rs ?? Math.max(14.5, Math.min(sz * 0.36, 26)));
  if (byInk(t, sz, w, spacing)) return giant({ t, r, sz, hot, w, say, reading, cls, x, y, down: false });
  const lead = read.some(Boolean) ? reading * 1.25 : 0;
  // On newer cards x is where the ink starts, so a line and the English under it share one edge without anybody nudging them.
  let left = spacing === 'ink' ? -(crispInk([...t][0])?.l ?? 0) * (isKana([...t][0]) ? sz * Number(kana) : sz) : 0;
  let out = '';
  [...t].forEach((c, i) => {
    const s = isKana(c) ? sz * Number(kana) : sz;
    // Each kana takes the width of its own ink and an even margin, not a full square.
    const ink = spacing === 'eye' ? null : INK[c];
    const side = 0.055;
    const wide = ink ? Math.min(1.02, ink[2] - ink[0] + side * 2) : 1.02;
    const shift = ink && wide < 1.02 ? (ink[0] - side) * s : 0;
    out += `<i${lit(i) ? ' class="h"' : ''} style="left:${(left - shift).toFixed(2)}u;top:${(lead + (sz - s) * 0.6).toFixed(2)}u;width:${s.toFixed(2)}u;font-size:${s.toFixed(2)}u;line-height:${sz}u">${c}</i>`;
    if (read[i] && read[i] !== '~') {
      let span = s;
      for (let j = i + 1; read[j] === '~'; j++) span += sz * 1.02;
      out += `<i class="rb" style="left:${(left - 20).toFixed(2)}u;top:0;width:${(span + 40).toFixed(2)}u;font-size:${reading}u;line-height:${(reading * 1.15).toFixed(2)}u">${read[i]}</i>`;
    }
    left += s * ('、。'.includes(c) ? 0.6 : wide);
  });
  return `<div class="v${crisp(sz, w, spacing)} ${cls}" ${heard(say ?? spoken(t, r))} aria-label="${esc(t)}" style="left:${x}u;top:${y}u;width:${left.toFixed(1)}u;height:${(sz + lead).toFixed(1)}u;font-weight:${w}">${out}</div>`;
}

// Japanese inside an English line: kana sit in full squares and leave holes, so they are set closer and a touch smaller.
const inline = (t) =>
  t.replace(/(<[^>]*>)|([\u3041-\u30ff]+)/gu, (all, tag, kana) => (tag ? tag : `<span class="kana" lang="ja">${kana}</span>`));

export function english({ t, x = 0, y = 0, size = 19, lh, cls = '', style = '', spacing }) {
  return `<p class="p gm ${cls}" style="left:${x}u;top:${y}u;font-size:${size}u;line-height:${lh ?? Math.round(size * 1.2)}u;${style}">${spacing === 'eye' ? t : inline(t)}</p>`;
}

const attributes = (source) =>
  Object.fromEntries([...source.matchAll(/([a-z][a-z-]*)="([^"]*)"/gu)].map(([, k, v]) => [k, v]));
// id and data-… go through to the page, so card.js can find the element and data-rate can set its speed.
const passed = (all) =>
  Object.entries(all)
    .filter(([k]) => k === 'id' || (k.startsWith('data-') && k !== 'data-say'))
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
const pass = (html, all) => html.replace('<div class="v', `<div${passed(all)} class="v`);

/** `spacing: 'eye'` in card.json keeps the squares, for a card that was spaced by hand before this was measured. */
export const setType = (html, spacing) =>
  html
    .replace(/<jv\s([^>]*)><\/jv>/gu, (_, a) => pass(column({ spacing, ...attributes(a) }), attributes(a)))
    .replace(/<jh\s([^>]*)><\/jh>/gu, (_, a) => pass(line({ spacing, ...attributes(a) }), attributes(a)))
    .replace(/<en\s([^>]*)>([\s\S]*?)<\/en>/gu, (_, a, t) => english({ spacing, ...attributes(a), t }));
