import { describe, expect, it } from 'vitest';
import { editionOf } from '../../src/core/place';
import type { Return } from '../../src/core/types';
import { createReader, manifest, type ReaderText } from '../../src/rooms/reader';
import { standInHost } from '../checks/host';
import { data, sheet } from '../checks/page';

const LINE = '𠮷門の前の門';
const TEXT = `${LINE}\n${LINE}`;
// every sign its own word; 𠮷 is two units
const single: [number, number][] = [
  [0, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7],
  [8, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15],
]; // prettier-ignore
// the second line cut the way another program cuts it: 𠮷 · 門 · の · 前 · の門
const other: [number, number][] = [...single.slice(0, 10), [13, 15]];
const text = (words: [number, number][], letters = TEXT): ReaderText => ({
  ...editionOf('text:two-gates@1', letters),
  words,
});
const GATES = ['1', '5', '7', '11'];

describe('the reader: the exact place', () => {
  it('four touches on four gates open 2, 6, 10 and 14, each with its own letters', async () => {
    const { at, root } = sheet();
    const { host, opened } = standInHost();
    await createReader(text(single)).enter(host, at);
    for (const gate of GATES) root.one(data('w', gate)).click();
    expect(opened.map((what) => 'source' in what && [what.range, what.surface])).toEqual([
      [[2, 3], '門'],
      [[6, 7], '門'],
      [[10, 11], '門'],
      [[14, 15], '門'],
    ]);
  });

  it('a touch on の門 as one word is honestly 13 to 15', async () => {
    const { at, root } = sheet();
    const { host, opened } = standInHost();
    await createReader(text(other)).enter(host, at);
    root.one(data('w', '10')).click();
    expect(opened).toMatchObject([{ range: [13, 15], surface: 'の門' }]);
  });

  it('broken on purpose: a cut that goes through 𠮷 opens nothing and says so', async () => {
    const { at, root } = sheet();
    const { host, opened } = standInHost();
    const room = createReader(text([[1, 3], ...single.slice(2)]));
    await room.enter(host, at);
    root.one(data('w', '0')).click();
    expect(opened).toEqual([]);
    expect(root.one(data('say', 'lost')).hidden).toBe(false);
    expect(root.one(data('say', 'lost')).textContent).toMatch(/cuts a letter.*一文字の途中/);
    expect(room.exit().place).toBeUndefined();
  });
});

describe('the reader: the room', () => {
  it('has a manifest in two languages and a plate under the first-visit ceiling', () => {
    expect(manifest.name.en && manifest.name.ja).toBeTruthy();
    expect(manifest.plate.firstLineKB).toBeLessThanOrEqual(160);
  });

  it('prints the text unchanged, letter for letter', async () => {
    const { at, root } = sheet();
    await createReader(text(single)).enter(standInHost().host, at);
    expect(root.one('ARTICLE').textContent).toBe(TEXT);
  });

  it('a touch asks for the entry in the same turn, before anything else gets one', async () => {
    const { at, root } = sheet();
    const { host, opened } = standInHost();
    await createReader(text(single)).enter(host, at);
    root.one(data('w', '11')).click();
    const { source, sha256 } = text(single);
    expect(opened).toEqual([{ source, sha256, range: [14, 15], surface: '門' }]);
  });

  it('the way back ends on the same gate, the same scroll and the focus on it', async () => {
    const first = sheet();
    const { host, left } = standInHost();
    const room = createReader(text(single));
    await room.enter(host, first.at);
    first.root.scrollTop = 340;
    first.root.one(data('w', '11')).click();
    first.root.one(data('act', 'back')).click();
    expect(left).toHaveLength(1);

    // the app was closed in between: the record went through text and a new room reads it
    const back = JSON.parse(JSON.stringify(left[0])) as Return;
    const second = sheet();
    await createReader(text(other)).enter(standInHost().host, second.at, back);
    const again = second.root.one((n) => n.getAttribute('aria-current') === 'true');
    expect(again.textContent).toBe('の門');
    expect(second.page.activeElement).toBe(again);
    expect(second.root.scrollTop).toBe(340);
    expect(second.root.one(data('say', 'lost')).hidden).toBe(true);
  });

  it('back into a changed text says so in English and Japanese, and marks nothing', async () => {
    const { host, left } = standInHost();
    const first = sheet();
    await createReader(text(single)).enter(host, first.at);
    first.root.one(data('w', '11')).click();
    first.root.one(data('act', 'back')).click();
    const second = sheet();
    await createReader(text(single, `${LINE}。${LINE}`)).enter(
      standInHost().host,
      second.at,
      left[0],
    );
    const lost = second.root.one(data('say', 'lost'));
    expect(lost.hidden).toBe(false);
    expect(lost.textContent).toMatch(/isn't here any more.*もうありません/);
    expect(second.root.all((n) => n.getAttribute('aria-current') === 'true')).toEqual([]);
  });

  it.todo(
    'step 1: the cut comes from prototypes/corridor/modules/exact-place.mjs, not from a test table',
  );
  it.todo('step 1: the host writes the look-up on open(place); the reader still writes nothing');
  it.todo('step 1: the way back keeps the second of a running voice and a half-written answer');
  it.todo('step 1: three pages deep and the app closed, three ways back are still there');
  it.todo('step 1: 0.1 s from touch to a painted entry, measured on a four-year-old phone');
  it.todo(
    'step 2: the marks of section 16 lie over the text as browser highlights, no letter moves',
  );
});
