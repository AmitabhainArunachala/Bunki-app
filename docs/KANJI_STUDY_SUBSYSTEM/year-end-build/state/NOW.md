# Where the kanji climb stands

Written 30 December 2026, 22:37 UTC (31 December in Japan). This page is rewritten every round.

- **The run is on hold.** At 13:49 UTC the coordinator passed on that new building is stopped for now, and that only the finished repairs in its list go on landing (#402, #403, #394, #389 and #388 have landed; #397,
  of another session, is still to come). The owner has not written it in this run's own conversation. The lead asked there and holds until the answer: no new pull request, no new slice, every helper paused with its work pushed. Only the owner's own
  message in the run's conversation ends the hold.
- **The last times are earlier than in the brief.** The coordinator set them at 17:05 UTC, because the full check of `next` takes about seven hours and has to leave room for a repair: last push 21:00 UTC today
  (06:00 in Japan), last landing 23:00 UTC (08:00), the full check starts at 23:30 UTC at the latest. What is not in by then waits for January, unless the owner says otherwise. The final report stays due by 08:00 UTC
  on the 31st.
- **Score: 16 of 55 in this run, 16 of 66 in all.** It is measured (21:27 UTC) on 4c6b93891, the last version of `next` of this year, the whole board with the rows that ask GitHub; none is broken: G01, G02, G03, T01, T02, T04, E04, R03, R04, R05a, R05b, R07, R11, R18, D04, L03. It began at 2.
  **G04 was true and is false since #402:** Devin had not read the very commit that landed (log, 14:48; question 5 for the owner). No other row was lost.
