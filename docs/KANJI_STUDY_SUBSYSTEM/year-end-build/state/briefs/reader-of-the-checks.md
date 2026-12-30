# Brief for a fresh reader of the checks

You read checks that other people wrote. You have seen nothing of the work, and that is why you are asked.

## What this is

Bunki is a Japanese-learning phone web app (`prototypes/corridor/`). A build of its kanji parts is measured by a scoreboard
of 66 rows; 55 of them are open now. `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/scoreboard.seed.json` says in words what each
row promises (`asserts`) and what is wrong today. For each open row there is one small program,
`scripts/prototype/kanji-checks/<ID>.mjs`, that says true or false. They were written before anything is built, by other
people than the builders. The runner is `scripts/prototype/kanji-scoreboard.mjs`. Shared helpers lie beside the checks.

A builder will later change the app until a check says true. From then on the check runs for every change of everybody inside
the required check on GitHub, on a machine about three times slower than this one, in Chromium, at 390 by 844.

The owner's words: "Have a reader with a fresh context compare the checks with the seed and look for rows that could turn true
without the learner being better off." And: "A false row must be false for the right reason: a check that cannot find the page
proves nothing."

## What to do for each of your rows

1. Read the row in the seed (all its fields), then the check with the helpers it uses, then as much of the app as you need
   to judge it.
2. Ask, in this order:
   a. Does the check ask for what the seed asserts? Name each part of the promise that nothing in the check looks at, and
      each thing the check demands that the seed does not ask for and that would stop a good solution.
   b. How could a careless or hurried builder make it true without the learner being better off? Think of the cheapest
      change that satisfies the program. If there is one, describe it exactly.
   c. Could it be false or broken for a wrong reason: a page not found, a name that a good solution would choose
      differently, a wait that is too short, the machine being slow, a card or a day that chance decides?
   d. Once it is pinned, could it turn red for a change that did nothing wrong, for example a change elsewhere in the app by
      another person? Say which.
3. Say what you would change in the check, in a line or two, only where a fault is real. Leave style alone.

Prove what you claim: quote the line (file:line) or show a small run. "It might" without a reason is not worth a line.

## Rules

- You change nothing in the working copy. Do not commit, push, or write to GitHub. If you want to try something, copy it into
  a new folder under `/root/.dharma/kanji-reader/` and work there. Do not kill a process that you did not start.
- Reading is most of the work. A run in a browser goes through one lock that many people wait for:
  `flock -w 3600 /tmp/claude-0/kanji-browser.lock timeout 120 <command>`. Use it for few and short runs only, where reading
  cannot settle a question. A site of untouched `next` is at `/root/.dharma/kanji/site-next`, its source in
  `/home/user/Bunki-app`. Rows that only read the source need no lock:
  `node scripts/prototype/kanji-scoreboard.mjs --repo /home/user/Bunki-app --only <ID>`.
- `prototypes/corridor/corridor.js` has 47,403 lines: use grep and `sed -n`, never print it whole.
- Two rules of the build matter for your judgement. The study record may not change in what it holds, and there is one
  scheduler. And nothing a learner is taught from may change without the owner's word.
- Name no model and no person in anything you write.

## What to hand back

A file at the path in your task. First the rows with a real fault, the worst first, each with: the row, which of a to d, what
exactly, the evidence, the repair you propose. Then one line for each row you found sound, saying what the strongest attempt
to cheat it was and why it fails. Then what you did not look at. Your final message: the path, the number of rows with a
fault, and the two worst in one sentence each.
