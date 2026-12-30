# The year-end kanji build

These are the papers of one run: the kanji build from 30 to 31 December 2026. Its aim is the first part of a longer
road, at the end of which kanji is one module with two doors, one inside Bunki and one that stands alone.

| File                   | What it is                                                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BRIEF.md`             | The owner's brief for the run: what is wanted, what is fixed, how progress is counted, who may do what, and the clock.                                                                    |
| `scoreboard.seed.json` | The hill: 66 true/false checks on 13 rungs, in the order of the climb. 55 are open in this run; the others wait for the owner's word or for January.                                      |
| `baseline.json`        | What the 55 open rows said on 30 December, before the first change: the score the climb starts from, with what each check saw.                                                            |
| `held/`                | One paper row for each row that has become true: where the learner meets it, the data behind it, what the learner does, what that does to the study record, and the test that holds it.   |
| `GROUND.md`            | What the repository's own rules and checks require of this work, the walls the plan runs into, how the files divide between builders, the local loop, and what one round of checks costs. |
| `WALK.md`              | What a careful walk through the kanji parts found before the build began: the faults B1 to B18 that the seed names in `walk_fault`, and the row that answers each.                        |

The brief is written in the owner's voice. The coordinating session drafted it on 30 December for the owner to send.
It carries the owner's word only where the owner has sent it, or has confirmed it in the conversation of the session
that works from it.

The seed and the ground were written by research agents and have not been checked by a person. Where the code says
otherwise, the code is right, and the paper should be corrected in a change of its own.

## The scoreboard

One command says for every open row whether it is true, on a build of this checkout, at 390 by 844:

    node scripts/prototype/kanji-scoreboard.mjs                 # all 55 rows, four to seven minutes
    node scripts/prototype/kanji-scoreboard.mjs --only D01,V01  # some of them
    node scripts/prototype/kanji-scoreboard.mjs --help          # the other switches

It measures and holds nobody up: it ends well while rows are false. A row is `true`, `false`, or `broken` when its check
could not come to an answer; broken is never counted as true.

- Each check is one file, `scripts/prototype/kanji-checks/<ID>.mjs`. Its first lines say what the learner has when the
  row is true, what a change must give the check, and how the row could be true for nothing.
- A check is written before the change that makes it true, by somebody else than its builder, and that change does not
  edit it. A check that turns out to be wrong is repaired in a change of its own that says what was wrong.
- The change that makes a row true adds the paper row `held/<ID>.json`. From then on `tools/kanji-rungs-1.test.mjs` to
  `-3` run the check inside the required check, `next / core`, and a change that takes the row away again is red there.
- The same three files refuse a change that takes a paper row away, and a change that wins a row and edits a check at once.
  Both are read against `next`, so they need the whole history of the repository.
- No test sees a check that one change weakens and the next change then passes. Whoever lands a change holds that by reading:
  `node scripts/prototype/kanji-checks/G04.mjs <number>` names each file of the scoreboard that the change edits and, for
  each row it wins, the change that edited that row's check last.
- Work outside kanji can meet one held row today, E04, which asks only what a kanji file does itself. Another room may ask
  the one scheduler and join the lists of `tools/srs-one-engine.test.mjs`, also with a file that the Wall shares.
- Some checks compare the code with how it stood on 30 December, to prove that a move or a repair left everything else
  alone. They ask that only of the change that wins the row. Once its paper row is on `next`, later work may change that
  code freely; what the row promises is still asked.
- Four rows cannot be held in that way. G01, G03 and G04 ask GitHub what has landed, and P02 reads the results of all the
  others. They are measured with the command above.
- Whoever changes a kanji screen on purpose and finds a row red has two honest ways: keep what the row promises, or change
  the check in a change of its own that says why the promise was wrong.

The run keeps its state (the score, what is at the gate, the log of rounds, the questions for the owner) on the branch
`claude/kanji-state`, which has no pull request.

The kanji papers that hold for every run are one folder up, in `docs/KANJI_STUDY_SUBSYSTEM/README.md`.