- **Landed:** #392, the scoreboard and its papers (11:06 UTC) · #395, sixteen kanji test programs in the required check (T01, T02, T04; 12:31) · #398, true numbers on the Wall and in the course (R07, R11; 13:30) · #402, the Wall's reading drill (R05a, R05b; 14:46) · #405, the first screen: 表 opens the Wall on a phone (R18, D04; 18:00) · #408, the writing studio (R03, R04, and L03's sentence; 18:52) · #412, a reading in the writing studio has to read all that stands in the frame, and the empty field no longer shows the answer (19:41) · #415, three checks of the scoreboard put right (L03; 20:36). Eight changes, all on `next`.
- **Nothing of this run is at the gate.** The last push that may land tonight is at 21:00 UTC, and the hold still stands, so nothing more goes up unless the owner writes.
- **What comes now:** the coordinator named the last version of `next` for this year at 21:05 UTC, 4c6b93891 (#415, #416, #414), and the complete run has started on it. The scoreboard has been measured on this commit. Now the report at 00:00 UTC and the final report by
  08:00 UTC. No pull request of this run is open.
- **While the hold stands, what waits is only tested, not built.** Everything that waits has been joined with 4c6b93891 in a copy that is not pushed, and has gone through the whole local loop. Green: build, walls, lint, format, types, 304 unit test files without a browser, the Go of every new row in "New in this build", the layer check in a wide
  window, the learner's walk. Red: only tests, papers and checks, each with its cause and its repair in `january/order.md`; no fault of the app. **The whole board on this copy: 44 of 55 true, none broken, none lost**; 46 when W04's check is repaired and L03 is pinned. Its rows are being asked in Safari's engine now.
- **The first change of January is `failing-scripts`** (T03, 04166ad84). It is finished and does not go up now: it pins numbers and hashes of the dictionary in the required check, and those would turn a repair of the last day red that has nothing to do with
  them. Its text for the pull request is in `january/failing-scripts.md`.
- **L03 is true and is pinned later:** its check has to accept the day when the backup holds the practice marks as well (`january/noticed.md`).
- **What the way to the Wall still needs** stands in `january/wall-door.md`: two small points, how it joins with `next`, and what its pull request has to say.
- **What was noticed and not repaired** stands in `january/noticed.md`; the first group there, in the writing studio, is worth a slice of its own.
- **Finished or nearly finished, on their branches without a pull request.** They hold 30 rows. Each of them has to take in `next` once more: it is 4c6b93891 now, with #405, #408, #412, #415, #416, #414 and
  the repairs of other sessions, and knows 391 unit test files, so the next change that adds one pins 392.

  | Branch                  | Head      | Rows                            | What was run                                      | What is missing                                                                                                                                    |
  | ----------------------- | --------- | ------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `kanji-wall-door`       | c402f20a9 | D01, R16, P02                   | everything local, two readers                     | two small points of a reader (log, 14:01; the third is settled, 20:59); the standstill in Safari's engine: nothing points to the door (log, 16:06) |
  | `kanji-waiting`         | 84fe4842a | V01–V03                         | whole loop, a reader, short check on this head    | nothing of its own; it needs the door                                                                                                              |
  | `kanji-learn-row`       | 5a9f2938c | D02                             | in the whole loop of `kanji-page-doors`, a reader | WebKit                                                                                                                                             |
  | `kanji-page-doors`      | 20b1cf09f | D03                             | whole loop, a reader twice                        | WebKit                                                                                                                                             |
  | `kanji-page-forms`      | 747ca4184 | R06, R09                        | a reader on 9804173c5                             | rows and browser tests on this head                                                                                                                |
  | `kanji-wall-ties`       | 7c27041ce | W01–W04, holds L01              | a reader on edd015613: no fault                   | rows and browser tests on this head                                                                                                                |
  | `kanji-one-entry`       | abefb6533 | E01–E03                         | 22 unit cases, walls, lint                        | rows, browser tests, a reader                                                                                                                      |
  | `kanji-address`         | b2cbd291d | A01–A03                         | walls, lint                                       | rows, browser tests, a reader                                                                                                                      |
  | `kanji-finder-levels`   | 08b3de572 | L01, with `kanji-level-list`    | 6,554 unit tests, L01 true                        | eight browser files, walk, a reader, pictures                                                                                                      |
  | `kanji-review-card`     | 607ec8b4f | R12a–c                          | whole loop, a reader, rows in WebKit              | today's `next`                                                                                                                                     |
  | `kanji-papers`          | ecd5e690e | P01, L04                        | short list, a reader                              | today's `next`, short check                                                                                                                        |
  | `kanji-failing-scripts` | 04166ad84 | T03                             | short list, a reader                              | the first change of January; take in `next`, short check                                                                                           |
  | `kanji-wall-phone`      | adf5ee09d | R13                             | whole loop, a reader on an earlier head           | the reader on the repairs, WebKit                                                                                                                  |
  | `kanji-wall-japanese`   | 007aa0450 | R14                             | short list, a reader on an earlier head           | the reader on the repairs, whole loop, WebKit                                                                                                      |
  | `kanji-level-view`      | 142606952 | L02                             | node tests                                        | walls, lint, browser tests                                                                                                                         |
  | `kanji-level-list`      | def3c7c38 | L01, with `kanji-finder-levels` | node tests, L02 true                              | three lines for a test (`january/early-review-stand-in.patch`), walls, lint, browser tests                                                         |

  Written and not tested: `kanji-course-end` aa925b4b6 (R10a, R10b); it needs a pure move out of `corridor.js`. Not begun: R08, M01–M05.

- **Order, when it goes on** (`january/order.md`, with what has to be settled on the way). Two changes at the gate at most, and never two that add a unit test file, because both raise the same pinned number. Each one takes in today's `next` first and runs the short check on that head.
  - First the door; everything stands on it.
  - Then two lines side by side: waiting → learn-row → page-doors → page-forms, and wall-phone → wall-japanese → level-view → level-list with finder-levels. In the gaps review-card (after waiting) and papers.
  - Last ties → one-entry → address. The ties already hold older states of the whole second line, so they come after it and not beside it. One small change that repairs four checks (D03, L01, E03, W04; `january/check-repairs.patch`) goes up before page-doors.
- **What clashes with `next`** (tried at 19:12 on 00a478794 with #411 and #412 in it; #410 and #415 touch none of these files; #416 and #414 of other sessions come tonight, so try again before going on): every branch that holds the door clashes in the same four files, and in each of them both sides stay.
  `corridor.js`: the two import lines at the top, keep the names of both. `whats-new.mjs`: keep both rows, `whole-backup` and the branch's own. `scripts/ci/framework-receipt.test.mjs`: 391 plus the branch's own
  file. `tools/saved-answer-source.test.mjs`: 64 becomes 65, with the lines of both. `kanji-address` and `kanji-course-end` clash in `scripts/prototype/learner-walk.mjs` as well. `kanji-failing-scripts` joins cleanly.
- **Holder of `prototypes/corridor/corridor.js`:** builder 2, paused.
- **Not this run's:** the rows N01–N07 and S01–S03, on `claude/kanji-levels-20261230`.

## How things are set up

- Sessions: builder 2 `session_01K8cW4zmY3hXgCyDPJAxiNK`, the Wall's builder `session_01K8cW4xyVqH6JmEyDBnnruC`, reader `session_01K8cW4zNv1eW4EGyxf7bE6r`, loop machine
  `session_01K8cW51dnF1CajvgAEKEp6W`, coordinator `session_01K8cW4xMY6z4juKg1sFe14o`. Reports: `claude/kanji-readers-report`, `claude/kanji-loops-report`, `claude/kanji-wall-report`, `claude/kanji-page-doors-report`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> --rows <rows> --base <branch it stands on>`. Browser runs share one lock. `state/tools/as-github.sh <checkout> <site> <command>` runs a
  command with the variables that GitHub sets for a pull request. `state/tools/contracts.sh <checkout> <its own build> plain` runs what the job "Node contracts" runs; that job is red on `next` itself, on one line
  (`scripts/ci/battery.test.mjs:767`). `state/tools/get-webkit.sh` brings Safari's engine onto a machine.
- A change with a new row in "New in this build" also runs `prototypes/corridor/tools/check-prototype-layer.mjs --site <build> --engine chromium --only go`, the wide-window half of "ready to show". A Go may not land
  on an open menu.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row inside the required check.
- **A change that adds a `tools/*.test.mjs`** raises three numbers in `scripts/ci/framework-receipt.test.mjs` to the number on `next` plus one and adds the name there. Whoever lands later joins `next` and sets the number
  anew; the coordinator runs that test on its joined tree before every landing.
- When #404 of another session lands (it waits for the owner's word), every new file of the app needs a line in `scripts/ci/app-parts.mjs`: here `modules/kanji-doors.mjs`, `modules/kanji-levels.mjs`, `poster/kanji-entry.mjs`.
- **`tools/level-window.test.mjs`** lists every road the learner's level may take. The list may not get longer: a line may only be pointed at where the road runs now.
- Every pull request says in its text whether it adds a unit test file, a row in "New in this build", a file that `corridor.js` reads, or a place where a learner's data is kept.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and a force push is on the owner's ask-first list.
- What the gate costs: walls 3 minutes, walk 7, unit parts 14 to 26, "ready to show" 20 to 35; from push to landing 39 minutes for #392, 37 for #395, 77 for #398, 97 for #402 (two rounds). Codex reads within 6 minutes, also after `@codex review`;
  Devin within 3 on the first "ready" and not at all on the second, so every second head goes up as a new pull request, also when it is only a merge of `next`.
- Chance reds seen: `bars-floats-clear`, `dictionary-entry`, `art-entry` and `shared-study-paired-browser` in WebKit, `entry-own-facts-page`, `speak-four-voices:695` (its cause is known, log 14:09: a small fault of the Speak room). One red job alone is started again by
  `POST …/actions/jobs/<job id>/rerun`, once, when its whole run has ended.
- After a repair push: take each repair out of a copy of the build, one at a time, and see the one case that holds it turn red. A repaired check is tried the same way, on lists that are wrong in one place each.
- `prototypes/corridor/bars.css` belongs to the coordinator until the morning of the 31st.
- "Does not happen" is only said of the places that were tried, and they are named. A driven browser gets the older first screen; `realFirstScreen` in `scripts/prototype/kanji-checks/lib.mjs` gives the one a person gets.
- A03, A01, A02, E03, L01, L02 and the wider half of R09 are not built by the lead, who wrote or repaired their checks.
