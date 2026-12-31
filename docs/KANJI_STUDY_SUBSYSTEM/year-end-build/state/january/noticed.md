# Things noticed and not repaired

What the two days turned up beside the rows of the scoreboard. Nothing here is urgent, and nothing here loses a learner's
data. The first group is worth a slice of its own, because a learner meets it on every kanji.

## In the writing studio (`poster/poster-practice.mjs`)

- **The four choices hardly test anything.** Over the 5,214 reading questions of the 2,576 kanji the wrong choices come from
  only 71 words. あそこ stands in 1,925 of them. In 46 of 100 questions all three wrong choices are among the twelve most
  frequent, and only in 15 of 100 does one of them begin or end like the right reading. `findReadingDistractors` in
  `corridor.js` already has a better way for a given word (it looks for words with the same kanji and the same ending); the
  studio does not hand the word over. That would be a join of what exists.
- **31 words cannot be typed in romaji at all,** those with ん before a vowel or a y: 金曜日, 原因, 今夜, 禁煙 and others.
  `kin'youbi` becomes きんにょうび, because `normalizeKanaInput` turns `n'` into `nn` one line before it doubles an `nn` that
  stands before a vowel. With the two lines exchanged, all 31 are taken, no other right reading is refused, and the nine tests
  pass (a fresh reader tried it in a copy over the whole list). Typing kana works.
- **The writing step often names a reading that the word does not have.** 1,291 kanji get a prompt with a word. In 771 of them
  the kana asked for is the kanji's own first reading and not the one in the word: 「場＿」（ばあい）の あう, 「上＿」（じょうきょう）の
  みやこ. For 何 the prompt shows the list's raw "なん; なに".
- **The sentence after an answer can name another reading than the one shown:** "何（なん） … uses its Kun'yomi 「なに」", and for
  回る、回す only まわる.
- **For 回る、回す the right choice stands out**, because it is the only one with a 、. Two other entries with two spellings, 川; 河
  and 足; 脚, are asked in that form as well.
- Small, from the same reader: `mawaru; mawasu`, `mawaru/mawasu` and `mawaru・mawasu` are refused, while a comma or a blank is
  taken. The label "ことば：" stands beside 言葉 and gives its reading away. The test for the empty field looks at it when a
  question opens and not after a miss.
- Labels, hints and buttons are in English also when the app is in Japanese. That is row R14 (`claude/kanji-wall-japanese`).

## On the Wall

- **Its index by level can name wrong totals.** The Wall stands with the first 2,430 kanji that have a level, and the rest is fetched after that. Opened before the rest is there (View, then the index by level), the index says 2級 183, 準1級 164 and 1級 133 in place of 185, 844 and 2,497. It keeps these numbers after the rest has arrived, until the menu is closed and
  opened again. Tried on `next` (4c6b93891) with the later files held back for four seconds; on a quick line the numbers were right from the start. Where: `poster/poster-app.mjs`, line 4267, draws the open index anew only when its tab is `skip` or `radicals`. It should do so for every tab, and as long as `data.hasFullKanken` is false a level
  should have no number instead of a wrong one.
- **The new list of levels has the same first moment** (`claude/kanji-level-view`, seen on the joined copy): 7級 201, 2級 183, 準1級 164, 1級 133 until the rest arrives. It then draws itself anew and is right. Settle it before that branch goes up: no total until all kanji are there. The check comes first and by another hand: with the later files
  held back the list names no wrong total.

## Around the scoreboard

- **L03 cannot be pinned yet.** Its check asks that no backup holds the practice marks. In January Export begins to write them,
  and on that day the sentence in the studio changes. The check has to accept both: "not in the backup" while it is so, and the
  new sentence after it. Repair it in a change of its own, before the one that lets Export write. The paper
  `docs/migrations/backup-device-part.md`, "First read, then written", step 4, does not name this yet.
- **G04 belongs before a landing.** When Codex finds nothing it leaves only a summary, and a second reading writes over it. After
  the landing nobody can show the first one any more. `node scripts/prototype/kanji-checks/G04.mjs <number>` judges a change that
  is still open.
- **What G04 takes for an answer** (`speaks` in `G04.mjs`) can never be exact. None of this stands in the public records so far;
  a fresh reader made it up. Refused although it is an answer: a single character (済), a sentence that begins with `/tmp`, a
  labelled link that says all by itself ("[Repaired in 616d95c33](…)"). Taken although it says nothing: two links in one line, an
  address without `https`, a quote whose second line has no `>`, a bare commit number, an order with a signature below it.
