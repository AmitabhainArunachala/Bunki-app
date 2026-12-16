// BUNKI Unified Stroke-Order Player & Scoped Stroke Authority (Issue #79 / PR-6)
//
// Authority rules:
// - KanjiVG (`data/share_alike/strokes.json`, CC BY-SA 3.0, 109x109 viewBox) is
//   the SOLE stroke-order and stroke-geometry authority.
// - AnimCJK (`data/arphic_copyleft/animcjk/*.json`, Arphic Public License) is
//   STRICTLY gated by exact Unicode character-form membership in the canonical
//   `data/original/animcjk-equivalence.json` (`approved.has(ch)` — ZERO NFC/NFKC
//   folding, ZERO aliasing, ZERO caller bypass, ZERO shard fetches for unapproved characters).
// - Unstroked characters (outside KanjiVG) render an honest static missing state
//   (`MISSING_KANJIVG_MESSAGE`) with zero synthetic strokes.
// - Zero circular imports: this module imports NOTHING from `corridor.js` or
//   `modules/worlds.mjs`.

const STROKE_PLAYER_HERE = new URL('.', import.meta.url);
const DEFAULT_EQUIVALENCE_URL = new URL('../data/original/animcjk-equivalence.json', STROKE_PLAYER_HERE).href;
const STROKE_SVG_NS = 'http://www.w3.org/2000/svg';
const STROKE_STYLE_ATTR = 'data-bunki-stroke-player-css';

export const MISSING_KANJIVG_MESSAGE = 'この字の書き順はまだありません。';
export const STROKE_VIEWBOX_SIZE = 109;
export const STROKE_PLAYER_SPEEDS = Object.freeze({
  slow: 0.55,
  normal: 1.1,
  fast: 2.2,
});
export const STROKE_SPEED_PRESET_ORDER = Object.freeze(['slow', 'normal', 'fast']);

const STROKE_SPEED_LABELS = Object.freeze({
  slow: '緩',
  normal: '中',
  fast: '速',
});

let strokeAtlasCache = null;
let strokeAtlasPromise = null;
let strokeAtlasVersion = 0;
const strokeStartPointsCache = new Map();

let animcjkApprovedCache = null;
const animcjkApprovedCacheByUrl = new Map();
const animcjkApprovedPromiseByUrl = new Map();
const animcjkShardCache = new Map();

let strokeInkModulePromise = null;

/**
 * Return the exact single Unicode scalar string if `ch` consists of exactly one
 * valid Unicode scalar value (properly preserving astral-plane characters such
 * as U+20B9F `𠮟` without UTF-16 splitting or NFC/NFKC folding, and rejecting
 * lone UTF-16 surrogates U+D800..U+DFFF). Returns `null` otherwise.
 */
export function exactSingleGlyph(ch) {
  if (typeof ch !== 'string' || !ch) return null;
  const scalars = Array.from(ch);
  if (scalars.length !== 1) return null;
  const cp = scalars[0].codePointAt(0);
  if (typeof cp !== 'number' || (cp >= 0xd800 && cp <= 0xdfff)) return null;
  return scalars[0];
}

/**
 * Compute the 2-hex-digit AnimCJK shard ID using exact Unicode `codePointAt(0)`
 * (never UTF-16 surrogate unit lookup).
 */
export function animcjkShardId(ch) {
  const glyph = exactSingleGlyph(ch);
  if (!glyph || glyph !== ch) return null;
  const cp = glyph.codePointAt(0);
  if (typeof cp !== 'number') return null;
  return (cp % 16).toString(16).padStart(2, '0');
}

function normalizeAtlasMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.strokes && typeof raw.strokes === 'object' && !Array.isArray(raw.strokes)) {
    return raw.strokes;
  }
  return raw;
}

function readPreloadedStrokeAtlas() {
  const shared = normalizeAtlasMap(globalThis.__BUNKI_STROKE_ATLAS__);
  if (shared) return shared;
  const preloaded = globalThis.__CORRIDOR_DATA__;
  if (!preloaded || typeof preloaded !== 'object') return null;
  const candidate =
    preloaded['share_alike/strokes'] ??
    preloaded['data/share_alike/strokes.json'] ??
    preloaded.strokes;
  return normalizeAtlasMap(candidate);
}

function resolveDataUrl(relativePath, options = {}) {
  if (typeof options.url === 'string' && options.url) return options.url;
  if (options.baseUrl) {
    const base = String(options.baseUrl).endsWith('/')
      ? String(options.baseUrl)
      : `${String(options.baseUrl)}/`;
    return new URL(relativePath, base).href;
  }
  return new URL(`../${relativePath}`, STROKE_PLAYER_HERE).href;
}

function parseApprovedSet(manifest) {
  const set = new Set();
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.approved)) {
    return set;
  }
  for (const item of manifest.approved) {
    if (typeof item === 'string' && exactSingleGlyph(item) === item) {
      set.add(item);
    }
  }
  return set;
}

/**
 * Seed the singleton KanjiVG stroke atlas from an already-loaded runtime source
 * (such as Corridor boot's `D.strokes`) so downstream surfaces reuse it with
 * zero duplicate network fetches.
 */
export function primeStrokeAtlas(atlasData) {
  const map = normalizeAtlasMap(atlasData);
  if (!map) return null;
  strokeAtlasVersion += 1;
  strokeAtlasCache = map;
  strokeAtlasPromise = Promise.resolve(map);
  strokeStartPointsCache.clear();
  if (typeof globalThis !== 'undefined') {
    globalThis.__BUNKI_STROKE_ATLAS__ = map;
  }
  return map;
}

/**
 * Reset all singleton caches. Intended for deterministic unit testing.
 */
export function resetStrokePlayerCaches() {
  strokeAtlasVersion += 1;
  strokeAtlasCache = null;
  strokeAtlasPromise = null;
  strokeStartPointsCache.clear();
  animcjkApprovedCache = null;
  animcjkApprovedCacheByUrl.clear();
  animcjkApprovedPromiseByUrl.clear();
  animcjkShardCache.clear();
  strokeInkModulePromise = null;
  if (typeof globalThis !== 'undefined' && Object.prototype.hasOwnProperty.call(globalThis, '__BUNKI_STROKE_ATLAS__')) {
    delete globalThis.__BUNKI_STROKE_ATLAS__;
  }
}

/**
 * Load and cache the canonical KanjiVG stroke atlas (`data/share_alike/strokes.json`).
 * Concurrent callers share a single in-flight fetch; reuses Corridor's primed
 * boot atlas when present without making a duplicate request.
 */
