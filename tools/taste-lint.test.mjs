import { Buffer } from 'node:buffer';
import { deflateSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import {
  computePixelLifeMetrics,
  decodePng,
  evaluatePixelLifeMetrics,
  loadLifeMetrics,
  scanBannedText,
} from '../scripts/taste-lint.mjs';

// ---------------------------------------------------------------------------
// Minimal Pure-Node PNG Encoder for Synthetic Controls (supports all 5 filters)
// ---------------------------------------------------------------------------

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodeSyntheticPng({ width, height, pixels, colorType = 6, rowFilterForY = () => 0 }) {
  const bpp = colorType === 2 ? 3 : 4;
  const stride = width * bpp;
  const raw = Buffer.alloc(height * (stride + 1));

  for (let y = 0; y < height; y += 1) {
    const filter = rowFilterForY(y);
    const rowOut = y * (stride + 1);
    raw[rowOut] = filter;
    const rowIn = y * stride;
    const prevIn = (y - 1) * stride;

    for (let i = 0; i < stride; i += 1) {
      const x = pixels[rowIn + i];
      const a = i >= bpp ? pixels[rowIn + i - bpp] : 0;
      const b = y > 0 ? pixels[prevIn + i] : 0;
      const c = y > 0 && i >= bpp ? pixels[prevIn + i - bpp] : 0;

      let encoded;
      if (filter === 0) encoded = x;
      else if (filter === 1) encoded = (x - a) & 0xff;
      else if (filter === 2) encoded = (x - b) & 0xff;
      else if (filter === 3) encoded = (x - ((a + b) >> 1)) & 0xff;
      else if (filter === 4) encoded = (x - paeth(a, b, c)) & 0xff;
      else throw new Error(`Unknown filter ${filter}`);

      raw[rowOut + 1 + i] = encoded;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    PNG_SIG,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function fillRgbaBuffer(width, height, painter) {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = painter(x, y);
      const idx = (y * width + x) * 4;
      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = a;
    }
  }
  return pixels;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('design/canon/life-metrics.json & pure-Node PNG pixel decoder', () => {
  it('loads canonical thresholds without private machine leaks', () => {
    const metrics = loadLifeMetrics();
    expect(metrics.worldMode.maxBlackPoint).toBe(0.06);
    expect(metrics.worldMode.minAccentSaturationP95).toBe(0.5);
    expect(metrics.worldMode.minVividCrimsonShare).toBe(0.0008);
    expect(metrics.worldMode.minLuminousCyanShare).toBe(0.0005);
    expect(metrics.legibility.minPrimaryKanjiPx).toBe(28);
    expect(metrics.legibility.minGear2MonolithPx).toBe(64);
    expect(metrics.legibility.minInteractiveKanjiPx).toBe(18);
    expect(metrics.legibility.maxHorizontalOverflowPx).toBe(1);
    expect(metrics.bannedSubstrings).toContain('kvg:');
    expect(metrics.bannedSubstrings).toContain('FSRS');
  });

  it('decodes 8-bit RGBA PNG across all 5 scanline filters (None, Sub, Up, Average, Paeth)', () => {
    const width = 20;
    const height = 15;
    const pixels = fillRgbaBuffer(width, height, (x, y) => [
      (x * 13 + y * 7) & 0xff,
      (x * 5 + y * 19) & 0xff,
      (x * 23 + y * 3) & 0xff,
      255,
    ]);

    const png = encodeSyntheticPng({
      width,
      height,
      pixels,
      colorType: 6,
      rowFilterForY: (y) => y % 5,
    });

    const decoded = decodePng(png);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.colorType).toBe(6);
    expect(decoded.rgba).toEqual(pixels);
  });

  it('decodes 8-bit RGB (colorType=2) PNG across all 5 scanline filters into RGBA', () => {
    const width = 10;
    const height = 10;
    const rgb = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 3;
        rgb[i] = (x * 25) & 0xff;
        rgb[i + 1] = (y * 25) & 0xff;
        rgb[i + 2] = ((x + y) * 12) & 0xff;
      }
    }

    const png = encodeSyntheticPng({
      width,
      height,
      pixels: rgb,
      colorType: 2,
      rowFilterForY: (y) => y % 5,
    });

    const decoded = decodePng(png);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.rgba.length).toBe(width * height * 4);
    for (let p = 0; p < width * height; p += 1) {
      expect(decoded.rgba[p * 4]).toBe(rgb[p * 3]);
      expect(decoded.rgba[p * 4 + 1]).toBe(rgb[p * 3 + 1]);
      expect(decoded.rgba[p * 4 + 2]).toBe(rgb[p * 3 + 2]);
      expect(decoded.rgba[p * 4 + 3]).toBe(255);
    }
  });
});

