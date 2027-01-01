/** A film's subtitles as whole sentences with their seconds. Pure: no screen, network, record or clock.
 * A caption is what stands on the screen at once; a line is one sentence as it is spoken. */

const LIMITS = Object.freeze({
  letters: 90,
  ms: 20_000,
  source: 12_000_000,
  // What one stored text may hold: TRANSCRIPT_LIMITS in packages/reading/src/transcript.ts.
  cues: 3000,
  body: 120_000,
  file: 240_000,
  lastMs: 604_800_000,
});
const KANJI = '\\p{sc=Han}';
const CLOSERS = '」』）)】〉》”’"\'';

const lettersIn = (text) => text.replace(/\s/gu, '').length;
const pinned = (value, low, high) => Math.min(high, Math.max(low, value));

// ---------------------------------------------------------------- where a sentence ends

const POLITE =
  '(?:で(?:す|した|しょう)|(?<!ます)ま(?:す|した|しょう|せんでした|せん)|ください|下さい|なさい|でございます)(?:か(?!ら|ど|も))?';
const CASUAL =
  '(?:[るたいな]?んだ(?:よね|よな|よ|ね|な|っけ|って(?![い思言聞]))|[るたいな]んだ(?![がかけっとよねなもろしのれ])|' +
  'だ(?:よね|よな|よ|ね|ろう?|な(?!ん))|よね|もんね|[るたい](?:ね(?![るんこ])|よ(?![うりくろしかそいび]))|' +
  '(?:る|(?<!新)た|いい|ない)な(?![のんどらかぜぞいく])|じゃ(?:ん(?!け)|ないか)|っけ|でしょ|' +
  '(?<![静確豊微僅遥]|明ら|ほの|おろ)かな(?![りしらうえいわるっ])|なあ)';
const AFTER_END = '(?:よね|ね|よ(?![うりくろしか])|な(?![のんどらお])|わ(?![けた]))?[ーぁぇ〜～]*';
const GREETING =
  '(?:こんにちは|こんばんは|おはよう(?:ございます)?|ありがとう(?:ございま(?:す|した))?|お疲れ(?:さま|様)(?:です|でした)?|ごちそうさま(?:でした)?|さようなら|さよなら|バイバイ|おかえり(?:なさい)?|いらっしゃい(?:ませ)?|はじめまして|おやすみ(?:なさい)?|ごめん(?:なさい|ね)?|す[みい]ません(?:でした)?|おめでとう(?:ございます)?)';
const LINK =
  '(?:でも|だから|それで|それから|それでも|そして|しかし|けれども?|だけど|ただし?|ところで|つまり|なので|あと|で|だって|というわけで|ということで|もし)';
const FILLER = '(?:えー?っ?と[ー]?|えー|あの[ーう]?|その[ー]?|まあ|なんか|ね)';
const ANSWER = '(?:うん|ええ|いいえ|いえ|なるほど|そうか|そっか|わかった|分かった|了解)';
const CALL =
  '(?:は[いあ]|あ[ーあっ]*|え[ーえっ]*|お[ーおっ]+|よし|さあ?|ほら|わ[ーあっ]+|うわ[ーあっ]*)';

/** 「降ってたよ、駅の前だけど」, 「しかないよ、冷蔵庫に」: put behind a sentence that ends as one talks among friends. */
const AMONG_FRIENDS = '(?<!(?:で|ま)(?:す|した|しょう)|ません)(?:よ|ね|わ|じゃん)';
const BEHIND =
  '(?!(?:[特次急既仮互逆]|本当|最初|最後|実際|一緒|絶対|確実|簡単|普通|非常|完全|別|[今昔前後])(?:に|から|まで))' +
  `(?:[${KANJI}ァ-ヺー]{1,5}(?:の[${KANJI}ァ-ヺー]{1,3})?(?:に|から|まで|へ|だけど)|[${KANJI}]{1,3}の[${KANJI}ァ-ヺー]{1,4}(?:さん|ちゃん|くん|君))`;
const FRIENDS_LAST = new RegExp(`${AMONG_FRIENDS}$`, 'u');
const PUT_BEHIND = new RegExp(`^${BEHIND}$`, 'u');

/** How the words before a place usually go on or stop. The first rule that fits counts; above 0 a sentence can end here.
 * One point is as much as a silence of 1.25 letters at the speed of that speaker. `true`: the rule is about the whole sentence. */
const TAIL = [
  [/[、,，､]$/u, -20, 'open'],
  [/[➡→]$/u, -30, 'open'],
  [/(?:[はがもをにでと]|あの|その|えっと)ですね[ー]?$/u, -6, 'open'],
  [new RegExp(`^${LINK}$`, 'u'), -8, 'open', true],
  [new RegExp(`^${FILLER}$`, 'u'), -6, 'open', true],
  [new RegExp(`^(?:${ANSWER})+$`, 'u'), -1, 'call', true],
  [new RegExp(`^(?:${CALL})+$`, 'u'), -3.5, 'call', true],
  [new RegExp(`${GREETING}$`, 'u'), 3, 'end'],
  [/ますます$/u, -6, 'open'],
  [new RegExp(`${POLITE}${AFTER_END}$`, 'u'), 3, 'end'],
  [new RegExp(`${CASUAL}${AFTER_END}$`, 'u'), 2, 'end'],
  [/[飲読遊死並呼選飛運転学休住進頼盗積組混浮望悩包喜楽悲編刻踏叫挟富]んだ$/u, -1, 'plain'],
  [/(?:んだ|のだ|のか)$/u, 2, 'end'],
  [/(?:かも|からね|けどね|ないと|なきゃ)$/u, 0, 'plain'],
  [
    /(?:[こそあど]の|[こそあど]んな|という|っていう|といった|ような|みたいな|的な|大きな|小さな|[いろ]んな|[からげき]な|新たな)$/u,
    -14,
    'open',
  ],
  [/を$/u, -14, 'open'],
  // Put behind and then a pause: the sentence is over, more often than it goes on.
  [new RegExp(`${AMONG_FRIENDS}${BEHIND}$`, 'u'), -3, 'plain'],
  [/[るたいなく]の$/u, -2, 'plain'],
  [/の$/u, -14, 'open'],
  [/(?:たら|だら|[えけせてねべめれげ]ば|なら|ながら|つつ|まま|ように|ために)$/u, -10, 'open'],
  [/(?:かな|よう|ろう|こう|おう|そう|もう)と$/u, -3, 'open'],
  [/[てで]から$/u, -6, 'open'],
  [/(?:けど|けれど|けれども|のに)$/u, -4, 'open'],
  [/(?:から|[るただよねすん]って)$/u, -3, 'open'],
  [/(?:待って|やめて|頼む)$/u, -1, 'plain'],
  [/(?:んで|ので)$/u, -4.5, 'open'],
  [/[いすたるだ]し$/u, -4, 'open'],
  [/[てで]さ[ーあ]?$/u, -4, 'open'],
  [/(?:て|[いえ]で)$/u, -4, 'open'],
  [/(?:しか|より|ほど)$/u, -8, 'open'],
  [/(?:まで|だけ|くらい|ぐらい)$/u, -3, 'open'],
  [
    /(?:もう|まだ|とても|すごく|ちょっと|やっぱり|たぶん|ずっと|もっと|きっと|まず|ほう|[のるたいなう]よう)$/u,
    -6,
    'open',
  ],
  [new RegExp(`(?:^|[^${KANJI}])[そこど]う$`, 'u'), -6, 'open'],
  [/(?:さん|ちゃん|くん|たち)$/u, -2, 'noun'],
  // Only the first half of a word, as in 「いるた|め」 or 「すればい|い」.
  [/(?:[るう]た|(?<!や)ばい)$/u, -6, 'open'],
  [/[がはもにへとやで]$/u, -5.5, 'open'],
  [/(?:とき|時|ため|ところ|こと|もの|前|後|あと)$/u, -4, 'open'],
  [/[言行聞書歩着動開続引置驚泣働届乾叩抜向吐描弾履焼咲い]く$/u, -1, 'plain'],
  [/く$/u, -5, 'open'],
  [/[いうすつぬぶむるぐただかわぞぜよね]$/u, -1, 'plain'],
  [/[えけせてねべめれげろ]$/u, -2, 'plain'],
  [new RegExp(`[${KANJI}ァ-ヺーa-zA-Zａ-ｚＡ-Ｚ0-9０-９%％]$`, 'u'), -2, 'noun'],
  [/$/u, -4, 'open'],
];

