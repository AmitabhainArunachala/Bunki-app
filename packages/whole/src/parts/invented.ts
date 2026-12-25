/** What an invented learner finds here until the desk's shelves and the app's dictionary are joined. Every line was
 *  written for this scaffold; the entries have numbers no dictionary gives out. */
import { exactPlace, pieceRange } from '../core/place';
import type { Edition, Line, Place, Target, Words } from '../core/types';
import { findWord, sentenceRound, wordId } from '../words/index';
import type { Dictionary, Entry } from '../words/index';

interface Linked {
  on: Target;
  label: string;
}
/** What stands on the page of a word or a sign. */
export interface PageEntry {
  on: Target;
  am: { head: string; reading?: string; en: string; ja: string };
  like?: readonly Linked[];
  livesIn?: readonly { line: string; place: Place }[];
}

const ENTRIES: readonly [seq: string, spelling: string, reading: string, en: string, ja: string][] =
  [
    ['9000001', '雨', 'あめ', 'rain', '空から降ってくる水'],
    ['9000002', '朝', 'あさ', 'morning', '一日の始まりのころ'],
    ['9000003', '橋', 'はし', 'bridge', '川などの上を渡るための道'],
    ['9000004', '茶店', 'ちゃみせ', 'tea stand', 'お茶を飲んで休む店'],
    ['9000005', '窓', 'まど', 'window', '部屋に光や風を入れるところ'],
    ['9000006', 'お茶', 'おちゃ', 'tea', '茶の葉で作る飲み物'],
    ['9000007', '端', 'はし', 'edge', '物の、いちばん外に近いところ'],
    ['9000008', '渡る', 'わたる', 'to cross', '間を越えて、向こう側へ行く'],
    ['9000009', '傘', 'かさ', 'umbrella', '雨の日に、頭の上に広げるもの'],
    ['9000010', '庭', 'にわ', 'garden', '家のそばの、木や花がある場所'],
    ['9000011', '履物', 'はきもの', 'footwear', '足にはくもの'],
    ['9000012', '大工', 'だいく', 'carpenter', '木で家を建てる人'],
    ['9000013', '鉋', 'かんな', 'plane, for wood', '木を削って平らにする道具'],
    ['9000014', '鮭', 'さけ', 'salmon', '川で生まれて、海で育つ魚'],
  ];
const SIGNS: readonly [sign: string, reading: string, en: string, ja: string][] = [
  ['一', 'いち', 'one', '数の始まり'],
  ['二', 'に', 'two', '一の次の数'],
  ['端', 'はし', 'edge', '物の、いちばん外に近いところ'],
];
/** pairs that sound or look alike, each named from both sides */
const ALIKE: readonly [string, string][] = [['橋', '端']];

const entryOf = (spelling: string): Entry => {
  const row = ENTRIES.find((one) => one[1] === spelling);
  if (!row) throw new RangeError(`no invented entry is written ${spelling}`);
  return { seq: row[0], spelling: row[1], reading: row[2], senses: [row[3]] };
};
export const inventedWord = (spelling: string): Extract<Target, { kind: 'word' }> => ({
  kind: 'word',
  id: wordId(entryOf(spelling)),
});

export const inventedDictionary: Dictionary = {
  entries: (spelling) => ENTRIES.filter((row) => row[1] === spelling).map((row) => entryOf(row[1])),
};

const linked = (spelling: string): Linked => ({ on: inventedWord(spelling), label: spelling });

/** the pages of the invented words and signs, by their names; a story's words also show the line they live in */
export function inventedPages(story: Edition): Map<string, PageEntry> {
  const pages = new Map<string, PageEntry>();
  for (const [, head, reading, en, ja] of ENTRIES) {
    const on = inventedWord(head);
    const like = ALIKE.flatMap(([a, b]) =>
      a === head ? [linked(b)] : b === head ? [linked(a)] : [],
    );
    pages.set(on.id, {
      on,
      am: { head, reading, en, ja },
      ...(like.length > 0 ? { like } : {}),
      ...livesIn(story, head),
    });
  }
  for (const [head, reading, en, ja] of SIGNS)
    pages.set(`kanji:${head}`, {
      on: { kind: 'kanji', id: `kanji:${head}` },
      am: { head, reading, en, ja },
    });
  return pages;
}

function livesIn(story: Edition, head: string): Pick<PageEntry, 'livesIn'> {
  const at = story.text.indexOf(head);
  const found = at < 0 ? null : exactPlace(story, [at, at + head.length]);
  return found?.ok
    ? { livesIn: [{ line: sentenceRound(story.text, at), place: found.place }] }
    : {};
}

/** An invented story in the pieces a cut makes of it. 橋 stands in it twice, so the exact place has something to prove. */
const PIECES =
  '雨|の|朝|、|橋|の|そば|に|小さな|茶店|が|あり|ました|。|窓|を|開ける|と|、|お茶|の|香り|が|し|ました|。|この|橋|を|渡る|人|は|、|みんな|ここ|で|休み|ます|。'.split(
    '|',
  );
export const STORY = { source: 'story:invented-bridge@1', text: PIECES.join('') } as const;
export const storyWords = (): [number, number][] =>
  PIECES.flatMap((piece, n) => {
    const range = /^[、。]$/u.test(piece) ? null : pieceRange(STORY.text, PIECES, n);
    return range ? [range] : [];
  });

/** the words behind a touched piece; null when nobody has an entry for it */
export function inventedFind(surface: string): Target | null {
  const found = findWord(inventedDictionary, { spelling: surface });
  if (found.state === 'sure') return found.target;
  // one sign without an entry of its own is still a sign somebody can look at
  return SIGNS.some(([sign]) => sign === surface)
    ? { kind: 'kanji', id: `kanji:${surface}` }
    : null;
}

export const inventedSky = ENTRIES.slice(0, 8).map(([, spelling, , en], i) => ({
  sky: `w:${i + 1}` as const,
  on: inventedWord(spelling),
  label: { en, ja: spelling },
}));

/** the words the study engine's stand-in asks for, with what is asked and what else could be meant */
export const inventedCards = ['橋', '窓', 'お茶', '渡る'].map((spelling) => {
  const row = ENTRIES.find((one) => one[1] === spelling);
  const others = ENTRIES.filter((one) => one[1] !== spelling).slice(-2);
  const meaning = (one: (typeof ENTRIES)[number]): Words => ({ en: one[3], ja: one[4] });
  return {
    on: inventedWord(spelling),
    head: spelling,
    right: meaning(row as (typeof ENTRIES)[number]),
    wrong: others.map(meaning),
  };
});

/** what the small fast one says until there is one */
export const inventedLine: Line = {
  id: 'line:invented-yesterday',
  ja: 'きのうは何をしましたか。',
  reading: 'きのうはなにをしましたか。',
  en: 'What did you do yesterday?',
  rests: [],
};
