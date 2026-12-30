# For a builder on a machine of its own

You work in a cloud session of your own, on a fresh machine with nobody else on it. The common brief (`builder-common.md`) was written
for builders who share the lead's machine. Everything in it holds, except the places. Here are yours.

## Set up, once (about five minutes)

Your checkout is the repository `AmitabhainArunachala/Bunki-app`. Call its folder `$REPO` (its root).

1. `cd $REPO && git fetch origin next claude/kanji-state && git checkout -B <your branch> origin/next` (your task names the branch, and
   another starting point where there is one). `npm ci`. Your clone may hold only the newest commits, and several tests and tools
   read older ones: `git rev-parse --is-shallow-repository` says so, and then `git fetch --unshallow origin` brings the rest.
2. The papers and the tools of this run lie on the branch `claude/kanji-state`. Put them beside your checkout:
   `git worktree add --detach ../kanji-state origin/claude/kanji-state`. Then `$STATE` is
   `../kanji-state/docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state` (briefs, tools, `unpushed/`).
3. The checks of the rows are in your checkout when your task's starting branch holds the scoreboard (`ls scripts/prototype/kanji-checks`
   says so). They are committed there, and you never change them. If they are not there, merge `origin/claude/kanji-scoreboard`.
4. A built site of untouched `next`, for the row before and for pictures: check out `origin/next` in a worktree of its own
   (`git worktree add --detach ../next origin/next`, `cp -al node_modules ../next/node_modules`) and build it with
   `node scripts/build-corridor-site.mjs --out ~/.dharma/kanji/site-next`. An `--out` folder must lie under `~/.dharma` and must not
   exist yet.

## Working

- Where the common brief says `/root/.dharma/kanji/site-next`, read `~/.dharma/kanji/site-next`; where it says
  `/home/user/kanji-state/.../state/tools/`, read `$STATE/tools/`.
- WebKit (Safari's engine) is on none of our machines and cannot be installed. A test case that fails only because WebKit is missing
  is left to GitHub: say which file, and go on. `prototype-button-clear-of-count` is half a pixel off on untouched `next` too when the
  machine lacks the fonts, and `learning-map` runs past its 5 seconds when other work runs beside it: run it once more alone.
- You are alone on this machine, so you need no lock. Still run one browser at a time: `mkdir -p /tmp/claude-0` once, and use
  `KANJI_LOCK=/tmp/claude-0/kanji-browser.lock`.
- The machine is lost some time after your work ends. What is not pushed is gone.

## Handing back

- Push your branch when the slice is complete: `git push -u origin <your branch>`. Open no pull request, mark nothing ready, merge
  nothing, never force a push. This one push is allowed because a branch without a pull request starts no check jobs. Your
  session's own instructions may ask you to open a pull request after a push. For this work the lead opens it, so do not.
- Put your report and your pictures on a branch of their own, `<your branch>-report`, cut from `origin/claude/kanji-state`, in the
  folder `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state/reports/<slice>/` (`report.md`, `*.png`), and push that too.
- Then send the lead's session `session_01K8cW4yWWe2fxfUAQG6eHVX` one message with the tool that sends messages to another session:
  the branch and its commit, green or not, where the report is, and the one or two things the lead must look at. Under 200 words.
- If something stops you, send the same kind of message and say exactly what.
