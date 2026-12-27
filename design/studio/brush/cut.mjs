#!/usr/bin/env node
/* global Buffer, FontFace, Image, OffscreenCanvas, atob, btoa, console, document, fetch, process, setTimeout */
// Cuts a copybook into single characters and says which character each one is.
//
//   node design/studio/brush/cut.mjs fetch <id>          the pages, one at a time, into raw/ (git leaves it out)
//   node design/studio/brush/cut.mjs cut <id>            finds the grid, cuts, names each square, writes raw/<id>.json
//   node design/studio/brush/cut.mjs sheets <id>         pictures of what was cut, with its name, to check by eye
//   node design/studio/brush/cut.mjs pack <id>           what the repository keeps: sheets/ and index.tsv
//
// Nothing is guessed about where the text starts or which page was scanned twice: every opening is matched against the
// whole text (thousand.tsv), so a repeated page, a preface or a missing page shows itself.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alike, cutOpening, gist, inkOf, piecesOf, strokesOf } from '../lib/copybook.mjs';
import { openBrowser } from '../lib/browser.mjs';
import { COLUMNS } from '../lib/brush.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, 'raw');
const lines = (path) => readFileSync(path, 'utf8').split('\n').filter(Boolean);
export const TEXT = lines(join(HERE, 'thousand.tsv')).slice(1).map((row) => row.split('\t')).map(([n, char, modern]) => ({ n: Number(n), char, modern }));
const books = lines(join(HERE, 'books.jsonl')).map((row) => JSON.parse(row));
const [command, id, ...rest] = process.argv.slice(2);
const book = books.find((b) => b.id === id);
/** Some books change their layout partway: "parts" says from which page, and what changes. */
const layout = (n) => (book.parts ?? []).filter((p) => n >= p.from).reduce((b, p) => ({ ...b, ...p }), book);
const frameName = (n) => String(n).padStart(3, '0');
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** A library lends its scans to everyone, so: one connection, a pause after every page, a long wait when it says so. */
async function fetchPages() {
  const dir = join(RAW, book.pid);
  mkdirSync(dir, { recursive: true });
  for (let n = 1; n <= book.last; n++) {
    const to = join(dir, `${frameName(n)}.jpg`);
    if (existsSync(to)) continue;
    for (let tries = 1; ; tries++) {
      const r = await fetch(`https://dl.ndl.go.jp/api/iiif/${book.pid}/R0000${frameName(n)}/full/full/0/default.jpg`);
      if (r.ok) {
        writeFileSync(`${to}.part`, Buffer.from(await r.arrayBuffer()));
        renameSync(`${to}.part`, to);
        break;
      }
      if (tries === 4) throw new Error(`Page ${n} of ${book.id}: the library answered ${r.status} four times. Try again later.`);
      await wait(60_000);
    }
    await wait(1200);
  }
}

/** A scan as black and white, 1 where there is ink. */
async function readBits(page, path, white) {
  const s = await page.evaluate(
    async ({ src, white }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const g = new OffscreenCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      const packed = new Uint8Array(Math.ceil((img.width * img.height) / 8));
      for (let k = 0; k < img.width * img.height; k++) if (d[k * 4] < 128 !== white) packed[k >> 3] |= 1 << (k & 7);
      let t = '';
      for (let k = 0; k < packed.length; k += 32768) t += String.fromCharCode(...packed.subarray(k, k + 32768));
      return { w: img.width, h: img.height, t: btoa(t) };
    },
    { src: `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`, white: Boolean(white) },
  );
  const packed = Buffer.from(s.t, 'base64');
  const bits = new Uint8Array(s.w * s.h);
  for (let k = 0; k < bits.length; k++) bits[k] = (packed[k >> 3] >> (k & 7)) & 1;
  return { bits, w: s.w, h: s.h };
}

/** What each character of the text looks like in print, to match a page against. */
async function printed(page, chars) {
  const font = readFileSync(join(HERE, '../fonts/shippori-800.woff2')).toString('base64');
  const all = await page.evaluate(
    async ({ font, chars }) => {
      const face = new FontFace('print', `url(data:font/woff2;base64,${font})`);
      document.fonts.add(await face.load());
      const g = new OffscreenCanvas(260, 260).getContext('2d', { willReadFrequently: true });
      return chars.map((c) => {
        g.clearRect(0, 0, 260, 260);
        g.font = '200px print';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(c, 130, 130);
        const d = g.getImageData(0, 0, 260, 260).data;
        let s = '';
        for (let i = 3; i < d.length; i += 4) s += d[i] > 100 ? '1' : '0';
        return s;
      });
    },
    { font, chars },
  );
  return all.map((s) => gist(tight(Uint8Array.from(s, Number), 260, 260)));
}

