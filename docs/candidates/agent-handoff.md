# Handoff for agents: the release candidates

For any agent, in the cloud or on the owner's computer, that helps carry the four release
candidates to the owner's vote. Read [CANDIDATES.md](../../CANDIDATES.md) first: it says what each
candidate is. This file says how to work on them. It is the same on all four candidate branches.

Last updated: 30 December 2026 (where to start). The gate and the list of open drafts are from 23 December 2026, the rest
from 19 December 2026.

How Bunki should look is set by [`design/target/README.md`](../../design/target/README.md) (the owner, 22 December
2026), for every candidate and every new screen.

## The job in one paragraph

Four candidates (A, B, C, D) compete to become the next release. The owner tries each one on a
phone and a computer and votes on its draft pull request. Our job is to make each candidate honest
and easy to judge: green checks where the product is right, a clear list where it is not, and the
differences between candidates described in plain words. We fix and describe. We never choose,
merge or delete.

## Before anyone sends the owner a build

A build that opens is not yet a build to show. A link goes to the owner only after `scripts/prototype/preview-gate.mjs` has
passed **on the exact address the owner will open**. It opens that address in the browser an iPhone runs, at iPhone size, on a first
visit and in a browser that first opened it three days earlier. It presses every Go, studies a card, presses a speaker and
refuses an empty or silent screen that does not say why.

1. **Every change says what it is.** A commit that touches the app ends with `Whats-new: <row id>`, and the row is in
   [`prototypes/corridor/whats-new.mjs`](../../prototypes/corridor/whats-new.mjs): plain words, a Go that lands on the changed
   thing itself, and what to try there. A change nobody can see ends with `Whats-new: none, <why>`. The required check fails on
   a change with no row and on a row with no change (`scripts/prototype/whats-new.mjs`).
2. **The gate runs by itself.** On every pull request (`preview gate`) against the built site, and at the end of
   `candidate preview` against the address after the upload. A red run is not shown to anyone.
3. **What the address cannot do is said first.** A file-only address has no voice. The list leaves those rows out and says so.
   Say it in your own message to the owner too, before anything else.
4. **After it was shown**, move `SINCE` in `whats-new.mjs` to that build, take the rows out and empty
   `scripts/prototype/whats-new-commits.json`. The next list starts from there.

## Open drafts, and which files each one owns (23 December 2026)

Look here before you start, so two agents don't change the same files. All are drafts, and only the owner merges. The
state of a draft is on the draft itself; this list says what each is for.

**Start from `next`.** The joined draft, `claude/joined-next-20261223`, landed there on 25 December 2026 as #229. It held #218,
#219, #220, #221, #222, #223, #224, #226 and #227 and the work of `claude/youthful-babbage-wh2dun` (the Study Room's look, the
speaker-only voice, extra practice). The table below is the list of 23 December 2026 and is history now. Where the app is going
stands in the [master plan](../master-plan/README.md).

| Draft           | Branch                                       | What it does                                                                            | Files it owns                                                                                                                                                                                                                                                                                              |
| --------------- | -------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| joined          | `claude/joined-next-20261223`                | The next version: everything above in one, a true "New in this build", and the gate     | `whats-new.mjs`, `prototype-layer.*`, `scripts/prototype/`, `shared-study-runtime.mjs`, `decks/player/room-skin.*`, and the files of the drafts it holds: `modules/srs-days.mjs`, `modules/study-day.mjs`, `decks/player/quick-answer.js`, `tools/musts.test.mjs`, `tools/one-clock.mjs`, `design/target/` |
| #225            | `claude/word-card-studio-20261223`           | The card studio: making word pages in the approved look. Goes in after the joined draft | `design/studio/`, `.agents/skills/make-word-card/`                                                                                                                                                                                                                                                         |
| #217            | `claude/clear-breaks-20261222`               | Parked. A look the owner turned down, kept for its page structure                       | nothing; take ideas, not the look                                                                                                                                                                                                                                                                          |
| nihongo-srs #11 | `claude/study-day-20261223` (in nihongo-srs) | The Study Room's day starts at 04:00 too                                                | the shared engine's day rule. It goes out last, to the sync server, the web, Mac and iPhone apps and Bunki's import together: a half release stops the Study Room syncing                                                                                                                                  |

