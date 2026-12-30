# The ground for the year-end kanji build

What the repository's own rules, checks and tools allow and require of the kanji build, what the measurable hill is,
and how the work has to be cut so that it can land. A research agent wrote parts 1 to 6 on 30 December 2026, about
06:00 UTC (15:00 in Japan). The coordinating session added parts 7 and 8 and corrected the lines that had gone out of
date by the time pull request 385 was ready to land. The building session added part 9: where the code said otherwise.
These are a careful colleague's notes, not rules: where the code says otherwise, the code is right, and this file
should be corrected.

How to read the marks: **[ran it]** = I ran the command or the query and saw the result. **[read it, file:line]** = I read
that line. **[inferred]** = my conclusion from the two. Paths are relative to the repository root; `C/` stands for
`prototypes/corridor/`.

Which tree: the researcher studied the head of pull request 385 as it stood at the start (commit `4b0e00cc`). That head
then moved on by nine commits to `d1a8cfa7`, the commit that was made ready to land [ran it]. Line numbers below are
from `4b0e00cc` unless a line says "new head". The new head changes `corridor.js` by +9/-13 lines, so numbers in that
file can be off by up to four [ran it]. "I" in parts 1 to 6 is the researcher.

## The short version

1. **The ground was red at the start and has been repaired since.** At `4b0e00cc` the old-file wall failed: the big
   file had 25 fewer lines but 227 more bytes than `next` [ran it, locally and on GitHub]. At the new head `d1a8cfa7`
   the file is 2,738,313 bytes against 2,738,590 on the old `next`, the wall holds, and `next / core` passed on that
   head at 06:03 UTC on 30 December [ran it, coordinator].
2. **The wall that will bite most often is the old-file wall.** `corridor.js` may not gain a line or a byte in any change,
   measured against that change's own starting point, so room cannot be saved up from one change to the next
   [read it, scripts/ci/old-file-wall.mjs:1-5, 25]. Every door, every repaired label in that file has to pay for itself in
   the same change.
3. **The plan runs into nine walls** (part 1.3). The three that were asked about: a level that says "held" is a new judge
   and turns the check red; putting the studio's marks into the record is the cure for the second wall, not a breach of
   it, but it changes the record and needs the owner; a kanji address inside `index.html` needs no list entry, a page of
   its own needs four.
4. **The hill** is 66 true/false checks on 13 rungs (`scoreboard.seed.json`): 21 JOIN, 22 REPAIR, 13 MOVE, 10 NEW. Ten
   need the owner's word, one more belongs to January, and 55 are open in the year-end run.
5. **The loop**: the walls, the lint, the format check and a 43-file kanji subset of the unit tests run here in about
   four minutes; the walk in about five. Two things cannot be reproduced in this container as it is: anything that needs
   WebKit, and the keys wall (part 4).
6. **The budget**: one check takes 22 to 26 minutes when the queue is quiet, and one push uses about ten of the twenty
   job places. Two changes in flight is the most that runs without waiting. The run's cut-off (the last landing at
   13:30 on 31 December in Japan, so that the nine-hour verification of `next` ends within the year) leaves about 21
   hours of landing time, not 33 (part 5).
7. **My estimate**: rungs 0 to 4 with near certainty, 5 and 6 probably, pieces of 7 and 8; that is 30 to 40 of the 66
   checks. Rungs 10 to 12 do not fit and may not start without the owner.

---

## Part 1. The rules a builder must obey

### 1.1 The rules, quoted

**Where to start and what to read**

- "**Start here.** The newest plan and the papers that go with it are on the `next` branch." Reading order: the plan
  (part 1), your task and its ticket, then `operations.md`, the look, and "**Kanji:**
  `docs/KANJI_STUDY_SUBSYSTEM/README.md` is the starting point for any kanji work."
  [read it, AGENTS.md:3-15 at the new head]
- A new file `CLAUDE.md` at the new head holds one instruction, `@AGENTS.md`, so a Claude Code session in this
  repository loads `AGENTS.md` by itself [read it, CLAUDE.md:1-5 at the new head].
- "Start from current `next` on a task branch, and open your change against `next`. Preserve unrelated worktrees and
  edits." [read it, AGENTS.md:34 at the new head]. "`main` is the owner's alone." [read it, AGENTS.md:31-32 at the new head]

**Gates and tests**

- "Never skip a gate, loosen an assertion to get green, reuse stale evidence, or claim a deployment from a build alone."
  [read it, AGENTS.md:42-43 at the new head]
- "Never weaken, skip or delete a test or a verifier to get green." [read it, docs/candidates/agent-handoff.md:66 at the new head]
- "A step begins with its test, written by somebody who doesn't build it, and the test has to fail first."
  [read it, docs/master-plan/MASTER-PLAN.md:270]
- "What a change has to pass: the build, its own test (which failed before), the walk, the number of skipped tests (it
  may not grow), and for the core and the engine a second reader." [read it, docs/master-plan/MASTER-PLAN.md:484]
- "The number of skipped tests is part of the result." [read it, docs/master-plan/operations.md:31]. In practice: a
  skipped or todo test that is not listed in `scripts/prototype/core-exceptions.json`, or any retry, fails the unit part
  [read it, scripts/prototype/core-report.mjs].
- "A new module that the start needs is entered in `C/sw.js` ... `tools/sw-shell.test.mjs` sees to that. A new test is
  entered in `scripts/ci/framework-rosters.json`." [read it, docs/master-plan/tickets/README.md:9]. The roster check
  fails both for a test file that is not listed and for a listed file that is gone
  [read it, scripts/ci/framework-rosters.mjs]; it held 383 unit-test files on 30 December [ran it].
- The number of those files is pinned a second time, in `scripts/ci/framework-receipt.test.mjs`, with the names behind its
  last change. A change that adds a unit-test file raises the three numbers and names the file there. The test runs in "Node
  contracts", which is not required and is red on `next` for another reason, so a wrong number hides behind the known fault
  and turns the full verification red for everybody. Pull request 390 was held back for that. Run it by hand:
  `node --test scripts/ci/framework-receipt.test.mjs`.
- "Without `KAIRO_SITE_DIR` some browser tests skip themselves and it looks green all the same. So read how many were
  skipped." [read it, docs/master-plan/tickets/README.md:35]

**The learner's record**

- "Preserve learner ownership, card IDs, saved records and pinned FSRS behavior. A data-compatibility change needs a
  migration/recovery plan and meaningful upgrade tests." [read it, AGENTS.md:44-46 at the new head]
- "Nothing connects to a learner's real study record." [read it, docs/candidates/agent-handoff.md:64 at the new head].
  "Only invented learners" [read it, docs/master-plan/tickets/README.md:37].
- Law 1: "Only the study engine's own question, answered the first time and without help, moves a date. Looking up,
  reading past, games, choices and talk move none". Law 5: "Nothing you did is lost, changed behind your back, or called
  complete when it isn't." Law 8: "No model writes a grade or a date". Law 9: "A judge of melody, handwriting or grammar
  speaks up only for the exact case in which it passed a blind test." Law 10: "Nothing is owed ... No number falls
  because time has gone by ... Counts are off until you want them." Law 11: "An entry once written is never rewritten."
  Law 14: "Money, publishing in the owner's name, secrets, serious deletion and `main` are the owner's alone, and so is
  the real study record." [read it, docs/master-plan/MASTER-PLAN.md:93-109]
- "If you work on scheduling, review or due dates, read ADR-006 first. Every surface asks `modules/srs-days.mjs` for a
  date, and a surface that works one out for itself turns the required check red."
  [read it, docs/candidates/agent-handoff.md:54-57]
- "**Worlds encode; plain type tests.** ... only uncued recall in plain Japanese type inside real sentences writes FSRS
  scheduling credit. Visual cues and exposure never grant review credit." and "The Map may ask, never grant"
  [read it, DESIGN-LAW.md:21-24]
- "Capture creates no review debt ... Only an explicit learner choice promotes it into retrieval." "Memory is
  modality-specific. Reading, listening, recognition, production, and writing evidence do not collapse into one false
  level." "One learner state serves the whole app. Presentation layers do not invent independent notions of what the
  learner knows." [read it, docs/operator/BUNKI_CURRENT_PRODUCT_CONSTITUTION_2026-08-15.md:57-81]

**Kanji in particular**

