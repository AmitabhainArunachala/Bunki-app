# The card studio

> **State, 24 December 2026.** The approved 水面 page is the bar: big characters in a real brush hand that a learner can read at a glance, over one strong work, with little text. Its pictures are in [`design/target/stills`](../target/stills). **The plan for 100 cards ([`plan-100.jsonl`](plan-100.jsonl), `studio.mjs queue`) is on hold** until the owner has said yes to ten cards in a row (his word, 24 December 2026). Those ten are 飛ぶ, 光, 笑う, 静か, 沈む and 登る with pictures, and 大きい, 同じ, 離れる and 傾く with letters alone. He has picked an opening for each ([`openings/picks.jsonl`](openings/picks.jsonl)), and their pages come next. Start no other card until then. The best to look at first are 直す, 重い, だんだん, 追いかける and 留守. Every card since these goes through steps that the tool records and won’t let anyone skip; these five were drawn first and walked through the steps afterwards. 夕立, 迷う and 矛盾 are older and wait for the owner. 五つ, ゆっくり and まで are **held back**: don’t copy them. Only the owner calls a card approved.

**The goal (the owner, 25 December 2026): these cards replace the app’s dictionary cards and carry all their information, plus more.** No card does yet. See [`HANDOFF.md`](HANDOFF.md).

One phone page for one Japanese word, as good as the approved 水面 page, and different every time. This folder is what makes the next one better than the last.

**To make a card, use the skill:** [`.agents/skills/make-word-card`](../../.agents/skills/make-word-card/SKILL.md). Claude Code: `/make-word-card 夕立`. Codex: `$make-word-card 夕立`. Any other agent: read that file and follow it.

**What good looks like:** [`design/target/README.md`](../target/README.md) is the bar and the owner's words. [`cards/水面/`](cards/%E6%B0%B4%E9%9D%A2/) is the page itself, with its code, pictures, sources and scores.

## What is here

| | |
| --- | --- |
| `studio.mjs` | The one tool. Run it with nothing after it to see what it does. No install beyond the repository's own. |
| `library/` | What has been checked: makers, works, poems, moves, lessons. One record a line, each with its source. Tended by one agent at a time. |
| `library/hands.jsonl`, `library/hands/` | The brush: 368 cut-out characters by 36 named Japanese calligraphers and from national school copybooks, from the 700s to 1920s, plus print titles, a sign book, a metal type and one brush typeface. Cut out, ready to lay on a picture, each with its terms and credit. See them all in [`sheet.webp`](library/hands/sheet.webp), or run `hands 夕立`. Most life years come from general knowledge, not from the item's page. |
| [`brush/`](brush/README.md) | The brush library: whole copybooks by ten of those masters, 8,998 letters, each named, marked for its shape and checked by eye at least twice. With the single cut-outs they can letter 3,444 of Bunki's 7,693 words. `hands <word>` draws every version side by side, `--take` cuts one out. |
| `library/findings.jsonl` | 141 findings about how people raise craft, and what became of each. `findings` counts them, `lint` checks that the ones in use still are. |
| `library/picks.jsonl` | Pairs the owner was shown, what each answer would change, and what was kept. These outrank every lesson. |
| `library/refs.jsonl`, `library/judge-tests.jsonl` | What a maker looks at before drawing, and how the judges did when faults were planted. |
| `shelf/wall.tsv`, `shelf/wall/` | 507 works somebody has looked at: a small picture of each, tags for what it does, and a line on how. Look with `see`. |
| `shelf/works.tsv` | 19,181 open Japanese works from four museums' own catalogues. Search it with `find`, don't read it. |
| `shelf/left-out.tsv` | 43 works the museums list under Japan that were, or may have been, made elsewhere. They stay off the shelf. |
| [`openings/`](openings/README.md) | Three first screens for each of the ten words, waiting for the owner to pick. Not cards yet. |
| `cards/<word>/` | Everything about one card: the idea and the ideas it beat, page, pictures, claims, verdicts, cost, and what its maker learned. |
| `cards/<word>/record.jsonl` | What was really done for the card, written by the tool. Never by hand. |
| [`entry/`](entry/README.md) | The word page: today's dictionary entry and a card made into one. It reads the entry from the running app, builds the page, and fails if a fact is missing. |
| `voice/<word>.json` | The recordings of everything the card says. One voice to a word: Sakura, Asahi, Aki or Takumi, picked by the app's own rule. |
| `lib/`, `fonts/` | The working parts, and the two typefaces (SIL Open Font License). |
| [`RESEARCH.md`](RESEARCH.md) | Why it is built like this, with the evidence for and against. |
| [`ROAD.md`](ROAD.md) | The way to every word. |

## What can't be skipped

Every command that is a step adds a line to the card's `record.jsonl`: what was looked at, the openings tried, each check, picture, press and judge. A step refuses until the ones before it are there, and `ready` names whatever is missing.

- **A change starts it again.** The lines for `build`, `check`, `shot`, `press` and `judge` hold a hash of the page, its pictures and `card.json` without its state and cost. Change any of those and the lines stop counting.
- **A judge is somebody else, and compares.** The maker's name can't judge. `judge --pack` puts the whole card beside the whole approved page and gives a token for that version, good for one answer. A no stands until the card changes.
- **Only the owner approves.** No command writes `approved`. It needs the owner's choice in `library/picks.jsonl`, on a line whose `approves` names the word and whose `kept` is `a` or `b`.
- **`lint` holds all of it** in the automatic checks. A card that says `ready` without a whole, current record fails. The seven cards from before the locks are named in `lib/record.mjs`, and that list can't grow.

What it doesn't do: it stops skipping and carelessness, not somebody who sets out to forge a record with this code open. It can't see whether a picture was really looked at, whether two names are one agent, or whether a judge's answer was typed by the judge. The hash covers the card, not the shared code in `lib/`.

## How it compounds

A maker reads one short pack (`studio.mjs context <word>`), not this folder. The pack holds what Bunki's dictionary knows, the ideas already taken, the moves that worked, the lessons, and what other makers wrote down that nobody has confirmed yet. The maker leaves behind the card, its sources and up to three things learned, all in its own folder, so any number can work at once and never edit the same file. The tender takes in as a lesson only what two different words taught, or the owner said, and turns it into a check whenever a machine can see it. What proves wrong is retired and the cards that stood on it are judged again. Nothing is deleted or reworded.

So the next maker starts with more works checked, more ideas ruled out, more ways to act out a word, and fewer rules to remember.

## How things join

There is no graph database, and none is needed at this size. Each record names what it touches (a work its maker, what it shows and the poem on it; a card its works, moves, texts and lessons), and `studio.mjs links <anything>` walks those joins: a kanji, a season, a painter, a poem, a move.

## Where it meets the app

This folder makes the **cards**. The app's word page makes the **room** they appear in, and the learning around them. They meet at `card.json` and `card.html`: a card stands on its own, asks for nothing from the internet, never writes to a learner's record and never counts as knowing. It speaks only with its own recordings, in the four voices the owner chose. The voice of a phone or a browser is never used, not even when a recording is missing: then the line is silent, `press` names it, and the test fails.
