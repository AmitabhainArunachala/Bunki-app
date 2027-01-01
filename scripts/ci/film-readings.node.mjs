// The film's sentence, word by word, without a browser: which entry each word opens and the readings over it. The app's own
// functions, lifted by name out of corridor.js and modules/, over its real dictionary, draw on a small page of their own.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { readAuthoredCorridor } from '../../prototypes/corridor/tools/authored-corridor-source.mjs';
import { handIn, lineReadings } from '../../prototypes/corridor/modules/line-readings.mjs';
import { handIn as handToRoom } from '../../prototypes/corridor/modules/rooms/films/film-keep.mjs';
import {
  gapFor,
  newIn,
  wordsIn,
} from '../../prototypes/corridor/modules/rooms/films/film-known.mjs';
import {
  markDoors,
  readAhead,
  readingsOver,
  readingsSoon,
} from '../../prototypes/corridor/modules/rooms/films/film-readings.mjs';

const CORRIDOR = fileURLToPath(new URL('../../prototypes/corridor/', import.meta.url));
const authored = (path) => readFileSync(join(CORRIDOR, path), 'utf8');
/** What line-readings.mjs asks the app for. */
const ASKED = [
  ...new Set(
    [...authored('modules/line-readings.mjs').matchAll(/\bapp\.(\w+)/gu)].map(([, name]) => name),
  ),
];

// 〔〕 the reading that must stand over the kanji before it; a kanji without one must stay without: it is said two ways.
const SAID = `
お母〔かあ〕さん、もう全部〔ぜんぶ〕食〔た〕べちゃったの？
弱火で十分くらい煮〔に〕ます。
それだけで十分〔じゅうぶん〕です。
上手〔うま〕くいった？
下手に出〔で〕るな。
ビールを八本〔はっぽん〕くれ。
上田が来〔き〕た。
今日〔きょう〕は早〔はや〕く帰〔かえ〕ってきてね。
一人〔ひとり〕で大丈夫〔だいじょうぶ〕？
三時〔さんじ〕に駅前〔えきまえ〕で待〔ま〕ってるから。
その人〔ひと〕の方〔ほう〕がいいって、先生〔せんせい〕が言〔い〕ってた。
お茶〔ちゃ〕を入〔い〕れて。
予約〔よやく〕しないと入れないよ。
道〔みち〕を通った。
明日、家に行〔い〕っていい？
今日の話〔はなし〕、聞〔き〕いた？
五分だけ待〔ま〕って。
絵〔え〕を描〔か〕くのが好〔す〕き。
君〔きみ〕を信〔しん〕じてる。
何〔なん〕だよ、それ。
何〔なに〕言〔い〕ってるの？
ビールは何本いる？
何〔なに〕も見〔み〕てない。
総理大臣〔そうりだいじん〕が来〔き〕ます。
誕生日〔たんじょうび〕おめでとう。
買〔か〕い物〔もの〕に行〔い〕こう。
水〔みず〕、飲〔の〕む？
年〔とし〕を取〔と〕ったな。
十年〔じゅうねん〕前〔まえ〕のことだ。
勉強中〔べんきょうちゅう〕なんだ。
彼〔かれ〕が来〔こ〕ないなら、私〔わたし〕も行〔い〕かない。
不足〔ふそく〕している。
味見〔あじみ〕してみましょうか。
毒見〔どくみ〕してくれ。
雨〔あめ〕の降〔ふ〕り方〔かた〕が変〔か〕わった。
雨〔あめ〕が降〔ふ〕り出〔だ〕した。
その後どうなった？
二〔に〕、三日待〔ま〕って。
金〔かね〕が無〔な〕かった。
誰〔だれ〕も来えへん。
腰〔こし〕が痛うてな。
`
  .trim()
  .split('\n');
const bare = (line) => line.replace(/〔[^〕]*〕/gu, '');

