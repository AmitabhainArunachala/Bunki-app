/* global URL, process, document, window */
// The dictionary entry, whatever the word: its text carries its sources, a teacher's words outlive a rebuild, and the page
// holds from a phone to a very wide window, in the browsers of a Mac, an iPhone and a PC. The word used here is a plain one
// and every text about it is made up (design/studio/dictionary/sample.mjs). Each check is shown a planted fault first.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pack, parts, standAlone } from '../design/studio/dictionary/build.mjs';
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
