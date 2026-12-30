/* global URL, process */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const source = readFileSync(
  new URL('../prototypes/corridor/poster/poster-canvas.mjs', import.meta.url),
  'utf8',
);
function slice(from, to) {
  const a = source.indexOf(from),
    b = source.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, from);
  return source.slice(a, b);
}

// Exercise production input handlers and actual card geometry. No browser, timer or drawing loop.
function grid() {
  const events = {},
    selected = [],
    environment = {
      selectedChar: '文',
      relationLens: 'words',
      relationFocusChar: '文',
      relationMap: new Map([...'化章作字学法句論'].map((ch) => [ch, { label: '文' + ch }])),
      dataRef: { byChar: new Map([...'文化章作字学法句論'].map((char) => [char, { char }])) },
      tileByChar: new Map(),
      elevCards: [],
      elevMaxScrollY: 0,
      elevScrollY: 0,
      elevatedMode: true,
      elevProg: 1,
      vw: 320,
      vh: 450,
      cam: { x: 82, tx: 82, y: 100, ty: 100, zoom: 1.75, tZoom: 1.75, minZoom: 0.2, maxZoom: 6 },
      sheet: { w: 900, h: 900 },
      ptrs: new Map(),
      drag: null,
      pinchDist: 0,
      mouseSx: 0,
      mouseSy: 0,
      elevHoverChar: null,
      canvas: {
        classList: { add() {}, remove() {} },
        style: {},
        addEventListener: (k, f) => {
          events[k] = f;
        },
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
      },
      clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
      callbacks: { onSelect: (c) => selected.push(c) },
      selected,
      recomputeRelations() {},
      scheduleDraw() {},
      setElevated(v) {
        environment.elevatedMode = v;
      },
    };
  vm.runInNewContext(
    [
      slice('  function layoutElevatedCards()', '  function setElevated('),
      slice('  function hitTestElevated(', '  function hitTest('),
      slice("  canvas.addEventListener('pointerdown'", "  canvas.addEventListener('dblclick'"),
      'this.camera = ({' + slice('    getCamera:', '    setLayout,') + '});layoutElevatedCards();',
    ].join('\n'),
    environment,
  );
  function finger(type, x, y, id = 1) {
    events['pointer' + type]({
      type: 'pointer' + type,
      clientX: x,
      clientY: y,
      pointerId: id,
      pointerType: 'touch',
      button: 0,
    });
  }
  return { env: environment, finger };
}

test('swipe reaches last row without panning the underlying wall or tapping the first card', () => {
  const { env, finger } = grid();
  const first = env.elevCards[1],
    last = env.elevCards.at(-1);
  assert.ok(env.elevMaxScrollY > 220 && last.y > env.vh);
  finger('down', first.x, first.y);
  finger('move', first.x, first.y - 118);
  finger('up', first.x, first.y - 118);
  assert.equal(env.elevScrollY, 118);
  assert.deepEqual(env.selected, []);
  assert.ok(env.elevatedMode);
  const snap = env.camera.getCamera();
  assert.equal(snap.elevScrollY, 118);
  finger('down', first.x, first.y);
  finger('move', first.x, -1200);
  finger('up', first.x, -1200);
  assert.equal(env.elevScrollY, env.elevMaxScrollY);
  assert.ok(last.y - env.elevScrollY < env.vh - 10);
  assert.equal(env.cam.tx, 82);
  assert.equal(env.cam.ty, 100);
  env.camera.setCamera(snap);
  assert.equal(env.elevScrollY, 118);
  env.camera.setCamera({ ...snap, elevScrollY: 1e7 });
  assert.equal(env.elevScrollY, env.elevMaxScrollY);
  env.camera.setCamera({ ...snap, elevScrollY: -10 });
  assert.equal(env.elevScrollY, 0);
  assert.deepEqual(env.selected, []);
  assert.equal(env.ptrs.size, 0);
});

test('tap pivots, canceled drag does not, and the frontmost anchor owns its visible region', () => {
  const { env, finger } = grid();
  const [anchor, first] = env.elevCards;
  env.elevScrollY = first.y - anchor.y;
  assert.equal(env.hitTestElevated(first.x, anchor.y)?.char, anchor.char);
  finger('down', first.x, anchor.y);
  finger('up', first.x, anchor.y);
  assert.deepEqual(env.selected, []);
  env.elevScrollY = 0;
  finger('down', first.x, first.y);
  finger('cancel', first.x, first.y);
  assert.deepEqual(env.selected, []);
  finger('down', first.x, first.y);
  finger('up', first.x, first.y);
  assert.deepEqual(env.selected, [first.char]);
});

