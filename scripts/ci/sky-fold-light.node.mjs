import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(
  new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
  'utf8',
);
function between(start, end) {
  const l = src.indexOf('function ' + start + '(');
  const h = src.indexOf('function ' + end + '(', l);
  assert.ok(l >= 0 && h > l, 'missing function boundary for ' + start);
  return src.slice(l, h);
}
// Use the shipped layout functions. No canvas, font, clock or learner data.
function fixture() {
  const cons = ['宀', '女'].map((ch, i) => ({
    i,
    ch,
    members: [i],
    vis: true,
    ok: true,
    lx: 153,
    ly: 315,
    fx: 3,
    fy: -3,
    figR: 20,
    b7k: 0.5,
    m: 1.5,
  }));
  const st = {
    fly: { fz0: 0, fz1: 1 },
    sel: -1,
    word: -1,
    kk: 1,
    bearingCi: 0,
    con1: -1,
    leadCi: 1,
    cons,
    fzS: 0.4,
    unit: 9,
    nHits: [],
    aHits: [],
    shown: [],
    nShown: 0,
    con: [0, 1],
    ca: [0, 0],
    seaY: 650,
  };
  const chart = { heading: { origin: { ci: 0, sign: '宀' } }, bearing: { ci: 0 } };
  const printed = [],
    occupied = [];
  const env = {
    W: { D: { kanji: [['宀'], ['女']] } },
    S: { W: 320, H: 688, foot: 60, small: true, pal: { text: [1, 1, 1] }, mask: [] },
    YG: { n: 0, nn: 0, x: { length: 4000 }, nx: { length: 12000 } },
    nLab: 0,
    nKno: 0,
    MAXL: 11000,
    MAXK: 1800,
    smooth: (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    },
    lerp: (a, b, t) => a + (b - a) * t,
    swX: () => 4,
    swY: () => 2,
    clearAt: () => true,
    ygFree: () => 1,
    ygAdd: (...args) => occupied.push(args),
    cutPiece: (key, text, kind, size) => ({ text, size, w: 28 }),
    printPieces: (...args) => printed.push(args),
  };
  const fn = runInNewContext(
    between('nativeSpan', 'inkCentre') +
      '\n' +
      between('foldBearing', 'drawStars') +
      '\n({foldBearing, foldLight, foldSign})',
    env,
  );
  return { ...fn, st, chart, env, printed, occupied };
}

test('the eye can cross a neighbour without changing the carried family', () => {
  const { st, chart, foldBearing, foldLight } = fixture();
  const before = JSON.stringify([st, chart]);
  const route = foldBearing(st, chart);
  assert.equal(route.ci, 0);
  assert.equal(foldLight(route, 0, 0.1), 1);
  assert.equal(foldLight(route, 1, 1), 0);
  assert.equal(foldLight(null, 1, 0.375), 0.375);
  assert.equal(JSON.stringify([st, chart]), before);
  st.leadCi = -1;
  assert.equal(foldBearing(st, chart).ci, 0);
  st.con1 = 1;
  assert.equal(foldBearing(st, chart), null, 'a stale caption cannot sign a new family');
  chart.heading.origin = { ci: 1, sign: '女' };
  chart.bearing = { ci: 1 };
  st.fly = { fz0: 1, fz1: 0 };
  assert.equal(foldBearing(st, chart).ci, 1);
  st.con1 = -1;
  chart.bearing = null;
  chart.heading.origin = { ci: 0, sign: '宀' };
  assert.equal(foldBearing(st, chart).ci, 0, 'the bookmark can restore the old origin');
  st.unit = 34;
  st.fzS = 0;
  assert.equal(foldBearing(st, chart), null, 'release the native view');
});

