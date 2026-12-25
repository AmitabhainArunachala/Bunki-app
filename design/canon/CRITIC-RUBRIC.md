# Bunki Design Critic Rubric (Fable 5.2 / Independent Vision Gate)

> **Look: replaced on 2026-12-22.** The visual target is [`design/target/README.md`](../target/README.md). Judge every screen against it first. The `batch-r5` frames below are an earlier bar, kept for the world scenes (Gear 2) and their automated checks. The hard blockers all still hold.

This rubric governs the **Independent Design Critic pass** of Bunki's Two-Model Studio Verification Loop (see `DESIGN-LAW.md` §5). It is written for **Fable 5.2** — or any fresh-context multimodal vision critic — inspecting real Playwright desktop (`1440×900`) and phone (`390×844`) screenshots side-by-side against the `batch-r5` aesthetic north star (`1-towers.jpg`, `2-unravel.jpg`, `3-avenue.jpg`), the explicitly rejected `r10` baseline (`A1-towers.jpg`), `DESIGN-LAW.md`, and `design/canon/life-metrics.json`.

---

## 1. Hostile Critic Stance & Ground Rules

1. **Fresh context, zero sympathy.** Ignore builder narratives, commit messages, and claims of "clean refactor." Judge **only** what is actually visible in the screenshots and machine measurements.
2. **Evidence first.** Every deduction must cite the exact screenshot filename (e.g., `gear2-avenue-desktop.png`, `gear1-shoku-yoru-mobile.png`), the exact visual defect, and which Design Law clause it violates.
3. **Zero tolerance for SaaS-dashboard drift.** Rounded Miro cards, generic dark-mode borders around monoliths, grey-fog washes (`r10`), clipped mobile kanji, duplicate component lists, and engineering jargon are **defects**, not stylistic preferences.
4. **Check both gears and both viewports.** A screen that passes at `1440×900` and breaks, crowds, or overflows at `390×844` does **not** pass. A gorgeous Gear 2 that leaves Gear 1 cluttered or leaking internal IDs does **not** pass.
5. **Respect subtraction discipline.** Penalize gratuitous badges, redundant pills, decorative telemetry, and repeated component blocks that add chrome without deepening comprehension.

---

## 2. Scoring Model & Verdict Contract

Each of the **5 dimensions** is scored from **0 to 20** (total `SCORE` = `0–100`).

| Band             | Dimension Score | Meaning                                                                                          |
| ---------------- | --------------- | ------------------------------------------------------------------------------------------------ |
| **Canonical**    | `18–20`         | Meets the `batch-r5` / _shibui_ bar with tension, clarity, and restraint.                        |
| **Passable**     | `14–17`         | Solid execution; minor polish items remain, no Law violations.                                   |
| **Fix Required** | `10–13`         | Noticeable craft, hierarchy, or visual-tension regression that must be repaired before shipping. |
| **Blocker**      | `0–9`           | Direct violation of `DESIGN-LAW.md` or severe regression toward `r10` / SaaS slop.               |

### Verdict Rules

- **`PASS`**: `SCORE >= 85`, **zero** hard blockers triggered, and **every** dimension `>= 14/20`.
- **`FIX`**: `SCORE` in `65–84` (or any dimension in `10–13/20`) with **zero** hard blockers triggered.
- **`BLOCKER`**: `SCORE < 65`, **any** dimension `< 10/20`, **or any Hard Automatic Blocker Trigger below fires** (which automatically caps `SCORE <= 59`).

### Hard Automatic Blocker Triggers (Instant `VERDICT: BLOCKER`, `SCORE <= 59`)

- Any raw internal ID, shard key, route path, or engineering/architecture token visible on a live learner screen (`kvg:`, `kanjivg-`, `example-shard-`, `words · /words/`, `GEAR 1`, `GEAR 2`, `FSRS`).
- Any test-spec / legalistic disclaimer visible outside a collapsed `Sources` disclosure (`This is not a first-try check`, `without receiving credit`, `Repeated shapes remain separate`, `A clue to on-readings, not a rule`, `Source-backed character relationships`).
- Any broken or dead-end preview door (`#worldcraft-door`, `#passage-door`, `This preview could not load`, `The passage could not load`).
- Horizontal overflow (`> 1px`), overlapping primary nodes, or unreadable/duplicate kanji inside recall choice buttons.
- Gear 2 Avenue monoliths rendered inside rounded Miro/dashboard card boxes with visible solid borders or opaque card fills instead of inhabiting atmospheric space.
- Gear 2 world frames regressed to `r10`-style lifted grey sedation (`blackPoint > 0.06` or `accentSaturationP95 < 0.50`).
- Audio enabled by default (violating Law 3: _Silence by default_).

---

## 3. The Five Scored Dimensions (20 Points Each)

### Dimension 1 — Inhabited-Letter Materiality vs. Miro Boxes (`0–20`)

