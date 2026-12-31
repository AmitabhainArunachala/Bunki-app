/**
 * Words the articles print and the dictionary has no entry for (must M12: any tapped word opens a full entry).
 *
 * The dictionary is JMdict, as data/share_alike/dict-v2 carries it. It lacks many names, old forms and new terms. Their
 * short entries stand here, in Bunki's own words, and are none of JMdict's text: written by one AI model and checked by
 * models of two other families against the sentence each word stands in. The entry says so once, where it names its
 * source (entryCredit).
 *
 * At start the dictionary worker takes them in behind JMdict's rows, in the same shape, so that lookup, search, the full
 * entry and Save treat them as any other entry. Their numbers have eight digits, JMdict's have seven. A number is kept
 * for good, because a saved card points at it: a new word goes to the end, and a word taken out leaves its number unused.
 */

// number, word, reading ('' for a word in kana), parts of speech, tags (JMdict's codes), meanings ("; " between glosses,
// " // " between senses), note, related word, and the pieces the articles cut the word in: "|" between pieces, "*" before
// the pieces that open the word (all of them where none is marked), "=" before the reading a piece must have (行っ is also
// 行く), "@" before the one article the pieces count in
const ARTICLE_WORDS = [
  ['90000001', 'エゾマツ', '', 'n', '', 'Yezo spruce (a conifer of Hokkaido)', 'Also written 蝦夷松.', '', ['エゾ|マツ']],
  ['90000002', 'フレーデフォート・ドーム', '', 'n', 'place', 'Vredefort Dome (the remains of a huge meteorite crater in South Africa)', '', '', ['フレー|デ|フォート|・|ドーム']],
  ['90000003', 'ガイランゲル', '', 'n', 'place', 'Geiranger (a village and fjord in western Norway)', '', '', ['ガイ|ランゲル']],
  ['90000004', 'セント・キルダ', '', 'n', 'place', 'St Kilda (a group of remote Scottish islands)', '', '', ['セント|・|キル|ダ']],
  ['90000005', 'トンブクトゥ', '', 'n', 'place', 'Timbuktu (a historic city in Mali)', '', ''],
  ['90000006', 'ブトリント', '', 'n', 'place', 'Butrint (an ancient city, now ruins, in Albania)', '', '', ['ブト|リント']],
  ['90000007', '大リーグシアトルマリナーズ', 'だいリーグシアトルマリナーズ', 'n', 'organization', 'the Seattle Mariners of Major League Baseball', '', '', ['大|リーグシアトルマリナーズ']],
  ['90000008', 'ミネソタツインズ', '', 'n', 'organization', 'Minnesota Twins (baseball team)', '', '', ['ミネソタ|ツインズ']],
  ['90000009', 'ツインズ', '', 'n', 'organization', 'the Twins (the Minnesota Twins, a baseball team)', '', ''],
  ['90000010', 'ごん狐', 'ごんぎつね', 'n', 'work', 'Gon, the Little Fox (a children\'s story by Niimi Nankichi, and the fox in it)', '', '', ['ごん|狐']],
  ['90000011', 'ごん', '', 'n', 'fict', 'Gon (the little fox in the story ごん狐)', '', 'ごん狐', ['ごん@aozora:000628']],
  ['90000012', '決スベシ', 'けっスベシ', 'exp', '', 'shall be decided', '決ス is the old verb 決す, “to decide”; ベシ says that something must be done.', '決する', ['決|スベシ']],
  ['90000013', '行フベシ', 'おこなうべし', 'exp', '', 'shall be carried out', '行フ is the old spelling of 行う; ベシ says that something must be done.', '行う', ['行|フベシ']],
  ['90000014', '基クベシ', 'もとづクベシ', 'exp', '', 'shall be based (on)', '基ク is 基づく, “to be based on”; ベシ says that something must be done.', '基づく', ['基|クベシ']],
  ['90000015', '倦マザラシメン', 'うマザラシメン', 'exp', '', 'so that (people) do not grow weary', '倦ム “to grow weary”, ザラ “not”, シメ “cause to”, ン “intend to”.', '', ['倦|マザラシメン']],
  ['90000016', '多かめれ', 'おおかめれ', 'exp', 'arch', 'seem to be many', 'Classical Japanese: 多かるめり, “there seem to be many”, in the form that follows こそ.', '多い', ['多|かめ|れ']],
  ['90000017', '位はいとも', 'くらいはいとも', 'exp', 'arch', 'the rank is truly …', 'Three words: 位 “rank”, は and いとも “truly”. In the text: 御門の御位はいともかしこし, “the Emperor\'s rank is truly awe-inspiring”.', '位', ['位はい|と|も']],
  ['90000018', '宇摩志阿斯訶備比古遅神', 'うましあしかびひこじのかみ', 'n', 'dei', 'Umashiashikabihikoji no Kami (a deity who came into being from something like a reed shoot)', 'The name holds 阿斯訶備, “reed shoot”.', '', ['宇摩|志|阿|斯|訶備|比|古|遅|神']],
  ['90000019', '天之常立神', 'あめのとこたちのかみ', 'n', 'dei', 'Amenotokotachi no Kami (a deity of the Kojiki, one of the first five)', '', '', ['天|之|常|立神']],
  ['90000020', '伊耶那岐神', 'いざなぎのかみ', 'n', 'dei', 'Izanagi no Kami (the god who, with Izanami, gave birth to the islands of Japan)', '', '', ['伊|耶|那岐|神']],
  ['90000021', '伊耶那美神', 'いざなみのかみ', 'n', 'dei', 'Izanami no Kami (the goddess who, with Izanagi, gave birth to the islands of Japan)', '', '', ['伊|耶那|美神']],
  ['90000022', '大国主神', 'おおくにぬしのかみ', 'n', 'dei', 'Okuninushi no Kami (the god who built up the land and then ceded it, worshipped at Izumo Taisha)', '', '', ['大国|主神']],
  ['90000023', '少名毘古那神', 'すくなびこなのかみ', 'n', 'dei', 'Sukunabikona no Kami (a tiny god who helped Okuninushi build up the land)', '', '', ['少|名|毘古|那|神']],
  ['90000024', '葦原中国', 'あしはらのなかつくに', 'n', 'place', 'Ashihara no Nakatsukuni (the world of people in the myths, Japan)', 'Literally “the central land of reed plains”.', '', ['葦原|中国']],
  ['90000025', 'いちちゅう', '', 'n', '', '“ichichū”, a wrong reading of 一柱 (ひとはしら)', 'The article says not to read the counter for gods this way.', '柱', ['いち|ちゅう']],
  ['90000026', '気が置けない', 'きがおけない', 'exp', '', 'easy to be with; needing no formality', 'Often misunderstood as “not to be trusted”.', '', ['気|が|置け|ない']],
  ['90000027', '鹿島アントラーズ', 'かしまアントラーズ', 'n', 'organization', 'Kashima Antlers (football club in Ibaraki)', '', '', ['鹿島|アントラーズ']],
  ['90000028', '小久保玲央ブライアン', 'こくぼれおブライアン', 'n', 'person', 'Leo Brian Kokubo (football goalkeeper)', '', '', ['小久保|玲|央|ブライアン']],
  ['90000029', 'シント＝トロイデン', '', 'n', 'organization', 'Sint-Truiden (a town in Belgium, and its football club)', '', '', ['シント|＝|トロイデン']],
  ['90000030', 'ジュピラー・プロリーグ', '', 'n', 'organization', 'Jupiler Pro League (the top football league of Belgium)', '', ''],
  ['90000031', '菅原由勢', 'すがわらゆきなり', 'n', 'person', 'Yukinari Sugawara (footballer)', '', '', ['菅|原由|勢']],
  ['90000032', 'エールディビジ', '', 'n', 'organization', 'Eredivisie (the top football league of the Netherlands)', '', ''],
  ['90000033', 'アビスパ福岡', 'アビスパふくおか', 'n', 'organization', 'Avispa Fukuoka (football club in Fukuoka)', '', '', ['アビスパ|福岡']],
  ['90000034', 'スーペルリーガ', '', 'n', 'organization', 'Superliga (the top football league of Denmark)', '', '', ['スーペル|リーガ']],
  ['90000035', '藤田譲瑠チマ', 'ふじたじょえるチマ', 'n', 'person', 'Joel Chima Fujita (footballer)', '', '', ['藤田|譲|瑠|チマ']],
  ['90000036', 'スコティッシュ・プレミアシップ', '', 'n', 'organization', 'Scottish Premiership (the top football league of Scotland)', '', ''],
  ['90000037', 'ファジアーノ岡山', 'ファジアーノおかやま', 'n', 'organization', 'Fagiano Okayama (football club in Okayama)', '', '', ['ファジアーノ|岡山']],
  ['90000038', '上田綺世', 'うえだあやせ', 'n', 'person', 'Ayase Ueda (footballer)', '', '', ['上田|綺|世']],
  ['90000039', 'NECナイメヘン', 'えぬいーしーナイメヘン', 'n', 'organization', 'NEC Nijmegen (football club in the Netherlands)', 'NEC here is the club\'s name, not the electronics company.', '', ['NEC|ナイメヘン']],
  ['90000040', 'レアル・ソシエダ', '', 'n', 'organization', 'Real Sociedad (football club in San Sebastián, Spain)', '', '', ['レアル|・|ソシエダ']],
  ['90000041', '愛♡スクリ〜ム！', 'あいスクリーム', 'n', 'work', '“Ai♡Scream!” (a Love Live! song, the title sounds like アイスクリーム, “ice cream”)', '', '', ['愛|♡|スクリ|〜|ム|！']],
  ['90000042', '愛♡スクリ～ム！', 'あいスクリーム', 'n', 'work', '“Ai♡Scream!” (a Love Live! song, the title sounds like アイスクリーム, “ice cream”)', '', '', ['愛|♡|スクリ|～|ム|！']],
  ['90000043', '降幡愛', 'ふりはたあい', 'n', 'person', 'Ai Furihata (voice actor and singer)', '', '', ['降|幡|愛']],
  ['90000044', '降幡', 'ふりはた', 'n', 'surname', 'Furihata (family name)', '', '', ['降|幡']],
  ['90000045', 'イキヅライブ', '', 'n', 'work', 'Ikizulive! (a Love Live! project)', 'A play on 生きづらい, “finding life hard”, and ライブ, “live show”.', ''],
  ['90000046', 'セラス柳田リリエンフェルト', 'セラスやなぎだリリエンフェルト', 'n', 'fict', 'Ceras Yanagida Lilienfeld (a Love Live! character)', '', '', ['セラス|柳田|リリエンフェルト']],
  ['90000047', '遠藤璃菜', 'えんどうりな', 'n', 'person', 'Rina Endo (voice actor)', '', '', ['遠藤|璃菜']],
  ['90000048', 'クリスティアーノ・ロナウド', '', 'n', 'person', 'Cristiano Ronaldo (footballer from Portugal)', '', '', ['クリスティア|ーノ|・|ロナウド']],
  ['90000049', '各党', 'かくとう', 'n', '', 'each party; every political party', '', ''],
  ['90000050', 'ロナルド・アクーニャ・ジュニア', '', 'n', 'person', 'Ronald Acuña Jr. (baseball player from Venezuela)', '', '', ['ロナルド|・|アクーニャ・ジュニア']],
  ['90000051', 'ナッジ', '', 'n', '', 'nudge (a gentle push that helps people choose well without forcing them)', 'From English “nudge”, a term of behavioural economics.', ''],
  ['90000052', '守り育てる', 'まもりそだてる', 'v1 vt', '', 'to protect and foster; to look after and help grow', '', ''],
  ['90000053', '宮都', 'きゅうと', 'n', '', 'ancient capital (with the palace at its centre)', '', ''],
  ['90000054', '国際エメックスセンター', 'こくさいエメックスセンター', 'n', 'organization', 'International EMECS Center (a foundation for the care of enclosed coastal seas)', '', '', ['国際|エメックスセンター']],
  ['90000055', '本覚書', 'ほんおぼえがき', 'n', '', 'this memorandum', '本 here means “this”; 覚書 is a memorandum.', '覚書', ['本覚|書']],
  ['90000056', 'ミズウェルビーホール', '', 'n', 'place', 'Mizu Welbee Hall (the hall also called 佐賀市文化会館, in Saga City)', '', ''],
  ['90000057', '呼子', 'よぶこ', 'n', 'place', 'Yobuko (a harbour town in Karatsu, Saga, known for its squid)', '', ''],
  ['90000058', 'パナソニックホールディングス', '', 'n', 'company', 'Panasonic Holdings', '', '', ['パナソニック|ホールディングス']],
  ['90000059', '市谷本村町', 'いちがやほんむらちょう', 'n', 'place', 'Ichigaya Honmuracho (a part of Shinjuku, Tokyo)', '', '', ['市谷|本村|町']],
  ['90000060', 'コガネヒアリ', '', 'n', '', 'Solenopsis aurea (a fire ant of the south-western United States and northern Mexico)', 'コガネ is 黄金, “gold”.', 'ヒアリ', ['コガネ|ヒアリ']],
  ['90000061', 'ヒアリ', '', 'n', '', 'fire ant', 'Written 火蟻 in kanji, “fire ant”.', ''],
  ['90000062', '本種', 'ほんしゅ', 'n', '', 'this species; the species in question', '本 here means “this”.', ''],
  ['90000063', 'ベイト剤', 'ベイトざい', 'n', '', 'bait (poison that insects eat or carry home)', 'ベイト is English “bait”.', '', ['ベイト|剤']],
  ['90000064', '各賞', 'かくしょう', 'n', '', 'each prize; the various awards', '', ''],
  ['90000065', 'ナビイ', '', 'n', 'serv', 'Navii (Japan\'s public website for finding hospitals, clinics and pharmacies)', '', ''],
  ['90000066', '積み上がる', 'つみあがる', 'v5r vi', '', 'to pile up; to accumulate; to mount up', '', '積む'],
  ['90000067', 'オロルク', '', 'n', 'place', 'Oroluk (an atoll in Pohnpei, Micronesia)', '', ''],
  ['90000068', 'ドゥージェン', '', 'n', '', 'Dujuan (a name given to typhoons)', 'From the Chinese word for “azalea”.', ''],
  ['90000069', '自維連立政権', 'じいれんりつせいけん', 'n', '', 'coalition government of the LDP and Ishin', '自 is 自由民主党, the Liberal Democratic Party; 維 is 日本維新の会.', '連立', ['自|維連|立|政権']],
  ['90000070', '薬機法', 'やっきほう', 'n', 'abbr', 'the Pharmaceuticals and Medical Devices Act', 'Short for 医薬品、医療機器等の品質、有効性及び安全性の確保等に関する法律.', '', ['薬|機法']],
  ['90000071', 'メディナビ', '', 'n', 'serv', 'Medi-navi (e-mail service with drug safety news from the PMDA)', '', ''],
  ['90000072', 'パロマ瑞穂スタジアム', 'パロマみずほスタジアム', 'n', 'place', 'Paloma Mizuho Stadium (in Nagoya)', '', '', ['パロマ|瑞穂|スタジアム']],
  ['90000073', '福岡ソフトバンクホークス', 'ふくおかソフトバンクホークス', 'n', 'organization', 'Fukuoka SoftBank Hawks (baseball team)', '', '', ['福岡|ソフト|バンク|ホークス']],
  ['90000074', 'クリステション', '', 'n', 'person', 'Kristersson (Ulf Kristersson, Swedish politician)', '', '', ['クリステ|ション']],
  ['90000075', 'ジャラマナ', '', 'n', 'place', 'Jaramana (a town just outside Damascus, Syria)', '', '', ['ジャラ|マナ']],
  ['90000076', 'ムハンナド・ディーブ', '', 'n', 'person', 'Muhannad Deeb (the artist in this article)', '', ''],
  ['90000077', 'ディーブ', '', 'n', 'person', 'Deeb (family name, in this article, the artist Muhannad Deeb)', '', ''],
  ['90000078', 'スレイマン・ダクドック', '', 'n', 'person', 'Suleiman Dakdouk (a Syrian refugee in Greece, one of the founders of the fields in this article)', '', ''],
  ['90000079', 'スレイマン・ダグドッグ', '', 'n', 'person', 'Suleiman Dakdouk (the same person as スレイマン・ダクドック, spelled another way)', '', '', ['スレイマン|・|ダグドッグ']],
  ['90000080', '連絡がつき会う', 'れんらくがつきあう', 'exp', '', 'to get in touch and meet', 'Two steps in one: 連絡がつき, “having got in touch”, and 会う, “to meet”. This is not 付き合う.', '連絡', ['連絡|が|*つき会う']],
  ['90000081', '畑づくり', 'はたけづくり', 'n', '', 'making a field; growing crops', '', ''],
  ['90000082', '習近平', 'しゅうきんぺい', 'n', 'person', 'Xi Jinping (leader of China)', '', '', ['習近|平']],
  ['90000083', 'エヴァーブルー', '', 'n', 'company', 'Ever Blue (a company in Hamamatsu, Shizuoka)', '', '', ['エヴァー|ブルー']],
  ['90000084', 'モーハナラージャー', '', 'n', 'person', 'Mohanarajah (part of the name of a company\'s head in this article)', '', ''],
  ['90000085', 'アルドチェルワン', '', 'n', 'person', 'Arudchelvan (part of the name of a company\'s finance chief in this article)', '', ''],
  ['90000086', 'バイドゥーリヤ', '', 'n', '', 'vaidūrya (the Sanskrit word behind 瑠璃: a precious blue stone)', '', '瑠璃'],
  ['90000087', '正倉院展', 'しょうそういんてん', 'n', 'ev', 'Shōsōin exhibition (the yearly show of Shōsōin treasures at the Nara National Museum)', '', ''],
  ['90000088', '白瑠璃瓶', 'はくるりのへい', 'n', 'obj', 'clear glass ewer (a treasure of the Shōsōin)', '白瑠璃 is clear glass; 瓶 is a jug or bottle.', ''],
  ['90000089', '勅封', 'ちょくふう', 'n', '', 'sealing by order of the Emperor', 'A door with this seal opens only with the Emperor\'s leave.', ''],
  ['90000090', '漆胡瓶', 'しっこへい', 'n', 'obj', 'lacquered ewer in Persian style (a treasure of the Shōsōin)', '', '胡瓶'],
  ['90000091', '胡瓶', 'こへい', 'n', '', 'ewer in Persian style; jug with a handle and a spout', '胡 stood for the peoples north and west of ancient China.', ''],
  ['90000092', '酔胡王', 'すいこおう', 'n', 'char', 'the Drunken King of the Hu (a mask and part in 伎楽, an old masked play)', '', '伎楽'],
  ['90000093', '梵網経', 'ぼんもうきょう', 'n', 'work', 'Brahma Net Sutra (a Buddhist text on the rules of conduct)', '', '', ['梵網|経']],
  ['90000094', 'ファジン', '', 'n', 'person', 'Faggin (Federico Faggin, chip designer born in Italy)', '', ''],
  ['90000095', 'カロリンスカ', '', 'n', 'organization', 'Karolinska (the Karolinska Institute, a medical university in Sweden)', '', '', ['カロリン|スカ']],
  ['90000096', 'クラミドモナス', '', 'n', '', 'Chlamydomonas (a single-celled green alga that swims with two whips)', '', ''],
  ['90000097', 'バグワン・マハビールスワミ・ジェイン', '', 'n', 'place', 'Bhagwan Mahavirswami Jain (Temple), a Jain temple in Kobe', '', ''],
  ['90000098', 'マハービーラ', '', 'n', 'person', 'Mahavira (the teacher who spread Jainism in ancient India)', 'The name means “great hero”.', ''],
  ['90000099', 'バルダマーナ', '', 'n', 'person', 'Vardhamana (the birth name of Mahavira)', '', 'マハービーラ'],
  ['90000100', 'ジナ', '', 'n', '', 'jina; one who has conquered the passions', 'The word Jain comes from it.', ''],
  ['90000101', '斎会', 'さいえ', 'n', 'Buddh', 'Buddhist service at which monks are given a meal', '', ''],
  ['90000102', '縷', 'る', 'n', '', 'thread; fine cord', '', ''],
  ['90000103', '五台山', 'ごだいさん', 'n', 'place', 'Mount Wutai (a sacred Buddhist mountain in Shanxi, China)', '', '', ['五|台|山']],
  ['90000104', '遣唐大使', 'けんとうたいし', 'n', 'hist', 'head of a Japanese mission to Tang China', '', '遣唐使', ['遣唐|大使']],
  ['90000105', '仏哲', 'ぶってつ', 'n', 'person', 'Buttetsu (a monk from Champa, now in Vietnam, who came to Japan in 736)', '', ''],
  ['90000106', '霊山寺', 'りょうせんじ', 'n', 'place', 'Ryōsenji (a temple in Nara)', '', '', ['霊山|寺']],
  ['90000107', '一切蔵経', 'いっさいぞうきょう', 'n', 'Buddh', 'the whole Buddhist canon', '', '', ['一切|蔵経']],
  ['90000108', '入蔵', 'にゅうぞう', 'n vs vi', '', 'entering Tibet', '蔵 stands for 西蔵, “Tibet”.', ''],
  ['90000109', '本所', 'ほんじょ', 'n', 'place', 'Honjo (a part of Sumida, Tokyo)', '', ''],
  ['90000110', '宗内', 'しゅうない', 'n', '', 'within the sect', '', ''],
  ['90000111', '本師', 'ほんし', 'n', 'Buddh', 'one\'s own teacher; the original teacher (the Buddha)', '', ''],
  ['90000112', '戒法', 'かいほう', 'n', 'Buddh', 'the Buddhist precepts; rules laid down by the Buddha', '', ''],
  ['90000113', '凍餓', 'とうが', 'n', '', 'cold and hunger; freezing and starving', '', ''],
  ['90000114', 'カーピキ', '', 'n', 'person', 'Karpicke (Jeffrey Karpicke, psychologist who studies memory)', '', ''],
  ['90000115', 'ネオコグニトロン', '', 'n', '', 'neocognitron (a neural network of 1980 that recognises shapes, by Fukushima Kunihiko)', '', ''],
  ['90000116', 'コグニトロン', '', 'n', '', 'cognitron (a neural network of 1975 by Fukushima Kunihiko)', '', 'ネオコグニトロン'],
  ['90000117', 'ヒューベル', '', 'n', 'person', 'Hubel (David Hubel, who studied how the brain sees)', '', '', ['ヒュー|ベル']],
  ['90000118', 'ウィーセル', '', 'n', 'person', 'Wiesel (Torsten Wiesel, who studied how the brain sees)', '', '', ['ウィー|セル']],
  ['90000119', 'バウワー賞', 'バウワーしょう', 'n', '', 'Bower Award (a science prize of the Franklin Institute, USA)', '', '', ['バウワー|賞']],
  ['90000120', 'サラスバティー', '', 'n', 'dei', 'Sarasvati (Hindu goddess of rivers, speech and music)', '', ''],
  ['90000121', 'パリ・サクレー大学', 'パリ・サクレーだいがく', 'n', 'organization', 'Paris-Saclay University', '', '', ['パリ|・|サクレー|大学']],
  ['90000122', 'カガン', '', 'n', 'person', 'Kagan (Henri Kagan, French chemist)', '', ''],
  ['90000123', '重ね合わせられない', 'かさねあわせられない', 'exp', '', 'cannot be laid exactly one on the other', 'From 重ね合わせる, “to lay one thing on another”.', '重ねる', ['重ね合わせ|られ|ない']],
  ['90000124', 'ホモキラリティー', '', 'n', 'chem', 'homochirality (when all molecules of a kind have the same handedness)', '', ''],
  ['90000125', '初めごろ', 'はじめごろ', 'n adv', '', 'around the beginning; early (in a period)', '', '初め'],
  ['90000126', 'キコカケク', '', 'n', '', '“ki, ko, ka, ke, ku”, the order of the か line in the oldest sound chart', 'Today the order is カキクケコ.', ''],
  ['90000127', 'ダレンバック', '', 'n', 'person', 'Dallenbach (Karl Dallenbach, American psychologist)', '', '', ['ダレン|バック']],
  ['90000128', 'ミサキ', '', 'n', 'given', 'Misaki (a given name)', '', '', ['ミサ|キ']],
  ['90000129', 'リージェンシー', '', 'n', 'company', 'Regency (the American brand of the first transistor radio sold)', '', ''],
  ['90000130', '正法眼蔵', 'しょうぼうげんぞう', 'n', 'work', 'Shōbōgenzō (“Treasury of the True Dharma Eye”, the main work of the Zen monk Dōgen)', '', '', ['正法|眼蔵']],
  ['90000131', '不空', 'ふくう', 'n', 'person', 'Amoghavajra (a monk of Tang China who translated many esoteric Buddhist texts)', '', ''],
  ['90000132', '宝山寺', 'ほうざんじ', 'n', 'place', 'Hōzanji (a temple in Ikoma, Nara)', '', '', ['宝山|寺']],
  ['90000133', '禅風', 'ぜんぷう', 'n', '', 'the ways and style of Zen', '', ''],
  ['90000134', '水鉢', 'みずばち', 'n', '', 'water basin; bowl for water', '', ''],
  ['90000135', '手杓', 'てしゃく', 'n', '', 'small ladle; dipper', '', ''],
  ['90000136', '涕涙', 'ているい', 'n', '', 'tears', '', '涙'],
  ['90000137', '無功用', 'むくゆう', 'n', 'Buddh', 'acting without effort or thought of gain', '', ''],
  ['90000138', '上来', 'じょうらい', 'adv n', '', 'so far; up to this point', '', ''],
  ['90000139', '両個', 'りょうこ', 'n', '', 'the two; both', '', ''],
  ['90000140', '欣幸', 'きんこう', 'n', '', 'joy at one\'s good fortune; gladness', '', ''],
  ['90000141', 'ソニトプル', '', 'n', 'place', 'Sonitpur (a district of Assam, India)', '', ''],
  ['90000142', 'プリヤンカ', '', 'n', 'given', 'Priyanka (a woman\'s given name)', '', ''],
  ['90000143', 'プリヤンカ・バラリ', '', 'n', 'person', 'Priyanka Bharali (a forest guard in this article)', '', ''],
  ['90000144', 'カジランガ', '', 'n', 'place', 'Kaziranga (a national park in Assam, India, known for its one-horned rhinos)', '', ''],
  ['90000145', 'ジブサガル', '', 'n', 'place', 'Sivsagar (a district of Assam, India, also spelled Sibsagar)', '', ''],
  ['90000146', 'ラキンプル', '', 'n', 'place', 'Lakhimpur (a district of Assam, India)', '', ''],
  ['90000147', 'ミタリ・ボルア', '', 'n', 'person', 'Mitali Boruah (a forest guard in this article)', '', ''],
  ['90000148', 'ブラマプトラ', '', 'n', 'place', 'Brahmaputra (a great river of Tibet, India and Bangladesh)', '', ''],
  ['90000149', 'ブルハパハール', '', 'n', 'place', 'Burhapahar (a part of Kaziranga National Park)', '', ''],
  ['90000150', 'バゴリ', '', 'n', 'place', 'Bagori (a part of Kaziranga National Park)', '', ''],
  ['90000151', 'コホラ', '', 'n', 'place', 'Kohora (a part of Kaziranga National Park)', '', ''],
  ['90000152', 'ビスワナート', '', 'n', 'place', 'Biswanath (a part of Kaziranga National Park)', '', ''],
  ['90000153', 'ヴァン・ドゥルガス', '', 'n', 'group', 'Van Durgas (the women forest guards of Kaziranga)', '“Durgas of the forest”, after the goddess Durga.', '', ['ヴァン|・|ドゥルガス']],
  ['90000154', 'ディパンジャリ', '', 'n', 'given', 'Dipanjali (a woman\'s given name)', '', ''],
  ['90000155', 'ビデュト・ボラ', '', 'n', 'person', 'Bidyut Borah (a park officer in this article)', '', ''],
  ['90000156', 'ラシュミ・ボラ', '', 'n', 'person', 'Rashmi Borah (a forest guard in this article)', '', ''],
  ['90000157', 'スワナプール', '', 'n', 'place', 'Swarnapur (a tea estate in Jorhat, Assam, India)', '', ''],
  ['90000158', 'ディパンジャリ・ボライク', '', 'n', 'person', 'Dipanjali Boraik (a forest guard in this article)', '', ''],
  ['90000159', '声字実相義', 'しょうじじっそうぎ', 'n', 'work', 'Shōji Jissō Gi (“The Meaning of Sound, Letter and Reality”, a work by Kūkai)', '', '', ['声字|実相|義']],
  ['90000160', 'ゲリュオン', '', 'n', 'myth', 'Geryon (a monster of Greek myth, killed by Heracles)', '', ''],
  ['90000161', '描き直す', 'えがきなおす,かきなおす', 'v5s vt', '', 'to draw again; to portray anew', '', ''],
  ['90000162', 'ステシコロス', '', 'n', 'person', 'Stesichorus (Greek poet of the 6th century BC)', '', ''],
  ['90000163', '帰家', 'きか', 'n vs vi', '', 'returning home', '', ''],
  ['90000164', 'ボツリボツリ', '', 'adv adv-to', 'on-mim', 'bit by bit, with pauses (of speech, rain)', '', ''],
  ['90000165', '下性', 'げしょう', 'n', '', 'toilet habits', 'Of a cat that soils the house one says 下性が悪い.', ''],
  ['90000166', 'ラマ・シャブズン', '', 'n', 'person', 'Lama Shabdung (the monk in Darjeeling who taught Kawaguchi Ekai Tibetan)', '', '', ['ラマ|・|シャブズン']],
  ['90000167', 'ツーミ・ウォンデン', '', 'n', 'person', 'Tumi Onden (teacher of Tibetan at the government school in Darjeeling)', '', ''],
  ['90000168', '聘する', 'へいする', 'vs-s vt', '', 'to engage (a teacher or expert); to invite to a post', '', '招く'],
  ['90000169', '聞き棄て', 'ききすて', 'n', '', 'letting a remark pass; ignoring what one has heard', 'Now written 聞き捨て.', ''],
  ['90000170', 'ナバネセム', '', 'n', 'person', 'Navanethem (given name of Navi Pillay, judge from South Africa)', '', ''],
  ['90000171', 'アカイェス', '', 'n', 'person', 'Akayesu (Jean-Paul Akayesu, a Rwandan mayor found guilty of genocide in 1998)', '', ''],
  ['90000172', '円覚寺', 'えんがくじ', 'n', 'place', 'Engakuji (a Zen temple in Kamakura)', '', '', ['円覚|寺']],
  ['90000173', 'トヴェルスキー', '', 'n', 'person', 'Tversky (Amos Tversky, psychologist who worked with Daniel Kahneman)', '', ''],
  ['90000174', '堕つる', 'おつる', 'v2t-k vi', 'arch', 'to fall (into hell, into ruin)', 'The old form of 堕ちる.', '落ちる'],
  ['90000175', '倦いて', 'あいて', 'exp', '', 'growing weary of; tired of', 'From the old verb 倦く, the same as 飽く.', '飽きる', ['倦|い|て']],
  ['90000176', '萍', 'うきぐさ,うきくさ', 'n', '', 'floating duckweed (a picture of a life without roots)', 'Also written 浮き草.', ''],
  ['90000177', '切り拓く', 'きりひらく', 'v5k vt', '', 'to open up (a path, one\'s own future); to clear (land)', 'Also written 切り開く.', '開く', ['切り|拓']],
  ['90000179', 'ナールオイ・フィヨルド', '', 'n', 'place', 'Naeroyfjord (a fjord in Norway)', '', ''],
  ['90000180', 'ドンパヤーイェン', '', 'n', 'place', 'Dong Phayayen (forest mountains in Thailand)', '', ''],
  ['90000181', 'カオヤイ', '', 'n', 'place', 'Khao Yai (a national park in Thailand)', '', ''],
  ['90000182', 'コイバ', '', 'n', 'place', 'Coiba (an island national park in Panama)', '', ''],
  ['90000183', 'フラワーズ', '', 'n', '', 'flowers (in Valley of Flowers, India)', 'From English “flowers”.', '花'],
  ['90000184', '鐵道', 'てつどう', 'n', '', 'railway (old characters)', 'The old characters for 鉄道.', '鉄道'],
  ['90000185', '申し合わせる', 'もうしあわせる', 'v1 vt', '', 'to agree (beforehand), to arrange', '', ''],
  ['90000186', '昼ごろ', 'ひるごろ', 'n adv', '', 'around noon', 'Also written 昼頃.', '昼'],
  ['90000187', 'いい残す', 'いいのこす', 'v5s vt', '', 'to leave word; to leave unsaid', 'Also written 言い残す.', '言い残す'],
  ['90000188', 'からっ', '', 'adv', '', 'bright and clear (of the sky)', 'Usually with と: からっと.', 'からっと'],
  ['90000189', '歩きよる', 'あるきよる', 'v5r vi', '', 'to walk up to', 'Also written 歩き寄る.', '寄る'],
  ['90000190', 'はりきり', '', 'n', '', 'a kind of net for catching river fish', '', ''],
  ['90000191', '横っちょう', 'よこっちょう', 'n', '', 'side, sideways', 'A longer way to say 横っちょ.', '横'],
  ['90000192', '一ばん', 'いちばん', 'n adv', '', 'number one; most', 'Also written 一番.', '一番'],
  ['90000193', 'ぴょい', '', 'adv', 'on-mim', 'with a quick hop', 'Usually with と: ぴょいと.', 'ぴょいと'],
  ['90000194', 'とぼん', '', 'adv', 'on-mim', 'with a plop (into water)', '', ''],
  ['90000195', 'すべりぬける', '', 'v1 vi', '', 'to slip through, to slip away', '滑る “to slip” + 抜ける “to get through”.', '抜ける'],
  ['90000196', 'つかめる', '', 'v1', '', 'to be able to grasp', 'The form of つかむ that says one can.', '掴む'],
  ['90000197', 'キュッ', '', 'adv', 'on-mim', 'with a squeak', 'Usually with と: キュッと.', 'キュッと'],
  ['90000198', 'はんの木', 'はんのき', 'n', '', 'alder tree', 'Also written 榛の木.', ''],
  ['90000199', 'こわれかける', '', 'v1 vi', '', 'to be half broken, to be falling apart', '壊れる “to break” + かける “to be about to”.', '壊れる'],
  ['90000200', 'もち出す', 'もちだす', 'v5s vt', '', 'to take out, to carry out', 'Also written 持ち出す.', '持ち出す'],
  ['90000201', 'かけだす', '', 'v5s vi', '', 'to start running, to dash off', 'Also written 駆け出す.', '駆ける'],
  ['90000202', '午飯', 'ひるめし', 'n', '', 'lunch (casual, old spelling)', 'Today written 昼飯.', '昼飯'],
  ['90000203', '茶椀', 'ちゃわん', 'n', '', 'rice bowl; tea cup', 'Today written 茶碗.', '茶碗'],
  ['90000204', 'いわし屋', 'いわしや', 'n', '', 'sardine seller', '鰯 “sardine” + 屋 “seller”.', '鰯'],
  ['90000205', 'ひょい', '', 'adv', 'on-mim', 'lightly and quickly, nimbly; suddenly', 'Usually with と: ひょいと.', 'ひょいと'],
  ['90000206', 'びくっ', '', 'adv', 'on-mim', 'with a start, flinching', 'Usually with と: びくっと.', 'びくっと'],
  ['90000207', '松たけ', 'まつたけ', 'n', '', 'matsutake mushroom', 'Also written 松茸.', '松茸'],
  ['90000208', 'とり落す', 'とりおとす', 'v5s vt', '', 'to drop, to let fall', 'Also written 取り落とす.', '落とす'],
  ['90000209', '筒口', 'つつぐち', 'n', '', 'mouth of a tube, muzzle', '', '筒'],
  ['90000210', 'かぷかぷ', '', 'adv', 'on-mim', 'bubblingly (a made-up word for a laugh)', '', ''],
  ['90000211', 'ぽっぽっ', '', 'adv', 'on-mim', 'puff, puff; pop, pop', '', 'ぽっと'],
  ['90000212', 'ぽっ', '', 'adv', 'on-mim', 'with a little puff', 'Usually with と: ぽっと.', 'ぽっと'],
  ['90000213', 'ツウ', '', 'adv', 'on-mim', 'in one smooth glide', '', ''],
  ['90000214', '底びかり', 'そこびかり', 'n vs vi', '', 'subdued gleam, glow from within', 'Also written 底光り.', ''],
  ['90000215', '青びかり', 'あおびかり', 'n vs vi', '', 'blue gleam', 'Also written 青光り.', ''],
  ['90000216', 'ぎらっ', '', 'adv', 'on-mim', 'with a flash, with a glint', 'Usually with と: ぎらっと.', 'ぎらっと'],
  ['90000217', '柔か', 'やわらか', 'adj-na', '', 'soft, tender', 'Today written 柔らか.', '柔らか'],
  ['90000218', '円石', 'まるいし', 'n', '', 'round stone, pebble', 'Also written 丸石.', ''],
  ['90000219', '吐ける', 'はける', 'v1', '', 'to be able to blow out; to be able to spit out', 'The form of 吐く that says one can.', '吐く'],
  ['90000220', 'トブン', '', 'adv', 'on-mim', 'with a splash, plop', '', ''],
  ['90000221', 'ぼかぼか', '', 'adv', 'on-mim', 'bobbing along (on water)', '', ''],
  ['90000222', 'もかもか', '', 'adv', 'on-mim', 'in a soft hazy cluster', '', ''],
  ['90000223', '追える', 'おえる', 'v1', '', 'to be able to follow', 'The form of 追う that says one can.', '追う'],
  ['90000224', '作れる', 'つくれる', 'v1', '', 'to be able to make', 'The form of 作る that says one can.', '作る'],
  ['90000225', '取り出せる', 'とりだせる', 'v1', '', 'to be able to take out', 'The form of 取り出す that says one can.', '取り出す'],
  ['90000226', '高し', 'たかし', 'adj-ku', 'arch', 'high (classical)', 'The classical form of 高い.', '高い'],
  ['90000227', 'いにしへ', '', 'n', 'arch', 'long ago, the old days (old spelling)', 'Today written いにしえ.', '古'],
  ['90000228', 'わづか', '', 'adj-na adv', '', 'only a few, merely (old spelling)', 'Today written わずか.', '僅か'],
  ['90000229', 'あやし', '', 'adj-shiku', 'arch', 'strange, mysterious (old word)', 'The classical form of 怪しい.', '怪しい'],
  ['90000231', 'ゆゆし', '', 'adj-shiku', 'arch', 'splendid, imposing (old word)', 'The classical form of 由々しい, with a wider meaning.', ''],
  ['90000232', '独神', 'ひとりがみ', 'n', '', 'deity who came into being alone', '', ''],
  ['90000233', 'ムスヒ', '', 'n', '', 'divine power of creation', 'Also written 産霊.', ''],
  ['90000234', '美神', 'びしん', 'n', '', 'goddess of beauty, Venus; god of beauty', '', ''],
  ['90000235', '言い切れる', 'いいきれる', 'v1', '', 'to be able to say for certain', 'The form of 言い切る that says one can.', '言い切る'],
  ['90000236', '主神', 'しゅしん', 'n', '', 'chief god', '', ''],
  ['90000237', '帝紀', 'ていき', 'n', '', 'chronicle of the emperors', '', '旧辞'],
  ['90000238', '阿礼', 'あれ', 'n', 'person', 'Hieda no Are (who knew by heart the old records that became the Kojiki)', '', ''],
  ['90000239', '國學', 'こくがく', 'n', '', 'the study of old Japan (kokugaku)', 'The old characters for 国学.', '国学'],
  ['90000240', 'ムスビ', '', 'n', '', 'divine power of creation (old reading)', 'Also written 産霊. Scholars today read it ムスヒ.', 'ムスヒ'],
  ['90000241', 'ミナ', '', 'n', 'given', 'Mina (a person\'s name)', '', ''],
  ['90000242', 'アメノミナカヌシ', '', 'n', 'dei', 'Amenominakanushi (the first god to appear)', 'Written 天之御中主 in kanji.', ''],
  ['90000243', '置ける', 'おける', 'v1', '', 'to be able to put', 'The form of 置く that says one can.', '置く'],
  ['90000244', 'エリ', '', 'n', 'given', 'Eri (a person\'s name)', '', ''],
  ['90000245', '国譲り', 'くにゆずり', 'n', 'myth', 'the ceding of the land (myth)', '', ''],
  ['90000246', '保てる', 'たもてる', 'v1', '', 'to be able to keep', 'The form of 保つ that says one can.', '保つ'],
  ['90000247', '選べる', 'えらべる', 'v1', '', 'to be able to choose', 'The form of 選ぶ that says one can.', '選ぶ'],
  ['90000248', '葦原', 'あしはら', 'n', '', 'a plain overgrown with reeds; short for 葦原中国, the world of people in the myths', '', ''],
  ['90000249', '旧辞', 'きゅうじ', 'n', '', 'old tales, a source of the Kojiki', '', '帝紀'],
  ['90000250', '切り替わり', 'きりかわり', 'n', '', 'changeover, switching over', '', '切り替える'],
  ['90000251', '編み直す', 'あみなおす', 'v5s vt', '', 'to knit again; to re-edit', '', '編む'],
  ['90000252', '映せる', 'うつせる', 'v1', '', 'to be able to show', 'The form of 映す that says one can.', '映す'],
  ['90000253', '表せる', 'あらわせる', 'v1', '', 'to be able to express', 'The form of 表す that says one can.', '表す'],
  ['90000254', '学べる', 'まなべる', 'v1', '', 'to be able to learn', 'The form of 学ぶ that says one can.', '学ぶ'],
  ['90000255', '教説', 'きょうせつ', 'n', '', 'teaching, doctrine', '', ''],
  ['90000256', '異伝', 'いでん', 'n', '', 'a different version of a tradition', '', ''],
  ['90000257', '両書', 'りょうしょ', 'n', '', 'both books', '', ''],
  ['90000258', '凛と', 'りんと', 'adv', '', 'crisp, cold and clear; dignified', '', ''],
  ['90000259', '思いがける', 'おもいがける', 'v1 vt', '', 'to expect (mostly in the negative)', '', '思いがけない'],
  ['90000260', '至', 'いたり', 'n', '', 'utmost, height (of)', 'Today written 至り.', '至り'],
  ['90000261', 'ワジ・アル＝ヒタン', '', 'n', 'place', 'Wadi al-Hitan (“Valley of the Whales”, a desert valley in Egypt full of fossil whales)', '', '', ['ワジ|・|アル|＝|ヒタン']],
  // added 31 December 2026, not yet checked by models of two other families
  ['90000262', '嗅がす', 'かがす', 'v5s vt', '', 'to let (someone) smell', 'Also 嗅がせる, the form of 嗅ぐ that says one lets or makes someone do it.', '嗅ぐ'],
];

