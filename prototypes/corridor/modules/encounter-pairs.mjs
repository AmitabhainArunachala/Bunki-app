// Encounter pairs: authored bilingual notes for two article-bound witnesses of one word.
// Pure data and functions. Articles, eligibility and cancellation are supplied by the caller.
import { makeOccurrence, resolveOccurrence } from './second-encounter.mjs';

const NOTES = [
  {
    "key": "street",
    "relation": "contrast",
    "title": [
      "まちの二つの書き方",
      "Two ways to write まち"
    ],
    "note": [
      "町は人の暮らす場所、街は店が並び、人が行き交う通りを思わせます。神戸の文では街が都市全体を指します。どちらも「まち」で、使い方が重なることもあります。",
      "町 often suggests a place where people live. 街 can bring its busy streets to mind. Here 街 takes in all of Kobe. Both read まち, and their uses overlap."
    ],
    "left": {
      "passage": "bunki-graded-n3-town",
      "quote": "先月、山の近くの町で古い石段を見つけた。",
      "nth": 0,
      "count": 1,
      "offset": 8,
      "surface": "町",
      "word": "町",
      "reading": "まち",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "戦間期から1970年代まで、神戸は日本で最大のインド人社会を抱える街だった。",
      "nth": 0,
      "count": 1,
      "offset": 33,
      "surface": "街",
      "word": "街",
      "reading": "まち",
      "level": "N2"
    }
  },
  {
    "key": "kitano",
    "relation": "reading",
    "title": [
      "街の前に何がある？",
      "What comes before 街?"
    ],
    "note": [
      "「異人館街」では「がい」まで続けて読みます。「街だった」の「街」は、一語で「まち」。",
      "Read 異人館街 as one stretch ending in がい. In 街だった, 街 stands alone and reads まち."
    ],
    "left": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "戦間期から1970年代まで、神戸は日本で最大のインド人社会を抱える街だった。",
      "nth": 0,
      "count": 1,
      "offset": 33,
      "surface": "街",
      "word": "街",
      "reading": "まち",
      "level": "N2"
    },
    "right": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "神戸・北野の異人館街の一角に、白く輝く大理石の寺院が建っている。",
      "nth": 0,
      "count": 1,
      "offset": 9,
      "surface": "街",
      "word": "街",
      "reading": "がい",
      "level": "N2"
    }
  },
  {
    "key": "townname",
    "relation": "reading",
    "title": [
      "地名の中の町",
      "Inside a place name"
    ],
    "note": [
      "「山の近くの町」では「まち」。神戸の地名「北野町」では「ちょう」と読みます。",
      "In the mountain passage, 町 is まち. In the Kobe place name 北野町, it is ちょう."
    ],
    "left": {
      "passage": "bunki-graded-n3-town",
      "quote": "先月、山の近くの町で古い石段を見つけた。",
      "nth": 0,
      "count": 1,
      "offset": 8,
      "surface": "町",
      "word": "町",
      "reading": "まち",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-read-n2-kobe-jain",
      "quote": "大正時代、加工の技術を持つ真珠業者が北野町の周辺に集まった。",
      "nth": 0,
      "count": 1,
      "offset": 20,
      "surface": "町",
      "word": "町",
      "reading": "ちょう",
      "level": "N2"
    }
  },
  {
    "key": "bridge",
    "relation": "usage",
    "title": [
      "橋は何を結ぶ？",
      "What does the bridge join?"
    ],
    "note": [
      "川沿いでは、橋の下に看板があります。もう一つの橋が結ぶのは、異なる世界観です。",
      "A sign sits under one bridge by the river. The other bridge spans different ways of seeing the world."
    ],
    "left": {
      "passage": "bunki-graded-n3-river",
      "quote": "ある朝、橋の下に小さな看板を見つけた。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "橋",
      "word": "橋",
      "reading": "はし",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-essay-n2-creator-god",
      "quote": "異なる世界観の間に橋を架けるための手すりである。",
      "nth": 0,
      "count": 1,
      "offset": 9,
      "surface": "橋",
      "word": "橋",
      "reading": "はし",
      "level": "N2"
    }
  },
  {
    "key": "station",
    "relation": "usage",
    "title": [
      "駅で、駅の近くに",
      "At the station. Near the station."
    ],
    "note": [
      "駅で電車を待ちます。古本屋があるのは、駅の近くです。",
      "駅で tells us where someone waits. 駅の近くに tells us where the bookshop is."
    ],
    "left": {
      "passage": "bunki-graded-n5-station",
      "quote": "朝、私は駅で電車を待ちました。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "駅",
      "word": "駅",
      "reading": "えき",
      "level": "N5"
    },
    "right": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "駅の近くに、小さな古本屋があります。",
      "nth": 0,
      "count": 1,
      "offset": 0,
      "surface": "駅",
      "word": "駅",
      "reading": "えき",
      "level": "N4"
    }
  },
  {
    "key": "hear",
    "relation": "usage",
    "title": [
      "耳を傾ける？　質問する？",
      "Listening or asking?"
    ],
    "note": [
      "放送を最後まで聞いた人は、耳を傾けました。生徒の「聞いた」の前には、質問がそのまま入っています。",
      "One person listens to the entire announcement. The student asks a question. Look for を after the announcement and と after the quotation."
    ],
    "left": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "今日はまず、車内放送を最後まで聞いた。",
      "nth": 0,
      "count": 1,
      "offset": 15,
      "surface": "聞い",
      "word": "聞く",
      "reading": "きい",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-graded-n3-kojiki-book",
      "quote": "「では、書いてあることは本当に起きたのですか」と生徒が聞いた。",
      "nth": 0,
      "count": 1,
      "offset": 27,
      "surface": "聞い",
      "word": "聞く",
      "reading": "きい",
      "level": "N3"
    }
  },
  {
    "key": "write",
    "relation": "usage",
    "title": [
      "書いてある、書いて閉じた",
      "A notice and an action"
    ],
    "note": [
      "看板の文では、書かれた言葉が残っています。日記の文では、書いたあとで画面を閉じました。",
      "書いてある points to the words left on the sign. In the diary, 書いて leads to the next action, closing the screen."
    ],
    "left": {
      "passage": "bunki-graded-n3-river",
      "quote": "昔ここに渡し船があったと書いてある。",
      "nth": 0,
      "count": 1,
      "offset": 12,
      "surface": "書い",
      "word": "書く",
      "reading": "かい",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "そう書いて、画面を閉じた。",
      "nth": 0,
      "count": 1,
      "offset": 2,
      "surface": "書い",
      "word": "書く",
      "reading": "かい",
      "level": "N3"
    }
  },
  {
    "key": "rain",
    "relation": "usage",
    "title": [
      "雨の日、雨が降り出す",
      "A rainy day or the first drops?"
    ],
    "note": [
      "「雨の日」は、どんな日かを表します。「雨が降り出した」では、雨の始まりが分かります。",
      "雨の日 tells you what kind of day it was. 雨が降り出した catches the moment the rain started."
    ],
    "left": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "私は雨の日に、その店へ入りました。",
      "nth": 0,
      "count": 1,
      "offset": 2,
      "surface": "雨",
      "word": "雨",
      "reading": "あめ",
      "level": "N4"
    },
    "right": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "帰り道で雨が降り出した。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "雨",
      "word": "雨",
      "reading": "あめ",
      "level": "N3"
    }
  },
  {
    "key": "operate",
    "relation": "usage",
    "title": [
      "運営する、運営を担う",
      "Running the factory"
    ],
    "note": [
      "「工場を運営する」では、運営に「する」が続きます。「技術と運営を担う」では、運営が技術と並びます。",
      "In 工場を運営する, する turns 運営 into the action. In 技術と運営を担う, management is paired with technology."
    ],
    "left": {
      "passage": "bunki-read-n2-japan-us-chip-fab",
      "quote": "工場を運営するのは、半導体の生産を専門に行うグローバルファウンドリーズだ。",
      "nth": 0,
      "count": 1,
      "offset": 3,
      "surface": "運営",
      "word": "運営",
      "reading": "うんえい",
      "level": "N2"
    },
    "right": {
      "passage": "bunki-read-n2-japan-us-chip-fab",
      "quote": "資金は日本が出し、同社は技術と運営を担う。",
      "nth": 0,
      "count": 1,
      "offset": 15,
      "surface": "運営",
      "word": "運営",
      "reading": "うんえい",
      "level": "N2"
    }
  },
  {
    "key": "listen-while",
    "relation": "usage",
    "page": true,
    "title": [
      "鳥の声を聞きながら、何をした？",
      "What did the writer do while listening to the birds?"
    ],
    "note": [
      "ノートに書きました。「聞きながら」の後に、同時にするもう一つの動作を続けます。音楽を聞きながら歩きます。",
      "The writer took notes. Put the main action after 聞きながら. 音楽を聞きながら歩きます means “I walk while listening to music.”"
    ],
    "left": {
      "passage": "bunki-graded-n4-market",
      "quote": "「今朝」という言葉は知っていましたが、話し言葉で聞くのは初めてでした。",
      "nth": 0,
      "count": 1,
      "offset": 24,
      "surface": "聞く",
      "word": "聞く",
      "reading": "きく",
      "level": "N4"
    },
    "right": {
      "passage": "bunki-graded-n5-morning",
      "quote": "鳥の声を聞きながら、今日したいことをノートに書きました。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "聞き",
      "word": "聞く",
      "reading": "きき",
      "level": "N5",
      "phrase": "聞きながら"
    }
  },
  {
    "key": "asked",
    "relation": "usage",
    "page": true,
    "title": [
      "友達に聞かれた。質問したのは誰？",
      "Who asked “Do you believe in it?”"
    ],
    "note": [
      "「信じているの？」と質問したのは友達です。「友達に聞いた」に変えると、質問したのは自分です。",
      "My friend asked me, “Do you believe in it?” Change 聞かれた to 聞いた and the roles switch. 友達に聞いた means “I asked my friend.”"
    ],
    "left": {
      "passage": "bunki-graded-n4-market",
      "quote": "「今朝」という言葉は知っていましたが、話し言葉で聞くのは初めてでした。",
      "nth": 0,
      "count": 1,
      "offset": 24,
      "surface": "聞く",
      "word": "聞く",
      "reading": "きく",
      "level": "N4"
    },
    "right": {
      "passage": "bunki-graded-n3-gratitude-week",
      "quote": "友達に「信じているの？」と聞かれた。",
      "nth": 0,
      "count": 1,
      "offset": 13,
      "surface": "聞か",
      "word": "聞く",
      "reading": "きか",
      "level": "N3",
      "phrase": "聞かれた"
    }
  },
  {
    "key": "ask",
    "relation": "usage",
    "page": true,
    "title": [
      "生徒は何と聞いた？",
      "What did the student ask?"
    ],
    "note": [
      "「では、書いてあることは本当に起きたのですか」と聞きました。質問をそのまま伝えるときは、最後に「と」をつけます。",
      "The student asked whether the events really happened. Use と after the exact words of a question. 「何時ですか」と聞きました means “I asked what time it was.”"
    ],
    "left": {
      "passage": "bunki-graded-n4-market",
      "quote": "「今朝」という言葉は知っていましたが、話し言葉で聞くのは初めてでした。",
      "nth": 0,
      "count": 1,
      "offset": 24,
      "surface": "聞く",
      "word": "聞く",
      "reading": "きく",
      "level": "N4"
    },
    "right": {
      "passage": "bunki-graded-n3-kojiki-book",
      "quote": "「では、書いてあることは本当に起きたのですか」と生徒が聞いた。",
      "nth": 0,
      "count": 1,
      "offset": 27,
      "surface": "聞い",
      "word": "聞く",
      "reading": "きい",
      "level": "N3",
      "phrase": "聞いた"
    }
  },
  {
    "key": "offer",
    "relation": "usage",
    "page": true,
    "title": [
      "話している人、受け取る人",
      "Who talks? Who receives?"
    ],
    "note": [
      "「参拝者の雑談」では参拝者が話しています。「参拝者にふるまう」では、参拝者が大根をいただきます。",
      "In 参拝者の雑談 the visitors are chatting. In 参拝者にふるまう the に tells you who gets the food."
    ],
    "left": {
      "passage": "bunki-essay-n2-feel-jingu-musubi",
      "quote": "参拝者の雑談、維持管理の現実、撮影機材、編集作業などは、完成した静かな像の外に置かれやすい。",
      "nth": 0,
      "count": 1,
      "offset": 0,
      "surface": "参拝",
      "word": "参拝",
      "reading": "さんぱい",
      "level": "N2",
      "phrase": "参拝者の"
    },
    "right": {
      "passage": "bunki-read-n2-shoten-ganesha",
      "quote": "元日から供えられた大根をふろふきにして、御神酒と一緒に参拝者にふるまうのだ。",
      "nth": 0,
      "count": 1,
      "offset": 27,
      "surface": "参拝",
      "word": "参拝",
      "reading": "さんぱい",
      "level": "N2",
      "phrase": "参拝者に"
    }
  },
  {
    "key": "kigasuru",
    "relation": "usage",
    "page": true,
    "title": [
      "気がする、気になる",
      "A feeling or a worry?"
    ],
    "note": [
      "「見えるような気がする」は、そう感じること。「試験が気になる」は、試験のことが頭から離れないことです。",
      "見えるような気がする means “I feel as if I can see it.” Try 試験が気になる when an exam is on your mind."
    ],
    "left": {
      "passage": "bunki-graded-n4-letter",
      "quote": "それでも、その三行を読むと、知らない人の春が見えるような気がしました。",
      "nth": 0,
      "count": 1,
      "offset": 28,
      "surface": "気",
      "word": "気",
      "reading": "き",
      "level": "N4",
      "phrase": "気がしました"
    },
    "right": {
      "passage": "bunki-graded-n3-nakaima-diary",
      "quote": "来週の試験も気になる。",
      "nth": 0,
      "count": 1,
      "offset": 6,
      "surface": "気",
      "word": "気",
      "reading": "き",
      "level": "N3",
      "phrase": "気になる"
    }
  },
  {
    "key": "search-place",
    "relation": "usage",
    "page": true,
    "title": [
      "場所で？　場所を？",
      "Where did you look?"
    ],
    "note": [
      "「場所で」は何かが起きた所です。「同じ場所を三回探した」では、なくした物を探して、その場所を三回調べました。",
      "場所で sets the scene. In 同じ場所を三回探した, を marks the place you searched three times for something you lost."
    ],
    "left": {
      "passage": "bunki-graded-n5-morning",
      "quote": "知っている場所で言葉に再会すると、少し自分の言葉になったように感じました。",
      "nth": 0,
      "count": 1,
      "offset": 5,
      "surface": "場所",
      "word": "場所",
      "reading": "ばしょ",
      "level": "N5",
      "phrase": "場所で"
    },
    "right": {
      "passage": "bunki-graded-n4-bicycle",
      "quote": "私は同じ場所を三回探しました。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "場所",
      "word": "場所",
      "reading": "ばしょ",
      "level": "N4",
      "phrase": "場所を"
    }
  },
  {
    "key": "clock-photo",
    "relation": "usage",
    "page": true,
    "title": [
      "見たらわかった？　見ながら調べた？",
      "At a glance or side by side?"
    ],
    "note": [
      "時計を見ると、時刻がわかりました。写真を見ながら調べるときは、写真を見ることと調べることを同時にしています。",
      "時計を見ると introduces what you found out when you looked. 写真を見ながら means you kept looking at the photo as you searched."
    ],
    "left": {
      "passage": "bunki-graded-n5-station",
      "quote": "時計を見ると、七時五十分でした。",
      "nth": 0,
      "count": 1,
      "offset": 3,
      "surface": "見る",
      "word": "見る",
      "reading": "みる",
      "level": "N5",
      "phrase": "見ると"
    },
    "right": {
      "passage": "bunki-graded-n4-market",
      "quote": "家に帰ってから、撮った写真を見ながら言葉を調べました。",
      "nth": 0,
      "count": 1,
      "offset": 14,
      "surface": "見",
      "word": "見る",
      "reading": "み",
      "level": "N4",
      "phrase": "見ながら"
    }
  },
  {
    "key": "teach-tell",
    "relation": "usage",
    "page": true,
    "title": [
      "教えるのは人だけ？",
      "Can a small detail teach you?"
    ],
    "note": [
      "「技術を教える」のは先生や教材です。「観察が教えてくれる」なら、よく見たおかげで、次に何を読めばいいかがわかります。",
      "技術を教える means to teach a skill. In 観察が教えてくれる, looking closely gives you a clue about what to read next."
    ],
    "left": {
      "passage": "bunki-graded-n3-musubi-visual",
      "quote": "作業する手や素材が映っても、一つの技術を最初から最後まで教える教材ではない。",
      "nth": 0,
      "count": 1,
      "offset": 28,
      "surface": "教える",
      "word": "教える",
      "reading": "おしえる",
      "level": "N3"
    },
    "right": {
      "passage": "bunki-essay-n2-mountain",
      "quote": "そうした小さな観察が、次に読むべきものを教えてくれる。",
      "nth": 0,
      "count": 1,
      "offset": 20,
      "surface": "教え",
      "word": "教える",
      "reading": "おしえ",
      "level": "N2",
      "phrase": "教えてくれる"
    }
  },
  {
    "key": "water-sound",
    "relation": "usage",
    "page": true,
    "title": [
      "「雨」と「音」をどうつなぐ？",
      "How do you say “the sound of rain”?"
    ],
    "note": [
      "「雨の音」です。「水の音」と同じように、二つの名詞を「の」でつなぎます。飲むものには「を」。水を飲む、お茶を飲む。",
      "雨の音. Use の to join two nouns, as in 水の音. Use を for what you drink. 水を飲む means “drink water.” Try お茶を飲む for tea."
    ],
    "left": {
      "passage": "bunki-graded-n5-kitchen",
      "quote": "水の音も聞こえます。",
      "nth": 0,
      "count": 1,
      "offset": 0,
      "surface": "水",
      "word": "水",
      "reading": "みず",
      "level": "N5",
      "phrase": "水の音"
    },
    "right": {
      "passage": "bunki-graded-n5-morning",
      "quote": "私は水を飲んで、近くのパン屋へ歩きました。",
      "nth": 0,
      "count": 1,
      "offset": 2,
      "surface": "水",
      "word": "水",
      "reading": "みず",
      "level": "N5",
      "phrase": "水を飲んで"
    }
  },
  {
    "key": "want-to-go",
    "relation": "usage",
    "page": true,
    "title": [
      "「また行きたい」を丁寧に言うと？",
      "How would you say “I want to go back” politely?"
    ],
    "note": [
      "「また行きたいです」。「行きます」の「ます」を「たいです」に変えます。「聞きます」なら「聞きたいです」。",
      "また行きたいです. Replace ます in 行きます with たいです. Try it with 聞きます. 聞きたいです means “I want to listen.”"
    ],
    "left": {
      "passage": "bunki-graded-n4-bicycle",
      "quote": "取りに行く道で、私は「盗む」という言葉をもう一度確かめました。",
      "nth": 0,
      "count": 1,
      "offset": 3,
      "surface": "行く",
      "word": "行く",
      "reading": "いく",
      "level": "N4",
      "phrase": "行く"
    },
    "right": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "「ここへもう一度行きたい」「この景色は朝がいい」。",
      "nth": 0,
      "count": 1,
      "offset": 8,
      "surface": "行き",
      "word": "行く",
      "reading": "いき",
      "level": "N4",
      "phrase": "行きたい"
    }
  },
  {
    "key": "room-exit",
    "relation": "contrast",
    "page": true,
    "title": [
      "部屋で読む。出るときは？",
      "You read in the room. How do you say you leave it?"
    ],
    "note": [
      "「部屋を出る」です。読む場所は「部屋で」、出ていく場所は「部屋を」。店なら「店を出る」です。",
      "部屋を出る means “leave the room.” で marks where you read. With 出る, を marks the place you leave. Try 店を出る for leaving a shop."
    ],
    "left": {
      "passage": "bunki-graded-n5-kitchen",
      "quote": "私は隣の部屋で日本語の本を読んでいます。",
      "nth": 0,
      "count": 1,
      "offset": 4,
      "surface": "部屋",
      "word": "部屋",
      "reading": "へや",
      "level": "N5",
      "phrase": "部屋で"
    },
    "right": {
      "passage": "bunki-graded-n5-neighbour",
      "quote": "毎朝、六時に部屋を出ます。",
      "nth": 0,
      "count": 1,
      "offset": 6,
      "surface": "部屋",
      "word": "部屋",
      "reading": "へや",
      "level": "N5",
      "phrase": "部屋を"
    }
  },
  {
    "key": "going-home",
    "relation": "contrast",
    "page": true,
    "title": [
      "「家へ帰る」の「へ」を「に」にしてもいい？",
      "Can you also say 家に帰る?"
    ],
    "note": [
      "はい。家へ帰る、家に帰る、どちらも言えます。「へ」は向かう方向、「に」は帰る先を示します。ここでは「へ」を「え」と読みます。",
      "Both work. 家へ points the way home. 家に names home as the destination. Read the particle へ as え."
    ],
    "left": {
      "passage": "bunki-graded-n5-morning",
      "quote": "家へ帰る道で、昨日は分からなかった日本語の言葉を思い出しました。",
      "nth": 0,
      "count": 1,
      "offset": 0,
      "surface": "家",
      "word": "家",
      "reading": "いえ",
      "level": "N5",
      "phrase": "家へ"
    },
    "right": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "家に帰ってから調べると、同じ言葉が別の記事にも出てきました。",
      "nth": 0,
      "count": 1,
      "offset": 0,
      "surface": "家",
      "word": "家",
      "reading": "いえ",
      "level": "N4",
      "phrase": "家に"
    }
  },
  {
    "key": "reader-opens",
    "relation": "contrast",
    "page": true,
    "title": [
      "「開く」の前に「を」が付くのは、画面？　本？",
      "Which sentence tells us what someone opens?"
    ],
    "note": [
      "「『古事記』を開く」です。本を開くのは読む人。「画面が開く」では、画面のほうが開きます。ここではどちらも「ひらく」です。",
      "In 『古事記』を開く, the reader opens the book. In 画面が開く, the screen opens. Look just before ひらく for を or が."
    ],
    "left": {
      "passage": "bunki-graded-n3-feel-jingu-forest",
      "quote": "画面が開くと、先に届くのは説明ではなく、深い緑の気配である。",
      "nth": 0,
      "count": 1,
      "offset": 3,
      "surface": "開く",
      "word": "開く",
      "reading": "ひらく",
      "level": "N3",
      "phrase": "開くと"
    },
    "right": {
      "passage": "bunki-graded-n3-zoka-sanjin-morning",
      "quote": "朝の図書館で『古事記』を開くと、最初の場面は意外なほど短い。",
      "nth": 0,
      "count": 1,
      "offset": 12,
      "surface": "開く",
      "word": "開く",
      "reading": "ひらく",
      "level": "N3",
      "phrase": "開くと"
    }
  },
  {
    "key": "reading-result",
    "relation": "contrast",
    "page": true,
    "title": [
      "三行を読むと、何が見える気がした？",
      "What do the three lines bring to mind?"
    ],
    "note": [
      "知らない人の春です。「読むと」の後に、読んで感じたことが続きます。もう一つの文では、「全部読むこと」ができなかったのです。",
      "One reader can almost see a stranger’s spring. 読むと introduces what happens on reading. In the other story, 全部読むこと means “reading it all.”"
    ],
    "left": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "説明を全部読むことはできませんでしたが、地名と季節の言葉は分かりました。",
      "nth": 0,
      "count": 1,
      "offset": 5,
      "surface": "読む",
      "word": "読む",
      "reading": "よむ",
      "level": "N4",
      "phrase": "読むこと"
    },
    "right": {
      "passage": "bunki-graded-n4-letter",
      "quote": "それでも、その三行を読むと、知らない人の春が見えるような気がしました。",
      "nth": 0,
      "count": 1,
      "offset": 10,
      "surface": "読む",
      "word": "読む",
      "reading": "よむ",
      "level": "N4",
      "phrase": "読むと"
    }
  },
  {
    "key": "spring-invitation",
    "relation": "contrast",
    "page": true,
    "title": [
      "「また春に会う」を誘いのことばにすると？",
      "Invite someone to meet again in spring."
    ],
    "note": [
      "「また春に会いましょう」。会いますの「ます」を「ましょう」に替えて誘います。古本屋の文で何度も出会うのは、同じことばです。",
      "また春に会いましょう means “Let’s meet again in spring.” Swap ます in 会います for ましょう. In the bookshop story, the writer keeps meeting the same word."
    ],
    "left": {
      "passage": "bunki-graded-n4-bookshop",
      "quote": "しかし、違う場所で何度も会うと、その言葉は少しずつ道になります。",
      "nth": 0,
      "count": 1,
      "offset": 12,
      "surface": "会う",
      "word": "会う",
      "reading": "あう",
      "level": "N4",
      "phrase": "会うと"
    },
    "right": {
      "passage": "bunki-graded-n4-letter",
      "quote": "「元気にしています」「桜がきれいでした」「また春に会いましょう」。",
      "nth": 0,
      "count": 1,
      "offset": 25,
      "surface": "会い",
      "word": "会う",
      "reading": "あい",
      "level": "N4",
      "phrase": "会いましょう"
    }
  },
  {
    "key": "quiet-greeting",
    "relation": "contrast",
    "page": true,
    "title": [
      "小さい声（　）「おはようございます」と言いました。",
      "Which fits the gap, を or で?"
    ],
    "note": [
      "「小さい声で」です。「声で」はどんな声で言ったか、「鳥の声を」は何を聞いたかを示します。",
      "Say 小さい声で to tell how you spoke. In 鳥の声を聞く, を points to what you heard, the birdsong."
    ],
    "left": {
      "passage": "bunki-graded-n5-morning",
      "quote": "鳥の声を聞きながら、今日したいことをノートに書きました。",
      "nth": 0,
      "count": 1,
      "offset": 2,
      "surface": "声",
      "word": "声",
      "reading": "こえ",
      "level": "N5",
      "phrase": "声を"
    },
    "right": {
      "passage": "bunki-graded-n5-neighbour",
      "quote": "私も小さい声で「おはようございます」と言いました。",
      "nth": 0,
      "count": 1,
      "offset": 5,
      "surface": "声",
      "word": "声",
      "reading": "こえ",
      "level": "N5",
      "phrase": "声で"
    }
  }
];