> **Core question:** Does Gear 2 feel like monumental `batch-r5` architectural letters standing in atmospheric space, or rounded dashboard cards?

Inspect Gear 2 `Avenue`, `Unravel`, `Recall` (Step 1), and `Atlas` screenshots side-by-side with `batch-r5` (`1-towers.jpg`, `2-unravel.jpg`, `3-avenue.jpg`):

- **18–20:** Kanji monoliths (`職`, `識`, `織`) stand freely as sculpted architectural forms in deep blue-hour space; zero card boxes, zero solid borders or rounded dashboard panels wrapping the towers; `Unravel` reveals an unmistakable luminous cyan open cavity and taut braided crimson/amber/cyan tension threads; `Avenue` visibly threads the shared phonetic spine (`戠`) with a luminous cyan sound beam.
- **14–17:** Monumental forms read clearly without card chrome, though atmospheric integration, horizon lighting, or cavity tension could carry slightly more sculptural depth.
- **10–13:** Subtle translucent boxes, hairline card outlines, or floating UI badges crowd around the monoliths, diluting the inhabited-letter illusion.
- **0–9 (BLOCKER):** Monoliths sit inside rounded Miro/SaaS cards, pill boxes, or bordered dashboard widgets; `Unravel` looks like a generic diagram widget rather than an inhabited letter.

### Dimension 2 — Dual-Gear Discipline (`0–20`)

> **Core question:** Is Gear 1 genuinely serene and book-like with zero broken `[new]` doors or citation spam, and is the shift into Gear 2 unmistakable?

Inspect Gear 1 (`職`, `識`, `織` in both light and dark `yoru` looks + word practice view) alongside Gear 2 (`Prose` → `Avenue` → `Unravel` → `Recall` → `Atlas`):

- **18–20:** Gear 1 reads like a finely printed Japanese reference book — generous breathing room, calm typography, crisp light and dark (`yoru`) harmony, one clear visual component breakdown (never repeated 3–4×), zero dead-end `[new]` doors, and all attributions tucked neatly inside one collapsed `Sources` disclosure. Diving into Gear 2 produces a deliberate, unmistakable shift into spatial world immersion; Step 2 `Recall` strips back to plain Japanese type with zero visual crutches (Law 1).
- **14–17:** Both gears are clean and distinct, with minor rhythm or spacing unevenness between sections.
- **10–13:** Gear 1 carries avoidable UI clutter, repeated structural explanations, or lukewarm separation between calm reading and spatial dive.
- **0–9 (BLOCKER):** Broken `[new]` preview doors remain mounted, citations/disclaimers spam the body of the page, component lists repeat 3–4×, or Step 2 Recall leaks color/art cues into the plain-type probe.

### Dimension 3 — Life vs. Sedation (`batch-r5` vs. `r10`) (`0–20`)

> **Core question:** Do Gear 2 frames hold deep true blacks and electric crimson/cyan tension like `batch-r5`, never grey muddy `r10` wash or garish neon slop?

Compare Gear 2 `Avenue`, `Unravel`, and `Atlas` against `batch-r5` (`blackPoint ~0.03`, high accent saturation) vs. `r10` (`blackPoint ~0.15`, grey haze):

- **18–20:** Deep, velvety blue-hour darks (`blackPoint <= 0.06`, close to `0.03`) anchor the frame; structural accents sing with _shibui_ restraint — vivid braided crimson (`糸`) and luminous cyan (`戠` beam / cavity) achieve crisp figure-ground tension (`accentSaturationP95 >= 0.50`) without cheap neon glow or rainbow clutter.
- **14–17:** Dark ground and vivid accents both clear thresholds, though slight scrim haze softens shadow depth or accent focal clarity.
- **10–13:** Noticeable grey lift in dark regions or muted, dusty accents trending toward `r10` sedation (or conversely, uncontrolled neon bloom undermining _shibui_ craft).
- **0–9 (BLOCKER):** Flat, lifted grey/slate wash (`r10` regression, `blackPoint > 0.06`), desaturated muddy palette (`accentSaturationP95 < 0.50`), or missing crimson/cyan structural light on `糸` / sound-avenue frames.

### Dimension 4 — Legibility & Spatial Hierarchy (`0–20`)

> **Core question:** Is every kanji unmistakable at both `1440×900` desktop and `390×844` phone without crowding, clipping, overflow, or duplicate glyphs?

Check every kanji across all views at desktop and mobile viewports:

