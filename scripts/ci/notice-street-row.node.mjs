import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const src = readFileSync(
  new URL('../../prototypes/corridor/prototype-layer.mjs', import.meta.url),
  'utf8',
);
const section = src.slice(src.indexOf('function fixedChrome('), src.indexOf('function schedule()'));
const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  x: left,
  y: top,
  right: left + width,
  bottom: top + height,
});
function trial(w, h, mode = 'open') {
  const styles = {},
    right = 6;
  const el = (r) => ({
    getBoundingClientRect: () => r,
    closest: () => null,
    hidden: false,
    isConnected: true,
    offsetWidth: r.width,
    offsetHeight: r.height,
  });
  const report = el(rect(w - right - 44, h - 60, 44, 44)),
    base = 66;
  const opener = el(rect(w - right - 44, h - base - 44, 44, 44));
  const intro = el(rect(w - right - 250, h - base - 44, 198, 44));
  intro.hidden = mode === 'closed';
  const rail = el(
    intro.hidden ? opener.getBoundingClientRect() : rect(w - right - 250, h - base - 44, 250, 44),
  );
  rail.dataset = {};
  rail.style = {
    setProperty(k, v) {
      styles[k] = parseFloat(v);
    },
  };
  const sw =
    mode === 'absent'
      ? null
      : el(
          mode === 'hidden'
            ? rect(0, 0, 0, 0)
            : mode === 'above'
              ? rect(w - 161, 8, 101, 44)
              : mode === 'near'
                ? rect(w - 169, h - 65, 94, 44)
                : rect(7, h - 121, 85, 44),
        );
  const body = {},
    root = { parentElement: body, contains: () => false };
  const querySelector = (s) =>
    s === '#bunki-sky-switch' ? sw : s === '#bunki-reports-root .br-rail' ? report : null;
  const document = {
    body,
    documentElement: { dataset: { room: 'sky' } },
    querySelector,
    getElementById: (id) => querySelector('#' + id),
    elementsFromPoint: () => [],
  };
  const api = {
    root,
    rail,
    intro,
    opener,
    document,
    innerWidth: w,
    innerHeight: h,
    getComputedStyle: () => ({ position: 'fixed', visibility: 'visible', display: 'flex' }),
  };
  vm.runInNewContext(section + '\nplace();', api);
  return { bottom: styles['--pl-bottom'], top: sw?.getBoundingClientRect().top, base };
}
for (const [w, h] of [
  [390, 844],
  [430, 900],
  [1728, 1050],
]) {
  for (const mode of ['open', 'near'])
    test('street row protected ' + mode + ' ' + w, () => {
      const { bottom, top } = trial(w, h, mode);
      assert.ok(h - bottom <= top - 8 && h - bottom - 44 >= 0, JSON.stringify({ bottom, top }));
    });
  for (const mode of ['closed', 'absent', 'above', 'hidden'])
    test('outside visible notice ' + w + ' ' + mode, () => {
      const { bottom, base } = trial(w, h, mode);
      assert.equal(bottom, base);
    });
}