const NEVER_FIRST =
  /^[をんっゃゅょぁぃぅぇぉッャュョァィゥェォンー〜～、。，．,」』）)】・！？!?]/u;
const GOES_ON_AFTER_END = new RegExp(
  '^(?:が(?![んっくらちけたまぁ])|けれ|けど|く(?:て|な|ちゃ)|きゃ|から(?![揚だいすかっ])|ござ|ので|のに(?!お)|の(?:は|が|を|も|か|よ|ね)|の(?=[、\\s]|$)|' +
    'し(?![かばっずごょゃゅたてんろま])|と(?!ても|ころ|りあえ|にかく|うとう|もだち|なり|くに|ちゅう|お[くり]|いれ|まと)|って|' +
    'ね(?![えぇむこるだらんっつ])|よ(?![しくかうるんっろわけいそこりごび])|か(?=[、なねもど？\\s]|$)|' +
    'な(?=[、\\s]|$|と|ん(?:だ|で)|の[でだに])|わ(?=[、\\s]|$)|も[のん](?=$|で|だ|ね)|ま(?:す|した|せん)|です|でした|でしょ|だい[てた]|' +
    'だ(?![かっいれんめさけ])|た[らり]|ば(?![かんっい])|ら(?![いくん])|べき|まで|より|みたい|らしい|ように)',
  'u',
);
const GOES_ON_AFTER_PLAIN =
  /^(?:る(?!す)|れ(?![んい])|ろ(?![うく])|り(?![すんゆよか])|こと|時|とき|ため|もの|ところ|頃|ころ|人|方|前(?!回)|後(?!ろ)|まま|はず|わけ|つもり|ほう|ほど|くらい|ぐらい|よう|そう|の|で(?:す|し|あ)|だけ|気)/u;
const GOES_ON_AFTER_WORD =
  /^(?:が|は|も|に(?!ほん)|へ|で(?![もす])|や(?![っばめ])|など|として|とい|から(?!揚)|まで|です|でし|だっ|だと|だけ|さ(?:れ|せ|ん)|し(?:て|た|ま|な|ない)|する|すれ|い(?:て|た|る|く|け|っ)|なん(?:です|だ)|なの|ち(?:ゃ|ょ)|す(?:る|ぎ)|る(?!す)|れ(?![んい])|ろ(?![うく])|り(?![すんゆよか])|[けげせてねべめえ](?:る|た|て|ば|な))/u;
const STARTS = new RegExp(
  '^(?:というわけで|ということで(?![はもす])|だから|それで|それから|そして|しかし|ところで|さて|では|じゃあ?|つまり|なので|ちなみに|とりあえず|とにかく|まず|次[にはの]|' +
    '続いて|最後に|なお(?![るすさし])|でも|だって|だけど|あと(?![でに])|はい|うん|いや[ーっ、]?|いえ|ええ|えっ|おい|ねえ|まあ|えー?っ?と|うわ|わあ|よし|ほら|なんで(?!す)|どうして|なぜ|' +
    `え(?=[ー、\\s${KANJI}ァ-ヶ])|あ(?=[ー、っ\\s${KANJI}ァ-ヶそこ])|で(?=[、今こそあ])|${GREETING}|お願い|お疲れ|今[日度回]は)`,
  'u',
);
const MAY_START =
  /^(?:[こそあ][れの]|[こそあど]こ|[こそあど]んな|ちょっと|私|僕|俺|みんな|皆さん|今|もう|やっぱり|なんか|たぶん|誰|何|いつ|どれ|どう|「|『)/u;
/** A rest such as 「この景色」 or 「皆さん」 said after the verb. */
const AFTERTHOUGHT = new RegExp(
  `^(?:[こそあ]の[^をにはが]{1,7}|[${KANJI}]{0,3}(?:さん|ちゃん|くん|君|たち)|[こそあ]こ(?:まで|から|は)?|[こそあ]れは?|本当に|マジで)$`,
  'u',
);
/** 「ごめん、遅くなって」: what one is sorry or thankful for, said behind it. */
const SORRY_LAST =
  /(?:ごめん(?:なさい|ね)?|す[みい]ません(?:でした)?|ありがとう(?:ございま(?:す|した))?|悪かった(?:ね|な)?)$/u;
const SORRY_FOR =
  /^[^。！？!?、\s]{0,9}(?:なって|くれて|[下くだ]さって|しまって|ちゃって|じゃって|待たせて|遅れて|いただいて|なくて)$/u;
const QUOTE_GOES_ON =
  /^(?:と(?![にてうつなきしっお]|ころで|りあえず)|って|なんて|なんか|など|とか|という|っていう|[をがは](?![いじやん])|の(?![ちんど])|に(?![っげやこん])|も(?![うしっ])|で(?![もはすし]))/u;
const HIRAGANA_FIRST = /^[ぁ-ん]/u;
const SOFT = /[…‥―─—]$|・・+$|\.\.+$/u;
const HARD = /[。！？!?｡]$|(?<![0-9０-９]|\b(?:[A-Z]|Mr|Mrs|Ms|Dr|St|vs))[．.]$/u;
/** What goes on even after a mark: 「え？って思った」, 「モーニング娘。のライブ」. */
const AFTER_MARK = new RegExp(`^(?:って|を|と(?:[思言聞]|い[うっ])|の[${KANJI}ァ-ヺ])`, 'u');
const SIGN_LAST = /[♪♫♬♩🎵🎶]$/u;
const CLOSED = new RegExp(`[${CLOSERS}]+$`, 'u');
const ROUND = {
  '（': '）',
  '(': ')',
  '【': '】',
  '[': ']',
  '〈': '〉',
  '《': '》',
};
const SHUTS = Object.fromEntries(Object.entries(ROUND).map(([open, shut]) => [shut, open]));
/** A bracket longer than this is a thought of its own; a shorter one comments on the sentence it stands in. */
const REMARK = 8;
const AFTER_BRACKET = /^(?:から(?!揚)|まで|より|だ(?:と|っ)|です|でした)/u;

/** The text in front of all the brackets it ends with. */
function beforeBrackets(text) {
  let end = text.length;
  while (SHUTS[text[end - 1]]) {
    const shut = text[end - 1];
    let depth = 0;
    let at = end - 1;
    for (; at >= 0; at -= 1) {
      if (text[at] === shut) depth += 1;
      else if (text[at] === SHUTS[shut]) depth -= 1;
      if (!depth) break;
    }
    if (at < 0) break;
    end = text.slice(0, at).trimEnd().length;
  }
  return text.slice(0, end);
}

