# Checks, writer A: 19 rows

Branch `claude/kanji-scoreboard`, last commit 34758578e, working copy `/home/user/w/scoreboard`, nothing pushed.
Rows: R18, D01-D04, V01-V03, R06-R09, R10a, R10b, R11, R12a-c, R16. `C/` is `prototypes/corridor/`.

State: **all 19 are false on untouched `next`, each for the reason in its line, and each was seen true on a trial build with a
throwaway change. None is broken and none is true already in its last run.** The trial builds are deleted.

`open({ lang: 'ja' })` now puts `ui=ja` into the address, because the app takes its language from there and not from the browser.

## The rows

Times are from the last run, on a machine that others were using; quieter runs were up to three times faster.

| Row | What it says on `next` | Time | Throwaway change that made it true |
|---|---|---|---|
| R18 | the learner walk has no step that looks at the real first screen | 0.8 s (true: 12 s) | a `first-screen` step in a copy of `learner-walk.mjs` |
| D01 | no row for the Wall in the menu on Today, Read, Learn, Words, Me, Review | 13.8 s | a Wall row in every menu |
| D02 | Learn has no row that begins with Kanji among its 8 rows | 2.9 s | a "Kanji" row; the phone's Back closes the Wall |
| D03 | the page of 海 has no control "See on the Wall" | 4.3 s (true: 24 s) | that button, going to the kanji |
| D04 | on the first screen (star7) the Wall seal is 50x48, the report button 44x44; they share 44x38 | 19.6 s | the report button moved |
| V01 | the Review home says "6 waiting" and has no row for the 4 kanji among them | 6.5 s | a row "Kanji - 4 waiting" |
| V02 | the Review home has no row for waiting kanji that could start it | 6.1 s | that row starts Learn's sitting; its pool puts waiting kanji first and leaves resting ones out |
| V03 | after 21 cards with 20 kanji the screen names no number of kanji | 28.6 s | the screen says "20 kanji"; Back ends the timed sitting |
| R06 | the control on the page of 海 says "Practice writing 9 strokes" and opens the writing room, which takes no stroke | 31.1 s | the control named "Stroke order" / 筆順 |
| R07 | the list N3 is offered and has nothing in it (21 lists looked at) | 8.6 s | empty lists not offered |
| R08 | the Wall leaves out かたむく・ほのめく of 仄 and よる of 仍; the finder does not find 丐 by "かい", and more (4 differences) | 23.3 s | full readings in the Wall's data; the finder searches all kanji of the dictionary |
| R09 | the page offers another form that has no page: 歳 → 歲, 肉 → ⺼, 辶 → ⻌, 邑 → ⻏, 阜 → ⻖ | 12.0 s | those five not offered |
| R10a | not named as kanji lessons: "Lessons Vocabulary lessons", "Learn 51 characters in words", "Practise 日 in words", and the same three in Japanese | 21.4 s | the three doors renamed |
| R10b | the end of the unit 日月明田 offers no way to put its kanji into Review | 13.0 s | a button that saves and starts each of them |
| R11 | 清 and 晴 say "Three short questions" and ask 2; 海 and 森 say "Two" and ask 1 | 29.6 s | the numbers corrected |
| R12a | the review card names a reading twice for 生 (なま-), 方 (-かた, -がた), 人 (-り, -と), 日 (-び, -か) | 11.2 s | equal readings shown once |
| R12b | a reading line with nothing in it for 込, 畑 (On), 央, 駅 (Kun) | 10.6 s | empty lines left out |
| R12c | the undo button lies over the count of cards left in the review and over the clock in the timed sitting (12 of 12 sides) | 16.2 s | the button moved |
| R16 | after its own Back in the writing room opened from the Wall a writing room still stands | 50.7 s | the app ignores the history mark of a room that was left |

Several rows are over the ten seconds of the brief, R16, V03, R06 and R11 the most.

## What the builders must know

