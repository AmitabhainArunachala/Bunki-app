import { describe, expect, it } from 'vitest';
import {
  accept,
  aheadFor,
  closed,
  closing,
  comeAgain,
  emptyBook,
  finish,
  grey,
  marked,
  middle,
  open,
  parse,
  passClose,
  phrases,
  notedOn,
  noteWritten,
  leaveHalf,
  put,
  rest,
  sayHow,
  tally,
  veil,
  wants,
  words,
  type Ask,
  type Book,
  type Closed,
  type Closing,
  type Half,
  type Less,
  type Page,
  type Span,
  type Taken,
  type Way,
} from '../src/index';

const FINE = '天気[てんき]がよかったので、';
const GAPS: Span[] = [
  [2, 3],
  [7, 9],
];
const piece = (text: string, way: Way = 'click', less: Less = 0, gaps = GAPS as Span[] | null) => {
  const parts = marked(text)!;
  const ja = parts.map((p) => p.ja).join('');
  return {
    ja,
    parts,
    en: 'x',
    level: 2,
    put: ja,
    way,
    less,
    open: gaps,
    points: gaps && ['link-sentences'],
    cue: gaps && 'a reason, about the weather',
  } as Taken;
};
/** A finished page of an invented book. */
function day(
  book: Book,
  on: string,
  text: string,
  pieces: Taken[] = [],
  more: Partial<Page> = {},
  half: Half = 'led',
): Book {
  const o = open(book, new Date(`${on}T09:00:00`), on);
  const page = { ...finish(leaveHalf({ ...o.page, text, pieces }, half)), ...more };
  return noteWritten(put(o.book, page), page, { at: 0, day: on });
}
const pageOf = (b: Book, i = -1): Page => b.pages.at(i)!;
const only = (b: Book, on: string) => phrases(b, on)[0]!;
const TEXT = '天気がよかったので、散歩しました。';

describe('the grey fades', () => {
  const once = day(emptyBook(), '2026-12-20', TEXT, [piece(FINE)]);
  const twice = day(once, '2026-12-21', TEXT, [piece(FINE, 'along', 1)]);
  const thrice = day(twice, '2026-12-22', TEXT, [piece(FINE, 'along', 2)]);

  it('comes back with less each time it was written out: gaps, English, the question alone', () => {
    expect(phrases(once, '2026-12-20')).toEqual([]);
    expect(only(once, '2026-12-21')).toMatchObject({ less: 1, open: GAPS, known: false });
    expect(only(twice, '2026-12-22').less).toBe(2);
    expect(only(thrice, '2026-12-23').less).toBe(3);
  });

  it('never shows less than the English of a piece for which there is no cue', () => {
    const mute = (b: Book): Book => ({
      ...b,
      pages: b.pages.map((p) => ({ ...p, pieces: p.pieces.map((x) => ({ ...x, cue: null })) })),
    });
    expect(only(thrice, '2026-12-23').cue).toBe('a reason, about the weather');
    expect(only(mute(thrice), '2026-12-23').less).toBe(2);
    // and is asked about again until there is one
    expect(closing(mute(thrice), pageOf(thrice)).open).toEqual(['天気がよかったので、']);
    expect(closing(thrice, pageOf(thrice)).open).toEqual([]);
  });

  it('is the writer’s own after two days from the question alone, and stays away', () => {
    const own = day(thrice, '2026-12-23', TEXT, [piece(FINE, 'own', 3)]);
    expect(only(own, '2026-12-24')).toMatchObject({ known: false, less: 3 });
    const two = day(own, '2026-12-24', TEXT, [piece(FINE, 'own', 3)]);
    expect(only(two, '2026-12-25')).toMatchObject({ known: true, less: 0 });
    expect(comeAgain(phrases(two, '2026-12-25'), pageOf(two))).toEqual([]);
  });

  it('is known at once when it was used unasked in the half without help', () => {
    const with_ = (text: string, half: Half): Book => day(once, '2026-12-22', text, [], {}, half);
    expect(only(with_(TEXT, 'alone'), '2026-12-23').known).toBe(true);
    expect(only(with_(TEXT, 'led'), '2026-12-23').known).toBe(false);
    expect(only(with_('天気が悪かった。', 'alone'), '2026-12-23').known).toBe(false);
  });

  it('stays where it is when it was pressed whole, or used twice on one day', () => {
    const pressed = day(twice, '2026-12-22', TEXT, [piece(FINE, 'click', 2)]);
    expect(only(pressed, '2026-12-23').less).toBe(2);
    const both = day(once, '2026-12-21', TEXT + TEXT, [
      piece(FINE, 'along', 1),
      piece(FINE, 'along', 1),
    ]);
    expect(only(both, '2026-12-22').less).toBe(2);
  });

  it('comes whole while nobody has said where its gaps are, and skips them when it has none', () => {
    const unsaid = day(emptyBook(), '2026-12-20', TEXT, [piece(FINE, 'click', 0, null)]);
    expect(only(unsaid, '2026-12-21').less).toBe(0);
    const none = day(emptyBook(), '2026-12-20', '帰りました。', [
      piece('帰[かえ]りました。', 'click', 0, []),
    ]);
    expect(only(none, '2026-12-21').less).toBe(2);
  });

  it('forgets a piece that was written over', () => {
    const over = day(emptyBook(), '2026-12-20', '雨でした。', [piece(FINE)]);
    expect(phrases(over, '2026-12-21')).toEqual([]);
  });

  it('shows a line for each letter left open, also behind a half-typed word', () => {
    const p = { ...piece(FINE), less: 1 as Less };
    expect(veil(p.ja, GAPS)).toBe('天気＿よかった＿＿、');
    const after = (typed: string): string => grey(p, rest(p, typed)!);
    expect(after('')).toBe('天気＿よかった＿＿、');
    expect(after('て')).toBe('んき＿よかった＿＿、');
    expect(after('天気が')).toBe('よかった＿＿、');
    expect(after('天気がよかったの')).toBe('＿、');
    expect(grey({ ...p, less: 2 }, p.ja)).toBe('');
    expect(grey({ ...p, less: 0 }, p.ja)).toBe(p.ja);
  });
});

