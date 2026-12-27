# Bunki / KAIRO development and releases

> **Design:** Everything about how Bunki looks is in one folder, [`design/`](design/README.md): the target, the card studio, the brush library and the archive of older looks. New design work goes there, not in `docs/`.
>
> **Look:** [`design/target/README.md`](design/target/README.md) is the visual target for every screen, set by the owner on 2026-12-22. Read it first; it outranks every older look in this repository. New designs and experiments are welcome above that floor, and borrowed art and texts must be Japanese.
>
> **Word cards:** To make, judge or improve the page for one Japanese word, use the skill [`make-word-card`](.agents/skills/make-word-card/SKILL.md) (Claude Code `/make-word-card 夕立`, Codex `$make-word-card 夕立`). Artists, works, sources, techniques and lessons are in [`design/studio/`](design/studio/README.md): ask `node design/studio/studio.mjs`, don't read the folder. No large batch without the owner's word.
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

- Start from current `main` on a task branch. Preserve unrelated worktrees and edits.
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
