# Proposed migration for journey history in Bunki 2.0.0

Opening the shelf can write a `journey.lifecycle/1` entry before the first tap or grade. Version `1.2.3` can refuse that store even if the learner has done no reviews. Treat the first launch as the compatibility boundary. The development candidate already enables `JOURNEY_WRITES`. Its existing release metadata does not establish safe downgrade.

This plan applies if the owner keeps those writes. It proposes version `2.0.0`, `learnerDataEpoch` 2 and `rollbackCompatible` false. The epoch describes the learner data contract. Changing it does not migrate a record, change an IndexedDB version or authorize deletion. Keep production on its verified build until the evidence below is complete.

## Upgrade

1. First rehearse on isolated, synthetic copies of a `1.2.3` store and its backup. Verify the owner, card IDs, review history, FSRS parameters and due dates, saved words, reading positions and assessment records. Retain the initial store, backup and a checksum for each. Do not use a live profile for a rehearsal.
2. For the approved release, prepare a dedicated release branch with `npm run release:prepare -- 2.0.0`. Set `learnerDataEpoch` to `2`, `rollbackCompatible` to `false` and `migration` to `docs/migrations/journey-lifecycle-2-0-0.md` in `release.json`. Complete `releases/2.0.0.md` and run `npm run release:sync`. If the generated version block changes the source digest, verify each voice control against its unchanged assertion and regenerate the exact source and mutation hashes.
3. Before opening the approved build with a live record, export a dated backup from the installed `1.2.3`. Keep a private copy outside the browser and verify it is readable and restorable. If export or restore fails, stay on the original installation. Do not share backups in Git, logs or bug reports.
4. Upgrade on the existing origin only after acceptance. Check the installed version in Settings. Reopen offline and compare the same records and schedules as in the rehearsal. Stop if the app reports a protected store, missing owner, unexpected replacement or duplicate review.

## Recovery

Preserve the upgraded profile and its storage intact. Never clear site data, uninstall the PWA, replace its database or point `1.2.3` at the upgraded profile. If the app can export safely, retain a separate, dated post-upgrade archive. Record any refusal without including learner data.

Prefer a corrective, higher release that reads the current epoch. Rehearse it on a copy, then verify reopen, backup, restore and further study before release through the normal PR and Pages process. Preserve published tags and artifacts.

For access to the old state, restore only the verified pre-upgrade backup into a separate, empty profile running the original `1.2.3` artifact. Compare its ownership, IDs, counts and due dates with the pre-upgrade snapshot. This copy lacks later work. Keep it separate from sync and preserve the newer record until that work has been recovered and reconciled. If a trustworthy before-image is missing, stop and retain both versions for recovery.

## Verification

- Verify the approved release metadata and notes with `npm run release:verify`. For production admission, supply the exact current `main` commit as `BUNKI_RELEASE_BASE` and set `GITHUB_BASE_REF=main` for the same command. Require complete `bunki / required` CI on the final tree.
- In Chromium and WebKit, open independent pre-upgrade fixtures with the candidate. Cover a no-click shelf visit, reload, an interrupted reveal, one grade, Undo and next-day study. Compare schedules and records after each step. Only expected new events may differ. Check that a repeated load cannot duplicate a grade.
- Exercise confirmed first import on a proven empty profile and verify exact restoration on reopen. Test foreign ownership, nonempty data, interrupted writes and stale pending reviews separately. A refused import must preserve the destination, including its current owner.
- On disposable copies only, compare `1.2.3` opening an untouched before-image with opening an upgraded record. Confirm protected refusal leaves the upgraded bytes unchanged and the newer reader can reopen them. Test the separate-profile recovery and a corrective build before declaring recovery viable.
- Check Safari and the installed PWA on a physical iPhone with test data before daily use. Verify installed identity, backup round-trip, offline audio and study, return navigation and reload. Record device evidence separately from desktop browser results.

If targeting a compatible 1.3 release instead, prevent every incompatible write and prove that the old reader can reopen the resulting stores. Turning off one flag does not establish compatibility or repair records already written.
