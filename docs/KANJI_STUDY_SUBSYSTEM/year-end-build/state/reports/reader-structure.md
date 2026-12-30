# The structure rows, read by a fresh reader

Read: the 28 rows in the seed, their checks and helpers, the runner, the rungs, move-proof.mjs, next-core.yml with the
scripts it calls. Tried on copies in /root/.dharma/kanji-reader/ (the small programs are in its folder `try/`).
Letters a to d are the questions of the brief. "Tried" = I ran it and saw it.

## The question to settle: does the held mode rest on solid ground? YES

Every unit test file on the roster runs in `next / core`, and the check is red when a case fails or is skipped.
- Every file: on the ground's head d1a8cfa78 the four parts report 81 + 196 + 79 + 27 = 383 files; its roster has 383.
- A failing case is red: run 52675182006, part 2, one failing case in bars-floats-clear, and `next / core` ended "failure".
- A skipped case is red: scripts/prototype/core-report.mjs asserts for each part the exact list of files, no retry, no
  expected failure, no skip and no todo without its name in scripts/prototype/core-exceptions.json;
  tools/core-sequencer.test.mjs holds each of these with a planted report.
- A part that is cancelled, times out or is left out is red too (`if: always()` and `= success`, job `core`).

Four limits. None breaks the held mode today:
1. The exceptions. Of the files the rows lean on only tools/musts.test.mjs is on that list, with nine todos. No skip.
2. A case that is DELETED is not noticed by the roster ("not a per-test assertion inventory", framework-rosters.json).
   Only `lostDemands` stands against that, and T01, T02 and T04 do not use it for assertions (below).
3. The job "Node contracts" is no part of `next / core` (`needs: [part, walls]`), and it was RED on the ground's head.
   The one file of it that a row needs, poster-rails.node.mjs, is run by W04 itself, also when held. That is right.
4. The branch rule applies to non-admins only (`enforcement_level: non_admins`, read from GitHub). An admin can land red.

## Rows with a real fault, the worst first

### 1. A01 · d · is certain to turn red when a build has been shown
A01.mjs:36-51 needs a row in `ROWS` of whats-new.mjs with `room=kanji`. That list is emptied by rule: "when a build has
been shown, SINCE moves to it and every row leaves" (whats-new.mjs:3-4; docs/candidates/agent-handoff.md:36, step 4 of the
standing procedure). The person who does that has done nothing wrong, and cannot land it while A01 is pinned.
Also a: the row in the list is no proof of WebKit. The gate that presses it ("preview gate" / "ready to show") is not
part of `next / core`, so an address that fails in WebKit stays true here.
Repair: when held (`t.held`), do not ask for the row. Better: open the address in WebKit in the check itself; the unit
parts of the required check install WebKit already (next-core.yml, `browsers: chromium webkit`).

### 2. T03 · b · one line on the paper covers every changed assertion
T03.mjs:61 accepts a line when `demand.includes(said)`. A line with `before: "assert.equal("` and
`after: "assert.equal("` therefore fits every exact comparison of the file; "after" stands in the file, exact stays exact.
Tried: 40 expected values of test-kanji-course-ui.mjs replaced by nonsense: 29 faults without a line, 0 faults with that
one line. So "for every assertion that was changed a line says who was wrong" is not held.
Repair: line 61 only `said.includes(demand)`. This costs honest work nothing: on the finished branch of the seven scripts
all eleven changed demands are quoted whole (tried). A line should also be used up by the demand it covers.
Also d: `wrong` may only be "test" or "app". Once pinned, a later change that alters the course screen on purpose has to
write that one of the two was wrong, which is false. Allow a third word, such as "changed".

### 3. W04, M02, M03, M04 · d · they freeze 22 test files at the ground for everybody and for good
`weakened()` (W04.mjs:46) compares with 41ec1c123, with no paper on which a change could be explained. Tried on the past: of the
124 changes these files (with sw-shell and srs-one-engine) had, 27 would have been red, most of them honest: a renamed case, a budget made
wider for the slow machine (kodansha-map, f3b66903f), a new way to order older news (word-web-kanji-order, 4c4ab685b).
The clearest case is tools/musts.test.mjs. It holds nine open musts of the owner as `it.todo(…)`. Whoever builds one and
turns `it.todo` into `it` loses the demand "case it.todo …" and turns W04 red (tried). That stops the owner's own list.
M02 to M04 also freeze the code. blocks.mjs asks for every name, in exactly one file, at 90% of the ground's bytes.
Tried with the 28 declarations of M04, moved whole (true); then each of these is red: one long function rewritten shorter
(29,532 bytes left, 19,362 arrived), one unused name dropped, and somebody else declaring a function named
`kanjiWorldEligible` in another file. The brief wants just this work: "change its behaviour afterwards, in the module".
Repair: ask two different things. Before the row is pinned: everything as now, against the ground. When held: only that
none of the names stands in corridor.js again, and that the test files still exist and are on the roster. For the tests:
compare with the merge base instead of the ground, so that a weakening is judged in the change that makes it, and let
`case it.todo X` be answered by `case it X`.

