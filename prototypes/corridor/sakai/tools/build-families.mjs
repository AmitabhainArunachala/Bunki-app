#!/usr/bin/env node
/**
 * Compiles prototypes/corridor/sakai/data/universe-families.mjs directly from
 * Bunki's share_alike corpus (kanji.json, strokes.json, words.json, dict.json,
 * kanji-structure.json, radicals214.json).
 *
 * Run from repo root:
 *   node prototypes/corridor/sakai/tools/build-families.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CORRIDOR_DIR = resolve(__dirname, '../..');
const SHARE_DIR = resolve(CORRIDOR_DIR, 'data/share_alike');
const OUT_FILE = resolve(__dirname, '../data/universe-families.mjs');

const kanjiJson = JSON.parse(readFileSync(resolve(SHARE_DIR, 'kanji.json'), 'utf8')).kanji;
const strokesJson = JSON.parse(readFileSync(resolve(SHARE_DIR, 'strokes.json'), 'utf8')).strokes;
const wordsJson = JSON.parse(readFileSync(resolve(SHARE_DIR, 'words.json'), 'utf8')).words;
const dictJson = JSON.parse(readFileSync(resolve(SHARE_DIR, 'dict.json'), 'utf8')).words;
const structJson = JSON.parse(readFileSync(resolve(SHARE_DIR, 'kanji-structure.json'), 'utf8')).characters;
const rad214Json = JSON.parse(readFileSync(resolve(SHARE_DIR, 'radicals214.json'), 'utf8'));

/** Sculptural material palettes for every meaning radical across the 8 families. */
const RADICAL_STYLES = {
  '糸': { char: '糸', name: 'Thread', material: 'braided-thread', accent: '#ff3629', accentSoft: '#ff7a6b', deep: '#8f130c', pattern: 'thread', art: './art/ito-loom.jpg', desc: 'braided crimson silk cord' },
  '言': { char: '言', name: 'Speech', material: 'carved-amber', accent: '#f5b547', accentSoft: '#ffd88a', deep: '#875912', pattern: 'speech', art: './art/gen-speech.jpg', desc: 'resonant gold-amber ink' },
  '耳': { char: '耳', name: 'Ear', material: 'mineral-sky', accent: '#4ec5f1', accentSoft: '#a5e7ff', deep: '#176282', pattern: 'ear', art: './art/mimi-ear.jpg', desc: 'luminous cerulean acoustics' },
  '氵': { char: '氵', name: 'Water', material: 'liquid-cyan', accent: '#38d9ff', accentSoft: '#a8f0ff', deep: '#0e6685', pattern: 'water', art: './art/r5-avenue.jpg', desc: 'luminous wave-sheen water' },
  '日': { char: '日', name: 'Sun', material: 'dawn-gold', accent: '#ffc857', accentSoft: '#ffe4a3', deep: '#916314', pattern: 'sun', art: './art/r5-towers.jpg', desc: 'warm solar dawn-gold' },
  '米': { char: '米', name: 'Grain', material: 'ivory-grain', accent: '#e8d294', accentSoft: '#f9ecc6', deep: '#7d6935', pattern: 'grain', art: './art/r5-avenue.jpg', desc: 'polished milled grain-ivory' },
  '争': { char: '争', name: 'Strife', material: 'indigo-silver', accent: '#8caeff', accentSoft: '#c8d9ff', deep: '#354d8a', pattern: 'mineral', art: './art/r5-avenue.jpg', desc: 'stilled cobalt-silver tension' },
  '忄': { char: '忄', name: 'Heart', material: 'ember-coral', accent: '#ff5a4f', accentSoft: '#ff9e96', deep: '#8c221b', pattern: 'heart', art: './art/r5-unravel.jpg', desc: 'warm ember-coral pulse' },
  '力': { char: '力', name: 'Power', material: 'forged-copper', accent: '#f08749', accentSoft: '#ffbe94', deep: '#823c14', pattern: 'bronze', art: './art/r5-towers.jpg', desc: 'forged copper sinew' },
  '攵': { char: '攵', name: 'Strike', material: 'amber-spark', accent: '#f2a24b', accentSoft: '#ffd096', deep: '#824b13', pattern: 'bronze', art: './art/r5-towers.jpg', desc: 'struck brass impulse' },
  '頁': { char: '頁', name: 'Head', material: 'ivory-slate', accent: '#a8c7eb', accentSoft: '#dcebff', deep: '#455f7d', pattern: 'mineral', art: './art/r5-avenue.jpg', desc: 'carved silver-slate brow' },
  '貝': { char: '貝', name: 'Shell', material: 'pearl-gold', accent: '#e6be6c', accentSoft: '#fae3af', deep: '#7a5c1f', pattern: 'shell', art: './art/gen-speech.jpg', desc: 'nacreous currency shell' },
  '土': { char: '土', name: 'Earth', material: 'terracotta', accent: '#d98a5b', accentSoft: '#f5be9a', deep: '#754022', pattern: 'mineral', art: './art/r5-avenue.jpg', desc: 'kiln-baked terracotta earth' },
  '木': { char: '木', name: 'Wood', material: 'verdigris-jade', accent: '#48c78e', accentSoft: '#9bebc6', deep: '#176644', pattern: 'wood', art: './art/r5-avenue.jpg', desc: 'deep cedar verdigris' },
  '片': { char: '片', name: 'Timber', material: 'cedar-ochre', accent: '#c9a06b', accentSoft: '#edd0a8', deep: '#6b4d27', pattern: 'wood', art: './art/r5-avenue.jpg', desc: 'split woodblock plank' },
  '食': { char: '食', name: 'Food', material: 'warm-saffron', accent: '#f0aa54', accentSoft: '#ffd59c', deep: '#804f15', pattern: 'grain', art: './art/gen-speech.jpg', desc: 'warm hearth-saffron vessel' },
  '⻌': { char: '⻌', name: 'Road', material: 'road-cyan', accent: '#52d6cb', accentSoft: '#a8f5ee', deep: '#196963', pattern: 'water', art: './art/r5-avenue.jpg', desc: 'sweeping transit arc' },
  '扌': { char: '扌', name: 'Hand', material: 'bronze-ochre', accent: '#e09b52', accentSoft: '#f7ca97', deep: '#784917', pattern: 'bronze', art: './art/r5-unravel.jpg', desc: 'sculpted warm bronze grasp' },
  '石': { char: '石', name: 'Stone', material: 'mineral-slate', accent: '#9bb3cc', accentSoft: '#cfe0f2', deep: '#45576b', pattern: 'mineral', art: './art/r5-towers.jpg', desc: 'hewn basalt mineral' },
  '月': { char: '月', name: 'Flesh', material: 'rose-quartz', accent: '#e87a8c', accentSoft: '#ffb8c4', deep: '#7d2f3c', pattern: 'heart', art: './art/r5-unravel.jpg', desc: 'living organic membrane' },
  '馬': { char: '馬', name: 'Horse', material: 'saddle-amber', accent: '#db8c48', accentSoft: '#f7c192', deep: '#733e12', pattern: 'bronze', art: './art/r5-towers.jpg', desc: 'bridled saddle-leather bronze' },
  '亻': { char: '亻', name: 'Person', material: 'warm-ivory', accent: '#d6c7a9', accentSoft: '#f5ebd6', deep: '#6b5f48', pattern: 'grain', art: './art/r5-towers.jpg', desc: 'standing human silhouette' },
  '阝': { char: '阝', name: 'Mound', material: 'rampart-steel', accent: '#7fa8d4', accentSoft: '#bad6f5', deep: '#355478', pattern: 'mineral', art: './art/r5-towers.jpg', desc: 'tiered embankment wall' },
  '艹': { char: '艹', name: 'Flora', material: 'botanical-jade', accent: '#56cf8c', accentSoft: '#a7f0c6', deep: '#1d6b40', pattern: 'wood', art: './art/r5-avenue.jpg', desc: 'fragrant botanical crown' }
};

