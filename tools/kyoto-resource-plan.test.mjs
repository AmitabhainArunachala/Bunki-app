// @vitest-environment node
/* global URL */
import { describe, expect, it } from 'vitest';

const MODULE_URL = new URL('../prototypes/corridor/world/src/resource-plan.mjs', import.meta.url);
const modulePromise = import(MODULE_URL.href).catch((importError) => ({ importError }));
const LIMITS = Object.freeze({
  maxWidth: 4096,
  maxHeight: 4096,
  maxTextureSize: 8192,
  maxRenderbufferSize: 4096,
  maxViewport: [4096, 4096],
});
const LIGHT_FIXED = 14_680_100;
const CPU_WORD = 1_048_576;
const LIGHT_LIMIT = 33_554_432;

async function resources() {
  const module = await modulePromise;
  if ('importError' in module) throw module.importError;
  return module;
}

function item(patch = {}) {
  const value = {
    id: 'atlas.test',
    owner: 'atlas',
    kind: 'texture',
    source: 'uint8',
    width: 4,
    height: 4,
    depth: 1,
    layers: 1,
    faces: 1,
    format: 'RGBA8',
    bytesPerPixel: 4,
    levels: 1,
    samples: 0,
    count: 1,
    lifetime: 'steady',
    ...patch,
  };
  if (patch.bytes === undefined) {
    let remaining = 0;
    let width = value.width;
    let height = value.height;
    let depth = value.depth;
    for (let level = 0; level < value.levels; level += 1) {
      remaining += width * height * depth;
      width = Math.max(1, Math.floor(width / 2));
      height = Math.max(1, Math.floor(height / 2));
      depth = Math.max(1, Math.floor(depth / 2));
    }
    value.bytes =
      value.count *
      value.faces *
      value.layers *
      value.bytesPerPixel *
      Math.max(1, value.samples) *
      remaining;
  }
  return value;
}

function lightPlan(module, width, height, dpr = 1.5) {
  return module.planKyotoResources('light', { width, height, dpr }, 'procedural', LIMITS);
}

const sumItems = (plan) => plan.items.reduce((sum, row) => sum + row.bytes, 0);

describe('resource constants and independent storage arithmetic', () => {
  it('pins the three Light constants', async () => {
    const module = await resources();
    expect(module.LIGHT_LIMIT_BYTES).toBe(33_554_432);
    expect(module.LIGHT_MAX_PIXELS).toBe(2_000_000);
    expect(module.LIGHT_WORD_CPU_BYTES).toBe(1_048_576);
  });

  it.each([
    ['R8', 1],
    ['RGBA8', 4],
    ['RGBA16F', 8],
    ['DEPTH24', 4],
    ['DEPTH32F', 4],
  ])('uses the exact byte size for %s', async (format, bytesPerPixel) => {
    const { storageBytes } = await resources();
    expect(storageBytes(item({ format, bytesPerPixel }))).toBe(4 * 4 * bytesPerPixel);
  });

  it('sums every allocated mip level with floor and a one minimum', async () => {
    const { storageBytes } = await resources();
    expect(storageBytes(item({ levels: 3 }))).toBe((16 + 4 + 1) * 4);
    expect(storageBytes(item({ width: 5, height: 3, levels: 4 }))).toBe((15 + 4 + 1 + 1) * 4);
  });

  it('halves 3D depth but never layers or cube faces', async () => {
    const { storageBytes } = await resources();
    expect(storageBytes(item({ depth: 4, levels: 3 }))).toBe((64 + 8 + 1) * 4);
    expect(storageBytes(item({ layers: 3, faces: 6, levels: 2 }))).toBe(3 * 6 * (16 + 4) * 4);
  });

  it('counts multisampling, object count and ordinary zero additional samples separately', async () => {
    const { storageBytes } = await resources();
    expect(storageBytes(item({ samples: 4, count: 2 }))).toBe(4 * 4 * 4 * 4 * 2);
    expect(storageBytes(item({ samples: 0 }))).toBe(4 * 4 * 4);
  });

  it.each([
    ['zero width', { width: 0 }],
    ['negative height', { height: -1 }],
    ['fractional depth', { depth: 1.5 }],
    ['zero levels', { levels: 0 }],
    ['zero count', { count: 0 }],
    ['invalid faces', { faces: 2 }],
    ['negative samples', { samples: -1 }],
    ['fractional samples', { samples: 1.5 }],
    ['excess mip levels', { width: 1, height: 1, levels: 2 }],
    ['format size mismatch', { bytesPerPixel: 2 }],
    ['unsafe dimensions', { width: Number.MAX_SAFE_INTEGER, height: Number.MAX_SAFE_INTEGER }],
  ])('rejects %s with RangeError', async (_name, patch) => {
    const { storageBytes } = await resources();
    expect(() => storageBytes(item(patch))).toThrow(RangeError);
  });
});

