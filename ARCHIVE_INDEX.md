# Bunki v2.2 Pre-Consolidation Custody & Archive Index

> **Custody Date:** 2026-12-08  
> **Program:** Bunki v2.2 Unified Ecosystem Consolidation (PR-1)  
> **Base Commit (`next`):** `26eed8164d000fdcbfbfacf9d688d80edc39ffa0` (`integrate/bunki-v2-consolidation`)  
> **Durable Custody Root:** `/Users/dhyana/.dharma/bunki/PROGRAM/v2-consolidation/custody/`  
> **Restore Proof:** Verified (`RESTORE_PROOF.json` — `allChecksPassed: true`, clean `git clone` + `git fsck --full --strict` + byte-for-byte HTML & tarball extraction checks)

All pre-consolidation repositories, branch heads, archive refs, standalone HTML blobs, and dirty/untracked worktree files were archived **read-only** before any branch, worktree, or tree cleanup in later PRs. No existing worktree, branch, dirty file, or live macOS study application data was deleted or mutated.

---

## 1. Full-Clone Git Custody Bundles

Stored in `/Users/dhyana/.dharma/bunki/PROGRAM/v2-consolidation/custody/`:

| Bundle File                                                | Source Repository                                                                                                                    |    Size (bytes) | Refs | SHA-256                                                            | Restore Proof                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------: | ---: | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `bunki-app-pre-consolidation-202612.bundle`                | `Bunki-app` (`--all`, incl. 17 archive refs)                                                                                         | `2,572,888,253` |  819 | `7a6996069190161abbdf0357d7288f18a366806afc7b9ade962a7c01673f1877` | `bundle verify` + `git clone` + `fsck --full --strict` + 17/17 archive refs + 5/5 HTML blobs PASS       |
| `nihongo-srs-pre-consolidation-202612.bundle`              | `nihongo-srs` (`--all`, incl. 7 archive refs)                                                                                        |    `53,846,121` |  341 | `d9f6edec8b3c858bbecc849d663afdcbcf93191d32533b2e4b7db2e96fecbfcb` | `bundle verify` + `git clone` + `fsck --full --strict` + 7/7 archive refs PASS                          |
| `sky-lab-vnext-v14.1-pre-consolidation-202612.bundle`      | `/Users/dhyana/.dharma/bunki/sky-lab-vnext` (`--all`)                                                                                |    `31,113,682` |    8 | `a046071aaca41f11e8fd2ad86f5df7e3fa4fab33f65b7d294b686e42973665b1` | `bundle verify` + `git clone` + `fsck --full --strict` + `v14.1-hand-mends-verified` → `fd6f82212` PASS |
| `no-mistakes-deee90577980-pre-consolidation-202612.bundle` | Foreign repo `/Users/dhyana/.no-mistakes/repos/deee90577980.git` (`HEAD`, `refs/heads/codex/learner-journey-20261121`, `refs/stash`) | `2,195,634,875` |    3 | `661fec98715b5be041b0e2b6e37902bc64743e626978036b8f20c8a14214aac5` | `bundle verify` + `git clone` + `fsck --full --strict` + `26b861b32` PASS                               |

Machine-readable manifests in the same custody directory:

- `CUSTODY_MANIFEST.json` — complete structured inventory of all bundles, archive refs, 5 HTML blobs, and all 86 dirty/untracked file SHA-256 digests.
- `RESTORE_PROOF.json` — recorded output of the clean restore verification run (`2026-12-08T07:55:00.988Z`).
- `dirty-snapshots/DIRTY_SNAPSHOTS_MANIFEST.json` — per-file SHA-256 and byte-size table for every dirty snapshot tarball.
- `SHA256SUMS.txt` — verifiable checksums for every durable custody artifact (absolute paths; passes `shasum -a 256 -c` from any working directory).
- `ARCHIVE_INDEX.md` — mirrored copy of this file.

---

## 2. Pinned Local Archive Refs (`refs/archive/pre-consolidation-202612/*`)

### 2.1 `Bunki-app` (17 refs — pinned locally & baked into `bunki-app-pre-consolidation-202612.bundle`)

