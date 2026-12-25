import { describe, expect, it } from 'vitest';
import {
  createDrawer,
  exportNotes,
  memoryOwnTexts,
  memoryRows,
  returnNotes,
} from '../../src/record';
import type { CopyPage } from '../../src/record';
import { FROM_A_NEWER_APP, HANA, encounter, known, texts } from './stand-ins';

async function phoneWithNotes() {
  const rows = memoryRows();
  const own = memoryOwnTexts();
  const drawer = createDrawer(rows, { device: 'A', learner: HANA, texts: texts(own) });
  await drawer.write(encounter('attempt-1', 1_000));
  await drawer.take(FROM_A_NEWER_APP);
  await drawer.take(known(3, ['B:7']));
  return { rows, own, drawer };
}

async function pagesOf(
  rows: ReturnType<typeof memoryRows>,
  left: string[] = [],
): Promise<CopyPage[]> {
  const pages: CopyPage[] = [];
  for await (const page of exportNotes(rows, { learner: HANA, pageSize: 2, left }))
    pages.push(page);
  return pages;
}

const emptyPhone = (device: string, learner = HANA) => {
  const rows = memoryRows();
  return { rows, drawer: createDrawer(rows, { device, learner, texts: texts(memoryOwnTexts()) }) };
};

describe('a complete copy and the way back', () => {
  it('goes out in pages with its own count and comes back byte for byte onto an empty device', async () => {
    const old = await phoneWithNotes();
    const pages = await pagesOf(old.rows, ['engine-answers']);
    expect(pages.length).toBe(2);
    expect(pages[1]?.end?.count).toBe(3);

    const fresh = emptyPhone('D');
    const back = await returnNotes(pages, fresh.drawer);
    expect(back).toMatchObject({
      fresh: 3,
      there: 0,
      refused: [],
      complete: true,
      left: ['engine-answers'],
    });
    const before = (await old.rows.page({ limit: 10 })).rows;
    const after = (await fresh.rows.page({ limit: 10 })).rows;
    expect(after.map((r) => r.bytes)).toEqual(before.map((r) => r.bytes));
    // the new phone's letter stands on the outside; the note inside keeps the old one
    expect(after.map((r) => r.carrier)).toEqual(['D', 'D', 'D']);
    expect(after[0]?.key.startsWith('A:')).toBe(true);
  });

  it('put back twice, every note is there once', async () => {
    const old = await phoneWithNotes();
    const pages = await pagesOf(old.rows);
    const fresh = emptyPhone('D');
    await returnNotes(pages, fresh.drawer);
    const again = await returnNotes(pages, fresh.drawer);
    expect(again).toMatchObject({ fresh: 0, there: 3, complete: true });
    expect(await fresh.drawer.count()).toBe(3);
  });

  it('broken on purpose: a copy with a note missing does not call itself complete', async () => {
    const old = await phoneWithNotes();
    const pages = await pagesOf(old.rows);
    const cut = [{ ...pages[0]!, rows: pages[0]!.rows.slice(1) }, pages[1]!];
    expect((await returnNotes(cut, emptyPhone('D').drawer)).complete).toBe(false);
    expect((await returnNotes([pages[0]!], emptyPhone('E').drawer)).complete).toBe(false);
  });

  it("broken on purpose: another learner's copy is not taken in and not called complete", async () => {
    const old = await phoneWithNotes();
    const pages = await pagesOf(old.rows);
    const kens = emptyPhone('D', 'learner-ken');
    const back = await returnNotes(pages, kens.drawer);
    // the two notes that name nobody are no reason to call the copy his
    expect(back.refused.map((one) => one.reason)).toEqual([['other-learner']]);
    expect(back.complete).toBe(false);
    expect((await kens.rows.page({ limit: 10 })).rows.map((r) => r.bytes).join()).not.toContain(
      HANA,
    );
    // the same pages with the learner's name struck from their end are still not complete
    const nameless = pages.map((page) =>
      page.end ? { ...page, end: { ...page.end, learner: '' } } : page,
    );
    expect((await returnNotes(nameless, emptyPhone('E').drawer)).complete).toBe(false);
  });

  it('broken on purpose: after a return no new text gets the name of an old one', async () => {
    const first = 'はじめての自分の文です。';
    const old = memoryOwnTexts();
    const kept = await old.keep(first, 'a-1');
    const erased = await old.keep('ひみつの一行', 'a-2');
    await old.erase(erased);

    const fresh = memoryOwnTexts();
    await fresh.putBack([[kept, first]], await old.erased());
    // the new phone has a letter of its own, so its names are its own
    const next = await fresh.keep('新しい文です。', 'd-1');
    expect(next).not.toBe(kept);
    expect(await fresh.read(kept)).toBe(first);
    expect(await fresh.read(next)).toBe('新しい文です。');
    // and a name that has stood for other words is refused, not handed out again
    await expect(fresh.keep('新しい文です。', 'a-1')).rejects.toThrow(/other words/u);
    await expect(fresh.keep('新しい文です。', 'a-2')).rejects.toThrow(/other words/u);
    expect(await fresh.keep(first, 'a-1')).toBe(kept);
    expect(await fresh.read(kept)).toBe(first);
  });

  it("broken on purpose: yesterday's copy does not bring back a text erased today", async () => {
    const own = memoryOwnTexts();
    const kept = await own.keep('きょうは雨でした。', 'a-1');
    const gone = await own.keep('ひみつの一行', 'a-2');
    const yesterday: [typeof kept, string][] = [
      [kept, 'きょうは雨でした。'],
      [gone, 'ひみつの一行'],
    ];
    await own.erase(gone);
    const today = await own.erased();

    const fresh = memoryOwnTexts();
    await fresh.putBack(yesterday, null);
    // the erased list has not come yet: nothing of the learner's own is shown
    expect(fresh.covered()).toBe(true);
    expect(await fresh.read(kept)).toBeNull();
    expect(await fresh.read(gone)).toBeNull();

    await fresh.putBack(yesterday, today);
    expect(fresh.covered()).toBe(false);
    expect(await fresh.read(kept)).toBe('きょうは雨でした。');
    expect(await fresh.read(gone)).toBeNull();
    expect(fresh.has(gone)).toBe(false);
  });
});

describe('still open', () => {
  it.todo(
    'step 2: the export compares itself with the list of every store and names what it left out by itself',
  );
  it.todo("step 2: the list goes into the server's own nightly copy with its own count");
  it.todo('step 2: a ten-year record goes out and comes back, also onto an empty server');
  it.todo(
    'step 2: an answer that was never sent comes back under its own number and is handed in once',
  );
  it.todo('step 2: the erased list is fetched from its own place before anything private is shown');
  it.todo('step 2: a copied phone counts on behind what the server holds under its letter');
  it.todo(
    'step 2: an old card wish or look-up that carries its sentence is covered when the sentence is erased',
  );
});
