# Bunki Design Canon & Executable Taste Harness

> **Look: replaced on 2026-12-22.** The visual target is [`design/target/README.md`](../target/README.md). The `batch-r5` thresholds below are an earlier bar. They still run as automated checks on the world scenes (Gear 2) until the owner replaces them.

This directory holds the machine-readable thresholds and independent vision-critic rubric that enforce `DESIGN-LAW.md` across both **Gear 1** (calm book-like Reading, Dictionary, and SRS) and **Gear 2** (spatial World / Dive Mode via `/?sky=1` and the Living World modal).

## Files in This Directory

| File                | Role                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `life-metrics.json` | Single source of truth for quantitative `batch-r5` vs. `r10` pixel life metrics, kanji legibility floors, overflow limits, and the hard anti-slop banned-substring list.                                               |
| `CRITIC-RUBRIC.md`  | Hostile independent Design Critic prompt, 5-dimension scoring rubric (`0–100`), `PASS` / `FIX` / `BLOCKER` contract, and automatic blocker triggers for **Fable 5.2** (or any fresh-context multimodal vision critic). |

## Two-Model Studio Verification Loop

1. **Automated Taste Lint Gate (`scripts/taste-lint.mjs`):**
   Serves a built site locally over an ephemeral loopback port, drives headless Chromium at desktop (`1440×900`) and mobile (`390×844`), checks DOM/layout/copy/legibility/audio invariants, decodes raw PNG screenshot buffers in pure Node (`node:zlib`) across all 5 PNG scanline filters, and verifies `batch-r5` pixel life metrics directly against `design/canon/life-metrics.json`.
2. **Independent Vision Critic Gate (`design/canon/CRITIC-RUBRIC.md`):**
   A fresh-context vision critic (Fable 5.2) inspects the captured Playwright screenshots side-by-side with the `batch-r5` reference frames (`1-towers.jpg`, `2-unravel.jpg`, `3-avenue.jpg`), the rejected `r10` frame (`A1-towers.jpg`), and `taste-lint-report.json`, emitting a `SCORE (0–100)` and `VERDICT (PASS / FIX / BLOCKER)`.

## Quantitative `batch-r5` vs. `r10` Life Thresholds

| Metric                                                               | Threshold (`life-metrics.json`) | `batch-r5` Canon | Rejected `r10` | Why It Exists                                                                   |
| -------------------------------------------------------------------- | ------------------------------- | ---------------- | -------------- | ------------------------------------------------------------------------------- |
| `blackPoint` (5th-percentile Rec.709 luma)                           | `<= 0.06`                       | `~0.03–0.05`     | `~0.15`        | Rejects lifted grey fog and sedated dark washes.                                |
| `accentSaturationP95` (95th-percentile HSV sat, luma `>= 0.08`)      | `>= 0.50`                       | `~0.76–0.84`     | `< 0.35`       | Ensures _shibui_ restraint preserves luminous tension instead of numbing color. |
| `vividCrimsonShare` (red/vermilion hue, `S >= 0.65`, `V >= 0.25`)    | `>= 0.0008`                     | `~0.05–0.10`     | near `0`       | Confirms living `糸` crimson thread energy on thread/unravel frames.            |
| `luminousCyanShare` (cyan hue `165°–215°`, `S >= 0.45`, `V >= 0.25`) | `>= 0.0005`                     | `~0.11–0.24`     | near `0`       | Confirms luminous cyan `戠` sound-avenue beam and open unravel cavity.          |

## Running the Harness & Unit Tests

```bash
# Unit tests for pure-Node PNG decoding, pixel life metrics, and banned-text scanner
npx vitest run tools/taste-lint.test.mjs

# Full Taste Lint gate (Gear 1 + Gear 2 via /?sky=1 and Living World)
node scripts/taste-lint.mjs --site <built-site-dir> --out <report-and-screenshots-dir> --only all

# Gear 1 only or Gear 2 only
node scripts/taste-lint.mjs --site <built-site-dir> --only gear1 --out <dir>
node scripts/taste-lint.mjs --site <built-site-dir> --only gear2 --out <dir>
```

The CLI writes `taste-lint-report.json` plus all desktop and mobile PNG screenshots to `--out` (when specified), prints a concise pass/blocker summary to stdout, and exits `0` **only** when zero `BLOCKER` findings occur.