const MODES = new Set(['explore', 'after-attempt']);
const LEVELS = new Set(['N5', 'N4', 'N3', 'N2', 'N1']);
const IDENTITY = Object.freeze([
  'passage',
  'quote',
  'nth',
  'count',
  'offset',
  'surface',
  'word',
  'reading',
]);

const isObject = (value) => typeof value === 'object' && value !== null;
const aborted = (signal) => Boolean(signal?.aborted);

// Index and difficulty level are hints, not identity; the user's index is replaced with 0.
function withIndex(anchor) {
  return {
    passage: anchor.passage,
    quote: anchor.quote,
    nth: anchor.nth,
    count: anchor.count,
    offset: anchor.offset,
    surface: anchor.surface,
    word: anchor.word,
    reading: anchor.reading,
    level: anchor.level,
    index: 0,
  };
}

// Strict field equality keeps JSON types intact, so an untrusted origin cannot match by coercion.
function sameIdentity(anchor, side) {
  return IDENTITY.every((field) => anchor[field] === side[field]);
}

function bothEligible(eligible, source, target) {
  const sourceOkay = eligible(source) === true;
  const targetOkay = eligible(target) === true;
  return sourceOkay && targetOkay;
}

/** Candidate origins for a general reading, never evidence. Each still
 * needs the exact original and an independently admissible destination. */
