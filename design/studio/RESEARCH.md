# Why the studio is built like this

Read on 22 and 23 December 2026, from official docs and engineering posts, the people themselves, and papers. **Measured** means someone counted, often in one study. **Practice** means a credible person does it and didn't count. **Label** means a name with no evidence behind it.

arXiv, OpenAI and YC pages were read through a tool that returns extracts, and Boris Cherny's posts on X through a public mirror, because X refused. Check the wording at the source before you quote it.

## What each finding changed

| Finding | Kind | What we did |
| --- | --- | --- |
| Hand-picked skills raised results by 16.6 points. Ones agents wrote for themselves lowered them by 8 to 11.5. Two or three beat four or more. [SkillsBench](https://arxiv.org/abs/2602.12670) | Measured | One small skill. One tender decides what enters. |
| A skill library without a gate peaked at 62% and fell to 50% as it grew. With a gate it reached 72% using a third as many. [Self-evolution backfires](https://arxiv.org/abs/2608.05810) | Measured | A lesson needs two different words, three judges, or the owner. |
| Rewriting notes as a whole shrank 18,282 tokens to 122 and scored below having no notes. Single dated items gained. [ACE](https://arxiv.org/abs/2510.04618) | Measured | One record a line. Nobody rewrites a file. |
| Deleting too eagerly scored below having no library. [Library drift](https://arxiv.org/abs/2605.19576) | Measured | A lesson is retired for evidence, never for age. The record stays. |
| Different subjects don't give different designs: variety 0.58 for models, 0.90 for people. [Design Creativity Bench](https://arxiv.org/abs/2610.11539) | Measured, by a vendor | At least four directions before drawing, the swap test, and a sameness check. |
| Unrelated design references made a strong model worse by 13 to 15 points. Relevant ones helped, by 12 to 34 in blind human choice. [WebViSE](https://arxiv.org/abs/2610.33929) | Measured | A maker gets one short pack, not the library. |
| No scorer tested agreed with designers more than 55% of the time, where a coin gets 50%. [TASTE](https://arxiv.org/abs/2605.20731) | Measured | A judge can hold a card back. Only the owner approves. |
| Fifty analysts followed an agent's made-up lean 86% of the time. [Agents' judgement calls](https://www.anthropic.com/research/agents-judgment-calls) | Measured, one task | The owner sees cards before scores. |
| Agents grade their own work too kindly, and a separate sceptic is easier to get right. The words "museum quality" made designs alike. [Harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Practice | Fresh judges, plain words in the brief. |
| The smallest set of useful words, opened when needed. [Context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | Practice | `SKILL.md` first, one file for each step, records on request. |
| Turn a repeated mistake into a test, then a rule, and only last a note. [Compound engineering](https://every.to/guides/compound-engineering) | Practice | The tender tries `check.mjs` before writing a sentence. |

## How people raise craft

140 findings from 98 sources, 81 of them read from start to end: design engineers and studios, Japanese book, poster and type designers, papers on models that make and judge designs, and people at work with a brush, a block or a press. Reading the originals whole corrected 23 of our first notes. Each finding is one line in [`library/findings.jsonl`](library/findings.jsonl) with its source, how much of it was read, and what became of it:

| | Count, with one of our own |
| --- | --- |
| The tool refuses a card that breaks it, or does it by itself | 53 |
| The tool measures it and shows the number | 2 |
| A required step in the skill | 36 |
| A sentence in a guide, nothing more | 14 |
| Weighed and left out, with why | 14 |
| Not done yet | 22 |

`studio.mjs findings` counts them, and `studio.mjs lint` fails if one says it is in use and the line that does it is gone. The ones that changed the most:

- **Three whole pages drawn small before any CSS.** People who made three and compared them did better than people who mended one. [Parallel prototyping](https://hci.stanford.edu/publications/2010/parallel-prototyping/ParallelPrototyping2010-submitted.pdf), and Irma Boom’s [tiny books](https://www.designersandbooks.com/blog/book-builder-conversation-irma-boom).
- **Own ideas first, then examples that are far from the word.** `refs` refuses until four directions are written.
- **Giant words set by the edges that face each other**, not by their squares, as type cutters did it.
- **Eyes and faces are boxes no stroke may enter.** Kōetsu left a character unfinished rather than touch a crane’s eye.
- **Judges choose between two pages and give no score.**

Still out of reach: four university repositories that didn’t answer, books that exist only in print, and calligraphers describing a two-character sheet step by step. Nobody has filmed or watched work for this.

## Boris Cherny

In January 2026 he said: when Claude does something wrong, add it to `CLAUDE.md`. In [July 2026](https://www.ycrootaccess.com/p/boris-cherny-building-claude-code) he said nearly the opposite: delete the instructions every six months, and put a line back only when the model keeps stumbling on the same thing. Both times he put giving the agent a way to check its own work first. So the studio checks before it advises, adds on repetition, and [tend.md](../../.agents/skills/make-word-card/tend.md) has a clear-out every few months. This is practice, not measurement.

## "Graph engineering"

The name spread in July 2026 and covers two different things.

- **Graphs of steps** (who does what, in which order). The practice is real and older than the name. Ours is short: plan, make, judge, mend. One author for each card, many cards side by side, because splitting one sequential job among agents lost up to 70% while splitting separable work gained up to 81% ([scaling agent systems](https://arxiv.org/abs/2512.08296)).
- **Graphs of facts** (what joins to what). Useful when a question takes two or more hops, such as "painters who showed this season's plant". Plain files with search beat machine-built graphs in the [largest test we found](https://arxiv.org/abs/2607.26497), and graphs keep a real lead on [several-hop questions](https://arxiv.org/abs/2604.09666).

So there are typed joins, checked by hand, in plain files, and `studio.mjs links` walks them. There is no graph database: 100,000 joins answered a three-hop question in 2.3 thousandths of a second in a file-sized database when we timed it, and we have a few hundred.

## Why a skill in `.agents/skills`

[Codex](https://learn.chatgpt.com/docs/build-skills) reads `.agents/skills`. [Claude Code](https://code.claude.com/docs/en/skills) reads `.claude/skills` and follows a link there. Commands have been folded into skills in Claude Code. A plugin is for sharing across repositories, and this is one repository. Codex now lists skills by name alone at the start, and agents often don't open a skill unless something points to it, so `AGENTS.md` names it.

Neither tool was opened on this folder when it was written. That it is found by both follows from their docs and is not tested.

## What our own trial showed

Five cards by agents who had only this folder, and two for the same words by agents who had everything except it. Ten design judges and five facts judges, twice.

| Word | First score | After one mending | Beside 水面, judges would open | Facts, after mending |
| --- | --- | --- | --- | --- |
| まで | 62, 61 | 68, 65 | one the card, one 水面 | two small lines, since reworded |
| 迷う | 60, 61 | 66, 61 | 水面 | four lines, since reworded |
| 夕立 | 61, 61 | 62, 64 | 水面 | one picture description, since reworded |
| 矛盾 | 61, 63 | 63, 61 | 水面 | passed |
| ゆっくり | 56, 52 | 60, 58 | 水面 | one line, since reworded |

水面 took eight rounds and its last judges gave it 62 to 70, though they were other judges on another evening. One point either way means nothing.

**With and without the library.** Four blind judges compared the first versions. All four preferred the page they were shown first, so on beauty there is **no proven gain**. All four said the card made with the library teaches better and is better made, but the other pages came without close-ups, which may explain the second. Mean score 62.5 with, 60.3 without.

**Different, at least by machine.** No two cards came closer than 0.20 in looks, where 0.09 would be called too close.

### The second round, 23 December

夕立, 迷う and 矛盾 were planned and built again with the wall of 507 works, six or seven works each instead of two, and the crisp cut.

| Blind, two judges in opposite orders | 夕立 | 迷う | 矛盾 |
| --- | --- | --- | --- |
| New against old: kept the new | 2 of 2 | 2 of 2 | 2 of 2 |
| New against 水面: kept the new | 1 of 2 | 1 of 2 | 2 of 2 |

Every choice was called slight. Beside 水面 all six said the new cards teach better and 水面 opens better, because its characters are really brushed. Against the old versions, 迷う taught better twice, 夕立 once, and 矛盾 not at all, because the new one had cut the old seller’s story. One sentence of it is back since. Small wording and spacing faults were mended after the comparisons.

**The score is a poor ruler.** With the numbers taken out of the guide, one judge each gave an early 水面 that the owner had turned down 58, the approved 水面 67, 夕立 67, 迷う 67 and 矛盾 63. With the old guide 夕立 got 62 and the early page 55. So the numbers in the guide explain a few points at most: judges put everything between 55 and 67. We stopped asking for a score. Judges still see the same faults that others do, so we ask for those, and for a choice between two pages.

### Do the lessons help? One word, made twice

五つ was drawn by a fixed rule from 1,073 words, not chosen. Two fresh agents made it with the same tool, pictures and typeface. One had the lessons, moves, references and craft rules. The other had none of them.

| | With | Without |
| --- | --- | --- |
| Which page would an art director keep? Two blind judges, opposite orders | 2, both slight | 0 |
| Which one teaches the word better? | 0 | 2 |
| Wrong points found by a facts judge | 3 | 5, one of them the page’s main rule |
| Tokens and minutes to plan and make | 369,000, 14 | 322,000, 12 |

So the lessons made a handsomer page and not a better teacher, on one word. Nearly every lesson was about looks. Now a plan has to hold the one line that teaches the word and the case it doesn’t fit, and the tool looks for that line on the page. Two faults that facts judges had found on both cards, a painter’s life printed as the year of a work and kanji the phone’s voice could misread, are now settled by the tool for every card.

### Can the judges be trusted?

With five faults planted in the approved page, one at a time, five fresh judges out of five kept the clean page, were sure of it, and named the fault. Shown the same page twice, a sixth said it saw no difference. So they can find what is broken. Which of two sound pages is more beautiful stays with the owner. `studio.mjs judgetest` makes the pages, to run again when a new model arrives.

## What nobody knows

No study we found measures a growing library for beautiful, varied design. The gains above come from code, games and questions with right answers. One word is not proof that it compounds, and [ROAD.md](ROAD.md) says how to find out before spending much on it.