export function loadStrokeAtlas(options = {}) {
  const direct = normalizeAtlasMap(options.atlas ?? options.data);
  if (direct) {
    if (options.cache !== false && options.fresh !== true && options.useCache !== false) {
      strokeAtlasVersion += 1;
      strokeAtlasCache = direct;
      strokeAtlasPromise = Promise.resolve(direct);
      strokeStartPointsCache.clear();
    }
    return Promise.resolve(direct);
  }

  const hasCustomUrl = typeof options.url === 'string' && options.url.length > 0;
  const bypassCache = options.fresh === true || options.useCache === false || hasCustomUrl;
  if (!bypassCache) {
    if (strokeAtlasCache) return Promise.resolve(strokeAtlasCache);
    if (strokeAtlasPromise) return strokeAtlasPromise;
    if (!options.fetch && !options.fetchImpl && !options.url && !options.baseUrl) {
      const preloaded = readPreloadedStrokeAtlas();
      if (preloaded) {
        strokeAtlasVersion += 1;
        strokeAtlasCache = preloaded;
        strokeAtlasPromise = Promise.resolve(preloaded);
        strokeStartPointsCache.clear();
        return strokeAtlasPromise;
      }
    }
  }

  const url = resolveDataUrl('data/share_alike/strokes.json', options);
  const fetcher = options.fetch || options.fetchImpl || globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return Promise.resolve({});
  }

  const fetchVersion = strokeAtlasVersion;
  const promise = Promise.resolve()
    .then(() => fetcher(url))
    .then((res) => (res && res.ok ? res.json() : null))
    .then((json) => {
      const map =
        json && typeof json === 'object' && json.strokes && typeof json.strokes === 'object'
          ? json.strokes
          : null;
      if (!map) {
        if (!bypassCache && strokeAtlasPromise === promise) strokeAtlasPromise = null;
        return !bypassCache && strokeAtlasCache ? strokeAtlasCache : {};
      }
      if (!bypassCache) {
        if (strokeAtlasPromise === promise && fetchVersion === strokeAtlasVersion) {
          strokeAtlasCache = map;
          strokeStartPointsCache.clear();
          return map;
        }
        return strokeAtlasCache || map;
      }
      return map;
    })
    .catch(() => {
      if (!bypassCache && strokeAtlasPromise === promise) strokeAtlasPromise = null;
      return !bypassCache && strokeAtlasCache ? strokeAtlasCache : {};
    });

  if (!bypassCache) strokeAtlasPromise = promise;
  return promise;
}

/**
 * Load and cache the canonical AnimCJK equivalence manifest
 * (`data/original/animcjk-equivalence.json`).
 * Always returns a fresh `Set<string>` copy of approved character forms so
 * callers cannot mutate the shared canonical approval cache. Caller-supplied
 * custom `url` fetches are never written to or read from the shared cache.
 */
export function loadAnimcjkEquivalence(options = {}) {
  const hasCustomUrl = typeof options.url === 'string' && options.url.length > 0;
  const bypassCache = options.fresh === true || options.useCache === false || hasCustomUrl;
  const url = resolveDataUrl('data/original/animcjk-equivalence.json', options);
  const isCanonicalDefault = !hasCustomUrl && url === DEFAULT_EQUIVALENCE_URL;

  if (!bypassCache) {
    const cached = animcjkApprovedCacheByUrl.get(url);
    if (cached) return Promise.resolve(new Set(cached));
    const pending = animcjkApprovedPromiseByUrl.get(url);
    if (pending) return pending.then((set) => new Set(set));
  }

  const fetcher = options.fetch || options.fetchImpl || globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return Promise.resolve(new Set());
  }

  const promise = Promise.resolve()
    .then(() => fetcher(url))
    .then((res) => (res && res.ok ? res.json() : null))
    .then((json) => {
      if (!json || typeof json !== 'object' || !Array.isArray(json.approved)) {
        if (!bypassCache && animcjkApprovedPromiseByUrl.get(url) === promise) {
          animcjkApprovedPromiseByUrl.delete(url);
        }
        return new Set();
      }
      const set = parseApprovedSet(json);
      if (!bypassCache && animcjkApprovedPromiseByUrl.get(url) === promise) {
        animcjkApprovedCacheByUrl.set(url, set);
        if (isCanonicalDefault) animcjkApprovedCache = set;
      }
      return set;
    })
    .catch(() => {
      if (!bypassCache && animcjkApprovedPromiseByUrl.get(url) === promise) {
        animcjkApprovedPromiseByUrl.delete(url);
      }
      return new Set();
    });

  if (!bypassCache) animcjkApprovedPromiseByUrl.set(url, promise);
  return promise.then((set) => new Set(set));
}

/**
 * Strict exact-codepoint membership check against an AnimCJK equivalence set.
 * NEVER applies NFC/NFKC normalization or variant aliasing; rejects multi-scalar
 * inputs and lone surrogates.
 */
export function isAnimcjkApproved(ch, approvedSet = animcjkApprovedCache) {
  if (!(approvedSet instanceof Set)) return false;
  const glyph = exactSingleGlyph(ch);
  if (!glyph || glyph !== ch) return false;
  return approvedSet.has(glyph);
}

/**
 * Load an AnimCJK brush glyph strictly gated by the canonical equivalence
 * manifest (`loadAnimcjkEquivalence`) FIRST.
 * If a caller also passes `options.approvedSet`, it is strictly intersected
 * with the canonical manifest and can NEVER broaden approval beyond it.
 * Unapproved characters return `null` immediately with ZERO shard fetches.
 */
