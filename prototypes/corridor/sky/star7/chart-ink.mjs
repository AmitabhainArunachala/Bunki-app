export const nightInk = `
/* Bunki star7 chart ink — night instrument by default, paper by day. */
.nc-chart {
  --nc-mark: var(--sky-mark, #c99a50);
  --nc-ink: #eee5d2;
  --nc-ink-strong: #fff7e6;
  --nc-dim: #b8b09e;
  --nc-caption-ink: #d3cbb8;
  --nc-line: rgba(205, 166, 95, .38);
  --nc-line-soft: rgba(205, 166, 95, .16);
  --nc-surface-top: #1b2230;
  --nc-surface: #151b27;
  --nc-hover: rgba(230, 195, 124, .13);
  --nc-now: #c8553f;
  --nc-now-soft: rgba(200, 85, 63, .30);
  --nc-visit: #d3a653;
  --nc-visit-ink: #f2dbab;
  --nc-veil: #090e1a;
  --nc-pearl: #fff6ca;
  --nc-pick: #a9e4f3;
  --nc-marked: #ff856e;
  --nc-focus: #9fe6ff;
  --nc-shadow: rgba(0, 0, 0, .45);
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  color: var(--nc-ink);
  font-family: "Shippori Mincho B1", "Hiragino Mincho ProN", "Noto Serif JP", "Yu Mincho", serif;
  font-size: 1rem;
  font-style: normal;
  font-weight: 400;
  font-variant: normal;
  line-height: 1.45;
  letter-spacing: normal;
  word-spacing: normal;
  text-transform: none;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

.nc-chart,
.nc-chart *,
.nc-chart *::before,
.nc-chart *::after { box-sizing: border-box; }

.nc-chart[hidden],
.nc-chart [hidden] { display: none !important; }

.nc-bar {
  position: absolute;
  left: calc(12px + env(safe-area-inset-left));
  top: calc(68px + env(safe-area-inset-top));
  z-index: 3;
  width: auto;
  max-width: min(440px, calc(100% - 90px));
  display: flex;
  align-items: stretch;
  padding: 0;
  /* Keep the city visible through the instrument. */
  background: transparent;
  border: none;
  text-shadow: 0 1px 3px var(--nc-veil), 0 0 8px var(--nc-veil);
  pointer-events: none;
}
.nc-chart[data-ground="paper"] .nc-bar {
  text-shadow: 0 1px 4px #fff6da, 0 0 6px #fff6da;
}

.nc-map {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 4px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--nc-ink-strong);
  text-shadow: inherit;
  font: 500 .9375rem/1.25 "Hiragino Sans", "Noto Sans JP", system-ui, -apple-system, "Segoe UI", sans-serif;
  text-align: start;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}

.nc-compass {
  position: relative;
  flex: none;
  width: 20px;
  height: 20px;
  color: var(--nc-mark);
  border: 1px solid;
  border-block-color: transparent;
  border-radius: 50%;
  transform: rotate(26deg);
  filter: drop-shadow(0 1px 2px var(--nc-veil));
}
.nc-compass::before, .nc-compass::after {
  content: "";
  position: absolute;
  inset: -3px 5px;
  background: currentColor;
  clip-path: polygon(50% 0,100% 50%,50% 100%,0 50%);
}
.nc-compass::after {
  background: var(--nc-ink-strong);
  clip-path: polygon(50% 0,50% 50%,0 50%);
}
.nc-chart[data-ground="paper"] .nc-compass { filter: none; }
.nc-chart[data-valley="0"] .nc-map > .nc-tally { display: none; }

.nc-map[lang="ja"] .nc-map-title { font-size: max(18px, 1rem); }

.nc-map-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nc-tally {
  flex: none;
  color: var(--nc-dim);
  font-size: .8125rem;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.nc-prior {
  flex: none;
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 0;
  border: 0;
  border-inline-start: 1px solid var(--nc-line-soft);
  border-radius: 0;
  background: transparent;
  color: var(--nc-ink);
  text-shadow: inherit;
  font: 1.25rem/1 system-ui, -apple-system, "Segoe UI", sans-serif;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}

.nc-map:hover,
.nc-prior:hover,
.nc-close:hover,
.nc-regions button:hover,
.nc-row:hover { background-color: var(--nc-hover); }

.nc-caption {
  position: absolute;
  left: calc(12px + env(safe-area-inset-left));
  top: calc(116px + env(safe-area-inset-top));
  z-index: 3;
  max-width: min(58ch, calc(100% - 90px));
  margin: 0;
  color: var(--nc-caption-ink);
  font-size: .875rem;
  line-height: 1.45;
  letter-spacing: .015em;
  text-wrap: pretty;
  text-shadow: 0 1px 2px rgba(4, 7, 13, .9);
  pointer-events: none;
}

.nc-rose {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}


/* Each destination is a live Japanese label projected with its family.
   Keep focus, selection and a sighted touch target on the same point. */
.nc-chart[data-valley="1"] .nc-rose {
  background: transparent;
  overflow: hidden;
}
.nc-chart[data-valley="1"] .nc-pin {
  place-content: center;
  justify-items: center;
  gap: 4px;
  font-weight: 500;
  color: #d3dfec;
  text-shadow: 0 2px 3px #060c17, 0 0 8px #081329, 0 0 15px #081329;
  background-color: transparent;
}
.nc-chart[data-valley="1"] .nc-pin:hover { background: transparent; color: #ffda97; }
.nc-chart[data-valley="1"] .nc-pin[aria-pressed="true"],
.nc-chart[data-valley="1"] .nc-pin[data-preview="1"] { color: #ffe4ae; }
.nc-chart[data-valley="1"] .nc-pin[aria-pressed="true"]::after,
.nc-chart[data-valley="1"] .nc-pin[data-preview="1"]::after {
  width: 14px;
  height: 1px;
  top: auto;
  bottom: -3px;
  left: calc(50% - 7px);
  background: currentColor;
  border: 0;
  clip-path: none;
}
.nc-origin-sign { font: 500 24px/1.1 "Shippori Mincho B1", serif; }
.nc-origin-name { font: 500 14px/1.2 system-ui, sans-serif; }
@media (max-width: 520px) {
  .nc-chart[data-valley="1"] .nc-tally, .nc-chart[data-valley="1"] .nc-compass { display: none; }
  .nc-chart[data-valley="1"] .nc-map { gap: .36rem; font-size: 14px; }
}
.nc-summit { white-space: nowrap; line-height: 1; pointer-events: none; }
.nc-place { pointer-events: none; white-space: nowrap; letter-spacing: .025em; font: 500 13px/1.15 system-ui,sans-serif; }
.nc-place[lang="ja"] { font-family: inherit; font-size: 18px; line-height: 1.1; }
.nc-pin[data-named="0"] .nc-place { display: none; }
.nc-chart[data-valley="1"] .nc-bar {
  background: transparent;
  color: var(--nc-ink-strong);
  border: none;
  box-shadow: none;
  text-shadow: 0 1px 8px var(--nc-veil);
}
.nc-chart[data-valley="1"] .nc-map { padding-inline: 5px 10px; }
.nc-chart[data-valley="1"] .nc-tally { font-size: .8rem; }
.nc-chart[data-valley="1"] .nc-caption {
  max-width: min(320px, calc(100% - 92px)); color: var(--nc-ink-strong);
  background: none;
  padding: 0 5px; box-shadow: none;
  text-shadow: 0 1px 4px var(--nc-veil), 0 1px 8px var(--nc-veil);
}
.nc-chart .nc-caption {
  font-size: max(18px, .875rem);
  line-height: 1.34;
  background: var(--nc-surface);
  color: var(--nc-ink-strong);
  overflow-wrap: anywhere;
}

/* A single passive caption remains part of the sky's existing heading mask.
   Keep its longest full example between the level track and the tool rail. */
.nc-chart .nc-caption[data-seated="1"] {
  left: calc(56px + env(safe-area-inset-left, 0px));
  width: min(230px, calc(100% - 126px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
  text-align: start;
  background: transparent;
  text-shadow: 0 0 3px var(--nc-veil), 0 0 7px var(--nc-veil);
  text-wrap: balance;
}
.nc-example {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 3px 9px;
  margin-block-start: 4px;
  letter-spacing: normal;
}
.nc-spelling {
  font: 600 28px/1.2 "Shippori Mincho B1", "Hiragino Mincho ProN", serif;
  white-space: nowrap;
}
.nc-member {
  color: var(--nc-pearl);
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
  text-decoration-skip-ink: none;
}
.nc-reading {
  font: 500 15px/1.2 "Hiragino Sans", system-ui, sans-serif;
  white-space: nowrap;
  color: var(--nc-ink);
}

.nc-engraving {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.nc-pin {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  width: 44px;
  height: 44px;
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 0;
  appearance: none;
  border: 0;
  border-radius: 3px;
  background: transparent;
  text-shadow: 0 0 2px var(--nc-veil), 0 0 4px var(--nc-veil), 0 0 9px var(--nc-veil);
  color: var(--nc-ink-strong);
  font-family: "Shippori Mincho B1", "Hiragino Mincho ProN", "Noto Serif JP", "Yu Mincho", serif;
  font-size: 28px;
  font-weight: 500;
  line-height: 1;
  display: grid;
  place-items: center;
  isolation: isolate;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}

/* Leave the full 44px hit area intact. The sign is printed on the
   continuous field, with a gold accent at the origin, a point on any
   visited chapter and a double line on a different chapter in preview. */
.nc-pin[data-seen="1"]::before {
  content: "";
  position: absolute;
  top: 6px;
  right: 3px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--nc-visit-ink);
  pointer-events: none;
}
.nc-pin[aria-pressed="true"] { font-weight: 700; }
.nc-pin[data-preview="1"] { font-weight: 700; }
@media (forced-colors: none) {
  .nc-pin[data-preview="1"] { color: var(--nc-pick); }
}
.sky.grabbing .nc-pin { cursor: grabbing; }
.nc-pin[aria-pressed="true"]::after,
.nc-pin[data-preview="1"]::after {
  content: "";
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 3px;
  height: 3px;
  background: var(--nc-visit-ink);
  pointer-events: none;
}
.nc-pin[aria-pressed="true"]::after {
  clip-path: polygon(0 52%, 21% 13%, 80% 0, 100% 54%, 61% 94%, 10% 100%);
}
.nc-pin[data-preview="1"]::after {
  background: transparent;
  border-block: 1px solid var(--nc-pick);
  height: 4px;
}
.nc-chart .nc-pin:focus-visible { outline-offset: -2px; }
.nc-chart[data-ground="paper"] {
  --nc-veil: #faf2db;
  --nc-visit-ink: #884306;
  --nc-marked: #a53627;
  --nc-pearl: #2d3855;
  --nc-pick: #175267;
  --nc-mark: var(--sky-mark, #966b26);
  --nc-ink: #2b2217;
  --nc-ink-strong: #17120c;
  --nc-dim: #625440;
  --nc-caption-ink: #443a2a;
  --nc-line: rgba(92, 64, 27, .42);
  --nc-line-soft: rgba(92, 64, 27, .20);
  --nc-surface-top: #fbf4e4;
  --nc-surface: #eee2c8;
  --nc-hover: rgba(106, 72, 26, .10);
  --nc-now: #a53627;
  --nc-now-soft: rgba(153, 47, 34, .24);
  --nc-visit: #b7852c;
  --nc-focus: #0b4b63;
  --nc-shadow: rgba(41, 29, 13, .24);
}

.nc-chart[data-ground="paper"] .nc-caption { text-shadow: none; }

.ui:has(.trail.on) .nc-bar {
  top: calc(98px + env(safe-area-inset-top));
}

.ui:has(.trail.on) .nc-caption {
  top: calc(146px + env(safe-area-inset-top));
}


/* On short screens the upper end of the level track (left 56px when
   active) rises into the chart title. Its screen coordinate is .27H.
   Clear the track even when the trail has lowered the title. */
@media (max-height: 600px) {
  .nc-bar, .nc-caption {
    left: calc(60px + env(safe-area-inset-left, 0px));
    max-width: min(440px, calc(100% - 138px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
  }
}

/* On a narrow phone the base chart can share a row with the family.
   Stay above the level rail. A raised trail retains the normal inset. */
@media (max-width: 360px) and (min-height: 540px) {
  .ui:not(:has(.trail.on)) .nc-chart[data-valley="0"] .nc-bar {
    left: calc(12px + env(safe-area-inset-left, 0px));
    top: calc(58px + env(safe-area-inset-top, 0px));
  }
}

/* The panorama is opaque. The host's navigation, keyboard focus and trail
   must remain above it, including during the transition out of All. */
.ui:has(.nc-chart[data-valley="1"]:not([hidden])) :is(.tools,.trail.on) { z-index: 6; }
.ui:has(.nc-chart[data-valley="1"]:not([hidden])) .tools:not([data-views]) button:not([aria-pressed="true"]) .nm { opacity: 0; }
.nc-chart[data-valley="1"][data-low="1"] .nc-caption {
  position:absolute; width:1px; height:1px; overflow:hidden; white-space:nowrap; clip-path:inset(50%);
}
.nc-chart[data-valley="1"][data-low="1"] .nc-bar {
  /* Share the upper row with the host's 44px menu and search controls. */
  top: calc(14px + env(safe-area-inset-top)); left: calc(58px + env(safe-area-inset-left));
  max-width: min(440px, calc(50% - 84px - env(safe-area-inset-left, 0px)));
}
.nc-chart[data-valley="1"][data-low="1"] .nc-map { padding-inline: 4px; gap: 4px; }
@media (max-width: 455px) {
  .nc-chart[data-valley="1"][data-low="1"] .nc-bar {
    top: calc(60px + env(safe-area-inset-top, 0px));
    max-width: calc(100% - 136px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px));
  }
  .ui:has(.trail.on) .nc-chart[data-valley="1"][data-low="1"] .nc-bar {
    top: calc(98px + env(safe-area-inset-top, 0px));
  }
}
.nc-chart[data-valley="1"][data-low="1"] :is(.nc-compass,.nc-tally,.nc-origin-name) { display:none; }
.nc-chart[data-valley="1"] .nc-caption .nc-example {
  display:inline-flex; margin:0 0 0 9px; align-items:baseline; gap:6px; vertical-align:baseline;
  padding-inline-start:10px; border-inline-start:1px solid var(--nc-line);
}
@media(max-width:620px) {
  .nc-chart[data-valley="1"] .nc-caption { top:calc(110px + env(safe-area-inset-top)); line-height:1.2; }
  .nc-chart[data-valley="1"] .nc-caption .nc-example { margin-left:6px; }
  .nc-chart[data-valley="1"] .nc-caption .nc-reading { font-size:13px; }
  .ui:has(.trail.on) .nc-chart[data-valley="1"] .nc-caption { top:calc(140px + env(safe-area-inset-top)); }
}

.nc-sheet {
  --nc-sheet-ink: #241c12;
  --nc-sheet-muted: #5a4b36;
  --nc-sheet-line: rgba(102, 70, 28, .34);
  --nc-sheet-gold: #9b6a25;
  --nc-sheet-now: #982f22;
  --nc-sheet-fill: #f0e5cd;
  --nc-sheet-field: #fbf5e7;
  --nc-hover: rgba(106, 72, 26, .09);
  --nc-focus: #0b4b63;
  width: min(32rem, calc(100vw - 16px));
  max-width: calc(100vw - 16px - env(safe-area-inset-left) - env(safe-area-inset-right));
  max-height: 85vh;
  max-height: min(85dvh, calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px));
  margin: auto;
  padding: 0;
  border: 0;
  border-top: 1px solid var(--nc-sheet-gold);
  border-radius: 2px;
  background-color: var(--nc-sheet-fill);
  background-image:
    radial-gradient(ellipse at 22% -10%, rgba(255, 250, 233, .85), transparent 58%),
    radial-gradient(ellipse at 82% 108%, rgba(128, 91, 40, .10), transparent 55%),
    repeating-linear-gradient(0deg, rgba(96, 68, 30, .032) 0 1px, transparent 1px 3px);
  color: var(--nc-sheet-ink);
  text-align: start;
  color-scheme: light;
  box-shadow: 0 24px 70px rgba(3, 6, 12, .60);
  overflow: hidden;
  overscroll-behavior: contain;
  pointer-events: auto;
  font-family: "Shippori Mincho B1", "Hiragino Mincho ProN", "Noto Serif JP", "Yu Mincho", serif;
  font-size: 1rem;
  font-style: normal;
  font-weight: 400;
  font-variant: normal;
  line-height: 1.45;
  letter-spacing: normal;
  word-spacing: normal;
  text-transform: none;
}

.nc-sheet[open] {
  display: flex;
  flex-direction: column;
  height: min(85dvh, 46rem);
}

.nc-sheet:not([open]) { display: none; }

.nc-sheet::backdrop {
  background: radial-gradient(ellipse at 50% 18%, rgba(31, 25, 15, .52), rgba(4, 7, 14, .88) 70%);
}

.nc-panel {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: clamp(8px, 2.5vw, 12px);
  padding: clamp(12px, 3.6vw, 20px);
}

.nc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: .75rem;
}

.nc-head,
.nc-find,
.nc-regions { flex: none; }

.nc-head h2 {
  margin: 0;
  min-width: 0;
  font-size: 1.125rem;
  line-height: 1.3;
  font-weight: 600;
  letter-spacing: .04em;
  overflow-wrap: anywhere;
}

.nc-close {
  flex: none;
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--nc-sheet-line);
  border-radius: 2px;
  background: transparent;
  color: var(--nc-sheet-ink);
  font: 1.375rem/1 "Hiragino Sans", "Noto Sans JP", system-ui, -apple-system, "Segoe UI", sans-serif;
  cursor: pointer;
}

.nc-find { display: block; margin: 0; }

.nc-query {
  display: block;
  width: 100%;
  min-height: 44px;
  margin: 0;
  padding: .55rem .7rem;
  border: 1px solid var(--nc-sheet-line);
  border-radius: 2px;
  background: var(--nc-sheet-field);
  color: var(--nc-sheet-ink);
  font-family: "Hiragino Sans", "Noto Sans JP", system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 1rem;
  line-height: 1.3;
}

.nc-query::placeholder { color: #675740; opacity: 1; }

.nc-regions {
  display: flex;
  gap: 0;
  min-height: 44px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  border-top: 1px solid var(--nc-sheet-line);
  border-bottom: 1px solid var(--nc-sheet-line);
  touch-action: pan-x;
  scrollbar-width: thin;
}

.nc-regions button {
  flex: 0 0 auto;
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 0 .55rem;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--nc-sheet-muted);
  font-family: "Hiragino Sans", "Noto Sans JP", system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: max(18px, 1.125rem);
  line-height: 1.2;
  cursor: pointer;
}

.nc-regions button[aria-pressed="true"] {
  color: var(--nc-sheet-ink);
  border-bottom-color: var(--nc-sheet-now);
}

.nc-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y pinch-zoom;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-gutter: stable;
  scrollbar-color: var(--nc-sheet-line) transparent;
}

.nc-list h3 {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0;
  padding: .55rem 0 .4rem;
  background: var(--nc-sheet-fill);
  border-bottom: 1px solid var(--nc-sheet-line);
  color: var(--nc-sheet-muted);
  font-size: .875rem;
  line-height: 1.3;
  font-weight: 600;
  letter-spacing: .12em;
}

.nc-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: baseline;
  gap: .35rem .75rem;
  width: 100%;
  min-height: 44px;
  margin: 0;
  padding: .5rem 0;
  border: 0;
  border-bottom: 1px solid var(--nc-sheet-line);
  border-radius: 0;
  background: transparent;
  color: inherit;
  font-family: "Hiragino Sans", "Noto Sans JP", system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 1rem;
  line-height: 1.35;
  text-align: start;
  cursor: pointer;
}

.nc-glyph {
  font-family: "Shippori Mincho B1", "Hiragino Mincho ProN", "Noto Serif JP", "Yu Mincho", serif;
  font-size: max(28px, 1.75rem);
  font-weight: 500;
  line-height: 1.15;
  white-space: normal;
  overflow-wrap: anywhere;
}

.nc-mini {
  display: block;
  min-width: 0;
  color: var(--nc-sheet-muted);
  font-size: max(18px, 1.125rem);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.nc-row .nc-tally {
  justify-self: end;
  max-width: 6.5rem;
  color: var(--nc-sheet-muted);
  font-size: max(18px, 1.125rem);
  line-height: 1.2;
  text-align: end;
  white-space: normal;
  overflow-wrap: anywhere;
}

.nc-chart :focus-visible {
  outline: 3px solid var(--nc-focus);
  outline-offset: 3px;
}

.nc-regions button:focus-visible,
.nc-row:focus-visible { outline-offset: -3px; }

@media (max-width: 22rem) {
  .nc-row { grid-template-columns: auto minmax(0, 1fr); }
  .nc-row .nc-tally {
    grid-column: 2;
    justify-self: start;
    max-width: 100%;
    text-align: start;
  }
}

@media (prefers-reduced-motion: reduce) {
  .nc-chart,
  .nc-chart * {
    scroll-behavior: auto !important;
    animation: none !important;
    transition: none !important;
  }
}

@media (max-height: 479px) {
  .nc-sheet {
    max-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 8px);
  }
  .nc-sheet[open] {
    display: block;
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y pinch-zoom;
  }
  .nc-list {
    overflow: visible;
    max-height: none;
    touch-action: auto;
    overscroll-behavior: auto;
  }
  .nc-list h3 { position: static; }
}

@media (forced-colors: active) {
  .nc-bar,
  .nc-pin,
  .nc-sheet,
  .nc-query {
    background: Canvas;
    background-image: none;
    color: CanvasText;
    border-color: CanvasText;
    box-shadow: none;
  }
  .nc-pin::before,
  .nc-pin::after, .nc-compass { display: none; }
  .nc-chart .nc-map, .nc-chart .nc-prior {
    color: ButtonText;
    background: ButtonFace;
    border: 1px solid ButtonText;
    text-shadow: none;
  }
  .nc-chart .nc-caption[data-seated="1"], .nc-origin, .nc-pin {
    color: CanvasText;
    background: Canvas;
    text-shadow: none;
  }
  .nc-pin[data-seen="1"] { border: 2px dotted CanvasText; }
  .nc-pin[data-preview="1"] { border-bottom: 4px double Highlight; }
  .nc-engraving { display: none; }
  .nc-pin[aria-pressed="true"],
  .nc-regions button[aria-pressed="true"] {
    border-color: Highlight;
    outline: 3px solid Highlight;
    outline-offset: 2px;
    color: CanvasText;
    box-shadow: none;
  }
  .nc-mini,
  .nc-row .nc-tally,
  .nc-tally,
  .nc-list h3 { color: CanvasText; }
  .nc-query::placeholder { color: CanvasText; }
  .nc-chart :focus-visible { outline: 3px solid Highlight; }
  .nc-sheet::backdrop { background: Canvas; }
}

/* The live word branches set their own room under a narrow word; the native word controls keep
   their place behind them, at a size a thumb can still find, and their hint steps aside. */
@media (max-width: 899px) {
  .ui .cap.wvcap .act {
    flex: 1 1 0;
    min-width: 0;
    min-height: 44px;
    align-self: stretch;
    padding-block: 5px;
    padding-inline: 2px;
    margin-top: 5px;
    font-size: 13px;
    letter-spacing: .01em;
    line-height: 1.3;
    white-space: normal;
    text-wrap: balance;
    overflow-wrap: anywhere;
    max-width: 100%;
  }
  .ui .cap.wvcap > div:last-child {
    width: 100%;
    max-width: 100%;
    gap: 5px !important;
    flex-wrap: nowrap !important;
  }
  .ui .cap.wvcap .act:focus-visible {
    outline: 2px solid var(--nc-focus, Highlight);
    outline-offset: 2px;
  }
  .ui .cap.wvcap .mk { font-size: 14px; }
  .ui .cap.wvcap .cx { margin-top: 6px; }
  [data-word-branches="on"] .hint { display: none; }
}
`;
