# The word page

One page for one word: everything today's dictionary entry says, plus what the app knows and does not show. It is meant to replace the entry. A word with a finished card in `cards/` gets its pictures; every other word acts itself out in type.

```
export BUNKI_APP_FILES=<a full copy of the app>      # only needed in a sparse checkout
python3 -m http.server -d $BUNKI_APP_FILES/prototypes/corridor 8741 --bind 127.0.0.1
node design/studio/entry/read.mjs  --app http://127.0.0.1:8741 --out <facts> 上がる 傾く
node design/studio/entry/page.mjs  --facts <facts> --out <site> --brush YujiBoku.woff2 上がる 傾く
node design/studio/entry/check.mjs --facts <facts> --site <site> 上がる 傾く
```

- `read.mjs` opens today's entry in the running app and writes down every line it shows. `<word>.txt` is that list, `<word>.json` the same facts by kind. Keep both out of the repository.
- `page.mjs`, `page.css`, `page.js` are the page. There is one layout for all words.
- `moves.mjs` holds the ways a word can act out its meaning in type. A word no move fits gets `rest`.
- `check.mjs` fails if a line of the old entry is missing from the new page. Run it on every word.

## Rules it keeps

- An empty part is filled from the app's own data and nothing else: its sentence bank, its dictionary, its kanji records.
- Sentences the app marks as doubtful or grim stay out, and so do news lines. Each source is credited on the page.
- When two words share a spelling, the app hides the sentences of both, because it cannot tell which one is meant. So does this page, until someone has read them and listed them in `read-by-hand.json`.
- A word the dictionary does not have says so in "Word by word".
- Red marks the studied word and nothing else.
- What the old entry shows without a tap stays on the first screen. A count on 25 December of the best route to ten facts on each of the four words found five of 40 slower on a phone and one on a Mac. All are fixed but one: 値段, under the first kanji of 値上げ, is a swipe down on a phone.
- Gold leaf stands behind a word only where it says something: a step, a wall. The words are listed in `GOLD` in `page.mjs`.

## Known faults

- "Word by word" gives 一方 as "one" in 上がる一方だ. The fault is in the app's own data.
- The study buttons save nothing yet, and the page is silent: no recordings have been made for it.
- Not looked at on a real phone yet.
