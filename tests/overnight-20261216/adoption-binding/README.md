# Independent installation binding and real wrapper control

**Work in progress.** These checks were saved together for review against Bunki commit `b26e9969bd8050094b0f6efa23981cfbe26a5366`. The Node control needs the pinned support sources and TypeScript. This proves no next-day or changed-zone behavior.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

The binding check uses a sibling `support` directory. Use `record-binding.mjs`, `record-controller.mjs`, `modules/host.mjs` and `modules/save-places.mjs` from the 001 sources. The compiled `modules/record-core.mjs` comes from the 001 site, with TypeScript 6.0.3 from the locked dependencies. The original seven SHA-256 values follow. Dependencies and built files stay separate.

```text
d5610fc79d21cc2659d5978d75f032b31e6ee6babf0aceba34eeec9c7bdbe49f  ./record-binding.mjs
4461c99bff5824d7bd0b0bd8c0af39ea3501241ca7d34ec596488df11f5e6228  ./record-controller.mjs
63f80beb7d583c129f9b842d8ef5266c8dd03496f93dcebcb4aeb266e16891cb  ./modules/record-core.mjs
da4243fd2ed203da5d7f5e02846aa24ee9d9ca8132e418258f4e4c35519ee26e  ./modules/host.mjs
a9bc5e038f04bd0ff028c684f0db65b3f3c2bec67564cda827879bf70b59dd02  ./modules/save-places.mjs
9332e97c30d3e53ed54910b89207ed657fb444066484df6e5b6965bf130865e9  ./node_modules/typescript/package.json
569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39  ./node_modules/typescript/lib/typescript.js
```

| Source | Role | Path inputs |
|---|---|---|
| `checks/106KR/empty-adoption-real-binding.test.mjs.in` | Additional setup | — |
| `review/106B/real-v2.mjs.in` | Historical probe | — |
