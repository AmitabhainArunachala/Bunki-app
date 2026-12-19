// Display-only index. Source: Bunki's pinned KANJIDIC2 classical projection
// (EDRDG, CC BY-SA, see share_alike/kanji-indexes.json), radicals214.json.
// Keep exact code points, including the CJK compatibility block and non-BMP kanji.
// No global state, network, user history, DOM, mastery, or change to learner records.
const EXPECTED = 10384;
const RADICAL_EMPTY = Object.freeze([]);
const radicalScalar = s => typeof s === 'string' && [...s].length === 1 && !/[\uD800-\uDFFF]/u.test(s);
const validN = n => Number.isInteger(n) && n >= 1 && n <= 214;
const radicalOwn = (o,k) => o != null && Object.prototype.hasOwnProperty.call(o,k) ? o[k] : undefined;
const array = v => Array.isArray(v) ? v : RADICAL_EMPTY;
const word = s => typeof s === 'string' ? s.trim() : '';
const byPoint = (a,b) => a.codePointAt(0) - b.codePointAt(0);

// Narrow placement dictionary. Each literal is an explicit visual attestation.
// The exact classical number must ALSO match. SKIP is a check on the split,
// never proof of which component occupies it. Unknown => unpositioned base.
// 土 covers the left-column forms of group 32 in this edition. Elsewhere this
// deliberately covers a subset. Do not extrapolate left from a radical's name.
// Columns: classical number, visible form (empty = class glyph), direction,
// first SKIP split (left/right, top/bottom or enclosure), checked literals.
const PLACEMENTS = [
  [32, '', 'left', 1,
    '㙊圦圩圬圮圯地圳圷圸圻圾址坂均坊坍坎坏坑坡坤坦坩坪坫坭坮坯坰坱坳坵坷坻坼坿垃垉垓垗垜垝垞垠垢垣垤垧垪垰垳埃埆埇埈埋埌城埏埒埓埔埖埗埝域埠埡埣埤埦埧埭埰埴埵埸培埼埽堀堄堆堈堉堋堌堙堝堞堠堤堦堧堪堭堰場堵堺堽堿塀塊塌塏塐塒塔塕塘塙塚塡塢塤塩填塲塼塿墀墁境墈墉墐増墝增墟墠墦墩墫墳墸墹墺墻壇壈壊壌壎壒壔壕壖壗壙壚壜壝壞壠壤壥壩塚'],
  [9,'亻','left',1,'仁仏仕他付仙代仮仰仲件任伎伏伐休伜伝伯伴伸伺似但位低住佐体何作佰佳併使例侍供依価侮侯侵侶便係促俄俊俗保信修俳俵俸俺個倍倒候借倣値倫倹偉偏停健側偵偶偽傍傑備催傲債傷傾僅働像僕僚僧儀億儒償優儲'],
  [18,'刂','right',1,'刈刊刑列判別利到制刷刹刺刻剃則削剖剛剣剤剥副剰割創劇剝'],
  [30,'','left',1,'叩叫叱𠮟叶吐吟吠吸吹呟呪味呼咥咲咳咽哺唄唆唯唱唾喉喋喚喝喧喩喫嗅嗜嘆嘘嘱嘲嘴噂噌噛噴嚇囁'],
  [31,'','enclosure',3,'囚四回因団困囲図固国圏園國'],
  [38,'','left',1,'奴好如妃妊妖妙妨妬妹姉始姓姪姫姻娘娠娯婉婚婦婿媒媛嫁嫉嫌嫡嬉嬢'],
  [39,'','left',1,'孔孤孫'],
  [40,'','top',2,'宅宇守安完宗官宙定宛宜宝実客宣室宮宰害宴宵家容宿寂寄寅密富寒寛寝察寡寧審寮'],
  [46,'','left',1,'岐岬峠峡峰崎'],
  [48,'','left',1,'巧'],
  [50,'','left',1,'帆帳帽幅'],
  [57,'','left',1,'引弛弥弦弧張強弾'],
  [61,'忄','left',1,'忙快怖性怪怯恒恨悔悟悦悩悼情惚惜惟惧惨惰愉慄慌慎慢慣慨憎憤憧憬憶憾懐'],
  [62,'','right',1,'戦戯'],
  [64,'扌','left',1,'打払扱扶批技抄把抑投抗折抜択披抱抵抹押抽担拉拍拐拒拓拘拙招拝拠拡括拭拶拷拾持指挑挟挨挫振挿捉捕捗捜捧捨捩据捲捻掃授排掘掛採探接控推措掲掴掻揃揉描提揚換握揮援揺損搬搭携搾摂摘撒撤撫撮撲擁操擦擬'],
  [69,'','right',1,'斬断新'],
  [70,'','left',1,'於施旅旋族旗'],
  [72,'','left',1,'旺明映昧昨昭時晩晴暁暇暖暗曖曜'],
  [74,'','left',1,'服朕'],
  [75,'','left',1,'札朴机朽杉材村杖杯松板析枕枚枝枠枢枯柄柱柳柵柿栃栓校株核根格桁桃桜桟梅梗梢梯械棋棒棚棟棺椀椅植椎椒検楕極楷楼概構槌様槽標模権横樹橋機檻櫛欄'],
  [78,'','left',1,'殉殊残殖'],
  [85,'氵','left',1,'氾汁汎汗汚江池汰汲決汽沃沈沖沙没沢河沸油治沼沿況泊泌法泡波泣泥注泳洋洒洗洛洞津洪活派流浄浅浜浦浪浮浴海浸涂消涙涯液涼淑淡淫深混添清渇済渉渋渓渚減渡渦温測港湖湧湯湾湿満源溜溝溥溶溺滅滋滑滝滞滲滴漁漂漆漏漑演漠漢漫漬漸潔潜潟潤潮潰澄激濁濃濠濡濫濯瀬灌'],
  [86,'','left',1,'灯炉炊炒焼煉煌煙煩燃燥爆燈'],
  [93,'','left',1,'牧物牲特犠'],
  [94,'犭','left',1,'犯狂狙狡狩独狭猛猟猫猶猿獄獲'],
  [96,'王','left',1,'玩珍珠現球理瑠璃環'],
  [102,'','left',1,'町畑畔略'],
  [109,'','left',1,'眠眺眼睡睦睨瞬瞭瞳'],
  [111,'','left',1,'知短矯'],
  [112,'','left',1,'砂研砕砲破硝硫硬碑碗確磁礁礎'],
  [113,'礻','left',1,'礼社祈祉祖祝神祥禄禅禍福'],
  [115,'','left',1,'私秋科秒秘租秤秩称移稀程税稚種稲稼稽稿穂積穏穫'],
  [116,'','top',2,'究空突窃窒窓窟窮窯'],
  [117,'','left',1,'端'],
  [118,'⺮','top',2,'竿笑笛符第筆筈等筋筑筒答策箇箋箒算管箱箸節範築篤簡簿籍籠'],
  [119,'','left',1,'粉粋粒粗粘粧精糊糖糧'],
  [120,'','left',1,'糾紀約紅紋納紐純紙級紛紡細紳紹紺終組経結絞絡給統絵絶絹継続維綱網綴綺綻綿総緑緒線締編緩緯練緻縁縄縛縞縦縫縮績繊繍織繕繰纏'],
  [128,'','left',1,'耽聴職'],
  [130,'⺼','left',1,'肋肌肘肝股肢肥肪肺胆胎胞胴胸脂脆脇脈脚脱脳腕腫腰腸腹腺腿膜膝膨膳臆臓'],
  [137,'','left',1,'航般舶舷船艇艘艦'],
  [140,'艹','top',2,'芋芝芯花芳芸芽苗苛苟若苦英茂茎茨茲茶茹荅草荒荘荷莧莫菊菌菓菜菫華萎落葉著葛董葬蒔蒦蒸蒿蓄蓋蔑蔵蔽蕎蕾薄薦薪薫薬藁藍藤藩藻蘇'],
  [142,'','left',1,'虹蚊蛇蜂蝶'],
  [145,'衤','left',1,'袖被裕補裸裾複褐襖襟'],
  [148,'','left',1,'解触'],
  [149,'','left',1,'訂訃計討訓託記訟訪設許訳訴診証詐詔評詞詠詣試詩詫詮詰話該詳誇誌認誕誘語誠誤説読誰課調談請論諦諧諭諮諸諺諾謀謁謎謙講謝謡謹識譜議譲護'],
  [154,'','left',1,'財販貯貼賂賄賊賑賜賠賦賭購贈'],
  [156,'','wrap',3,'赴起超越趣'],
  [157,'⻊','left',1,'距跡跨路跳践踊踏踪蹴躍躓'],
  [159,'','left',1,'軌軒軟転軸軽較輪輸轄'],
  [162,'辶','wrap',3,'辺込辿迅迎近返迫迭述迷追退送逃逆透逐逓途這通逝速造逢連逮週進逸遂遅遇遊運遍過道達違遜遠遡遣遥適遭遮遵遷選遺避還'],
  [163,'阝','right',1,'那邦邪邸郊郎郡部郭郵都'],
  [164,'','left',1,'酌配酎酔酢酪酬酵酷酸醒醜醸'],
  [167,'','left',1,'釘針釣鈍鈴鉄鉛鉢鉱銀銃銅銘銭鋭鋳鋼錆錠錦錬錮錯録鍋鍛鍵鎌鎖鎮鏡鐘鑑'],
  [169,'','enclosure',3,'閉開閏閑間関閣閥閲闇闌闘'],
  [170,'阝','left',1,'阪防阻附降陏限陛院陣除陥陪陰陳陵陶陸険陽隅隆隊階随隔隙際障隠隣阿'],
  [173,'','top',2,'雪雫雰雲零雷電需震霊霜霞霧霰露'],
  [181,'','right',1,'頂頃項順須預頑頒頓領頬頭頰頻頼額顎顔顕願類顧'],
  [184,'飠','left',1,'飢飯飲飴飼飽飾餅餌餓館饉'],
  [187,'','left',1,'馴駄駅駆駐駒騎騒験騙'],
  [188,'','left',1,'骸髄'],
  [195,'','left',1,'鮮鯨'],
];

