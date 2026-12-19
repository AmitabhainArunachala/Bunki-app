// @vitest-environment node
/* global URL */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CHOICE_URL = new URL('../prototypes/corridor/world/choice.mjs', import.meta.url);
const modulePromise = import(CHOICE_URL.href).catch((importError) => ({ importError }));

async function choiceModule() {
  const module = await modulePromise;
  if ('importError' in module) throw module.importError;
  return module;
}

const input = (patch = {}) => ({
  search: '',
  stored: null,
  driven: false,
  device: 'desktop',
  standalone: false,
  claimed: false,
  ...patch,
});
const external = () => ({
  owner: 'external',
  choice: null,
  want: null,
  legacy: null,
  source: 'host',
});
const drift = (source, optedOut = false) => ({
  owner: 'drift',
  choice: optedOut ? '0' : null,
  want: null,
  legacy: null,
  source,
});
const legacy = (name, source = 'address') => ({
  owner: 'legacy',
  choice: 'classic',
  want: null,
  legacy: name,
  source,
});
const kyoto = (choice, want, source) => ({ owner: 'kyoto', choice, want, legacy: null, source });

describe('Kyoto choice module boundary', () => {
  it('exports exactly the four contracted functions', async () => {
    const module = await choiceModule();
    expect(Object.keys(module).sort()).toEqual([
      'cleanSkyQuery',
      'readSkyChoice',
      'resolveSkyChoice',
      'saveSkyChoice',
    ]);
  });

  it('has no import other than the pure tier module', async () => {
    await choiceModule();
    const source = readFileSync(CHOICE_URL, 'utf8');
    const statements = source.match(/^\s*import[^;]*;/gmu) || [];
    expect(statements.every((statement) => statement.includes('./tier.mjs'))).toBe(true);
  });
});

