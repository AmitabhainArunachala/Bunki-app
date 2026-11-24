// BUNKI Living World — Unified 3-Tier Data & Dynamic Corpus Resolver
// Harmonizes Claude Fable 5.2's 15 canonical radical pigments with BOTH:
//   - Tier 2 Flagship Families: 青 (清・晴・情・精・静 -> 清水・晴天・感情・精神・静か)
//                               and 戠/組織 (織・職・識・組 -> 組織・職業・意識・知識)
//   - Tier 1 Universal Engine: dynamically synthesizes living Woodblock/Lacquer 3D craft,
//     recursive radical siblings, zero-spoiler build probes, and context/plain-print recall
//     for ANY of Bunki's 2,136+ kanji and 70,000 words straight from live runtime data!

export const CANONICAL_PIGMENTS = {
  糸: '#c0392b',
  言: '#c98a2b',
  耳: '#3f7fb5',
  氵: '#2f8a9e',
  水: '#2f8a9e',
  木: '#4f8a4b',
  火: '#d0602a',
  灬: '#d0602a',
  日: '#d4a019',
  月: '#8f9bb8',
  土: '#8a6a45',
  金: '#b8962e',
  人: '#b05a6a',
  亻: '#b05a6a',
  口: '#a8743c',
  心: '#b23a55',
  忄: '#b23a55',
  手: '#9a6b4f',
  扌: '#9a6b4f',
  女: '#b0506f',
  米: '#c8ae70',
  争: '#7c8b9e',
  門: '#7e6348',
  辶: '#467c74',
  艸: '#4d824b',
  艹: '#4d824b',
  竹: '#4c8256',
  石: '#727b86',
  雨: '#4c7ca4',
  山: '#567861',
  目: '#557b9c',
  田: '#8a7a42',
  青: '#21577a',
};

