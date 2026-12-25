# The road to every word

A plan for the owner to say yes or no to. Nothing beyond six trial cards has been made, and no batch starts without the owner's word.

> **Changed by the owner on 25 December 2026.** The art cards are to replace the dictionary cards and carry everything they hold, plus more, “in all of them”. This plan was written before that. It keeps the full entry on a separate plain page in the app, and it gives a made page only to words with an idea. Both need working out again. See [`HANDOFF.md`](HANDOFF.md).

## How many words

| | Words | |
| --- | --- | --- |
| In the sky | 7,692 | N5 553, N4 535, N3 1,836, N2 1,489, N1 2,274, no level 1,006 |
| With a lead in the museum shelf | about 2,600 | Their kanji or English turns up in a work's title or notes. A lead, not a picture. |
| Written only in kana | none in the sky | The dictionary has 5,739, 866 of them with a level. ゆっくり and まで are here. |

`sky.json` holds one row more than the count the app shows.

## Three kinds of page

- **Every word, from the first day: `plain`.** Reading, meaning, use and sentences, finely set by the app from data it already has. No agent, no cost for each word, no made-up idea. This is the app’s own word page.
- **Words with an idea but no picture: `letter`.** Type alone acts the meaning out, as ゆっくり tries to. The likely home of most verbs, adverbs, grammar and abstract words. It scored lowest in the trial, so it needs the most work before it is made in numbers.
- **Words a real Japanese work acts out: `picture`.** 迷う, 矛盾 and 夕立. A guess, not a count: several hundred of the 2,600 leads, perhaps a thousand.

A word moves up when someone has an idea for it. It never waits blank, and it never gets a filler picture.

## What a card costs

| | First round, five cards | Second round, three cards rebuilt |
| --- | --- | --- |
| Plan and make | 585,000 tokens, 13 minutes, two agents | 318,000 tokens, 8 minutes, one agent |
| Judge | 1,232,000, three judges, twice | 166,000 for one design judge. The facts judge wasn’t counted; about 200,000 going by the first round |
| Mend | 308,000, 11 minutes | by hand, not counted |
| **One card** | **about 2.1 million, measured** | **about 0.7 million, partly estimated** |
| Blind comparison with another page | not done | about 330,000 more for two judges |

The second round started from words that already had a plan. 五つ, a new word, took 369,000 tokens and 14 minutes to plan and make, and 311,000 for its facts judge, so a new word comes to about 0.85 million with a design judge. One mending by an agent would add up to 0.3 million. The cheaper versions won every blind comparison between AI judges, and the owner still preferred an earlier page, so cost is measured here and quality isn't.

About 0.17 to 0.2 million of each agent's count is what this workspace loads before any work starts. A lean terminal should spend far less, and that is the first thing to measure there. Pictures come from the shelf with `studio.mjs fetch`, or by hand in a browser where a museum’s picture host is closed to the workspace.

At this price every word would still come to more than 5 billion tokens. So not every word gets a made page, only those with an idea.

## The order

1. **Now: the owner looks at three whole pages** beside 水面: 夕立, 迷う and 矛盾, all after the review of 23 December. 五つ, ゆっくり and まで are held back until each has a picture that says the word.
2. **Ten.** Chosen to be unlike each other, from words learners meet first. In a lean terminal, with one facts judge and one design judge. Measures the true price of a new word.
3. **Fifty.** N5 and N4 words with the strongest leads, a quarter of them `letter`. Halfway, remake five without the library and let the owner compare blind, in both orders. If the library doesn't win, fix it before going on.
4. **Two hundred.** Then decide from what the numbers say.

Words that belong together (a kanji's family, look-alikes, pairs) are planned in one sitting, so that they differ on purpose.

**Stop a batch when** the owner turns down more than one card in five, two facts judges in a row find a wrong reading or meaning, `studio.mjs same` finds a pair under 0.09, or `studio.mjs tend` calls one move crowded and makers still pick it.

## What needs a person

- **The owner,** on every card's look until ten in a row pass, then on a sample.
- **A Japanese reader,** on every sentence that no book or dictionary prints. Each card lists its own under `ask`. The facts judges found six wrong lines that the makers had believed, and six more after mending.
- **Someone who reads old hands,** wherever brushed writing is read out.
- **A real phone.** All of this was seen in a desktop browser drawing a phone.

## Who does what

The studio makes cards. The app makes the room, the plain page and the learning. They meet at two files: `card.json` says which word, which kind and whether the owner approved it, and `card.html`, with its art, is the page. The app shows a card only when its state is `approved`, and the plain page otherwise, so either side can go ahead without the other.
