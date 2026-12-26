import { describe, expect, it } from 'vitest';
import { marked, passBranches, putRight, rest, word, words, type Part } from '../src/index';

const cut = (text: string) => ({ ja: '', parts: marked(text)!, en: '' });
const over = (parts: Part[]): string[] =>
  parts.filter((p) => p.kana !== p.ja).map((p) => `${p.ja} ${p.kana}`);
const tea = cut('駅[えき]でお茶[ちゃ]を飲[の]みました。');
const LINES = [
  '?|何をしましたか。|What did you do?',
  '!|カフェに|カフェで|ni-de-place|An action happens で.',
  '1|本[ほん]を読[よ]みました。|I read a book.',
  '2|駅[えき]でお茶[ちゃ]を飲[の]みました。|I had tea at the station.',
  '1|映画を見[み]ました。|I saw a film.',
  '>2|とても楽[たの]しかったです。|It was fun.',
  '>9|帰[かえ]りました。|I went home.',
].join('\n');
const PAGE = 'カフェにコーヒーを飲みました。';

describe('a reading given to a whole word with kana inside it', () => {
  const over = (text: string) =>
    marked(text)?.map((p) => (p.ja === p.kana ? p.ja : `${p.ja}=${p.kana}`));
  it('is shared out among its kanji where that can be done in one way only', () => {
    expect(over('買い物[かいもの]に行[い]く')).toEqual([
      '買=か',
      'い',
      '物=もの',
      'に',
      '行=い',
      'く',
    ]);
    expect(over('お買い物[おかいもの]')).toEqual(['お', '買=か', 'い', '物=もの']);
    expect(over('食べ物[たべもの]')).toEqual(['食=た', 'べ', '物=もの']);
  });
  it('is left out where there are two ways', () => {
    expect(over('生い火[おいいひ]')).toEqual(['生', 'い', '火']);
  });
  it('stays where it is when the word before it only lacks its own', () => {
    expect(over('昨日は友達[ともだち]と')).toEqual(['昨日', 'は', '友達=ともだち', 'と']);
  });
});

describe('the small readings over the kanji', () => {
  // each of these has a kana between the kanji that also stands in a reading
  it.each([
    [
      '午後[ごご]、友達[ともだち]と川[かわ]まで歩[ある]きました。',
      ['午後 ごご', '友達 ともだち', '川 かわ', '歩 ある'],
    ],
    ['一人[ひとり]で人気[にんき]の店[みせ]', ['一人 ひとり', '人気 にんき', '店 みせ']],
    ['友達[ともだち]と図書館[としょかん]', ['友達 ともだち', '図書館 としょかん']],
    ['今日[きょう]は母[はは]と花[はな]を', ['今日 きょう', '母 はは', '花 はな']],
    ['一時間[いちじかん]話[はな]しました', ['一時間 いちじかん', '話 はな']],
  ])('%s: each over its own', (text, readings) => {
    expect(over(marked(text)!)).toEqual(readings);
  });

  it('has none rather than a guess', () => {
    expect(over(marked('午後、友達[ともだち]と')!)).toEqual(['友達 ともだち']);
    expect(over(marked('お茶[おちゃ]です')!)).toEqual([]);
    expect(over(marked('母[はは]と友[とも]')!)).toEqual(['母 はは', '友 とも']);
    for (const bad of ['食べ[たべ]ました', '川[kawa]', '川[かわ', '川[]'])
      expect(marked(bad), bad).toBeNull();
    // our own words come with one reading for the whole
    expect(over(word('駅', 'えき', '').parts)).toEqual(['駅 えき']);
    expect(over(word('午後、友達と', 'ごご、ともだちと', '').parts)).toEqual([]);
  });
});

describe('typing along a piece', () => {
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
    // without a reading of its own a word has none
    expect(over(b.choices[2]!.parts)).toEqual(['見 み']);
  });

  it('shows no line before it is whole', () => {
    const half = LINES.slice(0, LINES.indexOf('|I read'));
    expect(passBranches(half, PAGE, false).choices).toEqual([]);
    expect(passBranches(half, PAGE, false).mend).not.toBeNull();
  });

  it('leaves out what is no choice', () => {
    const bad = [
      '!|パンに|パンで|x|not on the page',
      '1|Hello|English',
      `1|${'長'.repeat(41)}|too long`,
      '1|味噌汁[みそしる]です。|miso soup',
      '2|みそ汁[しる]です。|the same again',
      '1|飲[の]みました。|stands there already',
      '1|食べ[たべ]ました。|a reading behind kana',
      '4|水[みず]|no such level',
      '1|水',
    ].join('\n');
    const b = passBranches(bad, PAGE, true);
    expect(b.mend).toBeNull();
    expect(b.choices.map((c) => c.ja)).toEqual(['味噌汁です。']);
  });

  it('goes on from an unfinished sentence without saying it twice', () => {
    const b = passBranches('1|今朝[けさ]、パンを食[た]べました。|I ate.', '寒い。今朝、', true);
    expect(b.choices[0]?.ja).toBe('パンを食べました。');
    expect(over(b.choices[0]!.parts)).toEqual(['食 た']);
  });

  it('puts no comma after を', () => {
    const [c] = passBranches('2|ご飯[はん]と卵[たまご]を、|rice and eggs', '', true).choices;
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
    again: [],
    middle: 2,
  } as const;
  it('asks for a question only when there is none, and for a slip only in typed words', () => {
    const said = words({ ...ask, asked: [], used: [], again: [] });
    expect(said).toContain('?|');
    expect(said).not.toContain('!|');
    const next = words({
      ...ask,
      question: 'どこ？',
      asked: [],
      used: ['水'],
      again: [],
      typed: true,
    });
    expect(next).not.toContain('?|');
    expect(next).toContain('!|');
    expect(next).toContain('水');
  });
});
