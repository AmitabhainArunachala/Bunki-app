import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source = readFileSync(
  new URL('../../prototypes/corridor/prototype-layer.mjs', import.meta.url),
  'utf8',
);
const zone = source.slice(
  source.indexOf('function fixedChrome('),
  source.indexOf('function schedule()'),
);
function landing(width, sky, busy) {
  const body = { dataset: { view: 'drift' } },
    height = 688,
    styles = {};
  const box = (left, top, width = 44, height = 44) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  });
  function button(x, y, w = 44, h = 44) {
    const el = {
      hidden: false,
      isConnected: true,
      childNodes: [],
      closest: () => el,
      getBoundingClientRect: () => box(x, y, w, h),
    };
    return el;
  }
  const mark = button(width / 2 - 22, 12),
    report = button(width - 48, 635);
  const controls = [
    mark,
    button(width - 104, 12),
    button(width - 56, 12),
    button(width / 2 - 68, 12),
    report,
  ];
  if (busy) controls.push(button(8, 12));
  // On a phone the row of words immediately above each other leaves no lane
  // for the 260px notice beside its seal. The top left stays free.
  for (let y = 67; y < 624; y += 51) controls.push(button(width - 103, y, 52, 40));
  const rail = {
    dataset: {},
    style: {
      setProperty: (k, v) => {
        styles[k] = parseFloat(v);
      },
    },
    offsetWidth: 260,
  };
  const root = { parentElement: body, contains: (n) => n === rail };
  const document = {
    body,
    documentElement: { dataset: { room: 'door' } },
    querySelector: (s) => {
      if (s.endsWith('.br-rail')) return report;
      if (s === '#bunki-sky') return sky;
      if (s === '#ginga-symbol') return mark;
      return null;
    },
    elementsFromPoint: (x, y) => [
      rail,
      ...controls.filter((b) => {
        const r = b.getBoundingClientRect();
        return x >= r.left && y >= r.top && x < r.right && y < r.bottom;
      }),
      body,
    ],
  };
  vm.runInNewContext(
    zone + '\nplace()',
    {
      innerWidth: width,
      innerHeight: height,
      root,
      rail,
      document,
      opener: button(width - 48, 574),
      intro: { hidden: false, offsetHeight: 44 },
      getComputedStyle: () => ({
        position: 'fixed',
        visibility: 'visible',
        display: 'block',
        opacity: '1',
      }),
    },
    { timeout: 500 },
  );
  return {
    at: rail.dataset.plAt,
    left: width - 44 - styles['--pl-right'],
    top: styles['--pl-top'],
  };
}
for (const width of [320, 390]) {
  for (const sky of [null, { hidden: true }, { hidden: false }])
    test('place notice under free drift seal ' + width + ' ' + (sky?.hidden ?? 'native'), () => {
      assert.deepEqual(landing(width, sky, false), { at: 'sky', left: 8, top: 12 });
    });
  test('do not cover a top-left control ' + width, () =>
    assert.notEqual(landing(width, null, true).at, 'sky'),
  );
}
