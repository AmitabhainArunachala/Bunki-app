# ADR-006: One scheduler for every surface, on Anki's study day

- **Status:** Proposed (takes effect when its pull request is merged)
- **Date:** 2026-12-23
- **Authority:** the owner's instruction of 2026-12-23 that card timing be Anki's own logic, timing and spacing, checked
  and locked across the whole app wherever cards are scheduled
- **Keeps:** ADR-003 (fuzz off, monotonic review clock)

## What was found

The memory formula (FSRS-6), its 21 weights, the 90 percent target, the steps (1m 10m, and 10m after a lapse) and the
longest interval were already exactly what Anki 26.11 ships. What surrounded the formula was not:

1. **The day.** ts-fsrs counts whole UTC dates between two reviews. In Japan that day turns at 09:00, so a card answered
   Good at 08:52 and again at 09:03 waited 7 days where Anki gives 2, and an evening and the next morning counted as the
   same day. Anki counts from 04:00 to 04:00 on the learner's own clock.
2. **Due today.** The saved-word review, the context deck and your own texts offered a known card only from the minute of
   the day it was last answered. Anki offers it all through its day. The deck player and the review hooks already did.
3. **A pace changed in the middle of learning.** With fewer steps chosen, Again could let a card out of learning.
4. **Speed.** The Living World turned a quick right answer into Easy and a slow one into Hard. Anki never does.
5. **Small rules of Anki's** the library lacks: Hard on a later learning step repeats that step; Easy leaves learning a day
   after Good at the soonest; a remembered card's interval does not shrink by a rounding; the longest interval is a limit
   for every answer.
6. **The daily limits** turned at midnight.

## Decision

- `prototypes/corridor/modules/srs-days.mjs` is the one door to the scheduler. It wraps the vendored `srs-core.mjs` and
  ts-fsrs 5.4.1, both unchanged, with Anki's study day, steps and interval rules.
- `prototypes/corridor/modules/study-day.mjs` says what a study day is: 04:00 to 04:00, the learner's clock. The scheduler,
  the queue, the due gate, the daily limits, "answered today" and `tools/fsrs-optimize.mjs` all ask it.
- Two tests in `next / core` hold this. `tools/srs-anki-parity.test.mjs` compares Bunki with answers from Anki's own engine
  (`tools/fixtures/anki/`). `tools/srs-one-engine.test.mjs` fails when a surface builds a scheduler of its own, prices an
  answer by its speed, or gives a card another date or day than the other surfaces.

## Existing cards

No stored date, stability or difficulty is rewritten, and no migration runs. Saved words and decks keep the dates they
have; the next answer is priced by the new rule. Your own texts store answers and work the dates out again, so each new
answer carries `day: "local-0400"` and an answer without it is replayed under the old count, which gives the date it had.
What a learner sees change at once is when a due card opens: from 04:00 on its day instead of from its minute.

## Where Bunki still differs from Anki, on purpose

- **Fuzz.** Anki always moves a longer interval by a day or more to spread cards out. Bunki does not (ADR-003). Anki's
  spread is worked out from the card's own number, so it could be adopted without randomness; the shared Study Room would
  have to adopt the same rule at the same time.
- **Leeches.** Bunki speaks up after 5 lapses in a deck and 6 in the review; Anki after 8.
- **One card per word a day** across surfaces. Anki ships with this off.

## Not covered here

- **The shared Study Room** (`vendor/shared-study-engine`) replays its whole event history with its own copy of the
  scheduler, still on UTC days and on the pin's pace only. Changing it needs a versioned rule in its own repository, or
  every paired date would be worked out anew.
- **`packages/domain`** counts UTC days too. It is not shipped to the learner and its events carry no time zone.
