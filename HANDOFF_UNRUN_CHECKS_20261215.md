# Checks that nothing runs · 15 December 2026

Companion to `HANDOFF_CLEANUP_20261215.md`. Counted on this branch at `08907134f5f867a9c97bc32ce9c9961190f311fc`. For every file counted here the tree is the same as the reference `6bdc66b9`, except `tools/sw-shell.test.mjs`, which the cleanup edited and which is gated. Nothing was removed, moved or wired in. This is a list to triage. It is not a removal list.

## Answer

| Check scripts                             | Files | Lines   |
| ----------------------------------------- | ----- | ------- |
| In the tree                               | 668   | 304,886 |
| Started by a gate or a workflow           | 516   | 247,875 |
| Loaded as a module by something that runs | 5     | 3,302   |
| Started by nothing automatic              | 147   | 53,709  |

The 147 split three ways:

- **128 that nothing leads to.** No gate, roster, workflow, npm script or tooling file names them, even through another file.
- **17 that running code names but never starts.** A comment, a text read or a refusal test. Each naming line was read, and the reason is in the table below.
- **2 that only a hand-typed npm script starts.**

This replaces two earlier figures. The audit of the reference said 184, from a count that did not resolve the gate commands. A first pass of this method said 141. It had missed one legacy workflow that runs from its own folder and the script names that a gate assembles while it runs.

## Read these first

- **All nine contract tests** under `prototypes/corridor/contracts/`. Run by hand on 15 December, six pass and three fail (see "Failing on the untouched reference" in the cleanup note). One of the nine, `learner-state`, is started only by `npm run import:shared-study`, which a person runs during an engine import.
- **Four Speak tests**: `test-speak-core.mjs`, `test-speak-voice.mjs`, `test-speak-inquiry.mjs` and `test-speak-inquiry-browser.mjs`. The first two are the commands that `HANDOFF_SPEAK_20261215.md` runs by hand. The four `speak` gates start `verify-speak.mjs` and nothing else.
- **`test-kanji-family.mjs`**, which fails today (cleanup note), and ten more kanji tests.
- **64 of the 183 `verify-*.mjs` files** in `prototypes/corridor/tools/`. Twelve of the entries are the checks for Worldcraft, Passage and the `m4` rooms. The Worldcraft and Passage doors were removed on 23 November (`d634470b`), so those checks guard code that is kept on purpose and has no door today.
- **This is not only old code.** Twenty-four of the 147 were last changed in December, among them `verify-corridor-performance.mjs`, `verify-webkit-shell-smoke.mjs`, `verify-standalone-webkit-boot.mjs`, `check-everything-on.mjs` and `check-prototype-layer.mjs`.
- **Nine tests of the gate machinery itself** in `scripts/ci/`: five `canonical-*.test.mjs`, two `kotoba-standalone*.test.mjs` and two `vh-hfix2*-report-contracts.test.mjs`. The `ci-contracts` gate names its test files one by one and does not name these.

For each entry the next seat has three honest choices: wire it into a gate with its first run shown, mark it as a hand-run tool where it is documented, or retire it with the feature it guarded. A check that fails when first run is a finding, not a reason to drop it.

## How it was counted

Static reading of the tracked tree. Nothing in this list was run to produce it.

