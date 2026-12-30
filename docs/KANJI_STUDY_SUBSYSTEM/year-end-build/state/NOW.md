# Where the kanji climb stands

Written 30 December 2026, 08:46 UTC (17:46 Japan time). This page is rewritten every round.

- **Score on `next`:** 2 of 55 in this run, 2 of 66 in all (G01 and E04, true from the start). `baseline.json` and `scoreboard.json` say
  what each row saw.
- **`next`:** 41ec1c123. Two changes of other sessions may land first: 388 (one backup) and 389 (repairs after the join). Both
  shorten `prototypes/corridor/corridor.js`.
- **At the gate:** nothing yet. The first change is `claude/kanji-scoreboard` (936d12a4f: scoreboard, runner, baseline, papers); the
  local loop is running on it. It carries the papers of draft 387, which the coordinator closes when it is up.
- **Finished, waiting for the first change to land, in this order:** `claude/kanji-wall-door` (D01, R16) → `claude/kanji-waiting`
  (V01, V02, V03) → `claude/kanji-review-card` (R12a, R12b, R12c). Each stands on the one before it. Still to do for each: the
  whole local loop, a fresh reader, pictures.
- **Finished in the code, not pushed yet (patches in `unpushed/`):** `claude/kanji-first-screen` (R18, D04) ·
  `claude/kanji-true-numbers` (R07, R11) · `claude/kanji-papers` (P01, L04) · `claude/kanji-failing-scripts` (T01 to T04).
- **Holder of `prototypes/corridor/corridor.js`:** the builder of `claude/kanji-learn-row` (D02, R10a, R10b), then the same builder with
  `claude/kanji-page-doors` (D03, R06, R09).
- **Builders (two, the ceiling):** 1. the second machine, `claude/kanji-studio-true` (R03, R04, L03). 2. a third machine,
  `claude/kanji-learn-row`.
- **Parked:** L01 waits for the owner's word on the level lists (question 1 in `FOR-THE-OWNER.md`).

## How things are set up on the lead's machine

- Working copies: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch in a
  worktree of its own. A built site of `next` lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> [--quick] [--rows D01]`. Browser runs share one lock.
- A row is held by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every held row
  inside the required check.
- A branch that has been pushed is brought up to date by merging. It is never rebased, because that would need a force push, and
  a force push is on the owner's ask-first list.
- What the gate costs (coordinator's count of today): a round takes 20 to 26 minutes when machines are free. About every third
  round goes red by chance; six test files do it, and their signatures are in the coordinator's messages: `bars-floats-clear`,
  `art-entry`, `own-words`, `learning-map`, `dictionary-entry`, `shared-study-paired-browser`. The `#tray` fault in the first of them is
  real and is cured by 389: do not spend the one re-run on it, take `next` in once 389 has landed.
- Landing rule, with the owner's yes as the coordinator reports it (07:05 UTC): a repaired change may land on Devin's read of the
  earlier version when Devin has not read the repair within 30 minutes; Codex reads the final commit in any case.

## The order planned

D01+R16 · V01+V02+V03 · R12a–c · R18+D04 · R07+R11 · R03+R04+L03 · P01+L04+P02 · T01+T02+T04 · T03 · D02+R10a+R10b · R05a+R05b ·
D03+R06+R09 · R13 · R14 · R08 · W01–W04 · E01–E04 · L02 · A01–A03 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time. A03, A01, A02, E03 and L01 are not built by the lead, who
wrote their checks.
