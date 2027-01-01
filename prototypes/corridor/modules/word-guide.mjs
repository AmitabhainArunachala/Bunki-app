/* The part of a word's page that says how the word is used: a short note, the phrases it is usually met in, the words it
 * is confused with and how they differ, and the longer words built on it. The notes, phrases and differences were written
 * for Bunki by a language model and say so in the page's Sources; each belongs to one spelling AND one reading, so
 * 市場 いちば never shows 市場 しじょう's.
 *
 * Strict zero-import leaf: receives corridor helpers and dictionary.mjs's exampleFnv through configureWordGuideHost()
 * so word-guide.mjs introduces zero module-graph cycles. */

// Reading notes belong to the passage. They do not supply an identity or an
// answer to the quick dictionary, search, practice or the learner's cards.
// A row is selected by exact spelling + reading, then part of speech.
// b = Bunki readings only, * = any catalog source below. Some fragments also
// require their immediate neighbor(s), e.g. 大理 is only explained in 大理石.
const READING_SOURCES = new Set([
  'ja.wikinews', 'ja.wikipedia', 'globalvoices-ja', 'jp.globalvoices.org', 'aozorabunko-clean',
  'bunki-original', 'bunki-v11-historical', 'bunki-v11-reading-catalog', 'bunki-wp9b-reading-catalog', 'bunki-original-reading-catalog',
  'env.go.jp', 'kantei.go.jp', 'mhlw.go.jp', 'mext.go.jp', 'mext.go.jp/sports', 'gov-online.go.jp',
]);

const ARTICLE_READING_NOTES = new Map([
  ["％ ぱーせんと", ["名詞", "percent", "全体を百としたときの割合。", "Read ％ as パーセント. For example, 6％ means six out of every hundred.", "割合", "*"]],
  ["神々 かみがみ", ["名詞", "gods", "多くの神。々は前の字を繰り返す印。", "The second 神 sounds like がみ. The mark 々 repeats 神.", "神", "*"]],
  ["造化 ぞうか", ["名詞", "creation", "天地や万物が生まれること。", "In 造化三神, this names the coming into being of the world.", "創造", "b"]],
  ["神名 しんめい", ["名詞", "a deity’s name", "神の名前。", "神 names the deity and 名 means “name.” Here the whole word is read しんめい.", "名前", "b"]],
  ["國學 こくがく", ["名詞", "Kokugaku", "國と學は、国と学の旧字体。", "Here 國學 is part of 國學院大學, Kokugakuin University. In modern forms the first two characters are 国学.", "大学", "*", "", "院"]],
  ["独神 ひとりがみ", ["名詞", "a solitary deity", "対にならず、一柱で現れる神。", "The text contrasts a deity who appears alone with gods who appear as a pair.", "一人", "b"]],
  ["産霊 むすひ", ["名詞", "life-giving power", "命が生まれ、育つ力。ここでは「むすひ」と読む。", "The Ise film uses musuhi for the power that brings life into being. Notice the living things and the work of human hands.", "生命", "b"]],
  ["編纂 へんさん", ["名詞", "compilation", "資料を集め、選び、一つの書物にまとめること。", "Compiling a book means deciding which accounts to include and how to arrange them.", "集める", "*"]],
  ["ムスヒ ", ["名詞", "musuhi", "ものを生み出す働きを表す言葉。", "Here the sound musuhi points to the power of creation. The same element also occurs in the names of deities.", "産む", "b"]],
  ["初発 しょはつ", ["名詞", "the very beginning", "天地初発は、天と地が初めて現れた時。", "In 天地初発, the word points to the moment heaven and earth first appeared.", "最初", "b", "天地"]],
  ["手仕事 てしごと", ["名詞", "work done by hand", "自分の手で物を作る仕事。", "Look for what the hands are doing, such as joining, shaping or weaving.", "手", "*"]],
  ["所作 しょさ", ["名詞", "gesture", "体の動かし方や、ふるまい。", "A gesture can be a small movement of the hands or a whole sequence of ritual movements.", "動作", "*"]],
  ["弁才 べんざい", ["名詞", "eloquence", "ことばを巧みに使う才能。", "In the name 弁才天, 才 points to skill with words. Compare the 財 in 弁財天, which suggests wealth.", "才能", "b", "", "天"]],
  ["エリ えり", ["名詞", "Eri", "この話に登場する人の名前。", "Eri is a character in this story. Her name marks who is speaking.", "名前", "b"]],
  ["AI ", ["名詞", "artificial intelligence", "エーアイ。人工知能のこと。", "The abbreviation is also used in Japanese. In 生成AI, 生成 tells you the system generates things such as text or images.", "知能", "*"]],
  ["YouTube ", ["名詞", "YouTube", "ユーチューブ。動画を公開したり見たりするサービス。", "This is the name of a video platform. Look for the title or channel next to it.", "映像", "*"]],
  ["原初 げんしょ", ["名詞", "the earliest stage", "物事が始まったばかりのころ。", "The word takes the reader back to the very beginning, before later changes.", "始め", "*"]],
  ["アメノミナカヌシ ", ["名詞", "Ame-no-Minakanushi", "『古事記』の初めに現れる神の名。", "The name 天之御中主神 is written here in katakana so you can follow the sound.", "神", "b"]],
  ["IMF ", ["名詞", "IMF", "国際通貨基金の略称。", "Look for 国際通貨基金. The initials stand for the International Monetary Fund.", "国際", "*"]],
  ["書紀 しょき", ["名詞", "Nihon Shoki", "『日本書紀』という歴史書の題名の一部。", "These two characters complete the title 日本書紀, often translated as Chronicles of Japan.", "歴史", "b", "日本"]],
  ["祭祀 さいし", ["名詞", "religious rites", "神や祖先をまつる儀式。", "The word refers to the rites people perform, such as making offerings.", "儀式", "*"]],
  ["思い出せる おもいだせる", ["動詞", "can recall", "「思い出す」の可能の形。", "Compare 思い出す, “to remember,” with 思い出せる, “to be able to recall.”", "思い出す", "*"]],
  ["支え ささえ", ["名詞", "support", "倒れたり、くじけたりしないように助けるもの。", "Something that holds you up, including a person who helps you keep going.", "支える", "*"]],
  ["ジャイナ じゃいな", ["名詞", "Jain", "ジャイナ教はインドで生まれた宗教。", "In ジャイナ教, 教 signals the name of a religion, Jainism.", "宗教", "b", "", "教"]],
  ["ネオコグニトロン ", ["名詞", "neocognitron", "図形の特徴を見分ける仕組みの名前。", "This is the name of the model in the article. Its layers pick out features of an image.", "図形", "b"]],
  ["菩提 ぼだい", ["名詞", "Bodhi", "ここでは、僧の名「菩提僊那」の一部。", "Here the characters begin the name of the monk Bodhisena. Read the whole name together.", "僧", "b", "", "僊那"]],
  ["読める よめる", ["動詞", "can read", "「読む」の可能の形。", "Compare 漢字を読む, “read kanji,” with 漢字が読める, “can read kanji.”", "読む", "*"]],
  ["開眼 かいげん", ["名詞", "eye-opening rite", "仏像に目を入れる儀式。", "In 開眼供養, read 開眼 as かいげん. The eyes of a Buddhist image are ceremonially painted in.", "儀式", "b"]],
  ["NHK ", ["名詞", "NHK", "日本放送協会の略称。", "This is the abbreviation for Japan’s public broadcaster.", "放送", "*"]],
  ["古く ふるく", ["名詞", "long ago", "「古くから」で、ずっと昔から。", "In 古くから, から marks how far back the practice goes.", "昔", "*", "", "から"]],
  ["まとまり まとまり", ["名詞", "unity", "別々のものが一つにまとまること。", "The pieces hold together as a whole. A group of people can have this quality too.", "一つ", "b"]],
  ["選べる えらべる", ["動詞", "can choose", "「選ぶ」の可能の形。", "Compare 選ぶ, “choose,” with 選べる, “have the option of choosing.”", "選ぶ", "*"]],
  ["TOPIX ", ["名詞", "Tokyo stock index", "トピックス。東証株価指数のこと。", "TOPIX is short for Tokyo Stock Price Index. The article uses it to track changes across many stocks.", "株価", "*"]],
  ["社殿 しゃでん", ["名詞", "shrine buildings", "神社の建物。", "Here 社 means a shrine. 社殿 can refer to the buildings of the shrine as a group.", "神社", "*"]],
  ["ひもとく ひもとく", ["動詞", "to open and read", "本を開いて読むこと。調べて明らかにする意味にもなる。", "With a subject such as 古代史, this means exploring it by reading the sources.", "調べる", "b"]],
  ["万物 ばんぶつ", ["名詞", "all things", "この世にある、すべてのもの。", "万 suggests a vast number. The whole word means everything that exists.", "世界", "*"]],
  ["上巻 じょうかん", ["名詞", "first volume", "上下、または上中下に分けた本の最初の巻。", "上 marks the first volume in a set of two or three.", "本", "*"]],
  ["下巻 げかん", ["名詞", "last volume", "上下、または上中下に分けた本の最後の巻。", "下 marks the final volume in a set of two or three.", "最後", "*"]],
  ["中巻 ちゅうかん", ["名詞", "middle volume", "上中下の三巻に分けた本の二番目の巻。", "The volume between 上巻 and 下巻 in a three-volume work.", "真ん中", "*"]],
  ["主神 ぬしのかみ", ["名詞", "part of a deity’s name", "「大国主神」という神名の後半。", "Read 大国主神 together as おおくにぬしのかみ. The last part of the name refers to the deity.", "神", "b", "大国"]],
  ["余白 よはく", ["名詞", "blank space", "紙に何も書かれていない部分。", "A notebook’s margin or the space left between notes can both be 余白.", "空間", "*"]],
  ["出陳 しゅっちん", ["名詞", "putting on display", "展覧会などに品物を出して並べること。", "Museums use 出陳される to say that an object goes on display.", "展示", "*"]],
  ["子音 しいん", ["名詞", "consonant", "「か」の最初の音など、母音と組み合わせる音。", "In か, the k sound is the consonant and the a sound is the vowel.", "音", "*"]],
  ["帝紀 ていき", ["名詞", "imperial genealogies", "天皇の系譜を記したもの。", "The account distinguishes records of imperial succession from stories handed down over time.", "天皇", "b"]],
  ["異伝 いでん", ["名詞", "a different account", "同じ出来事について、別の形で伝わった話。", "The same story can survive in more than one version. 異 points to the difference.", "違い", "*"]],
  ["縷 る", ["名詞", "thread", "ここでは、筆に結びつけた長い糸。", "In this account the participants hold a thread tied to the brush.", "糸", "b"]],
  ["被験 ひけん", ["名詞", "taking part in a test", "被験者は、実験に参加して調べられる人。", "In 被験者, 者 is the person taking part in the experiment.", "実験", "*", "", "者"]],
  ["誦習 しょうしゅう", ["名詞", "learning by reciting", "声に出して繰り返し、覚えること。", "The learner says the words aloud over and over until they can recite them from memory.", "覚える", "b"]],
  ["量子 りょうし", ["名詞", "quantum", "エネルギーなどの、ひとまとまりの単位。", "A quantum is a discrete unit of a quantity such as energy. Look for the same word in 量子論, “quantum theory.”", "物理", "*"]],
  ["阿礼 あれ", ["名詞", "Are", "稗田阿礼という人の名。", "Here あれ is part of the personal name Hieda no Are. Look for the person who recites the accounts.", "名前", "b"]],
  ["類比 るいひ", ["名詞", "analogy", "似ている点をもとに、二つのものを比べること。", "An analogy uses something familiar to explain another idea that resembles it.", "比べる", "*"]],
  ["おかげ おかげ", ["名詞", "thanks to", "よい結果をもたらした人やものを指す。", "For example, 友達のおかげで gives a friend credit for the result.", "感謝", "b"]],
  ["CPU ", ["名詞", "processor", "コンピューターの中央処理装置。", "The CPU carries out the instructions in a program. The initials stand for central processing unit.", "処理", "*"]],
  ["作れる つくれる", ["動詞", "can make", "「作る」の可能の形。", "Compare 作る, “make,” with 作れる, “can make.”", "作る", "*"]],
  ["既知 きち", ["名詞", "already known", "すでに知っていること。", "既 means “already.” Compare 既知 with 未知, something still unknown.", "知る", "*"]],
  ["現存 げんそん", ["名詞", "still in existence", "昔から今まで残っていること。", "現存する describes something that has survived to the present day.", "残る", "*"]],
  ["想起 そうき", ["名詞", "recall", "覚えていたことを思い出すこと。", "This is the act of bringing something back to mind. In everyday speech you can say 思い出す.", "思い出す", "*"]],
  ["僧正 そうじょう", ["名詞", "senior monk", "僧に与えられる高い位。", "The title marks a high rank in the Buddhist clergy.", "僧", "*"]],
  ["開闢 かいびゃく", ["名詞", "the beginning", "天地開闢は、天と地が初めてできること。", "The phrase 天地開闢 describes the beginning of the world.", "世界", "*", "天地"]],
  ["FEEL ", ["名詞", "Feel Jingu", "「神宮を感じる」という映像シリーズの題名の一部。", "FEEL and JINGU belong together in the title of the Ise film series.", "感じる", "b", "", "JINGU"]],
  ["GPU ", ["名詞", "graphics processor", "画像処理などに使われる装置。", "A graphics processing unit can do many calculations in parallel. That also makes it useful for AI.", "計算", "*"]],
  ["JINGU ", ["名詞", "Jingu", "ここでは「神宮」をローマ字で表している。", "The word in the film title is 神宮, read じんぐう. Here it refers to Ise Jingu.", "神宮", "b", "FEEL"]],
  ["クラミドモナス くらみどもなす", ["名詞", "Chlamydomonas", "一つの細胞でできた藻の仲間。", "The article follows a tiny single-celled alga that swims toward light.", "細胞", "b"]],
  ["ゲリュオン げりゅおん", ["名詞", "Geryon", "ギリシア神話に登場する怪物の名。", "This is the name of the figure from Greek myth that the story reimagines.", "物語", "b"]],
  ["ベーダ べーだ", ["名詞", "Veda", "『リグ・ベーダ』という古代インドの文献名の一部。", "The characters spell out the final part of Rig Veda, the title of an ancient text.", "文献", "b"]],
  ["仏哲 ぶってつ", ["名詞", "Buttetsu", "この文章に登場する僧の名前。", "Here the two characters form the name of a monk.", "僧", "b"]],
  ["切り替わり きりかわり", ["名詞", "a shift", "一つの状態から別の状態に変わること。", "Look for the two things the text moves between, such as a song and prose.", "変化", "*"]],
  ["天孫 てんそん", ["名詞", "heavenly descendant", "天の神の子孫。", "In 天孫降臨, this is the descendant who comes down from the heavens.", "子孫", "b"]],
  ["天引き てんびき", ["名詞", "deduction at source", "給料などを受け取る前に、一定の額を引くこと。", "The money is taken out before the person receives the rest of their pay.", "給料", "*"]],
  ["弁財 べんざい", ["名詞", "part of 弁財天", "「弁財天」の財は、財産を表す字。", "This spelling of Benzaiten uses 財, wealth. Compare the 才 for talent in 弁才天.", "財産", "b", "", "天"]],
  ["撰 せん", ["名詞", "selection", "撰録は、資料を選んで書き記すこと。", "Here 撰 means to select and 録 means to record.", "選ぶ", "b", "", "録"]],
  ["旧辞 きゅうじ", ["名詞", "ancient accounts", "古くから語り伝えられた話。", "Here the text is referring to old accounts passed down through generations.", "昔", "b"]],
  ["木肌 きはだ", ["名詞", "surface of wood", "木の表面の色や手触り。", "Think of the color, grain or feel of wood that you can see in a close-up.", "表面", "*"]],
  ["正倉 しょうそう", ["名詞", "part of 正倉院", "「正倉院」は、奈良にある宝物の収蔵庫の名。", "The word continues with 院 to form Shōsōin, the name of the treasure house in Nara.", "倉庫", "b", "", "院"]],
  ["正倉院展 しょうそういんてん", ["名詞", "Shōsōin exhibition", "正倉院の宝物を公開する展覧会。", "The final 展 is short for 展覧会, an exhibition.", "展覧会", "b"]],
  ["水差し みずさし", ["名詞", "water pitcher", "水を入れ、注ぐための器。", "A vessel used to hold water and pour it into another container.", "水", "*"]],
  ["王権 おうけん", ["名詞", "royal authority", "王が国を治める権力。", "王 means ruler and 権 points to the power to govern.", "権力", "*"]],
  ["皇統 こうとう", ["名詞", "imperial lineage", "天皇の家系。", "The line of descent that connects one generation of the imperial family to the next.", "天皇", "b"]],
  ["神仏 しんぶつ", ["名詞", "gods and Buddhas", "神と仏を合わせていう言葉。", "The two characters bring gods and Buddhas together in a single expression.", "神", "*"]],
  ["神格 しんかく", ["名詞", "divine character", "神としての性質や位置づけ。", "The word can describe what kind of deity a figure is and the role it plays.", "性質", "b"]],
  ["筆録 ひつろく", ["名詞", "putting into writing", "聞いたことなどを書き記すこと。", "The speaker tells the story and someone else writes it down.", "記録", "*"]],
  ["線形 せんけい", ["名詞", "linear", "「非線形」の非は、打ち消しを表す。", "The prefix 非 reverses the meaning. 非線形 means “nonlinear.”", "線", "b", "非"]],
  ["編み直す あみなおす", ["動詞", "to weave anew", "すでにあるものを、もう一度組み立て直すこと。", "With 意味, the image of weaving suggests putting a meaning together again in a new way.", "編む", "b"]],
  ["置ける おける", ["動詞", "can place", "「置く」の可能の形。", "Used of two ideas, 一緒に置ける means they can be considered side by side.", "置く", "b"]],
  ["聞ける きける", ["動詞", "can hear or listen", "「聞く」の可能の形。", "The meaning depends on whether someone is able to hear a sound or listen to a person.", "聞く", "*"]],
  ["記紀 きき", ["名詞", "Kojiki and Nihon Shoki", "『古事記』と『日本書紀』をまとめた呼び名。", "The abbreviation takes 記 from the first title and 紀 from the second.", "歴史", "b"]],
  ["訳語 やくご", ["名詞", "translation of a word", "ある言葉の訳として使う、別の言語の言葉。", "A particular word chosen to express the original in another language.", "翻訳", "*"]],
  ["語感 ごかん", ["名詞", "feel of a word", "言葉から受ける微妙な印象。", "Two words may share a translation but feel different in use.", "印象", "*"]],
  ["読み手 よみて", ["名詞", "reader", "文章を読む人。", "Here 手 identifies the person doing the action. Compare 書き手, the writer.", "読む", "*"]],
  ["読解 どっかい", ["名詞", "reading comprehension", "文章を読み、意味を理解すること。", "The skill of making sense of what you read.", "理解", "*"]],
  ["諸説 しょせつ", ["名詞", "several theories", "いろいろな説。", "諸説がある tells you that people have offered several explanations.", "考え", "*"]],
  ["鏡像 きょうぞう", ["名詞", "mirror image", "鏡に映ったように、左右が逆になった像。", "Think of the relation between a hand and its reflection in a mirror.", "鏡", "*"]],
  ["降臨 こうりん", ["名詞", "divine descent", "神が天から地上に降りること。", "In 天孫降臨, the last two characters name the act of descending from heaven.", "降りる", "b"]],
  ["音図 おんず", ["名詞", "sound chart", "五十音図は、かなを行と段に並べた表。", "The word completes 五十音図, the chart that arranges kana in rows and columns.", "図表", "b", "五十"]],
  ["おおむね おおむね", ["名詞", "roughly", "細かい違いを除いて、大体のところ。", "Use this for an estimate or an overall tendency. It is common in reports.", "大体", "*"]],
  ["知見 ちけん", ["名詞", "findings", "調査や経験から得た知識。", "A report uses 知見 for what people have learned through observation or research.", "知識", "*"]],
  ["仏典 ぶってん", ["名詞", "Buddhist scripture", "仏教の教えを記した書物。", "The character 典 here points to an authoritative text.", "仏教", "*"]],
  ["縁日 えんにち", ["名詞", "temple or shrine fair", "神仏と縁のある日。その日に立つ市もいう。", "The day has a special connection with a deity or Buddha. The word also names the fair held that day.", "祭り", "*"]],
  ["GDP ", ["名詞", "gross domestic product", "国内総生産の略称。", "Look for 国内総生産, the value of goods and services produced within a country over a period.", "生産", "*"]],
  ["ゆかり ゆかり", ["名詞", "connection", "人や場所とのつながり。", "In a phrase like 作者ゆかりの地, the place has a personal connection to the author.", "関係", "*"]],
  ["元手 もとで", ["名詞", "starting capital", "何かを始めるために用意するお金。", "This is the money put to work at the start of a venture.", "資金", "*"]],
  ["労苦 ろうく", ["名詞", "hard work", "心や体を使って苦労すること。", "The word draws attention to the effort and hardship behind the work.", "苦労", "*"]],
  ["ねぎらう ねぎらう", ["動詞", "to thank for hard work", "相手の苦労に感謝し、いたわること。", "You recognize the effort someone has made and express appreciation for it.", "感謝", "*"]],
  ["保てる たもてる", ["動詞", "can maintain", "「保つ」の可能の形。", "Use it for being able to keep something in a certain state.", "保つ", "*"]],
  ["原著 げんちょ", ["名詞", "original work", "翻訳などのもとになった著作。", "When a translation is discussed, 原著 means the work in the language it was written in.", "翻訳", "b"]],
  ["参詣 さんけい", ["名詞", "worship visit", "神社や寺にお参りに行くこと。", "A visit to a shrine or temple to pay respects.", "参拝", "*"]],
  ["拮抗 きっこう", ["名詞", "evenly matched", "力がほぼ同じで、つり合っていること。", "Use 拮抗する when two sides are so close in strength that neither has a clear advantage.", "力", "*"]],
  ["独力 どくりょく", ["名詞", "one’s own efforts", "人の助けを借りずに、自分の力ですること。", "独力で means accomplishing something on one’s own.", "自分", "*"]],
  ["祠 ほこら", ["名詞", "small shrine", "神をまつる小さな建物。", "Think of a small structure at the roadside or in the woods where people honor a deity.", "神社", "b"]],
  ["聞き分ける ききわける", ["動詞", "to tell sounds apart", "耳で聞いて違いを見分けること。", "聞く and 分ける come together when you distinguish sounds by ear.", "聞く", "b"]],
  ["脚注 きゃくちゅう", ["名詞", "footnote", "ページの下に添える説明。", "Look at the foot of the page for the extra information.", "説明", "*"]],
  ["買える かえる", ["動詞", "can buy", "「買う」の可能の形。", "切符が買える means that it is possible to buy a ticket.", "買う", "*"]],
  ["邦題 ほうだい", ["名詞", "Japanese title", "外国の作品につけられた日本語の題名。", "A book or film may have a different title when it appears in Japanese.", "題名", "*"]],
  ["ムスビ むすび", ["名詞", "musubi", "「ムスヒ」のヒが濁った読み方。", "The final sound changes from hi to bi. The passage is discussing two ways to pronounce the same element.", "発音", "b"]],
  ["両書 りょうしょ", ["名詞", "both books", "前に挙げた二つの書物。", "両 refers back to the two works the author has just named.", "両方", "*"]],
  ["並び順 ならびじゅん", ["名詞", "sequence", "物がどの順番に並んでいるか。", "The focus is on which item comes first, next or last.", "順番", "*"]],
  ["俯瞰 ふかん", ["名詞", "bird’s-eye view", "高い所から全体を見渡すこと。", "It can mean looking down from above or stepping back to see the whole subject.", "全体", "*"]],
  ["写本 しゃほん", ["名詞", "manuscript copy", "書物を手で書き写したもの。", "A handwritten copy of a text may preserve a different wording from another copy.", "写す", "*"]],
  ["創世 そうせい", ["名詞", "creation of the world", "世界をつくること。", "In an account of origins, 世 refers to the world being brought into being.", "世界", "*"]],
  ["口伝 くでん", ["名詞", "oral transmission", "人から人へ、ことばで教え伝えること。", "A teaching or skill passes directly from one person to another by word of mouth.", "伝える", "*"]],
  ["口承 こうしょう", ["名詞", "oral tradition", "話や歌を、語ったり歌ったりして伝えること。", "A story or song lives on as people perform it for the next generation.", "物語", "*"]],
  ["句点 くてん", ["名詞", "full stop", "文の終わりにつける「。」のこと。", "The small circle 。 marks the end of a Japanese sentence.", "文章", "*"]],
  ["同義 どうぎ", ["名詞", "same meaning", "意味が同じであること。", "Two expressions can have the same meaning even when their wording differs.", "意味", "*"]],
  ["含意 がんい", ["名詞", "implication", "はっきりと言わずに含ませた意味。", "The reader works out what the words suggest beyond what they say directly.", "意味", "*"]],
  ["国譲り くにゆずり", ["名詞", "yielding the land", "神話で、国を治める権利を譲ること。", "In this story, authority over the land passes from one deity to another.", "譲る", "b"]],
  ["学べる まなべる", ["動詞", "can learn", "「学ぶ」の可能の形。", "Use this when something gives you the opportunity to learn.", "学ぶ", "*"]],
  ["律令 りつりょう", ["名詞", "codes of law", "古代の国の仕組みを定めた法律。", "律 deals with penalties and 令 with rules for governing.", "法律", "b"]],
  ["捧げもの ささげもの", ["名詞", "offering", "敬意や感謝をこめて贈るもの。ここでは曲の題名の一部。", "A gift or tribute. Here 音楽の捧げもの is the title of Bach’s Musical Offering.", "贈り物", "b"]],
  ["暗唱 あんしょう", ["名詞", "reciting from memory", "文章などを覚えて、見ずに声に出すこと。", "暗唱する means saying the words aloud from memory.", "覚える", "*"]],
  ["書ける かける", ["動詞", "can write", "「書く」の可能の形。", "読める and 書ける distinguish being able to read something from being able to write it.", "書く", "*"]],
  ["木の間 このま", ["名詞", "gap between trees", "木と木のあいだ。", "The reading is このま. Think of a view glimpsed between trees.", "木", "*"]],
  ["木漏れ日 こもれび", ["名詞", "sunlight through leaves", "木の葉のすき間から差し込む日の光。", "The light filters through gaps in the leaves and makes patches of sun below.", "光", "*"]],
  ["欠落 けつらく", ["名詞", "a missing part", "あるはずの一部が抜けていること。", "In a text, this can mean a passage or detail that is missing.", "欠ける", "*"]],
  ["正史 せいし", ["名詞", "official history", "国などが正式にまとめた歴史書。", "An account of the past compiled under official authority.", "歴史", "*"]],
  ["歩幅 ほはば", ["名詞", "length of a step", "一歩で進む距離。", "歩幅を合わせる can mean adjusting your steps so you can walk together.", "歩く", "*"]],
  ["清音 せいおん", ["名詞", "unmarked kana sound", "濁点や半濁点をつけない仮名の音。", "Compare ひ with び and ぴ. The plain ひ is the 清音.", "音", "b"]],
  ["湧き水 わきみず", ["名詞", "spring water", "地面から自然に出てくる水。", "The water rises from the ground on its own.", "水", "*"]],
  ["無音 むおん", ["名詞", "silence", "音がまったくしないこと。", "無 means there is none of something. Here there is no sound.", "音", "*"]],
  ["画角 がかく", ["名詞", "angle of view", "カメラに写る範囲を角度で表したもの。", "A wider angle of view fits more of the scene into the frame.", "映像", "*"]],
  ["異同 いどう", ["名詞", "textual variations", "二つ以上のものを比べたときの違いや共通点。", "When comparing versions of a text, look at where they differ and where they agree.", "比べる", "*"]],
  ["百分率 ひゃくぶんりつ", ["名詞", "percentage", "全体を百として表す割合。", "A percentage tells you how many parts there are in a hundred.", "割合", "*"]],
  ["直訳 ちょくやく", ["名詞", "literal translation", "もとの文の言葉や形に沿って訳すこと。", "A literal translation stays close to the words and structure of the original.", "翻訳", "*"]],
  ["神代 かみよ", ["名詞", "age of the gods", "神々の時代。ここでは「かみよ」と読む。", "The word refers to the age of the gods. The same spelling can also be read じんだい.", "時代", "b"]],
  ["神代 じんだい", ["名詞", "age of the gods", "神々の時代。ここでは「じんだい」と読む。", "The word refers to the age of the gods. The same spelling can also be read かみよ.", "時代", "b"]],
  ["筋立て すじだて", ["名詞", "plot structure", "物語の出来事の組み立て方。", "Notice how the events of the story are arranged and connected.", "物語", "*"]],
  ["見世物 みせもの", ["名詞", "spectacle", "人に見せて楽しませるもの。", "It can also suggest that something has been put on display for other people’s curiosity.", "見せる", "*"]],
  ["言葉遊び ことばあそび", ["名詞", "wordplay", "言葉の音や意味を使った遊び。", "A joke may depend on one sound having two different meanings.", "言葉", "*"]],
  ["語法 ごほう", ["名詞", "word usage", "語をどのように使うかという決まり。", "Look at how a word fits with the words and particles around it.", "使い方", "*"]],
  ["読み取る よみとる", ["動詞", "to read or extract", "文や画像などから、意味や情報をつかむこと。", "The object can be an image as well as a text. A computer can read information from a picture.", "読む", "*"]],
  ["読み取れる よみとれる", ["動詞", "can be inferred", "読んで意味や気持ちがわかること。", "The phrasing suggests that the interpretation is supported by what is on the page.", "読む", "b"]],
  ["読み直す よみなおす", ["動詞", "to reread", "もう一度読むこと。", "The second verb 直す adds the idea of doing the action again.", "読む", "*"]],
  ["財宝 ざいほう", ["名詞", "treasure", "金銀や宝石など、価値の高いもの。", "The word brings together the ideas of wealth and precious objects.", "宝", "*"]],
  ["遠景 えんけい", ["名詞", "distant view", "遠くに見える景色。", "In a photograph or film, this is the part of the scene far from the viewer.", "景色", "*"]],
  ["邦訳 ほうやく", ["名詞", "Japanese translation", "外国語の作品を日本語に訳したもの。", "The translation is into Japanese. The title alone is called the 邦題.", "翻訳", "*"]],
  ["黙読 もくどく", ["名詞", "silent reading", "声を出さずに読むこと。", "黙 means keeping silent. Compare 音読, reading aloud.", "読む", "*"]],
]);

