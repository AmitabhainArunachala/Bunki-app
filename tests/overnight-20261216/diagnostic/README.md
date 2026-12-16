# Final first-adoption, downgrade, standalone and saved walk probes

**Work in progress.** These checks were saved together for review against Bunki commit `b671d6e636eca1505cfa785bd84931b7ee1c1f17`. Frozen-build inputs required. Historical controls only. All three reviewers withheld delivery.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/106B/verify-106b-ui-adoption-v2.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106B/verify-106b-ui-adoption-v3.mjs.in` | Historical probe | `@BUNKI_301@`, `@BUNKI_TOOLS@` |
| `checks/106B/verify-106b-ui-adoption-v4.mjs.in` | Historical probe | `@BUNKI_301@`, `@BUNKI_TOOLS@` |
| `checks/106B/verify-106b-ui-adoption.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@` |
| `checks/106B/verify-downgrade-boundary-301-v2.mjs.in` | Historical probe | `@BUNKI_TOOLS@`, `@MAIN_SITE@` |
| `checks/106B/verify-downgrade-boundary-301-v3.mjs.in` | Historical probe | `@BUNKI_TOOLS@`, `@MAIN_AUDIT_SITE@` |
| `checks/106B/verify-downgrade-boundary-301.mjs.in` | Historical probe | `@BUNKI_TOOLS@`, `@MAIN_SITE@` |
| `checks/106B/verify-keyed-5stage-301-v1.mjs.in` | Historical probe | `@BUNKI_301@`, `@BUNKI_TOOLS@` |
| `checks/106B/verify-keyed-5stage-301-v2.mjs.in` | Historical probe | `@BUNKI_301@`, `@BUNKI_TOOLS@` |
| `checks/106B/verify-keyed-5stage-301-v3.mjs.in` | Historical probe | `@BUNKI_301@`, `@BUNKI_TOOLS@` |
| `checks/106BC/partial-and-20card-controls.test.mjs.in` | Historical probe | `@FROZEN_SITE_SUBDIR@`, `@QA_ROOT@` |
| `checks/302P2/rollback-claim-301.test.mjs.in` | Historical probe | `@QA_ROOT@`, `@REVIEW_SITE_SUBDIR@` |
| `checks/302P3/verify-n5-01-completion.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
| `review/301S/recovery-v1.mjs.in` | Historical probe | — |
| `review/301S/recovery-v2.mjs.in` | Historical probe | — |
| `review/301S/recovery-v3.mjs.in` | Historical probe | — |
| `review/301S/recovery-v4.mjs.in` | Historical probe | — |
| `review/301W/walk-v1.mjs.in` | Historical probe | — |
| `review/301W/walk-v2.mjs.in` | Historical probe | — |
| `review/301W/walk-v3.mjs.in` | Historical probe | — |
| `review/301W/walk-v4.mjs.in` | Historical probe | — |
