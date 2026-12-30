<!-- Draft for the pull request of `claude/kanji-learn-row` (head 5a9f2938c on 30 December 2026). It has not been used. Before it goes up: take in the newest `next`, run the short check on that head and write what was run where @@ stands, look again at every number, and put the session's own link at the end.
It stands on the waiting kanji and goes up after them. The end of a course unit (R10a, R10b) has left this branch and waits on `claude/kanji-course-end`. -->

## Why

**Learn has a row for kanji.** Under Reference it stands first: "Kanji Wall" (漢字一覧表). It opens the Wall over Learn, and one step back shows Learn where it was. Row D02 of the kanji scoreboard.

**What it adds that another open change can collide with:** one unit test file (`tools/kanji-learn-row.test.mjs`) and one row in "New in this build" (`kanji-learn`). No new file that `corridor.js` reads, no place where a learner's data is kept.

## Release

- Product version and release-notes file: none. This goes into `next`; the row `kanji-learn` in "New in this build" describes it.
- Integrated source branches/PRs, if any: none.
- Learner data, card IDs, FSRS parameters and backup compatibility impact: none. The row opens the Wall and writes nothing.
- Migration/recovery plan, if required: none needed.

## Verification

- Relevant local evidence, on this head:
  - @@ (row D02 in both engines, `kanji-learn-row`, the Go of the new row, the walk)
- Full `bunki / required` result and any observed retries: `next / core` is the required check for `next`; its result stands on this page. @@
- Known limitations, including physical-phone coverage: tried in Chromium on a phone-sized screen, not on a phone.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
