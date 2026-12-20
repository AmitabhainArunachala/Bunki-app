# Bunki and Nihongo Study · the inhabited letter

This branch carries the December 20, 2026 design pass on top of the C saving and target fixes at `4b833bd471`. Standalone Study starts at `77c289c4`. The host owns its copy of the Study styling in `decks/player/room-skin.css`. Compare it with [Nihongo Study](https://github.com/AIKAGRYA/nihongo-srs/commit/ef7b4fa2a9ed65ff65d5109f99e9e954606bc0cb) whenever that work is integrated. Leave the imported engine pin and signed content alone.

## Brief for a new design pass

> Work on one learner journey in the existing app. Read AGENTS.md and DESIGN-LAW.md. Inspect the current phone and desktop renders, the user's visual references and the three reference paintings in prototypes/corridor/lens/art. Show a reader where to start, which Japanese to study and how to get back to the exact sentence. Make the first screen of the journey feel like a considered Japanese print. Let expertise show in the type, cropping and interaction.
>
> Sketch two distinctly different compositions against the same real record and article. Try a spare printed page and a spatial treatment. Compare the amount of Japanese visible, the hierarchy, the distance to the next action and the cost of returning. Select one direction and carry it through the full journey. Preserve the user's language, chosen look, motion and type size. Use local assets and the existing modules.
>
> Give the learner a quiet page for reading and recall. In exploration let genuine character geometry carry the light. Only illuminate a component if the dictionary and strokes agree. Keep typography uncued in assessed recall. Preserve record ownership, grading, audio consent and offline use.
>
> Run the built app. Exercise the controls by touch and keyboard with a new local record. Include a long title, ruby, empty results, interrupted study, a storage warning and a saved item. Compare identical content in both versions. Ask a fresh critic to inspect the actual frames and identify the most expensive mistake. Correct it, repeat the comparison and state any unverified surfaces. Keep changes on an isolated branch. Leave publishing to the integration owner.

## Decisions to keep testing

| Journey | Repeatable check |
| --- | --- |
| Home → Today | On a 390 px phone, all six destinations fit one row at normal size. Enlarge text until wrapping is needed. The save receipt, player, report button and content must stay separate. |
| Today → Learn → Back | Open the deck selector by keyboard. Back should restore focus and scroll. Reveal a long reading and check that neighboring words hold still. |
| Read → By level → N3 → All | The selected filter regains focus after the list changes. Search hides the jump while there is no destination. Verify article tools, sentence taps and return position on the same passage. |
| Words → 職業 → 職 → Living World | Check the real left-hand strokes of 耳, unmarked fallback, both component taps and formation playback. Compare with a character without an authored scene. Keep the existing character and speech labels accessible. |
| Learn → Sentence practice | Without saved sentences, the bookshelf is reachable. With saved sentences, the original practice queue opens. |
| Study → reveal → grade → undo | Check the target rectangle before and after reveal. Reload a synthetic record. The two hosts must give the same term and count. Imagery belongs off the answer prompt. |
| Me → Settings | All four destinations precede the longer history. Confirm the current version, goal editor, export and recovery controls stay readable at enlarged type. |

Use 320, 390 and 1440 CSS pixels. Inspect the narrowest Japanese layout and the English layout in day and night. Include reduced motion and an offline cold start on a previously installed build. Treat overflow, a blocked control, an answer cue, a changed grade, a lost position or an unreadable storage warning as a defect. A passing browser suite cannot replace a real iPhone, acceleration on the Kyoto scene or the native Mac shell.

## Why the brief is written this way

OpenAI's [GPT-6.3 Astra launch evaluation](https://openai.com/index/introducing-gpt-6-3-astra/) reports a marked visual preference over 6.2 on website prompts. A study app also has to sustain repeated recall, accommodate ruby and preserve state across interruptions. Compare those tasks directly.

The [6.3 prompting guidance](https://developers.openai.com/api/docs/guides/latest-model) recommends testing one change at a time and trimming broad instructions. The [front-end engineering guidance](https://developers.openai.com/api/docs/guides/prompt-engineering) emphasizes specific constraints for existing projects. In this repo that means showing a real spread, naming the journey and measuring its failure cases. Prototype variants stay local to the review.
