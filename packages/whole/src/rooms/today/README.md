# rooms/today

Today: three things to do, never a list, nothing red.
Each is one door. A press opens it through the host. What is left over is neither shown nor counted.

## Calls

- `createTodayRoom(reads: TodayReads)` gives a `Room`.
  - `reads.offers()` gives what could be done today, best first (the shell: what was looked up last).
  - `enter` draws a heading and at most three buttons, each in Japanese and English.
  - a press calls `host.open(offer.what)`; `exit()` returns the pressed offer as `focus`.
- `threeOf(offers)`: the first three, each once. `THREE` is the number.
- `Offer` is `{ id, what, line }`. It has no number and no urgency, so the screen can show neither.
- `todayManifest`: what it replaces and its plate (aims, not measured yet).

## The laws it keeps

- Three, never a list: no list element is made, and nothing says how many more there are.
- Nothing red: the room sets no colour and no class; a count or a colour that comes along with an offer
  is dropped.
- With nothing waiting, or when today cannot be worked out, it says so calmly and invents no door.

## May import

`../../core/types`, `../../host/types`, its own files. No other room, no record, no engine.

## What of the app it replaces

`prototypes/corridor/modules/drift.mjs`, the older first screen that lies under today's sky.
That is the nearest thing the app has; whether Today takes its place or stands beside it is open.

## Steps

- 3: the three things are worked out from the record (what is due, a line caught, a place left); tomorrow
  at least one differs; the painted page is checked for the red that belongs to the word in the hand.
- Missing in the shared types: nothing names an offer, so `Offer` is declared here.
