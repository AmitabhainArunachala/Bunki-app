> **Newest state: `19fe527d9`.** The two faults the reader found are repaired. After a refused save the learner reads "Your record is protected. Reload
> before retrying." (the words every other Save uses), and a kanji at rest is not counted: "3 kanji are in Review, 1 is resting." / 「3 字は復習に
> 入っていて、1 字は休み中です。」 (`end-4`, `end-5`). `kanji-learn-row` has a case for each, 12 of 12. The pinned number of test files is 389. The contracts job
> shows only `battery.test.mjs:767`, which is red on `next` too.

# D02 + R10a + R10b: kanji has its row in Learn, and the course ends in Review

Branch `claude/kanji-learn-row`, commit `4176087790`, cut from `claude/kanji-review-card`. `next` had not moved, so there was nothing to
merge from it; `claude/kanji-scoreboard` (66f8ce888) is merged.

> **Later the same day:** `claude/kanji-review-card` and `claude/kanji-check-repair` are merged in and D02 is true in four runs out of four. It is
> pinned; the branch ends at `bafa74d5a`. On it I ran lint, format, the walls, the Wall's 130 cases, `kanji-learn-row`, `kanji-wall-door` and
> `kanji-review-door` (33 of 33), and D01, D02, R10a, R10b, G02, E04 (all true). What follows was written before that.

**Not all green.** R10a, R10b, D01 and G02 are true. D02 works for a learner, but its check is false in most runs, for a reason that
lies in the check. I stopped that row: it is not pinned. One step of the local loop is red, for reasons that are not this change.

## What the learner can do now

- Learn, under Reference, begins with "Kanji Wall" (漢字一覧表). It opens the Wall over Learn. The Wall's way out or one Back leads to
  Learn at the same place, with the keyboard on the row.
- The three doors of the kanji course say what they are, in both languages.
- At the end of a unit one button puts its kanji into Review: "Add these 4 kanji to Review". It asks only for those that are not there
  ("Add the other 2 kanji to Review"). When all are there, a line says so and there is no button.

## D02: why its check is wrong

`D02.mjs` finds the row and hands its element to `canBePressed` in `lib.mjs`, which returns false as soon as that element is no longer in
the page. Learn draws itself again when its late counts arrive (test counts, test catalog, decks), each time with new rows. So the check
often holds an old element and says "cannot be pressed".

- The check on this branch, in the eight runs I made (one of them on the next slice): true in 2, false in 6.
- The same helper on the old row "Reference library", on **untouched `next`**: false 6 times out of 6.

A cure for whoever holds the checks: wait until Learn rests, or look the row up again after a drawing. `learnRests` in
`tools/kanji-learn-row.test.mjs` does the first; the case that uses it passed 7 times out of 7. Then add `held/D02.json`; its words were:
Learn, under Reference, the row "Kanji Wall" stands first; the Wall's own kanji, no data file changed; press the row, choose a kanji, one
Back leads to Learn at the same place; nothing is written.

## The rows, before and after

Before:

    false D02  Learn has no row that begins with Kanji among its 8 rows
    false R10a not named as kanji lessons: ... "Lessons Vocabulary lessons"; ... "Learn 51 characters in words"; ... "Practise 日 in words" ...
    false R10b the end of the unit 日月明田 offers no way to put its kanji into Review

After, on the last build:

    false D02  the row "Kanji Wall Choose a kanji by grade, radical or reading" in Learn cannot be pressed   (see above)
    true  R10a the three doors of the course say kanji lessons in both languages: "Lessons The kanji course and vocabulary lessons",
               "Kanji course: 51 kanji in words", "Kanji course: practise 日 in words", ...
    true  R10b "Add these 4 kanji to Review" at the end of the unit gives each of 日月明田 its one row in Review; before the press there
               was none new
    true  D01, true G02

## The local loop, on 4afe13912

    ok build (17 s) · ok whats-new · ok modules · ok walls (23 s) · ok lint (55 s) · ok format (76 s) · ok types (86 s)
    ok unit-plain (234 s)
    RED unit-browser (1244 s)     18 of 57 files, 2 cases failed, 523 passed, 170 skipped
    ok rows (204 s)               this step stays "ok" with false rows: D02 and G02 were false in it
    ok walk (413 s)

