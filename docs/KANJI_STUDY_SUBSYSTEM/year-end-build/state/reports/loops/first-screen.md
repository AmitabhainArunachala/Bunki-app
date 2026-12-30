# The local loop on first-screen

Two heads were run on 30 December 2026, both in Chromium only:

| Head | Stands on `next` | What ran |
| --- | --- | --- |
| `3322918ab0f921997e0f57618e3a670506ca2b7e` | `684f85a6a` | the build, the learner walk, the wide window |
| `3aeac53c05d8fdb9a8beb4bc28d9df0477318a81` | `bb937c78e` | the whole loop, further down |

## The short list on `3322918ab`

**Result.** Green, no red case. The lead asked for these steps only.

```
ok build (15 s)
ok walk (197 s)
ok layer (296 s)
```

`walk`: 29 passed, 0 failed. `layer` (`check-prototype-layer.mjs --engine chromium --only go`): 46 of 46 rows of "New in this build" pass
on the desktop, `wall-seal` among them.

## The whole loop on `3aeac53c0`

Branch `claude/kanji-first-screen`, commit `3aeac53c05d8fdb9a8beb4bc28d9df0477318a81`, base `origin/claude/kanji-scoreboard`
(`a988ebce1`), `origin/next` at `bb937c78eea04e4517513139e226033486b7a294`. Run on 30 December 2026, Chromium only.

**Result.** One step is red, for three cases that are red on untouched `next` too. No case is red only with the slice.

### The summary as it was printed

```
ok build (13 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (13 s)
ok lint (37 s)
ok format (52 s)
ok types (59 s)
ok unit-plain (193 s)
RED unit-browser (331 s)
ok contracts (392 s)
ok rungs (24 s)
ok go (18 s)
ok walk (185 s)
```

`unit-plain`: 301 files, 6529 passed, 4 skipped, 9 todo. `unit-browser`: 14 files, 111 passed, 1 failed, 39 skipped. `contracts`: one
FAIL line, the known `scripts/ci/battery.test.mjs:767`. `go`: `go:wall-seal`, 2 of 2 checks passed.

### The rows

R18 and D04 lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the scoreboard was
run once more for the two, on the same site:

```
true      R18   checks-see-the-real-first-screen · the walk's step sees star7, the engine a person gets, and notices when another one is served (21.0 s)
true      D04   seal-clear-of-report-button · on the first screen (star7) the Wall seal is 50x48, the report button 44x44; they stand apart (7.8 s)
```

### The red cases

| Case | Alone | On untouched `next` | Group |
| --- | --- | --- | --- |
| `tools/bars-floats-clear.test.mjs`, "no floating button takes another button’s tap · webkit" | red | red, same message | red on `next` too |
| `tools/deck-band-names.test.mjs`, "the names under Notes and Look on a deck’s card, webkit" | red | red, same message | red on `next` too |
| `tools/prototype-button-clear-of-count.test.mjs:169`, "On phones the kanji and radical controls leave the right edge of every row free" | red | red, same number | red on `next` too |

The first two: `browserType.launch: Executable doesn't exist at /opt/pw-browsers/webkit-2359/pw_run.sh`. Their Chromium cases pass.
The third: `expected 173.125 to be less than or equal to 172.5`, the known half pixel without the usual fonts.
