import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const read = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8');
const poster = read('poster/poster-app.mjs'),
  sky = read('sky/star7/sky-world.js'),
  wall = read('sky/star7/wall.js');
function posterKey(host, context) {
  const offset = poster.indexOf(
    host + ".addEventListener('keydown', (e) => {",
    poster.indexOf("searchInput.addEventListener('input', runAc)"),
  );
  assert.ok(offset >= 0);
  const listener = poster.slice(offset, poster.indexOf('\n  });', offset) + 6);
  let key;
  vm.runInNewContext(listener, {
    ...context,
    [host]: {
      ...context[host],
      addEventListener: (_, fn) => {
        key = fn;
      },
    },
  });
  return key;
}
function keyEvent(key) {
  return {
    key,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.stopped = true;
    },
  };
}
test('Search Escape dismisses just the local preview, not the Atlas behind it', () => {
  const calls = [];
  const listener = posterKey('searchInput', {
    acBox: { classList: { add: (name) => calls.push(name) } },
    canvasEngine: { setSearchPreview: (value) => calls.push(value) },
    searchInput: { blur: () => calls.push('blur') },
  });
  const key = keyEvent('Escape');
  listener(key);
  assert.deepEqual(calls, ['is-hidden', null, 'blur']);
  assert.ok(key.stopped && key.defaultPrevented);
});
test('The covered poster ignores every key until the Living World dialog leaves', () => {
  let covered = true;
  const context = {
    state: { open: true, fullscreen: true },
    document: {
      getElementById: () => null,
      querySelector: (s) => (s === 'dialog.lw-dialog[open]' && covered ? {} : null),
    },
    root: { querySelector: () => null },
    practice: { isOpen: () => false },
    games: { isOpen: () => false },
    toggleFullscreen: (v) => {
      context.state.fullscreen = v;
    },
  };
  const listener = posterKey('window', context);
  for (const name of ['Escape', 'f', 'g', '/', 'ArrowRight', 'Enter', '+'])
    listener(keyEvent(name));
  assert.equal(context.state.fullscreen, true);
  covered = false;
  listener(keyEvent('Escape'));
  assert.equal(context.state.fullscreen, false);
});
function capture(source, context) {
  const begin = source.indexOf('const onKey = (e) =>');
  const end = source.indexOf("window.addEventListener('keydown', onKey", begin);
  assert.ok(begin > 0 && end > begin);
  return vm.runInNewContext(source.slice(begin, end) + '\nonKey;', context);
}
test('Both Wall views get first refusal over Enter and Escape, even at the shared shadow host', () => {
  let mode = 'wall',
    charts = 0;
  const calls = [];
  const host = {},
    // addEventListener: since ac32a727f (18 Dec) the held bearing's lostpointercapture listener is registered
    // between onKey and its keydown registration (scripts/ci/night-chart.node.mjs reads it there), so the
    // source this test runs registers it too. contains: the Wall asks whether a key's target is in the sky.
    wrap = {
      getRootNode: () => ({ host }),
      getClientRects: () => [{}],
      contains: () => true,
      addEventListener: () => {},
    };
  const context = {
    wrap,
    document: { activeElement: host },
    S: {},
    api: { wall: { mode: () => mode } },
    W: {
      nightChart: {
        key() {
          charts++;
          return true;
        },
      },
    },
    mode,
    picked: 5,
    pick: (i) => calls.push(['pick', i]),
    openPage: (i) => calls.push(['open', i]),
    // The Wall's own field and canvas, which its keys have read since 6f09224c6 (17 Dec, "Bring every
    // kanji within reach on both Walls and return to the same cell"): Escape hands the focus back to the canvas.
    input: {},
    cv: { focus: () => {} },
  };
  const behind = capture(sky, context);
  for (mode of ['wall', 'colour']) {
    for (const name of ['Escape', 'Enter', 'ArrowLeft', '0']) behind(keyEvent(name));
    assert.equal(charts, 0);
    const top = capture(wall, { ...context, mode });
    const open = keyEvent('Enter');
    top(open);
    assert.ok(open.defaultPrevented && open.stopped);
    top({ ...keyEvent('Enter'), isComposing: true });
    top({ ...keyEvent('Enter'), composedPath: () => [{ closest: () => true }] });
    const close = keyEvent('Escape');
    top(close);
    assert.ok(close.defaultPrevented && close.stopped);
  }
  assert.deepEqual(calls, [
    ['open', 5],
    ['pick', -1],
    ['open', 5],
    ['pick', -1],
  ]);
  mode = '';
  behind(keyEvent('Enter'));
  assert.equal(charts, 1);
});
test('The caption has a readable head character and an accessible opener outside the tool column', () => {
  assert.match(wall, /\.wall7-line b \{ font: 800 (?:2[89]|[3-9]\d)px/u);
  assert.match(wall, /\.wall7-line button \{ min-height: 44px/u);
  assert.match(wall, /\.wall7-line \{[^}]*right: 70px/u);
});
