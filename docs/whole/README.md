# The whole app's frame, on one page

`packages/whole` is the new frame. It stands beside the running app in `prototypes/corridor`. At this commit no page of the app loads it.

## Three rings

- **The core** is the record, the identities and the study engine. It knows nothing about screens.
- **The host** lies around it: look-up, player, capture, the way back.
- **The rooms** are outside. They draw, react and ask. They write nothing.

An arrow only points inward. No room imports another. Outside its own folder a room may import the core and the host's words (`src/host/types.ts`), nothing else. It has two seams: the host's five calls, by which it acts, and one socket of its own, from which it reads. `test/checks` holds all of it.

## Five bones

The record. The word and its place. The language desk. One part that asks. The mind outside.

## One picture

```text
 the desk ─► words · readings · lines · sounds      the outside ─► THE BOX
                          │ read
                          ▼
 sky · study · reader · talk · stream · tea · games · me        ROOMS
                          │ open · ask · play · note · leave
                          ▼
 one question at a time · one player · one way back             THE HOST
                          │ one command
                          ▼
 the record on this device, one line per event                  THE CORE
        │ worked out from it              │ carried later
        ▼                                 ▼
 dates (study engine only) · standing     the learner's own store on the server

 THE MIND, outside: thinker · ear · judge · voice. It proposes. Code checks. Nothing it says is a grade.
```

## Where each folder lies

All under `packages/whole/src`.

| Folder     | Ring              | What it holds                                                                                  |
| ---------- | ----------------- | ---------------------------------------------------------------------------------------------- |
| `core`     | core              | the shared words (`types.ts`), keys, letters, the exact place, fingerprint, checks             |
| `record`   | core              | the list of notes and its checks                                                               |
| `study`    | core              | the door to the study engine                                                                   |
| `words`    | core              | a word's number and target, and what a look-up says                                            |
| `standing` | core              | where every word stands, worked out from the record                                            |
| `host`     | host              | the five calls, the list of rooms, the way back                                                |
| `player`   | host              | the one player                                                                                 |
| `rooms/*`  | rooms             | one folder per room                                                                            |
| `parts`    | behind the host   | everything behind the host, wired once for one learner; no screen, no room                     |
| `shell`    | outside the rings | the screen round the rooms; fills what each room reads; the only part that touches the browser |
| `mind`     | outside           | the card, the doors, when it may speak up                                                      |
| `desk`     | outside           | the language desk: the facts every room reads, each held once                                  |
| `outside`  | outside           | what comes in from elsewhere, and the box that keeps it                                        |
| `server`   | outside           | the learner's own store on the server                                                          |

Tests lie in `packages/whole/test`, one folder per part. The running app is `prototypes/corridor`; its big file is `corridor.js`.

## How to start it

The package has three scripts in `packages/whole/package.json`: `typecheck`, `test` and `lint`. Use Node 22.

`node packages/whole/scripts/build-whole-app.mjs --out <folder>` writes a folder for a browser: `src/shell/boot.ts` bundled as `app.js`, the study engine beside it as `engine.js`. It stops when the first line is over its plate. `test/shell/build.test.ts` starts the built files on a page that is no browser, down to the first card. No real browser has opened that folder yet.

The whole app is one call, `startApp` in `src/index.ts`. `test/shell/whole.test.ts` runs it from one end to the other on a page that is no browser: every room, a touch that opens a word and comes back to the same letters, notes out and back in.

## What is a stand-in today

- **The learner, the story, fourteen words and four cards** (`src/parts/invented.ts`): invented, until the desk's shelves and the app's dictionary are joined.
- **The study engine's seat** (`src/study/stand-in.ts`): the day and the allowance come from the shared engine, the steps of a card do not. They are fixed. The real seat comes in step 2.
- **Look-ups and answers** (`src/parts/memory.ts`): in memory. They are the study engine's own events and go into its own list in step 2. Notes are kept in the browser's database, which no test has run.
- **The learner's own words** (`src/record/own-texts.ts`): in memory too. What is written in the talk is gone after a reload, while its note stays. **The device's letter** is always `a`. Both need a place of their own on the device before two devices meet.
- **The speakers** (`src/player/stand-in.ts`): silent.
- **The mind** (`src/parts/parts.ts`): the plain rule and one invented line. No model, no outside call. Its doors (`src/mind/doors`) are tested alone.
- **The talk** (`src/rooms/talk`): the turn runs from end to end with the one mind; ear, check, voice and judge stand in.
- **The sky's door** (`src/shell/rooms.ts`): shut. The room shows its words as a list.
- **The films in the stream** (`src/rooms/stream`): invented.
- **The box and the server** (`src/outside`, `src/server`): built and tested, wired to nothing. The server's day turns at four, counted in UTC.
- **The reading check for what comes from outside** (`src/outside/box.ts`).
- **Two numbers in `src/standing`**: the share from which a text counts as one you can follow, and the reading pace.
- **Every plate in a manifest**: a promise. The build measures the start, not a single room.

## The other pages

- `ADD-A-ROOM.md`: ten steps to a room that passes the law every room is under.
- `FROM-THE-BIG-FILE.md`: what leaves `corridor.js` in which step.
- `DECISIONS.md`: the decisions that shape the frame.
- `SWITCH.md`: how old and new run side by side.
- `packages/whole/board/board.json`: every step and ticket with its state, made by `board/make.mjs` from the plan and the code.
