/** R09 · no-empty-variant-section. A kanji page shows another form of its kanji only when there is something to see of
 * that form.
 *
 * Two pages are meant: the full page of a kanji, and the shorter one that the reference library has for a kanji without
 * a full page (鴉). On both a form that can be pressed has to lead to a page with a reading or a number of strokes.
 * What a change must give this check: nothing new. On the full page the part that names other forms keeps its mark
 * `data-kanji-variants`, and what can be pressed there keeps `data-variant-target`; in the library a related form that
 * can be pressed keeps `data-reference-related`. A form that has no page of its own may still be named, as long as it
 * does not promise one.
 * How it could be true for nothing, and what stands against that: looking at kanji that have no other form at all, or
 * taking the other forms off every page. So every full page that names another form is looked at, and 心, 並 and 歩,
 * whose other forms have pages, have to keep theirs. In the library the data says which kanji have a form that is only a
 * number in a source; pages are taken from the whole length of that list, and 亞 and 壓 have to keep 亜 and 圧. */
/* global document, Event, requestAnimationFrame, window */
const KEEP = ['心', '並', '歩'];
const KEEP_IN_LIBRARY = ['亞', '壓'];
const PAGES = 24;

/** The kanji without a full page whose library page can name a form that the source gives no character for. */
function withNamelessForm(t, kanji) {
  const { kanken } = t.json('prototypes/corridor/data/share_alike/reference-extra.json');
  const nameless = new Set(kanken.filter((row) => !row[1] && row[6]).map((row) => row[6]));
  return kanken
    .filter((row) => row[1] && !Object.hasOwn(kanji, row[1]) && nameless.has(row[6]))
    .map((row) => ({ ch: row[1], level: row[2] }));
}

/** Walks the library's own pages from within: each kanji is looked up in the list of its level, opened, and every
 * related form that can be pressed there is pressed. */
const walkTheLibrary = async ({ list }) => {
  const settle = async (test, what) => {
    for (let i = 0; i < 240; i++) {
      const found = test();
      if (found) return found;
      await new Promise((next) => requestAnimationFrame(next));
    }
    throw new Error(`${what} did not come`);
  };
  const one = (selector) => document.querySelector(selector);
  // the names of the sections are Japanese too, so the reading is looked for in its own line
  const filled = () =>
    [...document.querySelectorAll('#sheet .reading')].some((n) =>
      /[ぁ-ゖァ-ヺ]/u.test(n.innerText),
    ) || /\d+\s+strokes?/iu.test(one('#sheet')?.innerText || '');
  /** A form that the page can only call by its number in a source, CE-000013, has no character to show. */
  const numbered = () =>
    [...document.querySelectorAll('#sheet .reference-related')].flatMap(
      (rows) => rows.innerText.match(/[A-Z]{2}-\d{4,}/gu) || [],
    );
  const forms = () => [...document.querySelectorAll('#sheet button[data-reference-related]')];
  const out = { dead: [], kept: [], opened: 0 };
  let level = null;
  for (const { ch, level: its } of list) {
    if (level !== its) {
      if (level) one('#reference-back').click();
      (
        await settle(() => one(`[data-reference-collection="kanken:${its}"]`), `the list of ${its}`)
      ).click();
      level = its;
    }
    const search = await settle(() => one('#reference-search'), 'the search of a list');
    search.value = ch;
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const row = await settle(
      () => document.querySelector(`.reference-entry[data-entry-id="${ch}"]`),
      `${ch} in the list of ${its}`,
    );
    row.click();
    await settle(() => one('#sheet h2')?.innerText.trim() === ch, `the page of ${ch}`);
    out.opened++;
    out.dead.push(...numbered().map((name) => `${ch} → ${name}`));
    for (let i = 0; i < forms().length; i++) {
      const door = forms()[i];
      const name = door.dataset.referenceRelated;
      if (/^[A-Z]{2}-/u.test(name)) continue;
      const old = one('#sheet').firstElementChild;
      door.click();
      await settle(
        () => !old.isConnected && one('#sheet')?.firstElementChild,
        `the page of ${name}`,
      );
      if (filled()) out.kept.push(ch);
      else out.dead.push(`${ch} → ${name}`);
      window.history.back();
      await settle(() => one('#sheet h2')?.innerText.trim() === ch, `${ch} after a step back`);
    }
    window.history.back();
    await settle(
      () => !one('#sheet')?.getClientRects().length && one('#reference-search'),
      'the list',
    );
  }
  return out;
};

