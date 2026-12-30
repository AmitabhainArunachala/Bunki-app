# Where the kanji climb stands

Written 30 December 2026, 13:21 UTC (22:21 Japan time). This page is rewritten every round.

- **Score on `next` 684f85a6a:** 8 of 55 in this run, 8 of 66 in all (G01, G02, G03, G04, T01, T02, T04, E04), the whole board measured at 13:07 UTC. It began at 2. #398 should bring it to 10, the
  drill to 12 and the door to 15 (D01, R16, P02); each is measured after its landing.
- **Landed:** #392, the scoreboard and its papers (11:06:50 UTC) · #395, sixteen kanji test programs in the required check (T01, T02, T04; 12:31:38 UTC).
- **At the gate (two, the ceiling):**
  - #398 `claude/kanji-true-numbers` b6353d4ec (R07, R11): passes the whole gate since 12:48. The coordinator lands it when one more reader has answered (by 13:30).
  - #402 `claude/kanji-drill-truth` 1465aed52 (R05a, R05b): ready since 13:10, both robots without a finding, its checks run.
- **The Wall's door** (D01, R16; P02 comes with it): #400 is closed for a real fault (a room could be scrolled under the open Wall, and the reading place was stored). Repaired on
  `claude/kanji-wall-door` b5e3c1c72, which is pushed without a pull request; the coordinator's reader is asked to try it. It goes up again when #398 has landed and the short check on the joined head is green.
  If another real fault comes, it is set aside and cut smaller.
- **Two lanes to the gate.** Two changes that add a unit test file are never up at the same time, because both raise the same pinned number. Each one first takes in today's `next` and runs a short check on that head.
  - Lane A, each brings a test file: door → `claude/kanji-waiting` 48fd29ba6 (V01–V03; short check green, stands on the door) → `claude/kanji-studio-true` d92e3fed3 (R03, R04, L03; number and new build due) →
    `claude/kanji-learn-row` 5a9f2938c (D02) → `claude/kanji-page-doors` 20b1cf09f (D03; read, its whole loop runs) → `claude/kanji-page-forms` 9804173c5 (R06, R09; read) → `claude/kanji-wall-ties` edd015613
    (W01–W04; the reader has it) → `claude/kanji-one-entry` 7df70f1c9 (E01–E03; a small commit is due, see the log at 13:00) → `claude/kanji-address` 716dd6895 (A01–A03) → `claude/kanji-course-end` (R10a, R10b;
    needs a pure move) → M01, R08, M02–M05.
  - Lane B, no test file: #398 → #402 → `claude/kanji-landing-check` f0ed40dad (checks alone: G04, L02; short check green) → when studio, drill and door have landed: `claude/kanji-wall-phone` (R13) →
    `claude/kanji-wall-japanese` (R14) → `claude/kanji-level-view` (L02) → `claude/kanji-level-list` (L01, with builder 2's part for the finder). In the gaps: `claude/kanji-first-screen` 3322918ab (R18, D04),
    `claude/kanji-review-card` 607ec8b4f (R12a–c; stands on waiting), `claude/kanji-papers` ecd5e690e (P01, L04; stands on the door), `claude/kanji-failing-scripts` af5e83a30 (T03).
  - A dry run of all these merges (13:05) is clean up to failing-scripts. Clashes to expect: phone and Japanese with the door in the Wall's two files; level-list with waiting in the list of what is new;
    page-doors and what stands on it with failing-scripts in `test-kanji-course-ui.mjs`; address with first-screen in the learner walk.
- **Holder of `prototypes/corridor/corridor.js`:** builder 2.
- **Parked:** nothing. The rows N01–N07 and S01–S03 are not this run's: another session builds them on `claude/kanji-levels-20261230`, beside `next`, with no pull request before 1 January. It reads our
  branches and pushes to none.

## How things are set up

- Sessions: builder 2 `session_01K8cW4zmY3hXgCyDPJAxiNK`, the Wall's builder `session_01K8cW4xyVqH6JmEyDBnnruC`, reader `session_01K8cW4zNv1eW4EGyxf7bE6r`, loop machine
  `session_01K8cW51dnF1CajvgAEKEp6W`, coordinator `session_01K8cW4xMY6z4juKg1sFe14o`. Two builders is the ceiling. Reports: `claude/kanji-readers-report`, `claude/kanji-loops-report`,
  `claude/kanji-wall-report`, `claude/kanji-page-doors-report`.
- The lead's machine: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch in a worktree of its own.
- The local loop is one command: `state/tools/local-loop.sh <checkout> --rows <rows> --base <branch it stands on>`. Browser runs share one lock. `state/tools/as-github.sh <checkout> <site> <command>` runs a
  command with the variables that GitHub sets for a pull request. `state/tools/contracts.sh <checkout> <its own build> plain` runs what the job "Node contracts" runs.
- A change with a new row in "New in this build" also runs `prototypes/corridor/tools/check-prototype-layer.mjs --site <build> --engine chromium --only go`, the wide-window half of "ready to show". A Go may not land
  on an open menu.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row inside the required check.
- **A change that adds a `tools/*.test.mjs`** raises three numbers in `scripts/ci/framework-receipt.test.mjs` to the number on `next` plus one and adds the name there. Two such changes, also of other sessions, agree in the text
  and are wrong together, and only a job that is always red would say so. Whoever lands later joins `next` and sets the number anew; the coordinator runs that test on its joined tree before every landing. Those that add one: the door
  (387), waiting, learn row, page doors, studio; #389 of another session one; #388 two.
- **`tools/level-window.test.mjs`** lists every road the learner's level may take. The list may not get longer: a line may only be pointed at where the road runs now.
- Every pull request says in its text whether it adds a unit test file, a row in "New in this build", a file that `corridor.js` reads, or a place where a learner's data is kept.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and a force push is on the owner's ask-first list.
- What the gate costs: jobs start within seconds when machines are free; walls 3 minutes, walk 7, unit parts 14 to 26, "ready to show" 20 to 35; #392 took 39 minutes from push to landing, #395 37. Codex reads within 6 minutes,
  also after `@codex review`; Devin within 3 on the first "ready" and not at all on the second. Chance reds seen: `bars-floats-clear`, `dictionary-entry`, `art-entry` in WebKit, `shared-study-paired-browser`;
  `entry-own-facts-page` is one that `next` has (the window on the owner's Mac brings a cure). `speak-four-voices:695` was red once on #393 and not again on #400; its cause is not known. One red job alone is started again by
  `POST …/actions/jobs/<job id>/rerun`, when its whole run has ended.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the earlier version when Devin has not read the repair within 30 minutes; Codex reads the final
  commit in any case. G04 would then be false, so a repaired change goes up as a new pull request.
- After a repair push: take each repair out of a copy of the build, one at a time, and see the one case that holds it turn red. A repaired check is tried the same way, on lists that are wrong in one place each.
- `prototypes/corridor/bars.css` belongs to the coordinator until the morning of the 31st.
- Quiet hours of the machines (coordinator, 09:18 UTC): tight until about 13:15; then free until 05:00 UTC on 31 December.
- "Does not happen" is only said of the places that were tried, and they are named. A driven browser gets the older first screen; `realFirstScreen` in `scripts/prototype/kanji-checks/lib.mjs` gives the one a person gets.
- Two changes at the gate at most. A03, A01, A02, E03, L01 and the wider half of R09 are not built by the lead, who wrote their checks. The lead repaired L02's check, so the lead does not build L02 either.