describe('Light drawing-buffer limits', () => {
  it('uses actual DPR below the cap', async () => {
    const { fitLightBuffer } = await resources();
    expect(fitLightBuffer(390, 844, 1, LIMITS)).toEqual({
      width: 390,
      height: 844,
      dpr: 1,
      pixels: 329_160,
    });
  });

  it('pins the phone DPR 1.5 buffer', async () => {
    const { fitLightBuffer } = await resources();
    expect(fitLightBuffer(390, 844, 1.5, LIMITS)).toEqual({
      width: 585,
      height: 1266,
      dpr: 1.5,
      pixels: 740_610,
    });
  });

  it('pins the capped tablet buffer without rounding up', async () => {
    const { fitLightBuffer } = await resources();
    const buffer = fitLightBuffer(1024, 1366, 1.5, LIMITS);
    expect(buffer).toEqual({
      width: 1224,
      height: 1633,
      dpr: expect.any(Number),
      pixels: 1_998_792,
    });
    expect(buffer.dpr).toBeLessThanOrEqual(1.5);
    expect(buffer.width).toBeLessThanOrEqual(1024 * buffer.dpr);
    expect(buffer.height).toBeLessThanOrEqual(1366 * buffer.dpr);
  });

  it('honours independent width, height, renderbuffer and viewport limits', async () => {
    const { fitLightBuffer } = await resources();
    const limits = {
      maxWidth: 500,
      maxHeight: 1000,
      maxTextureSize: 2048,
      maxRenderbufferSize: 1000,
      maxViewport: [500, 1000],
    };
    expect(fitLightBuffer(1000, 500, 2, limits)).toEqual({
      width: 500,
      height: 250,
      dpr: 0.5,
      pixels: 125_000,
    });
  });

  it('keeps a sweep of odd layouts within every pixel and dimension bound', async () => {
    const { fitLightBuffer } = await resources();
    for (const [width, height, dpr] of [
      [391, 843, 2],
      [1025, 1367, 1.5],
      [17, 9999, 3],
      [9999, 17, 3],
    ]) {
      const buffer = fitLightBuffer(width, height, dpr, LIMITS);
      expect(buffer.pixels).toBeLessThanOrEqual(2_000_000);
      expect(buffer.width).toBeLessThanOrEqual(Math.min(width * buffer.dpr, LIMITS.maxWidth));
      expect(buffer.height).toBeLessThanOrEqual(Math.min(height * buffer.dpr, LIMITS.maxHeight));
      expect(buffer.width).toBeGreaterThanOrEqual(1);
      expect(buffer.height).toBeGreaterThanOrEqual(1);
    }
  });

  it('returns null for zero-size layout and insufficient texture size', async () => {
    const { fitLightBuffer } = await resources();
    expect(fitLightBuffer(0, 844, 1.5, LIMITS)).toBeNull();
    expect(fitLightBuffer(390, 0, 1.5, LIMITS)).toBeNull();
    expect(fitLightBuffer(390, 844, 1.5, { ...LIMITS, maxTextureSize: 1024 })).toBeNull();
  });

  it.each([
    [390, 844, 0],
    [-1, 844, 1],
    [390, 844, Number.NaN],
    [390, 844, Number.POSITIVE_INFINITY],
  ])('rejects invalid numeric input %j', async (width, height, dpr) => {
    const { fitLightBuffer } = await resources();
    expect(() => fitLightBuffer(width, height, dpr, LIMITS)).toThrow(RangeError);
  });
});

