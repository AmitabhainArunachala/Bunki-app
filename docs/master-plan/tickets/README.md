# Tickets

One ticket is one task for one builder: one set of files, one test that fails first, one open change. Steps 0.2 to 2 have theirs; here stand those of 0.3 and 1, the others are work outside this project. A later step gets its tickets while the step before it ends, because by then we know more.

**Paths.** `A/` is the root of the Bunki project, `T/` the root of the study project. Line numbers are those of `25a216a23` (Bunki, the joined draft) and `3d6c88d` (study); look again before you cut. The part of the study project that runs inside Bunki lies here as a copy in `A/prototypes/corridor/vendor/shared-study-engine/client/`. The copy is checked by its fingerprint and nobody edits it: a change is made in the study project and comes over with the command in 0.3 · 03.

**The host** is `A/prototypes/corridor/corridor.js` for as long as the big file hasn't got small. (`modules/host.mjs` is something else, a box of small helpers.) A new module that the start needs is entered in `A/prototypes/corridor/sw.js`, or it's missing without a network; `A/tools/sw-shell.test.mjs` sees to that. A new test is entered in `A/scripts/ci/framework-rosters.json`.

**How a ticket runs**

1. Somebody who doesn't build it writes the failing test and shows it red.
2. The builder makes it green and touches no file outside the list. (The line a new test gets in `framework-rosters.json`, and a new module's in `sw.js`, go without saying.)
3. For the core and the engine, one reader from another model family.
4. It lands when the check is green. The ticket gets one last line: what we learned.

**Look first.** Before you write a module, search for it: `A/prototypes/corridor/modules/`, `A/packages/`, and `client/engine.mjs` for the study side. Section 12 of `contracts.md` lists what the next steps stand on. A ticket that calls something new names where it was looked for.

**Before the first line of code**

The house rules in `A/docs/candidates/agent-handoff.md` hold for every ticket. Four that are easily missed: no name of a model and nothing private in a commit, in code or in the text of a change; no test is weakened to get green; no branch is deleted; and as soon as the joined draft is in, a commit that touches the app ends with `Whats-new: <row>` or `Whats-new: none, <why>`.

Take Node 22, as the check does, then `npm ci`. Work on a branch of your own from `next`, with one open change back into `next`. This is what the required check runs. Run it before you push:

```text
node scripts/build-corridor-site.mjs --out <folder>
npm run lint                      the whole project, not only your files
npm run format:check              the whole project
npm test                          with KAIRO_SITE_DIR=<folder>
node scripts/prototype/learner-walk.mjs --site <folder> --shots <another folder>
```

From ticket 0.3 · 04 on, the walk by dice runs beside the last line.

Without `KAIRO_SITE_DIR` some browser tests skip themselves and it looks green all the same. So read how many were skipped. No test makes a sound: in a test's browser every request for speech is refused and counted.

**Only invented learners** until the owner has said otherwise in so many words.

| Step | Tickets | Can run at the same time |
|---|---|---|
| 0.3 | [01](0.3-01-the-calendar.md) → [02](0.3-02-the-joined-draft.md) → [11](0.3-11-the-check-in-parts.md) → [03](0.3-03-the-new-engine.md) · [04](0.3-04-the-walk.md) · [05](0.3-05-the-sky-as-a-room.md) · [06](0.3-06-one-address.md) · [07](0.3-07-four-words.md) · [08](0.3-08-the-reading-check.md) · [09](0.3-09-every-speaker.md) · [10](0.3-10-the-signs-at-the-door.md) · [12](0.3-12-the-first-loose-pages.md) · [13](0.3-13-somebody-answers.md) · [14](0.3-14-one-podcast-one-key.md) · [15](0.3-15-ten-short-films.md) | 04, 07, 08 and the pages of 12, 14 and 15 beside everything; 13 after 06 |
| 1 | [01](1-01-the-look-up-moves-house.md) → [02](1-02-the-exact-place.md) → [03](1-03-the-way-back.md) → [05](1-05-the-night.md) · [08](1-08-five-kinds-of-target.md) · [06](1-06-what-it-can-open.md) → [07](1-07-what-lies-in-front-of-it.md) · [09](1-09-how-learning-works.md) · [04](1-04-a-drawer-for-the-notes.md) | 08 after 02; 05 beside 06 and 07; 04 and the writing of 09 beside all; 04 goes out with step 2 |

