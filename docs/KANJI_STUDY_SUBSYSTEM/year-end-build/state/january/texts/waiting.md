<!-- Draft for the pull request of `claude/kanji-waiting` (head 84fe4842a on 30 December 2026). It has not been used. Before it goes up: take in the newest `next`, run the short check on that head and write what was run where @@ stands, look again at every number, and put the session's own link at the end.
It stands on the way to the Wall and goes up after it. -->

## Why

The Review home said "6 cards waiting" and not that four of them are kanji. The kanji-only sitting that could take them lay two screens deep under Learn. Now **a line of its own stands right under the cards: "Kanji · 4 waiting" (漢字 · 4 枚 待っている), and a press starts that sitting.** With no waiting kanji there is no line.

What changes in that sitting, from both doors:

- It begins with the kanji that wait today, in the order of today's queue, and goes on as before.
- A kanji that the learner put to rest no longer comes. It took no answer, and the learner was stuck on it.
- The closing screen says how many different kanji were answered, and the pill of the clock no longer lies over its title.
- It leads back to the screen it was started from.
- Today's review, started after a timed sitting that was left by a tab, is an ordinary review again.

Rows V01, V02 and V03 of the kanji scoreboard. The first commit is a pure move out of `corridor.js` that pays for the second.

**What it adds that another open change can collide with:** one unit test file (`tools/kanji-review-door.test.mjs`, with its number in `scripts/ci/framework-receipt.test.mjs`) and one row in "New in this build" (`kanji-waiting`). No new file that `corridor.js` reads, no place where a learner's data is kept.

## Release

- Product version and release-notes file: none. This goes into `next`; the row `kanji-waiting` in "New in this build" describes it.
- Integrated source branches/PRs, if any: none.
- Learner data, card IDs, FSRS parameters and backup compatibility impact: none. A waiting card is graded once through the one scheduler, as before; every other answer in this sitting is noted as practice and moves no date, as before. The line itself counts and writes nothing.
- Migration/recovery plan, if required: none needed.

## Verification

- Relevant local evidence, on this head:
  - @@ (rows V01, V02, V03 in both engines, `kanji-review-door`, the timed sitting's own tests, the walk)
- Full `bunki / required` result and any observed retries: `next / core` is the required check for `next`; its result stands on this page. @@
- Known limitations, including physical-phone coverage: tried in Chromium on a phone-sized screen, not on a phone.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
