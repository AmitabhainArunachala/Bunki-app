/** Zero-browser regression guard for Q03 (star7 default first screen with Kyoto door) and Q05 (night-margin
 * Saved-today badge contrast across all 11 themes, iwa Bookshelf section heading contrast, sumi/shu C3 pigment
 * rooting on Me's dark plate, and hokusai Learn C4 radial slope). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL, URLSearchParams } from 'node:url';
import vm from 'node:vm';

const isVitest = Boolean(process.env.VITEST);
const { describe, test } = isVitest ? await import('vitest') : await import('node:test');

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = resolve(ROOT, 'prototypes/corridor');

const mountSrc = readFileSync(resolve(CORRIDOR, 'sky/mount.mjs'), 'utf8');
const corridorCss = readFileSync(resolve(CORRIDOR, 'corridor.css'), 'utf8');
const tightenCss = readFileSync(resolve(CORRIDOR, 'tighten.css'), 'utf8');
const depthCss = readFileSync(resolve(CORRIDOR, 'depth.css'), 'utf8');

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0;
  let inBrace = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') {
      depth += 1;
      inBrace = true;
    } else if (ch === '}') {
      depth -= 1;
      if (inBrace && depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`unterminated function ${name}`);
}

function evalEngineChoice({ search = '', webdriver = false, stored = null } = {}) {
  const visitKeyMatch = mountSrc.match(/const VISIT_KEY = '([^']+)';/);
  assert.ok(visitKeyMatch, 'VISIT_KEY declaration missing');
  const fnSrc = extractFunction(mountSrc, 'engineChoice');
  const script = `
    const VISIT_KEY = ${JSON.stringify(visitKeyMatch[1])};
    const visitChoice = () => { try { return sessionStorage.getItem(VISIT_KEY); } catch { return null; } };
    ${fnSrc}
    engineChoice();
  `;
  const ctx = {
    URLSearchParams,
    location: { search },
    navigator: { webdriver },
    sessionStorage: {
      getItem: (k) => (k === visitKeyMatch[1] ? stored : null),
    },
  };
  return vm.runInNewContext(script, ctx);
}

function hexToRgb(hex) {
  const raw = hex.replace('#', '');
  return [
    Number.parseInt(raw.slice(0, 2), 16),
    Number.parseInt(raw.slice(2, 4), 16),
    Number.parseInt(raw.slice(4, 6), 16),
  ];
}

function mixSrgb(a, pctA, b) {
  const t = pctA / 100;
  return [0, 1, 2].map((i) => Math.round(a[i] * t + b[i] * (1 - t)));
}

function relLuminance([r, g, b]) {
  const ch = (v) => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function contrastRatio(c1, c2) {
  const [hi, lo] = [relLuminance(c1), relLuminance(c2)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

function parseThemeTokens(themeName) {
  const rx =
    themeName === 'hokusai'
      ? /:root\s*\{([^}]+)\}/u
      : new RegExp(`:root\\[data-theme='${themeName}'\\]\\s*\\{([^}]+)\\}`, 'u');
  const match = corridorCss.match(rx);
  assert.ok(match, `missing :root block for theme ${themeName}`);
  const tokens = {};
  for (const m of match[1].matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/gu)) {
    tokens[m[1]] = hexToRgb(m[2]);
  }
  return tokens;
}

function rootedDistance(c, pigments) {
  let best = Infinity;
  for (let i = 0; i < pigments.length; i += 1) {
    const p = pigments[i];
    const d0 = Math.max(Math.abs(c[0] - p[0]), Math.abs(c[1] - p[1]), Math.abs(c[2] - p[2]));
    if (d0 < best) best = d0;
    for (let j = i + 1; j < pigments.length; j += 1) {
      const q = pigments[j];
      const v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const w = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
      const vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
      if (!vv) continue;
      const t = Math.max(0, Math.min(1, (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / vv));
      const d = Math.max(
        Math.abs(c[0] - (p[0] + t * v[0])),
        Math.abs(c[1] - (p[1] + t * v[1])),
        Math.abs(c[2] - (p[2] + t * v[2])),
      );
      if (d < best) best = d;
    }
  }
  return best;
}

describe('Q03 first-screen default (star7 default with Kyoto door)', () => {
  test('engineChoice opens on star7 by default and switches cleanly to kyoto on choice or query', () => {
    assert.equal(evalEngineChoice({ webdriver: false, stored: null }), 'star7');
    assert.equal(evalEngineChoice({ webdriver: false, stored: 'stars' }), 'star7');
    assert.equal(evalEngineChoice({ webdriver: false, stored: 'kyoto' }), 'kyoto');
    assert.equal(evalEngineChoice({ webdriver: false, search: '?skydir=kyoto' }), 'kyoto');
    assert.equal(evalEngineChoice({ webdriver: true, search: '?skydir=kyoto' }), 'kyoto');
    assert.equal(evalEngineChoice({ webdriver: true, search: '?skydir=star7' }), 'star7');
    assert.equal(evalEngineChoice({ webdriver: true, search: '' }), 'v3');
    // Confirm the in-screen Kyoto door (#bunki-sky-switch) remains wired for star7 <-> kyoto
    assert.match(mountSrc, /switchEl\.id = 'bunki-sky-switch'/u);
    assert.match(mountSrc, /switchTo\(standing === 'kyoto' \? 'star7' : 'kyoto'\)/u);
  });

  test('switchTo(kyoto) from star7 under switch-time GPU refusal preserves/restores a live star API and clears stale kyoto choice', async () => {
    const startIdx = mountSrc.indexOf('async function mountStreet()');
    const endIdx = mountSrc.indexOf('async function mountStars(');
    assert.ok(
      startIdx > 0 && endIdx > startIdx,
      'mountStreet..switchTo slice must exist in sky/mount.mjs',
    );
    const slice = mountSrc.slice(startIdx, endIdx);

    const runScenario = async ({ refuseNow = true, failAfterTeardown = false } = {}) => {
      const store = new Map();
      let destroyed = 0;
      const initialApi = {
        kind: 'star7-live',
        destroy() {
          destroyed += 1;
        },
      };
      let drawingRefusedCalls = 0;
      const factory = Function(
        'env',
        `
        'use strict';
        let { standing, api, gaveBack, streetRun, status, dataUrl, joined, still, host } = env;
        const oldHeld = false; // no newer sky holds this one asleep
        const window = env.window;
        const document = env.document;
        const navigator = { webdriver: false };
        const console = { warn(m) { env.warnings.push(String(m)); } };
        const visitChoice = () => env.store.get('bunki-live:first-screen') ?? null;
        const keepVisitChoice = (v) => env.store.set('bunki-live:first-screen', v);
        const drawingRefused = () => env.drawingRefused();
        const settle = (s) => { env.settled.push(s); };
        const showStill = () => {};
        const dropStill = () => {};
        const clearHost = () => { env.cleared += 1; };
        const neverEmpty = () => {};
        const engineChoice = () => 'star7';
        const langOf = () => 'en';
        const here = () => 'data:text/javascript,export function mountKyoto(){}';
        const styleSheet = async () => {};
        const joinedData = async () => ({});
        const inTime = async (p) => { Promise.resolve(p).catch(() => {}); if (env.failAfterTeardown) throw new Error('kyoto-import-failed'); return p; };
        const start = () => {};
        const settleIn = () => {};
        const mountStars = async (kind) => {
          env.remounts += 1;
          standing = kind;
          api = { kind: kind + '-restored', destroy() {} };
          window.__SKY__ = api;
          return api;
        };
        ${slice}
        switchEl = env.switchEl;
        return {
          switchTo,
          read: () => ({ standing, api, kyotoStatus: status.kyoto, stored: visitChoice(), switchDisabled: switchEl.disabled, sky: window.__SKY__ }),
        };
      `,
      );
      const env = {
        standing: 'star7',
        api: initialApi,
        gaveBack: false,
        streetRun: 1,
        status: { engine: 'star7', kyoto: '' },
        dataUrl: 'ok',
        joined: {},
        still: null,
        host: { parentNode: { appendChild() {} } },
        switchEl: {
          disabled: false,
          parentNode: null,
          addEventListener() {},
          setAttribute() {},
          innerHTML: '',
        },
        window: { __SKY__: initialApi },
        document: { documentElement: { removeAttribute() {} } },
        store,
        warnings: [],
        settled: [],
        cleared: 0,
        remounts: 0,
        failAfterTeardown,
        drawingRefused: () => {
          drawingRefusedCalls += 1;
          return refuseNow ? 'no webgl2' : '';
        },
      };
      const harness = factory(env);
      await harness.switchTo('kyoto');
      return {
        ...harness.read(),
        destroyed,
        remounts: env.remounts,
        cleared: env.cleared,
        drawingRefusedCalls,
      };
    };

    // Case 1: switch-time GPU refusal (drawingRefused() returns 'no webgl2') from live star7
    const refused = await runScenario({ refuseNow: true });
    assert.equal(refused.standing, 'star7', 'standing must remain star7 on switch-time refusal');
    assert.ok(refused.api && refused.sky, 'live star API must remain or be restored (never null)');
    assert.notEqual(refused.stored, 'kyoto', 'stale kyoto visit choice must be cleared');
    assert.equal(refused.switchDisabled, false, 'switch control must be re-enabled');
    assert.match(refused.kyotoStatus, /no webgl2/u, 'refusal reason must be recorded');

    // Case 2: teardown happens, then Kyoto load throws -> toStars must recover star7 and clear stale kyoto choice
    const failed = await runScenario({ refuseNow: false, failAfterTeardown: true });
    assert.equal(
      failed.standing,
      'star7',
      'standing must recover to star7 after Kyoto load failure',
    );
    assert.ok(failed.api && failed.sky, 'star7 API must be restored after Kyoto load failure');
    assert.notEqual(
      failed.stored,
      'kyoto',
      'stale kyoto visit choice must be cleared on Kyoto load failure',
    );
    assert.equal(failed.remounts, 1, 'star7 must remount cleanly after failed teardown');
  });
});

describe('Q05 contrast and pigment integrity regressions', () => {
  test('#saved-today .saved-today-count clears 4.5:1 across all 11 looks including the 4 light-margin night themes', () => {
    assert.match(
      tightenCss,
      /#saved-today \.saved-today-count[\s\S]*?color:\s*var\(--saved-today-count-ink,\s*var\(--color-paper,\s*#f7f2e8\)\);/u,
    );
    assert.match(
      depthCss,
      /\[data-theme='yoru'\],\s*\[data-theme='rokusho'\],\s*\[data-theme='nami'\],\s*\[data-theme='hakuu'\][\s\S]*?--saved-today-count-ink:\s*var\(--bar-bg\);/u,
    );

    const nightMargin = {
      yoru: (t) => [mixSrgb(t['--zen-accent'], 68, t['--ink']), t['--zen-stage-deep']],
      rokusho: (t) => [t['--ink'], t['--zen-stage-crown']],
      nami: (t) => [t['--ink'], t['--ground']],
      hakuu: (t) => [mixSrgb(t['--ink'], 80, t['--ink-2']), t['--ground']],
    };
    const rootTokens = parseThemeTokens('hokusai');
    const hokusaiPaper = rootTokens['--ground-0'] || hexToRgb('#f7f2e8');
    assert.ok(
      contrastRatio(rootTokens['--red'], hokusaiPaper) >= 4.5,
      'hokusai seal badge must clear 4.5:1',
    );

    for (const name of [
      'sumi',
      'shu',
      'akafuji',
      'iwa',
      'rokusho',
      'yoru',
      'nami',
      'hakuu',
      'keyblock',
      'kaku',
    ]) {
      const t = parseThemeTokens(name);
      if (nightMargin[name]) {
        const [barBg, barRed] = nightMargin[name](t);
        const ratio = contrastRatio(barRed, barBg);
        assert.ok(
          ratio >= 12.0,
          `${name} night-margin Saved-today badge expected >=12:1, got ${ratio.toFixed(2)}`,
        );
      } else {
        const ratio = contrastRatio(t['--red'], t['--ground-0']);
        assert.ok(
          ratio >= 4.5,
          `${name} Saved-today badge expected >=4.5:1, got ${ratio.toFixed(2)}`,
        );
      }
    }
  });

  test('iwa Bookshelf section titles use full ink and clear 4.5:1 on the measured #c2824d ochre band', () => {
    assert.match(
      depthCss,
      /\[data-theme='iwa'\]:is\(\[data-room='shelf'\][^)]*\)\s*:is\(#shelf-body,\s*\.shelf-page\)\s*\.shelf-sec-title\s*\{\s*color:\s*var\(--ink\);\s*\}/u,
    );
    const iwa = parseThemeTokens('iwa');
    const ochreRatio = contrastRatio(iwa['--ink'], hexToRgb('#c2824d'));
    const paperRatio = contrastRatio(iwa['--ink'], hexToRgb('#dfb58a'));
    assert.ok(
      ochreRatio >= 4.5,
      `iwa shelf title on #c2824d expected >=4.5:1, got ${ochreRatio.toFixed(2)}`,
    );
    assert.ok(
      paperRatio >= 8.0,
      `iwa shelf title on #dfb58a expected >=8.0:1, got ${paperRatio.toFixed(2)}`,
    );
  });

  test('sumi, shu, iwa, and keyblock Me dark-plate stops root within C3 tolerance (<=3) and Learn glow uses Chromium-safe gentle slope', () => {
    assert.match(
      depthCss,
      /html\[data-live-depth='1'\]\[data-theme='sumi'\]\s*\{\s*--head-ink:\s*color-mix\(in srgb,\s*var\(--ink\) 88%,\s*var\(--ai\)\);\s*\}/u,
    );
    assert.match(
      depthCss,
      /--dp-night-foot:\s*color-mix\(in srgb,\s*var\(--head-ink\) 70%,\s*var\(--it-lift\)\);/u,
    );
    assert.match(
      depthCss,
      /radial-gradient\(84% 48% at 50% 37%,\s*color-mix\(in oklab,\s*var\(--dp-night-glow\) 38%,\s*transparent\) 0,\s*transparent 78%\)\s*50% 37% \/ 100% max\(100%,\s*465px\) no-repeat/u,
    );

    const cases = [
      // charcoal, not brown: its own ink with an eighth of its own indigo
      { name: 'sumi', head: (t) => mixSrgb(t['--ink'], 88, t['--ai']), lift: '--ink-2' },
      { name: 'shu', head: hexToRgb('#2f241f'), lift: '--red' },
      { name: 'iwa', head: hexToRgb('#3a2415'), lift: '--ink-2' },
      { name: 'keyblock', head: hexToRgb('#1c1b1a'), lift: '--ink-2' },
    ];
    for (const { name, head, lift } of cases) {
      const t = parseThemeTokens(name);
      const pigments = [...Object.values(t), hexToRgb('#c8a96e')];
      const night = typeof head === 'function' ? head(t) : head;
      const mid = mixSrgb(night, 86, t[lift]);
      const foot = mixSrgb(night, 70, t[lift]);
      const glow = mixSrgb(t['--zen-accent'], 58, night);
      for (const [label, c] of [
        ['night', night],
        ['mid', mid],
        ['foot', foot],
        ['glow', glow],
      ]) {
        const d = rootedDistance(c, pigments);
        assert.ok(d <= 3.0, `${name} ${label} stop off-pigment distance ${d.toFixed(2)} > 3`);
      }
    }
  });
});

// Worst painted pixels captured by the phone sweep. These guard the recipe
// against the original failures. The live sweep still checks the full image.
describe('Read dateline, search reading and word web on painted surfaces', () => {
  test('the date, separator and tally clear the lightest sampled flecks', () => {
    const samples = {
      sumi: '#8e8981',
      rokusho: '#9b9590',
      yoru: '#a89b85',
      nami: '#62778d',
      hakuu: '#665f58',
    };
    const mismatches = [];
    for (const [theme, pixel] of Object.entries(samples)) {
      const t = parseThemeTokens(theme);
      // 墨 prints the shade into the head of its sky; 漆, 金 and 浪 into the head of the page; 白雨 needs none
      const at =
        theme === 'sumi'
          ? "[data-theme='sumi']:not(#\\#)[data-room='shelf'] body[data-view='shelf']::before"
          : "html[data-live-depth='1'][data-theme='" + theme + "']";
      const rule =
        depthCss
          .split(at + ' {')
          .slice(1)
          .find((text) => text.split('}')[0].includes('--date-shade')) ?? '';
      const shade = Number(rule.split('}')[0].match(/--date-shade: (\d+)%/u)?.[1] ?? 0);
      const fullInk = depthCss.match(
        /:is\(([^)]*)\) #shelf-body \.shelf-dateline \{ color: var\(--ink\); \}/u,
      )?.[1];
      const ink =
        theme === 'sumi'
          ? hexToRgb('#fbf8f1')
          : fullInk?.includes("[data-theme='" + theme + "']")
            ? t['--ink']
            : t['--ink-2'];
      const ratio = contrastRatio(ink, mixSrgb(t['--zen-stage-deep'], shade, hexToRgb(pixel)));
      if (ratio < 4.6) mismatches.push([theme, ratio]);
    }
    assert.deepEqual(mismatches, []);
    assert.match(
      depthCss,
      /:is\(\[data-theme='rokusho'\], \[data-theme='yoru'\], \[data-theme='nami'\]\)\[data-room='shelf'\] body\[data-view='shelf'\] #app > main::before\s*\{[^}]*color-mix\(in srgb, var\(--zen-stage-deep\) var\(--date-shade\), transparent\)/u,
    );
  });
  test('the reading above the search results keeps its red and clears its row', () => {
    const t = parseThemeTokens('rokusho');
    const pct = Number(
      depthCss.match(
        /\.entry-row \.row-reading\s*\{\s*color: color-mix\(in srgb, var\(--ink\) (\d+)%, var\(--red\)\)/u,
      )?.[1] ?? 0,
    );
    const ratio = contrastRatio(mixSrgb(t['--ink'], pct, t['--red']), hexToRgb('#34302b'));
    assert.ok(ratio >= 4.6, 'reading ' + ratio);
  });
  test('the key and its stroke example clear both warm plates', () => {
    const pct = Number(
      depthCss.match(
        /\.ww-legend\s*\{\s*--ww-dim: color-mix\(in srgb, var\(--zen-text\) (\d+)%/u,
      )?.[1] ?? 68,
    );
    for (const [theme, pixel] of [
      ['akafuji', '#363437'],
      ['iwa', '#3e2717'],
      ['iwa', '#3f2817'],
    ]) {
      const t = parseThemeTokens(theme);
      const ratio = contrastRatio(
        mixSrgb(t['--zen-text'], pct, t['--zen-stage-deep']),
        hexToRgb(pixel),
      );
      assert.ok(ratio >= 4.6, theme + ' legend ' + ratio);
    }
    assert.match(depthCss, /\.ww-legend \.ww-lg-st \{ color: var\(--ww-dim\)/u);
  });
});
