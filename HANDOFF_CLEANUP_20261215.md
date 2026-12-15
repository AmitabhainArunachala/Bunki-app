# Bunki cleanup handoff · 15 December 2026

Base `6bdc66b9b01cfdb094fefc2bfaff93cdc01f51f8` on `codex/clean-speak-20261215`. Branch `claude/trusting-johnson-rxx0n3`. This is a task branch. No pull request, merge or deployment exists for it. No release or browser admission has been established.

`HANDOFF_SPEAK_20261215.md` still stands for Speak and is not repeated here. Product decisions and the program handoff for this date are kept in the owner's private program notes, outside this repository. Read those before changing anything a learner sees. This file covers engineering only: where the lines stand, what this branch changes, what was run, what was already failing and what to do next. `HANDOFF_UNRUN_CHECKS_20261215.md` is its companion: the list of check scripts that nothing runs.

Everything marked as run was observed on 15 December 2026 in a Linux container: Node 22.23.5, npm 10.9.9, Vitest 4.1.11, Playwright 1.63.0 with Chromium 158.0.8127.88. Nothing here was run in WebKit, on macOS or on a phone.

## Where the lines stand

| Line                             | Commit                                     | What it is                                            |
| -------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| `main`                           | `62abd35423f52590e18b29d3783dc6de7544b8c3` | Published 1.2.3                                       |
| `next`                           | `db76a5b99c0ce49db553582b4bc05cf73f0e81bc` | 1.3.0-rc.5, 902 commits past `main`                   |
| `draft/clean-20261215`           | `1d85a5ef00b5c3b8d79addc1bf8e5556aa6e61c0` | 97 commits past `next`                                |
| `codex/clean-speak-20261215`     | `6bdc66b9b01cfdb094fefc2bfaff93cdc01f51f8` | The reference candidate: the draft plus the Speak fix |
| `claude/trusting-johnson-rxx0n3` | `a89ee1d68e0e29cc8f89ac08845f7855cf31efa1` | Two code commits past the reference, then notes only  |

The five form one straight line: each is an ancestor of the next. A pull request from this branch into `next` carries the reference's 98 commits, the two cleanup commits and the two notes.

```sh
git fetch origin main next draft/clean-20261215 codex/clean-speak-20261215 claude/trusting-johnson-rxx0n3
git rev-list --count origin/next..origin/codex/clean-speak-20261215
git merge-base --is-ancestor origin/codex/clean-speak-20261215 origin/claude/trusting-johnson-rxx0n3 && echo ancestor
```

The count prints 98. The study engine is unchanged by this branch: `scripts/shared-study-pin.json` pins nihongo-srs `53b620eb814e2bdbf14a8977e66193e329cd3192` and `prototypes/corridor/vendor/shared-study-engine/engine-manifest.json` lists 358 files. The seven speech modules under `prototypes/corridor/modules/nihongo-speech/` keep their own older pin in `SOURCE.json`. That separate pin is deliberate.

## What this branch changes

Two commits, four files. The first changes only which files are packaged. It deletes and edits no source file.

- `f4fc0679` **Stop packaging the lens and the module-graph checker; keep both in source.**
  - `scripts/corridor-assets.mjs`: `lens` leaves `CORRIDOR_REQUIRED_ROOTS`. A new list, `CORRIDOR_SOURCE_ONLY_ASSETS`, keeps `modules/verify-seams.mjs` and `modules/seams-cycle-ratchet.json` out of the assembled site. `CORRIDOR_BUILD_ONLY_EXCLUDED_ASSETS` is untouched, because `data/manifest.json` records that list as `excludedFromPackagedRuntime` and `tools/verify-licence-pools.test.mjs` and `prototypes/bunki-desktop/tools/site-stage.cjs` read it.
  - `tools/sw-shell.test.mjs`: 19 tests become 22. The new group, "source kept out of the release", holds both halves of each change. The lens stays in source with its six plates pinned by SHA-256 and is neither assembled nor cached. The checker and its ratchet stay in source and are neither assembled nor cached. "Step inside" still has its page: `living-world` is a required root, `living-world/lw-modal.mjs` is assembled and `corridor.js` imports it.
- `a89ee1d6` **Remove the unused three dev dependency.** One line in `package.json` and eight in `package-lock.json`. Nothing imports `three`. The Living World and the sky draw with raw WebGL2.

Effect on the built site, with every file hashed on both sides: 11 paths are gone (the nine lens files and the two checker files, 1,520,879 bytes) and none is added. Every other file is byte-identical except `sw.js`, where one line carries the `KAIRO_ASSET_VERSION` stamp, and `build-identity.json`. By the builder's own count, which leaves out `build-identity.json`, the site goes from 22,157 files and 534,288,247 bytes to 22,146 files and 532,767,368 bytes. `artifactSha256` goes from `15ffd4ba364663375dc0c55dd1023e1e89c2868e1e014f05456c91df322b8704` to `bf40b3d2cde9de44a2d886f24f22151b441b45a8586a88a1eaf4979c7c80fd95`, the same value at both cleanup commits.