const placementByChar = new Map();
for (const [number,display,position,split,chars] of PLACEMENTS) {
  const rule = { number,display,position,split };
  for (const ch of chars) placementByChar.set(ch,rule);
}

function placement(ch, row, meta, info) {
  const p = placementByChar.get(ch);
  if (!p || p.number !== meta.number || info.posEn !== p.position || !word(info.name)) return null;
  const split = array(row.queryCodes?.skip)[0];
  if (typeof split !== 'string' || !split.startsWith(String(p.split) + '-')) return null;
  if (p.number === 32 && !/^1-3-[1-9]\d*$/u.test(split)) return null;
  return p;
}

// Read only direct, literal component links. A shape search has a distinct
// universe; do not translate aliases, assume transitivity or infer placement.
// The pre-baked radicals[].kanji arrays alone can stop at 80.
function shapeLookup({kanji,radicals,partsGraph}, numbered, compare) {
  let table;
  const cache = new Map();
  function build() {
    table = new Map();
    function link(part, ch) {
      if (!radicalScalar(part) || !radicalScalar(ch) || part === ch) return;
      if (!table.has(part)) table.set(part,new Set());
      table.get(part).add(ch);
    }
    for (const [part,record] of Object.entries(radicals || {})) {
      for (const ch of array(record?.kanji)) link(part,ch);
    }
    for (const [ch,record] of Object.entries(kanji || {})) {
      for (const p of array(record?.parts)) link(p,ch);
    }
    if (!Array.isArray(partsGraph?.relations) || !Array.isArray(partsGraph.parts)) return;
    const literal = new Map();
    for (const row of partsGraph.parts) {
      if (typeof row?.id === 'string' && radicalScalar(row.literal)) literal.set(row.id,row.literal);
    }
    for (const edge of partsGraph.relations) {
      if (edge?.kind === 'component') link(literal.get(edge.to),literal.get(edge.from));
    }
  }
  return glyph => {
    if (!radicalScalar(glyph)) return null;
    if (!table) build();
    if (!table.has(glyph)) return null;
    if (!cache.has(glyph)) {
      const raw = [...table.get(glyph)].sort(compare);
      const chars = Object.freeze(raw.filter(ch => numbered.has(ch)));
      const outside = Object.freeze(raw.filter(ch => !numbered.has(ch)));
      cache.set(glyph,Object.freeze({
        glyph,chars,total:chars.length,outside,
        graphIncluded:Array.isArray(partsGraph?.parts) && Array.isArray(partsGraph?.relations),
      }));
    }
    return cache.get(glyph);
  };
}

