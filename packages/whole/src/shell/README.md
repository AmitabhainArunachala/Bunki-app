# shell

The screen round the rooms: the bar, the stage, the one question beside it, and the line that says whether the last note is saved. It gives every room the same `Host` and fills what each room reads. What lies behind the host is wired in `../parts`, which knows no screen. Nobody imports the shell.

## Calls

- `startApp({ document, ports?, engine?, address?, onAddress? }) → { shell, parts, rooms, visit }`: the whole app for one invented learner. The front door of the package holds this and what a page needs for it, nothing more; `boot.ts` is that page's script and takes nothing else.
- `createRoomList(parts)` in `rooms.ts`: every room in one list, and the one place where a room's own `reads` is filled. **A new room is one more line there**, and its texts.
- `startShell({ document, parts, rooms, behind?, open?, start?, onAddress? }) → Shell`: `here`, `saved`, `playing`, `go`, `back`, `move`, `settled`. The rooms handed in may be any: the tests hand in a small one.

## The files behind it

`app.ts` the start · `boot.ts` the page's script · `shell.ts` the stage and the bar · `asker.ts` one question at a time, taken away when the learner goes on · `word-room.ts` the one room of all word pages · `way.ts` keys and addresses.

## The way

Phone and mouse: the bar at the foot and _Back · 戻る_. Keyboard: Alt and a number for the first nine rooms, Escape back a layer; a field keeps its own keys. A sound needs a touch or a key first, goes on over a change of room, and there is one.

## May import

Every front door in `src`. Nobody imports it back; `test/checks/rings.ts` holds that.

## Build, look, offline

`node packages/whole/scripts/build-whole-app.mjs [--out <folder>]` writes one folder. It stops, and writes nothing, when the first line needs more than 160 KB packed; the study engine is a file of its own, `engine.js`, that no first line waits for. `look.css` is the first `:root` block of `prototypes/corridor/corridor.css`; a token in `web/shell.css` that isn't there stops the build. `web/sw.js` keeps the folder on the device.

## Wraps or replaces

When the rooms stand: the start-up and the navigation in `prototypes/corridor/corridor.js`. Behind `Ports.speakers` comes the player that exists, `prototypes/corridor/modules/voice-layer.mjs`.

## Steps

- 0.2: the plate measured on a phone. 0.3: the sky's own door; a room's code comes when it is entered
- 1: `open()` lays the entry over the room. 2: look-ups and answers in the study engine's own list; "waiting" turns to "saved"
- 4: `ask()` goes to the one part that asks. 5: the box of catches and the server's client stand behind the host
