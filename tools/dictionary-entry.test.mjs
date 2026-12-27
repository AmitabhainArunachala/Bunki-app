/* global URL, process, document, window */
// The dictionary entry, whatever the word: its text carries its sources, a teacher's words outlive a rebuild, and the page
// holds from a phone to a very wide window, in the browsers of a Mac, an iPhone and a PC. The word used here is a plain one
// and every text about it is made up (design/studio/dictionary/sample.mjs). Each check is shown a planted fault first.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { alone, pack, parts, standAlone } from '../design/studio/dictionary/build.mjs';
import { linkFaults, serve } from '../design/studio/dictionary/check.mjs';
import { DISC, TONE, packing, sample } from '../design/studio/dictionary/sample.mjs';
import { faults } from '../design/studio/dictionary/schema.mjs';
import {
  paperFaults,
  silent,
  soundFaults,
  survey,
  widthFaults,
} from '../design/studio/dictionary/walk.mjs';

const tokens = JSON.parse(
  readFileSync(new URL('../design/studio/dictionary/tokens.json', import.meta.url), 'utf8'),
);
const packed = (entry, more = {}) => {
  const { says } = pack(entry, packing());
  return { says, ...pack(entry, { ...packing(Object.keys(says)), ...more }) };
};

describe('an entry on paper', () => {
  it('is sound with everything in it, and with nothing but a word, a reading and one meaning', () => {
    expect(faults(sample())).toEqual([]);
    expect(faults(sample({ bare: true }))).toEqual([]);
    expect(packed(sample({ bare: true })).word.html).toContain('犬');
  });

  it.each([
    ['a text without a license', (e) => (e.claims.lead.license = ''), /lead: no license/u],
    [
      'a source nobody listed',
      (e) => (e.claims.lead.source = 'nowhere'),
      /nowhere is not in the list/u,
    ],
    [
      'AI text shown as a reference',
      (e) => (e.claims.core.source_type = 'primary_reference'),
      /AI text passed off/u,
    ],
    [
      'an AI draft that is sure of itself',
      (e) => (e.claims.core.confidence = 'high'),
      /unchecked/u,
    ],
    [
      'a check by nobody',
      (e) => (e.claims.core.source_type = 'human_verified'),
      /not who or when/u,
    ],
    ['a text with no record', (e) => delete e.claims.pitch, /has no record/u],
    ['a record nothing shows', (e) => (e.core = null), /nothing shows it/u],
    [
      'a meaning without the dictionary’s own words',
      (e) => (e.senses[1].full = null),
      /always be kept/u,
    ],
    ['a pitch past the end of the word', (e) => (e.pitch.n = 5), /does not fit/u],
    ['a kanji without a reading', (e) => (e.sentences[0].words[0].r = ''), /has no reading/u],
    ['a link that is not secure', (e) => (e.sources.jmdict.url = 'http://example.org'), /https/u],
  ])('is turned back for %s', (_, plant, said) => {
    const entry = sample();
    plant(entry);
    expect(faults(entry).join('\n')).toMatch(said);
  });

  it('keeps a teacher’s words when the draft under them changes, and says so', () => {
    const first = sample();
    const core = first.claims.core;
    const review = {
      id: 'core',
      action: 'edit',
      text: 'What the teacher wrote.',
      by: 'A teacher',
      at: '2026-12-26T00:00:00Z',
      base: core.base,
    };
    const kept = sample({ reviews: [review] }).claims.core;
    expect(kept).toMatchObject({ text: 'What the teacher wrote.', source_type: 'human_verified' });
    expect(kept.review.stale).toBe(false);
    const later = sample({
      reviews: [review],
      change: (q) => (q.notes.core = 'Another draft.'),
    }).claims.core;
    expect(later).toMatchObject({ text: 'What the teacher wrote.', draft: 'Another draft.' });
    expect(later.review.stale).toBe(true);
  });

  it('prints ink on every paper band at the promised contrast', () => {
    expect(paperFaults(tokens)).toEqual([]);
    const grey = { ...tokens, bands: { ...tokens.bands, use: '#b9b2a2' } };
    expect(paperFaults(grey)).toHaveLength(1);
  });

  it('names a line that has no recording, and a link that is gone', async () => {
    const { word, says } = packed(sample());
    expect(silent(word, says)).toEqual([]);
    delete word.voice.いぬ;
    expect(silent(word, says)).toEqual(['いぬ']);
    const ask = async (url) => ({
      ok: url.endsWith('ok'),
      status: url.endsWith('gone') ? 404 : 403,
    });
    const links = await linkFaults(['https://a/ok', 'https://a/gone', 'https://a/shy'], ask);
    expect(links.out).toEqual(['gone (404): https://a/gone']);
    expect(links.unsure).toEqual(['403 https://a/shy']);
  });
});