### 4. T01, T02, T03, T04 · c, d · any ordinary new contract by somebody else breaks all four
contracts.mjs:138 throws "the contracts file has a new form" when any line of the file begins with `await` or `export`,
also deep inside a case. Tried on the finished branch (where all four rows are true): one async case added at the end with
a line `await readFile(…)`: all four rows are broken. The same happens for `expect().toSatisfy`, `test.skipIf` or `spawn`
in a case that has nothing to do with kanji. tools/corridor-verifier-contracts.test.mjs belongs to everybody.
Repair: refuse only an `await` or `export` at the TOP of the program (the tree is there: `program.body`), and let an
unknown word count against the case that uses it, only when that case starts one of the asked scripts.
Also b, for T01, T02 and T04: they do not notice a script that was emptied. T04 drops everything but the names of cases
(T04.mjs:34-36): with all `assert.equal` taken out of verify-m4-quest-adapter.mjs `lostDemands` finds 52 losses and T04
none (tried). T01 and T02 look at the count and the exit only. Nobody needs this to make them true today (they pass), but
it is the cheapest way to keep them true tomorrow. Repair: ask `judged()` of T03 for these files as well.

### 5. L01 · a, b, d · true needs a level table changed, and its guard against typed totals misses the usual form
- a: the finder shows 201 for 7級 and the Wall 202. The difference is one kanji, 芸: 1級 in data/share_alike/kanji.json,
  7級 in sky/star7/wall.json (read from both). The row can only come true by changing the level a learner is shown
  for 芸. "Level tables" are on the owner's ask-first list, and the seed says `needs_owner: false`. (7級 looks right to me.)
  So it goes to the owner as a question before anybody builds it.
- a: the finder has 164 and 124 kanji for 準1級 and 1級, the Wall 844 and 2,497. The seed asks that the same NAMED set
  gives the same number. An honest repair, "164 that have a page in Bunki", stays false: the check knows only four names
  and wants the Wall's number under each level. On Me the same: "kanji with a page, 2,453" is called nameless.
- b: `writtenByHand` looks at texts only (L01.mjs:151, `typeof text !== 'string'`). `const JOYO_TOTAL = 2136;` is not
  found (tried). That is how a hurried builder would write it, and then no number comes "from one table computed from the
  data files". Repair: look at number literals too.
- d: a sentence in What's new such as "Me now counts against the 2,136 Jōyō kanji" is found and turns the row red
  (tried). So the builder of L01 may not describe L01. Repair: leave whats-new.mjs out.
- a: the finder's Kodansha total ("講談社の番号順・N 字", corridor.js:27416) is not read. It is a kanji total with a name.

### 6. W03 · b · an address written from the page's side is invisible
addressesOf() joins every relative address to the script's own folder. `fetch('data/share_alike/kkld.json')` and
`'./sky/star7/wall.json'` are read by the browser from the page, but by the check as poster/data/… and poster/./sky/…,
"inside the kanji folder"; nobody asks whether such a file exists. Through a name (`const kkldUrl = 'data/…'`, then
`fetch(kkldUrl)`) it is not recorded at all. Tried: these four addresses of poster-data.mjs rewritten so (Bunki would go
on working): the check then no longer names one of the four, though each leaves the folder.
Repair: an address counts as inside only when the file is there (`isFile`); one that is not made with
`new URL(…, import.meta.url)` is read from prototypes/corridor/; a plain text that reaches `fetch` by a name is read too.

### 7. E01, E03 · b, d · `root` may be ignored, and a moved screen in a kanji folder counts as a second door
- b: E01 is true for `mountKanji({ root, host }) { root.dataset.kanji = ''; return mountKanjiPoster(host); }` (tried).
  With that entry on a built site, in a page with an empty `#kanji`, the Wall hangs itself on `body` and `#kanji` stays
  without a canvas (tried). That E03 would then say true was not run; I conclude it from the two lines below.
  Repair in E03: the drawn canvas has to lie inside `#kanji` (E03.mjs:49 also accepts `body canvas`; :102 any canvas).
- d: E01.mjs:112 calls every import into ANY kanji folder a second door. When M01 to M04 put a screen into a folder that
  boundary.json lists, corridor.js has to import it, and E01 is red (tried with kanji/course.mjs). The seed speaks only of
  "the only place the host starts kanji code for the Wall". Repair: count only imports into prototypes/corridor/poster.

