import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const window = {};
runInNewContext(
  readFileSync(new URL('../../prototypes/corridor/sky/star6/sky.js', import.meta.url), 'utf8'),
  { window },
);
const { riverLight } = window.BunkiSky.tools;
test('follow the signed 16-bit constellation table used by the mounted world', () => {
  const cons = [{ realm: 0 }, { realm: 1 }, { realm: 5 }, { realm: 3 }];
  const neutral = riverLight(null);
  for (const con of [new Int16Array([3, 0, 2, -1]), [3, 0, 2, -1]]) {
    for (let sel = 0; sel < 3; sel++) {
      const expected = riverLight({ cons, face: con[sel], sel: -1 });
      assert.notDeepEqual(expected, neutral);
      assert.deepEqual(riverLight({ cons, con, sel, face: 1 }), expected);
    }
    assert.deepEqual(riverLight({ cons, con, sel: 3, face: 2 }), neutral);
    assert.deepEqual(riverLight({ cons, con, sel: 4, face: 2 }), neutral);
  }
  for (const con of [{ 0: 1 }, null, '0', ['2'], new DataView(new ArrayBuffer(2))])
    assert.deepEqual(riverLight({ cons, con, sel: 0, face: 2 }), neutral);
});
