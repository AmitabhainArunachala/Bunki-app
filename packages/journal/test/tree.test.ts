import { describe, expect, it } from 'vitest';
import { parts, passBranches, putRight, rest, words } from '../src/index';

const tea = {
  ja: '駅でお茶を飲みました。',
  reading: 'えきでおちゃをのみました。',
  en: 'I had tea.',
};
const LINES = [
  '?|何をしましたか。|What did you do?',
  '!|カフェに|カフェで|ni-de-place|An action happens で.',
  '1|本を読みました。|ほんをよみました。|I read a book.',
  '2|駅でお茶を飲みました。|えきでおちゃをのみました。|I had tea at the station.',
  '1|映画を見ました。|eiga|I saw a film.',
  '>2|とても楽しかったです。|とてもたのしかったです。|It was fun.',
  '>9|帰りました。|かえりました。|I went home.',
].join('\n');
const PAGE = 'カフェにコーヒーを飲みました。';

describe('typing along a piece', () => {
  it('knows how each kanji is typed', () => {
    expect(parts(tea).map((p) => p.kana)).toEqual([
      'えき',
      'でお',
      'ちゃ',
      'を',
      'の',
      'みました。',
    ]);
    expect(
      parts({ ...tea, reading: 'ちがう' })
        .map((p) => p.kana)
        .join(''),
    ).toBe(tea.ja);
  });

  it.each([
    ['', '駅でお茶を飲みました。'],
    ['駅で', 'お茶を飲みました。'],
    ['え', 'きでお茶を飲みました。'],
    ['えきでおちゃ', 'を飲みました。'],
    ['エキデ', 'お茶を飲みました。'],
    ['駅でお茶をn', 'みました。'],
    ['駅でお茶を飲みました。', ''],
    ['駅へ', null],
    ['家', null],
    ['駅でお茶を飲みました。そ', null],
  ])('after %s there is still to come: %s', (typed, left) => {
    expect(rest(tea, typed)).toBe(left);
  });
});

describe('the choices out of the model’s hand', () => {
  it('takes them line by line, each with where it leads', () => {
    const b = passBranches(LINES, PAGE, true);
    expect(b.question).toEqual({ ja: '何をしましたか。', en: 'What did you do?' });
    expect(b.mend).toMatchObject({ quote: 'カフェに', better: 'カフェで', point: 'ni-de-place' });
    expect(b.choices.map((c) => [c.level, c.ja, c.then.length])).toEqual([
      [1, '本を読みました。', 0],
      [2, '駅でお茶を飲みました。', 1],
      [1, '映画を見ました。', 0],
    ]);
    // a reading that is none is left out, the piece stays
    expect(b.choices[2]?.reading).toBe('');
  });

  it('shows no line before it is whole', () => {
    const half = LINES.slice(0, LINES.indexOf('|I read'));
    expect(passBranches(half, PAGE, false).choices).toEqual([]);
    expect(passBranches(half, PAGE, false).mend).not.toBeNull();
  });

  it('leaves out what is no choice', () => {
    const bad = [
      '!|パンに|パンで|x|not on the page',
      '1|Hello|hello|English',
      `1|${'長'.repeat(41)}|なが|too long`,
      '1|味噌汁です。|みそしるです。|miso soup',
      '2|みそ汁です。|みそしるです。|the same again',
      '1|飲みました。|のみました。|stands there already',
      '4|水|みず|no such level',
      '1|水',
    ].join('\n');
    const b = passBranches(bad, PAGE, true);
    expect(b.mend).toBeNull();
    expect(b.choices.map((c) => c.ja)).toEqual(['味噌汁です。']);
  });

  it('goes on from an unfinished sentence without saying it twice', () => {
    const b = passBranches('1|今朝、パンを食べました。|けさ、|I ate bread.', '寒い。今朝、', true);
    expect(b.choices[0]?.ja).toBe('パンを食べました。');
  });

  it('puts no comma after を', () => {
    const [c] = passBranches('2|ご飯と卵を、|ごはんとたまごを、|rice and eggs', '', true).choices;
    expect(c && [c.ja, rest(c, 'ごはんとたまごを')]).toEqual(['ご飯と卵を', '']);
  });

  it('puts a slip right where it was written last', () => {
    const m = { quote: 'を会', better: 'に会', why: '', point: 'other' as const };
    expect(putRight('友を会い、母を会う', m)).toEqual({ text: '友を会い、母に会う', at: 6 });
    expect(putRight('何もない', m)).toBeNull();
  });
});

describe('what is asked for the choices', () => {
  const ask = {
    kind: 'lead',
    page: PAGE,
    question: null,
    asked: [],
    level: 1,
    weave: null,
    used: [],
    typed: false,
  } as const;
  it('asks for a question only when there is none, and for a slip only in typed words', () => {
    const said = words({ ...ask, asked: [], used: [] });
    expect(said).toContain('?|');
    expect(said).not.toContain('!|');
    const next = words({ ...ask, question: 'どこ？', asked: [], used: ['水'], typed: true });
    expect(next).not.toContain('?|');
    expect(next).toContain('!|');
    expect(next).toContain('水');
  });
});
