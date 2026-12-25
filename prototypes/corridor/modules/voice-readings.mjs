/** What the voice is asked to say for a word: the word as it is written, with its reading beside it.
 *
 * From kana alone the voice cannot know the pitch: あめ comes out as rain where 飴 (candy) was meant, はし as chopsticks where
 * 橋 (bridge) was meant. In a trial of 26 words, each recorded both ways in one voice, the kana had the wrong pitch in
 * four (水, 飴, 橋, 水面) and the written word in none. The written word in turn is sometimes read as another word (辛い as
 * つらい, 訳 as やく). So the written word is said where its sound was listened to and found right, and its kana everywhere
 * else: a word the app's own list does not hold was never listened to. */

// characters a word is written with; the loose radicals (⺮, ⻌) are signs, and only their names can be said
const KANJI = /[\p{Unified_Ideograph}々〆ヶ]/u;
const WRITTEN = /^[\p{Unified_Ideograph}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]+$/u;
const ONLY_KANJI = /^[\p{Unified_Ideograph}々〆ヶ]+$/u;
const READING = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

/** Words of the app's own list (data/share_alike/words.json) that are not said as they are written. A listening check of
 * recorded words (December 2026) heard most of them right from their kana and not from the plain written word; a few were not
 * among the recorded words at all. Two are added by rule: 行く and 何 are said with their other reading, so ゆく and なん are
 * asked for in kana. A reading the list does not give a word (毎月 as まいげつ) needs no line here. */
