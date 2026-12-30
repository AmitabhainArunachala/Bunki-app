# R03 + R04 + L03: the writing studio says and accepts what is true

Branch `claude/kanji-studio-true`, commit 7594b0456 (two commits on `next` 41ec1c123). Pushed, no pull request.
The three rows are true. The local loop as a whole was **not** green on this machine; the reasons are below.

## What the learner can do now

- **R03.** ～本 is answered with ほん, typed or chosen among four. The choices, the hint and the example in the field use the same
  reading. A wrong reading is still refused. About eleven words name their reading in another way that nobody could answer:
  いく; ゆく takes either now, and けっこん (する) takes けっこん. That is the same fault, a little wider than the row.
- **R04.** The studio names the kanji's own level. The arrows, the list and the last button walk through that level, and the
  list opens where the kanji stands. A kanji in no level is called "No Kanken level", and its list is the 290 like it.
- **L03.** The last line in all four steps: "Your practice marks are kept only on this device. A kanji goes into Review only when
  you choose it." / 「練習の印は、この端末にだけ残ります。復習に入るのは、自分で選んだ漢字だけです。」

## The rows

Before, on untouched `next` (baseline):

- R03 false: 13 of the 13 marked words refuse their plain reading: ～円 for えん, ～側 for がわ, ～冊 for さつ and more
- R04 false: 36 of 39 kanji: 万 (9級) is called 10級, 東 (9級) is called 10級 and more; 万 is marked strict 10級 and more
- L03 false: no sentence in Japanese and none in English says where the marks are kept

After, with the final checks and the repaired runner (66f8ce888):

- R03 true: all 17 marked words asked for 52 kanji take their plain reading, and a wrong one is refused
- R04 true: 39 kanji of 12 levels and of none are each called by their own level; the marks stay under atelier-10kyu-v1
- L03 true: both sentences are found, and it is so

## The local loop

    ok build (17 s)
    RED whats-new (0 s)
    ok modules (2 s)
    ok walls (13 s)
    ok lint (43 s)
    ok format (63 s)
    ok types (73 s)
    RED unit-plain (218 s)
    RED unit-browser (944 s)
    ok rows (19 s)
    ok walk (192 s), 27 passed, 0 failed

- **whats-new** and **unit-plain**: the clone was shallow, and these read old commits. With the whole history fetched, whats-new
  says 58 rows, 0 problems, and the 7 files that had failed pass (186 tests). One of them, `learning-map`, reads no old commit: its
  test ran past its 5 seconds in the full run, with other steps beside it, and passed in the smaller run.
- **unit-browser**: 18 files failed. WebKit is not on this machine, which accounts for all of them but one test. That one is real:
  `prototype-button-clear-of-count`, "On phones the kanji and radical controls leave the right edge of every row free", 173.125
  against 172.5. It fails with the same number on untouched `next` here, so it does not come from this change.
- I did not run the whole loop a second time after fetching the history. No WebKit run has been made of this change.

The `whats-new` row was pressed in Chromium, on a first visit and three days later: both land.
Heavy test files left to GitHub: by a search for the Wall's folder or whats-new, only `verify-canonical-sheets.test.mjs`
came up, and it uses the Wall's study host, not the studio.

## The files

- `poster/poster-practice.mjs`: all of the above. It reads the level table from `poster-data.mjs`; no new module.
- `poster/poster.css`: one rule. The last line is 12 px, where it was 9.5 px.
- `whats-new.mjs`: the row `studio-true`, last in the list.
- `tools/poster-practice.test.mjs`: 7 new tests on the real module; on the roster in both lists.
- `held/R03.json`, `R04.json`, `L03.json`.

`corridor.js` is untouched (2,738,313 bytes, as on `next`), so nothing had to be paid for. No existing test, wall or check was changed.

**The study record: nothing.** Practice marks keep their version, scope words and fields. In a new mark on a marked word the
answer kept is ほん, where a revealed one used to say ～ほん.

## What the lead should look at

1. **Fewer small readings outside 10級.** The studio gave the reading of every partner kanji above 10級. It now does so only for
   kanji harder than the one being practised, because the label says "above higher-grade kanji". A learner on a 5級 kanji no longer
   gets a reading over a 9級 one. For the same reason the words asked for these kanji can be others than before (海: 海, not 海岸,
   comes first). 10級 is as it was.
2. **The line "not an official Kanken test" is gone.** It named 10級 for every kanji, and `DESIGN-LAW.md` wants no disclaimers. If the
   owner wants it, it can come back without a level.
3. The strict switch names no level outside 10級 ("Up to this level only"), because it allows easier kanji too, and the check
   rightly refuses a level name there.

## Noticed and left alone

- The field's example gives the answer away: "Type hiragana or romaji (e.g. ほん or romaji)…". At 390 px it is cut off before the
  answer; on a wide screen it is not. It was so before.
- The quick reading check in the Wall's panel (`poster-app.mjs`) compares readings on its own and was not touched.
- The `whats-new` row lands on the Wall. No arrival can open the studio itself, and one would need a file I do not hold.
- The list of 1級 has 2,497 kanji. It opens in about a quarter of a second in Chromium here; no phone was tried.
- Most of the studio's other labels are still English in the Japanese app (row R14).

## The pictures

390 by 844 at double size, `before-` and `after-`, `-en` and `-ja`: `reading-umi` (海), `reading-hon` (～本 answered with ほん),
`picker-umi`, `picker-5kyu` (域), `summary-5kyu`, `foot-5kyu`; after only: `picker-1kyu` (丐) and `picker-nolevel` (疊).