| Archive Ref                                                            | Commit SHA                                 | Milestone / Origin                                                            |
| ---------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------- |
| `refs/archive/pre-consolidation-202612/audit-fixes_20261129`           | `d6f006f232fcebe5fab112c2181f4fb9d5940718` | `gemini/audit-fixes-20261129` (Atelier modal dialog fix)                      |
| `refs/archive/pre-consolidation-202612/bunki-ao-20261123`              | `44b56e4f27eb683a082ec9e4921a05d9de850b40` | `feat/bunki-ao-20261123` (BUNKI 青 living kanji continuum)                    |
| `refs/archive/pre-consolidation-202612/bunki-shin-20261123`            | `20b93a83143849b94e09f98c1fb68f7b9000d160` | `feat/bunki-shin-20261123` (optical continuum WebGL2 slice)                   |
| `refs/archive/pre-consolidation-202612/clean-slate-20261123`           | `0898b5f7a261916e643924475f44bfbf53e6d1d8` | `feat/clean-slate-design-law-20261123`                                        |
| `refs/archive/pre-consolidation-202612/kanji-world-slice-20261123`     | `3d496a95ea4a1e17dbc387c303e5e178b5acec74` | `feat/kanji-world-sakai-slice-20261123` (BUNKI 境 SAKAI slice)                |
| `refs/archive/pre-consolidation-202612/kimi-l2b0-20261107`             | `9d8350b298633e079bc2b59d87607e55ba3acaa9` | `kimi/l2b0-20261107` (sourced grammar manifest)                               |
| `refs/archive/pre-consolidation-202612/l3b0_20261107`                  | `e65b4e532a1b40f28b483e13397aacf03671aa9f` | `claude/l3b-wave-20261107` (L3B.0 corrective judge module)                    |
| `refs/archive/pre-consolidation-202612/learner_journey_20261121`       | `98e5be2cbf0d3cdec7b7ac6cfe4fc8ddfd3935a7` | `codex/learner-journey-20261121` (12 commits; parity quarantined for PR-7)    |
| `refs/archive/pre-consolidation-202612/living-world-20261124`          | `01afcd3a79be8ca38c138230dd6bcc5a3caf5b24` | `integrate/bunki-living-world-20261124` (locked worktree)                     |
| `refs/archive/pre-consolidation-202612/sakai-levelup-20261123`         | `b47d3b6999927ca295081f9acee960386b1806ca` | `feat/sakai-levelup-20261123`                                                 |
| `refs/archive/pre-consolidation-202612/stale-root-bunki-app-0814aa477` | `0814aa4778acec505dcba19dcee20f351c134920` | Stale root checkout `/Users/dhyana/Bunki-app` (`claude/live-tweaks-20260827`) |
| `refs/archive/pre-consolidation-202612/sync-srs-base-576cefe30`        | `576cefe30b93160dd96c9ca7df5ffb834b40e997` | `integrate/shared-study-35a9bac-20261202`                                     |
| `refs/archive/pre-consolidation-202612/universe-trunk_20261127`        | `c434ff6cf085b4402cd8b1d6f699933b8affbd08` | `fable/universe-trunk-20261127` (sky/one four mends)                          |
| `refs/archive/pre-consolidation-202612/v1.2.3-origin-main-62abd3542`   | `62abd35423f52590e18b29d3783dc6de7544b8c3` | `origin/main` v1.2.3 release base                                             |
| `refs/archive/pre-consolidation-202612/vocab-examples_20261111`        | `e78eb8cea72a1328f99bd57462ad7014b11a1b2d` | `kimi/vocab-examples-20261111`                                                |
| `refs/archive/pre-consolidation-202612/voice-latency_20261123`         | `094c1c84a7bc2e4dcaf65a68df251b6488bd911a` | `feat/voice-latency-20261123`                                                 |
| `refs/archive/pre-consolidation-202612/whole-app-all-lanes_20261126`   | `c588a1b2d9a2518b6b39d0330f2ec8039f9fe6b0` | `fable/whole-app-all-lanes-20261126`                                          |

### 2.2 `nihongo-srs` (7 refs — pinned via `audit-hardening_20261202` & baked into `nihongo-srs-pre-consolidation-202612.bundle`)

