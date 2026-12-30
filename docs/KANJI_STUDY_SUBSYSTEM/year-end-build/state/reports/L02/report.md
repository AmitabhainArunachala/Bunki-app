# L02: one view of the twelve levels, which counts and does not judge

Branch `claude/kanji-level-view`, 142606952. Cut from the finished `claude/kanji-wall-japanese`. Pushed, no pull request.

## What the learner can do now

"View" at the foot of the Wall has "Levels" (「表示」, 「級の一覧」). It opens a list of the twelve Kanken levels, 10級 first. Each row
says how many kanji the level has, how many are in Review, and how many of those are due, learning, growing and strong. A press on
a row shows that level alone on the Wall. On a wide window "Levels" stands in the bar without a menu.

## How it counts

**No number falls because a day has passed.** `learning`, `growing` and `strong` count every kanji in Review by its step, whether it is due
or not; the three together are the number in Review. `due` stands beside them and says how many of those wait now. In the first
version a kanji left "Strong" on the day it fell due.

`syncSrs` in `poster-data.mjs` decides the step in one place, with the Wall's own bounds, keeps it with the kanji (in memory, not in the record) and
sorts the tier by it as before. `levelCounts()` goes once over the kanji and counts. The colours and the tiers on the sheet are as they
were, and the places that judge the learner stay at 95.

- Kanji that were saved and not started are in no count but the total.
- A kanji at rest stays in Review with the step it has reached, and is never due. The panel of the kanji still says "Paused in Review".

There is no bar, no percent and no colour for a level, and every row is made alike.

## The row

- before: false · no control on the Wall opens a view of the levels
- after, by the repaired check (`claude/kanji-landing-check` f0ed40dad): true · 12 levels with 6 numbers each, all as getKanjiStanding has
  them; thirty days later only what is due has changed; the level that is strong throughout looks like the others; 95 places judge
  the learner, as at the ground

## The local loop

This whole loop ran on the first version, 87fd769b0. On the head above ran the Wall's node tests (189 passed, 0 failed) and
whats-new; the strict check of L02 ran on a build of `claude/kanji-level-list` def3c7c38, which holds this branch. Lint, format, the walls and the browser
files have not been run to their end on this head: the work was paused.

The whole loop of 87fd769b0:

    ok build (23 s)
    ok whats-new (0 s)
    ok modules (3 s)
    ok walls (20 s)
    ok lint (59 s)
    ok format (81 s)
    ok types (98 s)
    ok unit-browser (175 s)     55 passed
    ok unit-plain (299 s)       6547 passed
    RED contracts (583 s)       2 failed
    ok rungs (158 s)            7 passed
    ok go (25 s)
    ok walk (231 s)             27 passed, 0 failed

- `scripts/ci/battery.test.mjs:767` is red on `next` too.
- `scripts/ci/framework-receipt.test.mjs:436`, the pinned number of test files, is red on `claude/kanji-studio-true` by itself: that slice adds
  `tools/poster-practice.test.mjs`, and the three numbers were not raised with it. None of my slices adds a test file.
- The first run of this step found a fault of mine from slice 1: a piece of `poster-canvas.mjs` stood where `poster-shape.node.mjs` lifts code out.
  It is moved, in all three branches, and the three cases pass.

## The files

- `poster/poster-data.mjs`: the count. `poster/poster-app.mjs`: the button, the list, the press. `poster/poster.css`: its place; the
  rows are the Wall's own list rows.
- `whats-new.mjs` (`level-list`), `held/L02.json`, four new cases in `tools/poster-atlas.test.mjs`.

`corridor.js` is untouched. **The study record: nothing.**

## What the lead should look at

- A press on a level also sets the Wall to "Isolate". A learner who had "In Place" chosen gets the level alone, because otherwise a
  higher level would lie far down the sheet, out of sight.
- The levels 準1級 and 1級 are there only after the large table has come, a moment after the Wall opens. A list that is open by then
  is filled again.
- The bar beside a level, which was there before, still shows a percent and a line that fills.

## The pictures

At 390 by 844 (and 320 by 700), double size, with an invented record: `before-` the View tray without the button; `after-` the tray, the
`list`, and what a press on 9級 shows (`pressed`), in English and in Japanese; the list at 1440 px as well.