export const READ_OTHERWISE =
  'お礼 おれい この頃 このごろ ただ中 ただなか 悪しからず あしからず 悪口 わるくち 或 ある 或は あるいは 位はい いはい 為 ため ' +
  '為る する 萎びる しなびる 萎む しぼむ 違える ちがえる 一月 ひとつき 一昨昨日 さきおととい 一昨年 いっさくねん 一神 いっしん ' +
  '一途 いっと 一目 いちもく 引算 ひきざん 雲母 うんも 映える はえる 塩辛い しおからい 於いて おいて 於く おい 温い ぬるい ' +
  '温室 おんしつ 化合 かごう 仮名 かな 何 なん 何々 なになに 何気ない なにげない 何分 なにぶん 加入 かにゅう 家主 やぬし 河 かわ ' +
  '箇条 かじょう 箇条書 かじょうがき 俄 にわか 解す かいす 解する かいする 外方 そっぽ 角 かど 楽む たのしむ 額 がく 割込む わりこむ ' +
  '割算 わりざん 割当 わりあて 冠 かんむり 寒気 さむけ 勘弁 かんべん 堪える こらえる 慣用 かんよう 肝腎 かんじん 眼 め 願 がん ' +
  '基 もと 基づく もとづく 幾多 いくた 既存 きそん 帰省 きせい 気障 きざ 気風 きふう 詰る なじる 救助 きゅうじょ 求 きゅう 球 きゅう ' +
  '給う たまう 供 とも 強 きょう 恐縮 きょうしゅく 局限 きょくげん 曲る まがる 極 ごく 玉 たま 筋立て すじだて 謹む つつしむ ' +
  '近郊 きんこう 金 かね 具える そなえる 具わる そなわる 空ろ うつろ 空振り からぶり 偶 たま 係わる かかわる 傾らか なだらか ' +
  '敬具 けいぐ 経る へる 経綸 けいりん 継目 つぎめ 欠く かく 欠乏 けつぼう 決 けつ 月賦 げっぷ 喧しい やかましい 捲る めくる ' +
  '見す みなし 見込 みこみ 見世物 みせもの 幻燈 げんとう 現存 げんそん 言論 げんろん 後回し あとまわし 御世辞 おせじ 御中 おんちゅう ' +
  '語法 ごほう 交す かわす 公 おおやけ 公正 こうせい 厚生 こうせい 口吟む くちずさむ 口承 こうしょう 好き好き すきずき 工員 こういん ' +
  '工芸 こうげい 紅葉 こうよう 行 ぎょう 行く ゆく 合間 あいま 合唱 がっしょう 黒子 ほくろ 惚ける ぼける 採択 さいたく 祭 まつり ' +
  '際 さい 作り つくり 昨夜 ゆうべ 札 さつ 山脈 さんみゃく 産物 さんぶつ 産霊 むすひ 算盤 そろばん 残忍 ざんにん 仕掛 しかけ ' +
  '仕組 しくみ 市場 いちば 志す こころざす 思い掛けない おもいがけない 支出 ししゅつ 止める やめる 氏 し 私立 しりつ 至 いたり ' +
  '賜 たまもの 似合い にあい 字引 じびき 治療 ちりょう 辞 じ 湿気る しける 実 み 舎人 とねり 斜 はす 社会科学 しゃかいかがく ' +
  '寂しい さびしい 弱 じゃく 主 ぬし 主神 しゅしん 主体 しゅたい 主要 しゅよう 手拭 てぬぐい 首都 しゅと 寿命 じゅみょう 需要 じゅよう ' +
  '臭い くさい 住 じゅう 淑やか しとやか 出現 しゅつげん 出生 しゅっしょう 出動 しゅつどう 出品 しゅっぴん 所 ところ 書取 かきとり ' +
  '女王 じょおう 嘗める なめる 小父さん おじさん 小母さん おばさん 床の間 とこのま 掌 てのひら 省みる かえりみる 笑い わらい 場合 ばあい ' +
  '情深い なさけぶかい 情無い なさけない 植木 うえき 殖やす ふやす 職能 しょくのう 侵す おかす 寝巻 ねまき 心中 しんじゅう ' +
  '振り仮名 ふりがな 振起 しんき 振舞う ふるまう 浸す ひたす 申し分 もうしぶん 真ん円い まんまるい 真上 まうえ 真中 まんなか ' +
  '神学 しんがく 神名 しんめい 身体 しんたい 辛い からい 人差指 ひとさしゆび 人民 じんみん 刃 は 塵 ごみ 吹奏 すいそう 数 すう ' +
  '世の中 よのなか 是正 ぜせい 成就 じょうじゅ 正 せい 清ます すます 清む すむ 生 せい 生る なる 生意気 なまいき 生臭い なまぐさい ' +
  '生真面目 きまじめ 盛 せい 盛り さかり 盛装 せいそう 精々 せいぜい 誓う ちかう 静的 せいてき 節 ふし 先だって せんだって ' +
  '専修 せんしゅう 扇ぐ あおぐ 漸く ようやく 全線 ぜんせん 素 もと 相 そう 送り仮名 おくりがな 蔵相 ぞうしょう 足跡 あしあと 其 その ' +
  '損う そこなう 他 た 打合せ うちあわせ 怠る おこたる 腿 もも 貸間 かしま 退ける どける 退院 たいいん 代る代る かわるがわる ' +
  '大家 おおや 大部 たいぶ 大部分 だいぶぶん 大分 だいぶ 大凡 おおよそ 大木 たいぼく 濯ぐ すすぐ 只 ただ 脱出 だっしゅつ 耽る ふける ' +
  '断える たえる 値 ね 知 ち 知合い しりあい 弛む たるむ 智識 ちしき 池 いけ 遅くとも おそくとも 着せる きせる 中味 なかみ 注 ちゅう ' +
  '注す さす 著しい いちじるしい 著す あらわす 聴講 ちょうこう 超過 ちょうか 直 じき 通り とおり 吊す つるす 釣 つり 剃刀 かみそり ' +
  '堤 つつみ 提出 ていしゅつ 天神 てんじん 店員 てんいん 店屋 みせや 殿 どの 田ぼ たんぼ 賭 かけ 都 と 度 たび 東 ひがし ' +
  '盗む ぬすむ 湯飲 ゆのみ 灯 ひ 答 こたえ 道順 みちじゅん 独神 ひとりがみ 届 とどけ 馴々しい なれなれしい 難 なん 日日 ひにち ' +
  '日暮らし ひぐらし 入手 にゅうしゅ 年代 ねんだい 乃至 ないし 杯 さかずき 売行き うれゆき 剥す はがす 薄弱 はくじゃく 斑 むら ' +
  '微笑 びしょう 毘古 ひこ 美神 びしん 百舌鳥 もず 表示 ひょうじ 描く えがく 瓶詰 びんづめ 付合う つきあう 武 ぶ 封建 ほうけん ' +
  '腹立ち はらだち 平仮名 ひらがな 平野 へいや 柄 え 片仮名 かたかな 便 びん 保育 ほいく 呆れる あきれる 報ずる ほうずる ' +
  '奉る たてまつる 抱く いだく 放れる はなれる 方 かた 方々 かたがた 法 ほう 没収 ぼっしゅう 没落 ぼつらく 末葉 すえば 無沙汰 ぶさた ' +
  '婿 むこ 明明後日 しあさって 姪 めい 免れる まぬがれる 綿 めん 面目 めんぼく 目下 めした 目覚し めざまし 目覚しい めざましい ' +
  '夜更し よふかし 野 の 野外 やがい 訳 わけ 唯 ただ 優越 ゆうえつ 憂鬱 ゆううつ 有様 ありさま 予て かねて 余所見 よそみ 様 よう ' +
  '用品 ようひん 要 かなめ 陽射 ひざし 欲深い よくふかい 落す おとす 落る おちる 落着く おちつく 落葉 おちば 離婚 りこん 率 りつ ' +
  '立神 たてがみ 溜息 ためいき 凌ぐ しのぐ 零 れい 露 つゆ 話中 はなしちゅう 伜 せがれ 凭れる もたれる 嘴 くちばし 埃 ほこり ' +
  '婉曲 えんきょく 捩る ねじる 捩れる ねじれる 狡い ずるい 聳える そびえる 躾ける しつける 鐵道 てつどう 霰 あられ 背 せ 年 とし ' +
  '西 にし 花 はな 建て だて 事務所 じむしょ 講義 こうぎ 急 きゅう ジェット機 ジェットき 自殺 じさつ 指導 しどう 順 じゅん ' +
  '製品 せいひん 従姉妹 いとこ 歌謡 かよう 組 くみ 酌む くむ 位 くらい 訓 くん 射す さす 唯一 ゆいいつ 因る よる 碗 わん ' +
  '機構 きこう 通信 つうしん 問い とい 中身 なかみ 馬鹿 ばか 分 ぶん 棟 むね 粗い あらい 英和 えいわ 消化 しょうか 雑巾 ぞうきん ' +
  'その他 そのた 捕える とらえる 幼稚 ようち 高原 こうげん 採掘 さいくつ 財政 ざいせい 尊ぶ とうとぶ 特派 とくは 軒並 のきなみ ' +
  '背景 はいけい 雄 おす 我 が 行政 ぎょうせい 絶える たえる 手数 てすう 適応 てきおう 屎尿 しにょう 丸々 まるまる 峰 みね 岳 たけ ' +
  '狐 きつね 少い すくない 黄いろい きいろい 午 ひる 話声 はなしごえ 栗 くり 午飯 ひるめし 聞える きこえる 経 きょう ' +
  'とり落す とりおとす 蟹 かに 磐 いわ 環 わ 飛込む とびこむ 樺 かば 柔か やわらか 円石 まるいし 錐 きり 睡る ねむる 頸 くび ' +
  '合せる あわせる 焔 ほのお 雇用 こよう 公論 こうろん 栖 すみか 甍 いらか 尋ぬ たずぬ 小家 こいえ 硯 すずり 園生 そのう ' +
  '折衝 せっしょう 閃き ひらめき 歩 ほ 葦 あし 斯 ここ 伊 い 國學 こくがく 喫茶 きっさ 葦原 あしはら 撰 せん 表れる あらわれる ' +
  '篤い あつい 同義 どうぎ 叙述 じょじゅつ 俯瞰 ふかん 凛と りんと';
