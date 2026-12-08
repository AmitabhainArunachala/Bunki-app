#!/usr/bin/env node
/* global document, window, getComputedStyle, NodeFilter, localStorage */

import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const DEFAULT_METRICS_PATH = path.join(REPO_ROOT, 'design', 'canon', 'life-metrics.json');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const HIST_BINS = 4096;

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

const SILENCE_INIT_SCRIPT = `(() => {
  try {
    const mediaProto = HTMLMediaElement.prototype;
    const origPlay = mediaProto.play;
    mediaProto.play = function () {
      this.muted = true;
      this.volume = 0;
      return origPlay.call(this);
    };
    if (window.speechSynthesis) {
      Object.getPrototypeOf(window.speechSynthesis).speak = function () {};
    }
  } catch {}
})();`;

export function loadLifeMetrics(metricsPath = DEFAULT_METRICS_PATH) {
  return JSON.parse(readFileSync(metricsPath, 'utf8'));
}

// ---------------------------------------------------------------------------
// Pure-Node PNG Decoder (8-bit RGB/RGBA/Grayscale/Indexed, all 5 PNG filters)
// ---------------------------------------------------------------------------

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idatChunks = [];
  let sawIhdr = false;
  let sawIend = false;

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) {
      throw new Error(`Truncated PNG chunk: ${type}`);
    }
    const data = buf.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      if (length !== 13) throw new Error('Invalid IHDR length');
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      const compression = data[10];
      const filterMethod = data[11];
      interlace = data[12];
      if (compression !== 0 || filterMethod !== 0) {
        throw new Error('Unsupported PNG compression or filter method');
      }
      sawIhdr = true;
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }

    offset = dataEnd + 4;
  }

  if (!sawIhdr || !sawIend || width <= 0 || height <= 0) {
    throw new Error('Incomplete PNG stream');
  }
  if (interlace !== 0) {
    throw new Error('Interlaced PNGs are not supported');
  }
  if (bitDepth !== 8) {
    throw new Error(`Unsupported PNG bit depth: ${bitDepth} (expected 8)`);
  }

  const channelsByColorType = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsByColorType[colorType];
  if (!channels) {
    throw new Error(`Unsupported PNG color type: ${colorType}`);
  }
  if (colorType === 3 && !palette) {
    throw new Error('Indexed PNG missing PLTE chunk');
  }

  const raw = inflateSync(Buffer.concat(idatChunks));
  const bpp = channels;
  const stride = width * bpp;
  const expectedLength = height * (stride + 1);
  if (raw.length < expectedLength) {
    throw new Error(`Decompressed PNG too short (${raw.length} < ${expectedLength})`);
  }

  const reconstructed = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    const filterType = raw[rowStart];
    const dstStart = y * stride;
    const prevStart = (y - 1) * stride;

    for (let i = 0; i < stride; i += 1) {
      const x = raw[rowStart + 1 + i];
      const a = i >= bpp ? reconstructed[dstStart + i - bpp] : 0;
      const b = y > 0 ? reconstructed[prevStart + i] : 0;
      const c = y > 0 && i >= bpp ? reconstructed[prevStart + i - bpp] : 0;

      let value;
      if (filterType === 0) {
        value = x;
      } else if (filterType === 1) {
        value = (x + a) & 0xff;
      } else if (filterType === 2) {
        value = (x + b) & 0xff;
      } else if (filterType === 3) {
        value = (x + ((a + b) >> 1)) & 0xff;
      } else if (filterType === 4) {
        value = (x + paethPredictor(a, b, c)) & 0xff;
      } else {
        throw new Error(`Unsupported PNG scanline filter: ${filterType}`);
      }
      reconstructed[dstStart + i] = value;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  if (colorType === 6) {
    rgba.set(reconstructed);
  } else if (colorType === 2) {
    for (let p = 0, s = 0, d = 0; p < width * height; p += 1, s += 3, d += 4) {
      rgba[d] = reconstructed[s];
      rgba[d + 1] = reconstructed[s + 1];
      rgba[d + 2] = reconstructed[s + 2];
      rgba[d + 3] = 255;
    }
  } else if (colorType === 0) {
    for (let p = 0, d = 0; p < width * height; p += 1, d += 4) {
      const g = reconstructed[p];
      rgba[d] = g;
      rgba[d + 1] = g;
      rgba[d + 2] = g;
      rgba[d + 3] = 255;
    }
  } else if (colorType === 4) {
    for (let p = 0, s = 0, d = 0; p < width * height; p += 1, s += 2, d += 4) {
      const g = reconstructed[s];
      rgba[d] = g;
      rgba[d + 1] = g;
      rgba[d + 2] = g;
      rgba[d + 3] = reconstructed[s + 1];
    }
  } else if (colorType === 3) {
    for (let p = 0, d = 0; p < width * height; p += 1, d += 4) {
      const idx = reconstructed[p];
      rgba[d] = palette[idx * 3] ?? 0;
      rgba[d + 1] = palette[idx * 3 + 1] ?? 0;
      rgba[d + 2] = palette[idx * 3 + 2] ?? 0;
      rgba[d + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }

  return { width, height, bitDepth, colorType, channels, rgba };
}

// ---------------------------------------------------------------------------
// Pixel Life Metrics (batch-r5 vs r10)
// ---------------------------------------------------------------------------

export function rgbToHsv(r, g, b) {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === rf) {
      h = ((gf - bf) / delta + (gf < bf ? 6 : 0)) * 60;
    } else if (max === gf) {
      h = ((bf - rf) / delta + 2) * 60;
    } else {
      h = ((rf - gf) / delta + 4) * 60;
    }
  }
  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

export function rec709Luma(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function quantileFromHistogram(hist, total, q) {
  if (total <= 0) return 0;
  const target = Math.min(total - 1, Math.floor(total * q));
  let acc = 0;
  for (let bin = 0; bin < hist.length; bin += 1) {
    acc += hist[bin];
    if (acc > target) {
      return bin / (hist.length - 1);
    }
  }
  return 1;
}

export function computePixelLifeMetrics(pngOrDecoded, worldModeConfig = null) {
  const cfg = worldModeConfig ?? loadLifeMetrics().worldMode;
  const decoded =
    Buffer.isBuffer(pngOrDecoded) || pngOrDecoded instanceof Uint8Array
      ? decodePng(pngOrDecoded)
      : pngOrDecoded;

  const { width, height, rgba } = decoded;
  const nonBlackMin = cfg.nonBlackLuminanceMin ?? 0.08;
  const crimsonCfg = cfg.crimson ?? {
    hueMaxDeg: 24,
    hueWrapMinDeg: 340,
    minSaturation: 0.65,
    minValue: 0.25,
  };
  const cyanCfg = cfg.cyan ?? {
    hueMinDeg: 165,
    hueMaxDeg: 215,
    minSaturation: 0.45,
    minValue: 0.25,
  };

  const lumaHist = new Uint32Array(HIST_BINS);
  const satHist = new Uint32Array(HIST_BINS);

  let totalPixels = 0;
  let nonBlackCount = 0;
  let crimsonCount = 0;
  let cyanCount = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];

    const luma = rec709Luma(r, g, b);
    const lumaBin = Math.min(HIST_BINS - 1, Math.round(luma * (HIST_BINS - 1)));
    lumaHist[lumaBin] += 1;
    totalPixels += 1;

    const { h, s, v } = rgbToHsv(r, g, b);
    if (luma >= nonBlackMin) {
      const satBin = Math.min(HIST_BINS - 1, Math.round(s * (HIST_BINS - 1)));
      satHist[satBin] += 1;
      nonBlackCount += 1;
    }

    if (
      (h <= crimsonCfg.hueMaxDeg || h >= crimsonCfg.hueWrapMinDeg) &&
      s >= crimsonCfg.minSaturation &&
      v >= crimsonCfg.minValue
    ) {
      crimsonCount += 1;
    }

    if (
      h >= cyanCfg.hueMinDeg &&
      h <= cyanCfg.hueMaxDeg &&
      s >= cyanCfg.minSaturation &&
      v >= cyanCfg.minValue
    ) {
      cyanCount += 1;
    }
  }

  const blackPoint = quantileFromHistogram(lumaHist, totalPixels, 0.05);
  const accentSaturationP95 = quantileFromHistogram(satHist, nonBlackCount, 0.95);
  const vividCrimsonShare = totalPixels > 0 ? crimsonCount / totalPixels : 0;
  const luminousCyanShare = totalPixels > 0 ? cyanCount / totalPixels : 0;

  return {
    width,
    height,
    totalPixels,
    nonBlackPixels: nonBlackCount,
    blackPoint: Number(blackPoint.toFixed(5)),
    accentSaturationP95: Number(accentSaturationP95.toFixed(5)),
    vividCrimsonShare: Number(vividCrimsonShare.toFixed(6)),
    luminousCyanShare: Number(luminousCyanShare.toFixed(6)),
  };
}

