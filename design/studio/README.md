# The card studio

> **State, 24 December 2026.** The approved 水面 page is the bar: big characters in a real brush hand that a learner can read at a glance, over one strong work, with little text. Its pictures are in [`design/target/stills`](../target/stills). About 100 more cards are being made from [`plan-100.jsonl`](plan-100.jsonl): `studio.mjs queue` says which are ready, held back, in work and left. The best to look at first are 直す, 重い, だんだん, 追いかける and 留守. Every card since these goes through steps that the tool records and won’t let anyone skip; these five were drawn first and walked through the steps afterwards. 夕立, 迷う and 矛盾 are older and wait for the owner. 五つ, ゆっくり and まで are **held back**: don’t copy them. Only the owner calls a card approved.

One phone page for one Japanese word, as good as the approved 水面 page, and different every time. This folder is what makes the next one better than the last.

**To make a card, use the skill:** [`.agents/skills/make-word-card`](../../.agents/skills/make-word-card/SKILL.md). Claude Code: `/make-word-card 夕立`. Codex: `$make-word-card 夕立`. Any other agent: read that file and follow it.

**What good looks like:** [`design/target/README.md`](../target/README.md) is the bar the owner set. [`cards/水面/`](cards/%E6%B0%B4%E9%9D%A2/) is the page itself, with its code, pictures, sources and scores.

## Where the cards stand, and who does what

Newest state, 25 December 2026, 5 PM in Japan, and newer than the line at the top.

- **47 words from the list are `ready`:** each went through every locked step, with a judge who didn't make it. `ready` means it can be shown to the owner. It doesn't mean approved.
- **No new word starts for now.** The branch `claude/design-factory-20261224` (#231) records that the owner wants to see ten cards in a row first: 飛ぶ, 光, 笑う, 静か, 沈む, 登る, 大きい, 同じ, 離れる and 傾く. Four of them are whole pages there: 大きい, 同じ, 離れる and 傾く. On 25 December the owner said yes to all four. The other six have openings.
- **An art card is to replace the dictionary card and hold everything it holds.** That is the owner's decision of 25 December, written down in `HANDOFF.md` on that branch, with a plan that waits for the owner's yes. No card here holds the whole entry yet, so none is finished in that sense.
- **The owner's own words stay out of this repository,** because it is public. The lessons and the pick list keep what was decided. `lint` refuses a quote.
- **Four of those ten are also in `plan-100.jsonl`:** 大きい (41), 静か (51), 光 (54) and 傾く (72). Leave 静か, 光 and 傾く to that branch. 大きい exists twice, so its folder clashes when the two are joined. The owner sees both and keeps one.
- **怒る, びっくり, もったいない, 影 and 恥ずかしい have new openings,** after the owner's notes. What they taught is in `library/lessons.jsonl`: the picture acts the word out, a mask isn't the default for a strong feeling, one small movement is enough.
- **A fuller middle is on trial** on 見下ろす and もったいない: writing samples, classic examples, edge uses. The trial pages aren't in this repository. The form stays off the other cards until the owner has chosen.

| | |
| --- | --- |
| **This branch** (#225) | The cards in `cards/`, their judges and locked steps, `plan-100.jsonl`, `library/`, `shelf/`. |
| **`claude/design-factory-20261224`** (#231) | `brush/`, `openings/`, `design/taste/`, `design/archive/` and how `design/` is laid out. It goes in after this one. |

A maker on #231 letters a card with `studio hands`, which there draws from ten masters' whole copybooks. `studio.mjs` is the one file both change. They join with one clash, the folder `cards/大きい`: keep both sides' commands and every locked step.

## What is here

| | |
| --- | --- |
| `studio.mjs` | The one tool. Run it with nothing after it to see what it does. No install beyond the repository's own. |
| `library/` | What has been checked: makers, works, poems, moves, lessons. One record a line, each with its source. Tended by one agent at a time. |
| `library/hands.jsonl`, `library/hands/` | The brush: 368 cut-out characters by 36 named Japanese calligraphers and from national school copybooks, from the 700s to 1920s, plus print titles, a sign book, a metal type and one brush typeface. Cut out, ready to lay on a picture, each with its terms and credit. See them all in [`sheet.webp`](library/hands/sheet.webp), or run `hands 夕立`. Most life years come from general knowledge, not from the item's page. |
| `library/findings.jsonl` | 141 findings about how people raise craft, and what became of each. `findings` counts them, `lint` checks that the ones in use still are. |
| `library/picks.jsonl` | Pairs the owner was shown, what each answer would change, and what was kept. These outrank every lesson. |
| `library/refs.jsonl`, `library/judge-tests.jsonl` | What a maker looks at before drawing, and how the judges did when faults were planted. |
| `shelf/wall.tsv`, `shelf/wall/` | 507 works somebody has looked at: a small picture of each, tags for what it does, and a line on how. Look with `see`. |
| `shelf/works.tsv` | 19,181 open Japanese works from four museums' own catalogues. Search it with `find`, don't read it. |
| `shelf/left-out.tsv` | 43 works the museums list under Japan that were, or may have been, made elsewhere. They stay off the shelf. |
| `cards/<word>/` | Everything about one card: the idea and the ideas it beat, page, pictures, claims, verdicts, cost, and what its maker learned. |
| `cards/<word>/record.jsonl` | What was really done for the card, written by the tool. Never by hand. |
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

This folder makes the **cards**. The app's word page makes the **room** they appear in, and the learning around them. They meet at `card.json` and `card.html`: a card stands on its own, asks for nothing from the internet, never writes to a learner's record and never counts as knowing. `lib/say.js` is where the app's recordings take over from the phone's voice.
