#!/usr/bin/env node
// Repairs homograph/look-alike lighting in share_alike/radical-strokes.json against
// the committed KanjiVG stroke paths and KANJIDIC2 membership. Idempotent.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../data');
const readJson = (rel) => JSON.parse(readFileSync(join(DATA_DIR, rel), 'utf8'));

const docPath = join(DATA_DIR, 'share_alike/radical-strokes.json');
const doc = JSON.parse(readFileSync(docPath, 'utf8'));
const kanji = readJson('share_alike/kanji.json').kanji;
const radicals = readJson('share_alike/kanji.json').radicals;
const radInfo = readJson('share_alike/radicals214.json');
const refExtra = readJson('share_alike/reference-extra.json');
const kanjiIndexes = readJson('share_alike/kanji-indexes.json');
const { createRadicalIndex } = await import('../modules/radical-index.mjs');
const table = createRadicalIndex({
  kanji,
  radInfo,
  radicals,
  referenceExtra: refExtra,
  kanjiIndexes,
});
const classical = new Map(refExtra.kanjiFacts.map((row) => [row[0], row[2]]));
const g74 = new Set(table.group(74)?.chars || []);
const g130 = new Set(table.group(130)?.chars || []);
const signs = doc.signs;

const dropKey = (c, n) => {
  if (signs[c] && Object.hasOwn(signs[c], String(n))) delete signs[c][String(n)];
};

// Fire (86): bird, fish and horse feet/tails are not 火/灬.
const ANIMAL_RADICALS = new Set([195, 196, 187]);
const isAnimalFoot = (c) =>
  c === '鳥' || c === '魚' || c === '馬' ||
  ANIMAL_RADICALS.has(classical.get(c)) ||
  (kanji[c]?.parts || []).some((p) => p === '鳥' || p === '魚' || p === '馬');
for (const c of Object.keys(signs)) {
  if (signs[c]['86'] && isAnimalFoot(c)) dropKey(c, 86);
}

// Earth (32) must not light 士; sun (72) must not light 曰 (classical 73).
for (const c of Object.keys(signs)) {
  if (signs[c]['32'] && signs[c]['33']) dropKey(c, 32);
  if (signs[c]['72'] && classical.get(c) === 73) dropKey(c, 72);
}

// Enter (11) must not light a 人 roof; moon (74) must not light 且 or flesh.
for (const c of Object.keys(signs)) {
  if (signs[c]['11'] && signs[c]['9']) dropKey(c, 11);
  const moonOwns74 = g74.has(c) || c === '明';
  if (!moonOwns74) dropKey(c, 74);
  const fleshOwns130 = (g130.has(c) || c === '豚') && signs[c]['130'];
  if (!fleshOwns130) dropKey(c, 130);
}

// 五 in 語/悟 is not 二.
for (const c of Object.keys(signs)) {
  if (signs[c]['7'] && (kanji[c]?.parts || []).includes('五')) dropKey(c, 7);
}

// Modern variants and KANJIDIC2-filed tiles that stood all ink, plus 曰 曽 and 艮 in 朗.
const FIXED_SIGNS = {
  '川': { '47': [0, 1, 2] },
  '西': { '146': [0, 1, 2, 3, 4, 5] },
  '朗': { '74': [6, 7, 8, 9], '138': [0, 1, 2, 3, 4, 5] },
  '夏': { '35': [7, 8, 9] },
  '全': { '11': [0, 1] },
  '当': { '58': [3, 4, 5] },
  '亀': { '5': [10] },
  '由': { '102': [0, 1, 2, 3, 4] },
  '甲': { '102': [0, 1, 2, 3, 4] },
  '申': { '102': [0, 1, 2, 3, 4] },
  '采': { '165': [0, 1, 2, 3, 4, 5, 6, 7] },
  '彙': { '58': [1, 2, 4] },
  '曽': { '73': [...(signs['曽']?.['73'] || signs['曽']?.['72'] || [7, 8, 9, 10])] },
};
for (const [c, byRad] of Object.entries(FIXED_SIGNS)) {
  for (const [n, indices] of Object.entries(byRad)) signs[c][n] = indices;
}

