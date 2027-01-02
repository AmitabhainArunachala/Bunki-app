/* 回廊's service worker: a successful install includes the complete boot core
 * and no bundled font. Each font is verified and cached the first time a page
 * requests it. Activation drops an older version's boot assets and keeps its
 * fonts. A background fill copies those whose digests match this release,
 * removes each older font once it is copied or known not to match, then
 * fetches the rest a few at a time. A stopped worker resumes the fill on its
 * next fetch. The fill holds no install, activation or update promise, and a
 * font it cannot get is left for its first request, so offline type is
 * complete only once the fill or the pages have fetched it.
 *
 * The boot shell and data stay on one installed version, online or offline.
 * A new worker waits until the old app's windows are closed, or until the only
 * one that is open asks it to take over (modules/app-update.mjs);
 * a failed or incomplete install cannot replace the working boot cache.
 * Lazy content is verified against that installed generation before use.
 * This is not a complete offline
 * article/audio download, and storage can still be evicted by the browser.
 *
 * The learner's record never passes through here — it lives in
 * localStorage/IndexedDB, outside HTTP caching entirely. */

// The release builder prepends the SHA-256 of its sorted source asset paths
// and digests. Every packaged change then gets a distinct atomic boot cache.
// Unstaged development installs retain an explicit manually bumped fallback.
const DEVELOPMENT_VERSION = 'kairo-v17-dev';
const assetVersion = self.KAIRO_ASSET_VERSION;
if (
  assetVersion !== undefined &&
  (typeof assetVersion !== 'string' || !/^[a-f0-9]{64}$/.test(assetVersion))
) {
  throw new Error('KAIRO_ASSET_VERSION must be a lowercase SHA-256 digest');
}
const VERSION = assetVersion === undefined ? DEVELOPMENT_VERSION : `kairo-${assetVersion}`;
const SCOPE = self.registration.scope;
const CACHE_PREFIX = `kairo:${SCOPE}:`;
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;
const DICT_V2_CACHE_PREFIX = `kairo-dict-v2:${SCOPE}:`;
const DICT_V2_CONTROL_CACHE = `kairo-dict-control-v2:${SCOPE}`;
const DICT_V2_CONTROL_URL = new URL('__kairo_dict_v2_control__.json', SCOPE).href;
const DICT_V2_CHANNEL = 'nsrs-offline-dict/v2';
const UPDATE_CHANNEL = 'kairo-sw/update/v1';
const DICT_V2_STAGE_LANES = 6;
const DICT_V2_MAX_SHARD_JSON = 1500000;
const DICT_V2_MAX_CORE_CHUNK_JSON = 1200000;
const DICT_V2_ASSET_PATH_RE =
  /^data\/shared-study\/dictionary-v2\/(?:manifest\.json|(?:core|shards)\/[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.json\.gz)$/;
const STAMPED = assetVersion !== undefined;
// Candidate previews (r2.dev, never the live site) keep no copy: each open shows the latest push.
// A worker that finds itself there drops every generation of this scope, lets go, and reloads the
// windows an older worker was serving, so a phone that saved an earlier build is freed by one visit.
const PREVIEW_HOST = /\.r2\.dev$/i.test(new URL(SCOPE).hostname);
const IDENTITY_PATH = 'build-identity.json';
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MAX_MANIFEST_FILES = 100000;
const DIGEST = /^[a-f0-9]{64}$/;
const FONT_FILL_LANES = 4;
const SHELL = [
  '.',
  'index.html',
  'fonts.css',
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
  'word-art.css',
  // the two bars that frame every page; one layer, linked last by index.html
  'bars.css',
  'print/ink-hoku-nami.png',
  'corridor.js',
  // G3 — the eleven seams corridor.js imports at boot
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
  'modules/learner.mjs',
  'modules/drift.mjs',
  'modules/library.mjs',
  // the second encounter's leaves, index and evidence travel with the install
  'modules/paper-quest.mjs',
  'modules/room-host.mjs',
  'modules/rooms/page-light/index.mjs',
  'modules/page-light.mjs',
  'modules/second-encounter.mjs',
  'modules/reading-leaves.mjs',
  'modules/reading-light.mjs',
  'modules/reading-invitation.mjs',
  'modules/encounter-library.mjs',
  'modules/encounter-evidence.mjs',
  'modules/encounter-pairs.mjs',
  'data/encounter-index.json',
  'modules/teacher.mjs',
  // the one vocabulary of the voice: corridor.js imports it at boot too (its lines show with no voice layer as well)
  'modules/voice-lines.mjs',
  'modules/srs-ui-copy.mjs',
  'modules/study-day.mjs',
  'modules/app-update.mjs',
  'modules/art-entry.mjs',
  'modules/entry-words.mjs',
  // the one door to the scheduler: srs-core and ts-fsrs under Anki's study day and steps
  'modules/srs-days.mjs',
  // PR-6 & PR-6.5 & PR-7 canonical sheet & stroke leaves
  'modules/host.mjs',
  'modules/kanji-parts.mjs',
  'modules/lexical-relations.mjs',
  'modules/stroke-player.mjs',
  'modules/kanji-sheet.mjs',
  'modules/word-sheet.mjs',
  'modules/pinned-word-study.mjs',
  'modules/cloze-annotation-guard.mjs',
  'modules/kanji-in-word.mjs',
  'modules/study-doors.mjs',
  'modules/kanji-example-words.mjs',
  'modules/word-guide.mjs',
  'modules/article-words.mjs',
  'modules/day-articles.mjs',
  // the pictures' record only: a picture is fetched, and then kept, when its word is opened
  'modules/word-art.mjs',
  'word-art/index.json',
  'maintenance/report-client.js',
  'maintenance/report-client.css',
  'register.css',
  'reading-controller.mjs',
  'teacher-context.mjs',
  'teacher-drafts.mjs',
  'teacher-draft-controller.mjs',
  'sentence-drafts.mjs',
  'sentence-draft-controller.mjs',
  'sentence-practice.mjs',
  'reading-position.mjs',
  'feed-controller.mjs',
  'assessment-controller.mjs',
  'assessment-v2-controller.mjs',
  'assessment-learning.mjs',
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
  'corridor-ink.js',
  'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
  // the one schedule owner every deck, review and practice asks
  'vendor/shared-study-engine/client/vendor/srs-core.mjs',
  // HOOKS r8: the one review caller, W3's help-relevance rule and its catalog, installed beside it
  'review-caller.mjs',
  'help-relevance.mjs',
  'data/help-relevance-catalog.json',
  // HOOKS r8 rev 3.2 §7: the journey's lifecycle, switched by JOURNEY_WRITES
  'journey-lifecycle.mjs',
  // M4 v0: the quest adapter, imported beside the lifecycle when the switch is ON
  'm4-quest.mjs',
  // Worldcraft preview (2026-11-10): the door on 職 / 識 / 織 loads these on its first press
  'm4-worldcraft.mjs',
  'worldcraft-view.mjs',
  'worldcraft-host.mjs',
  'worldcraft.css',
  'dictionary-worker.js',
  'skip-core.js',
  'skip-ui.js',
  'skip-ui.css',
  'data/share_alike/skip.json',
  'drift-layer.css',
  'drift-layer.js',
  // 宙's mount, a boot script of index.html; the engine and its data load only where the sky shows, and offline
  // without them the mount gives the old first screen back
  'sky/mount.mjs',
  'sky/night-door.mjs',
  // Without GPU drawing, the Star chart is the only browsable family map.
  // Its two JSON sources are already installed. Keep the 3D scenes lazy.
  'sky/star7/chart-still.mjs',
  'sky/star7/chart-shelf.mjs',
  'sky/star7/night-index.mjs',
  'sky/star7/chart-ink.mjs',
  // the print look's reader (an article's pigments, the old first screen's word inks), a boot script of index.html;
  // its plates (print/) are verified and cached on first use like any release asset
  'print-look.mjs',
  // the look seal on every page, a boot script of index.html
  'look-seal.js',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'reference-core.js',
  'reference-ui.js',
  'kanji-structure.js',
  'kanji-family.js',
  'kanji-course.js',
  'kanji-world-encounter.mjs',
  'kanji-world-encounter.css',
  'kanji-world/rajomon-content.json',
  // The scene itself (kanji-world/rajomon-r1.png, 5 MB) is NOT precached, for the
  // tokens' reason (A52): it ships as a required release asset the fetch handler
  // verifies and caches on first use, and the encounter names an unavailable scene.
  'data/share_alike/kanji-structure.json',
  'data/share_alike/kanji-family.json',
  'reference-ui.css',
  'data/share_alike/reference-extra.json',
  'data/share_alike/kkld.json',
  // 単語帳 opens offline from install, like the context deck
  // 集中道場 › デッキ opens offline from install
  'decks/player/engine.js',
  'decks/player/quick-answer.js',
  'decks/player/mount.js',
  'decks/player/shared-mount.mjs',
  'decks/player/shared-frame.html',
  'decks/player/shared-frame.mjs',
  // the Study Room's skin installs with its frame: a phone on one generation never asks the network for another's
  'decks/player/card-keys.mjs',
  'decks/player/room-skin.mjs',
  'decks/player/room-skin.css',
  'modules/grammar-definition.mjs',
  'shared-study-content.mjs',
  // index.html loads the study pairing's page-start module before corridor.js: a paired device must find it offline
  // too, or its Learn routes would fall back to the old player unseen. The parent-window shared-study mount, host,
  // sync and explicit voice closure are precached here too so a first visit opened before clients.claim() completes
  // never 503s on shared-mount.mjs after the server stops (while iframe app.mjs, shared-study JSON data and fonts
  // remain lazy verified assets).
  'shared-study-boot.mjs',
  'shared-study-runtime.mjs',
  'shared-study-preview-day.mjs',
  'shared-study-content-history.mjs',
  'shared-study-presentation.mjs',
  'shared-study-storage.mjs',
  'shared-study-pairing.mjs',
  'shared-study-paired-host.mjs',
  'shared-study-sync.mjs',
  'shared-study-audio-packs.mjs',
  'shared-study-audio-preparation.mjs',
  'study-engine-adapter.mjs',
  'modules/shared-study-voice.mjs',
  'modules/voice-layer.mjs',
  'modules/voice-level.mjs',
  'modules/voice-readings.mjs',
  'modules/voice-seam.mjs',
  'modules/voice-client.mjs',
  'modules/voice-bands.mjs',
  'modules/voice-clip-store.mjs',
  'modules/card-audio.mjs',
  'modules/read-selection.mjs',
  'modules/voice-tone.mjs',
  'modules/reader-pocket.mjs',
  'modules/live-voice-bridge.mjs',
  'modules/nihongo-speech/audio/speak-keys.mjs',
  'modules/nihongo-speech/audio/speech-input.mjs',
  'modules/nihongo-speech/audio/speech-player.mjs',
  'modules/nihongo-speech/audio/speech-queue.mjs',
  'modules/nihongo-speech/audio/speech-text.mjs',
  'modules/nihongo-speech/schema/event.mjs',
  'vendor/shared-study-engine/client/app/accepted-audio-export.mjs',
  'vendor/shared-study-engine/client/app/accepted-audio-host.mjs',
  'vendor/shared-study-engine/client/app/audio-pack-admission.mjs',
  'vendor/shared-study-engine/client/app/audio-pack-manager.mjs',
  'vendor/shared-study-engine/client/app/audio-pack-source.mjs',
  'vendor/shared-study-engine/client/app/audio-release.mjs',
  'vendor/shared-study-engine/client/app/audio-resources.mjs',
  'vendor/shared-study-engine/client/app/browser-audio-pack-host.mjs',
  'vendor/shared-study-engine/client/app/corpus-inventory.mjs',
  'vendor/shared-study-engine/client/app/local-budget.mjs',
  'vendor/shared-study-engine/client/app/private-audio-demand.mjs',
  'vendor/shared-study-engine/client/app/prod-native-sync.mjs',
  'vendor/shared-study-engine/client/app/study-audio.mjs',
  'vendor/shared-study-engine/client/audio/accepted-demand.mjs',
  'vendor/shared-study-engine/client/audio/card-speech-plan.mjs',
  'vendor/shared-study-engine/client/audio/on-demand-speech.mjs',
  'vendor/shared-study-engine/client/audio/speech-input.mjs',
  'vendor/shared-study-engine/client/audio/voice-lines.mjs',
  'vendor/shared-study-engine/client/engine.mjs',
  'vendor/shared-study-engine/client/materializer.mjs',
  'vendor/shared-study-engine/client/permit-request.mjs',
  'vendor/shared-study-engine/client/player/backlog-order.mjs',
  'vendor/shared-study-engine/client/player/content-ready.mjs',
  'vendor/shared-study-engine/client/player/hesitation-v2.mjs',
  'vendor/shared-study-engine/client/player/intent-journal.mjs',
  'vendor/shared-study-engine/client/player/local-canonical.mjs',
  'vendor/shared-study-engine/client/player/manual-cards.mjs',
  'vendor/shared-study-engine/client/player/passage-reading-evidence.mjs',
  'vendor/shared-study-engine/client/player/passage-reading-rules.mjs',
  'vendor/shared-study-engine/client/player/projection-view.mjs',
  'vendor/shared-study-engine/client/player/reading-encounters.mjs',
  'vendor/shared-study-engine/client/player/replica-backend.mjs',
  'vendor/shared-study-engine/client/player/rest-day-evidence.mjs',
  'vendor/shared-study-engine/client/player/study-sessions.mjs',
  'vendor/shared-study-engine/client/replay.mjs',
  'vendor/shared-study-engine/client/schema/event.mjs',
  'vendor/shared-study-engine/client/storage/audio-pack-indexeddb.mjs',
  'vendor/shared-study-engine/client/storage/indexeddb.mjs',
  'vendor/shared-study-engine/client/storage/memory.mjs',
  'vendor/shared-study-engine/client/storage/read-ownership.mjs',
  'vendor/shared-study-engine/client/storage/snapshot-delta.mjs',
  'vendor/shared-study-engine/client/store.mjs',
  'vendor/shared-study-engine/client/sync-compatibility.mjs',
  'vendor/shared-study-engine/client/sync.mjs',
  'vendor/shared-study-engine/client/vendor/engine.js',
  'vendor/shared-study-engine/client/vendor/fsrs-pin.json',
  'prototype-layer.mjs',
  'whats-new.mjs',
  'prototype-layer.css',
  'print/washi-soft.webp',
  'print/konshi.webp',
  'print/bokashi-block.webp',
  'print/bokashi-ai.webp',
  'print/bokashi-sumi.webp',
  'poster/poster-app.mjs',
  'poster/poster-canvas.mjs',
  'poster/poster-data.mjs',
  'poster/poster-games.mjs',
  'poster/poster-practice.mjs',
  'poster/poster.css',
  'living-world/lw-foley.mjs',
  'living-world/lw-data.mjs',
  // the room behind "Parts and practice" opens without a connection too; its pictures stay on demand
  'living-world/lw-modal.mjs',
  'living-world/lw-gl.mjs',
  'living-world/lw-strokes.mjs',
  'living-world/lw-particles.mjs',
  'living-world/lw.css',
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
  'decks/player/player.css',
  'modules/rooms/films/films.css',
  'decks/player/host.js',
  // …with what mount.js fetches at load, so a first visit then offline still opens a deck
  'data/fsrs-pin.json',
  // Private data lives in IndexedDB; only the reader and scheduler are cached.
  'decks/personal/mount.mjs',
  'decks/personal/engine.mjs',
  'decks/personal/schema.mjs',
  'decks/personal/enrichment.mjs',
  'decks/personal/host-bridge.mjs',
  'decks/personal/store.mjs',
  'decks/personal/personal.css',
  // The answer's shared dictionary and remember-list doors work on first
  // offline use after installation. Full dictionary shards remain on demand.
  'data/proprietary_safe/kanken.json',
  'data/proprietary_safe/sem.json',
  'data/share_alike/kanji.json',
  'data/share_alike/words.json',
  'data/share_alike/idioms.json',
  'data/share_alike/dict.json',
  'data/share_alike/strokes.json',
  'data/share_alike/radicals214.json',
  'data/original/grammar-v11.json',
  // PR-7 canonical KanjiSheet (5,477 Wall + Books & Dictionaries) & WordSheet (V14 Near + Official 文化庁) offline data
  'sky/star7/wall.json',
  'data/share_alike/kanji-indexes.json',
  'data/share_alike/near.json',
  'data/share_alike/sky.json',
  'data/proprietary_safe/sky-sem.json',
  'data/gov_cc_by/iji-dokun/in-the-sky.json',
  'data/gov_cc_by/iji-dokun/entries.json',
  'sky/star6/sky-stars.json',
  'decks/kotoba-mine/deck.json',
  'decks/kotoba-mcd/deck.json',
  'decks/n2/deck.json',
  'decks/n1/deck.json',
  'decks/senmon/deck.json',
  'decks/kotoba-master/deck.json',
  // Their tokens side files (deck.tokens) are NOT precached: the fetch handler verifies
  // and caches them on first use, so the back's tap targets work offline after one sitting while
  // the install stays light (A52).
  'decks/context-dense/mount.js',
  'decks/context-dense/engine.js',
  'decks/context-dense/deck.json',
  'decks/context-dense/context-deck.css',
  'decks/context-dense/standalone.html',
  'data/share_alike/radical-strokes.json',
  'data/original/radical-alikes.json',
];

// Keep this in step with boot()'s awaited data and scheduler import. Testing
// installs from an inert page, then starts Corridor for the first time
// offline: an ordinary online visit would hide a missing prerequisite.
const BOOT_DATA = [
  // The reader checks this roster on every cold start. A first visit can
  // finish its fetch before the worker controls the page. Bind the index to
  // the same verified install as the article catalog. Clips stay on demand.
  'audio/article-narration.json',
  'data/manifest.json',
  'data/assessment/catalog.json',
  'data/assessment/sources.json',
  'data/fsrs-pin.json',
  'data/articles/index.json',
  'data/catalog-english.json',
  'data/proprietary_safe/kanken.json',
  'data/proprietary_safe/sem.json',
  'data/share_alike/kanji.json',
  'data/share_alike/words.json',
  'data/share_alike/idioms.json',
  'data/share_alike/dict.json',
  'data/share_alike/strokes.json',
  'data/share_alike/radicals214.json',
  'data/original/grammar-v11.json',
  // PR-7 canonical KanjiSheet (5,477 Wall + Books & Dictionaries) & WordSheet (V14 Near + Official 文化庁) offline data
  'sky/star7/wall.json',
  'data/share_alike/kanji-indexes.json',
  'data/share_alike/near.json',
  'data/share_alike/sky.json',
  'data/proprietary_safe/sky-sem.json',
  'data/gov_cc_by/iji-dokun/in-the-sky.json',
  'data/gov_cc_by/iji-dokun/entries.json',
  'sky/star6/sky-stars.json',
  'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
  'modules/reading-core.mjs',
  'modules/feed-core.mjs',
  'modules/assessment-core.mjs',
  'modules/learning-core.mjs',
  'modules/record-core.mjs',
  // corridor.js imports device-voice.mjs at boot; first offline launch needs it.
  'device-voice.mjs',
  // The voice layer is loaded beside the app at boot (corridor.js). Offline it is what plays an article's own recording
  // and says in words why nothing else can be voiced, so it and everything it imports travel with the install. Offline it
  // also plays every clip this device has kept (voice-clip-store.mjs).
  'modules/voice-layer.mjs',
  'modules/read-selection.mjs',
  'modules/voice-tone.mjs',
  'modules/voice-bands.mjs',
  'modules/card-audio.mjs',
  'modules/save-places.mjs',
  'modules/voice-level.mjs',
  'modules/voice-readings.mjs',
  'modules/voice-seam.mjs',
  'modules/voice-client.mjs',
  'modules/voice-clip-store.mjs',
  'modules/reader-pocket.mjs',
  'modules/nihongo-speech/audio/speech-text.mjs',
  'modules/nihongo-speech/audio/speech-queue.mjs',
  'modules/nihongo-speech/audio/speech-player.mjs',
  'modules/nihongo-speech/audio/speech-input.mjs',
  'modules/nihongo-speech/audio/speak-keys.mjs',
  'modules/nihongo-speech/schema/event.mjs',
];
// The guided session (S.view 'guided') is imported only when its door is pressed, so an install
// that stopped at the boot core left the room unable to open offline unless it had been opened
// online first. Its modules, styles and set index travel with the install; its question sets and
// sprite sheet are read from the release manifest (every file under guided/ but the provenance
// note), so a new set needs no edit here.
const GUIDED_ROOM = [
  'guided-session.mjs',
  'guided-session-engine.mjs',
  'guided-session-content.mjs',
  'guided-session.css',
  'guided-moments.mjs',
  'guided-moments.css',
  'guided/sets/index.json',
];
// 話す · Speak is imported only when its door is pressed too, "loaded like the guided session" (corridor.js, track C):
// its module, its core and its styles travel with the install, so the room opens offline, where it plays and shadows
// kept lines (676a4754), without having been opened online first.
const SPEAK_ROOM = [
  'speak.js',
  'speak-core.mjs',
  'rooms/speak.css',
];
const guidedAsset = (path) => path.startsWith('guided/') && !path.endsWith('.md');
// Shared study modules/content are verified and cached on first bound use.
// Shared fonts use the same verified reuse path, but are fetched lazily rather
// than joining every ordinary Bunki installation's background download.
const backgroundFontAsset = (path) => /^fonts\/[^/]+\.woff2$/.test(path);
const fontAsset = (path) => backgroundFontAsset(path) || /^vendor\/shared-study-engine\/client\/app\/fonts\/[^/]+\.woff2$/.test(path);
const fontUrl = (url) => url.startsWith(SCOPE) && fontAsset(url.slice(SCOPE.length));
const candidateAsset = (path) => path.startsWith('data/articles/library-candidates/');
const audioAsset = (path) => path.startsWith('audio/');
const preservedLazyAsset = (path) =>
  (audioAsset(path) || path.startsWith('data/articles/')) && !candidateAsset(path);
// After an actual shared-frame.html entry (PIN_TAB / STAGE), verify and warm the
// lazy shared-study frame runtime + top-level pinned JSONs into CACHE_NAME so a
// first-visit iframe that loaded before clients.claim() still reopens offline when
// the server stops — while keeping install/activate lazy and fonts on-demand (R5-19).
const sharedStudyRuntimeAsset = (path) =>
  path === 'data/shared-study-content.json' ||
  path === 'data/grammar-definitions-ja.json' ||
  (path.startsWith('vendor/shared-study-engine/') && !fontAsset(path) && !path.endsWith('.md')) ||
  /^data\/shared-study\/[^/]+\.json$/.test(path);
const BYTE_RANGE_RE = /^bytes=(?:(\d+)-(\d*)|-(\d+))$/iu;
const STRONG_ETAG_RE = /^"[\x21\x23-\x7e\x80-\xff]*"$/u;
const HTTP_DATE_RE =
  /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2} \d{2}:\d{2}:\d{2} GMT|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (?: \d|\d{2}) \d{2}:\d{2}:\d{2} \d{4})$/u;
