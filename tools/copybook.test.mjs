/* global URL */
// The brush library is cut by machine from whole copybooks. This holds what a card relies on: a stroke is kept whole, a
// printed line is taken out, squares come in reading order, and every letter in the index is really on its sheet.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FORMS,
  handsFor,
  handsForWord,
  reach,
  sheetOf,
  spells,
  written,
} from '../design/studio/lib/brush.mjs';
import {
  alike,
  cutOpening,
  gist,
  inkOf,
  piecesOf,
  strokesOf,
} from '../design/studio/lib/copybook.mjs';

const at = (path) => fileURLToPath(new URL(`../design/studio/${path}`, import.meta.url));
const lines = (path) => readFileSync(at(path), 'utf8').split('\n').filter(Boolean);

/** A page to draw on. A line is brushed when it climbs, as a hand does, and ruled when it doesn't. */
const paper = (w, h) => {
  const bits = new Uint8Array(w * h);
  const box = (x, y, bw, bh) => {
    for (let j = y; j < y + bh; j++) bits.fill(1, j * w + x, j * w + x + bw);
  };
  const stroke = (x, y, long, thick, climb = 0.12) => {
    for (let i = 0; i < long; i++) box(x + i, Math.round(y - i * climb), 1, thick);
  };
  return { bits, w, h, box, stroke };
};
const area = (bits) => bits.reduce((n, b) => n + b, 0);

