#!/usr/bin/env node
/** Builds sky/star7/wall.json, the data of the wall of kanji in the sky's seventh engine (sky/star7/wall.js), from
 * files this app already holds. Nothing is fetched and no new source enters the repository.
 *
 *   node prototypes/corridor/tools/build-star7-wall.mjs
 *
 * The wall: the kanji of the Kanji Kentei as this app lists them (data/share_alike/reference-extra.json, parent forms:
 * levels 10 to 1), in the order of a kanji dictionary, radical and then strokes (data/share_alike/skip.json), once as a
 * plain grid and once with the kanji a learner meets first set larger. What each kanji says (readings, meaning) comes
 * from data/share_alike/sky.json where the sky has the kanji as a star, and from skip.json for the rest. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => { const raw = readFileSync(root + rel); return { json: JSON.parse(raw), sha256: createHash('sha256').update(raw).digest('hex'), path: `prototypes/corridor/${rel}` }; };
const sky = read('data/share_alike/sky.json'), extra = read('data/share_alike/reference-extra.json'), skip = read('data/share_alike/skip.json');
const round = (v) => Math.round(v * 1000) / 1000;

/* ---------------------------------------------------------------- what each kanji says: [on, kun, meaning] */
const info = {};
for (const row of sky.json.kanji) info[row[0]] = [row[2].slice(0, 3).join(' '), row[3].slice(0, 3).join(' '), row[1]];
const skipOf = new Map(skip.json.entries.map((e) => [e.literal, e]));

/* ---------------------------------------------------------------- the wall */
const LEVELS = ['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級', '準1級', '1級'];   // tiers 1 to 12; 1 to 6 are the six years of primary school
const levelOf = new Map();
for (const [, glyph, level, form] of extra.json.kanken) { if (form !== '親字' || [...glyph].length !== 1) continue; const t = LEVELS.indexOf(level) + 1; if (t > 0 && (!levelOf.has(glyph) || t < levelOf.get(glyph))) levelOf.set(glyph, t); }
const wallChars = [...levelOf.keys()].filter((c) => skipOf.has(c)).sort((a, b) => { const x = skipOf.get(a), y = skipOf.get(b); return x.radical - y.radical || x.strokeCounts[0] - y.strokeCounts[0] || a.codePointAt(0) - b.codePointAt(0); });
for (const c of wallChars) if (!info[c]) { const e = skipOf.get(c); info[c] = [e.readings.on.slice(0, 3).join(' '), e.readings.kun.slice(0, 3).join(' '), e.meanings.slice(0, 3).join(', ')]; }
const tiers = wallChars.map((c) => levelOf.get(c));
const n = wallChars.length, colsA = Math.ceil(Math.sqrt(n * 1.6)), rowsA = Math.ceil(n / colsA);
const sizeOf = (t) => (t <= 6 ? 3 : t <= 10 ? 2 : 1);
const cells = tiers.reduce((s, t) => s + sizeOf(t) ** 2, 0), colsB = Math.ceil(Math.sqrt(cells * 1.6)), rowsMax = Math.ceil(cells / colsB) + 12;
const grid = Array.from({ length: rowsMax }, () => new Uint8Array(colsB));
const free = (r, c, s) => { if (c + s > colsB || r + s > rowsMax) return false; for (let y = r; y < r + s; y += 1) for (let x = c; x < c + s; x += 1) if (grid[y][x]) return false; return true; };
let first = 0; const bx = [], by = [], bs = [];
for (const t of tiers) {
  const s = sizeOf(t);
  while (grid[Math.floor(first / colsB)][first % colsB]) first += 1;
  let p = first; while (!free(Math.floor(p / colsB), p % colsB, s)) { p += 1; if (p >= rowsMax * colsB) throw new Error('the mixed wall is too small'); }
  const r = Math.floor(p / colsB), c = p % colsB; for (let y = r; y < r + s; y += 1) for (let x = c; x < c + s; x += 1) grid[y][x] = 1;
  bx.push(c); by.push(r); bs.push(s);
}
const rowsB = Math.max(...by.map((y, i) => y + bs[i]));

const wallInfo = {}; for (const c of wallChars) wallInfo[c] = info[c];
const out = {
  v: 2,
  what: 'The wall of kanji of the sky\'s seventh engine: the Kanji Kentei\'s kanji in dictionary order, once as a plain grid and once with the kanji a learner meets first set larger.',
  licence: 'Readings, meanings, radicals and stroke counts derive from KANJIDIC2 (c) the Electronic Dictionary Research and Development Group, CC BY-SA 4.0, by way of the files named in sources; Kentei levels from mimneko/kanji-data (CC0-1.0) by way of reference-extra.json.',
  sources: [sky, extra, skip].map((s) => ({ path: s.path, sha256: s.sha256 })),
  counts: { wall: n, cellsB: cells },
  wall: { n, chars: wallChars.join(''), tiers, levels: LEVELS, A: { cols: colsA, rows: rowsA }, B: { cols: colsB, rows: rowsB, x: bx, y: by, s: bs } },
  info: wallInfo,
};
writeFileSync(root + 'sky/star7/wall.json', JSON.stringify(out));
console.log(`wall: ${n} kanji, plain ${colsA} x ${rowsA}, mixed ${colsB} x ${rowsB} · ${Object.keys(wallInfo).length} kanji with a line · ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
console.log('wall by level:', LEVELS.map((l, i) => `${l} ${tiers.filter((t) => t === i + 1).length}`).join(', '));
