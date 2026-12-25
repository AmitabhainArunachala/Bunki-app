import { describe, expect, it } from 'vitest';
import {
  createBox,
  file,
  KEPT,
  mayOf,
  noCards,
  page,
  podcast,
  proveBox,
  video,
  type Catch,
  type Recording,
  type Rail,
} from '../../src/outside';

const rail = (by: Rail['by']): Rail => ({
  source: 'talk:asa@1',
  by,
  lines: [
    { from: 0, to: 4_000, text: 'おはようございます。', words: [] },
    { from: 4_000, to: 9_000, text: '今日は橋を', words: [] },
    { from: 9_000, to: 13_000, text: '渡ります。', words: [{ at: [0, 2], on: null }] },
    { from: 13_000, to: 18_000, text: 'いい天気ですね。', words: [] },
  ],
});
const heard = (by: Rail['by'], more: Partial<Recording> = {}): Recording => ({
  ref: 'talk:asa@1',
  title: 'Morning walk',
  address: 'https://example.org/asa.mp3',
  rail: rail(by),
  ...more,
});
const press = { id: 'm:1', at: 1_000, second: 10_000, word: '渡る' };

describe('outside: the four adapters', () => {
  it('podcast: the whole sentence under the mark, as a Place with its second', () => {
    const got = podcast.press(heard('our ear', { readable: true }), press);
    expect(got.catch.line).toBe('今日は橋を\n渡ります。');
    expect(got.place?.cue).toEqual([4_000, 13_000]);
    expect(got.place?.range).toEqual([11, 22]);
    expect(
      rail('our ear')
        .lines.map((l) => l.text)
        .join('\n')
        .slice(11, 22),
    ).toBe(got.place?.surface);
    expect(got.catch.sure).toBe('heard');
    expect(got.catch.sound).toBe('talk:asa@1');
  });

  it('podcast whose server lets no page read the file: plays there, no sound kept', () => {
    const got = podcast.press(heard('maker'), press);
    expect(got.catch.source.may).toBe('play it there');
    expect(got.catch.sound).toBeUndefined();
    expect(got.catch.sure).toBe('checked');
  });

  it('podcast without words says nothing yet and keeps the place', () => {
    const got = podcast.press(heard('our ear', { rail: undefined as unknown as Rail }), press);
    expect(got.catch).toMatchObject({ sure: 'nothing yet', from: 0, to: 13_000 });
    expect(got.catch.line).toBeUndefined();
  });

  it('video: twelve seconds before to three after, never a sound, a line only from the maker or the learner', () => {
    const ours = video.press(heard('our ear'), press);
    expect(ours.catch).toMatchObject({ from: 0, to: 13_000, sure: 'nothing yet' });
    expect(ours.catch.line).toBeUndefined();
    expect(ours.catch.sound).toBeUndefined();
    expect(
      video.press(heard('our ear'), { ...press, typed: '橋を渡ります。' }).catch,
    ).toMatchObject({
      line: '橋を渡ります。',
      sure: 'heard',
    });
    const makers = video.press(heard('maker'), press);
    expect(makers.catch.sure).toBe('checked');
    expect(makers.place?.cue).toEqual([0, 13_000]);
  });

  it('file of your own: checked, and the sound may be kept', () => {
    const got = file.press(heard('file'), press);
    expect(got.catch).toMatchObject({ door: 'file', sure: 'checked', sound: 'talk:asa@1' });
    expect(got.catch.source.may).toBe('keep the sound');
  });

  it('page: the whole sentence, the address with the line in it, the clock when there is one', () => {
    const pg = {
      ref: 'page:news@1' as const,
      title: 'News',
      address: 'https://example.org/n#top',
    };
    const got = page.press(
      { ...pg, shown: ['前の文。', '川を', '渡った。'], clock: 60_000 },
      { id: 'c:1', at: 5 },
    );
    expect(got.catch.line).toBe('川を渡った。');
    expect(got.catch.source.address).toBe(
      `https://example.org/n#:~:text=${encodeURIComponent('川を渡った。')}`,
    );
    expect(got.place?.cue).toEqual([48_000, 63_000]);
    // the lines shown are the text, and the sentence stands behind the one before it
    expect(got.place).toMatchObject({ range: [4, 10], surface: '川を渡った。' });
    expect(page.press({ ...pg, shown: [] }, { id: 'c:2', at: 6 }).catch.sure).toBe('nothing yet');
  });

  it('locked films: the plug is off, says so in both languages, and keeps title, minute and your line only', () => {
    const got = page.press(
      {
        ref: 'page:film@1',
        title: 'A film',
        address: 'https://www.netflix.com/watch/1',
        shown: ['見える行。'],
      },
      { id: 'c:3', at: 7, second: 120_000, typed: 'もう帰ろう。' },
    );
    expect(got.off?.en).toMatch(/off/);
    expect(got.off?.ja).toMatch(/プラグ/);
    expect(got.catch).toEqual({
      id: 'c:3',
      at: 7,
      door: 'typed',
      source: { title: 'A film', may: 'name it only' },
      sure: 'heard',
      from: 120_000,
      line: 'もう帰ろう。',
    });
    expect(got.place).toBeUndefined();
  });
});

