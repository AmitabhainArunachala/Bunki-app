# Door registry and focus checks

**Work in progress.** These checks were saved together for review against Bunki commit `a81a5177ba7d4ded5524b0d56e60b23e6e6267c8`. The registry check proves structure only. Focus and scroll need a real browser.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/doors/checks/002R/door-registry-only.test.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/002R/door-registry-only.test.mjs` | Node test | — |
| `review/002/browser-v1.mjs.in` | Historical probe | — |
| `review/002/browser-v2.mjs.in` | Historical probe | — |
| `review/002/browser-v3.mjs.in` | Historical probe | — |
| `review/002/browser-v4.mjs.in` | Historical probe | — |
| `review/002/browser-v5.mjs.in` | Historical probe | — |
