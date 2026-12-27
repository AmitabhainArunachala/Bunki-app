import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { resolveCorridorSite } from '../resolve-corridor-site.mjs';

const root = resolve('.');
const python = process.env.BUNKI_CANONICAL_PYTHON || 'python3';
const site = resolveCorridorSite();
assert.notEqual(
  resolve(site),
  resolve(root, 'prototypes/corridor'),
  'Built Corridor artifact required; never fall back to raw source',
);
const identityPath = resolve(site, 'build-identity.json');
assert(existsSync(identityPath), 'Built Corridor artifact must carry build-identity.json');
const identity = JSON.parse(readFileSync(identityPath, 'utf8'));
assert(
  /^[a-f0-9]{64}$/u.test(identity.artifactSha256),
  'build-identity.json must contain a 64-hex artifactSha256',
);
if (process.env.KAIRO_ARTIFACT_SHA256) {
  assert.equal(
    identity.artifactSha256,
    process.env.KAIRO_ARTIFACT_SHA256,
    'Built Corridor artifactSha256 must match supplied KAIRO_ARTIFACT_SHA256',
  );
}

const studyDir = mkdtempSync(join(tmpdir(), 'kotoba-standalone-parity-'));
const studyDir2 = mkdtempSync(join(tmpdir(), 'kotoba-standalone-parity-2-'));
process.once('exit', () => {
  for (const dir of [studyDir, studyDir2]) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best-effort cleanup */
    }
  }
});
function buildStudyPages(outDir) {
  const built = spawnSync(
    python,
    [
      resolve(root, 'decks/kotoba-mine/tools/build.py'),
      '--study-from-decks',
      '--corridor',
      site,
      '--html-out-dir',
      outDir,
    ],
    { cwd: root, encoding: 'utf8', timeout: 120000, maxBuffer: 2 * 1024 * 1024 },
  );
  assert.equal(built.status, 0, built.stderr || built.stdout);
}
buildStudyPages(studyDir);
buildStudyPages(studyDir2);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const jsonHash = (value) => sha256(JSON.stringify(value));
function extractBundlePayload(text, key) {
  const marker = `'${key}': `;
  const start = text.indexOf(marker, text.indexOf('window.__CORRIDOR_BUNDLE__ = {'));
  assert(start >= 0, `Missing embedded ${key} payload`);
  let quoted = false;
  let escape = false;
  let depth = 0;
  for (let i = start + marker.length; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') quoted = false;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') {
      depth -= 1;
      if (depth === 0) return JSON.parse(text.slice(start + marker.length, i + 1));
    }
  }
  throw new Error(`Unterminated ${key} payload`);
}

const EXPECTED_STUDY_PINS = [
  {
    page: 'study.html',
    deckId: 'kotoba-mine',
    deckHash: 'b4a17ba4485be4ed1f25ebd24883c4faea331501c6111f0ca2cc6d65a6b0ea8e',
    glossHash: 'c1f8fe807a1ce1c52c303564a468950a320067946877001749580ab9e471ca48',
    pinHash: '86d5e80e04df281692d70edb34afc3ff5e7afba33e960ec0951d80566d57cdc3',
  },
  {
    page: 'study-mcd.html',
    deckId: 'kotoba-mcd',
    deckHash: '6b80d10f4bf8f61dff72db881d6a3d1d21e230a698aaf40d099f92b477c10f43',
    glossHash: '8d36b53579765c26cc17e5609cd00a6611689f5918318e0ff0e3dfdc51123f0b',
    pinHash: '86d5e80e04df281692d70edb34afc3ff5e7afba33e960ec0951d80566d57cdc3',
  },
];

const verifier = readFileSync(
  resolve(root, 'prototypes/corridor/tools/verify-kotoba-mine.mjs'),
  'utf8',
);
const ast = parse(verifier, { ecmaVersion: 'latest', sourceType: 'module' });
const parity = ast.body.find(
  (n) => n.type === 'FunctionDeclaration' && n.id.name === 'verifyBackParity',
);
assert(parity, 'Exercise actual K030 function, not a parallel implementation');
const helper = ast.body.find(
  (n) => n.type === 'FunctionDeclaration' && n.id.name === 'standaloneMountForParity',
);
const code =
  (helper ? verifier.slice(helper.start, helper.end) + '\n' : '') +
  verifier.slice(parity.start, parity.end) +
  '\nverifyBackParity();';
const mountPath = resolve(site, 'decks/player/mount.js');
const mount = readFileSync(mountPath, 'utf8');
const substitutions = [
  "import {isSharedDeck,isSharedStudyMode} from '../../shared-study-content.mjs';",
  "import { quickAnswers } from './quick-answer.js';",
  "const sharedPlayer = () => import('./shared-mount.mjs');",
  "const fsrsApi = window.__TSFSRS__ || (await import('../../vendor/shared-study-engine/client/vendor/ts-fsrs.mjs'));",
];
for (const value of substitutions)
  assert.equal(
    mount.split(value).length - 1,
    1,
    'fixture source has each declared representation once',
  );