// Only the printed forms met in the articles qualify. Each form names its
// dictionary reading, then tests the adjacent text in order. The first match
// wins, so おはようございます is explained before the general polite ending.
const ARTICLE_FORM_NOTES = new Map([
  ["ござる ござい ござい", ["動詞", "ござる", [
    ["おはよう", "ます", "good morning", "「おはようございます」は「おはよう」の丁寧な言い方。", "おはよう means “good morning.” Add ございます when greeting a teacher or someone you don’t know well.", "おはよう"],
    ["ありがとう", "ます", "thank you", "「ありがとうございます」は、ていねいに感謝を伝えるあいさつ。", "The whole phrase means “thank you.” ございます makes the thanks more polite.", "ありがとう"],
    ["有難う", "ます", "thank you", "「ありがとうございます」は、ていねいに感謝を伝えるあいさつ。", "The whole phrase means “thank you.” ございます makes the thanks more polite.", "ありがとう"],
    ["有り難う", "ます", "thank you", "「ありがとうございます」は、ていねいに感謝を伝えるあいさつ。", "The whole phrase means “thank you.” ございます makes the thanks more polite.", "ありがとう"],
    ["ありがとう", "ました", "thank you", "「ありがとうございました」は、してもらったことにお礼を言う表現。", "ありがとうございました thanks someone for something they’ve already done.", "ありがとう"],
    ["おめでとう", "ます", "congratulations", "「おめでとう」に続けて、祝う気持ちをていねいに伝える。", "おめでとう carries the congratulations. The ending makes the greeting more formal.", "おめでとう"],
    ["おめでとう", "ました", "congratulations", "「おめでとう」に続けて、祝う気持ちをていねいに伝える。", "おめでとう carries the congratulations. The ending makes the greeting more formal.", "おめでとう"],
    ["申し訳", "ません", "I’m very sorry", "「申し訳ございません」は「申し訳ありません」よりも改まったおわび。", "申し訳ございません is a formal apology. Compare the more familiar すみません.", "申し訳ない"],
    ["で", "ます", "formal statement", "「でございます」は「です」の改まった言い方。", "Here でございます does the work of です. It gives the sentence a formal or courteous tone.", "でございます"],
    ["で", "ましょう", "probably", "「でございましょう」は「でしょう」を改まって言う形。", "Read でございましょう as a very polite でしょう. The speaker is making a guess.", "でございます"],
    ["で", "ました", "was", "「でございました」は「でした」の改まった言い方。", "でございました is a formal way to end a statement about the past, much like でした.", "でございます"],
    ["では", "ませんか", "isn’t that so?", "「ではございませんか」は、ここでは驚きや強い気持ちを込めて事実を示す言い方。「じゃあ」は「では」の話し言葉。", "Here the question ending ではございませんか draws attention to what actually happened. Compare “didn’t they!” or “isn’t it!”", "でございます"],
    ["じゃあ", "ませんか", "isn’t that so?", "「ではございませんか」は、ここでは驚きや強い気持ちを込めて事実を示す言い方。「じゃあ」は「では」の話し言葉。", "Here the question ending ではございませんか draws attention to what actually happened. Compare “didn’t they!” or “isn’t it!”", "でございます"],
    ["と云ったら", "ません", "beyond words", "「〜と云ったらございません」は、言葉では表せないほどだという強調。今の「〜といったらない」に当たる。", "The whole phrase と云ったらございません emphasizes how intense the feeling is. Compare といったらない, “incredibly.”", "ございます"],
    ["相違", "ません", "without a doubt", "「〜に相違ございません」は「〜に違いありません」の改まった言い方。", "Read に相違ございません together. The speaker is certain. Compare に違いありません.", "ございます"],
    ["では", "ません", "polite negative", "「ではございません」は「ではありません」をさらに丁寧に言う形。「じゃあ」は「では」の話し言葉。", "ではございません is a formal negative. In conversation では can sound like じゃあ.", "でございます"],
    ["じゃあ", "ません", "polite negative", "「ではございません」は「ではありません」をさらに丁寧に言う形。「じゃあ」は「では」の話し言葉。", "ではございません is a formal negative. In conversation では can sound like じゃあ.", "でございます"],
    ["仕方が", "ません", "it can’t be helped", "「仕方がございません」は「仕方がない」の丁寧な言い方。", "仕方がございません is a polite way of saying there’s nothing to be done about it.", "仕方がない"],
    ["", "ません", "polite negative", "「ございません」は「ありません」をさらに丁寧に言う形。", "Read ございません as a more formal ありません. The ending ません makes it negative.", "ございます"],
    ["早う", "ました", "it was early", "「早うございました」は「早かったです」を丁寧に言う昔の表現。", "早うございました is an older, polite form of 早かったです. The timing is early.", "早い"],
    ["よう", "ます", "it’s all right", "「ようございます」は「よいです」の丁寧な言い方。", "ようございます is a courteous way to say よいです. After ても, it gives permission.", "良い"],
    ["合わせて", "ます", "has been set", "「合わせてございます」は「合わせてあります」を丁寧に言う形。", "合わせてございます means that someone has already set it to match. Compare 合わせてあります.", "ございます"],
    ["", "ます", "polite ending", "「ございます」は「あります」などを改まって言うときに使う。", "ございます adds formality. For instance, 時間がございます is a more polite way to say 時間があります.", "ございます"],
  ]]],
  ["ござる ござり ござり", ["動詞", "ござる", [
    ["で", "ます", "formal statement", "「でござります」は古い言い方で、今の「でございます」に当たる。", "The older ending でござります corresponds to でございます in modern Japanese.", "でございます"],
  ]]],
  ["つなげる つなげ つなげ", ["動詞", "つなげる", [
    ["", "", "to connect or lead to", "二つのものを結ぶ。結果を表す語に「に」を付けて、そこへ結び付けることも言う。", "AをBにつなげる connects A to B. B can also be a result someone hopes to achieve.", "つなぐ"],
  ]]],
  ["つなげる つなげる つなげる", ["動詞", "つなげる", [
    ["", "", "to connect or lead to", "二つのものを結ぶ。結果を表す語に「に」を付けて、そこへ結び付けることも言う。", "AをBにつなげる connects A to B. B can also be a result someone hopes to achieve.", "つなぐ"],
  ]]],
  ["読める 読め よめ", ["動詞", "よめる", [
    ["", "ない", "can’t read", "「読めない」は「読める」の否定で、読むことができないという意味。", "読める means “can read.” Here 読めない means the reader can’t read or interpret something.", "読む"],
    ["", "なかった", "couldn’t read", "「読めなかった」は「読めない」の過去の形。", "Compare 読める, “can read,” with 読めなかった, “couldn’t read.” With しか, English often uses “could only read.”", "読む"],
    ["", "た", "could read", "「読めた」は「読める」の過去の形。", "読めた is the past of 読める. It says someone was able to read something.", "読む"],
    ["", "ても", "even if one can read", "「読めても」は、読むことができるとしても、という意味。", "ても adds “even if” to 読める. Being able to read the characters may still leave something unclear.", "読む"],
  ]]],
  ["際する 際し さいし", ["動詞", "さいする", [
    ["に", "", "on the occasion of", "「〜に際し」は、何かをするときや出来事が起こるときに使う改まった言い方。", "に際し and に際して introduce the occasion for an action. In everyday speech, とき often works.", "際"],
  ]]],
  ["欠かせる 欠かせ かかせ", ["動詞", "かかせる", [
    ["", "ない", "essential", "「欠かせない」は、なくては困るほど大切なこと。", "欠かせない describes something you can’t do without. The negative ending helps express how necessary it is.", "必要"],
  ]]],
  ["書き写す 書き写し かきうつし", ["動詞", "かきうつす", [
    ["", "", "to copy out", "元の文章を見て、同じように書く。", "書き写す means copying a text by writing it out. 写す supplies the idea of making a copy.", "写す"],
  ]]],
  ["書き写す 書き写さ かきうつさ", ["動詞", "かきうつす", [
    ["", "れ", "to be copied out", "「書き写される」は「書き写す」の受け身。", "書き写す means to copy a text by hand. The passive ending turns the focus to the text being copied.", "写す"],
  ]]],
  ["思い出せる 思い出せ おもいだせ", ["動詞", "おもいだせる", [
    ["", "ない", "can’t remember", "「思い出せない」は、覚えていたことが頭に浮かばないという意味。", "思い出せる means “can recall.” The negative 思い出せない describes trying to remember without success.", "思い出す"],
    ["", "た", "could remember", "「思い出せた」は、記憶にあることを思い出すことができたという意味。", "思い出せた is the past of 思い出せる. Something came back to mind.", "思い出す"],
  ]]],
  ["書き留める 書き留める かきとめる", ["動詞", "かきとめる", [
    ["", "", "to jot down", "あとで思い出せるように、書いて残す。", "書き留める means to make a written note so that you can return to it later.", "書く"],
  ]]],
  ["書き留める 書き留め かきとめ", ["動詞", "かきとめる", [
    ["", "", "to jot down", "あとで思い出せるように、書いて残す。", "書き留める means to make a written note so that you can return to it later.", "書く"],
  ]]],
  ["まきつく まきつき まきつき", ["動詞", "まきつく", [
    ["", "", "to wind around", "細長いものが、別のもののまわりにからむ。漢字では「巻き付く」。", "まきつく is also written 巻き付く. Picture a vine winding around a fence.", "巻く"],
  ]]],
  ["まきつく まきつい まきつい", ["動詞", "まきつく", [
    ["", "", "to wind around", "細長いものが、別のもののまわりにからむ。漢字では「巻き付く」。", "まきつく is also written 巻き付く. Picture a vine winding around a fence.", "巻く"],
  ]]],
  ["知らす 知らさ しらさ", ["動詞", "しらす", [
    ["", "れなかった", "wasn’t told", "「知らされなかった」は、人から情報を伝えられなかったという意味。", "The passive 知らされる means “to be told.” なかった says that the information wasn’t given.", "知らせる"],
    ["", "れ", "to be told", "「知らされる」は、人から情報を伝えられること。", "The passive 知らされる puts the person who receives the news first. Compare 知らせる, “to inform.”", "知らせる"],
  ]]],
  ["かたどる かたどっ かたどっ", ["動詞", "かたどる", [
    ["", "た", "modeled on", "「かたどる」は、何かの形に似せて作ること。", "The words before を name the model. AをかたどったB is a B made in the shape of A.", "形"],
  ]]],
  ["忘れかける 忘れかけ わすれかけ", ["動詞", "わすれかける", [
    ["", "", "beginning to forget", "「忘れかける」は、記憶が消え始めること。", "かける here means an action has started but isn’t complete. A memory is beginning to fade.", "忘れる"],
  ]]],
  ["映せる 映せ うつせ", ["動詞", "うつせる", [
    ["", "ない", "can’t capture", "「映せない」は、カメラなどで映すことができないという意味。", "映せる means “can capture on camera.” ない makes that negative.", "映す"],
  ]]],
  ["映せる 映せる うつせる", ["動詞", "うつせる", [
    ["", "", "can capture", "「映す」の可能の形で、カメラなどで映すことができるという意味。", "映す is to capture an image. 映せる expresses what a camera can show.", "映す"],
  ]]],
  ["書き出す 書き出し かきだし", ["動詞", "かきだす", [
    ["", "", "to write out", "思い浮かぶものを、順に書く。", "Here 書き出す means putting the things that come to mind down on paper.", "書く"],
  ]]],
  ["書き出す 書き出さ かきださ", ["動詞", "かきだす", [
    ["", "せ", "to have someone list", "「書き出させる」は、人に書き出してもらうこと。", "書き出す means to write things out. The causative 書き出させる means to have someone do the writing.", "書く"],
  ]]],
  ["来れる 来れ これ", ["動詞", "これる", [
    ["", "ますか", "can you come?", "「来られますか」から「ら」が抜けた話し言葉。", "来れますか is common in speech. In the fuller 来られますか, listen for the extra ら after こ.", "来る"],
  ]]],
  ["突き破る 突き破っ つきやぶっ", ["動詞", "つきやぶる", [
    ["", "", "to pierce through", "強く突いて、破って通り抜ける。", "突く supplies the push and 破る the break. Together they describe forcing a way through something.", "破る"],
  ]]],
  ["突き破る 突き破る つきやぶる", ["動詞", "つきやぶる", [
    ["", "", "to pierce through", "強く突いて、破って通り抜ける。", "突く supplies the push and 破る the break. Together they describe forcing a way through something.", "破る"],
  ]]],
  ["解する 解すれ かいすれ", ["動詞", "かいする", [
    ["", "ば", "if we interpret it", "「解すれば」は、そのように意味を受け取るなら、という言い方。", "解する means to interpret. ば introduces a condition on how we understand something.", "解釈"],
  ]]],
  ["解する 解する かいする", ["動詞", "かいする", [
    ["", "", "to interpret", "意味を考えて、ある見方で受け取る。", "The words before と give an interpretation of what something means.", "解釈"],
  ]]],
  ["選べる 選べ えらべ", ["動詞", "えらべる", [
    ["", "ない", "can’t choose", "「選べる」の否定で、選ぶことができないという意味。", "選べる says a choice is possible. 選べない says that choice isn’t available.", "選ぶ"],
    ["", "た", "could choose", "「選べる」の過去の形で、選ぶことができたという意味。", "選べた is the past of 選べる. Someone had a choice.", "選ぶ"],
  ]]],
  ["銘ずる 銘じ めいじ", ["動詞", "めいずる", [
    ["肝に", "", "take to heart", "「肝に銘じる」は、忘れないように心に深く刻むこと。", "Read 肝に銘じる together. It means taking a lesson to heart and keeping it firmly in mind.", "覚える"],
  ]]],
  ["於く 於い おい", ["動詞", "おく", [
    ["に", "て", "in or at", "「に於いて」は「において」とも書き、場所や場面を表す。", "に於いて is often written において. It sets the scene, much like で, in formal writing.", "場所"],
  ]]],
  ["於く 於け おけ", ["動詞", "おく", [
    ["に", "る", "in or at", "「に於ける」は「における」とも書き、後ろの名詞がどの場所や場面に関わるかを示す。", "In Aに於けるB, A tells you where or in what setting B belongs.", "場所"],
  ]]],
  ["称える 称え たたえ", ["動詞", "たたえる", [
    ["が", "られ", "to be praised", "「称えられる」は、功績などが高く評価されること。", "称える means “to praise.” The passive 称えられる shifts attention to the achievement that earns praise.", "褒める"],
    ["を", "", "to praise", "人の働きや功績などを高く評価して、ほめる。", "称える expresses admiration, often in public recognition of an achievement.", "褒める"],
  ]]],
  ["称える 称える たたえる", ["動詞", "たたえる", [
    ["を", "", "to praise", "人の働きや功績などを高く評価して、ほめる。", "称える expresses admiration, often in public recognition of an achievement.", "褒める"],
  ]]],
  ["先立つ 先立ち さきだち", ["動詞", "さきだつ", [
    ["に", "", "before", "「〜に先立ち」「〜に先立って」は、ある出来事よりも前にという意味。", "In Aに先立ってB, B happens first. News reports also use the shorter に先立ち.", "事前"],
  ]]],
  ["先立つ 先立っ さきだっ", ["動詞", "さきだつ", [
    ["に", "", "before", "「〜に先立ち」「〜に先立って」は、ある出来事よりも前にという意味。", "In Aに先立ってB, B happens first. News reports also use the shorter に先立ち.", "事前"],
  ]]],
  ["少なし 少なから すくなから", ["形容詞", "すくなし", [
    ["", "ず", "quite a bit", "「少なからず」は、決して少なくないこと。", "少なからず literally says “not a little.” It suggests a considerable number or degree.", "少ない"],
  ]]],
  ["採れる 採れ とれ", ["動詞", "とれる", [
    ["", "た", "harvested", "作物などを収穫できたことを表す。", "採れた describes something harvested or collected. Look for で to see where it came from.", "収穫"],
    ["ここでしか", "ない", "available only here", "「ここでしか採れない」は、ほかの場所では採ることができないという意味。", "Look back at しか. Together with 採れない, it limits where something can be gathered.", "収穫"],
  ]]],
  ["採れる 採れる とれる", ["動詞", "とれる", [
    ["", "", "can be gathered", "農作物などがその場所で手に入ること。", "採れる tells you what a place yields, such as fruit you can pick there.", "収穫"],
  ]]],
  ["評する 評し ひょうし", ["動詞", "ひょうする", [
    ["", "", "to describe or assess", "ものや人をどう見ているか、意見を述べる。", "評する means giving an assessment. Look just before と for the description someone chose.", "評価"],
  ]]],
  ["ゆすぶる ゆすぶっ ゆすぶっ", ["動詞", "ゆすぶる", [
    ["", "て", "to shake", "手などで何度か揺らす。「揺すぶる」とも書く。", "ゆすぶる means making someone or something move back and forth, often by hand.", "揺れる"],
  ]]],
  ["ゆすぶる ゆすぶら ゆすぶら", ["動詞", "ゆすぶる", [
    ["", "れ", "to be shaken", "「ゆすぶる」の受け身。ほかの人などに揺らされること。", "ゆすぶる means to shake something. The passive ゆすぶられる tells us who feels it.", "揺れる"],
  ]]],
  ["作れる 作れ つくれ", ["動詞", "つくれる", [
    ["", "ない", "can’t make", "「作れない」は、作ることができないという意味。", "作れる means “can make.” 作れない says someone can’t make it.", "作る"],
    ["歴史を", "た", "could make", "「作れた」は「作れる」の過去の形。", "作れた says that someone managed to make something. 歴史を作る means to make history.", "作る"],
  ]]],
  ["切り抜ける 切り抜け きりぬけ", ["動詞", "きりぬける", [
    ["", "", "to get through", "困った状況をうまく乗り越えること。", "切り抜ける means finding a way through a difficult situation, such as getting out of a tight spot in a game.", "困難"],
  ]]],
  ["然り 然る しかる", ["動詞", "しかり", [
    ["", "べき", "appropriate", "「然るべき」は、その状況にふさわしいという意味。", "然るべき goes before a noun. 然るべきタイミング is the appropriate time to act.", "適切"],
  ]]],
  ["然り 然ら しから", ["動詞", "しかり", [
    ["", "ば", "if so", "「然らば」は「それならば」という古い言い方。", "然らば introduces what follows if the previous idea is true. Compare それなら.", "場合"],
  ]]],
  ["申し合わせる 申し合わせ もうしあわせ", ["動詞", "もうしあわせる", [
    ["", "たように", "as if by agreement", "「申し合わせたように」は、まるで前もって相談して決めたかのように、という意味。", "申し合わせたように suggests people acted as if they had planned it together.", "相談"],
  ]]],
  ["腹立たしい 腹立たしく はらだたしく", ["形容詞", "はらだたしい", [
    ["", "", "infuriating", "腹が立って、いらいらする気持ちを表す。", "腹立たしい describes something that makes you angry. Compare 腹が立つ, “to get angry.”", "怒る"],
  ]]],
  ["腹立たしい 腹立たしかっ はらだたしかっ", ["形容詞", "はらだたしい", [
    ["", "", "infuriating", "腹が立って、いらいらする気持ちを表す。", "腹立たしい describes something that makes you angry. Compare 腹が立つ, “to get angry.”", "怒る"],
  ]]],
  ["腹立たしい 腹立たしい はらだたしい", ["形容詞", "はらだたしい", [
    ["", "", "infuriating", "腹が立って、いらいらする気持ちを表す。", "腹立たしい describes something that makes you angry. Compare 腹が立つ, “to get angry.”", "怒る"],
  ]]],
  ["重ね合わせる 重ね合わせ かさねあわせ", ["動詞", "かさねあわせる", [
    ["", "られない", "can’t be superimposed", "「重ね合わせられない」は、重ねてもぴったり一致しないこと。", "Here 重ね合わせられない means you can’t make the two shapes coincide by placing one over the other.", "重ねる"],
    ["", "", "to superimpose", "二つのものを重ねる。別の経験を重ねて考えるときにも使う。", "重ね合わせる can mean laying one shape over another or seeing the parallels between two experiences.", "重ねる"],
  ]]],
  ["こなせる こなせ こなせ", ["動詞", "こなせる", [
    ["", "なかった", "couldn’t manage", "「こなせなかった」は、仕事などをうまくやり終えることができなかったという意味。", "こなす is to handle a task. こなせなかった says it proved too much.", "成し遂げる"],
  ]]],
  ["こなせる こなせる こなせる", ["動詞", "こなせる", [
    ["", "", "can handle", "仕事などをうまく進め、やり終えることができる。", "こなせる is the potential form of こなす. It describes being able to handle the work.", "成し遂げる"],
  ]]],
  ["書ける 書け かけ", ["動詞", "かける", [
    ["", "ない", "can’t write", "「書けない」は、書くことができないという意味。", "書ける refers to being able to write. 書けない makes that negative.", "書く"],
  ]]],
  ["もらえる もらえ もらえ", ["動詞", "もらえる", [
    ["て", "ませんか", "could you…?", "「〜てもらえませんか」は、相手に丁寧に頼む言い方。", "The negative question てもらえませんか politely asks someone to do something for you.", "お願い"],
    ["勇気を", "た", "was given", "「勇気をもらえた」は、誰かのおかげで勇気が出たという意味。", "勇気をもらえた literally means “received courage.” Someone gave the speaker heart.", "もらう"],
    ["運んで", "た", "got someone to come", "「足を運んでもらえた」は、相手がわざわざ来てくれたということ。", "足を運ぶ means to make a trip. もらえた shows the speaker is grateful that someone came.", "もらう"],
    ["て", "ない", "can’t get someone to…", "「〜てもらえない」は、相手がそうしてくれないことを表す。", "てもらえない says that the speaker can’t get someone to do the action before て.", "もらう"],
  ]]],
  ["もらえる もらえれ もらえれ", ["動詞", "もらえる", [
    ["て", "ば", "if someone would…", "「〜てもらえれば」は、人がそうしてくれるなら、という意味。", "てもらえれば sets a condition. The speaker hopes someone will do the action before て.", "もらう"],
  ]]],
  ["もらえる もらえる もらえる", ["動詞", "もらえる", [
    ["て", "", "to have someone do…", "「〜てもらえる」は、ほかの人がそうしてくれることを表す。", "てもらえる or でもらえる looks at an action from the point of view of someone who benefits from it.", "もらう"],
    ["で", "", "to have someone do…", "「〜てもらえる」は、ほかの人がそうしてくれることを表す。", "てもらえる or でもらえる looks at an action from the point of view of someone who benefits from it.", "もらう"],
    ["に", "", "can receive", "「もらう」の可能の形。", "もらえる says that someone can receive something. Look at the next noun to see what it is.", "もらう"],
  ]]],
  ["勝てる 勝て かて", ["動詞", "かてる", [
    ["", "なかった", "couldn’t win", "「勝てなかった」は「勝てない」の過去の形。", "Compare 勝てる, “can win,” and 勝てなかった, “couldn’t win.”", "勝つ"],
    ["", "ない", "can’t win", "「勝てない」は、勝つことができないという意味。", "勝てる means “can win.” Here ない makes it negative.", "勝つ"],
    ["", "た", "managed to win", "「勝つ」ことができた、という意味。", "勝てる is the potential form of 勝つ. Here the speaker looks back on managing to win.", "勝つ"],
    ["", "て", "managed to win", "「勝つ」ことができた、という意味。", "勝てる is the potential form of 勝つ. Here the speaker looks back on managing to win.", "勝つ"],
  ]]],
  ["勝てる 勝てる かてる", ["動詞", "かてる", [
    ["", "", "can win", "「勝つ」の可能の形で、勝つことができるという意味。", "Compare 勝つ, “to win,” and 勝てる, “to be able to win.”", "勝つ"],
  ]]],
  ["挙がる 挙がっ あがっ", ["動詞", "あがる", [
    ["声が", "", "voices are raised", "「声が挙がる」は、意見が出ること。", "声が挙がる means people are speaking up. Look before 声 for the view they are expressing.", "意見"],
    ["声も", "", "voices are raised", "「声が挙がる」は、意見が出ること。", "声が挙がる means people are speaking up. Look before 声 for the view they are expressing.", "意見"],
    ["候補に", "た", "was put forward", "「候補に挙がる」は、候補の一つとして名前が出ること。", "候補に挙がる means being named as one of the possibilities being considered.", "意見"],
  ]]],
  ["挙がる 挙がり あがり", ["動詞", "あがる", [
    ["声が", "", "voices are raised", "「声が挙がる」は、意見が出ること。", "声が挙がる means people are speaking up. Look before 声 for the view they are expressing.", "意見"],
  ]]],
  ["まとう まとい まとい", ["動詞", "まとう", [
    ["", "", "to wear or be clad in", "衣服などを身に付けること。色や雰囲気にも使う。", "まとう can describe being dressed in clothing or, more figuratively, being wrapped in a color or mood.", "衣服"],
  ]]],
  ["まとう まとっ まとっ", ["動詞", "まとう", [
    ["", "", "to wear or be clad in", "衣服などを身に付けること。色や雰囲気にも使う。", "まとう can describe being dressed in clothing or, more figuratively, being wrapped in a color or mood.", "衣服"],
  ]]],
  ["まとう まとう まとう", ["動詞", "まとう", [
    ["", "", "to wear or be clad in", "衣服などを身に付けること。色や雰囲気にも使う。", "まとう can describe being dressed in clothing or, more figuratively, being wrapped in a color or mood.", "衣服"],
  ]]],
  ["呼び歩く 呼び歩い よびあるい", ["動詞", "よびあるく", [
    ["", "", "to walk about calling", "歩きながら、声を出して人に知らせる。", "呼び歩く combines calling out with walking around, as a street vendor might do.", "呼ぶ"],
  ]]],
  ["呼び歩く 呼び歩く よびあるく", ["動詞", "よびあるく", [
    ["", "", "to walk about calling", "歩きながら、声を出して人に知らせる。", "呼び歩く combines calling out with walking around, as a street vendor might do.", "呼ぶ"],
  ]]],
  ["出せる 出せ だせ", ["動詞", "だせる", [
    ["結果を", "て", "got results", "「結果を出せて」は、成果を上げることができて、という意味。", "結果を出す means to get results. 出せて tells us that the person managed it.", "結果"],
  ]]],
  ["消し止める 消し止め けしとめ", ["動詞", "けしとめる", [
    ["", "られ", "to be put out", "「消し止められる」は「消し止める」の受け身で、火が消されたことを表す。", "Here the passive 消し止められた means the fire was put out.", "消す"],
    ["", "た", "to put out a fire", "燃え広がる火を完全に消すこと。", "消し止める means putting out a fire and stopping it from spreading.", "消す"],
  ]]],
  ["会える 会え あえ", ["動詞", "あえる", [
    ["一回しか", "ない", "can meet only once", "「一回しか会えない」は、会えるのは一度だけという意味。", "会える means “can meet.” With 一回しか and the negative 会えない, the speaker can meet someone only once.", "会う"],
    ["", "た", "got to meet", "「会う」ことができたという意味。", "会えた is the past of 会える. It emphasizes getting the chance to meet or encounter someone.", "会う"],
  ]]],
  ["会える 会える あえる", ["動詞", "あえる", [
    ["", "", "can meet", "「会う」の可能の形で、会うことができるという意味。", "会える expresses the possibility of meeting. 会えるといいですね is a wish for that to happen.", "会う"],
  ]]],
  ["売り歩く 売り歩い うりあるい", ["動詞", "うりあるく", [
    ["", "", "to sell on the move", "あちこちを歩きながら、品物を売る。", "売り歩く describes going from place to place selling goods.", "売る"],
  ]]],
  ["売り歩く 売り歩く うりあるく", ["動詞", "うりあるく", [
    ["", "", "to sell on the move", "あちこちを歩きながら、品物を売る。", "売り歩く describes going from place to place selling goods.", "売る"],
  ]]],
  ["挽く 挽い ひい", ["動詞", "ひく", [
    ["", "", "to grind", "豆などを細かく砕く。", "挽く means grinding something into smaller pieces. For example, 大豆を挽く means to grind soybeans.", "粉"],
  ]]],
  ["挽く 挽く ひく", ["動詞", "ひく", [
    ["", "", "to grind", "豆などを細かく砕く。", "挽く means grinding something into smaller pieces. For example, 大豆を挽く means to grind soybeans.", "粉"],
  ]]],
  ["淹れる 淹れ いれ", ["動詞", "いれる", [
    ["", "たて", "freshly brewed", "「淹れたて」は、お茶などを淹れたばかりという意味。", "淹れる means to brew tea or coffee. たて tells you it was made just now.", "お茶"],
    ["", "方", "how to brew", "「淹れ方」は、お茶などを淹れる方法。", "Add 方 to the stem of 淹れる to talk about how a drink is brewed.", "お茶"],
  ]]],
  ["淹れる 淹れる いれる", ["動詞", "いれる", [
    ["", "", "to brew", "茶葉に湯を注いで、お茶を作る。", "お茶を淹れる means brewing tea. This spelling of いれる is used for making drinks.", "お茶"],
  ]]],
  ["申し立てる 申し立てれ もうしたてれ", ["動詞", "もうしたてる", [
    ["", "ば", "if a claim is made", "「申し立てれば」は、正式に意見や主張を述べた場合を表す。", "The conditional ば changes 申し立てる, “to state formally,” into “if someone makes a claim.”", "手続き"],
  ]]],
  ["申し立てる 申し立て もうしたて", ["動詞", "もうしたてる", [
    ["", "", "to state formally", "意見や要求を、正式に相手に伝える。", "申し立てる is to put forward a request or claim formally. 異議を申し立てる means to raise an objection.", "手続き"],
  ]]],
  ["申し立てる 申し立てる もうしたてる", ["動詞", "もうしたてる", [
    ["", "", "to state formally", "意見や要求を、正式に相手に伝える。", "申し立てる is to put forward a request or claim formally. 異議を申し立てる means to raise an objection.", "手続き"],
  ]]],
  ["買い取る 買い取っ かいとっ", ["動詞", "かいとる", [
    ["", "", "to buy from someone", "人が持っているものを、代金を払って引き取る。", "買い取る emphasizes taking over ownership of something by paying the previous owner.", "買う"],
  ]]],
  ["買い取る 買い取る かいとる", ["動詞", "かいとる", [
    ["", "", "to buy from someone", "人が持っているものを、代金を払って引き取る。", "買い取る emphasizes taking over ownership of something by paying the previous owner.", "買う"],
  ]]],
  ["鑑みる 鑑み かんがみ", ["動詞", "かんがみる", [
    ["", "", "in light of", "事情などをよく考えて、判断の参考にすること。", "鑑みる means taking a circumstance into account when deciding what to do.", "考慮"],
  ]]],
  ["もぐる もぐっ もぐっ", ["動詞", "もぐる", [
    ["", "", "to burrow", "地面などの中に入り込むこと。漢字では「潜る」。", "もぐる here means going below the surface. In these lines the animals burrow into the earth.", "地面"],
  ]]],
  ["もぐる もぐり もぐり", ["動詞", "もぐる", [
    ["", "", "to burrow", "地面などの中に入り込むこと。漢字では「潜る」。", "もぐる here means going below the surface. In these lines the animals burrow into the earth.", "地面"],
  ]]],
  ["届け出る 届け出 とどけで", ["動詞", "とどけでる", [
    ["", "", "to file a notice", "役所や警察などに、決められた事柄を正式に知らせる。", "届け出る means formally notifying an authority, such as reporting something to the police.", "手続き"],
  ]]],
  ["届け出る 届け出る とどけでる", ["動詞", "とどけでる", [
    ["", "", "to file a notice", "役所や警察などに、決められた事柄を正式に知らせる。", "届け出る means formally notifying an authority, such as reporting something to the police.", "手続き"],
  ]]],
  ["打ち砕く 打ち砕か うちくだか", ["動詞", "うちくだく", [
    ["", "れ", "to be shattered", "「打ち砕かれる」は「打ち砕く」の受け身。希望などが失われるときにも使う。", "The passive 打ち砕かれる means “to be shattered.” This can happen to someone’s hopes.", "希望"],
  ]]],
  ["打ち砕く 打ち砕い うちくだい", ["動詞", "うちくだく", [
    ["", "て", "to shatter", "強く打って細かく壊す。希望が失われる場合にも使う。", "打ち砕く can mean breaking something to pieces. When the object is 希望, it means dashing someone’s hopes.", "破る"],
  ]]],
  ["移り住む 移り住む うつりすむ", ["動詞", "うつりすむ", [
    ["", "", "to move and settle", "ほかの場所へ移って、そこで暮らす。", "移り住む combines moving to a new place with making a home there.", "住む"],
  ]]],
  ["移り住む 移り住ん うつりすん", ["動詞", "うつりすむ", [
    ["", "", "to move and settle", "ほかの場所へ移って、そこで暮らす。", "移り住む combines moving to a new place with making a home there.", "住む"],
  ]]],
  ["端折る 端折っ はしょっ", ["動詞", "はしょる", [
    ["", "", "to tuck up a hem", "着物の裾などを折り上げて、動きやすくする。", "Here 端折る means tucking up part of a kimono so the wearer can move more easily.", "着物"],
  ]]],
  ["行える 行える おこなえる", ["動詞", "おこなえる", [
    ["", "", "can carry out", "「行う」の可能の形。", "行える means that someone can carry out an action. The reading is おこなえる.", "行う"],
  ]]],
  ["行える 行え おこなえ", ["動詞", "おこなえる", [
    ["", "ない", "can’t carry out", "「行えない」は、実行することができないという意味。", "Compare 行える, “can carry out,” with the negative 行えない.", "行う"],
    ["", "なかった", "couldn’t carry out", "「行えなかった」は「行えない」の過去の形。", "行えなかった is the negative past of 行える. Carrying out the action wasn’t possible.", "行う"],
  ]]],
  ["讃える 讃える たたえる", ["動詞", "たたえる", [
    ["", "", "to honor or praise", "人の行いや功績などを高く評価し、ほめる。「称える」とも書く。", "讃える gives public credit for someone’s work or achievements. Another spelling is 称える.", "褒める"],
  ]]],
  ["讃える 讃え たたえ", ["動詞", "たたえる", [
    ["", "", "to honor or praise", "人の行いや功績などを高く評価し、ほめる。「称える」とも書く。", "讃える gives public credit for someone’s work or achievements. Another spelling is 称える.", "褒める"],
  ]]],
]);

