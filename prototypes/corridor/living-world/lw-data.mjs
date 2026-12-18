// BUNKI Living World — Unified 3-Tier Data & Beginner-Friendly Corpus Resolver
// Harmonizes Claude Fable 5.2's 15 canonical radical pigments with BOTH:
//   - Tier 2 Flagship Families: 青 (清・晴・情・精・静 -> 清水・晴天・感情・精神・静か)
//                               and 戠 (織・職・識) + 組 (且 -> 組織・職業・意識・知識)
//   - Tier 1 uses the numbered dictionary radical and actual stroke data.
//     Unsegmented characters never inherit a guessed split or sound family.

import { normalizeReadingAnswer } from '../modules/romaji-kana.mjs';
import { strokePaths } from './lw-strokes.mjs';

export const CANONICAL_PIGMENTS = {
  糸: '#c0392b', 言: '#c98a2b', 耳: '#3f7fb5', 氵: '#2f8a9e', 水: '#2f8a9e',
  木: '#4f8a4b', 火: '#d0602a', 灬: '#d0602a', 日: '#d4a019', 月: '#8f9bb8',
  土: '#8a6a45', 金: '#b8962e', 人: '#b05a6a', 亻: '#b05a6a', 口: '#a8743c',
  心: '#b23a55', 忄: '#b23a55', 手: '#9a6b4f', 扌: '#9a6b4f', 女: '#b0506f',
  米: '#c8ae70', 争: '#7c8b9e', 門: '#7e6348', 辶: '#467c74', 艸: '#4d824b',
  艹: '#4d824b', 竹: '#4c8256', 石: '#727b86', 雨: '#4c7ca4', 山: '#567861',
  目: '#557b9c', 田: '#8a7a42', 青: '#21577a', 宀: '#7e6348', 穴: '#7e6348',
  皿: '#8a7a42', 貝: '#b8962e', 寸: '#9a6b4f',
};

export const RADICAL_INFO = {
  氵: { char: '氵', name: 'Water', jp: 'さんずい', color: '#2f8a9e', soft: '#8ed3e0', rgb: [0.184, 0.541, 0.620], hint: 'Think of flowing water and clean springs.', story: 'Three splashing water drops on the left — flowing, washing, or crystal-clear.' },
  水: { char: '水', name: 'Water', jp: 'みず', color: '#2f8a9e', soft: '#8ed3e0', rgb: [0.184, 0.541, 0.620], hint: 'Think of flowing streams and water.', story: 'Flowing water — streams, seas, and clarity.' },
  日: { char: '日', name: 'Sun', jp: 'ひへん', color: '#d4a019', soft: '#f5d87a', rgb: [0.831, 0.627, 0.098], hint: 'Think of sunlight and clear weather.', story: 'A bright window framing the sun — daylight, weather, and time.' },
  忄: { char: '忄', name: 'Heart', jp: 'りっしんべん', color: '#b23a55', soft: '#e896a8', rgb: [0.698, 0.227, 0.333], hint: 'Think of where feelings live inside you.', story: 'The standing heart on the left — human emotion, feeling, and inner state.' },
  心: { char: '心', name: 'Heart', jp: 'こころ', color: '#b23a55', soft: '#e896a8', rgb: [0.698, 0.227, 0.333], hint: 'Think of the heart carrying feelings and thoughts.', story: 'The beating heart — thoughts, feelings, and human warmth.' },
  米: { char: '米', name: 'Rice', jp: 'こめへん', color: '#c8ae70', soft: '#efe2be', rgb: [0.784, 0.682, 0.439], hint: 'Think of polished rice — pure essence with no waste.', story: 'Polished white grains — finely sifted, nourished, or refined essence.' },
  争: { char: '争', name: 'Contend', jp: 'あらそう', color: '#7c8b9e', soft: '#b9c6d6', rgb: [0.486, 0.545, 0.620], hint: 'Think of two tugging hands finally letting go into stillness.', story: 'Two tugging hands — placed beside clear 青, struggle drops away into stillness.' },
  糸: { char: '糸', name: 'Thread', jp: 'いとへん', color: '#c0392b', soft: '#ef9a91', rgb: [0.753, 0.224, 0.169], hint: 'Think of threads woven together into fabric or a group.', story: 'Twisted silk threads — separate strands woven until they hold together.' },
  言: { char: '言', name: 'Speech', jp: 'ごんべん', color: '#c98a2b', soft: '#f1cf92', rgb: [0.788, 0.541, 0.169], hint: 'Think of spoken words naming what you know.', story: 'Spoken words in warm amber — naming what you notice so memory holds it.' },
  耳: { char: '耳', name: 'Ear', jp: 'みみへん', color: '#3f7fb5', soft: '#9cc8ec', rgb: [0.247, 0.498, 0.710], hint: 'Think of listening closely to master a craft or job.', story: 'An attentive ear — listening closely to hear the grain of a craft or post.' },
  木: { char: '木', name: 'Tree', jp: 'きへん', color: '#4f8a4b', soft: '#9fd09b', rgb: [0.310, 0.541, 0.294], hint: 'Think of living trees, forests, and timber.', story: 'Rooted timber and living wood — forests, craft, and structure.' },
  火: { char: '火', name: 'Fire', jp: 'ひへん', color: '#d0602a', soft: '#f3ad88', rgb: [0.816, 0.376, 0.165], hint: 'Think of heat, light, and flame.', story: 'Rising flame — heat, light, and transformation.' },
  灬: { char: '灬', name: 'Fire', jp: 'れっか', color: '#d0602a', soft: '#f3ad88', rgb: [0.816, 0.376, 0.165], hint: 'Four embers glowing underneath — heat and fire.', story: 'Four glowing embers below — warmth, cooking, and bright light.' },
  人: { char: '人', name: 'Person', jp: 'にんべん', color: '#b05a6a', soft: '#e4a7b2', rgb: [0.690, 0.353, 0.416], hint: 'Think of a person standing upright.', story: 'A person standing upright — human action, company, and society.' },
  亻: { char: '亻', name: 'Person', jp: 'にんべん', color: '#b05a6a', soft: '#e4a7b2', rgb: [0.690, 0.353, 0.416], hint: 'Think of a person standing on the left.', story: 'Standing person on the left — human roles, habits, and relationships.' },
  口: { char: '口', name: 'Mouth', jp: 'くちへん', color: '#a8743c', soft: '#dfc096', rgb: [0.659, 0.455, 0.235], hint: 'Think of voice, taste, or an opening.', story: 'An open mouth or opening — voice, taste, and doorways.' },
  手: { char: '手', name: 'Hand', jp: 'てへん', color: '#9a6b4f', soft: '#d6b49e', rgb: [0.604, 0.420, 0.310], hint: 'Think of a hand reaching, holding, or making.', story: 'A working hand — grasping, shaping, and everyday craft.' },
  扌: { char: '扌', name: 'Hand', jp: 'てへん', color: '#9a6b4f', soft: '#d6b49e', rgb: [0.604, 0.420, 0.310], hint: 'Think of a hand doing physical work.', story: 'The hand radical on the left — direct physical action and craft.' },
  女: { char: '女', name: 'Woman', jp: 'おんなへん', color: '#b0506f', soft: '#e6a3b9', rgb: [0.690, 0.314, 0.435], hint: 'Think of family, care, and beginnings.', story: 'Grace and lineage — family, care, and beginnings.' },
  金: { char: '金', name: 'Metal', jp: 'かねへん', color: '#b8962e', soft: '#e6d084', rgb: [0.722, 0.588, 0.180], hint: 'Think of forged metal, gold, or tools.', story: 'Forged metal and gold — tools, bells, coins, and blades.' },
  土: { char: '土', name: 'Earth', jp: 'つちへん', color: '#8a6a45', soft: '#c9b192', rgb: [0.541, 0.416, 0.271], hint: 'Think of ground, soil, and places.', story: 'Packed earth — ground, places, walls, and borders.' },
  月: { char: '月', name: 'Moon / Body', jp: 'つきへん', color: '#8f9bb8', soft: '#c7d0e4', rgb: [0.561, 0.608, 0.722], hint: 'Think of moonlight, months, or the body.', story: 'Moonlight and time — or the living body when standing for flesh.' },
  門: { char: '門', name: 'Gate', jp: 'もんがまえ', color: '#7e6348', soft: '#c7b098', rgb: [0.494, 0.388, 0.282], hint: 'Think of wooden doors opening or closing.', story: 'Twin wooden doors — opening, closing, asking, and framing space.' },
  艹: { char: '艹', name: 'Plant', jp: 'くさかんむり', color: '#4d824b', soft: '#a3cca1', rgb: [0.302, 0.510, 0.294], hint: 'Two tiny sprouts overhead — plants and flowers.', story: 'Twin sprouts overhead — plants, flowers, tea, and medicine.' },
  辶: { char: '辶', name: 'Road', jp: 'しんにょう', color: '#467c74', soft: '#99c9c2', rgb: [0.275, 0.486, 0.455], hint: 'Think of footsteps moving along a road.', story: 'Footsteps along a road — movement, arrival, and journeys.' },
  竹: { char: '竹', name: 'Bamboo', jp: 'たけかんむり', color: '#4c8256', soft: '#9eccaa', rgb: [0.298, 0.510, 0.337], hint: 'Two bamboo leaves overhead.', story: 'Twin bamboo leaves — brushes, flutes, baskets, and answers.' },
  石: { char: '石', name: 'Stone', jp: 'いしへん', color: '#727b86', soft: '#b6bec8', rgb: [0.447, 0.482, 0.525], hint: 'Think of carved stone or rock.', story: 'Carved stone — weight, precision, and enduring rock.' },
  雨: { char: '雨', name: 'Rain', jp: 'あめかんむり', color: '#4c7ca4', soft: '#9fc4e0', rgb: [0.298, 0.486, 0.643], hint: 'Rain clouds overhead — weather and sky.', story: 'Rain clouds overhead — snow, fog, thunder, and open weather.' },
  山: { char: '山', name: 'Mountain', jp: 'やまへん', color: '#567861', soft: '#a2c2ac', rgb: [0.337, 0.471, 0.380], hint: 'Three mountain peaks.', story: 'Three peaks — ridges, islands, and steep trails.' },
  目: { char: '目', name: 'Eye', jp: 'めへん', color: '#557b9c', soft: '#a4c4df', rgb: [0.333, 0.482, 0.612], hint: 'Think of seeing, watching, or looking.', story: 'An upright eye — watching, sleeping, and seeing clearly.' },
  田: { char: '田', name: 'Field', jp: 'たへん', color: '#8a7a42', soft: '#ccc093', rgb: [0.541, 0.478, 0.259], hint: 'Think of divided rice fields or plots of land.', story: 'Divided rice paddies — boundaries, neighborhoods, and thought.' },
  宀: { char: '宀', name: 'Roof', jp: 'うかんむり', color: '#7e6348', soft: '#c7b098', rgb: [0.494, 0.388, 0.282], hint: 'A roof sheltering home and safety.', story: 'A protective roof overhead — home, peace, and shelter.' },
  皿: { char: '皿', name: 'Dish', jp: 'さら', color: '#8a7a42', soft: '#ccc093', rgb: [0.541, 0.478, 0.259], hint: 'A flat dish or vessel underneath.', story: 'A vessel or dish below — holding food, water, or treasure.' },
  貝: { char: '貝', name: 'Shell / Value', jp: 'かい', color: '#b8962e', soft: '#e6d084', rgb: [0.722, 0.588, 0.180], hint: 'Ancient cowrie shells — treasure, buying, and value.', story: 'Ancient shell money — value, buying, selling, and gifts.' },
};