- **One answer for two findings** (Devin on #415). Findings that a robot writes into the text of its review, and not on a line, share one
  link. One comment that gives the link passes for all of them, also when it speaks of the first alone. No kanji change has had such
  a finding. G04 could name the case beside its result, so that somebody reads whether the answer speaks of all.
- **What L02 does not see** (same reader). A verdict read aloud by another way than a name on the element (`aria-describedby`, a
  `<title>` inside a drawing, `aria-valuetext`), a wrong number that is only read aloud, and クリア as a word. It also refuses two
  lists that would be right: one with a button named "Clear the filter", and one that writes "1 is" beside "2 are" inside a
  counter. The list on `claude/kanji-level-view` has none of these.
- **L02 is not to be pinned before this is repaired** (Devin on #415, tried in the running app). In the Japanese look it also takes the
  English word beside a number. That is needed as long as the Wall has no Japanese names for its steps, as on `next` today. Once
  the Wall is Japanese (row R14), the Japanese look has to ask for the Japanese names alone. The test for the repair: a list whose
  words stay English in Japanese comes out as false.
- **Four smaller things in the same two checks** (the last reader of #415). L02 stops with an error, and does not say false, when the first look at
  the list shows no row at all or none for 10級. It takes a list that writes "finished" on every row only when the list is opened again, because it looks for judging words in the first three looks alone. It refuses
  a right list whose row shows the same number twice under one name. And in G04 an order to a robot on the same line as an answer makes the answer count for nothing, so an order goes on a line of its own.
- `scripts/ci/battery.test.mjs`, line 767, keeps the job "Node contracts" red on `next` and on every change. It is not part of
  the required check. Behind it a second fault of that job would be seen only by somebody who reads the log.

## In the kanji sitting of Learn

- **A kanji at rest blocks it.** Learn, Timed practice, "Kanji only": the sitting takes every saved kanji, also one that the learner has put to rest. Its card comes up, "Good" stores nothing, the page says "Could not save. Nothing was lost.", and the same card goes on standing. Seen in the running app on `next` (c1992ee85) on 31 December. The repair is part of `claude/kanji-waiting` and has a
  test there (`tools/kanji-review-door.test.mjs`, "one at rest never comes"). If that branch does not land as it is, this one line should go up by itself.

## In the tests of the complete run

- **Two programs ask for the calendar day and are red between 00:00 and 04:00 UTC:** `prototypes/corridor/tools/verify-corridor.mjs` (the rows "dojo · grading the taken card writes the deck" and "dojo · a drill grade writes evidence only") and `prototypes/corridor/tools/verify-source-kanji-practice.mjs`. The app files a day's numbers under the study day, which begins at
  04:00 of the learner's clock (`modules/study-day.mjs`). #421 of another session repairs both.
- **One program will turn red with a newer Chromium:** `prototypes/corridor/tools/verify-prefetch-lifecycle.mjs`, case `real-pagehide-close`, puts an `unload` listener into the page to watch it close. Chromium 159 answers that with an error in the console, and the case allows no error. With the version GitHub uses today (153) it is green. The app itself has no such listener.

- **`type-ruby` counts every text size written as a number, and most of the Wall's stylesheet is written that way.** It is red on `next` with about a thousand such lines. The waiting changes alter five (`kp-atelier-pill`, `kp-chip button`, `kp-chip-clr`, `kp-drill-btn`, `kp-slice-bar`) and add four (`kp-pos-btn > [lang='ja']`, `kp-level-name`, `kp-level-tiers`, the entries of the
  menu of levels). Whoever brings the Wall onto the app's one ladder of sizes finds them there.

## Elsewhere in the app, seen in passing

- **The Speak room can swallow what a learner types** (`speak.js`, `paintStatus`): when the tutor's turn ends while they type,
  the box is drawn anew and the field loses the cursor. The test `speak-four-voices.test.mjs:695` trips over it now and then
  (log, 14:09).
- **Safari's engine can stand still on one article.** The walk `bars-floats-clear` hung in 2 of 309 rounds on `next`, always on
  the same article. The cause is not found (log, 16:06).
- The list "New in this build" cannot say "not on this machine". In a browser that draws without a graphics chip the older first
  screen stays, and what is new on the newer one is not there.
- In a window lower than about 660 pixels (a small phone's browser with its bars showing, or a phone held sideways) the column on
  the first screen is longer than its place and scrolls. 表 can lie below its edge there; the menu still leads to the Wall. It was
  so before this build.