1. **Over any page but the sky, the Wall closes itself.** `C/poster/poster-app.mjs`, the MutationObserver on `data-view` in the
   block "Sync automatically": whenever the app writes `data-view` or `data-theme` again, even with the same value, and the
   view is not `drift`, the Wall closes. Opened over Learn right after the start it was closed again in 2 of 4 tries. D01, D02
   and D03 open it from such pages, so a build of them that leaves this line alone will be true once and false the next time.
   In my trial build I closed it only when the view really changes. R06, R08 and R16 open the Wall over the first screen, where it stays.
2. The Wall fits itself again when its later files arrive. A plain "open, then go to the kanji" loses the kanji (D03).
3. The Wall has no step of its own in the history: the phone's Back leaves it standing (D02).
4. V02: `focusPool('kanji')` (`C/modules/study-host.mjs`, about line 731) has to put the waiting kanji first and leave the resting ones out.

## The first reader's findings

1. V02, the clock value: repaired; the fifth field of a review row is left out of the comparison.
2. V02, the waiting kanji: repaired as decided. 山 rests and may not come among 8 cards; the first four have to be 日月火金.
3. V03: repaired. An ordinary review is started afterwards and no `.focus-hud` may stand; the end by the clock is waited for.
4. R10b: repaired. All four, 日 too, have to be started; the record has to be the same for half a second; no sentence may deny it.
5. D02 against R10a: repaired; the Lessons row is left out.
6. R06: repaired. A control named for stroke order is pressed and that room is looked at; with a pad the room is entered by 筆 on the Wall.
7. R08: repaired. The four lists are written in, and each reading is read by itself. "かいこう" was my fault, as the reader says.
8. R18: repaired. The engine's name is the one just seen, and `mainWalk` has to hold the step or call `firstScreen…`. This is
   read in the source, because the whole walk takes too long.
9. `startKanjiSitting` unfolds "Timed practice"; R12c uses it. `openMenu` waits for the menu and not for the Review row.
10. Waits: 30 seconds for the Wall and for the first screen's buttons.
11. R11: number words up to ten. V01: compared with the `kanji:` keys of today's queue, with words beside them.

One finding was only partly right: the Wall that "did not open" in R08 was not slowness but point 1 above. With 30 seconds it
failed the same way; opened over the first screen it did not.

## Where the seed and the code differ, or a row can be met without helping

- R09: read narrowly ("no empty section") the row is true today; I found no empty section on about 190 pages. What a learner does meet is a
  form that can be pressed and leads to "There is no page for this kanji yet". The check asks about that.
- R10a: the seed names one door and says `word-first.test` lifts it; there it is a stand-in. The course has three doors, and I judge all three.
- R12c: over the card's own paper the button lies on no word. It lies on the line above, the count or the clock. I read that line as part of the card.
- R08: the finder never finds a kanji outside its own 2,584 by reading or meaning. I read "the finder shows the same" as "finds it by them".
- D01: "Review" is no tab; I judge it by Menu, Review. The tab "SRS Study Room" is another app in a frame without this menu, and is left out.
- V01/V02: the seed's pool is not the waiting kanji; settled by the lead's decision.
- D03 does not ask how near the Wall has come, so a kanji may stand in the middle and be small.
- R11: leaving the number out also makes it true.
- Seen beside the rows: the address `?kanji=丐` of a rare kanji opens nothing.

## Not established

- After the last repairs every changed row ran once on `next`, not three times, as agreed. R09 was run twice there, R07, R10a, R12a and
  R12b two or three times, all in their final form or with only shared helpers changed since.
- R07, R09, R10a, R12a and R12b were not run again after the last changes to `lib.mjs`.
- R06 was seen true only through the new name, never with a real pad; the way through the Wall for that case has not run inside R06.
- V01, V02, V03, D04, R06, R10b and R11 were seen true before the last change to `canBePressed` (a page that moves gets three seconds).
- No physical phone, no WebKit, no GitHub machine.

Notes for the six rows that went to the coordinator:
E03: no entry of its own exists; the port is `posterHost()`, `C/corridor.js` about 40760-40858. L01: Me's line is in `C/modules/learner.mjs` about
597-618; the Wall's scopes are 2,136, 2,904 and all, the core set 2,582, the course 51. A01: `pl=` works on trial builds only, `?room=` takes tab views only.
