import { existsSync, lstatSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// Immutable G5 build-time provenance inputs pinned in g5-inputs.json for
// parts.contract.test.mjs (zero browser runtime callers; retain machine-local
// audit provenance paths so they stay source-only and never ship in packaged sites).
export const CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS = Object.freeze([
  'data/share_alike/parts-graph/bricks.json',
  'data/share_alike/parts-graph/component-selection.json',
]);

// Files under a packaged folder that only the build's own checks read. The module-graph checker and its ratchet
// baseline live beside the modules they check (tools/verify-seam-leaves.test.mjs runs them from source); no page
// loads either, so they stay in source and are never packaged. Kept apart from the list above, which
// data/manifest.json records as excludedFromPackagedRuntime.
export const CORRIDOR_SOURCE_ONLY_ASSETS = Object.freeze([
  'modules/seams-cycle-ratchet.json',
  'modules/verify-seams.mjs',
]);
const EXCLUDED_RUNTIME_ASSETS = new Set([
  ...CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS,
  ...CORRIDOR_SOURCE_ONLY_ASSETS,
]);

export const CORRIDOR_REQUIRED_ROOTS = [
  'index.html',
  // everything-on prototype (integrate/everything-on-20261110): the doors page, plain HTML beside index.html
  'prototype.html',
  // everything-on prototype: the layer inside the app (the first-open line, the 新 marks, the prototype button and its sheet)
  'prototype-layer.mjs',
  // what "New in this build" lists, tied to its commits by scripts/prototype/whats-new.mjs
  'whats-new.mjs',
  'prototype-layer.css',
  'apple-touch-icon.png',
  'manifest.webmanifest',
  // whether this host has the voice (VOICE.NOPAIR): a file host serves this file (no voice); a server with the voice
  // route answers the address itself. Under api/, so the service worker always asks the network
  'api/voice-route.json',
  'sw.js',
  'icon-192.png',
  'icon-512.png',
  'fonts.css',
  'fonts',
  'corridor.css',
  'editorial.css',
  'rooms/today.css',
  'rooms/read.css',
  'rooms/learn.css',
  'rooms/words.css',
  'rooms/motion.css',
  'rooms/me.css',
  'rooms/cards.css',
  // the second encounter's paper and cross-text surfaces, linked by index.html
  'rooms/paper-quest.css',
  'rooms/page-light.css',
  'tighten.css',
  'depth.css',
  // the pictures that say a word: their styles, their record and the pictures (modules/word-art.mjs)
  'word-art.css',
  'word-art',
  // the two bars that frame every page (top bar and the six stations), linked last by index.html
  'bars.css',
  // the print look, folded from the design layer by scripts/fold-print-look.mjs: its plates and its page reader
  'print',
  'print-look.mjs',
  // the words that have an art entry (modules/art-entry.mjs), and those entries
  'word-entries',
  // whether this build carries the journal (modules/study-doors.mjs): here it does not
  'journal',
  'look-seal.js',
  'corridor.js',
  'device-voice.mjs',
  'modules',
  'maintenance/report-client.js',
  'maintenance/report-client.css',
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
  'learning-loop.mjs',
  'learning-map.mjs',
  'learning-room.mjs',
  'assessment-question-practice.mjs',
  'assessment-question-view.mjs',
  'assessment-question-source.mjs',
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
  'guided-moments.css',
  'guided-session.css',
  'guided',
  'speak.js',
  'speak-core.mjs',
  'rooms/speak.css',
  'corridor-ink.js',
  'dictionary-worker.js',
  'skip-core.js',
  'skip-ui.js',
  'skip-ui.css',
  'register.css',
  'reference-core.js',
  'reference-ui.js',
  'kanji-structure.js',
  'kanji-family.js',
  'kanji-course.js',
  'kanji-world-encounter.mjs',
  'kanji-world-encounter.css',
  'kanji-world',
  // the lens (lens/: the carved block, and the three painted plates with their depth maps) is kept in source and is
  // not packaged: no page loads it, and "Step inside" opens the Living World below. The plates are the only tracked
  // copies of that art, so the folder stays; tools/sw-shell.test.mjs holds both halves of this.
  // unified 3-tier Living World (Day Woodblock / Night Lacquer 3D craft, Shin-Hanga scenes, zero-spoiler build + real FSRS)
  'living-world',
  // Interactive Kanji Poster (表 — monochrome Joyo poster, logical remixes, grades/Kanken/radicals & live FSRS confidence)
  'poster',
  'reference-ui.css',
  'drift-layer.css',
  'drift-layer.js',
  // 宙, the first screen's sky over the drift layer: its mount, loaded by index.html, and the engine it loads
  'sky',
  'study-engine-adapter.mjs',
  'shared-study-content.mjs',
  'shared-study-storage.mjs',
  'shared-study-runtime.mjs',
  'shared-study-preview-day.mjs',
  'shared-study-content-history.mjs',
  'shared-study-audio-preparation.mjs',
  'shared-study-audio-packs.mjs',
  'shared-study-presentation.mjs',
  // study pairing (ENGINE-ONE.3): the page-start module index.html loads, the pairing and its Settings block, the
  // paired host, and the sync lifecycle over the engine's own transport (under vendor/)
  'shared-study-boot.mjs',
  'shared-study-pairing.mjs',
  'shared-study-paired-host.mjs',
  'shared-study-sync.mjs',
  'review-caller.mjs',
  'help-relevance.mjs',
  'journey-lifecycle.mjs',
  'm4-quest.mjs',
  'm4-worldcraft.mjs',
  'worldcraft-view.mjs',
  'worldcraft-host.mjs',
  'worldcraft.css',
  // Passage preview (prototype): the screen, and the two models it runs (m4-worldcraft.mjs is listed once, above)
  'passage-view.mjs',
  'passage-view.css',
  'm4-passage.mjs',
  'decks/context-dense/mount.js',
  'decks/context-dense/engine.js',
  'decks/context-dense/deck.json',
  'decks/context-dense/context-deck.css',
  'decks/context-dense/standalone.html',
  'decks/context-dense/basic.tsv',
  'decks/context-dense/english.json',
  'decks/context-dense/ruby.json',
  'decks/player/engine.js',
  'decks/player/quick-answer.js',
  'decks/player/mount.js',
  'decks/player/shared-mount.mjs',
  'decks/player/shared-frame.mjs',
  'decks/player/shared-frame.html',
  'decks/player/card-keys.mjs',
  'decks/player/room-skin.mjs',
  'decks/player/room-skin.css',
  'decks/player/player.css',
  'decks/player/host.js',
  'decks/personal/engine.mjs',
  'decks/personal/mount.mjs',
  'decks/personal/schema.mjs',
  'decks/personal/host-bridge.mjs',
  'decks/personal/enrichment.mjs',
  'decks/personal/store.mjs',
  'decks/personal/personal.css',
  'decks/kotoba-mine/deck.json',
  'decks/kotoba-mcd/deck.json',
  'decks/kotoba-mine/tokens.json',
  'decks/kotoba-mcd/tokens.json',
  'decks/n2/deck.json',
  'decks/n2/tokens.json',
  'decks/n1/deck.json',
  'decks/n1/tokens.json',
  'decks/senmon/deck.json',
  'decks/senmon/tokens.json',
  'decks/kotoba-master/deck.json',
  'decks/kotoba-master/tokens.json',
  'decks/word-notes.json',
  'data',
  'vendor',
];

export function assetFilesUnder(path) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) throw new Error(`Refusing an asset symlink: ${path}`);
  if (stat.isFile()) return [path];
  if (!stat.isDirectory()) throw new Error(`Unsupported asset: ${path}`);
  return readdirSync(path)
    .sort()
    .filter((name) => name !== '.DS_Store' && name !== 'Thumbs.db')
    .flatMap((name) => assetFilesUnder(join(path, name)));
}

/** Assembly and source verification share the complete required runtime set. */
export function corridorAssetFiles(source) {
  for (const path of CORRIDOR_REQUIRED_ROOTS) {
    if (!existsSync(join(source, path))) throw new Error(`Missing required asset: ${path}`);
  }
  const roots = [
    ...CORRIDOR_REQUIRED_ROOTS,
    ...(existsSync(join(source, 'audio')) ? ['audio'] : []),
  ];
  return roots
    .flatMap((path) => assetFilesUnder(join(source, path)))
    .filter((file) => !EXCLUDED_RUNTIME_ASSETS.has(relative(source, file).split(sep).join('/')))
    .sort();
}