export function evaluatePixelLifeMetrics(
  metrics,
  worldModeConfig = null,
  { requireCrimson = true, requireCyan = true } = {},
) {
  const cfg = worldModeConfig ?? loadLifeMetrics().worldMode;
  const failures = [];

  if (metrics.blackPoint > cfg.maxBlackPoint) {
    failures.push(
      `blackPoint ${metrics.blackPoint} exceeds max ${cfg.maxBlackPoint} (r10 lifted-black sedation)`,
    );
  }
  if (metrics.accentSaturationP95 < cfg.minAccentSaturationP95) {
    failures.push(
      `accentSaturationP95 ${metrics.accentSaturationP95} below min ${cfg.minAccentSaturationP95} (desaturated wash)`,
    );
  }
  if (requireCrimson && metrics.vividCrimsonShare < cfg.minVividCrimsonShare) {
    failures.push(
      `vividCrimsonShare ${metrics.vividCrimsonShare} below min ${cfg.minVividCrimsonShare}`,
    );
  }
  if (requireCyan && metrics.luminousCyanShare < cfg.minLuminousCyanShare) {
    failures.push(
      `luminousCyanShare ${metrics.luminousCyanShare} below min ${cfg.minLuminousCyanShare}`,
    );
  }

  return {
    pass: failures.length === 0,
    failures,
    metrics,
  };
}

// ---------------------------------------------------------------------------
// Banned Text Scanner
// ---------------------------------------------------------------------------

export function scanBannedText(text, bannedSubstrings = null) {
  const patterns = bannedSubstrings ?? loadLifeMetrics().bannedSubstrings;
  const source = String(text ?? '');
  const lower = source.toLowerCase();
  const hits = [];

  for (const pattern of patterns) {
    const needle = String(pattern).toLowerCase();
    if (!needle) continue;
    const index = lower.indexOf(needle);
    if (index !== -1) {
      const start = Math.max(0, index - 24);
      const end = Math.min(source.length, index + pattern.length + 24);
      hits.push({
        pattern,
        match: source.slice(index, index + pattern.length),
        excerpt: source.slice(start, end).replace(/\s+/g, ' ').trim(),
      });
    }
  }

  return hits;
}

// ---------------------------------------------------------------------------
// Browser Inspection Helpers (executed inside Playwright page)
// ---------------------------------------------------------------------------

async function extractVisibleText(page, rootSelector = null) {
  return page.evaluate((selector) => {
    const root = selector ? document.querySelector(selector) || document.body : document.body;
    if (!root) return '';

    const visibilityCache = new Map();
    const isElementVisible = (el) => {
      if (!el || el.nodeType !== 1) return false;
      if (visibilityCache.has(el)) return visibilityCache.get(el);

      let curr = el;
      const chain = [];
      let visible = true;
      while (curr && curr.nodeType === 1) {
        if (visibilityCache.has(curr)) {
          visible = visibilityCache.get(curr);
          break;
        }
        chain.push(curr);
        if (curr.hasAttribute('hidden') || curr.getAttribute('aria-hidden') === 'true') {
          visible = false;
          break;
        }
        const style = getComputedStyle(curr);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          parseFloat(style.opacity) === 0
        ) {
          visible = false;
          break;
        }
        if (curr === document.body) break;
        curr = curr.parentElement;
      }

      for (const node of chain) visibilityCache.set(node, visible);
      return visible;
    };

    const parts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const value = node.nodeValue;
      if (value && value.trim()) {
        const parent = node.parentElement;
        if (parent && !parent.closest('script, style, noscript, template')) {
          const closedDetails = parent.closest('details:not([open])');
          const insideClosedSummary =
            closedDetails && parent.closest('summary')?.parentElement === closedDetails;
          if ((!closedDetails || insideClosedSummary) && isElementVisible(parent)) {
            parts.push(value.trim());
          }
        }
      }
      node = walker.nextNode();
    }
    return parts.join('\n');
  }, rootSelector);
}

