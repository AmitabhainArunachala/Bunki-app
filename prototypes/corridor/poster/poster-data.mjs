// BUNKI Interactive Kanji Wall (漢字一覧表) — Full 5,477 Kanji Kentei, Shared Parts & Listed On-Readings,
// Compounding Unlock Frontier & Multi-Filter Engine.
// 100% real linguistic signals from D.kanji, D.radInfo, D.words, S.srs, star7/wall.json, skip.json & idioms.json.

import { kataToHira, FLAGSHIP_KANJI, FLAGSHIP_WORDS, radicalMeta } from '../living-world/lw-data.mjs';
import { romajiToHiragana } from '../modules/romaji-kana.mjs';

const HERE = new URL('.', import.meta.url);

export const PAPER_STOCKS = [
  {
    id: 'washi', label: 'Washi', ja: '和紙', dark: false,
    desk: '#ebe3d0', sheet: '#f9f4e8', sheetEdge: 'rgba(28,34,44,0.22)',
    ink: '#171e29', inkMid: 'rgba(23,30,41,0.62)', inkSoft: 'rgba(23,30,41,0.34)',
    gridLine: 'rgba(23,30,41,0.09)', marginRule: 'rgba(23,30,41,0.16)',
    accentShu: '#b83b2a', accentAi: '#1f4b82', accentGold: '#9c6e18', accentTeal: '#0f7a80',
    swatch: '#f6f0e2',
  },
  {
    id: 'ivory', label: 'Ivory', ja: '生成', dark: false,
    desk: '#e6e4df', sheet: '#fcfbf8', sheetEdge: 'rgba(20,24,30,0.18)',
    ink: '#11151b', inkMid: 'rgba(17,21,27,0.58)', inkSoft: 'rgba(17,21,27,0.30)',
    gridLine: 'rgba(17,21,27,0.08)', marginRule: 'rgba(17,21,27,0.15)',
    accentShu: '#bd3324', accentAi: '#1c4478', accentGold: '#9a6b18', accentTeal: '#0d757c',
    swatch: '#fcfbf8',
  },
  {
    id: 'indigo', label: 'Indigo', ja: '藍図', dark: true,
    desk: '#091121', sheet: '#101d35', sheetEdge: 'rgba(235,228,212,0.22)',
    ink: '#f3ede0', inkMid: 'rgba(243,237,224,0.66)', inkSoft: 'rgba(243,237,224,0.34)',
    gridLine: 'rgba(243,237,224,0.09)', marginRule: 'rgba(243,237,224,0.18)',
    accentShu: '#ee7564', accentAi: '#73b0ff', accentGold: '#f0c86e', accentTeal: '#4ad8de',
    swatch: '#152747',
  },
  {
    id: 'sumi', label: 'Sumi', ja: '墨夜', dark: true,
    desk: '#0a0b0e', sheet: '#13151a', sheetEdge: 'rgba(238,233,222,0.20)',
    ink: '#f2ece0', inkMid: 'rgba(242,236,224,0.62)', inkSoft: 'rgba(242,236,224,0.32)',
    gridLine: 'rgba(242,236,224,0.08)', marginRule: 'rgba(242,236,224,0.16)',
    accentShu: '#f07160', accentAi: '#7db4ff', accentGold: '#efc76e', accentTeal: '#50dce2',
    swatch: '#16181f',
  },
];

export const RADICAL_REALMS = [
  { id: 'people', name: 'People & Body',  mark: '人', color: '#b5435e', darkColor: '#f27f9b', rads: new Set('人儿女子父毋老士臣氏己自身尸肉骨血歹疒足止走立尢癶夂夊舛頁首面目見耳鼻髟齒舌'.split('')), nameJa: '人と体' },
  { id: 'mind',   name: 'Speech & Heart', mark: '言', color: '#b87618', darkColor: '#f2be5c', rads: new Set('口欠言曰音文心示鬼卜'.split('')), nameJa: '言葉と心' },
  { id: 'hand',   name: 'Hand & Action',  mark: '手', color: '#b04e28', darkColor: '#f28c61', rads: new Set('手又寸廾爪勹支攵聿力'.split('')), nameJa: '手と行い' },
  { id: 'nature', name: 'Water, Earth & Sky', mark: '水', color: '#1b7385', darkColor: '#52c8de', rads: new Set('水冫巛雨气風火土田山石厂阜谷穴金玉日月夕白赤靑青黃黄黑黒玄色'.split('')), nameJa: '水・大地・空' },
  { id: 'life',   name: 'Plants & Animals', mark: '木', color: '#29784a', darkColor: '#5dcf8a', rads: new Set('生木片竹艸牛羊馬犬豕鹿虍鼠鳥隹飛羽魚貝虫角彐毛皮'.split('')), nameJa: '草木と生き物' },
  { id: 'craft',  name: 'Thread & Food',  mark: '糸', color: '#6f48a3', darkColor: '#ba94f2', rads: new Set('革糸幺麻巾衣疋禾米麥麦豆食酉甘辛香鹵鬯'.split('')), nameJa: '糸と食' },
  { id: 'house',  name: 'Houses, Tools & Roads', mark: '宀', color: '#29579e', darkColor: '#73abfa', rads: new Set('皿缶瓦臼斗匕工用耒网鼓卩斤刀弓矢弋戈矛殳宀冖襾亠广戶戸門囗冂匸凵几車舟行彳辵廴方邑里'.split('')), nameJa: '家・道具・道' },
  { id: 'marks',  name: 'Numbers & Marks', mark: '一', color: '#586472', darkColor: '#9fb0c4', rads: new Set('一二八十丨丶丿乙亅厶彡小大長高比齊斉非无而釆入至干辰艮'.split('')), nameJa: '数と印' },
];

export const SCHOOL_GRADES = [
  { id: 'g1',  kr: 1,  short: 'G1',  label: 'Grade 1',  ja: '小1', color: '#b83b2a', darkColor: '#f27666', labelJa: '小学1年' },
  { id: 'g2',  kr: 2,  short: 'G2',  label: 'Grade 2',  ja: '小2', color: '#b9691c', darkColor: '#f4a24e', labelJa: '小学2年' },
  { id: 'g3',  kr: 3,  short: 'G3',  label: 'Grade 3',  ja: '小3', color: '#997c14', darkColor: '#e8c94e', labelJa: '小学3年' },
  { id: 'g4',  kr: 4,  short: 'G4',  label: 'Grade 4',  ja: '小4', color: '#28784b', darkColor: '#58cc89', labelJa: '小学4年' },
  { id: 'g5',  kr: 5,  short: 'G5',  label: 'Grade 5',  ja: '小5', color: '#1b7287', darkColor: '#52c5df', labelJa: '小学5年' },
  { id: 'g6',  kr: 6,  short: 'G6',  label: 'Grade 6',  ja: '小6', color: '#295299', darkColor: '#72a3f5', labelJa: '小学6年' },
  { id: 'sec', kr: 7,  short: 'Sec', label: 'Secondary (Jōyō)', ja: '中学', color: '#61488e', darkColor: '#ae92e6', labelJa: '中学（常用漢字）' },
  { id: 'ext', kr: 11, short: '1級+', label: 'Beyond Jōyō (Pre-1/1)', ja: '準1・1級', color: '#82465b', darkColor: '#d48ca5', labelJa: '常用漢字の外（準1級・1級）' },
];

export const KANKEN_LEVELS = [
  { id: '10級', tier: 1,  short: '10級', label: 'Kanken 10',    sub: 'Grade 1',     officialCum: '80',      color: '#b83b2a', darkColor: '#f27666', labelJa: '漢検10級', subJa: '小学1年' },
  { id: '9級',  tier: 2,  short: '9級',  label: 'Kanken 9',     sub: 'Grade 2',     officialCum: '240',     color: '#c25a1e', darkColor: '#f59252', labelJa: '漢検9級', subJa: '小学2年' },
  { id: '8級',  tier: 3,  short: '8級',  label: 'Kanken 8',     sub: 'Grade 3',     officialCum: '440',     color: '#ad7714', darkColor: '#edb74e', labelJa: '漢検8級', subJa: '小学3年' },
  { id: '7級',  tier: 4,  short: '7級',  label: 'Kanken 7',     sub: 'Grade 4',     officialCum: '642',     color: '#637e1c', darkColor: '#a8cc4b', labelJa: '漢検7級', subJa: '小学4年' },
  { id: '6級',  tier: 5,  short: '6級',  label: 'Kanken 6',     sub: 'Grade 5',     officialCum: '835',     color: '#237a4e', darkColor: '#54cf8d', labelJa: '漢検6級', subJa: '小学5年' },
  { id: '5級',  tier: 6,  short: '5級',  label: 'Kanken 5',     sub: 'Grade 6',     officialCum: '1,026',   color: '#197587', darkColor: '#4cc8df', labelJa: '漢検5級', subJa: '小学6年' },
  { id: '4級',  tier: 7,  short: '4級',  label: 'Kanken 4',     sub: 'Mid School',  officialCum: '1,339',   color: '#245ea1', darkColor: '#63a3f5', labelJa: '漢検4級', subJa: '中学' },
  { id: '3級',  tier: 8,  short: '3級',  label: 'Kanken 3',     sub: 'Mid School',  officialCum: '1,623',   color: '#3c4c99', darkColor: '#8195f5', labelJa: '漢検3級', subJa: '中学' },
  { id: '準2級', tier: 9, short: '準2',  label: 'Kanken Pre-2', sub: 'High School', officialCum: '1,951',   color: '#5d4499', darkColor: '#a78aed', labelJa: '漢検準2級', subJa: '高校' },
  { id: '2級',  tier: 10, short: '2級',  label: 'Kanken 2',     sub: 'All Jōyō',    officialCum: '2,136',   color: '#7a3c8c', darkColor: '#c87ed9', labelJa: '漢検2級', subJa: '常用漢字すべて' },
  { id: '準1級', tier: 11, short: '準1', label: 'Kanken Pre-1', sub: 'Advanced',    officialCum: '~3,000',  color: '#963768', darkColor: '#e475af', labelJa: '漢検準1級', subJa: '上級' },
  { id: '1級',  tier: 12, short: '1級',  label: 'Kanken 1',     sub: 'Master',      officialCum: '~6,000',  color: '#85243b', darkColor: '#e25f7f', labelJa: '漢検1級', subJa: '最上級' },
];

export const KKLD_EXT_KANKEN_META = {
  id: '', tier: 13, short: 'KKLD', label: 'KKLD Extended', sub: 'Outside Kanken 1–10級',
  labelJa: 'KKLDのみの字', subJa: '漢検の級の外',
  officialCum: '', color: '#7a5a64', darkColor: '#c9a0ad',
};

export const JLPT_LEVELS = [
  { id: 'N5', short: 'N5', label: 'JLPT N5 (Est.)', sub: 'Foundations · Est.', color: '#bc581b', darkColor: '#f59958', labelJa: 'JLPT N5（推定）', subJa: '入門・推定' },
  { id: 'N4', short: 'N4', label: 'JLPT N4 (Est.)', sub: 'Basic · Est.',       color: '#997a15', darkColor: '#e8c652', labelJa: 'JLPT N4（推定）', subJa: '基礎・推定' },
  { id: 'N3', short: 'N3', label: 'JLPT N3 (Est.)', sub: 'Everyday · Est.',    color: '#25794d', darkColor: '#56cf8d', labelJa: 'JLPT N3（推定）', subJa: '日常・推定' },
  { id: 'N2', short: 'N2', label: 'JLPT N2 (Est.)', sub: 'Fluent Core · Est.', color: '#245ea1', darkColor: '#6aa7f5', labelJa: 'JLPT N2（推定）', subJa: '応用・推定' },
  { id: 'N1', short: 'N1', label: 'JLPT N1 (Est.)', sub: 'Mastery · Est.',     color: '#6b459a', darkColor: '#b389ed', labelJa: 'JLPT N1（推定）', subJa: '上級・推定' },
];

export const SKIP_SHAPES = [
  { id: '1', mark: '⿰', short: 'Left–Right', label: 'Left–Right (⿰)', sub: 'Side-by-side radical + core', color: '#24599c', darkColor: '#6ca8f7', shortJa: '左右', labelJa: '左右に分かれる形（⿰）', subJa: '左の部分と右の部分' },
  { id: '2', mark: '⿱', short: 'Top–Bottom', label: 'Top–Bottom (⿱)', sub: 'Stacked crown & base',        color: '#25794d', darkColor: '#57cf8f', shortJa: '上下', labelJa: '上下に分かれる形（⿱）', subJa: '上の部分と下の部分' },
  { id: '3', mark: '⿴', short: 'Enclosure',  label: 'Enclosure (⿴)',  sub: 'Frame, roof or trail wrap',   color: '#b53f2c', darkColor: '#f27866', shortJa: '囲み', labelJa: '囲む形（⿴）', subJa: '外側が内側を囲む' },
  { id: '4', mark: '◉', short: 'Solid',      label: 'Solid Form (◉)',  sub: 'Single indivisible glyph',    color: '#9b7416', darkColor: '#ebc352', shortJa: '全体', labelJa: '分かれない形（◉）', subJa: '一つにまとまった字' },
];

// Classical 7 Japanese Kanji Radical Positions (部首の7分類 — Shin Kangorin, Kanken & New Nelson taxonomy)
export const RADICAL_POSITIONS = [
  { id: 'へん',     kanji: '偏', roma: 'Hen',     en: 'Left Side',    ex: '亻 氵 扌 忄', desc: 'Sits on the left side — usually signals semantic domain (hand, water, heart, person)', descJa: '字の左側。手・水・心・人など、意味の分野を示すことが多い' },
  { id: 'つくり',   kanji: '旁', roma: 'Tsukuri', en: 'Right Side',   ex: '刂 頁 攵 欠', desc: 'Sits on the right side — often carries action, blade, head, or phonetic role', descJa: '字の右側。動作・刃物・頭などのほか、音を示すこともある' },
  { id: 'かんむり', kanji: '冠', roma: 'Kanmuri', en: 'Top Crown',    ex: '艹 宀 竹 雨', desc: 'Crowns the top — roofs, sky, rain, plants, bamboo', descJa: '字の上側。屋根・雨・草・竹など' },
  { id: 'あし',     kanji: '脚', roma: 'Ashi',    en: 'Bottom Base',  ex: '灬 心 皿 貝', desc: 'Supports from beneath — hearth fire, heart, vessel, wealth', descJa: '字の下側。火・心・皿・貝など' },
  { id: 'たれ',     kanji: '垂', roma: 'Tare',    en: 'Top-Left Hang',ex: '广 疒 尸 厂', desc: 'Drapes over top & left like eaves, cliff, or shelter', descJa: '上から左へ垂れる。ひさしやがけなど' },
  { id: 'にょう',   kanji: '繞', roma: 'Nyō',     en: 'L-Wrap Trail', ex: '辶 廴 走 鬼', desc: 'Cradles left & bottom — roads, movement, walking', descJa: '左から下へ続く。道や歩みなど' },
  { id: 'かまえ',   kanji: '構', roma: 'Kamae',   en: 'Enclosure',    ex: '囗 門 匚 勹', desc: 'Frames 3 or 4 sides — gates, borders, containers', descJa: '三方か四方を囲む。門や囲いなど' },
  { id: '独立',     kanji: '独', roma: 'Solo',    en: 'Standalone',   ex: '一 日 山 龍', desc: 'Self-contained radicals or shifting positions across kanji', descJa: 'それだけで立つ部首や、字によって位置が変わる部首' },
];

// Canonical Kangxi #1–#214 radical stroke counts (universal dictionary index standard)
const KANGXI_STROKE_BOUNDS = [
  [1, 6, 1], [7, 29, 2], [30, 60, 3], [61, 94, 4], [95, 117, 5], [118, 146, 6],
  [147, 166, 7], [167, 175, 8], [176, 186, 9], [187, 194, 10], [195, 200, 11],
  [201, 204, 12], [205, 208, 13], [209, 210, 14], [211, 211, 15], [212, 213, 16], [214, 214, 17],
];
export function kangxiStrokes(num) {
  for (const [lo, hi, st] of KANGXI_STROKE_BOUNDS) {
    if (num >= lo && num <= hi) return st;
  }
  return 0;
}

