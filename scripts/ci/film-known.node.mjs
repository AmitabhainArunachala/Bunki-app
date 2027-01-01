// What the app knows of his words, asked about a film, without a browser. The dictionary is the app's own: its functions
// lifted by name out of corridor.js and modules/, over its real files. The learner is made up.
//   MARKS: 200 sentences of spoken Japanese with the gap a good teacher would choose, marked by hand on 1 January 2027
//   before the function was written, and never changed since. 【】 the gap · 〈〉 a second word that could be defended ·
//   ＝ the whole phrase · × nothing to ask for. He knows the words of the first list (N5) and no other.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { before, test } from 'node:test';
import { clearInterval, setInterval } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { handIn } from '../../prototypes/corridor/modules/rooms/films/film-keep.mjs';
import * as known from '../../prototypes/corridor/modules/rooms/films/film-known.mjs';

const CORRIDOR = fileURLToPath(new URL('../../prototypes/corridor/', import.meta.url));
const MARKS = `
まず【玉ねぎ】を薄く切っていきます。
〈フライパン〉に【油】を大さじ一杯入れます。
もう【焼け】たかな？
〈弱火〉で十分くらい【煮】ます。
塩とこしょうで【味】をつけてください。
ここでちょっと火を【弱め】ます。
よく【混ぜ】てから、冷蔵庫で〈冷やし〉ます。
お湯が【沸い】たら、パスタを入れましょう。
【皮】は〈むか〉なくても大丈夫です。
うわ、めっちゃいい【匂い】！
【焦げ】ないように、〈ずっと〉見ててくださいね。
お好みで〈チーズ〉を【のせ】てもおいしいですよ。
【残っ】た〈スープ〉は明日の朝いただきます。
今日は冷蔵庫の【余り物】で一品作りますね。
砂糖の【代わり】に〈はちみつ〉を使います。
卵は二個、〈しっかり〉【溶い】ておきます。
【蓋】をして、五分待ちます。
【味見】してみましょうか。
牛乳がなければ、【豆乳】でもいいです。
これで【完成】です！
手で〈ちぎる〉だけなので、【包丁】はいりません。
夏は【やっぱり】〈そうめん〉ですよね。
少し【冷まし】てから切ってください。
【材料】はたったこれだけです。
辛いのが【苦手】な方は、入れなくても大丈夫です。
今日は朝から【ずっと】掃除してました。
【最近】ちょっと〈寝不足〉なんですよ。
【駅前】に新しいパン屋ができたので、行ってみます。
見てください、この【景色】！
【引っ越し】してから、もう半年〈たち〉ました。
〈天気予報〉だと雨なんですけど、【全然】降ってないです。
この服、【実は】〈古着〉なんです。
荷物が重すぎて、もう【無理】。
ちょっと道に【迷っ】ちゃいました。
電車、めちゃくちゃ【混ん】でます。
× 明日は五時に起きなきゃいけないから、もう寝ます。
昨日買ったばかりなのに、もう【壊れ】た。
部屋が〈散らかっ〉てるので、【片づけ】ます。
【久しぶり】に〈実家〉に帰ってきました。
この〈カフェ〉、【ずっと】来たかったんです。
【予約】しないと入れないらしいです。
【お土産】は何がいいかな。
めっちゃ【緊張】してきた。
猫が【ずっと】窓の外を見てる。
洗濯物が〈全然〉【乾か】ないんです。
今月は〈電気代〉が高くて、【びっくり】しました。
ちょっと【休憩】しましょう。
【やっと】着いたー！
今週末は友達と〈キャンプ〉に行く【予定】です。
＝ 財布忘れたかも。
× この辺、夜は人が少なくて静かですね。
【電池】が切れそう。
もう【一泊】したいな。
【思っ】たより近かったです。
写真だと【伝わら】ないかもしれないけど、本当にきれい。
どうして【黙っ】てたの？
〈俺〉の【せい】だ。
お前には【関係】ないだろ。
もう【二度と】会わない。
【ずっと】待ってたんだよ。
【信じ】てたのに。
＝ 頼むから、行かないで。
【約束】したよね？
【嘘つき】！
〈あいつ〉、まだ【諦め】てないぞ。
ごめん、【急に】仕事が入っちゃって。
【犯人】はこの中にいる。
お母さんには【内緒】だよ。
誰にも言わないって【約束】して。
私、会社を【辞める】ことにした。
【泣く】なよ、〈みっともない〉。
全部あなたの【ため】にやったのよ。
【逃げろ】！
＝ おはよう。
＝ はい。
いや、〈別に〉【怒っ】てないけど。
二人とも、【落ち着い】て。
〈命〉だけは【助け】てください。
あの日から、何も【変わっ】てない。
〈君〉が【無事】でよかった。
もう遅いんだよ、【何もかも】。
【彼女】、来月結婚するんだって。
＝ 話があるんだけど、今いい？
【心配】しなくていいから。
【証拠】はあるのか？
【責任】は〈俺〉が取る。
【なんで】教えて〈くれ〉なかったの？
【正直】に言ってくれ。
【気】を〈つけ〉てね。
【夢】だったのか。
〈お前〉、【最低】だな。
死ぬかと【思っ】た。
＝ 先生、もう時間がありません。
父は三年前に【亡くなり】ました。
【警察】を呼びますよ。
お【久しぶり】です。
【いい加減】にしろ！
それ、【どういう】意味？
一人で【抱え込ま】ないで。
＝ ちょっと、聞いてる？
〈やばい〉、【敵】が来た！
うわ、【負け】た。
これ、【どうやって】使うの？
もう【一回】だけやらせて。
右から二人来てる、【気】を〈つけ〉て！
【勝っ】たー！
＝ ここ、難しすぎない？
〈体力〉が【足り】ない。
待って待って、【落ちる】！
〈攻撃〉が〈全然〉【当たら】ないんだけど。
【セーブ】するの忘れてた。
＝ 隠れて隠れて！
＝ 今のは危なかった。
新しい【武器】を手に入れました。
【ラスボス】、強すぎるって。
みんな、【応援】ありがとう！
〈音〉、【聞こえ】てますか？
【画面】がちょっと暗いかな。
【とりあえず】、こっちに行ってみよう。
あ、【コメント】読みますね。
この【扉】、鍵がかかってる。
誰か【助け】てー！
一番上まで【登っ】たら〈勝ち〉です。
【残り】時間、あと十秒！
【惜しい】！
＝ 何これ、怖い怖い。
【逃げ道】がない。
〈さっき〉の〈場所〉に【戻り】ます。
〈アイテム〉を【拾っ】てから〈進も〉う。
それ、【ずるく】ない？
昨夜、東京都内で【火事】がありました。
【けが】をした人はいませんでした。
【台風】が九州に〈近づい〉ています。
〈政府〉は新しい〈計画〉を【発表】しました。
〈円安〉の【影響】で、〈物価〉が上がっています。
電車は一時間ほど【遅れ】て〈運転〉しています。
警察は〈詳しい〉【原因】を〈調べ〉ています。
明日は【全国】的に晴れるでしょう。
来年の春から【値上げ】されることになりました。
〈市長〉が【辞任】しました。
〈熱中症〉に【注意】してください。
この【事故】で三人が病院に〈運ば〉れました。
〈大雨〉の【恐れ】があります。
【選手】たちは〈笑顔〉で〈帰国〉しました。
〈観光客〉が【増え】ています。
【投票】は今日の午後八時までです。
【津波】の〈心配〉はありません。
新しい駅の【工事】が始まりました。
【被害】は広い〈範囲〉に及んでいます。
〈会場〉には多くの〈ファン〉が【集まり】ました。
この仕事を始めた【きっかけ】は何ですか。
子供の〈頃〉から絵を【描く】のが好きでした。
〈正直〉、【最初】は〈つらかっ〉たです。
【諦め】なくてよかったなと〈思い〉ます。
家族には〈すごく〉【感謝】しています。
自分らしく【生き】たいんです。
× えっと、そうですね、難しい質問ですね。
毎日練習するしかないと【思っ】てました。
【失敗】は〈怖く〉ないです。
次の【目標】を教えてください。
〈海外〉で働いた【経験】があります。
一番大変だったのは、言葉の【壁】ですね。
若い人たちに【伝え】たいことは何ですか。
私も【昔】はそうでした。
【やる気】がなくなる時もありますよ。
【準備】には三か月かかりました。
〈いろんな〉【意見】があっていいと思うんです。
お客さんの〈反応〉が【楽しみ】です。
彼とは〈高校〉の【同級生】なんです。
【実際】にやってみないとわからないですよね。
【夢】を〈叶える〉ために東京に来ました。
【体調】を〈崩し〉たこともありました。
みんなで【力】を〈合わせ〉ました。
〈年齢〉は【関係】ないと思います。
本当に【運】がよかったんです。
【むかしむかし】、あるところに、おじいさんがいました。
〈くま〉さんは【森】へ出かけました。
＝ いっしょにあそぼう！
おなか【すい】たー。
＝ 空を飛べたらいいのになあ。
【魔法使い】になりたい！
ぼく、もう【泣か】ないよ。
お星さまが〈きらきら〉【光っ】てる。
そんなこと言っちゃ【だめ】だよ。
＝ いい子にしてた？
今日は日本の【歴史】についてお話しします。
この【図】を見るとよくわかります。
【例えば】、水は百度で〈沸騰〉します。
【理由】は三つあります。
＝ ここがテストに出ますよ。
平安〈時代〉には紙がとても【貴重】でした。
〈つまり〉、〈需要〉が【減っ】たということです。
皆さんはどう【考え】ますか。
まず【画面】の右上を〈クリック〉してください。
〈パスワード〉は【絶対】に人に教えないでください。
【設定】を〈変える〉だけで、電池が長持ちします。
【比べ】てみると、〈違い〉が〈はっきり〉します。
【間違え】ても〈気〉にしないでください。
この漢字は、【音読み】が二つあります。
× それでは、また来週お会いしましょう。
`
  .trim()
  .split('\n');

