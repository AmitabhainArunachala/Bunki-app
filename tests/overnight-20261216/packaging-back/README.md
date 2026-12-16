# Packaging and offline Back probes

**Work in progress.** These checks were saved together for review against Bunki commit `a89ee1d68e0e29cc8f89ac08845f7855cf31efa1`. Browser templates require a disposable built site and loopback host. Keep the first broken Back observation.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/001B/verify-packaging-and-back.mjs.in` | Historical probe | `@BUNKI_TOOLS@`, `@QA_ROOT@` |
| `checks/001B/verify-star7-lw-offline-back.mjs.in` | Historical probe | `@QA_ROOT@` |
| `review/001B/mount-software.mjs.in` | Historical probe | — |
| `review/001B/mount.mjs.in` | Historical probe | — |