async function measureHorizontalOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(0, Math.round((doc.scrollWidth - window.innerWidth) * 100) / 100);
  });
}

async function inspectGear1Screen(page, { expectHero = true } = {}) {
  return page.evaluate((shouldExpectHero) => {
    const isVisible = (el) => {
      if (!el) return false;
      if (el.closest('details:not([open])')) return false;
      let curr = el;
      while (curr && curr.nodeType === 1) {
        if (curr.hasAttribute('hidden')) return false;
        const style = getComputedStyle(curr);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          parseFloat(style.opacity) === 0
        ) {
          return false;
        }
        if (curr === document.body) break;
        curr = curr.parentElement;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const deadEndDoors = [];
    for (const selector of ['#worldcraft-door', '#passage-door']) {
      const door = document.querySelector(selector);
      if (door && isVisible(door)) {
        deadEndDoors.push(selector);
      }
    }

    const sheet = document.querySelector('#sheet');
    const heroEl = sheet?.querySelector('.hero-glyph') || sheet?.querySelector('h2.headword');
    const heroKanjiPx =
      heroEl && isVisible(heroEl) ? parseFloat(getComputedStyle(heroEl).fontSize) : null;

    const interactiveKanji = [];
    if (sheet && isVisible(sheet)) {
      const glyphSelectors = [
        '.kanji-formation-glyph',
        '.kanji-formation-sibling',
        '.kanji-formation-word-kanji',
        '.entry-row .row-word',
        '.entry-row .row-self',
        '.chip.t-idiom .big',
      ];
      const seen = new Set();
      for (const el of sheet.querySelectorAll(glyphSelectors.join(', '))) {
        if (!isVisible(el) || seen.has(el)) continue;
        seen.add(el);
        const text = el.textContent.trim();
        if (/[\u4e00-\u9faf]/.test(text)) {
          interactiveKanji.push({
            text: text.slice(0, 16),
            fontSizePx: parseFloat(getComputedStyle(el).fontSize),
            className: el.className,
          });
        }
      }
      // Also include standalone kanji-only chip buttons inside the sheet
      for (const chip of sheet.querySelectorAll('button.chip')) {
        if (!isVisible(chip) || seen.has(chip) || chip.id === 'kanji-course-unit-door') continue;
        const text = chip.textContent.trim();
        if (/^[\u4e00-\u9faf\u3005]{1,4}$/.test(text)) {
          seen.add(chip);
          interactiveKanji.push({
            text,
            fontSizePx: parseFloat(getComputedStyle(chip).fontSize),
            className: chip.className,
          });
        }
      }
    }

    return {
      theme: document.documentElement.getAttribute('data-theme') || 'hokusai',
      expectHero: shouldExpectHero,
      heroKanjiPx,
      deadEndDoors,
      interactiveKanjiCount: interactiveKanji.length,
      minInteractiveKanjiPx: interactiveKanji.length
        ? Math.min(...interactiveKanji.map((item) => item.fontSizePx))
        : null,
      undersizedInteractiveKanji: interactiveKanji.filter((item) => item.fontSizePx < 18),
    };
  }, expectHero);
}

async function inspectGear2AudioDefault(
  page,
  { rootSelector = 'body', requireToggle = false } = {},
) {
  return page.evaluate(
    ({ selector, mustFind }) => {
      const root = selector === 'body' ? document.body : document.querySelector(selector);
      if (!root) {
        return {
          found: false,
          silentByDefault: !mustFind,
          ariaPressed: null,
          className: '',
          labelText: '',
          detail: `root ${selector} not found`,
        };
      }
      const candidates = [
        root.querySelector('button.lw-sfx-btn'),
        root.querySelector('[data-act="sound"]'),
        root.querySelector('#btn-audio-toggle'),
        root.querySelector('[data-audio-toggle]'),
        root.querySelector('button.audio-toggle'),
        ...[...root.querySelectorAll('button')].filter((b) =>
          /\b(audio|sfx|sound effects?|mute)\b/i.test(
            `${b.id} ${b.className} ${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.textContent}`,
          ),
        ),
      ].filter(Boolean);

      const toggle = candidates[0] || null;
      if (!toggle) {
        return {
          found: false,
          silentByDefault: !mustFind,
          ariaPressed: null,
          className: '',
          labelText: '',
          detail: mustFind ? 'required audio toggle not found' : 'no audio toggle mounted',
        };
      }
      const ariaPressed = toggle.getAttribute('aria-pressed');
      const classList = [...toggle.classList];
      const labelText = toggle.textContent.trim();
      const looksOn =
        ariaPressed === 'true' ||
        (mustFind && ariaPressed !== 'false') ||
        classList.includes('is-on') ||
        classList.includes('audio-on') ||
        /\b(?:sfx|audio|sound)\s+on\b/i.test(labelText);

      return {
        found: true,
        silentByDefault: !looksOn,
        ariaPressed,
        className: toggle.className,
        labelText,
      };
    },
    { selector: rootSelector, mustFind: requireToggle },
  );
}

async function inspectGear2Screen(
  page,
  { checkMonoliths = false, checkOverlap = false, rootSelector = 'body' } = {},
) {
  return page.evaluate(
    ({ shouldCheckMonoliths, shouldCheckOverlap, selector }) => {
      const rootEl = selector === 'body' ? document.body : document.querySelector(selector);
      if (!rootEl) {
        return {
          visibleKanjiCount: 0,
          minVisibleKanjiPx: null,
          undersizedKanji: [],
          monoliths: [],
          overlaps: [],
          choiceButtonCount: 0,
          duplicateChoiceIssues: [],
        };
      }
      const parseAlpha = (color) => {
        if (!color || color === 'transparent') return 0;
        const rgba = color.match(/rgba?\(([^)]+)\)/i);
        if (!rgba) return 1;
        const parts = rgba[1].split(/[\s,/]+/).filter(Boolean);
        if (parts.length < 4) return 1;
        return parseFloat(parts[3]);
      };

      const isVisible = (el) => {
        if (!el || el.nodeType !== 1) return false;
        let curr = el;
        while (curr && curr.nodeType === 1) {
          if (curr.hasAttribute('hidden') || curr.getAttribute('aria-hidden') === 'true') {
            return false;
          }
          const style = getComputedStyle(curr);
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            parseFloat(style.opacity) === 0
          ) {
            return false;
          }
          if (curr === document.body) break;
          curr = curr.parentElement;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };

      // 1. All visible kanji legibility
      const kanjiSizes = [];
      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const text = (node.nodeValue || '').trim();
        if (text && /[\u4e00-\u9faf]/.test(text)) {
          const parent = node.parentElement;
          if (
            parent &&
            !parent.closest('script, style, noscript, template') &&
            !parent.closest('details:not([open])') &&
            isVisible(parent)
          ) {
            const fs = parseFloat(getComputedStyle(parent).fontSize);
            kanjiSizes.push({
              text: text.slice(0, 18),
              fontSizePx: fs,
              tag: parent.tagName,
              className: parent.className || '',
            });
          }
        }
        node = walker.nextNode();
      }

      // 2. Monolith checks (Miro box border/background + >= 64px glyph size)
      const monoliths = [];
      if (shouldCheckMonoliths) {
        let els = [...rootEl.querySelectorAll('[data-monolith]')].filter(isVisible);
        let selectorUsed = '[data-monolith]';
        if (els.length === 0) {
          els = [...rootEl.querySelectorAll('.c-tower:not(.is-companion)')].filter(isVisible);
          selectorUsed = '.c-tower:not(.is-companion)';
        }
        if (els.length === 0) {
          els = [...rootEl.querySelectorAll('.lw-eq-node')].filter(isVisible);
          selectorUsed = '.lw-eq-node';
        }
        for (const el of els) {
          const style = getComputedStyle(el);
          const borderTopWidth = parseFloat(style.borderTopWidth) || 0;
          const borderRightWidth = parseFloat(style.borderRightWidth) || 0;
          const borderBottomWidth = parseFloat(style.borderBottomWidth) || 0;
          const borderLeftWidth = parseFloat(style.borderLeftWidth) || 0;
          const hasVisibleBorder =
            (borderTopWidth > 0 &&
              style.borderTopStyle !== 'none' &&
              parseAlpha(style.borderTopColor) > 0.05) ||
            (borderRightWidth > 0 &&
              style.borderRightStyle !== 'none' &&
              parseAlpha(style.borderRightColor) > 0.05) ||
            (borderBottomWidth > 0 &&
              style.borderBottomStyle !== 'none' &&
              parseAlpha(style.borderBottomColor) > 0.05) ||
            (borderLeftWidth > 0 &&
              style.borderLeftStyle !== 'none' &&
              parseAlpha(style.borderLeftColor) > 0.05);

          const bgAlpha = parseAlpha(style.backgroundColor);
          const hasBoxBackground = bgAlpha > 0.08;

          // Measure primary kanji size (text glyph or KanjiVG SVG monolith)
          let glyphPx = 0;
          const glyphCandidates = [
            ...el.querySelectorAll(
              '[data-monolith-glyph], .monolith-glyph, .monolith-kanji, .c-kanji-char, .lw-eq-k, h1, h2, h3, span',
            ),
            el,
          ];
          for (const g of glyphCandidates) {
            if (!isVisible(g)) continue;
            const ownText = [...g.childNodes]
              .filter((n) => n.nodeType === 3)
              .map((n) => n.nodeValue)
              .join('')
              .trim();
            if (/[\u4e00-\u9faf]/.test(ownText)) {
              glyphPx = Math.max(glyphPx, parseFloat(getComputedStyle(g).fontSize) || 0);
            }
          }
          for (const svg of el.querySelectorAll('svg')) {
            if (!isVisible(svg)) continue;
            const rect = svg.getBoundingClientRect();
            glyphPx = Math.max(glyphPx, Math.min(rect.width, rect.height));
          }

          monoliths.push({
            selectorUsed,
            label:
              el.dataset.monolith ||
              el.dataset.kanji ||
              el.textContent.replace(/\s+/g, ' ').trim().slice(0, 12),
            borderTopWidth,
            borderColor: style.borderTopColor,
            backgroundColor: style.backgroundColor,
            borderRadius: style.borderRadius,
            hasVisibleBorder,
            hasBoxBackground,
            glyphPx: Math.round(glyphPx * 10) / 10,
          });
        }
      }

      // 3. Overlapping primary nodes check
      const overlaps = [];
      if (shouldCheckOverlap) {
        const primaryNodes = [
          ...rootEl.querySelectorAll(
            '[data-monolith], [data-primary-node], [data-atlas-node], .c-tower, .lw-eq-node, .lw-fam-btn, .lw-cbtn, .lw-tab',
          ),
        ].filter(isVisible);
        const rects = primaryNodes.map((el) => ({
          el,
          label:
            el.dataset.monolith ||
            el.dataset.primaryNode ||
            el.dataset.atlasNode ||
            el.dataset.kanji ||
            el.textContent.trim().slice(0, 12),
          rect: el.getBoundingClientRect(),
        }));
        for (let i = 0; i < rects.length; i += 1) {
          for (let j = i + 1; j < rects.length; j += 1) {
            const a = rects[i];
            const b = rects[j];
            if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
            const interW =
              Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
            const interH =
              Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
            if (interW > 2 && interH > 2) {
              overlaps.push({
                a: a.label,
                b: b.label,
                overlapPx: {
                  width: Math.round(interW),
                  height: Math.round(interH),
                },
              });
            }
          }
        }
      }

      // 4. Duplicate kanji inside choice buttons / across choice group
      const choiceButtons = [
        ...rootEl.querySelectorAll(
          '[data-radical-choice], [data-probe-choice], [data-choice], .vessel-btn, .plain-choice-btn, .lw-cbtn',
        ),
      ].filter(isVisible);
      const duplicateChoiceIssues = [];
      const seenChoiceKanji = new Map();
      for (const btn of choiceButtons) {
        const visibleKanjiChars = [];
        const btnWalker = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
        let btnNode = btnWalker.nextNode();
        while (btnNode) {
          const parent = btnNode.parentElement;
          if (parent && isVisible(parent)) {
            const matches = (btnNode.nodeValue || '').match(/[\u4e00-\u9faf]/g);
            if (matches) visibleKanjiChars.push(...matches);
          }
          btnNode = btnWalker.nextNode();
        }
        // Check duplicate kanji within the same choice button
        const uniqueInBtn = new Set(visibleKanjiChars);
        if (visibleKanjiChars.length > uniqueInBtn.size) {
          duplicateChoiceIssues.push({
            type: 'within-button',
            kanji: visibleKanjiChars.join(''),
            text: btn.textContent.trim().slice(0, 24),
          });
        }
        const key =
          btn.dataset.radicalChoice ||
          btn.dataset.probeChoice ||
          btn.dataset.choice ||
          visibleKanjiChars.join('');
        if (key) {
          if (seenChoiceKanji.has(key)) {
            duplicateChoiceIssues.push({
              type: 'across-buttons',
              kanji: key,
            });
          }
          seenChoiceKanji.set(key, true);
        }
      }

      return {
        visibleKanjiCount: kanjiSizes.length,
        minVisibleKanjiPx: kanjiSizes.length
          ? Math.min(...kanjiSizes.map((k) => k.fontSizePx))
          : null,
        undersizedKanji: kanjiSizes.filter((k) => k.fontSizePx < 18).slice(0, 12),
        monoliths,
        overlaps,
        choiceButtonCount: choiceButtons.length,
        duplicateChoiceIssues,
      };
    },
    { shouldCheckMonoliths: checkMonoliths, shouldCheckOverlap: checkOverlap, selector: rootSelector },
  );
}

