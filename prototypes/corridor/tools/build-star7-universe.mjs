#!/usr/bin/env node
/** Builds sky/star7/universe.json, the data of the sky's seventh engine (sky/star7/sky.js), from files this app already
 * holds. Nothing is fetched and no new source enters the repository.
 *
 *   node prototypes/corridor/tools/build-star7-universe.mjs
 *
 * The universe: Star Sky 6's own stars and families (sky/star6/sky-stars.json: 2,035 kanji in 194 radical families and
 * eight realms; data/share_alike/sky.json for each kanji's meaning and readings), laid out anew for a deep space:
 * each family a cluster with its commonest kanji in the middle, the families of one realm in one sector of the sky,
 * the large families near and the small ones far.
 * The wall: the kanji of the Kanji Kentei as this app lists them (data/share_alike/reference-extra.json, parent forms:
 * levels 10 to 1), in the order of a kanji dictionary, radical and then strokes (data/share_alike/skip.json), once as a
 * plain grid and once with the kanji a learner meets first set larger. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => { const raw = readFileSync(root + rel); return { json: JSON.parse(raw), sha256: createHash('sha256').update(raw).digest('hex'), path: `prototypes/corridor/${rel}` }; };
const six = read('sky/star6/sky-stars.json'), sky = read('data/share_alike/sky.json'), extra = read('data/share_alike/reference-extra.json'), skip = read('data/share_alike/skip.json'), rad214 = read('data/share_alike/radicals214.json');
const round = (v) => Math.round(v * 1000) / 1000;
/* a fixed scatter: the same file from the same sources, every time */
const rnd = (i, n = 1) => { const x = Math.sin(i * 91.7 + n * 47.3) * 43758.5453; return x - Math.floor(x); };

/* ---------------------------------------------------------------- the universe */
const GOLD = Math.PI * (3 - Math.sqrt(5)), STEP = 1.04;
const members = six.json.constellations.map(() => []);
six.json.stars.forEach((row, i) => members[row[0]].push({ i, size: row[5] }));
const fams = six.json.constellations.map((c, ci) => {
  const list = members[ci].sort((a, b) => b.size - a.size || a.i - b.i);   // the largest stars in the middle
  return { ci, list, R: STEP * Math.sqrt(list.length + 0.35) + 1.15,
    pts: list.map((_, k) => [STEP * Math.sqrt(k + 0.35) * Math.cos(k * GOLD), STEP * Math.sqrt(k + 0.35) * Math.sin(k * GOLD)]) };
});
/* the families of a realm keep to that realm's sector; in each sector the large ones stand nearest the middle */
const REALMS = six.json.realms.length, placed = [], ASPECT = 1.5;
for (const f of fams.slice().sort((a, b) => b.list.length - a.list.length)) {
  const realm = six.json.constellations[f.ci].realm, a0 = (realm / REALMS) * 2 * Math.PI, span = (2 * Math.PI) / REALMS;
  let done = false;
  for (let rho = 0; !done && rho < 400; rho += 0.6) for (let k = 0; k < 9 && !done; k += 1) {
    const th = a0 + span * (0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.11), x = ASPECT * rho * Math.cos(th), y = rho * Math.sin(th);
    if (placed.every((p) => Math.hypot(x - p.cx, y - p.cy) >= f.R + p.R + 0.6)) { f.cx = x; f.cy = y; placed.push(f); done = true; }
  }
  if (!done) throw new Error(`no room for family ${f.ci}`);
}
/* depth: a family's tier in Star Sky 6 (1, the great ones, to 4) sets how far it stands; Z is in the units of the layout */
const Z0 = 60;
for (const f of fams) { const t = six.json.constellations[f.ci].tier || 4; f.z = Z0 * (0.62 + 0.52 * t + 0.42 * rnd(f.ci)); f.spread = Math.sqrt(f.z / Z0); }
const kanjiRow = (i) => sky.json.kanji[i];
const stars = [];
for (const f of fams) f.list.forEach((m, k) => {
  const row = kanjiRow(m.i);
  stars[m.i] = [row[0], round(f.cx * f.spread + f.pts[k][0]), round(f.cy * f.spread + f.pts[k][1]), round(f.z + (rnd(m.i, 2) - 0.5) * 2.4), round(0.5 + (m.size - 0.8) * 1.05), f.ci, round(f.cx + f.pts[k][0]), round(f.cy + f.pts[k][1])];
});
const flat = stars.reduce((b, s) => [Math.min(b[0], s[6]), Math.min(b[1], s[7]), Math.max(b[2], s[6]), Math.max(b[3], s[7])], [1e9, 1e9, -1e9, -1e9]);
const families = fams.map((f) => { const c = six.json.constellations[f.ci]; return { rad: c.fig, label: c.label, ja: c.nameJa, en: c.gloss, realm: c.realm, n: f.list.length, R: round(f.R), x: round(f.cx * f.spread), y: round(f.cy * f.spread), z: round(f.z), fx: round(f.cx), fy: round(f.cy) }; });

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
const radicals = {}; for (const [k, v] of Object.entries(rad214.json)) radicals[k] = v.c;

const out = {
  v: 1,
  what: 'The sky\'s seventh engine: Star Sky 6\'s kanji and families laid out for a deep space and for one flat sheet, and a wall of the Kanji Kentei\'s kanji in dictionary order.',
  licence: 'Readings, meanings, radicals and stroke counts derive from KANJIDIC2 (c) the Electronic Dictionary Research and Development Group, CC BY-SA 4.0, by way of the files named in sources; Kentei levels from mimneko/kanji-data (CC0-1.0) by way of reference-extra.json.',
  sources: [six, sky, extra, skip, rad214].map((s) => ({ path: s.path, sha256: s.sha256 })),
  counts: { stars: stars.length, families: families.length, wall: n, cellsB: cells },
  Z0, realms: six.json.realms.map((r) => ({ mark: r.mark, name: r.name })), families, stars, flat: flat.map(round),
  wall: { n, chars: wallChars.join(''), tiers, levels: LEVELS, A: { cols: colsA, rows: rowsA }, B: { cols: colsB, rows: rowsB, x: bx, y: by, s: bs } },
  info,
};
writeFileSync(root + 'sky/star7/universe.json', JSON.stringify(out));
console.log(`universe: ${stars.length} kanji in ${families.length} families · wall: ${n} kanji, plain ${colsA} x ${rowsA}, mixed ${colsB} x ${rowsB} · ${Object.keys(info).length} kanji with a line · ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
console.log('wall by level:', LEVELS.map((l, i) => `${l} ${tiers.filter((t) => t === i + 1).length}`).join(', '));
