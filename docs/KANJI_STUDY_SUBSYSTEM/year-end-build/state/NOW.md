# Where the kanji climb stands

Written 31 December 2026, 07:35 UTC. This page is rewritten every round.

- **The run has ended.** Its report is `FINAL-REPORT.md`, given to the owner and to the coordinator on 31 December. Nothing of it is open: no pull request, nothing at the gate, every helper paused with its work pushed.
- **The hold goes on.** At 13:49 UTC on 30 December the coordinator passed on that new building is stopped. Only the owner's own message ends that. Whoever goes on in January reads `BRIEF.md`, this page and the last answers of the owner first.
- **January is being sorted anew (31 December).** Another window builds a new kanji app and has compared the waiting branches with it. Its first order: the seven repaired test programs land first; eight things go into the new app; three land after them; five are undecided. My answer stands in `january/answer-to-the-comparison.md`: the rows I would change, all 88 commits with their branch and order, and the five undecided ones.
  What each branch brings a learner stands in `january/one-line-each.md`. **The owner decides in the end, and until then no pull request goes up for any of them.** The lead's question to the owner about landing them one after the other is withdrawn.
- **All 16 at once, for reading and comparing:** branch `claude/kanji-joined`, f990c7347, joined with `next` 24edbe09b, without a pull request.
- **`next` is 24edbe09b.** Since this run's last landing other sessions have landed #418 and #419 (tests of the complete run), #420 (the card of 嗅がす) and #421 (a pinned build tool, and two tests that count the study day). Apart from the three files that the card of 嗅がす changes, the built app is the one of 4c6b93891.
- **Score: 16 of 55 in this run, 16 of 66 in all.** It is measured on 4c6b93891 (21:27 UTC), on 312aa9593 (01:01) and on c1992ee85 (01:41), whose files are those of `next` today, the whole board each time, with the rows that ask GitHub; none is broken: G01, G02, G03, T01, T02, T04, E04, R03, R04, R05a, R05b, R07, R11, R18, D04, L03. It began at 2.
  **G04 was true and is false since #402:** Devin had not read the very commit that landed (log, 14:48; question 5 for the owner). No other row was lost.
- **Landed:** #392, the scoreboard and its papers (11:06 UTC) · #395, sixteen kanji test programs in the required check (T01, T02, T04; 12:31) · #398, true numbers on the Wall and in the course (R07, R11; 13:30) · #402, the Wall's reading drill (R05a, R05b; 14:46) · #405, the first screen: 表 opens the Wall on a phone (R18, D04; 18:00) · #408, the writing studio (R03, R04, and L03's sentence; 18:52) · #412, a reading in the writing studio has to read all that stands in the frame, and the empty field no longer shows the answer (19:41) · #415, three checks of the scoreboard put right (L03; 20:36). Eight changes, all on `next`. No pull request of this run is open.
- **The first complete run (52839881814, on 4c6b93891) was red.** Nearly all of it were tests that had stayed behind the app, or slow machines; other sessions sorted them, and #418, #419 and #421 repair what was to be repaired. **One came from this run:** #398 took away the empty list N3, and a test of the reference library still opened it. The required check does not start that
  test, and nobody had run it here. The second complete run (52878231386) goes on c1992ee85 since 01:23 UTC. At 07:20 UTC on the 31st 200 of its 217 programs were green and 17 were not: three are about two questions of looks that wait for the owner, eight are old or impatient tests, six the machine. The session that sorts them found no new fault of the app. A few second tries
  still ran then.
- **The rehearsal for January is done.** Everything that waits was joined with `next`, first with 4c6b93891 and in the end with 24edbe09b. That copy is the branch `claude/kanji-joined`.
  - The whole local loop: green are the build, walls, lint, format, types, 304 unit test files without a browser, the Go of every new row in "New in this build", the layer check in a wide window and the learner's walk. Red were only tests, papers and checks, each with its cause and its repair in `january/order.md`.
  - The whole board: **44 of 55 true, none broken, none lost.** With W04's repaired check and L03 pinned it is 46. Of its 31 rows that need a browser, 30 are true in Safari's engine as well, D03 and L02 with their repaired checks. R18 is false there because the learner's walk knows only Chromium's words for a request that was cut off; the screen itself came up as it should.
  - Programs of the complete run, most of them not started by the required check: 61 tried on the joined copy. 54 are green, among them `contrast-sweep` (1,354 of 1,354) and `sweep`, which look at every screen. **None of the seven others is red because of a waiting change** (log, 04:20 and 05:28): `redesign-docks`, `kagami` and `shelf-search` want Safari's engine, `prefetch-lifecycle` met a newer browser than
    GitHub's, and `type-ruby`, `native-readings` and `word-grammar` are red on `next` too. The one detail of `word-grammar` that differed is chance (log, 31 December, 06:10). They run here with `state/tools/complete-run-part.mjs`.
  - One small fault of the app came out: on a slow line the Wall names wrong totals for some levels until all kanji have arrived (`january/noticed.md`, "On the Wall").
