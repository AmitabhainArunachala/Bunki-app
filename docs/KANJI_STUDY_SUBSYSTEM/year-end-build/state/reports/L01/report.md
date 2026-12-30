# L01, my part: one list of the levels, for Me and the Wall

Branch `claude/kanji-level-list`, def3c7c38, on top of `claude/kanji-level-view` 142606952. Pushed, no pull request. `corridor.js` is untouched, so the
kanji finder still counts from the old table: that is the second part, and the row is not true before it.

## What changed

1. **`modules/kanji-levels.mjs`**, new: which kanji stands on which level, read from the Wall's list and from nothing else. It imports nothing.
2. **Me, "Kanken kanji"**, counts with it. The list comes after the page. Until then the line says "counting your kanji…" /
   「漢字を数えている…」 and shows no number; if the list cannot be had, the line is left out until Me is opened again.
   `corridor.js` needed no new line for it: `ensureCanonicalSheetData` was already offered to the modules.
3. **The totals in the Wall's texts are counted**, not written: the Kodansha line in the menu of the sets, the two notes in the index, and
   the card of the Speed-Hunt. Before the lists are there, these texts name no total.
4. **A What's-new row**, `one-level-list`. Its first sentence (芸 under 7級 in "Kanji by shape") becomes true with the second part, so
   the branch should not go into `next` without it.

## For the second part: what the module offers, and how the finder should ask

    import { kankenList } from './modules/kanji-levels.mjs';
    const list = kankenList(D.wall);     // null until the Wall's file is there; cheap to call again, it keeps what it read
    list.levels                          // the twelve names, 10級 first
    list.total                           // 5,477
    list.has(c)
    list.levelOf(c)                      // '7級', or null
    list.kanjiOf('7級')                  // its kanji, in the order of the file; [] for a name that is no level

Lines as they stand in `corridor.js` on `next` e28a34cac:

- **`renderKdxLevel`, 25966 to 25969.** Take the kanji of the level from the list and keep those with a page:
  `list.kanjiOf(shown).filter((c) => owns(D.kanji, c))`, then the same sort as today.
- **No list yet:** `if (!list) ensureCanonicalSheetData().then(…)`, and draw the finder again when it is there **and the learner is still on this
  lens**. Until then show the levels to press but no kanji and no number. If it does not come, say so; do not fall back to `kk`.
  The call must not be repeated by its own redraw when the file cannot be had: Me keeps a flag for that (`meListMissing`).
- **`renderKdxGrid`, 25470** (`D.kanken[c]?.kk`, the level under each kanji): `kankenList(D.wall)?.levelOf(c)`. This grid serves every
  lens, so without the list a kanji there simply carries no level.
- **The heading, 25453.** The level lens must say which kanji it counts, or the check compares its number with the Wall's: "202 with a page" /
  「ページのある漢字 — 202」. `renderKdxGrid` has no way to take such words today; it needs one more option beside `mark`.
- **Leave alone:** `D.kanken` itself, `laneMembers` (20218), the kanji's own page (42164).

## What a learner sees change

- **Me:** the line counts out of 5,477 instead of 2,453. Its own number falls by those of 32 kanji that the learner holds and that stand on no
  level of the Wall (for example 剥, 叱, 噛, 齒).
- **The finder, after the second part:** 7級 has 202 kanji with a page instead of 201 and 1級 has 123 instead of 124 (芸 moves). The other ten
  levels stay. The 32 kanji above leave the groups 1/準1級 (9) and 配当外 (23), which are no level; they keep their pages and are still found every other way.
  2級 has 183 with a page and 185 on the Wall: 剝 and 𠮟 have no page.

## Tests and checks

- Written first and seen red: two cases in `tools/poster-readings.test.mjs` (the module), one in `tools/poster-skip-scope.test.mjs` (the texts).
- **An assertion I changed, in a test that is not mine.** `poster-skip-scope` looked for "2,904", "3,002" and "98" in the *source* of
  `poster-app.mjs`, which is what this row forbids. It now looks for every one of the same marks in the note as it stands on the page, in English
  and in Japanese. The new case beside it takes two kanji out and sees the numbers fall.
- The list of files in `tools/saved-answer-source.test.mjs` has the new module (64 to 65).
- The Wall's node tests on this head: 192 pass, 0 fail. `tools/saved-answer-source.test.mjs` passed on the first commit of this
  branch (2bb957969, 19 minutes); an earlier run was red only because I
  changed the branch in the folder while it read the files.
- **The row, on my part alone: false, and only for the finder:** "the finder says 201 for 7級, the data holds 202, the finder says 183 for 2級,
  the data holds 185, the finder says 164 for 準1級, the data holds 844 and 1 more". Me, the Wall and the texts are no longer named.
- No loop, no lint and no browser file has run on this head: the work was paused. The strict check of L02 is true on its build.

## Noticed

- Me now loads the eight files of `ensureCanonicalSheetData`, about 7 MB, for one of them. A phone has them already, because
  the service worker keeps them, but it reads them again each time the app starts and Me is opened. I found no smaller way without `corridor.js`.

**The study record: nothing.** No new kind of card, field or storage name.

## The pictures

390 by 844, Me before and after, in English and Japanese.
