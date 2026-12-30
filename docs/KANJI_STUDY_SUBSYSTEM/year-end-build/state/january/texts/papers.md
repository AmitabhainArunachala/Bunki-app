<!-- Draft for the pull request of `claude/kanji-papers` (head ecd5e690e on 30 December 2026). It has not been used. Before it goes up: take in the newest `next`, run the short check on that head and write what was run where @@ stands, look again at every number, and put the session's own link at the end.
If the one list of levels has landed before it, `modules/kanji-levels.mjs` gets its line in both boundary papers, and the numbers below change (25 files of the module, 38 shared, 16 things asked for). -->

## Why

Two papers for the kanji module (rows P01 and L04 of the kanji scoreboard). No file that a learner gets is in this change.

1. **Where the kanji module begins and ends**: `docs/KANJI_STUDY_SUBSYSTEM/BOUNDARY.md`, with the same lists for a program in `boundary.json`. It names the 25 files of the module, the 38 it shares with the rest of Bunki, the 16 things it may ask of Bunki, and what still crosses that line today. A check reads the paper and the code and goes red when they differ.
2. **The table of 152 units** that puts the 2,136 everyday kanji into one order of study. A program worked it out in November, and it lay on a side branch since. The first 13 units are those of the kanji course; the rest is sorted by level, radical and number of strokes, and nobody has checked whether that serves a learner. The note beside it says so. **No screen reads it.** Whether learners are taught from it is the owner's decision.

**What it adds that another open change can collide with:** nothing. No unit test file, no row in "New in this build", no file that `corridor.js` reads, no place where a learner's data is kept.

## Release

- Product version and release-notes file: none. This goes into `next`.
- Integrated source branches/PRs, if any: none.
- Learner data, card IDs, FSRS parameters and backup compatibility impact: none.
- Migration/recovery plan, if required: none needed.

## Verification

- Relevant local evidence, on this head:
  - @@ (rows P01 and L04, walls, lint, format)
- Full `bunki / required` result and any observed retries: `next / core` is the required check for `next`; its result stands on this page. @@
- Known limitations, including physical-phone coverage: papers and one table; nothing to try on a phone.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
