<!-- The first change of January. Branch: claude/kanji-failing-scripts, head 04166ad84 on 30 December 2026, finished and read by a fresh reader. It adds no unit test file.
Before it goes up: take in the newest `next`, run the short check with tools/corridor-verifier-contracts.test.mjs, and write the two counts (91,024 and 976) and the four hashes anew if the dictionary or the example files have changed
since. The short check was green in every part on 04166ad84 with `next` 246be281b under it (30 December, 18:19 to 18:32 UTC; the seven programs took 493 s). Then fill the three gaps marked with @@ below. It did not go up on 30 December because numbers pinned in the required check would have turned repairs of the last day red. -->

## Why

Seven more test programs for kanji failed, and nobody saw it because no machine ran them. They cover the kanji course, the family panel and its way back, the library's inventory, the marks of the shape finder and the finder's reference data. **All seven run in the required check from now on: 117 cases and one browser program.** Row T03 of the kanji scoreboard.

**What a learner sees: nothing.** No file that a learner gets is in this change.

**Each failure was judged before it was repaired.** `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json` has 21 lines for the seven programs, each with its reason, the commit that changed the app, and the assertion before and after. In all 21 places the test was behind the app; no fault of the app came out of it. No case is dropped and none is skipped.

- **In 9 places no assertion changed.** The program looked for a function in a file it had left, or its stand-in for the app lacked something the app has.
- **In 12 places the expected value changed,** because the app had been changed on purpose:
  - 4 in the 職 識 織 family: a later edition of the example files, still named by hash and size, beside the edition the record was made from.
  - 1 in the way back: a line that was shortened on 28 December, now asked for whole and in its place.
  - 2 in the library: exact counts of a dictionary that has grown (91,024 senses, 976 confirmed ones).
  - 1 in the shape finder: the marks are held to the ink of the page they stand on.
  - 4 in the finder: the two lines a learner reads in place of a sentence that was taken off the page, 220 kanji instead of 60 in two places, and four kanji by name where a zero stood.

**What later changes have to know:** the two counts and four hashes stand in the required check now. A change to the dictionary, the confirmed senses or the example files is red until its number is written there. The message names the program.

**Files (11):** six test programs and the inventory they test in `prototypes/corridor/tools/`, `tools/test-kanji-course-hooks.mjs`, the list that runs them (`tools/corridor-verifier-contracts.test.mjs`), the paper of the judged programs, and the paper row that pins T03.

**What it adds that another open change can collide with:** no unit test file (the pinned number stays), no row in "New in this build", no file that `corridor.js` reads, no place where a learner's data is kept. It adds 7 cases to part 4 of 4 of the unit tests.

## Release

- Product version and release-notes file: none. This goes into `next`.
- Integrated source branches/PRs, if any: none.
- Learner data, card IDs, FSRS parameters and backup compatibility impact: none.
- Migration/recovery plan, if required: none needed.

## Verification

- Relevant local evidence, on this head (@@HEAD@@), which holds today's `next` (@@BASE@@): @@EVIDENCE@@
- On earlier heads, on a machine of its own: the whole local loop with 301 test files and the learner walk (58f469654), and a short list twice (7a20c0a6e, 73169b131). Nothing was red, and none of the seven failed by chance.
- **A fresh reader** checked every reason against its commit at a2e0dff8, ran the programs before and after, and broke the app on purpose in five ways, once for each program that guards something. Its result: nothing was loosened. One reference in the paper named the wrong commit; that is repaired. Two things it left open: one of the five ways to break the app was not caught, and the case did not guard it before either (a way back that forgets the source a search was opened with); and the cost for later changes to the data, named above.
- **Since that reading** the program for the shape finder's marks waits for the Today tab instead of the old door in the head, which #391 took away on purpose, and the programs leave no run folders behind.
- Full `bunki / required` result and any observed retries: `next / core` is the required check for `next`; its result stands on this page. The job "Node contracts" is red on `next` and on every change (`scripts/ci/battery.test.mjs`, line 767). It is not part of the required check, and this change does not touch it.
- Known limitations, including physical-phone coverage: the browser program runs in Chromium.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01K8cW4yWWe2fxfUAQG6eHVX