/** Does the sentence end between what was `said` and `right`? `silence` counts letters that could have been said in the gap. */
function endsHere(said, right, place) {
  const left = said.end.trimEnd();
  const closed = left.replace(CLOSED, '');
  const quoted = closed.length < left.length && /[」』]$/u.test(left);
  if (said.open && !/^[「『]/u.test(right)) return place.silence > 35;
  if (quoted && QUOTE_GOES_ON.test(right)) return false;
  // 「彼は（本当！）と驚いた」: a mark inside a bracket says nothing about the sentence round it.
  if (said.round) return place.silence > 35;
  const round = HARD.test(closed) ? beforeBrackets(left) : left;
  if (!round) {
    const remark = left
      .split(/[（）()【】[\]〈〉《》]/u)
      .every((inner) => lettersIn(inner) <= REMARK);
    return !(
      QUOTE_GOES_ON.test(right) ||
      AFTER_MARK.test(right) ||
      AFTER_BRACKET.test(right) ||
      (remark && said.first && place.joined)
    );
  }
  if (round !== left && !HARD.test(round.replace(CLOSED, '')))
    return endsHere(
      { ...said, end: round, length: said.length - left.length + round.length },
      right,
      place,
    );
  if (HARD.test(closed)) return !AFTER_MARK.test(right);
  // A song's sign closes what stands before it. In the middle of a row it may be no more than an ornament.
  const sign = SIGN_LAST.test(closed);
  if (sign && !place.joined) return !AFTER_MARK.test(right);

  const soft = SOFT.test(closed);
  const words = closed.replace(/[…‥―─—・.\s♪♫♬♩🎵🎶]+$/u, '');
  if (soft && !words) return false;
  const tail = words.slice(-16);
  const whole = said.length <= 20 && words.length <= 16;
  const [, weight, sort] = TAIL.find(([form, , , all]) => (whole || !all) && form.test(tail));
  if (sign) return sort !== 'open' && !AFTER_MARK.test(right);
  let score = quoted ? (said.quote ? 3 : Math.max(weight, 0)) : weight;
  score += place.silence * 0.8;
  if (soft) score += place.inside ? 3 : 5;
  if (place.wide) score += 5;
  if (place.marked && !soft) score -= 4;
  else if (place.phrases && sort === 'plain') score += 1.5;

  if (NEVER_FIRST.test(right) || (/(?:しょ|だろ)$/u.test(tail) && /^う(?![んわ])/u.test(right)))
    return false;
  if (/^[…‥]/u.test(right)) score -= soft ? 6 : 0;
  else if (!right) return score > 0;
  else if (STARTS.test(right) && !(sort === 'noun' && /^(?:で|なの|では|でも|あと)/u.test(right)))
    score += sort === 'open' ? 1 : 3;
  else if (sort === 'end' && /^です(?:から|ので|が|けど)/u.test(right)) score += 3;
  else if (sort === 'end' && GOES_ON_AFTER_END.test(right)) score -= 12;
  else if (sort === 'plain' && (GOES_ON_AFTER_END.test(right) || GOES_ON_AFTER_PLAIN.test(right)))
    score -= 8;
  else if (sort === 'noun' && GOES_ON_AFTER_WORD.test(right)) score -= 10;
  else if (MAY_START.test(right)) score += sort === 'open' ? 0.5 : 1.5;
  else if ((sort === 'noun' || sort === 'open') && HIRAGANA_FIRST.test(right) && place.silence < 1)
    score -= 1.5;
  if (place.leftover && sort !== 'open' && AFTERTHOUGHT.test(place.leftover)) return false;
  if (place.leftover && FRIENDS_LAST.test(tail) && PUT_BEHIND.test(place.leftover)) return false;
  if (place.rest && SORRY_LAST.test(tail) && SORRY_FOR.test(place.rest)) return false;
  return score > 0;
}

// ---------------------------------------------------------------- one caption into its pieces

const NOTE = '[♪♫♬♩🎵🎶]';
const BRACKETS = /\[[^[\]]*\]|【[^【】]*】|（[^（）]*）|\([^()]*\)|＜[^＜＞]*＞|〈[^〈〉]*〉/gu;
const NOISE =
  '(?:笑い?|笑い声|爆笑|苦笑|拍手|歓声|悲鳴|音楽|ＢＧＭ|BGM|ため息|溜息|沈黙|無音|咳|せき|咳払い|くしゃみ|いびき|鼻歌|泣き声|チャイム|サイレン|[足物雨風波水]音|[^、。]{1,12}[のるた](?:音|声|音楽|曲|ベル|拍手|歓声|悲鳴|チャイム))';
/** Inside a sentence only what is surely a sound is lifted out: 「約束（二週間）を守る」 keeps its bracket. */
const SOUND = new RegExp(
  `^(?:${NOISE}(?:[と・、]${NOISE})*|[a-z ]{0,24}(?:music|applause|laughter|laughs|laughing|cheering|cheers|noise|sighs|silence))$`,
  'iu',
);
const NAME = new RegExp(
  `^([^\\s：:、。，,「」『』（）()！？!?…/]{1,12})[：:](?!/|[0-9０-９])`,
  'u',
);
const NOT_A_NAME = /^(?:[株有財社医学注月火水木金土日祝]|.*[0-9０-９].*|[\s_]*)$/u;
const SPEAKER_DASH = /(?<=^|\n)[^\S\n]*[-－‐‑–](?![-－‐‑–])[^\S\n]*/gu;
const NEW_TURN = />>+|＞＞+|≫/gu;
const LABEL = /^(?:（([^（）]{1,8})）|\(([^()]{1,8})\)|\[([^[\]]{1,8})\]|【([^【】]{1,8})】)(?=.)/u;
const SONG = new RegExp(`^\\s*${NOTE}(?:[^\\n]*|[\\s\\S]*${NOTE}\\s*)$`, 'u');
const SIGN = new RegExp(NOTE, 'u');
const SIGN_FIRST = new RegExp(`^${NOTE}`, 'u');
const ONLY_SIGNS = new RegExp(`^(?:${NOTE}|\\s)*$`, 'u');
const NO_WORDS = new RegExp(`^(?:${NOTE}|[\\s～〜~ー])*$`, 'u');
const SUNG = '[^♪♫♬♩🎵🎶]';
const SONG_OPENS = new RegExp(`^\\s*${NOTE}+(\\s*)${SUNG}+$`, 'u');
/** The last caption of a song: its words, its sign, and perhaps what is spoken after it. */
const SONG_CLOSES = new RegExp(`^(${SUNG}*[^♪♫♬♩🎵🎶\\s](\\s*)${NOTE}+)\\s*(${SUNG}*)$`, 'u');
const SONG_THEN_TALK = new RegExp(
  `^(\\s*${NOTE}+${SUNG}*[^♪♫♬♩🎵🎶\\s]\\s*${NOTE}+)\\s*(${SUNG}*\\S)\\s*$`,
  'u',
);
const POLITE_LAST = new RegExp(`(?:${POLITE}|${GREETING})${AFTER_END}[。｡！？!?]*$`, 'u');
const FULL_STOP = /[。｡]/u;
const CALLS = /[！？!?]/u;
const isTalk = (row) => FULL_STOP.test(row) || CALLS.test(row) || POLITE_LAST.test(row);

/** Which captions are sung, and how far into their text: a song may have its sign only before its first and behind
 * its last caption, or only before its first. */
function sungCaptions(order, marked) {
  const sung = new Map();
  for (let i = 0; i < order.length; i += 1) {
    const { text } = order[i];
    const opens = SONG_OPENS.exec(text);
    if (!opens || NO_WORDS.test(text)) continue;
    const last = endOfSong(order, i, Boolean(opens[1])) ?? (marked ? endOfRows(order, i) : null);
    if (!last) continue;
    for (let k = i; k < last.at; k += 1) sung.set(order[k], order[k].text.length);
    sung.set(order[last.at], last.to);
  }
  return sung;
}

/** The caption whose sign closes the song. Nothing spoken may stand between; the longer the way, the surer it must be. */
function endOfSong(order, first, spaced) {
  let far = false;
  let polite = false;
  for (let i = first + 1; i < Math.min(order.length, first + 61); i += 1) {
    const row = order[i].text;
    const gap = order[i].fromMs - order[i - 1].toMs;
    if (gap > 10_000) return null;
    far ||= gap > 4000 || i > first + 8;
    const closes = SONG_CLOSES.exec(row);
    if (closes) {
      const [, words, space, after] = closes;
      if (after && !isTalk(after)) return null;
      // A cheerful ♪ behind a sentence looks like the end of a song: both signs must be written alike.
      if (far && (polite || Boolean(space) !== spaced)) return null;
      return { at: i, to: words.length };
    }
    if (SIGN.test(row) || CALLS.test(row)) return null;
    polite ||= POLITE_LAST.test(row.trim()) || (FULL_STOP.test(row) && STARTS.test(row));
    far ||= FULL_STOP.test(row);
  }
  return null;
}

