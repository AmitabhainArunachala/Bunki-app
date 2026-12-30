# A reader on a machine of its own: finished slices, one after the other

You read finished slices before they go up. `reader-common.md` in this folder is your brief for each of them; everything in it holds
except the places, which are here.

## Set up, once (about five minutes)

Your checkout is the repository `AmitabhainArunachala/Bunki-app`; call its folder `$REPO`.

1. `git fetch origin next claude/kanji-state claude/kanji-scoreboard claude/kanji-wall-door claude/kanji-waiting claude/kanji-review-card
claude/kanji-first-screen claude/kanji-true-numbers`, then `npm ci` on `origin/claude/kanji-review-card`.
2. `git worktree add --detach ../kanji-state origin/claude/kanji-state` for this folder.
3. One worktree and one built site for each slice and one for untouched `next`, made when you need them:
   `git worktree add --detach ../<name> origin/<branch>`, `cp -al $REPO/node_modules ../<name>/node_modules`, and in it
   `node scripts/build-corridor-site.mjs --out ~/.dharma/kanji/<name>` (12 to 30 seconds, 616 MB; the folder must not exist yet).
4. You are alone on the machine, so you need no lock. Still run one browser at a time.

## The slices, in this order

1. **`claude/kanji-waiting`**, compared with `origin/claude/kanji-wall-door`. Rows V01, V02, V03: the kanji that wait today have a line of
   their own on the Review home; a press starts the kanji sitting that Learn has; the sitting ends with a true sentence and a way
   back. This is the one that touches what is asked and answered, so look hardest at the record: the same kanji answered from
   this line, from Learn and in the ordinary review must leave the same record. Kanji put to rest, the day's limit, a new card
   beside a card that is due, undo on the last card, time running out on a card, leaving by a tab in the middle, an answer given at
   the moment the time ends, starting the ordinary review right after a timed one, a review ticket from an article. The first
   commit is said to be a pure move out of `corridor.js`; confirm it.
2. **`claude/kanji-review-card`**, compared with `origin/claude/kanji-waiting`. Rows R12a, R12b, R12c: the review card of a kanji names each
   reading once, shows no empty line, and the button that takes the last answer back lies over nothing. Look at widths 320, 360,
   390, 430, 640, 641 and 1280, and at a phone held sideways. Judge one thing with care: the change turns round an expectation of an
   older check (`prototypes/corridor/tools/verify-hfix2c.mjs`, case KT1, and `scripts/ci/vh-hfix2c-report-contracts.mjs` with its test). Before,
   the card had to print both なま and なま-; now it has to print each reading once. Is the new demand as strict as the old one, or is
   something loosened? The first commit is said to be a pure move; confirm it.
3. **`claude/kanji-first-screen`**, compared with `origin/claude/kanji-scoreboard`. Rows D04, R18: on the first screen a person gets, the
   character 表 that leads to the Wall is free of the report sign, and the learner walk looks at that screen. Look at 320, 360, 390, 430
   and 768 px width, at a phone held sideways, at a wide window, with the menu open and closed. `realFirstScreen` in
   `scripts/prototype/kanji-checks/lib.mjs` shows how a driven browser gets the screen of a person. No graphics card here: that screen is
   drawn slowly, so give it a minute.
4. **`claude/kanji-true-numbers`**, compared with `origin/claude/kanji-scoreboard`. Rows R07, R11: no list of kanji is offered that has
   nothing in it, and the practice inside a kanji asks as many questions as it says.

The next four, after these (added at 09:08 UTC). Fetch each branch when its turn comes.

5. **`claude/kanji-drill-truth`**, compared with `origin/claude/kanji-scoreboard`. Rows R05a, R05b: the Wall's reading drill does not show its
   answer in the question, and a reading that was missed first stays missed. Play it as a learner: the Wall, one level alone,
   "Drill Slice ▶", twelve questions with some misses, to the end; also the quick check on a kanji's panel. Look at what is kept on the
   device (`bunki-poster-practice-v1`) and that the study record is as it was. Look at the box "Enroll right answers", pressed and not.
6. **`claude/kanji-scripts-run`**, compared with `origin/claude/kanji-scoreboard`. Rows T01, T02, T04: sixteen test programs for kanji that no
   machine ran now run in the required check. No learner sees anything. The one question that matters is whether something was
   loosened. `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json` names every assertion that was changed, with the reason. Take
   each line of it: is the reason true (read the commit it names), is the new demand as strict as the old one, and is anything
   changed that the paper does not name?
7. **`claude/kanji-failing-scripts`**, compared with `origin/claude/kanji-scripts-run`. Row T03: the same question for seven more programs.
8. **`claude/kanji-papers`**, compared with `origin/claude/kanji-wall-door`. Rows P01, L04: two papers, the boundary of the kanji module and the
   list of parts that were written before. Take ten statements of each at random and hold them against the code. A paper that says
   what is not so is a fault.

## Handing back

- One report for each slice, in the folder `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state/reports/readers/` on the branch
  `claude/kanji-readers-report`, cut from `origin/claude/kanji-state`: `V.md`, `R12.md`, `D04-R18.md`, `R07-R11.md`, `R05.md`, `T01-T02-T04.md`,
  `T03.md`, `P01-L04.md`, and the few pictures that show a fault. Push it after each report. Open no pull request, push nothing else, never force a push.
- After each report, one message to the lead's session `session_01K8cW4yWWe2fxfUAQG6eHVX` with the tool that sends messages to another
  session: the slice, the verdict for each row, the faults that must be repaired before the push, and the commit of the report branch.
  Under 200 words. Then go on with the next slice without waiting for an answer.
- The repository is public: no names of people, no email addresses, no paths of a personal machine, no keys, no learner data, and no
  model's name in a report or a commit. End commit messages with the two lines
  `Co-Authored-By: Claude <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01K8cW4yWWe2fxfUAQG6eHVX`.