describe('outside: the box', () => {
  it('keeps every law', () => {
    for (const v of proveBox((cards) => createBox({ cards })))
      expect(v, v.law).toMatchObject({ holds: true });
  });

  it('broken on purpose: a box that takes every press for a new line is caught', () => {
    const broken = proveBox((cards) => createBox({ cards, same: () => false }));
    expect(broken.find((v) => v.law === 'the same line is caught once')?.holds).toBe(false);
  });

  it('broken on purpose: a box that holds twenty-one is caught', () => {
    const broken = proveBox((cards) => createBox({ cards, holds: 21 }));
    expect(broken.filter((v) => !v.holds).map((v) => v.law)).toEqual([
      'the box holds twenty',
      'the oldest falls asleep and can still be found',
    ]);
  });

  it('two presses on two devices over the same seconds are one catch, with the second way in noted', () => {
    const box = createBox({ cards: noCards });
    const a = podcast.press(heard('our ear'), press).catch;
    const b: Catch = {
      ...podcast.press(heard('our ear'), { ...press, id: 'p:9', at: 2_000, second: 12_000 }).catch,
      door: 'phone',
    };
    expect(box.put(a).as).toBe('new');
    expect(box.put(b)).toMatchObject({
      as: 'joined',
      kept: { id: 'm:1', also: [{ door: 'phone', at: 2_000 }] },
    });
    expect(box.put(b).as).toBe('same');
    expect(box.all()).toHaveLength(1);
  });

  it('the source decides what may be kept', () => {
    expect(mayOf({ door: 'youtube', readable: true })).toBe('play it there');
    expect(mayOf({ door: 'chrome', locked: true })).toBe('name it only');
    expect(mayOf({ door: 'other-ai' })).toBe('name it only');
    for (const says of Object.values(KEPT)) expect(says.en && says.ja).toBeTruthy();
  });
});

describe('outside: what is still open', () => {
  it.todo('step 0.3: one podcast with the one key, from the maker\u2019s own address');
  it.todo(
    'step 5: the box is kept in the record\u2019s list beside the engine, so that a caught line cannot get lost',
  );
  it.todo(
    'step 5: the card door is the study ring\u2019s own door for new cards, with the day\u2019s number',
  );
  it.todo('step 5: the key that can only add, for the phone\u2019s button and the plug');
  it.todo('step 5: the clip of 15, 30 or 40 seconds, cut on the device from the one copy');
  it.todo('step 5: the reading check of the desk in place of readsWell');
  it.todo(
    'step 5: wrap prototypes/corridor/source-inbox.mjs so that saved links and pasted transcripts come in as catches',
  );
  it.todo('step 5: the phone\u2019s side button, one line and no second');
  it.todo(
    'step 5: adapters as data from our address, and three presses without a line report themselves',
  );
  it.todo('step 5: the doors for other AIs, shut until opened, proposals wait for a yes');
  it.todo('step 5: Anki decks in and out, every deck treated as hostile');
  it.todo(
    'step 5: a checked catch that joins a waiting one of the same line lifts it out of the waiting',
  );
  it.todo(
    'step 5: the list of pages where the plug stays off comes as data and knows every address of a locked service',
  );
  it.todo('step 6: the stream reads catches for the line under each film');
});
