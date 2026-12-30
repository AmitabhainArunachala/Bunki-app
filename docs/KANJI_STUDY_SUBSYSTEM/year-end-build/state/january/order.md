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

## The check of W04 needs a repair before the ties go up

W04 compares the Wall's older tests with the start of the run and says no as soon as one of their demands is gone. On the joined branch it names two, and neither is a demand that somebody took away:

- **`tools/level-window.test.mjs`, the entry `mountKanjiPoster > host` in the list `CARRIED`.** The list names the places where the learner's level is handed on and where a person has read the code. It is a list of permissions, and the test compares it both ways: a place that is new is red, and a line
  whose place is gone is red as well. The ties hand the port over as a plain argument, so that place is gone and its line had to go (7c27041ce). The one entry then hands the port on from `bootKanjiPoster`, and that line stands there instead (c77117146). One permission fewer is stricter, not weaker.
- **`tools/poster-skip-scope.test.mjs`, the assertion on the note about the Kodansha numbers.** It looked for the numbers in the source between two pieces of code. Since the numbers are counted and no longer typed in (row L01), it asks the function that writes the note, in both languages, and one
  case more was added. The assertion is another one and asks for more. A reader has to confirm it.

The repair, in a change of its own and by another hand than the ties: let the comparison (`scripts/prototype/kanji-checks/same-tests.mjs`) leave out the four lists of permissions of `level-window.test.mjs` (`ASKS`, `CARRIED`, `OPEN`, `MADE_WITH`), and demand in exchange that the test still compares them
both ways. For the second one, name the old and the new assertion in the check with the reason. **M02 and M03 use the same comparison with the start of the run,** so without the repair they could never come true once the one entry has landed.

## A test that has to know the one list of levels

On the joined copy two cases of `scripts/ci/early-review.node.mjs` (lines 374 and 440) are red: "kankenList is not defined". The program lifts the function that makes Me's goals out of `modules/learner.mjs` and runs it with stand-ins, and that function now asks the one list of levels. With the real list handed in, all
11 cases pass; `january/early-review-stand-in.patch` holds the three lines. No case and no assertion changes. It belongs into `claude/kanji-level-list`. The program runs in the job "Node contracts", which is not part of the required check, so nothing but a look into its log would have shown it.

## Two papers to fill in on the way

- `held/W01.json` on `claude/kanji-wall-ties` names the test for the way out of the writing room as `R16.mjs`, without its folder. P02 looks for the file and does not find it. It has to say `scripts/prototype/kanji-checks/R16.mjs`.
- `modules/kanji-levels.mjs` comes with the list of levels and stands on neither list of the boundary paper (`docs/KANJI_STUDY_SUBSYSTEM/boundary.json` and `BOUNDARY.md`, on `claude/kanji-papers`). Whichever of the two lands second adds the line, or P01 turns false.

## Two checks that look too soon

D03 and L01 were false in Safari's engine on 30 December, and the app was right both times. With a wait until the page is at rest both are true in both engines, for all the kanji and lists they ask about. The repair belongs in a change of its own before the two rows are pinned, because the required check would
otherwise turn red by chance on a slow machine:

- **D03** reads the kanji's page before the drawing of its strokes is there, and compares the first 60 characters after the Wall has closed. It has to wait until the words of the page have stayed the same for a second or so. (The number of the stroke runs while a kanji is drawn; it stands among those characters.)
- **L01** reads Me's line about kanji while it still says "Counting your kanji…" and finds no total. It has to wait until no line of Me says that any more.

## Joining with `next`

`state/tools/join.py` settles what clashes when `next` is taken into one of these branches and both sides stay: lines of imports and exports, the rows of "New in this build", the number of unit test files and the number of files that `corridor.js` reads. It leaves every other clash to a
person and says where. In a rehearsal on 30 December, with everything that waits joined with 4c6b93891 in a copy that was not pushed, a person had to settle three places:

- `poster/poster.css`: the rule that holds the page still under the Wall, and the rule that lifts the Wall over a kanji's page. Both stay.
- `scripts/prototype/learner-walk.mjs`: the sentence that counts the checks. With the first screen (#405) and the kanji address there are 12 at each size.
- `docs/KANJI_STUDY_SUBSYSTEM/BOUNDARY.md`: after the ties the Wall asks the app for 18 methods, and what still crosses the boundary is only that the Wall reads the page it lies on (which screen, which language, which look, and whether a page or a dialog lies over it).