const PRECACHE_URLS = new Set(
  [...SHELL, ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM].map((path) => new URL(path, SCOPE).href),
);

const assetUrl = (path) => new URL(path.split('/').map(encodeURIComponent).join('/'), SCOPE).href;
const IDENTITY_URL = assetUrl(IDENTITY_PATH);
const WORKER_URL = assetUrl('sw.js');
let installedRelease;

async function digest(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Bound response consumption before allocating the final buffer. Manifest
 * lengths describe decoded file bytes, not HTTP compression or range bytes. */
async function readBytes(response, limit) {
  if (response.status !== 200 || response.redirected) throw new Error('asset response unavailable');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('asset body unavailable');
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw new Error('asset exceeds declared length');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function responseFromBytes(response, bytes) {
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.set('content-length', String(bytes.byteLength));
  return new Response(bytes, { status: 200, headers });
}

function matchesIfRange(response, ifRangeHeader) {
  if (ifRangeHeader === null || ifRangeHeader === undefined) return true;
  if (typeof ifRangeHeader !== 'string') return false;
  const trimmed = ifRangeHeader.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('"') || /^w\//iu.test(trimmed)) {
    if (!STRONG_ETAG_RE.test(trimmed)) return false;
    const etag = response.headers?.get?.('etag')?.trim() ?? '';
    return STRONG_ETAG_RE.test(etag) && etag === trimmed;
  }
  const lastModified = response.headers?.get?.('last-modified')?.trim() ?? '';
  if (!lastModified || trimmed !== lastModified) return false;
  return HTTP_DATE_RE.test(trimmed) && Number.isFinite(Date.parse(trimmed));
}

function fullBodyRequest(request, targetUrl) {
  const headers = new Headers(request.headers || undefined);
  headers.delete('range');
  headers.delete('if-range');
  return new Request(targetUrl, { headers });
}

function parseByteRange(header, total) {
  if (typeof header !== 'string') return null;
  const match = BYTE_RANGE_RE.exec(header.trim());
  if (!match) return null;
  if (total === 0) return null;
  if (match[3] !== undefined) {
    const suffix = Number(match[3]);
    if (!Number.isSafeInteger(suffix)) return null;
    if (suffix === 0) return { unsatisfiable: true };
    return { start: Math.max(0, total - suffix), end: total - 1 };
  }
  const start = Number(match[1]);
  const rawEnd = match[2] === '' ? total - 1 : Number(match[2]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(rawEnd)) return null;
  if (start >= total || rawEnd < start) return { unsatisfiable: true };
  return { start, end: Math.min(rawEnd, total - 1) };
}

async function rangeResponse(response, rangeHeader, ifRangeHeader = null) {
  if (!response || response.status !== 200 || typeof rangeHeader !== 'string') return response;
  if (!BYTE_RANGE_RE.test(rangeHeader.trim())) return response;
  if (!matchesIfRange(response, ifRangeHeader)) return response;
  const buffer = await response.arrayBuffer();
  const total = buffer.byteLength;
  const parsed = parseByteRange(rangeHeader, total);
  if (!parsed) {
    const headers = new Headers(response.headers);
    headers.delete('content-encoding');
    headers.set('content-length', String(total));
    return new Response(buffer, { status: 200, statusText: response.statusText, headers });
  }
  if (parsed.unsatisfiable) {
    return new Response(null, {
      status: 416,
      statusText: 'Range Not Satisfiable',
      headers: new Headers({
        'accept-ranges': 'bytes',
        'content-range': `bytes */${total}`,
        'content-length': '0',
      }),
    });
  }
  const slice = buffer.slice(parsed.start, parsed.end + 1);
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.set('accept-ranges', 'bytes');
  headers.set('content-range', `bytes ${parsed.start}-${parsed.end}/${total}`);
  headers.set('content-length', String(slice.byteLength));
  return new Response(slice, { status: 206, statusText: 'Partial Content', headers });
}

async function verifiedResponse(response, entry) {
  const bytes = await readBytes(response, entry.bytes);
  if (bytes.byteLength !== entry.bytes || (await digest(bytes)) !== entry.sha256) {
    throw new Error('asset does not belong to installed release');
  }
  return responseFromBytes(response, bytes);
}

function networkAsset(url) {
  // Static assets have no account/credential authority. Request complete
  // bodies even for a media range request, because a partial response cannot
  // prove the file's digest. Cached/verified audio responses are then sliced
  // to 206 Partial Content when the caller asked for a byte range.
  return fetch(new Request(url, { cache: 'no-store', credentials: 'omit', redirect: 'error' }));
}

/** Validate both manifest digests. Its declared source stamp alone is not a
 * trust anchor: reconstruct the builder's sorted unstamped input digest.
 * 404.html is a derived index copy; sw.js is the sole stamped source file. */
async function validateRelease(identityResponse, workerResponse) {
  if (!identityResponse || !workerResponse) throw new Error('installed release identity missing');
  const identityBytes = await readBytes(identityResponse, MAX_MANIFEST_BYTES);
  const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(identityBytes));
  if (
    manifest.schemaVersion !== 1 ||
    manifest.product !== 'KAIRO' ||
    manifest.sourceAssetSha256 !== assetVersion ||
    !DIGEST.test(manifest.artifactSha256) ||
    !Array.isArray(manifest.files) ||
    !manifest.files.length ||
    manifest.files.length > MAX_MANIFEST_FILES
  ) {
    throw new Error('unsupported or mismatched release manifest');
  }
  const entries = new Map();
  for (const entry of manifest.files) {
    if (
      !entry ||
      Object.keys(entry).length !== 3 ||
      typeof entry.path !== 'string' ||
      !entry.path ||
      entry.path.length > 2048 ||
      entry.path.includes('\\') ||
      Array.from(entry.path).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) ||
      entry.path.split('/').some((part) => !part || part === '.' || part === '..') ||
      entry.path === IDENTITY_PATH ||
      !Number.isSafeInteger(entry.bytes) ||
      entry.bytes < 0 ||
      !DIGEST.test(entry.sha256)
    ) {
      throw new Error('invalid release file entry');
    }
    const url = assetUrl(entry.path);
    if (entries.has(url)) throw new Error('duplicate release file entry');
    entries.set(url, entry);
  }
  if (
    (await digest(new TextEncoder().encode(JSON.stringify(manifest.files)))) !==
    manifest.artifactSha256
  ) {
    throw new Error('release file manifest digest mismatch');
  }
  const index = entries.get(assetUrl('index.html'));
  const fallback = entries.get(assetUrl('404.html'));
  const worker = entries.get(WORKER_URL);
  if (
    !index ||
    !fallback ||
    !worker ||
    fallback.sha256 !== index.sha256 ||
    fallback.bytes !== index.bytes
  )
    throw new Error('release bootstrap entries missing or inconsistent');
  const verifiedWorker = await verifiedResponse(workerResponse, worker);
  const workerText = await verifiedWorker.clone().text();
  const stamp = workerText.match(/^self\.KAIRO_ASSET_VERSION = (["'])([a-f0-9]{64})\1;\n/);
  if (!stamp || stamp[2] !== assetVersion) throw new Error('release worker stamp mismatch');
  const unstampedHash = await digest(new TextEncoder().encode(workerText.slice(stamp[0].length)));
  const inputs = manifest.files
    .filter((entry) => entry.path !== '404.html')
    .map((entry) => ({
      path: entry.path,
      sha256: entry.path === 'sw.js' ? unstampedHash : entry.sha256,
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if ((await digest(new TextEncoder().encode(JSON.stringify(inputs)))) !== assetVersion) {
    throw new Error('release source digest mismatch');
  }
  for (const path of [...SHELL.filter((path) => path !== '.'), ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM]) {
    if (!entries.has(assetUrl(path))) throw new Error(`release boot entry missing: ${path}`);
  }
  return {
    entries,
    identity: responseFromBytes(identityResponse, identityBytes),
    worker: verifiedWorker,
  };
}

async function readInstalledRelease(cache) {
  if (!installedRelease) {
    installedRelease = Promise.all([cache.match(IDENTITY_URL), cache.match(WORKER_URL)]).then(
      ([identity, worker]) => validateRelease(identity, worker),
    );
    // Eviction/corruption must fail closed, but a later repaired cache may retry.
    installedRelease.catch(() => {
      installedRelease = undefined;
    });
  }
  return installedRelease;
}

function requiredBootUrls(release) {
  const guided = [...release.entries.values()].map((entry) => entry.path).filter(guidedAsset);
  return [
    ...new Set(
      [...SHELL.filter((path) => path !== '.'), ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM, ...guided].map(
        assetUrl,
      ),
    ),
  ];
}

function isScopeClient(client) {
  if (!client || typeof client !== 'object') return false;
  if (typeof client.url === 'string') return client.url.startsWith(SCOPE);
  return typeof client.id === 'string' && client.id.length > 0;
}

async function scopeWindowClients() {
  if (typeof self.clients?.matchAll !== 'function') return null;
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    return clients.filter((client) =>
      typeof client?.url === 'string' ? client.url.startsWith(SCOPE) : true,
    );
  } catch {
    return null;
  }
}

async function broadcastUpdateEvent(eventName) {
  const clients = await scopeWindowClients();
  if (!clients?.length) return;
  const payload = {
    type: UPDATE_CHANNEL,
    event: eventName,
    version: VERSION,
    assetVersion: assetVersion ?? null,
    stamped: STAMPED,
    cacheName: CACHE_NAME,
  };
  for (const client of clients) {
    try {
      client.postMessage(payload);
    } catch { /* Delivery is best effort; clients may close mid-handoff. */ }
  }
}

/** Verify on-disk boot-core integrity before any returning-tab activation handoff.
 *  Never trust a stale in-memory installedRelease across potential cache eviction. */
async function verifyInstalledBootCore() {
  const names = await caches.keys().catch(() => []);
  if (!names.includes(CACHE_NAME)) {
    installedRelease = undefined;
    return { ready: false, missing: [IDENTITY_PATH] };
  }
  const cache = await caches.open(CACHE_NAME);
  if (!STAMPED) {
    const present = new Set((await cache.keys()).map((request) => request.url));
    const missing = [...PRECACHE_URLS]
      .filter((url) => !present.has(url))
      .map((url) => (url.startsWith(SCOPE) ? url.slice(SCOPE.length) : url));
    return { ready: missing.length === 0, missing };
  }
  let release;
  try {
    const [identity, worker] = await Promise.all([
      cache.match(IDENTITY_URL),
      cache.match(WORKER_URL),
    ]);
    release = await validateRelease(identity, worker);
  } catch {
    installedRelease = undefined;
    return { ready: false, missing: [IDENTITY_PATH, 'sw.js'] };
  }
  const present = new Set((await cache.keys()).map((request) => request.url));
  const required = [...requiredBootUrls(release), IDENTITY_URL, WORKER_URL];
  const missing = required
    .filter((url) => !present.has(url))
    .map((url) => (url.startsWith(SCOPE) ? url.slice(SCOPE.length) : url));
  if (missing.length > 0) {
    installedRelease = undefined;
    return { ready: false, missing };
  }
  // A cache key can survive replacement of its body. Check the same bytes
  // as install before reporting readiness or handing off the old generation.
  // Bound simultaneous reads, especially for large article and dictionary data.
  // validateRelease already verified these two responses.
  const remaining = required.filter((url) => url !== IDENTITY_URL && url !== WORKER_URL).values();
  const verifyNext = async () => {
    for (const url of remaining) {
      const entry = release.entries.get(url);
      try {
        await verifiedResponse(await cache.match(url), entry);
      } catch {
        missing.push(entry.path);
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, verifyNext));
  // A key read by an early lane can be evicted before the last one settles.
  if (!missing.length) {
    const held = new Set((await cache.keys()).map((request) => request.url));
    for (const url of required) {
      if (!held.has(url)) missing.push(url.slice(SCOPE.length));
    }
    if (!missing.length && !(await caches.keys()).includes(CACHE_NAME)) missing.push(IDENTITY_PATH);
  }
  if (missing.length) {
    installedRelease = undefined;
    return { ready: false, missing: missing.sort() };
  }
  installedRelease = Promise.resolve(release);
  return { ready: true, missing: [], release };
}

let activateUpdateFlight = null;

async function handleUpdateStatus(source) {
  if (!isScopeClient(source)) {
    return { type: UPDATE_CHANNEL, ok: false, error: 'unauthorized-client' };
  }
  const [boot, clients] = await Promise.all([verifyInstalledBootCore(), scopeWindowClients()]);
  return {
    type: UPDATE_CHANNEL,
    ok: true,
    version: VERSION,
    assetVersion: assetVersion ?? null,
    stamped: STAMPED,
    cacheName: CACHE_NAME,
    cacheReady: boot.ready,
    missing: boot.missing,
    scopeClientCount: clients ? clients.length : null,
  };
}

async function handleActivateUpdate(data, source) {
  if (!isScopeClient(source)) {
    return { type: UPDATE_CHANNEL, ok: false, activated: false, reason: 'unauthorized-client' };
  }
  if (data.expectedVersion !== undefined && data.expectedVersion !== VERSION) {
    return {
      type: UPDATE_CHANNEL,
      ok: false,
      activated: false,
      reason: 'version-mismatch',
      version: VERSION,
      assetVersion: assetVersion ?? null,
    };
  }
  if (
    data.expectedAssetVersion !== undefined &&
    data.expectedAssetVersion !== (assetVersion ?? null)
  ) {
    return {
      type: UPDATE_CHANNEL,
      ok: false,
      activated: false,
      reason: 'version-mismatch',
      version: VERSION,
      assetVersion: assetVersion ?? null,
    };
  }
  const boot = await verifyInstalledBootCore();
  if (!boot.ready) {
    return {
      type: UPDATE_CHANNEL,
      ok: false,
      activated: false,
      reason: 'cache-incomplete',
      missing: boot.missing,
      version: VERSION,
      assetVersion: assetVersion ?? null,
    };
  }
  // Check windows after the asynchronous scan, immediately before handoff.
  const force = data.force === true;
  const clients = await scopeWindowClients();
  if (!clients) {
    if (!force) {
      return {
        type: UPDATE_CHANNEL,
        ok: false,
        activated: false,
        reason: 'clients-unavailable',
        version: VERSION,
        assetVersion: assetVersion ?? null,
      };
    }
  } else if (!force) {
    const senderId = typeof source.id === 'string' && source.id ? source.id : null;
    const otherClients = senderId
      ? clients.filter((client) => client.id !== senderId)
      : clients;
    if (otherClients.length > 0) {
      return {
        type: UPDATE_CHANNEL,
        ok: false,
        activated: false,
        reason: 'other-clients-open',
        otherClientCount: otherClients.length,
        version: VERSION,
        assetVersion: assetVersion ?? null,
      };
    }
  }
  if (!activateUpdateFlight) {
    activateUpdateFlight = Promise.resolve()
      .then(() => self.skipWaiting())
      .catch((error) => {
        activateUpdateFlight = null;
        throw error;
      });
  }
  await activateUpdateFlight;
  return {
    type: UPDATE_CHANNEL,
    ok: true,
    activated: true,
    version: VERSION,
    assetVersion: assetVersion ?? null,
  };
}

async function retirePreviewWorker() {
  const ours = (await caches.keys()).filter((key) => key.includes(`:${SCOPE}`));
  await Promise.all(ours.map((key) => caches.delete(key)));
  await self.clients.claim();
  await self.registration.unregister();
  if (!ours.length) return; // nothing was saved here, so no window shows an old build
  const windows = await self.clients.matchAll({ type: 'window' });
  await Promise.all(windows.map((client) => client.navigate(client.url).catch(() => {})));
}

self.addEventListener('install', (event) => {
  if (PREVIEW_HOST) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    (async () => {
      if (!STAMPED) {
        // Explicit development fallback: no production generation guarantee.
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll([...PRECACHE_URLS].map((url) => new Request(url, { cache: 'reload' })));
        await broadcastUpdateEvent('UPDATE_WAITING');
        return;
      }
      const [identity, worker] = await Promise.all([
        networkAsset(IDENTITY_URL),
        networkAsset(WORKER_URL),
      ]);
      const release = await validateRelease(identity, worker);
      const urls = requiredBootUrls(release);
      const verified = await Promise.all(
        urls.map(async (url) => [
          url,
          await verifiedResponse(await networkAsset(url), release.entries.get(url)),
        ]),
      );
      verified.push([IDENTITY_URL, release.identity], [WORKER_URL, release.worker]);
      // No candidate entry is published until all mandatory bytes match. The
      // candidate is not active until every write commits; failed new caches
      // are removed without disturbing an existing generation of this identity.
      const existed = (await caches.keys()).includes(CACHE_NAME);
      const cache = await caches.open(CACHE_NAME);
      try {
        await Promise.all(verified.map(([url, response]) => cache.put(url, response.clone())));
      } catch (error) {
        if (!existed) await caches.delete(CACHE_NAME);
        throw error;
      }
      installedRelease = Promise.resolve(release);
      // Do not skipWaiting unconditionally: existing controlled windows keep their generation
      // until all tabs close or a returning tab completes a verified UPDATE_CHANNEL handoff.
      await broadcastUpdateEvent('UPDATE_WAITING');
    })(),
  );
});

// CacheStorage is origin-wide. Even another KAIRO installation on a
// different Pages subpath owns its own cache. Legacy unscoped keys are
// left alone because this worker cannot prove exclusive ownership.
const otherGenerations = () =>
  caches
    .keys()
    .then((keys) => keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME));

async function reusedFont(url, entry) {
  const names = await otherGenerations().catch(() => []);
  for (const name of names) {
    // drainGeneration can delete this name after keys(). A scoped match misses
    // without creating an empty replacement or searching another installation.
    const reused = await caches
      .match(url, { cacheName: name })
      .then((hit) => hit && verifiedResponse(hit, entry))
      .catch(() => undefined);
    if (reused) return reused;
  }
  return undefined;
}

// Bunki and the embedded Study player can ship identical WOFF2 shards under
// separate paths. Reuse only a manifest twin that verifies against Study's
// requested bytes. A cache hit needs neither an extra fetch nor a second copy.
async function hostFontForStudy(cache, release, entry) {
  const prefix = 'vendor/shared-study-engine/client/app/';
  const path = entry.path.slice(prefix.length);
  if (!backgroundFontAsset(path)) return;
  const url = assetUrl(path);
  const host = release.entries.get(url);
  if (!host || host.bytes !== entry.bytes || host.sha256 !== entry.sha256) return;
  try {
    const hit = await cache.match(url);
    if (hit) return await verifiedResponse(hit, entry);
  } catch {
    // An evicted or damaged copy must not suppress an older verified one.
  }
  return reusedFont(url, entry);
}

async function fetchedFont(url, entry) {
  return verifiedResponse(await networkAsset(url), entry);
}

async function pruneGeneration(name) {
  const source = await caches.open(name);
  const requests = await source.keys();
  const stale = requests.filter((request) => !fontUrl(request.url));
  await Promise.all(stale.map((request) => source.delete(request)));
  if (stale.length === requests.length) await caches.delete(name);
}

/** Only a generation activation has pruned to its fonts is drained: a newer
 * generation waiting to activate always holds its boot core. */
async function drainGeneration(name, cache, release, held) {
  const source = await caches.open(name);
  const urls = (await source.keys()).map((request) => request.url);
  if (!urls.length || !urls.every(fontUrl)) return;
  let left = urls.length;
  for (const url of urls) {
    const entry = release.entries.get(url);
    const removed = await Promise.resolve()
      .then(async () => {
        if (held.has(url) || !entry) return;
        const hit = await source.match(url);
        const copy = hit && (await verifiedResponse(hit, entry).catch(() => undefined));
        if (!copy) return;
        await cache.put(url, copy);
        held.add(url);
      })
      .then(() => source.delete(url))
      .catch(() => false);
    if (removed) left -= 1;
  }
  if (!left) await caches.delete(name);
}

/** Never awaited by install or activation. Every font is settled on its own. */
async function fillFonts() {
  const cache = await caches.open(CACHE_NAME);
  const release = await readInstalledRelease(cache);
  const held = new Set((await cache.keys()).map((request) => request.url));
  for (const name of await otherGenerations()) {
    await drainGeneration(name, cache, release, held).catch(() => {});
  }
  const missing = [...release.entries].filter(
    ([url, entry]) => backgroundFontAsset(entry.path) && !held.has(url),
  );
  const lane = async () => {
    for (let next = missing.shift(); next; next = missing.shift()) {
      const [url, entry] = next;
      await fetchedFont(url, entry)
        .then((response) => cache.put(url, response))
        .catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: FONT_FILL_LANES }, lane));
}

let fontFill;

/** One fill per worker lifetime, shared by every trigger; never rejects. */
function resumeFontFill() {
  if (!STAMPED) return undefined;
  if (!fontFill) {
    fontFill = fillFonts().catch(() => {
      fontFill = undefined;
    });
  }
  return fontFill;
}

/** Before pruning older generations on activation, carry forward digest-verified
 *  offline articles (excluding library-candidates/) and audio clips whose SHA-256
 *  still matches this installed generation so returning tabs keep offline reading
 *  and saved audio across updates without re-fetching. */
async function carryForwardPreservedAssets(names) {
  if (!STAMPED || !names.length) return;
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  if (!cache) return;
  const release = await readInstalledRelease(cache).catch(() => null);
  if (!release) return;
  const held = new Set((await cache.keys()).map((request) => request.url));
  for (const name of names) {
    const source = await caches.open(name).catch(() => null);
    if (!source) continue;
    const requests = await source.keys().catch(() => []);
    for (const request of requests) {
      const url = request.url;
      if (held.has(url)) continue;
      const entry = release.entries.get(url);
      if (!entry || !preservedLazyAsset(entry.path)) continue;
      try {
        const hit = await source.match(url);
        const copy = hit && (await verifiedResponse(hit, entry));
        if (!copy) continue;
        await cache.put(url, copy);
        held.add(url);
      } catch { /* Changed, corrupt, or quota-rejected entries are never copied forward. */ }
    }
  }
}

self.addEventListener('activate', (event) => {
  if (PREVIEW_HOST) {
    event.waitUntil(retirePreviewWorker());
    return;
  }
  const activated = otherGenerations().then(async (keys) => {
    // Closing the last window can activate a waiting worker without any update message.
    // Keep the prior cache intact if the new core was damaged while waiting.
    if (STAMPED && keys.length && !(await verifyInstalledBootCore()).ready) return;
    if (STAMPED) await carryForwardPreservedAssets(keys).catch(() => {});
    await Promise.all(keys.map(STAMPED ? pruneGeneration : (key) => caches.delete(key)));
    await self.clients.claim();
    await broadcastUpdateEvent('UPDATE_ACTIVATED');
  });
  event.waitUntil(activated);
  activated.then(resumeFontFill, () => {});
});

function fetchAndStore(request, cache, cacheKey = request) {
  return fetch(request).then((response) => ({
    response,
    // A cache failure must not turn a successful online request into a failed
    // read. Partial/range responses cannot be stored with Cache.put.
    stored:
      cache && response.status === 200
        ? cache.put(cacheKey, response.clone()).catch(() => {})
        : undefined,
  }));
}

function updateNeeded() {
  return new Response(
    'This resource is unavailable in the installed KAIRO version. Reconnect and close the app’s windows to finish an available update.',
    {
      status: 503,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'x-kairo-update-needed': '1',
      },
    },
  );
}

// Explicit build-ID offline staging for nsrs-offline-dictionary/v2-sharded.
// Caller-supplied inventories are forbidden: STAGE authenticates manifest.json
// by pinned byte-length + SHA-256 + contentHash, derives every core chunk and
// passage shard solely from that manifest, persists control metadata and tab
// pins durably in CacheStorage across SW restarts, scopes fetches to each
// client's pinned buildId, and immediately withdraws offlineReady if any
// (even unrequested) file is evicted.
const dictV2Builds = new Map();
const dictV2TabPins = new Map();
const dictV2Flights = new Map();
let dictV2ControlHydrated = false;
let dictV2HydrateFlight = null;
let dictV2ControlWriteChain = Promise.resolve();

function dictV2CacheName(buildId) {
  return `${DICT_V2_CACHE_PREFIX}${buildId}`;
}

function dictV2SafeRelPath(rel) {
  return (
    typeof rel === 'string' &&
    rel.length > 0 &&
    rel.length <= 240 &&
    !rel.startsWith('/') &&
    !rel.includes('\\') &&
    !rel.split('/').some((part) => !part || part === '.' || part === '..')
  );
}

function dictV2SerializeControl(buildsMap = dictV2Builds, pinsMap = dictV2TabPins) {
  const builds = {};
  for (const [id, st] of buildsMap) {
    builds[id] = {
      buildId: st.buildId,
      baseUrl: st.baseUrl,
      manifestPath: st.manifestPath,
      manifestUrl: st.manifestUrl,
      manifestBytes: st.manifestBytes,
      manifestSha256: st.manifestSha256,
      contentHash: st.contentHash,
      offlineReady: Boolean(st.offlineReady),
      files: [...st.files.values()].map((f) => ({
        path: f.path,
        url: f.url,
        bytes: f.bytes,
        sha256: f.sha256,
      })),
    };
  }
  const pins = {};
  for (const [clientId, buildId] of pinsMap) pins[clientId] = buildId;
  return JSON.stringify({ version: 2, builds, pins });
}

function dictV2CloneBuildRecord(st) {
  if (typeof structuredClone === 'function') return structuredClone(st);
  const files = new Map();
  for (const [url, entry] of st.files) files.set(url, { ...entry });
  return { ...st, files };
}

function dictV2RunSerializedControl(fn) {
  const next = dictV2ControlWriteChain.then(fn);
  dictV2ControlWriteChain = next.catch(() => {});
  return next;
}

/**
 * Atomically serialize and persist control-cache mutations one at a time.
 * Live Maps (`dictV2Builds`, `dictV2TabPins`) are NEVER modified until `cache.put()`
 * resolves, so a failing concurrent `PIN_TAB` can never leak into another write.
 */
function dictV2MutateControl(mutator) {
  return dictV2RunSerializedControl(async () => {
    const nextBuilds = new Map();
    for (const [id, st] of dictV2Builds) nextBuilds.set(id, dictV2CloneBuildRecord(st));
    const nextPins = new Map(dictV2TabPins);
    const result = mutator ? await mutator(nextBuilds, nextPins) : undefined;
    const body = dictV2SerializeControl(nextBuilds, nextPins);
    const cache = await caches.open(DICT_V2_CONTROL_CACHE);
    await cache.put(
      DICT_V2_CONTROL_URL,
      new Response(body, {
        headers: { 'content-type': 'application/json; charset=utf-8' },
      }),
    );
    dictV2Builds.clear();
    for (const [id, st] of nextBuilds) dictV2Builds.set(id, st);
    dictV2TabPins.clear();
    for (const [cid, bid] of nextPins) dictV2TabPins.set(cid, bid);
    return result;
  });
}

async function dictV2HydrateControl() {
  if (dictV2ControlHydrated) return;
  if (dictV2HydrateFlight) return dictV2HydrateFlight;
  dictV2HydrateFlight = (async () => {
    try {
      const names = await caches.keys().catch(() => []);
      if (names.includes(DICT_V2_CONTROL_CACHE)) {
        const cache = await caches.open(DICT_V2_CONTROL_CACHE);
        const hit = await cache.match(DICT_V2_CONTROL_URL);
        if (hit && hit.ok) {
          const raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await hit.arrayBuffer()));
          if (raw?.version === 2 && raw.builds && typeof raw.builds === 'object') {
            for (const [id, st] of Object.entries(raw.builds)) {
              if (
                !/^[A-Za-z0-9._-]{8,128}$/.test(id) ||
                !st ||
                st.buildId !== id ||
                !DIGEST.test(st.manifestSha256 ?? '') ||
                !DIGEST.test(st.contentHash ?? '') ||
                !Array.isArray(st.files)
              ) {
                continue;
              }
              const files = new Map();
              let valid = true;
              for (const f of st.files) {
                if (
                  !f ||
                  typeof f.url !== 'string' ||
                  !dictV2SafeRelPath(f.path) ||
                  !Number.isSafeInteger(f.bytes) ||
                  f.bytes < 1 ||
                  !DIGEST.test(f.sha256 ?? '')
                ) {
                  valid = false;
                  break;
                }
                files.set(f.url, { path: f.path, url: f.url, bytes: f.bytes, sha256: f.sha256 });
              }
              if (valid && files.size > 0 && !dictV2Builds.has(id)) {
                dictV2Builds.set(id, {
                  buildId: id,
                  baseUrl: st.baseUrl,
                  manifestPath: st.manifestPath || 'manifest.json',
                  manifestUrl: st.manifestUrl,
                  manifestBytes: st.manifestBytes || 0,
                  manifestSha256: st.manifestSha256,
                  contentHash: st.contentHash,
                  files,
                  offlineReady: Boolean(st.offlineReady),
                });
              }
            }
          }
          if (raw?.version === 2 && raw.pins && typeof raw.pins === 'object') {
            for (const [cid, bid] of Object.entries(raw.pins)) {
              if (typeof cid === 'string' && cid && typeof bid === 'string' && /^[A-Za-z0-9._-]{8,128}$/.test(bid) && !dictV2TabPins.has(cid)) {
                dictV2TabPins.set(cid, bid);
              }
            }
          }
        }
      }
    } catch { /* Missing or unreadable metadata cannot establish an offline-ready build. */ }
    dictV2ControlHydrated = true;
  })().finally(() => {
    dictV2HydrateFlight = null;
  });
  return dictV2HydrateFlight;
}

