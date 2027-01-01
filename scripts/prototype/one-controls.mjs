// Trial only: the 38 children through one of the two modules; one line for each child with a sum of everything but its times.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const [file, atOnce, out] = process.argv.slice(2), root = resolve('.'), tools = resolve('prototypes/corridor/tools');
const evidence = mkdtempSync(join(tmpdir(), 'controls-'));
const { runControls } = await import(join(tools, file)); const start = Date.now();
const r = await runControls({ root, testFile: join(tools, 'test-word-saved-answer.mjs'), learningRecordFile: join(tools, 'verify-learning-record.mjs'), evidence, ...(Number(atOnce) > 1 ? { atOnce: Number(atOnce) } : {}) });
console.log('SUMMARY', file, 'at once', atOnce, 'children', r.children.length, 'verdicts', r.verdicts.length, 'killed', r.verdicts.filter((v) => v.verdict === 'killed').length, 'pass', r.pass, 'seconds', Math.round((Date.now() - start) / 1000), 'longest child', Math.round(Math.max(...r.children.map((c) => c.elapsedMs)) / 1000));
const sum = (x) => createHash('sha256').update(JSON.stringify(x) ?? 'none').digest('hex').slice(0, 12);
const keys = ['child', 'kind', 'role', 'control', 'mutation', 'marker', 'argv', 'bounds', 'status', 'signal', 'error', 'pins', 'stage', 'observation', 'verdict'];
for (const c of r.children) console.log('CHILD', c.child, 'rows', Object.keys(c.observation?.rows ?? {}).length, ...keys.map((k) => `${k}=${sum(c[k])}`));
console.log('VERDICTS', sum(r.verdicts), 'INVENTORY', sum([r.inventory, r.learningInventory]));
writeFileSync(out, JSON.stringify(r));