/**
 * Pass loaded immutable sidecars from D. Recreate on replacement, never per tile.
 * Keep the host's existing validateKanjiFacts gate. This cross-check is a join,
 * not a substitute for source validation. .complete guards every "all" door.
 */
export function createRadicalIndex({
  kanji = null, radInfo = null, kanjiIndexes = null, referenceExtra = null,
  radicals = null, partsGraph = null,
} = {}) {
  const meta = new Map(), reverse = new Map(), members = new Map();
  function addVariant(glyph,number) {
    if (!radicalScalar(glyph) || !meta.has(number)) return;
    if (!reverse.has(glyph)) reverse.set(glyph,[]);
    if (!reverse.get(glyph).includes(number)) reverse.get(glyph).push(number);
  }
  for (let n = 1; n <= 214; n++) {
    const info = radicalOwn(radInfo,n);
    if (info?.n !== n || !radicalScalar(info.c)) continue;
    const variant = radicalScalar(info.var) ? info.var : '';
    const value = Object.freeze({number:n,glyph:info.c,base:word(info.base),variant});
    meta.set(n,value);
    members.set(n,[]);
    addVariant(info.c,n);
    addVariant(variant,n);
  }
  // Exact spellings attested by the bundled KanjiVG alias table. Neither 月
  // nor 口 should be conflated with a look-alike. A bare 阝 remains ambiguous.
  for (const [ch,n,base] of [['⻏',163,'邑'],['⻖',170,'阜'],['青',174,'靑'],['戸',63,'戶'],['黄',201,'黃']]) {
    if (meta.get(n)?.glyph === base) addVariant(ch,n);
  }
  for (const list of reverse.values()) Object.freeze(list);

  const entries = kanjiIndexes?.entries;
  const numbered = new Map(), strokes = new Map();
  let invalid = 0;
  if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
    for (const ch of Object.keys(entries)) {
      const row = entries[ch];
      const n = row?.radicals?.classical;
      if (!radicalScalar(ch) || row?.character_form !== ch || !validN(n) || !meta.has(n)) {
        invalid++;
        continue;
      }
      const count = array(row.strokeCounts)[0];
      if (!Number.isInteger(count) || count <= 0) invalid++;
      strokes.set(ch, Number.isInteger(count) && count > 0 ? count : Infinity);
      numbered.set(ch,n);
      members.get(n).push(ch);
    }
  }
  const compare = (a,b) => ((strokes.get(a) ?? Infinity) - (strokes.get(b) ?? Infinity)) || byPoint(a,b);
  let matchedFacts = null;
  if (referenceExtra != null) {
    const rows = array(referenceExtra.kanjiFacts);
    let previous = -1;
    matchedFacts = rows.length === numbered.size && rows.length === EXPECTED;
    for (const row of rows) {
      if (!Array.isArray(row) || !radicalScalar(row[0]) || row[0].codePointAt(0) <= previous ||
          !validN(row[2]) || numbered.get(row[0]) !== row[2]) {
        matchedFacts = false;
        break;
      }
      previous = row[0].codePointAt(0);
    }
  }
  const complete = invalid === 0 && meta.size === 214 && numbered.size === EXPECTED &&
    kanjiIndexes?.schemaVersion === 1 && kanjiIndexes?.counts?.entries === EXPECTED &&
    [...members.values()].every(list => list.length > 0) && matchedFacts !== false;

  const groups = new Map();
  for (const [number,chars] of members) {
    Object.freeze(chars.sort(compare));
    groups.set(number,Object.freeze({...meta.get(number),chars,total:chars.length,complete}));
  }
  function forKanji(ch) {
    if (!numbered.has(ch)) return null;
    const n = numbered.get(ch), kind = meta.get(n), info = radicalOwn(radInfo,n);
    const p = placement(ch,entries[ch],kind,info);
    return Object.freeze({
      ...kind, char:ch,
      display:p?.display || kind.glyph,
      position:p?.position || null,
      name:p ? word(info.name) : kind.base,
    });
  }
  return Object.freeze({
    complete, forKanji,
    group:number => groups.get(number) || null,
    numbersFor:glyph => reverse.get(glyph) || RADICAL_EMPTY,
    shape:shapeLookup({kanji,radicals,partsGraph},numbered,compare),
    coverage:Object.freeze({numbered:numbered.size,invalid,matchedFacts}),
  });
}
