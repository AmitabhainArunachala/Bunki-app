/* The part of a word's page that says how the word is used: a short note, the phrases it is usually met in, the words it
 * is confused with and how they differ, and the longer words built on it. The notes, phrases and differences were written
 * for Bunki by a language model and say so in the page's Sources; each belongs to one spelling AND one reading, so
 * 市場 いちば never shows 市場 しじょう's.
 *
 * Strict zero-import leaf: receives corridor helpers and dictionary.mjs's exampleFnv through configureWordGuideHost()
 * so word-guide.mjs introduces zero module-graph cycles. */

const GUIDE_DIR = 'data/proprietary_safe/word-guide';
const hira = (text) => String(text || '').replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60)).replace(/[～〜\s]/gu, '');
const shards = new Map();
let wordGuideHost = null;

// A row is keyed by literal spelling, exact reading and the previous English
// lead. Markers such as ～ must not collapse onto the separate bare word.
const QUICK_ENGLISH = new Map([
  ["様", ["さま", "Mr", ["respectful title after a name or role", "makes a fixed expression more polite"]]],
  ["けがする", ["けがする", "injury (to animate object)", ["to get hurt, be injured"]]],
  ["ごらんになる", ["ごらんになる", "-- honorific expression for みる --", ["to see or watch (honorific)", "to try doing something (after a verb in the て form)"]]],
  ["おいでになる", ["おいでになる", "(hon.) to be", ["to be somewhere, come or go (honorific)"]]],
  ["ちょうだい", ["ちょうだい", "-- colloquial form of ください; typically used by children or women --", ["please give me", "please do this for me (informal)"]]],
  ["もうすぐ", ["もうすぐ", "very soon; in a few moments; days", ["very soon, in a little while"]]],
  ["ところが", ["ところが", "even so", ["however, contrary to expectations", "and then, to my surprise"]]],
  ["いつの間にか", ["いつのまにか", "before one knows", ["before you know it", "without noticing"]]],
  ["積極的", ["せっきょくてき", "positive", ["proactive, ready to take the initiative", "active, assertive"]]],
  ["足袋", ["たび", "tabi", ["Japanese split-toe socks"]]],
  ["直に", ["じきに", "immediately", ["soon, in a moment", "right away"]]],
  ["得る", ["うる", "to be able to ...", ["can, could (expressing possibility)", "to obtain or acquire"]]],
  ["寮", ["りょう", "hostel", ["dormitory, residence hall"]]],
  ["急に", ["きゅうに", "swiftly", ["suddenly, all of a sudden", "quickly, in a hurry"]]],
  ["清む", ["すむ", "to clear (e.g.", ["to become clear (of water or air)", "to become transparent"]]],
  ["お互い", ["おたがい", "mutual", ["each other, one another", "mutual"]]],
  ["お目に掛かる", ["おめにかかる", "meet ~", ["to meet someone (humble)"]]],
  ["ごめんなさい", ["ごめんなさい", "I beg your pardon", ["I'm sorry", "please forgive me"]]],
  ["ことによると", ["ことによると", "(depending on the circumstances)", ["perhaps, possibly"]]],
  ["何分", ["なにぶん", "some", ["you see, given that… (introducing a reason)", "please (softening a request)"]]],
  ["御中", ["おんちゅう", "... and Company", ["for the attention of an organization or department"]]],
  ["四つ角", ["よつかど", "four corners", ["crossroads, four-way intersection"]]],
  ["助教授", ["じょきょうじゅ", "assistant professor", ["associate professor (former Japanese title)"]]],
  ["単数", ["たんすう", "single", ["singular (grammar)", "a single item"]]],
  ["殿", ["どの", "Mr.", ["formal title after a name or position"]]],
  ["悠々", ["ゆうゆう", "quiet", ["leisurely, unhurried", "calmly and with ease"]]],
  ["すまない", ["すまない", "inexcusable", ["sorry, my apologies", "inexcusable"]]],
  ["一段と", ["いちだんと", "by far", ["even more, to a greater degree"]]],
  ["お元気で", ["おげんきで", "Take care'", ["Take care, stay well"]]],
  ["おめでたい", ["おめでたい", "happy event", ["happy, worthy of celebration", "naive, overly optimistic"]]],
  ["先々週", ["せんせんしゅう", "2 weeks before", ["the week before last"]]],
  ["留まる", ["とまる", "to be fixed; to abide", ["to stop, stay in place", "to catch the eye in the phrase 目に留まる"]]],
  ["面倒臭い", ["めんどうくさい", "bother to do", ["bothersome, too much trouble"]]],
  ["伯父さん", ["おじさん", "(hon.) middle-aged gentleman", ["a parent's older brother (uncle)", "the husband of a parent's older sister"]]],
  ["叔父さん", ["おじさん", "(hon.) middle-aged gentleman", ["a parent's younger brother (uncle)", "the husband of a parent's younger sister"]]],
  ["小父さん", ["おじさん", "(hon.) middle-aged gentleman", ["a middle-aged man outside the family"]]],
  ["小母さん", ["おばさん", "lady", ["a middle-aged woman outside the family"]]],
  ["おじいさん", ["おじいさん", "grandfather", ["grandfather", "an elderly man"]]],
  ["おばあさん", ["おばあさん", "grandmother", ["grandmother", "an elderly woman"]]],
  ["掛ける", ["かける", "to put on (e.g.", ["to hang something up", "to put on glasses"]]],
  ["寒帯", ["かんたい", "frigid zone", ["polar climate zone"]]],
  ["襖", ["ふすま", "fusuma", ["sliding partition in a Japanese room"]]],
  ["座布団", ["ざぶとん", "zabuton", ["floor cushion for sitting or kneeling"]]],
  ["床の間", ["とこのま", "tokonoma", ["alcove for displaying flowers or art"]]],
  ["ふりがな", ["ふりがな", "furigana", ["kana showing how to read kanji"]]],
  ["草履", ["ぞうり", "zori", ["traditional Japanese sandals"]]],
  ["手ぬぐい", ["てぬぐい", "tenugui", ["thin cotton hand towel"]]],
  ["勝手に", ["かってに", "arbitrarily", ["without asking, on one's own", "by itself"]]],
  ["しめる", ["しめる", "to be wet", ["to become damp"]]],
  ["建て", ["～だて", "~ storied", ["with a given number of floors", "a detached house in 一戸建て"]]],
  ["お～", ["お～", "honorable ~ (honorific)", ["polite prefix used with certain words"]]],
  ["何～", ["なん～", "what sort of ~", ["what, which or how many"]]],
  ["～か月", ["～かげつ", "(number of) months", ["number of months"]]],
  ["～がる", ["～がる", "feel", ["to show signs of a feeling or desire"]]],
  ["～くらい; ぐらい", ["～くらい; ぐらい", "approximate (quantity)", ["about, roughly", "to the extent of"]]],
  ["～ころ; ～ごろ", ["～ころ; ～ごろ", "about", ["around a particular time"]]],
  ["～さん", ["～さん", "Mr. ~", ["polite title after a name"]]],
  ["～すぎ", ["～すぎ", "past; to exceed", ["just past a time", "too much"]]],
  ["～ずつ", ["～ずつ", "at a time", ["each, at a time"]]],
  ["～たち", ["～たち", "plural suffix", ["a group of people, or someone and their companions"]]],
  ["～だけ", ["～だけ", "only ~", ["only, just", "as much as"]]],
  ["～など", ["～など", "et cetera", ["and so on, among others"]]],
  ["～個", ["～こ", "counter for small items (e.g.", ["counter for individual items, such as eggs or apples"]]],
  ["～側", ["～がわ", "~ side", ["side, position"]]],
  ["～円", ["～えん", "Yen", ["amount in yen"]]],
  ["～冊", ["～さつ", "counter for books", ["counter for books and bound volumes"]]],
  ["～分", ["～ふん", "~ minutes", ["number of minutes"]]],
  ["～台", ["～だい", "counter for vehicles; machines", ["counter for vehicles and machines"]]],
  ["～回", ["～かい", "counter for occurrences (~ times)", ["number of times"]]],
  ["～屋", ["～や", "~ shop", ["a shop or the person who runs it"]]],
  ["～年", ["～ねん", "~ years", ["year, number of years"]]],
  ["～度", ["～ど", "counter for occurrences; ~ degree; ~ point", ["number of times", "degrees of temperature or angle"]]],
  ["～時", ["～じ", "~ o'clock (time)", ["o'clock"]]],
  ["～時間", ["～じかん", "~ hours", ["number of hours"]]],
  ["～本", ["～ほん", "counter for long cylindrical things", ["counter for long, thin objects"]]],
  ["～杯", ["～はい", "counter for cupfuls", ["cupfuls, glassfuls or bowls"]]],
  ["～枚", ["～まい", "counter for flat things", ["counter for flat, thin items"]]],
  ["～歳", ["～さい", "~ years old", ["age in years"]]],
  ["～番", ["～ばん", "~st; ~th best", ["number, position in order"]]],
  ["～語", ["～ご", "word", ["language, word"]]],
  ["～週間", ["～しゅうかん", "~ weeks", ["number of weeks"]]],
  ["～階", ["～かい", "counter for stories (floors) of a building", ["floor of a building"]]],
  ["いくら～ても", ["いくら～ても", "however much one may ~", ["no matter how much"]]],
  ["～(て) しまう", ["～(て) しまう", "to end up ~", ["to do something completely", "to end up doing something, often with regret"]]],
  ["～(に) ついて", ["～(に) ついて", "about", ["about, concerning"]]],
  ["～(に) よると", ["～(に) よると", "according to ~", ["according to a source"]]],
  ["～おき", ["～おき", "after every ~", ["at intervals, with a gap between"]]],
  ["～おわる", ["～おわる", "to finish doing ~", ["to finish doing something"]]],
  ["～ございます", ["～ございます", "to be (polite)", ["to be, to exist (polite)"]]],
  ["～だす", ["～だす", "to start doing ~", ["to start doing something, often suddenly"]]],
  ["～ちゃん", ["～ちゃん", "suffix for familiar (female) person", ["affectionate title after a name"]]],
  ["～にくい", ["～にくい", "difficult to do ~", ["difficult to do"]]],
  ["～ばかり", ["～ばかり", "just did ~", ["to have just done something", "nothing but, only"]]],
  ["～まま", ["～まま", "as it is", ["left as it is, without changing"]]],
  ["～やすい", ["～やすい", "easy to do ~", ["easy to do, likely to happen"]]],
  ["～代", ["～だい", "~ age; period", ["age range, period or generation", "cost or charge"]]],
  ["～会", ["～かい", "~ meeting", ["gathering, meeting or association"]]],
  ["～区", ["～く", "~ district", ["ward, district"]]],
  ["～君", ["～くん", "Mr. (junior) ~", ["familiar title after a name, often used for boys or juniors"]]],
  ["～員", ["～いん", "member of ~", ["member, employee"]]],
  ["～始める", ["～はじめる", "to start doing ~", ["to begin doing something"]]],
  ["～学部", ["～がくぶ", "department of a university", ["university faculty or school"]]],
  ["～式", ["～しき", "~ ceremony; ~ style", ["ceremony", "style, method or system"]]],
  ["～月", ["～つき", "month", ["number of months"]]],
  ["～様", ["～さま", "Mr.", ["respectful title after a name"]]],
  ["～町", ["～ちょう", "the town of ~", ["town, neighborhood"]]],
  ["～目", ["～め", "number ~ sequence", ["position in a sequence"]]],
  ["～続ける", ["～つづける", "to continue doing ~", ["to keep doing something"]]],
  ["～製", ["～せい", "made in ~", ["made in, made by or made of"]]],
  ["～軒", ["～けん", "counter for houses", ["counter for houses, shops and other buildings"]]],
  ["～敗", ["はい", "counter for loss", ["number of losses in competition"]]],
  ["～観", ["かん", "feeling", ["view, outlook"]]],
  ["ほんの～", ["ほんの～", "mere", ["just, only a little"]]],
  ["一～", ["ひと～", "one ~", ["one, a single"]]],
  ["上～", ["うわ～", "upper ~", ["upper, outer"]]],
  ["両～", ["りょう～", "both ~", ["both"]]],
  ["今～", ["こん～", "this", ["this, the current"]]],
  ["低～", ["てい～", "low ~", ["low"]]],
  ["共産～", ["きょうさん～", "communist ~", ["communist"]]],
  ["再～", ["さい～", "re ~", ["again, a second time"]]],
  ["初～", ["しょ～", "first ~", ["first, initial"]]],
  ["前～", ["ぜん～", "former", ["former, previous"]]],
  ["副～", ["ふく～", "vice ~", ["deputy, second in command", "secondary"]]],
  ["反～", ["はん～", "anti ~", ["against, opposed to"]]],
  ["古～", ["ふる～", "old ~", ["old, secondhand"]]],
  ["各～", ["かく～", "every ~", ["each, every"]]],
  ["同～", ["どう～", "same ~", ["the same, the one just mentioned"]]],
  ["名～", ["めい～", "famous ~", ["famous, outstanding"]]],
  ["和～", ["わ～", "Japanese style", ["Japanese-style"]]],
  ["外～", ["がい～", "foreign ~", ["foreign, outside"]]],
  ["室～", ["しつ～", "room", ["room, indoor"]]],
  ["小～", ["こ～", "small ~", ["small, slight"]]],
  ["幾～", ["いく～", "several ~", ["several, many", "how many"]]],
  ["御～", ["おん～", "honorific ~", ["honorific prefix in formal expressions"]]],
  ["我～", ["わが～", "our ~", ["my, our"]]],
  ["明くる～", ["あくる～", "next", ["the following day or period"]]],
  ["最～", ["さい～", "the most ~", ["the most, the extreme"]]],
  ["未～", ["み～", "not yet ~", ["not yet"]]],
  ["毎～", ["まい～", "every ~", ["every, each"]]],
  ["省～", ["しょう～", "economizing ~", ["saving or reducing the use of something"]]],
  ["第～", ["だい～", "~th", ["marks position in a sequence"]]],
  ["総～", ["そう～", "gross", ["total, overall"]]],
  ["翌～", ["よく～", "next ~", ["the following day or period"]]],
  ["短～", ["たん～", "short ~", ["short"]]],
  ["諸～", ["しょ～", "various ~", ["various, several"]]],
  ["重～", ["じゅう～", "heavy ~", ["heavy, serious"]]],
  ["長～", ["ちょう～", "long ~", ["long"]]],
  ["防～", ["ぼう～", "~ prevention", ["protection or prevention against something"]]],
  ["高～", ["こう～", "high (level) ~", ["high, advanced"]]],
  ["～いち (にほんいち)", ["～いち (にほんいち)", "No. 1 ~ (in)", ["number one, best in a group"]]],
  ["～ほう (ひかく)", ["～ほう (ひかく)", "(in comparison)", ["one side of a comparison"]]],
  ["～みたい", ["～みたい", "looks like ~", ["looks like, seems like"]]],
  ["～もち", ["～もち", "person who has ~", ["someone who has or owns something"]]],
  ["～下", ["～か", "under ~", ["under, in the conditions of"]]],
  ["～位", ["～い", "~th place", ["position in a ranking"]]],
  ["～付", ["～つき", "with ~", ["including, with something attached"]]],
  ["～力", ["～りょく", "power of ~", ["ability, power"]]],
  ["～勝", ["～しょう", "count for victory", ["number of wins"]]],
  ["～化", ["～か", "action of making something", ["change into, process of becoming"]]],
  ["～史", ["～し", "history of ~", ["history of a subject"]]],
  ["～号", ["～ごう", "counter for magazine; the name of ship", ["issue or serial number", "name of a ship or train"]]],
  ["～名", ["～めい", "counter for people", ["formal counter for people"]]],
  ["～向け", ["～むけ", "for ~", ["intended for, aimed at"]]],
  ["～商", ["～しょう", "merchant", ["dealer, trader or business"]]],
  ["～問", ["～もん", "counter for questions", ["number of questions or problems"]]],
  ["～器", ["～き", "device", ["device, utensil or container"]]],
  ["～団", ["～だん", "group", ["group, team or corps"]]],
  ["～国", ["～こく", "nation of ~", ["country, nation"]]],
  ["～圏", ["～けん", "bloc", ["region, zone or sphere"]]],
  ["～園", ["～えん", "~ garden (especially man made)", ["garden, park or grounds"]]],
  ["～場", ["～じょう", "kind of field", ["place for a particular activity"]]],
  ["～外", ["～がい", "out of ~", ["outside, beyond"]]],
  ["～夜", ["～や", "counter for nights", ["number of nights"]]],
  ["～室", ["～しつ", "counter for room", ["room for a purpose", "counter for rooms"]]],
  ["～家", ["～け", "~'s family", ["a family or household"]]],
  ["～寺", ["～じ", "the name of temple", ["temple name ending"]]],
  ["～山", ["～さん", "the name of mountain", ["mountain name ending"]]],
  ["～島", ["～とう", "kind of islands", ["island or island group", "island name ending"]]],
  ["～巻", ["～かん", "volume", ["volume of a series"]]],
  ["～席", ["～せき", "counter for seats", ["number of seats"]]],
  ["～帳", ["～ちょう", "~ book", ["notebook, register or record book"]]],
  ["～庁", ["～ちょう", "office", ["government agency or office"]]],
  ["～弁", ["～べん", "speech", ["regional dialect", "speech, way of speaking"]]],
  ["～形", ["～けい", "shape of ~", ["shape, form"]]],
  ["～感", ["～かん", "feeling", ["feeling, sense or impression"]]],
  ["～戦", ["～せん", "counter for games", ["match, contest or battle"]]],
  ["～所", ["～しょ", "place", ["place, office or facility"]]],
  ["～手", ["～しゅ", "~ player", ["person with a role or skill"]]],
  ["～振り", ["～ぶり", "after an interval of ~", ["for the first time in a given period"]]],
  ["～教", ["～きょう", "religion", ["religion, faith"]]],
  ["～料", ["～りょう", "fare", ["fee, fare or charge"]]],
  ["～日", ["～か", "counter for days", ["day of the month or number of days"]]],
  ["～時間目", ["～じかんめ", "~th hour", ["class period in a school day", "numbered hour of an activity"]]],
  ["～期", ["～き", "~age", ["period, stage or term"]]],
  ["～条", ["～じょう", "counter for article", ["article of a law or agreement"]]],
  ["～校", ["～こう", "counter for school", ["school, number of schools"]]],
  ["～業", ["～ぎょう", "type of business", ["industry, trade or line of work"]]],
  ["～機", ["～き", "machine", ["machine, piece of equipment"]]],
  ["～歌", ["～か", "song of ~", ["song associated with a group or occasion"]]],
  ["～歩", ["～ほ", "step", ["number of steps"]]],
  ["～毎", ["～ごと", "every ~", ["every, at each interval"]]],
  ["～気味", ["～ぎみ", "slightly ~", ["slightly, showing signs of"]]],
  ["～泊", ["～はく", "counter for staying (e.g.", ["number of nights spent somewhere"]]],
  ["～流", ["～りゅう", "fashion", ["style, way of doing something"]]],
  ["～済", ["～ずみ", "finished", ["already done, completed"]]],
  ["～港", ["～こう", "~ port", ["port or harbor"]]],
  ["～滴", ["～てき", "drop", ["number of drops of liquid"]]],
  ["～点", ["～てん", "counter for scores", ["points, marks or score"]]],
  ["～産", ["～さん", "made in ~", ["grown or produced in a place"]]],
  ["～画", ["～が", "picture", ["drawing, picture or painting"]]],
  ["～番目", ["～ばんめ", "~th", ["position in a sequence"]]],
  ["～畳", ["～じょう", "count for tatami", ["room size measured in tatami mats"]]],
  ["～病", ["～びょう", "kind of disease", ["illness, disease"]]],
  ["～発", ["～はつ", "counter for bullets", ["counter for shots or bursts", "departure from a place"]]],
  ["～省", ["～しょう", "kind of ministry", ["government ministry"]]],
  ["～着", ["～ちゃく", "counter for clothes; finishing place", ["counter for items of clothing", "finishing position in a race"]]],
  ["～社", ["～しゃ", "counter for company", ["company, number of companies"]]],
  ["～等", ["～とう", "level", ["rank, class or prize level"]]],
  ["～系", ["～けい", "~ system", ["lineage, group or system"]]],
  ["～紙", ["～し", "newspaper", ["newspaper, type of paper"]]],
  ["～続く", ["～つづく", "follow", ["to go on, continue"]]],
  ["～羽", ["～わ", "counter for rabbits; birds", ["counter for birds and rabbits"]]],
  ["～者", ["～しゃ", "person", ["a person in a particular role"]]],
  ["～艘", ["～そう", "counter for ships", ["counter for boats"]]],
  ["～色", ["～しょく", "kind of color", ["number or type of colors"]]],
  ["～行", ["～ぎょう", "line", ["line of text, row"]]],
  ["～論", ["～ろん", "theory", ["theory, argument or discussion"]]],
  ["～費", ["～ひ", "cost of ~", ["expense, cost"]]],
  ["～足", ["～そく", "counter for shoes", ["counter for pairs of shoes or socks"]]],
  ["～車", ["～しゃ", "~ car", ["vehicle, type of car"]]],
  ["～辛い", ["～づらい", "hard to do ~", ["hard or awkward to do"]]],
  ["～通", ["～つう", "counter for letters", ["counter for letters and messages"]]],
  ["～通り", ["～とおり", "in accordance with ~; following ~; ~ street", ["as stated, in accordance with", "street or avenue"]]],
  ["～遍", ["～へん", "time", ["number of times"]]],
  ["～過ぎる", ["～すぎる", "too much ~", ["to do too much, be excessive"]]],
  ["～道", ["～どう", "kind of path", ["road, path or way"]]],
  ["～遣い", ["～づかい", "use of ~", ["use, way of handling something"]]],
  ["～部", ["～ぶ", "~ part", ["part, section or club", "number of printed copies"]]],
  ["～酒", ["～しゅ", "kind of alcohol", ["type of alcoholic drink"]]],
  ["～長", ["～ちょう", "leader", ["head or leader of a group"]]],
  ["～間", ["～かん", "between", ["span of time, duration", "between two parties"]]],
  ["～集", ["～しゅう", "collection of ~", ["collection, anthology"]]],
  ["～難い", ["～がたい", "hard (difficult) to do ~", ["very difficult to do"]]],
  ["～領", ["～りょう", "territory", ["territory belonging to a country"]]],
  ["～頭", ["～とう", "counter for animals", ["counter for large animals"]]],
  ["～風", ["～ふう", "~ style", ["in the style of"]]],
  ["～館", ["～かん", "~ hall", ["building, hall or institution"]]],
  ["～刊", ["～かん", "~ issued (magazine", ["publication frequency or edition"]]],
  ["～人", ["～じん", "counter for people", ["a person of a given nationality or group"]]],
  ["～中", ["～じゅう", "during", ["throughout a time or place, all through"]]],
  ["空～", ["くう～", "empty ~", ["empty, vacant"]]],
  ["～丁目", ["～ちょうめ", "~ district (of a town; city", ["numbered section of a neighborhood"]]],
  ["～だらけ", ["～だらけ", "be full of ~", ["covered in, full of"]]],
  ["～内", ["～ない", "inside ~", ["inside, within"]]],
  ["～ところ", ["～ところ", "about to do ~", ["just about to do something", "in the middle of or just after an action"]]],
  ["～前", ["～ぜん", "before ~", ["before, prior to"]]],
  ["現～", ["げん～", "present", ["present, current"]]],
  ["～がち", ["～がち", "tend to do ~", ["prone to, tending to do something"]]],
  ["〜 (まる) ごと", ["〜 (まる) ごと", "whole ~", ["whole, including everything with it"]]],
  ["(かさを～) さす", ["(かさを～) さす", "to open; hold (an umbrella)", ["to put up or hold an umbrella"]]],
  ["〜(日本) 式", ["～(にほん) しき", "custom", ["style, system or method"]]],
  ["～おしまい (おわり)", ["～おしまい (おわり)", "end up ~", ["the end, finished"]]],
  ["～科", ["～か", "family", ["family of plants or animals", "department or course of study"]]],
  ["～きる", ["～きる", "nevertheless", ["to do something completely"]]],
  ["～切れ", ["～きれ", "out of ~", ["out of stock, used up or expired"]]],
  ["～口", ["～くち", "~ opening; ~ entrance", ["cut edge, opening, entrance or exit"]]],
  ["～女", ["～じょ", "count for sisters", ["order of birth among daughters"]]],
  ["～船", ["～せん", "counter for ships", ["a type of ship or boat"]]],
  ["～沿い", ["～そい", "along", ["along, beside"]]],
  ["～年生", ["～ねんせい", "counter for school year", ["student in a particular year or grade"]]],
  ["～ぽい", ["～ぽい", "~ish", ["somewhat like, tending to"]]],
  ["アイデア; アイディア", ["アイデア; アイディア", "idea", ["idea, suggestion"]]],
  ["かび (～がはえる)", ["かび (～がはえる)", "mold", ["mold, mildew"]]],
  ["下品(な)", ["げひん(な)", "vulgar", ["vulgar, crude"]]],
  ["こうよう もみじ", ["こうよう もみじ", "(Japanese) maple", ["autumn colors, Japanese maple"]]],
  ["しいんと (する)", ["しいんと (する)", "silent (as the grave)", ["to fall silent, to be perfectly quiet"]]],
  ["しかく しかくい", ["しかく しかくい", "square", ["square, square-shaped"]]],
  ["しつれいしました (かん)", ["しつれいしました (かん)", "Excuse me.", ["I’m sorry, excuse me"]]],
  ["しめた (かん)", ["しめた (かん)", "I've got it", ["What luck!"]]],
  ["じゅうたん (カーペット)", ["じゅうたん (カーペット)", "carpet", ["carpet, rug"]]],
  ["女～", ["じょ～", "things done by women", ["female, for women"]]],
  ["しわ (かおの～)", ["しわ (かおの～)", "wrinkles", ["wrinkle, line on the face"]]],
  ["それはいけませんね (かん)", ["それはいけませんね (かん)", "that's not good", ["Oh dear, that’s not good"]]],
  ["だいいち (とりわけ)", ["だいいち (とりわけ)", "first", ["above all, for one thing"]]],
  ["どういたしまして (かん)", ["どういたしまして (かん)", "you are welcome", ["You’re welcome"]]],
  ["はい (かん)", ["はい (かん)", "yes", ["yes, okay"]]],
  ["非～", ["ひ～", "anti~", ["absence or lack of something, non-"]]],
  ["朗らか(な)", ["ほがらか(な)", "cheerful", ["cheerful, sunny"]]],
  ["ミリ (メートル)", ["ミリ (メートル)", "milli-", ["millimeter"]]],
  ["しまった (かん)", ["しまった (かん)", "Damn it!", ["Oh no!"]]],
  ["すみません (かん)", ["すみません (かん)", "sorry", ["excuse me, I’m sorry", "thank you for your trouble"]]],
  ["在る; 有る", ["ある", "to live", ["to be, to exist, to have"]]],
  ["よろしく (かん)", ["よろしく (かん)", "best regards", ["pleased to meet you, I’m counting on you"]]],
  ["はあ (かん)", ["はあ (かん)", "(sigh)", ["a sigh or a hesitant reply"]]],
  ["やはり; やっぱり", ["やはり; やっぱり", "as I thought", ["as expected, after all"]]],
  ["レポート; リポート", ["レポート; リポート", "report", ["report, written assignment"]]],
  ["パート (タイム)", ["パート (タイム)", "part time (esp. female part time employees)", ["part-time work, part-time worker"]]],
  ["堅; 硬; 固い", ["かたい", "solid", ["hard, firm or solid", "dependable, discreet"]]],
  ["高校; 高等学校", ["こうこう; こうとうがっこう", "high school; senior high school", ["senior high school"]]],
  ["回る、回す", ["まわる、まわす", "to go around", ["to turn, go around", "to turn something"]]],
  ["けれど; けれども", ["けれど; けれども", "but", ["but, although"]]],
  ["いい; よい", ["いい; よい", "good", ["good, fine"]]],
  ["伯父; 叔父さん", ["おじさん", "uncle", ["uncle"]]],
  ["キロ; キログラム", ["キロ; キログラム", "(abbr.) kilo (kilogram)", ["kilogram (weight)"]]],
  ["キロ; キロメートル", ["キロ; キロメートル", "(abbr.) kilo (kilometer)", ["kilometer (distance)"]]],
  ["じゃ; じゃあ", ["じゃ; じゃあ", "well", ["well then, in that case"]]],
  ["そう; そうです", ["そう; そうです", "yes; appears", ["that's right", "it looks like", "I hear that"]]],
  ["そうして; そして", ["そうして; そして", "and", ["and then, in that way"]]],
]);

