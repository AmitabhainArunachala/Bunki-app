/** The Japanese definition and the explanation of the twenty grammar points that join the app's own list (GRAMMAR in
 * corridor.js) from data/original/grammar-v11.json. That file has neither, and it stays byte for byte as it is: other
 * files are pinned to it. mergeGrammar (learner.mjs) puts them on. { [id]: [Japanese definition, explanation] }
 * Fourteen stand in the Study Room too and carry its words (data/grammar-definitions-ja.json), so that both rooms say the
 * same; tools/musts.test.mjs compares them. The first six are not there. */
export const GRAMMAR_NOTES = {
  'n4-you-ni-naru': [
    '前はできなかったことができる、前はしなかったことをするなど、前とは違う状態に変わることを表す。',
    'A new ability, habit or state of things. For an ability the verb stands in its “can” form: 話せるようになる (come to be able to speak). ことになる instead reports what was decided or how things turned out.',
  ],
  'n4-teiku': [
    '①話す人から遠くへ動くことを表す。②ある時から先へ、変化や動作が続くことを表す。',
    'First, movement away: 持っていく (take along). Then time: a change runs on from some point, often now: 増えていく (will go on growing). 〜てくる brings it up to that point: 増えてきた (has grown so far).',
  ],
  'n3-koto-de': [
    '前のことが方法や原因になって、後の結果が生まれることを表す。',
    'Turns a whole action or event into the means or the cause of what follows. て may merely link two events; ことで says the first brings the second about. After a noun, のことで means “about”: 仕事のことで.',
  ],
  'n3-dewa-naku': [
    '前のことは違うと言って、その代わりに後のことを示すときに使う。',
    'Sets one thing aside and puts another in its place: 今日ではなく明日だ (not today but tomorrow). In speech it is often じゃなくて. For “not only A but also B”, use だけでなく.',
  ],
  'n3-you-ni': [
    'そうなってほしい、またはそうならないでほしいと思って、何かをするときに使う。',
    'The goal is a state you hope for but can’t simply decide, so “can” forms and negatives often come before it: 読めるように, 忘れないように. For a goal you carry out yourself, use ために: 家を買うために.',
  ],
  'n3-wake-dewa-nai': [
    'そう思われるかもしれないが、そうとは言えないと伝えるときに使う。',
    'Denies the conclusion people might draw, not the fact itself: 食べないが、嫌いなわけではない (I don’t eat it, but it’s not that I dislike it). わけがない is far stronger: impossible.',
  ],
  'n3-ni-tsurete': [
    '一方の変化に伴って、もう一方も少しずつ変わっていくことを表す。',
    'Two changes move together, step by step and by themselves, so a plan or a request does not follow it. にしたがって is close, but can also mean “in line with” a rule or an instruction.',
  ],
  'n2-ni-oujite': [
    '①条件や状況が変わると、それに合わせて変わる、変えるという意味。②頼まれたとおりに何かをするという意味。',
    'The second part is matched to the first: the amount, the method or the choice. によって can simply say that things differ from case to case. With a request it means “in answer to”: 依頼に応じて.',
  ],
  'n2-ue-de': [
    '①あることをしてから、次のことをするという意味。②あることをするときに、という意味。',
    'After a past verb or 相談の: do this first, because the next step rests on it; てから only gives the order. After a dictionary form or 仕事の: “in doing …”, 生活する上で大切なこと (what matters in daily life).',
  ],
  'n2-koto-naku': [
    '普通ならしそうなことを、しないままで、という意味の硬い言い方。',
    'The written cousin of ないで and ずに: 休むことなく働く (work without ever resting). ことなしに looks alike, but usually names a condition: without this, the rest can’t be done.',
  ],
  'n2-mono-no': [
    '確かにそうだが、そこから思うような結果にはなっていないと言うときに使う。',
    'Admits the first part as fact, then says that the expected result did not follow. Written and measured; のに often carries the surprise or the complaint that ものの leaves out.',
  ],
  'n2-zaru-o-enai': [
    'ほかに方法がないため、したくなくてもそうするしかないという意味。',
    'Circumstances leave no other choice, usually against one’s wishes; ずにはいられない is an urge from inside. ざる is an old “not”: 行かない gives 行かざるを得ない, しない gives せざるを得ない.',
  ],
  'n2-ni-suginai': [
    'ただそれだけで、大したことではないという意味。',
    'Holds a thing down to a small size: it is this and no more. だけだ simply says “only”; にすぎない adds that it doesn’t amount to much. Formal, and often with ほんの: ほんの一例にすぎない (merely one example).',
  ],
  'n2-dokoroka': [
    'そうではなく、実際は反対だ、またはそれと大きく違うと言うときに使う。',
    'The truth is the opposite of the first idea, or goes far beyond it: 10分どころか1分も待てない (can’t wait one minute, let alone ten). どころではない often means “no time or room for it”.',
  ],
  'n1-ni-itaru-made': [
    '①広い範囲の最後のものや小さなものまで、全部という意味。②その時までずっと、という意味。',
    'Stretches a range to its far end, often a small detail: 頭からつま先に至るまで (from head to toe). With time, “right up to”: 現在に至るまで. More formal and emphatic than まで.',
  ],
  'n1-o-kawakiri-ni': [
    'ある出来事を最初として、次々と同じようなことが続いていくことを表す。',
    'The first event opens a run of similar ones, such as concerts or shops: 東京公演を皮切りに (starting with the Tokyo concert). For what sets off a single change, use をきっかけに.',
  ],
  'n1-made-mo-nai': [
    '当然のことや簡単なことなので、わざわざそうする必要はないという意味。',
    'So plain or so slight that doing it is not worth the trouble, above all in 言うまでもない (needless to say). ことはない rather advises or comforts someone: 心配することはない (no need to worry).',
  ],
  'n1-tari-tomo': [
    '一番小さい単位でも絶対に許さない、またはできないと強く言うときに使う。',
    'Denies even the smallest unit, so a negative follows, be it a ban, an inability or a plain fact: 一日たりとも忘れたことはない (never forgotten, not for one day). 何人（なんぴと）たりとも is “no one at all”. Much stiffer than も.',
  ],
  'n1-zu-niwa-okanai': [
    '①自然にそうさせてしまうことを表す。②強い決意で必ずそうすることを表す。',
    'A force that is bound to have its effect: 感動させずにはおかない (is sure to move people). Or a vow to see a thing done: 罰せずにはおかない. ずにはいられない is about what you yourself can’t hold back.',
  ],
  'n1-o-kinji-enai': [
    '硬い書きことばで、自然に湧いてくる強い感情を抑えられないことを表す。',
    'After a noun of feeling such as 怒り or 同情, of doubt such as 疑問, or after 涙. Formal, written, and usually the speaker’s own reaction. ずにはいられない follows a verb and is less stiff: 泣かずにはいられない (can’t help crying).',
  ],
};