- **What counts as a check.** Tracked files named `verify-*`, `test-*`, `check-*`, `probe-*` or `review-*` (also with `_`), files ending `.test.*` or `.spec.*`, and `test_*.py`. Outside `docs/`, the vendored engine and `node_modules`. A few helpers and one app module match by name only. They are marked where seen.
- **Where a run can start.** First, the 217 gate commands, taken by importing `batteryGates` from `scripts/verify-release-gates.mjs` (195) and `supplementalGates` from `scripts/ci/supplemental.mjs` (22), with the npm scripts they call, plus the four rosters in `scripts/ci/framework-rosters.json`. Second, every workflow and composite action under `.github/`, with `run:` lines, working folders, npm scripts, wildcards and Playwright test folders resolved. Third, by hand: every script in every `package.json`, and the files under `.claude/` and `.devcontainer/`.
- **How a run spreads.** A reached file reaches every tracked file its text names: a path, a relative path, a unique path tail, a file name, a check's stem in quotes, or a name built from a template such as `` `tools/verify-${suite}.mjs` `` when the substituted part is a quoted string in the same module, a module it imports or a module that imports it. Small JSON and TOML files are followed too.
- **Started, loaded or only named.** Each link is graded by its line: starts it (a command line, `spawn`, `exec`, `node --test`), loads it (`import`, `require`), or only names it (a comment, printed text, a text read). "Started" needs an unbroken chain of start or load links back to a gate or a workflow.
- **Cross-check.** Every one of the 147 file names and stems was searched in the text of all workflows, both gate lists as the runner prints them, the roster and the Vitest and Playwright configurations. One hit: `verify-native-readings.py` shares its stem with the gated `verify-native-readings.mjs`, and the gate helper appends `.mjs`.

Limits:

- A path that travels through a data file is followed only where the code was read by hand. One case was found and counted as started: the `vh-voice-controls` gate starts the fixture named in `scripts/ci/P3-vh-six/operators.json`.
- Three places build a file name by string concatenation. They were read by hand. They build names of library modules, not of checks.
- "Started by a gate" does not mean the gate itself runs. A merge into `next` runs 3 of the 217 gate commands (`lint`, `format-check` and `vitest`), and the full battery has its own trap (cleanup note, "Traps"). Six of the started files belong to the legacy workflow `bunki-v11.yml`, which runs only for pull requests that touch `prototypes/bunki-sites-v11/` or the workflow file, or when started by hand.
- The full list of all 668 files with the chain that reaches each one, and the script that produced it, went to the owner with the audit files. They are not in this repository.

## The list

### Nothing leads to it · 128

"Documents" is the number of tracked `.md` or `.txt` files that name the file, which often means it is a documented hand-run tool.

#### `prototypes/corridor/tools/` · 92

