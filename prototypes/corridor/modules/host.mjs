/**
 * Zero-import Corridor Host & Unicode Primitives Leaf (PR-6.5).
 *
 * Strict invariants:
 *   - ZERO static imports, ZERO `export ... from`, ZERO dynamic `import()`.
 *   - ZERO UTF-16 code-unit slicing or code-unit indexing (astral & IVS safe).
 *   - ZERO access to `window`, `document`, or `localStorage` at module evaluation time.
 *   - NEVER applies NFC or NFKC normalization to Japanese glyph surfaces.
 */

const FORBIDDEN_SCHEME_RE = /^\s*(?:javascript|data|vbscript|blob|about)\s*:/iu;
const ANY_SCHEME_RE = /^\s*([a-z][a-z0-9+.-]*)\s*:/iu;

let cachedSegmenter;
let segmenterChecked = false;

function getGraphemeSegmenter() {
  if (!segmenterChecked) {
    segmenterChecked = true;
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        cachedSegmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });
      }
    } catch {
      cachedSegmenter = null;
    }
  }
  return cachedSegmenter || null;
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

/** True for UTF-16 lone surrogate code units (not valid Unicode scalar values). */
export function isSurrogateCodePoint(cp) {
  return Number.isInteger(cp) && cp >= 0xd800 && cp <= 0xdfff;
}

/** True for Standard Variation Selectors (U+FE00..U+FE0F) and Ideographic Variation Selectors (U+E0100..U+E01EF). */
export function isVariationSelectorCodePoint(cp) {
  if (!Number.isInteger(cp)) return false;
  return (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
}

/** True for combining marks that attach to a preceding base scalar in fallback segmentation. */
function isCombiningExtendCodePoint(cp) {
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
 * (U+FE00..U+FE0F), IVS (U+E0100..U+E01EF), combining marks, and ZWJ sequences
 * attached to their base scalar without relying on `Intl.Segmenter`.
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
    if (joinNext) {
      out[out.length - 1] += ch;
      joinNext = cp === 0x200d;
      continue;
    }
    if (cp === 0x200d) {
      out[out.length - 1] += ch;
      joinNext = true;
      continue;
    }
    if (isCombiningExtendCodePoint(cp)) {
      out[out.length - 1] += ch;
      continue;
    }
    out.push(ch);
  }
  return out;
}

/**
 * Split a string into grapheme clusters, keeping Variation Selectors and IVS
 * sequences attached to their base scalar across Node, Chromium, and WebKit.
 */