- "Keep this folder current: For a kanji change, record the surface and owner, the exact source or data revision, the
  learner action and its effect on the record, the relevant test and any evidence that remains unavailable."
  [read it, docs/KANJI_STUDY_SUBSYSTEM/README.md:34-36]
- "Durable enrollment and skill evidence need distinct counts" [read it, docs/KANJI_STUDY_SUBSYSTEM/README.md:24-25].
- My Mastery: "start with coverage by skill and disclose the aggregation rule ... Add any thresholds only after the
  chosen score can be explained and calibrated on known examples." [read it, docs/KANJI_STUDY_SUBSYSTEM/MASTERY_AND_BUILD.md:56]
- "A handwriting check requires qualified scoring or an explicit manual result" [read it, MASTERY_AND_BUILD.md:51].
- Build order: first "Get the counts and actions right ... Change the quiz so its result and enrollment reflect an
  acknowledged explicit action", then one level as a genuine assessment doorway starting at level 10, then connect the
  loop, then expand [read it, MASTERY_AND_BUILD.md:60-63].
- The quiet writing room: "The operator's phrase kanji only is literal"; "No legacy pigment dots, extra navigation,
  replay, pips, hints, metadata, or slow-writing control joins that field."
  [read it, docs/operator/BUNKI_CURRENT_PRODUCT_CONSTITUTION_2026-08-15.md:109-160]

**What a learner sees**

- "Never ship raw internal IDs/paths, legalistic disclaimers, redundant component lists, broken preview buttons, or
  generic SaaS boxes on live screens ... (primary kanji >= 28px, interactive secondary kanji >= 18px)."
  [read it, AGENTS.md:22-24 at the new head]; licences go "inside one collapsed `Sources` disclosure"
  [read it, DESIGN-LAW.md:28-39].
- A builder pass with real phone and desktop pictures and measured boxes, then an independent design critic in a fresh
  context; "Subtract clutter ... before adding new chrome" [read it, DESIGN-LAW.md:41-45].
- A change of screens also needs "its picture at both window sizes, one sentence about what's new to do, the way back"
  [read it, docs/master-plan/operations.md:25-29].
- "every commit that changes the app ends with a line `Whats-new: <row id>` or `Whats-new: none, <why nobody can see
it>`" and "no link goes to the owner until `scripts/prototype/preview-gate.mjs` has passed on that exact address"
  [read it, AGENTS.md:58-62 at the new head]. The checker counts every commit that is not a merge and touches `C/`
  outside `C/tools`, test files and the seams checker; a "none" needs a reason of at least eight characters; a named row
  must exist and every row must have a commit [read it, scripts/prototype/whats-new.mjs:1-120].

**How work is organised**

- "One lead owns the joining. Everyone else has one task, one set of files, one open change. No two agents in the same
  working copy. Whoever stops writes the next step into the change itself" [read it, docs/master-plan/operations.md:47].
- "The ground lane has one builder at a time, one task, one set of files, one change open ... Every change to the core
  or the engine is read once by a model of another family" [read it, docs/master-plan/MASTER-PLAN.md:476-484].
- "One change, one purpose; a commit says what changed for the learner" [read it, CANDIDATES.md:167-176].
- "No model names in commits, code or pull request text." "Never write tokens, keys, email addresses, home folders or
  machine names into the repository, into commits or into pull request text." "Never delete a branch or a tag." "Never
  force-push or rewrite history." "Do not edit `C/vendor/` or `data/shared-study/`: they are imported byte for byte from
  the Study engine and are checked by hash." [read it, docs/candidates/agent-handoff.md:63-73 at the new head]
- The tool that many verifiers use to read the app's source "refuses export or import aliases (`export { a as b }`),
  default exports and imports, the same top-level name in two modules, and imports from outside `modules/` and
  `data/**/*.mjs`. Name things once, under their public name." [read it, docs/candidates/agent-handoff.md:172-204;
  C/tools/authored-corridor-source.mjs:79-230]
- The pull request text has three parts: Why; Release (with "Learner data, card IDs, FSRS parameters and backup
  compatibility impact" and "Migration/recovery plan, if required"); Verification ("Relevant local evidence", "Known
  limitations, including physical-phone coverage") [read it, .github/pull_request_template.md:1-21].

**Who may land a change: the papers disagree**

- Older: "Never push to `main` or `next`. Never merge a pull request." [read it, docs/candidates/agent-handoff.md:63 at
  the new head] and "only the owner merges" [read it, same file:41]. "Nothing joins `next` or `main` without the
  owner's word" [read it, CANDIDATES.md:6-7].
- Newer: `next` is "the version in work | a change that passes one check lands by itself"
  [read it, docs/master-plan/operations.md:9]; "one check decides, a green change lands by itself"
  [read it, docs/master-plan/MASTER-PLAN.md:478]. `AGENTS.md` says of itself: "Where a line below still says `main`,
  it is older; ticket 0.3-10 puts it right."
- The order of authority is written down: the owner's latest direct words come first, and "An automated check may
  protect an old assumption; it is not allowed to overrule a newer operator decision. Update the check when that
  happens." [read it, docs/operator/BUNKI_CURRENT_PRODUCT_CONSTITUTION_2026-08-15.md:21-39]
- For this run the owner's rule is: a change lands when the required check is green on its final commit and both
  review robots have read that commit, and the owner's coordinating session lands it. So: builders and the lead never
  merge; `main` stays untouched.

**No ticket exists for this work.** Tickets exist for steps 0.3 and 1 only; kanji papers and the kanji road are step 8,
and "A later step gets its tickets while the step before it ends" [read it, docs/master-plan/tickets/README.md;
docs/master-plan/MASTER-PLAN.md:387-392]. The kanji build is a jump ahead that rests on the owner's sentence ("A
sentence from the owner changes it the same day", MASTER-PLAN.md:546) [inferred]. The brief of this run says so in one
line, so that a careful builder does not stop at "the step you were given and its ticket".

### 1.2 The required check, part by part

Branch protection on `next` requires one name, `next / core`, for everyone but administrators [ran it]. It is the last
job of the workflow `next core`, which runs for pull requests into `next` and by hand, not on pushes to `next` itself
[read it, .github/workflows/next-core.yml:19-23]. It passes only when every one of these passes
[read it, .github/workflows/next-core.yml:224-245]:

| Part                          | What it runs                                                                                                                       | Source                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| unit tests 1 of 4             | build, verify the build, `npm test -- --shard=1/4 --maxWorkers=2` with the report that fails on unlisted skips and on retries      | next-core.yml:60-140  |
| unit tests 2, 3 of 4          | build, `npx vitest run --shard=N/4 --maxWorkers=2`                                                                                 | same                  |
| unit tests 4 of 4             | the files that measure real seconds, one at a time                                                                                 | same                  |
| learner walk, lint and format | build, `learner-walk.mjs` (27 checks, Chromium, phone and desktop), `npm run lint`, `npm run format:check`, `scripts/ci/smoke.sh`  | same                  |
| walls                         | keys wall; old-file wall; four walls; audit (warns only); test roster; `npm run release:verify`; release test; `npm run typecheck` | next-core.yml:160-223 |

"Node contracts" runs beside them and is not required ("Observe five consecutive green runs before making this a
dependency of core", next-core.yml:144). Each part is cut off at 75 minutes. A new push cancels the run in progress
[read it, next-core.yml:26-32].

Not part of the required check, but a house rule: the workflow `preview gate` (WebKit and Chromium) runs for pull
requests that touch the app and presses every Whats-new row [read it, .github/workflows/preview-gate.yml].

**The old-file wall.** "a change may shorten prototypes/corridor/corridor.js, never lengthen it. The file is compared
with the version the change started from (the merge base with the target branch), so no number is stored ... Bytes
count as well as lines, so longer lines are no way round it." [read it, scripts/ci/old-file-wall.mjs:1-5; the rule
itself is line 25, `holds: lines <= 0 && bytes <= 0`]. Its advice on failure (line 34): "Put the new code in a module of its own ... and move enough old code out in the same change to make room
for the line that calls it."

**The four walls.** Four counts may not rise against the merge base [read it, scripts/ci/four-walls.mjs:4-7]. At the
ground they stand at 95 judges, 21 stores missing from the copy, 48 word panels, 2,067 colours [ran it].

1. _Judges of the learner._ A named function counts when it weighs a card (compares `state` with a fixed number, or
   `stability, lapses, reps, scheduled_days, elapsed_days, due, retrievability, difficulty` by size), weighs an answer
   in the logs, or sorts by a record field [read it, four-walls.mjs:27-40]. Judges that weigh kanji today:
   `corridor.js kanjiMasteryLabel`, `poster/poster-data.mjs syncSrs` (the Wall's tiers) and `modules/study-host.mjs