export const RADICAL_INFO = {
  氵: { char: '氵', name: 'Water', jp: 'さんずい', color: '#2f8a9e', soft: '#8ed3e0', rgb: [0.184, 0.541, 0.620], story: 'Three splashing drops on the left — flowing, washing, or crystal-clear.' },
  水: { char: '水', name: 'Water', jp: 'みず', color: '#2f8a9e', soft: '#8ed3e0', rgb: [0.184, 0.541, 0.620], story: 'Flowing water — streams, seas, and clarity.' },
  日: { char: '日', name: 'Sun', jp: 'ひへん', color: '#d4a019', soft: '#f5d87a', rgb: [0.831, 0.627, 0.098], story: 'A bright window framing the sun — daylight, weather, and time.' },
  忄: { char: '忄', name: 'Heart', jp: 'りっしんべん', color: '#b23a55', soft: '#e896a8', rgb: [0.698, 0.227, 0.333], story: 'The standing heart — human emotion, feeling, and inner state.' },
  心: { char: '心', name: 'Heart', jp: 'こころ', color: '#b23a55', soft: '#e896a8', rgb: [0.698, 0.227, 0.333], story: 'The beating heart — thoughts, feelings, and human warmth.' },
  米: { char: '米', name: 'Rice', jp: 'こめへん', color: '#c8ae70', soft: '#efe2be', rgb: [0.784, 0.682, 0.439], story: 'Polished white grains — finely sifted, nourished, or refined essence.' },
  争: { char: '争', name: 'Hold Still', jp: 'あらそう', color: '#7c8b9e', soft: '#b9c6d6', rgb: [0.486, 0.545, 0.620], story: 'Two tugging hands — placed beside clear 青, tension drops away into stillness.' },
  糸: { char: '糸', name: 'Thread', jp: 'いとへん', color: '#c0392b', soft: '#ef9a91', rgb: [0.753, 0.224, 0.169], story: 'Twisted crimson silk — fibers woven together until they outlast any single hand.' },
  言: { char: '言', name: 'Speech', jp: 'ごんべん', color: '#c98a2b', soft: '#f1cf92', rgb: [0.788, 0.541, 0.169], story: 'Spoken words in burnished amber — naming what is noticed so memory holds it.' },
  耳: { char: '耳', name: 'Ear', jp: 'みみへん', color: '#3f7fb5', soft: '#9cc8ec', rgb: [0.247, 0.498, 0.710], story: 'An attentive ear — listening closely to hear a craft, office, or subtle tone.' },
  木: { char: '木', name: 'Tree', jp: 'きへん', color: '#4f8a4b', soft: '#9fd09b', rgb: [0.310, 0.541, 0.294], story: 'Rooted timber and living wood — forests, craft, and structure.' },
  火: { char: '火', name: 'Fire', jp: 'ひへん', color: '#d0602a', soft: '#f3ad88', rgb: [0.816, 0.376, 0.165], story: 'Rising flame — heat, light, and transformation.' },
  人: { char: '人', name: 'Person', jp: 'にんべん', color: '#b05a6a', soft: '#e4a7b2', rgb: [0.690, 0.353, 0.416], story: 'A person standing upright — human action, company, and society.' },
  亻: { char: '亻', name: 'Person', jp: 'にんべん', color: '#b05a6a', soft: '#e4a7b2', rgb: [0.690, 0.353, 0.416], story: 'Standing person on the left — human roles, habits, and relationships.' },
  口: { char: '口', name: 'Mouth', jp: 'くちへん', color: '#a8743c', soft: '#dfc096', rgb: [0.659, 0.455, 0.235], story: 'An open mouth or opening — voice, taste, and doorways.' },
  手: { char: '手', name: 'Hand', jp: 'てへん', color: '#9a6b4f', soft: '#d6b49e', rgb: [0.604, 0.420, 0.310], story: 'A working hand — grasping, shaping, and everyday craft.' },
  扌: { char: '扌', name: 'Hand', jp: 'てへん', color: '#9a6b4f', soft: '#d6b49e', rgb: [0.604, 0.420, 0.310], story: 'The hand radical on the left — direct physical action and craft.' },
  女: { char: '女', name: 'Woman', jp: 'おんなへん', color: '#b0506f', soft: '#e6a3b9', rgb: [0.690, 0.314, 0.435], story: 'Grace and lineage — family, care, and beginnings.' },
  金: { char: '金', name: 'Metal', jp: 'かねへん', color: '#b8962e', soft: '#e6d084', rgb: [0.722, 0.588, 0.180], story: 'Forged metal and gold — tools, bells, coins, and blades.' },
  土: { char: '土', name: 'Earth', jp: 'つちへん', color: '#8a6a45', soft: '#c9b192', rgb: [0.541, 0.416, 0.271], story: 'Packed earth — ground, places, walls, and borders.' },
  月: { char: '月', name: 'Moon / Body', jp: 'つきへん', color: '#8f9bb8', soft: '#c7d0e4', rgb: [0.561, 0.608, 0.722], story: 'Moonlight and time — or the living body when standing for flesh.' },
  門: { char: '門', name: 'Gate', jp: 'もんがまえ', color: '#7e6348', soft: '#c7b098', rgb: [0.494, 0.388, 0.282], story: 'Twin wooden doors — opening, closing, asking, and framing space.' },
  艹: { char: '艹', name: 'Grass', jp: 'くさかんむり', color: '#4d824b', soft: '#a3cca1', rgb: [0.302, 0.510, 0.294], story: 'Twin sprouts overhead — plants, flowers, tea, and medicine.' },
  辶: { char: '辶', name: 'Road', jp: 'しんにょう', color: '#467c74', soft: '#99c9c2', rgb: [0.275, 0.486, 0.455], story: 'Footsteps along a road — movement, arrival, and journeys.' },
  竹: { char: '竹', name: 'Bamboo', jp: 'たけかんむり', color: '#4c8256', soft: '#9eccaa', rgb: [0.298, 0.510, 0.337], story: 'Twin bamboo leaves — brushes, flutes, baskets, and answers.' },
  石: { char: '石', name: 'Stone', jp: 'いしへん', color: '#727b86', soft: '#b6bec8', rgb: [0.447, 0.482, 0.525], story: 'Carved stone — weight, precision, and enduring rock.' },
  雨: { char: '雨', name: 'Rain', jp: 'あめかんむり', color: '#4c7ca4', soft: '#9fc4e0', rgb: [0.298, 0.486, 0.643], story: 'Rain clouds overhead — snow, fog, thunder, and open weather.' },
  山: { char: '山', name: 'Mountain', jp: 'やまへん', color: '#567861', soft: '#a2c2ac', rgb: [0.337, 0.471, 0.380], story: 'Three peaks — ridges, islands, and steep trails.' },
  目: { char: '目', name: 'Eye', jp: 'めへん', color: '#557b9c', soft: '#a4c4df', rgb: [0.333, 0.482, 0.612], story: 'An upright eye — watching, sleeping, and seeing clearly.' },
  田: { char: '田', name: 'Field', jp: 'たへん', color: '#8a7a42', soft: '#ccc093', rgb: [0.541, 0.478, 0.259], story: 'Divided rice paddies — boundaries, neighborhoods, and thought.' },
};

