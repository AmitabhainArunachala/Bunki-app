import { describe, expect, it } from 'vitest';
import { noted } from '../../src/core/index';
import type { Place } from '../../src/core/types';
import {
  createDrawer,
  memoryOwnTexts,
  memoryRows,
  noteNumber,
  outside,
  readNotes,
} from '../../src/record';
import type { Row, RowStore } from '../../src/record';
import {
  DIARY,
  DIARY_TEXT,
  FROM_A_NEWER_APP,
  HANA,
  STORY,
  STORY_TEXT,
  encounter,
  known,
  sha,
  texts,
} from './stand-ins';

const drawerOf = (device: string, rows: RowStore = memoryRows()) => {
  const own = memoryOwnTexts();
  return { rows, own, drawer: createDrawer(rows, { device, learner: HANA, texts: texts(own) }) };
};

const everyRow = async (rows: RowStore): Promise<Row[]> =>
  (await rows.page({ limit: 100_000 })).rows;

describe('the list beside the engine', () => {
  it('writes one row for a note and takes the same row on a second try, byte for byte', async () => {
    const { drawer, rows } = drawerOf('A');
    const first = await drawer.write(encounter('attempt-1', 1_000));
    const again = await drawer.write(encounter('attempt-1', 9_999));
    expect(first.ok && again.ok).toBe(true);
    if (!first.ok || !again.ok) return;
    expect(first.fresh).toBe(true);
    expect(again.fresh).toBe(false);
    expect(again.row.bytes).toBe(first.row.bytes);
    expect(again.row.at).toBe(1_000);
    expect(await rows.count()).toBe(1);
  });

  it('broken on purpose: another note under the same attempt is refused, never called kept', async () => {
    const { drawer, rows } = drawerOf('A');
    const cup: Place = { source: STORY, sha256: sha(STORY_TEXT), range: [3, 5], surface: '一杯' };
    expect((await drawer.write(encounter('attempt-7', 1_000))).ok).toBe(true);
    expect(
      await drawer.write(encounter('attempt-7', 2_000, { place: cup, outcome: 'no-answer' })),
    ).toEqual({ ok: false, reason: ['same-number-other-words'] });
    expect(await rows.count()).toBe(1);
    expect((await everyRow(rows))[0]?.bytes).toContain('お茶');
    // the second note has a place of its own under an attempt of its own
    expect((await drawer.write(encounter('attempt-8', 2_000, { place: cup }))).ok).toBe(true);
    expect(await rows.count()).toBe(2);
  });

  it("broken on purpose: another learner's note is not taken, from here or from a copy", async () => {
    const { drawer } = drawerOf('A');
    const kens = { ...encounter('attempt-1', 1_000), learner: 'learner-ken' };
    expect(await drawer.write(kens)).toEqual({ ok: false, reason: ['other-learner'] });
    const row = JSON.stringify({ ...kens, id: { device: 'B', n: 4 } });
    expect(await drawer.take(row)).toEqual({ ok: false, reason: ['other-learner'] });
    expect(await drawer.count()).toBe(0);
  });

  it('gives two phones out of one copy their own number for the same attempt', () => {
    const attempt = { device: 'A', id: 'attempt-1' };
    expect(noteNumber('A', attempt)).toBe(noteNumber('A', attempt));
    expect(noteNumber('A', attempt)).not.toBe(noteNumber('B', attempt));
    expect(Number.isSafeInteger(noteNumber('A', attempt))).toBe(true);
  });

  it('refuses the same number with other words', async () => {
    const { drawer } = drawerOf('C');
    expect((await drawer.take(known(1, []))).ok).toBe(true);
    const other = await drawer.take(known(1, []).replace('study-next', 'skip'));
    expect(other).toEqual({ ok: false, reason: ['same-number-other-words'] });
    expect(await drawer.count()).toBe(1);
  });

  it('reads only its own kind, in pages, with 6,000 notes of another kind beside it', async () => {
    const { drawer } = drawerOf('A');
    for (let i = 0; i < 6_000; i += 1) await drawer.write(encounter(`attempt-${i}`, i));
    for (let n = 1; n <= 3; n += 1) await drawer.take(known(n, []));
    expect(await drawer.count()).toBe(6_003);
    expect(await drawer.count('control')).toBe(3);
    const first = await drawer.page({ kind: 'control', limit: 2 });
    expect(first.rows.map((r) => r.key)).toEqual(['B:1', 'B:2']);
    const second = await drawer.page({ kind: 'control', after: first.next ?? 0, limit: 2 });
    expect(second.rows.map((r) => r.key)).toEqual(['B:3']);
    expect(second.next).toBeNull();
  });
});

