// The design layer over the real particle content (lib/data.js). Nothing here changes what a particle teaches:
// it says where each one sits on the path, what its force looks like, and how each real example is cut so the
// stage knows which word the particle is holding.
//
//   seg   the example, cut: [marked phrase]{particle}(second phrase). With the marks stripped it must equal the
//         example's own text (tools/check.mjs proves all 53).
//   m     the motion that example gets (lib/dust.js has one force per name).
//   feel  one new line per particle for the stage (new copy, for review).
//   pull  the line that draws you on to the next particle on the path (new copy, for review).
//   kin   the side-by-side: this particle's example beside a real example of a neighbour (indexes into ex).
(function () {
  'use strict';
  // The path: each step is a contrast with the one before.
  var PATH = ['wa', 'ga', 'wo', 'ni', 'de', 'e', 'kara', 'made', 'yori', 'to', 'ya', 'mo', 'no', 'ka', 'ne', 'yo', 'ba', 'shi'];

  // Six print pigments. d: on paper (day). n: on konshi (night).
  var PIG = {
    ai:      { ja: '藍',   d: '#1f4a86', n: '#7fa9e6', deep: '#12294f' },
    shu:     { ja: '朱',   d: '#c63d27', n: '#f0795e', deep: '#7e1f12' },
    rokusho: { ja: '緑青', d: '#1f7868', n: '#6fcab1', deep: '#0f4239' },
    yamabuki:{ ja: '山吹', d: '#c2800f', n: '#f1c765', deep: '#7a5206' },
    murasaki:{ ja: '紫',   d: '#57448c', n: '#b09ee6', deep: '#2c2152' },
    beni:    { ja: '紅',   d: '#b02f58', n: '#ef86a4', deep: '#6a1532' },
  };
  var PIG_ORDER = ['ai', 'shu', 'rokusho', 'yamabuki', 'murasaki', 'beni'];

  var D = {
    wa: { pig: 'ai', romaji: 'wa',
      feel: ['Opens the stage. Everything after is about this.', 'ここで話の舞台が開く。'],
      pull: ['は opens the stage. が points at one thing on it.', '「は」は舞台を開く。「が」はその中の一つを指す。'],
      ex: [{ seg: '[猫]{は}昼によく眠る。', m: 'beam' }, { seg: '泳げるけど、[海で]{は}泳がない。', m: 'apart' }],
      kin: { id: 'ga', a: 0, b: 0, line: ['は: cats are what we are talking about. が: rain is the thing that is falling.', '「は」は、何の話か。「が」は、何がそうするのか。'] }, waga: true },
    ga: { pig: 'shu', romaji: 'ga',
      feel: ['Points. This one.', 'これだ、と指す。'],
      pull: ['が names who acts. を names what is acted on.', '「が」は動作をする人。「を」は動作を受けるもの。'],
      ex: [{ seg: '[雨]{が}降っている。', m: 'point' }, { seg: '[私]{が}行きます。', m: 'point2' }, { seg: '荷物は[大きい]{が}、(軽い)。', m: 'turn' }],
      kin: { id: 'mo', a: 1, b: 0, line: ['One sound apart. が: I am the one who goes. も: I go as well.', '一字の違い。「が」は、行くのは私。「も」は、私も一緒に。'] }, waga: true },
    wo: { pig: 'rokusho', romaji: 'o',
      feel: ['Takes hold of what the action touches.', '動作が手に取るもの。'],
      pull: ['を is what you act on. に is where it lands.', '「を」は動作の対象。「に」は行き着く先。'],
      ex: [{ seg: '[本]{を}(読む)。', m: 'take' }, { seg: '[公園]{を}歩いた。', m: 'ribbon' }, { seg: '駅前で[バス]{を}降りた。', m: 'leave' }],
      kin: { id: 'ni', a: 0, b: 4, line: ['を: the book is what gets read. に: the friend is who the key reaches.', '「を」は読まれる本。「に」は鍵が届く相手。'] } },
    ni: { pig: 'yamabuki', romaji: 'ni',
      feel: ['Where things land.', 'ものごとが行き着く点。'],
      pull: ['に is where you end up. で is where you do it.', '「に」は着く所。「で」はする所。'],
      ex: [
        { seg: '[学校]{に}行く。', m: 'land' }, { seg: '昼ご飯を[食べ]{に}行く。', m: 'aim' }, { seg: '猫は[庭]{に}いる。', m: 'rest' },
        { seg: '[七時]{に}起きる。', m: 'tick' }, { seg: '[友だち]{に}(鍵)を渡した。', m: 'pass' }, { seg: '[寝る前]{に}本を読む。', m: 'before' },
        { seg: '[温かいうち]{に}どうぞ。', m: 'span' }, { seg: '[今日のうち]{に}返事をします。', m: 'limit' }, { seg: '[近いうち]{に}また会おう。', m: 'near' },
      ],
      kin: { id: 'de', a: 0, b: 0, line: ['に: the school is where you arrive. で: the university is where the studying happens.', '「に」は着く学校。「で」は学ぶ場所。'] } },
    de: { pig: 'murasaki', romaji: 'de',
      feel: ['The ground an action stands on, and the thing it works through.', '動作の舞台、そして手段。'],
      pull: ['で is where the action is. へ is which way you go.', '「で」は動作の場所。「へ」は進む方向。'],
      ex: [{ seg: '[大学]{で}日本語を学ぶ。', m: 'arena' }, { seg: '[箸]{で}(ご飯)を食べる。', m: 'through' }, { seg: '[紙]{で}(箱)を作った。', m: 'become' }, { seg: '[三人]{で}帰った。', m: 'group' }],
      kin: { id: 'ni', a: 0, b: 2, line: ['で: something is done there. に: something simply is there.', '「で」は、そこで何かをする。「に」は、そこにいる。'] } },
    e: { pig: 'beni', romaji: 'e',
      feel: ['The heading, not the arrival.', '着く所より、向かう方角。'],
      pull: ['へ looks ahead. から looks back to where it began.', '「へ」は行く先を見る。「から」は出発点を見る。'],
      ex: [{ seg: '鳥が[北]{へ}飛んだ。', m: 'head' }, { seg: '[母]{へ}(手紙)を書いた。', m: 'send' }],
      kin: { id: 'ni', a: 0, b: 0, line: ['へ: north is the heading. に: the school is where you arrive.', '「へ」は向かう方角。「に」は着く所。'] } },
    kara: { pig: 'ai', romaji: 'kara',
      feel: ['Where it starts.', 'ここから始まる。'],
      pull: ['から opens the stretch. まで closes it.', '「から」で始まり、「まで」で終わる。'],
      ex: [{ seg: '[駅]{から}歩いた。', m: 'from' }, { seg: '授業は[九時]{から}です。', m: 'after' }, { seg: '[手を洗って]{から}(食べた)。', m: 'then' }, { seg: '[寒い]{から}、(窓を閉めた)。', m: 'then' }],
      kin: { id: 'made', a: 0, b: 0, line: ['The same station. から: the walk starts there. まで: the run ends there.', '同じ駅。「から」はそこが始まり。「まで」はそこが終わり。'] } },
    made: { pig: 'shu', romaji: 'made',
      feel: ['Where it stops.', 'ここで止まる。'],
      pull: ['まで is a limit. より is a yardstick.', '「まで」は限界。「より」は比べる基準。'],
      ex: [{ seg: '[駅]{まで}走った。', m: 'until' }, { seg: '[五時]{まで}働く。', m: 'untilTime' }, { seg: '[五時]{まで}に帰る。', m: 'deadline' }],
      kin: { id: 'kara', a: 1, b: 1, line: ['まで: work runs up to five and stops. から: class runs from nine onward.', '「まで」は五時で終わる。「から」は九時に始まる。'] } },
    yori: { pig: 'rokusho', romaji: 'yori',
      feel: ['The mark you measure against.', '比べるときの基準。'],
      pull: ['より measures one against another. と puts them side by side.', '「より」は比べる。「と」は並べる。'],
      ex: [{ seg: '(飛行機)は[船]{より}速い。', m: 'than' }, { seg: '[午後三時]{より}開演します。', m: 'after' }],
      kin: { id: 'kara', a: 1, b: 1, line: ['Both mark a start. より is the formal notice. から is everyday speech.', 'どちらも始まりを示す。「より」は改まった案内、「から」は普段の言い方。'] } },
    to: { pig: 'yamabuki', romaji: 'to',
      feel: ['Binds two together.', '二つを結ぶ。'],
      pull: ['と names everything. や leaves the list open.', '「と」は全部を挙げる。「や」は例だけを挙げる。'],
      ex: [{ seg: '[春になる]{と}、(花が咲く)。', m: 'then' }, { seg: '[友だち]{と}(帰った)。', m: 'bind' }, { seg: '[パン]{と}(卵)を買った。', m: 'bind' }, { seg: '[行く]{と}言った。', m: 'quote' }],
      kin: { id: 'ya', a: 2, b: 0, line: ['と: bread and eggs. や: meat, vegetables, and other things too.', '「と」はパンと卵。「や」は肉や野菜、ほかにも。'] } },
    ya: { pig: 'murasaki', romaji: 'ya',
      feel: ['A few, and more besides.', '例を挙げて、ほかにも。'],
      pull: ['や hints at more. も adds one more outright.', '「や」はほかにもあると示す。「も」ははっきり加える。'],
      ex: [{ seg: '[肉]{や}(野菜)を買った。', m: 'etc' }, { seg: '机に[本]{や}(雑誌)などがある。', m: 'etc' }],
      kin: { id: 'to', a: 0, b: 2, line: ['や: meat, vegetables, and other things too. と: bread and eggs.', '「や」は肉や野菜、ほかにも。「と」はパンと卵。'] } },
    mo: { pig: 'beni', romaji: 'mo',
      feel: ['This one too.', 'これも同じ。'],
      pull: ['も adds. の ties one thing to another.', '「も」は加える。「の」はつなぐ。'],
      ex: [{ seg: '[私]{も}行きます。', m: 'also' }, { seg: '財布に[一円]{も}ない。', m: 'none' }],
      kin: { id: 'ga', a: 0, b: 1, line: ['One sound apart. も: I go as well. が: I am the one who goes.', '一字の違い。「も」は、私も一緒に。「が」は、行くのは私。'] } },
    no: { pig: 'ai', romaji: 'no',
      feel: ['Ties one noun to another.', '名詞と名詞をつなぐ。'],
      pull: ['の asks for the reason. か turns a sentence into a question.', '「の」は説明を求める。「か」は文を質問にする。'],
      ex: [{ seg: 'これは[母]{の}(鞄)です。', m: 'tie' }, { seg: '[泳ぐ]{の}が好きだ。', m: 'wrap' }, { seg: 'どうして[泣いている]{の}？', m: 'ask' }],
      kin: { id: 'ka', a: 2, b: 0, line: ['の: asking for the reason behind what you see. か: simply asking.', '「の」は見たことの説明を求める。「か」はただ尋ねる。'] } },
    ka: { pig: 'shu', romaji: 'ka',
      feel: ['A question, or a fork.', '問い、または選択。'],
      pull: ['か asks. ね checks what you already think.', '「か」は尋ねる。「ね」は確かめる。'],
      ex: [{ seg: '[行きます]{か}。', m: 'ask' }, { seg: '[お茶]{か}(水)をください。', m: 'fork' }],
      kin: { id: 'ne', a: 0, b: 1, line: ['か: asking whether you are going. ね: checking that nine is right.', '「か」は行くかどうかを尋ねる。「ね」は九時でいいかを確かめる。'] } },
    ne: { pig: 'rokusho', romaji: 'ne',
      feel: ['Reaches for the other person.', '相手に手を伸ばす。'],
      pull: ['ね shares what you both feel. よ hands over what they may not know.', '「ね」は気持ちを分かち合う。「よ」は相手に知らせる。'],
      ex: [{ seg: '[いい天気です]{ね}。', m: 'share' }, { seg: '集合は[九時です]{ね}。', m: 'share' }],
      kin: { id: 'yo', a: 0, b: 1, line: ['ね: we both feel it. よ: I am telling you.', '「ね」は二人で感じること。「よ」は私から伝えること。'] } },
    yo: { pig: 'yamabuki', romaji: 'yo',
      feel: ['Hands the listener something to know.', '相手に知らせる。'],
      pull: ['よ tells them. ば says what it depends on.', '「よ」は知らせる。「ば」は条件を示す。'],
      ex: [{ seg: '[足元が滑りやすい]{よ}。', m: 'tell' }, { seg: '[大丈夫だ]{よ}。', m: 'tell' }],
      kin: { id: 'ne', a: 1, b: 0, line: ['よ: I am telling you. ね: we both feel it.', '「よ」は私から伝えること。「ね」は二人で感じること。'] } },
    ba: { pig: 'murasaki', romaji: 'ba',
      feel: ['If this, then that.', 'もしこうなら、こうなる。'],
      pull: ['ば gives the condition. し lines up the reasons.', '「ば」は条件を示す。「し」は理由を並べる。'],
      ex: [{ seg: '説明を[読め]{ば}(分かる)。', m: 'gate' }, { seg: '[安けれ]{ば}(買う)。', m: 'gate' }],
      kin: { id: 'to', a: 1, b: 0, line: ['ば: on this condition, I buy. と: when spring comes, flowers bloom.', '「ば」は、安いという条件で買う。「と」は、春になると花が咲く。'] } },
    shi: { pig: 'beni', romaji: 'shi',
      feel: ['One point, and another.', '一つ、そしてもう一つ。'],
      pull: ['Back to the start. は is where a sentence opens.', 'はじめに戻る。「は」から文が始まる。'],
      ex: [{ seg: 'この店は[安い]{し}、(駅にも近い)。', m: 'stack' }, { seg: '[雨だ]{し}、(今日はやめよう)。', m: 'stack' }],
      kin: { id: 'kara', a: 1, b: 3, line: ['し: one reason among several. から: the reason.', '「し」はいくつかある理由の一つ。「から」はその理由。'] } },
  };

  // The は and が side-by-side uses the app's own grammar row (BUNKI_WA_GA): 象は鼻が長い。
  var WAGA = { seg: '[象]{は}(鼻){が}長い。', m: 'both' };

  function cut(seg) {
    var out = [], re = /\[([^\]]+)\]|\{([^}]+)\}|\(([^)]+)\)|([^\[\]{}()]+)/g, m;
    while ((m = re.exec(seg))) out.push(m[1] ? { r: 'm', t: m[1] } : m[2] ? { r: 'p', t: m[2] } : m[3] ? { r: 'b', t: m[3] } : { r: 't', t: m[4] });
    return out;
  }
  var plain = function (seg) { return seg.replace(/[\[\]{}()]/g, ''); };

  var src = window.BUNKI_PARTICLES || [];
  var byId = {};
  src.forEach(function (p) { byId[p.id] = p; });
  var list = PATH.map(function (id, i) {
    var p = byId[id], d = D[id];
    return {
      id: id, n: i + 1, p: p.p, r: p.r, romaji: d.romaji, role: p.role, roleJa: p.roleJa, exp: p.exp, expJa: p.expJa,
      pig: d.pig, feel: d.feel, pull: d.pull, kin: d.kin, waga: !!d.waga, next: PATH[(i + 1) % PATH.length], prev: PATH[(i + PATH.length - 1) % PATH.length],
      ex: p.ex.map(function (ex, k) {
        var x = d.ex[k] || { seg: ex.ja, m: 'land' };
        return { use: ex.use, ja: ex.ja, en: ex.en, context: ex.context || '', seg: x.seg, m: x.m, parts: cut(x.seg), pig: PIG_ORDER[(PIG_ORDER.indexOf(d.pig) + k) % PIG_ORDER.length] };
      }),
    };
  });
  var map = {};
  list.forEach(function (p) { map[p.id] = p; });
  var g = window.BUNKI_WA_GA || { ex: [{ ja: plain(WAGA.seg), en: '' }], note: '' };
  window.BUNKI_DESIGN = {
    path: PATH, list: list, map: map, pig: PIG, pigOrder: PIG_ORDER, cut: cut, plain: plain,
    waga: { ja: g.ex[0].ja, en: g.ex[0].en, seg: WAGA.seg, m: WAGA.m, parts: cut(WAGA.seg), note: g.note, ask: g.ex[1] || null, title: [g.mEn || '', g.mJa || ''] },
  };
})();
