import { describe, expect, it } from 'vitest';
import {
  MAX_SETTINGS,
  createMe,
  keptLine,
  manifest,
  type Kept,
  type MeReads,
  type Setting,
} from '../../src/rooms/me';
import { standInHost } from '../checks/host';
import { data, sheet } from '../checks/page';

const setting = (n: number): Setting => ({
  id: `set:${n}`,
  name: { en: `Setting ${n}`, ja: `設定${n}` },
  value: 'off',
  choices: ['off', 'today', 'all'],
});
// an invented learner, four months in
const record = (over: Partial<MeReads> = {}) => {
  const chosen: [string, string][] = [];
  const me: MeReads = {
    known: () => ({ eye: 412, ear: 96 }),
    kept: () => [
      { after: 'week', asked: 20, held: 18 },
      { after: 'month', asked: 9, held: 7 },
    ],
    settings: () => [1, 2, 3, 4, 5, 6, 7].map(setting),
    choose: (id, value) => void chosen.push([id, value]),
    exportAll: async () => ({ name: 'my-record.json', notes: 1204, bytes: 88_000 }),
    ...over,
  };
  return { me, chosen };
};
/** The broken twin: a share of nothing. */
const asPercent = (k: Kept) => `${Math.round((k.held / k.asked) * 100)}%`;

describe('Me: what you still knew', () => {
  it('says counts, in English and Japanese', () => {
    expect(keptLine('week', { after: 'week', asked: 20, held: 18 })).toBe(
      'After a week: 18 of 20 still known · 一週間後: 20語中18語を覚えていた',
    );
  });

  it('broken on purpose: a percentage of nothing asked is caught', () => {
    const none: Kept = { after: 'quarter', asked: 0, held: 0 };
    expect(asPercent(none)).toBe('NaN%');
    expect(keptLine('quarter', none)).toBe(
      'After three months: not asked yet · 三か月後: まだ聞かれていません',
    );
    expect(keptLine('quarter', none)).not.toMatch(/%|NaN/);
  });

  it('never says more were kept than were asked', () => {
    expect(keptLine('month', { after: 'month', asked: 3, held: 9 })).toContain('3 of 3');
  });
});

describe('Me: the room', () => {
  it('has a manifest in two languages', () => {
    expect(manifest.name).toEqual({ en: 'Me', ja: 'わたし' });
  });

  it('shows what you know by eye and by ear, then a week, a month, three months, in that order', async () => {
    const { at, root } = sheet();
    await createMe(record().me).enter(standInHost().host, at);
    expect(root.one(data('say', 'known')).textContent).toMatch(/412.*96.*412.*96/);
    const later = root.all((n) => n.getAttribute('data-kept') !== null).map((n) => n.textContent);
    expect(later).toHaveLength(3);
    expect(later[0]).toContain('18 of 20');
    expect(later[1]).toContain('7 of 9');
    expect(later[2]).toContain('not asked yet');
  });

  it('export says what was saved, only after it was', async () => {
    const { at, root } = sheet();
    await createMe(record().me).enter(standInHost().host, at);
    const said = root.one(data('say', 'export'));
    expect(said.hidden).toBe(true);
    root.one(data('act', 'export')).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(said.hidden).toBe(false);
    expect(said.textContent).toMatch(/my-record\.json: 1204 notes.*1204 件/);
  });

  it('a failed export says so and claims nothing', async () => {
    const { at, root } = sheet();
    const { me } = record({ exportAll: () => Promise.reject(new Error('disk full')) });
    await createMe(me).enter(standInHost().host, at);
    root.one(data('act', 'export')).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(root.one(data('say', 'export')).textContent).toMatch(/did not finish.*そのまま/);
  });

  it('settings stay few, and a press moves one to its next choice', async () => {
    const { at, root } = sheet();
    const { me, chosen } = record();
    await createMe(me).enter(standInHost().host, at);
    expect(root.all((n) => n.getAttribute('data-set') !== null)).toHaveLength(MAX_SETTINGS);
    const first = root.one(data('set', 'set:1'));
    first.click();
    expect(chosen).toEqual([['set:1', 'today']]);
    expect(first.textContent).toBe('Setting 1 · 設定1: today');
  });

  it('back hands over the scroll and writes nothing', async () => {
    const { at, root } = sheet();
    const { host, left, calls } = standInHost();
    await createMe(record().me).enter(host, at);
    root.scrollTop = 55;
    root.one(data('act', 'back')).click();
    expect(left).toEqual([{ room: 'me', scroll: 55, phase: 'reading' }]);
    expect(calls).toEqual(['leave']);
  });

  it.todo('step 2: exportAll is the complete export of packages/export, every store in it');
  it.todo('step 2: known() and kept() are worked out from the record, never kept');
  it.todo('step 2: the number known never falls because a day has gone by');
  it.todo('step 3: which half of the words got offers from the mind is shown here');
  it.todo('step 9: either key of the Chrome plug is taken back here with one touch');
  it.todo('step 9: the settings are the five the shell names, each with a name in both languages');
});
