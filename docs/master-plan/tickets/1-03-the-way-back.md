# 1 · 03 · The way back

**What it's for.** You can go anywhere, because you always come home.

**Where it is.** There's a return contract with everything a way back should bring (`A/prototypes/corridor/contracts/return/return.mjs`), and no door in the app uses it yet: its register lists them as *registered, not rewired*. Its own test is red today, because the register names two places by lines that have moved since (`door-registry.mjs:17` says 5849 and 5907; they're at 6511 and 6569). No gate runs it, so nobody noticed.

The real ways back are two stacks in memory, both in `A/prototypes/corridor/corridor.js`:

| You open | goes on | comes off | brings back |
|---|---|---|---|
| a page over the text: the full entry, a kanji | `enterWord` (`:43530`) | `recede` (`:43598`) | the scroll (`returnScroll`, `:5438`) and the focus on the whole word (`restoreDialogInvoker`, `:5368`) |
| another room: search, a lesson, the levels | `keepNavigationReturn` (`:6033`) | `returnFromNavigation` (`:6107`) | the room, the open pages, the article, the scroll, the focus, the selected word |

Neither knows the letters that were touched, the second of a sound or a half-written answer. Nothing of either is written to the device.

**The sky is two things.** *Home* empties both stacks on purpose (`goUniverse`, `:4579`): one press from any depth. That stays. *This word, in the sky* doesn't exist yet; today a word's page gets there only by way of Home. That door comes with 0.3 · 05, through `keepNavigationReturn` like any other room.

**Fails first.** From the last gate into the full entry, into another room, to another word, and three times back, while a voice reads. That goes over both stacks. And the contract's own test.

**Do.**
1. *The record.* The contract's anchor gets a start *and* an end; the record gets the sky's seat and the place in a running sound. Today or the levels have no paragraph and no word, and the contract refuses such a record (`return.mjs:44–45`): where a room has no text, both may be empty. The register names functions and no longer lines, and its test enters the gate.
2. *Writing and putting back.* Both stacks write such a record when you leave, and put back from it when you return: the letters, the scroll, the focus, the second and what stood half-written. Half-written is whatever stands in one of the nine fields that the app itself counts as unfinished (`corridor.js:19769`), kept under the field's name.
3. *After the app was closed.* Both stacks are kept on the device whole. Three pages deep you want three ways back, and each record is gone once it's used (`:6041`, `:6143`).
4. *The voice.* Only Pause stops it. Over the text that's so today. When you leave for another room the app ends it (`:47016–47017`). From now on it reads on in every room, with its pause button in the corner, until Pause, its end, or another text. The record keeps the second: a recording's is known at `:16026–16029`, a spoken sentence's in `modules/voice-layer.mjs`.
5. *The phone's own gesture* ends in the app's `back()` already (`:6581`, `:6218`), and that serves both stacks. In the sky `canWalkBack` (`:6536`) looks only at how deep you are there. It has to look at the second stack too, or the gesture closes the app.

Two other old ways (`returnToScaleBead`, `closeSealStrip`) stay as they are, and the register says of each what it still doesn't bring back.

**Passes when** every way back over these two stacks ends on the same letter, scroll, second and half-written answer, by touch, by key and by the phone's own gesture, also when the app was closed three pages deep. The voice reads on the whole way, and its pause button is always in sight.

**Way back.** Old records without an end are still understood, and a page or a frame without a record works as today.

**Needs.** 1 · 02. For the sky's part 0.3 · 05; without it the test uses the list of words.

**Files.** `A/prototypes/corridor/contracts/return/return.mjs` and `door-registry.mjs` with their test. `A/scripts/corridor-assets.mjs` and `A/prototypes/corridor/sw.js`, because the built app doesn't contain the folder `contracts/` yet. The functions named above in `A/prototypes/corridor/corridor.js`, `modules/return.mjs`, `modules/voice-layer.mjs`. Four tests cut some of these functions out of the big file and run them alone, so they have to learn what's new: `reader-pinned-ordinary`, `learn-saved-words-door`, `sentence-words` and `owed-3-search-map-city` in `A/tools/`.
