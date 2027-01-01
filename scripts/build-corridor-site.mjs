#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
  statfsSync,
  statSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildCorridorModules } from './build-reading-module.mjs';
import { assetFilesUnder, corridorAssetFiles } from './corridor-assets.mjs';
import { verifyRelease } from './release/version.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(repo, 'prototypes/corridor');
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--out' || !isAbsolute(args[1])) {
  console.error('Usage: node scripts/build-corridor-site.mjs --out /absolute/new/site-directory');
  process.exit(2);
}

const output = resolve(args[1]);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const git = (...argv) => execFileSync('git', ['-C', repo, ...argv], { encoding: 'utf8' }).trim();

function inside(parent, child) {
  const path = relative(parent, child);
  return path === '' || (!path.startsWith(`..${sep}`) && path !== '..' && !isAbsolute(path));
}

function canonicalDestination(path) {
  let ancestor = path;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  return resolve(realpathSync(ancestor), relative(ancestor, path));
}

const inputOrder = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const moduleIdentity = (module) => ({
  path: module.path,
  compiler: module.compiler,
  inputs: module.inputs,
});
const sourceInputs = (files, modules) =>
  [
    ...files.map((path) => ({
      path: relative(source, path).split(sep).join('/'),
      sha256: digest(readFileSync(path)),
    })),
    ...modules.map((module) => ({ path: module.path, sha256: digest(module.bytes) })),
  ].sort(inputOrder);

