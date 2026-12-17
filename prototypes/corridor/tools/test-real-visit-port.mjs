// Protect the isolated VM ports. The full navigation suite also exercises
// the actual per-caller state, durable dependencies and hidden article rules.
import { readFileSync } from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRadicalVisits } from '../modules/radical-room.mjs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
test('every room-render and Back fixture supplies the real, fresh empty visit controller',()=>{
  const ports=[];
  for(const [file,minimum] of [['test-navigation-returns.mjs',2],['srs-hooks-corridor-layer.mjs',1]]) {
    const src=read(file);
    assert.match(src,/import \{ createRadicalVisits \} from '\.\.\/modules\/radical-room\.mjs'/);
    const fields=[...src.matchAll(/^\s*radicalVisits:\s*(.*),\s*$/gm)];
    assert.equal(fields.length,minimum);
    for(const [,body] of fields) {
      assert.match(body,/^createRadicalVisits\(\{\}\)$/);
      const v=vm.runInNewContext(body,{createRadicalVisits});
      assert.equal(v.depart({t:'word'}),undefined);
      v.sync();v.discard();
      ports.push(v);
    }
  }
  assert.equal(new Set(ports).size,ports.length);
});
test('library visibility probes use the application’s authored declarations and require the source proof',()=>{
  const src=read('test-library-visibility.mjs');
  assert.match(src,/import \{ fixtureSource \} from '\.\/corridor-fixture-source\.mjs'/);
  assert.match(src,/const source = fixtureSource\(fileURLToPath\(new URL\('\.\.\/?', import\.meta\.url\)\)\);/);
  assert.match(src,/assert\(proof, 'KAIRO_LIBRARY_SOURCE_PROOF required'\)/);
  assert.match(src,/assert\.equal\(visible\.length, 57\)/);
  assert.match(src,/assert\.equal\(c\.D\.passages\.filter\(p => !c\.D\.libraryDiscoverable\(p\)\)\.length, 99\)/);
});
