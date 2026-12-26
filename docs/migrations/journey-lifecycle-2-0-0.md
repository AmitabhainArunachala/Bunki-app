# Proposed migration for journey history in Bunki 2.0.0

Opening the shelf can write a `journey.lifecycle/1` command receipt (`kairo:record-host-commands`)
and `m4Journey` state into IndexedDB before the first tap or grade. Version `1.2.3`'s
`prototypes/corridor/record-host.mjs` (`#checkedReceipt`) validates receipts against an epoch-1
allowlist and rejects the unknown `journey` field with `unsupported-command-receipt`, putting the
store into protected refusal even if the learner has done no reviews. Treat the first launch as the
compatibility boundary.

The integration line (`1.3.0-rc.1` through `1.3.0-rc.5`) already enables `JOURNEY_WRITES = true` in
`prototypes/corridor/corridor.js` while `release.json` still records `learnerDataEpoch: 1` and
`rollbackCompatible: true`. Stable admission checks `JOURNEY_WRITES` and requires at least
major version 2 and epoch 2 when enabled. Upgrading from epoch 1 with journey writes enabled
also requires `rollbackCompatible: false` and a migration plan.
Any test or preview profile opened on `1.3.0-rc.1`–`1.3.0-rc.5` with `JOURNEY_WRITES = true` may
already contain `journey.lifecycle/1` entries and must not be assumed readable by `1.2.3` without
checking its store against an untouched pre-`rc` / `1.2.3` backup.

This plan applies if the owner keeps `JOURNEY_WRITES = true`. It proposes version `2.0.0`,
`learnerDataEpoch: 2`, and `rollbackCompatible: false`. The epoch labels the learner-data contract;
changing it does not migrate a record, bump an IndexedDB schema version, or authorize deletion. Keep
production (`main`) on its verified `1.2.3` build until the pre-merge backups, preview rehearsals,
and automated checks below are complete.

## Shared Nihongo Study and ephemeral pre-grade keys

- **Nihongo Study isolation:** Hosted Nihongo Study (`prototypes/corridor/vendor/shared-study-engine/`)
  stores its canonical v4 event ledger in its own IndexedDB namespace (`bunki-shared-study-*` via
  `prototypes/corridor/shared-study-storage.mjs`, or `test-bunki-shared-preview` in preview mode)
  and uses its own canonical sync transport (`docs/srs/SHARED_STUDY_ENGINE.md`). When
  `sharedStudyActive()` is true, Bunki fences legacy review/journey writes
  (`unmapped-shared-contract`). Nihongo Study never reads, writes, or rejects `journey.lifecycle/1`
  receipts, so its paired FSRS event ledger is unaffected by the epoch 1 → epoch 2 boundary.
  Conversely, Bunki's outer `kairo-backup` export/restore covers only Bunki's outer learner record and
  does not include Nihongo Study's separate paired v4 database.
- **Ephemeral pre-grade continuity keys:** Unpaired saved-word review stores an ungraded revealed
  card in `localStorage['kairo-pending-review-v1']` (cleared on `#zen-exit`, grade commit, or
  `recordApp.restore`). Shared Nihongo Study stores its ungraded revealed card and reading scroll
  position under `nihongo.pregrade-attempt.v1:<learner>:<install>` (`localStorage` on web;
  `sessionStorage` in the Mac native shell when `nihongoAppearancePreferences` is present, see
  `prototypes/corridor/vendor/shared-study-engine/client/app/app.mjs`). Neither key is part of the
  durable FSRS review ledger, and `recordApp.restore` clears only `kairo-pending-review-v1`—never
  assume it clears `nihongo.pregrade-attempt.v1:*`. Inspect both keys independently during upgrade
  and restore rehearsals so reloads cannot duplicate a scored grade.

## Upgrade

1. **Rehearse on synthetic copies first:** Run rehearsals on isolated, synthetic copies of a `1.2.3`
   store and backup (and, if applicable, an isolated copy of any `1.3.0-rc.1`–`1.3.0-rc.5` test
   profile). Verify owner identity, card IDs, review history, pinned FSRS-6 parameters and due
   dates, saved words, reading positions, and assessment records. Retain the initial store, backup,
   and SHA-256 checksum for each. Never use a live learner profile for rehearsal.
