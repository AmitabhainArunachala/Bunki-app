# Log of the kanji climb

One line for each round: time (UTC) · slice · rows · local result · result at the gate · first push green? · minutes from push to landing. Dead ends go here too, each with its reason. Add to this file; do not rewrite it.

- 2026-12-30 06:12 · set-up · no rows · brief saved, `npm ci` done, site built in 11 s · nothing pushed to a pull request yet.
- 2026-12-30 06:14 · the papers were on no branch; asked the coordinator; they arrived at 06:16 on `claude/relaxed-babbage-lhznwe` (695d8676e).
- 2026-12-30 06:20 · local loop on untouched `next` (41ec1c123): build 11 s, walls 6 s, lint 28 s, format 45 s, types 47 s, learner walk 27 of 27 in 208 s (walk, lint and format ran side by side).
- 2026-12-30 06:23 · the same loop on a commit broken on purpose: the old-file wall refused it (+1 line, +40 bytes), lint red, format red, the what's-new test red. But the fault a learner would meet (the kanji finder throws as soon as it opens) was seen by nobody: the walk passed 27 of 27 and the kanji unit tests passed 412. Reason: no check opens the finder. Reach: every kanji screen that no pinned row opens. So before a screen moves out of `corridor.js`, a check that opens it lands first.