// printed forms that belong to a word the dictionary has: the pieces (as above), the word, its reading and its number
const ARTICLE_WAYS = [
  ['行っ=おこなっ', '行う', 'おこなう', '1589060'],
  ['尋ぬれ', '尋ねる', 'たずねる', '1369940'],
  ['嗽ぐ', '濯ぐ', 'すすぐ', '1581550'],
  ['しくみ', '仕組み', 'しくみ', '1594180'],
  ['尽くせ', '尽くす', 'つくす', '1370090'],
  ['気|慨', '気概', 'きがい', '1221990'],
  ['な|*いかく', '内閣', 'ないかく', '1457910'],
  ['構|　|　|　|成', '構成', 'こうせい', '1279730'],
  ['主|　|　|　|催', '主催', 'しゅさい', '1325450'],
  ['オリックス|・|バファローズ', 'オリックス・バファローズ', 'オリックス・バファローズ', '5020315'],
  ['至|ル', '至る', 'いたる', '1311870'],
  ['につ|ッ|こん', '突っ込む', 'つっこむ', '1456940'],
  ['頬|*ぺた', '頬っぺた', 'ほっぺた', '1520630'],
  ['國學|院|大學', '國學院大學', 'こくがくいんだいがく', '5294216'],
  ['思いがけ|ない', '思いがけない', 'おもいがけない', '1610630'],
  ['に|*だけ|ない@bunki-essay-n1-ise-time', 'だけ', 'だけ', '1007340'],
  ['賜|はる', '賜る', 'たまわる', '1312860'],
];