describe('how a sentence came', () => {
  const READ = '本[ほん]を読[よ]みました。';

  it('counts as the least that the writer did in it, and says so for each piece', () => {
    const text = `${TEXT}本を読みました。寒かった。`;
    const b = day(emptyBook(), '2026-12-20', text, [piece(FINE, 'arrow'), piece(READ, 'along')]);
    expect(b.notes).toMatchObject([
      { kind: 'written', half: 'led', way: 'arrow', place: { page: '2026-12-20', range: [0, 17] } },
      { half: 'led', way: 'along', pieces: [{ range: [17, 25], way: 'along', less: 0 }] },
      { half: 'led', way: 'own', pieces: [], place: { range: [25, 30] } },
    ]);
    expect(JSON.stringify(b.notes)).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/u);
    // what was written on from a borrowed piece is one's own as well
    expect(closing(b, pageOf(b)).own).toEqual(['散歩しました。', '寒かった。']);
  });

  it('gives a mixed sentence both: the borrowed piece, and the rest in the half it was written in', () => {
    const { page } = open(emptyBook(), new Date('2026-12-20T09:00:00'), 'p');
    const led = leaveHalf({ ...page, text: '天気がよかったので、', pieces: [piece(FINE)] }, 'led');
    const text = '天気がよかったので、散歩しました。とても寒かったです。';
    const p = leaveHalf({ ...led, text }, 'alone');
    const b = noteWritten(put(emptyBook(), p), p, { at: 0, day: '2026-12-20' });
    expect(b.notes).toMatchObject([
      { half: 'led', way: 'click', own: [{ range: [10, 17], half: 'alone' }], changed: 0 },
      { half: 'alone', way: 'own', own: [{ range: [17, 27], half: 'alone' }] },
    ]);
    expect(sayHow(notedOn(b, p))?.ja).toBe('今日は一つ借りて、二つは自分で。');
    const all = leaveHalf({ ...led, text }, 'led');
    const then = noteWritten({ ...b, notes: [] }, all, { at: 0, day: '2026-12-20' });
    expect(then.notes[0]).toMatchObject({ own: [{ half: 'led' }] });
  });

  it('doesn’t call it writing when only a letter or two stand between two pieces', () => {
    const b = day(emptyBook(), '2026-12-20', '天気がよかったので、もう本を読みました。', [
      piece(FINE),
      piece(READ),
    ]);
    expect(b.notes).toMatchObject([{ own: [] }]);
    expect(sayHow(notedOn(b, pageOf(b)))?.ja).toBe('今日は二つ借りました。');
  });

  it('reads a note from before the pieces were told apart', () => {
    const b = day(emptyBook(), '2026-12-20', `${TEXT}寒かった。`, [piece(FINE)]);
    const old = JSON.parse(JSON.stringify(b)) as Book;
    for (const n of old.notes) delete (n as { own?: unknown }).own;
    expect(notedOn(old, pageOf(old)).map((n) => n.own.length)).toEqual([0, 1]);
  });

  it('knows kana typed along with a piece in kanji as that piece', () => {
    const typed = { ...piece(READ, 'along'), put: 'ほんをよみました。' };
    const b = day(emptyBook(), '2026-12-20', 'ほんをよみました。', [typed]);
    expect(notedOn(b, pageOf(b))).toMatchObject([{ text: 'ほんをよみました。', way: 'along' }]);
  });

  it('doesn’t take a borrowed sentence for one’s own because a letter was changed in it', () => {
    const b = day(
      emptyBook(),
      '2026-12-20',
      '天気がよかったのに、寒い。',
      [piece(FINE)],
      {},
      'alone',
    );
    expect(notedOn(b, pageOf(b))).toMatchObject([
      { way: 'click', half: 'led', pieces: [], own: [], changed: 1 },
    ]);
    expect(sayHow(notedOn(b, pageOf(b)))?.ja).toBe('今日は一つ借りました。');
  });

  it('tells the two halves of one page apart, also a line begun in one and ended in the other', () => {
    const { page } = open(emptyBook(), new Date('2026-12-20T09:00:00'), 'p');
    const led = leaveHalf({ ...page, text: '寒かった。昨日は' }, 'led');
    const both = leaveHalf({ ...led, text: '寒かった。昨日は雨だった。本を読んだ。' }, 'alone');
    expect(both.halves.map((h) => h.half)).toEqual(['led', 'led', 'alone']);
  });

  it('says nothing about a page from before this was noted', () => {
    const b = { ...day(emptyBook(), '2026-12-20', TEXT), notes: [] };
    expect(notedOn(b, pageOf(b))).toEqual([]);
    expect(sayHow(notedOn(b, pageOf(b)))).toBeNull();
    expect(tally(b).joints.size).toBe(0);
    const later = day(b, '2026-12-21', TEXT, [piece(FINE)]);
    expect(only(later, '2026-12-22').known).toBe(false);
  });

  it('counts clicks, arrows, typing along and one’s own apart, by piece and by point', () => {
    let b = day(emptyBook(), '2026-12-20', TEXT, [piece(FINE, 'click')]);
    b = day(b, '2026-12-21', TEXT, [piece(FINE, 'arrow')]);
    b = day(b, '2026-12-22', TEXT, [piece(FINE, 'along', 1)]);
    const lent = { click: 1, arrow: 1, along: 1, own: 0, alone: 0 };
    expect(tally(b).pieces.get('天気がよかったので、')).toEqual(lent);
    expect(tally(b).points.get('link-sentences')).toEqual(lent);
    expect(wants(b)).toBe('ので');
    const uses = [{ at: 0, points: ['link-sentences' as const] }];
    b = day(b, '2026-12-23', '寒かったので、帰った。', [], { uses }, 'alone');
    expect(tally(b).points.get('link-sentences')).toEqual({ ...lent, alone: 1 });
    expect(tally(b).joints.get('ので')).toEqual({ ...lent, alone: 1 });
    expect(wants(b)).toBeNull();
  });

  it('is said in one line, without a total', () => {
    const said = (way: Way) => ({ pieces: [{ range: [0, 1] as Span, way, less: 0 as Less }] });
    const say = (...ways: Way[]) =>
      sayHow(ways.map((way) => ({ ...said(way), own: [], changed: 0 })))?.ja;
    expect(say('click', 'arrow', 'along', 'own', 'own')).toBe('今日は三つ借りて、二つは自分で。');
    expect(say('own')).toBe('今日の一つは、自分で。');
    expect(say('own', 'own')).toBe('今日は二つ、ぜんぶ自分で。');
    expect(say('along')).toBe('今日は一つ借りました。');
    expect(say(...Array<Way>(11).fill('own'))).toBe('今日は11個、ぜんぶ自分で。');
  });
});