// Some graded entries use a teaching cue or several abbreviated spellings as
// their key. Only the paired form and reading below may be drawn differently.
// The key still addresses the dictionary, word guide, history and saved card.
const WORD_CAPTIONS = new Map([
  ["〜 (まる) ごと", ["", "～ごと"]],
  ["(かさを～) さす", ["", "傘をさす", "かさをさす"]],
  ["〜(日本) 式", ["～(にほん) しき", "～式", "～しき"]],
  ["～いち (にほんいち)", ["", "～いち"]],
  ["～おしまい (おわり)", ["", "おしまい"]],
  ["～ほう (ひかく)", ["", "～ほう"]],
  ["アイデア; アイディア", ["", "アイデア・アイディア"]],
  ["かび (～がはえる)", ["", "かび"]],
  ["下品(な)", ["げひん(な)", "下品", "げひん"]],
  ["こうよう もみじ", ["", "こうよう・もみじ"]],
  ["しいんと (する)", ["", "しいんとする"]],
  ["しかく しかくい", ["", "四角・四角い", "しかく・しかくい"]],
  ["しつれいしました (かん)", ["", "しつれいしました"]],
  ["しめた (かん)", ["", "しめた"]],
  ["じゅうたん (カーペット)", ["", "じゅうたん"]],
  ["しわ (かおの～)", ["", "しわ"]],
  ["それはいけませんね (かん)", ["", "それはいけませんね"]],
  ["だいいち (とりわけ)", ["", "第一", "だいいち"]],
  ["どういたしまして (かん)", ["", "どういたしまして"]],
  ["はい (かん)", ["", "はい"]],
  ["朗らか(な)", ["ほがらか(な)", "朗らか", "ほがらか"]],
  ["ミリ (メートル)", ["", "ミリ・ミリメートル"]],
  ["しまった (かん)", ["", "しまった"]],
  ["すみません (かん)", ["", "すみません"]],
  ["在る; 有る", ["ある", "在る・有る", "ある"]],
  ["よろしく (かん)", ["", "よろしく"]],
  ["はあ (かん)", ["", "はあ"]],
  ["やはり; やっぱり", ["", "やはり・やっぱり"]],
  ["レポート; リポート", ["", "レポート・リポート"]],
  ["パート (タイム)", ["", "パート・パートタイム"]],
  ["～(て) しまう", ["", "～てしまう"]],
  ["～(に) よると", ["", "～によると"]],
  ["堅; 硬; 固い", ["かたい", "堅い・硬い・固い", "かたい"]],
  ["高校; 高等学校", ["こうこう; こうとうがっこう", "高校・高等学校", "こうこう・こうとうがっこう"]],
  ["回る、回す", ["まわる、まわす", "回る・回す", "まわる・まわす"]],
  ["スーパー (マーケット)", ["", "スーパー・スーパーマーケット"]],
  ["けれど; けれども", ["", "けれど・けれども"]],
  ["～(に) ついて", ["", "～について"]],
  ["コンピュータ; コンピューター", ["", "コンピュータ・コンピューター"]],
  ["いい; よい", ["", "いい・よい"]],
  ["伯父; 叔父さん", ["おじさん", "伯父さん・叔父さん", "おじさん"]],
  ["伯母さん; 叔母さん", ["おばさん", "伯母さん・叔母さん", "おばさん"]],
  ["川; 河", ["かわ", "川・河", "かわ"]],
  ["キロ; キログラム", ["", "キログラム・キロ"]],
  ["キロ; キロメートル", ["", "キロメートル・キロ"]],
  ["～くらい; ぐらい", ["", "～くらい・～ぐらい"]],
  ["～ころ; ～ごろ", ["", "～ころ・～ごろ"]],
  ["じゃ; じゃあ", ["", "じゃ・じゃあ"]],
  ["そう; そうです", ["", "そう・そうです"]],
  ["そうして; そして", ["", "そうして・そして"]],
  ["～口", ["～くち", "～口", "～くち・～ぐち"]],
  ["～切れ", ["～きれ", "～切れ", "～きれ・～ぎれ"]],
  ["～沿い", ["～そい", "～沿い", "～ぞい"]],
  ["～ぽい", ["", "～っぽい"]],
]);