| File                                  | Lines | Last change | Documents |
| ------------------------------------- | ----- | ----------- | --------- |
| `check-everything-on.mjs`             | 499   | 2026-12-08  | 0         |
| `check-prototype-layer.mjs`           | 332   | 2026-12-08  | 0         |
| `received-practice-history.test.mjs`  | 145   | 2026-09-28  | 0         |
| `source-reference-sync.test.mjs`      | 187   | 2026-09-28  | 0         |
| `test-approved-voice-gate.mjs`        | 16    | 2026-11-11  | 0         |
| `test-archive-read-recovery.mjs`      | 228   | 2026-11-25  | 0         |
| `test-japanese-lookup.mjs`            | 368   | 2026-11-25  | 1         |
| `test-kanji-course-ui.mjs`            | 982   | 2026-12-09  | 1         |
| `test-kanji-course.mjs`               | 771   | 2026-12-09  | 2         |
| `test-kanji-family-navigation.mjs`    | 970   | 2026-12-09  | 2         |
| `test-kanji-family.mjs`               | 208   | 2026-11-11  | 2         |
| `test-kanji-library-inventory.mjs`    | 147   | 2026-11-11  | 1         |
| `test-kanji-next-reference-ui.mjs`    | 950   | 2026-11-11  | 0         |
| `test-kanji-reference-facts.mjs`      | 266   | 2026-11-11  | 1         |
| `test-kanji-structure-ui.mjs`         | 464   | 2026-11-23  | 1         |
| `test-kanji-structure.mjs`            | 252   | 2026-11-11  | 1         |
| `test-kanji-trust.mjs`                | 387   | 2026-11-11  | 1         |
| `test-library-visibility.mjs`         | 161   | 2026-11-11  | 0         |
| `test-offline-device-voice.mjs`       | 44    | 2026-11-11  | 0         |
| `test-reading-size.mjs`               | 141   | 2026-11-25  | 1         |
| `test-speak-inquiry-browser.mjs`      | 69    | 2026-11-11  | 0         |
| `test-speak-inquiry.mjs`              | 61    | 2026-11-11  | 0         |
| `test-speak-voice.mjs`                | 261   | 2026-12-15  | 1         |
| `test-stroke-speed-control.mjs`       | 223   | 2026-12-09  | 0         |
| `test-visual-handover-fixes.mjs`      | 196   | 2026-12-09  | 0         |
| `test-voice-render-job.mjs`           | 321   | 2026-11-11  | 0         |
| `test-worldcraft-view.mjs`            | 313   | 2026-11-11  | 0         |
| `test_build_articles.py`              | 81    | 2026-10-03  | 1         |
| `test_fresh_sources.py`               | 475   | 2026-10-03  | 0         |
| `test_gloss_heal.py`                  | 190   | 2026-11-16  | 0         |
| `test_hfix2c_calendar.py`             | 46    | 2026-11-11  | 0         |
| `test_import_library_20261003.py`     | 116   | 2026-11-11  | 0         |
| `test_reading_overrides.py`           | 68    | 2026-11-11  | 0         |
| `verify-assessment-study.mjs`         | 137   | 2026-09-30  | 0         |
| `verify-beginner-journey.mjs`         | 107   | 2026-11-11  | 0         |
| `verify-card-audio-review.mjs`        | 144   | 2026-11-22  | 0         |
| `verify-card-audio-taps.mjs`          | 600   | 2026-11-22  | 0         |
| `verify-corridor-doors.mjs`           | 394   | 2026-11-11  | 3         |
| `verify-corridor-performance.mjs`     | 308   | 2026-12-09  | 3         |
| `verify-daily-loop.mjs`               | 171   | 2026-11-11  | 0         |
| `verify-daily-study.mjs`              | 110   | 2026-11-25  | 1         |
| `verify-depth-visibility.mjs`         | 1,444 | 2026-11-11  | 0         |
| `verify-dict-tags.mjs`                | 328   | 2026-11-11  | 4         |
| `verify-dojo-door.mjs`                | 147   | 2026-10-10  | 4         |
| `verify-file-intake.mjs`              | 348   | 2026-11-22  | 1         |
| `verify-guided-lookup.mjs`            | 396   | 2026-11-11  | 0         |
| `verify-hfix-1a.mjs`                  | 963   | 2026-11-11  | 0         |
| `verify-hfix-rooms.mjs`               | 411   | 2026-11-11  | 0         |
| `verify-hfix2c-review-contrast.mjs`   | 256   | 2026-11-11  | 0         |
| `verify-inflected-search.mjs`         | 71    | 2026-11-11  | 0         |
| `verify-journey-corridor.mjs`         | 613   | 2026-12-09  | 0         |
| `verify-journey-record.mjs`           | 866   | 2026-11-11  | 0         |
| `verify-kyoto-opening-facts.mjs`      | 1,284 | 2026-12-08  | 0         |
| `verify-m4-day2.mjs`                  | 410   | 2026-12-09  | 0         |
| `verify-m4-goal-bridge.mjs`           | 261   | 2026-11-11  | 0         |
| `verify-m4-passage.mjs`               | 396   | 2026-11-11  | 0         |
| `verify-m4-quest-adapter.mjs`         | 394   | 2026-11-11  | 0         |
| `verify-m4-quests.mjs`                | 802   | 2026-11-11  | 1         |
| `verify-m4-rooms.mjs`                 | 250   | 2026-11-11  | 0         |
| `verify-m4-worldcraft-host.mjs`       | 272   | 2026-11-11  | 0         |
| `verify-m4-worldcraft-identity.mjs`   | 264   | 2026-11-11  | 1         |
| `verify-m4-worldcraft-projects.mjs`   | 674   | 2026-11-11  | 0         |
| `verify-native-readings.py`           | 723   | 2026-12-08  | 4         |
| `verify-orbit-field.mjs`              | 113   | 2026-11-11  | 0         |
| `verify-passage-preview.mjs`          | 405   | 2026-11-22  | 0         |
| `verify-player-dock.mjs`              | 181   | 2026-11-11  | 1         |
| `verify-player-presentation.mjs`      | 329   | 2026-11-25  | 1         |
| `verify-pr77-ports.mjs`               | 1,085 | 2026-11-11  | 3         |
| `verify-question-face-ear.mjs`        | 453   | 2026-11-22  | 0         |
| `verify-reader-lookup.mjs`            | 230   | 2026-11-11  | 1         |
| `verify-reader-pocket.mjs`            | 1,295 | 2026-11-22  | 0         |
| `verify-record-hint.mjs`              | 1,661 | 2026-09-28  | 0         |
| `verify-record-safety.mjs`            | 338   | 2026-11-22  | 0         |
| `verify-relief.mjs`                   | 132   | 2026-11-11  | 5         |
| `verify-report-entries.mjs`           | 379   | 2026-11-22  | 1         |
| `verify-search-lenses.mjs`            | 148   | 2026-09-28  | 1         |
| `verify-skip-left-parts.mjs`          | 101   | 2026-09-28  | 0         |
| `verify-skip-symbols.mjs`             | 87    | 2026-09-28  | 0         |
| `verify-source-reference-sync.mjs`    | 718   | 2026-10-01  | 0         |
| `verify-speech-lane-all.mjs`          | 413   | 2026-11-22  | 0         |
| `verify-speech-lane-ear.mjs`          | 564   | 2026-11-14  | 0         |
| `verify-standalone-webkit-boot.mjs`   | 288   | 2026-12-08  | 0         |
| `verify-study-hall.mjs`               | 152   | 2026-09-30  | 1         |
| `verify-theme-consistency.mjs`        | 225   | 2026-11-11  | 6         |
| `verify-today-sky.mjs`                | 380   | 2026-11-11  | 2         |
| `verify-vocabulary-chooser.mjs`       | 490   | 2026-11-11  | 1         |
| `verify-voice-lines.mjs`              | 533   | 2026-11-22  | 0         |
| `verify-voice-picker.mjs`             | 224   | 2026-11-14  | 0         |
| `verify-webkit-shell-smoke.mjs`       | 489   | 2026-12-08  | 0         |
| `verify-word-prose-accessibility.mjs` | 339   | 2026-11-11  | 0         |
| `verify-worldcraft-preview-host.mjs`  | 135   | 2026-11-11  | 0         |
| `verify-writing-speed.mjs`            | 439   | 2026-11-11  | 1         |

