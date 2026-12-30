# The local loop on studio-true

Branch `claude/kanji-studio-true`, commit `851504c950d46d1c3ce092dd12c0f648131c47d1`, base `origin/claude/kanji-scoreboard`,
`origin/next` at `41ec1c123d7ae42ad46f730732444d908f84fab1`. Run on 30 December 2026, Chromium only.

**Result.** Not green. One cause is red only with the slice, and it fails in three test files: the paper row `held/L03.json` says too
little under "record".

## The summary as it was printed

```
ok build (16 s)
ok whats-new (0 s)
ok modules (2 s)
ok walls (14 s)
ok lint (43 s)
ok format (59 s)
ok types (68 s)
ok unit-browser (43 s)
RED unit-plain (198 s)
RED rungs (30 s)
ok go (21 s)
ok walk (207 s)
```

`unit-plain`: 302 files, 1 failed, 6534 passed, 4 skipped, 9 todo. `unit-browser`: 2 files, 39 passed. `rungs`: 3 failed, 4 passed.
`go`: 2 of 2 checks passed.

## The rows

The loop had no step `rows`: R03, R04 and L03 lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To
have their lines, the scoreboard was run once more for the three, on the same site:

```
true      R03   atelier-accepts-reading-behind-a-mark · all 17 marked words asked for 52 kanji take their plain reading, and a wrong one is refused (11.5 s)
true      R04   atelier-names-the-true-level · 39 kanji of 12 levels and of none are each called by their own level; the marks stay under atelier-10kyu-v1 (10.1 s)
true      L03   marks-stay-here-line · “Your practice marks are kept only on this device.” and 「練習の印は、この端末にだけ残ります。」, and it is so (7.4 s)
```

## The red cases

| Case | Alone | On untouched `next` | Group |
| --- | --- | --- | --- |
| `tools/kanji-rungs-1.test.mjs`, `-2` and `-3`, "each paper row names a row of the seed and says where it is, what the learner does and what it writes" | red, all three | the files do not exist there | red only with the slice |
| `tools/learning-map.test.mjs`, "takes no near synonym as a wrong answer, and lets no ending or mark give the right one away" | green, 3.8 s | not run | green when alone |

**The paper row.** Message, the same in all three files:

```
AssertionError: docs/KANJI_STUDY_SUBSYSTEM/year-end-build/held/L03.json says nothing under "record": expected 7 to be greater than 7
  scripts/prototype/kanji-checks/rungs.mjs:40:13
```

Each of the texts in a paper row must be longer than 7 characters. L03 has `"record": "nothing"`, which is exactly 7. The other four
paper rows of the slice pass. No page is involved: the case reads the file. The second case of the three files, "every one of them is
still true", is green. `held/L03.json` came with `7594b0456` and is on neither `next` nor the base.

**The timeout.** `Test timed out in 5000ms`: 7.1 s in the loop, with other work beside it. Alone the whole file passes, 95 of 95.
