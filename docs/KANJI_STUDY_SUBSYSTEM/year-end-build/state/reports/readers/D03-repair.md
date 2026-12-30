# Reader's report: the repaired door to the Wall (row D03)

Read at `41562a196`. The site was built here and driven as a phone, 390 by 844. Compared with `380c5a24e`, the state before the repair.

- **The fault of `D03.md` is repaired: true for a learner.** 海 is put into Review on the Wall; on the way back its page says "Review" / 「復習」. The record has the one row, started, and no second one.
- It holds for each way out: the Wall's button (English and Japanese), Escape with the door pressed by the keyboard, and the phone's Back. The keyboard stands on "See on the Wall" again.
- With no fold of the page open, the page also stands exactly where it stood.
- **The repair brings one new fault**, below. It harms nothing in the record; I would repair it before the push, because it also happens to a learner who only looked.

## Faults

1. **The way back closes what the learner had opened, and the page can stand somewhere else.** (A real fault beside the row, new with the repair; `D03-place-lost-after-the-wall.png`.)
   - What a learner does: on the page of 海 opens 「同じ訓読みの漢字の使い分け」, "Books & Dictionaries" and "Sources", presses "See on the Wall", comes back.
   - Should happen: the page as it was; so it is at `380c5a24e`. Happens: the first and the last of the three are closed again, and "See on the Wall" is 1,640 px higher than it was. The learner looks at the
     middle of the dictionaries' list.
   - It also happens when nothing was done on the Wall: with "Sources" alone open it was closed on the way back, and the page had moved by 73 px.
   - Where: `onWallExit` in `modules/kanji-doors.mjs` calls `redraw` after every visit, and `refreshWordSheet` builds the page anew. "Books & Dictionaries" keeps its state, the other folds do not.
   - The test of the repair has no fold open, so it cannot see this. Drawing anew only when the kanji's standing has changed would spare everyone who only looked; the folds would still need keeping for the others.

## What was tried, in order

1. The four visits above, each with the folds open and the door in the middle of the window; then with one fold and nothing done; then with none. The same on the build before the repair.
2. "By a tab": there is none. When the Wall is opened over the page of a kanji, no tab shows under it, neither from the sky nor from the library's list in Learn.
3. The row check D03: true.

## Not looked at

- The page of a kanji other than 海. A word's page has no such door. A real phone.