// A line | the door that must stand in it > the entry it must open, with its reading. > – : the app's dictionary doesn't
// have the word, so the door opens none.
const OPENS = `
もう全部食べちゃったの？ | 全部>全部:ぜんぶ 食べちゃった>食べる:たべる の>の
行かなきゃ。 | 行かなきゃ>行く:いく
何してんの？ | 何>何:なに してん>する:する の>の
その話はやめてくれ。 | 話>話:はなし は>は やめてくれ>やめる
知らないんだけど。 | 知らない>知る:しる んだ>んだ けど>けど
土曜、空いてる？ | 空いてる>空く:あく
腹が空いた。 | 腹>腹:はら 空いた>空く:すく
弁当いらないから。 | いらない>要る:いる から>から
遅くなってすみません。 | 遅く>遅い:おそい なって>なる すみません>すみません
あれ買って。 | あれ>あれ 買って>買う:かう
落とし物のお知らせです。 | 落とし物>落とし物:おとしもの お知らせ>知らせ:しらせ
二時に会おう。 | 二時>二時:にじ 会おう>会う:あう
うるせえ、ほっとけ！ | うるせえ>うるさい ほっとけ>–
わしは知らん。 | わし>– 知らん>知る:しる
すまんが、荷物を持ってってくれ。 | すまん>すまん が>が 持ってってくれ>持つ:もつ
たかし君が来た。 | たかし>– 君>君:くん 来た>来る:くる
飲みに行かない？ | 飲み>飲む:のむ 行かない>行く:いく
お代官様、お許しを。 | お>お 代官>代官:だいかん 様>様:さま お許し>許し:ゆるし
お姉ちゃんに言うよ。 | お姉ちゃん>お姉さん:おねえさん 言う>言う:いう
また明日な。 | また>また な>な
好きなんでしょ？ | 好き>好き:すき な>だ ん>のだ でしょ>でしょう
証拠もねえのに疑うのか。 | ねえ>ない のに>のに 疑う>疑う:うたがう
自信を持て。 | 自信>自信:じしん 持て>持つ:もつ
食うものも無かった。 | もの>物:もの 無かった>無い:ない
孫を待っとるんじゃ。 | 待っとる>待つ:まつ んじゃ>のだ
円安が進み、株が下がった。 | 進み>進む:すすむ
こじ開けられていた。 | こじ開けられていた>こじ開ける:こじあける
閉店まであと十分です。 | 十分>十分:じゅっぷん
店がつぶれたらしい。 | つぶれた>潰れる らしい>らしい
けんじさん、まだ？ | けんじ>– さん>さん
ばあちゃんが倒れたって、本当なの？ | 倒れた>倒れる:たおれる って>って 本当>本当:ほんとう
泣いたって、だめだ。 | 泣いたって>泣く:なく
ママ、抱っこしてぇ。 | 抱っこ>抱っこ:だっこ してぇ>する
もう死にてえよ。 | 死にてえ>死ぬ:しぬ よ>よ
ガキみてえに泣くな。 | みてえ>みたい に>に
もっとまけてえや。 | まけて>負ける
鬼、決めね。 | 鬼>鬼:おに 決め>決める:きめる ね>ね
おもろいこと言うやんか。 | 言う>言う:いう やんか>やんか
忘れとってんから。 | 忘れとって>忘れる:わすれる ん>のだ から>から
もういいかい。まあだだよ。 | かい>かい まあ>まだ よ>よ
本を読んでいる人。 | 本>本:ほん 読んでいる>読む:よむ 人>人:ひと
背が高いね。 | 背>背:せ 高い>高い:たかい
絵を描くのが好き。 | 絵>絵:え 描く>描く:かく 好き>好き:すき
あの人は誰にも言わない。 | あの>あの 人>人:ひと 誰>誰:だれ に>に も>も 言わない>言う:いう
大きくなったね。 | 大きく>大きい:おおきい なった>なる
急に来たの。 | 急に>急に:きゅうに 来た>来る:くる
祖父は亡くなりました。 | 祖父>祖父:そふ 亡くなりました>亡くなる:なくなる
これ、どうやって使うの？ | これ>これ どうやって>どうやって 使う>使う:つかう
帰るしかない。 | 帰る>帰る:かえる しかない>しかない
何か分からないの？ | 何か>何か:なにか 分からない>分かる:わかる
早くしないと遅れる。 | 早く>早い:はやい しない>する と>と 遅れる>遅れる:おくれる
部屋を片づけます。 | 部屋>部屋:へや 片づけます>片づける:かたづける
答え合わせをしよう。 | 答え>答え:こたえ 合わせ>合わせ:あわせ しよう>する
味見してみましょうか。 | 味見>– してみましょう>する か>か
毒見してくれ。 | 毒見>– してくれ>する
その後どうなった？ | その後>その後:そのあと どう>どう なった>なる
`
  .trim()
  .split('\n')
  .map((row) => row.split(' | '));