/** No sign closes the song: in a film with full stops its rows are the ones without, up to where somebody speaks. */
function endOfRows(order, first) {
  let i = first + 1;
  for (; i < Math.min(order.length, first + 41); i += 1) {
    const row = order[i].text.trim();
    if (order[i].fromMs - order[i - 1].toMs > 4000 || SIGN.test(row) || isTalk(row)) break;
    if (/[、，「『（(：:]|^[-－]/u.test(row) || STARTS.test(row)) break;
  }
  // A sentence that runs into the next caption is spoken, from where it began.
  const flows = (row, next) => {
    const [, , sort] = TAIL.find(([form, , , all]) => !all && form.test(row));
    return (
      sort === 'open' ||
      [NEVER_FIRST, GOES_ON_AFTER_END, GOES_ON_AFTER_PLAIN, GOES_ON_AFTER_WORD].some((one) =>
        one.test(next),
      )
    );
  };
  i -= 1;
  while (i > first && order[i + 1] && flows(order[i].text.trim(), order[i + 1].text.trim())) i -= 1;
  return i > first ? { at: i, to: order[i].text.length } : null;
}

/** The pieces of one caption in order: what is said, by whom a new turn begins, and sounds on their own. */
function piecesOf(text, sungTo = 0) {
  // A song or a sound may stand in two rows; as a line it is one, every letter in its old place.
  const whole = (kind, from, to) => {
    const raw = text.slice(from, to);
    return {
      kind,
      at: from + raw.length - raw.trimStart().length,
      text: raw.trim().replace(/\n/gu, ' '),
    };
  };
  let songTo = sungTo;
  const then = songTo ? null : SONG_THEN_TALK.exec(text);
  if (then && POLITE_LAST.test(then[2])) songTo = then[1].length;
  else if (!songTo && SONG.test(text)) songTo = text.length;
  const song = songTo ? [whole(NO_WORDS.test(text) ? 'sound' : 'song', 0, songTo)] : [];
  if (songTo === text.length) return song;
  const between = [...text.matchAll(/\n/gu)].map(({ index }) => ({ from: index, to: index + 1 }));
  const only = !text.replace(BRACKETS, '').trim();
  for (const { 0: group, index } of text.matchAll(BRACKETS)) {
    const inner = group.slice(1, -1).replace(/\s/gu, '');
    const spoken =
      inner.length > 8 && /(?:[。！？!?…]|[よねなかわぞぜ]|だ|です|ます)$/u.test(inner);
    if (inner && (SOUND.test(inner) || (only && !spoken)))
      between.push({ from: index, to: index + group.length, sound: true });
  }
  const dashes = [...text.matchAll(SPEAKER_DASH)];
  for (const { 0: dash, index } of dashes)
    // One dash before a number is a minus.
    if (dashes.length > 1 || !/[0-9０-９]/u.test(text[index + dash.length] ?? ''))
      between.push({ from: index, to: index + dash.length, turn: true });
  for (const { 0: sign, index } of text.matchAll(NEW_TURN))
    between.push({ from: index, to: index + sign.length, turn: true });
  between.sort((a, b) => a.from - b.from);

  const pieces = song;
  let at = songTo;
  let turn = false;
  const speak = (to) => {
    const raw = text.slice(at, to);
    const words = raw.trim();
    if (!words) return;
    const who = NAME.exec(words)?.[1] ?? LABEL.exec(words)?.slice(1).find(Boolean) ?? '';
    const speaker = who && !NOT_A_NAME.test(who) ? who : '';
    const from = at + raw.length - raw.trimStart().length;
    pieces.push({ kind: 'speech', at: from, text: words, turn: turn || Boolean(speaker), speaker });
    turn = false;
  };
  for (const sign of between) {
    if (sign.from < at) continue;
    speak(sign.from);
    if (sign.sound) pieces.push(whole('sound', sign.from, sign.to));
    turn ||= Boolean(sign.turn);
    at = sign.to;
  }
  speak(text.length);
  return pieces;
}

const MARKS = `${NOTE}+|(?:[。｡！？!?]|…|‥|・・+|\\.\\.+|[.．](?=\\s|$))+[${CLOSERS}]*|[」』](?=[「『])`;
const INSIDE = new RegExp(
  `${MARKS}|[\\s]+|${GREETING}|${POLITE}${AFTER_END}|${CASUAL}${AFTER_END}|(?:なるほど|うん|ええ)(?=では|でも|じゃあ|それ)|[るたいだうか](?=じゃあ|だから|それで|そして|しかし|でも|ということで|というわけで)`,
  'gu',
);

/** Places inside one piece where a sentence might end. A caption can begin in the middle of a word, so `before` is read too. */
function placesIn(before, text) {
  const places = [];
  for (const match of (before + text).matchAll(INSIDE)) {
    const at = match.index + match[0].length - before.length;
    const leads = match.index === 0 && !before && /^[\s。｡！？!?…‥・.．]/u.test(match[0]);
    // The sign of a song closes what stands before it and is no line of its own.
    const sign = ONLY_SIGNS.test(text.slice(0, Math.max(0, at))) || SIGN_FIRST.test(text.slice(at));
    if (at > 0 && at < text.length && !leads && !sign)
      places.push({ at, wide: /^\s*　\s*$/u.test(match[0]) });
  }
  return places;
}

// ---------------------------------------------------------------- seconds

/** The second of a place in a caption: known at its two ends and wherever the source gave a word its time. */
function secondAt(caption, at) {
  const { known, text } = caption;
  if (known.has(at)) return { ms: known.get(at), guess: caption.openEnd && at === text.length };
  let before = 0;
  let after = text.length;
  for (const place of known.keys()) {
    if (place < at) before = Math.max(before, place);
    else after = Math.min(after, place);
  }
  if (!caption.count) {
    caption.count = new Uint32Array(text.length + 1);
    for (let i = 0; i < text.length; i += 1)
      caption.count[i + 1] =
        caption.count[i] +
        (/\s/u.test(text[i]) || caption.silent.some(({ from, to }) => i >= from && i < to) ? 0 : 1);
  }
  const { count } = caption;
  if (count[at] === count[before]) return { ms: known.get(before), guess: false };
  if (count[at] === count[after])
    return { ms: known.get(after), guess: caption.openEnd && after === text.length };
  const share = (count[at] - count[before]) / (count[after] - count[before] || 1);
  const from = known.get(before);
  return { ms: Math.round(from + (known.get(after) - from) * share), guess: true };
}

/** The sounds written between the words of a caption, one after the other, inside its seconds. */
function soundSpans(caption) {
  const { silent, fromMs, toMs } = caption;
  const each = Math.max(1, Math.floor(Math.min(1000, (toMs - fromMs) / silent.length)));
  let free = fromMs;
  return silent.map(({ from }, i) => {
    const latest = Math.max(fromMs, toMs - each * (silent.length - i));
    const begins = Math.min(latest, Math.max(free, secondAt(caption, from).ms));
    free = begins + each;
    return [begins, free];
  });
}

const LETTER_MS = 180;
const FASTEST_MS = 120;
/** Captions in order, with an end for each: a live source knows only when a caption came. */
function inOrder(captions) {
  const rows = [];
  for (const raw of Array.isArray(captions) ? captions : []) {
    const text = cleanLetters(String(raw?.text ?? ''));
    const fromMs = Math.round(Number(raw?.fromMs ?? NaN));
    if (!text.trim() || !(fromMs >= 0 && fromMs < LIMITS.lastMs)) continue;
    const given = raw.toMs === null || raw.toMs === undefined ? NaN : Math.round(Number(raw.toMs));
    rows.push({
      text,
      fromMs,
      toMs: given > fromMs ? Math.min(given, LIMITS.lastMs) : null,
      words:
        text === raw.text || !Array.isArray(raw.words)
          ? raw.words
          : raw.words
              .map(({ at, ms }) => ({ at: cleanLetters(raw.text.slice(0, at)).length, ms }))
              // A sign that grows shorter must not put a later word in front of an earlier one.
              .map((word, i, all) => ({
                at: Math.min(word.at, all[i + 1]?.at ?? Infinity),
                ms: word.ms,
              })),
    });
  }
  rows.sort((a, b) => a.fromMs - b.fromMs);
  // A lingering row stays above the next row, then leaves. Several voices can
  // overlap throughout a film without ever following that two-row pattern.
  const lingers = (row, i) => {
    const next = rows[i + 1];
    return next && row.fromMs < next.fromMs && row.toMs > next.fromMs &&
      (row.text === next.text || row.toMs <= (rows[i + 2]?.fromMs ?? next.toMs));
  };
  const lingering = rows.length >= 12 && rows.filter(lingers).length > rows.length / 2;
  return rows.map((row, i) => {
    const next = rows[i + 1]?.fromMs ?? Infinity;
    const openEnd = row.toMs === null;
    let toMs = openEnd
      ? Math.min(next, row.fromMs + 300 + lettersIn(row.text) * LETTER_MS)
      : row.toMs;
    const known = new Map([[0, row.fromMs]]);
    const timed = new Set();
    let spoken = row.fromMs + lettersIn(row.text) * FASTEST_MS;
    let last = row.fromMs;
    for (const word of Array.isArray(row.words) ? row.words : [])
      if (
        word.at > 0 &&
        word.at < row.text.length &&
        word.ms >= last &&
        word.ms < Math.max(toMs, row.fromMs + LIMITS.ms)
      ) {
        known.set(word.at, word.ms);
        timed.add(word.at);
        last = word.ms;
      }
    // A word whose second is known is still to be said then, whatever the caption gives as its end.
    const lastWord = last + lettersIn(row.text.slice([...known.keys()].at(-1))) * FASTEST_MS;
    if (known.size > 1) spoken = Math.max(spoken, lastWord);
    // Even in a rolling file, a dash, name or other change of speaker
    // leaves the previous voice its own end time.
    const rolls = lingering && lingers(row, i) && !piecesOf(rows[i + 1].text)[0]?.turn;
    const hurried = rolls && next < Math.min(spoken, toMs);
    if (rolls) toMs = Math.min(toMs, Math.max(next, spoken));
    const late = known.size > 1 && toMs < (openEnd ? lastWord : last + 1);
    if (late) toMs = lastWord;
    toMs = pinned(toMs, row.fromMs + 1, LIMITS.lastMs);
    known.set(row.text.length, toMs);
    return {
      index: i,
      text: row.text,
      fromMs: row.fromMs,
      toMs,
      rolls,
      openEnd: openEnd || hurried || late,
      known,
      // The places of the words whose second the source gave.
      timed,
      // Where a sound is written between the words, as places in the text.
      silent: [],
      pace:
        lettersIn(row.text) < 6 ? 150 : pinned((toMs - row.fromMs) / lettersIn(row.text), 100, 220),
    };
  });
}

// ---------------------------------------------------------------- captions into lines

function makeLine(kind, runs, speaker = '') {
  let text = '';
  // Until when the last word with a second of its own is said.
  let heard = 0;
  const parts = [];
  for (const run of runs) {
    text += run.glue;
    const { caption } = run;
    const end = run.at + run.text.length;
    const stops = [
      run.at,
      ...[...caption.known.keys()].filter((at) => at > run.at && at < end),
      end,
    ];
    for (let i = 0; i + 1 < stops.length; i += 1) {
      const from = secondAt(caption, stops[i]);
      const to = secondAt(caption, stops[i + 1]);
      if (caption.timed.has(stops[i])) {
        const word = lettersIn(caption.text.slice(stops[i], stops[i + 1])) * FASTEST_MS;
        heard = Math.max(heard, Math.min(to.ms, from.ms + word));
      }
      const last = parts.at(-1);
      if (i === 0 && last && last.caption === caption) last.toMs = to.ms;
      else
        parts.push({
          at: text.length + stops[i] - run.at,
          fromMs: from.ms,
          toMs: to.ms,
          caption,
        });
    }
    text += run.text;
  }
  const first = runs[0];
  const final = runs.at(-1);
  const from = secondAt(first.caption, first.at);
  const to = secondAt(final.caption, final.at + final.text.length);
  // Captions may overlap; inside a line the seconds only go forward.
  for (let i = 1; i < parts.length; i += 1)
    parts[i].fromMs = Math.max(parts[i].fromMs, parts[i - 1].fromMs);
  return {
    kind,
    fromMs: from.ms,
    toMs: Math.max(parts.at(-1).fromMs + 1, to.ms, heard),
    text,
    speaker,
    estimated: { from: from.guess, to: to.guess || heard > to.ms },
    parts: parts.map(({ at, fromMs, toMs }) => ({ at, fromMs, toMs: Math.max(fromMs + 1, toMs) })),
  };
}

const CLAUSE =
  /(?:が|ので|ため|けれ?ど|けれども|から|と|(?<!よっ|つい|とし|とっ|おい|対し)て|[でしりびみきいば]|[たな]ら|く)[、,，､]$/u;
const LOOSE_CLAUSE =
  /(?:けれ?ど|けれども|ので|んで|から|たら|れば|[っんいし]て|んで|ますが|ですが)$/u;
const WORD_BEGINS = new RegExp(`^[${KANJI}ァ-ヺ「『]`, 'u');

/** Where a sentence that is too long for one line may be cut, never inside a word, each place with its worth. */
function placesToCut(runs) {
  const places = [];
  let letters = 0;
  let forced = 0;
  let text = '';
  for (const { caption, at, text: own, glue } of runs) {
    const start = text.length;
    text += glue + own;
    for (let i = 0; i < own.length; i += 1) {
      const place = start + glue.length + i;
      const before = text.slice(Math.max(0, place - 6), place).trimEnd();
      const sentence = /[。！？!?]$/u.test(before);
      const comma = /[、,，､…]$/u.test(before) || /\s/u.test(text[place - 1] ?? '');
      const phrase =
        WORD_BEGINS.test(own.slice(i, i + 2)) &&
        /(?:[はがをにでともへ]|て|から|けど|ので|です|ます)$/u.test(before);
      if (place > 0 && (sentence || comma || phrase || i === 0)) {
        const worth = sentence
          ? 11
          : CLAUSE.test(before)
            ? 8
            : LOOSE_CLAUSE.test(before)
              ? 6
              : comma
                ? 2
                : 1;
        places.push({ place, letters, ms: secondAt(caption, at + i).ms, worth });
      } else if (letters >= forced + 400 && !/^\p{Surrogate}/u.test(own.slice(i, i + 2))) {
        // Only for text without any place at all, which the store could not hold in one piece.
        places.push({ place, letters, ms: secondAt(caption, at + i).ms, worth: -99 });
        forced = letters;
      }
      if (!/\s/u.test(own[i])) letters += 1;
    }
  }
  const last = runs.at(-1);
  places.push({
    place: text.length,
    letters,
    ms: secondAt(last.caption, last.at + last.text.length).ms,
    worth: 0,
  });
  return places;
}

/** The runs between two places of their joined text; spaces at the cuts fall away. */
function sliceRuns(runs, from, to) {
  const out = [];
  let start = 0;
  for (const run of runs) {
    const begin = start + run.glue.length;
    const end = begin + run.text.length;
    start = end;
    if (end <= from || begin >= to) continue;
    const own = run.text.slice(Math.max(0, from - begin), to - begin);
    const at = run.at + Math.max(0, from - begin);
    const lead = out.length ? 0 : own.length - own.trimStart().length;
    if (own.trim())
      out.push({ ...run, at: at + lead, text: own.slice(lead), glue: out.length ? run.glue : '' });
  }
  if (out.length) out.at(-1).text = out.at(-1).text.trimEnd();
  return out;
}

function withinLimits(runs) {
  const letters = runs.reduce((sum, run) => sum + lettersIn(run.text), 0);
  const final = runs.at(-1);
  const time =
    secondAt(final.caption, final.at + final.text.length).ms -
    secondAt(runs[0].caption, runs[0].at).ms;
  if (letters <= LIMITS.letters + 5 && (time <= LIMITS.ms || final.caption === runs[0].caption))
    return [runs];
  const places = placesToCut(runs);
  const cuts = [];
  const halve = (first, last) => {
    const begin =
      first < 0
        ? { place: 0, letters: 0, ms: secondAt(runs[0].caption, runs[0].at).ms }
        : places[first];
    const end = places[last];
    const all = end.letters - begin.letters;
    const span = end.ms - begin.ms;
    const oneCaption = runs.length === 1;
    if (all <= LIMITS.letters + 5 && (span <= LIMITS.ms || oneCaption)) return;
    let best = -1;
    let most = -Infinity;
    for (let i = first + 1; i < last; i += 1) {
      const count = places[i].letters - begin.letters;
      if (count < 6 || all - count < 6) continue;
      const share =
        all > LIMITS.letters || !span
          ? count / all
          : Math.max(count / all, (places[i].ms - begin.ms) / span);
      const worth = places[i].worth - Math.abs(share - 0.5) * 14;
      if (worth > most) [best, most] = [i, worth];
    }
    if (best < 0) return;
    halve(first, best);
    cuts.push(places[best].place);
    halve(best, last);
  };
  halve(-1, places.length - 1);
  return [0, ...cuts]
    .map((from, i) => sliceRuns(runs, from, cuts[i] ?? Infinity))
    .filter((part) => part.length);
}

const LATIN_END = /[A-Za-z,.!?'’]$/u;
/** Joined captions read as one text: a space only where the writing uses spaces. */
function glueBetween(left, right, spaced) {
  if (/\s$/u.test(left)) return '';
  if (/-$/u.test(left) && /^-?>/u.test(right)) return ' ';
  if (/^[A-Za-z]/u.test(right) && LATIN_END.test(left)) return ' ';
  if (/[A-Za-z]$/u.test(left) && /^[0-9]/u.test(right)) return ' ';
  // A count is no number: 3, 2, 1.
  if (/[0-9０-９]$/u.test(left) && /^[0-9０-９]+$/u.test(right)) return ' ';
  return spaced && !/[、。！？!?「『（(]$/u.test(left) && !NEVER_FIRST.test(right) ? ' ' : '';
}

/** Does the bracket opening here belong to a sentence? Not when nobody closes it, and not when it is a remark or a thought alone. */
function holdsTogether(order, caption, at, alone) {
  const open = caption.text[at];
  let depth = 0;
  let letters = 0;
  let seen = 0;
  for (let i = caption.index; i < Math.min(order.length, caption.index + 3); i += 1) {
    const { text } = order[i];
    for (let k = i === caption.index ? at : 0; k < text.length; k += 1) {
      if (text[k] === open) depth += 1;
      else if (text[k] === ROUND[open]) depth -= 1;
      else if (!/\s/u.test(text[k])) letters += 1;
      if (!depth) return !alone || (letters <= REMARK && /^\S/u.test(text.slice(k + 1)));
      seen += 1;
      if (seen > 80) return false;
    }
  }
  return false;
}

const CUT_ANYWHERE =
  /^(?:[をんっゃゅょー]|ね|て|た[らり]|で[すし]|ま(?:す|した|せん)|なん(?:です|だ)|けど|ので|から|が(?!ん)|は(?![いじしな])|に(?![ほげ])|の(?![んど]))/u;
/** How a film is written, from its first captions: spaces between words, 。 at the end of sentences. */
function habitsOf(captions) {
  const rows = captions.slice(0, 80).flatMap((caption) => caption.text.split('\n'));
  // The space beside a song's sign says nothing about the words.
  const spaced = rows
    .map((row) => row.replace(/\s*[♪♫♬♩🎵🎶]+\s*/gu, ''))
    .filter((row) => /\S\s+\S/u.test(row));
  const words = spaced.flatMap((row) => row.trim().split(/\s+/u));
  const full = rows.join('\n').split(/[。｡]/u).length - 1;
  const gaps = rows.join('\n').match(/　/gu)?.length ?? 0;
  const length = lettersIn(words.join('')) / (words.length || 1);
  return {
    spaced: spaced.length >= rows.length / 5 && length <= 8,
    // Books for children put the wide space between words, where a film puts it between sentences.
    wideIsWord: gaps >= rows.length * 0.4,
    // People cut captions between phrases, a machine after so many letters.
    phrases:
      captions.length >= 12 &&
      captions.slice(0, 80).filter((one) => CUT_ANYWHERE.test(one.text)).length * 20 <=
        Math.min(captions.length, 80),
    marked: full >= Math.min(captions.length, 80) / 5,
  };
}

/** Whole sentences from captions in any cut. Accepts a live source whose captions have no end yet. */
export function joinCaptions(captions) {
  const order = inOrder(captions);
  const habits = habitsOf(order);
  const lines = [];
  // The sentence so far: its runs, its last letters, its length, how many quotes and brackets are open,
  // and whether it stands first in its row.
  const nothingYet = () => ({
    runs: [],
    end: '',
    length: 0,
    open: 0,
    round: 0,
    first: false,
    quote: false,
    speaker: '',
  });
  let said = nothingYet();
  const close = () => {
    const last = said.runs.at(-1);
    if (last) {
      last.text = last.text.trimEnd();
      for (const part of withinLimits(said.runs))
        lines.push({ seq: last.seq, line: makeLine('speech', part, said.speaker) });
    }
    said = nothingYet();
  };
  const say = (caption, at, text, glue, seq, first = false) => {
    const before = said.runs.at(-1);
    if (!before) {
      said.quote = /^[「『]/u.test(text);
      said.first = first;
    }
    if (before && !glue && before.caption === caption && before.at + before.text.length === at)
      before.text += text;
    else said.runs.push({ caption, at, text, glue, seq: before?.seq ?? seq });
    said.end = (said.end + glue + text).slice(-40);
    said.length += glue.length + text.length;
    for (const { 0: sign, index } of text.matchAll(/[「」『』（）()【】[\]〈〉《》]/gu))
      if (/[「」『』]/u.test(sign))
        said.open = Math.max(0, said.open + (sign === '「' || sign === '『' ? 1 : -1));
      else if (SHUTS[sign]) said.round = Math.max(0, said.round - 1);
      else if (said.round) said.round += 1;
      else if (holdsTogether(order, caption, at + index, !before && !index)) said.round = 1;
  };
  const sung = sungCaptions(order, habits.marked);
  let seq = 0;
  let heardTo = 0;
  for (const [index, caption] of order.entries()) {
    const next = order[index + 1];
    // Keep independent simultaneous cues apart. A topic and its predicate
    // (昨日のことは / もう忘れたよ。) can still be one staggered sentence.
    const previous = said.runs.at(-1)?.caption;
    if (previous && !previous.rolls && caption.fromMs < previous.toMs) {
      const predicate = previous.fromMs < caption.fromMs && /は$/u.test(said.end) &&
        !caption.text.includes('は') && HARD.test(caption.text);
      if (!predicate) close();
    }
    const quiet = !next || next.fromMs - caption.toMs >= 250;
    let firstHere = true;
    const pieces = piecesOf(caption.text, sung.get(caption));
    if (pieces.some(({ kind }) => kind === 'speech'))
      caption.silent = pieces
        .filter(({ kind }) => kind === 'sound')
        .map(({ at, text }) => ({ from: at, to: at + text.length }));
    // A dash or >> in front of the first word takes no time.
    if (pieces.length && !caption.known.has(pieces[0].at))
      caption.known.set(pieces[0].at, caption.fromMs);
    const spans = caption.silent.length ? soundSpans(caption) : [];
    for (const piece of pieces) {
      seq += 1;
      if (piece.kind !== 'speech') {
        if (piece.kind === 'song') close();
        const line = makeLine(piece.kind, [{ caption, at: piece.at, text: piece.text, glue: '' }]);
        if (spans.length && piece.kind === 'sound') {
          // Beside words nobody can say when it is heard, nor how long.
          const [fromMs, toMs] = spans.shift();
          Object.assign(line, { fromMs, toMs, estimated: { from: true, to: true } });
          line.parts = [{ at: 0, fromMs, toMs }];
        }
        lines.push({ seq, line });
        continue;
      }
      const ending = piece.at + piece.text.length === caption.text.length;
      let from = 0;
      let wide = false;
      for (const place of [
        ...placesIn(piece.turn ? '' : said.end.slice(-12), piece.text),
        { at: piece.text.length },
      ]) {
        const text = piece.text.slice(from, place.at);
        if (said.runs.length) {
          const rest = piece.text.slice(from, from + 24).trimStart();
          const gap = firstHere ? Math.max(0, secondAt(caption, piece.at + from).ms - heardTo) : 0;
          const cut =
            (from === 0 && piece.turn) ||
            endsHere(
              said,
              rest.length < 12 && ending && !quiet ? rest + next.text.slice(0, 12) : rest,
              {
                silence: gap / said.runs.at(-1).caption.pace,
                inside: !firstHere,
                joined: from > 0 && /\S$/u.test(said.end),
                wide: wide && !habits.wideIsWord,
                marked: habits.marked,
                phrases: habits.phrases && firstHere,
                leftover: !firstHere && quiet && ending && rest.length < 20 ? rest : '',
                rest: !firstHere && ending && rest.length < 20 ? rest : '',
              },
            );
          if (cut) close();
        }
        const lead = said.runs.length ? 0 : text.length - text.trimStart().length;
        if (text.trim()) {
          if (!said.runs.length) said.speaker = piece.speaker;
          const glue =
            said.runs.length && from === 0 ? glueBetween(said.end, text, habits.spaced) : '';
          say(caption, piece.at + from + lead, text.slice(lead), glue, seq, from === 0);
          firstHere = false;
          heardTo = secondAt(caption, piece.at + from + text.trimEnd().length).ms;
        } else if (said.runs.length) say(caption, piece.at + from, text, '', seq);
        from = place.at;
        wide = Boolean(place.wide);
      }
    }
  }
  close();
  lines.sort((a, b) => a.line.fromMs - b.line.fromMs || a.seq - b.seq);
  return lines.map(({ line }) => line);
}

// ---------------------------------------------------------------- reading what a learner has

const ENTITIES = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'", lrm: '', rlm: '' };
const TAG = /<\/?(?:c|i|b|u|v|s|lang|ruby|rt|font|span|em|strong)(?:[.\s][^<>]*)?>/giu;
const STAMP = /<((?:\d+:)?\d{1,2}:\d{1,2}[.,]\d{1,3})>/u;

/** Letters the store can keep, in the width the dictionary knows. Nothing a reader sees is lost. */
function cleanLetters(text) {
  return (
    text
      .replace(/\r\n?|[\u000b\u000c\u0085\u2028\u2029]/gu, '\n')
      // eslint-disable-next-line no-control-regex -- The store refuses these.
      .replace(
        /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u200b\u200e\u200f\u2060\ufeff\ufffd]|\p{Surrogate}/gu,
        '',
      )
      .replace(/[\uff61-\uff9f]+/gu, (run) => run.normalize('NFKC'))
      .replace(/-->/gu, '→')
      .replace(/[^\S\n]+/gu, (run) => (run.includes('　') ? '　' : ' '))
  );
}

/** One caption's own words: marks of the file gone, seconds of single words kept. */
function captionText(raw) {
  let text = raw
    .replace(/<br\s*\/?>/giu, '\n')
    .replace(/<rt(?:[.\s][^<>]*)?>[^<]*(?:<\/rt>)?/giu, '')
    .replace(/<v(?:\.[^\s<>]*)?\s+([^<>]+)>/giu, (_, name) => `\n${name.trim()}：`)
    .replace(TAG, '')
    .replace(/\{\\[^{}]*\}/gu, '')
    .replace(/\\N|\\n(?![a-z])/gu, '\n')
    .replace(/\\h/gu, ' ');
  const words = [];
  const pieces = text.split(new RegExp(STAMP.source, 'gu'));
  text = '';
  for (let i = 0; i < pieces.length; i += 2) {
    text += cleanLetters(
      pieces[i].replace(
        /&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,4}));/giu,
        (all, ten, hex, name) => {
          if (name) return ENTITIES[name.toLowerCase()] ?? all;
          const code = ten ? Number(ten) : parseInt(hex, 16);
          return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : '';
        },
      ),
    );
    if (i + 1 < pieces.length) words.push({ at: text.length, ms: milliseconds(pieces[i + 1]) });
  }
  for (const word of words) while (/[^\S\n]/u.test(text[word.at] ?? '')) word.at += 1;
  return tidyRows(text, words);
}