// ---------------------------------------------------------------------------
// Gear 1 Audit Runner
// ---------------------------------------------------------------------------

async function runGear1Checks({ browser, origin, metrics, outDir }) {
  const results = [];
  const blockers = [];
  const kanjiTargets = [
    { char: '職', slug: 'shoku' },
    { char: '識', slug: 'shiki' },
    { char: '織', slug: 'ori' },
  ];
  const looks = [
    { id: 'hokusai', label: 'light' },
    { id: 'yoru', label: 'yoru' },
  ];

  for (const look of looks) {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      const context = await browser.newContext({ viewport });
      await context.addInitScript(SILENCE_INIT_SCRIPT);
      await context.addInitScript((themeId) => {
        try {
          localStorage.setItem('kairo-theme', themeId);
        } catch {
          // ignore storage unavailability
        }
      }, look.id);

      const page = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(String(err)));

      for (const target of kanjiTargets) {
        consoleErrors.length = 0;
        pageErrors.length = 0;

        const screenId = `gear1-${target.slug}-${look.label}-${vpName}`;
        const url = `${origin}/?room=search&kanji=${encodeURIComponent(target.char)}&ui=en`;
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#sheet .hero-glyph, #sheet h2.headword', { timeout: 15000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(350);

        const overflowPx = await measureHorizontalOverflow(page);
        const visibleText = await extractVisibleText(page, '#sheet');
        const bannedHits = scanBannedText(visibleText, metrics.bannedSubstrings);
        const dom = await inspectGear1Screen(page, { expectHero: true });

        let screenshotPath = null;
        if (outDir) {
          screenshotPath = path.join(outDir, `${screenId}.png`);
          await page.screenshot({ path: screenshotPath });
        }

        const screenBlockers = [];
        if (consoleErrors.length > 0) {
          screenBlockers.push(`console errors: ${consoleErrors.join(' | ')}`);
        }
        if (pageErrors.length > 0) {
          screenBlockers.push(`page errors: ${pageErrors.join(' | ')}`);
        }
        if (overflowPx > metrics.legibility.maxHorizontalOverflowPx) {
          screenBlockers.push(
            `horizontal overflow ${overflowPx}px > ${metrics.legibility.maxHorizontalOverflowPx}px`,
          );
        }
        if (bannedHits.length > 0) {
          screenBlockers.push(
            `banned substrings: ${bannedHits.map((h) => `"${h.pattern}"`).join(', ')}`,
          );
        }
        if (dom.deadEndDoors.length > 0) {
          screenBlockers.push(`dead-end doors mounted: ${dom.deadEndDoors.join(', ')}`);
        }
        if (dom.heroKanjiPx == null || dom.heroKanjiPx < metrics.legibility.minPrimaryKanjiPx) {
          screenBlockers.push(
            `hero kanji size ${dom.heroKanjiPx}px < ${metrics.legibility.minPrimaryKanjiPx}px`,
          );
        }
        if (
          dom.minInteractiveKanjiPx != null &&
          dom.minInteractiveKanjiPx < metrics.legibility.minInteractiveKanjiPx
        ) {
          screenBlockers.push(
            `interactive kanji size ${dom.minInteractiveKanjiPx}px < ${metrics.legibility.minInteractiveKanjiPx}px`,
          );
        }

        for (const reason of screenBlockers) {
          blockers.push({ gear: 'gear1', screen: screenId, reason });
        }

        results.push({
          screen: screenId,
          url,
          look: look.id,
          viewport: vpName,
          overflowPx,
          consoleErrorCount: consoleErrors.length,
          pageErrorCount: pageErrors.length,
          bannedHits,
          dom,
          screenshotPath,
          pass: screenBlockers.length === 0,
          blockers: screenBlockers,
        });

        // Click "Practise 職 in words" on 職
        if (target.char === '職') {
          consoleErrors.length = 0;
          pageErrors.length = 0;

          const practiceId = `gear1-shoku-practice-${look.label}-${vpName}`;
          const practiceBtn = page.locator('#kanji-course-unit-door').first();
          const hasBtn = (await practiceBtn.count()) > 0;
          const practiceBlockers = [];

          if (!hasBtn) {
            practiceBlockers.push(
              'missing "Practise 職 in words" button (#kanji-course-unit-door)',
            );
          } else {
            await practiceBtn.click();
            await page.waitForTimeout(450);

            const pOverflow = await measureHorizontalOverflow(page);
            const pText = await extractVisibleText(page);
            const pBanned = scanBannedText(pText, metrics.bannedSubstrings);
            const pDom = await inspectGear1Screen(page, { expectHero: false });

            let pShot = null;
            if (outDir) {
              pShot = path.join(outDir, `${practiceId}.png`);
              await page.screenshot({ path: pShot });
            }

            if (consoleErrors.length > 0) {
              practiceBlockers.push(`console errors: ${consoleErrors.join(' | ')}`);
            }
            if (pageErrors.length > 0) {
              practiceBlockers.push(`page errors: ${pageErrors.join(' | ')}`);
            }
            if (pOverflow > metrics.legibility.maxHorizontalOverflowPx) {
              practiceBlockers.push(
                `horizontal overflow ${pOverflow}px > ${metrics.legibility.maxHorizontalOverflowPx}px`,
              );
            }
            if (pBanned.length > 0) {
              practiceBlockers.push(
                `banned substrings: ${pBanned.map((h) => `"${h.pattern}"`).join(', ')}`,
              );
            }
            if (pDom.deadEndDoors.length > 0) {
              practiceBlockers.push(`dead-end doors mounted: ${pDom.deadEndDoors.join(', ')}`);
            }

            results.push({
              screen: practiceId,
              look: look.id,
              viewport: vpName,
              overflowPx: pOverflow,
              consoleErrorCount: consoleErrors.length,
              pageErrorCount: pageErrors.length,
              bannedHits: pBanned,
              dom: pDom,
              screenshotPath: pShot,
              pass: practiceBlockers.length === 0,
              blockers: practiceBlockers,
            });
          }

          for (const reason of practiceBlockers) {
            blockers.push({ gear: 'gear1', screen: practiceId, reason });
          }
        }
      }

      await context.close();
    }
  }

  return { skipped: false, screens: results, blockers };
}

