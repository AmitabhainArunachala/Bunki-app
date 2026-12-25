/* global Buffer, FontFace, Image, OffscreenCanvas, btoa, document */
// The brush library: whole copybooks by Japanese masters, cut into single characters. brush/index.tsv says whose each
// one is, where it lies, and whether it has the shape a learner knows. Nothing here redraws a stroke.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HOME, kanjiOf, readLines } from './store.mjs';

export const BRUSH = join(HOME, 'brush');
export const COLUMNS = ['hand', 'char', 'modern', 'form', 'sheet', 'x', 'y', 'w', 'h', 'page', 'square'];
/** What each form means to somebody choosing. */
export const FORMS = {
  same: '',
  rough: 'the right shape with a small flaw from the woodcut, a hair or a white fleck: look at it large before you use it',
  old: 'the old form: not for a word’s own letters, unless the page says so',
  variant: 'a brush variant a learner may not know: not for a word’s own letters',
};

/** A letter may spell the word when its shape is the one a learner knows. A small flaw is for the eye to judge. */
export const spells = (row) => row?.form === 'same' || row?.form === 'rough';

let all;
export function written() {
  const path = join(BRUSH, 'index.tsv');
  all ??= !existsSync(path) ? [] : readFileSync(path, 'utf8').split('\n').slice(1).filter(Boolean).map((line) => {
    const row = Object.fromEntries(line.split('\t').map((v, i) => [COLUMNS[i], v]));
    for (const n of ['sheet', 'x', 'y', 'w', 'h', 'page', 'square']) row[n] = Number(row[n]);
    return row;
  });
  return all;
}

export const sheetOf = (row) => join(BRUSH, 'sheets', `${row.hand}-${String(row.sheet).padStart(2, '0')}.webp`);

/** The brushed versions of one character, the familiar shapes first. */
export function handsFor(c) {
  const order = Object.keys(FORMS);
  return written().filter((r) => r.modern === c || r.char === c).map((r) => ({ ...r, form: r.char === c && r.modern !== c ? 'same' : r.form })).sort((a, b) => order.indexOf(a.form) - order.indexOf(b.form));
}

/** Who can write a whole word in one hand, with every letter in the shape a learner knows. The cleanest hands first. */
export function handsForWord(word) {
  const chars = kanjiOf(word);
  const by = new Map();
  for (const c of chars) for (const r of handsFor(c)) if (spells(r)) by.set(r.hand, new Map([...(by.get(r.hand) ?? []), ...(by.get(r.hand)?.has(c) ? [] : [[c, r]])]));
  const flaws = (h) => [...h.has.values()].filter((r) => r.form === 'rough').length;
  return [...by].map(([hand, has]) => ({ hand, has, whole: has.size === chars.length })).sort((a, b) => b.has.size - a.has.size || flaws(a) - flaws(b));
}

/** How much of a word list can be lettered by masters: in one hand, or by several. */
export function reach(words) {
  const known = new Map();
  for (const r of written()) if (spells(r)) known.set(r.modern, (known.get(r.modern) ?? new Set()).add(r.hand));
  for (const h of readLines(join(HOME, 'library/hands.jsonl'))) if (h.style !== 'typeface') for (const c of Object.keys(h.chars)) if (h.chars[c] !== 'old form') known.set(c, (known.get(c) ?? new Set()).add(h.id));
  const kanji = words.map(kanjiOf).filter((k) => k.length);
  const every = kanji.filter((k) => k.every((c) => known.has(c)));
  const one = every.filter((k) => [...known.get(k[0])].some((h) => k.every((c) => known.get(c).has(h))));
  return { words: kanji.length, lettered: every.length, inOneHand: one.length, characters: known.size };
}

