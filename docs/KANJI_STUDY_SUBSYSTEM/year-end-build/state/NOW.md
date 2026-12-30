# Where the kanji climb stands

Written 30 December 2026, 07:07 UTC (16:07 Japan time). This page is rewritten every round.

- **Score:** baseline not measured yet. 55 open rows; about 40 have a check, the others are being written.
- **`next`:** 41ec1c123 (the joined change #385 landed at 06:13 UTC). Nothing newer has landed.
- **At the gate:** nothing.
- **Holder of `prototypes/corridor/corridor.js`:** the coordinator of this run, for slice D01.
- **Running:** two check writers (agents). A: R18, D01–D04, V01–V03, R06–R09, R10a, R10b, R11, R12a–c and now R16, in the
  copy of `claude/kanji-scoreboard`. B: structure and the Wall, 31 rows, in the copy of `local/kanji-checks-b`. Five checks
  are written by this run's lead: E03, L01, A01, A02, A03 (so another hand has to build those rows). Their briefs and the
  builders' brief are in `state/briefs/`.
- **Next:** 1. join the checks, measure the baseline, let a fresh reader compare them with the seed. 2. Open the first
  change (scoreboard, runner, baseline, papers). 3. Slice D01 (the Wall's row in the menu) alone through the gate: it is
  built and committed on `claude/kanji-wall-door` (3cf0b07d9, pushed, no pull request). It needs `next` with the
  scoreboard in it, its line in the roster, its paper row, the pictures, the full local loop and a fresh reader.
- **After that:** T01+T02 is built in a local copy (`claude/kanji-scripts-run`): the twelve kanji scripts and the two plain
  programs get their runner.
- **Parked:** nothing.

## How things are set up on this machine

- Working copies: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch
  in a worktree of its own. A built site of `next` lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> [--quick] [--rows D01]`. Browser runs share one
  lock, and the wait for it is the slowest part of the work (four cores, one browser at a time).
- A row is pinned by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs.test.mjs` runs the check of every
  pinned row inside the required check.
- A slice branch that has been pushed is brought up to date by merging `next` into it. It is never rebased, because that
  would need a force push, and a force push is on the owner's ask-first list.

## The order planned

D01 alone · T01+T02 · V01+V02+V03 · R03+R04+L03 · D02+R10a+R10b · R05a+R05b · D03+R06+R09 · R12a+R12b+R12c · R13 · R14 ·
R18+D04 · R16 · R07 · R08 · R11 · P01+P02 · W01–W04 · E01–E04 · L01 · L02 · L04 · A01–A03 · T03 · T04 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time.