/** Trim rows and drop empty ones while every known second keeps its place. */
function tidyRows(text, words) {
  let out = '';
  const moved = [];
  let at = 0;
  for (const row of text.split('\n')) {
    const lead = row.length - row.trimStart().length;
    const kept = row.trim();
    if (kept) {
      if (out) out += '\n';
      for (const word of words)
        if (word.at >= at && word.at <= at + row.length && word.ms !== null)
          moved.push({ at: out.length + pinned(word.at - at - lead, 0, kept.length), ms: word.ms });
      out += kept;
    }
    at += row.length + 1;
  }
  return { text: out, words: moved };
}

const CLOCK = '(?:(\\d{1,6}):)?(\\d{1,3}):(\\d{1,2})(?:[.,](\\d{1,3}))?';
function milliseconds(text) {
  const found = new RegExp(`^${CLOCK}$`, 'u').exec(text);
  if (!found || Number(found[3]) > 59 || (found[1] && Number(found[2]) > 59)) return null;
  const ms =
    ((Number(found[1] || 0) * 60 + Number(found[2])) * 60 + Number(found[3])) * 1000 +
    Number((found[4] || '').padEnd(3, '0'));
  return ms < LIMITS.lastMs ? ms : null;
}

const narrow = (row) =>
  row.replace(/[０-９：．，]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 0xfee0));

