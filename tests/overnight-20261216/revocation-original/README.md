# Original projection export experiment

**Work in progress.** These checks were saved together for review against Bunki commit `f5683e59037dec10b688f4bf1e81daee69ead1fd`. Rejected G12 approach. Keep this control apart from the corrected projection.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/revocation-original/checks/102R/102B/tools/projection-revoked-evidence.test.mjs
```

| Source | Role | Path inputs |
|---|---|---|
| `checks/102R/102B/tools/projection-revoked-evidence.test.mjs` | Node test | — |