#### `scripts/ci/` · 9

| File                                  | Lines | Last change | Documents |
| ------------------------------------- | ----- | ----------- | --------- |
| `canonical-decks.test.mjs`            | 65    | 2026-11-11  | 1         |
| `canonical-inputs.test.mjs`           | 51    | 2026-11-11  | 1         |
| `canonical-library-input.test.mjs`    | 51    | 2026-11-11  | 1         |
| `canonical-output-redaction.test.mjs` | 53    | 2026-11-11  | 1         |
| `canonical-parity-redaction.test.mjs` | 46    | 2026-11-11  | 1         |
| `kotoba-standalone-parity.test.mjs`   | 241   | 2026-12-09  | 2         |
| `kotoba-standalone.test.mjs`          | 337   | 2026-12-09  | 1         |
| `vh-hfix2c-report-contracts.test.mjs` | 718   | 2026-11-11  | 0         |
| `vh-hfix2d-report-contracts.test.mjs` | 209   | 2026-11-11  | 0         |

#### `prototypes/corridor/contracts/` · 6

| File                                                      | Lines | Last change | Documents |
| --------------------------------------------------------- | ----- | ----------- | --------- |
| `correction/correction.contract.test.mjs`                 | 148   | 2026-11-11  | 0         |
| `identity/identity.contract.test.mjs`                     | 166   | 2026-12-09  | 0         |
| `learner-projection/learner-projection.contract.test.mjs` | 136   | 2026-11-11  | 0         |
| `return/return.contract.test.mjs`                         | 184   | 2026-11-11  | 0         |
| `source-intake/source-intake.contract.test.mjs`           | 234   | 2026-11-11  | 0         |
| `word-entry/word-entry.contract.test.mjs`                 | 190   | 2026-11-11  | 0         |

