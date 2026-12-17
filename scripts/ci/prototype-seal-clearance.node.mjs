import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const file = new URL('../../prototypes/corridor/prototype-layer.mjs', import.meta.url);
const source = readFileSync(file, 'utf8');
const zone = source.slice(
  source.indexOf('function fixedChrome('),
  source.indexOf('function schedule()'),
);
const rect = (left, top, width = 44, height = 44) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});
const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const contains = (b, x, y) => x >= b.left && x < b.right && y >= b.top && y < b.bottom;

// Synthetic hit stacks model the observed footprints. The topmost page element receives the tap.
function trial(width, height, obstacles, options = {}) {
  const { reportY = height - 52, sky = null, open = false, lifted = false } = options;
  const styles = {},
    body = { childNodes: [] };
  function element(box, kind = 'button', position = 'fixed') {
    const n = {
      position,
      childNodes: [],
      parentElement: body,
      isConnected: true,
      hidden: false,
      offsetWidth: box.width,
      offsetHeight: box.height,
      getBoundingClientRect: () => box,
      closest: (selector) => (selector.includes(kind) ? n : null),
    };
    return n;
  }
  const controls = obstacles.map((args) => element(...args));
  const report = element(rect(width - 48, reportY));
  const opener = element(rect(width - 48, height - 102));
  const intro = { hidden: !open, offsetHeight: open ? 44 : 0 };
  const rail = {
    dataset: {},
    style: {
      setProperty: (k, v) => {
        styles[k] = parseFloat(v);
      },
    },
  };
  const root = { parentElement: body, contains: (n) => n === opener || n === rail };
  const sw = sky ? element(sky) : null;
  const page = [...controls, report, ...(sw ? [sw] : [])];
  const document = {
    body,
    documentElement: { dataset: { room: 'reader' } },
    querySelector: (s) => (s.endsWith('.br-rail') ? report : s === '#bunki-sky-switch' ? sw : null),
    createRange: () => ({}),
    elementsFromPoint: (x, y) => [
      opener,
      ...page.filter((n) => contains(n.getBoundingClientRect(), x, y)),
      body,
    ],
  };
  const getComputedStyle = (n) => ({
    position: n.position,
    visibility: 'visible',
    display: 'flex',
    opacity: '1',
  });
  const context = {
    innerWidth: width,
    innerHeight: height,
    root,
    rail,
    opener,
    document,
    getComputedStyle,
  };
  // Match the declaration-only host in tools/prototype-button-clear-of-count.test.mjs.
  const code = lifted
    ? zone.match(/^function (?:fixedChrome|appUnder|place)\([\s\S]*?^}/gm).join('\n')
    : zone;
  if (!lifted) context.intro = intro;
  vm.runInNewContext(code + '\nplace();', context, { timeout: 500 });
  const seal = rect(
    width - styles['--pl-right'] - 44,
    rail.dataset.plAt === 'top' ? styles['--pl-top'] : height - styles['--pl-bottom'] - 44,
  );
  assert.ok(
    seal.left >= 0 && seal.top >= 0 && seal.right <= width && seal.bottom <= height,
    JSON.stringify(seal),
  );
  for (const control of page) {
    const box = control.getBoundingClientRect();
    assert.ok(!hit(seal, box), JSON.stringify({ seal, box }));
  }
  return seal;
}

for (const [w, h] of [
  [320, 640],
  [390, 844],
  [430, 892],
]) {
  const sky = rect(10, h - 176, 103, 44);
  const chips = [[rect(w - 79, h - 115, w === 320 ? 66 : 79, 44)]];
  test('collapsed seal clears the edge of the street controls ' + w, () => {
    const seal = trial(w, h, chips, { sky });
    assert.ok(seal.bottom < h - 115);
  });
  test('opening notice retains at least 8px above the whole street row ' + w, () => {
    const seal = trial(w, h, chips, { sky, open: true });
    assert.ok(seal.bottom <= sky.top - 8);
  });
  test('clear collapsed seal stays put with a switch on the opposite edge ' + w, () => {
    assert.deepEqual(trial(w, h, [], { sky }), rect(w - 48, h - 102));
  });
}
test('reader settings in the scrolling article at 320', () => {
  trial(320, 640, [[rect(268, 462), 'button', 'static'], [rect(272, 532)]]);
});
test('desktop reader clears Layers after the first step', () => {
  trial(1728, 1050, [[rect(1668, 930)], [rect(1666, 989, 62, 61)]]);
});
test('word sheet clears the Colour theme control at the edge of the upper rail', () => {
  const seal = trial(390, 844, [[rect(334, 49), 'button', 'sticky']], { reportY: 50 });
  assert.equal(seal.top, 50);
});
test('Learn clears stacked scrolling actions including the last two deck rows', () => {
  const rows = Array.from({ length: 6 }, (_, i) => [
    rect(25, 440 + 62 * i, 340, 60),
    'button',
    'static',
  ]);
  trial(390, 844, rows);
});
for (const kind of ['button', 'a[href]', 'input', 'summary', 'select']) {
  test('corner-only contact with ' + kind + ' is not safe', () => {
    trial(412, 827, [[rect(324, 680, 42, 48), kind, 'relative']]);
  });
}
test('the lifted upper rail still clears a control without module globals', () => {
  const seal = trial(390, 844, [[rect(306, 0, 32)]], { reportY: 0, lifted: true });
  assert.equal(seal.top, 0);
});
test('a full upper chooser still sends the lifted seal to the foot', () => {
  const stones = [45, 95, 145, 195, 245, 295].map((x) => [rect(x, 95)]);
  const seal = trial(390, 844, stones, { reportY: 86, lifted: true });
  assert.ok(seal.top > 422);
});
