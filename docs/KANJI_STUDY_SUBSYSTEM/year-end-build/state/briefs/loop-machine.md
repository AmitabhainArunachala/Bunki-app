# A machine that runs the local loop for finished slices

You run one command for each finished slice and report what came out. You change nothing in any slice: no file, no test, no paper. You are
neither a builder nor a reader. The lead decides what a red step means; you give the facts for that.

Why this exists: a change of the kanji build goes up once, and a red round on GitHub costs half an hour and the only repair push it has. The
loop runs here first, on the exact commit that goes up. The lead's own machine can run one browser at a time and is busy with other slices.

## Set up, once (about five minutes)

Your checkout is the repository `AmitabhainArunachala/Bunki-app`; call its folder `$REPO`. You are alone on the machine.

1. `cd $REPO && git fetch origin next claude/kanji-state`. If `git rev-parse --is-shallow-repository` says true: `git fetch --unshallow origin`.
2. `git checkout --detach origin/next && npm ci`.
3. `git worktree add --detach ../kanji-state origin/claude/kanji-state` for the tools and the papers. Then `$STATE` is
   `../kanji-state/docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state`.
4. `mkdir -p /tmp/claude-0` and use `KANJI_LOCK=/tmp/claude-0/kanji-browser.lock`.

## For each slice of the list

1. `git fetch origin <branch>` and `git worktree add --detach ../<name> origin/<branch>`, then `cp -al $REPO/node_modules ../<name>/node_modules`.
   Write down the commit: `git -C ../<name> rev-parse HEAD`. The branch must exist as a name for the loop: `git -C ../<name> checkout -B <branch>`.
2. `KANJI_LOCK=/tmp/claude-0/kanji-browser.lock $STATE/tools/local-loop.sh ../<name> --rows <rows> --base <base>`. It takes 15 to 45 minutes. Run it in
   the background and let its end wake you; do not sit and look at it, and run nothing else that opens a browser meanwhile.
3. Every step that is not `ok`: open its log in `~/.dharma/kanji-loop/<name>/logs/`. Run each red test file once more, alone
   (`npx vitest run <file>`, or the command the log shows, with `KAIRO_SITE_DIR=~/.dharma/kanji-loop/<name>/site`). If it is red again, run the same file on
   untouched `origin/next` with a site built from it (`node scripts/build-corridor-site.mjs --out ~/.dharma/kanji/site-next`). So each red case ends in one of
   three groups: green when alone; red on untouched `next` too; red only with the slice. The third group is what the lead needs, with the message, the line
   and what the page showed.
4. The step `rows` says `ok` also when a named row is false: read the lines that begin with `true`, `false` or `broken` and report each.
5. When the slice is done, delete its `site` folder (616 MB each) and go on with the next one.

Known on our machines and not a slice's fault: WebKit (Safari's engine) is not installed, so cases that need it fail with "Executable doesn't exist";
`prototype-button-clear-of-count` is half a pixel off without the usual fonts; `learning-map` line 906 runs past its 5 seconds when other work runs beside
it; "Node contracts" is no part of the loop.

## The list, in this order

| Name            | Branch                         | `--rows`      | `--base`                          |
| --------------- | ------------------------------ | ------------- | --------------------------------- |
| true-numbers    | `claude/kanji-true-numbers`    | `R07,R11`     | `origin/claude/kanji-scoreboard`  |
| studio-true     | `claude/kanji-studio-true`     | `R03,R04,L03` | `origin/claude/kanji-scoreboard`  |
| scripts-run     | `claude/kanji-scripts-run`     | `T01,T02,T04` | `origin/claude/kanji-scoreboard`  |
| failing-scripts | `claude/kanji-failing-scripts` | `T03`         | `origin/claude/kanji-scripts-run` |
| drill-truth     | `claude/kanji-drill-truth`     | `R05a,R05b`   | `origin/claude/kanji-scoreboard`  |
| papers          | `claude/kanji-papers`          | `P01,L04,P02` | `origin/claude/kanji-wall-door`   |

The lead may send more, or a newer commit of one of these.

## Handing back

- One short file for each slice on the branch `claude/kanji-loops-report`, cut from `origin/claude/kanji-state`, in the folder
  `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state/reports/loops/<name>.md`: the commit, the summary of the loop as it was printed, the row lines, and for
  each red case its group and the facts. Push after each slice. Open no pull request, push nothing else, never force a push.
- Then one message to the lead's session `session_01K8cW4yWWe2fxfUAQG6eHVX` with the tool that sends messages to another session: slice, commit, green or not,
  the cases that are red only with the slice. Under 120 words. Then go on with the next slice without waiting for an answer.
- The repository is public: no names of people, no email addresses, no paths of a personal machine, no keys, and no model's name in a file or a commit.
  End commit messages with the two lines `Co-Authored-By: Claude <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01K8cW4yWWe2fxfUAQG6eHVX`.
- If something stops you, say so in the same kind of message, with exactly what.
