import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';
import {
  CHECKS,
  DATE_MOVERS,
  MOVES_NOTHING,
  REASONS,
  WRITERS,
  checkNote,
  checkPlace,
  checkRange,
  checkTarget,
  contrast,
  decide,
  decisionWords,
  fingerprint,
  letters,
  mayMoveDate,
  mayRead,
  mayWrite,
  noteId,
  noted,
  parseNoteId,
} from '../../src/core/index';
import type { Encounter, Note, Place, Target } from '../../src/core/types';

// An invented learner reads an invented line.
const TEXT = '𠮷野さんは酒と鮭を買った。';
const SHA = 'a'.repeat(64);
const sake: Target = { kind: 'word', id: 'entry:1001:酒|さけ#s1' };
const salmon: Target = { kind: 'word', id: 'entry:1002:鮭|さけ#s1' };

function placeOf(surface: string): Place {
  const start = TEXT.indexOf(surface);
  return { source: 'story-1@ed-1', sha256: SHA, range: [start, start + surface.length], surface };
}

function aNote(body: Encounter): Note<Encounter> {
  return {
    form: 1,
    id: { device: 'A', n: 7 },
    learner: 'learner-hana',
    epoch: 0,
    base: 12,
    seen: ['A:6'],
    at: 1_800_000_000_000,
    zone: 'Asia/Tokyo',
    rules: 'day-rule-1',
    kind: 'encounter',
    attempt: { device: 'A', id: 'try-3' },
    body,
  };
}

const met: Encounter = {
  place: placeOf('酒'),
  on: sake,
  by: 'eye',
  gave: 'head',
  outcome: 'answer',
  response: 'answer-9@1',
  help: [{ cue: 'reading', at: 1_800_000_000_500, before: 'answer' }],
  tryNo: 1,
};

function codes(result: { ok: boolean; faults?: { code: string }[] }): string[] {
  return result.ok ? [] : (result.faults ?? []).map((f) => f.code);
}

describe('letters', () => {
  it('counts in UTF-16 units: 𠮷 is two', () => {
    expect(letters('𠮷')).toBe(2);
    expect(checkRange(TEXT, [0, 2], '𠮷')).toEqual({ ok: true, value: '𠮷' });
  });

  it('broken on purpose: a range counted in code points is caught at both ends', () => {
    // 𠮷野 counted as letters you see: [0, 2] would be 𠮷野, but in units that is 𠮷 alone
    expect(codes(checkRange(TEXT, [0, 2], '𠮷野'))).toEqual(['other-letters']);
    expect(codes(checkRange(TEXT, [1, 3]))).toEqual(['cuts-a-letter']);
    expect(codes(checkRange(TEXT, [0, 1]))).toEqual(['cuts-a-letter']);
    expect(codes(checkRange(TEXT, [3, 3]))).toEqual(['order']);
    expect(codes(checkRange(TEXT, [0, TEXT.length + 1]))).toEqual(['past-the-end']);
    expect(codes(checkRange(TEXT, [0.5, 2]))).toEqual(['not-whole']);
  });
});

describe('the fingerprint', () => {
  it('is the SHA-256 everybody else works out too, at once and for every kind of letter', () => {
    for (const text of ['', 'abc', TEXT, 'あ'.repeat(30_000)])
      expect(fingerprint(text)).toBe(createHash('sha256').update(text).digest('hex'));
  });
});

describe('names', () => {
  it('a note has one spelling', () => {
    expect(noteId({ device: 'A', n: 7 })).toBe('A:7');
    expect(parseNoteId('A:7')).toEqual({ device: 'A', n: 7 });
    expect(parseNoteId('A:07')).toBeNull();
    expect(parseNoteId(':7')).toBeNull();
    expect(() => noteId({ device: 'A', n: 1.5 })).toThrow();
  });

  it('a contrast is the same whichever side is named first', () => {
    expect(contrast(salmon, sake, 'form')).toEqual(contrast(sake, salmon, 'form'));
    expect(contrast(salmon, sake, 'form')).toMatchObject({
      id: 'contrast:entry:1001:酒|さけ#s1~entry:1002:鮭|さけ#s1',
      a: sake,
      b: salmon,
    });
    expect(checkTarget(contrast(salmon, sake, 'form')).ok).toBe(true);
    expect(() => contrast(sake, sake, 'sound')).toThrow();
    expect(() => contrast(contrast(sake, salmon, 'form'), sake, 'use')).toThrow(
      /never a contrast/u,
    );
  });

  it('broken on purpose: a contrast written the other way round is refused', () => {
    const right = contrast(sake, salmon, 'form');
    const turned = { ...right, a: right.b, b: right.a };
    expect(codes(checkTarget(turned))).toEqual(['out-of-order']);
    expect(codes(checkTarget({ ...right, id: 'contrast:mine' }))).toEqual(['wrong-name']);
    expect(codes(checkTarget({ kind: 'word', id: '今日' }))).toEqual(['wrong-name']);
    const nested = { ...right, b: contrast(sake, { kind: 'kanji', id: 'kanji:鮭' }, 'form') };
    expect(codes(checkTarget(nested))).toContain('not-a-side');
  });
});