let staging, parentAtStart, stagingAtStart;
/** Whether `path` is still the very folder it was: a disk unmounted or swapped meanwhile leaves another one, or none. */
const sameFolder = (path, then) => {
  const now = then && lstatSync(path, { throwIfNoEntry: false });
  return Boolean(now?.isDirectory() && now.dev === then.dev && now.ino === then.ino);
};
try {
  const destination = canonicalDestination(output);
  // The disk that counts is the one the build is written to.
  let disk = destination;
  while (!existsSync(disk)) disk = dirname(disk);
  const diskDevice = statSync(disk).dev;
  const space = statfsSync(disk);
  if (!process.env.CI && space.bavail * space.bsize < 8 * 1024 ** 3)
    throw new Error(
      'Disk guard: local builds require at least 8 GiB available on the disk they write to.',
    );
  if (inside(realpathSync(repo), destination)) {
    throw new Error(
      'Build output must be outside the checkout; use ~/.dharma/ locally or RUNNER_TEMP in CI.',
    );
  }
  const allowedRoots = [join(homedir(), '.dharma')];
  if (process.env.CI && process.env.RUNNER_TEMP) allowedRoots.push(process.env.RUNNER_TEMP);
  // Locally one more place counts: the folder `bunki-builds` at the top of a separately mounted disk, made by hand
  // beforehand and owned by whoever builds (John, 2026-12-17: use the external drive). Anywhere else there is refused.
  const shelf = /^\/Volumes\/[^/]+\/bunki-builds(?=\/.)/u.exec(destination)?.[0];
  const made = shelf && lstatSync(shelf, { throwIfNoEntry: false });
  if (
    !process.env.CI &&
    made?.isDirectory() &&
    made.uid === process.getuid() &&
    made.dev !== statSync('/').dev
  )
    allowedRoots.push(shelf);
  if (!allowedRoots.some((path) => inside(canonicalDestination(path), destination))) {
    throw new Error('Build output must be under ~/.dharma or CI RUNNER_TEMP.');
  }
  if (existsSync(output))
    throw new Error('Output already exists; choose a new directory. No files were replaced.');
  execFileSync(process.execPath, [join(repo, 'scripts/verify-shared-study.mjs')], {
    stdio: 'pipe',
  });
  // No package may ship the right count with the wrong shape members.
  execFileSync(process.execPath, [join(source, 'tools/build-shape-tails.mjs'), '--check'], {
    stdio: 'pipe',
  });
  // Nor with a question whose wrong answer is another reading of the word.
  execFileSync(process.execPath, [join(source, 'tools/build-other-readings.mjs'), '--check'], {
    stdio: 'pipe',
  });
  for (const path of [
    'corridor.js',
    'device-voice.mjs',
    'modules/dictionary.mjs',
    'modules/reader-sense-boundaries.mjs',
    'modules/word-entry.mjs',
    'modules/capture.mjs',
    'modules/study-host.mjs',
    'modules/learning-loop.mjs',
    'modules/learning-map.mjs',
    'modules/device-copy.mjs',
    'modules/learning-room.mjs',
    'modules/return.mjs',
    'modules/worlds.mjs',
    'modules/grammar-notes.mjs',
    'modules/shape-families.mjs',
    'modules/shape-labels.mjs',
    'data/share_alike/shape-tails.mjs',
    'data/share_alike/other-readings.mjs',
    'data/share_alike/kanji-labels.mjs',
    'modules/radical-index.mjs',
    'modules/radical-room.mjs',
    'modules/reader-english.mjs',
    'modules/calendar-readings.mjs',
    'modules/calendar-context.mjs',
    'modules/calendar-display.mjs',
    'modules/article-source.mjs',
    'modules/article-vocabulary.mjs',
    'modules/article-words.mjs',
    'modules/day-articles.mjs',
    'modules/article-vocabulary-index.mjs',
    'modules/article-vocabulary-host.mjs',
    'modules/further-english.mjs',
    'modules/kanji-context.mjs',
    'modules/lookup-rows.mjs',
    'modules/example-library.mjs',
    'modules/word-examples.mjs',
    'modules/public-examples.mjs',
    'modules/shelf-evidence.mjs',
    'modules/example-evidence.mjs',
    'modules/voice.mjs',
    'modules/voice-layer.mjs',
    'modules/art-entry.mjs',
    'modules/entry-words.mjs',
    'modules/read-selection.mjs',
    'modules/voice-tone.mjs',
    'modules/voice-bands.mjs',
    'modules/card-audio.mjs',
    'modules/save-places.mjs',
    'modules/voice-lines.mjs',
    'modules/voice-level.mjs',
    'modules/voice-readings.mjs',
    'modules/voice-seam.mjs',
    'modules/voice-client.mjs',
    'modules/voice-connect.mjs',
    'modules/voice-clip-store.mjs',
    'modules/shared-study-voice.mjs',
    'modules/reader-pocket.mjs',
    'modules/learner.mjs',
    'modules/drift.mjs',
    'modules/library.mjs',
    'modules/teacher.mjs',
    'modules/line-readings.mjs',
    'modules/listening-source.mjs',
    'modules/romaji-kana.mjs',
    'modules/rooms/films/film-helper.mjs',
    'modules/rooms/films/index.mjs',
    'modules/rooms/films/film-keep.mjs',
    'modules/rooms/films/film-known.mjs',
    'modules/rooms/films/film-lines.mjs',
    'modules/rooms/films/film-player.mjs',
    'modules/rooms/films/film-readings.mjs',
    'modules/rooms/films/film-room.mjs',
    'modules/live-voice-bridge.mjs',
    'modules/stroke-player.mjs',
    'modules/host.mjs',
    'modules/kanji-parts.mjs',
    'modules/lexical-relations.mjs',
    'modules/kanji-sheet.mjs',
    'modules/word-sheet.mjs',
    'modules/word-guide.mjs',
    'modules/word-art.mjs',
    'modules/kanji-in-word.mjs',
    'modules/study-doors.mjs',
    'modules/kanji-example-words.mjs',
    'modules/example-compounds.mjs',
    'reading-controller.mjs',
    'teacher-context.mjs',
    'teacher-drafts.mjs',
    'teacher-draft-controller.mjs',
    'sentence-drafts.mjs',
    'sentence-draft-controller.mjs',
    'reading-position.mjs',
    'feed-controller.mjs',
    'assessment-controller.mjs',
    'assessment-v2-controller.mjs',
    'assessment-learning.mjs',
    'assessment-view.mjs',
    'assessment-delivery.mjs',
    'assessment-cloze.mjs',
    'assessment-received.mjs',
    'assessment-enrichment.mjs',
    'assessment-finalization.mjs',
    'record-controller.mjs',
    'record-host.mjs',
    'record-app.mjs',
    'record-binding.mjs',
    'record-sync.mjs',
    'publisher-controller.mjs',
    'source-inbox.mjs',
    'source-processing.mjs',
    'sentence-practice.mjs',
    'guided-session.mjs',
    'guided-session-engine.mjs',
    'guided-session-content.mjs',
    'guided-moments.mjs',
    'speak.js',
    'speak-core.mjs',
    'corridor-ink.js',
    'dictionary-worker.js',
    'skip-core.js',
    'skip-ui.js',
    'reference-core.js',
    'reference-ui.js',
    'kanji-structure.js',
    'kanji-family.js',
    'kanji-course.js',
    'review-caller.mjs',
    'help-relevance.mjs',
    'journey-lifecycle.mjs',
    'print-look.mjs',
    'look-seal.js',
    'sky/star6/sky.js',
    'sky/star6/sky-world.js',
    'sky/star6/sky-web.js',
    'sky/star7/sky-world.js',
    'sky/star7/wall.js',
    'sky/kyoto/kyoto.mjs',
    'shared-study-boot.mjs',
    'shared-study-pairing.mjs',
    'shared-study-paired-host.mjs',
    'shared-study-sync.mjs',
    'decks/context-dense/engine.js',
    'decks/context-dense/mount.js',
    'decks/player/engine.js',
    'decks/player/quick-answer.js',
    'decks/player/mount.js',
    'decks/personal/engine.mjs',
    'decks/personal/mount.mjs',
    'decks/personal/schema.mjs',
    'decks/personal/store.mjs',
    'sw.js',
  ]) {
    execFileSync(process.execPath, ['--check', join(source, path)], { stdio: 'pipe' });
  }
  const release = verifyRelease(repo);
  const gitSha = git('rev-parse', 'HEAD');
  const sourceDirty = git('status', '--porcelain', '--untracked-files=normal') !== '';
  const modules = buildCorridorModules(repo);
  const moduleByPath = new Map(modules.map((module) => [module.path, module]));
  const inputs = sourceInputs(corridorAssetFiles(source), modules);
  if (new Set(inputs.map((file) => file.path)).size !== inputs.length)
    throw new Error('Duplicate runtime asset path');
  mkdirSync(dirname(output), { recursive: true });
  parentAtStart = lstatSync(realpathSync(dirname(output)));
  if (parentAtStart.dev !== diskDevice)
    throw new Error('The disk for the build output changed before assembly. Nothing was written.');
  staging = mkdtempSync(join(dirname(output), '.kairo-stage-'));
  stagingAtStart = lstatSync(staging);
  for (const file of inputs) {
    const destination = join(staging, file.path);
    mkdirSync(dirname(destination), { recursive: true });
    if (moduleByPath.has(file.path)) writeFileSync(destination, moduleByPath.get(file.path).bytes);
    else copyFileSync(join(source, file.path), destination);
    if (digest(readFileSync(destination)) !== file.sha256) {
      throw new Error(`Source changed during assembly: ${file.path}`);
    }
  }
  // A complete hash manifest can still describe bundles that fail during module initialization.
  for (const { path } of modules) {
    try {
      await import(pathToFileURL(join(staging, path)).href);
    } catch (cause) {
      throw new Error(
        `Generated module ${path} failed to initialize: ${cause.message}. Check the workspace installation with npm ci.`,
        { cause },
      );
    }
  }
  // The cache identity follows the complete unstamped asset set. This avoids
  // both manual version bumps and a circular hash of the stamped worker.
  const sourceAssetSha256 = digest(JSON.stringify(inputs));
  writeFileSync(
    join(staging, 'sw.js'),
    `self.KAIRO_ASSET_VERSION = ${JSON.stringify(sourceAssetSha256)};\n${readFileSync(join(source, 'sw.js'), 'utf8')}`,
  );
  copyFileSync(join(staging, 'index.html'), join(staging, '404.html'));
  const manifestFiles = assetFilesUnder(staging).map((path) => {
    const bytes = readFileSync(path);
    return {
      path: relative(staging, path).split(sep).join('/'),
      bytes: bytes.length,
      sha256: digest(bytes),
    };
  });
  if (git('rev-parse', 'HEAD') !== gitSha) throw new Error('The checkout changed during assembly.');
  const currentModules = buildCorridorModules(repo);
  const currentInputs = sourceInputs(corridorAssetFiles(source), currentModules);
  if (
    JSON.stringify(currentInputs) !== JSON.stringify(inputs) ||
    JSON.stringify(currentModules.map(moduleIdentity)) !==
      JSON.stringify(modules.map(moduleIdentity))
  ) {
    throw new Error('Assets changed during assembly; rebuild once the source is stable.');
  }
  const manifest = {
    schemaVersion: 1,
    product: 'KAIRO',
    release,
    buildId: `${release.version}+git.${gitSha.slice(0, 12)}`,
    gitSha,
    sourceDirty,
    sourceAssetSha256,
    artifactSha256: digest(JSON.stringify(manifestFiles)),
    modules: modules.map(moduleIdentity),
    files: manifestFiles,
  };
  writeFileSync(join(staging, 'build-identity.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (existsSync(output))
    throw new Error('Output appeared during assembly; refusing to replace it.');
  if (
    !sameFolder(realpathSync(dirname(output)), parentAtStart) ||
    !sameFolder(staging, stagingAtStart)
  )
    throw new Error(
      'The disk for the build output changed during assembly; nothing was put in place.',
    );
  renameSync(staging, output);
  staging = undefined;
  console.log(
    JSON.stringify(
      {
        output,
        gitSha,
        sourceDirty,
        artifactSha256: manifest.artifactSha256,
        files: manifestFiles.length,
        bytes: manifestFiles.reduce((total, file) => total + file.bytes, 0),
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  // Only the folder this run made is ever removed.
  if (staging && sameFolder(staging, stagingAtStart))
    rmSync(staging, { recursive: true, force: true });
}
