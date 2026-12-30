/** R14 · wall-follows-japanese-mode. With the app in Japanese the Wall speaks Japanese: its buttons, menus and panels, the
 * words on its sheet, and the words that are read aloud or appear under a held finger.
 *
 * What a change must give this check: nothing new. The views are walked in views.mjs: the Wall as it opens, its five
 * menus, its two trays, a search, one level alone with its quick practice, the panel of one kanji to its end, and the
 * sheet as glosses, as cards and from very near. The games and the Atelier are screens of their own and are not looked at.
 * A label counts as English when words of Latin letters are in it. Names and codes that stand so in Japanese too (JLPT,
 * SKIP, KanjiVG and the like, listed in views.mjs) are left out, and so are the meanings of the kanji and words shown,
 * which are what the learner studies.
 * How it could be true for nothing: labels taken away. So a button that is left without any words counts too. */
import { some } from './source.mjs';
import { foreignWords, settle, walkWall } from './views.mjs';

export const check = {
  id: 'R14',
  needs: 'browser',
  async run(t) {
    const english = new Map();
    const nameless = [];
    let labels = 0;
    let views = 0;
    const look = async (name, page) => {
      const seen = await page.evaluate(foreignWords);
      if (!seen.labels) throw new Error(`no words in ${name}`);
      labels += seen.labels;
      if (seen.nameless) nameless.push(`${seen.nameless} in ${name}`);
      views += 1;
      for (const [text, where] of seen.found)
        if (!english.has(text)) english.set(text, [name, where]);
      if (name === 'one kanji') await t.shot(page);
    };
    const page = await walkWall(t, 'ja', look);
    for (const [at, name] of [
      [1, 'the sheet as glosses'],
      [2, 'the sheet as cards'],
      [3, 'the sheet from very near'],
    ]) {
      await page.evaluate((stage) => globalThis.__BUNKI_POSTER__.zoomToStage(stage), at);
      await settle(page);
      await look(name, page);
    }
    const of = (where) =>
      [...english].filter(([, one]) => one[1] === where).map(([text]) => `“${text}”`);
    const [seen, drawn] = [of('seen'), of('drawn')];
    const held = [...of('title'), ...of('aria-label'), ...of('placeholder')];
    return {
      ok: !english.size && !nameless.length,
      saw: english.size
        ? `${english.size} labels are English: ${seen.length} on buttons and panels (${some(seen)}), ${drawn.length} on the sheet (${some(drawn, 3)}), ${held.length} read aloud or under a finger (${some(held, 3)})`
        : nameless.length
          ? `buttons without words: ${nameless.join(', ')}`
          : `no English label among ${labels} in ${views} views`,
    };
  },
};
