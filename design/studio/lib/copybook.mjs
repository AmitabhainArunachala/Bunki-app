// Cutting a whole copybook: find the ink, find the grid it was written on, and give each square its own strokes back.
// Pure functions over black-and-white pictures, so they can be tested without a browser. Nothing here draws a stroke:
// a stroke is kept as it was scanned, or left out as dust.

/** Joined-up ink, as runs of pixels. bits: 1 where there is ink. Returns the pieces with their size, box and runs. */
export function piecesOf(bits, w, h) {
  const rx0 = [];
  const rx1 = [];
  const ry = [];
  const parent = [];
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  let before = 0;
  let beforeEnd = 0;
  for (let y = 0; y < h; y++) {
    const start = rx0.length;
    for (let x = 0, at = y * w; x < w; x++) {
      if (!bits[at + x]) continue;
      const x0 = x;
      while (x < w && bits[at + x]) x++;
      parent.push(rx0.length);
      rx0.push(x0);
      rx1.push(x - 1);
      ry.push(y);
    }
    // join runs that touch the row above, corners included
    for (let i = start, j = before; i < rx0.length && j < beforeEnd; ) {
      if (rx1[j] + 1 < rx0[i]) j++;
      else if (rx1[i] + 1 < rx0[j]) i++;
      else {
        const [a, b] = [root(i), root(j)];
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
        if (rx1[i] < rx1[j]) i++;
        else j++;
      }
    }
    before = start;
    beforeEnd = rx0.length;
  }
  const byRoot = new Map();
  for (let i = 0; i < rx0.length; i++) {
    const r = root(i);
    let p = byRoot.get(r);
    if (!p) byRoot.set(r, (p = { area: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0, runs: [] }));
    const n = rx1[i] - rx0[i] + 1;
    p.area += n;
    p.sx += ((rx0[i] + rx1[i]) / 2) * n;
    p.sy += ry[i] * n;
    p.x0 = Math.min(p.x0, rx0[i]);
    p.x1 = Math.max(p.x1, rx1[i]);
    p.y0 = Math.min(p.y0, ry[i]);
    p.y1 = ry[i];
    p.runs.push(ry[i], rx0[i], rx1[i]);
  }
  return [...byRoot.values()].map((p) => ({ ...p, cx: p.sx / p.area, cy: p.sy / p.area }));
}

/**
 * Follows every thin upright line down the page, one row at a time. A line is no wider than the pen that ruled it, and it
 * hardly moves from row to row, so whatever touches it from the side doesn't come along.
 */
function tracesOf(src, w, h, thick) {
  const done = [];
  let open = [];
  for (let y = 0, at = 0; y < h; y++, at += w) {
    const next = [];
    let k = 0;
    for (let x = 0; x < w; x++) {
      if (!src[at + x]) continue;
      const x0 = x;
      while (x < w && src[at + x]) x++;
      if (x - x0 > thick) continue;
      const mid = (x0 + x - 1) / 2;
      while (k < open.length && open[k].mid < mid - 3) k++;
      let on = null; // the line it carries on: the longest of those it lies under
      for (let j = k; j < open.length && open[j].mid <= mid + 3; j++) if (!open[j].taken && (!on || open[j].y1 - open[j].y0 > on.y1 - on.y0)) on = open[j];
      const t = on ?? { runs: [], area: 0, sx: 0, sy: 0, x0, x1: x - 1, y0: y };
      t.taken = true;
      t.runs.push(y, x0, x - 1);
      t.area += x - x0;
      t.sx += mid * (x - x0);
      t.sy += y * (x - x0);
      t.x0 = Math.min(t.x0, x0);
      t.x1 = Math.max(t.x1, x - 1);
      t.y1 = y;
      next.push({ t, mid });
    }
    // another line crossing it, or a letter's stroke, hides it for a few rows
    const hidden = open.filter((o) => !o.taken && y - o.y1 <= thick * 1.5);
    for (const o of open) if (!o.taken && y - o.y1 > thick * 1.5) done.push(o);
    open = next.map(({ t, mid }) => Object.assign(t, { mid, taken: false }));
    if (hidden.length) open = open.concat(hidden).sort((a, b) => a.mid - b.mid);
  }
  return [...done, ...open].map((t) => ({ ...t, cx: t.sx / t.area, cy: t.sy / t.area }));
}