export function readingStarts() {
  return NOTES.flatMap(({ page, left, right }) =>
    page || left.passage === right.passage ? [] : [withIndex(left), withIndex(right)]);
}

/** Other witnesses of this exact occurrence, in authored order, without titles or notes. */
export function partnerHints(origin, mode) {
  try {
    if (!MODES.has(mode) || !isObject(origin)) return [];
    const hints = [];
    for (const note of NOTES) {
      if (note.page) continue;
      if (sameIdentity(origin, note.left)) {
        hints.push({ key: note.key, passage: note.right.passage });
      } else if (sameIdentity(origin, note.right)) {
        hints.push({ key: note.key, passage: note.left.passage });
      }
    }
    return hints;
  } catch {
    return [];
  }
}

/** What a grammar or particle page opens: one chosen pair, still to be proved on both originals like any other. */
export function pagePair(key) {
  const note = NOTES.find((entry) => entry.page && entry.key === key);
  if (note === undefined) return null;
  const origin = withIndex(note.left);
  const { word, reading, passage } = origin;
  const choice = Object.freeze({ key, relation: note.relation,
    origin: Object.freeze(origin), target: Object.freeze(withIndex(note.right)) });
  return { source: { word, reading, passage }, choices: Object.freeze([choice]), active: choice };
}

