# Silent audio graph and speech isolation checks

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Requires muted browser fixtures. Saved speech failed offline on 001.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/004S/silent-graph-preload.cjs.in` | Historical probe | — |
| `checks/004S/verify-structural-isolation.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