/** Takes the ruled lines of a page out of the ink: thin, and far longer than a stroke. What crosses them stays. */
export function withoutRules(bits, w, h, { thick, tall, wide }, found = []) {
  const out = bits.slice();
  const lift = (src, W, H, long, clear) => {
    const bits = tracesOf(src, W, H, thick);
    // A ruled line is true to the page. A brushed one climbs as it goes, which is how a long thin stroke is told from it.
    const aims = [];
    for (const p of bits) {
      if (p.y1 - p.y0 < long || p.area / (p.y1 - p.y0 + 1) > thick) continue;
      let [yy, xy] = [0, 0];
      for (let i = 0; i < p.runs.length; i += 3) {
        const [dy, x, n] = [p.runs[i] - p.cy, (p.runs[i + 1] + p.runs[i + 2]) / 2 - p.cx, p.runs[i + 2] - p.runs[i + 1] + 1];
        yy += dy * dy * n;
        xy += dy * x * n;
      }
      if (Math.abs(xy / yy) < 0.05) aims.push({ ...p, of: p, lean: xy / yy, wide: p.area / (p.y1 - p.y0 + 1) });
    }
    const rules = new Set(aims.map((a) => a.of));
    // A letter that crosses a line breaks it into short lengths. They lie exactly where the long ones point.
    found.push(aims.map((a) => ({ ...a, reach: long * 1.5 })));
    for (const p of bits) {
      const own = rules.has(p) && p.area / (p.y1 - p.y0 + 1);
      const near = own ? [] : aims.filter((a) => Math.min(Math.abs(p.y0 - a.y1), Math.abs(p.y1 - a.y0)) < long * 1.5);
      if (!own && !near.length) continue;
      // where the line is much wider than itself, a stroke is lying on it, and the stroke stays
      const isRule = (y, x0, x1) => {
        const n = x1 - x0 + 1;
        return own ? n <= own * 2 + 2 : near.some((a) => n < a.wide * 1.8 + 1 && Math.abs(a.cx + a.lean * (y - a.cy) - (x0 + x1) / 2) < a.wide * 0.8 + 3);
      };
      let from = 0;
      for (let i = 0; i <= p.runs.length; i += 3) {
        if (i < p.runs.length && isRule(p.runs[i], p.runs[i + 1], p.runs[i + 2])) continue;
        if (own || (i - from) / 3 > thick * 0.7) for (let j = from; j < i; j += 3) clear(p.runs[j], p.runs[j + 1], p.runs[j + 2]);
        from = i + 3;
      }
    }
  };
  lift(bits, w, h, tall, (y, a, b) => out.fill(0, y * w + a, y * w + b + 1));
  const turned = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bits[y * w + x]) turned[x * h + y] = 1;
  lift(turned, h, w, wide, (x, a, b) => {
    for (let y = a; y <= b; y++) out[y * w + x] = 0;
  });
  return out;
}

/** Where a row of evenly spaced squares sits along one side: groups of `count`, `gap` apart, each square `pitch` wide. */
export function lattice(mass, { groups, count, pitch, gap = [0, 0], step = 1, near }) {
  const sum = new Float64Array(mass.length + 1);
  for (let i = 0; i < mass.length; i++) sum[i + 1] = sum[i] + mass[i];
  const between = (a, b) => sum[Math.min(mass.length, Math.max(0, Math.round(b)))] - sum[Math.min(mass.length, Math.max(0, Math.round(a)))];
  let best = { score: -Infinity };
  for (let p = pitch[0]; p <= pitch[1]; p += Math.max(0.5, step / 2))
    for (let g = gap[0]; g <= gap[1]; g += step)
      for (let x = -p * 0.2; x + groups * count * p + (groups - 1) * g <= mass.length + p * 0.2; x += step) {
        if (near !== undefined && Math.abs(x - near) > p * 0.22) continue;
        let score = 0;
        for (let k = 0; k < groups; k++) {
          const left = x + k * (count * p + g);
          score += between(left, left + count * p); // the ink the squares hold
          for (let c = 0; c <= count; c++) score -= 1.6 * between(left + c * p - p * 0.09, left + c * p + p * 0.09); // and the ink on their edges
        }
        if (score > best.score) best = { score, at: x, pitch: p, gap: g };
      }
  return best;
}

