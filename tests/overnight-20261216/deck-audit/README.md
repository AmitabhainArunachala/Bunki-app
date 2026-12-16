# Compare packaged deck membership and exercise synthetic withdrawal

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Use a separate 001 source and its pinned site for the two content scans. Run decoded before compressed-controls in an empty output directory. The browser probes require isolated main and Speak sites with synthetic cards. Chromium A to C are earlier revisions. The last probe also covers the byte-identical final copies. No content or distribution clearance.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `review/101/chromium-a.source.mjs.in` | Historical probe | — |
| `review/101/chromium-b.source.mjs.in` | Historical probe | — |
| `review/101/chromium-c.source.mjs.in` | Historical probe | — |
| `review/101/compressed-controls.mjs.in` | Historical probe | — |
| `review/101/decoded.mjs.in` | Historical probe | — |
| `review/101/kotoba-browser.mjs.in` | Historical probe | — |