async function dictV2Broadcast(message) {
  if (typeof self.clients?.matchAll !== 'function') return;
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true });
    for (const client of clients) client.postMessage(message);
  } catch { /* Delivery is best effort. Each client can query the authoritative state. */ }
}

async function dictV2WithdrawOfflineReady(state, missing) {
  const initialLive = dictV2Builds.get(state.buildId) || state;
  const wasReady = initialLive.offlineReady === true || state.offlineReady === true;
  let persisted = false;
  try {
    await dictV2MutateControl((builds) => {
      const target = builds.get(state.buildId);
      if (target) target.offlineReady = false;
    });
    persisted = true;
  } catch { /* The in-memory record below still withdraws offline readiness. */ }
  state.offlineReady = false;
  if (!persisted) {
    const currentLive = dictV2Builds.get(state.buildId);
    if (currentLive) currentLive.offlineReady = false;
  }
  if (wasReady) {
    await dictV2Broadcast({
      type: DICT_V2_CHANNEL,
      event: 'OFFLINE_READY_WITHDRAWN',
      buildId: state.buildId,
      offlineReady: false,
      missing,
    });
  }
}

async function dictV2VerifyEntry(cache, entry) {
  const hit = await cache.match(entry.url).catch(() => undefined);
  if (!hit) return null;
  try {
    return await verifiedResponse(hit, entry);
  } catch {
    await cache.delete(entry.url).catch(() => {});
    return null;
  }
}

