/** The words of a spoken line, the entry each one opens, and the readings the dictionary is sure of. Fetched with the film room, never at the app's
 * start: its callers are film-readings.mjs and film-known.mjs in modules/rooms/films. What it needs of the app is handed in (handIn), as corridor.js
 * hands it to the film's sentence (rooms/films/film-keep.mjs); it borrows nothing and writes nothing. */
/** D, the app's dictionary as it stands, and its functions: what a form's rows are, and how a reading is drawn. */
let app = null;
export function handIn(given) {
  app = given;
}
const lineHira = (kana) => kana.replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 0x60));

/* ---- the words of a line, as they are said -------------------------------------------------------------------------
 * A line of speech runs its words together (食べちゃったんだ, 行かなきゃ, 何してんの), and the browser's segmenter cuts it
 * anywhere (食|べ|ちゃ|っ|たん|だ). One reading of the whole line finds its words: every word of the quick dictionary that
 * could stand at a place, with the endings it can take there (LINE_TAILS, as a verb's or an adjective's own class allows),
 * the small words between them, and the cheapest way through (lineWords). Nothing here opens an entry. */
const LINE_ROWS = { う: 'わいえおう', く: 'かきけこく', ぐ: 'がぎげごぐ', す: 'さしせそす', つ: 'たちてとつ', ぬ: 'なにねのぬ', ぶ: 'ばびべぼぶ', む: 'まみめもむ', る: 'らりれろる' };
const LINE_ONBIN = { う: 'っT', つ: 'っT', る: 'っT', く: 'いT', ぐ: 'いD', す: 'しT', ぬ: 'んD', ぶ: 'んD', む: 'んD' };
/** The endings of every godan verb, by its last kana (v5く; v5く! is 行く, 行って). */
function lineGodan(tails) {
  for (const [last, [a, i, e, o, u]] of Object.entries(LINE_ROWS)) {
    const [kana, then] = LINE_ONBIN[last];
    const row = [[u, '.f'], [a, 'nai'], [a + (last === 'す' ? '' : 'れ'), 'v1', last === 'す' ? 99 : 0], [a + 'れ', 'v1'], [a + 'せ', 'v1', 1], [i, 'masu'], [e + 'ば', '.x'], [e, '.x', 3], [e, 'v1', 1], [o + 'う', '.x'], [o, '.x', 6], [kana, then]];
    if (last === 'る') row.push(['ん', '.ん', 1], ['んな', 'na', 4]); // 帰んの, いらっしゃいます, わかんない
    if (last === 'う') row.push(['うて', 'te', 2], ['うた', 'ta', 3]); // 言うて, 買うた
    row.push([a, 'v5す', 4]); // 食わされた, 待たしといて
    tails[`v5${last}`] = row.filter(([, , cost]) => cost !== 99);
    if (last === 'く') tails['v5く!'] = [...row.slice(0, -1), ['っ', 'T']];
  }
  tails.aru = [...tails['v5る'], ['い', 'masu']]; // いらっしゃいます, ください
  return tails;
}
/** What may follow, by state: [kana, the state after it, what it costs]. A state that starts with "." ends the word:
 * .f finite (食べた), .t its て, .r the bare stem (食べ), .a 〜く, .x a command, a wish to do, a condition. */
const LINE_TAILS = lineGodan({
  masu: [['ます', '.f'], ['ました', 'ta'], ['まし', 'T'], ['ません', '.f'], ['ませんでした', 'ta'], ['ましょう', '.x'], ['ましょ', '.x', 2], ['ませぬ', '.f', 2], ['ませ', '.x', 4],
    ['た', 'adj'], ['てえ', '.f', 1], ['てぇ', '.f', 1], ['てー', '.f', 1], ['たが', 'v5る', 1], ['ながら', '.x'], ['つつ', '.x', 1], ['そう', '.n'], ['すぎ', 'v1'], ['過ぎ', 'v1'], ['やす', 'adj'], ['にく', 'adj'], ['づら', 'adj'],
    ['なさい', '.x'], ['な', '.x', 7], ['お', 'v5る', 7], ['', '.r', 5]],
  nai: [['な', 'na'], ['ねえ', '.f'], ['ねぇ', '.f'], ['ねー', '.f'], ['ず', '.x'], ['ずに', '.x'], ['ぬ', '.f', 2], ['ん', '.f', 2], ['ねば', '.x'], ['んと', 'te', 1], ['へん', '.f'],
    ['へんかった', 'ta'], ['ひん', '.f', 2], ['んかった', 'ta', 1], ['な', '.x', 9], ['んで', '.t', 5]],
  na: [['い', '.f'], ['いで', '.t'], ['く', '.a'], ['くて', '.t'], ['くな', 'v5る', 1], ['かった', 'ta'], ['ければ', '.x'], ['きゃ', '.x'], ['けりゃ', '.x'], ['くちゃ', '.x'], ['くたって', '.x'], ['さそう', '.n'], ['さすぎ', 'v1']],
  T: [['て', 'te'], ['た', 'ta'], ['ちゃ', 'chau'], ['ちま', 'v5う', 1], ['と', 'toku'], ['たって', '.x', 2]],
  D: [['で', 'te'], ['だ', 'ta'], ['じゃ', 'chau'], ['じま', 'v5う', 1], ['ど', 'toku'], ['だって', '.x', 2]],
  ta: [['', '.f'], ['ら', '.x'], ['り', '.n']],
  chau: [['', '.x', 3], ['', 'v5う']],
  toku: [['', 'v5く'], ['', 'v5る', 2], ['ん', '.f', 3]],
  te: [['', '.t'], ['い', 'teru'], ['', 'teru'], ['い', 'v5く!', 1], ['行', 'v5く!', 1], ['', 'teku', 2], ['く', 'kuru'], ['き', 'ki'], ['こ', 'ko'], ['来', 'rai', 1], ['お', 'v5く', 1], ['しま', 'v5う'],
    ['しもう', 'T'], ['もう', 'T', 1], ['み', 'v1', 1], ['くれ', 'v1'], ['くれ', '.x'], ['くんな', 'na', 1], ['もら', 'v5う'], ['あげ', 'v1'], ['や', 'v5る', 2], ['あ', 'v5る', 1], ['ください', '.x'], ['下さい', '.x'], ['くださ', 'v5る', 1], ['いただ', 'v5く'], ['頂', 'v5く'],
    ['ほし', 'adj'], ['欲し', 'adj'], ['ちょうだい', '.x'], ['お', 'v5る', 1], ['は', 'v5る', 3], ['まい', 'v5る', 1], ['参', 'v5る', 1], ['ん', '.f', 2], ['られ', 'v1', 1], ['らんな', 'na'], ['へん', '.f'], ['へんかった', 'ta']],
  teru: [['る', '.f'], ['た', 'ta'], ['て', '.t', 2], ['な', 'na', 1], ['ねえ', '.f'], ['ます', '.f'], ['まし', 'T'], ['ました', 'ta'], ['ません', '.f'], ['れば', '.x'], ['りゃ', '.x'], ['ろ', '.x'], ['そう', '.n', 2], ['たら', '.x'], ['ちゃ', 'chau'], ['よう', '.x'], ['ず', '.x'], ['られ', 'v1'], ['へん', '.f'], ['ん', '.ん', 2]],
  teku: [['く', '.f'], ['っ', 'T', 1], ['け', '.x'], ['こう', '.x'], ['か', 'nai']],
  v1: [['', 'masu'], ['', 'nai'], ['', 'T'], ['る', '.f'], ['れば', '.x'], ['りゃ', '.x', 1], ['ろ', '.x'], ['よ', '.x', 9], ['よう', '.x'], ['い', '.x', 11], ['られ', 'v1'], ['させ', 'v1'], ['れ', 'v1', 4], ['らんな', 'na', 1], ['ん', '.ん', 1], ['んな', '.x', 2], ['んなよ', '.x', 2]],
  kuru: [['る', '.f'], ['れば', '.x'], ['ん', '.ん', 2]],
  ki: [['', 'masu'], ['', 'T'], ['い', '.x', 8]],
  ko: [['', 'nai'], ['い', '.x'], ['よう', '.x'], ['られ', 'v1'], ['させ', 'v1']],
  rai: [['え', 'hen'], ['', 'kuru'], ['', 'ki'], ['', 'ko'], ['れ', 'v1', 3]],
  suru: [['する', '.f'], ['すん', '.ん', 1], ['すれば', '.x'], ['すりゃ', '.x'], ['し', 'masu'], ['し', 'T'], ['し', 'nai', 1], ['しろ', '.x'], ['しよう', '.x'], ['せよ', '.x'], ['せえ', '.x', 2], ['せず', '.x'], ['せずに', '.x'], ['せぬ', '.f', 2], ['せん', '.f', 3], ['せ', 'hen'],
    ['され', 'v1'], ['させ', 'v1'], ['しな', '.x', 3]],
  hen: [['へん', '.f'], ['へんかった', 'ta']],
  adj: [['い', '.f'], ['う', '.a', 2], ['うて', '.t', 2], ['く', '.a'], ['くて', '.t'], ['くな', 'na'], ['かった', 'ta'], ['ければ', '.x'], ['けりゃ', '.x'], ['きゃ', '.x', 2], ['さ', '.n', 1], ['そう', '.n', 1], ['げ', '.n', 1], ['すぎ', 'v1'], ['過ぎ', 'v1'], ['がら', 'v5る', 3], ['が', 'v5る', 3], ['かろう', '.x'], ['くねえ', '.f'], ['くありません', '.f']],
});
/** Every place the word may end, from this state at this place: end → kind → cost. */
function lineTails(text, at, state, cost = 0, found = new Map(), depth = 0) {
  if (depth > 9) return found;
  for (const [kana, next, more = 0] of LINE_TAILS[state]) {
    if (kana && !text.startsWith(kana, at)) continue;
    const end = at + kana.length;
    if (next.charAt(0) === '.') {
      const kind = next.slice(1), key = `${end}${kind}`, held = found.get(key);
      if (!held || held.cost > cost + more) found.set(key, { end, kind, cost: cost + more });
    } else lineTails(text, end, next, cost + more, found, depth + 1);
  }
  return found;
}

/** The small words of a line, by what they do: p after a noun, q after a finished clause, f at its end, c the copula, n んだ.
 * A letter in front of "=" names the entry where the form is no headword (だった: だ). */
