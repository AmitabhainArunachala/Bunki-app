import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
test('The requested stroke order remains visible on the quiet reduced motion sheet as well as the lifted overlay', () => {
  const c = css('corridor.css');
  assert.doesNotMatch(
    c,
    /\.stroke-page\[data-minimal='on'\]\[data-chrome='sleeping'\]\s+\.stroke-nums\s*\{[^}]*display:\s*none/,
  );
  assert.match(c, /\.stroke-page\[data-numbers='off'\]\s+\.stroke-nums\s*\{[^}]*display:\s*none/);
  assert.match(
    c,
    /\.stroke-page\[data-living='still'\]\[data-numbers='on'\]\s+\.stroke-stage svg.stroke-canvas\s*\{[^}]*display:\s*block/,
  );
  assert.match(
    c,
    /body:has\(\.stroke-page\[data-numbers='on'\]\)\s+\.stroke-nums-lift\s*\{[^}]*display:\s*block/,
  );
});
test('A diagram guide cannot be mistaken for a completed brush stroke', () => {
  const c = css('poster/poster.css');
  const width = (name) =>
    Number(
      c.match(
        new RegExp('\\.kp-stroke-' + name + ' path\\s*\\{[^}]*stroke-width:\\s*([.0-9]+)'),
      )?.[1],
    );
  assert.ok(width('ghosts') >= 2.4 && width('ghosts') <= width('inks') * 0.8);
  assert.equal(width('inks'), 4.8);
});