describe('complete ordered choice precedence', () => {
  it.each([
    [
      'standalone overrides every address value',
      input({ standalone: true, search: '?sky=0' }),
      external(),
    ],
    [
      'another explicit owner overrides every address value',
      input({ claimed: true, search: '?sky=kyoto' }),
      external(),
    ],
    [
      'address opt-out precedes driven behavior',
      input({ search: '?sky=0', driven: true }),
      drift('address', true),
    ],
    [
      'sky=1 chooses an explicitly named renderer',
      input({ search: '?sky=1&skydir=star6', stored: '0' }),
      legacy('star6'),
    ],
    [
      'sky=1 in a driven browser defaults to v3',
      input({ search: '?sky=1', driven: true }),
      legacy('v3'),
    ],
    [
      'sky=1 in an ordinary browser defaults to Star7',
      input({ search: '?sky=1' }),
      legacy('star7'),
    ],
    [
      'explicit Still overrides driven behavior',
      input({ search: '?sky=still', driven: true }),
      kyoto('still', 'still', 'address'),
    ],
    [
      'Kyoto with a Light selector',
      input({ search: '?sky=kyoto&kyoto=light' }),
      kyoto('kyoto', 'light', 'address'),
    ],
    [
      'Kyoto with a Still selector keeps choice Kyoto',
      input({ search: '?sky=kyoto&kyoto=still' }),
      kyoto('kyoto', 'still', 'address'),
    ],
    [
      'Kyoto without a valid selector requests Full',
      input({ search: '?sky=kyoto&kyoto=invalid' }),
      kyoto('kyoto', 'full', 'address'),
    ],
    [
      'a selector works without a recognized sky value',
      input({ search: '?sky=invalid&kyoto=light' }),
      kyoto('kyoto', 'light', 'address'),
    ],
    [
      'a selector works without any sky value',
      input({ search: '?kyoto=full' }),
      kyoto('kyoto', 'full', 'address'),
    ],
    [
      'bare skydir in a driven browser selects driven Drift',
      input({ search: '?skydir=star6', driven: true }),
      drift('driven'),
    ],
    [
      'sky=classic in a driven browser selects driven Drift',
      input({ search: '?sky=classic&skydir=star6', driven: true }),
      drift('driven'),
    ],
    [
      'sky=classic uses a named renderer',
      input({ search: '?sky=classic&skydir=star6' }),
      legacy('star6'),
    ],
    ['sky=classic defaults to Star7', input({ search: '?sky=classic' }), legacy('star7')],
    [
      'valid skydir plus stored opt-out selects stored Drift',
      input({ search: '?skydir=star6', stored: '0' }),
      drift('storage', true),
    ],
    [
      'valid skydir without stored opt-out selects its renderer',
      input({ search: '?skydir=star6' }),
      legacy('star6'),
    ],
    ['stored opt-out alone selects stored Drift', input({ stored: '0' }), drift('storage', true)],
    [
      'stored classic selects stored Star7',
      input({ stored: 'classic' }),
      legacy('star7', 'storage'),
    ],
    [
      'stored Still selects stored Still',
      input({ stored: 'still' }),
      kyoto('still', 'still', 'storage'),
    ],
    [
      'stored Kyoto selects stored Full',
      input({ stored: 'kyoto' }),
      kyoto('kyoto', 'full', 'storage'),
    ],
    [
      'ordinary mobile default is automatic Still',
      input({ device: 'mobile' }),
      kyoto('still', 'auto', 'default'),
    ],
    ['ordinary desktop default is Star7', input(), legacy('star7', 'default')],
    [
      'a touch laptop classified desktop keeps its classic default',
      input({ device: 'desktop' }),
      legacy('star7', 'default'),
    ],
    [
      'driven default has no false opt-out',
      input({ driven: true, device: 'mobile' }),
      drift('driven'),
    ],
  ])('%s', async (_name, value, expected) => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(value)).toEqual(expected);
  });

  it('lets explicit Kyoto address values override stored opt-out', async () => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(input({ search: '?sky=kyoto&kyoto=light', stored: '0' }))).toEqual(
      kyoto('kyoto', 'light', 'address'),
    );
  });

  it('uses the first occurrence of every query key', async () => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(input({ search: '?sky=still&sky=0&kyoto=light&kyoto=full' }))).toEqual(
      kyoto('still', 'still', 'address'),
    );
    expect(resolve(input({ search: '?sky=kyoto&kyoto=light&kyoto=full' }))).toEqual(
      kyoto('kyoto', 'light', 'address'),
    );
  });

  it('matches sky and Kyoto values with exact case', async () => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(input({ search: '?SKY=still' }))).toEqual(legacy('star7', 'default'));
    expect(resolve(input({ search: '?sky=STILL&kyoto=light' }))).toEqual(
      kyoto('kyoto', 'light', 'address'),
    );
    expect(resolve(input({ search: '?sky=kyoto&Kyoto=light' }))).toEqual(
      kyoto('kyoto', 'full', 'address'),
    );
  });
});

describe('legacy renderer aliases', () => {
  it.each([
    ['sky', 'v3'],
    ['v3', 'v3'],
    ['sky-star6', 'star6'],
    ['star6', 'star6'],
    ['sky-star7', 'star7'],
    ['star7', 'star7'],
    ['one', 'one'],
  ])('skydir=%s selects %s', async (direction, expected) => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(input({ search: `?skydir=${direction}` }))).toEqual(legacy(expected));
  });

  it('trims skydir before matching an alias', async () => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(input({ search: '?skydir=%20sky-star6%20' }))).toEqual(legacy('star6'));
  });

  it('treats an unknown direction as absent', async () => {
    const { resolveSkyChoice: resolve } = await choiceModule();
    expect(resolve(input({ search: '?skydir=unknown' }))).toEqual(legacy('star7', 'default'));
  });
});