function tight(bits, w, h) {
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let i = 0; i < bits.length; i++)
    if (bits[i]) {
      const [x, y] = [i % w, Math.floor(i / w)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  if (x1 < x0) return { bits, w, h };
  const [W, H] = [x1 - x0 + 1, y1 - y0 + 1];
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) out.set(bits.subarray((y + y0) * w + x0, (y + y0) * w + x0 + W), y * W);
  return { bits: out, w: W, h: H };
}

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const squeeze = (bits) => {
  const p = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i]) p[i >> 3] |= 1 << (i & 7);
  return Buffer.from(p).toString('base64');
};
export const unpack = ({ w, h, ink }) => {
  const p = Buffer.from(ink, 'base64');
  const bits = new Uint8Array(w * h);
  for (let i = 0; i < bits.length; i++) bits[i] = (p[i >> 3] >> (i & 7)) & 1;
  return { bits, w, h };
};

/** A cut without its loose specks: separate bits smaller than this share of the letter's ink. Never part of a stroke. */
function wiped(r, share) {
  const { bits, w, h } = unpack(r);
  const pieces = piecesOf(bits, w, h);
  const total = pieces.reduce((n, p) => n + p.area, 0);
  const g = strokesOf({ pieces: pieces.filter((p) => p.area >= total * share) });
  return { w: g.w, h: g.h, x: r.x + g.x, y: r.y + g.y, ink: squeeze(g.bits) };
}

const LONGEST = 40; // more squares than any opening has, so that a page can start before the text does

/**
 * Pages follow one another, so the whole book is placed at once: each page goes on from the one before, repeats it (it
 * was scanned twice), jumps (pages are missing), or is not part of the text. The likeliest path through all of them wins.
 */
function followOn(openings) {
  const N = openings[0].scores.length;
  const [REPEAT, JUMP, NOT_TEXT] = [0.12, 0.35, 0.33];
  let before = null;
  const back = [];
  for (const [k, o] of openings.entries()) {
    const n = openings[k - 1]?.glyphs.length ?? 0;
    const now = new Float64Array(N + 1); // the last place is "not part of the text"
    const from = new Int32Array(N + 1).fill(-1);
    const top = before ? before.reduce((b, v, i) => (v > before[b] ? i : b), 0) : 0;
    for (let i = 0; i <= N; i++) {
      const fit = i === N ? NOT_TEXT : o.scores[i];
      if (!before) {
        now[i] = fit - (i < N && i > LONGEST ? JUMP : 0);
        continue;
      }
      let [best, at] = [before[top] - (i === N || top === N ? 0.1 : JUMP), top];
      if (i < N) {
        if (i - n >= 0 && before[i - n] > best) [best, at] = [before[i - n], i - n];
        if (before[i] - REPEAT > best) [best, at] = [before[i] - REPEAT, i];
      } else if (before[N] > best) [best, at] = [before[N], N];
      now[i] = best + fit;
      from[i] = at;
    }
    back.push(from);
    before = now;
  }
  let i = before.reduce((b, v, k) => (v > before[b] ? k : b), 0);
  for (let k = openings.length - 1; k >= 0; k--) {
    const o = openings[k];
    const n = openings[k - 1]?.glyphs.length ?? 0;
    o.at = i === N ? null : i + 1 - LONGEST;
    o.fit = i === N ? 0 : o.scores[i];
    const was = back[k][i];
    o.why = i === N ? 'not part of the text' : was === i ? 'the same page again' : was === i - n || k === 0 ? 'follows' : was === N ? 'first page after something else' : `jumps from ${was + 1 - LONGEST}`;
    i = was;
  }
  // The first line often shares its page with a preface, and the last with a date. Those pages hold too little of the
  // text to stand on their own, so they are let in when the squares that should hold it do look like it.
  const ends = [openings.findIndex((o) => o.at !== null), openings.findLastIndex((o) => o.at !== null)];
  for (const [k, step] of [[ends[0], -1], [ends[1], 1]]) {
    const o = openings[k + step];
    if (!o) continue;
    const at = step < 0 ? openings[k].at - o.glyphs.length : openings[k].at + openings[k].glyphs.length;
    if (at <= -o.glyphs.length || at >= TEXT.length) continue;
    const looks = o.gists.map((g, j) => (g && o.model[at + j] ? Math.max(...o.model[at + j].map((m) => alike(g, m))) : null)).filter((v) => v !== null);
    const mean = looks.reduce((s, v) => s + v, 0) / (looks.length || 1);
    if (looks.length && mean > 0.36) [o.at, o.fit, o.why] = [at, mean, 'shares its page with something else'];
    else o.why += `, though ${looks.length} squares could be (fit ${mean.toFixed(2)})`;
  }
}

