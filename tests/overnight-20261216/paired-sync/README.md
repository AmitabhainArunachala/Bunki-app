# Synthetic grade protocol and two-interface retry checks

**Work in progress.** These checks were saved together for review against Bunki commit `3b6e68014fbe205f04fdaf0ae7da5d69dc0c1d0f`. The protocol double and a local service cannot prove the physical two-device requirement.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/paired-sync/checks/105A/d35-bidirectional-protocol.test.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/105A/d35-bidirectional-protocol.test.mjs` | Node test | — |
| `checks/105AU/verify-both-mounted-uis-d35-strict-cuts.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@`, `@STUDY_SOURCE@` |
| `checks/105AU/verify-both-mounted-uis-d35.mjs.in` | Historical probe | `@BUNKI_001@`, `@BUNKI_TOOLS@`, `@STUDY_SOURCE@` |
| `checks/105AU/verify-two-real-uis-loopback.mjs.in` | Historical probe | `@BUNKI_TOOLS@`, `@STUDY_SOURCE@` |