describe('binding Light plan', () => {
  it('contains exactly the twelve declared storage objects with matching calculated bytes', async () => {
    const module = await resources();
    const plan = lightPlan(module, 390, 844);
    expect(plan.items).toHaveLength(12);
    expect(new Set(plan.items.map((row) => row.id))).toEqual(
      new Set([
        'atlas.kanji.0',
        'atlas.kanji.1',
        'atlas.family',
        'atlas.word',
        'atlas.sign',
        'three.empty.2d',
        'three.empty.cube',
        'three.empty.array',
        'three.empty.3d',
        'default.color',
        'default.depth',
        'cpu.word',
      ]),
    );
    for (const row of plan.items) expect(row.bytes).toBe(module.storageBytes(row));
  });

  it('pins exact texture sizes, levels, faces and formats', async () => {
    const module = await resources();
    const plan = lightPlan(module, 390, 844);
    const byId = Object.fromEntries(plan.items.map((row) => [row.id, row]));
    expect(byId['atlas.kanji.0']).toMatchObject({
      width: 2048,
      height: 2048,
      format: 'R8',
      bytes: 4_194_304,
    });
    expect(byId['atlas.kanji.1']).toMatchObject({
      width: 2048,
      height: 2048,
      format: 'R8',
      bytes: 4_194_304,
    });
    expect(byId['atlas.family']).toMatchObject({
      width: 1024,
      height: 1024,
      format: 'R8',
      bytes: 1_048_576,
    });
    expect(byId['atlas.word']).toMatchObject({
      width: 1024,
      height: 1024,
      format: 'R8',
      bytes: 1_048_576,
    });
    expect(byId['atlas.sign']).toMatchObject({
      width: 1024,
      height: 1024,
      format: 'RGBA8',
      bytes: 4_194_304,
    });
    expect(byId['three.empty.cube']).toMatchObject({ faces: 6, bytes: 24 });
    expect(
      plan.items
        .filter((row) => row.id.startsWith('atlas.') || row.id.startsWith('three.'))
        .reduce((sum, row) => sum + row.bytes, 0),
    ).toBe(LIGHT_FIXED);
    for (const row of plan.items.filter(
      (entry) => entry.id.startsWith('atlas.') || entry.id.startsWith('three.'),
    )) {
      expect(row).toMatchObject({
        kind: 'texture',
        depth: 1,
        layers: 1,
        levels: 1,
        samples: 0,
        count: 1,
      });
    }
  });

  it('separates shared, steady and retained CPU storage', async () => {
    const module = await resources();
    const plan = lightPlan(module, 390, 844);
    const byId = Object.fromEntries(plan.items.map((row) => [row.id, row]));
    expect(byId['three.empty.2d'].lifetime).toBe('shared');
    expect(byId['default.color'].lifetime).toBe('shared');
    expect(byId['default.depth'].lifetime).toBe('shared');
    expect(byId['atlas.kanji.0'].lifetime).toBe('steady');
    expect(byId['cpu.word']).toMatchObject({
      owner: 'cpu',
      kind: 'cpu-array',
      source: 'word-cache',
      format: 'R8',
      lifetime: 'steady',
      bytes: CPU_WORD,
    });
    expect(plan.cpuRetainedBytes).toBe(CPU_WORD);
  });

  it.each([
    [390, 844, 740_610, 21_653_556],
    [1024, 1366, 1_998_792, 31_719_012],
  ])('pins CSS %sx%s buffer pixels and retained total', async (width, height, pixels, total) => {
    const module = await resources();
    const plan = lightPlan(module, width, height);
    expect(plan.buffer.pixels).toBe(pixels);
    expect(sumItems(plan)).toBe(total);
    expect(plan.peakBytes).toBe(total);
    expect(plan.gpuBytes).toBe(total - CPU_WORD);
    expect(plan.cpuRetainedBytes).toBe(CPU_WORD);
    expect(plan.limitBytes).toBe(LIGHT_LIMIT);
    expect(total).toBeLessThan(LIGHT_LIMIT);
  });

  it('never exceeds the maximum calculated retained total or staging bound', async () => {
    const module = await resources();
    const plan = lightPlan(module, 100_000, 100_000, 3);
    expect(plan.buffer.pixels).toBeLessThanOrEqual(2_000_000);
    expect(sumItems(plan)).toBeLessThanOrEqual(31_728_676);
    expect(sumItems(plan) + 262_144).toBeLessThanOrEqual(31_990_820);
    expect(31_990_820).toBeLessThan(LIGHT_LIMIT);
  });
});