| Archive Ref                                                                | Commit SHA                                 | Milestone / Origin                                            |
| -------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------- |
| `refs/archive/pre-consolidation-202612/audit-hardening_20261202`           | `65c13390fc23621aac312129d76f3f459dee1fd8` | `fix/audit-hardening-20261202`                                |
| `refs/archive/pre-consolidation-202612/bunki-study-device_20261121`        | `84edb6b66def27748216b63e9ef13ecfd2676007` | `claude/bunki-study-device-20261121`                          |
| `refs/archive/pre-consolidation-202612/mac5-grade-speed_20261121`          | `70f9ad063f5dbe9d358f8ac091cd1d708bc34855` | `codex/mac5-grade-speed-20261121`                             |
| `refs/archive/pre-consolidation-202612/origin-main-35a9bac`                | `35a9bacb9199ea6c46a88744dc2751c97811167a` | `origin/main` (vendored shared-study baseline)                |
| `refs/archive/pre-consolidation-202612/review-reading-audio-sync_20261111` | `6f4e3f41bf42b8a9e0d0f35d88da4f36f26adf25` | Detached worktree (also has 10 dirty files snapshotted below) |
| `refs/archive/pre-consolidation-202612/stale-root-nihongo-srs-23f0225`     | `23f0225efdaa5c482b31a7da0f998c4bb22be017` | Stale root checkout `/Users/dhyana/nihongo-srs` (`main`)      |
| `refs/archive/pre-consolidation-202612/unified-engine_20261123`            | `5f2f45fb021d6e328ea91c7890fcadf70da9a37b` | `integrate/unified-engine-20261123`                           |

### 2.3 `sky-lab-vnext` (read-only verification)

- Path: `/Users/dhyana/.dharma/bunki/sky-lab-vnext` (working tree clean, untouched).
- `HEAD` (`refs/heads/main`): `fd6f82212cf74cc8b3f34a290c1dcda2409781aa`
- Existing annotated tag `refs/tags/v14.1-hand-mends-verified` (`282461742c6a4602aaa6d7c1f5be1d068e42cf4d`) resolves to commit `fd6f82212cf74cc8b3f34a290c1dcda2409781aa`.

### 2.4 Foreign Repo Inspection: `/Users/dhyana/worktrees/Bunki-app/no_mistakes_20260926`

- Outer directory `/Users/dhyana/worktrees/Bunki-app/no_mistakes_20260926` is not itself a git checkout; it contains one nested worktree: `01M7Z8VNMBW10JJF4HFG73XQ62`.
- **Foreign GitDir:** `/Users/dhyana/.no-mistakes/repos/deee90577980.git/worktrees/01M7Z8VNMBW10JJF4HFG73XQ62` (remote `origin` = `https://github.com/AmitabhainArunachala/Bunki-app.git`).
- **HEAD (detached):** `26b861b32369536237ca7a0f90440819e0f5a435` (`refs/heads/codex/learner-journey-20261121` inside `deee90577980.git`), containing **71 `no-mistakes(review)` commits** on top of `98e5be2cb` that are absent from `/Users/dhyana/Bunki-app/.git`, plus one unique `refs/stash` (`7bd24cd83708adcf8cd25af4f26d7917e78cf73e`).
- Preserved in full via standalone cloneable bundle `no-mistakes-deee90577980-pre-consolidation-202612.bundle` (passed `bundle verify`, `git clone`, and `git fsck --full --strict`).

---

## 3. Dirty & Untracked File Snapshots (`custody/dirty-snapshots/`)

Every tarball below was built read-only with `COPYFILE_DISABLE=1`, extracted to an isolated scratch dir, and verified **86/86 individual files byte-for-byte** against live SHA-256 digests recorded in `dirty-snapshots/DIRTY_SNAPSHOTS_MANIFEST.json`.

