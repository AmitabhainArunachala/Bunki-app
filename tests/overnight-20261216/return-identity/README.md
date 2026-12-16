# Return identity, contradictions and response matrix

**Work in progress.** These checks were saved together for review against Bunki commit `c591f5b482043ae7c43384983913fb40c54bdd68`. Original and superseded fixtures remain separate. Check the full return suite with 002 before integration.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/return-identity/checks/103A2R/attempt-return-contradictions.test.mjs \
  tests/overnight-20261216/return-identity/checks/103A3R/target-observed-before-credit.test.mjs \
  tests/overnight-20261216/return-identity/checks/103AR/attempt-return-preservation.test.mjs \
  tests/overnight-20261216/return-identity/neon/103A3/hostile-n2.test.mjs \
  tests/overnight-20261216/return-identity/review/103A/continuity-extra.mjs \
  tests/overnight-20261216/return-identity/review/103A/continuity.mjs \
  tests/overnight-20261216/return-identity/review/103A2/extra-n2.mjs \
  tests/overnight-20261216/return-identity/review/103A3/evidence-matrix.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/103A/attempt-return-preservation.test.mjs.in` | Historical probe | — |
| `checks/103A2R/attempt-return-contradictions.test.mjs` | Node test | — |
| `checks/103A3R/target-observed-before-credit.test.mjs` | Node test | — |
| `checks/103AR/attempt-return-preservation.test.mjs` | Node test | — |
| `neon/103A3/hostile-n2.test.mjs` | Node test | — |
| `review/103A/continuity-extra.mjs` | Node test | — |
| `review/103A/continuity.mjs` | Node test | — |
| `review/103A2/extra-n2.mjs` | Node test | — |
| `review/103A3/consumer-qualification-v1.mjs.in` | Historical probe | — |
| `review/103A3/consumer-qualification-v2.mjs.in` | Historical probe | — |
| `review/103A3/evidence-matrix.mjs` | Node test | — |
