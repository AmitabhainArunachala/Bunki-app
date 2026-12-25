import { describe, expect, it } from 'vitest';
import { lookupCapture, type Resolved } from '../../src/words/lookup';
import { exactPlace } from '../../src/core/place';

const touched: Resolved = {
  lemma: '門',
  reading: '',
  entryReading: 'もん',
  targetTaskKey: null,
  contextTaskKey: 'article:two-gates',
  contextSentence: '𠮷門の前の門',
  article: 'article:two-gates',
};

describe('the look-up as one pure function', () => {
  it("gives the engine today's fields in today's order, with the time from outside", () => {
    const out = lookupCapture(touched, 1_798_185_600_000);
    expect(JSON.stringify(out.capture)).toBe(
      '{"kind":"lookup","surface":"門","lemma":"門","reading":"もん","targetTaskKey":null,' +
        '"contextTaskKey":"article:two-gates","contextSentence":"𠮷門の前の門","ts":1798185600000}',
    );
    expect(out.evidence).toEqual({
      word: '門',
      reading: 'もん',
      article: 'article:two-gates',
      at: 1_798_185_600_000,
    });
  });

  it('the same in gives the same out, and nothing that came in is changed', () => {
    const before = JSON.stringify(touched);
    expect(lookupCapture(touched, 5)).toEqual(lookupCapture(touched, 5));
    expect(JSON.stringify(touched)).toBe(before);
  });

  it('a word with two readings keeps the reading the text gives', () => {
    const out = lookupCapture(
      { ...touched, lemma: '今日', surface: '今日', reading: 'こんにち', entryReading: 'きょう' },
      5,
    );
    expect(out.capture.reading).toBe('こんにち');
  });

  it('with an exact place it sends span, fingerprint and source after the old fields', () => {
    const found = exactPlace(
      { source: 'article:two-gates@1', sha256: 'f1', text: '𠮷門の前の門' },
      [6, 7],
    );
    const out = lookupCapture({ ...touched, ...(found.ok ? { place: found.place } : {}) }, 5);
    expect(out.capture.span).toEqual({ unit: 'utf16', start: 6, end: 7 });
    expect(Object.keys(out.capture).slice(-3)).toEqual(['span', 'contentRevision', 'source']);
  });

  it.todo(
    'step 1: recorded touches (pointer, keyboard, no engine, read-only, a retry, a change of learner) give the same calls as noteEncounter, byte for byte',
  );
  it.todo("step 1: the evidence line is encounterPatch's own patch, not this stand-in");
  it.todo('step 1: noteEncounter calls this function, and one line switches back to the old piece');
  it.todo('step 1: the look-up names its Target (five kinds), not only a lemma');
});
