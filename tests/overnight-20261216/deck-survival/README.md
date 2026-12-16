# Synthetic withdrawn-card survival controls

**Work in progress.** These checks were saved together for review against Bunki commit `6bdc66b9b01cfdb094fefc2bfaff93cdc01f51f8`. Synthetic state only. This provides no content or distribution clearance.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
BUNKI_NIGHT_101_SRC="$PWD" node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/deck-survival/checks/101/kotoba-survival.test.mjs
```

| Source | Role | Path inputs |
|---|---|---|
| `checks/101/kotoba-survival.test.mjs` | Node test | — |