focusPool`; the Me page has seven more in `modules/learner.mjs` [ran it].
2. _Learner work stored outside the learner's copy._ Counted from a hand-kept list; a storage name on neither list
   counts too [read it, scripts/ci/learner-places.mjs:958-975]. The Wall's two stores are among the 21:
   `bunki.poster.practice.v1` ("practice on the kanji poster: every attempt") and `bunki.poster.games.best.v1`
   [ran it; read it, learner-places.mjs:182-195].
3. _Pages and panels for one word beside the quick look._ A named function counts when it builds elements, has a
   reading field and a meaning field, and a string that names `pop|popover|popup|slip|mini|sheet|card|panel`
   [read it, four-walls.mjs:69-97, 219]. Thirteen of the 48 are in the Wall, the Living World and the kanji page already
   (for example `mountKanjiPoster`, `renderDrillCard`, `renderCanonicalKanjiSheet`) [ran it].
4. _Hand-written colours in style sheets._ Any hex or `rgb()`-style colour outside the root names of `corridor.css`
   [read it, four-walls.mjs:251-258]. `poster/poster.css` holds 130 of them [ran it].

A count holds when it is not higher than before, so a place that moves keeps the count and a new place must be paid for
by removing one [read it, four-walls.mjs:55-59, 301-327].

**One scheduler.** Only `modules/srs-days.mjs` may import the scheduler core; the files that load `ts-fsrs.mjs` and the
files that import `srs-days.mjs` are two pinned lists; no surface may compare a due date with its own clock
[read it, tools/srs-one-engine.test.mjs:54-105]. A kanji file that does any of this turns the unit part red.

**Other pins a kanji builder meets.**

- The owner's musts: test M10 requires a function `posterHost` in `corridor.js` whose body has the line `learnerLevel,`
  [read it, tools/musts.test.mjs:214-247]. Two more required tests lift `posterHost` or `bootKanjiPoster` from
  `corridor.js` by name: `tools/level-window.test.mjs:41,163,196` and `tools/word-first.test.mjs:568` [ran it].
- The ring of modules that import each other may only shrink: twelve files, 77 edges, compared as sets, so a new module
  that imports the host and is imported by it fails [ran it; read it, tools/verify-seam-leaves.test.mjs:1-45].
- The service worker's list must name only files that exist, inside the packaged roots, and must contain everything the
  start imports statically [read it, tools/sw-shell.test.mjs:300-325].
- Every `go` of a Whats-new row must name a place: `read`, or one of `kanji, deck, room, skydir, layout, pl`
  [read it, tools/page-addresses.test.mjs:47-57; C/corridor.js:4991].
- Every storage name the app uses must be on one of two hand-kept lists ("everything the app keeps is on one of the
  two lists") [read it, tools/old-file-wall.test.mjs:65-70]. A new name fails that test until it is entered, and
  entered as "outside the copy" it raises the second wall's count.

### 1.3 Where the plan runs into walls

| #   | Plan item                                                              | Wall                                                                                                                                                                                                                                                                                                                                                                                                                                          | What follows                                                                                                                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A level system (twelve levels, bars, "held")                           | **A new judge.** A function that compares stability, due dates or repetitions with a number, or sorts by them, raises the first count from 95 to 96 [read it, four-walls.mjs:27-40]. Also: thresholds only after calibration (MASTERY_AND_BUILD.md:56); "One learner state serves the whole app"; Law 10                                                                                                                                      | A level **view** that only tallies what the Wall's existing judge already decided adds no judge and is allowed [inferred]. Any "held", "covered" or "finished" needs the owner, and then either replaces an existing judge in the same change or the count is raised on the owner's word. |
| 2   | Studio marks into the record                                           | **Not a breach: the cure.** The two Wall stores are already counted among the 21 missing from the copy [ran it]; moving them into the record lowers the count. But it changes the record's shape: migration and recovery plan and upgrade tests (AGENTS.md:44-46 at the new head), Law 11                                                                                                                                                     | January, on the owner's word, as the plan says. Until then no new storage name for level or review state: a new name raises the second count [read it, learner-places.mjs:958-975].                                                                                                       |
| 3   | A kanji page with its own address                                      | **Depends on which kind.** An address of `index.html` that names a place needs no list: `kanji` and `room` are places already [read it, corridor.js:4991]; it needs a Whats-new row. A page of its own (`kanji.html`) needs the packaging list (scripts/corridor-assets.mjs:25-200), the service worker's own-page rule (sw.js:2136-2138, which today knows only the study frame and the journal), the address test and a walk step [read it] | Take the first kind for the year end. The second is the standalone rung.                                                                                                                                                                                                                  |
| 4   | The standalone app                                                     | The page would load the scheduler, so it must be added to the pinned lists (srs-one-engine.test.mjs:66-83); "Everything at one address and joined from the first day. No new room on its own" (MASTER-PLAN.md, decision 1)                                                                                                                                                                                                                    | Owner's word; stage 3 of the plan.                                                                                                                                                                                                                                                        |
| 5   | Any door or repair inside `corridor.js`                                | **Old-file wall**, lines and bytes, per change                                                                                                                                                                                                                                                                                                                                                                                                | New code in a module; the calling line paid for by moving something out in the same change. Part 3 names cheap pieces to move.                                                                                                                                                            |
| 6   | "The Wall loses its ties", done by moving `posterHost` out of the host | The owner's must M10 and two more required tests name it in `corridor.js` [ran it]                                                                                                                                                                                                                                                                                                                                                            | Leave `posterHost` where it is: it is the host's side of the port. Add port methods there; cut the ties on the Wall's side.                                                                                                                                                               |
| 7   | "Practice writing opens the studio's pad"                              | The quiet writing room may hold nothing but the kanji and its few named controls (constitution, 109-160)                                                                                                                                                                                                                                                                                                                                      | Open the Atelier's pad through the Wall's handle from the kanji page, or name the control for what it does. A pad inside the room needs the owner.                                                                                                                                        |
| 8   | "One line that says the marks stay on this device"                     | "legalistic disclaimers" are banned on live screens (DESIGN-LAW.md:28-39)                                                                                                                                                                                                                                                                                                                                                                     | One plain sentence in the Atelier itself; no warning box.                                                                                                                                                                                                                                 |
| 9   | The fault "Mac Dictionary on a phone"                                  | The words are in the vendored study engine, which may not be edited here [ran it: the only match is under `C/vendor/`; read it, agent-handoff.md:69 at the new head]                                                                                                                                                                                                                                                                          | Repair in the Study engine and import again. Not a kanji-lane task.                                                                                                                                                                                                                       |

Three smaller frictions:

- **New card kinds** for skills apart are a new meaning of the record and, under DESIGN-LAW.md:21-24, only uncued recall
  in plain type inside real sentences may write credit. Owner's word.
- **"The course offers its kanji to Review"** adds kanji rows to the record when the learner presses. That is the
  existing capture path and an explicit choice, which the constitution asks for; it does not contradict the plan's
  "nothing in the study record changes", which is about the record's shape [inferred]. The builder must not add them
  without the press.
- **Moving a screen** means the tests that lift its functions from `corridor.js` must point at the new file. That is an
  edit to a test, so it needs the second reader, and it must keep every assertion.

---

## Part 2. The hill

The seed of the scoreboard is `scoreboard.seed.json` in this folder: 66 checks on 13 rungs.

| Rung | Name                                                 | Checks | Tags             | Needs the owner          |
| ---- | ---------------------------------------------------- | ------ | ---------------- | ------------------------ |
| 0    | the ground holds                                     | 4      | JOIN 4           | no                       |
| 1    | doors                                                | 5      | JOIN 3, REPAIR 2 | no                       |
| 2    | kanji review in plain sight                          | 3      | JOIN 2, REPAIR 1 | no                       |
| 3    | small faults repaired                                | 18     | REPAIR 18        | one (R17, vendored code) |
| 4    | the unrun tests get a machine; the boundary on paper | 6      | JOIN 5, REPAIR 1 | no                       |
| 5    | the Wall loses its ties to the host                  | 4      | MOVE 4           | no                       |
| 6    | one way in                                           | 4      | MOVE 4           | no                       |
| 7    | one count, one level view                            | 4      | JOIN 4           | no                       |
| 8    | the kanji door has its own address                   | 3      | JOIN 3           | no                       |
| 9    | screens move out of the big file                     | 5      | MOVE 5           | no                       |
| 10   | level system                                         | 4      | NEW 4            | all four                 |
| 11   | kanji review with skills apart                       | 3      | NEW 3            | two of three             |
| 12   | standalone app                                       | 3      | NEW 3            | all three                |

Totals: JOIN 21, REPAIR 22, MOVE 13, NEW 10. By kind: 38 unit tests, 14 browser walk steps, 14 static checks. By size:
31 small, 23 medium, 12 large. Rungs 1 to 8 are the plan's first stage in its own order, with the walk's faults B1 to
B18 and the five nearest wins placed on them; rung 9 is the first half of stage 3 (the lines that must move); rungs 10
to 12 are stages 2 and 3 [inferred from the year-end plan and its research, which are not in the repository].

**How the scoreboard should be built so that it can be climbed** [inferred, from the rules in part 1]:

- A check that is still false cannot live in the unit run, because the unit run must be green to land anything. So the
  scoreboard is a script that measures and never gates (`scripts/prototype/kanji-scoreboard.mjs`, check G02). It must
  not be named `*.test.mjs` under `tools/` (the unit run would pick it up) nor `*.node.mjs` or `*.test.mjs` under
  `scripts/ci/` (the contracts roster would demand it) [read it, vitest include list; scripts/ci/node-roster.test.mjs].
- When a check turns true, the same change pins it in the required check: a unit test that failed before the change
  (the house rule), or a Whats-new row the preview gate presses. Then the rung cannot be lost again.
- A Whats-new row is the cheapest browser check there is: its `go`, `arrive` and `land` are pressed in WebKit and
  Chromium for every pull request [read it, scripts/prototype/whats-new.mjs; .github/workflows/preview-gate.yml]. Every
  visible kanji change needs one anyway.
- A new unit-test file costs an entry in the roster (two lists in one file). Adding cases to a file that is listed
  already costs none. The scoreboard's `lives_in` prefers existing files for that reason.

**Reachable in the first hours** (all small, no owner, little or no code in the big file): G01 to G04; T01 and T02
(fourteen kanji scripts pass today and need one existing test file edited, part 4); D01 (the Wall's row exists and is
only hidden behind a condition, corridor.js:45283-45286, so the change removes bytes); R03, R05a and R05b (all in the
Wall's own files); P01.

**The top**: S01 to S03 (the page of its own), N01 to N04 (levels), N05 to N07 (skills apart). All large, all NEW.

### What a learner-facing kanji scoreboard could show today, from data that exists

| Number                                                                                    | Where it comes from                                                   | Mark                                                                                               |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Per kanji: kept, started, suspended, due now                                              | `getKanjiStanding(ch)` in the Wall's port                             | [read it, corridor.js:40785-40794]                                                                 |
| Wall tiers: in Review, due, learning, growing, strong, suggested next, unexplored         | the Wall's own judge, `syncSrs`, and `getStats` on the Wall's handle  | [ran it: counted judge at poster/poster-data.mjs:1133; the rest from the year-end walk of the app] |
| Per Kanken level: how many of the level are in Review                                     | the Wall's level filter over the level table (to level 1, 6,787 rows) | [from the year-end research, not re-checked]                                                       |
| "Kanken kanji N / 2,453 held by recall, M met"                                            | the Me line                                                           | [from the year-end walk: modules/learner.mjs:617]                                                  |
| Kanji waiting now                                                                         | kanji rows in `todayQueue()`                                          | [read it, corridor.js:32921]                                                                       |
| Atelier marks per kanji (read, strokes, write)                                            | the practice log on this device, `bunki.poster.practice.v1`           | [read it, learner-places.mjs:182-187]                                                              |
| Course units done                                                                         | `lessonsDone` ids `10級-N` and the foundations ids                    | [from the year-end research, not re-checked]                                                       |
| Totals by named set: 2,136 with stroke order and full facts, 5,617 on the Wall, 51 taught | data files                                                            | [from the year-end research, not re-checked]                                                       |

What it may **not** show without the owner: a level called finished or held, a percentage with a threshold behind it,
anything that falls with time (Law 10), one number that merges reading, meaning and writing (constitution: "do not
collapse into one false level"). The Wall's ribbon "in SRS" can count recommendations that are not enrolments; the
papers ask for separate counts first (docs/KANJI_STUDY_SUBSYSTEM/README.md:24-25).

---

## Part 3. The lanes

### 3.1 What collides

| Shared thing                                               | Who needs it                                                                                      | Why it collides                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `C/corridor.js` (47,407 lines, 2.7 MB)                     | every door, the review row and summary, the review face, the course door, the address, every move | textual conflicts, and the byte wall per change                                           |
| `C/poster/poster-app.mjs` (4,394 lines)                    | Wall repairs, cutting the ties, the entry, the level view                                         | one file for four rungs                                                                   |
| `scripts/ci/framework-rosters.json`                        | every new unit-test file                                                                          | two sorted lists in one file                                                              |
| `scripts/ci/framework-receipt.test.mjs`                    | every new unit-test file                                                                          | pins their number: two changes that each add one agree in the text and are wrong together |
| `C/whats-new.mjs`                                          | every visible change                                                                              | every change adds a row                                                                   |
| `C/sw.js`                                                  | every new module the start needs                                                                  | one list                                                                                  |
| `scripts/prototype/learner-walk.mjs`                       | walk steps                                                                                        | one file, 944 lines                                                                       |
| `tools/corridor-verifier-contracts.test.mjs`               | putting the unrun scripts on the check                                                            | one file                                                                                  |
| `tools/level-window.test.mjs`, `tools/word-first.test.mjs` | they pin names in several kanji blocks                                                            | both must be edited by more than one move                                                 |

[ran it: the pin search over 1,616 test and tool files; sizes by `wc`]

### 3.2 Three lanes and a lead

| Lane                    | Owns                                                                                                                                                             | Climbs                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **A, the host side**    | `C/corridor.js`, `C/modules/study-host.mjs`, `C/modules/kanji-sheet.mjs`, `C/modules/worlds.mjs`, `C/modules/learner.mjs`, `C/living-world/`                     | D01, D02, D03, V01 to V03, R06, R09, R10a, R10b, R11, R12a to R12c, R16, A01, A02; later M01 to M04 |
| **B, the Wall side**    | `C/poster/` and `tools/poster-*.test.mjs`, `C/sky/` for the seal                                                                                                 | R18, D04, R03, R04, R05a, R05b, R13, R14, L03, W01 to W04, E01 to E03, L02                          |
| **C, tests and papers** | `tools/corridor-verifier-contracts.test.mjs`, `C/tools/`, `docs/KANJI_STUDY_SUBSYSTEM/`, `scripts/prototype/kanji-*.mjs`, the new `tools/kanji-*.test.mjs` files | G02, G04, T01 to T04, P01, P02, L04, the table half of L01                                          |
| **Lead**                | `scripts/ci/framework-rosters.json`, the order of rows in `C/whats-new.mjs`                                                                                      | reads every change, keeps the scoreboard; the coordinator lands                                     |

Why this cut [inferred]:

- Lanes A and B touch each other at exactly one place: the port. Cutting the Wall's ties (W01, W02) needs new methods
  in `posterHost` (lane A's file) and their use in the Wall (lane B's files). Do it as two changes: A adds the methods
  and pays the bytes, B switches the Wall over. Nothing else crosses.
- Lane C writes the failing test for A and B. That satisfies "written by somebody who doesn't build it"
  (MASTER-PLAN.md:270) without a fourth agent, and it never touches app code, so its changes need no Whats-new row
  [read it, scripts/prototype/whats-new.mjs: `C/tools` and test files are outside the counted paths].
- With the plan's "two builders and the lead as reader", lane C is the lead's own work between readings, or a third
  session. A third session costs check places (part 5).
- In lane A only one change may be open at a time, because every change there meets the byte wall and the same file.

### 3.3 Which moves out of the big file are worth most

Measured at the ground [ran it: a scan of the 2,076 top-level declarations and a search for each name in every test and
tool file]:

| Block                                                                                 | Lines in corridor.js                   | Size                      | Required test files that name it                                                     | Other scripts that name it | Verdict                                                                                  |
| ------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------- |
| Writing-room page (`renderStrokePage`, `setStrokeChrome`)                             | 41835-42301                            | 467 lines, 21,028 bytes   | 0                                                                                    | 1                          | **First move.** Nothing required pins it. The room's law says move without change.       |
| Review help hook (`reportHookAttempt` and its neighbours)                             | 32646-32805                            | 160 lines, 9,832 bytes    | 0                                                                                    | 10                         | Cheap, but it is review core: second reader.                                             |
| Kanji course screens                                                                  | 20303-21555                            | 1,253 lines, 86,043 bytes | 2 (`level-window`, `word-first`)                                                     | 15                         | **Most bytes for the fewest pins.** Do it after the course script is on the check (T03). |
| Kanji finder                                                                          | 25340-26023 and 27388-27719            | 1,016 lines, 46,045 bytes | 4 (`level-window`, `word-web-kanji-order`, `kodansha-map`, `owed-3-search-map-city`) | 7                          | Third.                                                                                   |
| Family and structure panels                                                           | 39367-39941                            | 575 lines, 31,427 bytes   | 1 (`word-first`)                                                                     | 8                          | Fourth; two of its scripts fail today.                                                   |
| Stroke animation and ink room                                                         | 40959-41424                            | 466 lines, 18,301 bytes   | 1 (`verify-licence-pools`)                                                           | 7                          | With the page, later.                                                                    |
| The Wall's host block (`posterHost`, `bootKanjiPoster`, `stillHome`, `openStillDoor`) | 40764-40934                            | 195 lines, 9,023 bytes    | 3, one of them the owner's musts                                                     | 3                          | **Do not move.**                                                                         |
| Living World host                                                                     | 40078-40763                            | 686 lines, 37,036 bytes   | 9                                                                                    | 17                         | Do not move in this run.                                                                 |
| `todayQueue`, `startReview`, the focus functions, `renderFocusSitting`                | 32921; 33406; 34792-34866; 36072-36186 | about 370 lines           | 5 for the first, 2 for the focus functions                                           | many                       | Do not move: review core.                                                                |

Two facts decide how a move is done:

- A new module may not import the host if the host imports it: the ring may only shrink [ran it:
  `C/modules/seams-cycle-ratchet.json`; read it, tools/verify-seam-leaves.test.mjs:9-12]. So a moved screen either
  becomes a leaf that is handed what it needs (as `renderCanonicalKanjiSheet(sheet, node, deps)` is), or it moves into
  a module that is in the ring already (`worlds.mjs`, `study-host.mjs`, `library.mjs`), which adds no edge. The second
  is the plan's "first the piece moves house without a change"; the first is the real boundary.
- Room cannot be saved up. Each change is measured against its own start, so a big move in one change gives the next
  change nothing. What helps is a supply of small pieces that can move in the same change as a door: constant tables
  with no required pin, for example `INK_WORLDS` (113 lines at 41224) and `M4_COPY` (56 lines at 20873) [ran it: sizes
  and pins]. One such table moved into a leaf pays for several calling lines. Paying by deleting comments would be a
  way round the wall, not a payment [inferred].

---

## Part 4. The fast loop

All of this ran in a worktree of my own at `4b0e00cc`, on the cloud container (4 cores, 15 GB memory, Node 22.24). Other
agents were running browsers and servers on the same machine at the time, so the times are on the high side [ran it].

```
# once per fresh container
npm ci --ignore-scripts                                   # 13 s with a warm cache
export CI=1 RUNNER_TEMP=<a folder outside the checkout>
export KAIRO_SITE_DIR=$RUNNER_TEMP/kairo-site CORE_OUT=$RUNNER_TEMP/next-core
mkdir -p "$CORE_OUT"