export function wordCaption(form, record, dict, source = null) {
  const spec = WORD_CAPTIONS.get(form);
  if (!spec || !record || record.seq || record.sense || record.senseGlosses || record.senseName ||
      source?.seq || source?.sense || source?.senseName || source?.te || source?.readerChoice ||
      source?.keptAnswer || source?.matchedGloss || (source?.id && source.id !== form) ||
      (source?.reading && source.reading !== record.r)) return null;
  const core = dict?.[form];
  const [expected, word, reading = word] = spec;
  if (!core || record.m !== core.m || (record !== core && record.head !== form) ||
      core.r !== (expected || form) || record.r !== core.r) return null;
  // A direction, two pronunciations or a suffix is never one spoken word.
  const speech = /^[ぁ-ゖァ-ヶー]+$/u.test(reading) ? reading : '';
  return { word, reading, speech };
}

export function resultCaption(hit, dict) {
  if (!hit?.core || hit.t !== 'word' || hit.seq || hit.id !== hit.w) return null;
  const core = dict?.[hit.id];
  if (!core || core.r !== hit.r || hit.g !== core.m?.[0]) return null;
  return wordCaption(hit.id, core, dict, hit);
}

// Work on each spelling independently. The second 校 in 高校・高等学校
// has no extra row. Neither reading in 回る・回す can stand in for the other.
export function captionKanji(caption, include, read) {
  const spellings = caption.word.split('・');
  const readings = caption.reading.split('・');
  const byChar = new Map();
  spellings.forEach((spelling, i) => {
    const chars = Array.from(spelling).filter(include);
    const reading = readings.length === 1 ? readings[0] : readings.length === spellings.length ? readings[i] : '';
    const sounds = reading ? read(chars, reading.replace(/～/gu, ''), spelling) : [];
    chars.forEach((c, j) => {
      const value = sounds[j] || '';
      byChar.set(c, byChar.has(c) && byChar.get(c) !== value ? '' : value);
    });
  });
  return { chars: [...byChar.keys()], sounds: [...byChar.values()] };
}

