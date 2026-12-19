// @vitest-environment node
/* global URL */
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { corridorAssetFiles } from '../scripts/corridor-assets.mjs';

const CORRIDOR = fileURLToPath(new URL('../prototypes/corridor/', import.meta.url));
const TIER_URL = new URL('../prototypes/corridor/world/tier.mjs', import.meta.url);
const modulePromise = import(TIER_URL.href).catch((importError) => ({ importError }));

async function tier() {
  const module = await modulePromise;
  if ('importError' in module) throw module.importError;
  return module;
}

const BASE = Object.freeze({
  want: 'auto',
  finePointerAndHover: true,
  touch: false,
  phone: false,
  iosLike: false,
  iosShell: false,
  reducedMotion: false,
  contextLost: false,
  webgl2: 'ok',
  mobileCeiling: 'still',
  sessionCap: 'none',
  dpr: 2,
});
const input = (patch = {}) => ({ ...BASE, ...patch });
const request = (patch = {}) => ({
  want: 'auto',
  contextLost: false,
  webgl2: 'ok',
  mobileCeiling: 'still',
  sessionCap: 'none',
  ...patch,
});
const browser = (patch = {}) => ({
  matchMedia: () => ({ matches: false }),
  navigator: { userAgent: 'desktop', platform: 'MacIntel', maxTouchPoints: 0 },
  devicePixelRatio: 2,
  ...patch,
});

function fakeGL(renderer, unmasked = renderer) {
  const info = { UNMASKED_RENDERER_WEBGL: 0x9246 };
  return {
    RENDERER: 0x1f01,
    getExtension(name) {
      return name === 'WEBGL_debug_renderer_info' ? info : null;
    },
    getParameter(name) {
      if (name === info.UNMASKED_RENDERER_WEBGL) return unmasked;
      if (name === this.RENDERER) return renderer;
      throw new Error(`unexpected parameter ${name}`);
    },
  };
}

describe('kyoto tier module boundary', () => {
  it('exports only the contracted functions and constants', async () => {
    const module = await tier();
    expect(Object.keys(module).sort()).toEqual([
      'KYOTO_CONTEXT_ATTRIBUTES',
      'KYOTO_MAX_DPR',
      'browserTierInput',
      'clampKyotoDpr',
      'classifyKyotoContext',
      'decideKyotoTier',
      'defaultDevice',
      'defaultSkyChoice',
    ]);
  });

  it('has no imports or ambient browser reads at module evaluation', async () => {
    await tier();
    const source = readFileSync(TIER_URL, 'utf8');
    expect(source).not.toMatch(/^\s*import\s/imu);
    expect(source).not.toMatch(
      /^\s*(?:const|let|var)\s+\w+\s*=\s*(?:window|navigator|matchMedia|devicePixelRatio)\b/mu,
    );
  });

  it('keeps the world source tree outside the current site assembly', () => {
    const paths = corridorAssetFiles(CORRIDOR).map((path) =>
      relative(CORRIDOR, path).split(sep).join('/'),
    );
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => path === 'world' || path.startsWith('world/'))).toEqual([]);
    expect(paths).not.toContain('world/tier.mjs');
  });
});

describe('kyoto context and DPR constants', () => {
  it('deep-freezes exactly the six required attributes for both engaged tiers', async () => {
    const { KYOTO_CONTEXT_ATTRIBUTES: attributes } = await tier();
    const expected = {
      failIfMajorPerformanceCaveat: true,
      powerPreference: 'low-power',
      antialias: false,
      stencil: false,
      alpha: false,
      preserveDrawingBuffer: false,
    };
    expect(Object.isFrozen(attributes)).toBe(true);
    expect(Object.keys(attributes).sort()).toEqual(['full', 'light']);
    for (const name of ['full', 'light']) {
      expect(attributes[name]).toEqual(expected);
      expect(Object.isFrozen(attributes[name])).toBe(true);
    }
  });

  it('freezes the DPR caps and clamps without raising a lower actual DPR', async () => {
    const { KYOTO_MAX_DPR: caps, clampKyotoDpr: clamp } = await tier();
    expect(caps).toEqual({ full: 2, light: 1.5 });
    expect(Object.isFrozen(caps)).toBe(true);
    expect(clamp('full', 3)).toBe(2);
    expect(clamp('full', 1.25)).toBe(1.25);
    expect(clamp('light', 2)).toBe(1.5);
    expect(clamp('light', 1)).toBe(1);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, '2', null, undefined])(
    'rejects invalid actual DPR %j',
    async (actual) => {
      const { clampKyotoDpr: clamp } = await tier();
      expect(() => clamp('full', actual)).toThrow(RangeError);
    },
  );

  it.each(['still', 'auto', '', null, undefined])(
    'rejects invalid engaged tier %j',
    async (name) => {
      const { clampKyotoDpr: clamp } = await tier();
      expect(() => clamp(name, 2)).toThrow(RangeError);
    },
  );
});

