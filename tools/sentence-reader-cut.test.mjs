// @vitest-environment node
// A sentence of an article shown outside the reader is cut as the reader cuts it (sentenceReaderCut,
// modules/dictionary.mjs): one word of the reader's, one tap. Asked here of the app's own functions over real
// articles, with no browser; what a person sees of it is checked in tools/own-sentence.test.mjs.
import { describe, expect, it } from 'vitest';

import { calendarExcerpt } from '../prototypes/corridor/modules/calendar-context.mjs';
import { readerPlaces } from './reader-places.mjs';

const R = readerPlaces();
const cut = R.reader.sentenceReaderCut;

/** The first place in the first articles where the reader joins `word` from pieces. */
function joinedPlace(word, ids = R.ids.slice(0, 60)) {
  for (const id of ids) {
    const row = R.article(id).rows.find(
      (r) => r.token.s === word && (r.token.readerSourceEnd ?? r.index) > r.index,
    );
    if (row) return { id, from: row.index, to: row.token.readerSourceEnd };
  }
  throw new Error(`no article among the first joins ${word}`);
}
/** The words around a place as a page outside the reader holds them: the article's own tokens, their place in it,
 * and one marked token (`marked`, counted from the slice's start). */
function sentence(place, { marked = null, target = null, before = 5, after = 5 } = {}) {
  const { passage } = R.article(place.id);
  const start = Math.max(0, place.from - before);
  const tokens = passage.tokens.slice(start, Math.min(passage.tokens.length, place.to + 1 + after));
  const at = marked == null ? null : place.from - start + marked;
  const ex = { tokens, passage: place.id, start, ...(at == null ? {} : { targetOffset: at }) };
  const source = { passage: place.id, index: start };
  const run = (over = {}) => {
    const held = over.ex ?? ex;
    return cut(
      held,
      over.source ?? source,
      target,
      new Set(),
      calendarExcerpt(held, passage),
      (offset) => at != null && offset === at,
    );
  };
  return { ex, at, first: place.from - start, last: place.to - start, run };
}

describe('a sentence outside the reader is cut as the reader cuts it', () => {
  const father = {
    id: 'aozora:046605',
    ...(() => {
      const row = R.article('aozora:046605').rows.find((r) => r.token.s === 'お父さん');
      return { from: row.index, to: row.token.readerSourceEnd };
    })(),
  };

  it('folds a word the reader joins, wherever the mark is not', () => {
    const s = sentence(father);
    const { groups, split } = s.run();
    expect(groups.get(s.first)).toMatchObject({
      s: 'お父さん',
      b: 'お父さん',
      r: 'おとうさん',
      c: true,
    });
    expect([groups.get(s.first + 1), groups.get(s.last)]).toEqual([null, null]);
    expect(split).toBe(false);
  });

  it('leaves a word apart when one of its pieces is the marked word', () => {
    const s = sentence(father, { marked: 1, target: '父' });
    const { groups, split } = s.run();
    expect([s.first, s.first + 1, s.last].map((offset) => groups.has(offset))).toEqual([
      false,
      false,
      false,
    ]);
    expect(split).toBe(false);
  });

  it('gives the mark to the joined word when the marked word is that word, with kana in it or of kanji alone', () => {
    const kana = sentence(father, { marked: 0, target: 'お父さん' });
    const a = kana.run();
    expect(a.split).toBe(true);
    expect(a.groups.get(kana.at)?.s).toBe('お父さん');

    const han = sentence(joinedPlace('日本語'), { marked: 0, target: '日本語' });
    const b = han.run();
    expect(b.split).toBe(true);
    expect(b.groups.get(han.at)).toMatchObject({ s: '日本語', b: '日本語' });
  });

  it('folds nothing when the slice is not the article’s own tokens at that place', () => {
    const han = sentence(joinedPlace('日本語'), { marked: 0, target: '日本語' });
    // copies of the tokens: a split of kanji alone is still taken for split, and carries no mark on a piece
    const copies = han.run({
      ex: { ...han.ex, tokens: han.ex.tokens.map((token) => ({ ...token })) },
    });
    expect([copies.groups.size, copies.split]).toEqual([0, true]);
    // the same tokens named one place further on
    const moved = han.run({ source: { passage: han.ex.passage, index: han.ex.start + 1 } });
    expect([moved.groups.size, moved.split]).toEqual([0, true]);
    // a word with kana in it is split only where the reader proves it: unproven, its pieces keep their own mark
    const kana = sentence(father, { marked: 0, target: 'お父さん' });
    const unproven = kana.run({
      ex: { ...kana.ex, tokens: kana.ex.tokens.map((token) => ({ ...token })) },
    });
    expect([unproven.groups.size, unproven.split]).toEqual([0, false]);
  });

  it('leaves a run of katakana as it was cut: the reader joins it as a plain name, with no dictionary word behind it', () => {
    let place = null;
    for (const id of R.ids) {
      const row = R.article(id).rows.find(
        (r) => r.token.c === false && r.token.readerSourceEnd > r.index,
      );
      if (row) place = { id, from: row.index, to: row.token.readerSourceEnd };
      if (place) break;
    }
    expect(place, 'an article in which the reader joins a run of katakana').not.toBeNull();
    const run = sentence(place);
    const { groups } = run.run();
    expect([run.first, run.last].map((offset) => groups.has(offset))).toEqual([false, false]);
  });

  it('never moves the mark to a repeat: with the marked place unproven, no repeat is folded either', () => {
    const han = sentence(joinedPlace('日本語'), {
      marked: 0,
      target: '日本語',
      before: 40,
      after: 40,
    });
    const { passage } = R.article(han.ex.passage);
    // the marked place's first piece replaced by a copy: the reader's word no longer stands on these tokens
    const tokens = han.ex.tokens.map((token, offset) => (offset === han.at ? { ...token } : token));
    const { groups, split } = cut(
      { ...han.ex, tokens },
      { passage: han.ex.passage, index: han.ex.start },
      '日本語',
      new Set(),
      calendarExcerpt({ ...han.ex, tokens }, passage),
      (offset) => offset === han.at,
    );
    expect([groups.size, split]).toEqual([0, true]);
  });
});