# the build every part starts with
node scripts/build-corridor-site.mjs --out "$KAIRO_SITE_DIR" > "$CORE_OUT/build.json"                       # 19.7 s
node scripts/verify-release-gates.mjs --verify-artifact "$KAIRO_SITE_DIR" --require-clean > "$CORE_OUT/artifact.json"   # 3.2 s
export KAIRO_ARTIFACT_SHA256=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).artifactSha256)" "$CORE_OUT/artifact.json")
export KAIRO_VERIFIED_ARTIFACT_SHA256=$KAIRO_ARTIFACT_SHA256 KAIRO_BROWSER=chromium KAIRO_EVIDENCE_DIR=$RUNNER_TEMP/evidence

# the walls
node scripts/ci/old-file-wall.mjs origin/next             # 0.1 s
node scripts/ci/four-walls.mjs origin/next                # 6.2 s
node scripts/ci/framework-rosters.mjs                     # under 0.1 s
node --test scripts/ci/framework-receipt.test.mjs         # the pinned number of test files; it runs in "Node contracts"
npm run release:verify                                    # 0.1 s
node --test scripts/release/release.test.mjs              # 1.0 s
npm run typecheck                                         # 44.5 s
node scripts/prototype/whats-new.mjs                      # 0.1 s  (part of the preview gate, not of the walls)