async function cut() {
  const browser = await openBrowser();
  const page = await browser.newPage();
  const dir = join(RAW, book.pid);
  const frames = readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort();
  const openings = [];
  for (const f of frames) {
    const n = Number(f.slice(0, 3));
    if (n < (book.first ?? 1) || n > (book.end ?? book.last)) continue;
    const { bits, w, h } = await readBits(page, join(dir, f), book.white);
    const how = layout(n);
    const ink = inkOf(bits, w, h, how);
    openings.push({ n, w, h, ink, how, ...cutOpening(ink, w, h, how) });
  }
  // Hold every opening to the grid its neighbours were found on.
  const first = openings.map((o) => ({ grid: o.grid, from: o.how.from, n: o.n }));
  for (const o of openings) {
    // Covers and blank leaves have no grid to speak of, so they don't count as neighbours.
    const inside = first.filter((f) => f.from === o.how.from && f.n > (book.cover ?? 4) && f.n < book.last - 4);
    const around = inside.sort((a, b) => Math.abs(a.n - o.n) - Math.abs(b.n - o.n)).slice(0, 9).map((f) => f.grid);
    const mid = (pick) => middle(around.map(pick));
    const near = { x: { at: mid((g) => g.x.at), pitch: mid((g) => g.x.pitch), gap: mid((g) => g.x.gap) }, y: o.grid.y.map((_, k) => ({ at: mid((g) => g.y[k].at), pitch: mid((g) => g.y[k].pitch) })) };
    Object.assign(o, cutOpening(o.ink, o.w, o.h, o.how, near));
    delete o.ink;
    const hole = (s) => Math.round(s.box[2] * s.box[3] * 0.00006);
    o.glyphs = o.squares.map((s) => strokesOf(s, { hole: hole(s), thin: 0.3 }));
    // everything in the square, for the few letters where the cleaning took a stroke for a scratch
    o.whole = o.squares.map((s) => strokesOf(s, { hole: hole(s) }));
    o.gists = o.glyphs.map((g) => g && gist(g));
  }
  // Name them: which stretch of the text looks most like this opening?
  const known = existsSync(join(RAW, 'gists.json')) ? JSON.parse(readFileSync(join(RAW, 'gists.json'), 'utf8')) : null;
  const print = await printed(page, TEXT.map((t) => t.char));
  const model = TEXT.map((t, i) => (known?.[t.n] ? [Float64Array.from(known[t.n]), print[i]] : [print[i]]));
  const out = [];
  for (const o of openings) {
    const score = (at) => {
      let [s, k] = [0, 0];
      o.gists.forEach((g, i) => {
        const m = model[at + i];
        if (!g || !m) return;
        s += Math.max(...m.map((x) => alike(g, x)));
        k++;
      });
      return k >= Math.min(4, o.gists.length / 3) ? s / Math.max(k, o.gists.length * 0.6) : -1;
    };
    o.model = model;
    o.scores = [];
    for (let at = 1 - LONGEST; at < TEXT.length; at++) o.scores.push(score(at));
  }
  if (!book.text) followOn(openings);
  // Pages the matching can't place, because leaves are missing or a seal is in the way, are read by eye: "by_eye" gives
  // their characters in reading order, with 〇 for a square that holds none.
  const placeOf = new Map(TEXT.map((t, i) => [t.char, i]));
  for (const o of openings) if (book.by_eye?.[o.n]) [o.read, o.at, o.why] = [[...book.by_eye[o.n]].map((c) => placeOf.get(c) ?? null), 0, `read by eye: ${book.by_eye[o.n]}`];
  for (const o of openings) out.push(`page ${frameName(o.n)}  starts at ${String(o.at ?? null).padStart(4)}  fit ${(o.fit ?? 0).toFixed(2)}  ${o.why ?? ''}`);
  if (rest.includes('--why')) for (const o of openings) console.log(frameName(o.n), 'best on its own:', o.scores.map((s, i) => [s, i + 1 - LONGEST]).sort((x, y) => y[0] - x[0]).slice(0, 2).map(([s, at]) => `${at} (${s.toFixed(2)})`).join(', '), JSON.stringify(o.grid, (k, v) => (typeof v === 'number' ? Math.round(v) : v)));
  let rows = [];
  for (const o of openings)
    o.glyphs.forEach((g, i) => {
      const t = o.at === null ? null : TEXT[o.read ? (o.read[i] ?? -1) : o.at + i];
      if (!g || (!book.text && !t)) return;
      const all = o.whole[i];
      const at = ({ x, y, w, h, bits }) => ({ x: Math.round(x), y: Math.round(y), w, h, ink: squeeze(bits) });
      const more = all.bits.reduce((n, b) => n + b, 0) > g.bits.reduce((n, b) => n + b, 0);
      rows.push({ frame: o.n, square: i, place: t?.n ?? null, char: t?.char ?? null, like: t ? Number(Math.max(...model[t.n - 1].map((m) => alike(o.gists[i], m))).toFixed(3)) : null, ...at(g), ...(more && { all: at(all) }) });
    });
  if (!book.text) {
    // a page scanned twice gives two cuts of one character: keep the one closer to what it should look like
    const best = new Map();
    for (const r of rows) if (!best.has(r.place) || best.get(r.place).like < r.like) best.set(r.place, r);
    rows = [...best.values()].sort((a, b) => a.place - b.place);
  }
  writeFileSync(join(RAW, `${book.id}.json`), JSON.stringify(rows));
  const places = new Set(rows.map((r) => r.place));
  if (rest.includes('--pages')) console.log(out.join('\n'));
  else console.log(out.filter((l) => !l.endsWith('follows')).join('\n'));
  console.log(`${book.id}: ${rows.length} squares, ${places.size} of ${TEXT.length} places. Missing: ${TEXT.filter((t) => !places.has(t.n)).map((t) => t.char).join('')}`);
  await browser.close();
}

