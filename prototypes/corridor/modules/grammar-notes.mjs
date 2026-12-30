/** The Japanese definition and the explanation of the grammar points that come from data/original/grammar-v11.json.
 * That file has neither, and it stays byte for byte as it is: the study pilot is pinned to it. The app's own points
 * (GRAMMAR in corridor.js) carry theirs in the list itself; these are written the same way, for the points the list
 * does not have. mergeGrammar (learner.mjs) puts them on. { [id]: [Japanese definition, explanation] } */
export const GRAMMAR_NOTES = {
  'n4-you-ni-naru': [
    '能力・習慣の変化',
    'Something not possible or not usual before becomes so: a new ability, habit or state of things. ことになる instead reports what was decided or how things turned out.',
  ],
  'n4-teiku': [
    'ある時点から先への変化・継続',
    'The change or action runs on from a point in time, usually now. 〜てくる brings it up to that point: 増えてきた (has grown so far), 増えていく (will go on growing).',
  ],
  'n3-koto-de': [
    '手段・原因となる行為',
    'Turns a whole action into the means or the cause of what follows. て can merely link two events; ことで says the first one brings the second about.',
  ],
  'n3-dewa-naku': [
    '否定と訂正',
    'Sets one thing aside and puts the right one in its place: AではなくB. In speech it becomes じゃなくて. For “not only A but also B”, use だけでなく.',
  ],
  'n3-you-ni': [
    '目標となる状態',
    'The goal is a state you hope for, so potential, negative and other non-volitional verbs come before it: 忘れないように. For your own deliberate act, use ために.',
  ],
  'n3-wake-dewa-nai': [
    '推論の否定・部分否定',
    'Denies the conclusion people might draw, not the fact itself: 嫌いなわけではない (it’s not that I dislike it). Often follows からといって. わけがない is far stronger: impossible.',
  ],
  'n3-ni-tsurete': [
    '比例する変化',
    'Two changes move together, and both sides must be able to change by degrees. It describes what happens by itself, so a plan or a request does not follow it.',
  ],
  'n2-ni-oujite': [
    '対応した調整',
    'The second part is adjusted to fit the first: amount, method or choice follows the condition. The によって of variation says only that things differ; に応じて, that they are matched.',
  ],
  'n2-ue-de': [
    '事前の完了・過程での要点',
    'After a past verb, or a noun like 相談の: do this first, then act on it. After a dictionary form, and some nouns (仕事の上で), it means “in doing …”: 生活する上で大切なこと (what matters in daily life).',
  ],
  'n2-koto-naku': [
    '不実行のまま',
    'The written cousin of ないで and ずに: the thing one might expect never happens. 休むことなく働く (work without ever resting).',
  ],
  'n2-mono-no': [
    '事実を認めた逆接',
    'Admits the first part as fact, then says that the expected result did not follow. Written and measured; のに carries the complaint that ものの leaves out.',
  ],
  'n2-zaru-o-enai': [
    'やむを得ない選択',
    'No other choice is left, so it is done against one’s wishes. ざる is an old negative: “cannot get by without doing”. する becomes せざるを得ない.',
  ],
  'n2-ni-suginai': [
    '程度の低さの強調',
    'Holds a thing down to its true, small size: it is this and no more. More formal than ただの〜だ or だけだ, and at home in arguments and essays.',
  ],
  'n2-dokoroka': [
    '予想との大きな隔たり',
    'The truth is the opposite of the first idea, or goes far beyond it: 10分どころか1分も待てない (can’t wait one minute, let alone ten). どころではない often means “no time or room for it”.',
  ],
  'n1-ni-itaru-made': [
    '範囲の極端な終点',
    'Stretches a range to its far end, often a small detail: 頭から爪先に至るまで (from head to toe). With time, “right up to”: 現在に至るまで. More formal and emphatic than まで.',
  ],
  'n1-o-kawakiri-ni': [
    '連続する展開の始まり',
    'The first event opens a run of similar ones: concerts, shops, campaigns. Used for things that spread or multiply, not for a single result or a natural disaster.',
  ],
  'n1-made-mo-nai': [
    'わざわざする必要がないこと',
    'The matter is so plain or so slight that doing it is not worth the trouble. 言うまでもない (needless to say) is its most common home.',
  ],
  'n1-tari-tomo': [
    '最小単位の全否定',
    'Takes the smallest unit, one yen, one second, one person, and refuses even that. A negative always follows: 一秒たりとも無駄にできない. Stiff and forceful.',
  ],
  'n1-zu-niwa-okanai': [
    '必然の作用・強い決意',
    'With feelings, a force that is bound to move people. With a person’s act, a vow to see it done: 罰せずにはおかない. ずにはいられない is about what you yourself cannot hold back.',
  ],
  'n1-o-kinji-enai': [
    '抑えられない感情',
    'Follows a noun of feeling, such as 怒り, 涙 or 同情, that rises by itself. Formal, written, and about the speaker’s own feeling.',
  ],
};