// Strokes the archive files under a radical though they draw another sign: 儿 under 八, 冫 under 二, 匸 under 匚, 士 under 土,
// or only a piece of another radical: 亻 in 彳, 冖 in 宀, 厂 in 广, 目 in 貝, 貝 in 頁. Such a tile stays all ink.
const ANOTHER_SIGN = {
  7: '茨巻拒距峡挟狭券圏拳済斎剤姿諮資次勝斉脊逓盗藤謄騰那廃発伴判半畔俵表恣',
  8: '園猿遠慈滋磁喪衷俵表',
  9: '維衛往雅快劾街該骸核獲確穫勧巻歓観擬疑凝径携桁決券圏拳権雇顧後御護行衡刻在雑雌実集従縦術春准循準勝焦礁衝錠進推是征隻旋疎礎奏存堆待泰題濯奪誰綻稚徴懲椎鶴堤定提徹徒藤謄騰得徳難派彼微復覆奮奉棒撲脈婿役躍愉癒諭輸唯雄擁曜羅履離律',
  10: '慨概隔勘堪既稽四就蹴商深甚探微匹融',
  12: '遺逸員院韻唄駅横黄貨賀塊貝慨概隔額顎冠勘喚堪完慣換貫玩頑願既貴輝鬼究窮競況暁空窟傾兄稽穴賢顕元虎顧光控貢購項克頃魂唆鎖債財搾賛酸四資賜児慈質尺釈呪就蹴醜充銃祝俊順償商焼賞深甚尽須瀬勢積績責窃先洗善窓贈側則測賊続損貸題択沢探窒昼貯兆挑眺跳頂沈賃漬潰偵貞貼賭党桃統逃頭読突頓熱廃敗買売賠発販煩晩費微匹賓頻負賦噴墳憤勉貿睦魔枕魅免訳融預窯頼陸陵領類賂賄貪頰',
  13: '隔愚偶遇隅稿高儒需嘱属端網融璃離',
  14: '宛安案院宇宴演嫁家寡稼害額割轄寒完官寛棺管館寄宜客宮究窮空窟穴憲控塞宰搾察擦字室実蛇寂守狩宗宿縮宵錠審崇窃宣窓宅綻窒宙貯定突寧賓富宝密蜜容溶窯寮腕踪',
  15: '楽弱渋尽摂兆挑眺跳溺桃逃薬率塁',
  16: '疫殴撃股穀殺設鍛段殿投搬般盤風没役嵐毀',
  17: '逆歯純塑遡屯頓鈍齢鬱',
  18: '帰',
  20: '為逸艶解角喚換陥危亀偽久急漁魚鯨衡象城浄色触畝成盛誠静絶鮮争像晩負別勉免',
  21: '皆階昆混鹿批比陛麗麓楷鬱諧',
  22: '欧殴勘堪巨拒距駆慌荒甚枢亡忘忙望妄盲網',
  23: '慌荒亡忘忙望妄盲網',
  24: '囲井艶卸戒械開革刊勘堪干汗甘肝岸伎基岐旗期棋棄技欺許靴勲薫刑型形研軒鼓御碁孝幸耕紺宰栽裁載柵錯冊算嗣支枝肢辞執遮借種腫重庶昇衝乗剰辛甚垂睡世席惜昔籍措曹槽葬遭唾帯戴滞坪典展渡度働動年濃農覇媒避飛鼻評瓶阜併塀平弊壁癖偏編遍弁報豊某謀満餅郵葉倫輪弄論丼摯璧辣',
  25: '延卸下企擬疑凝御肯歳止祉紫雌歯寂従渋縦叔淑渉症証上錠是征政整正戚旋疎礎題綻誕捗堤定提峠督頻賦武歩婿齢歴',
  26: '貿留瑠',
  27: '威越応拡感憾幾機慶減庫后広康鉱座歳鹿遮循盾庶序床粧辱唇娠振震席戚薦臓蔵庁底庭逓店渡度唐糖濃農廃府腐蔑摩磨魔麻滅茂庸麗廉廊麓',
  28: '握屋塊鬼孤弧至室醜節即致窒倒到髪魔魅緻',
  30: '偉緯違遺衛沖蚊確隔革官患棺管韓館岩貴距強串蛍研遣碁硬稿高砂砕蚕磁蛇硝礁触澄石跡践礎騒促捉足拓濁短中仲忠虫跳潰妬登痘豆踏頭闘独虹破蛮碑風砲蜂豊磨繭蜜躍融踊嵐硫踪',
  32: '握越屋嚇起教孝考酵拷至室赦煮者趣暑緒署諸赤走致窒著超徒賭都倒到箸赴老緻',
  33: '舎捨周週彫調舗',
  34: '夏',
  36: '傑残死殊瞬殉殖葬舞隣例列烈裂',
  37: '挨医擬疑凝犬献侯候喉衡獄嫉疾獣状然族短知痴燃伏黙矢嗅',
  40: '確究窮空窟穴控搾窃窓窒鶴突窯',
  42: '斎捗',
  44: '君群郡',
  46: '屈掘窟出拙堀満揺謡両',
  47: '棄滞流硫',
  49: '艶色絶把肥',
  50: '制製逓',
  51: '卸開許刑型形献研午御南',
  53: '鹿麗麓',
  55: '囲井艶棄暁曲耕柵錯冊嗣借升昇焼惜昔籍措曹槽遭帯滞典展濃農飛鼻噴墳憤偏編遍豊奔倫輪論丼',
  56: '威域越我餓戒械感憾幾機畿儀戯犠義議減栽歳裁載桟残識城織職成盛誠戚戦浅繊践銭臓蔵賊戴伐閥賦武蔑滅茂惑箋',
  64: '材財閉',
  67: '済剤',
  72: '闇意韻演艶押億憶臆俺音果菓課皆階楽願亀境鏡響錦愚偶遇隅恵激原源梗甲皇硬香黒撮識軸習宿縮鐘織職伸申神紳専戦泉潜線腺禅僧層捜挿巣槽痩遭増憎贈袖単弾宙抽的典憧瞳童届縄濃農伯拍泊白舶迫百便穂豊帽冒貌墨埋岬綿黙野薬油優憂由裸欄理裏里厘彙楷諧',
  75: '委移萎稲穏科稼穫季菌稽稿耕香穀私種愁秀秋称乗剰税積籍租稚秩程透秘秒穂摩磨魔麻耗誘利痢和',
  80: '慣貫',
  81: '鹿麗麓',
  85: '康准承蒸逮隷',
  86: '潟薦',
  88: '較交効校絞郊',
  93: '制製',
  95: '慈滋磁',
  96: '往主住柱注駐',
  99: '基旗期棋欺碁',
  101: '猟',
  102: '果菓塊鬼漁魚愚偶遇隅鯨衡魂醜鮮巣卑碑鼻魔魅裸彙',
  109: '遺員韻唄夏寡貨賀貝額顎慣貫頑顔願貴傾憩賢顕顧貢購項頃鎖債財賛資賜自質首臭順償賞須瀬積績責贈側則息測賊損貸題貯頂賃漬潰偵貞貼賭頭導道頓敗買賠販煩頒費鼻貧賓頻負賦噴墳憤貿預頼領類賂賄嗅貪頰',
  117: '暗闇意韻億憶臆音顔境鏡響宰産辞識襲商織職辛滝避壁癖傍璧籠辣',
  119: '歯釈粛審藩番翻来齢',
  123: '業',
  132: '夏寡首導道',
  134: '捜痩',
  138: '慨概既郷響爵節即',
  142: '嘱属',
  145: '園猿遠喪',
  146: '酵酷酸酌酒酬醜遵醸酢酔醒尊酎配猶酪',
  151: '鼓樹膨',
  154: '額顎頑顔願傾顕顧項頃順須瀬題頂頭頓煩頒頻預頼領類頰',
  166: '黒墨黙',
  171: '康',
  195: '衡',
  208: '猟',
};
for (const [n, chars] of Object.entries(ANOTHER_SIGN)) for (const c of chars) dropKey(c, n);