// ------------------------------------------------------------------ a page with words on it

class Piece {
  constructor(tag, text = '') {
    Object.assign(this, { tag, nodeType: tag ? 1 : 3, data: text, childNodes: [], dataset: {} });
    Object.assign(this, { className: '', attributes: {}, listeners: [], isConnected: true });
    const has = (name) => this.className.split(' ').includes(name);
    const add = (name) => has(name) || (this.className += ` ${name}`);
    this.classList = { contains: has, add };
  }
  get tagName() {
    return this.tag?.toUpperCase();
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes.at(-1) ?? null;
  }
  get textContent() {
    return this.data + this.childNodes.map((child) => child.textContent).join('');
  }
  set textContent(text) {
    this.replaceChildren(new Piece('', text));
  }
  append(...nodes) {
    for (const node of nodes)
      if (typeof node === 'string') this.childNodes.push(new Piece('', node));
      else this.childNodes.push(...(node.tag === 'fragment' ? node.childNodes : [node]));
  }
  replaceChildren(...nodes) {
    this.childNodes = [];
    this.append(...nodes);
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
  }
  addEventListener(type, run) {
    this.listeners.push([type, run]);
  }
  querySelectorAll() {
    return [];
  }
  querySelector(asked) {
    assert.equal(asked, ':focus, .fr-touched, [data-ladder-rung]');
    const held = (door) =>
      door.held || door.dataset.ladderRung || door.classList.contains('fr-touched');
    return doorsIn(this).find(held) ?? null;
  }
  /** Where a letter stands is for the test to say: page.stands(letter's text node). */
  get ownerDocument() {
    let node;
    return {
      createRange: () => ({
        setStart: (at) => (node = at),
        setEnd() {},
        getBoundingClientRect: () => ({ left: 0, bottom: this.stands?.(node) ?? 0 }),
      }),
    };
  }
}
const all = (node, tag) =>
  node.childNodes.flatMap((child) => [...(child.tag === tag ? [child] : []), ...all(child, tag)]);
const doorsIn = (node) =>
  all(node, 'span').filter(({ classList }) => classList.contains('japanese-lookup-word'));
/** What is read on the page: a hidden reading in ‹›. */
const drawn = (node) =>
  node.tag === 'rt'
    ? node.className === 'hidden-rt'
      ? `‹${node.textContent}›`
      : `〔${node.textContent}〕`
    : node.data + node.childNodes.map(drawn).join('');
const withoutReadings = (node) =>
  node.tag === 'rt' ? '' : node.data + node.childNodes.map(withoutReadings).join('');

// ------------------------------------------------------------------ the app's own functions and dictionary