const ARTICLE_KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・＝]+$/u;
const ARTICLE_FIELDS = new Set(['Buddh', 'chem']);
const articleGlossBare = (gloss) => gloss.toLowerCase().replace(/\([^)]*\)/gu, ' ').replace(/\s+/gu, ' ').trim().replace(/^(?:the|an?|to) /u, '');

const articleEntry = ([id, word, reading, pos, tags, meanings, note, see]) => {
  const written = ARTICLE_KANA.test(word) ? [] : [word];
  const kana = written.length ? reading.split(',') : [word];
  const senses = meanings.split(' // ').map((sense) => sense.split('; '));
  const codes = tags.split(' ').filter(Boolean);
  const field = codes.filter((code) => ARTICLE_FIELDS.has(code)), misc = codes.filter((code) => !ARTICLE_FIELDS.has(code));
  const glosses = senses.flat();
  let at = 0;
  const ranges = senses.map((sense) => [(at += sense.length) - sense.length, sense.length, misc, field, []]);
  return {
    row: [id, word, kana[0], glosses[0], written, kana, glosses, glosses.map(articleGlossBare), 0, kana.map(() => [0, 0]),
      glosses.map(() => [0, 0]), kana.map(() => 0), ranges],
    detail: [id, written.map((form) => [form, 0, []]), kana.map((form) => [form, 0, [], ['*']]), senses.map((sense, k) => [
      pos.split(' '), ['*'], ['*'], see && !k ? [[see]] : [], [], field, [], misc, note && !k ? [note] : [], [],
      sense.map((gloss) => [gloss, null, null]),
    ])],
  };
};
const articleEntries = ARTICLE_WORDS.map(articleEntry);

