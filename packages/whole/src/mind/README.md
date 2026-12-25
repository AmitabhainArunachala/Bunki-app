# mind

The mind outside: a thinker, an ear, a judge and a voice, behind seven faces. It stands beside the
rings, behind interfaces. Nothing it says is a grade, and every room works without it, only more
quietly. Plan: part 5, "The mind"; contracts sections 13, 19, 20, 21.

## Calls

- `createMind(providers?, { clock?, now?, face? })` gives a `MindPart`: `answer(told, show)`, `mayOffer(state)`,
  `who(told)`, `swap(part, provider)`, `switch({ faces, voices })`, and `begin(card, now)`, the shared
  socket `Mind` for a turn of a talk (`turn.ts`). There is one mind; a talk has none of its own.
- `answer` runs three waves, limits in `WAVE_MS`: `own` (the plain rule, 333 ms), `quick` (2 s),
  `deep` (10 s). A wave that is late, overtaken, failed or empty after the wall goes to `missed`.
- `plainRule`: a `Thinker` with no model. It reads the card and the place and writes gaps.
- `writeCard(from)`: the `LearnerCard` by code, ten hot, five pairs, three avoided, ten due. Every
  line names its last note (`restsOn`); `fitsItsPage` holds it to about 1,500 tokens.
- `checkLine(line, fill)`: the wall for one line. No number outside a gap `{name:key}`, every gap
  filled from the record (`fillFromCard`), a guess marked in both languages; else it isn't shown.
- `mayOffer(state, now)`: the five conditions for speaking up, and which of them fail.
- `FACES`, `whoAnswers`: four faces speak, three write; one switch for faces, voices or both.
- Stand-ins without network or sound: `standInThinker`, `brokenThinker`, `standInEar`,
  `standInJudge`, `standInVoice`; `handClock` for tests.

## May import

The core, and `../host/types` as types. Not the record's storage, no room, not `shell`. `./doors` is
another part: a door here is a `DoorCall`, a name and an input, and code decides over there.

## Wraps or replaces

Today's app has no mind, so nothing is replaced. `Judge` will wrap `packages/assessment`; `Voice`
will wrap the agreed voices where today's app makes them (path not looked up yet).

## Steps

Step 3: the card from the record itself; `Now` from the way back; a real provider behind `Thinker`,
through the server; one exam for rule and providers. Step 5: ear, judge, voice in a spoken turn.
