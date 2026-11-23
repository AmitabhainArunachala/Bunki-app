// BUNKI · 青 (AO) — The Clear-Blue Continuum Data
// 100% harmonized with Bunki's canonical 15-radical pigment table (from lens/lens.mjs).
// Zero builder jargon. Vivid, grounded modern-Japan mnemonics + authentic 2-sentence reading passages.

// Exact canonical radical pigments shared across the entire Bunki app
export const CANONICAL_PIGMENTS = {
  糸: '#c0392b',
  言: '#c98a2b',
  耳: '#3f7fb5',
  氵: '#2f8a9e',
  木: '#4f8a4b',
  火: '#d0602a',
  日: '#d4a019',
  月: '#8f9bb8',
  土: '#8a6a45',
  金: '#b8962e',
  人: '#b05a6a',
  口: '#a8743c',
  心: '#b23a55',
  忄: '#b23a55',
  手: '#9a6b4f',
  女: '#b0506f',
  米: '#c8ae70',
  争: '#7c8b9e',
  青: '#21577a',
};

export const RADICALS = {
  氵: {
    char: '氵',
    name: 'Water',
    jpName: 'さんずい',
    color: CANONICAL_PIGMENTS['氵'],
    soft: '#8ed3e0',
    rgb: [0.184, 0.541, 0.620],
    material: 'Clear spring water',
    story: 'Three splashing drops on the left. Wherever 氵 appears in Japanese, something is flowing, washing, or crystal-clear.',
    universeExamples: [
      { char: '海', reading: 'うみ', meaning: 'sea' },
      { char: '洗', reading: 'あらう', meaning: 'wash' },
      { char: '涙', reading: 'なみだ', meaning: 'tears' },
      { char: '深', reading: 'ふかい', meaning: 'deep' },
    ],
  },
  日: {
    char: '日',
    name: 'Sun',
    jpName: 'ひへん',
    color: CANONICAL_PIGMENTS['日'],
    soft: '#f5d87a',
    rgb: [0.831, 0.627, 0.098],
    material: 'Warm sun-gold leaf',
    story: 'A bright window framing the sun. On the left of a kanji, 日 brings daylight, weather, and passing time.',
    universeExamples: [
      { char: '明', reading: 'あかるい', meaning: 'bright' },
      { char: '時', reading: 'とき', meaning: 'time' },
      { char: '暖', reading: 'あたたかい', meaning: 'warm' },
      { char: '映', reading: 'うつる', meaning: 'reflect / film' },
    ],
  },
  忄: {
    char: '忄',
    name: 'Heart',
    jpName: 'りっしんべん',
    color: CANONICAL_PIGMENTS['忄'],
    soft: '#e896a8',
    rgb: [0.698, 0.227, 0.333],
    material: 'Rose-crimson lacquer',
    story: 'The standing form of 心 (heart). Whenever 忄 stands on the left, the kanji lives inside human emotion or state of mind.',
    universeExamples: [
      { char: '忙', reading: 'いそがしい', meaning: 'busy' },
      { char: '快', reading: 'こころよい', meaning: 'pleasant' },
      { char: '怖', reading: 'こわい', meaning: 'scary' },
      { char: '懐', reading: 'なつかしい', meaning: 'nostalgic' },
    ],
  },
  米: {
    char: '米',
    name: 'Rice',
    jpName: 'こめへん',
    color: CANONICAL_PIGMENTS['米'],
    soft: '#efe2be',
    rgb: [0.784, 0.682, 0.439],
    material: 'Polished ivory grain',
    story: 'Polished white rice grains radiating outward. In compounds, 米 marks things finely sifted, nourished, or refined down to pure essence.',
    universeExamples: [
      { char: '料', reading: 'りょうり', meaning: 'ingredient / cooking' },
      { char: '粉', reading: 'こな', meaning: 'fine powder' },
      { char: '粋', reading: 'いき', meaning: 'refined chic' },
      { char: '粘', reading: 'ねばる', meaning: 'stick with grit' },
    ],
  },
  争: {
    char: '争',
    name: 'Hold Still',
    jpName: 'あらそう',
    color: CANONICAL_PIGMENTS['争'],
    soft: '#b9c6d6',
    rgb: [0.486, 0.545, 0.620],
    material: 'Tempered iron slate',
    story: 'Two hands tugging in opposite directions. Placed beside pure 青, the struggle drops away into deep, balanced stillness.',
    universeExamples: [
      { char: '浄', reading: 'きよめる', meaning: 'purify' },
      { char: '事', reading: 'こと', meaning: 'matter / deed' },
      { char: '急', reading: 'いそぐ', meaning: 'hurry' },
      { char: '穏', reading: 'おだやか', meaning: 'calm / gentle' },
    ],
  },
};