describe('cutting', () => {
  it('joins ink that touches, corners included, and keeps the rest apart', () => {
    const p = paper(12, 6);
    p.box(1, 1, 2, 2);
    p.box(3, 3, 2, 2);
    p.box(8, 1, 1, 1);
    const pieces = piecesOf(p.bits, 12, 6);
    expect(pieces.map((x) => x.area).sort()).toEqual([1, 8]);
  });

  // two pages of two columns by two rows, 200 to a square, in a ruled frame
  const book = { cols: 2, rows: 2, pitch: [0.2, 0.4], rules: 0.03 };
  const opening = () => {
    const p = paper(1000, 500);
    const corners = [];
    for (const page of [500, 60])
      for (const col of [1, 0])
        for (const row of [0, 1]) corners.push([page + col * 200, 50 + row * 200]);
    return { p, corners };
  };

  it('reads right to left, top to bottom', () => {
    const { p, corners } = opening();
    // the first square holds one stroke, the next two, and so on
    corners.forEach(([x, y], n) => {
      for (let k = 0; k <= n; k++) p.stroke(x + 45, y + 45 + k * 16, 110, 8, 0);
    });
    const { squares } = cutOpening(piecesOf(p.bits, p.w, p.h), p.w, p.h, { ...book, rules: 0 });
    expect(squares.map((s) => s.pieces.length)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('takes the printed frame out and leaves every brushed stroke whole', () => {
    const { p, corners } = opening();
    for (const [x, y] of corners) {
      p.stroke(x + 40, y + 90, 120, 18);
      p.box(x + 90, y + 40, 20, 120);
    }
    const letters = area(p.bits);
    for (const x of [500, 700, 900]) p.box(x, 50, 4, 400);
    for (const x of [60, 260, 460]) p.box(x, 50, 4, 400);
    for (const y of [50, 446]) {
      p.box(500, y, 404, 4);
      p.box(60, y, 404, 4);
    }
    const { squares } = cutOpening(inkOf(p.bits, p.w, p.h, book), p.w, p.h, book);
    const cut = squares.map((s) => strokesOf(s, { thin: 0.3 }));
    expect(cut.every(Boolean)).toBe(true);
    expect(cut.reduce((n, g) => n + area(g.bits), 0)).toBe(letters);
  });

  it('clears crumbs and frame, and never a dot that stands apart', () => {
    const p = paper(200, 200);
    p.stroke(60, 80, 100, 20);
    p.box(100, 30, 22, 120);
    p.box(14, 165, 14, 16); // a dot of the letter, down in the corner
    const letter = area(p.bits);
    p.box(4, 157, 130, 2); // the end of a ruled line, beside the dot
    p.box(190, 4, 3, 3); // a crumb
    const pieces = piecesOf(p.bits, 200, 200);
    const cut = strokesOf({ box: [0, 0, 200, 200], pieces }, { thin: 0.3 });
    expect(area(cut.bits)).toBe(letter);
  });

  it('keeps a straight stroke that lies inside a letter', () => {
    const p = paper(200, 200);
    p.box(30, 30, 24, 150);
    p.box(150, 30, 24, 150);
    p.box(80, 60, 50, 3); // two level bars and an upright, as in 耳
    p.box(80, 100, 50, 3);
    p.box(80, 60, 5, 70);
    p.box(95, 145, 34, 7); // and a short bar that touches nothing
    const pieces = piecesOf(p.bits, 200, 200).map((q) => ({ ...q, line: 'level' }));
    const cut = strokesOf({ box: [0, 0, 200, 200], pieces }, { thin: 0.1 });
    expect(area(cut.bits)).toBe(area(p.bits));
  });

  it('drops the frame above a letter, also where the frame of the next square lies beside it', () => {
    const p = paper(420, 200);
    p.box(60, 60, 24, 120);
    p.box(60, 100, 100, 24);
    const letter = area(p.bits);
    p.box(10, 20, 180, 9);
    p.box(200, 16, 180, 9);
    const cut = strokesOf(
      { box: [0, 0, 200, 200], pieces: piecesOf(p.bits, 420, 200) },
      { thin: 0.1 },
    );
    expect(area(cut.bits)).toBe(letter);
  });

  it('knows a letter again at another size, and tells it from another', () => {
    const cross = (k) => {
      const p = paper(100 * k, 100 * k);
      p.box(10 * k, 45 * k, 80 * k, 10 * k);
      p.box(45 * k, 10 * k, 10 * k, 80 * k);
      return gist(p);
    };
    const bars = paper(100, 100);
    bars.box(10, 15, 80, 10);
    bars.box(10, 75, 80, 10);
    expect(alike(cross(1), cross(3))).toBeGreaterThan(0.95);
    expect(alike(cross(1), gist(bars))).toBeLessThan(0.4);
  });
});

describe('the brush library', () => {
  const hands = new Map(
    lines('library/hands.jsonl')
      .map((l) => JSON.parse(l))
      .map((h) => [h.id, h]),
  );

  it('has a credit for every hand, and a form everybody knows for every letter', () => {
    expect(written().length).toBeGreaterThan(8000);
    for (const id of new Set(written().map((r) => r.hand)))
      expect(hands.get(id)?.credit, id).toBeTruthy();
    for (const r of written()) expect(Object.keys(FORMS), `${r.hand} ${r.char}`).toContain(r.form);
  });

  it('keeps every letter on a sheet that is there, and no sheet nobody lists', () => {
    const listed = new Set(written().map(sheetOf));
    for (const sheet of listed) expect(existsSync(sheet), sheet).toBe(true);
    expect(readdirSync(at('brush/sheets')).length).toBe(listed.size);
    const seen = new Set(written().map((r) => `${r.hand} ${r.page} ${r.square}`));
    expect(seen.size).toBe(written().length);
  });

  it('never offers an old or odd shape as a word’s own letter', () => {
    for (const r of written()) if (spells(r)) expect(r.char, r.hand).toBe(r.modern);
    for (const h of handsForWord('国')) expect(h.has.get('国').form).toBe('same');
    expect(handsFor('国').some((r) => r.char === '國' && r.form === 'old')).toBe(true);
  });

  it('says honestly how far it reaches', () => {
    expect(reach(['天地', '𰻞'])).toMatchObject({ words: 2, lettered: 1, inOneHand: 1 });
    // every master here wrote 國, so nobody can letter 国, whatever a file is called
    expect(reach(['国'])).toMatchObject({ words: 1, lettered: 0 });
  });
});
