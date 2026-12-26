# The brush library

Ten Japanese masters, whole copybooks, cut into single letters: the brush for the big word on a card. The letters are the scans themselves. Nothing is redrawn, thickened or generated.

8,998 letters, 1,511 different characters. With the single cut-outs in `library/hands/` they can letter 3,444 of Bunki's 7,693 words with kanji, 3,129 of them in one master's hand, and for about 2,000 there are three or more hands to choose from. `studio.mjs hands` counts it again.

![The same letters in all ten hands](hands.webp)

## Use it

```
node design/studio/studio.mjs hands 夕立                      who wrote it, and one picture of every version
node design/studio/studio.mjs hands 夕立 --take maki-ryoko --to design/studio/cards/夕立/art
```

The second line writes that master's letters as cut-outs: black ink on nothing, about 850 pixels, ready to lay on a picture. Then put his id in `hands` in `card.json`, and the page credits him.

## Which shape a letter has

These men wrote before the spelling reform of 1946, so some letters aren't in the shape a learner knows. Every letter is marked in [`index.tsv`](index.tsv):

| `form` | Means | May it spell the word? |
| --- | --- | --- |
| `same` | The shape modern print uses | Yes |
| `rough` | The same shape, with a small flaw from the woodcut or the scan: a hair, a tick, white flecks | Yes, once you've looked at it large |
| `old` | The older form: 國 for 国 | No, unless the page says so |
| `variant` | A brush habit a learner may not know, or may take for a mistake | No |

`hands` puts the `same` letters first, then the `rough` ones, and draws the others pale.

## What is here

| | |
| --- | --- |
| `sheets/` | The letters, fifty to a picture, every pixel as scanned |
| `index.tsv` | One line a letter: whose, which, its modern form, where it lies on its sheet, and the page of the book it came from |
| `books.jsonl` | The ten books: the library's number for each, and how its pages are laid out |
| `seen.tsv` | What was found by eye: letters left out because a stroke is lost or dirt shows, flaws and shapes to mark, and what to clean. `wipe` 0.01 drops loose specks smaller than 1% of the ink. +0.01 first puts back what the cutter had taken out, for a letter that lost a real stroke |
| `thousand.tsv`, `sase.tsv` | The texts the letters are named from |
| `cut.mjs`, [`../lib/copybook.mjs`](../lib/copybook.mjs) | The cutter: `fetch`, `cut`, `sheets`, `pack` |

Names, dates, terms and credits are in [`../library/hands.jsonl`](../library/hands.jsonl), one record a master. All ten books are at the National Diet Library, which marks them out of copyright.

## How a letter gets in

1. `fetch` brings the pages, slowly, one at a time. They stay out of git.
2. `cut` finds the printed frame and takes it out, finds the grid, and gives each square its own strokes. It names a page by matching it against the whole text, so a page scanned twice or missing shows itself.
3. `sheets` draws every cut with its name under it. Somebody looks at every one, and writes what is wrong in `seen.tsv`. Look twice: once along the book, to see the hand's habits, and once along the character, with all the masters side by side. The second look finds the habits the first one got used to. Leave out only what is ruined: a hair or a fleck is old print, and gets `rough`.
4. `pack` writes `sheets/` and `index.tsv`. Run twice, it gives the same files.

To add a book: a line in `books.jsonl`, a record in `library/hands.jsonl`, then the four steps. Its maker must be Japanese, and its terms read on the holder's own page.

## What it can't do

- **No kana.** The text is Chinese, so its letters are kanji only. For kana there are the single cut-outs in `library/hands/` and one licensed brush typeface.
- **Some everyday characters are missing.** The masters wrote 國, 學 and 氣, the old forms, so nobody here has 国, 学 or 気, and the texts don't hold every character. `hands <word>` says what's missing.
- **Regular script only**, which is what a learner can read.
- The life years of Sase Tokusho and Nakabayashi Gochiku don't come from their books' pages, and none were found for Hisanaga Kiei. `not_sure` in `hands.jsonl` says what else is open.
- **The scans are pure black and white,** so a dry brush shows as specks, not as grey.