async function dictV2DetectEvictedPaths(cache, state) {
  if (typeof cache.keys !== 'function') return [];
  try {
    const reqs = await cache.keys();
    const present = new Set(reqs.map((r) => (typeof r === 'string' ? r : r.url)));
    const missing = [];
    for (const [u, entry] of state.files) {
      if (!present.has(u)) missing.push(entry.path);
    }
    return missing;
  } catch {
    return [];
  }
}

async function dictV2VerifyBuild(buildId, clientId = null) {
  await dictV2HydrateControl();
  const targetId = buildId || (clientId ? dictV2TabPins.get(clientId) : null) || '';
  const state = dictV2Builds.get(targetId);
  if (!state) {
    return {
      ok: true,
      buildId: targetId,
      offlineReady: false,
      verifiedCount: 0,
      expectedCount: 0,
      missing: [],
    };
  }
  const cacheNames = await caches.keys().catch(() => []);
  const cacheName = dictV2CacheName(state.buildId);
  if (!cacheNames.includes(cacheName)) {
    const missing = [...state.files.values()].map((f) => f.path);
    await dictV2WithdrawOfflineReady(state, missing);
    return {
      ok: true,
      buildId: state.buildId,
      offlineReady: false,
      verifiedCount: 0,
      expectedCount: state.files.size,
      missing,
    };
  }
  const cache = await caches.open(cacheName);
  const missing = [];
  let verifiedCount = 0;
  for (const entry of state.files.values()) {
    const ok = await dictV2VerifyEntry(cache, entry);
    if (ok) verifiedCount += 1;
    else missing.push(entry.path);
  }
  const nextReady = missing.length === 0 && verifiedCount === state.files.size;
  const wasReady = state.offlineReady;
  if (wasReady !== nextReady) {
    if (nextReady) {
      try {
        await dictV2MutateControl((builds) => {
          const target = builds.get(state.buildId);
          if (!target) throw new Error('build-pruned-during-stage');
          target.offlineReady = true;
        });
        state.offlineReady = true;
      } catch (err) {
        const error =
          err?.message === 'build-pruned-during-stage'
            ? 'build-pruned-during-stage'
            : 'control-cache-write-failed';
        return {
          ok: false,
          buildId: state.buildId,
          offlineReady: false,
          verifiedCount,
          expectedCount: state.files.size,
          missing: [],
          error,
        };
      }
    } else {
      let persisted = false;
      try {
        await dictV2MutateControl((builds) => {
          const target = builds.get(state.buildId);
          if (target) target.offlineReady = false;
        });
        persisted = true;
      } catch { /* On a failed cache write, withdraw readiness from the live build below. */ }
      state.offlineReady = false;
      if (!persisted) {
        const currentLive = dictV2Builds.get(state.buildId);
        if (currentLive) currentLive.offlineReady = false;
      }
    }
  }
  if (wasReady && !nextReady) {
    await dictV2Broadcast({
      type: DICT_V2_CHANNEL,
      event: 'OFFLINE_READY_WITHDRAWN',
      buildId: state.buildId,
      offlineReady: false,
      missing,
    });
  }
  return {
    ok: true,
    buildId: state.buildId,
    offlineReady: nextReady,
    verifiedCount,
    expectedCount: state.files.size,
    missing,
  };
}

