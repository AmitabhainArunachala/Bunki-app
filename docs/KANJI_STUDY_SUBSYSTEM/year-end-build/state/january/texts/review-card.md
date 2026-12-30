<!-- Draft for the pull request of `claude/kanji-review-card` (head 607ec8b4f on 30 December 2026). It has not been used. Before it goes up: take in the newest `next`, run the short check on that head and write what was run where @@ stands, look again at every number, and put the session's own link at the end.
It stands on the waiting kanji and goes up after them. -->

## Why

The back of a kanji card printed なま and なま- as if they were two readings, and it printed an empty line "On readings" or "Kun readings" for the 429 kanji that have only one kind. On a phone the button "undo last grade" lay over the count of cards left, and in English over the clock of a timed sitting.

Now **each reading stands once, a kind without readings has no line, and the button covers nothing.** The kanji's own page keeps the full list. No reading was added, changed or taken out of the data: な and な- are one reading, and the hyphen only says that a word stands beside it.

Rows R12a, R12b and R12c of the kanji scoreboard. The first commit is a pure move out of `corridor.js`; the second is the change.

One older check changes with it, and it asks for something else, not for less: `verify-hfix2c` and the contract of its report wanted the two forms side by side. They now want each reading once, with the same exact comparison, and refuse a card that prints both. That program runs in the long verification of `next` and not in the required check.

**What it adds that another open change can collide with:** one row in "New in this build" (`kanji-card-tidy`). No unit test file, no new file that `corridor.js` reads, no place where a learner's data is kept.

## Release

- Product version and release-notes file: none. This goes into `next`; the row `kanji-card-tidy` in "New in this build" describes it.
- Integrated source branches/PRs, if any: none.
- Learner data, card IDs, FSRS parameters and backup compatibility impact: none. Only what is printed on the card changes.
- Migration/recovery plan, if required: none needed.

## Verification

- Relevant local evidence, on this head:
  - @@ (rows R12a, R12b, R12c in both engines, `kanji-sounds`, `vh-hfix2c-report-contracts`, the walk)
- Full `bunki / required` result and any observed retries: `next / core` is the required check for `next`; its result stands on this page. @@
- Known limitations, including physical-phone coverage: tried in Chromium on a phone-sized screen, not on a phone.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