2. **Prepare release metadata on a dedicated release branch:**
   - Run `npm run release:prepare -- 2.0.0`. Note that `scripts/release/version.mjs` (`prepare()`)
     preserves the current `learnerDataEpoch` (`1`), unconditionally resets `"migration": "none"`
     and `"rollbackCompatible": true`, generates placeholder sections in `releases/2.0.0.md` that
     `release:verify` rejects, and runs `release:sync` with those temporary values.
   - Immediately after `release:prepare`, edit `release.json` by hand to set `"learnerDataEpoch": 2`,
     `"rollbackCompatible": false`, and `"migration": "docs/migrations/journey-lifecycle-2-0-0.md"`.
   - Complete `releases/2.0.0.md` (replacing every generated placeholder marker) and run
     `npm run release:sync` again so `package.json`, `package-lock.json`, and the generated
     `APP_RELEASE` block in `prototypes/corridor/corridor.js` all match epoch 2.
   - Because updating `APP_RELEASE` changes `prototypes/corridor/corridor.js`'s SHA-256, verify each
     voice mutation control (`prototypes/corridor/tools/verify-vh-voice-controls.mjs`) against its
     unchanged assertion, update the pinned source and mutation hashes in
     `scripts/ci/P3-vh-six/operators.json`, and sweep for any other `corridor.js` digest pins before
     final CI admission.
3. **Export live backups and verify on a preview origin BEFORE merging to `main`:** Merging to
   `main` deploys directly to the production phone origin
   (`https://amitabhainarunachala.github.io/Bunki-app/`), where opening the app upgrades in place
   and can write `journey.lifecycle/1` on launch. Complete all of these steps before merge:
   - Check `Me → Settings` on the physical iPhone (and Mac, if used) to confirm the exact installed
     version (`1.2.3`, and record separately if any test or preview profile was opened on
     `1.3.0-rc.1`–`1.3.0-rc.5`).
   - Export an independently verified, dated **pre-RC `1.2.3` backup** from the untouched `1.2.3`
     installation, save a private copy outside browser storage (Files / iCloud Drive on iPhone;
     local archive on Mac), and confirm the export is non-empty, readable JSON, and restorable. If
     any test or preview profile was opened on `1.3.0-rc.1`–`1.3.0-rc.5`, export its RC backup into
     a clearly labeled, separate archive and never substitute an RC export for the pre-RC `1.2.3`
     recovery backup. If export or restore fails, stop and stay on the original installation. Never
     commit or paste backups in Git, logs, or bug reports.
   - Serve the `2.0.0` candidate on a separate preview origin (never the live production origin) and
     test it on the physical iPhone with a disposable copy of the pre-RC `1.2.3` backup (and,
     separately if applicable, a disposable copy of any RC export). Confirm `Me → Settings` reports
     `2.0.0`, offline study and audio work, reload preserves state without duplicating a grade, and
     saved words, `revlog` length, and next due dates match.
   - Rehearse restoring **only the independently verified pre-RC `1.2.3` backup** (keep
     `1.3.0-rc.1`–`1.3.0-rc.5` exports separate; they may already contain `journey.lifecycle/1`
     receipts that `1.2.3` refuses) into a separate, empty browser profile running the retained
     `1.2.3` release archive (`bunki-1.2.3-site.tar.gz` from GitHub Release `v1.2.3`, served on an
     isolated origin or local static host via `prototypes/bunki-desktop/lib/static-host.cjs`) and
     confirm card counts, review-history length, and next due dates match the pre-upgrade `1.2.3`
     snapshot.
4. **Merge and verify live production deployment:** Only after human review, preview acceptance, and
   green `bunki / required` CI on the final tree, merge to `main`. Wait for the entire Pages
   workflow—including `retain and publish numbered release`—to succeed. Then open the production
   origin online, let the service worker finish installing, close all app tabs/windows, reopen, and
   confirm `Me → Settings` reports `2.0.0`, offline reopen works, and saved words and schedules match
   the rehearsal. Stop immediately if the app reports a protected store, missing owner, unexpected
   replacement, or duplicate review.

## Recovery

Preserve the upgraded profile and its storage intact. Never clear site data, uninstall the PWA,
replace its database, reset `main`, move published tags, or point `1.2.3` at an already-upgraded
epoch-2 profile. Never claim rollback works across an epoch 1 → epoch 2 format shift without
verified cross-version evidence. If the app can still export safely, retain a separate, dated
post-upgrade archive and record any refusal message without including learner data.