// ------------------------------------------------------------------ the app's own dictionary

/** Every declaration of the app's authored files by name, as text. */
function declarations() {
  const found = new Map();
  const modules = readdirSync(join(CORRIDOR, 'modules')).filter((name) => name.endsWith('.mjs'));
  for (const path of ['corridor.js', ...modules.map((name) => `modules/${name}`)]) {
    const source = readFileSync(join(CORRIDOR, path), 'utf8');
    for (let node of parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
      if (node.type === 'ExportNamedDeclaration' && node.declaration) node = node.declaration;
      if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration')
        found.set(node.id.name, source.slice(node.start, node.end));
      if (node.type === 'VariableDeclaration')
        for (const { id, init } of node.declarations)
          if (id.type === 'Identifier')
            found.set(id.name, init ? source.slice(init.start, init.end) : 'undefined');
    }
  }
  return found;
}

/** The app's functions, each lifted when it is first asked for. What is handed in stands in its place. */
function lifted(given) {
  const authored = declarations();
  const made = new Map(Object.entries(given));
  const scope = new Proxy(
    {},
    {
      has: (_, name) => made.has(name) || authored.has(name),
      set: (_, name, next) => (made.set(name, next), true),
      get(_, name) {
        if (typeof name === 'symbol') return undefined;
        if (!made.has(name)) {
          assert.ok(authored.has(name), `the app declares no ${name}`);
          made.set(
            name,
            new Function('app', `with (app) { return (${authored.get(name)}\n); }`)(scope),
          );
        }
        return made.get(name);
      },
    },
  );
  return scope;
}

