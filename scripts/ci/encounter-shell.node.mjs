import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { CORRIDOR_REQUIRED_ROOTS as files } from '../corridor-assets.mjs';
const read = (f) =>
  readFileSync(new URL('../../prototypes/corridor/' + f, import.meta.url), 'utf8');
const shell = read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1];
test('paper and cross-text surfaces ship and resolve on a staged offline return', () => {
  const styles = ['rooms/paper-quest.css', 'rooms/page-light.css'];
  const modules = [
    'paper-quest',
    'page-light',
    'second-encounter',
    'reading-leaves',
    'reading-light',
    'encounter-library',
    'encounter-evidence',
    'encounter-pairs',
  ].map((n) => 'modules/' + n + '.mjs');
  for (const file of [...styles, ...modules, 'data/encounter-index.json']) {
    assert.equal(shell.split("'" + file + "'").length, 2, file);
    assert.ok(
      files.some((f) => file === f || file.startsWith(f + '/')),
      file,
    );
  }
  for (const style of styles)
    assert.equal(
      read('index.html').split('rel="stylesheet" href="' + style + '"').length,
      2,
      style,
    );
  assert.doesNotMatch(
    shell,
    /data\/articles\/bunki-|sky\/kyoto\/assets|data\/articles\/library-candidates/u,
  );
});