/** Axis vectors for directional unraveling in SVG coordinate units (109x109 viewBox). */
const AXIS_VECTORS = {
  left:          { dx: -44, dy: 0,   spineDx: 12, spineDy: 0,  hint: 'Drag radical left' },
  right:         { dx: 44,  dy: 0,   spineDx: -12, spineDy: 0, hint: 'Drag radical right' },
  top:           { dx: 0,   dy: -36, spineDx: 0,  spineDy: 12, hint: 'Drag radical up' },
  bottom:        { dx: 0,   dy: 36,  spineDx: 0,  spineDy: -12, hint: 'Drag radical down' },
  'bottom-left': { dx: -34, dy: 24,  spineDx: 10, spineDy: -7, hint: 'Drag road sweep down-left' }
};

function range(a, b) {
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

/** Curated everyday compound resolver using real share_alike words.json + dict.json. */
function resolveWord(word, primaryKanji, fallback = {}) {
  const wEntry = wordsJson[word];
  const dEntry = dictJson[word];
  const reading = fallback.reading || wEntry?.r || dEntry?.r;
  let meaning = fallback.meaning || wEntry?.g || (Array.isArray(dEntry?.m) ? dEntry.m.slice(0, 2).join(', ') : '');
  if (!reading) throw new Error(`Missing reading for word "${word}"`);
  // Keep meanings crisp and editorial (avoid verbose parenthetical dict walls)
  meaning = meaning.replace(/\s*\([^)]*\)/g, '').split(';')[0].split(',').slice(0, 2).join(' · ').trim();
  if (!meaning) meaning = fallback.meaning || '';
  const slotIndex = [...word].indexOf(primaryKanji);
  if (slotIndex < 0) throw new Error(`Primary kanji "${primaryKanji}" not found in "${word}"`);
  const chars = [...word];
  const clue = chars.map((c, idx) => (idx === slotIndex ? '＿' : c)).join('');
  return {
    word,
    reading,
    meaning,
    primaryKanji,
    slotIndex,
    clue,
    jlpt: wEntry?.jlpt || fallback.jlpt || null,
    snippet: fallback.snippet || ''
  };
}

/**
 * Compute approximate geometric bounding box + anchor points for a subset of SVG paths
 * so tension threads and cavity labels align cleanly for ANY kanji and ANY axis.
 */
