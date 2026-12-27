/* global URL, document, window, process */
// How many words lose their sentence when they are saved from an article: a count over every article we ship, from the
// learner's side, and a ceiling it may never pass.
//
// The count (savedSentenceCount, tools/reader-places.mjs) walks every word the reader draws for a tap, raises the card
// that tap raises, and asks what its Save would do. It runs the app's own functions without a browser, so it can stand
// somewhere else than the learner does; twice it did. The second half of this file therefore taps for real: a sample
// of places on a fixed seed, in Chromium and WebKit, Save pressed where the card offers it, and the saved card
// compared with what the count says about that place. One disagreement and the count is wrong, not the app.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serve } from '../design/studio/dictionary/check.mjs';
import { waitForAppRecord } from '../prototypes/corridor/tools/record-test-support.mjs';
import { buildCorridorModules } from '../scripts/build-reading-module.mjs';
import { readerPlaces, savedSentenceCount } from './reader-places.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const browsers = !!(process.env.CI || process.env.BUNKI_BROWSER);

// The ceilings. A change may bring a number down, and then lowers its ceiling here; none may go up. New articles add
// places: a word of theirs that loses its sentence is mended or tagged, not waved through.
const CEILING = {
  lost: 0, // Save is offered and keeps no sentence
  early: 0, // … only while the examples are still to come
  noSave: 1482, // the card offers no Save at all
  rivals: 0, // several entries, each chosen by its number, would all keep the one sentence
};

const R = readerPlaces();
const { tally, places } = savedSentenceCount(R);
/** A place as a person can find it: the article, the token's number, the word and the words around it. */
const where = (place) => {
  const { tokens } = R.article(place.id).passage;
  const around = (from, to) =>
    tokens
      .slice(Math.max(0, from), to)
      .map((token) => token.s)
      .join('');
  const end = R.rowAt(place.id, place.index).token.readerSourceEnd ?? place.index;
  return `${place.id} ${place.index}: ${around(place.index - 6, place.index)}【${place.shown}】${around(end + 1, end + 6)}`;
};

describe('the sentence a saved word keeps, counted over every article', () => {
  it('walks every word a learner can tap', () => {
    expect(tally.articles).toBeGreaterThanOrEqual(156);
    expect(tally.words).toBeGreaterThan(40_000);
    expect(tally.save + tally.noSave).toBe(tally.words);
    expect(tally.kept + tally.lost + tally.early).toBe(tally.save);
    expect(places.length).toBe(tally.words);
  });

  // A word whose card offers Save keeps the sentence it was tapped in. A place that shows up here is a word the reader
  // opens and the rule (wordStandsAt, modules/dictionary.mjs) does not find standing there: mend the rule, or where an
  // article's text is at fault, the text. The message names the article, the place and the word.
  it('no word that offers Save loses its sentence, with the examples in or before', () => {
    const lost = places.filter((place) => place.state === 'lost' || place.state === 'early');
    expect(
      { lost: tally.lost, 'only before the examples are in': tally.early },
      `the sentence is lost at:\n  ${lost
        .slice(0, 12)
        .map((place) => `${where(place)}\n    the card is ${place.word} (${place.state})`)
        .join('\n  ')}\n`,
    ).toEqual({
      lost: expect.toSatisfy((n) => n <= CEILING.lost),
      'only before the examples are in': expect.toSatisfy((n) => n <= CEILING.early),
    });
  });

  it('no more cards than before come without Save', () => {
    expect(tally.noSave).toBeLessThanOrEqual(CEILING.noSave);
  });

  // Where several entries are spelled and read alike and nothing in the article chooses, each of them, opened by its
  // number, would keep the sentence: 解ける "to melt" at 謎が解ける. Such a place gets a reviewed tag: a row in
  // prototypes/corridor/tools/sense-sidecar-reviews.json ({ passage, index, choice: [entry, sense], reason }), then
  // the sidecar is built again (build-sense-sidecar.py). The message below names what the row needs.
  it('no place lets several entries keep its one sentence', () => {
    const rivals = places
      .filter((place) => place.rivals)
      .map(
        (place) =>
          `${where(place)}\n    the word ${place.word}; choose one of ${place.rivals
            .map((seq) => `${seq} "${R.D.dictionaryBySeq.get(seq)?.[6]?.[0] ?? '?'}"`)
            .join(', ')}`,
      );
    expect(
      rivals.length,
      `a reviewed tag is missing at:\n  ${rivals.join('\n  ')}\n`,
    ).toBeLessThanOrEqual(CEILING.rivals);
  });
});

