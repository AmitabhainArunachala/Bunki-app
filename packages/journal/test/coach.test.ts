import { describe, expect, it } from 'vitest';
import {
  accepted,
  accepts,
  dayAfter,
  emptyBook,
  finish,
  found,
  KEY,
  lay,
  mended,
  mendedOnTheWay,
  met,
  metIn,
  open,
  ownDrill,
  parse,
  pass,
  passDrill,
  put,
  receive,
  sentenceAt,
  stand,
  standings,
  standsBy,
  waiting,
  type Book,
  type Encounter,
  type Page,
  type PointId,
  type Standing,
} from '../src/index';

const TEXT = '昨日、映画を見ました。映画は面白いでした。駅のカフェにコーヒーを飲みました。';
const slip = (quote: string, better: string, point: PointId): object => ({
  quote,
  better,
  hint: 'もう一度。',
  hintEn: 'Once more.',
  why: 'Because.',
  point,
});
const SLIPS = [
  slip('面白いでした', '面白かったです', 'i-adjective'),
  slip('カフェに', 'カフェで', 'ni-de-place'),
];

const now = (day: string): { at: number; day: string } => ({ at: Date.parse(day), day });

/** A page that has been looked at, with its slips noted. */
function looked(
  text = TEXT,
  slips = SLIPS,
  day = '2026-12-26',
  from = emptyBook(),
  yes = true,
): [Book, Page] {
  const o = open(from, new Date(`${day}T09:00:00`), `p${from.pages.length}`);
  const reply = pass(text, JSON.stringify({ slips, missing: [], care: false }))!.reply;
  const page = receive({ ...o.page, text }, text, reply)!;
  const b = found(put(o.book, finish(page)), page, page.looks, now(day));
  return [yes ? page.looks.reduce((x, l) => accepts(x, page, l, now(day)), b) : b, page];
}
const point = (b: Book, id: PointId): Standing =>
  standings(b).find((s) => s.point === id && s.key === `pattern:${id}`)!;
const right = (b: Book, id: PointId, day: string, how: Partial<Encounter> = {}): Book =>
  met(b, point(b, id), { as: 'gap', help: 'none', right: true, ...how }, now(day));

describe('what the journal notices', () => {
  it('notes a slip as a guess about a place, without the words themselves', () => {
    const [b] = looked(TEXT, SLIPS, '2026-12-26', emptyBook(), false);
    expect(b.notes).toHaveLength(2);
    expect(b.notes[0]).toEqual({
      form: 1,
      n: 1,
      at: Date.parse('2026-12-26'),
      day: '2026-12-26',
      on: 'pattern:i-adjective',
      place: { page: 'p0', range: [14, 20] },
      kind: 'judgment',
      by: 'model',
      says: 'slip',
    });
    expect(JSON.stringify(b.notes)).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/u);
  });

  it('notes what was put right on the way where it stands in the end, if it still does', () => {
    const [b, page] = looked();
    const mends = [
      { quote: '映画に', better: '映画を', why: '', point: 'o-object' as const },
      { quote: '犬が', better: '犬を', why: '', point: 'o-object' as const },
    ];
    const day = now('2026-12-26');
    const after = mendedOnTheWay(b, { ...page, mends }, day);
    // said by the model, and taken by the learner
    const added = after.notes.slice(b.notes.length);
    expect(added.map((n) => 'by' in n && n.by)).toEqual(['model', 'learner']);
    expect(added[0]).toMatchObject({
      on: 'pattern:o-object',
      place: { page: 'p0', range: [3, 6] },
    });
    expect(mendedOnTheWay(b, { ...page, mends, care: true }, day)).toBe(b);
    // a page from before there were offers has none
    const old = JSON.stringify(b).replaceAll(',"mends":[]', '');
    expect(old).not.toContain('mends');
    expect(parse(old)?.pages[0]?.mends).toEqual([]);
  });

  it('only ever adds to the notes', () => {
    const [b] = looked();
    const after = right(b, 'i-adjective', '2026-12-27');
    expect(after.notes.slice(0, b.notes.length)).toEqual(b.notes);
    expect(after.notes.map((n) => n.n)).toEqual([1, 2, 3, 4, 5]);
  });

  it('gives the same weak point one name, however often it is seen', () => {
    const [one] = looked();
    const [two] = looked(
      '空は青いでした。',
      [slip('青いでした', '青かったです', 'i-adjective')],
      '2026-12-28',
      one,
    );
    expect(point(two, 'i-adjective')).toMatchObject({ seen: 2, place: { page: 'p1' } });
    expect(waiting(two, '2027-01-10')[0]?.point).toBe('i-adjective');
  });

  it('keeps two wrong words apart, since they are two things to learn', () => {
    const [b] = looked('犬を着ました。猫を着ました。', [
      slip('犬を着ました', '犬を飼いました', 'word-choice'),
      slip('猫を着ました', '猫を飼いました', 'word-choice'),
    ]);
    expect(standings(b)).toHaveLength(2);
  });

  it('lets go of what the learner meant that way, in the page and in the list', () => {
    const [b, page] = looked();
    const kept = stand(page, 14);
    expect(mended(kept)).toContain('面白いでした');
    expect(standings(standsBy(b, kept, kept.looks[0]!, now('2026-12-26')))).toHaveLength(1);
  });
});

