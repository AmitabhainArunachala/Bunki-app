import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { installPaintedHubProbe } from './painted-hub-probe.mjs';

test('a private dive can target only a labelled, visible sprite from the current Drift frame', () => {
  class Canvas {
    constructor(id) { this.id = id; this.width = this.height = 96; }
  }
  class Context {
    constructor(id) { this.canvas = new Canvas(id); this.globalAlpha = 1; }
    fillText(label) { this.canvas.ink = label; }
    drawImage(source) { this.canvas.ink = source.ink; }
    clearRect() { this.canvas.ink = ''; }
  }
  const window = { CanvasRenderingContext2D: Context, HTMLCanvasElement: Canvas };
  runInNewContext(`(${installPaintedHubProbe})();`, { window, performance: { now: () => 24 } });
  const hubs = window.__paintedDriftHubs;
  const fx = new Context('fx'), other = new Context('other'), sprite = new Context('');
  const draw = () => fx.drawImage(sprite.canvas, 10, 50, 57, 57);
  draw();
  assert.equal(hubs.length, 0, 'no label while the font is missing');
  sprite.fillText('日', 48, 76);
  fx.globalAlpha = 0.039;
  draw();
  assert.equal(fx.canvas.ink, '日', 'the probe never suppresses a draw');
  assert.equal(hubs.length, 0, 'the almost hidden sun is unavailable');
  fx.globalAlpha = 0.04;
  draw();
  other.drawImage(sprite.canvas, 10, 50, 57, 57);
  other.clearRect(0, 0, 390, 844);
  assert.deepEqual(Array.from(hubs, h => ({ ...h })), [
    { label: '日', alpha: 0.04, at: 24, x: 38.5, y: 78.5, hubY: 75 },
  ]);
  fx.clearRect(0, 0, 390, 844);
  assert.equal(fx.canvas.ink, '');
  assert.equal(hubs.length, 0, 'clearing #fx retires the previous hit even in the same millisecond');
  fx.drawImage(sprite.canvas, 110, 150, 57, 57);
  assert.equal(hubs.length, 1);
  assert.equal(hubs[0].x, 138.5);
});