// Short English for the built-in word only. A context sense, a numbered entry,
// or the user's own answer always keeps its wording. The raw meaning array is
// shared by lookup and the core. A copy, even if equal, might be a saved card.
export function learnerGlosses(form, record, dict, source = null) {
  const raw = record?.m;
  if (!Array.isArray(raw)) return [];
  const entry = QUICK_ENGLISH.get(form);
  if (!entry) return raw;
  if (record.seq || record.sense || record.senseGlosses || record.senseName ||
      source?.seq || source?.sense || source?.senseName || source?.te || source?.readerChoice ||
      source?.keptAnswer || source?.matchedGloss || (source?.reading && source.reading !== record.r)) return raw;
  const core = dict?.[form];
  if (!core || core.m !== raw || (record !== core && record.head !== form) ||
      record.r !== core.r || (source?.id && source.id !== form)) return raw;
  const [reading, original, meanings] = entry;
  return record.r === reading && raw[0] === original ? meanings : raw;
}

// Paint only after ranking, deduplication and the spelling/reading decision.
export function resultGloss(hit, dict) {
  if (!hit?.core || hit.t !== 'word' || hit.seq || hit.id !== hit.w) return hit?.g;
  const core = dict?.[hit.id];
  if (!core || core.r !== hit.r || hit.g !== core.m?.[0]) return hit.g;
  return learnerGlosses(hit.id, core, dict, hit)[0] || hit.g;
}

