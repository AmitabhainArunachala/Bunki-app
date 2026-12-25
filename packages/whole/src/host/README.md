# host and player

The host is the one thing a room is given. It has five calls and not one more: `open`, `ask`, `play`, `note`, `leave`
(`types.ts`). Round it stand the rooms with their life, one way back, and one player (`../player`).

## Calls

- `createHost(seams)` gives `{ host, go, back, home, settled, asking }`. Rooms get `host`; the rest is the shell's.
  `host.ask` takes one question at a time (a second is refused with `QuestionOpen`). `host.leave(record)` lets the
  room go and puts the learner back where they came from. `go(room)` puts where you stood on the way back, `back()`
  takes it off, `home()` empties it on purpose. A room that throws on the way in is a `RoomError`, and the learner
  stands in the room before. With `first` the way back ends in that room. `fiveAndNoMore(host)` names what is amiss.
- `createRooms()`: `add`, `ids`, `life` (`out`, `entering`, `in`, `failed`), `current`, `enter`, `leave`, `trouble`.
  A room needs its name in English and in Japanese, and speaks only for itself.
- `createWayBack(keep?)`: `push`, `pop`, `depth`, `empty`. With a `Keep` the stack is on the device, whole.
  A record the core's `checkReturn` refuses isn't put on it; the way then leads to that room's door. `sameSpot(a, b)`
  says whether two of them end on the same letters, scroll, second and draft.
- `types.ts`: what a room and the host say to each other. A room hands over a `Met`: no try, no date, no number of a note.
  `MakeRoom<Reads>` is the second seam: what a room reads. `talk.ts`: the sockets of a spoken turn, for the talk and the mind.
- `createPlayer({ speakers, clock?, pressFor? })`: `press`, `play`, `at`, `playing`, `pause`, `resume`. Sound only
  after a press, one press one sound, one sound at a time. It knows no room, so it goes on when one closes; the host
  writes its second into the record. `VOICES` are four; `Speaker` and `Run` are the seam; `silentSpeakers()` stand in.

## May import

The core and each other. No storage: the way back writes through `Keep`, notes go through `seams.write`, sound through a
`Speaker`.

## What of today's app it wraps or replaces

- `prototypes/corridor/contracts/return/return.mjs` and `door-registry.mjs`: step 1 makes them read and write `return.ts`.
- `prototypes/corridor/corridor.js`: `keepNavigationReturn` and `returnFromNavigation` (the rooms), `enterWord` and
  `recede` (the page over the text). Both stacks become this one.
- `prototypes/corridor/modules/nihongo-speech/audio/speech-player.mjs` and `modules/voice-layer.mjs`: kept, behind `Speaker`.

## Steps

- 0.3: the sky as a room with its seat (0.3-05); every speaker through the one player (0.3-09); rooms loaded at the door.
- 1: the page over the text writes its record; old records are understood; half-finished answers travel; the phone's
  own gesture; the pause button in every room (1-03). The open pieces stand as `it.todo` in `test/host`.
