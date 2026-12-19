// Encounter pairs: authored bilingual notes for two article-bound witnesses of one word.
// Pure data and functions. Articles, eligibility and cancellation are supplied by the caller.
import { makeOccurrence, resolveOccurrence } from './second-encounter.mjs';

const NOTES = [
  {
    "key": "street",
    "relation": "contrast",
    "title": [
      "まちの二つの書き方",
      "Two ways to write まち"
    ],
    "note": [
      "町は人の暮らす場所、街は店が並び、人が行き交う通りを思わせます。神戸の文では街が都市全体を指します。どちらも「まち」で、使い方が重なることもあります。",
      "町 often suggests a place where people live. 街 can bring its busy streets to mind. Here 街 takes in all of Kobe. Both read まち, and their uses overlap."
    ],
    "left": {
      "passage": "bunki-graded-n3-town",
      "quote": "先月、山の近くの町で古い石段を見つけた。",
      "nth": 0,
      "count": 1,
      "offset": 8,
      "surface": "町",
      "word": "町",
      "reading": "まち",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "戦間期から1970年代まで、神戸は日本で最大のインド人社会を抱える街だった。",
      "nth": 0,
      "count": 1,
      "offset": 33,
      "surface": "街",
      "word": "街",
      "reading": "まち",
      "level": "N2"
    }
  },
  {
    "key": "kitano",
    "relation": "reading",
    "title": [
      "街の前に何がある？",
      "What comes before 街?"
    ],
    "note": [
      "「異人館街」では「がい」まで続けて読みます。「街だった」の「街」は、一語で「まち」。",
      "Read 異人館街 as one stretch ending in がい. In 街だった, 街 stands alone and reads まち."
    ],
    "left": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "戦間期から1970年代まで、神戸は日本で最大のインド人社会を抱える街だった。",
      "nth": 0,
      "count": 1,
      "offset": 33,
      "surface": "街",
      "word": "街",
      "reading": "まち",
      "level": "N2"
    },
    "right": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "神戸・北野の異人館街の一角に、白く輝く大理石の寺院が建っている。",
      "nth": 0,
      "count": 1,
      "offset": 9,
      "surface": "街",
      "word": "街",
      "reading": "がい",
      "level": "N2"
    }
  },
  {
    "key": "townname",
    "relation": "reading",
    "title": [
      "地名の中の町",
      "Inside a place name"
    ],
    "note": [
      "「山の近くの町」では「まち」。神戸の地名「北野町」では「ちょう」と読みます。",
      "In the mountain passage, 町 is まち. In the Kobe place name 北野町, it is ちょう."
    ],
    "left": {
      "passage": "bunki-graded-n3-town",
      "quote": "先月、山の近くの町で古い石段を見つけた。",
      "nth": 0,
      "count": 1,
      "offset": 8,
      "surface": "町",
      "word": "町",
      "reading": "まち",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "大正時代、加工の技術を持つ真珠業者が北野町の周辺に集まった。",
      "nth": 0,
      "count": 1,
      "offset": 20,
      "surface": "町",
      "word": "町",
      "reading": "ちょう",
      "level": "N2"
    }
  },
  {
    "key": "bridge",
    "relation": "usage",
    "title": [
      "橋は何を結ぶ？",
      "What does the bridge join?"
    ],
    "note": [
      "川沿いでは、橋の下に看板があります。もう一つの橋が結ぶのは、異なる世界観です。",
      "A sign sits under one bridge by the river. The other bridge spans different ways of seeing the world."
    ],
    "left": {
      "passage": "bunki-graded-n3-river",
      "quote": "ある朝、橋の下に小さな看板を見つけた。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "橋",
      "word": "橋",
      "reading": "はし",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-essay-n2-creator-god",
      "quote": "異なる世界観の間に橋を架けるための手すりである。",
      "nth": 0,
      "count": 1,
      "offset": 9,
      "surface": "橋",
      "word": "橋",
      "reading": "はし",
      "level": "N2"
    }
  },
  {
    "key": "station",
    "relation": "usage",
    "title": [
      "駅で、駅の近くに",
      "At the station. Near the station."
    ],
    "note": [
      "駅で電車を待ちます。古本屋があるのは、駅の近くです。",
      "駅で tells us where someone waits. 駅の近くに tells us where the bookshop is."
    ],
    "left": {
      "passage": "bunki-graded-n5-station",
      "quote": "朝、私は駅で電車を待ちました。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "駅",
      "word": "駅",
      "reading": "えき",
      "level": "N5"
    },
    "right": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "駅の近くに、小さな古本屋があります。",
      "nth": 0,
      "count": 1,
      "offset": 0,
      "surface": "駅",
      "word": "駅",
      "reading": "えき",
      "level": "N4"
    }
  },
  {
    "key": "hear",
    "relation": "usage",
    "title": [
      "耳を傾ける？　質問する？",
      "Listening or asking?"
    ],
    "note": [
      "放送を最後まで聞いた人は、耳を傾けました。生徒の「聞いた」の前には、質問がそのまま入っています。",
      "One person listens to the entire announcement. The student asks a question. Look for を after the announcement and と after the quotation."
    ],
    "left": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "今日はまず、車内放送を最後まで聞いた。",
      "nth": 0,
      "count": 1,
      "offset": 15,
      "surface": "聞い",
      "word": "聞く",
      "reading": "きい",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-graded-n3-kojiki-book",
      "quote": "「では、書いてあることは本当に起きたのですか」と生徒が聞いた。",
      "nth": 0,
      "count": 1,
      "offset": 27,
      "surface": "聞い",
      "word": "聞く",
      "reading": "きい",
      "level": "N3"
    }
  },
  {
    "key": "write",
    "relation": "usage",
    "title": [
      "書いてある、書いて閉じた",
      "A notice and an action"
    ],
    "note": [
      "看板の文では、書かれた言葉が残っています。日記の文では、書いたあとで画面を閉じました。",
      "書いてある points to the words left on the sign. In the diary, 書いて leads to the next action, closing the screen."
    ],
    "left": {
      "passage": "bunki-graded-n3-river",
      "quote": "昔ここに渡し船があったと書いてある。",
      "nth": 0,
      "count": 1,
      "offset": 12,
      "surface": "書い",
      "word": "書く",
      "reading": "かい",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "そう書いて、画面を閉じた。",
      "nth": 0,
      "count": 1,
      "offset": 2,
      "surface": "書い",
      "word": "書く",
      "reading": "かい",
      "level": "N3"
    }
  },
  {
    "key": "rain",
    "relation": "usage",
    "title": [
      "雨の日、雨が降り出す",
      "A rainy day or the first drops?"
    ],
    "note": [
      "「雨の日」は、どんな日かを表します。「雨が降り出した」では、雨の始まりが分かります。",
      "雨の日 tells you what kind of day it was. 雨が降り出した catches the moment the rain started."
    ],
    "left": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "私は雨の日に、その店へ入りました。",
      "nth": 0,
      "count": 1,
      "offset": 2,
      "surface": "雨",
      "word": "雨",
      "reading": "あめ",
      "level": "N4"
    },
    "right": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "帰り道で雨が降り出した。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "雨",
      "word": "雨",
      "reading": "あめ",
      "level": "N3"
    }
  },
  {
    "key": "operate",
    "relation": "usage",
    "title": [
      "運営する、運営を担う",
      "Running the factory"
    ],
    "note": [
      "「工場を運営する」では、運営に「する」が続きます。「技術と運営を担う」では、運営が技術と並びます。",
      "In 工場を運営する, する turns 運営 into the action. In 技術と運営を担う, management is paired with technology."
    ],
    "left": {
      "passage": "bunki-read-n2-japan-us-chip-fab",
      "quote": "工場を運営するのは、半導体の生産を専門に行うグローバルファウンドリーズだ。",
      "nth": 0,
      "count": 1,
      "offset": 3,
      "surface": "運営",
      "word": "運営",
      "reading": "うんえい",
      "level": "N2"
    },
    "right": {
      "passage": "bunki-read-n2-japan-us-chip-fab",
      "quote": "資金は日本が出し、同社は技術と運営を担う。",
      "nth": 0,
      "count": 1,
      "offset": 15,
      "surface": "運営",
      "word": "運営",
      "reading": "うんえい",
      "level": "N2"
    }
  }
];

