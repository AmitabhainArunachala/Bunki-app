/**
 * Zero-import Corridor Host & Unicode Primitives Leaf (PR-6.5).
 *
 * Strict invariants:
 *   - ZERO static imports, ZERO `export ... from`, ZERO dynamic `import()`.
 *   - ZERO UTF-16 code-unit slicing or code-unit indexing (astral & IVS safe).
 *   - ZERO access to `window`, `document`, or `localStorage` at module evaluation time.
 *   - NEVER applies NFC or NFKC normalization to Japanese glyph surfaces.
 */

const HOST_FORBIDDEN_SCHEME_RE = /^\s*(?:javascript|data|vbscript|blob|about)\s*:/iu;
const HOST_ANY_SCHEME_RE = /^\s*([a-z][a-z0-9+.-]*)\s*:/iu;

// A module request cannot be aborted. Retire its result before WebKit
// rejects a departing document's pending loads, even before pagehide.
// The losing promise stays observed. An active failure still rejects.
export async function loadForPage(signal, load) {
  if (!signal) return load();
  if (signal.aborted) return null;
  let retire;
  const departure = new Promise(resolve => { retire = () => resolve(null); });
  signal.addEventListener('abort', retire, { once: true });
  try {
    return await Promise.race([load(), departure]);
  } finally {
    signal.removeEventListener('abort', retire);
  }
}

// An offline host can still reach a server on its own machine, so the loopback
// names do not count as offline for the day shelf or speech.
const HOST_LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
export function hostOffline(env) {
  if (env.navigator?.onLine !== false) return false;
  try {
    return !HOST_LOOPBACK.has(new URL(env.location.origin).hostname);
  } catch {
    return true; // a location that cannot be read leaves us offline
  }
}

// The day shelf and speech start independently. Share the parsed reply, including
// an in-flight request, only for this document and this exact host address.
const routeAnswers = new WeakMap();
const routeSignals = new WeakMap();
export function bindHostRoutes(page, currentSignal) {
  routeSignals.set(page, currentSignal);
}
export function hostRoutes(env, address, refresh = false) {
  const page = env.document;
  const signal = routeSignals.get(page)?.();
  if (signal?.aborted) return Promise.reject(signal.reason);
  const prior = routeAnswers.get(page);
  if (!refresh && prior?.address === address && prior.signal === signal) return prior.answer;
  const answer = (async () => {
    const response = await env.fetch(address, {
      signal, cache: 'no-store', mode: 'same-origin', credentials: 'same-origin',
      redirect: 'error', referrerPolicy: 'no-referrer',
    });
    const body = response.ok ? await response.json() : null;
    if (signal?.aborted) throw signal.reason;
    return body;
  })();
  if (page && typeof page === 'object') {
    routeAnswers.set(page, { address, answer, signal });
    // A lost connection says nothing about what this host offers. Try again
    // on the next request, without discarding a newer answer.
    answer.catch(() => {
      if (routeAnswers.get(page)?.answer === answer) routeAnswers.delete(page);
    });
  }
  return answer;
}

let hostCachedSegmenter;
let hostSegmenterChecked = false;

function hostGetGraphemeSegmenter() {
  if (!hostSegmenterChecked) {
    hostSegmenterChecked = true;
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        hostCachedSegmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });
      }
    } catch {
      hostCachedSegmenter = null;
    }
  }
  return hostCachedSegmenter || null;
}

/** Own-property check safe against prototype pollution and null-prototype objects. */
export function owns(obj, key) {
  return obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
}

/** Escape HTML special characters for safe text/attribute interpolation. */
export function escapeHtml(value) {
  const str = String(value ?? '');
  return str
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

/** Cycle-safe deep freeze for plain objects and arrays. */
export function freezeDeep(value, seen = new WeakSet()) {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
    return value;
  }
  if (seen.has(value)) return value;
  seen.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) freezeDeep(value[i], seen);
    return Object.freeze(value);
  }
  const proto = Object.getPrototypeOf(value);
  if (proto === Object.prototype || proto === null) {
    for (const key of Object.keys(value)) freezeDeep(value[key], seen);
    return Object.freeze(value);
  }
  return value;
}

/**
 * Pure, acyclic predicate checking whether Corridor is running in shared-study
 * mode (either via an injected `bunkiSharedStudyHost` or `?sharedStudy=preview`).
 * Safe to invoke during module evaluation without touching cyclic imports.
 */
