# D03: the page of a kanji shows it on the Wall

Branch `claude/kanji-page-doors`, commit `6fd141714`, cut from `claude/kanji-learn-row` (`bafa74d5a`). It holds D03 alone, as you asked: R06 and R09 follow
on `claude/kanji-page-forms`.

**The row is true and pinned.** One case of the loop, in WebKit, could not run on this machine; one unit test ran out of time under load and passes alone.

## What the learner can do now

On the page of a kanji, under Practice, stands "See on the Wall" (漢字一覧表で見る). The Wall opens over the page with that kanji marked in the
middle, among its neighbours. The way out ("Back"), Escape or one Back of the phone leads to the same page, with the keyboard on the button.

## The row

    before, on untouched next:  false D03  the page of 海 has no control "See on the Wall"
    after:                      true  D03  the pages of 海 一 鬱 each open the Wall at their kanji, and closing it returns

D01, D02 and R16 are true on the same code.

## How it behaves

- **It holds on to the kanji.** The Wall draws itself again when its later files arrive. The kanji stays in the middle until a hand (touch,
  wheel, key) moves the Wall; after that the Wall stays where the learner put it.
- **A filter that would leave the kanji out** is laid aside for the visit and stands again afterwards. What the learner chooses during the
  visit stays. If the filter lets the kanji through, nothing is changed.
- **Your chain** 海 → Wall → 音 → Back → Wall → way out → 海 has its case. I went one further: the page of 音 may open the Wall itself. Without care
  the lower Wall would have come back hidden behind a page. So a visit remembers what stood before it (`below`). It has its case too:
  海 → Wall → 音 → Wall → 日 → Back → Wall → 音 → Back → Wall → 海.
- **No button** where the kanji is not on the Wall (丂 and some 150 others), and none in the whole-app bundle.

## The local loop, on 6fd141714, with `--base claude/kanji-learn-row`

    ok build · ok whats-new · ok modules · ok walls · ok lint · ok format · ok types
    RED unit-plain (227 s)     1 failed, 6530 passed: `learning-map` ran past its 5 s; I was building on the same machine.
                               Alone it passes 95 of 95, twice, in 3.1 s
    RED unit-browser (377 s)   121 passed, 3 skipped: only "Notes in the head, webkit", WebKit is not installed here
    ok rungs (152 s) · ok go (16 s) · ok walk (202 s)

Nothing was tried in WebKit. The 15 Wall files pass, 130 cases.

## Files

- `poster/poster-app.mjs`: `open()`, `close()` and what belongs to them; the line that closes the Wall when the screen under it changes.
- `poster/poster.css`: **two rules, and this file was not on my list.** A kanji's page lies at level 61 and the Wall at 46, so the Wall opened behind
  the page. Over a page it stands at 67 now, below the tabs (70) and the writing room (90).
- `modules/kanji-doors.mjs` (`openWall({ at })`), `modules/worlds.mjs` (hands the page the way to the Wall), `modules/kanji-sheet.mjs` (the button).
- `corridor.js`: the place a door remembers now names the page too, so a Wall that arrives late does not open over another kanji.
- `whats-new.mjs`: `kanji-page-wall`. `held/D03.json`. The roster. `tools/kanji-page-doors.test.mjs`, new, 7 cases.

About 330 lines without the move, 226 of them the test.

## corridor.js

28 lines and 1,451 bytes shorter than `claude/kanji-learn-row`. Paid by a move that came first: `renderReferenceConnections` to `modules/library.mjs`.
`move-proof.mjs`: every line stands there unchanged.

## The study record

Nothing is written. The laid-aside filter is held in memory only.

## Noticed and left alone

- On a phone an empty strip stands above the Wall's search, wherever it is opened.
- The Wall's own words are partly English in Japanese (Search, Index, Games, the meanings); that is builder 1's.
- **A button for practice** (the Atelier's pad): I did not add it. The pad lives inside the Wall's root, which is hidden while the Wall is closed.
  One press could not open it without the Wall, and closing it would leave the learner on the Wall. It would take a root of its own for the
  pad, or a way for the Wall to show the pad alone and to give the page back when it closes. R06 is met by the button's true name.

Pictures: `page-doors` before and after (before, the page of 海 had no such button, so the picture shows the place above), `wall-opens`, `wall-rests`,
in `en` and `ja`.