# the walk part
node scripts/prototype/learner-walk.mjs --site "$KAIRO_SITE_DIR" --shots "$CORE_OUT/walk"    # 355 s under load; phone half alone 131 s
npm run lint                                              # 23.4 s
npm run format:check                                      # 32.2 s
bash scripts/ci/smoke.sh                                  # 2.6 s

# the unit parts
npm test -- --shard=1/4 --maxWorkers=2 --reporter=default --reporter=./scripts/prototype/core-report.mjs    # not run here
npx vitest run --shard=2/4 --maxWorkers=2 --reporter=default --reporter=./scripts/prototype/core-report.mjs  # not run here
```

**Results at `4b0e00cc`** [ran it]: build and its verification passed (23,445 files, 586 MB). The old-file wall
**failed** ("47432 to 47407 lines (-25), +227 bytes"), and the same job failed on GitHub for that head; every other
wall passed. Whats-new: "57 rows, 0 problems". Lint, format and smoke passed.

**The walk is sensitive to load.** The first full run, while another of my scans used a core, failed two of 27 checks
(the backup export and import on the phone). The phone half alone on a quieter machine passed all 17 in 131 seconds,
and the walk job on GitHub passed for the same commit [ran it]. The workflow says the same of itself: "three browsers
drawing at once on four cores made waits of 5 seconds run out though nothing was wrong" (next-core.yml:97-100). So: one
browser run at a time per container, and two builders in one container will give each other false reds [inferred].

**The kanji subset of the unit tests.** 43 files, 541 tests passed and 9 todo, **80 seconds** [ran it]:

```
npx vitest run --maxWorkers=2 \
  tools/srs-one-engine.test.mjs tools/sw-shell.test.mjs tools/page-addresses.test.mjs tools/old-file-wall.test.mjs \
  tools/musts.test.mjs tools/whats-new.test.mjs tools/level-window.test.mjs tools/word-first.test.mjs \
  tools/poster-atlas.test.mjs tools/poster-detail-access.test.mjs tools/poster-detail-contrast.test.mjs \
  tools/poster-detail-language.test.mjs tools/poster-detail-practice.test.mjs tools/poster-detail-style.test.mjs \
  tools/poster-detail.test.mjs tools/poster-grid.test.mjs tools/poster-lift.test.mjs tools/poster-query.test.mjs \
  tools/poster-readings.test.mjs tools/poster-skip-legibility.test.mjs tools/poster-skip-scope.test.mjs \
  tools/poster-visit.test.mjs tools/poster-word-order.test.mjs tools/kanji-example-words.test.mjs \
  tools/kanji-in-word.test.mjs tools/kanji-sounds.test.mjs tools/kanji-world-builder-label.test.mjs \
  tools/kodansha-map.test.mjs tools/word-web-kanji-order.test.mjs tools/back-one-step.test.mjs \
  tools/lesson-choices-bounded.test.mjs tools/today-word-pick.test.mjs tools/pending-review-cloze.test.mjs \
  tools/pending-review-restore.test.mjs tools/record-port.test.mjs tools/one-clock.test.mjs tools/srs-core.test.mjs \
  tools/srs-anki-parity.test.mjs tools/journey-after-restore.test.mjs tools/joyo-dial-note.test.mjs \
  tools/authored-corridor-source.test.mjs tools/verify-canonical-sheets-independent.test.mjs tools/core-sequencer.test.mjs
