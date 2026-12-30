/* global URL, document, window, process */
// A word saved from an article keeps the sentence it was tapped in, and only that word does. The place is settled from
// the article and its grammar: after the te-form a kana いる is 居る (済んで い ます, 禁止 さ れ て いる). Two failures,
// opposite to each other, were found on 2026-12-27:
//   - い in 済んでいます was saved as 居る without its sentence (no `ctx`, `from` null), with not a word about it;
//   - at れている the learner can open 要る "to be needed" from the list of entries read いる, and that card kept the
//     sentence, which is 居る's.
// A second reading the same day found four more, walked here too:
//   - 注意がいる means 要る, and the reader opened 居る there: the two places now carry a reviewed tag in the article;
//   - the sentence's own page (Word by word) saved the quick dictionary's いる, 要る, at the place of 居る;
//   - a card's context control gave 要る the sentence back through the place it had been opened from.
// And a third reading one more: a card of 要る that held its right sentence, opened at the place of 居る, had that place
// written over its own by a press on the lit "this sentence".
// Each is walked the way a learner does it: the article, the word, Save, and the app opened again.
// The sentence itself, shown outside the article, is cut as the reader cuts it: お父さん in the sentence of 蟹 is the
// one word the reader shows, on the word's page, on the sentence's own page and in its list word by word, and a tap
// there raises the card of お父さん (not お, 父 and さん, as the tokenizer cut them).
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { waitForAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const IRU = '1577980'; // 居る, the auxiliary after the te-form
const NEEDED = '1546640'; // 要る "to be needed", read いる too
const CURVE = { id: 'bunki-read-n2-forgetting-curve', index: 431, sentence: '済んでいます' };
const NEWS = { id: 'wikinews:1403', index: 350, sentence: '禁止されている' };
const CARE = { id: 'bunki-essay-n1-ise-time', index: 497, sentence: '注意がいる' };
const CRAB = { id: 'aozora:046605', index: 706, sentence: 'お父さんの蟹が出て来ました' }; // 蟹, after お|父|さん|の
/** A card's control for the sentence it carries: "this sentence". */
const THIS_SENTENCE = '#sheet .context-picker [data-ctx-scope="sent"]';

/** The page's script errors. One sentence is not the app's: when a word's card opens, the app readies the word's page in
 * the background and asks for its files; where such a request goes out just as the walk leaves for the next page, WebKit
 * names it as an error, "Fetch API cannot load <address> due to access control checks" (seen on a slow runner; the rule is
 * verify-record-live.mjs's). It counts as the leaving's own only between the page's request for the next one and that
 * one's arrival, and only for a file of this very origin. Everywhere else it stays an error. */
function scriptErrors(page, origin) {
  const errors = [];
  let leaving = false;
  const nextPage = (request) =>
    request.isNavigationRequest() && request.frame() === page.mainFrame();
  page.on('request', (request) => nextPage(request) && (leaving = true));
  page.on('requestfailed', (request) => nextPage(request) && (leaving = false));
  page.on('framenavigated', (frame) => frame === page.mainFrame() && (leaving = false));
  page.on('pageerror', (error) => {
    const said = String(error.stack || error.message).split('\n')[0];
    const asked = /^Fetch API cannot load (\S+) due to access control checks\.?$/u.exec(said)?.[1];
    const own = !!asked && URL.canParse(asked) && new URL(asked).origin === origin;
    if (!(leaving && own)) errors.push(error.message);
  });
  return errors;
}

describe('the script errors a walk counts', () => {
  const HERE = 'http://127.0.0.1:4000';
  /** A page that only says what happens to it, and the errors counted from it. */
  const told = (...steps) => {
    const frame = {};
    const page = Object.assign(new EventEmitter(), { mainFrame: () => frame });
    const errors = scriptErrors(page, HERE);
    const say = {
      leaves: () => page.emit('request', { isNavigationRequest: () => true, frame: () => frame }),
      stays: () =>
        page.emit('requestfailed', { isNavigationRequest: () => true, frame: () => frame }),
      arrives: () => page.emit('framenavigated', frame),
      'asks for a file': () =>
        page.emit('request', { isNavigationRequest: () => false, frame: () => frame }),
      cut: () => page.emit('pageerror', cut(`${HERE}/sky/star7/wall.json`)),
      'cut elsewhere': () =>
        page.emit('pageerror', cut('http://127.0.0.1:4001/sky/star7/wall.json')),
      breaks: () => page.emit('pageerror', new TypeError('undefined is not an object')),
    };
    for (const step of steps) say[step]();
    return errors.length;
  };
  const cut = (address) => {
    const said = `Fetch API cannot load ${address} due to access control checks.`;
    return Object.assign(new Error(said.slice(said.indexOf('//') + 1)), { stack: said });
  };

  it('a request cut off by the leaving itself is not one of them', () => {
    expect(told('leaves', 'cut', 'cut', 'arrives')).toBe(0);
  });
  it.each([
    ['on a page that stands', ['cut']],
    ['on a page that only asks for a file', ['asks for a file', 'cut']],
    ['once the next page has arrived', ['leaves', 'arrives', 'cut']],
    ['when the page was not left after all', ['leaves', 'stays', 'cut']],
    ['for a file of another address', ['leaves', 'cut elsewhere', 'arrives']],
  ])('the same sentence is one %s', (_, steps) => {
    expect(told(...steps)).toBe(1);
  });
  it('any other error is one, during the leaving too', () => {
    expect(told('leaves', 'breaks', 'arrives')).toBe(1);
  });
});

let folder;
let site;
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'own-sentence-'));
  for (const file of buildCorridorModules(REPO)) {
    const path = join(folder, file.path.replace(/^\/+/, ''));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.bytes);
  }
  writeFileSync(
    join(folder, 'build-identity.json'),
    '{"schemaVersion":1,"product":"KAIRO","files":[]}',
  );
  site = await serve(folder, join(REPO, 'prototypes/corridor'));
}, 120_000);
afterAll(async () => {
  await site?.close();
  if (folder && existsSync(folder)) rmSync(folder, { recursive: true, force: true });
});