/** WebVTT and SubRip in any condition: a time row opens a caption, whatever stands around it. */
function readCues(text) {
  const rows = text.split('\n');
  const vtt = /^\s*WEBVTT/u.test(text);
  const cues = [];
  let dropped = 0;
  let broken = false;
  let cue = null;
  let skip = vtt;
  let afterBlank = false;
  for (const [index, raw] of rows.entries()) {
    const row = raw.trim();
    const aboveTime = rows[index + 1]?.includes('-->');
    if (raw.includes('-->')) {
      const [, from, to] = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]*)/u.exec(narrow(raw)) ?? [];
      const fromMs = from ? milliseconds(from) : null;
      const toMs = to ? milliseconds(to) : null;
      cue = fromMs === null ? null : { fromMs, toMs: toMs > fromMs ? toMs : null, rows: [] };
      if (cue) cues.push(cue);
      else dropped += 1;
      if (!cue || cue.toMs === null) broken = true;
      skip = !cue;
    } else if (!raw) skip = false;
    else if (afterBlank && vtt && /^(?:NOTE(?:\s|$)|STYLE$|REGION$)/u.test(row)) skip = true;
    else if (skip || !row || (aboveTime && (/^\d+$/u.test(row) || (afterBlank && vtt)))) {
      // Notes, the head, and the number or name above a time are no words of the film.
    } else if (
      afterBlank &&
      !rows[index + 1] &&
      /^(?:\d+|\d+:[\d:.,]*\s*-{0,2})$/u.test(row) &&
      !rows.slice(index + 1).some(Boolean)
    )
      broken = true;
    else if (cue) cue.rows.push(raw);
    else dropped += 1;
    afterBlank = !raw;
  }
  if (cue && !cue.rows.length && !/\n[^\S\n]*\n/u.test(text.slice(text.trimEnd().length)))
    broken = true;
  const captions = [];
  for (const { fromMs, toMs, rows: own } of cues) {
    const found = captionText(own.join('\n'));
    if (found.text) captions.push({ fromMs, toMs, ...found });
    else dropped += 1;
  }
  return { captions, dropped, broken, vtt };
}

