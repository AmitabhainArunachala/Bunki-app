import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  besideTheCode,
  doneWithoutProof,
  rowsOnACircle,
  waitsForNobody,
  withoutState,
  type BoardRow,
} from './check';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..', '..', '..');
const board = JSON.parse(readFileSync(join(here, 'board.json'), 'utf8')) as {
  made: { rows: number };
  rows: BoardRow[];
};
const read = (file: string): string | null =>
  existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : null;

const srcFolder = join(here, '..', 'src');
const src = new Map(
  readdirSync(srcFolder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts'))
    .map((file) => [file, readFileSync(join(srcFolder, file), 'utf8')]),
);

const made = (id: string, waitsFor: string[], more: Partial<BoardRow> = {}): BoardRow => ({
  id,
  kind: 'step',
  name: id,
  step: id,
  waitsFor,
  state: 'not started',
  ...more,
});

describe('the board', () => {
  it('holds every step of the road once, and the rows it says it holds', () => {
    const ids = board.rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(board.rows.length).toBe(board.made.rows);
    expect(board.rows.filter((r) => r.kind === 'step').map((r) => r.id)).toEqual([
      '0.1',
      '0.2',
      '0.3',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ]);
  });

  it('gives every ticket a step that is on the board', () => {
    const steps = new Set(board.rows.filter((r) => r.kind === 'step').map((r) => r.id));
    expect(board.rows.filter((r) => !steps.has(r.step)).map((r) => r.id)).toEqual([]);
  });

  it('waits only for rows that are on it', () => {
    expect(waitsForNobody(board.rows)).toEqual([]);
  });

  it('has an order without a circle', () => {
    expect(rowsOnACircle(board.rows)).toEqual([]);
  });

  it('knows three states and no fourth, or says where else the work lies', () => {
    expect(withoutState(board.rows)).toEqual([]);
  });

  it('says of every part and every room what the code says', () => {
    expect(besideTheCode(board.rows, src)).toEqual([]);
  });

  it('names what has no folder yet, and each such piece stands as an open test of its step', () => {
    const open = board.rows.flatMap((r) => (r.open ?? []).map((what) => `step ${r.id}: ${what}`));
    expect(open).not.toEqual([]);
    const proof = read('packages/whole/test/proof/proof.test.ts') ?? '';
    expect(open.filter((line) => !proof.includes(line))).toEqual([]);
  });

  it('calls nothing done without a named test that exists', () => {
    expect(doneWithoutProof(board.rows, read)).toEqual([]);
  });
});

describe('the board check catches what it is there for', () => {
  it('names the rows of a circle, and leaves the others alone', () => {
    const rows = [made('a', ['b']), made('b', ['a']), made('c', []), made('d', ['c'])];
    expect(rowsOnACircle(rows)).toEqual(['a', 'b']);
  });

  it('names a row that waits for nobody on the board', () => {
    expect(waitsForNobody([made('a', ['z'])])).toEqual(['a -> z']);
  });

  it('names a row without a state, and one that has a state and lies elsewhere', () => {
    const { state: _, ...bare } = made('a', []);
    const both = made('b', [], { elsewhere: 'in another project' });
    const away = { ...bare, id: 'c', elsewhere: 'in another project' };
    expect(withoutState([bare, both, away, made('d', [], { state: 'nearly' })])).toEqual(
      ['a', 'b', 'd'], // prettier-ignore
    );
  });

  it('names a part that is gone, a ticket the code has begun, and a room under the wrong step', () => {
    const rows = [
      made('8', [], { state: 'scaffold stands', parts: ['desk', 'rooms/tea'] }),
      made('9', [], { state: 'scaffold stands', parts: ['rooms/tea'] }),
      made('9-01', []),
    ];
    const files = new Map([
      ['words/look.ts', '/** Looks (ticket 9-01), and (ticket 9-02). */'],
      ['rooms/tea/index.ts', "  step: '9',"],
      ['rooms/hand/index.ts', "  step: '9',"],
    ]);
    expect(besideTheCode(rows, files)).toEqual([
      "8: desk isn't there",
      'words/look.ts names 9-01: not started',
      'words/look.ts names 9-02, and the board has no such row',
      "rooms/hand belongs to step 9, and the board doesn't say so",
    ]);
  });

  it('refuses done without a named test, with a missing file, and with a test that is not in the file', () => {
    const done = (id: string, proof?: BoardRow['proof']): BoardRow =>
      made(id, [], { state: 'done with proof', ...(proof ? { proof } : {}) });
    const rows = [
      done('a'),
      done('b', { file: 'packages/whole/test/proof/none.test.ts', test: 'x' }),
      done('c', {
        file: 'packages/whole/test/proof/some.test.ts',
        test: 'the one that is missing',
      }),
      done('d', { file: 'packages/whole/test/proof/some.test.ts', test: 'the one that is there' }),
      done('e', { file: 'packages/domain/test/other.test.ts', test: 'x' }),
    ];
    const files: Record<string, string> = {
      'packages/whole/test/proof/some.test.ts': "it('the one that is there', () => {})",
    };
    const faults = doneWithoutProof(rows, (file) => files[file] ?? null);
    expect(faults.map((f) => f.split(':')[0])).toEqual(['a', 'b', 'c', 'e']);
  });
});