const file = (path) => JSON.parse(readFileSync(join(CORRIDOR, 'data/share_alike', path), 'utf8'));
const S = {};
const NOBODY = {
  taken: [],
  lists: {},
  srs: {},
  revlog: [],
  obslog: [],
  suspended: {},
  met: null,
  deepWords: {},
};
const D = {
  dict: file('dict.json').words,
  words: file('words.json').words,
  kanji: {},
  passages: [],
};
let app;
let handed;
let level = null;
let model = { nodes: {} };

function learner(record) {
  for (const key of Object.keys(S)) delete S[key];
  Object.assign(S, structuredClone(NOBODY), record);
}

before(() => {
  const rows = new Map();
  for (const row of file('dict-v2/index.json').entries)
    for (const form of new Set([row[1], ...row[4], ...row[5]]))
      rows.set(form, [...(rows.get(form) ?? []), row]);
  Object.assign(D, {
    annotationNameReadings: {},
    dictionaryState: 'ready',
    dictionaryIndex: { entries: [] },
    dictionaryByForm: new Map(),
    dictionaryBySeq: new Map(),
    dictionaryCompleteForms: new Set(),
  });
  app = lifted({
    S,
    D,
    document: {},
    window: {},
    localStorage: { getItem: () => null },
    depthRetrievability: ({ last_review: last, stability }, now) =>
      0.9 ** ((now - last) / DAY / stability),
  });
  const own = app.dictionaryRowsForForm;
  // The worker that looks a form up in the whole dictionary answers at once here.
  app.dictionaryRowsForForm = (form) => {
    const key = String(form || '');
    if (D.dictionaryCompleteForms.has(key)) return D.dictionaryByForm.get(key);
    D.dictionaryIndex = { entries: rows.get(key) ?? [] };
    const found = own(key);
    for (const row of found) app.cacheDictionaryRow(row);
    return found;
  };
  app.ensureDictionaryRowsForForm = async (form) => app.dictionaryRowsForForm(form);
  const names = [
    'lookup',
    'jaGroupSegments',
    'phoneticAnnotationRanges',
    'japaneseLookupRecord',
    'dictionaryRowsForForm',
    'wordDepth',
  ];
  handed = {
    S,
    D,
    ...Object.fromEntries(names.map((name) => [name, app[name]])),
    ensureJapaneseLookupRows: (...given) => app.ensureJapaneseLookupRows(...given),
    ensureDictionaryRowsForForm: async (form) => app.dictionaryRowsForForm(form),
    learnerModel: () => model,
    learnerLevel: () => level,
  };
  handIn(handed);
  learner({});
});
const first = (id) => /^N?5$/u.test(D.words[id]?.jlpt ?? '') || D.dict[id]?.jlpt === 'N5';
const listedFirst = ({ id }) => first(id) || first(D.dict[id]?.alt);
/** wordsIn for the learner of MARKS. */
const wordsFor = (text) =>
  known
    .wordsIn(text)
    .map((word) => ({ ...word, known: word.kind === 'word' && listedFirst(word) }));