export function hexToRgbNorm(hex) {
  const clean = String(hex || '#21577a').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  if (Number.isNaN(n)) return [0.13, 0.34, 0.48];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function kataToHira(s) {
  return String(s || '').replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

export function radicalMeta(radChar) {
  if (RADICAL_INFO[radChar]) return RADICAL_INFO[radChar];
  const color = CANONICAL_PIGMENTS[radChar] || '#2f6c8a';
  return {
    char: radChar || '部',
    name: radChar || 'Meaning part',
    jp: '',
    color,
    soft: '#b8d4e3',
    rgb: hexToRgbNorm(color),
    hint: `Look for the meaning part (${radChar}) that anchors this kanji.`,
    story: `This meaning part (${radChar}) keeps the exact same color wherever it appears across Bunki.`,
  };
}

// =========================================================================
// TIER 2 FLAGSHIP KANJI FAMILIES (Blender 5.1 3D Reliefs + Living Shin-Hanga Scenes!)
// =========================================================================
export const FLAGSHIP_KANJI = {
  清: {
    char: '清', slug: 'kiyoi', familyId: 'ao', familyLabel: '青 sound family (sei)',
    onyomi: 'せい・しょう', kunyomi: 'きよい', romajiOn: 'sei / shō', meaning: 'pure, clear',
    radical: '氵', radPos: 'left', spine: '青', spineHint: 'clear blue (sei)', effect: 'water', primaryWord: '清水',
    anchorYs: [0.24, 0.44, 0.68],
    story: 'Water (氵) meeting fresh blue clarity (青) makes 清 — water so pure you can count every pebble on the riverbed.',
    wrongVerb: 'pure water',
  },
  晴: {
    char: '晴', slug: 'hare', familyId: 'ao', familyLabel: '青 sound family (sei)',
    onyomi: 'せい', kunyomi: 'はれる', romajiOn: 'sei', meaning: 'clear sky, sunny',
    radical: '日', radPos: 'left', spine: '青', spineHint: 'clear blue (sei)', effect: 'sun', primaryWord: '晴天',
    anchorYs: [0.28, 0.46, 0.64, 0.78],
    story: 'Sun (日) breaking open clear blue (青) makes 晴 — rain clouds sweep aside and bright sunlight pours through.',
    wrongVerb: 'clear sunny sky',
  },
  情: {
    char: '情', slug: 'jou', familyId: 'ao', familyLabel: '青 sound family (sei)',
    onyomi: 'じょう・せい', kunyomi: 'なさけ', romajiOn: 'jō / sei', meaning: 'feeling, emotion',
    radical: '忄', radPos: 'left', spine: '青', spineHint: 'clear blue (sei)', effect: 'heart', primaryWord: '感情',
    anchorYs: [0.30, 0.50, 0.72],
    story: 'Standing heart (忄) glowing with vivid color (青) makes 情 — real human feeling, powering everyday words like 感情 (emotion) and 情報 (information).',
    wrongVerb: 'human feeling',
  },
  精: {
    char: '精', slug: 'sei', familyId: 'ao', familyLabel: '青 sound family (sei)',
    onyomi: 'せい・しょう', kunyomi: '—', romajiOn: 'sei / shō', meaning: 'refined essence, spirit',
    radical: '米', radPos: 'left', spine: '青', spineHint: 'clear blue (sei)', effect: 'grain', primaryWord: '精神',
    anchorYs: [0.26, 0.44, 0.62, 0.78],
    story: 'Rice (米) milled down to bright clarity (青) makes 精 — every outer husk stripped away until only pure focus remains.',
    wrongVerb: 'refined essence',
  },
  静: {
    char: '静', slug: 'shizu', familyId: 'ao', familyLabel: '青 sound family (sei)',
    onyomi: 'せい・じょう', kunyomi: 'しずか', romajiOn: 'sei / jō', meaning: 'quiet, still',
    radical: '争', radPos: 'right', spine: '青', spineHint: 'clear blue (sei)', effect: 'still', primaryWord: '静か',
    anchorYs: [0.25, 0.45, 0.65, 0.80],
    story: 'Clear blue (青) stands on the left while two tugging hands (争) sit on the right — tension lets go until every ripple flattens into calm.',
    wrongVerb: 'stillness and quiet',
  },
  織: {
    char: '織', slug: 'ori', familyId: 'shiki', familyLabel: '戠 sound family (shoku / shiki)',
    onyomi: 'しょく・しき', kunyomi: 'おる', romajiOn: 'shoku / shiki', meaning: 'weave',
    radical: '糸', radPos: 'left', spine: '戠', spineHint: 'sound core (shiki)', effect: 'heart', primaryWord: '組織',
    anchorYs: [0.26, 0.42, 0.58, 0.76],
    story: 'Silk thread (糸) woven through the sound core (戠) makes 織 — turning separate strands into strong fabric and organizations.',
    wrongVerb: 'weaving fabric',
  },
  職: {
    char: '職', slug: 'shoku', familyId: 'shiki', familyLabel: '戠 sound family (shoku / shiki)',
    onyomi: 'しょく', kunyomi: '—', romajiOn: 'shoku', meaning: 'job, craft, vocation',
    radical: '耳', radPos: 'left', spine: '戠', spineHint: 'sound core (shoku)', effect: 'water', primaryWord: '職業',
    anchorYs: [0.24, 0.42, 0.60, 0.78],
    story: 'An attentive ear (耳) set beside the same sound core (戠) makes 職 — listening closely to master one’s job and craft.',
    wrongVerb: 'job and craft',
  },
  識: {
    char: '識', slug: 'shiki', familyId: 'shiki', familyLabel: '戠 sound family (shoku / shiki)',
    onyomi: 'しき', kunyomi: 'しる', romajiOn: 'shiki', meaning: 'know, recognize',
    radical: '言', radPos: 'left', spine: '戠', spineHint: 'sound core (shiki)', effect: 'sun', primaryWord: '知識',
    anchorYs: [0.24, 0.42, 0.60, 0.78],
    story: 'Spoken words (言) joined to the sound core (戠) makes 識 — naming and recognizing what the mind understands.',
    wrongVerb: 'knowing and speech',
  },
  組: {
    char: '組', slug: 'kumi', familyId: 'so', familyLabel: '且 sound family (so)',
    onyomi: 'そ', kunyomi: 'くむ', romajiOn: 'so', meaning: 'group, put together',
    radical: '糸', radPos: 'left', spine: '且', spineHint: 'stacked pieces', effect: 'heart', primaryWord: '組織',
    anchorYs: [0.26, 0.44, 0.62, 0.78],
    story: 'Silk thread (糸) tying stacked blocks (且) together makes 組 — binding separate people into a team or group.',
    wrongVerb: 'forming a group',
  },
};

export const FAMILY_MEMBERS = {
  ao: ['清', '晴', '情', '精', '静'],
  shiki: ['職', '識', '織'],
  so: ['組'],
};

// The heading describes the visible group. Only name a shared on-reading
// when every member and the part itself list it for these exact shapes.
export function sharedFamilyOn(entry, host) {
  const { familyChars, kanjiSpec } = entry;
  if (!entry.hasBlender3D || familyChars.length < 2) return '';
  const core = kanjiSpec.spine;
  const readings = ch => {
    const rec = host.getKanji?.(ch);
    if (rec?.c !== ch || !Array.isArray(rec.on)) return [];
    if (ch !== core && (!Array.isArray(rec.parts) || !rec.parts.includes(core) || FLAGSHIP_KANJI[ch]?.spine !== core)) return [];
    return rec.on.filter(r => typeof r === 'string').map(kataToHira);
  };
  const peers = familyChars.map(readings);
  return readings(core).filter(r => r && peers.every((row, i) =>
    row.includes(r) && FLAGSHIP_KANJI[familyChars[i]]?.onyomi?.split('・').includes(r))).join('・');
}

// A different written variant can have a different count. Match both the
// exact head character and the sequence the learner can actually trace.
export function familyStrokeCount(ch, host) {
  const rec = host.getKanji?.(ch);
  if (rec?.c !== ch || !Number.isInteger(rec.st) || rec.st < 1) return 0;
  return strokePaths(host.getStrokes?.(ch)).length === rec.st ? rec.st : 0;
}

// Every flagship carries short, natural, beginner-friendly sentences WITH ruby furigana on non-target kanji!
export const FLAGSHIP_WORDS = {
  清水: {
    word: '清水', reading: 'しみず', altReadings: ['きよみず', 'せいすい'],
    meaning: 'pure spring water', primaryKanji: '清', radical: '氵',
    parts: [{ char: '清', role: 'pure · clear' }, { char: '水', role: 'water' }],
    slotBefore: '', slotAfter: '水',
    artPlate: 'shimizu.jpg', depthPlate: 'shimizu-depth.png', normalPlate: 'shimizu-normal.png',
    effect: 'water', headline: 'Cold Spring Water Over Mossy Stone',
    story: 'Water (氵) meets clear blue (青) to build 清 (pure) — paired with 水 (water) it means 清水, crisp mountain spring water.',
    warmPassage: '山の清水はとてもつめたくて、おいしい。',
    warmRuby: '<ruby>山<rt>やま</rt></ruby>の{TARGET}はとてもつめたくて、おいしい。',
    warmEnglish: 'The mountain spring water is very cold and delicious.',
    coldPassage: '古いお寺の庭で、清水を飲んだ。',
    coldRuby: '<ruby>古<rt>ふる</rt></ruby>いお<ruby>寺<rt>てら</rt></ruby>の<ruby>庭<rt>にわ</rt></ruby>で、{TARGET}を<ruby>飲<rt>の</rt></ruby>んだ。',
    coldEnglish: 'I drank spring water in the old temple garden.',
    distractors: ['せいてん', 'かんじょう', 'せいしん'],
  },
  晴天: {
    word: '晴天', reading: 'せいてん', altReadings: [],
    meaning: 'clear blue sky', primaryKanji: '晴', radical: '日',
    parts: [{ char: '晴', role: 'sunny · clear' }, { char: '天', role: 'sky · heaven' }],
    slotBefore: '', slotAfter: '天',
    artPlate: 'seiten.jpg', depthPlate: 'seiten-depth.png', normalPlate: 'seiten-normal.png',
    effect: 'sun', headline: 'Clear Sunlight Breaking Through Cedars',
    story: 'Sun (日) breaks into clear blue (青) to build 晴 (sunny) — paired with 天 (sky) it means 晴天, a cloudless blue sky.',
    warmPassage: '雨のあと、きれいな晴天になった。',
    warmRuby: '<ruby>雨<rt>あめ</rt></ruby>のあと、きれいな{TARGET}になった。',
    warmEnglish: 'After the rain, the sky opened into clear blue weather.',
    coldPassage: '今日は晴天だから、外を歩こう。',
    coldRuby: '<ruby>今日<rt>きょう</rt></ruby>は{TARGET}だから、<ruby>外<rt>そと</rt></ruby>を<ruby>歩<rt>ある</rt></ruby>こう。',
    coldEnglish: 'It is a clear sunny day today, so let’s walk outside.',
    distractors: ['しみず', 'せいしん', 'しずか'],
  },
  感情: {
    word: '感情', reading: 'かんじょう', altReadings: [],
    meaning: 'emotion, feeling', primaryKanji: '情', radical: '忄',
    parts: [{ char: '感', role: 'sense · feel' }, { char: '情', role: 'heart · emotion' }],
    slotBefore: '感', slotAfter: '',
    artPlate: 'kanjou.jpg', depthPlate: 'kanjou-depth.png', normalPlate: 'kanjou-normal.png',
    effect: 'heart', headline: 'Watching Rain From a Quiet Bookshop',
    story: 'A standing heart (忄) glowing with vivid color (青) builds 情 (feeling) — joined with 感 (sense), 感情 is the genuine emotion stirring inside.',
    warmPassage: '音楽を聞くと、やさしい感情がわく。',
    warmRuby: '<ruby>音楽<rt>おんがく</rt></ruby>を<ruby>聞<rt>き</rt></ruby>くと、やさしい{TARGET}がわく。',
    warmEnglish: 'When I listen to music, a gentle emotion wells up.',
    coldPassage: '彼は自分の感情を言葉にした。',
    coldRuby: '<ruby>彼<rt>かれ</rt></ruby>は<ruby>自分<rt>じぶん</rt></ruby>の{TARGET}を<ruby>言葉<rt>ことば</rt></ruby>にした。',
    coldEnglish: 'He put his own feelings into words.',
    distractors: ['せいしん', 'せいてん', 'しみず'],
  },
  精神: {
    word: '精神', reading: 'せいしん', altReadings: [],
    meaning: 'spirit, mind, inner focus', primaryKanji: '精', radical: '米',
    parts: [{ char: '精', role: 'refined essence' }, { char: '神', role: 'spirit · vitality' }],
    slotBefore: '', slotAfter: '神',
    artPlate: 'seishin.jpg', depthPlate: 'seishin-depth.png', normalPlate: 'seishin-normal.png',
    effect: 'grain', headline: 'Polished Down to Pure Focus',
    story: 'Polished rice (米) meets pure blue (青) to build 精 (essence) — with 神 (spirit), 精神 is a clear, steady mind.',
    warmPassage: '毎日の練習で、強い精神を育てる。',
    warmRuby: '<ruby>毎日<rt>まいにち</rt></ruby>の<ruby>練習<rt>れんしゅう</rt></ruby>で、<ruby>強<rt>つよ</rt></ruby>い{TARGET}を<ruby>育<rt>そだ</rt></ruby>てる。',
    warmEnglish: 'Daily practice builds a strong, steady spirit.',
    coldPassage: '忙しいときも、精神をおちつける。',
    coldRuby: '<ruby>忙<rt>いそが</rt></ruby>しいときも、{TARGET}をおちつける。',
    coldEnglish: 'Even when busy, I keep my mind calm.',
    distractors: ['かんじょう', 'せいてん', 'しずか'],
  },
  静か: {
    word: '静か', reading: 'しずか', altReadings: [],
    meaning: 'quiet, peaceful', primaryKanji: '静', radical: '争',
    parts: [{ char: '静', role: 'still · calm' }, { char: 'か', role: 'descriptive ending' }],
    slotBefore: '', slotAfter: 'か',
    artPlate: 'shizuka.jpg', depthPlate: 'shizuka-depth.png', normalPlate: 'shizuka-normal.png',
    effect: 'still', headline: 'Letting Ripples Settle Into a Mirror',
    story: 'Pure 青 sits on the LEFT while pulling hands (争) sit on the RIGHT — when struggle lets go, the evening pond becomes 静か (quiet).',
    warmPassage: '夕方の池は、鏡のように静かだ。',
    warmRuby: '<ruby>夕方<rt>ゆうがた</rt></ruby>の<ruby>池<rt>いけ</rt></ruby>は、<ruby>鏡<rt>かがみ</rt></ruby>のように{TARGET}だ。',
    warmEnglish: 'The evening pond is as quiet as a mirror.',
    coldPassage: '夜、静かな部屋で本を読む。',
    coldRuby: '<ruby>夜<rt>よる</rt></ruby>、{TARGET}な<ruby>部屋<rt>へや</rt></ruby>で<ruby>本<rt>ほん</rt></ruby>を<ruby>読<rt>よ</rt></ruby>む。',
    coldEnglish: 'At night, I read a book in a quiet room.',
    distractors: ['しみず', 'せいてん', 'かんじょう'],
  },
  組織: {
    word: '組織', reading: 'そしき', altReadings: [],
    meaning: 'organization, structure', primaryKanji: '織', radical: '糸',
    parts: [{ char: '組', role: 'group · bind' }, { char: '織', role: 'weave together' }],
    slotBefore: '組', slotAfter: '',
    artPlate: 'soshiki-bridge.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'heart', headline: 'Threads Woven Into a Living Organization',
    story: 'Group (組) + Weave (織). Just as threads (糸) lace together on a loom, a strong 組織 connects people into one lasting structure.',
    warmPassage: '小さな組織でも、みんなの力が大切だ。',
    warmRuby: '<ruby>小<rt>ちい</rt></ruby>さな{TARGET}でも、みんなの<ruby>力<rt>ちから</rt></ruby>が<ruby>大切<rt>たいせつ</rt></ruby>だ。',
    warmEnglish: 'Even in a small organization, everyone’s strength matters.',
    coldPassage: '新しい組織をつくって、一緒に働く。',
    coldRuby: '<ruby>新<rt>あたら</rt></ruby>しい{TARGET}をつくって、<ruby>一緒<rt>いっしょ</rt></ruby>に<ruby>働<rt>はたら</rt></ruby>く。',
    coldEnglish: 'We build a new organization and work together.',
    distractors: ['しょくぎょう', 'ちしき', 'いしき'],
  },
  職業: {
    word: '職業', reading: 'しょくぎょう', altReadings: [],
    meaning: 'occupation, job', primaryKanji: '職', radical: '耳',
    parts: [{ char: '職', role: 'craft · post' }, { char: '業', role: 'work · deed' }],
    slotBefore: '', slotAfter: '業',
    artPlate: 'mimi-ear.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'water', headline: 'Listening Closely to One’s Craft',
    story: 'Ear (耳) + sound core (戠) builds 職 (craft/post) — paired with 業 (work), 職業 means your occupation or vocation.',
    warmPassage: 'どんな職業にも、大切な役目がある。',
    warmRuby: 'どんな{TARGET}にも、<ruby>大切<rt>たいせつ</rt></ruby>な<ruby>役目<rt>やくめ</rt></ruby>がある。',
    warmEnglish: 'Every occupation has an important role.',
    coldPassage: '将来の職業をゆっくり考える。',
    coldRuby: '<ruby>将来<rt>しょうらい</rt></ruby>の{TARGET}をゆっくり<ruby>考<rt>かんが</rt></ruby>える。',
    coldEnglish: 'I think carefully about my future occupation.',
    distractors: ['そしき', 'ちしき', 'いしき'],
  },
  知識: {
    word: '知識', reading: 'ちしき', altReadings: [],
    meaning: 'knowledge, understanding', primaryKanji: '識', radical: '言',
    parts: [{ char: '知', role: 'know' }, { char: '識', role: 'name · discern' }],
    slotBefore: '知', slotAfter: '',
    artPlate: 'gen-speech.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'sun', headline: 'Knowing What You Can Clearly Name',
    story: 'Know (知) + Speech-Discernment (識). Real 知識 comes when you know something well enough to name and use it.',
    warmPassage: '本を読むと、新しい知識がふえる。',
    warmRuby: '<ruby>本<rt>ほん</rt></ruby>を<ruby>読<rt>よ</rt></ruby>むと、<ruby>新<rt>あたら</rt></ruby>しい{TARGET}がふえる。',
    warmEnglish: 'Reading books grows new knowledge.',
    coldPassage: '旅の知識が役に立った。',
    coldRuby: '<ruby>旅<rt>たび</rt></ruby>の{TARGET}が<ruby>役<rt>やく</rt></ruby>に<ruby>立<rt>た</rt></ruby>った。',
    coldEnglish: 'Travel knowledge came in handy.',
    distractors: ['いしき', 'そしき', 'しょくぎょう'],
  },
  意識: {
    word: '意識', reading: 'いしき', altReadings: [],
    meaning: 'awareness, consciousness', primaryKanji: '識', radical: '言',
    parts: [{ char: '意', role: 'mind · intent' }, { char: '識', role: 'recognize' }],
    slotBefore: '意', slotAfter: '',
    artPlate: 'gen-speech.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'sun', headline: 'Noticing With a Clear Mind',
    story: 'Mind (意) + Recognize (識). Awareness (意識) begins the moment you turn quiet attention toward what is right in front of you.',
    warmPassage: '毎日すこし意識するだけで、見え方が変わる。',
    warmRuby: '<ruby>毎日<rt>まいにち</rt></ruby>すこし{TARGET}するだけで、<ruby>見<rt>み</rt></ruby>え<ruby>方<rt>かた</rt></ruby>が<ruby>変<rt>か</rt></ruby>わる。',
    warmEnglish: 'Just being a little aware each day changes how you see things.',
    coldPassage: '言葉を意識して聞くようにしている。',
    coldRuby: '<ruby>言葉<rt>ことば</rt></ruby>を{TARGET}して<ruby>聞<rt>き</rt></ruby>くようにしている。',
    coldEnglish: 'I try to listen attentively to words.',
    distractors: ['ちしき', 'そしき', 'しょくぎょう'],
  },
};

const DISTRACTOR_POOL = ['水', '日', '心', '木', '糸', '言', '耳', '火', '金', '手', '人', '口', '土', '米', '門', '雨'];

// The same written shape can index two different families. Recheck a host
// suggestion against its canonical number before lighting a connection.
function indexedFamily(host, char, record) {
  const indexed = Number.isInteger(record?.rad) && record.rad > 0 && record.radChar;
  if (!indexed) return [char];
  const family = new Set([char]);
  for (const item of host.findRadicalSiblings?.(record.radChar, char, 5) || []) {
    const other = item?.char && host.getKanji?.(item.char);
    if (other?.rad !== record.rad || other.radChar !== record.radChar) continue;
    family.add(item.char);
    if (family.size === 5) break;
  }
  return [...family];
}

/**
 * The readings a typed answer is judged against: those of the term the prompt SHOWS, and only ones attested for it.
 * A single kanji answers to its own on and kun readings. A word answers to its whole-word reading and to the
 * alternates its own record lists, never to the readings of one of its kanji. An empty list means the shown term
 * has no attested reading: it is then looked at, never judged, and nothing about it reaches the schedule.
 */
export function acceptedReadings(entry) {
  return [entry?.reading, ...(entry?.altReadings || [])].filter(Boolean);
}

/**
 * The card an answer is credited to: the term the prompt SHOWS, the same term whose readings judged the answer
 * (acceptedReadings). A flagship kanji whose prompt shows its word (清 shows 清水) is credited to that word's card,
 * exactly as when the word is entered directly; a single kanji shown as itself is credited to the kanji's card.
 * An entry's `kind` says how it was reached and keeps navigation and the family rail on the kanji; it does not name
 * the card. Returns { kind: 'word' | 'kanji', id }.
 */
export function cardIdentity(entry) {
  if (entry.sheetWord) return { kind: 'word', id: entry.sheetWord.id };
  return entry.kind === 'kanji' && entry.term === entry.primaryKanji
    ? { kind: 'kanji', id: entry.primaryKanji }
    : { kind: 'word', id: entry.term };
}

const LATIN_WORD = /[A-Za-z][A-Za-z'-]*/g;

// Whether a line prints, in Latin letters, something the answer check takes as typed: a word as it stands (on'yomi),
// a part of a hyphenated word (Yourou-gawa), a piece between apostrophes (Bussan's, I'll), or neighbouring words
// with their spaces, which the check drops from a typed answer (Mai Hime for まいひめ).
function printsTypedAnswer(line, answers) {
  const text = String(line || '').replace(/[‘’]/g, "'");
  const longest = Math.max(...answers.map((answer) => answer.length));
  const taken = (typed) => answers.includes(normalizeReadingAnswer(typed));
  const words = [...text.matchAll(LATIN_WORD)].map((found) => ({ text: found[0], from: found.index, to: found.index + found[0].length }));
  return words.some((word, at) => {
    if ([...word.text.split('-'), ...word.text.split(/['-]/)].some((piece) => piece && taken(piece))) return true;
    for (let last = at; last < words.length; last += 1) {
      if (last > at && /\S/.test(text.slice(words[last - 1].to, words[last].from))) return false;
      const typed = text.slice(word.from, words[last].to);
      if (taken(typed)) return true;
      // every further word makes the typed answer longer: past the longest reading nothing can match
      if (normalizeReadingAnswer(typed).length > longest) return false;
    }
    return false;
  });
}

/**
 * Whether an example sentence would print the answer of the recall step. `answers` are the accepted readings as the
 * answer check holds them (acceptedReadings, each through normalizeReadingAnswer), so the guard and the check read
 * one list in one way.
 * In kana: the sentence, read as a typed answer is read (katakana as hiragana; spaces and ・。、 dropped), holds an
 * accepted reading anywhere, also inside a longer word (こと inside あること): a chance match costs one sentence, a
 * printed answer costs the recall. In Latin letters: the sentence or its English line prints what the answer check
 * takes as typed (Bussan for ぶっさん). The English line is read word by word, never as one string: read as one typed
 * answer, "because" would hold あう.
 */
function printsRecallAnswer(example, answers) {
  if (!answers.length) return false;
  const ja = String(example?.ja || '');
  const en = String(example?.en || '');
  const holds = (typed) => answers.some((answer) => typed.includes(answer));
  return holds(normalizeReadingAnswer(ja)) || holds(normalizeReadingAnswer(en.replace(LATIN_WORD, ' ')))
    || printsTypedAnswer(ja, answers) || printsTypedAnswer(en, answers);
}

// In ordinary Parts, practise sorting full, intact characters. A shared
// written component is never promoted into a reading or a semantic claim.
export function indexComparison(entry, host) {
  if (entry?.tier !== 1) return null;
  const char = entry.primaryKanji;
  const base = host.getKanji?.(char);
  if (!Number.isInteger(base?.rad) || base.rad < 1 || !base.radChar) return null;
  const option = glyph => {
    const rec = glyph && glyph !== char && host.getKanji?.(glyph);
    if (!Number.isInteger(rec?.rad) || rec.rad < 1 || !rec.radChar) return null;
    return { char: glyph, number: rec.rad, radical: rec.radChar };
  };
  const peer = entry.familyChars.map(option).find(opt => opt?.number === base.rad && opt.radical === base.radChar);
  if (!peer) return null;
  const others = [];
  const used = new Set([base.rad]);
  for (const glyph of host.findIndexContrasts?.(char) || []) {
    const opt = option(glyph);
    if (!opt || used.has(opt.number) || opt.radical === base.radChar) continue;
    used.add(opt.number);
    others.push(opt);
    if (others.length === 2) break;
  }
  if (others.length < 2) return null;
  const choices = [...others];
  choices.splice((char.codePointAt(0) + (base.st || 0) + base.rad) % 3, 0, peer);
  return { char, radical: base.radChar, choices, answer: peer.char };
}

// The plain step never derives a challenge from a spelling-only example.
// Keep a real sentence separate from bare-word rehearsal and from its ruby.
export function plainReadingPrompt(entry, host) {
  const { term, reading } = entry;
  const answers = acceptedReadings(entry).map(normalizeReadingAnswer).filter(Boolean);
  const fallback = { text: term, proof: null };
  if (!reading || !answers.length || !term || !/\p{Script=Han}/u.test(term)) return fallback;
  const lines = host.readingLines?.(entry) || [];
  // Prefer a second sentence. Never re-use the one just read in this visit.
  for (const line of [...lines.slice(1), lines[0]]) {
    if (line?.proof && typeof line.text === 'string' && line.text !== entry.wordSpec?.warmPassage &&
        line.text.split(term).length === 2 && !printsRecallAnswer({ ja: line.text }, answers)) return line;
  }
  return fallback;
}

// Focus belongs to this visit. A single authored scene can serve two
// different characters, each occupying its own place in the word.
function wordSlot(term, char) {
  const at = term.indexOf(char);
  return {
    slotBefore: at < 0 ? '' : term.slice(0, at),
    slotAfter: at < 0 ? '' : term.slice(at + char.length),
  };
}

// Native sheet entry only. Reuse the character art, preserve the selected lexical answer.
export function resolveSheetWord(text, word, host, { inspect = false } = {}) {
  if (!word?.id || !word.term || text !== word.term) return null;
  const { term, reading, meaning } = word;
  const base = resolveLivingEntry(term, {
    ...host, getWord: () => word, findBeginnerWord: () => null,
    // A spelling-only example search cannot bind an explicit dictionary choice.
    ...(word.identity.kind !== 'core' ? { findExamples: () => [] } : {}),
  });
  if (!base) return null;
  const scene = base.hasScene && base.term === term && base.kind === 'word' &&
    word.identity.kind === 'core' && !!reading && kataToHira(base.reading) === kataToHira(reading);
  const slot = wordSlot(term, base.primaryKanji);
  const lexical = base.kind === 'word' && !base.hasScene && word.identity.kind === 'core' && reading;
  const passage = scene || lexical ? base.wordSpec : {
    warmRuby: '「{TARGET}」', warmPassage: term, warmEnglish: meaning,
    coldRuby: '「{TARGET}」', coldPassage: term, coldEnglish: '',
    distractors: reading ? host.findReadingDistractors?.(reading, 3, false) || [] : [],
  };
  const example = reading ? `${term}（${reading}）` : term;
  const story = meaning && term !== base.primaryKanji
    ? (host.tx || ((_ja, en) => en))(example, `${example} · ${meaning}`) : example;
  const entry = {
    ...base, kind: 'word', term, reading, altReadings: [], meaning, sheetWord: word,
    hasScene: scene, beginnerWord: null,
    kanjiSpec: { ...base.kanjiSpec, story,
      ...(term === base.primaryKanji ? { meaning: meaning || term } : {}) },
    wordSpec: { ...passage, ...slot, primaryKanji: base.primaryKanji, word: term, reading, meaning, altReadings: [] },
  };
  // The ordinary sheet can inspect the selected spelling directly. A sky
  // visit must first verify its own reading and restricted letter postings.
  return inspect ? wordLetters(entry, host) : entry;
}

// The Wall and the study deck have different coverage. Match the exact
// spelling (including supplementary characters) and keep the printed
// dictionary entry separate from the record that can authorize a question.
function knownCharacter(host, char) {
  const core = host.getKanji?.(char);
  if (core && (core.c == null || core.c === char)) return { char, core, record: core };
  if (!/^\p{Script=Han}$/u.test(char)) return null;
  const face = host.getKanjiDisplay?.(char);
  if (face?.c !== char) return null;
  const table = host.radicalIndex?.();
  const form = table?.complete && table.coverage?.matchedFacts ? table.forKanji?.(char) : null;
  const indexed = form?.char === char && (face.rad == null || face.rad === form.number);
  return { char, core: null, record: {
    on: face.on, kun: face.kun, m: face.m,
    rad: indexed ? form.number : null, radChar: indexed ? form.glyph : '',
  } };
}

// A second look at a word must not change its examples, voice, answer or card.
function plainCharacter(host, primaryChar, glyph) {
  const kRec = glyph?.record;
  const radChar = Number.isInteger(kRec?.rad) && kRec.rad > 0 ? (kRec.radChar || '') : '';
  const rad = { ...radicalMeta(radChar), char: radChar };
  const strokes = strokePaths(host.getStrokes?.(primaryChar));
  const familyChars = indexedFamily(host, primaryChar, kRec);

  const onArr = (Array.isArray(kRec?.on) ? kRec.on : (kRec?.on ? [kRec.on] : [])).map(kataToHira);
  const kunArr = (Array.isArray(kRec?.kun) ? kRec.kun : (kRec?.kun ? [kRec.kun] : [])).map((x) => String(x).replace(/\./g, ''));
  // The compact Wall tuple is already curated. Keep all its printed
  // readings so a common third reading remains available for inspection.
  const limit = glyph?.core ? 2 : undefined;
  const onStr = onArr.slice(0, limit).join('・') || '—';
  const kunStr = kunArr.slice(0, limit).join('・') || '—';
  const kMean = String((Array.isArray(kRec?.m) ? kRec.m[0] : kRec?.m) || '').split(';')[0].trim();

  const distractorRads = DISTRACTOR_POOL.filter((r) => r !== rad.char && RADICAL_INFO[r]?.name !== rad.name).slice(0, 4);
  return {
    radChar, rad, familyChars, onArr, kunArr, kMean,
    kanjiSpec: {
      char: primaryChar, slug: null, onyomi: onStr, kunyomi: kunStr,
      meaning: kMean, radical: rad.char, radPos: null,
      spine: '', spineHint: '', effect: 'still',
      strokes, distractorRads,
    },
  };
}

// 'letters' is visit-local. The two-direction postings in the sky are not
// proof of a reading and never supply a replacement for the host's record.
export function carrySkyWord(entry, source, host, selected = null) {
  const matches = entry?.kind === 'word' && entry.reading && source?.term === entry.term &&
    Array.isArray(source.letters) && typeof source.reading === 'string' &&
    kataToHira(source.reading).trim() === kataToHira(entry.reading);
  if (selected) {
    // An explicit alternate can disagree with the default spelling lookup.
    // Require the very same selection that supplied this lesson's answer.
    if (!matches || entry.sheetWord !== selected || selected.id !== entry.term ||
        selected.term !== entry.term || selected.reading !== entry.reading ||
        !selected.meaning || selected.meaning !== entry.meaning) return null;
    const known = new Set([...(source.otherReadings || []), ...(FLAGSHIP_WORDS[entry.term]?.altReadings || [])]
      .map(normalizeReadingAnswer).filter(Boolean));
    const cue = normalizeReadingAnswer(entry.reading);
    known.delete(cue);
    const distractors = (entry.wordSpec.distractors || []).filter(value => {
      const key = normalizeReadingAnswer(value);
      return key && key !== cue && !known.has(key);
    });
    entry = { ...entry, skyOtherReadings: [...known], wordSpec: { ...entry.wordSpec, distractors } };
  } else {
    if (!matches || entry.sheetWord) return entry;
    const record = host.getWord?.(entry.term);
    if (record?.word !== entry.term || kataToHira(record.reading || '').trim() !== entry.reading) return entry;
  }
  return wordLetters(entry, host, source);
}

function wordLetters(entry, host, source = null) {
  if (entry.tier !== 1) return entry;
  const chars = [...entry.term];
  const letters = [...new Set(chars.filter(ch => (!source || source.letters.includes(ch)) &&
    /^\p{Script=Han}$/u.test(ch) && knownCharacter(host, ch)))];
  const origin = source?.origin || entry.primaryKanji;
  if (chars.length < 2 || !letters.includes(origin)) return entry;
  // Enter with the same whole-word caption and slot data a return to this
  // letter would show. The initial glyph can already be the chosen one.
  return inspectLetter({
    ...entry, skyLetters: Object.freeze(letters),
    kanjiSpec: { ...entry.kanjiSpec, story: '' },
    wordSpec: { ...entry.wordSpec, radical: entry.radical.char },
  }, origin, host);
}

export function inspectLetter(entry, char, host) {
  if (entry?.tier !== 1 || entry.kind !== 'word' ||
      !entry.skyLetters?.includes(char) || char === entry.primaryKanji) return entry;
  const glyph = knownCharacter(host, char);
  const at = entry.term.indexOf(char);
  if (!glyph || at < 0 || [...char].length !== 1) return entry;
  const { radChar, rad, familyChars, kanjiSpec } = plainCharacter(host, char, glyph);
  return {
    ...entry, primaryKanji: char, radical: rad, familyChars,
    familyId: radChar ? 'rad:' + glyph.record.rad : null,
    kanjiSpec: { ...kanjiSpec, story: '' },
    wordSpec: { ...entry.wordSpec, primaryKanji: char, radical: radChar,
      ...wordSlot(entry.term, char) },
  };
}

export function resolveLivingEntry(text, host) {
  const clean = String(text || '').trim();
  if (!clean) return null;

  if (FLAGSHIP_WORDS[clean]) {
    const w = FLAGSHIP_WORDS[clean];
    const k = FLAGSHIP_KANJI[w.primaryKanji];
    return {
      tier: 2, kind: 'word', term: w.word, primaryKanji: k.char,
      reading: w.reading, altReadings: w.altReadings || [], meaning: w.meaning,
      wordSpec: w, kanjiSpec: k, familyId: k.familyId,
      familyChars: FAMILY_MEMBERS[k.familyId] || [k.char],
      radical: radicalMeta(k.radical), hasScene: true, hasBlender3D: true,
    };
  }

  if (FLAGSHIP_KANJI[clean]) {
    const k = FLAGSHIP_KANJI[clean];
    const scene = FLAGSHIP_WORDS[k.primaryWord] || null;
    const w = scene && scene.primaryKanji !== k.char
      ? { ...scene, ...wordSlot(scene.word, k.char), primaryKanji: k.char, radical: k.radical }
      : scene;
    return {
      tier: 2, kind: 'kanji', term: w ? w.word : k.char, primaryKanji: k.char,
      reading: w ? w.reading : kataToHira(k.kunyomi !== '—' ? k.kunyomi : k.onyomi.split('・')[0]),
      // The prompt shows the flagship WORD (清 shows 清水), so the answer is judged on that word's readings and
      // credited to that word's card (cardIdentity); the kanji's own readings and card answer only when the kanji
      // itself is what is shown.
      altReadings: w
        ? [...(w.altReadings || [])]
        : [...k.onyomi.split('・'), k.kunyomi].filter((x) => x && x !== '—'),
      meaning: w ? w.meaning : k.meaning,
      wordSpec: w, kanjiSpec: k, familyId: k.familyId,
      familyChars: FAMILY_MEMBERS[k.familyId] || [k.char],
      radical: radicalMeta(k.radical), hasScene: Boolean(w), hasBlender3D: true,
    };
  }

  // TIER 1 UNIVERSAL DYNAMIC RESOLUTION (ALL 2,136+ KANJI & 70,000 WORDS!)
  const chars = [...clean];
  let glyph;
  for (const ch of chars) {
    glyph = knownCharacter(host, ch);
    if (glyph) break;
  }
  // Single-character doors stay character visits even with neither table
  // cached. A chosen one-character word arrives through resolveSheetWord.
  const firstHan = chars.find(ch => /^\p{Script=Han}$/u.test(ch) && /^\p{Ideographic}$/u.test(ch));
  const isSingleKanji = chars.length === 1 && !!(glyph || firstHan);
  const primaryChar = glyph?.char || firstHan || chars[0];
  const kRec = glyph?.core;
  const wRec = !isSingleKanji ? host.getWord?.(clean) : null;
  const candidate = isSingleKanji ? host.findBeginnerWord?.(primaryChar) : null;
  const beginnerWord = candidate?.word?.includes(primaryChar) && candidate.reading && candidate.meaning ? candidate : null;
  const tx = host.tx || ((ja, en) => en);
  const { radChar, rad, familyChars, onArr, kunArr, kMean, kanjiSpec } = plainCharacter(host, primaryChar, glyph);

  // For single kanji, prefer pure hiragana reading!
  const rawKanjiRead = kataToHira(kRec?.kun?.[0] || kRec?.on?.[0] || '').replace(/\..*$/, '');
  // A word is read by its own record or not at all: with no attested whole-word reading nothing is borrowed from
  // its first kanji, the reading stays empty and the entry is never judged (acceptedReadings).
  const wordReading = isSingleKanji ? rawKanjiRead : kataToHira(wRec?.reading || '').trim();
  const wordAltReadings = !isSingleKanji && wordReading && Array.isArray(wRec?.altReadings)
    ? wRec.altReadings.map((x) => kataToHira(x).trim())
    : [];
  const wordMeaning = (isSingleKanji ? kMean : wRec?.meaning) || '';
  // The first kanji's on and kun readings answer a single-kanji prompt only; a word takes the alternates its own
  // record lists and nothing else.
  const altReadings = isSingleKanji && kRec
    ? [...onArr, ...kunArr, ...(kRec.kun || []).map((x) => String(x).replace(/\..*$/, ''))].filter(Boolean)
    : wordAltReadings.filter(Boolean);

  const lookupTerm = isSingleKanji ? (beginnerWord?.word || primaryChar) : clean;
  const examples = host.findExamples?.(lookupTerm, 2) || [];
  const warmEx = examples[0] || null;
  // Step 2 shows the reading anyway and takes the first sentence as it comes. Recall takes the first sentence that
  // does not print its answer: the second, a later one, else the first again; with none the generic prompt stands.
  const answers = [...new Set(acceptedReadings({ reading: wordReading, altReadings }).map(normalizeReadingAnswer))]
    .filter(Boolean);
  const coldEx = [...examples.slice(1), examples[0]].find((ex) => ex && !printsRecallAnswer(ex, answers)) || null;

  const slot = wordSlot(clean, primaryChar);

  const distractorReadings = wordReading
    ? host.findReadingDistractors?.(wordReading, 3, isSingleKanji) || ['かん', 'しん', 'せい']
    : [];

  // Clean beginner sentence fallback using a real everyday word when no short example exists!
  const exWord = beginnerWord ? `${beginnerWord.word}（${beginnerWord.reading}）` : '';
  const story = beginnerWord
    ? tx(`${exWord}の「${primaryChar}」。`, `${primaryChar} in ${exWord} · ${beginnerWord.meaning}`)
    : radChar
      ? tx(`辞書では「${primaryChar}」を部首「${radChar}」で引けます。`, `Look up ${primaryChar} under ${radChar} in a kanji dictionary.`)
      : tx(`「${primaryChar}」の形を見てみましょう。`, kanjiSpec.strokes.length
        ? `Trace the shape of ${primaryChar}.` : `Look closely at ${primaryChar}.`);
  const warmJa = warmEx?.ja || (beginnerWord
    ? `「${beginnerWord.word}」のなかに ${primaryChar} が入っている。`
    : `きょうは「${clean}」をゆっくりおぼえよう。`);
  const warmEn = warmEx?.en || (beginnerWord
    ? kMean
      ? `You see ${primaryChar} (${kMean}) inside the everyday word ${beginnerWord.word} (${beginnerWord.reading} · ${beginnerWord.meaning}).`
      : beginnerWord.meaning
    : wordReading && wordMeaning
      ? `${clean} (${wordReading}) means "${wordMeaning}".`
      : wordReading ? `${clean}（${wordReading}）` : `Look at ${clean} in plain ink.`);
  const coldJa = coldEx?.ja || (beginnerWord
    ? `「${beginnerWord.word}」は「${beginnerWord.meaning}」という意味です。`
    : wordReading
      ? `「${clean}」のよみかたをこたえてみよう。`
      : `「${clean}」をそのまま見てみよう。`);
  const coldEn = coldEx?.en || (beginnerWord
    ? `${beginnerWord.word} means "${beginnerWord.meaning}".`
    : wordReading
      ? `Read ${clean} directly from plain ink.`
      : `Look at ${clean} in plain ink.`);

  return {
    tier: 1, kind: isSingleKanji ? 'kanji' : 'word', term: clean, primaryKanji: primaryChar,
    reading: wordReading, altReadings,
    meaning: wordMeaning, beginnerWord,
    hasScene: false, hasBlender3D: false,
    radical: rad, familyId: radChar ? `rad:${glyph.record.rad}` : null, familyChars,
    kanjiSpec: { ...kanjiSpec, story },
    wordSpec: {
      word: clean, reading: wordReading, meaning: wordMeaning,
      primaryKanji: primaryChar, radical: rad.char, ...slot,
      warmPassage: warmJa, warmRuby: null, warmEnglish: warmEn,
      coldPassage: coldJa, coldRuby: null, coldEnglish: coldEn,
      distractors: distractorReadings,
    },
  };
}
