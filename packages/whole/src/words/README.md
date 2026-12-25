# words: finding a word

The inner ring's part that says _which_ word, kanji, part, pattern or contrast is meant. Where it stood is `core/place.ts`. Pure: no storage, no screen, no clock of its own, no sound, no call to anywhere.

## Calls

| Call                                           | File                         | What it does                                                                                                                                       |
| ---------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lookupCapture(resolved, at)`                  | `lookup.ts`                  | ticket 1-01: what was resolved goes in, both payloads come out (the engine's look-up and the app's evidence line)                                  |
| `sentenceRound(text, at)`                      | `sentence.ts`                | the sentence a letter stands in                                                                                                                    |
| `word`, `kanji`, `part`, `pattern`, `contrast` | `target.ts`                  | ticket 1-08: the five kinds of `Target`; a contrast's sides stand in alphabetical order; a grammar point's short name to `pattern:<name>` and back |
| `names(list)`, `admit(name, known)`            | `target.ts`                  | the door: a name nobody knows is refused and kept as it came                                                                                       |
| `findWord(dictionary, touch)`                  | `find.ts`                    | `sure`, a `choice` when it is unsure, or `unknown`; never the bare spelling, never the first row                                                   |
| `wordNumber(fromText, fromIndex)`              | `number.ts`                  | one answer for the two ways of finding a word's number: `agreed`, `one-way`, `apart` (the text answers, the difference is handed on), `unknown`    |
| `wordId`, `kanjiName`, `partName`              | `adapters/identity.ts`       | the names, made by `packages/domain/src/identity/index.ts` and by nothing else                                                                     |
| `fromApp(app)`                                 | `adapters/app-dictionary.ts` | the app's index rows behind the `Dictionary` interface                                                                                             |

## May import

The core and `packages/domain/src/identity`; nothing else. The app's dictionary reaches into screens, so the shell hands it in.

## What it wraps or will replace

- `prototypes/corridor/corridor.js`, `noteEncounter`: its working-out becomes `lookupCapture`; the caller stays.
- `prototypes/corridor/modules/capture.mjs`, `encounterPatch`: the evidence line here is a stand-in for its patch.
- `prototypes/corridor/modules/dictionary.mjs`, `dictionaryRowsForForm`: wrapped by `fromApp`, not rebuilt.

## Its own words

`Entry`, `Dictionary`, `Touch`, `Finding`; `WordNumber`; `Resolved`, `Capture`,
`EvidenceLine`; `Names`, `Admitted`, `Of<K>`.

## Steps (each open piece is an `it.todo` in `packages/whole/test/words`)

- **Step 1:** recorded touches against `noteEncounter`, byte for byte; the three places that
  lose the span; all 220 grammar points; the first forty contrasts from `lexical-relations.mjs`; the type moves to
  `packages/domain`; the engine's key as the second way of finding a number.
- **Step 2:** a lasting number for each meaning; four gates in one line stay four look-ups in the study engine.