async function dictV2ParseAuthenticatedManifest(manifestBytes, baseUrl, manifestRel, manifestSha256) {
  const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
  if (
    !manifest ||
    manifest.format !== 'nsrs-offline-dictionary/v2-sharded' ||
    manifest.version !== 2 ||
    !Number.isSafeInteger(manifest.maxShardJsonBytes) ||
    manifest.maxShardJsonBytes < 512 ||
    manifest.maxShardJsonBytes > DICT_V2_MAX_SHARD_JSON ||
    !DIGEST.test(manifest.contentHash ?? '') ||
    !manifest.core ||
    !Array.isArray(manifest.core.chunks) ||
    manifest.core.chunks.length < 1 ||
    !Array.isArray(manifest.shards) ||
    manifest.shards.length < 1
  ) {
    throw new Error('invalid-dict-v2-manifest');
  }
  const normCoreChunks = manifest.core.chunks.map((chunk) => {
    if (
      !chunk ||
      typeof chunk !== 'object' ||
      !/^[A-Za-z0-9._-]{1,64}$/.test(chunk.id ?? '') ||
      !['entries', 'kanji'].includes(chunk.kind) ||
      !dictV2SafeRelPath(chunk.path) ||
      !Number.isSafeInteger(chunk.gzipBytes) ||
      chunk.gzipBytes < 1 ||
      !DIGEST.test(chunk.gzipSha256 ?? '') ||
      !Number.isSafeInteger(chunk.jsonBytes) ||
      chunk.jsonBytes < 1 ||
      chunk.jsonBytes > DICT_V2_MAX_CORE_CHUNK_JSON ||
      !DIGEST.test(chunk.jsonSha256 ?? '') ||
      !Number.isSafeInteger(chunk.count) ||
      chunk.count < 0
    ) {
      throw new Error(`invalid-dict-v2-core:${chunk?.id ?? 'unknown'}`);
    }
    if (chunk.kind === 'entries') {
      if (
        chunk.count === 0
          ? chunk.firstKey !== null || chunk.lastKey !== null
          : typeof chunk.firstKey !== 'string' ||
            !chunk.firstKey ||
            typeof chunk.lastKey !== 'string' ||
            !chunk.lastKey
      ) {
        throw new Error(`invalid-dict-v2-core:${chunk?.id ?? 'unknown'}`);
      }
      return {
        id: chunk.id,
        kind: chunk.kind,
        path: chunk.path,
        gzipBytes: chunk.gzipBytes,
        gzipSha256: chunk.gzipSha256,
        jsonBytes: chunk.jsonBytes,
        jsonSha256: chunk.jsonSha256,
        count: chunk.count,
        firstKey: chunk.firstKey,
        lastKey: chunk.lastKey,
      };
    }
    if (!Number.isSafeInteger(chunk.reviewedCount) || chunk.reviewedCount < 0) {
      throw new Error(`invalid-dict-v2-core:${chunk?.id ?? 'unknown'}`);
    }
    return {
      id: chunk.id,
      kind: chunk.kind,
      path: chunk.path,
      gzipBytes: chunk.gzipBytes,
      gzipSha256: chunk.gzipSha256,
      jsonBytes: chunk.jsonBytes,
      jsonSha256: chunk.jsonSha256,
      count: chunk.count,
      reviewedCount: chunk.reviewedCount,
    };
  });
  const normShards = manifest.shards.map((shard) => {
    if (
      !shard ||
      typeof shard !== 'object' ||
      !/^[A-Za-z0-9._-]{1,64}$/.test(shard.id ?? '') ||
      !dictV2SafeRelPath(shard.path) ||
      !Number.isSafeInteger(shard.gzipBytes) ||
      shard.gzipBytes < 1 ||
      !DIGEST.test(shard.gzipSha256 ?? '') ||
      !Number.isSafeInteger(shard.jsonBytes) ||
      shard.jsonBytes < 1 ||
      shard.jsonBytes > manifest.maxShardJsonBytes ||
      shard.jsonBytes > DICT_V2_MAX_SHARD_JSON ||
      !DIGEST.test(shard.jsonSha256 ?? '') ||
      !Number.isSafeInteger(shard.passageCount) ||
      shard.passageCount < 1 ||
      typeof shard.firstKey !== 'string' ||
      !shard.firstKey ||
      typeof shard.lastKey !== 'string' ||
      !shard.lastKey
    ) {
      throw new Error(`invalid-dict-v2-shard:${shard?.id ?? 'unknown'}`);
    }
    return {
      id: shard.id,
      path: shard.path,
      gzipBytes: shard.gzipBytes,
      gzipSha256: shard.gzipSha256,
      jsonBytes: shard.jsonBytes,
      jsonSha256: shard.jsonSha256,
      passageCount: shard.passageCount,
      firstKey: shard.firstKey,
      lastKey: shard.lastKey,
    };
  });
  const summary = JSON.stringify({
    format: manifest.format,
    version: 2,
    core: { chunks: normCoreChunks },
    shards: normShards,
  });
  if ((await digest(new TextEncoder().encode(summary))) !== manifest.contentHash) {
    throw new Error('dict-v2-content-hash-mismatch');
  }
  const files = new Map();
  const addFile = (rel, bytes, sha256) => {
    const url = new URL(rel, baseUrl).href;
    if (!url.startsWith(baseUrl) || files.has(url)) throw new Error(`invalid-dict-v2-file:${rel}`);
    files.set(url, { path: rel, url, bytes, sha256 });
  };
  addFile(manifestRel, manifestBytes.byteLength, manifestSha256);
  for (const chunk of normCoreChunks) addFile(chunk.path, chunk.gzipBytes, chunk.gzipSha256);
  for (const shard of normShards) addFile(shard.path, shard.gzipBytes, shard.gzipSha256);
  return { contentHash: manifest.contentHash, files };
}

