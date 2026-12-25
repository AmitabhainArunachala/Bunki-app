import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/** The plate, like a lift's (the plan, part 5): over it the build stops, and a bigger number is asked for. */
const PLATE = { firstLineKB: 160, memoryMB: 192, rooms: 9 + 10 };
const STEPS = ['0.1', '0.2', '0.3', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

const rooms = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'rooms');

interface Found {
  room: string;
  manifest: Record<string, unknown> | undefined;
  why: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** the manifest a room's index hands out: by its name, on the room itself, or any export that carries a plate */
function manifestIn(module: Record<string, unknown>): Record<string, unknown> | undefined {
  const exports = Object.values(module);
  for (const candidate of [module['manifest'], ...exports]) {
    if (!isRecord(candidate)) continue;
    if (isRecord(candidate['plate'])) return candidate;
    const inner = candidate['manifest'];
    if (isRecord(inner) && isRecord(inner['plate'])) return inner;
  }
  return undefined;
}

async function read(room: string): Promise<Found> {
  for (const file of ['index.ts', 'manifest.ts']) {
    const path = join(rooms, room, file);
    if (!existsSync(path)) continue;
    try {
      const module: unknown = await import(/* @vite-ignore */ pathToFileURL(path).href);
      const manifest = isRecord(module) ? manifestIn(module) : undefined;
      if (manifest !== undefined) return { room, manifest, why: '' };
    } catch (error) {
      return { room, manifest: undefined, why: `${file} does not load: ${String(error)}` };
    }
  }
  return {
    room,
    manifest: undefined,
    why: 'neither index.ts nor manifest.ts hands out a manifest',
  };
}

const folders = existsSync(rooms)
  ? readdirSync(rooms, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => readdirSync(join(rooms, entry.name)).some((name) => /\.ts$/.test(name)))
      .map((entry) => entry.name)
      .sort()
  : [];
const found = await Promise.all(folders.map(read));

const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/** what a manifest leaves out; an empty list means it names everything the plan asks of a room */
export function gaps(manifest: Record<string, unknown>): string[] {
  const missing: string[] = [];
  const name = manifest['name'];
  const plate = manifest['plate'];
  const replaces = manifest['replaces'];
  if (!text(manifest['id'])) missing.push('id');
  if (!isRecord(name) || !text(name['en'])) missing.push('name.en');
  if (!isRecord(name) || !text(name['ja'])) missing.push('name.ja');
  if (!text(manifest['step']) || !STEPS.includes(manifest['step'])) missing.push('step');
  // an empty list is an answer too: a room of its own says that it replaces nothing
  if (!Array.isArray(replaces) || !replaces.every(text)) missing.push('replaces');
  if (!isRecord(plate) || !amount(plate['firstLineKB'])) missing.push('plate.firstLineKB');
  if (!isRecord(plate) || !amount(plate['memoryMB'])) missing.push('plate.memoryMB');
  return missing;
}

/**
 * Rooms open one at a time, and a room that is left gives back what it took. So the plate holds for each room alone,
 * not for the sum of all. What the start weighs (shell and first room together) is measured by the build.
 */
export function over(manifest: Record<string, unknown>): string[] {
  const plate = manifest['plate'];
  if (!isRecord(plate)) return ['no plate'];
  return (['firstLineKB', 'memoryMB'] as const).flatMap((key) => {
    const value = plate[key];
    return typeof value === 'number' && value <= PLATE[key]
      ? []
      : [`${key} ${String(value)} over ${PLATE[key]}`];
  });
}

describe('the plate', () => {
  it('every room hands out a manifest', () => {
    expect(
      found.filter((one) => one.manifest === undefined).map((one) => `${one.room}: ${one.why}`),
    ).toEqual([]);
  });

  it('every manifest names its id, both names, its step, what it replaces and its plate', () => {
    const told = found.flatMap(({ room, manifest }) =>
      manifest === undefined ? [] : gaps(manifest).map((gap) => `${room}: ${gap}`),
    );
    expect(told).toEqual([]);
  });

  it('no two rooms share an id', () => {
    const ids = found.map((one) => one.manifest?.['id']).filter(text);
    expect(ids.filter((id, at) => ids.indexOf(id) !== at)).toEqual([]);
  });

  it('each room alone stays under the plate: 160 KB to its first line, 192 MB of memory', () => {
    const told = found.flatMap(({ room, manifest }) =>
      manifest === undefined ? [] : over(manifest).map((what) => `${room}: ${what}`),
    );
    expect(told).toEqual([]);
  });

  it('there are at most nine screens and ten places to play', () => {
    expect(found.length).toBeLessThanOrEqual(PLATE.rooms);
  });

  it('catches a room that is too heavy', () => {
    expect(over({ plate: { firstLineKB: 161, memoryMB: 193 } })).toEqual([
      'firstLineKB 161 over 160',
      'memoryMB 193 over 192',
    ]);
  });

  it.todo('step 0.3: twenty visits to a room leave no more than 10 MB behind (browser)');

  it('catches a manifest with an empty name, a step the plan does not have, a blank line in what it replaces and no plate', () => {
    expect(gaps({ id: 'x', name: { en: 'X', ja: '' }, step: '10', replaces: [''] })).toEqual([
      'name.ja',
      'step',
      'replaces',
      'plate.firstLineKB',
      'plate.memoryMB',
    ]);
  });
});