describe('the end of a page', () => {
  const sent: Closing = {
    fits: ['天気がよかったので、'],
    open: ['天気がよかったので、', '静かで、'],
    own: ['寒い。'],
    asked: ['何？'],
    wants: null,
  };
  const said = (over: object): Closed =>
    passClose(
      JSON.stringify({ question: '何を買いましたか。', en: 'What did you buy?', ...over }),
      sent,
    )!;

  it('takes the gaps only from a line that is ours letter for letter', () => {
    const gaps = said({
      open: [
        '天気{が}よかった{ので}、|wa-ga, nonsense|a reason, about the weather',
        '静{か}で。',
        '{静}かで、',
        '静か{で、',
        7,
      ],
    }).open;
    expect([...gaps]).toEqual([
      [
        '天気がよかったので、',
        { open: GAPS, points: ['wa-ga'], cue: 'a reason, about the weather' },
      ],
    ]);
    for (const cue of ['', '|', '|理由', `|${'long '.repeat(20)}`])
      expect(
        said({ open: [`天気{が}よかった{ので}、|wa-ga${cue}`] }).open.get(sent.fits[0]!)?.cue,
      ).toBeNull();
    expect(said({ open: ['{しずかで}'] }).open.size).toBe(0);
  });

  it('takes a question that is new, with the pieces that can answer it', () => {
    expect(said({ fits: [1, 1, 9, 'x'] }).ahead).toEqual({
      ja: '何を買いましたか。',
      en: 'What did you buy?',
      fits: ['天気がよかったので、'],
    });
    for (const bad of [{ question: '何？' }, { question: 'What?' }, { en: '' }, { care: true }])
      expect(said(bad).ahead, JSON.stringify(bad)).toBeNull();
    expect(passClose('no', sent)).toBeNull();
  });

  it('is told how hard the writer’s own Japanese is, and only by lines of their own', () => {
    expect(said({ shows: 'N3' }).shows).toBe(3);
    expect(said({ shows: 'hard' }).shows).toBeNull();
    expect(passClose('{"shows":"N3"}', { ...sent, own: [] })?.shows).toBeNull();
  });

  it('puts the answer on the page it was asked about, and the gaps wherever the piece stands', () => {
    let b = day(emptyBook(), '2026-12-20', TEXT, [piece(FINE, 'click', 0, null)]);
    b = day(b, '2026-12-21', TEXT, [piece(FINE, 'click', 0, null)]);
    b = day(b, '2026-12-22', '寒い。帰った。');
    const got = said({
      shows: 'N4',
      open: ['天気{が}よかった{ので}、|wa-ga|a reason'],
      uses: ['i-adjective'],
    });
    b = closed(b, '2026-12-22', got);
    expect(b.pages.map((p) => p.pieces[0]?.open)).toEqual([GAPS, GAPS, undefined]);
    expect(b.pages.map((p) => p.shows)).toEqual([null, null, 2]);
    expect(b.pages[2]!.uses).toEqual([
      { at: 0, points: ['i-adjective'] },
      { at: 3, points: [] },
    ]);
    const next = open(b, new Date('2026-12-23T09:00:00'), 'new');
    expect(aheadFor(next.book, next.page)?.ja).toBe('何を買いましたか。');
    expect(aheadFor(b, pageOf(b))).toBeNull();
  });
});