const gapOf = (text, more) => {
  const gap = known.gapIn(text, wordsFor(text), more);
  return gap && { ...gap, text: text.slice(gap.start, gap.end) };
};

// ------------------------------------------------------------------ the gap

const bare = (text) => text.replace(/[【】〈〉]/gu, '');
function marked(mark) {
  const sign = /^[×＝]/u.exec(mark)?.[0] ?? null;
  const body = mark.replace(/^[×＝] /u, '');
  const words = (open, shut) =>
    [...body.matchAll(new RegExp(`${open}([^${shut}]+)${shut}`, 'gu'))].map(
      ({ 1: text, index }) => {
        const start = bare(body.slice(0, index)).length;
        return { text, start, end: start + text.length };
      },
    );
  return { sign, text: bare(body), gap: words('【', '】')[0], others: words('〈', '〉') };
}

test('200 sentences: where a good teacher would leave the gap, and how often the app does', async () => {
  await known.readyFor(MARKS.map((mark) => marked(mark).text)); // as gapFor does first
  const met = { same: 0, cut: 0, second: 0, other: 0 };
  const over = (a, b) => a.start < b.end && a.end > b.start;
  for (const mark of MARKS) {
    const { sign, text, gap, others } = marked(mark);
    const mine = gapOf(text);
    const whole = !mine ? '×' : mine.by === 'whole' ? '＝' : null;
    // 逃げろ！ is one word: the gap and the whole phrase are the same there
    if (gap && mine?.start === gap.start && mine.end === gap.end) met.same += 1;
    else if (sign || whole) met[sign === whole ? 'same' : 'other'] += 1;
    else if (over(mine, gap)) met.cut += 1;
    else met[others.some((one) => over(mine, one)) ? 'second' : 'other'] += 1;
  }
  console.log(
    `of ${MARKS.length}: the same word ${met.same}, cut otherwise ${met.cut}, the second word ${met.second}, another ${met.other}`,
  );
  assert.equal(MARKS.length, 200);
  assert.ok(met.same >= 157, `${met.same} met`);
  assert.ok(met.other <= 21, `${met.other} missed`);
});

test('no gap gives its answer away: not in the sentence, not in its reading, not in English', () => {
  for (const mark of MARKS) {
    const { text } = marked(mark);
    const gap = gapOf(text);
    if (!gap || gap.by === 'whole') continue;
    const rest = `${text.slice(0, gap.start)}\n${text.slice(gap.end)}`;
    const word = wordsFor(text).find(({ at }) => at === gap.start);
    assert.ok(!rest.includes(gap.text), mark);
    assert.ok(!word.reading || word.reading.length < 2 || !rest.includes(word.reading), mark);
  }
  const asks = (text) => gapOf(text)?.text;
  assert.equal(asks('明日の予約を買います'), '予約');
  assert.notEqual(asks('予約、明日の予約を買います'), '予約', 'said twice');
  assert.equal(
    asks('予約（よやく）を買います'),
    '予約',
    'the card hides the reading behind a word with the word',
  );
  assert.notEqual(
    asks('予約を買って、予定（よやく）'),
    '予約',
    'the same reading behind another word',
  );
  assert.notEqual(asks('予約を買って、よやくを見せます'), '予約', 'its reading stands elsewhere');
  assert.notEqual(asks('予約 a reservation を買います'), '予約', 'in English');
  assert.equal(asks('予約 a reserve を買います'), '予約', 'another English word');
});

test('the word he touched comes first, and one that stands there twice can’t be asked for', () => {
  const touched = (text, word) => gapOf(text, { touched: word })?.text;
  assert.equal(touched('明日の予約を買います', '買い'), '買い');
  assert.equal(touched('水を一杯ください', '水'), '水');
  assert.equal(touched('予約、明日の予約と改札の話', '予約'), '改札');
  assert.equal(touched('明日の予約を買います', '電車'), '予約', 'a word of another line');
});

