import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const root = 'prototypes/corridor/sky/';
const shader = readFileSync(root + 'star6/sky.js', 'utf8');
const world = readFileSync(root + 'star7/sky-world.js', 'utf8');
const streets = shader.slice(
  shader.indexOf('const float TAU_TOWN'),
  shader.indexOf('/* one layer of the cloud sea'),
);
const tau = Number(streets.match(/TAU_TOWN\s*=\s*([\d.]+)/)?.[1]);
const unit = (x) => x - Math.floor(x);
const diff = (x, y) => Math.abs(unit(x - y + 0.5) - 0.5);
const near = (x, y, epsilon = 1e-7) => assert.ok(Math.abs(x - y) < epsilon, x + ' against ' + y);
function probe() {
  // Run the scalar GLSL from the production source. Only the xz vector operations
  // need translating. The oracle constructs known 3-D points on the cylinders.
  const body = streets.match(/vec2 townArc\([^)]*\) \{([^}]+)\}/)?.[1];
  assert.ok(body, 'missing district projection');
  const js = body
    .trim()
    .replace(/\bfloat\b/g, 'const')
    .replace(
      'vec2 point = uEye.xz + ray.xz*t;',
      'const point={x:uEye.x+ray.x*t,y:uEye.z+ray.z*t};',
    );
  const math = {
    TAU_TOWN: tau,
    max: Math.max,
    sqrt: Math.sqrt,
    atan: Math.atan2,
    dot: (a, b) => a[0] * b[0] + a[1] * b[1],
    vec2: (...args) => args,
  };
  return runInNewContext('(function(uEye,ray,radius){' + js + '})', math, { timeout: 350 });
}
const vector = (x, y, z) => ({ x, y, z, xz: [x, z] });
const point = (a, r, y) => vector(Math.sin(a) * r, y, Math.cos(a) * r);
const toward = (A, B) => {
  const v = [B.x - A.x, B.y - A.y, B.z - A.z],
    norm = Math.hypot(...v);
  return vector(...v.map((n) => n / norm));
};
function radii() {
  return [...streets.matchAll(/\btownArc\(d,\s*(\d+)\.\)/g)]
    .map((m) => +m[1])
    .concat(
      [...streets.matchAll(/float radius=j==0\?(\d+)\.:\(j==1\?(\d+)\.:(\d+)\.\);/g)].flatMap((m) =>
        m.slice(1, 4).map(Number),
      ),
    );
}
test('the camera sees three distinct streets, one tower and a separate train track', () => {
  near(tau, 2 * Math.PI, 1e-10);
  const r = radii().sort((a, b) => a - b);
  assert.equal(new Set(r).size, 5);
  const orbit = Number(world.match(/\bRE = (\d+)/)?.[1]);
  assert.ok(orbit > 0 && r[0] > orbit + 1500);
  assert.ok(streets.indexOf('tower(lit,') < streets.indexOf('lit=mix(lit,face,'));
  assert.ok(streets.indexOf('lit=mix(lit,face,') < streets.indexOf('float trainX='));
  assert.match(streets, /district>[\d.]+\?3\.:5\./);
  assert.match(streets, /k>=summit\) break/);
});
test('orbit, side light, reversals and seam keep the identical points on their streets', () => {
  const cast = probe();
  for (const r of radii())
    for (const angle of [0, 0.19, 1.7, -2.6, Math.PI - 1e-7, -Math.PI + 1e-7]) {
      const dest = point(angle, r, -783);
      for (const side of [0, 1, 2, 3, 2, 1, 0])
        for (const stand of [0, 2546, 3999]) {
          const eye = point(angle + side * 0.67, stand, 146 - side * 85);
          const [b, y] = cast(eye, toward(eye, dest), r);
          near(diff(b, angle / tau + 0.5), 0);
          near(y, dest.y);
        }
    }
});
test('translation gives nearer eaves greater parallax. Returning exactly undoes it', () => {
  const cast = probe(),
    direction = vector(0, -0.2, 1);
  const rs = radii().sort((a, b) => a - b);
  const shifts = rs.map((r) =>
    [-420, 0, 420, 0, -420].map((x) => cast(vector(x, 0, 0), direction, r)[0] - 0.5),
  );
  shifts.forEach(([l, z, h, z2, l2], i) => {
    near(z, 0);
    near(z, z2);
    near(l, l2);
    near(l, -h);
    assert.ok(h > 0);
    if (i > 0) assert.ok(h < shifts[i - 1][2]);
  });
});
test('houses, pagodas, passing trains, bridge piers and river ripples close around the ring', () => {
  const track = Number(streets.match(/vec2 way=townArc\(d,(\d+)\.\)/)?.[1]);
  const period = streets.match(
    /float trainX=mod\(along-uT\*([\d.]+)\+([\d.]+),TAU_TOWN\*([\d.]+)\/([\d.]+)\);/,
  );
  const pole = streets.match(/float bayPitch=TAU_TOWN\*([\d.]+)\/([\d.]+);/);
  assert.ok(period && pole);
  for (const p of [period.slice(3), pole.slice(1)]) {
    const [r, n] = p.map(Number);
    assert.equal(track, r);
    assert.ok(Number.isInteger(n) && n > 1);
    for (const time of [0, 0.014, 60, 1200.9]) {
      const x = time * Number(period[1]) - Number(period[2]);
      near(diff(x / ((tau * r) / n), (x + tau * r) / ((tau * r) / n)), 0);
    }
  }
  assert.match(streets, /band\(mod\(along,bayPitch\)-\.5\*bayPitch/);
  assert.match(streets, /mod\(floor\(cell\),count\)/);
  assert.match(streets, /mod\(floor\(s\+\.45\),17\.\)/);
  for (const [, cells, period] of streets.matchAll(
    /vnp\(vec2\((?:b|bearing|p\.x)\*(\d+)\.,[^)]+\),(\d+)\.\)/g,
  ))
    assert.equal(cells, period);
  assert.match(streets, /vnp\(vec2\(84\.\*p\.x, .*\),84\.\)/);
});
test('the city falls away in overview. Reduced motion freezes the river and train at source', () => {
  assert.match(shader, /float capital=\(1\.-smoothstep\(\.02,\.60,max\(uOver,uZen\)\)\)/);
  assert.match(shader, /vec3 quarter=townBelow\(c,d,capital,grain\)/);
  assert.match(shader, /c=mix\(c,quarter,page\)/);
  assert.match(streets, /if \(keep < 0\.001 .*return color/);
  const clocks = shader.match(/gl\.uniform1f\(u\.uT,[^)]+\)/g);
  assert.equal(clocks.length, 2);
  for (const c of clocks) assert.match(c, /S\.reduced \? 0 : S\.t/);
  assert.doesNotMatch(streets, /\b(uMouse|uPointer|uScroll|gl_FragCoord|sampler2D)\b/);
});