1. **Primary recovery path (patch forward):** Publish a corrective higher release (`2.0.1` or
   higher) that reads epoch 2 safely. Rehearse it on a disposable copy, verify reopen, backup,
   restore, and further study, and ship through the normal PR, `bunki / required`, and Pages release
   workflow while leaving published tags and release assets immutable.
2. **Returning to the pre-upgrade `1.2.3` state (separate profile only):** Restore only the
   independently verified pre-RC `1.2.3` backup from Upgrade step 3 (never a
   `1.3.0-rc.1`–`1.3.0-rc.5` export) into a separate, empty browser profile serving the retained
   `v1.2.3` release artifact (`bunki-1.2.3-site.tar.gz`) on an isolated origin—never by rolling back
   `main` or reusing the upgraded origin's storage. Compare owner identity, card IDs, counts, and
   due dates against the pre-upgrade snapshot. That restored copy lacks any post-upgrade study; keep
   it isolated from sync and retain the newer profile until post-upgrade work is recovered and
   reconciled. If no verified pre-RC `1.2.3` backup exists, stop and retain both versions for manual
   recovery.

## Verification

- **Release metadata and transition gate:** Run the exact production-admission command with no extra
  CLI flags (`scripts/release/version.mjs verify` rejects positional/flag arguments):
  ```sh
  BUNKI_RELEASE_BASE="${MAIN_SHA:?}" GITHUB_BASE_REF=main npm run release:verify
  ```
  Confirm `release.json`, `package.json`, `package-lock.json`, `APP_RELEASE` in
  `prototypes/corridor/corridor.js`, `releases/2.0.0.md`, and this plan (`Upgrade`, `Recovery`,
  `Verification`) all pass, and require complete `bunki / required` CI on the final tree. Remember
  that `version.mjs` checks metadata schema and transitions only; reviewers must verify by hand that
  `release.json` agrees with `JOURNEY_WRITES` in `prototypes/corridor/corridor.js`.
- **Cross-version upgrade and refusal evidence (Chromium and WebKit):** Current repo checks such as
  `prototypes/corridor/tools/verify-journey-record.mjs` exercise `journey.lifecycle/1` on the
  current runtime only; they do not by themselves prove `1.2.3` → `2.0.0` upgrade or `1.2.3` refusal
  behavior. Before declaring migration or recovery verified, run and record in `releases/2.0.0.md`:
  - Opening independent `1.2.3`-seeded stores (and `1.3.0-rc.*` fixtures where applicable) with the
    `2.0.0` candidate across a no-click shelf visit, reload, interrupted reveal, one grade, Undo,
    and next-day study—comparing schedules, review history, and both `kairo-pending-review-v1` and
    `nihongo.pregrade-attempt.v1:*` so only expected new events differ and repeated loads never
    duplicate a grade.
  - Confirmed first import on a proven empty profile and exact restoration on reopen, plus separate
    refusal checks for foreign ownership, nonempty destinations, interrupted writes, and stale
    pending-review / pre-grade keys (a refused import must leave the destination and its owner
    unchanged).
  - Disposable-copy comparison of the retained `1.2.3` artifact opening an untouched `1.2.3`
    before-image versus opening a `2.0.0`-touched store: confirm protected refusal
    (`unsupported-command-receipt`) leaves the epoch-2 bytes intact and `2.0.0` can still reopen
    them, and rehearse both separate-profile `1.2.3` restore and a forward corrective build.
- **Physical iPhone gate (before merge and after deploy):** Record physical-iPhone Safari and
  installed-PWA evidence separately from desktop browser checks—pre-merge on a preview origin with
  test data (installed identity, backup round-trip, offline study and audio, return navigation, and
  reload) and post-deploy on the published production origin (`Me → Settings` reports `2.0.0` and
  live study continues).

If targeting a compatible `1.3.0` release (epoch 1, `rollbackCompatible: true`) instead of `2.0.0`,
set `JOURNEY_WRITES = false`, prevent every incompatible `journey.lifecycle/1` write, and prove
against the retained `1.2.3` artifact that `1.2.3` can reopen every store produced by `1.3.0`.
Turning off one flag does not by itself prove compatibility or repair any `1.3.0-rc.1`–`1.3.0-rc.5`
profile that already wrote `journey.lifecycle/1` records.
