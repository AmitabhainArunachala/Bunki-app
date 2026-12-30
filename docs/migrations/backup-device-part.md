# The part of a backup beside the study record

A backup holds the study record, the conversations and the notes. Progress in the decks that keep a ledger of
their own, the SRS Study Room of a device that is paired with nothing, the learner's own collections, guided sets,
look-ups, "Study next" choices, the goal, the poster's practice and the writing journal stay on the device. A learner who loses the phone loses them, though the app has said "Backup saved". This part of the file is the cure.

## First read, then written

A version that does not know the part refuses the whole file, and says only that the import could not finish. So the app
learns to read the part first, and Export goes on writing the file it always wrote (the owner's choice, 2026-12-30). Until
Export writes the part, all that the paragraph above names is still in no backup, and the app says so beside Import.

`writesPart()` in `prototypes/corridor/modules/device-copy.mjs` says whether Export writes it. To switch it on, in January:

1. See that the version that reads the part has reached the people who will be given such files. Whoever stays on 1.2.3
   cannot open them.
2. Put the context deck right. When two devices share a beginning and the file is ahead on every card that this
   device answered since, the deck goes on with the file's ledger and does not offer this device's own under "Put back an
   earlier record". The question before the import no longer promises it, and the record stays on the device and in its
   backups, but no screen shows it. The deck should offer it whenever it cannot tell (`goesOnFrom` says 'unsure'); its own
   import has the same rule, held by `context-deck-ledger.test.mjs`. The false alarm of a full log, below, can be weighed
   in the same change.
3. Let `writesPart()` return true. The sentence beside Import and the count of places missing from the copy
   (`scripts/ci/learner-places.mjs`) follow by themselves.
4. Say it in "New in this build", and turn the cases that hold today's state: "is read already and not yet written"
   (`tools/device-copy.test.mjs`), "until Export writes the part" and the sentence beside Import (`tools/record-port.test.mjs`),
   "missing until Export writes it" (`tools/old-file-wall.test.mjs`) and "by the app as it is" (`tools/whole-backup.test.mjs`).
   The last line of the kanji Wall's writing studio says that the practice marks are kept only on this device. Change it
   with "no backup holds the marks yet" (`tools/poster-practice.test.mjs`).
   The other walks there already run with writing on.

## The file

The file is the same `kairo-backup` (version 1 or 2) with one more part, `device`. The strict record code
(`record-host.mjs`, `record-binding.mjs`) never sees it. `prototypes/corridor/modules/device-copy.mjs` writes, checks and
puts back this part. Everything below on what is written holds once `writesPart()` says true:

| Field      | Holds                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `version`  | 1                                                                                                                |
| `local`    | the text of each place, under its own key                                                                        |
| `room`     | the record of a Study Room without a pairing, as the study engine wrote it, as text; or null                     |
| `personal` | each collection of the learner's own, as text                                                                    |
| `left`     | what is not in the file: titles of collections that were too large, and marks for a store that could not be read |
| `counts`   | study decks, answers in the Study Room, collections, look-ups, places                                            |
| `sha256`   | the fingerprint of the first five                                                                                |

The learner of this device is not named. A mark stands where the ids were, and the ids of the device that takes the file
replace it. Look-ups made in the paired study room keep the name that room gives its learner; they are read again only
where the same learner is paired.

## Older and newer files

| File                    | App              | What happens                                                                                           |
| ----------------------- | ---------------- | ------------------------------------------------------------------------------------------------------ |
| without the part        | this version     | Comes in as before. The decks on the device stay as they are, and the question says the file has none. |
| with the part           | an older version | Refused before anything is asked or written. Update the app there first.                               |
| part of a later version | this version     | Refused, and the app says to update.                                                                   |
| changed or cut short    | this version     | Refused whole.                                                                                         |

Nothing stored on a device changes its form. An older version of the app opens the same device as before, so going back
needs no step of its own. Files made in the meantime can be read again after the next update; without the `device` field
such a file is an ordinary earlier backup.

## Putting it back

The record goes first, in its own transaction. It replaces the record on the device, as an import always has.
Only when it is confirmed is the rest put back, place by place:

- **A deck's ledger:** what is here stays when every answer of the one in the file is in it: the same cards begun at the
  same instant and answered further since, and every row of the file's answer log here too (`goesOnFrom` in
  `modules/srs-days.mjs`). A later date alone does not say so. Otherwise the file's ledger takes its place, and the one
  from here is set aside where that deck already offers replaced ledgers; the deck asks the same rule which of those to
  offer. Two cases cannot be told for sure: the context deck keeps no log, and a log that is full (5,000 answers) may have
  let go of every row the two share. Where an answer in the file could then be missing here, the ledger here stays, and
  the learner is told to keep the file. The other way round, the file's ledger takes the place of the one here, which is
  set aside. A deck with a log then offers it. The context deck does not, as before: to it, a ledger whose cards were all
  answered further goes on from this one. The copy stays on the device and in its backups, and the question before the
  import says so when the file has that deck. A full log also gives a false alarm: a device that takes back an older backup
  of its own is told to keep the file as soon as one card in it had two answers or more. Nothing is lost by it. For the same
  reason a deck with a full log can offer an older record of its own under "Put back an earlier record".
