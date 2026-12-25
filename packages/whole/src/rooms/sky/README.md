# rooms/sky

The sky as a room: a socket for the sky the app has, and the door the new one comes in through.
The sky draws itself. This folder only joins it to the host and writes nothing.

## Calls

- `createSkyRoom(reads: SkyReads)` gives a `Room`.
  - `door: SkyDoor` loads a sky into an element and returns its `SkyVolume` (`save`, `restore`, `fly`, `close`).
    Today's sky and the new one both come in here; the shell picks which.
  - `table: SkyTable` turns the sky's ids (`k:42`, `w:5`, `family:58`, `part:6`) into our keys and back.
  - `on()` is the switch. Off, the door is never called.
- `buildSkyTable(words)` builds that table and refuses a light named twice or one of the wrong kind.
- `seatRef(seat)` and `seatOf(ref)` carry the sky's saved view in `Return.seat`.
- `skyManifest`: what it replaces and its plate (aims, not measured yet).

## How it speaks the host's calls

- the sky's `onOpen(id)` becomes `host.open(target)`;
- `save()` goes into the return on `exit()`, and `enter(…, back)` calls `restore(seat)`;
- a return with a `focus` and no seat means another room sent a word in: `fly(id)`;
- switched off, or a sky that cannot finish loading: it says so and shows its words as buttons.

## May import

`../../core/types`, `../../host/types`, its own files. No other room, no storage, no package.

## What of the app it wraps

`prototypes/corridor/sky/mount.mjs` (today's sky; it stays until the new one has passed).
The ticket's `modules/sky-room.mjs` is this folder.

## Steps

- 0.3 (0.3-05): a real door over today's mount, until then the shell keeps the switch off and shows the words; the new sky's `createVolume` through the same door; the table checked
  when the site is built; the walk with the six questions; first line measured with the switch on and off.
- 1: the way back lands on the exact letter.
- Missing in the shared types: no kind of `Target` for a family, so a family goes to the sign at its head.