// Two browsers, so only where there is room for them: on GitHub's machines, or when asked for.
describe('which entries a spelling and a reading name', () => {
  // The builder asks the dictionary's index, read once for all words. The shards are the dictionary itself: read
  // whole here, entry by entry, they have to give the same answer for every word asked.
  const at = new URL('../prototypes/corridor/data/share_alike/dict-v2/', import.meta.url);
  const text = (form) => (Array.isArray(form) ? form[0] : form);
  const shards = readdirSync(at)
    .filter((f) => /^[0-9a-f]{2}\.json$/u.test(f))
    .flatMap((f) => JSON.parse(readFileSync(new URL(f, at), 'utf8')).entries);
  // every spelling with every reading of its entry, and the entries those two name
  const pairs = new Map();
  for (const row of shards)
    for (const f of row[1])
      for (const k of row[2]) {
        const key = `${text(f)}\n${text(k)}`;
        pairs.set(key, [...(pairs.get(key) ?? []), String(row[0])]);
      }
  const fromShards = (w, reading) => {
    const seen = new Set(pairs.get(`${w.word}\n${reading}`));
    if (!seen.has(w.seq))
      throw new Error(`${w.word} ${reading}: the app's dictionary has no entry ${w.seq}`);
    return seen.size === 1;
  };
  const answer = (ask, w, reading) => {
    try {
      return String(ask(w, reading));
    } catch (error) {
      return `refused: ${error.message}`;
    }
  };
  // 500 different words: 30 whose spelling and reading name several entries, 470 that name one
  const spaced = (list, n) =>
    Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
  const several = [...pairs].filter(([, ids]) => ids.length > 1);
  const single = [...pairs].filter(([, ids]) => ids.length === 1);
  const asked = [...spaced(several, 30), ...spaced(single, 470)].map(([key, ids]) => [
    { word: key.split('\n')[0], seq: ids.at(-1) },
    key.split('\n')[1],
  ]);
  const probes = [
    ...asked,
    [{ word: asked[0][0].word, seq: '9999999' }, asked[0][1]], // a number the dictionary does not have
    [asked[40][0], 'ん'], // the right number, a reading that is not its own
    [{ word: 'ヽ', seq: '1000000' }, 'ヽ'], // a word written only in kana has no spelling to be found by
  ];
  const differing = (ask) =>
    probes.filter(([w, r]) => answer(ask, w, r) !== answer(fromShards, w, r));

  it('gives for 500 words the answer the shards give, and refuses what they refuse', () => {
    expect(shards.length).toBe(70890);
    expect(new Set(asked.map(([w, r]) => `${w.word}\n${r}`)).size).toBe(500);
    // planted: a helper that calls every word the only one of its spelling and reading is caught 30 times
    expect(differing((w, r) => fromShards(w, r) || true)).toHaveLength(30);
    // planted: one that never refuses is caught at each of the three refusals
    expect(differing((w, r) => answer(fromShards, w, r) === 'true')).toHaveLength(3);
    expect(differing(alone)).toEqual([]);
    expect(asked.filter(([w, r]) => !alone(w, r))).toHaveLength(30);
    expect(probes.slice(500).map(([w, r]) => answer(alone, w, r))).toEqual([
      expect.stringMatching(/^refused: .* has no entry 9999999$/u),
      expect.stringMatching(/^refused: .* ん: the app's dictionary has no entry \d{7}$/u),
      "refused: ヽ ヽ: the app's dictionary has no entry 1000000",
    ]);
  });

  it('reads the dictionary once, not for every word', () => {
    const parse = vi.spyOn(JSON, 'parse');
    try {
      for (const [w, r] of asked) alone(w, r);
      // the index, when no word was asked before; with a shard read for every word this is several hundred
      expect(parse.mock.calls.length).toBeLessThanOrEqual(1);
    } finally {
      parse.mockRestore();
    }
  });
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER)('an entry in a browser', () => {
  let folder;
  let site;
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'dictionary-entry-'));
    const shared = await parts();
    const put = (path, body) => {
      mkdirSync(join(folder, path, '..'), { recursive: true });
      writeFileSync(join(folder, path), body);
    };
    put('shared/fonts.css', '');
    put('shared/alone.js', shared.alone);
    put('works/made-1.webp', DISC);
    for (const [slug, bare] of [
      ['rich', false],
      ['bare', true],
    ]) {
      const { word } = packed(sample({ bare }));
      put(`${slug}/index.html`, standAlone(word, shared.css));
      put(`${slug}/art/open.webp`, DISC);
      for (const id of Object.values(word.voice)) put(`${slug}/voice/${id}.mp3`, TONE);
    }
    site = await serve(folder);
  }, 60_000);
  afterAll(async () => {
    await site?.close();
    if (folder) rmSync(folder, { recursive: true, force: true });
  });

  describe.each([
    ['chromium', chromium, ['--mute-audio']],
    ['webkit', webkit, []],
  ])('%s', (_, engine, args) => {
    let browser;
    const errors = [];
    const open = async (slug, size = { width: 1280, height: 900 }) => {
      const page = await browser.newPage({ viewport: size });
      page.on('pageerror', (e) => errors.push(`${slug}: ${e.message}`));
      await page.goto(`${site.origin}/${slug}/index.html`);
      await page.waitForFunction(() => document.getElementById('here')?.shadowRoot);
      return page;
    };
    beforeAll(async () => {
      browser = await engine.launch({ headless: true, args });
    }, 60_000);
    afterAll(async () => {
      await browser?.close();
    });

    it.each(['rich', 'bare'])(
      'the %s entry holds at every width',
      async (slug) => {
        const page = await open(slug);
        const widths = [320, 390, 767, 768, 1280, 1728, 2200];
        expect(await widthFaults(page, tokens.floor, widths)).toEqual([]);
        expect(errors).toEqual([]);
        await page.close();
      },
      90_000,
    );

    it('sees what is planted: pale ink, a line too long, a picture out of shape, a dead link', async () => {
      const page = await open('rich');
      await page.locator('#full').click();
      await page.waitForTimeout(400);
      expect(await page.evaluate(survey, tokens.floor)).toEqual([]);
      await page.evaluate(() => {
        const at = document.getElementById('here').shadowRoot;
        const style = document.createElement('style');
        style.textContent = `#e-use p { color: #8d8674 !important; } #e-kanji .m { max-width: none !important; width: 900px !important; }
          #open > img { height: 200px !important; object-fit: fill !important; }`;
        at.append(style);
        at.querySelector('.jump a').setAttribute('href', '#nowhere');
      });
      const found = (await page.evaluate(survey, tokens.floor)).join('\n');
      expect(found).toMatch(/under 4.5:1/u);
      expect(found).toMatch(/wider than its sheet|over 70/u);
      expect(found).toMatch(/out of shape/u);
      expect(found).toMatch(/#nowhere leads nowhere/u);
      await page.close();
    }, 30_000);

    it('speaks from its recording, and stays silent when there is none', async () => {
      const page = await open('rich', { width: 390, height: 844 });
      expect(await soundFaults(page)).toEqual([]);
      const silence = await page.evaluate(() => {
        const view = window.ENTRY_VIEW;
        view.player.removeAttribute('src');
        const b = document.createElement('button');
        b.dataset.say = 'ないおと';
        document.getElementById('here').shadowRoot.querySelector('.wall').append(b);
        b.click();
        return view.player.getAttribute('src');
      });
      expect(silence).toBeNull();
      await page.close();
    }, 30_000);

    it('reads all of it, line after line; a tap opens but stops nothing, and its own button stops it', async () => {
      const page = await open('rich', { width: 390, height: 844 });
      await page.locator('#full').click();
      await page.evaluate(() => {
        const said = (window.__said = []);
        const { player } = window.ENTRY_VIEW;
        player.addEventListener('playing', () => said.push(player.dataset.say));
      });
      const hear = page.locator('#hear');
      await hear.click();
      // Wait for the second real playback event. Starting the decoder and
      // playing the first recording can take longer than Vitest's default 1 s.
      await expect
        .poll(() => page.evaluate(() => window.__said.length), { timeout: 5_000 })
        .toBeGreaterThan(1);
      await page.locator('#entry .sents .ja').first().click();
      await page.locator('.gloss').waitFor();
      expect(await hear.getAttribute('aria-pressed')).toBe('true');
      await expect.poll(() => hear.getAttribute('aria-pressed'), { timeout: 15_000 }).toBe('false');
      const said = await page.evaluate(() => window.__said);
      expect(said[0]).toBe('いぬ');
      expect(new Set(said).size).toBe(said.length);
      expect(said.length).toBeGreaterThan(4);
      await hear.click();
      await expect.poll(() => hear.getAttribute('aria-pressed')).toBe('true');
      await hear.click();
      expect(await hear.getAttribute('aria-pressed')).toBe('false');
      expect(await page.evaluate(() => window.ENTRY_VIEW.player.paused)).toBe(true);
      await page.close();
    }, 45_000);

    it('hides every AI draft on request, shows the whole picture, and keeps a practice answer', async () => {
      const page = await open('rich');
      await page.locator('#full').click();
      await page.locator('.seg [data-trust="verified"]').click();
      await expect.poll(() => page.locator('#entry .core').isVisible()).toBe(false);
      expect(await page.locator('#m1 .g').isVisible()).toBe(true);
      await page.locator('.seg [data-trust="all"]').click();
      await page.locator('#open .eye').click();
      await expect
        .poll(() => page.locator('.closer img').evaluate((i) => i.naturalWidth))
        .toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect.poll(() => page.locator('.closer').count()).toBe(0);
      await page.locator('#entry .study [data-app="practice"]').click();
      await page.locator('.quiz .two button').first().click();
      await expect.poll(() => page.locator('.quiz .tally').textContent()).toMatch(/1 answer/u);
      await page.reload();
      await page.waitForFunction(() => document.getElementById('here')?.shadowRoot);
      await page.locator('#full').click();
      await page.locator('#entry .study [data-app="practice"]').click();
      await expect.poll(() => page.locator('.quiz .tally').textContent()).toMatch(/1 answer/u);
      expect(errors).toEqual([]);
      await page.close();
    }, 45_000);
  });
});
