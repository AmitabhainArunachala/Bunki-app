# rooms/study

The study room: a shut door with only the card. It asks through the host and through nothing else.
It sees no date, makes no grade and writes nothing.

## Calls

- `createStudyRoom(reads: StudyReads)` gives a `StudyRoom` (a `Room` with `idle()`).
  - `reads.next()` gives the next card as the study engine hands it out, or `null` when the pile is through.
  - `enter` says _One moment_ and starts the pile: `next()` → `host.ask(question)` → what came back, in English and Japanese.
  - `exit()` stops asking and returns the card in hand as `focus`.
  - `idle()` resolves when the pile is through or the room was left (for the shell and for tests).
- At the end one button, Back, calls `host.leave(exit())`.
- `studyManifest`: what it replaces and its plate (aims, not measured yet).

## What it does when things break

A host that cannot ask: the room says that nothing was counted, asks no further card and invents no answer.

## May import

`../../core/types`, `../../host/types`, its own files. No other room, no engine, no storage.

## What of the app it replaces

`prototypes/corridor/modules/study-host.mjs`, the study screens inside the big file. The engine behind them
(`client/engine.mjs` of the study project) stays what it is and is reached only through the host.

## Steps

- 0.3: the scaffold stands, with invented cards: the shell hands `next` in from the study part (`src/parts/memory.ts`).
- 2: a half-finished answer travels in `Return.attempt` and reopens halfway; the next card lies painted before
  the grade; an answer given without a network counts once.
- The question goes to the host as it came. A copy of it, or one with the same name, moves no date.
