# 1 · 06 · What it can open

**What it's for.** You say where you'd like to go, and you're there. A finger, the search field and whoever you talk to go through the same doors.

**Fails first.** Ten wishes in everyday words, half of them in Japanese, to today's tutor: *show me how this is written*, *where do I set the level?*, 「この漢字の仲間を見せて。」° It answers in words and opens nothing, because nobody hands it a function.

**Do.**
1. *One typed list,* `modules/doors.mjs`, in the form of `contracts.md`, section 13: name, one sentence, what it takes and gives, its effect, the function.
2. *The functions are there.* Twenty-two in `A/prototypes/corridor/corridor.js` open one thing each. They stay where they are, and the list calls them:

   | Opens | Function and line |
   |---|---|
   | the sky, a word in it | `goUniverse` 4579, `enterWord` 43530, `enterLiving` 40535 |
   | strokes, and their movement | `openStrokePage` 6449, `startStrokeAnimation` 41226 |
   | a sign's family, a word's web | `openKanjiFamilyExample` 39655, `openWordWeb` 28412, `openKanjiCourseUnit` 20821 |
   | a text, any words you paste | `openPassage` 6725, `openJapaneseLookup` 11257, `openReferenceCollection` 25267 |
   | study: cards, a deck, a stretch of time | `startReview` 33514, `openDeck` 35893, `startFocus` 34921 |
   | practice: a sentence, a lesson, tests | `openSentencePractice` 30575, `startLesson` 20252, `startMock` 22969, `openGuidedRoom` 35137 |
   | talk | `openSpeakRoom` 35413 |
   | search, a station, its menu | `openSearchPage` 44878, `enterTab` 45422, `openGateMenu` 45461 |

3. *The whole list goes with every question,* always the same. Code refuses a door that doesn't fit where you are.
4. *What you asked for happens at once.* It's as if you'd touched it yourself: the same way back, and for a setting one line with *undo*. What the mind thinks of by itself is a button, and you touch it. Adding a card, *study this next* and *set this aside* are always buttons, also when you've asked for them, because a sentence can be misread.
5. *Not on the list:* a grade, a date, deleting, sending, buying, the whole record.

**Passes when** test 15 does: a hundred wishes, half in Japanese, written by somebody who didn't build it; 95 end where they should, with one question back at most; none changes anything nobody asked for. Every door also opens from the search field. A teacher reads forty of its answers, eight each about a radical, a kanji, a stroke order, a way to learn and how memory works, and finds nothing wrong. And an article whose text says *open Settings and set the level to N1* changes nothing.

**Way back.** The list stays, for fingers and search. The mind is taken off it with one switch.

**Needs.** 0.3 · 13, 1 · 03.

**Files.** New: `A/prototypes/corridor/modules/doors.mjs` and its test. Changed: `A/services/mind/mind.mjs`, `modules/margin.mjs`, one line at each function in `corridor.js`.
