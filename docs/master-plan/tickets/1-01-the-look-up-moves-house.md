# 1 · 01 · The look-up moves house

**What it's for.** It's the first piece out of a file of 2.7 MB, and every room will use it.

**Where it is.** `noteEncounter` (`A/prototypes/corridor/corridor.js:30112–30160`) writes two things when a word is opened: a look-up for the study engine (the object handed to `bridge.addCapture`, `:30121–30137`), and a line for Bunki's own evidence (`encounterPatch`, `:30158`). Before that it works out which word it is, with which reading and in which sentence.

**Fails first.** Recorded touches played against an empty module: pointer, keyboard, a word with two readings, no engine, read-only, a retry, a change of learner while waiting.

**Do.** The working-out becomes one pure function, `modules/lookup-capture.mjs`: what was resolved goes in, both payloads come out. No storage, no screen, no clock of its own; the time comes in from outside. `noteEncounter` stays as the caller, with its waiting, its writing and its messages. Known faults are copied too, for now.

**Passes when** old and new make the same calls in the same order with the same content, byte for byte, for every recorded touch, and focus, sound position and return value are the same.

**Way back.** One line switches back to the old piece.

**Needs.** 0.3 · 02.

**Files.** `A/prototypes/corridor/corridor.js` (that one place), `A/prototypes/corridor/modules/lookup-capture.mjs`, `A/tools/lookup-capture.test.mjs`, the module's name in `A/prototypes/corridor/sw.js`, and `A/tools/example-identity.test.mjs`: it cuts `noteEncounter` out of the big file and runs it alone (`:350`), so it has to learn the new module.
