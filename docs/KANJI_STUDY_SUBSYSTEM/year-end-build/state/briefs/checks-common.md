# Brief for a check writer of the kanji scoreboard

You write checks. You do not write the app, and you will not build the changes that make the checks true. Somebody
else builds them later, from your check, without being allowed to edit it. That is the reason you exist: a check
written by the builder describes what was built, and a check written by you describes what the learner needs.

## The setting

Bunki is a Japanese-learning phone web app. It lives in `prototypes/corridor/` (plain browser modules; the big old host
file is `corridor.js`, 2.7 MB, so never print it whole: use grep and `sed -n`). The kanji parts: the Wall in
`poster/` (5,617 kanji), the Atelier in `poster/poster-practice.mjs` (a hidden studio with a handwriting pad), the kanji
page in `modules/kanji-sheet.mjs` (hosted by `modules/worlds.mjs`), the writing room (`renderStrokePage` in
`corridor.js`), the kanji finder (`renderKanjidex`), the kanji course (`renderKanjiCourse`), the kanji-only sitting
(`startFocus(min, 'kanji')`), the Me page in `modules/learner.mjs`.

The run climbs a scoreboard of 66 rows. Read, in this order:

1. `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/scoreboard.seed.json`: the rows. `asserts` is what your check must decide.
2. `docs/KANJI_STUDY_SUBSYSTEM/year-end-build/GROUND.md`: what the repository's rules and checks require, and where the
   code is. Its line numbers can be off by a few lines. Read parts 1.3, 2, 3.3, 4 and 7 at least.
3. `scripts/prototype/kanji-scoreboard.mjs` and `scripts/prototype/kanji-checks/lib.mjs`: the runner and the browser
   room, already written. The header of the runner is the contract of a check.

## What to write

One file for each of your rows, `scripts/prototype/kanji-checks/<ID>.mjs`:

```js
/** <ID> · <name>. What the learner meets when this is true, in a sentence or two.
 *
 * What a change must give this check: <only if the check needs a handle that does not exist yet: the exact id, label or
 * export it looks for. Prefer what a learner sees (words, roles, places) and what the seed names; add a handle only when
 * nothing else can find the thing.>
 * How it could be true for nothing, and what stands against that: <one or two sentences>. */
export const check = {
  id: '<ID>',
  needs: 'source' | 'browser' | 'github' | 'board',
  async run(t) {
    …
    return { ok: true or false, saw: 'one plain line: what was found, with the numbers' };
  },
};
```

`t` has `root, file(path), read(path), json(path), list(path), load(path), run(command, args), gh(path)`; a browser row
also has `site, origin, open({ go, lang, record, store, init }), shot(page, name)`. `t.root` is the checkout that is
judged. It can be another checkout than the one your check file lies in, so never read the app through a relative
import: use `t.read`, `t.load`, `t.run`, `t.site`.

## The rules your checks keep

1. **All of the row, and nothing beyond it.** Decide every part of the seed's sentence. Where the sentence allows two
   ways ("or the control is named for what it does"), accept both. Do not add wishes of your own, and do not fix a
   builder to one implementation.
2. **Judge what a learner meets.** Where a row is about a screen, open the built site at 390 by 844 and press what a
   learner presses. Read the source only for rows about the structure.
3. **False for the right reason.** On untouched `next` your row must come out false because the thing is missing or
   wrong, and `saw` must say so in plain words with what was found instead. A page that did not open, a selector that
   matched nothing on the way, a timeout: throw, so that the row is `broken` and not `false`. If a row is already true
   on `next`, say so in your report with the evidence; do not bend it to be false.
4. **True for the right reason.** Ask of each row how a careless or a clever change could turn it true without the
   learner being better off (an empty list, a hidden element, a label without its action, a count of zero, a check
   that looks at only one kanji), and close that way. Use at least three kanji where the row says "every" or "each",
   and look at the whole set where the set can be walked cheaply.
5. **Seen to turn true.** A check that can never come true costs the run a whole round. So for each row make the
   smallest throwaway change in a scratch copy (a copy of the built site, or of the one source file) that should turn it
   true, and see it turn. When that is not possible within a few minutes, say so for that row in your report. Throw the
   scratch copy away; no app file changes in your branch.
6. **The same answer every time.** No fixed sleeps as proof; wait for a condition with a limit. The checks later run on
   slower machines (about a third of this one's speed). Run each finished check at least three times.
7. **Quick.** A source row under two seconds, a browser row under ten.
8. **An invented learner only.** The record is `localStorage['kairo-corridor-v1']`; pass one with `open({ record })`.
   Find its true shape in `corridor.js` (`STORE_KNOWN_KEYS`, the saved row `{ t: 'kanji', id, … }`, `srs`, `revlog`,
   `obslog`) and in the existing tests and verifiers that seed one. Put a shared builder of invented records in
   `scripts/prototype/kanji-checks/learner.mjs` if your rows need one.
9. Do not name a model, a person, an email address or a path of a machine in any file. Plain words, short sentences,
   comments for the next reader. The style is prettier's (`npx prettier --write <file>`) and eslint must pass.

## The machine is shared

Two of you work at the same time, each in a working copy of your own, on one machine with four cores. Two browser runs
at once give each other false failures. So start every browser run through the lock:

    flock -w 1200 /tmp/claude-0/kanji-browser.lock node scripts/prototype/kanji-scoreboard.mjs --site <site> --only D01

A built site of untouched `next` is at `/root/.dharma/kanji/site-next` (read only: copy what you need to change; build
output of your own must lie under `/root/.dharma/`). Do not run `npx playwright install`; Chromium is there already.
Never kill a process that you did not start. Nothing is pushed by you.

## What to hand back

Commit your files on your branch in your working copy, with a message in plain words that ends with these two lines and
names no model:

    Co-Authored-By: Claude <noreply@anthropic.com>
    Claude-Session: https://claude.ai/code/session_01K8cW4yWWe2fxfUAQG6eHVX

Then write a report to the path named below. For each row one line: the row, its state on untouched `next`, the `saw`
line, whether you saw it turn true and with what throwaway change, and its time. Below that: rows of the seed that the
code contradicts (with the file and line), rows whose wording can be met without the learner being better off, and
anything you could not establish. Report only what you ran. If something is missing for a row, say exactly what, and
leave that row out rather than guess. Your final message to me: the path of the report, the count of rows by state, and
the three things I most need to know. Keep it under 250 words.