test('worthMost: no word he knows, no name, no particle; of several the one that is used most', () => {
  const word = (id, more) => ({
    id,
    kind: 'word',
    known: false,
    level: null,
    common: false,
    ...more,
  });
  const best = (...words) => known.worthMost(words)?.id ?? null;
  assert.equal(best(), null);
  assert.equal(
    best(word('a', { known: true }), word('b', { kind: 'name' }), word('c', { kind: 'small' })),
    null,
  );
  assert.equal(
    best(word('rare'), word('listed', { level: 1 }), word('common', { common: true })),
    'listed',
  );
  assert.equal(
    best(word('N3', { level: 3 }), word('N4', { level: 4 }), word('N1', { level: 1 })),
    'N4',
  );
  assert.equal(best(word('first', { level: 2 }), word('second', { level: 2 })), 'first');
  assert.equal(best(word('する', { level: 5 }), word('窓', { level: 3 })), '窓');
  assert.equal(best(word('する', { level: 5 })), null);
  const words = [word('N4', { level: 4 }), word('N2', { level: 2 })];
  assert.equal(known.worthMost(words, { level: 2 }).id, 'N2', 'he says he is past N4');
});

test('names, particles and endings are no words to ask for', () => {
  const kinds = (text) =>
    Object.fromEntries(known.wordsIn(text).map(({ text: one, kind }) => [one, kind]));
  const at = kinds('田中さんは東京で猫を見ました');
  assert.deepEqual(
    [at.東京, at.猫, at.は, at.で, at.を],
    ['name', 'word', 'small', 'small', 'small'],
  );
  assert.notEqual(at.田中, 'word');
  // every particle the app teaches, behind a word
  for (const one of app.japaneseLookupParticles())
    assert.ok(
      !Object.entries(kinds(`猫${one}`)).some(([text, kind]) => text !== '猫' && kind === 'word'),
      one,
    );
});

// ------------------------------------------------------------------ what he knows

const DAY = 86_400_000;
/** What `work` finds when the dictionary answers like this, and has given no row before. */
async function dictionaryAnswers(how, work) {
  const { ensureJapaneseLookupRows, ensureDictionaryRowsForForm } = handed;
  const { dictionaryCompleteForms } = D;
  D.dictionaryCompleteForms = new Set();
  Object.assign(handed, { ensureJapaneseLookupRows: how, ensureDictionaryRowsForForm: how });
  await work();
  Object.assign(handed, { ensureJapaneseLookupRows, ensureDictionaryRowsForForm });
  D.dictionaryCompleteForms = dictionaryCompleteForms;
}
const silent = () => new Promise(() => {});
const noDictionary = () => Promise.reject(new Error('no dictionary'));
const metKey = (word) => app.encounterKey(app.encounterIdentity({ t: 'word', ...word }));
/** He looked this word up on so many days, and what he said of it. */
const met = (word, said = null, days = 1) => ({
  version: 1,
  entries: {
    [metKey(word)]: {
      first: 20000,
      last: 20001,
      days,
      ...(said && { said: { value: said, at: 1, cursor: 0 } }),
    },
  },
});
const wordIn = (text, id) => known.wordsIn(text).find((word) => word.id === id);
/** A card of this word as the app's door keeps it and the study engine leaves it. */
const card = ({ id, seq, reading }, stability, ago = 1) => ({
  taken: [
    {
      t: 'word',
      id,
      label: id,
      ...(seq && { entrySeq: seq, cueReading: reading }),
      ts: 1,
      started: 1,
    },
  ],
  srs: {
    [`word:${id}`]: {
      due: Date.now() + DAY,
      stability,
      difficulty: 5,
      elapsed_days: 1,
      scheduled_days: 2,
      reps: 4,
      lapses: 0,
      state: 2,
      last_review: Date.now() - ago * DAY,
    },
  },
});