const LINE_SMALL = {
  p: 'は が を に で と も の へ から まで より しか だけ ばかり ばっかり ばっか ほど くらい ぐらい など さえ こそ でも とか や なんて なんか ずつ って だって ごとき',
  q: 'けど けれど けれども のに ので んで=ので から し が と なら って たって だけど ものの',
  f: 'か ね よ な わ ぞ ぜ さ の かな よね かよ かい だい っけ じゃん もん=もん もの えや=- ねえ ねぇ=ねえ なあ なぁ=なあ ってば とも のう わい や ねん やん=- やんか やんけ がな で かしら かね かねえ=かね って だって よう=よ',
  c: 'だ だった=だ だったら=だ だろう だろ=だろう だっけ=だ で です でした=です でしたら=です でしょう でしょ=でしょう な=だ なら じゃ じゃった=じゃ じゃったら=じゃ じゃろう=じゃ じゃろ=じゃ じゃない じゃなかった=じゃない じゃなくて=じゃない じゃねえ=じゃない じゃないか=じゃないか ではない=じゃない である=である や=や やった=や やろ=やろう やろう っす みてえ=みたい みてぇ=みたい みてー=みたい',
  n: 'んだ のだ んです のです んだろう=のだ んだろ=のだ んだった=のだ ん=のだ んや=のだ んじゃ=のだ',
};
/** What a word of this class costs after one of that class, beyond its own: the line's grammar, in a few numbers. */
const LINE_JOINS = {
  '^': { p: 14, q: 12, f: 12, c: 9, n: 16, s: 12 },
  N: { q: 6, n: 15, N: 3, V: 2, f: 1, s: -2 },
  V: { p: 9, c: 7, N: 0, V: 5, T: 5, X: 5, R: 5, A: 2, s: 8, f: 0, q: 0, n: -2 }, // a finished verb or adjective: 食べた
  R: { p: 5, c: 8, n: 16, N: 3, V: 2, f: 8, q: 12, s: 2 }, // a bare stem: 食べ
  T: { p: 3, c: 9, n: 14, N: 3, V: 1, f: 1, q: 12, s: 12 }, // 食べて
  X: { p: 6, c: 12, n: 14, N: 3, V: 2, f: 0, q: 3, s: 12 }, // 食べろ, 食べれば
  A: { p: 4, c: 4, n: 14, N: 1, V: 0, f: 6, q: 10, s: 12 }, // 早く, もう
  L: { p: 14, c: 14, n: 16, N: -2, V: 2, f: 12, q: 14, s: 12 }, // その
  I: { p: 7, c: 5, n: 14, f: 3, q: 3, s: 8 },
  p: { p: 2, c: 7, n: 15, f: 6, q: 9, s: 12 },
  q: { p: 9, c: 9, n: 14, f: 6, q: 10, s: 12 },
  f: { p: 9, c: 9, n: 12, f: 3, q: 1, s: 12 },
  c: { p: 6, c: 9, n: 1, f: 0, q: 0, N: 1, s: 12 },
  n: { p: 7, c: 9, n: 14, f: 0, q: 0, N: 3, s: 12 },
  h: { p: 14, c: 14, n: 16, f: 14, q: 14, N: -3, V: -1, s: 9 }, // お, ご
  s: { N: 3, V: 2, q: 6, n: 15 },
  '#': { s: -6, N: 1, V: 6, T: 6, X: 6, R: 6 },
};
const LINE_HAN = /[\p{Script=Han}々〆ヶ]/u;
const LINE_WORDS = { small: null, kana: null, spoken: null };
/** Words of speech the lists lack in kana, or hold as another word: form=head:reading#entry/class. No head (-): the
 * dictionary has no entry, so none opens. */
const LINE_SPOKEN = 'なんか=何か:なにか#1188270/adverb わし=-:わし/noun わしゃ=-:わしゃ/noun おれ=俺:おれ/noun おまえ=お前:おまえ/noun てめえ=てめえ#2076920/noun え=え#2122310/interjection ほんと=本当:ほんとう/noun ほんとに=本当に:ほんとうに/adverb やだ=やだ#2710010/interjection ' +
  'すまん=すまん#2083600/interjection あかん=あかん#1000230/interjection ちゃう=ちゃう#2013805/interjection おおきに=おおきに#1412930/interjection せーの=せえの#2708890/interjection せえの=せえの#2708890/interjection ' +
  'おもろい=おもろい#2007560/i-adjective どない=どない#2830844/adverb かなわん=-:かなわん/expression かなわない=-:かなわない/expression やっぱ=やっぱ#2772780/adverb ござる=ござる#1270350/v5aru もん=物:もの#1502390/noun もの=物:もの#1502390/noun ほう=方:ほう#1516930/noun そんなん=そんなん#2839524/noun こんなん=こんなん#2839525/noun すいません=すいません#1985560/interjection せや=せや#2771180/interjection ほんま=ほんま#2001000/noun くん=君:くん#1247260/suffix おいで=おいで#1270400/interjection こっちゃ=こっちゃ#2567210/noun ねえ=ねえ#2029080/interjection なあ=なあ#2029110/interjection 早よ=早い:はやい/adverb はよ=早い:はやい/adverb ' +
  'そう=そう#2137720/adverb よう=よく#1605870/adverb ほっとく=-:ほっとく/godan verb 放っとく=-:ほっとく/godan verb めっちゃ=-:めっちゃ/adverb じゃんけんぽん=じゃんけん#1005970/noun どうやって=どうやって#1009010/adverb しかない=しかない#2026790/expression 味見=-:あじみ/noun 毒見=-:どくみ/noun';