describe('broken on purpose', () => {
  it('an old reader gets three notes, the middle one unknown: all come out unchanged, each once, also sent twice', async () => {
    const { drawer, rows } = drawerOf('C');
    const sent = [known(1, []), FROM_A_NEWER_APP, known(3, ['B:7'])];
    for (const bytes of [...sent, ...sent]) expect((await drawer.take(bytes)).ok).toBe(true);
    expect((await everyRow(rows)).map((r) => r.bytes)).toEqual(sent);
    expect((await everyRow(rows)).every((r) => r.carrier === 'C')).toBe(true);

    const { decisions, line } = await readNotes(rows);
    expect(decisions.map((d) => [d.note, d.effect])).toEqual([
      ['B:1', 'practice'],
      ['B:7', 'held'],
      ['B:3', 'left-out'],
    ]);
    expect(line).toContain('1 kept for a newer app, 1 not counted');
    expect(line).toContain('件');
  });

  it('the third note counts when it does not lean on the unknown one', async () => {
    const { drawer, rows } = drawerOf('C');
    for (const bytes of [known(1, []), FROM_A_NEWER_APP, known(3, ['B:1'])])
      await drawer.take(bytes);
    const { decisions } = await readNotes(rows);
    expect(decisions.find((d) => d.note === 'B:3')).toEqual(noted('B:3'));
  });

  it('a note that leans on one that has not arrived waits', async () => {
    const { drawer, rows } = drawerOf('C');
    await drawer.take(known(3, ['B:2']));
    expect((await readNotes(rows)).decisions[0]?.effect).toBe('waiting');
  });

  it('a place outside its text is not taken', async () => {
    const { drawer } = drawerOf('A');
    const place: Place = {
      source: 'story-tea@1',
      sha256: sha(STORY_TEXT),
      range: [8, 40],
      surface: 'お茶',
    };
    expect(await drawer.write(encounter('attempt-1', 1, { place }))).toEqual({
      ok: false,
      reason: ['past-the-end'],
    });
    const elsewhere: Place = { ...place, range: [3, 5] };
    expect(await drawer.write(encounter('attempt-1', 1, { place: elsewhere }))).toEqual({
      ok: false,
      reason: ['other-letters'],
    });
    expect(await drawer.count()).toBe(0);
  });

  it('the same letters in another edition are not the same place', async () => {
    const { drawer } = drawerOf('A');
    const place: Place = {
      source: 'story-tea@1',
      sha256: sha('お茶を一杯ください！'),
      range: [0, 2],
      surface: 'お茶',
    };
    expect(await drawer.write(encounter('attempt-1', 1, { place }))).toEqual({
      ok: false,
      reason: ['other-edition'],
    });
  });

  it("the learner's own words in a note are refused; a pointer to them is taken", async () => {
    const { drawer, own } = drawerOf('A');
    const inside = {
      source: DIARY,
      sha256: sha(DIARY_TEXT),
      range: [0, 3] as [number, number],
      surface: 'きょう',
    };
    expect(await drawer.write(encounter('attempt-1', 1, { place: inside }))).toEqual({
      ok: false,
      reason: ['own-text-inside'],
    });
    const pointer = await own.keep('きょう', 'A-attempt-1');
    const kept = await drawer.write(
      encounter('attempt-1', 1, { place: { ...inside, surface: pointer } }),
    );
    expect(kept.ok).toBe(true);
    expect(kept.ok && kept.row.bytes.includes('きょう')).toBe(false);
  });

  it('a store that writes a note anew in its own spelling is caught', async () => {
    const honest = memoryRows();
    const tidy: RowStore = {
      ...honest,
      add: (row) => honest.add({ ...row, bytes: JSON.stringify(JSON.parse(row.bytes)) }),
    };
    const { drawer } = drawerOf('C', tidy);
    expect(await drawer.take(FROM_A_NEWER_APP)).toEqual({
      ok: false,
      reason: ['store-rewrote-a-row'],
    });
  });

  it('what is no note is not taken', async () => {
    const { drawer } = drawerOf('C');
    expect(outside('{"id":{"device":"B"},"kind":"x"}')).toBeNull();
    expect(await drawer.take('not json')).toEqual({ ok: false, reason: ['not-a-note'] });
  });
});

describe('still open', () => {
  it.todo(
    'step 1: rows-idb runs under these same tests in a browser, 65,700 notes after the app was killed',
  );
  it.todo(
    'step 1: what lies in the old string of the intent journal moves over once, and the old string stays',
  );
  it.todo(
    'step 1: notes go out and come in through /v1/intents, wrapping the intent journal sync client',
  );
  it.todo('step 1: study next, skip and card wishes of today are written into both lists');
  it.todo('step 1: two tabs write the same attempt in the same moment');
  it.todo('step 2: no note moves a date, played through with the real study engine');
  it.todo('step 2: a refusal is counted and shown, never swallowed');
});
