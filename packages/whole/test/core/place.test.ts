import { describe, expect, it } from 'vitest';
import {
  editionOf,
  exactPlace,
  pieceAt,
  pieceRange,
  placeIn,
  stillThere,
  wordAt,
  type Range,
} from '../../src/core/place';
import type { Edition, Place } from '../../src/core/types';

// 「𠮷門の前の門」 printed twice with a break between. 𠮷 is two units, so the four gates stand at 2, 6, 10 and 14.
const LINE = '𠮷門の前の門';
const edition = editionOf('article:two-gates@1', `${LINE}\n${LINE}`);
const single = [...'𠮷門の前の門', '\n', ...'𠮷門の前の門'];
const otherCut = [...'𠮷門の前の門', '\n', '𠮷', '門', 'の', '前', 'の門'];
const gates = [1, 5, 8, 12];

type Finder = (edition: Edition, pieces: readonly string[], n: number) => Range | null;
const real: Finder = (text, pieces, n) => pieceRange(text.text, pieces, n);
/** the broken twin: looks for the letters in the text and takes the first */
const twin: Finder = (text, pieces, n) => {
  const start = text.text.indexOf(pieces[n] ?? '');
  return start < 0 ? null : [start, start + (pieces[n] ?? '').length];
};
/** the gate of ticket 1-02, as a list of what went wrong */
function wrong(find: Finder): string[] {
  const starts = gates.map((n) => find(edition, single, n)?.[0]);
  return starts.join() === '2,6,10,14' ? [] : [`four touches came back as ${starts.join()}`];
}

describe('the exact place', () => {
  it('four touches on four gates come back as 2, 6, 10 and 14', () => {
    expect(wrong(real)).toEqual([]);
  });

  it('broken on purpose: a twin that takes the first 門 it finds is caught', () => {
    expect(wrong(twin)).toEqual(['four touches came back as 2,2,2,2']);
  });

  it('each gate is found again at its own letters when the text is cut the other way', () => {
    const places = gates.map((n) =>
      exactPlace(edition, pieceRange(edition.text, single, n) as Range),
    );
    const again = places.map((found) => (found.ok ? stillThere(edition, found.place) : found));
    expect(again.map((found) => found.ok && found.place.range[0])).toEqual([2, 6, 10, 14]);
    expect(again.every((found) => found.ok && found.place.surface === '門')).toBe(true);
    // the last gate lies inside の門 in the other cut; a touch on that piece is honestly 13 to 15
    expect(pieceAt(edition.text, otherCut, [14, 15])).toEqual({ n: 11, range: [13, 15] });
    expect(pieceRange(edition.text, otherCut, 11)).toEqual([13, 15]);
  });

  it('never cuts 𠮷 in two', () => {
    expect(exactPlace(edition, [1, 3])).toMatchObject({ ok: false, why: 'half-a-letter' });
    expect(exactPlace(edition, [0, 2])).toMatchObject({ ok: true, place: { surface: '𠮷' } });
  });

  it('says honestly that a place is not here any more, in both languages', () => {
    const found = exactPlace(edition, [14, 15]);
    const place = (found.ok ? found.place : null) as Place;
    const changed = editionOf(edition.source, `門${edition.text}`);
    const gone = stillThere(changed, place);
    expect(gone).toMatchObject({ ok: false, why: 'other-edition' });
    expect(gone.ok ? '' : gone.say.ja).toMatch(/もうありません/u);
    expect(
      stillThere({ ...edition, text: edition.text.replace(/門$/u, '問') }, place),
    ).toMatchObject({
      ok: false,
      why: 'other-letters',
    });
    expect(exactPlace(edition, [15, 16])).toMatchObject({ ok: false, why: 'outside' });
    expect(pieceRange(edition.text, ['門'], 0)).toBeNull();
  });

  it('a line of ours gives its place by its letters, and the fingerprint comes along', () => {
    expect(placeIn('line:gate@1', LINE, 'の前の')).toEqual({
      source: 'line:gate@1',
      sha256: editionOf('line:gate@1', LINE).sha256,
      range: [3, 6],
      surface: 'の前の',
    });
    expect(placeIn('line:gate@1', LINE).range).toEqual([0, LINE.length]);
    // which of the two gates was meant? a guess would be the broken twin again
    expect(() => placeIn('line:gate@1', LINE, '門')).toThrow(/exactly once/u);
    expect(() => placeIn('line:gate@1', LINE, '窓')).toThrow(/exactly once/u);
  });

  it('finds the word of a cut that holds the letters, and -1 for letters between two words', () => {
    const cut: Range[] = [
      [0, 3],
      [4, 5],
      [6, 7],
    ];
    expect(wordAt(cut, [2, 3])).toBe(0);
    expect(wordAt(cut, [6, 7])).toBe(2);
    expect(wordAt(cut, [3, 5])).toBe(-1);
  });

  it.todo(
    'step 1: the three places in the app that lose span and fingerprint send them (ticket 1-02, table)',
  );
  it.todo(
    'step 1: the same four after a restart and after a sync, while a card that had a date keeps it',
  );
  it.todo('step 1: seconds of a recording as a place (cue), beside letters');
  it.todo('step 2: the study engine keeps four gates in one line as four look-ups');
});