describe('default screen and rendering are separate predicates', () => {
  it('keeps a fine-hover, non-mobile desktop on classic', async () => {
    const { defaultDevice, defaultSkyChoice } = await tier();
    expect(defaultDevice(input())).toBe('desktop');
    expect(defaultSkyChoice('desktop')).toBe('classic');
  });

  it('keeps a Windows touch laptop classic by default but render-limits its explicit Kyoto choice', async () => {
    const { defaultDevice, decideKyotoTier: decide } = await tier();
    const laptop = input({ touch: true, want: 'full' });
    expect(defaultDevice(laptop)).toBe('desktop');
    expect(decide(laptop)).toEqual({ tier: 'light', reason: 'mobile-light' });
  });

  it.each([
    ['no fine primary hover', { finePointerAndHover: false }],
    ['phone', { phone: true }],
    ['iOS-like device', { iosLike: true }],
    ['iOS shell', { iosShell: true }],
  ])('defaults %s to mobile Still', async (_name, patch) => {
    const { defaultDevice, defaultSkyChoice } = await tier();
    expect(defaultDevice(input(patch))).toBe('mobile');
    expect(defaultSkyChoice('mobile')).toBe('still');
  });
});

describe('exact first-match Kyoto tier table', () => {
  const cases = [
    ['invalid input', null, { tier: 'still', reason: 'invalid-input' }],
    ['context lost', input({ contextLost: true }), { tier: 'still', reason: 'context-lost' }],
    ['reduced motion', input({ reducedMotion: true }), { tier: 'still', reason: 'reduced-motion' }],
    ['WebGL refused', input({ webgl2: 'refused' }), { tier: 'still', reason: 'no-webgl2' }],
    [
      'software drawing',
      input({ webgl2: 'software' }),
      { tier: 'still', reason: 'software-drawing' },
    ],
    [
      'session Still cap',
      input({ sessionCap: 'still' }),
      { tier: 'still', reason: 'session-still' },
    ],
    ['explicit Still', input({ want: 'still' }), { tier: 'still', reason: 'asked-still' }],
    [
      'render-limited auto with a Still mobile ceiling',
      input({ touch: true, want: 'auto', mobileCeiling: 'still' }),
      { tier: 'still', reason: 'mobile-gate' },
    ],
    [
      'render-limited remaining request',
      input({ phone: true, want: 'full', mobileCeiling: 'light' }),
      { tier: 'light', reason: 'mobile-light' },
    ],
    [
      'desktop session Light cap',
      input({ sessionCap: 'light' }),
      { tier: 'light', reason: 'session-light' },
    ],
    ['desktop explicit Light', input({ want: 'light' }), { tier: 'light', reason: 'asked-light' }],
    ['eligible desktop auto', input(), { tier: 'full', reason: 'desktop-full' }],
    [
      'eligible desktop untried context',
      input({ webgl2: 'untried' }),
      { tier: 'full', reason: 'desktop-full' },
    ],
  ];
  it.each(cases)('%s', async (_name, value, expected) => {
    const { decideKyotoTier: decide } = await tier();
    expect(decide(value)).toEqual(expected);
  });

  it('applies safety caps before explicit requests', async () => {
    const { decideKyotoTier: decide } = await tier();
    expect(decide(input({ want: 'full', reducedMotion: true }))).toEqual({
      tier: 'still',
      reason: 'reduced-motion',
    });
    expect(decide(input({ want: 'light', sessionCap: 'still' }))).toEqual({
      tier: 'still',
      reason: 'session-still',
    });
  });
});

describe('whole-input validation', () => {
  it.each([
    ['array', []],
    ['null', null],
    ['string', 'desktop'],
    ['missing field', Object.fromEntries(Object.entries(BASE).filter(([key]) => key !== 'dpr'))],
    ['extra field', input({ extra: true })],
    ['wrong boolean', input({ touch: 1 })],
    ['wrong want', input({ want: 'FULL' })],
    ['wrong WebGL state', input({ webgl2: 'yes' })],
    ['wrong mobile ceiling', input({ mobileCeiling: 'full' })],
    ['wrong session cap', input({ sessionCap: 'full' })],
    ['zero DPR', input({ dpr: 0 })],
    ['infinite DPR', input({ dpr: Number.POSITIVE_INFINITY })],
    ['custom prototype', Object.assign(Object.create({}), BASE)],
    ['null prototype', Object.assign(Object.create(null), BASE)],
  ])('returns invalid-input for %s', async (_name, value) => {
    const { decideKyotoTier: decide } = await tier();
    expect(decide(value)).toEqual({ tier: 'still', reason: 'invalid-input' });
  });

  it('rejects an own accessor without executing it', async () => {
    const { decideKyotoTier: decide } = await tier();
    let reads = 0;
    const value = input();
    Object.defineProperty(value, 'want', {
      enumerable: true,
      configurable: true,
      get() {
        reads += 1;
        throw new Error('getter must not run');
      },
    });
    expect(decide(value)).toEqual({ tier: 'still', reason: 'invalid-input' });
    expect(reads).toBe(0);
  });

  it('contains exceptions while inspecting a proxy', async () => {
    const { decideKyotoTier: decide } = await tier();
    const value = new Proxy(input(), {
      ownKeys() {
        throw new Error('inspection failed');
      },
    });
    expect(() => decide(value)).not.toThrow();
    expect(decide(value)).toEqual({ tier: 'still', reason: 'invalid-input' });
  });
});

