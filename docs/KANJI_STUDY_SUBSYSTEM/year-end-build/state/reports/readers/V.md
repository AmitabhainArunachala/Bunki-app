# Reader's report: `claude/kanji-waiting` (rows V01, V02, V03)

Read at `326a43ff` against `9bc18cee` (`claude/kanji-wall-door`). Both sites were built here and driven as a phone, 390 by 844 unless said.

- **V01: true for a learner.** The line stands right under the line for all cards, in both languages, and its number is the number of
  kanji in today's queue. No line for a new person, or when none waits.
- **V02: true for a learner.** The line starts the sitting of Learn, the waiting kanji come first, and the record it leaves is the same.
  Fault 1 is about how far that sitting goes on afterwards.
- **V03: true for a learner who answers to the last card.** The number is right, the page's own "Back to Today" leads back, and the
  strip of the timed sitting no longer stands over the next review. Fault 2: most ways out never show that sentence.

Nothing found here breaks a row, breaks a fixed rule or harms the record. **Nothing has to be repaired before the push**; the wrong
sentence in fault 1 should be.

## Faults

1. **The sitting goes past the day's limit, and `held/V02.json` says it does not.** (A real fault beside the row; older than the change.)
   - What a learner does: has 30 new kanji and a limit of 20 new cards a day; Today says "Kanji · 20 waiting"; presses it and answers 30.
   - Should happen: 20 are taken into the schedule; after that it is practice. `held/V02.json` promises this under `record`: "a waiting
     card is graded once ... every other answer is noted as practice and moves no date."
   - Happens: all 30 are graded for real. `stats {"n":30,"nnew":30}`, 30 log rows, 0 practice rows. The same with reviews: limit 10, 13
     due, the line says 10, and 13 are graded (`"n":13`, 0 practice rows). Today then says "Nothing due yet".
   - Where: `focusPool` (`modules/study-host.mjs`) adds the rest of `S.taken` after today's queue, and `drillOnly` in `corridor.js` asks only
     whether a card is started and due, not whether today's queue holds it.
   - Before the change the sitting in Learn did exactly the same (run on both sites). New is that Today now puts a number beside the door
     and leads there. Every answer is a true answer and undo works, so the record is not damaged. At the least the sentence in
     `held/V02.json` has to be made true.
2. **The closing sentence is seen only after the last card of the batch in hand.** (Small; as before the change.)
   - A learner with four waiting kanji answers them; the sitting goes on with other kanji and does not say that the waiting ones are
     done. End leads to Today, without a sentence.
   - When the time is up, "Back to Today" stands at the top, over the card. Pressing it leads to Today without a sentence. To read the
     sentence the learner has to answer the cards that are left first: 19 in one run.
   - Where: `renderFocusHud` (its button calls `endFocus` and leaves), `renderReview` (closes only when `rv.ix >= rv.queue.length`).
   - The row says "after the last card", and that holds.
3. **The check of V03 presses the wrong Back.** (Small, a gap in the check.) It takes the first button with "back" in its words, and that
   is the bar's own Back (its result says `"Back" leads back`), which already ended the sitting before the change. The repaired button,
   "Back to Today" on the page, is not pressed by the check. I pressed it: before the change the strip stood over the next ordinary
   review and its × was missing; with the change the strip is gone and the × is there.

## The pure move

`0454fd65` is one. Every line that left `corridor.js` stands unchanged in `modules/drift.mjs`; besides them only the import and the export
gained one name. `corridor.js` is 27 lines and 1,144 bytes shorter over the whole slice.

## What was tried, in order

1. **The whole record, three ways in** (line, Learn, ordinary review), with the clock standing still: 日 again, 月 hard, 火 good, 金 (new) easy,
   木 (a learning step that is due) good. Line and Learn: identical but for two random ids of the profile. Line and ordinary review: the same
   cards, the same log rows and the same day's numbers; only the order of the log differs, because the review serves a due learning step
   first. Five times undo: the cards as they were, the log with its take-back rows, the day's numbers at 0, the same in all three.
2. Kanji at rest: never served. Put to rest in the middle after "again": it does not come back in the next 22 cards.
3. Undo on the closing screen, three in a row, and a rest among the last cards: right card, right number, rest taken back.
4. Time runs out on a turned card: the card stays turned and its answer counts once. An answer pressed at that moment: saved once. The last
   card of a batch answered between the end and the app's next look at its clock: closes at once, and still right a second later.
5. The line pressed twice, a grade pressed three times at once: one sitting, one answer.
6. End in the middle, then the ordinary review: it serves the kanji that are left and the word, each graded once, no strip, no clock.
7. Reload in the middle: the answers are kept, Today counts what is left. An ordinary review cut off by a reload, then the line, then the
   ordinary review again: no old card comes back turned.
8. Ways out: phone's Back on a card and on the closing screen, End, the tabs, the closing button. From Today to Today and then to where
   Today was opened from; from Learn back to Learn, and from its closing screen to Today, as the button says. Escape does nothing on a card,
   as before. The full entry and the Wall opened in the middle: back to the same card.
9. From an article: Today, the line, End, the ordinary review, Back, Back: the article, at the same place.
10. A slow start (every data file three seconds late): the line comes with the scheduler, the first four cards are the waiting ones.
11. Widths 320, 360, 390, 430, 1280, and a phone held sideways, both languages: one line of 59 px, text 18 px, nothing cut, no sideways scroll.
12. The other two timed modes ("Cards due", "Reading check"): their closing screens have their own way back, the strip is off them.
13. The row checks V01 to V03: true. `tools/kanji-review-door.test.mjs`, `back-one-step`, `srs-one-engine`, `today-word-pick`, `pending-review-restore`,
    `pending-review-cloze`, `word-web-kanji-order`, `kanji-sounds`, `small-fault-10`: all pass.

14. The row in "What's new", followed as it is written for 海: it holds, word for word.

## Not looked at

- The door "Return to your reading" on a review: on neither site could I make it appear in a driven browser. Read in the code only: a
  timed sitting gives that ticket up (`readerTicketOrdinary` asks for no timed sitting), as it did before from Learn.
- The closing screen left by a tab keeps the sitting in memory until the next start. The ordinary review now clears it (run). Read only: a
  saved test question opened from its own row (`openAssessmentQuestionReview`) does not clear it, and its grade would be refused. As before the
  change.
- Two windows at once, a real phone, a screen reader, the dark colour themes.
