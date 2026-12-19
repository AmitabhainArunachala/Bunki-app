import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {
  FLAGSHIP_WORDS,
  FLAGSHIP_KANJI,
  resolveLivingEntry,
  FAMILY_MEMBERS,
} from '../../prototypes/corridor/living-world/lw-data.mjs';
const src = (file) =>
  readFileSync(new URL('../../prototypes/corridor/' + file, import.meta.url), 'utf8');
const scene = src('living-world/lw-modal.mjs').match(
  /^ {2}function renderScene\(\) \{[^]*?^ {2}\}/m,
)[0];
function sample(entry, ja) {
  const nodes = new Map();
  const el = (id) => {
    if (!nodes.has(id)) nodes.set(id, { classList: { toggle() {} } });
    return nodes.get(id);
  };
  vm.runInNewContext('(' + scene + ')()', {
    el,
    cur: entry,
    FLAGSHIP_KANJI,
    tx: (a, b) => (ja ? a : b),
    wrapJaHtml: (x) => x,
    bgGL: { setPlate() {} },
  });
  assert.equal(el('eq-w').textContent, entry.wordSpec.word);
  assert.equal(el('eq-lk').textContent + el('eq-rk').textContent, entry.wordSpec.word);
  return el('scene-tag').innerHTML;
}
for (const term of [...Object.keys(FLAGSHIP_WORDS), ...Object.keys(FLAGSHIP_KANJI)])
  test('the whole scene discloses only supported structure for ' + term, () => {
    const entry = resolveLivingEntry(term, {}),
      k = entry.kanjiSpec;
    for (const ja of [false, true]) {
      const tag = sample(entry, ja);
      assert.doesNotMatch(tag, /undefined|sound family|音符|音読み/);
      if (entry.wordSpec.word === '組織') {
        assert.ok(tag.includes('糸'));
        assert.doesNotMatch(tag, /[戠且]/);
      } else {
        assert.ok(tag.includes(k.char) && tag.includes(k.spine), tag);
        assert.doesNotMatch(tag, /both|どちら/);
      }
    }
  });
test('sharing a radical never changes the phonetic neighbours', () => {
  assert.ok(!FAMILY_MEMBERS.shiki.includes('組'));
  for (const c of ['織', '職', '識']) assert.ok(FAMILY_MEMBERS.shiki.includes(c));
  assert.equal(FLAGSHIP_KANJI.組.spine, '且');
  const entry = resolveLivingEntry('織', {}),
    wordSpec = { ...entry.wordSpec, word: '未織', parts: [{ char: '未' }, { char: '織' }] };
  assert.doesNotMatch(sample({ ...entry, wordSpec }, false), /both|どちら/);
});
test('the wide Wall caption cannot inherit the phone bottom inset and cover the canvas', () => {
  const css = src('sky/star7/wall.js');
  const base = css.indexOf('.wall7-line { position: absolute;');
  const wide = css.lastIndexOf('.wall7-line { top:');
  assert.ok(base > 0 && wide > base);
  assert.match(css.slice(wide, css.indexOf('}', wide)), /bottom:\s*auto/);
  // The shared button shorthand owns Open's reading size at every width.
  const buttons = Array.from(css.matchAll(/\.wall7-line button\s*\{([^}]*)\}/g), (m) => m[1]);
  const sizes = buttons.filter((b) => /font(-size)?:/.test(b));
  assert.ok(sizes.length > 0);
  for (const b of sizes) assert.match(b, /font: 600 18px\/1\.2|font-size:\s*18px/);
  assert.match(buttons[0], /min-height:\s*44px/);
});
