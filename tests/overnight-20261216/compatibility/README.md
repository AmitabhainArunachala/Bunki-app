# Older collections, rollback declaration and first-boot probes

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Requires version-specific sites and synthetic records. A refusal is adverse evidence even if the probe succeeds.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/202A/verify-25-older-sets-browser-v2.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
| `checks/202A/verify-25-older-sets-browser.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
| `checks/202B/rollback-claim.test.mjs.in` | Historical probe | `@QA_ROOT@` |
| `review/202B/boot.mjs.in` | Historical probe | — |
| `review/202B/combined.test.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_MAIN@`, `@QA_ROOT@` |
| `review/202B/ref.test.mjs.in` | Historical probe | `@BUNKI_MAIN@`, `@BUNKI_SPEAK@`, `@QA_ROOT@` |
