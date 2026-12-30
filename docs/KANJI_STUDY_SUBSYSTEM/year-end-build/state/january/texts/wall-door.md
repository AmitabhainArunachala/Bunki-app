<!-- Draft for the pull request of `claude/kanji-wall-door` (head c402f20a9 on 30 December 2026). It has not been used. Before it goes up: take in the newest `next`, run the short check on that head and write what was run where @@ stands, look again at every number, and put the session's own link at the end.
The two points of `january/wall-door.md` are named below under "Known limitations"; whichever is repaired first leaves there. The text is long; what was found while #393 and #400 were read may be said in three lines. -->

## Why

Bunki has a wall of more than 5,000 kanji, and no tab led to it: the way stood on the first screen only. Now **Bunki's menu has the row "The Kanji Wall" (漢字一覧表) wherever the menu stands**. The Wall opens over the room the learner is in, and one step back (its own button, Escape, or the phone's Back) returns to that room. A kanji page opened from the Wall closes back onto the same Wall.

It makes three rows of the kanji scoreboard true: D01 (a door to the Wall from every tab), R16 (one step out of the writing room) and P02 (every paper names files that exist).

**It takes the place of #393 and #400**, from the same branch. Each time a reader found a real fault, and it was repaired; the findings are answered there. What is new since #400 is one rule and its test: the page under the Wall cannot be moved.

What had to be put right so that the door is a good one, each seen in the running app:

- Over a review card, the keys that grade the card still reached it under the Wall, and the four grade buttons stayed uncovered at the foot of the screen.
- An article's seal stood above the Wall.
- The phone's Back did not close the Wall.
- The way out was called "Sky" everywhere, also where no sky lies behind the Wall.
- On a slow phone the first opening takes some seconds, and the press got no answer until then.
- The writing room, opened from the Wall, came back as an empty sheet after one press on its own Back (R16).

Found while #393 was read and checked, and repaired here:

- Shift+Tab from the Wall reached the grades of a covered review card, and Enter graded it unseen (Devin). Everything the Wall covers in a room is out of reach now, except the tabs.
- On the old front door ("Field") the phone's Back left the app instead of closing the Wall (Devin).
- One finger tap on a kanji could also press "+ Start Review", which had just appeared under the finger, and so write into the study record. This is older than the door, but the door brings the Wall to every tab.
- After "+ Start Review" on the Wall, the room under it kept its old count. It is drawn again when the Wall goes, and stays where it was scrolled to.
- When the Wall went from the first screen, the keyboard stood nowhere. It stands on the menu's gate again.
- In Japanese the new word on the way out, 戻る, was 11.5 px high. It is 18 px now, as the design law asks of kanji that can be pressed and as the old mark 宙 in its place is.
- The Go of the new row in "New in this build" stopped at the open menu, where the preview layer puts its own button away, so its check at a wide window was red. The Go opens the Wall over Learn now. The check is unchanged.

Found while #400 was read, and repaired here:

- With the Wall open over an article, a finger or the wheel that began on the tabs moved the article underneath, and so did the wheel over the head of the lifted view. The new place was stored as the reading place. The keys did the same: End, pressed on a tab, sent the article to its end. **A room does not move any more while the Wall is open over it.** The app's dialogs hold the page in the same way.

How to read it: the first commit is a pure move out of `corridor.js`, the second is the change itself. The later ones are tests, papers and the repairs listed above; "waiting for a press to land stands with the word slips" is a second pure move, which pays for the lines of the repair. One commit puts a path right in the paper row of E04, a slip of #392 that kept row P02 false.

**What it adds that another open change can collide with:** one unit test file (`tools/kanji-wall-door.test.mjs`; the pinned number goes up by one, from 391 on 4c6b93891), one row in "New in this build" (`wall-menu`), one file that `corridor.js` reads (`modules/kanji-doors.mjs`; the number goes up by one, from 64 on 4c6b93891). No place where a learner's data is kept.

## Release

- Product version and release-notes file: none. This goes into `next`; the row `wall-menu` in "New in this build" describes it.
- Integrated source branches/PRs, if any: none.
- Learner data, card IDs, FSRS parameters and backup compatibility impact: none. The study record was compared before and after a visit to the Wall, over an article, a word's slip, a word's page and a kanji's page, and did not differ. Only the app's own bookmark of the article may be written, and it stands at the right place.
- Migration/recovery plan, if required: none needed.

## Verification

