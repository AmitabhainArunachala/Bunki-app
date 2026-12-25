# The papers (room, step 8)

Sitting a paper that cannot be won without Japanese. What was missed is noted like everything else.

**Calls:** `createPapers(paper?)` gives a `Room` with `answer()`: the next question, one note.
`paperFaults(paper)` refuses a paper whose longest answer is right more often than chance, or whose right
answer is missing; `createPapers` throws on such a paper. `manifest`, `standInPaper` (three invented questions).
`standInTexts` holds the words behind every pointer; whoever hands in the content hands them in.

**Through the host:** `ask` with choices, then `note`. Silence is noted as silence.

**May import:** `../../core/types`, `../../host/types`, its own folder. No other room, no clock, no package.

**Wraps or replaces:** nothing; today's test pages stay one touch away (`replaces: []`).
`prototypes/corridor/modules/paper-quest.mjs` is a reading quest, not an exam, and is left alone.

**Comes in step 8:** three papers from the desk, a half-finished paper in `Return.attempt`, test 13 with a blind reader.