/** Each of the app's functions, lifted when it is first asked for. What is handed in stands in its place. */
function lifted(given) {
  const authored = new Map();
  const modules = readdirSync(join(CORRIDOR, 'modules')).filter((name) => name.endsWith('.mjs'));
  for (const path of ['corridor.js', ...modules.map((name) => `modules/${name}`)]) {
    const source = readFileSync(join(CORRIDOR, path), 'utf8');
    for (let node of parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
      if (node.type === 'ExportNamedDeclaration' && node.declaration) node = node.declaration;
      if (node.type === 'FunctionDeclaration')
        authored.set(node.id.name, source.slice(node.start, node.end));
      if (node.type === 'VariableDeclaration')
        for (const { id, init } of node.declarations)
          if (id.type === 'Identifier')
            authored.set(id.name, init ? source.slice(init.start, init.end) : 'undefined');
    }
  }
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
          const make = new Function('app', `with (app) { return (${authored.get(name)}\n); }`);
          made.set(name, make(scope));
        }
        return made.get(name);
      },
    },
  );
  return scope;
}

const file = (path) => JSON.parse(readFileSync(join(CORRIDOR, 'data/share_alike', path), 'utf8'));
const S = { dials: { kanji: 0, furigana: 2 } };
const D = {
  dict: file('dict.json').words,
  words: file('words.json').words,
  kanji: file('kanji.json').kanji,
  passages: [],
  annotationNameReadings: {},
  dictionaryState: 'ready',
  dictionaryMode: 'worker',
  dictionaryIndex: {},
};
const rows = new Map();
let app;
let awake = true;
let level = 'N4';
let touched;

before(() => {
  for (const row of file('dict-v2/index.json').entries)
    for (const form of new Set([row[1], ...row[4], ...row[5]]))
      rows.set(form, [...(rows.get(form) ?? []), row]);
  Object.assign(D, {
    dictionaryByForm: new Map(),
    dictionaryBySeq: new Map(),
    dictionaryCompleteForms: new Set(),
  });
  const rover = { retire() {} };
  app = lifted({
    S,
    D,
    document: {
      createElement: (tag) => new Piece(tag),
      createTextNode: (text) => new Piece('', text),
      createDocumentFragment: () => new Piece('fragment'),
    },
    window: {},
    localStorage: { getItem: () => null },
    learnerLevel: () => 'N4',
    el(tag, className, text) {
      const made = new Piece(tag);
      made.className = className ?? '';
      if (text) made.append(new Piece('', text));
      return made;
    },
    japaneseLookupHelpId: () => 'help',
    diveFromMini: () => false,
    openJapaneseLookup: (...given) => (touched = given),
    wireReaderWordMenu() {},
    installProseWordRoving() {},
    proseWordRovers: { get: () => rover },
    // The worker looks a form up in the whole dictionary and hands its rows over, one answer later.
    async dictionaryWorkerRequest(_, { form }) {
      if (!awake) throw new Error('the dictionary sleeps');
      return { result: { form, rows: rows.get(form) ?? [] } };
    },
    ensureDictionaryIndex: async () => {},
  });
  const given = [...ASKED, 'el', 'jaGroupSegments'];
  handToRoom({
    S,
    ...Object.fromEntries(given.map((name) => [name, app[name]])),
    wordDepth: () => ({}),
    learnerModel: () => ({}),
    learnerLevel: () => level,
  });
  handIn({ S, ...Object.fromEntries(ASKED.map((name) => [name, app[name]])) });
});

const settled = () => new Promise((done) => setTimeout(done, 30));
const host = { draw: (...given) => app.appendJapaneseLookup(...given), source: async (at) => at };
/** The sentence as the app cuts it: it stands like that while its words are on their way. */
function asTheAppCuts(text) {
  const page = new Piece('p');
  app.appendJapaneseLookup(page, text);
  return page;
}
/** The sentence as the room has it drawn, its words at hand. */
async function read(text, dial = 2) {
  S.dials.furigana = dial;
  await lineReadings.ready(text);
  const page = new Piece('p');
  readingsOver(page, { text }, [], host);
  S.dials.furigana = 2;
  return page;
}
const words = (page) => doorsIn(page).map(withoutReadings);
/** The doors with dots, and the dots of these stretches of a sentence. */
const dotted = (page) =>
  doorsIn(page)
    .filter(({ classList }) => classList.contains('fr-new'))
    .map(withoutReadings);
