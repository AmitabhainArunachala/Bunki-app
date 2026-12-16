# Adoption failure and earlier bootstrap probes

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Requires a fresh synthetic site, isolated profiles and generated donor fixtures. No donor data included.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/106/browser-first-boot-and-downgrade.mjs.in` | Historical probe | `@QA_ROOT@` |
| `checks/106/partial-and-20card-controls.test.mjs.in` | Historical probe | `@QA_ROOT@` |
| `checks/106K/diagnose-adoption-refusal-v8.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@`, `@SYNTHETIC_DONOR@` |
| `checks/106K/diagnose-adoption-refusal-v9.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@`, `@SYNTHETIC_DONOR@` |
| `checks/106K/verify-keyed-backup-adoption-v2.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106K/verify-keyed-backup-adoption-v3.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106K/verify-keyed-backup-adoption-v4.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106K/verify-keyed-backup-adoption-v5.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106K/verify-keyed-backup-adoption-v6.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106K/verify-keyed-backup-adoption-v7.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106K/verify-keyed-backup-adoption.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `review/106KR/real-v1.mjs.in` | Historical probe | — |
