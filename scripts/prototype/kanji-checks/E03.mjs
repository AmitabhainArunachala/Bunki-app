/** E03 · entry-mounts-on-a-stand-in-host. The kanji module needs nothing of Bunki but its port: in a page where Bunki is
 * not, its entry shows the Wall, and a press on a kanji opens that kanji.
 *
 * What a change must give this check: the entry that row E01 asks for, one file that exports `mountKanji({ root, host })`.
 * What it gives back may be awaited and may have an `open()`; when the Wall does not stand by itself, `open()` is called.
 * How it could be true for nothing, and what stands against that: an entry that mounts an empty box, or one that quietly
 * fetches the host. So the page has only an empty element, every file it asks for is looked at, the host is an object
 * with the port's names and no other, and two kanji are pressed on the Wall, one after the other, each of which has to
 * open with its own reading. (Later presses may lift the kin of a kanji off the Wall instead: that is the Wall's own
 * way, and no part of this row.) */
/* global URL, document, fetch, requestAnimationFrame, window */
import { portOf, short, some } from './source.mjs';
import { entryFiles } from './E01.mjs';
import { comes } from './lib.mjs';
import { pressWall } from './wall.mjs';

const PAGE = 'kanji-stand-in-page.html';

/** Runs in the page. A host with the port's methods and nothing behind them but the kanji themselves. */
async function mount({ entry, port, facts }) {
  const { kanji } = await (await fetch(facts)).json();
  const nothing = { kept: false, started: false, suspended: false, srs: null, servableDue: false };
  const answers = {
    getAllKanji: () => kanji,
    getRadInfo: () => ({}),
    getAllWords: () => ({}),
    getWordCount: () => 0,
    getWordsForKanji: () => [],
    getKanjiStanding: () => nothing,
    findReadingDistractors: () => [],
    isKept: () => false,
    lightStarInFsrs: async () => false,
  };
  const foreign = (window.__askedBesideThePort = []);
  const host = new Proxy(
    Object.fromEntries(port.map((name) => [name, answers[name] ?? (() => null)])),
    {
      get(methods, name) {
        if (typeof name === 'string' && !(name in methods) && !['then', 'toJSON'].includes(name))
          foreign.push(name);
        return methods[name];
      },
    },
  );
  const { mountKanji } = await import(entry);
  const wall = await mountKanji({ root: document.getElementById('kanji'), host });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const stands = () => {
    const box = document.querySelector('#kanji canvas')?.getBoundingClientRect();
    return !!box && box.width > 200 && box.height > 200;
  };
  if (!stands()) await wall?.open?.();
}

/** Opens one kanji of the Wall, reads its panel and lays it away: { kanji, told }, `told` being true when the panel gives
 * a meaning and a reading. */
async function openOne(page, across, down) {
  const kanji = await pressWall(page, across, down);
  if (!kanji) return { kanji };
  const told = await comes(page, () => {
    const says = (part) => document.querySelector(`[data-el="${part}"]`)?.innerText ?? '';
    return /[\u3041-\u30ff]/u.test(says('d-read')) && /[a-z]/iu.test(says('d-mean'));
  });
  await page.locator('[data-act="close-detail"]').tap();
  await page.locator('[data-el="detail"]').waitFor({ state: 'hidden' });
  return { kanji, told };
}

export const check = {
  id: 'E03',
  needs: 'browser',
  async run(t) {
    const entries = entryFiles(t);
    if (entries.length !== 1)
      return {
        ok: false,
        saw: entries.length
          ? `${entries.length} files export mountKanji, so there is no one entry to mount`
          : 'no file exports mountKanji, so the Wall cannot be mounted without Bunki',
      };
    const [entry] = entries;
    const { page, context, errors } = await t.bare(PAGE, '<div id="kanji"></div>');
    const asked = [];
    page.on('request', (request) =>
      asked.push(new URL(request.url()).pathname.replace(/^\//u, '')),
    );
    try {
      await page.evaluate(mount, {
        entry: `/${short(entry)}`,
        port: portOf(t).map(([name]) => name),
        facts: '/data/share_alike/kanji.json',
      });
    } catch (error) {
      return {
        ok: false,
        saw: `${short(entry)} does not mount in a page without Bunki: ${String(error.message).split('\n')[0].slice(0, 200)}`,
      };
    }
    const faults = [];
    if (asked.includes('corridor.js')) faults.push('it fetches corridor.js');
    const opened = [];
    if (!(await page.locator('#kanji canvas:visible').count()))
      faults.push(
        (await page.locator('canvas:visible').count())
          ? 'the Wall stands beside the root it was given'
          : 'no Wall is drawn',
      );
    else {
      // two places in the upper half of the sheet, where kanji stand in every order of the Wall
      for (const [across, down] of [
        [0.3, 0.3],
        [0.5, 0.4],
      ]) {
        const { kanji, told } = await openOne(page, across, down);
        if (!kanji) faults.push(`a press on the Wall opens no kanji (after ${opened.length})`);
        else if (!told) faults.push(`the panel of ${kanji} tells no meaning and reading`);
        if (!kanji || !told) break;
        opened.push(kanji);
      }
      if (new Set(opened).size < opened.length)
        faults.push(`the same kanji opened twice: ${opened.join(' ')}`);
      if (!faults.length) await t.shot(page);
    }
    const beside = await page.evaluate(() => [...new Set(window.__askedBesideThePort)]);
    if (beside.length)
      faults.push(`it asks the host for ${some(beside)}, which the port does not have`);
    if (errors.length) faults.push(`page errors: ${some(errors)}`);
    await context.close();
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `${short(entry)} shows the Wall in a page without Bunki, on ${portOf(t).length} methods of a stand-in host, and ${opened.join(' ')} open`,
    };
  },
};
