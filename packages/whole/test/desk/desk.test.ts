import { describe, expect, it } from 'vitest';
import type { Card } from '../../src/core/types';
import {
  CORRECTION_WORDS,
  DeskError,
  MARK_WORDS,
  SLIPS,
  correct,
  deskRules,
  orderOfWork,
  pair,
  plant,
  proveRules,
  runBatch,
  standInChecker,
} from '../../src/desk/index';
import type { Batch, Checker, CheckerQuestion, DeskLine, Person } from '../../src/desk/index';

const rules = deskRules(SLIPS);
const good = (
  id: string,
  written: string,
  shown: string,
  extra: Partial<DeskLine> = {},
): DeskLine => ({
  id,
  written,
  shown,
  queue: 'rest',
  ...extra,
});
const batch = (): Batch => ({
  id: 'b1',
  lines: [
    good('l1', '今日', 'きょう'),
    good('l2', '学校', 'がっこう'),
    good('l3', '友達', 'ともだち'),
    good('l4', '天気', 'てんき'),
    good('l5', '電車', 'でんしゃ'),
    good('l6', '時間', 'じかん'),
    good('l7', '谷', 'こく'),
    good('l8', '写真', 'しゃしん'),
    good('l9', '高御産巣日神', 'たかみむすひしん', { kind: 'name' }),
    good('l10', '散歩', 'さんぽ'),
  ],
});
const twoStandIns = (blindA: string[] = [], blindB: string[] = []) =>
  pair(
    standInChecker('first', 'family-a', SLIPS, blindA),
    standInChecker('second', 'family-b', SLIPS, blindB),
  );

describe('the examples', () => {
  it('are thirty slips, each written once with a wrong reading and a right one in kana', () => {
    expect(SLIPS).toHaveLength(30);
    expect(new Set(SLIPS.map((s) => `${s.written}|${s.shown}`)).size).toBe(30);
    for (const slip of SLIPS) {
      expect(slip.shown).not.toBe(slip.right);
      expect(slip.right).toMatch(/^[ぁ-ゖー]+$/);
      expect(slip.shown).toMatch(/^[ぁ-ゖー]+$/);
    }
  });

  it('are all caught by the rules, each by the rule it names, and the right answer passes', () => {
    expect(proveRules(rules, SLIPS)).toEqual([]);
  });

  it('broken on purpose: an example whose right answer is changed is caught by name', () => {
    const broken = SLIPS.map((s) => (s.written === 'お父さん' ? { ...s, right: 'おちちさん' } : s));
    const failures = proveRules(deskRules(broken), broken);
    expect(failures.map((f) => f.slip)).toContain('slip-01');
  });

  it('broken on purpose: a rule taken away leaves its examples uncaught', () => {
    const without = rules.filter((r) => r.id !== 'weekday-in-brackets');
    expect(proveRules(without, SLIPS).map((f) => f.slip)).toContain('slip-07');
  });
});

describe('two checkers', () => {
  it('have to come from two families', () => {
    const same = () =>
      pair(standInChecker('a', 'family-a', SLIPS), standInChecker('b', 'family-a', SLIPS));
    expect(same).toThrow(DeskError);
  });

  it('each get the line only: not the other answer, not whether it was planted', async () => {
    const asked: CheckerQuestion[] = [];
    const spy = (id: string, family: string): Checker => ({
      id,
      family,
      check(q) {
        asked.push(q);
        return Promise.resolve({ says: 'right' });
      },
    });
    await runBatch(plant(batch(), SLIPS.slice(0, 2)), {
      rules,
      checkers: pair(spy('a', 'fa'), spy('b', 'fb')),
      date: '2026-12-25',
    });
    expect(asked).toHaveLength(24);
    for (const q of asked) expect(Object.keys(q).sort()).toEqual(['shown', 'written']);
  });

  it('a checker that fails says unsure and the line is held, the batch goes on', async () => {
    const dead: Checker = {
      id: 'dead',
      family: 'family-c',
      check: () => Promise.reject(new Error('no answer')),
    };
    const result = await runBatch(plant(batch(), []), {
      rules,
      checkers: pair(dead, standInChecker('b', 'family-b', SLIPS)),
      date: '2026-12-25',
    });
    expect(result.counts).toEqual({ in: 0, mended: 0, held: 10 });
  });
});

