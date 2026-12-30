# The repairs after the reader of R14

Branches, pushed, no pull request: `claude/kanji-wall-phone` adf5ee09d (point 2), `claude/kanji-wall-japanese` 007aa0450 (the rest),
`claude/kanji-level-view` 142606952 (both merged in).

## What changed

1. **A SKIP filter has a Japanese name**: 「SKIP 1-5-5（⿰ 左右）」, in the search, on the chip and in the heading of the sheet.
2. **The "×" of the quick practice is free on a small phone.** On a window up to 740 px high the bar beside the level gives its room to the
   practice that was started from it, and comes back after it. The practice never grows past the sheet's own room, and its first line
   stays in sight when it has to scroll. I tapped it, and tried the top, the middle and the foot of the "×" and of all four answers:

   | Window | before | after |
   | --- | --- | --- |
   | 320 by 640, Japanese | a tap in the middle of the "×" did not close it | all free |
   | 320 by 568, Japanese | the same, and two of the four answers not to be tapped at all | "×" and answers can be tapped; the feet of the two lower answers come up with a scroll of 36 px |
   | 320 by 640 English, 360 by 640 and 390 by 664 Japanese | the "×" partly covered, the tap still closed it | all free |
   | 390 by 844, both languages | all free | all free, and nothing else changed |

3. **All of list A**, in the reader's words.
4. **The two doors to the room that shows the strokes** say "See the stroke order" / 「筆順を見る」, the words of the page of a kanji on
   `claude/kanji-page-forms`. The names in the code stay.
5. **From list B**: 壁 is 一覧表 wherever a learner reads it on the Wall and in the What's-new rows of the quick practice and the studio; the
   three sentences translated word for word are the reader's; 「復習は休み中（3回）」.

6. **The way out to the sky**, 「へ戻る」, stands at 18 px in Japanese; it was 11.5 px. At 320 px wide the search beside it is 20 px narrower.

The English is letter for letter as it was, but for the two doors.

**The door is merged in** (`claude/kanji-wall-door` 45b8abe8d, with `next` e28a34cac). It met slice 1 in `poster-canvas.mjs` at `endPointer`: a tap from
afar only brings the sheet nearer and opens nothing, so it returns first; `tapDone` follows for every tap that opens something.

**A fault of slice 1, found by the door's own test after the merge:** at the size a phone shows now, the gap between two kanji was one whole
pixel in thirty, across and down, and a tap in it did nothing (measured pixel by pixel at 430 by 932: `x-xxxxx…x-x`). A tap between two kanji now
opens the nearest; one beside the sheet still opens nothing. `tools/kanji-wall-door.test.mjs`: 21 passed, 0 failed, and a new case in
`tools/poster-grid.test.mjs`, seen red first.

## The rows

On the build of all my slices together: R13 true (18.7 px as it opens, 18.7 px after Fit, every control free in 13 views); R14 true (no
English label among 4472 in 16 views).

## The local loop

**`claude/kanji-wall-phone` adf5ee09d: the whole loop, with nothing beside it.** ok: build, whats-new, modules, walls, lint, format, types, rungs, go.
Red, each looked at:

- contracts: `battery.test.mjs:767`, red on `next` too, and `framework-receipt.test.mjs:436`, the number of test files, which comes with the studio.
- unit-plain: 6549 passed, 1 ran out of time (`voice-front-no-leak`); alone 23 of 23.
- browser tests: 259 passed, 7 files or cases red. Six need WebKit, which this machine does not have: **WebKit was not tested here.** The seventh,
  `prototype-button-clear-of-count`, is half a pixel over (173.125 for 172.5), as on `next`.
- walk: 26 of 27; `about @ desktop` broke off while loading (ERR_ABORTED). The whole walk again on the same commit's
  build: 27 passed, 0 failed.

**The branches above it** had no whole loop on these heads: the lead asked for the short list, because the allowance of the week was running low.

- `claude/kanji-wall-japanese` 007aa0450: build, whats-new, modules, walls, lint and format ok; the Wall's node tests 173 passed, 0 failed; its unit files
  242 passed, 0 failed; the door's browser file 21 of 21; D01, R13 and R14 true.
- `claude/kanji-level-view` 142606952: the node tests (189 passed, 0 failed) and whats-new. The short list was stopped at the pause.

## The files

- `poster/poster.css` and one case in `tools/poster-grid.test.mjs` (point 2).
- `poster/poster-app.mjs`, `poster/poster-data.mjs`, the Japanese lines of two rows in `whats-new.mjs`, and `tools/poster-detail-language.test.mjs`: three new
  cases, and one of my own put right, which had held the English name of a SKIP filter.

`corridor.js` is untouched. **The study record: nothing.**

## Noticed and left alone

- **A third door to the same room**: in the writing studio stands "Open Quiet Writing Room (筆) →". That screen was not in the order.
- The What's-new row `wall-level` and the settings of the sky say 漢字の壁. They are not of this slice.
- The bar beside a level covers less of a small phone now, but only while the practice is open. At 320 by 640 without it the sheet has
  175 px.

## The pictures

390 by 844: `skip-search`, `skip-filter`, `empty-words`, `panel`, `panel-door`, before and after, in Japanese, and `panel-door` in English.
320 by 640: `drill` and, in Japanese, `way-out`, before and after.
