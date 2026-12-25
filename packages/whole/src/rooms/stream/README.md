# The stream (room, step 6)

Short films, seven at a time. A set is seven and then it is over.

**Calls:** `createStream(shelf?)` gives a `Room` with `touch()`, the learner's touch on the next film.
`makeSet(films)` puts a set together: three due, two to taste, one easy, one surprise, no word twice.
`SET_SIZE`, `SET_SHAPE`, `manifest`, `standInShelf` (seven invented films; no address leads anywhere).
`standInTexts` holds the words behind every pointer; whoever hands in the content hands them in.

**Through the host:** `play` once per touch, `note` once per film. The eighth touch does nothing.

**May import:** `../../core/types`, `../../host/types`, its own folder. No other room, no clock, no package.

**Wraps or replaces:** nothing of today's app; there is no stream yet (`replaces: []`).

**Comes in step 6:** the desk's shelves behind `Shelf`, the small thing to do after every second or third
film, "seven more", the reason written by code from the record, "talk about this one" through `host.open`.