/** A hundred to a sheet: the cut, and under it its place in the text, the character it should be, and its modern form. */
async function sheets() {
  const rows = JSON.parse(readFileSync(join(RAW, `${book.id}.json`), 'utf8'));
  const to = rest[0] ?? join(RAW, 'sheets');
  mkdirSync(to, { recursive: true });
  const browser = await openBrowser();
  const page = await browser.newPage();
  const font = readFileSync(join(HERE, '../fonts/shippori-600.woff2')).toString('base64');
  for (let k = 0; k * 100 < rows.length; k++) {
    const tiles = rows.slice(k * 100, k * 100 + 100).map((r) => ({ ...r, modern: TEXT[r.place - 1]?.modern ?? '' }));
    const png = await page.evaluate(
      async ({ tiles, font, title }) => {
        document.fonts.add(await new FontFace('print', `url(data:font/woff2;base64,${font})`).load());
        const [T, L] = [150, 34];
        const c = document.createElement('canvas');
        c.width = 10 * T;
        c.height = 26 + Math.ceil(tiles.length / 10) * (T + L);
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.imageSmoothingQuality = 'high';
        g.fillStyle = '#000';
        g.font = '18px sans-serif';
        g.fillText(title, 6, 19);
        tiles.forEach((t, i) => {
          const [x, y] = [(i % 10) * T, 26 + Math.floor(i / 10) * (T + L)];
          g.strokeStyle = '#bbb';
          g.strokeRect(x, y, T, T + L);
          const p = Uint8Array.from(atob(t.ink), (s) => s.charCodeAt(0));
          const o = new OffscreenCanvas(t.w, t.h);
          const q = o.getContext('2d');
          const d = q.createImageData(t.w, t.h);
          for (let j = 0; j < t.w * t.h; j++) d.data[j * 4 + 3] = ((p[j >> 3] >> (j & 7)) & 1) * 255;
          q.putImageData(d, 0, 0);
          const m = (T - 12) / Math.max(t.w, t.h);
          g.drawImage(o, x + (T - t.w * m) / 2, y + (T - t.h * m) / 2, t.w * m, t.h * m);
          g.fillStyle = '#c00';
          g.font = '26px print';
          g.fillText(`${t.char ?? '?'}${t.modern && t.modern !== t.char ? ` ${t.modern}` : ''}`, x + 60, y + T + 26);
          g.font = '15px sans-serif';
          g.fillText(String(t.place ?? `${t.frame}.${t.square + 1}`), x + 5, y + T + 24);
          g.fillStyle = '#000';
        });
        return c.toDataURL('image/png').split(',')[1];
      },
      { tiles, font, title: `${book.id}  sheet ${k + 1}` },
    );
    writeFileSync(join(to, `${book.id}-${String(k + 1).padStart(2, '0')}.png`), Buffer.from(png, 'base64'));
  }
  await browser.close();
}

/**
 * The cuts as the repository keeps them: fifty to a sheet, every pixel as it was scanned, with a line in index.tsv for
 * each. seen.tsv holds what somebody saw by eye: a broken cut is left out, a small flaw or an unfamiliar shape is marked.
 */