## Kept on purpose

Unreferenced does not mean expendable. Treat everything below as kept until the owner says otherwise.

- All nine files under `prototypes/corridor/lens/`. The three painted plates and their depth maps (`lens/art/r5-avenue`, `r5-towers`, `r5-unravel`) are the only tracked copies of that art. They entered on 23 November (`260e3fb9`). The "Step inside" door was pointed at the Living World the next day (`8ce06b1b`, already in `next`). No page loads them at `next`, at the reference or here, and `main` has no `lens/` folder at all.
- `prototypes/corridor/living-world/assets/art/ito-loom.jpg` (788,222 bytes). It is packaged, yet no scene in `living-world/lw-data.mjs` names it. A dead-file scan will flag it. Leave it.
- Passage (`passage-view.mjs`, `passage-view.css`, `m4-passage.mjs`) and Worldcraft (`m4-worldcraft.mjs`, `worldcraft-view.mjs`, `worldcraft-host.mjs`, `worldcraft.css`). Their doors were removed on 23 November (`d634470b`). The work is to reconcile their entry points, which is a product decision. An earlier proposal from this seat to delete the lens, Passage and Worldcraft is withdrawn.

## Evidence

Each column is a clean checkout of that commit with its own built site.

| Check                                       | Reference `6bdc66b9`   | `f4fc0679`                     | `a89ee1d6`                              |
| ------------------------------------------- | ---------------------- | ------------------------------ | --------------------------------------- |
| Artifact verification, clean tree required  | pass                   | pass                           | pass                                    |
| `npm test` with the CI settings, Chromium   | 4,515 pass, 69 skipped | 4,518 pass, 69 skipped         | 4,518 pass, 69 skipped                  |
| Test files that differ from the reference   |                        | `tools/sw-shell.test.mjs` only | `tools/sw-shell.test.mjs` only          |
| Suites that cannot start without WebKit     | 3                      | the same 3                     | the same 3                              |
| Learner walk                                | not rerun              | 27 of 27                       | 27 of 27                                |
| Lint and format check                       | pass                   | pass                           | pass, type check and release verify too |
| `verify-offline.mjs`                        | 97 ok, 0 not ok        | 97 ok, 0 not ok                | not rerun, the site is the same         |
| "Step inside" on 織, 門 and 職業            | 3 of 3                 | 3 of 3                         | not rerun, the site is the same         |
| `verify-places-layout.mjs`                  | 101 of 101             |                                | 101 of 101                              |
| Contract group, nine files                  | 66 pass, 7 fail        |                                | the same 66 and 7                       |
| `test-kanji-family.mjs`                     | 7 of 8                 |                                | 7 of 8                                  |
| `modules/verify-seams.mjs`, run from source |                        |                                | PASS                                    |
| `npm ci` from the edited lockfile           |                        |                                | pass, 729 packages, `three` absent      |

`npm test` exits 1 on all three commits in this container, for one reason: three suites need a WebKit binary that is not installed here. They are section 6 of `tools/verify-seam-leaves.test.mjs`, `packages/persistence/test/replication/indexeddb-browser.test.ts` and `packages/persistence/test/replication/restore-browser.test.ts`. The `next / core` runner installs WebKit. The two `verify-offline.mjs` runs differ only in the boot-core byte count (69,087,966 against 69,086,222) and the identity hash.

The "Step inside" check was a throwaway Playwright probe that is not in the repository. It served the built site with `prototypes/bunki-desktop/lib/static-host.cjs`, opened the kanji pages for 織 and 門 and the word 職業 in a phone-sized Chromium, pressed `button[data-living-world]`, waited for `dialog.lw-dialog[open]`, closed it and recorded every request. The door reads "景 Step inside · Living Scene" for 織 and 職業 and "版 Step inside · 3D Craft" for 門. No request went to `lens/` on either build and no page error was logged.

Each of the three new tests was seen failing before it was trusted. Putting `lens` back in the roots fails the first. Dropping the new exclusion fails the second. Adding one byte to a plate fails the first. Removing `living-world` from the roots fails the third. All 22 pass after each was restored.

Not run: WebKit, any phone, macOS and the full battery.

## Rerun order

Run from the repository root with Node 22 and a clean tree. The builder refuses an output folder inside the checkout.

