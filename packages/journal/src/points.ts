/**
 * What a slip in a page can be about: a closed list, so that the same weak point always has the
 * same name, whoever finds it. Where the app's grammar already has a name for it, that name stands here.
 */
interface Named {
  ja: string;
  en: string;
  /** the rule in one line, for a second try */
  rule: string;
  /** not one thing to learn but many: each slip of this kind comes back by itself */
  each?: true;
}

export const POINTS = {
  'o-object': {
    ja: '「を」',
    en: 'を, what the verb acts on',
    rule: 'を marks the thing you read, eat, buy or do.',
  },
  'ni-de-place': {
    ja: '場所の「に」と「で」',
    en: 'に and で with places',
    rule: 'で is where something is done. に is where something is, or where it goes.',
  },
  'ni-time': {
    ja: '時の「に」',
    en: 'に with times',
    rule: 'Clock times and dates take に. 昨日, 今日 and 毎日 take nothing.',
  },
  'ni-person': {
    ja: '人の「に」',
    en: 'に, to or from whom',
    rule: 'に marks the person you give to, meet, ask or get something from.',
  },
  'wa-ga': {
    ja: '「は」と「が」',
    en: 'は and が',
    rule: 'は says what the talk is about. が points to who or what, often for the first time.',
  },
  'to-with': { ja: '「と」', en: 'と, together with', rule: 'と marks who you do it with.' },
  'no-link': {
    ja: '「の」',
    en: 'の between nouns',
    rule: 'Two nouns are joined by の. An い-adjective needs nothing.',
  },
  'kara-made': {
    ja: '「から」と「まで」',
    en: 'から and まで, from and until',
    rule: 'から is where it starts, まで is where it ends.',
  },
  'particle-other': {
    ja: 'ほかの助詞',
    en: 'another particle',
    rule: 'The small word after the noun says what the noun does here.',
    each: true,
  },
  'i-adjective': {
    ja: 'い形容詞の形',
    en: 'the forms of い-adjectives',
    rule: 'い itself changes: 高い, 高くない, 高かった, 高かったです.',
  },
  'na-adjective': {
    ja: 'な形容詞の形',
    en: 'the forms of な-adjectives',
    rule: 'Before a noun it takes な. At the end it behaves like a noun: 静かでした.',
  },
  'verb-masu': {
    ja: '動詞の「ます」',
    en: 'verbs before ます',
    rule: 'Group one changes to the い sound: 走る, 走ります. Group two drops る: 食べます.',
  },
  'verb-te': {
    ja: '「て」の形',
    en: 'the て form',
    rule: 'う つ る become って, む ぶ ぬ become んで, く becomes いて, す becomes して.',
  },
  'verb-past': {
    ja: '過去の形',
    en: 'the past',
    rule: 'What is over stands in the past: した, しました.',
  },
  'verb-negative': {
    ja: '「ない」の形',
    en: 'the negative',
    rule: 'Group one changes to the あ sound: 行く, 行かない. The past is なかった.',
  },
  potential: {
    ja: '「できる」の形',
    en: 'can do',
    rule: 'Group one changes to the え sound: 読む, 読める. The thing often takes が.',
  },
  rareru: { ja: '受身', en: 'the passive', rule: 'られる or れる, and whoever does it takes に.' },
  'trans-intrans': {
    ja: '自動詞と他動詞',
    en: 'it opens, I open it',
    rule: 'ドアが開く happens by itself. ドアを開ける is somebody doing it.',
  },
  teiru: {
    ja: '「ている」',
    en: 'ている, going on or still so',
    rule: 'ている is for what goes on now, or for a state that has lasted since.',
  },
  'age-kure-morau': {
    ja: '「あげる・くれる・もらう」',
    en: 'giving and receiving',
    rule: 'あげる goes away from me, くれる comes to me, もらう is me getting it.',
  },
  conditional: {
    ja: '「たら・と・ば・なら」',
    en: 'if and when',
    rule: 'たら fits most often. と is for what always follows.',
  },
  'link-sentences': {
    ja: '文をつなぐ',
    en: 'joining sentences',
    rule: 'て goes on, から and ので give the reason, けど turns.',
  },
  'noun-modify': {
    ja: '名詞を説明する文',
    en: 'a sentence before a noun',
    rule: 'It stands before the noun in the plain form: 昨日買った本.',
  },
  counters: {
    ja: '数え方',
    en: 'counting',
    rule: 'The counter goes with the thing: 本を二冊, 犬を一匹, 紙を三枚.',
  },
  'word-order': {
    ja: 'ことばの順番',
    en: 'word order',
    rule: 'The verb stands last. What describes stands before what it describes.',
    each: true,
  },
  'word-choice': {
    ja: 'ことばの選び方',
    en: 'the word that fits',
    rule: 'Another word is used here.',
    each: true,
  },
  'kanji-choice': {
    ja: '漢字の選び方',
    en: 'the kanji that fits',
    rule: 'It sounds the same but is written with another kanji.',
    each: true,
  },
  spelling: {
    ja: 'かなの書き方',
    en: 'spelling in kana',
    rule: 'Listen for long sounds and for the small っ, ゃ, ゅ, ょ.',
    each: true,
  },
  'set-phrase': {
    ja: '決まった言い方',
    en: 'a set phrase',
    rule: 'These words always go together in one way.',
    each: true,
  },
  other: {
    ja: 'そのほか',
    en: 'something else',
    rule: 'Read the line aloud once and listen where it catches.',
    each: true,
  },
} as const satisfies Record<string, Named>;

export type PointId = keyof typeof POINTS;

export const isPoint = (v: unknown): v is PointId =>
  typeof v === 'string' && Object.hasOwn(POINTS, v);

export const named = (id: PointId): Named => POINTS[id];
