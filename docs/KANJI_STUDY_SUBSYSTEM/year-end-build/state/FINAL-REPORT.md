# Kanji build: the final report of the two days

**The scoreboard stands at 16 of the 55 rows of this run, 16 of 66 in all. It began at 2.** Eight changes have landed in `next`, the working version. The public version is untouched. I measured the score last at 10:41 this morning, your time, on exactly the version that stands in `next` now. Finished or nearly finished work for 30 more rows waits on its branches.

## What has landed, and what a learner notices

- **First screen:** on a phone, 表 at the right edge opens the Kanji Wall. Before, the sign for reporting a fault lay over it. (#405)
- **Reading drill on the Wall:** a question no longer shows its own answer, and a reading found only after a miss no longer counts as known. (#402)
- **True numbers:** the reference library no longer offers an empty list of kanji, and the practice inside a kanji announces as many questions as it asks. (#398)
- **Writing studio:** its filter and the line at its foot go by the level of the kanji you practise. Before, they said 10級 for every kanji. ほん is right for ～本. A line says that practice marks are kept only on this device. (#408)
- **Typed answers in the studio:** a reading has to read all that stands in the frame, so お金持ち takes おかねもち. 回る、回す takes both verbs. The empty field no longer shows the answer. (#412)

Three changes show a learner nothing: the scoreboard itself (#392), sixteen older kanji test programs that no machine ran and that now run on every change (#395), and three repaired checks of the scoreboard (#415).

**One mistake was mine.** #398 took away the empty list, and a test that only GitHub's full check runs still opened it. The app was right, and another session repaired the test (#419). I should have run that test before the change went up. In January I run the tests of the full check that open the same screens first.

## What waits, and why

There are two reasons:

- **New building was stopped at 22:49 on 30 December, your time.** The coordinating session passed it on, and I kept to it.
- **A new kanji app is being built in another session.** That session wrote this afternoon that my waiting changes collide with it in many files. Landed one after the other, they would give Bunki two ways to kanji, two lists of levels and two addresses. So it compared each change with the new app. Its first result came at 16:10: almost all of it is wanted, and nothing lands today.

This is what waits, and what that first result says about it:

1. **The way to the Kanji Wall** in the menu of every page, with one step back to where you were (3 rows). It goes into the new app.
2. **Waiting kanji on Today:** a line of their own, a start for them alone, and a closing screen that says how many kanji it was (3 rows). It goes into the new app.
3. **Kanji in Learn, and a kanji's page:** a row in Learn, "See on the Wall", a button under the strokes that says what it opens, and old forms without a page that no longer look like buttons (4 rows). The row in Learn is undecided. The rest goes into the new app.
4. **The Wall as one module** that Bunki opens through one entry, with an address of its own that also works offline (10 rows). The entry and part of the address land later. The rest is undecided.
5. **The Wall on a phone and in Japanese** (2 rows). Both go into the new app.
6. **The twelve levels with their counts, and one level table** for the finder and Me, to which you said yes (2 rows). The counts land later, the table goes into the new app, and the finder's part is undecided.
7. **The review card of a kanji:** each reading once, no empty line, and an undo button that covers nothing (3 rows). The button is wanted. The readings are undecided.
8. **Two papers** that say what belongs to the kanji module (2 rows). They are undecided.
9. **Seven older test programs** that failed without anybody seeing it, now repaired (1 row). They land first in January.

I was asked to contradict where that result is wrong, and I did. One point is wrong: the address has no part that could land without the rest. Three can't go as planned, because they need changes that are undecided or are not meant to land. I have not seen the new app, so I judged only my own side.

**Nine rows are not done.** The end of a unit of the kanji course is written and not tried (2 rows). Two things are not begun: the rare kanji that the finder and the Wall answer differently (1 row), and the moves out of the large main file (5 rows). One row was true and is lost for good (question 2 below).

## What I need from you

About the waiting changes: nothing today. **I withdraw my question whether they may land in January one after the other.** Try the new app first. Then that session can show you the comparison with my answer to it, and you decide what is taken over, what lands and what falls away. If you want one of these changes in Bunki sooner, tell me here.

Two older questions are still open:

1. **May every page that names a Kanken level take it from the Kanji Wall's list?** Bunki has three lists of which kanji belongs to which level, and they do not agree. 芸 is 7級 on the Wall and 1級 on its own page. You said yes for the finder and Me. The page of a single kanji, the pages of words and idioms, and the lists in the reference library still read the old list. I would take the Wall's list everywhere, in the new app too, so that a kanji has one level wherever it is shown. Until you answer, those pages stay as they are.
2. **May a change count as read by both reading robots when one of them read the version just before the newest `next` was taken in?** One of them, Devin, reads a change only once. The reading drill (#402) needed a second round. So Devin read every line of it, but not the very version that landed. My own rule on the scoreboard is stricter, so that row is false and stays false. I would leave the rule strict. It costs one row and nothing in the app.

## What was not checked

- **No real phone.** Everything ran in browser windows of a phone's size, in Chromium and in Safari's engine for computers.
- **GitHub's full check of today's version is not quite through.** At 16:20 your time 200 of its 217 programs were green and 17 were not. The session that sorts them found no new fault in the app. Three of the 17 come down to two questions of looks that wait for you there: how high the kanji stand on a word's page, and a few labels outside the fixed letter sizes. Eight are tests that are old or too impatient, and six failed because of the machine. As far as the causes are known, none comes from this run's changes.
- **The waiting changes were tried together, not one by one as they would land.** I joined all of them with `next` in one copy (`claude/kanji-joined` on GitHub, only for comparing). There 44 of the 55 rows are true, and 46 with two small repairs to the scoreboard. Of the 31 rows that need a browser, 30 are true in Safari's engine as well. I also ran 61 programs of the full check on it: 54 are green, and I can put none of the seven reds down to a waiting change.
- **Seven waiting pieces still need a fresh reader.** Nobody else has read the level table for the finder and Me, the one entry, and the address. Four were changed after their reader had been there: the Wall on a phone, the Wall in Japanese, the twelve levels, and the cut between the Wall and the rest of Bunki. Nobody else has read the repair of five checks that looked too soon or compared with the wrong version either.
- **A small fault of the app is not repaired.** On a slow connection the Wall's index of levels names wrong totals until all kanji have loaded, for example 133 instead of 2,497 for 1級. They stay until the menu is opened again. No learner's data is touched.
- **Three of the 16 true rows are not held by the required check,** so they could be lost unseen. Two ask GitHub what has landed, which that check cannot do. The third says that practice marks stay on this device. That changes in January, when backups begin to hold them, so its check has to be adapted first.

## The first three slices for January

All three belong to Bunki itself, whatever becomes of the new app:

1. **The seven older test programs.** They are finished and collide with nothing. The small repair of five checks goes up beside them.
2. **A kanji at rest no longer blocks the practice.** I saw this fault in the running app this afternoon. If you have put a kanji to rest and then practise only kanji against the clock, its card still comes up. It takes no answer, says "Could not save. Nothing was lost.", and stays until you end the round. The repair is written and tested inside the change for Today, and it can go up alone.
3. **One level for each kanji in the finder and on Me.** You said yes to it on 30 December. It is finished, it still needs a reader, and it has to be cut loose from the changes to the Wall that it was built on.

New work waits for your word. My first proposal would be the four choices in the writing studio: they hardly test anything, because the wrong ones come from only 71 words.