async function pack() {
  const rows = JSON.parse(readFileSync(join(RAW, `${book.id}.json`), 'utf8'));
  const seen = new Map(lines(join(HERE, 'seen.tsv')).slice(1).map((l) => l.split('\t')).filter(([hand]) => hand === book.id).map(([, at, form, char, wipe]) => [at, { form: form || undefined, char, wipe }]));
  const named = book.text ? new Map(lines(join(HERE, book.text)).slice(1).map((l) => l.split('\t')).map(([at, char, modern]) => [at, { char, modern }])) : null;
  const kept = [];
  for (const r of rows) {
    const t = named ? named.get(`${r.frame}.${r.square + 1}`) : TEXT[r.place - 1];
    if (!t) continue;
    const mark = seen.get(named ? `${r.frame}.${r.square + 1}` : String(r.place));
    const form = mark?.form ?? (t.char === t.modern ? 'same' : 'old');
    if (form === 'broken') continue;
    // "+0.01" goes back to everything that was in the square before it drops the specks
    if (mark?.wipe) Object.assign(r, wiped(mark.wipe.startsWith('+') && r.all ? r.all : r, Number(mark.wipe)));
    // where the master didn't write the character the text has, seen.tsv says what he wrote
    const known = form === 'same' || form === 'rough';
    const [char, modern] = mark?.char ? [mark.char, known ? mark.char : t.modern] : [known ? t.modern : t.char, t.modern];
    kept.push({ ...r, char, modern, form });
  }
  const browser = await openBrowser();
  const page = await browser.newPage();
  const to = join(HERE, 'sheets');
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(to)) if (f.startsWith(`${book.id}-`)) rmSync(join(to, f));
  const out = [];
  let bytes = 0;
  for (let k = 0; k * 50 < kept.length; k++) {
    // ten to a row, each row as tall as its tallest
    let [x, y, tall, wide] = [0, 0, 0, 0];
    const cells = kept.slice(k * 50, k * 50 + 50).map((r, i) => {
      if (i && i % 10 === 0) [x, y, tall] = [0, y + tall + 8, 0];
      const cell = { ...r, x, y };
      x += r.w + 8;
      tall = Math.max(tall, r.h);
      wide = Math.max(wide, x);
      return cell;
    });
    const made = await page.evaluate(
      async ({ cells, w, h }) => {
        const c = new OffscreenCanvas(w, h);
        const g = c.getContext('2d');
        const d = g.createImageData(w, h);
        new Uint32Array(d.data.buffer).fill(0xffffffff);
        const px = new Uint32Array(d.data.buffer);
        for (const t of cells) {
          const p = Uint8Array.from(atob(t.ink), (s) => s.charCodeAt(0));
          for (let j = 0; j < t.w * t.h; j++) if ((p[j >> 3] >> (j & 7)) & 1) px[(t.y + Math.floor(j / t.w)) * w + t.x + (j % t.w)] = 0xff000000;
        }
        g.putImageData(d, 0, 0);
        const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer());
        let s = '';
        for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
        return btoa(s);
      },
      { cells, w: wide, h: y + tall },
    );
    const file = Buffer.from(made, 'base64');
    if (!file.subarray(0, 4096).includes('VP8L')) throw new Error('This browser did not save the sheet without loss.');
    bytes += file.length;
    writeFileSync(join(to, `${book.id}-${String(k + 1).padStart(2, '0')}.webp`), file);
    out.push(...cells.map((c) => [book.id, c.char, c.modern, c.form, k + 1, c.x, c.y, c.w, c.h, c.frame, c.square + 1].join('\t')));
  }
  await browser.close();
  const path = join(HERE, 'index.tsv');
  const others = existsSync(path) ? lines(path).slice(1).filter((l) => !l.startsWith(`${book.id}\t`)) : [];
  const order = new Map(books.map((b, i) => [b.id, i]));
  const sorted = [...others, ...out].map((l, i) => [order.get(l.split('\t')[0]), i, l]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , l]) => l);
  writeFileSync(path, `${[COLUMNS.join('\t'), ...sorted].join('\n')}\n`);
  console.log(`${book.id}: ${out.length} characters kept, ${rows.length - out.length} left out, ${(bytes / 1e6).toFixed(1)} MB.`);
}

const run = { fetch: fetchPages, cut, sheets, pack }[command];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!run || !book) console.log(`node design/studio/brush/cut.mjs fetch|cut|sheets|pack <id>\nBooks: ${books.map((b) => b.id).join(', ')}`);
  else await run();
}