**If you work on scheduling, review or due dates**, read [ADR-006](../adr/ADR-006-one-scheduler-anki-days.md) first. Every
surface asks `modules/srs-days.mjs` for a date, and a surface that works one out for itself turns the required check red.
The shared Study Room is the exception: it runs the engine from the nihongo-srs repository, and its day rule has to be
changed there.

## Hard rules

- Never push to `main` or `next`. Never merge a pull request. Never force-push or rewrite history.
- Nothing connects to a learner's real study record. The Study Room stays separate until the owner
  says otherwise.
- Never weaken, skip or delete a test or a verifier to get green. Where B's and D's tests contradict
  each other, list it as a decision for the owner in CANDIDATES.md instead of picking a side.
- Never delete a branch or a tag. `archive/branches-20261219` keeps every old branch reachable.
- Do not edit `prototypes/corridor/vendor/` or `data/shared-study/`: they are imported byte for byte
  from the Study engine and are checked by hash.
- Never write tokens, keys, email addresses, home folders or machine names into the repository,
  into commits or into pull request text. Secrets live only in the repository's GitHub secrets.
- No model names in commits, code or pull request text.
- The candidate pull requests stay drafts.

## Where things are

| Candidate | Branch                         | Draft PR | Open on any phone or computer                                  |
| --------- | ------------------------------ | -------- | -------------------------------------------------------------- |
| A         | `candidate/A-next`             | #173     | https://pub-f6204c28731440a7a9f2b0b0bc1c0bb1.r2.dev/index.html |
| B         | `candidate/B-room`             | #174     | https://pub-0f712c7628214f139dd6f0faf80a2a4e.r2.dev/index.html |
| C         | `candidate/C-joined`           | #176     | https://pub-4ace1c3ca69b4d039335dee3b8618f7d.r2.dev/index.html |
| D         | `candidate/D-second-encounter` | #175     | https://pub-e9397eb9646946f78de9f5fe489a81d5.r2.dev/index.html |

- `CANDIDATES.md`: what each candidate is, how they differ, where each stands, and the owner's
  decisions. Same bytes on all four branches.
- `docs/candidates/branch-ledger-20261219.md`: all 483 branches of 19 December and what each holds
  that no candidate has.
- `archive/branches-20261219`: keeps the tip of every one of those branches reachable;
  `ARCHIVE.md` on it lists them.
- `.github/workflows/candidate-preview.yml`: on every push to `candidate/**`, builds the site with
  the production builder and uploads it to that candidate's Cloudflare R2 bucket. About 10 minutes.
- PR #172 is the Study Room on its own (`claude/srs-study-room-20261219`); B was built from it.
- The Study engine is nihongo-srs. A pins `53b620e`; B, C and D pin `84d2ad0`.

## Where each candidate stands tonight

From `next / core` on each draft pull request, on the commits named.

| Check                      | A `2dd68f19` | B `878d010b` | C `dfccf31b` | D `c5ad3846` |
| -------------------------- | ------------ | ------------ | ------------ | ------------ |
| `next / core`              | passes       | fails        | fails        | fails        |
| Unit test files passing    | 238 of 238   | 299 of 309   | 284 of 311   | 253 of 288   |
| Unit tests failing         | 0            | 19           | 46           | 83           |
| Learner walk (27 steps)    | 27           | 27           | 27           | 26           |
| Lint                       | passes       | passes       | passes       | passes       |
| Format check               | passes       | fails        | fails        | fails        |
| `plan` (release version)   | fails        | fails        | fails        | fails        |
| `next / core` time (of 35) | 29 min       | 32 min       | 32 min       | 26 min       |

