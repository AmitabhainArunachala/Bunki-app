// Parse the static graph in a child process with vm modules enabled. Never evaluate Study.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import vm from 'node:vm';

const root = new URL('../../prototypes/corridor/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const boundaries = JSON.parse(readFileSync(0, 'utf8'));
const required = new Set(boundaries);
for (const path of required) {
  // Voice modules shared with the rest of Bunki are covered by the full
  // browser graph. Keep this fast check on parent Study code and its vendor.
  if (path.startsWith('modules/')) continue;
  const source = new vm.SourceTextModule(read(path), { identifier: path });
  for (const spec of source.dependencySpecifiers ?? source.moduleRequests.map((r) => r.specifier)) {
    assert.match(spec, /^\.{1,2}\/[a-zA-Z0-9_./-]+$/u, path);
    const name = posix.join(posix.dirname(path), spec);
    assert(!name.startsWith('../'), name);
    required.add(name);
  }
}
process.stdout.write(JSON.stringify([...required]));
