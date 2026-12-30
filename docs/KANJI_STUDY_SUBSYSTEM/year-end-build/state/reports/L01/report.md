# L01, a draft that stopped: one list of the levels needs the old host file

Nothing is built. The finder's list by level lives in `prototypes/corridor/corridor.js`, which has another holder today, and the lead asked me to
stop there and name the lines. This was read and counted from the data files; the row's check has not been run for it.

## The lines (numbers of `next` bb937c78e)

- `renderKdxLevel`, line 25945, the choice of kanji in 25966 to 25969: it picks the kanji of a level by `D.kanji[c].kk`. It has to ask the Wall's list instead.
- `renderKdxGrid`, line 25453 and the `heading` above it: it says "201 found". The check wants the level's number to say which kanji are counted ("with a page",
  「ページのある」), because the finder holds only kanji with a page. That heading is made here for every lens, so the level lens needs
  words of its own, which this function has no way to take.
- The Wall's list comes with `ensureCanonicalSheetData` (`D.wall`, `D.wallChars`), which nine places call (kanji pages and what
  leads to them, among others). `renderKdxLevel` and the line on Me do not. They would have to call it and draw again when it is there.

What can be done in modules, without that file: a small module that gives the level of a kanji from `D.wall`; the line on Me (`modules/learner.mjs`,
the row `kanken`); and the Wall's texts that hold a total written by hand (`poster-app.mjs`: 2,904 twice and 5,477; `poster-games.mjs`: 2,136).

## What must not change with it

`D.kanken` also cuts the lessons into tens (`laneMembers`), and the ten a learner has worked on is kept by its number. If that table
changes, a kept lesson names other kanji. So only the finder's list and the line on Me may read the Wall's list, not the lessons.

## What a learner would see change

The finder has 2,582 kanji. Its numbers by level, now and with the Wall's list:

| Level | now | with the Wall's list | on the Wall itself |
| --- | --- | --- | --- |
| 10級 | 80 | 80 | 80 |
| 9級 | 160 | 160 | 160 |
| 8級 | 200 | 200 | 200 |
| 7級 | 201 | **202** | 202 |
| 6級 | 193 | 193 | 193 |
| 5級 | 191 | 191 | 191 |
| 4級 | 313 | 313 | 313 |
| 3級 | 284 | 284 | 284 |
| 準2級 | 328 | 328 | 328 |
| 2級 | 183 | 183 | 185 |
| 準1級 | 164 | 164 | 844 |
| 1級 | 124 | **123** | 2,497 |
| 1/準1級 | 9 | **0** | - |
| 配当外 | 23 | **0** | - |
| none | 129 | 161 | - |

- One kanji changes its level: 芸, from 1級 to 7級.
- 32 kanji lose the two groups that are no level (配当外 and 1/準1級), for example 剥, 叱, 噛 and 齒. The Wall does not have these forms. They keep their
  pages and can still be found by every other way.
- 2級 stays two short of the Wall: 剝 and 𠮟 have no page in Bunki, only 剥 and 叱.
- On Me, "Kanken kanji" would count out of 5,477 instead of 2,453. The learner's own number falls by those of the 32 that they hold.