describe('a proposal and a point', () => {
  const guessed = (): [Book, Page] => looked(TEXT, SLIPS, '2026-12-26', emptyBook(), false);
  const day = now('2026-12-26');

  it('is nobody’s weak point until the learner has taken the mend', () => {
    const [b, page] = guessed();
    expect(b.notes).toHaveLength(2);
    expect(standings(b)).toEqual([]);
    const seen = metIn(b, page, page.looks[0]!, { as: 'mend', help: 'shown', right: false }, day);
    expect(standings(seen)).toEqual([]);
    const yes = accepts(seen, page, page.looks[0]!, day);
    expect(standings(yes).map((s) => s.point)).toEqual(['i-adjective']);
    expect(accepted(yes, page, page.looks[0]!)).toBe(true);
    expect(accepted(yes, page, page.looks[1]!)).toBe(false);
  });

  it('is one as well when the learner wrote the right words, with or without a hint', () => {
    const [b, page] = guessed();
    const own = metIn(b, page, page.looks[1]!, { as: 'mend', help: 'hint', right: true }, day);
    expect(standings(own)).toMatchObject([{ point: 'ni-de-place', met: 1, sure: 0, seen: 1 }]);
  });

  it('is gone when the learner meant it that way', () => {
    const [b, page] = guessed();
    expect(standings(standsBy(b, page, page.looks[0]!, day))).toEqual([]);
  });
});