```sh
git rev-parse HEAD
npm ci
mkdir -p "$HOME/.dharma"
proof=$(mktemp -d "$HOME/.dharma/bunki-cleanup.XXXXXXXX")
node scripts/build-corridor-site.mjs --out "$proof/site" > "$proof/build.json"
node scripts/verify-release-gates.mjs --verify-artifact "$proof/site" --require-clean > "$proof/artifact.json"
digest=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).artifactSha256)" "$proof/artifact.json")
node scripts/prototype/learner-walk.mjs --site "$proof/site" --shots "$proof/walk"
npm run lint && npm run format:check && npm run typecheck && npm run release:verify
CI=true KAIRO_BROWSER=chromium KAIRO_SITE_DIR="$proof/site" KAIRO_EVIDENCE_DIR="$proof/unit" KAIRO_ARTIFACT_SHA256="$digest" KAIRO_VERIFIED_ARTIFACT_SHA256="$digest" npm test
KAIRO_SITE_DIR="$proof/site" KAIRO_EVIDENCE_DIR="$proof/offline" node prototypes/corridor/tools/verify-offline.mjs
KAIRO_SITE_DIR="$proof/site" KAIRO_EVIDENCE_DIR="$proof/places" KAIRO_BROWSER=chromium node prototypes/corridor/tools/verify-places-layout.mjs
node prototypes/corridor/modules/verify-seams.mjs
node --test prototypes/corridor/contracts/*/*.contract.test.mjs
node prototypes/corridor/tools/test-kanji-family.mjs
```

Record the commit, the artifact hash, the engine versions and the counts per engine. Report physical-phone evidence separately.

## Failing on the untouched reference

These fail the same way on `6bdc66b9` and on this branch. None is caused by the cleanup. No gate or workflow starts the nine contract files or the kanji-family test, which is why they have gone unseen. One of the nine runs only during a hand-started engine import. `HANDOFF_UNRUN_CHECKS_20261215.md` lists every check in that position.

- **Return contract · G4.** The assertion `history.back at corridor.js:5842 is listed` fails. `prototypes/corridor/contracts/return/door-registry.mjs` lists the sites as `corridor.js:5692` and `corridor.js:5750`. The calls are now at lines 5842 and 5900. First reported by the Codex lead and reproduced here.
- **Source intake contract · G11, check 5.** The contract requires `prototypes/corridor/tools/verify-source-inbox.mjs` to stay byte-identical to a pinned base, `43c898ea…`, last written on 11 November (`4f1cd736`). Two later commits edited the file, on 20 and 22 November (`7d68aacc`, `96174b22`), and it now hashes to `9011c330…`.
- **Parts graph contract · G5, checks 1 and 5.** `upstream archive must be a regular file`. The contract needs `BUNKI_G5_UPSTREAM_ZIP` or `prototypes/corridor/data/kanjivg/upstream.zip`, and that archive is not tracked. This one is the environment.
- **`prototypes/corridor/tools/test-kanji-family.mjs`, test 1.** Five files record the fingerprint of `data/share_alike/words.json` as `d21ff765…`: `data/share_alike/kanji-family.json`, `kanji-course.js`, `kanji-world/rajomon-content.json`, `m4-worldcraft.mjs` and `tools/verify-m4-worldcraft-identity.mjs`. The file changed on 16 November (`087b42bc`) and now hashes to `ed485e7c…`.

In three of the four a record fell behind a later edit. For each, decide whether the edit or the record is right, show the failing test first and then repair that side. Never loosen the assertion.

## Traps

- The service worker registers only over `https:`. The guard in `prototypes/corridor/index.html` is deliberate, so `navigator.serviceWorker.ready` never resolves on `http://localhost`. For offline behavior use `prototypes/corridor/tools/verify-offline.mjs`, which starts its own HTTPS server.
- With npm 10.9.9, `npm install` and `npm uninstall` rewrite `package-lock.json` beyond the change asked for: they drop the `libc` field from six optional platform packages. Edit the lockfile by hand and prove it with `npm ci`.
- `scripts/ci/vh-deck-observed-receipts.json` holds historical fingerprints, one of them for `scripts/corridor-assets.mjs`. The unit test checks each recorded report against its own recorded hashes and the live gate hashes the current files when it runs, so editing `corridor-assets.mjs` needs no receipt change.
- `prototypes/corridor/tools/verify-m4-quests.mjs` reads `CORRIDOR_REQUIRED_ROOTS` by parsing the source text. Keep the literal `export const CORRIDOR_REQUIRED_ROOTS = [` and its closing `];`.
- A pushed task branch starts no workflow. Workflows run on pull requests, manual dispatch, schedules and pushes to `main`. `.github/workflows/next-core.yml` exists on `next` and not on `main`, so a manual dispatch for a task branch may be refused. That has not been tried.
- The full battery (`ci.yml`) checks version progression in its `plan` job, with `node scripts/release/version.mjs verify` against the pull request's base. A pull request that does not raise the version in `release.json` fails there, and the battery shards, which need `plan`, are skipped. Run 49107780821 of 13 December shows exactly that: `plan` failed at that step, `build` passed and the battery was skipped, while `next / core` passed on the same commit. The five battery runs before it, all on 13 December, also ended failed or cancelled. I did not open those.
- `scripts/ci/framework-rosters.json` pins the 253 Vitest files by name. A new test inside a listed file needs no roster change. A new file does.
- An automated browser does not get the learner's first screen. `prototypes/corridor/sky/mount.mjs` gives a driven browser the version 3 sky or none, while a learner gets `star7`.
- `eslint`, `prettier` and the root type check skip `prototypes/**`, where the shipped app lives. A green lint says little about `prototypes/corridor/`.

