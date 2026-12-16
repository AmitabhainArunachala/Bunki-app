# Daily planning, firm cap and context checks

**Work in progress.** These checks were saved together for review against Bunki commit `49f29f497e7871e998ba166758ebdd9930b0976a`. Extra tests expose remaining planner defects. The extended suite uses the Q108 synthetic fixture.

Use Node 22 with the locked dependencies in a disposable checkout and synthetic data. This branch only adds checks and their guide. The table is relative to this folder.

Run the Node checks from the repository root.

```sh
node --test --test-reporter=tap --test-concurrency=1 tests/overnight-20261216/study-budget/checks/201AR/daily-plan-goal-budget.test.mjs \
  tests/overnight-20261216/study-budget/neon/201A/hostile-201a-v1.test.mjs \
  tests/overnight-20261216/study-budget/review/201A/hostile-v1.mjs
```

Files ending in `.in` are inert copies for investigation. They may contain earlier failing attempts or need an external site, fixture, dependency or browser harness. Use only isolated accounts, services and profiles. Named inputs replace machine-specific paths where present. The original assertions remain in place. A harness may have other dependencies.

The input for the extended case is Q108’s synthetic paired fixture.

| Source | Role | Path inputs |
|---|---|---|
| `checks/201AR/daily-plan-extended.test.mjs.in` | Additional setup | `@PAIRED_CASES@` |
| `checks/201AR/daily-plan-goal-budget.test.mjs` | Node test | — |
| `neon/201A/hostile-201a-v1.test.mjs` | Node test | — |
| `review/201A/hostile-v1.mjs` | Node test | — |