describe('how a point comes back', () => {
  it('comes back the next day, never on the same one', () => {
    const [b] = looked();
    expect(waiting(b, '2026-12-26')).toEqual([]);
    expect(waiting(b, '2026-12-27')).toHaveLength(2);
  });

  it('waits longer each time it was right alone, and comes in another form', () => {
    let [b] = looked();
    const seen: [string, string][] = [];
    let day = '2026-12-27';
    for (let i = 0; i < 4; i += 1) {
      const s = point(b, 'i-adjective');
      expect(s.from).toBe(day);
      seen.push([day, s.next]);
      b = right(b, 'i-adjective', day);
      day = point(b, 'i-adjective').from;
    }
    expect(seen).toEqual([
      ['2026-12-27', 'gap'],
      ['2026-12-29', 'mend'],
      ['2027-01-03', 'turn'],
      ['2027-01-15', 'own'],
    ]);
  });

  it('counts nothing that was right minutes after it was shown, or with a hint', () => {
    const [b] = looked();
    expect(point(right(b, 'i-adjective', '2026-12-26'), 'i-adjective').sure).toBe(0);
    const hinted = right(b, 'i-adjective', '2026-12-27', { help: 'hint' });
    expect(point(hinted, 'i-adjective').sure).toBe(0);
  });

  it('counts a day once, however often it was tried', () => {
    const [b] = looked();
    const twice = right(right(b, 'i-adjective', '2026-12-27'), 'i-adjective', '2026-12-27');
    expect(point(twice, 'i-adjective').sure).toBe(1);
  });

  it('steps back by one when it was wrong, and leaves it when nobody could say', () => {
    const [b] = looked();
    const two = right(right(b, 'i-adjective', '2026-12-27'), 'i-adjective', '2026-12-29');
    expect(point(two, 'i-adjective').sure).toBe(2);
    expect(
      point(right(two, 'i-adjective', '2027-01-03', { right: false }), 'i-adjective').sure,
    ).toBe(1);
    expect(
      point(right(two, 'i-adjective', '2027-01-03', { right: null }), 'i-adjective').sure,
    ).toBe(2);
  });

  it('owes nothing after a month away', () => {
    const [b] = looked();
    expect(waiting(b, '2027-01-26')).toHaveLength(2);
  });

  it('knows the end of a month and of a year', () => {
    expect(dayAfter('2026-12-31', 1)).toBe('2027-01-01');
    expect(dayAfter('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('an exercise', () => {
  it('is first made from the learner’s own line, with everything else in it put right', () => {
    const [b] = looked();
    expect(ownDrill(b, point(b, 'i-adjective'))).toMatchObject({
      as: 'gap',
      line: '映画は面白＿。',
      answer: 'かったです',
    });
    expect(ownDrill(b, point(b, 'ni-de-place'))).toMatchObject({
      line: '駅のカフェ＿コーヒーを飲みました。',
      answer: 'で',
    });
  });

  it('is a line to mend when the slip was one word too many', () => {
    const [b] = looked('とても静かなです。', [slip('静かなです', '静かです', 'na-adjective')]);
    expect(ownDrill(b, point(b, 'na-adjective'))).toMatchObject({
      as: 'mend',
      line: 'とても静かなです。',
      answer: 'とても静かです。',
    });
  });

  it('takes the sentence and not its neighbours', () => {
    const [, page] = looked();
    expect(sentenceAt(page, 14)).toBe('映画は面白かったです。');
    expect(sentenceAt(page, 14, null)).toBe('映画は面白いでした。');
  });

  const raw = (v: object): string => JSON.stringify({ en: 'It was cold.', why: 'x', ...v });
  it('comes through when it can be solved', () => {
    const v = raw({ line: '昨日は寒__。', answer: 'かったです', others: ['かった', 3] });
    expect(passDrill(v, 'gap', 'i-adjective')).toMatchObject({
      line: '昨日は寒＿。',
      others: ['かった'],
      mine: false,
    });
  });

  it.each([
    ['no hole', 'gap', { line: '昨日は寒かったです。', answer: 'かったです' }],
    ['two holes', 'gap', { line: '昨日＿寒＿。', answer: 'は' }],
    ['no answer', 'gap', { line: '昨日は寒＿。' }],
    ['nothing to mend', 'mend', { line: '寒かったです。', answer: '寒かったです。' }],
    ['an answer in English', 'turn', { answer: 'It was cold.' }],
    ['no question', 'own', { line: '' }],
    ['a form it does not have', 'hear', { line: '寒＿。', answer: 'い' }],
  ] as const)('is thrown away with %s', (_, as, v) => {
    expect(passDrill(raw(v), as, 'i-adjective')).toBeNull();
  });
});

describe('a book from the first version', () => {
  it('opens with every page as it was, and lacks nothing', () => {
    const [b] = looked();
    const old = JSON.parse(JSON.stringify(b)) as Record<string, unknown> & Book;
    for (const k of ['notes', 'led', 'level']) delete old[k];
    for (const l of old.pages[0]!.looks as unknown as Record<string, unknown>[])
      for (const k of ['hintEn', 'point', 'again', 'stands']) delete l[k];
    const opened = parse(JSON.stringify(old))!;
    expect(opened).toMatchObject({ notes: [], led: true, level: 1 });
    expect(opened.pages[0]!.text).toBe(TEXT);
    expect(opened.pages[0]!.looks[0]).toMatchObject({
      quote: '面白いでした',
      point: 'other',
      again: null,
      stands: false,
    });
    const all: Record<string, string> = {};
    lay({ get: (k) => all[k] ?? null, set: (k, v) => void (all[k] = v) }, opened);
    expect(parse(all[KEY]!)).toEqual(opened);
  });
});
