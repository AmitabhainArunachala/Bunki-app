# Where the kanji climb stands

Written 30 December 2026, 09:10 UTC (18:10 Japan time). This page is rewritten every round.

- **Score on `next`:** 2 of 55 in this run, 2 of 66 in all (G01 and E04, true from the start). Nothing of this run has landed yet.
- **`next`:** 41ec1c123. Two changes of other sessions may land between mine: 388 (one backup; lands only on the owner's word) and 389
  (repairs after the join). Both shorten `prototypes/corridor/corridor.js`.
- **At the gate:** pull request 390, `claude/kanji-scoreboard`, pushed 66f8ce888. Its round is red for a real reason (row G02); three
  findings are repaired in 0d3ecc7ea and 1ef7889c2 (they are also on the pushed branch `claude/kanji-drill-truth`). The one repair push
  goes out when the round has ended. Then: answer the three findings, `@codex review`, draft and ready again for Devin.
- **Next at the gate, alone:** `claude/kanji-wall-door` (D01, R16). A reader is on it.
- **Finished in the code, true on their own builds, waiting for a reader or for their turn:** `claude/kanji-waiting` (V01–V03) →
  `claude/kanji-review-card` (R12a–c), each on top of the one before, starting with the wall door · `claude/kanji-first-screen` (R18, D04) ·
  `claude/kanji-true-numbers` (R07, R11) · `claude/kanji-scripts-run` (T01, T02, T04) → `claude/kanji-failing-scripts` (T03) ·
  `claude/kanji-papers` (P01, L04, on top of the wall door) · `claude/kanji-drill-truth` (R05a, R05b).
- **Holder of `prototypes/corridor/corridor.js`:** builder 2.
- **Builders (two, the ceiling), each on a machine of its own:** 1. `claude/kanji-studio-true` (R03, R04, L03), then the four slices of
  `briefs/R13-R14-W-L02.md`. 2. `claude/kanji-learn-row` (D02, R10a, R10b), then `claude/kanji-page-doors` (D03, R06, R09).
- **Reader:** a fourth machine, eight slices one after the other; its reports go to `claude/kanji-readers-report`.
- **Parked:** L01 waits for the owner's word on the level lists (question 1 in `FOR-THE-OWNER.md`).

## How things are set up

- Sessions: builder 1 `session_01K8cW4yxPNu9vguB8WdM6mL`, builder 2 `session_01K8cW4zmY3hXgCyDPJAxiNK`, reader `session_01K8cW4zNv1eW4EGyxf7bE6r`,
  coordinator `session_01K8cW4xMY6z4juKg1sFe14o`.
- The lead's machine: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch in a
  worktree of its own. A built site of `next` lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> --rows <rows> --base <branch it stands on>`. Browser runs share one
  lock.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row
  inside the required check.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and
  a force push is on the owner's ask-first list.
- What the gate costs: all jobs start within seconds when machines are free; walls 3 minutes, walk 6, unit parts 16 to 26. About every
  third round goes red by chance; six test files do it, and their signatures are in the coordinator's messages: `bars-floats-clear`,
  `art-entry`, `own-words`, `learning-map`, `dictionary-entry`, `shared-study-paired-browser`. The `#tray` fault in the first of them is
  real and is cured by 389: do not spend the one re-run on it, take `next` in once 389 has landed.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the
  earlier version when Devin has not read the repair within 30 minutes; Codex reads the final commit in any case.

## The order planned

D01+R16 · V01+V02+V03 · R12a–c · R18+D04 · R07+R11 · R03+R04+L03 · P01+L04+P02 · T01+T02+T04 · T03 · D02+R10a+R10b · R05a+R05b ·
D03+R06+R09 · R13 · R14 · R08 · W01–W04 · E01–E04 · L02 · A01–A03 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time. A03, A01, A02, E03, L01 and the wider half of R09 are not
built by the lead, who wrote their checks.
