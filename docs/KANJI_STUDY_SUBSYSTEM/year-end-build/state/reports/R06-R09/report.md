# R06 and R09: each button on the page of a kanji does what it says

Branch `claude/kanji-page-forms`, commit `6995227e0`, cut from `claude/kanji-page-doors`. **Both rows are true and pinned.**

## What the learner notices

- The button under the strokes is called "See the stroke order · 9 strokes" (筆順を見る · 9 画). It opens the quiet room, as before.
- A form of a kanji without a page (歳 → 歲, 肉 → ⺼) is still named, with what it is ("old form"), and no longer looks like a button. Every form
  that has a page can be pressed as before.
- In the reference library a record without a character ("CE-000013") is not named at all. A character that the library knows nothing else
  about (㵎) is named and is nothing to press.

## The rows

    before, on untouched next:
    false R06  the control on the page of 海 says "Practice writing 9 strokes" and opens the writing room, which takes no stroke
    false R09  the page offers another form that has no page: 歳 → 歲, 肉 → ⺼, 辶 → ⻌, 邑 → ⻏, 阜 → ⻖; in the library 24 related forms on
               26 pages lead to a page with nothing on it (寬 → CE-000907, 舊 → CE-001189)
    after:
    true  R06  the kanji page says "See the stroke order 9 strokes" and "筆順を見る 1 画" and does so; the writing room holds only its own controls
    true  R09  33 kanji pages name another form, and each form that can be pressed there or on 26 pages of the library has a page

D01, D02, D03, R10a, R10b, G02 and E04 are true on the same build.

Whether a form has a page is asked of the same records that the page is made of (`kanjiEntryRecord`; in the library the entry itself). There is no list of
kanji in the code. A page counts when it can say a reading or a number of strokes; in the library a meaning counts as well.

## The local loop, on 78fe71f5d, with `--base claude/kanji-page-doors`

    ok build · ok whats-new · ok modules · ok walls · ok lint · ok format · ok types · ok unit-browser (139 s)
    RED unit-plain (228 s)   one case: `voice-front-no-leak` ran past its 5 s while I ran other scripts beside it. Alone: 23 of 23
    ok rungs (156 s) · ok go (16 s) · ok walk (201 s)

On the merged head 6995227e0 I ran `kanji-page-doors` and `kanji-learn-row` (23 of 23) and the nine rows above. The contracts job on this head was
still running when I wrote this; its result comes with my next message. Nothing was tried in WebKit.

The scripts your brief names, on this change and on untouched `next`:

- `verify-writing-room.mjs`: 51 of 51 on both.
- `verify-reference-connections.mjs`: "read-only source records expose attested related forms" passes on both. The script passes 29 of 33 on both.
  The failing four are not the same ones on both: all but one look for an element that the page has just drawn anew, and one on `next` timed out.
- `test-kanji-page.mjs` does not exist in the repository.

## Files

`modules/kanji-sheet.mjs` (the button's name; the forms), `modules/library.mjs` (the related forms, moved there in the change before),
`whats-new.mjs` (`kanji-page-forms`), `held/R06.json`, `held/R09.json`, four more cases in `tools/kanji-page-doors.test.mjs`. `corridor.js` is not touched.
The old name of the button stood in no test. The study record: nothing is written.

## Left alone

- The second button for real practice (the Atelier's pad): the report on D03 says why, and what it would take.

Pictures: `page-strokes` (海) and `forms` (歳), before and after, `en` and `ja`.