// A particular sense of the same verb, supported by its argument and particle.
// Rows name the existing JMdict sense, never a new card or a different reading.
// The data test verifies each sense, written form and gloss against the shipped shards.
const VERB_USES = new Map([
  ['押す', [
    ['を', '印鑑 判 はんこ', '1180470', 2, "to stamp (e.g. one's name)"],
    ['を', 'ボタン キー シャッター スイッチ ブザー ペダル', '1180470', 1, 'to press (down)'],
  ]],
  ['渡す', [
    ['を', '金 お金 全額 円 財布 写真 本 時給 手紙 書類 バトン 祝儀 切符 鍵 名刺 プレゼント 封筒', '1444610', 2, 'to hand over'],
  ]],
  ['起きる', [
    ['が', '事件 事故 地震 爆発 火災 停電 混乱 内戦 変化 問題 異変 氾濫 現象 発作 崩落', '1223640', 2, 'to occur (usu. of unfavourable incidents)'],
  ]],
  ['できる', [
    ['で', 'アルミニウム ガラス 丸太 毛糸 ウール 板 泥 石 純金 紙 絹 綿 針金 銅 黄金 木 繊維 細胞', '1340450', 3, 'to be made'],
  ]],
  ['まく', [
    ['を', '追っ手', '1303400', 2, 'to shake off (a pursuer, companion, etc.)'],
  ]],
  ['下げる', [
    ['を', '頭 値段 価格 音量 ボリューム 温度 関税', '1184170', 1, 'to lower'],
  ]],
  ['つける', [
    ['を', '日記', '1495770', 3, 'to keep a diary'],
    ['を', 'カチューシャ ネクタイ イヤリング 指輪 口紅 マスク', '1495770', 2, 'to wear'],
    ['を', '電気 明かり ライト 照明 電灯', '1495770', 12, 'to turn on (a light)'],
  ]],
  ['引く', [
    ['を', '風邪', '1169250', 5, 'to catch (a cold)'],
    ['を', '線 直線', '1169250', 4, 'to draw (a line, plan, etc.)'],
  ]],
  ['出る', [
    ['に', '大会 試合', '1338240', 6, 'to participate', 1],
    ['に', '会議 授業 パーティー 式典', '1338240', 6, 'to attend'],
    ['が', '症状 エラー 効果 結果 反応', '1338240', 4, 'to appear'],
  ]],
  ['合わせる', [
    ['を', '力', '1284480', 1, 'to join together'],
  ]],
  ['聞く', [
    ['を', '音楽 ラジオ 校歌', '1591110', 1, 'to listen (e.g. to music)'],
  ]],
]);