/** The rows for the dictionary worker, in rising order of number, all above JMdict's. */
export const articleWordRows = () => articleEntries.map((entry) => entry.row);

/** Their full entries, put where the dictionary's own details stand. */
export function addArticleWordDetails(details) {
  for (const { detail } of articleEntries) details.set(detail[0], detail);
  return details;
}

export const isArticleWord = (seq) => /^9\d{7}$/u.test(String(seq ?? ''));

const articleCuts = new Map();
function addArticleCut(text, answer) {
  const [spelled, article = ''] = text.split('@');
  const marked = spelled.split('|');
  const opens = marked.map((piece) => piece.startsWith('*'));
  const reads = marked.map((piece) => piece.split('=')[1] || '');
  const pieces = marked.map((piece) => piece.replace(/^\*|=.*$/gu, ''));
  pieces.forEach((piece, at) => {
    if (opens.includes(true) && !opens[at]) return;
    if (!articleCuts.has(piece)) articleCuts.set(piece, []);
    articleCuts.get(piece).push({ pieces, at, read: reads[at], article, answer });
  });
}
function cutArticleWords(words, ways) {
  for (const [id, word, reading, , , , , , pieces = []] of words) {
    for (const text of pieces) addArticleCut(text, { s: word, b: word, r: ARTICLE_KANA.test(word) ? word : reading.split(',')[0], seq: id });
  }
  for (const [text, word, reading, seq] of ways) addArticleCut(text, { s: word, b: word, r: reading, seq });
  for (const list of articleCuts.values()) list.sort((a, b) => b.pieces.length - a.pieces.length);
}
cutArticleWords(ARTICLE_WORDS, ARTICLE_WAYS);

