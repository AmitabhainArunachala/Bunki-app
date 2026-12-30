# A fresh reader on the 26 rows a learner meets on the screen

Read in `/home/user/w/read` (commit c5940b838). `K/` is `scripts/prototype/kanji-checks/`, `C/` is `prototypes/corridor/`.
Runs were made on the untouched site `/root/.dharma/kanji/site-next`; their scripts are in `/root/.dharma/kanji-reader/`.

## Rows with a fault, the worst first

### V02 · it turns false by the clock, on a slow machine almost surely (c)
- The check compares the review log of two sittings of the same learner and says it leaves out the clock times
  (`K/V02.mjs:107-116`: `typeof part === 'string' || part < 1e6`). One clock value is smaller than 1e6 and stays in: the
  days since the last answer, kept to three decimals (`C/corridor.js:31790`, the fifth field of the row). A step of 0.001
  day is 86 seconds, and the invented learner's cards were answered a whole number of hundredths of a day ago, so the value
  jumps 43.2 s after the record was invented, and again every 86.4 s.
- Shown: the same sitting twice by Learn, same record, same answers. Answered 13 to 15 s after the record was made the rows say
  `kanji:日 3 2 7 …`, `月 … 7.01`; answered 46 to 47 s after it they say `7.001`, `7.011` (`x1.mjs`). In V02 the row's
  seven cards are answered first and Learn's seven after them. On a machine three times slower the first lot falls before
  43 s and the second after it, and the check says "the same answers leave another record behind than in Learn" though
  nothing is wrong. Asking a second time, alone, does not help: the same machine is as slow again.
- Repair: leave the fifth field of a `revlog` row out of the comparison, or round it to whole hundredths.

