# Release candidates

Four candidates compete to become the next release on `main`. The owner tries each one on a phone
and a computer and chooses. This file is the same on all four candidate branches.

`main` is what learners use (1.2.3, 8 November 2026). `next` is the staging line. Nothing joins
`next` or `main` without the owner's word. Agents helping with the candidates: read
`docs/candidates/agent-handoff.md`.

## The four

|       | Branch                         | Built from                                              | In one line                                                                              |
| ----- | ------------------------------ | ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **A** | `candidate/A-next`             | `next` at `db76a5b`, 13 Dec                             | Today's staging line: the baseline.                                                      |
| **B** | `candidate/B-room`             | `claude/srs-study-room-20261219` at `98f934d`, 19 Dec   | Everything since 13 Dec on the main working line, plus the SRS Study Room tab (PR #172). |
| **C** | `candidate/C-joined`           | B joined with D on 19 Dec, plus the review fixes (#176) | The most complete: both lines of work in one app.                                        |
| **D** | `candidate/D-second-encounter` | `codex/second-encounter-20261217` at `357e583`, 18 Dec  | The second line: Kyoto, the Atlas and the sky, without the room.                         |

### How they differ

- **A to B** (533 commits over 13 to 19 Dec):
  - The JLPT exam engine, with the 25 older practice sets moved onto it.
  - Safer backup and restore.
  - Study's engine imported byte for byte.
  - The Kyoto street as the first screen, with the star sky one tap away.
  - The kanji page and writing room reworked; Today starts the due card in one tap.
  - Voice that starts while its recording arrives.
  - The star chart, the Wall and the word web.
  - English for all 156 articles.
  - The dictionary indexed by radical (10,384 entries).
  - Three translated phrases for each of the 5,156 N5 to N2 entries.
  - All 18 particles taught, and grammar notes in sentence breakdowns.
  - The SRS Study Room: the whole Nihongo Study app as a tab.
- **B and D share their first 256 commits** after `next`. They split on 17 Dec at `2c647c3`
  ("Index all 10384 dictionary entries by their classical radical").
  - After the split, B has 277 commits: the dictionary and guide depth, article English and the room.
  - After the split, D has 127 commits: the Kyoto street and train, the Atlas and constellation
    map, comparing two passages, verified progress in Me, reading invitations, Today focus and
    recovery fixes.
- **C** is B plus D's 127 commits. 33 files were changed on both sides and are joined by hand,
  keeping both sides' intent; C's merge commit records how each was joined.
- **The Study engine:**
  - A uses Nihongo Study at `53b620e`.
  - B, C and D use Nihongo Study at `84d2ad0`, the tip of `codex/second-encounter-20261217` in
    nihongo-srs.
  - B and C carry 8,512 cards: the frozen 8,508 plus 4 generated cards. D carries 8,508.
- **Not in any candidate:** the room is not joined to a learner's real study record. That waits for
  the owner.

## Trying a candidate

Each candidate is built with the production builder and uploaded on every push to its branch by
`.github/workflows/candidate-preview.yml`, to its own Cloudflare R2 bucket:

|     | Open on any phone or computer                                  | Draft pull request |
| --- | -------------------------------------------------------------- | ------------------ |
| A   | https://pub-f6204c28731440a7a9f2b0b0bc1c0bb1.r2.dev/index.html | #173               |
| B   | https://pub-0f712c7628214f139dd6f0faf80a2a4e.r2.dev/index.html | #174               |
| C   | https://pub-4ace1c3ca69b4d039335dee3b8618f7d.r2.dev/index.html | #176               |
| D   | https://pub-e9397eb9646946f78de9f5fe489a81d5.r2.dev/index.html | #175               |

Each candidate starts as a new learner on that device, and its saved data stays separate from the
other candidates and from the real study record. Features that need a server (live recorded voice,
Mac sync) behave as they do on the live site. These r2.dev addresses are for trying candidates;
Cloudflare rate-limits them.

## Where each candidate stands (19 Dec, night)

From `next / core` on each draft pull request: A at `2dd68f19`, B at `878d010b`, C at `dfccf31b`
and D at `c5ad3846`.

| Check                    | A                | B                | C                | D                |
| ------------------------ | ---------------- | ---------------- | ---------------- | ---------------- |
| `next / core`            | passes           | fails            | fails            | fails            |
| Learner walk (27 steps)  | 27               | 27               | 27               | 26               |
| Lint                     | passes           | passes           | passes           | passes           |
| Unit test files passing  | 238 of 238       | 299 of 309       | 284 of 311       | 253 of 288       |
| Format check             | passes           | fails, inherited | fails, inherited | fails, inherited |
| Release-version (`plan`) | expected to fail | expected to fail | expected to fail | expected to fail |

- **C's failures are inherited.** Of C's 27 failing test files, 10 also fail on B and 17 also fail
  on D. The join added none, and it fixed 11 that fail on D alone. Seven fail on B and D both, so
  they most likely come from the work the two share. `docs/candidates/agent-handoff.md` lists them
  all.
- **D's walk:** the one step D misses is article sound on a phone. D asks for a paired device before
  it plays an article's recording, and A, B and C play it.
- **Release version:** every pull request into `next` must raise the release version. That
  happens once, for the chosen candidate, so all four fail it until then. Because `plan` fails,
  `bunki / fast` and `bunki / required` fail too and the CI battery is skipped.
- **Format check:** B, C and D carry 115 to 202 files that Prettier would reformat, all from the
  work between 13 and 17 Dec. One formatting commit on the chosen candidate clears it.

### Fixed on 19 Dec

- **B:** the room's overnight test fixes (the 8,512-card approval and the new engine's stricter
  vocabulary check).
- **C:** the join's own test fixes, the room's fixes, and D's fixes below.
- **D:** lint (254 errors in test and CI scripts, none in the app) and the module names that kept
  about twenty verifiers from reading the second encounter's modules. About 280 tests run again.
- **B:** the offline Study launch check from the second encounter (`81e4b2cf`). Since 17 Dec
  every install pre-downloads the engine modules a paired device needs offline; the old check
  forbade any, so CI stopped before the unit tests. The check now requires exactly the launch's
  dependency graph, each file verified by its SHA-256, and still no app shell or fonts. C and D
  already had it.
- **B, C and D:** the learner walk took the reader's old automatic first-word demonstration for
  granted. Since 17 Dec the reader offers it as a button ("Try a lookup"); the walk now presses
  it. The product was right; the walk was stale.

### Decisions for the owner

1. **English for articles (C).** B's reader English is shown; D's article editions are kept but
   not used. D's English packs would also need rebuilding against B's rewritten examples.
2. **Radical page (C).** B's radical page is shown; D's radical room is kept but not shown.
3. **Living World craft card (C).** B's card, or D's side panel and group title.
4. **Page Light listen buttons (C).** D's per-side rows, or B's single row.
5. **Word rows (C).** B shows a sense for each word in a kanji row even where D, lacking a
   verified meaning, would show none.
6. **Article pictures (B, C, D).** Since 17 Dec (`73b6791e`) the picture is taller. On a
   1280 × 800 window an article opens on the picture, the headline and one line of text; on a
   1728 px screen about 19 words are in view.
7. **CI time limit.** `next / core` stops at 35 minutes. On 19 Dec at night B and C took 32
   minutes, A 29 and D 26; one earlier D run hit the limit. Raise the limit, or split the unit
   tests across two jobs.
8. **The pairing change on the Haruka line** (`67fd99897`, `shared-study-pairing.mjs`) changed a
   byte-locked file and needs a review before it reaches `next`.

## What a candidate must pass before the owner votes

1. **Its own checks:** `next / core` and the CI battery, run on a draft pull request from the
   candidate into `next`. A failure that also fails on `next` is listed, not hidden.
2. **An independent review:** an agent that did not write the change reads it and can reject it.
3. **A walk on a phone (390 px) and a computer (1728 px):** the same path through every candidate
   (Today, a word, a kanji, Read, Kyoto and the sky, Learn, Me, and for B and C the room), with
   screenshots.
4. **The owner tries it** and votes on its pull request.

The chosen candidate joins `next` in reviewable steps, each with green checks, and `next` goes to
`main` only as a release the owner names.

## Branch history in brief

```
main (1.2.3, 8 Nov)
next (13 Dec): consolidation steps 0 to 7, rc.5, step 9 parts 1 and 2
 └ draft/clean-20261215 (+97) → integrate/day-20261217 (+314) → integrate/all-20261217 (+411)
    └ 2c647c3 (17 Dec, +256): B and D split here
       ├ … → codex/learner-joined-20261217 (+518) → fa41077 (+529) → room (+533) = B
       └ codex/second-encounter-20261217 (+383) = D
```

On 19 Dec the repository had 483 branches. `docs/candidates/branch-ledger-20261219.md` lists every
one, with what it holds that no candidate has:

- 246 are already in `next`, and so in every candidate.
- 37 are wholly inside B or D, and so inside C.
- 2 have a separate history (the CI retry ledger and a runner experiment).
- 198 hold commits that no candidate has as written:
  - 79 of them are from December. D is the large one. 45 are overnight Codex experiments from 16 Dec
    (named wip, hold, rejected, partial), and the rest are small or single branches.
  - 119 are from July to November. Many of these were probably merged long ago under rewritten
    commits.

`archive/branches-20261219` keeps the tip commit of every one of these branches reachable, and its
`ARCHIVE.md` lists each branch with its tip, so any branch can be brought back after it is tidied
away. No branch has been deleted.

## Working agreement (proposed 19 Dec, for the owner's approval)

- Work for a candidate goes to its candidate branch through a pull request, with checks run before
  the push. Never straight to `next` or `main`.
- An experiment lives on `exp/<agent>-<topic>-<yyyymmdd>` and gets a line in the ledger. It joins a
  candidate by pull request or is archived. It is never left loose.
- One change, one purpose; a commit says what changed for the learner.
- Never weaken, skip or delete a test or verifier to get green.
- Nothing is deleted. A branch is tidied away only after the ledger shows that its work is in a
  candidate or is archived.
