# server: the learner's own store

One store for each learner, behind one door. It stands beside the rings: nothing in `core`, `record`, `study`, `host` or a
room imports it, and only `shell` will wire a client to it. It keeps what devices hand in and never reads inside it.

## Calls

- `createHouse({ engine, now, shelfFor?, allowance?, dayOf? })`: many learners, each with a lock on its address:
  `found enter forget night openCopy safeCopy putBack`.
- `createDoor(house)`: a `Send`, one function from `Asked` to `Answered`. Paths are `/<learner>/<verb>`:
  `found pair retire rights spent in return out copy back forget`.
- `createClient(send, who, pocket?)`: the device's side. `write` numbers a note or an answer and keeps it until its receipt
  is here; `handIn bringBack pull pair retire waiting refused copy putBack`. The `Pocket` holds its last number and what
  still waits while the app is closed. A device that kept nothing asks for its last number and counts on from there.
- `listenLocal(door)`, `httpSend(url)`, `fileShelves(folder)`: plain Node, 127.0.0.1 and nothing else, one file of lines
  per learner. `memoryShelf()` is the same shelf in memory.

## Rules it keeps today

- The lock: an address opens with its key. Only the key's fingerprint is kept.
- One engine at a time: another one gets `old-engine` (426) before anything else is looked at.
- In order, each once: a device's numbers come without holes (`gap`), a repeat gets its first receipt again (`again`), a
  repeat with other content is `changed`. The order is that of arrival.
- A note that is too large stops nobody: its number is taken, the note stays on the device with the reason, the next go in.
- An old device (after `retire`, which raises the epoch) may read, and bring back through `return` what it wrote before.
- Allowance: notes a day and bytes a note. The clock and the day rule come in from outside.
- A copy: the store's own lines in pages with one fingerprint. It counts once somebody has opened it. The way back goes
  into an empty place only, whole, and with the key.

## Imports, what it wraps, and the steps

It imports `../core/types` and `../core/fingerprint`, nothing else. Node's `http` and `fs` are loaded inside `node.ts`. It
replaces nothing of today's app yet. In step 2 its client stands behind the record where
`prototypes/corridor/shared-study-sync.mjs` and `record-sync.mjs` stand now; the checked forms of what travels stay in
`packages/sync/src/operations.ts`. Open pieces are the `it.todo` lines in `test/server`, each with its step.
