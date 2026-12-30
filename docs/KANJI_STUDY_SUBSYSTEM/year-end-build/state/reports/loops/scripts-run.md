# The local loop on scripts-run

Branch `claude/kanji-scripts-run`, commit `17ebf37a0048c240522e6ec32fc618c661180993`, base `origin/claude/kanji-scoreboard`,
`origin/next` at `41ec1c123d7ae42ad46f730732444d908f84fab1`. Run on 30 December 2026, Chromium only.

**Result.** Green: every step that ran is ok.

## The summary as it was printed

```
ok build (16 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (12 s)
ok lint (38 s)
ok format (56 s)
ok types (63 s)
ok unit-plain (180 s)
ok rungs (4 s)
ok walk (198 s)
```

`unit-plain`: 301 files, 6528 passed, 4 skipped, 9 todo. `rungs`: 7 passed.

Three steps did not run, because the loop found nothing for them: `unit-browser` (no test that opens a browser names something the
change touches), `go` (no new What's-new row) and `rows` (see below).

## The rows

T01, T02 and T04 lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the
scoreboard was run once more for the three, on the same site:

```
true      T01   twelve-passing-scripts-on-the-required-check · all 12 scripts run in the required check with 135 cases; they pass, none skipped (32.1 s)
true      T02   two-plain-verifiers-on-the-required-check · all 2 scripts run in the required check; they pass, none skipped (35.9 s)
true      T04   quest-verifiers-run · all 2 scripts run in the required check; they pass, none skipped (27.9 s)
```

## The red cases

None.

## What this machine does not check

The build checks of `kotoba-deck-ids` skip themselves here, in every slice: they need Python with `fugashi` and `unidic-lite`, which
this machine does not have.
