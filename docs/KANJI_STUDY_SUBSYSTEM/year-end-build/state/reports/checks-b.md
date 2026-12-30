# The checks of writer B: 31 rows and move-proof.mjs

Branch `local/kanji-checks-b`, in /home/user/w/checks-b. State on untouched `next` (41ec1c123). Times are from a loaded
machine. "Seen true" names the throwaway change; none of them is on any branch of ours.
"Again" = run once more after the repairs of the second round. Rows without "again" were run before it and are not changed
since, or only by the repair that is named.

| Row | State | What it saw | Seen true with | Time |
| --- | --- | --- | --- | --- |
| G01 | true | the check of the ground is green on its commit | it is true today | 9.2 s |
| G02 | false | 24 of 55 rows had no check in my copy | 24 stub files: "all 55 rows of the run have a check" | 0.2 s |
| G03 | false (again) | no kanji change has landed yet | an invented list; two merged changes by hand | 14 s |
| G04 | false (again) | no kanji change has landed yet | an invented list; #357 and #363 pass by hand, #364 and #385 do not | 0 s |
| T01 | false (again) | 0 of 12 scripts run in the required check | the finished branch in /home/user/w/scripts-run, again: 135 cases, 44 s | 0 s |
| T02 | false (again) | 0 of 2 scripts run in the required check | the finished branch in /home/user/w/failing-scripts, 71 s, before the last repairs; since then only its two contracts were read again (both strict) | 0 s |
| T03 | false (again) | 0 of 7 scripts; no paper judges them | the finished branch in /home/user/w/failing-scripts, again: 117 cases, 47 s | 0 s |
| T04 | false (again) | no machine runs verify-m4-quests.mjs, verify-m4-quest-adapter.mjs | the finished branch in /home/user/w/failing-scripts at 56353e5a2, 40 s | 0 s |
| P01 | false (again) | no boundary paper; 6 files, 16 methods | an invented paper, again; false when the home of a moved screen is left out | 0.8 s |
| W01 | false | poster/poster-app.mjs:1142 imports ../corridor.js; no method of the port opens the writing room | a throwaway port method | 2.1 s |
| W02 | false | 6 lines read window.__SKY__ | a throwaway port method | 0.1 s |
| W03 | false (again) | 9 of 19 imports and addresses leave the folder | an invented paper and no import of corridor.js, again, with addresses written from the script and from the page | 0.2 s |
| W04 | false | the ties are not cut yet | a throwaway cut, 37 s | 0.6 s |
| E01 | false | no file exports mountKanji | a throwaway entry | 1.6 s |
| E02 | false | there is no entry file yet | a throwaway entry on the offline list | 0 s |
| E04 | true | the test is the ground's and passes (13 cases); no kanji script reaches the scheduler | it is true today | 3.8 s |
| L04 | false | no unit table | the draft table; one kanji changed was refused | 0 s |
| M01 | false (again) | 2 of 2 declarations in corridor.js, 448 lines; the room is the ground's in 5 views | a throwaway move, 152 s | 18 s |
| M02 | false | 54 of 54 in corridor.js, 1,127 lines | a throwaway move, 45 s | 0.5 s |
| M03 | false | 32 of 32 in corridor.js, 931 lines | a throwaway move, 47 s | 0.2 s |
| M04 | false | 28 of 28 in corridor.js, 551 lines | a throwaway move, 3 s | 0.1 s |
| M05 | false | no block has moved | a throwaway move of M01, 8.5 s | 3.0 s |
| P02 | works on the whole board only | throws when under 80 % of the rows were measured | an invented board: false without a paper, with an empty field, with a missing test; true when filled | 0 s |
| R03 | false (again) | 13 of the 13 marked words refuse their plain reading | trial build, again | 17 s |
| R04 | false (again) | 36 of 39 kanji are called 10級; 5 words are marked strict 10級 and are not | trial build where the buttons name no level, again; a build that prints the kanji's own level everywhere is refused | 21 s |
| R05a | false | 428 of 11,532 questions hold their answer, for example 力 (ちから) | trial build, 5,766 kanji | 14 s |
| R05b | false (again) | 3 of 3 missed answers are kept as passed | trial build, again | 35 s |
| R13 | false (again) | 一 is 15.1px on the sheet as it opens and after Fit, and a tap opens it; every control lies free in 13 views | trial build where a tap on a small kanji comes nearer, again | 118 s in the full queue, 65 s on the trial build |
| R14 | false (again) | 176 English labels: 86 on buttons and panels, 62 on the sheet, 28 read aloud or under a finger | trial build that writes 字 for every Latin word, again | 37 s |
| L02 | false | no control on the Wall opens a view of the levels | trial build, 12 levels with 6 numbers each | 30 s |
| L03 | false (again) | no sentence in English or in Japanese says where the marks are kept | trial build, again | 21 s |