function constant(name) {
  for (const n of ast.body)
    if (n.type === 'VariableDeclaration')
      for (const d of n.declarations)
        if (d.id.name === name && d.init.type === 'Literal') return d.init.value;
  throw Error(name);
}
function run(source = mount, alterPage = null) {
  const checks = [];
  const context = {
    REPO_DIR: root,
    CORRIDOR_DIR: site,
    STUDY_HTML_DIR: studyDir,
    DECK_PATH: resolve(site, 'decks/kotoba-mcd/deck.json'),
    RULE_TEXT: constant('RULE_TEXT'),
    UI_RULE_TEXT: constant('UI_RULE_TEXT'),
    resolve,
    readJson: (path) => JSON.parse(readFileSync(path, 'utf8')),
    readFileSync: (path, encoding) => {
      if (resolve(path) === mountPath) return source;
      const value = readFileSync(path, encoding);
      return alterPage && /\/study(?:-mcd)?\.html$/.test(path) ? alterPage(value) : value;
    },
    check: (id, label, passed, detail) => checks.push({ id, passed, detail }),
  };
  vm.runInNewContext(code, context, { timeout: 15000 });
  const result = checks.find((x) => x.id === 'K030');
  assert(result, 'Actual K030 must execute');
  return result;
}
test('K030 accepts exact accepted exporter representation while preserving its CSS/motion/451-font checks', () => {
  const result = run();
  assert.equal(result.passed, true, result.detail);
  const rows = JSON.parse(result.detail);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.mount, true);
    assert.equal(row.css, true);
    assert.equal(row.roomMotion, true);
    assert.equal(row.fonts, 451);
  }
});
test('K030 rejects an unexpected authored mount change and changed generated remainder', () => {
  const needle = 'function gradeBar(id) {';
  assert.equal(mount.split(needle).length - 1, 1);
  assert.equal(run(mount.replace(needle, needle + '\nconst unapproved = true;')).passed, false);
  assert.equal(
    run(mount, (text) => text.replace(needle, needle + '\nconst unapproved = true;')).passed,
    false,
  );
});
for (const extra of [
  "import './unexpected.mjs';\n",
  "const unapproved = () => import('./unexpected.mjs');\n",
])
  test(
    'K030 rejects unrecognized module input without normalizing it away: ' + extra.trim(),
    () => {
      assert.equal(run(extra + mount).passed, false);
    },
  );
for (const [i, pattern] of substitutions.entries())
  for (const count of [0, 2])
    test(`K030 requires declared substitution ${i + 1} exactly once, refusing count${count}`, () => {
      const input = count === 0 ? mount.replace(pattern, '') : pattern + '\n' + mount;
      assert.throws(() => run(input), /once|exactly|expected|pattern|substitution/i);
    });

test('standalone study HTML rebuild is byte-deterministic and matches pinned deck/gloss/player digests', () => {
  const playerCss = readFileSync(resolve(site, 'decks/player/player.css'), 'utf8');
  const motionCss = readFileSync(resolve(site, 'rooms/motion.css'), 'utf8');
  const expectedPin = JSON.parse(readFileSync(resolve(site, 'data/fsrs-pin.json'), 'utf8'));
  for (const spec of EXPECTED_STUDY_PINS) {
    const bytes1 = readFileSync(resolve(studyDir, spec.page));
    const bytes2 = readFileSync(resolve(studyDir2, spec.page));
    assert.equal(sha256(bytes1), sha256(bytes2), `${spec.page}: non-deterministic rebuild SHA-256`);
    assert.equal(bytes1.equals(bytes2), true, `${spec.page}: non-deterministic rebuild bytes`);

    const text = bytes1.toString('utf8');
    const embeddedDeck = extractBundlePayload(text, 'decks/kotoba-mine');
    const embeddedGloss = extractBundlePayload(text, 'decks/kotoba-mine/gloss');
    const embeddedPin = extractBundlePayload(text, 'fsrs-pin');
    const shippedDeck = JSON.parse(
      readFileSync(resolve(site, `decks/${spec.deckId}/deck.json`), 'utf8'),
    );
    delete shippedDeck.tokens;

    assert.equal(jsonHash(embeddedDeck), spec.deckHash, `${spec.page}: deckHash pin mismatch`);
    assert.equal(
      jsonHash(embeddedDeck),
      jsonHash(shippedDeck),
      `${spec.page}: embedded deck diverges from shipped deck.json`,
    );
    assert.equal(jsonHash(embeddedGloss), spec.glossHash, `${spec.page}: glossHash pin mismatch`);
    assert.equal(jsonHash(embeddedPin), spec.pinHash, `${spec.page}: pinHash pin mismatch`);
    assert.equal(
      jsonHash(embeddedPin),
      jsonHash(expectedPin),
      `${spec.page}: embedded fsrs-pin diverges from site`,
    );
    assert(text.includes(playerCss), `${spec.page}: missing exact built-site player.css`);
    assert(text.includes(motionCss), `${spec.page}: missing exact built-site rooms/motion.css`);
  }
});