// ---------------------------------------------------------------------------
// Gear 2 Audit Runner (/?sky=1 & Living World)
// ---------------------------------------------------------------------------

async function isElementClickable(locator) {
  if (!(await locator.isVisible().catch(() => false))) return false;
  return locator
    .evaluate((el) => {
      let cur = el;
      while (cur && cur !== document.documentElement) {
        const s = window.getComputedStyle(cur);
        if (
          s.pointerEvents === 'none' ||
          s.visibility === 'hidden' ||
          Number.parseFloat(s.opacity) < 0.05
        ) {
          return false;
        }
        cur = cur.parentElement;
      }
      return true;
    })
    .catch(() => false);
}

async function clickFirstVisible(page, selectors, textPattern = null) {
  for (const selector of selectors) {
    const loc = page.locator(selector);
    const count = await loc.count();
    for (let i = 0; i < count; i += 1) {
      const candidate = loc.nth(i);
      if (await isElementClickable(candidate)) {
        await candidate.click();
        return true;
      }
    }
  }
  if (textPattern) {
    const buttons = page.locator('button, [role="tab"], a');
    const count = await buttons.count();
    for (let i = 0; i < count; i += 1) {
      const btn = buttons.nth(i);
      if (!(await isElementClickable(btn))) continue;
      const text = (await btn.innerText()).trim();
      if (textPattern.test(text)) {
        await btn.click();
        return true;
      }
    }
  }
  return false;
}