export const FAMILY_ORDER = ['清', '晴', '情', '精', '静'];

// Real Blender 5.1 3D Kanji monuments — notice 静 has its radical on the RIGHT!
export const KANJI_FAMILY = {
  清: {
    char: '清',
    slug: 'kiyoi',
    onyomi: 'セイ・ショウ',
    kunyomi: 'きよ(い)',
    meaning: 'pure, clear',
    radical: '氵',
    radSide: 'left',
    spine: '青',
    effect: 'water',
    primaryWord: '清水',
    anchorYs: [0.24, 0.44, 0.68],
    buildClue: 'Water (氵) meeting fresh blue-green vitality (青): water so clean you can read every pebble on the riverbed.',
    wrongVerb: 'pure water',
  },
  晴: {
    char: '晴',
    slug: 'hare',
    onyomi: 'セイ',
    kunyomi: 'は(れる)',
    meaning: 'clear sky, sunny',
    radical: '日',
    radSide: 'left',
    spine: '青',
    effect: 'sun',
    primaryWord: '晴天',
    anchorYs: [0.28, 0.46, 0.64, 0.78],
    buildClue: 'Sun (日) breaking through into fresh blue (青): rain clouds sweep aside and Tokyo shines sharp after a storm.',
    wrongVerb: 'clear sunny sky',
  },
  情: {
    char: '情',
    slug: 'jou',
    onyomi: 'ジョウ・セイ',
    kunyomi: 'なさ(け)',
    meaning: 'feeling, emotion, circumstances',
    radical: '忄',
    radSide: 'left',
    spine: '青',
    effect: 'heart',
    primaryWord: '感情',
    anchorYs: [0.30, 0.50, 0.72],
    buildClue: 'Heart (忄) painted with vivid living blue (青): the real human pulse underneath polite words — also why 情報 means "information" (facts with human context).',
    wrongVerb: 'human feeling',
  },
  精: {
    char: '精',
    slug: 'sei',
    onyomi: 'セイ・ショウ',
    kunyomi: '—',
    meaning: 'refined essence, spirit',
    radical: '米',
    radSide: 'left',
    spine: '青',
    effect: 'grain',
    primaryWord: '精神',
    anchorYs: [0.26, 0.44, 0.62, 0.78],
    buildClue: 'Rice (米) polished down to pure luminous clarity (青): strip away every husk until only concentrated energy and precision remain.',
    wrongVerb: 'refined essence',
  },
  静: {
    char: '静',
    slug: 'shizu',
    onyomi: 'セイ・ジョウ',
    kunyomi: 'しず(か)',
    meaning: 'quiet, still',
    radical: '争',
    radSide: 'right',
    spine: '青',
    effect: 'still',
    primaryWord: '静か',
    anchorYs: [0.25, 0.45, 0.65, 0.80],
    buildClue: 'Clear blue (青) sits on the left while two pulling hands (争) sit on the right — tension held gently until every ripple vanishes into a mirror.',
    wrongVerb: 'stillness and quiet',
  },
};