describe.skipIf(!process.env.CI && !process.env.BUNKI_BROWSER).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('a word saved from an article, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  /** A learner with an empty record of their own, on a phone. */
  async function learner() {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    await context.addInitScript(() => {
      window.localStorage.setItem('kairo-ui-lang', 'en');
      window.localStorage.setItem('bunki-prototype:intro-dismissed:v1', '1');
      window.localStorage.setItem('kairo-word-ladder-demo-v1', '1');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    return { context, page, errors: scriptErrors(page, new URL(site.origin).origin) };
  }
  const read = async (page, article) => {
    await page.goto(`${site.origin}/index.html?read=${encodeURIComponent(article.id)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForFunction(() => document.body.dataset.ready === '1');
    await page.locator(`#reader .tok[data-index="${article.index}"]`).waitFor();
  };
  /** The word's card: a tap for the reading, one for the English, one for the card; then the card as it settles.
   * `save: false` for a card whose Save is held (another entry's card stands under this spelling). */
  async function card(page, article, { save = true } = {}) {
    const word = page.locator(`#reader .tok[data-index="${article.index}"]`);
    await word.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    for (let tap = 0; tap < 3 && !(await page.locator('#mini').count()); tap += 1) {
      const rung = await word.getAttribute('data-ladder-rung');
      await word.tap();
      await page.waitForFunction(
        ([index, rung]) =>
          document.getElementById('mini') ||
          document.querySelector(`#reader .tok[data-index="${index}"]`).dataset.ladderRung !== rung,
        [article.index, rung],
      );
    }
    await page.locator(save ? '#mini #mini-take:not([disabled])' : '#mini .mini-word').waitFor();
    await page.waitForFunction(
      () => document.querySelector('#mini')?.getAttribute('aria-busy') !== 'true',
    );
    return (
      await page.locator('#mini .mini-word').evaluate((n) => n.childNodes[0].textContent)
    ).trim();
  }
  /** The sentence the word's page shows as the word's own, from the article it was opened in ('' when it shows none). */
  const ownSentence = (page) =>
    page.evaluate(() => {
      const line = document.querySelector('#sheet .example[data-own] .example-ja');
      if (!line) return '';
      const copy = line.cloneNode(true);
      for (const extra of copy.querySelectorAll('rt, rp, .tok-en, .tok-state')) extra.remove();
      return copy.textContent.replace(/\s+/gu, '');
    });
  const row = (record) => (record.taken || []).find((r) => r.t === 'word' && r.id === 'いる');
  const saved = (page) =>
    waitForAppRecord(page, (record) => !!row(record), {
      description: 'the いる card',
      timeout: 15_000,
    });

  it('い in 済んでいます is saved as 居る with the sentence it stands in, and has it after the app is opened again', async () => {
    const { context, page, errors } = await learner();
    try {
      await read(page, CURVE);
      expect(await card(page, CURVE)).toBe('いる');
      await page.locator('#mini #mini-take').click();
      await page.locator('#mini #mini-review').click();
      const kept = row(await saved(page));
      expect(
        { entry: kept.entrySeq, from: kept.from, ctx: kept.ctx },
        'the card as Save wrote it',
      ).toEqual({
        entry: IRU,
        from: { passage: CURVE.id, index: CURVE.index },
        ctx: { p: CURVE.id, i: CURVE.index, scope: 'sent' },
      });

      // the app opened again: the same card, and the word's page leads with that sentence
      await read(page, CURVE);
      expect(row(await saved(page)).ctx).toEqual({ p: CURVE.id, i: CURVE.index, scope: 'sent' });
      expect(await card(page, CURVE)).toBe('いる');
      await page.locator('#mini .mini-word').click();
      await page
        .locator(`#sheet .dictionary-homograph[data-dictionary-entry="${NEEDED}"]`)
        .waitFor();
      expect(await ownSentence(page), 'the sentence of its own on the page of 居る').toContain(
        CURVE.sentence,
      );
      // and the card says which context it carries: this sentence
      await expect.poll(() => page.locator(`${THIS_SENTENCE}.on-list`).count()).toBe(1);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 150_000);

  it('要る opened from the list at れている is saved without that sentence, which is 居る’s', async () => {
    const { context, page, errors } = await learner();
    try {
      await read(page, NEWS);
      expect(await card(page, NEWS)).toBe('いる');
      await page.locator('#mini .mini-word').click();
      const other = page.locator(`#sheet .dictionary-homograph[data-dictionary-entry="${NEEDED}"]`);
      await other.first().waitFor();
      expect(await ownSentence(page), 'the sentence of its own on the page of 居る').toContain(
        NEWS.sentence,
      );
      await other.first().click();
      await page
        .locator(`#sheet .dictionary-homograph.active[data-dictionary-entry="${NEEDED}"]`)
        .waitFor();
      expect
        .soft(await ownSentence(page), 'the page of 要る shows no sentence as its own')
        .toBe('');
      await page.locator('#sheet-take').click();
      await page.locator('#vocabulary-list-popover #mini-review').click();
      const kept = row(await saved(page));
      expect(
        { entry: kept.entrySeq, from: kept.from ?? null, ctx: kept.ctx ?? null },
        'the card as Save wrote it',
      ).toEqual({ entry: NEEDED, from: null, ctx: null });
      // its page, drawn again for the saved card, does not offer that sentence back
      const own = page.locator(`#sheet .dictionary-homograph[data-dictionary-entry="${IRU}"]`);
      await own.first().click();
      await page
        .locator(`#sheet .dictionary-homograph.active[data-dictionary-entry="${IRU}"]`)
        .waitFor();
      await other.first().click();
      await page
        .locator(`#sheet .dictionary-homograph.active[data-dictionary-entry="${NEEDED}"]`)
        .waitFor();
      await page.locator('#sheet-take').waitFor();
      expect(await page.locator(THIS_SENTENCE).count(), '"this sentence" on the card of 要る').toBe(
        0,
      );

      await read(page, NEWS);
      const again = row(await saved(page));
      expect({ entry: again.entrySeq, ctx: again.ctx ?? null }).toEqual({
        entry: NEEDED,
        ctx: null,
      });
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 150_000);

  it('いる in 注意がいる opens 要る, “to be needed”, and is saved as 要る with its sentence', async () => {
    const { context, page, errors } = await learner();
    try {
      await read(page, CARE);
      expect(await card(page, CARE)).toBe('いる');
      expect(await page.locator('#mini .mini-gloss').first().textContent()).toBe('to be needed');
      await page.locator('#mini #mini-take').click();
      await page.locator('#mini #mini-review').click();
      const kept = row(await saved(page));
      expect({ entry: kept.entrySeq, from: kept.from, ctx: kept.ctx }).toEqual({
        entry: NEEDED,
        from: { passage: CARE.id, index: CARE.index },
        ctx: { p: CARE.id, i: CARE.index, scope: 'sent' },
      });
      await page.locator('#mini .mini-word').click();
      await page
        .locator(`#sheet .dictionary-homograph[data-dictionary-entry="${IRU}"]`)
        .first()
        .waitFor();
      expect(await ownSentence(page), 'the sentence of its own on the page of 要る').toContain(
        CARE.sentence,
      );
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 150_000);

  it('the card of 要る keeps its own sentence when it is opened at れている: the lit “this sentence” writes nothing', async () => {
    const { context, page, errors } = await learner();
    try {
      await read(page, CARE);
      expect(await card(page, CARE)).toBe('いる');
      await page.locator('#mini #mini-take').click();
      await page.locator('#mini #mini-review').click();
      const own = { p: CARE.id, i: CARE.index, scope: 'sent' };
      expect(row(await saved(page)).ctx).toEqual(own);

      // the same card, reached from the list of entries at 禁止されている, the place of 居る
      await read(page, NEWS);
      expect(await card(page, NEWS, { save: false })).toBe('いる');
      await page.locator('#mini .mini-word').click();
      const other = page.locator(`#sheet .dictionary-homograph[data-dictionary-entry="${NEEDED}"]`);
      await other.first().click();
      await page
        .locator(`#sheet .dictionary-homograph.active[data-dictionary-entry="${NEEDED}"]`)
        .waitFor();
      // what the card carries shows, lit; this place's paragraph is not offered to it
      const lit = `${THIS_SENTENCE}.on-list`;
      await page.locator(lit).waitFor();
      expect(
        await page.locator('#sheet .context-picker [data-ctx-scope="para"]').count(),
        '"the whole paragraph" of 居る’s place',
      ).toBe(0);
      // the press: its chips are held while the record is written, and free again when that is done
      await page.locator(lit).click();
      await page.locator(`${lit}:not([disabled])`).waitFor();
      expect(row(await saved(page)).ctx, 'the card after the lit chip was pressed').toEqual(own);
      // "the word alone" still sheds it
      await page.locator('#sheet .context-picker [data-ctx-scope="word"]').click();
      const shed = await waitForAppRecord(page, (record) => !!row(record) && !row(record).ctx, {
        description: 'the いる card without a sentence',
        timeout: 15_000,
      });
      expect(row(shed).entrySeq).toBe(NEEDED);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 150_000);

  it('the sentence’s own page, opened from the page of 居る, saves 居る with that sentence', async () => {
    const { context, page, errors } = await learner();
    try {
      await read(page, CURVE);
      expect(await card(page, CURVE)).toBe('いる');
      await page.locator('#mini .mini-word').click();
      await page
        .locator(`#sheet .dictionary-homograph[data-dictionary-entry="${NEEDED}"]`)
        .first()
        .waitFor();
      expect(await ownSentence(page)).toContain(CURVE.sentence);
      // Word by word: the sentence on a page of its own, built around the word it was opened from
      await page.locator('#sheet .example[data-own] .example-open').click();
      await page.locator('#sheet .sent-reader').waitFor();
      await page.locator('#sheet-take').click();
      await page.locator('#vocabulary-list-popover #mini-review').click();
      const kept = row(await saved(page));
      expect(
        { entry: kept.entrySeq ?? null, from: kept.from, ctx: kept.ctx },
        'the card as the sentence page’s Save wrote it',
      ).toEqual({
        entry: IRU,
        from: { passage: CURVE.id, index: CURVE.index },
        ctx: { p: CURVE.id, i: CURVE.index, scope: 'sent' },
      });
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 150_000);

  it('the sentence of 蟹 shows お父さん as the reader’s one word on the word’s page and on its own, and a tap raises that card', async () => {
    const { context, page, errors } = await learner();
    /** The words a line offers to a tap, as it prints them. */
    const words = (line) =>
      page
        .locator(`${line} .sentence-tok`)
        .evaluateAll((spans) => spans.map((span) => span.dataset.proseLabel));
    try {
      await read(page, CRAB);
      expect(await card(page, CRAB)).toBe('蟹');
      await page.locator('#mini .mini-word').click();
      await page.locator('#sheet .example[data-own] .example-ja').waitFor();
      expect(await ownSentence(page)).toContain(CRAB.sentence);
      const onWordPage = await words('#sheet .example[data-own] .example-ja');
      expect(onWordPage, 'the sentence on the page of 蟹').toContain('お父さん');
      expect(onWordPage).not.toContain('父');

      // the sentence on a page of its own: the line, and the list word by word
      await page.locator('#sheet .example[data-own] .example-open').click();
      await page.locator('#sheet .sent-reader').waitFor();
      const onItsPage = await words('#sheet .sent-reader');
      expect(onItsPage, 'the sentence on its own page').toContain('お父さん');
      expect(onItsPage).not.toContain('父');
      const list = await page
        .locator('#sheet .sent-words > *')
        .evaluateAll((rows) => rows.map((row) => row.textContent.replace(/\s+/gu, '')));
      expect(
        list.filter((row) => row.startsWith('お父さん')),
        `word by word: ${list.join(' / ')}`,
      ).toHaveLength(1);
      expect(list.filter((row) => row.startsWith('父'))).toEqual([]);

      // a tap for the reading, one for the English, one for the card: the card is お父さん's
      const father = page.locator('#sheet .sent-reader .sentence-tok[data-prose-label="お父さん"]');
      for (let tap = 0; tap < 3 && !(await page.locator('#mini').count()); tap += 1) {
        const rung = await father.getAttribute('data-ladder-rung');
        await father.tap();
        await father.evaluate(
          (span, before) =>
            new Promise((done) => {
              const look = () =>
                document.getElementById('mini') || span.dataset.ladderRung !== before
                  ? done()
                  : window.requestAnimationFrame(look);
              look();
            }),
          rung,
        );
      }
      await page.locator('#mini .mini-word').waitFor();
      await page.waitForFunction(
        () => document.querySelector('#mini')?.getAttribute('aria-busy') !== 'true',
      );
      expect(
        (
          await page.locator('#mini .mini-word').evaluate((n) => n.childNodes[0].textContent)
        ).trim(),
        'the card a tap on お父さん raises',
      ).toBe('お父さん');
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }, 150_000);
});