export const check = {
  id: 'R09',
  needs: 'browser',
  async run(t) {
    const { getVariantRelations } = await t.load('prototypes/corridor/modules/kanji-parts.mjs');
    const { kanji } = t.json('prototypes/corridor/data/share_alike/kanji.json');
    const having = Object.keys(kanji).filter((ch) => getVariantRelations(ch).length);
    if (having.length < KEEP.length) throw new Error('the data names no other forms of kanji');
    const { page } = await t.open({ go: `?kanji=${KEEP[0]}` });
    await page.locator('#sheet').waitFor({ state: 'visible' });
    const { empty, dead, kept } = await page.evaluate(async (list) => {
      const entry = window.__BUNKI_OPEN_ENTRY;
      const sheet = () => document.querySelector('#sheet');
      const settle = async (test) => {
        for (let i = 0; i < 240; i++) {
          if (test()) return true;
          await new Promise((next) => requestAnimationFrame(next));
        }
        return false;
      };
      /** Does one thing that leads to a page and waits until the page is there. */
      const lead = async (go, ch) => {
        const old = sheet()?.firstElementChild;
        go();
        if (!(await settle(() => sheet()?.firstElementChild && !old?.isConnected)))
          throw new Error(`the page of ${ch} did not open`);
      };
      const doorsOf = (part) => [
        ...part.querySelectorAll('button[data-variant-target]:not(:disabled)'),
      ];
      const parts = () =>
        [...sheet().querySelectorAll('[data-kanji-variants]')].filter(
          (part) => part.getClientRects().length,
        );
      const out = { empty: [], dead: [], kept: [] };
      const seen = new Set();
      for (const ch of list) {
        await lead(() => entry.open('kanji', ch), ch);
        const forms = [];
        for (const part of parts()) {
          if (!part.innerText.trim()) out.empty.push(ch);
          else out.kept.push(ch);
          forms.push(...doorsOf(part).map((door) => door.dataset.variantTarget));
        }
        for (const [i, form] of [...new Set(forms)].filter((one) => !seen.has(one)).entries()) {
          if (i) await lead(() => entry.open('kanji', ch), ch);
          seen.add(form);
          const door = parts()
            .flatMap(doorsOf)
            .find((one) => one.dataset.variantTarget === form);
          await lead(() => door.click(), form);
          // a page with something in it gives a reading or the number of strokes; without either it only says it is empty
          const text = sheet().innerText;
          if (!/[ぁ-ゖァ-ヺ]/u.test(text) && !/\d+\s+strokes?/iu.test(text))
            out.dead.push(`${ch} → ${form}`);
        }
      }
      return out;
    }, having);
    const all = withNamelessForm(t, kanji);
    if (all.length < PAGES) throw new Error('the library data names no forms without a character');
    const step = all.length / PAGES;
    const some = Array.from({ length: PAGES }, (_, i) => all[Math.floor(i * step)]);
    const library = await t.open({ go: '?room=dojo' });
    await library.press('[data-study-door="levels"]');
    await library.press('#reference-tab-kanji');
    const byLevel = (a, b) => a.level.localeCompare(b.level);
    const inLibrary = await library.page.evaluate(walkTheLibrary, {
      list: [...some, ...KEEP_IN_LIBRARY.map((ch) => ({ ch, level: '1/準1級' }))].sort(byLevel),
    });
    await t.shot(library.page);
    const lost = KEEP.filter((ch) => !kept.includes(ch));
    lost.push(...KEEP_IN_LIBRARY.filter((ch) => !inLibrary.kept.includes(ch)));
    const ok = !empty.length && !dead.length && !inLibrary.dead.length && !lost.length;
    return {
      ok,
      saw: ok
        ? `${kept.length} kanji pages name another form, and each form that can be pressed there or on ${inLibrary.opened} pages of the library has a page`
        : [
            empty.length && `an empty section for other forms on ${empty.join(' ')}`,
            dead.length && `the page offers another form that has no page: ${dead.join(', ')}`,
            inLibrary.dead.length &&
              `in the library ${inLibrary.dead.length} related forms on ${inLibrary.opened} pages lead to a page with nothing on it (${inLibrary.dead.slice(0, 2).join(', ')})`,
            lost.length && `the other forms of ${lost.join(' ')} are gone`,
          ]
            .filter(Boolean)
            .join('; '),
    };
  },
};