test('known is what he recalls now, what he says he knows, and what he never missed twice; nothing else', async () => {
  const word = wordIn('明日の予約を買います', '予約');
  const is = (record, nodes = {}, one = word) => {
    learner(record);
    return known.knows(one, { model: { nodes } });
  };
  assert.equal(is({}), false, 'never met');
  assert.equal(is({ met: met(word, null, 9) }), false, 'looked up on nine days');
  assert.equal(is({ taken: card(word, 1).taken }), false, 'kept, not begun');
  assert.equal(is(card(word, 3)), false, 'answered, and not yet firm');
  assert.equal(is(card(word, 10)), true, 'recalled');
  assert.equal(is(card(word, 10, 300)), false, 'recalled long ago');
  assert.equal(is({ met: met(word, 'known') }), true, 'he says so');
  assert.equal(is({ ...card(word, 40), met: met(word, 'not-yet') }), false, 'he says “not yet”');
  const asked = (seen, right, kinds = { dojo: 2 }) => ({
    'word:予約': { seen, right, measured: seen, kinds },
  });
  assert.equal(is({}, asked(1, 1)), false);
  assert.equal(is({}, asked(2, 2)), true);
  assert.equal(is({}, asked(3, 2)), false);
  assert.equal(
    is({}, asked(2, 2, { review: 2 })),
    false,
    'the schedule speaks through the card alone',
  );
  await known.readyFor(['人が多いです']);
  const person = wordIn('人が多いです', '人');
  assert.deepEqual([person.reading, person.kind], ['ひと', 'word'], 'no -jin when it stands alone');
  assert.equal(is(card(person, 10), {}, person), true);
  assert.equal(
    is(card({ id: '人' }, 10), {}, person),
    true,
    'kept by the app’s own door, which has it as じん',
  );
  learner({});
});

test('gapFor asks the app as it stands: his own words, his level, and a dictionary that stays silent', async () => {
  const text = '予約の時間に、改札の前で経験を話す';
  const gap = async () => {
    const found = await known.gapFor(text);
    return text.slice(found.gap.start, found.gap.end);
  };
  learner({ met: met(wordIn(text, '時間'), 'known') });
  assert.equal(await gap(), '前', 'the first list first');
  const words = ['前', '話す', '時間'].map((id) => met(wordIn(text, id), 'known').entries);
  const first = { version: 1, entries: Object.assign({}, ...words) };
  learner({ met: first });
  assert.equal(await gap(), '予約');
  level = 'N3';
  assert.equal(await gap(), '改札', 'he is past the list of 予約');
  level = null;
  learner({ met: first, ...card(wordIn(text, '予約'), 10) });
  assert.equal(await gap(), '経験');
  await dictionaryAnswers(silent, async () => {
    const from = Date.now();
    assert.equal(await gap(), '経験');
    assert.ok(Date.now() - from < 3_000, 'two seconds, no longer');
  });
});

// ------------------------------------------------------------------ the share of a film

// Three little films of 30 sentences, counted by hand on 1 January 2027 before the function was asked, and never changed
// since. Behind each sentence the words that are new in it. Names, particles, endings, greetings and helpers after て are
// out; a line in brackets is a sound, one between notes is sung.
const COUNTED = `
film 1 · 46 words, 12 known
朝です。 | 朝
田中さんは起きました。 | 起きる
窓を開けます。 | 窓 開ける
空が青いです。 | 空 青い
鳥が鳴いています。 | 鳥 鳴く
水を飲みます。 | 水 飲む
冷たい水です。 | 冷たい
パンを焼きます。 | パン 焼く
卵も焼きました。 | 卵
コーヒーを飲んで、新聞を読みます。 | コーヒー 新聞 読む
新聞は重いです。 | 重い
猫が来ました。 | 猫 来る
猫は魚を食べます。 | 魚 食べる
田中さんはパンを食べました。 |
皿を洗います。 | 皿 洗う
手も洗いました。 | 手
シャツを着ます。 | シャツ 着る
靴を履きます。 | 靴 履く
靴が古いです。 | 古い
新しい靴を買いたい。 | 新しい 買う
鍵を忘れました。 | 鍵 忘れる
部屋に戻ります。 | 部屋 戻る
鍵は机の上です。 | 机 上
電話が鳴りました。 | 電話 鳴る
母からです。 | 母
母は元気です。 | 元気
バスが来ます。 | バス
田中さんは走りました。 | 走る
バスに乗ります。 | 乗る
窓から空を見ます。 | 見る
film 2 · 54 words, 9 known
東京に着きました。 | 着く
駅は大きいです。 | 駅 大きい
人が多いです。 | 人 多い
地図を見ます。 | 地図 見る
出口はどこですか。 | 出口 どこ
右です。 | 右
いいえ、左です。 | 左
切符を買います。 | 切符 買う
機械が壊れています。 | 機械 壊れる
駅員を呼びます。 | 駅員 呼ぶ
駅員は親切です。 | 親切
電車は速いです。 | 電車 速い
席に座ります。 | 席 座る
荷物が重いです。 | 荷物 重い
荷物を棚に置きます。 | 棚 置く
隣の人は寝ています。 | 隣 寝る
本を読んでいる人もいます。 | 本 読む いる
窓の外は雪です。 | 窓 外 雪
雪が降っています。 | 降る
寒いですね。 | 寒い
お茶を飲みました。 | お茶 飲む
熱いお茶でした。 | 熱い
京都に着きます。 |
駅で友達が待っています。 | 友達 待つ
友達は背が高いです。 | 背 高い
一緒に歩きます。 | 一緒 歩く
橋を渡りました。 | 橋 渡る
川が静かです。 | 川 静か
小さい店に入ります。 | 小さい 店 入る
店はもう閉まっています。 | もう 閉まる
film 3 · 45 words, 10 known
おはよう。 |
昨日、映画を見た？ | 昨日 映画 見る
うん、見たよ。 |
とても面白かった。 | とても 面白い
（笑い） | (a sound)
音楽もよかったね。 | 音楽 いい
でも、少し長かった。 | 少し 長い
私は途中で眠くなった。 | 私 途中 眠い なる
え、本当？ | 本当
コーヒーを飲めばよかった。 | コーヒー 飲む
次は何を見る？ | 次 何
怖い映画は嫌いだ。 | 怖い 嫌い
じゃあ、古い映画は？ | 古い
いいね。 |
土曜日は暇？ | 土曜日 暇
土曜日は仕事だ。 | 仕事
日曜日なら空いてる。 | 日曜日 空く
じゃあ、日曜日に会おう。 | 会う
どこで会う？ | どこ
駅の前はどう？ | 駅 前 どう
わかった。 | わかる
昼でいい？ | 昼
遅れないでね。 | 遅れる
君こそ、いつも遅いよ。 | 君 いつも 遅い
ごめん、ごめん。 |
切符は私が買う。 | 切符 買う
ありがとう。 |
♪春が来た♪ | 春 来る (a song)
変な歌だな。 | 変 歌
また明日。 | また 明日
`
  .trim()
  .split(/^film \d · /mu)
  .filter(Boolean)
  .map((film) => {
    const [head, ...rows] = film.trim().split('\n');
    const [all, sure] = head.match(/\d+/gu).map(Number);
    const words = rows.flatMap((row) =>
      row.split('|')[1].split('(')[0].trim().split(' ').filter(Boolean),
    );
    const lines = rows.map((row, i) => {
      const text = row.split('|')[0].trim();
      const kind = row.includes('a sound') ? 'sound' : row.includes('a song') ? 'song' : 'speech';
      return { kind, text, fromMs: i * 4000, toMs: i * 4000 + 3000 };
    });
    return { all, known: sure, words, lines };
  });
