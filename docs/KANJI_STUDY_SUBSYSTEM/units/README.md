# The table of 152 units

`units.json` puts the 2,136 everyday kanji (常用漢字) into 152 units, in one order of study. Each unit has an id, a title, the
units that come before it, and its kanji. No kanji stands in two units, and none is missing.

No screen of Bunki reads this table. It lies here so that a later step can decide about it with the table in hand.

## Where it comes from

It was worked out by a program on 7 November 2026, as a draft of a larger paper, and then lay on a side branch. This copy
is taken from the commit `e65b4e532a1b40f28b483e13397aacf03671aa9f`, file
`prototypes/corridor/data/kanji-units/manifest-draft/MANIFEST-DRAFT.md`.

- The first 13 units are those of the kanji course that Bunki has today: 51 kanji, three or four in a unit.
- The other 139 units hold the remaining 2,085 kanji, from 10級 to 2級. Inside one level the program sorted them by radical and
  by the number of strokes, and cut the list into even pieces of 14 to 17. Each unit comes after the one before it.

## What it is not

- It is not checked by a person. The titles name radicals and not a thought behind the unit, and the pieces are even by
  count. Whether a learner is well served by this grouping is an open question for somebody who teaches Japanese.
- It is not complete as teaching material. The draft also gave readings, example words, look-alikes and learning aims for
  each kanji. They are left out here, because nobody has checked them; the draft still has them.
- It says nothing about 準1級 and 1級.
- It is no level that a learner reaches, and nothing in the study record knows it.

## Before a screen teaches from it

What a learner is taught from is the owner's to decide. The first screen that reads this table needs that word, and a
reader of Japanese who has gone through the units.

The row L04 of the kanji scoreboard compares the units and their kanji with the draft.
