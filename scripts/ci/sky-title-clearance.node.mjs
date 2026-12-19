import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const s = readFileSync('prototypes/corridor/sky/star7/sky-world.js', 'utf8');
function part(first, last) {
  const a = s.indexOf(first),
    b = s.indexOf(last, a);
  assert.ok(a > 0 && b > a);
  return s.slice(a, b);
}
const program = [
  part('function nativeSpan(', 'function cutPiece('),
  part('function familyLine(', '// The live group'),
  'familyLine',
].join('\n');
function project(w, open, ink) {
  const star = { con1: 15, nHits: [], aHits: [], seaY: 830 },
    painted = [];
  const S = { W: w, H: 688, small: true, foot: 60, pal: { text: [] }, mask: [] };
  const line = runInNewContext(program, {
    S,
    W: {},
    star,
    opt: { lang: 'en' },
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    starTitle: () => ({ all: 'see all' }),
    cutPiece: (id, text) => (text ? { w: 34 } : null),
    ygFree: (x, y, hw, hh) => Number(open(x, y, hw, hh)),
    ygAdd() {},
    pushLine() {},
    printPieces: (row, width, gap, x, y) => painted.push({ x, y, width }),
  });
  line({ i: 15, ch: '青', cnt: 18, figN: 7 }, 155, 535, 1, ink);
  assert.equal(painted.length, star.aHits.length);
  for (const p of painted) {
    assert.equal(p.y, star.aHits[0].y);
    assert.equal(p.y, star.nHits[0].y);
    assert.ok(p.x - p.width / 2 >= 56 && p.x + p.width / 2 <= w - 70);
    assert.ok(open(p.x, p.y, p.width / 2 + 3, 22));
    assert.ok(star.aHits[0].h >= 44 && star.aHits[0].w >= 44);
    assert.ok(Math.abs(p.y - ink.y) >= (ink.half + 22) * 1.05);
  }
  return painted[0];
}
test('a drifting moon leaves a narrow but legal slot above a moving seal', () => {
  for (const width of [320, 375, 390, 430]) {
    for (let y = 311.6; y < 333; y += 0.4) {
      const slot = project(width, (_, row) => row > 265, { y, half: 22.1 });
      assert.ok(slot && slot.y < y);
    }
  }
});
test('use clear lateral space before abandoning the leading seal', () => {
  for (const direction of [1, -1]) {
    const p = project(390, (x, y) => (x - 155) * direction >= 17 || y >= 320, { y: 312, half: 22 });
    assert.ok(p && p.y < 312);
  }
});
test('a genuinely blocked region cannot generate an invisible hit', () => {
  assert.equal(
    project(320, () => false, { y: 312, half: 22 }),
    undefined,
  );
  const p = project(320, (_, y) => y > 412, { y: 312, half: 22 });
  assert.equal(p.y, 458);
});