By state on untouched `next`: 2 true (G01, E04), 28 false, 0 broken; P02 is measured only with the whole board.

Browser rows are slower than the 10 s of the brief, R13 and R14 most of all: they walk 13 and 16 views, and the machine was
shared by several runs. I did not measure them on a quiet machine.
Three runs each were made before the second round for every row but L02, M01, R13 and R14. L02 and M01 had one run on untouched
`next`. The rows marked "again" had one run after their repair, as agreed, R04 and R14 two.

## The findings of the two readers, one line each

1. **R05b, L03, dead copy**: right. Both now read the record with `readAppRecord` before and after, wait until it stands still, and compare srs, revlog, suspended, taken and stats.
2. **R03, count**: right. 13 marked words, and it throws when none is asked.
3. **R04, untrue labels**: right. Every next-kanji button is pressed from a kanji of 9級, 5級 and 準1級, and every word marked strict is compared; both are refused on a build that prints the kanji's own level everywhere. Not asked: the title of the list of kanji ("any of the 80 Kanken 10級 kanji") and the button for the previous kanji.
4. **R13, broken**: right for the version the reader had. The words are now followed from the hidden canvas to the seen one; three heights, the first as the Wall opens; where no kanji is drawn three places are tapped and nothing throws.
5. **R14**: uses the same walk, so it hears the hidden sheet too. A kanji's own meaning in its panel ("Blue") was counted as a label; it no longer is.
6. **contracts.mjs**: right. Only an `await` or `export` at the top of the file stops it. An async case, `toSatisfy`, `skipIf`, `fails` and `spawn` in other people's cases pass, first or last in the file; the same words on our own cases make them "may fail or skip and stay green".
7. **T03**: right. A line has to hold the whole demand and is used up by it (its entries in a list come with it), "after" has to be a whole demand of the file, and `wrong` may be "changed" (but not on every line of a script). The reader's one line against 29 changes now leaves 29 faults. When held, the comparison is with the merge base of `next`.
8. **T01, T02, T04**: right. They ask for lost demands as well; the emptied quest adapter gives 52. The finished branch passes.
9. **W03**: right. Addresses are read from the page unless they are made with `import.meta.url`; texts that reach `fetch` by a name are read; an address where no file is lies outside.
10. **P01**: right. The file that took a moved screen has to stand on `files`; seen false without it and true with it.
11. **G03, G04**: right. Changes from other branches that touch the kanji files are named and not judged. The ground's own merge is left out.
12. **move-proof.mjs**: right on all five points; tried on a small repository: another order, code gone into a paper, a line taken out of another module, a line put in, a line changed: each exit 1; nothing left the file: exit 2; an honest move with its entry in sw.js: exit 0. **Read this before M01**: a move that has to write `host.S` where `S` stood is no pure move for this tool. It then exits with 1 and prints the lines, and somebody has to read them.
13. Findings on E01, E02, E04, L04, M01 to M05, W04, blocks.mjs and same-tests.mjs: not touched, as asked. I found no finding I would refuse.

## Rows of the seed that the code contradicts

