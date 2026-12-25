# study

The one door to the shared study engine. Nothing else in `packages/whole` names the engine's files.

`createStudy({ engine, seat })` gives a `Study`. Out of it come only `Card`, `Due` and `Decision`
and `StudyDay` (from `../core/types`), and one small answer of its own, `Allowance`.

| Call                | What it does                                                                          |
| ------------------- | ------------------------------------------------------------------------------------- |
| `next(at)`          | the card to ask now: what's due first, then a new one while the day's allowance lasts |
| `answer(answer)`    | one answer to the card `next` handed out, and its `Decision`; any other: not offered  |
| `undo(note, at)`    | takes the last answer on a card back                                                  |
| `day(at)`           | the study day, which turns at four in the learner's zone                              |
| `allowance(at)`     | new cards for that day: allowed, used, left                                           |
| `deliver(answers)`  | answers from other devices, as they arrive: a `Decision` each, a refused one too      |
| `card(key)`         | one card as it stands                                                                 |
| `sharedEngine(at?)` | opens the engine through its front door, once; `at` is its file in a built folder     |

The seat says what would come of an answer and writes only when the door says so. The door asks the core's
`mayMoveDate` first (contracts, section 6), so a refused date never moves: a `StudyRefusal`, with nothing written.

**May import:** the core and its own folder. No host, no room, no screen, no storage.

**Wraps or replaces:**

- `prototypes/corridor/vendor/shared-study-engine/client/engine.mjs`: the engine. `engine.ts` holds
  the only path to it and takes `dayBounds`, `studyDayAllowance` and `ENGINE_METADATA`.
- `prototypes/corridor/study-engine-adapter.mjs`: today's wiring of the engine into the app. The
  seat replaces it in step 2.
- `prototypes/corridor/modules/study-day.mjs`: the day at four by the browser's clock. `day()`
  replaces it and reads the learner's zone.

**Stands in:** `standInSeat()` in `stand-in.ts`: fixed steps, no formula, arrival order. Never ships.

**What comes when:**

- Step 2: the seat becomes the engine's replica backend over the record; early answers; imports.
- Step 3: setting aside, _I know this_, withdrawn questions, new rules, corrections of three kinds.
- Section 7, two devices: the case of 24 December is an `it.fails` in `test/study`, red until the
  rule is right.
