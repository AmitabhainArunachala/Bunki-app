import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { installNightChart } from '../../prototypes/corridor/sky/star7/night-chart.mjs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const source = read('./night-chart.node.mjs');
const web = read('../../prototypes/corridor/sky/star6/sky-web.js');
const world = read('../../prototypes/corridor/sky/star7/sky-world.js');
function take(s, a, b) {
  const i = s.indexOf(a),
    j = s.indexOf(b, i + a.length);
  assert.ok(i >= 0 && j > i);
  return s.slice(i, j);
}
const arrange = runInNewContext(
  take(source, 'class Element {', "test('Within a view") + '\narrange',
  { assert, installNightChart, Set },
);
test('a changing page waits for its truthful count and a native fallback remains available', () => {
  const { star, W, S, chart } = arrange();
  const seen = [],
    flags = new Set();
  const skey = {
    classList: {
      contains: (key) => flags.has(key),
      toggle: (key, on) => (on ? flags.add(key) : flags.delete(key)),
    },
  };
  const hint = {
    classList: {
      remove: () => {
        hint.className = '';
      },
    },
    hasAttribute: () => false,
  };
  const copy = { textContent: '' };
  const margin = runInNewContext(
    'let hinted=true,marginKey="",starSeen=true;\n' +
      take(web, 'function margin() {', '/* (builder 4) the key:') +
      '\nmargin',
    {
      W,
      S,
      web: { cur: null },
      skey,
      skeyLook: S.look,
      hint,
      copy,
      hand: true,
      L: { starLit: () => 'native count' },
    },
  );
  W.fonts = true;
  W.starCount = () => {
    seen.push('ring');
    return [8, 11, true];
  };
  Object.assign(star, { sel: 3, kk: 1, selA: 0.3, why: -1, lay: { k: 3 } });
  assert.equal(chart.enteringWords, true);
  margin();
  assert.ok(!flags.has('on'));
  assert.equal(seen.length, 0);
  chart.fanned = { lay: star.lay, count: 4, total: 11 };
  star.selA = 0.65;
  assert.equal(chart.enteringWords, false);
  margin();
  assert.ok(!flags.has('on'));
  assert.equal(seen.length, 0);
  chart.fanned = null;
  star.selA = 1;
  margin();
  assert.deepEqual(seen, ['ring']);
  assert.equal(copy.textContent, 'native count');
  assert.ok(flags.has('on'));
  star.selA = 0.2;
  star.why = 0;
  assert.equal(chart.enteringWords, false);
  star.why = -1;
  star.wv = {};
  assert.equal(chart.enteringWords, false);
  star.wv = null;
  S.W = 820;
  assert.equal(chart.enteringWords, false);
  S.W = 320;
  assert.equal(chart.enteringWords, true);
  chart.destroy();
  assert.equal(chart.enteringWords, false);
});
test('a roof or the returning moon must not turn a title into a lower figure stroke', () => {
  const star = { con1: 2, nHits: [], aHits: [], seaY: 844 },
    W = {};
  const S = { W: 390, H: 844, small: true, foot: 60, pal: { text: [] }, mask: [] };
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  let minY = 0;
  const line = runInNewContext(
    [
      take(world, 'function nativeSpan(', 'function cutPiece('),
      take(world, 'function familyLine(', '// The live group'),
      'familyLine',
    ].join('\n'),
    {
      S,
      W,
      star,
      opt: { lang: 'en' },
      clamp,
      starTitle: () => ({ all: 'See all' }),
      cutPiece: (id, text) => (text ? { w: 31 } : null),
      ygFree: (_, y) => (y >= minY ? 1 : 0),
      ygAdd() {},
      printPieces() {},
      pushLine() {},
    },
  );
  line({ i: 2, ch: '父', cnt: 1, figN: 1 }, 195, 640, 1, { y: 496, half: 39.7 });
  assert.ok(star.nHits[0].y < 420);
  S.W = 320;
  S.H = 688;
  minY = 266;
  line({ i: 2, ch: '女', cnt: 30, figN: 10 }, 153, 470, 1, { y: 320, half: 22.1 });
  assert.ok(star.nHits[1].y >= 266 && star.nHits[1].y < 273);
  assert.equal(star.nHits[1].y, star.aHits[1].y);
  minY = 350;
  line({ i: 2, ch: '女', cnt: 30, figN: 10 }, 153, 470, 1, { y: 320, half: 22.1 });
  assert.equal(star.nHits[2].y, 458);
});
