import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(
  new URL('../../prototypes/corridor/sky/mount.mjs', import.meta.url),
  'utf8',
);
const make = src.slice(src.indexOf('function makeHost('), src.indexOf('function clearHost('));
function fixture() {
  const children = [];
  const layer = {
    appendChild(el) {
      return this.insertBefore(el, null);
    },
    insertBefore(el, next) {
      assert.ok(next == null || next.parentNode === this);
      const index = next == null ? children.length : children.indexOf(next);
      children.splice(index, 0, el);
      el.parentNode = this;
      return el;
    },
  };
  const createElement = (tag) => ({
    tag,
    addEventListener() {},
    remove() {
      if (this.parentNode === layer) children.splice(children.indexOf(this), 1);
      this.parentNode = null;
    },
  });
  let style;
  const document = {
    createElement,
    getElementById: (id) => (id === 'bunki-sky-style' ? style : children.find((n) => n.id === id)),
    documentElement: { setAttribute() {} },
    head: {
      appendChild(el) {
        style = el;
      },
    },
  };
  const ctx = { host: null, document, switchEl: null };
  vm.runInNewContext(make, ctx);
  return {
    layer,
    children,
    ctx,
    button: Object.assign(createElement('button'), { id: 'bunki-sky-switch' }),
  };
}
test('the retained switch follows each new sky for the mobile world dock selector', () => {
  const { ctx, layer, children, button } = fixture();
  ctx.makeHost(layer);
  ctx.switchEl = button;
  layer.appendChild(button);
  for (let i = 0; i < 5; i++) {
    const prev = ctx.host;
    prev.remove();
    ctx.host = null;
    ctx.makeHost(layer);
    ctx.makeHost(layer);
    assert.deepEqual(
      children.map((el) => el.id),
      ['bunki-sky', 'bunki-sky-switch'],
    );
    assert.equal(children[1], button);
    assert.notEqual(ctx.host, prev);
    assert.equal(button.parentNode, layer);
  }
});
test('a displaced or detached button never becomes an insertion anchor', () => {
  const { ctx, layer, children, button } = fixture();
  ctx.switchEl = button;
  button.parentNode = {};
  ctx.makeHost(layer);
  assert.deepEqual(
    children.map((el) => el.id),
    ['bunki-sky'],
  );
});
