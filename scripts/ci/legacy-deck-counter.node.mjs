import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(
  new URL('../../prototypes/corridor/rooms/cards.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');
const base = readFileSync(
  new URL('../../prototypes/corridor/editorial.css', import.meta.url),
  'utf8',
);
const [control] =
  base.match(
    /body:has\(#bunki-look-seal\):has\(#bunki-reports-root \.br-rail\) #app \.kp-top-study\[data-bar=['"]deck['"]\]/g,
  ) || [];
// Bound to the simple selectors in these two sheets. Browser geometry is checked separately.
const ids = (s) => s.match(/#[\w-]+/g) || [];
const reservation = [
  ...css.matchAll(
    /([^{}]+)\{([^{}]*padding-right:\s*calc\(152px \+ env\(safe-area-inset-right, 0px\)\);[^{}]*)\}/g,
  ),
]
  .flatMap((m) => m[1].split(/,(?![^()]*\))/))
  .filter((s) => s.includes('.kp-top-study'));
test('control and deck rule both present', () => {
  assert.equal(ids(control).length, 3);
  assert.ok(reservation.length);
});
test('44px trial, look and report controls keep their room in the presence of the editorial rule', () => {
  assert.ok(
    reservation.some(
      (s) =>
        s.includes('data-room=') &&
        s.includes('deckplay') &&
        s.includes('.kp-study') &&
        s.includes('data-bar=') &&
        !/:where\(|:is\(|:not\(/.test(s) &&
        ids(s).some((id) =>
          ['#bunki-reports-root', '#bunki-look-seal', '#bunki-prototype-root'].includes(id),
        ) &&
        ids(s).length >= ids(control).length &&
        s.includes('#app') &&
        new Set(ids(s)).size >= 2,
    ),
    reservation.join('\n'),
  );
});