export function hexToRgbNorm(hex) {
  const clean = String(hex || '#21577a').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  if (Number.isNaN(n)) return [0.13, 0.34, 0.48];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function radicalMeta(radChar) {
  if (RADICAL_INFO[radChar]) return RADICAL_INFO[radChar];
  const color = CANONICAL_PIGMENTS[radChar] || '#2f6c8a';
  return {
    char: radChar || '部',
    name: radChar || 'Radical',
    jp: '',
    color,
    soft: '#b8d4e3',
    rgb: hexToRgbNorm(color),
    story: `This meaning part (${radChar}) keeps the exact same pigment wherever it appears across Japanese.`,
  };
}

// =========================================================================
// TIER 2 FLAGSHIP KANJI FAMILIES (Blender 5.1 3D Reliefs + Living Shin-Hanga Scenes!)
// =========================================================================
export const FLAGSHIP_KANJI = {
  // --- FAMILY 1: 青 (セイ / ショウ) ---
  清: {
    char: '清', slug: 'kiyoi', familyId: 'ao', familyLabel: '青 family (セイ)',
    onyomi: 'セイ・ショウ', kunyomi: 'きよ(い)', meaning: 'pure, clear',
    radical: '氵', radSide: 'left', spine: '青', effect: 'water', primaryWord: '清水',
    anchorYs: [0.24, 0.44, 0.68],
    story: 'Water (氵) meeting fresh blue-green clarity (青): water so clean you can count every pebble on the riverbed.',
    wrongVerb: 'pure water',
  },
  晴: {
    char: '晴', slug: 'hare', familyId: 'ao', familyLabel: '青 family (セイ)',
    onyomi: 'セイ', kunyomi: 'は(れる)', meaning: 'clear sky, sunny',
    radical: '日', radSide: 'left', spine: '青', effect: 'sun', primaryWord: '晴天',
    anchorYs: [0.28, 0.46, 0.64, 0.78],
    story: 'Sun (日) breaking open fresh blue (青): rain clouds sweep aside and crisp morning sunlight pours through.',
    wrongVerb: 'clear sunny sky',
  },
  情: {
    char: '情', slug: 'jou', familyId: 'ao', familyLabel: '青 family (セイ)',
    onyomi: 'ジョウ・セイ', kunyomi: 'なさ(け)', meaning: 'feeling, emotion',
    radical: '忄', radSide: 'left', spine: '青', effect: 'heart', primaryWord: '感情',
    anchorYs: [0.30, 0.50, 0.72],
    story: 'Standing heart (忄) glowing with living color (青): the genuine human pulse beneath polite surfaces — powering 感情 (emotion) and 情報 (information).',
    wrongVerb: 'human feeling',
  },
  精: {
    char: '精', slug: 'sei', familyId: 'ao', familyLabel: '青 family (セイ)',
    onyomi: 'セイ・ショウ', kunyomi: '—', meaning: 'refined essence, spirit',
    radical: '米', radSide: 'left', spine: '青', effect: 'grain', primaryWord: '精神',
    anchorYs: [0.26, 0.44, 0.62, 0.78],
    story: 'Rice (米) milled down to luminous white clarity (青): every outer husk stripped away until only pure focus and precision remain.',
    wrongVerb: 'refined essence',
  },
  静: {
    char: '静', slug: 'shizu', familyId: 'ao', familyLabel: '青 family (セイ)',
    onyomi: 'セイ・ジョウ', kunyomi: 'しず(か)', meaning: 'quiet, still',
    radical: '争', radSide: 'right', spine: '青', effect: 'still', primaryWord: '静か',
    anchorYs: [0.25, 0.45, 0.65, 0.80],
    story: 'Clear blue (青) stands on the left while two pulling hands (争) sit on the right — struggle gently released until every ripple flattens into a mirror.',
    wrongVerb: 'stillness and quiet',
  },

  // --- FAMILY 2: 戠 / 組織 (ショク / シキ) ---
  織: {
    char: '織', slug: 'ori', familyId: 'shiki', familyLabel: '戠 family (ショク・シキ)',
    onyomi: 'ショク・シキ', kunyomi: 'お(る)', meaning: 'weave',
    radical: '糸', radSide: 'left', spine: '戠', effect: 'heart', primaryWord: '組織',
    anchorYs: [0.26, 0.42, 0.58, 0.76],
    story: 'Crimson thread (糸) woven tightly through the shared sound spine (戠) — turning separate strands into fabric and enduring organizations.',
    wrongVerb: 'weaving fabric',
  },
  職: {
    char: '職', slug: 'shoku', familyId: 'shiki', familyLabel: '戠 family (ショク・シキ)',
    onyomi: 'ショク', kunyomi: '—', meaning: 'vocation, craft, post',
    radical: '耳', radSide: 'left', spine: '戠', effect: 'water', primaryWord: '職業',
    anchorYs: [0.24, 0.42, 0.60, 0.78],
    story: 'An attentive ear (耳) set beside the exact same sound spine (戠) — hearing the subtle grain of one’s craft and office.',
    wrongVerb: 'vocation and craft',
  },
  識: {
    char: '識', slug: 'shiki', familyId: 'shiki', familyLabel: '戠 family (ショク・シキ)',
    onyomi: 'シキ', kunyomi: 'し(る)', meaning: 'discern, know',
    radical: '言', radSide: 'left', spine: '戠', effect: 'sun', primaryWord: '知識',
    anchorYs: [0.24, 0.42, 0.60, 0.78],
    story: 'Spoken words (言) joined to the shared spine (戠) — naming and distinguishing what the mind understands.',
    wrongVerb: 'discernment and speech',
  },
  組: {
    char: '組', slug: 'kumi', familyId: 'shiki', familyLabel: '戠 family (ショク・シキ)',
    onyomi: 'ソ', kunyomi: 'く(む)', meaning: 'braid, assemble, group',
    radical: '糸', radSide: 'left', spine: '且', effect: 'heart', primaryWord: '組織',
    anchorYs: [0.26, 0.44, 0.62, 0.78],
    story: 'The same crimson thread (糸) lashed across stacked blocks (且) — binding separate parts into a living team or group.',
    wrongVerb: 'assembling a group',
  },
};

export const FAMILY_MEMBERS = {
  ao: ['清', '晴', '情', '精', '静'],
  shiki: ['職', '識', '織', '組'],
};

export const FLAGSHIP_WORDS = {
  清水: {
    word: '清水', reading: 'しみず', altReadings: ['きよみず', 'せいすい'], romajiHint: 'shimizu',
    meaning: 'pure spring water', primaryKanji: '清', radical: '氵',
    parts: [{ char: '清', role: 'pure · clear' }, { char: '水', role: 'water' }],
    slotBefore: '', slotAfter: '水',
    artPlate: 'shimizu.jpg', depthPlate: 'shimizu-depth.png', normalPlate: 'shimizu-normal.png',
    effect: 'water', headline: 'Cold Spring Water Over Kyoto Stone',
    story: 'Water (氵) washes into fresh clarity (青) to form 清 — paired with 水 it becomes 清水, mountain water scooped straight from a mossy stone basin.',
    beats: [
      { label: '1 · Water', caption: 'Three drops of cold spring water (氵) ripple over dark stone.' },
      { label: '2 · Clear Blue', caption: 'Water locks onto 青 (セイ) — crystal clarity: 清.' },
      { label: '3 · Living Word', caption: '清水 (しみず): pure spring water — the same 清 behind 清潔 (cleanliness).' },
    ],
    warmPassage: '夏の朝、山のふもとで汲んだ清水を口に含むと、眠っていた身体が一気に目を覚ます。余計なものが何一つ混じっていない味だった。',
    warmEnglish: 'On a summer morning, taking a sip of spring water drawn at the foot of the mountain wakes your whole body at once.',
    coldPassage: '古い茶屋の庭先では、今も細い竹筒から清水が絶え間なく流れ落ちている。旅人たちはそこで手を洗い、次の坂道へ向かっていった。',
    distractors: ['せいてん', 'かんじょう', 'せいしん'],
  },
  晴天: {
    word: '晴天', reading: 'せいてん', altReadings: [], romajiHint: 'seiten',
    meaning: 'clear blue sky', primaryKanji: '晴', radical: '日',
    parts: [{ char: '晴', role: 'clear up · sunny' }, { char: '天', role: 'heavens · sky' }],
    slotBefore: '', slotAfter: '天',
    artPlate: 'seiten.jpg', depthPlate: 'seiten-depth.png', normalPlate: 'seiten-normal.png',
    effect: 'sun', headline: 'Sunlit Clear Sky Over Cedar & Hinoki',
    story: 'The sun (日) breaks open fresh blue (青) to make 晴 — crisp daylight pouring between tall cedars after rain.',
    beats: [
      { label: '1 · Sun', caption: 'Warm morning sunlight (日) cuts cleanly between towering cedar trunks.' },
      { label: '2 · Clear Blue', caption: 'Sun meets 青 (セイ) — clouds scatter and bright sky opens into 晴.' },
      { label: '3 · Living Word', caption: '晴天 (せいてん): clear blue sky — crisp daylight across timber and path.' },
    ],
    warmPassage: '昨夜までの激しい雨が嘘のように止み、朝のホームに出ると見事な晴天が広がっていた。濡れた線路が朝日を跳ね返し、遠くの山までくっきり見えた。',
    warmEnglish: 'Last night’s heavy rain stopped cleanly, and stepping onto the morning platform revealed a wide clear blue sky.',
    coldPassage: '連休の初日が晴天に恵まれたおかげで、早朝の特急列車は家族連れで満席になった。誰もが少しだけ足取りを軽くしていた。',
    distractors: ['しみず', 'せいしん', 'しずか'],
  },
  感情: {
    word: '感情', reading: 'かんじょう', altReadings: [], romajiHint: 'kanjou',
    meaning: 'emotion, feeling', primaryKanji: '情', radical: '忄',
    parts: [{ char: '感', role: 'sense · be moved' }, { char: '情', role: 'living heart-color' }],
    slotBefore: '感', slotAfter: '',
    artPlate: 'kanjou.jpg', depthPlate: 'kanjou-depth.png', normalPlate: 'kanjou-normal.png',
    effect: 'heart', headline: 'Steaming Cup by a Rainy Tokyo Crossing',
    story: 'A standing heart (忄) glowing with vivid color (青) creates 情 — what you genuinely feel watching the rainy city cross outside a warm café window.',
    beats: [
      { label: '1 · Heart', caption: 'The standing heart radical (忄) warms quietly inside the rainy-day café.' },
      { label: '2 · Living Color', caption: 'Heart locks onto 青 (ジョウ / セイ) — human feeling made vivid: 情.' },
      { label: '3 · Living Word', caption: '感情 (かんじょう): emotion — the quiet warmth separating you from the rain outside.' },
    ],
    warmPassage: '言葉では冷静に話していても、湯気の向こうでわずかに揺れる目元に本当の感情がにじむ。親しい間柄ほど、沈黙のほうが多くを語るものだ。',
    warmEnglish: 'Even when speaking calmly, true emotion surfaces in a slight flicker of the eyes across the rising tea steam.',
    coldPassage: '長い会議が終わったあと、彼は初めて抑えていた感情を静かに言葉にした。正直に伝えたほうが場の空気はかえって和らいだ。',
    distractors: ['せいしん', 'せいてん', 'しみず'],
  },
  精神: {
    word: '精神', reading: 'せいしん', altReadings: [], romajiHint: 'seishin',
    meaning: 'spirit, mind, inner focus', primaryKanji: '精', radical: '米',
    parts: [{ char: '精', role: 'polished essence' }, { char: '神', role: 'spirit · vitality' }],
    slotBefore: '', slotAfter: '神',
    artPlate: 'seishin.jpg', depthPlate: 'seishin-depth.png', normalPlate: 'seishin-normal.png',
    effect: 'grain', headline: 'Shaved Down to Pure Focus & Craft',
    story: 'Milling rice (米) until every outer husk drops away leaves pure clarity (青): 精 — like a craftsman planing hinoki down to a spotless translucent ribbon.',
    beats: [
      { label: '1 · Refine', caption: 'Like polishing rice (米) or planing hinoki, every extra layer falls cleanly away.' },
      { label: '2 · Pure Essence', caption: 'Refined craft meets 青 (セイ) — distilled focus with zero waste: 精.' },
      { label: '3 · Living Word', caption: '精神 (せいしん): spirit and mind — the same 精 behind 精密 (precision craft).' },
    ],
    warmPassage: '毎日の稽古で無駄な力を少しずつ削ぎ落としていくと、やがて澄み切った精神だけが残る。技術は心の静けさに支えられて磨かれる。',
    warmEnglish: 'As daily practice strips away wasted effort bit by bit, only a clear, focused spirit remains.',
    coldPassage: '締め切り直前の慌ただしい職場でも、彼女だけは精神を乱さずに手順を確認していた。その落ち着きが周囲の緊張をほぐしていく。',
    distractors: ['かんじょう', 'せいてん', 'しずか'],
  },
  静か: {
    word: '静か', reading: 'しずか', altReadings: ['せい'], romajiHint: 'shizuka',
    meaning: 'quiet, still, peaceful', primaryKanji: '静', radical: '争',
    parts: [{ char: '静', role: 'stillness · calm' }, { char: 'か', role: 'descriptive state' }],
    slotBefore: '', slotAfter: 'か',
    artPlate: 'shizuka.jpg', depthPlate: 'shizuka-depth.png', normalPlate: 'shizuka-normal.png',
    effect: 'still', headline: 'Letting Tension Settle Into a Mirror',
    story: 'Notice the twist: pure 青 stands on the LEFT while pulling hands (争) sit on the RIGHT! When conflict lets go, the pond turns 静か.',
    beats: [
      { label: '1 · Clear Blue', caption: 'Pure indigo blue (青, セイ) anchors the left side of the character.' },
      { label: '2 · Tension Released', caption: 'On the right, pulling hands (争) let go — ripples flatten into 静.' },
      { label: '3 · Living Word', caption: '静か (しずか): deep quiet — hold your cursor still to watch the pond turn to glass.' },
    ],
    warmPassage: '夕暮れの境内から人の足音が遠ざかると、池の水面は鏡のように静かになった。風が止んだ一瞬、遠くの電車の響きさえ柔らかく聞こえる。',
    warmEnglish: 'As footsteps fade from the temple grounds at dusk, the pond settles as still as a mirror.',
    coldPassage: '夜更けに一番静かな車両を選んで座ると、一日分の出来事がようやく頭の中で整っていく。本を一ページめくる音だけが心地よく響いた。',
    distractors: ['しみず', 'せいてん', 'かんじょう'],
  },
  組織: {
    word: '組織', reading: 'そしき', altReadings: [], romajiHint: 'soshiki',
    meaning: 'organization, structure', primaryKanji: '織', radical: '糸',
    parts: [{ char: '組', role: 'braid · bind together' }, { char: '織', role: 'weave into fabric' }],
    slotBefore: '組', slotAfter: '',
    artPlate: 'soshiki-bridge.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'heart', headline: 'From Loom Silk to Living Organization',
    story: 'Braid (組) + Weave (織). Crimson threads leave the wooden loom and lace people together across a modern city — whether a sworn circle or Sony and Panasonic, a real 組織 outlasts every individual inside it.',
    beats: [
      { label: '1 · Thread', caption: 'Crimson silk threads (糸) gather separate people into a single weave.' },
      { label: '2 · Sound Spine', caption: 'Thread locks onto 戠 (ショク・シキ) — creating 織 (weave).' },
      { label: '3 · Living Word', caption: '組織 (そしき): organization — braided (組) and woven (織) to endure.' },
    ],
    warmPassage: '長い年月を経た組織は、個人の記憶を超えた場所にやり方を織り込んでいる。人が入れ替わっても、見えない一本の糸がその骨格を支え続ける。',
    warmEnglish: 'An enduring organization weaves its ways beyond any single person’s memory; even as people come and go, an unseen thread holds it together.',
    coldPassage: '新しい事業を立ち上げるたびに、彼女はまず組織の風通しを確かめた。人と人を結ぶ仕組みが弱ければ計画は長く続かないからだ。',
    distractors: ['しょくぎょう', 'ちしき', 'いしき'],
  },
  職業: {
    word: '職業', reading: 'しょくぎょう', altReadings: [], romajiHint: 'shokugyou',
    meaning: 'occupation, vocation', primaryKanji: '職', radical: '耳',
    parts: [{ char: '職', role: 'post · attentive craft' }, { char: '業', role: 'deed · livelihood' }],
    slotBefore: '', slotAfter: '業',
    artPlate: 'mimi-ear.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'water', headline: 'Listening Closely to One’s Craft',
    story: 'Attentive Ear (耳) on the shared 戠 sound spine. Before a job is a title on paper, a 職業 is the craft you lean in to hear deeply enough to carry.',
    beats: [
      { label: '1 · Ear', caption: 'An attentive ear (耳) leans in to hear the subtle tone of the craft.' },
      { label: '2 · Sound Spine', caption: 'Ear meets 戠 (ショク) — forming 職 (vocation, office).' },
      { label: '3 · Living Word', caption: '職業 (しょくぎょう): vocation and occupation.' },
    ],
    warmPassage: 'どんな職業にも、外からは見えない静かな誇りがある。長年の経験で磨かれた耳は、わずかな音の違いから仕事の要を聞き分ける。',
    warmEnglish: 'Every vocation holds a quiet pride unseen from outside; a honed ear hears the heart of the work in the smallest shift of tone.',
    coldPassage: '都市では出身も職業も伏せたまま日々が成り立つ。それでも誰かが丁寧に作り続ける姿を見ると自然と背筋が伸びる。',
    distractors: ['そしき', 'ちしき', 'いしき'],
  },
  知識: {
    word: '知識', reading: 'ちしき', altReadings: [], romajiHint: 'chishiki',
    meaning: 'knowledge, understanding', primaryKanji: '識', radical: '言',
    parts: [{ char: '知', role: 'know directly' }, { char: '識', role: 'discern · name' }],
    slotBefore: '知', slotAfter: '',
    artPlate: 'gen-speech.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'sun', headline: 'Knowing Combined With Discernment',
    story: 'Know (知) + Speech-Discernment (識). Real 知識 isn’t trivia stacked in a drawer — it is knowing something well enough to name its grain in real life.',
    beats: [
      { label: '1 · Speech', caption: 'Burnished golden speech (言) gives a clear name to what the mind notices.' },
      { label: '2 · Sound Spine', caption: 'Speech meets 戠 (シキ) — forming 識 (discern, recognize).' },
      { label: '3 · Living Word', caption: '知識 (ちしき): living knowledge.' },
    ],
    warmPassage: '断片的な知識をただ集めるのではなく、一つの言葉が別の言葉とどう響き合うかをたどると、記憶は驚くほど自然に定着していく。',
    warmEnglish: 'Rather than hoarding isolated scraps of knowledge, tracing how words resonate makes memory settle naturally.',
    coldPassage: '本の中で出会った知識が、ある日ふと現実の会話と重なった瞬間、文字はただの記号ではなく生きた風景になる。',
    distractors: ['いしき', 'そしき', 'しょくぎょう'],
  },
  意識: {
    word: '意識', reading: 'いしき', altReadings: [], romajiHint: 'ishiki',
    meaning: 'consciousness, awareness', primaryKanji: '識', radical: '言',
    parts: [{ char: '意', role: 'inner intent · mind' }, { char: '識', role: 'discern · name' }],
    slotBefore: '意', slotAfter: '',
    artPlate: 'gen-speech.jpg', depthPlate: 'soshiki-bridge-depth.png', normalPlate: 'soshiki-bridge-normal.png',
    effect: 'sun', headline: 'The Mind Naming What It Notices',
    story: 'Intent (意) + Golden Speech-Discernment (識). Awareness (意識) sparks the second a vague sensation becomes clear enough to name.',
    beats: [
      { label: '1 · Speech', caption: 'Golden speech (言) brings a quiet inner feeling into focus.' },
      { label: '2 · Sound Spine', caption: 'Speech locks onto 戠 (シキ) — forming 識.' },
      { label: '3 · Living Word', caption: '意識 (いしき): conscious awareness.' },
    ],
    warmPassage: '毎日通る駅の階段でも、少し意識を向けるだけで光の角度や足音の響きが変わって見える。気づきは常に静かな観察から始まる。',
    warmEnglish: 'Even on station stairs you walk every day, turning your awareness toward them transforms the angle of light.',
    coldPassage: '言葉の細かい違いを意識するようになってから、文章を読む速度よりも一文の奥行きを楽しむ時間が長くなった。',
    distractors: ['ちしき', 'そしき', 'しょくぎょう'],
  },
};

// Map Kangxi standalone radical forms to their visible variant where appropriate
const RAD_VARIANT_HINTS = {
  水: '氵', 心: '忄', 手: '扌', 人: '亻', 艸: '艹', 辵: '辶',
};

const DISTRACTOR_POOL = ['氵', '日', '忄', '木', '糸', '言', '耳', '火', '金', '手', '人', '口', '土', '米', '門'];

function pickBestRadical(ch, kRec) {
  const parts = Array.isArray(kRec?.parts) ? kRec.parts : [];
  const rad = kRec?.radChar || (typeof kRec?.rad === 'string' ? kRec.rad : '');
  // Official canonical radical (Kangxi D.radInfo[rec.rad].c) ALWAYS takes priority over secondary shape pieces!
  if (rad) {
    if (RAD_VARIANT_HINTS[rad] && parts.includes(RAD_VARIANT_HINTS[rad])) return RAD_VARIANT_HINTS[rad];
    if (RADICAL_INFO[rad]) return rad;
    if (RAD_VARIANT_HINTS[rad]) return RAD_VARIANT_HINTS[rad];
  }
  for (const p of parts) {
    if (RADICAL_INFO[p]) return p;
  }
  return rad || parts[0] || '日';
}

// =========================================================================
// DYNAMIC UNIVERSAL RESOLVER (TIER 1: ANY OF 2,136+ KANJI & 70,000 WORDS!)
// =========================================================================
export function resolveLivingEntry(text, host) {
  const clean = String(text || '').trim();
  if (!clean) return null;

  // 1) Check Tier-2 Flagship Word first
  if (FLAGSHIP_WORDS[clean]) {
    const w = FLAGSHIP_WORDS[clean];
    const k = FLAGSHIP_KANJI[w.primaryKanji];
    return {
      tier: 2,
      kind: 'word',
      term: w.word,
      primaryKanji: k.char,
      reading: w.reading,
      altReadings: w.altReadings || [],
      meaning: w.meaning,
      wordSpec: w,
      kanjiSpec: k,
      familyId: k.familyId,
      familyChars: FAMILY_MEMBERS[k.familyId] || [k.char],
      radical: radicalMeta(k.radical),
      hasScene: true,
      hasBlender3D: true,
    };
  }

  // 2) Check Tier-2 Flagship Kanji
  if (FLAGSHIP_KANJI[clean]) {
    const k = FLAGSHIP_KANJI[clean];
    const w = FLAGSHIP_WORDS[k.primaryWord] || null;
    return {
      tier: 2,
      kind: 'kanji',
      term: w ? w.word : k.char,
      primaryKanji: k.char,
      reading: w ? w.reading : (k.kunyomi !== '—' ? k.kunyomi.replace(/[()]/g, '') : k.onyomi.split('・')[0]),
      altReadings: w?.altReadings || [],
      meaning: w ? w.meaning : k.meaning,
      wordSpec: w,
      kanjiSpec: k,
      familyId: k.familyId,
      familyChars: FAMILY_MEMBERS[k.familyId] || [k.char],
      radical: radicalMeta(k.radical),
      hasScene: Boolean(w),
      hasBlender3D: true,
    };
  }

  // 3) Tier-1 UNIVERSAL Dynamic Resolution from Bunki's live D.kanji, D.strokes, D.dict, & findExamples!
  const chars = [...clean];
  const kanjiChars = chars.filter((c) => host.getKanji?.(c));
  const isSingleKanji = chars.length === 1 && kanjiChars.length === 1;
  const primaryChar = kanjiChars[0] || chars[0];
  const kRec = host.getKanji?.(primaryChar) || null;
  const wRec = !isSingleKanji ? host.getWord?.(clean) : null;

  const radChar = pickBestRadical(primaryChar, kRec);
  const rad = radicalMeta(radChar);
  const strokes = host.getStrokes?.(primaryChar) || [];

  // Pull real sibling kanji sharing the exact same radical from Bunki's live 2,136-kanji database!
  const siblings = host.findRadicalSiblings?.(radChar, primaryChar, 5) || [];
  const familyChars = [primaryChar, ...siblings.map((s) => s.char)].slice(0, 5);

  const onStr = Array.isArray(kRec?.on) ? kRec.on.join('・') : (kRec?.on || '—');
  const kunStr = Array.isArray(kRec?.kun) ? kRec.kun.join('・') : (kRec?.kun || '—');
  const kMean = kRec?.m || '';

  const wordReading = wRec?.reading || (isSingleKanji ? (kRec?.kun?.[0] || kRec?.on?.[0] || '').replace(/\..*$/, '') : '');
  const wordMeaning = wRec?.meaning || kMean || clean;

  // Build smart zero-spoiler distractor radicals (different from the true radical)
  const distractorRads = DISTRACTOR_POOL.filter((r) => r !== rad.char && RADICAL_INFO[r]?.name !== rad.name).slice(0, 4);

  // Pull authentic Japanese example sentences from Bunki's live corpus
  const examples = host.findExamples?.(isSingleKanji ? (wRec?.word || primaryChar) : clean, 2) || [];
  const warmEx = examples[0] || null;
  const coldEx = examples[1] || examples[0] || null;

  const partList = (kRec?.parts || []).filter((p) => p && p !== primaryChar).slice(0, 3);
  const otherPart = partList.find((p) => p !== rad.char) || '形';

  const slotIdx = clean.indexOf(primaryChar);
  const slotBefore = slotIdx > 0 ? clean.slice(0, slotIdx) : '';
  const slotAfter = slotIdx >= 0 ? clean.slice(slotIdx + 1) : '';

  const distractorReadings = host.findReadingDistractors?.(wordReading, 3) || ['かんじょう', 'せいしん', 'せいてん'];

  return {
    tier: 1,
    kind: isSingleKanji ? 'kanji' : 'word',
    term: clean,
    primaryKanji: primaryChar,
    reading: wordReading,
    altReadings: [
      ...(kRec?.on || []),
      ...(kRec?.kun || []).map((x) => String(x).replace(/\..*$/, '')),
    ].filter(Boolean),
    meaning: wordMeaning,
    hasScene: false,
    hasBlender3D: false,
    radical: rad,
    familyId: `rad:${rad.char}`,
    familyChars,
    kanjiSpec: {
      char: primaryChar,
      slug: null,
      onyomi: onStr,
      kunyomi: kunStr,
      meaning: kMean || wordMeaning,
      radical: rad.char,
      radSide: 'left',
      spine: otherPart,
      effect: 'still',
      story: `${rad.name} (${rad.char}) carries the meaning seed inside ${primaryChar} (${kMean || wordMeaning}). Notice how ${rad.char} keeps this exact pigment everywhere across Bunki.`,
      strokes,
      distractorRads,
    },
    wordSpec: {
      word: clean,
      reading: wordReading,
      meaning: wordMeaning,
      primaryKanji: primaryChar,
      radical: rad.char,
      slotBefore,
      slotAfter,
      warmPassage: warmEx?.ja || `${clean}という言葉に出会ったら、まずは部品の「${rad.char}」と響きを静かに結びつけてみよう。`,
      warmEnglish: warmEx?.en || `Notice how ${rad.char} (${rad.name}) anchors the meaning inside ${clean} (${wordMeaning}).`,
      coldPassage: coldEx?.ja || `文章の中で${clean}を見かけたとき、色の手がかりがなくても自然に読みが浮かぶか確かめてみよう。`,
      distractors: distractorReadings,
      romajiHint: '',
    },
  };
}