const placesOf = (text, stretches) =>
  stretches.map((one) => ({ at: text.indexOf(one), end: text.indexOf(one) + one.length }));
/** The door of this word, as a finger finds it: what it asks the app's lookup for. */
function touch(page, text) {
  const door = doorsIn(page).find((one) => withoutReadings(one) === text);
  assert.ok(door, `${text} in ${words(page).join('|')}`);
  touched = null;
  door.listeners.find(([type]) => type === 'click')[1]({ stopPropagation() {} });
  return { door, asked: touched[1], context: touched[2] };
}

// ------------------------------------------------------------------ what must hold

test('a touched word opens the entry that is meant, with its endings, and none where there is none', async () => {
  const opened = [];
  for (const [line, row] of OPENS) {
    const page = await read(line);
    const found = row.split(' ').map((one) => {
      const [text, entry] = one.split('>');
      const { asked, context } = touch(page, text);
      const record = app.japaneseLookupRecord(asked, context);
      const reading = entry.includes(':') ? `:${record?.r}` : '';
      return `${text}>${record ? record.head + reading : '–'}`;
    });
    opened.push([line, found.join(' ')]);
  }
  assert.deepEqual(opened, OPENS);
});

test('what is counted, asked for and marked is the word he touches, under the entry it opens', async () => {
  for (const [line] of OPENS) {
    const page = await read(line);
    for (const { door, id } of wordsIn(line)) {
      const { asked, context } = touch(page, door.text);
      assert.equal(id, app.japaneseLookupRecord(asked, context)?.head ?? door.text, line);
    }
  }
});

test('a word gets its reading where the dictionary has one answer, and none where two are left', async () => {
  const shown = [];
  for (const line of SAID) shown.push(drawn(await read(bare(line))));
  assert.deepEqual(shown, SAID);
});

test('the dial: none, above the level with the others on touch, all', async () => {
  const text = '犯人の妹は学校にいる。';
  assert.equal(drawn(await read(text, 0)), text);
  assert.equal(
    drawn(await read(text, 1)),
    '犯人〔はんにん〕の妹‹いもうと›は学校‹がっこう›にいる。',
  );
  assert.equal(
    drawn(await read(text, 2)),
    '犯人〔はんにん〕の妹〔いもうと〕は学校〔がっこう〕にいる。',
  );
});

test('a touch brings the word as it is said here, and knows its place in the line', async () => {
  const page = await read('もう全部食べちゃったの？');
  const { door, asked, context } = touch(page, '食べちゃった');
  assert.equal(asked, '食べちゃった');
  assert.equal(context.whole, true);
  assert.equal(context.surfaceReading, 'たべちゃった');
  assert.equal(await context.source(), 4);
  assert.equal(context.block, page, 'the sentence keeps one Tab stop');
  assert.equal(door.lang, 'ja');
  assert.equal(touch(await read('知ってる。'), '知ってる').context.surfaceReading, 'しってる');
});

test('the card asks for the word he touched, though the door holds it with its endings', async () => {
  for (const [text, touched, asked] of [
    ['もう全部食べちゃったの？', '食べちゃった', '食べ'],
    ['弟の面倒を見てやってよ。', '見てやって', '見'],
    ['誰にも言わないでね。', '言わないで', '言わ'],
    ['電車が止まってて遅れた。', '電車', '電車'],
    ['祖父は亡くなりました。', '亡くなりました', '亡くなり'],
    ['熱いのでお気をつけください。', 'お気をつけ', '気'],
    ['すぐに仕事を片づけます。', '片づけます', '片づけ'],
  ]) {
    assert.ok(words(await read(text)).includes(touched));
    const { gap } = await gapFor(text, { touched });
    assert.equal(gap.by, 'touched', touched);
    assert.equal(text.slice(gap.start, gap.end), asked);
  }
});