describe('Full inventory for the same planner', () => {
  it('pins the procedural fully allocated nominal sum and inventory classes', async () => {
    const module = await resources();
    const plan = module.planKyotoResources(
      'full',
      { width: 1440, height: 900, dpr: 2 },
      'procedural',
    );
    expect(plan.buffer).toEqual({ width: 2880, height: 1800, dpr: 2, pixels: 5_184_000 });
    expect(plan.items).toHaveLength(145);
    expect(sumItems(plan)).toBe(999_708_748);
    expect(plan.gpuBytes).toBe(999_708_748);
    expect(plan.cpuRetainedBytes).toBe(0);
    expect(plan.limitBytes).toBeNull();
    expect(plan.items.filter((row) => row.id.startsWith('full.pbr.'))).toHaveLength(44);
    expect(plan.items.filter((row) => row.id.startsWith('full.city.'))).toHaveLength(60);
    expect(plan.items.filter((row) => row.id.startsWith('full.interior.'))).toHaveLength(6);
    expect(plan.items.filter((row) => row.id.startsWith('full.composer.'))).toHaveLength(8);
    expect(plan.items.filter((row) => row.id.startsWith('full.bloom.'))).toHaveLength(11);
    expect(
      plan.items.some(
        (row) => row.id.startsWith('full.photo.') || row.id.startsWith('full.derived.'),
      ),
    ).toBe(false);
  });

  it('replaces procedural interiors with the exact approved-photo chain allowance', async () => {
    const module = await resources();
    const plan = module.planKyotoResources(
      'full',
      { width: 1440, height: 900, dpr: 2 },
      'approved-photos',
    );
    expect(plan.items).toHaveLength(182);
    expect(plan.items.filter((row) => row.id.startsWith('full.photo.'))).toHaveLength(16);
    expect(plan.items.filter((row) => row.id.startsWith('full.derived.'))).toHaveLength(27);
    expect(plan.items.some((row) => row.id.startsWith('full.interior.'))).toBe(false);
    expect(sumItems(plan)).toBe(1_122_479_256);
  });

  it('uses complete atlas mip chains and separate resolved and multisampled storage', async () => {
    const module = await resources();
    const plan = module.planKyotoResources(
      'full',
      { width: 1440, height: 900, dpr: 2 },
      'procedural',
    );
    for (const row of plan.items.filter((entry) => entry.id.startsWith('full.atlas.'))) {
      expect(row.levels).toBeGreaterThan(1);
      expect(row.format).toBe('RGBA8');
      expect(row.bytes).toBe(module.storageBytes(row));
    }
    const composer = plan.items.filter((row) => row.id.startsWith('full.composer.'));
    expect(composer.filter((row) => row.id.endsWith('ms-color') && row.samples === 4)).toHaveLength(
      2,
    );
    expect(composer.filter((row) => row.id.endsWith('ms-depth') && row.samples === 4)).toHaveLength(
      2,
    );
    expect(
      composer.filter((row) => row.id.endsWith('color') && !row.id.endsWith('ms-color')),
    ).toHaveLength(2);
    expect(
      composer.filter((row) => row.id.endsWith('depth') && !row.id.endsWith('ms-depth')),
    ).toHaveLength(2);
  });
});