const nearly = (row) => row.replace(/\s/gu, '');
/** Rolling captions show a row again under the next one. What was on the screen already is not said twice. */
function withoutRepeats(captions) {
  let repeats = 0;
  let shown = [];
  let shownTo = -1;
  const out = [];
  for (const caption of captions) {
    const rows = caption.text.split('\n');
    const plain = rows.map(nearly);
    const near = caption.fromMs <= shownTo + 100;
    const length = caption.toMs === null ? Infinity : caption.toMs - caption.fromMs;
    let same = 0;
    const firstTimed = caption.words.length
      ? caption.text.slice(0, caption.words[0].at).split('\n').length - 1
      : rows.length;
    // With something new under it a row counts as shown before even after a silence; alone it may be said again.
    for (let n = Math.min(shown.length, rows.length, firstTimed); n > 0 && !same; n -= 1)
      if ((near || n < rows.length) && shown.slice(-n).every((row, i) => row === plain[i]))
        same = n;
    const grown =
      near &&
      !same &&
      plain.length >= shown.length &&
      shown.length &&
      plain[0] !== shown[0] &&
      plain[shown.length - 1].startsWith(shown.at(-1)) &&
      shown.slice(0, -1).every((row, i) => row === plain[i]);
    if (same && (same < rows.length || length <= 50)) repeats += 1;
    else if (grown) repeats += 1;
    if (same || grown) {
      let cut;
      if (same) cut = rows.slice(0, same).join('\n').length + 1;
      else {
        cut = rows.slice(0, shown.length - 1).reduce((sum, row) => sum + row.length + 1, 0);
        for (let left = shown.at(-1).length; left > 0; cut += 1)
          if (!/\s/u.test(caption.text[cut])) left -= 1;
      }
      const text = caption.text.slice(cut).trimStart();
      const moved = caption.text.length - text.length;
      const before = out.at(-1);
      if (text) {
        // A repeated row or growing prefix tells us where the new words start.
        if (before && before.fromMs < caption.fromMs && before.toMs > caption.fromMs)
          out[out.length - 1] = { ...before, toMs: caption.fromMs };
        out.push({
          ...caption,
          text,
          words: caption.words
            .map((word) => ({ at: word.at - moved, ms: word.ms }))
            .filter((word) => word.at >= 0),
        });
      } else if (before && length <= 50 && caption.toMs !== null)
        before.toMs = Math.max(before.toMs ?? 0, caption.toMs);
    } else out.push(caption);
    shown = plain;
    shownTo = caption.toMs ?? caption.fromMs + 10_000;
  }
  // Two people who say the same thing are no rolling captions: it must be the habit of the whole file.
  return repeats && repeats >= (captions.length - 1) * 0.3 ? out : null;
}