// Real FSRS-6 Review Enrollment + Orthogonal Evidence Channels (Bokuten × Maki-e × Shuten × Kenten)
export const SRS_TIERS = [
  { id: 'due',      label: 'Due Now',        short: 'Due',      color: '#b83b2a', darkColor: '#f07160', desc: 'Enrolled kanji due for review (朱点 Shuten stamp)', labelJa: '復習の時期', shortJa: '復習', descJa: '復習の時期が来た漢字' },
  { id: 'learning', label: 'Learning',       short: 'Learning', color: '#b88b2e', darkColor: '#e3be68', desc: 'Enrolled kanji in early Maki-e gold stage', labelJa: '学習中', shortJa: '学習中', descJa: '復習を始めたばかりの漢字' },
  { id: 'growing',  label: 'Growing',        short: 'Growing',  color: '#a37114', darkColor: '#ebb952', desc: 'Enrolled kanji building multi-day stability', labelJa: '定着中', shortJa: '定着中', descJa: '復習の間隔が4日以上21日未満の漢字' },
  { id: 'mastered', label: 'Strong',         short: 'Strong',   color: '#885808', darkColor: '#f6d272', desc: 'Enrolled kanji with high FSRS confidence (≥ 21d)', labelJa: '定着', shortJa: '定着', descJa: '復習の間隔が21日以上の漢字' },
  { id: 'frontier', label: 'Suggested Next', short: 'Next',     color: '#0f7a80', darkColor: '#4ad8de', desc: '1 step away via sound, compound, or radical (0% fill)', labelJa: '次のおすすめ', shortJa: '次', descJa: '音・熟語・部首で、復習中の漢字とつながる漢字' },
  { id: 'unseen',   label: 'Unexplored',     short: 'Unseen',   color: '#979184', darkColor: '#56657c', desc: 'Further out on the horizon (pale tan-boku ink)', labelJa: 'まだ見ていない', shortJa: '未学習', descJa: 'これから出会う漢字' },
];

export const FREQ_BANDS = [
  { id: 'f1', max: 250,  short: 'Top 250',  label: 'Top 250 · Core',       color: '#b83b2a', darkColor: '#f27666', shortJa: '上位250', labelJa: '上位250字' },
  { id: 'f2', max: 600,  short: '251–600',  label: '251–600 · Essential',  color: '#bc6c1d', darkColor: '#f2a452', labelJa: '251〜600位' },
  { id: 'f3', max: 1100, short: '601–1100', label: '601–1,100 · Daily',    color: '#27784d', darkColor: '#57cf8f', labelJa: '601〜1,100位' },
  { id: 'f4', max: 1700, short: '1101–1700',label: '1,101–1,700 · Fluent', color: '#245d9e', darkColor: '#6ba8f5', labelJa: '1,101〜1,700位' },
  { id: 'f5', max: 9999, short: '1701+',    label: '1,701+ · Complete',    color: '#63537d', darkColor: '#a696c9', labelJa: '1,701位から' },
];

export const STROKE_BANDS = [
  { id: 's1', min: 1,  max: 4,  short: '1–4画',  label: '1–4 Strokes',  color: '#28784b', darkColor: '#58cc89', labelJa: '1〜4画' },
  { id: 's2', min: 5,  max: 8,  short: '5–8画',  label: '5–8 Strokes',  color: '#1b7287', darkColor: '#52c5df', labelJa: '5〜8画' },
  { id: 's3', min: 9,  max: 12, short: '9–12画', label: '9–12 Strokes', color: '#295299', darkColor: '#72a3f5', labelJa: '9〜12画' },
  { id: 's4', min: 13, max: 16, short: '13–16画',label: '13–16 Strokes',color: '#734796', darkColor: '#b78ef0', labelJa: '13〜16画' },
  { id: 's5', min: 17, max: 99, short: '17+画',  label: '17+ Strokes',  color: '#a8364a', darkColor: '#eb6e84', shortJa: '17画〜', labelJa: '17画以上' },
];

export const ORDER_MODES = [
  { id: 'grade',    label: 'School Grade',     ja: '小1–中学', desc: 'Japanese MEXT school sequence', labelJa: '学年順', descJa: '学校で習う順' },
  { id: 'dict',     label: 'Dictionary Order', ja: '部首＋画数', desc: 'Classic Kangxi 1–214 + residual strokes (Shin Kangorin / Nelson)', labelJa: '部首と画数順', descJa: '漢和辞典と同じ並び' },
  { id: 'kkld',     label: 'Kodansha KKLD',    ja: 'SKIP辞典順', desc: 'Kodansha Kanji Learner’s Dictionary (SKIP index order)', labelJa: '講談社KKLD順', descJa: '講談社の索引（SKIP）の並び' },
  { id: 'kanken',   label: 'Kanken Level',     ja: '10級–1級', desc: 'All 12 official Kanji Kentei tiers', labelJa: '漢検の級順', descJa: '漢字検定の12の級' },
  { id: 'radical',  label: 'Radical Realms',   ja: '八界部首',  desc: '214 Kangxi radicals grouped by semantic realm', labelJa: '部首のまとまり', descJa: '214の部首を意味で8つに分けた並び' },
  { id: 'freq',     label: 'Real Frequency',   ja: '出現頻度', desc: 'Most-read everyday kanji first', labelJa: '出現頻度順', descJa: 'よく使う漢字から' },
  { id: 'phonetic', label: 'Shared Readings',  ja: '共通音',   desc: 'Kanji sharing a written part and listed on-readings', labelJa: '音の共通部品', descJa: '同じ部品と音読みを持つ漢字ごと' },
  { id: 'shape',    label: 'Structural Shape', ja: 'SKIP 形',  desc: 'Left–Right, Top–Bottom, Enclosure, Solid', labelJa: '字の形', descJa: '左右・上下・囲み・全体' },
  { id: 'jlpt',     label: 'JLPT Level',       ja: 'N5–N1',    desc: 'JLPT proficiency bands', labelJa: 'JLPTのレベル順', descJa: 'N5からN1まで' },
  { id: 'strokes',  label: 'Stroke Count',     ja: '画数順',   desc: 'From 1 stroke to 30+ strokes', labelJa: '画数順', descJa: '1画から30画以上まで' },
  { id: 'srs',      label: 'Mastery & Frontier', ja: '記憶度', desc: 'Due → Learning → Strong → Ready to Unlock', labelJa: '復習の状況順', descJa: '復習の時期、学習中、定着、次のおすすめの順' },
];

export const COLOR_MODES = [
  { id: 'mono',    label: 'Monochrome Ink',     ja: '墨・白', desc: 'Pure museum black-and-white broadsheet', labelJa: '墨一色', descJa: '色を付けない一覧' },
  { id: 'srs',     label: 'Study Landscape',    ja: '金・朱', desc: 'Maki-e gold review, vermilion due, indigo word thread, crop-mark frontier & Kenten practice', labelJa: '学習の様子', descJa: '復習中は金、時期が来たら朱' },
  { id: 'funky',   label: 'Order Remix',        ja: '極彩順', desc: 'High-contrast vivid palette where tile emphasis follows real frequency & standing', labelJa: '鮮やかな配色', descJa: '部首のまとまりごとの鮮やかな色' },
  { id: 'grade',   label: 'School Grade',       ja: '学年',   desc: 'Mineral ink bands per MEXT school grade', labelJa: '学年', descJa: '学年ごとの色' },
  { id: 'kanken',  label: 'Kanken Level',       ja: '漢検',   desc: '12-step mineral ink ramp (10級–1級)', labelJa: '漢検の級', descJa: '10級から1級まで、12の色' },
  { id: 'freq',    label: 'Frequency Heatmap',  ja: '頻度',   desc: 'Core everyday kanji vs rare', labelJa: '出現頻度', descJa: 'よく使う字とまれな字' },
  { id: 'jlpt',    label: 'JLPT (Est.)',        ja: 'JLPT',   desc: 'Estimated N5 through N1 mineral tiers', labelJa: 'JLPT（推定）', descJa: 'N5からN1までの色' },
  { id: 'realm',   label: 'Radical Realm',      ja: '八界',   desc: '8 semantic realms matching Living Sky', labelJa: '部首のまとまり', descJa: '意味で分けた8つのまとまり' },
  { id: 'shape',   label: 'Structural Shape',   ja: '形',     desc: 'SKIP architectural geometry', labelJa: '字の形', descJa: 'SKIPの4つの形' },
  { id: 'strokes', label: 'Stroke Density',     ja: '画数',   desc: 'Simple strokes to dense calligraphy', labelJa: '画数', descJa: '画数の少ない字から多い字まで' },
];

// Scale mode dimensions — makes Scale instantly obvious & illuminating!
export const SCALE_METRICS = [
  { id: 'freq',  label: 'Real-World Frequency', short: 'Frequency', desc: 'Top 100 everyday kanji tower at 3× — see which kanji carry 50% of all Japanese reading!', labelJa: '出現頻度', shortJa: '頻度', descJa: 'よく使う漢字ほど大きくなります。上位100字は約3倍です。' },
  { id: 'words', label: 'Compound Word Power',  short: 'Word Power', desc: 'Kanji that unlock 60–200 everyday compound words tower largest!', labelJa: '熟語の数', shortJa: '熟語の数', descJa: '熟語を多く作る漢字ほど大きくなります。' },
  { id: 'grade', label: 'School Grade Priority',short: 'Grade',      desc: 'Elementary Grade 1–2 monumental (2.4×) down to Secondary & Kanken 1', labelJa: '学年', shortJa: '学年', descJa: '小学1・2年の漢字がいちばん大きく、上の学年ほど小さくなります。' },
  { id: 'srs',   label: 'My Mastery Focus',     short: 'Mastery',    desc: 'Due & Learning kanji pop large so you spot what needs attention immediately', labelJa: '復習の状況', shortJa: '復習', descJa: '復習の時期が来た漢字と学習中の漢字が大きくなります。' },
];

// Hyper-vivid kaleidoscopic palette for FUNKY REMIX (Takashi Murakami x Risograph Pop-Art!)
export const FUNKY_PALETTE = [
  '#ff2a85', // laser magenta
  '#00e5ff', // electric cyan
  '#ffe600', // acid sun yellow
  '#ff6b00', // neon tangerine
  '#b55cff', // ultraviolet
  '#00ff94', // cyber mint
  '#ff3b30', // pop vermilion
  '#3898ff', // hyper cobalt
  '#ff77e9', // bubblegum neon
  '#aaff00', // chartreuse volt
];

// Classical 50-On Japanese Dictionary Rows (五十音索引)
export const KANA_ROWS = [
  { id: 'あ', label: 'あ行', roma: 'a',  chars: 'あいうえお' },
  { id: 'か', label: 'か行', roma: 'ka', chars: 'かきくけこがぎぐげご' },
  { id: 'さ', label: 'さ行', roma: 'sa', chars: 'さしすせそざじずぜぞ' },
  { id: 'た', label: 'た行', roma: 'ta', chars: 'たちつてとっだぢづでど' },
  { id: 'な', label: 'な行', roma: 'na', chars: 'なにぬねの' },
  { id: 'は', label: 'は行', roma: 'ha', chars: 'はひふへほばびぶべぼぱぴぷぺぽ' },
  { id: 'ま', label: 'ま行', roma: 'ma', chars: 'まみむめも' },
  { id: 'や', label: 'や行', roma: 'ya', chars: 'やゆよ' },
  { id: 'ら', label: 'ら行', roma: 'ra', chars: 'らりるれろ' },
  { id: 'わ', label: 'わ行', roma: 'wa', chars: 'わをん' },
];

const RAD_ENGLISH = {
  1: 'one', 2: 'line', 4: 'slash', 6: 'hook', 7: 'two', 8: 'lid', 9: 'person', 10: 'legs',
  12: 'eight', 14: 'cover', 15: 'ice', 16: 'table', 18: 'knife / sword', 19: 'power', 20: 'wrap',
  21: 'spoon', 22: 'box', 24: 'ten', 26: 'seal', 27: 'cliff', 29: 'right hand', 30: 'mouth',
  31: 'enclosure', 32: 'earth / soil', 33: 'scholar', 36: 'evening', 37: 'big', 38: 'woman',
  39: 'child', 40: 'roof', 41: 'inch / thumb', 42: 'small', 44: 'corpse / body', 46: 'mountain',
  47: 'river', 48: 'craft / work', 49: 'self', 50: 'cloth', 51: 'dry', 53: 'shelter', 54: 'stride',
  57: 'bow', 59: 'hair / pattern', 60: 'step', 61: 'heart / mind', 62: 'halberd', 63: 'door',
  64: 'hand', 66: 'strike / action', 67: 'writing', 69: 'axe', 70: 'direction', 72: 'sun / day',
  73: 'say', 74: 'moon / flesh', 75: 'tree / wood', 76: 'lack / yawn', 77: 'stop', 78: 'death',
  79: 'weapon', 80: 'mother', 82: 'fur', 84: 'air / spirit', 85: 'water', 86: 'fire', 87: 'claw',
  89: 'mix', 93: 'cow', 94: 'dog / beast', 96: 'jewel / king', 100: 'life', 101: 'use',
  102: 'rice field', 104: 'sickness', 106: 'white', 107: 'skin', 108: 'dish', 109: 'eye',
  111: 'arrow', 112: 'stone', 113: 'spirit / altar', 115: 'grain', 116: 'cave / hole', 117: 'stand',
  118: 'bamboo', 119: 'rice', 120: 'thread / silk', 122: 'net', 123: 'sheep', 124: 'feather',
  125: 'old', 128: 'ear', 130: 'flesh / meat', 131: 'minister', 132: 'self', 133: 'arrive',
  135: 'tongue', 137: 'boat', 140: 'grass / plant', 141: 'tiger', 142: 'insect', 143: 'blood',
  144: 'go', 145: 'clothing', 146: 'west / cover', 147: 'see', 148: 'horn', 149: 'speech / word',
  151: 'bean', 152: 'pig', 154: 'shell / money', 155: 'red', 156: 'run', 157: 'foot', 158: 'body',
  159: 'vehicle / car', 160: 'spicy', 162: 'walk / road', 163: 'village (right 阝)', 164: 'sake / jar',
  166: 'village', 167: 'metal / gold', 168: 'long', 169: 'gate', 170: 'mound / hill (left 阝)',
  172: 'short bird', 173: 'rain', 174: 'blue / green', 175: 'wrong', 176: 'face', 177: 'leather',
  180: 'sound', 181: 'head / page', 182: 'wind', 183: 'fly', 184: 'food / eat', 185: 'neck / head',
  186: 'fragrance', 187: 'horse', 188: 'bone', 189: 'tall', 195: 'fish', 196: 'bird', 198: 'deer',
  199: 'wheat', 200: 'hemp', 201: 'yellow', 203: 'black', 211: 'tooth', 212: 'dragon',
};

const HIRA_TO_ROMA = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo', しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo', みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo', ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo', びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'di', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ー: '',
};

// Tiny visual strokes & generic radicals that must NEVER be mistaken for phonetic anchors
const BLOCKED_PHONETIC_PRIMITIVES = new Set(
  '一丨丶丿乙亅二亠人亻儿入八冂冖冫几凵刀刂力勹匕匚十卜卩厂厶又口囗土士夂夕大女子宀寸小尢尸屮山川巛己巾干广廴廾弋弓彐彡彳心忄手扌水氵火灬日曰月木目田糸艹辶阝六七八九三上下中小大'.split(''),
);

function hiraToRomaji(str) {
  const s = kataToHira(String(str || ''));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === 'っ' && i + 1 < s.length) {
      const next = HIRA_TO_ROMA[s.slice(i + 1, i + 3)] || HIRA_TO_ROMA[s[i + 1]] || '';
      if (next) out += next[0];
      continue;
    }
    const two = HIRA_TO_ROMA[s.slice(i, i + 2)];
    if (two != null) { out += two; i++; continue; }
    out += HIRA_TO_ROMA[s[i]] ?? s[i];
  }
  return out;
}

function onStem(hira) {
  // Exact hiragana reading: voicing is meaningful (しょう is not じょう).
  return String(hira || '');
}

function normalizeKanken(kk) {
  if (!kk) return '';
  if (kk === '1/準1級') return '1級';
  return kk;
}

function gradeMetaFor(kr, kk) {
  if (kr >= 1 && kr <= 6) return SCHOOL_GRADES[kr - 1];
  if ((kr >= 7 && kr <= 10) || ['4級', '3級', '準2級', '2級'].includes(kk)) return SCHOOL_GRADES[6];
  return SCHOOL_GRADES[7];
}

function kankenMetaFor(kk) {
  const norm = normalizeKanken(kk);
  return KANKEN_LEVELS.find((x) => x.id === norm) || KANKEN_LEVELS[KANKEN_LEVELS.length - 1];
}

function realmForRadicalChar(ch) {
  for (const r of RADICAL_REALMS) {
    if (r.rads.has(ch)) return r;
  }
  return RADICAL_REALMS[RADICAL_REALMS.length - 1];
}

function strokeBandFor(st) {
  return STROKE_BANDS.find((b) => st >= b.min && st <= b.max) || STROKE_BANDS[STROKE_BANDS.length - 1];
}

function freqBandFor(rank) {
  return FREQ_BANDS.find((b) => rank <= b.max) || FREQ_BANDS[FREQ_BANDS.length - 1];
}

