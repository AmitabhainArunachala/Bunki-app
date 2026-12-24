# Carry on from here

Written on 24 December 2026 for whoever picks up the word cards next. Read this, then [`README.md`](README.md) and the skill [`make-word-card`](../../.agents/skills/make-word-card/SKILL.md). Talk to the owner in short, plain English. They judge by eye, so show pictures, not reports.

## The goal

A repeatable way to make thousands of Japanese word cards, each with its own art, at the quality of the approved 水面 page. The order is fixed: lock the quality, make ten cards, go to 50 only after ten yeses in a row, then 200.

## Where it stands

- Work is on the branch `claude/design-factory-20261224`, draft pull request #231 into `next`. Push there. Never push to `claude/word-card-studio-20261223`: another session owns it.
- The owner has picked an opening for each of the ten words. Picks and notes, word for word: [`openings/picks.jsonl`](openings/picks.jsonl). All ten in one picture: [`1224-ten-openings.webp`](../taste/pictures/1224-ten-openings.webp).
- 飛ぶ, 沈む, 笑う and 光 got a fourth opening after those picks. The owner has not judged them yet.
- 23 of 26 whole pages from the other session got a quick yes. That says the look is right, not that a page is approved. 怒る, もったいない and 恥ずかしい have no answer.
- The plan for 100 cards is on hold. No new cards beyond the ten.

## What the owner wants now

- Art that acts the word out, clearly, at first glance.
- Room beyond old paintings: experiments, modern anime, the cyberpunk of the 80s and 90s.
- AI-generated art on some cards: “Yes, but it has to be very high quality and see how it feels”.

## Next, in this order

1. **The picture trial.** The brief is [`openings/trial.json`](openings/trial.json): six words, with the rules for throwing pictures out. The owner chose fal.ai and believes they have an account with credit, and the key is still to be found. Ask them for it through a secure form or an environment variable, never in chat, and never write it in a file here. The limit suggested to them was $5, and they haven't confirmed it: ask before spending. Run each brief through three or four strong models, show only the best, and don't say which model made which.
2. **Build the ten pages** from the picks and notes. 大きい 1 and 離れる 1 stand on the same gold screen, so change one. 笑う should be lighter and warmer. 傾く 3 uses the painting ながら opens with.
3. **True colours.** 86 of 95 checked pictures were duller than the museums' files, because a colour profile was dropped. `studio fetch` now keeps it. The 26 older pages still need fetching again.
4. **Facts.** Nobody has fact-checked the 23 pages.
5. Join the studio branch into this one when its session has stopped.

## Good to know

- `node design/studio/studio.mjs` lists every step. `lint` checks the library.
- The checks `plan`, `bunki / fast` and `bunki / required` are red on this pull request because they want a release number. `next / core` is the one that counts.
- This repository is public. Nothing private goes in it.