describe('browser adapter', () => {
  it('reads fine-hover desktop facts and preserves request facts', async () => {
    const { browserTierInput: adapt } = await tier();
    const facts = browser({
      matchMedia: (query) => ({
        matches: query === '(pointer: fine) and (hover: hover)',
      }),
    });
    expect(adapt(facts, request())).toEqual(input());
  });

  it('distinguishes a Windows touch laptop from an iOS-like touch device', async () => {
    const { browserTierInput: adapt } = await tier();
    const windows = browser({
      matchMedia: (query) => ({ matches: query.includes('fine') || query.includes('coarse') }),
      navigator: { userAgent: 'Windows', platform: 'Win32', maxTouchPoints: 10 },
    });
    expect(adapt(windows, request())).toMatchObject({
      finePointerAndHover: true,
      touch: true,
      phone: false,
      iosLike: false,
    });
    const ipad = browser({
      matchMedia: (query) => ({ matches: query.includes('fine') || query.includes('coarse') }),
      navigator: { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 },
    });
    expect(adapt(ipad, request())).toMatchObject({ touch: true, iosLike: true });
  });

  it.each([
    ['iPhone', 'iPhone', 5],
    ['iPad', 'iPad', 5],
    ['iPod', 'iPod', 5],
  ])('identifies %s as iOS-like and mobile', async (_name, platform, maxTouchPoints) => {
    const { browserTierInput: adapt } = await tier();
    const facts = browser({ navigator: { userAgent: platform, platform, maxTouchPoints } });
    expect(adapt(facts, request())).toMatchObject({ iosLike: true, phone: true, touch: true });
  });

  it('recognizes Android and mobile client hints as phones/tablets', async () => {
    const { browserTierInput: adapt } = await tier();
    const facts = browser({
      navigator: {
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)',
        platform: 'Linux armv8',
        maxTouchPoints: 5,
        userAgentData: { mobile: true },
      },
    });
    expect(adapt(facts, request())).toMatchObject({ phone: true, touch: true, iosLike: false });
  });

  it('uses the injected iOS host only as the shell signal', async () => {
    const { browserTierInput: adapt } = await tier();
    expect(adapt(browser({ kairoIOSHost: {} }), request())).toMatchObject({
      iosShell: true,
      iosLike: false,
      phone: false,
    });
  });

  it('falls back conservatively when capabilities are unavailable', async () => {
    const { browserTierInput: adapt } = await tier();
    const facts = browser({
      navigator: { userAgent: '', platform: '', maxTouchPoints: 0 },
      devicePixelRatio: undefined,
    });
    expect(adapt(facts, request())).toMatchObject({
      finePointerAndHover: false,
      touch: false,
      phone: true,
      reducedMotion: false,
      dpr: 1,
    });
  });

  it('takes the safe reduced-motion path when that query fails', async () => {
    const { browserTierInput: adapt } = await tier();
    const facts = browser({
      matchMedia: (query) => {
        if (query.includes('reduced-motion')) throw new Error('query failed');
        return { matches: false };
      },
    });
    expect(adapt(facts, request()).reducedMotion).toBe(true);
  });

  it.each([0, Number.NaN, Number.POSITIVE_INFINITY])(
    'preserves malformed explicit numeric DPR %j for whole-input rejection',
    async (devicePixelRatio) => {
      const { browserTierInput: adapt, decideKyotoTier: decide } = await tier();
      const value = adapt(browser({ devicePixelRatio }), request());
      expect(value.dpr).toBe(devicePixelRatio);
      expect(decide(value)).toEqual({ tier: 'still', reason: 'invalid-input' });
    },
  );
});

describe('acquired-context classification', () => {
  it('classifies refusal without acquiring another context', async () => {
    const { classifyKyotoContext: classify } = await tier();
    expect(classify(null)).toBe('refused');
  });

  it('uses the unmasked renderer when available', async () => {
    const { classifyKyotoContext: classify } = await tier();
    expect(classify(fakeGL('WebKit WebGL', 'ANGLE Metal Renderer'))).toBe('ok');
  });

  it.each([
    'SwiftShader',
    'llvmpipe',
    'softpipe',
    'lavapipe',
    'Software Renderer',
    'Basic Render Driver',
  ])('rejects software renderer %s', async (renderer) => {
    const { classifyKyotoContext: classify } = await tier();
    expect(classify(fakeGL(renderer))).toBe('software');
  });

  it('falls back to the ordinary renderer name when debug information is withheld', async () => {
    const { classifyKyotoContext: classify } = await tier();
    const gl = fakeGL('llvmpipe');
    gl.getExtension = () => null;
    expect(classify(gl)).toBe('software');
  });
});
