// Trial only: the 38 children one at a time with the old module, then four at a time with the new one.
import { mkdtempSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const root = resolve('.'), tools = resolve('prototypes/corridor/tools');
const run = async (file, more) => {
  const evidence = mkdtempSync(join(tmpdir(), 'controls-')); mkdirSync(evidence, { recursive: true });
  const { runControls } = await import(join(tools, file)); const start = Date.now();
  const r = await runControls({ root, testFile: join(tools, 'test-word-saved-answer.mjs'), learningRecordFile: join(tools, 'verify-learning-record.mjs'), evidence, ...more });
  console.log(file, 'children', r.children.length, 'verdicts', r.verdicts.length, 'killed', r.verdicts.filter((v) => v.verdict === 'killed').length, 'pass', r.pass, 'seconds', Math.round((Date.now() - start) / 1000));
  return r;
};
const old = await run('old-controls.mjs', {}), now = await run('word-saved-answer-controls.mjs', { atOnce: 4 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let rows = 0, bad = 0;
for (const [i, a] of old.children.entries()) {
  const b = now.children[i]; rows += Object.keys(a.observation.rows ?? {}).length;
  for (const key of ['child', 'kind', 'role', 'control', 'mutation', 'marker', 'argv', 'bounds', 'status', 'signal', 'error', 'pins', 'stage', 'observation', 'verdict'])
    if (!same(a[key], b[key])) { bad++; console.log('DIFFERENT', a.child, key, JSON.stringify(a[key])?.slice(0, 400), JSON.stringify(b[key])?.slice(0, 400)); }
}
console.log('rows read', rows, 'differences', bad, 'verdicts same', same(old.verdicts, now.verdicts), 'inventory same', same(old.inventory, now.inventory) && same(old.learningInventory, now.learningInventory));
const longest = now.children.map((c) => c.elapsedMs).sort((a, b) => b - a)[0]; console.log('longest child', Math.round(longest / 1000), 's of', now.phase.bounds);
process.exitCode = bad ? 1 : 0;