- **18–20:** Effortless eye scan from hero glyph to readings to context; Gear 1 primary kanji `>= 28px`, Gear 2 monoliths `>= 64px`, interactive kanji `>= 18px`; crisp stroke legibility in both light and dark looks; `0px` horizontal overflow (`<= 1px`); zero overlapping nodes, zero clipped characters, and strictly unique kanji across all recall choice buttons.
- **14–17:** All size floors and overflow limits pass cleanly; minor visual density on `390×844` mobile that still reads reliably.
- **10–13:** Tight margins, cramped buttons, weak contrast on secondary readings, or awkward reflow on `390×844` mobile.
- **0–9 (BLOCKER):** Any horizontal overflow, overlapping primary nodes, clipped/truncated kanji, duplicate kanji in choice buttons, or kanji falling below size floors (`28px` / `64px` / `18px`).

### Dimension 5 — Zero Engineering Leakage (`0–20`)

> **Core question:** Is every visible learner screen 100% free of internal IDs, engineering terminology, legalistic disclaimers, and broken-loader stubs?

Inspect all visible text (excluding collapsed `<details>` such as `Sources`) across Gear 1 and Gear 2:

- **18–20:** Every word visible to the learner belongs to the Japanese language or calm, natural editorial guidance. Zero raw DB/asset IDs (`kvg:`, `kanjivg-`, `example-shard-`, `words · /words/`), zero internal product/scheduler jargon (`GEAR 1`, `GEAR 2`, `FSRS`), zero defensive test-spec prose, zero error fallback stubs, and audio starts visibly silent/off.
- **14–17:** Zero banned tokens or engineering IDs; one or two stiff or overly mechanical microcopy phrases could be warmer and more concise.
- **10–13:** Awkward meta-UI labels or builder-facing phrasing still leaks onto learner chrome without tripping a banned token.
- **0–9 (BLOCKER):** Any banned substring, raw asset key, `FSRS` / `GEAR 1` / `GEAR 2` label, legalistic disclaimer outside `Sources`, loader error text, or audio defaulting to ON.

---

## 4. Copy-Paste Fable 5.2 Hostile Critic Prompt

Use this exact prompt when invoking **Fable 5.2** (or another independent multimodal critic model) in a fresh context with the Playwright screenshots, `batch-r5` reference frames, `r10` rejected frame, and `taste-lint-report.json` attached:

```text
You are an independent, hostile Design Critic for Bunki (分岐), operating in a fresh context with zero allegiance to the builder.

Your job is to inspect the attached Playwright screenshots (desktop 1440x900 and mobile 390x844 across Gear 1 and Gear 2) side-by-side against:
1. DESIGN-LAW.md (the permanent visual and learning law)
2. design/canon/life-metrics.json (quantitative thresholds)
3. design/canon/CRITIC-RUBRIC.md (scoring contract and automatic blocker triggers)
4. design/target/README.md and its stills — the TRUE visual bar for every screen (the batch-r5 frames 1-towers.jpg, 2-unravel.jpg, 3-avenue.jpg are an earlier bar, for Gear 2 world scenes only)
5. The r10 reference frame (A1-towers.jpg) — the EXPLICITLY REJECTED sedated grey regression

Be adversarial. Do NOT accept "looks good enough" or "passes unit tests." Actively hunt for:
- Miro/SaaS card boxes or borders wrapping Gear 2 monoliths instead of inhabited letters in atmospheric space
- Lifted grey sedation (r10 drift) or washed-out crimson/cyan accents
- Crowded, clipped, overlapping, or overflowing 390x844 phone layouts
- Duplicate kanji in recall buttons or sub-floor kanji typography
- Broken [new] doors, repeated component breakdowns, or inline citation/disclaimer clutter in Gear 1
- Any leaked internal IDs (kvg:, kanjivg-, example-shard-, words · /words/), internal jargon (GEAR 1, GEAR 2, FSRS), legalistic disclaimers outside collapsed Sources, or audio defaulting to ON

Return ONLY the structured critique using the exact output format below.
```

---

## 5. Required Structured Output Format

The critic **must** emit this exact top-level structure so automated tooling and human reviewers can parse verdicts consistently:

```markdown
SCORE: <0-100>
VERDICT: <PASS | FIX | BLOCKER>

## Dimension Scores

1. Inhabited-Letter Materiality vs. Miro Boxes: <0-20>/20
2. Dual-Gear Discipline: <0-20>/20
3. Life vs. Sedation (batch-r5 vs r10): <0-20>/20
4. Legibility & Spatial Hierarchy: <0-20>/20
5. Zero Engineering Leakage: <0-20>/20

## Automatic Blocker Check

- Triggered blockers: <NONE | bullet list naming exact screenshot + offending element/text/metric>

## Findings (Ordered by Severity)

- [BLOCKER | FIX | POLISH] `<screenshot-filename>` — <Concrete visual/copy observation> -> <Exact repair required>

## Side-by-Side Canon Comparison

- vs. `batch-r5` (`1-towers`, `2-unravel`, `3-avenue`): <2-3 direct sentences on shadow depth, materiality, and light tension>
- vs. rejected `r10` (`A1-towers`): <1-2 direct sentences confirming whether any grey sedation crept in>
```
