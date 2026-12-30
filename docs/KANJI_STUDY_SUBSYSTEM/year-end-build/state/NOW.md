# Where the kanji climb stands

Written 30 December 2026, 12:27 UTC (21:27 Japan time). This page is rewritten every round.

- **Score on `next` e28a34cac:** 5 of 55 in this run, 5 of 66 in all (G01, G02, G03, G04, E04), the whole board measured at 11:12 UTC. It began at 2.
- **Landed:** #392, the scoreboard and its papers (11:06:50 UTC).
- **At the gate:**
  - #395 `claude/kanji-scripts-run` 554a36b27 (T01, T02, T04): green but for one display job in Safari's engine that still runs. The coordinator lands it when that is green.
  - #398 `claude/kanji-true-numbers` b6353d4ec (R07, R11): up since 12:13, both robots without a finding, its checks run.
  - The Wall's door (D01, R16), `claude/kanji-wall-door` 45b8abe8d: its last local step runs. It goes up on today's `next` as a new pull request and takes the place of #393, as soon as #395 has left. It
    does not wait for the study backup of the other session (#388).
- **Next to go up**, one as soon as one leaves the gate. What serves every kanji comes first, what serves the written course of 51 kanji last:
  1. `claude/kanji-drill-truth` 077654824 (R05a, R05b): read, whole loop green on today's `next`, text ready.
  2. `claude/kanji-waiting` ebacc6512 (V01–V03): stands on the door, goes up when the door has landed; its loop runs.
  3. `claude/kanji-first-screen` f4bf12591 (R18, D04): read; a short check on the merged head is due; text ready.
  4. `claude/kanji-landing-check` (the checks alone: G04, L02): must land before the list of levels.
  5. The Wall's builder, in this order: `claude/kanji-wall-phone` (R13) → `claude/kanji-wall-japanese` (R14) → `claude/kanji-level-view` (L02) → `claude/kanji-level-list` (L01). Repairs and
     merges are ordered.
  6. Builder 2: `claude/kanji-page-doors` 4ce4cdaf7 (D03, one repair due), then its part of L01, then `claude/kanji-page-forms` cb768e8d6 (R06, R09).
  7. `claude/kanji-review-card` 8565ce767 (R12a–c; stands on waiting) · `claude/kanji-studio-true` (R03, R04, L03; merged with `next`, new build due).
  8. `claude/kanji-papers` 02b9e259a (P01, L04) · `claude/kanji-failing-scripts` 73169b131 (T03) · the ties, the entry and the address (W, E, A; at builder 2) · `claude/kanji-learn-row` (D02, R10a,
     R10b).
- **Before a branch goes up** it takes in today's `next` by a merge, and its checks run on that head.
- **Holder of `prototypes/corridor/corridor.js`:** builder 2. The lead has one move and one repair in it, on the door, and one move on waiting.
- **Parked:** nothing. The rows N01–N07 and S01–S03 are not this run's: another session builds them on `claude/kanji-levels-20261230`, beside `next`, with no pull request before 1 January. It reads our
  branches and pushes to none. The papers it asks for (P01, L04) are on `claude/kanji-papers`.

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
- Every pull request says in its text whether it adds a unit test file, a row in "New in this build", a file that `corridor.js` reads, or a place where a learner's data is kept.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and a force push is on the owner's ask-first list.
- What the gate costs: jobs start within seconds when machines are free; walls 3 minutes, walk 7, unit parts 19 to 26, "ready to show" 20 to 35; #392 took 39 minutes from push to landing. Codex reads within 6 minutes, also after
  `@codex review`; Devin within 3 on the first "ready" and not at all on the second. Chance reds seen: `bars-floats-clear`, `dictionary-entry`, `art-entry` in WebKit, `shared-study-paired-browser`. `speak-four-voices:695` was
  red once on #393; its cause is not known.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the earlier version when Devin has not read the repair within 30 minutes; Codex reads the final
  commit in any case. G04 would then be false, so a repaired change goes up as a new pull request.
- After a repair push: take each repair out of a copy of the build, one at a time, and see the one case that holds it turn red.
- `prototypes/corridor/bars.css` belongs to the coordinator until the morning of the 31st.
- Quiet hours of the machines (coordinator, 09:18 UTC): tight until about 13:15; then free until 05:00 UTC on 31 December.
- Two changes at the gate at most. A03, A01, A02, E03, L01 and the wider half of R09 are not built by the lead, who wrote their checks. The lead repaired L02's check, so the lead does not build L02 either.