const RECALLED = '朝 窓 水 飲む パン 猫 来る 食べる 駅 人'.split(' ');
const SAID = '見る 買う 電車 本 読む 映画'.split(' ');
const ASKED = '私 コーヒー 明日 仕事'.split(' ');

/** The learner of COUNTED: 20 words he knows, one way or another, and three he only seems to know. */
function readerOfFilms() {
  const all = new Map(
    COUNTED.flatMap(({ lines }) => lines.flatMap(({ text }) => known.wordsIn(text))).map((word) => [
      word.id,
      word,
    ]),
  );
  const word = (id) => all.get(id) ?? assert.fail(`${id} isn't said`);
  const cards = [...RECALLED.map((id) => card(word(id), 20)), card(word('新聞'), 2)];
  const said = [
    ...SAID.map((id) => met(word(id), 'known')),
    met(word('靴'), null, 5),
    met(word('空'), 'not-yet', 1),
  ];
  learner({
    taken: cards.flatMap(({ taken }) => taken),
    srs: Object.assign({}, ...cards.map(({ srs }) => srs)),
    met: { version: 1, entries: Object.assign({}, ...said.map(({ entries }) => entries)) },
  });
  const twice = { seen: 2, right: 2, measured: 2, kinds: { lesson: 2 } };
  model = { nodes: Object.fromEntries([...ASKED, '空'].map((id) => [`word:${id}`, twice])) };
}

test('three little films counted by hand: every word once, and how many of them he knows', async () => {
  await known.readyFor(COUNTED.flatMap(({ lines }) => lines.map(({ text }) => text)));
  readerOfFilms();
  for (const [k, { lines, words, all, known: sure }] of COUNTED.entries()) {
    assert.equal(lines.length, 30);
    assert.equal(new Set(words).size, all, 'the hand count holds');
    const asked = new Set([...RECALLED, ...SAID, ...ASKED]);
    assert.equal(words.filter((word) => asked.has(word)).length, sure, 'the hand count holds');
    assert.deepEqual(await known.shareOf(lines), { known: sure, all }, `film ${k + 1}`);
    const mine = new Set(
      lines
        .filter(({ kind }) => kind !== 'sound')
        .flatMap(({ text }) =>
          known
            .wordsIn(text)
            .filter(({ kind }) => kind === 'word')
            .map(({ id }) => id),
        ),
    );
    const same = { 一緒: '一緒に', いる: '居る' }; // the headwords the dictionary has for the two
    assert.deepEqual(
      words.filter((word) => !mine.has(same[word] ?? word)),
      [],
    );
  }
  model = { nodes: {} };
});

