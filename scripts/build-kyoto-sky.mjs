#!/usr/bin/env node
/**
 * Package the Kyoto Night Sky bundle into prototypes/corridor/sky/kyoto/ by invoking
 * the Kyoto source repository's own build-app.mjs (which bundles Three.js, drops
 * Tweakpane, and scopes every CSS rule under #bunki-sky .bunki-kyoto-wrap), then run
 * strict post-build verification before atomically installing the output.
 *
 * Usage:
 *   node scripts/build-kyoto-sky.mjs [--source <dir>] [--out <dir>] [--ref <git-ref>]
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CORRIDOR_REQUIRED_ROOTS } from './corridor-assets.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SOURCE = join(homedir(), '.dharma/bunki/sky-lab-vnext');
const DEFAULT_OUT = join(REPO, 'prototypes/corridor/sky/kyoto');
const CSS_SCOPE = '#bunki-sky .bunki-kyoto-wrap';

const EXPECTED_TEXTURES = Object.freeze([
  'kyoto-secondary-facade.jpg',
  'mat-kawara-tiles.jpg',
  'mat-shikkui-plaster.jpg',
  'mat-wet-ishidatami.jpg',
  'mat-yakisugi-cedar.jpg',
  'shop-bookshop-interior.jpg',
  'shop-izakaya-interior.jpg',
  'shop-kissaten-interior.jpg',
  'shop-pharmacy-interior.jpg',
  'shop-soba-interior.jpg',
  'shop-tea-interior.jpg',
]);

const FORBIDDEN_TWEAKPANE_JS_PATTERNS = Object.freeze([
  { label: 'tp-dfwv', re: /tp-dfwv/u },
  { label: 'tp-rotv_c', re: /tp-rotv_c/u },
  { label: 'tp-lblv', re: /tp-lblv/u },
  { label: 'tp-fldv', re: /tp-fldv/u },
  { label: 'tp-brkv', re: /tp-brkv/u },
  { label: 'tp-txtv', re: /tp-txtv/u },
  { label: 'tp-sldv', re: /tp-sldv/u },
  { label: 'tp-btnv', re: /tp-btnv/u },
  { label: 'tp-popv', re: /tp-popv/u },
  { label: 'tp-ckbv', re: /tp-ckbv/u },
  { label: 'tp-colv', re: /tp-colv/u },
  { label: '@tweakpane', re: /@tweakpane/u },
  { label: 'tweakpane/dist', re: /tweakpane\/dist/u },
  { label: 'tweakpane import', re: /\bfrom\s*['"]tweakpane['"]/u },
  { label: 'direct new Pane(', re: /\bnew\s+Pane\s*\(/u },
]);

const FORBIDDEN_TWEAKPANE_CSS_RE =
  /\.tp-(?:dfwv|rotv|lblv|fldv|brkv|txtv|sldv|btnv|popv|ckbv|colv)\b/u;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function usage(exitCode) {
  const out = exitCode === 0 ? console.log : console.error;
  out('Usage: node scripts/build-kyoto-sky.mjs [--source <dir>] [--out <dir>] [--ref <git-ref>]');
  process.exit(exitCode);
}

function parseArgs(argv) {
  let source = DEFAULT_SOURCE;
  let out = DEFAULT_OUT;
  let ref = null;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--help' || flag === '-h') usage(0);
    if (flag === '--source' || flag === '--out' || flag === '--ref') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) usage(2);
      if (flag === '--source') source = value;
      else if (flag === '--out') out = value;
      else ref = value;
      i += 1;
      continue;
    }
    usage(2);
  }
  return { source: resolve(source), out: resolve(out), ref };
}

function walkFilesStrict(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const stat = lstatSync(full);
    if (stat.isSymbolicLink()) throw new Error(`Refusing symlink in packaged bundle: ${full}`);
    if (stat.isDirectory()) out.push(...walkFilesStrict(full));
    else if (stat.isFile()) out.push(full);
    else throw new Error(`Unsupported entry in packaged bundle: ${full}`);
  }
  return out;
}

function verifyCssScoping(cssText) {
  if (/position\s*:\s*fixed\b/iu.test(cssText)) {
    throw new Error('kyoto.css contains position: fixed (must be scoped as position: absolute)');
  }
  const tpMatch = cssText.match(FORBIDDEN_TWEAKPANE_CSS_RE);
  if (tpMatch) {
    throw new Error(`kyoto.css contains bundled Tweakpane selector: ${tpMatch[0]}`);
  }
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//gu, '');
  function scanBlock(text) {
    let i = 0;
    let ruleCount = 0;
    while (i < text.length) {
      while (i < text.length && /\s/u.test(text[i])) i += 1;
      if (i >= text.length) break;
      const start = i;
      while (i < text.length && text[i] !== '{' && text[i] !== ';') i += 1;
      if (i >= text.length) break;
      if (text[i] === ';') {
        i += 1;
        continue;
      }
      const prelude = text.slice(start, i).trim();
      let depth = 1;
      i += 1;
      const bodyStart = i;
      while (i < text.length && depth > 0) {
        if (text[i] === '{') depth += 1;
        else if (text[i] === '}') depth -= 1;
        i += 1;
      }
      if (depth !== 0) throw new Error(`kyoto.css has unbalanced braces near: ${prelude}`);
      const body = text.slice(bodyStart, i - 1);
      if (/^@(?:-webkit-)?keyframes\b/u.test(prelude)) {
        if (!/^@(?:-webkit-)?keyframes\s+kyoto-/u.test(prelude)) {
          throw new Error(`kyoto.css has unscoped @keyframes rule: ${prelude}`);
        }
        continue;
      }
      if (/^@(?:media|supports|layer|container)\b/u.test(prelude)) {
        ruleCount += scanBlock(body);
        continue;
      }
      ruleCount += 1;
      for (const selector of prelude.split(',')) {
        const trimmed = selector.trim();
        if (!trimmed.startsWith(CSS_SCOPE)) {
          throw new Error(`kyoto.css contains unscoped selector outside ${CSS_SCOPE}: ${trimmed}`);
        }
      }
    }
    return ruleCount;
  }
  const ruleCount = scanBlock(stripped);
  if (ruleCount === 0) throw new Error('kyoto.css has no scoped rules');
  return ruleCount;
}

function verifySwPrecacheExclusion(repoRoot) {
  const swPath = join(repoRoot, 'prototypes/corridor/sw.js');
  const swText = readFileSync(swPath, 'utf8');
  for (const listName of ['SHELL', 'BOOT_DATA', 'GUIDED_ROOM', 'SPEAK_ROOM']) {
    const match = swText.match(new RegExp(`const ${listName} = \\[([\\s\\S]*?)\\];`, 'u'));
    if (!match) throw new Error(`sw.js: missing ${listName} array`);
    const paths = [...match[1].matchAll(/^\s*'([^']+)',/gmu)].map((m) => m[1]);
    const leaked = paths.filter((p) => /^sky\/kyoto(?:\/|$)/u.test(p));
    if (leaked.length > 0) {
      throw new Error(`sw.js ${listName} must not precache sky/kyoto: ${leaked.join(', ')}`);
    }
  }
  if (!CORRIDOR_REQUIRED_ROOTS.includes('sky')) {
    throw new Error('corridor-assets.mjs must include "sky" in CORRIDOR_REQUIRED_ROOTS');
  }
}

function verifyExports(kyotoMjsPath) {
  const moduleUrl = pathToFileURL(kyotoMjsPath).href;
  const probe = `
    import * as mod from ${JSON.stringify(moduleUrl)};
    const names = Object.keys(mod).sort();
    if (typeof mod.mountKyoto !== 'function') {
      throw new Error('kyoto.mjs must export function mountKyoto');
    }
    if (typeof mod.mountKyotoCosmos !== 'function') {
      throw new Error('kyoto.mjs must export function mountKyotoCosmos');
    }
    if (mod.mountKyoto !== mod.mountKyotoCosmos) {
      throw new Error('mountKyotoCosmos must alias mountKyoto');
    }
    console.log(JSON.stringify(names));
  `;
  const raw = execFileSync(process.execPath, ['--input-type=module', '-e', probe], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  return JSON.parse(raw);
}

function verifyBundle(stagingDir, buildSourceDir, repoRoot) {
  const files = walkFilesStrict(stagingDir);
  const relPaths = files.map((file) => relative(stagingDir, file).split(sep).join('/')).sort();

  const jsonFiles = relPaths.filter((p) => p.toLowerCase().endsWith('.json'));
  if (jsonFiles.length > 0) {
    throw new Error(
      `Refusing duplicate corpus JSON files in Kyoto bundle: ${jsonFiles.join(', ')}`,
    );
  }

  const kyotoMjsPath = join(stagingDir, 'kyoto.mjs');
  const kyotoCssPath = join(stagingDir, 'kyoto.css');
  const assetsDir = join(stagingDir, 'assets');
  if (!existsSync(kyotoMjsPath) || statSync(kyotoMjsPath).size === 0) {
    throw new Error('Missing or empty kyoto.mjs');
  }
  if (!existsSync(kyotoCssPath) || statSync(kyotoCssPath).size === 0) {
    throw new Error('Missing or empty kyoto.css');
  }
  if (!existsSync(assetsDir) || !statSync(assetsDir).isDirectory()) {
    throw new Error('Missing assets/ directory');
  }

  const sourcePicturesDir = join(buildSourceDir, 'public/assets/kyoto');
  const builtAssets = readdirSync(assetsDir).sort();
  const unexpectedAssets = builtAssets.filter((name) => !/\.(?:jpg|webp)$/u.test(name));
  if (unexpectedAssets.length > 0) {
    throw new Error(`Unexpected non-image files in assets/: ${unexpectedAssets.join(', ')}`);
  }
  for (const name of EXPECTED_TEXTURES) {
    const builtPath = join(assetsDir, name);
    const sourcePath = join(sourcePicturesDir, name);
    if (!existsSync(builtPath) || statSync(builtPath).size === 0) {
      throw new Error(`Missing or empty Kyoto texture: assets/${name}`);
    }
    if (!existsSync(sourcePath)) {
      throw new Error(`Missing source Kyoto texture: public/assets/kyoto/${name}`);
    }
    if (sha256(readFileSync(builtPath)) !== sha256(readFileSync(sourcePath))) {
      throw new Error(`Texture digest mismatch after copy: assets/${name}`);
    }
  }

  execFileSync(process.execPath, ['--check', kyotoMjsPath], { stdio: 'pipe' });

  const jsText = readFileSync(kyotoMjsPath, 'utf8');
  if (/\b(?:import|export)\b[^;\n]*\bfrom\s*['"][^./]/u.test(jsText)) {
    throw new Error('kyoto.mjs contains an unresolved external module import');
  }
  for (const { label, re } of FORBIDDEN_TWEAKPANE_JS_PATTERNS) {
    if (re.test(jsText)) {
      throw new Error(`kyoto.mjs contains forbidden Tweakpane reference: ${label}`);
    }
  }
  if (!/\bassetsBaseUrl\b/u.test(jsText)) {
    throw new Error('kyoto.mjs must support opt.assetsBaseUrl');
  }

  const exports = verifyExports(kyotoMjsPath);

  const cssText = readFileSync(kyotoCssPath, 'utf8');
  const scopedCssRules = verifyCssScoping(cssText);

  verifySwPrecacheExclusion(repoRoot);

  const assetBytes = builtAssets.reduce(
    (sum, name) => sum + statSync(join(assetsDir, name)).size,
    0,
  );
  const jsBytes = statSync(kyotoMjsPath).size;
  const cssBytes = statSync(kyotoCssPath).size;
  return {
    files: relPaths,
    exports,
    scopedCssRules,
    textureCount: builtAssets.length,
    bytes: {
      js: jsBytes,
      css: cssBytes,
      assets: assetBytes,
      total: jsBytes + cssBytes + assetBytes,
    },
    sha256: {
      js: sha256(readFileSync(kyotoMjsPath)),
      css: sha256(readFileSync(kyotoCssPath)),
    },
  };
}

function prepareSourceSnapshot(sourceDir, ref) {
  const commit = execFileSync(
    'git',
    ['-C', sourceDir, 'rev-parse', '--verify', `${ref}^{commit}`],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  ).trim();
  const snapshotDir = mkdtempSync(join(tmpdir(), 'kyoto-src-snapshot-'));
  const linkedNodeModules = join(snapshotDir, 'node_modules');
  let createdLink = false;
  try {
    const tarBytes = execFileSync(
      'git',
      ['-C', sourceDir, 'archive', '--format=tar', commit, '--', '.', ':!node_modules'],
      {
        maxBuffer: 128 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    execFileSync('tar', ['-x', '-C', snapshotDir], {
      input: tarBytes,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const sourceNodeModules = join(realpathSync(sourceDir), 'node_modules');
    if (!existsSync(sourceNodeModules)) {
      throw new Error(`Missing node_modules in ${sourceDir}; cannot build snapshot ${commit}`);
    }
    if (!existsSync(linkedNodeModules)) {
      symlinkSync(sourceNodeModules, linkedNodeModules, 'dir');
      createdLink = true;
    }
    return { snapshotDir, linkedNodeModules, createdLink, commit };
  } catch (error) {
    if (createdLink && existsSync(linkedNodeModules)) unlinkSync(linkedNodeModules);
    if (existsSync(snapshotDir)) rmSync(snapshotDir, { recursive: true, force: true });
    throw error;
  }
}

function replaceDirectoryAtomically(stagingDir, outDir) {
  if (outDir === '/' || outDir === REPO) {
    throw new Error(`Refusing unsafe output directory: ${outDir}`);
  }
  let backupDir = null;
  if (existsSync(outDir)) {
    backupDir = `${outDir}.bak-${process.pid}-${Date.now()}`;
    renameSync(outDir, backupDir);
  }
  try {
    renameSync(stagingDir, outDir);
  } catch (error) {
    if (backupDir && existsSync(backupDir) && !existsSync(outDir)) {
      renameSync(backupDir, outDir);
    }
    throw error;
  }
  if (backupDir && existsSync(backupDir)) {
    rmSync(backupDir, { recursive: true, force: true });
  }
}

function readGitMetadata(sourceDir) {
  try {
    const sha = execFileSync('git', ['-C', sourceDir, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const dirty =
      execFileSync('git', ['-C', sourceDir, 'status', '--porcelain', '--untracked-files=normal'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim() !== '';
    return { sha, dirty };
  } catch {
    return { sha: null, dirty: null };
  }
}

const { source, out, ref } = parseArgs(process.argv.slice(2));
let stagingDir = null;
let snapshot = null;

try {
  if (!existsSync(source) || !statSync(source).isDirectory()) {
    throw new Error(`Kyoto source directory does not exist: ${source}`);
  }
  const canonicalSource = realpathSync(source);
  if (out === canonicalSource || out === REPO || out === '/') {
    throw new Error(`Refusing unsafe output directory: ${out}`);
  }

  let buildSourceDir = canonicalSource;
  let sourceSha = null;
  let sourceDirty = false;
  if (ref) {
    snapshot = prepareSourceSnapshot(canonicalSource, ref);
    buildSourceDir = realpathSync(snapshot.snapshotDir);
    sourceSha = snapshot.commit;
    sourceDirty = false;
  } else {
    const meta = readGitMetadata(canonicalSource);
    sourceSha = meta.sha;
    sourceDirty = meta.dirty;
  }

  const buildAppPath = join(buildSourceDir, 'build-app.mjs');
  if (!existsSync(buildAppPath)) {
    throw new Error(
      `Source ${source}${ref ? ` (${ref})` : ''} has no build-app.mjs. Refusing to bundle legacy Kyoto source (raw src/style.css restyles html/body/* and breaks Bunki rooms). Point --source at a commit with build-app.mjs (e.g., sprint/kyoto-20261217).`,
    );
  }

  mkdirSync(dirname(out), { recursive: true });
  stagingDir = mkdtempSync(join(dirname(out), '.kyoto-sky-stage-'));

  execFileSync(process.execPath, [buildAppPath, '--out', stagingDir], {
    cwd: buildSourceDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const report = verifyBundle(stagingDir, buildSourceDir, REPO);
  replaceDirectoryAtomically(stagingDir, out);
  stagingDir = null;

  console.log(
    JSON.stringify(
      {
        source: canonicalSource,
        ref: ref || null,
        sourceSha,
        sourceDirty,
        out,
        ...report,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (stagingDir && existsSync(stagingDir)) {
    rmSync(stagingDir, { recursive: true, force: true });
  }
  if (snapshot) {
    if (snapshot.createdLink && existsSync(snapshot.linkedNodeModules)) {
      unlinkSync(snapshot.linkedNodeModules);
    }
    if (existsSync(snapshot.snapshotDir)) {
      rmSync(snapshot.snapshotDir, { recursive: true, force: true });
    }
  }
}
