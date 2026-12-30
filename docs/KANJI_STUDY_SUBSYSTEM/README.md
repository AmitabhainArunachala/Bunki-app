# Bunki Kanji Study Subsystem

Use this folder as the starting context for any kanji work in Bunki. It follows the operator’s 27 November 2026 brief. The Kanji Wall is one doorway into a coherent system of reading, looking up, exploring, writing, testing and reviewing kanji throughout the app.

## The year-end build, 30 and 31 December 2026

A two-day run on kanji is prepared for these days, to end on the afternoon of 31 December, Japan time. Its brief, the
ground it stands on and the seed of its scoreboard are in [year-end-build/](year-end-build/README.md). If you change
kanji code in these days, read them first, and ask the coordinating session named in the brief before you touch a file
that one of the run's changes holds.

## Read in this order

1. [CONTEXT.md](CONTEXT.md) defines the language for characters, readings, relationships, assessment and learner evidence.
2. [SURFACES.md](SURFACES.md) shows where those things already live, what each action does and which builds contain it.
3. [ASSESSMENT_AND_REFERENCES.md](ASSESSMENT_AND_REFERENCES.md) maps official Kanken, JLPT and Japanese school expectations and compares dedicated products.
4. [MASTERY_AND_BUILD.md](MASTERY_AND_BUILD.md) gives the exercise inventory and the contracts for connecting new work to the app.
5. [BOUNDARY.md](BOUNDARY.md) says which files are the kanji module, what they may borrow from the app, and through which methods the two speak to each other.
6. [units/README.md](units/README.md) is about a table of 152 units over the everyday kanji, a draft that no screen reads yet.

## The experience to build toward

A learner can arrive at 音 from a reading, the Kanji Finder, Sky, a school-grade lesson or the Wall. The existing character entry remains a place to understand 音. From there they can see it in 音楽 and 音色, inspect what is known about a relationship, go into the quiet writing room, or choose a practice task. From a Wall selection such as Kanken 10級, they can eventually open practice for that exact level and choose an actual question family. From a result, they can inspect what they answered, revisit the source, and decide what to start reviewing.

Each route carries the character or exact word identity, the selected scope and a return point. A learner’s progress shows the skill actually tested, including whether the response was prompted, independently produced or revisited later. The app reuses its existing learner record, assessment and scheduling boundaries when the contracts fit.

## Read the current poster correctly

The live `19619` Wall was visually inspected on 27 November at the same 音 selection as the supplied screenshot. The 10級 isolate slice shows 80 characters out of a 5,477-glyph wall corpus. It has independent order and color controls, Wall/Grouped/Scale views, search and filters, relation highlights and an 音 detail panel. The later V6 overlay added an eight-tab index and four arcade activities. Use the scope and asset pins in [SURFACES.md](SURFACES.md) for the version you are building on.

Two concrete findings to carry forward:

- Kanken filtering, a Kentei micro-lesson and a Kanken-style assessment are separate actions. Today’s Wall has a filter and short quiz affordances. A future Kanken entry from that same selection should declare its level, available task families and scoring scope.
- The Wall’s current “in SRS” ribbon can count Frontier recommendations. Durable enrollment and skill evidence need distinct counts. See the current formula and quiz enrollment behavior in [SURFACES.md](SURFACES.md).

## Source order for future builds

1. Current operator decisions and the [Bunki product constitution](../operator/BUNKI_CURRENT_PRODUCT_CONSTITUTION_2026-08-15.md), especially §4 on learning and §6 on the quiet writing room. Read the root `CONTEXT.md` in the selected product ref for inherited learner-record and assessment language.
2. The exact preview bytes or selected source ref for the feature in scope. The Wall on `19619` is a runtime overlay. Its top-level build identity alone cannot identify the Wall code. See the source table in [SURFACES.md](SURFACES.md).
3. The existing kanji work in `docs/kanji/KANJI_NEXT.md`, `LIBRARY_INVENTORY.md`, `FIRST_FAMILY_LEARNING.md` and `SHIKI_SHOKU_FAMILY.md` on the integrated product line. The current universe ledger is `~/.dharma/bunki/PROGRAM/VISION-UNIVERSE.md`. Use its keep list and the operator’s exact gesture and relationship decisions for Sky, the Wall and Living World work.
4. Versioned official test and curriculum references for assessment claims. Use the dedicated-product comparisons for design ideas. [Assessment and references](ASSESSMENT_AND_REFERENCES.md)

## Keep this folder current

For a kanji change, record the surface and owner, the exact source or data revision, the learner action and its effect on the record, the relevant test and any evidence that remains unavailable. Update the relevant file here when a claim changes. Keep corpus size, usable content coverage, enrollment, review state and assessment results explicit. If the selected build lacks the relevant docs or source files, use `git show <ref>:<path>` with the snapshot recorded here.