test('only a verified animated chart transition owns a carried sign', () => {
  const { st, chart, foldBearing } = fixture();
  for (const delta of [
    { fly: null },
    { fly: { fz0: 0, fz1: 0 } },
    { fly: { ...st.fly, arc: true } },
    { fly: { ...st.fly, tr: true } },
    { fly: { ...st.fly, thread: true } },
    { thread: {} },
    { sel: 0 },
    { word: 0 },
    { ank: {} },
    { wv: {} },
    { wvOut: {} },
    { diveZ: 0.1 },
    { kk: 0.5 },
    { bearingCi: -1 },
    { bearingCi: 999 },
    { con1: 900 },
  ]) {
    assert.equal(foldBearing({ ...st, ...delta }, chart), null, JSON.stringify(delta));
  }
  for (const delta of [
    { heading: null },
    { heading: {} },
    { heading: { origin: { ci: 0, sign: '言' } } },
    { bearing: { ci: 1 } },
    { ready: true },
    { fanned: {} },
    { enteringWords: true },
    { forked: {} },
  ]) {
    assert.equal(foldBearing(st, { ...chart, ...delta }), null, JSON.stringify(delta));
  }
  for (const delta of [{ ok: false }, { i: 1 }, { vis: false }, { members: [] }, { ch: '' }]) {
    const cons = [{ ...st.cons[0], ...delta }];
    assert.equal(foldBearing({ ...st, cons }, chart), null);
  }
});

test('project once above the real centre, with the exact family sign and no hit or visit', () => {
  const { st, chart, foldBearing, foldSign, printed, occupied } = fixture();
  const before = JSON.stringify([st, chart]);
  const mark = foldSign(foldBearing(st, chart), st);
  assert.equal(mark.size, 28);
  assert.equal(mark.x, 160);
  assert.equal(mark.anchorY, 314);
  assert.equal(mark.y, 275); // 314 - 24 - 20*.5*1.5
  assert.equal(mark.alpha, 1);
  assert.deepEqual(occupied, [[160, 275, 18, 18, 1]]);
  assert.equal(printed.length, 1);
  assert.equal(printed[0][0][0].text, '宀');
  assert.equal(JSON.stringify([st, chart]), before);
});

test('a contested or exhausted frame gets no proxy, no clamping and no hit', () => {
  for (const block of [
    ({ env }) => {
      env.clearAt = () => false;
    },
    ({ env }) => {
      env.ygFree = () => 0.98;
    },
    ({ env }) => {
      env.S.mask = [[160, 275, 40, 18, 4, 1]];
    },
    ({ env }) => {
      env.cutPiece = () => null;
    },
    ({ env }) => {
      env.cutPiece = () => ({ w: 39, size: 28 });
    },
    ({ env }) => {
      env.nLab = env.MAXL - 1;
    },
    ({ env }) => {
      env.nKno = env.MAXK - 1;
    },
    ({ env }) => {
      env.YG.nn = 12000;
    },
    ({ st }) => {
      st.cons[0].lx = 45;
    },
    ({ st }) => {
      st.cons[0].lx = 238;
    },
    ({ st }) => {
      st.cons[0].ly = 110;
    },
    ({ st }) => {
      st.cons[0].ly = 650;
    },
    ({ st }) => {
      st.cons[0].b7k = NaN;
    },
    ({ st }) => {
      st.seaY = 305;
    },
    ({ st }) => {
      st.nHits.push({ ci: 0 });
    },
    ({ st }) => {
      st.nShown = 1;
      st.shown = [0];
      st.ca[0] = 0.9;
    },
  ]) {
    const f = fixture();
    block(f);
    const route = f.foldBearing(f.st, f.chart);
    assert.ok(route);
    assert.equal(f.foldSign(route, f.st), null, String(block));
    assert.equal(f.printed.length + f.occupied.length, 0);
  }
});

test('The real perspective stays reversible with room to tip on a shorter glass', () => {
  const raw = between('foldPitch', 'eyeView');
  const tilt = runInNewContext(raw + '\nfoldPitch');
  for (const h of [491, 688, 744, 844, 938, 1120]) {
    let prior = -1;
    for (let step = 0; step <= 100; step++) {
      const t = step / 100,
        y = tilt(t, true, h, 60);
      assert.equal(tilt(t, false, h, 60), t);
      assert.ok(y > prior && y <= t && y >= 0 && y <= 1);
      if (!step || step === 100 || h >= 990) assert.equal(y, t);
      prior = y;
    }
  }
  const progress = 0.45,
    f = 202.74,
    py = 385.28;
  const point = (t) => py + 2 * f * Math.tan((0.02 + (Math.PI / 2 - 0.02) * t) * 0.5);
  assert.ok(point(progress) > 518);
  assert.ok(point(tilt(progress, true, 688, 60)) < 488);
  assert.ok(
    src
      .slice(src.indexOf('function eyeView('), src.indexOf('function eyeView(') + 2200)
      .includes('foldPitch(star.fzS, S.small, S.H, S.foot)'),
  );
});
