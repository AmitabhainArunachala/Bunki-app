# The decisions that shape the frame

Each in four lines: what, why, what it costs, when to look again. The plan's own words stand in the master plan, part 5, and in the contracts.

## 1. Three rings, and an arrow only points inward

- **What:** core, host, rooms. A room imports the core and the host's words. No room imports another room. The core imports one file from elsewhere, the app's own fingerprint.
- **Why:** the sky, a game, a film and a talk can then live in one app without knowing each other.
- **Cost:** two rooms that want to share a piece must hand it to the host or the core first. That is slower than a direct import.
- **Look again:** when the same helper has been copied into three rooms.

## 2. Five calls and not one more

- **What:** a room gets `open`, `ask`, `play`, `note`, `leave` (`src/host/types.ts`, `Host`). `fiveAndNoMore` in `src/host/host.ts` names anything extra.
- **Why:** what a room cannot call, it cannot break: no dates, no storage, no keys.
- **Cost:** a room that needs a sixth thing waits for a change to the contract, and every room sees that change.
- **Look again:** when two rooms each bend one of the five to carry something it was not made for.

## 3. Rooms write nothing. The record is one line per event, added and never rewritten

- **What:** a room says what the learner met (`Met`). One writer turns it into a `Note` and says who, when, under which attempt and which try. Old notes are not changed.
- **Why:** nothing gets lost in an update, and everything derived can be thrown away and worked out again.
- **Cost:** the record grows for ever. Reading it needs care at 250,000 answers.
- **Look again:** when step 2's long invented history runs slow on an old phone.

## 4. Only the study engine's own question moves a date

- **What:** a look-up, a game, a talk and a film go into a list beside the engine. The engine never reads that list. A question counts only when it is the very object the engine handed out; its name alone moves nothing.
- **Why:** a room cannot move a date, not even by mistake.
- **Cost:** something learned in a game does not shorten a review until the engine itself has asked.
- **Look again:** in step 3, when the first words learned out loud meet their cards.

## 5. A place is exact letters in one edition

- **What:** `Place` holds the source, its fingerprint, a range and the letters at that range. A second 門 in the same line is another place.
- **Why:** the way back, the look-up and whoever answers all point at the same spot, and a changed text is noticed.
- **Cost:** every text needs a fingerprint, and a place in an edited text has to be found again or given up honestly.
- **Look again:** when texts from outside arrive in step 5, where the browser cuts the words itself.

## 6. One player, and it outlives the room

- **What:** `play` hands back a handle. The sound belongs to the host, not to the room that asked for it.
- **Why:** leaving a room must not cut a sentence off, and two rooms must never talk at once.
- **Cost:** a room cannot keep a private sound of its own, even where that would be simpler.
- **Look again:** in step 5, when a podcast runs under another room for an hour.

## 7. A piece moves house first and gets better afterwards

- **What:** two moves. First the piece leaves the big file unchanged, and old and new make the same calls for the same recorded touches. Then it is improved, in a change of its own.
- **Why:** a difference then has one cause. Even an old fault is copied first and mended second.
- **Cost:** every cut is paid for twice, and known faults live a little longer.
- **Look again:** if a cut cannot be made without changing behaviour. Then say so before cutting.

## 8. The new frame stands beside the running app. No rewrite in one go

- **What:** `packages/whole` is built next to `prototypes/corridor`. Rooms go over one by one. A clean repository comes only when nothing needs the big file.
- **Why:** every change can be compared with the app people use today.
- **Cost:** two of many things for months, and a switch to look after (see `SWITCH.md`).
- **Look again:** at each step's end: is the old piece gone, or are there now two for good?

## 9. Every room carries a manifest with a plate

- **What:** `RoomManifest`: an id, a name in English and Japanese, the step that finishes it, what of today's app it replaces, its plate (`firstLineKB`, `memoryMB`), what it needs.
- **Why:** the frame can list, weigh and switch rooms without reading their code.
- **Cost:** the plate is a promise before it is a measurement. The build measures the whole start; no room is weighed alone.
- **Look again:** when the build weighs a room for the first time. From then on a room over its plate stops the build.

## 10. The mind is outside, and it can be taken out

- **What:** thinker, ear, judge and voice are sockets. Whatever plugs in gives a move or a guess. Code checks it. Nothing it says is a grade.
- **Why:** every room must work without it, and one provider can be exchanged for another.
- **Cost:** every socket needs a plain stand-in that passes the same exam, and that is extra work for each.
- **Look again:** in step 4, when a spoken turn runs from end to end with a real ear.

## 11. A room acts through the host and reads through a socket of its own

- **What:** the five calls all act and none answers. What a room needs to read (the next card, today's three things, a word's entry) is a type of its own, `reads`, handed in when the room is made. `src/shell/rooms.ts` is the only file that fills it.
- **Why:** the host stays at five calls, and what a room can see stands written in one place per room.
- **Cost:** a room that reads is one type and one filling more than a line in the list.
- **Look again:** in step 2. **Open today:** Me's `reads` holds two acts, `choose` and `exportAll`. Either they become a call of the host, or they stay with the one room that shows the learner's own record.

## 12. What lies behind the host is wired without a screen

- **What:** `src/parts` wires the record, the study engine, the words, the standing and the mind for one learner. It may name no element and no room. `src/shell` is the screen round it.
- **Why:** a second shell, such as the plug for a browser, takes the same wiring, and the ring check can see the logic.
- **Cost:** one ring more, and a call that needs both goes through two files.
- **Look again:** in step 5, when the plug is the second shell.
