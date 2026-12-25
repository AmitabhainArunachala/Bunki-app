# Old and new, side by side

## Where it stands at this commit

- The running app is `prototypes/corridor`. Nothing in it calls `packages/whole`.
- The new frame has an entry for the browser, `src/shell/boot.ts`. It starts every room with an invented learner. `scripts/build-whole-app.mjs` bundles it.
- A room has an address of its own: `addressOf` and `roomOfAddress` in `src/shell/way.ts`. `startApp({ address })` opens there.
- Every room says in its manifest what of today's app it replaces (`replaces`).
- **There is no switch in the code yet.** What follows is the rule the switch has to keep. It is not built.

## Room by room

1. The old screen stays the default. A new room is an extra way in, at its own address.
2. A room is switched on by its id. The list of ids that are on is kept on the device, for that one person. It starts empty.
3. With a room on, the buttons that led to the old screen lead to the new room. Nothing else changes.
4. The new room speaks only through the host's five calls. So it cannot write into the record by itself.
5. While both stand, the same recorded touches go through old and new, and the calls are compared (contracts, section 9).

## On for one person

Add the room's id to that device's list. Nobody else sees a difference. The first person is always the owner, on a copy of the record first and on the real record after that.

## Back in one step

Take the id off the list. The old screen is there again at the next touch.

For this to be true, a new room may not change anything the old screen reads in a way the old screen cannot read. Every line written meanwhile stays. Each step of the plan names its own way back; the frame must not make that way longer.

## What must be true before the old one goes

1. The room passes the law every room is under (`test/checks/rooms.test.ts`), with nothing left under `NOT_YET`.
2. The plan's tests for its step are green on the new room.
3. Old and new made the same calls for the same recorded touches, or every difference has a written reason.
4. Its data has moved, and was read back and compared. This counts most for the second card queue and the second list of look-ups.
5. The room stays under its plate, measured and not promised.
6. It was on for the owner on the real record, and switching back was tried once and worked.
7. A backup from before the switch still opens.
8. The owner says yes.

Then the old piece leaves the big file, in a change of its own, and its row in `FROM-THE-BIG-FILE.md` is marked gone.

## What the switch must never do

- Turn a room on for everybody at once.
- Let two rooms, or an old screen and a new room, write the same thing.
- Hide the way back behind a setting.
