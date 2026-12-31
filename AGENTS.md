# Bunki / KAIRO development and releases

**Start here.** The newest plan and the papers that go with it are on the `next` branch. `main` is the public release and does
not carry them. Read in this order:

1. **The plan:** [`docs/master-plan/MASTER-PLAN.md`](docs/master-plan/MASTER-PLAN.md), part 1. One page: where the app is going,
   the twelve steps and where everything stands (version 2.1, 25 December 2026). The folder's
   [`README.md`](docs/master-plan/README.md) says what its other files hold, and [`CHANGES.md`](docs/master-plan/CHANGES.md)
   what changed and on whose word.
2. **Your task:** the step you were given and its ticket in [`docs/master-plan/tickets/`](docs/master-plan/tickets/README.md),
   then [`operations.md`](docs/master-plan/operations.md) for the lines and the one check.
3. **The look:** [`design/target/README.md`](design/target/README.md), and [`DESIGN-LAW.md`](DESIGN-LAW.md) before anything a
   learner sees changes.
4. **Kanji:** [`docs/KANJI_STUDY_SUBSYSTEM/README.md`](docs/KANJI_STUDY_SUBSYSTEM/README.md) is the starting point for any
   kanji work.

The October vision papers are no longer in this tree. The master plan was made out of the owner's plans of December 2026; for
what is built and in which order it is the newest paper here.

> **Look:** [`design/target/README.md`](design/target/README.md) is the visual target for every screen, set by the owner on 2026-12-22. Read it first; it outranks every older look in this repository. New designs and experiments are welcome above that floor, and borrowed art and texts must be Japanese.
>
> **Design Law:** Read [`DESIGN-LAW.md`](DESIGN-LAW.md) before changing any learner-facing UI, copy, layout, or visual surface.
> Never ship raw internal IDs/paths, legalistic disclaimers, redundant component lists, broken preview buttons, or generic SaaS boxes on live screens.
> Keep every interaction recursive, frontier-aware, tactile, and legible (primary kanji >= 28px, interactive secondary kanji >= 18px).

The phone product is `prototypes/corridor/`, deployed at
https://amitabhainarunachala.github.io/Bunki-app/. Older prototypes and provider
branches are implementation history, not separate production authorities.

**The plan:** [`docs/master-plan/README.md`](docs/master-plan/README.md) says where the app is going, in which order it is built
and how each step is proven. Read part 1, then the step you were given and its ticket. Work starts from `next` and goes back into
`next`; `main` is the owner's alone. Where a line below still says `main`, it is older; ticket 0.3-10 puts it right.

- **Before you write anything the learner sees or hears, read [`scripts/ci/app-parts.mjs`](scripts/ci/app-parts.mjs).** It names the one owner
  of every job, the exact way to call it, and a file where the app does it right. Call the owner. If it falls short, make the owner better,
  so that every screen gets better. The required check catches a new file on no line of that list, and most own strokes, sounds and colours.
  A second one of any other job only the reader of your change can catch, so readers look at that first.
- Start from current `next` on a task branch, and open your change against `next`. Preserve unrelated worktrees and edits.
- Read `docs/operator/VERSIONING_AND_RELEASES.md` before changing release behavior.
  `release.json` owns the product version; `Me → Settings` must identify the
  installed code, not a newer version fetched from the network.
- Every merge to `main` is a production release. Prepare an increasing version
  with `npm run release:prepare -- X.Y.Z`, complete its notes, and use a PR.
  Batch related work on one branch when a single release is appropriate.
- Run `npm run release:verify` and the relevant local checks. Full CI admission
  remains required before merging product changes. Never skip a gate, loosen an
  assertion to get green, reuse stale evidence, or claim a deployment from a build alone.
- Preserve learner ownership, card IDs, saved records and pinned FSRS behavior.
  A data-compatibility change needs a migration/recovery plan and meaningful
  upgrade tests. A major version number never authorizes deleting learner data.
- The existing Pages workflow is the sole phone publisher. Its successful release
  job records the exact tested package, original producer, release commit and live identity.
  Never move a published version tag, overwrite release assets, or create a second
  production deployment path. Apply corrective changes as a new version.
- Check source ancestry and actual file changes when integrating another AI
  provider's work. Branch names, dates and model names do not establish that work
  is integrated, tested or deployed.
- Report what was tested and distinguish automated browser evidence from a test
  on the user's physical phone. Do not claim owner-only repository protections
  are enabled unless the GitHub settings confirm them.

## Before you show the owner a build

Read "Before anyone sends the owner a build" in [docs/candidates/agent-handoff.md](docs/candidates/agent-handoff.md). In short:
no link goes to the owner until `scripts/prototype/preview-gate.mjs` has passed on that exact address, and every commit that changes
the app ends with a line `Whats-new: <row id>` or `Whats-new: none, <why nobody can see it>`.
