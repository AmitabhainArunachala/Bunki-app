import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPublicExamples } from '../../prototypes/corridor/modules/public-examples.mjs';
import { createLearningMap } from '../../prototypes/corridor/modules/learning-map.mjs';
import { makeQuestion } from '../../prototypes/corridor/modules/learning-room.mjs';
import { otherReadings } from '../../prototypes/corridor/data/share_alike/other-readings.mjs';

const folder = new URL('../../prototypes/corridor/', import.meta.url);
const read = (path) => readFileSync(new URL(path, folder));
const data = (file) => JSON.parse(read('data/share_alike/' + file + '.json'));
const dict = data('dict').words,
  kanji = data('kanji').kanji,
  alternates = data('words').words;
const words = Object.keys(dict)
  .filter((w) => dict[w].k?.length)
  .sort((a, b) => (Number(dict[b].jlpt?.slice(1)) || 0) - (Number(dict[a].jlpt?.slice(1)) || 0));
const word = (w) => dict[w] && { ...dict[w], readings: String(alternates[w]?.r || '').split('; ') };
const others = (w) =>
  otherReadings[w] === '' ? null : (otherReadings[w] || '').split(' ').filter(Boolean);
const local = async (path) => {
  assert(/^data\/[\w./-]+$/.test(path) && !path.includes('..'));
  return new Response(read(path));
};

// A fixed bank-only environment. No passage, personal library, network or fallback sentence.
export async function corpus() {
  const desk = createPublicExamples({
    dictionary: word,
    generation: () => 'fixed',
    permitted: () => true,
    passage: () => null,
    discoverable: () => false,
    openArchive: async () => false,
    fetchFile: local,
    creditLabel: (src) => src.labelEn,
    inflate: ([s, b, r, c, p, f, seq]) => ({
      s,
      b,
      r,
      c: !!c,
      p,
      ...(typeof seq === 'string' && /^\d+$/.test(seq) ? { seq } : {}),
      f: (f || []).map(([t, r]) => (r ? { t, r } : { t })),
    }),
  });
  const used = new Set(),
    train = new Map(),
    held = new Map();
  const candidates =
    '電話 電車 電気 電力 会社 社会 学校 学生 大学 先生 生活 人生 人口 入口 出口 出発 出席 出来 日本 本当 本日 今日 毎日 一日 明日 休日 毎週 今週 来週 時間 時計 天気 元気 食事 食品 料理 理由 自由 自分 水道 道路 旅行 飛行 機会 会議 話題 問題 質問 新聞 新年 今年 去年 住所 場所 約束 経験'.split(
      ' ',
    );
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = local;
    for (const w of candidates) {
      if (!dict[w]) continue;
      const request = { t: 'word', id: w };
      await desk.ensure(w, request);
      const lines = desk
        .find(w, 12, request)
        .filter((ex) => !ex.grim && ex.tokens?.[ex.targetOffset]?.s === w)
        .map((ex) => ({ ja: ex.tokens.map((t) => t.s).join(''), en: !!ex.en }))
        .filter((ex) => ex.ja.length <= 80)
        .sort((a, b) => Number(b.en) - Number(a.en) || a.ja.length - b.ja.length);
      const unique = [...new Set(lines.map((e) => e.ja))].filter((s) => !used.has(s)).slice(0, 3);
      unique.forEach((s) => used.add(s));
      if (unique.length >= 2) held.set(w, unique.splice(-2));
      train.set(w, unique);
    }
  } finally {
    globalThis.fetch = previous;
  }
  const map = createLearningMap({ word, words, kanji, lines: (w) => train.get(w)?.length || 0 });
  const context = { word, words, kanji, others, soundsIn: map.soundsIn };
  const cache = new Map();
  function askable(node, place) {
    let seed = 48271;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return !!(makeQuestion(node, place, context, roll) || makeQuestion(node, place, context, roll));
  }
  const activities = (node) => {
    if (!cache.has(node))
      cache.set(
        node,
        map
          .activities(node)
          .map((a) => ({ ...a, places: a.places.filter((place) => askable(node, place)) }))
          .filter((a) => a.places.length),
      );
    return cache.get(node);
  };
  const methods = (node) => (activities(node).length ? map.methods(node) : []);
  const eligible = [...held.keys()].filter((w) => activities('word:' + w + '@card').length);
  assert(eligible.length >= 16, 'Insufficient verified sentence pairs: ' + eligible.length);
  const targets = eligible.slice(0, 24);
  const extra = [...train.keys()]
    .filter((w) => !held.has(w) && activities('word:' + w + '@card').length)
    .slice(0, 4);
  return { map: { ...map, activities, methods }, targets, extra, held, train };
}