/** The pair for one key, or null when either witness is absent, stale or no longer eligible. */
export async function readPair(key, options) {
  try {
    const { origin, mode, eligible, loadArticle, signal } = options ?? {};
    if (!MODES.has(mode) || !isObject(origin)) return null;
    const note = NOTES.find((entry) => entry.key === key);
    if (note === undefined) return null;

    let source;
    let target;
    if (sameIdentity(origin, note.left)) {
      source = note.left;
      target = note.right;
    } else if (sameIdentity(origin, note.right)) {
      source = note.right;
      target = note.left;
    } else {
      return null;
    }

    if (typeof eligible !== 'function' || typeof loadArticle !== 'function') return null;
    if (aborted(signal)) return null;
    if (!bothEligible(eligible, source.passage, target.passage)) return null;
    if (aborted(signal)) return null;

    const articles = new Map();
    for (const id of new Set([source.passage, target.passage])) {
      const article = await loadArticle(id, { signal });
      if (aborted(signal)) return null;
      articles.set(id, article);
    }

    if (!bothEligible(eligible, source.passage, target.passage)) return null;
    if (aborted(signal)) return null;

    const sourceArticle = articles.get(source.passage);
    const targetArticle = articles.get(target.passage);
    // resolveOccurrence proves the full witness still exists; the index is then read from the source.
    const sourceIndex = resolveOccurrence(sourceArticle, withIndex(origin));
    if (sourceIndex === null) return null;
    const targetIndex = resolveOccurrence(targetArticle, withIndex(target));
    if (targetIndex === null) return null;

    const originOccurrence = makeOccurrence(sourceArticle, sourceIndex);
    const targetOccurrence = makeOccurrence(targetArticle, targetIndex);
    if (originOccurrence === null || targetOccurrence === null) return null;

    return {
      key: note.key,
      relation: note.relation,
      origin: originOccurrence,
      target: targetOccurrence,
      title: [...note.title],
      note: [...note.note],
    };
  } catch {
    return null;
  }
}