| Tarball                                                       | Source Worktree & HEAD                                                                 | Files |    Tar Bytes | Tar SHA-256                                                        | Notes / Explicit Exclusions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----: | -----------: | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vocab-examples_20261111-dirty.tar.gz`                        | `/Users/dhyana/worktrees/Bunki-app/vocab-examples_20261111` (`e78eb8cea`)              |    13 | `50,132,954` | `f2566c075ea8e63afa320d3a8ed5f221ff661d5cadf281ce1e94231fa9271100` | Includes `decks/kotoba-mine/source/enrichment.json` (`5931bd38...`, 1,027,677 B), rebuilt `.apkg`/`study*.html`/`deck.json`, player, and CI contracts                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `kimi-l2b0-20261107-dirty.tar.gz`                             | `/Users/dhyana/worktrees/Bunki-app/kimi-l2b0-20261107` (`9d8350b29`)                   |     9 |    `751,223` | `5646cf1ae0b491792690449b5a64ca516adac8243e9c973b54255369dda68d2c` | Includes `prototypes/corridor/device-voice.mjs`, `test-dynamic-tts-contract.mjs`, and 7 modified voice/build/gate files                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `l3b0_20261107-untracked.tar.gz`                              | `/Users/dhyana/worktrees/Bunki-app/l3b0_20261107` (`e65b4e532`)                        |     1 |      `1,456` | `46a974ebf8d104a83a745a1309fd4c2aaed3dd3ea5b93dc2912b95c9af5817cb` | Untracked `LAUNCH-LOG.md` (`e9d81dea...`, 2,069 B)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `stale-bunki-app-untracked.tar.gz`                            | `/Users/dhyana/Bunki-app` (`0814aa477`)                                                |    23 |  `1,941,054` | `4dd2ade64c2407045f18a20801f59e4a4c97230f63167e93798d4c6cf451c5a8` | All 23 untracked files: `.tmp-kanji-audit/` (6), `.tmp-kanji-research/` (12), `docs/KANJI_STUDY_SUBSYSTEM/` (5). **Excluded (gitignored regenerable mirrors/deps):** `prototypes/bunki-desktop/site` (371 MiB), `prototypes/bunki-desktop/release` (286 MiB), `prototypes/bunki-desktop/node_modules` (407 MiB), and root `node_modules` (570 MiB).                                                                                                                                                                                                                                             |
| `stale-nihongo-srs-dirty.tar.gz`                              | `/Users/dhyana/nihongo-srs` (`23f0225ef`)                                              |    30 | `11,686,220` | `dca4daa6a9f93968bf7a780b1847059ee353d36dd73c0a5b92a80bf9e738dc25` | 12 modified tracked files (incl. `master/vocab.jsonl`, `app/macos/*`, `tools/*`) + 18 untracked source/provenance files (`sources/{jesc,kftt,tatoeba,wordnet}/{PROVENANCE.json,license.txt}`, `tests/`, `tools/*.py`, `tools/herdr_nihongo/`). **Excluded:** transient `.wrangler/cache/wrangler-account.json` (121 B CLI auth cache, non-source) and gitignored third-party corpus downloads (`sources/{jesc,kftt,tatoeba,wordnet}/*.{zip,tar.gz,bz2,gz,tar.xz}`, ~393 MiB total — restorable via `tools/fetch_enrichment_sources.py` using the archived `PROVENANCE.json` URLs and SHA-256s). |
| `nihongo-srs-review-reading-audio-sync_20261111-dirty.tar.gz` | `/Users/dhyana/worktrees/nihongo-srs/review-reading-audio-sync_20261111` (`6f4e3f41b`) |    10 |    `162,895` | `64f842f88d12bb30877410a4204ccf62b04e3ff5e78c1a51ecf2b4441c6cb4f5` | Bonus custody: all 10 modified tracked files discovered during full-workspace audit (`client/app/*`, `client/audio/*`, `tests/*`, `README.md`).                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

---

## 4. Exact Blob SHAs of the 5 Standalone HTML Blobs (PR-3 Tree Eviction Custody)

Pinned at commit `26eed8164d000fdcbfbfacf9d688d80edc39ffa0` and verified byte-for-byte via clean extraction from `bunki-app-pre-consolidation-202612.bundle`:

| Repo Path                                         | Git Blob SHA-1                             |        Bytes | File Byte SHA-256                                                  | Bundle Restore Match   |
| ------------------------------------------------- | ------------------------------------------ | -----------: | ------------------------------------------------------------------ | ---------------------- |
| `prototypes/corridor/corridor-standalone.html`    | `70e1806cb3f9cfec01aa261220aca824361220c3` | `71,073,755` | `a18830e12776b15d00cac600efbe2e20058fea7a1bafe05fa9e48c096daca468` | Verified byte-for-byte |
| `decks/kotoba-mine/release/study.html`            | `d78ca066381fce01b8b6f98a15a751415b6e615f` | `29,332,041` | `1c6091e8110e88d56378ccb72086a67759851157618fdf00a97741a084c2fabb` | Verified byte-for-byte |
| `decks/kotoba-mine/release/study-mcd.html`        | `2926af4f15d7ee5bbbfca4c5013bb77f3f55131f` | `34,650,089` | `36405dbd5585c5f83f09a5f00835f16cb75c7c40f7fe307169a6106681e1b9df` | Verified byte-for-byte |
| `decks/kotoba-mine/release/public/study.html`     | `52a08c58b2a300184280a70118353e4aa4eb855b` | `28,970,126` | `124a7755301bad613b8c8e4a17b2907ce8fcdee9531249ed6ad2d31dcecbd0a4` | Verified byte-for-byte |
| `decks/kotoba-mine/release/public/study-mcd.html` | `025a6d4f41ac70a0b90be6a07c109f84c372c2c2` | `33,860,806` | `fdb40dde1de8361fc94af464ca04bfadea441435bb272275fb303acd5eb3063b` | Verified byte-for-byte |

Total combined size of the 5 standalone HTML blobs: **197,886,817 bytes (~188.7 MiB)**.

---

## 5. Superseded Apps & Prototypes Inventory (Preserved in Git History & Bundles)

| Path / Artifact                                                  | Current Footprint on `next` (`26eed8164`)                                                                                             | Status & Preservation Pointer                                                                                                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/app/`                                                      | 2.1M (153 files)                                                                                                                      | Legacy Expo/React Native Phase-0 shell; superseded by `prototypes/corridor/`. Preserved in `bunki-app-pre-consolidation-202612.bundle`.                                  |
| `prototypes/bunki-sites-v11/`                                    | 26M (103 files)                                                                                                                       | Historical Next.js Sites v11 snapshot. Preserved in `bunki-app-pre-consolidation-202612.bundle`.                                                                         |
| `prototypes/corridor/cosmos/`                                    | 880K (5 files)                                                                                                                        | Superseded kanji cosmos visualization prototype (`cosmos-{app,data,engine}.mjs`, `cosmos.css`). Preserved in bundle.                                                     |
| `prototypes/corridor/sakai/`                                     | 3.7M (16 files)                                                                                                                       | Superseded BUNKI 境 (SAKAI) slice; also pinned at `refs/archive/pre-consolidation-202612/{kanji-world-slice,sakai-levelup}-20261123`.                                    |
| `design/` and `prototypes/corridor/design/`                      | `design/`: 28K (3 files); `prototypes/corridor/design/`: 7.2M (26 HTML/PNG design studies)                                            | Design canon & stroke/gosai exploration artifacts. Preserved in bundle.                                                                                                  |
| `prototypes/corridor/modules/orbit-preview{,.mjs}`               | 1.3M (10 files)                                                                                                                       | Superseded orbit-preview iframe module & assets. Preserved in bundle.                                                                                                    |
| `prototypes/corridor/sky/{star6,one}` & `sky/v3`                 | `star6`: 1.6M (6 files, active sky data symlinks); `one`: 104K (2 files); `sky/v3`: branch `refs/heads/sky/v3-20261111` (`5954b0ada`) | Sky iterations; `sky-lab-vnext` v14.1 (`fd6f82212`) is archived separately in `sky-lab-vnext-v14.1-pre-consolidation-202612.bundle` and `sky/star7` is active on `next`. |
| `prototypes/corridor/drift-layer.{js,css}` & `prototypes/drift/` | `drift-layer.{js,css}`: 953K (2 files); `prototypes/drift/`: 1.7M                                                                     | Earlier Drift layer prototype & artifact. Preserved in bundle.                                                                                                           |

---

## 6. Complete Worktree Custody Table (Read-Only Audit)

### 6.1 `Bunki-app` Worktrees

| Worktree Path                                                                       | HEAD        | Branch                                                |                                Dirty Files | Custody Artifact                                                                               |
| ----------------------------------------------------------------------------------- | ----------- | ----------------------------------------------------- | -----------------------------------------: | ---------------------------------------------------------------------------------------------- |
| `/Users/dhyana/Bunki-app`                                                           | `0814aa477` | `claude/live-tweaks-20260827`                         |                               23 untracked | `bunki-app` bundle + `stale-root-bunki-app-0814aa477` ref + `stale-bunki-app-untracked.tar.gz` |
| `/Users/dhyana/worktrees/Bunki-app/audit-fixes_20261129`                            | `d6f006f23` | `gemini/audit-fixes-20261129`                         |                                          0 | `bunki-app` bundle + `audit-fixes_20261129` ref                                                |
| `/Users/dhyana/worktrees/Bunki-app/base-check_20261124`                             | `b47d3b699` | detached                                              |                                          0 | `bunki-app` bundle + `sakai-levelup-20261123` ref                                              |
| `/Users/dhyana/worktrees/Bunki-app/base-check2_20261124`                            | `b47d3b699` | detached                                              |                                          0 | `bunki-app` bundle + `sakai-levelup-20261123` ref                                              |
| `/Users/dhyana/worktrees/Bunki-app/bunki-ao-20261123`                               | `44b56e4f2` | `feat/bunki-ao-20261123`                              |                                          0 | `bunki-app` bundle + `bunki-ao-20261123` ref                                                   |
| `/Users/dhyana/worktrees/Bunki-app/bunki-shin-20261123`                             | `20b93a831` | `feat/bunki-shin-20261123`                            |                                          0 | `bunki-app` bundle + `bunki-shin-20261123` ref                                                 |
| `/Users/dhyana/worktrees/Bunki-app/clean-slate-20261123`                            | `0898b5f7a` | `feat/clean-slate-design-law-20261123`                |                                          0 | `bunki-app` bundle + `clean-slate-20261123` ref                                                |
| `/Users/dhyana/worktrees/Bunki-app/codex-rc5-look_20261126`                         | `1a313511f` | detached (ancestor of `whole-app-all-lanes_20261126`) |                                          0 | `bunki-app` bundle (reachable from `c588a1b2d` & `26eed8164`)                                  |
| `/Users/dhyana/worktrees/Bunki-app/kanji-world-slice-20261123`                      | `3d496a95e` | `feat/kanji-world-sakai-slice-20261123`               |                                          0 | `bunki-app` bundle + `kanji-world-slice-20261123` ref                                          |
| `/Users/dhyana/worktrees/Bunki-app/kimi-l2b0-20261107`                              | `9d8350b29` | `kimi/l2b0-20261107`                                  |                          9 dirty/untracked | `bunki-app` bundle + `kimi-l2b0-20261107` ref + `kimi-l2b0-20261107-dirty.tar.gz`              |
| `/Users/dhyana/worktrees/Bunki-app/l3b0_20261107`                                   | `e65b4e532` | `claude/l3b-wave-20261107`                            |                                1 untracked | `bunki-app` bundle + `l3b0_20261107` ref + `l3b0_20261107-untracked.tar.gz`                    |
| `/Users/dhyana/worktrees/Bunki-app/learner_journey_20261121`                        | `98e5be2cb` | `codex/learner-journey-20261121`                      |                                          0 | `bunki-app` bundle + `learner_journey_20261121` ref + quarantined parity spec                  |
| `/Users/dhyana/worktrees/Bunki-app/living-world-20261124`                           | `01afcd3a7` | `integrate/bunki-living-world-20261124` (locked)      |                                          0 | `bunki-app` bundle + `living-world-20261124` ref                                               |
| `/Users/dhyana/worktrees/Bunki-app/no_mistakes_20260926/01M7Z8VNMBW10JJF4HFG73XQ62` | `26b861b32` | detached (foreign repo `deee90577980.git`)            | 0 (`.review-verify.Ir7pK6` transient logs) | `no-mistakes-deee90577980-pre-consolidation-202612.bundle`                                     |
| `/Users/dhyana/worktrees/Bunki-app/sakai-levelup-20261123`                          | `b47d3b699` | `feat/sakai-levelup-20261123`                         |                                          0 | `bunki-app` bundle + `sakai-levelup-20261123` ref                                              |
| `/Users/dhyana/worktrees/Bunki-app/sync-srs-35a9bac_20261202`                       | `576cefe30` | `integrate/shared-study-35a9bac-20261202`             |                                          0 | `bunki-app` bundle + `sync-srs-base-576cefe30` ref                                             |
| `/Users/dhyana/worktrees/Bunki-app/universe-trunk_20261127`                         | `c434ff6cf` | `fable/universe-trunk-20261127`                       |                                          0 | `bunki-app` bundle + `universe-trunk_20261127` ref                                             |
| `/Users/dhyana/worktrees/Bunki-app/v2-consolidation-next`                           | `26eed8164` | `integrate/bunki-v2-consolidation`                    |                                          0 | Active integration trunk (also inside `bunki-app` bundle)                                      |
| `/Users/dhyana/worktrees/Bunki-app/vocab-examples_20261111`                         | `e78eb8cea` | `kimi/vocab-examples-20261111`                        |                         13 dirty/untracked | `bunki-app` bundle + `vocab-examples_20261111` ref + `vocab-examples_20261111-dirty.tar.gz`    |
| `/Users/dhyana/worktrees/Bunki-app/voice-latency_20261123`                          | `094c1c84a` | `feat/voice-latency-20261123`                         |                                          0 | `bunki-app` bundle + `voice-latency_20261123` ref                                              |
| `/Users/dhyana/worktrees/Bunki-app/whole-app_20261123`                              | `3283dead2` | `fable/whole-app-20261123`                            |                                          0 | `bunki-app` bundle (`refs/heads/fable/whole-app-20261123`)                                     |
| `/Users/dhyana/worktrees/Bunki-app/whole-app-all-lanes_20261126`                    | `c588a1b2d` | `fable/whole-app-all-lanes-20261126`                  |                                          0 | `bunki-app` bundle + `whole-app-all-lanes_20261126` ref                                        |
| `/Users/dhyana/worktrees/Bunki-app/whole-app-living-world_20261124`                 | `99768eb27` | `fable/whole-app-living-world-20261124`               |                                          0 | `bunki-app` bundle (`refs/heads/fable/whole-app-living-world-20261124`)                        |
| `/Users/dhyana/worktrees/Bunki-app/wt-pr-1`                                         | `26eed8164` | `pr/1-custody-quarantine`                             |                         active PR-1 branch | PR-1 working branch                                                                            |

### 6.2 `nihongo-srs` Worktrees

| Worktree Path                                                            | HEAD      | Branch                               |                        Dirty Files | Custody Artifact                                                                                                                |
| ------------------------------------------------------------------------ | --------- | ------------------------------------ | ---------------------------------: | ------------------------------------------------------------------------------------------------------------------------------- |
| `/Users/dhyana/nihongo-srs`                                              | `23f0225` | `main`                               | 30 (+1 `.wrangler` cache excluded) | `nihongo-srs` bundle + `stale-root-nihongo-srs-23f0225` ref + `stale-nihongo-srs-dirty.tar.gz`                                  |
| `/Users/dhyana/worktrees/nihongo-srs/audit-hardening_20261202`           | `65c1339` | `fix/audit-hardening-20261202`       |                                  0 | `nihongo-srs` bundle + `audit-hardening_20261202` ref                                                                           |
| `/Users/dhyana/worktrees/nihongo-srs/bunki-study-device_20261121`        | `84edb6b` | `claude/bunki-study-device-20261121` |                                  0 | `nihongo-srs` bundle + `bunki-study-device_20261121` ref                                                                        |
| `/Users/dhyana/worktrees/nihongo-srs/mac5-grade-speed_20261121`          | `70f9ad0` | `codex/mac5-grade-speed-20261121`    |                                  0 | `nihongo-srs` bundle + `mac5-grade-speed_20261121` ref                                                                          |
| `/Users/dhyana/worktrees/nihongo-srs/review-reading-audio-sync_20261111` | `6f4e3f4` | detached                             |                           10 dirty | `nihongo-srs` bundle + `review-reading-audio-sync_20261111` ref + `nihongo-srs-review-reading-audio-sync_20261111-dirty.tar.gz` |
| `/Users/dhyana/worktrees/nihongo-srs/unified-engine_20261123`            | `5f2f45f` | `integrate/unified-engine-20261123`  |                                  0 | `nihongo-srs` bundle + `unified-engine_20261123` ref                                                                            |
| `/Users/dhyana/worktrees/nihongo-srs/voice-latency_20261123`             | `35a9bac` | `feat/voice-latency-20261123`        |                                  0 | `nihongo-srs` bundle + `origin-main-35a9bac` ref                                                                                |

---

## 7. Quarantined `learner_journey_20261121` Parity Spec (Owner: PR-7)

All 12 commits (`62abd3542..98e5be2cb`) of `codex/learner-journey-20261121` are captured in a standalone behavioral parity verifier without editing any of the 17 live test/case files on `next`:

- Verifier: `prototypes/corridor/tools/verify-learner-journey-parity.mjs`
- Quarantine Manifest: `test/quarantine.json` (`ownerPr: "PR-7"`, `deleteInPr: "PR-7"`)
- Exact-Set CI Runner: `scripts/ci/verify-quarantine.mjs`
- Baseline on `26eed8164`: **14 total** — **2 passing honestly** (`lj-01-unstarted-capture-rests-retained-schedule`, `lj-02-tray-start-promotes-unstarted-row`), **12 expected quarantined failures** (`lj-03` through `lj-14`), **0 skipped**.

Run locally:

```bash
node scripts/ci/verify-quarantine.mjs
```

---

## 8. Step-by-Step Restore & Verification Commands

### 8.1 Verify All Custody Checksums

```bash
shasum -a 256 -c ~/.dharma/bunki/PROGRAM/v2-consolidation/custody/SHA256SUMS.txt
```

### 8.2 Restore Any Full Repository & Archive Refs from Bundle

```bash
CUSTODY="$HOME/.dharma/bunki/PROGRAM/v2-consolidation/custody"

# Example: restore Bunki-app + all 17 pre-consolidation archive refs
git clone "$CUSTODY/bunki-app-pre-consolidation-202612.bundle" ./restored-bunki-app
git -C ./restored-bunki-app fetch origin 'refs/archive/pre-consolidation-202612/*:refs/archive/pre-consolidation-202612/*'
git -C ./restored-bunki-app fsck --full --strict
git -C ./restored-bunki-app checkout refs/archive/pre-consolidation-202612/learner_journey_20261121

# Example: restore nihongo-srs + all 7 archive refs
git clone "$CUSTODY/nihongo-srs-pre-consolidation-202612.bundle" ./restored-nihongo-srs
git -C ./restored-nihongo-srs fetch origin 'refs/archive/pre-consolidation-202612/*:refs/archive/pre-consolidation-202612/*'
git -C ./restored-nihongo-srs fsck --full --strict

# Example: restore sky-lab-vnext at v14.1-hand-mends-verified
git clone "$CUSTODY/sky-lab-vnext-v14.1-pre-consolidation-202612.bundle" ./restored-sky-lab
git -C ./restored-sky-lab checkout v14.1-hand-mends-verified

# Example: restore foreign no-mistakes shadow repo (71 review commits on top of 98e5be2cb)
git clone "$CUSTODY/no-mistakes-deee90577980-pre-consolidation-202612.bundle" ./restored-no-mistakes
```

### 8.3 Extract Any of the 5 Standalone HTML Blobs Byte-for-Byte

```bash
git -C ./restored-bunki-app show 26eed8164:prototypes/corridor/corridor-standalone.html > corridor-standalone.html
shasum -a 256 corridor-standalone.html
# Expected: a18830e12776b15d00cac600efbe2e20058fea7a1bafe05fa9e48c096daca468
```

### 8.4 Restore a Dirty/Untracked Worktree Snapshot

```bash
mkdir -p ./restored-dirty-vocab
tar -xzf "$HOME/.dharma/bunki/PROGRAM/v2-consolidation/custody/dirty-snapshots/vocab-examples_20261111-dirty.tar.gz" -C ./restored-dirty-vocab
```
