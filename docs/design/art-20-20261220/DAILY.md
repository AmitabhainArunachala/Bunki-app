# Keeping 20 articles alive and fresh every day

Design only. Nothing here is built into a scheduled job, nothing is scheduled, and no build was changed.
Written 2026-12-20 from what this job measured: 21 plates made, judged and costed in `design/art-20/`.

John's instruction (2026-12-19): "we need a find a way to keep this goign on the app as we will make new artiels
every day at some point. for now, lock this in for the top 20 articles and from now on we:ll focus on keepoing 20
artiles alive and fresh everyday and figure out how to upgrade the rest later."

## 1. What "the live 20" is

The app already decides it; no new ordering is needed. In build C (`corridor.js`, `LEADING_DROP_DAYS = 7`):

- A drop is the articles that share one `addedAt` day. The newest drop, and every drop within 7 days of it, lead the
  shelf: newest drop first, each in the order it arrived in the index.
- Today's reading (`todayReadPick` in `modules/drift.mjs`) is taken from the newest drop.
- So the live 20 are simply the 20 rows at the head of the shelf. A new article that arrives today goes to the
  front; the article that was 20th becomes 21st. That is how one leaves: nothing is deleted, it keeps its plate and
  sits one row lower. Over months the shelf below the live 20 fills with plates of the new standard by itself.

How long an article stays in the live 20 depends only on how many arrive:

| New articles a day | Days an article stays in the live 20 |
|---|---|
| 1 | 20 |
| 3 | about 7 |
| 5 | 4 |
| 20 | 1 |

One leak, which the list file also names: under the lead picture the shelf shows "Six picks for today", drawn by date
from the whole approved library. On the four days tested none of the six was in the live 20, so every day six
pictures of the old standard stand directly under the new ones. See section 6, item 4.

## 2. What runs each day, in order

One run per day, after the existing article run. Each step names who does it; the rule from this job holds
throughout: whoever makes a picture never grades it.

