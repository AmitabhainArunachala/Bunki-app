# Independent learning loop exam

Intentionally red on 3ff678bb0. Land this with a reviewed repair. The three ordinary review days are a specified decision. The simulated effect is a prediction under explicit assumptions, with no claim about real learners.

Run `node tools/loop-exam/run.mjs` from the repository root. The test list is in plan.json. The runner executes both sections even when the first fails. The workflow is limited to the exam and loop code. The scripts use only Node and the checked-out public app. Nothing is written to a record or scheduler.

## Decision fixed before the first run

Every combination of profile, dependence, control and horizon must pass separately. No averaging away a weak group. There are 128 independent learner IDs per profile, three paired histories per ID. Both controls and the loop have identical elapsed practice time within each history. Count first unaided successes in previously unseen sentences per minute of cumulative study, and also as a percentage of the shared test set. Report loop minus control. Report a learner's mean paired rate difference and its standard error over histories. Form percentile 95% intervals from 5,000 resamples of learner IDs, keeping the matched histories together. These intervals describe the simulation, not uncertainty about the world model.

- When component dependence is full, require a mean advantage of at least two percentage points and lower bounds above zero for both accuracy and correct answers per minute, against **each** control.
- With zero or half dependence, the lower bound of the accuracy difference must exceed minus two percentage points at the same time budget. The margin is one additional error in fifty. The half-dependent case also has to meet the no-loss rule.
- All exact record cases must pass. Missing data, an unequal time budget or a reused test sentence invalidates the run.

## Assumptions and controls

Each attended day has up to three ordinary free-recall reviews and two twelve-second repair slots, including feedback. The common expanding review intervals are 1, 3, 7, 14 and 28 days, independent of the policy. The comparison holds opportunities fixed, without changing the production scheduler. Missed days defer the queue. One bad day can make another more likely. Four-way choices permit lucky guesses. Unassisted sentence probes have no guessing credit and do not teach. Memory decays with a separate half-life per skill. Whole practice strengthens the word and weakly exercises its components. A component is shared by all words that use it. No production belief or estimate of dependence decides whether the simulated learner knows an answer.

The whole-word policy goes straight to a missed card, uses the same available teaching methods and method picker, then favours spaced unaided retrieval. The random policy substitutes a uniformly sampled teachable cause, including the whole. Both use the same repair queue. A quiet loop spends its remaining time on whole-word practice. A named draw is shared for attendance, slip bursts, initial knowledge, retrieval, guesses and test conditions across policies. Conditional on the same practice history the draws do not depend on the policy.

The public example desk is used with the bundled bank only. We apply the lesson host's exact token and length filters and three-place cap. Reserve two distinct sentences per scored word before giving the algorithm its remaining places. Words with fewer than two sentences may be practised but cannot supply two novel probes. A fixed panel of common compounds gives overlapping skills. This is not a sample of the entire dictionary. The model represents a novel context by its identity and a retrieval draw, not an estimate of its linguistic difficulty.

The default is a reproducible development panel. The final master seed is held outside version control. Only its SHA-256 commitment is present. After the candidate is frozen, supply the original bytes through LOOP_EXAM_SEED_FILE. The program verifies the digest before deriving independent paired streams. Do not tune on the final panel.
