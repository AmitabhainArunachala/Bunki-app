# outside

What comes in from outside the app (plan steps 0.3, 5 and 6; contracts 14, 17, 18): a line caught from a
podcast, a film's lines, a web page or a file of your own falls into one box, in one form.

It stands beside the rings, behind interfaces. It may import `../core/types` and `../host/types`, and nothing
else: no room, no storage, no player, no network. Only the shell wires it to the host. A test holds this.

## Calls

- `podcast.press(heard, press)`, `file.press(heard, press)`, `video.press(heard, press)`, `page.press(page, press)`:
  each gives `{ catch, place? }`. The `place` is a core `Place` with its second in `cue`, standing on the whole
  sentence under the mark. The adapters fetch and play nothing; what they read is handed to them.
- `createBox({ cards })` gives the `Box`: `put(catch)` answers `new`, `same` or `joined` and the shelf the catch
  lies on: `card`, `over` (the day's number is used up), `no entry yet`, `waiting`, `asleep`.
- `mayOf(facts)` and `keepOnly(catch)`: what may be kept of other people's work. The source decides, never the press.
- `proveBox(makeBox)`: the box's laws as one check that any box can be put through.

## The laws it holds today

- The box holds twenty unsure catches; the oldest falls asleep and can still be found.
- The same line is caught once: the same number sent twice is one, and two presses over the same seconds of the
  same source are one catch with the second way in noted in `also`.
- Kept or pointer: a file of your own and a podcast whose server lets a page read it keep the sound; a film in
  its maker's player and any other podcast play there from second to second; a locked film leaves title, minute
  and the line you gave, and the plug says that it's off, in English and Japanese.
- A word is never made up: without words a catch says `nothing yet` and keeps the place.

## Stand-ins, and what it wraps

`CardDoor` stands for the study ring's door for new cards, `readsWell` for the desk's reading check, and the
fingerprints are handed in. `types.ts` declares what the shared files don't have yet: `Catch`, `Rail`, `Press`,
`Caught`, `Adapter`, `Box`, `CardDoor`. Today's only way in is `prototypes/corridor/source-inbox.mjs` (saved
links, a typed time, pasted transcripts). It stays; step 5 lets its captures come in as catches through the
`typed` door, and no second inbox is built.

## Steps

- 0.3: one podcast with the one key. 6: the stream reads catches for the line under each film.
- 5: the box in the record, the real card door, the add-only key, clips, the plug, other AIs, Anki decks.