const PANEL = new RegExp(
  `^[[(（]?(${CLOCK.replace('(?:[.,](\\d{1,3}))?', '')})[\\])）]?(?![\\d:.,])\\s*(.*)$`,
  'u',
);
const SPOKEN_TIME =
  /^(?:(\d+)\s*(?:時間|hours?),?\s*)?(?:(\d+)\s*(?:分|minutes?),?\s*)?(?:(\d+)\s*(?:秒間?|seconds?))?$/u;
/** Text copied out of YouTube's transcript panel: a time on its own row or in front of the words. */
function readPanel(text) {
  const rows = text
    .split('\n')
    .map((row) => row.trim())
    .filter(Boolean);
  const timed = rows.map((row) => {
    const found = PANEL.exec(narrow(row));
    const ms = found ? milliseconds(found[1]) : null;
    return ms === null ? null : { ms, rest: row.slice(row.length - found.at(-1).length) };
  });
  const alone = timed.filter((row) => row && !row.rest).length;
  const inFront = timed.filter((row) => row?.rest).length;
  const captions = [];
  let dropped = 0;
  let last = null;
  for (const [index, row] of rows.entries()) {
    const time = timed[index];
    const counts =
      time &&
      (alone >= inFront ? !time.rest : Boolean(time.rest)) &&
      !(last && time.ms < last.fromMs && last.text === '');
    if (counts) {
      last = { fromMs: time.ms, toMs: null, text: time.rest, words: [] };
      captions.push(last);
    } else if (!last) dropped += 1;
    else {
      const spoken = SPOKEN_TIME.exec(row);
      const same =
        spoken &&
        ((Number(spoken[1] || 0) * 60 + Number(spoken[2] || 0)) * 60 + Number(spoken[3] || 0)) *
          1000 ===
          last.fromMs;
      if (!(same && !last.text)) last.text += (last.text ? '\n' : '') + row;
    }
  }
  const full = [];
  for (const caption of captions) {
    const found = captionText(caption.text);
    if (found.text) full.push({ ...caption, ...found });
    else dropped += 1;
  }
  return { captions: full, dropped, times: alone + inFront };
}

const nothing = (why, dropped = 0) => ({ lines: [], kind: null, dropped, why });
/** Subtitles in any form a learner has them. `why` names what was wrong: with lines, what could be read is there.
 * empty · not-text · too-big · no-times · unknown-offset · cut-off · out-of-order */
export function readSubtitles(text) {
  if (typeof text !== 'string') return nothing('not-text');
  if (!text.trim()) return nothing('empty');
  if (text.length > LIMITS.source) return nothing('too-big');
  const sample = text.slice(0, 20_000);
  // eslint-disable-next-line no-control-regex -- A film, a picture or another alphabet table opened as text.
  const odd = sample.match(/[\u0000-\u0008\u000e-\u001f\ufffd]/gu)?.length ?? 0;
  if (odd > sample.length / 50) return nothing('not-text');
  const source = text.replace(/^\ufeff/u, '').replace(/\r\n?/gu, '\n');
  let kind;
  let read;
  if (source.includes('-->')) {
    if (/^X-TIMESTAMP-MAP/mu.test(source.slice(0, 2000))) return nothing('unknown-offset');
    read = readCues(source);
    kind = read.vtt ? 'webvtt' : 'srt';
  } else {
    read = readPanel(source);
    kind = 'transcript';
    if (!read.times) return nothing(/^\s*WEBVTT/u.test(source) ? 'empty' : 'no-times');
  }
  if (!read.captions.length) return nothing(read.broken ? 'cut-off' : 'empty', read.dropped);
  let why = read.broken ? 'cut-off' : null;
  if (read.captions.some((caption, i) => i && caption.fromMs < read.captions[i - 1].fromMs)) {
    why = 'out-of-order';
    read.captions.sort((a, b) => a.fromMs - b.fromMs);
  }
  const once = withoutRepeats(read.captions);
  const lines = joinCaptions(once ?? read.captions);
  // The panel rounds down to whole seconds: the last word may still sound when the next row has begun.
  if (kind === 'transcript')
    for (const line of lines) {
      line.toMs += 900;
      line.parts.at(-1).toMs += 900;
    }
  return { lines, kind: once ? 'rolling' : kind, dropped: read.dropped, why };
}

// ---------------------------------------------------------------- what the store keeps, and which line is being said

const clock = (ms) => {
  const two = (value) => String(value).padStart(2, '0');
  const seconds = Math.floor(ms / 1000);
  return `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}.${String(ms % 1000).padStart(3, '0')}`;
};

/** Lines as texts that importSuppliedTranscript takes unchanged; several only when a film is too long for one. */
export function storedText(lines, { name = '' } = {}) {
  const parts = [];
  let part = null;
  for (const line of lines) {
    const cue = `\n\n${clock(line.fromMs)} --> ${clock(line.toMs)}\n${line.text}`;
    if (
      !part ||
      part.cues === LIMITS.cues ||
      part.body + line.text.length + 2 > LIMITS.body ||
      part.text.length + cue.length >= LIMITS.file
    ) {
      part = { text: 'WEBVTT', cues: 0, body: 0 };
      parts.push(part);
    }
    part.text += cue;
    part.cues += 1;
    part.body += line.text.length + 2;
  }
  const stem =
    cleanLetters(String(name))
      .replace(/[/\\\n]/gu, ' ')
      .replace(/\.(?:vtt|srt|txt)$/iu, '')
      .trim()
      .slice(0, 200) || '字幕';
  return parts.map(({ text }, i) => ({
    name: `${stem.toWellFormed()}${parts.length > 1 ? ` ${i + 1}` : ''}.vtt`,
    format: 'webvtt',
    text: `${text}\n`,
  }));
}

/** The line being said at this moment, or -1. Where two overlap, the one that began last; speech before a sound. */
export function lineAt(lines, ms) {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (lines[middle].fromMs <= ms) low = middle + 1;
    else high = middle;
  }
  let sound = -1;
  for (let i = low - 1; i >= 0; i -= 1) {
    if (lines[i].toMs <= ms) continue;
    if (lines[i].kind !== 'sound') return i;
    if (sound < 0) sound = i;
  }
  return sound;
}
