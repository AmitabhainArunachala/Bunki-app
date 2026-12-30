/** R08 · rare-kanji-one-answer. A kanji outside the core set has the same readings and the same meaning wherever a
 * learner meets it: in the finder, on its page and on the Wall.
 *
 * What a change must give this check: nothing new. The page keeps `.kj-readings` and `.kj-mean`, the Wall's panel keeps
 * its places for readings and meaning, the finder keeps its fields and the names of its hits. Okurigana dots, hyphens
 * and the choice between hiragana and katakana are no difference. The Wall has room for few words: it may give the
 * first of the meanings alone, but all readings, because a reading left out reads as one that does not exist.
 * How it could be true for nothing, and what stands against that: most rare kanji have one or two readings and agree
 * anyway. So three of the four have more readings than the shortest of the lists holds today. In the finder each kanji is
 * looked up by its first and its last reading and by its meaning, and it has to be found and named with that meaning. */
/* global document, window */
import { comes, wallShows } from './lib.mjs';

/** What their pages show today. The lists may grow; a page cut down to what the Wall has room for is no agreement. */
const GROUND = {
  丐: ['かい', 'こう'],
  仄: ['そく', 'ほのか', 'ほの', 'ほのめかす', 'ほのめく', 'かたむく'],
  仍: ['じょう', 'にょう', 'よって', 'しきりに', 'なお', 'よる'],
  伽: ['か', 'が', 'きゃ', 'ぎゃ', 'とぎ'],
};
const KANJI = Object.keys(GROUND);

/** Readings as a sorted list in hiragana, without the marks of a dictionary. */
const plain = (texts) =>
  [
    ...new Set(
      texts.flatMap((text) =>
        text
          .replace(/[ァ-ヶ]/gu, (kana) => String.fromCharCode(kana.charCodeAt(0) - 96))
          .replace(/[.．-]/gu, '')
          .split(/[^ぁ-ゖー]+/u)
          .filter(Boolean),
      ),
    ),
  ].sort();
const words = (text) => text.toLowerCase().replace(/\s+/gu, ' ').trim();

export const check = {
  id: 'R08',
  needs: 'browser',
  async run(t) {
    const { kanji: core } = t.json('prototypes/corridor/data/share_alike/kanji.json');
    const inside = KANJI.filter((ch) => core[ch]);
    if (inside.length) throw new Error(`${inside.join(' ')} belong to the core set by now`);

    // their pages, opened from another kanji's page as its parts and words open them
    // (the address of a rare kanji opens nothing today)
    const pages = {};
    const { page } = await t.open({ go: '?kanji=海' });
    for (const ch of KANJI) {
      await page.evaluate((one) => window.__BUNKI_OPEN_ENTRY.open('kanji', one), ch);
      await page
        .locator(`#sheet [data-canonical-kanji-sheet="${ch}"] .kj-readings`)
        .waitFor({ state: 'visible' });
      await page
        .locator('#sheet .kj-readings:not([data-kanji-readings="pending"])')
        .waitFor({ state: 'visible' });
      pages[ch] = await page.evaluate(() => ({
        readings: [...document.querySelectorAll('#sheet .kj-readings .reading-item')].map(
          (node) => node.innerText,
        ),
        meaning: document.querySelector('#sheet .kj-mean').innerText,
      }));
      if (!plain(pages[ch].readings).length || !pages[ch].meaning.trim())
        throw new Error(`the page of ${ch} shows no readings or no meaning`);
    }
    await t.shot(page, 'page');

    const wrong = [];
    for (const ch of KANJI) {
      const own = plain(pages[ch].readings);
      const cut = GROUND[ch].filter((one) => !own.includes(one));
      if (cut.length) wrong.push(`the page of ${ch} no longer shows ${cut.join('・')}`);
    }
    // The Wall, over the first screen without its sky: over another page the app lays it away when that page is drawn again.
    // It learns the rare kanji a moment after it has opened.
    const { page: wall } = await t.open({ go: '?sky=0' });
    await wall.waitForFunction(() => window.__BUNKI_POSTER__);
    await wall.evaluate(() => window.__BUNKI_POSTER__.open());
    if (!(await wallShows(wall))) throw new Error('the Wall did not open');
    for (const ch of KANJI) {
      const there = await comes(
        wall,
        (one) => {
          window.__BUNKI_POSTER__.showDetail(one);
          return document.querySelector(
            `#bunki-poster-root [data-el="detail"][data-glyph="${one}"]`,
          );
        },
        ch,
        20_000,
      );
      if (!there) {
        wrong.push(`the Wall has no panel for ${ch}`);
        continue;
      }
      const panel = wall.locator('#bunki-poster-root [data-el="detail"]');
      const readings = plain(
        await panel.locator('[data-el="d-read"] .kp-read-kana').allInnerTexts(),
      );
      const own = plain(pages[ch].readings);
      const less = own.filter((one) => !readings.includes(one));
      const more = readings.filter((one) => !own.includes(one));
      if (less.length) wrong.push(`the Wall leaves out ${less.join('・')} of ${ch}`);
      if (more.length)
        wrong.push(`the Wall gives ${ch} ${more.join('・')}, which its page does not`);
      const meaning = words(await panel.locator('[data-el="d-mean"]').innerText());
      if (!meaning || !words(pages[ch].meaning).startsWith(meaning))
        wrong.push(
          `${ch} means "${meaning}" on the Wall and "${words(pages[ch].meaning)}" on its page`,
        );
    }
    await t.shot(wall, 'wall');

    // the finder
    const { page: finder, press } = await t.open({ go: '?room=search' });
    await press('#words-kanji');
    const lost = [];
    const lenses = [
      [
        /reading/iu,
        (ch) => [pages[ch].readings[0], pages[ch].readings.at(-1)].map((one) => plain([one])[0]),
      ],
      [/meaning/iu, (ch) => [pages[ch].meaning.split(/[;,]/u)[0].trim()]],
    ];
    for (const [lens, asked] of lenses) {
      await finder.locator('.kdx-lens').filter({ hasText: lens }).first().tap();
      const field = finder.locator('#kdx-textfield');
      for (const ch of KANJI)
        for (const query of asked(ch)) {
          await field.fill('');
          await comes(finder, () => !document.querySelector('#kdx-results')?.childElementCount);
          await field.fill(query);
          const answered = await comes(finder, () =>
            document.querySelector('#kdx-results [data-kdx-count]'),
          );
          if (!answered) throw new Error(`the finder gave no answer for ${query}`);
          // a long list keeps its rest behind one more button
          const more = finder.locator('#kdx-results [data-kdx-more]');
          if (await more.count()) await more.tap();
          const hit = finder.locator(`#kdx-results [data-kdx-hit="${ch}"]`);
          if (!(await hit.count())) lost.push(`${ch} by "${query}"`);
          else {
            const name = words((await hit.getAttribute('aria-label')) || (await hit.innerText()));
            if (!name.includes(words(pages[ch].meaning.split(/[;,]/u)[0])))
              wrong.push(`the finder names ${ch} "${name}"`);
          }
        }
    }
    await t.shot(finder, 'finder');
    if (lost.length) wrong.push(`the finder does not find ${lost.slice(0, 3).join(', ')}`);
    return {
      ok: !wrong.length,
      saw: wrong.length
        ? `${wrong.slice(0, 2).join('; ')}${wrong.length > 2 ? `; ${wrong.at(-1)}` : ''} (${wrong.length} differences)`
        : `${KANJI.join(' ')} have one set of readings and one meaning in the finder, on their pages and on the Wall`,
    };
  },
};