test('every letter stands once, in one wrapper, and a line ends where the app lets it, never in a word', async () => {
  for (const line of [
    ...SAID.map(bare),
    ...OPENS.map(([text]) => text),
    '行く、か…「嘘」だろ 本当？',
    '♪～（笑）',
    '１０時に来い、OK？',
    '𠮷野家で食う',
    'ああああああああああああああああ！',
  ]) {
    const page = await read(line);
    assert.equal(withoutReadings(page), line);
    assert.equal(page.childNodes.length, 1);
    const [wrapper] = page.childNodes;
    assert.equal(wrapper.className, 'japanese-lookup-text');
    let at = 0;
    const ends = [];
    for (const node of wrapper.childNodes) {
      if (node.tag === 'wbr') ends.push(at);
      at += withoutReadings(node).length;
    }
    const own = [];
    at = 0;
    const cut = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(line)];
    for (const group of app.jaGroupSegments(cut.map(({ segment }) => segment)))
      own.push((at += group.join('').length));
    for (const end of ends) assert.ok(own.includes(end), `${line} ends at ${end}`);
  }
});

test('a name’s reading in brackets is no word', async () => {
  assert.deepEqual(words(await read('山田（やまだ）が来た。')).slice(-2), ['が', '来た']);
  assert.ok(!words(await read('山田（やまだ）が来た。')).includes('やまだ'));
});

test('words that come late take their place only where no letter moves', async () => {
  for (const [text, moves, expected] of [
    ['雨が降ったら中止だ。', () => false, '雨〔あめ〕が降〔ふ〕ったら中止〔ちゅうし〕だ。'],
    ['雨が止んだら出よう。', (page) => all(page, 'rt').length, '雨が止んだら出よう。'],
    ['雨があがったら出よう。', (page) => page.childNodes[0] !== page.first, null],
  ]) {
    const page = asTheAppCuts(text);
    const [first] = page.childNodes;
    Object.assign(page, { first, stands: () => (moves(page) ? 7 : 0) });
    readingsOver(page, { text }, [], { ...host, late: true });
    assert.equal(page.childNodes[0], first, 'nothing is there yet');
    await settled();
    if (expected) assert.equal(drawn(page), expected);
    assert.equal(page.childNodes[0] === first, !expected);
  }
});

test('late words leave a sentence alone that is gone, or that a finger or the keyboard is on', async () => {
  for (const [text, leave] of [
    ['猫が逃げたぞ。', (page) => (page.isConnected = false)],
    ['犬が吠えてる。', (page) => (doorsIn(page)[0].dataset.ladderRung = 'reading')],
    ['鳥が鳴いてる。', (page) => (doorsIn(page)[0].held = true)],
    ['馬が跳ねてる。', (page) => doorsIn(page)[0].classList.add('fr-touched')], // its card is open
    ['牛が寝てる。', (page) => page.replaceChildren(new Piece('', '別の文。'))],
  ]) {
    const page = asTheAppCuts(text);
    readingsOver(page, { text }, [], { ...host, late: true });
    leave(page);
    const stood = [...page.childNodes];
    await settled();
    assert.deepEqual(page.childNodes, stood);
  }
});

test('without its words at hand a line is drawn as the app cuts it, and the next three are asked for', async () => {
  const lines = ['馬が走った。', '窓を閉めて。', '鍵はどこ？', '財布がない。', '警察を呼べ。'].map(
    (text) => ({ text }),
  );
  const asked = [];
  readAhead(lines, lines[0], async (text) => void asked.push(text));
  assert.deepEqual(
    asked,
    lines.slice(1, 4).map(({ text }) => text),
  );
  const first = new Piece('p');
  readingsOver(first, lines[0], lines, host);
  assert.equal(drawn(first), drawn(asTheAppCuts(lines[0].text)));
  await settled();
  assert.equal(drawn(first), '馬〔うま〕が走〔はし〕った。');
  const next = new Piece('p');
  readingsOver(next, lines[1], lines, host);
  assert.equal(drawn(next), '窓〔まど〕を閉〔し〕めて。', 'at once');
});