- **C's 27 failing files are all inherited.** 10 also fail on B and 17 also fail on D. The join
  added none, and it fixed 11 that fail on D alone.
- **`plan` fails on purpose** until the owner picks a winner and it gets a new release version.
  Because `plan` fails, `bunki / fast` and `bunki / required` fail too and the CI battery shards
  are skipped. That is not a test failure; ignore it until the version is raised.
- **D's missing walk step** is article sound on a phone: D asks for a paired device before it plays
  an article's recording. A, B and C play it.

### The failing test files

All under `prototypes/corridor/tools/`, each named `<name>.test.mjs`.

- **On B, C and D (7):** corridor-verifier-contracts, shared-study-embed-voice,
  verify-canonical-sheets, verify-canonical-sheets-independent, verify-design-law-sheets,
  word-and-kanji-page, word-page-fold-and-facts. These most likely come from the shared work before
  the 17 December split. A fix here helps all three.
- **On B and C, not D (3):** kanji-example-words (5.1 s against a 5 s limit),
  verify-seam-leaves, verify-sharded-passages.
- **On D and C, not B (17):** annotated-review-controls, cloze-annotation-guard,
  example-sources-not-labels, poster-atlas, poster-detail, poster-detail-language, poster-query,
  poster-skip-scope, poster-visit, pr9-assessment-start-capacity, record-port, saved-answer-source,
  shared-study-answer-layout, small-fault-8-annotated-cloze, srs-hooks, today-word-pick,
  voice-lines.
- **On D only (11), already fixed in C:** living-world-recall, poster-detail-style,
  shared-study-bfcache-lifecycle, shared-study-canonical-host, shared-study-fixtures,
  shared-study-paired-host, shared-study-paired-host-controls, shared-study-sync-lifecycle,
  small-fault-7-breakfast-meaning, verify-licence-pools, verify-mastery-intent.

## Checking a candidate on your own machine

Use a fresh worktree per candidate and a real `node_modules`.

```sh
git fetch origin candidate/C-joined
git worktree add ../bunki-C FETCH_HEAD
cd ../bunki-C
npm ci

# The production build. It only writes under ~/.dharma (or $RUNNER_TEMP when CI is set),
# and it refuses a node_modules that is a symlink.
node scripts/build-corridor-site.mjs --out ~/.dharma/bunki-candidates/C/site

# The 27-step learner walk, at 1280 × 800 and on a phone.
node scripts/prototype/learner-walk.mjs --site ~/.dharma/bunki-candidates/C/site \
  --shots ~/.dharma/bunki-candidates/C/walk

# The offline Study launch check in a real browser.
KAIRO_SITE_DIR=~/.dharma/bunki-candidates/C/site \
KAIRO_EVIDENCE_DIR=~/.dharma/bunki-candidates/C/study-evidence \
  node scripts/verify-shared-study-browser.mjs

npm run lint
npm run format:check
npx vitest run prototypes/corridor/tools/word-and-kanji-page.test.mjs   # one file
npx vitest run                                                           # all, ~20 to 30 min
```

- `npm test` runs the Study checks first and vitest only if they pass, so one Study failure hides
  every unit test. Run the pieces separately when you need to see everything.
- Tests in `scripts/ci/*.test.mjs` are not in the vitest config. Run them with `node --test`; some
  need `node --experimental-vm-modules --test`.
- The build is about 550 MB. Delete old builds when you are done.

## Traps we have already hit

- **Compare by commit hash.** Several agents fetch into the same clones, so a branch name in a
  local clone can move under you. Before you build on a branch or push to it, check its remote
  tip:

  ```sh
  git ls-remote origin 'refs/heads/candidate/*'
  ```

- **Each push restarts work.** A push to a candidate branch restarts its preview upload and its
  `next / core` run (both cancel the run in progress). Push each branch once, then wait about 30
  minutes for the result.