#### `scripts/` · 5

| File                              | Lines | Last change | Documents |
| --------------------------------- | ----- | ----------- | --------- |
| `review-assessment-bank.mjs`      | 562   | 2026-09-28  | 0         |
| `review-assessment-bank.py`       | 209   | 2026-09-28  | 0         |
| `review_assessment_audio.py`      | 354   | 2026-09-28  | 0         |
| `review_assessment_audio_test.py` | 136   | 2026-09-28  | 0         |
| `verify-corridor-desktop-dev.mjs` | 251   | 2026-09-28  | 0         |

#### `tools/` · 5

| File                                    | Lines | Last change | Documents |
| --------------------------------------- | ----- | ----------- | --------- |
| `feed/probe-live.mjs`                   | 129   | 2026-09-28  | 1         |
| `feed/verify-native.mjs`                | 650   | 2026-11-11  | 1         |
| `review-store-tutor-hidden.browser.mjs` | 259   | 2026-11-22  | 0         |
| `test-kanji-course-hooks.mjs`           | 590   | 2026-12-09  | 1         |
| `verify-today-sky.mjs`                  | 598   | 2026-11-11  | 2         |

#### `decks/` · 4

| File                                 | Lines | Last change | Documents |
| ------------------------------------ | ----- | ----------- | --------- |
| `kotoba-mine/tools/check_v2.py`      | 108   | 2026-10-04  | 5         |
| `kotoba-mine/tools/review_input.py`  | 25    | 2026-10-04  | 1         |
| `n2n1/tools/test_build_identity.py`  | 58    | 2026-10-10  | 0         |
| `n2n1/tools/test_diversity_audit.py` | 97    | 2026-10-10  | 0         |

#### `prototypes/corridor/` · 3

| File                                   | Lines | Last change | Documents |
| -------------------------------------- | ----- | ----------- | --------- |
| `decks/context-dense/engine.test.js`   | 120   | 2026-12-09  | 2         |
| `maintenance/test_backend.py`          | 466   | 2026-09-28  | 1         |
| `maintenance/verify-report-client.mjs` | 1,172 | 2026-10-13  | 1         |

#### `prototypes/bunki-desktop/` · 2

| File                                    | Lines | Last change | Documents |
| --------------------------------------- | ----- | ----------- | --------- |
| `tools/verify-native-session-owner.mjs` | 76    | 2026-09-28  | 1         |
| `tools/verify-record-sync-host.mjs`     | 129   | 2026-09-28  | 0         |

#### `packages/` · 1

| File                                          | Lines | Last change | Documents |
| --------------------------------------------- | ----- | ----------- | --------- |
| `uri-decoder-compat/test/verify-expo-web.mjs` | 216   | 2026-09-28  | 1         |

#### `prototypes/` · 1

| File                         | Lines | Last change | Documents |
| ---------------------------- | ----- | ----------- | --------- |
| `drift/tools/verify-v11.mjs` | 963   | 2026-08-11  | 14        |

### Named by running code, never started · 17

