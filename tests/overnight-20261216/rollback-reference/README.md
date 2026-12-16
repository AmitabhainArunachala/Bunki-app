# Validate the 1.2.3 reference used to compare rollback behavior

**Work in progress.** These checks were saved together for review against Bunki commit `b671d6e636eca1505cfa785bd84931b7ee1c1f17`. Pass the pinned 1.2.3 site directory followed by the comparison directory. The script checks the reference manifest and payload, then prints file comparisons. It does not exercise a browser or establish downgrade safety.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `review/302/check-123.mjs.in` | Historical probe | — |