export function isSharedStudyUrlActive(searchOverride, hostActiveOverride) {
  if (hostActiveOverride !== undefined || searchOverride !== undefined) {
    if (hostActiveOverride) return true;
    try {
      return (
        new globalThis.URLSearchParams(String(searchOverride || '')).get('sharedStudy') ===
        'preview'
      );
    } catch {
      return false;
    }
  }
  try {
    if (typeof globalThis !== 'undefined') {
      if (globalThis.bunkiSharedStudyHost || globalThis.window?.bunkiSharedStudyHost) return true;
      const search =
        typeof globalThis.location?.search === 'string'
          ? globalThis.location.search
          : typeof globalThis.window?.location?.search === 'string'
            ? globalThis.window.location.search
            : '';
      if (!search) return false;
      return new globalThis.URLSearchParams(search).get('sharedStudy') === 'preview';
    }
    return false;
  } catch {
    return false;
  }
}

/** True for UTF-16 lone surrogate code units (not valid Unicode scalar values). */
export function isSurrogateCodePoint(cp) {
  return Number.isInteger(cp) && cp >= 0xd800 && cp <= 0xdfff;
}

/** True for Standard Variation Selectors (U+FE00..U+FE0F) and Ideographic Variation Selectors (U+E0100..U+E01EF). */
export function isVariationSelectorCodePoint(cp) {
  if (!Number.isInteger(cp)) return false;
  return (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
}

function hostIsLineBreakCodePoint(cp) {
  return cp === 0x0a || cp === 0x0d || cp === 0x2028 || cp === 0x2029;
}

function hostEndsWithLineBreak(cluster) {
  const cps = Array.from(cluster);
  if (cps.length === 0) return false;
  return hostIsLineBreakCodePoint(cps[cps.length - 1].codePointAt(0));
}

function hostIsHalfwidthKanaBase(cp) {
  return cp >= 0xff66 && cp <= 0xff9d;
}

function hostIsHalfwidthSoundMark(cp) {
  return cp === 0xff9e || cp === 0xff9f;
}

/** True for combining marks that attach to a preceding base scalar in fallback segmentation. */
function hostIsCombiningExtendCodePoint(cp) {
  if (!Number.isInteger(cp)) return false;
  return (
    isVariationSelectorCodePoint(cp) ||
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0x3099 && cp <= 0x309a) || // combining voiced / semi-voiced sound marks
    (cp >= 0xfe20 && cp <= 0xfe2f)
  );
}

/** True for CJK Compatibility Ideographs (BMP U+F900..U+FAFF and Supplement U+2F800..U+2FA1F). */
export function isCjkCompatibilityIdeograph(cp) {
  if (!Number.isInteger(cp)) return false;
  return (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0x2f800 && cp <= 0x2fa1f);
}

/**
 * True for CJK Unified Ideographs across BMP and Astral planes:
 *   - Extension A:                U+3400..U+4DBF
 *   - Unified Ideographs (BMP):   U+4E00..U+9FFF
 *   - Compatibility Ideographs:   U+F900..U+FAFF
 *   - Extensions B–I (Astral):    U+20000..U+323AF (explicitly includes 𠮟 U+20B9F)
 *   - Compatibility Supplement:   U+2F800..U+2FA1F
 */
