# Bunki Design Law

This document encodes Bunki's permanent product, learning, and visual law. Every learner-facing change — UI, copy, layout, styling, audio, or interaction — must obey it without exception.

## 1. The visual target

- **The bar for every screen is [`design/target/README.md`](design/target/README.md)**, set by the owner on 2026-12-22: real Japanese work at full strength, every section its own place with a hard edge, one thing that leads, one red, and a picture that does what the word means. It is a floor. New designs, remixes and experiments are welcome above it, and borrowed art and texts must be Japanese.
- **The earlier bar (`batch-r5`, the inhabited letter: `1-towers.jpg`, `2-unravel.jpg`, `3-avenue.jpg`) is one of the directions open to remix**, no longer the bar. Its automated checks still run on the world scenes until the owner replaces them. `r10` / `A1-towers.jpg` stays rejected as sedated and lifeless: never neon slop, never flat SaaS grey boxes, **never grey sedation or numbing**.
- **LOCKED IN precision:** Fast, calm, tactile, and responsive. Every surface earns its space; every control responds cleanly with zero dead weight.

## 2. Dual-Gear Experience

- **Gear 1 — Surface:** Calm, book-like Reading, Dictionary, and SRS that meet the target in §1; calm is never dull. Zero broken `[new]` doors, zero raw internal IDs (`kvg:`, `example-shard-`, `words · /words/...`), zero legalistic disclaimers, and zero 3–4× duplicated component lists.
- **Gear 2 — World / Dive Mode:** Unmistakable dive into deep visual, recursive, spatial kanji immersion across continuous zoom layers:
  `Reading Lens → Expanding Radical Worlds / Sound Avenues → Living Territory Atlas`.

## 3. Core Learning Mandate & The Three Learning Laws

Every interactive kanji and word learning surface must be **recursive, frontier-aware, and compounding** — driven by the learner's real knowledge graph (known territory, live confusion edges, reading encounters, and FSRS state), never static encyclopedia dumps or cosmetic reorderings.

1. **Worlds encode; plain type tests.**
   Visual scenes, architectural lamps, formation cards, and exposure build memory and mental models, but **only uncued recall in plain Japanese type inside real sentences writes FSRS scheduling credit**. Visual cues and exposure never grant review credit.
2. **The Map may ask, never grant (Belief Propagation).**
   Mastering a component or phonetic sibling raises belief across connected territory and may open a plain-type probe, but **only passing the probe updates FSRS**. Sound families light up **only** when sourced and reliable; unreliable families stay dark.
3. **Silence by default (`music-needs-an-ear`).**
   Never ship unheard tone-generator or synthetic plink scores. Audio is either real, deliberate timbre chosen by the creator's ear, or silence.

## 4. Hard Anti-Slop Ban List (Zero Exceptions on Live Learner Screens)

1. **No raw internal IDs, database keys, shard paths, or routes in learner UI.**
   Never render strings such as `kanjivg-職 · kvg:08b58-g1`, `example-shard-1369 · /1369/0/0`, or `words · /words/...` on any learner screen.
2. **No legalistic disclaimers or unit-test spec copy on live screens.**
   Never dump defensive specification prose onto learner screens (for example, `"This is not a first-try check."`, `"without receiving credit"`, `"A clue to on-readings, not a rule..."`, `"Repeated shapes remain separate..."`). All dataset licenses, editions, and dictionary attributions belong inside **one collapsed `Sources` disclosure** at the foot of the entry — never repeated inline.
3. **No repeating the same component breakdown 3–4 times on one kanji screen.**
   Each kanji screen presents one clear visual breakdown plus its interactive stroke explorer — never stacked duplicate lists of the same components.
4. **No broken or unbuilt `preview [new]` dead-end buttons on live learner screens.**
   Never mount unfinished or broken preview controls that terminate in `"This preview could not load"` or `"The passage could not load"`.
5. **Strict kanji legibility floor.**
   Primary kanji must render at `>= 28px`, interactive secondary kanji at `>= 18px`, with crisp, legible contrast across both light and dark looks.

## 5. Two-Model Studio Verification Loop

- **Builder pass:** Execute the change, run automated checks, and capture real Playwright desktop and mobile screenshots plus DOM legibility metrics (kanji font floors, zero page errors, zero banned strings).
- **Independent Design Critic pass:** A separate critic model in a fresh context inspects the real screenshots directly against `DESIGN-LAW.md` and the target in §1 before the build is presented for review.
- **Subtraction discipline:** Subtract clutter, duplicated prose, and dead ends before adding new chrome.
