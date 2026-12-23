# 1 · 05 · The night

**What it's for.** This is step 1 as you see it: one evening, one night without a network, one morning.

**Fails first.** The whole story on today's build with an invented learner who has 9,000 entries. It has to fail at the exact place, at the return onto an empty device and at the unsent grade.

**Do.** Join 01 to 03 and play it: touch the last gate, change your mind and take another; the same save sent twice; the app killed; the sentence edited; a sound file gone; one card answered on the other device; then everything exported from both apps and put back onto an empty device. (What was erased meanwhile is step 2's business.)

The look-ups have to be in that export, and today they aren't. Bunki keeps them in the browser's own storage, 500 of them (`corridor.js:27094–27112`). The way out (`buildExportRecord`, `:19601`) and the way in (`buildImportPlan`, `:19658`) know only the record and its archive, and the format of the copy has no place for them (`record-host.mjs:601–608`). The copy gets one, with its own count and fingerprint. An older copy without it is still taken. Four more places know the copy's form: `modules/return.mjs:459`, `record-host.mjs:626`, `record-binding.mjs:352–360`, and `corridor.js:20037–20041`, which drops a part it doesn't know without a word.

**The answer that was never sent** carries the old phone's letter and number (`A/prototypes/corridor/vendor/shared-study-engine/client/schema/event.mjs:94`), and it has to keep them: the old phone may turn up again and send it too, and then it must be the same answer. Today nobody takes it back. A copy that holds one is refused on the way in (`importBackup` in `A/prototypes/corridor/vendor/shared-study-engine/client/player/replica-backend.mjs`: *backup-has-pending-events-recovery-required*), a phone's record takes only its own answers as unsent (`A/prototypes/corridor/vendor/shared-study-engine/client/store.mjs:94`, `:124`), and the server's list takes a phone's answers from that phone alone (a file of the study project). So:

1. The new phone keeps such answers apart from its own, as *another phone's, to be handed in*. The sync takes them to a door of their own and puts away only what the server has confirmed. Today it knows only the phone's own answers and the one address for them (a file of the study project).
2. The server gets that door (a file of the study project lets answers in by one way only). Through it a paired phone of the same learner hands in the rest of another one's list, with no gap in the numbers, also when that other phone is locked out.
3. The same number with the same content counts once, whoever brings it. The same number with other content stops both and keeps both.

All of it lies in the study project, outside the engine's fingerprint. It's built there on a branch, the evening is played on a try-out build with that branch's copy and server, and nothing of it is released before step 2.

**Passes when** there are two encounters and one target; no date was moved by help; the answer that was never sent has come back under its own number and counted once, with only the new device online, and it still counts once when the old phone turns up with it a day later; the exact letters light up from Words and from the sky; and the missing sound is named and not covered up.

**Way back.** A copy that doesn't match is thrown away as a whole. Nothing is mixed.

**Needs.** 1 · 01, 02 and 03. For *from the sky* 0.3 · 05; without it that line stays open and is named.

**Files.** `A/prototypes/corridor/corridor.js` at the places named, `A/prototypes/corridor/record-host.mjs`, `record-binding.mjs`, `modules/return.mjs`, and `A/tools/pr9-assessment-decode-reuse.test.mjs`, which cuts `buildExportRecord` out and runs it alone. On a branch of the study project: `A/prototypes/corridor/vendor/shared-study-engine/client/player/replica-backend.mjs`, `A/prototypes/corridor/vendor/shared-study-engine/client/store.mjs`, a file of the study project, and on the server the way in and the list, files of the study project. One test each.