const squareOf = (book, w, h) => [w * book.pitch[0], h * book.pitch[1]]; // about how big one square is
const rowsOf = (book, side) => (book.rows[side] ?? book.rows); // a page can hold more to a column than the one facing it: [left, right]

/** The strokes on an opening, without its rules, frame, folds and dust. */
export function inkOf(bits, w, h, book) {
  const [pw, ph] = squareOf(book, w, h);
  let clean = bits;
  const found = [];
  if (book.rules) {
    // the frame first, which is thicker than the lines between columns but runs the whole page
    clean = withoutRules(clean, w, h, { thick: Math.round(pw * book.rules * 2), tall: ph * 2, wide: pw * 1.6 }, found);
    clean = withoutRules(clean, w, h, { thick: Math.round(pw * book.rules), tall: ph * (book.upright ?? 0.45), wide: pw * 0.6 }, found);
  }
  // A frame, a fold or the edge of the page is far longer than a character. Dust is far smaller than a dot.
  const dust = pw * ph * (book.dust ?? 0.0006);
  const small = (p) => p.x1 - p.x0 < pw * 1.35 && p.y1 - p.y0 < ph * 1.35;
  // A letter whose stroke runs into the frame or the fold's mark hangs together with it. Cut that one along its lines.
  const pieces = piecesOf(clean, w, h).flatMap((p) => (small(p) || !found.length ? [p] : apartAt(p, found)));
  if (!book.rules) return pieces.filter((p) => p.area > dust && small(p));
  // What was taken out: a scrap of frame lies in line with it, and the fold's printed mark hangs on the fold.
  const ink = pieces.filter((p) => p.area > dust && small(p));
  const lines = bits.slice();
  for (const p of ink) for (let i = 0; i < p.runs.length; i += 3) lines.fill(0, p.runs[i] * w + p.runs[i + 1], p.runs[i] * w + p.runs[i + 2] + 1);
  for (const p of ink) p.line = inLine(p, lines, w, h, pw * 0.5);
  return ink;
}

/** One piece of ink cut along every ruled line that runs through it. found: [upright, level, upright, level] lines. */
function apartAt(p, found) {
  const [W, H] = [p.x1 - p.x0 + 1, p.y1 - p.y0 + 1];
  const bits = new Uint8Array(W * H);
  for (let i = 0; i < p.runs.length; i += 3) bits.fill(1, (p.runs[i] - p.y0) * W + p.runs[i + 1] - p.x0, (p.runs[i] - p.y0) * W + p.runs[i + 2] - p.x0 + 1);
  found.forEach((aims, k) => {
    const level = k % 2 === 1;
    const [top, long] = level ? [p.x0, W] : [p.y0, H];
    for (const a of aims)
      for (let s = Math.max(0, Math.ceil(a.y0 - a.reach) - top); s < Math.min(long, a.y1 + a.reach - top); s++) {
        const mid = a.cx + a.lean * (s + top - a.cy);
        for (let t = Math.round(mid - a.wide * 0.7 - 1); t <= mid + a.wide * 0.7 + 1; t++) {
          const [x, y] = level ? [s, t - p.y0] : [t - p.x0, s];
          if (x >= 0 && x < W && y >= 0 && y < H) bits[y * W + x] = 0;
        }
      }
  });
  return piecesOf(bits, W, H).map((q) => {
    for (let i = 0; i < q.runs.length; i += 3) [q.runs[i], q.runs[i + 1], q.runs[i + 2]] = [q.runs[i] + p.y0, q.runs[i + 1] + p.x0, q.runs[i + 2] + p.x0];
    return { ...q, x0: q.x0 + p.x0, x1: q.x1 + p.x0, y0: q.y0 + p.y0, y1: q.y1 + p.y0, cx: q.cx + p.x0, cy: q.cy + p.y0 };
  });
}