export function sentenceWordSense(tokens, at, door, dict) {
  const verb = tokens?.[at];
  const uses = verb && VERB_USES.get(verb.b);
  if (!uses || !verb.c || verb.p !== '動詞' || verb.seq || verb.sense || verb.senseName ||
      !verb.r || door?.b !== verb.b || door?.r !== dict?.[verb.b]?.r || !door.r || door.unfit || door.te || door.several) return null;
  const stem = hira(door.r).slice(0, -1);
  if (!verb.s || !stem || !(verb.s === verb.b ? hira(verb.r) === hira(door.r) : hira(verb.r).startsWith(stem))) return null;
  const arg = tokens[at - 2], particle = tokens[at - 1];
  // 頭を下げる uses あたま. The quick entry とう counts animals.
  const nounReading = arg?.b === '頭' ? 'あたま' : dict[arg?.b]?.r;
  if (particle?.p !== '助詞' || particle.c || particle.s !== particle.b ||
      arg?.p !== '名詞' || !arg.c || arg.b !== arg.s || arg.seq || arg.sense || arg.senseName ||
      !arg.r || hira(nounReading) !== hira(arg.r)) return null;
  // A bare 判 is not the 判 inside 太鼓判. Leave nested nouns to their own compound.
  const prior = tokens[at - 3];
  if (['名詞', '代名詞', '接尾辞'].includes(prior?.p) && !['毎日', '昨日', '今日', '明日'].includes(prior.s)) return null;
  if (verb.b === 'できる' && (verb.s !== 'でき' || tokens[at + 1]?.s !== 'て')) return null;
  for (const [marker, nouns, seq, k, gloss, lead = 0] of uses) {
    if (marker === particle.s && nouns.split(' ').includes(arg.b) && (!door.seq || String(door.seq) === seq)) {
      return { seq, k, lead, glosses: [gloss], why: ['phrase'], entry: false, left: 1, entries: 1, candidates: [[seq, k]] };
    }
  }
  return null;
}

