# Two tasks on a machine of your own: measure the baseline, then build R03 + R04 + L03

Read, in this folder and in this order: `own-machine.md` (how to set up and how to hand back), `builder-common.md` (the rules, in
full), and for the second task `R03-R04-L03.md`. Set up as `own-machine.md` says, steps 1 to 4, with the branch
`claude/kanji-studio-true` cut from `origin/next`.

## Task 1: the baseline (first, and before anything else runs on the machine)

The scoreboard has 55 rows with a check each. What they say on untouched `next`, before anything is changed, is the baseline of the
whole climb. It has to be measured on a quiet machine, on a build that no builder made. You do that.

1. Your untouched `next` is the worktree `../next` (commit 41ec1c123d7ae42ad46f730732444d908f84fab1; say so at once if `origin/next`
   is another one by now) with its site at `~/.dharma/kanji/site-next`. The checks lie uncommitted in `$REPO`.
2. From `$REPO`, twice, one after the other, with nothing else running:
   `node scripts/prototype/kanji-scoreboard.mjs --repo ../next --site ~/.dharma/kanji/site-next --json ../run-1.json 2>&1 | tee ../run-1.log`
   and the same with `run-2`. Each run takes between a quarter and three quarters of an hour. Start it in the background and end your turn, rather than
   waiting inside a command.
3. Every row that is `broken`, and every row whose two answers differ: run it alone twice more (`--only <ID>`) and keep the output.
   Do not repair a check. Say what you saw.
4. Put `run-1.json`, `run-2.json`, the two logs and the output of point 3 on the report branch
   (`claude/kanji-studio-true-report`, folder `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state/reports/baseline/`), push it, and send
   the lead the first message: how many rows are true, which ones, which are broken, which changed their answer, how long a run took,
   and the commit of the report branch.

Then go straight on; do not wait for an answer.

## Task 2: the slice R03 + R04 + L03

As its brief says. The report and the pictures go into the folder `reports/R03-R04-L03/` on the same report branch, with a second
message at the end.
