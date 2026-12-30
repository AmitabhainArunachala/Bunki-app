# R14: the Wall speaks Japanese in Japanese mode

Branch `claude/kanji-wall-japanese`, commit 74da3e2a2. Cut from the finished `claude/kanji-wall-phone`. Pushed, no pull request.
Two commits of its own (the rest are merges): first the sheet and the tables of names, then the buttons, menus and panels. The row turns true with the second.

## What the learner can do now

With Bunki in Japanese the whole Wall can be read in Japanese: the row of buttons, the five menus, all eight tabs of the index, the
search and what it finds, the bar beside a level, the reading practice, the panel of one kanji, the headings and plates on the
sheet, and what is read aloud or appears under a held finger. The English meanings of kanji and words stay. In English the words
are the same as before: the pictures of three views before and after differ in no word.

## How

- One helper, `said(en, ja)`, which the Wall had already. The sheet gets the same one handed in. `named(row)` calls it for the tables.
- The names in the tables of `poster-data.mjs` have a Japanese one beside them (`label` and `labelJa`, and so on).
- The words in the Wall's markup have their Japanese in one table; the English is read from the markup.
- **A practice mark is as before.** It is kept under the English name of the filter. That name stays inside the filter, and the
  Japanese one is worked out when it is shown. (One filter, "Isolate on Wall" for a shared part, had put its Japanese name into the
  mark; it now puts the English one, like all others.)

## The row

- before: false · 176 labels are English: 86 on buttons and panels, 62 on the sheet, 28 read aloud or under a finger
- after: true · no English label among 4385 in 16 views

R13 stays true, and its measure finds no fault in Japanese at 320 and 390 px either.

## The local loop

    ok build (15 s)
    ok whats-new (0 s)
    ok modules (2 s)
    ok walls (28 s)
    ok lint (67 s)
    ok format (93 s)
    ok types (108 s)
    ok unit-browser (123 s)     55 passed
    ok unit-plain (213 s)       6546 passed
    RED rungs (123 s)           3 failed, 4 passed
    ok go (20 s)
    RED walk (196 s)            26 passed, 1 failed

- **rungs**: only the paper row `held/L03.json`, whose "record" is one letter too short for the test. It comes from another slice; the
  report of R13 says more. The rows themselves held in the same run.
- **walk**: `about @ desktop` stopped because the browser broke off loading the page (`net::ERR_ABORTED`), before the app was there. The
  whole walk, run once more on a copy of the same build, passes: 27 passed, 0 failed. I do not know why the page load broke off.

Heavy test files that know the Wall or the What's-new list, left to GitHub: `card-and-level` and `verify-canonical-sheets`.

## The files

- `poster/poster-app.mjs`, `poster/poster-canvas.mjs`, `poster/poster-data.mjs`: the words. More than 300 changed lines, as the brief expected.
- `whats-new.mjs`: the row `wall-japanese`. The Japanese lines of `drill-honest` and `studio-true` quoted English buttons; they now quote
  「読みの練習 ▶」 and 「練習室で…を練習する」.
- `held/R14.json`, `tools/poster-detail-language.test.mjs` (4 new cases).
- `tools/poster-skip-scope.test.mjs`: one entry more in the list of pieces it lifts from `poster-app.mjs`, the helper `said`, which those
  pieces now call. No assertion changed.

`corridor.js` is untouched. **The study record: nothing.** No reading, meaning, example or level changed.

## What the lead should look at

- **The Japanese is mine, and no reader of Japanese has checked it.** The states of review are 復習の時期 (due), 学習中 (learning), 定着中
  (growing), 定着 (strong), after the words the Study Room uses (学習中, 定着). The Atelier is 練習室, after its What's-new row.
- The small button FUNKY keeps its name: a test asks for it. In the menu the same colours are now called 鮮やかな配色, and the name that is
  read aloud for the button says so too (it was FUNKYの配色).

## Left alone

- The games and the writing studio are screens of their own, which the row leaves out. Much of them is still English.
- The search examples "kkld 439", "tehen", "bun" are things to type, and stay.
- The name of the stroke drawing comes in English from `modules/stroke-player.mjs`, which is not my file. The Wall renames it in Japanese.

## The pictures

390 by 844 at double size, `before-` and `after-`: in Japanese `opens`, `order`, `filter`, `level`, `drill`, `detail`, `detail-end`, `near`, `search`;
in English `opens` and `detail`. "Before" is the finished slice R13. I also looked at the Japanese Wall at 320 px.

## Afterwards

Merged once more with `claude/kanji-studio-true` (9137fc3fe), `claude/kanji-drill-truth` (73867695a) and `claude/kanji-wall-door` (43a1ee348), which hold
`next` and the repaired scoreboard: commit 139e25eb8. `held/L03.json` is repaired there, and R13 stays true under the repaired check.
The new step "Node contracts" found one fault of slice 1, now mended: three cases of `scripts/ci/poster-shape.node.mjs` could not read a
piece of code I had put in their way. What the full loop above says is from before this merge.
