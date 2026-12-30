# Where the kanji climb stands

Written 30 December 2026, 07:31 UTC (16:31 Japan time). This page is rewritten every round.

- **Score:** baseline not measured yet. 55 open rows; 54 have a check, L02 is being written.
- **`next`:** 41ec1c123 (the joined change #385 landed at 06:13 UTC). Nothing newer has landed.
- **At the gate:** nothing.
- **Holder of `prototypes/corridor/corridor.js`:** the builder of V01+V02+V03 (`claude/kanji-waiting`), on top of D01.
- **Running (agents on this machine):** check writer A (proving the last of 19 rows) and B (L02, last proofs); two fresh readers of
  the checks; the builder of T03+T04 (`claude/kanji-failing-scripts`); the builder of V01+V02+V03.
- **Next:** 1. join the checks (script `join.sh` in the lead's scratch folder; the joined copy is `w/join`, local commit c5940b838),
  answer what the readers find, measure the baseline. 2. Open the first change (scoreboard, runner, baseline, papers) from
  `claude/kanji-scoreboard`. 3. D01 alone through the gate: it is complete on `claude/kanji-wall-door` (a484285a7; pushed up to
  3cf0b07d9, no pull request). It still needs `next` with the scoreboard merged in, pictures, the full local loop, a fresh reader.
- **After that:** T01+T02 is built (`claude/kanji-scripts-run`, local). The brief for R03+R04+L03 is written and waits for a free
  builder.
- **Parked:** nothing.

## How things are set up on this machine

- Working copies: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch
  in a worktree of its own. A built site of `next` lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> [--quick] [--rows D01]`. Browser runs share one
  lock, and the wait for it is the slowest part of the work (four cores, one browser at a time).
- A row is pinned by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs-1.test.mjs` to `-3` run the check of every
  pinned row inside the required check.
- A slice branch that has been pushed is brought up to date by merging `next` into it. It is never rebased, because that
  would need a force push, and a force push is on the owner's ask-first list.

## The order planned

D01 alone · T01+T02 · V01+V02+V03 · R03+R04+L03 · D02+R10a+R10b · R05a+R05b · D03+R06+R09 · R12a+R12b+R12c · R13 · R14 ·
R18+D04 · R16 · R07 · R08 · R11 · P01+P02 · W01–W04 · E01–E04 · L01 · L02 · L04 · A01–A03 · T03+T04 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time.