| File                                                           | Lines | Last change | What the naming line is                                                                               |
| -------------------------------------------------------------- | ----- | ----------- | ----------------------------------------------------------------------------------------------------- |
| `decks/n2n1/tools/check_cards.py`                              | 95    | 2026-10-08  | Named in a docstring of build_n2n1.py                                                                 |
| `prototypes/bunki-desktop/tools/verify-desktop.cjs`            | 712   | 2026-09-28  | A gate test starts it only with bad arguments, to see it refuse; the real check needs a built Mac app |
| `prototypes/corridor/contracts/parts/parts.contract.test.mjs`  | 471   | 2026-12-08  | A rostered test reads its text for stale paths; the contract test itself is not started               |
| `prototypes/corridor/contracts/world/world.contract.test.mjs`  | 167   | 2026-12-08  | A rostered test reads its text for stale paths; the contract test itself is not started               |
| `prototypes/corridor/tools/check_suspect_readings.py`          | 206   | 2026-08-16  | Named in a comment of verify-native-readings.mjs                                                      |
| `prototypes/corridor/tools/test-library-admission.mjs`         | 90    | 2026-11-11  | Named in a comment of verify-library-prototype-shelf.mjs                                              |
| `prototypes/corridor/tools/test-speak-core.mjs`                | 331   | 2026-11-11  | Named in comments of speak-core.mjs; its own header says to run it by hand                            |
| `prototypes/corridor/tools/verify-feed.mjs`                    | 786   | 2026-11-11  | Named in comments and in a printed hint                                                               |
| `prototypes/corridor/tools/verify-h2fix.mjs`                   | 373   | 2026-11-11  | Named in a comment of assessment-view.mjs                                                             |
| `prototypes/corridor/tools/verify-hfix2a-contrast.mjs`         | 62    | 2026-11-11  | Named in a comment of verify-hfix2e-contrast.mjs                                                      |
| `prototypes/corridor/tools/verify-library-prototype-shelf.mjs` | 332   | 2026-11-11  | Named in a comment of a rostered test                                                                 |
| `prototypes/corridor/tools/verify-reader-gloss.mjs`            | 1,211 | 2026-12-09  | Named in a comment of its support module                                                              |
| `prototypes/corridor/tools/verify-voice-legibility.mjs`        | 375   | 2026-11-22  | Named in a comment of modules/ear.mjs                                                                 |
| `scripts/verify-paired-study-browser.mjs`                      | 633   | 2026-11-22  | Named in a comment of a rostered test as a local verifier                                             |
| `scripts/verify-paired-study-real-server.mjs`                  | 761   | 2026-11-25  | Named in a comment of a rostered test as a local verifier                                             |
| `scripts/verify-shared-study-host-audio.mjs`                   | 598   | 2026-11-11  | A rostered test reads its source text; it does not start it                                           |
| `scripts/verify-shared-study-host-browser.mjs`                 | 268   | 2026-11-11  | A rostered test reads its source text; it does not start it                                           |

### Started only by a hand-typed npm script · 2

| File                                                                          | Lines | Script                                                                          |
| ----------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------- |
| `prototypes/corridor/contracts/learner-state/learner-state.contract.test.mjs` | 292   | `npm run import:shared-study`, through `scripts/import-shared-study-engine.mjs` |
| `scripts/verify-integration-manifest.mjs`                                     | 141   | `npm run verify:integration-manifest`                                           |

### Loaded as a module, for completeness · 5

These are not in the 147. Their code is loaded by something a gate starts.

| File                                                  | Loaded by                                              | Note                                                  |
| ----------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------- |
| `prototypes/corridor/modules/verify-seams.mjs`        | `tools/verify-seam-leaves.test.mjs`                    | A check whose functions a gated test imports          |
| `prototypes/corridor/review-caller.mjs`               | `prototypes/corridor/corridor.js`                      | App module, not a check; the name matches the pattern |
| `prototypes/corridor/tools/hfix2e-kt3-proof.test.mjs` | `scripts/ci/vh-batch3-report-contracts.test.mjs`       | A check whose functions a gated test imports          |
| `scripts/ci/test-evidence-fixture.mjs`                | `scripts/ci/battery.test.mjs`                          | Fixture module for the gate tests, not a check        |
| `services/report-relay/test-support.mjs`              | `prototypes/corridor/tools/verify-report-delivery.mjs` | Support module, not a check                           |