/** What the quick dictionary lists and no line says as one word. */
const LINE_NEVER = new Set('そうです ならない いいね お化 お主 ないし なのか もんじゃ たらしい 決め かない ために お久しぶり 見す 子供たち この辺 その辺 あの辺 どの辺 あの人'.split(' '));
function lineSpoken(form) {
  LINE_WORDS.spoken ??= new Map([...LINE_SPOKEN.matchAll(/([^ =]+)=([^ :#/]+)(?::([^ #/]+))?(?:#(\d+))?\/((?:godan verb|[^ ]+))/gu)].map(([, own, head, r = head, seq, p]) => [own, { head: head === '-' ? own : head, r, p, seq, level: 1, none: head === '-' }]));
  return LINE_WORDS.spoken.get(form);
}
/** One class per quick-dictionary entry: N a noun, V what inflects, A an adverb, L その, I はい, h お, s さん, E a set phrase. */
function lineClass(parts) {
  const p = String(parts || '');
  if (/\b(?:godan|ichidan|kuru|suru) verb\b.*|\bi-adjective\b|\badj-ix\b|\bv5aru\b|\bv1-s\b/u.test(p) && !/\bnoun\b/u.test(p) && !/^suru verb$/u.test(p)) return 'V';
  if (/^(?:adj-pn)/u.test(p)) return 'L';
  if (/^(?:adverb|conjunction)/u.test(p)) return 'A';
  if (/^(?:expression · )?interjection/u.test(p)) return 'I';
  if (/^(?:prefix|n-pref)/u.test(p)) return 'h';
  if (/^(?:suffix|n-suf|counter)/u.test(p)) return 's';
  if (/^particle/u.test(p)) return 'p';
  return 'N';
}
function lineSmall() {
  if (LINE_WORDS.small) return LINE_WORDS.small;
  const small = new Map();
  for (const [kind, words] of Object.entries(LINE_SMALL)) for (const word of words.split(' ')) {
    const [form, base = form] = word.split('=');
    small.set(form, [...(small.get(form) || []), { kind, base }]);
  }
  return (LINE_WORDS.small = small);
}
/** The words whose kana this is, for one written in kana here and in kanji there (つかまえた: 捕まえる): the graded word first. */
function lineKana(form) {
  const heads = lineHeads().get(form);
  return heads?.length > 1 ? heads.reduce((best, head) => (lineLevel(head) < lineLevel(best) ? head : best)) : heads?.[0];
}
function lineHeads() {
  if (!LINE_WORDS.kana) for (const some of lineLists((LINE_WORDS.kana = new Map()))) some();
  return LINE_WORDS.kana;
}
/** The work of that table, a thousand words at a time. */
function lineLists(kana) {
  return [app.D.dict, app.D.words].flatMap((list) => {
    const all = Object.keys(list || {});
    return Array.from({ length: Math.ceil(all.length / 1000) }, (_, i) => () => {
      for (const head of all.slice(i * 1000, i * 1000 + 1000)) {
        const { r } = list[head];
        if (!r || head.startsWith('～') || r.includes(';') || head.includes(';') || !LINE_HAN.test(head)) continue;
        const heads = kana.get(r);
        if (!heads) kana.set(r, [head]); else if (!heads.includes(head)) heads.push(head);
      }
    });
  });
}
/** A verb or adjective of one kanji that no list has, by the kanji's own reading (斬り捨てる no, 懸ける yes: か.ける). */
function lineKun(form) {
  const kun = app.D.kanji?.[form.charAt(0)]?.kun;
  if (!kun || form.length < 2 || !LINE_HAN.test(form.charAt(0))) return null;
  const own = kun.find((one) => one.split('.')[1] === form.slice(1));
  return own ? { r: own.replace('.', ''), p: '' } : null;
}
/** What the app knows of a written form without asking for more: the quick dictionary, the lists, the rows at hand, a kanji's
 * own reading. { head, r, p } or null. */
function lineEntry(form) {
  let entry = LINE_FORMS.entries.get(form);
  if (entry === undefined) LINE_FORMS.entries.set(form, (entry = lineLooked(form)));
  return entry;
}
/** What was found for a form holds until its rows come: a film asks for the same few thousand forms again and again. */
const LINE_FORMS = { dict: null, rows: new Set(), entries: new Map(), stems: new Map(), last: {} };
function lineFresh() {
  const { dict, dictionaryCompleteForms: rows = [] } = app.D, kept = LINE_FORMS;
  if (kept.dict !== dict || kept.rows.size > (rows.size ?? 0)) {
    for (const one of [kept.rows, kept.entries, kept.stems]) one.clear();
    Object.assign(kept, { dict, last: {} });
    LINE_WORDS.kana = null;
  }
  if (kept.rows.size === (rows.size ?? 0)) return;
  for (const form of rows) if (!kept.rows.has(form)) {
    kept.rows.add(form);
    kept.entries.delete(form);
    kept.stems.delete(form.slice(0, -1));
  }
  kept.last = {};
}
/** The verbs and adjectives that are this and one more kana: 食べ(る), 書(く). */
function lineStems(plain) {
  let stems = LINE_FORMS.stems.get(plain);
  if (!stems) {
    stems = LINE_LASTS.flatMap((last) => {
      const verb = lineEntry(plain + last), state = verb && lineState(verb.head, verb.p);
      const none = !state || (verb.p && lineClass(verb.p) !== 'V' && !/verb/u.test(verb.p)) || /^(?:する|いる)$|(?:^|[^い出])来る$/u.test(verb.head) || (verb.written && verb.head === '居る');
      return none ? [] : [{ verb, state, level: verb.level ?? lineLevel(verb.head) }];
    });
    LINE_FORMS.stems.set(plain, stems);
  }
  return stems;
}
/** 本を読む, 背が高い, 一人で, 誰にも: in the lists, and more than one word; 気をつける has a level, and is one, and so is その後. */
const LINE_PHRASE = /^(?!お|に|その[後間]$)(?=.*\p{Script=Han})(?:.*(?:を|[がにで](?=\p{Script=Han}|ない|ある|いい|しろ)|の(?=\p{Script=Han})|く(?=なる)|い(?=頃)).+|.*[でもに])$/u;
/** A noun of the rows that is spelled like a listed verb without its ending and read otherwise is another word: 下り (くだり), which
 * can be written 降り, is not in 雨の降り方. */
function lineOther(form, row) {
  const own = form.slice(-1), last = Object.keys(LINE_ROWS).find((one) => LINE_ROWS[one][1] === own);
  const stems = [last && [form.slice(0, -1) + last, own], [form + 'る', '']].flatMap((one) => {
    const [head, kana] = one || [], { r, p } = app.D.dict?.[head] || app.D.words?.[head] || {};
    return r && lineState(head, p) === (kana ? `v5${last}` : 'v1') ? [lineHira(r.slice(0, -1) + kana)] : [];
  });
  return stems.length > 0 && !row[5].some((kana) => stems.includes(lineHira(kana)));
}
function lineLooked(form) {
  if (form === '出来る') return { head: form, r: 'できる', p: 'ichidan verb' }; // in the lists it stands in kana
  const spoken = lineSpoken(form);
  if (spoken || LINE_NEVER.has(form)) return spoken || null;
  const kin = /^お?[兄姉父母爺婆]ちゃん$/u.test(form) && form.replace('ちゃん', 'さん'); // お姉ちゃん: お姉さん
  if (kin && app.D.dict?.[kin]) return { head: kin, r: app.D.dict[kin].r, p: 'noun' };
  const quick = app.D.dict?.[form], listed = app.D.words?.[form];
  if (!quick?.jlpt && !listed?.jlpt && LINE_PHRASE.test(form) && (!quick || /^expression/u.test(quick.p))) return null;
  if (quick) return { head: form, r: quick.r, p: quick.p, alt: quick.alt };
  const han = LINE_HAN.test(form);
  if (listed && (listed.jlpt || han) && !/;/u.test(listed.r)) return { head: form, r: listed.r, p: '' };
  const row = app.D.dictionaryCompleteForms?.has(form) && app.dictionaryRowsForForm(form).find((one) => (han ? one[4].includes(form) && !lineOther(form, one) : one[1] === form));
  if (row) return { head: form, r: han ? app.lookup(form, row[0])?.r || '' : form, p: /^(?:\([^)]*\) )?to /u.test(row[3]) ? '' : form.endsWith('い') ? 'i-adjective' : 'noun', rare: !row[8] };
  const head = !han && lineKana(form);
  if (head) return { head, r: form, p: app.D.dict?.[head]?.p, written: true };
  const own = han && lineKun(form);
  return own ? { head: form, ...own, rare: true } : null;
}
/** 0 the first words (N5) to 4; 5 a word no list teaches. */
function lineLevel(head) {
  const of = (form) => Number(app.D.words?.[form]?.jlpt) || Number(String(app.D.dict?.[form]?.jlpt || '').replace(/^n/iu, ''));
  const own = of(head) || of(app.D.dict?.[head]?.alt); // ある: 有る
  return own >= 1 && own <= 5 ? 5 - own : 5;
}
/** The state a verb's or adjective's endings start from, by its class and last kana. */
function lineState(head, parts) {
  const last = head.slice(-1), p = String(parts || '');
  if (/(?:^|[^行])行く$|^(?:いく|ゆく|逝く)$/u.test(head)) return 'v5く!';
  if (/出来る$/u.test(head)) return 'v1';
  if (/i-adjective|adj-ix/u.test(p)) return last === 'い' ? 'adj' : null;
  if (/ichidan verb|v1-s/u.test(p)) return last === 'る' ? 'v1' : null;
  if (/v5aru/u.test(p) || /(?:ござ|くださ|なさ|いらっしゃ|おっしゃ)る$/u.test(head)) return 'aru';
  if (/godan verb/u.test(p)) return LINE_ROWS[last] ? `v5${last}` : null;
  if (!p && last === 'い' && LINE_HAN.test(head) && head.length > 1) return 'adj'; // 無い
  if (!p && LINE_ROWS[last] && head.length > 1) return last === 'る' && /[いきぎしじちにひびみりえけげせぜてでねへべめれ居見着寝出]る$/u.test(head) ? 'v1' : `v5${last}`;
  return null;
}
const LINE_LASTS = ['る', 'い', 'う', 'く', 'す', 'む', 'つ', 'ぐ', 'ぶ', 'ぬ'];
const LINE_ROUGH = { え: 'わよや', け: 'かこ', げ: 'がご', せ: 'さそ', て: 'た', で: 'だど', ね: 'な', べ: 'ば', め: 'まも', れ: 'らろ' };
const LINE_FUSED = { か: 'け', さ: 'せ', た: 'て', な: 'ね', ま: 'め', ら: 'れ', ご: 'げ', が: 'げ', だ: 'で', ば: 'べ', わ: 'え' };

/** The words of one line, in order: { at, end, base, r, kind, sure }. `base` is the dictionary form, `r` its reading. */
function lineWords(text) {
  lineFresh();
  if (LINE_FORMS.last.text !== text) LINE_FORMS.last = { text, words: lineWay(text) };
  return LINE_FORMS.last.words;
}
/** 0 no letter, 2 a kanji, 3 a katakana, 1 another. */
const lineSign = (one) => (/[^\p{L}\p{N}々〆ヶー・]/u.test(one) ? 0 : /[ァ-ヵー]/u.test(one) ? 3 : LINE_HAN.test(one) ? 2 : 1);
function lineWay(text) {
  const s = String(text ?? ''), n = s.length, small = lineSmall();
  const best = Array.from({ length: n + 1 }, () => new Map()); // place → class of the word before → the way there
  best[0].set('^', { cost: 0, word: null, from: null });
  const signs = Array.from({ length: n }, (_, i) => lineSign(s.charAt(i)));
  const pieces = new Map();
  let from = 0;
  for (const piece of linePieces(s)) { pieces.set(from, piece.length); from += piece.length; }
  const at = (i) => {
    const words = [], first = s.charAt(i);
    const add = (end, kind, cost, word) => { if (end > i && end <= n) words.push({ at: i, end, kind, cost, ...word }); };
    if (!/[\p{L}\p{N}々〆ヶー]/u.test(first)) { add(i + 1, '^', 0, { base: '', mark: true }); return words; }
    const latin = /^[0-9０-９A-Za-zＡ-Ｚａ-ｚ]+(?:[.,．，][0-9０-９]+)?/u.exec(s.slice(i, i + 40));
    if (latin) { add(i + latin[0].length, /[0-9０-９]/u.test(first) ? '#' : 'N', 8, { base: latin[0] }); return words; }
    const counted = /^[一二三四五六七八九十百千万億何数]+/u.exec(s.slice(i, i + 12));
    if (counted) add(i + counted[0].length, '#', counted[0].length > 1 ? 9 : 12, { base: counted[0], count: true });
    const kata = /^[\p{Script=Katakana}ー]+/u.exec(s.slice(i, i + 24));
    if (kata) add(i + kata[0].length, 'N', 12, { base: kata[0], unknown: !app.D.dict?.[kata[0]] });
    for (let size = 1, han = false, kana = true; size <= 12 && i + size <= n && signs[i + size - 1]; size += 1) {
      const form = s.slice(i, i + size), sign = signs[i + size - 1];
      han ||= sign === 2;
      kana &&= sign === 3;
      if (small.has(form)) for (const { kind, base } of small.get(form)) add(i + size, kind, size === 1 ? 6 : 7, { base, small: true });
      const plain = kana ? lineHira(form) : form, entry = lineEntry(form) || (plain !== form && size > 1 ? lineEntry(plain) : null);
      if (entry && !(entry.written && size === 1)) {
        const level = entry.level ?? lineLevel(entry.head), kind = lineClass(entry.p);
        if (kind !== 'p' || size > 3) {
          let cost = han ? (size === 1 ? 14 : 10) : size === 1 ? (entry.seq ? 16 : 45) : size === 2 ? 17 : size === 3 ? 12 : 9;
          cost += Math.min(level, kind === 'I' && size > 3 ? 1 : 5) * (han ? 0.3 : 0.9) + (entry.written && level > 1 ? 6 : 0) + (entry.rare ? 2 : 0);
          if (kind === 'h' || kind === 's') {
            if (han && app.D.words?.[form]?.jlpt) add(i + size, 'N', cost, { base: form, r: app.D.words[form].r }); // 人, 前: a word of its own too
            cost = (size === 1 && !han ? 10 : 11) + (entry.written ? 9 : 0);
          }
          // what inflects is said with its endings, below
          if (!(lineState(entry.head, entry.p) && (kind === 'V' || !entry.p))) add(i + size, kind === 'p' ? 'N' : kind, cost, { base: entry.head, r: entry.r, seq: entry.seq, none: entry.none });
        }
      }
      // the word without its last kana, and every ending it can have from here
      for (const { verb, state, level } of lineStems(plain)) {
        const word = { base: verb.head, r: verb.r, stem: size, state, seq: verb.seq, none: verb.none };
        const own = (han ? 9 : size === 1 ? 14 : size === 2 ? 11.5 : 10) + level * (han ? 0.3 : 0.9) + (verb.written ? (level > 1 ? 4 : 1.5) : 0) + (verb.rare ? 1 : 0) + (!han && small.has(first) ? 1.5 : 0);
        for (const { end, kind, cost } of lineTails(s, i + size, state).values()) if (han || end - i > 1) lineAdd(add, end, kind, own + cost, word);
        const into = (state === 'v1' ? '' : LINE_ROWS[state[2]]?.[1]) + '込'; // 抱え込む, 考え込む: where no list has it, the first verb's
        if (han && s.startsWith(into, i + size) && !lineEntry(`${form}${into}む`)) for (const { end, kind, cost } of lineTails(s, i + size + into.length, 'v5む').values()) lineAdd(add, end, kind, own + 2 + cost, { ...word, stem: size + into.length, state: 'v5む' });
        if (state === 'adj' && form.endsWith('し') && s.startsWith(`${form}ゅう`, i)) lineAdd(add, i + size + 2, 'a', own + 2, word); // 苦しゅう
        if (state === 'adj') { // 痛え, うるせえ, すげー
          const from = han && size === 1 ? form : form.slice(0, -1) + (LINE_FUSED[form.slice(-1)] || '?');
          for (const long of ['え', 'ぇ', 'ー']) if (s.startsWith(from + long, i)) add(i + from.length + 1, 'V', own + 2, { ...word, fused: true });
        }
      }
    }
    for (let size = 2; size <= 5; size += 1) {
      const rough = /^(\p{Script=Hiragana}*)([えけげせてでねべめれ])(?:え|ぇ|ー)$/u.exec(s.slice(i, i + size));
      for (const kana of rough ? LINE_ROUGH[rough[2]] : '') {
        const head = lineEntry(`${rough[1]}${kana}い`);
        if (head && lineState(head.head, head.p) === 'adj') add(i + size, 'V', 11 + lineLevel(head.head) * 0.9, { base: head.head, r: head.r, rough: true });
      }
    }
    if (/^い(?:ら(?!れ|せ|し)|り(?:ま|そ))/u.test(s.slice(i, i + 3))) for (const { end, kind, cost } of lineTails(s, i + 1, 'v5る').values()) if (end - i > 2) lineAdd(add, end, kind, 9 + cost, { base: '要る', r: 'いる', stem: 1, state: 'v5る', seq: 1546640 });
    if (first === 'い') for (const { end, kind, cost } of lineTails(s, i + 1, 'v1').values()) if (end - i > 1) lineAdd(add, end, kind, 10 + cost, { base: '居る', r: 'いる', stem: 1 });
    for (const { end, kind, cost } of lineTails(s, i, 'suru').values()) if (end - i > 1 || kind === 'r') lineAdd(add, end, kind, (end - i === 1 ? 11 : 9) + cost, { base: 'する', r: 'する', stem: 0 });
    if (first === '来') for (const { end, kind, cost } of lineTails(s, i + 1, 'rai').values()) lineAdd(add, end, kind, 9 + cost, { base: '来る', r: 'くる', stem: 1 });
    for (const [kana, state] of [['く', 'kuru'], ['き', 'ki'], ['こ', 'ko']]) if (first === kana) {
      for (const { end, kind, cost } of lineTails(s, i + 1, state).values()) if (end - i > 1) lineAdd(add, end, kind, 11 + cost, { base: '来る', r: 'くる', stem: 0 });
    }
    if (/[おご御]/u.test(first) && LINE_HAN.test(s.charAt(i + 1))) {
      // お見え, ご注文, お逃げ(ください): the polite form of the word after it
      for (const word of at(i + 1)) if ((word.kind === 'N' || word.kind === 'R') && !word.unknown && word.end > i + 1) words.push({ ...word, at: i, kind: 'N', cost: word.cost + (word.kind === 'R' ? -4 : 4), polite: true });
    }
    const size = pieces.get(i);
    const piece = size ? s.slice(i, i + size) : ''; // no entry: a name, or a word the dictionary lacks
    if (piece && !(LINE_HAN.test(first) && lineEntry(piece)) && !(counted && size > 1)) {
      add(i + size, 'N', !LINE_HAN.test(piece) ? 20 + 3 * size : /\p{Script=Hiragana}/u.test(piece) ? 20 + 4 * size : 13 + 2 * size, { base: piece, unknown: true });
    }
    const named = /^\p{Script=Hiragana}{2,4}?(?=さん|くん|君|ちゃん|様)/u.exec(s.slice(i, i + 8))?.[0]; // けんじ|さん
    if (named && !small.has(named) && !(lineEntry(named) && lineLevel(lineEntry(named).head) < 4)) add(i + named.length, 'N', 2 + 8 * named.length, { base: named, unknown: true });
    add(i + 1, 'N', LINE_HAN.test(first) ? 21 : 30, { base: first, unknown: true });
    return words;
  };
  for (let i = 0; i < n; i += 1) {
    if (!best[i].size) continue;
    for (const word of at(i)) for (const [before, way] of best[i]) {
      const joined = (LINE_JOINS[before]?.[word.kind] ?? 0) + lineFit(s, way.word, word);
      const cost = way.cost + word.cost + joined, kind = word.mark ? '^' : word.kind, held = best[word.end].get(kind);
      if (!held || held.cost > cost) best[word.end].set(kind, { cost, word, from: way });
    }
  }
  const out = [];
  let way = [...best[n].values()].reduce((a, b) => (b.cost < a.cost ? b : a), { cost: Infinity });
  for (; way?.word; way = way.from) if (!way.word.mark) out.unshift(way.word);
  return out;
}
let jaLineSegmenter;
/** A text as the browser's segmenter cuts it. */
function linePieces(text) {
  if (jaLineSegmenter === undefined) jaLineSegmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
  return jaLineSegmenter ? [...jaLineSegmenter.segment(text)].map(({ segment }) => segment) : [];
}
const LINE_KINDS = { f: 'V', ん: 'V', t: 'T', r: 'R', a: 'A', x: 'X', n: 'N' };
function lineAdd(add, end, kind, cost, word) {
  add(end, LINE_KINDS[kind], cost, { ...word, form: kind });
}
/** What stands behind a person's name. */
const LINE_TITLED = /^(?:さん|くん|君|ちゃん|様)/u;
/** What two words side by side say against each other, beyond their classes. */
function lineFit(text, before, word) {
  const next = text.slice(word.end, word.end + 2);
  let cost = 0;
  if (word.form === 'ん' && !/^(?:の|な|だ|で|じ|ね|や|す|ち)/u.test(next)) cost += 12; // 何してんの, 逃げんな
  if (word.form === 'r' && next && !(word.polite ? /^(?:[しすせいにく]|で(?!す|し)|さ[せれ])/u : /^[\p{Script=Han}にはもや、。！？!?…」]/u).test(next)) cost += 5;
  if (word.small && word.kind === 'n' && word.base === 'のだ' && word.end - word.at === 1 && !/^(?:だ|で|じ|や|す|か)/u.test(next)) cost += 12;
  if (word.small && word.base === 'のだ' && word.end - word.at === 1 && /^だ[けか]/u.test(next)) cost += 6; // んだ|けど
  if (word.small && word.kind === 'f' && word.base === 'よ' && word.end - word.at === 2 && next && /[\p{L}]/u.test(next.charAt(0))) cost += 12; // すいたよう、
  if (word.form === 'ん' && word.base === 'なる' && /^[でだや]/u.test(next)) cost += 10; // 好き|なん|でしょ
  if (word.small && word.kind === 'c' && word.base === 'だ' && word.end - word.at === 1 && /^な/u.test(text.slice(word.at)) && !/^[\p{L}\p{N}]/u.test(next)) cost += 8; // また明日な
  if (word.kind === 'N' && word.end - word.at > 1 && LINE_TITLED.test(text.slice(word.end)) && !LINE_HAN.test(text.slice(word.at, word.end)) && LINE_HAN.test(word.base) && lineLevel(word.base) > 3) cost += 8; // けんじさん is no 検事
  if (word.stem && /^\p{Script=Hiragana}+さん$/u.test(text.slice(word.at, word.end))) cost += 8; // くま|さん
  if (word.base === 'する' && /^しお/u.test(text.slice(word.at, word.end))) cost += 12;
  if (word.form === 'x' && /(?:[^く]た|だ)って$/u.test(text.slice(word.at, word.end)) && /^(?:[！？!?]|[、 \u3000]?(?:本当|ほんと|ホント|マジ|まじ|嘘|うそ|ウソ|聞))/u.test(text.slice(word.end))) cost += 8; // 倒れた|って、本当？
  if (word.small && word.kind === 'n' && word.end - word.at === 3 && /じゃ$/u.test(text.slice(word.at, word.end)) && /^[なね]/u.test(next)) cost += 8; // ん|じゃない
  if (word.small && word.base === 'もの' && /^[がをもはにでとか]/u.test(next)) cost += 15; // 食うもの|も
  if (word.form === 'x' && word.base === 'ある' && word.end - word.at === 2) cost += 8; // あれ買って
  const touch = before?.end === word.at ? before : null, kana = !LINE_HAN.test(text.slice(word.at, word.end));
  if (word.rough && word.base === 'ない' && !/^[NpA]$/u.test(touch?.kind || '')) cost += 12; // ねえ、
  if (!before) return cost;
  if (touch?.kind === 'p' && /^[がをにもは]$/u.test(touch.base) && word.form === 'r' && next.charAt(0) === '、' && /[いきぎしちにびみり]$/u.test(text.slice(word.at, word.end))) cost -= 8; // 円安が|進み、
  if (word.small && word.base === 'みたい' && touch?.kind === 'p') cost += 14; // 映画を|みてえ
  if (word.stem && /て[えぇ]$/u.test(text.slice(word.at, word.end)) && next.charAt(0) === 'や') cost += 12; // まけて|えや
  if (touch?.form === 't' && /^んから/u.test(text.slice(word.at)) && word.small && word.kind === 'n' && word.end - word.at === 1) cost -= 20; // 忘れとって|ん|から
  if (touch?.base === 'を' && word.form === 'x') cost -= 4; // 自信を|持て
  if (touch && word.stem && /^(?:なる|成る)$/u.test(word.base) && (touch.kind === 'A' || touch.base === 'に')) cost -= 4; // 遅く|なって
  if (word.small && word.base === 'や' && word.end - word.at > 2 && !/^[NnV#]$/u.test(touch?.kind || '')) cost += 12; // 先にやった
  if (touch && kana && word.stem && /^[Nn]$/u.test(touch.kind) && /^(?:[はがをもにとで]|から)/u.test(text.slice(word.at, word.end)) && lineLevel(word.base) > 0) cost += 4; // 話|は|やめて, んだ|から|もう
  if (before.kind === 'h' && word.stem && LINE_HAN.test(before.base)) cost += 8; // 不足して is no 不 + 足して
  if (word.small && word.at === before.end) {
    if (before.form === 't' && word.kind === 'p' && !/^(?:は|も|から|さえ|こそ)$/u.test(word.base)) cost += 6;
    if (before.kind === 'V' && word.kind === 'c' && /^(?:です|でしょう|だろう|じゃない|なら|っす|じゃ|やろう)$/u.test(word.base)) cost -= 7;
    if (before.kind === 'V' && word.kind === 'p' && /^(?:の|から|より|ほど|だけ|まで|くらい|ぐらい|ばかり|ばっかり|ばっか|なんて|しか|とか|って|に)$/u.test(word.base)) cost -= 7;
  }
  return cost;
}
/** The readings of a word's kanji as it stands here, in order: [[from, to, kana], …] within it, or null when its dictionary
 * reading doesn't say which kana are whose. */
function lineRuby(text, word, r = word.r) {
  const surface = text.slice(word.at, word.end), polite = word.polite ? 1 : 0, base = word.base;
  if (!r || !LINE_HAN.test(surface)) return null;
  const parts = base.split(/([\p{Script=Han}々〆ヶ]+)/u).filter(Boolean);
  const said = new RegExp(`^${parts.map((part) => (LINE_HAN.test(part) ? '(.+?)' : lineHira(part))).join('')}$`, 'u').exec(lineHira(r));
  if (!said) return null;
  const out = [];
  if (word.fused && base.length === 2) { // 痛え: いて
    const kana = lineHira(r).slice(0, -1);
    return [[0, 1, kana.slice(0, -1) + ({ ...LINE_FUSED, や: 'え' }[kana.slice(-1)] || kana.slice(-1))]];
  }
  let from = 0, run = 0;
  for (const part of parts) {
    const at = polite + from;
    if (LINE_HAN.test(part)) {
      run += 1;
      if (surface.startsWith(part, at)) out.push([at, at + part.length, /(?:^|[^出])来る$/u.test(base) && from + part.length === base.length - 1 ? lineComes(surface.slice(at + part.length)) : said[run]]);
      else if (out.length || from) return null;
    }
    from += part.length;
  }
  // a helper after its て that is written in kanji: 持って行く, 見て下さい
  const done = polite + base.length - 1;
  for (const more of surface.slice(Math.max(done, out.at(-1)?.[1] ?? 0)).matchAll(/[\p{Script=Han}]/gu)) {
    const at = Math.max(done, out.at(-1)?.[1] ?? 0) + more.index, here = more[0];
    const kana = here === '来' ? lineComes(surface.slice(at + 1)) : { 行: 'い', 過: 'す', 下: 'くだ', 頂: 'いただ', 欲: 'ほ', 参: 'まい', 込: 'こ' }[here];
    if (!kana) return null;
    out.push([at, at + 1, kana]);
  }
  return out.length ? out : null;
}
/** 来 before this: く(る), こ(ない), き(た). */
function lineComes(rest) {
  return /^(?:る|れば)/u.test(rest) ? 'く' : /^(?:な[いかくけきんぁ]|ねえ|ず|ぬ|ん|よう|い(?!た|て)|られ|させ|れ|へん)/u.test(rest) ? 'こ' : 'き';
}
/** The forms whose rows a line still needs before its words and readings can be chosen: every stretch of its kanji, then the
 * dictionary forms of the words found in it. */
function lineMissing(text) {
  const forms = new Set(), missing = () => [...forms].filter((form) => !app.D.dictionaryCompleteForms?.has(form));
  for (const [run] of text.matchAll(/[\p{Script=Han}々〆ヶ]+/gu)) for (let i = 0; i < run.length; i += 1) {
    for (let size = 1; size <= 6 && i + size <= run.length; size += 1) forms.add(run.slice(i, i + size));
  }
  for (const [own] of text.matchAll(/その[後間]/gu)) forms.add(own); // one word, and only the rows have it
  for (const [run] of text.matchAll(/\p{Script=Hiragana}{3,}/gu)) for (const piece of linePieces(run)) if (piece.length > 2 && !app.D.dict?.[piece] && !lineSmall().has(piece)) forms.add(piece);
  if (missing().length) return missing();
  for (const word of lineWords(text)) {
    if (!LINE_HAN.test(text.slice(word.at, word.end))) continue;
    if (LINE_HAN.test(word.base)) forms.add(word.base);
  }
  for (const form of lineJoined(text, lineWords(text))) forms.add(form);
  if (missing().length) return missing();
  for (const { sense } of lineDoors(text)) if (sense?.door.seq && !app.dictionaryRowsForForm(sense.door.b).some((row) => String(row[0]) === String(sense.door.seq))) forms.add(sense.door.b);
  return missing();
}
/** What may be one word more than the lists say: two that touch (落とし|物, 引き|際, 斬り|捨てる), the polite form of a word (お|化け),
 * and a word in kana that only the rows know. */
function lineJoined(text, words) {
  const forms = [];
  words.forEach((word, i) => {
    const next = words[i + 1], own = text.slice(word.at, word.end);
    if (word.unknown && word.end - word.at > 1) forms.push(own);
    if (word.polite) forms.push(text.charAt(word.at) + word.base, own);
    if (word.stem && LINE_HAN.test(own) && own.length <= word.stem + 1) forms.push(own); // 答え|合わせ: no form of 合わす
    if (/さん$/u.test(own + text.slice(word.end, word.end + 2)) && LINE_HAN.test(own)) forms.push(own + 'さん');
    if (!LINE_HAN.test(own) && word.base && !word.unknown && !word.none && !app.D.dict?.[word.base]) forms.push(word.base);
    if (next?.at !== word.end || !/^[NR]$/u.test(word.kind) || word.small || next.small || next.unknown || !/^[NRVTXs]$/u.test(next.kind) || (!LINE_HAN.test(own) && !(next.stem && /^\p{Script=Hiragana}{2,3}$/u.test(own)))) return; // こじ|開ける
    const surface = text.slice(next.at, next.end), base = next.polite ? '' : next.base;
    if (base && (base === surface || LINE_HAN.test(base.charAt(0)))) forms.push(own + base);
  });
  return forms.filter((form) => form.length <= 8);
}
/** A kanji no word was found for, or none for the kana behind it, with these kana: the app's own lookup knows the forms it may be a part of. */
function lineDoubts(text) {
  const doubts = [];
  lineWords(text).forEach((word, i, words) => {
    const own = text.slice(word.at, word.end), after = /^\p{Script=Hiragana}{1,6}/u.exec(text.slice(word.end))?.[0];
    const cut = word.unknown || (words[i + 1]?.unknown && words[i + 1].at === word.end); // 片|づ|け
    if (cut && after && LINE_HAN.test(own)) doubts.push([own, { after }]);
  });
  return doubts;
}
const SLICE = 8; // ms of work before the page gets its turn
const turn = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((go) => setTimeout(go, 0)));
/** One thing after the other, a slice at a time, so that the film and the page go on. */
export async function inSlices(things, work) {
  let from = performance.now();
  for (const thing of things) {
    if (performance.now() - from > SLICE) {
      await turn();
      from = performance.now();
    }
    await work(thing);
  }
}
/** Those rows, fetched, for one line or a whole film, a hundred lines at a time, each form asked for once (食べる is in every
 * other line); false when the dictionary doesn't answer. */
async function ensureLineRows(lines) {
  lineFresh();
  if (!LINE_WORDS.kana) { // made once, in slices
    const kana = new Map();
    await inSlices([() => linePieces('あ'), ...lineLists(kana)], (some) => void some());
    LINE_WORDS.kana ??= kana;
  }
  for (let all = [lines].flat(), i = 0; i < all.length; i += 100) {
    const asked = new Set();
    let open = all.slice(i, i + 100);
    for (let round = 0; open.length && round < 9; round += 1) {
      const forms = new Set(), left = [], jobs = [];
      await inSlices(open, (text) => {
        const missing = lineMissing(text), doubts = missing.length || asked.has(text) ? [] : lineDoubts(text);
        if (!missing.length) asked.add(text);
        if (missing.length || doubts.length) left.push(text);
        else lineKeep(text);
        for (const form of missing) forms.add(form);
        for (const [own, context] of doubts) jobs.push(() => app.ensureJapaneseLookupRows(own, context));
      });
      for (const form of forms) jobs.push(() => app.ensureDictionaryRowsForForm(form));
      await inSlices(Array.from({ length: Math.ceil(jobs.length / 50) }, (_, k) => jobs.slice(k * 50, k * 50 + 50)), (some) => Promise.all(some.map((job) => job())));
      // the app's first lookup by entry makes a table of its own: that too in a turn of its own
      if (!i && !round) await inSlices([...forms].slice(0, 1), (form) => void app.lookup(form, app.dictionaryRowsForForm(form)[0]?.[0]));
      open = left;
    }
    if (open.length) return false;
  }
  return true;
}
/** The reading all the entries of this written form agree on, the common ones before the rest: '' when they don't, null
 * when there is none. */
function lineOne(form) {
  const rows = app.dictionaryRowsForForm(form).filter((row) => row[4].includes(form)), common = rows.filter((row) => row[8]);
  const kana = new Set((common.length ? common : rows).map((row) => app.lookup(form, row[0])?.r || ''));
  const [one = null] = kana;
  return kana.size > 1 || /[\p{Script=Katakana}～]/u.test(one || '') ? '' : one; // 打 is ダース, too
}
/* ---- the sure readings of a line ---------------------------------------------------------------------------------
 * A false reading is worse than none. A word is read where all its common entries agree (lineOne); where they don't, only
 * by the kana around it (LINE_ALONE), or as the graded word is read where the articles' own readings show that one at least
 * 98 times in 100 (LINE_GRADED). A kanji behind or in front of another word, or after a number, is read only as one of the
 * few that are always said the same there. Anything else stays without a reading. */
/** [reading, what stands before (the class of the word before it, then the text), what follows, the word as it stands]:
 * the first rule that fits holds; none fits, or '': not sure. */
const TEN_MINUTES = /(?:あと|後|まだ|約|残り|時|から|まで|徒歩|[歩走][いっ]て|(?<![これそあけ])で)$/u;
const LINE_ALONE = {
  某: [['それがし', /^\^/u, /^[はがもの、]/u]],
  殿: [['との', /^[\^L]/u]],
  一日: [['ついたち', /月$/u], ['いちにち']], 外: [['', /[そこ其此以]の$/u], ['そと']], 下: [['', /の$/u, /^[でにへ]/u], ['した']], 後: [['', /の$/u, /^[、も]/u], ['', null, /^に(?![しすな])/u], ['あと']],
  空: [['', null, /^[のだにっできい]/u], ['そら']], 君: [['きみ', /^[\^pqfcTXAhL]/u]], 風: [['ふう', /(?:[こそあど]んな|という|ような|ういう)$/u, /^[にな]/u], ['', /[なたる]$/u, /^[にな]/u], ['かぜ']],
  金: [['', /^N/u], ['', null, /^(?:さん|くん|君|ちゃん|様)/u], ['', null, /^[の色メ]/u], ['かね']], 間: [['あいだ', /(?:その|この|ている|てる|長い|の)$/u, /^(?:[、はもずじ]|に(?!合))/u]], 内: [['うち', /^V|[のそ]の$/u]],
  年: [['とし', /^[\^LV]|[のはがも]$/u]], 月: [['つき', /^[\^LV]|[のはがも]$/u]], 度: [['たび', /^[LV]|の$/u]], 実: [['じつ', null, /^[はにの]/u]], 分: [['ぶん', /^[LV]/u]], 次: [['', null, /^\p{Script=Katakana}/u], ['つぎ']], 様: [['さま', /^[Ns]/u]],
  側: [['', /の$/u, /^に/u], ['がわ']], 訳: [['わけ', /^[LV]|な$/u]], 頃: [['ころ', /^[LV]|の$/u], ['ごろ', /時$/u]], 所: [['ところ', /^[LV]|の$/u]], 通り: [['とおり', /^[LV]|の$/u]],
  方: [['かた', /^R/u], ['ほう', /^[LV]|の$/u, /^が(?:い[いい]|良|よ|ま[しだ]|先|ず|も|早|楽|安|好|大)/u]], 後に: [['', /の$/u], ['あと', /^p/u]], 何時: [['なんじ', null, /^(?:に|だ|です|頃|ご)/u]],
  今日: [['', null, /^(?:[のでに的]|まで)/u], ['きょう']], 人気: [['', null, /^[のが][な無]/u], ['にんき']], 上手: [['うま', null, /^(?:く|い(?![るたなま]))/u], ['', null, /^(?:から|へ|に出)/u], ['じょうず']], 下手: [['', null, /^(?:から|へ|に出|の方)/u], ['へた']],
  十分: [['', TEN_MINUTES], ['じゅうぶん', null, /^(?:に(?![一二三\d])|な|だ|です|でし|じゃ|すぎ|過ぎ|足り|ご|$|[。、！!?？])/u]], 何と: [['', null, /^(?![言云])\p{Script=Han}/u], ['なんと']], 此: [['こ', null, /^の/u]], 其: [['そ', null, /^の/u]], 上野: [['うえの']], 八本: [['はっぽん']], 十本: [['じゅっぽん']], 夜: [['', null, /^[がはも][明更ふ]/u], ['よる']],
  何: [['なん', null, /^(?:[%％]|だ|な[のん]|で[すしもきあ]|[のて]|と[言いかな])/u], ['', null, /^[でとっやら]/u], ['なに', null, /^(?:言[いうえおっわ]|考え|[見食飲買聞笑泣怒思持作着書読探待][べきっいわおみんてるり])/u], ['', null, /^\p{Script=Han}/u], ['なに']], 数: [['かず', null, /^[をがはのにもで]/u]],
  出る: [['', /^R/u], ['でる']], 入る: [['いる', /^R|気に$/u], ['', /(?:恐れ|痛み|念の|堂に)$/u], ['はいる']], 行く: [['', /[をもがは]$/u, null, /^行っ/u], ['いく']], 通る: [['', null, null, /^通っ/u], ['とおる']],
  入れる: [['いれる', /を[^、。]{0,6}$/u], ['いれる', null, null, /^入れ(?:[てとよろ]|ち|なさい|とい)/u]], 触れる: [['ふれる', /に$/u]], 触る: [['', null, null, /^触れ/u], ['さわる']], // 予約しないと入れない: はいれない
  描く: [['かく', /[絵図画]を$/u]], 背: [['せ', null, /^[がもは](?:高|低|伸|ちい|小)/u]],
  開く: [['ひらく', /を$/u], ['あく', /(?:ドア|扉|戸|鍵|窓|穴)[がはも]$/u]], 良い: [['よい', null, null, /^良[^い]/u]], 早い: [['', null, null, /^早よ$/u], ['はやい']],
};
const LINE_GRADED = new Set(('人 中 上 日 前 音 店 時 頭 眼 心 力 本 彼 子 秋 先 字 石 地 門 街 息 娘 裏 詩 歯 客 事 物 私 日本 主人 悪い 大勢 居る 開ける 降る 止まる 着く 支える 回る 破れる 打つ 吐く 早い 出来 包む 破る ' +
  '甘い 株 目標 一時 正面 限り 父 母 国 昨日 一人 二人 大人 今 男 女 水 火 木 土 品 円 他人 工場 左右 一言 自ら 暖かい 温かい 怒る 中継 化ける').split(' '));
/** Said two ways within one entry, or as another word: never sure by the kanji alone. */
const LINE_UNSURE = new Set(('皆 家 他 早 高 得 適 明日 昨夜 身体 市場 上る 下る 止める 得る 抱く 描く 避ける 被る 空く 空ける 辛い 寂しい 初める 生る 生 神 場 湯 直 直に 傍 末 頬 注ぐ 札 退く 退ける 留める 塵 灯 陽 偽 薄 墓石 大家 故郷 住居 悪口 梅雨 一行 一分 四分 五分 ' +
  '一月 彼の 他の 上の 羽 主 大 位 床 表 角 背 額 面 縁 二分 三分 六分 七分 八分 九分 盛り 風車 色紙 年月 値 相 碑 火口 経 正 上田').split(' '));
/** Behind another word (加害者, 田中君), in front of one (新記録), after a number (三年): said so nearly every time there. */
const LINE_BEHIND = lineTable('者しゃ 版ばん 型がた 等とう 市し 後ご 年ねん 円えん 前まえ 内ない 君くん 様さま 語ご 側がわ 店てん 品ひん 歳さい 度ど 期き 界かい 体たい 化か 式しき 的てき 長ちょう 員いん 館かん 室しつ 課か 部ぶ 会かい 省しょう 県けん 都と 府ふ 区く 駅えき 線せん 号ごう 代だい 賞しょう ' +
  '誌し 費ひ 料りょう 用よう 系けい 性せい 感かん 機き 院いん 園えん 隊たい 団だん 班はん 屋や 達たち 氏し 席せき 券けん 証しょう 点てん 産さん 製せい 類るい 書しょ 録ろく 論ろん 学がく 法ほう 罪ざい 犯はん 目め 庁ちょう 圏けん 談だん 編へん 国こく 表ひょう 頃ごろ 量りょう 率りつ 権けん 税ぜい 病びょう ' +
  '科か 派は 軍ぐん 便びん 番ばん 戦せん 状じょう 業ぎょう 会社がいしゃ 不足ぶそく 通り:どおり');
const LINE_FRONT = lineTable('新しん 全ぜん 各かく 両りょう 副ふく 元もと 非ひ 再さい 最さい 旧きゅう 現げん 当とう 毎まい 同どう 超ちょう 未み 無む 不ふ 低てい 高こう 総そう 本ほん 某ぼう 名めい 初はつ 反はん 多た 急きゅう 悪あく 第だい 約やく 計けい 満まん');
const LINE_COUNTED = lineTable('年ねん 月がつ 時じ 円えん 歳さい 才さい 度ど 番ばん 号ごう 枚まい 台だい 名めい 次じ 位い 億おく 万まん 回かい 個こ 件けん 点てん 冊さつ 秒びょう 倍ばい 割わり 社しゃ 代だい 条じょう 階かい 着ちゃく 人にん 日にち 分ふん 時間じかん 年間ねんかん 週間しゅうかん 秒間びょうかん 番目ばんめ ' +
  '番線ばんせん 号車ごうしゃ 号室ごうしつ 人目にんめ 年前ねんまえ 年後ねんご 年生ねんせい 時半じはん 時間前じかんまえ 時間後じかんご 丁目ちょうめ 番地ばんち 万円まんえん 千円せんえん 百円ひゃくえん 億円おくえん 人分にんぶん');
const LINE_ALL_OVER = /^(?:今日|明日|今年|一日|一晩|一年|世界|国|町|街|村|体|部屋|学校|日本)$/u;
/** Words that stand by themselves in front of another: 私今日行く, 皆元気. */
const LINE_FREE = /^(?:今|私|僕|俺|彼|昔|朝|夜|昼|誰|何|皆|今日|明日|昨日|昨夜|今夜|今朝|今晩|毎.|先週|来週|今週|今月|先月|来月|去年|来年|今年|最近|一番|全部|全員|時々|結局|本当|一度|二度|今回|当時|普段|大体|絶対|随分|多分|突然|結構|正直|実際|全然|一体|一緒)$/u;
const LINE_ONES = { '': '', 一: 'いち', 二: 'に', 三: 'さん', 四: 'よん', 五: 'ご', 六: 'ろく', 七: 'なな', 八: 'はち', 九: 'きゅう' };
function lineTable(words) {
  return new Map(words.split(' ').map((word) => /^([^:]+):(.+)$/u.exec(word)?.slice(1) || /^(\p{Script=Han}+)(.+)$/u.exec(word).slice(1)));
}
/** A number below ten thousand in front of this counter (三 さん, 四時 よ, 一回 いっ, 三百 さんびゃく), or '' where it is said two ways. */
function lineNumber(number, counter, kana) {
  if (/^[何数]$/u.test(number)) return number === '何' ? 'なん' : 'すう';
  const [whole, th = '', hu = '', te = '', one = ''] = /^(?:([二三四五六七八九]?千)?([二三四五六七八九]?百)?([二三四五六七八九]?十)?([一二三四五六七八九])?)$/u.exec(number) || [];
  if (!whole) return '';
  const big = (part, unit, odd) => (part ? odd[part.slice(0, -1)] ?? LINE_ONES[part.slice(0, -1)] + unit : '');
  let last = LINE_ONES[one];
  if (one === '四' && /^[年時人円]/u.test(counter)) last = 'よ';
  else if (counter === '月') last = { 四: 'し', 七: 'しち', 九: 'く' }[one] ?? last;
  else if (/^時/u.test(counter)) last = { 七: 'しち', 九: 'く' }[one] ?? last;
  else if ((one === '七' || one === '九') && /^(?:[人年]|$)/u.test(counter)) return '';
  if (!counter && one === '四') return '';
  const said = big(th, 'せん', { 三: 'さんぜん', 八: 'はっせん' }) + big(hu, 'ひゃく', { 三: 'さんびゃく', 六: 'ろっぴゃく', 八: 'はっぴゃく' }) + big(te, 'じゅう', {}) + last;
  if (/^[かきくけこさしすせそたちつてと]/u.test(kana)) {
    if (/(?:いち|はち|じゅう)$/u.test(said)) return said.slice(0, -1) + 'っ';
    if (/(?:ろく|ひゃく)$/u.test(said) && /^[かきくけこ]/u.test(kana)) return said.slice(0, -1) + 'っ';
  }
  return said;
}
/** The reading of the word at this place of the line, as its dictionary form is read, or '' when it isn't sure. */
function lineSaid(text, words, at) {
  const word = words[at], base = word.base, before = words[at - 1], next = words[at + 1], rest = text.slice(word.end);
  const surface = text.slice(word.at + (word.polite ? 1 : 0), word.end), single = surface.length === 1;
  const touch = before?.end === word.at ? text.charAt(word.at - 1) : '', number = touch && (before.kind === '#' || /[0-9０-９]$/u.test(touch));
  if (word.unknown || /^[そこあ]の[後他間外]$/u.test(base)) return '';
  if (word.none && word.kind === 'N') return word.r; // 味見: in no list, and read one way
  if (base === '君' && touch && before.kind === 'N' && /\p{Script=Hiragana}$/u.test(touch)) return before.unknown || lineLevel(before.base) > 4 ? 'くん' : ''; // たかし君
  if (number && !word.polite && (LINE_COUNTED.has(base) || /^[年月日時人分]/u.test(base))) {
    const said = text.slice(before.at, before.end);
    if (base === '日' && !(/[0-9０-９]{2}$/u.test(said) && !/(?:^|[^0-9０-９])(?:10|14|20|24|１０|１４|２０|２４)$/u.test(said))) return '';
    if (base === '人' && /(?:^|[^0-9０-９])[12１２一二]$/u.test(said)) return '';
    if (base === '階' && /[3３三]$/u.test(said)) return '';
    if (base === '分' && /^の[0-9０-９一二三]/u.test(rest)) return ''; // 3分の2
    if (base === '分') return /[2579２５７９]$/u.test(said) ? 'ふん' : /[134680１３４６８０]$/u.test(said) ? 'ぷん' : '';
    return LINE_COUNTED.get(base) || '';
  }
  if (number) return '';
  if (/^来えへん/u.test(surface)) return ''; // けえへん, こえへん
  if (/[一二三四五六七八九]、$/u.test(text.slice(0, word.at)) && /^[一二三四五六七八九十]/u.test(surface)) return ''; // 二、三日: にち
  const free = (one) => LINE_FREE.test(one.base) || one.kind === 'A' || /\badverb\b/u.test(app.D.dict?.[one.base]?.p || '');
  const joined = touch && /[\p{Script=Han}々\p{Script=Katakana}ーA-Za-z]/u.test(touch) && !free(before);
  const ahead = next?.at === word.end && LINE_HAN.test(text.charAt(word.end)) && /^[N#sh]$/u.test(next.kind) && !/に$/u.test(next.base); // a verb behind it: 腹減った
  if (base === '中' && touch && LINE_HAN.test(touch)) return /suru/u.test(app.D.dict?.[before.base]?.p || '') ? 'ちゅう' : LINE_ALL_OVER.test(before.base) ? 'じゅう' : ''; // 勉強中, 一日中
  if (base === '者' && /na-adjective/u.test(app.D.dict?.[before?.base]?.p || '')) return ''; // 無礼者
  if (single && touch && /^[RN]$/u.test(before.kind) && /[いきぎしちにびみりえけげせてねべめれ]$/u.test(touch) && before.base !== text.slice(before.at, before.end).replace(/\p{Script=Han}/gu, '') &&
    !before.small && !/^[方物者]$/u.test(base)) return ''; // うなり声: ごえ, 引き際: ぎわ
  if (joined) {
    if (/^付[くけ]/u.test(base)) return ''; // 意味付ける: づ
    if (/[\p{Script=Katakana}ー]/u.test(touch) && /^[人中上内]$/u.test(base)) return { 人: 'じん', 中: 'ちゅう', 上: 'じょう', 内: 'ない' }[base];
    if (single || LINE_BEHIND.has(base)) return LINE_BEHIND.get(base) || '';
    if (/[^にな]$/u.test(surface) && /\p{Script=Hiragana}$/u.test(surface) && /^[RN]$/u.test(word.kind)) return ''; // 作り, 付き, 好き: づくり, つき, ずき
  } else if (single && ahead && !free(word)) return (next.end - next.at > 1 && LINE_FRONT.get(base)) || '';
  if (single && /[（(・「]$/u.test(text.slice(0, word.at)) && /^[）)・」]/u.test(rest)) return '';
  if (/^(?:さん|ちゃん|様|上)/u.test(rest) && /^[父母兄姉]$/u.test(base)) return { 父: 'とう', 母: 'かあ', 兄: 'にい', 姉: 'ねえ' }[base];
  if (/い$/u.test(base) && /^(?:う|しゅう)/u.test(surface.slice(base.length - 1 - (/しい$/u.test(base) ? 1 : 0)))) return ''; // 痛うて: いとうて
  const rules = LINE_ALONE[base];
  if (rules) {
    const left = (touch ? before.kind : '^') + text.slice(Math.max(0, word.at - 8), word.at);
    return rules.find(([, was, then, own]) => (!was || was.test(left)) && (!then || then.test(rest)) && (!own || own.test(surface)))?.[0] || '';
  }
  if (LINE_UNSURE.has(base)) return '';
  const graded = app.D.words?.[base]?.r, quick = app.D.dict?.[base]?.r, one = lineOne(base);
  const [, count, counter] = (!quick && !graded && /^([一二三四五六七八九十百千]+)(\p{Script=Han}+)$/u.exec(base)) || []; // 二時, 二十年
  if (LINE_COUNTED.has(counter) && !app.dictionaryRowsForForm(base)[0]?.[8]) {
    const first = lineNumber(count, counter, LINE_COUNTED.get(counter));
    return first && !/^[人日分階]/u.test(counter) ? first + LINE_COUNTED.get(counter) : '';
  }
  if (one === '' || LINE_GRADED.has(base)) return LINE_GRADED.has(base) ? lineHira(graded || quick || '') : '';
  if (one === null) return quick || graded ? lineHira(quick || graded) : '';
  if (!quick && !graded && /^(?:さん|くん|君|ちゃん|様|氏|先生|殿)/u.test(rest) && !app.dictionaryRowsForForm(base)[0]?.[8]) return ''; // 上野さん
  if (!quick && !graded && /^\p{Script=Han}{2}$/u.test(base) && !app.dictionaryRowsForForm(base)[0]?.[8]) return ''; // a rare word, and as often a name: 上田, 金子
  if (!quick && !graded && new Set(app.dictionaryRowsForForm(base)[0]?.[5].filter((kana) => /^\p{Script=Hiragana}/u.test(kana))).size > 1) return ''; // 這い上る: あがる, のぼる
  return [quick, graded].filter(Boolean).every((kana) => lineHira(kana) !== one) && (quick || graded) ? '' : one;
}
/** The sure reading of a word's dictionary form, and of a number as it is said here (十 じゅっ before 分). */
function lineRead(text, words, at) {
  const word = words[at], next = words[at + 1];
  if (word.kind !== '#' || !word.count) return lineSaid(text, words, at);
  const counter = next?.at === word.end ? next.base : '', kana = LINE_COUNTED.get(counter);
  if (/^[何数]$/u.test(word.base) && !kana) return lineSaid(text, words, at);
  return kana || !LINE_HAN.test(text.charAt(word.end)) ? lineNumber(word.base, counter, kana || '') : '';
}
/* ---- the words to touch -----------------------------------------------------------------------------------------
 * One door for each word of the line, with its endings, and the entry it opens: the one that is read as the word is read
 * here. What the dictionary doesn't have as one word opens as its honest parts (お|代官, 二|時), or not at all. */
/** The entry of a dictionary form with this reading, as the app's lookup takes it ({ b, r, seq }), or null. */
function lineOpens(base, r, seq) {
  if (seq) return { b: base, r: r || app.lookup(base, seq)?.r || '', seq };
  const quick = app.D.dict?.[base], same = (kana) => lineHira(String(kana || '')) === lineHira(r || '');
  if (quick && (!r || same(quick.r))) return { b: base, r: quick.r };
  const rows = app.dictionaryRowsForForm(base).filter((row) => row[1] === base || row[4].includes(base) || row[5].includes(base));
  const row = r ? rows.find((one) => one[5].some(same)) : rows[0];
  if (row) return { b: base, r: r || app.lookup(base, row[0])?.r || '', seq: row[0] };
  const listed = app.D.words?.[base];
  return listed && same(listed.r) ? { b: base, r: listed.r } : null;
}
/** A noun made of a verb (飲み) opens the verb where the dictionary has no such noun. */
function lineMade(base, r) {
  const last = base.slice(-1), row = Object.entries(LINE_ROWS).find(([, kana]) => kana[1] === last)?.[0];
  if (!LINE_HAN.test(base) || base.length < 2) return null;
  for (const end of [row, last + 'る']) {
    const verb = end && lineEntry(base.slice(0, -1) + end), said = end && r ? r.slice(0, -1) + end : '';
    if (verb && lineState(verb.head, verb.p) && (!said || lineHira(verb.r || '') === lineHira(said))) return lineOpens(verb.head, said);
  }
  return null;
}
/** Words in kana that are another word in this place. */
function lineMeant(text, words, at) {
  const word = words[at], before = words[at - 1], left = text.slice(0, word.at), right = text.charAt(word.end);
  const alone = (!left || /[、。！？!?…「 \u3000]$/u.test(left)) && (!right || /[、。！？!?…」 \u3000]/u.test(right));
  if (word.base === 'そう' && before?.end === word.at && (before.kind === 'V' || before.kind === 'c')) return { b: 'そう', r: 'そう', seq: 1006610 }; // 来るそうだ
  if (word.base === '空く' && !/(?:腹|はら|なか|電車|バス|道|道路|店|車内|店内)[がはも]?$/u.test(left)) return { b: '空く', r: 'あく', seq: 1586270 }; // 席が空く, 土曜空いてる
  if (word.base === 'やろう' && /(?:ばか|バカ|馬鹿|くそ|クソ|この|あの|その|どの)$/u.test(left)) return { b: '野郎', r: 'やろう' };
  if (word.base === '十分' && TEN_MINUTES.test(left)) return { b: '十分', r: 'じゅっぷん', seq: 1335070 };
  if (word.base === 'まあ' && /^だだよ/u.test(text.slice(word.end))) return { b: 'まだ', r: 'まだ' }; // もういいかい、まあだだよ
  if (word.base === 'に' && alone) return { b: '二', r: 'に' }; // いち、に、さん
  if (word.base === 'さん' && (!left || /[、。！？!?…「 \u3000]$/u.test(left))) return { b: '三', r: 'さん' };
  if (/^(?:つく|点く|付く)$/u.test(word.base) && !LINE_HAN.test(text.charAt(word.at))) {
    if (/(?:嘘|うそ|ウソ|ため息|溜息|悪態)を?$/u.test(left)) return { b: '吐く', r: 'つく', seq: 1444150 };
    if (/(?:気|手|傷|色|差|癖|力|目|味|決まり|けり|泥)[がもは]?$/u.test(left)) return { b: '付く', r: 'つく', seq: 1495740 };
  }
  return null;
}
const LINE_SMALL_SEQ = { もん: 2780660, なんて: 2089060, なあ: 2029110, ねえ: 2029080, やろう: 2083340 };
/** The doors of a line, in order: { at, end, b, sense, said, ruby }. `sense.door` is the entry as the app's lookup takes it, and
 * without one the app looks the text up itself; `said` how the word is read as it stands here; `ruby` [[from, to, kana]], only
 * where that is sure. */
function lineDoors(text) {
  const words = lineWords(text), { last } = LINE_FORMS;
  return (last.doors ??= lineOpened(text, words));
}
function lineOpened(text, words) {
  const doors = [];
  let word; // the one whose doors are put
  const put = (at, end, door, ruby = [], guess = ruby) => {
    let said = '', from = at;
    for (const [a, b, kana] of guess) { said += text.slice(from, a) + kana; from = b; }
    said += text.slice(from, end);
    doors.push({ at, end, word, b: door?.b || text.slice(at, end), ruby, ...(door ? { sense: { door } } : {}), ...(LINE_HAN.test(said) ? {} : { said }) });
  };
  const nothing = (own) => ({ b: own, r: '', seq: '0' }); // no entry of the app's: it says so, and opens no other word
  words.forEach((one, i) => {
    word = one;
    const { at, end, base } = word, own = text.slice(at, end), han = LINE_HAN.test(own), sure = han ? lineRead(text, words, i) : '';
    const r = sure || word.r || (LINE_HAN.test(base) ? '' : base);
    const over = (kana) => (kana && lineRuby(text, word, kana) || []).map(([a, b, k]) => [at + a, at + b, k]);
    const open = (door, kana = door?.r) => put(at, end, door, sure ? over(sure) : [], sure ? over(sure) : han ? over(kana) : []);
    if (word.none || (word.small && base === '-')) return open(nothing(own), r);
    if (word.kind === '#' && word.count) return put(at, end, (base === '何' && r && lineOpens(base, r)) || lineOpens(base, app.D.dict?.[base]?.r || lineNumber(base, '', '')) || lineOpens(base, ''), r ? [[at, end, r]] : []);
    const meant = lineMeant(text, words, i);
    if (meant) return open(meant);
    if (word.small) return open(lineOpens(base, base, LINE_SMALL_SEQ[base]) || lineOpens(base, ''));
    if (word.unknown) { // ほな and ごろ are in the rows; a name in kana (ゆうた, たかし君) is no 湯 and no 高し
      const row = LINE_TITLED.test(text.slice(end)) ? null : own.length > 1 && app.dictionaryRowsForForm(own).find((one) => one[1] === own || (one[8] && one[5].includes(own)));
      return put(at, end, /^[\p{Script=Hiragana}ー]+$/u.test(own) ? (row && lineOpens(own, '', row[0])) || nothing(own) : null);
    }
    if (word.polite) {
      const first = text.charAt(at), greets = app.D.dict?.[own]?.p === 'expression'; // お|久しぶり
      const whole = !greets && (lineOpens(own, first + r) || (app.dictionaryRowsForForm(own).some((row) => row[4].includes(own)) && lineOpens(own, '')));
      if (whole) return open(whole, whole.r.slice(1));
      if (word.stem || /[いきぎしちにびみりえけげせてねべめれ]$/u.test(base)) return open(lineOpens(base, r)); // お許し: 許し
      put(at, at + 1, lineOpens(first, first));
      return put(at + 1, end, lineOpens(base, r), sure ? over(sure) : [], over(r));
    }
    const door = lineOpens(base, r, word.seq);
    const [, count, counter] = (!door && /^([一二三四五六七八九十百千万]+)(\p{Script=Han}+)$/u.exec(base)) || [];
    if (count && LINE_COUNTED.has(counter)) { // 二時 is no entry read so: 二, 時
      const kana = /^[人日分階]/u.test(counter) ? '' : lineNumber(count, counter, LINE_COUNTED.get(counter)), to = at + count.length;
      put(at, to, lineOpens(count, app.D.dict?.[count]?.r || ''), kana ? [[at, to, kana]] : []);
      return put(to, end, lineOpens(counter, LINE_COUNTED.get(counter)) || lineOpens(counter, ''), kana ? [[to, end, LINE_COUNTED.get(counter)]] : []);
    }
    return open(door || lineOpens(base, '') || lineMade(base, r));
  });
  return doors;
}
/** Where the word ends and its ending begins: 食べ|ちゃった, 沸い|たら, 重|すぎて. A dictionary form is whole, and so is a noun;
 * of a phrase its first word: 気|をつけて, お世話|になって. */
function lineStop(text, { at, end, base, stem, state, polite, fused }) {
  if (stem === undefined || fused) return end;
  const own = at + (polite ? 1 : 0), first = /^.+?(?=を|[がにで](?:\p{Script=Han}|ない|なる|つく))/u.exec(base);
  if (first) return own + first[0].length;
  const from = own + (stem || 1), rest = text.slice(from, end);
  if (/..する$/u.test(base)) return from - 1; // びっくり|する
  if (rest.startsWith(base.slice(-1))) return from + 1;
  if (state === 'adj') return from + (/^く/u.test(rest) ? 1 : /^(?:かっ|けれ)/u.test(rest) ? 2 : 0);
  return Math.min(end, from + (/^(?:v5|aru)/u.test(state) || rest === 'ろ' ? 1 : 0));
}
/** Parts of speech that are no word to learn: particles, endings, what joins or greets. */
const LINE_SMALL_PARTS = /^(?:particle|conjunction|cop|aux.*|suffix|n-suf|prefix|n-pref|counter|interjection|expression)$/u;
/** Words that only carry others: 見ること, 行くところ, 読んだもの. */
const LINE_CARRIERS = /^(?:こと|もの|よう|の|ところ|わけ|はず|ほう|さん)$/u;
/** What a word is to who learns words: 'word', or 'name' (東京, 森さん), 'number' (三, 30), 'small' (a particle, a greeting, 枚). */
function lineSort(text, { at, end, word }, record, before) {
  const own = text.slice(at, end), kana = /^[\p{Script=Hiragana}ー]+$/u.test(own), parts = String(record?.p || '').split(' · ').filter(Boolean);
  if (/^[0-9０-９一二三四五六七八九十百千万]+[時分秒年月日円歳才]?$/u.test(own) && lineLevel(record?.head) > 4) return 'number'; // 三, 五時
  if (!record?.m?.length || word.small || LINE_CARRIERS.test(own)) return 'small';
  if (parts.length ? parts.every((part) => LINE_SMALL_PARTS.test(part)) || (kana && parts.includes('expression')) : kana && !record.jlpt && word.kind !== 'A') return 'small'; // どうやって is a word
  if (before?.word.kind === '#' && before.end === at && !/verb|adj/u.test(record.p)) return 'small';
  const glosses = record.m.map((gloss) => gloss.replace(/\([^)]*\)/gu, '').trim()).filter(Boolean);
  if (lineLevel(record.head) > 4 && glosses.length && glosses.every((gloss) => /^\p{Lu}\p{Ll}/u.test(gloss))) return 'name'; // never 日本 or クリスマス
  return /^(?![父母兄姉弟妹客皆奥孫嫁])\p{Script=Han}$/u.test(record.head) && parts.includes('noun') && /^(?:さん|くん|君|ちゃん|様|氏)/u.test(text.slice(end)) ? 'name' : 'word';
}
/** The words of a line for who asks what he knows of them: each door with the entry it opens, the word in it without お and
 * without its ending (from, to), its kind and its level (5 the first words, to 1; null: no list teaches it). */
function lineAsked(text) {
  const notes = app.phoneticAnnotationRanges(text); // a name's reading in brackets is no word
  return (LINE_KEPT.get(text) || lineDoors(text)).filter(({ at }) => !notes.some(([from, to]) => at >= from && at < to)).map((door, i, doors) => {
    const { at, end, word, sense } = door, own = text.slice(at, end);
    const record = sense ? app.lookup(sense.door.b, sense.door.seq, sense.door.r) : app.japaneseLookupRecord(own, { whole: true });
    const id = sense?.door.b ?? record?.head ?? own;
    const whole = at === word.at && end === word.end; // and not お|代官, one word with two doors
    return { at, end, from: whole && word.polite && id === word.base ? at + 1 : at, to: whole ? lineStop(text, word) : end, id, r: sense?.door.r || record?.r || '', record, kind: lineSort(text, door, record, doors[i - 1]), level: 5 - lineLevel(id) || null };
  });
}
const LINE_KEPT = new Map(); // the last lines whose words all came, a film of them: text → their doors, the same for whoever asks
/** What a room needs to draw a printed line word by word (the film's sentence): at(text) its doors at once when the words
 * are at hand, ready(text) a promise of them, null when the dictionary doesn't answer; and the app's own pairs, ruby and level.
 * What film-known.mjs asks: rows(texts) fetches all they need, words(text) the words with what is at hand. */
export const lineReadings = {
  at: (text) => LINE_KEPT.get(text) || (app.D.dictionaryCompleteForms && !lineMissing(text).length && !lineDoubts(text).length ? lineKeep(text) : null),
  ready: async (text) => LINE_KEPT.get(text) || ((await ensureLineRows(text)) ? lineKeep(text) : null),
  rows: ensureLineRows, words: lineAsked,
  pairs: (token) => app.displayPairs(token), node: (pairs, dials) => app.rubyNode(pairs, dials), above: (word) => app.aboveLearnerLevel(word),
};
function lineKeep(text) {
  if (!LINE_KEPT.has(text)) LINE_KEPT.set(text, lineDoors(text));
  for (const old of LINE_KEPT.keys()) if (LINE_KEPT.size > 2000) LINE_KEPT.delete(old); else break;
  return LINE_KEPT.get(text);
}