export function isHanCodePoint(cp) {
  if (!Number.isInteger(cp)) return false;
  return (
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x20000 && cp <= 0x323af) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

/** True for Kangxi Radicals (U+2F00..U+2FDF) and CJK Radicals Supplement (U+2E80..U+2EFF, e.g. ⻌ U+2ECC). */
export function isCjkRadicalCodePoint(cp) {
  if (!Number.isInteger(cp)) return false;
  return (cp >= 0x2e80 && cp <= 0x2eff) || (cp >= 0x2f00 && cp <= 0x2fdf);
}

/** Format a numeric Unicode code point as canonical uppercase `U+XXXX` (4+ hex digits). */
export function formatUnicodeHex(cp) {
  if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff) {
    throw new RangeError(`Invalid Unicode code point: ${String(cp)}`);
  }
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** Split a string into an array of Unicode code-point strings (surrogate-pair safe). */
export function splitCodePoints(str) {
  if (str === null || str === undefined) return [];
  return Array.from(String(str));
}

/**
 * Deterministic grapheme splitter fallback that keeps Variation Selectors
 * (U+FE00..U+FE0F), IVS (U+E0100..U+E01EF), combining marks, half-width voiced
 * kana marks (`ｶﾞ`), and ZWJ sequences attached to their base scalar without
 * crossing line breaks or relying on `Intl.Segmenter`.
 */
export function splitGraphemesFallback(str) {
  const cps = splitCodePoints(str);
  const out = [];
  let joinNext = false;

  for (let i = 0; i < cps.length; i += 1) {
    const ch = cps[i];
    const cp = ch.codePointAt(0);
    if (out.length === 0) {
      out.push(ch);
      joinNext = cp === 0x200d;
      continue;
    }
    const prevCluster = out[out.length - 1];
    // Preserve CRLF as one line-break cluster
    if (cp === 0x0a && prevCluster === '\r') {
      out[out.length - 1] += ch;
      joinNext = false;
      continue;
    }
    if (joinNext && !hostIsLineBreakCodePoint(cp)) {
      out[out.length - 1] += ch;
      joinNext = cp === 0x200d;
      continue;
    }
    if (cp === 0x200d && !hostEndsWithLineBreak(prevCluster)) {
      out[out.length - 1] += ch;
      joinNext = true;
      continue;
    }
    if (hostIsCombiningExtendCodePoint(cp) && !hostEndsWithLineBreak(prevCluster)) {
      out[out.length - 1] += ch;
      continue;
    }
    if (hostIsHalfwidthSoundMark(cp) && !hostEndsWithLineBreak(prevCluster)) {
      const prevScalars = Array.from(prevCluster);
      const lastPrevCp = prevScalars[prevScalars.length - 1].codePointAt(0);
      if (hostIsHalfwidthKanaBase(lastPrevCp)) {
        out[out.length - 1] += ch;
        continue;
      }
    }
    joinNext = false;
    out.push(ch);
  }
  return out;
}

/**
 * Split a string into grapheme clusters, keeping Variation Selectors and IVS
 * sequences attached to their base scalar (never across line breaks) across
 * Node, Chromium, and WebKit.
 */
export function splitGraphemes(str) {
  if (str === null || str === undefined) return [];
  const text = String(str);
  if (text.length === 0) return [];
  const segmenter = hostGetGraphemeSegmenter();
  if (!segmenter) return splitGraphemesFallback(text);

  const raw = [];
  for (const part of segmenter.segment(text)) {
    raw.push(part.segment);
  }
  // Post-pass guarantee: keep a Variation Selector / IVS attached to a non-linebreak base.
  const merged = [];
  for (const seg of raw) {
    const segCps = Array.from(seg);
    const firstCp = segCps[0]?.codePointAt(0);
    if (
      merged.length > 0 &&
      segCps.length === 1 &&
      isVariationSelectorCodePoint(firstCp) &&
      !hostEndsWithLineBreak(merged[merged.length - 1])
    ) {
      merged[merged.length - 1] += seg;
    } else {
      merged.push(seg);
    }
  }
  return merged;
}

/** Grapheme-cluster length (so astral `𠮟` and IVS `葛\u{E0100}` each have length 1). */
export function graphemeLength(str) {
  return splitGraphemes(str).length;
}

/**
 * Parse a single glyph cluster WITHOUT applying NFC or NFKC normalization.
 * Rejects empty input and lone UTF-16 surrogates.
 */
export function parseGlyphCluster(raw) {
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new TypeError('parseGlyphCluster requires a non-empty string');
  }
  const scalars = splitCodePoints(raw);
  const codePoints = [];
  for (const scalar of scalars) {
    const cp = scalar.codePointAt(0);
    if (isSurrogateCodePoint(cp)) {
      throw new TypeError(
        `Lone UTF-16 surrogate rejected in glyph cluster: ${formatUnicodeHex(cp)}`,
      );
    }
    codePoints.push(cp);
  }
  const baseScalar = scalars[0];
  const baseCodePoint = codePoints[0];
  let ivs = null;
  let ivsCodePoint = null;
  for (let i = 1; i < scalars.length; i += 1) {
    if (isVariationSelectorCodePoint(codePoints[i])) {
      ivs = scalars[i];
      ivsCodePoint = codePoints[i];
      break;
    }
  }
  return {
    raw_surface: raw,
    baseScalar,
    baseCodePoint,
    ivs,
    ivsCodePoint,
    codePoints,
    unicodeHex: codePoints.map(formatUnicodeHex),
    isSingleCluster: splitGraphemes(raw).length === 1,
    isHan: isHanCodePoint(baseCodePoint),
    isCompatibilityIdeograph: isCjkCompatibilityIdeograph(baseCodePoint),
    isAstral: baseCodePoint > 0xffff,
  };
}

