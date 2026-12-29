# The learning loop

One algorithm that decides, for any learner at any level, what to do about a difficulty. It names no field, hobby or
person. What differs between two learners is their record; what differs between two levels is the dictionary behind it.

| Part                                            | What it is                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------ |
| `prototypes/corridor/modules/learning-loop.mjs` | The algorithm. No Japanese in it, no screen, no storage, no clock, no AI |
| `prototypes/corridor/modules/learning-map.mjs`  | Bunki's record read as evidence, and what rests on what in Japanese      |
| `prototypes/corridor/modules/learning-room.mjs` | The one screen where it asks and teaches, at the head of the lessons     |
| `tools/learning-loop-sim.mjs`                   | Pretend learners whose real gaps are known, to see whether it finds them |

## Three loops in one

**About the learner.** The record is the only memory. Everything believed about a learner is worked out from their own
answers, so a withdrawn answer takes its consequences with it, the order in which answers arrive makes no difference,
and nothing known about one learner reaches another. Help counts as help: a right answer on the day the thing was shown,
by itself, in a part of it or in a word that contains it, proves nothing. No belief falls because time has passed.

**About the difficulty.** When something goes wrong:

1. Name what exactly was asked: this word's reading, this kanji's meaning, two characters told apart.
2. List what could be behind it: the thing itself, each part it rests on, or a slip. Several can be true at once.
3. Ask the question that settles most per second, and first the one that several difficulties share.
4. If a part fails, treat it the same way, one level down.
5. Teach only what is missing, then return to the task that failed.
6. Ask again without help, on a later day, somewhere it has not been met. Only this closes the difficulty.

**About the teaching.** There are three ways to teach: read it through, say it first and then look, or see the same
reading at work in other words. A way is judged only by the first unaided answer on a later day in a new place, never by
how well it went at the time. Ways that hold are chosen more often, and an unsure way is still tried now and then. It says
nothing about which is better until each has been tried eight times.

## What it may not do

- It writes ordinary lesson rows and nothing else: no review grade, no review date.
- It never says a learner knows or does not know something. It says what was missed and what stands under it.
- It asks nothing it cannot ask fairly: four different answers, one right. The core dictionary keeps one reading a
  word, so the others come from the full one (`tools/build-other-readings.mjs`): 毎月 is never asked with both つき and げつ.
- After three failures in a day a thing is left alone until another day.
- With nowhere new to ask, it keeps quiet and does not repeat the old question.
- AI models have no part in it. One could later suggest a relation or write an exercise; the evidence decides.

## Where it stands in the app

| Place       | What it does there                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| Today's sky | A kanji under several missed words comes before them. A word proved since is no longer shown as missed |
| Lessons     | "What's behind your misses" comes first, when there is something to find out, and only then            |
| Speak       | Gets the same picks from Today, with the same reasons                                                  |

It reads reviews, drills, quick checks, lessons, the kanji course, practice tests and what was learned from them, Speak's
marks, look-ups and "not yet" marks. **It does not read** sentence practice, shared study decks or the guided session yet.
SRS review itself is untouched.

## What rests on what

Only what the dictionary can show. A word rests on the readings its kanji take in it: 電話 on 電 = でん and 話 = わ. 82% of
the 7,717 words written with kanji divide this way; the rest, such as 今日, are learned as a whole. A kanji's meaning
rests on a piece of it only when that piece is itself a kanji taught no later. How strongly one thing rests on another
starts as a guess and is corrected by the learner's own answers. **Nobody who teaches Japanese has reviewed the guesses.**

## What was measured

Thirty pretend learners in each row, never used while the algorithm was being tuned. The figures are the share of review
cards answered at the end: words they practised / words they never practised. _Random_ takes the same steps but picks the
cause at random. _Again_ shows the missed card once more.

| How the pretend learner forgets | Level    | Loop    | Random  | Again   |
| ------------------------------- | -------- | ------- | ------- | ------- |
| Words rest on their parts       | beginner | 11 / 3  | 8 / 3   | 7 / 2   |
|                                 | middle   | 34 / 16 | 25 / 14 | 26 / 11 |
|                                 | advanced | 74 / 47 | 56 / 44 | 66 / 42 |
| Half of them do                 | beginner | 17 / 5  | 11 / 5  | 22 / 4  |
|                                 | middle   | 40 / 19 | 30 / 19 | 46 / 17 |
|                                 | advanced | 76 / 48 | 59 / 47 | 73 / 46 |
| None do                         | beginner | 27 / 9  | 17 / 9  | 58 / 9  |
|                                 | middle   | 54 / 26 | 38 / 26 | 71 / 26 |
|                                 | advanced | 84 / 50 | 63 / 50 | 81 / 50 |
| The relations are partly wrong  | beginner | 7 / 3   | 6 / 3   | 7 / 2   |
|                                 | middle   | 24 / 16 | 21 / 14 | 26 / 11 |
|                                 | advanced | 65 / 47 | 52 / 45 | 66 / 42 |
| Answers are noisy               | beginner | 8 / 2   | 8 / 3   | 7 / 2   |
|                                 | middle   | 25 / 14 | 22 / 14 | 26 / 11 |
|                                 | advanced | 63 / 45 | 52 / 44 | 63 / 42 |

- Finding the cause beats picking one at random on practised words in 14 of the 15 rows.
- Where words rest on their parts, it also beats showing the card again, and it carries over to words never practised.
- **Where they do not, showing the card again is better for beginners and the middle, by a lot.** So this stands beside
  ordinary review and does not replace it.

Speed on a record of 65,700 answers, on the build machine: 1.1 s to read it the first time, in a quiet moment, then
10 ms for one more answer and the next decision (95th percentile). A phone has not been measured.

## Checked by a second reader

A separate review of the code found ten faults, all fixed, each with a test that fails without the fix. The worst: a
right answer could be marked wrong, because the word has another reading; the room could stop at a word it had no
question for; fifteen misses it could do nothing about silenced it. Afterwards every possible question was made once or
twice, about 93,000 in all, and none had a second reading of the word among its wrong answers.

One thing is left as it is: seeing the right answer after a question is not counted as help with the next word that
shares a kanji.

## Not known

Whether a real person learns more. Pretend learners show that the algorithm finds gaps that were planted; they were
written by the same hand as the algorithm. The first honest test is with people: after a month, are words that came back
this way answered unaided more often than missed words that only went through review? If not, it should go.

## Next

1. A teacher of Japanese reviews a sample of the relations and the starting strengths.
2. The rooms that are not read yet.
3. Grammar and listening: more kinds of question, the same algorithm.
4. The month-long comparison above.
