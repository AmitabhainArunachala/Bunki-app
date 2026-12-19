import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const layer = (extension) =>
  readFileSync(
    new URL('../../prototypes/corridor/prototype-layer.' + extension, import.meta.url),
    'utf8',
  );
const code = layer('mjs');
const run = code.slice(code.indexOf('function fixedChrome('), code.indexOf('function schedule()'));
function fixture(view = 'drift', width = 320) {
  const make = (x, y, w, h) => {
    const rect = { x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h };
    return {
      getBoundingClientRect: () => rect,
      closest: () => null,
      childNodes: [],
      offsetWidth: w,
      offsetHeight: h,
      dataset: {},
      isConnected: true,
      hidden: false,
    };
  };
  const host = make(0, 0, width, 500),
    report = make(width - 50, 515, 44, 44);
  const rail = make(0, 0, 244, 44),
    intro = make(0, 0, 192, 44),
    opener = make(0, 0, 44, 44);
  const styles = {};
  rail.style = {
    setProperty(k, v) {
      styles[k] = parseFloat(v);
    },
    removeProperty(k) {
      delete styles[k];
    },
  };
  const body = { dataset: { view } },
    root = { parentElement: body, contains: (node) => node === opener };
  const q = (s) =>
    s === '#bunki-sky' ? host : s === '#bunki-reports-root .br-rail' ? report : null;
  const document = {
    body,
    documentElement: { dataset: { room: 'sky', bunkiSky: '1' } },
    querySelector: q,
    getElementById: (id) => q('#' + id),
    elementsFromPoint: () => [opener, host, body],
  };
  const script = {
    root,
    rail,
    intro,
    opener,
    document,
    innerWidth: width,
    innerHeight: 568,
    getComputedStyle: () => ({ position: 'fixed', visibility: 'visible', display: 'flex' }),
  };
  vm.runInNewContext(run, script);
  return { ...script, host, make, styles };
}
test('open shadow controls, including nested controls, stop the seal', () => {
  const { host, make, appUnder } = fixture(),
    el = make(270, 333, 40, 50),
    nested = make(0, 0, 320, 440);
  el.closest = () => el;
  host.shadowRoot = { elementFromPoint: () => nested };
  nested.shadowRoot = { elementFromPoint: (x, y) => (x > 265 && y > 330 ? el : nested) };
  assert.equal(
    appUnder({ left: 266, top: 336, width: 44, height: 44 }, 'button'),
    el.getBoundingClientRect(),
  );
  assert.equal(appUnder({ left: 2, top: 12, width: 44, height: 44 }, 'button'), null);
  host.shadowRoot = {};
  assert.doesNotThrow(() => appUnder({ left: 270, top: 340, width: 44, height: 44 }, 'button'));
});
for (const width of [320, 390, 810])
  test('empty upper left keeps the sky and captions clear at ' + width, () => {
    const { place, styles, rail, intro } = fixture('drift', width);
    for (const hidden of [false, true]) {
      intro.hidden = hidden;
      place();
      assert.equal(rail.dataset.plAt, 'sky');
      assert.ok(styles['--pl-top'] >= 0 && styles['--pl-top'] <= 24);
      assert.ok(styles['--pl-right'] >= width - 66 && styles['--pl-right'] <= width - 44);
    }
    assert.match(layer('css'), /data-pl-at=['"]sky['"]/u);
  });
test('a covered corner and another room keep their normal placement', () => {
  for (const view of ['drift', 'reader']) {
    const { place, host, rail, make } = fixture(view);
    const entry = make(4, 2, 50, 60);
    entry.closest = () => entry;
    if (view === 'drift')
      host.shadowRoot = { elementFromPoint: (x, y) => (x < 57 && y < 63 ? entry : null) };
    place();
    assert.notEqual(rail.dataset.plAt, 'sky');
  }
});