function computeStrokeBox(paths) {
  let minX = 109, minY = 109, maxX = 0, maxY = 0;
  const starts = [];
  for (const d of paths) {
    // Track rough absolute coordinates via initial M/m and subsequent absolute numbers
    const m = /^M\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/.exec(d);
    if (m) {
      const x0 = parseFloat(m[1]);
      const y0 = parseFloat(m[2]);
      starts.push([x0, y0]);
      if (x0 < minX) minX = x0;
      if (x0 > maxX) maxX = x0;
      if (y0 < minY) minY = y0;
      if (y0 > maxY) maxY = y0;
    }
    // Also sample absolute commands (M, L, C, Q, S) for fuller box coverage
    const absCmds = d.match(/[MLCQS]\s*[-0-9.,\s]+/g) || [];
    for (const cmd of absCmds) {
      const nums = cmd.slice(1).match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x = nums[i], y = nums[i + 1];
        if (x >= 0 && x <= 109 && y >= 0 && y <= 109) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  if (minX > maxX) return { x: 20, y: 20, w: 30, h: 68, cx: 35, cy: 54, anchors: [[35, 34], [35, 54], [35, 74]] };
  minX = Math.max(4, minX - 4);
  minY = Math.max(4, minY - 4);
  maxX = Math.min(105, maxX + 4);
  maxY = Math.min(105, maxY + 4);
  const cx = Number(((minX + maxX) / 2).toFixed(1));
  const cy = Number(((minY + maxY) / 2).toFixed(1));
  // Pick up to 5 evenly distributed anchor points from stroke starts
  const anchors = [];
  const step = Math.max(1, Math.floor(starts.length / 5));
  for (let i = 0; i < starts.length && anchors.length < 5; i += step) {
    anchors.push([Number(starts[i][0].toFixed(1)), Number(starts[i][1].toFixed(1))]);
  }
  return {
    x: Number(minX.toFixed(1)),
    y: Number(minY.toFixed(1)),
    w: Number(Math.max(18, maxX - minX).toFixed(1)),
    h: Number(Math.max(18, maxY - minY).toFixed(1)),
    cx,
    cy,
    anchors
  };
}

/**
 * Authoritative 8-family / 41-kanji specification.
 * Every stroke split is verified against KanjiVG coordinates (and kanji-structure.json where present).
 */
const FAMILY_SPECS = [
  {
    id: 'shoku',
    spine: '戠',
    title: '戠 Avenue',
    subtitle: 'Weave · Discern · Vocation',
    reliable: 'split-2',
    beam: true,
    readings: ['シキ', 'ショク'],
    bendNote: '',
    atlasPos: { x: 24, y: 30 },
    spineSourceKanji: '織', // 戠 standalone is not in strokes.json; borrow real KanjiVG right spine of 織
    sentences: [
      {
        id: 'shoku-0',
        numeral: '一',
        title: '組織の記憶',
        english: 'Where does an organization keep its memory? Even after people leave, only the way of doing things remains.',
        segments: [
          { word: '組織' },
          { text: 'は、記憶をどこに置くのか。' },
          { br: true },
          { text: '人が去っても、やり方だけは残る。' }
        ]
      },
      {
        id: 'shoku-1',
        numeral: '二',
        title: '職人の認識',
        english: 'Years of craft sharpen an artisan’s perception and bring quiet awareness to woven cloth.',
        segments: [
          { text: '長年の仕事が、' },
          { word: '職人' },
          { text: 'の確かな' },
          { word: '認識' },
          { text: 'と' },
          { word: '織物' },
          { text: 'の美を育てる。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '職↔識', a: '職', b: '識', hint: 'Ear (耳) answers a craft or post; Speech (言) discerns knowledge.' },
      { id: '織↔識', a: '織', b: '識', hint: 'Thread (糸) weaves structure; Speech (言) names awareness.' },
      { id: '職↔織', a: '職', b: '織', hint: 'Ear (耳) holds a vocation; Thread (糸) binds cloth and groups.' }
    ],
    members: [
      {
        char: '職', radical: '耳', axis: 'left', radIdx: range(0, 5), spineIdx: range(6, 17),
        shortGloss: 'vocation', onyomi: 'ショク', kunyomi: '',
        anchor: 'Ear (耳) tuned to duty and craft — an office you listen into being.',
        words: [
          { w: '職業', meaning: 'occupation · vocation', snippet: '自分の手になじむ職業を選ぶ。' },
          { w: '職人', meaning: 'artisan · craftsperson', snippet: '長年の仕事が、職人の確かな認識を育てる。' },
          { w: '職場', meaning: 'workplace', snippet: '新しい職場で、静かに朝を迎える。' },
          { w: '就職', meaning: 'finding employment', snippet: '春から都内の設計事務所に就職する。' }
        ]
      },
      {
        char: '識', radical: '言', axis: 'left', radIdx: range(0, 6), spineIdx: range(7, 18),
        shortGloss: 'discern', onyomi: 'シキ', kunyomi: 'し(る)',
        anchor: 'Speech (言) naming what stands apart — perception carved into language.',
        words: [
          { w: '知識', meaning: 'knowledge · insight', snippet: '本から得た知識が、現場で線につながる。' },
          { w: '意識', meaning: 'consciousness · awareness', snippet: '呼吸のリズムをそっと意識する。' },
          { w: '認識', meaning: 'recognition · perception', snippet: '長年の仕事が、職人の確かな認識を育てる。' },
          { w: '常識', meaning: 'common sense', snippet: '古い常識を疑うところから発見が始まる。' }
        ]
      },
      {
        char: '織', radical: '糸', axis: 'left', radIdx: range(0, 5), spineIdx: range(6, 17),
        shortGloss: 'weave', onyomi: 'ショク・シキ', kunyomi: 'お(る)',
        anchor: 'Crimson Thread (糸) passing through the loom — weaving fibers into enduring form.',
        words: [
          { w: '組織', meaning: 'organization · structure', snippet: '組織は、記憶をどこに置くのか。人が去っても、やり方だけは残る。' },
          { w: '織物', meaning: 'woven cloth · textile', snippet: '職人の手が、古い織物に新しい光を宿す。' },
          { w: '織る', meaning: 'to weave', snippet: '静かな工房で、一本の糸から布を織る。' }
        ]
      },
      {
        char: '組', radical: '糸', axis: 'left', radIdx: range(0, 5), spineIdx: range(6, 10),
        companion: true, spineOverride: '且',
        shortGloss: 'braid · group', onyomi: 'ソ', kunyomi: 'く(む)・くみ',
        anchor: 'Red-thread bridge: Thread (糸) braided onto a frame (且), paired directly with 織 inside 組織.',
        words: [
          { w: '組む', meaning: 'to assemble · braid', snippet: '木の枠を丁寧に組むところから始まる。' },
          { w: '番組', meaning: 'broadcast program', snippet: '深夜のラジオ番組を静かに聴く。' },
          { w: '組合', meaning: 'union · guild', snippet: '地元の職人たちが組合をつくった。' }
        ]
      }
    ]
  },

  {
    id: 'sei',
    spine: '青',
    title: '青 Avenue',
    subtitle: 'Clear · Refined · Quiet · Feeling',
    reliable: 'clean',
    beam: true,
    readings: ['セイ'],
    bendNote: '情 bends to ジョウ',
    atlasPos: { x: 52, y: 24 },
    sentences: [
      {
        id: 'sei-0',
        numeral: '一',
        title: '快晴の静けさ',
        english: 'Under a clear blue sky, calm spirit gathers in the heart before any request is spoken.',
        segments: [
          { word: '快晴' },
          { text: 'の朝、' },
          { word: '冷静' },
          { text: 'な' },
          { word: '精神' },
          { text: 'で自分の' },
          { word: '感情' },
          { text: 'を見つめる。' }
        ]
      },
      {
        id: 'sei-1',
        numeral: '二',
        title: '清潔な申請',
        english: 'Keep the workshop spotless, polish every detail, and submit the application cleanly.',
        segments: [
          { word: '清潔' },
          { text: 'な机の上で、' },
          { word: '精密' },
          { text: 'な図面と' },
          { word: '申請' },
          { text: '書を整える。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '清↔晴', a: '清', b: '晴', hint: 'Water (氵) runs pure; Sun (日) clears the sky.' },
      { id: '精↔静', a: '精', b: '静', hint: 'Grain (米) is polished fine; Strife (争) stilled becomes quiet.' },
      { id: '請↔情', a: '請', b: '情', hint: 'Speech (言) makes a formal request; Heart (忄) bends the sound to ジョウ.' }
    ],
    members: [
      {
        char: '清', radical: '氵', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 10),
        shortGloss: 'pure', onyomi: 'セイ', kunyomi: 'きよ(い)',
        anchor: 'Water (氵) washed blue-clear — cleanliness you can see straight to the riverbed.',
        words: [
          { w: '清潔', meaning: 'clean · hygienic', snippet: '清潔な机の上で、精密な図面を整える。' },
          { w: '清掃', meaning: 'cleaning · sweeping', snippet: '始業前に工房の清掃を済ませる。' },
          { w: '清い', meaning: 'pure · clear', snippet: '山の湧き水は驚くほど清い。' }
        ]
      },
      {
        char: '晴', radical: '日', axis: 'left', radIdx: range(0, 3), spineIdx: range(4, 11),
        shortGloss: 'clear sky', onyomi: 'セイ', kunyomi: 'は(れる)',
        anchor: 'Sun (日) parting rain clouds into crisp blue light.',
        words: [
          { w: '晴れ', meaning: 'clear weather', snippet: '予報どおり、午後から気持ちのいい晴れになった。' },
          { w: '快晴', meaning: 'cloudless clear sky', snippet: '快晴の朝、遠くの山並みまで澄んで見える。' },
          { w: '晴天', meaning: 'fine weather', snippet: '澄みわたる晴天のもとで旅立つ。' }
        ]
      },
      {
        char: '精', radical: '米', axis: 'left', radIdx: range(0, 5), spineIdx: range(6, 13),
        shortGloss: 'refined', onyomi: 'セイ', kunyomi: 'くわ(しい)',
        anchor: 'Grain (米) milled until only the luminous essence remains — spirit and precision.',
        words: [
          { w: '精神', meaning: 'mind · spirit', snippet: '冷静な精神で自分の感情を見つめる。' },
          { w: '精密', meaning: 'precise · exact', snippet: '清潔な机の上で、精密な図面を整える。' },
          { w: '精算', meaning: 'exact settlement', snippet: '駅の改札で運賃を精算する。' }
        ]
      },
      {
        char: '静', radical: '争', axis: 'right', radIdx: range(8, 13), spineIdx: range(0, 7),
        shortGloss: 'quiet', onyomi: 'セイ', kunyomi: 'しず(か)',
        anchor: 'Clear blue (青) holding contention (争) completely still — composed silence.',
        words: [
          { w: '静か', meaning: 'quiet · tranquil', snippet: '雨が上がった路地は、驚くほど静かだ。' },
          { w: '冷静', meaning: 'calm · composed', snippet: '冷静な精神で自分の感情を見つめる。' },
          { w: '静止', meaning: 'stillness · rest', snippet: '画面の一瞬が、写真のように静止した。' }
        ]
      },
      {
        char: '請', radical: '言', axis: 'left', radIdx: range(0, 6), spineIdx: range(7, 14),
        shortGloss: 'request', onyomi: 'セイ', kunyomi: 'こ(う)・う(ける)',
        anchor: 'Clear Speech (言) put forward formally — a claim or application.',
        words: [
          { w: '申請', meaning: 'application · filing', snippet: '清潔な机の上で、申請書を整える。' },
          { w: '請求', meaning: 'claim · billing', snippet: '月末に作業の請求書を送る。' },
          { w: '要請', meaning: 'formal request', snippet: '現地からの要請に応えて資料を届ける。' }
        ]
      },
      {
        char: '情', radical: '忄', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 10),
        ruleBend: 'ジョウ',
        shortGloss: 'feeling', onyomi: 'ジョウ・セイ', kunyomi: 'なさ(け)',
        anchor: 'Heart (忄) stirred by what is clear — note the reading bends from セイ to ジョウ.',
        words: [
          { w: '感情', meaning: 'emotion · feeling', snippet: '冷静な精神で自分の感情を見つめる。' },
          { w: '情報', meaning: 'information · news', snippet: '必要な情報だけを静かに集める。' },
          { w: '表情', meaning: 'facial expression', snippet: '言葉よりも、ふとした表情が本音を語る。' }
        ]
      }
    ]
  },

  {
    id: 'kou',
    spine: '工',
    title: '工 Avenue',
    subtitle: 'Craft · Crimson · Merit · Contribution',
    reliable: 'clean',
    beam: true,
    readings: ['コウ'],
    bendNote: '',
    atlasPos: { x: 40, y: 53 },
    sentences: [
      {
        id: 'kou-0',
        numeral: '一',
        title: '紅茶と成功',
        english: 'Over a cup of crimson tea, we trace each item of the plan that carried our contribution to success.',
        segments: [
          { word: '紅茶' },
          { text: 'をいれ、' },
          { word: '成功' },
          { text: 'へつながった' },
          { word: '項目' },
          { text: 'と' },
          { word: '貢献' },
          { text: 'を振り返る。' }
        ]
      },
      {
        id: 'kou-1',
        numeral: '二',
        title: '江戸の運河',
        english: 'From the canals of old Edo to autumn leaves, craft shapes both water and color.',
        segments: [
          { word: '江戸' },
          { text: 'の町を巡り、' },
          { word: '紅葉' },
          { text: 'の季節に自分の' },
          { word: '専攻' },
          { text: 'を深める。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '功↔攻', a: '功', b: '攻', hint: 'Power (力) completes an achievement; Strike (攵) launches an attack or deep study.' },
      { id: '項↔貢', a: '項', b: '貢', hint: 'Head (頁) marks a heading or item; Shell (貝) offers tribute and contribution.' },
      { id: '江↔紅', a: '江', b: '紅', hint: 'Water (氵) carves an inlet; Thread (糸) dyes silk deep crimson.' }
    ],
    members: [
      {
        char: '江', radical: '氵', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 5),
        shortGloss: 'inlet · river', onyomi: 'コウ', kunyomi: 'え',
        anchor: 'Water (氵) channeled straight as a carpenter’s square — an inlet or canal.',
        words: [
          { w: '江戸', meaning: 'Edo · old Tokyo', snippet: '江戸の町を巡り、古い水路の跡をたどる。' },
          { w: '堀江', meaning: 'canal · moat inlet', snippet: '夕暮れの堀江に小さな灯りが映る。' }
        ]
      },
      {
        char: '紅', radical: '糸', axis: 'left', radIdx: range(0, 5), spineIdx: range(6, 8),
        shortGloss: 'crimson', onyomi: 'コウ', kunyomi: 'べに・くれない',
        anchor: 'Thread (糸) steeped in deep crimson dye — bridging 工 straight back to 織.',
        words: [
          { w: '紅茶', meaning: 'black tea', snippet: '紅茶をいれ、成功へつながった項目を振り返る。' },
          { w: '紅葉', meaning: 'autumn foliage', snippet: '紅葉の季節に山道が赤く染まる。' },
          { w: '口紅', meaning: 'lipstick', snippet: '鏡の前で淡い口紅をひく。' }
        ]
      },
      {
        char: '功', radical: '力', axis: 'right', radIdx: range(3, 4), spineIdx: range(0, 2),
        shortGloss: 'merit · success', onyomi: 'コウ', kunyomi: 'いさお',
        anchor: 'Craft (工) carried through by Power (力) — work that lands as achievement.',
        words: [
          { w: '成功', meaning: 'success · achievement', snippet: '紅茶をいれ、成功へつながった項目を振り返る。' },
          { w: '功績', meaning: 'merit · achievement', snippet: '長年の研究の功績が静かに認められた。' }
        ]
      },
      {
        char: '攻', radical: '攵', axis: 'right', radIdx: range(3, 6), spineIdx: range(0, 2),
        shortGloss: 'strike · major', onyomi: 'コウ', kunyomi: 'せ(める)',
        anchor: 'Craft (工) pressed forward with Strike (攵) — to press an attack or drill a major subject.',
        words: [
          { w: '攻撃', meaning: 'attack · strike', snippet: '守りを固めてから、次の攻撃へ移る。' },
          { w: '専攻', meaning: 'academic major', snippet: '大学では建築史を専攻している。' },
          { w: '攻める', meaning: 'to press · attack', snippet: '迷わず相手の弱点を攻める。' }
        ]
      },
      {
        char: '項', radical: '頁', axis: 'right', radIdx: range(3, 11), spineIdx: range(0, 2),
        shortGloss: 'item · clause', onyomi: 'コウ', kunyomi: 'うなじ',
        anchor: 'Craft (工) topped by Head (頁) — a distinct heading or line item.',
        words: [
          { w: '項目', meaning: 'item · heading', snippet: '成功へつながった項目を一つずつ確かめる。' },
          { w: '事項', meaning: 'matter · particulars', snippet: '重要な事項をノートの冒頭にまとめる。' }
        ]
      },
      {
        char: '貢', radical: '貝', axis: 'bottom', radIdx: range(3, 9), spineIdx: range(0, 2),
        shortGloss: 'tribute', onyomi: 'コウ', kunyomi: 'みつ(ぐ)',
        anchor: 'Craft (工) resting on Shell-wealth (貝) — value offered in contribution.',
        words: [
          { w: '貢献', meaning: 'contribution · service', snippet: '地道な改善が全体の貢献につながる。' }
        ]
      }
    ]
  },

  {
    id: 'han',
    spine: '反',
    title: '反 Avenue',
    subtitle: 'Slope · Plank · Print · Market · Return',
    reliable: 'clean',
    beam: true,
    readings: ['ハン'],
    bendNote: '返 bends to ヘン',
    atlasPos: { x: 76, y: 34 },
    sentences: [
      {
        id: 'han-0',
        numeral: '一',
        title: '坂道の看板',
        english: 'Past the wooden sign along the slope, the first edition goes on sale before evening meal.',
        segments: [
          { word: '坂道' },
          { text: 'の' },
          { word: '看板' },
          { text: 'を曲がると、' },
          { word: '出版' },
          { text: 'された本を' },
          { word: '販売' },
          { text: 'する店がある。' }
        ]
      },
      {
        id: 'han-1',
        numeral: '二',
        title: '夕飯の返事',
        english: 'Before dinner, she paused and wrote a warm reply by hand.',
        segments: [
          { word: '夕飯' },
          { text: 'の支度をしながら、丁寧な' },
          { word: '返事' },
          { text: 'を' },
          { word: '繰り返す' },
          { text: 'ように読み直した。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '板↔版', a: '板', b: '版', hint: 'Tree (木) is a wooden board; Split Timber (片) is a carved printing block.' },
      { id: '販↔飯', a: '販', b: '飯', hint: 'Shell (貝) sells goods; Food (食) fills the bowl.' },
      { id: '坂↔返', a: '坂', b: '返', hint: 'Earth (土) tilts into a slope; Road (⻌) turns back and bends to ヘン.' }
    ],
    members: [
      {
        char: '坂', radical: '土', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 6),
        shortGloss: 'slope', onyomi: 'ハン', kunyomi: 'さか',
        anchor: 'Earth (土) rising at a slant — a hillside street leaning upward.',
        words: [
          { w: '坂道', meaning: 'hill road · slope', snippet: '坂道の看板を曲がると小さな書店がある。' },
          { w: '上り坂', meaning: 'uphill · ascent', snippet: '長い上り坂の先に海が見える。' },
          { w: '下り坂', meaning: 'downhill slope', snippet: '夕暮れの下り坂を自転車で駆け降りる。' }
        ]
      },
      {
        char: '板', radical: '木', axis: 'left', radIdx: range(0, 3), spineIdx: range(4, 7),
        shortGloss: 'board · plank', onyomi: 'ハン・バン', kunyomi: 'いた',
        anchor: 'Wood (木) planed flat — a chalkboard or shopfront signboard.',
        words: [
          { w: '看板', meaning: 'signboard · marquee', snippet: '坂道の看板を曲がると小さな書店がある。' },
          { w: '黒板', meaning: 'blackboard', snippet: '静かな教室の黒板に白い文字が残る。' }
        ]
      },
      {
        char: '版', radical: '片', axis: 'left', radIdx: range(0, 3), spineIdx: range(4, 7),
        shortGloss: 'edition · print', onyomi: 'ハン', kunyomi: '',
        anchor: 'Split Timber (片) carved in reverse — a woodblock plate that presses editions.',
        words: [
          { w: '出版', meaning: 'publication', snippet: '長い取材を経て、ようやく本を出版した。' },
          { w: '初版', meaning: 'first edition', snippet: '古書店で貴重な初版を見つけた。' },
          { w: '版画', meaning: 'woodblock print', snippet: '藍色のにじみが美しい版画を飾る。' }
        ]
      },
      {
        char: '販', radical: '貝', axis: 'left', radIdx: range(0, 6), spineIdx: range(7, 10),
        shortGloss: 'sell · market', onyomi: 'ハン', kunyomi: '',
        anchor: 'Shell-currency (貝) turning goods back and forth — trade and retail.',
        words: [
          { w: '販売', meaning: 'sale · selling', snippet: '出版された本を店頭で販売する。' },
          { w: '市販', meaning: 'on the market', snippet: '市販の道具を組み合わせて工夫する。' },
          { w: '自販機', meaning: 'vending machine', snippet: '夜の角で自販機の灯りが揺れる。' }
        ]
      },
      {
        char: '飯', radical: '食', axis: 'left', radIdx: range(0, 7), spineIdx: range(8, 11),
        shortGloss: 'meal · rice', onyomi: 'ハン', kunyomi: 'めし',
        anchor: 'Food (食) steamed and turned in the pot — daily cooked rice.',
        words: [
          { w: '御飯', meaning: 'cooked rice · meal', snippet: '炊きたての御飯の香りが台所に広がる。' },
          { w: '夕飯', meaning: 'dinner · supper', snippet: '夕飯の支度をしながら、返事を読み直した。' },
          { w: '朝御飯', meaning: 'breakfast', snippet: '窓を開けて、ゆっくり朝御飯を食べる。' }
        ]
      },
      {
        char: '返', radical: '⻌', axis: 'bottom-left', radIdx: range(4, 6), spineIdx: range(0, 3),
        ruleBend: 'ヘン',
        shortGloss: 'return · reply', onyomi: 'ヘン', kunyomi: 'かえ(す)・かえ(る)',
        anchor: 'Road (⻌) sweeping back the way it came — note the reading bends from ハン to ヘン.',
        words: [
          { w: '返事', meaning: 'reply · answer', snippet: '丁寧な返事を繰り返すように読み直した。' },
          { w: '返す', meaning: 'to return', snippet: '借りていた本を図書館に返す。' },
          { w: '繰り返す', meaning: 'to repeat', snippet: '同じ手順を静かに繰り返す。' }
        ]
      }
    ]
  },

  {
    id: 'hou',
    spine: '包',
    title: '包 Avenue',
    subtitle: 'Embrace · Bubble · Cannon · Cell · Sated',
    reliable: 'clean',
    beam: true,
    readings: ['ホウ'],
    bendNote: '',
    atlasPos: { x: 82, y: 66 },
    sentences: [
      {
        id: 'hou-0',
        numeral: '一',
        title: '気泡と細胞',
        english: 'Tiny bubbles rise through glass while living cells hold patience until saturation.',
        segments: [
          { word: '気泡' },
          { text: 'が昇る水の奥で、小さな' },
          { word: '細胞' },
          { text: 'が' },
          { word: '辛抱' },
          { text: '強く' },
          { word: '飽和' },
          { text: 'を待つ。' }
        ]
      },
      {
        id: 'hou-1',
        numeral: '二',
        title: '抱える仕事',
        english: 'Even carrying a heavy load, never grow weary of the craft you chose.',
        segments: [
          { text: '大きな課題を' },
          { word: '抱える' },
          { text: '日も、好きな仕事に' },
          { word: '飽きる' },
          { text: 'ことはない。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '抱↔泡', a: '抱', b: '泡', hint: 'Hand (扌) wraps an embrace; Water (氵) wraps air into a bubble.' },
      { id: '砲↔胞', a: '砲', b: '胞', hint: 'Stone (石) launches heavy fire; Flesh (月) wraps a living cell.' },
      { id: '抱↔飽', a: '抱', b: '飽', hint: 'Hand (扌) holds close; Food (食) wraps full until sated.' }
    ],
    members: [
      {
        char: '抱', radical: '扌', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 7),
        shortGloss: 'embrace · hold', onyomi: 'ホウ', kunyomi: 'だ(く)・かか(える)',
        anchor: 'Hand (扌) curved around a bundle — holding close in one’s arms.',
        words: [
          { w: '抱く', meaning: 'to embrace · harbor', snippet: '胸の奥に静かな疑問を抱く。' },
          { w: '抱える', meaning: 'to hold · carry', snippet: '大きな課題を抱える日も、焦らず進む。' },
          { w: '辛抱', meaning: 'patience · endurance', snippet: 'もう少しだけ辛抱して結果を待つ。' }
        ]
      },
      {
        char: '泡', radical: '氵', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 7),
        shortGloss: 'bubble · foam', onyomi: 'ホウ', kunyomi: 'あわ',
        anchor: 'Water (氵) enclosing a pocket of air — shimmering foam.',
        words: [
          { w: '気泡', meaning: 'air bubble', snippet: '気泡が昇る水の奥をじっと見つめる。' },
          { w: '水泡', meaning: 'foam · bubble', snippet: '波打ち際に白い水泡がほどける。' },
          { w: '発泡', meaning: 'foaming · sparkling', snippet: 'グラスの中で細かく発泡する。' }
        ]
      },
      {
        char: '砲', radical: '石', axis: 'left', radIdx: range(0, 4), spineIdx: range(5, 9),
        shortGloss: 'cannon · artillery', onyomi: 'ホウ', kunyomi: '',
        anchor: 'Stone (石) packed into a barrel — catapult stone turned heavy cannon.',
        words: [
          { w: '鉄砲', meaning: 'firearm · gun', snippet: '歴史館の棚に古い鉄砲が展示されている。' },
          { w: '大砲', meaning: 'cannon', snippet: '港の跡地に錆びた大砲が残る。' },
          { w: '砲弾', meaning: 'artillery shell', snippet: '資料室で当時の砲弾の記録を読む。' }
        ]
      },
      {
        char: '胞', radical: '月', axis: 'left', radIdx: range(0, 3), spineIdx: range(4, 8),
        shortGloss: 'cell · sac', onyomi: 'ホウ', kunyomi: '',
        anchor: 'Flesh (月) enclosing life — a living biological cell.',
        words: [
          { w: '細胞', meaning: 'living cell', snippet: '顕微鏡の先に小さな細胞の世界が広がる。' },
          { w: '同胞', meaning: 'brethren · compatriot', snippet: '遠い海を越えて同胞からの便りが届く。' },
          { w: '胞子', meaning: 'spore', snippet: '湿った森の風に苔の胞子が舞う。' }
        ]
      },
      {
        char: '飽', radical: '食', axis: 'left', radIdx: range(0, 7), spineIdx: range(8, 12),
        shortGloss: 'sated · weary', onyomi: 'ホウ', kunyomi: 'あ(きる)',
        anchor: 'Food (食) filled to the brim — full to saturation or boredom.',
        words: [
          { w: '飽きる', meaning: 'to grow tired of', snippet: '好きな仕事に飽きることはない。' },
          { w: '飽和', meaning: 'saturation', snippet: '静かな夜気が飽和して霧になる。' },
          { w: '飽くまで', meaning: 'to the very end', snippet: '飽くまで自分の目で確かめたい。' }
        ]
      }
    ]
  },

  {
    id: 'chuu',
    spine: '主',
    title: '主 Avenue',
    subtitle: 'Pillar · Pour · Station · Dwell',
    reliable: 'clean',
    beam: true,
    readings: ['チュウ'],
    bendNote: '住 bends to ジュウ',
    atlasPos: { x: 60, y: 74 },
    sentences: [
      {
        id: 'chuu-0',
        numeral: '一',
        title: '電柱と住宅街',
        english: 'Past the utility poles and quiet parking lot, warm lamps glow across the residential street.',
        segments: [
          { word: '電柱' },
          { text: 'の影と' },
          { word: '駐車場' },
          { text: 'を抜け、' },
          { word: '注意' },
          { text: '深く' },
          { word: '住宅' },
          { text: '街を歩く。' }
        ]
      },
      {
        id: 'chuu-1',
        numeral: '二',
        title: '注目の住まい',
        english: 'Everyone noticed the timber pillars holding up that calm dwelling.',
        segments: [
          { text: '太い' },
          { word: '支柱' },
          { text: 'が支える' },
          { word: '住まい' },
          { text: 'に、多くの人の' },
          { word: '注目' },
          { text: 'が集まる。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '柱↔注', a: '柱', b: '注', hint: 'Wood (木) stands as a pillar; Water (氵) pours attention into one point.' },
      { id: '駐↔住', a: '駐', b: '住', hint: 'Horse (馬) halts at a post; Person (亻) settles to dwell and bends to ジュウ.' }
    ],
    members: [
      {
        char: '柱', radical: '木', axis: 'left', radIdx: range(0, 3), spineIdx: range(4, 8),
        shortGloss: 'pillar', onyomi: 'チュウ', kunyomi: 'はしら',
        anchor: 'Wood (木) standing as the central master post — a structural pillar.',
        words: [
          { w: '電柱', meaning: 'utility pole', snippet: '電柱の影を抜け、静かな住宅街を歩く。' },
          { w: '支柱', meaning: 'prop · mainstay', snippet: '太い支柱が古い屋根をしっかり支える。' },
          { w: '円柱', meaning: 'column · cylinder', snippet: '白い円柱が夕暮れの光を受ける。' }
        ]
      },
      {
        char: '注', radical: '氵', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 7),
        shortGloss: 'pour · attend', onyomi: 'チュウ', kunyomi: 'そそ(ぐ)',
        anchor: 'Water (氵) poured straight into a focal vessel — pouring liquid or attention.',
        words: [
          { w: '注意', meaning: 'attention · caution', snippet: '足元に注意深く目を向けながら歩く。' },
          { w: '注目', meaning: 'notice · spotlight', snippet: '新しい設計に多くの人の注目が集まる。' },
          { w: '注文', meaning: 'order · request', snippet: '温かい珈琲を二杯注文する。' },
          { w: '注ぐ', meaning: 'to pour', snippet: '急須から湯のみへ静かにお茶を注ぐ。' }
        ]
      },
      {
        char: '駐', radical: '馬', axis: 'left', radIdx: range(0, 9), spineIdx: range(10, 14),
        shortGloss: 'park · station', onyomi: 'チュウ', kunyomi: '',
        anchor: 'Horse (馬) reined to a halt at its post — parking or stationing.',
        words: [
          { w: '駐車', meaning: 'parking', snippet: '駅前の広場に車を駐車する。' },
          { w: '駐車場', meaning: 'parking lot', snippet: '電柱の影と駐車場を抜け、住宅街を歩く。' },
          { w: '駐在', meaning: 'stationed abroad', snippet: '三年間の海外駐在から戻ってきた。' }
        ]
      },
      {
        char: '住', radical: '亻', axis: 'left', radIdx: range(0, 1), spineIdx: range(2, 6),
        ruleBend: 'ジュウ',
        shortGloss: 'dwell · live', onyomi: 'ジュウ', kunyomi: 'す(む)',
        anchor: 'Person (亻) anchored at a hearth — note the reading softens from チュウ to ジュウ.',
        words: [
          { w: '住む', meaning: 'to reside · live', snippet: '海の見える静かな町に住む。' },
          { w: '住所', meaning: 'address · residence', snippet: '封筒の裏に新しい住所を書く。' },
          { w: '住宅', meaning: 'housing · residence', snippet: '夕暮れの住宅街に灯りがともる。' },
          { w: '住まい', meaning: 'dwelling · home', snippet: '太い支柱が支える住まいを大切にする。' }
        ]
      }
    ]
  },

  {
    id: 'bou',
    spine: '方',
    title: '方 Avenue',
    subtitle: 'Visit · Guard · Release · Spin · Fragrance',
    reliable: 'clean',
    beam: true,
    readings: ['ホウ', 'ボウ'],
    bendNote: '',
    atlasPos: { x: 18, y: 62 },
    sentences: [
      {
        id: 'bou-0',
        numeral: '一',
        title: '訪問と紡績',
        english: 'Visiting the old spinning mill, we opened the windows to fragrance and evening broadcasts.',
        segments: [
          { text: '古い' },
          { word: '紡績' },
          { text: 'の工房を' },
          { word: '訪問' },
          { text: 'し、窓を' },
          { word: '開放' },
          { text: 'して' },
          { word: '芳香' },
          { text: 'を吸い込む。' }
        ]
      },
      {
        id: 'bou-1',
        numeral: '二',
        title: '予防と放送',
        english: 'The evening broadcast shared simple ways to prevent trouble before the storm.',
        segments: [
          { text: '夜の' },
          { word: '放送' },
          { text: 'が、嵐への' },
          { word: '予防' },
          { text: 'と事故の' },
          { word: '防止' },
          { text: 'を呼びかける。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '訪↔防', a: '訪', b: '防', hint: 'Speech (言) calls upon someone; Mound (阝) raises a dike to ward off danger.' },
      { id: '放↔紡', a: '放', b: '紡', hint: 'Strike (攵) releases outward; Thread (糸) spins fibers into yarn.' },
      { id: '訪↔芳', a: '訪', b: '芳', hint: 'Speech (言) makes a visit; Flora (艹) crowns 方 with perfume.' }
    ],
    members: [
      {
        char: '訪', radical: '言', axis: 'left', radIdx: range(0, 6), spineIdx: range(7, 10),
        shortGloss: 'visit', onyomi: 'ホウ', kunyomi: 'おとず(れる)・たず(ねる)',
        anchor: 'Speech (言) carried in every direction — calling upon a house or friend.',
        words: [
          { w: '訪問', meaning: 'visit · call', snippet: '古い紡績の工房を訪問し、話を聞く。' },
          { w: '訪れる', meaning: 'to visit · arrive', snippet: '短い秋が静かに町を訪れる。' },
          { w: '訪ねる', meaning: 'to call on', snippet: '約束の時間に師の家を尋ね、訪ねる。' }
        ]
      },
      {
        char: '防', radical: '阝', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 6),
        shortGloss: 'ward off', onyomi: 'ボウ', kunyomi: 'ふせ(ぐ)',
        anchor: 'Embankment (阝) angled against the flood — defense and prevention.',
        words: [
          { w: '予防', meaning: 'prevention · precaution', snippet: '夜の放送が、嵐への予防を呼びかける。' },
          { w: '防止', meaning: 'prevention · check', snippet: '小さな確認が大きな事故の防止になる。' },
          { w: '消防', meaning: 'fire fighting', snippet: '地域の消防団が夜回りを行う。' },
          { w: '防ぐ', meaning: 'to defend · prevent', snippet: '冷たい風を防ぐために戸を閉める。' }
        ]
      },
      {
        char: '放', radical: '攵', axis: 'right', radIdx: range(4, 7), spineIdx: range(0, 3),
        shortGloss: 'release', onyomi: 'ホウ', kunyomi: 'はな(す)',
        anchor: 'Direction (方) sent flying by Strike (攵) — setting free or broadcasting wide.',
        words: [
          { w: '放送', meaning: 'broadcasting', snippet: '夜の放送が静かな部屋に流れる。' },
          { w: '開放', meaning: 'opening wide', snippet: '窓を開放して夕風を通す。' },
          { w: '解放', meaning: 'liberation · release', snippet: '長い緊張からようやく解放された。' }
        ]
      },
      {
        char: '紡', radical: '糸', axis: 'left', radIdx: range(0, 5), spineIdx: range(6, 9),
        shortGloss: 'spin yarn', onyomi: 'ボウ', kunyomi: 'つむ(ぐ)',
        anchor: 'Thread (糸) drawn out into yarn — bridging 方 straight to 織 and 紅.',
        words: [
          { w: '紡績', meaning: 'spinning · textiles', snippet: '古い紡績の工房を訪問し、機械の音を聴く。' },
          { w: '紡ぐ', meaning: 'to spin yarn', snippet: '言葉を一本ずつ紡ぐように書き進める。' },
          { w: '紡織', meaning: 'spinning & weaving', snippet: '地域の紡織産業が町を支えてきた。' }
        ]
      },
      {
        char: '芳', radical: '艹', axis: 'top', radIdx: range(0, 2), spineIdx: range(3, 6),
        shortGloss: 'fragrance', onyomi: 'ホウ', kunyomi: 'かんば(しい)',
        anchor: 'Flora (艹) drifting in every direction — sweet botanical scent.',
        words: [
          { w: '芳香', meaning: 'fragrance · aroma', snippet: '窓を開放して木の芳香を吸い込む。' },
          { w: '芳しい', meaning: 'fragrant · sweet', snippet: '挽きたての豆から芳しい湯気が立つ。' }
        ]
      }
    ]
  },

  {
    id: 'mai',
    spine: '毎',
    title: '毎 Family',
    subtitle: 'Sea · Regret · Plum · Keen · Flourish',
    reliable: 'dark',
    beam: false, // HONEST DARK FAMILY — NO SOUND BEAM!
    readings: ['カイ', 'バイ', 'ビン', 'ハン'],
    bendNote: 'Different readings — anchored by meaning and shape',
    atlasPos: { x: 40, y: 82 },
    sentences: [
      {
        id: 'mai-0',
        numeral: '一',
        title: '梅雨の海岸',
        english: 'In the rainy plum season along the coast, keen senses catch the scent of salt without regret.',
        segments: [
          { word: '梅雨' },
          { text: 'の' },
          { word: '海岸' },
          { text: 'で、' },
          { word: '敏感' },
          { text: 'に風を読みながら' },
          { word: '後悔' },
          { text: 'のない道を選ぶ。' }
        ]
      },
      {
        id: 'mai-1',
        numeral: '二',
        title: '海外と繁栄',
        english: 'Across the ocean, frequent voyages brought prosperity to the harbor town.',
        segments: [
          { word: '海外' },
          { text: 'との' },
          { word: '頻繁' },
          { text: 'な行き来が、港町の' },
          { word: '繁栄' },
          { text: 'を支えてきた。' }
        ]
      }
    ],
    confusionPairs: [
      { id: '海↔悔', a: '海', b: '悔', hint: 'Water (氵) opens the sea; Heart (忄) turns back in regret — both share カイ.' },
      { id: '海↔梅', a: '海', b: '梅', hint: 'Same 毎 frame, different readings: Water 海 (カイ) vs Wood 梅 (バイ · うめ).' },
      { id: '敏↔繁', a: '敏', b: '繁', hint: 'Strike (攵) sharpens keen speed (ビン); Thread (糸) beneath multiplies into lush flourish (ハン).' }
    ],
    members: [
      {
        char: '海', radical: '氵', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 8),
        shortGloss: 'sea · ocean', onyomi: 'カイ', kunyomi: 'うみ',
        anchor: 'Water (氵) dark and deep as every wave — read カイ, anchored by meaning and shape.',
        words: [
          { w: '海岸', meaning: 'coast · seashore', snippet: '梅雨の海岸で、静かに潮の音を聴く。' },
          { w: '海外', meaning: 'overseas · abroad', snippet: '海外との頻繁な行き来が港町を育てた。' },
          { w: '海洋', meaning: 'ocean', snippet: '広大な海洋の潮流を地図に描く。' }
        ]
      },
      {
        char: '悔', radical: '忄', axis: 'left', radIdx: range(0, 2), spineIdx: range(3, 8),
        shortGloss: 'regret', onyomi: 'カイ', kunyomi: 'く(いる)・く(やむ)',
        anchor: 'Heart (忄) turning over what passed — regret and resolve.',
        words: [
          { w: '後悔', meaning: 'regret · remorse', snippet: '後悔のない道を一歩ずつ選ぶ。' },
          { w: '悔しい', meaning: 'mortifying · vexing', snippet: 'あと一歩で届かなかった記憶が悔しい。' },
          { w: '悔やむ', meaning: 'to regret · mourn', snippet: '過ぎた言葉をいつまでも悔やむ必要はない。' }
        ]
      },
      {
        char: '梅', radical: '木', axis: 'left', radIdx: range(0, 3), spineIdx: range(4, 9),
        shortGloss: 'plum · ume', onyomi: 'バイ', kunyomi: 'うめ',
        anchor: 'Wood (木) blooming in late winter rain — diverges cleanly to バイ / うめ.',
        words: [
          { w: '梅雨', meaning: 'rainy season', snippet: '梅雨の海岸で、湿った風が頬をなでる。' },
          { w: '梅干し', meaning: 'pickled plum', snippet: '白い御飯に赤い梅干しをのせる。' },
          { w: '紅梅', meaning: 'red plum blossom', snippet: '冷たい朝の庭で紅梅がほころぶ。' }
        ]
      },
      {
        char: '敏', radical: '攵', axis: 'right', radIdx: range(6, 9), spineIdx: range(0, 5),
        shortGloss: 'keen · agile', onyomi: 'ビン', kunyomi: 'さと(い)',
        anchor: '毎 pressed by Strike (攵) — sharp, responsive agility (read ビン).',
        words: [
          { w: '敏感', meaning: 'sensitive · keen', snippet: '敏感に風を読みながら舵をとる。' },
          { w: '機敏', meaning: 'nimble · prompt', snippet: '変化に対して機敏に動く。' },
          { w: '鋭敏', meaning: 'sharp · acute', snippet: '職人の指先はわずかな段差にも鋭敏だ。' }
        ]
      },
      {
        char: '繁', radical: '糸', axis: 'bottom', radIdx: range(10, 15), spineIdx: range(0, 9),
        shortGloss: 'flourish · dense', onyomi: 'ハン', kunyomi: 'しげ(る)',
        anchor: 'Thread (糸) dense beneath 敏 — thick, flourishing abundance (read ハン).',
        words: [
          { w: '頻繁', meaning: 'frequent · incessant', snippet: '海外との頻繁な行き来が港町を支える。' },
          { w: '繁栄', meaning: 'prosperity · flourish', snippet: '穏やかな交易が町の繁栄を築いた。' },
          { w: '繁盛', meaning: 'thriving business', snippet: '路地裏の小さな食堂が今日も繁盛している。' }
        ]
      }
    ]
  }
];

/** Radical-world bridges linking families on the Macro Atlas. */
const RADICAL_BRIDGES = [
  { radical: '糸', label: 'Thread World (糸)', families: ['shoku', 'kou', 'bou', 'mai'], kanji: ['織', '組', '紅', '紡', '繁'] },
  { radical: '氵', label: 'Water World (氵)', families: ['sei', 'kou', 'hou', 'chuu', 'mai'], kanji: ['清', '江', '泡', '注', '海'] },
  { radical: '言', label: 'Speech World (言)', families: ['shoku', 'sei', 'bou'], kanji: ['識', '請', '訪'] },
  { radical: '木', label: 'Wood World (木)', families: ['han', 'chuu', 'mai'], kanji: ['板', '柱', '梅'] }
];

// Validate and compile all 8 families + 41 kanji from share_alike corpus!
const compiledFamilies = [];
const allKanji = {};
const allCompounds = {};

let totalKanjiCount = 0;

for (const fam of FAMILY_SPECS) {
  let spineStrokes = strokesJson[fam.spine];
  if (!spineStrokes && fam.spineSourceKanji) {
    // Borrow real KanjiVG right-half strokes from the verified family kanji (e.g. 織 for 戠)
    const sourceMember = fam.members.find((m) => m.char === fam.spineSourceKanji);
    const full = strokesJson[fam.spineSourceKanji];
    spineStrokes = sourceMember.spineIdx.map((i) => full[i]);
  }
  if (!spineStrokes || !spineStrokes.length) {
    throw new Error(`Missing spine strokes for family ${fam.spine}`);
  }

  const familyCompounds = [];
  const compiledMembers = [];

  for (const m of fam.members) {
    const kData = kanjiJson[m.char];
    const strokes = strokesJson[m.char];
    if (!kData) throw new Error(`Missing kanji.json entry for ${m.char}`);
    if (!strokes || !strokes.length) throw new Error(`Missing strokes.json entry for ${m.char}`);

    // Cross-verify against kanji-structure.json where present
    const struct = structJson[m.char];
    let radIdx = m.radIdx;
    let spineIdx = m.spineIdx;
    if (struct && Array.isArray(struct.groups)) {
      const radGroup = struct.groups.find((g) => g.attributes && g.attributes['{http://kanjivg.tagaini.net}radical'] === 'general');
      if (radGroup && Array.isArray(radGroup.strokeIndices) && radGroup.strokeIndices.length === radIdx.length) {
        radIdx = radGroup.strokeIndices;
        spineIdx = strokes.map((_, i) => i).filter((i) => !radIdx.includes(i));
      }
    }

    // Sanity check exact partition of 0..strokes.length-1
    const merged = [...radIdx, ...spineIdx].sort((a, b) => a - b);
    if (merged.length !== strokes.length || merged.some((v, idx) => v !== idx)) {
      throw new Error(`Stroke partition mismatch for ${m.char}: got ${merged.length} vs ${strokes.length}`);
    }

    const radPaths = radIdx.map((i) => strokes[i]);
    const spinePaths = spineIdx.map((i) => strokes[i]);
    const radBox = computeStrokeBox(radPaths);
    const spineBox = computeStrokeBox(spinePaths);
    const axisInfo = AXIS_VECTORS[m.axis];
    if (!axisInfo) throw new Error(`Unknown axis "${m.axis}" for ${m.char}`);

    const rad214 = rad214Json[String(kData.rad)];
    const words = m.words.map((wSpec) => {
      const comp = resolveWord(wSpec.w, m.char, wSpec);
      comp.familyId = fam.id;
      comp.radical = m.radical;
      familyCompounds.push(comp);
      allCompounds[comp.word] = comp;
      return comp.word;
    });

    const record = {
      char: m.char,
      familyId: fam.id,
      spine: m.spineOverride || fam.spine,
      companion: Boolean(m.companion),
      radical: m.radical,
      radicalNumber: kData.rad,
      radicalNameJa: rad214?.name || '',
      axis: m.axis,
      vector: axisInfo,
      onyomi: m.onyomi || (kData.on || []).slice(0, 2).join('・'),
      kunyomi: m.kunyomi !== undefined ? m.kunyomi : (kData.kun || []).slice(0, 2).join('・'),
      meaning: m.shortGloss || (kData.m || '').toLowerCase(),
      corpusGloss: kData.m || '',
      ruleBend: m.ruleBend || '',
      anchor: m.anchor,
      strokeCount: strokes.length,
      strokes,
      radicalIndices: radIdx,
      spineIndices: spineIdx,
      radicalBox: radBox,
      spineBox: spineBox,
      words
    };

    allKanji[m.char] = record;
    compiledMembers.push(m.char);
    totalKanjiCount++;
  }

  // Verify every word referenced in family sentences exists in allCompounds
  for (const s of fam.sentences) {
    for (const seg of s.segments) {
      if (seg.word && !allCompounds[seg.word]) {
        throw new Error(`Sentence "${s.id}" references uncompiled word "${seg.word}"`);
      }
    }
  }

  compiledFamilies.push({
    id: fam.id,
    spine: fam.spine,
    title: fam.title,
    subtitle: fam.subtitle,
    reliable: fam.reliable,
    beam: fam.beam,
    readings: fam.readings,
    bendNote: fam.bendNote,
    atlasPos: fam.atlasPos,
    spineStrokes,
    spineBox: computeStrokeBox(spineStrokes),
    members: compiledMembers,
    confusionPairs: fam.confusionPairs,
    sentences: fam.sentences,
    compounds: familyCompounds.map((c) => c.word)
  });
}

const header = `// AUTO-GENERATED by prototypes/corridor/sakai/tools/build-families.mjs
// Source: Bunki share_alike corpus (KanjiVG strokes, JMdict/words, radicals214)
// 8 authentic phonetic families · ${totalKanjiCount} real kanji · ${Object.keys(allCompounds).length} curated everyday compounds.

export const RADICAL_STYLES = ${JSON.stringify(RADICAL_STYLES, null, 2)};

export const RADICAL_BRIDGES = ${JSON.stringify(RADICAL_BRIDGES, null, 2)};

export const FAMILIES = ${JSON.stringify(compiledFamilies, null, 2)};

export const FAMILY_BY_ID = Object.freeze(Object.fromEntries(FAMILIES.map((f) => [f.id, f])));

export const KANJI_BY_CHAR = ${JSON.stringify(allKanji, null, 2)};

export const COMPOUND_BY_WORD = ${JSON.stringify(allCompounds, null, 2)};

export const ALL_COMPOUNDS = Object.freeze(Object.values(COMPOUND_BY_WORD));
`;

writeFileSync(OUT_FILE, header, 'utf8');
console.log(`Compiled ${compiledFamilies.length} families, ${totalKanjiCount} kanji, ${Object.keys(allCompounds).length} everyday compounds -> ${OUT_FILE}`);