describe('a batch with nobody to sign', () => {
  it('lets in only what all three agree on, marked checked by machine, and counts the rest', async () => {
    const result = await runBatch(plant(batch(), SLIPS.slice(0, 2)), {
      rules,
      checkers: twoStandIns(),
      date: '2026-12-25',
    });
    expect(result.signature).toEqual({ by: 'machine' });
    expect(MARK_WORDS[result.signature.by]).toEqual({
      en: 'checked by machine',
      ja: '機械による確認',
    });
    expect(result.counts).toEqual({ in: 8, mended: 1, held: 1 });
    expect(result.outcomes.find((o) => o.line === 'l7')).toMatchObject({
      state: 'mended',
      was: 'こく',
      right: 'たに',
    });
    expect(result.outcomes.find((o) => o.line === 'l9')).toMatchObject({
      state: 'held',
      why: 'rule-unsure',
    });
    expect(result.learned.map((s) => [s.written, s.shown, s.right])).toEqual([
      ['谷', 'こく', 'たに'],
    ]);
  });

  it('finds every planted fault and leaves none of them in the outcomes', async () => {
    const result = await runBatch(plant(batch(), SLIPS.slice(0, 2)), {
      rules,
      checkers: twoStandIns(),
      date: '2026-12-25',
    });
    expect(result.planted).toEqual({ total: 2, found: 2, through: 0, share: 0 });
    expect(result.outcomes.map((o) => o.line)).not.toContain('b1:p0');
  });

  it('holds a line the two checkers differ on', async () => {
    const result = await runBatch(plant(batch(), []), {
      rules,
      checkers: twoStandIns(['slip-18']),
      date: '2026-12-25',
    });
    expect(result.outcomes.find((o) => o.line === 'l7')).toMatchObject({
      state: 'held',
      why: 'checkers-differ',
    });
  });

  it('broken on purpose: with no rules and two blind checkers a planted fault gets through, and the share says so', async () => {
    const blind = twoStandIns(['slip-01'], ['slip-01']);
    const result = await runBatch(plant(batch(), SLIPS.slice(0, 2)), {
      rules: [],
      checkers: blind,
      date: '2026-12-25',
    });
    expect(result.planted).toEqual({ total: 2, found: 1, through: 1, share: 0.5 });
  });
});

describe('a batch with a person', () => {
  it('has the person settle what the three do not agree on, look at a sample, and sign with name and date', async () => {
    const seen: string[] = [];
    const reader: Person = {
      name: 'desk reader one',
      sample: 25,
      settle(line) {
        seen.push(line.id);
        return Promise.resolve(
          line.id === 'l9' ? { right: 'たかみむすひのかみ' } : { hold: 'not sure either' },
        );
      },
    };
    const result = await runBatch(plant(batch(), []), {
      rules,
      checkers: twoStandIns(),
      person: reader,
      date: '2026-12-25',
    });
    expect(seen).toEqual(['l9']);
    expect(result.signature).toEqual({ by: 'person', name: 'desk reader one', date: '2026-12-25' });
    expect(result.outcomes.find((o) => o.line === 'l9')).toMatchObject({
      state: 'mended',
      right: 'たかみむすひのかみ',
    });
    expect(result.sampled).toHaveLength(2);
    expect(result.counts).toEqual({ in: 8, mended: 2, held: 0 });
  });
});