/** Whether a piece carries on a line that was taken out: 'level' or 'upright', or false. */
function inLine(p, lines, w, h, far) {
  const [long, tall] = [p.x1 - p.x0 + 1, p.y1 - p.y0 + 1];
  const follows = (from, to, step, a, b, at) => {
    let hit = 0;
    let n = 0;
    for (let i = from; i !== to && i >= 0 && i < step.max; i += to > from ? 1 : -1, n++) for (let j = a; j <= b; j++) if (lines[at(i, j)]) { hit++; break; }
    return n > far * 0.4 && hit > n * 0.6;
  };
  const f = Math.round(far);
  const row = { max: w };
  const col = { max: h };
  if (tall < long * 0.45 && [[p.x1 + 1, p.x1 + 1 + f], [p.x0 - 1, p.x0 - 1 - f]].some(([a, b]) => follows(a, b, row, p.y0, p.y1, (x, y) => y * w + x))) return 'level';
  const [l, r] = [Math.round(p.x0 + long * 0.12), Math.round(p.x1 - long * 0.12)];
  if (long < far * 0.5 && [[p.y1 + 1, p.y1 + 1 + f], [p.y0 - 1, p.y0 - 1 - f]].some(([a, b]) => follows(a, b, col, l, r, (y, x) => y * w + x))) return 'upright';
  return false;
}

/**
 * One opening of a book, cut into squares in reading order: right page first, each column top to bottom, right to left.
 * near: the grid its neighbours were found on, so that a page of small characters can't slip by half a square.
 */
export function cutOpening(ink, w, h, book, near) {
  const [pw, ph] = squareOf(book, w, h);
  const S = 8;
  const mass = (n) => new Float64Array(Math.ceil(n / S));
  const across = mass(w);
  for (const p of ink)
    for (let i = 0; i < p.runs.length; i += 3) {
      const [a, b] = [p.runs[i + 1], p.runs[i + 2]];
      for (let x = a - (a % S); x <= b; x += S) across[x / S] += Math.min(b, x + S - 1) - Math.max(a, x) + 1;
    }
  const pages = book.pages ?? 2;
  const slack = near ? 0.012 : (book.slack ?? 0.05);
  const spread = (n) => [(n / S) * (1 - slack), (n / S) * (1 + slack)];
  const gap = (book.gap ?? [0.02, 0.2]).map((g) => (g * w) / S);
  const X = lattice(across, {
    groups: pages,
    count: book.cols,
    pitch: spread(near ? near.x.pitch : pw),
    gap: pages < 2 ? [0, 0] : near ? [near.x.gap / S - 6, near.x.gap / S + 6] : gap,
    near: near && near.x.at / S,
  });
  const grid = { x: { at: X.at * S, pitch: X.pitch * S, gap: X.gap * S }, y: [] };
  const squares = [];
  for (let k = pages - 1; k >= 0; k--) {
    const wide = grid.x.pitch;
    const left = grid.x.at + k * (book.cols * wide + grid.x.gap);
    const here = ink.filter((p) => p.cx >= left && p.cx < left + book.cols * wide);
    const down = mass(h);
    for (const p of here) for (let i = 0; i < p.runs.length; i += 3) down[Math.floor(p.runs[i] / S)] += p.runs[i + 2] - p.runs[i + 1] + 1;
    const rows = rowsOf(book, k);
    const own = (ph * Math.max(...[book.rows].flat())) / rows; // the same column, shared between fewer
    const Y = lattice(down, { groups: 1, count: rows, pitch: spread(near ? near.y[k].pitch : own), near: near && near.y[k].at / S });
    const [top, tall] = [Y.at * S, Y.pitch * S];
    grid.y[k] = { at: top, pitch: tall };
    for (let c = book.cols - 1; c >= 0; c--)
      for (let r = 0; r < rows; r++)
        squares.push({
          side: k,
          col: c,
          row: r,
          box: [left + c * wide, top + r * tall, wide, tall],
          pieces: here.filter((p) => Math.floor((p.cx - left) / wide) === c && Math.floor((p.cy - top) / tall) === r),
        });
  }
  settle(squares, Math.max(grid.x.pitch, grid.y[0].pitch));
  return { squares, grid };
}

const apart = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1, 0);

const between = (a, b) => Math.min(...a.flatMap((p) => b.map((q) => apart(p, q))));

/** Pieces that lie close together, as groups, the largest first. */
function groupsOf(pieces, close) {
  const groups = [];
  for (const p of pieces) {
    const near = groups.filter((g) => g.some((q) => apart(p, q) <= close));
    for (const g of near) groups.splice(groups.indexOf(g), 1);
    groups.push([p, ...near.flat()]);
  }
  const area = (g) => g.reduce((n, q) => n + q.area, 0);
  return groups.sort((a, b) => area(b) - area(a)).map((g) => Object.assign(g, { area: area(g) }));
}