const MODES = new Set(['explore', 'after-attempt']);
const LEVELS = new Set(['N5', 'N4', 'N3', 'N2', 'N1']);
const IDENTITY = Object.freeze([
  'passage',
  'quote',
  'nth',
  'count',
  'offset',
  'surface',
  'word',
  'reading',
]);

const isObject = (value) => typeof value === 'object' && value !== null;
const aborted = (signal) => Boolean(signal?.aborted);

// Index and difficulty level are hints, not identity; the user's index is replaced with 0.
function withIndex(anchor) {
  return {
    passage: anchor.passage,
    quote: anchor.quote,
    nth: anchor.nth,
    count: anchor.count,
    offset: anchor.offset,
    surface: anchor.surface,
    word: anchor.word,
    reading: anchor.reading,
    level: anchor.level,
    index: 0,
  };
}

// Strict field equality keeps JSON types intact, so an untrusted origin cannot match by coercion.
function sameIdentity(anchor, side) {
  return IDENTITY.every((field) => anchor[field] === side[field]);
}

function bothEligible(eligible, source, target) {
  const sourceOkay = eligible(source) === true;
  const targetOkay = eligible(target) === true;
  return sourceOkay && targetOkay;
}

/** Candidate origins for a general reading, never evidence. Each still
 * needs the exact original and an independently admissible destination. */