test('the sentence a film opens with has its words before it is drawn', async () => {
  const lines = ['朝が来た。', '魚を食べる。', '空が青い。', '海が見える。'].map((text, k) => ({
    text,
    fromMs: k * 3_000,
    toMs: k * 3_000 + 2_000,
  }));
  readingsSoon(lines, 4_000);
  await settled();
  const page = new Piece('p');
  readingsOver(page, lines[1], lines, host);
  assert.equal(drawn(page), '魚〔さかな〕を食〔た〕べる。', 'at once');
  assert.doesNotThrow(() => readingsSoon([], 0));
  assert.doesNotThrow(() => readingsSoon(lines, 90_000));
});

test('a dictionary that gives no answer leaves the sentence as it is', async () => {
  awake = false;
  const text = '船は沈んだ。';
  const page = new Piece('p');
  readingsOver(page, { text }, [{ text }, { text: '嵐が来る。' }], host);
  await settled();
  awake = true;
  assert.equal(drawn(page), text);
  assert.deepEqual(words(page), words(asTheAppCuts(text)));
});

test('marks under the words go onto the doors, with readings or without, and change nothing else', async () => {
  const text = '犯人の妹は学校にいる。';
  const named = (page) =>
    doorsIn(page)
      .filter((door) => door.named?.length)
      .map((door) => [withoutReadings(door), ...door.named]);
  const plain = asTheAppCuts(text);
  const read2 = await read(text);
  for (const page of [plain, read2]) {
    for (const door of doorsIn(page))
      door.classList.add = (name) => (door.named = [...(door.named ?? []), name]);
    const before = drawn(page);
    const at = text.indexOf('学校');
    markDoors(page, text, [{ at, end: at + 2 }]);
    assert.deepEqual(named(page), [['学校', 'fr-new']]);
    assert.equal(drawn(page), before, 'its letters and readings stay');
    markDoors(page, '別の文。', [{ at: 0, end: 2 }]);
    assert.equal(named(page).length, 1, 'another sentence stands there by now');
  }
});

test('a new word has dots under its whole door, and no ending and no small word has any', async () => {
  level = 'N5'; // and he knows none of them
  for (const [text, doors] of [
    ['もう全部食べちゃったの？', 'もう 全部 食べちゃった'],
    ['前に言ってただろう。', '前 言ってた'],
    ['お医者さんを呼んで。', 'お医者さん 呼んで'],
    ['後にしてくれ。', '後'],
    ['背が高くて、本を読んでいる人。', '背 高くて 本 読んでいる 人'],
    ['これしかないの？', 'これ'],
    ['部屋を片づけてね。', '部屋 片づけて'],
    ['東京で三時に会おう。', '会おう'],
  ]) {
    const page = await read(text);
    markDoors(page, text, await newIn(text));
    assert.equal(dotted(page).join(' '), doors, words(page).join('|'));
  }
  level = 'N4';
});

test('what the app calls new is what has dots', async () => {
  const text = '誰かが鍵を盗んじゃったんだけど、犯人を見てない？';
  const page = await read(text);
  markDoors(page, text, await newIn(text));
  assert.deepEqual(dotted(page), ['盗んじゃった', '犯人'], '鍵 is below his level');
});