// The same small reference travels from a tapped word or a sentence row through
// its slip to the word page. Never copy sentence text or glosses into the node.
export function wordSenseRef(sense) {
  const ref = { seq: String(sense.seq), k: Number(sense.k) };
  if (Number.isSafeInteger(sense.lead) && sense.lead > 0) ref.lead = sense.lead;
  return ref;
}

// Only an attested sense of the very spelling and reading the learner opened can
// lead the word page. A plain lookup, a cold detail or a stale hint changes nothing.
export function wordSenseLead(node, label, reading, details) {
  const pick = node?.sense;
  if (!pick?.seq || !Number.isSafeInteger(pick.k) || pick.k < 0 || label !== node.id || !reading ||
      (node.seq && String(node.seq) !== String(pick.seq))) return '';
  const detail = details?.find((row) => String(row[0]) === String(pick.seq));
  if (!detail) return '';
  const [, spellings, readings, senses] = detail;
  const use = senses?.[pick.k];
  const permits = (scope, item) => Array.isArray(scope) && (scope[0] === '*' || scope.includes(item));
  if (!use || !readings?.some(([r, , , forms]) => r === reading &&
      (label === r || (spellings?.some(([w]) => w === label) && permits(forms, label)))) ||
      !permits(use[1], label) || !permits(use[2], reading)) return '';
  const values = use[10]?.map((gloss) => gloss?.[0]).filter((gloss) => typeof gloss === 'string' && gloss.trim()) || [];
  return (Number.isSafeInteger(pick.lead) && values[pick.lead]) || values[0] || '';
}

/** Only name a register when every sense shares it. 御 can elevate or humble. */
export function sharedWordRegister(usages) {
  if (!usages?.length) return null;
  const shared = (tag) => usages.every((tags) => Array.isArray(tags) && tags.includes(tag));
  const any = (tag) => usages.some((tags) => Array.isArray(tags) && tags.includes(tag));
  if (shared('hum') && !any('hon')) return ['謙譲語', 'humble'];
  if (shared('hon') && !any('hum')) return ['尊敬語', 'honorific'];
  return shared('pol') ? ['丁寧語', 'polite'] : null;
}

/** Bind corridor's runtime helpers and existing exampleFnv hash before rendering word-guide sections. */
export function configureWordGuideHost(host) {
  if (!host || typeof host !== 'object') {
    throw new TypeError('configureWordGuideHost requires a host object');
  }
  for (const name of ['el', 'fetchData', 'go', 'tx', 'withEn', 'exampleFnv']) {
    if (typeof host[name] !== 'function') {
      throw new TypeError(`word-guide host missing function ${name}`);
    }
  }
  if (typeof host.getD !== 'function' && (!host.D || typeof host.D !== 'object')) {
    throw new TypeError('word-guide host requires D or getD');
  }
  wordGuideHost = host;
  shards.clear();
}

function requireWordGuideHost() {
  if (!wordGuideHost) {
    throw new Error('word-guide host not configured');
  }
  return wordGuideHost;
}

function wordGuideData() {
  const host = requireWordGuideHost();
  return typeof host.getD === 'function' ? host.getD() : host.D;
}

/** The guide's rows for a spelling, or undefined while its file is still on the way (it is asked for once). */
export function wordGuideRows(word) {
  const { exampleFnv } = requireWordGuideHost();
  const held = shards.get(exampleFnv(word));
  if (!held?.rows) return undefined;
  return Object.hasOwn(held.rows, word) && Array.isArray(held.rows[word]) ? held.rows[word] : [];
}

