# 1 · 04 · A drawer for the notes

**What it's for.** Soon the rooms will have things to note that no app knows today: a choice at the tea stand, a line heard, what a judge said. They mustn't move a date, and they mustn't stop an older app.

**Where it is.** Both apps have a list beside the study engine that was made for this: `client/player/intent-journal.mjs`, on the server `/v1/intents` with a table of its own. Today it holds *study next*, *skip* and card wishes. It keeps what it doesn't know and hands it on byte for byte (`contracts.md`, section 5). So the engine has nothing to learn. The list just isn't made for many notes, and no copy knows it.

**Fails first.**
- 6,000 notes on one phone. The list is a single string in the browser's small store, and that's full after about 5,700.
- The app is killed after the note and before the answer, and you answer again. The same note stands there twice, because the list draws a new number with every try.
- One copy on two phones, both with the same half-finished answer. A note that names only the attempt's number hangs on the wrong one.
- *Study next* set on a word, then everything put back onto an empty device from the app's export, and once from the server's own copy. Both times the word has lost it.
- A note whose place lies outside its text. It's taken.

**Do.**
1. One row for each note in the device's database, read by kind and in pages. What lies in the old string moves over once.
2. The queue of cards reads only its own kinds, so that a card doesn't get slower with every note.
3. The list goes into both copies, the server's and the app's, with its own count.
4. Our own check stands in front of it, one for each kind we write: fields, place, outcome, and that no text of the learner's stands in it, only a pointer to one. A kind from a newer app is kept and not checked.
5. The note is written first and names the device and the attempt it belongs to. Its own number is made from those two. A second try finds the row that's there and takes it as it is, byte for byte, with its number and its time, and writes no new one: the server compares the whole note, and the same number with a new time is refused. Then comes the answer. *That* there was help stands in the answer itself.

**Passes when** three notes, the middle one of a kind nobody knows, come out byte for byte from the device, the sync and both copies, each once, also when they were sent or written twice. Each hangs on the answer of its own phone. 65,700 notes are all there after the app was killed, and the next card comes as fast as with none. No note moves a date, whatever it says, and no erased text comes back with one.

**No room writes into it yet.** Every device fetches everything, so the first room may write when every device has said that it has the drawer, and when a complete copy and a returning phone have been played through with notes as well as answers. It goes out with step 2, so that nobody goes through two evenings; the engine doesn't need it.

**Way back.** The old string stays. The kinds of today are written into both for as long as an older version may come back.

**Needs.** 0.3 · 03. Nothing in step 1 waits for it.

**Files.** In the study project: `client/player/intent-journal.mjs`, `client/storage/indexeddb.mjs`, `client/player/replica-backend.mjs:810–822`, `client/app/main.mjs:115–152`, `client/pwa/bootstrap.mjs:158–160`, `sync/worker/backup.mjs:7`, their tests. In Bunki `A/prototypes/corridor/corridor.js:26789–26812`; the rest comes over with the one command.
