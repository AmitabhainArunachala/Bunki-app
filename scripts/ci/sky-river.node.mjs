import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const window = {};
runInNewContext(
  readFileSync(new URL('../../prototypes/corridor/sky/star6/sky.js', import.meta.url), 'utf8'),
  { window },
);
const { riverLight } = window.BunkiSky.tools;
function sky(face, sel = -1) {
  return {
    face,
    sel,
    cons: Array.from({ length: 8 }, (_, realm) => ({ realm })),
    con: [5, 4, 3, 2, 1, 0, 6, 7],
  };
}
function check(a) {
  assert.equal(a.length, 4);
  for (const x of a) assert.ok(Number.isFinite(x) && x >= 0 && x <= 1);
  return a;
}
test('the eye, then the chosen star, controls the pigment. The overview remains neutral', () => {
  const neutral = Array.from(check(riverLight(null)));
  const samples = new Set();
  for (let i = 0; i < 8; i++) {
    const a = check(riverLight(sky(i)));
    samples.add(a.join(':'));
    assert.ok(a[3] > 0);
    assert.notDeepEqual(Array.from(a), neutral);
    assert.deepEqual(Array.from(a), Array.from(riverLight(sky(2, sky(1).con.indexOf(i)))));
  }
  assert.equal(samples.size, 8);
  for (const bad of [
    null,
    {},
    sky(-1),
    sky(9),
    { face: 0, sel: -1, cons: [{ realm: -1 }] },
    { face: 0, sel: -1, cons: [{ realm: 8 }] },
    { face: 0, sel: -1, cons: [{ realm: '5' }] },
    sky(0, 500),
  ])
    assert.deepEqual(Array.from(check(riverLight(bad))), neutral);
});
test('the blend is frame rate invariant, bounded, in place, and motion sensitivity can snap', () => {
  const dest = riverLight(sky(5)),
    from = riverLight(sky(0));
  const once = Float64Array.from(from),
    twice = Float64Array.from(from);
  const { easeRiver } = window.BunkiSky.tools;
  for (const dt of [0, -1, NaN, Infinity]) {
    assert.equal(easeRiver(once, dest, dt, false), once);
    assert.deepEqual([...once], Array.from(from));
  }
  easeRiver(once, dest, 0.05, false);
  easeRiver(twice, dest, 0.025, false);
  easeRiver(twice, dest, 0.025, false);
  assert.ok(Math.abs(once[3] - from[3]) > 1e-6);
  check(once);
  once.forEach((x, i) => assert.ok(Math.abs(x - twice[i]) < 1e-6));
  easeRiver(once, dest, 0.05, true);
  once.forEach((x, i) => assert.equal(x, dest[i]));
  for (let k = 0; k < 300; k++) easeRiver(twice, dest, 1 / 60, false);
  twice.forEach((x, i) => assert.ok(Math.abs(x - dest[i]) < 1e-4));
});
