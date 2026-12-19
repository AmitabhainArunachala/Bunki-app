// 01 + 02. Run from the projected BT or set BUNKI_SOURCE. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const src = (path) =>
  readFileSync(
    resolve(process.env.BUNKI_SOURCE || process.cwd(), 'prototypes/corridor', path),
    'utf8',
  );
function pure(path, name, indent = '') {
  const s = src(path),
    from = s.indexOf('function ' + name + '('),
    end = s.indexOf('\n' + indent + '}', from);
  assert.ok(from >= 0 && end > from, name);
  return vm.runInNewContext('(' + s.slice(from, end + indent.length + 2) + ')');
}
const stamp = pure('sky/star6/sky-web.js', 'skyWordPrint', '  ');
const registration = pure('living-world/lw-modal.mjs', 'skyRegistration');
const box = { left: 4, top: 2, width: 320, height: 640 };
const wrap = {
  getBoundingClientRect() {
    return box;
  },
};
const S = { W: 320, H: 640, reduced: false };
function example() {
  const v = {
    wi: 0,
    letter: 0,
    capA: 1,
    a: 1,
    lay: {
      wi: 0,
      text: '英語',
      glyphs: [
        { k: 1, ch: '英', x: 94 },
        { k: 0, ch: '語', x: 166 },
      ],
      W: 320,
      H: 640,
      G: 64,
      wy: 157,
      rd: { whole: 'えいご' },
    },
  };
  const W = {
    lens: 'star',
    star: { ok: true, wv: v, words: [[0], [0]] },
    D: { words: [['英語', '', '', null, [1, 0]]], kanji: [['語'], ['英']] },
  };
  return { v, W };
}
const plate = { left: 41, top: 127, width: 246, height: 246 };
const clip = { left: 0, top: 116, right: 328, bottom: 688 };
test('a settled DOM box maps the center and the true 109/136.25 pen field to either letter', () => {
  const { W, v } = example();
  const frame = stamp(S, W, v, wrap).frame;
  for (const [ch, projectedX] of [
    ['語', 170],
    ['英', 98],
  ]) {
    const t = registration(frame, ch, box, plate, clip);
    assert.ok(t);
    assert.ok(Math.abs((plate.width * t.scale * 109) / 136.25 - 64) < 1e-6);
    assert.equal(plate.left + plate.width / 2 + t.x, projectedX);
    assert.equal(plate.top + plate.height / 2 + t.y, 159);
  }
  const moved = { ...plate, left: 350, top: 210, width: 340, height: 340 };
  const desktop = registration(frame, '語', box, moved, { ...clip, right: 1280, bottom: 780 });
  assert.equal(moved.left + moved.width / 2 + desktop.x, 170);
  assert.equal(moved.top + moved.height / 2 + desktop.y, 159);
});
test('reduced motion, resize and an unfinished sky do not deprive a word of its letters', () => {
  const { W, v } = example();
  for (const [s, a] of [
    [{ ...S, reduced: true }, 1],
    [S, 0.99],
    [{ ...S, H: 641 }, 1],
  ]) {
    v.a = a;
    const result = stamp(s, W, v, wrap);
    assert.equal(result.frame, undefined);
    assert.equal(result.origin, '語');
  }
});
test('repetition, out-of-bounds, stale or nonfinite positions must reject travel', () => {
  const { W, v } = example();
  const f = stamp(S, W, v, wrap).frame;
  assert.ok(f);
  const bad = [
    [{ ...f, glyphs: [...f.glyphs, { ch: '語', x: 90 }] }],
    [{ ...f, glyphs: [{ ch: '英', x: 100 }] }],
    [{ ...f, glyphs: [{ ch: '語', x: Number.NaN }] }],
    [{ ...f, y: 90 }],
    [{ ...f, size: 0 }],
    [{ ...f, size: 19, y: 641 }],
    [{ ...f, size: Infinity }],
    [f, { ...box, top: -14 }],
    [f, { ...box, width: 390 }],
    [f, box, { ...plate, height: 212 }],
    [f, box, { ...plate, top: 50 }],
    [f, box, plate, { ...clip, bottom: 350 }],
    [f, box, plate, { ...clip, top: 130 }],
  ];
  for (const [frame, b = box, p = plate, c = clip] of bad)
    assert.equal(registration(frame, '語', b, p, c), null);
});

import { judgeArrival } from './arrival-optics.mjs';
test('the optical judge rejects jumps, wrong endpoints and a false green static pass', () => {
  const from = [180, 160, 60],
    to = [160, 260, 200],
    letter = '語';
  const point = (progress, closing = false, count = 1) => ({
    closing,
    count,
    active: letter,
    opacity: 1,
    ink: from.map((n, i) => n + progress * (to[i] - n)),
  });
  const trace = {
    from,
    letter,
    ended: true,
    frames: [
      point(0),
      point(0.24),
      point(0.6),
      point(0.95),
      point(1, false, 0),
      point(1, true),
      point(0.83, true),
      point(0.43, true),
      point(0, true),
    ],
  };
  assert.deepEqual(judgeArrival(trace).errors, []);
  const displaced = structuredClone(trace);
  displaced.frames[3].ink[0] += 16;
  assert.ok(judgeArrival(displaced).errors.includes('off the measured line'));
  const jump = structuredClone(trace);
  jump.frames.splice(3, 0, point(0.25));
  assert.ok(judgeArrival(jump).errors.includes('backtracking'));
  const still = { ...trace, frames: [point(1, false, 0), point(1, true, 0)] };
  assert.ok(judgeArrival(still).errors.includes('insufficient observed travel'));
  assert.deepEqual(judgeArrival(still, { still: true }).errors, []);
  assert.ok(judgeArrival(trace, { still: true }).errors.includes('motion in still treatment'));
  assert.ok(
    judgeArrival({ ...trace, from: [94, 160, 60] }).errors.includes('off the measured line'),
  );
});
