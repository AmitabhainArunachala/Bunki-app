/** Select one complete immutable Corridor runtime per process. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  readdirSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyArtifact } from './verify-release-gates.mjs';
import { verifyBundledArtifact } from '../prototypes/bunki-desktop/lib/artifact.cjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let evidence;
let selected;
let requested;
let requestedDigest;

const inside = (parent, child) => {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
};
function canonical(path) {
  let parent = resolve(path);
  while (!existsSync(parent)) parent = dirname(parent);
  return resolve(realpathSync(parent), relative(parent, resolve(path)));
}

export function resolveCorridorEvidence() {
  if (evidence) return evidence;
  const supplied = process.env.KAIRO_EVIDENCE_DIR;
  const base =
    supplied === undefined
      ? join(
          homedir(),
          '.dharma',
          'bunki',
          'corridor',
          basename(process.argv[1] || 'runtime', '.mjs'),
        )
      : supplied;
  assert(isAbsolute(base), 'KAIRO_EVIDENCE_DIR must be an absolute external path');
  const out = canonical(base);
  const roots = [join(homedir(), '.dharma')];
  if (process.env.CI && process.env.RUNNER_TEMP) roots.push(process.env.RUNNER_TEMP);
  assert(
    !inside(realpathSync(ROOT), out),
    'Runtime evidence must not be written into the checkout',
  );
  assert(
    roots.some((root) => inside(canonical(root), out)),
    'Runtime evidence must be under ~/.dharma or CI RUNNER_TEMP',
  );
  mkdirSync(out, { recursive: true });
  evidence = supplied === undefined ? mkdtempSync(join(out, 'run-')) : out;
  if (supplied === undefined) manageRunFolder(evidence);
  else protectSupplied(evidence);
  return evidence;
}

// Vitest may terminate forks without a process exit event. Its setup file provides a
// fresh list for each test file. Keep the standalone Node test path separate.
const fileEnd = Symbol.for('bunki.corridor.fileEnd');

function manageRunFolder(dir) {
  if (process.env.KAIRO_KEEP_TEST_EVIDENCE === '1') return;
  const original = identity(dir);
  if (!original) return;
  const cleanup = () => {
    try {
      if (existsSync(keep(dir)) || !existsSync(dir) || !isDeepStrictEqual(original, identity(dir)))
        return;
      rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      console.error(`could not remove test run folder ${dir}: ${error.message}`);
    }
  };
  if (globalThis[fileEnd]) {
    globalThis[fileEnd].add(cleanup);
  } else if (/\.test\.[cm]?[jt]s$/u.test(process.argv[1] || '')) {
    process.once('exit', cleanup);
  } else if (process.argv[1] && !process.env.VITEST_WORKER_ID && existsSync(process.argv[1])) {
    // A completed marker is created only after the verifier has finished. An
    // interrupted run, kept run, supplied folder or old unmarked run is ineligible.
    const script = realpathSync(process.argv[1]);
    process.once('exit', (exitCode) => {
      try {
        if (existsSync(dir) && isDeepStrictEqual(original, identity(dir)))
          retainManualRuns(dir, script, original, exitCode);
      } catch (error) {
        console.error(`could not rotate run folders for ${script}: ${error.message}`);
      }
    });
  }
}

const runName = /^run-[a-zA-Z0-9]{6}$/u;
const keep = (dir) => join(dirname(dir), '.' + basename(dir) + '.bunki-keep');
const marker = (dir) => join(dirname(dir), '.' + basename(dir) + '.bunki-completed');

function identity(dir) {
  const stat = lstatSync(dir, { bigint: true });
  if (!stat.isDirectory() || realpathSync(dir) !== dir) return null;
  return [dir, String(stat.dev), String(stat.ino), String(stat.birthtimeNs)];
}

function completed(dir) {
  try {
    if (existsSync(keep(dir))) return null;
    const stamp = lstatSync(marker(dir), { bigint: true });
    if (!stamp.isFile() || stamp.size > 16384n) return null;
    const record = JSON.parse(readFileSync(marker(dir), 'utf8'));
    const actual = identity(dir);
    if (!actual || !isDeepStrictEqual(record.identity, actual)) return null;
    if (!Number.isInteger(record.exitCode)) return null;
    return { dir, script: record.script, time: stamp.mtimeNs, success: record.exitCode === 0 };
  } catch {
    return null;
  }
}

// A borrower can arrive before the maker exits. The keep mark lives beside
// the run, so neither the supplied evidence nor its immutable site is modified.
function protectSupplied(out) {
  const root = canonical(join(homedir(), '.dharma', 'bunki', 'corridor'));
  if (!inside(root, out)) return;
  const [check, name] = relative(root, out).split(sep);
  if (!check || !name || !runName.test(name)) return;
  const dir = join(root, check, name);
  try {
    writeFileSync(keep(dir), '', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

function retainManualRuns(dir, script, id, exitCode) {
  if (!runName.test(basename(dir)) || existsSync(keep(dir))) return;
  writeFileSync(marker(dir), JSON.stringify({ identity: id, script, exitCode }), {
    flag: 'wx',
    mode: 0o600,
  });
  const base = dirname(dir);
  const owned = readdirSync(base)
    .filter((name) => name.startsWith('.') && name.endsWith('.bunki-completed'))
    .map((name) => name.slice(1, -'.bunki-completed'.length))
    .filter((name) => runName.test(name))
    .map((name) => completed(join(base, name)))
    .filter((entry) => entry?.script === script && entry.success === (exitCode === 0))
    .sort((a, b) => (a.time > b.time ? -1 : a.time < b.time ? 1 : b.dir.localeCompare(a.dir)));
  for (const entry of owned.slice(3)) {
    const current = completed(entry.dir);
    if (current?.script !== script || current.time !== entry.time) continue;
    rmSync(entry.dir, { recursive: true, force: true });
    rmSync(marker(entry.dir), { force: true });
  }
}

export function resolveCorridorSite() {
  const supplied = process.env.KAIRO_SITE_DIR;
  const suppliedDigest = process.env.KAIRO_ARTIFACT_SHA256;
  if (selected) {
    assert.equal(supplied, requested, 'A process cannot switch its tested Corridor artifact');
    assert.equal(
      suppliedDigest,
      requestedDigest,
      'A process cannot switch its pinned artifact digest',
    );
    return selected;
  }
  const run = mkdtempSync(join(resolveCorridorEvidence(), 'runtime-'));
  const receipt = {
    schemaVersion: 1,
    mode: supplied === undefined ? 'assembled' : 'supplied',
    status: 'pending',
  };
  try {
    let site;
    if (supplied !== undefined) {
      assert(isAbsolute(supplied), 'KAIRO_SITE_DIR must name an absolute staged artifact');
      site = realpathSync(supplied);
      protectSupplied(site);
    } else {
      site = join(run, 'site');
      const output = execFileSync(
        process.execPath,
        [join(ROOT, 'scripts/build-corridor-site.mjs'), '--out', site],
        { cwd: ROOT, encoding: 'utf8', timeout: 120_000 },
      );
      writeFileSync(join(run, 'assembly.json'), output);
    }
    // An explicit digest permits testing a prior immutable candidate while
    // another worker edits source. Publication still uses verifyArtifact with
    // source identity and clean-tree requirements in the release runner.
    let identity;
    if (suppliedDigest !== undefined) {
      assert(supplied !== undefined, 'A pinned digest requires KAIRO_SITE_DIR');
      assert.match(suppliedDigest, /^[a-f0-9]{64}$/u);
      const bundled = verifyBundledArtifact(site);
      assert.equal(
        bundled.artifactSha256,
        suppliedDigest,
        'Artifact differs from the explicitly pinned candidate',
      );
      identity = {
        gitSha: bundled.gitSha,
        sourceDirty: bundled.sourceDirty,
        artifactSha256: bundled.artifactSha256,
        sourceAssetSha256: bundled.sourceAssetSha256,
      };
    } else identity = verifyArtifact(site);
    const manifest = JSON.parse(readFileSync(join(site, 'build-identity.json'), 'utf8'));
    Object.assign(receipt, {
      status: 'passed',
      ...identity,
      sourceCompared: suppliedDigest === undefined,
      modules: manifest.modules,
    });
    writeFileSync(join(run, 'selection.json'), JSON.stringify(receipt, null, 2) + '\n');
    requested = supplied;
    requestedDigest = suppliedDigest;
    selected = site;
    return selected;
  } catch (error) {
    if (error.stdout || error.stderr) {
      writeFileSync(
        join(run, 'assembly-error.log'),
        String(error.stdout || '') + String(error.stderr || ''),
      );
    }
    Object.assign(receipt, { status: 'failed', error: error.message });
    writeFileSync(join(run, 'selection.json'), JSON.stringify(receipt, null, 2) + '\n');
    throw error;
  }
}
