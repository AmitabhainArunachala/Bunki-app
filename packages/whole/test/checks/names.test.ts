import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { filesUnder } from './rings';

const src = fileURLToPath(new URL('../../src', import.meta.url));
const SHARED = ['core/types.ts', 'host/types.ts', 'host/talk.ts'];

const declared = (text: string): string[] =>
  [...text.matchAll(/^(?:export )?(?:interface|type|class|enum) (\w+)/gm)].map(
    ([, name = '']) => name,
  );

/** Every part that gives a shared name to something of its own, or keeps a copy of the shared one. */
function secondCopies(files: Readonly<Record<string, string>>): string[] {
  const shared = new Set(SHARED.flatMap((file) => declared(files[file] ?? '')));
  return Object.entries(files)
    .filter(([file]) => !SHARED.includes(file))
    .flatMap(([file, text]) =>
      declared(text)
        .filter((name) => shared.has(name))
        .map((name) => `${file}: ${name}`),
    );
}

const here = Object.fromEntries(
  filesUnder(src).map((path) => [
    relative(src, path).split(sep).join('/'),
    readFileSync(path, 'utf8'),
  ]),
);

describe('one name for one thing', () => {
  it('a word two parts share is declared once, in the core’s types or the host’s', () => {
    const all = SHARED.flatMap((file) => declared(here[file] ?? ''));
    expect(all.length).toBeGreaterThan(40);
    expect(all).toHaveLength(new Set(all).size);
    expect(secondCopies(here)).toEqual([]);
  });

  it('broken on purpose: a part with a copy of its own is named', () => {
    const copy = { ...here, 'words/mine.ts': 'export interface Place {\n  source: string;\n}\n' };
    expect(secondCopies(copy)).toEqual(['words/mine.ts: Place']);
  });
});