### 8. M05 · d · red for a change in another part of the app
M05.mjs:76 asks for `ring.ok` against the ground's whole list, and that list also holds 21 files that import nothing.
Tried: modules/voice-level.mjs gets its first import and the repository's own list is updated, as its rule wants. The
repository's gate says yes, M05 says "the ring check finds another fault". It has nothing to do with the ring.
Repair: ask only for `offendingCycleEdges`, new ring members, and `leaning`. That part is sound: the repository's
own rule lets the ring only shrink, and a ring that shrank passes against an older list (tried).

### 9. E04, E02 · d · a test of everybody's frozen to the letter
E04 asks that tools/srs-one-engine.test.mjs is the ground's letter by letter. That is what the seed says "over the whole
run", and in the run it is right. The file was changed twice since it was made on 23 December. Afterwards it stops
honest work of others: a new surface that goes through the one door has to be added to its lists; so does moving
`srsDueNow` out of corridor.js, because the test names 'corridor.js: Date.parse(rec.due) <= now'. Even a stricter test is
red. Repair: when held, compare the two lists of importers and ask only that no kanji file has come onto them.
E02 compares tools/sw-shell.test.mjs with the ground: 10 of its 37 past changes would have been red. Its own other two
questions (the entry and what it loads are listed; the test passes) are enough when held.

### 10. M01 · d · the writing room may never change again
The room is compared with a record of the ground, element for element, every text included (with 音, 語 and 鬱's meanings from the
data). For the move that is the best check of the four moves. Pinned, it turns every later improvement of the room, a
changed label or a corrected meaning red, also by people who never touched the move, and the way to make a new record in
its header asks for "a built site of the ground", which would give the old room again.
Repair: when held, leave out the comparison and keep the move and `verify:writing-room`; or say in the message that a wanted change
makes a new record from its own build, in a commit that says so.

### 11. A03 · c · a worker that cannot install stops the whole board
A03.mjs:27-30 waits for `navigator.serviceWorker.ready` inside `page.evaluate`, which has no time limit. When one listed
file is missing the install fails and `ready` never comes. Tried with a worker whose install is refused: after 45 seconds the wait
had neither ended nor failed, though the page's own limit is 20. The board then
stands still, and the held test ends after 25 minutes without naming a row. Repair: a limit of 90 s around it, and see
"The runner", 2.

### 12. L04 · d · the unit table can never be corrected, and never used
The mark of the whole table (L04.mjs:18, 55) and "no screen reads it" (:59-62) are right for its arrival. Pinned, they
stop the two things the table is for: a repaired unit order, and the first screen that teaches from it.
Repair: do not pin the row, or when held ask only: 152 units, none twice, all known.

### Small
- A02 · b · A boot line `if (room === 'kanji') open the Wall` makes A01 and A02 true. Tried on a built site: a learner who opens the address,
  leaves the Wall by its button, goes to Words and reloads gets the Wall again, because the address still says `?room=kanji`.
  That A01 and A02 themselves say true with that line was not run. Whether other rooms' addresses stay in the same way, I did not try.
  Repair: one more step in A02: leave the Wall by its button, go to Words, reload: Words has to stand there.
- G03, G04 · b · Only branches that begin with `claude/kanji-` count (landed.mjs:29). A kanji change from any other branch is
  not seen, and the row still says "all N landed changes". The session branches of this repository have other names
  (claude/beautiful-…, codex/…). Repair: also name merged changes that touch poster/, modules/kanji-* or year-end-build/held/.
- P01 · a · The files that M01 to M04 make need to stand on the paper only when they are called kanji-*.mjs. Repair: ask
  the homes from `moveOf()` onto `files`.
- P02 · b · A paper row may name any test that exists, also one that has nothing to do with the row, and the same five sentences may
  stand in 50 papers: words are compared only within one paper (P02.mjs:44-46).

## The rows that compare with 41ec1c123: whose honest work would they stop?

| Row | Compared with the ground | Whom it stops once pinned | Right? |
| --- | --- | --- | --- |
| W04 | 18 test files | whoever builds an open must of the owner, renames a case or widens a budget | in the change that cuts the ties yes, later no |
| M02, M03, M04 | test files, and 90% of the bytes of 114 names | whoever improves, shortens or tidies the moved screens | for the move yes, later no |
| M01 | every element of the writing room | whoever improves the room or corrects a meaning | for the move yes, later no |
| M05 | length of corridor.js; ring; list of leaves | length and ring: nobody (other walls forbid the same). Leaves: any other line of work | without the leaves yes |
| E04 | one test, by the letter | whoever adds a surface to the one scheduler, or makes the test stricter | for the run yes, for good no |
| E02 | sw-shell.test.mjs | whoever changes the offline list on purpose | no |
| T03, T04 | nine scripts | whoever changes the course on purpose; T03 has a paper as a way out | yes, with a third word for `wrong` |

