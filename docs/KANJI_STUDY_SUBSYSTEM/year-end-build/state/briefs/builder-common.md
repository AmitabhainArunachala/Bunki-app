# Brief for a builder of one kanji slice

You build one slice: one purpose, one branch, one change. It makes the rows named in your task true. A row is a check
that somebody else wrote before you: `scripts/prototype/kanji-checks/<ID>.mjs`. The words of the row are in
`docs/KANJI_STUDY_SUBSYSTEM/year-end-build/scoreboard.seed.json`. Build for the learner that the row describes, and let
the check confirm it. Quality comes before size: a small thing that is finished.

## The setting

Bunki is a Japanese-learning phone web app. It lives in `prototypes/corridor/` (`C/` below): plain browser modules, no
framework. The old host file is `C/corridor.js` (47,403 lines, 2.7 MB; never print it whole: use grep and `sed -n`).
Kanji parts: the Wall and its Atelier in `C/poster/`, the kanji page in `C/modules/kanji-sheet.mjs` hosted by
`C/modules/worlds.mjs`, the writing room, the finder, the kanji course and the kanji-only sitting in `C/corridor.js` and
`C/modules/study-host.mjs`, the Me page in `C/modules/learner.mjs`. The ground paper
`docs/KANJI_STUDY_SUBSYSTEM/year-end-build/GROUND.md` says where things are and which walls stand; read its parts 1.2,
1.3, 3.3 and 7 before you start. `AGENTS.md`, `DESIGN-LAW.md` and `design/target/README.md` hold for every change.

## The fixed rules (from the owner's brief, in full)

- There is one kanji module with two doors, and each kanji has one memory. Everything reads and writes the same study
  record through the one scheduler Bunki has, with the cards that exist today (`kanji:<literal>`). A second scheduler or
  a second record is forbidden. Nothing in what the record holds changes: no new kind of card, no new stored field, no
  new storage name.
- No new features. This run joins, repairs, moves and tests what exists. A door to something that exists is a join. A
  new kind of card, a level that judges the learner (held, finished, a threshold, a number that falls with time), or
  new content to learn from is a feature and waits for the owner.
- A look that the design target does not already describe waits for the owner. A new row in an existing list, in that
  list's own style, is not a new look.
- Anything a learner is taught from (readings, meanings, example sentences, level tables) is not changed.
- `C/corridor.js` may only get shorter, in lines and in bytes, against `origin/next`, in every change
  (`node scripts/ci/old-file-wall.mjs origin/next`). New code goes into a module. If you must add a calling line, pay
  for it in the same change with a move, as a commit of its own that comes first: a piece moved unchanged into a
  module, no edits, no reformatting. Deleting or shortening comments to win room is not a payment.
- You may touch `C/corridor.js` only if your task says that you hold it.
- The four counts may not rise (`node scripts/ci/four-walls.mjs origin/next`): places that judge the learner, stores
  outside the learner's copy, word panels, colours written by hand in style sheets (use `var(--name)`).
- A new module may not import the host if the host imports it (the ring of modules may only shrink): hand it what it
  needs. A new module that `C/corridor.js` reads needs a line in four places: the shell list in `C/sw.js`, the file list in
  `scripts/build-corridor-site.mjs`, and in `tools/saved-answer-source.test.mjs` the list of files, with their number and
  one dated comment line as its neighbours have (`node <the tools folder below>/module-list.mjs <your working copy>`
  says whether that list fits). A new test file goes into `scripts/ci/framework-rosters.json` (two sorted lists).
- Do not edit `C/vendor/` or `C/data/shared-study/`.
- Never delete, skip or loosen a test, a wall or a check. Pointing a test at a file that a piece has moved to, with
  every assertion kept, is allowed; say so in your report. You do not edit the check of your row. If you believe it is
  wrong, say exactly why in your report and stop that row.
- Words a learner reads are plain and short, in English and in Japanese (`tx(ja, en)`). No internal ids, no paths, no
  legal or technical disclaimers. A kanji that can be pressed is at least 18 px, the main one at least 28 px, a touch
  target at least 44 by 44 px. English and Japanese both fit at 390 px width.
- The repository is public: no person's name, no email address, no path of a machine, no key, no learner data, and no
  model's name in any file, commit or comment.

## How to work

1. Work in the working copy named in your task, on its branch. Run the check of your row first and see it false for
   the reason you expect. A site of untouched `next` is at `/root/.dharma/kanji/site-next`.
2. Build the smallest change that does the whole job for the learner. Read the neighbours first and write in their
   style. About 300 changed lines and 10 files at most, apart from pure moves.
3. A visible change needs a row in `C/whats-new.mjs` (read the head of that file and one row; `go`, `arrive` and `land`
   are pressed by a machine in two browser engines, so they must work from a first visit). Put your row where your task
   says.
4. When the row is true, write its paper row `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/held/<ID>.json` with the fields
   `row, surface, data, action, record, test`: where it is, on which data (file and edition), what the learner does,
   what that writes into the study record (say "nothing" when it is nothing), and which test holds it. That file pins
   the row in the required check.
5. Take a picture before and one after, at 390 by 844 with `deviceScaleFactor: 2`, for each thing a learner sees
   change, in English and, where words changed, in Japanese. Look at them yourself. Save them where your task says.
6. Prove it: `/home/user/kanji-state/docs/KANJI_STUDY_SUBSYSTEM/year-end-build/state/tools/local-loop.sh <your working
copy> --rows <your rows>` runs the build, the walls, lint, format, types, some 350 short unit test files, your rows
   and the learner walk (about ten minutes, and longer when others use the browser). It must be green before you hand
   back. While you build, `--quick` leaves out the types and the walk. The 28 heavy test files are left to GitHub: name
   in your report those that know what you changed (`pick-units.mjs <copy> heavy` in the same folder lists them). `prototypes/` is not formatted by prettier: keep the style of the file. Everything else is.
7. Other sessions use this machine. Every browser run of your own goes through the lock:
   `flock -w 3600 /tmp/claude-0/kanji-browser.lock <command>` (the local loop does it by itself). Never kill a process
   that you did not start. Do not run `npx playwright install`.
8. Commit on your branch in small, whole steps. Each commit says in plain words what changed for the learner, and ends
   with (no model's name anywhere):

       Whats-new: <row id>            or    Whats-new: none, <why nobody can see it>
       (blank line)
       Co-Authored-By: Claude <noreply@anthropic.com>
       Claude-Session: https://claude.ai/code/session_01K8cW4yWWe2fxfUAQG6eHVX

   The `Whats-new:` line is needed in every commit that touches `C/` outside `C/tools` and test files. Do not push, do
   not open a pull request, do not merge, never force anything.

## What to hand back

Write a report to the path in your task, in plain words: what the learner can do now that they could not do before; each
file you changed and why; the row before and after, with the `saw` lines; the summary of the local loop, copied; how the
bytes in `C/corridor.js` were paid for; anything that affects the study record (it should be "nothing"); what you
noticed and left alone; what you are not sure of. Claim only what you ran. If something is missing, say exactly what,
stop that part, and finish the rest. Your final message to the lead: the path of the report, green or not, the commit,
and the one or two things the lead must look at. Under 200 words.
