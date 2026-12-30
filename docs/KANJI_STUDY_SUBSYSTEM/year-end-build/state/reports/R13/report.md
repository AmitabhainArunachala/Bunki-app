# R13: nothing on the Wall that can be pressed is too small to read

Branch `claude/kanji-wall-phone`, commit a4579515a. Cut from `claude/kanji-drill-truth`, with `claude/kanji-wall-door` (cf698403c, with the repair of the way back) and
`claude/kanji-studio-true` (7594b0456) merged in. Pushed, no pull request.

## What the learner can do now

- **The Wall opens readable on a phone.** It shows as many kanji across as fit the window at 18 px or more: 9 at 320 px, 11 at 390,
  12 at 430 (it was always 14, at 12 to 17 px). The first tap opens a kanji, as before.
- **From afar a tap comes nearer.** Where a kanji is drawn below 18 px, a tap opens nothing. It comes so near that each kanji is 44 px
  wide and leaves the one that was meant under the finger, so a second tap in the same place opens it. A tap in the thin gap
  between two kanji counts for the nearest.
- **The kanji on a phone are sharp.** The sheet was blown up from a stored picture with fewer dots than the window has. From near
  it is now drawn anew.
- **One level alone:** "Drill Slice ▶" and "習 10級 Atelier · 80 Kanji ▶" are 44 px high, on one line each, inside the window, and side by
  side at 320 px and wider. The × of a filter and "Clear all" are 44 px as well.
- **One level alone begins with its first row.** With a level of more than some hundred kanji the title and the first row lay under the
  bar above.
- **Two lists ran out of the window** on a phone, in English too: the colours, and the ways to search (its "Browse →" buttons could
  not be seen). They now lie inside it. The nine kanji for the places of a radical are 18 px, not 13.

## Why both ways, and not one

Coming nearer is needed in any case: with "−" anybody can go so far away that a kanji is 6 px, and a tap there opened a kanji nobody
could read. But as the only answer it would cost every learner on a phone one more tap on each opening, so the sheet also opens near
enough. On a wide window the whole sheet stays in view. A finger there comes nearer first. A mouse opens at the first click, because
the loupe under the pointer already draws the kanji larger; it now draws it at 18 px or more.

The price is a longer sheet on a phone: 195 rows instead of 153 for the 2,136, and 511 instead of 256 for the 5,617.
`zoomToKanji(ch, 3.4)` is untouched. Row D03 has no door on this branch yet, so its check could not be run against it.

## The row

- before: false · every control lies free in the window in 13 views; kanji under 18px that can be pressed: 一 at 15.1px on the sheet as
  it opens, 一 at 15.1px on the sheet after Fit
- after: true · every control lies free in the window in 13 views; kanji on the sheet: 18.7px as it opens, 18.7px after Fit, 6.2px
  from afar

I also ran the row's own measure at 320 and 390 px in both languages (without the last two commits), and tapped the sheet of the
finished commit at 320, 360, 390, 430 and 1440 px, and with a mouse at 1440.

**What the check does not see.** On an emulated phone the page grows wider when a panel runs out of the window, and the check
measures against that wider page. So it called the two lists above "free in the window". I left the check as it is.

## The local loop

    ok build (17 s)
    ok whats-new (1 s)
    ok modules (3 s)
    ok walls (21 s)
    ok lint (59 s)
    ok format (75 s)
    ok types (87 s)
    RED unit-plain (240 s)      1 failed, 6545 passed
    RED unit-browser (496 s)    1 test failed, 139 passed; 4 files need WebKit
    RED rungs (110 s)           3 failed, 4 passed
    ok go (20 s)
    ok walk (207 s)

**It is not green, and one cause needs a hand that is not mine.**

- **rungs**: `held/L03.json` (from `claude/kanji-studio-true`) says `"record": "nothing"`. The test wants more than seven letters there,
  and "nothing" has seven. It will fail in the required check as well. "Nothing in the study record." is enough. It is not a row of
  mine, so I did not touch it. The rows themselves, R13 among them, held in the same run.
- **unit-plain**: `learning-map` ran past its 5 seconds, as `own-machine.md` foretells. Run alone afterwards, all 95 of its tests pass.
- **unit-browser**: `bars-floats-clear`, `bars-notes-in-head`, `deck-band-names` and `verify-seam-leaves` need WebKit, which is not here.
  `prototype-button-clear-of-count` is half a pixel off (173.125 for 172.5), the same as on untouched `next`.

Heavy test files that know the Wall or the What's-new list, left to GitHub: `card-and-level` and `verify-canonical-sheets`.

## The files

- `poster/poster-canvas.mjs`: the columns, the fit, the tap, the loupe, the sharp drawing.
- `poster/poster-app.mjs`: two lines, which measure the sheet again before it is fitted.
- `poster/poster.css`: the bar beside a level, the two lists, the places of a radical.
- `whats-new.mjs` (`wall-near`), `held/R13.json`, `tools/poster-grid.test.mjs` (8 new cases).
- Merging: only `whats-new.mjs` collided; all rows are kept.

`corridor.js` is untouched. **The study record: nothing.**

## Noticed and left alone

- From near, the gap between two kanji (under 1 px) still answers nothing, as before. One of my test taps at 360 px fell into it.
- The bar beside a level has a line that fills with the share of kanji in Review, and a percent. It was there before.
- "小1" and the like at the left margin of the sheet can be pressed (they set a filter) and are about 9 px. They are shortcuts; the
  same choice is in the index.
- In "Scale" on a phone the English headings on the sheet run over their count.
- The buttons あ to わ in the index of readings are 28 px high.

## The pictures

390 by 844 at double size, `before-` and `after-`, `-en` and `-ja`: `opens`, `level` (10級 alone), `color`, `smode` (the ways to search);
in English also `afar`. The after pictures were taken on the finished commit.

## Afterwards

Merged once more with `claude/kanji-studio-true` (9137fc3fe), `claude/kanji-drill-truth` (73867695a) and `claude/kanji-wall-door` (43a1ee348), which hold
`next` and the repaired scoreboard: commit ae5768a97. `held/L03.json` is repaired there, and R13 stays true under the repaired check.
The new step "Node contracts" found one fault of slice 1, now mended: three cases of `scripts/ci/poster-shape.node.mjs` could not read a
piece of code I had put in their way. What the full loop above says is from before this merge.
