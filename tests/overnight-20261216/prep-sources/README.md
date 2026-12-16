# Preparation-source permission controls

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. Requires isolated site content and the Q108 synthetic fixture. Preserve all revisions independently.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/205/test-prep-permitted-sources-v2.test.mjs.in` | Historical probe | `@BASE_SITE@`, `@PAIRED_CASES@` |
| `checks/205/test-prep-permitted-sources-v3.test.mjs.in` | Historical probe | `@BASE_SITE@`, `@PAIRED_CASES@` |
| `checks/205/test-prep-permitted-sources-v4.test.mjs.in` | Additional setup | `@BASE_SITE@`, `@PAIRED_CASES@` |
| `checks/205/test-prep-permitted-sources.test.mjs.in` | Historical probe | `@BASE_SITE@`, `@PAIRED_CASES@` |
