# Synthetic decision fixtures for planning and reading

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Synthetic examples only. The separate teacher assessment and answer key remain private.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/paired-cases/checks/108/intelligence-paired-fixtures.test.mjs
```

| Source | Role | Path inputs |
|---|---|---|
| `checks/108/intelligence-paired-fixtures.test.mjs` | Node test | — |
| `checks/108/paired-cases.json` | Synthetic fixture | — |
