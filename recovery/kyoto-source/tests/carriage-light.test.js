import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {
  COACH, WINDOW_V, WINDOW_Y, closestCarOffset, trainPosition,
  receiver, carriageLight, catchLetter, carriageGLSL,
} from '../src/carriage-light.js';

const city = readFileSync(new URL('../src/city.js', import.meta.url), 'utf8');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, [a, b].join(' vs '));

test('five 12.2 m bodies, four unlit 40 cm couplings, no ghost cars', () => {
  assert.equal(COACH.halfCount, 2);
  near(COACH.length, 12.2);
  near(COACH.pitch, 12.6);
  for (const x of [-18, 0, 8.75]) {
    for (const offset of [-25.2, -12.6, 0, 12.6, 25.2]) {
      for (const d of [0, 3.6, 4.1, 4.85, 5.6, 6.1, 6.29]) {
        const u = Math.min(1, Math.max(0, (6.1 - d) / 2.5));
        for (const side of [-1, 1]) {
          const dx = offset + d * side;
          near(closestCarOffset(dx), offset);
          near(carriageLight(x, x + dx), u * u * (3 - 2 * u));
        }
      }
    }
    for (const dx of [-37.8, -31.3, -18.9, -6.3, 6.3, 18.9, 31.3, 37.8]) near(carriageLight(x, x + dx), 0);
  }
});

test('projected shop ink has a bounded, non-compounding return, stationary in still mode', () => {
  const ink = {r:1, g:0.8, b:0.5, setRGB(r, g, b) { Object.assign(this, {r, g, b}); }};
  const map = {};
  const light = catchLetter({map, emissiveMap:map, emissive:ink}, 3, 14, -76.75);
  const {sampleX, strength} = receiver(3, 14, -76.75);
  near(sampleX, -3 * 34.75 / 56);
  assert.ok(strength > 0 && strength < receiver(3, -35, -76.75).strength);
  near(trainPosition(0, false), -18);
  near(trainPosition(148 / 5.8, false), -18);
  for (let frame = 0; frame <= 1600; frame++) {
    const t = frame / 60;
    near(trainPosition(t, true), 0);
    light(trainPosition(t, true), 1);
    near(ink.r, 1 + 0.18 * strength);
    near(ink.g, 0.8 * (1 + 0.095 * strength));
    near(ink.b, 0.5 * (1 + 0.026 * strength));
  }
  light(sampleX + 6.3, 1); near(ink.r, 1);
  light(sampleX, 0); near(ink.r, 1);
  for (const k of ['streetMat', 'parallaxInteriorMats[i]']) assert.ok(city.includes(k + '.uniforms.uTime.value = reducedMotion ? 0 : t'));
});

test('shop and stone shaders share the face plane and the same seven painted windows', () => {
  near(WINDOW_V, 1 - 44 / 128);
  near(WINDOW_Y, 2.95 * (WINDOW_V - 0.5));
  for (const name of ['createParallaxInteriorMaterial', 'createWetCobblestoneMaterial']) {
    const start = city.indexOf('function ' + name);
    const fn = city.slice(start, city.indexOf('\n}\n', start) + 2);
    const THREE = { Color: class {}, ShaderMaterial: class {constructor(arg) { Object.assign(this, arg); }} };
    const shader = runInNewContext('(' + fn + ')().fragmentShader', {THREE, carriageGLSL});
    assert.equal(shader.split('textureLod(uCoachMap,').length, 2);
    assert.ok(shader.includes('vec2(u, 0.65625)') && shader.includes('coachImage(vWorldPos,'));
    assert.ok(shader.includes('ray.z >= -0.03') && shader.includes('abs(dx) >= 31.30'));
    assert.equal(shader.split('{').length, shader.split('}').length);
    assert.equal(shader.split('(').length, shader.split(')').length);
  }
});

test('unchanged ink calls and no added draw objects', () => {
  const calls = city.split('\n').filter(line => line.includes('drawSignInk(')).join('\n');
  assert.equal(createHash('sha256').update(calls).digest('hex'), 'c1363bc961e58005f9428ed7671f7485d1cdc6d9234f832b997aab874d1ea87d');
  for (const [type, n] of Object.entries({PointLight:3, Sprite:9, Mesh:102})) {
    assert.equal(city.split('new THREE.' + type + '(').length - 1, n);
  }
});