The red step: 17 files fail because WebKit is not installed on this machine, so **nothing here was tried in WebKit**. The other is
`prototype-button-clear-of-count` ("leave the right edge of every row free": 173.125 against 172.5); it fails with the same number on
untouched `next` here.

The commits after 4afe13912 change tests, papers and your runner only. After them I ran again: lint, format, walls, whats-new, the five
rows above, `kanji-learn-row` (8 of 8) and `kanji-wall-door` (11 of 11). Not run again: types, the other unit tests, the walk.

Heavy files left to GitHub that know this code: `card-and-level`, `saved-answer-source`, `corridor-verifier-contracts`,
`verify-seam-leaves`, `srs-hooks`, `word-and-kanji-page`.

## Files

- `modules/kanji-doors.mjs`: the Wall's needs are handed in once (`hostKanjiDoors`); each door calls `openWall` with what is its own. The
  end of a course unit: its score, the button for Review, the doors to the kanji.
- `modules/study-doors.mjs`: the row for the Wall, left out where there is no Wall; the line of the Lessons row.
- `corridor.js`: the calls, and the names of the two course buttons.
- `whats-new.mjs`: the row `kanji-learn`. `held/R10a.json`, `held/R10b.json`. The roster.
- `tools/kanji-learn-row.test.mjs`, new: the row and the way back; no row in the whole-app bundle; the button with none, some and all kanji
  saved; a save that the phone refuses; a second press that finishes the work.
- Five scripts that lift the course out of `corridor.js` are handed its last screen from the new place, every assertion as it was.

## corridor.js

73 lines and 4,016 bytes shorter than `origin/next`; 12 lines and 535 bytes shorter than `claude/kanji-review-card`. Paid by two moves
that came first: the foot of a unit (6 lines) and its score (14 lines). `move-proof.mjs` finds every line in its new place and
unchanged; it exits 1 because of the two lines around each new function, as with 5cc99eb9b.

## The study record

The press writes, in one write, the same saved row that Save and Review on a kanji's page make. It goes through
`commitLearningEnrollment`, the way the word lessons use. No new kind of card, field or storage name; nothing is graded; cards that are
there are not touched. Without the press nothing is written.

## For `claude/kanji-failing-scripts`

I merged it with this branch on trial. One conflict: two neighbouring import lines in `test-kanji-course-ui.mjs`; keep both. With that,
`test-kanji-course-ui` passes 35 of 35 and `test-kanji-course-hooks` 12 of 12. `verify-m4-quests` passes 26 of 26 once its list `SINCE` names
the two lines I changed:

    ['BUTTON#kanji-course-unit-door:Practise 職業 in words', 'BUTTON#kanji-course-unit-door:Kanji course: practise 職業 in words'],
    ['P#:To add a review card, open its full entry and choose Save there.', 'BUTTON#kanji-course-review:Add these 3 kanji to Review'],

All lines of the course that changed (then → now):

- Resume practice with X → Kanji course: resume practice with X · 「X」の練習を再開 → 漢字コース · 「X」の練習を再開
- Practise X in words → Kanji course: practise X in words · 「X」をことばで練習 → 漢字コース · 「X」をことばで練習
- Learn 51 characters in words → Kanji course: 51 kanji in words · ことばで学ぶ 51 字 → 漢字コース · ことばで学ぶ 51 字
- To add a review card, open its full entry and choose Save there. → the button, or "All 4 kanji are in Review."
- "Practice result saved. No review cards were added." loses its second sentence once the button was pressed.

## Noticed and left alone

- The kanji under a finished unit (日 ›) are drawn smaller than the 18 px of the design law; it was so before.
- When the phone refuses a write the app wants a reload, as it does everywhere. Nothing is half-written, and the button stands again.
- A kanji that the learner lets rest counts as "in Review", as in the word lessons.

Pictures: `learn`, `finder`, `page`, `end-1-open`, `end-2-kept`, `end-3-pressed` in `en` and `ja`, before and after; `end-4-save-refused`.