test('a share stands until what he knows changes, and isn’t said where it can’t be counted', async () => {
  readerOfFilms();
  const { lines, known: sure, all } = COUNTED[0];
  const own = lines.slice();
  let asked = 0;
  const { learnerModel } = handed;
  handed.learnerModel = () => ((asked += 1), model);
  await known.shareOf(own);
  await known.shareOf(own);
  assert.equal(asked, 1, 'counted once');
  const word = known.wordsIn('皿を洗います。')[0];
  S.met = { ...S.met, entries: { ...S.met.entries, ...met(word, 'known').entries } };
  assert.deepEqual(await known.shareOf(own), { known: sure + 1, all });
  assert.equal(asked, 2);
  handed.learnerModel = learnerModel;
  assert.equal(await known.shareOf([]), null);
  assert.equal(await known.shareOf([{ kind: 'sound', text: '拍手', fromMs: 0, toMs: 1 }]), null);
  const other = lines.slice();
  await dictionaryAnswers(noDictionary, async () =>
    assert.equal(await known.shareOf(other), null, 'no dictionary, no number'),
  );
  assert.deepEqual(
    await known.shareOf(other),
    { known: sure + 1, all },
    'asked again when it is back',
  );
  model = { nodes: {} };
});

test('newIn: the words of a line he doesn’t know yet, and only where the app has a ground for it', async () => {
  const text = '東京で予約を三つ買って、豆乳もある';
  const marks = async () =>
    (await known.newIn(text))?.map(({ at, end }) => text.slice(at, end)) ?? null;
  await known.readyFor([text]);
  const reserved = wordIn(text, '予約');
  const bought = wordIn(text, '買う');
  learner({});
  assert.deepEqual(await marks(), [], 'no level and no trace: nobody knows, and nothing is marked');
  learner({ met: met(reserved, null, 1) });
  assert.deepEqual(await marks(), ['予約'], 'met, and not known yet');
  learner(card(reserved, 10));
  assert.deepEqual(await marks(), [], 'recalled');
  learner({ met: met(bought, 'not-yet') });
  assert.deepEqual(await marks(), ['買っ'], 'he says “not yet”');
  learner({});
  level = 'N4';
  const all = await marks();
  assert.ok(all.includes('予約') && all.includes('豆乳'), String(all));
  assert.ok(!all.includes('買っ'), 'below the level he has chosen');
  for (const never of ['東京', 'ある', 'で', 'を'])
    assert.ok(!all.some((one) => one === never), `never ${never}`);
  const { learnerModel } = handed;
  let asked = 0;
  handed.learnerModel = () => ((asked += 1), model);
  learner(card(reserved, 10));
  for (let i = 0; i < 5; i += 1) assert.ok(!(await marks()).includes('予約'));
  assert.equal(asked, 1, 'his answers are gone through once, until one is added');
  handed.learnerModel = learnerModel;
  await dictionaryAnswers(noDictionary, async () =>
    assert.equal(await marks(), null, 'no dictionary, no mark'),
  );
  level = null;
  learner({});
});

test('todayIn: those of today’s words that are said, with the second of the first sentence', async () => {
  const { lines } = COUNTED[0];
  const today = ['靴', '電車', '鍵', '水'].map((id) => ({ id }));
  assert.deepEqual(await known.todayIn(lines, today), [
    { word: { id: '水' }, fromMs: 20_000 },
    { word: { id: '靴' }, fromMs: 68_000 },
    { word: { id: '鍵' }, fromMs: 80_000 },
  ]);
});

test('200 sentences in under 400 ms, and the page gets its turn in between', async () => {
  learner({});
  const lines = MARKS.map((mark, i) => ({
    kind: 'speech',
    text: marked(mark).text,
    fromMs: i * 3000,
    toMs: i * 3000 + 2000,
  }));
  let turns = 0;
  const other = setInterval(() => (turns += 1), 1);
  const from = process.cpuUsage(); // the processor's own time: another program's load is not ours
  const share = await known.shareOf(lines);
  const { user, system } = process.cpuUsage(from);
  clearInterval(other);
  const took = (user + system) / 1000;
  console.log(
    `a film of 200 sentences: ${share.all} words, ${Math.round(took)} ms, the page had ${turns} turns`,
  );
  assert.ok(share.all > 400);
  assert.ok(took < 400, `${took} ms`);
  assert.ok(turns > 3, `${turns} turns`);
});
