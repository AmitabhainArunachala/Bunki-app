# Bunki design: the one folder

Everything about how Bunki looks starts here: the bar, the owner's taste, the works and tools, the cards, and every look
tried before. If it is about looks and it isn't here, this page links to it.

## Where to start

| You want to                                          | Open                                                                                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Know how a screen must look                          | [`target/`](target/README.md): the approved look, set by the owner. It outranks every older look.                                                      |
| See what the owner likes and turns down, in pictures | `~/.dharma/bunki/taste/` on the owner's Mac. His own words and their pictures are private and never go into this repository.                           |
| Make, judge or improve a word card                   | [`studio/`](studio/README.md): the card factory. Use the skill, `/make-word-card 夕立`.                                                                |
| Find a brush hand for a word                         | `node design/studio/studio.mjs hands 夕立` shows every master who wrote it, side by side. The whole library: [`studio/brush/`](studio/brush/README.md) |
| Find a real Japanese work for a word                 | `node design/studio/studio.mjs see rain night`, or `find 雨`                                                                                           |
| Run the older automatic checks on the world scenes   | [`canon/`](canon/README.md)                                                                                                                            |
| See what was tried before, and why it was left       | [`archive/`](archive/README.md): history, not guidance                                                                                                 |

[`DESIGN-LAW.md`](../DESIGN-LAW.md) stays at the top of the repository, because the app's checks read it there. It holds
the learning laws, the ban list and the legibility floors, which no look may break.

## What outranks what

1. The owner's newest word.
2. [`target/README.md`](target/README.md) for looks, and `DESIGN-LAW.md` for learning, legibility and the ban list.
3. The owner's reactions (kept privately, see above) and his picks between two pictures, the newest first.
4. The studio's lessons.
5. Everything in `archive/`, which is only a record.

## Keeping it one folder

- New design work, references and mock-ups go in here, not in `docs/`.
- A new look replaces an old one by moving the old one into `archive/`, with a line in its list. Nothing is deleted.
- When the owner reacts to a picture, his words go that day into `said.jsonl` in `~/.dharma/bunki/taste/`, with the picture he was looking at.
  This repository is public: only the decision goes in here, in plain words and without a quote.
- Searches skip `archive/` (see [`.ignore`](.ignore)), so an old look doesn't turn up as guidance. To search it, name it: `rg WORD design/archive`.
- Every borrowed picture, letter or text carries its maker, holder, terms and page.