/** A few strokes can fall just inside the next square. They go to the character they sit closest to. */
function settle(squares, side) {
  const at = new Map(squares.map((s) => [`${s.side} ${s.col} ${s.row}`, s]));
  for (const s of squares) {
    const [main, ...others] = groupsOf(s.pieces, side * 0.03);
    for (const g of others) {
      if (g.area > main.area * 0.4) continue;
      const own = between(g, s.pieces.filter((q) => !g.includes(q)));
      const [near, home] = [[0, -1], [0, 1], [-1, 0], [1, 0]]
        .map(([c, r]) => at.get(`${s.side} ${s.col + c} ${s.row + r}`))
        .filter((o) => o?.pieces.length)
        .map((o) => [between(g, o.pieces), o])
        .sort((a, b) => a[0] - b[0])[0] ?? [Infinity];
      if (near > own * 0.6) continue;
      s.pieces = s.pieces.filter((q) => !g.includes(q));
      home.pieces.push(...g);
    }
  }
}

/** How long the edge of a piece is, counted from its runs. */
function edgeOf({ runs }) {
  let edge = 0;
  let above = [];
  let row = [];
  let y = runs[0];
  const shared = (a, b) => {
    let n = 0;
    for (const [p, q] of a) for (const [r, s] of b) n += Math.max(0, Math.min(q, s) - Math.max(p, r) + 1);
    return n;
  };
  const long = (a) => a.reduce((n, [p, q]) => n + q - p + 1, 0);
  const close = () => {
    edge += 2 * row.length + long(row) + long(above) - 2 * shared(row, above);
    above = row;
    row = [];
  };
  for (let i = 0; i < runs.length; i += 3) {
    if (runs[i] !== y) {
      close();
      y = runs[i];
    }
    row.push([runs[i + 1], runs[i + 2]]);
  }
  close();
  return edge + long(above);
}