- **The Study Room:** taken whole, and put back by the study engine's own writer. If one record goes on from the other, the
  longer one stands. If both hold answers the other lacks, the one here stays, nothing from the file is added, and the
  learner is told to keep the file. Joining two such records would change the study engine, and is not done here. When a
  record under another name is put in place, a room still open on the old one ends, in this window or another, and says
  why: what was answered there would be found by nobody. The old record stays on the device, whole, and is closed: its
  epoch moves by one, and the engine neither saves into it nor opens it. So the name of the file's record is set before
  the old one is closed: at every moment the device names a record that opens. An answer that an open room saves while the
  file goes in stops the exchange, and the record here keeps its name. The import then looks again, up to three times: an
  answer the file lacks keeps the room as it is, and the learner is told to keep the file; the day's new cards do not stand
  in the way. A room that never comes to rest is left as it is, and the app asks for the file again. The other window's
  room ends in either case, so its line says no more than is true in both: a backup was imported, and opened again the
  room goes on with the record that is now on this device. After a stopped exchange the file's record stays in the store
  under its own name; no room opens it. A record
  written by a later version than the app here waits in the room until the app is updated.
- **The writing journal:** the book that goes on from the other stands: every page, correction and note of the other is in
  it. This device's own habit stays. So do
  its level and whether it is led, when it has a page or a note; a book that was only opened has chosen nothing, and the
  file's choices stand. A text that is no book is laid aside, on an empty device too, and never takes the live place. Of two that part, the one here stays, the one from the file is laid aside
  under the journal's own name for that, and the learner is told to keep the file.
- **A collection:** by the deck's own rule, the longer of two histories stands when it goes on from the other. If both
  hold answers the other lacks, or it is another edition, the one here stays, and the learner is told to keep the file.
- **Look-ups:** both lists are joined; the last 500 stay, as in the reader. The question before the import says so.
- **Everything else:** filled in only where nothing is.

If the page closes in between, or the device is full, the record is complete and part of the rest is missing. The app says
so when it can. Choosing the same file again finishes it, and changes nothing that is already there.

## What stays on the device

The tutor's voices kept in Speak (up to 50 MB), exam papers the learner added (their licence), keys and passwords, how the
device looks, half-written forms, reports about the app, the chosen level (the goal's level counts instead), and a paired
Study Room: its server keeps the record. **An answer a paired phone has not sent yet is in no backup**; that is ticket 1 · 05.

`scripts/ci/learner-places.mjs` lists every place the app keeps something and says which of them a backup carries: what
stands in this part counts as missing until Export writes it. A new
one that no backup carries makes the second of the four walls fall.