/** Draws in the page: one character from its sheet, as black ink on nothing, with the scan's stair-steps smoothed. */
const drawing = () => {
  const sheets = new Map();
  const load = async (key, src) => {
    if (!sheets.has(key)) {
      const img = new Image();
      img.src = src;
      await img.decode();
      sheets.set(key, img);
    }
    return sheets.get(key);
  };
  return async ({ key, src, x, y, w, h, size }) => {
    const img = await load(key, src);
    const k = size / Math.max(w, h);
    const pad = 6;
    const c = new OffscreenCanvas(Math.round(w * k) + 2 * pad, Math.round(h * k) + 2 * pad);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.filter = `blur(${Math.max(0.6, k * 0.9)}px)`;
    g.drawImage(img, x, y, w, h, pad, pad, w * k, h * k);
    const d = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      const t = Math.min(1, Math.max(0, (170 - d.data[i]) / 85));
      d.data[i + 3] = 255 * t * t * (3 - 2 * t);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 16;
    }
    g.putImageData(d, 0, 0);
    return c;
  };
};

const cellOf = ({ x, y, w, h, ...row }) => ({ x, y, w, h, key: `${row.hand}-${row.sheet}`, src: `data:image/webp;base64,${readFileSync(sheetOf(row)).toString('base64')}` });

/** One character as a cut-out, ready to lay on a picture. Returns how much it was enlarged. */
export async function take(browser, row, to, { size = 850 } = {}) {
  mkdirSync(dirname(to), { recursive: true });
  const page = await browser.newPage();
  const data = await page.evaluate(
    async ({ cell, code }) => {
      const c = await (0, eval)(`(${code})()`)(cell);
      const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.9 })).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(s);
    },
    { cell: { ...cellOf(row), size }, code: drawing.toString() },
  );
  await page.close();
  writeFileSync(to, Buffer.from(data, 'base64'));
  return size / Math.max(row.w, row.h);
}

/** Every master's version of a word on one picture: a row for each hand, a column for each letter. */
export async function compare(browser, chars, names, to) {
  mkdirSync(dirname(to), { recursive: true });
  const hands = [...new Set(chars.flatMap((c) => handsFor(c).map((r) => r.hand)))];
  const rows = hands
    .map((hand) => ({ id: `${hand}  ${names.get(hand) ?? ''}`, cells: chars.map((c) => handsFor(c).find((r) => r.hand === hand)) }))
    .sort((a, b) => b.cells.filter(spells).length - a.cells.filter(spells).length || b.cells.filter((r) => r?.form === 'same').length - a.cells.filter((r) => r?.form === 'same').length)
    .map((r) => ({ ...r, cells: r.cells.map((c) => c && { ...cellOf(c), size: 260, form: c.form, pale: !spells(c) }) }));
  const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
  const font = readFileSync(join(HOME, 'fonts/shippori-600.woff2')).toString('base64');
  const png = await page.evaluate(
    async ({ rows, chars, code, font }) => {
      document.fonts.add(await new FontFace('print', `url(data:font/woff2;base64,${font})`).load());
      const draw = (0, eval)(`(${code})()`);
      const [T, L, G] = [290, 34, 24];
      // two or three hands to a line, so that a long list still fits one look
      const wide = chars.length * T + G;
      const cols = Math.max(1, Math.floor(1900 / wide));
      const c = document.createElement('canvas');
      c.width = cols * wide + G;
      c.height = Math.ceil(rows.length / cols) * (T + L + G) + G;
      const g = c.getContext('2d');
      g.fillStyle = '#f4efe4';
      g.fillRect(0, 0, c.width, c.height);
      for (const [i, r] of rows.entries()) {
        const [x, y] = [G + (i % cols) * wide, G + Math.floor(i / cols) * (T + L + G)];
        g.fillStyle = '#7a1c10';
        g.font = '22px print, sans-serif';
        g.fillText(r.id, x, y + 22);
        for (const [k, cell] of r.cells.entries()) {
          if (!cell) continue;
          const ink = await draw(cell);
          g.globalAlpha = cell.pale ? 0.28 : 1;
          g.drawImage(ink, x + k * T + (T - ink.width) / 2, y + L + (T - ink.height) / 2);
          g.globalAlpha = 1;
          if (cell.form !== 'same') g.fillText(cell.form, x + k * T + 8, y + L + T - 6);
        }
      }
      return c.toDataURL('image/webp', 0.86).split(',')[1];
    },
    { rows, chars, code: drawing.toString(), font },
  );
  await page.close();
  writeFileSync(to, Buffer.from(png, 'base64'));
  return rows.length;
}
