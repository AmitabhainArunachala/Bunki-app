# Faults in the study cards

`node scripts/sweep-decks.mjs` reads the six shipped decks (8,576 words, 10,868 cards) and names every card with raw code, an
empty meaning, a reading that does not belong to its spelling, a twin, cut-off English, a sentence without its word, or a kanji
without its reading. What is certain is mended in [`decks/corrections.json`](../../decks/corrections.json), one row per
change with its reason; `node scripts/deck-corrections.mjs` lays the rows over the shipped files. No id is ever changed there, so
no review date moves.

| Fault                                         | Before | After |
| --------------------------------------------- | -----: | ----: |
| Raw code in a meaning                         |      2 |     0 |
| Raw code in a note on the back                |     13 |     0 |
| Kanji without its reading                     |      5 |     0 |
| Reading that does not fit its spelling        |      3 |     3 |
| Empty meaning, twin, cut English, no own word |      0 |     0 |

The seventh deck, `context-dense` (323 cards), has another form and is not in the script; one look at it on 25 December found no
raw code, empty meaning, misfit reading, twin or missing word. The 578 grammar cards were looked at for raw code only: none.

The sweep judges form, not sense. Four more words were wrong in sense or spelling and were found by reading: 隔てる, 摩る (stood as
摩する), 取り分け (stood as 副) and 兆し (stood as 兆). So was one reading, 1日 in 1日8時間 (いちにち, not ついたち).

## What needs a person

| Deck        | Card                                              | What is wrong                                                                                                        |
| ----------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| n2          | `nn-2d52ab926d`                                   | Headword `こうよう もみじ`: two readings of 紅葉 on one card. The sentence uses もみじ. Choose one.                  |
| n2          | `nn-cedff0a527`                                   | Headword `しかく しかくい`: a noun and an adjective on one card. The sentence uses 四角い. Choose one.               |
| kotoba-mcd  | `km-212-m03`                                      | 競い in 競い合い has きそ; right is きそい. Needs a rule in `decks/kotoba-mine/source` and a rebuild.                |
| kotoba-mcd  | `km-271-m04`, `km-030-m04`                        | 1人 has にん; right is ひとり. The same rebuild.                                                                     |
| n2          | `nn-80df7355d2-72b2c650`                          | The box that opens on a tap still reads 1日 as ついたち: `tokens.json` holds it (the Study dictionary: not checked). |
| n1          | `nn-8f362355ae`, `nn-29cc6605a6`, `nn-59c17c72e4` | No bundled recording under the mended spellings 摩る, 取り分け, 兆し; the old ones are 摩する, 副, 兆.               |
| n2, n1, own | every card in `decks/corrections.json`            | Nihongo Study's own list still has the old text. Mend it there too; then the rows here can go.                       |