test('horizontal motion and multiple fingers cannot select or move the background wall', () => {
  const { env, finger } = grid(),
    first = env.elevCards[1];
  finger('down', first.x, first.y);
  finger('move', first.x + 40, first.y);
  finger('up', first.x + 40, first.y);
  assert.deepEqual(env.selected, []);
  assert.equal(env.elevScrollY, 0);
  finger('down', first.x, first.y);
  finger('down', first.x + 90, first.y, 2);
  finger('move', first.x, first.y - 50);
  finger('up', first.x, first.y - 50);
  finger('up', first.x + 90, first.y, 2);
  assert.deepEqual(env.selected, []);
  assert.equal(env.elevScrollY, 0);
  assert.equal(env.cam.tZoom, 1.75);
  assert.equal(env.cam.ty, 100);
  assert.equal(env.ptrs.size, 0);
});

// The sheet itself: production hit test and pointer handlers over a few kanji in a row, seen from the height asked for.
function sheet({ zoom, touch = true, scale = false }) {
  const events = {},
    opened = [],
    hunted = [];
  const tiles = [...'一七三上下'].map((char, at) => {
    const x = 40 + at * 30;
    return { char, x, y: 70, tx: x, ty: 70, size: 28, tSize: 28 };
  });
  const environment = {
    vw: 390,
    vh: 520,
    cam: { x: 190, tx: 190, y: 200, ty: 200, zoom, tZoom: zoom, minZoom: 0.32, maxZoom: 12 },
    sheet: { w: 380, h: 5900, cell: 28, gridOffsetX: 26, padX: 26, marginTicks: [] },
    sheetMode: scale ? 'scale' : 'wall',
    colorBy: 'mono',
    visibleTiles: tiles,
    tileByChar: new Map(tiles.map((tile) => [tile.char, tile])),
    elevatedMode: false,
    elevProg: 0,
    huntHandler: null,
    selectedChar: null,
    hoverChar: null,
    elevHoverChar: null,
    relationMap: new Map(),
    dataRef: { byChar: new Map() },
    ptrs: new Map(),
    drag: null,
    pinchDist: 0,
    canvas: {
      classList: { add() {}, remove() {} },
      style: {},
      addEventListener: (k, f) => {
        events[k] = f;
      },
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
    },
    clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    callbacks: { onSelect: (char) => opened.push(char) },
    recomputeRelations() {},
    scheduleDraw() {},
  };
  vm.runInNewContext(
    [
      slice('const LEAST_GLYPH', '/** How many kanji'),
      slice('  function screenToWorld(', '  // Compute ONLY'),
      slice('  function stageForTilePx(', '  function invalidateCache('),
      slice('  function hitTest(', '  // === DIRECT CRISP HAND ==='),
      slice("  canvas.addEventListener('pointerdown'", "  canvas.addEventListener('dblclick'"),
    ].join('\n'),
    environment,
  );
  const { cam } = environment;
  const land = () => Object.assign(cam, { x: cam.tx, y: cam.ty, zoom: cam.tZoom });
  const place = (char) => {
    const tile = environment.tileByChar.get(char);
    return [
      (tile.x - cam.x) * cam.zoom + environment.vw / 2,
      (tile.y - cam.y) * cam.zoom + environment.vh / 2,
    ];
  };
  const press = (x, y) => {
    for (const type of touch ? ['down', 'up'] : ['move', 'down', 'up'])
      events['pointer' + type]({
        type: 'pointer' + type,
        clientX: x,
        clientY: y,
        pointerId: 1,
        pointerType: touch ? 'touch' : 'mouse',
        button: 0,
      });
    land();
  };
  return { env: environment, cam, opened, hunted, place, press };
}

test('a tap on a kanji too small to read comes nearer, and the next tap in the same place opens that kanji', () => {
  for (const zoom of [0.32, 0.55, 0.78]) {
    const { cam, opened, place, press } = sheet({ zoom });
    const [x, y] = place('三');
    press(x + 2, y - 2);
    assert.deepEqual(opened, [], `at ${zoom} the first tap opens nothing`);
    assert.ok(28 * cam.zoom >= 44, 'each kanji is as wide as a finger');
    assert.ok(28 * cam.zoom * 0.69 >= 18);
    press(x + 2, y - 2);
    assert.deepEqual(opened, ['三']);
  }
});

test('from afar a tap in the thin gap between two kanji comes nearer too, and one beside the sheet does nothing', () => {
  const { cam, opened, place, press } = sheet({ zoom: 0.32 });
  const [x, y] = place('七');
  press(x + 15 * 0.32, y);
  assert.ok(cam.zoom > 1.5);
  assert.deepEqual(opened, []);
  const other = sheet({ zoom: 0.32 });
  other.press(380, 500);
  assert.equal(other.cam.zoom, 0.32);
});