describe('the checks', () => {
  it('there is a check for every record of sections 1 and 2', () => {
    expect(Object.keys(CHECKS).sort()).toEqual(
      [
        'attempt',
        'card',
        'decision',
        'due',
        'encounter',
        'help',
        'item',
        'judgment',
        'note',
        'place',
        'receipt',
        'return',
        'target',
      ].sort(),
    );
    for (const check of Object.values(CHECKS)) expect(check(null).ok).toBe(false);
  });

  it('lets a whole note through, with its place checked against the text', () => {
    expect(checkNote(aNote(met), TEXT)).toEqual({ ok: true, value: aNote(met) });
  });

  it("broken on purpose: the learner's own words in a note are refused", () => {
    const typed = { ...met, typed: 'さけ' };
    expect(codes(checkNote(aNote(typed as Encounter)))).toEqual(['unknown-field']);
    const text = { ...met, response: 'さけ' as never };
    expect(codes(checkNote(aNote(text)))).toEqual(['not-a-pointer']);
  });

  it('broken on purpose: a place whose letters are not in the text is refused', () => {
    const moved: Place = { ...placeOf('酒'), range: [0, 1] };
    expect(codes(checkPlace(moved, TEXT))).toContain('cuts-a-letter');
    expect(codes(checkPlace({ ...placeOf('酒'), surface: '鮭' }, TEXT))).toEqual(['other-letters']);
    expect(codes(checkPlace({ ...placeOf('酒'), range: [5, 9] }))).toEqual(['miscounted']);
    expect(codes(checkPlace({ ...placeOf('酒'), sha256: 'abc' }))).toEqual(['not-a-fingerprint']);
  });

  it('refuses a note that rests on itself, has no zone, or another form', () => {
    expect(codes(checkNote({ ...aNote(met), seen: ['A:7'] }))).toEqual(['rests-on-itself']);
    expect(codes(checkNote({ ...aNote(met), zone: 'Tokyo time' }))).toEqual(['no-zone']);
    expect(codes(checkNote({ ...aNote(met), form: 2 }))).toEqual(['other-form']);
  });

  it('a card with its date goes through, a date on practice does not', () => {
    const due = {
      at: 1_800_086_400_000,
      unit: 'days',
      because: 'A:7',
      policy: 'fsrs@1',
      provisional: false,
      reason: 'first-answer-due',
    } as const;
    const card = {
      key: 'k',
      item: 'item-1',
      revision: 'item-1@1',
      head: 'A:7',
      state: 2,
      stability: 3.2,
      difficulty: 5,
      reps: 1,
      lapses: 0,
      suspended: false,
      known: false,
      due,
    };
    expect(CHECKS.card(card).ok).toBe(true);
    expect(
      codes(CHECKS.decision({ note: 'A:7', effect: 'practice', reason: 'noted', due })),
    ).toEqual(['moves-nothing']);
  });
});

describe('one writer for each', () => {
  it('every record has exactly one writer', () => {
    const names = WRITERS.map((r) => r.record);
    expect(new Set(names).size).toBe(names.length);
    for (const r of WRITERS) expect(mayWrite(r.record, r.writer)).toEqual({ ok: true });
  });

  it('broken on purpose: a model, a room and the host are refused what is not theirs', () => {
    expect(mayWrite('card', 'model').ok).toBe(false);
    expect(mayWrite('due', 'model').ok).toBe(false);
    expect(mayWrite('note', 'room').ok).toBe(false);
    expect(mayWrite('answer', 'host').ok).toBe(false);
    expect(mayWrite('diary', 'host').ok).toBe(false);
    expect(mayWrite('proposal', 'model').ok).toBe(true);
    expect(mayRead('note', 'replay').ok).toBe(false);
    expect(mayRead('word', 'anybody').ok).toBe(true);
  });
});