- **T04** is a repair, not a join (it is done on the branch in /home/user/w/failing-scripts). Both verifiers fail on the ground even when they are given the built modules: verify-m4-quests 21 of 26 (U1 asks for commit 910d8325, which is not in the repository; U3, U10, U11, U12), verify-m4-quest-adapter 21 of 23 (Q6, Q8).
- **W02 against W04 "existing Wall tests unchanged"**: the visit, atlas, query and detail tests of the Wall set `window.__SKY__`, and the stand-in host in `tools/poster-visit.test.mjs` has to hand the sky in once W02 is done. W04 therefore compares every case and every assertion with the ground, and lets the preparation of a case change.
- **E01** needs an added entry in `tools/level-window.test.mjs` (`corridor.js#bootKanjiPoster > host`) and the changed name there.
- **E04**: `poster/poster-data.mjs:1202` compares a due date with its own clock when a host gives no standing. The pinned test does not see it. The row lets that one line be.
- **M01**: `verify:writing-room` reads corridor.js as text for one of its checks (`prototypes/corridor/tools/verify-writing-room.mjs:706`) and looks for the words `if (paths.length && reduced) startStrokeAnimation(page);`. A clean move turns it red until that line is pointed at the new file, and the words have to stay as they are.
- **M02**: `tools/level-window.test.mjs:241` lists `kanjiCourseCapture` under corridor.js; the name has to move to a list for the new file. The same test refuses a module that takes `kanjiCourseEasier` through corridor.js instead of from modules/study-host.mjs.
- **M03**: `tools/word-web-kanji-order.test.mjs:300` lifts `kdxLevelGrade` together with `yojiInOrder`; the two have to be lifted apart.
- **M01 to M04, sizes**: I count the declarations only (448, 1,127, 931 and 551 lines). The seed's numbers are larger because they hold the comments between them. M05 wants the old file shorter by the declarations' lines, so the comments have to move with the code: my trial without them was 2 lines short.
- **R05b**: `tools/poster-detail-practice.test.mjs` wants no mark between a miss and the right answer. So a miss can only be written when the question ends, and a learner who misses and closes the card leaves no mark.
- **L04**: the draft table names the maker of the model that drafted it (`author_family`). Do not carry that line over. Its 𠮟 and 剝 are on the Wall and not in `kanji.json`.

## Rows whose wording can be met without the learner being better off

- **R05a**: a drill that shows nothing but the kanji meets it, and so does a drill that asks fewer kanji. The check wants at least 2,000 kanji with a question.
- **R03**: the words could simply lose their mark or no longer be asked. The check wants as many marked words asked as at the ground.
- **R14**: a Wall without labels meets the wording. The check counts a button without words as a fault. It cannot tell good Japanese from bad.
- **R13**: from afar the kanji may be small when a tap comes nearer instead of opening one. I read the row that way, because 2,136 kanji at 18px cannot be seen at once on a phone.
- **L02**: the row says "one view" and names no place. The header of the check fixes the handles (`data-act="open-levels"`, `data-el="levels"`, `data-level`, `data-count`).
- **P02**: six filled fields can still be empty talk. The check asks for words in each, no field repeated, and a test file that exists.

## What the checks need from a builder

- P01, W03, W04, E01, E02: the papers `docs/KANJI_STUDY_SUBSYSTEM/boundary.json` and `BOUNDARY.md`. T03: `year-end-build/judged-scripts.json`. P02: `year-end-build/held/<ID>.json`. L04: `docs/KANJI_STUDY_SUBSYSTEM/units/units.json` and `README.md`. The shape stands in each header.
- By hand: `node scripts/prototype/kanji-checks/move-proof.mjs [commit]` proves a move; `node scripts/prototype/kanji-checks/G04.mjs <PR>` judges one landing; `node scripts/prototype/kanji-checks/T03.mjs` prints each changed assertion that has no line.
- `verify:writing-room` takes a built site only when it was built from the very commit that is judged. M01 hands it over only then; otherwise the verifier builds its own.

## Noticed and left alone

- The Atelier's field for a reading shows the answer itself as its example text: `Type hiragana or romaji (e.g. ～ほん or romaji)` (`poster/poster-practice.mjs`, `renderReadingStep`). No row covers it.
- `lib.mjs`: `open({ lang: 'ja' })` showed English; my copy has the one-line change (`ui=ja` in the address), as asked.
- The quick check in the panel of one kanji (`openQuickSpark`, poster/poster-app.mjs) keeps a miss as `correct`, as R05b's practice does. The reader found it; the seed names the slice practice only, and R05b does not look at it.

## What I could not establish

- Whether any row holds on a real phone or in WebKit: all runs were in one browser at 390 by 844.
- Whether the Japanese of a label is good: R14 only sees that it is not English.
- The time of the browser rows on a quiet machine.