export function splitGraphemes(str) {
  if (str === null || str === undefined) return [];
  const text = String(str);
  if (text.length === 0) return [];
  const segmenter = getGraphemeSegmenter();
  if (!segmenter) return splitGraphemesFallback(text);

  const raw = [];
  for (const part of segmenter.segment(text)) {
    raw.push(part.segment);
  }
  // Post-pass guarantee: never leave a Variation Selector or IVS detached.
  const merged = [];
  for (const seg of raw) {
    const segCps = Array.from(seg);
    const firstCp = segCps[0]?.codePointAt(0);
    if (merged.length > 0 && segCps.length === 1 && isVariationSelectorCodePoint(firstCp)) {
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
      throw new TypeError(`Lone UTF-16 surrogate rejected in glyph cluster: ${formatUnicodeHex(cp)}`);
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

function hasControlCodePoint(str) {
  for (const ch of splitCodePoints(str)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20 || cp === 0x7f) return true;
  }
  return false;
}

/**
 * Normalize and validate a relative asset path (or explicit http/https URL when
 * `allowHttpOrigin` is true). Always rejects `..` traversal (raw or encoded),
 * backslashes, control characters, protocol-relative `//`, and `javascript:`/`data:` schemes.
 */
export function normalizeAssetPath(rawPath, { allowHttpOrigin = false } = {}) {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    throw new TypeError('Asset path must be a non-empty string');
  }
  const trimmed = rawPath.trim();
  if (hasControlCodePoint(trimmed) || trimmed.includes('\\')) {
    throw new TypeError(`Unsafe asset path rejected: ${trimmed}`);
  }
  if (FORBIDDEN_SCHEME_RE.test(trimmed)) {
    throw new TypeError(`Forbidden URL scheme in asset path: ${trimmed}`);
  }
  if (trimmed.startsWith('//')) {
    throw new TypeError(`Protocol-relative asset URL rejected: ${trimmed}`);
  }

  let decodedCheck = trimmed;
  try {
    decodedCheck = decodeURIComponent(trimmed);
  } catch {
    throw new TypeError(`Malformed percent-encoding in asset path: ${trimmed}`);
  }
  if (hasControlCodePoint(decodedCheck) || decodedCheck.includes('\\') || FORBIDDEN_SCHEME_RE.test(decodedCheck)) {
    throw new TypeError(`Unsafe encoded asset path rejected: ${trimmed}`);
  }

  const schemeMatch = trimmed.match(ANY_SCHEME_RE);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (!allowHttpOrigin || (scheme !== 'http' && scheme !== 'https')) {
      throw new TypeError(`Unsupported URL scheme '${scheme}:' in asset path`);
    }
    const parsed = new globalThis.URL(trimmed);
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (decodedPath.split('/').some((seg) => seg === '..')) {
      throw new TypeError(`Path traversal rejected in URL: ${trimmed}`);
    }
    return parsed.href;
  }

  const [pathOnly, suffix = ''] = trimmed.split(/(?=[?#])/u);
  const rawSegments = pathOnly.split('/');
  const decodedSegments = decodeURIComponent(pathOnly).split('/');
  if (rawSegments.some((seg) => seg === '..') || decodedSegments.some((seg) => seg === '..')) {
    throw new TypeError(`Path traversal '..' rejected in asset path: ${trimmed}`);
  }
  if (pathOnly.startsWith('/')) {
    throw new TypeError(`Absolute filesystem/root path rejected; use relative asset path: ${trimmed}`);
  }

  const cleanSegments = [];
  for (const seg of rawSegments) {
    if (!seg || seg === '.') continue;
    cleanSegments.push(seg);
  }
  if (cleanSegments.length === 0) {
    throw new TypeError(`Asset path resolves to empty target: ${trimmed}`);
  }
  return `${cleanSegments.join('/')}${suffix}`;
}

function createMemoryStorage() {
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

function defaultStorageAdapter() {
  const fallback = createMemoryStorage();
  const tryLocal = () => {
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
      const ls = tryLocal();
      if (ls) {
        try {
          return ls.getItem(key);
        } catch {
          return fallback.getItem(key);
        }
      }
      return fallback.getItem(key);
    },
    setItem(key, value) {
      const ls = tryLocal();
      if (ls) {
        try {
          ls.setItem(key, value);
          return;
        } catch {
          /* fall through to in-memory fallback */
        }
      }
      fallback.setItem(key, value);
    },
    removeItem(key) {
      const ls = tryLocal();
      if (ls) {
        try {
          ls.removeItem(key);
          return;
        } catch {
          /* fall through */
        }
      }
      fallback.removeItem(key);
    },
  };
}

/**
 * Create a pure, dependency-injected Corridor host boundary.
 * Safe in Node, WebKit, Chromium, Web Workers, and `file://` standalone contexts.
 */
export function createCorridorHost(deps = {}) {
  const baseUrl = typeof deps.baseUrl === 'string' ? deps.baseUrl : '';
  const allowHttpOrigin = Boolean(deps.allowHttpOrigin);
  const customResolve = typeof deps.resolveAssetUrl === 'function' ? deps.resolveAssetUrl : null;
  const customFetchJson = typeof deps.fetchJson === 'function' ? deps.fetchJson : null;
  const rawFetch = typeof deps.fetch === 'function' ? deps.fetch : null;
  const nowFn = typeof deps.now === 'function' ? deps.now : () => Date.now();
  const onErrorFn = typeof deps.onError === 'function' ? deps.onError : null;
  const storageAdapter = deps.storage || defaultStorageAdapter();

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

  function resolveAssetUrl(rawPath) {
    const normalized = normalizeAssetPath(rawPath, { allowHttpOrigin });
    if (customResolve) {
      const resolved = customResolve(normalized);
      if (typeof resolved !== 'string' || resolved.length === 0) {
        throw new TypeError('resolveAssetUrl returned an invalid URL');
      }
      if (FORBIDDEN_SCHEME_RE.test(resolved)) {
        throw new TypeError(`Forbidden resolved URL scheme: ${resolved}`);
      }
      return resolved;
    }
    if (!baseUrl) return normalized;
    if (ANY_SCHEME_RE.test(normalized)) return normalized;
    const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    return `${base}${normalized}`;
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

  async function defaultLoadJson(url, options) {
    const fetcher = rawFetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
    if (!fetcher) {
      throw new Error(`No fetch implementation available to load ${url}`);
    }
    const response = await fetcher(url, options);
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

    const useCache = options.cache !== false;
    if (useCache && jsonCache.has(url)) {
      return jsonCache.get(url);
    }

    const loader = customFetchJson
      ? Promise.resolve().then(() => customFetchJson(url, options))
      : defaultLoadJson(url, options);

    const tracked = loader.catch((err) => {
      if (useCache && jsonCache.get(url) === tracked) {
        jsonCache.delete(url);
      }
      reportError(err, { phase: 'fetchJson', url, rawPath });
      throw err;
    });

    if (useCache) jsonCache.set(url, tracked);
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
