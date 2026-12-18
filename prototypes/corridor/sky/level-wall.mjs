import { gradesFor } from '../modules/learning-level.mjs';

// The full map stays addressable for exact lookup. Both projected maps use
// *the same* local indices, so a touch, a key and a search reach one glyph.
export function projectWall(whole, code, aspect = 1.6) {
  const grades = gradesFor(code);
  if (!grades.length) return whole;

  const source = whole.list || Array.from(whole.chars);
  const list = [], tiers = [], at = new Map();
  const bands = grades.map(() => []);
  for (let i = 0; i < whole.n; i++) {
    const tier = whole.tiers[i];
    const band = grades.indexOf(whole.levels[tier - 1]);
    if (band < 0) continue;
    const ch = source[i];
    at.set(ch, list.length);
    bands[band].push(list.length);
    list.push(ch);
    tiers.push(tier);
  }

  // Plain wall follows the original radical and stroke order. On the colour
  // wall the two grades have distinct sizes, each in dictionary order.
  const n = list.length;
  const ratio = Number.isFinite(aspect) ? Math.min(1.6, Math.max(.25, aspect)) : 1.6;
  const cols = fitColumns(n, ratio, 1, width => Math.ceil(n / width));
  const A = { cols, rows: Math.max(1, Math.ceil(n / cols)) };
  const B = colourGrid(bands, ratio);
  return { n, chars: list.join(''), list, at, tiers, levels: whole.levels, A, B };
}

// Fill the available width without pushing the large entry buttons below
// the phone's lower edge. Include the last partial rows of both grades.
function fitColumns(area, ratio, unit, rowsAt) {
  let width = Math.max(unit, Math.ceil(Math.sqrt(area * ratio) / unit) * unit);
  while (width < ratio * rowsAt(width)) width += unit;
  return width;
}

function colourGrid(bands, ratio) {
  const step = i => i === 0 ? 3 : 2;
  const area = bands.reduce((sum, band, i) => sum + band.length * step(i) ** 2, 0);
  // Width divisible by both tile sizes. Only the last row of either
  // grade can have gaps, and arrow navigation can step over those gaps.
  const cols = fitColumns(area, ratio, 6, width => bands.reduce((height, band, rank) => {
    const size = step(rank);
    return height + Math.ceil(band.length / (width / size)) * size;
  }, 0));
  const x = [], y = [], s = [];
  let rows = 0;
  bands.forEach((band, rank) => {
    const size = step(rank), perRow = cols / size;
    band.forEach((i, j) => {
      x[i] = (j % perRow) * size;
      y[i] = rows + Math.floor(j / perRow) * size;
      s[i] = size;
    });
    rows += Math.ceil(band.length / perRow) * size;
  });
  rows = Math.max(1, rows);
  const cell = new Int32Array(cols * rows).fill(-1);
  for (let i = 0; i < s.length; i++) {
    for (let r = y[i]; r < y[i] + s[i]; r++) {
      const start = r * cols + x[i];
      cell.fill(i, start, start + s[i]);
    }
  }
  return { cols, rows, x, y, s, cell };
}
