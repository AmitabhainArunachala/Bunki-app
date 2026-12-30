# Where the kanji module begins and ends

Kanji is to become one module with two doors: one inside Bunki and one that stands alone. For that it has to be known
which files are the module, what they may borrow from the rest of the app, and through which methods the two speak to
each other. This paper says it for a reader; [`boundary.json`](boundary.json) says the same for a machine.

The study record is not the module's. There is one record and one scheduler, and both belong to Bunki. The module reads
a card through the port and starts one through a single method, `lightStarInFsrs`. Its practice marks are kept apart, on
the device, under a name of their own, and they never move a day of review.

## The files of the module

Paths are counted from `prototypes/corridor/`. The folder `poster/` belongs to the module whole. The other files lie
where they have always lain; a file that is moved out of the old main file and belongs to kanji joins this list in the
same change.

| File                                                                     | What it is                                                                              |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `poster/poster-app.mjs`                                                  | The Wall: its screen, menus, search and the panel of a chosen kanji                     |
| `poster/poster-canvas.mjs`                                               | Draws the Wall and finds the kanji under a finger                                       |
| `poster/poster-data.mjs`                                                 | The Wall's kanji and their orders, what the record says of each, and the practice marks |
| `poster/poster-practice.mjs`                                             | The Atelier: reading and writing one kanji by hand                                      |
| `poster/poster-games.mjs`                                                | The four games of the Wall                                                              |
| `poster/poster.css`                                                      | The look of all of these                                                                |
| `modules/kanji-doors.mjs`                                                | The doors that lead from Bunki's screens into the module                                |
| `modules/kanji-sheet.mjs`                                                | The page of one kanji                                                                   |
| `modules/stroke-player.mjs`                                              | Shows how a kanji is written; the one authority on stroke order                         |
| `modules/kanji-parts.mjs`                                                | The parts of a kanji and the forms of a radical                                         |
| `modules/shape-labels.mjs`, `modules/shape-families.mjs`                 | How a part is named, and which kanji share a shape                                      |
| `modules/radical-index.mjs`, `modules/radical-room.mjs`                  | The 214 radicals with their kanji, for the finder and the pages                         |
| `modules/kanji-example-words.mjs`                                        | Example words for a kanji, made by a tool and not edited by hand                        |
| `kanji-course.js`                                                        | The written kanji course: its units and the steps of a lesson, without a screen         |
| `kanji-family.js`, `kanji-structure.js`                                  | Families of kanji, and how one kanji is put together, without a screen                  |
| `skip-core.js`, `skip-ui.js`, `skip-ui.css`                              | Finding a kanji by its shape code (SKIP)                                                |
| `kanji-world-encounter.mjs`, `kanji-world-encounter.css`, `kanji-world/` | The one picture lesson of 門: `rajomon-content.json` and `rajomon-r1.png`               |

Still in the old main file, `corridor.js`, are the finder, the screens of the course, the family and structure panels and
the writing room. They belong to the module and are to move.

## What it may borrow

The list `shared` in `boundary.json` names every file the module may load that is not its own: the tables of kanji,
strokes, radicals and words, two helpers for kana and for related words, the two files that say what a kanji means
inside a word, the brush's ink, and the names and sounds of the Living World. The old main file is never on it, nor is
any file of the ring of modules that import the main file.

## The port

`posterHost()` in `corridor.js` gives the Wall these 16 methods. The Wall asks for nothing else, except at the places
named below.

| Method                   | What the module gets from it                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `getAllKanji`            | The app's record of every kanji, each with its classical radical                             |
| `getRadInfo`             | The table of the radicals                                                                    |
| `loadRadicalIndex`       | The full index of radicals, fetched when it is first asked for                               |
| `openRadical`            | Opens the page of a radical                                                                  |
| `loadKanjiStructure`     | The parts of kanji as drawn, fetched when they are first asked for                           |
| `getAllWords`            | The app's words                                                                              |
| `getWordCount`           | How many words hold a kanji                                                                  |
| `getWordsForKanji`       | A few short words with a kanji, the easiest first                                            |
| `findReadingDistractors` | Wrong readings for a quick question                                                          |
| `learnerLevel`           | The level the learner has set for the whole app                                              |
| `isKept`                 | Whether a kanji or a word is saved                                                           |
| `getSrsRec`              | The review card of a kanji or a word, to read                                                |
| `getKanjiStanding`       | Of one kanji: saved, started, resting, its card, and whether it waits today                  |
| `lightStarInFsrs`        | Saves a kanji and starts its card, by the same way as every other Save. The only one writing |
| `openEntry`              | Opens the page of a kanji or a word                                                          |
| `openLivingWorld`        | Opens the Living World on a kanji or a word                                                  |

With `openEntry` goes a duty of the host: the page lies over the Wall, and when the learner steps back out of it, the host
opens the Wall again as it was, `open({ restoreSnapshot: true })`. The Wall does not watch for the page to go.

## What crosses the boundary today

- `poster/poster-app.mjs` loads `corridor.js` itself, late, to open the writing room (row W01 of the scoreboard).
- The same file reads the sky's global name, `window.__SKY__`, at six places (row W02).

Both are to go through the port. Then the Wall can stand in a page of its own.

## How this paper stays true

The check `scripts/prototype/kanji-checks/P01.mjs` reads both papers and the code: every listed file is on disk, every
file of the module's folder is listed, a module named for kanji is on one of the two lists, and the port is what
`posterHost()` returns. It runs in the required check. Whoever adds a file to the module or a method to the port adds it
here in the same change.