describe('what may move a date', () => {
  it('the list is closed at six rules', () => {
    expect([...new Set(DATE_MOVERS.map((m) => m.rule))]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('says yes to the first answer when due, and marks an early one', () => {
    const first = { own: true, tryNo: 1, help: false };
    expect(mayMoveDate({ cause: 'first-answer-due', ...first, due: true })).toMatchObject({
      ok: true,
      rule: 1,
    });
    expect(
      mayMoveDate({ cause: 'early-answer', ...first, nothingWaiting: true, stepPassed: 0.5 }),
    ).toMatchObject({ ok: true, rule: 2, early: true });
    expect(mayMoveDate({ cause: 'question-withdrawn' })).toMatchObject({ ok: true, freezes: true });
    expect(mayMoveDate({ cause: 'import', source: 'deck-1', days: 30 }).ok).toBe(true);
  });

  it('broken on purpose: everything else is refused, with a reason a learner can read', () => {
    for (const cause of [...MOVES_NOTHING, 'anything-new'])
      expect(mayMoveDate({ cause, own: true, tryNo: 1, help: false, due: true }).ok).toBe(false);
    const first = { cause: 'first-answer-due', own: true, tryNo: 1, help: false, due: true };
    expect(mayMoveDate({ ...first, help: true })).toMatchObject({ ok: false, reason: 'with-help' });
    expect(
      mayMoveDate({ cause: 'first-answer-due', own: true, tryNo: 1, due: true }),
    ).toMatchObject({
      ok: false,
      reason: 'with-help',
    });
    expect(mayMoveDate({ ...first, tryNo: 2 })).toMatchObject({ ok: false, reason: 'second-try' });
    expect(mayMoveDate({ ...first, due: false })).toMatchObject({ ok: false, reason: 'not-due' });
    expect(mayMoveDate({ ...first, own: false })).toMatchObject({ ok: false, reason: 'noted' });
    expect(
      mayMoveDate({
        cause: 'early-answer',
        own: true,
        tryNo: 1,
        help: false,
        nothingWaiting: true,
        stepPassed: 0.4,
      }).ok,
    ).toBe(false);
    expect(mayMoveDate({ cause: 'import' }).ok).toBe(false);
    expect(mayMoveDate({ cause: 'new-rule', from: 1 }).ok).toBe(false);
  });
});

describe('a Decision in words', () => {
  it('every reason reads in English and in Japanese', () => {
    for (const [reason, row] of Object.entries(REASONS)) {
      const words = decisionWords({ effect: row.effect, reason });
      expect(words.en).toMatch(/^[A-Z].*\.$/);
      expect(words.ja).toMatch(/[ぁ-んァ-ン一-龯].*。$/u);
    }
  });

  it('a note beside the engine always gets the same one: noted, no date moved', () => {
    expect(decisionWords(noted('A:7'))).toEqual({
      en: 'Noted. No date moved.',
      ja: '記録しました。日付は動いていません。',
    });
    expect(CHECKS.decision(noted('A:7')).ok).toBe(true);
  });

  it('a refusal becomes a Decision the learner can read, and a reason nobody knows never shows its short name', () => {
    const ruling = mayMoveDate({
      cause: 'first-answer-due',
      own: true,
      tryNo: 1,
      help: true,
      due: true,
    });
    if (ruling.ok) throw new Error('help must not move a date');
    const made = decide('A:7', ruling.reason);
    expect(made.ok && decisionWords(made.value).ja).toBe(
      '練習です。答える前にヒントを見たので、日付は動いていません。',
    );
    expect(decisionWords({ effect: 'held', reason: 'x-new-code' }).en).toBe(
      'On hold. The date stays where it is.',
    );
  });

  it('broken on purpose: practice cannot carry a date', () => {
    const due = {
      at: 1,
      unit: 'days',
      because: 'A:7',
      policy: 'fsrs@1',
      provisional: false,
      reason: 'x',
    } as const;
    expect(decide('A:7', 'with-help', due).ok).toBe(false);
    expect(decide('A:7', 'first-answer-due', due).ok).toBe(true);
  });

  it.todo(
    'step 1: the word key is built by entryId and senseId of packages/domain/src/identity, with the lasting number of a meaning on top',
  );
  it.todo(
    'step 1: a look-up with its place passes this door before the engine sees it (corridor.js, ticket 1-02)',
  );
  it.todo(
    'step 2: a reader that meets a form or a must it does not know keeps the note byte for byte and stops counting what leans on it',
  );
  it.todo('step 2: the body of a control note gets a door of its own (ticket 1-04)');
  it.todo(
    'step 2: the record asks mayWrite before every write, as the study door asks mayMoveDate',
  );
  it.todo('step 3: decisionWords names the day of a new date in the zone of the device');
  it.todo(
    'step 6: a correction of ours says which of three kinds it is: clearer, invalid, another',
  );
});
