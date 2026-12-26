/** Truthful battery execution and behavioral regression checks for release gates. */
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { clearTimeout, setTimeout } from 'node:timers';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { buildCorridorModules } from './build-reading-module.mjs';
import { corridorAssetFiles } from './corridor-assets.mjs';
import { verifyRelease } from './release/version.mjs';
import {
  acceptanceEnvironment,
  digest,
  exactIds,
  requireGateAttemptEvidence,
  sourceSnapshot,
} from './ci/verification-admission.mjs';
import {
  gateEvidenceDeclaration,
  evidenceInvocation,
  requireApprovedInvocation,
  plannedProofContract,
  validateGateEvidence,
  RELEASE_GROUPS,
} from './ci/gate-evidence.mjs';
import { deriveWordSavedAnswerIdentity } from './ci/vh-retained-report-contracts.mjs';
import { commandCheckEvidence } from './ci/command-check-contracts.mjs';
import { validateReaderEnglishEvidence } from './ci/vh-media-report-contracts.mjs';
import {
  englishSourcePins,
  englishExpectations,
} from '../prototypes/corridor/tools/reader-english-rung.mjs';
import { syntheticEnglishReceipt } from '../prototypes/corridor/tools/reader-english-rung-controls.mjs';
import {
  loadHfix2cPins,
  validateHfix2cFocused,
  validateHfix2cLaneAdmission,
} from './ci/vh-hfix2c-report-contracts.mjs';
import { loadHfix2dPins, validateHfix2dReport } from './ci/vh-hfix2d-report-contracts.mjs';
import {
  BATCH3_SUITES,
  BATCH3_REPORT_TYPES,
  loadBatch3Pins,
  validateBatch3Admission,
} from './ci/vh-batch3-report-contracts.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(SELF), '..');
const DEFAULT_TIMEOUT_MS = 20 * 60 * 1000;
const now = () => new Date().toISOString();
const inside = (parent, child) => {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
};
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => {
  writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
};

function freshOutput(path, root = ROOT) {
  const requested = resolve(path);
  let ancestor = requested;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const out = resolve(realpathSync(ancestor), relative(ancestor, requested));
  const permitted = [join(homedir(), '.dharma')];
  if (process.env.CI && process.env.RUNNER_TEMP) permitted.push(resolve(process.env.RUNNER_TEMP));
  assert(!inside(realpathSync(root), out), 'Evidence must not be written into the checkout');
  assert(
    permitted.some((base) => inside(base, out)),
    'Evidence must be under ~/.dharma or CI RUNNER_TEMP',
  );
  mkdirSync(out, { recursive: true });
  assert.equal(
    readdirSync(out).length,
    0,
    'Use a fresh output directory; stale evidence is not a new pass',
  );
  return out;
}

export function verifyArtifact(path, requireClean = false) {
  const site = resolve(path);
  const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const manifest = json(join(site, 'build-identity.json'));
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.product, 'KAIRO');
  assert.deepEqual(
    manifest.release,
    verifyRelease(ROOT),
    'Release metadata differs from the candidate',
  );
  assert.equal(manifest.buildId, `${manifest.release.version}+git.${manifest.gitSha.slice(0, 12)}`);
  assert.equal(
    manifest.gitSha,
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
  );
  if (process.env.CI && process.env.GITHUB_SHA)
    assert.equal(
      manifest.gitSha,
      process.env.GITHUB_SHA,
      'Artifact is not the requested CI candidate',
    );
  assert.equal(typeof manifest.sourceDirty, 'boolean');
  if (requireClean) {
    assert.equal(manifest.sourceDirty, false, 'A dirty source build cannot publish');
    assert.equal(
      execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim(),
      '',
      'Source changed after assembly',
    );
  }
  const walk = (directory) =>
    readdirSync(directory)
      .sort()
      .flatMap((name) => {
        const file = join(directory, name);
        const stat = lstatSync(file);
        assert(!stat.isSymbolicLink(), 'The tested artifact cannot contain symlinks');
        if (stat.isDirectory()) return walk(file);
        assert(stat.isFile(), 'Unsupported artifact entry');
        return [file];
      });
  const actual = walk(site)
    .filter((file) => file !== join(site, 'build-identity.json'))
    .map((file) => {
      const bytes = readFileSync(file);
      return {
        path: relative(site, file).split(sep).join('/'),
        bytes: bytes.length,
        sha256: sha256(bytes),
      };
    });
  assert(actual.length > 0, 'The artifact is empty');
  assert(
    isDeepStrictEqual(actual, manifest.files),
    'Artifact contents differ from their assembly manifest',
  );
  assert.equal(
    sha256(JSON.stringify(actual)),
    manifest.artifactSha256,
    'Artifact digest disagrees',
  );
  const modules = buildCorridorModules(ROOT);
  const moduleByPath = new Map(modules.map((module) => [module.path, module]));
  const source = join(ROOT, 'prototypes/corridor');
  const sourceInputs = [
    ...corridorAssetFiles(source).map((file) => ({
      path: relative(source, file).split(sep).join('/'),
      sha256: sha256(readFileSync(file)),
    })),
    ...modules.map((module) => ({ path: module.path, sha256: sha256(module.bytes) })),
  ].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const actualPaths = new Set(actual.map((file) => file.path));
  const requiredPaths = new Set([...sourceInputs.map((file) => file.path), '404.html']);
  const missing = [...requiredPaths].filter((path) => !actualPaths.has(path));
  const extra = [...actualPaths].filter((path) => !requiredPaths.has(path));
  // A 23k-entry assertion diff can exhaust Node's heap on an incomplete build.
  // Compare the entire set, but keep its rejection diagnostic bounded.
  assert(
    missing.length === 0 && extra.length === 0,
    `Artifact must contain the complete runtime asset set; missing ${missing.length} (${missing.slice(0, 5).join(', ')}), unexpected ${extra.length} (${extra.slice(0, 5).join(', ')})`,
  );
  assert.equal(
    sha256(JSON.stringify(sourceInputs)),
    manifest.sourceAssetSha256,
    'Unstamped source digest disagrees',
  );
  for (const file of actual) {
    const source = join(
      ROOT,
      'prototypes/corridor',
      file.path === '404.html' ? 'index.html' : file.path,
    );
    const bytes = moduleByPath.get(file.path)?.bytes || readFileSync(source);
    const emitted =
      file.path === 'sw.js'
        ? Buffer.concat([
            Buffer.from(`self.KAIRO_ASSET_VERSION = "${manifest.sourceAssetSha256}";\n`),
            bytes,
          ])
        : bytes;
    assert.equal(
      sha256(emitted),
      file.sha256,
      `Tested asset differs from the candidate source: ${file.path}`,
    );
  }
  assert(
    isDeepStrictEqual(
      manifest.modules,
      modules.map((module) => ({
        path: module.path,
        compiler: module.compiler,
        inputs: module.inputs,
      })),
    ),
    'Compiled module inputs changed after assembly',
  );
  return {
    schemaVersion: 1,
    verifiedAt: now(),
    gitSha: manifest.gitSha,
    sourceDirty: manifest.sourceDirty,
    sourceAssetSha256: manifest.sourceAssetSha256,
    artifactSha256: manifest.artifactSha256,
    modules: manifest.modules,
    files: actual.length,
    site,
  };
}

function timeoutMs(value = DEFAULT_TIMEOUT_MS) {
  const parsed = Number(value);
  assert(
    Number.isSafeInteger(parsed) && parsed > 0,
    'Gate timeout must be a positive integer in milliseconds',
  );
  return parsed;
}

// The CI planner uses exactly the same default and validation as the child runner.
export { timeoutMs as gateTimeoutMs };

