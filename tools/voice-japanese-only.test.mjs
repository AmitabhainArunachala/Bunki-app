/** M14: spoken audio is Japanese only. English made of short words ("So you can say 昨日は…") used to be sent whole,
 * because the voice kept every Latin word of up to three letters. What a Japanese voice says as Japanese (NHK, JR, km,
 * Wi-Fi, iPS細胞, a number and its unit) stays as it was. No browser. */
import { describe, expect, it } from 'vitest';
import { parseTurn, voiceText } from '../prototypes/corridor/speak-core.mjs';
import {
  spokenSentences,
  spokenText,
  unspokenRanges,
} from '../prototypes/corridor/modules/voice-seam.mjs';

describe('short English is not voiced', () => {
  it.each([
    ['So you can say 昨日は雨でした。', '昨日は雨でした。'],
    ['Yes, you can say 昨日は雨でした。', '昨日は雨でした。'],
    ['Oh, no! 昨日は雨でした。', '昨日は雨でした。'],
    ['So 昨日は雨でした。', '昨日は雨でした。'],
    ['It is a 猫です。', '猫です。'],
    ["I'm a 学生です。", '学生です。'],
    ['Go to 図書館に行きます。', '図書館に行きます。'],
    ['昨日は雨でした is how to say it.', '昨日は雨でした'],
    ['事務局長（en:Gianni Infantino）が当選しました。', '事務局長が当選しました。'],
  ])('%s', (line, said) => {
    expect(spokenText(line)).toBe(said);
    expect(spokenSentences(line).map((one) => one.text)).not.toContainEqual(
      expect.stringMatching(/[a-z]/u),
    );
  });

  it('a line of English about one particle is not read at all', () => {
    expect(spokenText('So you can use は')).toBe('');
  });

  it('the read-along light leaves the same words alone', () => {
    expect(unspokenRanges('So you can say 昨日は雨でした。')).toEqual([[0, 14]]);
  });
});

describe('what a Japanese voice says as Japanese stays exactly as it stands', () => {
  it('keeps abbreviation boundaries when tutor tokens omit spaces around readings', () => {
    const text = 'NHK NEWS では今日の話題を放送します。';
    const tokens = [
      { s: 'NHK' },
      { s: 'NEWS' },
      { s: 'では' },
      { s: '今日', r: 'きょう' },
      { s: 'の話題を放送します。' },
    ];
    const { reply } = parseTurn({ reply: { text, tokens } });
    expect(reply.text).toBe(text);
    expect(spokenText(voiceText(reply.tokens, reply.text))).toBe(
      'NHK NEWS ではきょうの話題を放送します。',
    );
  });

  it('applies each reading at its own position across spaces and supplementary characters', () => {
    const text = '𠮷野さんの年　令和8年です。';
    const tokens = [
      { s: '𠮷野さんの' },
      { s: '年', r: 'とし' },
      { s: '令和8' },
      { s: '年', r: 'ねん' },
      { s: 'です。' },
    ];
    expect(voiceText(tokens, text)).toBe('𠮷野さんのとし　令和8ねんです。');
  });

  it.each([
    'NHKとJRのニュースを見ました。',
    'NHK、JR、KDDIの三つの会社の人たちが昨日東京の大きな会場に集まりました。',
    '家から駅まで5 km歩きました。',
    '家から駅まで5km歩きました。',
    '机の幅は10 cmで、高さは3 mmだけ違います。',
    'cm, mm, km の違いを先生に聞きました。',
    '昼食は500 kcalくらいだと思います。',
    '新しい家でWi-Fiを使っています。',
    '駅でWi-Fi 6を使えるようになりました。',
    '大学でiPS細胞の研究をしています。',
    'コンビニでau PAYを使って払いました。',
    '会社でMac OSを使っています。',
    '私の会社はB to B企業です。',
    '最後にQ and Aの時間があります。',
    'Tシャツを着て、ビタミンCを飲みました。',
    '世界保健機関（WHO）は昨日発表しました。',
    'Pokémon GOをしながら歩いてはいけません。',
  ])('%s', (line) => {
    expect(spokenText(line)).toBe(line);
    expect(unspokenRanges(line)).toEqual([]);
  });
});