describe('guarded storage reads', () => {
  it.each(['0', 'classic', 'still', 'kyoto'])('recognizes stored %s', async (stored) => {
    const { readSkyChoice: read } = await choiceModule();
    const calls = [];
    const storage = {
      getItem(key) {
        calls.push(key);
        return stored;
      },
    };
    expect(read(storage)).toBe(stored);
    expect(calls).toEqual(['bunki-live:sky']);
  });

  it.each(['1', '', ' kyoto', '0 ', 'FULL', 'unknown'])(
    'returns null for invalid stored %j',
    async (stored) => {
      const { readSkyChoice: read } = await choiceModule();
      expect(read({ getItem: () => stored })).toBeNull();
    },
  );

  it('returns null for absent storage, absent values and read failures', async () => {
    const { readSkyChoice: read } = await choiceModule();
    expect(read(null)).toBeNull();
    expect(read({ getItem: () => null })).toBeNull();
    expect(
      read({
        getItem: () => {
          throw new Error('storage refused');
        },
      }),
    ).toBeNull();
  });
});

describe('storage writes succeed only after exact readback', () => {
  it.each(['classic', 'still', 'kyoto'])('persists and reads back %s', async (choice) => {
    const { saveSkyChoice: save } = await choiceModule();
    const writes = [];
    let stored = null;
    const storage = {
      getItem(key) {
        expect(key).toBe('bunki-live:sky');
        return stored;
      },
      setItem(key, value) {
        writes.push([key, value]);
        stored = value;
      },
    };
    expect(save(storage, choice)).toBe(true);
    expect(writes).toEqual([['bunki-live:sky', choice]]);
    expect(stored).toBe(choice);
  });

  it('returns false without storage', async () => {
    const { saveSkyChoice: save } = await choiceModule();
    expect(save(null, 'kyoto')).toBe(false);
  });

  it('returns false when the write throws', async () => {
    const { saveSkyChoice: save } = await choiceModule();
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(save(storage, 'kyoto')).toBe(false);
  });

  it('returns false when readback differs', async () => {
    const { saveSkyChoice: save } = await choiceModule();
    const storage = { getItem: () => 'classic', setItem: () => {} };
    expect(save(storage, 'kyoto')).toBe(false);
  });

  it('returns false when readback throws', async () => {
    const { saveSkyChoice: save } = await choiceModule();
    const storage = {
      getItem: () => {
        throw new Error('read refused');
      },
      setItem: () => {},
    };
    expect(save(storage, 'kyoto')).toBe(false);
  });

  it('returns false when the write silently fails to stick', async () => {
    const { saveSkyChoice: save } = await choiceModule();
    const storage = { getItem: () => null, setItem: () => {} };
    expect(save(storage, 'kyoto')).toBe(false);
  });
});

describe('URL cleanup', () => {
  it('deletes every owned key occurrence while preserving unrelated order, duplicates and hash', async () => {
    const { cleanSkyQuery: clean } = await choiceModule();
    const url =
      'https://example.test/room?a=1&sky=0&b=2&sky=1&kyoto=light&a=3&skydir=v3&kyoto-probe=x#section';
    expect(clean(url)).toBe('https://example.test/room?a=1&b=2&a=3#section');
  });

  it('appends exactly one requested visit choice before the hash', async () => {
    const { cleanSkyQuery: clean } = await choiceModule();
    const url =
      'https://example.test/room?a=1&sky=0&b=2&sky=1&kyoto=light&a=3&skydir=v3&kyoto-probe=x#section';
    expect(clean(url, 'kyoto')).toBe('https://example.test/room?a=1&b=2&a=3&sky=kyoto#section');
    expect(clean(url, 'still')).toBe('https://example.test/room?a=1&b=2&a=3&sky=still#section');
    expect(clean(url, 'classic')).toBe('https://example.test/room?a=1&b=2&a=3&sky=classic#section');
  });

  it('preserves unrelated and case-distinct keys, including the nonexistent kyoto-gl switch', async () => {
    const { cleanSkyQuery: clean } = await choiceModule();
    const url = 'https://example.test/room?SKY=0&Kyoto=light&kyoto-gl=1&sky=kyoto#h';
    expect(clean(url)).toBe('https://example.test/room?SKY=0&Kyoto=light&kyoto-gl=1#h');
  });

  it('handles an empty owned set without changing the absolute URL', async () => {
    const { cleanSkyQuery: clean } = await choiceModule();
    expect(clean('https://example.test/room?a=1&a=2#h')).toBe(
      'https://example.test/room?a=1&a=2#h',
    );
  });
});
