import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(
  new URL('../../prototypes/corridor/poster/poster-canvas.mjs', import.meta.url),
  'utf8',
);
const start = source.indexOf('function fitToScreen('),
  stop = source.indexOf('function zoomBy(', start);
assert.ok(start >= 0 && stop > start);
function fit(vw, vh, fullscreenMode, sheet, sheetMode = 'wall') {
  const calls = [];
  const cam = {};
  const run = runInNewContext(source.slice(start, stop) + '\nfitToScreen;', {
    vw,
    vh,
    fullscreenMode,
    sheet,
    cam,
    sheetMode,
    clamp: (x, l, h) => Math.max(l, Math.min(x, h)),
    scheduleDraw() {
      calls.push('draw');
    },
  });
  run(false);
  assert.deepEqual(calls, ['draw']);
  assert.equal(cam.tx, cam.x);
  assert.equal(cam.ty, cam.y);
  assert.equal(cam.zoom, cam.tZoom);
  return cam;
}
test('the desktop sheet uses the margin it no longer shares with the old toolbar', () => {
  const sheet = { w: 1980, h: 1152 },
    h = 624;
  const c = fit(1280, h, false, sheet);
  assert.equal(c.x, sheet.w / 2);
  assert.equal(c.y, sheet.h / 2);
  const height = c.zoom * sheet.h;
  assert.ok(Math.abs(height - (h - 36)) < 0.01);
  const before = h + 49 - 84;
  assert.ok(Math.abs(height - before) < 1.1, 'the new toolbar shrank the drawing');
  assert.ok(c.zoom * sheet.w <= 1280 - 58);
});
test('width-limited, portrait, grouped and fullscreen retain their separate fits', () => {
  const wide = { w: 2100, h: 750 },
    tall = { w: 454, h: 3360 };
  assert.equal(fit(900, 740, false, wide).zoom, (900 - 58) / wide.w);
  for (const full of [true, false]) {
    const c = fit(320, 371, full, tall);
    const z = ((320 - (full ? 8 : 14)) / tall.w) * 0.98;
    assert.ok(Math.abs(c.zoom - z) < 1e-7);
    assert.ok(Math.abs(c.y - ((371 * 0.5) / z - (full ? 0 : 12))) < 1e-7);
  }
  const q = fit(900, 640, false, { w: 1040, h: 3600 }, 'grouped');
  assert.ok(Math.abs(q.zoom - ((900 - 58) / 1040) * 0.98) < 1e-7);
  const full = fit(1280, 740, true, wide);
  assert.equal(full.zoom, (1280 - 8) / wide.w);
});
