import { describe, expect, it } from 'vitest';
import type { Place, Target } from '../../src/core/types';
import {
  SIX,
  createWordPage,
  manifest,
  type WordEntry,
  type WordReads,
} from '../../src/rooms/word';
import { standInHost } from '../checks/host';
import { data, sheet, type StandInElement } from '../checks/page';

const gate: Target = { kind: 'kanji', id: 'kanji:門' };
const ask: Target = { kind: 'kanji', id: 'kanji:問' };
const front: Target = { kind: 'word', id: 'entry:門前#s1' };
const lonely: Target = { kind: 'part', id: 'part:亅' };
const line: Place = {
  source: 'text:two-gates@1',
  sha256: 'sha-two-gates',
  range: [14, 15],
  surface: '門',
};

const entries: WordEntry[] = [
  {
    on: gate,
    am: { head: '門', reading: 'もん', en: 'gate', ja: '出入り口' },
    like: [{ on: ask, label: '問' }],
    inside: [{ on: front, label: '門前' }],
    madeOf: [],
    livesIn: [{ line: '𠮷門の前の門', place: line }],
    sound: { ref: 'clip:mon@1' },
  },
  { on: lonely, am: { head: '亅', en: 'hook', ja: 'はねぼう' } },
];
const shelf: WordReads = {
  entry: (on) => entries.find((e) => e.on.id === on.id),
  standing: (on) =>
    on.id === gate.id
      ? { eye: { well: 'known', today: true }, ear: { well: 'new', today: false } }
      : { eye: { well: 'new', today: false }, ear: { well: 'new', today: false } },
};
const questions = (root: StandInElement) =>
  root.all('SECTION').map((el) => el.getAttribute('data-q'));

describe('the word page: one page for every kind of target', () => {
  it('has a manifest in two languages and names what it replaces', () => {
    expect(manifest.name.en && manifest.name.ja).toBeTruthy();
    expect(manifest.replaces.join(' ')).toContain('word-sheet.mjs');
  });

  it('answers the six questions on one screen, each headed in English and Japanese', async () => {
    const { at, root } = sheet();
    await createWordPage(shelf, gate).enter(standInHost().host, at);
    expect(questions(root)).toEqual(['am', 'inside', 'like', 'livesIn', 'met']);
    expect(root.one(data('q', 'met')).textContent).toContain(SIX.met);
  });

  it('a question without an answer in the data is left out; the sixth always stands', async () => {
    const { at, root } = sheet();
    await createWordPage(shelf, lonely).enter(standInHost().host, at);
    expect(questions(root)).toEqual(['am', 'met']);
    expect(root.all(data('act', 'play'))).toEqual([]);
  });

  it('eye and ear are two: known by reading and asked today, new by ear', async () => {
    const { at, root } = sheet();
    await createWordPage(shelf, gate).enter(standInHost().host, at);
    expect(root.one(data('say', 'eye')).textContent).toMatch(/known · 覚えた.*今日の言葉/);
    expect(root.one(data('say', 'ear')).textContent).toMatch(/not yet · まだ$/);
  });

  it('whatever stands there can be pressed: a neighbour opens itself, a line opens its exact place', async () => {
    const { at, root } = sheet();
    const { host, opened } = standInHost();
    await createWordPage(shelf, gate).enter(host, at);
    root.one(data('open', ask.id)).click();
    root.one(data('line', '0')).click();
    expect(opened).toEqual([ask, line]);
  });

  it('is silent until the key is pressed, then plays once', async () => {
    const { at, root } = sheet();
    const { host, played } = standInHost();
    await createWordPage(shelf, gate).enter(host, at);
    expect(played).toEqual([]);
    root.one(data('act', 'play')).click();
    expect(played).toEqual([{ ref: 'clip:mon@1' }]);
  });

  it('the way back ends on the neighbour that was pressed, at the same scroll', async () => {
    const first = sheet();
    const { host, left } = standInHost();
    await createWordPage(shelf, gate).enter(host, first.at);
    first.root.scrollTop = 120;
    first.root.one(data('open', ask.id)).click();
    first.root.one(data('act', 'back')).click();
    const second = sheet();
    await createWordPage(shelf, gate).enter(standInHost().host, second.at, left[0]);
    expect(second.page.activeElement).toBe(second.root.one(data('open', ask.id)));
    expect(second.root.scrollTop).toBe(120);
  });

  it('no entry: one honest line in two languages and the way back', async () => {
    const { at, root } = sheet();
    const { host, left } = standInHost();
    await createWordPage(shelf, { kind: 'pattern', id: 'pattern:わけじゃない' }).enter(host, at);
    expect(root.one(data('say', 'none')).textContent).toMatch(/no entry.*ありません/);
    root.one(data('act', 'back')).click();
    expect(left[0]?.room).toBe('word');
  });

  it.todo("step 3: the shelf is the desk's own, one entry for every form of a word, offline");
  it.todo('step 3: the sixth answer comes from the standing table, with because() when touched');
  it.todo('step 3: the notes on pairs that get mixed up come from modules/lexical-relations.mjs');
  it.todo('step 7: parts and strokes come from modules/kanji-parts.mjs and stroke-player.mjs');
  it.todo('step 3: the whole page painted in 0.1 s on a four-year-old phone');
  it.todo('step 3: the twenty-two opening functions of the big file end here and are taken out');
});
