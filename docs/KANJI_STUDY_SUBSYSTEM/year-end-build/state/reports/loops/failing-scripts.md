# The local loop on failing-scripts

Branch `claude/kanji-failing-scripts`, base `origin/claude/kanji-scripts-run`. Run on 30 December 2026, Chromium only. The branch moved
while the loop ran and once more after it, so there are three parts:

| Head | Stands on `next` | What ran |
| --- | --- | --- |
| `58f46965410ce8adc65b8a47592bb2cc08d45fdf` | `bb937c78e` | the whole loop |
| `7a20c0a6eb96690179d3bd11457307b55ed8d23a` | `e28a34cac`, today's | the build, `tools/corridor-verifier-contracts.test.mjs`, the rungs, row T03 |
| `73169b131bf23d92b47deae2b45d6940c0058aeb` | `e28a34cac`, today's | the build, `tools/corridor-verifier-contracts.test.mjs`, the rungs |

**Result.** Green, all three parts. The whole loop has run on the first head only.

## The whole loop on `58f469654`, as it was printed

```
ok build (12 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (9 s)
ok lint (29 s)
ok format (43 s)
ok types (48 s)
ok unit-browser (38 s)
ok unit-plain (136 s)
ok contracts (379 s)
ok rungs (4 s)
ok walk (177 s)
```

`unit-plain`: 301 files, 6529 passed, 4 skipped, 9 todo. `unit-browser`: 3 files, 46 passed. `contracts`: one FAIL line, the known
`scripts/ci/battery.test.mjs:767`. No step `go`: the slice brings no new What's-new row.

## The short list on `7a20c0a6e`

- The build and the check of its artifact: ok.
- `tools/corridor-verifier-contracts.test.mjs`: 28 of 28 passed.
- `tools/kanji-rungs-1.test.mjs`, `-2` and `-3`: 7 of 7 passed.
- The row, asked of the scoreboard directly because T03 lies in the folder `held`:

```
true      T03   seven-failing-scripts-judged · all 7 scripts run in the required check with 117 cases; they pass, none skipped; the paper has 21 lines and covers every changed assertion (23.0 s)
```

## The short list on `73169b131`

- The build and the check of its artifact: ok.
- `tools/corridor-verifier-contracts.test.mjs`: 28 of 28 passed.
- `tools/kanji-rungs-1.test.mjs`, `-2` and `-3`: 7 of 7 passed.

## The red cases

None.
