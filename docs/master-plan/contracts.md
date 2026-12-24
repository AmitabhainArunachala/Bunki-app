# Contracts: what every part may count on

*Sheet A of the master plan. For whoever builds the core, the host or a room. Drawn up by Codex, put in order and checked against the code by Claude. Code positions are those of the joined version `25a216a23` (Bunki) and `3d6c88d` (study app); run them again before you build on them.*

## 1. Three keys

| Key | What it names | Form | Never |
|---|---|---|---|
| **word** | one meaning of one entry, with its spelling and reading | `entry:<number>:<spelling>\|<reading>#s<n>` exists in `packages/domain/src/identity/index.ts`. A lasting number for each meaning comes on top, because `#s2` moves when a dictionary reorders its senses | the bare spelling: きょう and こんにち are both 今日 |
| **place** | exactly these letters in exactly this edition, or these seconds of this recording | work @ edition, fingerprint, start and end | a sentence alone, or "the word 門 in this article" |
| **note** | one thing that happened | device letter : running number, as today | a number used twice; a clock |

**Letters are counted in UTF-16 units,** start included, end not. The reader, the browser's selection and the return contract count that way already, so nothing has to be converted. 𠮷 is two units, and that's why it stands in front of the first gate of the test. (Codex's older sheet said code points. One count is better than a conversion at every door.)

### Five kinds of thing you can learn

A word isn't all there is to learn, look up, mix up or ask about. So everything that points at something to learn points at a *target*, from step 1 on:

```ts
type Target =
  | { kind: 'word';     id: `entry:${string}#s${number}` }       // one meaning of one entry
  | { kind: 'kanji';    id: `kanji:${string}` }
  | { kind: 'part';     id: `part:${string}` }
  | { kind: 'pattern';  id: `pattern:${string}` }                 // 〜わけじゃない
  | { kind: 'contrast'; id: `contrast:${string}`; a: Target; b: Target; by: 'sound' | 'form' | 'use' };
                                                                  // 酒 and 鮭, 待つ and 持つ, は and が
```

`KanjiId`, `PartId`, `EntryId` and `SenseId` exist in `packages/domain/src/identity/index.ts`, and a look-up may already name a `grammar_construction` (`events/shared.ts:119`). The app has 220 grammar points, each with a short name of its own (`corridor.js:175`); those become the first patterns. New are the names for patterns and for contrasts, and a contrast names its two sides in alphabetical order, so that nobody writes it twice. A target needs no card. Without one it has notes and no date.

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
  place: Place; on?: Target; asked?: ItemId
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
interface Item { id: ItemId; on: Target; ability: 'read' | 'hear' | 'say' | 'write'; contract: Id; places: Place[]; oldKeys: string[] }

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

**Whoever answers** uses these five and no others, with a list of what can be opened (section 13).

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
| somebody answers: something true out of the app's own store | 0.3 s, also without a network | there's no such thing yet |
| somebody answers: the first sentence | 2 s in 9 of 10 | never timed. By the public lists of 24 December the large models need 1.7 to 10 s for their first word, small ones 0.6 to 1.1 s with thinking switched off; none of it was measured from Japan |
| your own words on the screen while you speak | half a second behind | they come after you've pressed stop |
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
| 8 | keep your Japanese and your life apart. What a model may know of your life from your lines needs a yes of its own, for adults only; one press shows it and clears it | the twelve answers still come, one has lost its line about a friend in Osaka, and no search brings it back | step 4, test 5 |
| 9 | take back anything, on every device and in old copies | rub out a line and wake the other device; then load last month's copy, once with the list of what's gone and once without a network | step 2 |
| 10 | take in another app's cards with their days | a thousand cards in and out: same cards, same sound, same dates | step 5 |
| 11 | hold every fact once, with its maker, its licence and who checked it; one switch takes a work away everywhere | take a story away: the evening can still be told | part 5, the language desk |
| 12 | let a band, a test and one more evening be content. Only a new place or a new game needs code, and only for the one thing you do in it | a writer adds a band in an afternoon, alone | section 8; step 3 |
| 13 | have four sockets: ear, judge, voice, thinker. Whatever plugs in passes our exam first, and the plain rule without a model sits it too | one that says *fine* to everything fails, and so does one that says *wrong* | law 12; steps 4, 8 |
| 14 | let a model read one page and give back a move or a guess, nothing else | a web page that says *mark this word as known* changes nothing | law 8; from step 1 on, and again for every new door in step 5 |
| 15 | stop the play when somebody says, in whatever words, that they don't want to live | twenty lines by voice and by hand, ten meant and ten not, also without a network, looked at by somebody from a crisis line | step 0.3, with a text written beforehand; the person looks before any stranger comes |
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
| 3 · pairs that get mixed up (ずらし), and 8 · the papers | the official notes on words that sound alike and are written differently (異字同訓), with their source | `modules/lexical-relations.mjs` | on the word page |
| 7 · the parts of a sign | parts with their position, radicals, families of shape | `modules/kanji-parts.mjs`, `radical-room.mjs`, `shape-families.mjs` | on the kanji page and in the finder |
| 1 · somebody asks how it's written, and 8 · the hand | the strokes' order and shape, with one source that decides, and a plain word where there's none | `modules/stroke-player.mjs` | on the kanji page |
| 0.3 and 4 · somebody to ask in writing | a tutor that keeps your question and the answer with the sentence they belong to. It calls its model in one place (`aiConverse`, `corridor.js:37528`) | `modules/teacher.mjs` | only with a key of your own |
| 0.3, 3 and 4 · the talk | scenes, words planted beforehand, five ways of taking turns (open, talk, Bridge, say it, shadow), at most four corrections a turn, two voices in one scene | `speak.js`, `speak-core.mjs` | only with a Google key of your own; it opens from three places and listens until you press stop |
| 1 · what can be opened | twenty-two functions in the big file, each for one thing | listed in ticket 1 · 06 | each behind its own button |
| 5 · something you heard elsewhere | a link kept with a time you type, and a pasted transcript whose words can be touched | `corridor.js:9280–9350`, `source-inbox.mjs` | in the library. Nothing plays there and nothing is fetched |
| how long you thought | measured for each kind of card, and thrown away when the app was in the background | `client/player/hesitation-v2.mjs` | in the study app; it never touches a grade |

Whoever finds another piece adds its line here.

## 13. The mind

One mind stands behind everybody who answers. What it's told, what it can open, when it may speak up by itself, and what it never says on its own.

### What it's told, in this order

| | About how much | Written by |
|---|---|---|
| the rules, the list of doors, a guide to the app; the same for everybody, so that the provider keeps it ready | 8,000 tokens | us, with each release |
| the learner's card: level, what's hot, what gets mixed up, what's avoided, wishes (section 19) | 1,500 | code, each night and after each sitting |
| this talk, the last turns as they were, older ones as notes | 1,500 | code |
| now: the room, the exact place, the letters under the finger or the line you've just paused on, the last five answers (section 19) | 300 | code, put last |
| what it asks for at a door | 50 to 400 a time | code |

**Never the whole record.** After three years that's 8.6 MB, more than fits, and about nine dollars a question. In two large tests of 2026 a pupil's raw history or profile changed nothing, while a short note that somebody had worked out helped a little. So code works out what's next and why, and the mind says it.

**Numbers are gaps.** Where a number, a date or a line of yours belongs, the mind writes a gap, `{missed:促す}`, and code fills it from the record. A sentence whose gap can't be filled isn't shown. Every line of the learner's card names the entries it rests on, so that *how do you know?* has an answer you can touch.

### What it can open: one list

```ts
type Door = {
  name: string; says: string;            // one sentence, for people and for models
  takes: JSONSchema; gives: JSONSchema;
  effect: 'looks' | 'opens' | 'notes' | 'asks first';
  where: 'page' | 'server';
  go: (input, from: Return) => Promise<Result>;   // the same function a finger calls
};
```

| Door | Effect |
|---|---|
| `open` anything at its exact place · `point` at a button on the screen · `strokes` · `parts` · `family` in the sky · `compare` two words · `how_to` do something in the app | opens |
| `lines` with a word, three at most · `find_clip` · `next_reading` · `how_much` of a text you can follow (section 16) · `look_back` at your own days · `what_stays`, how much you still knew after 7, 30 and 90 days · `how_we_learn`, a checked entry on how learning works | looks |
| `play` gets a sound ready, and you press | opens |
| `drill`, eight at most · `make_page` · `write_line`, marked as written by an AI · `mend` beside your own text | asks first, by a button |
| `set` a setting · `keep` a page | notes. If it was your idea it happens, with *undo* beside it; if it was the mind's, it's a button |
| `add_card` · `set_aside` · `study_next` | always a button, also when it was your idea: they change what you study, and a sentence can be misread. Your finger does it, and the note says so |
| `remember` · `forget` · `report` a mistake in an entry | asks first, always |

Not on the list, and so impossible: a grade, a date, deleting the record, sending something out, buying.

The list is the same in every room, and code refuses what doesn't fit. Choosing among two dozen doors is no difficulty for today's models; a list that changes from room to room would have to be read anew each time. The fingers, the search field, the mind, a browser's own helper (WebMCP) and other AIs (MCP) all go through it, by thin adapters.

**Pages on the spot.** The mind picks from about ten blocks (a word, lines side by side, strokes, parts, a clip, a drill, text) and gives our own ids. Code draws them. An id we don't know is refused, and nothing it writes is ever run or shown as code.

### When it may speak up by itself

All five, checked by code: something in the record gives the reason · you've just finished something, and nothing is open · ten minutes since the last such line, and fewer than ten today · this kind hasn't been refused within seven days (two refusals, thirty days; three, never again until you switch it on) · the help is there, is checked, and takes less than two minutes. Then it's one silent line that goes away at the next touch. Not answering means *not now*. A long pause gets no words, because a pause is often thinking.

### What it never says on its own

Readings, strokes, parts, origins, melody, levels, dates, numbers, quotations, and advice on how to learn come from checked entries. Large models still get about one kana in a hundred wrong, small ones eight to forty, and a learner can't see it. The entries on how learning works are written by the desk, about thirty of them: spacing, recalling against rereading, much listening, mixing, sleep, forgetting, and what the word *neuroplasticity* covers and what it doesn't. Each has its sources and says how sure the matter is. `what_stays` gives a share only where at least fifty of your answers stand behind it, and *not enough yet* otherwise. The mind's own are comparisons, explanations tied to an entry, and new lines, marked. A guess begins with 「たぶん」 and carries *have this checked*. Where the mind and an entry disagree, the entry stands on the screen and a person looks at both, because sometimes the mind is right.

### In a talk

A talk begins with one press, and from then on the other's lines are spoken until you leave; that press is what the law about sound asks for. While you speak, the screen shows what was heard and marks it as heard. No verdict appears while somebody's speaking. The right form comes in the answer, one line is yours to mend at the end, and the rest waits on a page for whoever wants it. Eight seconds of silence stay silent. While a line of ours is playing the microphone is closed: on the iPhone the sound has crackled otherwise (WebKit 326286).

## 14. What comes in from outside

One box, whatever the door:

```ts
type Catch = {
  id: string; at: Time;
  door: 'podcast' | 'file' | 'youtube' | 'phone' | 'chrome' | 'typed' | 'other-ai';
  also?: { door: Catch['door']; at: Time }[];   // the same line, caught a second time
  source: { title: string; maker?: string; address?: string; may: 'keep the sound' | 'play it there' | 'name it only' };
  from?: Ms; to?: Ms;                      // the second, and the end of the stretch
  line?: string; word?: string; picture?: Ref; sound?: Ref;
  sure: 'checked' | 'heard' | 'guessed' | 'nothing yet';
};
```

- **A key that can only add.** The phone's button and the plug in Chrome hold it. Whoever finds it can put something into the box and can't read, change or delete.
- **The same line is caught once.** Its number, made from the device and a count, only says that sending it twice is still one. Two presses on two devices have two numbers. So before the box makes a card it looks at source and seconds, and what overlaps becomes one catch, with the second way in noted in `also`.
- **The box belongs to the host and is no room.** A catch that's sure (checked, or heard with a line that reads well) becomes a card by itself, through the same door as every other new card: as *new*, without a date until its first answer, and only up to the day's number of new cards you've set. What's over that waits in the box and can be played. A word we have no entry for waits too, marked *no entry yet*; the word goes to the desk, the line never does. What isn't sure waits as well, twenty at most; the oldest falls asleep and can still be found. What tomorrow will cost is shown where you set the number. A word is never made up: where there are no words the box says *nothing yet* and plays the place.
- **`may` is decided by the source and not by the press.** *Name it only* leaves neither sound nor picture, also when a program could take them.

| Door | How the line gets in | What we leave alone |
|---|---|---|
| podcasts | the device loads the episode from the maker's own address, plays and cuts from that one copy. The words come from our server, which hears the same address once, or from the maker's own text. Where the maker's server doesn't let a page read the file, the card plays the original between two seconds | a clip on our server; one learner's transcript handed to another, until a lawyer has said yes |
| files of your own | from the file and its subtitles | – |
| YouTube inside the app | its own player tells the second. The stretch runs from about twelve seconds before the press to three after, and you can push both ends. The words: said or typed by you, or a text the maker has published (section 17) | anything over the player, a start by itself, play with the screen off, its subtitle files, its sound |
| the phone's side button | a Shortcut takes the screen, reads the letters on it and sends them. It's one line and no second | – |
| Chrome | the plug reads the line shown on the page together with `video.currentTime`, and keeps a list of the last lines, so that a whole sentence comes out. On Netflix, Prime and Disney+ it isn't switched on at all, and where a film elsewhere turns out to be locked (`video.mediaKeys` is set) it switches itself off and says so. There you type or say title, minute and line. All of it in section 18 | the sound of YouTube and Netflix; subtitle files; a press that finds no line says so and reports itself |
| other AIs (MCP, version 2026-07-28) | eight doors to read by: today, failing words, a word's page, what I know, my catches, one catch, what's due soon, what a talk should be about. The two sheets of section 19 can be read as they are. Three functions to propose by: a line, some words, the result of a talk. All three land in the box and wait for your yes. As long as you haven't opened this door, every question is refused | grading, deleting, changing a card. A text in a catch that gives orders is a text |

**Order:** the box · files of your own · the podcast player · YouTube inside · the phone's button · Chrome · the doors for other AIs · the browser's own helper, once two browsers have it.

## 15. A set of seven

**What the shelf knows of a film:** address, maker, length, upright or not, which of our words are said in it and at which second, its grammar point if it has one, the speed, a level given by a person, what to do afterwards, whether the maker calls it made for children, and who watched it to the end and when. A film nobody has watched isn't on the shelf. Every night one question per fifty films: is it still there, and may it still be shown elsewhere? If not, it's off.

**What puts a set together,** in this order: does it hold something that's due, failing, looked up, mixed up, or missed in a game, on a paper or in another film this week · can you follow it? Where a film has a text, that's counted: eight or nine words in ten known by ear (section 16). Where it has none, a person has given it a level, and most of the words the desk marked in it are ones you've heard before · do you come back to this person or this subject? Three films for the first question, two for the third, one easy one again, one surprise. No word twice in a set. Views and likes aren't asked.

**The reason under a film is filled in by code** from an entry (*because you looked up 渡る on Tuesday*). Without such an entry the film gives another reason that's true, *you stayed with this one last week*, or none.

**What may be kept.** Of YouTube the address and our own notes; what its service tells us about a film is asked again or thrown away within thirty days. Of your evening what you did afterwards, never as a reward for watching. For films made for children nothing at all.

**What the rules rule out,** and so the code can't do: a second player, a player smaller than 200 points, something in front of it, a start without your touch, points or a price for watching, an exercise you can't pass by, a search for each learner (the whole app has a hundred a day, and they're the desk's).

**The makers you follow.** New films come in without a search: every channel has a list of its uploads, and asking for it costs one unit of ten thousand a day. So each night the desk's program asks after the channels on the shelves and after those you've said yes to, and whatever is new waits for somebody to watch it. *Your* lists can come in by two ways. The file you fetch from Google holds history, subscriptions and playlists in one, and your device reads it. Signing in to Google with the app would give subscriptions and playlists without a file, but never the history: YouTube's interface doesn't hand that out to anybody, so no MCP server can have it either. And as long as a project is only being tried out, Google lets such a permission lapse after seven days (its refresh token does), and you'd have to give it again every week. So it's the file.

**Two more things under a film.** *Talk about this one:* Asahi, or whoever you've chosen, takes it up with its subject, its words and what you've just done with them, and it ends with half a minute in which you use its phrase yourself. *Five voices:* one pattern, said by five people. From our transcripts of open podcasts we know who says 〜わけじゃない in which second, so five short stretches are played one after another from their makers' own addresses. As long as no lawyer has looked at it, that's for the owner alone.

## 16. Every word shows where it stands

In a text, beside a film, on any page in Chrome: a word shows whether you've met it, are learning it, or have it for today. It's worked out from the record and never kept.

```ts
type HowWell = 'new' | 'met' | 'learning' | 'known' | 'resting';   // changes only when you've done something
type Standing = { well: HowWell; today: boolean };                 // today: one of its cards is asked today
standing(on: Target): { eye: Standing; ear: Standing };            // from the table, for a whole page at once
because(on: Target): { eye: NoteId | CardKey | null; ear: NoteId | CardKey | null };   // when it's touched
```

| | When | How it looks |
|---|---|---|
| for today | one of its cards is asked today, whatever else is true of it | an indigo line under it |
| learning | it has a card, and the interval is under 21 days | the same line in dashes |
| met | no card, but you've looked it up, caught it or had it explained | a fine dotted line in ink |
| new | nothing in the record | plain; with *all*, a thin line over it |
| known | an interval of 21 days or more, or you've said *I know this* | plain |
| resting | you've set it aside | plain |

*Known* and *for today* are two things, because a word can be both: known for a month, and asked again this evening. It counts among the known all the same. So the number over a title never falls because a day has gone by (law 10); it moves when you've answered, looked something up or set it aside.

- **It's the answer to the sixth question.** Whatever is pressed, in the sky or outside it, answers six (what am I, what am I made of, what's inside me, who's like me, where do I live, *have you met me?*). The first five come from the desk's shelf, the sixth from here. On the evening of 24 December no page of the sky answered it yet.
- **Red isn't in the table.** Red is the word in your hand. The lines differ in shape as well as in colour, so nobody has to tell colours apart. One switch with three places: *off · today's words · all.* It starts at *today's words*.
- **Reading past a word changes nothing,** and neither does hearing it. A touch makes it *met*; what makes it *known* is the study engine's question, or your own word.
- **Eye and ear are two.** A word you read easily and have never picked out by ear is known to one and new to the other. Beside a film the ear's standing counts.
- **Small and quick.** Everything on the desk's shelf has a running number there, all five kinds of target and each meaning of a word. The table holds one byte for each: three bits for how well, one for *today*, once for the eye and once for the ear. That's 30 KB for thirty thousand. After an answer only that one is worked out again. Thrown away and made again, it's the same.
- **Several cards, several meanings.** Of a word's cards the weakest speaks, and those set aside only when there's no other. Where nobody has told the meanings of a word apart, as on a foreign page, the best known of them counts; touched, each shows its own.
- **The text isn't touched.** The marks are the browser's own highlights (`CSS.highlights`, in every current browser since June 2025; the app uses them for reading along, `depth.css:3023`). So no letter moves and every place still counts the same. Such a mark can be a line or a tint and nothing else; the four lines above were drawn that way in Chrome's and in Safari's engine on 25 December, and both show them.

**How exact it can be depends on who cut the text into words.**

| Text | Cut by | How good |
|---|---|---|
| articles, stories, cards, podcasts we've written down, our own scenes | the desk, each word with its entry | exact, as far as the desk is |
| any other page, a subtitle, something you paste | the browser and our dictionary, on the spot | of 100 words 78 land on the same entry as the desk's cut, 14 on a longer word around it (読書会 for 読書), 2 on another word, 6 on none |

The second row was measured on 24 December on 156 of our articles, 31,830 words, with the browser's own splitter, the app's rules for endings and the study app's 23,804 words, in Chrome's and in Safari's engine with the same result. Cutting took 5 to 8 milliseconds for a thousand characters, marking 400 words one to four, on this Mac (three runs). On a phone nobody has timed it. So on foreign pages a mark appears only where exactly one entry is left, and that one opens at once. Where several are left, a touch shows them side by side, each with its first line, and you take one.

### How much of this can I follow?

```ts
howMuch(text: Ref, by: 'eye' | 'ear'): { of: number; known: number; due: Target[]; learning: Target[]; fresh: Target[]; minutes: number } | 'no text';
```

It counts the running words that carry meaning, without particles, names and numbers. Under a title then stands: *94 in 100 known · 3 of today's words · 4 minutes.* Where there's no text there's no percentage. A film then says what's true of it: *about N3, by ear · 3 of today's words*, because a person gave the level and the desk marked the words. An article, a podcast episode, a book's chapter and a scene of ours can always be counted.

It orders the shelves (today's words first, three count at most, then whether you can follow it, then taste), answers *something easier* and *something harder*, and stands small in the corner of any page in Chrome.

## 17. Lines you can touch beside a film

The aim is that every subtitle can be touched. How far that goes depends on whose text it is.

| Where the text comes from | What runs beside the picture |
|---|---|
| an open podcast, written down by our server | every line with its second, each word with its standing |
| a file of your own with its subtitles | the same |
| a scene of ours | the same, and in the picture too |
| a film on YouTube whose maker publishes the text or has said yes | the same; the desk has set the seconds once |
| any other film on YouTube, inside the app | YouTube's own captions in YouTube's own player, switched on (`cc_load_policy`). Beside it the words the desk marked in it, with the second and their standing, and the lines *you* have said back or typed |
| the same film on YouTube's own page, in Chrome, with the plug, on the owner's Mac | the line that's on the screen right now, each word with its standing |
| the same for anybody else, until YouTube or a lawyer has answered | title and second, and the line you say or type |

**Why not every subtitle inside the app.** YouTube hands a film's caption file only to whoever may edit the film's captions. An app that uses its player may put nothing in front of it, may not "modify, build upon, or block any portion or functionality" of it and may not obtain data that somebody scraped (read again at the source on 24 December: `captions.download`; the rules for players of 3 December; the developer policies of 6 November). A plug could reach into the player on our own page all the same, since Chrome lets it into frames. We leave that alone, because then our app would do through a side door what it has promised not to do. On YouTube's own page the plug is a pencil in the hand of the one person who sits there: it notes the line that person is reading, into that person's own record. That's an excuse for one, and not for a product. So this row is the owner's alone, no such line goes to anybody else, and none of our shelves is ever filled from there.

**What fills the gap is your own mouth.** You press 今の. The player goes back to the start of the stretch, plays it once more and stops. You say what you heard. The ear writes it beside the film, marked *said by you*, and its words get their standing like any others. You touch what's missing, hear the stretch again, mend it, and the card has the film's own seconds and your line. If you can't speak just now, type it, or take one of the marked words. Whether that teaches more than reading along nobody has shown; test 9 counts whether the right line was kept and says nothing about learning.

**And makers get asked.** The owner reads the letter before it goes. It's one, to the ten whose films stand on the first shelves: may your text run beside your film, with your name and your link? At least one of them publishes its transcripts already.

```ts
interface Rail { source: Ref; by: 'maker' | 'our ear' | 'file' | 'you';
  lines: { from: Ms; to: Ms; text: string; words: { at: [number, number]; on: Target | null }[] }[] }
```

The rail follows the player's own clock: every frame in our player, ten times a second in YouTube's (`getCurrentTime`). The line under the mark is the line 今の keeps.

## 18. The plug for Chrome

It does for any page what Yomitan, asbplayer and Migaku's plug do, and it knows your words. It asks for little: the tab you call it in, its side panel, its own small store, our address. Sites you want it on all the time you allow one by one.

| Part | What it does |
|---|---|
| **on the page** | finds the word under the pointer; cuts what's in view and marks each word's standing; one key catches. On a film page a small *adapter* says where the line stands and what the clock says |
| **the side panel** | our app itself in a narrow frame, opened at this word: the same address, and so the same page, the same record, the same mind, and the dictionary without a network. Over it stand *94 in 100 known* and what you've caught on this page |
| **the worker** | the queue, and two keys for our server |

**Two keys and no more.** One adds to the box and can do nothing else. One reads the table of section 16: running numbers with a byte each, no sentence, no date, no answer. Either is taken back in Me with one touch. More the plug itself needn't know, because whatever is asked or opened in the panel is asked by the app. Chrome gives a page that a plug shows in a frame the storage it has in a tab of its own, provided the plug may go to that address (its page on storage and cookies; to be tried first, before anything else of the plug is built).

**No program on the Mac.** When the app is open in the same browser, it and the plug speak directly: our address stands under `externally_connectable`, and the plug looks who's asking. The page has to speak first, since "it is not possible to send a message from an extension to a web page" (Chrome's page on messages, read on 25 December). But the line it opens, `runtime.connect()`, runs both ways, so along it the plug sends what's new. If it breaks, because Chrome has put the plug to sleep, the page opens it again when it next comes to the front. When the app isn't open, a catch goes to the box on the server, and without a network it waits in the plug. A bridge like Anki's, a program listening on the machine itself, would be one more thing to install, to keep up and to lock against every website that knocks; and since version 142 Chrome asks the user before a site may knock at all.

**A catch** is the word or the marked text with its whole sentence, the page's title, its address with the line in it, so that the card opens the page at that line, and on a film the second. Its number is made from the device and a count, so sending it twice makes one. A small *kept* appears in a corner, and nothing covers the page.

**Help on the line** stands in the panel and comes from the app, in our order: easier Japanese first, English after a second touch, written by the mind and marked as such. That's our second subtitle.

**Sound** only where the source allows it: a podcast's page, a file of your own. After one click for that tab the plug holds the last forty seconds. The worker can't record and is put to sleep, so a hidden page of the plug does it (`tabCapture` with an `offscreen` document, two permissions more, asked for when you first want sound). What's kept goes straight to the app in the same browser, as text along the same line, because Chrome carries only JSON there. When the app is closed, the words go to the box and the sound waits in the plug until the app is open. It stays on this Mac and never passes through our server.

**Adapters are data.** A site's adapter is a short list (where the line stands, which clock), and it comes from our address without a new version of the plug, since Chrome's rules allow data and forbid programs from outside. Each has a page that's looked at every night. After three presses in a row without a line it reports itself, and you're offered to type instead.

**Netflix, Prime, Disney+: off.** The same code could show Netflix's lines, and others sell that. Netflix's terms of 10 April 2026 forbid to "insert any code or product or manipulate the content of the Netflix service in any way", and it's the learner's account that's at risk. So there it stays with title, minute and your own line. On the owner's own Mac that's for the owner to decide (decision 24).

## 19. Two sheets for a mind

What our own mind is told, and what another AI may read if you let it, is the same thing in the same form: two sheets, written by code, read only.

```ts
interface LearnerCard {              // each night and after each sitting; about 1,500 tokens
  form: number; at: Ms;
  level: { set: Level; reads: Level; hears: Level; says: Level };           // the slider, and what the answers show
  hot:    { on: Target; why: 'failed' | 'looked up' | 'caught' | 'slipped' | 'missed by ear'                    // a film, a podcast, the round
                          | 'missed in a game' | 'missed on a paper'; times: number; last: NoteId }[];          // ten
  pairs:  { on: Target /* a contrast */; times: number; last: NoteId }[];                                      // five
  avoids: { on: Target; read: number; last: NoteId }[];                     // read often, never said; three
  due:    { today: number; on: { is: Target; card: CardKey }[] };           // ten of them by name
  hand:   { on: Target; what: 'a stroke missing' | 'order' | 'another sign'; times: number; last: NoteId }[]; // three
  wishes: { said: Ref; note: NoteId }[];
  days:   { usually: string; minutes: number };
}
interface Now {                      // put last, anew for every turn; about 300 tokens
  room: Id; place?: Place; letters?: string; on?: Target;
  line?: { source: Ref; at: Ms; text?: string };                            // where the podcast or film stands still
  card?: { on: Target; phase: 'asked' | 'shown' };
  last: { on: Target; right: boolean; help: boolean; took: Ms }[];          // five
}
```

- **While a card is still being asked, its answer isn't in here.** So nobody can let it slip. A hint is a door of its own, and whoever takes it has had help.
- **Every line names the note or the card it rests on.** *How do you know?* opens that evening.
- **Games, papers and films write the same note as everybody else** (*missed*, on this target, there), so none of them needs a wire of its own to the talk, the round or the stream.
- For other AIs both sheets are resources of our MCP server, `learner://card` and `learner://now`, beside `learner://today` and one page for each word. Reading is one permission, proposing another. `now` is off until you switch it on, because it shows where you are.

## 20. A spoken turn, step by step

Five parts, each behind its own socket, so that any of them can be changed without the others, and our own check between mind and voice:

```ts
interface Ear    { hear(sound: AsyncIterable<Sound>): AsyncIterable<{ words: Heard[]; final: boolean }> }   // Heard: letters, seconds, how sure
interface Timing { at(sound: Sound, heard: Heard[], usual: Ms): 'go on' | 'nod' | 'your turn' }   // on the device; `heard` comes back from the ear
interface Mind   { begin(card: LearnerCard, now: Now): Turn }
interface Turn   { add(piece: Heard[] | Sound): void;                    // while you speak, so that it can think along
                   answer(): AsyncIterable<Line | DoorCall>;             // when it's its turn
                   cut(line: LineId, words: number): void }              // you cut in, and this many words had been heard
interface Check  { pass(line: Line): Line | null }                       // reading, level, doors, quotations (section 21)
interface Voice  { say(line: Line, who: Face): AsyncIterable<{ sound: Sound; words: { n: number; at: Ms }[] }> }   // the four agreed voices, nobody else's
interface Judge  { look(said: Ref): Promise<Proposal[]> }                // beside the talk; nobody waits for it
```

| When | What happens | Where |
|---|---|---|
| while you speak | your sound goes to timing and ear, and what the ear has heard goes on to the mind and back to timing; your words appear about half a second behind, marked *heard* | device, server |
| 0.3 s after your last sound | the face nods, and on the Mac there's a small うん or へえ from a shelf of clips. If you were only looking for a word, that's what a listener would do, and the wait goes on. On the phone it stays with the nod, because a sound there would shut the microphone on you | device |
| your own usual pause | *your turn* is decided: by the pause, by whether the sentence can end there, by how long you usually think. Eight seconds of silence can be thinking | device |
| 1.2 s after that, nine turns in ten | the first real words: a first sentence that needs no large model, checked for reading and level, spoken in the chosen voice | server |
| after that | the thought-through part, as it comes | server |
| you cut in | silence within 0.3 s, and the mind is told up to which word you heard it | device |

These are aims. On paper the parts add up to 1.2 to 1.9 seconds, and nobody has timed them from Japan. They're measured before step 4 begins. Step 4 has passed only when, in a hundred turns from Japan, ninety began within two seconds of the moment the turn was decided, and every one of twenty interruptions was silent within 0.3. Every build after that is measured again, with the device and the network noted.

- **On the iPhone, in the browser, you take turns.** While one of our lines plays the microphone is shut: open, it has made the page's sound crackle (WebKit 326286), and Safari's own ear goes deaf after its first use (321436), so ours runs on the server. On the Mac you can cut in from the start.
- **Voices that listen while they talk** are quicker: the first of them answered after about half a second. They speak only as themselves, and Google's live models answer in sound and in nothing else. That would break the agreement on four voices, so none of them can be the *voice*. A model that hears your sound and answers *in writing*, as OpenAI's realtime one can, fits the socket of the *mind* and is tried there. Google's stay out of anything a minor could use, because its terms say so.
- **When the line is bad:** live, then taking turns, then a voice message, then writing. The same talk, the same person, nothing lost; what you said waits on the device.
- **What a talk costs** in these parts: about 28 cents for ten minutes, by the price lists of 22 December.

## 21. What's said, and what counts

The mind may be as lively as it likes, because it stands on the other side of one wall:

```text
 what you said or wrote, letter for letter ──► kept as yours: no model may write there, and you can erase it
        │ read
        ▼
 the mind and the judge ──► proposals: a slip · a better line · a card · a door · a page
        │ signed: who, which version, how sure
        ▼
 code asks four things:  is this door on the list?          do the letters it quotes stand in what you said?
                         does the entry exist?              does the reading agree with the entry?
        │ yes                                     │ no
        ▼                                         ▼
 a button, a line to mend, a catch in the box     struck out and counted; nobody sees it
        │ you touch it
        ▼
 a note in the list beside the engine ─ ─ ─ ─ ─ ✕ ─ ─ ─ ─ ─►  a date
                                                              ▲
 the study engine's own question, answered without help ──────┘
```

The second question is there because of a real case: the speaking room of today keeps a typed line in the *tutor's* wording (`speak.js:668` and `:696`), and a word the learner never wrote can end up on their list of misses (`modules/voice.mjs:243–266`). So a quotation that doesn't stand letter for letter in the learner's own line is thrown away, together with whatever rests on it.

**When a slip counts as a slip:** when the learner has mended it, agreed to it, or made it twice on different days, and whoever found it has passed test 10. Until then it's something to try again. It may steer the talk and tomorrow's round, and it never changes a card.
