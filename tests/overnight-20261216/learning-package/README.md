# Learning bundle, input manifest and cold cache probes

**Work in progress.** These checks were saved together for review against Bunki commit `d41f944c2b5a17b97f6145d7a5381c60771f6094`. Node coverage cannot establish cold install. Runtime comparisons require separate builds.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/learning-package/checks/102PR/learning-core-inputs-manifest.test.mjs \
  tests/overnight-20261216/learning-package/checks/102PR/learning-packaging-bridge.test.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

| Source | Role | Path inputs |
|---|---|---|
| `checks/102P/verify-102p-runtime-browser.mjs.in` | Historical probe | `@BUNKI_TOOLS@` |
| `checks/102PR/learning-core-inputs-manifest.test.mjs` | Node test | — |
| `checks/102PR/learning-packaging-bridge.test.mjs` | Node test | — |
| `review/102P/check-runtime-b.mjs.in` | Historical probe | — |
| `review/102P/check-runtime-c.mjs.in` | Historical probe | — |
| `review/102P/check-runtime-d.mjs.in` | Historical probe | — |
| `review/102P/check-runtime.mjs.in` | Historical probe | — |
| `review/102P/control-c.mjs.in` | Historical probe | — |
| `review/102P/control-d.mjs.in` | Historical probe | — |
| `review/102P/install-groups.mjs.in` | Historical probe | — |
| `review/102PR/verify-meta.mjs.in` | Historical probe | — |
