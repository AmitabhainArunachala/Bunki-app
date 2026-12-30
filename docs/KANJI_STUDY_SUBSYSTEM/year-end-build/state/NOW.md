# Where the kanji climb stands

Written 30 December 2026, 09:50 UTC (18:50 Japan time). This page is rewritten every round.

- **Score on `next`:** 2 of 55 in this run, 2 of 66 in all (G01 and E04, true from the start). Nothing of this run has landed yet. When pull
  request 390 lands it should be 4 (G02 and P02 come with it); that is measured then, not assumed.
- **`next`:** 41ec1c123. Two changes of other sessions may land between mine: 388 (one backup) and 389 (repairs after the join). Both
  shorten `prototypes/corridor/corridor.js`.
- **At the gate:** pull request 390, `claude/kanji-scoreboard`, second and last push a988ebce1 at 09:32. Codex has read it and has no finding.
  Devin has not read it again. If it goes red for a real reason it is set aside, there is no third push. When green: number and commit to the
  coordinator.
- **Next at the gate, alone:** `claude/kanji-wall-door` (D01, R16). The reader's three faults are repaired in it; its whole local loop is running.
- **Then a change of checks only:** `claude/kanji-check-repair` (10d4ee953, pushed): the helper that asks whether a row can be pressed, and the way back
  in the check of V03. It has to land before `claude/kanji-learn-row`, whose row D02 is false only because of that helper.
- **Finished in the code, true on their own builds:** `claude/kanji-waiting` (V01–V03, read) → `claude/kanji-review-card` (R12a–c, read), each on top
  of the one before, starting with the wall door · `claude/kanji-learn-row` (D02, R10a, R10b, on top of the review card, not read yet) ·
  `claude/kanji-first-screen` (R18, D04, read; since then the column of seals fits low windows) · `claude/kanji-true-numbers` (R07, R11) ·
  `claude/kanji-scripts-run` (T01, T02, T04) → `claude/kanji-failing-scripts` (T03) · `claude/kanji-papers` (P01, L04, on top of the wall door) ·
  `claude/kanji-drill-truth` (R05a, R05b) · `claude/kanji-studio-true` (R03, R04, L03; the lead's own run of its rows is due).
- **Holder of `prototypes/corridor/corridor.js`:** builder 2.
- **Builders (two, the ceiling), each on a machine of its own:** builder 2: `claude/kanji-page-doors` (D03, R06, R09) now, then
  `briefs/W-E-A-M-R08.md`. The Wall's builder: `briefs/R13-R14-L02.md` on `claude/kanji-wall-phone`, `-wall-japanese`, `-level-view`. Builder 1 is
  finished.
- **Reader:** a fourth machine. Read so far: D01+R16 (by an earlier reader), V, R12, D04+R18. Next: R07+R11, R05, T01+T02+T04, T03, P01+L04, then the
  studio and Learn's row. Its reports go to `claude/kanji-readers-report`.
- **Parked:** L01 waits for the owner's word on the level lists (question 1 in `FOR-THE-OWNER.md`).

## How things are set up

- Sessions: builder 2 `session_01K8cW4zmY3hXgCyDPJAxiNK`, the Wall's builder `session_01K8cW4xyVqH6JmEyDBnnruC`, reader
  `session_01K8cW4zNv1eW4EGyxf7bE6r`, coordinator `session_01K8cW4xMY6z4juKg1sFe14o`.
- The lead's machine: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch in a
  worktree of its own. A built site of `next` lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> --rows <rows> --base <branch it stands on>`. Browser runs share one
  lock. `state/tools/as-github.sh <checkout> <site> <command>` runs a command with the variables that GitHub sets for a pull request.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row
  inside the required check.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and
  a force push is on the owner's ask-first list.
- What the gate costs: all jobs start within seconds when machines are free; walls 3 minutes, walk 6, unit parts 16 to 26, "ready to show" 25 and
  more; Codex reads within 6 minutes, Devin within 3 on the first "ready" and not at all on the second. About every third round goes red by
  chance; six test files do it: `bars-floats-clear`, `art-entry`, `own-words`, `learning-map`, `dictionary-entry`,
  `shared-study-paired-browser`. The `#tray` fault in the first of them is real and is cured by 389: do not spend the one re-run on it, take
  `next` in once 389 has landed.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the
  earlier version when Devin has not read the repair within 30 minutes; Codex reads the final commit in any case.
- Quiet hours of the machines (coordinator, 09:18 UTC): free now; tight from about 12:10 to 13:15; then free until 05:00 UTC on 31 December.

## The order planned

D01+R16 · the repaired checks · V01+V02+V03 · R12a–c · R18+D04 · R07+R11 · R03+R04+L03 · P01+L04+P02 · T01+T02+T04 · T03 · D02+R10a+R10b ·
R05a+R05b · D03+R06+R09 · R13 · R14 · R08 · W01–W04 · E01–E04 · L02 · A01–A03 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time. A03, A01, A02, E03, L01 and the wider half of R09 are not
built by the lead, who wrote their checks.
