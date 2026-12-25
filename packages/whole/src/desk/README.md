# desk: the language desk

Checked Japanese is what slows the plan down, so the desk is a workshop of its own (plan, part 5).
A batch of lines goes through rules, then two independent checkers, then a person or nobody.
Planted faults in every batch say how many mistakes get through.

## Calls

- `SLIPS`: thirty known mistakes with the right answer beside each, from the app's public data.
- `deskRules(slips)`, `judge(rules, line)`: the first rule that speaks decides; names and old Japanese are _unsure_.
- `proveRules(rules, slips)`: runs the rules against every example; an empty list means they hold.
- `pair(first, second)`: two `Checker`s from two families, or an error. `standInChecker` stands in until step 0.3.
- `plant(batch, slips, every)`: puts known slips among the lines; which ones is kept beside the batch.
- `runBatch(planted, { rules, checkers, person?, date })`: every line ends as `in`, `mended` or `held`, with counts,
  the planted faults found and the share that got through, the signature, and each mended line as a new example.
- `orderOfWork(lines)`: tonight's lines, N2, the first 1,500 for beginners, everything else.
- `correct(card, correction)`: what `clearer`, `invalid` and `another` do to a card.

Without a person only what the rules and both checkers agree on goes in, marked _checked by machine_
(機械による確認); the rest is held back and counted. With a person, the person settles the rest, gets a sample
of the agreed lines to look at, and signs with name and date.

| Kind    | The question       | The date | The card                                         |
| ------- | ------------------ | -------- | ------------------------------------------------ |
| clearer | the same           | stays    | points to the new version                        |
| invalid | withdrawn, visibly | frozen   | unchanged; `frozen` says so                      |
| another | a new item         | fresh    | a new card with nothing on it; the old one stays |

**May import:** `../core/types` and its own files. Nothing of host, rooms, storage or screens. It has no clock,
makes no call outside and plays no sound: the date and the checkers are handed in.

**Wraps or replaces:** it mends through `docs/content/reading-overrides.json` (the reader's list) and
`prototypes/corridor/vendor/shared-study-engine/client/player/passage-reading-rules.mjs` (the study side's list),
and takes over the check in `prototypes/corridor/tools/check_suspect_readings.py`.
`prototypes/corridor/contracts/correction/ledger.mjs` stays: it corrects a learner's attempt, the desk our own text.

**What comes when.** 0.3: read every stored reading; the rest of the dozen rules; the dictionary question; two real
checkers behind `Checker` in the server; twenty planted faults among a hundred lines; mending through the two lists.
2: the storage carries `frozen` and refuses a date moved by a correction.
3: corrections of meanings through the same batch; editions with a fingerprint.
