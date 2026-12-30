# The next slices around the old main file: W01 to W04, E01 to E03, A01 to A03, M01 with M05, R08, then M04, M03, M02

Read `builder-common.md` and `own-machine.md` first; everything in them holds. These are slices, one after the other, each on a branch of its
own and each complete before the next one begins. You stay the one holder of `prototypes/corridor/corridor.js` (`C/corridor.js` below). Builder 1
works in `C/poster/` at the same time (`poster-app.mjs`, `poster-canvas.mjs`: the words of the Wall and its sizes), so change there only the
lines your slice needs, and move nothing in that folder that you need not move.

For each slice: read the row in the seed, then its check (`scripts/prototype/kanji-checks/<ID>.mjs`; the first lines say what it needs and
how it could be true for nothing). A check is never edited by the change that makes it true. When you are sure that a check is
wrong, stop that part and write to the lead what is wrong with it.

Each branch starts from the one before it, the first from `claude/kanji-page-doors` (your D03, R06, R09). When a part of it has landed in
`next`, merge `origin/next` in; never rebase what is pushed.

`C/corridor.js` may only get shorter in every change, in lines and in bytes. What a slice adds there it pays for with a pure move, as a
commit of its own that comes first (`node scripts/prototype/kanji-checks/move-proof.mjs <commit>` proves it). `posterHost`,
`bootKanjiPoster`, `stillHome` and `openStillDoor` stay where they are, and `posterHost` keeps its line `learnerLevel,`.

## 1. `claude/kanji-wall-ties`: W01, W02, W03, W04, the Wall asks its host and reaches for nothing

- **W01.** `poster-app.mjs` loads `../corridor.js` late (about line 1142, `openBrushStudio`) to open the writing room. It has to ask the port:
  `host.openWritingRoom(ch)`. `posterHost()` gets that method and calls `openStrokePage(ch)` exactly as today, without a history entry of its
  own. When the host has none, the stroke animation is replayed, as the present `catch` does. R16 (one step out of the room) stays true.
- **W02.** Six lines read `window.__SKY__` (about 1002, 1095, 2923, 3306, 4239, 4308). They ask the port for the sky at the moment they need
  it: the sky starts late and can be given back, so what was handed over at the start may be gone. `setPaused`, `openWord` and `openKanji` go
  through a method of `posterHost()` that the Wall uses as `host.<name>`. The word `__SKY__` stands nowhere in a kanji file afterwards. Without
  a sky the buttons are hidden, as today. Look for a way of saying it that adds few lines to the port.
- **W03.** Every import and address of the Wall is its own or stands on the list of shared files in the boundary paper
  (`docs/KANJI_STUDY_SUBSYSTEM/boundary.json`, from the branch `claude/kanji-papers`; merge it in if `next` does not hold it yet). What the row
  misses there is a line on the list with its reason, not a new copy of a file.
- **W04.** The tests of the Wall keep every case and every assertion. `tools/poster-visit.test.mjs` gives the Wall its sky as
  `window.__SKY__`; its stand-in host has to hand the sky over instead. Only such preparation changes.
- Nobody sees this change: `Whats-new: none, <why>`.

## 2. `claude/kanji-one-entry`: E01, E02, E03, one way into the module

- One new file in `C/poster/`, for example `kanji-entry.mjs`, exports `mountKanji({ root, host })`. `bootKanjiPoster` loads that file and calls it with a
  root and the port. No other file outside the folder loads one of its scripts. `mountKanjiPoster(host)` puts its own element into the page
  today; the entry has to stand in the `root` it is given. The stylesheet is already loaded by `poster-app.mjs` itself.
- E03 opens the Wall in a page where Bunki is not, on a stand-in host with the port's names and no other. Whatever the Wall then asks for
  beside the port is a fault of the Wall.
- `tools/level-window.test.mjs` (line 196) pins the way in, `corridor.js#bootKanjiPoster > mountKanjiPoster`. The new way in is an entry in the same
  list, with the reason in the change; that is pointing a test at a moved piece, and nothing else in that file changes.
- E02: the entry file and what it loads at once on the list in `C/sw.js`; the same file in `scripts/build-corridor-site.mjs`.
  `state/tools/module-list.mjs <checkout>` says in a second whether a pinned list elsewhere misses a file.