/** Two words share these written forms (行った is いった and おこなった): only the reading says which one is meant. */
export const SHARED_FORMS = '行う おこなう 通う かよう 開く あく 開く ひらく 空く あく 空く すく 入る いる';

const hiragana = (text) => text.replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 96));
/** A word and its reading without the ending they share, so that every form of the word is known: 辛い からい and
 * 辛かった からかった are both 辛 から. */
function stem(written, reading) {
  const word = [...written], said = [...hiragana(reading)];
  while (word.length > 1 && said.length > 1 && !KANJI.test(word.at(-1)) && hiragana(word.at(-1)) === said.at(-1)) { word.pop(); said.pop(); }
  return `${word.join('')} ${said.join('')}`;
}
const pairs = `${READ_OTHERWISE} ${SHARED_FORMS}`.split(' ');
const LISTED = new Set();
for (let at = 0; at < pairs.length; at += 2) LISTED.add(stem(pairs[at], pairs[at + 1]));

/** { text, reading } where the written word is said and its reading goes with it, { text } where the reading itself is said.
 * `usual` is the reading the app's own list gives the written word. Without one the word was never listened to. Asked for
 * another one (人気 as ひとけ), the voice would say the usual one. */
export function spokenForm(written, reading, usual = '') {
  const word = String(written || '').trim(), said = String(reading || '').trim();
  const alone = { text: said };
  if (!KANJI.test(word) || !WRITTEN.test(word) || !READING.test(said)) return alone;
  // a character's own reading (駅 エキ on a kanji card) is a sound, not the word
  if (/^[\p{Script=Katakana}ー]+$/u.test(said) && !/\p{Script=Katakana}/u.test(word)) return alone;
  if (LISTED.has(stem(word, said))) return alone;
  const known = String(usual || '').split(/[^\p{Script=Hiragana}\p{Script=Katakana}ー]+/u).filter(Boolean).map(hiragana);
  if (!known.includes(hiragana(said))) return alone;
  return { text: word, reading: said };
}
/** The same for a short phrase and its reading in kana: said as written unless one of its words is known to be read otherwise. */
export function spokenPhrase(written, reading) {
  const phrase = String(written || '').trim(), said = String(reading || '').trim();
  if (!said) return { text: phrase };
  if (!KANJI.test(phrase)) return { text: said };
  const heard = hiragana(said);
  const runs = phrase.match(/[\p{Unified_Ideograph}々〆ヶ]+/gu) || [];
  for (const pair of LISTED) {
    const [word, sound] = pair.split(' ');
    // 辛 stands alone between kana (辛いカレー), not inside another word (辛抱); a word with kana inside (お礼) is found as it is
    const there = ONLY_KANJI.test(word) ? runs.includes(word) : phrase.includes(word);
    if (there && heard.includes(sound)) return { text: said };
  }
  return { text: phrase, reading: said };
}