async function dictV2StageBuild(payload, clientId = null) {
  if (!payload || typeof payload !== 'object') throw new Error('invalid-dict-v2-stage');
  if (
    payload.manifest !== undefined ||
    payload.files !== undefined ||
    payload.shards !== undefined ||
    payload.assets !== undefined ||
    payload.core !== undefined
  ) {
    throw new Error('dict-v2-caller-inventory-forbidden');
  }
  const buildId = typeof payload.buildId === 'string' ? payload.buildId.trim() : '';
  if (!/^[A-Za-z0-9._-]{8,128}$/.test(buildId)) throw new Error('invalid-dict-v2-build-id');
  const rawBase =
    typeof payload.base === 'string' && payload.base
      ? payload.base
      : 'data/shared-study/dictionary-v2/';
  const baseUrl = new URL(rawBase.endsWith('/') ? rawBase : `${rawBase}/`, SCOPE).href;
  if (!baseUrl.startsWith(SCOPE)) throw new Error('invalid-dict-v2-base');
  const manifestRel = typeof payload.manifestPath === 'string' ? payload.manifestPath : 'manifest.json';
  const manifestSha256 = payload.manifestSha256;
  const manifestBytesExpected = payload.manifestBytes;
  if (
    !dictV2SafeRelPath(manifestRel) ||
    !DIGEST.test(manifestSha256 ?? '') ||
    !Number.isSafeInteger(manifestBytesExpected) ||
    manifestBytesExpected < 1 ||
    manifestBytesExpected > 4 * 1024 * 1024
  ) {
    throw new Error('invalid-dict-v2-manifest-pin');
  }
  const manifestUrl = new URL(manifestRel, baseUrl).href;
  if (!manifestUrl.startsWith(baseUrl)) throw new Error('invalid-dict-v2-manifest-url');

  await dictV2HydrateControl();
  const activeFlight = dictV2Flights.get(buildId);
  if (activeFlight) {
    if (
      activeFlight.manifestSha256 !== manifestSha256 ||
      activeFlight.manifestUrl !== manifestUrl ||
      activeFlight.manifestBytes !== manifestBytesExpected
    ) {
      throw new Error('dict-v2-build-id-conflict');
    }
    const result = await activeFlight.promise;
    const pinKey = clientId || (payload.tabId ? String(payload.tabId) : null);
    if (pinKey && dictV2TabPins.get(pinKey) !== buildId) {
      await dictV2MutateControl((_builds, pins) => {
        pins.set(pinKey, buildId);
      });
    }
    return result;
  }

  const existing = dictV2Builds.get(buildId);
  if (
    existing &&
    (existing.manifestSha256 !== manifestSha256 ||
      existing.manifestUrl !== manifestUrl ||
      (existing.manifestBytes && existing.manifestBytes !== manifestBytesExpected))
  ) {
    throw new Error('dict-v2-build-id-conflict');
  }
  const wasReady = existing?.offlineReady === true;

  const flight = {
    manifestSha256,
    manifestUrl,
    manifestBytes: manifestBytesExpected,
    promise: null,
  };
  dictV2Flights.set(buildId, flight);
  const run = (async () => {
    // Wait for any active serialized PRUNE/control operation to complete BEFORE opening the build cache.
    await dictV2ControlWriteChain;
    const cache = await caches.open(dictV2CacheName(buildId));
    let releaseEntries = null;
    if (STAMPED) {
      const mainCache = await caches.open(CACHE_NAME).catch(() => null);
      if (mainCache) {
        const release = await readInstalledRelease(mainCache).catch(() => null);
        if (release) releaseEntries = release.entries;
      }
    }
    const manifestEntry = {
      path: manifestRel,
      url: manifestUrl,
      bytes: manifestBytesExpected,
      sha256: manifestSha256,
    };
    if (releaseEntries) {
      const pinned = releaseEntries.get(manifestUrl);
      if (!pinned || pinned.bytes !== manifestEntry.bytes || pinned.sha256 !== manifestEntry.sha256) {
        if (wasReady && existing) await dictV2WithdrawOfflineReady(existing, [manifestRel]);
        throw new Error(`dict-v2-release-mismatch:${manifestRel}`);
      }
    }
    let reusedCount = 0;
    let fetchedCount = 0;
    let manifestResponse = await dictV2VerifyEntry(cache, manifestEntry);
    if (manifestResponse) {
      reusedCount += 1;
    } else {
      try {
        const fetched = await verifiedResponse(await networkAsset(manifestUrl), manifestEntry);
        await cache.put(manifestUrl, fetched.clone());
        manifestResponse = fetched;
        fetchedCount += 1;
      } catch (err) {
        if (wasReady && existing) await dictV2WithdrawOfflineReady(existing, [manifestRel]);
        throw err;
      }
    }
    let manifestBytes;
    let contentHash;
    let files;
    try {
      manifestBytes = new Uint8Array(await manifestResponse.arrayBuffer());
      ({ contentHash, files } = await dictV2ParseAuthenticatedManifest(
        manifestBytes,
        baseUrl,
        manifestRel,
        manifestSha256,
      ));
    } catch (err) {
      if (wasReady && existing) await dictV2WithdrawOfflineReady(existing, [manifestRel]);
      throw err;
    }

    const state = {
      buildId,
      baseUrl,
      manifestPath: manifestRel,
      manifestUrl,
      manifestBytes: manifestBytes.byteLength,
      manifestSha256,
      contentHash,
      files,
      offlineReady: wasReady,
    };
    const pinKey = clientId || (payload.tabId ? String(payload.tabId) : null);
    await dictV2MutateControl((builds, pins) => {
      builds.set(buildId, state);
      if (pinKey) pins.set(pinKey, buildId);
    });

    const missing = [];
    for (const entry of files.values()) {
      if (entry.url === manifestUrl) continue;
      if (releaseEntries) {
        const pinned = releaseEntries.get(entry.url);
        if (!pinned || pinned.bytes !== entry.bytes || pinned.sha256 !== entry.sha256) {
          if (wasReady) await dictV2WithdrawOfflineReady(state, [entry.path]);
          throw new Error(`dict-v2-release-mismatch:${entry.path}`);
        }
      }
      const already = await dictV2VerifyEntry(cache, entry);
      if (already) reusedCount += 1;
      else missing.push(entry);
    }

    const failed = [];
    const queue = [...missing];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          const response = await verifiedResponse(await networkAsset(next.url), next);
          await cache.put(next.url, response);
          fetchedCount += 1;
        } catch (error) {
          failed.push({ path: next.path, error: String(error?.message || error) });
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(DICT_V2_STAGE_LANES, Math.max(1, queue.length)) }, worker),
    );
    const verified = await dictV2VerifyBuild(buildId);
    if (verified.ok === false) {
      return {
        ...verified,
        ok: false,
        offlineReady: false,
        contentHash,
        manifestSha256,
        reusedCount,
        fetchedCount,
        failed,
      };
    }
    if (verified.offlineReady === true) {
      await dictV2Broadcast({
        type: DICT_V2_CHANNEL,
        event: 'OFFLINE_READY',
        buildId,
        offlineReady: true,
        verifiedCount: verified.verifiedCount,
        expectedCount: verified.expectedCount,
      });
    }
    return {
      ...verified,
      contentHash,
      manifestSha256,
      reusedCount,
      fetchedCount,
      failed,
    };
  })();

  flight.promise = run;
  return run.finally(() => {
    if (dictV2Flights.get(buildId) === flight) dictV2Flights.delete(buildId);
  });
}

