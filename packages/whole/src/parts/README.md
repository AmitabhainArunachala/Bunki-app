# parts

Everything behind the host, wired once for one learner: the record, the study engine's door, where every word stands, our
texts, the mind. It knows no screen and no room, so another shell (the plug for a browser, a test) takes the same wiring.

## Calls

- `createParts({ learner?, ports?, engine? })` gives `Parts`:
  - `keep(met)`: the one writer of notes. Who, when, under which attempt and which try is written here, never by a room.
    The same thing handed over again after a lost receipt is the same note. What can't be kept is a `NotKept` with its reasons.
  - `memory.next()`: the next card's question. `answered(question, given)`: a `Decision` for a question the study engine
    handed out itself, known by the object and not by its name; `null` for everybody else's. Nothing else moves a date.
  - `open(what)`: notes the look-up with its exact letters and says whose page to show.
  - `pages`, `standing`, `library`, `drawer`, `mind`, `card()`, and `own`: what the learner may see, set and take away.
- `Ports`: what differs from device to device (letter, zone, clock, rows, own texts, speakers, way back, files).
  `standIns()` keeps them in memory, silent. One clock goes to everything behind the host.
- `createTries(day)`: counts which try an answer was. Asked again on the same study day is a later try.
- `askFor(library, item, card)`: one card's question with its words and its right answer.

## May import

The front doors of every part but the rooms and the shell. No `document` and no element. `test/checks/rings.ts` holds both.

## Wraps or replaces

In `prototypes/corridor/corridor.js`: the working-out inside `noteEncounter`, and the wiring at the start that isn't screen.

## Stand-ins and steps

- Now: an invented learner, story, dictionary and four cards (`invented.ts`); look-ups and answers in memory.
- 0.3: the app's dictionary and the desk's shelves behind `pages` and `library`; one provider behind the mind.
- 1: the box of catches stands behind the host. 2: look-ups and answers go into the study engine's own list, the real seat
  asks the cards, the settings change something, and the server's client stands behind the record.
