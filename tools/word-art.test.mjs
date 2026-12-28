/** Word art: every picture belongs to one dictionary entry, can be read, says whose it is, and is on the site. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { corridorAssetFiles } from '../scripts/corridor-assets.mjs';
import {
  loadWordArt,
  wordArtCredit,
  wordArtFor,
  wordArtReady,
} from '../prototypes/corridor/modules/word-art.mjs';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '../prototypes/corridor');
const read = (path) => readFileSync(join(CORRIDOR, path), 'utf8');
const { words } = JSON.parse(read('word-art/index.json'));
const quick = JSON.parse(read('data/share_alike/dict.json')).words;
const full = Object.values(JSON.parse(read('data/share_alike/dict-v2/index.json'))).find(
  (value) => Array.isArray(value) && value.length > 1000,
);
const bySeq = new Map(full.map((row) => [row[0], row]));
const kana = (text) =>
  text.replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** the real size of a webp, from its own first bytes */
function webpSize(file) {
  const b = readFileSync(file);
  const chunk = b.toString('latin1', 12, 16);
  if (chunk === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (chunk === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  const bits = b.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}
const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (hex) =>
  [0.2126, 0.7152, 0.0722].reduce(
    (sum, k, i) => sum + k * channel(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255),
    0,
  );
const contrast = (a, b) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('the record of the pictures', () => {
  it('has one picture for one entry', () => {
    expect(new Set(words.map((row) => row.seq)).size).toBe(words.length);
    expect(new Set(words.map((row) => `${row.word}\n${row.reading}`)).size).toBe(words.length);
  });

  it.each(words.map((row) => [row.word, row]))('%s names its own dictionary entry', (_, row) => {
    const entry = bySeq.get(row.seq);
    expect(entry, `no entry ${row.seq}`).toBeTruthy();
    const forms = [entry[1], entry[2], ...entry[4], ...entry[5]];
    expect(forms).toContain(row.word);
    expect([entry[2], ...entry[5]].map(kana)).toContain(kana(row.reading));
  });

  it('is reached by its spelling and reading alone only where that names one entry', () => {
    // a quick-dictionary answer carries no number, so its spelling and reading must settle it: the picture's entry is
    // the commonest one written and read so
    for (const row of words) {
      const same = full.filter(
        (entry) =>
          [entry[1], ...entry[4], entry[2]].includes(row.word) &&
          [entry[2], ...entry[5]].map(kana).includes(kana(row.reading)),
      );
      const first = quick[row.word];
      if (same.length > 1 && first)
        expect(bySeq.get(row.seq)[6].concat(bySeq.get(row.seq)[3]).join(' ')).toContain(first.m[0]);
    }
  });

  it.each(words.map((row) => [row.word, row]))(
    '%s has its file, its size and its words',
    (_, row) => {
      const file = join(CORRIDOR, 'word-art', row.file);
      expect(existsSync(file)).toBe(true);
      expect(webpSize(file)).toEqual([row.w, row.h]);
      expect(statSync(file).size).toBeLessThan(320_000);
      expect(row.h / row.w).toBeGreaterThan(1.1);
      expect(row.alt.ja && row.alt.en && row.en).toBeTruthy();
      expect(contrast(row.ground, row.ink)).toBeGreaterThanOrEqual(7);
      expect(['open', 'lettered']).toContain(row.kind);
      if (row.kind === 'open') {
        expect(['brush', 'print']).toContain(row.face);
        expect(row.say.every((at) => at >= 0 && at <= 1)).toBe(true);
      }
    },
  );

  it('keeps no picture without a record, and stays small', () => {
    const files = readdirSync(join(CORRIDOR, 'word-art')).filter((name) => name.endsWith('.webp'));
    expect(files.sort()).toEqual(words.map((row) => row.file).sort());
    const bytes = files.reduce(
      (sum, name) => sum + statSync(join(CORRIDOR, 'word-art', name)).size,
      0,
    );
    expect(bytes).toBeLessThan(20_000_000);
  });

  it('says whose every picture is', () => {
    for (const row of words) {
      expect(Boolean(row.work) !== Boolean(row.made), row.word).toBe(true);
      if (row.work) expect(row.work.museum && row.work.number && row.work.license).toBeTruthy();
      expect(wordArtCredit(row, 'en')).toMatch(
        row.made ? /^Picture: Bunki’s own/u : /Smithsonian/u,
      );
      expect(wordArtCredit(row, 'ja')).toMatch(/^絵：/u);
    }
  });
});

describe('finding a picture', () => {
  it('shows nothing before the record is read, or when it cannot be', async () => {
    expect(wordArtFor({ spellings: ['届く'], reading: 'とどく' })).toBe(null);
    await loadWordArt(async () => {
      throw new Error('offline');
    });
    expect(wordArtReady()).toBe(false);

    // A pending navigation may start on either side of the idle callback.
    vi.resetModules();
    const page = await import('../prototypes/corridor/modules/word-art.mjs');
    const fetch = vi.fn(async (_url, { signal }) => {
      if (!signal) return globalThis.Response.json({ words });
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    });
    vi.stubGlobal('fetch', fetch);
    try {
      const gone = new globalThis.AbortController();
      gone.abort();
      await page.warmWordArt(gone.signal);
      expect(fetch).not.toHaveBeenCalled();
      const leaving = new globalThis.AbortController();
      const warming = page.warmWordArt(leaving.signal);
      expect(fetch).toHaveBeenCalledWith('word-art/index.json', { signal: leaving.signal });
      leaving.abort();
      await warming;
      expect(page.wordArtReady()).toBe(false);
      await page.loadWordArt();
      expect(page.wordArtReady()).toBe(true);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('asks for nothing where the app is opened from a file', async () => {
    vi.resetModules();
    const fetch = vi.fn();
    vi.stubGlobal('location', { protocol: 'file:' });
    vi.stubGlobal('fetch', fetch);
    const packaged = await import('../prototypes/corridor/modules/word-art.mjs');
    await packaged.loadWordArt();
    vi.unstubAllGlobals();
    expect(fetch).not.toHaveBeenCalled();
    expect(packaged.wordArtReady()).toBe(true);
    expect(packaged.wordArtFor({ spellings: ['届く'], reading: 'とどく' })).toBe(null);
  });

  describe('once it is read', () => {
    beforeAll(() => loadWordArt(async () => ({ words })));

    it('finds a word by its spelling and reading, and by its number where one is known', () => {
      const row = words.find((one) => one.word === '届く');
      expect(wordArtFor({ spellings: ['届く'], reading: 'とどく' })).toBe(row);
      expect(
        wordArtFor({ spellings: ['届く'], reading: 'とどく', seqs: [undefined, '', row.seq] }),
      ).toBe(row);
      expect(wordArtFor({ spellings: ['届く'], reading: 'とどく', seqs: [Number(row.seq)] })).toBe(
        row,
      );
    });

    it('never gives one entry the picture of another', () => {
      expect(wordArtFor({ spellings: ['開く'], reading: 'ひらく' })).toBe(null);
      expect(wordArtFor({ spellings: ['開く'], reading: 'あく' })?.word).toBe('開く');
      expect(wordArtFor({ spellings: ['届く'], reading: 'とどく', seqs: ['1'] })).toBe(null);
      expect(wordArtFor({ spellings: ['届く'], reading: '' })).toBe(null);
    });
  });
});

describe('the app', () => {
  it('takes the pictures, their record and their styles along to the built site', () => {
    const packed = new Set(
      corridorAssetFiles(CORRIDOR).map((file) => relative(CORRIDOR, file).split(sep).join('/')),
    );
    for (const path of [
      'word-art.css',
      'word-art/index.json',
      'modules/word-art.mjs',
      ...words.map((row) => `word-art/${row.file}`),
    ])
      expect(packed.has(path), path).toBe(true);
  });

  it('keeps the record for a first visit offline, and no picture', () => {
    const shell = /const SHELL = \[([\s\S]*?)\];/u.exec(read('sw.js'))[1];
    for (const path of ['modules/word-art.mjs', 'word-art.css', 'word-art/index.json'])
      expect(shell).toContain(`'${path}'`);
    expect(shell).not.toMatch(/word-art\/[^']+\.webp/u);
  });
});