async function dictV2PinTab(buildId, tabId) {
  await dictV2HydrateControl();
  if (typeof buildId !== 'string' || !/^[A-Za-z0-9._-]{8,128}$/.test(buildId) || !tabId) {
    throw new Error('invalid-dict-v2-pin');
  }
  const key = String(tabId);
  try {
    const pinnedTabs = await dictV2MutateControl((_builds, pins) => {
      pins.set(key, buildId);
      return pins.size;
    });
    return { ok: true, pinned: true, buildId, tabId: key, pinnedTabs };
  } catch {
    return { ok: false, pinned: false, buildId, tabId: key, error: 'control-cache-write-failed' };
  }
}

async function dictV2UnpinTab(tabId) {
  await dictV2HydrateControl();
  if (!tabId) throw new Error('invalid-dict-v2-unpin');
  const key = String(tabId);
  try {
    const pinnedTabs = await dictV2MutateControl((_builds, pins) => {
      pins.delete(key);
      return pins.size;
    });
    return { ok: true, pinned: false, tabId: key, pinnedTabs };
  } catch {
    return {
      ok: false,
      pinned: dictV2TabPins.has(key),
      tabId: key,
      error: 'control-cache-write-failed',
    };
  }
}

async function dictV2Prune(keepBuildId = null, keepBuildIds = []) {
  return dictV2RunSerializedControl(async () => {
    await dictV2HydrateControl();
    let liveIds = null;
    if (typeof self.clients?.matchAll === 'function') {
      try {
        const liveClients = await self.clients.matchAll({ includeUncontrolled: true });
        liveIds = new Set(liveClients.map((c) => c.id));
      } catch { /* Keep every pin if the list of active clients is unavailable. */ }
    }
    const nextBuilds = new Map();
    for (const [id, st] of dictV2Builds) nextBuilds.set(id, dictV2CloneBuildRecord(st));
    const nextPins = new Map(dictV2TabPins);
    if (liveIds) {
      for (const cid of [...nextPins.keys()]) {
        if (!liveIds.has(cid)) nextPins.delete(cid);
      }
    }
    const pinnedBuilds = new Set([...nextPins.values(), ...dictV2Flights.keys()]);
    if (keepBuildId) pinnedBuilds.add(String(keepBuildId));
    for (const id of Array.isArray(keepBuildIds) ? keepBuildIds : []) {
      if (id) pinnedBuilds.add(String(id));
    }
    const names = await caches.keys();
    const deleted = [];
    const pinned = [];
    const cachesToDelete = [];
    for (const name of names) {
      if (!name.startsWith(DICT_V2_CACHE_PREFIX)) continue;
      const id = name.slice(DICT_V2_CACHE_PREFIX.length);
      if (pinnedBuilds.has(id)) {
        pinned.push(id);
        continue;
      }
      nextBuilds.delete(id);
      deleted.push(id);
      cachesToDelete.push(name);
    }
    const body = dictV2SerializeControl(nextBuilds, nextPins);
    const controlCache = await caches.open(DICT_V2_CONTROL_CACHE);
    await controlCache.put(
      DICT_V2_CONTROL_URL,
      new Response(body, {
        headers: { 'content-type': 'application/json; charset=utf-8' },
      }),
    );
    dictV2Builds.clear();
    for (const [id, st] of nextBuilds) dictV2Builds.set(id, st);
    dictV2TabPins.clear();
    for (const [cid, bid] of nextPins) dictV2TabPins.set(cid, bid);
    const actuallyDeleted = [];
    for (const name of cachesToDelete) {
      const id = name.slice(DICT_V2_CACHE_PREFIX.length);
      if (dictV2Flights.has(id) || [...dictV2TabPins.values()].includes(id)) {
        if (!pinned.includes(id)) pinned.push(id);
        continue;
      }
      await caches.delete(name);
      actuallyDeleted.push(id);
    }
    return { ok: true, deleted: actuallyDeleted, pinned };
  });
}

async function dictV2ServeCandidate(buildId, state, url) {
  const entry = state.files.get(url);
  if (!entry) return null;
  const cacheNames = await caches.keys().catch(() => []);
  const cacheName = dictV2CacheName(buildId);
  if (!cacheNames.includes(cacheName)) {
    const missing = [...state.files.values()].map((f) => f.path);
    await dictV2WithdrawOfflineReady(state, missing);
    return null;
  }
  const cache = await caches.open(cacheName);
  const evicted = await dictV2DetectEvictedPaths(cache, state);
  const hit = await dictV2VerifyEntry(cache, entry);
  if (hit) {
    if (evicted.length > 0) await dictV2WithdrawOfflineReady(state, evicted);
    return hit;
  }
  const missing = evicted.includes(entry.path) ? evicted : [entry.path, ...evicted];
  await dictV2WithdrawOfflineReady(state, missing);
  return null;
}

async function dictV2MatchPinned(url, clientId = null) {
  await dictV2HydrateControl();
  const pinnedBuildId = clientId ? dictV2TabPins.get(clientId) : null;
  if (!pinnedBuildId) return null;
  const pinnedState = dictV2Builds.get(pinnedBuildId);
  if (!pinnedState?.files.has(url)) return null;
  return dictV2ServeCandidate(pinnedBuildId, pinnedState, url);
}

