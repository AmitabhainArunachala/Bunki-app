# doors

The one list of what the mind can open, and the wall every proposal has to pass. The same list in every
room. Fingers, the search field, the test walk, the mind, a browser's helper and other AIs all go through
`createDoors().call`. Contracts: section 13 (the list, pages on the spot) and section 21 (the wall).

## Calls

- `DOORS`, `door(name)`: 27 doors, each with `says` (English and Japanese), `takes`, `gives`, `effect`,
  `asks`, `undo`, `where` and a `sample`. `NEVER`: a grade, a date, deleting the record, sending out,
  buying. They are not on the list and are refused for everybody.
- `createDoors({ hands, knows, otherAIsOpen })` gives `call(name, input, { caller, idea, from })`,
  `propose(proposal, wall, from)`, `press(button)`, `undo()`. Looks and opens are done at once. `drill`,
  `make_page`, `write_line`, `mend`, `set`, `keep` are done when it was your idea, a button when it was the
  mind's; `set` and `keep` have a one-touch `undo()`. `add_card`, `set_aside`, `study_next`, `remember`,
  `forget`, `report` are always a button, and `press` does it once. Other AIs and the browser's helper are
  refused until the learner opens their door, then they only look.
- `createWall(ground)`, `ask(proposal, ground)`: is the door on the list, do the quoted letters stand in what
  the learner said, does the entry exist, does the reading agree. What is struck is counted and gives `null`.
- `checkPage(blocks, knows)`: ten blocks (`word`, `lines`, `strokes`, `parts`, `clip`, `drill`, `text`,
  `compare`, `family`, `sound`). Unknown ids, kinds and keys are refused; text is letters only.
- `searchDoors(query)`, `walkAll(doors, from)`, `asTools()`: the search field, the test walk and the
  mind's guide, all read from `DOORS`. `standInHands(log)` until the shell wires the real hands.

## May import

The core only. No host, no room, no storage, no screen. The shell hands in `hands` (to the host), `knows`
(to words) and the ground (to the record); it doesn't yet.

## What it wraps or replaces

Nothing in today's app holds such a list. `prototypes/corridor/contracts/return/door-registry.mjs` is a
different thing (the ways out of a surface) and stays. The quotation check answers `prototypes/corridor/speak.js`
and `modules/voice.mjs`, where a word the learner never wrote can reach their list of misses.

## Steps

- Step 1: the wall in front of the one model call that reads a page. Step 4: the search field, the browser walk.
- Step 5: real hands through the host; the three card doors write notes, never a date; the ground from the
  record and from checked entries; struck counts to the desk. Step 6: adapters for other AIs and the helper.