### V02 · the row promises N waiting kanji and the check never asks whether the sitting begins with them (a)
- V01 wants the number of kanji today's queue would serve; V02 wants the cards of `focusPool("kanji")`. That pool is every
  saved kanji in the order it was saved, due or not, started or not, **and resting ones**, and then all other kanji
  (`C/modules/study-host.mjs:731-750`). V01's learner has a resting kanji; V02's has none (`K/V02.mjs:77-80`), so nobody sees
  what happens to it. 
  Shown (`x4.mjs`, a learner with 日 due and 山 resting): 日 is answered, 山 comes, Good is pressed, and nothing happens. The card
  stays, the log holds one answer. The commit refuses a resting card (`C/corridor.js`, `commitStandardGrade`: "Review card is no
  longer enrolled"), so the learner cannot get past it but by leaving. This fault is in the app today; the new door leads to it.
- What the learner meets: "4 waiting", then cards that do not wait, in between and after. The seed asks for this pool, so the
  check is faithful; but with these two rows true a learner can be worse off than today, because the new door says "waiting".
- Repair: give V02's learner a resting kanji (`resting: '山'`) and ask that it is not served, and that the kanji that wait
  come first. The comparison of the seven fronts is already by set, so a pool that puts the waiting ones first passes. This
  wants a word from whoever owns the seed, since `focusPool` itself then has to change.

### R05b · the half about the study record looks at a dead copy (a)
- "No drill answer writes to the study record's schedule" is judged by `study(page)`, which reads `localStorage`
  `kairo-corridor-v1` (`K/drill.mjs:63-64`, `K/R05b.mjs:84-87`). The app only reads that name once, to take an old record
  over (`C/corridor.js:2366-2380`); the record lives in IndexedDB.
- Shown: after a real answer in Review the app's own record has one more `revlog` row and this text is the same to the letter,
  395 characters before and after (`x2.mjs`: `localStorageChanged false, revlogInApp [0,1]`). So a drill that wrote a grade for
  every answer would still give "the review cards are as they were".
- Repair: read both times with `readAppRecord` from `C/tools/record-test-support.mjs`, as V02 and R10b do. Add `stats` to
  the roots that may not change.
- Beside it (b): the panel's own quick check, `openQuickSpark`, writes a miss as `outcome: 'correct'` in the same way
  (`C/poster/poster-app.mjs`, about line 3445). The seed names the slice practice only; a builder who mends one leaves its twin.

### R03 · the guard against the cheapest cheat is switched off (b)
- The header says "the marked words have to be asked still, as many as at the ground". The number is `const ASKED = 0`
  (`K/R03.mjs:13`), and the test is `asked < ASKED` (`:79`), which can never be so.
- The cheat: one line in `collectWordsForKanji` that skips words with a wave dash. No marked word is asked any more, `refused`
  and `careless` stay empty, and the check says "all 0 marked words asked … take their plain reading". The learner has lost the
  words and has been taught nothing.
- Repair: put the count of the ground in (today's app asks 13 marked words in this walk and refuses all 13, my run of the check), and throw when it is 0.

### R04 · it rewards labels that become untrue (b)
- Any level but the kanji's own is a fault, wherever it stands (`K/R04.mjs:73-76`). The cheapest change is to print the kanji's
  own level in every place where 10級 stands now. Then a page of 語 says "Next 5級 kanji", "Jump to any of the 80 Kanken 5級
  kanji", "Strict 5級 only", "Strict 5級 word". All four are false: the buttons still walk the list of the 80 kanji of 10級
  (`C/poster/poster-practice.mjs:224-229, 1136-1143`), and the strict switch still picks words by that list (`:234-252`).
  The check says true. Today's label is at least right about where the button goes.
- Repair: press `[data-at="next-k"]` once from a kanji outside 10級; if the words or title of the button named a level, the kanji
  that then stands must be of that level. The same for the word marked strict: every kanji in it is of the level named, or no
  level is named.

### R10b · one of the four kanji may stay out of Review and the check says it is in (a)
- 日 is saved and not started. For it the check asks one row and nothing more (`ch !== HAD &&` in `K/R10b.mjs:90, 92`). A row
  without `started` and without a card is never served (`C/corridor.js`, `savedItemNeedsStart`). The likely build calls the one
  keep for each kanji, and `keepWord` gives `already-kept` for a saved one and starts nothing (`C/corridor.js:14326-14327`).
  The learner presses "Add these 4 kanji to Review", three come, and the check says "gives each of 日月明田 its one row in Review".
- Repair: for every kanji of the unit, 日 too, ask `Number.isFinite(row.started)` or a card.
- Also (c): both reads stop as soon as the rows are there (`:68`, `:81-82`). A build that saves and then starts in a second write is
  read between the two and called wrong. Wait until the record has been the same for half a second.
- Also (a, small): the same screen says "Practice result saved. No review cards were added." and "To add a review card, open its full
  entry and choose Save there." (`C/corridor.js`, end of `renderKanjiCourse`). After the press the first is untrue. Ask that no
  sentence on the screen says that nothing was added.

### D02 and R10a · the two rows can stand against each other (c)
- R10a wants the Lessons row in Learn to say kanji and lessons (`K/R10a.mjs:14, 19`). "Kanji lessons" is the plain name and the
  seed's own word. D02 takes the first row of Learn whose words begin with "Kanji" or 漢字 (`K/D02.mjs:27, 33`), presses that one
  only, and expects the Wall. If the Lessons row stands before the new row, D02 is false although the new row is there and works.
  The false line would name the wrong row.
- Repair: leave `[data-study-door="lessons"]` out in D02, or press each row that begins so until one opens the Wall.

### V03 · the way back is pressed and what it leaves behind is not looked at (a)
- After a finished kanji sitting the main button ("Back to Today") leaves the timed sitting switched on: `bindReviewExit` clears
  `S.review` and not `S.focus` (`C/corridor.js`, `leave`), and only the small button of the clock strip calls `endFocus`. Shown
  (`x2.mjs`): 20 cards, "Back to Today", then the ordinary "2 cards waiting": that review runs with the timed strip on it and
  without its × . In that state a card answered Again comes back as practice and its second answer never reaches the schedule
  (`advanceReviewSession`: `S.focus ? { ...item, drillPass: true } : item`). V01's door sends many more learners this way.
- V03 only asks for a screen that is not the review and has more than 40 characters (`K/V03.mjs:57-65`).
- Repair: after the way back open the Review home with a due word in the record, press `#review-start` and ask that no
  `.focus-hud` stands.
- Also (c): a sitting that ends when its time is up, the better build, makes the check throw. The clock is put forward and the next
  card is pressed at once (`:29-39`); the app's ticker comes up to a second later and takes the card away between
  `#reveal` and the grade. Wait for `S.focus.ended` (the strip says "block complete") before going on, and stop when `#reveal` is gone.

### R06 · it can break through the right repair of R16, and one of its two ways is not tried (c, b)
- To look into the quiet room R06 writes an entry `bunkiStrokeRoom` into the history and fires `popstate`, so that the app
  opens the room by itself (`K/R06.mjs:89-98`). That is `C/corridor.js:6654-6658`: a room that opens because the history holds its
  mark, which is the fault R16 describes ("the room … comes back by itself"). A builder of R16 who takes these lines out does right, and R06 then
  waits ten seconds for `#stroke-page` and is broken.
- When the control is renamed to "Stroke order" the check never presses it (`:136`) and still ends with "and does so". A
  renamed button that does nothing passes.
- Repair for both: with a name of stroke order press the control and look at the room that opens; with a pad open the room from
  the Wall's 筆 (`data-act="open-brush"`), as R16 does.

### R08 · the shorter list may win (b)
- Finder, page and Wall are only compared with each other; the page is the measure (`K/R08.mjs:44-60, 86-92`). The cheapest way to make
  them equal is to cut the page down to the few readings the Wall has. Then all three agree and the learner sees less
  than today. The header knows that "three of the four have more readings than the shortest of the lists holds today" and does
  nothing with it. Not run against such a build.
- Repair: the page has to keep at least the readings it shows at the ground; write the four lists into the check.

### R13 · broken on today's app: it looks for the kanji where they are not written (c)
- Run on untouched `next` it is `broken`: "after Fit: 0 kanji on the sheet". So it proves nothing yet, true or false.
- Why, read in the source: when the Wall is seen from afar it does not write its kanji on the canvas. It writes them once on a
  hidden second canvas, `sheetCache` (`C/poster/poster-canvas.mjs:256, 1343-1355`), and copies that as a picture (`:2436-2450`, whenever
  the zoom is under 1.65 in the first stage and no search or relation is on). The check listens to `fillText` only on a canvas with the class
  `kp-canvas` (`K/views.mjs:12-13`). The hidden one is made without a page and is not heard, and it is not
  written again while it is still valid, so emptying `__written` and asking for a new picture (`K/R13.mjs:46-49`) gives nothing.
  That `sheetCache` has no such class I read and did not measure; the zero in the run agrees with it.
- The same hole in R14, which shares `views.mjs`: English words drawn on the sheet from afar can go unheard in the views where the
  copy is used. It hears 74 drawn labels today, so the row is false for a right reason; what it hears in each view is not measured.
- Repair: do not listen to the writing. Take the places and sizes from the Wall itself: size in the window is tile size times zoom times
  the font ratio (`C/poster/poster-canvas.mjs:2072`: 0.69 from afar). If the Wall has no handle that gives its tiles, listen on every
  canvas, keep what is written on canvases outside the page apart, and work its size out as
  (size on the hidden canvas / its scale) times `getCamera().zoom`; do not empty that list between two looks, since the
  copy is drawn once. For R14 take the words of both lists.
- When no kanji is written at a height at all, that must not throw (`:65`): a Wall that shows blocks of colour from afar is a good answer to
  the seed. Tap a few places instead; it is a fault only when a tap opens a kanji.
- The header promises three heights, "as it opens, after Fit, and as far out as the learner can go"; the code tries the last two
  (`:92-100`). Add the first, before anything is pressed.

### D01, D02, D03, R08, R16, D04 · waits that this machine already runs out of (c)
- `wallShows` gives the Wall 8 seconds (`K/lib.mjs`, its default), the first opening included, which loads the Wall's data. R08 was
  `broken` with "the Wall did not open" in my run on the busy machine; the lab's own logs show the same line twice more. In D01 to
  D03 the same wait gives not `broken` but a plain `false`: "does not open the Wall". D04 waits 15 seconds for the buttons of the
  first screen and was `broken` in the same run ("the buttons of the first screen did not come"). GitHub's machine is slower still.
- Repair: 30 seconds for the first opening of the Wall on a page and for the first screen's buttons. A right build does not wait longer for it.

### R18 · it breaks on the day the sky gets its next engine (d)
- The engine's name is written in: `choice.lastIndexOf("'star7'")` (`K/R18.mjs:60`). When somebody else makes star8 or Kyoto the first
  screen, `changed` stays 0 and the check throws "the choice of the engine was not found" (`:107-108`), a red required
  check for a right change. The first screen has changed its engine before (`C/sky/mount.mjs:542-551`).
- Repair: use the name the check has just seen (`engine`, `:91`) instead of `star7`, and any other known one for `OTHER`.
- Small (b): only `--only first-screen` is run, so a step that the ordinary walk leaves out passes. Ask that `mainWalk` calls it.

### L03 · a small part of it proves nothing (a)
- "Nowhere in the study record" reads the same dead `localStorage` copy as R05b (`K/L03.mjs:75, 80`). It can never be a fault.
  The list of learner places is still judged, so the row as a whole holds. Repair: `readAppRecord`.

### D01, V01, V02, V03, R12c · the other layout takes them away (d)
- The app holds a second layout, "places", behind a setting (`C/corridor.js:45505`). There the menu has no Review row
  (`if (!placesLayout()) more.append(review)`), and `openMenu` waits for `#nav-review` in all cases; and the timed sitting stands on Learn
  behind a row that can be folded (`C/corridor.js:36080-36087`; the comment there says that folding it broke two other checks once).
  On the day that layout becomes the usual one, these rows turn red though nothing of theirs is lost.
- Repair: wait in `openMenu` for the open menu and not for one row; in `startKanjiSitting` open `[data-study-door="timed"]` when it is folded.
  Not urgent.

### R08 · one difference it reports today is none (c, cause not settled)
- A run of the lab says "the Wall leaves out かい・こう of 丐; the Wall gives 丐 かいこう". There is no reading かいこう: the data has the on reading カイ and
  the kun reading こ.う (`C/data/share_alike/skip.json`). The check has glued two readings together. It reads the box as one text and
  cuts it at spaces (`K/R08.mjs:86`). Which condition loses the line break I did not settle.
- Repair: read each `.kp-read-kana` of the box by itself and cut that at ・.

## Rows I found sound, with the strongest attempt to cheat each

- **V01**: a count of `min(waiting kanji, all waiting cards)` passes all four learners and is wrong when words and kanji share a full day; the
  simple right line is shorter than the cheat, so nobody comes to it. Firmer still: compare with `__KAIRO_SRS__.today().keys` that begin with `kanji:`.
- **R05a**: hiding the clue in one lucky slice fails, since the practice asks every kanji of the Wall in both languages. It needs the practice to stay between its two headings in `poster-app.mjs`; whoever moves it has to move check and unit test with it.
- **R07**: taking lists away fails on the ten Kentei levels and the four JLPT levels; a wrong number fails on the last page. Taking N3 alone away passes, and the seed allows that.
- **R09**: hiding every other form fails, because 心, 並 and 歩 must keep theirs; a form without a page may only be named.
- **R10a**: a right name on a wrong door fails, since each door is pressed. It asks three doors where the seed speaks of one; that helps the learner. Its clash with D02 is above.
- **R11**: leaving the number out passes, and then nothing untrue is said. A number word above four ("five") counts as no number; add those words.
- **R12a**: leaving readings out fails, since each reading of the data has to be there.
- **R12b**: taking the lines away fails, since each kanji has to show the kind it has.
- **R12c**: hiding the button fails, since it has to be seen and pressed. It also asks that the count and the clock stay clear, which the seed does not say and a learner is glad of.
- **R14**: taking labels away fails on buttons without words. The hole in what it hears is under R13.
- **R16**: closing the room for a moment fails, since the page is watched for a second and a half. Its clash with R06 is above.
- **D01** and **D03** are sound but for the wait. D01: a row on one tab only fails. D03: opening the Wall as it was left fails, since three far-apart kanji have to be in the middle; how near the Wall has come is not asked, so a kanji may be in the middle and too small to read.
- **D04** is sound but for the wait: an older engine without a seal fails, since the real first screen is asked for.
- **L03** is sound but for the dead copy: a sentence that is not so fails on the list of learner places.

## What I did not look at

- None of the checks was run against a build that makes it true, and no cheat was built; the cheats are read out of the source.
- My runs: V01, V03, D04, R03, R07, R08, R13, R14 through the runner once, and the four small scripts named above. The others I only read.
- The Living World and the sky were read only where a check touches them. No WebKit, no real phone, no GitHub machine; "three times slower" is the brief's number.
- `held/`, the landing check and the rows of other readers.