- **If a push is rejected,** someone else pushed first. Fetch and merge, then push. Never force.
- **Voice hash pins.** `scripts/ci/voice-reader-order.node.mjs`, `voice-bundled-quote.node.mjs`,
  `voice-context.node.mjs` and `voice-reader-boundaries.node.mjs` pin the SHA-256 of the voice
  files they check. When you change one of those files, update its pin and confirm the pin matches
  the file with `shasum -a 256` (or `sha256sum`).
- **The source-reading tool.** About twenty verifiers read the app through
  `prototypes/corridor/tools/authored-corridor-source.mjs`, which lifts every module's top-level
  names into one scope. It refuses export or import aliases (`export { a as b }`), default exports
  and imports, the same top-level name in two modules, and imports from outside `modules/` and
  `data/**/*.mjs`. Name things once, under their public name.
- **The lockfile.** Some npm versions rewrite unrelated fields of `package-lock.json` during
  `npm install` or `npm uninstall`. For a dependency change, edit `package.json` and only the
  matching lockfile entries by hand, check that `git diff` shows nothing else, then prove it with
  `npm ci`.
- **Formatting.** B, C and D carry 115 to 202 files that Prettier would change. Do not reformat
  them piece by piece: it buries real changes. One formatting commit goes on the winner after the
  vote. Format only the files you touch, with the repository's `.prettierrc.json`.
- **Byte-identical files.** `CANDIDATES.md`, this file, the branch ledger and the preview workflow
  are the same on all four branches. Change them once, copy the same bytes to each branch, and
  check with `git hash-object`.

## Open work, in order

1. **The phone and computer walk** (CANDIDATES.md, "What a candidate must pass", step 3). The same
   path through every candidate at 390 px and 1728 px wide: Today, a word, a kanji, Read, Kyoto and
   the sky, Learn, Me, and the room on B and C. Screenshots side by side, with each difference
   between candidates named in one line.
2. **The 7 failures on B, C and D.** Find the cause once, fix it on all three.
3. **C's other 20 failures** (3 from B's side, 17 from D's side). Where the same file fails on B or
   D, port the fix there too. Where the two sides' assertions disagree, write it up as an owner
   decision.
4. **An independent review of C's join** by an agent that did not write it: the 33 files joined by
   hand, and the test changes made for the join.
5. **The pairing change** `67fd99897` (`shared-study-pairing.mjs`) changed a byte-locked file and
   needs a review before it reaches `next`.
6. **Smaller items:**
   - D's own licence test still expects 110 files while D lists 224.
   - `test-further-english` needs D's English packs rebuilt against B's examples; this waits for
     the owner's decision 1.
   - `kanji-example-words` takes 5.1 s against a 5 s limit. Find why it is slow; raising the
     limit needs the owner's word.
7. **The CI time limit** (owner decision 7). B and C take 32 of the 35 minutes. Prepare a
   proposal (a higher limit, or the unit tests split over two jobs); do not change `next`'s
   workflow without the owner.
8. **After the vote only:** the formatting commit, the release version, joining `next` in
   reviewable steps, matching the Study engine pin in nihongo-srs, and tidying branches under the
   working agreement once the owner approves it.

## How to hand work back

- Small, checked fixes may go straight onto a candidate branch as new commits. Larger work goes on
  `exp/<agent>-<topic>-<yyyymmdd>`, branched from the candidate, with a draft pull request into
  that candidate branch.
- Before you push, run the checks for what you changed (the test file, lint on those files, and
  the walk if the change is visible) and say in the commit what you ran.
- A commit says what changed for the learner, or what was wrong and why the fix is right.
- When a number in "Where each candidate stands" changes, update CANDIDATES.md and this file on all
  four branches.
- Write your status in the candidate's draft pull request or in this file, never only in a chat
  that others cannot see.
- Leave the owner a short, plain summary: what changed, what you checked, what is still open, and
  any decision that is theirs.
