// A line of Japanese ends only between phrases (a word with the particles and endings that lean on it), never inside one.
// The idea is the app's own for its lines (setJaWords); the rule here is written for whole sentences with words that can be touched in them.

const KANJI = /[\p{Script=Han}々〆ヶ]/u;
const KATA = /[\p{Script=Katakana}ー]/u;
const HIRA = /^\p{Script=Hiragana}/u;
const DIGIT = /[0-9０-９]/;
const CLOSES = /^[、。，．！？」』）〉》〕］｝】＞〜～…‥・：；／＋−×÷＝=)”"!?.,％%/+\-㎡㎞℃ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/u;
const OPENS = /[「『（〈《〔［｛【＜(“/]$/u;
const STOPS = /[、。，．！？!?…‥：；／]$/u;
const COUNTS = /^[年月日時分秒回号人本件個円歳条位度階巻章話部点名社台枚冊匹頭羽杯軒週代種目期次世紀万億兆割倍％%]/u;
// hiragana words that begin a phrase of their own; every other hiragana piece leans on what stands before it
const ALONE = new RegExp(`^(?:${[
  'この', 'その', 'あの', 'どの', 'こんな', 'そんな', 'あんな', 'どんな', 'ここ', 'そこ', 'あそこ', 'どこ', 'これ', 'それ', 'あれ', 'どれ', 'こちら', 'そちら', 'あちら', 'どちら',
  'こう', 'そう', 'ああ', 'どう', 'わたし', 'わたしたち', 'あなた', 'かれ', 'かのじょ', 'みんな', 'みな', 'だれ', 'なに', 'なぜ', 'いつ', 'いつも', 'いくら', 'いくつ',
  'もう', 'まだ', 'また', 'もし', 'とても', 'すぐ', 'すぐに', 'ずっと', 'もっと', 'やっと', 'きっと', 'ちょっと', 'たぶん', 'たくさん', 'ほとんど', 'ほんとう', 'まったく', 'すでに', 'やはり', 'やっぱり', 'ようやく', 'ますます', 'ゆっくり', 'はっきり', 'しっかり', 'なかなか', 'あまり', 'よく', 'よい', 'いい', 'すべて', 'それぞれ', 'さまざま', 'いろいろ', 'ひとつ', 'ふたり', 'ひとり', 'ひと', 'ふたつ',
  'しかし', 'そして', 'また', 'ただ', 'ただし', 'だから', 'すると', 'それで', 'それでも', 'そのため', 'さらに', 'つまり', 'ところが', 'ところで', 'および', 'あるいは', 'または', 'なお', 'まず', 'いま', 'きょう', 'あした', 'きのう',
  'こども', 'おかあさん', 'おとうさん', 'おじいさん', 'おばあさん', 'うち', 'もの', 'ところ', 'とき',
].join('|')})$`, 'u');
// verbs written in hiragana: their own phrase after a particle (本が｜ある), part of the phrase after て (知られている)
const VERB = /^(?:ある|あり|あっ|あれ|なる|なり|なっ|なら|する|でき|できる|いる|い|おり|いた|いく|いっ|くる|みる|み|やる|やっ|もらう|もらっ|くれ|くれる|わかる|わかり|わから|かかる|かかっ|つくる|つくっ|いう|いわ|いい|いっ)$/u;
const PREFIX = /^(?:[おご御]|ほの|ひと)$/u;
const STEM = /[\p{Script=Han}\p{Script=Hiragana}][いきぎしちびみりえけげせべめれね]$/u;
const SECOND = /^(?:上|下[ろげが]|込|出[しすさせたるてま]|合|付[けいく]|続|始め|終[わえ]|切[っりるれ]|回[っしすりる]|直[しすさ]|過ぎ|落[ちとし]|抜|変わ|替わ|換え|違|離れ|遂げ|越[しさすえ]|育[ちっ]|倒|返|歩|遊|方|易[いく]|難[いく]|浮か|流[しさ]|払|描|渡[しさ]|当て|清め|減ら|残し|迷|舞|登|消[しさ]|止め|品)/u;
// a few words that are written half in hiragana and are one word all the same
const ONE_PARTS = new Map(Object.entries({ かかりつけ: /^医/, はりきり: /^網/, いわし: /^[屋売]/, うなぎ: /^上/, ただ: /^中/, かすり: /^傷/, 至る: /^所/, 我が: /^[校国家]/, 働き: /^アリ/, 組み立て: /^方/, 仕立て: /^方/, そこら: /^中/, さ: /^迷/, かまぼこ: /^形/, はんの: /^木/, 振る: /^舞/, 死に: /^方/, よじ: /^登/, もて: /^遊/ }));
const TOO_WIDE = 11;   // a phrase longer than this may also end its line after a particle in it
const LONGEST = 9;   // a phrase longer than this may give way at a word's edge inside it
const LEANS = /^(?:と|ん|した|して|しょ|すか|すが|すね|によ|につ|にお|に対|つ|いう|から|まで|ので|のに|です|でし|ます|まし|ませ|たい|たく|たか|ない|なく|なか|でしょ|だっ|だろ|だけ|けれ|くらい|ぐらい|ながら|たち|さん|さま|ちゃん|くん|そう|よう|らし|みたい|など|しか|ほど|より|ても|でも|では|には|とは|にも|なら|たら|れば|られ|させ|さえ|せる|れる|った|って|しま|ござ|くだ|だ|は|たま|でな)/u;
/** Inside a phrase that is too long for a line: between two whole words of a compound, or before a helping verb. */
function mayGive(before, seg) {
  const a = before.slice(-1), b = seg[0];
  if (CLOSES.test(seg) || OPENS.test(before) || PREFIX.test(before) || a === 'っ') return false;
  if (a === '・') return true;   // a long foreign name
  if (HIRA.test(seg)) return seg.length > 1 && HIRA.test(a) && !LEANS.test(seg) && (/[てでにはをがもと]$/u.test(before) || (seg.length > 2 && before.length > 1));
  return before.length > 1 && seg.length > 1 && !DIGIT.test(a) && !DIGIT.test(b) && !COUNTS.test(seg) && (KANJI.test(a) || KANJI.test(b));
}

/** Only for a phrase wider than its line: after a particle before a word of its own, before こと, もの, わけ and their like, before an opening bracket. */
const ENDS_ON = /^(?:で[すしはもなきあ]|ま[すしせ]|だ|し|せ|さ|れ|ら|ん|い(?:る|た(?!だ)|て|ま)|つつ|ほど|より|しか|など|まで|から|[はがをにもへのとかねよるどくたばてっづすぞぬ]|な[らのどかくんさい])/u;
function gives(before, rest) {
  if (/^[「『（〈《〔［｛【＜(]/u.test(rest)) return true;
  if (/^(?:こと|もの|わけ|ところ|つもり|はず|とおり|ような|ように)/u.test(rest)) return /[うるたいな]$/u.test(before);
  if (before.length > 3 || !/^\p{Script=Hiragana}{2}/u.test(rest)) return false;
  if (/[はがも]$/u.test(before) && /^な[いかく]/u.test(rest)) return true;
  if (/ば$/u.test(before) && /^なら/u.test(rest)) return true;
  if (/かも$/u.test(before) && /^しれ/u.test(rest)) return true;
  return /[にはをがもとてで]$/u.test(before) && !ENDS_ON.test(rest);
}
/** Is this place inside one of those words? */
function joins(all, at) {
  for (let n = 1; n <= 5 && n <= at; n++) {
    const m = ONE_PARTS.get(all.slice(at - n, at));
    if (m && m.test(all.slice(at, at + 2))) return true;
  }
  return false;
}

let segmenter;
function segments(text) {
  if (segmenter === undefined) {
    try { segmenter = new Intl.Segmenter('ja', { granularity: 'word' }); } catch { segmenter = null; }
  }
  return segmenter ? [...segmenter.segment(text)].map((s) => s.segment)
    : text.split(/([\p{Script=Han}々〆ヶ]+\p{Script=Hiragana}*|[\p{Script=Katakana}ー]+\p{Script=Hiragana}*|[0-9０-９]+)/u).filter(Boolean);
}

/** Where a line of this text may end: [offset, strong] pairs; a weak place is only used inside a phrase that is too long for its line. */
export function jaCuts(text) {
  const out = [];
  let at = 0, before = '', phrase = '';
  const all = String(text || '');
  let soft = [];
  const close = () => { if (phrase.length > TOO_WIDE) for (const q of soft) if (!out.some((c) => c[0] === q)) out.push([q, false]); soft = []; };
  for (const seg of segments(all)) {
    if (before) {
      const a = before.slice(-1), b = seg[0], rest = all.slice(at);
      let open;
      if (CLOSES.test(seg) || OPENS.test(before)) open = false;
      else if (/\s/.test(a) || /^\s/.test(seg)) open = /\s/.test(a);
      else if (STOPS.test(before)) open = !(DIGIT.test(b) && /[0-9０-９][、／]$/u.test(phrase));   // 2、3日
      else if (HIRA.test(seg)) {
        if (/[」』）〉》〕］｝】)”"]/u.test(a)) open = false;
        else if (ALONE.test(seg)) open = HIRA.test(a) && a !== 'っ' && (before.length > 1 ? !/[てで]い$/u.test(before) : /[はがをにもとのへでやかてただなくり]/u.test(before)) && (seg[0] !== 'い' || /[はがをにもとのへ]$/u.test(before)) && !/^だから/.test(seg);   // (言｜いま｜した: an ending that looks like a word)
        else open = VERB.test(seg) && /(?:が|を|に|は|も|へ|と|から|まで)$/u.test(before) && HIRA.test(before);
      } else if (DIGIT.test(a)) open = !(DIGIT.test(b) || COUNTS.test(seg) || KANJI.test(b) || KATA.test(b) || /[A-Za-z]/.test(b));
      else if (a === '第' || a === 'っ' || (PREFIX.test(before) && KANJI.test(b))) open = false;
      else if (/[」』）〉》〕］｝】)”"]/u.test(a)) open = !/^[間等氏内的]/u.test(b);
      else if (joins(all, at)) open = false;
      // two verbs that are one (取り出す, 転げ落ちる, まくし上げる): a stem and the verb after it
      else if (KANJI.test(b) && (/[\p{Script=Han}々][きぎしじちびみりえけげせぜべめれ]$/u.test(phrase) || (STEM.test(phrase) && SECOND.test(rest)) || (/[0-9０-９一二三四五六七八九十数何]か$/u.test(phrase) && /^[所月国年条]/u.test(seg)))) open = false;
      else if ((/[てで]$/u.test(before) && b === '居') || (/間に$/u.test(phrase) && b === '合') || (/[一二三四五六七八九ひふみ]つ$/u.test(phrase) && b === '目')) open = false;
      else open = HIRA.test(a);   // a kanji, katakana or a number after hiragana begins a word; after its like it is one compound
      if (open) { close(); out.push([at, true]); phrase = ''; }
      else if (phrase.length + seg.length > LONGEST && mayGive(before, seg)) out.push([at, false]);
      else if (phrase.length > 2 && gives(before, rest)) soft.push(at);
    }
    phrase += seg;
    at += seg.length;
    before = seg;
  }
  close();
  return out.sort((a, b) => a[0] - b[0]);
}

/** The pieces of a line ({ t: its text, html }), set so that the line ends only between phrases. A word that can be touched stays one piece. */
export function setPhrases(pieces) {
  const text = pieces.map((p) => p.t).join('');
  const cuts = new Map(jaCuts(text));
  const phrases = [[[]]];   // phrases, each of parts, each of html
  let at = 0;
  const cut = (strong) => { if (strong) phrases.push([[]]); else phrases[phrases.length - 1].push([]); };
  for (const p of pieces) {
    if (at && cuts.has(at)) cut(cuts.get(at));
    let run = '';
    const put = () => { if (run) phrases.at(-1).at(-1).push(p.cut(run)); run = ''; };
    if (p.cut) {
      for (let i = 0; i < p.t.length; i++) {
        if (i && cuts.has(at + i)) { put(); cut(cuts.get(at + i)); }
        run += p.t[i];
      }
      put();
    } else phrases.at(-1).at(-1).push(p.html);
    at += p.t.length;
  }
  const box = (html) => html.replace(/^(\s*)([^]*?)(\s*)$/, (_, a, b, c) => (b ? `${a}<span class="ja-ph">${b}</span>${c}` : a + c));   // (a space at a box's edge would be lost: it stands between them)
  return phrases.map((parts) => parts.filter((q) => q.length).map((q) => q.join(''))).filter((q) => q.length)
    .map((parts) => box(parts.length > 1 ? parts.map(box).join('') : parts[0])).join('');
}

/** Plain text in the same way. */
export const phrasesHtml = (text, esc) => setPhrases([{ t: String(text || ''), cut: esc }]);
