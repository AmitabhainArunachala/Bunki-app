# The order of the waiting changes, and what lies between them

Found on 30 December 2026 by running the scoreboard of `next` on `claude/kanji-address` (b2cbd291d), the branch that holds most of what waits, and by asking git which branch stands on which.

## One line at the end, not two side by side

`claude/kanji-wall-ties` already holds the Wall on a phone, the Wall in Japanese, the list by levels and the one list of levels, in older states. So the ties, the one entry and the address come after those, not beside them.

1. The way to the Wall (`kanji-wall-door`). Everything else stands on it.
2. Two lines side by side, never two at the gate that add a unit test file:
   - waiting → learn-row → page-doors → page-forms
   - wall-phone → wall-japanese → level-view → level-list with finder-levels
3. ties → one-entry → address.
4. In the gaps: review-card (after waiting) and papers (after the door).

## Five checks to put right first, in one change of its own

`january/check-repairs.patch` holds the repair of all five, 90 lines in ten files, made on 4c6b93891. All of them were tried on the joined copy, in both engines and inside the unit test runner (log, 22:54). It is a change of the checks alone, so it goes up by itself, before the first change that needs it, and a fresh reader reads it. All five came out of the rehearsal. In D03, L01, E03 and W04 the app is not at fault; behind L02 stands a small fault of the app as well.

- **D03** reads the kanji's page before the drawing of its strokes is there, and compares the first 60 characters after the Wall has closed. In Safari's engine that made a right answer false. It waits now until the words of the page have stayed the same for a second.
- **L01** reads Me's line about kanji while it still says "counting your kanji…" and finds no total. It waits now until Me has counted.
- **L02** asks the Wall how each of an invented learner's kanji stands before all kanji have arrived, and in Safari's engine 丐 was not there yet. It waits now until the Wall has all of them (`wallIsFull` in `wall.mjs`, for L01 as well). The learner can meet the same moment: the list names wrong totals until the rest is there
  (`january/noticed.md`, "On the Wall"). That is to be settled on `claude/kanji-level-view` before it goes up.
- **E03** is true in the scoreboard's own runner and false inside the unit test runner, where a held row is checked: that runner puts a function of its own in the place of every `import()`, also of one that is meant for the page. The page now gets the address in words (`loadedIn` in `lib.mjs`). M01 would have met the same.
- **W04** compares the Wall's older tests with the start of the run. Since then other changes have worked on these files for good reasons, and each of them counts as a loss: two musts that were only named have been built (#416), and the note about the Kodansha numbers is asked for in both languages and no longer looked for in the source (row
  L01). It compares now with the file as it stood where the change began. And one kind of line may go: the lists `ASKS`, `MADE_WITH`, `CARRIED` and `OPEN` in `tools/level-window.test.mjs` hold permissions, places where a person has read that the learner's level is handed on. The ties hand the port over as a plain argument, so one of these places is
  gone, and the test itself wants its line gone. M02, M03, M04 and E02 use the same comparison.

## A test that has to know the one list of levels

On the joined copy two cases of `scripts/ci/early-review.node.mjs` (lines 374 and 440) are red: "kankenList is not defined". The program lifts the function that makes Me's goals out of `modules/learner.mjs` and runs it with stand-ins, and that function now asks the one list of levels. With the real list handed in, all
11 cases pass; `january/early-review-stand-in.patch` holds the three lines. No case and no assertion changes. It belongs into `claude/kanji-level-list`. The program runs in the job "Node contracts", which is not part of the required check, so nothing but a look into its log would have shown it.

## Three papers to fill in on the way

- `held/W01.json` on `claude/kanji-wall-ties` names the test for the way out of the writing room as `R16.mjs`, without its folder. P02 looks for the file and does not find it. It has to say `scripts/prototype/kanji-checks/R16.mjs`.
- `held/W04.json` on the same branch says "the 15 files tools/poster-*.test.mjs". The required check looks for a file of that name and is red. It has to name files that exist, `tools/poster-atlas.test.mjs` for one, or say it without a star.
- `modules/kanji-levels.mjs` comes with the list of levels and stands on neither list of the boundary paper (`docs/KANJI_STUDY_SUBSYSTEM/boundary.json` and `BOUNDARY.md`, on `claude/kanji-papers`). Whichever of the two lands second adds the line, or P01 turns false.

## Joining with `next`

`state/tools/join.py` settles what clashes when `next` is taken into one of these branches and both sides stay: lines of imports and exports, the rows of "New in this build", the number of unit test files and the number of files that `corridor.js` reads. It leaves every other clash to a
person and says where. In a rehearsal on 30 December, with everything that waits joined with 4c6b93891 in a copy that was not pushed, a person had to settle three places:

- `poster/poster.css`: the rule that holds the page still under the Wall, and the rule that lifts the Wall over a kanji's page. Both stay.
- `scripts/prototype/learner-walk.mjs`: the sentence that counts the checks. With the first screen (#405) and the kanji address there are 12 at each size.
- `docs/KANJI_STUDY_SUBSYSTEM/BOUNDARY.md`: after the ties the Wall asks the app for 18 methods, and what still crosses the boundary is only that the Wall reads the page it lies on (which screen, which language, which look, and whether a page or a dialog lies over it).
