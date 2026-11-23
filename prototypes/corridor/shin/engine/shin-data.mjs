// BUNKI · 深 (SHIN) — 3-Scale Compositional Data (Radical DNA -> Blender 3D Relief -> Compound Reality Bridge)
// Grounded in real Japanese prose, real KanjiVG geometry, and canonical persistent radical color DNA.

export const RADICAL_DNA = {
  糸: {
    char: '糸',
    name: 'Crimson Thread',
    reading: 'いと',
    color: '#ff3226',
    soft: '#ff9c90',
    rgb: [1.0, 0.196, 0.149],
    motto: 'Always braided crimson silk — fibers twisted together until they outlast any single hand.',
  },
  言: {
    char: '言',
    name: 'Temple Gold Speech',
    reading: 'ごんべん',
    color: '#f4b03f',
    soft: '#ffe1a6',
    rgb: [0.956, 0.690, 0.247],
    motto: 'Always burnished amber gold — naming what is seen so memory can hold it.',
  },
  耳: {
    char: '耳',
    name: 'Resonant Ear',
    reading: 'みみへん',
    color: '#3cc7f5',
    soft: '#a8ecff',
    rgb: [0.235, 0.780, 0.960],
    motto: 'Always luminous cerulean — listening closely to take up an office or craft.',
  },
};

// Blender 5.1 baked 3D architectural reliefs (albedo + real 3D normal + real 3D depth)
export const MONUMENTS = {
  織: {
    char: '織',
    slug: 'ori',
    onyomi: 'ショク・シキ',
    kunyomi: 'お(る)',
    meaning: 'weave',
    radical: '糸',
    spine: '戠',
    hasSoundBeam: true,
    cavityLabel: 'crimson silk cavity',
    architectureNote: 'Braided crimson silk (糸) threaded horizontally through the riveted blue-steel sound spine (戠).',
    anchors: [
      [0.34, 0.26],
      [0.32, 0.36],
      [0.34, 0.46],
      [0.30, 0.56],
      [0.33, 0.68],
      [0.28, 0.78],
    ],
    compounds: ['組織', '織物'],
  },
  職: {
    char: '職',
    slug: 'shoku',
    onyomi: 'ショク',
    kunyomi: '—',
    meaning: 'vocation · craft · post',
    radical: '耳',
    spine: '戠',
    hasSoundBeam: true,
    cavityLabel: 'acoustic ear cavity',
    architectureNote: 'Cerulean listening ear (耳) seated against the exact same sound spine (戠) — hearing the call of one’s craft.',
    anchors: [
      [0.35, 0.24],
      [0.35, 0.38],
      [0.35, 0.52],
      [0.34, 0.66],
      [0.35, 0.79],
    ],
    compounds: ['職業'],
  },
  識: {
    char: '識',
    slug: 'shiki',
    onyomi: 'シキ',
    kunyomi: 'し(る)',
    meaning: 'discern · know',
    radical: '言',
    spine: '戠',
    hasSoundBeam: true,
    cavityLabel: 'golden speech cavity',
    architectureNote: 'Burnished temple gold speech (言) locking into the shared spine (戠) — naming and marking what the mind discerns.',
    anchors: [
      [0.36, 0.23],
      [0.36, 0.39],
      [0.36, 0.54],
      [0.36, 0.70],
      [0.36, 0.80],
    ],
    compounds: ['知識', '意識'],
  },
  組: {
    char: '組',
    slug: 'kumi',
    onyomi: 'ソ',
    kunyomi: 'く(む)',
    meaning: 'braid · assemble · group',
    radical: '糸',
    spine: '且',
    hasSoundBeam: false,
    cavityLabel: 'crimson braid cavity',
    architectureNote: 'Same crimson silk (糸), now lashed across stacked structural blocks (且) — binding separate parts into a living group.',
    anchors: [
      [0.37, 0.25],
      [0.36, 0.42],
      [0.36, 0.58],
      [0.35, 0.74],
      [0.37, 0.82],
    ],
    compounds: ['組織', '組む'],
  },
};