export function articleWordNote(p, at) {
  if (!p?.file || !READING_SOURCES.has(p.source) || !Array.isArray(p.tokens) ||
      !Number.isSafeInteger(at) || at < 0 || at >= p.tokens.length) return null;
  const t = p.tokens[at];
  if (!t?.c || typeof t.b !== 'string' || typeof t.s !== 'string' || typeof t.r !== 'string') return null;
  const key = t.s + ' ' + t.r;
  const row = t.s === t.b && ARTICLE_READING_NOTES.get(key);
  const form = !row && ARTICLE_FORM_NOTES.get(t.b + ' ' + key);
  if (!row && !form) return null;
  const matches = (text, step) => {
    let part = '';
    for (let i = at + step; part.length < text.length; i += step) {
      if (i < 0 || i >= p.tokens.length || p.paras?.includes?.(Math.max(i, i - step))) return false;
      const glyph = p.tokens[i]?.s;
      if (!glyph) return false;
      part = step < 0 ? glyph + part : part + glyph;
    }
    return step < 0 ? part.endsWith(text) : part.startsWith(text);
  };
  const fits = (left, right) => (!left || matches(left, -1)) && (!right || matches(right, 1));
  if (form) {
    const [pos, baseReading, uses] = form;
    if (t.p !== pos) return null;
    const use = uses.find(([left, right]) => fits(left, right));
    if (!use) return null;
    const [, , lead, ja, en, related] = use;
    return { lead, ja, en, related, baseReading };
  }
  const [pos, lead, ja, en, related, scope, left, right] = row;
  if (t.p !== pos || (scope === 'b' && !(p.source.startsWith('bunki-') && p.id?.startsWith('bunki-')))) return null;
  return fits(left, right) ? { lead, ja, en, related } : null;
}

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
  ["そっち", ["そっち", "over there", ["that way; there (near you)"]]],
  ["いらっしゃい", ["いらっしゃい", "come", ["welcome, come in", "come, go or stay (honorific request)"]]],
  ["さっぱり", ["さっぱり", "feeling refreshed", ["refreshed, clean and light", "(not) at all, completely"]]],
  ["すっきり", ["すっきり", "refreshingly", ["clear, refreshed", "neat, uncluttered"]]],
  ["そっくり", ["そっくり", "all", ["exactly alike", "all of it, just as it is"]]],
  ["どんどん", ["どんどん", "drumming (noise)", ["quickly and steadily, more and more", "the sound of drumming or pounding"]]],
  ["ちゃんと", ["ちゃんと", "diligently", ["properly, as it should be", "for certain"]]],
  ["ぴったり", ["ぴったり", "tightly", ["exactly, fitting perfectly", "tightly, closely"]]],
  ["オーバー", ["オーバー", "overcoat", ["going over, exceeding", "overcoat"]]],
  ["グランド", ["グランド", "grand", ["sports ground, playing field", "grand (in names)"]]],
  ["ボーイ", ["ボーイ", "boy", ["waiter, bellboy", "boy"]]],
  ["ハンドル", ["ハンドル", "handle", ["steering wheel, handlebars", "handle, knob"]]],
  ["なんとか", ["なんとか", "something", ["somehow, one way or another", "something or other"]]],
  ["どうして", ["どうして", "how", ["why", "how, in what way"]]],
  ["すごい", ["すごい", "terrible", ["amazing, great", "terrible, dreadful"]]],
  ["せっかく", ["せっかく", "with trouble", ["having gone to the trouble", "rare, long-awaited (of a chance)"]]],
  ["なかなか", ["なかなか", "very", ["quite, rather", "(not) easily"]]],
  ["しっかり", ["しっかり", "tightly (holding on)", ["firmly, securely", "properly, reliably"]]],
  ["だって", ["だって", "after all", ["because, but (giving an excuse)", "even, too"]]],
  ["まとまる", ["まとまる", "to find resolution", ["to come together as a whole", "to be settled, to be agreed on"]]],
  ["お出かけ", ["おでかけ", "about to start out", ["going out, an outing", "just about to go out"]]],
  ["かじる", ["かじる", "to chew", ["to gnaw, to take a bite of", "to know a little of"]]],
  ["あぶる", ["あぶる", "to scorch", ["to warm or toast over a fire"]]],
  ["あらわす", ["あらわす", "to write", ["to express, to show", "to write and publish"]]],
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

const LESSON_LEAVES_OUT = new Set(['sl', 'net-sl', 'vulg', 'derog', 'arch', 'obs', 'rare', 'euph', 'joc', 'sens']);
// Where neither the checked list nor the quick dictionary leads with the word a learner meets: [reading, meanings].
const LESSON_OWN = new Map(Object.entries({
  '朗らか(な)': ['ほがらか', ['cheerful, bright']], 我: ['われ', ['I, oneself (literary)']], 退く: ['しりぞく', ['to retreat, to recede', 'to withdraw']], 一途: ['いちず', ['single-minded, wholehearted']],
  一目: ['ひとめ', ['a glance, a look']], 生: ['なま', ['raw, fresh', 'live (of a broadcast)']], 数: ['かず', ['number, amount']],
  一昨年: ['おととし', ['the year before last']], 主: ['おも', ['main, chief']], 素: ['もと', ['base, source', 'ingredient']], 一月: ['いちがつ', ['January']],
  横切る: ['よこぎる', ['to cross (a road)']], 組む: ['くむ', ['to put together, to team up', 'to cross (legs)']], 広める: ['ひろめる', ['to spread, to make widely known']],
  未来: ['みらい', ['future']], 書き取り: ['かきとり', ['dictation, kanji-writing practice']], 独立: ['どくりつ', ['independence']],
  相当: ['そうとう', ['considerable, quite', 'equivalent to']], 妹: ['いもうと', ['(my) younger sister']], 娘: ['むすめ', ['daughter', 'young woman']], 息子: ['むすこ', ['son']],
  居らっしゃる: ['いらっしゃる', ['to be, to come or to go (honorific)']], 練習: ['れんしゅう', ['practice, training']], 結婚: ['けっこん', ['marriage']],
}));
const sensesOf = (glosses) => [...new Set(String(glosses || '').replace(/ \([^()]*(?:\([^()]*\))?[^()]*\)/gu, (note) => (/[ぁ-ヿ一-鿿]/u.test(note) ? '' : note))
  .split(/;\s+(?![^(]*\))/u).map((s) => s.trim()).filter(Boolean))];
/** A word as the lessons ask and teach it. The checked list (words.json) says how it is read and what it means; the quick
 * dictionary keeps one entry a spelling, often the rarer word (人 じん "-ian"), and speaks only where the list is silent.
 *   m         what may be shown, the everyday sense first      note  hon or hum where the words themselves do not say so
 *   readings  every reading known here                         also  every meaning known here: none of them is a wrong answer
 * A row that names several words at once (回る、回す) is not a word, and is not asked. */