## Open items from the audit of the reference

"Verified" means this seat read the code and measured it. "Read" means read only. None of this is a removal list. Check runtime reachability, voice fixtures, rights and the release evidence rules before removing anything.

| Item                                                                                                                        | Level    | Status                                                                         |
| --------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| Lens packaged although no page loads it                                                                                     | Verified | Done here, by packaging only                                                   |
| `modules/verify-seams.mjs` and its ratchet packaged with the app                                                            | Verified | Done here                                                                      |
| `three` installed and imported by nothing                                                                                   | Verified | Done here                                                                      |
| 19,287 recorded word and sentence clips, 130.6 MB, in voices outside the locked roster. No code fetches their index         | Verified | Untouched. Needs an archive destination from the owner and about 15 tool edits |
| Fonts packaged twice, 248 identical files, 12.9 MB (`fonts/` and the vendored engine)                                       | Verified | Untouched. The repair belongs in the engine export                             |
| Speech modules in two places, seven files                                                                                   | Verified | Untouched. Reconcile at an intentional export                                  |
| `zod` bundled into each of the five built core modules, about 1.9 MB of 2.35 MB                                             | Verified | Untouched                                                                      |
| Older sky engines loaded only by `?skydir=` or an automated browser                                                         | Verified | Untouched. Move the tests onto `star7` first                                   |
| `modules/orbit-field.mjs` and `modules/nihongo-speech/audio/speech-highlight.mjs` imported by nothing                       | Verified | Untouched                                                                      |
| `assessment-older-sets.mjs` imported by no app code. The 25 older practice sets still run on the first exam engine          | Verified | Untouched                                                                      |
| `prototype-layer.mjs` loads for every learner                                                                               | Verified | Untouched. The leads propose review builds only                                |
| Two navigation layouts                                                                                                      | Verified | Untouched. The owner's choice                                                  |
| 107 candidate readings, 108 files, 15.0 MB                                                                                  | Verified | Untouched. Awaits the owner's selection                                        |
| Which Kotoba build the public site serves. See "Private and public builds" in `decks/kotoba-mine/README.md`                 | Read     | The owner's decision. Nothing has been prepared                                |
| A merge into `next` runs 3 of the 217 gate commands (`lint`, `format-check`, `vitest`), plus the build and the learner walk | Verified | Unchanged                                                                      |
| 147 check scripts that no gate or workflow starts. An earlier count said 184                                                | Verified | Listed in `HANDOFF_UNRUN_CHECKS_20261215.md`. To triage, not to remove         |

## Agreed between the two leads, pending the owner

- Baseline first. Reproduce on a named commit and a clean artifact before any repair.
- Keep Worldcraft, Passage, the Living World and the lens source.
- Two faults in how suggestions read the learner record, and two repairs. A withdrawn review still feeds suggestions. A reading is resolved by spelling where it should come from the encounter. Both are to read through one shared read-only view of the record. No second scheduler, ledger or review store. The failing tests come first. The proposed names are `tools/learning-article-reading.test.mjs` and `tools/learning-suggestion-undo.test.mjs`. Neither exists yet.
- A proposed split of work. This seat: baseline and gates, packaging, the shared record reader and sync preparation. The Codex seat: learner behavior, architecture, design criteria and failing examples. The owner has not adopted it and this note claims no task.

## Next, in order

1. An independent run of this branch by another seat, or by `next / core` with WebKit. Starting that workflow is the owner's call.
2. The Kotoba question, on the published line and apart from this candidate, when the owner asks for it.
3. The three records that fell behind (the return registry, the source intake pin and the kanji-family fingerprint), each as its own small change with the failing test shown first.
4. The shared read-only view of the learner record, after its two failing tests exist.
5. Triage of the 147 unstarted checks in `HANDOFF_UNRUN_CHECKS_20261215.md`. Start with the nine contract tests and the four Speak tests.

Never lower a gate or an assertion to pass. Preserve learner ownership, card IDs, saved records and the pinned scheduler. No merge, release, deployment, spending or use of a real learner record follows from this note. nihongo-srs was not changed by this seat.