```

The heavy kanji files, left out of the quick subset, with the seconds the repository's own table gives them
[read it, scripts/prototype/core-test-times.json]: `word-and-kanji-page` 1,058; `card-and-level` 461;
`verify-canonical-sheets` 317; `living-world-recall` 278; `srs-hooks` 134; `verify-seam-leaves` 95; `aged-grade` 67;
`verify-stroke-player` 49; `verify-srs-provenance` 40. All 383 files add up to 6,414 seconds of file time (35 of
them have no measured time yet and count as two seconds each), which is why GitHub splits them over four machines
[ran it]. I did not run a full part here.

So a builder's loop is: walls, whats-new, lint, format and the quick subset, **about four minutes**; add the walk for a
change of screens, **about five more**; then push and let GitHub run the rest.

**What cannot be reproduced in this container as it is** [ran it]:

- **WebKit.** Only Chromium is installed, and the two hosts Playwright downloads browsers from are refused by this
  session's network settings. So the WebKit half of the preview gate cannot run, nor `tools/verify-seam-leaves.test.mjs`,
  which imports WebKit directly (line 58). 26 unit-test files mention WebKit; in the check most of them are told to
  use Chromium (`KAIRO_BROWSER`), which I did not test file by file.
- **The keys wall.** It needs the program `gitleaks`, which is not installed; a download from its release page was
  refused.
- **The deck tests' Python packages** (`fugashi`, `unidic-lite`) are not installed; package managers are allowed, so
  `pip install -r scripts/ci/deck-requirements.txt` should work [inferred, not tried].
- **Node contracts** (not required) I did not run; the job was red on GitHub for `4b0e00cc`.

### The kanji test scripts that no machine runs

I ran all 23 with plain `node` [ran it]:

| Script                                         | Result today                                                                | Time   |
| ---------------------------------------------- | --------------------------------------------------------------------------- | ------ |
| `C/tools/test-kanji-course.mjs`                | pass, 33 cases                                                              | 0.8 s  |
| `C/tools/test-kanji-structure.mjs`             | pass, 14                                                                    | 0.3 s  |
| `C/tools/test-kanji-structure-ui.mjs`          | pass, 13                                                                    | 11.3 s |
| `C/tools/test-kanji-context.mjs`               | pass, 12                                                                    | 0.1 s  |
| `C/tools/test-kanji-rare-readings.mjs`         | pass, 5                                                                     | 0.4 s  |
| `C/tools/test-kanji-reference-facts.mjs`       | pass, 6                                                                     | 1.5 s  |
| `C/tools/kanji-context-host.test.mjs`          | pass, 14                                                                    | 0.5 s  |
| `C/tools/test-radical-visits.mjs`              | pass, 5                                                                     | 0.1 s  |
| `C/tools/test-shape-families.mjs`              | pass, 11                                                                    | 1.5 s  |
| `C/tools/test-shape-labels.mjs`                | pass, 7                                                                     | 1.0 s  |
| `C/tools/test-stroke-speed-control.mjs`        | pass, 9                                                                     | 1.0 s  |
| `C/tools/test-wall-locator.mjs`                | pass, 6                                                                     | 0.3 s  |
| `C/tools/verify-skip-left-parts.mjs` (browser) | pass                                                                        | 11.8 s |
| `C/tools/test-kanji-trust.mjs`                 | pass, "11 kanji-trust checks and 12 controls"                               | 18.4 s |
| `C/tools/test-kanji-course-ui.mjs`             | **fail**, 5 of 35                                                           | 1.0 s  |
| `C/tools/test-kanji-family.mjs`                | **fail**, 2 of 8                                                            | 0.1 s  |
| `C/tools/test-kanji-family-navigation.mjs`     | **fail**, 2 of 20                                                           | 2.1 s  |
| `C/tools/test-kanji-library-inventory.mjs`     | **fail**, 2 of 9                                                            | 3.4 s  |
| `C/tools/verify-skip-symbols.mjs` (browser)    | **fail**: "solid mark background rgb(20,23,29) is not the ink"              | 7.6 s  |
| `tools/test-kanji-course-hooks.mjs`            | **fail** before any case: it cannot find the function `kanjiCourseNodeUnit` | 0.9 s  |
| `C/tools/test-kanji-next-reference-ui.mjs`     | **fail** before any case: "Lift exactly one kanjiFactsState"                | 5.0 s  |
| `C/tools/verify-m4-quests.mjs`                 | stops: wants `--modules=<folder>` with two built modules                    | 0.3 s  |
| `C/tools/verify-m4-quest-adapter.mjs`          | stops: the same                                                             | 0.1 s  |

What it takes to put them on a runner [read it, tools/corridor-verifier-contracts.test.mjs:1-30]: that file is in the
required check already and has a helper, `requireContracts(file, cases)`, which runs a `node --test` script and demands
the exact number of cases with no skip. Twelve of the fourteen passing scripts fit it as they are: twelve lines, 135
cases, about 20 seconds added to one unit part, no roster entry (check T01). The two plain scripts need a second small
helper that checks the exit code (T02). The two quest verifiers need their built modules first (T04), and with them they
still fail (part 9). The seven that
fail are not a small job: two no longer find the code they test, so the code has moved under them, and five fail on
assertions that must each be judged as a fault of the app or of the test. They may not be listed with skips (T03,
large) [inferred].

---

## Part 5. The check budget

All from the GitHub API, 30 December, 05:30 to 05:50 UTC [ran it].

**How long one check takes.** From push to the result of `next / core`, on quiet queues: 21.6, 22.2, 23.3, 25.4, 25.7
and 34.1 minutes. During a pile-up of about thirty pull requests at once (30 December, 02:00 to 04:25 UTC) the runs that
finished took 107 to 135 minutes, and many were cancelled by newer pushes. On pull request 385's earlier head the walk
part took 5.5 minutes, unit part 4 took 16.7, and unit parts 1 to 3 waited about 18 minutes for a machine because a
hand-started battery of about 26 jobs was running.

**Jobs per push.** A kanji change into `next` starts seven machine jobs for `next core` and one short closing job, and
two for the preview gate when it touches the app: nine or ten. Six more only if word-art paths change. The battery does
not run for changes into `next`. With twenty jobs at once for the account, two pushes run side by side and a third
waits.

**The review robots.** Each reads once, when a pull request is opened for review or a draft is marked ready: Codex after
2.6 to 4.5 minutes on small changes (8.3 on 385), Devin after 2.0 to 3.8 (23 on 385). Neither read 385 again after its
head moved; a new push needs a new call. On four recent changes (363, 357, 354, 349) the merge came 3 to 8 seconds after
"ready", before either robot had read them, so "both have read it" is not what happens by default. It can be checked by
machine: the Codex summary comment carries a state line with the commit it read and whether findings are open, and
Devin's review carries the commit id (check G04).

**How many changes have landed in a day.** On 27 December, 32 changes were merged into `next` in about ten hours, each
22 to 60 minutes after it was opened. That is the most the whole system has done.

**After a merge nothing checks `next` itself**: the workflow runs for pull requests and by hand only
[read it, next-core.yml:19-23]. Each later pull request is tested as merged with the then-current `next`, so a pair of
changes that are green apart and red together shows up one change late. Whether the branch rule demands "up to date
with `next`" cannot be read (the setting is closed to these sessions; the coordinator got the same refusal); the merge
rate of 27 December suggests it does not [inferred].

**What fits.** The cut-off shortens the window: the last landing is at 13:30 on 31 December in Japan, because the full
verification of `next` takes about nine hours and should end within the year. From the afternoon of 30 December that
is about 21 hours of landing time; the full 33 hours only if that rule is dropped.

| In flight | One change, start to landed                                                                               | In 21 hours    | In 33 hours    | Note                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------- | -------------- | -------------- | ------------------------------------------------------------------------------------ |
| 1         | about 60 min: one check of 25, a correction after the robots or a red part, a second check of 25, reading | about 20       | about 30       | never waits for a machine                                                            |
| 2         | the same, twice at once                                                                                   | about 35 to 40 | about 55 to 60 | fills the twenty places exactly when both push together                              |
| 3         | 70 to 90 min: the third push waits 10 to 20 for a place                                                   | about 40 to 45 | about 60 to 70 | gains little, and any other activity on the account tips it into the two-hour regime |

These are ceilings where the builder is never the slow part [inferred]. A builder needs 20 to 60 minutes for a small
change with its test, pictures and papers, so a realistic rate is one landing per lane every 75 to 90 minutes: **about
28 landings from two lanes by the cut-off**, about 45 by the end of the year.

Rules of thumb that follow [inferred]:

- Never push twice to the same change within 25 minutes: the second push cancels the first run and its minutes.
- Stagger pushes of different lanes by ten minutes; the walk, the walls and unit part 4 give their places back within 6
  to 17 minutes.
- Batch small repairs that share a file into one change of one purpose (for example R12a and R12b) to save a check.
- Changes that touch only tests and papers still run the full `next core` (seven jobs), but not the preview gate.
- Mark the change ready, and so call the robots, only once the local loop is green; a correction after their reading
  costs a whole check.
- Keep the 37 open pull requests in mind: a wave of pushes from elsewhere is what made checks take two hours this
  morning.

---

## Part 6. What the platform allows

From the platform's own documentation tool and from the description of the environment these sessions run in [ran it]. The pages
are short and give no figures; where a line below is a number, I measured it.

- **Limits.** The page on resources says only: free what you created first (stop background processes, delete build
  output and caches); if that is not enough, commit and push, and a new session starts on a fresh machine. It names no
  size and no time limit. Measured here: 4 cores, 15 GB of memory, 36 GB of free disk; one build is 616 MB and
  `node_modules` 690 MB. So a session's state can be lost at any time, and everything that must survive has to be in a
  pushed branch or in the pull request's text. The repository's rule says the same: "Whoever stops writes the next step
  into the change itself" (operations.md:47).
- **Permissions.** Cloud sessions make file edits without asking in every mode. "Auto" also runs most other tool calls
  without asking, and is there only when the organisation allows it and the model supports it. Bypassing permissions is
  not offered in cloud sessions, and command-line flags or a default mode in a settings file do not change the mode.
  The person picks the mode beside the prompt box, at the start or while the task runs. Prompts for specific commands
  can be stopped for every session with allow rules in the repository's `.claude/settings.json`, committed; "only a
  session with one repository reads it". The repository has no such file today.
- **Set-up script.** An environment can hold a script that runs as root each time a container is built fresh for a
  session, after the repositories are cloned and one folder above them; it cannot read saved variables or secrets, and
  a failing script stops the session from starting. This session's environment has none. A script for this work would
  do `npm ci`, install the Python packages of the deck tests, and install WebKit and `gitleaks` if their hosts are
  allowed. Saving a script, like any change to an environment, shows the person an approval card: it has to happen
  while the owner is present, before the unattended run.
- **Network.** This session's environment is "limited": package registries and connector hosts are allowed, no other
  host is listed. Refused in my tests: the two hosts Playwright downloads browsers from, and the release page of
  `gitleaks`. To allow a host the person edits the environment's network settings or approves a proposed change.
  Without that, WebKit exists only on GitHub's machines, and the preview gate's WebKit half is seen 20 to 23 minutes
  after a push, never before.
- **Other tools a long run can use** (from the tools this session offers): a session can start further sessions,
  schedule a message to itself for a later time (delivery survives a container restart; the finest grain is one
  minute; recurring schedules are hourly at the finest), and subscribe to a pull request's events, so the lead can be
  woken by a check result or a review instead of polling. I did not try them.
- **One container, several agents.** The checks in part 4 show that two browser runs on these four cores give false
  reds. Builders that share a container must take turns with the walk, or each builder needs a session of its own.

---

## What I did not establish

- The full unit run on this machine, the Node contracts, the preview gate and the keys wall: not run here.
- Where the walk's label "Vocabulary lessons" comes from: a plain search of the app's own source (outside vendored code
  and data) finds no such words [ran it], so R10a starts with finding it; it may turn out to be vendored like R17.
- Whether the table of 152 units covers which kanji: I took the number from the history report and did not open the old
  branch.
- Why each of the seven failing scripts fails, beyond the first message.

---

## Part 7. The module boundary and the couplings in the way

From the year-end reading of the kanji code (30 December, the head of pull request 385). Line numbers drift; names are
the safer handle. This part was read in the code and not run.

**The boundary.** One folder-level module with one entry, `mountKanji({ root, host })`, and one port. Its home is the
Wall, which is already the level map. It composes the kanji page (`createKanjiSheetController`, written and unused),
the stroke player and the pure cores. Screens that are still host code are reached through port calls
(`host.openFinder()`, `host.openCourse()`, `host.startKanjiReview()`, `host.openWritingRoom(ch)`) until they are
moved. The port is the union of what exists already: `posterHost()` (16 methods), the kanji page's deps (about 60,
most of them optional) and `livingWorldHost` (about 30).

**Two styles of module exist.** A "pure move" is code moved out of the host into `modules/*.mjs` that imports back
from `../corridor.js` and so stays in the ring (`worlds.mjs`, `study-host.mjs`, `learner.mjs`). A "leaf with
injection" has no import from the host; everything arrives as `deps` or `host` (`kanji-sheet.mjs`,
`stroke-player.mjs`, `kanji-parts.mjs`, the Wall). The ring may only shrink, so a new module is a leaf, or the piece
moves into a module that is in the ring already.

**One precedent for "mounted by the app and also its own page":** `decks/context-dense/mount.js` exports
`render(host, opts)`, and `decks/context-dense/standalone.html` calls it with `storage: localStorage, standalone:
true`; the host calls the same function.

**Couplings in the way.**

| #   | Coupling                                                                 | Where                                                                                              |
| --- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| C1  | The kanji page's adapter lives in a ring module and reads host internals | `modules/worlds.mjs`, around 3034-3151; its imports at the top                                     |
| C2  | The Wall imports the host back                                           | `poster/poster-app.mjs`, around 1142 (`import('../corridor.js')`)                                  |
| C3  | The Wall reads sky globals                                               | `poster/poster-app.mjs`, six places (`window.__SKY__`)                                             |
| C4  | The Wall imports Living World data and sound                             | `poster/poster-data.mjs` (`../living-world/lw-data.mjs`), `poster/poster-app.mjs` (`lw-foley.mjs`) |
| C5  | Core tables exist only after the host's boot                             | `corridor.js`, around 4835-4948; the stroke atlas global                                           |
| C6  | Course screens, ledger and journey are host code and reach page globals  | `corridor.js`, around 20296-21555; `window.BunkiKanjiCourse` at 11 places                          |
| C7  | The finder is host code with its state in `S.kdx`                        | `corridor.js`, around 25338-26021 and 27386-27717                                                  |
| C8  | One queue, one scheduler, one key space                                  | `corridor.js`: `srsKey`, `todayQueue`, the two grade writers                                       |
| C9  | The stroke page is host code that both the kanji page and the Wall call  | `corridor.js`, around 40956-41402 and 41832-42298                                                  |
| C10 | The Wall has no lasting door in the menu                                 | `corridor.js`, the `nav-wall` row and `stillHome()`; otherwise only the sky's seal                 |
| C11 | The Wall's learner work is outside the record                            | `poster/poster-data.mjs` (the practice log), `poster/poster-games.mjs` (best scores)               |
| C12 | The level is one app-wide key on the JLPT scale                          | `modules/learner.mjs`, around 229-254                                                              |
| C13 | One offline list and one packaging list                                  | `sw.js`; `scripts/corridor-assets.mjs`                                                             |
| C14 | Gates that bind every move                                               | old-file wall; ring ratchet; one-scheduler test; four walls; `sw-shell` and `page-addresses` tests |

One correction to the first reading: it proposed to move `posterHost`, `bootKanjiPoster`, `stillHome` and
`openStillDoor` out of the host first. Part 3.3 shows why not: three required tests name those functions in
`corridor.js`, one of them among the owner's musts. Leave them where they are and cut the ties on the Wall's side.

**What must not be touched** (none of the open rows needs to):

- `srsKey` and the keys `kanji:<literal>`; the saved row `{ t: 'kanji', id, kanjiRecord }` and its checks;
  `STORE_KNOWN_KEYS` and `STORE_ITEM_TYPES`.
- Lesson ids: `10級-N` (`modules/study-host.mjs`) and `kanji-foundations-24:r<rev>:<unit>:<kind>`; the `obslog` row
  shape `[ts, 'lesson', 'kanji:X', 3 or 1, lessonId]`. A Kanken lane is its members sorted and cut by tens, so adding
  or removing a kanji in `kanken.json` changes which ten a kept id names. The Kanken table is part of what the
  learner's record means.
- The record root `m4Journey` and its receipt type `journey.lifecycle/1`.
- The scheduler door `modules/srs-days.mjs`, the pin `data/fsrs-pin.json`, the "answered today" marks, the daily
  limits in `todayQueue`, the two grade writers, the review hook `window.__KAIRO_HOOKS__.report`.
- The pending-review key `kairo-pending-review-v1` and the level key `kairo-exam-level-v1`.
- `prototypes/corridor/vendor/` and `data/shared-study/`, which are imported byte for byte and checked by hash.

**A note on content.** The lessons hold nearly 1,200 newer kanji labels that one model chose and a second model read.
No person has checked them, and the kanji pages do not use them. Do not carry them into kanji pages, the Wall or
review faces in this run: anything a learner is taught from waits for the owner.

---

## Part 8. What one round costs, and what fails by chance

Measured by the coordinating session on 30 December unless a line says otherwise [ran it].

**How changes land here.** Every change in the recent history of `next` is a merge commit ("Merge pull request #N"),
not a squash. The coordinator keeps to that. It suits the Whats-new checker, which counts every commit that is not a
merge.

**What the coordinator reads before it lands a change.** On the final commit: `next / core` succeeded; both "ready to
show" jobs succeeded where they ran; the Codex summary comment names that commit and no finding is open; a Devin
review carries that commit; each finding has an answer on the pull request.

**One full round on a change of papers only** (seven jobs and the closing job, no preview gate): walls ran 2.5
minutes, the walk with lint and format 7.5, the four unit parts 16.0, 16.5, 21.4 and 24.9. The jobs waited 4 to 18
minutes for a machine before they started. On the final head of pull request 385, with a quiet queue, every job
started within a minute and the required check was green 19 minutes after the push. The two "ready to show" jobs took
20 to 32 minutes on the three heads of that pull request.

**The robots.** Both read a change when it is marked ready for review. On two recent changes (357 and 363) Codex's
summary came 8 to 10 seconds after "ready" and was complete 2.5 minutes later, and Devin's review came after 2 to 4
minutes. On pull request 385 (120 commits) Devin's review came 4 minutes after "ready", and Devin did not read again
when the head moved twice in the next 90 minutes. Codex read the new head 7 minutes after a comment `@codex review`.
Its summary comment carries a state line with the commit it read; Devin's review carries the commit id. (The figure of
23 minutes for Devin in part 5 is not confirmed by the pull request's own record.)

**Twenty jobs at a time.** The account runs at most twenty check jobs at once (seen as the peak of a full battery, and
it matches the limit GitHub's documentation gives for its free plan). A full battery (the workflow `CI`, started by
hand) is 47 jobs; the last complete one ran 8.8 hours and used 36.9 machine-hours, with 1 to 9 jobs running most of
the time and 14 to 20 at its peaks. While one runs, a push can wait.

**A push to a branch without a pull request starts nothing.** Every workflow that tests a change runs on
`pull_request` (or by hand); none runs on a plain push to a `claude/` branch [read it, `.github/workflows/`]. So a
state branch costs no check jobs. Nothing runs on a push to `next` either.

**Tests that fail by chance on `next` today.** A red from one of these is a reason to start that one job again, once,
and not to repair the change. Both have a repair waiting as a change of its own.

- `tools/bars-floats-clear.test.mjs`, Chromium, "a deck's front page at 320: #prototype-open takes the tap of #tray".
  It failed in unit part 2 on three unrelated heads and passed on others.
- `tools/learning-map.test.mjs`, "takes no near synonym as a wrong answer, and lets no ending or mark give the right
  one away". It has the default limit of 5,000 ms and needs 4.0 to 4.8 seconds on a quiet machine; it timed out once
  in unit part 1.
- "Node contracts" is red on `next` and on every change, on one timing contract in `scripts/ci/battery.test.mjs`. It
  is not part of the required check.

**Not established.** Whether Devin reads a change again when it is set back to draft and marked ready again. Whether a
second browser engine (WebKit) can be installed in a cloud machine: its download hosts are refused by the network
settings of the environment, so the WebKit half of the preview gate is seen only on GitHub.

---

## Part 9. Where the code said otherwise

Added by the building session on 30 December 2026. Each point was seen in the running app or in a run of the script, on
`next` at `41ec1c12`. The parts above stand as they were written, except where a line points here.

- **No check opens the kanji finder.** I put a fault in on purpose, so that the finder throws as soon as it opens. The
  learner walk passed all 27 steps, and the kanji subset of the unit tests stayed green. So a screen that no pinned row
  opens can break without anybody seeing it, and a check that opens a screen has to land before that screen moves out of
  `corridor.js`.
- **The two quest verifiers fail also when they get their built modules (T04).** `verify-m4-quest-adapter.mjs` passes 21 of
  23 cases (Q6 and Q8 fail), `verify-m4-quests.mjs` 21 of 26 (U1, U3, U10, U11 and U12 fail). They need the same
  judgement as the seven failing scripts of T03.
- **The tabs of row D01.** The bar at the foot has six tabs: Today, SRS Study Room, Read, Learn, Words, Me. "Review" of the
  seed is a row of the menu, and it leads to the screen of the tab Today. The SRS Study Room is a program of its own, and
  Bunki's menu does not stand over it. So the check walks Today, the menu's Review row, Read, Learn, Words and Me.
- **A row of the menu that nobody sees outside the first screen.** The menu's row for the Wall, `#nav-wall`, exists on
  untouched `next` only on the still first screen. Checks that only need the Wall open it by its handle in the page.
- **The level lists do not agree (L01).** The Wall sorts 5,477 kanji into the twelve levels, Me counts 2,453, and the finder
  lists 2,582. They differ inside the everyday kanji too: the finder has 芸 under 1級 (it is 7級), and 剝 and 𠮟 (both 2級)
  are in none of its lists. One number for one name therefore needs a change to a level list, which is the owner's to decide.
- **After the last card of a kanji sitting (V03)** I saw a closing screen and not an empty one. Its faults are others: it does
  not say how many kanji were answered, and the timed sitting's own pill lies over its title.
- **The writing room (R16).** Opened from the Wall over the first screen, the room comes back by itself as an empty sheet after
  one press on its own Back. From a kanji's page it does not.
- **Empty records of other forms (R09) stand on two pages.** The seed names the full page of a kanji. The walk saw the fault on
  the shorter page that the reference library has for a kanji without a full page (鴉): 285 of these pages lead to a form
  that its source gives no character for, so a learner reads "CE-000013" and then "No reading". The check asks both pages;
  `renderReferenceConnections` in `corridor.js` draws the second.
- **The course has three doors (R10a), not one:** the Lessons row in Learn, the button in the finder and the button on a
  kanji's page. `word-first.test` only has a stand-in for one of them. The check judges all three.
- **A miss in a studio question (R05b).** `tools/poster-detail-practice.test.mjs` wants no mark between a miss and the right
  answer, so a miss can only be written when the question ends.
- **The Wall's tests and the sky (W02, W04).** Four test files of the Wall set `window.__SKY__`, and the stand-in host in
  `tools/poster-visit.test.mjs` has to hand the sky in once the Wall no longer reads that name. So "existing Wall tests
  unchanged" is judged by their cases and assertions; the preparation of a case may change.
- **The one entry (E01)** needs a line for the new caller in `tools/level-window.test.mjs`, which lists who reads the learner's
  level.
- **A clock in the Wall's data (E04).** `poster/poster-data.mjs:1202` compares a due date with a clock of its own when a host
  gives no standing. Bunki's host always gives one. The pinned test does not see the line; the check lets that one line be.
- **The moves (M01 to M05).** `prototypes/corridor/tools/verify-writing-room.mjs:706` reads `corridor.js` as text and has to be
  pointed at the file the writing room's page moves to. `tools/level-window.test.mjs:241` lists `kanjiCourseCapture` under
  `corridor.js`. `tools/word-web-kanji-order.test.mjs:300` lifts `kdxLevelGrade` together with a function that stays. The
  sizes in the seed hold the comments between the declarations: these alone are 448, 1,127, 931 and 551 lines, so the
  comments have to move with the code.
- **What `next / core` cost on 30 December**, on a change that only touched tests: its jobs waited 2.5 to 7 minutes and it was
  done 25 minutes after the push; three other green runs of that morning took 23, 49 and 63 minutes.
