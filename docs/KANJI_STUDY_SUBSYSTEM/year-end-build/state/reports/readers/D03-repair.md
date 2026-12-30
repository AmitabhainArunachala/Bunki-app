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

# Second reading: `4ce4cdaf7`

**D03: true for a learner, and the fault of the first repair is gone.** The site was built here and driven at 390 by 844, with three folds of the page of 海 open and "See on the Wall" in the middle of the window.

| Visit | The page afterwards | Record |
|---|---|---|
| nothing done | the same folds, the same place to the pixel, "Save" | unchanged |
| "+ Start Review" on 海, left by Back, Escape or the button (Japanese) | the same folds and place, "Review" / 「復習」, "Saved in Review · 海" | one row of 海, started |
| "+ Start Review" on 山 | the same, and 海 still says "Save" | one row of 山 |
| from the word page 海岸 to its 海, to the Wall, two steps back | 海 says "Review"; the word page stands where it stood | one row of 海 |

The keyboard is on "See on the Wall" each time. A press on the new "Review" opens the choice with Review marked. After a reload the page says the same.

- Small: "Study progress", if it was open before the visit, still says "No history yet"; opened anew it says "Learning, added 2026-12-21".
- A word page has no door to the Wall of its own. One of its two folds is closed on the way back from a kanji's page; that is so without the Wall as well.
- `tools/kanji-page-doors.test.mjs`: 12 of 12.
- Still open, from `WALL-DOOR-repair.md`: with the Wall over a page, that page stays in reach of the keyboard. It belongs to the merge of the two branches.

# Third reading: `20b1cf09f`, the Wall over the first screen

**True, on the old first screen and on the real one.** Nothing was left out of reach, and nothing under the Wall could be reached.

**A correction.** This part first said "both first screens" after a run in which I had only seen the old one: a browser that is driven by a script gets the old screen at every address (`navigator.webdriver`, `sky/mount.mjs`), and one that draws
in software gives the new sky back. For the real screen the browser has to pass for an ordinary one (`realFirstScreen` in the checks does that). The second run below was made so, and I looked at a picture of it. What `WALL-DOOR-repair.md` says about "the sky" is about the old screen.

| | Old first screen | Real first screen (night sky, star7) |
|---|---|---|
| Sizes | 390 by 844, 844 by 390, 1280 by 800 | the same |
| Visits | 86 | 38, two of them given back by my script (below) |

Ways out, each from the menu's gate: the Wall's button, Back, Escape; opened twice; closed with a panel open; the phone turned while it is open; a kanji's page from the panel and back; a word's page and back; the writing room and back;
a tab and back; a reload with the Wall open; 12 seconds standing; after "+ Start Review"; the menu opened and closed twice before; two quick presses on its row; and page, Wall, second page and every Back down to the sky. On the real screen also "Open in Sky"
and back by Escape, and the way in by the seal 表.

After each visit: the same things out of reach as before; the gate opens the menu; the sky draws on and is not paused; the seal 形 changes the view; the level slider takes the arrow keys; the switch to the street can be pressed. While the Wall
stood, Tab and Shift+Tab met only the Wall and the tabs. With the Wall over a kanji's page nothing of that page is in reach any more, which I had left open.

## Beside the row

- **"Open in Sky", then the phone's Back: the app is left.** (A real fault; old, the same at `74da3e2a2`.) What a learner does: on the Wall over the sky opens 日, "Open in Sky", looks at it, presses Back. Should happen: the Wall comes back, as it does with
  Escape and with the 宙 at the top of the sky. Happens: Bunki is gone. Where: `canWalkBack` in `corridor.js` knows the Wall and `S.driftDepth`, but not the Wall's visit to the sky (`state.skyVisit`), so no step is kept for it.
- The report button lies over the seal 表 on this branch, so a finger on the seal's middle does not reach it at phone size. That is the known row D04.
- If the keyboard is in the Wall's search field, the first Back or Escape closes its list and the second one the Wall. That is as it was.

Not looked at: a real phone, a graphics card, a real screen reader, Safari's engine. The sky was drawn in software, so it was slow.
