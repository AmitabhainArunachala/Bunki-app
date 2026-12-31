# Answer to the comparison with the new kanji app

Written on 31 December 2026, 07:20 UTC, by the lead of the kanji run. Read from the branches as they lie on GitHub, against `next` 24edbe09b. I have not seen the new app, so I judge only what my branches hold. Nothing was built for this.

**In short**

- **One row is wrong:** `address` has no part that keeps the Wall through a reload without `?room=kanji`. It is that address that keeps it.
- **Three rows do not work as written,** because they stand on a branch that is not decided: `one-entry`, `level-view`, and `level-list` without `finder-levels`.
- **Two rows leave out what I would fight for:** `waiting` and `wall-door`.
- **Nothing can land twice.** The branches carry the same commits, not copies, and changes go into `next` as real merges. Once `wall-door` is in, `waiting` brings only its own five commits.
- **New: the branch `claude/kanji-joined`** (f990c7347) holds all 16 at once, each thing one time, with every conflict against today's `next` settled. It is for reading and comparing, not for landing: nobody but me has read how the conflicts were settled.

## 1. Rows I would change

1. **`address`, "the part that keeps the Wall through a reload".** There is no such part. `openAtKanjiAddress` in `modules/kanji-doors.mjs` (commit d72051a75) stops in its first lines unless the page was opened with `room=kanji`. A Wall opened from the menu does not come back after a reload, with this branch or without it. So if the new app has an address of its own, the whole branch falls away, and that function, which lets the address follow the learner, is the pattern for the new one.
2. **`one-entry`, "lands by itself".** Not without `papers` and `wall-ties`, and both are undecided. It writes into `BOUNDARY.md` and `boundary.json`, which come with `papers`. And without `wall-ties` whoever mounts the Wall loads Bunki's main file with it: `poster/poster-app.mjs`, line 1142 in `next`, says `await import('../corridor.js')`.
3. **`level-view`, "lands by itself".** Only behind `wall-phone` and `wall-japanese`. Replayed on `next` with the door in, it clashes in `poster-app.mjs` and `poster-data.mjs`; behind those two it brings no clash of its own.
4. **`wall-phone`, `wall-japanese`, `level-view` and half of `level-list`, "take into the new app".** They change only the Wall's own files in `poster/`. If the new app opens that Wall, there is nothing to take over: they land in `next` once and both have them. If the new app carries a copy of the Wall, I contradict, because then there are two. Which of the two is it?
5. **`waiting`, "the line on Today".** The branch also holds a repair of a fault that `next` has today. A kanji that the learner has put to rest comes into the kanji sitting of Learn, takes no answer ("Could not save. Nothing was lost.") and stays until the sitting is ended. I saw it in the running app on 31 December. The repair is in 26f76a223, in `focusPool` of `modules/study-host.mjs`: two conditions and the one line they ask. It can land alone, and I would put it right behind the failing scripts. The branch also says at the end how many kanji were answered.
6. **`wall-door`, "from the menu over any screen, Back, a tab closes it".** All true, and the most important thing is missing: nothing under the open Wall can be pressed, graded or moved (6a9451d37 and b5e3c1c72, and for a kanji's page and the first screen d5e94282a and 20b1cf09f, which are in `page-doors`). If the new app stands over a room, it needs the same.
7. **The undo button.** It does land once: it is one commit, 296eafa66, in nine branches and not in four (`review-card`, `learn-row`, `page-doors`, `page-forms`, `finder-levels`, `wall-ties`, `one-entry`, `address`, `course-end`). The button is the 19 lines in `corridor.css`. The rest of the same commit is the tidy readings, which you have not decided; whoever wants the button alone takes only the 19 lines.
8. **`wall-phone`, "counting an answer right after a miss".** That is not part of this branch. It is the repair of the Wall's reading practice, in `next` since 30 December (#402). The branch is older than that and shows it for this reason.
9. **`level-list` without `finder-levels`.** The owner's yes covers the finder and Me. `level-list` brings Me, `finder-levels` brings the finder. Me's half (`modules/learner.mjs`) has to land in Bunki whatever the new app does. The list itself is one small file without any ties (`modules/kanji-levels.mjs`, 38 lines), and the new app should read that same file.

## 2. The commits of each branch, and the order

All 88 commits, each named once, in the order in which they were made. "Needs" says what has to be in before it.

| Order | Branch            | Its own commits                                                                                                                                                               | Needs                                                      |
| ----- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1     | `failing-scripts` | 1402028d3 8c78b6079 f16961b46 b5d2f4f21 3185db8cd a2e0dff8e e86074534 7a20c0a6e 73169b131 04166ad84                                                                           | nothing                                                    |
| 2     | `wall-door`       | f1b35a025 3cf0b07d9 a484285a7 d302d13f0 dc5d3da22 6b5cffb49 cabf61cf8 c3b493115 43a1ee348 2b0553865 ddcc0c30f 6a9451d37 8eaaaff1c a384048bd 2521649a4 45b8abe8d **b5e3c1c72** | nothing                                                    |
| 3a    | `wall-phone`      | 188532c62 d48b63861 d16b742c8 800898b78 6477cd16a ae5768a97 d9774a68b **adf5ee09d**                                                                                           | `wall-door`                                                |
| 4a    | `wall-japanese`   | 5840404ee 885c10e4c 2b4b2f632, and one test of 18 lines that stands only in the merge 14c4560f1                                                                               | `wall-phone`                                               |
| 5a    | `level-view`      | 974b6c6b7 a7c870c2c 273c5df04 2881f2681 **a2334c2dc**                                                                                                                         | `wall-japanese`                                            |
| 6a    | `level-list`      | 2bb957969                                                                                                                                                                     | `level-view`                                               |
| 7a    | `finder-levels`   | 36783f852 1e0afc40e 08b3de572                                                                                                                                                 | `level-list`                                               |
| 3b    | `waiting`         | 0454fd658 26f76a223 ed8bbee26 3572261f6 8b2f3e083                                                                                                                             | `wall-door`                                                |
| 4b    | `review-card`     | 5cc99eb9b 296eafa66 71fcd04bc 6822a5c72                                                                                                                                       | in its files nothing; its branch stands on `waiting`       |
| 5b    | `learn-row`       | 2060fbbc6 d0d674580 4afe13912 2bac495aa 417608779 bafa74d5a 6a9871e15 19fe527d9 33d3bff3d 157de39c7                                                                           | `waiting`                                                  |
| 6b    | `page-doors`      | fa8098228 6fd141714 0984a5f57 41562a196 39e57f436 4ce4cdaf7 d5e94282a a0019db7d 20b1cf09f                                                                                     | `openWall` as `learn-row` leaves it (4afe13912, 6a9871e15) |
| 7b    | `page-forms`      | 78fe71f5d                                                                                                                                                                     | `page-doors`                                               |
| 8     | `papers`          | e26d29adc **36a40c275** **7404868af**                                                                                                                                         | `wall-door`, because the paper describes it                |
| 9     | `wall-ties`       | 5cebaf9ab 5190ce3be 7c27041ce                                                                                                                                                 | `papers`                                                   |
| 10    | `one-entry`       | 1b2f05ed5 895743492 c77117146                                                                                                                                                 | `wall-ties`                                                |
| 11    | `address`         | a08a2aeaa d72051a75                                                                                                                                                           | `one-entry`, and Learn's row for the way back              |
| –     | `course-end`      | aa925b4b6, written and not tried                                                                                                                                              | `learn-row`                                                |

The two lines a and b are independent of each other and can go side by side.

**Where it is easy to go wrong**

- **The topmost branch does not hold everything.** The five commits in bold are late repairs. They stand only on their own branch and those directly on it. Whoever takes `address` as "all of it" loses them. `claude/kanji-joined` has them.
- **For landing, merge the branches and do not pick single commits.** The settled conflicts stand in the merges. Picked one by one onto `next`, only `failing-scripts` and `papers` go through without a clash.
- **Since `next` has moved on,** every branch but `failing-scripts` now meets it in `corridor.js`, `whats-new.mjs`, `framework-receipt.test.mjs` and `saved-answer-source.test.mjs`. From `review-card` on also in `study-host.mjs`, from `page-doors` on in `library.mjs`, and `address` in `learner-walk.mjs`.
- **`learn-row` looks larger than it is.** 4afe13912 and 19fe527d9 bring the end of a course unit, and 157de39c7 takes it out again. What stays is Learn's row, two moves out of the main file, and `openWall` in the form that `page-doors` uses.

## 3. The five that are not decided

1. **`learn-row`.** A learner notices one row in Learn: "Kanji Wall · choose a kanji by grade, radical or reading" (漢字一覧表 · 学年・部首・読みから漢字を選ぶ). If the new app has its place in Learn, nothing is lost with the row. `openWall` and `hostKanjiDoors` (`modules/kanji-doors.mjs`) must not be lost with it, because "See on the Wall" calls them.
2. **`papers`.** A learner notices nothing. Without it no file says which files are the kanji module and what it may ask of Bunki, and no check turns red when somebody breaks that. `units/units.json` can stay away: no part of the app reads it, and nobody has checked whether its order serves a learner.
3. **`wall-ties`.** A learner notices nothing. Without it the Wall goes on loading Bunki's main file and reaching into the star sky by itself (`window.__SKY__`, six lines of `poster-app.mjs` in `next`). Then it can't stand in another frame. If the new app opens the Wall, this is the branch it needs most.
4. **`finder-levels`, the draw function and the totals.** "Kanji by shape" shows for each kanji the level that the Wall shows (芸 is 7級, today 1級), and above a level it says how many of its kanji have a page. Without it the finder and the Wall go on contradicting each other, and the owner's yes is carried out only by half. 36783f852 only moves the level view out of the main file, unchanged.
5. **`kanjiReadingLines` in `review-card`.** On the back of a kanji card each reading stands once, and a kind of reading that the kanji does not have gets no empty line. Today 手 shows one reading three times. Nothing in the data changes; only the print does. It is lost only where Bunki's own review card stays in use. If the new app turns its own cards, the ten lines of `readingsOnce` (`modules/study-host.mjs`) are what to take.
