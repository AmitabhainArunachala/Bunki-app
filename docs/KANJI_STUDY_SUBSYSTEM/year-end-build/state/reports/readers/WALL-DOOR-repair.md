# Reader's report: the repaired door of the Wall (`48eeb5594..a384048bd`)

Read at `a384048bd`. The site was built here and driven as a phone at 390 by 844, in part at 430 by 932, 320 by 640 and 1280 by 820.

(What is said here about "the sky" was seen on the old first screen; the real one is in the third reading of `D03-repair.md`.)

**Nothing found that should stop the push.** All five promises hold for a learner. One thing has to be settled when this meets `claude/kanji-page-doors` (below).

| Promise | Result |
|---|---|
| 1. Nothing under the Wall in reach but the tabs | True over Today, Read, Learn, Words, Me and a review with its card turned; true also at 1280 over Today, Learn, Words and the review. Afterwards the same controls are in reach as before and the keyboard is on the gate. Over the sky the words under the Wall are in reach, as before. |
| 2. The phone's Back on `?entry=field` | True: the first Back closes the Wall, the address and the front door stay. |
| 3. One tap opens a kanji and presses nothing else | True: 31 taps at three sizes, none pressed anything else, no row in the record. |
| 4. The room knows what was done | True. Learn says "1 card waiting on Today" after 海; each room stands where it was scrolled to; words typed in the search stay; the turned card stays turned with its four grades, and only the row of 海 is new. |
| 5. One step from a page or the writing room to the Wall | True for both. |

**The study record is the same before and after a visit in which nothing was put into Review:** in Today, Read, Learn, Words and Me.

## The places where a fault was likely

- **A long press** opens the kanji and nothing else. **A swipe** that ends on a kanji, **a pinch**, and **a tap while another finger rests** open nothing, as before. The tap after all of them works.
- **A double tap** beside the kanji still goes back to the whole sheet, a double click of a mouse still goes near. When the panel opens under the first tap of a double tap, the second tap presses the panel, as before.
- **An open list** closes with a tap on a kanji; before the repair it stayed open. The search field gives up the keyboard.
- **The Wall opened at once, while the app is still loading:** nothing under it ever came into reach.
- **Leaving by a tab** after "+ Start Review": the room behind the tab counts it, and nothing is left out of reach.

## For the merge with `claude/kanji-page-doors`

**The Wall over the page of a kanji leaves that page in reach.** Here no learner gets there: the menu lays the page away first. But "See on the Wall" (D03) opens the Wall straight over the page. Opened so on this build, 38 controls of
the page can be reached by the keyboard under the Wall, the page's Save among them, and the tabs cannot. Where: `applyLayerLaw` asks for an open page (`S.stack.length`, "sheet") before it asks for the Wall. `wallMoved` also stops when a page
is open, so the count is left to the redraw of D03.

## Small

- In Read the way back takes 1.4 s after "+ Start Review" and 0.3 s without, on this machine: the room is 33,000 px long and drawn anew. A second, impatient Back in that time leaves Read as well.
- Over a turned card the keyboard stands on nothing after the Wall goes; that screen has no gate.

## What was run

`tools/kanji-wall-door.test.mjs` and `tools/back-one-step.test.mjs`: 40 of 40. The same touches were tried on a build without the repair for comparison.

## Not looked at

- A real phone, and Safari's engine, whose order of touch events may differ from Chromium's. In the SRS Study Room the room covers the menu's gate, so the Wall was not opened there.

# Addendum: five more questions (`a384048bd`, the same code as `2521649a4`)

**A. Never by itself: true.** The Wall opened from the menu in Learn, then: a reload; Back and then Forward; another address and back again; a fresh page in the same browser. The Wall never stood there without a press. No Back was lost: the
first one after a reload or a return goes from Learn to the sky, and only the next one leaves the app.

**B. Presses at bad moments: true.**

| What | What happened |
|---|---|
| two quick presses on the menu's row | one Wall, no kanji pressed, one Back to Learn |
| the Wall's files held back 3.5 s, then a tab | Words, and no Wall when the files come |
| … then Back | the sky, and no Wall when the files come |
| … then the row again | one Wall, one Back to Learn |
| a word card floating over an article | the Wall with nothing under it in reach; one Back to the article at the same place, the card laid away |
| a word page open over the article | the menu lays the page away; one Back to the article at the same place, not to the word page |

**C. Without a network: true.** After the service worker had finished (954 files kept), network off, reload: Learn stands, the Wall opens from the menu, one Back leads to Learn. Two requests failed on the way; nothing of the Wall was missing.

**D. `gate-everywhere.test.mjs` alone on the machine:** 12 passed, 0 failed, 287 s. The case that timed out for the other reader passed.

**E. The phone turned (844 by 390): every row can be reached.** The menu scrolls by 21 px, and all seven controls are free at some time, in English and Japanese. **The page below does move:** once the menu is at its end, the next swipe goes to
the page (150 to 341 px after two swipes, to 1,016 after five), and it stays there when the menu closes. This is older than the new row: with the row taken out, and on an upright phone, a swipe over the menu moves the page just so.