export function lessonWord(id, rec, { dict, words, senseTags } = {}) {
  if (!rec || /[;；、]/u.test(id)) return null;
  const core = dict && Object.hasOwn(dict, id) ? dict[id] : null;
  const row = words && Object.hasOwn(words, id) ? words[id] : null;
  const [ownReading, ownSenses] = LESSON_OWN.get(id) || [];
  const listed = ownSenses || (row?.g ? sensesOf(row.g) : []);
  const sounds = String(row?.r || '').replace(/ ?\((?:する|な)\)/gu, '').split('; ').filter((x) => x && (!/～/u.test(x) || /～/u.test(id)));
  const raw = rec.m || [];
  // the list's readings of kana words are cut from verbs (さ for する) or put katakana into hiragana: such a word reads itself
  const r = ownReading || (listed.length && /\p{Unified_Ideograph}/u.test(id) && !sounds.includes(rec.r) && sounds[0]) || String(rec.r || '').replace(/\(な\)$/u, '');
  const tags = (core && core.r === rec.r && senseTags?.[id]) || [];
  const under = (i) => tags.find(([from, count]) => i >= from && i < from + count);
  const own = learnerGlosses(id, rec, dict);
  let m = listed;
  if (!m.length && own !== raw) m = own;
  if (!m.length) {
    const fit = raw.filter((_, i) => { const t = under(i); return !t || !(t[4]?.length || t[2].some((x) => LESSON_LEAVES_OUT.has(x))); });
    m = fit.length ? fit : raw;
  }
  const manner = (t) => ['hon', 'hum'].find((x) => t?.[2].includes(x)) || '';
  // the dictionary calls 父 humble; a learner only needs to know whose father it is
  const note = !m[0] || /polite|honorific|humble|respectful|\((?:my|your|another|someone else)/iu.test(m.join(' ')) || r !== rec.r ? ''
    : listed.length || own !== raw ? (raw.length && raw.every((_, i) => manner(under(i))) ? manner(under(0)) : '') : manner(under(raw.indexOf(m[0])));
  return { r, m, note, readings: [...new Set([...sounds, r, rec.r].filter(Boolean))], also: [...new Set([...m, ...(row?.g ? sensesOf(row.g) : []), ...raw])] };
}

const LIGHT_ENGLISH = new Set(('a an the to of in on at by for from with into onto and or not no be is am are was were been being do does did done have has had it its this that these those ' +
  'one ones someone something somebody sb sth etc esp usu eg ie as so than then there here my your his her our their you he she we they i me him them us what which who whose ' +
  'up out off down over away back about around through all any some very too more most get go come put take make give let set keep become counter').split(' '));
const FORMS = ('go goes went gone going|come came coming|see saw seen|eat ate eaten|drink drank drunk|buy bought|bring brought|think thought|catch caught|teach taught|sell sold|tell told|say said|make made making|take took taken taking|give gave given giving|' +
  'get got gotten getting|put putting|write wrote written|speak spoke spoken|break broke broken|wake woke woken|choose chose chosen choice|steal stole stolen|freeze froze frozen|know knew known|grow grew grown|throw threw thrown|blow blew blown|fly flew flown flies|' +
  'draw drew drawn|show shown|begin began begun|sing sang sung|swim swam swum|ring rang rung|sink sank sunk|run ran|sit sat|stand stood|understand understood|find found|hold held|lose lost|leave left|feel felt|keep kept|sleep slept asleep|' +
  'meet met|send sent|spend spent|lend lent|build built|bend bent|hear heard|lie lay lain lying|pay paid|fall fell fallen|rise rose risen|drive drove driven|ride rode ridden|hide hid hidden|bite bit bitten|forget forgot forgotten|' +
  'wear wore worn|tear tore torn|bear bore borne|win won|hang hung|dig dug|stick stuck|strike struck|shine shone|shoot shot|fight fought|seek sought|become became|forgive forgave forgiven|shake shook shaken|sweep swept|lead led|feed fed|bind bound|weave wove woven|' +
  'child children|person people|man men|woman women|foot feet|tooth teeth|mouse mice|leaf leaves|wife wives|knife knives|half halves|good better best|bad worse worst|far farther further|mom mother mum|dad father|die died dying dies dead death|live life lives alive living|' +
  'strong strength|long length|high height|deep depth|wide width|two twins|gift given|use used using|tie tied tying|warm warmth|heavy weight|angry anger|hungry hunger|enter entrance entry|know knowledge|speak speech|believe belief|sell sale|lose loss|think thought|see sight|' +
  'cheap inexpensive|rain rainy|happy happiness|busy busier busiest|easy easier easiest ease|satisfy satisfied satisfaction|complain complaint|explain explanation|receive receipt|succeed success|decide decision|descend descent|apologize apology|continue continuation|repeat repetition|describe description|sun sunny|fun funny|burn burnt|learn learnt|slide slid|dream dreamt|weep wept|differ different difference').split('|');
const BASE_OF = new Map();
for (const row of FORMS) { const all = row.split(' '); for (const form of all) BASE_OF.set(form, [...(BASE_OF.get(form) || []), all[0]]); }
// endings that only look like endings
const WHOLE_ENGLISH = new Set(('news thing king ring spring string wing during morning evening ceiling nothing anything bus gas this glasses summer corner number flower matter letter later other master paper water river winter dinner weather offer order tower ' +
  'never shower cover center power former latter proper layer silver sister rather either after under never finger hunger anger danger member paper copper pepper butter rubber leather feather monster minister character computer interest forest rest test best nest west guest honest modest harvest request ' +
  'need seed feed speed bed red hundred indeed station nation ration only family fly supply reply apply july early ugly silly jelly belly bully holy lily station mention motion portion lotion ability city quality quantity animal metal general special social hospital capital total').split(' '));
const ENDINGS = [[/ies$/u, 'y'], [/ied$/u, 'y'], [/ier$/u, 'y'], [/iest$/u, 'y'], [/ily$/u, 'y'], [/iness$/u, 'y'], [/es$/u, ''], [/s$/u, ''], [/ed$/u, ''], [/ed$/u, 'e'], [/ing$/u, ''], [/ing$/u, 'e'], [/ly$/u, ''], [/er$/u, ''], [/er$/u, 'e'],
  [/est$/u, ''], [/ness$/u, ''], [/ment$/u, ''], [/ation$/u, 'e'], [/ation$/u, 'ate'], [/ation$/u, ''], [/ion$/u, ''], [/ion$/u, 'e'], [/ful$/u, ''], [/al$/u, ''], [/al$/u, 'e'], [/ity$/u, ''], [/ity$/u, 'e'], [/ance$/u, ''], [/ence$/u, ''], [/ure$/u, 'e']];
const basesKept = new Map();
/** The words an English word may be a form of, itself among them: stopped → stop, studies → study, movement → move. */
function basesOf(word) {
  let bases = basesKept.get(word);
  if (bases) return bases;
  bases = new Set([word]);
  const grow = (w, left) => {
    for (const b of BASE_OF.get(w) || []) bases.add(b);
    if (!left || WHOLE_ENGLISH.has(w) || /(?:ss|us|is)$/u.test(w)) return;
    for (const [end, instead] of ENDINGS) {
      if (!end.test(w)) continue;
      const stem = w.replace(end, instead);
      if (stem.length < 3) continue;
      // each doubled consonant once: stopped → stop
      for (const one of new Set([stem, stem.replace(/([bdgklmnprtvz])\1$/u, '$1')])) if (one.length > 2 && !bases.has(one)) { bases.add(one); grow(one, left - 1); }
    }
  };
  grow(word, 2);
  basesKept.set(word, bases);
  return bases;
}
const englishOf = (text) => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/[’'](?:s|re|ve|ll|d|m)?\b/gu, ' ').split(/[^a-z0-9]+/u).filter(Boolean);
// different words that would meet in one base
const APART = new Set(['mean meaning', 'meaning mean', 'state station', 'station state', 'import important', 'depart department', 'department depart', 'departure department', 'department departure', 'present presence',
  ...'sentence sent|goods good|leg legal|hard hardly|near nearly|final fine|customs custom|signal sign|foundation found|liver live|liver life'.split('|').flatMap((pair) => [pair, pair.split(' ').reverse().join(' ')])]);
const oneWord = (a, b) => a === b || (!APART.has(`${a} ${b}`) && [...basesOf(a)].some((x) => basesOf(b).has(x)));
const keptEnglish = new Map();
/** The words of a meaning, sense by sense, with what it only adds in brackets left out. */
function sensesInEnglish(meaning) {
  let senses = keptEnglish.get(meaning);
  if (!senses) {
    senses = String(meaning || '').replace(/\([^)]*\)/gu, ' ').split(/[;,]/u).map(englishOf).filter((w) => w.length);
    keptEnglish.set(meaning, senses);
  }
  return senses;
}
/** Does this English speak of the sense that is taught? It has to share a word with it: 頭 "head" is no help in a line about
 * brains, and a wrong sense beside a word teaches worse than no sentence. */
export function sameSense(meaning, english) {
  const said = englishOf(english);
  return sensesInEnglish(meaning).some((sense) => {
    const heavy = sense.filter((w) => !LIGHT_ENGLISH.has(w));
    if (heavy.length) return heavy.some((w) => said.some((x) => !LIGHT_ENGLISH.has(x) && oneWord(w, x)));
    // get up, put on, I, that: small words count only all together, one soon after the other
    const small = sense.length > 1 ? sense.filter((w) => w !== 'to' && w !== 'the' && w !== 'a') : sense;
    const from = small.length ? small : sense;
    return said.some((_, at) => { let i = at; return from.every((w, n) => { const k = said.slice(i, n ? i + 3 : i + 1).findIndex((x) => oneWord(w, x)); if (k < 0) return false; i += k + 1; return true; }); });
  });
}
const CLOSE_MEANINGS = ('die death perish|beauty beautiful lovely elegant graceful pretty handsome|begin start first beginning origin commence|end finish settle complete final last|stop halt cease|see look view watch gaze sight stare|store shop house|' +
  'say talk speak tell story state mention word language speech|make create build construct manufacture produce craft|teach instruct instruction guide education lesson|large big great gigantic huge|small little tiny few slight|consider think thought idea|' +
  'increase add grow|decrease reduce|need necessary require want desire wish|fear scary afraid dread terrible|sad sorrow grieve lament mourn melancholy|regret repent resent|angry anger indignant rage|hit strike beat attack|cut carve shave slice|' +
  'fast quick swift rapid early sudden|road way route path street|high tall|wide broad spacious|rich wealth abundant plenty prosperity|poor scarce poverty|hot heat warm|cold cool chilly|old ancient former|bright clear light shine shining|dark dim darkness|' +
  'house home residence building|child young infant youth|friend companion fellow colleague|choose select pick elect|give grant offer provide present donate|receive get accept obtain gain|hold grasp have possess own|carry transport convey|pull draw drag|push press|' +
  'exchange change replace convert|separate divide part split|gather collect assemble group|connect join tie link unite|save rescue help assist aid support|praise honor respect revere esteem|win victory conquer|lose defeat|ill disease sick illness|' +
  'strong firm solid hard sturdy tough|soft gentle tender|correct right just proper|bad evil wicked|good excellent fine superior|skill technique art talent|rule law standard regulation|inspect examine investigate check study|announce proclaim|plan scheme|sea ocean|' +
  'smell stink scent odor stinky fragrant|kind type sort variety various|try attempt seek|ask question inquire request|write writing|join participate|go leave depart|return back|person man people human|town city village|money cash|work job labor employment|' +
  'happy glad joy pleased delight pleasure|quiet silent calm peaceful|empty vacant|full fill|near close|far distant|all whole entire every|same equal|throw cast|pour flow|burn fire flame|wind breeze|rest break|sleep doze|differ different various|study learn practice|dwell reside live inhabit|talk discuss speak').split('|').map((row) => new Set(row.split(' ')));
const closeKept = new Map();
/** Could two meanings both be right? A shared word is enough, and so is a near synonym. Only ever used to drop a wrong answer. */
export function closeSenses(a, b) {
  const words = (m) => {
    let all = closeKept.get(m);
    if (!all) {
      const heavy = [...new Set(sensesInEnglish(m).flat())].filter((w) => !LIGHT_ENGLISH.has(w));
      const bases = new Set(heavy.flatMap((w) => [...basesOf(w)]));
      // make, give and go say little about a sentence, but as an answer they mean what create, grant and leave mean
      const whole = new Set(sensesInEnglish(m).flatMap((sense) => (sense.length <= 2 ? sense : [])).flatMap((w) => [...basesOf(w)]));
      closeKept.set(m, (all = { bases, groups: CLOSE_MEANINGS.flatMap((g, i) => ([...bases, ...whole].some((w) => g.has(w)) ? [i] : [])) }));
    }
    return all;
  };
  const [x, y] = [words(a), words(b)];
  return [...x.bases].some((w) => y.bases.has(w)) || x.groups.some((g) => y.groups.includes(g));
}

/** The sentence this token stands in, its first and its last token. A closing bracket behind the full stop belongs to the
 * sentence it closes: 「行くよ。」 keeps its 」, and what follows does not begin with it. */
export function sentenceAround(tokens, index) {
  const ends = (i) => ['。', '！', '？'].includes(tokens[i].s);
  const closes = (i) => /^[」』）】〉》〕］”’)\]]+$/u.test(tokens[i].s);
  let start = index;
  while (start > 0 && !ends(start - 1)) start -= 1;
  while (start < index && closes(start)) start += 1;
  let end = index;
  while (end < tokens.length - 1 && !ends(end)) end += 1;
  while (end < tokens.length - 1 && closes(end + 1)) end += 1;
  return { start, end };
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
  ['もたれる', [
    ['が', '胃', '1564380', 1, 'to lie heavy (on the stomach)'],
  ]],
  ['開く', [
    ['を', '会合 会議 宴会 パーティー 送別会 コンサート 展覧会 催し', '1202440', 4, 'to hold (meeting, party, etc.)'],
  ]],
  ['上がる', [
    ['に', '家 座敷', '1352290', 1, 'to enter (esp. from outdoors)'],
    ['が', '物価 給料 月給 値段', '1352290', 5, 'to increase'],
    ['が', '成績', '1352290', 6, 'to improve'],
    ['が', '雨', '1352290', 12, 'to stop (of rain)'],
  ]],
  ['かける', [
    ['を', '布団 カバー 毛布', '1207610', 1, 'to put on (e.g. a blanket)'],
    ['を', '眼鏡', '1207610', 2, 'to put on (glasses, etc.)'],
    ['を', '電話', '1207610', 3, 'to make (a call)'],
    ['を', '時間 お金 費用', '1207610', 4, 'to spend (time, money)'],
    ['を', 'ドレッシング 醤油', '1207610', 5, 'to pour (liquid) onto'],
    ['を', 'エンジン', '1207610', 6, 'to turn on (an engine, radio, etc.)'],
    ['を', '目覚まし', '1207610', 6, 'to set (a dial, alarm clock, etc.)', 1],
    ['を', 'レコード 音楽', '1207610', 6, 'to put on (a DVD, song, etc.)', 2],
    ['を', '心配 迷惑 面倒 苦労', '1207610', 7, 'to cause (someone inconvenience, trouble, etc.)'],
    ['を', '鍵', '1207610', 9, 'to secure (e.g. lock)'],
    ['を', '声', '1207610', 24, 'to address (someone)'],
    ['を', '掃除機', '1207610', 6, 'to use (a device, implement, etc.)', 3],
  ]],
  ['立てる', [
    ['を', '音 物音', '1551530', 2, 'to make (a noise)'],
    ['を', '計画 予算 予定 目標 献立 作戦', '1551530', 3, 'to make'],
  ]],
  ['呼ぶ', [
    ['を', 'タクシー 救急車 医者 医師 警察 ウエートレス ボーイ', '1266440', 1, 'to summon (a doctor, etc.)'],
  ]],
  ['よる', [
    ['に', '場合', '1168660', 1, 'to depend on'],
  ]],
  ['付く', [
    ['が', '土 泥 汚れ', '1495740', 0, 'to stick', 3],
  ]],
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
    ['を', '字引 辞書 辞典', '1169250', 7, 'to consult', 1],
    ['を', '目 注意 興味', '1169250', 1, 'to attract (e.g. interest)', 1],
    ['を', '風邪', '1169250', 5, 'to catch (a cold)'],
    ['を', '線 直線', '1169250', 4, 'to draw (a line, plan, etc.)'],
  ]],
  ['出る', [
    ['に', '電話', '1338240', 15, 'to answer (phone, door, etc.)'],
    ['が', '涙', '1338240', 18, 'to flow (e.g. tears)'],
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

// A bare kana spelling can hide a different word (家 or 内), or a tagger can
// give a question like お茶はいかがですか the adjective "questionable".
// Name a candidate only; the dictionary must still verify the reading and gloss.
export function sentenceKanaSense(token, near) {
  if (!near || near.passage || !token?.c || token.seq || token.sense || token.senseName ||
      token.b !== token.s || !token.r || hira(token.r) !== token.s) return null;
  const { prev, prev2, next, next2 } = near;
  const pick = (seq, k, gloss, lead = 0) => ({ seq, k, gloss, lead });
  const particle = (t, text) => t?.p === '助詞' && t.s === text;
  if (token.b === 'ほしい' && token.p === '形容詞' && prev2?.p === '動詞' &&
      (particle(prev, 'て') || particle(prev, 'で'))) {
    return pick('1547330', 1, 'I want (you, them, etc.) to (do)');
  }
  if (token.b === 'いけません' && token.p === '表現' && prev2?.s === 'それ' && particle(prev, 'は') && particle(next, 'ね')) {
    return pick('1612750', 0, 'not good', 1);
  }
  if (token.b === 'いかが' && token.p === '形状詞') {
    const question = (next?.p === '助動詞' && next.b === 'です' && particle(next2, 'か')) ||
      particle(next, 'か') || ['?', '？', '。'].includes(next?.s);
    if (!question) return null;
    const offer = ['一杯', '少し', '何か'].includes(prev?.s) || particle(prev, 'を') ||
      (particle(prev, 'か') && prev2?.s === '何' && particle(near.at(-3), 'か')) ||
      (particle(prev, 'は') && ['茶', 'サラダ', '飲物', '飲み物', 'ミルク', '葉巻', 'ソーセージ',
        '見物', 'ドライブ', '代わり', 'て'].includes(prev2?.s));
    return offer ? pick('2845606', 0, 'how about', 2) : pick('2845606', 0, 'how');
  }
  if (token.b === 'いくら' && token.p === '副詞') {
    // いくら待っても. A price or an amount alone stays "how much".
    for (let offset = 1; offset <= 7; offset++) {
      const part = near.at(offset);
      if (!part || !['名詞', '助詞', '動詞', '形容詞'].includes(part.p)) break;
      if (['動詞', '形容詞'].includes(part.p)) {
        return ['て', 'で'].some((s) => particle(near.at(offset + 1), s)) && particle(near.at(offset + 2), 'も')
          ? pick('1219980', 2, 'no matter how', 1) : null;
      }
    }
  }
  if (token.b !== 'うち' || token.p !== '名詞') return null;
  if (particle(next, 'に') || particle(next, 'は')) {
    if (prev?.s === '近い' && prev.p === '形容詞') return pick('1457730', 1, 'within (e.g. a day)', 2);
    if (['形容詞', '動詞'].includes(prev?.p) || (prev?.p === '助動詞' && ['ない', 'ぬ'].includes(prev.b))) {
      return pick('1457730', 1, 'while (e.g. one is young)');
    }
    if (particle(prev, 'の') && ['今日', '夜', '宵'].includes(prev2?.s)) return pick('1457730', 1, 'within (e.g. a day)', 2);
  }
  // 五人のうち三人 and そのうちの一人 count members of a group.
  const subset = particle(next, 'の') ? next2 : next;
  const counting = /^(?:[0-9０-９〇一二三四五六七八九十百千万億兆]+(?:人|つ)?|何人|半分|一部|多く)$/u.test(subset?.s || '');
  if (counting && (particle(prev, 'の') || ['その', 'この'].includes(prev?.s))) return pick('1457730', 2, 'among');
  if (particle(next, 'の') && next2?.p === '名詞') {
    if (['社長', '会社', '部署', '課長'].includes(next2.s)) return pick('1457730', 5, 'our company', 1);
    if (['子', '子供', '娘', '息子', '末っ子', '母', '弟', 'パパ', '主人', '女房', '旦那', '嫁', '亭主', '家族', '者'].includes(next2.s)) {
      return pick('1191740', 0, "one's family", 2);
    }
  }
  return null;
}

// Sentence-final くれ can ask for an action or for an object. Require a
// verbal て/で or ないで, including the causative in 聞かせてくれ.
export function directKureRequest(token, at) {
  if (!token?.c || token.s !== 'くれ' || token.b !== 'くれる' || token.r !== token.s || token.p !== '動詞' ||
      token.seq || token.sense || token.senseName || token.te || typeof at !== 'function') return null;
  if (at(2) || !/^[。！!]$/u.test(at(1)?.s)) return null;
  const link = at(-1);
  if (link?.p !== '助詞' || link.c || link.s !== link.b || !['て', 'で'].includes(link.s)) return null;
  const aux = at(-2);
  const negative = aux?.p === '助動詞' && aux.b === 'ない' && aux.s === 'ない' && !aux.c;
  if (negative && link.s !== 'で') return null;
  let distance = negative ? 3 : 2;
  const stem = at(-distance);
  if (stem?.p === '助動詞' && !stem.c && ((stem.s === 'せ' && stem.b === 'せる') ||
      (stem.s === 'させ' && stem.b === 'させる'))) {
    if (!negative && link.s !== 'て') return null;
    distance++;
  }
  const action = at(-distance);
  if (action?.p !== '動詞' || !action.b || !action.s || action.s === action.b) return null;
  if (!negative && link.s === 'で' && !/[んい]$/u.test(action.s)) return null;
  return { negative, distance };
}

// Match the construction before promoting an auxiliary meaning. The verb
// before て matters: 置いておく keeps a state, 調べておく prepares for later.
export function sentenceTeSense(token, near) {
  if (!near || near.passage || !token?.c || token.seq || token.sense || token.senseName ||
      token.te || token.p !== '動詞' || !token.r || token.r !== token.s) return null;
  if (directKureRequest(token, near.at)) return { seq: '1269130', k: 2, lead: 0, gloss: 'to do for one' };
  const { prev, prev2: verb, next, next2 } = near;
  if (prev?.p !== '助詞' || !['て', 'で'].includes(prev.s) || verb?.p !== '動詞') return null;
  const stem = verb.b;
  const before = near.at(-3)?.s;
  const left = near.at(-4)?.s;
  const pick = (seq, k, gloss, lead = 0) => ({ seq, k, gloss, lead });
  switch (token.b) {
    case 'くる': {
      if (stem === '行く' && verb.s === '行っ' && verb.r !== 'おこなっ' &&
          (['へ', 'に'].includes(before) || (!before && next?.b === 'ます'))) {
        return pick('1547720', 1, 'to do ... and come back', 1);
      }
      if (['帰る', '戻る', '返る'].includes(stem)) return pick('1547720', 1, 'to come back');
      if (['続ける', '積み重ねる', '繰り返す', '積み上げる', '培う', '取り組む'].includes(stem)) {
        return pick('1547720', 2, 'to continue', 4);
      }
      if (stem === '慣れる') return pick('1547720', 2, 'to get', 2);
      if (['なる', '変わる', 'かわる', '太る', '冷える', '混む', '弱まる', '強まる', '狭まる'].includes(stem)) {
        return pick('1547720', 2, 'to become', 1);
      }
      if (['降る', '曇る', '晴れる', '見える', '聞こえる', 'わかる', '増える', '減る'].includes(stem) ||
          (stem === 'する' && ['紅葉', '混雑', '増加', '緊迫'].includes(before))) {
        return pick('1547720', 2, 'to come to be');
      }
      break;
    }
    case 'いく':
      if (['減る', '遠のく', '深まる', '薄らぐ', '薄れる', '老いる', '溶ける'].includes(stem)) {
        return pick('1578850', 9, 'to gradually ...', 3);
      }
      if (['生きる', '暮らす', '進める', '取り組む', '励む'].includes(stem) || (stem === '食う' && before === 'で')) {
        return pick('1578850', 9, 'to continue ...');
      }
      break;
    case 'おく':
      if (['置く', '放る', 'ほうる', '残す', '空ける', 'つなぐ', '生かす'].includes(stem) ||
          (stem === 'する' && (['そっと', '放置'].includes(before) ||
           (before === 'に' && ['そのまま', '内緒', '保留', '綺麗', '清潔', '安静', '個別', '共有', '状態', '禁止', 'うやむや'].includes(left))))) {
        return pick('1421850', 9, 'to leave something in a certain state');
      }
      if (['調べる', '断る', '言付ける', '知る', '確かめる', '整える', '終える'].includes(stem) ||
          (stem === '通す' && before === 'を' && left === '目') ||
          (stem === 'する' && before === 'に' && left === '明確') ||
          (stem === 'する' && ['準備', '予習', '確認', '用意', '入手', '予約', '連絡', '作成', '記入'].includes(before))) {
        return pick('1421850', 8, 'to do something in advance');
      }
      break;
    case 'しまう':
      if (before === 'うっかり' || ['忘れる', 'なくす', '無くす', 'こぼす', 'はぐれる', '乗り越す', '見落とす'].includes(stem) ||
          (stem === '破く' && before === 'を' && left === '服')) {
        return pick('1305380', 4, 'to do accidentally');
      }
      if (['片付ける', '売り払う'].includes(stem) ||
          (stem === '終える' && before === 'を' && ['宿題', '作業', '仕事'].includes(left)) ||
          (['全部', 'すっかり'].includes(before) && ['食べる', '飲む', '書く', '使う', '読む'].includes(stem))) {
        return pick('1305380', 3, 'to do completely');
      }
      if (next?.b !== 'たい' && ['なる', '寝る', '眠る', '驚く', '枯れる', '死ぬ', '腐る', '消える', '焦げる', 'はずれる', '無くなる'].includes(stem)) {
        return pick('1305380', 4, 'to end up ...', 3);
      }
      break;
    case 'みる':
      if (stem === 'はじめる' || stem === '通す') return null;
      // A discovery after an action differs from a proposal to try it.
      if (next?.s === 'と' || next?.s === 'ば' || (next?.s === 'た' && next2?.s === 'ところ')) {
        return pick('1259290', 5, 'to find (that) ...', 1);
      }
      if (next?.s === 'たら' && next2 && !['どう', '。', '？'].includes(next2.s)) return null;
      return pick('1259290', 4, 'to try ...');
    case 'もらう': return pick('1535910', 1, 'to get someone to do something');
    case 'いただく': return pick('1587290', 4, 'to get someone to do something');
    case 'あげる': return pick('1352320', 22, 'to do for (the sake of someone else)');
    case 'くれる':
      if (['手伝う', '教える', '見せる', '待つ', '届ける', '来る', '助ける', '貸す', '聞く', '励ます', '見つける', '送る'].includes(stem) ||
          (next?.s === 'て' && next2?.s === 'ありがとう')) return pick('1269130', 2, 'to do for one');
      break;
    case 'ある':
      // Exclude a split あるいた (歩いた), which carries a separate い token.
      if (prev.s === 'て' && next?.p !== '動詞' && !['なる', 'いる'].includes(stem)) {
        return pick('1296400', 5, 'to exist (in a completed state)');
      }
      break;
  }
  return null;
}

// Bound forms are notes, not standalone dictionary words. Where the guide
// already distinguishes ～者 from 者, keep its exact sound and wording.
const BOUND_FORMS = new Map([
  ['大～', ['だい', '大きな・程度が強い', 'large · major']],
  ['全～', ['ぜん', '全部の', 'all · the whole']],
  ['新～', ['しん', '新しい', 'new']],
  ['不～', ['ふ', 'そうでない', 'not · un-']],
  ['約～', ['やく', 'およそ', 'about · approximately']],
  ['第～', ['だい', '順番を表す']],
  ['再～', ['さい', 'もう一度']],
  ['両～', ['りょう', '両方の']],
  ['～人', ['にん', '人数を数える', 'counter for people']],
  ['～日', ['か', '日付・日数']],
  ['～歳', ['さい', '年齢']],
  ['～位', ['い', '順位']],
  ['～目', ['め', '順番を表す']],
  ['～者', ['しゃ', 'その役割の人']],
  ['～員', ['いん', 'その一員・職員']],
  ['～達', ['たち', 'その人と仲間', 'a group of people · plural']],
  ['～党', ['とう', '政党', 'political party']],
  ['～用', ['よう', 'そのために使う', 'for use in …']],
  ['～店', ['てん', '店', 'shop · store']],
  ['～氏', ['し', '名前に付ける敬称', 'respectful title after a name']],
  ['～的', ['てき', 'その性質をもつ', 'having the qualities of …']],
  ['～性', ['せい', '性質・傾向', 'quality · tendency']],
  ['～化', ['か', 'そうなる・そうする']],
  ['～中', ['ちゅう', 'その間・その最中', 'during · in the middle of']],
  ['～後', ['ご', 'そのあと', 'after · later']],
  ['～内', ['ない', 'その中・範囲内']],
  ['～所', ['しょ', '場所・施設']],
  ['～国', ['こく', '国']],
  ['～戦', ['せん', '試合・戦い']],
  ['～車', ['しゃ', '車の種類']],
  ['～庁', ['ちょう', '行政の機関']],
  ['～省', ['しょう', '国の行政機関']],
  ['～場', ['じょう', 'そのための場所']],
  ['～館', ['かん', '建物・施設']],
  ['～力', ['りょく', '力・能力']],
]);
const NUMBER_VALUES = new Map([
  ['一', '1'], ['二', '2'], ['三', '3'], ['四', '4'], ['五', '5'], ['六', '6'], ['七', '7'], ['八', '8'], ['九', '9'],
  ['十', '10'], ['百', '100'], ['千', '1,000'], ['万', '10,000'], ['億', '100,000,000'], ['兆', '1,000,000,000,000'],
]);

export function sentencePartNote(tokens, at, dict) {
  const t = tokens[at], left = tokens[at - 1], right = tokens[at + 1];
  if (!t || t.c || !t.r || t.s !== t.b || t.seq || t.sense || t.senseName || t.te) return null;
  const number = part => part?.p === '名詞' && /^[\p{Nd}一二三四五六七八九十百千万億兆]+$/u.test(part.s);
  if (t.p === '名詞') {
    const entry = dict?.[t.s];
    // Avoid splitting a longer name such as 日本通運 into place names.
    const place = !['名詞', '接頭辞'].includes(left?.p) &&
      (!['名詞', '接尾辞'].includes(right?.p) || ['人', '語', '都', '府', '市', '駅'].includes(right.s));
    if (place && t.s === '日本' && ['にっぽん', 'にほん'].includes(t.r)) return ['国の名前', 'Japan'];
    if (entry?.r !== t.r || !entry.m?.[0]) return null;
    if (place && ['東京', '大阪', '京都'].includes(t.s) && entry.p === 'noun') return ['地名', entry.m[0]];
    const value = NUMBER_VALUES.get(t.s);
    if (value && /^numeric\b/u.test(entry.p) && (number(left) || number(right) ||
        left?.s === '第' || (right?.p === '接尾辞' && /^(人|円|枚|本|回|歳|個|軒|位|年|度)$/u.test(right.s)))) return [value, entry.m[0]];
    return null;
  }
  const prefix = t.p === '接頭辞';
  if (prefix ? !['名詞', '形状詞'].includes(right?.p) : t.p !== '接尾辞' || !['名詞', '代名詞', '接尾辞', '形状詞'].includes(left?.p)) return null;
  const form = prefix ? t.s + '～' : '～' + t.s;
  if (form === '～人' && t.r === 'じん' && left.p === '名詞' && left.s === '日本' &&
      ['にほん', 'にっぽん'].includes(left.r) && !left.senseName) return ['その国の人', 'person from that country'];
  if (form === '～目' && !['番', '回', '度', '日', '年', '人', '周', '点'].includes(left.s)) return null;
  if (['第～', '約～', '～日', '～歳', '～位', '～人'].includes(form) && !number(prefix ? right : left)) return null;
  if (form === '新～' && /^(幹線|東京|大阪|京都|日本)$/u.test(right.s)) return null;
  if (form === '～中' && !['午前', '期間', '授業', '休暇', '試合', '戦争', '戦時', '年度'].includes(left.s) &&
      !(dict?.[left.s]?.r === left.r && dict?.[left.s]?.p?.includes('suru verb'))) return null;
  // Keep the supplied reading. A か or にん in the data is not sufficient
  // evidence for 17日, 二日酔い or 2人.
  if (form === '～日' && (right?.s === '酔い' || !/^([2-9二三四五六七八九十]|10|14|20|24)$/u.test(left.s.normalize('NFKC')))) return null;
  if (form === '～人' && /^[12一二]$/u.test(left.s.normalize('NFKC'))) return null;
  const note = BOUND_FORMS.get(form);
  if (!note || note[0] !== t.r) return null;
  if (note[2]) return note.slice(1);
  const core = dict?.[form], guide = QUICK_ENGLISH.get(form);
  if (!guide || guide[0] !== core?.r || guide[1] !== core.m?.[0] || hira(core.r) !== t.r) return null;
  return [note[1], learnerGlosses(form, core, dict)[0]];
}

// Match complete tokens, never a substring of a stem such as 見落とし.
// The caller checks ownership of every part before consuming any of them.
export function sentenceExpression(tokens, at) {
  const left = tokens[at - 1], t = tokens[at], stem = tokens[at + 1], end = tokens[at + 2], after = tokens[at + 3];
  if (!left || !stem || !['に', 'と', 'ため', 'で'].includes(t?.s)) return null;
  const particle = (part, s) => part?.p === '助詞' && !part.c && part.s === s && part.b === s && part.r === s;
  const verb = (s, b, r = s) => stem.p === '動詞' && stem.c && stem.s === s && stem.b === b && stem.r === r;
  const grammar = (id, length = 3) => ({ id, length });
  if (t.p === '助動詞' && !t.c && t.b === 'だ' && t.s === 'で' && t.r === 'で') {
    if (verb('ある', 'ある')) return { length: 2, lemma: 'である', note: ['書き言葉の「だ」', 'is / are · formal'] };
    if (verb('あろう', 'ある') && end?.s === '。') return { length: 2, lemma: 'である', note: ['推量', 'probably · conjecture'] };
  }
  if (t.p === '名詞' && t.c && t.s === 'ため' && t.b === 'ため' && t.r === 'ため' && particle(stem, 'に') &&
      (particle(left, 'の') || ['動詞', '形容詞', '助動詞'].includes(left.p))) return grammar('tame', 2);
  if (!['名詞', '代名詞', '接尾辞'].includes(left.p) && !particle(left, 'の')) return null;
  if (particle(t, 'に')) {
    if (left.s === 'これ' && left.r === 'これ' && verb('より', 'よる') && end?.s === '、') {
      return { length: 2, lemma: 'による', note: ['原因・手段', 'due to · by means of'] };
    }
    if (verb('対し', '対する', 'たいし') && end?.s !== 'て' && end?.p !== '助動詞') return grammar('nitaishite', 2);
    if (verb('関する', '関する', 'かんする') && end?.p === '名詞') return grammar('nikanshite', 2);
    if (!['こと', '事'].includes(left.s) && ((verb('よる', 'よる') && particle(end, 'と') && after?.b !== 'する') ||
        (verb('よれ', 'よる') && particle(end, 'ば')))) return grammar('niyoruto');
  }
  // Keep attached auxiliaries intact, including both spellings and all
  // lemmas the existing てください link accepts.
  if (!particle(end, 'て') || ['いる', 'くる', '来る', 'いく', '行く', 'しまう', 'くださる', '下さる',
    'ください', '下さい', 'くれる', 'ほしい', '欲しい', 'もらう', 'みる'].includes(after?.b)) return null;
  // Some article tokens tag に after a noun as a form of だ. Only the
  // complete に対して with a noun on the left licenses that reading here.
  if (left.p === '名詞' && !t.c && t.p === '助動詞' && t.b === 'だ' && t.s === 'に' &&
      t.r === 'に' && verb('対し', '対する', 'たいし')) return grammar('nitaishite');
  if (particle(t, 'に')) {
    if (verb('対し', '対する', 'たいし')) return grammar('nitaishite');
    if (verb('関し', '関する', 'かんし')) return grammar('nikanshite');
    if (verb('とっ', 'とる') && left.s !== '手') return grammar('nitotte');
    if (verb('よっ', 'よる')) {
      const verbAt = tokens.slice(at + 3, at + 9).findIndex(part => !['名詞', '接尾辞', '助詞'].includes(part.p));
      if (verbAt < 0) return null;
      const action = tokens[at + 3 + verbAt], ending = tokens[at + 4 + verbAt];
      if (action?.p === '動詞' && (['違う', '異なる', '変わる', '決まる'].includes(action.b) ||
          (ending?.p === '助動詞' && ['れる', 'られる'].includes(ending.b)))) return grammar('ni-yotte');
      if (action?.p === '動詞' && ['起こる', '生じる', '生ずる'].includes(action.b)) {
        return { length: 3, lemma: 'によって', note: ['原因', 'due to'] };
      }
    }
    // 位置について and 後について行く are physical actions.
    if (verb('つい', 'つく') && !['位置', '後', 'あと', '身', '席'].includes(left.s) &&
        ['話す', '説明', '討論', '議論', '考える', '調べる', '研究', '知る', '尋ねる', '述べる', 'の', 'は', 'も'].includes(after?.b)) return grammar('nitsuite');
  }
  // Require a role. Quotations, attempts (しようとして) and としても are different.
  if (particle(t, 'と') && verb('し', 'する') && after?.s !== 'も' &&
      /(?:医者|教師|学生|先生|代表|会長|社員|会社|弁護士|選手|専門家|記者|作家|友人|父親|母親)$/u.test(left.s)) return grammar('toshite');
  return null;
}

// Match the words on both sides. The same に before 行く can mark a
// destination (学校に) or the purpose of the trip (食べに).
export function sentenceParticleUse(tokens, index) {
  const marker = tokens?.[index];
  if (marker?.p !== '助詞' || marker.c || !['に', 'から'].includes(marker.s)) return null;
  const prev = tokens[index - 1], earlier = tokens[index - 2], next = tokens[index + 1];
  const marked = t => t?.seq || t?.sense || t?.senseName || t?.te;
  if (!prev || [prev, marker, next].some(marked)) return null;
  if (marker.s === 'から') {
    // しよってからに is emphatic. The から here does not order events.
    if (prev.p !== '助詞' || !['て', 'で'].includes(prev.s) || marked(earlier)) return null;
    if (next?.s === 'に' && (tokens[index + 2]?.b !== 'なる' || marked(tokens[index + 2]))) return null;
    if (earlier?.p === '助動詞' && ['れ', 'られ', 'せ', 'させ'].includes(earlier.s) && prev.s === 'て') {
      return tokens[index - 3]?.p === '動詞' && !marked(tokens[index - 3]) ? 'after' : null;
    }
    if (earlier?.p !== '動詞' || !earlier.b || earlier.s === earlier.b) return null;
    if (prev.s === 'で' && !/[んい]$/u.test(earlier.s)) return null;
    return 'after';
  }
  if (prev.s === '前' && prev.r === 'まえ' && prev.p === '名詞' && earlier?.p === '動詞' &&
      earlier.s === earlier.b && !marked(earlier)) return 'before';
  if (prev.s === 'うち' && prev.p === '名詞' && !marked(earlier) && !marked(tokens[index - 3])) {
    const at = k => tokens[index - 1 + k];
    const sense = sentenceKanaSense(prev, { prev: earlier, prev2: at(-2), next: marker, next2: next, at });
    if (sense?.seq !== '1457730' || sense.k !== 1) return null;
    if (earlier?.s === '近い') return 'soon';
    return sense.lead === 2 ? 'within' : 'while';
  }
  if (prev.p !== '動詞' || !prev.c || !prev.b || !prev.r || prev.s === prev.b ||
      next?.p !== '動詞' || !next.c || !next.r) return null;
  const motion = (['行く', 'いく'].includes(next.b) && /^[いゆ]/u.test(next.r)) ||
    (['来る', 'くる'].includes(next.b) && /^[きくこ]/u.test(next.r)) ||
    (next.b === '出かける' && next.r.startsWith('でかけ'));
  if (!motion) return null;
  // Check the ます stem. A noun followed by に行く is left open.
  const base = prev.b.slice(0, -1), last = prev.b.at(-1);
  const ending = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' }[last];
  const stem = (last === 'る' && prev.s === base) || (ending && prev.s === base + ending) ||
    (prev.b === 'する' && prev.s === 'し');
  return stem ? 'purpose' : null;
}

// The usage guide contains both short utterances and fragments. Explain
// a proven construction in the learner's own wording, never a loose substring.
// Nothing here supplies a dictionary answer or a practice cue.
export function guidePhrasePattern(tokens) {
  if (!Array.isArray(tokens) || tokens.length < 2 || tokens.length > 80 ||
      tokens.some(t => !t?.s || !t.b || !t.p || t.seq || t.sense || t.senseName)) return null;
  const note = (start, end, ja, en, grammar) => ({
    phrase: tokens.slice(start, end).map(t => t.s).join(''), ja, en, grammar,
  });
  const part = (t, s) => t?.p === '助詞' && t.s === s;
  for (let i = 0; i < tokens.length; i++) {
    const at = offset => tokens[i + offset];
    const word = at(0), prev = at(-1), prev2 = at(-2), next = at(1), next2 = at(2);
    const near = { prev, prev2, next, next2, at };

    if (part(word, 'に') && sentenceParticleUse(tokens, i) === 'purpose') {
      const come = ['来る', 'くる'].includes(next.b);
      const tail = part(next2, 'て') && part(at(3), 'ね') ? i + 4 : i + 2;
      const ja = '「' + prev.s + 'ます」の「ます」を取って「に」をつけると、' +
        (come ? '何をしに来るのか' : '何をしに行くのか') + '、その目的を表せる。';
      const en = 'Drop ます from ' + prev.s + 'ます and add に to show the purpose of the trip. ' +
        (come ? '来る means someone comes to do it.' : '行く means someone goes to do it.');
      return { ...note(i - 1, tail, ja, en), particle: 'ni', context: 'purpose' };
    }

    // In 困ったことがある, 困った modifies こと. Do not teach the
    // past-experience reading of 聞いたことがある for this example.
    if (word.p === '名詞' && word.s === 'こと' && prev?.s === 'た' && prev.p === '助動詞' &&
        prev2?.b === '困る' && part(next, 'が') && next2?.b === 'ある') {
      return note(i - 2, i + 3, '「困った」が「こと」を説明している。今、困っている問題があるという意味。',
        '困った describes こと. The speaker has a problem now and may need help.');
    }
    if (word.p === '助動詞' && word.s === 'たい' && prev?.b === '掛かる' && part(prev2, 'に') &&
        at(-3)?.s === '目' && at(-4)?.s === 'お') {
      return note(i - 4, i + 1, '「お目に掛かる」は「会う」の謙譲語。「たい」で、会いたいという気持ちを伝える。',
        'お目に掛かる is a humble way to say “meet.” Adding たい makes it “I’d like to meet you.”', 'tai');
    }

    if (word.b === 'なさる' && word.p === '動詞' && prev?.s === 'お大事に' && part(next, 'て') && next2?.s === 'ください') {
      return note(i - 1, i + 3, '「なさる」は「する」の尊敬語。「お大事に」に「なさってください」を添えて、体をいたわるよう丁寧に伝える。',
        'なさる is the respectful form of する. This is a polite way to wish someone well when they’re ill.', 'tekudasai');
    }
    if (word.p === '表現' && word.s === 'かもしれない' && prev) {
      return note(0, i + 1, '「かもしれない」は、そうなる可能性があるときに使う。まだ確かではない。',
        'かもしれない leaves room for doubt. Read what comes before it as something that might be true.', 'kamoshirenai');
    }
    if (word.p === '名詞' && word.s === 'つもり' && prev?.p === '動詞' && prev.s === prev.b) {
      if (part(next, 'は') && next2?.s === 'ない') {
        return note(i - 1, i + 3, '「つもりはない」で、そうする気はないとはっきり伝える。',
          'つもり means an intention. With はない, the speaker says “I have no plans to …”', 'tsumori');
      }
      if (!next) return note(i - 1, i + 1, '動詞の辞書形に「つもり」をつけて、自分で決めている予定を表す。',
        'A verb in its dictionary form before つもり tells you what someone plans to do.', 'tsumori');
    }
    if (word.s === '前' && word.p === '名詞' && part(next, 'に') && prev?.p === '動詞' && prev.b === prev.s) {
      const start = prev.b === 'なる' && ['形容詞', '副詞'].includes(prev2?.p) ? i - 2 : i - 1;
      return note(start, i + 2, '「前に」の前の動詞は辞書形。その動作や変化よりも先に、何かをする。',
        'The verb before 前に names the later event. 寝る前に means “before going to bed.”', 'maeni');
    }
    if (part(word, 'から') && sentenceParticleUse(tokens, i) === 'after' && prev2.p === '動詞') {
      if (prev2.b === 'する' && at(-3)?.s === 'しばらく') return note(i - 3, i + 1,
        '「しばらくしてから」は、少し時間がたったあとで、という意味。',
        'しばらくしてから means “after a while.” Some time passes before the next event.', 'tekara');
      const start = prev2.b === 'する' && ['名詞', '副詞'].includes(at(-3)?.p) ? i - 3 : i - 2;
      return note(start, i + 1, '「てから」の前にあることが先に起こる。そのあとに次のことが続く。',
        'Read てから as “after.” The event before it happens first.', 'tekara');
    }
    if (part(word, 'ながら') && prev?.p === '動詞' && next?.p === '動詞') {
      return note(0, i + 2, '「ながら」は二つのことを同時にする形。後ろの動詞が主な動作になる。',
        'ながら means “while.” One person does both things at once. The last verb gives the main action.', 'nagara');
    }
    if (word.p === '接尾辞' && ['やすい', 'にくい'].includes(word.s) && prev?.p === '動詞') {
      if (word.s === 'にくい') return note(i - 1, i + 1, '動詞のます形から「ます」を取って「にくい」をつける。その動作が難しいことを表す。',
        'にくい after a verb stem means “hard to do.” Compare 読みにくい with 読みやすい, “easy to read.”', 'yasui-nikui');
      if (['壊れる', '渇く', '錆びる', '溶ける'].includes(prev.b)) {
        return note(i - 1, i + 1, 'ここでは「やすい」は、ある変化が起こりやすいという意味。',
          'Here やすい marks a tendency. The change is likely to happen.', 'yasui-nikui');
      }
      return note(i - 1, i + 1, '動詞のます形から「ます」を取って「やすい」をつける。無理なくできるという意味。',
        'やすい after a verb stem means “easy to do.” 読みやすい, for example, means “easy to read.”', 'yasui-nikui');
    }
    if (word.p === '動詞' && word.b === 'すぎる' && ['動詞', '形容詞', '形状詞'].includes(prev?.p)) {
      const start = prev.b === 'する' && prev2?.p === '名詞' ? i - 2 : i - 1;
      if (part(next, 'て') && next2?.p === '動詞') {
        return note(start, i + 2, '「すぎる」が「すぎて」に変わり、やりすぎたことが原因でどうなるかが後ろに続く。',
          'すぎる becomes すぎて to join two actions. The rest tells you what happens because someone overdoes it.', 'sugiru');
      }
      const end = next?.s === 'た' && next.p === '助動詞' ? i + 2 : i + 1;
      if (prev.p === '形容詞') return note(start, end, 'い形容詞の最後の「い」を取って「すぎる」をつける。ちょうどよい程度を超えている。',
        'Drop the final い of the adjective and add すぎる to mean “too …” 高い becomes 高すぎる.', 'sugiru');
      return note(start, end, '「すぎる」は、何かをしすぎたり、程度が強すぎたりすることを表す。',
        'すぎる means going too far or doing too much. With た, it becomes すぎた.', 'sugiru');
    }

    // Reuse the phrase reading behind the word slip. In particular, うち
    // can name a group, a period of time, a family or a literal home.
    const sense = sentenceKanaSense(word, near);
    if (sense && word.b === 'うち') {
      if (sense.k === 1 && part(next, 'に')) {
        if (sense.lead === 2) {
          if (prev.s === '近い') return note(i - 1, i + 2, '「近いうちに」は、今からあまり時間がたたないうちに、つまり「もうすぐ」という意味。',
            '近いうちに means “soon.” The time is near, but the speaker has left the date open.');
          return note(i - 2, i + 2, '「うちに」の前に期間を置くと、その期間が終わるまでにという意味になる。',
            'のうちに sets a time limit. 今日のうちに means “before today is over.”');
        }
        if (prev.b === 'ない') return note(0, i + 2, '「ないうちに」は、その変化が起こる前にという意味。「冷めないうちに」なら、まだ温かい間に。',
          'ないうちに means “before it happens.” 冷めないうちに means “while it’s still warm.”', 'uchini');
        return note(0, i + 2, '「うちに」の前の状態が続いている間に、何かをしたり、変化が起きたりする。',
          'うちに means “while.” Something happens before the state described just before うちに changes.', 'uchini');
      }
      if (sense.k === 2) return note(0, tokens.length, 'ここでの「うち」は、ある集まりの中を指す。後ろの数は、その中から何人を取り上げるかを示す。',
        'うち picks out part of a group. Look after it to see how many people are being counted.');
      if (sense.k === 5) return note(i, i + 3, '職場の話で「うちの」と言うと、自分の会社や部署のことを指す。',
        'At work, うちの can mean “our.” The speaker is talking about someone at their own company.');
      if (sense.seq === '1191740' && next2.s === '者') return note(i, i + 3,
        '「うちの者」は、家族や、職場などで自分と同じ側の人を、外の人に話すときの言い方。',
        'うちの者 is how you refer to someone from your family or organization when speaking to an outsider.');
      if (sense.seq === '1191740') return note(i, i + 3, '家族の話で「うちの」を人の呼び方の前に置くと、自分の家族の一員だと分かる。',
        'うちの means “my” or “our” when introducing a member of the speaker’s family.');
    }
    if (sense && word.b === 'いかが' && part(prev, 'は') && next?.s === 'です' && part(next2, 'か')) {
      if (sense.lead === 2) return note(0, i + 3, '「いかがですか」で相手の気持ちを尋ねながら、丁寧に勧めている。',
        'いかがですか turns the question into a polite offer. Here it means “Would you like some?”');
      return note(0, i + 3, '「いかがですか」は「どうですか」の丁寧な言い方。相手の感想や都合を尋ねる。',
        'いかがですか is a polite way to ask “How is it?” Look before は to see what the question is about.');
    }
    if (sense && word.b === 'いくら' && next?.p === '動詞' && part(next2, 'て') && part(at(3), 'も')) {
      if (next.b === '待つ') return note(i, i + 4, '「いくら待っても」は、どんなに長い時間待っても結果が変わらないという意味。',
        'いくら and ても go together. With 待つ, they mean “no matter how long I wait.”');
      return note(i, i + 4, '「いくら」と「ても」で、どれほどその動作をしても、結果は変わらないと伝える。',
        'Read いくら and ても together as “no matter how much.” Even doing more makes no difference.');
    }
    if (sense && word.b === 'いけません') {
      if (tokens.some(t => t.b === '借りる')) return note(i - 2, i + 2,
        '相手がしたことを「それ」で受けて、よくないとやわらかく注意している。',
        'それ points back to what happened. Here いけませんね gently tells someone they shouldn’t have done it.');
      return note(i - 2, i + 2, '体調の話を聞いて「それはいけませんね」と言うと、相手を心配する気持ちが伝わる。',
        'When someone mentions their health, それはいけませんね shows concern. “Oh dear, that’s worrying.”');
    }

    const aux = sentenceTeSense(word, near);
    if (!aux) continue;
    let start = i - 2;
    if (prev2.b === 'する') {
      if (['名詞', '副詞'].includes(at(-3)?.p)) start--;
      else if (part(at(-3), 'に') && at(-4)?.s === 'そのまま') start -= 2;
    }
    const end = i + (part(next, 'て') || (next?.p === '助動詞' && ['た', 'ます'].includes(next.b)) ? 2 : 1);
    const link = (ja, en, grammar) => note(start, end, ja, en, grammar);
    switch (word.b) {
      case 'くる':
        if (aux.k === 1 && aux.lead === 1) return link('出かける人のあいさつ。「行ってきます」には、行ってここへ帰ってくるという気持ちがある。',
          '行ってきます is what you say as you leave. The きます part adds the idea of coming back.');
        if (aux.k !== 2) break;
        if (aux.lead === 2) return link('「慣れてくる」は、少しずつ慣れるということ。「慣れてきた」なら、もう変化が始まっている。',
          '慣れてくる means “to start getting used to something.” With た, you can tell the change has already begun.');
        if (aux.lead === 4) return link('「てきた」は、過去から今まで動作を続けてきたことを表す。',
          'てきた looks back over a stretch of time. The action has continued up to now.');
        return link('「てきた」は、変化が始まり、その様子が今分かることを表す。',
          'てきた draws attention to a change you can now notice. Something has started to happen.');
      case 'いく':
        if (aux.lead === 3) return link('「ていく」で、これからも少しずつ変化が進む様子を表す。',
          'ていく follows a change forward in time. It happens little by little.');
        if (prev2.b === '食う' && part(at(-3), 'で') && at(-4)?.s === '絵') {
          return note(i - 4, end, '「食っていく」は、生活に必要なお金を稼ぐというくだけた言い方。「で」の前にその手段が来る。',
            '食っていく is an informal way to say “make a living.” 絵で tells you how the person earns it, by making art.');
        }
        return link('「ていく」は、この先もその暮らしや活動を続けるという意味。',
          'ていく looks ahead. It tells you how someone will carry on living or working.');
      case 'おく':
        if (aux.k === 9) return link('「ておく」は、そうしたあとで、その状態を変えずにそのままにするという意味。',
          'Here ておく means to leave something as it is after an action.', 'teoku');
        return link('「ておく」は、あとで必要になることを前もってしておくという意味。',
          'ておく means to do something in advance so you’re ready for what comes next.', 'teoku');
      case 'しまう':
        if (aux.k === 3) return link('「てしまう」で、途中でやめずに全部やり終えることを表す。',
          'Here てしまう means to finish something completely.', 'teshimau');
        if (!aux.lead) return link('「てしまう」は、そうするつもりがなかったのに、うっかりしたことを表す。',
          'Here てしまう signals that something happens by accident. The speaker may regret it.', 'teshimau');
        break;
      case 'みる':
        if (aux.k === 4 && next?.b !== 'たい') return link('「てみる」は、どうなるかを知るために実際に試すという意味。',
          'てみる means to try doing something and see how it turns out.', 'temiru');
        break;
      case 'あげる':
        return link('「てあげる」は、相手のために何かをするときに使う。その動作をする人から見た言い方。',
          'てあげる means doing something for someone. You see the action from the giver’s side.', 'age-kure-morau');
      case 'くれる':
        if (['?', '？'].includes(next?.s)) return note(start, end + 1, '「てくれる？」と語尾を上げると、自分のために何かをしてほしいと気軽に頼める。',
          'With a rising tone, てくれる？ is a casual way to ask “Could you do this for me?”', 'age-kure-morau');
        return link('「てくれる」は、だれかが自分や身近な人のためにしてくれることを表す。',
          'てくれる tells you someone does a favor for the speaker or someone close to them.', 'age-kure-morau');
      case 'もらう':
        return link('「てもらう」は、何かをしてもらう人の立場からの言い方。動作をする人は「に」で示せる。',
          'てもらう takes the receiver’s point of view. に can mark the person who does the favor.', 'age-kure-morau');
      case 'いただく':
        return link('「ていただく」は「てもらう」の謙譲語。自分のために動いてくれる相手に敬意を表す。',
          'ていただく is the humble form of てもらう. It shows respect for the person doing you a favor.');
    }
  }
  return null;
}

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

// The short list (dict.json) names a class in words, the full dictionary by JMdict's codes. A code the short list
// leaves as it is stays so here, and has no name on the page.
const CLASS_NAMES = Object.freeze({
  n: 'noun', pn: 'pronoun', 'adj-i': 'i-adjective', 'adj-na': 'na-adjective', 'adj-no': 'no-adjective', 'adj-t': 'taru-adjective',
  adv: 'adverb', 'adv-to': 'adverb (to)', exp: 'expression', int: 'interjection', conj: 'conjunction', prt: 'particle',
  ctr: 'counter', pref: 'prefix', suf: 'suffix', num: 'numeric', 'aux-v': 'auxiliary verb', vi: 'intransitive verb',
  vt: 'transitive verb', vk: 'kuru verb', vs: 'suru verb', 'vs-i': 'suru verb',
});
// a verb with forms of its own keeps its code beside the name, for the table of forms (dictionary.mjs renderConjugation)
const OWN_FORMS = /^(?:v1-s|v5aru|v5r-i|v5uru|v5k-s|v5u-s|vs-i)$/u;
const classNames = (codes) => [...new Set(codes.flatMap((code) => {
  const name = CLASS_NAMES[code] || (/^v5/u.test(code) ? 'godan verb' : /^v1/u.test(code) ? 'ichidan verb' : code);
  return OWN_FORMS.test(code) ? [name, code] : [name];
}))].join(' · ');

// small words that two meanings share without being alike
const FILLER = new Set(('to the a an of be is in on at for and or with one ones someone something esp etc from by as it not ' +
  'do up out get make have go come into who that which used person thing very more').split(' '));
const bareGloss = (gloss) => gloss.toLowerCase().replace(/\([^)]*\)/gu, ' ').trim().replace(/^(?:to|the|an?) /u, '').replace(/\s+/gu, ' ');
const meaningWords = (glosses) => new Set(glosses
  .flatMap((gloss) => gloss.toLowerCase().replaceAll("'", '').match(/[a-z]+/gu) || [])
  .filter((word) => !FILLER.has(word))
  .map((word) => (word.length > 4 ? word.replace(/(?:ing|ed|es|s)$/u, '') : word)));

/** Whether a row of the short list, or of the older list of levels, stands for this entry of the full dictionary: by
 * its other spelling, and by its meaning. (The caller has held spelling and reading.) A row out of the dictionary
 * repeats its meanings word for word, and none of the short list's rows fits two entries of its spelling and reading. A
 * row of the older list has words of its own, sometimes for two words at once (解ける "to be solved; to melt"): it may
 * fit two, and still no level stands on two entries (tools/entry-own-facts.test.mjs holds both). */
export function rowMeansEntry(item, [, , , , written, kana, glosses]) {
  if (item.alt && !written.includes(item.alt) && !kana.includes(item.alt)) return false;
  if (item.p) return item.m.filter((gloss) => glosses.includes(gloss)).length * 2 > item.m.length;
  const said = item.m || [item.g || ''];
  const bare = new Set(glosses.map(bareGloss)), entry = meaningWords(glosses);
  return said.some((gloss) => gloss.split(/[;,]/u).some((part) => bareGloss(part) && bare.has(bareGloss(part)))) ||
    [...meaningWords(said)].some((word) => entry.has(word));
}

// Both lists write two readings in one row (何 "なん; なに") and mark an ending or a counter (～年 ～ねん, 何～ なん～).
const sayings = (text) => text.split(/[;、]/u).map((one) => one.replace(/^[～\s]+|[～\s]+$/gu, ''));
const rowsBySpelling = new WeakMap();
/** The rows of a list for a spelling, its plain row first: [{ item, form, plain, readings }]. Worked out once for each
 * list: both are set once, at the start (corridor.js boot), and no row is added to them later. */
export function listRows(list, form) {
  if (!list) return [];
  let rows = rowsBySpelling.get(list);
  if (!rows) {
    rowsBySpelling.set(list, rows = new Map());
    for (const [key, item] of Object.entries(list)) {
      if (!item.r) continue;
      for (const spelling of new Set(sayings(key))) {
        const row = { item, form: spelling, plain: key === spelling, readings: sayings(item.r) };
        rows.set(spelling, row.plain ? [row, ...(rows.get(spelling) || [])] : [...(rows.get(spelling) || []), row]);
      }
    }
  }
  return rows.get(form) || [];
}

/** What a page says of an entry beside its meaning, from that entry alone: its class (p) and its level (jlpt). Another
 * entry with the same spelling lends nothing: いる "to be" is not the short list's いる, 要る. The class is the short
 * list's where its row is this entry, else that of the entry's own first sense, once its file is here (`detail`). The
 * level stands only where a row of the short list is this entry, an ending's own row included (年 ねん from ～年);
 * `graded` is the older list's, for the spelling itself. `head` is the spelling the page shows. A word that neither
 * brings into the short list has no class, as before. The entry's other spellings are asked (居る for いる) only where it
 * was opened by its number (`named`) and a list has the word: a list that looks a word up by its spelling keeps its
 * order. `reads` says whether the entry takes a reading with a spelling. */
export function entryFacts(id, head, row, { detail, dict, words, named, reads }) {
  const [, , , , written, kana] = row;
  const listed = !!(dict?.[id] || dict?.[head]);
  const isEntry = ({ item, form, readings }) => readings.some((r) => reads(row, r, form)) && rowMeansEntry(item, row);
  const wide = named && (listed || !!words?.[id]?.jlpt);
  const asked = [id, head, ...(wide ? written : [])];
  // a row under the reading counts where it names the spelling itself (おる, 居る)
  const own = [...new Set([...asked, ...(wide ? kana : [])])].flatMap((form) => listRows(dict, form))
    .filter((given) => isEntry(given) && (given.item.alt || asked.includes(given.form)));
  const sense = !listed ? null
    : detail?.[3].find(([, forms, readings]) => (!written.includes(id) || forms[0] === '*' || forms.includes(id)) &&
      (!kana.includes(id) || readings[0] === '*' || readings.includes(id))) || detail?.[3][0];
  // one spelling with one reading is one word in both lists: the short list has decided for the older one
  const older = listRows(words, id).find((given) => {
    const same = given.plain && listRows(dict, id).find((short) => short.plain && short.readings.some((r) => given.readings.includes(r)));
    return given.item.jlpt && (same ? own.includes(same) : isEntry(given));
  });
  return {
    p: !listed ? undefined : own.find(({ item, form, plain }) => item.p && plain && form === id)?.item.p ||
      (sense ? classNames(sense[0]) : own.find(({ item }) => item.p)?.item.p),
    jlpt: own.find(({ item }) => item.jlpt)?.item.jlpt,
    graded: older?.item.jlpt,
  };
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
  if (!use || !permits(use[2], reading)) return '';
  const matches = readings?.some(([r, , , forms]) => {
    if (r !== reading) return false;
    if (label !== r) return permits(use[1], label) && permits(forms, label) && spellings?.some(([w]) => w === label);
    if (permits(use[1], label)) return true;
    // The named sense may be usually written in kana (うちの社長), yet
    // limited to 内 in kanji. The same written spelling must fit both scopes.
    return !!node.seq && use[7]?.includes('uk') &&
      spellings?.some(([w]) => permits(use[1], w) && permits(forms, w));
  });
  if (!matches) return '';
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

/* Forms the rule makes and nobody says: 届かれる, 混乱できる, 光ろう. Each word was read by itself, by two model families in
 * January 2027; a form stands where they differ, and where one everyday sentence has it. First the forms that go, then the
 * words; * is a noun nobody uses with する at all. The finished word pages are held to the same list (scripts/word-entries-agree.mjs). */
export const UNSAID_FORMS = new Map(
  [
    [
      '受身',
      '変わる 生活 仕事 会議 浮かぶ 落ち着く 参拝 合同 往復 お参り 育つ 育児 一覧 遠足 下降 下宿 改札 ' +
        '学問 起床 輝く 休戦 休息 急行 給食 共稼ぎ 共学 共働き 協調 交わる 航海 再会 在留 咲く 殺人 止む ' +
        '自立 写る 就業 従事 出直し 所属 上昇 上達 進歩 尽力 水泳 成長 生存 精進 静止 専修 洗面 対決 ' +
        '対戦 対談 対面 対話 談話 知り合う 仲直り 宙返り 通用 添う 転がる 努力 冬眠 逃避 独学 読書 忍耐 ' +
        '悩む 拝見 拝借 発芽 発達 発展 繁栄 繁盛 沸騰 分裂 奮闘 変化 片付く 保養 歩行 膨張 命中 油断 ' +
        '遊牧 涼む 臨む 励む 連なる 連帯 漏る 瞑想 共存 兼業 夜行 歪む 空く 群集 凍る 建つ 治る 乗り換え ' +
        '日焼け 激変 生き生き 直る',
    ],
    [
      '可能 意向形 受身',
      '混乱 光る 関係 対する 関する 位置 成立 生ずる 循環 普及 一定 属する キラキラ ぐったり ぶるぶる ' +
        '悪化 一見 該当 葛藤 乾く 関連 既存 起伏 窮乏 興業 響く 勤労 均衡 苦心 屈折 傾斜 欠乏 決裂 結晶 ' +
        '孤立 好転 広まる 荒廃 混血 混雑 再発 在住 作用 死亡 治まる 失恋 実る 実在 渋滞 出血 出現 所在 ' +
        '進展 絶滅 先着 相違 相当 速達 妥当 窒息 中毒 停滞 動揺 敗戦 反響 比例 疲労 不自由 不足 腐敗 ' +
        '紛争 閉口 変遷 矛盾 由来 類似 老衰 出生 広々 丸々',
    ],
    [
      '可能 受身',
      '対立 沈む 届く 続く 合う 間に合う 散る 収まる 尖る 誕生 沈没 墜落 伝わる 曇る 破裂 爆発 発生 ' +
        '反る 氾濫 腐る 噴火 変動 崩壊 飽和 膨らむ 没落 なくなる 鳴る 滅亡 落下 紅葉 流行 効く 静まる ' +
        '広がる 麻痺 沸く',
    ],
    [
      '可能 意向形',
      'びっくり 意味 予定 影響 一変 噂 下痢 勘違い 恐縮 恐怖 故障 行列 混成 挫折 失脚 失望 射す 焦る ' +
        '衝突 絶望 遭難 待望 脱線 恥じらう 停電 敗北 発病 付属',
    ],
    [
      '意向形 受身',
      '安定 一致 永続 化合 緩む 狂う 合致 在学 湿る 縮む 振動 成熟 生育 生息 生長 全快 存在 同感 発育 ' +
        '貧乏 分布 重複',
    ],
    [
      '*',
      '交通 原因 統計 寛容 究極 教訓 娯楽 交互 自主 障害 信号 新婚 申し訳 専制 騒動 損害 特産 難問 ' +
        '便り 予算 住居',
    ],
    [
      '可能 意向形 受身 命令形',
      '基づく 煙る 渇く 詰まる 済む 際立つ 似合う 弱る 重なる 縮まる 潤う 澄む 成り立つ 濁る 透き通る ' +
        '賑わう 富む',
    ],
    [
      '意向形',
      'ヒット 安打 開通 感染 帰属 怯える 驚く 酸化 嫉妬 象徴 震える 全滅 懲りる 伝染 悲観',
    ],
    [
      '可能 意向形 受身 使役 命令形',
      '異なる 隔たる 及ぶ 強まる 散らかる 似通う 弱まる 出来上がる 障る 食い違う 深まる 足る 劣る',
    ],
    [
      '使役 命令形 可能・受身',
      '更ける 取れる 尽きる 絶える 暮れる 崩れる 優れる 揺れる 乱れる 流れる 裂ける 満ちる',
    ],
    [
      '可能 受身 命令形',
      '傾く 弾む 突き当たる 茂る 儲かる 余る 揺らぐ 流行る 鈍る 匂う 湧く',
    ],
    [
      '可能・受身',
      '現れる 似る 晴れる 折れる 凍える 燃える 破れる 売り切れる 売れる 溶ける 滅びる',
    ],
    [
      '可能',
      '降る 固まる 抗争 積もる 転落 倒産 迷う 落第 うつむく 長引く',
    ],
    [
      '可能 受身 使役',
      '始まる 決まる 起こる 見つかる 経つ 減る 助かる 染まる 定まる',
    ],
    [
      '意向形 命令形 可能・受身',
      'しおれる 栄える 汚れる 飢える 欠ける 錆びる 腫れる 縮れる 帯びる',
    ],
    [
      '命令形',
      '荒れる 切れる 伴う 疲れる 呆れる 亡くなる 飽きる 膨れる',
    ],
    [
      '可能 受身 使役 命令形',
      '違う いたす 差し掛かる 閉まる 埋まる 備わる 勝る',
    ],
    [
      '命令形 可能・受身',
      '枯れる 持てる 衰える 老いる 老ける 映える 漏れる',
    ],
    [
      '使役 可能・受身',
      '解ける 覚める 割れる 伸びる 冷える',
    ],
    [
      '受身 命令形',
      '沿う 至る 釣り合う 漂う 温まる',
    ],
    [
      '意向形 使役 命令形 可能・受身',
      '果てる 差し支える 焼ける 焦げる 足りる',
    ],
    [
      '使役',
      '遠ざかる 壊れる 消える 垂れる',
    ],
    [
      '可能 命令形',
      '含む 困る 嘆く 落ち込む',
    ],
    [
      '意向形 可能・受身',
      '冴える 煮える 生える 濡れる',
    ],
    [
      '受身 使役',
      '叶う 増す 整う',
    ],
    [
      '可能 意向形 命令形',
      '凹む 群がる 病む',
    ],
    [
      '可能・受身 使役 命令形',
      'できる 見える 生まれる',
    ],
    [
      '可能・受身 命令形',
      '過ぎる 途絶える',
    ],
    [
      '可能・受身 意向形 使役',
      'くださる くれる',
    ],
    [
      '可能・受身 意向形 使役 命令形',
      '経る 恵まれる',
    ],
    [
      '使役 命令形',
      '放れる',
    ],
    [
      '可能 意向形 使役 命令形',
      '次ぐ',
    ],
    [
      '可能 意向形 受身 使役',
      '高まる',
    ],
    [
      '可能・受身 意向形 命令形',
      '聞こえる',
    ],
    [
      '意向形 使役',
      '挟まる',
    ],
    [
      '意向形 使役 可能・受身',
      '砕ける',
    ],
    [
      '意向形 使役 命令形',
      '準じる',
    ],
    [
      '意向形 受身 使役',
      '刺さる',
    ],
    [
      '意向形 命令形',
      '憧れる',
    ],
  ].flatMap(([forms, words]) => words.split(' ').map((word) => [word, forms.split(' ')])),
);
/** The rows of a word's table that somebody says. What a text may hold is another question: conjugations() stays whole. */
export function saidForms(word, rows) {
  const unsaid = UNSAID_FORMS.get(word);
  if (!unsaid || !rows) return rows;
  return unsaid[0] === '*' ? null : rows.filter(([label]) => !unsaid.includes(label));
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
  door.dataset.uiContentValue = [item.word, item.reading, item.beside].filter(Boolean).join('|');
  door.dataset.japaneseLookup = 'off';
  door.append(...parts);
  door.addEventListener('click', () => go({ t: 'word', id: item.word, ...(item.reading ? { reading: item.reading } : {}), from: node?.from || null }, { invoker: door }));
  return door;
}

// Short phrases carry only the cut lengths, part of speech and (for an
// inflection) the lemma. The printed line and its own kana stay authoritative.
// build_guide_phrases.py uses the same order, with negative values for helpers.
// A cut may also say what its part means or does in this one line, in both
// languages: instead of a lemma for a whole 表現, after the lemma for a helper.
const GUIDE_PARTS = [
  '', '名詞', '代名詞', '動詞', '形容詞', '形状詞', '副詞', '連体詞', '接続詞', '感動詞',
  '助詞', '助動詞', '接頭辞', '接尾辞', '補助記号', '記号', '表現',
];

function guideRuby(s, r) {
  if (!r) return [{ t: s }];
  // Letters, digits and percent signs read as one unit, including ATM and 100％.
  if (/[A-Za-zＡ-Ｚａ-ｚ0-9０-９%％]/u.test(s)) return [{ t: s, r }];
  if (!/[\p{Script=Han}々]/u.test(s)) return [{ t: s }];
  // Leave okurigana on the line. A compound reading belongs to the whole
  // compound when its individual sounds cannot be established.
  const prefix = s.match(/^[ぁ-ゖァ-ヶー]+/u)?.[0] || '';
  const suffix = s.match(/[ぁ-ゖァ-ヶー]+$/u)?.[0] || '';
  const left = r.startsWith(hira(prefix)) ? prefix.length : 0;
  const right = r.endsWith(hira(suffix)) ? suffix.length : 0;
  if (left + right >= r.length) return [{ t: s, r }];
  const pairs = [];
  if (left) pairs.push({ t: prefix });
  pairs.push({ t: s.slice(left, s.length - right), r: r.slice(left, r.length - right) });
  if (right) pairs.push({ t: suffix });
  return pairs;
}

// Which meaning of a common word its line uses, where the dictionary's first is
// another (うな重の松 is the top grade, not a pine). Surface, reading, dictionary
// form, its reading, entry, sense, gloss, its text, then the lines. senseChoice
// uses a row only while the dictionary still says exactly this.
const GUIDE_SENSES = new Map();
for (const [s, r, b, reading, seq, k, lead, gloss, lines] of [
  ['あう', 'あう', 'あう', 'あう', '1198180', 0, 1, 'to encounter', ['夕立にあう']],
  ['あげる', 'あげる', 'あげる', 'あげる', '1352320', 4, 0, 'to give', ['赤ちゃんにミルクをあげる']],
  ['あげる', 'あげる', 'あげる', 'あげる', '2864818', 4, 0, 'to hold (an event, ceremony, etc.)', ['葬式をあげる']],
  ['あと', 'あと', 'あと', 'あと', '1269320', 1, 0, 'after', ['夕立のあと']],
  ['あと', 'あと', 'あと', 'あと', '1269320', 3, 0, 'more (e.g. five more minutes)', ['あと１か月', 'あと一歩のところ', 'あと二ミリ短く切って。', 'あと五分', 'あと５分']],
  ['あと', 'あと', 'あと', 'あと', '1269320', 3, 1, 'left', ['駅まであと一キロです。']],
  ['いい', 'いい', 'いい', 'いい', '2820690', 3, 0, 'OK', ['もしもし、今いい？']],
  ['いう', 'いう', 'いう', 'いう', '1587040', 1, 1, 'to call', ['なんとかという店', '何々という名前']],
  ['いく', 'いく', 'いく', 'いく', '1578850', 2, 0, 'to go (well, badly, etc.)', ['うまくいく', 'うまくいくと信じる', 'きっとうまくいく', '案外うまくいく']],
  ['いっぱい', 'いっぱい', 'いっぱい', 'いっぱい', '1165670', 2, 0, 'full', ['お腹がいっぱい']],
  ['いっぱい', 'いっぱい', 'いっぱい', 'いっぱい', '1165670', 2, 2, 'brimming (with)', ['感激で胸がいっぱい']],
  ['いっぱい', 'いっぱい', 'いっぱい', 'いっぱい', '1165670', 3, 1, 'to capacity', ['腹いっぱい食う']],
  ['おろす', 'おろす', 'おろす', 'おろす', '1589580', 4, 1, 'to fillet (fish)', ['魚を三枚におろす']],
  ['おろす', 'おろす', 'おろす', 'おろす', '1589580', 4, 2, 'to grate (e.g. radish)', ['大根をおろす']],
  ['お大事に', 'おだいじに', 'お大事に', 'おだいじに', '1002390', 0, 1, 'get well soon', ['お母様もお大事に']],
  ['かび', 'かび', 'かび', 'かび', '1575380', 0, 0, 'mold', ['かびを防ぐために窓を開ける。', 'パンにかびが生えた。', '浴室のかびを落とした。']],
  ['かわり', 'かわり', 'かわり', 'かわり', '1590770', 3, 0, 'another helping', ['ご飯のおかわり']],
  ['きょうだい', 'きょうだい', 'きょうだい', 'きょうだい', '1249960', 0, 1, 'siblings', ['三人きょうだいの末っ子']],
  ['くたびれる', 'くたびれる', 'くたびれる', 'くたびれる', '1003810', 2, 0, 'to get tired of (doing)', ['待ちくたびれる']],
  ['ください', 'ください', 'ください', 'ください', '1184270', 0, 0, 'please (give me)', ['紙を１枚ください']],
  ['くむ', 'くむ', 'くむ', 'くむ', '1229610', 0, 0, 'to draw (water)', ['バケツに水をくむ', '井戸から水をくむ', '泉の水をくむ']],
  ['けんか', 'けんか', 'けんか', 'けんか', '1257040', 0, 0, 'quarrel', ['子ども同士のけんか']],
  ['けんか', 'けんか', 'けんか', 'けんか', '1257040', 0, 2, 'fight', ['けんかを売る', '些細なことでけんかする', '友達とけんかする']],
  ['けんか', 'けんか', 'けんか', 'けんか', '1257040', 0, 5, 'argument', ['けんかの後で仲直りする', '夫婦でけんかする']],
  ['こちら', 'こちら', 'こちら', 'こちら', '1004500', 2, 0, 'this (one)', ['こちらが入口でございます']],
  ['ことがない', 'ことがない', 'ことがない', 'ことがない', '2585220', 0, 1, 'to have never done (something)', ['一度も行ったことがない']],
  ['この度', 'このたび', 'この度', 'このたび', '1004740', 0, 0, 'this occasion', ['この度のご縁']],
  ['しまう', 'しまう', 'しまう', 'しまう', '1305380', 2, 0, 'to put away', ['物置小屋にしまう']],
  ['じき', 'じき', 'じき', 'じき', '1581790', 0, 0, 'soon', ['じきに分かる', 'じきに慣れる', 'じきに治る', 'もうじき春']],
  ['じき', 'じき', 'じき', 'じき', '1581790', 0, 3, 'shortly', ['もうじき到着']],
  ['すむ', 'すむ', 'すむ', 'すむ', '1887210', 0, 0, 'to live (of animals)', ['淡水にすむ']],
  ['し', 'し', 'する', 'する', '1157170', 7, 0, 'to be (in a state, condition, etc.)', ['しいんとした教室', 'しいんとした部屋で本を読む。', 'はきはきした受け答え', '夜の廊下はしいんとしている。', '教室が急にしいんとした。']],
  ['する', 'する', 'する', 'する', '1157170', 1, 0, 'to cause to become', ['弱火にする']],
  ['する', 'する', 'する', 'する', '1157170', 11, 1, 'to make A into B', ['枝豆を塩茹でにする']],
  ['する', 'する', 'する', 'する', '1157170', 7, 0, 'to be (in a state, condition, etc.)', ['会場がしいんとする']],
  ['そうして', 'そうして', 'そうして', 'そうして', '1612860', 0, 1, 'like that', ['何度も練習し、そうして泳げるようになった。']],
  ['たつ', 'たつ', 'たつ', 'たつ', '1251100', 0, 0, 'to pass (of time)', ['すでに三年がたつ', '月日がたつにつれて']],
  ['たび', 'たび', 'たび', 'たび', '1445150', 0, 0, 'time (three times, each time, etc.)', ['そのたびに', '会うたびに']],
  ['つかむ', 'つかむ', 'つかむ', 'つかむ', '1433650', 2, 1, 'to grasp', ['コツをつかむ']],
  ['つける', 'つける', 'つける', 'つける', '1495770', 0, 3, 'to add', ['鶏肉に下味をつける']],
  ['つける', 'つける', 'つける', 'つける', '1495770', 2, 1, 'to put on', ['胸元にブローチをつける', '髪飾りをつける']],
  ['つらい', 'つらい', 'つらい', 'つらい', '1365860', 1, 0, 'tough', ['立ち仕事がつらい']],
  ['とき', 'とき', 'とき', 'とき', '1315840', 0, 0, 'time', ['そのとき', 'もしものとき', '暇なとき']],
  ['ところ', 'ところ', 'ところ', 'ところ', '1343100', 4, 0, 'point', ['あと一歩のところ']],
  ['どうしたの', 'どうしたの', 'どうしたの', 'どうしたの', '1008930', 0, 0, 'what\'s the matter?', ['なになに、どうしたの？']],
  ['どうしても', 'どうしても', 'どうしても', 'どうしても', '1466950', 0, 2, 'no matter what', ['どうしても思い出せない']],
  ['どうぞ', 'どうぞ', 'どうぞ', 'どうぞ', '1189130', 2, 0, 'here you are', ['お待ちどおさま、どうぞ']],
  ['どっと', 'どっと', 'どっと', 'どっと', '1009210', 1, 0, 'in a rush', ['客がどっと押し寄せる']],
  ['なかなか', 'なかなか', 'なかなか', 'なかなか', '1599420', 1, 1, 'not readily', ['なかなか眠れない']],
  ['なるべく', 'なるべく', 'なるべく', 'なるべく', '1375620', 0, 3, 'if possible', ['なるべく早めに']],
  ['のぞく', 'のぞく', 'のぞく', 'のぞく', '1470840', 0, 0, 'to peek (through a keyhole, gap, etc.)', ['そうっとのぞく']],
  ['のぞく', 'のぞく', 'のぞく', 'のぞく', '1470840', 3, 0, 'to sneak a look at', ['こっそりのぞく']],
  ['のぞく', 'のぞく', 'のぞく', 'のぞく', '1470840', 4, 0, 'to peep (through a telescope, microscope, etc.)', ['望遠鏡をのぞく', '顕微鏡をのぞく']],
  ['はあ', 'はあ', 'はあ', 'はあ', '2069620', 3, 0, 'sigh', ['はあ、やっと座れた。']],
  ['はい', 'はい', 'はい', 'はい', '1010080', 4, 2, 'here you go', ['はい、お待ちどおさま']],
  ['はきはき', 'はきはき', 'はきはき', 'はきはき', '1010090', 0, 3, 'clearly', ['はきはきした受け答え']],
  ['はしご', 'はしご', 'はしご', 'はしご', '1436480', 2, 0, 'going to several places in succession (e.g. barhopping)', ['飲み屋をはしごする']],
  ['ひねる', 'ひねる', 'ひねる', 'ひねる', '1469530', 5, 0, 'to manage to compose (a haiku, song, etc.)', ['一句ひねる']],
  ['ふた', 'ふた', 'ふた', 'ふた', '1204540', 0, 1, 'lid', ['お椀のふた', 'ふたを手で押える', 'ふたを開ける', 'ふた付きの入れ物', 'やかんのふた', '水筒のふた', '瓶のふたが固い。', '瓶のふたを開ける', '鍋にふたをかぶせる']],
  ['ふり', 'ふり', 'ふり', 'ふり', '1361130', 2, 3, 'pretending', ['からかわれたふりをする', '寝たふりをする', '死んだふり', '知らないふりをする']],
  ['ほう', 'ほう', 'ほう', 'ほう', '1516930', 4, 0, 'indicates one side of a comparison', ['あっちのほうがいい', 'こっちのほうがいい']],
  ['まだ', 'まだ', 'まだ', 'まだ', '1527110', 0, 2, 'only', ['三女はまだ一歳です。']],
  ['まとめる', 'まとめる', 'まとめる', 'まとめる', '1440930', 1, 0, 'to summarize', ['章ごとにまとめる']],
  ['みる', 'みる', 'みる', 'みる', '1259290', 1, 3, 'to check', ['味をみる', '塩加減をみる']],
  ['もう', 'もう', 'もう', 'もう', '1012480', 2, 3, 'another', ['もう１回聞く']],
  ['もち', 'もち', 'もち', 'もち', '2577400', 0, 0, 'of course', ['もち行くよ']],
  ['やむ', 'やむ', 'やむ', 'やむ', '1310640', 0, 1, 'to stop', ['雨がやむ', '雨がやむ気配がない', '風がやむ']],
  ['やめる', 'やめる', 'やめる', 'やめる', '1310680', 1, 0, 'to cancel', ['行く？ それともやめる？']],
  ['よく', 'よく', 'よく', 'よく', '1605870', 0, 2, 'well', ['この頃よく眠れない']],
  ['よろしく', 'よろしく', 'よろしく', 'よろしく', '1224890', 1, 0, 'best regards', ['よろしくと 言付ける']],
  ['わく', 'わく', 'わく', 'わく', '1606685', 2, 1, 'to spring up (e.g. an idea, emotions, clouds)', ['イメージがわく']],
  ['わく', 'わく', 'わく', 'わく', '1606685', 2, 3, 'to arise', ['食欲がわく']],
  ['わたる', 'わたる', 'わたる', 'わたる', '1444680', 1, 3, 'to span', ['三日間にわたる']],
  ['キリ', 'きり', 'キリ', 'キリ', '1383800', 0, 2, 'place to stop', ['キリがいいところ']],
  ['キリ', 'きり', 'キリ', 'キリ', '1383800', 1, 2, 'end', ['キリがない']],
  ['コレクション', 'これくしょん', 'コレクション', 'コレクション', '1051540', 1, 0, 'collection (i.e. a range of new clothes)', ['春夏コレクションを発表する']],
  ['シャツ', 'しゃつ', 'シャツ', 'シャツ', '1061520', 1, 0, 'shirt (outerwear; usu. with collar and buttons)', ['襟付きのシャツ']],
  ['セミ', 'せみ', 'セミ', 'セミ', '1387080', 0, 0, 'cicada', ['セミが鳴く']],
  ['トラ', 'とら', 'トラ', 'トラ', '1267610', 0, 0, 'tiger (Panthera tigris)', ['トラはネコ科に属する。']],
  ['ナンバー', 'なんばー', 'ナンバー', 'ナンバー', '1090860', 1, 1, 'license plate', ['他県ナンバーの車']],
  ['ビニール', 'びにーる', 'ビニール', 'ビニール', '1105580', 0, 1, 'plastic', ['ビニール傘をさす', 'ビニール袋に入れる']],
  ['ファイル', 'ふぁいる', 'ファイル', 'ファイル', '1107800', 2, 0, 'file', ['ファイルを上書きする']],
  ['ブロック', 'ぶろっく', 'ブロック', 'ブロック', '1115010', 1, 0, 'concrete block', ['ブロック塀']],
  ['プラン', 'ぷらん', 'プラン', 'プラン', '1115900', 1, 1, 'package', ['朝食付プラン']],
  ['プレー', 'ぷれー', 'プレー', 'プレー', '1116400', 1, 1, 'play', ['神ってるプレー']],
  ['マイク', 'まいく', 'マイク', 'マイク', '1126590', 0, 2, 'microphone', ['マイクを口元に近づける']],
  ['一言', 'ひとこと', '一言', 'ひとこと', '1575990', 0, 2, 'brief comment', ['一言添える']],
  ['上がる', 'あがる', '上がる', 'あがる', '1352290', 0, 1, 'to go up', ['２階に上がる']],
  ['上履き', 'うわばき', '上履き', 'うわばき', '1354470', 0, 1, 'indoor shoes', ['上履きに履き替える']],
  ['下水', 'げすい', '下水', 'げすい', '1185510', 1, 0, 'sewage', ['下水が逆流する']],
  ['交通', 'こうつう', '交通', 'こうつう', '1272280', 0, 1, 'transportation', ['交通の便がいい', '交通の便がよくて便利', '交通の便が悪くて不便']],
  ['人事', 'じんじ', '人事', 'じんじ', '1367870', 1, 1, 'human resources', ['人事部 御中']],
  ['人手', 'ひとで', '人手', 'ひとで', '2825953', 2, 3, 'manpower', ['人手が不足している', '人手が足りない', '人手を増やす', '人手難に悩む']],
  ['代表', 'だいひょう', '代表', 'だいひょう', '1412170', 0, 1, 'representative', ['日本代表に選ばれる']],
  ['以降', 'いこう', '以降', 'いこう', '1155110', 0, 1, 'from ... onward', ['第２章以降を読む']],
  ['休み', 'やすみ', '休み', 'やすみ', '1227500', 1, 1, 'holiday', ['盆休み']],
  ['何', 'なん', '何', 'なん', '2846738', 1, 0, 'how many', ['何名様']],
  ['作る', 'つくる', '作る', 'つくる', '1597890', 5, 1, 'to compose', ['俳句を一句作る']],
  ['使う', 'つかう', '使う', 'つかう', '1305990', 3, 0, 'to use (language)', ['人称代名詞を使う']],
  ['保証', 'ほしょう', '保証', 'ほしょう', '1603500', 1, 0, 'warranty', ['保証付の商品']],
  ['借りる', 'かりる', '借りる', 'かりる', '1323560', 1, 0, 'to rent', ['スケート靴を借りる', 'ボートを一艘借りる']],
  ['値', 'あたい', '値', 'あたい', '1581630', 2, 0, 'value', ['変数の値']],
  ['充実', 'じゅうじつ', '充実', 'じゅうじつ', '1334340', 1, 1, 'improvement', ['衣食住の充実']],
  ['入る', 'はいる', '入る', 'はいる', '1465590', 1, 0, 'to join (a club, company, etc.)', ['相撲部屋に入る']],
  ['円', 'えん', '円', 'えん', '1175570', 1, 0, 'circle', ['直径10センチの円']],
  ['出る', 'でる', '出る', 'でる', '1338240', 12, 0, 'to be produced', ['木屑が出る']],
  ['出る', 'でる', '出る', 'でる', '1338240', 4, 2, 'to emerge', ['慎重論が出る']],
  ['出来上がり', 'できあがり', '出来上がる', 'できあがる', '1340610', 0, 2, 'to be ready (e.g. to serve or eat)', ['盛り付けて出来上がり']],
  ['分かれる', 'わかれる', '分かれる', 'わかれる', '1606600', 1, 1, 'to split', ['二組に分かれる']],
  ['切れる', 'きれる', '切れる', 'きれる', '1384860', 5, 0, 'to expire (time limit, etc.)', ['賞味期限が切れる']],
  ['別れ', 'わかれ', '別れ', 'わかれ', '1509490', 1, 0, 'breakup', ['別れを切り出す']],
  ['前', 'まえ', '前', 'まえ', '1392580', 1, 4, 'ago', ['２週間前', '３か月前']],
  ['割る', 'わる', '割る', 'わる', '1208000', 2, 1, 'to crack', ['卵を２個割る']],
  ['割引', 'わりびき', '割引', 'わりびき', '1606950', 1, 0, 'tenths discounted', ['全品二割引']],
  ['功績', 'こうせき', '功績', 'こうせき', '1275070', 0, 3, 'contribution', ['功績をたたえる']],
  ['動揺', 'どうよう', '動揺', 'どうよう', '1451630', 1, 2, 'agitation', ['動揺を隠せない']],
  ['北極', 'ほっきょく', '北極', 'ほっきょく', '1520890', 1, 0, 'the Arctic', ['北極の海氷']],
  ['区切る', 'くぎる', '区切る', 'くぎる', '1592130', 1, 0, 'to punctuate', ['読点で区切る']],
  ['半', 'はん', '半', 'はん', '1478750', 1, 0, 'half-past', ['七時半の電車', '三時半ごろ', '９時半ごろ']],
  ['単数', 'たんすう', '単数', 'たんすう', '1417670', 1, 0, 'singular (number)', ['三人称単数の主語']],
  ['厚さ', 'あつさ', '厚さ', 'あつさ', '1275340', 0, 0, 'thickness', ['厚さ３ミリ']],
  ['収める', 'おさめる', '収める', 'おさめる', '1589090', 0, 2, 'to put back (in)', ['刀を鞘に収める']],
  ['取る', 'とる', '取る', 'とる', '1326980', 13, 0, 'to order', ['店屋物を取る']],
  ['取る', 'とる', '取る', 'とる', '1326980', 2, 3, 'to win', ['一等賞を取る', '第１ゲームを取る']],
  ['口', 'ぐち', '口', 'くち', '1275640', 3, 2, 'entrance', ['乗車口に並ぶ']],
  ['含む', 'ふくむ', '含む', 'ふくむ', '1216880', 0, 4, 'to include', ['税を含む価格']],
  ['問題', 'もんだい', '問題', 'もんだい', '1536010', 0, 1, 'problem', ['問題を放っておく']],
  ['営業', 'えいぎょう', '営業', 'えいぎょう', '1173430', 1, 0, 'sales', ['営業畑の出身']],
  ['噛む', 'かむ', '噛む', 'かむ', '1209240', 2, 0, 'to fumble one\'s words (esp. during a play, broadcast, etc.)', ['せりふを噛む']],
  ['回る', 'まわる', '回る', 'まわる', '1604300', 2, 1, 'to go around (several places)', ['居酒屋を三軒回る']],
  ['回線', 'かいせん', '回線', 'かいせん', '1199570', 0, 1, 'line', ['光回線の開通']],
  ['固い', 'かたい', '固い', 'かたい', '1257110', 1, 1, 'tight', ['固い結び目']],
  ['土', 'つち', '土', 'つち', '1445270', 0, 1, 'soil', ['鍬で土を耕す']],
  ['地', 'ち', '地', 'ち', '1420730', 1, 0, 'place', ['終の棲家の地']],
  ['型', 'かた', '型', 'かた', '1250090', 1, 0, 'mold', ['生地を型に流し入れる']],
  ['塔', 'とう', '塔', 'とう', '1446740', 1, 1, 'pagoda', ['五重の塔']],
  ['墨', 'すみ', '墨', 'すみ', '1521510', 0, 1, 'India ink', ['筆に墨を含ませる']],
  ['大風呂敷', 'おおぶろしき', '大風呂敷', 'おおぶろしき', '1414860', 1, 0, 'big talk', ['大風呂敷を広げる']],
  ['定休日', 'ていきゅうび', '定休日', 'ていきゅうび', '1435540', 0, 2, 'regular closing day', ['定休日なし']],
  ['定員', 'ていいん', '定員', 'ていいん', '1435400', 1, 0, 'capacity (of a bus, boat, theatre, etc.)', ['定員三十名', '定員十名']],
  ['実', 'み', '実', 'み', '1320810', 1, 0, 'seed', ['蓮の実を食べる']],
  ['実施', 'じっし', '実施', 'じっし', '1321140', 0, 1, 'implementation', ['実施予定日']],
  ['客', 'きゃく', '客', 'きゃく', '1226630', 1, 0, 'customer', ['客がどっと押し寄せる']],
  ['客間', 'きゃくま', '客間', 'きゃくま', '1226710', 0, 3, 'guest room', ['畳敷きの客間']],
  ['寝', 'ね', '寝る', 'ねる', '1360010', 1, 0, 'to go to bed', ['早めに寝た方がいい']],
  ['対照', 'たいしょう', '対照', 'たいしょう', '1410080', 0, 2, 'comparison', ['原文と訳文を対照する', '西暦と和暦の対照表']],
  ['小屋', 'ごや', '小屋', 'こや', '1347830', 0, 2, 'shed', ['物置小屋にしまう']],
  ['小数', 'しょうすう', '小数', 'しょうすう', '1348370', 0, 1, 'decimal fraction', ['小数第２位', '小数第２位を四捨五入する']],
  ['届く', 'とどく', '届く', 'とどく', '1457200', 1, 1, 'to arrive', ['１０日後に届く']],
  ['屋台', 'やたい', '屋台', 'やたい', '1182720', 0, 1, 'stall', ['夏祭りの屋台']],
  ['市民', 'しみん', '市民', 'しみん', '1308690', 1, 0, 'citizen (of a city)', ['市民会館の大ホール']],
  ['帰す', 'かえす', '帰す', 'かえす', '1221240', 0, 1, 'to send (someone) home', ['生徒を早めに帰す']],
  ['干す', 'ほす', '干す', 'ほす', '1603510', 0, 1, 'to dry', ['魚を天日で干す']],
  ['床', 'とこ', '床', 'とこ', '1349370', 1, 0, 'sickbed', ['病の床に伏す']],
  ['弁', 'べん', '弁', 'べん', '1512710', 1, 0, 'dialect', ['津軽弁が聞き取れない']],
  ['式', 'しき', '式', 'しき', '1319060', 0, 6, 'type', ['水洗式の便器']],
  ['引き出す', 'ひきだす', '引き出す', 'ひきだす', '1601660', 2, 0, 'to withdraw (money)', ['ATMからお金を引き出す']],
  ['引き出す', 'ひきだす', '引き出す', 'ひきだす', '1601660', 3, 0, 'to bring out (talent, potential, beauty, flavour, etc.)', ['素材のうまみを引き出す']],
  ['当たる', 'あたる', '当たる', 'あたる', '1448810', 4, 1, 'to win', ['一等が当たる']],
  ['形勢', 'けいせい', '形勢', 'けいせい', '1250350', 0, 1, 'situation', ['形勢をひっくり返す']],
  ['御中', 'おんちゅう', '御中', 'おんちゅう', '1270530', 0, 2, 'for the attention of ...', ['編集部 御中', '人事部 御中', '入試課 御中']],
  ['感心', 'かんしん', '感心', 'かんしん', '1212450', 0, 1, 'being impressed', ['ただただ感心する']],
  ['成立', 'せいりつ', '成立', 'せいりつ', '1375880', 2, 0, 'being valid (of a theory, argument, etc.)', ['等式が成立する']],
  ['成績', 'せいせき', '成績', 'せいせき', '1375760', 0, 1, 'record', ['三勝二敗の成績']],
  ['成績', 'せいせき', '成績', 'せいせき', '1375760', 0, 2, 'grades', ['1学期の成績']],
  ['持つ', 'もつ', '持つ', 'もつ', '1315720', 1, 1, 'to have', ['日本国籍を持つ']],
  ['挙げる', 'あげる', '挙げる', 'あげる', '2864818', 10, 1, 'to achieve (e.g. a good result)', ['まず一勝を挙げる']],
  ['挟む', 'はさむ', '挟む', 'はさむ', '1600740', 1, 2, 'to insert', ['本にしおりを挟む']],
  ['振り向き', 'ふりむき', '振り向く', 'ふりむく', '1361190', 0, 1, 'to turn around', ['振り向きざまに']],
  ['振る', 'ふる', '振る', 'ふる', '1361330', 1, 1, 'to throw (dice)', ['サイコロを振る']],
  ['描く', 'かく', '描く', 'かく', '1583460', 0, 1, 'to paint', ['水彩画を描く']],
  ['摂る', 'とる', '摂る', 'とる', '2021030', 0, 1, 'to take (e.g. vitamins)', ['乳酸菌を摂る']],
  ['支給', 'しきゅう', '支給', 'しきゅう', '1310130', 0, 2, 'payment', ['給与の支給日']],
  ['放っ', 'ほうっ', '放る', 'ほうる', '1516530', 1, 2, 'to leave alone', ['問題を放っておく']],
  ['方', 'かた', '方', 'かた', '1516925', 1, 0, 'person', ['18歳未満の方']],
  ['明くる', 'あくる', '明くる', 'あくる', '1532250', 0, 0, 'next (day, morning, etc.)', ['明くる朝早く']],
  ['明け', 'あけ', '明ける', 'あける', '1202450', 7, 0, 'to begin (of the New Year)', ['明けましておめでとうございます']],
  ['映す', 'うつす', '映す', 'うつす', '1588330', 0, 1, 'to reflect', ['湖面に姿を映す']],
  ['時', 'じ', '時', 'じ', '2020680', 0, 1, 'o\'clock', ['午後３時から', '７時に起きる']],
  ['時計', 'とけい', '時計', 'とけい', '1316140', 0, 1, 'watch', ['日本製の時計']],
  ['期限', 'きげん', '期限', 'きげん', '1220560', 1, 0, 'time limit', ['この券は期限切れです。']],
  ['期限', 'きげん', '期限', 'きげん', '1220560', 1, 2, 'cutoff (date)', ['賞味期限が切れる']],
  ['材料', 'ざいりょう', '材料', 'ざいりょう', '1296670', 0, 1, 'ingredients', ['材料を混ぜ合わせる']],
  ['材木', 'ざいもく', '材木', 'ざいもく', '1296660', 0, 2, 'timber', ['材木を切り出す']],
  ['松', 'まつ', '松', 'まつ', '1349860', 1, 0, 'highest (of a three-tier ranking system)', ['うな重の松']],
  ['正', 'せい', '正', 'せい', '1376590', 3, 0, 'positive', ['正の電荷']],
  ['水洗', 'すいせん', '水洗', 'すいせん', '1371760', 0, 2, 'flushing', ['水洗式の便器']],
  ['決める', 'きめる', '決める', 'きめる', '1254180', 6, 0, 'to carry out successfully (a move in sports, a pose in dance, etc.)', ['上手投げを決める']],
  ['活字', 'かつじ', '活字', 'かつじ', '1208300', 1, 2, 'print', ['若者の活字離れ']],
  ['消化', 'しょうか', '消化', 'しょうか', '1350140', 2, 2, 'using up', ['有休を消化する']],
  ['満足', 'まんぞく', '満足', 'まんぞく', '1526860', 1, 2, 'enough', ['満足に眠れない']],
  ['漫画', 'まんが', '漫画', 'まんが', '1526920', 0, 3, 'manga', ['漫画の第一巻']],
  ['激しい', 'はげしい', '激しい', 'はげしい', '1600720', 1, 0, 'extreme', ['寒暖差が激しい']],
  ['煮る', 'にる', '煮る', 'にる', '1322540', 0, 1, 'to simmer', ['弱火で煮る']],
  ['物件', 'ぶっけん', '物件', 'ぶっけん', '1502460', 1, 0, 'property', ['家具付物件']],
  ['犯人', 'はんにん', '犯人', 'はんにん', '1481630', 0, 2, 'culprit', ['真犯人が判明する']],
  ['狙い', 'ねらい', '狙い', 'ねらい', '1396550', 1, 4, 'intention', ['狙いどおりの展開']],
  ['瓶詰め', 'びんづめ', '瓶詰め', 'びんづめ', '1491130', 1, 0, 'bottled', ['瓶詰めのなめたけ']],
  ['生ビール', 'なまびーる', '生ビール', 'なまビール', '1378780', 0, 1, 'draft beer', ['生ビールを２杯']],
  ['生地', 'きじ', '生地', 'きじ', '1379330', 1, 0, 'dough', ['パン生地をこねる']],
  ['生地', 'きじ', '生地', 'きじ', '1379330', 1, 1, 'batter', ['生地を型に流し入れる']],
  ['生後', 'せいご', '生後', 'せいご', '1378950', 0, 1, 'since birth', ['生後６か月']],
  ['用紙', 'ようし', '用紙', 'ようし', '1546290', 1, 0, 'sheets of paper', ['A4判の用紙']],
  ['申し上げ', 'もうしあげ', '申し上げる', 'もうしあげる', '1362950', 0, 3, 'to express', ['厚く御礼申し上げます']],
  ['発売', 'はつばい', '発売', 'はつばい', '1477810', 0, 4, 'release (for sale)', ['新刊の発売日', '発売日に売り切れる']],
  ['発行', 'はっこう', '発行', 'はっこう', '1477390', 1, 0, 'issue (of banknotes, bonds, passport, etc.)', ['発行日から一年間有効']],
  ['的', 'まと', '的', 'まと', '1437270', 0, 1, 'target', ['的に当てる']],
  ['盛る', 'もる', '盛る', 'もる', '1379740', 1, 1, 'to heap up', ['ご飯を山盛りに盛る']],
  ['相手', 'あいて', '相手', 'あいて', '1401000', 1, 0, 'other party', ['相手に踊らされる']],
  ['相続', 'そうぞく', '相続', 'そうぞく', '1401090', 1, 0, 'inheritance', ['相続税を納める']],
  ['真っ先', 'まっさき', '真っ先', 'まっさき', '1363260', 0, 1, 'the foremost', ['真っ先に思い浮かぶ']],
  ['神経', 'しんけい', '神経', 'しんけい', '1364520', 1, 0, 'nerves', ['神経がすり減る']],
  ['禁煙', 'きんえん', '禁煙', 'きんえん', '1241490', 2, 0, 'No Smoking', ['全席禁煙']],
  ['空い', 'あい', '空く', 'あく', '1586270', 3, 1, 'to be available', ['しめた、窓際の席が空いている。']],
  ['笑う', 'わらう', '笑う', 'わらう', '1351360', 1, 0, 'to smile', ['にこっと笑う']],
  ['筋', 'すじ', '筋', 'すじ', '1241750', 4, 1, 'logic', ['筋が通っている']],
  ['粋', 'いき', '粋', 'いき', '1372410', 1, 2, 'thoughtful', ['粋な計らい']],
  ['納める', 'おさめる', '納める', 'おさめる', '1589090', 0, 2, 'to put back (in)', ['刀を鞘に納める']],
  ['納める', 'おさめる', '納める', 'おさめる', '1589090', 3, 0, 'to pay (fees, taxes, etc.)', ['相続税を納める']],
  ['級', 'きゅう', '級', 'きゅう', '1919590', 1, 1, 'grade', ['英検2級']],
  ['経る', 'へる', '経る', 'へる', '1251110', 2, 1, 'to go through', ['紆余曲折を経る']],
  ['絞る', 'しぼる', '絞る', 'しぼる', '1594520', 6, 0, 'to narrow down (one\'s focus)', ['一社に絞る']],
  ['編む', 'あむ', '編む', 'あむ', '1511950', 0, 2, 'to braid', ['髪を三つ編みに編む']],
  ['編む', 'あむ', '編む', 'あむ', '1511950', 1, 0, 'to compile (anthology, dictionary, etc.)', ['社史を編む']],
  ['縮れる', 'ちぢれる', '縮れる', 'ちぢれる', '1337590', 0, 2, 'to be frizzled', ['毛先が縮れる']],
  ['聞い', 'きい', '聞く', 'きく', '1591110', 1, 0, 'to listen (e.g. to music)', ['おしまいまで話を聞いてね。', 'ちゃんと聞いて', 'よく聞いて']],
  ['聞い', 'きい', '聞く', 'きく', '1591110', 2, 0, 'to ask', ['なんでも聞いてください', '試しに聞いてみる']],
  ['聞い', 'きい', '聞く', 'きく', '1591110', 3, 1, 'to hear of', ['そういえば聞いたことがある']],
  ['聞い', 'きい', '聞く', 'きく', '1591110', 5, 1, 'to grant (a request)', ['わがままを聞いてもらう']],
  ['聞か', 'きか', '聞く', 'きく', '1591110', 2, 0, 'to ask', ['いきなり聞かれる']],
  ['聞き', 'きき', '聞く', 'きく', '1591110', 2, 0, 'to ask', ['聞きづらい質問', 'ちょっと聞きたいこと']],
  ['聞く', 'きく', '聞く', 'きく', '1591110', 1, 0, 'to listen (e.g. to music)', ['ラジオカセでテープを聞く', '放送を聞く', '現場の声を聞く', '話を聞く', '説明を聞く', '講演を聞く', '黙って聞く']],
  ['聞く', 'きく', '聞く', 'きく', '1591110', 2, 0, 'to ask', ['もう１回聞く', 'おまわりさんに道を聞く', 'お母さんに聞く', 'しつこく聞く', 'パパに聞く', '交番で道を聞く', '値段を聞く', '奥さんに聞く', '女の人に道を聞く', '姉に聞く', '店員に聞く', '店員に在庫を聞く', '彼に聞く', '彼女に聞く', '意見を聞く', '感想を聞く', '担当者に聞く', '本人に直接聞く', '理由を聞く', '田中さんに聞く', '訳を聞く', '誰かに聞く', '運転手さんに聞く', '道を聞く', '遠慮なく聞く']],
  ['聞く', 'きく', '聞く', 'きく', '1591110', 4, 1, 'to obey', ['親の言うことを聞く']],
  ['胸', 'むね', '胸', 'むね', '1237820', 2, 0, 'heart', ['胸が高鳴る']],
  ['胸', 'むね', '胸', 'むね', '1237820', 5, 0, 'heart', ['胸が締めつけられる']],
  ['自慢', 'じまん', '自慢', 'じまん', '1318680', 0, 2, 'boast', ['自慢話を聞かされる']],
  ['落とす', 'おとす', '落とす', 'おとす', '1589260', 1, 1, 'to remove (e.g. stains or facial hair)', ['工具の錆を落とす']],
  ['蕎麦', 'そば', '蕎麦', 'そば', '1238460', 1, 0, 'soba', ['かけ蕎麦', 'ざる蕎麦', '蕎麦をすする']],
  ['西暦', 'せいれき', '西暦', 'せいれき', '1381140', 1, 0, 'Western (Gregorian) calendar', ['西暦と和暦の対照表']],
  ['見下ろす', 'みおろす', '見下ろす', 'みおろす', '1259370', 0, 2, 'to look down on', ['眼下に渓谷を見下ろす']],
  ['見通し', 'みとおし', '見通し', 'みとおし', '1604610', 1, 1, 'outlook', ['日本経済の見通し']],
  ['観念', 'かんねん', '観念', 'かんねん', '1215010', 2, 0, 'resignation (to one\'s fate)', ['逃げ場を失って観念する']],
  ['観測', 'かんそく', '観測', 'かんそく', '1214980', 0, 2, 'measurement', ['震度５を観測する']],
  ['角', 'つの', '角', 'つの', '1206120', 1, 1, 'feeler', ['カタツムリの角']],
  ['解ける', 'とける', '解ける', 'とける', '1198910', 1, 1, 'to come untied', ['靴ひもが解ける']],
  ['触れる', 'ふれる', '触れる', 'ふれる', '1357990', 2, 0, 'to experience', ['日本の文化に触れる']],
  ['言付ける', 'ことづける', '言付ける', 'ことづける', '1593330', 0, 2, 'to leave (a message) with someone', ['よろしくと 言付ける']],
  ['計る', 'はかる', '計る', 'はかる', '1600650', 0, 3, 'to time (sound, gauge, estimate)', ['頃合いを計る']],
  ['討つ', 'うつ', '討つ', 'うつ', '1478010', 0, 4, 'to avenge', ['仇を討つ']],
  ['許可', 'きょか', '許可', 'きょか', '1232880', 0, 3, 'license', ['古物商の許可']],
  ['詰まる', 'つまる', '詰まる', 'つまる', '1226480', 1, 1, 'to be clogged', ['排水口が詰まる']],
  ['課', 'か', '課', 'か', '1195710', 1, 2, 'department', ['入試課 御中']],
  ['走る', 'はしる', '走る', 'はしる', '1402540', 1, 2, 'to travel', ['時速100キロで走る']],
  ['跳ねる', 'はねる', '跳ねる', 'はねる', '1429620', 1, 2, 'to splash up', ['水たまりの水が跳ねる']],
  ['迎える', 'むかえる', '迎える', 'むかえる', '1253190', 3, 1, 'to enter (a new phase, new era, etc.)', ['繁忙期を迎える']],
  ['近代', 'きんだい', '近代', 'きんだい', '1242420', 0, 1, 'modern times', ['日本の近代文学', '近代日本の歴史']],
  ['這う', 'はう', '這う', 'はう', '1474200', 2, 2, 'to creep', ['壁を這うツタ']],
  ['通う', 'かよう', '通う', 'かよう', '1432850', 1, 0, 'to go to (school, work, etc.)', ['週に２回通う']],
  ['通っ', 'とおっ', '通る', 'とおる', '1433030', 9, 0, 'to be coherent', ['筋が通っている']],
  ['進める', 'すすめる', '進める', 'すすめる', '1365990', 1, 1, 'to proceed with', ['物事を順序立てて進める']],
  ['運動', 'うんどう', '運動', 'うんどう', '1172910', 1, 1, 'campaign', ['反核運動']],
  ['過去', 'かこ', '過去', 'かこ', '1196030', 2, 0, 'past (tense)', ['動詞の過去形']],
  ['遭う', 'あう', '遭う', 'あう', '1198180', 0, 1, 'to encounter', ['にわか雨に遭う']],
  ['部', 'ぶ', '部', 'ぶ', '1499290', 1, 0, 'club (at a school, university, etc.)', ['吹奏楽部の部長']],
  ['部長', 'ぶちょう', '部長', 'ぶちょう', '1499460', 1, 0, 'head of a (school) club', ['吹奏楽部の部長']],
  ['重さ', 'おもさ', '重さ', 'おもさ', '1335760', 0, 0, 'weight', ['重さは約3トン']],
  ['釣る', 'つる', '釣る', 'つる', '1434120', 0, 2, 'to catch', ['魚を３匹釣る']],
  ['鉢', 'はち', '鉢', 'はち', '1477090', 1, 1, 'flowerpot', ['大きな鉢に植え替える']],
  ['開通', 'かいつう', '開通', 'かいつう', '1202850', 0, 2, 'beginning services', ['光回線の開通']],
  ['間', 'あいだ', '間', 'あいだ', '1215230', 2, 0, 'between (two parties or things)', ['九と十の間']],
  ['間に合う', 'まにあう', '間に合う', 'まにあう', '1215260', 1, 1, 'to be good enough', ['これで間に合う']],
  ['間接税', 'かんせつぜい', '間接税', 'かんせつぜい', '1215540', 0, 0, 'indirect tax', ['間接税を導入する']],
  ['集合', 'しゅうごう', '集合', 'しゅうごう', '1333680', 1, 0, 'set', ['空集合を表す']],
  ['離れる', 'はなれる', '離れる', 'はなれる', '1550840', 1, 0, 'to leave', ['親元を離れる']],
  ['頼む', 'たのむ', '頼む', 'たのむ', '1548370', 1, 1, 'to order', ['ざるそばを頼む', '素うどんを頼む']],
  ['食堂', 'しょくどう', '食堂', 'しょくどう', '1358550', 0, 2, 'cafeteria', ['学食の食堂']],
  ['飲む', 'のむ', '飲む', 'のむ', '1169870', 0, 2, 'to take (medicine)', ['食前に飲む']],
  ['首脳', 'しゅのう', '首脳', 'しゅのう', '1329360', 0, 1, 'leader', ['日仏首脳会談']],
  ['高さ', 'たかさ', '高さ', 'たかさ', '1283200', 0, 0, 'height', ['高さ３メートル']],
]) for (const line of lines) GUIDE_SENSES.set(line, [...(GUIDE_SENSES.get(line) || []), { s, r, b, pick: { seq, k, lead, gloss, reading } }]);

const guideNoteText = (note) => Array.isArray(note) && note.length === 2 && [note[0], note[1]].every((line) =>
  typeof line === 'string' && line.trim() && line.length <= 64 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>]/u.test(line));

/** No guessed link on a legacy, damaged or incompletely aligned line. */
export function guidePhraseTokens(phrase) {
  if (!Array.isArray(phrase) || phrase.length !== 4) return null;
  const [ja, kana, en, cuts] = phrase;
  if (![ja, kana, en].every((s) => typeof s === 'string' && s.trim()) ||
      !Array.isArray(cuts) || cuts.length < 2 || cuts.length > 80) return null;
  if (ja.length > 160 || kana.length > 320 || !/^[ぁ-ゖァ-ヶーゝゞ、。？！「」『』・…!?.,\s]+$/u.test(kana)) return null;
  const text = [...ja], reading = hira(kana).replace(/[、。？！「」『』・…!?.,]/gu, '');
  if (text.length > 80 || !/^[ぁ-ゖーゝゞ]+$/u.test(reading)) return null;
  const tokens = [];
  let printed = 0, spoken = 0;
  for (const cut of cuts) {
    if (!Array.isArray(cut) || cut.length < 3 || cut.length > 5) return null;
    const [letters, sounds, code] = cut;
    if (![letters, sounds, code].every(Number.isSafeInteger) || letters < 1 || sounds < 0 ||
        printed + letters > text.length || spoken + sounds > reading.length) return null;
    const p = GUIDE_PARTS[Math.abs(code)], c = code > 0, whole = code === -16;
    if (!p || (c && code > 9 && p !== '表現') || (whole && cut.length !== 4)) return null;
    const note = whole ? cut[3] : cut[4];
    if ((whole || cut.length === 5) && (c || !guideNoteText(note))) return null;
    const s = text.slice(printed, printed + letters).join('');
    const r = reading.slice(spoken, spoken + sounds);
    const b = whole ? '' : cut.length > 3 ? cut[3] : s;
    const punctuation = p === '記号' || p === '補助記号';
    if (punctuation !== !r || (punctuation && !/^[、。？！「」『』・…!?., \u3000]+$/u.test(s))) return null;
    if (!punctuation && !/^[\p{Script=Han}々ぁ-ゖァ-ヶーＡ-Ｚａ-ｚA-Za-z０-９0-9×]+$/u.test(s) &&
        !(whole && /^(?:[0-9０-９]+[%％]|[A-Za-z]+-[A-Za-z]+)$/u.test(s))) return null;
    if (/^[ぁ-ゖァ-ヶー]+$/u.test(s) && hira(s) !== r) return null;
    if (cut.length === 4 && ![3, 4, -11, -13, -16].includes(code)) return null;
    if (!whole && (typeof b !== 'string' || !b || b.length > 80 || (b !== s && !/^[\p{Script=Han}々ぁ-ゖァ-ヶー]+$/u.test(b)))) return null;
    tokens.push({ s, r, b, p, c, f: guideRuby(s, r), ...(note ? { guideNote: [...note] } : {}) });
    printed += letters;
    spoken += sounds;
  }
  if (printed !== text.length || spoken !== reading.length ||
      tokens.filter((t) => t.r).length < 2 || !tokens.some((t) => t.c)) return null;
  // A sense belongs to one part of its line. Two equal parts stay unresolved.
  for (const { s, r, b, pick } of GUIDE_SENSES.get(ja) || []) {
    const hits = tokens.filter((t) => t.c && t.s === s && t.r === r && t.b === b);
    if (hits.length === 1) hits[0].guideSense = pick;
  }
  return tokens;
}

/** How it is used: the note, then the phrases with their English. */
export function renderWordUse(sheet, guide, drawSentence = null) {
  const { el, go, tx } = requireWordGuideHost();
  const [, use, phrases] = guide;
  const box = el('section', 'word-use');
  if (use) {
    const note = el('p', 'word-use-note', use);
    note.lang = 'en';
    box.append(note);
  }
  for (const [index, phrase] of (phrases || []).entries()) {
    const [ja, kana, en] = phrase;
    const tokens = drawSentence && guidePhraseTokens(phrase);
    const row = el('div', 'use-phrase');
    const line = el('p', 'use-ja', tokens ? '' : ja);
    line.lang = 'ja';
    line.dataset.kana = kana;
    if (tokens) {
      line.dataset.japaneseLookup = 'off';
      drawSentence(line, tokens, { contextId: 'guide', guideIndex: index });
    }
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
    if (tokens) {
      const action = tx('語ごとに見る', 'Word by word');
      const door = el('button', 'guide-phrase-open', action + ' ›');
      door.id = 'guide-phrase-' + index;
      door.type = 'button';
      door.dataset.japaneseLookup = 'off';
      door.dataset.uiContentValue = ja;
      door.setAttribute('aria-label', action + ' — ' + ja);
      door.addEventListener('click', () => {
        // A refreshed page draws into a new sheet and moves its rows into the standing one: any sheet it stands in is its own.
        if (!door.isConnected || !door.closest('#sheet')) return;
        // The new page owns its token context. A phrase is independent of the article the word came from.
        const fresh = guidePhraseTokens(phrase);
        if (!fresh) return;
        go({ t: 'sent', id: ja, tokens: fresh, en, guidePhrase: true },
          { invoker: door, inheritSourceContext: false });
      });
      row.append(door);
    }
    box.append(row);
  }
  if (!box.childElementCount) return false;
  sheet.append(label('使い方', 'how it is used', 'use'), box);
  return true;
}

/** Words a learner takes for this one, each with what sets it apart; a tap opens the word. */
export function renderWordMixups(sheet, guide, node) {
  const { el } = requireWordGuideHost();
  const rows = (guide[3] || []).map(([word, reading, how]) => wordDoor('mix-row', { word, reading, beside: node?.id }, node,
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
  const line = el('p', 'dictionary-credit', tx('使い方・言いまわし・言葉のちがい：Bunki', 'Usage, phrases and similar words: Bunki'));
  line.dataset.guideCredit = '';
  return line;
}
