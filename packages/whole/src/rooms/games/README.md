# The games (room, step 9)

The first game is 切: where does the line cut? What goes wrong is noted like everything else.

**Calls:** `createGames(rounds?)` gives a `Room` with `play()`: one round, one question, one note.
The view holds what was missed. `manifest`, `standInCuts` (two invented rounds).
`standInTexts` holds the words behind every pointer; whoever hands in the content hands them in.

**Through the host:** `ask` with choices, then `note`. The room keeps no score and moves no card.

**May import:** `../../core/types`, `../../host/types`, its own folder. No other room, no clock, no package.

**Wraps or replaces:** nothing of today's app (`replaces: []`).

**Comes in step 9:** the desk's lines for 切; the other eight games only once 切 is opened again unasked.