async function runGear2Checks({ browser, origin, siteDir, metrics, outDir }) {
  const requiredGear2Assets = [
    path.join(siteDir, 'index.html'),
    path.join(siteDir, 'sky', 'mount.mjs'),
    path.join(siteDir, 'living-world', 'lw-modal.mjs'),
  ];
  const missingGear2 = requiredGear2Assets.find((filePath) => !existsSync(filePath));
  if (missingGear2) {
    const reason = `Gear 2 entry asset not found at ${missingGear2}`;
    return {
      skipped: false,
      screens: [],
      blockers: [{ gear: 'gear2', screen: 'gear2-boot', reason }],
    };
  }

  const results = [];
  const blockers = [];

  for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(SILENCE_INIT_SCRIPT);
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const skyUrl = `${origin}/?sky=1&ui=en`;
    await page.goto(skyUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);

    // Silent-by-default check before any clicks on the active Gear 2 entry
    const audioDefault = await inspectGear2AudioDefault(page, {
      rootSelector: 'body',
      requireToggle: false,
    });
    if (!audioDefault.silentByDefault) {
      blockers.push({
        gear: 'gear2',
        screen: `gear2-sky-${vpName}`,
        reason: `audio toggle is ON by default (aria-pressed=${audioDefault.ariaPressed}, label="${audioDefault.labelText}")`,
      });
    }

    const views = [
      {
        id: 'sky',
        enter: async () => {
          await page
            .waitForFunction(
              () => {
                const st = window.__bunkiSkyApp?.state;
                return Boolean(st && st !== 'waiting' && st !== 'loading');
              },
              null,
              { timeout: 10000 },
            )
            .catch(() => {});
          return page.evaluate(() => {
            const sky = window.__bunkiSkyApp;
            if (!sky) return false;
            if (
              sky.state === 'mounted' &&
              document.documentElement.getAttribute('data-bunki-sky') === '1'
            ) {
              const canvas = document.querySelector('#bunki-sky canvas');
              const rect = canvas?.getBoundingClientRect();
              return Boolean(rect && rect.width > 0 && rect.height > 0);
            }
            if (
              (sky.state === 'off' || sky.state === 'gave-back') &&
              (sky.reason === 'software drawing' || sky.reason === 'no webgl2')
            ) {
              const layer = document.getElementById('drift-layer');
              const words = document.querySelectorAll('#drift-layer #sky > .word').length;
              return Boolean(layer?.classList.contains('active') && words > 0);
            }
            return false;
          });
        },
        checkAudioDefault: false,
        requireAudioToggle: false,
        checkMonoliths: false,
        checkOverlap: false,
        pixelLife: null,
      },
      {
        id: 'living-world-story',
        enter: async () => {
          const kanjiUrl = `${origin}/?room=search&kanji=${encodeURIComponent('織')}&ui=en`;
          await page.goto(kanjiUrl, { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('button[data-living-world]', { timeout: 15000 });
          const clicked = await clickFirstVisible(page, ['button[data-living-world]']);
          if (!clicked) return false;
          await page.waitForSelector(
            'dialog.lw-dialog[open] [data-pane="scene"]:not(.lw-hidden)',
            { timeout: 15000 },
          );
          return page.evaluate(() => {
            const dlg = document.querySelector('dialog.lw-dialog[open]');
            const pane = dlg?.querySelector('[data-pane="scene"]:not(.lw-hidden)');
            const tab = dlg?.querySelector('.lw-tab[data-view="scene"].is-active');
            return Boolean(pane && tab);
          });
        },
        checkAudioDefault: true,
        requireAudioToggle: true,
        checkMonoliths: true,
        checkOverlap: true,
        pixelLife: { requireCrimson: true, requireCyan: true },
      },
      {
        id: 'living-world-parts',
        enter: async () => {
          const clicked = await clickFirstVisible(
            page,
            [
              'dialog.lw-dialog[open] [data-act="to-craft"]',
              'dialog.lw-dialog[open] .lw-tab[data-view="craft"]',
            ],
            /parts/i,
          );
          if (!clicked) return false;
          await page
            .waitForSelector('dialog.lw-dialog[open] [data-pane="craft"]:not(.lw-hidden)', {
              timeout: 10000,
            })
            .catch(() => {});
          // Switch Parts into Night Lacquer world mode if currently in Day Woodblock so batch-r5 dark pixel life applies cleanly
          const isDayCraft = await page.evaluate(
            () => document.querySelector('dialog.lw-dialog[open]')?.dataset.theme === 'day',
          );
          if (isDayCraft) {
            const toggled = await clickFirstVisible(page, [
              'dialog.lw-dialog[open] [data-act="toggle-wood"]',
            ]);
            if (!toggled) return false;
            await page.waitForTimeout(350);
          }
          const holdBtn = page.locator('dialog.lw-dialog[open] [data-act="hold-open"]').first();
          const holdWasVisible = await isElementClickable(holdBtn);
          if (holdWasVisible) {
            const held = await clickFirstVisible(page, [
              'dialog.lw-dialog[open] [data-act="hold-open"]',
            ]);
            if (!held) return false;
            await page.waitForTimeout(400);
          }
          return page.evaluate((expectHoldActivated) => {
            const dlg = document.querySelector('dialog.lw-dialog[open]');
            const pane = dlg?.querySelector('[data-pane="craft"]:not(.lw-hidden)');
            const tab = dlg?.querySelector('.lw-tab[data-view="craft"].is-active');
            const canvas = dlg?.querySelector('[data-el="craft-canvas"]');
            const rect = canvas?.getBoundingClientRect();
            const holdLabel =
              dlg?.querySelector('[data-act="hold-open"]')?.textContent?.trim() || '';
            const holdOk = !expectHoldActivated || /snap together/i.test(holdLabel);
            return Boolean(
              dlg &&
                dlg.dataset.theme !== 'day' &&
                pane &&
                tab &&
                rect &&
                rect.width > 0 &&
                rect.height > 0 &&
                holdOk,
            );
          }, holdWasVisible);
        },
        checkAudioDefault: false,
        requireAudioToggle: false,
        checkMonoliths: false,
        checkOverlap: true,
        pixelLife: { requireCrimson: true, requireCyan: true },
      },
      {
        id: 'living-world-practice',
        enter: async () => {
          const clicked = await clickFirstVisible(
            page,
            [
              'dialog.lw-dialog[open] [data-act="to-master"]',
              'dialog.lw-dialog[open] .lw-tab[data-view="master"]',
            ],
            /practice/i,
          );
          if (!clicked) return false;
          await page
            .waitForSelector('dialog.lw-dialog[open] [data-pane="master"]:not(.lw-hidden)', {
              timeout: 10000,
            })
            .catch(() => {});
          return page.evaluate(() => {
            const dlg = document.querySelector('dialog.lw-dialog[open]');
            const pane = dlg?.querySelector('[data-pane="master"]:not(.lw-hidden)');
            const tab = dlg?.querySelector('.lw-tab[data-view="master"].is-active');
            const step1 = dlg?.querySelector('[data-spanel="1"]:not(.lw-hidden)');
            if (!pane || !tab || !step1) return false;
            const visibleChoices = [...step1.querySelectorAll('.lw-cbtn')].filter((btn) => {
              const s = getComputedStyle(btn);
              const r = btn.getBoundingClientRect();
              return (
                s.display !== 'none' &&
                s.visibility !== 'hidden' &&
                s.opacity !== '0' &&
                r.width > 0 &&
                r.height > 0
              );
            });
            return visibleChoices.length > 0;
          });
        },
        checkAudioDefault: false,
        requireAudioToggle: false,
        checkMonoliths: false,
        checkOverlap: true,
        pixelLife: null,
      },
    ];

    for (const view of views) {
      consoleErrors.length = 0;
      pageErrors.length = 0;

      const screenId = `gear2-${view.id}-${vpName}`;
      const entered = await view.enter();
      await page.waitForTimeout(500);

      const screenBlockers = [];
      if (!entered) {
        screenBlockers.push(`could not navigate to Gear 2 view "${view.id}"`);
      }

      const rootSelector = view.id.startsWith('living-world') ? 'dialog.lw-dialog[open]' : 'body';
      let viewAudioDefault = view.id === 'sky' ? audioDefault : undefined;
      if (entered && view.checkAudioDefault) {
        viewAudioDefault = await inspectGear2AudioDefault(page, {
          rootSelector,
          requireToggle: Boolean(view.requireAudioToggle),
        });
        if (view.requireAudioToggle && !viewAudioDefault.found) {
          screenBlockers.push(
            `required audio toggle not found in Gear 2 view (${viewAudioDefault.detail || rootSelector})`,
          );
        } else if (!viewAudioDefault.silentByDefault) {
          screenBlockers.push(
            `audio toggle is ON by default (aria-pressed=${viewAudioDefault.ariaPressed}, label="${viewAudioDefault.labelText}")`,
          );
        }
      }

      const overflowPx = await measureHorizontalOverflow(page);
      const visibleText = await extractVisibleText(page, rootSelector);
      const bannedHits = scanBannedText(visibleText, metrics.bannedSubstrings);
      const dom = await inspectGear2Screen(page, {
        checkMonoliths: view.checkMonoliths,
        checkOverlap: view.checkOverlap,
        rootSelector,
      });

      const pngBuffer = await page.screenshot();
      let screenshotPath = null;
      if (outDir) {
        screenshotPath = path.join(outDir, `${screenId}.png`);
        await writeFile(screenshotPath, pngBuffer);
      }

      let pixelLifeReport = null;
      if (view.pixelLife) {
        const computed = computePixelLifeMetrics(pngBuffer, metrics.worldMode);
        pixelLifeReport = evaluatePixelLifeMetrics(computed, metrics.worldMode, view.pixelLife);
        if (!pixelLifeReport.pass) {
          for (const fail of pixelLifeReport.failures) {
            screenBlockers.push(`pixel life metric failed: ${fail}`);
          }
        }
      }

      if (consoleErrors.length > 0) {
        screenBlockers.push(`console errors: ${consoleErrors.join(' | ')}`);
      }
      if (pageErrors.length > 0) {
        screenBlockers.push(`page errors: ${pageErrors.join(' | ')}`);
      }
      if (overflowPx > metrics.legibility.maxHorizontalOverflowPx) {
        screenBlockers.push(
          `horizontal overflow ${overflowPx}px > ${metrics.legibility.maxHorizontalOverflowPx}px`,
        );
      }
      if (bannedHits.length > 0) {
        screenBlockers.push(
          `banned substrings: ${bannedHits.map((h) => `"${h.pattern}"`).join(', ')}`,
        );
      }
      if (view.checkMonoliths) {
        if (dom.monoliths.length === 0) {
          screenBlockers.push('no Avenue monolith elements found ([data-monolith])');
        }
        for (const m of dom.monoliths) {
          if (m.hasVisibleBorder) {
            screenBlockers.push(
              `Miro box border on Avenue monolith "${m.label}" (borderTopWidth=${m.borderTopWidth}px, color=${m.borderColor})`,
            );
          }
          if (m.hasBoxBackground) {
            screenBlockers.push(
              `Miro box background on Avenue monolith "${m.label}" (backgroundColor=${m.backgroundColor})`,
            );
          }
          if (m.glyphPx < metrics.legibility.minGear2MonolithPx) {
            screenBlockers.push(
              `Avenue monolith "${m.label}" glyph ${m.glyphPx}px < ${metrics.legibility.minGear2MonolithPx}px`,
            );
          }
        }
      }
      if (dom.overlaps.length > 0) {
        screenBlockers.push(
          `overlapping primary nodes: ${dom.overlaps.map((o) => `${o.a}∩${o.b}`).join(', ')}`,
        );
      }
      if (dom.duplicateChoiceIssues.length > 0) {
        screenBlockers.push(
          `duplicate kanji in choice buttons: ${dom.duplicateChoiceIssues.map((d) => `${d.type}:${d.kanji}`).join(', ')}`,
        );
      }
      if (
        dom.minVisibleKanjiPx != null &&
        dom.minVisibleKanjiPx < metrics.legibility.minInteractiveKanjiPx
      ) {
        const sample = dom.undersizedKanji
          .slice(0, 3)
          .map((k) => `"${k.text}"@${k.fontSizePx}px`)
          .join(', ');
        screenBlockers.push(
          `visible kanji below ${metrics.legibility.minInteractiveKanjiPx}px floor (${sample})`,
        );
      }

      for (const reason of screenBlockers) {
        blockers.push({ gear: 'gear2', screen: screenId, reason });
      }

      results.push({
        screen: screenId,
        view: view.id,
        viewport: vpName,
        audioDefault: viewAudioDefault,
        overflowPx,
        consoleErrorCount: consoleErrors.length,
        pageErrorCount: pageErrors.length,
        bannedHits,
        dom,
        pixelLife: pixelLifeReport,
        screenshotPath,
        pass: screenBlockers.length === 0,
        blockers: screenBlockers,
      });
    }

    await context.close();
  }

  return { skipped: false, screens: results, blockers };
}

// ---------------------------------------------------------------------------
// Orchestrator + CLI Entrypoint
// ---------------------------------------------------------------------------

export async function runTasteLint({
  site,
  out = null,
  only = 'all',
  metricsPath = DEFAULT_METRICS_PATH,
}) {
  if (!site) throw new Error('--site <built-site-dir> is required');
  if (!['gear1', 'gear2', 'all'].includes(only)) {
    throw new Error(`Invalid --only value "${only}" (expected gear1, gear2, or all)`);
  }

  const siteDir = path.resolve(site);
  const outDir = out ? path.resolve(out) : null;
  if (outDir) {
    await mkdir(outDir, { recursive: true });
  }

  const metrics = loadLifeMetrics(metricsPath);
  const loadCjs = createRequire(import.meta.url);
  const { startStaticHost } = loadCjs(
    path.join(REPO_ROOT, 'prototypes', 'bunki-desktop', 'lib', 'static-host.cjs'),
  );

  const host = await startStaticHost({ site: siteDir, port: 0 });
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });

  try {
    const gear1 =
      only === 'gear1' || only === 'all'
        ? await runGear1Checks({ browser, origin: host.origin, metrics, outDir })
        : { skipped: true, reason: '--only gear2', screens: [], blockers: [] };

    const gear2 =
      only === 'gear2' || only === 'all'
        ? await runGear2Checks({
            browser,
            origin: host.origin,
            siteDir,
            metrics,
            outDir,
          })
        : { skipped: true, reason: '--only gear1', screens: [], blockers: [] };

    const allBlockers = [...gear1.blockers, ...gear2.blockers];
    const report = {
      schemaVersion: 1,
      timestamp: new Date().toISOString(),
      only,
      verdict: allBlockers.length === 0 ? 'PASS' : 'BLOCKER',
      blockerCount: allBlockers.length,
      blockers: allBlockers,
      thresholds: metrics,
      gear1,
      gear2,
    };

    if (outDir) {
      await writeFile(
        path.join(outDir, 'taste-lint-report.json'),
        `${JSON.stringify(report, null, 2)}\n`,
        'utf8',
      );
    }

    return report;
  } finally {
    await browser.close();
    await host.close();
  }
}