One repair serves all: `t.held` exists already. A comparison with the ground proves a MOVE and belongs to the moment the row
becomes true; what is held afterwards should be the state that was reached. The two honest ways in the README ("change
the check in a change of its own") cost whoever meets this a second round at the gate for something that is not wrong.

## What belongs to no row

### The rungs and the runner: how could they say "all is well" when it is not?
1. **A rung goes when its paper goes.** The held rows are whatever lies in held/. Tried: E04 pinned and a kanji file made
   to import the scheduler: red. The same fault and held/E04.json deleted: green, "2 passed". An empty or missing folder
   is green too. P02 does not notice either: it only asks papers for rows that are true. So the cheapest way past a red
   rung is to delete one file of six lines. Repair: in the first test of rungs.mjs compare held/ with the merge base (the checkout has the
   whole history, `fetch-depth: 0`); a paper that was there has to be there, unless the change says why in a list.
2. **No limit per row.** `judge` waits for `check.run` for ever. One hanging row (see A03) hides the answers of all others.
   Repair: a race with a limit of, say, ten minutes per row, answered as `broken` with the row's name.
3. **The second ask is often no second ask.** rungs.mjs asks a lost row again, "alone". `once()` in source.mjs remembers
   failed answers too, so runScript, nodeTests and unitTests give the first answer back. Tried: a script that fails once
   and then passes: both asks say 1. This makes false reds, never a false green. It meets G02, M05 and W04. Repair:
   empty `kept` before the second ask.
4. **The board may judge another build than the source it names.** `--site`, or KAIRO_SITE_DIR left over in the shell, is
   never compared with `--repo`; the site carries build-identity.json, and only M01 reads it. Inside the required check
   the site is built from the same commit, so this concerns only runs by hand, which are the ones reported.
   Repair: print a warning line when the two commits differ.
5. In order: broken, unwritten and a missing check count as lost. A planted fault under vitest turned the rung red.
   Rows that ask GitHub pass as "unmeasured" when held, as the README says.
6. `held: true` also applies when somebody runs the rungs by hand: they then say true without the unit tests having run.

### move-proof.mjs: can say "nothing else changed" when something did. Tried, each with exit 0:
1. **Another order.** save, check, price, schedule moved as schedule, check, save, price: "Every line that left stands
   elsewhere, unchanged." The only sign is "in 6 runs" for 7 lines.
2. **Code that went into a paper or a test** and into no script: "Every line that left stands elsewhere, unchanged."
   Every file of the change is searched, not only the app's scripts (`follow`, first loop).
3. **A line taken out of another module** in the same change. Only "+0 -1" beside the file's name shows it. The header promises
   "every line that is no part of the move".
4. **Nothing to look at.** Without an argument it reads the last commit only. When the move was one commit earlier, or
   `--from` is mistyped, it says "Nothing left the old file." and ends with 0.
5. A line put into the moved code is printed and also ends with 0. Whoever reads only the last line or the exit misses it.
Repair: search only scripts of the app; count a move as pure when the runs, in the order of the old file, are whole
declarations, and otherwise print "in another order" and end with 1; print the lines removed from other scripts; end with 2 when
nothing left; end with 1 when a line that is no import or export stands beside the move in a file it created.

## Rows I found sound

- G01: strongest attempt: a green run of another commit. Fails: the head is read from the merge itself and the two trees
  are compared. True today for the right reason (tried).
- G02: strongest attempt: a runner that leaves rows out or prints nothing for false ones. Fails: its list is compared with the
  seed, every row needs a check that loads, and three known false rows are really run on a stand-in.
- W01: strongest attempt: the import moves one file on, or goes away with the writing room. Fails: the whole way of imports is
  followed, and a method of the port has to reach the stroke page and be used. One thing to know: no test presses "Quiet Writing
  Room" on the Wall (I found none in tools/ and scripts/), so a door with its arguments the wrong way round stays true.
- W02: strongest attempt: the global under another spelling, or the calls gone with their buttons. Fails: the word may
  stand in no string, and each of the three acts has to be behind a method the Wall uses.

## What I did not look at

- L02 (not in the copy), and the rows of the others, except where they use the same helpers.
- W01, W02 and M02 to M05 on a real finished change: there is none yet. T01 to T04 I ran on the two finished branches,
  as when held: T01, T02 on one, T02, T03, T04 on the other, true as they should be. T01 also in full (79 s).
- The preview gate, the four walls and the robots' comments themselves; G03 and G04 were read, not run on a landed change.
- E01, E03, A01 and A02 as whole checks on my patched site: the run was stopped to free the browser.
- WebKit, and the time the rungs need with all 55 rows pinned on GitHub's machine.