test('between two kanji that can be read no tap is lost: it opens the nearest, and one beside the sheet opens none', () => {
  // the kanji stand 30 apart and are 28 wide: every place on the way from one to the next
  for (const zoom of [0.97, 1.6])
    for (let step = 0; step <= 30; step += 0.5) {
      const { cam, opened, place, press } = sheet({ zoom });
      const [x, y] = place('七');
      press(x + step * zoom, y);
      assert.equal(opened.length, 1, `${step} of 30 at ${zoom}`);
      if (step < 14) assert.deepEqual(opened, ['七']);
      if (step > 16) assert.deepEqual(opened, ['三']);
      assert.equal(cam.zoom, zoom);
    }
  const { opened, place, press } = sheet({ zoom: 0.97 });
  const [x, y] = place('一');
  press(x - 17 * 0.97, y);
  assert.deepEqual(opened, []);
});

test('a kanji that can be read opens at the first tap, and nothing moves', () => {
  const { cam, opened, place, press } = sheet({ zoom: 0.97 });
  press(...place('上'));
  assert.deepEqual(opened, ['上']);
  assert.equal(cam.zoom, 0.97);
});

test('under a mouse the loupe shows the kanji large enough, so one click opens it', () => {
  const { cam, opened, place, press } = sheet({ zoom: 0.55, touch: false });
  press(...place('下'));
  assert.deepEqual(opened, ['下']);
  assert.equal(cam.zoom, 0.55);
  assert.match(source, /Math\.max\(sz \* lift, 27 \/ z\)/u);
  assert.ok(27 * 0.68 >= 18);
});

test('in the wall hunt an unreadable kanji is not taken for an answer', () => {
  const { env, hunted, opened, place, press } = sheet({ zoom: 0.32 });
  env.huntHandler = (char) => hunted.push(char);
  const spot = place('一');
  press(...spot);
  assert.deepEqual(hunted, []);
  press(...spot);
  assert.deepEqual(hunted, ['一']);
  assert.deepEqual(opened, []);
});

test('on every phone the sheet fits the window with kanji of 18px or more', () => {
  const { phoneColumns } = vm.runInNewContext(
    `${slice('const LEAST_GLYPH', '/** How many kanji')}
     ${slice('export function phoneColumns', 'function hexToRgba(').replace('export ', '')}
     ({ phoneColumns })`,
    { Math },
  );
  for (let vw = 320; vw < 680; vw += 1) {
    const cols = Math.min(14, phoneColumns(vw, 28, 2, 26));
    const wide = Math.max(320, cols * 30 - 2 + 52);
    const zoom = Math.min(1.65, Math.max(0.55, ((vw - 14) / wide) * 0.98));
    assert.ok(28 * zoom * 0.69 >= 17.99, `${vw}px: ${28 * zoom * 0.69}`);
    assert.ok(wide * zoom <= vw, `${vw}px: the sheet is no wider than the window`);
  }
  assert.equal(phoneColumns(390, 28, 2, 26), 11);
});

test('on a phone the lists of colours and of ways to search are not hung on their own buttons, from where they ran out of the window', () => {
  const css = readFileSync(
    new URL('../prototypes/corridor/poster/poster.css', import.meta.url),
    'utf8',
  );
  const phone = css.slice(css.indexOf('@media (max-width: 820px) {\n  .kp-head {'));
  const block = phone.slice(0, phone.indexOf('\n}'));
  assert.match(block, /\.kp-menu-wrap:has\(> \[data-el='pop-color'\]\) \{ position: static; \}/u);
  assert.match(block, /\.kp-search-wrap > \.kp-pop-smode \{ left: auto; right: 0; \}/u);
  assert.match(css, /\.kp-pos-btn > \[lang='ja'\] \{ font-size: 18px; \}/u);
});

test('the sheet is measured again before it is fitted, because the bar beside a level has just taken room', () => {
  const app = readFileSync(
    new URL('../prototypes/corridor/poster/poster-app.mjs', import.meta.url),
    'utf8',
  );
  const render = app.slice(app.indexOf('  function renderPoster('));
  const at = [
    'renderRibbon(',
    'if (autoFit) canvasEngine.resize();',
    'canvasEngine.setLayout(',
  ].map((one) => render.indexOf(one));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], at.join(' '));
});

test('the quick practice stays in the sheet’s room with its way out in sight, and on a small phone the bar gives way to it', () => {
  const css = readFileSync(
    new URL('../prototypes/corridor/poster/poster.css', import.meta.url),
    'utf8',
  );
  assert.match(css, /\.kp-drill-card \{[^}]*max-height: calc\(100% - 26px\); overflow-y: auto;/u);
  assert.match(css, /\.kp-drill-card > \.kp-drill-top \{ position: sticky;/u);
  assert.match(
    css,
    /@media \(max-width: 820px\) and \(max-height: 740px\) \{\s*#bunki-poster-root:has\(\.kp-drill-card:not\(\.is-hidden\)\) \.kp-ribbon \{ display: none; \}/u,
  );
});
