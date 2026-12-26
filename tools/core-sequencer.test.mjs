// The split of the unit tests over the parts of `next / core`: whatever the times say, every file
// runs in exactly one part, and the workflow asks for every part there is.
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parts, ranked } from '../scripts/prototype/core-sequencer.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const TIMES = JSON.parse(read('scripts/prototype/core-test-times.json'));
const NAMES = [...Object.keys(TIMES.seconds), 'tools/new-one.test.mjs', 'tools/new-two.test.mjs'];

describe('the parts of next / core', () => {
  it.each([1, 2, 3, 4, 5])('split into %i, every file runs once', (count) => {
    const split = parts(NAMES, count);
    expect(split).toHaveLength(count);
    expect(split.flat().sort()).toEqual([...NAMES].sort());
  });

  it('keeps the files that measure real seconds together on the last part, and nothing else', () => {
    expect(TIMES.quiet.length).toBeGreaterThan(0);
    expect(parts(NAMES, 4)[3].sort()).toEqual([...TIMES.quiet].sort());
  });

  it('names only quiet files that exist', () => {
    for (const name of TIMES.quiet) expect(() => read(name), name).not.toThrow();
  });

  it('gives a file it has no time for a place', () => {
    const order = ranked(['tools/new-one.test.mjs', TIMES.quiet[0]]);
    expect(order.find((f) => f.name === 'tools/new-one.test.mjs')).toMatchObject({ known: false });
  });

  it('is asked for in full by the workflow', () => {
    const workflow = read('.github/workflows/next-core.yml');
    const listed = [...workflow.matchAll(/^ +- part: (\d+)$/gmu)].map((m) => Number(m[1]));
    expect(listed).toEqual([1, 2, 3, 4]);
    expect(workflow).toContain('--shard="$PART/4"');
    expect(workflow).toContain('name: next / core\n');
  });
});