// The radical stands there beside such a look-alike: only its own strokes stay red.
const ONLY_THESE = {
  '暗': { 72: [0, 1, 2, 3] },
  '鋭': { 12: [8, 9] },
  '悦': { 12: [3, 4] },
  '閲': { 12: [8, 9] },
  '械': { 4: [6] },
  '殻': { 16: [5, 6] },
  '幹': { 24: [0, 1, 6, 7] },
  '峡': { 9: [5, 6] },
  '挟': { 9: [5, 6] },
  '狭': { 9: [5, 6] },
  '矯': { 37: [6, 7, 8] },
  '暁': { 24: [4, 5] },
  '献': { 24: [0, 1] },
  '魂': { 28: [2, 3] },
  '催': { 9: [0, 1] },
  '蹴': { 30: [9, 10, 11] },
  '徐': { 9: [3, 4] },
  '焼': { 24: [4, 5] },
  '寝': { 14: [9, 10] },
  '税': { 12: [5, 6] },
  '説': { 12: [7, 8] },
  '脱': { 12: [4, 5] },
  '南': { 24: [0, 1] },
  '頒': { 12: [0, 1] },
  '俵': { 145: [6, 7, 8, 9] },
  '表': { 145: [4, 5, 6, 7] },
  '貧': { 12: [0, 1] },
  '噴': { 24: [3, 4] },
  '墳': { 24: [3, 4] },
  '憤': { 24: [3, 4] },
  '俸': { 9: [0, 1] },
  '奔': { 24: [3, 4] },
  '梨': { 75: [7, 8, 9, 10] },
  '糧': { 72: [6, 7, 8, 9] },
  '量': { 72: [0, 1, 2, 3] },
  '路': { 30: [10, 11, 12] },
  '露': { 30: [18, 19, 20] },
  '威': { 62: [1, 6, 7, 8] },
  '僕': { 9: [0, 1] },
};
for (const [c, byRad] of Object.entries(ONLY_THESE)) Object.assign(signs[c], byRad);

// The archive names other strokes or none, while the same figure shows its red in a twin: 瓦 for 瓶, 奉 for 奏, 延 for 卸 and 御, 明 for 盟.
const STANDS_THERE = {
  '盟': { 74: [4, 5, 6, 7] },
  '卸': { 77: [3, 4, 5, 6] },
  '御': { 77: [6, 7, 8, 9] },
  '奏': { 37: [2, 3, 4, 6, 7, 8] },
  '瓶': { 3: [10] },
};
for (const [c, byRad] of Object.entries(STANDS_THERE)) signs[c] = { ...signs[c], ...byRad };

writeFileSync(docPath, `${JSON.stringify(doc)}\n`);
console.log('repaired radical-strokes.json');