| # | Step | Who | Stops the article? |
|---|---|---|---|
| 0 | New articles are fetched, minted and approved by the existing run (`feed_fresh.py`, review queue). Only approved articles go on. | existing tools | no money is spent on a rejected article |
| 1 | **Moment and catch.** Read the article; write a two-sentence neutral synopsis; propose three moments; keep one (rules in section 3). Write the catch in one sentence: what a stranger sees in the first second that only this story has. No catch, no drawing. | director (Claude) | |
| 2 | **Fact sheet.** For the kept moment: place, date, season, the light and where it comes from, each object with its true size against a person, period clothes. Each line is tied to a sentence of the article or marked "outside the article". | director | |
| 3 | **Fact check.** A model of another family checks every "outside the article" line and strikes what it cannot support. | Codex or Gemini | a struck fact is rewritten before any money is spent |
| 4 | **Direction.** Scene and light for this article, plus the locked house style (`STYLE` in `tools/directions.py`, unchanged from article to article). | director | |
| 5 | **Draw.** One picture, GPT Image 2.6 Sunburst on fal, 2304 x 1536, quality high. Price read from fal before the call, one ledger line per call, refused if the day's cap would be passed. | `tools/fal.py` | |
| 6 | **Look.** A viewer that did not write the direction opens the picture with the strip marks (`tools/view.py`) and answers a fixed list: can the catch be read in one second inside the strip the reader shows; are the main faces turned to us and alive; is the colour at full strength, nothing muted or dim; one light, shadows agreeing; true sizes; no two faces alike; season and period right; any lettering exactly right, character by character; no blank flat fields. One fix sentence if it fails. | critic (fresh agent) | |
| 7 | **Redraw.** The fix sentence goes into the direction; up to two redraws. If only the height is wrong (a face or the catch cut by the strip), the plate is not redrawn: it is slid down in its frame and the model paints only the band that opens at the top (`tools/shift.py`, about $0.08; five plates of this job needed it). If the third still fails, race Muse Image 2 and Seedream 5.5 on the same direction. | director, `fal.py` | after that it goes to John's page as "needs your eye" and the article opens with the picture it has |
| 8 | **Anchored mark.** A judge that made nothing predicts John's mark by the lead's rubric (`research/design-judge/RUBRIC.md`): it first studies pictures that carry his own numbers (today his 2s and his 6.5s; every Yes, Closer or No he gives on the page becomes a new anchor), then marks the plate beside the picture it replaces without being told which is which. Two pictures he has already marked are hidden among the day's plates; a judge that misses them (his 2 above 3.5, or his 6.5 off by more than one point) is thrown out and its marks with it. Bar: 8 on his scale (set by the lead, 2026-12-20). | judge (fresh agent; `tools/mkblind2.py`, `tools/readblind2.py`) | below the bar: the judge's three faults go back to the same model's edit endpoint together with the plate (`tools/edits.py`, one call, about $0.08; the plate is kept and only the named things change), and a fresh judge chooses blind between the plate and its correction. In this job the correction won for 8 plates, tied for 3 and lost for 10, mostly where it calmed a face that was the life of the picture, so the first plate is kept whenever it wins. A plate still below the bar is installed only if it beats the picture it replaces, and the page says "below the bar" |
| 9 | **Cut.** 1200 x 800 and 600 x 400 WebP at quality 75, one-sentence alt text that describes the picture. | `tools/build_page.py` (finals) | |
| 10 | **Install.** Copy the two files to `data/articles/pictures/`, set the article's `picture` row (the index keeps `picture` and `accent` across rebuilds: `CURATED_ROW_FIELDS` in `build_articles.py`), run the repository's checks, one pull request into `next`. | a builder, by the Bunki working rule | the tests decide |
| 11 | **Show John.** One page a day, same shape as `design/art-20/index.html`: today's plates as the app opens them, Yes / Closer / No. | page builder | "Closer" or "No" puts the article back at step 4 next morning with his words as the fix; "No" twice withdraws the plate |
| 12 | **Learn.** Every fault found at 6, 8 or 11 is added as one line to a lessons file that the director reads before step 1. | director | |

The tools named exist in `design/art-20/tools/` and were used by hand for this job. A single command that runs
steps 1 to 12 unattended does not exist yet.

## 3. How a new article gets its moment

The rules that separated the plates John called "a level up" from the ones he threw out, plus what the critics of
this job caught:

1. One instant that only this article has: a named place, a date, a person in the middle of doing something. Never
   the topic ("AI", "the economy"); never a symbol.
2. One thing from the article that a reader will recognise after reading it and not before (the dipper the size of
   an egg cup; the pile of ducats twice the height of the other).
3. Nobody posed, nobody looking out of the picture, no likeness of a living person: where the article is about a
   living person the picture shows a moment from long ago or shows their work.
4. Never depressing, never dim. A hard subject is shown at the moment something is being done about it. Life and the
   catch come first: a stock motif is fixed by drawing the true thing, never by muting the picture. In this job the
   plates that were made truer and flatter came back from the anchored judge at or below the trial's level.
5. Staged as a frieze. The reader crops the picture to its middle half; in round 1 of this job the story-object fell
   outside that strip in 16 of 21 pictures, so the direction now places every face, hand, object and the light source
   inside the middle band.
6. Facts before money. The faults the blind judge found in the trial were all facts (leaves on a ginkgo in January,
   chip tools drawn as washing machines); in this job, books bound the wrong way and a dome of the wrong stone.

## 4. Days with no new article

The live 20 do not change on such a day, and the app already rotates its lead by what the learner has read. Two
ways to still give the day something new, both needing John's word (section 6):

- **A. Draw tomorrow's six picks.** The six picks are fixed by the date, so tomorrow's are known today. Give a
  plate to each one that lacks it. This upgrades the older articles in exactly the order learners meet them, and
  removes the leak named in section 1. At most six plates a day, fewer every week as the library fills.