describe('atomic physical-storage ledger', () => {
  it('tracks current, peak, GPU and sorted live IDs independently', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    expect(ledger.apply({ op: 'allocate', item: item({ id: 'b' }) })).toMatchObject({
      liveBytes: 64,
      peakBytes: 64,
      gpuBytes: 64,
      transferredBytes: 0,
      liveIds: ['b'],
    });
    ledger.apply({ op: 'allocate', item: item({ id: 'a', width: 8, bytes: 256 }) });
    expect(ledger.read()).toMatchObject({ liveBytes: 320, peakBytes: 320, liveIds: ['a', 'b'] });
    ledger.apply({ op: 'delete', id: 'a' });
    expect(ledger.read()).toMatchObject({ liveBytes: 64, peakBytes: 320, liveIds: ['b'] });
  });

  it('counts CPU arrays outside GPU bytes', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    ledger.apply({
      op: 'allocate',
      item: item({ id: 'cpu.word', owner: 'cpu', kind: 'cpu-array', bytes: 64 }),
    });
    expect(ledger.read()).toMatchObject({ liveBytes: 64, gpuBytes: 0, cpuRetainedBytes: 64 });
  });

  it('counts aliases once and rejects dangling aliases atomically', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    ledger.apply({ op: 'allocate', item: item({ id: 'physical' }) });
    ledger.apply({ op: 'alias', id: 'alias', of: 'physical' });
    expect(ledger.read()).toMatchObject({ liveBytes: 64, liveIds: ['alias', 'physical'] });
    expect(() => ledger.apply({ op: 'alias', id: 'bad', of: 'absent' })).toThrow(RangeError);
    expect(ledger.read().liveIds).toEqual(['alias', 'physical']);
  });

  it('tracks transfers without changing live storage', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    ledger.apply({ op: 'allocate', item: item() });
    ledger.apply({ op: 'transfer', id: 'atlas.test', bytes: 32 });
    ledger.apply({ op: 'transfer', id: 'atlas.test', bytes: 16 });
    expect(ledger.read()).toMatchObject({ liveBytes: 64, transferredBytes: 48 });
    expect(() => ledger.apply({ op: 'transfer', id: 'atlas.test', bytes: -1 })).toThrow(RangeError);
    expect(() => ledger.apply({ op: 'transfer', id: 'absent', bytes: 1 })).toThrow(RangeError);
    expect(ledger.read().transferredBytes).toBe(48);
  });

  it('rejects duplicate allocation, unknown deletion and inconsistent replacement without partial commits', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    ledger.apply({ op: 'allocate', item: item() });
    for (const event of [
      { op: 'allocate', item: item() },
      { op: 'delete', id: 'absent' },
      { op: 'replace', id: 'atlas.test', item: item({ id: 'different' }) },
    ]) {
      expect(() => ledger.apply(event)).toThrow(RangeError);
      expect(ledger.read()).toMatchObject({ liveBytes: 64, liveIds: ['atlas.test'] });
    }
  });

  it('includes replacement overlap in peak rather than inferring it from the final total', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    ledger.apply({ op: 'allocate', item: item() });
    const replacement = item({ width: 8, bytes: 256 });
    ledger.apply({ op: 'replace', id: 'atlas.test', item: replacement });
    expect(ledger.read()).toMatchObject({
      liveBytes: 256,
      peakBytes: 320,
      liveIds: ['atlas.test'],
    });
  });

  it('rejects an over-budget allocation without committing it', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger(100);
    ledger.apply({ op: 'allocate', item: item() });
    expect(() => ledger.apply({ op: 'allocate', item: item({ id: 'second' }) })).toThrow(
      RangeError,
    );
    expect(ledger.read()).toMatchObject({ liveBytes: 64, peakBytes: 64, liveIds: ['atlas.test'] });
  });

  it('rejects calculated-byte mismatches and unrecognized resources atomically', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    expect(() => ledger.apply({ op: 'allocate', item: item({ bytes: 65 }) })).toThrow(RangeError);
    expect(() => ledger.apply({ op: 'allocate', item: item({ owner: 'unknown' }) })).toThrow(
      RangeError,
    );
    expect(ledger.read()).toMatchObject({ liveBytes: 0, liveIds: [] });
  });

  it('returns immutable readings whose mutation cannot alter the ledger', async () => {
    const { createKyotoLedger } = await resources();
    const ledger = createKyotoLedger();
    ledger.apply({ op: 'allocate', item: item() });
    const reading = ledger.read();
    try {
      reading.liveBytes = 0;
    } catch {
      /* frozen projection */
    }
    try {
      reading.liveIds.push('fake');
    } catch {
      /* frozen projection */
    }
    expect(ledger.read()).toMatchObject({ liveBytes: 64, liveIds: ['atlas.test'] });
  });

  it('reconciles exact plans and rejects changed dimensions, formats, IDs or totals', async () => {
    const { createKyotoLedger } = await resources();
    const value = item();
    const plan = {
      items: [value],
      initialBytes: 64,
      steadyBytes: 64,
      peakBytes: 64,
      gpuBytes: 64,
      cpuRetainedBytes: 0,
    };
    const ledger = createKyotoLedger();
    ledger.apply({ op: 'allocate', item: value });
    expect(ledger.reconcile(plan, 'steady')).toMatchObject({
      liveBytes: 64,
      liveIds: ['atlas.test'],
    });
    for (const changed of [
      { ...plan, items: [item({ width: 8, bytes: 256 })] },
      { ...plan, items: [item({ format: 'R8', bytesPerPixel: 1, bytes: 16 })] },
      { ...plan, items: [item({ id: 'other' })] },
      { ...plan, steadyBytes: 65 },
    ]) {
      expect(() => ledger.reconcile(changed, 'steady')).toThrow(RangeError);
    }
  });
});