async function dictV2MatchOfflineFallback(url, clientId = null) {
  await dictV2HydrateControl();
  const pinnedBuildId = clientId ? dictV2TabPins.get(clientId) : null;
  if (pinnedBuildId) return null;
  const candidates = [];
  for (const [buildId, state] of dictV2Builds) {
    if (state.offlineReady && state.files.has(url)) candidates.push([buildId, state]);
  }
  for (const [buildId, state] of candidates) {
    const served = await dictV2ServeCandidate(buildId, state, url);
    if (served) return served;
  }
  return null;
}

let sharedRuntimeWarm = null;

/** Warm lazy shared-study frame runtime assets into CACHE_NAME ONLY after an
 *  actual shared-frame.html entry (PIN_TAB / STAGE). Never called on install/activate. */
async function warmSharedStudyRuntime() {
  if (!STAMPED) return;
  if (sharedRuntimeWarm) return sharedRuntimeWarm;
  const run = (async () => {
    let anyFailed = false;
    try {
      const cache = await caches.open(CACHE_NAME);
      const release = await readInstalledRelease(cache);
      const pending = [];
      for (const [canonical, entry] of release.entries) {
        if (!sharedStudyRuntimeAsset(entry.path)) continue;
        if (await cache.match(canonical)) continue;
        pending.push([canonical, entry]);
      }
      const worker = async () => {
        for (let next = pending.shift(); next; next = pending.shift()) {
          const [canonical, entry] = next;
          try {
            const response = await verifiedResponse(await networkAsset(canonical), entry);
            await cache.put(canonical, response);
          } catch {
            anyFailed = true;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, Math.max(1, pending.length)) }, worker));
    } catch {
      anyFailed = true;
    } finally {
      if (anyFailed) sharedRuntimeWarm = null;
    }
  })();
  sharedRuntimeWarm = run;
  return run;
}

self.addEventListener('message', (event) => {
  if (PREVIEW_HOST) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === UPDATE_CHANNEL) {
    const replyUpdate = (payload) => {
      try {
        if (event.ports?.[0]) event.ports[0].postMessage(payload);
        else event.source?.postMessage?.(payload);
      } catch { /* The requesting tab may have closed before the reply. */ }
    };
    const run = (async () => {
      try {
        if (data.action === 'STATUS' || data.action === 'VERSION')
          replyUpdate(await handleUpdateStatus(event.source));
        else if (data.action === 'ACTIVATE_UPDATE' || data.action === 'SKIP_WAITING')
          replyUpdate(await handleActivateUpdate(data, event.source));
        else replyUpdate({ type: UPDATE_CHANNEL, ok: false, error: 'unknown-update-action' });
      } catch (error) {
        replyUpdate({
          type: UPDATE_CHANNEL,
          ok: false,
          activated: false,
          error: String(error?.message || error),
        });
      }
    })();
    if (typeof event.waitUntil === 'function') event.waitUntil(run);
    return;
  }
  if (data.type !== DICT_V2_CHANNEL) return;
  const clientId = event.source?.id || null;
  const reply = (payload) => {
    try {
      event.ports?.[0]?.postMessage(payload);
    } catch { /* The requesting tab may have closed before the reply. */ }
  };
  const run = (async () => {
    try {
      if (data.action === 'STAGE') {
        reply(await dictV2StageBuild(data, clientId));
        await warmSharedStudyRuntime();
      } else if (data.action === 'STATUS' || data.action === 'VERIFY')
        reply(await dictV2VerifyBuild(String(data.buildId || ''), clientId));
      else if (data.action === 'PIN_TAB') {
        reply(await dictV2PinTab(data.buildId, clientId || data.tabId));
        await warmSharedStudyRuntime();
      } else if (data.action === 'UNPIN_TAB')
        reply(await dictV2UnpinTab(clientId || data.tabId));
      else if (data.action === 'PRUNE')
        reply(await dictV2Prune(data.keepBuildId ?? null, data.keepBuildIds ?? []));
      else reply({ ok: false, error: 'unknown-dict-v2-action' });
    } catch (error) {
      reply({ ok: false, offlineReady: false, error: String(error?.message || error) });
    }
  })();
  if (typeof event.waitUntil === 'function') event.waitUntil(run);
});

self.addEventListener('fetch', (event) => {
  if (PREVIEW_HOST) return;
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // the AI key's traffic is never ours
  if (!url.href.startsWith(SCOPE)) return;

  const relativePath = url.href.slice(SCOPE.length);
  // API traffic (report service, same-origin voice broker) is live by nature: never a release
  // asset, never answered from the installed version — it goes to the network, or fails as the network fails
  if (/^(?:api|v1\/audio)\//.test(relativePath)) return;
  const isContent = /^(data|vendor|print|modules|fonts|audio)\//.test(relativePath);
  const navigation = request.mode === 'navigate';
  // The canonical study UI and the journal are actual documents inside Bunki, not app routes.
  // Preserve each its own document under control; other navigations keep the shell.
  const ownPage = !navigation ? null
    : relativePath.split(/[?#]/u)[0] === 'decks/player/shared-frame.html' ? 'decks/player/shared-frame.html'
      : /^journal\/(?:index\.html)?(?:[?#]|$)/u.test(relativePath) ? 'journal/index.html' : null;
  const task = (async () => {
    const canonicalPath = `${url.origin}${url.pathname}`;
    const canonicalRelPath = canonicalPath.startsWith(SCOPE) ? canonicalPath.slice(SCOPE.length) : '';
    const isDictV2Asset = !navigation && DICT_V2_ASSET_PATH_RE.test(canonicalRelPath);
    const isLibraryCandidate = !navigation && candidateAsset(canonicalRelPath);
    const isAudio = !navigation && audioAsset(canonicalRelPath);
    const rangeHeader = isAudio ? (request.headers?.get?.('range') ?? null) : null;
    const ifRangeHeader = isAudio ? (request.headers?.get?.('if-range') ?? null) : null;
    // Serve from a staged dictionary build cache ONLY when the requesting client is explicitly pinned to that build.
    // Never intercept and serve an older staged build's manifest/shard to a fresh or newer-pinned frame online.
    if (!navigation && (dictV2Builds.size > 0 || isDictV2Asset)) {
      const pinnedHit = await dictV2MatchPinned(canonicalPath, event.clientId || null);
      if (pinnedHit) return { response: pinnedHit };
    }
    const cache = await caches.open(CACHE_NAME).catch(() => null);
    if (STAMPED) {
      if (!cache) return { response: updateNeeded() };
      try {
        const release = await readInstalledRelease(cache);
        // a release without a journal answers its address with the app
        const page = ownPage && release.entries.has(assetUrl(ownPage)) ? ownPage : 'index.html';
        const canonical = navigation ? assetUrl(page) : `${url.origin}${url.pathname}`;
        if (canonical === IDENTITY_URL) return { response: release.identity.clone() };
        const entry = release.entries.get(canonical);
        if (!entry) return { response: updateNeeded() };
        const skipCache = isLibraryCandidate || candidateAsset(entry.path);
        const entryAudio = !navigation && audioAsset(entry.path);
        const entryRange = entryAudio ? (request.headers?.get?.('range') ?? null) : null;
        const entryIfRange = entryAudio ? (request.headers?.get?.('if-range') ?? null) : null;
        let hit = skipCache ? undefined : await cache.match(canonical);
        // Treat a damaged boot hit as a miss. Only this release's verified bytes can replace it.
        if (hit && (PRECACHE_URLS.has(canonical) || guidedAsset(entry.path))) {
          hit = await verifiedResponse(hit, entry).catch(() => undefined);
        }
        if (hit) {
          return {
            response: entryRange !== null ? await rangeResponse(hit, entryRange, entryIfRange) : hit,
          };
        }
        if (entry.path.startsWith('vendor/shared-study-engine/client/app/fonts/')) {
          const hostFont = await hostFontForStudy(cache, release, entry);
          if (hostFont) return { response: hostFont };
        }
        const reused = fontAsset(entry.path) ? await reusedFont(canonical, entry) : undefined;
        const response = reused ?? (await verifiedResponse(await networkAsset(canonical), entry));
        const stored = skipCache ? undefined : cache.put(canonical, response.clone()).catch(() => {});
        return {
          response:
            entryRange !== null ? await rangeResponse(response, entryRange, entryIfRange) : response,
          stored,
        };
      } catch {
        if (isDictV2Asset) {
          const fallback = await dictV2MatchOfflineFallback(canonicalPath, event.clientId || null);
          if (fallback) return { response: fallback };
        }
        return { response: updateNeeded() };
      }
    }
    const audioUrl = isAudio ? `${url.origin}${url.pathname}${url.search}` : null;
    const audioRequest = isAudio ? fullBodyRequest(request, audioUrl) : null;
    const cachedRequest = navigation
      ? new URL(ownPage ?? 'index.html', SCOPE).href
      : isAudio
        ? audioRequest
        : request;
    const hit =
      !isLibraryCandidate && cache
        ? await cache.match(cachedRequest).catch(() => undefined)
        : undefined;
    const cacheFirst =
      !isDictV2Asset && !isLibraryCandidate && (navigation || PRECACHE_URLS.has(url.href) || isContent);
    if (cacheFirst && hit) {
      return {
        response: rangeHeader !== null ? await rangeResponse(hit, rangeHeader, ifRangeHeader) : hit,
      };
    }
    try {
      // Never write sharded dictionary v2 assets into the generic unstamped shell cache:
      // dictionary v2 assets are exclusively served via authenticated build-ID caches.
      // Never cache unadmitted library candidates (installable: false) for offline use,
      // and bypass the browser HTTP cache so offline requests cannot be satisfied there either.
      if (isLibraryCandidate) {
        return { response: await fetch(request, { cache: 'no-store' }) };
      }
      if (isAudio) {
        const fetched = await fetchAndStore(audioRequest, cache, audioRequest);
        return {
          response:
            rangeHeader !== null
              ? await rangeResponse(fetched.response, rangeHeader, ifRangeHeader)
              : fetched.response,
          stored: fetched.stored,
        };
      }
      return await fetchAndStore(request, isDictV2Asset ? null : cache, request);
    } catch {
      if (isDictV2Asset) {
        const fallback = await dictV2MatchOfflineFallback(canonicalPath, event.clientId || null);
        if (fallback) return { response: fallback };
        return { response: updateNeeded() };
      }
      if (hit) {
        return {
          response: rangeHeader !== null ? await rangeResponse(hit, rangeHeader, ifRangeHeader) : hit,
        };
      }
      return { response: updateNeeded() };
    }
  })();
  event.respondWith(task.then(({ response }) => response));
  // Register the lifetime hold during dispatch, including the asynchronous
  // put, while returning the network response without waiting for disk I/O.
  event.waitUntil(
    task
      .then(({ stored }) => stored)
      .catch(() => {})
      .then(resumeFontFill),
  );
});
