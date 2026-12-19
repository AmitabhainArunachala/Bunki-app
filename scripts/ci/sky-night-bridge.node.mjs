import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const src = readFileSync(
  new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
  'utf8',
);
function fixture() {
  const block = src.slice(src.indexOf('function starFar('), src.indexOf('function starHomeFly('));
  const trace = [],
    aim = { E: [5, 26, -11], a: 1.734, p: -0.471, lf: 6.61, fz: 0 };
  const W = {
    lens: 'star',
    starLetGo: (stay) => trace.push(['drop', stay]),
    onStar: () => trace.push(['star']),
  };
  const star = (W.star = {
    home: true,
    ok: true,
    far: false,
    fzTo: 0,
    u: 22,
    con1: 3,
    sel: -1,
    word: -1,
    wv: null,
    realms: [{ M: [1, 2, 3] }],
  });
  const env = {
    W,
    star,
    S: { F: 333, dead: false },
    cam: { a: 0.67, yaw: { x: 0.1 } },
    STAR_R: 3200,
    HOME_U: 31,
    eyeGoal: () => aim,
    starFlyTo: (e, a, p, lf, fz) => {
      star.fzTo = fz || 0;
      trace.push([Array.from(e), a, p, lf, fz || 0]);
    },
    sproj: (v, o, out) => {
      out[0] = v[0] * 2;
      out[1] = v[1] * 3;
      return true;
    },
  };
  vm.runInNewContext(block, env);
  return { ...env, aim, trace };
}
test('overview opened twice while travelling retains the eye, including its tilt and focal length', () => {
  const { starFar, trace, aim } = fixture();
  starFar(true);
  aim.E.fill(70);
  aim.a = 0;
  starFar(true);
  starFar(false);
  assert.deepEqual(trace.at(-1), [[5, 26, -11], 1.734, -0.471, 6.61, 0]);
  starFar(false);
  assert.notDeepEqual(trace.at(-1)[0], [5, 26, -11]);
});
test('a one-use camera bookmark survives a family dive without claiming a word or grade', () => {
  const { W, trace, star, aim } = fixture();
  aim.fz = 1;
  const back = W.nightBookmark();
  assert.equal(typeof back, 'function');
  star.con1 = 7;
  aim.E[1] = 0;
  aim.lf = 10;
  assert.equal(back(), true);
  assert.equal(star.con1, 3);
  assert.ok(trace.some((a) => a[0] === 'drop' && a[1] === true));
  assert.deepEqual(
    trace.find((a) => Array.isArray(a[0])),
    [[5, 26, -11], 1.734, -0.471, 6.61, 1],
  );
  const calls = trace.length;
  assert.equal(back(), false);
  assert.equal(trace.length, calls);
  for (const key of ['wv', 'sel']) {
    const x = fixture();
    x.star[key] = key === 'wv' ? {} : 0;
    assert.equal(x.W.nightBookmark(), null);
  }
  const other = fixture(),
    f = other.W.nightBookmark();
  other.S.dead = true;
  assert.equal(f(), false);
});
test('the chart sees the engine projection only for real regions and an active world', () => {
  const { W, S } = fixture(),
    out = [0, 0, 0];
  assert.equal(W.nightPoint(0, out), true);
  assert.deepEqual(out, [2, 6, 0]);
  for (const v of [-1, 1, 0.1, null, '0']) assert.equal(W.nightPoint(v, out), false);
  S.dead = true;
  assert.equal(W.nightPoint(0, out), false);
});
test('the chart yields to old labels until installed, shares drawing and key lifetimes', () => {
  assert.match(src, /W\.nightChart\b[^\n]{0,24}sync\(/u);
  assert.match(src, /W\.nightChart\b[^\n]{0,24}key\(e\)/u);
  assert.match(src, /W\.nightChart\b[^\n]{0,24}destroy\(/u);
  assert.match(src, /if \([^)]*st\.fzS > 0\.3[^)]*!W\.nightChart[^)]*\.ready/u);
});