/** The strokes of one square as a small black-and-white picture, with specks inside a stroke closed. */
export function strokesOf(square, { pad = 4, hole = 0, thin = 0, again = false } = {}) {
  const p = square.pieces;
  if (!p.length) return null;
  const x0 = Math.min(...p.map((q) => q.x0)) - pad;
  const y0 = Math.min(...p.map((q) => q.y0)) - pad;
  const w = Math.max(...p.map((q) => q.x1)) + pad - x0 + 1;
  const h = Math.max(...p.map((q) => q.y1)) + pad - y0 + 1;
  const bits = new Uint8Array(w * h);
  for (const q of p) for (let i = 0; i < q.runs.length; i += 3) bits.fill(1, (q.runs[i] - y0) * w + q.runs[i + 1] - x0, (q.runs[i] - y0) * w + q.runs[i + 2] - x0 + 1);
  // A scratch or a crumb of the page is far thinner than this brush, or lies far from the rest. A dot does neither.
  if (thin) {
    const width = (q) => (2 * q.area) / edgeOf(q);
    const brush = width(p.reduce((a, q) => (q.area > a.area ? q : a)));
    const total = p.reduce((n, q) => n + q.area, 0);
    const reach = Math.max(...square.box.slice(2)) * 0.1;
    const [bx, by, bw, bh] = square.box;
    // What is left of a ruled line between columns: narrow bits, one above the other, beside the character.
    const slim = p.filter((q) => q.x1 - q.x0 < bw * 0.06 && Math.min(q.cx - bx, bx + bw - q.cx) < bw * 0.2);
    const ruled = slim.filter((q) => q.line === 'upright');
    const strip = new Set(slim.filter((q) => ruled.some((o) => q.x0 <= o.x1 && o.x0 <= q.x1)));
    // how far a piece lies from the nearest real part of the character: crumbs come in rows, and don't vouch for each other
    const away = (q) => Math.min(...p.filter((o) => o !== q && !strip.has(o) && (strip.has(q) || o.area >= Math.max(q.area, total * 0.025))).map((o) => apart(q, o)));
    const alone = (q) => (q.area < total * 0.015 && away(q) > reach * 0.6) || (q.area < total * 0.06 && away(q) > reach * 2);
    // Bits of the frame or of the fold's printed mark sit at the rim of the square, away from the character. A length of
    // the frame is straighter and flatter than any brushed line.
    const rim = (q) => Math.min(q.cx - bx, bx + bw - q.cx) < bw * 0.14 || Math.min(q.cy - by, by + bh - q.cy) < bh * 0.12;
    const flat = (q) => q.y1 - q.y0 < (q.x1 - q.x0) * (q.line === 'level' ? 0.16 : 0.08) && q.x1 - q.x0 > bw * 0.12;
    // What lies inside the letter belongs to it, however straight: the bars of 言, the 耳 in 聞. Only its strokes say where
    // the letter is: the frames of the squares beside it don't.
    const outside = (q) => {
      const rest = p.filter((o) => o !== q && !strip.has(o) && !flat(o) && o.area >= total * 0.025);
      return !rest.some((o) => o.x0 <= q.cx) || !rest.some((o) => o.x1 >= q.cx) || !rest.some((o) => o.y0 <= q.cy) || !rest.some((o) => o.y1 >= q.cy);
    };
    const scrap = (q) => q.area < total * 0.25 && ((q.line && away(q) > reach * 0.2 && outside(q)) || (q.area < total * 0.12 && rim(q) && away(q) > reach * 0.9));
    const bar = (q) => flat(q) && outside(q);
    const hair = (q) => {
      const long = Math.max(q.x1 - q.x0, q.y1 - q.y0);
      // a thin bare line, the end of a ruled one, wherever it lies; a thin rough streak only outside the letter
      return width(q) < brush * 0.55 && long > width(q) * 7 && (outside(q) || q.area < width(q) * long * 1.6);
    };
    const kept = p.filter((q) => (again && q.area > total * 0.015) || (width(q) > brush * thin && !alone(q) && !hair(q) && !scrap(q) && !bar(q) && !(strip.has(q) && away(q) > reach * 0.3)));
    // a crumb can lean on another that has just gone, so look again, for crumbs only, until nothing more goes
    if (kept.length && kept.length < p.length) return strokesOf({ ...square, pieces: kept }, { pad, hole, thin, again: true });
  }
  if (hole) {
    const paper = bits.map((b) => 1 - b);
    for (const q of piecesOf(paper, w, h)) if (q.area <= hole) for (let i = 0; i < q.runs.length; i += 3) bits.fill(1, q.runs[i] * w + q.runs[i + 1], q.runs[i] * w + q.runs[i + 2] + 1);
  }
  return { bits, w, h, x: x0, y: y0 };
}

/** A character shrunk to a soft 24 by 24 picture, centred, so that two hands can be compared. */
export function gist({ bits, w, h }, n = 24) {
  const side = Math.max(w, h);
  const [ox, oy] = [(side - w) / 2, (side - h) / 2];
  const out = new Float64Array(n * n);
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      if (!bits[y * w + x]) continue;
      // shared between the four nearest squares, which is a cheap blur
      const fx = ((x + ox) / side) * (n - 1);
      const fy = ((y + oy) / side) * (n - 1);
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
      const [ax, ay] = [fx - ix, fy - iy];
      out[iy * n + ix] += (1 - ax) * (1 - ay);
      if (ix + 1 < n) out[iy * n + ix + 1] += ax * (1 - ay);
      if (iy + 1 < n) out[(iy + 1) * n + ix] += (1 - ax) * ay;
      if (ix + 1 < n && iy + 1 < n) out[(iy + 1) * n + ix + 1] += ax * ay;
    }
  const soft = out.map((_, i) => {
    let s = 0;
    let k = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const [x, y] = [(i % n) + dx, Math.floor(i / n) + dy];
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const q = dx && dy ? 1 : dx || dy ? 2 : 4;
        s += q * out[y * n + x];
        k += q;
      }
    return s / k;
  });
  const mean = soft.reduce((a, b) => a + b, 0) / soft.length;
  const flat = soft.map((v) => v - mean);
  const size = Math.sqrt(flat.reduce((a, b) => a + b * b, 0)) || 1;
  return flat.map((v) => v / size);
}

/** How alike two gists are: 1 is the same, 0 is nothing in common. */
export const alike = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
