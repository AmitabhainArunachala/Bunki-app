# Validate the expected release and supplemental test roster

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Use the exact clean 001 source as the working directory, its matching built site and new private output directories. This checks the planned 195 plus 22 positions and rejects a duplicate or omission. It does not execute any gates.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `review/204/gate-map.mjs.in` | Historical probe | — |
