# Inflection, active token and skipped-index regressions

**Work in progress.** These checks were saved together for review against Bunki commit `36a13ab450eabe09c240850cb74bd188e1163481`. Runs on the helper repairs. The parity comparison uses the preceding 102 version.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/inflection/checks/102R2/102A2-inflection-abstention.test.mjs \
  tests/overnight-20261216/inflection/checks/102R2/102B3-skipped-indices.test.mjs \
  tests/overnight-20261216/inflection/neon/102A2/hostile-n2.test.mjs \
  tests/overnight-20261216/inflection/neon/102B3/hostile-n2.test.mjs \
  tests/overnight-20261216/inflection/review/102A2/surface-scan.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

The comparison template uses `H102` to locate the unmodified host checkout at `21d6901e3a8dadd2d8ce14f51ca45005cf82320d`.

| Source | Role | Path inputs |
|---|---|---|
| `checks/102R2/102A2-inflection-abstention.test.mjs` | Node test | — |
| `checks/102R2/102B3-skipped-indices.test.mjs` | Node test | — |
| `neon/102A2/hostile-n2.test.mjs` | Node test | — |
| `neon/102B3/hostile-n2.test.mjs` | Node test | — |
| `review/102A2/surface-scan.mjs` | Node test | — |
| `review/102B3/projection-parity.mjs.in` | Additional setup | — |
