# Where the kanji climb stands

Written 30 December 2026, 06:25 UTC (15:25 Japan time). This page is rewritten every round.

- **Score:** baseline not measured yet. The checks of the 55 open rows are being written.
- **`next`:** 41ec1c123 (the joined change #385 landed at 06:13 UTC).
- **At the gate:** nothing.
- **Holder of `prototypes/corridor/corridor.js`:** nobody.
- **Running:** two check writers (agents). A: the host's screens, 24 rows, branch `claude/kanji-scoreboard` (local, not
  pushed yet). B: structure and the Wall, 31 rows, branch `local/kanji-checks-b` (local). Their briefs and the builders'
  brief are in `state/briefs/`.
- **Next:** 1. join the checks, measure the baseline, let a fresh reader compare them with the seed. 2. Open the first
  change (scoreboard, runner, baseline, papers). 3. Slice D01 (the Wall's row in the menu) alone through the gate.
- **Parked:** nothing.

## How things are set up on this machine

- Working copies: the main checkout stays on untouched `next`; one worktree for each slice under `w/`; this state branch
  in a worktree of its own. A built site of `next` lies in `~/.dharma/kanji/site-next`.
- The local loop is one command: `state/tools/local-loop.sh <checkout> [--quick] [--rows D01]`. Browser runs share one
  lock.
- A row is pinned by its paper row `year-end-build/held/<ID>.json`; `tools/kanji-rungs.test.mjs` runs the check of every
  pinned row inside the required check.

## The order planned

D01 alone · T01+T02 · V01+V02+V03 · R03+R04+L03 · D02+R10a+R10b · R05a+R05b · D03+R06+R09 · R12a+R12b+R12c · R13 · R14 ·
R18+D04 · R16 · R07 · R08 · R11 · P01+P02 · W01–W04 · E01–E04 · L01 · L02 · L04 · A01–A03 · T03 · T04 · M01–M05.
Two changes at the gate at most, one holder of `corridor.js` at a time.
