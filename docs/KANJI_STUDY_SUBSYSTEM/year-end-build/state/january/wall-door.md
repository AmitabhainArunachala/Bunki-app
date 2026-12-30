# The way to the Kanji Wall: what comes before it goes up

Branch `claude/kanji-wall-door`, c402f20a9 on 30 December 2026. Rows D01, R16 and P02. It waits for the owner's word. Nine other branches stand on it, so it goes first of its line.

## What it does

Every menu has the row "Kanji Wall" (漢字一覧表). The Wall opens over the page the learner is on, and one step leads back to that page, by the Wall's own way out or by the phone's Back.

## What is proven on this head

- The whole local loop, two readers, the rows D01 and R16 in Chromium and in Safari's engine (the latter on the review card's branch, which holds the door).
- **It leaves the study record alone.** An article, a word's slip, a word's page and a kanji's page under the Wall, left by both ways: only the app's own bookmark of the article may be written, and it stands at the right place (log, 30 December, 20:59).

## Two small points a reader found; neither has to hold it up

1. **An article that is read aloud follows the voice under the open Wall.** Tried on 30 December, 23:00 UTC, on the joined copy, with a silent stand-in for the voice: while the Wall lay over the article, the voice read ten sentences and the article moved from 1229 to 2849. When the Wall was closed, the article stood at the sentence being read,
   with its light on it, and followed the voice from there on. That is where a listener wants to be, and the bookmark says the same place. So it can stay, with one sentence in the pull request. The app's rule for a word's box or a page over an article is another one (`coverOpen` in `modules/voice-layer.mjs`, line 1134: the text does not move, and
   following begins again with the next sentence). Whoever wants one rule for all covers adds the condition `data-poster-open` there, with a check first and by another hand.
2. **In a wide window with a scroll bar that is always there, the tabs jump by 5 pixels when the Wall opens and closes.** The rule `overflow: hidden` in `poster/poster.css` (line 153) holds the page still and takes the bar away with it. Keeping the bar's room with
   `scrollbar-gutter` was tried and loses 158 pixels at the end of an article. What was not tried: measure the bar's width when the Wall opens and give the tabs that much room at their right edge while it is open. A phone has no such bar, so naming the jump in the pull
   request and leaving it is an answer, too.

## Joining it with `next`

It clashes in four files, and in each of them both sides stay:

- `prototypes/corridor/corridor.js`: the two import lines at the top; keep the names of both.
- `prototypes/corridor/whats-new.mjs`: keep both rows, `whole-backup` and `wall-menu`.
- `scripts/ci/framework-receipt.test.mjs`: the number of unit test files on `next`, plus one for `tools/kanji-wall-door.test.mjs`.
- `tools/saved-answer-source.test.mjs`: the number on `next`, plus one, with the lines of both.

The pull request says that it adds one unit test file, one row in "New in this build" and one file that `corridor.js` reads (`modules/kanji-doors.mjs`), and no place where a learner's data is kept. If #404 has landed, that file also needs its line in
`scripts/ci/app-parts.mjs`.

## How to look at the record

The learner's record lies in the browser's database. `localStorage` holds only an older copy that is read once, so a comparison of `localStorage` says "the same" whatever happens. `readAppRecordSnapshot` in `prototypes/corridor/tools/record-test-support.mjs` reads the real one.
A comparison is worth something only beside a control that must differ, such as saving a kanji.