## 3. `claude/kanji-address`: A01, A02, A03, the module has an address

- `?room=kanji` opens Bunki with the Wall standing. The start of the app reads `room` at about line 4785 (`primaryTabs().some(…)`) and names the
  places at about line 4992 (`namesPlace`). Behind the Wall stands Learn, where the Wall's row is (D02). `modules/kanji-doors.mjs` has the way in,
  with an answer for a slow line.
- After a reload the Wall stands again; Back from a kanji's page leads to the Wall; and whoever has left the Wall and gone to another tab
  stands at that tab after a reload. So the address may not keep naming the Wall once the learner has left it. Read A02 to its end.
- A03: without a network the address still opens the Wall. Look first at what is on the list in `C/sw.js` already, and add only what is
  missing. If what is missing is heavy (over 1 MB), stop and write to the lead with the sizes: a heavier first visit is a price for
  every learner.
- A What's-new row whose `go` is that address and which arrives with no press (`arrive: { show: true }`).
- `scripts/prototype/learner-walk.mjs` gets one step for the address, if it fits its way of working. Existing steps stay as they are.

## 4. `claude/kanji-writing-room-moves`: M01 and M05

`setStrokeChrome` and `renderStrokePage` (448 lines) leave `C/corridor.js` for a module of their own, for example `modules/stroke-room.mjs`; `openStrokePage` and
`closeStrokePage` stay. What the page looked like is on record (`writing-room.ground.json`), so the move can be judged.

- A move is pure: the lines removed are the lines added, in the same order, without an edit or a new format. What the piece needs of
  the big file is handed in; the new module does not import `corridor.js` (M05 looks at that). `modules/orbit-field.mjs` and
  `modules/radical-room.mjs` show how a module gets what it needs; a wrapper such as `export function createStrokeRoom({ … }) { … }` around the
  unchanged lines keeps them as they are.
- `prototypes/corridor/tools/verify-writing-room.mjs` (about line 706) reads `corridor.js` as text and has to be pointed at the new file, with every
  assertion kept. Say so in the change.
- The comments that belong to the piece move with it.

## 5. `claude/kanji-rare-readings`: R08, one answer for a rare kanji

For 丐 仄 仍 伽 the finder, the kanji's page and the Wall do not agree. The Wall leaves out かたむく and ほのめく of 仄 and よる of 仍, because
`sky/star7/wall.json` holds a shortened list. The finder does not find 丐 by かい or こう, nor 仄 by そく. **No data file changes and no reading is
written by hand: what a learner is taught from is the owner's.** The full lists are there already, from the same licensed source: the page
reads them (`dictionaryKanjiRecord` in `C/reference-core.js`), and the Wall loads `data/share_alike/skip.json`, which holds them too. The Wall's side is
`C/poster/poster-data.mjs`; the finder's is `renderKdxText` in `C/corridor.js`. The program `prototypes/corridor/tools/test-kanji-rare-readings.mjs` shows what the
data promises.

## 6. to 8. `claude/kanji-panels-move` (M04), `claude/kanji-finder-moves` (M03), `claude/kanji-course-moves` (M02)

Pure moves like the fourth slice, one block for each change. The names of each block are in `scripts/prototype/kanji-checks/blocks.mjs`. Known on the way:
M02: `tools/level-window.test.mjs` (line 241) lists `kanjiCourseCapture` under `corridor.js`. M03: `tools/word-web-kanji-order.test.mjs` (line 300) lifts `kdxLevelGrade`
together with `yojiInOrder`, which stays. Tests that name a moved piece are pointed at the new file with every assertion kept.

## Prove each slice

The local loop with the rows of the slice and all rows that are held: `local-loop.sh <checkout> --rows <rows> --base <branch it starts from>`. New cases in the
test file beside the thing. Pictures before and after at 390 by 844, in English and in Japanese, where a learner sees something. The paper
rows `held/<ID>.json`.

## Hand back

One report for each slice on `<your branch>-report` in `state/reports/`, and one message to the lead when a slice is complete: the branch, its last
commit, the rows with what the check said before and after, what a learner notices in one sentence, and what is open. Then go on
with the next slice without waiting for an answer. If the clock says later than 31 December 02:00 UTC, finish the slice you are in, push it,
and start no other.
