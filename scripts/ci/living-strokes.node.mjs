import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = (p) =>
  readFileSync(new URL('../../prototypes/corridor/living-world/' + p, import.meta.url), 'utf8');
const room = source('lw-modal.mjs');
const engine = source('lw-gl.mjs');
const api = () => import('../../prototypes/corridor/living-world/lw-strokes.mjs');
const paths = ['M10,15 25,80', 'M18 9c4 6 7 8 9 0', 'M51 19L77 100'];
test('The ordered strokes are a first-class local route when graphics are unavailable', () => {
  assert.match(room, /inkOnly\s*=\s*!craftGL\.ok/u);
  assert.match(room, /const lit = onPage && host\.describePart\?\.\(k\.char\);/u);
  assert.match(room, /setDynamicKanji\(k\.char, paths, lit\?\.left \? lit\.strokes : null,/u);
  assert.match(engine, /radChar === null \? null/u);
  assert.match(engine, /radStrokeCount === null/u);
  assert.match(room, /webglcontextlost/u);
  assert.match(room, /strokeReader\(inkMount, shown, paths/u);
});
test('A partial or missing sequence never pretends to establish stroke order', async () => {
  const { strokePaths } = await api();
  for (const bad of [undefined, {}, [], [null], [''], ['Z'], ['M2 3<>'], [paths[0], 42]])
    assert.deepEqual(strokePaths(bad), []);
  assert.deepEqual(strokePaths(paths), paths);
});
test('Trace forward and backwards through a stroke boundary without a skipped or invented stroke', async () => {
  const { strokePosition } = await api();
  for (const [v, index, part] of [
    [-5, -1, 0],
    [0, -1, 0],
    [0.06, 0, 0.06],
    [1, 0, 1],
    [1.97, 1, 0.97],
    [2, 1, 1],
    [2.05, 2, 0.05],
    [1.99, 1, 0.99],
    [3, 2, 1],
    [40, 2, 1],
  ]) {
    const p = strokePosition(v, 3);
    assert.equal(p.index, index);
    assert.ok(Math.abs(p.fraction - part) < 1e-6);
  }
});
class El {
  constructor(tag) {
    this.tag = tag;
    this.style = {};
    this.attrs = {};
    this.children = [];
    this.handlers = {};
  }
  append(...children) {
    this.children.push(...children);
  }
  replaceChildren(...children) {
    this.children = children;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  addEventListener(k, f) {
    this.handlers[k] = f;
  }
  getTotalLength() {
    return 42;
  }
  getPointAtLength(n) {
    assert.ok(n >= 0 && n <= 42);
    return { x: n + 11, y: 14 };
  }
}
test('A single stroke is touchable, keyboard reversible and replaceable by plain type, without a review or player', async (t) => {
  const { strokeReader } = await api();
  const old = globalThis.document;
  globalThis.document = {
    createElement: (name) => new El(name),
    createElementNS: (_, name) => new El(name),
  };
  t.after(() => {
    if (!old) delete globalThis.document;
    else globalThis.document = old;
  });
  const page = new El('div');
  const mark = strokeReader(page, '川', paths, (ja) => ja);
  const [body, control] = page.children,
    [paper] = body.children;
  const [, guide, ink, bead] = paper.children;
  const [, slider, reset] = control.children;
  assert.equal(slider.type, 'range');
  assert.equal(bead.attrs.visibility, 'hidden');
  paper.handlers.click({ target: guide.children[1] });
  assert.equal(mark.value(), 2);
  assert.equal(ink.children[2].attrs.visibility, 'hidden');
  assert.equal(slider.attrs['aria-valuetext'], '2画目 / 3画');
  slider.valueAsNumber = 1.25;
  slider.handlers.input();
  assert.equal(bead.attrs.cx, '21.5');
  assert.equal(ink.children[1].attrs['stroke-dasharray'], '0.25 1');
  for (const [key, want] of [
    ['ArrowLeft', 1],
    ['ArrowRight', 2],
    ['End', 3],
    ['Home', 0],
  ]) {
    const e = {
      key,
      preventDefault() {
        this.prevented = true;
      },
      stopPropagation() {
        this.stopped = true;
      },
    };
    slider.handlers.keydown(e);
    assert.ok(e.stopped && e.prevented);
    assert.equal(mark.value(), want);
  }
  reset.handlers.click();
  assert.equal(mark.value(), 0);
  assert.ok(ink.children.every((p) => p.attrs.visibility === 'visible'));
  strokeReader(page, '森', paths, null, 2.5);
  assert.equal(page.children[1].children[1].value, '2.5');
  strokeReader(page, '林', [], null);
  assert.equal(page.children.length, 1);
  assert.equal(page.children[0].children[0].textContent, '林');
});
