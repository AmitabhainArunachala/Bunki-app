/**
 * NIGHT-002R Tiny Registry-Only Node Judge (for NIGHT-002, zero browser, zero HOST writes).
 *
 * Scoped strictly to `prototypes/corridor/contracts/return/door-registry.mjs` against real
 * `corridor.js` and `modules/*.mjs` call sites.
 *
 * IMPORTANT BOUNDARY:
 *   Passing this judge proves ONLY that `door-registry.mjs` accurately lists every live legacy
 *   return mechanism and `history.back()` call site without stale line numbers or weakened G4
 *   assertions. It NEVER proves real browser Back/Forward or learner task restoration (those
 *   belong to browser return tests, NIGHT-103A, and NIGHT-103).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const CORRIDOR = resolve(ROOT, 'prototypes/corridor');
const REGISTRY_PATH = join(CORRIDOR, 'contracts/return/door-registry.mjs');
const registry = await import(pathToFileURL(REGISTRY_PATH).href);

const LEGACY_FUNCTIONS = [
  'returnScroll',
  'returnFromNavigation',
  'returnToScaleBead',
  'closeSealStrip',
];

function sourceFiles() {
  const files = [join(CORRIDOR, 'corridor.js')];
  const mods = join(CORRIDOR, 'modules');
  if (existsSync(mods)) {
    for (const name of readdirSync(mods).sort()) {
      if (/\.m?js$/u.test(name) && !/^verify-/u.test(name)) files.push(join(mods, name));
    }
  }
  return files;
}

function scanTree() {
  const functions = new Map();
  const historyBack = [];
  for (const file of sourceFiles()) {
    const src = readFileSync(file, 'utf8');
    const rel = relative(CORRIDOR, file);
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const fn of LEGACY_FUNCTIONS) {
        if (new RegExp(`^\\s*(?:async\\s+)?function\\s+${fn}\\b`, 'u').test(line)) {
          functions.set(fn, `${rel}:${i + 1}`);
        }
      }
      if (/\bhistory\.back\(\)/u.test(line)) {
        historyBack.push(`${rel}:${i + 1}`);
      }
    }
  }
  return { functions, historyBack: historyBack.sort() };
}

test('GREEN CONTROL: door-registry exports, validation, frozen backing arrays, and non-private imports stay intact', () => {
  assert.equal(typeof registry.doorRegistry, 'function');
  assert.equal(typeof registry.validateRegistry, 'function');
  assert.ok(Object.isFrozen(registry.DOORS), 'DOORS must stay frozen');
  assert.ok(Object.isFrozen(registry.LEGACY), 'LEGACY must stay frozen');

  const reg = registry.doorRegistry();
  assert.equal(registry.validateRegistry(reg), true);
  assert.ok(reg.doors.length >= 9, `expected at least 9 registered doors, got ${reg.doors.length}`);

  const byName = new Map(reg.legacy.map((item) => [item.name, item]));
  for (const fn of LEGACY_FUNCTIONS) {
    const item = byName.get(fn);
    assert.ok(item, `legacy function ${fn} must remain listed`);
    assert.equal(item.returnKind, 'to adopt');
    assert.ok(Array.isArray(item.restores) && !item.restores.includes('selection'));
    assert.ok(typeof item.currentBehaviour === 'string' && item.currentBehaviour.length > 10);
  }

  // Must not import private corridor.js or modules/
  const src = readFileSync(REGISTRY_PATH, 'utf8');
  const imports = [...src.matchAll(/^\s*import\b[^'"]*['"]([^'"]+)['"]/gmu)].map((m) => m[1]);
  for (const spec of imports) {
    assert.ok(!/corridor\.js|\/modules\//u.test(spec), `door-registry.mjs must not import ${spec}`);
  }
});

test('NIGHT-002 RED ON BASE: history.back sites match exact scanned call sites with zero stale lines', () => {
  const reg = registry.doorRegistry();
  const found = scanTree();
  assert.ok(found.historyBack.length >= 2, `expected >= 2 live history.back() sites, found ${found.historyBack.length}`);

  const hb = reg.legacy.find((item) => item.name === 'history.back');
  assert.ok(hb, 'history.back legacy entry must exist');
  assert.equal(hb.returnKind, 'to adopt');
  assert.ok(Array.isArray(hb.sites), 'history.back entry must carry sites array');

  const registeredSites = [...hb.sites].sort();
  assert.deepEqual(
    registeredSites,
    found.historyBack,
    `registered history.back sites ${JSON.stringify(registeredSites)} must exactly match scanned sites ${JSON.stringify(found.historyBack)} (no stale or missing sites)`,
  );

  const expectedCount = found.functions.size + found.historyBack.length;
  assert.equal(reg.legacyCount, expectedCount, 'legacyCount must match exact scanned count');
});

test('GREEN CONTROL: validateRegistry rejects invalid doors and doorRegistry returns isolated copies', () => {
  const reg = registry.doorRegistry();
  assert.throws(
    () => registry.validateRegistry({ ...reg, doors: [...reg.doors, { door: 'bad', origin: 'reader', returnKind: 'contract' }] }),
    /implementation/u,
  );
  assert.throws(
    () => registry.validateRegistry({ ...reg, doors: [...reg.doors, { door: 'bad', origin: 'reader', returnKind: 'later', implementation: 'x' }] }),
    /return kind/u,
  );
  assert.throws(
    () => registry.validateRegistry({ ...reg, doors: [...reg.doors, { door: 'bad', origin: 'reader', returnKind: 'to adopt' }] }),
    /legacy/u,
  );

  const hbBefore = [...registry.doorRegistry().legacy.find((l) => l.name === 'history.back').sites];
  reg.legacy.find((l) => l.name === 'history.back').sites.push('corridor.js:999999');
  const hbAfter = [...registry.doorRegistry().legacy.find((l) => l.name === 'history.back').sites];
  assert.deepEqual(hbAfter, hbBefore, 'mutating doorRegistry() output must not mutate backing LEGACY sites');
});