export async function loadAnimcjkGlyph(ch, options = {}) {
  const glyph = exactSingleGlyph(ch);
  if (!glyph || glyph !== ch) return null;

  try {
    const canonicalApproved = await loadAnimcjkEquivalence({
      baseUrl: options.baseUrl,
      fetch: options.fetch,
      fetchImpl: options.fetchImpl,
      fresh: options.fresh,
      useCache: options.useCache,
    });
    if (!isAnimcjkApproved(glyph, canonicalApproved)) return null;
    if (options.approvedSet instanceof Set && !isAnimcjkApproved(glyph, options.approvedSet)) {
      return null;
    }

    const sid = animcjkShardId(glyph);
    if (!sid) return null;

    let shard = null;
    if (typeof options.fetchShard === 'function') {
      shard = await options.fetchShard(sid);
    } else {
      const bypassCache = options.fresh === true || options.useCache === false;
      const fetcher = options.fetch || options.fetchImpl || globalThis.fetch;
      if (typeof fetcher !== 'function') return null;

      const shardUrl = resolveDataUrl(`data/arphic_copyleft/animcjk/${sid}.json`, {
        baseUrl: options.baseUrl,
      });
      const cacheKey = `${options.baseUrl ? String(options.baseUrl) : 'default'}:${sid}`;

      const fetchOne = () =>
        Promise.resolve()
          .then(() => fetcher(shardUrl))
          .then((res) => (res && res.ok ? res.json() : null))
          .catch(() => null);

      if (bypassCache) {
        shard = await fetchOne();
      } else {
        if (!animcjkShardCache.has(cacheKey)) {
          const pending = fetchOne().then((data) => {
            if (!data) animcjkShardCache.delete(cacheKey);
            return data;
          });
          animcjkShardCache.set(cacheKey, pending);
        }
        shard = await animcjkShardCache.get(cacheKey);
      }
    }

    const entries = shard && typeof shard === 'object' ? shard.entries : null;
    if (!entries || typeof entries !== 'object') return null;
    if (!Object.prototype.hasOwnProperty.call(entries, glyph)) return null;
    const entry = entries[glyph];
    if (
      !entry ||
      typeof entry !== 'object' ||
      !Array.isArray(entry.strokes) ||
      !entry.strokes.length ||
      !Array.isArray(entry.medians) ||
      !entry.medians.length
    ) {
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

/**
 * Extract the starting (x, y) anchor from a KanjiVG SVG path command `M x,y...`.
 */
/**
 * Where a stroke's number stands. Two strokes that begin at one corner (門: 1 and 2, 5 and 6) would stack
 * their numbers, the later hiding the earlier: a number that would cover one already placed moves a little
 * way along its own stroke. Without path geometry (no browser) the start point is kept.
 */
function clearStrokeNumberSpot(pathEl, start, placed) {
  const crowded = (pt) => placed.some((other) => Math.hypot(other.x - pt.x, other.y - pt.y) < 7);
  if (!crowded(start) || typeof pathEl?.getPointAtLength !== 'function') return start;
  for (const along of [8, 12, 16]) {
    try {
      const pt = pathEl.getPointAtLength(along);
      if (Number.isFinite(pt?.x) && Number.isFinite(pt?.y) && !crowded(pt)) return { x: pt.x, y: pt.y };
    } catch {
      return start;
    }
  }
  return start;
}

export function extractStrokeStartPoint(d) {
  const m = /M\s*([+-]?\d*\.?\d+)[,\s]+([+-]?\d*\.?\d+)/i.exec(String(d || ''));
  if (!m) return null;
  return { x: parseFloat(m[1]), y: parseFloat(m[2]) };
}

function defaultStrokeAtlasSync() {
  if (strokeAtlasCache) return strokeAtlasCache;
  const preloaded = readPreloadedStrokeAtlas();
  if (preloaded) {
    strokeAtlasCache = preloaded;
    strokeAtlasPromise = Promise.resolve(preloaded);
    strokeStartPointsCache.clear();
    return strokeAtlasCache;
  }
  return null;
}

/**
 * Exact-character lookup of KanjiVG stroke paths (ZERO NFC/NFKC folding).
 */
export function getStrokePaths(ch, atlas = undefined) {
  const map = atlas === undefined ? defaultStrokeAtlasSync() : normalizeAtlasMap(atlas);
  if (!map) return null;
  const glyph = exactSingleGlyph(ch);
  if (!glyph || glyph !== ch) return null;
  if (!Object.prototype.hasOwnProperty.call(map, glyph)) return null;
  const paths = map[glyph];
  return Array.isArray(paths) && paths.length ? paths : null;
}

/**
 * Exact boolean predicate for KanjiVG stroke availability.
 */
export function hasKanjiVgStrokes(ch, atlas = undefined) {
  return Boolean(getStrokePaths(ch, atlas));
}

/**
 * Return numbered stroke start coordinates `[{ n, x, y }, ...]` for a KanjiVG glyph.
 */
export function getStrokeStartPoints(ch, atlas = undefined) {
  const map = atlas === undefined ? defaultStrokeAtlasSync() : normalizeAtlasMap(atlas);
  if (!map) return null;
  const glyph = exactSingleGlyph(ch);
  if (!glyph || glyph !== ch) return null;

  const useModuleCache = map === strokeAtlasCache;
  if (useModuleCache && strokeStartPointsCache.has(glyph)) {
    return strokeStartPointsCache.get(glyph);
  }
  const paths = getStrokePaths(glyph, map);
  if (!paths) {
    if (useModuleCache) strokeStartPointsCache.set(glyph, null);
    return null;
  }
  const pts = [];
  for (let i = 0; i < paths.length; i += 1) {
    const pt = extractStrokeStartPoint(paths[i]);
    if (pt) pts.push({ n: i + 1, x: pt.x, y: pt.y });
  }
  const result = pts.length ? pts : null;
  if (useModuleCache) strokeStartPointsCache.set(glyph, result);
  return result;
}

/**
 * Resolve speed input ('slow' | 'normal' | 'fast' | numeric multiplier) to
 * canonical preset, writing-room speed value, and rAF playback rate.
 */
export function resolveStrokeSpeed(speed = 'normal') {
  if (typeof speed === 'string' && Object.prototype.hasOwnProperty.call(STROKE_PLAYER_SPEEDS, speed)) {
    const value = STROKE_PLAYER_SPEEDS[speed];
    return { preset: speed, value, rate: value / STROKE_PLAYER_SPEEDS.normal };
  }
  const numeric = typeof speed === 'number' ? speed : Number(speed);
  if (Number.isFinite(numeric) && numeric > 0) {
    let preset = 'normal';
    let bestDiff = Infinity;
    for (const key of STROKE_SPEED_PRESET_ORDER) {
      const diff = Math.abs(STROKE_PLAYER_SPEEDS[key] - numeric);
      if (diff < bestDiff) {
        bestDiff = diff;
        preset = key;
      }
    }
    return { preset, value: numeric, rate: numeric / STROKE_PLAYER_SPEEDS.normal };
  }
  return { preset: 'normal', value: STROKE_PLAYER_SPEEDS.normal, rate: 1 };
}

/**
 * Detect `prefers-reduced-motion: reduce` (with explicit boolean override for tests).
 */
export function isReducedMotionPreferred(options = {}) {
  if (typeof options.reducedMotion === 'boolean') return options.reducedMotion;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  } catch {
    /* matchMedia unavailable */
  }
  return false;
}

/**
 * Resolve the authoritative glyph source for Tier 1 LBM rendering:
 * 1. KanjiVG is checked FIRST. If KanjiVG lacks the glyph, return `missing-kanjivg`
 *    (AnimCJK is NEVER consulted for unstroked kanji).
 * 2. Otherwise consult `loadAnimcjkGlyph` (strictly gated by the canonical manifest).
 */
export async function resolveLbmGlyphSource(ch, options = {}) {
  const glyph = exactSingleGlyph(ch);
  const atlas = await loadStrokeAtlas(options);
  const paths = glyph ? getStrokePaths(glyph, atlas) : null;
  if (!paths || !paths.length) {
    return {
      char: glyph || String(ch || ''),
      state: 'missing-kanjivg',
      glyphSource: 'none',
      paths: null,
      animcjkGlyph: null,
    };
  }
  const animcjkGlyph = await loadAnimcjkGlyph(glyph, options);
  return {
    char: glyph,
    state: 'ready',
    glyphSource: animcjkGlyph ? 'animcjk' : 'kanjivg',
    paths,
    animcjkGlyph,
  };
}

function ensureStrokePlayerStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.head.querySelector(`style[${STROKE_STYLE_ATTR}]`)) return;
  const style = document.createElement('style');
  style.setAttribute(STROKE_STYLE_ATTR, '1');
  style.textContent = `
.sp-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  height: 100%;
  color: var(--kp-ink, #1c1913);
}
.sp-stage {
  position: relative;
  width: 100%;
  height: 100%;
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  border-radius: 6px;
  background: var(--kp-paper, #f6f1e4);
  overflow: hidden;
}
.sp-stage.is-missing {
  aspect-ratio: auto;
  min-height: 88px;
  padding: 10px 8px;
}
.sp-ink-canvas,
.sp-ink-settled {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.sp-ink-settling {
  animation: sp-settle 600ms ease-out;
}
@keyframes sp-settle {
  from { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .sp-ink-settling { animation: none; }
}
.sp-svg {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  display: block;
}
.sp-root[data-tier-active="lbm"] .sp-svg .kp-stroke-ghosts,
.sp-root[data-tier-active="lbm"] .sp-svg .kp-stroke-inks,
.sp-root[data-tier-active="lbm-still"] .sp-svg .kp-stroke-ghosts,
.sp-root[data-tier-active="lbm-still"] .sp-svg .kp-stroke-inks {
  opacity: 0;
}
.sp-svg .kp-stroke-guide line {
  stroke: var(--kp-line-strong, rgba(28, 25, 19, 0.22));
  stroke-width: 0.9;
  opacity: 0.55;
}
.sp-svg .kp-stroke-ghosts path {
  fill: none;
  stroke: var(--kp-ink, #1c1913);
  stroke-width: 4.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.14;
}
.sp-svg .kp-stroke-inks path {
  fill: none;
  stroke: var(--kp-ink, #1c1913);
  stroke-width: 4.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sp-svg .kp-stroke-inks path.is-active-stroke {
  stroke: var(--kp-shu, #b63226);
  stroke-width: 5.4;
}
.sp-svg .kp-stroke-nums text {
  font: 700 8px/1 -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif;
  fill: var(--kp-shu, #b63226);
  paint-order: stroke;
  stroke: var(--kp-paper, #f6f1e4);
  stroke-width: 2px;
}
.sp-missing {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-align: center;
  padding: 6px;
}
.sp-missing-glyph {
  font: 600 40px/1.05 var(--kp-serif, "Shippori Mincho B1", "Hiragino Mincho ProN", serif);
  color: var(--kp-ink, #1c1913);
}
.sp-missing-msg {
  font: 500 12px/1.35 -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif;
  color: var(--kp-ink-soft, rgba(28, 25, 19, 0.72));
}
.sp-ctrls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.sp-ctrls[hidden] {
  display: none;
}
.sp-btn {
  min-height: 30px;
  padding: 0 9px;
  border-radius: 5px;
  border: 1px solid var(--kp-line-strong, rgba(28, 25, 19, 0.24));
  background: var(--kp-paper, #f6f1e4);
  color: var(--kp-ink, #1c1913);
  font: 600 12px/1 -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif;
  cursor: pointer;
}
.sp-btn:hover,
.sp-btn[aria-pressed="true"] {
  border-color: var(--kp-shu, #b63226);
  color: var(--kp-shu, #b63226);
}
.sp-counter {
  margin-left: auto;
  font: 600 12px/1 -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif;
  color: var(--kp-ink-soft, rgba(28, 25, 19, 0.72));
  font-variant-numeric: tabular-nums;
}
`;
  document.head.append(style);
}

