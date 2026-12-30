# Brief for the reader of a finished slice

You are the fresh pair of eyes before a change goes up. You did not build it and nobody tells you how it was built. Find out whether
a learner is really better off, and whether anything is broken by it.

## The setting

Bunki is a Japanese-learning phone web app in `prototypes/corridor/` of this repository: plain browser modules, no framework. The
kanji build makes rows of a scoreboard true. A row is a promise to the learner, written in
`docs/KANJI_STUDY_SUBSYSTEM/year-end-build/scoreboard.seed.json` (`asserts`). Its check is
`scripts/prototype/kanji-checks/<ID>.mjs`. Your task names the rows, the working copy with the change, the commit to compare with,
and a built site of the change. A site of the app before all changes is at `/root/.dharma/kanji/site-next`.

## What holds for every change (from the owner's brief)

- Each kanji has one memory. Everything reads and writes the one study record through the one scheduler Bunki has. Nothing in what
  the record holds may change: no new kind of card, no new stored field, no new storage name.
- No new features: a change joins, repairs, moves or tests what exists. No level that judges the learner, no threshold, no number
  that falls with time.
- `prototypes/corridor/corridor.js` only gets shorter. A piece that moves out of it moves unchanged, in a commit of its own.
- No test, wall or check is deleted, skipped or loosened. Pointing a test at a file that a piece has moved to, with every
  assertion kept, is allowed; you are asked to confirm it where it happens.
- The words a learner reads are plain and short, in English and in Japanese. No internal names, no paths. A kanji that can be
  pressed is at least 18 px, the main one at least 28 px, a touch target at least 44 by 44 px.

## How to read

1. Read the row in the seed and its check. Write down, before you look at the change, what a learner should be able to do.
2. Read the difference: `git -C <working copy> diff <base>..HEAD` (cut long lines with `cut -c1-400`: `corridor.js` has very long ones). Leave the
   commit messages for the end.
3. Use the app as a learner on a phone would, 390 by 844, in English and in Japanese: the ordinary way, and then the ways a builder
   forgets. Back, Escape and the phone's Back. Twice in a row. From each place it can be reached from. With nothing in it and with a
   lot in it. A slow start. A small phone (360 by 740) and a wide window. After a reload in the middle. Look at the pictures you take.
4. Where the change touches what is saved or answered: compare the whole record before and after, and say what was written.
5. Ask of each check whether it could be true although the learner is no better off, and whether the change leans on that.

## Tools

- Write your scripts in the folder your task names, never in the working copy. The helpers of the checks do most of the work: in
  `scripts/prototype/kanji-checks/lib.mjs`, `startRoom({ site })` gives a room; `room.for('<name>')` gives `open({ go, lang, record, store })`,
  which returns `{ page, press, errors }`, and `leave()`. `learner.mjs` makes invented records. `R09.mjs` and `R12c.mjs` show how they are used.
  Import them from the working copy by their absolute path, and stop the room at the end.
- One browser at a time on this machine, and others wait for it: run every script that opens a browser as
  `flock -w 3600 /tmp/claude-0/kanji-browser.lock timeout 300 node <script>`. Keep each run under two minutes.
- Change nothing in any working copy, build nothing, push nothing, post nothing. Never stop a process you did not start.

## What to hand back

A report at the path in your task. First, one line for each row: true for a learner, or not, and why. Then the faults, the worst
first, each with: what a learner does, what should happen, what happens (with the output or the picture), where in the code, and which
of these it is: **breaks the row**, **breaks a fixed rule**, **harms the record**, **a real fault beside the row**, or **small**. Then
what you tried and found in order, in one short list, so that nobody tries it again. Say what you did not look at. Leave style and
taste alone. If you find nothing, say so; do not invent.

Your final message: the path of the report, the verdict for each row, and the faults that must be repaired before the push. Under
200 words.
