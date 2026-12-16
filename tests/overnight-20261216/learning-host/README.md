# Host, story, selected bank, Undo and negative tests

**Work in progress.** These checks were saved together for review against Bunki commit `9bd20822013e326d39d8e491c50fbfeb5c171c29`. The last independent checks deliberately expose failures. Prior probe variants are historical.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/learning-host/checks/102H3/hostile-102h3-n2-v3.test.mjs \
  tests/overnight-20261216/learning-host/checks/102R/102/tools/learning-article-reading.test.mjs \
  tests/overnight-20261216/learning-host/checks/102R/102/tools/learning-suggestion-undo.test.mjs \
  tests/overnight-20261216/learning-host/checks/102R2/102-host-story-and-bank.test.mjs \
  tests/overnight-20261216/learning-host/review/102/context-n2.mjs \
  tests/overnight-20261216/learning-host/review/102/story-n2.mjs \
  tests/overnight-20261216/learning-host/review/102C2/ordinal-control.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/102H3/hostile-102h3-n2-v1.test.mjs.in` | Historical probe | — |
| `checks/102H3/hostile-102h3-n2-v2.test.mjs.in` | Historical probe | — |
| `checks/102H3/hostile-102h3-n2-v3.test.mjs` | Node test | — |
| `checks/102R/102/tools/learning-article-reading.test.mjs` | Node test | — |
| `checks/102R/102/tools/learning-suggestion-undo.test.mjs` | Node test | — |
| `checks/102R2/102-host-story-and-bank.test.mjs` | Node test | — |
| `review/102/context-n2.mjs` | Node test | — |
| `review/102/story-n2.mjs` | Node test | — |
| `review/102C2/ordinal-control.mjs` | Node test | — |
| `review/102H3/surfaces-v1.mjs.in` | Historical probe | — |
