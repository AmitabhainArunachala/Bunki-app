# First-screen layout, contrast and asset observations

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Requires offline sites and synthetic profiles. No media, screenshots or original learner data included.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/107/verify-design-law-cross-viewport.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
| `checks/203A/verify-first-screen-and-art.mjs.in` | Historical probe | `@QA_ROOT@` |