export function readingStarts() {
  return NOTES.flatMap(({ left, right }) =>
    left.passage === right.passage ? [] : [withIndex(left), withIndex(right)]);
}

/** Other witnesses of this exact occurrence, in authored order, without titles or notes. */
export function partnerHints(origin, mode) {
  try {
    if (!MODES.has(mode) || !isObject(origin)) return [];
    const hints = [];
    for (const note of NOTES) {
      if (sameIdentity(origin, note.left)) {
        hints.push({ key: note.key, passage: note.right.passage });
      } else if (sameIdentity(origin, note.right)) {
        hints.push({ key: note.key, passage: note.left.passage });
      }
    }
    return hints;
  } catch {
    return [];
  }
}

/** The pair for one key, or null when either witness is absent, stale or no longer eligible. */
export async function readPair(key, options) {
  try {
    const { origin, mode, eligible, loadArticle, signal } = options ?? {};
    if (!MODES.has(mode) || !isObject(origin)) return null;
    const note = NOTES.find((entry) => entry.key === key);
    if (note === undefined) return null;

    let source;
    let target;
    if (sameIdentity(origin, note.left)) {
      source = note.left;
      target = note.right;
    } else if (sameIdentity(origin, note.right)) {
      source = note.right;
      target = note.left;
    } else {
      return null;
    }

    if (typeof eligible !== 'function' || typeof loadArticle !== 'function') return null;
    if (aborted(signal)) return null;
    if (!bothEligible(eligible, source.passage, target.passage)) return null;
    if (aborted(signal)) return null;

    const articles = new Map();
    for (const id of new Set([source.passage, target.passage])) {
      const article = await loadArticle(id, { signal });
      if (aborted(signal)) return null;
      articles.set(id, article);
    }

    if (!bothEligible(eligible, source.passage, target.passage)) return null;
    if (aborted(signal)) return null;

    const sourceArticle = articles.get(source.passage);
    const targetArticle = articles.get(target.passage);
    // resolveOccurrence proves the full witness still exists; the index is then read from the source.
    const sourceIndex = resolveOccurrence(sourceArticle, withIndex(origin));
    if (sourceIndex === null) return null;
    const targetIndex = resolveOccurrence(targetArticle, withIndex(target));
    if (targetIndex === null) return null;

    const originOccurrence = makeOccurrence(sourceArticle, sourceIndex);
    const targetOccurrence = makeOccurrence(targetArticle, targetIndex);
    if (originOccurrence === null || targetOccurrence === null) return null;

    return {
      key: note.key,
      relation: note.relation,
      origin: originOccurrence,
      target: targetOccurrence,
      title: [...note.title],
      note: [...note.note],
    };
  } catch {
    return null;
  }
}