- Relevant local evidence:
  - **On this head:** @@ (build, walls, lint, format, types, the count of the test files, `kanji-wall-door`, `back-one-step`, the rows D01, R16 and P02, the Go of the new row at phone size and at 1280 wide, the learner's walk)
  - **The new case:** an article under the Wall, pushed from the tabs, from the Wall's head and from the head of the lifted view, by a finger, the wheel and three keys, on a phone and in a wide window. It is red on the head of #400 (a finger moves the article from 1500 to 1840, the wheel to 3340, End to 5418) and green here: the article and the stored reading place are both at 1500 after the Wall is closed, and the article scrolls again.
  - The same with the wheel and the keys in Safari's engine, by hand: the article stays, and moves again afterwards. With a visible scroll bar, in windows 620, 760 and 1280 wide, it comes back to the same place, also from its very end.
  - Article, Today, Learn, Read, Words and Me with the Wall over them, with and without a kanji put into Review there: each room stands where it stood. Only Today moves with its own new line, so that the learner sees the same rows as before.
  - On untouched `next` D01 is false ("no row for the Wall in the menu on Today, Read, Learn, Words, Me, Review") and so is R16 ("after its own Back in the writing room opened from the Wall a writing room still stands").
  - **Each repair taken out of a copy of the build, one at a time:** the ground under the Wall, the first screen's gate, one tap, the count in the room below, the size of 戻る. Each time the one case that holds it turns red, and it is green on the build itself.
  - **34 rooms of the app with the Wall over them:** in none of them can the keyboard reach a control under the Wall. The SRS Study Room lies over the menu, so there is no way from it to the Wall.
  - **On earlier heads of this branch**, before the last repairs: 301 test files that need no browser; `sky-first-screen`, `sky-word-view`, `page-addresses`, `verify-stroke-player` and `verify-canonical-sheets`. A reader with a fresh context used the running app at 390 by 844 and at 1280 wide: 31 taps at three sizes, long press, swipe, pinch, a turned review card, five rooms with the study record compared before and after. It found nothing against the change, and `gate-everywhere` passed alone on its machine, 12 of 12.
  - **The same reader, on the same code:** after a reload, Forward, another address and back, or a fresh page the Wall never stands there by itself, and no Back is lost. Two quick presses on the row open one Wall. With the Wall's files held back 3.5 seconds, a tab or Back in the meantime wins, and no Wall comes later. From a word card or a word page over an article one Back leads to the article at the same place. Without a network, once the app has been kept by the service worker, the Wall opens and closes from the menu. With the phone turned every row of the menu can be reached; a swipe that goes on past the menu's end moves the page below, as it does without the new row.
  - **On the head of #393:** the whole local loop, "Node contracts" 215 of its 220 files with one red line (`battery.test.mjs:767`, as on `next`), and the learner walk (27 of 27). On GitHub #393 was green in the walls, the learner walk and three of the four unit parts. Red were "ready to show" (the Go, repaired here) and one case of `speak-four-voices` (line 695), in a room this change does not touch. That case was in none of the 70 red rounds before it, and 18 tries on untouched `next` did not bring it back; its cause is not known.
  - `corridor.js` is 10 lines and 1 byte shorter, and a script shows that both moves are pure. The four counts of the walls are unchanged.
  - Tests that stood before: `gate-everywhere` lists the rows of the menu exactly, and its lists name the new row. `saved-answer-source` lists the files that `corridor.js` reads, and names the new module. `back-one-step` has two cases more. No assertion was taken out or made weaker.
- Full `bunki / required` result and any observed retries: `next / core` is the required check for `next`; its result stands on this page. The job "Node contracts" is red on `next` and on every change (`scripts/ci/battery.test.mjs`, line 767). It is not part of the required check, and this change does not touch it.
- Known limitations, including physical-phone coverage: tried in Chromium on a phone-sized screen, not on a phone. With a phone turned on its side the menu in a room is one row higher than before and scrolls by 21 px; its last row, Look, still shows for the most part. An article that is read aloud follows the voice under the open Wall too, so that it stands at the sentence being read when the Wall is closed. In a wide window with a scroll bar that is always there, the tabs move by 5 pixels when the Wall opens and closes. The Wall itself still has faults of its own (small kanji on a phone, English labels in Japanese mode); each has a row on the scoreboard and a change of its own. The check of R16 was written after this branch existed, by a hand that did not know of it; the check of D01 was written before.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