test('a sentence whose words come late keeps its dots, or gets them', async () => {
  const never = () => false;
  const withReadings = (page) => all(page, 'rt').length;
  const always = (page) => page.childNodes[0] !== page.first;
  for (const [text, stretches, when, moves, expected] of [
    ['全部飲んじゃったの？', ['全部', '飲ん'], 'before', never, ['全部', '飲んじゃった']],
    ['全部読んじゃったの？', ['全部', '読ん'], 'after', never, ['全部', '読んじゃった']],
    ['全部売っちゃったの？', ['全部', '売っ'], 'before', withReadings, ['全部', '売っちゃった']],
    ['全部嘘だったの？', ['全部', '嘘'], 'before', always, ['全部', '嘘']], // put back as they were
    ['全部夢だったの？', ['全部', '夢'], 'between', always, ['全部', '夢']],
  ]) {
    const page = asTheAppCuts(text);
    const [first] = page.childNodes;
    const mark = () => markDoors(page, text, placesOf(text, stretches));
    const stands = () => {
      if (when === 'between' && page.childNodes[0] !== first) mark();
      return moves(page) ? 7 : 0;
    };
    Object.assign(page, { first, stands });
    readingsOver(page, { text }, [], { ...host, late: true });
    if (when === 'before') mark();
    await settled();
    if (when === 'after') mark();
    assert.equal(page.childNodes[0] === first, moves === always);
    assert.deepEqual(dotted(page), expected, `${text}, ${when}`);
  }
});

test('a sentence drawn anew begins without the dots of the last time', async () => {
  const text = '切符を落とした。';
  const page = asTheAppCuts(text);
  markDoors(page, text, placesOf(text, ['切符']));
  page.replaceChildren();
  readingsOver(page, { text }, [], host);
  await settled();
  assert.equal(drawn(page), '切符〔きっぷ〕を落〔お〕とした。');
  assert.deepEqual(dotted(page), [], 'by now he may know it');
});

test('the app supplies the film helpers and loads readings only when needed', () => {
  const given = /^handIn\(\{[^]*?^ {2}get sources\(\)/mu.exec(authored('corridor.js'))[0];
  for (const name of ['S', ...ASKED]) {
    const expected = ['S', 'D', 'rubyNode'].includes(name)
      ? `\\b${name},`
      : `\\bget ${name}\\(\\) \\{ return ${name}; \\}`;
    assert.match(given, new RegExp(expected, 'u'));
  }
  const files = new Map(
    readdirSync(join(CORRIDOR, 'modules'), { recursive: true })
      .filter((path) => path.endsWith('.mjs'))
      .map((path) => `modules/${path}`)
      .concat('corridor.js')
      .map((path) => [path, authored(path)]),
  );
  const names = (part) =>
    [...files].flatMap(([path, text]) => (text.includes(`${part}'`) ? [path] : [])).sort();
  assert.deepEqual(names('/line-readings.mjs'), [
    'modules/rooms/films/film-known.mjs',
    'modules/rooms/films/film-readings.mjs',
  ]);
  for (const text of files.values()) assert.doesNotMatch(text, /from '[^']*\/known\.mjs'/u);
  assert.deepEqual(names('films/film-readings.mjs'), []);
  assert.deepEqual(names('./film-readings.mjs'), ['modules/rooms/films/index.mjs']);
  assert.match(
    authored('modules/rooms/films/index.mjs'),
    /await import\('\.\/film-readings\.mjs'\)/u,
  );
  const eager = readAuthoredCorridor(CORRIDOR).files.map(({ path }) => path);
  assert.ok(eager.includes('modules/listening-source.mjs'));
  assert.deepEqual(
    eager.filter(
      (path) => path.startsWith('modules/rooms/films/') || path === 'modules/line-readings.mjs',
    ),
    [],
  );
});

test('the offline shell keeps each film file and the shared readings once', () => {
  const room = 'modules/rooms/films';
  const paths = readdirSync(join(CORRIDOR, room)).map((file) => `${room}/${file}`);
  const shell = /const SHELL = \[([^]*?)\];/u.exec(authored('sw.js'))[1];
  const cached = [...shell.matchAll(/^\s*'([^']+)',/gmu)].map((match) => match[1]);
  for (const path of ['modules/listening-source.mjs', 'modules/line-readings.mjs', ...paths])
    assert.equal(cached.filter((item) => item === path).length, 1, path);
});