export const COMPOUNDS = {
  清水: {
    word: '清水',
    reading: 'しみず',
    altReadings: ['きよみず', 'せいすい'],
    romajiHint: 'shimizu',
    meaning: 'pure spring water',
    primaryKanji: '清',
    radical: '氵',
    parts: [
      { char: '清', role: 'pure · clear' },
      { char: '水', role: 'water' },
    ],
    slotBefore: '',
    slotAfter: '水',
    artPlate: './assets/art/shimizu.jpg',
    depthPlate: './assets/art/shimizu-depth.png',
    normalPlate: './assets/art/shimizu-normal.png',
    effect: 'water',
    headline: 'Cold Spring Water Over Kyoto Stone',
    story:
      'Water (氵) washes into fresh clarity (青) to form 清 — and paired with 水 it becomes 清水, mountain water so clear you drink it straight from a cypress ladle. Today the same 清 shows up on every bottle, sign, and spotless convenience store floor (清潔).',
    beats: [
      { label: '1 · Water', caption: 'Three drops of cold mountain water (氵) run down over dark river stone.' },
      { label: '2 · Clear Blue', caption: 'They lock into 青 (セイ) — fresh, unclouded clarity — forming 清.' },
      { label: '3 · Living Word', caption: '清水 (しみず): pure spring water — the exact clearness behind 清潔 (cleanliness).' },
    ],
    warmPassage:
      '夏の朝、山のふもとで汲んだ清水を口に含むと、眠っていた身体が一気に目を覚ます。余計なものが何一つ混じっていない味だった。',
    warmEnglish:
      'On a summer morning, taking a sip of spring water drawn at the foot of the mountain wakes your whole body at once — a taste with nothing extra mixed in.',
    coldPassage:
      '古い茶屋の庭先では、今も細い竹筒から清水が絶え間なく流れ落ちている。旅人たちはそこで手を洗い、次の坂道へ向かっていった。',
    coldEnglish:
      'In the courtyard of the old teahouse, pure spring water still pours steadily from a narrow bamboo pipe. Travelers wash their hands there before heading up the next hill.',
    distractors: ['せいてん', 'かんじょう', 'せいしん'],
    siblings: ['晴天', '感情', '精神', '静か'],
  },
  晴天: {
    word: '晴天',
    reading: 'せいてん',
    altReadings: [],
    romajiHint: 'seiten',
    meaning: 'clear blue sky',
    primaryKanji: '晴',
    radical: '日',
    parts: [
      { char: '晴', role: 'clear up · sunny' },
      { char: '天', role: 'heavens · sky' },
    ],
    slotBefore: '',
    slotAfter: '天',
    artPlate: './assets/art/seiten.jpg',
    depthPlate: './assets/art/seiten-depth.png',
    normalPlate: './assets/art/seiten-normal.png',
    effect: 'sun',
    headline: 'Sunlit Clear Sky Over Cedar & Hinoki',
    story:
      'The sun (日) breaks open fresh blue (青) to make 晴 — clear daylight pouring between tall cedars after rain. Pair it with 天 (sky) for 晴天 (clear blue sky), and unlock everyday 晴れ (sunny) and 素晴らしい (wonderful).',
    beats: [
      { label: '1 · Sun', caption: 'Warm morning sunlight (日) cuts cleanly between towering cedar trunks.' },
      { label: '2 · Clear Blue', caption: 'Sun meets 青 (セイ) — clouds scatter and bright sky opens into 晴.' },
      { label: '3 · Living Word', caption: '晴天 (せいてん): clear blue sky — crisp daylight across timber and path.' },
    ],
    warmPassage:
      '昨夜までの激しい雨が嘘のように止み、朝のホームに出ると見事な晴天が広がっていた。濡れた線路が朝日を跳ね返し、遠くの富士までくっきり見えた。',
    warmEnglish:
      'Last night’s heavy rain stopped as if it had never happened, and stepping onto the morning platform revealed a crisp blue sky. Wet rails threw back the sun, and distant Fuji stood razor-clear.',
    coldPassage:
      '連休の初日が晴天に恵まれたおかげで、早朝の特急列車は家族連れで満席になった。誰もが少しだけ足取りを軽くしているように見えた。',
    coldEnglish:
      'Blessed with clear blue skies on the first morning of the holiday weekend, the early express train filled with families — everyone walking with a slightly lighter step.',
    distractors: ['しみず', 'せいしん', 'しずか'],
    siblings: ['清水', '感情', '精神', '静か'],
  },
  感情: {
    word: '感情',
    reading: 'かんじょう',
    altReadings: [],
    romajiHint: 'kanjou',
    meaning: 'emotion, feeling',
    primaryKanji: '情',
    radical: '忄',
    parts: [
      { char: '感', role: 'sense · be moved' },
      { char: '情', role: 'living heart-color' },
    ],
    slotBefore: '感',
    slotAfter: '',
    artPlate: './assets/art/kanjou.jpg',
    depthPlate: './assets/art/kanjou-depth.png',
    normalPlate: './assets/art/kanjou-normal.png',
    effect: 'heart',
    headline: 'Steaming Cup by a Rainy Tokyo Crossing',
    story:
      'A standing heart (忄) glowing with vivid living color (青) creates 情 — what you genuinely feel watching the rainy city cross outside a warm café window. Pair it with 感 (to sense) for 感情 (emotion), and watch the same 情 power 情報 (information) and 表情 (expression).',
    beats: [
      { label: '1 · Heart', caption: 'The standing heart radical (忄) warms quietly inside the rainy-day café.' },
      { label: '2 · Living Color', caption: 'Heart locks onto 青 (ジョウ / セイ) — human feeling made vivid: 情.' },
      { label: '3 · Living Word', caption: '感情 (かんじょう): emotion — the quiet warmth separating you from the rain outside.' },
    ],
    warmPassage:
      '言葉では冷静に話していても、湯気の向こうでわずかに揺れる目元に本当の感情がにじむ。親しい間柄ほど、沈黙のほうが多くを語るものだ。',
    warmEnglish:
      'Even when speaking calmly, true emotion surfaces in a slight flicker of the eyes across the rising tea steam. Between people who know each other well, silence often says more.',
    coldPassage:
      '長い会議が終わったあと、彼は初めて抑えていた感情を静かに言葉にした。無理に隠すよりも、正直に伝えたほうが場の空気はかえって和らいだ。',
    coldEnglish:
      'After the long meeting ended, he quietly put into words the feelings he had been holding back. Speaking honestly softened the room far more than hiding them ever could.',
    distractors: ['せいしん', 'せいてん', 'しみず'],
    siblings: ['清水', '晴天', '精神', '静か'],
  },
  精神: {
    word: '精神',
    reading: 'せいしん',
    altReadings: [],
    romajiHint: 'seishin',
    meaning: 'spirit, mind, inner focus',
    primaryKanji: '精',
    radical: '米',
    parts: [
      { char: '精', role: 'polished essence' },
      { char: '神', role: 'spirit · vitality' },
    ],
    slotBefore: '',
    slotAfter: '神',
    artPlate: './assets/art/seishin.jpg',
    depthPlate: './assets/art/seishin-depth.png',
    normalPlate: './assets/art/seishin-normal.png',
    effect: 'grain',
    headline: 'Shaved Down to Pure Focus & Craft',
    story:
      'Milling rice (米) until every outer husk drops away leaves pure white clarity (青): 精 — just like a master carpenter shaving hinoki down to a spotless translucent ribbon. Join it with 神 (spirit) for 精神 — focused human spirit and precision.',
    beats: [
      { label: '1 · Rice / Refine', caption: 'Like polishing rice (米) or planing hinoki, every extra layer falls cleanly away.' },
      { label: '2 · Pure Essence', caption: 'Refined craft meets 青 (セイ) — distilled focus with zero waste: 精.' },
      { label: '3 · Living Word', caption: '精神 (せいしん): spirit and mind — the same 精 behind 精密 (precision craft).' },
    ],
    warmPassage:
      '毎日の稽古で無駄な力を少しずつ削ぎ落としていくと、やがて澄み切った精神だけが残る。技術は心の静けさに支えられて初めて磨かれる。',
    warmEnglish:
      'As daily practice strips away wasted effort bit by bit, only a clear, focused spirit remains. Technique only sharpens once it rests on a steady mind.',
    coldPassage:
      '締め切り直前の慌ただしい職場でも、彼女だけは精神を乱さずに手順を確認していた。その落ち着きが周囲の緊張を自然とほぐしていく。',
    coldEnglish:
      'Even in a frantic office right before deadline, she checked each step without letting her composure scatter — and her steadiness naturally eased everyone else’s tension.',
    distractors: ['かんじょう', 'せいてん', 'しずか'],
    siblings: ['清水', '晴天', '感情', '静か'],
  },
  静か: {
    word: '静か',
    reading: 'しずか',
    altReadings: ['せい'],
    romajiHint: 'shizuka',
    meaning: 'quiet, still, peaceful',
    primaryKanji: '静',
    radical: '争',
    parts: [
      { char: '静', role: 'stillness · calm' },
      { char: 'か', role: 'descriptive state' },
    ],
    slotBefore: '',
    slotAfter: 'か',
    artPlate: './assets/art/shizuka.jpg',
    depthPlate: './assets/art/shizuka-depth.png',
    normalPlate: './assets/art/shizuka-normal.png',
    effect: 'still',
    headline: 'Letting Tension Settle Into a Mirror',
    story:
      'Notice the twist: here pure 青 stands on the LEFT and pulling hands (争, struggle) stand on the RIGHT! When conflict stops pulling, the ripples die out and the whole pond turns 静か — the same 静 inside 冷静 (cool-headed calm).',
    beats: [
      { label: '1 · Clear Blue', caption: 'Pure indigo blue (青, セイ) anchors the left side of the character.' },
      { label: '2 · Tension Released', caption: 'On the right, pulling hands (争) let go — ripples flatten into 静.' },
      { label: '3 · Living Word', caption: '静か (しずか): deep quiet — hold your cursor still to watch the pond turn to glass.' },
    ],
    warmPassage:
      '夕暮れの境内から人の足音が遠ざかると、池の水面は鏡のように静かになった。風が止んだ一瞬、遠くの電車の響きさえ柔らかく聞こえる。',
    warmEnglish:
      'As footsteps fade from the temple grounds at dusk, the pond settles as still as a mirror. In the instant the wind stops, even a distant train sounds soft.',
    coldPassage:
      '夜更けに一番静かな車両を選んで座ると、一日分の出来事がようやく頭の中で整っていく。本を一ページめくる音だけが心地よく響いた。',
    coldEnglish:
      'Choosing the quietest train car late at night lets the whole day’s events finally fall into place — only the crisp turn of a book page sounding softly beside you.',
    distractors: ['しみず', 'せいてん', 'かんじょう'],
    siblings: ['清水', '晴天', '感情', '精神'],
  },
};

// Opening serene Japanese book page — every 青-family word carries quiet pigment scaffolding that dissolves with mastery!
export const OPENING_ESSAY = {
  kicker: '随筆 · 青の記憶',
  title: '雨上がりの朝、五つの青を歩く',
  segments: [
    { text: '夜明け前の雨が上がると、駅のホームの向こうに澄んだ' },
    { word: '晴天' },
    { text: 'が開けた。手水鉢からこぼれる冷たい' },
    { word: '清水' },
    { text: 'で指先を濡らすと、昨夜まで胸の奥にたまっていた' },
    { word: '感情' },
    { text: 'がすっとほどけていく。' },
    { br: true },
    { text: '余計な迷いを削ぎ落とした' },
    { word: '精神' },
    { text: 'で深呼吸をすれば、都会の朝も驚くほど' },
    { word: '静か' },
    { text: 'な輪郭を取り戻す。' },
  ],
  english:
    'When the pre-dawn rain lifted, a clear blue sky opened beyond the station platform. Wetting my fingertips in cold spring water eased the emotions gathered since last night — and breathing with a clear, focused spirit restored an astonishing stillness even to a city morning.',
};