describe('batch-r5 vs r10 pixel life metrics', () => {
  const thresholds = loadLifeMetrics().worldMode;

  it('PASSES positive control: batch-r5-like deep blue-hour buffer with crimson + cyan accents', () => {
    const width = 100;
    const height = 100;
    // 78% deep blue-hour ground (#050912, luma ~0.035), 14% slate monolith (#24364a),
    // 4% vivid crimson 糸 cord (#ff3629), 4% luminous cyan 戠 beam (#3ee8ff)
    const pixels = fillRgbaBuffer(width, height, (x, y) => {
      if (y >= 46 && y < 50) return [62, 232, 255, 255]; // cyan beam (4%)
      if (x >= 20 && x < 24) return [255, 54, 41, 255]; // crimson 糸 cord (4%)
      if (x >= 40 && x < 54) return [36, 54, 74, 255]; // architectural slate monolith
      return [5, 9, 18, 255]; // deep blue-hour shadow (~0.035 luma)
    });

    const png = encodeSyntheticPng({
      width,
      height,
      pixels,
      colorType: 6,
      rowFilterForY: (y) => y % 5,
    });

    const metrics = computePixelLifeMetrics(png, thresholds);
    const evaluation = evaluatePixelLifeMetrics(metrics, thresholds);

    expect(metrics.blackPoint).toBeLessThanOrEqual(thresholds.maxBlackPoint);
    expect(metrics.accentSaturationP95).toBeGreaterThanOrEqual(thresholds.minAccentSaturationP95);
    expect(metrics.vividCrimsonShare).toBeGreaterThanOrEqual(thresholds.minVividCrimsonShare);
    expect(metrics.luminousCyanShare).toBeGreaterThanOrEqual(thresholds.minLuminousCyanShare);
    expect(evaluation.pass).toBe(true);
    expect(evaluation.failures).toEqual([]);
  });

  it('FAILS negative control: r10-like muddy grey sedated buffer (luma ~0.16, saturation ~0.25)', () => {
    const width = 100;
    const height = 100;
    // Lifted muddy slate-grey wash: RGB(38, 42, 48) -> luma ~0.163, saturation ~0.208
    // plus slightly brighter desaturated grey structure RGB(60, 68, 80) -> luma ~0.264, sat 0.25
    const pixels = fillRgbaBuffer(width, height, (x) => {
      if (x >= 30 && x < 70) return [60, 68, 80, 255];
      return [38, 42, 48, 255];
    });

    const png = encodeSyntheticPng({
      width,
      height,
      pixels,
      colorType: 6,
      rowFilterForY: (y) => y % 5,
    });

    const metrics = computePixelLifeMetrics(png, thresholds);
    const evaluation = evaluatePixelLifeMetrics(metrics, thresholds);

    expect(metrics.blackPoint).toBeGreaterThan(thresholds.maxBlackPoint);
    expect(metrics.accentSaturationP95).toBeLessThan(thresholds.minAccentSaturationP95);
    expect(evaluation.pass).toBe(false);
    expect(evaluation.failures.some((msg) => msg.includes('blackPoint'))).toBe(true);
    expect(evaluation.failures.some((msg) => msg.includes('accentSaturationP95'))).toBe(true);
  });
});

describe('scanBannedText()', () => {
  it('catches raw DB IDs, internal architecture jargon, and broken-loader copy', () => {
    const offendingSamples = [
      'kanjivg-職 · kvg:08b58-g1',
      'example-shard-1369 · /1369/0/0',
      'GEAR 1 · Calm Reading Plane',
      'Gear 1 · Calm Reading Plane',
      'Encode in World — no FSRS move yet',
      'This preview could not load',
      'The passage could not load',
      'Source-backed character relationships',
      'This is not a first-try check',
      'without receiving credit',
      'words · /words/shokugyou',
    ];

    for (const sample of offendingSamples) {
      const hits = scanBannedText(sample);
      expect(hits.length, `expected banned hit in: ${sample}`).toBeGreaterThan(0);
    }
  });

  it('passes clean Japanese and English learner copy', () => {
    const cleanCopy = [
      '職 ショク — post, employment, work',
      '職業（しょくぎょう）occupation, profession',
      '織・識・職 share the phonetic spine 戠 (ショク / シキ).',
      'Drag left to unravel the thread radical 糸 and reveal its open cavity.',
      'Choose the kanji that fits the sentence in plain type.',
      '新しい組織を立ち上げる。',
      'Review these 3 characters in real words — meanings and readings.',
    ].join('\n');

    expect(scanBannedText(cleanCopy)).toEqual([]);
  });
});