- **The other nine rows stay false after January's list:** G04 (lost for good), R08 and M01–M05 (not begun), R10a and R10b (written on `kanji-course-end` aa925b4b6, not tried; they need a pure move out of `corridor.js` first).
- **What waits, finished or nearly finished, on branches without a pull request: 30 rows.** Each branch takes in the newest `next` first and runs the short check on that head. `next` knows 391 unit test files, so the next change that adds one pins 392.

  | Branch                  | Head      | Rows                            | Who has read it                                 | What it still needs of its own                                                                       |
  | ----------------------- | --------- | ------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
  | `kanji-failing-scripts` | 04166ad84 | T03                             | a reader                                        | nothing; it is the first change of January (`january/failing-scripts.md`)                            |
  | `kanji-wall-door`       | c402f20a9 | D01, R16, P02                   | two readers                                     | nothing; two small points are named in its text (`january/wall-door.md`)                             |
  | `kanji-waiting`         | 84fe4842a | V01–V03                         | a reader                                        | nothing                                                                                              |
  | `kanji-learn-row`       | 5a9f2938c | D02                             | a reader                                        | nothing                                                                                              |
  | `kanji-page-doors`      | 20b1cf09f | D03                             | a reader, twice                                 | nothing                                                                                              |
  | `kanji-page-forms`      | 747ca4184 | R06, R09                        | a reader, on 6995227e0                          | nothing                                                                                              |
  | `kanji-wall-phone`      | adf5ee09d | R13                             | a reader, before the last repairs               | the reader on the repairs                                                                            |
  | `kanji-wall-japanese`   | 007aa0450 | R14                             | a reader, before the last repairs               | the reader on the repairs                                                                            |
  | `kanji-level-view`      | 142606952 | L02                             | a reader, on 87fd769b0, before the last repairs | the reader on the repairs; no total before all kanji are there                                       |
  | `kanji-level-list`      | def3c7c38 | L01, with `kanji-finder-levels` | nobody                                          | a reader; three lines for a test (`january/early-review-stand-in.patch`)                             |
  | `kanji-finder-levels`   | 08b3de572 | L01, with `kanji-level-list`    | nobody                                          | a reader, pictures                                                                                   |
  | `kanji-wall-ties`       | 7c27041ce | W01–W04                         | a reader, on edd015613: no fault                | the reader on what came after; two papers                                                            |
  | `kanji-one-entry`       | abefb6533 | E01–E03                         | nobody                                          | a reader                                                                                             |
  | `kanji-address`         | b2cbd291d | A01–A03                         | nobody                                          | a reader                                                                                             |
  | `kanji-review-card`     | 607ec8b4f | R12a–c                          | a reader                                        | nothing                                                                                              |
  | `kanji-papers`          | ecd5e690e | P01, L04                        | a reader                                        | nothing; the line for `modules/kanji-levels.mjs` comes with the later of this one and the level list |

- **Order, if they land as they are** (not before the comparison above is settled; the commits of each branch stand in `january/answer-to-the-comparison.md`, what has to be settled on the way in `january/order.md`). Two changes at the gate at most, and never two that add a unit test file, because both raise the same pinned number.
  - First `failing-scripts` and the small change that repairs five checks (D03, L01, L02, E03, W04; `january/check-repairs.patch`, tried, not read by anybody else yet).
  - Then, by itself, the repair for a kanji at rest: it blocks the kanji sitting on `next` today (`january/noticed.md`; the code is in 26f76a223, `focusPool`).
  - Then one level for each kanji in the finder and on Me, which the owner has said yes to; it has to be cut loose from the Wall's changes below it.
  - Then the door; everything below stands on it.
  - Then two lines side by side: waiting → learn-row → page-doors → page-forms, and wall-phone → wall-japanese → level-view → level-list with finder-levels. In the gaps review-card (after waiting) and papers.
  - Last ties → one-entry → address. The ties already hold older states of the whole second line, so they come after it and not beside it.
- **What clashes with 4c6b93891:** `state/tools/join.py` settles most of it, and `january/order.md` names the three places where a person has to choose. In all of them both sides stay.
- **What the pull requests have to say** is drafted for some of them (`january/texts/`). **What was noticed and not repaired** stands in `january/noticed.md`; its first group, in the writing studio, is worth a slice of its own.
- **L03 is true and is pinned later:** its check has to accept the day when the backup holds the practice marks as well (`january/noticed.md`).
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
- "Does not happen" is only said of the places that were tried, and they are named. A driven browser gets the older first screen; `realFirstScreen` in `scripts/prototype/kanji-checks/lib.mjs` gives the one a person gets.
- A03, A01, A02, E03, L01, L02 and the wider half of R09 are not built by the lead, who wrote or repaired their checks.