function defaultWashiGround(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return c;
  const grad = g.createLinearGradient(0, 0, size * 0.85, size);
  grad.addColorStop(0, '#f6f0e1');
  grad.addColorStop(0.55, '#efe7d2');
  grad.addColorStop(1, '#e5d8ba');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function defaultInkSpec(strokes, customSpec, INK) {
  // A function is asked at paint time, so the ink follows the look the page wears now.
  const custom = typeof customSpec === 'function' ? customSpec(INK, strokes) : customSpec;
  const base = {
    pal: {
      mode: 0,
      low: [0.512, 0.448, 0.352],
      high: [0.16, 0.16, 0.24],
      sheen: [0.05, 0.055, 0.06],
    },
    wetScale: 1.0,
    still: '#1c1913',
    ground: (_r, size) => defaultWashiGround(size),
    gpuN: 1024,
    gl2Sim: 800,
  };
  return { ...base, ...(custom || {}), strokes };
}

/**
 * Mount the unified Bunki stroke-order player into `container`.
 *
 * Supports:
 * - Tier 0 rAF SVG stroke playback (Play/Pause, Replay, Step Prev/Next, Speed, Numbers)
 * - Live & initial `prefers-reduced-motion: reduce` static numbered snapshot (0 rAF loops)
 * - Honest `MISSING_KANJIVG_MESSAGE` state for unstroked kanji (0 synthetic strokes)
 * - Tier 1 `corridor-ink.js` LBM GPU brush rendering (`tier: 'lbm' | 'auto'`),
 *   strictly gated by the canonical `animcjk-equivalence.json` manifest, with
 *   clean `autoplay: false`, genuine `pause()`/`resume()`, and epoch-guarded switches.
 */
export function mountStrokePlayer(container, opts = {}) {
  if (!container) {
    throw new Error('mountStrokePlayer requires a DOM container element');
  }
  ensureStrokePlayerStyles();

  const tier = opts.tier === 'lbm' || opts.tier === 'auto' ? opts.tier : 'svg';
  const showControls = opts.controls !== undefined ? Boolean(opts.controls) : true;
  const reducedNumbersDefault =
    opts.showNumbersWhenReduced !== undefined ? Boolean(opts.showNumbersWhenReduced) : true;

  const reducedMql =
    typeof opts.reducedMotion !== 'boolean' &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  let activeChar = '';
  let activePaths = null;
  let activeAtlas = null;
  let showNumbers = isReducedMotionPreferred(opts)
    ? reducedNumbersDefault
    : Boolean(opts.showNumbers);
  let speedState = resolveStrokeSpeed(opts.speed ?? 'normal');

  let strokeState = 'idle'; // 'idle' | 'loading' | 'ready' | 'missing-kanjivg'
  let glyphSource = 'none'; // 'none' | 'kanjivg' | 'animcjk'
  let activeTier = 'svg'; // 'svg' | 'lbm' | 'lbm-still'
  let isPlaying = false;
  let currentStroke = 0;
  let destroyed = false;
  let loadToken = 0;
  let mqlAttached = false;

  // Tier 0 rAF state (monotonic virtual clock)
  let rafId = 0;
  let activeSvg = null;
  let activeNumG = null;
  let inkEls = [];
  let strokeLengths = [];
  let strokeDurations = [];
  let strokeStarts = [];
  let totalSpan = 0;
  let wallAnchor = 0;
  let virtualAnchor = 0;

  // Tier 1 LBM state
  let lbmHandle = null;
  let lbmCanvas = null;
  let settledCanvas = null; // the character at rest, over the brush's last frame once the writing is over
  let lbmPrepared = null; // { ch, paths, strokes, glyphSource, INK, token }
  let lbmState = 'idle'; // 'idle' | 'starting' | 'playing' | 'paused' | 'done'
  let lbmWantPlaying = false;
  let lbmStartInFlight = false;
  let lbmEngineEpoch = 0;

  // Build root DOM once
  const rootEl = document.createElement('div');
  rootEl.className = 'sp-root';
  const stageEl = document.createElement('div');
  stageEl.className = 'sp-stage';
  rootEl.append(stageEl);

  let ctrlsEl = null;
  let btnPlay = null;
  let btnReplay = null;
  let btnPrev = null;
  let btnNext = null;
  let btnSpeed = null;
  let btnNums = null;
  let counterEl = null;

  if (showControls) {
    ctrlsEl = document.createElement('div');
    ctrlsEl.className = 'sp-ctrls';

    btnPlay = document.createElement('button');
    btnPlay.type = 'button';
    btnPlay.className = 'sp-btn';
    btnPlay.dataset.spAct = 'toggle-play';
    btnPlay.textContent = '▶';
    btnPlay.setAttribute('aria-label', 'Play or pause stroke animation');

    btnReplay = document.createElement('button');
    btnReplay.type = 'button';
    btnReplay.className = 'sp-btn';
    btnReplay.dataset.spAct = 'replay';
    btnReplay.textContent = '↺';
    btnReplay.setAttribute('aria-label', 'Replay stroke order');

    btnPrev = document.createElement('button');
    btnPrev.type = 'button';
    btnPrev.className = 'sp-btn';
    btnPrev.dataset.spAct = 'prev';
    btnPrev.textContent = '‹';
    btnPrev.setAttribute('aria-label', 'Previous stroke');

    btnNext = document.createElement('button');
    btnNext.type = 'button';
    btnNext.className = 'sp-btn';
    btnNext.dataset.spAct = 'next';
    btnNext.textContent = '›';
    btnNext.setAttribute('aria-label', 'Next stroke');

    btnSpeed = document.createElement('button');
    btnSpeed.type = 'button';
    btnSpeed.className = 'sp-btn';
    btnSpeed.dataset.spAct = 'speed';
    btnSpeed.setAttribute('aria-label', 'Cycle stroke speed');

    btnNums = document.createElement('button');
    btnNums.type = 'button';
    btnNums.className = 'sp-btn';
    btnNums.dataset.spAct = 'toggle-numbers';
    btnNums.textContent = '順';
    btnNums.setAttribute('aria-label', 'Toggle stroke numbers');

    counterEl = document.createElement('span');
    counterEl.className = 'sp-counter';
    counterEl.dataset.spEl = 'counter';

    ctrlsEl.append(btnPlay, btnReplay, btnPrev, btnNext, btnSpeed, btnNums, counterEl);
    rootEl.append(ctrlsEl);
  }

  container.replaceChildren(rootEl);

  function reducedNow() {
    if (typeof opts.reducedMotion === 'boolean') return opts.reducedMotion;
    if (reducedMql) return Boolean(reducedMql.matches);
    return isReducedMotionPreferred(opts);
  }

  function cancelRaf() {
    if (rafId) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      rafId = 0;
    }
    isPlaying = false;
  }

  function dropSettled() {
    settledCanvas?.remove();
    settledCanvas = null;
  }

  /** The writing is over: the character at rest comes up over the brush's last frame, so the page ends as it opened.
   * Whatever goes wrong here, that last frame simply stays. */
  function settle(prep, inkCanvas) {
    dropSettled();
    try {
      if (!inkCanvas.isConnected) return;
      const still = document.createElement('canvas');
      still.className = reducedNow() ? 'sp-ink-settled' : 'sp-ink-settled sp-ink-settling';
      still.setAttribute('aria-hidden', 'true');
      prep.INK.paintStillFor(still, defaultInkSpec(prep.strokes, opts.inkSpec, prep.INK));
      inkCanvas.after(still);
      settledCanvas = still;
    } catch {
      /* the last frame stands */
    }
  }

  function stopLbm({ clearPrepared = false } = {}) {
    dropSettled();
    lbmEngineEpoch += 1;
    lbmStartInFlight = false;
    lbmWantPlaying = false;
    if (lbmHandle) {
      try {
        lbmHandle.stop();
      } catch {
        /* already stopped */
      }
      lbmHandle = null;
    }
    if (lbmCanvas) {
      try {
        lbmCanvas.remove();
      } catch {
        /* already removed */
      }
      lbmCanvas = null;
    }
    lbmState = 'idle';
    if (clearPrepared) lbmPrepared = null;
  }

  function syncNumberLayer() {
    if (!activeSvg || !activeNumG) return;
    if (showNumbers) {
      if (!activeNumG.parentNode) activeSvg.append(activeNumG);
    } else if (activeNumG.parentNode) {
      activeNumG.remove();
    }
  }

  function syncAttributes() {
    const reduced = reducedNow();
    const count = activePaths ? activePaths.length : 0;
    for (const target of [container, rootEl]) {
      target.dataset.strokeState = strokeState;
      target.dataset.glyphSource = glyphSource;
      target.dataset.reducedMotion = reduced ? '1' : '0';
      target.dataset.strokeCount = String(count);
      target.dataset.currentStroke = String(currentStroke);
      target.dataset.tierActive = activeTier;
      target.dataset.speed = speedState.preset;
    }
    if (ctrlsEl) {
      const hasPaths = strokeState === 'ready' && count > 0;
      ctrlsEl.hidden = !hasPaths;
      if (btnPlay) {
        btnPlay.textContent = isPlaying ? '❚❚' : '▶';
        btnPlay.disabled = reduced;
      }
      if (btnReplay) btnReplay.disabled = reduced;
      if (btnPrev) btnPrev.disabled = currentStroke <= 0;
      if (btnNext) btnNext.disabled = currentStroke >= count;
      if (btnSpeed) {
        btnSpeed.textContent = STROKE_SPEED_LABELS[speedState.preset] || '中';
        btnSpeed.dataset.speedPreset = speedState.preset;
        btnSpeed.disabled = reduced;
      }
      if (btnNums) {
        btnNums.setAttribute('aria-pressed', String(showNumbers));
      }
      if (counterEl) {
        counterEl.textContent = hasPaths ? `${currentStroke} / ${count}` : '';
      }
    }
    if (typeof opts.onStateChange === 'function') {
      opts.onStateChange(getState());
    }
  }

  function renderLoadingGlyph(ch) {
    cancelRaf();
    stopLbm({ clearPrepared: true });
    activeSvg = null;
    activeNumG = null;
    inkEls = [];
    stageEl.className = 'sp-stage';
    const span = document.createElement('span');
    span.className = 'kp-stroke-fallback sp-missing-glyph';
    span.lang = 'ja';
    span.textContent = ch;
    stageEl.replaceChildren(span);
    strokeState = 'loading';
    glyphSource = 'none';
    activeTier = 'svg';
    currentStroke = 0;
    syncAttributes();
  }

  function renderMissingKanjiVg(ch) {
    cancelRaf();
    stopLbm({ clearPrepared: true });
    activePaths = null;
    activeSvg = null;
    activeNumG = null;
    inkEls = [];
    strokeLengths = [];
    strokeDurations = [];
    strokeStarts = [];
    totalSpan = 0;

    stageEl.className = 'sp-stage is-missing';
    const wrap = document.createElement('div');
    wrap.className = 'sp-missing kp-stroke-missing';
    wrap.dataset.strokeState = 'missing-kanjivg';
    wrap.setAttribute('role', 'status');

    const glyphEl = document.createElement('span');
    glyphEl.className = 'sp-missing-glyph kp-stroke-fallback';
    glyphEl.lang = 'ja';
    glyphEl.textContent = ch;

    const msgEl = document.createElement('span');
    msgEl.className = 'sp-missing-msg';
    msgEl.lang = 'ja';
    msgEl.textContent = MISSING_KANJIVG_MESSAGE;

    wrap.append(glyphEl, msgEl);
    stageEl.replaceChildren(wrap);

    strokeState = 'missing-kanjivg';
    glyphSource = 'none';
    activeTier = 'svg';
    currentStroke = 0;
    syncAttributes();
  }

  function applyStrokeProgress(shownCount, activeFraction) {
    const total = inkEls.length;
    const clampedShown = Math.max(0, Math.min(total, shownCount));
    const clampedFrac = Math.max(0, Math.min(1, activeFraction));
    for (let i = 0; i < total; i += 1) {
      const p = inkEls[i];
      const len = strokeLengths[i] || 100;
      if (i < clampedShown - 1) {
        p.style.strokeDashoffset = '0';
        p.classList.remove('is-active-stroke');
      } else if (i === clampedShown - 1) {
        const remaining = clampedFrac >= 1 ? 0 : len * (1 - clampedFrac);
        p.style.strokeDashoffset = remaining === 0 ? '0' : String(remaining);
        p.classList.toggle('is-active-stroke', clampedFrac > 0 && clampedFrac < 1);
      } else {
        p.style.strokeDashoffset = String(len);
        p.classList.remove('is-active-stroke');
      }
    }
    currentStroke = clampedShown;
    syncAttributes();
  }

  function buildSvg(ch, paths) {
    const svg = document.createElementNS(STROKE_SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${STROKE_VIEWBOX_SIZE} ${STROKE_VIEWBOX_SIZE}`);
    svg.setAttribute('class', 'sp-svg kp-stroke-svg');
    svg.setAttribute('aria-label', `${ch} stroke order (${paths.length} strokes)`);

    const guide = document.createElementNS(STROKE_SVG_NS, 'g');
    guide.setAttribute('class', 'kp-stroke-guide');
    for (const [x1, y1, x2, y2] of [
      [54.5, 4, 54.5, 105],
      [4, 54.5, 105, 54.5],
    ]) {
      const line = document.createElementNS(STROKE_SVG_NS, 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute('stroke-dasharray', '2.5 3.5');
      guide.append(line);
    }

    const ghostG = document.createElementNS(STROKE_SVG_NS, 'g');
    ghostG.setAttribute('class', 'kp-stroke-ghosts');
    const inkG = document.createElementNS(STROKE_SVG_NS, 'g');
    inkG.setAttribute('class', 'kp-stroke-inks');
    const numG = document.createElementNS(STROKE_SVG_NS, 'g');
    numG.setAttribute('class', 'kp-stroke-nums');

    inkEls = [];
    const numberSpots = [];
    for (let idx = 0; idx < paths.length; idx += 1) {
      const d = paths[idx];
      const gPath = document.createElementNS(STROKE_SVG_NS, 'path');
      gPath.setAttribute('d', d);
      ghostG.append(gPath);

      const p = document.createElementNS(STROKE_SVG_NS, 'path');
      p.setAttribute('d', d);
      p.dataset.strokeIndex = String(idx + 1);
      inkG.append(p);
      inkEls.push(p);

      const start = extractStrokeStartPoint(d);
      const pt = start ? clearStrokeNumberSpot(p, start, numberSpots) : null;
      if (pt) {
        numberSpots.push(pt);
        const txt = document.createElementNS(STROKE_SVG_NS, 'text');
        txt.setAttribute('class', 'sp-stroke-num');
        txt.dataset.strokeIndex = String(idx + 1);
        txt.setAttribute('x', String(Math.max(7, Math.min(101, pt.x - 2))));
        txt.setAttribute('y', String(Math.max(10, Math.min(103, pt.y - 2))));
        txt.textContent = String(idx + 1);
        numG.append(txt);
      }
    }

    svg.append(guide, ghostG, inkG);
    activeSvg = svg;
    activeNumG = numG;
    syncNumberLayer();
    return svg;
  }

  function measureStrokeTiming() {
    const GAP_MS = 80;
    strokeLengths = [];
    strokeDurations = [];
    strokeStarts = [];
    let acc = 0;
    for (let i = 0; i < inkEls.length; i += 1) {
      const p = inkEls[i];
      let len = 100;
      try {
        const measured = typeof p.getTotalLength === 'function' ? p.getTotalLength() : 100;
        if (Number.isFinite(measured) && measured > 0) len = Math.max(12, measured);
      } catch {
        len = 100;
      }
      strokeLengths.push(len);
      p.style.strokeDasharray = `${len}`;
      p.style.transition = 'none';
      const dur = Math.min(720, Math.max(200, len * 5.2));
      strokeDurations.push(dur);
      strokeStarts.push(acc);
      acc += dur + GAP_MS;
    }
    totalSpan = acc;
  }

  function enterReducedMotionState() {
    if (destroyed) return;
    cancelRaf();
    showNumbers = reducedNumbersDefault;
    if (activePaths && activePaths.length) {
      if (lbmHandle || lbmState === 'starting' || lbmState === 'playing' || lbmState === 'paused') {
        const prep = lbmPrepared;
        stopLbm();
        if (prep && prep.token === loadToken && typeof prep.INK?.paintStillFor === 'function') {
          const canvas = document.createElement('canvas');
          canvas.className = 'sp-ink-canvas ink-sheet';
          canvas.setAttribute('aria-hidden', 'true');
          stageEl.prepend(canvas);
          lbmCanvas = canvas;
          prep.INK.paintStillFor(canvas, defaultInkSpec(prep.strokes, opts.inkSpec, prep.INK));
          activeTier = 'lbm-still';
          glyphSource = prep.glyphSource;
        } else {
          activeTier = 'svg';
          glyphSource = 'kanjivg';
        }
      }
      syncNumberLayer();
      virtualAnchor = totalSpan;
      isPlaying = false;
      applyStrokeProgress(activePaths.length, 1);
      return;
    }
    syncNumberLayer();
    syncAttributes();
  }

  function handleReducedMotionChange() {
    if (destroyed) return;
    if (reducedNow()) {
      enterReducedMotionState();
    } else {
      syncAttributes();
    }
  }

  function attachReducedMotionListener() {
    if (!reducedMql || mqlAttached) return;
    if (typeof reducedMql.addEventListener === 'function') {
      reducedMql.addEventListener('change', handleReducedMotionChange);
      mqlAttached = true;
    } else if (typeof reducedMql.addListener === 'function') {
      reducedMql.addListener(handleReducedMotionChange);
      mqlAttached = true;
    }
  }

  function detachReducedMotionListener() {
    if (!reducedMql || !mqlAttached) return;
    if (typeof reducedMql.removeEventListener === 'function') {
      reducedMql.removeEventListener('change', handleReducedMotionChange);
    } else if (typeof reducedMql.removeListener === 'function') {
      reducedMql.removeListener(handleReducedMotionChange);
    }
    mqlAttached = false;
  }

  function startRafFromVirtual(startVirtualMs) {
    if (destroyed || !inkEls.length) return;
    if (reducedNow()) {
      enterReducedMotionState();
      return;
    }
    cancelRaf();
    if (typeof requestAnimationFrame !== 'function') {
      applyStrokeProgress(inkEls.length, 1);
      return;
    }

    virtualAnchor = Math.max(0, Math.min(totalSpan, startVirtualMs));
    wallAnchor = performance.now();
    isPlaying = true;
    syncAttributes();

    const stepFrame = () => {
      if (destroyed || !isPlaying) return;
      if (reducedNow()) {
        enterReducedMotionState();
        return;
      }
      const now = performance.now();
      const t = virtualAnchor + (now - wallAnchor) * speedState.rate;
      if (t >= totalSpan) {
        virtualAnchor = totalSpan;
        rafId = 0;
        isPlaying = false;
        applyStrokeProgress(inkEls.length, 1);
        return;
      }
      let idx = 0;
      while (idx < inkEls.length - 1 && t >= strokeStarts[idx + 1]) idx += 1;
      const local = Math.max(0, Math.min(1, (t - strokeStarts[idx]) / strokeDurations[idx]));
      applyStrokeProgress(idx + 1, local);
      rafId = requestAnimationFrame(stepFrame);
    };

    rafId = requestAnimationFrame(stepFrame);
  }

  function renderSvgPaths(ch, paths, animate = false) {
    cancelRaf();
    stopLbm({ clearPrepared: true });
    stageEl.className = 'sp-stage';
    const svg = buildSvg(ch, paths);
    stageEl.replaceChildren(svg);
    measureStrokeTiming();

    strokeState = 'ready';
    glyphSource = 'kanjivg';
    activeTier = 'svg';

    const reduced = reducedNow();
    if (reduced || !animate) {
      if (reduced) {
        showNumbers = reducedNumbersDefault;
        syncNumberLayer();
      }
      virtualAnchor = totalSpan;
      applyStrokeProgress(paths.length, 1);
      return;
    }
    applyStrokeProgress(0, 0);
    startRafFromVirtual(0);
  }

  function paintLbmStillFrame(prep) {
    stopLbm();
    const canvas = document.createElement('canvas');
    canvas.className = 'sp-ink-canvas ink-sheet';
    canvas.setAttribute('aria-hidden', 'true');
    stageEl.prepend(canvas);
    lbmCanvas = canvas;
    prep.INK.paintStillFor(canvas, defaultInkSpec(prep.strokes, opts.inkSpec, prep.INK));
    strokeState = 'ready';
    glyphSource = prep.glyphSource;
    activeTier = 'lbm-still';
    lbmState = 'idle';
    isPlaying = false;
    virtualAnchor = totalSpan;
    applyStrokeProgress(prep.paths.length, 1);
  }

  async function startLbmEngine(prep) {
    if (!prep || destroyed || prep.token !== loadToken) return;
    if (reducedNow()) {
      enterReducedMotionState();
      return;
    }
    const token = prep.token;
    stopLbm();
    const engineEpoch = ++lbmEngineEpoch;
    let finishedDuringStart = false;

    const canvas = document.createElement('canvas');
    canvas.className = 'sp-ink-canvas ink-sheet';
    canvas.setAttribute('aria-hidden', 'true');
    stageEl.prepend(canvas);
    let mountCanvas = canvas;
    lbmCanvas = canvas;

    strokeState = 'ready';
    lbmState = 'starting';
    lbmStartInFlight = true;
    lbmWantPlaying = true;
    isPlaying = true;
    activeTier = 'lbm';
    glyphSource = prep.glyphSource;
    currentStroke = 0;
    syncAttributes();

    const spec = defaultInkSpec(prep.strokes, opts.inkSpec, prep.INK);
    spec.first = { speed: speedState.value };
    spec.freshCanvas = () => {
      if (destroyed || token !== loadToken || engineEpoch !== lbmEngineEpoch) {
        throw new Error('stale-stroke-mount');
      }
      const next = mountCanvas.cloneNode(false);
      mountCanvas.replaceWith(next);
      mountCanvas = next;
      lbmCanvas = next;
      return next;
    };
    spec.onStroke = (ix) => {
      if (destroyed || token !== loadToken || engineEpoch !== lbmEngineEpoch) return;
      if (lbmState === 'paused') return;
      currentStroke = Math.min(prep.paths.length, ix + 1);
      syncAttributes();
    };
    spec.onPhase = (phase) => {
      if (destroyed || token !== loadToken || engineEpoch !== lbmEngineEpoch) return;
      if (phase === 'writing') {
        dropSettled();
        if (lbmState === 'paused') return;
        lbmState = 'playing';
        isPlaying = true;
        currentStroke = 0;
        syncAttributes();
      } else if (phase === 'resumed') {
        lbmState = 'playing';
        isPlaying = true;
        syncAttributes();
      } else if (phase === 'paused') {
        lbmState = 'paused';
        isPlaying = false;
        syncAttributes();
      } else if (phase === 'done') {
        if (lbmState === 'paused' && lbmHandle) return;
        finishedDuringStart = true;
        lbmState = 'done';
        lbmWantPlaying = false;
        isPlaying = false;
        currentStroke = prep.paths.length;
        syncAttributes();
        settle(prep, mountCanvas);
      }
    };

    try {
      const handle = await prep.INK.startInk(mountCanvas, spec);
      if (destroyed || token !== loadToken || engineEpoch !== lbmEngineEpoch) {
        try {
          handle.stop();
        } catch {
          /* ignore */
        }
        try {
          mountCanvas.remove();
        } catch {
          /* ignore */
        }
        return;
      }
      lbmStartInFlight = false;
      strokeState = 'ready';
      lbmHandle = handle;
      activeTier = 'lbm';
      glyphSource = prep.glyphSource;
      handle.setSpeed(speedState.value);
      handle.ondead = () => {
        if (destroyed || token !== loadToken || engineEpoch !== lbmEngineEpoch) return;
        renderSvgPaths(prep.ch, prep.paths, lbmWantPlaying);
      };
      if (reducedNow()) {
        enterReducedMotionState();
        return;
      }
      if (finishedDuringStart || lbmState === 'done') {
        if (lbmWantPlaying && typeof handle.rewrite === 'function') {
          lbmState = 'playing';
          isPlaying = true;
          currentStroke = 0;
          handle.rewrite({ speed: speedState.value });
          syncAttributes();
          return;
        }
        lbmState = 'done';
        lbmWantPlaying = false;
        isPlaying = false;
        currentStroke = prep.paths.length;
        syncAttributes();
        return;
      }
      if (!lbmWantPlaying) {
        if (typeof handle.pause === 'function') {
          handle.pause();
          lbmState = 'paused';
          isPlaying = false;
          syncAttributes();
        } else {
          const pausedStep = currentStroke;
          stopLbm();
          activeTier = 'svg';
          glyphSource = 'kanjivg';
          lbmState = 'paused';
          isPlaying = false;
          goToStep(pausedStep);
        }
        return;
      }
      lbmState = 'playing';
      isPlaying = true;
      syncAttributes();
    } catch {
      if (destroyed || token !== loadToken || engineEpoch !== lbmEngineEpoch) return;
      lbmStartInFlight = false;
      // Graceful Tier 0 SVG fallback (always KanjiVG!)
      renderSvgPaths(prep.ch, prep.paths, lbmWantPlaying);
    }
  }

  async function mountLbmTier(ch, paths, token, animate) {
    cancelRaf();
    stopLbm({ clearPrepared: true });

    const resolved = await resolveLbmGlyphSource(ch, opts);
    if (destroyed || token !== loadToken) return;
    if (resolved.state !== 'ready' || !resolved.paths) {
      renderMissingKanjiVg(ch);
      return;
    }

    // Mount SVG layer first for crisp stroke numbers & instant fallback
    stageEl.className = 'sp-stage';
    const svg = buildSvg(ch, resolved.paths);
    stageEl.replaceChildren(svg);
    measureStrokeTiming();

    try {
      const INK = opts.inkModule || (await (strokeInkModulePromise ||= import('../corridor-ink.js')));
      if (destroyed || token !== loadToken) return;

      const strokes = resolved.animcjkGlyph
        ? INK.deriveStrokes(resolved.animcjkGlyph.strokes, resolved.animcjkGlyph.medians)
        : INK.strokesFromKanjiVG(resolved.paths);

      const prep = {
        ch,
        paths: resolved.paths,
        strokes,
        glyphSource: resolved.glyphSource,
        INK,
        token,
      };
      lbmPrepared = prep;
      strokeState = 'ready';

      const reduced = reducedNow();
      if (reduced) {
        showNumbers = reducedNumbersDefault;
        syncNumberLayer();
        paintLbmStillFrame(prep);
        return;
      }

      if (!animate) {
        paintLbmStillFrame(prep);
        return;
      }

      await startLbmEngine(prep);
    } catch {
      if (destroyed || token !== loadToken) return;
      // Graceful Tier 0 SVG fallback (always KanjiVG!)
      renderSvgPaths(ch, resolved.paths, animate);
    }
  }

  async function setKanji(ch, animate = false) {
    destroyed = false;
    attachReducedMotionListener();
    const token = ++loadToken;
    cancelRaf();
    stopLbm({ clearPrepared: true });

    const glyph = exactSingleGlyph(ch);
    activeChar = glyph || String(ch || '');
    activePaths = null;

    if (!glyph) {
      renderMissingKanjiVg(activeChar);
      return getState();
    }

    const cachedAtlas = activeAtlas || defaultStrokeAtlasSync();
    const cachedPaths = cachedAtlas ? getStrokePaths(glyph, cachedAtlas) : null;
    if (!cachedPaths) {
      renderLoadingGlyph(glyph);
    }

    const atlas = await loadStrokeAtlas(opts);
    if (destroyed || token !== loadToken) return getState();
    activeAtlas = atlas;

    const paths = getStrokePaths(glyph, atlas);
    if (!paths || !paths.length) {
      renderMissingKanjiVg(glyph);
      return getState();
    }
    activePaths = paths;

    if (tier === 'lbm' || tier === 'auto') {
      await mountLbmTier(glyph, paths, token, Boolean(animate));
      return getState();
    }

    renderSvgPaths(glyph, paths, Boolean(animate));
    return getState();
  }

  function play() {
    if (destroyed || !activePaths || !activePaths.length) return;
    if (reducedNow()) {
      enterReducedMotionState();
      return;
    }
    if (isPlaying) return;
    if (lbmPrepared && lbmPrepared.token === loadToken) {
      if (lbmState === 'playing' || lbmState === 'starting') return;
      if (lbmStartInFlight && !lbmHandle) {
        lbmWantPlaying = true;
        lbmState = 'starting';
        isPlaying = true;
        syncAttributes();
        return;
      }
      if (lbmState === 'paused' && lbmHandle && typeof lbmHandle.resume === 'function') {
        lbmWantPlaying = true;
        lbmState = 'playing';
        isPlaying = true;
        lbmHandle.resume();
        syncAttributes();
        return;
      }
      if (lbmState === 'paused' && !lbmHandle && activeTier === 'svg') {
        // Resuming after pausing a stub handle without .pause()/.resume(): continue from paused step
        const resumeAt = virtualAnchor >= totalSpan ? 0 : virtualAnchor;
        startRafFromVirtual(resumeAt);
        return;
      }
      if (lbmState === 'done' && lbmHandle) {
        lbmWantPlaying = true;
        lbmState = 'playing';
        isPlaying = true;
        lbmHandle.rewrite({ speed: speedState.value });
        syncAttributes();
        return;
      }
      void startLbmEngine(lbmPrepared);
      return;
    }
    if (isPlaying) return;
    const resumeAt = virtualAnchor >= totalSpan ? 0 : virtualAnchor;
    startRafFromVirtual(resumeAt);
  }

  function pause() {
    if (destroyed) return;
    if (lbmPrepared && lbmPrepared.token === loadToken && (lbmState === 'playing' || lbmState === 'starting')) {
      lbmWantPlaying = false;
      if (lbmHandle) {
        if (typeof lbmHandle.pause === 'function') {
          lbmState = 'paused';
          isPlaying = false;
          lbmHandle.pause();
          syncAttributes();
          return;
        }
        // Fallback for ink handles without native pause(): genuinely halt handle & freeze at currentStroke
        const pausedStep = currentStroke;
        stopLbm();
        activeTier = 'svg';
        glyphSource = 'kanjivg';
        lbmState = 'paused';
        isPlaying = false;
        const target = Math.max(0, Math.min(activePaths.length, pausedStep));
        virtualAnchor =
          target <= 0
            ? 0
            : target >= activePaths.length
              ? totalSpan
              : strokeStarts[target - 1] + strokeDurations[target - 1];
        applyStrokeProgress(target, target > 0 ? 1 : 0);
        return;
      }
      // Still awaiting INK.startInk: mark paused so resolution pauses immediately
      lbmState = 'paused';
      isPlaying = false;
      syncAttributes();
      return;
    }
    if (!isPlaying) return;
    const now = performance.now();
    virtualAnchor = Math.min(totalSpan, virtualAnchor + (now - wallAnchor) * speedState.rate);
    cancelRaf();
    syncAttributes();
  }

  function replay() {
    if (destroyed || !activeChar || strokeState === 'missing-kanjivg') return;
    if (activePaths && activePaths.length) {
      if (reducedNow()) {
        enterReducedMotionState();
        return;
      }
      if (lbmPrepared && lbmPrepared.token === loadToken) {
        if (lbmHandle) {
          lbmWantPlaying = true;
          lbmState = 'playing';
          isPlaying = true;
          lbmHandle.rewrite({ speed: speedState.value });
          syncAttributes();
          return;
        }
        void startLbmEngine(lbmPrepared);
        return;
      }
      // Stepping shows the plain diagram; writing it again from the start brings the brush back.
      if (tier !== 'svg') {
        void setKanji(activeChar, true);
        return;
      }
      renderSvgPaths(activeChar, activePaths, true);
    } else {
      void setKanji(activeChar, true);
    }
  }

  function goToStep(step) {
    if (destroyed || !activePaths || !activePaths.length) return;
    cancelRaf();
    if (lbmHandle || lbmCanvas || lbmPrepared || activeTier === 'lbm' || activeTier === 'lbm-still') {
      stopLbm({ clearPrepared: true });
      activeTier = 'svg';
      glyphSource = 'kanjivg';
      if (!inkEls.length) {
        const svg = buildSvg(activeChar, activePaths);
        stageEl.replaceChildren(svg);
        measureStrokeTiming();
      }
    }
    const target = Math.max(0, Math.min(activePaths.length, Math.round(step)));
    virtualAnchor =
      target <= 0
        ? 0
        : target >= activePaths.length
          ? totalSpan
          : strokeStarts[target - 1] + strokeDurations[target - 1];
    applyStrokeProgress(target, target > 0 ? 1 : 0);
  }

  function stepNext() {
    if (!activePaths || !activePaths.length) return;
    goToStep(Math.min(activePaths.length, currentStroke + 1));
  }

  function stepPrev() {
    if (!activePaths || !activePaths.length) return;
    goToStep(Math.max(0, currentStroke - 1));
  }

  function setSpeed(nextSpeed) {
    const resolved = resolveStrokeSpeed(nextSpeed);
    if (isPlaying && !lbmHandle && activeTier === 'svg') {
      const now = performance.now();
      virtualAnchor = Math.min(totalSpan, virtualAnchor + (now - wallAnchor) * speedState.rate);
      wallAnchor = now;
    }
    speedState = resolved;
    if (lbmHandle) {
      lbmHandle.setSpeed(speedState.value);
    }
    syncAttributes();
    return speedState;
  }

  function cycleSpeed() {
    const idx = STROKE_SPEED_PRESET_ORDER.indexOf(speedState.preset);
    const next = STROKE_SPEED_PRESET_ORDER[(idx + 1) % STROKE_SPEED_PRESET_ORDER.length];
    return setSpeed(next);
  }

  function setShowNumbers(on) {
    showNumbers = Boolean(on);
    syncNumberLayer();
    syncAttributes();
  }

  function getState() {
    return {
      char: activeChar,
      state: strokeState,
      strokeCount: activePaths ? activePaths.length : 0,
      currentStroke,
      playing: isPlaying,
      showNumbers,
      speed: speedState.value,
      speedPreset: speedState.preset,
      reducedMotion: reducedNow(),
      tier,
      activeTier,
      glyphSource,
    };
  }

  function destroy() {
    destroyed = true;
    loadToken += 1;
    detachReducedMotionListener();
    cancelRaf();
    stopLbm({ clearPrepared: true });
  }

  if (ctrlsEl) {
    ctrlsEl.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('[data-sp-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.spAct;
      if (act === 'toggle-play') {
        if (isPlaying) pause();
        else play();
      } else if (act === 'replay') {
        replay();
      } else if (act === 'prev') {
        stepPrev();
      } else if (act === 'next') {
        stepNext();
      } else if (act === 'speed') {
        cycleSpeed();
      } else if (act === 'toggle-numbers') {
        setShowNumbers(!showNumbers);
      }
    });
  }

  attachReducedMotionListener();
  syncAttributes();

  const ready = opts.char ? setKanji(opts.char, Boolean(opts.autoplay)) : Promise.resolve(getState());

  return {
    ready,
    setKanji,
    play,
    pause,
    replay,
    stepNext,
    stepPrev,
    goToStep,
    setSpeed,
    getSpeed: () => speedState.value,
    setShowNumbers,
    isPlaying: () => isPlaying,
    hasStrokes: (ch) => hasKanjiVgStrokes(ch, activeAtlas || defaultStrokeAtlasSync()),
    getState,
    destroy,
  };
}

/**
 * Drop-in stroke box API (backwards-compatible with Kanji Poster's `createStrokeBox`).
 * Defaults to lightweight Tier 0 rAF SVG without duplicate inline controls.
 */
export function createStrokeBox(container, opts = {}) {
  return mountStrokePlayer(container, {
    controls: false,
    tier: 'svg',
    ...opts,
  });
}
