# Initial occurrence and revocation companions

**Work in progress.** These checks were saved together for review against Bunki commit `e48ba808a87611cd1b3e93a238b2a1fd2b217591`. Isolated helpers only. The real-grade comparison needs an independent 001 source.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/projection/checks/102R/102A/tools/identity-occurrence-reading.test.mjs \
  tests/overnight-20261216/projection/checks/102R/102B-v2/tools/projection-revlog-revocation-v2.test.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/102C/verify-102c-runtime-browser.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
| `checks/102R/102A/tools/identity-occurrence-reading.test.mjs` | Node test | — |
| `checks/102R/102B-v2/tools/projection-revlog-revocation-v2.test.mjs` | Node test | — |
| `review/102B2/real-grade.mjs.in` | Historical probe | — |
