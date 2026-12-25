# Carry on from here

Written on 24 December 2026, brought up to date on 25 December, for whoever picks up the word cards next. Read this, then [`README.md`](README.md) and the skill [`make-word-card`](../../.agents/skills/make-word-card/SKILL.md). Talk to the owner in short, plain English. They judge by eye, so show pictures, not reports.

## The goal

**The art card replaces the dictionary card.** The owner decided this on 25 December 2026, for every card. So a finished card holds everything the app's dictionary entry for that word holds, and more, and no plain page stands behind it. Until then a card is only half done, however good it looks.

What the entry for a word holds today: the level, the kind of word, every meaning and spelling, every form, how it is used, all its example sentences, the words it is confused with, each of its kanji, the sound, the sources, and the buttons for studying it. **No card carries all of this yet.** The four that the owner liked on 25 December don't either: 傾く lacks its level, its ten forms, one of its four meanings and most of its sentences. How the cards should hold it is the next thing to work out, on one card, shown to the owner before any other is changed.

The way there is a repeatable way to make thousands of Japanese word cards, each with its own art, at the quality of the approved 水面 page. The order is fixed: lock the quality, make ten cards, go to 50 only after ten yeses in a row, then 200.

## Where it stands

- Work is on the branch `claude/design-factory-20261224`, draft pull request #231 into `next`. Push there. Never push to `claude/word-card-studio-20261223`: another session owns it.
- The owner has picked an opening for each of the ten words. Picks: [`openings/picks.jsonl`](openings/picks.jsonl). His notes (`picks-openings.jsonl`), and all ten in one picture (`pictures/1224-ten-openings.webp`), are kept privately on his Mac in `~/.dharma/bunki/taste/`, not in this public repository. Read them there before you build a page.
- 飛ぶ, 沈む, 笑う and 光 got a fourth opening after those picks. The owner has not judged them yet.
- The picture trial is done: eighteen new openings on AI pictures, three each for 光 飛ぶ 笑う 沈む 静か 登る, in `openings/`. The owner has been shown them and has not answered yet. Ask before spending more on pictures. The big question is open: may a card use an AI picture at all? Until there is a yes, none goes into a card.
- 同じ, 大きい, 離れる and 傾く are built as whole pages in `cards/`. Each has passed its facts and design checks. 大きい now opens on Hiroshige's river, because 離れる keeps the gold screen. On 25 December the owner called all four good. We take that as a yes to the look: none is approved as a finished card, because none carries the whole entry yet.
- The studio branch holds a different 大きい page, a 大 over a red temple gate. The owner has to see both when the branches are joined.
- 23 of 26 whole pages from the other session got a quick yes. That says the look is right, not that a page is approved. 怒る, もったいない and 恥ずかしい have no answer.
- The plan for 100 cards is on hold. No new cards beyond the ten.

- **Voices.** All Japanese speech on every card and page comes from recordings in four ElevenLabs voices: Sakura, Asahi, Aki and Takumi. Each word keeps one of them. No device or browser voice, ever. The 16 cards have theirs in `voice/`, 193 lines. A transcriber has heard them all; no person has yet.
- **The dictionary entry, third form.** 傾く has a new entry, built to the owner's written design: bands of paper, a sheet that can be made wider, pitch accent, one core image, a pattern to copy, close words compared, practice and questions on demand. It is a proposal and waits for an answer. 上がる and 値上げ get this form only after a yes on 傾く. It lives outside the repository, in `~/.dharma/bunki/word-pages/merge-d/`.

## The plan put to the owner on 25 December

Two sessions worked it out together, and the owner said go the same day. **The four pages of point 6 were built, and the owner said no to all four the same day:** they hold more, and they lost the beauty and feel of the word cards. 傾く had its card's own pictures and failed too, so the mixing is at fault, not only the missing art. The owner then asked for another try at one page that is both, and that is what the new 傾く entry is. The tool is `design/studio/entry/`: read its README first. The pages themselves, the facts and the page that shows them beside the old entries are kept outside the repository, in `~/.dharma/bunki/word-pages/`. Don't build more words this way.

1. **One page for every word.** A tool writes the facts from the app's own data, in the app's order and with its names: Kanji, Meaning, Usage, Examples, Forms, Compare. Word, reading, main meaning, level and kind of word are on the first screen. A check fails if anything from the old entry is missing.
2. **Art takes over a part's picture, colour and lettering.** It never moves or drops a fact. Facts draw first, the picture loads after.
3. **Words without art act themselves out in type:** about fifteen movements, such as rise, lean, split and shrink. In 値上げ the 上 climbs. A word that fits none stays large and still. The first four are in `entry/moves.mjs`: rise, climb, edge and rest.
4. **More than the old entry:** first the Japanese definitions, which the study decks hold for 7,938 words and the entry doesn't show. Later a picture for each kanji, inside the Kanji part only.
5. **On a wide screen** the art stands still on the left and the facts scroll on the right.
6. **The test is four words:** 上がる, 値上げ and ぎりぎり without art, then 傾く with it, each beside its old entry. Someone other than the builder counts taps, scrolls and time to find ten facts on both.
7. **Stop** if the owner reaches for the old entry, if any fact takes longer to find, or if the three plain pages aren't good enough to stand for thousands.

The example sentences aren't tied to one meaning in the data, so putting each under its meaning is separate work. No new art before the four words are judged.

## What the owner wants now

- Art that acts the word out, clearly, at first glance.
- Room beyond old paintings: experiments, modern anime, the cyberpunk of the 80s and 90s.
- AI-generated art on some cards may be tried if the quality is very high.

## Next, in this order

1. **Hear the owner on the new 傾く entry and on the AI pictures.** Answer every note, and make the change they ask for.
2. **Build the other six pages**, 飛ぶ 光 笑う 静か 沈む 登る: on the new pictures the owner keeps, with credits that say AI made them, or on the old prints and paintings already picked. 笑う should be lighter and warmer.
3. **True colours.** 86 of 95 checked pictures were duller than the museums' files, because a colour profile was dropped. `studio fetch` now keeps it. The 26 older pages still need fetching again.
4. **Facts.** Nobody has fact-checked the 23 pages.
5. Join the studio branch into this one when its session has stopped.
6. **Credit the example sentences, before any card goes public.** Most cards use sentences from the example bank (`proprietary_safe/sky-context.json`). They come from the Tanaka Corpus (CC BY 2.0 FR) and SNOW (CC BY 4.0), and both ask for credit. The decks give it, in `decks/kotoba-mine/release/`; the cards don't. Do it once, in `credits()` in `lib/page.mjs`, for every card.

## Good to know

- `node design/studio/studio.mjs` lists every step. `lint` checks the library. Run it before the facts check: a maker missing from the card's own `adds.people` fails it, and adding one voids the judges' token.
- The facts check is the dear part of a card: about 250,000 tokens a time, against 65,000 for a look at the design. Get the picture descriptions and the "What was changed" line right first. On 大きい, 離れる and 傾く, one of those two sent the page back for another check.
- The Met, Cooper Hewitt and National Museum of Asian Art pages refuse automated reading. The Met's collection API and the Smithsonian's open metadata files hold the same records. Put that address in the work's `terms`, so that the judge can open it.
- The checks `plan`, `bunki / fast` and `bunki / required` are red on this pull request because they want a release number. `next / core` is the one that counts.
- This repository is public. Nothing private goes in it.