export function loadWordGuide(word) {
  const { exampleFnv, fetchData } = requireWordGuideHost();
  const key = exampleFnv(word);
  const held = shards.get(key);
  if (held) return held.task;
  const entry = { rows: null, task: null };
  entry.task = fetchData(`${GUIDE_DIR}/w-${String(key).padStart(2, '0')}.json`)
    .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
    .then((json) => { entry.rows = json.words || {}; }, () => { if (shards.get(key) === entry) shards.delete(key); throw new Error('word guide'); });
  shards.set(key, entry);
  return entry.task;
}

/** The one row that belongs to the reading this page shows; with no reading on the page, nothing is guessed. */
export function wordGuide(word, reading) {
  const asked = hira(reading);
  return asked ? (wordGuideRows(word) || []).find((row) => hira(row[0]) === asked) || null : null;
}

/** The longer dictionary words written with this one, the everyday ones first: 電話 → 電話番号, 電話帳. */
export function wordsBuiltOn(word, reading, limit = 8) {
  const data = wordGuideData();
  if (!data?.dict || String(word).length < 2) return [];
  const sound = hira(reading);
  const rank = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const rows = [];
  for (const [form, rec] of Object.entries(data.dict)) {
    if (form === word || !form.includes(word) || /[;；、()（）～〜\s]/u.test(form) || (sound && !hira(rec?.r).includes(sound))) continue;
    const gloss = String(learnerGlosses(form, rec, data.dict)[0] || '');
    if (gloss) rows.push({ word: form, reading: rec.r, gloss, score: (rank[rec.jlpt] ?? 5) * 10 + form.length });
  }
  return rows.sort((a, b) => a.score - b.score || (a.word < b.word ? -1 : 1)).slice(0, limit);
}

/** Everyday words that use a kanji with the sound it has here: 会 as カイ → 会社, 会議. */
export function wordsWithKanjiAs(char, sound, word, limit = 3) {
  const data = wordGuideData();
  const want = hira(String(sound || '').replace(/（.*$/u, ''));
  if (!want) return [];
  const rank = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const rows = [];
  for (const form of data?.kanjiWords?.[char] || []) {
    const rec = data?.dict?.[form];
    if (form === word || !(rec?.jlpt in rank) || Array.from(form).length > 4) continue;
    const at = Array.from(form).indexOf(char);
    const read = hira(rec.r);
    // at the word's edge the sound must stand at that edge; inside, anywhere past the first kana
    const fits = at === 0 ? read.startsWith(want) : at === Array.from(form).length - 1 ? read.endsWith(want) : read.indexOf(want) > 0;
    if (fits) rows.push({ word: form, reading: rec.r, gloss: String(learnerGlosses(form, rec, data.dict)[0] || ''), score: rank[rec.jlpt] * 10 + form.length });
  }
  return rows.sort((a, b) => a.score - b.score).slice(0, limit);
}

const label = (ja, en, sec) => {
  const { el, withEn } = requireWordGuideHost();
  const line = withEn(el('p', 'eyebrow', ja), en, 'en-inline');
  line.dataset.sec = sec;
  return line;
};

export function wordDoor(cls, item, node, ...parts) {
  const { el, go } = requireWordGuideHost();
  const door = el('button', cls);
  door.type = 'button';
  door.dataset.guideWord = item.word;
  door.dataset.japaneseLookup = 'off';
  door.append(...parts);
  door.addEventListener('click', () => go({ t: 'word', id: item.word, ...(item.reading ? { reading: item.reading } : {}), from: node?.from || null }, { invoker: door }));
  return door;
}

/** How it is used: the note, then the phrases with their English. */
export function renderWordUse(sheet, guide) {
  const { el } = requireWordGuideHost();
  const [, use, phrases] = guide;
  const box = el('section', 'word-use');
  if (use) {
    const note = el('p', 'word-use-note', use);
    note.lang = 'en';
    box.append(note);
  }
  for (const [ja, kana, en] of phrases || []) {
    const row = el('div', 'use-phrase');
    const line = el('p', 'use-ja', ja);
    line.lang = 'ja';
    line.dataset.kana = kana;
    row.append(line);
    // the reading is visible under the phrase when it says something the written
    // form does not; the line keeps data-kana so its sound still opens from the same place
    const spoken = String(kana || '').trim();
    if (spoken && hira(spoken).replace(/[、。？！]/gu, '') !== hira(ja).replace(/[、。？！]/gu, '')) {
      const reading = el('span', 'use-kana', spoken);
      reading.lang = 'ja';
      row.append(reading);
    }
    row.append(el('p', 'use-en', en));
    box.append(row);
  }
  if (!box.childElementCount) return false;
  sheet.append(label('使い方', 'how it is used', 'use'), box);
  return true;
}

/** Words a learner takes for this one, each with what sets it apart; a tap opens the word. */
export function renderWordMixups(sheet, guide, node) {
  const { el } = requireWordGuideHost();
  const rows = (guide[3] || []).map(([word, reading, how]) => wordDoor('mix-row', { word, reading }, node,
    (() => { const side = el('span', 'mix-word'); side.append(el('span', 'mix-form', word), el('span', 'mix-read', reading)); side.lang = 'ja'; return side; })(),
    (() => { const text = el('span', 'mix-how', how); text.lang = 'en'; return text; })(),
    el('span', 'row-go', '›')));
  if (!rows.length) return false;
  const box = el('section', 'word-mixups');
  box.append(...rows);
  sheet.append(label('まちがえやすい言葉', 'easily confused with', 'mixups'), box);
  return true;
}

export function renderWordsBuiltOn(sheet, word, reading, node) {
  const { el } = requireWordGuideHost();
  const rows = wordsBuiltOn(word, reading);
  if (!rows.length) return false;
  const box = el('section', 'word-built');
  for (const row of rows) {
    const form = el('span', 'built-word', row.word);
    form.lang = 'ja';
    const read = el('span', 'built-read', row.reading);
    read.lang = 'ja';
    box.append(wordDoor('built-row', row, node, form, read, el('span', 'built-gloss', row.gloss)));
  }
  sheet.append(label(`「${word}」を使う言葉`, `longer words with ${word}`, 'built'), box);
  return true;
}

export function wordGuideCredit() {
  const { el, tx } = requireWordGuideHost();
  const line = el('p', 'dictionary-credit', tx('使い方・言いまわし・言葉のちがいの説明は、AIがBunkiのために書いたものです。専門家の確認は受けていません。',
    'How it is used, the phrases and the notes on similar words were written for Bunki by AI. No teacher has checked them.'));
  line.dataset.guideCredit = '';
  return line;
}
