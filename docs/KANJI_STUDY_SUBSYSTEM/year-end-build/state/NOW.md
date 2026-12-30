# Where the kanji climb stands

Written 30 December 2026, 10:49 UTC (19:49 Japan time). This page is rewritten every round.

- **Score on `next`:** 2 of 55 in this run, 2 of 66 in all (G01 and E04, true from the start). Nothing of this run has landed yet. When 392
  lands it should be 4 (G02 and P02 come with it); that is measured then, not assumed.
- **`next`:** bb937c78e (361 landed at 10:20 UTC). Other sessions' changes on their way: 391 (the `#tray` fault, about 11:00), 388 (one backup),
  389 (repairs after the join, not before 12:00).
- **At the gate:** 392, `claude/kanji-scoreboard-2`, final commit 32c351ff0, ready since 10:28. It took the place of 390, which had used its one
  repair push. Codex and Devin have read it, every finding is answered. When it is green: number and commit to the coordinator. **391 has to land
  before it, and as one commit**, or the papers of this build conflict and two of them vanish (LOG, 10:43). The coordinator knows.
- **Next at the gate, alone:** `claude/kanji-wall-door` 43a1ee348 (D01, R16), read, its loop running a second time. It waits for 392 and 391, then takes
  in `next` and goes up.
- **Then two lanes, one change of each at the gate:**
  1. The chain that touches the old main file, each on top of the one before: `claude/kanji-waiting` 8b2f3e083 (V01–V03, read) →
     `claude/kanji-review-card` 8565ce767 (R12a–c, read) → `claude/kanji-learn-row` 19fe527d9 (D02, R10a, R10b, read; its two repairs to be read) →
     `claude/kanji-page-doors` 0984a5f57 (D03, read; one repair due: the page under the Wall has to learn what was done on the Wall) → `claude/kanji-page-forms` 6995227e0 (R06, R09, not read) → W01–W03 (true at the builder, not pushed).
  2. The independent ones: `claude/kanji-true-numbers` f8ef3ebcd (R07, R11: **read and its loop green, first to go**) ·
     `claude/kanji-studio-true` c99e31442 (R03, R04, L03: read; loop green but for one paper row, repaired since; its long list opens twice as fast) · `claude/kanji-first-screen` 3aeac53c0 (R18, D04:
     read; loop due) · `claude/kanji-scripts-run` c4f824b68 (T01, T02, T04: read; loop running) → `claude/kanji-failing-scripts` 58f469654 (T03: read; loop due) ·
     `claude/kanji-drill-truth` 73867695a (R05a, R05b: read; loop due) · `claude/kanji-papers` abce11943 (P01, L04: read; stands on the wall door) ·
     `claude/kanji-wall-phone` 3b54f0450 (R13, being read) → `claude/kanji-wall-japanese` 35e7c7d55 (R14, not read), on top of drill, studio and wall door · L02 to come ·
     `claude/kanji-landing-check` ae6b94640, a change of the checks alone (G04 asks for a written answer to each finding).
- **Holder of `prototypes/corridor/corridor.js`:** builder 2.
- **Parked:** L01 waits for the owner's own yes in the run's conversation (question 1 in `FOR-THE-OWNER.md`). A draft may be built.

## How things are set up

- Sessions: builder 2 `session_01K8cW4zmY3hXgCyDPJAxiNK` (the chain), the Wall's builder `session_01K8cW4xyVqH6JmEyDBnnruC`, reader
  `session_01K8cW4zNv1eW4EGyxf7bE6r`, loop machine `session_01K8cW51dnF1CajvgAEKEp6W`, coordinator `session_01K8cW4xMY6z4juKg1sFe14o`. Two builders is the
  ceiling. Reports: `claude/kanji-readers-report`, `claude/kanji-loops-report`, `claude/kanji-wall-report`, `claude/kanji-page-doors-report`.
- The lead's machine: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch in a
  worktree of its own. A built site of `next` at 41ec1c123 lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> --rows <rows> --base <branch it stands on>`. Browser runs share one
  lock. `state/tools/as-github.sh <checkout> <site> <command>` runs a command with the variables that GitHub sets for a pull request.
  `state/tools/contracts.sh <checkout> <its own build> plain` runs what the job "Node contracts" runs.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row
  inside the required check.
- **A change that adds a `tools/*.test.mjs`** raises three numbers in `scripts/ci/framework-receipt.test.mjs` and adds the name there. Two such changes
  are never at the gate together: they agree in the text and are wrong together. Those that add one: wall door (387), waiting (388), learn row (389),
  studio (the number of `next` plus one, set when it goes up). 388 of the other session adds two more.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and
  a force push is on the owner's ask-first list.
- What the gate costs: jobs start within seconds when machines are free; walls 3 minutes, walk 6, unit parts 16 to 26, "ready to show" 25 and
  more; Codex reads within 6 minutes, Devin within 3 on the first "ready" and not at all on the second. Half of the rounds of this afternoon went red by
  chance; 361 has cured two causes, 391 cures the most frequent one. Left: `bars-floats-clear` in WebKit, `dictionary-entry`, `art-entry`,
  `shared-study-paired-browser`.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the
  earlier version when Devin has not read the repair within 30 minutes; Codex reads the final commit in any case.
- `prototypes/corridor/bars.css` belongs to the coordinator until the morning of the 31st.
- Quiet hours of the machines (coordinator, 09:18 UTC): tight from about 12:10 to 13:15; then free until 05:00 UTC on 31 December.

## The order planned

D01+R16 alone · then beside each other: V01–V03 | R07+R11 · R12a–c | R03+R04+L03 · D02+R10a+R10b (after T03) | T01+T02+T04, T03 · D03 | R18+D04 · R06+R09 | R05a+R05b ·
P01+L04 · R13 · R14 · W01–W04 · L02 · R08 · E01–E03 · A01–A03 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time. A03, A01, A02, E03, L01 and the wider half of R09 are not
built by the lead, who wrote their checks.
