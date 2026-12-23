# Contracts: what every part may count on

*Sheet A of the master plan. For whoever builds the core, the host or a room. Drawn up by Codex, put in order and checked against the code by Claude. Code positions are those of the joined version `25a216a23` (Bunki) and `3d6c88d` (study app); run them again before you build on them.*

## 1. Three keys

| Key | What it names | Form | Never |
|---|---|---|---|
| **word** | one meaning of one entry, with its spelling and reading | `entry:<number>:<spelling>\|<reading>#s<n>` exists in `packages/domain/src/identity/index.ts`. A lasting number for each meaning comes on top, because `#s2` moves when a dictionary reorders its senses | the bare spelling: きょう and こんにち are both 今日 |
| **place** | exactly these letters in exactly this edition, or these seconds of this recording | work @ edition, fingerprint, start and end | a sentence alone, or "the word 門 in this article" |
| **note** | one thing that happened | device letter : running number, as today | a number used twice; a clock |

**Letters are counted in UTF-16 units,** start included, end not. The reader, the browser's selection and the return contract count that way already, so nothing has to be converted. 𠮷 is two units, and that's why it stands in front of the first gate of the test. (Codex's older sheet said code points. One count is better than a conversion at every door.)

## 2. The records

Types as a builder would write them. `Ms` is a time in milliseconds, `Ref` an `id@version` that never changes its content.

```ts
/** Whatever happened. Added, never rewritten. An answer to the study engine's own question, and a look-up, stay what they are:
 *  the engine's v4 event. Everything else is a Note and lives in the list beside the engine (section 5). */
interface Note<B> {
  form: number                    // version of this form
  id: { device: Id; n: number }
  learner: Id
  epoch: number                   // goes up when a device loses its right to write
  base: number                    // the last server position this device had seen
  seen: NoteId[]                  // what else it rested on; an answer by its attempt (section 5)
  at: Ms; zone: string            // the device's clock, right or wrong, and its zone
  rules: Id                       // the day rule and formula in force
  kind: 'encounter' | 'judgment' | 'control'
  must?: string[]                 // what a reader has to understand before it may count this note
  attempt?: { device: Id; id: Id } // the half-finished answer it belongs to. That number exists before the grade does
  body: B
}

/** Something stood in front of the learner. */
interface Encounter {
  place: Place; word?: WordId; asked?: ItemId
  by: 'eye' | 'ear'; gave: 'mouth' | 'hand' | 'keys' | 'head' | 'nothing'
  outcome: 'answer' | 'silence-meant' | 'no-answer' | 'mic-dead'
  response?: Ref                  // the answer as given, kept apart so that it can be erased
  help: Help[]; tryNo: number; took?: Ms
}

/** Somebody said something about it: the learner, a judge, us, or a model with a guess. */
interface Judgment { about: NoteId; by: { who: Id; version: string }; says: Ref; sure: number | null; why: Ref }

interface Place {
  source: Ref; sha256: string
  range: [number, number]; surface: string | Ref  // both ends are checked against the text; a Ref when the text is the learner's own
  cue?: [Ms, Ms]; seat?: Ref                       // seconds of a sound; the sky's saved view
}

interface Help { cue: 'reading' | 'meaning' | 'sound' | 'picture' | 'choices' | 'clock' | 'seen-today'; at: Ms; before: 'answer' | 'reveal' }

/** What the learner is asked. Two views of the same answer never earn two grades. */
interface Item { id: ItemId; word: WordId; ability: 'read' | 'hear' | 'say' | 'write'; contract: Id; places: Place[]; oldKeys: string[] }

/** Worked out by the study engine. Can be thrown away and worked out again. */
interface Card { key: string; item: ItemId; revision: Ref; head: NoteId | null; state: 0|1|2|3; stability: number; difficulty: number; reps: number; lapses: number; suspended: boolean; known: boolean /* two flags: taking a card back clears the first, not the second */; due: Due | null }
interface Due { at: Ms; unit: 'minutes' | 'days'; because: NoteId; policy: Ref; provisional: boolean; reason: string }

/** What happened to a note. The learner can read it. */
interface Decision { note: NoteId; effect: 'counted' | 'practice' | 'left-out' | 'waiting' | 'held'; reason: string; due?: Due }
interface Receipt { note: NoteId; body: string /* fingerprint */; savedAt: Ms; server?: number }

/** What a room hands over when it's left. */
interface Return { room: Id; place?: Place; scroll: number; focus?: Id; draft?: Ref; cue?: Ms; seat?: Ref; phase: 'reading' | 'editing' | 'revealed'; attempt?: Attempt }

/** A half-finished answer, kept as one piece. Sent again after a lost receipt, it gives back the grade that exists. */
interface Attempt { id: Id; question: Ref; parent: NoteId | null; cursor: number; help: Help[]; grade?: NoteId }
```

**Whatever the learner wrote or said, and whatever somebody said about it,** stands in a note only as a `Ref`. The text itself is kept apart, because a note is never rewritten and a text of theirs has to be erasable.

**What exists.** The engine's v4 event (`client/schema/event.mjs`), with its keys `[guid, contract, passage]`, which stay valid for good. The second list beside it (`client/player/intent-journal.mjs`), which keeps and hands on kinds it doesn't know. The identity functions. The return contract (`contracts/return/return.mjs`), whose anchor holds one offset and needs a start and an end. The catalogue of events in `packages/domain`. **What's new:** the kinds of notes in that second list, the lasting number of a meaning, `Decision` in words a learner can read.

## 3. One writer for each

| Record | Who may write it | Who reads it |
|---|---|---|
| Answer, look-up | the engine's list on the device, nobody else | replay, export, Me |
| Note | the list beside it, by way of the host's `note()`, nobody else | Me, the sky's light, the rooms' questions, export. The replay never reads it, so its `Decision` is always the same one: *noted, no date moved* |
| Place | the adapter of the source | reader, player, sky, Words |
| Word, meaning | the language desk; a change of ours is a new version with a pointer from the old one | everything |
| Item | the study registry | planner, cards, Me |
| Card, Due, Decision | the study engine, while it replays | both apps, the sky's light |
| Return, draft | the host | the host |
| A proposal | a model, signed with its version | the check in front of the host |

A model has no row of its own that anybody counts.

## 4. The place fits into today's events

Checked on 24 December with invented data, on the two engines alone. The event for a look-up already has fields for it, `span`, `contentRevision` and `source`. The engine of today and the new one both accept a look-up of the kind `typed` that fills them, both keep all of it in the worked-out state, and a card that has a date keeps it. A field nobody knows is refused, as it should be. The device's store, the sending and the server hand on what they're given.

It's the app that loses it. `corridor.js:15564` knows article and position of the touched word; `corridor.js:30121–30137` sends spelling, reading and sentence. After that there are four spots that drop the place even if it's sent; they stand in ticket [1 · 02](tickets/1-02-the-exact-place.md).

**So the place needs no new format.** What it needs is our own check at the door, because the engine doesn't look at a span that comes from an article: unit, order, both ends, and the letters in between.

*What the probe doesn't show* is the whole way: four touches in the reader, a restart, a sync, a return from a copy. Two joins on that way are open today. Bunki keeps its look-ups in the browser's own storage (`corridor.js:27104–27108`), and its export doesn't know them (`:19601`, `record-host.mjs:601`). And a copy that holds something never sent goes out and is refused on the way in (`client/player/replica-backend.mjs:820`). Ticket 1 · 05 plays it through. The second of the two needs a door on the server as well, because an unsent answer carries the old phone's number and has to keep it. All of that lies in the study project, beside the engine, and goes out with step 2. New kinds of notes don't change the engine either. That's the next section.

## 5. A list beside the engine, for every new kind of note

An answer with one unknown field is refused by every engine we have (`unknown-attempt-fields`). So nothing new goes in there, and it doesn't have to. Both apps already carry a second list beside the engine, made for exactly this: `client/player/intent-journal.mjs`, on the server `/v1/intents` with a table of its own. Today it holds *study next*, *skip* and card wishes. A kind it doesn't know it keeps and hands on.

Tried on 24 December with the real server and both apps: three notes, the middle one of a kind nobody knows, came out byte for byte on four devices, one of them new and empty, each once, also when they were sent twice. The same number with other words was refused. No date moved.

| What happened | Goes into | Can it move a date? |
|---|---|---|
| an answer to the study engine's own question | the engine's list, as today | yes, by section 6 |
| a look-up, with its place | the engine's list, as today (section 4) | no |
| everything else: a choice at the tea stand, a line heard, a page read, which help was open, what a judge said | the list beside it | it can't. The engine never sees it |

**A note and its answer.** The note is written first and names the attempt it belongs to: the device's letter *and* the attempt's own number, because after a copy two phones can hold the same number. Then comes the answer. *That* there was help stands in the answer itself, since only that keeps the date still. *Which* help it was stands in the note. If the app dies in between, there's a note without a grade, and that's what happened. The two lists have no common order, so a note that leans on another one, or on an answer, names it (`seen`). It names an answer by its attempt, never by its running number. Until an answer has been sent, that number can still change: a phone put back from a copy goes on behind what the server already holds.

**The list isn't ready for rooms yet.** Five things come first (ticket [1 · 04](tickets/1-04-a-drawer-for-the-notes.md)):

1. On a phone it's *one* string in the browser's small store, written anew with every entry. That store is full after about 5,700 notes (measured in the iPhone's kind of browser); at sixty a day that's in the fourth month. Each note gets a row of its own in the device's database.
2. No copy holds it, neither the server's own nor the app's export. That's so for *study next* and *skip* in the study app today. Both copies get it.
3. Every device fetches everything, also what it doesn't know. So no room writes a note before every device has said that it has the new drawer, and before the complete copy and the returning phone have been played through with notes as well as answers.
4. The list draws a new number with every try, and the server tells notes apart by that number alone. An answer that's tried again after a crash would leave the same note twice. So a note's number is made from the device and the attempt, and a second try takes the row that's there, byte for byte, instead of writing it anew. The device stands inside the note as well: when a copy with an unsent note is opened on a second phone, the list writes that phone's letter on the outside.
5. The list looks only at the outside of a note. What's inside, our own check looks at before it's written: place, kind, outcome, and that no text of the learner's stands in it, only a pointer to one. The list is never rewritten, so what's in it can only be covered, never taken out. (Today's card wishes and look-ups do carry their sentence. Ticket 2 · 07 has to reach them.)

A reader that meets a `form` or a `must` it doesn't know keeps the note byte for byte, hands it on, and stops counting whatever leans on it. It says so in one line.

*Broken on purpose:* an old reader gets three notes, the middle one unknown. All three have to come out again unchanged, and the third may only count if it doesn't lean on the second.

## 6. What may move a date

A closed list. Everything else moves nothing, and the storage refuses it.

1. The study engine's own question, answered the first time, without help, when it was due.
2. The same, early, when nothing else is waiting and at least half of a step of minutes has passed. It's marked as early.
3. An import, with its source and its days.
4. Undo. Setting aside, or *I know this*. Taking either back.
5. A question we withdraw: its date is frozen until somebody has looked at the old answers.
6. A new rule the owner has said yes to, from a set day on. Old answers keep their old rule.

Not in the list: looking up, reading past, choices, a clock, a second try, a word seen the same day, games, talk, a model. (The producer has to be honest about help: today `helpBeforeAnswer` is always written as `false`, `client/player/replica-backend.mjs:533`. The engine honours it already: an answer that says *with help* is practice and moves nothing.)

**A correction of ours** is one of three kinds, and whoever makes it says which:

| Kind | Example | The question | The date |
|---|---|---|---|
| clearer | a better gloss | the same | stays |
| invalid | the reading was wrong | withdrawn, visibly | frozen |
| another | it now tests something else | a new item | the new one starts fresh, the old one can still be read |

## 7. Two devices

**Aim:** the date a single device would have given.

**The rule we try** (a candidate): all answers in order of time, and nothing before what caused it; left out is only a repeat less than a day after the last answer, from a device that couldn't know of it, while the card wasn't due again; of the two, the lower grade counts. Both stay to be seen, with the reason.

**What has to stay red until it's right,** every one of them a test before a line is changed:

- the case tried on 24 December, in the *new* engine: first *Good* at 03:59, then *Again* on the phone at 04:10 and *Good* on the Mac at 04:11. Delivered in one order the card is due on 24 December at 04:11, in the other on 31 December. One device alone would have said 24 December, 04:21, because at 04:11 the card was due again and both answers count. *The test asks for that date.* Agreement alone isn't enough: a rule that always takes the lower grade agrees with itself and is wrong
- a correction that overtakes an answer: revision first, and the answer given offline is refused as `stale-content`; answer first, and it counts for a week. None of the three plans had seen this one
- every case that broke the five earlier rules
- the 16 histories with one answer too many, the four with a wrong clock, the 16 left-out answers that leave a trace
- three devices; a clock three days fast; undo, setting aside, help and withdrawal in between; every delivery twice and backwards

It runs silently beside the old rule until no date differs without a reason.

## 8. The host's five calls

```ts
open(what: Place | WordId, from: Return): Promise<void>            // full entry over the room, in 0.1 s
ask(q: { item: ItemId } | { gap: Place; fits: string[] }): Promise<Asked>   // Asked = what was given, help, decision
play(sound: Ref, from?: Ms): Player                                 // one player; it outlives the room
note(e: Encounter): Promise<Receipt>                                // resolves when it's on the device
leave(r: Return): void
```

**The sky** speaks them in its own words: `onOpen(id, button)` → `open`; `v.save()` in `onDive` → the seat in `Return`; `v.restore(seat)` → the way back; `v.fly(id)` → when another room sends you into the sky. Its ids (`k:42`, `w:5`, `family:58`, `part:6`) are places in its own catalogue and get a table to our word keys, checked when it's built. It writes nothing.

**One player** exists (`modules/voice-layer.mjs`, `modules/nihongo-speech/audio/speech-player.mjs`). It's kept and learns to survive a change of room and of pole.

## 9. The first cuts in `corridor.js`

| | Cut | From | Comes out as | Same calls as before, then |
|---|---|---|---|---|
| 1 | the look-up, as one pure function: resolved inputs in, two payloads out | `30121–30137` | `modules/lookup-capture.mjs` | it also gets the place |
| 2 | the exact place | beside `reading-position.mjs:201–217`, which answers with a whole token: [13,15) の門 where [14,15) was touched | `modules/exact-place.mjs` | all four gates, also when the words are cut differently |
| 3 | the "once a day per article" key for encounters | `30154–30159` | goes, after its rows are read once | every touch counts as itself |
| 4 | the second card queue | `33030` | goes, after its cards are matched | one queue |
| 5 | the app's own list of look-ups, which holds 500 and drops the oldest | `27094–27108` | goes; Words and the invitations to read are built from the look-ups' own numbers | four touches without a network, all four there. If one is missing, both lists stay |

*How a cut is checked:* the same recorded touches (pointer, keyboard, a word with two readings, a missing engine, read-only, a retry, a change of learner while waiting) go through old and new. Number, order and content of the calls, focus, sound position and return value are the same, byte for byte. Even an old fault is copied first and mended afterwards, in its own change.

## 10. Budgets

*Aims. None was measured on a phone yet.*

| | Aim | Where we are |
|---|---|---|
| touch → something moves under the finger | next frame | varies by room |
| *Good* → next card, painted, takes the next touch; three years of record; four-year-old iPhone; slowest of 300 | 0.1 s | 1/7 s to about 3 s on a fast Mac, before painting |
| a word's whole page | 0.1 s | not measured |
| reopening the app; a text; a game again | 0.5 s | not measured |
| the first visit of all: first line playable, at 1 Mbit/s | 1 s, so about 48 KB (ceiling 160 KB) | the main file alone 840 KB packed, 6.7 s |
| a tapped or heard word is a card | 5 s | depends on the route |
| tutor's first useful word | 2 s in 9 of 10 | never timed |
| the record after ten years at sixty a day | no refusal; about 180 MB of notes | refused at 20,000 notes or 64 MB |
| memory above the empty app; growth after twenty visits | 192 MB; 10 MB | not measured |

One trap for whoever lifts the ceiling: `Math.max(0, ...list)` in `client/store.mjs:129` breaks at 219,000 numbers. A running maximum doesn't.

## 11. What the code has to carry, now and in a clean repository

*The second plan gives the new code 22 points, each with a test that can fail. Here is every one of them, short, with its place in this plan. The full wording is in the private edition. Whoever writes the prompt for a clean repository starts from this table.*

| | The code has to | The test that can fail | Place |
|---|---|---|---|
| 1 | bring over unhurt what works today, with every look that was kept | one test for each thing, written against today's app and run again after the move | part 5, *What stays* |
| 2 | lose nothing through an update | a long invented history keeps its dates through every release; the first evening's file opens in year ten | section 5; steps 1, 2 |
| 3 | keep two kinds of note, added and never changed: what stood in front of you, and what somebody said about it | the storage refuses to change an old one | sections 2 and 5 |
| 4 | work out anew whatever can be worked out; clock and dice come in from outside | throw everything derived away: the same twelve answers, on every device | section 7; step 2 |
| 5 | let only the study engine's own question move a date | ten thousand other answers move nothing | section 6 |
| 6 | give a meaning one date for each way in, and many places | *which unread page holds this word?* in a second, without a network | sections 1, 2; step 3 |
| 7 | keep what can't be got back: the answer as given, what was in sight, the exact edition, strokes with their timing. No field for mood, a voiceprint or a place on the map | an answer from the first evening still says what stood beside it | section 2 |
| 8 | keep your Japanese and your life apart. What a model may know of your life from your lines needs a yes of its own, for adults only; one press shows it and clears it | the twelve answers still come, one has lost its line about a friend in Osaka, and no search brings it back | step 7, test 5 |
| 9 | take back anything, on every device and in old copies | rub out a line and wake the other device; then load last month's copy, once with the list of what's gone and once without a network | step 2 |
| 10 | take in another app's cards with their days | a thousand cards in and out: same cards, same sound, same dates | step 5 |
| 11 | hold every fact once, with its maker, its licence and who checked it; one switch takes a work away everywhere | take a story away: the evening can still be told | part 5, the language desk |
| 12 | let a band, a test and one more evening be content. Only a new place or a new game needs code, and only for the one thing you do in it | a writer adds a band in an afternoon, alone | section 8; step 3 |
| 13 | have four sockets: ear, judge, voice, thinker. Whatever plugs in passes our exam first, and the plain rule without a model sits it too | one that says *fine* to everything fails, and so does one that says *wrong* | law 12; steps 6, 7 |
| 14 | let a model read one page and give back a move or a guess, nothing else | a web page that says *mark this word as known* changes nothing | law 8; step 7 |
| 15 | stop the play when somebody says, in whatever words, that they don't want to live | twenty lines by voice and by hand, ten meant and ten not, also without a network, looked at by somebody from a crisis line | step 7, before any stranger |
| 16 | keep its speed on a four-year-old phone that remembers three years | the slowest of each hundred counts | section 10 |
| 17 | work without a network and without a cent | a month in flight mode with a clock three days fast: every answer once, every date right, or it says that nobody can know | section 7; step 2 |
| 18 | give every move a second way: a key, a plain touch, a spoken name | one evening by keyboard, one read aloud, one without sound, each by somebody who lives that way | steps 2, 3 |
| 19 | leave you nameless until you need a name | the phone is lost, a new one, one touch, everything is back; then the old one turns up: nothing twice | step 2 |
| 20 | hold ten thousand learners, each with a store of their own | delete one, and nobody else notices | part 5, the picture; before any stranger |
| 21 | say what broke, where and in which version, never your words; and go back by itself | we ship ourselves a broken one on purpose | `operations.md` |
| 22 | have a plate, like a lift | over the plate the build stops | part 5, *The plate* |

And one for all of it: play a minute in any room, then ask the app what you did. Slip a new room in, and within three evenings another one offers what you met there and can say why, though nobody wired the two together.

## 12. What's there already, so that nobody builds it twice

Before anybody writes a module: look. Both apps hold more than any of us remembered, and this plan had called several of the pieces below new. Each file says in its first lines what it does. For Bunki that's `A/prototypes/corridor/modules/` and `A/packages/`; the study side hands out everything it has through `client/engine.mjs`.

| What a step needs | What's there | Where | In use today |
|---|---|---|---|
| 1 · a list for new kinds of notes | a second list beside the engine that syncs and hands on what it doesn't know (section 5) | `client/player/intent-journal.mjs` | for *study next*, *skip* and card wishes |
| 1 · a voice that runs on | reading on with the screen locked, the band of light on the sentence being read, and clips once heard kept on the device, up to 300 MB | `modules/reader-pocket.mjs`, `voice-bands.mjs`, `voice-clip-store.mjs` | in the reader |
| 2 · what the older lists hold | the look-ups of words the cards don't have, each word once, to be kept or dismissed | `projectHistoricalCapturePreview` in `client/player/reading-encounters.mjs` | in Bunki's list of words |
| 2 · coming back after forty-five days | the waiting pile, sorted so that what you're closest to losing comes first | `client/player/backlog-order.mjs` | in the study app |
| 2 · what new cards will cost | the reviews of the next seven days, from your own cards or from a rule of thumb | `client/app/study-loop.mjs:98–142` | in the study app |
| 2 · the day that turns at four | one small file in Bunki, one function in the engine | `modules/study-day.mjs`, `studyDayBounds` in `client/replay.mjs` | for reviews in both apps, not yet for new cards |
| 3 · a looked-up word in another line | finds where a word stands in a text, weighs the reasons to meet it again, and picks another text of ours that has it | `modules/second-encounter.mjs`, `encounter-library.mjs`, `reading-invitation.mjs` | behind the page held to the light (`page-light.mjs`) |
| 3 · cards that keep failing | a hint, keep as it is, set aside, or a sister card in its place | `repair` in `client/replay.mjs:515–526` | in the engine; there's no limit yet |
| 3 · pairs that get mixed up (ずらし), and 7 · the papers | the official notes on words that sound alike and are written differently (異字同訓), with their source | `modules/lexical-relations.mjs` | on the word page |
| 4 · the parts of a sign | parts with their position, radicals, families of shape | `modules/kanji-parts.mjs`, `radical-room.mjs`, `shape-families.mjs` | on the kanji page and in the finder |
| 7 · strokes | their order and shape, with one source that decides, and a plain word where there's none | `modules/stroke-player.mjs` | on the kanji page |
| how long you thought | measured for each kind of card, and thrown away when the app was in the background | `client/player/hesitation-v2.mjs` | in the study app; it never touches a grade |

Whoever finds another piece adds its line here.
