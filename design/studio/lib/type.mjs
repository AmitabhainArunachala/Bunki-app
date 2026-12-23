// Setting type by hand. Vertical columns, headwords and lines with each reading over its own kanji.
// A card writes <jv t="水面下" r="すい|めん|か" size="92" x="258" y="205" hot="水面"></jv> and this turns it into set type.

import { INK } from './ink.mjs';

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
const hotSpan = (t, hot) => {
  const at = hot ? t.indexOf(hot) : -1;
  const from = at < 0 ? -1 : [...t.slice(0, at)].length;
  return (i) => from >= 0 && i >= from && i < from + [...hot].length;
};

// Giant type is set in the crisp cut. Pages spaced by eye keep the cut they were approved in.
const crisp = (sz, w, spacing) => (sz >= 60 && Number(w) >= 800 && spacing !== 'eye' ? ' crisp' : '');

export function column({ t, r, size, x = 0, y = 0, hot, w = 600, say, gap = 0.035, rs, cls = '', kana = 0.94, cell, spacing }) {
  const sz = Number(size);
  const read = readings(t, r);
  const lit = hotSpan(t, hot);
  const reading = Number(rs ?? Math.max(12.5, sz * 0.36));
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
  return `<div class="v${crisp(sz, w, spacing)} ${cls}" role="button" tabindex="0" lang="ja" data-say="${esc(say ?? t)}" aria-label="${esc(t)}" style="left:${x}u;top:${y}u;width:${sz}u;height:${top.toFixed(1)}u;font-weight:${w}">${out}</div>`;
}

export function line({ t, r, size, x = 0, y = 0, hot, w = 600, say, rs, cls = '', kana = 0.95, spacing }) {
  const sz = Number(size);
  const read = readings(t, r);
  const lit = hotSpan(t, hot);
  const reading = Number(rs ?? Math.max(14.5, Math.min(sz * 0.36, 26)));
  const lead = read.some(Boolean) ? reading * 1.25 : 0;
  let left = 0;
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
  return `<div class="v${crisp(sz, w, spacing)} ${cls}" role="button" tabindex="0" lang="ja" data-say="${esc(say ?? t)}" aria-label="${esc(t)}" style="left:${x}u;top:${y}u;width:${left.toFixed(1)}u;height:${(sz + lead).toFixed(1)}u;font-weight:${w}">${out}</div>`;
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
