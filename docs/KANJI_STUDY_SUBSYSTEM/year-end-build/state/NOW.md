# Where the kanji climb stands

Written 30 December 2026, 11:50 UTC (20:50 Japan time). This page is rewritten every round.

- **Score on `next` e28a34cac:** 5 of 55 in this run, 5 of 66 in all (G01, G02, G03, G04, E04), the whole board measured at 11:12 UTC. It began at 2.
  With the wall door landed it should be 8 (D01, R16 and P02 come with it); that is measured then, not assumed.
- **Landed:** #392, the scoreboard and its papers (11:06:50 UTC).
- **At the gate, lane 1:** the wall door (D01, R16), `claude/kanji-wall-door`. Its first round (#393, 48eeb5594) was red: the Go of its new row stopped at the open menu
  ("ready to show" at a wide window), and Devin found two real faults (grades under the Wall could be reached by the keyboard; Back on the old front door left the app). All
  repaired on the branch, together with two faults of our own finding (one tap that pressed twice; a stale count under the Wall). The one repair push waits for the report of the coordinating
  session's own reader, due at 11:55. It goes up as a new pull request from the same branch, because Devin reads each pull request only once and row G04 wants Devin's
  reading on the commit that lands.
- **At the gate, lane 2:** `claude/kanji-scripts-run` 554a36b27 (T01, T02, T04), goes up as soon as its reader has confirmed one repaired line.
- **After them, lane 1**, each on top of the one before: `claude/kanji-waiting` 8b2f3e083 (V01–V03; read, whole loop green) → `claude/kanji-review-card` 8565ce767 (R12a–c; read, whole loop green) →
  `claude/kanji-learn-row` 19fe527d9 (D02, R10a, R10b; read, repairs read) → `claude/kanji-page-doors` 39e57f436 (D03; one repair due: folds and place after a visit to the Wall) →
  `claude/kanji-page-forms` 054fb2437 (R06, R09; read) → the ties (W01–W03), the entry (E01–E03) and the address (A01–A03), true at their builder, not pushed.
- **After them, lane 2:** `claude/kanji-failing-scripts` 7a20c0a6e (T03; read, one line repaired since) · `claude/kanji-true-numbers` f8ef3ebcd (R07, R11; read, loop green) ·
  `claude/kanji-first-screen` 3aeac53c0 (R18, D04; read, loop green) · `claude/kanji-drill-truth` 077654824 (R05a, R05b; read, loop due) · `claude/kanji-studio-true` c99e31442 (R03, R04, L03; read, pinned
  number to set) · `claude/kanji-papers` 02b9e259a (P01, L04; read, loop due) · `claude/kanji-wall-phone` ae5768a97 (R13; one repair due) → `claude/kanji-wall-japanese` 139e25eb8 (R14; repairs due) →
  `claude/kanji-level-view` 87fd769b0 (L02; read, true as the row is written) · `claude/kanji-landing-check` dd05748ac, a change of the checks alone (G04 asks for the whole rule now).
- **Before a branch goes up** it takes in today's `next` by a merge. #391 changed the app under two of our scripts (`#tray`), so a loop on an older `next` proves nothing for them.
- **Holder of `prototypes/corridor/corridor.js`:** builder 2. The lead has one move and one repair in it, on the wall door.
- **Parked:** L01 waits for the owner's own yes in the run's conversation (question 1 in `FOR-THE-OWNER.md`). Nothing of it is built.

## How things are set up

- Sessions: builder 2 `session_01K8cW4zmY3hXgCyDPJAxiNK` (the chain), the Wall's builder `session_01K8cW4xyVqH6JmEyDBnnruC`, reader
  `session_01K8cW4zNv1eW4EGyxf7bE6r`, loop machine `session_01K8cW51dnF1CajvgAEKEp6W`, coordinator `session_01K8cW4xMY6z4juKg1sFe14o`. Two builders is the
  ceiling. Reports: `claude/kanji-readers-report`, `claude/kanji-loops-report`, `claude/kanji-wall-report`, `claude/kanji-page-doors-report`.
- The lead's machine: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch in a
  worktree of its own.
- The local loop is one command: `state/tools/local-loop.sh <checkout> --rows <rows> --base <branch it stands on>`. Browser runs share one
  lock. `state/tools/as-github.sh <checkout> <site> <command>` runs a command with the variables that GitHub sets for a pull request.
  `state/tools/contracts.sh <checkout> <its own build> plain` runs what the job "Node contracts" runs.
- A change with a new row in "New in this build" also runs `prototypes/corridor/tools/check-prototype-layer.mjs --site <build> --engine chromium --only go`, the wide-window half of
  "ready to show". A Go may not land on an open menu.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row
  inside the required check.
- **A change that adds a `tools/*.test.mjs`** raises three numbers in `scripts/ci/framework-receipt.test.mjs` and adds the name there. Two such changes
  are never at the gate together: they agree in the text and are wrong together. Those that add one: wall door (387), waiting (388), learn row (389), page doors (390),
  studio (the number of `next` plus one, set when it goes up). 388 of the other session adds two more.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and
  a force push is on the owner's ask-first list.
- What the gate costs: jobs start within seconds when machines are free; walls 3 minutes, walk 7, unit parts 19 to 26, "ready to show" 23 to
  34; #392 took 39 minutes from push to landing. Codex reads within 6 minutes, also after `@codex review`; Devin within 3 on the first "ready" and not at all on the second. Chance reds seen:
  `bars-floats-clear`, `dictionary-entry`, `art-entry` in WebKit, `shared-study-paired-browser`. `speak-four-voices:695` was red once on #393; its cause is being looked for on `next`.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the
  earlier version when Devin has not read the repair within 30 minutes; Codex reads the final commit in any case. G04 would then be false, so a repaired change goes up as a new pull request.
- `prototypes/corridor/bars.css` belongs to the coordinator until the morning of the 31st.
- Quiet hours of the machines (coordinator, 09:18 UTC): tight from about 12:10 to 13:15; then free until 05:00 UTC on 31 December.
- Two changes at the gate at most. A03, A01, A02, E03, L01 and the wider half of R09 are not built by the lead, who wrote their checks.
