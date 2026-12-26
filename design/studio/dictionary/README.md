# Dictionary entries

One page per word: the art card and the whole dictionary entry in one piece. Every line on it says where it came from.

## The parts

| File | What it does |
|---|---|
| `words/<slug>/` | What was written for one word: `word.json` (the word and its dictionary number), `notes.json`, `steps.json` (word-by-word notes), `page.html` and `page.css` (the pictures), `crops.json`, `reviews.jsonl` (what people decided) |
| `gather.mjs` | Finds real sentences and counts for a word |
| `compile.mjs`, `schema.mjs`, `review.mjs` | Facts, notes, sentences and people's decisions become one entry in the `bunki.entry/2` format |
| `render.mjs`, `page.css`, `tokens.json` | The entry becomes a page |
| `mount.mjs`, `shadow.mjs` | Draws it into a shadow root, wherever it stands |
| `alone.mjs`, `study.mjs` | What a page of its own adds: the player, the cards, the practice |
| `art.py` | Cuts the pictures; a word's pictures together stay under 1.33 MB |
| `build.mjs` | Builds everything |
| `check.mjs`, `walk.mjs` | Checks everything |
| `desk.mjs`, `pull.mjs` | The review desk for teachers, and taking their decisions in |
| `sample.mjs` | An invented entry for the checks. It is not for learners |

The finished entries join the app when it is built; none of them is in this repository. Facts, compiled entries, pictures and recordings stay outside it, in `~/.dharma/bunki/word-pages/` (or the folder named by `BUNKI_DATA`).

## Build and check

```
node design/studio/dictionary/build.mjs            all words, or name them
node design/studio/dictionary/check.mjs            sources, contrast, pictures, recordings, weight: about a second
node design/studio/dictionary/check.mjs --links    also asks every museum and source for its page
node design/studio/dictionary/check.mjs --browser  also opens every word at 13 widths in three browsers and listens
```

`BUNKI_APP_FILES` names a full copy of the app when this checkout has only part of it. `tools/dictionary-entry.test.mjs` runs the same checks on the invented entry, and shows each of them a planted fault.

## Rules

- A text without a source record cannot be shown. How many texts come from a named source, and that AI wrote the others, is said once, at the entry's end.
- A person's words win over any rebuild. When the draft under them changes, the review desk shows both.
- A line without a recording in the word's approved voice stays silent. No machine voice stands in for it.
- One word, its text and its pictures are at most 1.5 MB before any sound.

## Joining the app

`build.mjs` writes `site/`, which the app serves as `word-entries/`:

- `index.json`: the words that have an entry, with their dictionary number and reading
- `shared/`: `mount.mjs`, `entry.css`, `fonts.css`, the same for every word
- `<slug>/`: `entry.json`, `art/`, `voice/`
- `works/`: the uncropped pictures, loaded only when somebody looks closer

The app calls `mount(host, word, app)`. The comment at the top of `mount.mjs` lists what the app may offer. The entry only shows and speaks: sounds go through the app's own player, and cards, marks and practice are the app's own buttons. It never writes to the study record.

On a page of its own (`<slug>/index.html`) the entry keeps cards and practice in that browser. Their dates come from the app's own `srs-days.mjs`.
