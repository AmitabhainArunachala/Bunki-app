# Branch ledger, 19 December 2026

Every branch of this repository on 19 Dec 2026, checked against candidates B (`claude/srs-study-room-20261219` at `dd6487b`) and D (`codex/second-encounter-20261217` at `357e583`), and against `next` (`db76a5b`). C is B joined with D, so anything inside B or D is inside C.

"Not in B" counts commits by identity. A change that was later redone or reformatted under a new commit still counts, so a count is the most a branch can hold that no candidate has, not proof that it holds that much. "Joined with B" is the result of a trial merge into B on 19 Dec (no push).

No branch has been deleted. A branch can be tidied away once its section says its work is inside a candidate, or once it is archived on purpose.

| Section                                       | Branches |
| --------------------------------------------- | -------- |
| Holds work that is in no candidate as written | 198      |
| Wholly inside B (and so inside C)             | 24       |
| Wholly inside D (and so inside C)             | 1        |
| Wholly inside both B and D                    | 12       |
| Already in next (inside every candidate)      | 246      |
| Separate history                              | 2        |
| **All**                                       | **483**  |

## Holds work that is in no candidate as written (198)

| Last commit | Branch                                                | What it holds                                                           |
| ----------- | ----------------------------------------------------- | ----------------------------------------------------------------------- |
| 2026-12-19  | `claude/srs-room-review-fixes-20261219`               | 1 commits not in B, 278 not in D; joined with B: clean, changes 5 files |
| 2026-12-18  | `wip/mac-sync-20261218-learner-joined-uncommitted`    | 1 commits not in B, 259 not in D; joined with B: CONFLICT in 3 files    |
| 2026-12-18  | `wip/mac-sync-20261218-kyoto-source`                  | 129 commits not in B, 2 not in D; joined with B: CONFLICT in 33 files   |
| 2026-12-18  | `wip/mac-sync-20261218-guide-phrases`                 | 2 commits not in B, 262 not in D; joined with B: CONFLICT in 20 files   |
| 2026-12-17  | `z2-before-rebase-0031`                               | 8 commits not in B, 30 not in D; joined with B: CONFLICT in 5 files     |
| 2026-12-17  | `sprint/z3-kyoto-20261217`                            | 2 commits not in B, 35 not in D; joined with B: CONFLICT in 2 files     |
| 2026-12-17  | `sprint/z2-kanji-word-20261217`                       | 6 commits not in B, 57 not in D; joined with B: CONFLICT in 5 files     |
| 2026-12-17  | `sprint/writing-room-still-20261217`                  | 2 commits not in B, 76 not in D; joined with B: clean, adds nothing     |
| 2026-12-17  | `sprint/word-head-20261217`                           | 1 commits not in B, 93 not in D; joined with B: clean, adds nothing     |
| 2026-12-17  | `sprint/undo-wrap-20261217`                           | 2 commits not in B, 87 not in D; joined with B: CONFLICT in 1 files     |
| 2026-12-17  | `sprint/due-door-20261217`                            | 7 commits not in B, 99 not in D; joined with B: CONFLICT in 5 files     |
| 2026-12-17  | `sprint/claude-today-size-20261217`                   | 1 commits not in B, 65 not in D; joined with B: clean, adds nothing     |
| 2026-12-17  | `sprint/claude-roster-20261217`                       | 2 commits not in B, 92 not in D; joined with B: CONFLICT in 3 files     |
| 2026-12-17  | `sprint/claude-panels-20261217`                       | 3 commits not in B, 46 not in D; joined with B: CONFLICT in 2 files     |
| 2026-12-17  | `fix/john-1921`                                       | 1 commits not in B, 173 not in D; joined with B: CONFLICT in 55 files   |
| 2026-12-17  | `codex/whole-passage-20261216`                        | 8 commits not in B, 8 not in D; joined with B: CONFLICT in 15 files     |
| 2026-12-17  | `codex/rooms-20261216`                                | 6 commits not in B, 13 not in D; joined with B: CONFLICT in 1 files     |
| 2026-12-17  | `codex/room-pinned-20261217`                          | 1 commits not in B, 34 not in D; joined with B: CONFLICT in 7 files     |
| 2026-12-17  | `codex/room-nav-20261217`                             | 1 commits not in B, 55 not in D; joined with B: clean, adds nothing     |
| 2026-12-17  | `codex/room-links-20261216`                           | 7 commits not in B, 29 not in D; joined with B: CONFLICT in 6 files     |
| 2026-12-17  | `codex/room-grant-20261217`                           | 2 commits not in B, 74 not in D; joined with B: CONFLICT in 2 files     |
| 2026-12-17  | `codex/learner-repair-20261217`                       | 3 commits not in B, 169 not in D; joined with B: CONFLICT in 7 files    |
| 2026-12-17  | `codex/guards-study-20261217`                         | 3 commits not in B, 75 not in D; joined with B: CONFLICT in 2 files     |
| 2026-12-16  | `z2-before-rebase-2314`                               | 2 commits not in B, 6 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `sprint/z5-row119`                                    | 1 commits not in B, 34 not in D; joined with B: CONFLICT in 2 files     |
| 2026-12-16  | `sprint/z4a-today-20261217`                           | 2 commits not in B, 32 not in D; joined with B: CONFLICT in 5 files     |
| 2026-12-16  | `fable/restore-gold-strokes-20261216`                 | 1 commits not in B, 1 not in D; joined with B: clean, adds nothing      |
| 2026-12-16  | `codex/wip-next-study-budget-20261216`                | 2 commits not in B, 2 not in D; joined with B: clean, changes 2 files   |
| 2026-12-16  | `codex/bunki-wip-door-registry-20261216`              | 1 commits not in B, 1 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `codex/bunki-wip-checks-study-budget-20261216`        | 2 commits not in B, 2 not in D; joined with B: clean, changes 6 files   |
| 2026-12-16  | `codex/bunki-wip-checks-speech-isolation-20261216`    | 1 commits not in B, 1 not in D; joined with B: clean, changes 3 files   |
| 2026-12-16  | `codex/bunki-wip-checks-rollback-reference-20261216`  | 1 commits not in B, 1 not in D; joined with B: clean, changes 2 files   |
| 2026-12-16  | `codex/bunki-wip-checks-revocation-original-20261216` | 2 commits not in B, 2 not in D; joined with B: clean, changes 3 files   |
| 2026-12-16  | `codex/bunki-wip-checks-return-identity-20261216`     | 4 commits not in B, 4 not in D; joined with B: clean, changes 13 files  |
| 2026-12-16  | `codex/bunki-wip-checks-reader-20261216`              | 2 commits not in B, 2 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `codex/bunki-wip-checks-projection-20261216`          | 2 commits not in B, 2 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `codex/bunki-wip-checks-prep-sources-20261216`        | 1 commits not in B, 1 not in D; joined with B: clean, changes 5 files   |
| 2026-12-16  | `codex/bunki-wip-checks-paired-sync-20261216`         | 1 commits not in B, 1 not in D; joined with B: clean, changes 5 files   |
| 2026-12-16  | `codex/bunki-wip-checks-paired-continuity-20261216`   | 1 commits not in B, 1 not in D; joined with B: clean, changes 4 files   |
| 2026-12-16  | `codex/bunki-wip-checks-paired-cases-20261216`        | 1 commits not in B, 1 not in D; joined with B: clean, changes 3 files   |
| 2026-12-16  | `codex/bunki-wip-checks-packaging-back-20261216`      | 1 commits not in B, 1 not in D; joined with B: clean, changes 5 files   |
| 2026-12-16  | `codex/bunki-wip-checks-learning-package-20261216`    | 2 commits not in B, 2 not in D; joined with B: clean, changes 15 files  |
| 2026-12-16  | `codex/bunki-wip-checks-learning-host-20261216`       | 5 commits not in B, 5 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-wip-checks-inflection-20261216`          | 4 commits not in B, 4 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-wip-checks-gate-roster-20261216`         | 1 commits not in B, 1 not in D; joined with B: clean, changes 2 files   |
| 2026-12-16  | `codex/bunki-wip-checks-first-screen-20261216`        | 1 commits not in B, 1 not in D; joined with B: clean, changes 3 files   |
| 2026-12-16  | `codex/bunki-wip-checks-doors-20261216`               | 2 commits not in B, 2 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `codex/bunki-wip-checks-diagnostic-20261216`          | 1 commits not in B, 1 not in D; joined with B: clean, changes 22 files  |
| 2026-12-16  | `codex/bunki-wip-checks-deck-survival-20261216`       | 1 commits not in B, 1 not in D; joined with B: clean, changes 2 files   |
| 2026-12-16  | `codex/bunki-wip-checks-deck-audit-20261216`          | 1 commits not in B, 1 not in D; joined with B: clean, changes 7 files   |
| 2026-12-16  | `codex/bunki-wip-checks-compatibility-20261216`       | 1 commits not in B, 1 not in D; joined with B: clean, changes 7 files   |
| 2026-12-16  | `codex/bunki-wip-checks-adoption-binding-20261216`    | 1 commits not in B, 1 not in D; joined with B: clean, changes 3 files   |
| 2026-12-16  | `codex/bunki-wip-checks-adoption-before-20261216`     | 1 commits not in B, 1 not in D; joined with B: clean, changes 13 files  |
| 2026-12-16  | `codex/bunki-wip-201a-planner-20261216`               | 1 commits not in B, 1 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-wip-106b-import-neon-20261216`           | 1 commits not in B, 1 not in D; joined with B: clean, adds nothing      |
| 2026-12-16  | `codex/bunki-wip-104a-reader-20261216`                | 1 commits not in B, 1 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `codex/bunki-wip-103a3-continuity-20261216`           | 3 commits not in B, 3 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-wip-102p-learning-bundle-20261216`       | 1 commits not in B, 1 not in D; joined with B: clean, changes 3 files   |
| 2026-12-16  | `codex/bunki-wip-102b3-indices-20261216`              | 3 commits not in B, 3 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-wip-102b2-projection-20261216`           | 1 commits not in B, 1 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-wip-102a2-inflection-20261216`           | 3 commits not in B, 3 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-wip-102a-occurrence-20261216`            | 1 commits not in B, 1 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-rejected-103a2-identity-20261216`        | 2 commits not in B, 2 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-rejected-103a-return-20261216`           | 1 commits not in B, 1 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-rejected-102b-revocation-20261216`       | 1 commits not in B, 1 not in D; joined with B: clean, changes 1 files   |
| 2026-12-16  | `codex/bunki-rejected-102-host-20261216`              | 2 commits not in B, 2 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-partial-102h2-timeout-20261216`          | 4 commits not in B, 4 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-hold-102h3-host-neon-20261216`           | 4 commits not in B, 4 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-hold-102h3-host-20261216`                | 4 commits not in B, 4 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-hold-102c2-context-neon-20261216`        | 3 commits not in B, 3 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-hold-102c2-context-20261216`             | 3 commits not in B, 3 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-16  | `codex/bunki-hold-102c-helpers-neon-20261216`         | 1 commits not in B, 1 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-16  | `codex/bunki-hold-102c-helpers-20261216`              | 1 commits not in B, 1 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-15  | `codex/bunki-wip-shelf-reader-20261216`               | 6 commits not in B, 6 not in D; joined with B: CONFLICT in 1 files      |
| 2026-12-15  | `codex/bunki-wip-first-import-20261216`               | 2 commits not in B, 2 not in D; joined with B: CONFLICT in 2 files      |
| 2026-12-15  | `codex/bunki-cleanup-audit-20261216`                  | 2 commits not in B, 2 not in D; joined with B: clean, changes 2 files   |
| 2026-12-15  | `claude/trusting-johnson-rxx0n3`                      | 2 commits not in B, 2 not in D; joined with B: clean, changes 2 files   |
| 2026-12-13  | `wave/c-20261213`                                     | 22 commits not in B, 22 not in D; joined with B: CONFLICT in 3 files    |
| 2026-12-13  | `fix/ci-attempt-integrity`                            | 1 commits not in B, 1 not in D; joined with B: clean, changes 14 files  |
| 2026-11-25  | `improve/study-continuity`                            | 22 commits not in B, 22 not in D                                        |
| 2026-11-22  | `sweep/lean-tip5-20261122`                            | 1 commits not in B, 1 not in D                                          |
| 2026-11-22  | `sweep/lean-tip4-20261122`                            | 1 commits not in B, 1 not in D                                          |
| 2026-11-22  | `sweep/lean-tip3-20261122`                            | 1 commits not in B, 1 not in D                                          |
| 2026-11-22  | `sweep/lean-tip2-20261122`                            | 1 commits not in B, 1 not in D                                          |
| 2026-11-22  | `sweep/lean-tip-20261122`                             | 1 commits not in B, 1 not in D                                          |
| 2026-11-22  | `design/layer-safety-20261122`                        | 2 commits not in B, 2 not in D                                          |
| 2026-11-13  | `sky/stars-20261113`                                  | 1 commits not in B, 1 not in D                                          |
| 2026-11-12  | `design/layer-safety-20261112`                        | 1 commits not in B, 1 not in D                                          |
| 2026-11-11  | `integrate/fold-depth-20261110`                       | 1 commits not in B, 1 not in D                                          |
| 2026-11-10  | `weave/speed-pass-20261110`                           | 3 commits not in B, 3 not in D                                          |
| 2026-11-10  | `proto/orbit-20261110`                                | 1 commits not in B, 1 not in D                                          |
| 2026-11-10  | `integrate/recent-clean-20261110`                     | 3 commits not in B, 3 not in D                                          |
| 2026-11-08  | `claude/stack-ci-20261108`                            | 1 commits not in B, 1 not in D                                          |
| 2026-11-08  | `claude/candidate-preseam-fixes-20261108`             | 6 commits not in B, 6 not in D                                          |
| 2026-11-08  | `claude/candidate-preseam-20261108`                   | 2 commits not in B, 2 not in D                                          |
| 2026-11-07  | `kimi/l2b0-20261107`                                  | 1 commits not in B, 1 not in D                                          |
| 2026-11-07  | `claude/l3b-wave-20261107`                            | 6 commits not in B, 6 not in D                                          |
| 2026-11-06  | `claude/g3-seams-20261106`                            | 2 commits not in B, 2 not in D                                          |
| 2026-11-03  | `codex/bunki-vision-20261103`                         | 1 commits not in B, 1 not in D                                          |
| 2026-10-27  | `codex/worldcraft-20261027`                           | 8 commits not in B, 8 not in D                                          |
| 2026-10-27  | `claude/w4-saved-context-diag-20261027`               | 2 commits not in B, 2 not in D                                          |
| 2026-10-27  | `claude/w4-probes-20261027`                           | 7 commits not in B, 7 not in D                                          |
| 2026-10-27  | `claude/w4-event-delivery-diag-20261027`              | 8 commits not in B, 8 not in D                                          |
| 2026-10-27  | `claude/lifecycle-u1-20261027`                        | 7 commits not in B, 7 not in D                                          |
| 2026-10-27  | `claude/lifecycle-shrink-20261027`                    | 4 commits not in B, 4 not in D                                          |
| 2026-10-25  | `claude/srs-conformance-hardening-20261025`           | 1 commits not in B, 1 not in D                                          |
| 2026-10-21  | `codex/fullr1-integration-20261021`                   | 1 commits not in B, 1 not in D                                          |
| 2026-10-21  | `claude/m4-quest-20261021-prerebase`                  | 18 commits not in B, 18 not in D                                        |
| 2026-10-20  | `claude/ladder-anchor-20261020`                       | 1 commits not in B, 1 not in D                                          |
| 2026-10-14  | `codex/backend-performance-20261014`                  | 4 commits not in B, 4 not in D                                          |
| 2026-10-12  | `claude/ship-r5-20261012`                             | 2 commits not in B, 2 not in D                                          |
| 2026-10-08  | `claude/hakushi-20261008`                             | 2 commits not in B, 2 not in D                                          |
| 2026-10-07  | `codex/ci-revolution-20261007-local-20261107`         | 10 commits not in B, 10 not in D                                        |
| 2026-10-07  | `codex/ci-negative-20261007-local-20261107`           | 4 commits not in B, 4 not in D                                          |
| 2026-10-07  | `codex/ci-negative-20261007`                          | 3 commits not in B, 3 not in D                                          |
| 2026-10-07  | `codex/ci-flake-20261007-local-20261107`              | 9 commits not in B, 9 not in D                                          |
| 2026-10-07  | `codex/ci-flake-20261007`                             | 7 commits not in B, 7 not in D                                          |
| 2026-10-07  | `codex/ci-docs-20261007`                              | 1 commits not in B, 1 not in D                                          |
| 2026-10-07  | `codex/ci-cancel-20261007-local-20261107`             | 2 commits not in B, 2 not in D                                          |
| 2026-10-07  | `codex/ci-cancel-20261007`                            | 1 commits not in B, 1 not in D                                          |
| 2026-10-07  | `claude/n2n1-remote-e`                                | 4 commits not in B, 4 not in D                                          |
| 2026-10-07  | `claude/n2n1-remote-d`                                | 4 commits not in B, 4 not in D                                          |
| 2026-10-07  | `claude/n2n1-remote-c`                                | 5 commits not in B, 5 not in D                                          |
| 2026-10-07  | `claude/n2n1-remote-b`                                | 4 commits not in B, 4 not in D                                          |
| 2026-10-07  | `claude/n2n1-remote-a`                                | 3 commits not in B, 3 not in D                                          |
| 2026-10-06  | `claude/japanese-vocabulary-dbm2xr`                   | 557 commits not in B, 557 not in D                                      |
| 2026-10-04  | `review/srs-standard-2026-10-04`                      | 4 commits not in B, 4 not in D                                          |
| 2026-10-04  | `feat/private-collections-2026-10-04`                 | 2 commits not in B, 2 not in D                                          |
| 2026-10-04  | `feat/personal-srs-depth-2026-10-04`                  | 6 commits not in B, 6 not in D                                          |
| 2026-10-03  | `claude/kotoba-study-20261003`                        | 2 commits not in B, 2 not in D                                          |
| 2026-10-02  | `claude/preview-20261002`                             | 3 commits not in B, 3 not in D                                          |
| 2026-09-22  | `codex/kairo-a1-verified-grade-20260809`              | 4 commits not in B, 4 not in D                                          |
| 2026-09-14  | `feat/skip-lookup-wheel`                              | 2 commits not in B, 2 not in D                                          |
| 2026-09-14  | `feat/reference-libraries`                            | 8 commits not in B, 8 not in D                                          |
| 2026-09-14  | `feat/experience-final-signoff`                       | 3 commits not in B, 3 not in D                                          |
| 2026-09-01  | `claude/app-stability-progress-h90wui`                | 7 commits not in B, 7 not in D                                          |
| 2026-08-28  | `claude/live-tweaks-20260827`                         | 31 commits not in B, 31 not in D                                        |
| 2026-08-18  | `claude/renkan-round-b-2026-08-18`                    | 19 commits not in B, 19 not in D                                        |
| 2026-08-17  | `claude/kairo-next-integration-handoff-2026-08-17`    | 1 commits not in B, 1 not in D                                          |
| 2026-08-15  | `sites/v5-import`                                     | 1 commits not in B, 1 not in D                                          |
| 2026-08-15  | `agent/reading-r5-learning-loop-20260815`             | 2 commits not in B, 2 not in D                                          |
| 2026-08-15  | `agent/reading-r1-domain-20260815-r4`                 | 1 commits not in B, 1 not in D                                          |
| 2026-08-15  | `agent/reading-r1-domain-20260815-r3`                 | 1 commits not in B, 1 not in D                                          |
| 2026-08-15  | `agent/reading-r1-domain-20260815-r2`                 | 2 commits not in B, 2 not in D                                          |
| 2026-08-15  | `agent/reading-r0-evidence-20260815-r4`               | 4 commits not in B, 4 not in D                                          |
| 2026-08-15  | `agent/reading-r0-evidence-20260815-r3`               | 2 commits not in B, 2 not in D                                          |
| 2026-08-15  | `agent/reading-r0-evidence-20260815-r2`               | 1 commits not in B, 1 not in D                                          |
| 2026-08-15  | `agent/reading-r0-evidence-20260815`                  | 1 commits not in B, 1 not in D                                          |
| 2026-08-15  | `agent/reading-campaign-controller-2026-08-15`        | 3 commits not in B, 3 not in D                                          |
| 2026-08-12  | `codex/native-readings-raw-20260812`                  | 1 commits not in B, 1 not in D                                          |
| 2026-08-12  | `codex/native-readings-20260812`                      | 1 commits not in B, 1 not in D                                          |
| 2026-08-12  | `codex/fsrs-optimizer-20260812`                       | 1 commits not in B, 1 not in D                                          |
| 2026-08-12  | `codex/dict-sense-tags-20260812`                      | 1 commits not in B, 1 not in D                                          |
| 2026-08-11  | `agent/kairo-one-prototype-2026-08-10`                | 4 commits not in B, 4 not in D                                          |
| 2026-08-09  | `codex/kairo-full-build-20260808`                     | 6 commits not in B, 6 not in D                                          |
| 2026-08-09  | `codex/kairo-drift-a11y-20260809`                     | 4 commits not in B, 4 not in D                                          |
| 2026-08-09  | `codex/kairo-a2-monthly-wip-20260809`                 | 3 commits not in B, 3 not in D                                          |
| 2026-08-09  | `codex/kairo-a1-source-20260809`                      | 1 commits not in B, 1 not in D                                          |
| 2026-08-09  | `codex/kairo-a1-hardening-20260809`                   | 1 commits not in B, 1 not in D                                          |
| 2026-08-09  | `codex/kairo-a1-golden-ui-20260809`                   | 2 commits not in B, 2 not in D                                          |
| 2026-08-09  | `codex/kairo-a1-domain-20260809`                      | 2 commits not in B, 2 not in D                                          |
| 2026-08-09  | `codex/kairo-a05-accessibility-20260808`              | 6 commits not in B, 6 not in D                                          |
| 2026-08-09  | `codex/kairo-a0-verifier-20260808`                    | 2 commits not in B, 2 not in D                                          |
| 2026-08-07  | `claude/corridor-live-verify`                         | 6 commits not in B, 6 not in D                                          |
| 2026-08-06  | `codex/drift-v10-red-team-20260805`                   | 2 commits not in B, 2 not in D                                          |
| 2026-08-06  | `claude/semantic-tier-expand`                         | 4 commits not in B, 4 not in D                                          |
| 2026-08-06  | `claude/pages-one-app`                                | 1 commits not in B, 1 not in D                                          |
| 2026-08-06  | `claude/pages-deploy-fused-app`                       | 1 commits not in B, 1 not in D                                          |
| 2026-08-06  | `claude/one-app-convergence`                          | 2 commits not in B, 2 not in D                                          |
| 2026-08-06  | `claude/kanji-data-rebuild`                           | 2 commits not in B, 2 not in D                                          |
| 2026-08-06  | `claude/drift-reveal-radicals`                        | 1 commits not in B, 1 not in D                                          |
| 2026-08-06  | `claude/drift-fusion-appwide`                         | 2 commits not in B, 2 not in D                                          |
| 2026-08-06  | `claude/drift-coherence-v11`                          | 2 commits not in B, 2 not in D                                          |
| 2026-08-05  | `claude/v12-p1-fixes-local`                           | 3 commits not in B, 3 not in D                                          |
| 2026-08-05  | `claude/drift-red-team-charter`                       | 1 commits not in B, 1 not in D                                          |
| 2026-08-05  | `claude/drift-design-language-v10`                    | 1 commits not in B, 1 not in D                                          |
| 2026-07-30  | `agent/bunki-sites-v11-interaction-handoff`           | 2 commits not in B, 2 not in D                                          |
| 2026-07-29  | `agent/bunki-pillars-dict-srs`                        | 114 commits not in B, 114 not in D                                      |
| 2026-07-29  | `agent/bunki-lived-in`                                | 115 commits not in B, 115 not in D                                      |
| 2026-07-28  | `agent/bunki-real-dictionary-v3`                      | 13 commits not in B, 13 not in D                                        |
| 2026-07-28  | `agent/bunki-real-dictionary`                         | 19 commits not in B, 19 not in D                                        |
| 2026-07-28  | `agent/bunki-e-word`                                  | 40 commits not in B, 40 not in D                                        |
| 2026-07-28  | `agent/bunki-e-weave`                                 | 109 commits not in B, 109 not in D                                      |
| 2026-07-28  | `agent/bunki-e-reading`                               | 41 commits not in B, 41 not in D                                        |
| 2026-07-28  | `agent/bunki-e-projections`                           | 6 commits not in B, 6 not in D                                          |
| 2026-07-28  | `agent/bunki-e-map`                                   | 64 commits not in B, 64 not in D                                        |
| 2026-07-28  | `agent/bunki-e-journey`                               | 45 commits not in B, 45 not in D                                        |
| 2026-07-28  | `agent/bunki-e-integration`                           | 103 commits not in B, 103 not in D                                      |
| 2026-07-28  | `agent/bunki-e-guide`                                 | 45 commits not in B, 45 not in D                                        |
| 2026-07-28  | `agent/bunki-e-ground`                                | 19 commits not in B, 19 not in D                                        |
| 2026-07-28  | `agent/bunki-e-era`                                   | 20 commits not in B, 20 not in D                                        |
| 2026-07-28  | `agent/bunki-e-dive`                                  | 68 commits not in B, 68 not in D                                        |
| 2026-07-28  | `agent/bunki-e-design`                                | 5 commits not in B, 5 not in D                                          |
| 2026-07-28  | `agent/bunki-codex-packet-and-dictionary`             | 1 commits not in B, 1 not in D                                          |
| 2026-07-28  | `agent/bunki-codex-handoff`                           | 1 commits not in B, 1 not in D                                          |
| 2026-07-28  | `agent/bunki-campaign-e`                              | 2 commits not in B, 2 not in D                                          |
| 2026-07-27  | `agent/bunki-phase0-wp05-v5`                          | 1 commits not in B, 1 not in D                                          |
| 2026-07-27  | `agent/bunki-convergence-handoff-2026-07-27`          | 1 commits not in B, 1 not in D                                          |

## Wholly inside B (and so inside C) (24)

| Last commit | Branch                                   | What it holds              |
| ----------- | ---------------------------------------- | -------------------------- |
| 2026-12-19  | `claude/srs-study-room-20261219`         | wholly inside B (and so C) |
| 2026-12-18  | `codex/learner-joined-20261217`          | wholly inside B (and so C) |
| 2026-12-17  | `voice/start-and-gaps-20261217`          | wholly inside B (and so C) |
| 2026-12-17  | `sprint/iu-reading-20261217`             | wholly inside B (and so C) |
| 2026-12-17  | `sprint/20261217-trunk`                  | wholly inside B (and so C) |
| 2026-12-17  | `sprint/20261217-cand-b`                 | wholly inside B (and so C) |
| 2026-12-17  | `neon/q10-cloze-and-blockers-20261217`   | wholly inside B (and so C) |
| 2026-12-17  | `neon/practice-opaque-followup-20261217` | wholly inside B (and so C) |
| 2026-12-17  | `neon/practice-opaque-20261217`          | wholly inside B (and so C) |
| 2026-12-17  | `neon/practice-done-20261217`            | wholly inside B (and so C) |
| 2026-12-17  | `neon/day-polish-20261217`               | wholly inside B (and so C) |
| 2026-12-17  | `neon/day-20261217`                      | wholly inside B (and so C) |
| 2026-12-17  | `neon/backdrop-doors-20261217`           | wholly inside B (and so C) |
| 2026-12-17  | `integrate/day-20261217`                 | wholly inside B (and so C) |
| 2026-12-17  | `integrate/all-20261217`                 | wholly inside B (and so C) |
| 2026-12-16  | `sprint/z6-sw-offline`                   | wholly inside B (and so C) |
| 2026-12-16  | `sprint/z5-data-sync`                    | wholly inside B (and so C) |
| 2026-12-16  | `sprint/z4c-living-world`                | wholly inside B (and so C) |
| 2026-12-16  | `sprint/z3-kyoto-pkg`                    | wholly inside B (and so C) |
| 2026-12-16  | `sprint/q07-study-20261217`              | wholly inside B (and so C) |
| 2026-12-16  | `neon/unified-converged-20261216`        | wholly inside B (and so C) |
| 2026-12-16  | `neon-converged-20261216`                | wholly inside B (and so C) |
| 2026-12-16  | `claude-z3-kyoto-55aba5743`              | wholly inside B (and so C) |
| 2026-12-16  | `claude-z3-kyoto-5377dbc30`              | wholly inside B (and so C) |

## Wholly inside D (and so inside C) (1)

| Last commit | Branch                            | What it holds              |
| ----------- | --------------------------------- | -------------------------- |
| 2026-12-18  | `codex/second-encounter-20261217` | wholly inside D (and so C) |

## Wholly inside both B and D (12)

| Last commit | Branch                                         | What it holds              |
| ----------- | ---------------------------------------------- | -------------------------- |
| 2026-12-16  | `fable/gold-strokes-on-speaker-20261216`       | wholly inside both B and D |
| 2026-12-16  | `codex/study-integration-20261216`             | wholly inside both B and D |
| 2026-12-16  | `codex/speaker-preview-20261216`               | wholly inside both B and D |
| 2026-12-16  | `codex/next-preview-20261216`                  | wholly inside both B and D |
| 2026-12-16  | `codex/bunki-wip-106b-import-binding-20261216` | wholly inside both B and D |
| 2026-12-16  | `codex/bunki-hold-study-base-20261216`         | wholly inside both B and D |
| 2026-12-16  | `codex/bunki-hold-301-diagnostic-20261216`     | wholly inside both B and D |
| 2026-12-15  | `draft/clean-20261215`                         | wholly inside both B and D |
| 2026-12-15  | `codex/clean-speak-20261215`                   | wholly inside both B and D |
| 2026-12-15  | `codex/bunki-speak-voice-20261216`             | wholly inside both B and D |
| 2026-12-15  | `codex/bunki-dependency-trim-20261216`         | wholly inside both B and D |
| 2026-12-15  | `codex/bunki-asset-exclusions-20261216`        | wholly inside both B and D |

## Already in next (inside every candidate) (246)

| Last commit | Branch                                              | What it holds                          |
| ----------- | --------------------------------------------------- | -------------------------------------- |
| 2026-12-13  | `wave/c1-20261213`                                  | already in next, so in every candidate |
| 2026-12-13  | `wave/b-20261213`                                   | already in next, so in every candidate |
| 2026-12-13  | `pr/living-world-flagship-card`                     | already in next, so in every candidate |
| 2026-12-13  | `pr/9-persistence-migration`                        | already in next, so in every candidate |
| 2026-12-13  | `pr/9-decode-reuse`                                 | already in next, so in every candidate |
| 2026-12-13  | `next`                                              | already in next, so in every candidate |
| 2026-12-13  | `integrate/bunki-v2-consolidation`                  | already in next, so in every candidate |
| 2026-12-13  | `fix/written-section-check`                         | already in next, so in every candidate |
| 2026-12-13  | `fix/verify-journey-tray`                           | already in next, so in every candidate |
| 2026-12-13  | `fix/shared-study-voice-foreground`                 | already in next, so in every candidate |
| 2026-12-13  | `fix/living-world-add-copy`                         | already in next, so in every candidate |
| 2026-12-13  | `fix/licence-pools-time-limits`                     | already in next, so in every candidate |
| 2026-12-02  | `integrate/shared-study-35a9bac-20261202`           | already in next, so in every candidate |
| 2026-11-25  | `improve/whole-learner-journey`                     | already in next, so in every candidate |
| 2026-11-25  | `improve/integrated-study-continuity`               | already in next, so in every candidate |
| 2026-11-25  | `fix/rc3-reviewed-dependencies`                     | already in next, so in every candidate |
| 2026-11-23  | `integrate/unified-next-20261123`                   | already in next, so in every candidate |
| 2026-11-23  | `integrate/engine-embed-voice-20261123`             | already in next, so in every candidate |
| 2026-11-22  | `lean/whole-app-20261122`                           | already in next, so in every candidate |
| 2026-11-22  | `engine/one-3-connect-20261122`                     | already in next, so in every candidate |
| 2026-11-21  | `engine/one-3-paired-host-20261121`                 | already in next, so in every candidate |
| 2026-11-20  | `integrate/rc2-final-20261120`                      | already in next, so in every candidate |
| 2026-11-20  | `engine/one-2-released-copy-20261120`               | already in next, so in every candidate |
| 2026-11-15  | `voice/vocabulary-followup-20261115`                | already in next, so in every candidate |
| 2026-11-15  | `integrate/everything-on-20261110`                  | already in next, so in every candidate |
| 2026-11-14  | `voice/one-vocabulary-20261113`                     | already in next, so in every candidate |
| 2026-11-14  | `theme/look-before-first-paint-20261114`            | already in next, so in every candidate |
| 2026-11-13  | `voice/ear-place-with-bar-20261113`                 | already in next, so in every candidate |
| 2026-11-13  | `voice/ear-place-tests-20261113`                    | already in next, so in every candidate |
| 2026-11-13  | `sweep/whole-app-20261113`                          | already in next, so in every candidate |
| 2026-11-13  | `ci/next-core-timeout-35`                           | already in next, so in every candidate |
| 2026-11-12  | `voice/speech-lane-merged-20261112`                 | already in next, so in every candidate |
| 2026-11-12  | `sky/v3-20261111`                                   | already in next, so in every candidate |
| 2026-11-12  | `print/fold-20261112`                               | already in next, so in every candidate |
| 2026-11-11  | `voice/john-answers-20261110`                       | already in next, so in every candidate |
| 2026-11-11  | `sky/first-screen-20261111`                         | already in next, so in every candidate |
| 2026-11-11  | `fix/test-run-folders-20261111`                     | already in next, so in every candidate |
| 2026-11-11  | `fix/first-screen-lines-edge-20261111`              | already in next, so in every candidate |
| 2026-11-11  | `fix/drift-register-20261111`                       | already in next, so in every candidate |
| 2026-11-11  | `build/save-asks-first-20261111`                    | already in next, so in every candidate |
| 2026-11-10  | `weave/small-ports-20261110`                        | already in next, so in every candidate |
| 2026-11-10  | `voice/server-voice-20261110`                       | already in next, so in every candidate |
| 2026-11-10  | `tune/today-word-kodansha-20261110`                 | already in next, so in every candidate |
| 2026-11-10  | `tight/rooms-20261110`                              | already in next, so in every candidate |
| 2026-11-10  | `tight/reader-head-20261110`                        | already in next, so in every candidate |
| 2026-11-10  | `tight/ito-depth-20261110`                          | already in next, so in every candidate |
| 2026-11-10  | `tight/frame-20261110`                              | already in next, so in every candidate |
| 2026-11-10  | `tight/entry-20261110`                              | already in next, so in every candidate |
| 2026-11-10  | `tight/controls-20261110`                           | already in next, so in every candidate |
| 2026-11-10  | `proto/worldcraft-20261110`                         | already in next, so in every candidate |
| 2026-11-10  | `proto/passage-20261110`                            | already in next, so in every candidate |
| 2026-11-10  | `proto/library110-20261110`                         | already in next, so in every candidate |
| 2026-11-10  | `integrate/candidate-20261110`                      | already in next, so in every candidate |
| 2026-11-10  | `frame/gate-everywhere-20261110`                    | already in next, so in every candidate |
| 2026-11-10  | `fix/owed-3-20261110`                               | already in next, so in every candidate |
| 2026-11-10  | `fix/owed-20261110`                                 | already in next, so in every candidate |
| 2026-11-10  | `fix/owed-2-20261110`                               | already in next, so in every candidate |
| 2026-11-09  | `main`                                              | already in next, so in every candidate |
| 2026-11-09  | `codex/shared-study-host-20261108`                  | already in next, so in every candidate |
| 2026-11-09  | `claude/focus-room-everywhere-20261014`             | already in next, so in every candidate |
| 2026-11-08  | `codex/kanji-integration-20261108`                  | already in next, so in every candidate |
| 2026-11-08  | `codex/finish-20261108`                             | already in next, so in every candidate |
| 2026-11-08  | `claude/rajomon-port-20261108`                      | already in next, so in every candidate |
| 2026-11-08  | `claude/ci-ubuntu24-20261108`                       | already in next, so in every candidate |
| 2026-11-06  | `codex/g2-test-only-20261105`                       | already in next, so in every candidate |
| 2026-11-06  | `claude/stack-20261106`                             | already in next, so in every candidate |
| 2026-11-05  | `codex/m5-g2-20261106`                              | already in next, so in every candidate |
| 2026-10-28  | `codex/review-exits-20261028`                       | already in next, so in every candidate |
| 2026-10-27  | `codex/recovery-20261026`                           | already in next, so in every candidate |
| 2026-10-25  | `codex/r2-integration-20261021`                     | already in next, so in every candidate |
| 2026-10-25  | `codex/full5-packet-20261025`                       | already in next, so in every candidate |
| 2026-10-25  | `codex/full4-packet-20261025`                       | already in next, so in every candidate |
| 2026-10-22  | `codex/reading-truth-fix-20261022`                  | already in next, so in every candidate |
| 2026-10-21  | `codex/m2-family-20261021`                          | already in next, so in every candidate |
| 2026-10-21  | `codex/kanji-next-20261020`                         | already in next, so in every candidate |
| 2026-10-21  | `claude/srs-r8-callers-20261021`                    | already in next, so in every candidate |
| 2026-10-21  | `claude/srs-hooks-20261021`                         | already in next, so in every candidate |
| 2026-10-21  | `claude/m4-quest-20261021`                          | already in next, so in every candidate |
| 2026-10-21  | `claude/journey-r21-20261021`                       | already in next, so in every candidate |
| 2026-10-21  | `claude/fullr1-sense-registry-20261021`             | already in next, so in every candidate |
| 2026-10-21  | `claude/fullr1-readerpos-20261021`                  | already in next, so in every candidate |
| 2026-10-21  | `claude/fullr1-reader-readings-20261021`            | already in next, so in every candidate |
| 2026-10-20  | `kimi/lintfix-20261020`                             | already in next, so in every candidate |
| 2026-10-20  | `kimi/fullr1-pins-20261020`                         | already in next, so in every candidate |
| 2026-10-20  | `kimi/fixr-20261020`                                | already in next, so in every candidate |
| 2026-10-20  | `fugu/intfix-pending-mic-20261020`                  | already in next, so in every candidate |
| 2026-10-20  | `fugu/intfix-import-confirm-20261020`               | already in next, so in every candidate |
| 2026-10-20  | `fugu/intfix-drift-hunt-20261020`                   | already in next, so in every candidate |
| 2026-10-20  | `codex/ladder-controls-20261020`                    | already in next, so in every candidate |
| 2026-10-20  | `claude/weave-20261020`                             | already in next, so in every candidate |
| 2026-10-20  | `claude/vc1-20261019`                               | already in next, so in every candidate |
| 2026-10-20  | `claude/ladder-20261019`                            | already in next, so in every candidate |
| 2026-10-20  | `claude/intfix-d-20261020`                          | already in next, so in every candidate |
| 2026-10-20  | `claude/intfix-c-20261020`                          | already in next, so in every candidate |
| 2026-10-20  | `claude/intfix-b-20261020`                          | already in next, so in every candidate |
| 2026-10-20  | `claude/intfix-20261020`                            | already in next, so in every candidate |
| 2026-10-20  | `claude/int-srs-20261019`                           | already in next, so in every candidate |
| 2026-10-20  | `claude/hfix2e2-20261020`                           | already in next, so in every candidate |
| 2026-10-20  | `claude/hfix2e-20261020`                            | already in next, so in every candidate |
| 2026-10-20  | `claude/hfix2d-20261019`                            | already in next, so in every candidate |
| 2026-10-20  | `claude/hfix2c-20261019`                            | already in next, so in every candidate |
| 2026-10-20  | `claude/hfix2b-20261020`                            | already in next, so in every candidate |
| 2026-10-20  | `claude/h2fix-20261020`                             | already in next, so in every candidate |
| 2026-10-20  | `claude/fullr1-teacher-20261020`                    | already in next, so in every candidate |
| 2026-10-20  | `claude/fullprep-20261020`                          | already in next, so in every candidate |
| 2026-10-20  | `claude/drift-hunt-20261020`                        | already in next, so in every candidate |
| 2026-10-20  | `claude/dots-finish-20261020`                       | already in next, so in every candidate |
| 2026-10-19  | `claude/vh-20261019`                                | already in next, so in every candidate |
| 2026-10-19  | `claude/srs-20261019`                               | already in next, so in every candidate |
| 2026-10-19  | `claude/one-hand-20261015`                          | already in next, so in every candidate |
| 2026-10-19  | `claude/kanji-trust-20261019`                       | already in next, so in every candidate |
| 2026-10-19  | `claude/int-vh-20261019`                            | already in next, so in every candidate |
| 2026-10-19  | `claude/int-g3-20261018`                            | already in next, so in every candidate |
| 2026-10-19  | `claude/ink-20261019`                               | already in next, so in every candidate |
| 2026-10-19  | `claude/hfix2a-20261019`                            | already in next, so in every candidate |
| 2026-10-19  | `claude/hfix1b-20261019`                            | already in next, so in every candidate |
| 2026-10-19  | `claude/hfix1a-20261019`                            | already in next, so in every candidate |
| 2026-10-19  | `claude/dots-20261019`                              | already in next, so in every candidate |
| 2026-10-18  | `claude/track-q-20261017`                           | already in next, so in every candidate |
| 2026-10-18  | `claude/track-n2-20261017`                          | already in next, so in every candidate |
| 2026-10-18  | `claude/track-g6-20261018`                          | already in next, so in every candidate |
| 2026-10-18  | `claude/track-g5-20261018`                          | already in next, so in every candidate |
| 2026-10-18  | `claude/track-g4-20261018`                          | already in next, so in every candidate |
| 2026-10-18  | `claude/track-g3-20261017`                          | already in next, so in every candidate |
| 2026-10-18  | `claude/track-f-20261018`                           | already in next, so in every candidate |
| 2026-10-18  | `claude/int-fix-20261018`                           | already in next, so in every candidate |
| 2026-10-17  | `claude/track-m-20261017`                           | already in next, so in every candidate |
| 2026-10-17  | `claude/track-g2-20261017`                          | already in next, so in every candidate |
| 2026-10-17  | `claude/track-b-20261017`                           | already in next, so in every candidate |
| 2026-10-17  | `claude/track-a-20261017`                           | already in next, so in every candidate |
| 2026-10-17  | `claude/speak-20261017`                             | already in next, so in every candidate |
| 2026-10-17  | `claude/meguri-20261016`                            | already in next, so in every candidate |
| 2026-10-15  | `claude/narration-probe-20261015`                   | already in next, so in every candidate |
| 2026-10-14  | `codex/connected-learning-20261015`                 | already in next, so in every candidate |
| 2026-10-14  | `claude/places-test-20261014`                       | already in next, so in every candidate |
| 2026-10-14  | `claude/one-tap-grammar-20261014`                   | already in next, so in every candidate |
| 2026-10-14  | `claude/five-places-snapshot-20261014`              | already in next, so in every candidate |
| 2026-10-14  | `claude/bug-reports-to-github`                      | already in next, so in every candidate |
| 2026-10-13  | `claude/phone-fixes-20261012`                       | already in next, so in every candidate |
| 2026-10-12  | `codex/release-versioning-20261012`                 | already in next, so in every candidate |
| 2026-10-12  | `codex/integrated-phone-release-20261012`           | already in next, so in every candidate |
| 2026-10-11  | `claude/r5-strict-20261010`                         | already in next, so in every candidate |
| 2026-10-10  | `claude/redesign-20261008`                          | already in next, so in every candidate |
| 2026-10-10  | `claude/r5-fields-20261010`                         | already in next, so in every candidate |
| 2026-10-10  | `claude/r4-read-final-20261010`                     | already in next, so in every candidate |
| 2026-10-10  | `claude/r4-integration-20261009`                    | already in next, so in every candidate |
| 2026-10-09  | `claude/r4-today-20261009`                          | already in next, so in every candidate |
| 2026-10-09  | `claude/r4-skin-20261009`                           | already in next, so in every candidate |
| 2026-10-09  | `claude/r4-read-refine-wip-20261009`                | already in next, so in every candidate |
| 2026-10-09  | `claude/r4-read-20261009`                           | already in next, so in every candidate |
| 2026-10-09  | `claude/r4-cards-20261009`                          | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-words`                        | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-today`                        | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-read`                         | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-polish`                       | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-me`                           | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-learn`                        | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-lane-cards`                        | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-fix-shell`                         | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-fix-rooms`                         | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-fix-r3-rooms`                      | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-fix-r3-read`                       | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-fix-r3-deck`                       | already in next, so in every candidate |
| 2026-10-08  | `claude/redesign-fix-cards`                         | already in next, so in every candidate |
| 2026-10-08  | `claude/n2n1-decks-20261007`                        | already in next, so in every candidate |
| 2026-10-07  | `codex/ci-revolution-20261007`                      | already in next, so in every candidate |
| 2026-10-07  | `claude/final-integration-20261007`                 | already in next, so in every candidate |
| 2026-10-06  | `claude/player-bugs-20261006`                       | already in next, so in every candidate |
| 2026-10-06  | `claude/kagami-research-spec-20260928`              | already in next, so in every candidate |
| 2026-10-06  | `claude/japanese-vocabulary-v2`                     | already in next, so in every candidate |
| 2026-10-05  | `kimi/round2-fold-20261004`                         | already in next, so in every candidate |
| 2026-10-04  | `codex/round1-standalone-20261004`                  | already in next, so in every candidate |
| 2026-10-04  | `claude/round1-20261002`                            | already in next, so in every candidate |
| 2026-10-04  | `claude/library-candidates-20261004`                | already in next, so in every candidate |
| 2026-10-03  | `codex/round1-mainfold-20261003`                    | already in next, so in every candidate |
| 2026-10-03  | `codex/round1-cifix-20261003`                       | already in next, so in every candidate |
| 2026-10-02  | `claude/reader-20261002`                            | already in next, so in every candidate |
| 2026-10-02  | `claude/integration-20260930`                       | already in next, so in every candidate |
| 2026-10-02  | `claude/feel-20261002`                              | already in next, so in every candidate |
| 2026-10-02  | `claude/content-20261002`                           | already in next, so in every candidate |
| 2026-10-01  | `cursor/context-dense-srs-deck-15c1`                | already in next, so in every candidate |
| 2026-09-30  | `codex/annotation-pass-20260929`                    | already in next, so in every candidate |
| 2026-09-30  | `claude/design-pass-20260930`                       | already in next, so in every candidate |
| 2026-09-29  | `claude/jlpt-real-forms-20260929`                   | already in next, so in every candidate |
| 2026-09-29  | `claude/jlpt-private-import-20260929`               | already in next, so in every candidate |
| 2026-09-29  | `claude/fusion-20260928`                            | already in next, so in every candidate |
| 2026-09-29  | `claude/cards-slice1-20260929`                      | already in next, so in every candidate |
| 2026-09-28  | `codex/kairo-research-spec-2026-09-28`              | already in next, so in every candidate |
| 2026-09-28  | `claude/project-thread-a01yay`                      | already in next, so in every candidate |
| 2026-09-28  | `claude/fusion-fix-data-20260928`                   | already in next, so in every candidate |
| 2026-09-27  | `claude/final-push-20260925`                        | already in next, so in every candidate |
| 2026-09-23  | `integration/one-app-20260923`                      | already in next, so in every candidate |
| 2026-09-22  | `land/tenohira-84-20260923`                         | already in next, so in every candidate |
| 2026-09-22  | `land/renkan-round-b-20260923`                      | already in next, so in every candidate |
| 2026-09-22  | `land/nightly-verify-20260923`                      | already in next, so in every candidate |
| 2026-09-22  | `land/a2-monthly-20260923`                          | already in next, so in every candidate |
| 2026-09-22  | `codex/reference-history-fix-20260922`              | already in next, so in every candidate |
| 2026-09-21  | `cursor/kagami-truth-pass-958f`                     | already in next, so in every candidate |
| 2026-09-18  | `codex/production-core-20260910`                    | already in next, so in every candidate |
| 2026-09-01  | `claude/bunki-kairo-pr76-review-qa1qnh`             | already in next, so in every candidate |
| 2026-08-20  | `claude/app-updates-review-gd0929`                  | already in next, so in every candidate |
| 2026-08-18  | `kairo-next-integration-20260817`                   | already in next, so in every candidate |
| 2026-08-18  | `claude/renkan-one-push-2026-08-16`                 | already in next, so in every candidate |
| 2026-08-16  | `claude/boonkey-app-status-w2yy35`                  | already in next, so in every candidate |
| 2026-08-16  | `claude/app-vision-next-steps-wei73a`               | already in next, so in every candidate |
| 2026-08-15  | `agent/reading-r5-learning-loop-r5-20260815`        | already in next, so in every candidate |
| 2026-08-15  | `agent/bunki-integrated-prototype-2026-08-15`       | already in next, so in every candidate |
| 2026-08-12  | `codex/nightly-verify-20260812`                     | already in next, so in every candidate |
| 2026-08-11  | `claude/kairo-bunki-brief-j11dm2`                   | already in next, so in every candidate |
| 2026-08-10  | `claude/kairo-feel-lock-2026-08-09`                 | already in next, so in every candidate |
| 2026-08-09  | `codex/kairo-a2-monthly-20260809`                   | already in next, so in every candidate |
| 2026-08-08  | `claude/kairo-prototype-phase-1-4hdre6`             | already in next, so in every candidate |
| 2026-08-07  | `corpus/07-grader`                                  | already in next, so in every candidate |
| 2026-08-07  | `corpus/06-yasashii-nihongo`                        | already in next, so in every candidate |
| 2026-08-07  | `corpus/05-jmdict-idioms`                           | already in next, so in every candidate |
| 2026-08-07  | `corpus/04-kanji-data`                              | already in next, so in every candidate |
| 2026-08-07  | `corpus/03-snow`                                    | already in next, so in every candidate |
| 2026-08-07  | `corpus/02-aozora`                                  | already in next, so in every candidate |
| 2026-08-07  | `corpus/01-wikinews`                                | already in next, so in every candidate |
| 2026-08-07  | `corpus/00-skeleton-provenance`                     | already in next, so in every candidate |
| 2026-08-07  | `claude/kairo-corridor`                             | already in next, so in every candidate |
| 2026-08-07  | `claude/bunki-app-prototype-2rds5a`                 | already in next, so in every candidate |
| 2026-07-31  | `claude/sites-v11-interaction-recovery`             | already in next, so in every candidate |
| 2026-07-29  | `agent/bunki-whole-product-lock-2026-07-29`         | already in next, so in every candidate |
| 2026-07-29  | `agent/bunki-g00-end-to-end-controller`             | already in next, so in every candidate |
| 2026-07-29  | `agent/bunki-f03-fsrs-clock-skew`                   | already in next, so in every candidate |
| 2026-07-29  | `agent/bunki-f02-export-server-containment`         | already in next, so in every candidate |
| 2026-07-29  | `agent/bunki-durable-write-recovery-truth`          | already in next, so in every candidate |
| 2026-07-28  | `agent/bunki-phase0-integration`                    | already in next, so in every candidate |
| 2026-07-28  | `agent/bunki-phase0-closed-loop-wp10-export`        | already in next, so in every candidate |
| 2026-07-27  | `claude/bunki-japanese-learning-convergence-byagk4` | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp10-integrate`     | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp10-e2e`           | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp10-closeout`      | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp10-adv-b`         | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp10-adv-a`         | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp09`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp08`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp07`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp06`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp05`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp04`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp03`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp02`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp01`               | already in next, so in every candidate |
| 2026-07-27  | `agent/bunki-phase0-closed-loop-wp00`               | already in next, so in every candidate |

## Separate history (2)

| Last commit | Branch                             | What it holds                             |
| ----------- | ---------------------------------- | ----------------------------------------- |
| 2026-12-19  | `ci/flake-ledger`                  | its own history, not a version of the app |
| 2026-10-25  | `codex/runner-settlement-20261025` | its own history, not a version of the app |