- **B. Leave the older articles alone** until he says how to upgrade "the rest later", and only restrict the six
  picks to articles that already hold a new plate.

## 5. Cost

Measured in this job (`ledger.jsonl`): see the table below, filled from the ledger. This job drew four to seven
pictures per article because the staging, the facts and the "life first" rule were each learned on the way. The
daily route in section 2 (one drawing, up to two redraws, one correction) stops at four pictures, about $0.30 an
article.

<!-- cost -->
| | |
|---|---|
| Pictures drawn | 128 for 21 articles |
| Spent on fal | $9.33 |
| One picture (GPT Image 2.6 Sunburst, 2304 x 1536, high) | $0.073 |
| One article, all rounds | $0.44 on average; least $0.29, most $0.59 |
| Pictures needed per article | 4 for 3 articles, 5 for 2 articles, 6 for 7 articles, 7 for 8 articles, 8 for 1 articles |

So a new article costs about $0.44 of drawing if it is treated as these were. Per day: one article $0.44; three $1.33; five $2.22; twenty $8.89. Option A in section 4 adds at most six more plates, $2.67, on a day when none of the six has one.
<!-- /cost -->

What the fal ledger does not show: the director, the critics and the judges run on the Claude plan and cost no
fal money, but they are the larger share of the work: about 13,000 tokens for one critic to look at one picture,
and the same again for the blind judge.

Proposed caps, enforced in the runner the way this job's $20 cap was (refuse before the call):
a day cap of $2.00 and a month cap of $40.00. At one new article a day the run would use about a tenth of that.

## 6. What needs John's word

1. **Money.** A standing daily and monthly cap for pictures (proposed $2.00 and $40.00). This job ran on his
   instruction of 2026-12-19 with a one-off cap of $20.00; nothing standing exists.
2. **Going live without his look.** Whether a plate that reaches the anchored judge's bar is installed at once and he
   sees it the same day on the page (proposed), or waits for his Yes.
3. **Installing these 21.** `manifest.json` is ready; no build has been changed. Which builds take them, and when.
4. **The six picks.** Option A or B in section 4, or leave them as they are.
5. **The house style is frozen** in `STYLE` (as of round 7 of this job, when the lead's calibration added the
   "life first" clause) and changes only when he says so; the daily run never edits it.
6. **File weight.** The new pictures are heavier than the ones they replace (figures in `manifest.json`). Accept,
   or lower the quality setting.
7. **A second allowance for drawing.** Every drawing route today is on one fal balance. If fal is down or empty the
   run can only wait; articles still go live with the picture they have. A second funded route (OpenAI or Google
   directly) would meet the rule of three routes. Judging art has one route today: the lead's calibration of
   2026-12-20 found no reachable judge outside the Claude family fit to mark art, so a second family joins only when it
   passes the same hidden-picture check. Fact checking (step 3) can use any family.
8. **The other 135 articles.** His words were "figure out how to upgrade the rest later"; nothing here touches them
   except option A.

## 7. What is not known

- Whether this route can reach the bar of 8. No plate reached it in the judge's prediction: of the first 20, six
  are at 7.5, twelve at 7 and two at 6.5 (average 7.1; the pictures in the app now average 2.5). The judge has no
  picture of John's above 6.5 to learn from, so nothing above that has been tested, and the same plate moved by half
  a point to a point from one judge run to the next.
- Whether the anchored judge's marks are John's. They are predictions. The judge was anchored on his 2 and his 6.5
  and each judge run was tested on two hidden pictures he had marked (in thirteen judge runs his 2s came back as 2.5 to 3 and his 6.5s as 5.5 to 7; all thirteen passed the lead's check), but he has seen none of these 21.
  His Yes / Closer / No on the page is the truth, and each verdict is a new anchor.
- How the plates read at 108 x 72 on the shelf, where every article but the lead is shown. They were composed for
  the reader's strip and the lead card; nobody has judged them at thumbnail size.
- How many articles a day will arrive, and so how long each stays in the live 20.