/**
 * Extract all Han glyph clusters from a string, preserving astral characters
 * (such as `𠮟` U+20B9F) and attached Variation Selectors / IVS intact.
 */
export function extractHanClusters(str) {
  const clusters = splitGraphemes(str);
  const out = [];
  for (const cluster of clusters) {
    const firstCp = cluster.codePointAt(0);
    if (isHanCodePoint(firstCp)) out.push(cluster);
  }
  return out;
}

// ============================================================================
// Safe Asset Path / URL Normalization & Dependency-Injected Host Boundary
// ============================================================================

function hostHasControlCodePoint(str) {
  for (const ch of splitCodePoints(str)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20 || cp === 0x7f) return true;
  }
  return false;
}

function hostSplitPathAndSuffix(str) {
  const idx = str.search(/[?#]/u);
  if (idx === -1) return { pathOnly: str, suffix: '' };
  return { pathOnly: str.slice(0, idx), suffix: str.slice(idx) };
}

function hostHasUnsafeRawSegments(rawPathPortion) {
  if (rawPathPortion.includes('\\')) return true;
  const rawSegs = rawPathPortion.split('/');
  if (rawSegs.some((seg) => seg === '..')) return true;
  // Also reject percent-encoded slashes/backslashes/dot-dots in any segment
  for (const seg of rawSegs) {
    let decodedSeg;
    try {
      decodedSeg = decodeURIComponent(seg);
    } catch {
      return true;
    }
    if (
      decodedSeg === '..' ||
      decodedSeg.includes('/') ||
      decodedSeg.includes('\\') ||
      hostHasControlCodePoint(decodedSeg)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Normalize and validate a relative asset path (or explicit http/https URL when
 * `allowHttpOrigin` is true).
 *
 * Pre-canonicalization checks run BEFORE any `new URL(...)` normalization:
 *   - Rejects `..` traversal (including `a/../b.json` and `%2e%2e`)
 *   - Rejects encoded `/` or `\`, raw `\`, control chars, protocol-relative `//`
 *   - Rejects dangerous schemes (`javascript:`, `data:`, `vbscript:`, `blob:`, `about:`),
 *     including disguised forms like `./javascript:alert(1)`
 *   - Preserves BOTH `?query` AND `#fragment` cleanly.
 */
export function normalizeAssetPath(
  rawPath,
  { allowHttpOrigin = false, allowFileOrigin = false } = {},
) {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    throw new TypeError('Asset path must be a non-empty string');
  }
  const trimmed = rawPath.trim();
  if (hostHasControlCodePoint(trimmed) || trimmed.includes('\\')) {
    throw new TypeError(`Unsafe asset path rejected: ${trimmed}`);
  }
  if (HOST_FORBIDDEN_SCHEME_RE.test(trimmed)) {
    throw new TypeError(`Forbidden URL scheme in asset path: ${trimmed}`);
  }
  if (trimmed.startsWith('//')) {
    throw new TypeError(`Protocol-relative asset URL rejected: ${trimmed}`);
  }

  let decodedCheck;
  try {
    decodedCheck = decodeURIComponent(trimmed);
  } catch {
    throw new TypeError(`Malformed percent-encoding in asset path: ${trimmed}`);
  }
  if (
    hostHasControlCodePoint(decodedCheck) ||
    decodedCheck.includes('\\') ||
    HOST_FORBIDDEN_SCHEME_RE.test(decodedCheck)
  ) {
    throw new TypeError(`Unsafe encoded asset path rejected: ${trimmed}`);
  }

  const schemeMatch = trimmed.match(HOST_ANY_SCHEME_RE);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    const schemeAllowed =
      (allowHttpOrigin && (scheme === 'http' || scheme === 'https')) ||
      (allowFileOrigin && scheme === 'file');
    if (!schemeAllowed) {
      throw new TypeError(`Unsupported URL scheme '${scheme}:' in asset path`);
    }
    // Check raw path portion BEFORE `new URL(...)` collapses `a/../b`!
    const afterScheme = trimmed.slice(schemeMatch[0].length);
    const { pathOnly: afterSchemePath } = hostSplitPathAndSuffix(afterScheme);
    if (scheme === 'http' || scheme === 'https') {
      if (!afterSchemePath.startsWith('//')) {
        throw new TypeError(`Malformed ${scheme} asset URL: ${trimmed}`);
      }
      const slashIdx = afterSchemePath.indexOf('/', 2);
      const rawUrlPath = slashIdx === -1 ? '' : afterSchemePath.slice(slashIdx);
      if (rawUrlPath && hostHasUnsafeRawSegments(rawUrlPath)) {
        throw new TypeError(`Path traversal rejected in URL: ${trimmed}`);
      }
    } else if (hostHasUnsafeRawSegments(afterSchemePath)) {
      throw new TypeError(`Path traversal rejected in file URL: ${trimmed}`);
    }
    const parsed = new globalThis.URL(trimmed);
    if (hostHasUnsafeRawSegments(parsed.pathname)) {
      throw new TypeError(`Path traversal rejected in URL: ${trimmed}`);
    }
    return parsed.href;
  }

  const { pathOnly, suffix } = hostSplitPathAndSuffix(trimmed);
  if (pathOnly.startsWith('/')) {
    throw new TypeError(
      `Absolute filesystem/root path rejected; use relative asset path: ${trimmed}`,
    );
  }
  if (hostHasUnsafeRawSegments(pathOnly)) {
    throw new TypeError(`Path traversal '..' rejected in asset path: ${trimmed}`);
  }

  const cleanSegments = [];
  for (const seg of pathOnly.split('/')) {
    if (!seg || seg === '.') continue;
    cleanSegments.push(seg);
  }
  if (cleanSegments.length === 0) {
    throw new TypeError(`Asset path resolves to empty target: ${trimmed}`);
  }
  const normalizedPath = cleanSegments.join('/');
  // Catch disguised schemes after stripping leading `./` (e.g. `./javascript:alert(1)`)
  if (HOST_FORBIDDEN_SCHEME_RE.test(normalizedPath) || HOST_ANY_SCHEME_RE.test(normalizedPath)) {
    throw new TypeError(`Disguised URL scheme rejected in relative asset path: ${trimmed}`);
  }
  return `${normalizedPath}${suffix}`;
}

function hostCreateMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      const k = String(key);
      return store.has(k) ? store.get(k) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
  };
}

/**
 * Create a quota-resilient storage adapter wrapping an optional backing store
 * (defaulting lazily to `globalThis.localStorage`). When `setItem` throws
 * (e.g. `QuotaExceededError`), writes are stored in an in-memory overlay and
 * subsequent `getItem` calls read the overlay instead of stale backing data.
 */
export function createSafeStorage(backingStorage) {
  const fallback = hostCreateMemoryStorage();
  const fallbackKeys = new Set();
  const deletedKeys = new Set();

  const resolveBacking = () => {
    if (backingStorage !== undefined) return backingStorage;
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch {
      /* private mode / restricted origin */
    }
    return null;
  };

  return {
    getItem(key) {
      const k = String(key);
      if (deletedKeys.has(k)) {
        return null;
      }
      if (fallbackKeys.has(k)) {
        return fallback.getItem(k);
      }
      const ls = resolveBacking();
      if (ls) {
        try {
          return ls.getItem(k);
        } catch {
          return fallback.getItem(k);
        }
      }
      return fallback.getItem(k);
    },
    setItem(key, value) {
      const k = String(key);
      const v = String(value);
      deletedKeys.delete(k);
      const ls = resolveBacking();
      if (ls) {
        try {
          ls.setItem(k, v);
          fallbackKeys.delete(k);
          fallback.removeItem(k);
          return;
        } catch {
          /* quota exceeded / private mode → persist in overlay */
        }
      }
      fallback.setItem(k, v);
      fallbackKeys.add(k);
    },
    removeItem(key) {
      const k = String(key);
      fallbackKeys.delete(k);
      fallback.removeItem(k);
      const ls = resolveBacking();
      if (ls) {
        try {
          ls.removeItem(k);
          deletedKeys.delete(k);
        } catch {
          /* backing removal failed → record tombstone so stale disk value is never read back */
          deletedKeys.add(k);
        }
      } else {
        deletedKeys.delete(k);
      }
    },
  };
}

function hostParseBaseUrlOrigin(baseUrl) {
  if (!baseUrl || !HOST_ANY_SCHEME_RE.test(baseUrl)) return null;
  try {
    const parsed = new globalThis.URL(baseUrl);
    return { protocol: parsed.protocol, origin: parsed.origin };
  } catch {
    return null;
  }
}

/**
 * Create a pure, dependency-injected Corridor host boundary.
 * Safe in Node, WebKit, Chromium, Web Workers, and `file://` standalone contexts.
 */
export function createCorridorHost(deps = {}) {
  const baseUrl = typeof deps.baseUrl === 'string' ? deps.baseUrl : '';
  const allowHttpOrigin = Boolean(deps.allowHttpOrigin);
  const allowCrossOrigin = Boolean(deps.allowCrossOrigin);
  const baseMeta = hostParseBaseUrlOrigin(baseUrl);
  const baseIsFile = baseMeta?.protocol === 'file:';
  const baseIsHttp = baseMeta?.protocol === 'http:' || baseMeta?.protocol === 'https:';

  const customResolve = typeof deps.resolveAssetUrl === 'function' ? deps.resolveAssetUrl : null;
  const customFetchJson = typeof deps.fetchJson === 'function' ? deps.fetchJson : null;
  const rawFetch = typeof deps.fetch === 'function' ? deps.fetch : null;
  const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();
  const onErrorFn = typeof deps.onError === 'function' ? deps.onError : null;
  const storageAdapter = deps.storage || createSafeStorage();

  const prefersReducedMotionFn =
    typeof deps.prefersReducedMotion === 'function'
      ? deps.prefersReducedMotion
      : () => {
          try {
            return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
          } catch {
            return false;
          }
        };

  const isTouchViewportFn =
    typeof deps.isTouchViewport === 'function'
      ? deps.isTouchViewport
      : () => {
          try {
            return globalThis.matchMedia?.('(pointer: coarse)')?.matches === true;
          } catch {
            return false;
          }
        };

  function validateFinalResolvedUrl(resolved) {
    if (typeof resolved !== 'string' || resolved.trim().length === 0) {
      throw new TypeError('resolveAssetUrl returned an invalid URL');
    }
    const candidate = resolved.trim();
    if (hostHasControlCodePoint(candidate) || candidate.includes('\\')) {
      throw new TypeError(`Unsafe resolved URL rejected: ${candidate}`);
    }
    if (HOST_FORBIDDEN_SCHEME_RE.test(candidate) || candidate.startsWith('//')) {
      throw new TypeError(`Forbidden resolved URL scheme: ${candidate}`);
    }
    const schemeMatch = candidate.match(HOST_ANY_SCHEME_RE);
    if (schemeMatch) {
      const scheme = schemeMatch[1].toLowerCase();
      if (scheme === 'http' || scheme === 'https') {
        if (!allowHttpOrigin && !baseIsHttp) {
          throw new TypeError(`Cross-origin/absolute HTTP URL rejected: ${candidate}`);
        }
        const normalizedHttp = normalizeAssetPath(candidate, { allowHttpOrigin: true });
        if (baseIsHttp && !allowCrossOrigin) {
          const parsed = new globalThis.URL(normalizedHttp);
          if (parsed.origin !== baseMeta.origin) {
            throw new TypeError(
              `Cross-origin resolved URL rejected (${parsed.origin} !== ${baseMeta.origin})`,
            );
          }
        }
        return normalizedHttp;
      }
      if (scheme === 'file') {
        if (!baseIsFile) {
          throw new TypeError(`Unexpected file: scheme in resolved URL: ${candidate}`);
        }
        return normalizeAssetPath(candidate, { allowFileOrigin: true });
      }
      throw new TypeError(`Unsupported resolved URL scheme '${scheme}:'`);
    }
    // Relative or root-relative URL (e.g. '/data/...' when baseUrl === '/')
    const { pathOnly } = hostSplitPathAndSuffix(candidate);
    if (hostHasUnsafeRawSegments(pathOnly)) {
      throw new TypeError(`Path traversal rejected in resolved URL: ${candidate}`);
    }
    const withoutLeadingSlash = pathOnly.replace(/^\/+/u, '');
    if (
      HOST_FORBIDDEN_SCHEME_RE.test(withoutLeadingSlash) ||
      HOST_ANY_SCHEME_RE.test(withoutLeadingSlash)
    ) {
      throw new TypeError(`Disguised URL scheme in resolved URL: ${candidate}`);
    }
    if (baseMeta) {
      const baseWithSlash = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
      const resolvedAgainstBase = new globalThis.URL(candidate, baseWithSlash).href;
      return validateFinalResolvedUrl(resolvedAgainstBase);
    }
    return candidate;
  }

  function resolveAssetUrl(rawPath) {
    const normalized = normalizeAssetPath(rawPath, {
      allowHttpOrigin,
      allowFileOrigin: baseIsFile,
    });
    if (customResolve) {
      return validateFinalResolvedUrl(customResolve(normalized));
    }
    if (!baseUrl) return validateFinalResolvedUrl(normalized);
    if (HOST_ANY_SCHEME_RE.test(normalized)) return validateFinalResolvedUrl(normalized);
    const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    return validateFinalResolvedUrl(`${base}${normalized}`);
  }

  function reportError(error, context = {}) {
    if (onErrorFn) {
      try {
        onErrorFn(error, context);
      } catch {
        /* never let error telemetry throw */
      }
    }
  }

  const jsonCache = new Map();

  function buildFetchInit(options) {
    if (!options || typeof options !== 'object') return undefined;
    const init = {};
    let hasKeys = false;
    for (const [key, value] of Object.entries(options)) {
      if (key === 'memoize') continue;
      // Boolean `cache` is our host-memoization flag, NOT Fetch's string RequestCache mode!
      if (key === 'cache' && typeof value === 'boolean') continue;
      init[key] = value;
      hasKeys = true;
    }
    return hasKeys ? init : undefined;
  }

  async function defaultLoadJson(url, fetchInit) {
    const fetcher = rawFetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
    if (!fetcher) {
      throw new Error(`No fetch implementation available to load ${url}`);
    }
    const response = fetchInit === undefined ? await fetcher(url) : await fetcher(url, fetchInit);
    if (!response || !response.ok) {
      const status = response ? response.status : 'no-response';
      throw new Error(`Failed to fetch JSON ${url} (${status})`);
    }
    return response.json();
  }

  function fetchJson(rawPath, options = {}) {
    let url;
    try {
      url = resolveAssetUrl(rawPath);
    } catch (err) {
      reportError(err, { phase: 'resolveAssetUrl', rawPath });
      return Promise.reject(err);
    }

    const useMemo =
      typeof options.memoize === 'boolean'
        ? options.memoize
        : typeof options.cache === 'boolean'
          ? options.cache
          : true;
    const fetchInit = buildFetchInit(options);

    if (useMemo && jsonCache.has(url)) {
      return jsonCache.get(url);
    }

    const loader = customFetchJson
      ? Promise.resolve().then(() => customFetchJson(url, fetchInit))
      : defaultLoadJson(url, fetchInit);

    const tracked = loader.catch((err) => {
      if (useMemo && jsonCache.get(url) === tracked) {
        jsonCache.delete(url);
      }
      reportError(err, { phase: 'fetchJson', url, rawPath });
      throw err;
    });

    if (useMemo) jsonCache.set(url, tracked);
    return tracked;
  }

  function primeJsonCache(rawPath, data) {
    const url = resolveAssetUrl(rawPath);
    jsonCache.set(url, Promise.resolve(data));
    return url;
  }

  function clearJsonCache(rawPath) {
    if (rawPath === undefined) {
      jsonCache.clear();
      return;
    }
    const url = resolveAssetUrl(rawPath);
    jsonCache.delete(url);
  }

  return {
    resolveAssetUrl,
    fetchJson,
    primeJsonCache,
    clearJsonCache,
    now: () => nowFn(),
    prefersReducedMotion: () => Boolean(prefersReducedMotionFn()),
    isTouchViewport: () => Boolean(isTouchViewportFn()),
    storage: storageAdapter,
    onError: onErrorFn,
    reportError,
  };
}