describe('the three depths', () => {
  const showing = (...levels: Page['shows'][]): Book =>
    levels.reduce<Book>(
      (b, shows, i) => day(b, `2026-12-${10 + i}`, '寒い。', [], { shows }),
      emptyBook(),
    );

  it('begin where they were, and follow what the last pages show', () => {
    expect(middle(emptyBook())).toBe(2);
    expect(middle(showing(null, 3, null))).toBe(3);
    expect(middle(showing(2, 2, 3, 3, 4, 4))).toBe(3);
    expect(middle(showing(1))).toBe(2);
    expect(middle(showing(5))).toBe(4);
  });

  const lead: Ask = {
    ...{ kind: 'lead', page: 'x', question: 'どこ？', asked: [], level: 1, used: [] },
    ...{ weave: 'o-object', typed: false, again: ['天気がよかったので、'], middle: 3 },
  } as Ask;
  it('hear of a borrowed word that was never written alone', () => {
    const close = { kind: 'close', page: 'x', ...{ fits: [], open: [], own: [], asked: [] } };
    expect(words(accept({ ...close, wants: 'ので' })!)).toContain('answered with 〜ので');
    expect(words(accept({ ...close, wants: null })!)).not.toContain('answered with');
  });

  it('are asked for by name, with the weak point and the pieces that come back, at every step', () => {
    const asked = words(accept(JSON.parse(JSON.stringify(lead)))!);
    for (const what of ['1 short, N4', 'N3', 'N2', '天気がよかったので、', 'need this'])
      expect(asked, what).toContain(what);
  });
});

it('gives a book of an earlier version what it lacks', () => {
  const b = JSON.parse(JSON.stringify(day(emptyBook(), '2026-12-20', TEXT))) as Book;
  for (const key of ['pieces', 'halves', 'uses', 'ahead', 'shows'] as const)
    delete (b.pages[0] as Partial<Page>)[key];
  expect(parse(JSON.stringify(b))!.pages[0]).toMatchObject({
    pieces: [],
    ahead: null,
    shows: null,
  });
});
