import { describe, expect, it } from 'vitest';
import {
  accept,
  advice,
  aheadFor,
  askedOn,
  build,
  closed,
  cleared,
  closing,
  comeAgain,
  emptyBook,
  finish,
  fromLastTime,
  grey,
  here,
  holds,
  lessonPutOffToday,
  makeLesson,
  marked,
  middle,
  open,
  parse,
  passClose,
  phrases,
  notedOn,
  noteAdviceGiven,
  noteOffer,
  noteWritten,
  leaveHalf,
  mendedOnTheWay,
  ownDrill,
  pass,
  put,
  readAs,
  receive,
  receiveLate,
  rest,
  sayHow,
  signed,
  standings,
  tally,
  veil,
  waiting,
  wants,
  words,
  type Ask,
  type Book,
  type Closed,
  type Closing,
  type Half,
  type Less,
  type Look,
  type Page,
  type Span,
  type Standing,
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
/** A finished page of an invented book, which was read and found without the mark. */
function day(
  book: Book,
  on: string,
  text: string,
  pieces: Taken[] = [],
  more: Partial<Page> = {},
  half: Half = 'led',
): Book {
  const o = open(book, new Date(`${on}T09:00:00`), on);
  const page = { ...signed(finish(leaveHalf({ ...o.page, text, pieces }, half))), ...more };
  return noteWritten(put(o.book, page), page, { at: 0, day: on });
}
/** An answer at the end as the journal keeps it: it knows that no other page was in its request. */
const known = (c: Closed): Closed => ({ ...c, ahead: c.ahead && { ...c.ahead, from: [] } });
const UNREAD = { seal: undefined };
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
    b = closed(b, '2026-12-22', known(got));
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

/** Two pages on which ので was borrowed, and before them one that was written in distress. */
const DARK = 'もうつらいので、消えてしまいたいです。';
const slip = (quote: string, better: string): Look => ({
  quote,
  better,
  hint: 'x',
  hintEn: 'x',
  why: 'x',
  point: 'ni-de-place',
  at: 0,
  tries: [],
  shown: true,
  also: null,
  again: null,
  stands: false,
});
const dark = (more: Partial<Page> = {}): Book =>
  day(emptyBook(), '2026-12-19', DARK, [piece('もうつらいので、')], more);
const withNode = (from: Book): Book =>
  day(
    day(from, '2026-12-20', '寒いので、家にいました。', [piece('寒[さむ]いので、')]),
    '2026-12-21',
    TEXT,
    [piece(FINE)],
  );
const marking = (b: Book, i = 0): Book => ({
  ...b,
  pages: b.pages.map((p, k) => (k === i ? { ...p, care: true } : p)),
});
const silent = (v: unknown): void => {
  const said = JSON.stringify(v) ?? '';
  for (const word of ['つらい', '消えて', 'しまいたい']) expect(said).not.toContain(word);
};

describe('a page marked as written in distress', () => {
  it.each([
    ['when it was marked at once', withNode(dark({ care: true }))],
    ['when the mark came after it was closed and noted', marking(withNode(dark()))],
  ])('is in no later lesson and in no count, %s', (_, b) => {
    const page = pageOf(b);
    const adv = advice(b, page)!;
    expect(adv).toMatchObject({ target: 'joint:ので', count: 2 });
    const lesson = makeLesson(b, page, adv)!;
    expect(JSON.stringify(lesson)).toContain('散歩しました。');
    silent(lesson);
    silent([...tally(b).pieces.keys()]);
    silent(phrases(b, '2026-12-30'));
    silent(closing(b, page));
  });

  it('gets no advice, no lesson and no note of its own, whatever is handed in', () => {
    const b = withNode(emptyBook());
    const of = advice(b, pageOf(b))!;
    const c = day(b, '2026-12-22', DARK, [piece('もうつらいので、')], { care: true });
    expect(advice(c, pageOf(c))).toBeNull();
    expect(makeLesson(c, pageOf(c), of)).toBeNull();
    expect(noteAdviceGiven(c, pageOf(c), '2026-12-22', { at: 0, day: '2026-12-22' })).toBe(c);
  });

  it('leaves no line, no question and no depth for the page after it', () => {
    const ahead = { ja: '何がつらいですか。', en: 'What is hard?', fits: [], from: [] };
    const b = marking(dark({ ahead, shows: 5 }));
    const next = open(b, new Date('2026-12-20T09:00:00'), 'next');
    expect(b.pages[0]!.tomorrow).toBe(DARK);
    expect(fromLastTime(next.book, next.page)).toBeNull();
    expect(aheadFor(next.book, next.page)).toBeNull();
    expect(middle(next.book)).toBe(middle(emptyBook()));
  });

  it('keeps the mark that comes with the answer at the end, also when the writer has gone on', () => {
    const b = open(dark(), new Date('2026-12-20T09:00:00'), 'next').book;
    const answer = JSON.stringify({ question: 'どうしましたか。', en: 'What is it?', care: true });
    const after = closed(b, '2026-12-19', passClose(answer, closing(b, b.pages[0]!))!);
    expect(after.pages[0]).toMatchObject({ care: true, ahead: null, tomorrow: null });
    expect(after.pages[1]!.care).toBe(false);
  });
});

describe('a page that nobody has read', () => {
  const unread = (from: Book, on: string, text = DARK, lent = 'もうつらいので、'): Book =>
    day(from, on, text, [piece(lent, 'click', 0, null)], UNREAD);
  const answer = (b: Book, care: boolean, i = -1, question = '明日は何をしますか。'): Book => {
    const rest = { fits: [], open: [], shows: '', uses: [] };
    const raw = JSON.stringify({ question, en: 'What next?', ...rest, care });
    return closed(b, pageOf(b, i).id, known(passClose(raw, closing(b, pageOf(b, i)))!));
  };
  const nothingOf = (b: Book): void => {
    const next = open(b, new Date('2026-12-30T09:00:00'), 'next');
    silent(fromLastTime(next.book, next.page));
    silent(aheadFor(next.book, next.page));
    silent(closing(next.book, next.page));
    silent(phrases(b, '2026-12-30'));
    silent([...tally(b).pieces.keys()]);
  };

  it('is in no lesson, no count and no question of a later page', () => {
    const b = withNode(unread(emptyBook(), '2026-12-19'));
    const adv = advice(b, pageOf(b))!;
    expect(adv).toMatchObject({ target: 'joint:ので', count: 2 });
    silent(makeLesson(b, pageOf(b), adv));
    nothingOf(b);
    nothingOf(unread(emptyBook(), '2026-12-19'));
    // nor is the question it left told to the helper again, by the page that asked it
    const ahead = { ja: '何がつらいですか。', en: 'What is hard?', fits: [], from: [] };
    const left = put(unread(emptyBook(), '2026-12-19'), { ...pageOf(b, 0), ahead });
    const o = open(left, new Date('2026-12-20T09:00:00'), 'next');
    const asked = [ahead.ja, 'それから？'];
    const asks = [{ ja: 'それから？', from: [readAs(o.page)] }];
    const sent = (x: Book, more: Partial<Page> = { asks }) =>
      closing(x, { ...o.page, text: '仕事です。', asked, ...more }).asked;
    expect(sent(o.book)).toEqual(['それから？']);
    expect(sent(answer(o.book, false, 0, ahead.ja))).toContain(ahead.ja);
    // and one of which nobody knows where it comes from, or on which page it was made, is told to nobody
    expect(sent(o.book, {})).toEqual([]);
    expect(sent(o.book, { asks: [{ ja: 'それから？', from: [] }] })).toEqual([]);
  });

  it('gets no advice and no lesson, sets no depth, and leaves the line of the page before it', () => {
    const two = withNode(emptyBook());
    const b = put(unread(two, '2026-12-22'), {
      ...pageOf(unread(two, '2026-12-22')),
      shows: 5,
    });
    expect(advice(b, pageOf(b))).toBeNull();
    expect(makeLesson(b, pageOf(b), advice(two, pageOf(two))!)).toBeNull();
    expect(noteAdviceGiven(b, pageOf(b), '2026-12-22', { at: 0, day: '2026-12-22' })).toBe(b);
    expect(middle(b)).toBe(2);
    expect(fromLastTime(b, { ...pageOf(b), id: 'next' })).toBe(pageOf(two).tomorrow);
  });

  it('counts like any other once it was read without the mark, and not at all with it', () => {
    const b = unread(withNode(emptyBook()), '2026-12-22', '暑いので、休んだ。', '暑いので、');
    expect(tally(b).joints.get('ので')?.click).toBe(2);
    const read = answer(b, false);
    expect(tally(read).joints.get('ので')?.click).toBe(3);
    expect(advice(read, pageOf(read))?.count).toBe(3);
    // also when the answer had no question in it that could be asked
    expect(tally(answer(b, false, -1, '')).joints.get('ので')?.click).toBe(3);
    expect(fromLastTime(read, { ...pageOf(read), id: 'next' })).toBe('暑いので、休んだ。');
    expect(read.notes).toEqual(b.notes);
    nothingOf(answer(withNode(unread(emptyBook(), '2026-12-19')), true, 0));
  });

  it('is read for its own pieces and lines, and looking together reads it as well', () => {
    const mute = { ...piece(FINE), open: null, cue: null };
    const b = day(emptyBook(), '2026-12-19', TEXT, [mute], UNREAD);
    expect(closing(b, pageOf(b))).toMatchObject({ open: [mute.ja], own: ['散歩しました。'] });
    const { page } = open(emptyBook(), new Date('2026-12-19T09:00:00'), 'p');
    expect(cleared(page)).toBe(false);
    const clean = pass(TEXT, '{"slips":[],"missing":[],"care":false}')!.reply;
    expect(cleared(receive({ ...page, text: TEXT }, TEXT, clean)!)).toBe(true);
  });

  it('keeps the note of a slip put right on the way, and offers it only when it was read', () => {
    const mends = [{ quote: '店に', better: '店で', why: 'x', point: 'ni-de-place' as const }];
    const plain = day(emptyBook(), '2026-12-19', '店で飲んだ。', [], { mends, ...UNREAD });
    const b = mendedOnTheWay(plain, pageOf(plain), { at: 0, day: '2026-12-19' });
    expect(b.notes).toHaveLength(plain.notes.length + 2);
    expect(standings(b)).toEqual([]);
    expect(standings(answer(b, false))).toMatchObject([{ point: 'ni-de-place', seen: 1 }]);
    expect(standings(answer(b, true))).toEqual([]);
    // the same for what was shown while looking together: it isn't counted before it was read
    const looks = [slip('a', 'x'), slip('b', 'x')];
    const shown = day(plain, '2026-12-20', '店で寝た。', [], { looks, ...UNREAD });
    const last = day(shown, '2026-12-21', '晴れ。');
    expect(advice(last, pageOf(last))).toBeNull();
    const all = { ...last, pages: last.pages.map(signed) };
    expect(advice(all, pageOf(all))).toMatchObject({ target: 'point:ni-de-place', count: 2 });
  });

  it('waits in a book from before this was kept, whatever was found on it, and nothing is lost', () => {
    const text = '店にいて、暑いので、休んだ。';
    const slip = { quote: '店に', better: '店で', hint: 'x', why: 'x', point: 'ni-de-place' };
    const raw = JSON.stringify({ slips: [slip], missing: [], care: false });
    const { reply } = pass(text, raw)!;
    const fresh = open(emptyBook(), new Date('2026-12-22T09:00:00'), 'x').page;
    const { looks } = receive({ ...fresh, text }, text, reply)!;
    const ahead = { ja: 'どこ？', en: 'Where?', fits: [] };
    const from = unread(withNode(emptyBook()), '2026-12-22', text, '暑いので、');
    const old = parse(JSON.stringify(put(from, { ...pageOf(from), looks, ahead })))!;
    const at = { place: { page: '2026-12-22', range: [0, 2] } } as Standing;
    const counted = (b: Book): number => tally(b).joints.get('ので')!.click;
    expect(counted(old)).toBe(2);
    expect(ownDrill(old, at)).toBeNull();
    const next = open(old, new Date('2026-12-23T09:00:00'), 'next');
    expect(aheadFor(next.book, next.page)).toBeNull();
    const mine = readAs(next.page);
    const asks = [
      { ja: 'どこ？', from: [mine, readAs(pageOf(old))] },
      { ja: '今日は？', from: [mine] },
      { ja: '何？', from: [readAs(pageOf(old, 0))] },
    ];
    const page = { ...next.page, asked: asks.map((q) => q.ja), asks };
    expect(askedOn(old, page)).toEqual([{ ja: '今日は？', from: [] }]);
    expect(askedOn(old, { ...page, care: true })).toEqual([]);
    expect(askedOn(old, { ...next.page, asked: page.asked })).toEqual([]);
    expect(parse(JSON.stringify(old))).toEqual(old);

    // looked at together, by a press on that one page: it counts, and its tries are still there
    const tried = put(old, { ...pageOf(old), looks: [{ ...looks[0]!, tries: ['店を'] }] });
    const late = receiveLate(pageOf(tried), text, { slips: [], missing: [], care: false })!;
    expect(late).toMatchObject({ step: 'done', text, looks: [{ tries: ['店を'] }] });
    const read = put(tried, late);
    expect(counted(read)).toBe(3);
    expect(ownDrill(read, at)).toMatchObject({ answer: 'で' });
    // its question comes back as well, since every page that may be in it has been read by now
    expect(aheadFor(put(next.book, late), next.page)).toMatchObject(ahead);
    expect(aheadFor(put(next.book, late), { ...next.page, care: true })).toBeNull();
    const sure = { ...pageOf(old), ahead: { ...ahead, from: [] } };
    const again = receiveLate(sure, text, { slips: [], missing: [], care: false })!;
    expect(aheadFor(put(next.book, again), next.page)).toMatchObject(ahead);
    // and it goes again with any page that was in the request it answers
    const lent = { ...readAs(pageOf(next.book)), page: 'gone' };
    const made = { ...again, ahead: { ...ahead, from: [lent] } };
    expect(aheadFor(put(next.book, made), next.page)).toBeNull();
    expect(receiveLate(pageOf(old), '別の文。', reply)).toBeNull();
    expect(receiveLate(pageOf(from), text, reply)?.looks).toHaveLength(1);
  });

  it('may be in any question of that day or a later one that doesn’t say where it comes from', () => {
    const ahead = { ja: 'どこ？', en: 'Where?', fits: [] };
    const asks = day(withNode(emptyBook()), '2026-12-22', '雨。', [], { ahead });
    const same = { ...pageOf(asks), id: 'same', ahead: null };
    const after = { ...same, id: 'after', day: '2026-12-23' };
    const b = { ...asks, pages: [...asks.pages, same, after] };
    const left = (i: number, more: Partial<Page>): unknown => {
      const now = put(b, { ...b.pages[i]!, ...more });
      return aheadFor(now, now.pages[3]!)?.ja;
    };
    expect(b.pages.map((_, i) => left(i, UNREAD))).toEqual([...Array(4), 'どこ？']);
    expect(b.pages.map((_, i) => left(i, { care: true }))).toEqual([...Array(4), 'どこ？']);
    // and any that lies before it in the book, whatever day a wrong clock gave it
    expect(left(0, { ...UNREAD, day: '2026-12-30' })).toBeUndefined();
  });

  it('is only ever read with the words it has: after any change it waits again', () => {
    const b = day(emptyBook(), '2026-12-19', 'ばっ、と言った。');
    expect(cleared(pageOf(b))).toBe(true);
    for (const text of ['はも、と言った。', 'ばっ、と言った', 'ばっ、と言った。 ', ''])
      expect(cleared({ ...pageOf(b), text }), text).toBe(false);
    // the end of a page is asked about the mended page, so it signs only a page that is mended
    const left = put(b, { ...pageOf(b), ...UNREAD, looks: [slip('ばっ', 'ばつ')] });
    expect(cleared(pageOf(answer(left, false)))).toBe(false);
    // closing the changed page doesn't sign the new words
    const more = { ...pageOf(b), text: `ばっ、と言った。${DARK}` };
    expect(cleared(finish(more))).toBe(false);
  });

  it('is cleared by a whole answer alone, and by nothing that only looks like one', () => {
    const b = unread(emptyBook(), '2026-12-19');
    const look = { slips: [], missing: [], care: false };
    const end = { question: '', en: '', fits: [], open: [], shows: '', uses: [], care: false };
    const without = (v: object, k: string): object =>
      Object.fromEntries(Object.entries(v).filter(([x]) => x !== k));
    const byLook = (v: object): boolean => {
      const { reply } = pass(DARK, JSON.stringify(v))!;
      return cleared(receive({ ...pageOf(b), step: 'writing' }, DARK, reply)!);
    };
    const byEnd = (v: object): boolean =>
      cleared(
        pageOf(closed(b, '2026-12-19', passClose(JSON.stringify(v), closing(b, pageOf(b)))!)),
      );
    for (const [whole, clears] of [
      [look, byLook],
      [end, byEnd],
    ] as const) {
      expect(clears(whole)).toBe(true);
      expect(clears({})).toBe(false);
      for (const k of Object.keys(whole)) {
        expect(clears(without(whole, k)), `without ${k}`).toBe(false);
        for (const wrong of [null, 0, k === 'care' ? 'false' : false])
          expect(clears({ ...whole, [k]: wrong }), `${k}: ${String(wrong)}`).toBe(false);
      }
    }
  });

  it('keeps a mark for good, whatever a later reading says', () => {
    const b = answer(unread(emptyBook(), '2026-12-19'), true);
    expect(pageOf(answer(b, false))).toMatchObject({ care: true, ahead: null, tomorrow: null });
    nothingOf(answer(b, false));
    const reply = { slips: [], missing: [], care: false };
    const again = receive({ ...pageOf(b), step: 'writing' }, DARK, reply)!;
    expect(again.care).toBe(true);
    expect(receiveLate(pageOf(b), DARK, reply)).toMatchObject({ care: true, tomorrow: null });
  });

  it('takes its question back from the next page when the mark comes late; the answer stays', () => {
    const ahead = { ja: '何がつらいですか。', en: 'What is hard?', fits: [], from: [] };
    for (const [text, asked, left] of [
      ['', [ahead.ja], []],
      ['仕事です。', [ahead.ja, 'それから？'], ['それから？']],
      ['仕事です。', ['今日は？', ahead.ja], ['今日は？']],
    ] as const) {
      // the clock of the other device may be behind
      const o = open(dark({ ahead }), new Date('2026-12-18T09:00:00'), 'next');
      const b = put(o.book, { ...o.page, text, asked: [...asked] });
      expect(answer(b, true, 0).pages).toMatchObject([
        { care: true, ahead: null },
        { text, asked: left },
      ]);
      expect(pageOf(answer(b, false, 0)).asked).toEqual(asked);
    }
  });
});

describe('the one place where a request is put together', () => {
  const b = withNode(dark());
  const [first, second, third] = [pageOf(b, 0), pageOf(b, 1), pageOf(b)];
  const lead = (book: Book, on: Page, more: object): Ask =>
    build(book, {
      ...{ kind: 'lead', on: on.id, page: here(on, on.text), question: null, asked: [] },
      ...{ level: 1, weave: null, used: [], typed: false, again: [], middle: 2, ...more },
    }).ask;
  const of = (ja: string, ...pages: Page[]) => ({ ja, from: pages.map(readAs) });

  it('tells of other pages only what may be quoted at this moment, and says which they are', () => {
    const more = {
      question: of('何がつらいですか。', first),
      asked: [of('寒いですか。', second), of('どうしましたか。', second, first)],
      used: [of('つらいので、', first)],
      again: [of('寒いので、', second)],
    };
    expect(lead(b, third, more)).toMatchObject({ page: TEXT, question: '何がつらいですか。' });
    const less = lead(marking(b), third, more);
    expect(less).toMatchObject({ page: TEXT, question: null, used: [], again: ['寒いので、'] });
    expect(less).toMatchObject({ asked: ['寒いですか。'] });
    // read anew with other words: what was taken from the old ones isn't told any more
    const anew = put(b, signed({ ...second, text: '寒い。' }));
    expect(lead(anew, third, more)).toMatchObject({ again: [] });
    const { from } = build(b, {
      ...{ kind: 'drill', on: null, page: of('寒い。', second), point: 'wa-ga', as: 'gap' },
      ...{ level: 1, used: [of('もう。', first)] },
    });
    expect(from).toEqual([readAs(second), readAs(first)]);
  });

  it('sends the page that was pressed on, read or not, and of a marked one nothing at all', () => {
    const open = put(b, { ...third, ...UNREAD });
    expect(lead(open, pageOf(open), {})).toMatchObject({ page: TEXT });
    const sad = marking(b, 2);
    expect(lead(sad, pageOf(sad), {})).toMatchObject({ page: null });
    expect(closing(sad, pageOf(sad))).toMatchObject({ page: null, own: [], open: [] });
    const look = { kind: 'look', on: third.id, page: here(pageOf(sad), TEXT) } as const;
    expect(build(open, look).ask).toEqual({ kind: 'look', page: TEXT });
    expect(build(sad, look).ask).toEqual({ kind: 'look', page: null });
    expect(accept(build(sad, look).ask)).toBeNull();
    // nobody has pressed: the open page is asked like any other
    const drill = { kind: 'drill', on: null, point: 'wa-ga', as: 'gap', level: 1 } as const;
    const line = { ...drill, page: here(pageOf(open), TEXT), used: [] };
    expect(build(open, line).ask.page).toBeNull();
  });

  it('never tells a sentence of a page that may not be quoted, wherever it is said to be from', () => {
    const sad = marking(b);
    const again = [of('寒いので、', second), of('もうつらいので消えてしまいたいです', second)];
    expect(lead(sad, third, { again })).toMatchObject({ again: ['寒いので、'] });
    const question = { ja: `「${DARK}」と書きましたね。`, from: [] };
    expect(lead(sad, third, { question })).toMatchObject({ question: null });
    expect(lead(b, third, { question })).toMatchObject({ question: question.ja });
    // the learner's own words on the page that was pressed on are theirs to send
    const same = put(sad, { ...third, text: DARK });
    expect(lead(same, pageOf(same), {})).toMatchObject({ page: DARK });
  });

  it('asks nothing about a piece that no longer stands on its page', () => {
    const mute = { ...piece(FINE), open: null, cue: null };
    const left = day(b, '2026-12-22', '休みです。', [mute], UNREAD);
    expect(closing(left, pageOf(left)).open).toEqual([]);
  });
});

describe('a small lesson out of one’s own lines', () => {
  const b = withNode(emptyBook());
  const when = { at: 0, day: '2026-12-21' };
  const offer = (event: 'put-off' | 'alone', on = when, from = b): Book =>
    noteOffer(from, { of: 'lesson', target: 'joint:ので', pageId: pageOf(from).id, event }, on);

  it('knows from which pages its lines are, and asks nothing of one that may not be quoted', () => {
    const page = pageOf(b);
    const lesson = makeLesson(b, page, advice(b, page)!)!;
    expect(lesson.from.map((f) => f.page)).toEqual(['2026-12-21', '2026-12-20']);
    expect(lesson.steps[2].prompt).toContain('寒い');
    const less = marking(b);
    const own = [readAs(page), readAs(page)];
    expect(makeLesson(less, page, { ...advice(b, page)! })?.from).toEqual(own);
    expect(holds(b, lesson.from)).toBe(true);
    expect(holds(less, lesson.from)).toBe(false);
  });

  it('ends with a line written alone, which counts once and never stands in the page’s text', () => {
    const line = { ja: '眠いので、寝ました。', target: 'joint:ので' };
    const done = put(offer('alone'), { ...pageOf(b), ownLines: [line] });
    expect(wants(b)).toBe('ので');
    expect(tally(done).joints.get('ので')).toMatchObject({ click: 2, own: 0, alone: 1 });
    expect(wants(done)).toBeNull();
    expect(advice(done, pageOf(done))).toBeNull();
    expect(pageOf(done).text).toBe(TEXT);
  });

  it('waits until tomorrow after “Not now”, and a week after the second', () => {
    const given = noteAdviceGiven(b, pageOf(b), when.day, when);
    const once = day(offer('put-off', when, given), '2026-12-22', '晴れました。');
    expect(lessonPutOffToday(once, '2026-12-21')).toBe(true);
    expect(advice(once, pageOf(once))?.target).toBe('joint:ので');
    const twice = offer('put-off', { at: 0, day: '2026-12-22' }, once);
    const on = (d: string): Book => day(twice, d, '風でした。');
    expect(advice(on('2026-12-28'), pageOf(on('2026-12-28')))).toBeNull();
    expect(advice(on('2026-12-29'), pageOf(on('2026-12-29')))).not.toBeNull();
  });

  it('leaves notes that the version before it reads past', () => {
    const noted = offer('alone', when, noteAdviceGiven(b, pageOf(b), when.day, when));
    const offers = noted.notes.filter((n) => n.kind === 'offer');
    expect(offers).toHaveLength(3);
    // that version takes every note but the written ones for one about a place on a page, and gives
    // points of the kind `other` a name by their place: no slip can ever lie before the first letter
    for (const n of offers) {
      expect(n.on).toBe('pattern:other');
      expect(n.place.range[0]).toBeLessThan(0);
    }
    expect(new Set(offers.map((n) => n.place.range[0])).size).toBe(3);
    expect(standings(noted)).toEqual([]);
    expect(waiting(noted, '2027-02-01')).toEqual([]);
  });
});
