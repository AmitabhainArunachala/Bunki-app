// What Bunki's own dictionary already knows about a word. Nothing here is copied into the library.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO, kanjiOf } from './store.mjs';

const DATA = join(REPO, 'prototypes/corridor/data');
const cache = new Map();
const json = (path) => {
  if (!cache.has(path)) cache.set(path, JSON.parse(readFileSync(join(DATA, path), 'utf8')));
  return cache.get(path);
};

/** The word list the sky is drawn from: [word, reading, gloss, level, kanji places]. */
export const skyWords = () => json('share_alike/sky.json').words;

function guide(word) {
  const dir = join(DATA, 'proprietary_safe/word-guide');
  if (!existsSync(dir)) return null;
  for (const file of readdirSync(dir)) {
    const hit = json(`proprietary_safe/word-guide/${file}`).words?.[word];
    if (hit) return hit;
  }
  return null;
}

function sentences(word, limit = 6) {
  const found = [];
  for (const pool of ['original', 'proprietary_safe', 'share_alike']) {
    const data = json(`${pool}/sky-context.json`);
    for (const [id, article, ja, en] of data.sentences)
      if (ja.includes(word) && ja.length <= 42) {
        const from = data.articles.find((row) => row[0] === article);
        found.push({ id, ja, en, from: from ? from[5] : 'example bank', pool });
      }
  }
  return { total: found.length, best: found.sort((a, b) => a.ja.length - b.ja.length).slice(0, limit) };
}

export function wordFacts(word) {
  const dict = json('share_alike/dict.json').words[word];
  const sky = skyWords().find((row) => row[0].split('; ').includes(word));
  const kanji = json('share_alike/kanji.json').kanji;
  const chars = kanjiOf(word);
  const usage = guide(word);
  return {
    word,
    reading: dict?.r ?? sky?.[1] ?? null,
    meanings: dict?.m ?? (sky?.[2] ? [sky[2]] : []),
    kind: dict?.p ?? null,
    level: dict?.jlpt ?? (sky?.[3] ? `N${sky[3]}` : null),
    inSky: Boolean(sky),
    kanji: chars.map((c) => {
      const k = kanji[c];
      const words = skyWords()
        .filter((row) => row[0].includes(c) && row[0] !== word)
        .slice(0, 9)
        .map((row) => `${row[0]} ${row[2].split(/[,;]/u)[0]}`);
      return k
        ? { c, on: k.on, kun: k.kun, means: k.m, parts: k.parts, strokes: k.st, words }
        : { c, words };
    }),
    usage: usage?.map(([reading, advice, phrases, near]) => ({
      reading,
      advice,
      phrases: (phrases ?? []).map(([ja, kana, en]) => `${ja} (${kana}) ${en}`),
      near: (near ?? []).map(([w, r, why]) => `${w} (${r}) ${why}`),
    })),
    sentences: sentences(word),
  };
}
