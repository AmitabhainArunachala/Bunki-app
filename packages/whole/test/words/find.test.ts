import { describe, expect, it } from 'vitest';
import { fromApp, type AppRow } from '../../src/words/adapters/app-dictionary';
import { findWord, hira } from '../../src/words/find';
import { wordNumber } from '../../src/words/number';

// a stand-in for the app's index, its numbers invented: 今日 is read two ways, 門 one way
const rows: Record<string, AppRow[]> = {
  今日: [
    [9000003, '今日', 'きょう', 'today', [], [], ['today', 'this day']],
    [9000004, '今日', 'こんにち', 'these days', [], [], ['these days', 'nowadays']],
  ],
  門: [[9000005, '門', 'もん', 'gate']],
};
const dictionary = fromApp({ rowsForForm: (spelling) => rows[spelling] ?? [] });

describe("one answer for the two ways of finding a word's number", () => {
  it('agreed, one way only, apart, unknown', () => {
    expect(wordNumber(9000005, '9000005')).toEqual({ state: 'agreed', seq: '9000005' });
    expect(wordNumber(null, 9000005)).toEqual({ state: 'one-way', seq: '9000005', way: 'index' });
    expect(wordNumber('9000005', '')).toEqual({ state: 'one-way', seq: '9000005', way: 'text' });
    expect(wordNumber(undefined, null)).toEqual({ state: 'unknown', seq: null });
  });

  it('while they are apart the text answers, and the difference is handed on', () => {
    expect(wordNumber(9000004, 9000003)).toEqual({
      state: 'apart',
      seq: '9000004',
      text: '9000004',
      index: '9000003',
    });
  });
});

describe('finding a word', () => {
  it('one entry written that way: sure', () => {
    const found = findWord(dictionary, { spelling: '門' });
    expect(found).toMatchObject({
      state: 'sure',
      target: { kind: 'word', id: 'entry:9000005:門|もん#s1' },
    });
    expect(found.number).toEqual({ state: 'one-way', seq: '9000005', way: 'index' });
  });

  it('two readings and none given: a choice, never the bare spelling and never the first row', () => {
    const found = findWord(dictionary, { spelling: '今日' });
    expect(found.state).toBe('choice');
    expect(found.state === 'choice' ? found.choices.map((choice) => choice.id) : []).toEqual([
      'entry:9000003:今日|きょう#s1',
      'entry:9000004:今日|こんにち#s1',
    ]);
  });

  it('the reading the text gives decides, in katakana too, and the meaning asked for is named', () => {
    const found = findWord(dictionary, { spelling: '今日', reading: 'コンニチ', sense: 2 });
    expect(found).toMatchObject({
      state: 'sure',
      target: { id: 'entry:9000004:今日|こんにち#s2' },
    });
    expect(hira('コンニチ')).toBe('こんにち');
  });

  it('the number the text carries decides, and agrees with the index', () => {
    const found = findWord(dictionary, { spelling: '今日', reading: 'きょう', seq: 9000003 });
    expect(found).toMatchObject({ state: 'sure', number: { state: 'agreed', seq: '9000003' } });
  });

  it('a word nobody has is unknown, not a guess', () => {
    expect(findWord(dictionary, { spelling: '𠮷門' })).toMatchObject({
      state: 'unknown',
      spelling: '𠮷門',
    });
  });

  it.todo(
    "step 1: the adapter is handed the app's own dictionaryRowsForForm by the shell, against the real index",
  );
  it.todo(
    "step 1: the engine's key for a word (bridge.resolveTargetTaskKey) is counted against the index as the second way",
  );
  it.todo('step 1: how often the two ways are apart over the library, as a number on the desk');
  it.todo('step 1: the choice is shown to the learner and the answer kept as a note');
});
