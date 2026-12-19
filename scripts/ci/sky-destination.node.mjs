// Synthetic, independent of sky data, WebGL, input timing and the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { installNightChart } from '../../prototypes/corridor/sky/star7/night-chart.mjs';
const read = (path) => readFileSync(path, 'utf8');
const world = read('prototypes/corridor/sky/star7/sky-world.js');
const chart = read('scripts/ci/night-chart.node.mjs');
function between(s, a, b) {
  const i = s.indexOf(a),
    j = s.indexOf(b, i + a.length);
  assert(i >= 0 && j > i, 'Missing fixture section ' + a);
  return s.slice(i, j);
}
const arrange = runInNewContext(
  between(chart, 'class Element {', "test('Within a view") + '\narrange',
  { assert, installNightChart, Set },
);
for (const locale of ['en', 'ja'])
  test('origin, visit and suggestion remain separate in ' + locale, () => {
    const { star, chart, ui, sync } = arrange(locale === 'ja');
    star.bearingCi = 6;
    star.face = 4;
    star.far = true;
    star.fzS = 1;
    sync();
    assert.equal(chart.bearing.ci, 6);
    assert.equal(chart.bearing.overview, true);
    assert.equal(chart.bearing.seen(6), false);
    assert.ok(ui.querySelector('.nc-map').getAttribute('aria-label').includes('宀'));
    assert.ok(ui.querySelector('.nc-map').getAttribute('aria-label').includes('0'));
    star.face = 2;
    sync();
    assert.equal(chart.bearing.ci, 6);
    star.con1 = 3;
    sync();
    assert.equal(chart.bearing.ci, 3);
    star.con1 = -1;
    star.sel = 4;
    sync();
    assert.equal(chart.bearing, null);
    star.sel = -1;
    sync();
    assert.equal(chart.bearing.ci, 6);
    assert.equal(chart.bearing.seen(4), true);
    assert.equal(chart.bearing.seen(6), false);
    star.far = false;
    star.fzS = 0.42;
    sync();
    assert.equal(chart.bearing.ci, 6);
    assert.equal(chart.bearing.overview, false);
    star.fzS = 0;
    sync();
    assert.equal(chart.bearing, null);
    chart.destroy();
    assert.equal(chart.bearing, null);
  });
const frameCode = between(world, 'function starFrame(ci) {', '/** One step back along the stars');
test('focus is a function of the destination, independent of the offset mid-fold', () => {
  // slot destinations need not be radial. The near body may still be changing scale.
  for (const slot of [
    [95, 510, -140],
    [0, 0, 0],
    [-65, -38, 15],
  ]) {
    let seen;
    for (const phase of [0, 0.16, 0.5, 0.85, 1]) {
      const base = [920, 250, 3900],
        display = [80 * phase, 300 * phase, -120 * phase];
      const c = {
        C: base.map((x, i) => x + display[i]),
        off: display,
        off7: slot,
        m7: 0.99,
        mm7: 0.72 + 0.27 * phase,
        r: 190,
        members: [3],
        figN: 1,
      };
      const star = { cons: [c], home: true, places: [], u: 40, rf: { 3: 1 } };
      const W = { lens: 'star' },
        S = { W: 390, H: 844, foot: 56, F: 800 };
      let goal;
      const frame = runInNewContext(frameCode + '\nstarFrame', {
        W,
        S,
        star,
        ZERO3: [0, 0, 0],
        clamp: (x, a, b) => Math.max(a, Math.min(x, b)),
        planeM: () => [0.72, 0.99, 1.5],
        starDrop: () => {},
        starFlyTo: (eye, yaw, pitch, lf) => {
          goal = { eye, yaw, pitch, lf };
        },
      });
      assert.equal(frame(17), false);
      assert.equal(goal, undefined);
      assert.equal(frame(0), true);
      assert.equal(star.con1, 0);
      const target = base.map((x, i) => x + slot[i]);
      const [x, y, z] = target.map((value, i) => value - goal.eye[i]);
      assert.ok(Math.abs(y) < 1e-6);
      assert.ok(Math.abs(Math.atan2(x, z) - goal.yaw) < 1e-6);
      assert.equal(goal.pitch, 0);
      const scale = (Math.exp(goal.lf) * star.u * c.m7) / Math.hypot(x, y, z);
      assert.ok((scale * star.rf[3] * 24) / 34 >= 29 - 1e-6);
      if (seen) goal.eye.forEach((x, i) => assert.ok(Math.abs(x - seen[i]) < 1e-6));
      seen = goal.eye;
    }
  }
});
test('a chart bookmark returns the same bearing and viewpoint exactly once', () => {
  const bookmark =
    between(world, 'W.nightBookmark = () => {', 'return true;\n      };\n    };') +
    'return true;\n      };\n    };';
  const W = { lens: 'star', starLetGo: () => {} };
  const star = { ok: true, sel: -1, word: -1, wv: null, con1: -1, bearingCi: 12 };
  const eye = [1, 2, 3];
  const landed = [];
  runInNewContext(bookmark, {
    W,
    S: { dead: false },
    star,
    starFlyTo: (...args) => landed.push(args),
    eyeGoal: () => ({ E: eye, a: 0.5, p: 0.05, lf: 6.1, fz: 1 }),
  });
  const back = W.nightBookmark();
  eye[0] = 27;
  star.bearingCi = 41;
  assert.equal(back(), true);
  assert.equal(back(), false);
  assert.equal(star.bearingCi, 12);
  assert.deepEqual(landed, [[[1, 2, 3], 0.5, 0.05, 6.1, 1]]);
});