export const AVENUE_ORDER = ['職', '識', '織', '組'];

// Scale 3: Compound Reality Bridges + Longer Authentic Passages for Graduated Dissolve
export const COMPOUNDS = {
  組織: {
    word: '組織',
    reading: 'そしき',
    romajiHint: 'soshiki',
    meaning: 'organization · living structure',
    parts: [
      { char: '組', role: 'braid · bind together', radical: '糸' },
      { char: '織', role: 'weave into enduring fabric', radical: '糸' },
    ],
    primaryKanji: '織',
    companionKanji: '組',
    radical: '糸',
    artPlate: './assets/art/soshiki-bridge.jpg',
    depthPlate: './assets/art/soshiki-bridge-depth.png',
    normalPlate: './assets/art/soshiki-bridge-normal.png',
    bridgeTitle: 'From Loom Silk to Living Structure',
    bridgeStory:
      'Braid (組) + Weave (織). Crimson threads leave the old wooden loom and lace people together across a twilight city — whether a sworn brotherhood or Sony and Panasonic, a true 組織 outlasts every individual inside it.',
    warmPassage:
      '長い年月を経た組織は、個人の記憶を超えた場所にやり方を織り込んでいる。人が入れ替わっても、見えない一本の糸がその骨格を支え続ける。',
    warmEnglish:
      'An organization that endures weaves its ways beyond any single person’s memory; even as people come and go, an unseen thread holds the structure together.',
    coldPassage:
      '新しい事業を立ち上げるたびに、彼女はまず組織の風通しを確かめた。どれほど優れた計画でも、人と人を結ぶ仕組みが弱ければ長くは続かないからだ。',
    coldEnglish:
      'Every time she launched a new venture, she first checked how openly the organization breathed — because even a brilliant plan falters when the threads binding people are weak.',
    distractors: ['しょくぎょう', 'ちしき', 'いしき'],
    siblings: ['織物', '組む', '職業', '意識'],
  },
  職業: {
    word: '職業',
    reading: 'しょくぎょう',
    romajiHint: 'shokugyou',
    meaning: 'occupation · vocation · craft',
    parts: [
      { char: '職', role: 'post · attentive office', radical: '耳' },
      { char: '業', role: 'deed · livelihood · craft', radical: '耳' },
    ],
    primaryKanji: '職',
    companionKanji: null,
    radical: '耳',
    artPlate: './assets/art/mimi-ear.jpg',
    depthPlate: './assets/art/soshiki-bridge-depth.png',
    normalPlate: './assets/art/soshiki-bridge-normal.png',
    bridgeTitle: 'Listening to One’s Calling',
    bridgeStory:
      'Attentive Ear (耳) on the 戠 sound spine. Before a job is a title on paper, a 職業 is the craft you lean in to hear deeply enough to carry for life.',
    warmPassage:
      'どんな職業にも、外からは見えない静かな誇りがある。長年の経験で磨かれた耳は、わずかな音の違いから仕事の要を聞き分ける。',
    warmEnglish:
      'Every vocation holds a quiet pride unseen from outside; an ear honed by years hears the heart of the work in the smallest shift of tone.',
    coldPassage:
      '都市では出身も職業も伏せたまま日々が成り立つ。それでも誰かが何かを丁寧に作り続ける姿を見ると、自然と背筋が伸びる。',
    coldEnglish:
      'In a great city, daily life runs without declaring your origin or vocation — yet seeing someone craft their work with care still straightens your spine.',
    distractors: ['そしき', 'ちしき', 'いしき'],
    siblings: ['組織', '知識', '意識'],
  },
  意識: {
    word: '意識',
    reading: 'いしき',
    romajiHint: 'ishiki',
    meaning: 'consciousness · awareness',
    parts: [
      { char: '意', role: 'inner intent · mind', radical: '言' },
      { char: '識', role: 'discern · mark with speech', radical: '言' },
    ],
    primaryKanji: '識',
    companionKanji: null,
    radical: '言',
    artPlate: './assets/art/gen-speech.jpg',
    depthPlate: './assets/art/soshiki-bridge-depth.png',
    normalPlate: './assets/art/soshiki-bridge-normal.png',
    bridgeTitle: 'The Mind Naming What It Notices',
    bridgeStory:
      'Intent (意) + Golden Speech-Discernment (識). Awareness (意識) sparks the exact second a vague sensation crystallizes into something clear enough to name.',
    warmPassage:
      '毎日通る駅の階段でも、少し意識を向けるだけで光の角度や足音の響きが変わって見える。気づきは常に静かな観察から始まる。',
    warmEnglish:
      'Even on station stairs you walk every day, simply turning your awareness toward them transforms the angle of light and the resonance of footsteps.',
    coldPassage:
      '言葉の細かい違いを意識するようになってから、文章を読む速度よりも、一文の奥行きを楽しむ時間が長くなった。',
    coldEnglish:
      'Ever since I began paying conscious attention to subtle shades of wording, I spend less time chasing speed and more time tasting the depth of a single sentence.',
    distractors: ['ちしき', 'そしき', 'しょくぎょう'],
    siblings: ['知識', '組織', '職業'],
  },
  知識: {
    word: '知識',
    reading: 'ちしき',
    romajiHint: 'chishiki',
    meaning: 'knowledge · living understanding',
    parts: [
      { char: '知', role: 'know directly', radical: '言' },
      { char: '識', role: 'discern · distinguish', radical: '言' },
    ],
    primaryKanji: '識',
    companionKanji: null,
    radical: '言',
    artPlate: './assets/art/gen-speech.jpg',
    depthPlate: './assets/art/soshiki-bridge-depth.png',
    normalPlate: './assets/art/soshiki-bridge-normal.png',
    bridgeTitle: 'Knowing Combined With Discernment',
    bridgeStory:
      'Know (知) + Discern (識). Real 知識 isn’t trivia stacked in a drawer — it is knowing something well enough to distinguish its subtle grain in real life.',
    warmPassage:
      '断片的な知識をただ集めるのではなく、一つの言葉が別の言葉とどう響き合うかをたどると、記憶は驚くほど自然に定着していく。',
    warmEnglish:
      'Rather than hoarding isolated scraps of knowledge, tracing how one word resonates with another makes memory settle effortlessly.',
    coldPassage:
      '本の中で出会った知識が、ある日ふと現実の会話と重なった瞬間、文字はただの記号ではなく生きた風景になる。',
    coldEnglish:
      'The instant knowledge met in a book overlaps with a real conversation, written characters stop being symbols and become a living landscape.',
    distractors: ['いしき', 'そしき', 'しょくぎょう'],
    siblings: ['意識', '組織', '職業'],
  },
};

// Opening serene Gear 1 washi-paper passage — every interactive word breathes according to MasteryField!
export const OPENING_PASSAGE = {
  kicker: '随筆 · 記憶の織り目',
  title: '組織は、記憶をどこに置くのか',
  segments: [
    { word: '組織' },
    { text: 'は、記憶をどこに置くのか。人が去っても、やり方だけは静かに残る。' },
    { br: true },
    { text: 'それぞれの' },
    { word: '職業' },
    { text: 'が長い時間をかけて培った' },
    { word: '知識' },
    { text: 'と' },
    { word: '意識' },
    { text: 'は、目には見えない一本の赤い糸のように、次の世代へと織り継がれていく。' },
  ],
  english:
    'Where does an organization keep its memory? Even after people leave, the craft quietly remains. The knowledge and awareness each vocation cultivates are woven forward like a single unseen crimson thread.',
};