function parseCliArgs(argv) {
  const opts = { site: null, out: null, only: 'all', help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--site') {
      opts.site = argv[i + 1] ?? null;
      i += 1;
    } else if (arg === '--out') {
      opts.out = argv[i + 1] ?? null;
      i += 1;
    } else if (arg === '--only') {
      opts.only = argv[i + 1] ?? 'all';
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help || !opts.site) {
    console.log(
      'Usage: node scripts/taste-lint.mjs --site <built-site-dir> [--out <dir>] [--only gear1|gear2|all]',
    );
    process.exit(opts.help ? 0 : 2);
  }

  const report = await runTasteLint(opts);
  const g1Count = report.gear1.screens.length;
  const g2Count = report.gear2.screens.length;
  console.log(
    `[taste-lint] verdict=${report.verdict} blockers=${report.blockerCount} gear1Screens=${g1Count} gear2Screens=${g2Count}${
      report.gear2.skipped ? ` (gear2 skipped: ${report.gear2.reason})` : ''
    }`,
  );
  if (opts.out) {
    console.log(
      `[taste-lint] report=${path.join(path.resolve(opts.out), 'taste-lint-report.json')}`,
    );
  }
  for (const b of report.blockers) {
    console.error(`  [BLOCKER] [${b.gear}] ${b.screen}: ${b.reason}`);
  }
  process.exit(report.blockerCount === 0 ? 0 : 1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(`[taste-lint] fatal: ${err.message}`);
    process.exit(2);
  });
}