describe('the order of work', () => {
  it('is tonight, N2, the first 1,500 for beginners, everything else', () => {
    const lines = [
      good('r', '散歩', 'さんぽ'),
      good('b', '水', 'みず', { queue: 'beginner-1500' }),
      good('n', '把握', 'はあく', { queue: 'n2' }),
      good('t1', '今夜', 'こんや', { queue: 'tonight' }),
      good('t2', '月', 'つき', { queue: 'tonight' }),
    ];
    expect(orderOfWork(lines).map((l) => l.id)).toEqual(['t1', 't2', 'n', 'b', 'r']);
  });
});

describe('three kinds of correction', () => {
  const card: Card = {
    key: 'item-7|gloss@1',
    item: 'item-7',
    revision: 'gloss@1',
    head: 'A:12',
    state: 2,
    stability: 14,
    difficulty: 5,
    reps: 6,
    lapses: 1,
    suspended: false,
    known: false,
    due: {
      at: 1_800_000_000_000,
      unit: 'days',
      because: 'A:12',
      policy: 'rule@1',
      provisional: false,
      reason: 'answered',
    },
  };
  const by = { by: 'machine' } as const;

  it('clearer: the same question, the date stays, the card points to the new version', () => {
    const after = correct(card, {
      kind: 'clearer',
      item: 'item-7',
      from: 'gloss@1',
      to: 'gloss@2',
      by,
    });
    expect(after).toMatchObject({ question: 'same', date: 'stays', frozen: false, fresh: null });
    expect(after.old.due).toEqual(card.due);
    expect(after.old.revision).toBe('gloss@2');
  });

  it('invalid: the question is withdrawn where the learner can see it, and the date is frozen', () => {
    const after = correct(card, {
      kind: 'invalid',
      item: 'item-7',
      from: 'gloss@1',
      to: 'gloss@2',
      by,
    });
    expect(after).toMatchObject({
      question: 'withdrawn',
      date: 'frozen',
      frozen: true,
      fresh: null,
    });
    expect(after.old).toEqual(card);
    expect(after.says).toBe(CORRECTION_WORDS.invalid);
    expect(after.says.ja).toContain('取り下げました');
  });

  it('another: a new item starts fresh, the old one can still be read', () => {
    const after = correct(card, {
      kind: 'another',
      item: 'item-7',
      from: 'gloss@1',
      to: 'gloss@2',
      by,
      newItem: 'item-8',
    });
    expect(after).toMatchObject({ question: 'new', date: 'fresh', oldCanBeRead: true });
    expect(after.fresh).toMatchObject({ item: 'item-8', reps: 0, due: null, head: null });
    expect(after.old).toEqual(card);
  });

  it('refuses another without a new item, and a correction against the wrong version', () => {
    expect(() =>
      correct(card, { kind: 'another', item: 'item-7', from: 'gloss@1', to: 'gloss@2', by }),
    ).toThrow(DeskError);
    expect(() =>
      correct(card, { kind: 'clearer', item: 'item-7', from: 'gloss@0', to: 'gloss@2', by }),
    ).toThrow(DeskError);
  });
});

describe('open pieces', () => {
  it.todo(
    'step 0.3: read every stored reading, the pieces in prototypes/corridor/data/articles and the cards in the decks',
  );
  it.todo(
    'step 0.3: twenty planted faults among a hundred good lines, all found, at most one good line held back wrongly',
  );
  it.todo(
    'step 0.3: the rest of the dozen rules: number and counter, counted gods, dates, 八つ and its family',
  );
  it.todo('step 0.3: ask the dictionary whether it knows this writing with this reading');
  it.todo(
    'step 0.3: an example is tied to its place in its text, as the study side does in passage-reading-rules.mjs',
  );
  it.todo(
    'step 0.3: mending goes out through docs/content/reading-overrides.json and the study list, never by hand',
  );
  it.todo(
    'step 0.3: two real checkers from two families behind Checker, in the server, with a price per line',
  );
  it.todo(
    'step 2: the storage refuses a date moved by a correction; a frozen date thaws when the old answers are looked at',
  );
  it.todo('step 3: the signed corrections of meanings run through the same batch');
  it.todo('step 3: editions with a fingerprint; the one before can be served again');
});