// Every entry is required. Deleting a verifier or corpus must fail, not skip.
export function batteryGates(out, env = process.env) {
  const node = (name, file, args = [], report) => ({
    name,
    command: process.execPath,
    args: [file, ...args],
    requiredPath: file,
    ...(report ? { report } : {}),
  });
  const npm = (name, script, args = []) => ({
    name,
    command: 'npm',
    args: ['run', script, ...args],
  });
  const tool = (file) => `prototypes/corridor/tools/${file}.mjs`;
  const report = (gate, type, name = 'verification-report.json') => ({
    path: join(out, gate, name),
    type,
  });
  const py =
    env.KAIRO_CORPUS_PYTHON ||
    (existsSync(join(homedir(), '.venv-bunki-corpus/bin/python'))
      ? join(homedir(), '.venv-bunki-corpus/bin/python')
      : 'python3');
  return [
    node('release-gates', 'scripts/verify-release-gates.mjs', [
      '--out',
      join(out, 'runner-verification'),
    ]),
    node(
      'corridor-build',
      'scripts/verify-corridor-build.mjs',
      [],
      report('corridor-build', 'checks'),
    ),
    node('reference-core', 'tools/test-reference-core.mjs', [
      '--evidence-out',
      join(out, 'reference-core'),
    ]),
    node('reference-data', 'tools/build-reference-data.mjs', ['--check']),
    node('gloss-text', tool('test-gloss-text')),
    node('reference-ui-contracts', tool('test-reference-ui')),
    node('skip-core', tool('test-skip-core')),
    node('skip-ui-contracts', tool('test-skip-ui')),
    node('kanji-capture', tool('test-kanji-capture')),
    ...['chromium', 'webkit'].map((engine) => {
      const name = engine === 'chromium' ? 'kanji-trust' : 'kanji-trust-webkit';
      return {
        ...node(name, tool('verify-kanji-trust'), [], {
          ...report(name, 'kanji-trust', 'verify-kanji-trust.json'),
          engine,
        }),
        env: { KAIRO_BROWSER: engine },
      };
    }),
    ...['hfix2a', 'hfix2a-item-a'].flatMap((type) =>
      ['chromium', 'webkit'].map((engine) => {
        const name = engine === 'chromium' ? type : `${type}-webkit`;
        return {
          ...node(name, tool(`verify-${type}`), [], {
            ...report(name, type, 'result.json'),
            engine,
          }),
          // Both producers can succeed in diagnostic mode; only the complete
          // branch schedule is acceptance, regardless of the caller's shell.
          env: { KAIRO_BROWSER: engine, HFIX2A_MODE: 'branch', HFIX2A_CASE: '' },
        };
      }),
    ),
    ...['hfix2c', 'hfix2c-contrast'].flatMap((suite) =>
      ['chromium', 'webkit'].map((engine) => {
        const name = engine === 'chromium' ? suite : `${suite}-webkit`;
        const focused = suite === 'hfix2c';
        return {
          ...node(
            name,
            focused ? tool('verify-hfix2c') : 'scripts/ci/run-hfix2c-contrast-gate.mjs',
            [],
            {
              ...report(
                name,
                focused ? 'hfix2c' : 'hfix2c-three-state-contrast',
                focused ? 'result.json' : 'lane-admission.json',
              ),
              engine,
            },
          ),
          env: {
            KAIRO_BROWSER: engine,
            ...(focused ? { HFIX2C_MODE: 'branch', HFIX2C_CASE: '', HFIX2C_BASE: '' } : {}),
          },
        };
      }),
    ),
    ...['chromium', 'webkit'].map((engine) => {
      const name = engine === 'chromium' ? 'hfix2d' : 'hfix2d-webkit';
      return {
        ...node(name, tool('verify-hfix2d'), [], { ...report(name, 'hfix2d'), engine }),
        env: {
          KAIRO_BROWSER: engine,
          KAIRO_EXPECT_GITSHA: env.KAIRO_SITE_DIR
            ? json(join(env.KAIRO_SITE_DIR, 'build-identity.json')).gitSha
            : '',
        },
      };
    }),
    ...BATCH3_SUITES.flatMap((suite) =>
      ['chromium', 'webkit'].map((engine) => {
        const name = engine === 'chromium' ? suite : `${suite}-webkit`;
        return {
          ...node(name, `scripts/ci/run-${suite}-gate.mjs`, [], {
            ...report(name, `batch3-${suite}`, 'lane-admission.json'),
            engine,
          }),
          env: { KAIRO_BROWSER: engine },
        };
      }),
    ),
    node(
      'word-saved-answer',
      tool('test-word-saved-answer'),
      [],
      report('word-saved-answer', 'checks'),
    ),
    node(
      'word-saved-answer-controls',
      tool('test-word-saved-answer-controls'),
      [],
      report('word-saved-answer-controls', 'checks'),
    ),
    {
      ...node('word-saved-answer-mutation-controls', tool('test-word-saved-answer'), [
        '--controls',
      ]),
      timeoutMs: 40 * 60 * 1000,
    },
    node('navigation-returns', tool('test-navigation-returns')),
    node('reference-packaging', tool('test-reference-packaging')),
    node('skip-packaging', tool('test-skip-packaging')),
    node('reference-browser', tool('verify-reference')),
    node('reference-connections', tool('verify-reference-connections')),
    node('skip-browser', tool('verify-skip-ui')),
    node('skip-standalone', tool('verify-skip-standalone')),
    npm('format-check', 'format:check'),
    npm('lint', 'lint'),
    node('corridor-lint', 'node_modules/eslint/bin/eslint.js', [
      '--no-ignore',
      '--config',
      'scripts/corridor-eslint.config.mjs',
      'prototypes/corridor/corridor.js',
      'prototypes/corridor/reading-controller.mjs',
      'prototypes/corridor/teacher-context.mjs',
      'prototypes/corridor/teacher-drafts.mjs',
      'prototypes/corridor/teacher-draft-controller.mjs',
      'prototypes/corridor/sentence-drafts.mjs',
      'prototypes/corridor/sentence-draft-controller.mjs',
      'prototypes/corridor/reading-position.mjs',
      'prototypes/corridor/feed-controller.mjs',
      'prototypes/corridor/assessment-controller.mjs',
      'prototypes/corridor/assessment-v2-controller.mjs',
      'prototypes/corridor/assessment-learning.mjs',
      'prototypes/corridor/assessment-question-practice.mjs',
      'prototypes/corridor/assessment-question-source.mjs',
      'prototypes/corridor/assessment-question-view.mjs',
      'prototypes/corridor/assessment-cloze.mjs',
      'prototypes/corridor/assessment-delivery.mjs',
      'prototypes/corridor/assessment-view.mjs',
      'prototypes/corridor/assessment-finalization.mjs',
      'prototypes/corridor/assessment-received.mjs',
      'prototypes/corridor/assessment-enrichment.mjs',
      'prototypes/corridor/record-controller.mjs',
      'prototypes/corridor/record-host.mjs',
      'prototypes/corridor/record-app.mjs',
      'prototypes/corridor/record-binding.mjs',
      'prototypes/corridor/record-sync.mjs',
      'prototypes/corridor/publisher-controller.mjs',
      'prototypes/corridor/source-inbox.mjs',
      'prototypes/corridor/source-processing.mjs',
      'prototypes/corridor/sw.js',
      'prototypes/corridor/corridor-ink.js',
      'prototypes/corridor/dictionary-worker.js',
      'prototypes/corridor/drift-layer.js',
    ]),
    npm('typecheck', 'typecheck'),
    {
      name: 'teacher-context-contract',
      command: process.execPath,
      args: ['--test', tool('teacher-context.test')],
      requiredPath: tool('teacher-context.test'),
    },
    node('teacher-context-integration', tool('verify-teacher-context')),
    {
      name: 'teacher-drafts-contract',
      command: process.execPath,
      args: ['--test', tool('teacher-drafts.test'), tool('teacher-draft-controller.test')],
      requiredPath: tool('teacher-drafts.test'),
    },
    node('teacher-drafts-integration', tool('verify-teacher-drafts')),
    {
      name: 'sentence-drafts-contract',
      command: process.execPath,
      args: ['--test', tool('sentence-drafts.test'), tool('sentence-draft-controller.test')],
      requiredPath: tool('sentence-drafts.test'),
    },
    node('sentence-drafts-integration', tool('verify-sentence-drafts')),
    node('browser-audio-silence-contract', tool('browser-audio-silence.test')),
    // V (2026-10-17). Both suites existed and neither was gated: test-approved-voice was a
    // named by-design red, and test-excerpt-narration threw at import, so the quote audio John
    // asked for on 09-29 had no executing test at all. voice-lock is the comparison that was
    // missing between the renderer, the manifests and the runtime.
    node('voice-lock', tool('verify-voice-lock'), ['--require-complete']),
    {
      name: 'approved-voice-contract',
      command: process.execPath,
      args: ['--test', tool('test-approved-voice'), tool('test-dynamic-tts-contract')],
      requiredPath: tool('test-approved-voice'),
    },
    {
      name: 'excerpt-narration-contract',
      command: process.execPath,
      args: ['--test', tool('test-excerpt-narration')],
      requiredPath: tool('test-excerpt-narration'),
    },
    node('source-kanji-practice-contract', tool('source-kanji-practice.test')),
    node('source-kanji-practice-integration', tool('verify-source-kanji-practice')),
    node(
      'kanji-world-encounter',
      tool('verify-kanji-world-encounter'),
      [],
      report('kanji-world-encounter', 'checks'),
    ),
    {
      name: 'source-inbox-contract',
      command: process.execPath,
      args: [
        '--test',
        tool('source-inbox.test'),
        tool('listening-intake.test'),
        tool('timed-transcript.test'),
        tool('file-intake.test'),
        tool('sentence-practice.test'),
        join(ROOT, 'apps/kairo-ios/Tests/HostBridge.test.mjs'),
      ],
      requiredPath: tool('source-inbox.test'),
    },
    node('source-inbox-integration', tool('verify-source-inbox')),
    node('listening-intake-integration', tool('verify-listening-intake')),
    node('timed-transcript-integration', tool('verify-timed-transcript')),
    node('source-learning-integration', tool('verify-source-learning')),
    node('sentence-practice-integration', tool('verify-sentence-practice')),
    node('sentence-feedback-integration', tool('verify-sentence-feedback')),
    node('bundled-practice-integration', tool('verify-bundled-practice')),
    node('bundled-listening-integration', tool('verify-bundled-listening')),
    node('bundled-listening-catalog', tool('build-listening-cues'), ['--check']),
    node('bundled-listening-failures', tool('verify-listening-failures')),
    node('later-encounters-contracts', tool('sentence-reading.test')),
    node('later-encounters-integration', tool('verify-later-encounters')),
    {
      name: 'source-processing-contract',
      command: process.execPath,
      args: ['--test', tool('source-processing.test')],
      requiredPath: tool('source-processing.test'),
    },
    node('source-processing-integration', tool('verify-source-processing')),
    node('tutor-request-binding-integration', tool('verify-tutor-request-binding')),
    {
      name: 'reading-position-contract',
      command: process.execPath,
      args: ['--test', tool('reading-position.test')],
      requiredPath: tool('reading-position.test'),
    },
    node('reading-position-integration', tool('verify-record-reading-position')),
    npm('vitest', 'test'),
    {
      name: 'desktop-host',
      command: process.execPath,
      args: [
        '--test',
        'prototypes/bunki-desktop/test/host.test.cjs',
        'prototypes/bunki-desktop/test/boundaries.test.cjs',
        'prototypes/bunki-desktop/test/feed-network.test.cjs',
        'prototypes/bunki-desktop/test/feed-service.test.cjs',
        'prototypes/bunki-desktop/test/publisher-network.test.cjs',
        'prototypes/bunki-desktop/test/publisher-reader.test.cjs',
        'prototypes/bunki-desktop/test/publisher-alma.test.cjs',
        'prototypes/bunki-desktop/test/native-rpc-byte-port.test.cjs',
        'prototypes/bunki-desktop/test/host-stage.test.cjs',
        'prototypes/bunki-desktop/test/native-cloud-sync.test.cjs',
        'prototypes/bunki-desktop/test/record-sync-ipc.test.cjs',
        'prototypes/bunki-desktop/test/native-files.test.cjs',
        'prototypes/bunki-desktop/test/native-intake.test.cjs',
        'prototypes/bunki-desktop/test/main-document-trust.test.cjs',
      ],
      requiredPath: 'prototypes/bunki-desktop/test/host.test.cjs',
    },
    node(
      'corridor',
      tool('verify-corridor'),
      ['--shots', join(out, 'corridor/screenshots')],
      report('corridor', 'checks'),
    ),
    node(
      'corridor-a11y',
      tool('verify-corridor-accessibility'),
      [],
      report('corridor-a11y', 'checks'),
    ),
    npm('writing-room', 'verify:writing-room'),
    {
      ...node('shelf-search', tool('verify-shelf-search'), [], {
        ...report('shelf-search', 'shelf-search', 'shelf-search-report.json'),
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    {
      ...node('record-note-views', tool('verify-record-note-views'), [], {
        ...report('record-note-views', 'record-note-views', 'receipt.json'),
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    {
      ...node('record-note-create', tool('verify-record-note-create'), [], {
        ...report('record-note-create', 'record-note-create', 'receipt.json'),
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    {
      ...node('record-note-lifecycle', tool('verify-record-note-lifecycle'), [], {
        ...report('record-note-lifecycle', 'record-note-lifecycle', 'receipt.json'),
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    {
      ...node('record-note-restore', tool('verify-record-note-restore'), [], {
        ...report('record-note-restore', 'record-note-restore', 'receipt.json'),
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    {
      ...node('record-practice-finalize', tool('verify-record-practice-finalize'), [], {
        ...report('record-practice-finalize', 'record-practice-finalize', 'receipt.json'),
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    node('storage-integ', tool('verify-corridor-storage-integrity')),
    node('assessment-bank', tool('verify-assessment-bank')),
    node('assessment-v2-controller', tool('verify-assessment-v2-controller')),
    node('assessment-learning', tool('verify-assessment-learning')),
    node('assessment-question-practice', tool('verify-assessment-question-practice')),
    node('assessment-question-source', tool('verify-assessment-question-source')),
    node('assessment-question-view', tool('verify-assessment-question-view')),
    {
      ...node('assessment-written-section', tool('verify-assessment-written-section')),
      env: { KAIRO_BROWSER: 'all' },
    },
    ...['assessment-v2-finalize', 'assessment-room', 'assessment-app', 'assessment-standalone'].map(
      (name) => ({
        ...node(name, tool(`verify-${name}`)),
        env: { KAIRO_BROWSER: 'all' },
      }),
    ),
    // Real JLPT papers stay on the learner's device: the private importer, and a hash denylist
    // that fails any tracked file carrying their text or bytes (it plants its own fixtures first).
    {
      ...node('assessment-private-import', tool('verify-assessment-private-import')),
      env: { KAIRO_BROWSER: 'all' },
    },
    node('official-content-guard', 'scripts/verify-no-official-content.mjs', [
      '--out',
      join(out, 'official-content-guard', 'report.json'),
    ]),
    node('record-integrity', tool('verify-record-integrity')),
    node('record-controller', tool('verify-record-controller')),
    {
      ...node('record-controller-webkit', tool('verify-record-controller')),
      env: { KAIRO_BROWSER: 'webkit' },
    },
    node('record-host', tool('verify-record-host')),
    { ...node('record-host-webkit', tool('verify-record-host')), env: { KAIRO_BROWSER: 'webkit' } },
    node('record-binding', tool('verify-record-binding')),
    node('record-sync', tool('verify-record-sync')),
    node('record-binding-browser', tool('verify-record-binding'), ['--browser']),
    {
      ...node('record-binding-webkit', tool('verify-record-binding'), ['--browser']),
      env: { KAIRO_BROWSER: 'webkit' },
    },
    ...['chromium', 'webkit'].flatMap((engine) => [
      {
        ...node(`record-sync-backup-${engine}`, tool('verify-record-sync-backup'), [], {
          path: join(out, `record-sync-backup-${engine}`, 'receipt.json'),
          type: 'record-sync-backup',
          engine,
        }),
        env: { KAIRO_BROWSER: engine },
      },
      {
        ...node(`record-app-${engine}`, tool('verify-record-app')),
        env: { KAIRO_BROWSER: engine },
      },
      {
        ...node(`record-live-${engine}`, tool('verify-record-live'), [], {
          path: join(out, `record-live-${engine}`, engine, 'receipt.json'),
          type: 'record-live',
          engine,
        }),
        env: { KAIRO_BROWSER: engine },
      },
      {
        ...node(`learning-record-${engine}`, tool('verify-learning-record'), ['--browser'], {
          path: join(out, `learning-record-${engine}`, 'learning-record.json'),
          type: 'learning-record',
          engine,
        }),
        env: { KAIRO_BROWSER: engine },
      },
      {
        ...node(`drift-record-${engine}`, tool('verify-drift-record'), [], {
          path: join(out, `drift-record-${engine}`, 'drift-record-report.json'),
          type: 'drift-record',
          engine,
        }),
        env: { KAIRO_BROWSER: engine },
      },
    ]),
    node('drift-layer-generated', tool('build-drift-layer'), ['--check']),
    node('drift-practice-priorities', tool('test-drift-practice-priorities')),
    npm('drift-fast', 'verify:drift:fast', [
      '--',
      '--out',
      join(out, 'drift-fast/report.json'),
      '--shots',
      join(out, 'drift-fast/screenshots'),
    ]),
    node(
      'drift-hunt',
      tool('verify-drift-hunt'),
      [],
      report('drift-hunt', 'drift-hunt', 'drift-hunt-report.json'),
    ),
    node('corridor-ai', tool('verify-corridor-ai')),
    node(
      'teaching-context',
      tool('test-teaching-context'),
      ['--evidence-out', join(out, 'teaching-context')],
      report('teaching-context', 'teaching-context', 'result.json'),
    ),
    node(
      'ai-adaptation',
      tool('verify-ai-adaptation'),
      ['--case', 'all', '--evidence-out', join(out, 'ai-adaptation')],
      report('ai-adaptation', 'ai-adaptation', 'receipt.json'),
    ),
    node(
      'search-fallback-core',
      tool('test-search-fallback'),
      ['--evidence-out', join(out, 'search-fallback-core')],
      report('search-fallback-core', 'search-fallback-core', 'receipt.json'),
    ),
    node(
      'search-fallback-ui',
      tool('verify-search-fallback'),
      ['--case', 'all', '--evidence-out', join(out, 'search-fallback-ui')],
      report('search-fallback-ui', 'search-fallback-ui', 'receipt.json'),
    ),
    node(
      'standalone-journey',
      tool('verify-journey'),
      ['--evidence-out', join(out, 'standalone-journey')],
      report('standalone-journey', 'standalone-journey', 'results.json'),
    ),
    node('import-provider', tool('verify-import-provider')),
    node('playback', tool('verify-playback')),
    // V finisher (2026-10-17): the shipped narration through real media elements — every other
    // playback gate replaces Audio with a double, so none had ever played a real clip. Both engines:
    // the CI default is one, so the gate asks for all, as guided-session does
    { ...node('narration-media', tool('verify-narration-media')), env: { KAIRO_BROWSER: 'all' } },
    // F (2026-10-18): one type ladder and one ruby — a reading 10 px or more at half its word, never touching, a gloss
    // 13 px or more, at 200 % text too — and the two continuity moves (the shelf picture becomes the reader's picture;
    // the deck's next card arrives the way the last one left). Both engines: WebKit is the referee
    { ...node('type-ruby', tool('verify-type-ruby')), env: { KAIRO_BROWSER: 'all' } },
    { ...node('continuity', tool('verify-continuity')), env: { KAIRO_BROWSER: 'all' } },
    // R3 (2026-10-18): the sense a word's text uses, for every one of the reviewed taps, the flash while a sense is still to
    // come, and the class sweeps. One gate per engine: each runs 15–25 minutes, past the battery's default, so each
    // carries its own floor, twice its longest healthy run (battery.test: a measured run stays under half its timeout)
    {
      ...node('sense-truth', tool('verify-sense-truth')),
      env: { KAIRO_BROWSER: 'chromium' },
      timeoutMs: 60 * 60 * 1000,
    },
    {
      ...node('sense-truth-webkit', tool('verify-sense-truth')),
      env: { KAIRO_BROWSER: 'webkit' },
      timeoutMs: 60 * 60 * 1000,
    },
    // VH-1: one gate per engine. Three run past the battery's default, so each carries its own floor, at least twice its
    // longest healthy run: reader-doors with its controls (831 s WebKit), the Speak negatives one mutant at a time
    // (1,104 s WebKit, 22 controls) and reading-truth's full sweep (2,149–2,388 s; 4,801 s under fleet load)
    ...['chromium', 'webkit'].flatMap((engine) => {
      const suffix = engine === 'webkit' ? '-webkit' : '';
      return [
        ['record-depth', 'verify-record-depth', ['--controls']],
        ['speak', 'verify-speak', []],
        ['speak-negatives', 'verify-speak', ['--negatives'], 60 * 60 * 1000],
        ['vh-sense-controls', 'verify-vh-sense-controls', []],
        ['reader-doors', 'verify-reader-doors', [], 40 * 60 * 1000],
        ['reading-truth', 'verify-reading-truth', [], 3 * 60 * 60 * 1000],
        ['comb-0', 'verify-comb-0', []],
        ['sweep', 'verify-sweep', []],
        ['contrast-sweep', 'verify-contrast-sweep', []],
        ['design-reader-shelf', 'verify-design-reader-shelf', []],
      ].map(([name, file, args, floor]) => ({
        ...node(name + suffix, tool(file), args),
        env: { KAIRO_BROWSER: engine },
        ...(floor ? { timeoutMs: floor } : {}),
      }));
    }),
    node('vh-voice-controls', tool('verify-vh-voice-controls')),
    // G1–G6 (one-hand): the word's grammar — the page and its cut (G1), depth and the help ledger (G2), the tap ladder
    // (G3), ink (G4), hold = seal (G5) and the scale thread (G6) — with every slice's negative controls. One gate per
    // engine: each runs 22–25 minutes with controls (site-5: 1,309 s Chromium, 1,521 s WebKit), so each carries its own
    // floor, twice its longest healthy run
    {
      ...node('word-grammar', tool('verify-word-grammar'), ['--controls']),
      env: { KAIRO_BROWSER: 'chromium' },
      timeoutMs: 60 * 60 * 1000,
    },
    {
      ...node('word-grammar-webkit', tool('verify-word-grammar'), ['--controls']),
      env: { KAIRO_BROWSER: 'webkit' },
      timeoutMs: 60 * 60 * 1000,
    },
    // the living-thread guided session (operator-approved 2026-09-23): journey, real deck, moments
    { ...node('guided-session', tool('verify-guided-session')), env: { KAIRO_BROWSER: 'all' } },
    // …its engine rules and set-versus-bank checks, and its offline and single-file claims
    {
      name: 'guided-session-contract',
      command: process.execPath,
      args: ['--test', tool('guided-session.test')],
      requiredPath: tool('guided-session.test'),
    },
    node('guided-offline', tool('verify-guided-offline')),
    // the reader's and the room's Japanese lookup: exact entry identity, help attribution, capture
    // context and undo, and a failed list write kept as a draft (with its negative control)
    {
      ...node('annotation-lookup', tool('verify-annotation-lookup')),
      env: { KAIRO_BROWSER: 'all' },
    },
    node('reading-candidates', tool('verify-reading-candidates')),
    {
      ...node('reading-candidates-webkit', tool('verify-reading-candidates')),
      env: { KAIRO_BROWSER: 'webkit' },
    },
    node('personal-reading', tool('verify-personal-reading')),
    {
      ...node('personal-reading-webkit', tool('verify-personal-reading')),
      env: { KAIRO_BROWSER: 'webkit' },
    },
    node('source-shelf', tool('verify-source-shelf')),
    {
      ...node('source-shelf-webkit', tool('verify-source-shelf')),
      env: { KAIRO_BROWSER: 'webkit' },
    },
    node('publisher-contracts', tool('verify-publisher-reading'), [], {
      path: join(out, 'publisher-contracts/receipt.json'),
      type: 'publisher',
      mode: 'contracts',
    }),
    {
      ...node('alma-reading', tool('verify-alma-reading'), [], {
        path: join(out, 'alma-reading/receipt.json'),
        type: 'alma-reading',
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    {
      ...node('publisher-reading', tool('verify-publisher-reading'), ['--ui'], {
        path: join(out, 'publisher-reading/receipt.json'),
        type: 'publisher',
        mode: 'ui',
        engine: 'chromium',
        offlineFault: 'context-offline',
      }),
      env: { KAIRO_BROWSER: 'chromium', KAIRO_PUBLISHER_OFFLINE_FAULT: 'context-offline' },
    },
    {
      ...node('publisher-reading-webkit', tool('verify-publisher-reading'), ['--ui'], {
        path: join(out, 'publisher-reading-webkit/receipt.json'),
        type: 'publisher',
        mode: 'ui',
        engine: 'webkit',
        offlineFault: 'server-disconnected',
      }),
      env: { KAIRO_BROWSER: 'webkit', KAIRO_PUBLISHER_OFFLINE_FAULT: 'server-disconnected' },
    },
    node('tutor-quiz-storage', tool('verify-tutor-quiz-storage'), [], {
      path: join(out, 'tutor-quiz-storage/receipt.json'),
      type: 'tutor-quiz',
      engine: 'chromium',
    }),
    {
      ...node('tutor-quiz-storage-webkit', tool('verify-tutor-quiz-storage'), [], {
        path: join(out, 'tutor-quiz-storage-webkit/receipt.json'),
        type: 'tutor-quiz',
        engine: 'webkit',
      }),
      env: { KAIRO_BROWSER: 'webkit' },
    },
    node('offline', tool('verify-offline'), [], { path: join(out, 'offline'), type: 'offline' }),
    {
      ...node('prefetch-lifecycle', tool('verify-prefetch-lifecycle'), [], {
        path: join(out, 'prefetch-lifecycle/receipt.json'),
        type: 'prefetch-lifecycle',
        engines: ['chromium', 'webkit'],
      }),
      env: { KAIRO_BROWSER: 'all' },
    },
    node('mock', tool('verify-mock')),
    node('assessment-controller', tool('verify-assessment-controller')),
    {
      ...node('practice-history', tool('verify-practice-history'), [], {
        path: join(out, 'practice-history/receipt.json'),
        type: 'practice',
        engine: 'chromium',
        offlineFault: 'server-disconnected',
      }),
      env: { KAIRO_BROWSER: 'chromium', KAIRO_PRACTICE_OFFLINE_FAULT: 'server-disconnected' },
    },
    {
      ...node('practice-history-webkit', tool('verify-practice-history'), [], {
        path: join(out, 'practice-history-webkit/receipt.json'),
        type: 'practice',
        engine: 'webkit',
        offlineFault: 'server-disconnected',
      }),
      env: { KAIRO_BROWSER: 'webkit', KAIRO_PRACTICE_OFFLINE_FAULT: 'server-disconnected' },
    },
    node('kagami', tool('verify-kagami')),
    // card-system slice 1: the button, the counts and the session are one queue; three presets
    node('srs-today', tool('verify-srs-today')),
    // SRS FULLPROOF: does a card come back when it promised, on every surface (the deck player, the saved-word review,
    // the context deck, your own texts), with its negative controls; one gate per engine, each with its own floor,
    // over twice its longest healthy run (36 min Chromium, 37 min WebKit, both with controls, 10-19)
    {
      ...node('srs-conformance', tool('verify-srs-conformance'), [], {
        ...report('srs-conformance', 'srs-conformance', 'srs-conformance.json'),
        engine: 'chromium',
      }),
      env: { KAIRO_BROWSER: 'chromium' },
      timeoutMs: 80 * 60 * 1000,
    },
    {
      ...node('srs-conformance-webkit', tool('verify-srs-conformance'), [], {
        ...report('srs-conformance-webkit', 'srs-conformance', 'srs-conformance.json'),
        engine: 'webkit',
      }),
      env: { KAIRO_BROWSER: 'webkit' },
      timeoutMs: 80 * 60 * 1000,
    },
    node(
      'native-readings',
      tool('verify-native-readings'),
      [
        '--shots',
        join(out, 'native-readings/screenshots'),
        '--report',
        join(out, 'native-readings/report.json'),
      ],
      report('native-readings', 'native', 'report.json'),
    ),
    npm('replay', 'test:replay'),
    npm('export', 'verify:export'),
    npm('e2e-build', 'test:e2e:build'),
    npm('e2e', 'test:e2e', ['--', '--output', join(out, 'expo-e2e')]),
    {
      name: 'corpus-pytest',
      command: py,
      args: ['-m', 'pytest', 'tests', '-q', '-m', 'not realdata'],
      cwd: 'corpus',
      requiredPath: 'corpus/tests',
    },
    {
      name: 'reading-facets',
      command: py,
      args: [
        '-m',
        'pytest',
        '-p',
        'no:cacheprovider',
        'prototypes/corridor/tools/test_reading_facets.py',
        '-q',
      ],
      requiredPath: 'prototypes/corridor/tools/test_reading_facets.py',
    },
  ].map((gate) => ({
    ...gate,
    ...(gate.name === 'drift-fast' ? { report: report('drift-fast', 'drift', 'report.json') } : {}),
    ...([
      'practice',
      'publisher',
      'tutor-quiz',
      'record-live',
      'learning-record',
      'drift-record',
      'record-sync-backup',
      'offline',
      'drift-hunt',
      'shelf-search',
      'record-note-views',
      'record-note-create',
      'record-note-lifecycle',
      'record-note-restore',
      'record-practice-finalize',
      'alma-reading',
      'prefetch-lifecycle',
      'native',
      'teaching-context',
      'ai-adaptation',
      'search-fallback-core',
      'search-fallback-ui',
      'standalone-journey',
      'kanji-trust',
      'hfix2a',
      'hfix2a-item-a',
      'srs-conformance',
      'hfix2c',
      'hfix2c-three-state-contrast',
      'hfix2d',
      ...BATCH3_REPORT_TYPES,
    ].includes(gate.report?.type)
      ? {
          report: {
            ...gate.report,
            artifactSha256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
            ...([
              'hfix2a',
              'hfix2a-item-a',
              'hfix2c',
              'hfix2c-three-state-contrast',
              'hfix2d',
              ...BATCH3_REPORT_TYPES,
            ].includes(gate.report.type)
              ? {
                  siteIdentity: env.KAIRO_SITE_DIR
                    ? json(join(env.KAIRO_SITE_DIR, 'build-identity.json'))
                    : null,
                }
              : {}),
            ...([
              'hfix2c',
              'hfix2c-three-state-contrast',
              'hfix2d',
              ...BATCH3_REPORT_TYPES,
            ].includes(gate.report.type)
              ? { siteDir: env.KAIRO_SITE_DIR ? resolve(env.KAIRO_SITE_DIR) : null }
              : {}),
            ...(gate.report.type === 'kanji-trust'
              ? { siteDir: env.KAIRO_SITE_DIR ? resolve(env.KAIRO_SITE_DIR) : null }
              : {}),
            ...(gate.report.type === 'standalone-journey'
              ? {
                  siteDir: env.KAIRO_SITE_DIR ? resolve(env.KAIRO_SITE_DIR) : null,
                  sourceAssetSha256: env.KAIRO_SITE_DIR
                    ? json(join(env.KAIRO_SITE_DIR, 'build-identity.json')).sourceAssetSha256
                    : null,
                  builderSha256: createHash('sha256')
                    .update(readFileSync(resolve(ROOT, tool('build-standalone'))))
                    .digest('hex'),
                }
              : {}),
            ...(gate.report.type === 'record-practice-finalize'
              ? {
                  practiceSource: env.KAIRO_SITE_DIR
                    ? practiceGateSourceMetadata(
                        env.KAIRO_SITE_DIR,
                        env.KAIRO_VERIFIED_ARTIFACT_SHA256,
                      )
                    : null,
                }
              : {}),
            ...(gate.report.type === 'native'
              ? { readerEnglishRungSources: englishSourcePins(ROOT) }
              : {}),
            ...(['drift-hunt', 'native'].includes(gate.report.type) ? { engine: 'chromium' } : {}),
            ...([
              'drift-hunt',
              'shelf-search',
              'record-note-views',
              'record-note-create',
              'record-note-lifecycle',
              'record-note-restore',
              'record-practice-finalize',
              'alma-reading',
              'prefetch-lifecycle',
              'native',
              'teaching-context',
              'ai-adaptation',
              'search-fallback-core',
              'search-fallback-ui',
              'standalone-journey',
              'hfix2a',
              'hfix2a-item-a',
              'srs-conformance',
              'hfix2c',
              'hfix2c-three-state-contrast',
              'hfix2d',
              ...BATCH3_REPORT_TYPES,
            ].includes(gate.report.type)
              ? {
                  sourceSha256: existsSync(resolve(ROOT, gate.requiredPath))
                    ? createHash('sha256')
                        .update(readFileSync(resolve(ROOT, gate.requiredPath)))
                        .digest('hex')
                    : null,
                }
              : {}),
          },
        }
      : {}),
    // a gate that runs longer than the battery's default carries its own floor; the battery's own timeout still rules the
    // rest, and a longer one raises every gate
    timeoutMs: Math.max(timeoutMs(env.KAIRO_BATTERY_TIMEOUT_MS), gate.timeoutMs || 0),
    env: {
      ...(env.KAIRO_SITE_DIR
        ? { KAIRO_SITE_DIR: env.KAIRO_SITE_DIR, KAIRO_ASSESSMENT_SITE_DIR: env.KAIRO_SITE_DIR }
        : {}),
      ...(env.KAIRO_VERIFIED_ARTIFACT_SHA256
        ? {
            KAIRO_VERIFIED_ARTIFACT_SHA256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
            KAIRO_ARTIFACT_SHA256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
            KAIRO_BINDING_SITE_SHA256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
            KAIRO_PRACTICE_SITE_SHA256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
            KAIRO_ASSESSMENT_SITE_SHA256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
            KAIRO_PUBLISHER_SITE_SHA256: env.KAIRO_VERIFIED_ARTIFACT_SHA256,
          }
        : {}),
      KAIRO_BROWSER: 'chromium',
      ...gate.env,
      KAIRO_EVIDENCE_DIR: join(out, gate.name),
    },
  }));
}

// Required behavioral coverage is independent of each producer's reported
// count. Duplicate or omitted cases cannot masquerade as a complete receipt.
const RECORD_GATE_CASES = {
  record: [
    'fresh-reload-recovers-one-transient-open-and-retains-identity',
    'restored-pointers-without-the-record-stay-protected',
    'legacy-record-archive-and-drift-migrate-through-app-boot',
    'capture-and-reading-completion-publish-durable-state-and-reload',
    'rendered-drift-flick-commits-judgment-and-observation-together',
    'list-edits-and-note-append-commit-without-losing-own-keys',
    'word-sheet-example-arrival-keeps-pressed-list-control-and-draft',
    'word-sheet-dictionary-arrival-clears-outside-release-and-ignores-dismissed-entry',
    'native-quota-abort-retains-note-input-and-session-draft',
    'list-membership-survives-render-during-native-commit',
    'note-receipt-repaints-current-tray-and-preserves-unrelated-list-draft',
    'ui-export-and-restore-preserve-portable-record-with-local-binding',
    'quota-target-commit-keeps-capture-ui-unpublished',
    'quota-target-commit-keeps-read-finish-ui-unpublished',
    'uncertain-target-commit-keeps-capture-ui-unpublished',
    'uncertain-target-commit-keeps-read-finish-ui-unpublished',
  ],
  learningControlled: [
    'saved-reading-selects-the-same-target-for-context-and-recall',
    'grade-rejection-keeps-schedule-log-stats-and-session-with-double-tap-guard',
    'queued-grade-recomputes-latest-card-and-preserves-concurrent-log-and-stats',
    'not-recalled-forces-again-even-if-another-grade-is-requested',
    'review-does-not-advance-a-replacement-session-after-ack',
    'stale-grade-refuses-removed-or-suspended-card-without-lost-latest-data',
    'undo-is-atomic-append-only-and-rejection-keeps-the-grade',
    'undo-does-not-overwrite-a-later-card-change',
    'acknowledged-grade-disposes-question-view-and-clears-transient-response-state',
    'undo-after-ungraded-skip-restores-the-actual-graded-item-and-removes-only-its-reinsertion',
    'timed-practice-short-step-records-only-the-first-scheduled-grade',
    'dojo-evidence-waits-for-ack-and-never-creates-schedule-state',
    'show-answer-turns-the-card-without-a-write-and-ignores-a-second-press',
    'quiz-answer-next-and-close-use-only-acknowledged-run-and-ignore-stale-buttons',
    'lesson-completion-atomically-files-score-and-evidence-after-ack',
    'explicit-enrollment-batch-is-one-save-deduplicated-and-keeps-deep-word-provenance',
    'probe-mint-and-evidence-wait-together-and-double-input-cannot-mint-twice',
    'preference-step-merges-latest-pacing-without-publishing-unacknowledged-value',
    'pace-panel-offers-three-presets-and-names-a-hand-set-schedule-custom',
    'word-review-render-fixture-starts-unbound',
    'word-review-shows-and-binds-its-saved-answer',
    'word-review-unavailable-face-refuses-grades-and-writes-nothing',
    'word-review-changed-answer-refuses-both-producers-and-asks-for-a-fresh-look',
    // INT-VH (2026-10-19): G2's twelve rows (7523134f, on VH-1's base 384d4a70) run in every mode, --browser included,
    // but were missing here, so no receipt of the current producer could be admitted. Added with the producer's names.
    'g2-definitions-lifted-from-the-authored-source',
    'g2-identity-is-the-word-as-it-reads-never-the-spelling-alone',
    'g2-depth-boundaries-need-stability-and-present-recall',
    'g2-a-different-reading-or-entry-is-at-most-met-and-never-rings',
    'g2-golden-訳-read-やく-never-inherits-わけ',
    'g2-not-yet-outranks-until-an-unrevoked-good-review-after-it',
    'g2-kept-is-review-or-a-list-for-the-same-word-only',
    'g2-a-look-up-writes-the-encounter-ledger-only-once-a-day',
    'g2-his-correction-writes-met-only-and-toggles',
    'g2-the-roots-validate-strictly-and-keep-later-versions',
    'g2-help-per-1000-characters-counts-first-readings-once',
    'g2-a-kept-word-answers-cold-from-its-own-card',
    // INT-VH: Hfix-1B (L-1) — Me reads one count, so unaided never exceeds read
    'hfix1b-me-reads-one-count-so-unaided-never-exceeds-read',
  ],
  learningBrowser: [
    'stale-saved-context-preserves-the-card-and-only-an-explicit-grade-advances-it',
    'return-to-the-saved-inflection-without-writing-a-review',
    'quiz-answer-rejection-and-reload-preserve-the-unanswered-question',
    'quiz-next-and-close-reject-without-advancing-or-leaving',
    'quiz-close-rejection-keeps-the-completed-run',
    'show-answer-opens-four-grades-without-a-write',
    'review-grade-rejection-keeps-card-schedule-log-and-stats',
    'review-grade-and-undo-persist-one-schedule-with-an-append-only-revocation',
    'lesson-completion-rejection-keeps-the-last-answer',
    'lesson-completion-and-explicit-batch-enrollment-are-separate-durable-actions',
    'practice-answer-rejection-keeps-the-question-unanswered',
    'practice-navigation-rejection-keeps-the-acknowledged-answer-and-question',
    'probe-rejection-keeps-card-and-evidence-unminted',
    'probe-miss-atomically-mints-one-card-and-one-observation',
  ],
  drift: [
    'boot-without-bridge-fails-closed',
    'pending-double-input-navigation-and-confirmed-departure',
    'aborted-transaction-retains-word-and-retry-identity',
    'refuses-throw-acknowledgment',
    'refuses-non-active-acknowledgment',
    'refuses-wrong-id-acknowledgment',
    'refuses-wrong-scope-acknowledgment',
    'refuses-stale-revision-acknowledgment',
    'refuses-conflicting-revision-acknowledgment',
    'refuses-invalid-state-acknowledgment',
    'refuses-revoked-owner-acknowledgment',
    'unacknowledged-commit-restart-hydrates-once',
    'recovered-duplicate-acknowledges-the-original-gesture-once',
    'late-background-read-cannot-demote-a-newer-committed-view',
    'tap-depth-pending-surface-and-glyph-particle-judgments',
    'cue-pending-double-input-and-confirmed-retirement',
    'cue-quota-failure-retains-state-and-retry-identity',
    'cue-lost-ack-restart-hydrates-retired-hint',
    'cue-hold-retirement-does-not-grade-word',
    'cue-refuses-wrong-id-acknowledgment',
    'cue-refuses-wrong-scope-acknowledgment',
    'cue-refuses-non-active-acknowledgment',
    'cue-refuses-unretired-state-acknowledgment',
    'cue-refuses-revoked-owner-acknowledgment',
    'held-ring-edge-satellites-remain-hit-owned',
  ],
  syncBackup: [
    'full-ui-backup-retains-operation-bytes-record-and-archive',
    'old-ui-backup-preserves-current-tombstone-and-unrelated-work',
    'archive-api-replacement-preserves-operation-journal',
    'foreign-scope-ui-backup-rejected-without-any-record-change',
    'corrupt-operation-ui-backup-rejected-without-any-record-change',
    'quota-ui-restore-rolls-back-documents-journal-and-outbox-together',
    'abort-ui-restore-rolls-back-documents-journal-and-outbox-together',
  ],
};
// Independent mandatory lifecycle/gesture names. These are not inferred from
// a producer count or the report being admitted.
const OFFLINE_GATE_CASES = [
  'malformed release asset digest fails closed',
  'network response does not wait for data/share_alike/dict-v2/01.json cache write',
  'fetch event holds pending data/share_alike/dict-v2/01.json cache write',
  'cache quota failure preserves successful data/share_alike/dict-v2/01.json network response',
  'network response does not wait for corridor-ink.js cache write',
  'fetch event holds pending corridor-ink.js cache write',
  'cache quota failure preserves successful corridor-ink.js network response',
  'initial fixture preserves the staged artifact identity',
  'Pages-subpath first install activates',
  'install caches a boot core before any app page opens',
  // the editorial layer and the shelf art are precached and served offline byte-for-byte
  'install precaches editorial.css before any app page opens',
  'install precaches print/ink-hoku-nami.png before any app page opens',
  'activation preserves other applications caches',
  'a second KAIRO installation activates',
  'second installation preserves first installation boot entries',
  'two KAIRO installations use independent cache namespaces',
  'first app startup after browser restart works offline',
  'offline startup uses the installed worker',
  'every linked stylesheet, including editorial.css, and the shelf art load on a cold offline start',
  'cold offline shelf retains its packaged grid',
  'cold offline lookup words retain their packaged inline styles',
  'cold offline style fixture returns to active English before the remaining journey',
  'offline editorial.css bytes match the installed artifact',
  'offline print/ink-hoku-nami.png bytes match the installed artifact',
  'uncached network request really fails offline',
  'pinned scheduler imports offline',
  'compiled shared reading core and authored controller execute after cold offline boot',
  'foreign cache cannot supply KAIRO content',
  'streaming content cache fill completes after requesting page closes',
  'installed app is ready before update probes',
  'generation fixture changes actual JavaScript, boot data and lazy dictionary bytes',
  'old app reports its installed identity after the network release changes',
  'old app keeps its installed JavaScript and boot data',
  'previously verified old dictionary bytes remain available',
  'old worker rejects a newly deployed lazy dictionary shard',
  'rejected newer dictionary bytes are not cached under the old generation',
  'wrong-generation manifest rejects update installation',
  'wrong-generation manifest publishes no candidate cache',
  'forged-source manifest rejects update installation',
  'forged-source manifest publishes no candidate cache',
  'missing modules/reading-core.mjs rejects update installation',
  'stale modules/reading-core.mjs rejects update installation',
  'modules/reading-core.mjs failure publishes no candidate cache',
  'missing modules/feed-core.mjs rejects update installation',
  'stale modules/feed-core.mjs rejects update installation',
  'modules/feed-core.mjs failure publishes no candidate cache',
  'missing modules/assessment-core.mjs rejects update installation',
  'stale modules/assessment-core.mjs rejects update installation',
  'modules/assessment-core.mjs failure publishes no candidate cache',
  'missing modules/record-core.mjs rejects update installation',
  'stale modules/record-core.mjs rejects update installation',
  'modules/record-core.mjs failure publishes no candidate cache',
  'missing reading-controller.mjs rejects update installation',
  'stale reading-controller.mjs rejects update installation',
  'reading-controller.mjs failure publishes no candidate cache',
  'missing feed-controller.mjs rejects update installation',
  'stale feed-controller.mjs rejects update installation',
  'feed-controller.mjs failure publishes no candidate cache',
  'missing assessment-controller.mjs rejects update installation',
  'stale assessment-controller.mjs rejects update installation',
  'assessment-controller.mjs failure publishes no candidate cache',
  'missing record-controller.mjs rejects update installation',
  'stale record-controller.mjs rejects update installation',
  'record-controller.mjs failure publishes no candidate cache',
  'missing record-host.mjs rejects update installation',
  'stale record-host.mjs rejects update installation',
  'record-host.mjs failure publishes no candidate cache',
  'missing publisher-controller.mjs rejects update installation',
  'stale publisher-controller.mjs rejects update installation',
  'publisher-controller.mjs failure publishes no candidate cache',
  'all-200 mixed-generation boot bytes reject update installation',
  'mixed-generation boot bytes publish no candidate cache',
  'partial update installation fails',
  'failed install does not publish a partial candidate cache',
  'previous installed app cold-starts offline after failed update',
  'failed update did not replace installed HTML',
  'worker restart retains its pinned manifest and rejects newer lazy bytes',
  'complete update waits while an old app window is open',
  'checking an already waiting update retains the same candidate',
  'open app still uses its complete installed version',
  'waiting update does not mix new HTML into an old client',
  'waiting update keeps old JavaScript and boot data together',
  'new version activates after the old app closes',
  'successful update removes only its obsolete scope caches',
  'new installed version cold-starts offline after browser restart',
  'cold restart uses completed updated HTML',
  'cold restart executes updated JavaScript with updated boot data',
  'activated new generation accepts its matching lazy dictionary bytes',
  'actual HTTPS entry page boots',
  'actual index.html automatically registers and controls its scope',
  'historical deployed v2 worker installs in an isolated profile',
  'historical worker serves the online migration fixture',
  'fixed candidate waits for the existing historical worker client',
  'fixed worker takes over after historical client closes',
  'migration from historical worker cold-starts offline',
  'migrated installation retains its verified build identity offline',
  'no unexpected page errors',
];

const HUNT_GATE_CASES = [
  'hunt · a lifting pinch finger never grades the word beneath a third finger',
  'hunt · shared entry explanation taps do not dismantle the canvas dive',
  'hunt · the shared entry Back control is reachable by a finger',
  'hunt · shared entry Back restores the exact stage and canvas dive',
  'hunt · the dive’s centre follows reading, stage and page; Back restores stage and folding keeps the dive',
  'hunt · a slow drag on water inside a dive does not surface a level',
  'hunt · a long press on water inside a dive does not surface a level',
  'hunt · pointercancel leaves no ghost drag offset',
  'hunt · a flick judgment sticks (the word does not rematerialize)',
  'hunt · a walked planet is never culled by the recycler',
  'hunt · a long-press keeps the word it locks onto (no headless lock)',
  'hunt · lock members are touchable words, not canvas labels',
  'hunt · tapping a constellation label answers instead of razing it',
  'hunt · a 44px near-miss under a lock forgives instead of razing',
  'hunt · a release on a hub sun releases the constellation instead of diving',
  'hunt · a foreign finger cannot carry the owned word after its shared stage folds',
  'hunt · a held finger keeps a constellation alive past the 10s fade',
  'hunt · a corpus-backed semantic member is staged, hit-testable DOM interaction (reading then shared stage, same lock identity)',
  'hunt · a kana-only word focuses cleanly and its bloom admits no strangers',
  'hunt · a foreign pointermove cannot drag a touch-held word',
  'hunt · a canceled three-pointer hand does not jump when a remainder moves',
  'hunt · a canceled three-pointer hand cannot revive before all physical pointers end',
  'hunt · a fully released canceled hand admits exactly one fresh native scale crossing',
  'hunt · the fresh-hand visible inverse restores the retained sky place without record changes',
  'hunt · a stationary active pointer prevents bloom lifecycle expiry beneath it',
  'hunt · foreign cancel cannot erase a tracked hand or its bloom lifecycle',
  'hunt · node-down/far-up without a delivered move is not a tap, drag, or grade',
  'hunt · hub release cannot hijack a gesture or leave themed ghost satellites',
  'hunt · no page errors across the regression battery',
];

const SHELF_SEARCH_GATE_CASES = [
  'shelf-latest-query-core-result-under-100ms',
  'shelf-rapid-edit-backspace-keeps-latest-results',
  'shelf-delayed-worker-reply-cannot-replace-new-query',
  'shelf-cleared-or-departed-query-ignores-late-worker',
];
const NOTE_VIEW_GATE_CASES = [
  'empty-tray-import-preserves-concurrent-note-choices-and-exact-segments',
  'foreground-receive-preserves-drafts-and-rejects-late-owner-publication',
  'tombstone-stale-backup-and-explicit-restore-remain-truthful',
];
const NOTE_CREATE_GATE_CASES = [
  'ui-exact-original-notes-held-commit-newer-draft-and-full-backup-reopen',
  'ui-quota-keeps-draft-and-native-history',
  'ui-abort-keeps-draft-and-native-history',
  'ui-revoked-before-native-write-keeps-draft-and-disables-save',
  'ui-durable-before-revocation-cannot-publish-or-clear-draft',
  'native-app-concurrent-creates-preserve-predecessor-and-reject-forged-inputs',
  'native-host-exact-acknowledged-retry-and-command-conflict',
  'native-host-lost-completion-reopen-retry-retains-one-operation',
  'native-host-session-loss-after-commit-retains-history-without-publication',
];
const NOTE_LIFECYCLE_GATE_CASES = [
  'edit-ime-pending-newer-draft-reload',
  'stale-receive-retains-focused-composition-and-rebase',
  'explicit-conflict-choice-keeps-segments-and-all-provenance',
  'concrete-delete-confirmation-cancel-and-draft-retention',
  'native-quota-keeps-edit-draft',
  'native-abort-keeps-edit-draft',
  'native-lost-ack-keeps-edit-draft',
  'native-revoke-keeps-edit-draft',
  'quoted-heads-immutable-and-empty-generation-explicit-fresh-text',
  'durable-edit-with-later-receive-keeps-hidden-draft',
  'empty-generation-concurrent-tombstone-keeps-fresh-draft',
  'draft-scope-cannot-follow-identical-note-id-into-another-installation',
  'stale-delete-confirmation-cannot-delete-newly-received-text',
  'concurrent-empty-restore-generations-do-not-rebind-fresh-draft',
  'pre-input-ime-tombstone-retains-editor-through-final-input',
];
const NOTE_RESTORE_GATE_CASES = [
  'explicit-saved-original-restoration-is-one-atomic-visible-pair',
  'user-selects-conflicting-original-and-preserves-all-copy-provenance',
  'review-and-confirmation-cancellation-never-restores-implicitly',
  'quote-only-history-is-never-displayed-or-eligible-for-original-restoration',
  'native-quota-keeps-restoration-atomic-and-draft-safe',
  'native-abort-keeps-restoration-atomic-and-draft-safe',
  'native-lost-ack-keeps-restoration-atomic-and-draft-safe',
  'native-revoke-keeps-restoration-atomic-and-draft-safe',
  'sole-current-empty-generation-restores-chosen-text-without-another-generation',
  'multiple-empty-generations-explicitly-refuse-restoration',
  'new-hidden-history-invalidates-confirmed-preview-without-partial-generation',
  'pending-restore-preserves-active-composition-and-newer-unsent-draft',
  'later-native-tombstone-before-acknowledgement-is-never-labeled-visible-restoration',
  'departed-preview-cannot-restore-or-display-retained-original-text',
  'pending-native-preview-preserves-composition-and-focused-draft',
];
const PRACTICE_FINALIZE_GATE_CASES = [
  'submission-atomic-exact-minimal-operation',
  'abandonment-dismiss-atomic-no-response',
  'ordinary-practice-writes-emit-none',
  'independent-attempts-keep-distinct-operations',
  'retry-after-unrelated-write-and-acknowledgement',
  'changed-intent-same-command-refused',
  'fresh-command-double-finalization-refused',
  'mismatched-command-scope-refused',
  'tampered-form-reference-refused',
  'stale-attempt-revision-refused',
  'stale-store-revision-refused',
  'mismatched-library-scope-refused',
  'tampered-item-reference-refused',
  'unsupported-response-kind-refused',
  'owner-loss-before-commit-refused',
  'session-loss-before-commit-refused',
  'native-abort-rolls-back',
  'native-quota-rolls-back',
  'native-lost-ack-reopen-exact-retry',
  'native-owner-loss-at-complete-preserves-proof',
  'later-and-concurrent-tombstones-remain-suppressed',
  'backward-wall-clock-keeps-recorded-duration',
  'independent-app-gate-refuses-operation-omitted',
  'independent-app-gate-refuses-operation-duplicated',
  'independent-app-gate-refuses-terminal-record-omitted',
  'independent-app-gate-refuses-receipt-altered',
  'independent-app-gate-refuses-scope-altered',
  'rendered-new-library-owned-scope-and-submission',
  'rendered-abandonment-dismiss-and-rollback-preserve-ui',
  'rendered-historical-mismatch-remains-local',
  'history-eligibility-identical-exam-unchanged-host',
  'history-eligibility-identical-exam-host-guards-omitted',
  'history-eligibility-tombstone-unchanged-host',
  'history-eligibility-tombstone-host-guards-omitted',
];
const PRACTICE_RUNTIME_PATHS = [
  'corridor.js',
  'record-host.mjs',
  'record-app.mjs',
  'assessment-controller.mjs',
  'record-controller.mjs',
  'modules/record-core.mjs',
  'modules/assessment-core.mjs',
];
const PRACTICE_HOST_CONTROLS = [
  'operation-omitted',
  'operation-duplicated',
  'terminal-record-omitted',
  'receipt-altered',
  'scope-altered',
  'history-guards-omitted',
];

/** Expected input identities come from the already-verified site, not from the
 * producer receipt. Synthetic fixture metadata conveys no account authority. */
function practiceGateSourceMetadata(site, artifactSha256) {
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const manifest = json(join(site, 'build-identity.json'));
  assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
  assert.equal(manifest.artifactSha256, artifactSha256);
  const read = (path) => {
    const bytes = readFileSync(join(site, path));
    const identity = manifest.files.find((file) => file.path === path);
    assert.equal(identity?.bytes, bytes.length, `Practice source size differs: ${path}`);
    assert.equal(identity?.sha256, hash(bytes), `Practice source identity differs: ${path}`);
    return bytes;
  };
  const runtime = new Map(PRACTICE_RUNTIME_PATHS.map((path) => [path, read(path)]));
  const runtimeInputs = [...runtime].map(([path, bytes]) => ({
    path,
    sha256: hash(bytes),
    bytes: bytes.length,
    overridden: false,
  }));
  const setBytes = read('data/mock/sets/n5-01.json');
  const fullSet = JSON.parse(setBytes);
  const smallSet = {
    ...fullSet,
    sections: fullSet.sections.map((section) => ({ ...section, items: section.items.slice(0, 1) })),
  };
  const normalize = (value) =>
    Array.isArray(value)
      ? value.map(normalize)
      : value !== null && typeof value === 'object'
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, normalize(value[key])]),
          )
        : value;
  const host = runtime.get('record-host.mjs').toString();
  const finalizeStart = host.indexOf('  async #finalizePractice(');
  const finalizeEnd = host.indexOf('\n  async #', finalizeStart + 1);
  assert(
    finalizeStart > 0 && finalizeEnd > finalizeStart,
    'Practice controls require the named finalization method',
  );
  const finalize = host.slice(finalizeStart, finalizeEnd);
  const mutateFinalize = (needle, replacement) => {
    assert.equal(
      finalize.split(needle).length,
      2,
      'Practice mutation must target one exact finalization boundary',
    );
    return (
      host.slice(0, finalizeStart) + finalize.replace(needle, replacement) + host.slice(finalizeEnd)
    );
  };
  const needle = 'const outcome = await this.#controller.commitLocal(request);';
  assert.equal(
    finalize.split(needle).length,
    2,
    'Practice controls require the exact named commit boundary',
  );
  const mutations = [
    ['operation-omitted', '{ ...request, operations: [] }'],
    [
      'operation-duplicated',
      '{ ...request, operations: [...request.operations, ...request.operations] }',
    ],
    ['terminal-record-omitted', '{ ...request, mutations: request.mutations.slice(1) }'],
    [
      'receipt-altered',
      "{ ...request, mutations: request.mutations.map((row, index) => index === 2 ? { ...row, value: { ...row.value, recordSha256: '0'.repeat(64) } } : row) }",
    ],
    [
      'scope-altered',
      "{ ...request, binding: { ...request.binding, learnerId: 'unrelated-host-scope' } }",
    ],
  ].map(([name, request]) => [
    name,
    mutateFinalize(needle, `const outcome = await this.#controller.commitLocal(${request});`),
  ]);
  const guards = `    insist(!state.snapshot.replica.operations.some((operation) => operation.payload.kind === 'exam.attempt' &&
      operation.payload.attemptId === input.attemptId), 'practice-already-emitted');
    insist(!state.snapshot.replica.projection.entities.some((entry) => entry.target.kind === 'exam-attempt' &&
      entry.target.id === input.attemptId && entry.tombstones.length > 0), 'practice-already-deleted');`;
  assert.equal(
    finalize.split(guards).length,
    2,
    'Practice controls require both exact host history guards',
  );
  mutations.push([
    'history-guards-omitted',
    mutateFinalize(
      guards,
      '    // Independent review mutation: omit preexisting history eligibility checks.',
    ),
  ]);
  return {
    runtimeInputs,
    fixture: {
      setSha256: hash(setBytes),
      syntheticSubsetSha256: hash(JSON.stringify(normalize(smallSet))),
      authorization: 'synthetic-fixture-only',
    },
    authoredNegativeHostMutations: mutations.map(([name, bytes]) => ({
      name,
      sha256: hash(bytes),
      originalSha256: hash(host),
    })),
  };
}

function requirePracticeSourceMetadata(source) {
  assert(
    source && typeof source === 'object' && !Array.isArray(source),
    'Practice source metadata is required',
  );
  assert.deepEqual(Object.keys(source).sort(), [
    'authoredNegativeHostMutations',
    'fixture',
    'runtimeInputs',
  ]);
  assert(Array.isArray(source.runtimeInputs));
  assert.deepEqual(
    source.runtimeInputs.map((row) => row.path),
    PRACTICE_RUNTIME_PATHS,
  );
  for (const row of source.runtimeInputs) {
    assert.deepEqual(row, {
      path: row.path,
      sha256: row.sha256,
      bytes: row.bytes,
      overridden: false,
    });
    assert.match(row.sha256 || '', /^[a-f0-9]{64}$/u);
    assert(
      Number.isSafeInteger(row.bytes) && row.bytes > 0,
      'Practice runtime size must be positive',
    );
  }
  const fixture = source.fixture;
  assert.deepEqual(fixture, {
    setSha256: fixture?.setSha256,
    syntheticSubsetSha256: fixture?.syntheticSubsetSha256,
    authorization: 'synthetic-fixture-only',
  });
  assert.match(fixture.setSha256 || '', /^[a-f0-9]{64}$/u);
  assert.match(fixture.syntheticSubsetSha256 || '', /^[a-f0-9]{64}$/u);
  assert(Array.isArray(source.authoredNegativeHostMutations));
  assert.deepEqual(
    source.authoredNegativeHostMutations.map((row) => row.name),
    PRACTICE_HOST_CONTROLS,
  );
  const originalSha256 = source.runtimeInputs.find((row) => row.path === 'record-host.mjs').sha256;
  for (const row of source.authoredNegativeHostMutations) {
    assert.deepEqual(row, { name: row.name, sha256: row.sha256, originalSha256 });
    assert.match(row.sha256 || '', /^[a-f0-9]{64}$/u);
    assert.notEqual(
      row.sha256,
      originalSha256,
      'A declared practice mutation must change host bytes',
    );
  }
  assert.equal(
    new Set(source.authoredNegativeHostMutations.map((row) => row.sha256)).size,
    PRACTICE_HOST_CONTROLS.length,
  );
}

function requirePracticeReceiptMetadata(value, expected, receiptPath, engines) {
  assert.equal(value.diagnosticRoot, false, 'Diagnostic source roots cannot pass product gates');
  requirePracticeSourceMetadata(expected);
  const actual = {
    runtimeInputs: value.runtimeInputs,
    fixture: value.fixture,
    authoredNegativeHostMutations: value.authoredNegativeHostMutations,
  };
  requirePracticeSourceMetadata(actual);
  assert.deepEqual(
    actual,
    expected,
    'Practice runtime, fixture or control identities differ from the pinned site',
  );
  assert.deepEqual(
    value.results.map(({ engine, name }) => ({ engine, name })),
    engines.flatMap((engine) => PRACTICE_FINALIZE_GATE_CASES.map((name) => ({ engine, name }))),
    'Practice cases must retain exact engine and journey order',
  );
  assert(
    engines.every(
      (engine) =>
        /^\d+\.\d+(?:\.\d+){0,2}$/u.test(value.browserVersions[engine]) &&
        value.browserVersions[engine].length <= 64,
    ),
    'Practice browser versions must identify real browser builds',
  );
  const base = dirname(receiptPath);
  const receipt = lstatSync(receiptPath);
  assert(receipt.isFile() && !receipt.isSymbolicLink(), 'Practice receipt must be a real file');
  for (const row of value.results) {
    assert.deepEqual(Object.keys(row).sort(), ['elapsedMs', 'engine', 'evidence', 'name', 'pass']);
    assert(
      Number.isSafeInteger(row.elapsedMs) && row.elapsedMs >= 0,
      'Practice journey duration is missing or invalid',
    );
    assert.deepEqual(
      Object.keys(row.evidence || {}).sort(),
      ['path', 'sha256'],
      'Practice evidence metadata is missing or invalid',
    );
    const file = resolve(base, row.engine, row.name, 'evidence.json');
    assert.equal(
      row.evidence.path,
      file,
      'Practice evidence must belong to its exact engine and case',
    );
    assert.match(row.evidence.sha256 || '', /^[a-f0-9]{64}$/u);
    for (const directory of [join(base, row.engine), join(base, row.engine, row.name)]) {
      const stat = lstatSync(directory);
      assert(
        stat.isDirectory() && !stat.isSymbolicLink(),
        'Practice evidence directories must be real',
      );
    }
    const stat = lstatSync(file);
    assert(stat.isFile() && !stat.isSymbolicLink(), 'Practice evidence must be a real file');
    assert.equal(
      realpathSync(file),
      join(realpathSync(base), row.engine, row.name, 'evidence.json'),
    );
    const bytes = readFileSync(file);
    assert.equal(
      createHash('sha256').update(bytes).digest('hex'),
      row.evidence.sha256,
      'Practice evidence bytes differ from their receipt',
    );
    const detail = JSON.parse(bytes);
    assert(
      detail &&
        typeof detail === 'object' &&
        !Array.isArray(detail) &&
        Object.keys(detail).length > 0,
      'Practice evidence must contain a completed observation',
    );
  }
}

const ALMA_READING_GATE_CASES = [
  'global-voices-typed-credit-license-unknowns-save-and-reload',
  'alma-ja-typed-credit-license-unknowns-save-and-reload',
];
const PREFETCH_LIFECYCLE_GATE_CASES = [
  'ordinary-timer-control',
  'real-pagehide-reload',
  'real-pagehide-close',
  'demanded-reader-while-queue-held',
  'real-pagehide-history-back',
  'real-beforeunload-delayed-reload',
  'real-beforeunload-cancelled-shared-demand',
];
const PREFETCH_LIFECYCLE_CONTRACT_CASES = [
  'ordinary queue retains delays and excludes loaded and archive bodies',
  'pagehide clears a pending native timer',
  'retained callback cannot start an article after pagehide',
  'boot completion after pagehide cannot start a queue',
  'in-flight completion cannot reschedule after pagehide',
  'failed in-flight request remains observable and cannot restart after pagehide',
  'persisted return starts one new queue and permanently fences retained old callback',
  'old in-flight completion cannot create a second queue after persisted return',
  'replacing a queue fences its retained callback',
  'persisted return before boot waits for boot to schedule',
  'beforeunload clears the pending native timer before pagehide',
  'retained callback cannot start during provisional navigation',
  'in-flight rejection after beforeunload stays visible and cannot restart',
];
const NATIVE_ARTICLE_IDS = [
  'bunki-graded-n3-zoka-sanjin-morning',
  'bunki-graded-n3-nakaima-diary',
  'bunki-graded-n3-world-beginning',
  'bunki-graded-n3-hidden-deity',
  'bunki-graded-n3-kojiki-book',
  'bunki-graded-n3-hashira-counter',
  'bunki-graded-n3-feel-jingu-forest',
  'bunki-graded-n3-musubi-visual',
  'bunki-graded-n3-gratitude-week',
  'bunki-graded-n3-thanks-before-help',
  'bunki-essay-n2-zoka-as-one',
  'bunki-essay-n2-nakaima-time',
  'bunki-essay-n2-creator-god',
  'bunki-essay-n2-silent-amenominakanushi',
  'bunki-essay-n2-kojiki-myth-history',
  'bunki-essay-n2-myth-to-book',
  'bunki-essay-n2-feel-jingu-musubi',
  'bunki-essay-n2-prayer-on-screen',
  'bunki-essay-n2-thanks-first',
  'bunki-essay-n2-testimony-literacy',
  'bunki-essay-n1-cosmic-analogy',
  'bunki-essay-n1-nakaima-time-theory',
  'bunki-essay-n1-first-versus-supreme',
  'bunki-essay-n1-silent-god-theology',
  'bunki-essay-n1-kojiki-power',
  'bunki-essay-n1-beyond-fact-fiction',
  'bunki-essay-n1-sacred-media',
  'bunki-essay-n1-ise-time',
  'bunki-essay-n1-miracle-testimony',
  'bunki-essay-n1-prayer-reality',
];
const NATIVE_GATE_CASES = [
  ...[
    'every primary index row carries a non-empty titleEn',
    'every titleEn names its provenance in titleEnSource',
    'every title says where its English came from: the publisher headline with its URL, a cross-checked translation or an authored original, and a feed row matches its titles file',
    'every title label is honest and on file: a publisher headline matches its page on the English edition, a shortened one is shorter, an adapted one says so, a translation carries two model-family checks, and an original matches its authored bilingual title',
    'the 30 authored records answer to the queue: approved rows lifted, pending rows still 検収前',
    'every archive row carries a non-empty titleEn with wrapper provenance',
    'the code-side TITLES_EN map is gone from corridor.js — titles live in data only',
    'no index row or curated body carries a stringified null date',
    '野ばら (aozora:051034) records its unknown first-publication date as absence',
    'every curated jlpt_lexicon coverage equals a reading-aware recompute from its own tokens',
    'the per-card vocab ratio discriminates — ≥6 distinct values, none covering >50% of cards',
    'the reading-override lexicon is committed with provenance and aligned entries',
    'every lexicon override site is minted into the curated bodies — no suspect reading left open',
    'deity names read かみ-family ruby at every minted site; the flagship carries no unreviewed 神(しん)',
    'the committed suspect-readings report is empty of unfixed rows and agrees with this recount',
    'the one native shelf renders every curated story once, across the grid and today’s six',
    "on 2026-10-01 every added card's variant has an existing reading's card to match, today's six included",
    'all 30 article files were served independently',
    'no request, console, or page errors across the run',
    'all completion and bookmark state persists in the native learner record',
    'the 日本語のみ chrome renders no English titles',
    // S (John, 2026-10-16: "no one wants to see a made by ai in red"): no provenance on the shelf or in any reader meta —
    // these mirror verify-native-readings' rewritten cases; they pinned 未確認 said once per masthead and worn per story
    'the 日本語のみ shelf says nothing of how its stories were made (no note, no AI作成 / 未確認), pending stories or not',
    'no human-review-pending story wears a provenance mark in its reader meta or facts',
    'all 30 native completions and exact bookmarks survive a real page reload',
    'the bilingual shelf renders every English title from the records themselves, today’s six included',
    'the bilingual shelf says nothing of how its stories were made (no note, no Made by AI), pending stories or not',
    'the bilingual shelf pass added no request, console, or page errors',
  ].map((name) => ({ name, articleId: null })),
  {
    name: 'flagship DOM renders the lexicon ruby at every override site — 神 reads かみ in name positions, しん never',
    articleId: 'bunki-graded-n3-zoka-sanjin-morning',
  },
  ...NATIVE_ARTICLE_IDS.map((articleId) => ({
    name: 'native shelf/reader/lookup/settings/completion/bookmark contract',
    articleId,
  })),
];
const nativeCaseIdentity = ({ name, articleId }) => JSON.stringify({ name, articleId });

const SEARCH_FALLBACK_CASES = [
  'every graded words-only entry is indexed exactly once with its complete fallback reading and gloss',
  'existing dictionary entries keep their identity, reading, primary gloss and index order without shadows',
  'graded numeric JLPT values keep their intended search tie ranks',
  'fallback entries with no deep written counterpart remain present without loading the optional dictionary',
  'written, kana, romaji and whole glossary searches return the exact fallback while deep data is unavailable',
  'both 生物 homographs stay reachable beside the restored core row; an identical numbered row is shown once, as the core row',
  'fallback without a deep counterpart survives the ready deep tier with unchanged identity',
  'actual search leaves the input corpus unchanged and repeated immediate indexing stable',
];
const SEARCH_UI_CASES = ['pending', 'queries', 'missing', 'homographs', 'lifecycle'];
const SEARCH_UI_CHECKS = [
  'the exact immediate fallback opens through keyboard Enter before the deep index resolves',
  'a completed deep-index load does not replace the no-counterpart fallback identity',
  'written, kana, romaji and glossary queries each activate the exact fallback form and reading',
  'a failed optional index still leaves the correct fallback search and full immediate gloss available',
  'existing deep homographs keep exact sequence, reading and sense while switching through normal controls',
  'ordinary capture commits one exact fallback identity without a fabricated sequence or recall grade',
  'the exact captured fallback reopens from Lists after a cold reload with the deep index unavailable',
  'real recall controls grade the fallback answer and schedule only its exact word key',
];

const TEACHING_CONTEXT_CASES = [
  'Unassessed input has four sparse dimensions and no learner-level claim',
  'Chosen deck tags and private model fields are never selected',
  'Derivation metadata is fixed and rejects arbitrary or unsupported labels',
  'Observed-only successes and even a bad sampled flag cannot produce measured evidence',
  'Four distinct dimensions and sampled-but-failing remain distinct',
  'Different lower-level conflicts keep different cells despite the same summary edge',
  'Same-shaped correction is read afresh and prior returned context remains immutable',
  'Cell projection names known levels and leaves unrelated data unread',
  'Invalid, inconsistent and unbounded counts fail closed',
  'Frontier keeps observed, measured and mixed provenance without private fields',
  'Confusions remain observed and reversed duplicate pairs are removed',
  'Only the first six targets and four pairs are inspected, with fixed output caps',
  'Selected forms are bounded primitives with known kinds and single-scalar kanji',
  'Largest permitted selections remain below 8,000 serialized characters',
  'Returned nested arrays and objects are frozen clones and input is unchanged',
  'Shared public band export validates dimensions and excludes extra payload fields',
];
const AI_ADAPTATION_CASES = [
  'surfaces',
  'privacy',
  'freshness',
  'undo',
  'failed-write',
  'provider-change',
  'import-epoch',
  'source-context',
];

const STANDALONE_JOURNEY_STATIONS = [
  '1 drift front door',
  '2 shelf',
  '3 search + synonym cluster + entry',
  '4 reader capture',
  '5 learner mark in the text',
  '6 shelf 途中 tag',
  '7 JLPT lesson end to end',
  '8 tray → review → summary',
  '9 review trace on the tray',
  '10 levels · grammar(100+) · thesaurus · 字引',
  '11 return to the drift',
  '12 same-file offline reload retains the exact learner record',
  '13 offline kanji sheet names its Kodansha entry',
];
const STANDALONE_RECORD_MODULES = [
  './record-controller.mjs',
  './record-binding.mjs',
  './record-app.mjs',
  './record-sync.mjs',
  './modules/record-core.mjs',
  './modules/srs-days.mjs',
  './vendor/shared-study-engine/client/engine.mjs',
  './study-engine-adapter.mjs',
  './review-caller.mjs',
  './help-relevance.mjs',
  './journey-lifecycle.mjs',
];
const PRACTICE_HISTORY_CASES = [
  'two-completed-attempts-and-failed-save-actions',
  'saved-form-survives-changed-upstream-and-no-set-fetch-reload',
  'real-offline-reload-retains-answers-without-set-fetch',
  'legacy-evidence-and-full-export-restore-keep-exact-history',
  'phone-fit-and-44px-practice-controls',
  'wall-clock-rollback-keeps-observed-time-and-monotonic-duration',
  'received-ordinary-submit-stop-operation-relay-restart-offline',
  'received-local-dedup-conflicts-and-keyboard-focus',
  'received-exact-labels-and-unavailable-boundaries',
  'received-hidden-restored-protected-and-stale-resolution',
];

function requireNamedCases(rows, names, field = 'pass', accepted = true) {
  assert(Array.isArray(rows), 'No completed named checks');
  assert.deepEqual(
    rows.map((row) => row.name).sort(),
    [...names].sort(),
    'Required journey coverage incomplete or duplicated',
  );
  assert(
    rows.every((row) => row[field] === accepted),
    'Receipt contains failed or unfinished checks',
  );
}

export function validateKanjiTrustReport(value, { engine, artifactSha256, siteDir }) {
  const expectedRows = [
    'K01-sei',
    'K01-kai',
    'K01-o',
    'K01-official',
    'K01-joyo-forms',
    'K01-stroke-extended',
    'K01-stroke-official',
    'K01-stroke-failed',
    'K03-lookup',
    'K04-kodansha',
    'K05-frequency',
    'K05-reading-all',
    'K05-nested-return',
    'K05-nested-search-page',
    'K05-idioms',
    'K05-parts',
    'K07-words',
    'K06-load',
    'K08-lessons',
  ];
  assert.equal(value.schemaVersion, 1, 'Unknown Kanji-trust receipt version');
  assert.equal(value.control, null, 'A mutant Kanji-trust run is not an acceptance');
  assert.equal(value.failures, 0, 'Kanji-trust reports failures');
  assert(['chromium', 'webkit'].includes(engine), 'Kanji-trust engine must be pinned');
  assert(Array.isArray(value.results), 'Kanji-trust has no engine results');
  assert.deepEqual(
    value.results.map((result) => result.engine),
    [engine],
    'Foreign or extra engine',
  );
  const rows = value.results[0].rows;
  assert(Array.isArray(rows), 'Kanji-trust has no completed rows');
  assert.deepEqual(
    rows.map((row) => row.row),
    expectedRows,
    'Incomplete or reordered Kanji-trust run',
  );
  assert(
    rows.every((row) => row.pass === true),
    'Kanji-trust contains a failed row',
  );
  assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u, 'Kanji-trust artifact must be pinned');
  assert.equal(value.artifactSha256, artifactSha256, 'Foreign Kanji-trust artifact');
  assert.equal(typeof siteDir, 'string', 'Kanji-trust site must be pinned');
  assert(isAbsolute(siteDir), 'Kanji-trust site must be absolute');
  assert.equal(value.site, siteDir, 'Foreign Kanji-trust site');
  return true;
}

export function validateHfix2aReport(
  value,
  { type, engine, artifactSha256, sourceSha256, siteIdentity },
) {
  assert(['hfix2a', 'hfix2a-item-a'].includes(type), 'Unknown Hfix-2a report type');
  assert(['chromium', 'webkit'].includes(engine), 'Hfix-2a engine must be pinned');
  assert.equal(value.engine, engine, 'Foreign Hfix-2a engine');
  assert.equal(value.mode, 'branch', 'A diagnostic Hfix-2a run is not acceptance');
  assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u, 'Hfix-2a artifact must be pinned');
  assert.match(sourceSha256 || '', /^[a-f0-9]{64}$/u, 'Hfix-2a verifier must be pinned');
  assert.equal(siteIdentity?.schemaVersion, 1, 'Hfix-2a build identity must be pinned');
  assert.equal(siteIdentity.product, 'KAIRO');
  assert.equal(siteIdentity.artifactSha256, artifactSha256, 'Hfix-2a build pin disagrees');
  assert.deepEqual(value.identity, siteIdentity, 'Foreign Hfix-2a build identity');
  assert.equal(value.verifierSha256, sourceSha256, 'Foreign Hfix-2a verifier');
  const rows = type === 'hfix2a' ? value.results : value.rows;
  const names =
    type === 'hfix2a'
      ? ['X11', 'X16', 'KT2', 'M1']
      : ['context', 'guided', 'personal', 'fresh', 'empty-personal', 'cancel'];
  assert(Array.isArray(rows), 'Hfix-2a has no completed rows');
  assert.deepEqual(
    rows.map((row) => row.name),
    names,
    'Incomplete or reordered Hfix-2a run',
  );
  assert(
    rows.every((row) => row.pass === true),
    'Hfix-2a contains a failed row',
  );
  if (type === 'hfix2a-item-a') {
    assert.equal(value.pass, true, 'Hfix-2a item A did not pass');
    assert.deepEqual(value.errors, [], 'Hfix-2a item A reported errors');
    assert.deepEqual(value.mutations, [], 'Hfix-2a item A ran a mutant');
  } else {
    assert(
      rows.every((row) => row.error === null),
      'Hfix-2a reported a row error',
    );
    assert(
      typeof value.version === 'string' && value.version.length > 0,
      'Hfix-2a browser version missing',
    );
    assert.deepEqual(
      value.viewport,
      engine === 'webkit' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      'Foreign Hfix-2a viewport',
    );
    assert.deepEqual(
      rows[3].detail?.safety,
      [
        'cancel-preserves-record-and-binding',
        'source-draft',
        'deck-ledger',
        'malformed-backup',
        'interruption-prefix-0',
        'interruption-prefix-1',
        'interruption-prefix-2',
        'interruption-prefix-3',
      ],
      'Incomplete Hfix-2a adoption safety coverage',
    );
    assert(Array.isArray(value.mutations), 'Hfix-2a recovery controls missing');
    assert.deepEqual(
      value.mutations.map((row) => row.row),
      ['M1-interrupt--1', 'M1-interrupt-0', 'M1-interrupt-1', 'M1-interrupt-2'],
      'Incomplete Hfix-2a recovery controls',
    );
    const bindingSha = siteIdentity.files?.find(
      (file) => file.path === 'record-binding.mjs',
    )?.sha256;
    assert.match(bindingSha || '', /^[a-f0-9]{64}$/u, 'Hfix-2a recovery source must be pinned');
    for (const mutation of value.mutations) {
      assert.equal(mutation.original, bindingSha, 'Hfix-2a recovery control used another source');
      assert.match(mutation.served || '', /^[a-f0-9]{64}$/u, 'Hfix-2a recovery mutation missing');
      assert.notEqual(
        mutation.served,
        mutation.original,
        'Hfix-2a recovery control did not mutate',
      );
    }
  }
  return true;
}

/** English-only supplement; the native branch retains every pre-existing assertion. */
export function validateNativeReaderEnglishRung(
  value,
  { readerEnglishRungSources, artifactSha256, engine },
) {
  return validateReaderEnglishEvidence(value.readerEnglishRung, {
    root: ROOT,
    sources: readerEnglishRungSources,
    usage: 'native',
    artifactSha256,
    engine,
    articleIds: NATIVE_ARTICLE_IDS,
  });
}

function requireCompleteReport({
  runId,
  path,
  type,
  engine,
  engines,
  offlineFault,
  artifactSha256,
  sourceSha256,
  sourceAssetSha256,
  builderSha256,
  siteDir,
  siteIdentity,
  practiceSource,
  readerEnglishRungSources,
  mode,
}) {
  let receiptPath = path;
  if (type === 'offline') {
    // The offline producer creates one fresh mkdtemp run beneath its gate
    // directory. Never choose the first/globbed successful receipt from retries.
    const directory = lstatSync(path);
    assert(
      directory.isDirectory() && !directory.isSymbolicLink(),
      'Offline evidence must be a real directory',
    );
    const runs = readdirSync(path).filter((name) => name.startsWith('run-'));
    assert.equal(runs.length, 1, 'Offline gate requires exactly one run directory and receipt');
    const run = join(path, runs[0]);
    const stat = lstatSync(run);
    assert(stat.isDirectory() && !stat.isSymbolicLink(), 'Offline run must be a real directory');
    receiptPath = join(run, 'receipt.json');
    const receipt = lstatSync(receiptPath);
    assert(receipt.isFile() && !receipt.isSymbolicLink(), 'Offline receipt must be a real file');
  }
  const value = json(receiptPath); // Missing, malformed and empty reports fail closed.
  if (type === 'checks') {
    assert(Array.isArray(value.results) && value.results.length > 0, 'No completed checks');
    assert(
      value.results.every((row) => row.pass === true),
      'Receipt contains failed or unfinished checks',
    );
    assert.equal(
      value.summary?.total,
      value.results.length,
      'Check count disagrees with the receipt',
    );
    assert.equal(value.summary?.failed, 0, 'Receipt reports failures');
  } else if (type === 'kanji-trust') {
    validateKanjiTrustReport(value, { engine, artifactSha256, siteDir });
  } else if (type === 'hfix2a' || type === 'hfix2a-item-a') {
    validateHfix2aReport(value, { type, engine, artifactSha256, sourceSha256, siteIdentity });
  } else if (type === 'srs-conformance') {
    // SRS FULLPROOF: every row green and every negative control caught, for this gate's engine, on the pinned artifact
    // by the pinned verifier; a targeted (--only) run is never an acceptance
    assert.equal(value.format, 'bunki-srs-conformance', 'Not an SRS conformance receipt');
    assert.equal(value.version, 1, 'Unknown SRS conformance receipt version');
    assert.equal(value.only, null, 'A targeted SRS run is never an acceptance');
    assert.deepEqual(value.engines, [engine], 'The SRS receipt is for another engine');
    assert(
      Array.isArray(value.results) && value.results.length >= 30,
      'The SRS receipt has too few checks',
    );
    assert.equal(
      new Set(value.results.map((row) => row.name)).size,
      value.results.length,
      'Duplicate SRS checks',
    );
    assert(
      value.results.every((row) => row.pass === true),
      'The SRS receipt contains a failed check',
    );
    assert(
      Array.isArray(value.controls) && value.controls.length >= 10,
      'The SRS receipt has too few controls',
    );
    assert(
      value.controls.every((control) => control.caught === true),
      'An SRS negative control was not caught',
    );
    assert.equal(value.pass, true, 'The SRS receipt does not pass');
    assert(
      artifactSha256 && value.artifactSha256 === artifactSha256,
      'The SRS receipt is for another artifact',
    );
    assert(
      sourceSha256 && value.verifierSha256 === sourceSha256,
      'The SRS receipt is from another verifier',
    );
  } else if (type === 'hfix2c' || type === 'hfix2c-three-state-contrast') {
    const pins = loadHfix2cPins({ root: ROOT, siteDir, engine, runId });
    assert.equal(pins.artifactSha256, artifactSha256, 'Hfix-2c descriptor artifact differs');
    assert.deepEqual(pins.identity, siteIdentity, 'Hfix-2c descriptor identity differs');
    assert.equal(
      sourceSha256,
      type === 'hfix2c' ? pins.sources.focused : pins.sources.wrapper,
      'Hfix-2c descriptor source differs',
    );
    if (type === 'hfix2c') validateHfix2cFocused(value, pins);
    else validateHfix2cLaneAdmission(value, dirname(path), pins);
  } else if (BATCH3_REPORT_TYPES.includes(type)) {
    const suite = type.slice('batch3-'.length);
    const pins = loadBatch3Pins({ root: ROOT, siteDir, suite, engine, runId });
    assert.equal(
      pins.identity.artifactSha256,
      artifactSha256,
      'Batch 3 descriptor artifact differs',
    );
    assert.deepEqual(pins.identity, siteIdentity, 'Batch 3 descriptor identity differs');
    assert.equal(
      sourceSha256,
      pins.sources[`scripts/ci/run-${suite}-gate.mjs`],
      'Batch 3 descriptor source differs',
    );
    validateBatch3Admission(value, dirname(path), pins);
  } else if (type === 'hfix2d') {
    const pins = loadHfix2dPins({ root: ROOT, siteDir, engine, runId });
    assert.equal(pins.artifactSha256, artifactSha256, 'Hfix-2d descriptor artifact differs');
    assert.equal(
      digest(JSON.stringify(pins.identity)),
      digest(JSON.stringify(siteIdentity)),
      'Hfix-2d descriptor identity differs',
    );
    assert.equal(sourceSha256, pins.verifierSha256, 'Hfix-2d descriptor source differs');
    validateHfix2dReport(value, pins);
  } else if (type === 'teaching-context' || type === 'ai-adaptation') {
    assert.equal(
      value.suite,
      type === 'teaching-context'
        ? 'actual-teaching-context-exports'
        : 'actual-request-teaching-context',
    );
    assert.equal(value.pass, true);
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(value.artifactSha256, artifactSha256);
    assert.match(sourceSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(value.verifierSha256, sourceSha256);
    if (type === 'teaching-context') {
      requireNamedCases(value.results, TEACHING_CONTEXT_CASES);
      assert.equal(value.browsers, 0);
      assert.equal(value.providerRequests, 0);
    } else {
      assert.equal(
        value.selectedCase,
        'all',
        'The required adaptation gate cannot select a subset',
      );
      requireNamedCases(value.results, AI_ADAPTATION_CASES);
      assert.equal(value.timedOut, false);
      assert.deepEqual(value.externalRequests, []);
      assert.deepEqual(value.routeErrors, []);
      assert(Array.isArray(value.browserErrors) && Array.isArray(value.expectedAbortErrors));
      assert.deepEqual(value.browserErrors, value.expectedAbortErrors);
      assert.equal(value.handles?.browserContextsCreated, 1);
      assert.equal(value.handles?.browserContextsClosed, 1);
      assert.equal(value.handles?.browserClosed, true);
      assert.equal(value.handles?.serverClosed, true);
      assert(Array.isArray(value.checks) && value.checks.every((row) => row.pass === true));
      assert.equal(
        value.checks.filter(
          (row) => row.name === 'all six teaching request surfaces were actually observed',
        ).length,
        1,
      );
    }
  } else if (type === 'search-fallback-core' || type === 'search-fallback-ui') {
    const browser = type === 'search-fallback-ui';
    assert.equal(
      value.suite,
      browser ? 'actual-ui-search-fallback' : 'actual-source-search-fallback',
    );
    assert.equal(value.pass, true);
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(value.artifactSha256, artifactSha256);
    assert.match(sourceSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(value.verifierSha256, sourceSha256);
    if (!browser) {
      requireNamedCases(value.checks, SEARCH_FALLBACK_CASES);
      assert.equal(value.baseline, null, 'Required core gate uses the current artifact');
    } else {
      assert.equal(value.selectedCase, 'all', 'Required search gate cannot select a subset');
      requireNamedCases(value.results, SEARCH_UI_CASES);
      requireNamedCases(value.checks, SEARCH_UI_CHECKS);
      assert.equal(value.timedOut, false);
      assert.deepEqual(value.externalRequests, []);
      assert.deepEqual(value.routeErrors, []);
      assert(Array.isArray(value.errors) && Array.isArray(value.expectedFaultErrors));
      assert.deepEqual(value.errors, value.expectedFaultErrors);
      assert(
        value.errors.every(
          (entry) =>
            entry.type === 'console' &&
            ['missing', 'lifecycle'].includes(entry.case) &&
            entry.location?.url === value.origin + '/data/share_alike/dict-v2/index.json' &&
            entry.error.includes('503'),
        ),
        'Only the declared optional-index 503 console faults may be accepted',
      );
      assert.equal(value.handles?.contextsCreated, 1);
      assert.equal(value.handles?.contextsClosed, 1);
      assert.equal(value.handles?.browserClosed, true);
      assert.equal(value.handles?.serverClosed, true);
    }
  } else if (type === 'standalone-journey') {
    const receiptStat = lstatSync(path);
    assert(
      receiptStat.isFile() && !receiptStat.isSymbolicLink(),
      'Journey receipt must be a real file',
    );
    assert.equal(value.schemaVersion, 1);
    assert.equal(value.pass, true);
    assert.equal(value.status, 'passed');
    for (const digest of [artifactSha256, sourceAssetSha256, sourceSha256, builderSha256])
      assert.match(digest || '', /^[a-f0-9]{64}$/u, 'Required journey identity is missing');
    assert.equal(value.expectedArtifactSha256, artifactSha256);
    assert.equal(value.artifactSha256, artifactSha256);
    assert.equal(value.sourceAssetSha256, sourceAssetSha256);
    assert.equal(value.verifier?.sha256, sourceSha256);
    assert.equal(value.finalVerifierSha256, sourceSha256);
    assert.equal(value.builder?.sha256, builderSha256);
    assert.equal(value.finalBuilderSha256, builderSha256);
    assert.equal(typeof siteDir, 'string');
    assert(isAbsolute(siteDir), 'Journey artifact directory must be pinned');
    assert.equal(value.site, siteDir);
    assert.deepEqual(value.expectedStations, STANDALONE_JOURNEY_STATIONS);
    assert.deepEqual(value.passed, STANDALONE_JOURNEY_STATIONS);
    for (const field of [
      'failures',
      'skipped',
      'startupErrors',
      'cleanupErrors',
      'stationErrors',
      'identityErrors',
      'pageErrors',
      'blockedRequests',
    ])
      assert.deepEqual(value[field], [], field);
    assert.equal(value.timedOut, false);
    assert.equal(value.audioOutput?.mode, 'test-silenced');
    assert.equal(value.browser?.engine, 'chromium');
    assert.equal(typeof value.browser?.version, 'string');
    assert(value.browser.version.length > 0, 'Actual browser version is missing');
    assert.equal(typeof value.browser?.executablePath, 'string');
    assert(isAbsolute(value.browser.executablePath), 'Actual browser executable is missing');
    const handles = value.handles;
    assert(Number.isSafeInteger(handles?.processId) && handles.processId > 0);
    for (const field of [
      'browserCreated',
      'contextCloseAttempted',
      'contextClosed',
      'browserCloseAttempted',
      'browserClosed',
      'finalPageClosed',
    ])
      assert.equal(handles[field], true, field);
    assert.equal(handles.contextsCreated, 1);
    assert.equal(handles.finalBrowserConnected, false);
    assert.equal(handles.finalContextCount, 0);
    assert.match(value.recoveredRecordSha256 || '', /^[a-f0-9]{64}$/u);
    const standalone = value.standalone;
    assert.equal(standalone?.status, 'passed');
    assert.equal(standalone.artifactSha256, artifactSha256);
    assert.equal(standalone.site, siteDir);
    assert.equal(standalone.builderSha256, builderSha256);
    assert.equal(standalone.selfContainedController, true);
    assert.equal(standalone.recordModuleTransport, 'blob');
    assert.equal(standalone.inlinedModuleTransport, 'blob');
    assert.equal(standalone.driftSharesRecordRuntime, true);
    assert.deepEqual(standalone.inlinedRecordModules, STANDALONE_RECORD_MODULES);
    assert.match(standalone.recordRuntimeSha256 || '', /^[a-f0-9]{64}$/u);
    assert.match(standalone.inkModuleSha256 || '', /^[a-f0-9]{64}$/u);
    const output = join(dirname(path), 'corridor-standalone.html');
    assert.equal(standalone.output, output, 'Journey must consume its own standalone artifact');
    for (const file of [output, `${output}.build.json`]) {
      const stat = lstatSync(file);
      assert(stat.isFile() && !stat.isSymbolicLink(), 'Journey output must be a real file');
    }
    const outputBytes = readFileSync(output);
    assert.equal(
      createHash('sha256').update(outputBytes).digest('hex'),
      standalone.standaloneSha256,
    );
    const html = outputBytes.toString('utf8');
    for (const [field, pattern] of [
      [
        'recordRuntimeSha256',
        /<script type="application\/octet-stream" id="standalone-record-module">([A-Za-z0-9+/]+={0,2})<\/script>/gu,
      ],
      [
        'inkModuleSha256',
        /^window\.__KAIRO_INK_URL__ = standaloneModuleUrl\("([A-Za-z0-9+/]+={0,2})"\);$/gmu,
      ],
    ]) {
      const matches = [...html.matchAll(pattern)];
      assert.equal(matches.length, 1, `Exactly one emitted ${field} payload is required`);
      const bytes = Buffer.from(matches[0][1], 'base64');
      assert.equal(
        bytes.toString('base64'),
        matches[0][1],
        'Embedded module encoding must be canonical',
      );
      assert.equal(createHash('sha256').update(bytes).digest('hex'), standalone[field], field);
    }
    assert.deepEqual(
      json(`${output}.build.json`),
      standalone,
      'Embedded and saved build receipts disagree',
    );
  } else if (type === 'native') {
    assert.equal(engine, 'chromium', 'Native reading gate requires the Chromium touch verifier');
    assert.equal(value.schemaVersion, 1);
    assert.equal(value.kind, 'native-bunki-readings-browser-verification');
    assert.equal(value.completed, true, 'Native reading journey was interrupted');
    assert.equal(value.pass, true);
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(
      value.artifact?.artifactSha256,
      artifactSha256,
      'Native receipt belongs to another artifact',
    );
    assert.match(sourceSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(
      value.verificationSources?.verifier,
      sourceSha256,
      'Native receipt belongs to another verifier',
    );
    assert.equal(value.touchEmulation, true);
    assert.deepEqual(value.viewport, { width: 390, height: 844 });
    assert.equal(typeof value.browser, 'string');
    assert(value.browser.length > 0, 'Native reading receipt has no browser version');
    assert(Array.isArray(value.results), 'No native reading results');
    requireNamedCases(
      value.results.map((row) => ({ ...row, name: nativeCaseIdentity(row) })),
      NATIVE_GATE_CASES.map(nativeCaseIdentity),
    );
    assert(Array.isArray(value.articles), 'No completed native articles');
    requireNamedCases(
      value.articles.map((row) => ({ ...row, name: row.id })),
      NATIVE_ARTICLE_IDS,
    );
    for (const article of value.articles)
      assert.deepEqual(
        article.dialCommit,
        {
          key: 'furigana',
          requested: 2,
          persisted: 2,
          acknowledgedReplacement: true,
          selected: true,
          enabled: true,
        },
        'Native article lacks the acknowledged dial change',
      );
    assert.deepEqual(value.failures, [], 'Native reading receipt reports failures');
    assert.deepEqual(value.noise, [], 'Native reading receipt reports browser errors');
    validateNativeReaderEnglishRung(value, { readerEnglishRungSources, artifactSha256, engine });
  } else if (
    [
      'shelf-search',
      'record-note-views',
      'record-note-create',
      'record-note-lifecycle',
      'record-note-restore',
      'record-practice-finalize',
      'alma-reading',
      'prefetch-lifecycle',
    ].includes(type)
  ) {
    assert.deepEqual(engines, ['chromium', 'webkit'], 'This gate requires both supported engines');
    assert.deepEqual(
      value.engines,
      engines,
      'Receipt engine coverage differs from the required engines',
    );
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.match(sourceSha256 || '', /^[a-f0-9]{64}$/u);
    const search = type === 'shelf-search';
    const requiredCases = search
      ? SHELF_SEARCH_GATE_CASES
      : type === 'record-note-views'
        ? NOTE_VIEW_GATE_CASES
        : type === 'alma-reading'
          ? ALMA_READING_GATE_CASES
          : type === 'prefetch-lifecycle'
            ? PREFETCH_LIFECYCLE_GATE_CASES
            : type === 'record-note-lifecycle'
              ? NOTE_LIFECYCLE_GATE_CASES
              : type === 'record-note-restore'
                ? NOTE_RESTORE_GATE_CASES
                : type === 'record-practice-finalize'
                  ? PRACTICE_FINALIZE_GATE_CASES
                  : NOTE_CREATE_GATE_CASES;
    assert.equal(
      search ? value.artifact : value.artifactSha256,
      artifactSha256,
      'Receipt belongs to another artifact',
    );
    assert.equal(
      search ? value.sourceSha256 : value.verifierSha256,
      sourceSha256,
      'Receipt belongs to another verifier',
    );
    assert.equal(value.pass, true);
    assert.deepEqual(Object.keys(value.browserVersions || {}).sort(), [...engines].sort());
    assert(
      engines.every(
        (name) =>
          typeof value.browserVersions[name] === 'string' && value.browserVersions[name].length > 0,
      ),
    );
    assert(Array.isArray(value.results), 'No completed browser journeys');
    assert(
      value.results.every((row) => engines.includes(row.engine)),
      'Unexpected result engine',
    );
    for (const name of engines) {
      const rows = value.results.filter((row) => row.engine === name);
      requireNamedCases(rows, requiredCases);
      if (type === 'record-note-restore')
        assert.deepEqual(
          rows.map((row) => row.name),
          requiredCases,
        );
      if (search) {
        assert(
          rows.every((row) => Array.isArray(row.pageErrors) && row.pageErrors.length === 0),
          'Search receipt reports browser errors',
        );
        const measured = rows.find((row) => row.name === SHELF_SEARCH_GATE_CASES[0]).measurements;
        assert.equal(measured?.count, 10);
        assert.equal(measured.targetMs, 100);
        assert.equal(measured.comparator, '<');
        assert.equal(measured.debounceIncluded, true);
        assert(
          Number.isFinite(measured.p95Ms) && measured.p95Ms >= 0 && measured.p95Ms < 100,
          'Search lookup target was not met',
        );
      }
    }
    if (search) {
      assert.equal(value.schemaVersion, 1);
      assert.match(value.fixtureSha256 || '', /^[a-f0-9]{64}$/u);
    } else {
      assert.equal(value.suite, type);
      assert.equal(value.version, 1);
      assert.equal(value.mode, 'full', 'Browser gate rejects filtered journeys');
      assert.deepEqual(value.errors, [], 'Receipt reports browser errors');
      assert.deepEqual(value.externalRequests, [], 'Receipt reports external requests');
      if (
        [
          'alma-reading',
          'prefetch-lifecycle',
          'record-note-lifecycle',
          'record-note-restore',
          'record-practice-finalize',
        ].includes(type)
      )
        assert.equal(value.runtimeOverridden, false, 'Runtime overlays cannot pass product gates');
      if (type === 'record-practice-finalize')
        requirePracticeReceiptMetadata(value, practiceSource, receiptPath, engines);
      if (type === 'prefetch-lifecycle') {
        assert.equal(value.nativeFetchUnmodified, true, 'The lifecycle gate must use native fetch');
        requireNamedCases(value.contractResults, PREFETCH_LIFECYCLE_CONTRACT_CASES);
      }
      if (['record-note-lifecycle', 'record-note-restore'].includes(type)) {
        assert.deepEqual(
          value.runtimeOverrides,
          [],
          'Canonical note journeys cannot override runtime files',
        );
        assert.deepEqual(value.fatalErrors, [], 'Note lifecycle verifier reports fatal failures');
        assert.equal(value.exactCases, true);
        assert.equal(value.total, requiredCases.length * engines.length);
        assert.deepEqual(value.casesPerEngine, requiredCases);
      }
    }
  } else if (type === 'offline') {
    assert.match(
      artifactSha256 || '',
      /^[a-f0-9]{64}$/u,
      'Offline gate requires a verified artifact',
    );
    assert.equal(
      value.initialArtifactSha256,
      artifactSha256,
      'Offline receipt belongs to another artifact',
    );
    assert.equal(
      value.fixtureMode,
      'full-lifecycle',
      'Offline gate requires the complete lifecycle mode',
    );
    assert.match(value.initialSourceAssetSha256 || '', /^[a-f0-9]{64}$/u);
    assert.match(value.sourceHash || '', /^[a-f0-9]{64}$/u);
    assert.equal(
      value.workerVersion,
      `kairo-${value.initialSourceAssetSha256}`,
      'Offline receipt must describe the stamped release worker',
    );
    requireNamedCases(value.results, OFFLINE_GATE_CASES);
    assert.equal(value.failures, 0, 'Offline receipt reports failures');
    assert.deepEqual(value.browserErrors, [], 'Offline receipt reports browser errors');
  } else if (type === 'drift-hunt') {
    assert.equal(value.schemaVersion, 1);
    assert.equal(engine, 'chromium', 'Hunt gate requires Chromium touch/CDP coverage');
    assert.equal(value.engine, engine);
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u, 'Hunt gate requires a verified artifact');
    assert.equal(value.artifact, artifactSha256, 'Hunt receipt belongs to another artifact');
    assert.match(
      sourceSha256 || '',
      /^[a-f0-9]{64}$/u,
      'Hunt gate requires the invoked verifier identity',
    );
    assert.equal(
      value.sourceSha256,
      sourceSha256,
      'Hunt receipt belongs to another verifier source',
    );
    requireNamedCases(value.results, HUNT_GATE_CASES);
    assert.equal(value.pass, true);
    assert.deepEqual(value.errors, []);
  } else if (
    ['record-live', 'learning-record', 'drift-record', 'record-sync-backup'].includes(type)
  ) {
    assert(['chromium', 'webkit'].includes(engine), 'Record receipt needs a supported browser');
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(
      value.artifactSha256,
      artifactSha256,
      'Record receipt belongs to another artifact',
    );
    if (type === 'record-live') {
      assert.equal(value.suite, 'record-live');
      assert.equal(value.browser?.name, engine);
      requireNamedCases(value.results, RECORD_GATE_CASES.record, 'status', 'passed');
      assert.equal(value.failures, 0);
      assert.deepEqual(value.pageErrors, []);
      assert.equal(value.externalRequestsSent, 0);
    } else if (type === 'learning-record') {
      assert.equal(value.format, 'kairo-learning-acknowledgment-tests');
      assert.equal(value.version, 1);
      requireNamedCases(value.results, [
        ...RECORD_GATE_CASES.learningControlled,
        ...RECORD_GATE_CASES.learningBrowser.map((name) => `${engine}: ${name}`),
      ]);
      assert.equal(value.pass, true);
    } else if (type === 'drift-record') {
      assert.equal(value.schemaVersion, 1);
      assert.deepEqual(value.engines, [engine]);
      requireNamedCases(value.results, RECORD_GATE_CASES.drift);
      assert(value.results.every((row) => row.engine === engine));
      assert.equal(value.pass, true);
    } else {
      assert.equal(value.suite, 'record-sync-backup');
      assert.equal(value.version, 1);
      assert.deepEqual(value.engines, [engine]);
      requireNamedCases(value.results, RECORD_GATE_CASES.syncBackup);
      assert(value.results.every((row) => row.engine === engine));
      assert.deepEqual(value.errors, []);
      assert.deepEqual(value.externalRequests, []);
      assert.equal(value.pass, true);
    }
  } else if (type === 'publisher') {
    assert.equal(value.format, 'kairo-publisher-reading-verification');
    assert.equal(value.v, 1);
    assert(['contracts', 'ui'].includes(mode));
    assert.equal(value.mode, mode);
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(value.artifact?.sha256, artifactSha256);
    if (mode === 'ui') {
      assert.equal(value.observations?.runtime?.engine, engine);
      assert.equal(value.observations?.runtime?.protocol, 'https');
      assert.equal(value.observations?.runtime?.offlineFault, offlineFault);
    }
    const count = mode === 'ui' ? 8 : 12;
    assert(
      Array.isArray(value.results) && value.results.length === count,
      'Publisher coverage incomplete',
    );
    assert(value.results.every((row) => row.pass === true));
    assert.equal(value.passed, count);
    assert.equal(value.failed, 0);
  } else if (type === 'tutor-quiz') {
    assert.equal(value.format, 'kairo-tutor-quiz-storage-verification');
    assert.equal(value.v, 1);
    assert.equal(value.engine, engine);
    assert.match(artifactSha256 || '', /^[a-f0-9]{64}$/u);
    assert.equal(value.artifactSha256, artifactSha256);
    assert(
      Array.isArray(value.results) && value.results.length === 5,
      'Tutor quiz coverage incomplete',
    );
    assert(value.results.every((row) => row.pass === true));
    assert.deepEqual(value.errors, []);
    assert.deepEqual(value.external, []);
  } else if (type === 'practice') {
    assert.equal(value.format, 'kairo-practice-history-ui-verification');
    assert.equal(value.v, 1);
    assert.equal(value.runtime?.engine, engine);
    assert.equal(value.runtime?.protocol, 'https');
    assert.equal(value.runtime?.offlineFault, offlineFault);
    assert.match(
      artifactSha256 || '',
      /^[a-f0-9]{64}$/u,
      'Practice gate requires a verified artifact',
    );
    assert.equal(
      value.artifact?.sha256,
      artifactSha256,
      'Practice receipt belongs to another artifact',
    );
    requireNamedCases(value.results, PRACTICE_HISTORY_CASES);
    assert.equal(value.passed, PRACTICE_HISTORY_CASES.length);
    assert.equal(value.failed, 0);
  } else if (type === 'drift') {
    assert.equal(value.gate?.status, 'pass');
    assert.equal(value.gate?.exitCode, 0);
    assert(Array.isArray(value.cases) && value.cases.length > 0);
    assert(value.cases.every((row) => row.outcome === 'ok'));
    assert.equal(value.totals?.total, value.cases.length);
    assert.equal(value.totals?.violations, 0);
    assert.equal(value.totals?.pageErrors, 0);
    assert.equal(value.fatalError, null);
    assert.equal(value.coverage?.matrix?.completedWords, value.coverage?.matrix?.requestedWords);
    assert.equal(value.coverage?.chain?.completedHops, value.coverage?.chain?.requestedHops);
    for (const seed of value.coverage.fuzz.seedsRequested) {
      assert.equal(value.coverage.fuzz.completedBySeed[seed], value.coverage.fuzz.gesturesPerSeed);
    }
  } else {
    throw new Error(`Unknown receipt contract: ${type}`);
  }
}

async function runGate(gate, root, out, signal, boundary = {}, preflight) {
  const log = join(out, `${gate.name}.log`);
  const startedAt = now();
  const runId = randomUUID();
  const attemptPath = join(out, `${gate.name}.attempt.json`);
  const stdoutPath = join(out, `${gate.name}.stdout.json`);
  let proof = null;
  let cleanupError = null;
  let declaration, invocation, instrumentation, commandBefore, sourceBefore, fd, stdoutFd;
  const cleanup = (action) => {
    try {
      action();
    } catch (error) {
      cleanupError = [cleanupError, String(error.message || error)].filter(Boolean).join('; ');
    }
  };
  const closeFiles = () => {
    if (fd !== undefined) cleanup(() => closeSync(fd));
    if (stdoutFd !== undefined) cleanup(() => closeSync(stdoutFd));
  };
  writeFileSync(log, '');
  const finish = (status, exitCode, detail = '', processExitCode = null) => {
    const result = {
      receiptSchemaVersion: 2,
      name: gate.name,
      runId,
      attemptReceipt: attemptPath,
      status,
      exitCode,
      processExitCode,
      producerStatus: status,
      producerDetail: detail,
      producerEvidenceSha256: null,
      cleanupError,
      boundaryError: null,
      admissionStatus: status === 'passed' && cleanupError ? 'incomplete' : status,
      detail,
      log,
      startedAt,
      completedAt: now(),
      proof,
    };
    if (status === 'passed') {
      result.evidenceReceipt = {
        schemaVersion: 1,
        kind: 'bunki-gate-evidence',
        name: gate.name,
        runId,
        gitSha: boundary.gitSha || null,
        artifactSha256: boundary.artifactSha256 || null,
        fullAcceptance: true,
        proof,
      };
      result.evidenceReceiptSha256 = digest(JSON.stringify(result.evidenceReceipt));
      result.producerEvidenceSha256 = result.evidenceReceiptSha256;
    }
    if (status === 'passed' && cleanupError) {
      result.status = 'incomplete';
      result.exitCode = 78;
    }
    writeJson(attemptPath, {
      schemaVersion: 1,
      kind: 'bunki-gate-attempt',
      ...result,
      declaredInvocation: {
        command: gate.command,
        args: gate.args,
        cwd: gate.cwd || '.',
        env: { ...gate.env },
      },
      invocation: instrumentation
        ? {
            command: invocation.command,
            args: invocation.args,
            cwd: resolve(root, gate.cwd || '.'),
            env: { KAIRO_BROWSER: 'chromium', ...invocation.env, KAIRO_GATE_RUN_ID: runId },
            instrumentation,
          }
        : null,
      candidate: boundary.source || null,
    });
    return result;
  };
  if (gate.requiredPath && !existsSync(resolve(root, gate.requiredPath))) {
    return finish('missing', 127, `Required path is missing: ${gate.requiredPath}`);
  }
  const producer =
    gate.requiredPath &&
    existsSync(resolve(root, gate.requiredPath)) &&
    lstatSync(resolve(root, gate.requiredPath)).isFile()
      ? resolve(root, gate.requiredPath)
      : null;
  const verifierSha256 = producer ? digest(readFileSync(producer)) : null;
  try {
    declaration = gateEvidenceDeclaration(gate, root, out);
    sourceBefore = sourceSnapshot(root);
    assert.deepEqual(
      sourceBefore,
      boundary.sourceSnapshot,
      'Source/input tree differs from the initial battery snapshot',
    );
    if (declaration.path)
      assert(!existsSync(declaration.path), 'Preexisting receipt rejected before launch');
    const evidenceDirectory = join(out, gate.name);
    assert(
      !existsSync(evidenceDirectory) || readdirSync(evidenceDirectory).length === 0,
      'Gate evidence directory must be fresh',
    );
    invocation = evidenceInvocation(gate, declaration, root);
    instrumentation = requireApprovedInvocation(gate, declaration, invocation, root);
    writeFileSync(log, `${invocation.command} ${invocation.args.join(' ')}\n`);
    if (declaration.kind === 'command-check') commandBefore = commandCheckEvidence(gate, root);
    fd = openSync(log, 'a');
    stdoutFd = openSync(stdoutPath, 'wx');
  } catch (error) {
    closeFiles();
    return finish('incomplete', 78, error.message);
  }
  const tee = (chunk) => {
    for (const target of [stdoutFd, fd])
      for (let at = 0; at < chunk.length;) at += writeSync(target, chunk, at);
  };
  let child;
  let timer;
  let killTimer;
  let drainTimer;
  let killed = null;
  let stopPromise = Promise.resolve();
  const killGroup = (kind) => {
    if (!child?.pid) return;
    try {
      process.kill(process.platform === 'win32' ? child.pid : -child.pid, kind);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  };
  const stop = (reason) => {
    if (killed) return;
    killed = reason;
    cleanup(() => killGroup('SIGTERM'));
    // A browser grandchild can outlive its parent and ignore TERM. Kill the
    // group after the grace period even when the direct child exits first.
    stopPromise = new Promise((accept) => {
      killTimer = setTimeout(() => {
        cleanup(() => killGroup('SIGKILL'));
        cleanup(() => child?.stdout?.destroy());
        accept();
      }, 250);
    });
  };
  const abort = () => stop('interrupted');
  let result;
  try {
    if (preflight) {
      try {
        await preflight({ kind: 'gate', gate, root, out, signal });
      } catch (error) {
        return finish('incomplete', 78, error.message);
      }
    }
    result = await new Promise((accept) => {
      child = spawn(invocation.command, invocation.args, {
        cwd: resolve(root, gate.cwd || '.'),
        env: { ...acceptanceEnvironment(process.env, invocation.env), KAIRO_GATE_RUN_ID: runId },
        stdio: ['ignore', 'pipe', fd],
        detached: process.platform !== 'win32',
      });
      child.stdout?.on('data', tee);
      child.once('exit', (code, processSignal) => {
        drainTimer = setTimeout(() => {
          cleanup(() => child.stdout?.destroy());
          // A faulty destroy must not leave us waiting forever for close.
          accept({ code, processSignal });
        }, 2000);
      });
      child.once('error', (error) => accept({ error }));
      child.once('close', (code, processSignal) => accept({ code, processSignal }));
      timer = setTimeout(() => stop('timed-out'), timeoutMs(gate.timeoutMs));
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
    });
    clearTimeout(timer);
    await stopPromise;
  } finally {
    clearTimeout(timer);
    clearTimeout(killTimer);
    clearTimeout(drainTimer);
    signal?.removeEventListener('abort', abort);
    cleanup(() => child?.stdout?.destroy());
    closeFiles();
  }
  if (killed)
    return finish(killed, killed === 'timed-out' ? 124 : 130, `Gate ${killed}`, result.code);
  if (result.error) return finish('missing', 127, result.error.message);
  if (result.code !== 0)
    return finish('failed', result.code || 1, result.processSignal || '', result.code);
  try {
    if (producer)
      assert.equal(
        digest(readFileSync(producer)),
        verifierSha256,
        'Verifier source changed during execution',
      );
    const sourceAfter = sourceSnapshot(root);
    assert.deepEqual(sourceAfter, sourceBefore, 'Source/input tree changed during gate execution');
    proof = validateGateEvidence(
      gate,
      declaration,
      {
        ...boundary,
        root,
        sourceSha256:
          gate.name === 'word-saved-answer'
            ? deriveWordSavedAnswerIdentity(root).sourceSha256
            : boundary.sourceSha256,
        out,
        startedAt,
        runId,
        stdoutPath,
        commandBefore,
        processExitCode: result.code,
        engine: gate.env?.PERSONAL_HOST_BROWSER || gate.env?.KAIRO_BROWSER || 'chromium',
        verifierSha256,
        gitSha: boundary.gitSha,
        sourceVerifiedBeforeAndAfter: sourceBefore !== null,
        sourceBefore,
        sourceAfter,
        env: invocation.env,
        environment: invocation.env,
      },
      (report) => requireCompleteReport({ ...report, runId }),
    );
  } catch (error) {
    return finish('incomplete', 78, error.message, 0);
  }
  return finish('passed', 0, '', 0);
}

function requireStableBatterySnapshots(receipt) {
  const sourceFields = ['head', 'statusSha256', 'diffSha256', 'untrackedSha256'];
  const artifactFields = [
    'schemaVersion',
    'gitSha',
    'sourceDirty',
    'sourceAssetSha256',
    'artifactSha256',
    'modules',
    'files',
    'site',
  ];
  const stable = (snapshot, fields) =>
    Object.fromEntries(fields.map((key) => [key, snapshot[key]]));
  for (const snapshot of [receipt.sourceBefore, receipt.sourceAfter]) {
    assert(snapshot && typeof snapshot === 'object', 'Source snapshot missing');
    assert.match(snapshot.head, /^[a-f0-9]{40}$/u, 'Invalid source HEAD');
    for (const key of sourceFields.slice(1))
      assert.match(snapshot[key], /^[a-f0-9]{64}$/u, `Invalid source ${key}`);
  }
  assert.deepEqual(
    stable(receipt.sourceAfter, sourceFields),
    stable(receipt.sourceBefore, sourceFields),
    'Source boundary differs',
  );
  assert.equal(typeof receipt.source?.dirty, 'boolean', 'Source dirty state missing');
  assert.equal(typeof receipt.source?.site, 'string', 'Source site missing');
  assert(isAbsolute(receipt.source.site), 'Source site must be absolute');
  for (const artifact of [receipt.artifactBefore, receipt.artifactAfter]) {
    assert(artifact && typeof artifact === 'object', 'Artifact snapshot missing');
    assert.equal(artifact.schemaVersion, 1, 'Invalid artifact snapshot schema');
    assert.match(artifact.gitSha, /^[a-f0-9]{40}$/u, 'Invalid artifact source');
    assert.equal(artifact.sourceDirty, receipt.source.dirty, 'Artifact dirty state differs');
    for (const key of ['sourceAssetSha256', 'artifactSha256'])
      assert.match(artifact[key], /^[a-f0-9]{64}$/u, `Invalid artifact ${key}`);
    assert(Array.isArray(artifact.modules), 'Artifact modules missing');
    for (const module of artifact.modules) {
      assert(typeof module.path === 'string' && module.path.length > 0, 'Module path missing');
      for (const key of ['name', 'version'])
        assert(
          typeof module.compiler?.[key] === 'string' && module.compiler[key].length > 0,
          `Module compiler ${key} missing`,
        );
      assert(Array.isArray(module.inputs) && module.inputs.length > 0, 'Module inputs missing');
      for (const input of module.inputs) {
        assert(
          typeof input.path === 'string' && input.path.length > 0,
          'Module input path missing',
        );
        assert.match(input.sha256, /^[a-f0-9]{64}$/u, 'Invalid module input digest');
      }
    }
    assert(
      Number.isSafeInteger(artifact.files) && artifact.files > 0,
      'Invalid artifact file count',
    );
    assert.equal(artifact.site, receipt.source.site, 'Artifact site differs');
  }
  // Verification timestamps identify separate observations, not different bytes.
  assert.deepEqual(
    stable(receipt.artifactAfter, artifactFields),
    stable(receipt.artifactBefore, artifactFields),
    'Artifact stable fields differ',
  );
}

function requireBatteryBoundary(receipt, finalAdmission = false) {
  assert(Object.hasOwn(receipt, 'sourceBefore'), 'Initial source check missing');
  assert(Object.hasOwn(receipt, 'sourceAfter'), 'Final source check missing');
  if (finalAdmission) requireStableBatterySnapshots(receipt);
  else assert.deepEqual(receipt.sourceAfter, receipt.sourceBefore, 'Source boundary differs');
  if (receipt.source?.sha)
    assert.equal(receipt.sourceBefore?.head, receipt.source.sha, 'Source identity differs');
  if (
    receipt.source?.site ||
    receipt.source?.artifactSha256 ||
    receipt.artifactBefore ||
    receipt.artifactAfter
  ) {
    assert(receipt.artifactBefore && receipt.artifactAfter, 'Final artifact check missing');
    assert.match(receipt.artifactBefore.artifactSha256, /^[a-f0-9]{64}$/u);
    assert.equal(
      receipt.artifactAfter.artifactSha256,
      receipt.artifactBefore.artifactSha256,
      'Artifact boundary differs',
    );
    if (receipt.source?.artifactSha256)
      assert.equal(
        receipt.artifactAfter.artifactSha256,
        receipt.source.artifactSha256,
        'Artifact identity differs',
      );
    for (const artifact of [receipt.artifactBefore, receipt.artifactAfter])
      if (Object.hasOwn(artifact, 'gitSha'))
        assert.equal(artifact.gitSha, receipt.sourceBefore?.head, 'Artifact source differs');
  }
}

// Validate transported lifecycle state independently of the producer. Full admission
// additionally requires the canonical roster and its existing proof contracts.
export function validateBatteryReceipt(
  receipt,
  {
    fullBattery = false,
    finalAdmission = false,
    expectedGateNames,
    expectedSourceSha,
    expectedArtifactSha256,
  } = {},
) {
  assert.equal(receipt.receiptSchemaVersion, 2, 'Legacy battery receipt rejected');
  assert.equal(receipt.kind, 'kairo-required-battery');
  assert.equal(receipt.status, 'passed');
  assert.equal(receipt.admissionStatus, 'passed');
  assert.equal(receipt.exitCode, 0);
  assert(receipt.completedAt, 'Battery did not finish');
  assert(!receipt.signalAborted, 'Battery interrupted');
  for (const key of [
    'cleanupError',
    'boundaryError',
    'sourceBoundaryError',
    'artifactBoundaryError',
    'admissionError',
  ])
    assert(!receipt[key], `Battery ${key}`);
  requireBatteryBoundary(receipt, finalAdmission);
  assert(Array.isArray(receipt.gates) && receipt.gates.length > 0, 'Empty battery');
  const names = receipt.gates.map((gate) => gate.name);
  assert.equal(new Set(names).size, names.length, 'Duplicate gate');
  const full = finalAdmission || fullBattery || receipt.scope === 'full-battery';
  const canonical = full ? batteryGates('/unused', {}) : [];
  if (full) {
    exactIds(
      canonical.map((gate) => gate.name),
      names,
      'Full battery gates',
    );
    assert(
      receipt.source?.sha && receipt.source?.site && receipt.source?.artifactSha256,
      'Full battery requires source and artifact identity',
    );
  }
  if (finalAdmission) {
    exactIds(
      canonical.map((gate) => gate.name),
      expectedGateNames,
      'Trusted final battery gates',
    );
    assert.match(expectedSourceSha, /^[a-f0-9]{40}$/u, 'Trusted source SHA missing or invalid');
    assert.match(
      expectedArtifactSha256,
      /^[a-f0-9]{64}$/u,
      'Trusted artifact SHA missing or invalid',
    );
    assert.equal(receipt.source.sha, expectedSourceSha, 'Source differs from trusted candidate');
    assert.equal(
      receipt.source.artifactSha256,
      expectedArtifactSha256,
      'Artifact differs from trusted candidate',
    );
  }
  for (const gate of receipt.gates) {
    if (finalAdmission)
      assert.equal(gate.receiptSchemaVersion, 2, 'Legacy gate lifecycle rejected');
    assert.equal(gate.status, 'passed');
    assert.equal(gate.producerStatus, 'passed');
    assert.equal(gate.admissionStatus, 'passed');
    assert.equal(gate.exitCode, 0);
    assert.equal(gate.processExitCode, 0);
    assert.equal(typeof gate.producerDetail, 'string');
    assert.equal(gate.detail, gate.producerDetail, 'Producer detail differs');
    assert(!gate.cleanupError && !gate.boundaryError, 'Gate finalization failed');
    const evidence = gate.evidenceReceipt;
    assert(evidence && [1, 2].includes(evidence.schemaVersion), 'Gate evidence missing');
    assert.equal(evidence.kind, 'bunki-gate-evidence');
    assert.equal(evidence.name, gate.name);
    assert(typeof gate.runId === 'string' && gate.runId.length > 0, 'Gate nonce missing');
    assert.equal(evidence.runId, gate.runId, 'Gate nonce differs');
    assert.equal(evidence.fullAcceptance, true);
    assert(gate.proof && typeof gate.proof === 'object', 'Producer proof missing');
    assert.deepEqual(evidence.proof, gate.proof, 'Producer proof differs');
    assert.equal(
      gate.evidenceReceiptSha256,
      digest(JSON.stringify(evidence)),
      'Evidence digest differs',
    );
    assert.equal(
      gate.producerEvidenceSha256,
      gate.evidenceReceiptSha256,
      'Producer digest differs',
    );
    const identity = {
      gitSha: finalAdmission ? expectedSourceSha : receipt.sourceBefore?.head || null,
      artifactSha256: finalAdmission
        ? expectedArtifactSha256
        : receipt.artifactBefore?.artifactSha256 || null,
    };
    for (const key of Object.keys(identity))
      if (full || evidence.schemaVersion === 1 || Object.hasOwn(evidence, key))
        assert.equal(evidence[key], identity[key], `Evidence ${key} differs`);
    if (full || (evidence.schemaVersion === 1 && gate.proof.kind !== 'process-probe'))
      requireGateAttemptEvidence(gate, identity);
    if (full) {
      plannedProofContract(
        canonical.find((item) => item.name === gate.name),
        ROOT,
      ).require(gate.proof);
    }
  }
  return receipt;
}

export function finalizeBatteryReceipt(receipt, boundary = {}) {
  assert.equal(receipt.receiptSchemaVersion, 2, 'Legacy battery receipt rejected');
  for (const key of ['sourceAfter', 'artifactAfter'])
    if (Object.hasOwn(boundary, key)) receipt[key] = boundary[key];
  receipt.signalAborted = Boolean(receipt.signalAborted || boundary.signalAborted);
  receipt.sourceBoundaryError ||= boundary.sourceError || null;
  receipt.artifactBoundaryError ||= boundary.artifactError || null;
  receipt.cleanupError =
    [receipt.cleanupError, boundary.cleanupError, ...receipt.gates.map((gate) => gate.cleanupError)]
      .filter(Boolean)
      .join('; ') || null;
  const errors = [
    receipt.boundaryError,
    receipt.sourceBoundaryError,
    receipt.artifactBoundaryError,
  ];
  if (receipt.signalAborted) errors.push('Battery interrupted');
  try {
    requireBatteryBoundary(receipt);
  } catch (error) {
    errors.push(error.message);
  }
  receipt.boundaryError = errors.filter(Boolean).join('; ') || null;
  const interrupted =
    receipt.signalAborted || receipt.gates.some((gate) => gate.producerStatus === 'interrupted');
  for (const gate of receipt.gates) {
    gate.producerStatus ??= gate.status;
    gate.producerDetail ??= gate.detail || '';
    gate.processExitCode ??= null;
    gate.producerEvidenceSha256 ??= null;
    gate.cleanupError ??= null;
    gate.boundaryError = receipt.boundaryError;
    gate.admissionStatus =
      gate.producerStatus === 'passed' &&
      (receipt.boundaryError || receipt.cleanupError || interrupted)
        ? 'incomplete'
        : gate.producerStatus;
    if (gate.producerStatus === 'passed' && gate.admissionStatus !== 'passed') {
      gate.status = 'incomplete';
      gate.exitCode = 78;
    }
  }
  receipt.status = interrupted
    ? 'interrupted'
    : !receipt.boundaryError &&
        !receipt.cleanupError &&
        receipt.gates.length > 0 &&
        receipt.gates.every((gate) => gate.admissionStatus === 'passed')
      ? 'passed'
      : 'failed';
  receipt.exitCode = receipt.status === 'passed' ? 0 : interrupted ? 130 : 1;
  receipt.admissionStatus = receipt.status;
  receipt.completedAt = now();
  if (receipt.status === 'passed') {
    try {
      validateBatteryReceipt(receipt);
    } catch (error) {
      receipt.admissionError = error.message;
      receipt.status = receipt.admissionStatus = 'failed';
      receipt.exitCode = 1;
      for (const gate of receipt.gates) {
        gate.admissionStatus = gate.status = 'incomplete';
        gate.exitCode = 78;
      }
    }
  }
  return receipt;
}

export async function runGates({
  gates,
  root,
  out,
  source = null,
  signal,
  fullBattery = false,
  preflight,
  verifyArtifactImpl = verifyArtifact,
}) {
  assert(gates.length > 0, 'An empty battery cannot pass');
  assert.equal(
    new Set(gates.map((gate) => gate.name)).size,
    gates.length,
    'Gate names must be unique',
  );
  for (const gate of gates) assert(/^[a-z][a-z0-9-]*$/.test(gate.name), 'Unsafe gate name');
  if (fullBattery)
    assert.deepEqual(
      gates,
      batteryGates(out, {
        ...process.env,
        KAIRO_SITE_DIR: source?.site,
        KAIRO_VERIFIED_ARTIFACT_SHA256: source?.artifactSha256,
      }),
      'Full battery requires the canonical invocations',
    );
  mkdirSync(out, { recursive: true });
  const receipt = {
    schemaVersion: 1,
    receiptSchemaVersion: 2,
    kind: 'kairo-required-battery',
    scope: fullBattery ? 'full-battery' : 'selected-gates',
    status: 'running',
    source,
    startedAt: now(),
    completedAt: null,
    exitCode: null,
    gates: gates.map(({ name }) => ({ name, status: 'pending' })),
  };
  const persist = () => {
    writeJson(join(out, 'battery.json'), receipt);
    if (receipt.status === 'passed')
      validateBatteryReceipt(json(join(out, 'battery.json')), { fullBattery });
    const safe = (value) =>
      String(value ?? '')
        .replaceAll('|', '/')
        .replaceAll('\n', ' ');
    writeFileSync(
      join(out, 'SUMMARY.md'),
      [
        `# Battery — ${receipt.status}`,
        '',
        `Source: ${source?.sha || 'behavioral fixture'}; dirty: ${source?.dirty ?? 'fixture'}`,
        '',
        '| gate | producer | admission | process exit | detail |',
        '| --- | --- | --- | --- | --- |',
        ...receipt.gates.map(
          (gate) =>
            `| ${gate.name} | ${gate.producerStatus || gate.status} | ${gate.admissionStatus || 'pending'} | ${gate.processExitCode ?? ''} | ${safe(gate.detail)} |`,
        ),
        '',
        ...['cleanupError', 'boundaryError', 'admissionError']
          .filter((key) => receipt[key])
          .map((key) => `${key}: ${safe(receipt[key])}`),
        `Started: ${receipt.startedAt}`,
        `Completed: ${receipt.completedAt || 'incomplete'}`,
        '',
      ].join('\n'),
    );
  };
  const boundary = { source };
  boundary.sourceSnapshot = sourceSnapshot(root);
  boundary.gitSha = boundary.sourceSnapshot?.head || null;
  if (source?.sha) {
    assert(boundary.gitSha, 'Declared source requires an actual checkout rooted at the gate root');
    assert.equal(source.sha, boundary.gitSha, 'Declared source SHA differs from actual HEAD');
  }
  receipt.sourceBefore = boundary.sourceSnapshot;
  boundary.producerHashes = Object.fromEntries(
    [
      'prototypes/corridor/tools/verify-sense-truth.mjs',
      'prototypes/corridor/tools/verify-speak.mjs',
    ]
      .filter((p) => existsSync(resolve(root, p)))
      .map((p) => [p, digest(readFileSync(resolve(root, p)))]),
  );
  if (existsSync(resolve(root, 'prototypes/corridor/corridor.js')))
    boundary.sourceSha256 = digest(readFileSync(resolve(root, 'prototypes/corridor/corridor.js')));
  boundary.sourceHashes = Object.fromEntries(
    [
      'prototypes/corridor/tools/verify-record-binding.mjs',
      'prototypes/corridor/record-binding.mjs',
    ]
      .filter((p) => existsSync(resolve(root, p)))
      .map((p) => [resolve(root, p), digest(readFileSync(resolve(root, p)))]),
  );

  let preflightUnsafe = false;
  let artifactHeld = false;
  const guard = preflight
    ? async (step) => {
        try {
          await preflight(step);
        } catch (error) {
          preflightUnsafe ||= Boolean(error?.preflightUnsafe);
          throw error;
        }
      }
    : null;
  if (source?.site) {
    let verified;
    if (guard) {
      try {
        await guard({ kind: 'artifact', phase: 'before', site: source.site });
      } catch (error) {
        artifactHeld = true;
        receipt.artifactBoundaryError = String(error.message);
      }
    }
    artifactHeld ||= Boolean(signal?.aborted || preflightUnsafe);
    if (!artifactHeld) {
      try {
        verified = await verifyArtifactImpl(source.site);
      } catch (error) {
        if (!error.resourceHold && !error.preflightUnsafe) throw error;
        artifactHeld = true;
        preflightUnsafe ||= Boolean(error.preflightUnsafe);
        receipt.artifactBoundaryError = String(error.message);
      }
    }
    if (!artifactHeld) {
      assert.equal(verified.artifactSha256, source.artifactSha256, 'Requested artifact differs');
      const manifest = json(join(source.site, 'build-identity.json'));
      assert.equal(manifest.gitSha, boundary.gitSha, 'Artifact and source HEAD differ');
      Object.assign(boundary, {
        site: source.site,
        artifactSha256: verified.artifactSha256,
        runtimeFiles: manifest.files,
        artifactVerifiedBeforeAndAfter: true,
        readArtifactJson: (path) => json(join(source.site, path)),
      });
      receipt.artifactBefore = verified;
    }
  }
  persist();
  for (const [index, gate] of gates.entries()) {
    if (signal?.aborted || preflightUnsafe || artifactHeld) break;
    receipt.gates[index] = { name: gate.name, status: 'running' };
    persist();
    receipt.gates[index] = await runGate(gate, root, out, signal, boundary, guard);
    persist();
    console.log(
      `[battery] ${gate.name} -> ${receipt.gates[index].status} (${receipt.gates[index].exitCode})`,
    );
  }
  try {
    receipt.sourceAfter = sourceSnapshot(root);
    assert.deepEqual(
      receipt.sourceAfter,
      receipt.sourceBefore,
      'Source/input tree changed across the battery',
    );
  } catch (error) {
    receipt.sourceBoundaryError = String(error.message);
  }
  if (source?.site && !artifactHeld && !signal?.aborted && !preflightUnsafe) {
    try {
      await guard?.({ kind: 'artifact', phase: 'after', site: source.site });
      const verified = await verifyArtifactImpl(source.site);
      assert.equal(verified.artifactSha256, receipt.artifactBefore.artifactSha256);
      receipt.artifactAfter = verified;
    } catch (error) {
      receipt.artifactBoundaryError = String(error.message);
    }
  }
  finalizeBatteryReceipt(receipt, { signalAborted: signal?.aborted });
  for (const gate of receipt.gates)
    if (gate.attemptReceipt)
      writeJson(gate.attemptReceipt, { ...json(gate.attemptReceipt), ...gate });
  persist();
  return receipt;
}

async function verifyRunner(out) {
  const fixtures = join(out, 'fixtures');
  mkdirSync(fixtures, { recursive: true });
  const driver = join(fixtures, 'driver.mjs');
  writeFileSync(
    driver,
    `import { readFileSync } from 'node:fs';\nimport { runGates } from ${JSON.stringify(pathToFileURL(SELF).href)};\nconst config = JSON.parse(readFileSync(process.argv[2], 'utf8'));\nconst controller = new AbortController();\nif (config.interruptAfterMs) setTimeout(() => controller.abort(), config.interruptAfterMs);\nprocess.exitCode = (await runGates({...config, signal:controller.signal})).exitCode;\n`,
  );
  const invoke = (name, gates, interruptAfterMs) => {
    const evidence = join(out, name);
    const config = join(fixtures, `${name}.json`);
    // Synthetic reports must be emitted by this fixture child inside this run,
    // just as real producer reports must; parent-staged siblings are not fresh evidence.
    gates = gates.map((item) => {
      if (!item.report) return item;
      const old = item.report.path,
        target = join(evidence, `${item.name}-report.json`);
      const args = item.args.map((arg) => arg.replaceAll(old, target));
      if (existsSync(old)) {
        const at = args.indexOf('-e');
        assert(at >= 0, 'Report fixture must be an explicit child program');
        let payload = lstatSync(old).isFile() ? readFileSync(old, 'utf8') : null;
        let sidecars = '';
        if (item.report.type === 'record-practice-finalize' && payload !== null) {
          // Relocate the complete synthetic report bundle, preserving missing,
          // malformed and symlinked sidecars for the existing rejection controls.
          payload = payload.replaceAll(fixtures + '/', evidence + '/');
          for (const engine of ['chromium', 'webkit']) {
            const source = join(fixtures, engine),
              destination = join(evidence, engine);
            if (existsSync(source))
              sidecars += `require('node:fs').cpSync(${JSON.stringify(source)},${JSON.stringify(destination)},{recursive:true,verbatimSymlinks:true});\n`;
          }
        }
        args[at + 1] =
          sidecars +
          (!lstatSync(old).isFile()
            ? `require('node:fs').cpSync(${JSON.stringify(old)},${JSON.stringify(target)},{recursive:true});\n`
            : `require('node:fs').writeFileSync(${JSON.stringify(target)},${JSON.stringify(payload)});\n`) +
          args[at + 1];
      }
      return { ...item, args, report: { ...item.report, path: target } };
    });
    writeJson(config, { root: fixtures, out: evidence, gates, interruptAfterMs });
    const child = spawnSync(process.execPath, [driver, config], {
      encoding: 'utf8',
      timeout: 15_000,
      env: {
        ...process.env,
        GIT_CEILING_DIRECTORIES: [out, process.env.GIT_CEILING_DIRECTORIES]
          .filter(Boolean)
          .join(':'),
      },
    });
    assert.ifError(child.error);
    return { child, receipt: json(join(evidence, 'battery.json')) };
  };
  const gate = (name, source, extra = {}) => ({
    name,
    command: process.execPath,
    args: ['-e', source],
    timeoutMs: 3000,
    fixtureReceipt: 'process-probe',
    ...extra,
  });
  const marker = join(fixtures, 'continued.txt');
  let result = invoke('all-pass', [gate('one', 'process.exit(0)'), gate('two', 'process.exit(0)')]);
  assert.equal(result.child.status, 0);
  assert.equal(result.receipt.status, 'passed');

  result = invoke('failure-continues', [
    gate('fails', 'process.exit(7)'),
    gate('later', `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran')`),
  ]);
  assert.equal(result.child.status, 1);
  assert.equal(result.receipt.gates[0].processExitCode, 7);
  assert.equal(result.receipt.gates[1].status, 'passed');
  assert.equal(readFileSync(marker, 'utf8'), 'ran');

  result = invoke('missing-continues', [
    gate('missing-file', 'process.exit(0)', { requiredPath: 'missing-verifier.mjs' }),
    {
      name: 'missing-executable',
      fixtureReceipt: 'process-probe',
      command: join(fixtures, 'not-installed'),
      args: [],
      timeoutMs: 3000,
    },
    gate('later', 'process.exit(0)'),
  ]);
  assert.equal(result.child.status, 1);
  assert.deepEqual(
    result.receipt.gates.map((item) => item.status),
    ['missing', 'missing', 'passed'],
  );

  const requiredNames = [
    'reference-core',
    'reference-data',
    'gloss-text',
    'reference-ui-contracts',
    'skip-core',
    'skip-ui-contracts',
    'kanji-capture',
    'kanji-trust',
    'kanji-trust-webkit',
    'hfix2a',
    'hfix2a-webkit',
    'hfix2a-item-a',
    'hfix2a-item-a-webkit',
    'hfix2c',
    'hfix2c-webkit',
    'hfix2c-contrast',
    'hfix2c-contrast-webkit',
    'hfix2d',
    'hfix2d-webkit',
    'hfix2e-contrast',
    'hfix2e-contrast-webkit',
    'hfix2e-examples',
    'hfix2e-examples-webkit',
    'hfix2e-hold',
    'hfix2e-hold-webkit',
    'hfix2e-x10-kt3',
    'hfix2e-x10-kt3-webkit',
    'hfix2b',
    'hfix2b-webkit',
    'hfix2e2',
    'hfix2e2-webkit',
    'word-saved-answer',
    'word-saved-answer-controls',
    'word-saved-answer-mutation-controls',
    'navigation-returns',
    'reference-packaging',
    'skip-packaging',
    'reference-browser',
    'reference-connections',
    'skip-browser',
    'skip-standalone',
    'corridor-build',
    'corridor-lint',
    'desktop-host',
    'corridor',
    'corridor-a11y',
    'shelf-search',
    'record-note-views',
    'record-note-create',
    'record-note-lifecycle',
    'record-note-restore',
    'record-practice-finalize',
    'native-readings',
    'storage-integ',
    'record-integrity',
    'record-controller',
    'record-controller-webkit',
    'record-host',
    'record-host-webkit',
    'record-binding',
    'record-sync',
    'record-binding-browser',
    'record-binding-webkit',
    'record-app-chromium',
    'record-app-webkit',
    'record-sync-backup-chromium',
    'record-sync-backup-webkit',
    'record-live-chromium',
    'record-live-webkit',
    'learning-record-chromium',
    'learning-record-webkit',
    'drift-record-chromium',
    'drift-record-webkit',
    'drift-layer-generated',
    'drift-practice-priorities',
    'drift-hunt',
    'reading-facets',
    'corridor-ai',
    'teaching-context',
    'ai-adaptation',
    'search-fallback-core',
    'search-fallback-ui',
    'standalone-journey',
    'teacher-context-contract',
    'teacher-context-integration',
    'teacher-drafts-contract',
    'teacher-drafts-integration',
    'sentence-drafts-contract',
    'sentence-drafts-integration',
    'browser-audio-silence-contract',
    'voice-lock',
    'approved-voice-contract',
    'excerpt-narration-contract',
    'source-kanji-practice-contract',
    'source-kanji-practice-integration',
    'kanji-world-encounter',
    'source-inbox-contract',
    'source-learning-integration',
    'sentence-practice-integration',
    'sentence-feedback-integration',
    'bundled-practice-integration',
    'bundled-listening-integration',
    'bundled-listening-catalog',
    'bundled-listening-failures',
    'later-encounters-contracts',
    'later-encounters-integration',
    'source-processing-contract',
    'source-processing-integration',
    'tutor-request-binding-integration',
    'source-inbox-integration',
    'listening-intake-integration',
    'timed-transcript-integration',
    'reading-position-contract',
    'reading-position-integration',
    'mock',
    'assessment-controller',
    'official-content-guard',
    'practice-history',
    'practice-history-webkit',
    'kagami',
    'srs-today',
    'srs-conformance',
    'srs-conformance-webkit',
    'import-provider',
    'playback',
    'narration-media',
    'guided-session-contract',
    'guided-offline',
    'annotation-lookup',
    'reading-candidates',
    'reading-candidates-webkit',
    'personal-reading',
    'personal-reading-webkit',
    'source-shelf',
    'source-shelf-webkit',
    'publisher-contracts',
    'alma-reading',
    'publisher-reading',
    'publisher-reading-webkit',
    'tutor-quiz-storage',
    'tutor-quiz-storage-webkit',
    'offline',
    'prefetch-lifecycle',
  ];
  // The runner's required-gate inventory is a list of names; it must not inherit an
  // ambient artifact pin (KAIRO_SITE_DIR without KAIRO_VERIFIED_ARTIFACT_SHA256 made
  // it assert on an empty digest). Production pin validation stays strict below.
  const requiredGates = batteryGates(out, {}).filter((item) => requiredNames.includes(item.name));
  assert.deepEqual(requiredGates.map((item) => item.name).sort(), [...requiredNames].sort());
  const pinnedGates = batteryGates(out, { KAIRO_VERIFIED_ARTIFACT_SHA256: 'e'.repeat(64) });
  for (const gate of pinnedGates.filter((item) => item.report?.offlineFault)) {
    const configuredFaults = Object.entries(gate.env)
      .filter(([key]) => key.endsWith('_OFFLINE_FAULT'))
      .map(([, value]) => value);
    assert.deepEqual(configuredFaults, [gate.report.offlineFault], `${gate.name} offline fault`);
  }
  assert(
    pinnedGates
      .find((item) => item.name === 'desktop-host')
      .args.includes('prototypes/bunki-desktop/test/publisher-alma.test.cjs'),
    'The desktop-host gate must execute ALMA native transport regressions',
  );
  assert(
    pinnedGates
      .find((item) => item.name === 'desktop-host')
      .args.includes('prototypes/bunki-desktop/test/native-rpc-byte-port.test.cjs'),
    'The desktop-host gate must execute native pipe regressions',
  );
  assert(
    pinnedGates
      .find((item) => item.name === 'desktop-host')
      .args.includes('prototypes/bunki-desktop/test/host-stage.test.cjs'),
    'The desktop-host gate must verify its shared generated runtime staging',
  );
  const offlineGate = pinnedGates.find((item) => item.name === 'offline');
  assert.deepEqual(offlineGate.report, {
    path: join(out, 'offline'),
    type: 'offline',
    artifactSha256: 'e'.repeat(64),
  });
  assert.deepEqual(offlineGate.args, ['prototypes/corridor/tools/verify-offline.mjs']);
  const huntGate = pinnedGates.find((item) => item.name === 'drift-hunt');
  assert.equal(huntGate.report.type, 'drift-hunt');
  assert.equal(huntGate.report.path, join(out, 'drift-hunt', 'drift-hunt-report.json'));
  assert.equal(huntGate.report.artifactSha256, 'e'.repeat(64));
  assert.equal(
    huntGate.report.sourceSha256,
    createHash('sha256')
      .update(readFileSync(join(ROOT, huntGate.requiredPath)))
      .digest('hex'),
  );
  assert.equal(huntGate.report.engine, 'chromium');
  assert.equal(huntGate.env.KAIRO_BROWSER, 'chromium');
  for (const [name, type, filename] of [
    ['shelf-search', 'shelf-search', 'shelf-search-report.json'],
    ['record-note-views', 'record-note-views', 'receipt.json'],
    ['record-note-create', 'record-note-create', 'receipt.json'],
    ['record-note-lifecycle', 'record-note-lifecycle', 'receipt.json'],
    ['record-note-restore', 'record-note-restore', 'receipt.json'],
    ['record-practice-finalize', 'record-practice-finalize', 'receipt.json'],
    ['alma-reading', 'alma-reading', 'receipt.json'],
    ['prefetch-lifecycle', 'prefetch-lifecycle', 'receipt.json'],
    ['native-readings', 'native', 'report.json'],
  ]) {
    const selected = pinnedGates.find((item) => item.name === name);
    assert.equal(selected.report.type, type);
    assert.equal(selected.report.path, join(out, name, filename));
    assert.equal(selected.report.artifactSha256, 'e'.repeat(64));
    assert.equal(
      selected.report.sourceSha256,
      createHash('sha256')
        .update(readFileSync(join(ROOT, selected.requiredPath)))
        .digest('hex'),
    );
    if (type === 'native') {
      assert.equal(selected.report.engine, 'chromium');
      assert.deepEqual(selected.report.readerEnglishRungSources, englishSourcePins(ROOT));
      assert.equal(selected.env.KAIRO_BROWSER, 'chromium');
    } else {
      assert.deepEqual(selected.report.engines, ['chromium', 'webkit']);
      assert.equal(selected.env.KAIRO_BROWSER, 'all');
      assert.deepEqual(
        selected.args,
        [selected.requiredPath],
        'Required gates cannot filter cases',
      );
    }
  }
  assert(
    pinnedGates.some((item) => item.name === 'drift-fast'),
    'Hunt must not replace the Drift matrix gate',
  );
  result = invoke('missing-real-verifiers', [...requiredGates, gate('later', 'process.exit(0)')]);
  assert.equal(result.child.status, 1);
  assert(result.receipt.gates.slice(0, -1).every((item) => item.status === 'missing'));
  assert.equal(result.receipt.gates.at(-1).status, 'passed');

  const pidFile = join(fixtures, 'orphan.pid');
  const grandchild = `process.on('SIGTERM', () => {}); require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);`;
  result = invoke('timeout-continues', [
    gate(
      'timeout',
      `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(grandchild)}], {stdio:'ignore'}); setInterval(() => {}, 1000);`,
      { timeoutMs: 700 },
    ),
    gate('later', 'process.exit(0)'),
  ]);
  assert.equal(result.child.status, 1);
  assert.deepEqual(
    result.receipt.gates.map((item) => item.status),
    ['timed-out', 'passed'],
  );
  assert.equal(result.receipt.gates[0].exitCode, 124);
  const grandchildPid = Number(readFileSync(pidFile, 'utf8'));
  await delay(50);
  // Linux may retain a killed orphan as a zombie until init reaps it.
  const ps = spawnSync('ps', ['-o', 'stat=', '-p', String(grandchildPid)], { encoding: 'utf8' });
  assert(
    ps.status !== 0 || ps.stdout.trim().startsWith('Z'),
    'Timed-out gate left a running grandchild',
  );

  result = invoke(
    'interrupted',
    [gate('active', 'setInterval(() => {}, 1000)'), gate('later', 'process.exit(0)')],
    100,
  );
  assert.equal(result.child.status, 130);
  assert.equal(result.receipt.status, 'interrupted');
  assert.deepEqual(
    result.receipt.gates.map((item) => item.status),
    ['interrupted', 'pending'],
  );

  const missingReport = join(fixtures, 'not-written.json');
  const badReport = join(fixtures, 'incomplete.json');
  writeJson(badReport, { summary: { total: 2, failed: 0 }, results: [{ pass: true }] });
  result = invoke('incomplete-continues', [
    gate('missing-report', 'process.exit(0)', { report: { path: missingReport, type: 'checks' } }),
    gate('partial-report', 'process.exit(0)', { report: { path: badReport, type: 'checks' } }),
    gate('later', 'process.exit(0)'),
  ]);
  assert.equal(result.child.status, 1);
  assert.deepEqual(
    result.receipt.gates.map((item) => item.status),
    ['incomplete', 'incomplete', 'passed'],
  );

  const successReport = join(fixtures, 'complete.json');
  result = invoke('complete-receipt', [
    gate(
      'complete',
      `require('node:fs').writeFileSync(${JSON.stringify(successReport)}, JSON.stringify({summary:{total:1,failed:0},results:[{pass:true}]}))`,
      { report: { path: successReport, type: 'checks' } },
    ),
  ]);
  assert.equal(result.child.status, 0);

  const practicePath = join(fixtures, 'practice.json');
  const practiceSha = 'a'.repeat(64);
  const practiceReceipt = {
    format: 'kairo-practice-history-ui-verification',
    v: 1,
    runtime: { engine: 'webkit', protocol: 'https', offlineFault: 'server-disconnected' },
    artifact: { sha256: practiceSha },
    results: PRACTICE_HISTORY_CASES.map((name) => ({ name, pass: true })),
    passed: PRACTICE_HISTORY_CASES.length,
    failed: 0,
  };
  const practiceReport = {
    path: practicePath,
    type: 'practice',
    engine: 'webkit',
    offlineFault: 'server-disconnected',
    artifactSha256: practiceSha,
  };
  writeJson(practicePath, practiceReceipt);
  result = invoke('practice-complete-receipt', [
    gate('practice', 'process.exit(0)', { report: practiceReport }),
  ]);
  assert.equal(result.child.status, 0);
  for (const [name, changed] of [
    ['engine', { runtime: { ...practiceReceipt.runtime, engine: 'chromium' } }],
    ['offline-fault', { runtime: { ...practiceReceipt.runtime, offlineFault: 'context-offline' } }],
    ['artifact', { artifact: { sha256: 'b'.repeat(64) } }],
    ['partial', { results: practiceReceipt.results.slice(0, 5), passed: 5 }],
    [
      'duplicate',
      {
        results: practiceReceipt.results.map((row, index) =>
          index === 9 ? practiceReceipt.results[0] : row,
        ),
      },
    ],
    [
      'substitution',
      {
        results: practiceReceipt.results.map((row, index) =>
          index === 9 ? { ...row, name: 'unrelated-journey' } : row,
        ),
      },
    ],
    [
      'failed-case',
      {
        results: practiceReceipt.results.map((row, index) =>
          index === 9 ? { ...row, pass: false } : row,
        ),
      },
    ],
    ['false-count', { passed: PRACTICE_HISTORY_CASES.length - 1 }],
  ]) {
    writeJson(practicePath, { ...practiceReceipt, ...changed });
    result = invoke(`practice-wrong-${name}`, [
      gate('practice', 'process.exit(0)', { report: practiceReport }),
    ]);
    assert.equal(result.child.status, 1);
    assert.equal(result.receipt.gates[0].status, 'incomplete');
  }

  for (const type of ['record-live', 'learning-record', 'drift-record', 'record-sync-backup']) {
    const artifactSha256 = 'c'.repeat(64);
    const engine = 'webkit';
    const path = join(fixtures, `${type}.json`);
    const cases =
      type === 'record-live'
        ? RECORD_GATE_CASES.record
        : type === 'drift-record'
          ? RECORD_GATE_CASES.drift
          : type === 'record-sync-backup'
            ? RECORD_GATE_CASES.syncBackup
            : [
                ...RECORD_GATE_CASES.learningControlled,
                ...RECORD_GATE_CASES.learningBrowser.map((name) => `${engine}: ${name}`),
              ];
    const fixture = {
      artifactSha256,
      pass: true,
      schemaVersion: 1,
      format: 'kairo-learning-acknowledgment-tests',
      version: 1,
      suite: type === 'record-sync-backup' ? 'record-sync-backup' : 'record-live',
      browser: { name: engine },
      engines: [engine],
      failures: 0,
      pageErrors: [],
      externalRequestsSent: 0,
      errors: [],
      externalRequests: [],
      results: cases.map((name) => ({ name, pass: true, engine, status: 'passed' })),
    };
    const report = { path, type, engine, artifactSha256 };
    writeJson(path, fixture);
    result = invoke(`${type}-complete`, [gate('record', 'process.exit(0)', { report })]);
    assert.equal(result.child.status, 0, `${type} complete receipt accepted`);
    const wrongEngine =
      type === 'learning-record'
        ? {
            results: fixture.results.map((row) => ({
              ...row,
              name: row.name.replace('webkit: ', 'chromium: '),
            })),
          }
        : { browser: { name: 'chromium' }, engines: ['chromium'] };
    for (const [name, changed] of [
      ['partial', { results: fixture.results.slice(1) }],
      ['duplicate', { results: [...fixture.results.slice(1), fixture.results[1]] }],
      [
        'failed',
        {
          results: fixture.results.map((row, index) =>
            index ? row : { ...row, pass: false, status: 'failed' },
          ),
        },
      ],
      ['artifact', { artifactSha256: 'd'.repeat(64) }],
      ['engine', wrongEngine],
    ]) {
      writeJson(path, { ...fixture, ...changed });
      result = invoke(`${type}-wrong-${name}`, [gate('record', 'process.exit(0)', { report })]);
      assert.equal(result.child.status, 1, `${type} ${name} receipt rejected`);
      assert.equal(result.receipt.gates[0].status, 'incomplete');
    }
  }

  const offlineArtifact = 'e'.repeat(64);
  const offlineSource = 'f'.repeat(64);
  const offlineFixture = {
    fixtureMode: 'full-lifecycle',
    initialArtifactSha256: offlineArtifact,
    initialSourceAssetSha256: offlineSource,
    sourceHash: 'a'.repeat(64),
    workerVersion: `kairo-${offlineSource}`,
    results: OFFLINE_GATE_CASES.map((name) => ({
      name,
      pass: true,
      detail: 'synthetic admission fixture',
    })),
    failures: 0,
    browserErrors: [],
  };
  const offlineAdmission = (
    name,
    fixture,
    prepare = () => {},
    artifactSha256 = offlineArtifact,
  ) => {
    const directory = join(fixtures, `offline-${name}`);
    const run = join(directory, 'run-synthetic');
    const path = join(run, 'receipt.json');
    mkdirSync(run, { recursive: true });
    writeJson(path, fixture);
    prepare({ directory, run, path });
    return invoke(`offline-${name}`, [
      gate('offline', 'process.exit(0)', {
        report: { path: directory, type: 'offline', artifactSha256 },
      }),
    ]);
  };
  result = offlineAdmission('complete', offlineFixture);
  assert.equal(result.child.status, 0, 'Complete offline lifecycle receipt accepted');
  for (const [name, changed] of [
    ['partial', { results: offlineFixture.results.slice(1) }],
    [
      'extra-case',
      { results: [...offlineFixture.results, { name: 'unrequested case', pass: true }] },
    ],
    [
      'duplicate-case',
      { results: [...offlineFixture.results.slice(1), offlineFixture.results[1]] },
    ],
    [
      'renamed-case',
      {
        results: offlineFixture.results.map((row, index) =>
          index ? row : { ...row, name: 'different journey' },
        ),
      },
    ],
    [
      'failed-case',
      {
        results: offlineFixture.results.map((row, index) =>
          index ? row : { ...row, pass: false },
        ),
      },
    ],
    [
      'unfinished-case',
      {
        results: offlineFixture.results.map((row, index) =>
          index ? row : { ...row, pass: 'true' },
        ),
      },
    ],
    ['artifact', { initialArtifactSha256: 'b'.repeat(64) }],
    ['missing-artifact', { initialArtifactSha256: undefined }],
    ['generation-only', { fixtureMode: 'generation-regressions' }],
    ['historical-only', { fixtureMode: 'historical-migration' }],
    ['negative-probe', { fixtureMode: 'negative-page-error-probe' }],
    ['missing-mode', { fixtureMode: undefined }],
    ['failure-count', { failures: 1 }],
    ['missing-failure-count', { failures: undefined }],
    ['browser-errors', { browserErrors: ['unexpected page error'] }],
    ['missing-browser-errors', { browserErrors: undefined }],
    ['unstamped-worker', { workerVersion: 'kairo-v2' }],
    ['source-shape', { sourceHash: 'unverified' }],
  ]) {
    result = offlineAdmission(`wrong-${name}`, { ...offlineFixture, ...changed });
    assert.equal(result.child.status, 1, `Offline ${name} receipt rejected`);
    assert.equal(result.receipt.gates[0].status, 'incomplete');
    assert.equal(result.receipt.gates[0].processExitCode, 0);
  }
  for (const [name, prepare] of [
    ['missing-receipt', ({ path }) => unlinkSync(path)],
    ['missing-run', ({ directory, run }) => renameSync(run, join(directory, 'not-a-run'))],
    ['missing-directory', ({ directory }) => renameSync(directory, `${directory}-moved`)],
    ['malformed-json', ({ path }) => writeFileSync(path, '{')],
    ['empty-json', ({ path }) => writeJson(path, {})],
    [
      'extra-run',
      ({ directory }) => {
        const second = join(directory, 'run-extra');
        mkdirSync(second);
        writeJson(join(second, 'receipt.json'), offlineFixture);
      },
    ],
    ['unfinished-extra-run', ({ directory }) => mkdirSync(join(directory, 'run-unfinished'))],
    [
      'symlink-run',
      ({ directory, run }) => {
        renameSync(run, join(directory, 'actual-run'));
        symlinkSync('actual-run', run, 'dir');
      },
    ],
    [
      'symlink-receipt',
      ({ run, path }) => {
        renameSync(path, join(run, 'actual-receipt.json'));
        symlinkSync('actual-receipt.json', path, 'file');
      },
    ],
    [
      'symlink-directory',
      ({ directory }) => {
        renameSync(directory, `${directory}-actual`);
        symlinkSync(`${directory}-actual`, directory, 'dir');
      },
    ],
  ]) {
    result = offlineAdmission(name, offlineFixture, prepare);
    assert.equal(result.child.status, 1, `Offline ${name} rejected`);
    assert.equal(result.receipt.gates[0].status, 'incomplete');
  }
  result = offlineAdmission('missing-expected-artifact', offlineFixture, () => {}, null);
  assert.equal(result.child.status, 1);
  assert.equal(result.receipt.gates[0].status, 'incomplete');

  const huntArtifact = 'b'.repeat(64);
  const huntSource = 'c'.repeat(64);
  const huntFixture = {
    schemaVersion: 1,
    engine: 'chromium',
    artifact: huntArtifact,
    sourceSha256: huntSource,
    results: HUNT_GATE_CASES.map((name) => ({
      name,
      pass: true,
      detail: 'synthetic admission fixture',
    })),
    pass: true,
    errors: [],
  };
  const huntAdmission = (name, fixture, expected = {}) => {
    const path = join(fixtures, `hunt-${name}.receipt.json`);
    if (fixture !== undefined) writeJson(path, fixture);
    return invoke(`hunt-${name}`, [
      gate('hunt', 'process.exit(0)', {
        report: {
          path,
          type: 'drift-hunt',
          engine: 'chromium',
          artifactSha256: huntArtifact,
          sourceSha256: huntSource,
          ...expected,
        },
      }),
    ]);
  };
  result = huntAdmission('complete', huntFixture);
  assert.equal(result.child.status, 0, 'Complete Hunt receipt accepted');
  for (const [name, changed] of [
    ['schema', { schemaVersion: 2 }],
    ['missing-schema', { schemaVersion: undefined }],
    ['engine', { engine: 'webkit' }],
    ['artifact', { artifact: 'd'.repeat(64) }],
    ['source', { sourceSha256: 'd'.repeat(64) }],
    ['missing-source', { sourceSha256: undefined }],
    ['partial', { results: huntFixture.results.slice(1) }],
    [
      'extra-case',
      { results: [...huntFixture.results, { name: 'extra touch journey', pass: true }] },
    ],
    ['duplicate-case', { results: [...huntFixture.results.slice(1), huntFixture.results[1]] }],
    [
      'renamed-case',
      {
        results: huntFixture.results.map((row, index) =>
          index ? row : { ...row, name: 'different gesture' },
        ),
      },
    ],
    [
      'failed-case',
      { results: huntFixture.results.map((row, index) => (index ? row : { ...row, pass: false })) },
    ],
    [
      'unfinished-case',
      {
        results: huntFixture.results.map((row, index) => (index ? row : { ...row, pass: 'true' })),
      },
    ],
    ['failed', { pass: false }],
    ['missing-pass', { pass: undefined }],
    ['errors', { errors: ['uncaught gesture error'] }],
    ['missing-errors', { errors: undefined }],
  ]) {
    result = huntAdmission(`wrong-${name}`, { ...huntFixture, ...changed });
    assert.equal(result.child.status, 1, `Hunt ${name} receipt rejected`);
    assert.equal(result.receipt.gates[0].status, 'incomplete');
    assert.equal(result.receipt.gates[0].processExitCode, 0);
  }
  for (const [name, expected] of [
    ['missing-expected-artifact', { artifactSha256: null }],
    ['missing-expected-source', { sourceSha256: null }],
    ['wrong-expected-engine', { engine: 'webkit' }],
  ]) {
    result = huntAdmission(name, huntFixture, expected);
    assert.equal(result.child.status, 1);
    assert.equal(result.receipt.gates[0].status, 'incomplete');
  }
  result = huntAdmission('missing-receipt', undefined);
  assert.equal(result.child.status, 1);
  assert.equal(result.receipt.gates[0].status, 'incomplete');

  // Exercise the real receipt consumer with successful child processes. A
  // zero exit cannot promote omitted journeys, stale identity, or browser errors.
  const scopedArtifact = 'a'.repeat(64);
  const scopedVerifier = 'b'.repeat(64);
  const nativeEnglishSources = englishSourcePins(ROOT);
  const bothEngines = ['chromium', 'webkit'];
  const nativeDial = {
    key: 'furigana',
    requested: 2,
    persisted: 2,
    acknowledgedReplacement: true,
    selected: true,
    enabled: true,
  };
  // Synthetic receipt-consumer fixtures use real source-derived identities but
  // confer no profile, lease or account authority.
  const practiceSite = join(fixtures, 'practice-source-fixture');
  const practiceHash = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const practiceFiles = [...PRACTICE_RUNTIME_PATHS, 'data/mock/sets/n5-01.json'].map((path) => {
    const bytes =
      path === 'record-host.mjs' || path === 'data/mock/sets/n5-01.json'
        ? readFileSync(join(ROOT, 'prototypes/corridor', path))
        : `// Synthetic source identity fixture: ${path}\n`;
    const file = join(practiceSite, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    const captured = readFileSync(file);
    return { path, bytes: captured.length, sha256: practiceHash(captured) };
  });
  const practiceArtifact = practiceHash(JSON.stringify(practiceFiles));
  writeJson(join(practiceSite, 'build-identity.json'), {
    artifactSha256: practiceArtifact,
    files: practiceFiles,
  });
  const practiceSources = practiceGateSourceMetadata(practiceSite, practiceArtifact);
  requirePracticeSourceMetadata(practiceSources);
  assert.throws(() => practiceGateSourceMetadata(practiceSite, '0'.repeat(64)), /artifact|equal/u);
  const practiceSourcePath = join(practiceSite, PRACTICE_RUNTIME_PATHS[0]);
  const practiceSourceBytes = readFileSync(practiceSourcePath);
  writeFileSync(practiceSourcePath, `${practiceSourceBytes}changed`);
  assert.throws(
    () => practiceGateSourceMetadata(practiceSite, practiceArtifact),
    /Practice source size differs/u,
  );
  writeFileSync(practiceSourcePath, practiceSourceBytes);
  const alteredSource = Buffer.from(practiceSourceBytes);
  alteredSource[0] ^= 1;
  writeFileSync(practiceSourcePath, alteredSource);
  assert.throws(
    () => practiceGateSourceMetadata(practiceSite, practiceArtifact),
    /Practice source identity differs/u,
  );
  writeFileSync(practiceSourcePath, practiceSourceBytes);
  const practiceResults = bothEngines.flatMap((engine) =>
    PRACTICE_FINALIZE_GATE_CASES.map((name) => {
      const path = join(fixtures, engine, name, 'evidence.json');
      mkdirSync(dirname(path), { recursive: true });
      writeJson(path, { syntheticReceiptFixture: true, engine, name });
      return {
        engine,
        name,
        pass: true,
        elapsedMs: 1,
        evidence: { path, sha256: practiceHash(readFileSync(path)) },
      };
    }),
  );
  const scopedFixtures = {
    'record-practice-finalize': {
      suite: 'record-practice-finalize',
      version: 1,
      mode: 'full',
      runtimeOverridden: false,
      diagnosticRoot: false,
      ...practiceSources,
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.0.8010.12', webkit: '26.6' },
      pass: true,
      results: practiceResults,
      errors: [],
      externalRequests: [],
    },
    'record-note-lifecycle': {
      suite: 'record-note-lifecycle',
      version: 1,
      mode: 'full',
      runtimeOverridden: false,
      runtimeOverrides: [],
      fatalErrors: [],
      exactCases: true,
      total: NOTE_LIFECYCLE_GATE_CASES.length * bothEngines.length,
      casesPerEngine: NOTE_LIFECYCLE_GATE_CASES,
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        NOTE_LIFECYCLE_GATE_CASES.map((name) => ({ engine, name, pass: true })),
      ),
      errors: [],
      externalRequests: [],
    },
    'record-note-restore': {
      suite: 'record-note-restore',
      version: 1,
      mode: 'full',
      runtimeOverridden: false,
      runtimeOverrides: [],
      fatalErrors: [],
      exactCases: true,
      total: NOTE_RESTORE_GATE_CASES.length * bothEngines.length,
      casesPerEngine: NOTE_RESTORE_GATE_CASES,
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        NOTE_RESTORE_GATE_CASES.map((name) => ({ engine, name, pass: true })),
      ),
      errors: [],
      externalRequests: [],
    },
    'prefetch-lifecycle': {
      suite: 'prefetch-lifecycle',
      version: 1,
      mode: 'full',
      runtimeOverridden: false,
      nativeFetchUnmodified: true,
      contractResults: PREFETCH_LIFECYCLE_CONTRACT_CASES.map((name) => ({ name, pass: true })),
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        PREFETCH_LIFECYCLE_GATE_CASES.map((name) => ({ engine, name, pass: true })),
      ),
      errors: [],
      externalRequests: [],
    },
    'alma-reading': {
      suite: 'alma-reading',
      version: 1,
      mode: 'full',
      runtimeOverridden: false,
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        ALMA_READING_GATE_CASES.map((name) => ({ engine, name, pass: true })),
      ),
      errors: [],
      externalRequests: [],
    },
    'shelf-search': {
      schemaVersion: 1,
      artifact: scopedArtifact,
      sourceSha256: scopedVerifier,
      fixtureSha256: 'c'.repeat(64),
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        SHELF_SEARCH_GATE_CASES.map((name, index) => ({
          engine,
          name,
          pass: true,
          pageErrors: [],
          ...(index === 0
            ? {
                measurements: {
                  count: 10,
                  targetMs: 100,
                  comparator: '<',
                  debounceIncluded: true,
                  p95Ms: 12,
                },
              }
            : {}),
        })),
      ),
    },
    'record-note-views': {
      suite: 'record-note-views',
      version: 1,
      mode: 'full',
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        NOTE_VIEW_GATE_CASES.map((name) => ({
          engine,
          name,
          pass: true,
        })),
      ),
      errors: [],
      externalRequests: [],
    },
    'record-note-create': {
      suite: 'record-note-create',
      version: 1,
      mode: 'full',
      artifactSha256: scopedArtifact,
      verifierSha256: scopedVerifier,
      engines: bothEngines,
      browserVersions: { chromium: '153.fixture', webkit: '26.fixture' },
      pass: true,
      results: bothEngines.flatMap((engine) =>
        NOTE_CREATE_GATE_CASES.map((name) => ({
          engine,
          name,
          pass: true,
        })),
      ),
      errors: [],
      externalRequests: [],
    },
    native: {
      schemaVersion: 1,
      kind: 'native-bunki-readings-browser-verification',
      readerEnglishRung: syntheticEnglishReceipt(
        englishExpectations(ROOT),
        'native',
        nativeEnglishSources,
        scopedArtifact,
        'chromium',
      ),
      completed: true,
      pass: true,
      touchEmulation: true,
      viewport: { width: 390, height: 844 },
      browser: '153.fixture',
      artifact: { artifactSha256: scopedArtifact },
      verificationSources: { verifier: scopedVerifier },
      results: NATIVE_GATE_CASES.map((row) => ({ ...row, pass: true })),
      articles: NATIVE_ARTICLE_IDS.map((id) => ({ id, pass: true, dialCommit: nativeDial })),
      failures: [],
      noise: [],
    },
  };
  const scopedAdmission = (type, name, fixture, expected = {}) => {
    const path = join(fixtures, `${type}-admission-${name}.receipt.json`);
    if (fixture !== undefined) writeJson(path, fixture);
    return invoke(`${type}-admission-${name}`, [
      gate(type, 'process.exit(0)', {
        report: {
          path,
          type,
          artifactSha256: scopedArtifact,
          sourceSha256: scopedVerifier,
          ...(type === 'native'
            ? { engine: 'chromium', readerEnglishRungSources: nativeEnglishSources }
            : { engines: bothEngines }),
          ...(type === 'record-practice-finalize' ? { practiceSource: practiceSources } : {}),
          ...expected,
        },
      }),
    ]);
  };
  for (const [type, fixture] of Object.entries(scopedFixtures)) {
    result = scopedAdmission(type, 'complete', fixture);
    assert.equal(result.child.status, 0, `${type} complete receipt accepted`);
    const firstRow = (change) =>
      fixture.results.map((row, index) => (index ? row : { ...row, ...change }));
    const artifactField =
      type === 'native'
        ? { artifact: { artifactSha256: 'd'.repeat(64) } }
        : type === 'shelf-search'
          ? { artifact: 'd'.repeat(64) }
          : { artifactSha256: 'd'.repeat(64) };
    const sourceField = (sha) =>
      type === 'native'
        ? { verificationSources: { verifier: sha } }
        : type === 'shelf-search'
          ? { sourceSha256: sha }
          : { verifierSha256: sha };
    const browserErrors = (errors) =>
      type === 'native'
        ? { noise: errors }
        : type === 'shelf-search'
          ? { results: firstRow({ pageErrors: errors }) }
          : { errors };
    const mutations = [
      ['missing-results', { results: undefined }],
      ['empty-results', { results: [] }],
      ['partial', { results: fixture.results.slice(1) }],
      ['duplicate', { results: [...fixture.results.slice(1), fixture.results[1]] }],
      ['renamed', { results: firstRow({ name: 'different journey' }) }],
      ['failed-result', { results: firstRow({ pass: false }) }],
      ['unfinished-result', { results: firstRow({ pass: 'true' }) }],
      ['failed', { pass: false }],
      ['missing-pass', { pass: undefined }],
      ['artifact', artifactField],
      ['verifier', sourceField('d'.repeat(64))],
      ['missing-verifier', sourceField(undefined)],
      ['browser-errors', browserErrors(['unexpected browser error'])],
      ['missing-error-list', browserErrors(undefined)],
    ];
    if (
      [
        'alma-reading',
        'prefetch-lifecycle',
        'record-note-lifecycle',
        'record-note-restore',
        'record-practice-finalize',
      ].includes(type)
    ) {
      mutations.push(
        ['runtime-override', { runtimeOverridden: true }],
        ['missing-runtime-identity', { runtimeOverridden: undefined }],
      );
    }
    if (['record-note-lifecycle', 'record-note-restore'].includes(type)) {
      mutations.push(
        ['declared-runtime-overrides', { runtimeOverrides: [{ path: 'corridor.js' }] }],
        ['missing-runtime-overrides', { runtimeOverrides: undefined }],
        ['fatal-errors', { fatalErrors: ['fixture failure'] }],
        ['missing-fatal-errors', { fatalErrors: undefined }],
        ['inexact-cases', { exactCases: false }],
        ['missing-case-catalog', { casesPerEngine: undefined }],
        ['partial-case-catalog', { casesPerEngine: fixture.casesPerEngine.slice(1) }],
        ['wrong-case-total', { total: fixture.total - 1 }],
      );
    }
    if (['record-note-restore', 'record-practice-finalize'].includes(type))
      mutations.push(['reordered-results', { results: [...fixture.results].reverse() }]);
    if (type === 'prefetch-lifecycle') {
      mutations.push(
        ['modified-fetch', { nativeFetchUnmodified: false }],
        ['missing-fetch-identity', { nativeFetchUnmodified: undefined }],
        ['missing-contracts', { contractResults: undefined }],
        ['partial-contracts', { contractResults: fixture.contractResults.slice(1) }],
        [
          'failed-contract',
          {
            contractResults: fixture.contractResults.map((row, index) =>
              index ? row : { ...row, pass: false },
            ),
          },
        ],
        [
          'duplicate-contract',
          { contractResults: [...fixture.contractResults.slice(1), fixture.contractResults[1]] },
        ],
      );
    }
    if (type === 'native') {
      mutations.push(['missing-English-evidence', { readerEnglishRung: undefined }]);
      for (const key of ['helper', 'expectations', 'controls']) {
        const wrong = JSON.parse(JSON.stringify(fixture.readerEnglishRung));
        wrong.sources[key] = '0'.repeat(64);
        mutations.push([`stale-English-${key}`, { readerEnglishRung: wrong }]);
      }
      mutations.push(
        ['schema', { schemaVersion: 2 }],
        ['kind', { kind: 'other-reading-suite' }],
        ['interrupted', { completed: false }],
        ['missing-completed', { completed: undefined }],
        ['reported-failures', { failures: ['browser harness'] }],
        ['missing-failures', { failures: undefined }],
        ['missing-browser', { browser: undefined }],
        ['wrong-article-id', { results: firstRow({ articleId: 'unrelated-article' }) }],
        ['missing-article-id', { results: firstRow({ articleId: undefined }) }],
        ['partial-articles', { articles: fixture.articles.slice(1) }],
        ['duplicate-articles', { articles: [...fixture.articles.slice(1), fixture.articles[1]] }],
        [
          'failed-article',
          {
            articles: fixture.articles.map((row, index) => (index ? row : { ...row, pass: false })),
          },
        ],
        [
          'unacknowledged-dial',
          {
            articles: fixture.articles.map((row, index) =>
              index
                ? row
                : { ...row, dialCommit: { ...nativeDial, acknowledgedReplacement: false } },
            ),
          },
        ],
      );
    } else {
      mutations.push(
        ['wrong-engines', { engines: ['chromium'] }],
        ['duplicate-engines', { engines: ['chromium', 'chromium'] }],
        ['wrong-result-engine', { results: firstRow({ engine: 'firefox' }) }],
        ['missing-browser-version', { browserVersions: { chromium: '153.fixture' } }],
      );
      if (type !== 'shelf-search')
        mutations.push(
          ['schema', { version: 2 }],
          ['suite', { suite: 'other-record-suite' }],
          ['filtered', { mode: 'filtered' }],
          ['missing-mode', { mode: undefined }],
          ['external-requests', { externalRequests: ['https://unexpected.invalid'] }],
          ['missing-external-requests', { externalRequests: undefined }],
        );
      else
        mutations.push(
          ['schema', { schemaVersion: 2 }],
          ['missing-fixture-identity', { fixtureSha256: undefined }],
          ['missing-measurements', { results: firstRow({ measurements: undefined }) }],
          [
            'missed-latency-target',
            {
              results: firstRow({
                measurements: { ...fixture.results[0].measurements, p95Ms: 100 },
              }),
            },
          ],
          [
            'relaxed-latency-target',
            {
              results: firstRow({
                measurements: { ...fixture.results[0].measurements, targetMs: 150 },
              }),
            },
          ],
          [
            'subtracted-debounce',
            {
              results: firstRow({
                measurements: { ...fixture.results[0].measurements, debounceIncluded: false },
              }),
            },
          ],
        );
    }
    if (
      [
        'record-note-create',
        'record-note-lifecycle',
        'record-note-restore',
        'record-practice-finalize',
        'alma-reading',
        'prefetch-lifecycle',
      ].includes(type)
    )
      mutations.push(
        [
          'extra-result',
          { results: [...fixture.results, { ...fixture.results[0], name: 'extra journey' }] },
        ],
        [
          'missing-engine-results',
          { results: fixture.results.filter((row) => row.engine === 'chromium') },
        ],
        ['missing-engines', { engines: undefined }],
        ['empty-browser-version', { browserVersions: { chromium: '153.fixture', webkit: '' } }],
        ['truthy-pass', { pass: 'true' }],
        ['missing-artifact', { artifactSha256: undefined }],
      );
    if (type === 'record-practice-finalize') {
      const input = (change) =>
        fixture.runtimeInputs.map((row, index) => (index ? row : { ...row, ...change }));
      const control = (change) =>
        fixture.authoredNegativeHostMutations.map((row, index) =>
          index ? row : { ...row, ...change },
        );
      mutations.push(
        ['diagnostic-root', { diagnosticRoot: true }],
        ['missing-diagnostic-root', { diagnosticRoot: undefined }],
        [
          'reordered-engine-blocks',
          { results: [...fixture.results.slice(34), ...fixture.results.slice(0, 34)] },
        ],
        [
          'invented-browser-version',
          { browserVersions: { chromium: '153.fixture', webkit: '26.6' } },
        ],
        [
          'extra-browser-version',
          { browserVersions: { ...fixture.browserVersions, firefox: '1.0' } },
        ],
        ['missing-runtime-inputs', { runtimeInputs: undefined }],
        ['empty-runtime-inputs', { runtimeInputs: [] }],
        ['partial-runtime-inputs', { runtimeInputs: fixture.runtimeInputs.slice(1) }],
        [
          'extra-runtime-input',
          {
            runtimeInputs: [
              ...fixture.runtimeInputs,
              { ...fixture.runtimeInputs[0], path: 'extra.mjs' },
            ],
          },
        ],
        [
          'duplicate-runtime-input',
          { runtimeInputs: [...fixture.runtimeInputs.slice(1), fixture.runtimeInputs[1]] },
        ],
        ['reordered-runtime-inputs', { runtimeInputs: [...fixture.runtimeInputs].reverse() }],
        ['wrong-runtime-path', { runtimeInputs: input({ path: 'external/corridor.js' }) }],
        ['wrong-runtime-hash', { runtimeInputs: input({ sha256: '0'.repeat(64) }) }],
        ['missing-runtime-hash', { runtimeInputs: input({ sha256: undefined }) }],
        [
          'wrong-runtime-size',
          { runtimeInputs: input({ bytes: fixture.runtimeInputs[0].bytes + 1 }) },
        ],
        ['invalid-runtime-size', { runtimeInputs: input({ bytes: 0 }) }],
        ['missing-runtime-size', { runtimeInputs: input({ bytes: undefined }) }],
        ['overridden-runtime-input', { runtimeInputs: input({ overridden: true }) }],
        ['missing-runtime-override-state', { runtimeInputs: input({ overridden: undefined }) }],
        ['extra-runtime-metadata', { runtimeInputs: input({ unrelated: true }) }],
        ['missing-fixture', { fixture: undefined }],
        ['wrong-fixture-hash', { fixture: { ...fixture.fixture, setSha256: '0'.repeat(64) } }],
        [
          'wrong-subset-hash',
          { fixture: { ...fixture.fixture, syntheticSubsetSha256: '0'.repeat(64) } },
        ],
        ['missing-fixture-hash', { fixture: { ...fixture.fixture, setSha256: undefined } }],
        [
          'missing-subset-hash',
          { fixture: { ...fixture.fixture, syntheticSubsetSha256: undefined } },
        ],
        [
          'account-authority-claim',
          { fixture: { ...fixture.fixture, authorization: 'account-authorized' } },
        ],
        [
          'missing-fixture-authority',
          { fixture: { ...fixture.fixture, authorization: undefined } },
        ],
        ['missing-controls', { authoredNegativeHostMutations: undefined }],
        [
          'partial-controls',
          { authoredNegativeHostMutations: fixture.authoredNegativeHostMutations.slice(1) },
        ],
        [
          'extra-control',
          {
            authoredNegativeHostMutations: [
              ...fixture.authoredNegativeHostMutations,
              { ...fixture.authoredNegativeHostMutations[0], name: 'extra-control' },
            ],
          },
        ],
        [
          'duplicate-control',
          {
            authoredNegativeHostMutations: [
              ...fixture.authoredNegativeHostMutations.slice(1),
              fixture.authoredNegativeHostMutations[1],
            ],
          },
        ],
        [
          'reordered-controls',
          { authoredNegativeHostMutations: [...fixture.authoredNegativeHostMutations].reverse() },
        ],
        [
          'wrong-control-name',
          { authoredNegativeHostMutations: control({ name: 'different-control' }) },
        ],
        [
          'wrong-control-hash',
          { authoredNegativeHostMutations: control({ sha256: '0'.repeat(64) }) },
        ],
        ['missing-control-hash', { authoredNegativeHostMutations: control({ sha256: undefined }) }],
        [
          'wrong-original-host',
          { authoredNegativeHostMutations: control({ originalSha256: '0'.repeat(64) }) },
        ],
        [
          'missing-original-host',
          { authoredNegativeHostMutations: control({ originalSha256: undefined }) },
        ],
        [
          'unchanged-control',
          {
            authoredNegativeHostMutations: control({
              sha256: fixture.authoredNegativeHostMutations[0].originalSha256,
            }),
          },
        ],
        ['missing-evidence', { results: firstRow({ evidence: undefined }) }],
        ['empty-evidence', { results: firstRow({ evidence: {} }) }],
        [
          'evidence-missing-hash',
          { results: firstRow({ evidence: { path: fixture.results[0].evidence.path } }) },
        ],
        [
          'evidence-wrong-hash',
          {
            results: firstRow({
              evidence: { ...fixture.results[0].evidence, sha256: '0'.repeat(64) },
            }),
          },
        ],
        [
          'evidence-relative-path',
          {
            results: firstRow({
              evidence: { ...fixture.results[0].evidence, path: 'evidence.json' },
            }),
          },
        ],
        ['evidence-other-case', { results: firstRow({ evidence: fixture.results[1].evidence }) }],
        [
          'evidence-extra-metadata',
          { results: firstRow({ evidence: { ...fixture.results[0].evidence, unrelated: true } }) },
        ],
        ['missing-elapsed', { results: firstRow({ elapsedMs: undefined }) }],
        ['negative-elapsed', { results: firstRow({ elapsedMs: -1 }) }],
        ['fractional-elapsed', { results: firstRow({ elapsedMs: 0.5 }) }],
        ['extra-result-metadata', { results: firstRow({ unfinished: true }) }],
      );
    }
    for (const [name, changed] of mutations) {
      result = scopedAdmission(type, name, { ...fixture, ...changed });
      assert.equal(result.child.status, 1, `${type} ${name} rejected`);
      assert.equal(result.receipt.gates[0].status, 'incomplete');
      assert.equal(result.receipt.gates[0].processExitCode, 0);
    }
    for (const [name, expected] of [
      ['missing-expected-artifact', { artifactSha256: null }],
      ['missing-expected-verifier', { sourceSha256: null }],
      ...(type === 'native'
        ? [
            ['missing-expected-English-pins', { readerEnglishRungSources: null }],
            ...Object.keys(nativeEnglishSources).map((key) => [
              `stale-expected-English-${key}`,
              { readerEnglishRungSources: { ...nativeEnglishSources, [key]: '0'.repeat(64) } },
            ]),
          ]
        : []),
      [
        'wrong-expected-engine',
        type === 'native' ? { engine: 'webkit' } : { engines: ['chromium'] },
      ],
    ]) {
      result = scopedAdmission(type, name, fixture, expected);
      assert.equal(result.child.status, 1, `${type} ${name} rejected`);
      assert.equal(result.receipt.gates[0].status, 'incomplete');
    }
    result = scopedAdmission(type, 'missing-receipt', undefined);
    assert.equal(result.child.status, 1);
    assert.equal(result.receipt.gates[0].status, 'incomplete');
  }

  const practiceFixture = scopedFixtures['record-practice-finalize'];
  const rejectedPractice = (name, fixture, expected) => {
    const run = scopedAdmission('record-practice-finalize', name, fixture, expected);
    assert.equal(run.child.status, 1, `Practice ${name} rejected`);
    assert.equal(run.receipt.gates[0].status, 'incomplete');
    assert.equal(run.receipt.gates[0].processExitCode, 0);
  };
  for (const [name, practiceSource] of [
    ['missing-expected-source-metadata', undefined],
    ['null-expected-source-metadata', null],
    [
      'partial-expected-source-metadata',
      { ...practiceSources, runtimeInputs: practiceSources.runtimeInputs.slice(1) },
    ],
    [
      'overridden-expected-source-metadata',
      {
        ...practiceSources,
        runtimeInputs: practiceSources.runtimeInputs.map((row) => ({ ...row, overridden: true })),
      },
    ],
    [
      'wrong-expected-source-metadata',
      { ...practiceSources, fixture: { ...practiceSources.fixture, setSha256: '0'.repeat(64) } },
    ],
  ])
    rejectedPractice(name, practiceFixture, { practiceSource });
  const evidenceFile = practiceFixture.results[0].evidence.path;
  const evidenceBytes = readFileSync(evidenceFile);
  unlinkSync(evidenceFile);
  rejectedPractice('missing-evidence-file', practiceFixture);
  writeFileSync(evidenceFile, evidenceBytes);
  writeFileSync(evidenceFile, 'changed evidence');
  rejectedPractice('changed-evidence-file', practiceFixture);
  for (const [name, content] of [
    ['malformed', '{'],
    ['empty', '{}'],
    ['array', '[]'],
    ['null', 'null'],
  ]) {
    writeFileSync(evidenceFile, content);
    const results = practiceFixture.results.map((row, index) =>
      index ? row : { ...row, evidence: { path: evidenceFile, sha256: practiceHash(content) } },
    );
    rejectedPractice(`${name}-evidence-file`, { ...practiceFixture, results });
  }
  writeFileSync(evidenceFile, evidenceBytes);
  renameSync(evidenceFile, `${evidenceFile}.held`);
  symlinkSync(`${evidenceFile}.held`, evidenceFile);
  rejectedPractice('symlink-evidence-file', practiceFixture);
  unlinkSync(evidenceFile);
  renameSync(`${evidenceFile}.held`, evidenceFile);
  const evidenceDirectory = dirname(evidenceFile);
  renameSync(evidenceDirectory, `${evidenceDirectory}.held`);
  symlinkSync(`${evidenceDirectory}.held`, evidenceDirectory);
  rejectedPractice('symlink-evidence-directory', practiceFixture);
  unlinkSync(evidenceDirectory);
  renameSync(`${evidenceDirectory}.held`, evidenceDirectory);
  result = scopedAdmission('record-practice-finalize', 'restored-complete', practiceFixture);
  assert.equal(
    result.child.status,
    0,
    'Practice intact evidence remains accepted after negative controls',
  );

  // Execute the real shell entry point; reject tracked output before any gate.
  const wrapper = spawnSync('bash', ['scripts/ci/battery.sh', ROOT], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.notEqual(wrapper.status, 0);
  assert(wrapper.stderr.includes('Evidence must not be written into the checkout'));
  return [
    'successful children',
    'failure aggregation and continuation',
    'missing required paths and executables',
    'missing actual runtime verifiers fail without skipping',
    'timeout and grandchild cleanup',
    'cancellation preserves interrupted and unrun outcomes',
    'missing and incomplete receipts',
    'completed receipt acceptance',
    'practice engine, offline fault, artifact identity and complete journeys',
    'record, learning and Drift receipts require exact cases, browser and artifact',
    'offline gate requires one real run receipt, full lifecycle, exact cases, artifact and no failures',
    'Hunt gate retains Drift matrix coverage and requires exact cases, schema, Chromium, artifact and verifier source',
    'shelf-search requires both engines, all exact cases, strict latency, artifact and verifier identity',
    'record note views require full mode, both engines, all exact cases and clean browser receipts',
    'record note creation requires full mode,18 exact cases across both engines, artifact and verifier identity and no browser noise',
    'native readings require completed pass,55 article-aware checks,30 acknowledged articles and exact identity',
    'practice finalization requires68 ordered cases, pinned runtime and verifier identities, six synthetic controls and intact local evidence in both engines',
    'real shell rejects tracked output',
  ];
}

function verifyArtifactFailures(out) {
  const site = join(out, 'artifact-fixture');
  execFileSync(process.execPath, ['scripts/build-corridor-site.mjs', '--out', site], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const index = readFileSync(join(site, 'index.html'));
  const worker = readFileSync(join(ROOT, 'prototypes/corridor/sw.js'));
  const stamped = readFileSync(join(site, 'sw.js'));
  const manifest = json(join(site, 'build-identity.json'));
  manifest.sourceDirty = true; // Exercise this control even on a clean CI checkout.
  const saveManifest = () => {
    manifest.files = manifest.files.map(({ path }) => {
      const bytes = readFileSync(join(site, path));
      return { path, bytes: bytes.length, sha256: sha256(bytes) };
    });
    manifest.artifactSha256 = sha256(JSON.stringify(manifest.files));
    writeJson(join(site, 'build-identity.json'), manifest);
  };
  const invoke = (...args) =>
    spawnSync(process.execPath, [SELF, '--verify-artifact', site, ...args], {
      encoding: 'utf8',
      timeout: 30_000,
    });
  saveManifest();
  let run = invoke();
  assert.equal(run.status, 0, run.stderr);
  const results = [{ case: 'intact stamped bytes', exitCode: run.status }];
  run = invoke('--require-clean');
  assert.equal(run.status, 1, run.stderr || String(run.error));
  assert.match(run.stderr, /dirty source build cannot publish/u);
  results.push({ case: 'dirty build cannot publish', exitCode: run.status });
  writeFileSync(join(site, 'index.html'), 'changed after testing');
  run = invoke();
  assert.equal(run.status, 1, run.stderr || String(run.error));
  results.push({ case: 'changed file cannot match manifest', exitCode: run.status });
  saveManifest();
  run = invoke();
  assert.equal(run.status, 1, run.stderr || String(run.error));
  results.push({ case: 'rewritten manifest cannot conceal source mismatch', exitCode: run.status });
  writeFileSync(join(site, 'index.html'), index);
  writeFileSync(join(site, 'sw.js'), worker); // Original worker is not the stamped artifact.
  saveManifest();
  run = invoke();
  assert.equal(run.status, 1, run.stderr || String(run.error));
  results.push({ case: 'unstamped service worker cannot publish', exitCode: run.status });
  writeFileSync(join(site, 'sw.js'), stamped);
  saveManifest();
  const modulePath = join(site, 'modules/reading-core.mjs');
  const moduleBytes = readFileSync(modulePath);
  unlinkSync(modulePath);
  run = invoke();
  assert.equal(run.status, 1, run.stderr || String(run.error));
  results.push({ case: 'missing compiled module cannot pass', exitCode: run.status });
  writeFileSync(
    modulePath,
    Buffer.concat([moduleBytes, Buffer.from('\nexport const staleModuleFixture = true;\n')]),
  );
  saveManifest();
  run = invoke();
  assert.equal(run.status, 1, run.stderr || String(run.error));
  assert.match(run.stderr, /reading-core\.mjs/u);
  results.push({
    case: 'rehashed stale compiled module cannot pass source verification',
    exitCode: run.status,
  });
  writeFileSync(modulePath, moduleBytes);
  const originalModules = JSON.parse(JSON.stringify(manifest.modules));
  manifest.modules[0].inputs[0].sha256 = '0'.repeat(64);
  saveManifest();
  run = invoke();
  assert.equal(run.status, 1, run.stderr || String(run.error));
  assert.match(run.stderr, /Compiled module inputs changed/u);
  results.push({ case: 'module input identity cannot be rewritten', exitCode: run.status });
  manifest.modules = originalModules;
  saveManifest();
  const partial = join(out, 'omitted-runtime-fixture');
  mkdirSync(partial);
  // Rehashing a genuinely incomplete app used to pass: source verification
  // considered only entries supplied by the same untrusted manifest.
  const partialInputs = [
    { path: 'index.html', sha256: sha256(index) },
    { path: 'sw.js', sha256: sha256(worker) },
  ];
  const partialDigest = sha256(JSON.stringify(partialInputs));
  writeFileSync(join(partial, 'index.html'), index);
  writeFileSync(join(partial, '404.html'), index);
  writeFileSync(
    join(partial, 'sw.js'),
    Buffer.concat([Buffer.from(`self.KAIRO_ASSET_VERSION = "${partialDigest}";\n`), worker]),
  );
  const partialFiles = ['404.html', 'index.html', 'sw.js'].map((path) => {
    const bytes = readFileSync(join(partial, path));
    return { path, bytes: bytes.length, sha256: sha256(bytes) };
  });
  writeJson(join(partial, 'build-identity.json'), {
    ...manifest,
    files: partialFiles,
    sourceAssetSha256: partialDigest,
    artifactSha256: sha256(JSON.stringify(partialFiles)),
  });
  run = spawnSync(process.execPath, [SELF, '--verify-artifact', partial], {
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.equal(run.status, 1, run.stderr || String(run.error));
  assert.match(run.stderr, /complete runtime asset set/u);
  results.push({
    case: 'coherent manifest cannot omit required runtime assets',
    exitCode: run.status,
    diagnostic: run.stderr,
  });
  writeJson(join(out, 'artifact-controls.json'), results);
  return [
    'executed artifact verification accepts a complete canonical app and rejects dirty, mutated, rehashed, unstamped, incomplete, missing-module and stale-module candidates',
  ];
}

/** Parse the executable shell surface, excluding comments and heredoc program bodies.
 * Environment arguments remain symbolic; single-quoted dollars stay literal.
 * Quoting is normalized without evaluating variables or executing code.
 * Contracts below compare complete argv, so a mentioned command is not execution.
 */
function workflowShellCommands(text) {
  const commands = [];
  let heredoc = null;
  for (const line of text.replace(/\\\n/g, '').split('\n')) {
    if (heredoc) {
      if (line.trim() === heredoc) heredoc = null;
      continue;
    }
    const tokens = [];
    let word = '',
      quote = null,
      literalDollar = false;
    const flush = () => {
      if (word) tokens.push(literalDollar ? `literal:${word}` : word);
      word = '';
      literalDollar = false;
    };
    for (let index = 0; index < line.length; index++) {
      const char = line[index];
      if (quote) {
        if (char === quote) quote = null;
        else if (char === '\\' && quote === '"' && ['"', '\\'].includes(line[index + 1]))
          word += line[++index];
        else {
          if (quote === "'" && char === '$') literalDollar = true;
          word += char;
        }
      } else if (char === '"' || char === "'") quote = char;
      else if (char === '#' && !word) break;
      else if (/\s/.test(char)) flush();
      else if (
        char === ';' ||
        char === '>' ||
        (['&', '|'].includes(char) && line[index + 1] === char)
      ) {
        flush();
        let operator = char;
        if (line[index + 1] === char) {
          operator += char;
          index++;
        }
        tokens.push(operator);
      } else word += char;
    }
    flush();
    assert(
      !tokens.includes('||'),
      'Required executable command contracts cannot swallow shell failure',
    );
    assert(!quote, 'Workflow command contracts require balanced shell quotes');
    const marker = tokens.find((token) => token.startsWith('<<'));
    if (marker) heredoc = marker.slice(2);
    let segment = [];
    const finish = () => {
      let argv = segment;
      while (argv[0] === 'then' || argv[0] === 'exec' || /^[A-Z_][A-Z_0-9]*=/.test(argv[0] || ''))
        argv = argv.slice(1);
      if (argv.length && !['fi', 'else'].includes(argv[0])) commands.push(argv);
      segment = [];
    };
    for (const token of tokens) {
      if (token.startsWith('<<')) break;
      if (token === '>' || token === '>>') break;
      if ([';', '&&', '||'].includes(token)) finish();
      else segment.push(token);
    }
    finish();
  }
  assert(!heredoc, 'Workflow command heredoc must terminate');
  return commands;
}

const matrixLanes = ['fast', 'battery', 'fast-retry', 'retry'];
const attemptConsumers = [
  ...matrixLanes,
  'native',
  'fast-retry-plan',
  'retry-plan',
  'fast-signal',
  'required',
];

export async function verifyWorkflows(root = ROOT) {
  const { parseDocument } = await import('yaml');
  const workflow = (name) => {
    const document = parseDocument(readFileSync(join(root, '.github/workflows', name), 'utf8'), {
      uniqueKeys: true,
    });
    assert.deepEqual(
      document.errors,
      [],
      `${name} must parse without duplicate keys or invalid YAML`,
    );
    return document.toJS();
  };
  const ci = workflow('ci.yml'),
    pages = workflow('pages-app.yml'),
    nightly = workflow('nightly-verify.yml');
  const steps = (job) => job?.steps || [];
  const commands = (job) => steps(job).flatMap((step) => workflowShellCommands(step.run || ''));
  const matching = (job, argv) =>
    commands(job).filter((command) => JSON.stringify(command) === JSON.stringify(argv));
  const has = (job, argv) => matching(job, argv).length > 0;
  const node = (...args) => ['node', ...args];
  const input = (name) => `$RUNNER_TEMP/inputs/${name}.json`;
  const archiveDownload = [
    'node',
    'scripts/ci/receipts.mjs',
    'download-site',
    '--id',
    '$SITE_ID',
    '--run-id',
    '$GITHUB_RUN_ID',
    '--digest',
    '$SITE_DIGEST',
    '--temp',
    '$RUNNER_TEMP/site-download',
    '--out',
    '$RUNNER_TEMP/site',
  ];
  const jobsQuery = [
    'gh',
    'api',
    '--paginate',
    '--slurp',
    'repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100',
  ];
  const retryCommand = (phase, file) =>
    node(
      'scripts/ci/battery.mjs',
      'retry-plan',
      '--phase',
      phase,
      '--plan',
      input('plan'),
      '--artifact',
      input('artifact'),
      '--receipts',
      '$RUNNER_TEMP/receipts',
      '--jobs',
      '$RUNNER_TEMP/jobs.json',
      '--out',
      `$RUNNER_TEMP/${file}.json`,
    );
  const aggregateCommand = (phase, retryFile) =>
    node(
      'scripts/ci/battery.mjs',
      'aggregate',
      '--phase',
      phase,
      '--plan',
      input('plan'),
      '--artifact',
      input('artifact'),
      ...(phase === 'all' ? ['--fast-retry-plan', input('fast-retry-plan')] : []),
      ...(retryFile ? ['--retry-plan', input(retryFile)] : []),
      '--receipts',
      '$RUNNER_TEMP/receipts',
      '--jobs',
      '$RUNNER_TEMP/jobs.json',
      '--out',
      '$RUNNER_TEMP/proof',
    );
  const find = (job, predicate, message) => {
    const matches = steps(job).filter(predicate);
    assert.equal(matches.length, 1, message);
    return matches[0];
  };
  const needs = (job, expected, message) =>
    assert.deepEqual([...job.needs].sort(), [...expected].sort(), message);
  assert.equal(
    pages.concurrency.group,
    "${{ github.ref == 'refs/heads/main' && 'kairo-pages' || format('kairo-pages-test-{0}', github.ref) }}",
    'Pages main concurrency must stay kairo-pages while test refs remain isolated',
  );
  assert.equal(
    pages.concurrency['cancel-in-progress'],
    false,
    'Pages must never cancel a live publisher or test',
  );
  assert(
    !steps(ci.jobs.fast).some((step) => step.with?.name?.startsWith('bunki-e2e-')),
    'Fast phase cannot contain unreachable E2E export',
  );
  for (const job of Object.values(ci.jobs))
    assert(
      !Object.hasOwn(job.env || {}, 'KAIRO_CI_GATE_ATTEMPT'),
      'Permanent CI must not carry a dead synthetic attempt environment',
    );
  assert(Object.hasOwn(ci.on, 'workflow_call'));
  assert(Object.hasOwn(ci.on, 'pull_request'));
  assert(Object.hasOwn(ci.on, 'workflow_dispatch'));
  assert(
    !ci.on.pull_request?.paths && !ci.on.pull_request?.['paths-ignore'],
    'Every PR must report required status',
  );
  assert(!Object.hasOwn(ci.on, 'push'), 'Main builds must use the single Pages build/test chain');
  assert.deepEqual(ci.permissions, { contents: 'read', actions: 'read' });
  const apple = ci.jobs.native;
  assert(apple, 'Native transport requires an Apple SDK gate');
  assert.equal(apple['runs-on'], 'macos-26');
  assert.equal(apple.needs, 'plan', 'Native compilation must run in parallel with Linux');
  assert.equal(apple.if, "needs.plan.outputs.scope == 'full'", 'native job cannot skip full scope');
  assert(
    !Object.hasOwn(apple, 'continue-on-error'),
    'native job cannot skip or swallow a required failure',
  );
  const nativeSteps = [
    {
      id: 'apple-sync',
      run: 'KAIRO_EVIDENCE_DIR="$RUNNER_TEMP/kairo-apple-sync" node packages/apple-sync/tools/verify.mjs',
      evidence: 'kairo-apple-sync',
    },
    {
      id: 'native-rpc',
      run: 'KAIRO_RPC_EVIDENCE_DIR="$RUNNER_TEMP/kairo-native-rpc" node packages/persistence/tools/native-rpc/verify.mjs',
      evidence: 'kairo-native-rpc',
    },
  ];
  let previous = -1;
  for (const expected of nativeSteps) {
    const step = find(
      apple,
      (step) => step.id === expected.id,
      `Exactly one required ${expected.id} step must execute`,
    );
    assert.equal(step.run, expected.run, `${expected.id} must execute its exact native verifier`);
    assert(!Object.hasOwn(step, 'if'), `${expected.id} cannot conditionally skip native tests`);
    assert(
      steps(apple).every((entry) => !Object.hasOwn(entry, 'continue-on-error')),
      'The native gate cannot swallow a compiler/test failure',
    );
    const index = steps(apple).indexOf(step);
    assert(index > previous, 'Native RPC verification must follow the existing Apple SDK gate');
    previous = index;
    const upload = find(
      apple,
      (entry) =>
        entry.uses?.startsWith('actions/upload-artifact@') &&
        entry.with?.name ===
          `${expected.evidence}-evidence-\${{ github.run_id }}-\${{ github.run_attempt }}`,
      `${expected.id} requires one retained evidence artifact`,
    );
    assert(steps(apple).indexOf(upload) > index, `${expected.id} evidence must follow execution`);
    assert.equal(upload.uses, 'actions/upload-artifact@v4');
    assert.equal(
      upload.if,
      "always() && steps.preflight.outcome == 'success'",
      `${expected.id} failure evidence must be retained after successful preflight`,
    );
    assert.equal(
      upload.with.path,
      '${{ runner.temp }}/' + expected.evidence + '/',
      `${expected.id} evidence must retain its actual verifier output`,
    );
    assert.equal(upload.with['retention-days'], 14);
    assert.equal(upload.with['if-no-files-found'], 'warn');
  }
  for (const environment of [ci.env, apple.env, ...steps(apple).map((step) => step.env)])
    assert(
      !Object.hasOwn(environment || {}, 'KAIRO_RPC_REPO_ROOT'),
      'CI cannot redirect native RPC verification to another repository',
    );
  const required = ci.jobs.required;
  assert.equal(required.name, 'bunki / required');
  assert.equal(required.if, 'always()', 'Required aggregate must always run');
  needs(
    required,
    [
      'plan',
      'build',
      'native',
      'fast',
      'fast-retry-plan',
      'fast-retry',
      'fast-signal',
      'battery',
      'retry-plan',
      'retry',
    ],
    'Artifact publication must wait for every required job',
  );
  assert(
    !required['continue-on-error'] && steps(required).every((step) => !step['continue-on-error']),
    'Aggregate cannot turn a failure green',
  );
  assert(
    has(required, aggregateCommand('all', 'retry-plan')) &&
      has(required, aggregateCommand('all')) &&
      has(required, ['if', '[', '$CI_SCOPE', '=', 'full', ']']),
    'Aggregate must independently admit complete planned evidence and actual jobs',
  );
  assert(has(required, jobsQuery), 'Aggregate must read this exact attempt from GitHub');
  const aggregateStep = find(
    required,
    (step) => step.id === 'aggregate',
    'Exactly one aggregate admission',
  );
  assert(!Object.hasOwn(aggregateStep, 'if'), 'Aggregate must run only after successful setup');
  assert.deepEqual(
    workflowShellCommands(aggregateStep.run),
    [
      ['if', '[', '$CI_SCOPE', '=', 'full', ']'],
      aggregateCommand('all', 'retry-plan'),
      aggregateCommand('all'),
    ],
    'Aggregate must execute the exact full/docs command branches',
  );
  const proof = find(
    required,
    (step) => step.with?.name === 'bunki-proof-${{ needs.plan.outputs.tree }}',
    'Exactly one full proof artifact',
  );
  assert.equal(
    proof.if,
    "success() && steps.preflight.outcome == 'success' && steps.aggregate.outcome == 'success' && needs.plan.outputs.scope == 'full'",
    'Docs receipt cannot become full proof',
  );
  assert.equal(proof.with.path, '${{ runner.temp }}/proof/receipt.json');
  for (const [id, job] of Object.entries(ci.jobs)) {
    assert(!job['continue-on-error'], `${id} job cannot swallow failure`);
    for (const step of steps(job))
      if (step['continue-on-error'])
        assert(
          ['fast', 'battery'].includes(id) &&
            step.id === 'gates' &&
            step['continue-on-error'] === true,
          'Only first gate execution may capture failure for one fresh-runner retry',
        );
  }
  const retainEvidence =
    "always() && steps.preflight.outcome == 'success' && (steps.gates.outcome == 'success' || steps.gates.outcome == 'failure')";
  for (const id of matrixLanes) {
    const job = ci.jobs[id];
    assert.equal(job.strategy['fail-fast'], false, `${id} matrix must retain all shards`);
    assert.equal(job['runs-on'], 'ubuntu-24.04');
    assert.equal(
      job.name,
      `${['fast', 'battery'].includes(id) ? 'battery' : 'retry'} / \${{ matrix.shard }}`,
    );
    const matrices = {
      fast: '${{ fromJSON(needs.plan.outputs.fast-matrix) }}',
      battery: '${{ fromJSON(needs.plan.outputs.matrix) }}',
      'fast-retry': '${{ fromJSON(needs.fast-retry-plan.outputs.matrix) }}',
      retry: '${{ fromJSON(needs.retry-plan.outputs.matrix) }}',
    };
    assert.equal(job.strategy.matrix, matrices[id], 'Matrix must execute complete checked-in plan');
    const run = find(job, (step) => step.id === 'gates', 'Exactly one shard execution');
    assert(!Object.hasOwn(run, 'if'), 'Required shard execution cannot conditionally skip');
    assert(
      has(
        { steps: [run] },
        node(
          'scripts/ci/battery.mjs',
          'run',
          '--plan',
          input('plan'),
          '--shard',
          '$SHARD',
          '--artifact',
          input('artifact'),
          '--site',
          '$RUNNER_TEMP/site',
          ...(['fast-retry', 'retry'].includes(id)
            ? ['--retry-plan', input(id === 'retry' ? 'retry-plan' : 'fast-retry-plan')]
            : []),
          '--out',
          '$RUNNER_TEMP/evidence',
        ),
      ),
      'Shard must execute canonical artifact-bound gates',
    );
    if (['fast', 'battery'].includes(id))
      assert.equal(
        run['continue-on-error'],
        true,
        'Initial gate results must be retained for the one-retry protocol',
      );
    assert(has(job, archiveDownload), 'Shard must verify immutable artifact ID and archive digest');
    assert.equal(
      workflowShellCommands(run.run).length,
      1,
      'Shard gate execution must be a direct executable command',
    );
    const download = find(
      job,
      (step) => has({ steps: [step] }, archiveDownload),
      'Exactly one immutable site download',
    );
    assert.equal(
      workflowShellCommands(download.run).length,
      1,
      'Artifact download must be a direct executable command',
    );
    assert.equal(
      download.env.SITE_ID,
      '${{ needs.build.outputs.site-id }}',
      'Shard must consume the admitted build artifact ID',
    );
    assert.equal(
      download.env.SITE_DIGEST,
      '${{ needs.build.outputs.site-digest }}',
      'Shard must consume the admitted archive digest',
    );
    assert(
      has(job, ['tar', '-czf', '$RUNNER_TEMP/evidence.tar.gz', '-C', '$RUNNER_TEMP', 'evidence']),
      'Bulk evidence must be compressed before upload',
    );
    const after = steps(job).slice(steps(job).indexOf(run) + 1);
    const receipt = find(
      { steps: after },
      (step) => step.with?.path === '${{ runner.temp }}/evidence/shard.json',
      'Every shard must retain a current complete receipt',
    );
    const attempt = ['fast', 'battery'].includes(id) ? 1 : 2;
    assert.equal(receipt.uses, 'actions/upload-artifact@v4');
    assert.equal(receipt.with['if-no-files-found'], 'error');
    assert.equal(
      receipt.with.name,
      `bunki-shard-\${{ matrix.shard }}-${attempt}-\${{ needs.plan.outputs.run-id }}-\${{ needs.plan.outputs.run-attempt }}`,
    );
    const builtApp = after.filter(
      (step) => step.with?.name === '${{ needs.plan.outputs.e2e-name }}',
    );
    assert.equal(
      builtApp.length,
      id === 'battery' ? 1 : 0,
      'Only the battery exports the original E2E build',
    );
    for (const step of after) {
      assert.equal(
        step.if,
        retainEvidence + (builtApp.includes(step) ? ' && matrix.e2e' : ''),
        'Evidence requires successful preflight and gate execution',
      );
    }
  }
  needs(ci.jobs.battery, ['plan', 'build'], 'Shards require plan and exact build');
  needs(
    ci.jobs.fast,
    ['plan', 'build'],
    'Fast shards must start without slow or native dependencies',
  );
  assert(!Object.hasOwn(ci.jobs.fast, 'if'), 'Fast shards cannot skip on any selected scope');
  assert.equal(
    ci.jobs.battery.if,
    "needs.plan.outputs.has-battery == 'true'",
    'Slow shards must run exactly when planned',
  );
  for (const [id, phase, initial] of [
    ['fast-retry-plan', 'fast', 'fast'],
    ['retry-plan', 'battery', 'battery'],
  ]) {
    needs(
      ci.jobs[id],
      ['plan', 'build', initial],
      'Phase retry planning must not wait for the other phase',
    );
    assert(
      has(ci.jobs[id], retryCommand(phase, id)),
      'Each retry planner must independently admit exactly its phase',
    );
  }
  needs(
    ci.jobs['fast-retry'],
    ['plan', 'build', 'fast-retry-plan'],
    'Fast retries must start without slow or native dependencies',
  );
  assert.equal(
    ci.jobs['fast-retry'].if,
    "always() && needs.fast-retry-plan.result == 'success' && needs.fast-retry-plan.outputs.has-retries == 'true'",
    'Fast retry requires one admitted failure plan',
  );
  const early = ci.jobs['fast-signal'];
  assert(early, 'A decisive fast aggregate is required');
  assert.equal(
    early.name,
    'bunki / fast',
    'First trustworthy signal must be an explicit fast aggregate',
  );
  assert.equal(early.if, 'always()', 'Fast aggregate must always report');
  needs(
    early,
    ['plan', 'build', 'fast', 'fast-retry-plan', 'fast-retry'],
    'Fast aggregate cannot wait for slow or native completion',
  );
  const earlyAdmission = find(
    early,
    (step) => step.id === 'aggregate',
    'Exactly one fast aggregate admission',
  );
  assert(!Object.hasOwn(earlyAdmission, 'if'), 'Fast admission requires successful setup');
  assert(
    has({ steps: [earlyAdmission] }, aggregateCommand('fast', 'fast-retry-plan')),
    'Fast admission must validate only the complete fast phase',
  );
  assert(
    !steps(early).some((step) => step.with?.name?.startsWith('bunki-proof-')),
    'A partial fast signal cannot publish full proof',
  );
  assert.deepEqual(
    workflowShellCommands(earlyAdmission.run),
    [aggregateCommand('fast', 'fast-retry-plan')],
    'Fast admission must be a direct executable command',
  );
  assert(
    has(required, ['test', '$FAST_RESULT', '=', 'success']),
    'Final admission must require decisive fast success',
  );
  assert.equal(
    ci.jobs.plan.outputs['fast-matrix'],
    '${{ steps.plan.outputs.fast-matrix }}',
    'Fast matrix must derive from the same immutable plan',
  );
  assert.equal(
    ci.jobs.plan.outputs['has-battery'],
    '${{ steps.plan.outputs.has-battery }}',
    'Slow scope must derive from the same immutable plan',
  );

  needs(
    ci.jobs.retry,
    ['plan', 'build', 'retry-plan'],
    'Retry requires a fresh runner and admitted failure plan',
  );
  assert.equal(
    ci.jobs.retry.if,
    "always() && needs.retry-plan.result == 'success' && needs.retry-plan.outputs.has-retries == 'true'",
    'Retry may execute only one admitted retry plan',
  );
  assert(
    has(
      ci.jobs.retry,
      node(
        'scripts/ci/battery.mjs',
        'run',
        '--plan',
        input('plan'),
        '--shard',
        '$SHARD',
        '--artifact',
        input('artifact'),
        '--site',
        '$RUNNER_TEMP/site',
        '--retry-plan',
        input('retry-plan'),
        '--out',
        '$RUNNER_TEMP/evidence',
      ),
    ),
    'Retry must select exactly planned failed gates',
  );
  assert(
    has(ci.jobs['retry-plan'], retryCommand('battery', 'retry-plan')) &&
      has(ci.jobs['retry-plan'], jobsQuery),
    'Retry planning must independently reject cancelled or incomplete first jobs',
  );
  const fallbackSummary = find(
    required,
    (step) =>
      step.name === 'Retain infrastructure summary even when setup or evidence was unavailable',
    'Required job needs an infrastructure summary fallback',
  );
  assert.equal(
    fallbackSummary.if,
    "always() && steps.aggregate.outcome != 'success'",
    'Infrastructure summary must survive failed setup and missing evidence',
  );
  assert(
    has(ci.jobs['retry-plan'], retryCommand('battery', 'retry-plan')),
    'Retry plan derives complete first receipts',
  );
  const build = ci.jobs.build;
  assert(
    !build.if && !build.needs,
    'Build starts independently and cannot skip required packaging',
  );
  assert.equal(
    matching(build, node('scripts/build-corridor-site.mjs', '--out', '$KAIRO_SITE_DIR')).length,
    1,
    'Canonical artifact must be built exactly once',
  );
  assert(
    has(build, ['bash', 'scripts/ci/smoke.sh']),
    'Every packaged smoke obligation must execute',
  );
  assert.equal(
    matching(
      build,
      node(
        'scripts/verify-release-gates.mjs',
        '--verify-artifact',
        '$KAIRO_SITE_DIR',
        '--require-clean',
      ),
    ).length,
    2,
    'Build must verify artifact before and after packaged smoke',
  );
  for (const step of steps(build).filter((step) =>
    workflowShellCommands(step.run || '').some(
      (argv) =>
        argv[1] === 'scripts/build-corridor-site.mjs' ||
        argv[1] === 'scripts/verify-release-gates.mjs' ||
        argv[1] === 'scripts/ci/smoke.sh',
    ),
  ))
    assert(
      !Object.hasOwn(step, 'if'),
      'Required build and smoke assertions cannot conditionally skip',
    );
  const builder = node('scripts/build-corridor-site.mjs', '--out', '$KAIRO_SITE_DIR');
  const verifier = node(
    'scripts/verify-release-gates.mjs',
    '--verify-artifact',
    '$KAIRO_SITE_DIR',
    '--require-clean',
  );
  const smoke = ['bash', 'scripts/ci/smoke.sh'];
  assert.deepEqual(
    commands(build).filter((argv) => [builder[1], verifier[1], smoke[1]].includes(argv[1])),
    [builder, verifier, smoke, verifier],
    'Build must execute assembly, pre-smoke verification, smoke and final verification in order',
  );
  for (const step of steps(build).filter((step) =>
    workflowShellCommands(step.run || '').some((argv) =>
      [builder[1], verifier[1], smoke[1]].includes(argv[1]),
    ),
  ))
    assert(
      !workflowShellCommands(step.run).some((argv) => ['if', 'for', 'while'].includes(argv[0])),
      'Required build commands cannot hide behind shell guards',
    );
  const site = find(build, (step) => step.id === 'site', 'Exactly one immutable site upload');
  assert.equal(site.with.name, '${{ steps.producer.outputs.site-name }}');
  assert.equal(site.with.path, '${{ runner.temp }}/site-package/site.tar');
  assert(
    has(build, ['tar', '-cf', '$RUNNER_TEMP/site-package/site.tar', '-C', '$KAIRO_SITE_DIR', '.']),
    'Upload must preserve complete original site bytes',
  );
  assert.equal(ci.on.workflow_call.outputs['site-id'].value, '${{ jobs.build.outputs.site-id }}');
  assert.equal(
    ci.on.workflow_call.outputs['site-digest'].value,
    '${{ jobs.build.outputs.site-digest }}',
  );
  // A retained job can report a newer attempt number in the jobs API. Preserve
  // the actual producer step outputs and the upload that committed each archive.
  for (const id of ['plan', 'build', 'fast-retry-plan', 'retry-plan']) {
    const job = ci.jobs[id];
    const binding = (step, ...keys) => {
      for (const key of keys)
        assert.equal(
          job.outputs[key],
          `\${{ steps.${step}.outputs.${key} }}`,
          `${id} must export ${key} from ${step}`,
        );
    };
    const producer = find(job, (step) => step.id === 'producer', `Missing ${id} producer`);
    const upload = find(job, (step) => step.id === 'upload', `Missing ${id} artifact`);
    assert.equal(producer.run, `node scripts/ci/preflight.mjs produce ${id}`);
    assert(steps(job).indexOf(producer) < steps(job).indexOf(upload));
    assert.equal(upload.uses, 'actions/upload-artifact@v4');
    assert.equal(upload.with.name, '${{ steps.producer.outputs.artifact-name }}');
    assert.equal(upload.with['if-no-files-found'], 'error');
    assert(!upload.with.overwrite && !Object.hasOwn(upload, 'if'));
    binding('producer', 'run-id', 'run-attempt', 'sha', 'tree', 'policy-digest', 'artifact-name');
    binding('upload', 'artifact-id', 'artifact-digest');
    if (id === 'build') {
      binding('producer', 'site-name');
      binding('bind', 'artifact-sha256', 'manifest-sha256');
      assert.equal(job.outputs['site-id'], '${{ steps.site.outputs.artifact-id }}');
      assert.equal(job.outputs['site-digest'], '${{ steps.site.outputs.artifact-digest }}');
    } else if (id === 'plan') {
      binding('plan', 'plan-digest');
      binding('producer', 'e2e-name');
    } else {
      binding('preflight', 'plan-digest');
      binding('retry', 'retry-digest');
    }
  }
  // Check each boundary independently, even on paths reached through always().
  // The lane argument determines exactly which receipts preflight admits.
  for (const id of attemptConsumers) {
    const entries = steps(ci.jobs[id]);
    const check = find(ci.jobs[id], (step) => step.id === 'preflight', `Missing ${id} preflight`);
    assert(
      entries[0].uses?.startsWith('actions/checkout@') && entries[1] === check,
      `${id} preflight must precede setup`,
    );
    assert.equal(check.name, 'Verify current attempt and artifacts');
    assert(!Object.hasOwn(check, 'if'), `${id} preflight cannot skip`);
    assert.equal(
      check.run,
      `node scripts/ci/preflight.mjs ${id}`,
      `Wrong preflight phase for ${id}`,
    );
    assert.equal(
      check.env.CI_NEEDS,
      '${{ toJSON(needs) }}',
      `${id} preflight needs producer outputs`,
    );
    if (matrixLanes.includes(id)) assert.equal(check.env.SHARD, '${{ matrix.shard }}');
    if (['native', 'fast-signal'].includes(id))
      for (const key of ['run-id', 'run-attempt'])
        assert.equal(ci.jobs[id].outputs[key], `\${{ steps.preflight.outputs.${key} }}`);
    assert(
      !entries.some((step) => step.uses?.startsWith('actions/download-artifact@')),
      'No unchecked artifact download',
    );
    const execute = entries.findIndex((step) =>
      ['gates', 'retry', 'aggregate', 'apple-sync'].includes(step.id),
    );
    assert(
      execute > 1 && entries.slice(0, execute).every((step) => !Object.hasOwn(step, 'if')),
      `${id} setup and downloads require successful preflight`,
    );
  }
  for (const job of [early, required]) {
    const summary = find(
      job,
      (step) => step !== proof && step.uses?.startsWith('actions/upload-artifact@'),
      'Exactly one diagnostic upload',
    );
    assert.equal(summary.if, 'always()');
    assert.deepEqual(
      summary.with.path.trim().split('\n').sort(),
      ['SUMMARY.md', 'WORKFLOW_FAILURE.md', 'flakes.jsonl', 'infrastructure.json'].map(
        (file) => '${{ runner.temp }}/proof/' + file,
      ),
      'Diagnostics cannot publish a receipt',
    );
  }
  assert.equal(nightly.jobs['full-battery'].uses, './.github/workflows/ci.yml');
  assert(!nightly.on.push, 'Nightly must not retain a stale branch trigger');
  assert.equal(pages.jobs.verify.uses, './.github/workflows/ci.yml');
  assert.equal(
    pages.jobs.verify.if,
    "always() && (needs.lookup.result != 'success' || needs.lookup.outputs.matched != 'true')",
    'Absent or invalid proof requires full CI',
  );
  assert(
    has(
      pages.jobs.lookup,
      node(
        'scripts/ci/receipts.mjs',
        'lookup',
        '--plan',
        '$RUNNER_TEMP/plan.json',
        '--out',
        '$RUNNER_TEMP/reuse',
      ),
    ) &&
      has(
        pages.jobs.lookup,
        node(
          'scripts/ci/receipts.mjs',
          'verify-transfer',
          '--transfer',
          '$RUNNER_TEMP/reuse/transfer.json',
        ),
      ),
    'Reuse requires producer admission and exact-tree transfer validation',
  );
  const producer = find(
    pages.jobs.lookup,
    (step) => step.name === 'Check out the independently admitted original producer',
    'Exactly one admitted producer checkout',
  );
  assert.equal(
    producer.with.ref,
    '${{ steps.lookup.outputs.producer_sha }}',
    'Reuse must verify original producer source',
  );
  assert.equal(
    pages.jobs.lookup.permissions?.pages,
    undefined,
    'Producer checkout has no publication authority',
  );
  const reuseUpload = find(
    pages.jobs.lookup,
    (step) => step.uses?.startsWith('actions/upload-pages-artifact@'),
    'Exactly one reused Pages artifact',
  );
  assert.equal(
    reuseUpload.if,
    "success() && steps.transfer.outputs.verified == 'true' && github.ref == 'refs/heads/main'",
    'Only successful main tree transfer can package reused bytes',
  );
  assert.equal(
    reuseUpload.with.path,
    '${{ steps.transfer.outputs.site_dir }}',
    'Reuse must package the exact admitted site',
  );
  const transferEvidence = find(
    pages.jobs.lookup,
    (step) =>
      step.uses?.startsWith('actions/upload-artifact@') &&
      step.with?.name === 'bunki-transfer-${{ github.run_id }}-${{ github.run_attempt }}',
    'Exactly one retained transfer evidence upload',
  );
  const lookupSteps = steps(pages.jobs.lookup);
  assert(
    lookupSteps.at(-1) === reuseUpload &&
      lookupSteps.indexOf(transferEvidence) < lookupSteps.indexOf(reuseUpload),
    'Reused Pages packaging must be the final lookup step, after transfer evidence retention',
  );
  const freshUpload = find(
    pages.jobs.package,
    (step) => step.uses?.startsWith('actions/upload-pages-artifact@'),
    'Exactly one fresh Pages artifact',
  );
  assert.equal(
    pages.jobs.package.if,
    "always() && needs.verify.result == 'success' && github.ref == 'refs/heads/main'",
  );
  assert(
    has(
      pages.jobs.package,
      node(
        'scripts/ci/receipts.mjs',
        'download-site',
        '--id',
        '$SITE_ID',
        '--run-id',
        '$GITHUB_RUN_ID',
        '--digest',
        '$SITE_DIGEST',
        '--temp',
        '$RUNNER_TEMP/download',
        '--out',
        '$RUNNER_TEMP/site',
      ),
    ) &&
      has(
        pages.jobs.package,
        node(
          'scripts/verify-release-gates.mjs',
          '--verify-artifact',
          '$RUNNER_TEMP/site',
          '--require-clean',
        ),
      ),
    'Fresh publication must reverify admitted original bytes',
  );
  assert.equal(freshUpload.with.path, '${{ runner.temp }}/site');
  needs(
    pages.jobs.deploy,
    ['lookup', 'verify', 'package'],
    'Deploy must wait for either verified transfer or full CI packaging',
  );
  assert.equal(
    pages.jobs.deploy.if,
    "always() && github.ref == 'refs/heads/main' && ((needs.lookup.result == 'success' && needs.lookup.outputs.matched == 'true') || (needs.verify.result == 'success' && needs.package.result == 'success'))",
    'Deploy must enforce main-only successful proof',
  );
  assert.deepEqual(pages.on.push.branches, ['main']);
  assert(!Object.hasOwn(pages.on, 'pull_request'));
  assert(
    !Object.hasOwn(pages.on.push, 'paths'),
    'Every main change must pass the same promotion gates',
  );
  assert.equal(pages.jobs.deploy.environment.name, 'github-pages');
  assert.equal(pages.jobs.deploy.permissions.pages, 'write');
  assert.equal(pages.jobs.deploy.permissions['id-token'], 'write');
  const deployment = find(
    pages.jobs.deploy,
    (step) => step.uses?.startsWith('actions/deploy-pages@'),
    'Exactly one Pages deployment',
  );
  assert.equal(deployment.with.artifact_name, reuseUpload.with.name);
  assert.equal(deployment.with.artifact_name, freshUpload.with.name);
  assert(
    steps(pages.jobs.deploy).every((step) => !step.run && !step['continue-on-error']),
    'Deploy consumes verified bytes without rebuilding or swallowing failure',
  );
  for (const [id, job] of Object.entries(pages.jobs)) {
    assert(
      !job['continue-on-error'] && steps(job).every((step) => !step['continue-on-error']),
      `${id} promotion cannot swallow failure`,
    );
    assert(
      !commands(job).some(
        (argv) => argv[1] === 'scripts/build-corridor-site.mjs' || argv.includes('bunki:web:build'),
      ),
      'No rebuild between proof and publication',
    );
  }
  for (const name of ['pages-preview.yml', 'bunki-v11.yml']) {
    const legacy = workflow(name);
    assert.deepEqual(legacy.permissions, { contents: 'read' }, `${name} must be read-only`);
    for (const job of Object.values(legacy.jobs)) {
      assert(!job.environment, `${name} must not create a production deployment record`);
      for (const step of steps(job))
        assert(!step.uses?.includes('pages@') && !step.uses?.includes('pages-artifact@'));
    }
  }
  return [
    'YAML parsed without duplicate keys',
    'parallel native SDK and RPC execution retain exact commands and evidence',
    'complete non-fail-fast plan and fresh-runner retry feed always-required admission',
    'one packaged build and immutable artifact identity on every shard',
    'full-only proof with exact-tree producer transfer or full verification fallback',
    'main-only deployment of admitted unchanged bytes',
    'legacy jobs remain read-only',
  ];
}

/** Mutated YAML is parsed by the same workflow validator used for release. */
export async function verifyWorkflowFailures(out, root = ROOT) {
  const { parseDocument, stringify } = await import('yaml');
  const fixtures = join(out, 'workflow-fixtures');
  mkdirSync(fixtures);
  const names = [
    'ci.yml',
    'pages-app.yml',
    'pages-preview.yml',
    'bunki-v11.yml',
    'nightly-verify.yml',
  ];
  const originals = Object.fromEntries(
    names.map((name) => [name, readFileSync(join(root, '.github/workflows', name), 'utf8')]),
  );
  const original = parseDocument(originals['ci.yml'], { uniqueKeys: true }).toJS();
  const apple = (ci) => ci.jobs.native;
  const rpc = (ci) => apple(ci).steps.find((step) => step.id === 'native-rpc');
  const upload = (ci, id = 'native-rpc') =>
    apple(ci).steps.find(
      (step) =>
        step.with?.name === `kairo-${id}-evidence-\${{ github.run_id }}-\${{ github.run_attempt }}`,
    );
  const remove = (ci, predicate) => {
    apple(ci).steps = apple(ci).steps.filter((step) => !predicate(step));
  };
  const cases = [
    [
      'missing-rpc-step',
      (ci) => remove(ci, (step) => step.id === 'native-rpc'),
      /Exactly one required native-rpc/,
    ],
    [
      'duplicate-rpc-step',
      (ci) => apple(ci).steps.push(globalThis.structuredClone(rpc(ci))),
      /Exactly one required native-rpc/,
    ],
    [
      'wrong-rpc-command',
      (ci) => {
        rpc(ci).run = 'node packages/persistence/test/replication/native-rpc-session.test.ts';
      },
      /exact native verifier/,
    ],
    [
      'swallowed-rpc-command',
      (ci) => {
        rpc(ci).run += ' || true';
      },
      /exact native verifier/,
    ],
    [
      'conditional-rpc-step',
      (ci) => {
        rpc(ci).if = false;
      },
      /conditionally skip/,
    ],
    [
      'swallowed-rpc-step',
      (ci) => {
        rpc(ci)['continue-on-error'] = true;
      },
      /cannot swallow/,
    ],
    [
      'conditional-native-job',
      (ci) => {
        apple(ci).if = false;
      },
      /native job cannot skip/,
    ],
    [
      'swallowed-native-job',
      (ci) => {
        apple(ci)['continue-on-error'] = true;
      },
      /native job cannot skip/,
    ],
    [
      'linux-native-job',
      (ci) => {
        apple(ci)['runs-on'] = 'ubuntu-latest';
      },
      /macos-26/,
    ],
    [
      'missing-native-dependency',
      (ci) => {
        ci.jobs.required.needs = ci.jobs.required.needs.filter((name) => name !== 'native');
      },
      /publication must wait/,
    ],
    [
      'success-only-required-job',
      (ci) => {
        ci.jobs.required.if = 'success()';
      },
      /must always run/,
    ],
    [
      'reversed-native-order',
      (ci) => {
        const entry = rpc(ci);
        remove(ci, (step) => step === entry);
        apple(ci).steps.unshift(entry);
      },
      /must follow the existing/,
    ],
    [
      'missing-rpc-evidence',
      (ci) => remove(ci, (step) => step === upload(ci)),
      /one retained evidence/,
    ],
    [
      'duplicate-rpc-evidence',
      (ci) => apple(ci).steps.push(globalThis.structuredClone(upload(ci))),
      /one retained evidence/,
    ],
    [
      'wrong-rpc-evidence-path',
      (ci) => {
        upload(ci).with.path = '${{ runner.temp }}/other/';
      },
      /actual verifier output/,
    ],
    [
      'success-only-rpc-evidence',
      (ci) => {
        upload(ci).if = 'success()';
      },
      /failure evidence must be retained/,
    ],
    [
      'shorter-rpc-evidence-retention',
      (ci) => {
        upload(ci).with['retention-days'] = 1;
      },
      /14/,
    ],
    [
      'premature-rpc-evidence',
      (ci) => {
        const entry = upload(ci);
        remove(ci, (step) => step === entry);
        apple(ci).steps.unshift(entry);
      },
      /evidence must follow execution/,
    ],
    [
      'redirected-rpc-repository',
      (ci) => {
        apple(ci).env = { KAIRO_RPC_REPO_ROOT: '/other' };
      },
      /another repository/,
    ],
    [
      'missing-existing-native-step',
      (ci) => remove(ci, (step) => step.id === 'apple-sync'),
      /Exactly one required apple-sync/,
    ],
    [
      'conditional-existing-native-step',
      (ci) => {
        apple(ci).steps.find((step) => step.id === 'apple-sync').if = false;
      },
      /conditionally skip/,
    ],
    [
      'missing-existing-native-evidence',
      (ci) => remove(ci, (step) => step === upload(ci, 'apple-sync')),
      /one retained evidence/,
    ],
  ];
  cases.push(
    [
      'fail-fast-cancels-siblings',
      (ci) => {
        ci.jobs.battery.strategy['fail-fast'] = true;
      },
      /must retain all shards/,
    ],
    [
      'partial-shard-matrix',
      (ci) => {
        ci.jobs.battery.strategy.matrix = { include: [{ shard: 'balanced-01' }] };
      },
      /complete checked-in plan/,
    ],
    [
      'missing-build-dependency',
      (ci) => {
        ci.jobs.required.needs = ci.jobs.required.needs.filter((name) => name !== 'build');
      },
      /publication must wait/,
    ],
    [
      'missing-fast-and-slow-dependency',
      (ci) => {
        ci.jobs.required.needs = ci.jobs.required.needs.filter((name) => name !== 'battery');
      },
      /publication must wait/,
    ],
    [
      'missing-retry-dependency',
      (ci) => {
        ci.jobs.required.needs = ci.jobs.required.needs.filter((name) => name !== 'retry');
      },
      /publication must wait/,
    ],
    [
      'success-only-aggregate',
      (ci) => {
        ci.jobs.required.if = 'success()';
      },
      /must always run/,
    ],
    [
      'swallowed-aggregate',
      (ci) => {
        ci.jobs.required.steps.find((step) => step.id === 'aggregate')['continue-on-error'] = true;
      },
      /Aggregate cannot/,
    ],
    [
      'docs-proof-promotion',
      (ci) => {
        ci.jobs.required.steps.find((step) => step.with?.name?.startsWith('bunki-proof')).if =
          'success()';
      },
      /Docs receipt/,
    ],
    [
      'wrong-artifact-id',
      (ci) => {
        ci.jobs.battery.steps.find((step) => step.env?.SITE_ID).env.SITE_ID = '123';
      },
      /admitted build artifact ID/,
    ],
    [
      'wrong-archive-digest',
      (ci) => {
        ci.jobs.retry.steps.find((step) => step.env?.SITE_DIGEST).env.SITE_DIGEST = 'sha256:wrong';
      },
      /admitted archive digest/,
    ],
    [
      'stale-job-attempt',
      (ci) => {
        const step = ci.jobs.required.steps.find((step) => step.run?.includes('gh api'));
        step.run = step.run.replace('/attempts/$GITHUB_RUN_ATTEMPT', '');
      },
      /exact attempt/,
    ],
    [
      'swallowed-second-failure',
      (ci) => {
        ci.jobs.retry.steps.find((step) => step.id === 'gates')['continue-on-error'] = true;
      },
      /Only first gate/,
    ],
    [
      'missing-smoke',
      (ci) => {
        ci.jobs.build.steps = ci.jobs.build.steps.filter(
          (step) => step.run !== 'bash scripts/ci/smoke.sh',
        );
      },
      /packaged smoke/,
    ],
    [
      'missing-byte-recheck',
      (ci) => {
        const step = ci.jobs.build.steps.find(
          (step) => step.name === 'Seal the exact packaged bytes',
        );
        step.run = step.run
          .split('\n')
          .filter((line) => !line.includes('--verify-artifact'))
          .join('\n');
      },
      /before and after/,
    ],
    [
      'swallowed-download',
      (ci) => {
        ci.jobs.battery.steps.find((step) => step.env?.SITE_ID)['continue-on-error'] = true;
      },
      /Only first gate/,
    ],
  );
  cases.push(
    [
      'conditional-aggregate-admission',
      (ci) => {
        ci.jobs.required.steps.find((step) => step.id === 'aggregate').if = false;
      },
      /only after successful setup/,
    ],
    [
      'partial-receipt-download',
      (ci) => {
        ci.jobs.required.steps.find((step) => step.id === 'preflight').run =
          'node scripts/ci/preflight.mjs fast-signal';
      },
      /Wrong preflight phase/,
    ],
    [
      'late-preflight',
      (ci) => {
        const steps = ci.jobs.retry.steps;
        steps.splice(2, 0, ...steps.splice(1, 1));
      },
      /preflight must precede setup/,
    ],
    [
      'always-upload-evidence',
      (ci) => {
        ci.jobs.fast.steps.at(-1).if = 'always()';
      },
      /Evidence requires successful preflight/,
    ],
    [
      'always-setup-after-preflight',
      (ci) => {
        ci.jobs.battery.steps.find((step) => step.uses === './.github/actions/ci-setup').if =
          'always()';
      },
      /setup and downloads require successful preflight/,
    ],
    [
      'always-publish-proof',
      (ci) => {
        ci.jobs.required.steps.find((step) => step.with?.name?.startsWith('bunki-proof')).if =
          'always()';
      },
      /Docs receipt/,
    ],
    [
      'always-publish-receipt-via-summary',
      (ci) => {
        ci.jobs.required.steps.at(-1).with.path = '${{ runner.temp }}/proof/';
      },
      /Diagnostics cannot publish a receipt/,
    ],
    [
      'retagged-producer-attempt',
      (ci) => {
        ci.jobs.plan.outputs['run-attempt'] = '${{ github.run_attempt }}';
      },
      /must export run-attempt from producer/,
    ],
    [
      'substituted-build-metadata-id',
      (ci) => {
        ci.jobs.build.outputs['artifact-id'] = ci.jobs.build.outputs['site-id'];
      },
      /must export artifact-id from upload/,
    ],
    [
      'conditional-packaged-smoke',
      (ci) => {
        ci.jobs.build.steps.find((step) => step.run === 'bash scripts/ci/smoke.sh').if = false;
      },
      /cannot conditionally skip/,
    ],
    [
      'conditional-shard-execution',
      (ci) => {
        ci.jobs.battery.steps.find((step) => step.id === 'gates').if = false;
      },
      /cannot conditionally skip/,
    ],
  );
  for (const id of attemptConsumers)
    cases.push([
      `missing-${id}-preflight`,
      (ci) => {
        ci.jobs[id].steps = ci.jobs[id].steps.filter((step) => step.id !== 'preflight');
      },
      /Missing .* preflight/,
    ]);
  cases.push(
    [
      'fast-waits-for-slow',
      (ci) => {
        ci.jobs.fast.needs.push('battery');
      },
      /without slow or native dependencies/,
    ],
    [
      'fast-signal-waits-for-native',
      (ci) => {
        ci.jobs['fast-signal'].needs.push('native');
      },
      /cannot wait for slow or native/,
    ],
    [
      'fast-retry-plan-waits-for-slow',
      (ci) => {
        ci.jobs['fast-retry-plan'].needs.push('battery');
      },
      /must not wait for the other phase/,
    ],
    [
      'partial-fast-matrix',
      (ci) => {
        ci.jobs.fast.strategy.matrix = '${{ fromJSON(needs.plan.outputs.matrix) }}';
      },
      /complete checked-in plan/,
    ],
    [
      'fast-fail-fast',
      (ci) => {
        ci.jobs.fast.strategy['fail-fast'] = true;
      },
      /must retain all shards/,
    ],
    [
      'conditional-fast-scope',
      (ci) => {
        ci.jobs.fast.if = false;
      },
      /cannot skip on any selected scope/,
    ],
    [
      'success-only-fast-signal',
      (ci) => {
        ci.jobs['fast-signal'].if = 'success()';
      },
      /must always report/,
    ],
    [
      'partial-fast-publishes-proof',
      (ci) => {
        ci.jobs['fast-signal'].steps.push({
          uses: 'actions/upload-artifact@v4',
          with: { name: 'bunki-proof-counterfeit' },
        });
      },
      /partial fast signal cannot/,
    ],
    [
      'fast-admission-claims-all',
      (ci) => {
        const step = ci.jobs['fast-signal'].steps.find((step) => step.id === 'aggregate');
        step.run = step.run.replace('--phase fast', '--phase all');
      },
      /complete fast phase/,
    ],
    [
      'missing-decisive-fast-dependency',
      (ci) => {
        ci.jobs.required.needs = ci.jobs.required.needs.filter((name) => name !== 'fast-signal');
      },
      /publication must wait/,
    ],
    [
      'retry-crosses-phase',
      (ci) => {
        const step = ci.jobs['fast-retry-plan'].steps.find((step) => step.id === 'retry');
        step.run = step.run.replace('--phase fast', '--phase battery');
      },
      /exactly its phase/,
    ],
    [
      'final-omits-fast-retry-plan',
      (ci) => {
        const step = ci.jobs.required.steps.find((step) => step.id === 'aggregate');
        step.run = step.run.replace('--fast-retry-plan', '--omitted-fast-plan');
      },
      /complete planned evidence/,
    ],
  );
  cases.push(
    [
      'commented-shard-command',
      (ci) => {
        const step = ci.jobs.fast.steps.find((step) => step.id === 'gates');
        step.run = '# ' + step.run;
      },
      /canonical artifact-bound gates/,
    ],
    [
      'wrong-shard-site-argument',
      (ci) => {
        const step = ci.jobs.battery.steps.find((step) => step.id === 'gates');
        step.run = step.run.replace('"$RUNNER_TEMP/site"', '"$RUNNER_TEMP/wrong-site"');
      },
      /canonical artifact-bound gates/,
    ],
    [
      'heredoc-is-not-shard-execution',
      (ci) => {
        const step = ci.jobs.fast.steps.find((step) => step.id === 'gates');
        step.run = "cat <<'DEAD'\n" + step.run + '\nDEAD';
      },
      /canonical artifact-bound gates/,
    ],
    [
      'conditional-shell-shard-command',
      (ci) => {
        const step = ci.jobs.fast.steps.find((step) => step.id === 'gates');
        step.run = 'if false; then ' + step.run + '; fi';
      },
      /direct executable command/,
    ],
    [
      'commented-build-command',
      (ci) => {
        const step = ci.jobs.build.steps.find(
          (step) => step.name === 'Build once and verify source identity',
        );
        step.run = step.run.replace(
          'node scripts/build-corridor-site.mjs',
          '# node scripts/build-corridor-site.mjs',
        );
      },
      /built exactly once/,
    ],
    [
      'wrong-builder-output-argument',
      (ci) => {
        const step = ci.jobs.build.steps.find(
          (step) => step.name === 'Build once and verify source identity',
        );
        step.run = step.run.replace('--out "$KAIRO_SITE_DIR"', '--out wrong-site');
      },
      /built exactly once/,
    ],
    [
      'commented-smoke-command',
      (ci) => {
        ci.jobs.build.steps.find((step) => step.run === 'bash scripts/ci/smoke.sh').run =
          '# bash scripts/ci/smoke.sh';
      },
      /packaged smoke obligation/,
    ],
    [
      'swallowed-smoke-shell-failure',
      (ci) => {
        ci.jobs.build.steps.find((step) => step.run === 'bash scripts/ci/smoke.sh').run +=
          ' || true';
      },
      /cannot swallow shell failure/,
    ],
    [
      'commented-retry-command',
      (ci) => {
        const step = ci.jobs['fast-retry-plan'].steps.find((step) => step.id === 'retry');
        step.run = '# ' + step.run;
      },
      /exactly its phase/,
    ],
    [
      'wrong-retry-plan-argument',
      (ci) => {
        const step = ci.jobs['fast-retry-plan'].steps.find((step) => step.id === 'retry');
        step.run = step.run.replace('"$RUNNER_TEMP/inputs/plan.json"', 'wrong-plan.json');
      },
      /exactly its phase/,
    ],
    [
      'commented-aggregate-command',
      (ci) => {
        const step = ci.jobs.required.steps.find((step) => step.id === 'aggregate');
        step.run = step.run
          .split('\n')
          .map((line) => (line.includes('node scripts/ci/battery.mjs') ? '# ' + line : line))
          .join('\n');
      },
      /complete planned evidence/,
    ],
    [
      'wrong-aggregate-jobs-argument',
      (ci) => {
        const step = ci.jobs.required.steps.find((step) => step.id === 'aggregate');
        step.run = step.run.replaceAll('--jobs "$RUNNER_TEMP/jobs.json"', '--jobs wrong-jobs.json');
      },
      /complete planned evidence/,
    ],
    [
      'dead-synthetic-attempt-env',
      (ci) => {
        ci.jobs.fast.env.KAIRO_CI_GATE_ATTEMPT = 1;
      },
      /dead synthetic attempt/,
    ],
    [
      'dead-fast-e2e-export',
      (ci) => {
        ci.jobs.fast.steps.push({
          uses: 'actions/upload-artifact@v4',
          with: { name: 'bunki-e2e-dead' },
        });
      },
      /unreachable E2E export/,
    ],
  );
  cases.push([
    'single-quoted-variable-is-not-expanded',
    (ci) => {
      const step = ci.jobs.fast.steps.find((step) => step.id === 'gates');
      step.run = step.run.replace('"$RUNNER_TEMP/site"', "'$RUNNER_TEMP/site'");
    },
    /canonical artifact-bound gates/,
  ]);
  const results = [];
  const check = async (name, contents, expected) => {
    const fixture = join(fixtures, name);
    const directory = join(fixture, '.github/workflows');
    mkdirSync(directory, { recursive: true });
    for (const file of names)
      writeFileSync(
        join(directory, file),
        typeof contents === 'string'
          ? file === 'ci.yml'
            ? contents
            : originals[file]
          : contents[file] || originals[file],
      );
    if (!expected) {
      const checks = await verifyWorkflows(fixture);
      results.push({ name, status: 'accepted', checks });
      return;
    }
    let rejection;
    try {
      await verifyWorkflows(fixture);
    } catch (error) {
      rejection = error;
    }
    assert(rejection, `${name} must reject`);
    assert.match(rejection.message, expected, `${name} must reject for the intended contract`);
    results.push({ name, status: 'rejected', diagnostic: rejection.message });
  };
  await check('complete-native-ci-chain', originals['ci.yml']);
  const normalized = globalThis.structuredClone(original);
  normalized.jobs.build.steps.find((step) => step.run === 'bash scripts/ci/smoke.sh').run =
    '# Command documentation is not execution.\nbash   "scripts/ci/smoke.sh" # retained obligation';
  await check('normalized-quoting-and-comments', stringify(normalized));

  for (const [name, mutate, expected] of cases) {
    const ci = globalThis.structuredClone(original);
    mutate(ci);
    await check(name, stringify(ci), expected);
  }
  const pageCases = [
    [
      'commented-producer-transfer',
      (pages) => {
        const step = pages.jobs.lookup.steps.find((step) => step.id === 'transfer');
        step.run = '# ' + step.run;
      },
      /exact-tree transfer/,
    ],
    [
      'wrong-transfer-argument',
      (pages) => {
        const step = pages.jobs.lookup.steps.find((step) => step.id === 'transfer');
        step.run = step.run.replace('"$RUNNER_TEMP/reuse/transfer.json"', 'wrong-transfer.json');
      },
      /exact-tree transfer/,
    ],
    [
      'main-pages-concurrency-changed',
      (pages) => {
        pages.concurrency.group = 'kairo-pages-renamed';
      },
      /main concurrency must stay/,
    ],
    [
      'test-pages-concurrency-collides',
      (pages) => {
        pages.concurrency.group = 'kairo-pages';
      },
      /test refs remain isolated/,
    ],
    [
      'pages-cancels-live-publisher',
      (pages) => {
        pages.concurrency['cancel-in-progress'] = true;
      },
      /never cancel a live publisher/,
    ],
    [
      'unrestricted-deploy',
      (pages) => {
        pages.jobs.deploy.if = 'always()';
      },
      /main-only successful proof/,
    ],
    [
      'reuse-without-transfer',
      (pages) => {
        pages.jobs.lookup.steps = pages.jobs.lookup.steps.filter((step) => step.id !== 'transfer');
      },
      /exact-tree transfer/,
    ],
    [
      'wrong-producer-checkout',
      (pages) => {
        pages.jobs.lookup.steps.find(
          (step) => step.name === 'Check out the independently admitted original producer',
        ).with.ref = 'main';
      },
      /original producer source/,
    ],
    [
      'wrong-reused-site',
      (pages) => {
        pages.jobs.lookup.steps.find((step) =>
          step.uses?.startsWith('actions/upload-pages-artifact'),
        ).with.path = 'prototypes/corridor';
      },
      /exact admitted site/,
    ],
    [
      'pages-upload-before-transfer-evidence',
      (pages) => {
        const upload = pages.jobs.lookup.steps.findIndex((step) =>
          step.uses?.startsWith('actions/upload-pages-artifact'),
        );
        const [packaged] = pages.jobs.lookup.steps.splice(upload, 1);
        pages.jobs.lookup.steps.splice(upload - 1, 0, packaged);
      },
      /final lookup step/,
    ],
    [
      'swallowed-promotion',
      (pages) => {
        pages.jobs.deploy.steps[0]['continue-on-error'] = true;
      },
      /without rebuilding or swallowing/,
    ],
    [
      'rebuild-before-deploy',
      (pages) => {
        pages.jobs.package.steps.unshift({
          run: 'node scripts/build-corridor-site.mjs --out site',
        });
      },
      /No rebuild/,
    ],
    [
      'proof-miss-bypasses-full',
      (pages) => {
        pages.jobs.verify.if = "needs.lookup.outputs.matched == 'true'";
      },
      /requires full CI/,
    ],
    [
      'missing-fresh-package-dependency',
      (pages) => {
        pages.jobs.deploy.needs = ['lookup', 'verify'];
      },
      /verified transfer or full CI packaging/,
    ],
  ];
  for (const [name, mutate, expected] of pageCases) {
    const pages = parseDocument(originals['pages-app.yml'], { uniqueKeys: true }).toJS();
    mutate(pages);
    await check(name, { 'pages-app.yml': stringify(pages) }, expected);
  }
  await check('duplicate-yaml-key', originals['ci.yml'] + '\njobs: {}\n', /without duplicate keys/);
  writeJson(join(out, 'workflow-controls.json'), {
    schemaVersion: 1,
    scope: 'parsed CI contracts; no GitHub jobs or synthetic native success receipts are executed',
    results,
  });
  return [
    'workflow admission preserves all native controls and rejects incomplete DAGs, partial matrices, skipped assertions, unverified artifact transfer and weakened promotion',
  ];
}

function verifyTeachingReports(out) {
  const directory = join(out, 'teaching-report-controls');
  mkdirSync(directory);
  const artifactSha256 = 'a'.repeat(64),
    sourceSha256 = 'b'.repeat(64);
  const controls = [];
  for (const type of ['teaching-context', 'ai-adaptation']) {
    const browser = type === 'ai-adaptation';
    const fixture = {
      suite: browser ? 'actual-request-teaching-context' : 'actual-teaching-context-exports',
      pass: true,
      artifactSha256,
      verifierSha256: sourceSha256,
      results: (browser ? AI_ADAPTATION_CASES : TEACHING_CONTEXT_CASES).map((name) => ({
        name,
        pass: true,
      })),
      ...(browser
        ? {
            selectedCase: 'all',
            timedOut: false,
            externalRequests: [],
            routeErrors: [],
            browserErrors: [],
            expectedAbortErrors: [],
            handles: {
              browserContextsCreated: 1,
              browserContextsClosed: 1,
              browserClosed: true,
              serverClosed: true,
            },
            checks: [
              { name: 'all six teaching request surfaces were actually observed', pass: true },
            ],
          }
        : { browsers: 0, providerRequests: 0 }),
    };
    const path = join(directory, `${type}.json`);
    const report = { path, type, artifactSha256, sourceSha256 };
    writeJson(path, fixture);
    requireCompleteReport(report);
    const cases = [
      ['missing-case', { results: fixture.results.slice(1) }],
      ['duplicate-case', { results: [...fixture.results.slice(1), fixture.results[1]] }],
      [
        'failed-case',
        { results: fixture.results.map((row, index) => (index ? row : { ...row, pass: false })) },
      ],
      ['wrong-artifact', { artifactSha256: 'c'.repeat(64) }],
      ['wrong-verifier', { verifierSha256: 'c'.repeat(64) }],
      ['failed', { pass: false }],
      ...(browser
        ? [
            ['subset', { selectedCase: 'privacy' }],
            ['timed-out', { timedOut: true }],
            ['external-request', { externalRequests: ['unexpected'] }],
            ['route-error', { routeErrors: ['unexpected'] }],
            ['browser-error', { browserErrors: ['unexpected'] }],
            ['open-context', { handles: { ...fixture.handles, browserContextsClosed: 0 } }],
            ['open-server', { handles: { ...fixture.handles, serverClosed: false } }],
            ['missing-surface-coverage', { checks: [] }],
          ]
        : [
            ['provider-request', { providerRequests: 1 }],
            ['unexpected-browser', { browsers: 1 }],
          ]),
    ];
    for (const [name, changed] of cases) {
      writeJson(path, { ...fixture, ...changed });
      assert.throws(() => requireCompleteReport(report), undefined, `${type}: ${name}`);
      controls.push({ type, name, rejected: true });
    }
    writeJson(path, fixture);
    assert.throws(() => requireCompleteReport({ ...report, artifactSha256: null }));
    assert.throws(() => requireCompleteReport({ ...report, sourceSha256: null }));
  }
  writeJson(join(directory, 'controls.json'), controls);
  return [
    'teaching receipts require pinned artifacts and verifiers, complete named coverage and closed browser resources',
  ];
}

function verifySearchReports(out) {
  const directory = join(out, 'search-report-controls');
  mkdirSync(directory);
  const artifactSha256 = 'a'.repeat(64),
    sourceSha256 = 'b'.repeat(64),
    controls = [];
  for (const type of ['search-fallback-core', 'search-fallback-ui']) {
    const browser = type === 'search-fallback-ui';
    const fixture = {
      suite: browser ? 'actual-ui-search-fallback' : 'actual-source-search-fallback',
      pass: true,
      artifactSha256,
      verifierSha256: sourceSha256,
      checks: (browser ? SEARCH_UI_CHECKS : SEARCH_FALLBACK_CASES).map((name) => ({
        name,
        pass: true,
      })),
      ...(browser
        ? {
            results: SEARCH_UI_CASES.map((name) => ({ name, pass: true })),
            selectedCase: 'all',
            timedOut: false,
            externalRequests: [],
            routeErrors: [],
            errors: [],
            expectedFaultErrors: [],
            origin: 'http://127.0.0.1:43187',
            handles: {
              contextsCreated: 1,
              contextsClosed: 1,
              browserClosed: true,
              serverClosed: true,
            },
          }
        : { baseline: null }),
    };
    const path = join(directory, `${type}.json`),
      report = { path, type, artifactSha256, sourceSha256 };
    writeJson(path, fixture);
    requireCompleteReport(report);
    const cases = [
      ['missing-check', { checks: fixture.checks.slice(1) }],
      ['duplicate-check', { checks: [...fixture.checks.slice(1), fixture.checks[1]] }],
      [
        'failed-check',
        { checks: fixture.checks.map((row, i) => (i ? row : { ...row, pass: false })) },
      ],
      ['wrong-artifact', { artifactSha256: 'c'.repeat(64) }],
      ['wrong-verifier', { verifierSha256: 'c'.repeat(64) }],
      ['failed', { pass: false }],
      ...(browser
        ? [
            ['subset', { selectedCase: 'pending' }],
            ['missing-case', { results: fixture.results.slice(1) }],
            ['duplicate-case', { results: [...fixture.results.slice(1), fixture.results[1]] }],
            [
              'failed-case',
              { results: fixture.results.map((row, i) => (i ? row : { ...row, pass: false })) },
            ],
            ['timed-out', { timedOut: true }],
            ['external-request', { externalRequests: ['unexpected'] }],
            ['route-error', { routeErrors: ['unexpected'] }],
            ['browser-error', { errors: ['unexpected'] }],
            [
              'self-declared-page-error',
              { errors: [{ type: 'pageerror' }], expectedFaultErrors: [{ type: 'pageerror' }] },
            ],
            ...['contextsCreated', 'contextsClosed', 'browserClosed', 'serverClosed'].map((key) => [
              key,
              { handles: { ...fixture.handles, [key]: key === 'contextsCreated' ? 2 : 0 } },
            ]),
          ]
        : [['historical-substitution', { baseline: { artifactSha256: 'c'.repeat(64) } }]]),
    ];
    for (const [name, changed] of cases) {
      writeJson(path, { ...fixture, ...changed });
      assert.throws(() => requireCompleteReport(report), undefined, `${type}: ${name}`);
      controls.push({ type, name, rejected: true });
    }
    writeJson(path, fixture);
    assert.throws(() => requireCompleteReport({ ...report, artifactSha256: null }));
    assert.throws(() => requireCompleteReport({ ...report, sourceSha256: null }));
    if (browser) {
      const error = {
        type: 'console',
        case: 'missing',
        location: { url: fixture.origin + '/data/share_alike/dict-v2/index.json' },
        error: 'Failed to load resource: 503',
      };
      writeJson(path, { ...fixture, errors: [error], expectedFaultErrors: [error] });
      requireCompleteReport(report);
      const wrong = { ...error, location: { url: fixture.origin + '/corridor.js' } };
      writeJson(path, { ...fixture, errors: [wrong], expectedFaultErrors: [wrong] });
      assert.throws(() => requireCompleteReport(report));
      controls.push({ type, name: 'wrong-fault-endpoint', rejected: true });
    }
  }
  writeJson(join(directory, 'controls.json'), controls);
  return [
    'search receipts require current artifact/verifier pins, complete named coverage, scoped faults and closed resources',
  ];
}

export function verifyStandaloneJourneyReports(out) {
  const directory = join(out, 'standalone-journey-report-controls');
  mkdirSync(directory);
  const path = join(directory, 'results.json'),
    output = join(directory, 'corridor-standalone.html');
  const artifactSha256 = 'a'.repeat(64),
    sourceSha256 = 'b'.repeat(64),
    builderSha256 = 'c'.repeat(64);
  const sourceAssetSha256 = 'd'.repeat(64);
  const siteDir = join(directory, 'pinned-site');
  const recordBytes = Buffer.from('export const record = "receiver fixture only";');
  const inkBytes = Buffer.from('export const ink = "receiver fixture only";');
  const bytes = Buffer.from(`<!doctype html><title>Receipt validation fixture only</title>
<script type="application/octet-stream" id="standalone-record-module">${recordBytes.toString('base64')}</script>
<script type="module">
window.__KAIRO_INK_URL__ = standaloneModuleUrl("${inkBytes.toString('base64')}");
</script>`);
  writeFileSync(output, bytes);
  const fixture = {
    schemaVersion: 1,
    pass: true,
    status: 'passed',
    site: siteDir,
    expectedArtifactSha256: artifactSha256,
    artifactSha256,
    sourceAssetSha256,
    verifier: { sha256: sourceSha256 },
    finalVerifierSha256: sourceSha256,
    builder: { sha256: builderSha256 },
    finalBuilderSha256: builderSha256,
    expectedStations: STANDALONE_JOURNEY_STATIONS,
    passed: STANDALONE_JOURNEY_STATIONS,
    failures: [],
    skipped: [],
    startupErrors: [],
    cleanupErrors: [],
    stationErrors: [],
    identityErrors: [],
    pageErrors: [],
    blockedRequests: [],
    timedOut: false,
    audioOutput: { mode: 'test-silenced' },
    browser: { engine: 'chromium', version: 'fixture-only', executablePath: process.execPath },
    handles: {
      processId: 1,
      browserCreated: true,
      contextsCreated: 1,
      contextCloseAttempted: true,
      contextClosed: true,
      browserCloseAttempted: true,
      browserClosed: true,
      finalBrowserConnected: false,
      finalContextCount: 0,
      finalPageClosed: true,
    },
    recoveredRecordSha256: 'e'.repeat(64),
    standalone: {
      status: 'passed',
      site: siteDir,
      artifactSha256,
      output,
      builderSha256,
      standaloneSha256: createHash('sha256').update(bytes).digest('hex'),
      selfContainedController: true,
      recordModuleTransport: 'blob',
      inlinedModuleTransport: 'blob',
      driftSharesRecordRuntime: true,
      inlinedRecordModules: STANDALONE_RECORD_MODULES,
      recordRuntimeSha256: createHash('sha256').update(recordBytes).digest('hex'),
      inkModuleSha256: createHash('sha256').update(inkBytes).digest('hex'),
    },
  };
  const report = {
    path,
    type: 'standalone-journey',
    artifactSha256,
    sourceAssetSha256,
    sourceSha256,
    builderSha256,
    siteDir,
  };
  const save = (value) => {
    writeJson(path, value);
    writeJson(`${output}.build.json`, value.standalone);
  };
  save(fixture);
  requireCompleteReport(report);
  const controls = [];
  const mutations = [
    [
      'missing-station',
      (v) => {
        v.passed.pop();
      },
    ],
    [
      'duplicate-station',
      (v) => {
        v.passed[0] = v.passed[1];
      },
    ],
    [
      'reordered-stations',
      (v) => {
        v.passed.reverse();
      },
    ],
    [
      'self-declared-subset',
      (v) => {
        v.passed.pop();
        v.expectedStations.pop();
      },
    ],
    [
      'wrong-schema',
      (v) => {
        v.schemaVersion = 2;
      },
    ],
    [
      'false-pass',
      (v) => {
        v.pass = false;
      },
    ],
    [
      'failed-status',
      (v) => {
        v.status = 'failed';
      },
    ],
    [
      'wrong-artifact',
      (v) => {
        v.artifactSha256 = 'f'.repeat(64);
      },
    ],
    [
      'wrong-expected-artifact',
      (v) => {
        v.expectedArtifactSha256 = 'f'.repeat(64);
      },
    ],
    [
      'missing-source-asset',
      (v) => {
        delete v.sourceAssetSha256;
      },
    ],
    [
      'wrong-source-asset',
      (v) => {
        v.sourceAssetSha256 = 'f'.repeat(64);
      },
    ],
    [
      'wrong-verifier',
      (v) => {
        v.verifier.sha256 = 'f'.repeat(64);
      },
    ],
    [
      'changed-final-verifier',
      (v) => {
        v.finalVerifierSha256 = 'f'.repeat(64);
      },
    ],
    [
      'wrong-builder',
      (v) => {
        v.builder.sha256 = 'f'.repeat(64);
      },
    ],
    [
      'changed-final-builder',
      (v) => {
        v.finalBuilderSha256 = 'f'.repeat(64);
      },
    ],
    [
      'wrong-site',
      (v) => {
        v.site += '-other';
      },
    ],
    [
      'timed-out',
      (v) => {
        v.timedOut = true;
      },
    ],
    [
      'audible',
      (v) => {
        v.audioOutput.mode = 'unmuted';
      },
    ],
    [
      'wrong-engine',
      (v) => {
        v.browser.engine = 'webkit';
      },
    ],
    [
      'missing-browser-version',
      (v) => {
        v.browser.version = '';
      },
    ],
    [
      'missing-browser-executable',
      (v) => {
        v.browser.executablePath = '';
      },
    ],
    [
      'missing-recovered-record',
      (v) => {
        delete v.recoveredRecordSha256;
      },
    ],
    [
      'invalid-process',
      (v) => {
        v.handles.processId = 0;
      },
    ],
    [
      'extra-context',
      (v) => {
        v.handles.contextsCreated = 2;
      },
    ],
    [
      'connected-browser',
      (v) => {
        v.handles.finalBrowserConnected = true;
      },
    ],
    [
      'remaining-context',
      (v) => {
        v.handles.finalContextCount = 1;
      },
    ],
    ...[
      'browserCreated',
      'contextCloseAttempted',
      'contextClosed',
      'browserCloseAttempted',
      'browserClosed',
      'finalPageClosed',
    ].map((key) => [
      key,
      (v) => {
        v.handles[key] = false;
      },
    ]),
    ...[
      'failures',
      'skipped',
      'startupErrors',
      'cleanupErrors',
      'stationErrors',
      'identityErrors',
      'pageErrors',
      'blockedRequests',
    ].map((key) => [
      key,
      (v) => {
        v[key] = ['unexpected'];
      },
    ]),
    [
      'failed-build',
      (v) => {
        v.standalone.status = 'failed';
      },
    ],
    [
      'wrong-build-artifact',
      (v) => {
        v.standalone.artifactSha256 = 'f'.repeat(64);
      },
    ],
    [
      'wrong-build-source',
      (v) => {
        v.standalone.builderSha256 = 'f'.repeat(64);
      },
    ],
    [
      'wrong-build-site',
      (v) => {
        v.standalone.site += '-other';
      },
    ],
    [
      'foreign-output',
      (v) => {
        v.standalone.output += '-other';
      },
    ],
    [
      'old-six-record-modules',
      (v) => {
        v.standalone.inlinedRecordModules = v.standalone.inlinedRecordModules.slice(0, 6);
      },
    ],
    [
      'old-nine-record-modules',
      (v) => {
        v.standalone.inlinedRecordModules.splice(6, 2);
      },
    ],
    [
      'reordered-record-modules',
      (v) => {
        v.standalone.inlinedRecordModules.reverse();
      },
    ],
    [
      'unknown-extra-record-module',
      (v) => {
        v.standalone.inlinedRecordModules.push('./unknown-record-module.mjs');
      },
    ],
    [
      'missing-record-module',
      (v) => {
        v.standalone.inlinedRecordModules.pop();
      },
    ],
    [
      'duplicate-record-module',
      (v) => {
        v.standalone.inlinedRecordModules[0] = v.standalone.inlinedRecordModules[1];
      },
    ],
    [
      'missing-record-runtime',
      (v) => {
        delete v.standalone.recordRuntimeSha256;
      },
    ],
    [
      'wrong-record-runtime',
      (v) => {
        v.standalone.recordRuntimeSha256 = '0'.repeat(64);
      },
    ],
    [
      'missing-ink',
      (v) => {
        delete v.standalone.inkModuleSha256;
      },
    ],
    [
      'wrong-ink',
      (v) => {
        v.standalone.inkModuleSha256 = '0'.repeat(64);
      },
    ],
    [
      'separate-record-runtime',
      (v) => {
        v.standalone.driftSharesRecordRuntime = false;
      },
    ],
    [
      'external-controller',
      (v) => {
        v.standalone.selfContainedController = false;
      },
    ],
    [
      'wrong-record-transport',
      (v) => {
        v.standalone.recordModuleTransport = 'data';
      },
    ],
    [
      'wrong-module-transport',
      (v) => {
        v.standalone.inlinedModuleTransport = 'data';
      },
    ],
    [
      'wrong-standalone-digest',
      (v) => {
        v.standalone.standaloneSha256 = 'f'.repeat(64);
      },
    ],
  ];
  for (const [name, mutate] of mutations) {
    const value = JSON.parse(JSON.stringify(fixture));
    mutate(value);
    save(value);
    assert.throws(() => requireCompleteReport(report), undefined, name);
    controls.push({ name, rejected: true });
  }
  save(fixture);
  for (const key of [
    'artifactSha256',
    'sourceAssetSha256',
    'sourceSha256',
    'builderSha256',
    'siteDir',
  ]) {
    assert.throws(() => requireCompleteReport({ ...report, [key]: null }), undefined, key);
    controls.push({ name: `missing-independent-${key}`, rejected: true });
  }
  writeJson(`${output}.build.json`, { ...fixture.standalone, unexpected: true });
  assert.throws(() => requireCompleteReport(report));
  controls.push({ name: 'build-receipt-disagreement', rejected: true });
  save(fixture);
  writeFileSync(output, Buffer.concat([bytes, Buffer.from('changed')]));
  assert.throws(() => requireCompleteReport(report));
  controls.push({ name: 'changed-output-bytes', rejected: true });
  // Refresh the outer digest and both receipts so these controls reach the
  // embedded-payload defenses, rather than failing only the whole-file hash.
  for (const [name, changed] of [
    [
      'missing-record-payload',
      bytes.toString().replace('id="standalone-record-module"', 'id="other"'),
    ],
    [
      'duplicate-record-payload',
      bytes.toString() +
        `\n<script type="application/octet-stream" id="standalone-record-module">${recordBytes.toString('base64')}</script>`,
    ],
    [
      'wrong-record-payload',
      bytes
        .toString()
        .replace(
          recordBytes.toString('base64'),
          Buffer.from('different record').toString('base64'),
        ),
    ],
    ['missing-ink-payload', bytes.toString().replace('__KAIRO_INK_URL__', '__OTHER_URL__')],
    [
      'duplicate-ink-payload',
      bytes.toString() +
        `\nwindow.__KAIRO_INK_URL__ = standaloneModuleUrl("${inkBytes.toString('base64')}");`,
    ],
    [
      'wrong-ink-payload',
      bytes
        .toString()
        .replace(inkBytes.toString('base64'), Buffer.from('different ink').toString('base64')),
    ],
  ]) {
    const value = JSON.parse(JSON.stringify(fixture));
    value.standalone.standaloneSha256 = createHash('sha256').update(changed).digest('hex');
    save(value);
    writeFileSync(output, changed);
    assert.throws(() => requireCompleteReport(report), undefined, name);
    controls.push({ name, rejected: true });
  }
  save(fixture);
  writeFileSync(output, bytes);
  for (const file of [path, output, `${output}.build.json`]) {
    const target = `${file}.saved`;
    renameSync(file, target);
    assert.throws(() => requireCompleteReport(report));
    symlinkSync(target, file);
    assert.throws(() => requireCompleteReport(report));
    unlinkSync(file);
    renameSync(target, file);
    controls.push({ name: `missing-or-symlink-${relative(directory, file)}`, rejected: true });
  }
  requireCompleteReport(report);
  const gate = batteryGates(out, { KAIRO_VERIFIED_ARTIFACT_SHA256: artifactSha256 }).find(
    (entry) => entry.name === 'standalone-journey',
  );
  assert.deepEqual(gate.args, [
    'prototypes/corridor/tools/verify-journey.mjs',
    '--evidence-out',
    join(out, 'standalone-journey'),
  ]);
  assert.equal(gate.report.artifactSha256, artifactSha256);
  assert.equal(
    gate.report.siteDir,
    null,
    'No artifact directory may be inferred when it was not supplied',
  );
  assert.equal(
    gate.report.sourceAssetSha256,
    null,
    'No source asset identity may be inferred without a site',
  );
  for (const [key, file] of [
    ['sourceSha256', 'verify-journey'],
    ['builderSha256', 'build-standalone'],
  ])
    assert.equal(
      gate.report[key],
      createHash('sha256')
        .update(readFileSync(join(ROOT, `prototypes/corridor/tools/${file}.mjs`)))
        .digest('hex'),
    );
  writeJson(join(directory, 'controls.json'), {
    scope: 'Receipt receiver controls only; no browser journey executed',
    controls,
  });
  return [
    'standalone journey requires all twelve stations, pinned build/verifier identities, exact local output and closed silent browser handles',
  ];
}

export async function runCli(
  argv,
  { runGatesImpl = runGates, verifyArtifactImpl = verifyArtifact } = {},
) {
  const args = argv;
  if (args[0] === '--verify-artifact') {
    assert(
      args.length === 2 || (args.length === 3 && args[2] === '--require-clean'),
      'Usage: --verify-artifact <site> [--require-clean]',
    );
    console.log(
      JSON.stringify(await verifyArtifactImpl(args[1], args[2] === '--require-clean'), null, 2),
    );
  } else if (args[0] === '--run-battery') {
    assert.equal(args.length, 2, 'Usage: --run-battery <fresh-output-directory>');
    const out = freshOutput(args[1]);
    mkdirSync(out, { recursive: true });
    const site = resolve(process.env.KAIRO_SITE_DIR || join(out, 'site'));
    if (!process.env.KAIRO_SITE_DIR) {
      const assembly = spawnSync(
        process.execPath,
        ['scripts/build-corridor-site.mjs', '--out', site],
        {
          cwd: ROOT,
          encoding: 'utf8',
          timeout: 180_000,
        },
      );
      writeFileSync(join(out, 'assembly.log'), `${assembly.stdout || ''}${assembly.stderr || ''}`);
      assert.equal(
        assembly.status,
        0,
        `Battery assembly failed: ${assembly.error || 'see assembly.log'}`,
      );
    }
    const verified = await verifyArtifactImpl(site);
    writeJson(join(out, 'artifact-verification.json'), verified);
    const gateEnvironment = {
      ...process.env,
      KAIRO_SITE_DIR: site,
      KAIRO_VERIFIED_ARTIFACT_SHA256: verified.artifactSha256,
    };
    const source = {
      sha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
      dirty:
        execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim() !==
        '',
      site,
      artifactSha256: verified.artifactSha256,
    };
    const gates = batteryGates(out, gateEnvironment);
    // The executor owns a mutable request. Its result cannot redefine the
    // canonical roster or the candidate identities selected by this caller.
    const expectations = Object.freeze({
      finalAdmission: true,
      expectedGateNames: Object.freeze(gates.map((gate) => gate.name)),
      expectedSourceSha: source.sha,
      expectedArtifactSha256: source.artifactSha256,
    });
    const controller = new globalThis.AbortController();
    const interrupt = () => controller.abort();
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    try {
      const receipt = await runGatesImpl({
        gates,
        root: ROOT,
        out,
        source,
        signal: controller.signal,
        fullBattery: true,
      });
      if (controller.signal.aborted) return 130;
      if (receipt.exitCode !== 0)
        return Number.isSafeInteger(receipt.exitCode) && receipt.exitCode > 0
          ? receipt.exitCode
          : 1;
      validateBatteryReceipt(receipt, expectations);
      return 0;
    } finally {
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', interrupt);
    }
  } else {
    assert(
      args.length === 0 || (args.length === 2 && args[0] === '--out'),
      'Usage: verify-release-gates.mjs [--out <fresh-output-directory>]',
    );
    const base = join(homedir(), '.dharma/bunki/release-gates');
    if (!args.length) mkdirSync(base, { recursive: true });
    const out = freshOutput(args[1] || mkdtempSync(join(base, 'verify-')));
    const groupChecks = [
      await verifyRunner(out),
      verifyTeachingReports(out),
      verifySearchReports(out),
      verifyStandaloneJourneyReports(out),
      verifyArtifactFailures(out),
      await verifyWorkflows(),
      await verifyWorkflowFailures(out),
    ];
    const groups = RELEASE_GROUPS.map((id, index) => ({ id, checks: groupChecks[index] }));
    const checks = groupChecks.flat();
    writeJson(join(out, 'verification-report.json'), {
      schemaVersion: 1,
      completedAt: now(),
      checks,
      groups,
      runId: process.env.KAIRO_GATE_RUN_ID,
      passed: checks.length,
      scope:
        'executed runner failure paths and parsed workflow contracts; GitHub-hosted deployment is not executed',
    });
    console.log(`${checks.length} release-gate checks passed; evidence: ${out}`);
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
