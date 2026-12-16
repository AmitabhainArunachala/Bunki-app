# Reader break and Skip controls

**Work in progress.** These checks were saved together for review against Bunki commit `d86dbf230848640ce946d99e4d829539f473ece9`. Supplemental tests expose remaining defects. One additional comparison needs a separate 001 checkout.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/reader/checks/104AR/article-break-extended.test.mjs \
  tests/overnight-20261216/reader/checks/104AR/article-break-offer.test.mjs \
  tests/overnight-20261216/reader/review/104A/hostile-v1.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/104AR/article-break-extended.test.mjs` | Node test | — |
| `checks/104AR/article-break-offer.test.mjs` | Node test | — |
| `neon/104A/hostile-104a-v1.test.mjs.in` | Additional setup | `@BUNKI_001@` |
| `review/104A/hostile-v1.mjs` | Node test | — |
