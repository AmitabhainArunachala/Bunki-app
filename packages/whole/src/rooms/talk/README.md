# The talk

One room where a learner talks with somebody, out loud or in writing (plan step 4; contracts sections 20 and 21).
This is the scaffold: the turn runs from end to end against stand-ins. No model, no outside call, no sound.

## Calls

- `turn.ts`: `begin(device, mode, usual)`, `step(state, event)` gives `{ state, effects }`. Pure: every event carries its own
  moment, so no clock is read. `CLOCKS` holds the aims (nod 0.3 s, silent within 0.3 s, first words 1.2 s, limit 2 s).
  `run(start, events, by?)` keeps every step; `faults(log)` lists what a run may never show.
- `sockets.ts`: `TalkReads`, all the talk reads: `TalkParts` (ear, timing, check, voice, judge, and `begin(now)`, a new turn
  of the one mind), the place of a line of ours, a stopwatch. The sockets themselves are in `host/talk.ts`. `parts` hands
  in the one mind; the other five stand in.
- `mend.ts`: `oneLineToMend(own, proposals)` gives one line to mend, the rest for one page, and how many were struck out.
- `room.ts`: `talkRoom(reads)` gives a `Room`; `send(event)` drives it. The learner's own words go to the host with the note
  (`said`), which keeps them apart; the note itself holds only a pointer to them and the place of our line.

## What the machine knows

- Silence that is meant (`pass`) is noted as `silence-meant`; a long wait with a live microphone is `no-answer`; a
  microphone that gives no sign of life for 2 s is `mic-dead`, and the talk goes on in writing. Three different notes.
- Being interrupted: on the Mac a sound while our line plays gives `hush` within 0.3 s and `cut(line, words heard)`.
  On the phone the microphone is shut while a line plays, so you take turns.
- A typed line is a turn in either mode, with no nod. At the end: `mend`, one line, then `ended`.

## May import

The core's types, `../../host/types`, `../../host/talk` and its own files. No other room, no storage, no clock.

## Wraps or replaces

- `prototypes/corridor/speak.js` and `speak-core.mjs`: the speaking room of today. Replaced in step 4.
- `prototypes/corridor/modules/voice.mjs`: its list of misses can hold a word the learner never wrote. `mend.ts` throws away
  any quotation that doesn't stand letter for letter in the learner's own line.
- `prototypes/corridor/modules/voice-layer.mjs`: the one player. Kept; the room reaches it only through `host.play`.

## Comes in step 4

The real ear, mind, check, voice and judge behind the sockets; clocks measured from Japan; the usual pause learnt per
learner; the tray of three things; the shelf of nod clips on the Mac; the step down on a bad line; the page of the rest.