/** A fixed order of chance: the same sample on every run. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** `n` places in that state and of that kind, each a different word, in the seed's order. */
function sample(state, n, chance, kind = () => true) {
  const pool = places.filter((place) => place.state === state && kind(place));
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(chance() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const seen = new Set();
  return pool.filter((place) => !seen.has(place.word) && seen.add(place.word)).slice(0, n);
}
// Three kinds, a few of each on every run; SAVED_SENTENCE_SAMPLE=20,10,10 asks for the long walk. The first: words the
// token itself proves. The second: words that stand by the reader's joining or by its door alone (`by`), the places
// that lost their sentence until the rule asked the reader. The third: cards without Save.
const [PROVED, BY_THE_READER, NO_SAVE] = (process.env.SAVED_SENTENCE_SAMPLE || '4,2,2')
  .split(',')
  .map(Number);
const chance = seeded(20261227);
const JOINED = Math.ceil(BY_THE_READER / 2);
// of the cards without Save about a third are words read in their text as no entry we ship is read (神 as しん)
const READ_OTHERWISE = Math.max(1, Math.round(NO_SAVE / 3));
const SAMPLE = [
  ...sample('kept', PROVED, chance, (place) => !place.by),
  ...sample('kept', JOINED, chance, (place) => place.by === 'joined'),
  ...sample('kept', BY_THE_READER - JOINED, chance, (place) => place.by === 'door'),
  ...sample('lost', 2, chance),
  ...sample('early', 2, chance),
  ...sample(
    'no save',
    NO_SAVE - READ_OTHERWISE,
    chance,
    (place) => place.why === 'not in the quick dictionary',
  ),
  ...sample('no save', READ_OTHERWISE, chance, (place) => place.why === 'no entry read this way'),
];

let folder;
let site;
beforeAll(async () => {
  if (!browsers) return;
  folder = mkdtempSync(join(tmpdir(), 'saved-sentence-count-'));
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

describe.skipIf(!browsers).each([
  ['chromium', chromium, ['--mute-audio']],
  ['webkit', webkit, []],
])('the count against the card a real tap raises, %s', (name, engine, args) => {
  let browser;
  beforeAll(async () => {
    browser = await engine.launch({ headless: true, args });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  /** A learner with an empty record of their own, on a phone, in the article, the word in view. */
  async function learner(place) {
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
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${site.origin}/index.html?read=${encodeURIComponent(place.id)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForFunction(() => document.body.dataset.ready === '1');
    const word = page.locator(`#reader .tok[data-index="${place.index}"]`);
    await word.waitFor();
    await word.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    return { context, page, errors, word };
  }
  /** Taps until the word's card is up: one for the reading, one for the English, one for the card. */
  async function raise(page, word, place) {
    for (let tap = 0; tap < 3 && !(await page.locator('#mini').count()); tap += 1) {
      const rung = await word.getAttribute('data-ladder-rung');
      await word.tap();
      await page.waitForFunction(
        ([index, rung]) =>
          document.getElementById('mini') ||
          document.querySelector(`#reader .tok[data-index="${index}"]`).dataset.ladderRung !== rung,
        [place.index, rung],
      );
    }
    await page.locator('#mini').waitFor();
  }
  /** What the card says about Save once it has settled: the same answer for a second, with nothing still to come. */
  async function settled(page) {
    const look = () =>
      page.evaluate(() => {
        const mini = document.getElementById('mini');
        const take = mini?.querySelector('#mini-take');
        return JSON.stringify({
          word: mini?.querySelector('.mini-word')?.childNodes[0]?.textContent.trim() ?? null,
          busy: mini?.getAttribute('aria-busy') === 'true',
          save: !!take && !take.disabled && take.getAttribute('aria-disabled') !== 'true',
          reason: mini?.querySelector('#mini-take-reason')?.textContent.trim() ?? null,
        });
      });
    let last = await look();
    let since = Date.now();
    const end = Date.now() + 20_000;
    while (Date.now() < end) {
      await page.waitForTimeout(200);
      const now = await look();
      if (now !== last) {
        last = now;
        since = Date.now();
      }
      const state = JSON.parse(now);
      if (!state.busy && (state.save || state.reason !== null) && Date.now() - since >= 1_000)
        return state;
    }
    return JSON.parse(last);
  }

  it.each(
    SAMPLE.map((place) => [
      `${place.shown} (${place.id} ${place.index})`,
      place.by
        ? `${place.state} by the reader's ${place.by === 'door' ? 'door' : 'joining'}`
        : place.state,
      place,
    ]),
  )(
    '%s: %s',
    async (_label, _state, place) => {
      const { context, page, errors, word } = await learner(place);
      try {
        await raise(page, word, place);
        const card = await settled(page);
        expect(card.word, 'the word the card shows').toBe(place.word);
        if (place.state === 'no save') {
          expect(card.save, `the card offers no Save (${card.reason})`).toBe(false);
          expect(card.reason, 'and says why').toBeTruthy();
        } else {
          expect(card.save, `the card offers Save (${card.reason})`).toBe(true);
          await page.locator('#mini #mini-take').click();
          await page.locator('#mini #mini-review').click();
          const record = await waitForAppRecord(
            page,
            (saved) => (saved.taken || []).some((r) => r.t === 'word' && r.id === place.word),
            { description: `the ${place.word} card`, timeout: 15_000 },
          );
          const kept = record.taken.find((r) => r.t === 'word' && r.id === place.word);
          expect(
            { from: kept.from ?? null, ctx: kept.ctx ?? null },
            'the card as Save wrote it',
          ).toEqual(
            place.state === 'kept'
              ? {
                  from: { passage: place.id, index: place.index },
                  ctx: { p: place.id, i: place.index, scope: 'sent' },
                }
              : { from: null, ctx: null },
          );
        }
        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    },
    90_000,
  );
});