function splitReadingStr(str) {
  return String(str || '').trim().split(/[\s,、・]+/).map((s) => s.trim()).filter(Boolean);
}

// Convert user-typed romaji into hiragana for search — fixes trailing 'n' ("bun" -> "ぶん", "kan" -> "かん", "ten" -> "てん")
// and yields long-vowel candidates ("kanjo" -> ["かんじょ", "かんじょう"], "bunpo" -> ["ぶんぽ", "ぶんぽう"])!
export function romajiSearchForms(raw) {
  const q = String(raw || '').trim().toLowerCase();
  if (!q || !/^[a-z'\-\s]+$/.test(q)) return [];
  const compact = q.replace(/[\s\-]+/g, '');
  // Turn trailing single 'n' into 'nn' so romajiToHiragana outputs 'ん' (bun -> ぶん, mon -> もん, kan -> かん!)
  const fixed = compact.replace(/n'/g, 'nn').replace(/(^|[^n])n$/g, '$1nn');
  const primary = romajiToHiragana(fixed);
  const forms = new Set();
  if (primary && !/[a-z]/.test(primary)) forms.add(primary);
  const rawConv = romajiToHiragana(compact);
  if (rawConv && !/[a-z]/.test(rawConv)) forms.add(rawConv);
  // Long-vowel tolerance (e.g. "kanjo" -> "かんじょう", "bunpo" -> "ぶんぽう", "jo" -> "じょう")
  for (const f of [...forms]) {
    if (/[おこそとのほもよろをごぞどぼぽょ]$/.test(f)) forms.add(`${f}う`);
    if (/[えけせてねへめれげぜでべぺ]$/.test(f)) forms.add(`${f}い`);
  }
  return [...forms];
}

export function buildPosterData(host) {
  const rawKanji = host.getAllKanji?.() || {};
  const useIndex = typeof host.loadRadicalIndex === 'function';
  let dictionary = null, loading = null;
  const radInfo = host.getRadInfo?.() || {};
  const wordsMap = host.getAllWords?.() || {};

  const bestJlptNum = new Map();
  for (const rec of Object.values(wordsMap)) {
    if (!rec?.jlpt) continue;
    const lv = typeof rec.jlpt === 'number' ? rec.jlpt : Number(String(rec.jlpt).replace(/\D/g, ''));
    if (!lv || lv < 1 || lv > 5) continue;
    const chars = rec.k && rec.k.length ? rec.k : [...(rec.w || '')];
    for (const c of chars) {
      if (!rawKanji[c]) continue;
      const cur = bestJlptNum.get(c) || 0;
      if (lv > cur) bestJlptNum.set(c, lv);
    }
  }

  const radicalsByNum = new Map();
  const UNKNOWN_RAD = {
    num: 0, char: '?', variant: '', displayChar: '?', jaName: '', jaBase: '',
    romaName: '', romaBase: '', en: '', pos: '独立', posEn: 'standalone', strokes: 0,
    realm: RADICAL_REALMS[RADICAL_REALMS.length - 1], count: 0, joyoCount: 0, searchBlob: '',
  };
  for (const [key, r] of Object.entries(radInfo)) {
    const num = Number(r.n ?? key);
    if (!num) continue;
    const ch = r.c || '';
    const v = r.var || '';
    const jaName = r.name || r.base || '';
    const jaBase = r.base || '';
    const romaName = hiraToRomaji(jaName);
    const romaBase = hiraToRomaji(jaBase);
    const en = RAD_ENGLISH[num] || radicalMeta(v || ch)?.name?.toLowerCase() || '';
    const realm = realmForRadicalChar(ch);
    const pos = r.pos || '独立';
    radicalsByNum.set(num, {
      num, char: ch, variant: v, displayChar: v || ch,
      jaName, jaBase, romaName, romaBase, en,
      pos, posEn: r.posEn || '', strokes: kangxiStrokes(num),
      realm, count: 0, joyoCount: 0,
      searchBlob: `${ch} ${v} ${jaName} ${jaBase} ${romaName} ${romaBase} ${en} ${pos} ${r.posEn || ''}`.toLowerCase(),
    });
  }

  const items = [];
  const byChar = new Map();
  const byPart = new Map();

  function buildSearchBlob(it) {
    return `${it.char} ${it.meaning.toLowerCase()} ${(it.fullMeaning || '').toLowerCase()} ${it.on.join(' ')} ${it.kun.join(' ')} ${it.radObj.searchBlob} ${it.parts.join(' ')} ${it.jlpt.toLowerCase()} ${(it.kk || '').toLowerCase()} ${it.flagshipWord || ''}`;
  }

  function makeItemFromKanjiRec(ch, rec) {
    const kr = typeof rec.kr === 'number' ? rec.kr : 0;
    const kkRaw = rec.kk || '';
    const kk = normalizeKanken(kkRaw);
    const isJoyo = (kr >= 1 && kr <= 10) || ['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級'].includes(kk);
    const radNum = !useIndex && typeof rec.rad === 'number' ? rec.rad : 0;
    const radObj = radicalsByNum.get(radNum) || UNKNOWN_RAD;

    const gradeMeta = gradeMetaFor(kr, kk);
    const kankenMeta = kankenMetaFor(kk);
    const kankenRank = KANKEN_LEVELS.findIndex((x) => x.id === kankenMeta.id);

    let jNum = bestJlptNum.get(ch) || 0;
    if (!jNum) {
      if (kr === 1) jNum = 5;
      else if (kr === 2) jNum = 4;
      else if (kr <= 4) jNum = 3;
      else if (kr <= 6) jNum = 2;
      else jNum = 1;
    }
    const jlpt = `N${jNum}`;
    const jlptMeta = JLPT_LEVELS.find((x) => x.id === jlpt) || JLPT_LEVELS[4];

    const onArr = (Array.isArray(rec.on) ? rec.on : []).map(kataToHira);
    const kunArr = (Array.isArray(rec.kun) ? rec.kun : []).map((x) => String(x).replace(/\./g, ''));
    const preferOn = onArr.length > 0 && (kr >= 3 || !kunArr.length || kunArr[0].length > 3);
    const reading = (preferOn ? onArr[0] : kunArr[0]) || onArr[0] || kunArr[0] || '';
    const meaning = rec.m ? String(rec.m).split(/[;,]/)[0].trim() : '—';
    const parts = Array.isArray(rec.parts) ? rec.parts.filter((p) => p && p !== ch) : [];
    const wordCount = host.getWordCount?.(ch) || 0;
    const isFlagship = Boolean(FLAGSHIP_KANJI[ch]);
    const flagshipWord = FLAGSHIP_KANJI[ch]?.primaryWord || '';
    const strokes = typeof rec.st === 'number' ? rec.st : 12;

    const mainScore = (isJoyo ? 0 : 10000) + (kr >= 1 && kr <= 6 ? kr * 110 : 880) - Math.min(wordCount, 220) * 2.4 + strokes;
    const guessShapeId = radObj.pos === 'へん' || radObj.pos === 'つくり' ? '1'
      : radObj.pos === 'かんむり' || radObj.pos === 'あし' ? '2'
      : radObj.pos === 'かまえ' || radObj.pos === 'たれ' || radObj.pos === 'にょう' ? '3'
      : '4';
    const shapeMeta = SKIP_SHAPES.find((s) => s.id === guessShapeId) || SKIP_SHAPES[3];

    const item = {
      char: ch,
      inBunki: true,
      inCoreKanji: true,
      inSky: true,
      inWall: false,
      wallIdx: 999999,
      meaning,
      fullMeaning: rec.m || '',
      on: onArr,
      onStems: [...new Set(onArr.map(onStem).filter(Boolean))],
      kun: kunArr,
      reading,
      strokes,
      strokeBand: strokeBandFor(strokes),
      kr, kk, kkRaw, isJoyo,
      gradeId: gradeMeta.id, gradeMeta,
      kankenMeta, kankenRank: kankenRank >= 0 ? kankenRank : 99,
      jlpt, jlptNum: jNum, jlptMeta,
      radNum, radObj, realm: radObj.realm,
      parts,
      usedAsPartIn: [],
      wordCount,
      mainScore,
      freqRank: 0,
      freqBand: FREQ_BANDS[4],
      skipCode: '',
      skipParts: null,
      skipCanonical: [],
      skipAlts: [],
      kkld: 0,
      kkld1999: 0,
      inKkld: false,
      topWord: null,
      shapeId: shapeMeta.id,
      shapeMeta,
      // Shared written-part family, limited to exact listed on-readings.
      phoneticCore: null,
      phoneticSound: '',
      phoneticReliability: 0,
      idioms: [],
      isFlagship,
      flagshipWord,
      // Live FSRS-6 Mastery + Compounding Unlock Frontier
      srsTier: 'unseen',
      srsTierMeta: SRS_TIERS[5],
      srsScore: 0,
      srsDetail: 'Not yet in SRS',
      srsDays: 0,
      srsReps: 0,
      isFrontier: false,
      frontierReason: '',
      searchBlob: '',
    };
    item.searchBlob = buildSearchBlob(item);
    return item;
  }

  for (const [ch, rec] of Object.entries(rawKanji)) {
    if (!rec || [...ch].length !== 1) continue;
    const kk = normalizeKanken(rec.kk || '');
    const hasKanken = Boolean(kk && kk !== '配当外');
    if (!rec.m && !hasKanken) continue;
    const it = makeItemFromKanjiRec(ch, rec);
    items.push(it);
    byChar.set(ch, it);
    for (const p of it.parts) {
      if (!byPart.has(p)) byPart.set(p, []);
      byPart.get(p).push(it);
    }
  }

  // Attach visual container lists (honestly separate from phonetic sound families!)
  for (const [partChar, hosts] of byPart.entries()) {
    const it = byChar.get(partChar);
    if (it) it.usedAsPartIn = hosts.filter((h) => h.char !== partChar);
  }

  const byFreqInit = [...items].sort((a, b) => a.mainScore - b.mainScore);
  byFreqInit.forEach((it, idx) => {
    it.freqRank = idx + 1;
    it.freqBand = freqBandFor(it.freqRank);
  });

  // === SHARED WRITTEN-PART SERIES WITH EXACT LISTED ON-READINGS ===
  // Relationship evidence is a shared written part AND a shared exact listed on-reading — never etymology.
  // 1. Core kanji `partChar` MUST exist and MUST carry its own listed on-reading itself.
  // 2. Tiny visual stroke primitives (一, 丨, 六, 亠, 乂, etc.) are excluded.
  // 3. Every member MUST share an exact unvoiced/voiced-distinct on-reading with the core.
  // 4. Highest-stroke (most specific) core wins first so 斉 owns 斎・済・剤 and 青 owns 晴・清・静・精・請.
  const phoneticSeriesMap = new Map();
  const candidates = [];

  for (const [partChar, hostItems] of byPart.entries()) {
    if (BLOCKED_PHONETIC_PRIMITIVES.has(partChar)) continue;
    const coreItem = byChar.get(partChar);
    if (!coreItem || !coreItem.onStems.length) continue;

    // Group hosts that share ANY of coreItem's own On'yomi stems (e.g. 斉 has both せい & さい -> matches 斎 さい, 済 さい/せい, 剤 ざい/せい!)
    const stemMatches = new Map(); // stem -> Item[]
    for (const st of coreItem.onStems) {
      const hits = hostItems.filter((h) => h.char !== partChar && h.onStems.includes(st));
      if (hits.length) stemMatches.set(st, hits);
    }
    if (!stemMatches.size) continue;

    // Pick primary stem (most matching kanji), and include secondary stem of core ONLY if it also matches >= 2 hosts (like 斉 せい+さい)
    const rankedStems = [...stemMatches.entries()].sort((a, b) => b[1].length - a[1].length);
    const primaryStem = rankedStems[0][0];
    const matchedMap = new Map([[coreItem.char, coreItem]]);
    const usedStems = [primaryStem];
    for (const h of rankedStems[0][1]) matchedMap.set(h.char, h);
    if (rankedStems.length > 1 && rankedStems[1][1].length >= 2) {
      usedStems.push(rankedStems[1][0]);
      for (const h of rankedStems[1][1]) matchedMap.set(h.char, h);
    }

    const members = [...matchedMap.values()];
    if (members.length < 3) continue;

    // Ensure at least 2 members do NOT merely have `partChar` as their dictionary radical
    const nonRadCount = members.filter((m) => m.char !== partChar && m.radObj.char !== partChar && m.radObj.variant !== partChar).length;
    if (nonRadCount < 2) continue;

    const soundLabels = usedStems.map((st) => coreItem.on.find((o) => onStem(o) === st) || st);
    const reliability = Math.min(100, Math.round((members.length / (hostItems.length + 1)) * 100));
    candidates.push({
      core: partChar,
      sound: soundLabels.join('・'),
      stems: usedStems,
      meaning: coreItem.meaning,
      strokes: coreItem.strokes || 5,
      members,
      reliability,
      joyoCount: members.filter((x) => x.isJoyo).length,
    });
  }

  // Assign most-specific (highest stroke count, then largest Jōyō count) anchor first!
  candidates.sort((a, b) => b.strokes - a.strokes || b.joyoCount - a.joyoCount || b.members.length - a.members.length);
  for (const s of candidates) {
    // Keep only members that haven't already been claimed by a MORE specific anchor (e.g. 斉 claims 済 before anything smaller!)
    const ownMembers = s.members.filter((m) => {
      if (m.char === s.core) return !m.phoneticCore;
      if (m.phoneticCore) return false;
      if (m.radObj.char === s.core || m.radObj.variant === s.core) return false;
      return true;
    });
    if (ownMembers.length < 3) continue;
    if (!ownMembers.some((m) => m.char === s.core)) continue;

    // List only exact core on-readings that another owned member still carries.
    const coreKanji = byChar.get(s.core);
    const ownedPeers = ownMembers.filter((m) => m.char !== s.core);
    const supportedReadings = [];
    for (const reading of (coreKanji?.on || [])) {
      if (supportedReadings.includes(reading)) continue;
      if (ownedPeers.some((m) => m.on.includes(reading))) supportedReadings.push(reading);
    }
    if (!supportedReadings.length) continue;

    const finalSeries = {
      ...s,
      members: ownMembers,
      stems: supportedReadings,
      sound: supportedReadings.join('・'),
      joyoCount: ownMembers.filter((x) => x.isJoyo).length,
    };
    phoneticSeriesMap.set(s.core, finalSeries);
    for (const m of ownMembers) {
      const memberOn = new Set(m.on);
      m.phoneticCore = s.core;
      m.phoneticSound = supportedReadings.filter((reading) => memberOn.has(reading)).join('・');
      m.phoneticReliability = s.reliability;
    }
  }

  let topPhoneticList = [];
  function rebuildTopPhonetics() {
    for (const s of phoneticSeriesMap.values()) {
      s.joyoCount = s.members.filter((x) => x.isJoyo).length;
    }
    topPhoneticList = [...phoneticSeriesMap.values()]
      .filter((s) => s.members.length >= 3)
      .sort((a, b) => b.joyoCount - a.joyoCount || b.members.length - a.members.length || b.reliability - a.reliability || a.core.codePointAt(0) - b.core.codePointAt(0));
  }
  rebuildTopPhonetics();

  // Exact shared-reading family for an owned member. No stem collapsing, no transitive claims:
  // a peer joins only when the core, the focused member and the peer all list the same reading.
  function readingFamily(char) {
    const item = byChar.get(char);
    if (!item || !item.phoneticCore) return null;
    const series = phoneticSeriesMap.get(item.phoneticCore);
    if (!series || !series.members.some((m) => m.char === char)) return null;
    const coreItem = byChar.get(series.core);
    if (!coreItem) return null;
    const coreReadings = series.stems || [];
    const focusOn = new Set(item.on || []);
    const focusShared = coreReadings.filter((reading) => focusOn.has(reading));
    if (!focusShared.length) return null;
    const focusSet = new Set(focusShared);
    const members = [];
    const readingsByChar = new Map();
    for (const m of series.members) {
      if (m.char !== series.core && !(m.parts || []).includes(series.core)) continue;
      const onSet = new Set(m.on || []);
      const shared = coreReadings.filter((reading) => focusSet.has(reading) && onSet.has(reading));
      if (!shared.length) continue;
      members.push(m);
      readingsByChar.set(m.char, shared);
    }
    if (!members.some((m) => m.char === char)) return null;
    return { ...series, members, sound: focusShared.join('・'), readingsByChar };
  }

  const partnerCache = new Map();
  let wordsByCharIndex = null;
  function getCompoundPartners(ch) {
    if (partnerCache.has(ch)) return partnerCache.get(ch);
    const words = (wordsByCharIndex && wordsByCharIndex.get(ch)) || host.getWordsForKanji?.(ch, 10) || [];
    const out = [];
    const seen = new Set([ch]);
    for (const w of words) {
      for (const c of [...(w.word || '')]) {
        if (!seen.has(c) && byChar.has(c)) {
          seen.add(c);
          out.push({ char: c, word: w.word, reading: w.reading, meaning: w.meaning });
          if (out.length >= 8) break;
        }
      }
      if (out.length >= 8) break;
    }
    partnerCache.set(ch, out);
    return out;
  }

  // Preserve the metadata table for name searches. A group's canonical
  // glyph is not necessarily how its radical appears in this character.
  function installDictionary(index) {
    if (!useIndex) return;
    dictionary = index?.complete ? index : null;
    for (const it of items) {
      const form = dictionary?.forKanji(it.char);
      const row = form && radicalsByNum.get(form.number);
      it.radicalEntry = row ? form : null;
      it.radNum = row ? form.number : 0;
      it.radObj = row ? {
        ...row, displayChar:form.display, jaName:form.name,
        romaName:form.position ? row.romaName : row.romaBase,
      } : UNKNOWN_RAD;
      it.realm = it.radObj.realm;
      it.searchBlob = buildSearchBlob(it);
    }
  }
  function radicalPosition(it) {
    if (!useIndex) return it.radObj?.pos || '独立';
    const form = it.radicalEntry;
    if (!form) return '';
    if (it.char === form.glyph) return '独立';
    return form.position ? it.radObj.pos : '';
  }
  function retryDictionary() {
    if (!useIndex || dictionary) return Promise.resolve(Boolean(dictionary));
    return loading ||= Promise.resolve().then(() => host.loadRadicalIndex()).then(index => {
      installDictionary(index);
      rebuildRadicalCounts();
      api.srsCounts = syncSrs();
      return Boolean(dictionary);
    }).catch(() => false).finally(() => { loading = null; });
  }
  let radicalList = [];
  function rebuildRadicalCounts() {
    for (const r of radicalsByNum.values()) { r.count = 0; r.joyoCount = 0; }
    for (const it of items) {
      const r = radicalsByNum.get(it.radNum);
      if (r) {
        r.count += 1;
        if (it.isJoyo) r.joyoCount += 1;
      }
    }
    radicalList = [...radicalsByNum.values()]
      .filter((r) => r.count > 0)
      .sort((a, b) => b.joyoCount - a.joyoCount || b.count - a.count || a.num - b.num);
  }
  rebuildRadicalCounts();

  items.sort((a, b) => a.kankenRank - b.kankenRank || a.radNum - b.radNum || a.strokes - b.strokes || a.char.codePointAt(0) - b.char.codePointAt(0));

  const api = {
    items,
    joyoCount: items.filter((x) => x.isJoyo).length,
    kkldCount: 0,
    kankenTotalCount: items.length,
    totalCount: items.length,
    hasFullKanken: false,
    byChar,
    byPart,
    radicalsByNum,
    get dictionary() { return dictionary; },
    get dictionaryState() { return !useIndex ? 'standalone' : dictionary ? 'ready' : !enriched || loading ? 'loading' : 'failed'; },
    retryDictionary, radicalPosition,
    get radicalList() { return radicalList; },
    phoneticSeriesMap,
    readingFamily,
    get topPhoneticList() { return topPhoneticList; },
    wordsMap,
    srsCounts: null,
    gradeProgress: [],
    syncSrs: null,
    enrichCorpora: null,
    getCompoundPartners,
    groupItems: null,
    suggestQueries: null,
    matchesSingleFilter: null,
    matchesFilters: null,
    colorFor: null,
  };

  // === FULL 5,477 KANJI KENTEI + SKIP + IDIOMS ENRICHMENT ===
  let enriched = false;
  let enrichPromise = null;
  function enrichCorpora(onReady) {
    if (enriched) { onReady?.(); return Promise.resolve(); }
    if (enrichPromise) {
      if (onReady) enrichPromise.then(onReady);
      return enrichPromise;
    }
    const wallUrl = new URL('../sky/star7/wall.json', HERE).href;
    const skipUrl = new URL('../data/share_alike/skip.json', HERE).href;
    const idiomsUrl = new URL('../data/share_alike/idioms.json', HERE).href;
    const kkldUrl = new URL('../data/share_alike/kkld.json', HERE).href;

    enrichPromise = Promise.allSettled([
      fetch(wallUrl).then((r) => (r.ok ? r.json() : null)),
      fetch(skipUrl).then((r) => (r.ok ? r.json() : null)),
      fetch(idiomsUrl).then((r) => (r.ok ? r.json() : null)),
      fetch(kkldUrl).then((r) => (r.ok ? r.json() : null)),
      useIndex ? Promise.resolve().then(() => host.loadRadicalIndex()) : null,
    ]).then(([wallRes, skipRes, idiomRes, kkldRes, indexRes]) => {
      const wallData = wallRes.status === 'fulfilled' ? wallRes.value : null;
      const skipData = skipRes.status === 'fulfilled' ? skipRes.value : null;
      const idiomData = idiomRes.status === 'fulfilled' ? idiomRes.value : null;
      const kkldData = kkldRes.status === 'fulfilled' ? kkldRes.value : null;

      const skipMap = new Map();
      if (skipData?.entries && Array.isArray(skipData.entries)) {
        for (const e of skipData.entries) if (e?.literal) skipMap.set(e.literal, e);
      }
      const shapeById = Object.fromEntries(SKIP_SHAPES.map((s) => [s.id, s]));

      if (wallData?.wall?.chars && Array.isArray(wallData.wall.tiers)) {
        const w = wallData.wall;
        const info = wallData.info || {};
        const chars = Array.from(w.chars);
        const tiers = w.tiers;
        const wallCharSet = new Set(chars);

        for (const it of items) {
          if (!wallCharSet.has(it.char)) {
            it.inWall = false;
            it.isJoyo = false;
            it.kk = '';
            it.kankenMeta = KKLD_EXT_KANKEN_META;
            it.kankenRank = 12;
          }
        }

        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i];
          const tier = tiers[i] || 12;
          const km = KANKEN_LEVELS[tier - 1] || KANKEN_LEVELS[11];
          const isJoyo = tier >= 1 && tier <= 10;
          const gm = tier <= 6 ? SCHOOL_GRADES[tier - 1] : isJoyo ? SCHOOL_GRADES[6] : SCHOOL_GRADES[7];

          const existing = byChar.get(ch);
          if (existing) {
            existing.inWall = true;
            existing.wallIdx = i;
            existing.kr = tier;
            existing.kk = km.id;
            existing.kankenMeta = km;
            existing.kankenRank = tier - 1;
            existing.isJoyo = isJoyo;
            existing.gradeId = gm.id;
            existing.gradeMeta = gm;
            const inf = info[ch];
            if (inf) {
              if (!existing.on.length && inf[0]) {
                existing.on = splitReadingStr(inf[0]).map(kataToHira);
                existing.onStems = [...new Set(existing.on.map(onStem).filter(Boolean))];
              }
              if (!existing.kun.length && inf[1]) existing.kun = splitReadingStr(inf[1]).map((x) => x.replace(/\./g, ''));
              if ((!existing.meaning || existing.meaning === '—') && inf[2]) {
                existing.meaning = String(inf[2]).split(/[;,]/)[0].trim();
                existing.fullMeaning = inf[2];
              }
              if (!existing.reading) existing.reading = existing.on[0] || existing.kun[0] || '';
            }
          } else {
            const inf = info[ch] || ['', '', ''];
            const sk = skipMap.get(ch);
            const onArr = splitReadingStr(inf[0]).map(kataToHira);
            const kunArr = splitReadingStr(inf[1]).map((x) => x.replace(/\./g, ''));
            const reading = onArr[0] || kunArr[0] || '';
            const fullMeaning = inf[2] || (Array.isArray(sk?.meanings) ? sk.meanings.join(', ') : '');
            const meaning = fullMeaning ? String(fullMeaning).split(/[;,]/)[0].trim() : '—';

            const radNum = typeof sk?.radical === 'number' ? sk.radical : 0;
            const radObj = radicalsByNum.get(radNum) || UNKNOWN_RAD;
            const strokes = Array.isArray(sk?.strokeCounts) && sk.strokeCounts[0] ? sk.strokeCounts[0] : 14;
            const code = Array.isArray(sk?.canonical) ? sk.canonical[0] : '';
            const first = code ? code.split('-')[0] : '4';
            const shapeMeta = shapeById[first] || SKIP_SHAPES[3];

            const newItem = {
              char: ch, inBunki: true, inCoreKanji: false, inSky: false, inWall: true, wallIdx: i,
              meaning, fullMeaning,
              on: onArr, onStems: [...new Set(onArr.map(onStem).filter(Boolean))],
              kun: kunArr, reading,
              strokes, strokeBand: strokeBandFor(strokes),
              kr: tier, kk: km.id, kkRaw: km.id, isJoyo,
              gradeId: gm.id, gradeMeta: gm, kankenMeta: km, kankenRank: tier - 1,
              jlpt: 'N1', jlptNum: 1, jlptMeta: JLPT_LEVELS[4],
              radNum, radObj, realm: radObj.realm,
              parts: [], usedAsPartIn: [], wordCount: 0,
              mainScore: 20000 + tier * 1000 + strokes,
              freqRank: typeof sk?.frequency === 'number' && sk.frequency > 0 ? sk.frequency : 3000 + i,
              freqBand: freqBandFor(typeof sk?.frequency === 'number' && sk.frequency > 0 ? sk.frequency : 3000 + i),
              skipCode: code, skipParts: code ? code.split('-').map(Number) : null,
              skipCanonical: Array.isArray(sk?.canonical) ? [...sk.canonical] : (code ? [code] : []),
              skipAlts: Array.isArray(sk?.alternatives) ? sk.alternatives.map((a) => (typeof a === 'string' ? a : a?.code)).filter(Boolean) : [],
              kkld: 0, kkld1999: 0, inKkld: false, topWord: null,
              shapeId: shapeMeta.id, shapeMeta,
              phoneticCore: null, phoneticSound: '', phoneticReliability: 0,
              idioms: [], isFlagship: false, flagshipWord: '',
              srsTier: 'unseen', srsTierMeta: SRS_TIERS[5],
              srsScore: 0, srsDetail: 'Not yet in SRS', srsDays: 0, srsReps: 0,
              isFrontier: false, frontierReason: '',
              searchBlob: '',
            };
            newItem.searchBlob = buildSearchBlob(newItem);
            items.push(newItem);
            byChar.set(ch, newItem);
          }
        }
        api.hasFullKanken = true;
      }

      if (kkldData?.entries) {
        for (const [ch, rec] of Object.entries(kkldData.entries)) {
          if (!rec) continue;
          let it = byChar.get(ch);
          if (!it) {
            // Ingest missing Jinmeiyō / traditional KKLD entries directly from skip.json so KKLD 2,904 is 100% WHOLE!
            const sk = skipMap.get(ch);
            const onArr = Array.isArray(sk?.readings?.on) ? sk.readings.on.map(kataToHira) : [];
            const kunArr = Array.isArray(sk?.readings?.kun) ? sk.readings.kun.map((x) => String(x).replace(/\./g, '')) : [];
            const reading = onArr[0] || kunArr[0] || '';
            const fullMeaning = Array.isArray(sk?.meanings) ? sk.meanings.join(', ') : '';
            const meaning = fullMeaning ? String(fullMeaning).split(/[;,]/)[0].trim() : '—';
            const radNum = typeof sk?.radical === 'number' ? sk.radical : 0;
            const radObj = radicalsByNum.get(radNum) || UNKNOWN_RAD;
            const strokes = Array.isArray(sk?.strokeCounts) && sk.strokeCounts[0] ? sk.strokeCounts[0] : 12;
            const code = Array.isArray(sk?.canonical) ? sk.canonical[0] : '';
            const first = code ? code.split('-')[0] : '4';
            const shapeMeta = shapeById[first] || SKIP_SHAPES[3];
            const gm = SCHOOL_GRADES[7];
            const km = KKLD_EXT_KANKEN_META;
            it = {
              char: ch, inBunki: true, inCoreKanji: false, inSky: false, inWall: false, inKkld: true, wallIdx: 999999,
              meaning, fullMeaning,
              on: onArr, onStems: [...new Set(onArr.map(onStem).filter(Boolean))],
              kun: kunArr, reading,
              strokes, strokeBand: strokeBandFor(strokes),
              kr: 13, kk: '', kkRaw: '', isJoyo: false,
              gradeId: gm.id, gradeMeta: gm, kankenMeta: km, kankenRank: 12,
              jlpt: 'N1', jlptNum: 1, jlptMeta: JLPT_LEVELS[4],
              radNum, radObj, realm: radObj.realm,
              parts: [], usedAsPartIn: [], wordCount: 0,
              mainScore: 25000 + strokes,
              freqRank: typeof sk?.frequency === 'number' && sk.frequency > 0 ? sk.frequency : 4500,
              freqBand: freqBandFor(typeof sk?.frequency === 'number' && sk.frequency > 0 ? sk.frequency : 4500),
              skipCode: code, skipParts: code ? code.split('-').map(Number) : null,
              skipCanonical: Array.isArray(sk?.canonical) ? [...sk.canonical] : (code ? [code] : []),
              skipAlts: Array.isArray(sk?.alternatives) ? sk.alternatives.map((a) => (typeof a === 'string' ? a : a?.code)).filter(Boolean) : [],
              kkld: 0, kkld1999: 0, topWord: null,
              shapeId: shapeMeta.id, shapeMeta,
              phoneticCore: null, phoneticSound: '', phoneticReliability: 0,
              idioms: [], isFlagship: false, flagshipWord: '',
              srsTier: 'unseen', srsTierMeta: SRS_TIERS[5],
              srsScore: 0, srsDetail: 'Not yet in SRS', srsDays: 0, srsReps: 0,
              isFrontier: false, frontierReason: '', searchBlob: '',
            };
            it.searchBlob = buildSearchBlob(it);
            items.push(it);
            byChar.set(ch, it);
          }
          it.inKkld = true;
          if (!it.inWall) {
            it.kk = '';
            it.kankenMeta = KKLD_EXT_KANKEN_META;
            it.kankenRank = 12;
          }
          if (typeof rec.ed2013 === 'number') it.kkld = rec.ed2013;
          if (typeof rec.ed1999 === 'number') it.kkld1999 = rec.ed1999;
        }
      }

      if (skipMap.size) {
        for (const it of items) {
          const e = skipMap.get(it.char);
          if (!e) continue;
          const canonList = Array.isArray(e.canonical) ? e.canonical.filter(Boolean) : [];
          const altList = Array.isArray(e.alternatives) ? e.alternatives.map((a) => (typeof a === 'string' ? a : a?.code)).filter(Boolean) : [];
          if (canonList.length) {
            it.skipCanonical = canonList;
            it.skipCode = canonList[0];
            it.skipParts = canonList[0].split('-').map(Number);
            const first = canonList[0].split('-')[0];
            if (shapeById[first]) { it.shapeId = first; it.shapeMeta = shapeById[first]; }
          }
          it.skipAlts = altList;
          if (!it.radNum && typeof e.radical === 'number' && radicalsByNum.has(e.radical)) {
            it.radNum = e.radical;
            it.radObj = radicalsByNum.get(e.radical);
            it.realm = it.radObj.realm;
          }
          if (typeof e.frequency === 'number' && e.frequency > 0) {
            it.freqRank = e.frequency;
            it.freqBand = freqBandFor(e.frequency);
          }
          it.searchBlob = buildSearchBlob(it);
        }
        let nextTail = 2502;
        const missingFreq = items
          .filter((it) => !it.freqRank || it.freqRank > 2501)
          .sort((a, b) => a.kankenRank - b.kankenRank || a.mainScore - b.mainScore);
        for (const it of missingFreq) {
          if (it.freqRank <= 2501 && it.skipCode) continue;
          it.freqRank = nextTail++;
          it.freqBand = freqBandFor(it.freqRank);
        }
      }

      if (idiomData?.idioms && idiomData?.byKanji) {
        const byW = new Map();
        for (const idm of idiomData.idioms) if (idm?.w) byW.set(idm.w, idm);
        for (const [ch, list] of Object.entries(idiomData.byKanji)) {
          const it = byChar.get(ch);
          if (!it || !Array.isArray(list)) continue;
          it.idioms = list.slice(0, 4).map((w) => {
            const rec = byW.get(w);
            return { word: w, reading: rec?.r || '', meaning: Array.isArray(rec?.g) ? rec.g[0] : (rec?.g || ''), yoji: Boolean(rec?.yoji) };
          });
        }
      }

      // Includes core, wall-only, KKLD-only, and rows without a SKIP result.
      installDictionary(indexRes.value);
      items.sort((a, b) => a.kankenRank - b.kankenRank || a.radNum - b.radNum || a.strokes - b.strokes || a.wallIdx - b.wallIdx);
      rebuildRadicalCounts();
      rebuildTopPhonetics();
      readingIndexCache.clear();
      englishIndexCache.clear();
      api.joyoCount = items.filter((x) => x.isJoyo).length;
      api.kkldCount = items.filter((x) => x.inKkld).length;
      api.kankenTotalCount = items.filter((x) => x.inWall || x.inKkld).length || items.length;
      api.totalCount = items.length;
      api.srsCounts = syncSrs();

      enriched = true;
      onReady?.();
    }).catch(() => { enriched = true; });
    return enrichPromise;
  }

  // === APPEND-ONLY LOCAL PRACTICE EVIDENCE (bunki.poster.practice.v1 — preserves firstAttempt on retry) ===
  const PRACTICE_STORAGE_KEY = 'bunki.poster.practice.v1';
  let localPracticeEntries = [];

  function loadLocalPractice() {
    try {
      const raw = localStorage.getItem(PRACTICE_STORAGE_KEY);
      if (!raw) { localPracticeEntries = []; return localPracticeEntries; }
      const parsed = JSON.parse(raw);
      localPracticeEntries = Array.isArray(parsed?.entries) ? parsed.entries : (Array.isArray(parsed) ? parsed : []);
    } catch {
      localPracticeEntries = [];
    }
    return localPracticeEntries;
  }

  function summarizeLocalPractice() {
    const byTarget = new Map();
    const upgrade = (cur, next) => (cur === 'unaided' || next === 'unaided' ? 'unaided' : (next || cur));
    for (const e of localPracticeEntries) {
      const ch = e?.target;
      if (!ch) continue;
      let rec = byTarget.get(ch);
      if (!rec) {
        rec = { reading: null, strokes: null, writing: null, attemptCount: 0, lastAt: 0 };
        byTarget.set(ch, rec);
      }
      rec.attemptCount += 1;
      if (e.timestamp && e.timestamp > rec.lastAt) rec.lastAt = e.timestamp;
      const passed = e.outcome === 'correct' || e.outcome === 'self-match' || e.outcome === 'pass';
      if (!passed) continue;
      const fam = e.family === 'strokes' || e.family === 'stroke-ordinal' || e.family === 'stroke-count'
        ? 'strokes'
        : e.family === 'writing' || e.family === 'contextual-writing'
        ? 'writing'
        : 'reading';
      const isUnaided = !e.helpUsed
        && Number(e.retries || 0) === 0
        && (e.mode === 'typed-unaided' || e.mode === 'context-unaided' || e.mode === 'recalled-unaided' || e.mode === 'ordinal-unaided' || e.mode === 'count-unaided');
      rec[fam] = upgrade(rec[fam], isUnaided ? 'unaided' : 'assisted');
    }
    return byTarget;
  }

  function recordLocalPractice(entry) {
    if (!entry?.target) return null;
    const rec = {
      v: 1,
      target: String(entry.target),
      scope: entry.scope || 'wall',
      itemVersion: entry.itemVersion || 'poster-v7.0',
      family: entry.family || 'reading',
      mode: entry.mode || 'choice-assisted',
      firstAttempt: entry.firstAttempt ?? null,
      finalAttempt: entry.finalAttempt ?? entry.firstAttempt ?? null,
      retries: Number(entry.retries || 0),
      helpUsed: Boolean(entry.helpUsed),
      outcome: entry.outcome || 'correct',
      timestamp: entry.timestamp || Date.now(),
    };
    localPracticeEntries.push(rec);
    if (localPracticeEntries.length > 1500) {
      localPracticeEntries = localPracticeEntries.slice(-1500);
    }
    try {
      localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify({ v: 1, entries: localPracticeEntries }));
    } catch {}
    const byTarget = summarizeLocalPractice();
    const it = byChar.get(rec.target);
    if (it) {
      const ev = byTarget.get(rec.target);
      it.skillEvidence = ev || { reading: null, strokes: null, writing: null, attemptCount: 0, lastAt: 0 };
    }
    return rec;
  }

  loadLocalPractice();

  // Build searchable everyday word index from D.words (8,407 everyday Japanese words!) BEFORE syncSrs so word-evidence scans run in O(N_words)!
  const wordSearchList = [];
  for (const [keyW, rec] of Object.entries(wordsMap)) {
    const w = rec?.w || keyW;
    if (!rec?.r || !w || w.length < 2 || w.length > 5) continue;
    const kanjiChars = (Array.isArray(rec.k) && rec.k.length ? rec.k : [...w]).filter((c) => byChar.has(c));
    if (!kanjiChars.length) continue;
    const mean = rec.g || (Array.isArray(rec.m) ? rec.m[0] : (rec.m || ''));
    if (!mean) continue;
    const shortMean = String(mean).split(/[;,]/)[0].trim();
    const jlptNum = typeof rec.jlpt === 'number' ? rec.jlpt : Number(String(rec.jlpt || '').replace(/\D/g, '')) || 0;
    wordSearchList.push({
      word: w,
      reading: kataToHira(rec.r),
      meaning: shortMean,
      meaningLow: shortMean.toLowerCase(),
      kanjiChars,
      rank: jlptNum ? (6 - jlptNum) * 10 + w.length : 80 + w.length,
    });
  }
  wordSearchList.sort((a, b) => a.rank - b.rank);
  wordsByCharIndex = new Map();
  for (const w of wordSearchList) {
    for (const c of w.kanjiChars) {
      let arr = wordsByCharIndex.get(c);
      if (!arr) { arr = []; wordsByCharIndex.set(c, arr); }
      if (arr.length < 10) arr.push(w);
    }
  }

  // === LIVE 4-LAYER STUDY SYNC (Strict CONTEXT.md Separation: Review Enrollment vs Word-Evidence vs Frontier vs Local Practice) ===
  function syncSrs() {
    const now = Date.now();
    const counts = {
      total: 0,
      enrolled: 0,
      known: 0, // alias kept strictly equal to direct kanji Review Enrollment (excludes Frontier & word proxies!)
      due: 0,
      learning: 0,
      growing: 0,
      mastered: 0,
      paused: 0,
      savedUnstarted: 0,
      wordSeen: 0,
      practiced: 0,
      frontier: 0,
      unseen: 0,
    };
    const tierById = Object.fromEntries(SRS_TIERS.map((t) => [t.id, t]));
    const enrolledItems = [];
    const practiceByChar = summarizeLocalPractice();

    // Inverted O(N_words) word-card exposure pass (replaces 2,576 uncached host.getWordsForKanji calls!)
    const relatedByChar = new Map();
    for (const w of wordSearchList) {
      const wRec = host.getSrsRec?.('word', w.word) || null;
      const wKept = Boolean(host.isKept?.('word', w.word));
      if (!wKept && !wRec) continue;
      if (!wKept && wRec) continue; // ignore archived removed words
      const days = Math.round(wRec?.scheduled_days || wRec?.stability || 0);
      const reps = Number(wRec?.reps || 0);
      const entry = { word: w.word, reading: w.reading, meaning: w.meaning, reps, days, score: days * 4 + reps * 2 + (wKept ? 1 : 0) };
      for (const ch of w.kanjiChars) {
        let bucket = relatedByChar.get(ch);
        if (!bucket) { bucket = []; relatedByChar.set(ch, bucket); }
        if (bucket.length < 4) bucket.push(entry);
      }
    }

    for (const it of items) {
      it.isFrontier = false;
      it.frontierReason = '';

      // 1) Direct Kanji Review Standing (supports future P2 host.getKanjiStanding + truthful fallback on current host)
      const rich = typeof host.getKanjiStanding === 'function' ? host.getKanjiStanding(it.char) : null;
      const kRec = rich ? (rich.srs || null) : (host.getSrsRec?.('kanji', it.char) || null);
      const kept = rich ? Boolean(rich.kept) : Boolean(host.isKept?.('kanji', it.char));
      const started = rich ? (rich.started !== false && kept) : kept;
      const suspended = Boolean(rich?.suspended);
      const canEnroll = Boolean(it.inBunki);

      // 2) Related Studied Words (separate Word-Evidence Exposure — NEVER inflates kanji enrollment!)
      const relList = relatedByChar.get(it.char) || [];
      relList.sort((a, b) => b.score - a.score);
      const relatedWords = {
        studiedCount: relList.length,
        strongestWord: relList[0] || null,
        words: relList,
      };
      it.relatedWords = relatedWords;

      // 3) Local Practice Evidence (Kenten triad: 読 Reading · 画 Strokes · 書 Writing)
      const skillEvidence = practiceByChar.get(it.char) || { reading: null, strokes: null, writing: null, attemptCount: 0, lastAt: 0 };
      it.skillEvidence = skillEvidence;
      if (skillEvidence.attemptCount > 0) counts.practiced += 1;

      if (kept && started) {
        const dueAt = kRec?.due ? new Date(kRec.due).getTime() : 0;
        const isServableDue = rich && typeof rich.servableDue === 'boolean'
          ? (rich.servableDue && !suspended)
          : Boolean(!suspended && dueAt && dueAt <= now);
        const days = Math.round(kRec?.scheduled_days || kRec?.stability || 0);
        const reps = Number(kRec?.reps || 0); // NEVER fabricate reps = 1 when kRec is absent!
        const stability = Number(kRec?.stability || days || 0);

        // The step this kanji has reached. It keeps it when its day comes and when it is at rest, so no count of the
        // steps falls with time alone, and rest does not move a kanji.
        const step = days >= 21 || stability >= 21 ? 'mastered'
          : days >= 4 || stability >= 4 ? 'growing' : 'learning';
        let status = 'learning';
        let score = reps > 0 ? 28 : 16;
        let detail = reps > 0
          ? `Enrolled · Learning (${reps} rep${reps === 1 ? '' : 's'})`
          : 'Enrolled in Review (0 reps yet)';
        let detailJa = reps > 0 ? `復習中・覚え始め（${reps}回）` : '復習に入っています（まだ0回）';

        if (suspended) {
          status = 'paused';
          score = Math.max(16, Math.min(80, Math.round(stability * 2)));
          detail = `Paused in Review (${reps} rep${reps === 1 ? '' : 's'})`;
          detailJa = `復習は休み中（${reps}回）`;
        } else if (isServableDue) {
          status = 'due';
          score = Math.min(70, 25 + Math.round(Math.min(stability, 20) * 2));
          detail = `Due for review now (${reps} rep${reps === 1 ? '' : 's'})`;
          detailJa = `いま復習の時です（${reps}回）`;
        } else if (step === 'mastered') {
          status = 'mastered';
          score = Math.min(100, 82 + Math.round(Math.min(days, 90) * 0.2));
          detail = `Strong memory · next in ${days}d`;
          detailJa = `よく覚えています・次は${days}日後`;
        } else if (step === 'growing') {
          status = 'growing';
          score = Math.min(80, 48 + Math.round(days * 1.5));
          detail = `Growing · next in ${days}d`;
          detailJa = `定着してきました・次は${days}日後`;
        }

        const tierKey = status === 'paused' ? 'learning' : status;
        it.kanjiStudy = { enrolled: true, status, step, isServableDue, reps, stability, days, score, canEnroll, detail, detailJa };
        it.srsTier = tierKey;
        it.srsTierMeta = tierById[tierKey];
        it.srsScore = score;
        it.srsDays = days;
        it.srsReps = reps;
        it.srsDetail = detail;
        counts.enrolled += 1;
        counts.known += 1;
        if (status === 'paused') counts.paused += 1;
        else counts[tierKey] += 1;
        enrolledItems.push(it);
      } else {
        const status = kept && !started ? 'saved-unstarted' : (!kept && kRec ? 'archived-history' : 'none');
        const detail = status === 'saved-unstarted'
          ? 'Saved (not yet promoted to active review)'
          : status === 'archived-history'
          ? 'Removed from review (prior history archived)'
          : relatedWords.studiedCount > 0
          ? `Seen in ${relatedWords.studiedCount} studied word${relatedWords.studiedCount === 1 ? '' : 's'} · kanji not enrolled`
          : 'Not enrolled in kanji review';
        const detailJa = status === 'saved-unstarted'
          ? '保存済み（復習はまだ始めていません）'
          : status === 'archived-history'
          ? '復習から外しました（これまでの記録は残っています）'
          : relatedWords.studiedCount > 0
          ? `学習した${relatedWords.studiedCount}語に出ています・この漢字は復習に入っていません`
          : '復習に入っていません';
        if (status === 'saved-unstarted') counts.savedUnstarted += 1;
        if (relatedWords.studiedCount > 0) counts.wordSeen += 1;
        it.kanjiStudy = { enrolled: false, status, isServableDue: false, reps: 0, stability: 0, days: 0, score: 0, canEnroll, detail, detailJa };
        it.srsTier = 'unseen';
        it.srsTierMeta = tierById.unseen;
        it.srsScore = 0;
        it.srsDays = 0;
        it.srsReps = 0;
        it.srsDetail = detail;
      }
      counts.total += 1;
    }

    // 4) Compute Compounding 1-Step Frontier Suggestions (NEVER counted as Enrolled / Known, ALWAYS 0% fill!)
    if (enrolledItems.length > 0) {
      for (const kIt of enrolledItems) {
        const family = readingFamily(kIt.char);
        if (family) {
          for (const m of family.members) {
            if (m.char === kIt.char || m.kanjiStudy.enrolled || m.isFrontier) continue;
            const shared = family.readingsByChar.get(m.char);
            if (!shared || !shared.length) continue;
            m.isFrontier = true;
            m.frontierReason = `Also read 「${shared.join('・')}」 like ${kIt.char}`;
          }
        }
        const partners = getCompoundPartners(kIt.char);
        for (const p of partners) {
          const target = byChar.get(p.char);
          if (target && !target.kanjiStudy.enrolled && !target.isFrontier) {
            target.isFrontier = true;
            target.frontierReason = `Pairs with ${kIt.char} to form ${p.word} (${p.meaning})`;
          }
        }
      }
      const knownRads = new Map();
      for (const kIt of enrolledItems) {
        if (kIt.radNum && !knownRads.has(kIt.radNum)) knownRads.set(kIt.radNum, kIt);
      }
      for (const it of items) {
        if (it.kanjiStudy.enrolled || it.isFrontier || !it.isJoyo) continue;
        const anchor = knownRads.get(it.radNum);
        if (anchor && Math.abs((it.kr || 6) - (anchor.kr || 6)) <= 1) {
          it.isFrontier = true;
          it.frontierReason = `Same radical ${it.radObj.displayChar} as ${anchor.char} (${it.gradeMeta.ja})`;
        }
      }
    } else {
      const starters = items
        .filter((x) => x.gradeId === 'g1' && x.inBunki)
        .sort((a, b) => ((b.phoneticCore ? 40 : 0) + b.wordCount) - ((a.phoneticCore ? 40 : 0) + a.wordCount))
        .slice(0, 24);
      for (const st of starters) {
        st.isFrontier = true;
        st.frontierReason = st.phoneticCore
          ? `Grade 1 anchor · shares listed on-reading 「${st.phoneticSound}」 with its written family & ${st.wordCount} words`
          : `Grade 1 anchor · appears in ${st.wordCount} everyday words`;
      }
    }

    for (const it of items) {
      it.frontier = { isSuggested: Boolean(it.isFrontier && !it.kanjiStudy.enrolled), reason: it.frontierReason || '' };
      if (!it.kanjiStudy.enrolled) {
        if (it.frontier.isSuggested) {
          it.srsTier = 'frontier';
          it.srsTierMeta = tierById.frontier;
          it.srsScore = 0; // Zero progress fill for suggestions!
          it.srsDetail = `Suggested next · ${it.frontier.reason}`;
          counts.frontier += 1;
        } else {
          counts.unseen += 1;
        }
      }
    }

    // Live Grade-by-Grade Review Enrollment Progress (strictly direct kanji enrollment ONLY!)
    const kankenPool = api.hasFullKanken ? items.filter((x) => x.inWall) : items;
    api.gradeProgress = SCHOOL_GRADES.map((gm) => {
      const members = kankenPool.filter((x) => x.gradeId === gm.id);
      const known = members.filter((x) => x.kanjiStudy?.enrolled).length;
      return { id: gm.id, short: gm.short, ja: gm.ja, label: gm.label, labelJa: gm.labelJa, total: members.length, known, color: gm.color, darkColor: gm.darkColor };
    });

    return counts;
  }

  /** For each level how many kanji it has, how many of them are in Review, on which step those stand (the three steps
   * together are the number in Review), and how many of them are due now. It only counts what syncSrs has sorted, and
   * holds no opinion about a level. */
  function levelCounts() {
    const counts = new Map(KANKEN_LEVELS.map(({ id }) => [id, { total: 0, review: 0, due: 0, learning: 0, growing: 0, mastered: 0 }]));
    for (const it of items) {
      const level = counts.get(it.kk);
      if (!level) continue;
      level.total += 1;
      if (!it.kanjiStudy?.enrolled) continue;
      level.review += 1;
      level[it.kanjiStudy.step] += 1;
      if (it.srsTier === 'due') level.due += 1;
    }
    return KANKEN_LEVELS.map(({ id, label }) => {
      const { mastered, ...rest } = counts.get(id);
      return { id, label, counts: { ...rest, strong: mastered } };
    });
  }

  /** What a filter of the Wall is called in Japanese. Its `label` is the English name, and is what a practice mark keeps. */
  function filterNameJa({ type, value, label = '' }) {
    const of = (table) => table.find((row) => row.id === String(value))?.labelJa;
    const r = type === 'radical' ? radicalsByNum.get(Number(value)) : null;
    const s = type === 'phonetic' ? phoneticSeriesMap.get(value) : null;
    const count = String(value ?? '');
    switch (type) {
      case 'grade': return of(SCHOOL_GRADES) ?? label;
      case 'kanken': return of(KANKEN_LEVELS) ?? label;
      case 'jlpt': return of(JLPT_LEVELS) ?? label;
      case 'shape': return of(SKIP_SHAPES) ?? label;
      case 'freq': return of(FREQ_BANDS) ?? `出現頻度 上位${count}字`;
      case 'realm': return RADICAL_REALMS.find((row) => row.id === value)?.nameJa ?? label;
      case 'radical': return r ? `部首「${r.char}」${r.jaBase || r.jaName || ''}` : label;
      case 'radpos': return `${RADICAL_POSITIONS.find((row) => row.id === value)?.kanji ?? ''}（${value}）`;
      case 'phonetic': return `共通部品「${value}」${s ? `・音 ${s.sound}` : ''}`;
      case 'part': return `「${value}」を含む漢字`;
      case 'skip': {
        const shape = SKIP_SHAPES.find((row) => row.id === count[0]);
        return `SKIP ${count}${shape ? `（${shape.mark} ${shape.shortJa}）` : ''}`;
      }
      case 'reading': return `読み「${value}」`;
      case 'text': return `「${value}」`;
      case 'strokes':
        if (/^[<>]/u.test(count)) return `${count.slice(1)}画${count[0] === '<' ? '未満' : '超'}`;
        return of(STROKE_BANDS) ?? `${count.replace('-', '〜')}画`;
      case 'srs': return of(SRS_TIERS)
        ?? { enrolled: '復習中の漢字', known: '復習中の漢字', wordSeen: 'ことばで見た漢字', practiced: '練習した漢字' }[value] ?? label;
      default: return label;
    }
  }

  /** The Japanese heading of a group on the sheet, beside its English one. */
  function headInJapanese(group, orderBy) {
    const meta = group.items[0];
    const sub = {
      kkld: meta.shapeMeta.subJa,
      shape: meta.shapeMeta.subJa,
      kanken: meta.kankenMeta.subJa,
      jlpt: meta.jlptMeta.subJa,
      radical: (radicalsByNum.get(meta.radNum) || UNKNOWN_RAD).realm.nameJa,
      phonetic: group.filterSpec ? '同じ部品と音読みを持つ漢字' : 'ほかの字と音の部品を共有しない漢字',
      srs: meta.srsTierMeta.descJa,
    };
    if (group.id === 'ph:_other') group.titleJa = '共通部品のない漢字';
    else if (['dict', 'radical'].includes(orderBy) || !group.filterSpec) group.titleJa = group.title;
    else group.titleJa = `${orderBy === 'kkld' ? 'KKLD · ' : ''}${filterNameJa(group.filterSpec)}`;
    group.subJa = group.sub ? sub[orderBy] ?? '' : '';
    group.shortMarkJa = (orderBy === 'srs' ? meta.srsTierMeta.shortJa : orderBy === 'freq' ? meta.freqBand.shortJa : '') || group.shortMark;
  }

  function groupItems(list, orderBy) {
    const groups = [];
    const byKey = new Map();
    const push = (id, title, shortMark, sub, item, sortKey = 0, filterSpec = null) => {
      if (!byKey.has(id)) {
        const g = { id, title, shortMark, sub, items: [], sortKey, filterSpec };
        byKey.set(id, g);
        groups.push(g);
      }
      byKey.get(id).items.push(item);
    };

    if (orderBy === 'grade') {
      const orderIdx = Object.fromEntries(SCHOOL_GRADES.map((g, i) => [g.id, i]));
      for (const it of list) {
        const gm = it.gradeMeta;
        push(gm.id, `${gm.label} · ${gm.ja}`, gm.ja, '', it, orderIdx[gm.id], { type: 'grade', value: gm.id, label: `${gm.label} (${gm.ja})` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.radNum - b.radNum || a.strokes - b.strokes || a.wallIdx - b.wallIdx);
    } else if (orderBy === 'dict') {
      // Classic Japanese Kanji Dictionary order (Shin Kangorin / Kanken Kanji Jiten / New Nelson): Kangxi #1–214 then residual strokes!
      for (const it of list) {
        const r = radicalsByNum.get(it.radNum) || UNKNOWN_RAD;
        if (!r.num) { push('unclassified', '未分類', '·', '', it, 99999, null); continue; }
        const title = `${r.char} ${r.jaBase || r.jaName} · #${r.num} (${r.strokes}画)`;
        const sub = r.en;
        push(`dict:${r.num}`, title, r.char, sub, it, r.num || 999, { type: 'radical', value: r.num, label: `${r.char} ${r.jaBase || r.en}` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.strokes - b.strokes || a.kankenRank - b.kankenRank || a.wallIdx - b.wallIdx);
    } else if (orderBy === 'kkld') {
      // Halpern Kodansha Kanji Learner's Dictionary physical order: SKIP Pattern 1 -> 2 -> 3 -> 4, then KKLD # / SKIP strokes!
      const idxMap = Object.fromEntries(SKIP_SHAPES.map((s, i) => [s.id, i]));
      for (const it of list) {
        const sm = it.shapeMeta;
        push(`kkld:${sm.id}`, `KKLD · ${sm.label}`, sm.mark, sm.sub, it, idxMap[sm.id] ?? 9, { type: 'shape', value: sm.id, label: sm.label });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) {
        g.items.sort((a, b) => {
          const ka = a.kkld || 99999;
          const kb = b.kkld || 99999;
          if (ka !== kb) return ka - kb;
          const pa = a.skipParts || [9, 99, 99];
          const pb = b.skipParts || [9, 99, 99];
          return pa[1] - pb[1] || pa[2] - pb[2] || a.strokes - b.strokes;
        });
      }
    } else if (orderBy === 'kanken') {
      for (const it of list) {
        const km = it.kankenMeta;
        push(km.id, `${km.label} · ${km.id}`, km.short, km.sub, it, it.kankenRank, { type: 'kanken', value: km.id, label: `${km.label} (${km.id})` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.radNum - b.radNum || a.strokes - b.strokes || a.wallIdx - b.wallIdx);
    } else if (orderBy === 'radical') {
      const realmIdx = Object.fromEntries(RADICAL_REALMS.map((r, i) => [r.id, i]));
      for (const it of list) {
        const r = radicalsByNum.get(it.radNum) || UNKNOWN_RAD;
        if (!r.num) { push('unclassified', '未分類', '·', '', it, 99999, null); continue; }
        const title = `${r.char} ${r.jaBase || r.jaName}`;
        const sub = r.en ? `${r.en} · ${r.realm.name}` : r.realm.name;
        const sk = (realmIdx[r.realm.id] ?? 9) * 1000 + r.num;
        push(`rad:${r.num}`, title, r.char, sub, it, sk, { type: 'radical', value: r.num, label: `${r.char} ${r.jaBase || r.en}` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.strokes - b.strokes || a.kankenRank - b.kankenRank);
    } else if (orderBy === 'phonetic') {
      const rankMap = new Map(topPhoneticList.map((s, i) => [s.core, i]));
      for (const it of list) {
        if (it.phoneticCore && phoneticSeriesMap.has(it.phoneticCore)) {
          const s = phoneticSeriesMap.get(it.phoneticCore);
          const idx = rankMap.has(s.core) ? rankMap.get(s.core) : 500 + s.core.codePointAt(0);
          push(`ph:${s.core}`, `Written part 「${s.core}」 · on ${s.sound}`, s.core, `${s.meaning ? `${s.meaning} · ` : ''}shared part & listed on-readings`, it, idx, { type: 'phonetic', value: s.core, label: `Part 「${s.core}」 · on ${s.sound}` });
        } else {
          push('ph:_other', 'Standalone & Pictographic Kanji', '象', 'Independent origin or unique reading', it, 999999, null);
        }
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => (a.char === g.shortMark ? -1 : b.char === g.shortMark ? 1 : a.kankenRank - b.kankenRank || a.strokes - b.strokes));
    } else if (orderBy === 'shape') {
      const idxMap = Object.fromEntries(SKIP_SHAPES.map((s, i) => [s.id, i]));
      for (const it of list) {
        const sm = it.shapeMeta;
        push(`sh:${sm.id}`, sm.label, sm.mark, sm.sub, it, idxMap[sm.id] ?? 9, { type: 'shape', value: sm.id, label: sm.label });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.kankenRank - b.kankenRank || a.strokes - b.strokes);
    } else if (orderBy === 'jlpt') {
      const ord = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
      for (const it of list) {
        const jm = it.jlptMeta;
        push(jm.id, jm.label, jm.id, jm.sub, it, ord[jm.id] ?? 9, { type: 'jlpt', value: jm.id, label: jm.label });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.freqRank - b.freqRank);
    } else if (orderBy === 'strokes') {
      for (const it of list) {
        const st = it.strokes;
        push(`st:${st}`, `${st} Stroke${st === 1 ? '' : 's'} · ${st}画`, `${st}画`, '', it, st, { type: 'strokes', value: `${st}`, label: `${st} strokes` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => a.kankenRank - b.kankenRank || a.radNum - b.radNum);
    } else if (orderBy === 'srs') {
      const ord = Object.fromEntries(SRS_TIERS.map((t, i) => [t.id, i]));
      for (const it of list) {
        const tm = it.srsTierMeta;
        push(`srs:${tm.id}`, `${tm.label}`, tm.short, tm.desc, it, ord[tm.id] ?? 9, { type: 'srs', value: tm.id, label: `SRS · ${tm.label}` });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
      for (const g of groups) g.items.sort((a, b) => b.srsScore - a.srsScore || a.kankenRank - b.kankenRank);
    } else {
      const sorted = [...list].sort((a, b) => a.freqRank - b.freqRank || a.mainScore - b.mainScore);
      for (const it of sorted) {
        const fb = it.freqBand;
        const idx = FREQ_BANDS.findIndex((x) => x.id === fb.id);
        push(fb.id, fb.label, fb.short, '', it, idx, { type: 'freq', value: fb.id, label: fb.label });
      }
      groups.sort((a, b) => a.sortKey - b.sortKey);
    }
    for (const group of groups) headInJapanese(group, orderBy);
    return groups;
  }

  function matchesSingleFilter(it, filter) {
    if (!filter || filter.type === 'all') return true;
    if (filter.type === 'grade') return it.gradeId === filter.value;
    if (filter.type === 'kanken') return it.kk === filter.value;
    if (filter.type === 'jlpt') return it.jlpt === filter.value;
    if (filter.type === 'radical') return it.radNum === Number(filter.value);
    if (filter.type === 'realm') return it.realm.id === filter.value;
    if (filter.type === 'phonetic') {
      const series = phoneticSeriesMap.get(filter.value);
      return it.phoneticCore === filter.value || (series ? series.members.some((m) => m.char === it.char) : false);
    }
    if (filter.type === 'part') return it.char === filter.value || it.parts.includes(filter.value);
    if (filter.type === 'shape') return it.shapeId === String(filter.value);
    if (filter.type === 'skip') {
      const target = String(filter.value || '');
      if (!target) return true;
      const includeAlts = filter.includeAlts !== false;
      const parts = target.split('-').filter(Boolean);
      const allCodes = includeAlts
        ? [...(it.skipCanonical?.length ? it.skipCanonical : (it.skipCode ? [it.skipCode] : [])), ...(it.skipAlts || [])]
        : (it.skipCanonical?.length ? it.skipCanonical : (it.skipCode ? [it.skipCode] : []));
      if (parts.length === 1) {
        return it.shapeId === parts[0] || allCodes.some((c) => c.startsWith(`${parts[0]}-`));
      }
      if (!allCodes.length) return false;
      if (parts.length === 2) return allCodes.some((c) => c.startsWith(`${parts[0]}-${parts[1]}-`));
      return allCodes.includes(target);
    }
    if (filter.type === 'radpos') return radicalPosition(it) === filter.value;
    if (filter.type === 'reading') {
      const cleanRd = (r) => kataToHira(String(r || '').replace(/[-・.]/g, '').trim());
      const target = cleanRd(filter.value);
      if (!target) return true;
      const kind = filter.kind || 'all'; // 'all' | 'on' | 'kun'
      if (kind === 'on') return it.on.some((r) => cleanRd(r) === target);
      if (kind === 'kun') return it.kun.some((r) => cleanRd(r) === target);
      return it.on.some((r) => cleanRd(r) === target) || it.kun.some((r) => cleanRd(r) === target);
    }
    if (filter.type === 'kkldRange') {
      const [lo, hi] = Array.isArray(filter.value) ? filter.value : String(filter.value).split('-').map(Number);
      return it.kkld >= lo && it.kkld <= hi;
    }
    if (filter.type === 'enLetter') {
      const ch = String(filter.value || '').toUpperCase();
      const lead = String(it.meaning || '').trim()[0]?.toUpperCase() || '';
      if (ch === '#') return Boolean(lead) && !/^[A-Z]$/.test(lead);
      return lead === ch;
    }
    if (filter.type === 'freq') {
      if (typeof filter.value === 'number') return it.freqRank <= filter.value;
      return it.freqBand.id === filter.value;
    }
    if (filter.type === 'strokes') {
      const val = String(filter.value);
      if (val.includes('-')) { const [a, b] = val.split('-').map(Number); return it.strokes >= a && it.strokes <= b; }
      if (val.startsWith('<')) return it.strokes < Number(val.slice(1));
      if (val.startsWith('>')) return it.strokes > Number(val.slice(1));
      const band = STROKE_BANDS.find((b) => b.id === val);
      if (band) return it.strokes >= band.min && it.strokes <= band.max;
      return it.strokes === Number(val);
    }
    if (filter.type === 'srs') {
      if (filter.value === 'enrolled' || filter.value === 'known') return Boolean(it.kanjiStudy?.enrolled);
      if (filter.value === 'wordSeen') return Boolean(it.relatedWords?.studiedCount > 0);
      if (filter.value === 'practiced') return Boolean(it.skillEvidence?.attemptCount > 0);
      if (filter.value === 'frontier') return Boolean(it.frontier?.isSuggested);
      if (filter.value === 'unseen') return !it.kanjiStudy?.enrolled && !it.frontier?.isSuggested && !(it.relatedWords?.studiedCount > 0) && !(it.skillEvidence?.attemptCount > 0);
      return Boolean(it.kanjiStudy?.enrolled) && it.srsTier === filter.value;
    }
    if (filter.type === 'text') {
      const q = String(filter.value || '').trim().toLowerCase();
      if (!q) return true;
      const kanaForms = romajiSearchForms(q);
      return it.searchBlob.includes(q) || kanaForms.some((k) => it.on.includes(k) || it.kun.includes(k) || it.searchBlob.includes(k));
    }
    return true;
  }

  function matchesFilters(it, filters) {
    if (!filters || !filters.length) return true;
    for (const f of filters) if (!matchesSingleFilter(it, f)) return false;
    return true;
  }

  function suggestQueries(rawInput, searchMode = 'all') {
    const mode = searchMode || 'all';
    const q = String(rawInput || '').trim().toLowerCase();
    if (!q) return [];
    const hira = kataToHira(q);
    const kanaForms = romajiSearchForms(q);
    const romaHira = kanaForms[0] || '';
    const out = [];
    const seen = new Set();
    const add = (key, entry) => { if (!seen.has(key)) { seen.add(key); out.push(entry); } };
    const kankenItems = api.hasFullKanken ? items.filter((x) => x.inWall || x.inKkld) : items;

    // Dedicated Search Mode fast paths (honor user's selected mode cleanly instead of dumping unrelated hits!)
    if (mode === 'kkld') {
      const m = /^(?:kkld|kodansha|#)?[:\s]*(\d{1,4})$/.exec(q);
      if (m) {
        const num = Number(m[1]);
        const hit = items.find((x) => x.kkld === num) || items.find((x) => x.kkld1999 === num);
        if (hit) {
          add(`kanji:${hit.char}`, {
            kind: 'kanji', item: hit, char: hit.char,
            title: `${hit.char} · ${hit.meaning} (KKLD #${hit.kkld || num} · ${hit.reading || '—'})`,
            badge: `KKLD #${hit.kkld || num}`,
          });
        }
        // Also suggest prefix matches (e.g. typing "43" shows #43, #430..#439)
        const prefix = String(num);
        const nearby = items.filter((x) => x.kkld > 0 && x.kkld !== num && String(x.kkld).startsWith(prefix)).sort((a, b) => a.kkld - b.kkld);
        for (const it of nearby.slice(0, 10)) {
          add(`kanji:${it.char}`, {
            kind: 'kanji', item: it, char: it.char,
            title: `${it.char} · ${it.meaning} (KKLD #${it.kkld} · ${it.reading || '—'})`,
            badge: `KKLD #${it.kkld}`,
          });
        }
      }
      return out.slice(0, 14);
    }

    if (mode === 'skip') {
      const skipM = /^(?:skip[:\s]*)?([1-4])(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(q);
      if (skipM) {
        const code = skipM[3] ? `${skipM[1]}-${skipM[2]}-${skipM[3]}` : skipM[2] ? `${skipM[1]}-${skipM[2]}` : skipM[1];
        const sm = SKIP_SHAPES.find((s) => s.id === skipM[1]);
        const cnt = kankenItems.filter((x) => matchesSingleFilter(x, { type: 'skip', value: code })).length;
        add(`skip:${code}`, {
          kind: 'filter', type: 'skip', value: code,
          title: `SKIP ${code} (${sm?.mark || ''} ${sm?.short || ''})`,
          badge: 'SKIP', count: cnt,
        });
      }
      for (const sm of SKIP_SHAPES) {
        if (sm.id === q || sm.label.toLowerCase().includes(q) || sm.short.toLowerCase().includes(q)) {
          add(`shape:${sm.id}`, { kind: 'filter', type: 'shape', value: sm.id, title: sm.label, badge: 'Shape', count: kankenItems.filter((x) => x.shapeId === sm.id).length });
        }
      }
      return out.slice(0, 14);
    }

    if (mode === 'radical') {
      for (const rp of RADICAL_POSITIONS) {
        const rpRoma = rp.roma.toLowerCase().replace('ō', 'o');
        if (q === rp.id || q === rp.kanji || rpRoma.includes(q) || rp.en.toLowerCase().includes(q)) {
          const cnt = kankenItems.filter((x) => radicalPosition(x) === rp.id).length;
          add(`radpos:${rp.id}`, { kind: 'filter', type: 'radpos', value: rp.id, title: `${rp.kanji} ${rp.id} · ${rp.roma} (${rp.en})`, badge: 'Position', count: cnt });
        }
      }
      const exactR = [];
      const partR = [];
      for (const r of radicalList) {
        const exact = r.char === q || r.variant === q || r.romaName === q || r.romaBase === q || r.jaName === hira || r.jaBase === hira || r.en === q || String(r.num) === q;
        const partial = !exact && (r.searchBlob.includes(q) || (romaHira && (r.jaName.includes(romaHira) || r.jaBase.includes(romaHira))));
        if (exact) exactR.push(r);
        else if (partial) partR.push(r);
      }
      for (const r of [...exactR, ...partR].slice(0, 14)) {
        add(`rad:${r.num}`, {
          kind: 'filter', type: 'radical', value: r.num,
          title: `${r.char} ${r.jaBase || r.jaName}${r.variant ? ` · ${r.variant}` : ''}${r.en ? ` · ${r.en}` : ''}`,
          badge: `Rad #${r.num}`, count: r.count,
        });
      }
      return out.slice(0, 14);
    }

    if (mode === 'reading') {
      const cleanRd = (r) => kataToHira(String(r || '').replace(/[-・.]/g, '').trim());
      const targets = [...new Set([hira, ...kanaForms].map(cleanRd).filter(Boolean))];
      for (const tgt of targets.slice(0, 2)) {
        const cnt = kankenItems.filter((it) => it.on.some((r) => cleanRd(r) === tgt) || it.kun.some((r) => cleanRd(r) === tgt)).length;
        if (cnt > 0) {
          add(`reading:${tgt}`, { kind: 'filter', type: 'reading', value: tgt, title: `Reading 「${tgt}」 (音・訓)`, badge: 'Reading', count: cnt });
        }
      }
      const kHits = [];
      for (const it of items) {
        const exact = targets.some((t) => it.on.some((r) => cleanRd(r) === t) || it.kun.some((r) => cleanRd(r) === t));
        const starts = !exact && targets.some((t) => t.length >= 2 && (it.on.some((r) => cleanRd(r).startsWith(t)) || it.kun.some((r) => cleanRd(r).startsWith(t))));
        if (exact || starts) {
          const score = (exact ? -2000 : 0) + (it.isJoyo ? 0 : 10000) + it.kankenRank * 200 + Math.min(it.freqRank, 3000);
          kHits.push({ it, score });
        }
      }
      kHits.sort((a, b) => a.score - b.score);
      for (const { it } of kHits.slice(0, 10)) {
        const rds = [...new Set([it.on[0], it.kun[0]].filter(Boolean))].join(' · ') || it.reading || '—';
        add(`kanji:${it.char}`, { kind: 'kanji', item: it, char: it.char, title: `${it.char} · ${it.meaning} (${rds})`, badge: it.gradeMeta.short });
      }
      for (const w of wordSearchList) {
        if (out.length >= 14) break;
        if (targets.some((t) => w.reading === t || (t.length >= 2 && w.reading.startsWith(t)))) {
          add(`word:${w.word}`, { kind: 'word', word: w.word, reading: w.reading, meaning: w.meaning, chars: w.kanjiChars, char: w.kanjiChars[0], title: `${w.word} (${w.reading}) · ${w.meaning}`, badge: 'Word' });
        }
      }
      return out.slice(0, 14);
    }

    if (mode === 'meaning') {
      const mHits = [];
      for (const it of items) {
        const ml = it.meaning.toLowerCase();
        const fl = (it.fullMeaning || '').toLowerCase();
        const exact = ml === q;
        const starts = !exact && ml.startsWith(q);
        const inc = !exact && !starts && (ml.includes(q) || fl.includes(q));
        if (exact || starts || inc) {
          const score = (exact ? -4000 : starts ? -1500 : 0) + (it.isJoyo ? 0 : 10000) + it.kankenRank * 200 + Math.min(it.freqRank, 3000);
          mHits.push({ it, score });
        }
      }
      mHits.sort((a, b) => a.score - b.score);
      for (const { it } of mHits.slice(0, 10)) {
        const rds = [...new Set([it.on[0], it.kun[0]].filter(Boolean))].join(' · ') || it.reading || '—';
        add(`kanji:${it.char}`, { kind: 'kanji', item: it, char: it.char, title: `${it.char} · ${it.meaning} (${rds})`, badge: it.gradeMeta.short });
      }
      for (const w of wordSearchList) {
        if (out.length >= 14) break;
        if (w.meaningLow === q || (q.length >= 3 && w.meaningLow.includes(q))) {
          add(`word:${w.word}`, { kind: 'word', word: w.word, reading: w.reading, meaning: w.meaning, chars: w.kanjiChars, char: w.kanjiChars[0], title: `${w.word} (${w.reading}) · ${w.meaning}`, badge: 'Word' });
        }
      }
      return out.slice(0, 14);
    }

    // 0) Compound multi-filter detection
    const compoundParts = q.split(/\s*(?:\+|&|,|\band\b)\s*/).filter(Boolean);
    const splitTokens = compoundParts.length >= 2 ? compoundParts : (() => {
      const m = /^((?:grade|g|小)\s*[1-6]|(?:kanken|漢検|kk)\s*(?:pre[- ]?|準)?(?:10|[1-9])(?:級)?|n[1-5]|top\s*\d{2,4}|left-right|top-bottom|enclosure|solid)\s+(.+)$/.exec(q);
      return m ? [m[1].trim(), m[2].trim()] : [];
    })();
    if (splitTokens.length >= 2) {
      const resolved = [];
      for (const tok of splitTokens.slice(0, 3)) {
        const sub = suggestQueries(tok, 'all').find((h) => h.kind === 'filter');
        if (sub) resolved.push(sub);
      }
      if (resolved.length >= 2) {
        const filters = resolved.map((r) => ({ type: r.type, value: r.value, label: r.title }));
        const cnt = kankenItems.filter((it) => matchesFilters(it, filters)).length;
        add(`compound:${filters.map((f) => `${f.type}:${f.value}`).join('+')}`, {
          kind: 'compound', filters, title: filters.map((f) => f.label).join('  +  '), badge: 'Combo', count: cnt,
        });
      }
    }

    // 1) School Grades
    const gMatch = /^(?:grade|g|小)\s*([1-6])$/.exec(q);
    if (gMatch) {
      const gm = SCHOOL_GRADES[Number(gMatch[1]) - 1];
      add(`grade:${gm.id}`, { kind: 'filter', type: 'grade', value: gm.id, title: `${gm.label} (${gm.ja})`, badge: 'Grade', count: kankenItems.filter((x) => x.gradeId === gm.id).length });
    }
    for (const gm of SCHOOL_GRADES) {
      if (gm.label.toLowerCase().includes(q) || gm.ja.includes(q) || gm.id === q) {
        add(`grade:${gm.id}`, { kind: 'filter', type: 'grade', value: gm.id, title: `${gm.label} (${gm.ja})`, badge: 'Grade', count: kankenItems.filter((x) => x.gradeId === gm.id).length });
      }
    }

    // 2) Official Kanken Levels
    const kkClean = q.replace(/\s+/g, ' ');
    const kkPre = /^(?:kanken|漢検|kk)?\s*(?:pre[- ]?|jun[- ]?|準)\s*([12])(?:級)?$/.exec(kkClean);
    if (kkPre) {
      const id = `準${kkPre[1]}級`;
      const km = kankenMetaFor(id);
      add(`kanken:${id}`, { kind: 'filter', type: 'kanken', value: id, title: `${km.label} (${id})`, badge: 'Kanken', count: kankenItems.filter((x) => x.kk === id).length });
    }
    const kkNum = /^(?:kanken|漢検|kk)\s*([1-9]|10)(?:級)?$/.exec(kkClean) || /^([1-9]|10)級$/.exec(kkClean);
    if (kkNum) {
      const id = `${kkNum[1]}級`;
      const km = kankenMetaFor(id);
      add(`kanken:${id}`, { kind: 'filter', type: 'kanken', value: id, title: `${km.label} (${id})`, badge: 'Kanken', count: kankenItems.filter((x) => x.kk === id).length });
    }
    if (q.startsWith('kank') || q.startsWith('漢検')) {
      for (const km of KANKEN_LEVELS) {
        add(`kanken:${km.id}`, { kind: 'filter', type: 'kanken', value: km.id, title: `${km.label} (${km.id})`, badge: 'Kanken', count: kankenItems.filter((x) => x.kk === km.id).length });
      }
    }

    // 3) Top Frequency
    const freqM = /^(?:top|core|freq)\s*(\d{2,4})$/.exec(q);
    if (freqM) {
      const n = Math.max(10, Math.min(2500, Number(freqM[1])));
      add(`freq:${n}`, { kind: 'filter', type: 'freq', value: n, title: `Top ${n} Most Frequent Kanji`, badge: 'Freq', count: kankenItems.filter((x) => x.freqRank <= n).length });
    }

    // 4) Strokes
    const stRange = /^(?:strokes?[:\s]*)?(\d{1,2})\s*[-–]\s*(\d{1,2})(?:\s*strokes?|画)?$/.exec(q);
    if (stRange) {
      const a = Number(stRange[1]), b = Number(stRange[2]);
      const val = `${Math.min(a, b)}-${Math.max(a, b)}`;
      add(`strokes:${val}`, { kind: 'filter', type: 'strokes', value: val, title: `${val} Strokes`, badge: 'Strokes', count: kankenItems.filter((x) => x.strokes >= Math.min(a, b) && x.strokes <= Math.max(a, b)).length });
    }
    const stCmp = /^(?:strokes?[:\s]*)?([<>])\s*(\d{1,2})(?:\s*strokes?|画)?$/.exec(q);
    if (stCmp) {
      const val = `${stCmp[1]}${stCmp[2]}`;
      add(`strokes:${val}`, { kind: 'filter', type: 'strokes', value: val, title: `${stCmp[1] === '<' ? 'Under' : 'Over'} ${stCmp[2]} Strokes`, badge: 'Strokes', count: kankenItems.filter((x) => (stCmp[1] === '<' ? x.strokes < Number(stCmp[2]) : x.strokes > Number(stCmp[2]))).length });
    }
    const stExact = /^(?:strokes?[:\s]+(\d{1,2})|(\d{1,2})\s*(?:strokes?|画))$/.exec(q);
    if (stExact) {
      const n = Number(stExact[1] || stExact[2]);
      add(`strokes:${n}`, { kind: 'filter', type: 'strokes', value: `${n}`, title: `${n} Strokes (${n}画)`, badge: 'Strokes', count: kankenItems.filter((x) => x.strokes === n).length });
    }

    // 5) SKIP Codes ("1-3-8", "skip 2-3-4", "skip:1-3") & Kodansha KKLD numbers ("kkld 439", "#439")
    const kkldM = /^(?:kkld|kodansha|#)[:\s]*(\d{1,4})$/.exec(q);
    if (kkldM) {
      const num = Number(kkldM[1]);
      const hit = items.find((x) => x.kkld === num) || items.find((x) => x.kkld1999 === num);
      if (hit) {
        add(`kanji:${hit.char}`, {
          kind: 'kanji', item: hit, char: hit.char,
          title: `${hit.char} · ${hit.meaning} (KKLD #${hit.kkld || num} · ${hit.reading || '—'})`,
          badge: `KKLD #${hit.kkld || num}`,
        });
      }
    }
    const skipM = /^(?:skip[:\s]*)?([1-4])-(\d{1,2})(?:-(\d{1,2}))?$/.exec(q);
    if (skipM) {
      const code = skipM[3] ? `${skipM[1]}-${skipM[2]}-${skipM[3]}` : `${skipM[1]}-${skipM[2]}`;
      const sm = SKIP_SHAPES.find((s) => s.id === skipM[1]);
      const cnt = kankenItems.filter((x) => matchesSingleFilter(x, { type: 'skip', value: code })).length;
      add(`skip:${code}`, {
        kind: 'filter', type: 'skip', value: code,
        title: `SKIP ${code} (${sm?.mark || ''} ${sm?.short || ''})`,
        badge: 'SKIP', count: cnt,
      });
    }
    // Classical 7 Radical Positions ("hen", "tsukuri", "kanmuri", "ashi", "tare", "nyo", "kamae", "へん", "かんむり"…)
    for (const rp of RADICAL_POSITIONS) {
      const rpRoma = rp.roma.toLowerCase().replace('ō', 'o');
      if (q === rp.id || q === rp.kanji || q === rpRoma || q === rp.roma.toLowerCase() || (q.length >= 3 && rp.en.toLowerCase().includes(q))) {
        const cnt = kankenItems.filter((x) => radicalPosition(x) === rp.id).length;
        add(`radpos:${rp.id}`, {
          kind: 'filter', type: 'radpos', value: rp.id,
          title: `${rp.kanji} ${rp.id} · ${rp.roma} (${rp.en})`,
          badge: 'Position', count: cnt,
        });
      }
    }

    // 5b) SKIP Shapes
    const shapeAliases = { lr: '1', 'left-right': '1', left: '1', '⿰': '1', tb: '2', 'top-bottom': '2', top: '2', '⿱': '2', enc: '3', enclosure: '3', '⿴': '3', solid: '4', '◉': '4' };
    if (shapeAliases[q]) {
      const sm = SKIP_SHAPES.find((s) => s.id === shapeAliases[q]);
      if (sm) add(`shape:${sm.id}`, { kind: 'filter', type: 'shape', value: sm.id, title: sm.label, badge: 'Shape', count: kankenItems.filter((x) => x.shapeId === sm.id).length });
    }
    for (const sm of SKIP_SHAPES) {
      if (q.length >= 3 && sm.label.toLowerCase().includes(q)) {
        add(`shape:${sm.id}`, { kind: 'filter', type: 'shape', value: sm.id, title: sm.label, badge: 'Shape', count: kankenItems.filter((x) => x.shapeId === sm.id).length });
      }
    }

    // 6) JLPT Levels
    for (const jm of JLPT_LEVELS) {
      if (jm.id.toLowerCase() === q || jm.label.toLowerCase().includes(q)) {
        add(`jlpt:${jm.id}`, { kind: 'filter', type: 'jlpt', value: jm.id, title: `${jm.label} · ${jm.sub}`, badge: 'JLPT', count: kankenItems.filter((x) => x.isJoyo && x.jlpt === jm.id).length });
      }
    }

    // 7) SRS Mastery & Compounding Frontier filters
    if ('srs known review studied mastery'.includes(q) && q.length >= 2) {
      add('srs:known', { kind: 'filter', type: 'srs', value: 'known', title: 'All Kanji Known by SRS', badge: 'Mastery', count: items.filter((x) => x.srsTier !== 'unseen' && x.srsTier !== 'frontier').length });
    }
    if ('frontier unlock ready next'.includes(q) && q.length >= 2) {
      add('srs:frontier', { kind: 'filter', type: 'srs', value: 'frontier', title: 'Ready to Unlock (1-Step Frontier)', badge: 'Frontier', count: kankenItems.filter((x) => x.srsTier === 'frontier').length });
    }
    for (const st of SRS_TIERS) {
      if (st.id.includes(q) || st.label.toLowerCase().includes(q)) {
        add(`srs:${st.id}`, { kind: 'filter', type: 'srs', value: st.id, title: `Mastery · ${st.label}`, badge: 'Mastery', count: kankenItems.filter((x) => x.srsTier === st.id).length });
      }
    }

    // 8) Shared written part with listed on-readings
    const soundMatch = /^(?:sound|phonetic|on|keisei|音符?)[:\s]+(.)$/.exec(q);
    const soundChar = soundMatch ? soundMatch[1] : ([...q].length === 1 && phoneticSeriesMap.has(q) ? q : '');
    if (soundChar && phoneticSeriesMap.has(soundChar)) {
      const s = phoneticSeriesMap.get(soundChar);
      add(`phonetic:${s.core}`, { kind: 'filter', type: 'phonetic', value: s.core, title: `Written part 「${s.core}」 · on ${s.sound}`, badge: 'Sound', count: s.members.length });
    }

    // 9) EXACT Radical matches first ("tehen", "sanzui", "ninben", "扌", "hand", "water") — partial matches come AFTER exact kanji & words!
    const partialRadHits = [];
    for (const r of radicalList) {
      const exact = r.char === q || r.variant === q || r.romaName === q || r.romaBase === q || r.jaName === hira || r.jaBase === hira || r.en === q;
      const partial = !exact && (
        (q.length >= 2 && (r.romaName.includes(q) || r.romaBase.includes(q) || r.en.includes(q) || r.jaName.includes(hira)))
        || (romaHira.length >= 2 && (r.jaName.includes(romaHira) || r.jaBase.includes(romaHira)))
      );
      if (exact) {
        // If `q` is also a 1-syllable Kanji reading like "bun", still let Grade 1 Kanji 文 appear right alongside/above!
        if (r.jaName === romaHira && byChar.has(r.char)) {
          partialRadHits.push(r);
        } else {
          add(`rad:${r.num}`, {
            kind: 'filter', type: 'radical', value: r.num,
            title: `${r.char} ${r.jaBase || r.jaName}${r.variant ? ` · ${r.variant}` : ''}${r.en ? ` · ${r.en}` : ''}`,
            badge: 'Radical', count: r.count,
          });
        }
      } else if (partial) {
        partialRadHits.push(r);
      }
    }

    // 10) Visual Part filter (explicit "part:X")
    const partMatch = /^part[:\s]+(.)$/.exec(q);
    const partChar = partMatch ? partMatch[1] : ([...q].length === 1 && byPart.has(q) ? q : '');
    if (partChar && (byPart.get(partChar)?.length || 0) >= 2) {
      add(`part:${partChar}`, { kind: 'filter', type: 'part', value: partChar, title: `Contains visual part 「${partChar}」`, badge: 'Part', count: byPart.get(partChar).length });
    }

    // 11) Direct Kanji (exact reading/meaning ranked by Grade & Frequency first!) + Real Japanese Compound Words!
    const exactKanjiHits = [];
    for (const it of items) {
      const exactChar = it.char === q;
      const exactMean = it.meaning.toLowerCase() === q;
      const exactKana = it.on.includes(hira) || it.kun.includes(hira) || kanaForms.some((k) => it.on.includes(k) || it.kun.includes(k));
      if (exactChar || exactMean || exactKana) {
        const score = (exactChar ? -5000 : exactMean ? -2000 : 0) + (it.isJoyo ? 0 : 10000) + it.kankenRank * 200 + Math.min(it.freqRank, 3000);
        exactKanjiHits.push({ it, score });
      }
    }
    exactKanjiHits.sort((a, b) => a.score - b.score);
    for (const { it } of exactKanjiHits.slice(0, 8)) {
      const rds = [...new Set([it.on[0], it.kun[0]].filter(Boolean))].join(' · ') || it.reading || '—';
      add(`kanji:${it.char}`, {
        kind: 'kanji',
        item: it,
        char: it.char,
        title: `${it.char} · ${it.meaning} (${rds})`,
        badge: it.gradeMeta.short,
      });
    }

    // Real Japanese Compound Word matches (e.g. "bunka" -> 文化, "kanjou" -> 感情, "bunpou" -> 文法, "culture" -> 文化!)
    if (q.length >= 2) {
      let wordAdded = 0;
      for (const w of wordSearchList) {
        if (wordAdded >= 4) break;
        const hit = w.word === q || w.reading === hira || kanaForms.includes(w.reading) || w.meaningLow === q
          || (q.length >= 3 && (w.reading.startsWith(hira) || kanaForms.some((k) => w.reading.startsWith(k)) || w.meaningLow.startsWith(q)));
        if (hit) {
          add(`word:${w.word}`, {
            kind: 'word',
            word: w.word,
            reading: w.reading,
            meaning: w.meaning,
            chars: w.kanjiChars,
            char: w.kanjiChars[0],
            title: `${w.word} (${w.reading}) · ${w.meaning}`,
            badge: 'Word',
          });
          wordAdded++;
        }
      }
    }

    // Secondary / partial radical matches (e.g. Radical 文 ぶん, 攵 のぶん) cleanly after exact kanji & words!
    for (const r of partialRadHits.slice(0, 4)) {
      add(`rad:${r.num}`, {
        kind: 'filter', type: 'radical', value: r.num,
        title: `${r.char} ${r.jaBase || r.jaName}${r.variant ? ` · ${r.variant}` : ''}${r.en ? ` · ${r.en}` : ''}`,
        badge: 'Radical', count: r.count,
      });
    }

    for (const [w, spec] of Object.entries(FLAGSHIP_WORDS)) {
      const kanaMatch = kanaForms.some((k) => spec.reading.includes(k));
      if (w.includes(q) || spec.reading.includes(hira) || kanaMatch || (spec.meaning || '').toLowerCase().includes(q)) {
        const it = byChar.get(spec.primaryKanji);
        if (it) add(`kanji:${it.char}`, { kind: 'kanji', item: it, char: it.char, title: `${it.char} · ${it.meaning} (${w} ${spec.reading})`, badge: it.gradeMeta.short });
      }
    }

    if (out.length < 12 && q.length >= 2) {
      const partialHits = [];
      for (const it of items) {
        if (it.searchBlob.includes(q) || kanaForms.some((k) => it.searchBlob.includes(k))) {
          partialHits.push(it);
        }
      }
      partialHits.sort((a, b) => (a.isJoyo ? 0 : 10000) - (b.isJoyo ? 0 : 10000) + a.kankenRank * 200 + a.freqRank - b.freqRank);
      for (const it of partialHits.slice(0, 12)) {
        if (out.length >= 14) break;
        add(`kanji:${it.char}`, { kind: 'kanji', item: it, char: it.char, title: `${it.char} · ${it.meaning} (${it.reading || '—'})`, badge: it.kk || it.gradeMeta.short });
      }
    }

    return out.slice(0, 14);
  }

  function colorFor(it, colorBy, isDark = false) {
    const key = isDark ? 'darkColor' : 'color';
    if (colorBy === 'mono') return null;
    if (colorBy === 'funky') {
      // Strictly order-grounded vivid pigment: keyed deterministically to Radical Realm (zero random codepoint noise!)
      const realmIdx = RADICAL_REALMS.findIndex((r) => r.id === it.realm?.id);
      return FUNKY_PALETTE[Math.max(0, realmIdx) % FUNKY_PALETTE.length];
    }
    if (colorBy === 'srs') return it.srsTierMeta[key];
    if (colorBy === 'grade') return it.gradeMeta[key];
    if (colorBy === 'kanken') return it.kankenMeta[key];
    if (colorBy === 'freq') return it.freqBand[key];
    if (colorBy === 'jlpt') return it.jlptMeta[key];
    if (colorBy === 'realm') return it.realm[key];
    if (colorBy === 'shape') return it.shapeMeta[key];
    if (colorBy === 'strokes') return it.strokeBand[key];
    return null;
  }

  // Multi-Dimensional Dictionary Indexes (On/Kun 50-On Index + A-Z English Keyword Index + Top Words)
  const topWordsByChar = new Map();
  for (const w of wordSearchList) {
    if (w.word.length < 2 || w.word.length > 3) continue;
    for (const c of w.kanjiChars) {
      if (!topWordsByChar.has(c)) topWordsByChar.set(c, []);
      const arr = topWordsByChar.get(c);
      if (arr.length < 3) arr.push({ word: w.word, reading: w.reading, meaning: w.meaning });
    }
  }
  function getTopWord(ch) {
    return topWordsByChar.get(ch)?.[0] || null;
  }
  function getTopWords(ch, limit = 2) {
    return (topWordsByChar.get(ch) || []).slice(0, limit);
  }

  // Complete Japanese Dictionary 50-On Reading Index (音訓索引) for any active pool — memoized!
  const readingIndexCache = new Map();
  function buildReadingIndex(pool, kind = 'all') {
    const cacheKey = `${pool.length}:${pool[0]?.char || ''}:${pool[pool.length - 1]?.char || ''}:${kind}`;
    if (readingIndexCache.has(cacheKey)) return readingIndexCache.get(cacheKey);
    const byReading = new Map(); // hira -> Item[]
    for (const it of pool) {
      const rds = kind === 'on' ? it.on : kind === 'kun' ? it.kun : [...it.on, ...it.kun];
      for (const r of rds) {
        const clean = kataToHira(String(r || '').replace(/[-・.]/g, '').trim());
        if (!clean) continue;
        if (!byReading.has(clean)) byReading.set(clean, []);
        const list = byReading.get(clean);
        if (!list.includes(it)) list.push(it);
      }
    }
    const rows = KANA_ROWS.map((row) => {
      const entries = [];
      for (const [rd, list] of byReading.entries()) {
        if (row.chars.includes(rd[0])) entries.push({ reading: rd, count: list.length, sample: list.slice(0, 6).map((x) => x.char) });
      }
      entries.sort((a, b) => b.count - a.count || a.reading.localeCompare(b.reading, 'ja'));
      return { ...row, entries, totalReadings: entries.length };
    });
    readingIndexCache.set(cacheKey, rows);
    return rows;
  }

  // Complete English A-Z + # Keyword Dictionary Index — memoized, zero silently dropped kanji!
  const englishIndexCache = new Map();
  function buildEnglishIndex(pool) {
    const cacheKey = `${pool.length}:${pool[0]?.char || ''}:${pool[pool.length - 1]?.char || ''}`;
    if (englishIndexCache.has(cacheKey)) return englishIndexCache.get(cacheKey);
    const byLetter = new Map();
    for (let c = 65; c <= 90; c++) byLetter.set(String.fromCharCode(c), []);
    byLetter.set('#', []);
    for (const it of pool) {
      const m = String(it.meaning || '').trim();
      if (!m || m === '—') continue;
      const lead = m[0]?.toUpperCase();
      if (lead && /^[A-Z]$/.test(lead)) byLetter.get(lead).push(it);
      else byLetter.get('#').push(it);
    }
    for (const list of byLetter.values()) {
      list.sort((a, b) => a.meaning.localeCompare(b.meaning, 'en') || a.freqRank - b.freqRank);
    }
    englishIndexCache.set(cacheKey, byLetter);
    return byLetter;
  }

  // Verified SKIP-matched Radical Assembly rounds for Kyoto Museum "Radical Forge" (部首合体) game!
  // Zero bogus pairs: every candidate partner `p` is verified against canonical SKIP stroke splits!
  function buildForgeRounds({ elementaryOnly = false } = {}) {
    const allowedPos = new Set(['へん', 'かんむり', 'つくり', 'たれ', 'にょう']);
    const groups = new Map(); // radNum -> { rad, slotType, pairs: Map<partnerChar, targetItem> }

    for (const it of items) {
      if (!it.isJoyo || !it.inBunki || !it.radNum || !it.skipParts || it.skipParts.length !== 3) continue;
      if (elementaryOnly && !(it.kr >= 1 && it.kr <= 6)) continue;
      const r = it.radObj;
      if (!r || !allowedPos.has(r.pos) || (useIndex && !it.radicalEntry?.position)) continue;

      const [pat, s1, s2] = it.skipParts;
      let wantPat = 0;
      let targetPartStrokes = 0;
      let slotType = 'left'; // where the radical sits: 'left' | 'top' | 'right' | 'wrap'
      if (r.pos === 'へん') { wantPat = 1; targetPartStrokes = s2; slotType = 'left'; }
      else if (r.pos === 'かんむり') { wantPat = 2; targetPartStrokes = s2; slotType = 'top'; }
      else if (r.pos === 'つくり') { wantPat = 1; targetPartStrokes = s1; slotType = 'right'; }
      else if (r.pos === 'たれ' || r.pos === 'にょう') { wantPat = 3; targetPartStrokes = s2; slotType = 'wrap'; }
      if (pat !== wantPat || targetPartStrokes < 2) continue;

      // Find the exact partner kanji in it.parts whose stroke count matches the non-radical side!
      const matches = (it.parts || []).filter((p) => {
        if (!p || p === it.char || p === r.char || p === r.variant) return false;
        const pIt = byChar.get(p);
        return Boolean(pIt && pIt.strokes === targetPartStrokes && pIt.isJoyo);
      });
      if (matches.length !== 1) continue;
      const partnerChar = matches[0];

      if (!groups.has(r.num)) groups.set(r.num, { rad: r, slotType, pairs: new Map() });
      const g = groups.get(r.num);
      // Keep the most frequent / earliest-grade Jōyō kanji if a partner forms >1
      if (!g.pairs.has(partnerChar) || it.freqRank < g.pairs.get(partnerChar).freqRank) {
        g.pairs.set(partnerChar, it);
      }
    }

    const rounds = [];
    for (const g of groups.values()) {
      if (g.pairs.size < 6) continue;
      const allPairs = [...g.pairs.entries()]
        .map(([partner, target]) => ({ partner, partnerItem: byChar.get(partner), target }))
        .sort((a, b) => a.target.freqRank - b.target.freqRank);
      rounds.push({ rad: g.rad, slotType: g.slotType, pairs: allPairs });
    }
    rounds.sort((a, b) => b.pairs.length - a.pairs.length);
    return rounds;
  }

  // Bidirectional everyday 2-kanji Jōyō compound graph for "Compound Chain" (熟語連鎖) game!
  let chainGraphCache = null;
  function buildChainGraph() {
    if (chainGraphCache) return chainGraphCache;
    const graph = new Map(); // ch -> Map<partnerCh, { word, reading, meaning }>
    for (const w of wordSearchList) {
      if (w.word.length !== 2 || w.kanjiChars.length !== 2) continue;
      const [a, b] = w.kanjiChars;
      if (a === b) continue;
      const itA = byChar.get(a), itB = byChar.get(b);
      if (!itA?.isJoyo || !itB?.isJoyo) continue;
      if (!graph.has(a)) graph.set(a, new Map());
      if (!graph.has(b)) graph.set(b, new Map());
      if (!graph.get(a).has(b)) graph.get(a).set(b, { word: w.word, reading: w.reading, meaning: w.meaning, order: 'ab' });
      if (!graph.get(b).has(a)) graph.get(b).set(a, { word: w.word, reading: w.reading, meaning: w.meaning, order: 'ba' });
    }
    chainGraphCache = graph;
    return graph;
  }

  api.srsCounts = syncSrs();
  api.syncSrs = syncSrs;
  api.recordLocalPractice = recordLocalPractice;
  api.getLocalPracticeLog = () => [...localPracticeEntries];
  api.enrichCorpora = enrichCorpora;
  api.groupItems = groupItems;
  api.filterNameJa = filterNameJa;
  api.levelCounts = levelCounts;
  api.suggestQueries = suggestQueries;
  api.matchesSingleFilter = matchesSingleFilter;
  api.matchesFilters = matchesFilters;
  api.colorFor = colorFor;
  api.getTopWord = getTopWord;
  api.getTopWords = getTopWords;
  api.buildReadingIndex = buildReadingIndex;
  api.buildEnglishIndex = buildEnglishIndex;
  api.buildForgeRounds = buildForgeRounds;
  api.buildChainGraph = buildChainGraph;
  return api;
}