/** The words and ways of a day's articles (day-articles.mjs), in the shape of the lists above. Their numbers begin at
 * 91000000, so the lists above can grow. Called before the dictionary worker starts, which wants the rows in rising order
 * and each number once: a number that would stand for two words is refused. All of it is read before any is taken. */
export function addDayWords(words = [], ways = []) {
  const here = new Map(articleEntries.map(({ row }) => [row[0], row[1]]));
  const fresh = words.filter(([id, word]) => {
    if (!here.has(id)) { here.set(id, word); return true; }
    if (here.get(id) !== word) throw new Error(`The number ${id} stands for two words`);
    return false;
  });
  if (fresh.some(([id, word, reading, , , meanings]) => !/^9[1-9]\d{6}$/u.test(id) || !word || !meanings || (!reading && !ARTICLE_KANA.test(word))) ||
      ways.some((way) => way.length !== 4 || !way.every(Boolean))) throw new Error('A word of the day is not whole');
  articleEntries.push(...fresh.map(articleEntry));
  articleEntries.sort((a, b) => a.row[0] - b.row[0]);
  cutArticleWords(fresh, ways);
}

/** The whole word a printed piece belongs to (フレー|デ|フォート|・|ドーム), the longest first, or null. `near` is the
 * reader's view of the sentence (senseNeighbours). A particle or an auxiliary keeps its own card. */
export function articleWordAt(token, near) {
  if (!near || ['助詞', '助動詞'].includes(token?.p)) return null;
  const found = articleCuts.get(token?.s)?.find(({ pieces, at, read, article }) => (!article || near.passage === article) && (!read || token.r === read) &&
    pieces.every((piece, k) => (k === at ? token.s : String(near.at(k - at)?.s || '')) === piece));
  return found ? found.answer : null;
}

/** Who wrote an entry, for the sources at its end. */
export function entryCredit(details, { el, tx }) {
  const credit = el('p', 'dictionary-credit');
  if (details.every((detail) => isArticleWord(detail[0]))) {
    credit.textContent = tx('項目：Bunki', 'Entry: Bunki');
    return credit;
  }
  credit.append(document.createTextNode('JMdict · EDRDG · '));
  const licence = el('a', null, 'CC BY-SA 4.0');
  licence.href = 'https://www.edrdg.org/edrdg/licence.html';
  licence.target = '_blank';
  licence.rel = 'noreferrer';
  credit.append(licence);
  return credit;
}
