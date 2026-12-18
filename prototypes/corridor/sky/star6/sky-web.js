/* 宙 — a word opened: the constellation.
 * A word opens into its own characters. Each character says what it means and what it is made of, and gathers
 * only the words that carry it, with that character marked in each. Words linked by meaning carry the stored
 * note that says how. Nothing arrives or leaves on a timer: the family stays until the learner lets go.
 * Every relation shown is stored in the app's data or is a plain equality over stored fields.
 *   Among the stars (星) this file holds what is said in type outside the sky itself: the line at the foot (margin, whyLine: what a touched word is made of, read from the checked table; a little
 * larger on a soft ground of the sky's own colour since builder 4), the key to the two kinds of line while a kanji is touched (.skey), the small card beside a word touched a second time where it
 * floats (.wcard: the sky stays lit), the trail, and the taps (web.tap: 's' a star, 'sw' a word of the touched star or the partner kanji written past it, 'sa' "see all" in a family's title).
 *   (star6, 2026-11-14) THE WORD'S OWN VIEW. One touch on a word, on a touched kanji's ring or where it floats, opens that word in the middle of the view (W.starWordOpen in sky-world.js); it
 * no longer takes a touch to read it at the foot and a second to fly along it, and the small card is no longer reached. This file holds the taps ('vw' a word beside the open word, 'vk' one of
 * its kanji, 'vv' the word itself, which is no door), the type under the open word (.wvcap: meaning, level, how it is made, a sentence, the door to its page), the trail, which now shows
 * words as well as kanji, and the foot line that says what a touch does from there.
 *   (round 2, 2026-11-14) 'vk' is now a kanji's NAME beside the open word (or "10 more · go to 火" under its words), never a kanji of the large word: the large word is no door. Under the pointer
 * a name says where it goes (setTip: "go to 沸"), and the foot line names the kanji and where their names stand (wordFootOf). A second click never closes the word (sky-world.js wordHeld, onUp).
 * Every reading this file writes (the foot line, the note under the pointer, what is said aloud) is the one the world shows (rdS: W.rdS, sky-world.js readShown). */
(function () {
  'use strict';
  const T = window.BunkiSky.tools, clamp = T.clamp, lerp = T.lerp, spring = T.spring, smooth = T.smooth;
  const pl = (n, one, many) => n + ' ' + (n === 1 ? one : many);   // "1 character", "2 characters"
  const radBody = [1, 1, 1];   // (2026-11-25) the colour of the rest of a character whose shared part has no colour of its own: see the item draw
  const HAN = /[㐀-鿿豈-﫿]/;
  const TXT = {
    ja: { sky: '宙', sealName: { star: 'ほし', form: 'かたち', sound: 'おと', mean: 'ぶしゅ', read: 'よみ', gram: 'ぶんぽう', far: 'ぜんたい', near: 'ちかく', over: 'うえから', down: 'おりる', front: 'しょうめん' }, lensStar: '星：漢字は星、部首の家族は星座、言葉は星と星を結ぶ線', hintStar: '星に触れると、その字の言葉が灯る　・　二本指かドラッグで空を動かす　・　ピンチで近づく', hintStarTouch: '星に触れると、その字の言葉が灯る　・　なぞって空を動かす　・　ピンチで近づく', starOwn: '金の線はあなたの言葉', starLit: (ch, n, all, more) => ch + ' の言葉 ' + (n < all ? n + ' / ' + all : all) + (more ? '　・　星にもう一度触れると続きが出る' : '') + '　・　言葉に触れると、その言葉が開く', wordFoot: (ks, where, rows, touch) => (ks.length ? ({ side: '横の ', sides: '左右の ', around: 'まわりの ', under: '下の ' })[where] + ks.join('・') + ' に触れるとその字へ　・　' : '') + (rows ? 'ほかの言葉に触れると、その言葉が開く　・　' : '') + (touch ? '空に触れると一つ戻る' : 'Esc で一つ戻る'), goTo: (ch) => ch + ' の星へ', starKey: ['赤：部首の筆の線', '金：二つの漢字を結ぶ言葉'], sayStar: (ch, m, n) => ch + (m ? '、' + m : '') + '、言葉 ' + n, sayAlong: (w, ch) => w + '：' + ch + ' の星へ', starFar: '星座の全体を見る', starNear: '近くへ戻る', open: 'ページを開く', more: (n) => 'ほか ' + n, hint: '二本指かドラッグで空を動かす　・　ピンチで奥へ　・　言葉に触れると開く', hintOver: 'なぞって見回す。名前や尾根を押すと降りる。', hintOverTouch: '名前や尾根に触れると降りる。', lensMean: '部：部首の家族（部首は多くの場合、字の意味の手がかり）', hubMean: ['部首の家族', '多くの場合、字の意味の手がかり'], headLegend: '筆書きの一字は、その字が最初の漢字である言葉の見出し', famFly: 'スクロールで奥の字へ　・　ドラッグで回す', famChars: (c) => c + '字', famCount: (c, w, s) => 'これらの字をもつ言葉 ' + w + '語' + (s ? '　·　うち ' + s + '語がここに立つ' : ''), carriers: (c) => 'この部品をもつ字 ' + c + '字', door: (k, n) => n + '字のうち ' + k + '字　·　家族をすべて見る', doorAll: (n) => '全' + n + '字　·　家族をすべて見る', doorPart: (k, n) => n + '字のうち ' + k + '字　·　すべて見る', doorShort: (n) => '全' + n + '字', radOf: (r, name, n) => '部首 ' + r + (name ? '（' + name + '）' : '') + '　·　' + n + '字　·　家族をすべて見る', radLone: (r, name) => '部首 ' + r + (name ? '（' + name + '）' : '') + '　·　この部首の字はこの一字', isRad: (n) => 'この字は部首　·　' + n + '字　·　家族をすべて見る', place: '宙のその場所へ', noLevel: '級なし', seeFamily: '家族をすべて見る', sayFamily: (name, n) => name + '：' + n + '字。家族をすべて見る', sayOpenFam: (name, n) => name + ' の家族を開いた。' + n + '字。', overNames: '部首を押すと仲間が開く。', asRad: (name, n) => '部首「' + name + '」として ' + n + '字　·　家族をすべて見る', moonOrFlesh: 'つき、または にくづき（体）', ownLegend: 'いちばん大きな言葉はあなたの言葉。いつもそばにある', pathLegend: '赤い糸は、開いた言葉の道', overLegend: '空を押すと元の場所へ。', legendParts: 'この字の部品', legendOwn: 'この字をもつ言葉と、同じ部品をもつ字', legendEx: '例文の言葉', legendCarry: 'この部品をもつ字', skyLabel: '言葉の宙。Tab で見えている言葉へ進む。', reach: '見えているもの', reachOver: '降りる場所', sayOpen: (w, parts, n) => w + ' を開いた。' + (parts ? '字：' + parts + '。' : '') + (n ? 'つながる言葉 ' + n + '。' : ''), sayBack: '宙へ戻った。', sayDown: (w) => w + ' のあたりへ降りる', hintTouch: 'なぞって見回す　・　指を広げて奥へ　・　言葉に触れると開く', hintTurn: 'ドラッグで回す　・　宙か空に触れると放す', over: '上から見る', down: '中へ降りる', front: '正面へ戻る', lensForm: '形：字の家族の順', gram: '文法を見上げる', gramWords: 'この例文の言葉', ctxMore: '次の文', seenIn: '出典', lensSound: '音：よみの順', lensRead: '読：出会った文章ごと', out: 'この字は字の表にまだありません', both: (p) => 'どちらも「' + p + '」をもつ', sound: '音', rad: '部首', homo: '同じ音', legendCord: 'この言葉の字', legendFam: '同じ字をもつ言葉', legendSem: '意味のつながり', legendTurn: 'ドラッグで回す', words: (n) => n + ' 語', strokes: (n) => n + ' 画', back: '宙へ戻る',
      rel: { syn: '類義', ant: '対義', reg: '語感', fam: '同族', col: '共起', thm: '主題' } },
    en: { sky: '宙', sealName: { star: 'stars', form: 'form', sound: 'sound', mean: 'radicals', read: 'reading', gram: 'grammar', far: 'wide', near: 'near', over: 'above', down: 'down', front: 'front' }, lensStar: '星: every kanji is a star, a constellation is a radical family, a word is the line between its stars', hintStar: 'Touch a star and its words light up　・　move the sky with two fingers, or drag it　・　pinch to come nearer', hintStarTouch: 'Touch a star and its words light up　・　drag to move the sky　・　pinch to come nearer', starOwn: 'gold lines are your own words', starLit: (ch, n, all, more) => (n < all ? n + ' of ' + all + ' words with ' + ch : all + (all === 1 ? ' word with ' : ' words with ') + ch) + (more ? '　・　touch the star again for more' : '') + '　・　touch a word to open it', wordFoot: (ks, where, rows, touch) => (ks.length ? 'touch ' + (ks.length > 1 ? ks.slice(0, -1).join(', ') + ' or ' + ks[ks.length - 1] : ks[0]) + ({ side: ' at the side', sides: ' at the sides', around: ' beside the word', under: ' under the word' })[where] + ' to go to that kanji　・　' : '') + (rows ? 'touch another word to open it　・　' : '') + (touch ? 'touch the empty sky to step back' : 'Esc steps back'), goTo: (ch) => 'go to ' + ch, starKey: ['red: the radical, as it is written', 'gold: a word joining two kanji'], sayStar: (ch, m, n) => ch + (m ? ': ' + m : '') + ', ' + n + (n === 1 ? ' word' : ' words'), sayAlong: (w, ch) => w + ': to the star ' + ch, starFar: 'See all the constellations', starNear: 'Come back near', open: 'Open the page', more: (n) => n + ' more', hint: 'Move the sky with two fingers, or drag it　・　pinch to go deeper　・　touch a word to open it', hintOver: 'Drag to turn. Choose a name or ridge to descend.', hintOverTouch: 'Tap a name or ridge to descend.', lensMean: 'Radical families: the radical usually hints at the meaning', hubMean: ['Radical families', 'the radical usually hints at the meaning'], headLegend: 'a brush-written character heads the words whose first kanji it is', famFly: 'scroll to fly in among them　・　drag to turn', famChars: (c) => pl(c, 'character', 'characters'), famCount: (c, w, s) => pl(w, 'word uses', 'words use') + (c === 1 ? ' it' : ' one of them') + (s ? '　·　' + s + (s === 1 ? ' begins' : ' begin') + ' here' : ''), carriers: (c) => pl(c, 'character carries', 'characters carry') + ' this part', door: (k, n) => k + ' of ' + n + '　·　see the whole family', doorAll: (n) => 'all ' + n + ' characters　·　see the whole family', doorPart: (k, n) => k + ' of ' + n + '　·　see all', doorShort: (n) => 'all ' + n, radOf: (r, name, n) => 'radical ' + r + (name ? ' ' + name : '') + '　·　' + pl(n, 'character', 'characters') + '　·　see the whole family', radLone: (r, name) => 'radical ' + r + (name ? ' ' + name : '') + '　·　the only character of its radical', isRad: (n) => 'this character is a radical　·　' + pl(n, 'character', 'characters') + '　·　see the whole family', place: 'Go to its place in the sky', noLevel: 'no level', seeFamily: 'see the whole family', sayFamily: (name, n) => name + ': ' + pl(n, 'character', 'characters') + '. See the whole family', sayOpenFam: (name, n) => 'Opened the family of ' + name + '. ' + pl(n, 'character', 'characters') + '.', overNames: 'A radical opens its family.', asRad: (name, n) => 'as the radical ' + name + ': ' + pl(n, 'character', 'characters') + '　·　see the whole family', moonOrFlesh: 'moon, or flesh written 月', ownLegend: 'the largest words are your own and stay near you', pathLegend: 'the red thread joins the words you opened', overLegend: 'Touch the sky to return.', legendParts: 'the parts of this character', legendOwn: 'words that carry it, and characters that share a part', legendEx: 'words in its examples', legendCarry: 'characters that carry this part', skyLabel: 'The sky of words. Tab reaches the words in view.', reach: 'In view', reachOver: 'Places to come down', sayOpen: (w, parts, n) => 'Opened ' + w + '. ' + (parts ? 'Characters: ' + parts + '. ' : '') + (n ? pl(n, 'related word', 'related words') + ' shown.' : ''), sayBack: 'Back in the sky.', sayDown: (w) => 'Come down near ' + w, hintTouch: 'Drag to look around　・　spread two fingers to go deeper　・　touch a word', hintTurn: 'Drag to turn it　・　touch 宙 or the sky to let go', over: 'See it from above', down: 'Come down', front: 'Face front again', lensForm: 'Form: by families of characters', gram: 'Look up at the grammar', gramWords: 'words in these examples', ctxMore: 'next sentence', seenIn: 'from', lensSound: 'Sound: by reading', lensRead: 'Read: by the article each word comes from', out: 'This character is not in the character table yet', both: (p) => 'Both carry ' + p, sound: 'sound', rad: 'radical', homo: 'same sound', legendCord: 'the characters of this word', legendFam: 'words that carry the same character', legendSem: 'linked by meaning', legendTurn: 'drag to turn it', words: (n) => n + ' words', strokes: (n) => n + ' strokes', back: 'Back to the sky',
      rel: { syn: 'near in meaning', ant: 'opposite', reg: 'same sense, other tone', fam: 'same family', col: 'goes with', thm: 'same theme' } },
  };
  const REL_ORDER = { syn: 0, ant: 1, reg: 2, col: 3, fam: 4, thm: 5 };

  window.BunkiSky.css(`
  .ui { font-feature-settings: 'palt'; }
  .cap { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform, opacity; text-align: center; white-space: nowrap; color: var(--sky-text); pointer-events: none; opacity: 0; }
  .cap .rd { font-size: 15px; letter-spacing: 0.14em; opacity: 0.86; }
  .cap .rd.small { font-size: 12.5px; letter-spacing: 0.1em; margin-top: 3px; opacity: 0.78; }
  .cap .gl { font-family: 'Noto Serif', 'Shippori Mincho B1', serif; font-style: italic; font-size: 16px; letter-spacing: 0.01em; opacity: 0.92; }
  .cap.hub { width: 224px; white-space: normal; line-height: 1.5; }
  .cap.hub.side { text-align: left; width: 200px; }
  .cap.hub .kw { font-family: 'Noto Serif', serif; font-style: italic; font-size: 15px; }
  .cap.hub .yo { font-size: 12px; letter-spacing: 0.08em; opacity: 0.78; }
  .cap.hub .pt { font-size: 12.5px; margin-top: 3px; opacity: 0.96; }
  .cap.hub .pt b { font-family: 'Yuji Syuku', 'Shippori Mincho B1', serif; font-weight: 400; font-size: 17px; color: var(--sky-mark); margin-right: 3px; }
  .cap.hub .pt i { font-family: 'Noto Serif', serif; font-size: 12px; opacity: 0.85; }
  .cap.hub .pt .plus { opacity: 0.5; margin: 0 5px; }
  .tag { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; padding: 0 4px 0 5px; margin-right: 5px; border: 1px solid currentColor; border-radius: 2px; color: var(--sky-mark); line-height: 15px; vertical-align: 1px; opacity: 0.9; }
  .cap.hub .kin { font-size: 12px; margin-top: 4px; }
  .cap.hub .kin button, .cap .act { pointer-events: auto; cursor: pointer; font: inherit; color: inherit; background: none; border: 0; padding: 0 2px; }
  .cap.hub .kin button { font-family: 'Yuji Syuku', 'Shippori Mincho B1', serif; font-size: 17px; margin: 0 1px; border-bottom: 1px solid transparent; }
  .cap.hub .kin button:hover { color: var(--sky-mark); border-bottom-color: currentColor; }
  .cap .act { margin-top: 12px; font-size: 13px; letter-spacing: 0.1em; padding: 6px 15px 7px; border: 1px solid color-mix(in srgb, var(--sky-text) 46%, transparent); border-radius: 2px; background: color-mix(in srgb, var(--sky-deep) 55%, transparent); transition: background 160ms, border-color 160ms, color 160ms; }
  .cap .act:hover, .cap .act:focus-visible { background: var(--sky-text); color: var(--sky-deep); border-color: var(--sky-text); outline: none; }
  .cap.note { font-size: 11.5px; line-height: 1.45; max-width: 148px; white-space: normal; }
  .cap.count { font-size: 12px; letter-spacing: 0.08em; opacity: 0.82; }
  .cap.note .nt { font-family: 'Noto Serif', serif; font-style: italic; opacity: 0.86; }
  .cap.bond { font-size: 12px; letter-spacing: 0.06em; color: var(--sky-mark); }
  .cap .door { margin-top: 5px; font-size: 12px; letter-spacing: 0.05em; white-space: nowrap; }
  .cap .door button { pointer-events: auto; cursor: pointer; font: inherit; color: var(--sky-mark); background: none; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--sky-mark) 55%, transparent); padding: 1px 2px 2px; }
  .cap .door button:hover { color: var(--sky-text); border-bottom-color: currentColor; }
  .cap .door button:focus-visible { outline: 2px solid var(--sky-mark); outline-offset: 3px; border-radius: 2px; }
  .cap.fam { white-space: normal; width: min(92vw, 640px); line-height: 1.5; text-shadow: 0 0 8px var(--sky-deep), 0 0 2px var(--sky-deep); }
  .cap.fam .ttl b { font-family: 'Yuji Syuku', 'Shippori Mincho B1', serif; font-weight: 400; font-size: 34px; letter-spacing: 0.1em; margin-right: 12px; vertical-align: -3px; }
  .cap.fam .ttl b.rad { color: var(--sky-cord); }
  .cap.fam .ttl .nm { font-size: 15px; letter-spacing: 0.08em; opacity: 0.94; }
  .cap.fam .ttl .nm.it { font-family: 'Noto Serif', 'Shippori Mincho B1', serif; font-style: italic; font-size: 16px; letter-spacing: 0.02em; }
  .cap.fam .cnt { font-size: 12.5px; letter-spacing: 0.06em; opacity: 0.88; margin-top: 2px; }
  .cap.fam .door { margin-top: 3px; white-space: normal; }
  @media (pointer: coarse) { .cap .door button { padding: 8px 8px 9px; } }
  @media (max-width: 719px) { .cap.fam .ttl b { font-size: 28px; } .cap.fam .cnt { font-size: 11.5px; } }
  .tip.plate .rd, .tip.plate .gl { background: color-mix(in srgb, var(--sky-deep) 92%, transparent); padding: 2px 8px 3px; border-radius: 2px; }
  .cap.more button { pointer-events: auto; cursor: pointer; font: inherit; font-size: 12px; letter-spacing: 0.08em; color: var(--sky-text); background: none; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--sky-text) 40%, transparent); padding: 1px 2px; opacity: 0.8; }
  .cap.more button:hover { opacity: 1; color: var(--sky-mark); border-bottom-color: currentColor; }
  .cap .cx { margin: 13px auto 0; width: 430px; white-space: normal; font-size: 14.5px; line-height: 1.62; letter-spacing: 0.03em; }
  .cap .cx b { color: var(--sky-mark); font-weight: 800; }
  .cap .cx .en { display: block; font-family: 'Noto Serif', serif; font-style: italic; font-size: 12.5px; letter-spacing: 0; opacity: 0.8; }
  .cap .cx .src { display: block; margin-top: 3px; font-size: 11px; letter-spacing: 0.06em; opacity: 0.66; }
  .cap .cx button { pointer-events: auto; cursor: pointer; font: inherit; font-size: 11px; color: inherit; background: none; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--sky-text) 40%, transparent); padding: 0 1px; margin-left: 8px; opacity: 0.8; }
  .cap .cx button:hover { opacity: 1; color: var(--sky-mark); }
  .cap.gram { width: 560px; white-space: normal; line-height: 1.6; }
  .cap.gram .fm { font-size: 13px; letter-spacing: 0.04em; opacity: 0.88; margin-top: 2px; }
  .cap.gram .exj { font-size: 15.5px; margin-top: 12px; letter-spacing: 0.03em; }
  .cap.gram .exe { font-family: 'Noto Serif', serif; font-style: italic; font-size: 13px; opacity: 0.8; }
  .cap.gram .exj b { color: var(--sky-mark); font-weight: 800; }
  @media (max-width: 719px) { .cap .cx { display: none; } .cap.gram { width: 300px; } .cap.gram .exj { font-size: 14px; } }
  .tip { position: absolute; left: 0; top: 0; pointer-events: none; text-align: center; white-space: nowrap; opacity: 0; transition: opacity 140ms; color: var(--sky-text); }
  .tip .rd:empty, .tip .gl:empty { display: none; }
  .tip .rd { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); font-size: 13px; letter-spacing: 0.12em; }
  .tip .gl { position: absolute; left: 50%; top: 0; transform: translateX(-50%); font-family: 'Noto Serif', serif; font-style: italic; font-size: 13.5px; }
  .trail { position: absolute; left: 26px; top: 58px; display: flex; align-items: center; gap: 2px; pointer-events: auto; font-size: 14px; opacity: 0; transition: opacity 240ms; }
  .trail.on { opacity: 1; }
  .trail button { font: inherit; color: var(--sky-text); background: none; border: 0; padding: 4px 6px; cursor: pointer; opacity: 0.66; letter-spacing: 0.04em; }
  .trail button:hover, .trail button[aria-current] { opacity: 1; }
  .trail button[aria-current] { color: var(--sky-mark); }
  .trail .sep { width: 18px; height: 1px; background: var(--sky-cord); opacity: 0.8; }
  .trail .knot { width: 7px; height: 7px; border-radius: 50%; background: var(--sky-cord); margin-right: 2px; }
  .hint { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--sky-foot, 0px) + 13px); font-size: 12.5px; letter-spacing: 0.14em; white-space: nowrap; opacity: 0; transition: opacity 600ms; color: var(--sky-ink); pointer-events: none; text-shadow: 0 0 7px var(--sky-paper), 0 0 2px var(--sky-paper); }
  .hint.on { opacity: 0.86; }
  .hint { white-space: pre; text-align: center; line-height: 1.75; }
  .hint.line { letter-spacing: 0.07em; }
  /* (builder 4) the line at the foot of the stars' order: a little larger, in the sky's own light on a soft ground of the sky's own deep colour, so it reads where it crosses the sea of clouds */
  .hint.line.star { font-size: 14.5px; letter-spacing: 0.08em; line-height: 1.5; color: var(--sky-text); text-shadow: none; padding: 4px 20px 5px; border-radius: 18px; background: color-mix(in srgb, var(--sky-deep) 68%, transparent); box-shadow: 0 0 22px 14px color-mix(in srgb, var(--sky-deep) 68%, transparent); }   /* (star6: 68%, was 50%. On the sea of clouds the line measured 3.5 to 1 in the home look) */
  .hint.line.star.on { opacity: 0.96; }
  .skey { position: absolute; left: 30px; bottom: calc(var(--sky-foot, 0px) + 62px); font-size: 11.5px; letter-spacing: 0.08em; line-height: 1.85; color: var(--sky-text); opacity: 0; transition: opacity 500ms; pointer-events: none; white-space: nowrap; padding: 4px 14px 5px 12px; border-radius: 12px; background: color-mix(in srgb, var(--sky-deep) 68%, transparent); box-shadow: 0 0 14px 8px color-mix(in srgb, var(--sky-deep) 68%, transparent); }   /* (star6: 68%, was 60%: in 赤 the key measured 4.46 to 1) */
  .skey.on { opacity: 0.9; }
  .skey i { display: inline-block; width: 22px; height: 0; border-top: 1.6px solid var(--sky-cord); vertical-align: middle; margin: 0 9px 2px 0; }
  .skey i.g { border-top-color: var(--sky-mark); }
  /* (builder 4) a word touched a second time where it floats: a small card beside it. The sky is not dimmed: the word's line and both its kanji stay lit */
  .wcard { position: absolute; left: 0; top: 0; width: min(300px, 92vw); box-sizing: border-box; padding: 13px 16px 14px; color: var(--sky-text); background: color-mix(in srgb, var(--sky-deep) 90%, transparent); border: 1px solid color-mix(in srgb, var(--sky-text) 20%, transparent); border-radius: 3px; box-shadow: 0 6px 26px color-mix(in srgb, var(--sky-deep) 70%, transparent); opacity: 0; pointer-events: none; transition: opacity 220ms; text-align: left; white-space: normal; }
  .wcard.on { opacity: 1; pointer-events: auto; }
  .wcard .hd b { font-size: 23px; font-weight: 800; color: var(--sky-mark); letter-spacing: 0.04em; margin-right: 10px; }
  .wcard .hd .rd { font-size: 13px; letter-spacing: 0.1em; opacity: 0.9; }
  .wcard .gl { font-family: 'Noto Serif', serif; font-style: italic; font-size: 14.5px; margin-top: 4px; }
  .wcard .mk { font-size: 12.5px; letter-spacing: 0.06em; margin-top: 6px; opacity: 0.86; }
  .wcard .cx { margin-top: 10px; padding-top: 9px; border-top: 1px solid color-mix(in srgb, var(--sky-text) 16%, transparent); font-size: 13.5px; line-height: 1.6; letter-spacing: 0.03em; }
  .wcard .cx b { color: var(--sky-mark); font-weight: 800; }
  .wcard .cx .en { display: block; font-family: 'Noto Serif', serif; font-style: italic; font-size: 12px; letter-spacing: 0; opacity: 0.8; }
  .wcard .cx .src { display: block; margin-top: 3px; font-size: 10.5px; letter-spacing: 0.06em; opacity: 0.66; }
  .wcard .cx button { cursor: pointer; font: inherit; font-size: 10.5px; color: inherit; background: none; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--sky-text) 40%, transparent); padding: 0 1px; margin-left: 8px; }
  .wcard .act { display: inline-block; margin-top: 11px; cursor: pointer; font: inherit; font-size: 12.5px; letter-spacing: 0.1em; color: inherit; padding: 5px 13px 6px; border: 1px solid color-mix(in srgb, var(--sky-text) 46%, transparent); border-radius: 2px; background: none; }
  .wcard .act:hover, .wcard .act:focus-visible { background: var(--sky-text); color: var(--sky-deep); outline: none; }
  /* (star6) the word's own view: under the open word, its meaning, its level and how it is made, a sentence, and the small door to its page. The word, its reading and its kanji are drawn in the sky itself (wordDraw in sky-world.js) */
  .cap.wvcap { white-space: normal; line-height: 1.45; }
  .cap.wvcap .gl { font-size: 21px; line-height: 1.32; letter-spacing: 0.01em; opacity: 1; }
  .cap.wvcap .mk { margin-top: 8px; font-size: 14.5px; letter-spacing: 0.1em; opacity: 0.96; }
  .cap.wvcap .mk .tag { font-size: 10.5px; margin-right: 10px; vertical-align: 1.5px; }
  .cap.wvcap .cx { margin: 13px auto 0; width: min(430px, 100%); font-size: 14.5px; opacity: 0.96; }
  .cap.wvcap .cx .src { opacity: 0.92; }   /* (it measured 4.1 to 1 at the 0.66 it has elsewhere) */
  .cap.wvcap .act { display: inline-block; margin-top: 13px; font-size: 12px; padding: 4px 13px 5px; letter-spacing: 0.1em; }
  @media (max-width: 899px) { .cap.wvcap .gl { font-size: 17px; } .cap.wvcap .mk { font-size: 12.5px; margin-top: 5px; } .cap.wvcap .act { margin-top: 8px; } }
  .hint.top { bottom: auto; top: 60px; left: 30px; transform: none; text-align: left; white-space: normal; width: 232px; line-height: 1.75; letter-spacing: 0.08em; color: var(--sky-text); text-shadow: 0 0 8px var(--sky-deep), 0 0 3px var(--sky-deep); }
  .legend { position: absolute; left: 30px; top: 98px; display: flex; flex-direction: column; gap: 5px; letter-spacing: 0.06em; font-size: 11.5px; white-space: nowrap; opacity: 0; transition: opacity 600ms; color: var(--sky-text); pointer-events: none; }
  .legend.on { opacity: 0.72; }
  .legend span { display: inline-flex; align-items: center; gap: 8px; opacity: 0; }
  .legend i { display: inline-block; width: 26px; height: 0; border-top: 2px solid var(--sky-cord); }
  .legend i.f { border-top: 1px solid var(--sky-line); }
  .legend i.s { border-top: 1px dashed var(--sky-text); opacity: 0.8; }
  .legend i.t { border: 0; height: auto; font-style: normal; text-align: center; font-size: 13px; line-height: 1; }
  .legend i.o { box-sizing: border-box; width: 13px; height: 13px; margin: 0 6px 0 7px; border: 1px solid var(--sky-line); border-radius: 50%; }
  .reach, .say { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .reach button { pointer-events: auto; }
  .ring { position: absolute; left: 0; top: 0; border: 2px solid var(--sky-mark); border-radius: 3px; box-shadow: 0 0 0 2px color-mix(in srgb, var(--sky-deep) 72%, transparent); opacity: 0; pointer-events: none; }
  .tools { position: absolute; right: 14px; top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 9px; pointer-events: auto; }
  .tools .gap { height: 10px; }
  .tools.away { opacity: 0; pointer-events: none; }
  .tools button { position: relative; width: 34px; height: 34px; padding: 0; font: 400 17px/1 'Yuji Syuku', 'Shippori Mincho B1', serif; color: var(--sky-text); background: color-mix(in srgb, var(--sky-deep) 95%, transparent); border: 1px solid color-mix(in srgb, var(--sky-text) 46%, transparent); border-radius: 3px; cursor: pointer; transition: background 160ms, color 160ms, border-color 160ms, opacity 240ms; }
  .tools button:hover { border-color: var(--sky-text); }
  .tools button[aria-pressed='true'] { background: var(--sky-text); color: var(--sky-deep); border-color: var(--sky-text); }
  .tools button[hidden] { display: none; }
  .tools button.front { position: absolute; left: 0; top: calc(100% + 9px); }   /* the way back stands under the column, outside its flow: when it comes or goes no other seal changes place */
  .tools button.front[hidden] { display: block; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 240ms, visibility 0s 240ms; }
  .tools button:active { transform: scale(0.96); }
  .tools button::after { content: attr(data-tip); position: absolute; right: calc(100% + 10px); top: 50%; transform: translateY(-50%); white-space: nowrap; font: 500 12px/1 'Shippori Mincho B1', serif; letter-spacing: 0.06em; color: var(--sky-ink); background: var(--sky-paper); padding: 7px 10px 8px; border-radius: 2px; box-shadow: 0 1px 0 color-mix(in srgb, var(--sky-ink) 22%, transparent); opacity: 0; pointer-events: none; transition: opacity 140ms cubic-bezier(0.23, 1, 0.32, 1); }
  @media (hover: hover) and (pointer: fine) { .tools button:hover::after { opacity: 1; } }
  /* (2026-11-25) Each seal says what it is. A single kanji told a learner nothing until the pointer rested on it, and on glass never: 俯 is not a character a beginner reads.
   * A short name stands beside each seal, in the sky's own type and light; the seal that is chosen has its name in full light. Where a pointer rests the longer line takes its place.
   * On a narrow view the names come for a few seconds on arriving and whenever a seal is used, and then leave the sky to its stars. */
  .tools button .nm { position: absolute; right: calc(100% + 9px); top: 50%; transform: translateY(-50%); white-space: nowrap; font: 500 11.5px/1 'Shippori Mincho B1', 'Noto Serif JP', serif; letter-spacing: 0.09em; color: var(--sky-text); opacity: 0.72; text-shadow: 0 0 6px var(--sky-deep), 0 0 2px var(--sky-deep), 0 1px 1px var(--sky-deep); pointer-events: none; transition: opacity 260ms cubic-bezier(0.23, 1, 0.32, 1); }
  .tools button[aria-pressed='true'] .nm { opacity: 1; }
  @media (hover: hover) and (pointer: fine) { .tools button:hover .nm { opacity: 0; } }
  .tools button:focus-visible .nm { opacity: 0; }
  @media (max-width: 719px) { .tools:not(.named) button .nm { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .tools button .nm { transition: none; } }
  .tools button:focus-visible::after { opacity: 1; }
  .tools button:focus-visible { outline: 2px solid var(--sky-mark); outline-offset: 2px; }
  @media (pointer: coarse) { .tools { gap: 6px; } .tools button { width: 44px; height: 44px; font-size: 19px; } }
  /* (level-up, 27 Nov 2026: the next look, behind the switch ?look=next; the seventh engine sets the class next7 on the sky's box and nothing else does)
   * THE RAIL WITHOUT ITS BOXES, WITH ITS NAMES. Nine boxed seals with one filled cream square among them read as a toolbar laid on a sky (census L3). Round 1 of the study
   * took the boxes away and the names with them, to come back on the pointer: three critics of three model families called that a loss (a learner is left with bare 俯 壁 彩 正,
   * and the name "near", the way back from the ring, was gone as the ring arrived; study/critics-1/DIGEST.md). So: every seal keeps its name beside it at all times, as on the
   * trunk; a seal is its character alone, with no box, in the sky's light at two thirds; the chosen one is in full light with a short upright mark beside it (a mark, not a dot:
   * it has to hold against the stars); a soft fall of the sky's own dark lies behind the column so that a bright cloud cannot take the names. Nothing here comes or goes by a clock. */
  .sky.next7 .tools { gap: 7px; }
  .sky.next7 .tools::before { content: ''; position: absolute; right: -14px; top: -90px; bottom: -130px; width: 170px; background: linear-gradient(to left, color-mix(in srgb, var(--sky-deep) 58%, transparent), color-mix(in srgb, var(--sky-deep) 30%, transparent) 55%, transparent); -webkit-mask-image: linear-gradient(to bottom, transparent, #000 22%, #000 74%, transparent); mask-image: linear-gradient(to bottom, transparent, #000 22%, #000 74%, transparent); pointer-events: none; z-index: -1; }
  .sky.next7 .tools button { background: transparent; border-color: transparent; color: color-mix(in srgb, var(--sky-text) 68%, transparent); }
  .sky.next7 .tools button:hover { color: var(--sky-text); border-color: color-mix(in srgb, var(--sky-text) 40%, transparent); background: color-mix(in srgb, var(--sky-deep) 60%, transparent); }
  .sky.next7 .tools button[aria-pressed='true'] { background: color-mix(in srgb, var(--sky-text) 20%, transparent); color: var(--sky-text); border-color: color-mix(in srgb, var(--sky-text) 56%, transparent); }
  .sky.next7 .tools button[aria-pressed='true']::before { content: ''; position: absolute; left: -5px; top: 50%; width: 2.5px; height: 20px; border-radius: 1px; background: var(--sky-text); transform: translateY(-50%); }   /* (round 2's first mark, 2 px at the frame's edge, was "easy to miss": the mark stands on the inner side, and the chosen seal keeps a faint ground and edge) */
  .sky.next7 .tools button .nm { opacity: 0.66; right: calc(100% + 13px); }
  .sky.next7 .tools button[aria-pressed='true'] .nm { opacity: 1; }
  @media (max-width: 719px) { .cap.hub { width: 172px; line-height: 1.38; } .cap.hub .yo { display: none; } .cap.hub .kw { font-size: 14px; } .cap.hub .pt { font-size: 11.5px; margin-top: 1px; } .cap.hub .pt b { font-size: 15px; } .cap.hub .kin { font-size: 11px; margin-top: 2px; } .cap.hub .kin button { font-size: 15px; }
    .cap.hub.tight { width: 112px; } .cap.hub.tight .kin, .cap.hub.tight .plus ~ i:nth-of-type(n+3) { display: none; } .cap.note.wrap { width: 172px; white-space: normal; } .cap .gl { font-size: 15px; } .cap .act { margin-top: 8px; padding: 5px 13px 6px; font-size: 12.5px; } .legend { display: none; } }
  @media (max-width: 700px) { .hint.line.star { font-size: 11.5px; letter-spacing: 0.04em; padding: 4px 8px 5px; width: 70%; } .skey { left: 10px; top: 124px; bottom: auto; font-size: 10.5px; line-height: 1.7; } }
  @media (max-width: 700px) { .tools { right: 8px; } .hint { font-size: 11px; letter-spacing: 0.04em; white-space: normal; width: 92%; text-align: center; line-height: 1.5; } .hint.top { left: 14px; top: 58px; width: 190px; text-align: left; } .legend { left: 14px; top: 84px; font-size: 10.5px; } .trail { left: 12px; top: 52px; font-size: 13px; } }
  /* (star7, 17 Dec 2026) THE PAGE-EDGE INDEX. In the seventh engine's look the names no longer stand beside the seals, where "every kanji" and
   * "reading" reached across the wall and over a kanji. Each seal is a typographic entry in a vertical index at the right edge, its gloss below
   * it and both inside the one tap target. A pale column of the sky's own ink falls away to the left under the type; the chosen seal keeps a
   * luminous tick. No boxes, no pills, no pointer tooltips, no transforms of the flow. */
  .sky.hand-seals .tools { position: absolute; right: 6px; top: auto; bottom: calc(var(--sky-foot, 0px) + 6px); transform: none; display: flex; flex-direction: column; align-items: stretch; gap: 0; box-sizing: border-box; width: 60px; max-width: 60px; max-height: calc(100% - 158px); padding: 2px 0 4px; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; touch-action: pan-y; scrollbar-width: none; border-radius: 0; background: linear-gradient(to left, color-mix(in srgb, var(--sky-deep) 88%, transparent), color-mix(in srgb, var(--sky-deep) 46%, transparent) 54%, transparent); z-index: 4; }
  .sky.hand-seals .tools::-webkit-scrollbar { width: 0; height: 0; }
  .sky.hand-seals .tools::before { content: none; display: none; }
  .sky.hand-seals .tools .gap { display: none; }
  .sky.hand-seals .tools.away { opacity: 0; visibility: hidden; pointer-events: none; }
  .sky.hand-seals .tools button { position: relative; top: auto; left: auto; right: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 0 0 auto; flex-shrink: 0; box-sizing: border-box; width: 60px; min-width: 44px; min-height: 44px; height: auto; margin: 0; padding: 5px 1px 6px; font-family: 'Yuji Syuku', 'Shippori Mincho B1', serif; font-size: 20px; font-weight: 400; line-height: 1; color: color-mix(in srgb, var(--sky-text) 72%, transparent); background: none; border: 0; border-radius: 0; box-shadow: none; transform: none; cursor: pointer; transition: color 160ms; }
  .sky.hand-seals .tools button.front { position: static; top: auto; left: auto; right: auto; }
  .sky.hand-seals .tools button:hover { color: var(--sky-text); background: none; border: 0; }
  .sky.hand-seals .tools button:active { transform: none; }
  .sky.hand-seals .tools button::after { content: none; display: none; }
  .sky.hand-seals .tools button .nm { position: static; right: auto; top: auto; transform: none; display: block; width: 100%; margin-top: 4px; white-space: normal; overflow-wrap: anywhere; font-family: 'Shippori Mincho B1', 'Noto Serif JP', serif; font-size: 11.5px; font-weight: 500; line-height: 1.15; letter-spacing: 0.04em; text-align: center; color: inherit; opacity: 1; text-shadow: 0 0 6px var(--sky-deep); pointer-events: none; transition: none; }
  .sky.hand-seals .tools button:hover .nm, .sky.hand-seals .tools button:focus-visible .nm { opacity: 1; }
  .sky.hand-seals .tools button[aria-pressed='true'] { color: var(--sky-text); background: none; border: 0; }
  .sky.hand-seals .tools button[aria-pressed='true']::before { content: ''; position: absolute; right: 1px; top: calc(50% - 10px); width: 2px; height: 20px; border-radius: 1px; background: var(--sky-mark); box-shadow: 0 0 8px var(--sky-mark); }
  .sky.hand-seals .tools button[hidden], .sky.hand-seals .tools button.front[hidden] { display: none !important; }
  .sky.hand-seals .tools button:focus-visible { outline: 2px solid var(--sky-mark); outline-offset: -3px; }
  @media (max-width: 719px) { .sky.hand-seals .tools button .nm { opacity: 1; } }
  /* The foot of every order in Star7. Outside the shadow, Kyoto starts 72px in from
   * the right and spans at most 236px. Below 821px it sits above the pager instead. */
  .sky.hand-seals .hint:not(.top) {
    --start: clamp(56px, 100% - 920px, 320px); --end: 320px;
    box-sizing: border-box; left: var(--start); right: var(--end); transform: none;
    bottom: calc(var(--nav-clearance, var(--sky-foot, 0px)) + 8px);
    width: fit-content; max-width: calc(100% - var(--start) - var(--end)); margin-inline: auto;
    max-height: 52px; overflow: auto; padding: 0; white-space: pre-line; overflow-wrap: anywhere;
    font-size: max(14px, .9rem); line-height: 1.4; letter-spacing: .02em;
    color: var(--sky-text); text-shadow: none; border-radius: 10px;
    background: var(--sky-deep); background: color-mix(in srgb, var(--sky-deep) 91%, transparent);
    box-shadow: 0 0 8px color-mix(in srgb, var(--sky-deep) 65%, transparent);
  }
  .sky.hand-seals .hint.named:not(.top) { font-size: max(18px, 1rem); transition: none; }
  /* Give the instruction light behind the ink and no button outline.
     At large text only the action stays. The gesture still reaches the canvas. */
  .sky.hand-seals .hint.named:not(.top) {
    font-size:max(18px,1.125rem); letter-spacing:0; line-height:1.2;
    background:transparent; box-shadow:none; border-radius:0;
  }
  .sky.hand-seals .hint.named:not(.top) > span {
    padding:2px 4px; white-space:nowrap;
    text-shadow:0 1px 3px var(--sky-deep), 0 0 7px var(--sky-deep);
    background:linear-gradient(90deg,transparent,
      color-mix(in srgb,var(--sky-deep) 94%,transparent) 8% 92%,transparent);
  }
  .sky.hand-seals .hint.named:not(.top) > span:has(.action:lang(ja)) {
    padding-block:4px;
  }
  .sky.hand-seals .hint.named .action:lang(en) {
    font-family:Arial,'Shippori Mincho B1',serif; font-weight:500;
  }
  .sky.hand-seals .hint.named b {
    font-family:'Shippori Mincho B1','Noto Serif JP',serif;
    color:var(--sky-mark); font-weight:inherit;
  }
  @media (max-width:calc(145px + 10.5em)) {
    .sky.hand-seals .hint.named .action:lang(en) .purpose { display:none; }
  }
  @media (max-width:calc(145px + 13.6em)) {
    .sky.hand-seals .hint.named .action:lang(ja) .purpose { display:none; }
  }
  .sky.hand-seals .hint:not(.top) > span { display: block; padding: 4px 9px; }
  .sky.hand-seals .hint:not(.top).on { opacity: 1; }
  .sky.hand-seals .hint:not(.on) { visibility: hidden; }
  .sky.hand-seals .ui:has(.nc-sheet[open]) .hint { display: none; }
  .sky.hand-seals .hint.on:not(.top)[tabindex] {
    pointer-events: auto; cursor: auto; touch-action: pan-y; overscroll-behavior: contain;
  }
  /* The tall view keeps the drawn key. In a short view the same two
     localized lines live inside the scrollable reading. Keep the middle
     of the 688px landscape view clear for the held kanji and its reading. */
  .sky.hand-seals .ui:has(.hint.on.fold-key) .skey { display: none; }
  @media (min-width: 600px) and (max-width: 820px) {
    .sky.hand-seals .hint.fold-key:not(.top) { --start: calc(50% + 64px); --end: 74px; }
  }
  /* The word stays on the glass. Only its note can scroll. Leave a full
     finger of space for each action even on a shallow landscape. */
  .sky.hand-seals .ui .cap.wvcap {
    --edge-ink:color-mix(in srgb,var(--sky-text) 82%,#eed39d);
    display:flex;flex-direction:column;align-items:center;
    color:var(--sky-text);text-shadow:0 1px 4px var(--sky-deep);
  }
  .sky.hand-seals[data-look=paper] .ui .cap.wvcap {--edge-ink:color-mix(in srgb,var(--sky-text) 78%,#7a4e12)}
  .sky.hand-seals .ui .cap.wvcap [hidden] {display:none !important}
  .sky.hand-seals .ui:has(.nc-sheet[open],.nc-star-words:not([hidden])) .cap.wvcap {visibility:hidden !important}
  .sky.hand-seals .ui .cap.wvcap[inert] * {pointer-events:none !important}
  .sky.hand-seals .ui .cap.wvcap .word-note {
    position:relative;flex:0 1 auto;min-height:0;max-height:250px;width:100%;
    overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;touch-action:pan-y;
    overflow-wrap:anywhere;line-height:1.38;letter-spacing:.01em;
  }
  .sky.hand-seals .ui .cap.wvcap .word-note[tabindex] {pointer-events:auto}
  .sky.hand-seals .ui .cap.wvcap .sense {min-height:24px;text-wrap:pretty}
  .sky.hand-seals .ui .cap.wvcap .gl {display:inline;font-size:max(16px,1rem);line-height:1.38}
  .sky.hand-seals .ui .cap.wvcap .grade {
    display:inline-block;color:var(--edge-ink);font:500 max(14px,.875rem)/1.3 Georgia,serif;
    font-variant-numeric:tabular-nums;letter-spacing:.05em
  }
  .sky.hand-seals .ui .cap.wvcap .gl:not(:empty) + .grade {margin-inline-start:.72em}
  .sky.hand-seals .ui .cap.wvcap .cx {
    display:block;box-sizing:border-box;width:100%;margin:6px auto 0;letter-spacing:.01em;
    font-size:max(18px,1.125rem);line-height:1.5;text-align:start;line-break:strict;opacity:1
  }
  .sky.hand-seals .ui .cap.wvcap .cx b {color:var(--edge-ink);font-weight:600;text-decoration:underline;text-underline-offset:.2em}
  .sky.hand-seals .ui .cap.wvcap .cx .en {font-size:max(15px,.94rem);line-height:1.44;opacity:.96}
  .sky.hand-seals .ui .cap.wvcap .cx .src {font-size:max(14px,.875rem);line-height:1.5;opacity:.94}
  .sky.hand-seals .ui .cap.wvcap .cx .read-source {
    display:block;min-height:44px;min-width:44px;max-width:100%;margin:0;padding:0;
    text-align:start;white-space:normal;opacity:1;color:var(--edge-ink);border:0;
    font-size:max(16px,1rem);text-decoration:underline;text-underline-offset:.26em;
  }
  .sky.hand-seals .ui .cap.wvcap .cx .read-source:lang(ja) {font-size:max(18px,1.125rem)}
  .sky.hand-seals .ui .cap.wvcap > .word-doors {
    display:flex;flex:none;justify-content:center;align-items:stretch;width:100%;
    max-width:min(100%,368px);gap:0 !important;
  }
  .sky.hand-seals .ui .cap.wvcap .word-doors button {
    flex:1 1 0;min-width:44px;min-height:44px;box-sizing:border-box;margin:0;padding:0;
    border:0;background:none;pointer-events:auto;cursor:pointer;color:var(--edge-ink);
    font:500 max(15px,.9375rem)/1.2 Georgia,serif;letter-spacing:.01em;
    white-space:normal;overflow-wrap:anywhere;text-shadow:inherit;
    text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 45%,transparent);
    text-underline-offset:.29em;text-decoration-thickness:1px
  }
  .sky.hand-seals .ui .cap.wvcap .word-doors:lang(ja) button {font:500 max(18px,1.125rem)/1.2 'Shippori Mincho B1','Noto Serif JP',serif}
  .sky.hand-seals .ui .cap.wvcap .word-doors[data-tight]:lang(en) button {font-size:max(14px,.875rem);letter-spacing:0}
  .sky.hand-seals .ui .cap.wvcap .word-doors[data-paired] {display:grid;grid-template-columns:repeat(2,minmax(44px,1fr))}
  .sky.hand-seals .ui .cap.wvcap .word-doors:lang(en) .example[aria-expanded=false] {flex-grow:1.32}
  .sky.hand-seals .ui .cap.wvcap .word-doors .another {font:400 25px/1 Georgia,serif;text-decoration:none}
  .sky.hand-seals .ui .cap.wvcap .word-doors button:is(:hover,:focus-visible,[aria-expanded=true]) {text-decoration-color:currentColor;color:var(--sky-text)}
  .sky.hand-seals .ui .cap.wvcap :focus-visible {outline:2px solid currentColor;outline-offset:-2px}
  @media (forced-colors:active) {
    .sky.hand-seals .ui .cap.wvcap .word-doors button {color:LinkText;text-shadow:none;text-decoration-color:currentColor}
  }
  .sky.hand-seals .hint:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  /* A single line of type in the margin already spared by the native sky.
     The sky still owns the air between the controls. */
  .sky.hand-seals .star-reading-foot {
    position:absolute; bottom:calc(var(--sky-foot,0px) + 10px); height:48px;
    display:flex; justify-content:center; align-items:center; pointer-events:none; isolation:isolate;
    --reading-ink:color-mix(in srgb,var(--sky-text) 76%,#f6d69d);
    color:var(--sky-text); white-space:nowrap; letter-spacing:normal;
    font:500 16px/1.2 'Shippori Mincho B1','Noto Serif JP',serif;
    text-shadow:0 1px 3px var(--sky-deep),0 0 7px var(--sky-deep);
  }
  .sky.hand-seals .star-reading-foot::before {
    content:''; position:absolute; inset:0 -8px; pointer-events:none;
    background:radial-gradient(ellipse closest-side,var(--sky-deep),transparent);
    opacity:.72; z-index:-1;
  }
  .sky.hand-seals[data-look=paper] .star-reading-foot {--reading-ink:color-mix(in srgb,var(--sky-text) 78%,#7a4e12)}
  .sky.hand-seals .star-reading-foot[hidden], .sky.hand-seals .star-reading-foot [hidden],
  .sky.hand-seals .ui:has(.nc-star-words:not([hidden]),.nc-sheet[open],.nc-inlay:not([hidden]),.sky-hand) .star-reading-foot {display:none}
  .sky.hand-seals .star-reading-foot button {
    flex:none; display:inline-flex; align-items:center; justify-content:center;
    box-sizing:border-box; min-width:44px; min-height:44px; height:48px; padding:0;
    font:inherit; background:none; border:0; border-radius:0; color:inherit; text-shadow:inherit;
    cursor:pointer; pointer-events:auto; touch-action:manipulation;
  }
  .sky.hand-seals .star-reading-foot button:lang(ja) {font-size:18px}
  .sky.hand-seals .star-reading-foot button.turn {font:400 26px/1 Georgia,serif; width:44px}
  .sky.hand-seals .star-reading-foot .letter {gap:6px;color:var(--reading-ink)}
  .sky.hand-seals .star-reading-foot .letter b {font:500 24px/1 'Shippori Mincho B1','Noto Serif JP',serif}
  .sky.hand-seals .star-reading-foot .position {text-align:center;font:500 15px/1.2 Georgia,serif;font-variant-numeric:tabular-nums}
  .sky.hand-seals .star-reading-foot .position:lang(ja) {font-size:18px}
  .sky.hand-seals .star-reading-foot .position[data-fraction] {white-space:pre-line;font-size:14px}
  .sky.hand-seals .star-reading-foot .letter[data-short] {flex-direction:column;gap:2px;line-height:1}
  .sky.hand-seals .star-reading-foot .letter[data-short] b {font-size:22px}
  .sky.hand-seals .star-reading-foot .letter[data-short]:lang(en) span {font:500 15px/1 Georgia,serif}
  .sky.hand-seals .star-reading-foot button[aria-disabled=true] {opacity:.38;cursor:default}
  .sky.hand-seals .star-reading-foot button:focus-visible {outline:2px solid currentColor;outline-offset:-2px}
  .sky.hand-seals .star-reading-foot button:active {color:var(--reading-ink)}
  @media(hover:hover){.sky.hand-seals .star-reading-foot button:not([aria-disabled=true]):hover {text-decoration:underline;text-underline-offset:.25em}}
  @media(forced-colors:active){
    .sky.hand-seals .star-reading-foot {color:CanvasText;text-shadow:none}
    .sky.hand-seals .star-reading-foot button[aria-disabled=true] {color:GrayText;opacity:1}
    .sky.hand-seals .star-reading-foot button:focus-visible {outline-color:Highlight}
  }
  .sky.hand-seals .skey { left: 60px; bottom: calc(var(--sky-foot, 0px) + 70px); }
  @media (max-width: 820px) {
    .sky.hand-seals .hint:not(.top) { --start: 56px; --end: 74px; }
    .sky.hand-seals .skey { top: 124px; bottom: auto; left: 12px; right: 74px; width: fit-content; white-space: normal; }
  }
  @media (prefers-reduced-motion: reduce) {
    .sky.hand-seals .hint, .sky.hand-seals .skey { transition: none; }
  }
  /* Keep the letters readable over lit windows. The renderer measures this
     real rail. Narrow phones reserve 50px for the buttons and their names. */
  .sky.hand-seals .tools {
    background: linear-gradient(to left, color-mix(in srgb, var(--sky-deep) 94%, transparent),
      color-mix(in srgb, var(--sky-deep) 86%, transparent) 62%, color-mix(in srgb, var(--sky-deep) 58%, transparent));
  }
  .sky.hand-seals .tools button { color: color-mix(in srgb, var(--sky-text) 85%, transparent); }
  .sky.hand-seals .trail button { font-size: 18px; line-height: 1; }
  /* This report of the scroll position lives inside the measured rail.
     A native scrollbar at 320px would take width away from the letters. */
  .sky.hand-seals .tools[data-overflow] {
    background:
      linear-gradient(var(--sky-mark),var(--sky-mark)) 0 var(--rail-y, 0px) / 2px var(--rail-h, 0px) no-repeat,
      linear-gradient(to left, color-mix(in srgb, var(--sky-deep) 94%, transparent),
        color-mix(in srgb, var(--sky-deep) 86%, transparent) 62%,
        color-mix(in srgb, var(--sky-deep) 64%, transparent));
  }
  .sky.hand-seals .tools button { scroll-margin-block:2px; }
  .sky.hand-seals .tools button:focus-visible, .sky.hand-seals .trail button:focus-visible {
    outline:2px solid var(--sky-text); outline-offset:-2px;
    box-shadow:inset 0 0 0 4px var(--sky-deep);
  }
  @media (forced-colors: active) {
    .sky.hand-seals .tools button[aria-pressed=true] { text-decoration:underline; }
    .sky.hand-seals .tools button:focus-visible, .sky.hand-seals .trail button:focus-visible { outline-color:Highlight; }
  }
  @media (prefers-reduced-motion: reduce) {
    .sky.hand-seals .ui :is(.trail,.tools,.tools button,.tools button .nm,.ring,.hint,.skey) {
      transition:none; scroll-behavior:auto;
    }
    .sky.hand-seals .ui .nc-inlay button:active { transform:none; }
  }
  @media (max-width: 600px) {
    .sky.hand-seals .tools {
      right: env(safe-area-inset-right, 0px); width: 50px;
    }
    .sky.hand-seals .tools button { width: 50px; padding-inline: 0; }
    .sky.hand-seals .tools button .nm { letter-spacing: normal; text-wrap: balance; line-break: strict; }
  }
  /* Both host seals occupy the first 56px plus the safe top. Subtract
     the measured foot as well as the 6px gap below this scrolling rail.
     The old 96px cap assumed a 30px header when the tabs took 60px. */
  .sky.hand-seals .tools {
    --rail-free: calc(100% - var(--sky-foot, 0px) - 70px - env(safe-area-inset-top, 0px));
    max-height: min(calc(100% - 158px), var(--rail-free));
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .sky.hand-seals .tools { max-height: var(--rail-free); }
  }
  /* Leave all names and all direct taps at the edge. A fine line distinguishes
     the Wall pair and the navigation controls from the five orders. */
  .sky.hand-seals .tools {
    --index-quiet:color-mix(in srgb,var(--sky-text) 78%,var(--sky-deep));
    --index-line:color-mix(in srgb,var(--sky-text) 33%,transparent);
  }
  .sky.hand-seals[data-look=yoru] .tools {
    --index-quiet:color-mix(in srgb,var(--sky-text) 81%,var(--sky-deep));
    --index-line:color-mix(in srgb,var(--sky-mark) 39%,transparent);
  }
  .sky.hand-seals .tools button {
    font-size:max(20px,1.125rem); color:var(--index-quiet);
    text-shadow:0 1px 3px var(--sky-deep);
  }
  .sky.hand-seals .tools button .nm {
    font-family:Arial,'Hiragino Kaku Gothic ProN','Yu Gothic',system-ui,sans-serif;
    font-size:max(11.5px,.71875rem); line-height:1.15; font-weight:500;
    hyphens:auto;
    color:var(--sky-text); letter-spacing:0; text-wrap:balance;
    overflow-wrap:anywhere; text-shadow:0 1px 3px var(--sky-deep);
  }
  .sky.hand-seals .tools button[data-group-start] {
    background-image:linear-gradient(90deg,transparent,var(--index-line) 22% 78%,transparent);
    background-size:76% 1px; background-position:center top; background-repeat:no-repeat;
  }
  .sky.hand-seals .tools button:is(:active,:focus-visible,[aria-pressed=true]),
  .sky.hand-seals .tools button[aria-pressed=true] .nm { color:var(--sky-mark); }
  .sky.hand-seals .tools button[aria-pressed=true] { text-shadow:0 0 9px var(--sky-deep); }
  .sky.hand-seals .tools button[aria-pressed=true]::before {
    /* The older next7 rule sets left:-5px and a transform. Clear both. */
    left:auto; right:2px; transform:none; top:calc(50% - 10px);
    width:2px; height:20px; box-shadow:0 0 5px var(--sky-mark);
  }
  @media(hover:hover) {
    .sky.hand-seals .tools button:hover { color:var(--sky-text); }
    .sky.hand-seals .tools button:hover .nm { text-decoration:underline; text-underline-offset:2px; }
  }
  /* One small cluster against the sky. Expanding it keeps all labels
     within their own touch areas. The ink recedes at both ends. */
  .sky.hand-seals .ui .tools[data-views] {
    background:radial-gradient(ellipse 115% 65% at 100% 50%,color-mix(in srgb,var(--sky-deep) 84%,transparent),transparent 98%);
    padding-block:7px;
  }
  .sky.hand-seals .ui .tools[data-views=closed] [data-sky-lens]:not([data-sky-lens=star]),
  .sky.hand-seals .ui .tools[data-views=closed] [data-sky-lens=star][aria-pressed=true],
  .sky.hand-seals:not(.wall-up) .ui .tools[data-views=closed] [data-sky-colour] { display:none; }
  .sky.hand-seals .ui .tools[data-views] button {
    min-height:50px; font-family:'Shippori Mincho B1','Hiragino Mincho ProN',serif; font-weight:500;
    letter-spacing:0; color:var(--sky-text); text-shadow:0 1px 3px var(--sky-deep),0 0 8px var(--sky-deep);
  }
  .sky.hand-seals .ui .tools[data-views=closed] button { background-image:none; min-height:54px; }
  .sky.hand-seals .ui .tools[data-views] button .nm {
    text-transform:capitalize; font-size:max(12px,.75rem); font-weight:500; margin-top:5px;
    color:inherit; opacity:1; text-shadow:0 1px 2px var(--sky-deep),0 0 5px var(--sky-deep);
  }
  .sky.hand-seals .ui .tools[data-views] button:is([aria-expanded=true],[aria-pressed=true],:focus-visible,:active) {
    color:var(--sky-mark);
  }
  .sky.hand-seals .ui .tools[data-views] button[aria-pressed=true]::before {
    top:calc(50% - 7px); width:1px; height:14px;
  }
  .sky.hand-seals .ui .tools[data-views] button svg {
    display:block; width:23px; height:23px; pointer-events:none;
    filter:drop-shadow(0 1px 1.5px var(--sky-deep));
  }
  .sky.hand-seals .ui .tools[data-views] button svg + .nm {
    margin-top:3px; letter-spacing:.015em;
  }
  .sky.hand-seals .ui .tools[data-views] button[data-group-start=navigation][aria-pressed=true] svg {
    transform:rotate(180deg);
  }
  .sky.hand-seals .ui .tools[data-views] button.sky-views::after {
    color:inherit; right:auto; padding:0; box-shadow:none; border-radius:0; opacity:1;
  }
  .sky.hand-seals .ui .tools[data-views] button.sky-views:has(svg)::after {
    left:10%; top:28%; width:3px; height:3px;
  }
  .sky.hand-seals .ui .tools[data-views=closed] button.sky-views::after {
    content:''; display:block; position:absolute; left:5%; top:31%; width:4px; height:4px;
    background:none; border:solid currentColor; border-width:1px 1px 0 0; transform:rotate(-45deg);
  }
  .sky.hand-seals .ui .tools[data-views=open] button.sky-views::after {
    content:''; display:block; position:absolute; left:5%; top:28%; width:4px; height:4px;
    background:none; border:solid currentColor; border-width:1px 1px 0 0; transform:rotate(135deg);
  }
  @media(hover:hover){.sky.hand-seals .ui .tools[data-views] button:hover { color:var(--sky-mark); }}
  @media(max-height:480px) {
    .sky.hand-seals .ui .tools[data-views] button { min-height:44px; padding-block:3px; }
    .sky.hand-seals .ui .tools[data-views] button .nm { margin-top:2px; }
  }
  /* Keep the first trail button out of the host's 44px prototype seat
     during a resize too. The mobile rule above used to start it at 52px. */
  .sky.hand-seals .trail { top: calc(58px + env(safe-area-inset-top, 0px)); }
  .sky.hand-seals .trail:not(.on) { visibility: hidden; }
  /* The phone word page measures this strip, including its safe inset.
     Deep routes get the same touch height as a two-stop return. */
  .sky.hand-seals .ui[data-star-words] .trail button { min-height:44px; line-height:18px; }
  /* Leave the end of the route visible even after a long recursion.
     A horizontal gesture on this strip stays on the route. */
  .sky.hand-seals .trail {
    max-width:calc(100% - 105px - env(safe-area-inset-right,0px));
    overflow:auto hidden; overscroll-behavior:contain; touch-action:pan-x;
    white-space:nowrap; gap:0; scrollbar-width:none;
  }
  .sky.hand-seals .trail::-webkit-scrollbar { display:none; }
  .sky.hand-seals .trail :is(.knot,.sep,button) { flex:none; }
  .sky.hand-seals .trail .knot { width:5px; height:5px; margin-right:1px; }
  .sky.hand-seals .trail .sep { width:9px; }
  .sky.hand-seals .trail button {
    box-sizing:border-box; min-width:44px; min-height:26px;
    opacity:.88; text-shadow:0 1px 4px var(--sky-deep);
  }
  .sky.hand-seals .trail button[aria-current] { opacity:1; }
  .sky.hand-seals .ui[data-star-words]:has(.nc-star-words:not([hidden]) .nc-family-aside) .trail {
    left:8px; max-width:106px;
  }
  /* In the seventh sky the view through a word stays on the same night.
     Type, its reading and its touch target scroll together. */
  .sky.hand-seals .ui[data-family] .trail button {min-height:44px}
  .sky.hand-seals .ui[data-family] .trail button[aria-current] {color:var(--sky-text)}
  .sky-hand {
    position:absolute; inset:calc(108px + env(safe-area-inset-top,0px)) calc(87px + env(safe-area-inset-right,0px))
      var(--reading-foot,calc(var(--sky-foot,0px) + 6px)) calc(60px + env(safe-area-inset-left,0px));
    margin-inline:auto; max-width:880px; display:flex; flex-direction:column;
    pointer-events:auto; color:var(--sky-text); font-family:'Shippori Mincho B1','Noto Serif JP',serif;
    text-align:center; text-shadow:0 1px 3px var(--sky-deep),0 0 8px var(--sky-deep);
    --pearl:color-mix(in srgb,var(--sky-text) 79%,#f5dcac);
    --haze:color-mix(in srgb,var(--sky-deep) 83%,transparent);
    background:radial-gradient(ellipse 70% 78% at 50% 45%,var(--haze) 22%,transparent);
  }
  .sky-hand[data-light] {--pearl:color-mix(in srgb,var(--sky-text) 74%,#83541b)}
  .sky-hand .passage {min-height:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;
    scrollbar-width:none;scroll-padding-block:12px;overflow-wrap:anywhere;flex:1}
  .sky-hand .passage::-webkit-scrollbar {display:none}
  .sky-hand .passage > section {padding:12px 5px 22px;position:relative}
  .sky-hand .passage > section + section {margin-top:10px}
  .sky-hand .passage > section + section::before {
    content:"";position:absolute;top:-7px;left:50%;width:3px;height:3px;border-radius:50%;
    background:var(--pearl);box-shadow:0 0 9px 2px var(--pearl);opacity:.7;pointer-events:none
  }
  .sky-hand .cap {
    position:static;transform:none!important;opacity:1!important;will-change:auto;
    max-width:100%;width:auto;white-space:normal;line-height:1.5;margin:4px auto;
    text-align:center;pointer-events:auto;overflow-wrap:anywhere
  }
  .sky-hand .cap.hub.side,.sky-hand .cap.hub {width:auto;text-align:center}
  .sky-hand .cap .cx {display:block;width:min(100%,32rem)}
  .sky-hand .cap.hub .yo {display:block}
  .sky-hand .cap.fam .ttl b.rad,.sky-hand .cap :is(b,.tag,.door button) {color:var(--pearl)}
  .sky-hand .cap.fam .ttl b {font-size:clamp(46px,8vw,78px);font-weight:500}
  .sky-hand .cap :is(.gl,.rd,.nm) {white-space:normal;overflow-wrap:anywhere}
  .sky-hand .cap .gl {font-size:max(16px,1rem)}
  .sky-hand .cap .rd {font-size:max(18px,1.125rem)}
  .sky-hand .cap .pt b {font-size:20px}
  .sky-hand .cap :is(.tag,.yo,.cnt,.nt) {font-size:max(14px,.875rem);opacity:.94}
  .sky.hand-seals .sky-hand button {
    min-width:44px;min-height:44px;max-width:100%;box-sizing:border-box;
    pointer-events:auto;touch-action:manipulation;cursor:pointer;appearance:none;
    color:inherit;font:inherit;font-size:max(18px,1.125rem);background:none;border:0;border-radius:0;
    padding:4px;white-space:normal;overflow-wrap:anywhere;text-shadow:inherit
  }
  .sky.hand-seals .sky-hand button:focus-visible {outline:2px solid currentColor;outline-offset:-2px}
  .sky.hand-seals .sky-hand button:active {color:var(--pearl)}
  .sky-hand .cap .act {margin-top:4px;text-decoration:underline;text-underline-offset:.22em}
  .sky-hand .entries {margin:15px auto 0;display:flex;flex-wrap:wrap;gap:12px 6px;justify-content:center}
  .sky-hand .entries > * {flex:0 1 154px;min-width:0}
  .sky-hand .entries.letters > * {flex:0 1 86px}
  .sky-hand .entry {display:inline-flex;flex-direction:column;align-items:center;justify-content:center;
    max-width:100%;line-height:1.22;gap:3px}
  .sky-hand .entry > * {max-width:100%}
  .sky-hand .entry .writing {font-size:max(23px,1.45rem);letter-spacing:.05em}
  .sky-hand .entry .writing i {font-style:normal;color:var(--pearl)}
  .sky-hand .letters .writing {font:500 max(34px,2.1rem)/1.28 'Yuji Syuku','Shippori Mincho B1',serif}
  .sky-hand .entry .reading {font-size:max(14px,.9rem);letter-spacing:.035em;opacity:.94}
  .sky-hand .entry .sense {font-size:max(14px,.875rem);line-height:1.35;opacity:.88}
  .sky-hand .lead .writing {font-size:clamp(32px,6.4vw,52px);font-weight:500;color:var(--pearl)}
  .sky-hand .first .lead .writing {font-size:clamp(38px,8vw,74px)}
  .sky-hand .level {font-size:max(16px,1rem);letter-spacing:.12em;color:var(--pearl)}
  .sky-hand .turns {display:flex;align-items:center;justify-content:center;gap:14px;min-height:44px}
  .sky-hand .turns[hidden] {display:none}
  .sky-hand .turns span {font-size:max(14px,.875rem);font-variant-numeric:tabular-nums}
  .sky.hand-seals .sky-hand .turns button {font-size:26px}
  .sky-hand .turns button[aria-disabled=true] {opacity:.45;cursor:default}
  @media(max-width:719px){.sky-hand {right:calc(14px + env(safe-area-inset-right,0px))}
    .sky-hand .entries > * {flex:1 1 110px;max-width:168px}
    .sky-hand .entries.letters > * {flex:1 1 68px;max-width:97px}}
  @media(hover:hover){.sky.hand-seals .sky-hand button:hover {color:var(--pearl);text-decoration:underline;text-underline-offset:.25em}}
  @media(prefers-reduced-motion:no-preference) {
    .sky-hand:not([data-still]) .passage > section {animation:sky-settle 260ms ease-out both}
    @keyframes sky-settle {from{opacity:.2;transform:perspective(740px) translateZ(-14px)}}
  }
  @media(forced-colors:active){.sky-hand {--pearl:CanvasText;background:Canvas;color:CanvasText;text-shadow:none}}
  /* The seventh sky moves the whole reading and sense as one measured
     note. Let long kana and English wrap before measuring its footprint. */
  .sky.hand-seals .tip {
    width:max-content; max-width:min(23rem, max(112px, 100% - 142px));
    box-sizing:border-box; padding:4px 7px; white-space:normal; line-height:1.4;
    overflow-wrap:anywhere; text-shadow:0 1px 3px var(--sky-deep),0 0 7px var(--sky-deep);
    background:radial-gradient(ellipse closest-side, var(--sky-deep), transparent 150%);
  }
  .sky.hand-seals .tip :is(.rd,.gl) {
    position:static; transform:none; padding:0; background:none; font-size:max(14px,.875rem);
  }
  @media (prefers-reduced-motion:reduce) {
    .sky.hand-seals .tip { transition:none; }
  }
  `);

  // Work in the engine's logical pixels. Controls and the target are hard
  // stops. Prefer clear type over covering a nearby example at either end.
  function fitSkyTip(S, st, box, x, y, size, below) {
    const { w, h, top, blocks } = box;
    const right = S.W - 6 - w, bottom = S.H - S.foot - 6 - h;
    if (!(w > 0 && h > 0 && right >= 6 && bottom >= top && size > 0 &&
          x >= 0 && x <= S.W && y >= 0 && y <= S.H - S.foot)) return null;
    const stops = blocks.concat(S.mask || []);
    const gap = size * .62 + 5, aboveY = y - gap - h, belowY = y + gap;
    const centre = x - w / 2, left = clamp(centre, 6, right);
    let best = null, score = Infinity;
    function tryRow(t) {
      if (t < top || t > bottom || (t > aboveY && t < belowY)) return;
      const high = t <= aboveY;
      const rise = (high ? aboveY - t : t - belowY) + (high === below ? 4 : 0);
      if (rise >= score) return;
      const blocked = [], candidates = [left];
      for (const [cx,cy,rx,ry] of stops) {
        if (cy + ry + 4 <= t || cy - ry - 4 >= t + h) continue;
        const lo = cx - rx - 4 - w, hi = cx + rx + 4;
        blocked.push([lo,hi]);
        candidates.push(lo,hi);
      }
      for (const l of candidates) {
        const distance = rise + Math.abs(l - centre);
        if (l < 6 || l > right || distance >= score || blocked.some(([lo,hi]) => l > lo && l < hi)) continue;
        const covers = q => q.x + q.w/2 > l - 3 && q.x - q.w/2 < l + w + 3 &&
          q.y + q.h/2 > t - 3 && q.y - q.h/2 < t + h + 3;
        const cost = distance + ([st?.fHits,st?.wHits,st?.nHits,st?.vHits].some(list => list?.some(covers)) ? 60 : 0);
        if (cost < score) { best = { left:l, top:t }; score = cost; }
      }
    }
    tryRow(aboveY); tryRow(belowY);
    if (score > 4) for (const [,cy,,ry] of stops) {
      tryRow(cy - ry - h - 4); tryRow(cy + ry + 4);
    }
    return best;
  }

  // Shape evidence only. The app owns its record, answer, example and review.
  function skyWordPrint(S, W, v, wrap) {
    const st = W.star;
    if (!v || st?.wv !== v || W.lens !== 'star' || !st.ok || S.dead || S.paused) return null;
    const lay = v.lay, word = W.D.words[v.wi];
    if (!lay || !word || !(v.capA > .5) || lay.wi !== v.wi) return null;
    const letters = new Set();
    let origin = '';
    const term = W.starForm?.(v.wi, v.letter) || W.starForm?.(v.wi) || word[0];
    if (term === lay.text && lay.glyphs.map(g => g.ch).join('') === lay.text) {
      for (const { k, ch } of lay.glyphs) {
        if (!(k >= 0) || W.D.kanji[k]?.[0] !== ch || !word[4]?.includes(k) ||
            !st.words[k]?.includes(v.wi)) continue;
        letters.add(ch);
        if (k === v.letter) origin = ch;
      }
    }
    const result = { term, reading: lay.rd?.whole || '', letters: [...letters], origin };
    // Do not extrapolate a moving caption or animate from a guessed instance.
    if (letters.size && !S.reduced && v.a === 1 && lay.W === S.W && lay.H === S.H && wrap) {
      const box = wrap.getBoundingClientRect();
      if (Math.round(box.width) === S.W && Math.round(box.height) === S.H)
        result.frame = { left: box.left, top: box.top, width: box.width, height: box.height,
          y: lay.wy, size: lay.G, glyphs: lay.glyphs.map(({ ch, x }) => ({ ch, x })) };
    }
    return result;
  }

  // Apply the rail before sorting, paging or taking the first few rows.
  // Directly opened words, their literal components and attested examples
  // retain their canonical identities even when they are outside the band.
  function discoveryFor(W) {
    const word = wi => !W.studyBand || (W.lvl[wi] === W.studyBand && !W.star?.hid?.has(wi));
    const words = k => W.studyBand
      ? (W.star?.study?.words[k] ?? W.fam[k].filter(word))
      : W.fam[k];
    const count = k => (W.star.study || W.star).words[k]?.length || 0;
    const character = k => !W.studyBand || !!words(k).length;
    const members = list => W.studyBand ? list.filter(character) : list;
    const group = g => {
      if (!W.studyBand || !g) return g;
      const chars = members(g.chars);
      const carry = new Set(chars.flatMap(words)).size;
      return { ...g, chars, carry, words: g.words.filter(word) };
    };
    const size = c => W.studyBand ? members(c.members).length : c.cnt;
    return { word, words, count, character, members, group, size };
  }

  // The edge is for navigation. Keep its symbols distinct from characters
  // the reader can open. The Japanese index keeps its kanji and kana pairs.
  const bearings = {
    '景': ['M2 16.6 9.2 6.9 16.8 16.6M13.7 12.1 16.4 8.8 22 16.6M3.4 19.45h17.2M7 10l2.2 1.2 2.2-1.2',
          'M18.4 5.6a1.8 1.8 0 1 0-3.6 0 1.8 1.8 0 1 0 3.6 0'],
    '壁': ['M2.8 5.5Q12 3.35 21.2 5.5v13Q12 16.35 2.8 18.5ZM2.8 12Q12 9.85 21.2 12M9 4.75v6.27m6-6.27v6.27m-6 0v6.4m6-6.4v6.4',
          'M10.7 5.5h2.6v4.1h-2.6z'],
    '俯': ['M2.1 14Q12 7.6 21.9 14M4.5 18.1Q12 12.9 19.5 18.1M12 4.1v6.4M8.9 7.4 12 4l3.1 3.4',
          'M13.35 10.95a1.35 1.35 0 1 1-2.7 0 1.35 1.35 0 1 1 2.7 0'],
    '表': ['M6 3.9h12v15.7H6zm-2.2 0h16.4M3.8 19.6h16.4M9.5 7v8m2.7-8v8m2.7-8v4.9',
          'M14 13.45h1.85v2.05H14z'],
    '正': ['M12 2v4m0 12v4M2 12h4m12 0h4M12 4.15a7.85 7.85 0 1 1 0 15.7 7.85 7.85 0 1 1 0-15.7',
          'M12 7.6 15.5 15 12 13l-3.5 2Z'],
  };
  function drawBearing(button) {
    const letter = button?.firstChild, strokes = bearings[letter?.data];
    if (!strokes || !button.querySelector('.nm') || !document.createElementNS) return;
    const make = (name, props) => {
      const part = document.createElementNS('http://www.w3.org/2000/svg', name);
      for (const [key, value] of Object.entries(props)) part.setAttribute(key, value);
      return part;
    };
    const icon = make('svg', { viewBox:'0 0 24 24', 'aria-hidden':'true', focusable:'false' });
    const title = make('title', {});
    title.textContent = letter.data;
    icon.append(title,
      make('path', { d:strokes[0], fill:'none', stroke:'currentColor', 'stroke-width':'1.28',
        'stroke-linecap':'round', 'stroke-linejoin':'round' }),
      make('path', { d:strokes[1], fill:'var(--sky-mark)' }));
    letter.replaceWith(icon);
  }

  window.BunkiSkyWeb = function (api, opt) {
    const { S, wrap, ui } = api, W = api.W, L = TXT[opt.lang === 'ja' ? 'ja' : 'en'];
    if (typeof W.next === 'boolean') wrap.classList.add('hand-seals');   // (star7) the seventh engine's look turns the column into a page-edge index
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const offers = discoveryFor(W);
    const web = W.web = { taken: new Set(), items: new Map(), leaving: [], lines: [], linesOut: [], caps: [], cur: null, trail: [], page: 0, walk: [] };
    const tip = el('div', 'tip'); tip.append(el('div', 'rd'), el('div', 'gl')); ui.append(tip);
    const trailEl = el('nav', 'trail'); ui.append(trailEl);
    if (wrap.classList.contains('hand-seals')) {
      trailEl.setAttribute('aria-label', opt.lang === 'ja' ? 'たどった道' : 'Path through the sky');
      trailEl.addEventListener('focusin', e => {
        const a = e.target.getBoundingClientRect(), b = trailEl.getBoundingClientRect();
        if (a.left < b.left) trailEl.scrollLeft -= b.left - a.left;
        else if (a.right > b.right) trailEl.scrollLeft += a.right - b.right;
      });
    }
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; const HINT = coarse ? L.hintTouch : L.hint;
    const hint = el('div', 'hint', HINT); ui.append(hint);
    const hand = wrap.classList.contains('hand-seals');
    if (hand) { tip.setAttribute('role','tooltip'); tip.setAttribute('aria-hidden','true'); }
    const copy = hand ? el('span', '', HINT) : hint;
    if (hand) {
      hint.replaceChildren(copy);
      // Only overflowing evidence accepts a gesture. A short cue still lets a drag reach the sky.
      const fit = () => {
        if (!hint.classList.contains('top') && hint.scrollHeight > hint.clientHeight) hint.tabIndex = 0;
        else hint.removeAttribute('tabindex');
      };
      if (window.ResizeObserver) {
        const observer = new ResizeObserver(fit);
        observer.observe(copy); observer.observe(hint);
        const unbind = S.unbind;
        S.unbind = () => { observer.disconnect(); unbind?.(); };
      } else hint.tabIndex = 0;
      hint.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    }
    const legend = el('div', 'legend'); ui.append(legend); let legendRows = [];
    /* the legend is built for what is open and lists only the kinds of line that are on the screen */
    function buildLegend(kind, lines) {
      legend.textContent = ''; legendRows = []; const has = (k) => lines.some((l) => l.kind === k), rows = [];
      if (has('cord')) rows.push(['', 'cord', kind === 'k' ? L.legendParts : L.legendCord]);
      if (has('fam')) rows.push(['f', 'fam', kind === 'k' ? L.legendOwn : kind === 'g' ? L.legendEx : kind === 'p' ? L.legendCarry : L.legendFam]);
      if (has('sem')) rows.push(['s', 'sem', L.legendSem]);
      if (S.W >= 720) rows.push(['t', 'turn', kind === 'r' || kind === 'p' ? L.famFly : L.legendTurn]);
      for (const [c, k, t] of rows) { const s = el('span'); s.append(el('i', c, c === 't' ? '⟲' : null), document.createTextNode(t)); legend.append(s); legendRows.push({ k, node: s }); }
    }
    /* reach: the words in view, and the pieces of an opened word, are real buttons for the keyboard and for a screen
     * reader. They are not drawn (the sky draws them); the one that holds the focus carries a ring, at once. */
    wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', L.skyLabel); api.canvas.setAttribute('aria-hidden', 'true');
    const reach = el('div', 'reach'); reach.setAttribute('role', 'group'); reach.setAttribute('aria-label', L.reach); ui.append(reach);
    const ring = el('div', 'ring'); ui.append(ring);
    const say = el('div', 'say'); say.setAttribute('aria-live', 'polite'); ui.append(say);
    let reachSig = '', focused = null, reachBand = 0, reachOverview = '';
    const rdS = (i) => (W.rdS || W.rd)[i] || '';   // (round 2) the reading that is shown for a word: composed from the checked table where it can be, never the stored reading of an inflected form (sky-world.js readShown)
    const glossOf = (i) => (W.glossFix && W.glossFix[i]) || W.D.words[i][2] || '';   // (truth round) a word's meaning: the corrected one where the file has one (sky-stars.json gloss), as the open word and the ring show it
    /* (truth round) a kanji's readings and meaning as the line under it says them (W.kanjiSay, sky-world.js); where the file has no table, what each place printed before */
    const kRd = (k, old) => { const ks = W.kanjiSay && W.kanjiSay(k); return ks ? ks.rd : old; }, kGl = (k) => { const ks = W.kanjiSay && W.kanjiSay(k); return ks ? ks.gl1 : W.D.kanji[k][1] || ''; };
    const wordLabel = (i, includeGloss = true, form) => { const w = W.D.words[i], g = includeGloss && glossOf(i); return (form || w[0]) + (rdS(i) ? '、' + rdS(i) : '') + (g ? ': ' + g : ''); };
    function setReach(list, label) {
      const sig = label + '#' + (W.studyCode || '') + '#' + list.map(x => x.key).join('|');
      if (sig === reachSig) return;
      const prior = focused?.key;
      focused?.blur?.();
      reachSig = sig; focused = null; W.kbFocus = false; ring.style.opacity = '0';
      reach.textContent = ''; reach.setAttribute('aria-label', label);
      reachButtons.clear();
      const st = hand && !web.cur && W.lens === 'star' && !(W.tgt?.ov > .5) ? W.star : null;
      const visit = st?.wv, sel = st?.sel, page = st?.lay?.open, band = W.studyBand;
      for (const x of list) {
        const b = el('button', '', x.label); b.type = 'button';
        b.addEventListener('click', e => {
          e.stopPropagation();
          // A keyboard click can arrive before the new page's first paint.
          if (reachButtons.get(x.key) !== b || b.isConnected === false) return;
          if (st && (S.dead || S.paused || !W.ready || web.cur || W.lens !== 'star' ||
              W.star !== st || !st.ok || st.wv !== visit || st.sel !== sel || st.lay?.open !== page ||
              band !== W.studyBand || W.tgt?.ov > .5 || st.far || W.nightChart?.fanned ||
              api.wall?.mode?.() || !x.pos())) return;
          if (visit && (!(visit.capA > .5) || !wvNodes.has(visit) || wvNodes.get(visit).node.inert ||
              ui.querySelector('.nc-sheet[open],.nc-star-words:not([hidden])') ||
              ui.ownerDocument?.querySelector('.pl-intro:not([hidden])'))) return;
          x.act();
        });
        b.addEventListener('focus', () => { focused = x; W.kbFocus = true; x.focus?.(); });
        b.addEventListener('blur', () => {
          x.blur?.();
          if (focused === x) { focused = null; W.kbFocus = false; ring.style.opacity = '0'; }
        });
        reach.append(b);
        reachButtons.set(x.key,b);
      }
      if (prior) (reachButtons.get(prior) || reach.firstChild)?.focus({preventScroll:true});
    }
    const reachButtons = new Map();
    const wordHitKey = h => h.t + h.i + ':' + (h.letter ?? '');
    let reachWord = null, reachSelection = -1, reachPage = 0, reachPins = '', reachFocus = null;
    let familyView = null;
    if (hand) {
      const previousUnbind = S.unbind;
      S.unbind = () => { familyView?.dispose(); familyView = null; previousUnbind?.(); };
    }
    function refreshReach(force) {
      if (!W.ready) return;
      if (web.cur && familyView) { setReach([], L.reach); return; } // The visible controls own the keyboard too.
      if (web.cur) { const order = { centre: 0, hub: 1, fam: 2, own: 2, sem: 3, homo: 4, kin: 5, ring: 5 }, its = [...web.items.values()].filter((it) => it.kind !== 'a' && it.kind !== 'l' && !(it.kind === 'x')).sort((a, b) => order[a.role] - order[b.role] || (a.delay - b.delay));
        setReach(its.map((it) => ({ key: it.key + ':' + it.role, label: it.kind === 'w' ? wordLabel(it.id) : it.kind === 'k' ? W.D.kanji[it.id][0] + (kGl(it.id) ? ': ' + kGl(it.id) : '') : it.kind === 'g' ? it.text : it.kind === 'r' ? it.text + ': ' + L.seeFamily : it.text + (W.D.parts[it.id] ? ': ' + (W.D.parts[it.id][2] || W.D.parts[it.id][1] || '') : ''), act: () => web.tap({ t: 'i', item: it }), pos: () => (web.items.get(it.key) === it && it.born ? { x: it.x.x, y: it.y.x, w: it.w || it.s.x, h: it.s.x * 1.24 } : null) })), L.reach); return; }
      if (focused && !force) return;   // the list never changes under the focus (letting a family go is the one exception: the focus moves to the nearest word)
      if (W.tgt && W.tgt.ov > .5) {
        // The comparison engine shares this keyboard layer. Its sectors
        // provide a bearing but no projected targets or family actions.
        if (typeof W.openRidge !== 'function' || typeof W.focusRidge !== 'function') {
          setReach(W.sectors().filter(s => s.name !== '…' && Number.isFinite(s.th)).map((s, i) => ({
            key: 'sector-' + W.lens + '-' + i + '-' + s.name,
            label: L.sayDown(s.name + (s.sub ? ' ' + s.sub : '')),
            act: () => { W.cam.aTo = s.th; W.setOver(false); },
            pos: () => null,
          })), L.reachOver);
          return;
        }
        // The keyboard travels the same landings as the hand. A focus
        // ring appears only once its label has actually been submitted.
        const list = W.sectors().map(s => ({
          key: 'ridge-' + s.key,
          label: s.g ? L.sayFamily(s.g.label + ' ' + s.g.name, offers.members(s.g.chars).length)
            : s.ki != null && W.star?.ok && W.star.con[s.ki] >= 0 ? L.sayStar(s.name, s.sub, offers.count(s.ki))
              : L.sayDown(s.name + (s.sub ? ' ' + s.sub : '')),
          act: () => W.openRidge(s),
          focus: () => W.focusRidge(s),
          blur: () => { if (W.ridgeFocus === s) W.ridgeFocus = null; },
          pos: () => W.rimHits?.find(b => b.route === s && b.f >= S.frame - 1) || null,
        }));
        setReach(list, L.reachOver);
        return;
      }
      if (W.lens === 'star' && W.star?.ok && W.star.wv) {
        const st = W.star, list = [], seen = new Set();
        for (const h of st.vHits) {
          if (h.t === 'vv') continue;
          const key = wordHitKey(h);
          if (seen.has(key)) continue;
          seen.add(key);
          const {t,i,letter} = h, k = t === 'vk' ? W.D.kanji[i] : null;
          list.push({ key, label: k ? L.sayStar(k[0], kGl(i), offers.count(i))
            : wordLabel(i,true,W.starForm?.(i,letter)),
            act: () => web.tap({t,i,letter}),
            pos: () => st.vHits.find(z => wordHitKey(z) === key) || null });
        }
        setReach(list, L.reach); return;
      }
      if (W.lens === 'star' && W.star && W.star.ok) { const st = W.star, list = [];   // among the stars: the words of the touched star, then the largest stars in view, then the constellations named in view
        for (const h of (st.aHits || [])) { const c = st.cons[h.ci]; list.push({ key: 'sa' + h.ci, label: L.sayFamily((c.sign || c.label) + ' ' + c.name, offers.size(c)), act: () => web.tap({ t: 'sa', i: h.ci }), pos: () => { const q = st.aHits.find((z) => z.ci === h.ci); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } }); }   // (the door in the leading family's title)
        for (const h of st.wHits.slice(0, 40)) list.push({ key: 'sw' + h.wi, label: wordLabel(h.wi,true,W.starForm?.(h.wi,st.sel)), act: () => web.tap({ t: 'sw', i: h.wi, k: h.k }), pos: () => { const q = st.wHits.find((z) => z.wi === h.wi); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } });
        for (const k of st.hits.slice().sort((a, b) => st.cs[b] - st.cs[a]).slice(0, 14)) list.push({ key: 's' + k, label: L.sayStar(W.D.kanji[k][0], kGl(k), offers.count(k)), act: () => web.tap({ t: 's', i: k }), pos: () => (st.hits.includes(k) && st.ss[k] > 0 ? { x: st.sx[k], y: st.sy[k], w: Math.max(14, st.cs[k]) * 1.1, h: Math.max(14, st.cs[k]) * 1.24 } : null) });
        for (const h of st.nHits.slice(0, 10)) { const c = st.cons[h.ci]; list.push({ key: 'sc' + h.ci, label: L.sayFamily((c.sign || c.label) + ' ' + c.name, offers.size(c)), act: () => W.starFrame(h.ci), pos: () => { const q = st.nHits.find((z) => z.ci === h.ci); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } }); }
        if (W.river?.ok && st.sel < 0) for (const h of W.river.hits.filter(visibleKana).sort((a, b) => b.h - a.h).slice(0, 8)) {
          const i = h.i, row = W.river.w[i], id = W.river.version, rd = row?.[0];
          if (!rd) continue;
          list.push({ key: 'kw' + i + '/' + id, label: rd + (row[1] ? ', ' + row[1] : ''),
            act: () => web.tap({ t: 'kw', i, id, rd }),
            pos: () => W.river.hits.find(hit => hit.i === i) || null });
        }
        setReach(list, L.reach); return; }
      const top = W.hits.slice().sort((a, b) => W.vis[b * 5 + 2] - W.vis[a * 5 + 2]).slice(0, 14);
      const list = top.map((i) => ({ key: 'w' + i, label: wordLabel(i), act: () => open('w', i), pos: () => (W.visAt[i] >= S.frame - 1 ? { x: W.vis[i * 5], y: W.vis[i * 5 + 1], w: W.vis[i * 5 + 4], h: W.vis[i * 5 + 2] * 1.3 } : null) }));
      if (W.lens === 'mean' && W.mOrder && W.sHits) for (const h of W.sHits) { if (h.gi == null || !h.on || !h.big || h.nd || list.some((x) => x.key === 'sign' + h.gi)) continue; const g = W.mOrder.groups[h.gi];   // the names of the radical groups on the horizon: each a door to its whole family
        list.push({ key: 'sign' + g.i, label: L.sayFamily(g.label + ' ' + g.name, offers.members(g.chars).length), act: () => open('r', g.i), focus: () => { W.signFocus = g.i; }, blur: () => { if (W.signFocus === g.i) W.signFocus = -1; }, pos: () => { const q = W.sHits.find((z) => z.gi === g.i); return q ? { x: q.x, y: q.y + q.b / 2, w: q.w, h: q.s * 1.5 + q.b } : null; } }); }
      if (W.lens === 'mean' && W.hHits) for (const h of W.hHits.filter((x) => x.on).sort((a, b) => b.s - a.s).slice(0, 6)) { const k = W.D.kanji[h.k];   // the largest heads in view: each a door to its character
        list.push({ key: 'head' + h.k, label: k[0] + (kGl(h.k) ? ': ' + kGl(h.k) : ''), act: () => open('k', h.k), pos: () => { const q = W.hHits.find((z) => z.k === h.k); return q ? { x: q.x, y: q.y, w: q.s * 1.1, h: q.s * 1.24 } : null; } }); }
      setReach(list, L.reach);
    }
    let hinted = false, marginKey = '', starSeen = false;
    W.onTouch = () => {
      // The full web pass waits while a pointer is down. Retire only the
      // invitation at the first real movement. A word's own line stays put.
      const st = W.star;
      if (!hinted && hand && !starSeen && W.lens === 'star' && !web.cur && st &&
          st.sel < 0 && st.word < 0 && !st.wv && !(W.river?.sel >= 0)) {
        hint.classList.remove('on');
        marginKey = '';
      }
      hinted = true;
    };
    /* the line on the paper margin: first how to move; after the first touch, what the present order is, that the
     * words in gold are his own, and what the red thread is. From above it stands at the top left with the red lines
     * explained. Each arrives only when the thing it speaks of is on the screen. */
    const GLYPH = { star: '星', form: '形', sound: '音', read: '読', mean: '部' };
    /* why a line exists, in one line of type: the word, its reading, its gloss, and its make-up from the first sense of each of its kanji */
    const whyLine = (wi) => {   // what a word is made of, said truly: how each kanji is read in it (the checked reading table, sky-stars.json readIn), never a sum of dictionary meanings; a word read as a whole or written for its sound says so
      const D = W.D, w = D.words[wi], ja = opt.lang === 'ja', gl = (W.glossFix && W.glossFix[wi]) || w[2], head = w[0] + (rdS(wi) ? '　' + rdS(wi) : '') + (gl ? '　' + gl : ''), ri = W.readIn && W.readIn[wi];
      if (!ri || (W.readShown && (W.readShown(wi).held || W.readShown(wi).fixed))) return head;   // (round 2: the table and the lead's checked file give this word different readings: its reading is not shown, and neither is the table's account of how it is made. Truth round: nor where the lead ruled a reading the table's pieces do not give, 阿礼 あれ)
      const kind = ri[0], pcs = ri[1] || [];
      if (kind === 'word' || pcs.some((x) => x[2] === 'whole')) return head + '　·　' + (ja ? '全体でひとつの読み（熟字訓）' : 'read as a whole');
      if (kind === 'sound') return head + '　·　' + (ja ? '音を借りた書き方（当て字）' : 'written for its sound');
      if (pcs.length >= 2 && (kind === 'on' || kind === 'kun' || kind === 'mixed')) return head + '　·　' + pcs.map((x) => x[0] + ' ' + (x[3] || String(x[1]).replace('.', ''))).join(' ＋ ');   // (truth round: the kana each kanji takes IN THIS WORD, the table's own piece: 戸 と ＋ 口 ぐち, 花 はな ＋ 火 び; where the table has no kana for a piece, its listed reading as before)
      return head; };
    // Kana rows have their own numbering. Never use one as a sky word ID.
    let kanaVisit = null;
    const visibleKana = h => h.x >= 0 && h.y >= 0 && h.x < S.W && h.y < S.H - S.foot &&
      (!W.studyBand || W.river.bands?.[h.i] === W.studyBand);
    // The same live row serves the listening tool, keyboard and pointer.
    // A printed kana form can be heard even when it has no dictionary entry.
    W.kanaRow = hit => {
      const rv = W.river, i = hit.i, row = rv?.w?.[i], word = row?.[0];
      if (!Number.isInteger(i) || !Array.isArray(row) || typeof word !== 'string' || !/^[ぁ-ゖァ-ヶー]+$/u.test(word) ||
          (hit.rd !== undefined && hit.rd !== word) || (hit.id !== undefined && hit.id !== rv.version)) return null;
      if (!rv.ok || S.dead || S.paused || !W.ready || web.cur || api.wall?.mode?.() ||
          W.lens !== 'star' || !W.star?.ok || W.star.sel >= 0 || W.star.wv || W.tgt?.ov > .5 ||
          opt.study?.control?.state?.preview) return null;
      return rv.hits.some(h => h.i === i && visibleKana(h)) ? row : null;
    };
    function kanaLine(i) {
      const row = W.river?.w[i], ja = opt.lang === 'ja';
      if (!row) return '';
      const entry = kanaVisit?.row === row && kanaVisit.available;
      const cue = entry ? (ja ? 'もう一度で辞書へ' : coarse ? 'Tap again to open' : 'Click again or press Enter')
        : (ja ? '天の川 · 仮名で書く言葉' : 'the river of kana · written in kana only');
      return row[0] + (row[1] ? '　' + row[1] : '') + '　·　' + cue;
    }
    function tapKana(hit, event) {
      if (event?.type === 'pointercancel' || event?.repeat) return false;
      const row = W.kanaRow(hit);
      if (!row) return false;
      const rv = W.river, i = hit.i, word = row[0], version = rv.version, family = W.star.con1;
      const again = rv.sel === i && kanaVisit?.row === row && kanaVisit.word === word;
      if (again && kanaVisit.pending && kanaVisit.version === version) return false;
      if (!W.starKana?.(i)) return false;
      const entry = { kind: 'word', word, reading: word };
      const verified = () => {
        try { return typeof opt.onOpen === 'function' && opt.primaryReading?.(word) === word && opt.canOpen?.(entry) === true; }
        catch { return false; }
      };
      const visit = kanaVisit = { row, word, version, available: verified(), pending: false };
      say.textContent = kanaLine(i);
      starSeen = true;
      if (!again || !visit.available) return false;
      entry.current = () => kanaVisit === visit && W.river === rv && rv.sel === i && rv.version === version &&
        W.star?.con1 === family && row[0] === word && W.kanaRow(hit) === row && verified();
      const finish = ok => {
        visit.pending = false;
        if (ok !== true && entry.current()) {
          visit.available = false;
          say.textContent = opt.lang === 'ja' ? '今はこの項目を開けません。' : 'This entry is unavailable right now.';
        }
        return ok === true;
      };
      visit.pending = true;
      try {
        const opened = opt.onOpen(entry);
        return opened?.then ? opened.then(finish, () => finish(false)) : finish(opened);
      } catch { return finish(false); }
    }
    /* (round 2) the foot line of an open word says what is true of THIS word: which kanji can be gone to and where their names stand ("touch 沸 or 騰 at the sides to go to that kanji"),
     * that another word opens when there is one beside it, and the way back. A click on the large word itself does nothing, so the line no longer says "touch one of its kanji". */
    const wordFootOf = (v) => { const st = W.star, gs = v.lay.groups.filter((g) => st.con[g.k] >= 0), ks = gs.map((g) => g.ch), where = gs.some((g) => g.slot === 'N') ? 'under' : gs.some((g) => g.up) ? 'around' : gs.length > 1 ? 'sides' : 'side';
      return L.wordFoot(ks, where, v.lay.groups.some((g) => g.rows.length > 0), coarse); };
    // Respect the actual host controls, including the Kyoto door. Reserve the
    // largest size of the held character so that page turns never move a key.
    function readingRoom(st) {
      const k = st.sel, lay = st.lay, floor = S.H - S.foot;
      let lanes = [[56, S.W - 70]];
      function reserve(x,y,w,h) {
        if (!(w > 0 && h > 0 && y < floor - 6 && y+h > floor - 62)) return;
        lanes = lanes.flatMap(([a,b]) => [
          [a,Math.min(b,Math.floor(x)-4)], [Math.max(a,Math.ceil(x+w)+4),b],
        ].filter(([l,r]) => r-l >= 44));
      }
      for (const rect of S.clear || []) reserve(...rect);
      if (S.toolsBox) {
        const [x,y,w,h] = S.toolsBox;
        reserve(x-w,y-h,w*2,h*2);
      }
      const x = st.byHand ? st.sx[k]+st.dx[k] : S.px, y = st.byHand ? st.sy[k]+st.dy[k] : S.py;
      const size = Math.max(lay.cs,lay.portrait), r = Math.ceil(size*.62);
      reserve(x-r,y-r,r*2,r*2);
      const line = y + lay.ry + (size-lay.cs)*.58;
      const space = lanes.sort(([a,b],[c,d]) => (d-c)-(b-a))[0];
      if (!space || floor < 116 || space[1]-space[0] < 44) return null;
      const width = Math.min(470,space[1]-space[0]);
      const left = Math.round(clamp((S.W-width)/2,space[0],space[1]-width));
      return {left,width,parts:line>=62 && line+16<=floor-60};
    }

    function makeReadingFoot() {
      const ja = opt.lang === 'ja';
      let row, letter, glyph, verb, prev, count, next, parts, frame, pressed, child;
      const covered = () => ui.querySelector('.nc-sheet[open],.nc-star-words:not([hidden]),.nc-inlay:not([hidden])') ||
        ui.ownerDocument?.querySelector('.pl-intro:not([hidden])');
      const owner = () => {
        const st = W.star, chart = W.nightChart;
        return !S.dead && !S.paused && W.ready && W.fonts && W.lens === 'star' && !web.cur &&
          typeof W.starPage === 'function' && typeof W.starCount === 'function' &&
          st?.ok && st.kk > .9 && st.sel >= 0 && st.lay?.k === st.sel && !st.far && st.fzS < .25 &&
          !st.wv && !(st.word >= 0 || st.why >= 0 || st.diveZ > 0) && wcardWi < 0 &&
          !chart?.enteringWords && !chart?.fanned && !chart?.forked && !chart?.ready && !api.wall?.mode?.();
      };
      function same() {
        const st = W.star;
        return frame && frame.lay === st.lay && frame.page === st.lay.open && frame.band === W.studyBand &&
          frame.place === st.places?.at(-1) && frame.parts === frame.place?.parts &&
          frame.w === S.W && frame.h === S.H && frame.foot === S.foot;
      }
      function activate(button) {
        if (!owner() || !same() || !row || row.hidden || button.hidden || covered() ||
            button.getAttribute('aria-disabled') === 'true') return;
        if (button === letter) {
          const k = frame.lay.k, place = frame.place, had = row.getRootNode().activeElement === letter;
          open('k',k);
          if (web.cur?.kind !== 'k' || web.cur.id !== k) return;
          child = had ? {k,place} : null;
          if (had) familyView?.field.firstChild.focus({preventScroll:true});
        } else if (button === parts) W.starParts?.();
        else W.starPage(button === prev ? -1 : 1);
        sync();
        W.wake?.();
      }
      function mount() {
        row = el('div','star-reading-foot');
        row.setAttribute('role','group');
        row.lang = ja ? 'ja' : 'en';
        const button = (cls,text,label) => {
          const b = el('button',cls,text);
          b.type = 'button';
          if (label) b.setAttribute('aria-label',label);
          b.addEventListener('pointerdown',e => {
            e.stopPropagation();
            pressed = owner() && same() && e.button === 0 ? {b,frame} : null;
          });
          b.addEventListener('pointercancel',() => { pressed = null; });
          b.addEventListener('click',e => {
            e.stopPropagation();
            const down = pressed;
            pressed = null;
            if (e.detail > 0 && (down?.b !== b || down.frame !== frame)) return;
            activate(b);
          });
          return b;
        };
        letter = button('letter');
        glyph = el('b'); glyph.lang = 'ja';
        verb = el('span','',ja ? 'を開く' : 'Open');
        if (ja) letter.append(glyph,verb); else letter.append(verb,glyph);
        prev = button('turn','‹',ja ? '前の言葉' : 'Previous words');
        next = button('turn','›',ja ? '次の言葉' : 'Next words');
        count = el('span','position');
        count.setAttribute('role','status'); count.setAttribute('aria-atomic','true');
        parts = button('parts');
        row.append(letter,prev,count,next,parts);
        row.addEventListener('keydown',e => {
          if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
          e.preventDefault(); e.stopPropagation();
          activate(e.key === 'ArrowLeft' ? prev : next);
        });
        ui.append(row);
      }
      function hide() {
        if (row && !row.hidden) { row.hidden = true; tipRoom = null; }
        frame = pressed = null;
      }
      function sync() {
        if (!owner()) { hide(); return false; }
        const st = W.star, lay = st.lay;
        if (st.selA < .9) { hide(); return true; }
        if (same() && frame.clear === S.clear && frame.tools === S.toolsBox) return true;
        if (covered()) { hide(); return true; }
        const room = readingRoom(st);
        if (!room) { hide(); return true; }
        const {width,left} = room, place = st.places?.at(-1);
        if (same() && frame.left === left && frame.width === width && frame.line === room.parts) {
          frame.clear = S.clear; frame.tools = S.toolsBox;
          return true;
        }
        if (!row) mount();
        const active = row.getRootNode().activeElement, ch = W.D.kanji[st.sel][0];
        frame = {lay,place,page:lay.open,parts:place?.parts,band:W.studyBand,width,left,line:room.parts,
          clear:S.clear,tools:S.toolsBox,w:S.W,h:S.H,foot:S.foot};
        const [visible,total,more] = W.starCount(), indexes = [];
        let earlier = false;
        lay.items.forEach((it,i) => {
          if (it.placed && it.step === lay.open-1) indexes.push(i+1);
          if (it.placed && it.step < lay.open-1) earlier = true;
        });
        // Page capacities differ and some words will not fit at all. Number
        // these words in the real ordered family, not page * capacity.
        const span = indexes.join(indexes[1] === indexes[0]+1 ? '–' : ja ? '・' : ', ');
        const turn = width >= 132 && (earlier || more), short = turn && width < 272;
        const empty = !total && Number.isInteger(W.studyBand) && W.studyBand >= 1 && W.studyBand <= 5;
        const narrow = width < (turn ? 244 : empty ? 228 : total ? 184 : 106);
        const switchable = !!(room.parts && lay.pts?.length && place?.k === st.sel &&
          typeof W.starParts === 'function' && width >= (turn ? 420 : empty ? 328 : 284));
        row.style.left = left+'px'; row.style.width = width+'px';
        row.setAttribute('aria-label',ja ? ch+'の言葉' : 'Words with '+ch);
        glyph.textContent = ch;
        verb.textContent = ja ? (narrow ? '開く' : 'を開く') : 'Open';
        letter.toggleAttribute('data-short',narrow);
        letter.style.width = narrow ? '44px' : '98px';
        letter.setAttribute('aria-label',ja ? ch+'を開く' : 'Open '+ch);
        prev.hidden = next.hidden = !turn;
        prev.setAttribute('aria-disabled',String(!earlier)); next.setAttribute('aria-disabled',String(!more));
        const fraction = short && width < 219 && String(total).length > 2;
        const of = ja || short ? ' / ' : ' of ';
        const all = empty ? (ja ? 'N'+W.studyBand+'の言葉なし' : 'No N'+W.studyBand+' words')
          : ja ? total+'語' : total+(total === 1 ? ' word' : ' words');
        const text = turn && visible ? span+(fraction ? '\n' : short ? '/' : of)+total : all;
        count.hidden = empty ? width < 166 : !total || (turn ? width < 174 : width < 130);
        count.toggleAttribute('data-fraction',fraction);
        count.style.width = (turn ? Math.min(126,width-(narrow ? 132 : 186))
          : empty ? Math.min(130,width-(narrow ? 44 : 98)) : 86)+'px';
        count.setAttribute('aria-label',turn && visible ?
          (ja ? total+'語中、'+span.replace('–','〜')+'語目' : span+' of '+total+' words') : all);
        if (count.textContent !== text) count.textContent = text;
        parts.hidden = !switchable; parts.style.width = '98px';
        parts.textContent = place?.parts ? (ja ? '読み' : 'Readings') : (ja ? '構成' : 'Parts');
        parts.setAttribute('aria-label',place?.parts ? (ja ? ch+'の読みに戻る' : 'Show readings of '+ch)
          : (ja ? ch+'の構成を見る' : 'Show the parts of '+ch));
        row.hidden = false; tipRoom = null;
        if (active === parts && parts.hidden || (active === prev || active === next) && !turn)
          letter.focus({preventScroll:true});
        return true;
      }
      return {sync,continues:() => frame && frame.lay === W.star.lay && frame.band === W.studyBand,back(held){
        const from = child; child = null;
        if (held && from && sync() && frame?.lay.k === from.k && frame.place === from.place)
          letter.focus({preventScroll:true});
      }};
    }
    if (hand) web.readingFoot = makeReadingFoot();
    function margin() {
      const over = S.view ? S.view.over : 0, above = W.tgt && W.tgt.ov > 0.5, wide = S.W >= 720; let text = '', cls = '';
      const page = W.nightChart?.enteringWords || W.nightChart?.fanned;
      const reading = web.readingFoot?.sync();
      if (skey) {
        const on = !reading && !page && !web.cur && W.lens === 'star' && W.star?.ok && W.star.sel >= 0 && W.star.fzS < 0.25;
        if (skey.classList.contains('on') !== on) skey.classList.toggle('on', on);
        if (S.look !== skeyLook) keyWords();
      }
      if (web.cur || page || reading) text = '';
      else if (W.lens === 'star' && W.star && W.star.ok) { const st = W.star; if (st.kk > 0.9 && W.fonts && st.fzS < 0.25) {   // the stars: one short line that says what a touch does, until he has touched a star in this visit; with a star touched, what its lines are; with a line touched, what that word is made of
          if (st.wv) { if (!hand) { text = wordFootOf(st.wv); cls = 'line'; } }
          else if (st.sel >= 0 && st.why >= 0) { text = whyLine(st.why); cls = 'line'; } else if (st.sel >= 0) { const cn = W.starCount(); text = L.starLit(W.D.kanji[st.sel][0], cn[0], cn[1], cn[2]); cls = 'line'; } else if (st.word >= 0) { text = whyLine(st.word); cls = 'line'; } else if (W.river && W.river.sel >= 0) { text = kanaLine(W.river.sel); cls = 'line'; } else if (!starSeen && !hinted) {   /* (the line that says how to move leaves at his first drag, scroll, key or touch and does not come back in this visit: he has acted) */ text = hand && W.hintStar ? W.hintStar(opt.lang, coarse) : coarse ? L.hintStarTouch : W.hintStar ? W.hintStar(opt.lang === 'ja' ? 'ja' : 'en') : L.hintStar; cls = hand && W.namedHint ? 'line star named' : 'line'; } } }
      else if (above) { if (over > 0.84) { text = (coarse || !wide ? L.hintOverTouch : L.hintOver) + (W.lens === 'mean' ? ' ' + L.overNames : '') + (wide ? ' ' + L.overLegend : ''); cls = 'top'; } }
      else if (over < 0.12 && W.fieldAlpha && W.fieldAlpha() > 0.9 && S.view.fwd[1] > -0.2 && S.view.fwd[1] < 0.05 && Math.abs(S.view.eye[1]) < 130) {   // only while the paper margin is what lies at the foot of the view
        /* from the first moment: what the order is and which words are his; until the first touch, also how to move */
        let line = GLYPH[W.lens] + '　' + W.lensCaption(W.lens).replace(/^.[：:]\s*/, ''); if (wide) { if (W.lens === 'mean' && S.W >= 1500) line += '　・　' + L.headLegend; line += '　・　' + L.ownLegend; if (web.walk.length > 1) line += '　・　' + L.pathLegend; }
        if (!hinted) { text = wide ? HINT + '\n' + line : HINT; } else { text = line; cls = 'line'; }
      }
      if (hand && text && cls === 'line' && W.lens === 'star' && W.star?.sel >= 0 &&
          S.W <= 820 && S.H - S.foot < 360 && !W.star?.wv) {
        cls += ' fold-key';
        // In the narrow strip, phrases turn as a unit. Ideographic
        // separators at the line edge would hang beyond the scroll box.
        if (W.star?.sel >= 0 && W.star.why < 0) {
          const ch = W.D.kanji[W.star.sel][0];
          const [shown,total,more] = W.starCount();
          const count = shown < total ? shown + '/' + total : String(total);
          const ja = opt.lang === 'ja';
          text = ch + ' · ' + count + (more ? (ja ? '\n続きは' + ch + 'をタップ' : '\nTap ' + ch + ' for more') : '') +
            (ja ? '\n言葉をタップしてひらく' : '\nTap a word to open it');
        }
        text = text.replace(/　・　/g, '\n').replace(/　/g, ' ');
        if (skey?.classList.contains('on')) text += '\n' + skeyT.map(node => node.nodeValue.replace(/　/g, ' ')).join('\n');
      }
      const key = cls + '|' + text; if (key === marginKey) return; marginKey = key;
      if (text) {
        if (hand && hint.hasAttribute('tabindex')) hint.scrollTop = 0;
        if (hand && cls === 'line star named' && W.namedBase) {
          const action = el('span', 'action'), ch = W.D.kanji[W.namedK]?.[0];
          action.lang = opt.lang === 'ja' ? 'ja' : 'en';
          const stem = text.startsWith(W.namedBase) ? W.namedBase : text;
          const at = ch ? stem.indexOf(ch) : -1;
          if (at < 0) action.textContent = stem;
          else {
            const mark = el('b', '', ch); mark.lang = 'ja';
            action.append(stem.slice(0, at), mark, stem.slice(at + ch.length));
          }
          action.append(el('span', 'purpose', text.slice(stem.length)));
          copy.replaceChildren(action);
        } else copy.textContent = text;
        hint.className = 'hint on' + (cls ? ' ' + cls : '') + (W.lens === 'star' && cls === 'line' ? ' star' : '');
      } else hint.classList.remove('on');
    }
    /* (builder 4) the key: while a kanji is touched, one small note at the foot says what the two kinds of line are. No other kind of line is drawn among the stars. */
    // The seventh sky no longer encodes radical and word by red and gold.
    // Omit this legacy key from the page and the accessibility tree together.
    const skey = hand && W.figRed === false ? null : el('div', 'skey');
    const skeyT = skey ? L.starKey.map((t, q) => { const row = el('div', ''), tx = document.createTextNode(t); row.append(el('i', q ? 'g' : ''), tx); skey.append(row); return tx; }) : [];
    if (skey) ui.append(skey);
    /* (star6) the key names each line by the colour this look draws it in (S.say, from LINE_SAY in sky.js): the words before the colon are the look's, the rest is the line's own */
    let skeyLook = ''; const keyWords = () => { skeyLook = S.look; const say = S.say || {}; L.starKey.forEach((t, q) => { const nm = q ? say.mark : say.cord, cut = t.search(/[:：]/); skeyT[q].nodeValue = nm && cut > 0 ? nm[L === TXT.ja ? 1 : 0] + t.slice(cut) : t; }); };
    /* (builder 4) a word touched a second time where it floats among the stars (one of his own, or a word of the touched kanji that has no partner to fly to): a small card beside it with its reading, its
     * meaning (the corrected gloss where the file has one), the true line of what it is made of, a sentence of his own reading if the context holds one, and the door to its full page. Nothing is dimmed. */
    const wcard = el('div', 'wcard'); ui.append(wcard); let wcardWi = -1;
    function showWordCard(wi) { const w = W.D.words[wi], line = whyLine(wi), cut = line.indexOf('　·　'), gl = (W.glossFix && W.glossFix[wi]) || w[2] || '';
      wcard.textContent = ''; const head = el('div', 'hd'); head.append(el('b', '', w[0]), el('span', 'rd', rdS(wi))); wcard.append(head); if (gl) wcard.append(el('div', 'gl', gl)); if (cut >= 0) wcard.append(el('div', 'mk', line.slice(cut + 3)));
      sentenceBlock(wcard, wi); const row = el('div'); row.style.cssText = 'display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;'; if (canOpen('w', wi)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('w', wi); }); row.append(b); } const lw = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →'); lw.type = 'button'; lw.addEventListener('click', (e) => { e.stopPropagation(); stepInsideWord(lw, wi); }); row.append(lw); wcard.append(row);
      wcardWi = wi; wcard.classList.add('on'); say.textContent = line; }
    function hideWordCard() { if (wcardWi < 0) return; wcardWi = -1; wcard.classList.remove('on'); }
    function placeWordCard() { if (wcardWi < 0) return; const st = W.star, h = st.fHits.find((z) => z.wi === wcardWi) || st.wHits.find((z) => z.wi === wcardWi); if (!h || (st.word !== wcardWi && st.why !== wcardWi) || web.cur) { hideWordCard(); return; }
      const cw = wcard.offsetWidth, ch = wcard.offsetHeight, thin = S.W < 720, right = h.x + h.w / 2 + 18 + cw < S.W - 70, x = thin ? clamp(h.x - cw / 2, 8, S.W - cw - 8) : right ? h.x + h.w / 2 + 18 : h.x - h.w / 2 - 18 - cw, y = thin ? Math.min(h.y + h.h / 2 + 14, S.H - S.foot - ch - 50) : clamp(h.y - ch / 2, 70, S.H - S.foot - ch - 60);
      wcard.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
    // The large spelling and its ruby live in the sky. Hold the corresponding
    // dictionary identity and the two direct actions across reflow and Back.
    const wvNodes = new Map();
    function wordNote(node, v, wi) {
      const ja = opt.lang === 'ja', word = W.D.words[wi], reading = rdS(wi);
      const term = W.starForm?.(wi, v.letter) || W.starForm?.(wi) || word[0];
      const label = term + (reading && reading !== term ? '、' + reading : '');
      const note = el('div','word-note'), sense = el('div','sense'), doors = el('div','word-doors');
      const record = { node, note, wi };
      node.setAttribute('role','group'); node.setAttribute('aria-label',label);
      node.inert = true;
      doors.lang = ja ? 'ja' : 'en';
      note.setAttribute('role','group');
      note.setAttribute('aria-label',ja ? '意味と例文' : 'Meaning and example');
      note.addEventListener('wheel', e => e.stopPropagation(), {passive:true});
      note.append(sense); node.append(note,doors);
      const current = () => !S.dead && !S.paused && W.ready && W.fonts && !web.cur && W.lens === 'star' && W.star?.ok &&
        W.star.wv === v && v.inside === inside && v.capA > .5 && !W.star.far && v.wi === wi &&
        v.lay?.wi === wi && v.lay.text === term && v.lay.rd?.whole === reading && rdS(wi) === reading &&
        W.D.words[wi] === word && v.lay.glyphs.map(g=>g.ch).join('') === term &&
        node.isConnected !== false && wvNodes.get(v) === record && !api.wall?.mode?.() &&
        !ui.querySelector('.nc-sheet[open],.nc-star-words:not([hidden])') &&
        !ui.ownerDocument?.querySelector('.pl-intro:not([hidden])');
      const changed = () => { v.cap = null; W.wake?.(); };
      function action(cls, name, fn) {
        const b = el('button',cls,name);
        b.type = 'button'; b.setAttribute('aria-label',name);
        b.addEventListener('click', e => {
          e.stopPropagation();
          if (b.hidden || b.disabled || node.inert || !current()) return;
          fn();
        });
        doors.append(b);
        return b;
      }
      const pageName = ja ? '辞書' : 'Entry';
      const page = canOpen('w',wi,term) && action('act',pageName,() => openPage('w',wi,term,current));
      const insideName = ja ? '探る' : 'Explore';
      const inside = v.inside = action('act',insideName,() => {
        const stamp = skyWordPrint(S,W,v,wrap);
        if (stamp?.term === term && stamp.reading === reading) stepInsideWord(inside,wi,stamp,term);
      });
      record.caption = wordCaption(sense,wi,current,changed,term);
      if (word[3]) sense.append(el('span','grade','N'+word[3]));
      let example, turn, expanded = false;
      const sourceLive = () => record.code === W.studyCode && record.context === W.ctx &&
        record.list === W.ctx?.wordSent?.[wi] && record.skip === W.sentSkip?.[wi];
      // Leave the fixed word controls in place. A verified line gets one
      // reading action directly under its source, inside the scrolling note.
      let source = null, job = null;
      const setSource = slot => {
        job?.button?.remove();
        job = null;
        source = slot;
      };
      // An explicitly opened word can have no authored line. Ask once,
      // only with a joined sky and a visible, current spelling and reading.
      // Nothing is offered until a real article proves the exact word.
      let search = null, shelf = null;
      const vacant = () => W.ctx?.wordSent && W.ctx.wordSentAt && Array.isArray(W.ctx.articles) &&
        !Object.hasOwn(W.ctx.wordSent,wi) && !Object.hasOwn(W.ctx.wordSentAt,wi) &&
        W.sentSkip?.[wi] == null && !W.star?.hid?.has(wi);
      function tryShelf() {
        if (search || example || !reading || !opt.source || !vacant()) return;
        const ticket = search = {};
        const live = () => search === ticket && sourceLive() && vacant() && !node.inert &&
          note.clientHeight > 0 && !document.hidden && current();
        if (!live()) { search = null; return; }
        const done = route => {
          if (search !== ticket) return;
          if (!live()) { search = null; return; }
          const line = route?.preview;
          if (!line || typeof route.open !== 'function' || typeof line.published !== 'function' ||
              typeof line.valid !== 'function' ||
              typeof line.sentence !== 'string' || line.surface !== term ||
              !Number.isSafeInteger(line.from) || line.from < 0 || !line.sentence.startsWith(term,line.from) ||
              !line.title || !line.valid()) return;
          shelf = route;
          example = el('div','cx');
          example.hidden = true;
          example.lang = 'ja';
          example.setAttribute('aria-live','polite');
          note.append(example);
          arrange(); changed();
        };
        const request = {shelf:true,context:W.ctx,wi,form:term,reading,code:W.studyCode};
        try { Promise.resolve(opt.source(request,live)).then(done).catch(()=>done(null)); }
        catch { done(null); }
      }
      function retireShelf() {
        const focus = node.getRootNode().activeElement;
        const owned = focus === toggle || focus === job?.button;
        setSource(null);
        example.remove(); example = null; shelf = null; expanded = false;
        arrange(true); changed();
        if (owned && current()) inside.focus({preventScroll:true});
      }
      function showShelf() {
        const route = shelf, line = route.preview;
        if (!line.valid()) { retireShelf(); return false; }
        const {title,sentence,from,surface,level} = line;
        const head = document.createTextNode(sentence.slice(0,from)), ink = el('b','',surface);
        const tail = document.createTextNode(sentence.slice(from+surface.length));
        const credit = title + (/^N[1-5]\+?$/u.test(level) ? '　'+level : '');
        const src = el('span','src',credit);
        example.append(head,ink,tail,src);
        setSource({src,route,request:{title},matches:()=>shelf === route && vacant() && line.published() &&
          example.contains(src) && example.contains(ink) && src.textContent.startsWith(credit) &&
          ink.textContent === surface && head.textContent + ink.textContent + tail.textContent === sentence});
        return true;
      }
      record.readSource = () => {
        if (shelf && (!vacant() || !shelf.preview.published())) { retireShelf(); return; }
        tryShelf();
        if (job?.button && !source.matches()) {
          if (shelf) { retireShelf(); return; }
          const hadFocus = node.getRootNode().activeElement === job.button;
          setSource(null); changed();
          if (hadFocus && current()) toggle.focus({preventScroll:true});
        }
        if (job || !source || !expanded || !opt.source || node.inert || !current()) return;
        const slot = source;
        const visible = () => source === slot && sourceLive() && expanded && example && !example.hidden &&
          !node.inert && note.clientHeight > 0 && !document.hidden && current() && slot.matches() &&
          (!example.getClientRects || example.getClientRects().length > 0);
        if (!visible()) return;
        const ticket = job = {};
        const live = () => job === ticket && !!visible();
        const finish = route => {
          if (job !== ticket) return;
          if (!live() || route === false) { job = null; return; }
          if (typeof route?.open !== 'function') return;
          const title = slot.request.title;
          const b = ticket.button = el('button','read-source',ja?'ここから読む':'Read from here');
          b.type = 'button';
          b.setAttribute('aria-label',ja ? '「'+title+'」のこの箇所から読む' : 'Read from here in '+title);
          const attached = () => live() && b.isConnected !== false && !b.hidden && !b.disabled &&
            slot.src.contains(b) && (!b.getClientRects || b.getClientRects().length > 0);
          b.addEventListener('click',e => {
            e.stopPropagation();
            if (!attached()) return;
            const scroll = note.scrollTop;
            const retire = () => {
              if (shelf) { retireShelf(); return; }
              setSource(slot); changed();
              toggle.focus({preventScroll:true});
            };
            const resume = (valid = () => true) => {
              if (!attached()) return false;
              note.scrollTop = scroll;
              if (!valid()) { retire(); return true; }
              b.focus({preventScroll:true});
              return node.getRootNode().activeElement === b;
            };
            if (route.open(b,resume,attached) === false && live()) retire();
          });
          slot.src.append(b);
          changed();
        };
        try {
          const answer = slot.route || opt.source({...slot.request,form:term,reading},live);
          if (typeof answer?.then === 'function') answer.then(finish,()=>finish(null));
          else finish(answer);
        } catch { finish(null); }
      };
      const toggle = action('example',ja?'例文':'Example',() => {
        if (!sourceLive() || !example) return;
        if (shelf && !expanded && !showShelf()) return;
        expanded = !expanded;
        if (!expanded && shelf) { setSource(null); example.textContent = ''; }
        else if (!expanded) setSource(source);
        arrange(true); changed();
      });
      const next = action('another',L.ctxMore,() => {
        if (!sourceLive() || !expanded || !turn) return;
        turn(); note.scrollTop = example.offsetTop; changed();
      });
      next.textContent = '›';
      function arrange(resetScroll = false) {
        const width = Math.min(v.lay.capW,368);
        const many = !!(expanded && turn);
        const count = 1 + Number(!!page) + Number(!!example) + Number(many);
        // Make room for complete words even when the example adds
        // a fourth control. Keep every seat at least 44 CSS pixels.
        const paired = width < (ja ? 44 : 56) * count;
        const seat = width / (paired ? 2 : count + (!ja && example && !expanded ? .32 : 0));
        doors.toggleAttribute('data-paired',paired);
        doors.toggleAttribute('data-tight',width < 53 * count);
        if (page) page.textContent = pageName;
        inside.textContent = insideName;
        toggle.hidden = !example;
        toggle.setAttribute('aria-expanded',String(expanded));
        const hint = shelf ? (ja?'本文':'In text') : (ja?'例文':'Example');
        const close = shelf ? (ja?'本文を閉じる':'Close passage') : (ja?'例文を閉じる':'Close example');
        toggle.setAttribute('aria-label',expanded ? close :
          shelf ? (ja?'「'+term+'」を本文で読む':'See '+term+' in a passage') : hint);
        toggle.textContent = expanded ? (seat < 60 ? '×' : (ja?'閉じる':'Close')) : hint;
        next.hidden = !many;
        if (example) example.hidden = !expanded;
        if (resetScroll) note.scrollTop = expanded ? example.offsetTop : 0;
      }
      record.sources = () => {
        const active = node.getRootNode()?.activeElement;
        record.code = W.studyCode; record.context = W.ctx;
        record.list = W.ctx?.wordSent?.[wi]; record.skip = W.sentSkip?.[wi];
        const hadSource = !!job?.button && active === job.button;
        setSource(null);
        if (shelf) expanded = false;
        search = null; shelf = null;
        example?.remove(); turn = null;
        example = sentenceBlock(note,wi,null,(fn) => { turn = fn; },setSource);
        if (example) example.setAttribute('aria-live','polite');
        else expanded = false;
        arrange(true); v.cap = null;
        if (hadSource || active === next && next.hidden || active === toggle && toggle.hidden)
          (example ? toggle : inside).focus({preventScroll:true});
      };
      record.arrange = arrange;
      record.sourceLive = sourceLive;
      record.sources();
      say.textContent = label + (!opt.caption && glossOf(wi) ? '、' + glossOf(wi) : '');
      return record;
    }
    W.onWordView = (wi) => {
      const st = W.star, v = st.wv;
      if (!v || wi !== v.wi || wvNodes.has(v)) return;
      const node = el('div', 'cap wvcap');
      node.style.opacity = '0'; node.style.visibility = 'hidden';
      ui.insertBefore(node, reach);
      hideWordCard(); hinted = true; starSeen = true;
      if (hand) { wvNodes.set(v,wordNote(node,v,wi)); return; }
      const w = W.D.words[wi], line = whyLine(wi), cut = line.indexOf('　·　');
      const caption = wordCaption(node, wi, () => W.lens === 'star' && st.wv === v && v.capA > .5,
        () => { v.cap = null; });
      const mk = el('div', 'mk'); if (w[3]) mk.append(el('span', 'tag', 'N' + w[3])); if (cut >= 0) mk.append(document.createTextNode(line.slice(cut + 3))); if (mk.firstChild) node.append(mk);   // (truth round: a word with no level carries no tag at all, where a boxed "no level" stood; a word with neither a level nor a line of how it is made has no such line)
      const example = sentenceBlock(node, wi);
      const actRow = el('div'); actRow.style.cssText = 'display:inline-flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;';
      if (canOpen('w', wi)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('w', wi); }); actRow.append(b); }
      const lwBtn = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →');
      lwBtn.type = 'button';
      lwBtn.addEventListener('click', e => {
        e.stopPropagation();
        stepInsideWord(lwBtn, wi);
      });
      actRow.append(lwBtn);
      node.append(actRow);
      wvNodes.set(v, { node, example, actRow, wi, caption, code: W.studyCode });
      say.textContent = wordLabel(wi, !opt.caption) + (cut >= 0 ? '　·　' + line.slice(cut + 3) : '');
    };
    function placeWordView() { const st = W.star;
      for (const [v, record] of wvNodes) {
        const { node } = record, cur = v === st.wv;
        if (!cur && v !== st.wvOut) { node.remove(); wvNodes.delete(v); continue; }
        if (cur && record.note) {
          if (!record.sourceLive()) record.sources();
        } else if (cur && record.code !== W.studyCode) {
          record.example?.remove();
          record.example = sentenceBlock(node, record.wi, record.actRow);
          record.code = W.studyCode;
          v.cap = null;
        }
        const lay = v.lay, a = (1 - smooth(0, 0.5, st.fzS)) * (W.lens === 'star' ? clamp(st.kk, 0, 1) : 0) * (st.wv?.bridge && st.wv.a<1 ? smooth(.68,1,v.a) : cur ? smooth(0.45, 0.98, v.a) : Math.min(v.capA || 0, v.a)); if (cur) v.capA = a;   // (it goes with the word: away in the farthest view, and in another order of the sky)
        if (cur && a > .5) record.caption?.();
        const sc = lay.capS || 1, x = lay.capX ?? lay.cx;
        const height = lay.capMaxH ?? Math.max(0,S.H - (S.foot || 0) - lay.capY - 8);
        if (v.capW !== lay.capW || v.capX !== x || v.capY !== lay.capY || v.capH !== height || v.capS !== sc) {
          v.capW = lay.capW; v.capX = x; v.capY = lay.capY; v.capH = height; v.capS = sc;
          node.style.width = (lay.capW / sc).toFixed(1) + 'px';
          node.style.transform = 'translate(' + (x - lay.capW / 2).toFixed(1) + 'px,' + lay.capY.toFixed(1) + 'px)' +
            (sc < 1 ? ' scale(' + sc.toFixed(3) + ')' : '');
          if (record.note) { node.style.maxHeight = Math.floor(height / sc) + 'px'; record.arrange(); }
          v.cap = null;
        }
        if (!v.cap || S.frame % 20 === 7) {
          let w = 0;
          if (record.note) {
            // Include both edges of the controls, not just the widest text run.
            w = Math.ceil(node.offsetWidth * sc);
            const note = record.note;
            if (note.scrollHeight > note.clientHeight) note.tabIndex = 0;
            else note.removeAttribute('tabindex');
          } else {
            const rg = document.createRange();
            for (const c of node.children) {
              rg.selectNodeContents(c);
              for (const q of rg.getClientRects()) w = Math.max(w, q.width);
            }
            w = Math.ceil(w);
          }
          const h = Math.ceil(node.offsetHeight * sc);
          if (!v.cap || v.cap.w !== w || v.cap.h !== h) v.cap = { w, h };
        }
        const covered = record.note && (web.cur || st.far || S.dead || S.paused || !W.ready || !W.fonts || api.wall?.mode?.());
        const live = cur && a > 0.5 && !covered;
        node.style.opacity = a.toFixed(3);
        node.style.visibility = a < 0.04 || covered ? 'hidden' : 'visible';
        node.style.pointerEvents = live ? '' : 'none';
        if (record.note && node.inert === live) node.inert = !live;
        if (live) record.readSource?.();
        if (!cur) for (const b of node.querySelectorAll('button')) b.disabled = true;
      }
    }
    /* seals on the right edge: the orders of the sky, the view from above, the way back to the front */
    const tools = el('div', 'tools'); ui.append(tools);
    const NM = L.sealName || {}; let nameT = 0;
    const nameShow = (ms) => { tools.classList.add('named'); clearTimeout(nameT); nameT = setTimeout(() => tools.classList.remove('named'), ms); };   // (a narrow view: the names stay this long, see the style)
    const nameRoom = () => { if (wrap.classList.contains('hand-seals')) { tools.dataset.room = '0'; return; } let w = 0; for (const n of tools.querySelectorAll('.nm')) if (n.parentNode && !n.parentNode.hidden) w = Math.max(w, n.offsetWidth); tools.dataset.room = w ? String(Math.round(w * 0.55) + 6) : '0'; };   // (how much room is kept for the names beside the seals: a little over half the longest, since writing already thins out toward the column, see S.toolsBox and S.mask; the full width took five written kanji from the family at the right; in the seventh engine's index the names sit under their own glyph, so no room is kept beside the column)
    const sealName = (b, name) => { if (!b || !name) return; let n = b.querySelector('.nm'); if (!n) { n = el('span', 'nm', ''); n.setAttribute('aria-hidden', 'true'); b.append(n); } if (n.textContent !== name) { n.textContent = name; nameRoom(); } };
    const seal = (glyph, tip, fn, name) => { const b = el('button', '', glyph); b.type = 'button'; b.dataset.tip = tip; b.setAttribute('aria-label', tip); b.addEventListener('click', (e) => { e.stopPropagation(); nameShow(4200); fn(); }); tools.append(b); sealName(b, name); return b; };
    const lensBtn = {}; if (W.setLens) { lensBtn.star = seal('星', L.lensStar, () => W.setLens('star'), NM.star); lensBtn.star.hidden = true; lensBtn.form = seal('形', L.lensForm, () => W.setLens('form'), NM.form); lensBtn.sound = seal('音', L.lensSound, () => W.setLens('sound'), NM.sound); lensBtn.mean = seal('部', L.lensMean, () => W.setLens('mean'), NM.mean); lensBtn.read = seal('読', L.lensRead, () => W.setLens('read'), NM.read); (lensBtn[W.lens] || lensBtn.form).setAttribute('aria-pressed', 'true'); lensBtn.sound.hidden = true; lensBtn.mean.hidden = true; lensBtn.read.hidden = true; tools.append(el('div', 'gap')); }
    // Keep the world, Wall, poster and change of scale directly within
    // reach. A single disclosure opens the other ways of arranging words
    // without changing the current lens, camera, or keyboard position.
    let viewKey = null;
    if (hand && lensBtn.star) {
      const ja = opt.lang === 'ja';
      const title = ja ? '空の見方' : 'Sky views';
      viewKey = el('button', 'sky-views', '景');
      viewKey.type = 'button';
      viewKey.setAttribute('aria-label', title);
      viewKey.setAttribute('aria-expanded', 'false');
      sealName(viewKey, ja ? '見方' : 'views');
      tools.insertBefore(viewKey, lensBtn.star);
      tools.dataset.views = 'closed';
      for (const [name, key] of Object.entries(lensBtn)) key.dataset.skyLens = name;
      const change = open => {
        viewKey.setAttribute('aria-expanded', String(open));
        tools.dataset.views = open ? 'open' : 'closed';
        // The edge changes its actual bounds. Re-measure the obstruction
        // before projecting labels or accepting their next hit.
        S.maskDirty = true;
        if (!open) tools.scrollTop = 0;
      };
      viewKey.addEventListener('click', e => {
        e.stopPropagation();
        const open = tools.dataset.views === 'closed';
        change(open);
        if (open) {
          // On a short screen the first choices may have been offscreen.
          tools.scrollTop = Math.max(0, viewKey.offsetTop - 3);
        }
      });
      W.dismissViews = e => {
        if (tools.dataset.views !== 'open' || e.key !== 'Escape' || e.shiftKey ||
            !tools.contains(e.composedPath?.()[0] || e.target)) return false;
        change(false);
        viewKey.focus({preventScroll:true});
        e.preventDefault();
        return true;
      };
    }
    W.lensCaption = (name) => ({ star: L.lensStar, form: L.lensForm, sound: L.lensSound, read: L.lensRead, mean: L.lensMean })[name] || '';
    W.hubLines = (name) => (name === 'mean' ? L.hubMean : null);   // the same caption in two short lines, for the hub of the chart
    const overBtn = W.setOver ? seal('俯', L.over, () => W.setOver(W.lens === 'star' && W.star && W.star.ok ? !W.star.far : !(W.tgt.ov > 0.5)), NM.over) : null;
    const posterBtn = seal('表', opt.lang === 'ja' ? '漢字一覧表 — 学年・漢検・部首・SRS' : 'Kanji Poster — grades, Kanken, radicals & SRS', () => {
      if (!S.dead && !S.paused) posterBtn.dispatchEvent(new CustomEvent('bunki:open-poster', { bubbles:true, composed:true }));
    }, opt.lang === 'ja' ? 'いちらん' : 'poster');
    posterBtn.dataset.skyAtlas = '';
    const frontBtn = W.resetView ? seal('正', L.front, () => W.resetView(), NM.front) : null; if (frontBtn) { frontBtn.classList.add('front'); frontBtn.hidden = true; }
    if (hand) {
      // These names describe the order of the words. 読 groups by text, 音 by reading.
      const ja = opt.lang === 'ja';
      sealName(lensBtn.read, ja ? 'よみもの' : 'texts');
      if (!ja) sealName(lensBtn.mean, 'radical');
      if (ja && frontBtn) {
        sealName(frontBtn, 'まっすぐ');
        frontBtn.setAttribute('aria-label', '正　まっすぐ。' + L.front);
      }
      // Add a newly available reset at the top of this bottom-aligned
      // index. Existing entries do not move when there is room for all.
      // DOM order stays identical to visual and keyboard order.
      if (frontBtn) tools.insertBefore(frontBtn, tools.firstChild);
      if (overBtn) overBtn.dataset.groupStart = 'navigation';
      if (lensBtn.read) lensBtn.read.setAttribute('aria-label', ja
        ? '読　よみもの。出会った文章ごと' : 'Texts · 読 · by source article');
    }
    if (hand && opt.lang !== 'ja') {
      web.drawBearing = drawBearing;
      for (const b of [viewKey, posterBtn, overBtn, frontBtn]) drawBearing(b);
    }
    W.onOver = (on) => { if (overBtn) { const inStar = W.lens === 'star' && W.star && W.star.ok; overBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); overBtn.dataset.tip = inStar ? (on ? L.starNear : L.starFar) : on ? L.down : L.over; overBtn.setAttribute('aria-label', overBtn.dataset.tip); sealName(overBtn, inStar ? (on ? NM.near : NM.far) : on ? NM.down : NM.over); } };
    let gramBtn = null; W.onContext = () => { if (!gramBtn && W.gram && W.gram.length) { gramBtn = seal('文', L.gram, () => W.lookUp(), NM.gram); if (hand) gramBtn.dataset.skyLens = 'grammar'; tools.insertBefore(gramBtn, overBtn); gramBtn.hidden = W.lens === 'star'; } };   // (the grammar stands in the sky of the other orders; among the stars its seal is put away)
    if (W.gram && W.gram.length) W.onContext();
    W.onLens = (name) => { for (const k of Object.keys(lensBtn)) lensBtn[k].setAttribute('aria-pressed', k === name ? 'true' : 'false'); if (gramBtn) gramBtn.hidden = name === 'star'; if (W.onOver && W.tgt) W.onOver(name === 'star' ? !!(W.star && W.star.far) : W.tgt.ov > 0.5); if (!web.cur) drawTrail(); reachSig = ''; };
    W.onStar = () => {
      if (!web.cur) drawTrail();
      reachSig = ''; setTip(null);
      if (W.star.sel >= 0) {
        starSeen = true;
        const k = W.D.kanji[W.star.sel], line = L.sayStar(k[0], kGl(W.star.sel), offers.count(W.star.sel));
        // The position already announces a page turn. Don't read out the
        // same character, meaning and family size on every step.
        if (!web.readingFoot?.continues() || say.textContent !== line) say.textContent = line;
        hinted = true;
      }
    };
    W.lensReady = (name) => { if (lensBtn[name]) lensBtn[name].hidden = false; nameRoom(); };
    nameShow(7000); nameRoom(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(nameRoom).catch(() => {});
    if (hand) {
      tools.setAttribute('role', 'group');
      tools.setAttribute('aria-label', opt.lang === 'ja' ? '空の表示と移動' : 'Sky views and navigation');
      const buttons = () => [...tools.querySelectorAll('button:not([hidden]):enabled')]
        .filter(key => key.getClientRects?.().length !== 0);
      for (const [name,b] of Object.entries(lensBtn)) {
        if (!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(W.lens === name));
      }
      // Preserve native tab stops. The arrow keys stay within the visible set,
      // including late arrivals such as the wall, colour and grammar controls.
      const move = e => {
        if (e.defaultPrevented || e.isComposing || e.keyCode === 229 ||
            e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
            !['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
        const list = buttons(), at = list.indexOf(e.target.closest('button'));
        if (at < 0) return;
        const last = list.length - 1;
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? last :
          Math.min(last, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)));
        e.preventDefault();
        list[next].focus({ preventScroll:true });
        reveal(list[next]);
      };
      function reveal(node) {
        if (!node || node.hidden || !tools.contains(node)) return;
        const box = node.getBoundingClientRect(), rail = tools.getBoundingClientRect();
        const delta = box.top < rail.top || box.height > rail.height ? box.top - rail.top :
          Math.max(0, box.bottom - rail.bottom);
        if (Math.abs(delta) > .25) tools.scrollTop += delta;
      }
      const focus = e => { if (e.target.matches?.(':focus-visible')) reveal(e.target); };
      let range = 0, travel = 0;
      const scroll = () => {
        if (!range) return;
        const progress = Math.max(0, Math.min(1, tools.scrollTop / range));
        tools.style.setProperty('--rail-y', Math.round(progress * travel) + 'px');
      };
      const fit = () => {
        if (!tools.isConnected || S.dead) return;
        const view = tools.clientHeight, all = tools.scrollHeight;
        range = Math.max(0, all - view);
        const length = Math.min(view, Math.max(12, Math.floor(view * view / Math.max(1, all))));
        travel = view - length;
        tools.toggleAttribute('data-overflow', range > 1);
        tools.style.setProperty('--rail-h', length + 'px');
        const current = tools.getRootNode().activeElement;
        if (current?.matches?.(':focus-visible')) reveal(current);
        scroll();
        S.maskDirty = true;
      };
      const sizes = window.ResizeObserver ? new ResizeObserver(fit) : null;
      const watch = () => {
        if (sizes) {
          sizes.observe(tools);
          for (const b of buttons()) sizes.observe(b);
        }
        fit();
      };
      const changes = window.MutationObserver ? new MutationObserver(watch) : null;
      changes?.observe(tools, { childList:true, subtree:true, attributes:true, attributeFilter:['hidden'] });
      tools.addEventListener('keydown', move);
      tools.addEventListener('focusin', focus);
      tools.addEventListener('scroll', scroll, { passive:true });
      watch();
      const before = S.unbind;
      S.unbind = () => {
        sizes?.disconnect(); changes?.disconnect();
        tools.removeEventListener('keydown', move);
        tools.removeEventListener('focusin', focus);
        tools.removeEventListener('scroll', scroll);
        before?.();
      };
    }

    /* ---------------------------------------------------------------- data helpers */
    let partKanji = null;
    web.onData = () => { const D = W.D; partKanji = Array.from({ length: D.parts.length }, () => []); D.kanji.forEach((k, ki) => { for (const p of k[5]) partKanji[p].push(ki); if (k[6] >= 0 && !k[5].includes(k[6])) partKanji[k[6]].push(ki); }); for (const a of partKanji) a.sort((x, y) => D.kanji[y][9] - D.kanji[x][9]); };
    if (W.D) web.onData();
    const scaleU = () => clamp(Math.min(S.W / 1728, S.H / 1084), 0.5, 1.14);
    const centreXY = () => (S.W < 720 ? [S.W / 2, Math.max(150, S.H * 0.2)] : [S.W / 2, S.H * 0.44]);
    const kun = (s) => String(s).replace('.', '·');

    /* ---------------------------------------------------------------- building a constellation */
    const HUBS = { 1: [[-335, 0]], 2: [[-345, 0], [345, 0]], 3: [[-405, 36], [0, -236], [405, 36]], 4: [[-435, 54], [-152, -238], [152, -238], [435, 54]] };
    const DIRS = { 1: [Math.PI], 2: [Math.PI, 0], 3: [Math.PI, -Math.PI / 2, 0], 4: [Math.PI - 0.12, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42, 0.12] };
    const TOP = [[0, -306], [-178, -258], [178, -258], [-318, -160], [318, -160]];   // on an arc: the lines run out like rays and never cross, each note has its own room, and nothing reaches into a character's family
    const BOT = [[0, 344], [-182, 290], [182, 290], [-322, 212], [322, 212]];   // the same arc below, clear of the sentence under the word
    /* places for a character's family, nearest first; they keep clear of the note under the character */
    /* (the outer places stand on rays that pass between the inner ones, so no line to an outer word runs through an inner word) */
    const SIDE = [[182, -14, 25], [152, -98, 25], [178, 76, 25], [304, -99, 20], [316, 53, 20], [222, -230, 20], [256, 193, 20], [112, -208, 20], [142, 226, 20]];
    const UPW = [[0, -142, 24], [-104, -118, 22], [104, -118, 22], [-214, -92, 20], [214, -92, 20]];
    function fanSlots(hx, hy, dir, up) { return up ? UPW.map(([x, y, sz]) => [hx + x, hy + y, sz]) : SIDE.map(([x, y, sz]) => [hx + (Math.cos(dir) < 0 ? -x : x), hy + y, sz]); }
    /* an opened family is a thing in space: each piece has its own depth, and the hand can turn the whole of it */
    const DZ = { centre: 0, hub: -70, fam: 70, sem: 120, homo: 130, kin: 140, own: 95 };
    const rot = { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, toYaw: 0, toPitch: 0 };
    web.turn = (dx, dy) => {
      if (familyView) return familyView.move(-dy);
      const ly = fam.on ? 0.17 : 0.52, lp = fam.on ? 0.09 : 0.32;
      rot.toYaw = clamp(rot.toYaw + dx * (fam.on ? 0.0016 : 0.0046), -ly, ly);
      rot.toPitch = clamp(rot.toPitch - dy * (fam.on ? 0.0012 : 0.0036), -lp, lp);
    };
    web.turnEnd = () => {};
    const mk = (o) => Object.assign({ x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, s: { x: 0, v: 0 }, a: { x: 0, v: 0 }, delay: 0, depth: 600, marks: null, w: 0, h: 0, born: false, zz: 0 }, o);
    function build(kind, id) {
      const D = W.D, items = [], lines = [], caps = [], used = new Set();
      const add = (o) => { const it = mk(o); it.dz = o.dz != null ? o.dz : (DZ[it.role] || 0) + (it.role === 'fam' && it.size <= 21 ? 85 : 0); items.push(it); if (it.kind === 'w') used.add(it.id); return it; };
      const wordMarks = (wi, ch) => { const out = []; Array.from(D.words[wi][0]).forEach((c, n) => { if (c === ch) out.push(n); }); return out; };
      if (kind === 'w') {
        const w = D.words[id], chars = Array.from(w[0]), hubsCh = []; for (const c of chars) if (HAN.test(c) && !hubsCh.includes(c)) hubsCh.push(c);
        const n = clamp(hubsCh.length, 1, 4), cs = chars.length <= 3 ? 70 : chars.length === 4 ? 58 : 46;
        const centre = add({ key: 'w' + id, kind: 'w', id, text: w[0], font: 'w', role: 'centre', tx: 0, ty: 0, size: cs, depth: 520 });
        caps.push({ of: centre, dy: -cs * 0.60 - 26, cls: 'cap', wait: 0.34, build: (n2) => n2.append(el('div', 'rd', rdS(id))) });
        caps.push({ of: centre, dy: cs * 0.60 + 8, cls: 'cap', wait: 0.46, build(n2) {
          this.caption = wordCaption(n2, id, () => web.cur?.kind === 'w' && web.cur.id === id,
            () => { this.glossReady = true; });
          const row = el('div'); row.style.cssText = 'display:inline-flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;'; if (canOpen('w', id)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('w', id); }); row.append(b); } const lw = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →'); lw.type = 'button'; lw.addEventListener('click', (e) => { e.stopPropagation(); stepInsideWord(lw, id); }); row.append(lw); n2.append(row); sentenceBlock(n2, id); } });
        /* linked by meaning: the stored relation and its note */
        const sem = (W.sem.get(id) || []).filter(e => offers.word(e.w)).sort((a, b) => REL_ORDER[a.rel] - REL_ORDER[b.rel]).slice(0, !hand && S.W < 720 ? 2 : 5), semSlots = n >= 3 ? BOT : TOP;
        sem.forEach((e, q) => { const it = add({ key: 'w' + e.w, kind: 'w', id: e.w, text: D.words[e.w][0], font: 'w', role: 'sem', q, tx: semSlots[q][0], ty: semSlots[q][1], size: 24, depth: 640, delay: 0.62 + q * 0.05, from: centre });
          lines.push({ a: centre, b: it, kind: 'sem', delay: 0.60 + q * 0.05 });
          caps.push({ of: it, dy: semSlots === TOP ? -27 : 27, up: semSlots === TOP, cls: 'cap note', wait: 0.9 + q * 0.05, build: (n2) => { n2.append(el('span', 'tag', L.rel[e.rel])); if (e.note) n2.append(el('span', 'nt', e.note)); } }); });   // above the word when the word stands above: its line arrives from below and never crosses the note
        /* its characters, each with its own family */
        const hubItems = [];
        hubsCh.slice(0, 4).forEach((ch, h) => { const ki = W.byKanji.get(ch), [hx, hy] = HUBS[n][h], dir = DIRS[n][h], up = Math.abs(Math.sin(dir)) > 0.6, hs = [98, 98, 84, 76][n - 1];
          const hub = add({ key: (ki != null ? 'k' + ki : 'x' + ch), kind: ki != null ? 'k' : 'x', id: ki != null ? ki : ch, text: ch, font: 'k', role: 'hub', tx: hx, ty: hy, size: hs, depth: 470, delay: 0.24 + h * 0.07, glyph: { of: centre, at: chars.indexOf(ch) - (chars.length - 1) / 2 } }); hubItems.push(hub);
          lines.push({ a: centre, b: hub, kind: 'cord', delay: 0.24 + h * 0.07 });
          if (ki == null) { caps.push({ of: hub, dy: hs * 0.58 + 4, cls: 'cap hub', wait: 0.62 + h * 0.07, build: (n2) => n2.append(el('div', 'yo', L.out)) }); return; }
          caps.push(up ? { of: hub, dx: hs * 0.60 + 6, dy: -hs * 0.46, left: true, cls: 'cap hub side', wait: 0.62 + h * 0.07, build: (n2) => hubCaption(n2, ki) } : { of: hub, dy: hs * 0.58 + 2, cls: 'cap hub', wait: 0.62 + h * 0.07, build: (n2) => hubCaption(n2, ki) });
          const fam = offers.words(ki).filter((wi) => wi !== id && !used.has(wi)), slots = fanSlots(hx, hy, dir, up), shown = fam.slice(0, S.W < 720 ? 4 : slots.length);
          shown.forEach((wi, q) => { const it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'fam', q, tx: slots[q][0], ty: slots[q][1], size: slots[q][2], depth: 610, marks: wordMarks(wi, ch), delay: 0.52 + h * 0.06 + q * 0.04, from: hub });
            lines.push({ a: hub, b: it, kind: 'fam', delay: 0.50 + h * 0.06 + q * 0.04 }); });
          if (fam.length > shown.length) { const r = 392, pin = add({ key: 'a' + h, kind: 'a', id: h, text: '', font: 'w', role: 'fam', tx: hx + (up ? 300 : Math.cos(dir) * r), ty: hy + (up ? -150 : Math.sin(dir) * r - 8), size: 12, depth: 610, delay: 0.9 }); caps.push({ of: pin, dy: -8, cls: 'cap more', build: (n2) => { const b = el('button', '', L.more(fam.length - shown.length)); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); open('k', ki); }); n2.append(b); } }); } });
        /* two characters of one word that share a meaning part: say so */
        for (let a = 0; a < hubItems.length; a += 1) for (let b = a + 1; b < hubItems.length; b += 1) { const A = hubItems[a], B = hubItems[b]; if (A.kind !== 'k' || B.kind !== 'k') continue; const ro = W.radicalOrder(), gi = ro.groupOfK[A.id]; if (gi !== ro.groupOfK[B.id] || ro.groups[gi].none) continue; const ca = W.radForm(A.id), cb = W.radForm(B.id);   // (the same radical group, each in the form the character carries)
          lines.push({ a: A, b: B, kind: 'bond', delay: 0.5, bow: -150 }); centre.bondTop = cs * 0.60 + 112; const g = opt.lang === 'ja' ? ro.groups[gi].nameJa : ro.groups[gi].gloss; caps.push({ of: centre, dy: -cs * 0.60 - 96, cls: 'cap bond', build: (n2) => n2.append(document.createTextNode(L.both(ca === cb ? ca : ca + ' ・ ' + cb) + (g ? '　·　' + g : ''))) }); }
        /* the same sound, another word */
        if (n <= 2 && (hand || S.W >= 720)) { const homo = (W.sameSound(id) ? W.byReading.get(W.rd[id]) || [] : []).filter((wi) => wi !== id && !used.has(wi) && offers.word(wi) && W.sameSound(wi)).slice(0, 3);   /* (truth repair: only by the reading the sky shows, W.sameSound) */
          homo.forEach((wi, q) => { const it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'homo', tx: BOT[q][0], ty: BOT[q][1] + 26 + (W.ctx && W.ctx.wordSent && W.ctx.wordSent[id] ? 78 : 0), size: 21, depth: 660, delay: 0.78 + q * 0.05, from: centre });
            lines.push({ a: centre, b: it, kind: 'homo', delay: 0.76 + q * 0.05 });
            caps.push({ of: it, dy: 25, cls: 'cap note', build: (n2) => { n2.append(el('span', 'tag', L.homo)); if ((!hand || !opt.caption) && glossOf(wi)) n2.append(el('span', 'nt', glossOf(wi))); } }); }); }
      } else if (kind === 'k') {
        const k = D.kanji[id], ro = W.radicalOrder(), group = ro.groups[ro.groupOfK[id]], grp = offers.group(group);
        const rpI = W.radPart[id], thin = S.W < 720, ja = opt.lang === 'ja', lone = group.chars.length < 2;
        /* one radical, one name, one door. The stored part that is this character's radical stands for it: 月 beside a flesh character is the flesh radical,
         * 肉 beside a moon character is the moon. A second stored part that is the same radical is left out. The radical is drawn in the form the character carries. */
        const isRadP = (p) => !grp.none && (p === rpI || (grp.key === '肉' && D.parts[p][0] === '月') || (grp.key === '月' && D.parts[p][0] === '肉')), radP = k[5].find(isRadP), parts = k[5].filter((p) => p === radP || !isRadP(p)).slice(0, 4), n = parts.length;
        const form = W.radForm(id), rName = ja ? grp.nameJa + (grp.hintJa ? '（' + grp.hintJa + '）' : '') : grp.gloss;
        const ownDoor = radP == null && !grp.none && (lone || grp.chars.length > 0);   // its radical is not among the parts shown beside it (or it is a radical itself): the door to the whole family stands under the character
        const ownRows = !ownDoor ? 0 : lone && grp.words.length ? 2 : 1;
        const centre = add({ key: 'k' + id, kind: 'k', id, text: k[0], font: 'k', role: 'centre', tx: 0, ty: -4, size: 132, depth: 520, capH: 58 + (canOpen('k', id) ? 46 : 0) + ownRows * 26 });
        caps.push({ of: centre, dy: 132 * 0.56 + 2, cls: 'cap', build: (n2) => { n2.append(el('div', 'gl', [kGl(id), k[4] ? L.strokes(k[4]) : ''].filter(Boolean).join('  ·  ')));   /* (truth repair: no leading dot where the kanji prints no meaning, 阿) */ n2.append(el('div', 'rd small', kRd(id, [k[2].slice(0, 3).join('・'), k[3].slice(0, 2).map(kun).join('・')].filter(Boolean).join('　'))));   /* (truth round: as the kanji's line says it) */ if (ownDoor && lone) { n2.append(el('div', 'door', L.radLone(form, thin ? '' : rName))); if (grp.words.length) n2.append(doorRow(L.place, () => { W.goRadical(grp.i); close(); })); }   // (a radical with one character has no family to show: its place in the sky instead)
          else if (ownDoor) n2.append(doorRow(thin ? L.rad + ' ' + form + '　·　' + L.doorShort(grp.chars.length) : form === k[0] ? L.isRad(grp.chars.length) : L.radOf(form, rName, grp.chars.length), () => open('r', grp.i))); const row = el('div'); row.style.cssText = 'display:inline-flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;'; if (canOpen('k', id)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('k', id); }); row.append(b); } const lw = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →'); lw.type = 'button'; lw.addEventListener('click', (e) => { e.stopPropagation(); lw.dispatchEvent(new CustomEvent('bunki:sky-dive', { bubbles:true, composed:true, detail:{ kind:'kanji', char:k[0] } })); }); row.append(lw); n2.append(row); } });
        // One continuous reading in the seventh sky. Only the comparison
        // engine divides the words into fixed arcs of eight or ten.
        const famAll = offers.words(id), pageSize = hand ? Math.max(1,famAll.length) : thin ? 8 : 10;
        const pages = Math.max(1, Math.ceil(famAll.length / pageSize)), page = web.page % pages;
        const mine = famAll.slice(page * pageSize, (page + 1) * pageSize), slots = TOP.concat(BOT);
        mine.forEach((wi, q) => { const it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'own', q, tx: hand ? 0 : slots[q][0] * 1.06, ty: hand ? 0 : slots[q][1] + (q < 5 ? -16 : 40), size: 25, depth: 610, marks: wordMarks(wi, k[0]), delay: 0.40 + q * 0.04, from: centre });
          lines.push({ a: centre, b: it, kind: 'fam', delay: 0.38 + q * 0.04 }); });
        if (pages > 1) caps.push({ of: centre, dx: 0, dy: mine.length > 5 ? 428 : 132 * 0.56 + 62 + (canOpen('k', id) ? 46 : 0) + ownRows * 26, cls: 'cap more', wait: 0.9, build: (n2) => { const b = el('button', '', L.words(famAll.length) + '  ·  ' + (page + 1) + ' / ' + pages + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); web.page += 1; open('k', id, true); }); n2.append(b); } });
        parts.forEach((p, h) => { const part = D.parts[p], isRad = p === radP, asK = isRad ? -1 : part[3], [hx, hy] = (n === 1 ? [[-470, 0]] : n === 2 ? [[-470, 0], [470, 0]] : n === 3 ? [[-480, -150], [480, -30], [-480, 180]] : [[-480, -150], [480, -150], [-480, 180], [480, 180]])[h], out = hx < 0 ? -1 : 1;
          /* beside its radical stand characters of that radical's group (the ones written with the same form first); beside any other part, characters that carry the part. Where more exist than are shown, the count says so and a door leads to all of them */
          const pool = isRad ? grp.chars.filter((x) => W.radPart[x] === rpI).concat(grp.chars.filter((x) => W.radPart[x] !== rpI)) : offers.members(partKanji[p] || []), spare = pool.filter((x) => x !== id && !items.some((it) => it.kind === 'k' && it.id === x)), sib = spare.slice(0, n >= 3 ? 3 : 4), all = pool.length, shown = sib.length + (pool.includes(id) ? 1 : 0);   // (the count of those shown includes the opened character where it is one of them)
          const hub = add({ key: asK >= 0 ? 'k' + asK : isRad ? 'r' + grp.i : 'p' + p, kind: asK >= 0 ? 'k' : isRad ? 'r' : 'p', id: asK >= 0 ? asK : isRad ? grp.i : p, text: isRad ? form : part[0], sayAs: isRad ? rName : ja ? part[1] || part[2] || '' : part[2] || part[1] || '', font: 'k', role: 'hub', tx: hx, ty: hy, size: 66, depth: 470, delay: 0.24 + h * 0.07, glyph: { of: centre, at: 0, k: 0.5 } });
          lines.push({ a: centre, b: hub, kind: 'cord', delay: 0.24 + h * 0.07 });
          caps.push({ of: hub, dy: 66 * 0.58 + 2, cls: 'cap hub', wait: 0.62 + h * 0.07, build: (n2) => { const row = el('div', 'pt'); if (p === k[6]) row.append(el('span', 'tag', L.sound + ' ' + k[7])); if (isRad) row.append(el('span', 'tag', L.rad)); row.append(el('i', '', hub.sayAs)); n2.append(row);
            if (isRad) { if (!lone && all) n2.append(doorRow(thin ? L.doorShort(all) : sib.length ? L.door(shown, all) : L.doorAll(all), () => open('r', grp.i))); } else if (spare.length > (thin ? 0 : sib.length)) n2.append(doorRow(thin ? L.doorShort(all) : L.doorPart(shown, all), () => open('p', p))); } });
          sib.forEach((x, q) => { const ang = [78, 46, 14, 110][q] * Math.PI / 180, it = add({ key: 'k' + x, kind: 'k', id: x, text: D.kanji[x][0], font: 'k', role: 'kin', tx: hx + out * Math.sin(ang) * 190, ty: hy - Math.cos(ang) * 168, size: 38, depth: 640, delay: 0.56 + h * 0.06 + q * 0.045, from: hub });
            lines.push({ a: hub, b: it, kind: 'fam', delay: 0.54 + h * 0.06 + q * 0.045 }); }); });
      } else if (kind === 'g') {
        const g = W.gramById.get(id), linkedWords = g.words.filter(offers.word).slice(0, 8), len = Array.from(g.p).length, cs = len <= 5 ? 62 : len <= 9 ? 46 : 34;
        const centre = add({ key: 'g' + id, kind: 'g', id, text: g.p, font: 'w', role: 'centre', tx: 0, ty: -150, size: cs, depth: 520, capH: 150 });
        caps.push({ of: centre, dy: -cs * 0.6 - 28, cls: 'cap', build: (n2) => { n2.append(el('span', 'tag', g.lvName)); n2.append(el('span', 'gl', opt.lang === 'ja' && g.mJa ? g.mJa : g.mEn)); } });
        caps.push({ of: centre, dy: cs * 0.6 + 6, cls: 'cap gram', build: (n2) => { if (g.form) n2.append(el('div', 'fm', g.form)); for (const ex of g.ex.slice(0, 2)) { const row = el('div', 'exj'), linked = linkedWords.map((wi) => D.words[wi][0]).filter((w2) => ex[0].includes(w2)).sort((a, b) => b.length - a.length); let rest = ex[0];   // the words the lines lead to are marked where they stand in the sentence
            while (rest) { let at = -1, hit = ''; for (const w2 of linked) { const k = rest.indexOf(w2); if (k >= 0 && (at < 0 || k < at)) { at = k; hit = w2; } } if (at < 0) { row.append(document.createTextNode(rest)); break; } if (at > 0) row.append(document.createTextNode(rest.slice(0, at))); row.append(el('b', '', hit)); rest = rest.slice(at + hit.length); }
            n2.append(row); if (ex[1]) n2.append(el('div', 'exe', ex[1])); } } });
        linkedWords.forEach((wi, q) => { const x = (q - (linkedWords.length - 1) / 2) * 150, it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'own', q, tx: x, ty: 250 + (q % 2) * 46, size: 23, depth: 610, delay: 0.14 + q * 0.04 }); lines.push({ a: centre, b: it, kind: 'fam', delay: 0.1 + q * 0.04, under: true }); });
      } else return family(kind, id, add, items, lines, caps);
      if (hand) return { kind, id, items, lines, caps };
      if (S.W < 720 && kind !== 'g') return narrow(kind, { kind, id, items, lines, caps });
      /* a line between a character and one of its words bends round any other word that stands in its way */
      { const boxes = items.filter((it) => it.kind !== 'a').map((it) => ({ it, x: it.tx, y: it.ty, hw: (it.kind === 'w' || it.kind === 'g' ? Array.from(it.text).length * it.size * 0.52 : it.size * 0.56) + 7, hh: it.size * 0.62 + 6 }));
        for (const l of lines) { if (l.kind !== 'fam') continue; const A = l.a, B = l.b, x0 = A.tx, y0 = A.ty, x1 = B.tx, y1 = B.ty, len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len, plain = (x1 - x0) * (y1 - y0) > 0 ? 9 : -9;
          const hits = (bend) => { const cx = (x0 + x1) / 2 + nx * bend, cy = (y0 + y1) / 2 + ny * bend; for (let q = 1; q < 14; q += 1) { const t = q / 14, mt = 1 - t, X = mt * mt * x0 + 2 * mt * t * cx + t * t * x1, Y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1; for (const b of boxes) { if (b.it === A || b.it === B) continue; if (Math.abs(X - b.x) < b.hw && Math.abs(Y - b.y) < b.hh) return true; } } return false; };
          l.bend = plain; for (const bend of [plain, -plain, 24, -24]) if (!hits(bend)) { l.bend = bend; break; } } }   // a gentle bend only: a line never loops
      if (kind === 'w' && items.filter((it) => it.role === 'hub').length === 1 && !items.some((it) => it.role === 'sem' || it.role === 'homo')) for (const it of items) it.tx += 160;
      return { kind, id, items, lines, caps };
    }
    /** A narrow screen (a phone held upright): the word at the top, its characters in a row beneath, each family
     * hanging in a column under its character. Same pieces, same rules, laid out to be read with one thumb. */
    function narrow(kind, c) {
      const U = scaleU(), P = (v) => v / U, centre = c.items.find((it) => it.role === 'centre'), hubs = c.items.filter((it) => it.role === 'hub'), n = hubs.length, drop = new Set();
      const capOf = (it) => c.caps.filter((cp) => cp.of === it);
      if (kind === 'w') {
        const cs = centre.size >= 70 ? 52 : centre.size >= 58 ? 44 : 36, HX = { 1: [0], 2: [-92, 92], 3: [-118, 0, 118], 4: [-138, -46, 46, 138] }[n] || [0], hs = [60, 60, 50, 42][Math.max(0, n - 1)], fs = [19, 19, 18, 18][Math.max(0, n - 1)], ch = n <= 2 ? 70 : 54, top = 172, col0 = top + hs * 0.58 + ch + 18;
        centre.size = P(cs); centre.tx = 0; centre.ty = 0; centre.capH = P(92);
        const cc = capOf(centre); if (cc[0]) cc[0].dy = -P(cs * 0.6 + 22); if (cc[1]) cc[1].dy = P(cs * 0.6 + 6); if (cc[2]) { cc[2].dy = P(cs * 0.6 + 76); }
        hubs.forEach((hub, h) => { hub.tx = P(HX[h]); hub.ty = P(top); hub.size = P(hs); hub.capH = P(ch + 4); hub.dz = -40; for (const cp of capOf(hub)) { cp.dy = P(hs * 0.58 + 2); cp.dx = 0; cp.left = false; cp.cls = 'cap hub' + (n >= 3 ? ' tight' : ''); } });
        for (const it of c.items) {
          if (it.kind === 'a') { const hub = hubs[it.id]; if (!hub) { drop.add(it); continue; } it.tx = hub.tx; it.ty = P(col0 + 4 * 32 + 2); it.dz = 110; }
          else if (it.role === 'fam') { if (it.q > 3) { drop.add(it); continue; } it.tx = it.from.tx; it.ty = P(col0 + it.q * 32); it.size = P(fs); it.dz = 50 + it.q * 16; }
          else if (it.role === 'sem') { if (it.q > 1) { drop.add(it); continue; } it.tx = P(it.q ? 94 : -94); it.ty = P(col0 + 4 * 32 + 58); it.size = P(19); it.dz = 100; for (const cp of capOf(it)) { cp.dy = P(15); cp.cls = 'cap note wrap'; } }
          else if (it.role === 'homo') drop.add(it);
        }
        c.fit = () => { hubs.forEach((hub, h) => { const cp = capOf(hub)[0], hgt = cp && cp.node ? cp.node.offsetHeight : ch, start = top + hs * 0.58 + hgt + 34; hub.capH = P(hgt + 10);
          for (const it of c.items) { if (it.kind === 'a' && it.id === h) it.ty = P(start + 4 * 32 + 2); else if (it.role === 'fam' && it.from === hub) it.ty = P(start + it.q * 32); } });
          const low = Math.max(...c.items.filter((it) => it.role === 'fam' || it.kind === 'a').map((it) => it.ty), P(col0)); for (const it of c.items) if (it.role === 'sem') it.ty = low + P(56); };
        c.lines = c.lines.filter((l) => l.kind === 'cord');   // under each character its words hang in a plain column: the place says the tie, no line is needed
        for (const l of c.lines) l.under = true;
      } else if (kind === 'k') {
        const HX = { 1: [0], 2: [-80, 80], 3: [-110, 0, 110], 4: [-132, -44, 44, 132] }[n] || [0], top = 214, row0 = top + 40 * 0.58 + 52 + 40;
        centre.size = P(96); centre.tx = 0; centre.ty = 0; let cc = capOf(centre); const cnt = offers.words(c.id).length; if (!cc[1] && cnt) { c.caps.push({ of: centre, dy: 0, cls: 'cap count', wait: 0.9, build: (n2) => n2.append(document.createTextNode(L.words(cnt))) }); cc = capOf(centre); }
        if (cc[0]) cc[0].dy = P(96 * 0.56 + 2); if (cc[1]) cc[1].dy = P(row0 - 30);
        hubs.forEach((hub, h) => { hub.tx = P(HX[h]); hub.ty = P(top); hub.size = P(40); hub.dz = -30; for (const cp of capOf(hub)) { cp.dy = P(40 * 0.58 + 2); cp.cls = 'cap hub tight'; } });
        for (const it of c.items) { if (it.role === 'kin') drop.add(it); else if (it.role === 'own') { if (it.q > 7) { drop.add(it); continue; } it.tx = P(it.q % 2 ? 84 : -84); it.ty = P(row0 + Math.floor(it.q / 2) * 34); it.size = P(19); it.dz = 70; } }
        c.lines = c.lines.filter((l) => l.kind === 'cord'); c.lines.forEach((l, q) => { l.drop = true; if (q === 0) l.span = [hubs[0], hubs[hubs.length - 1]]; }); centre.capH = P(112);
        c.fit = () => { const h0 = cc[0] && cc[0].node ? cc[0].node.offsetHeight : 92, base0 = 96 * 0.56 + 2 + h0; const top2 = base0 + 62, hubH = Math.max(40, ...hubs.map((hub) => { const cp = capOf(hub)[0]; return cp && cp.node ? cp.node.offsetHeight : 40; })), head = top2 + 40 * 0.58 + hubH + 12, row2 = head + 62; if (cc[1]) cc[1].dy = P(head); centre.capH = P(h0 + 8);
          hubs.forEach((hub) => { hub.ty = P(top2); }); for (const it of c.items) if (it.role === 'own') it.ty = P(row2 + Math.floor(it.q / 2) * 34); };
      }
      c.items = c.items.filter((it) => !drop.has(it)); c.lines = c.lines.filter((l) => !drop.has(l.a) && !drop.has(l.b)); c.caps = c.caps.filter((cp) => !drop.has(cp.of) && cp.cls !== 'cap bond');
      return c;
    }
    /** A whole family as a place in the sky. Every character of a radical group (kind 'r'), or every character that
     * carries a part (kind 'p'), stands on a field that runs away from the eye: depth is level, as it is everywhere
     * else in this sky. The commonest characters (N5) stand nearest, at the foot of the view, largest and brightest;
     * each rarer level stands farther off, smaller and fainter, up toward the family's name. A character's level is
     * that of the easiest word that carries it. The five levels always stand, an empty one as a fine rule, so the
     * same distance means the same level in every family. The sky behind is not dimmed: the moon stays lit, the
     * words of the sky fall back to points of light (the family's own a little brighter), and for a radical the eye
     * goes to the family's own place, so its pool of light and its radical written in light stand behind it.
     * Near characters carry two of their own words beneath them; the wheel flies in along the field and each row
     * gets its words as it comes near; the hand turns the field, and the near rows pass the far ones.
     * Nothing is cut: the characters shrink until every one of them stands clear, from a phone to the widest window. */
    const fam = { on: false, z: { x: 0, v: 0 }, zTo: 0, zMax: 0, lk: [0], ly: [0], pivot: 0, xc: 0, s0: 40, eye: 0 };
    /* the field's line across the screen: how low a row stands when it is seen at scale k (1 = the nearest row at rest). Rows slide along it as the eye flies in. */
    const famY = (k) => { const lk = fam.lk, ly = fam.ly, n = lk.length, x = Math.log(Math.max(k, 1e-3)); if (n < 2) return ly[0] + x * fam.s0 * 2.2; if (x >= lk[0]) return ly[0] + (x - lk[0]) / (lk[0] - lk[1]) * (ly[0] - ly[1]) * 1.15; for (let q = 1; q < n; q += 1) if (x >= lk[q]) return ly[q] + (x - lk[q]) / (lk[q - 1] - lk[q]) * (ly[q - 1] - ly[q]); return ly[n - 1] + (x - lk[n - 1]) / (lk[n - 2] - lk[n - 1]) * (ly[n - 2] - ly[n - 1]); };
    function family(kind, id, add, items, lines, caps) {
      const D = W.D, ro = W.radicalOrder(), g = kind === 'r' ? offers.group(ro.groups[id]) : null, part = g ? null : D.parts[id], ja = opt.lang === 'ja', U = scaleU(), [cx, cy] = centreXY(), thin = S.W < 720;
      const members = g ? g.chars : offers.members(partKanji[id] || []).slice().sort(ro.common), bands = [];
      if (W.studyBand) bands.push({ l: W.studyBand, m: members });
      else for (const l of [5, 4, 3, 2, 1, 0]) { const m = members.filter((x) => ro.kLvl[x] === l); if (m.length || l > 0) bands.push({ l, m }); }
      const lvName = (l) => (l ? 'N' + l : L.noLevel), N = members.length;
      /* the family's name at the far end of the field: its forms, its name, what its numbers count, and its doors */
      const flesh = !g && part[0] === '月' ? ro.groups.find((x) => x.key === '肉') : null, rads = g ? [] : ro.groups.filter((x) => !x.none && (x.formIds.includes(id) || x === flesh));
      const head = (n2) => { const t = el('div', 'ttl'); t.append(el('b', g ? 'rad' : '', g ? g.label : part[0]));   /* (2026-11-24: a radical's sign stands in the figure's red, as the part it names does in every character below) */
        const nm = g ? (ja ? g.nameJa + (g.hintJa ? '（' + g.hintJa + '）' : '') : [g.nameJa, g.gloss].filter(Boolean).join('  ·  ')) : flesh ? (ja ? L.moonOrFlesh : [part[1], L.moonOrFlesh].filter(Boolean).join('  ·  ')) : ja ? part[1] || part[2] || '' : [part[1], part[2]].filter(Boolean).join('  ·  ');
        t.append(el('span', ja ? 'nm' : 'nm it', nm)); n2.append(t);
        const cnt = g ? [L.famChars(N)].concat(L.famCount(N, g.carry, g.words.length).split('　·　')) : [L.carriers(N)]; if (thin) { n2.append(el('div', 'cnt', cnt.slice(0, 2).join('　·　'))); if (cnt[2]) n2.append(el('div', 'cnt', cnt[2])); } else n2.append(el('div', 'cnt', cnt.join('　·　')));   // (what each number counts; on a narrow screen the second count has a line of its own)
        if (g && g.words.length) n2.append(doorRow(L.place, () => { W.goRadical(g.i); close(); }));
        for (const x of rads) {
          const count = offers.members(x.chars).length;
          if (count) n2.append(doorRow(L.asRad(x.ch + ' ' + (ja ? x.nameJa : x.gloss), count), () => open('r', x.i)));
        } };
      /* the room: from under the name to just above the sea of clouds (a phone: above the app's own corner buttons), between the two sides */
      const topY = thin ? 82 : 66, footY = thin ? (S.clear || []).reduce((y, q) => (q[1] > S.H * 0.6 && q[1] - 10 < y ? q[1] - 10 : y), S.H - S.foot - 18) : Math.min(S.H - S.foot - 22, S.H * 0.855) - 30, lab = thin ? 40 : 50, hw = Math.max(60, thin ? (S.W - 24 - lab) / 2 : Math.min(cx - 46 - lab, S.W - 72 - cx)), xc = thin ? cx + lab / 2 - 2 : cx;
      const centre = add({ key: 'f' + kind + id, kind: 'a', id, text: '', font: 'k', role: 'centre', tx: 0, ty: (topY - cy) / U, size: 12, depth: 620, dz: 0 }); caps.push({ of: centre, dy: 0, cls: 'cap fam', first: true, build: head });
      const pieces = new Map(members.map((x) => [x, add({ key: 'k' + x, kind: 'k', id: x, text: D.kanji[x][0], font: 'k', role: 'ring', tx: 0, ty: 0, size: 30, depth: 620, dz: 0, fx: 0, dz0: 0, delay: 0.1, ws: ((g ? offers.words(x).filter((wi) => ro.homeK[wi] === x) : []).concat(offers.words(x))).filter((wi, q, a) => a.indexOf(wi) === q).slice(0, 2) })]));   // (beneath a character: two of its words, those that begin with it first)
      if (hand) return { kind, id, items, lines, caps, fam:true, count:N,
        bands:bands.filter(b => b.m.length).map(b => ({ level:lvName(b.l), members:b.m.map(k => pieces.get(k)) })) };
      const marks = bands.map((bd, q) => add({ key: 'lv' + bd.l, kind: 'l', id: bd.l, text: lvName(bd.l), font: 'w', role: 'ring', tx: 0, ty: 0, size: 11, depth: 620, dz: 0, fx: 0, dz0: 0, delay: 0.1 + q * 0.03, empty: !bd.m.length }));
      /* the largest characters that let every row stand between the name and the foot of the view. Rows are equally many characters wide in the field's own measure, so a far row is
       * a narrow one; from row to row the scale falls by one ratio, to 15 px or two fifths at the farthest; a near row keeps room beneath it for its words */
      const lay = (headH) => { const y1 = topY + headH + (thin ? 16 : 26); let f = null;
        for (const s0 of [60, 54, 48, 44, 40, 36, 33, 30, 27, 24, 22, 20, 18]) { const cap = Math.max(3, Math.floor((2 * hw + 0.42 * s0) / (1.42 * s0))), rows = [];
          for (const bd of bands) { if (!bd.m.length) { rows.push({ l: bd.l, m: [], first: true }); continue; } const nr = Math.ceil(bd.m.length / cap), per = Math.ceil(bd.m.length / nr); for (let q = 0; q < nr; q += 1) rows.push({ l: bd.l, m: bd.m.slice(q * per, q * per + per), first: q === 0 }); }
          const R = rows.length, kf = Math.max(0.42, Math.min(0.8, 15 / s0)), r = R > 1 ? Math.max(0.8, Math.pow(kf, 1 / (R - 1))) : 1, ks = rows.map((_, q) => Math.pow(r, q)), wr = (q) => (rows[q].m.length && s0 * ks[q] >= 39 ? 0.76 * s0 * ks[q] : 0), gaps = []; let total = 0;
          for (let q = 0; q + 1 < R; q += 1) { const gp = 0.66 * s0 * (ks[q] + ks[q + 1]) + wr(q + 1) + (rows[q + 1].l !== rows[q].l ? 0.22 * s0 * ks[q] : 0); gaps.push(gp); total += gp; }
          const need = total + 0.62 * s0 + wr(0) + 0.62 * s0 * ks[R - 1]; f = { s0, cap, rows, ks, gaps, total, y0: footY - 0.62 * s0 - wr(0), slack: footY - y1 - need }; if (f.slack >= 0 || s0 === 18) break; }
        const st = f.total > 0 ? Math.min(1.45, 1 + Math.max(0, f.slack) / f.total) : 1, ys = [f.y0]; for (const gp of f.gaps) ys.push(ys[ys.length - 1] - gp * st);   // (room left over opens the rows a little; the rest stays sky, under the name)
        /* a small family: every character keeps a column of its own, so characters of different levels never stand in one line */
        const p0 = 1.42 * f.s0, small = N <= f.cap, spread = small ? Math.min(2 * hw / (N + 1), 2.6 * f.s0) : 0; let at = 0;
        f.rows.forEach((row, q) => { const c = row.m.length, off = !small && q % 2 && c < f.cap ? 0.5 * p0 : 0, dz0 = 1500 * (1 / f.ks[q] - 1); let x0 = 0;
          row.m.forEach((x, j) => { const it = pieces.get(x); it.fx = small ? (at - (N - 1) / 2) * spread : (j - (c - 1) / 2) * p0 + off; if (j === 0) x0 = it.fx; it.dz0 = dz0; it.size = f.s0 / U; it.row = q; it.delay = 0.10 + q * 0.035 + j * 0.0008; at += 1; });
          if (row.first) { const mk2 = marks[bands.findIndex((bd) => bd.l === row.l)], wide = Array.from(mk2.text).reduce((t, ch) => t + (ch.charCodeAt(0) > 0x2e7f ? 11.5 : 6), 0); mk2.dz0 = dz0; mk2.row = q; mk2.fx = c ? x0 - 0.5 * f.s0 : -0.5 * p0; mk2.mo = -(10 + wide / 2); mk2.up = xc + mk2.fx - 12 - wide < 6 ? f.s0 * 0.62 + 8 : 0; if (mk2.up) mk2.mo = wide / 2 - 0.3 * f.s0; } });   // a level's name: a fine mark at the left of its first row (where that would leave the screen: above the row's left end)
        fam.lk = f.ks.map((k) => Math.log(k)); fam.ly = ys; fam.s0 = f.s0; fam.xc = xc; fam.eye = S.py + S.F * Math.tan(W.famLift()); fam.zMax = 1500 * (1 / f.ks[f.ks.length - 1] - 1); fam.pivot = fam.zMax * 0.45; return { top: ys[ys.length - 1] - 0.62 * f.s0 * f.ks[f.ks.length - 1], y1 }; };
      const put = () => { for (const it of items) place1(it, 0, U, cx, cy); };
      lay(thin ? 132 : 148); fam.z.x = 0; fam.z.v = 0; fam.zTo = 0; put();
      return { kind, id, items, lines, caps, fam: true, count: N, fit: () => { const cp = caps[0], h = cp && cp.node ? cp.node.offsetHeight : 0; if (h) { lay(h); put(); } } };   // (laid out again once the name's true height is known: the farthest row never stands in it)
    }
    /* where a character of an opened family stands this frame: its row's depth less how far the eye has flown in, on the field's line */
    function place1(it, z, u, cx, cy) { if (it.fx == null) return; const dzz = it.dz0 - z, k = 1500 / (1500 + dzz); if (!(k > 0) || k > 2.4) { it.out = true; return; }
      const X = fam.xc + it.fx * k + (it.mo || 0), Y0 = famY(k) - (it.up || 0) * k, dx = fam.xc + it.fx * k - S.px, Y = Y0 + (Y0 - fam.eye) * dx * dx / (2 * S.F * S.F); /* (a row is an arc round the eye, as the horizon is: below eye level its ends hang a little, above it they rise) */ it.dz = dzz; it.tx = (X - cx) / (k * u); it.ty = (Y - cy) / (k * u); it.kk = k; it.out = Y0 > fam.ly[0] + 0.45 * fam.s0 || k < 0.2;   /* (a row that has come past the place of the nearest row has been passed: it leaves before it reaches the horizon) */ if (it.kind === 'l') it.size = 11 / (k * u); }
    const doorRow =(text, fn) => { const row = el('div', 'door'), b = el('button', '', text + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); row.append(b); return row; };
    /** A sentence from the app's own reading that holds this word, as stored, with the word marked and its source named. */
    function sentenceBlock(node, id, before, pageOutside, onSentence) {
      const C = W.ctx, all = C && C.wordSent ? C.wordSent[id] : null; if (!all || !all.length) return;
      const skip = W.sentSkip && W.sentSkip[id], keep = all.map((x, q) => q).filter((q) => !(skip && skip.includes(all[q])));
      // Offer the selected reading level first, preserving every valid
      // source and the exact inflected span paired with its sentence.
      if (W.studyCode) {
        const matches = q => opt.study.levelCode(C.articles?.[C.sentences[all[q]][0]]?.[3]) === W.studyCode;
        keep.sort((a, b) => Number(matches(b)) - Number(matches(a)));
      }
      const list = keep.map((q) => all[q]); if (!list.length) return;   // (lead, 11-14) a sentence that reads the word otherwise is left out (一行: the party, いっこう)
      const w = W.D.words[id][0], box = el('div', 'cx'); let at = 0;
      const marksAll = C.wordSentAt ? C.wordSentAt[id] : null, marks = marksAll ? keep.map((q) => marksAll[q]) : null;
      const show = () => {
        box.textContent = '';
        const q = keep[at], si = list[at], row = C.sentences[si], text = row[1], m = marks?.[at];
        // The file counts Unicode code points. JS slicing addresses UTF-16.
        const chars = Array.from(text);
        const exact = Array.isArray(m) && m.length === 2 && m.every(Number.isSafeInteger) &&
          m[0] >= 0 && m[1] > 0 && m[0] + m[1] <= chars.length;
        const k = exact ? chars.slice(0,m[0]).join('').length : !onSentence && !m ? text.indexOf(w) : -1;
        const len = exact ? chars.slice(m[0],m[0]+m[1]).join('').length : w.length;
        const surface = text.slice(k,k+len);
        let head, ink, tail;
        if (k < 0) box.append(document.createTextNode(text));
        else {
          head = document.createTextNode(text.slice(0,k));
          ink = el('b','',surface);
          tail = document.createTextNode(text.slice(k+len));
          box.append(head,ink,tail);
        }
        if (row[2] && row[0] !== -1) {
          const en = el('span', 'en', row[2]); en.lang = 'en'; box.append(en);
        }
        const art = row[0] >= 0 ? C.articles[row[0]] : null, src = el('span', 'src', L.seenIn + '　' + (art ? art[1] : ({ '-1': 'SNOW T15 / T23', '-2': 'Tanaka Corpus', '-3': 'ja.wikinews' })[String(row[0])] || ''));
        box.lang = 'ja'; src.lang = opt.lang === 'ja' ? 'ja' : 'en';
        if (list.length > 1) {
          const count = (at + 1) + ' / ' + list.length;
          if (pageOutside) src.append(document.createTextNode('　' + count));
          else {
            const b = el('button', '', count + '  →'); b.type = 'button'; b.title = L.ctxMore;
            b.addEventListener('click', e => { e.stopPropagation(); advance(); });
            src.append(b);
          }
        }
        box.append(src);
        if (onSentence) {
          const ai = row[0], title = art?.[1], passage = art?.[0];
          const start = m?.[0], length = m?.[1], credit = src.textContent;
          onSentence(exact && title && passage ? {
            src, request:{context:C,wi:id,q,si,skip,sentence:text,surface,from:k,title},
            matches:() => W.ctx === C && C.wordSent[id] === all && all[q] === si && keep[at] === q &&
              C.sentences[si] === row && row[0] === ai && row[1] === text && C.articles[ai] === art &&
              art[0] === passage && art[1] === title && !skip?.includes(si) &&
              C.wordSentAt?.[id]?.[q] === m && m[0] === start && m[1] === length &&
              box.contains(ink) && box.contains(src) && src.textContent.startsWith(credit) && ink.textContent === surface &&
              head.textContent + ink.textContent + tail.textContent === text,
          } : null);
        }
      };
      const advance = () => { at = (at + 1) % list.length; show(); };
      if (list.length > 1) pageOutside?.(advance);
      show();
      if (before) node.insertBefore(box, before); else node.append(box);
      return box;
    }
    function hubCaption(node, ki) {
      const D = W.D, k = D.kanji[ki];
      node.append(el('div', 'kw', kGl(ki)));   // (truth round: as the kanji's line says it)
      node.append(el('div', 'yo', kRd(ki, [k[2].slice(0, 2).join('・'), k[3].slice(0, 1).map(kun).join('・')].filter(Boolean).join('　'))));
      if (k[5].length) { const row = el('div', 'pt'); k[5].slice(0, 4).forEach((p, n) => { if (n) row.append(el('span', 'plus', '＋')); const part = D.parts[p]; row.append(el('b', '', part[0]), el('i', '', part[2] || part[1] || '')); }); node.append(row); }
      const si = W.soundOf.get(ki); if (si != null && k[6] >= 0) { const fam = D.sound[si], row = el('div', 'kin'); row.append(el('span', 'tag', L.sound + ' ' + fam[1])); for (const x of fam[2]) { if (x === ki || !offers.character(x)) continue; const b = el('button', '', D.kanji[x][0]); b.type = 'button'; b.title = kGl(x); b.addEventListener('click', (e) => { e.stopPropagation(); open('k', x); }); row.append(b); } node.append(row); }
    }

    /* ---------------------------------------------------------------- opening, moving on, letting go */
    function start(it, prev) {
      const old = prev && prev.get(it.key);
      if (old) { it.x.x = old.x.x; it.y.x = old.y.x; it.s.x = old.s.x; it.a.x = old.a.x; it.born = true; return; }
      if (it.kind === 'w' && W.visAt[it.id] >= S.frame - 2) { const o = it.id * 5; it.x.x = W.vis[o]; it.y.x = W.vis[o + 1]; it.s.x = W.vis[o + 2]; it.a.x = Math.min(1, W.vis[o + 3] + 0.2); it.born = true; }
    }
    // A heading owns only its attested children. An example that shares a
    // sound or sense has its own note, never an implied structural link.
    function showFamily(c, place, focus) {
      const ja = opt.lang === 'ja', field = el('section','sky-hand'), passage = el('div','passage');
      const turns = el('div','turns'), status = el('span','');
      field.setAttribute('aria-label',place.label);
      passage.tabIndex = -1;
      field.append(passage,turns);
      ui.dataset.family = 'on';
      const made = new Map();
      function button(it, lead) {
        const primary = it.role === 'centre';
        const link = primary ? canOpen(it.kind,it.id) : it.kind !== 'x';
        const node = el(link ? 'button' : 'div',lead ? 'entry lead' : 'entry');
        const ink = el('span','writing');
        ink.lang = 'ja';
        Array.from(it.text).forEach((ch,i) => ink.append(it.marks?.includes(i) ? el('i','',ch) : ch));
        const kana = it.kind === 'w' ? rdS(it.id) : '';
        const sense = it.kind === 'w' ? (!opt.caption && glossOf(it.id)) : it.kind === 'k' ? kGl(it.id) : it.sayAs;
        if (kana && !primary) { const sound = el('span','reading',kana); sound.lang = 'ja'; node.append(sound); }
        node.append(ink);
        if (sense && !lead) node.append(el('span','sense',sense));
        if (link) {
          node.type = 'button';
          node.setAttribute('aria-label',[primary ? L.open : '',it.text,kana,sense].filter(Boolean).join('、'));
          node.addEventListener('click', e => {
            e.stopPropagation();
            if (familyView?.field !== field || S.paused || S.dead) return;
            place.selected = it.key;
            web.tap({t:'i',item:it},e);
          });
          made.set(it.key,node);
        }
        return node;
      }
      const notes = (it,more=false) => c.caps.filter(cp => cp.of === it && (cp.cls === 'cap more') === more);
      function group(lead, members, title, more) {
        const section = el('section',lead?.role === 'centre' ? 'first' : '');
        if (title) section.append(el('div','level',title));
        if (lead) {
          if (lead.kind !== 'a') section.append(button(lead,true));
          for (const cp of notes(lead)) section.append(cp.node);
        }
        if (members.length) {
          const list = el('div',members[0].kind === 'w' ? 'entries' : 'entries letters');
          for (const it of members) list.append(button(it,false));
          section.append(list);
        }
        if (more) for (const cp of notes(more,true)) section.append(cp.node);
        passage.append(section);
      }
      const centre = c.items.find(it => it.role === 'centre');
      const own = c.items.filter(it => it.role === 'own');
      const nearby = c.kind === 'k' && c.items.some(it => it.role === 'hub') ? 4 : own.length;
      group(centre,own.slice(0,nearby),'',centre);
      for (const b of c.bands || []) group(null,b.members,b.level);
      c.items.filter(it => it.role === 'hub').forEach((hub,n) => {
        const children = c.lines.filter(l => l.a === hub && l.kind === 'fam').map(l => l.b);
        const pin = c.items.find(it => it.kind === 'a' && it.role === 'fam' && it.id === n);
        group(hub,children,'',pin);
      });
      if (nearby < own.length) group(null,own.slice(nearby),centre.text + ' · ' + L.words(own.length));
      for (const it of c.items) if (it.role === 'sem' || it.role === 'homo') group(it,[]);
      // Taps, native scrolling, tab focus and large text all use one geometry.
      // Preserve the real caption nodes so verified meanings can still arrive.
      for (const cp of c.caps) cp.wait = 0;
      const turn = (n,text) => {
        const b = el('button','',n < 0 ? '↑' : '↓');
        b.type = 'button'; b.setAttribute('aria-label',text);
        b.addEventListener('click',e => {
          e.stopPropagation();
          if (familyView?.field === field) move(n * step());
        });
        return b;
      };
      const prev = turn(-1,ja ? '前へ' : 'Previous'), next = turn(1,ja ? '次へ' : 'Next');
      turns.append(prev,status,next);
      const step = () => Math.max(44, passage.clientHeight - 56);
      const limit = () => Math.max(0,passage.scrollHeight - passage.clientHeight);
      function progress() {
        const hidden = passage.scrollHeight <= field.clientHeight + 1;
        if (turns.hidden !== hidden) turns.hidden = hidden;
        if (hidden) return;
        const max = limit(), y = passage.scrollTop;
        const pages = Math.ceil(max / step()) + 1;
        const page = max - y < 1 ? pages : Math.min(pages-1,1+Math.floor((y+1)/step()));
        const value = page + ' / ' + pages;
        if (status.textContent !== value) status.textContent = value;
        if (prev.getAttribute('aria-disabled') !== String(y < 1)) prev.setAttribute('aria-disabled',String(y < 1));
        if (next.getAttribute('aria-disabled') !== String(max-y < 1)) next.setAttribute('aria-disabled',String(max-y < 1));
      }
      function move(amount) {
        passage.scrollTop = clamp(passage.scrollTop + amount,0,limit());
        progress();
        return true;
      }
      let pass, w, h, foot, look, reduced;
      function fit() {
        if (pass === S.maskBoxes && w === S.W && h === S.H && foot === S.foot && look === S.look && reduced === S.reduced) return;
        pass = S.maskBoxes; w = S.W; h = S.H; foot = S.foot; look = S.look; reduced = S.reduced;
        field.toggleAttribute('data-light',look === 'paper');
        field.toggleAttribute('data-still',!!reduced);
        tools.classList.toggle('away',w < 720);
        const bottom = (S.clear || []).reduce((y,[x,t,width]) =>
          t > h * .64 && x < w - 60 && x + width > 60 ? Math.min(y,t) : y,h - foot);
        field.style.setProperty('--reading-foot',Math.ceil(h - bottom + 6) + 'px');
        progress();
      }
      field.addEventListener('pointerdown',e => e.stopPropagation());
      field.addEventListener('wheel',e => e.stopPropagation(),{passive:true});
      passage.addEventListener('scroll',progress,{passive:true});
      ui.insertBefore(field,reach);
      fit();
      passage.scrollTop = clamp(place.scroll || 0,0,limit());
      progress();
      if (focus) (made.get(place.selected) || passage).focus({preventScroll:true});
      const observer = window.ResizeObserver && new window.ResizeObserver(progress);
      if (observer) for (const section of passage.children) observer.observe(section);
      return { field,fit,move,dispose(){
        observer?.disconnect();
        const held = field.contains(field.getRootNode().activeElement);
        place.scroll = passage.scrollTop;
        field.remove();
        delete ui.dataset.family;
        return held;
      }};
    }
    function open(kind, id, samePlace, retune = false) {
      if (!W.ready) return;
      if (kind === 'r') { const g = W.radicalOrder().groups[id]; if (!g || g.none) return;   // (the arc of words with no character, or of characters with no radical, is not a family)
        if (g.chars.length === 1) { kind = 'k'; id = g.chars[0]; }   // a family of one is its one character
        else if (g.words.length && !(web.cur && web.cur.kind === 'r' && web.cur.id === id)) W.goRadical(id); }   // a family is a place: the eye goes there, and the family opens in its own light
      const prev = web.items;
      if (retune || (!samePlace && !(web.cur && web.cur.kind === kind && web.cur.id === id))) web.page = 0;
      if (!retune) { rot.toYaw = 0; rot.toPitch = 0; W.signFocus = -1; W.overFocus = -1; }
      const c = build(kind, id), next = new Map(); fam.on = !!c.fam; if (c.fam) W.famG = kind === 'r' ? id : -1;
      const restore = familyView?.dispose() || !!focused;
      familyView = null;
      for (const it of c.items) {
        if (hand) { it.born = true; it.a.x = 1; it.s.x = it.size; }
        else start(it,prev);
        next.set(it.key,it);
      }
      if (retune || hand) {
        // Never leave a ghost suggestion, or a tappable target from the
        // prior grade, on top of the new one.
        web.leaving.length = web.linesOut.length = 0;
      } else for (const [key, it] of prev) if (!next.has(key)) { it.leavingAt = S.t; web.leaving.push(it); }
      for (const cap of web.caps) cap.node.remove();
      web.caps = c.caps.map((cp) => { const node = el('div', cp.cls); cp.build(node); if (cp.first) ui.insertBefore(node, reach); else ui.append(node); return Object.assign(cp, { node }); });   // (a family's name and its doors come before the list of its characters for the keyboard)
      if (c.fit) c.fit(); tools.classList.toggle('away', S.W < 720);
      if (!retune && !hand) for (const l of web.lines) if (!next.has(l.a.key) || !next.has(l.b.key) || next.get(l.a.key) !== l.a) web.linesOut.push(l);
      web.items = next; web.lines = c.lines.map((l) => Object.assign(l, { p: { x: 0, v: 0 } })); web.cur = { kind, id, t0: retune ? web.cur.t0 : S.t, band: W.studyBand };
      web.taken = new Set(); for (const it of next.values()) if (it.kind === 'w') web.taken.add(it.id); for (const it of web.leaving) if (it.kind === 'w') web.taken.add(it.id);
      web.takenG = new Set(); for (const it of next.values()) if (it.kind === 'g') web.takenG.add(it.id);
      if (!retune && kind === 'w' && web.walk[web.walk.length - 1] !== id) { web.walk.push(id); if (web.walk.length > 60) web.walk.shift(); }
      const label = kind === 'w' ? W.D.words[id][0] : kind === 'k' ? W.D.kanji[id][0] : kind === 'g' ? W.gramById.get(id).p : kind === 'r' ? W.radicalOrder().groups[id].ch : W.D.parts[id][0], at = web.trail.findIndex((t) => t.kind === kind && t.id === id);
      if (!retune) {
        if (at >= 0) web.trail.length = at + 1; else web.trail.push({ kind, id, label });
        if (web.trail.length > 7) web.trail.splice(0, web.trail.length - 7);
        drawTrail();
      }
      if (hand) {
        const place = web.trail.at(-1);
        if (retune || samePlace) { place.scroll = 0; place.selected = null; }
        familyView = showFamily(c,place,restore);
      } else { buildLegend(kind, c.lines); legend.classList.add('on'); }
      hinted = true; setTip(null);
      for (const cp of web.caps) if (cp.of.role === 'hub' && !cp.left && S.W >= 720) cp.of.capH = cp.node.offsetHeight / scaleU() + 6;   // a line to a word below a character starts under that character's note, never through it
      refreshReach(); { const hubs = c.items.filter((it) => it.role === 'hub').map((it) => it.text + (it.sayAs ? ' ' + it.sayAs : it.kind === 'k' && kGl(it.id) ? ' ' + kGl(it.id) : '')).join(', '), nRel = c.items.filter((it) => it.kind === 'w' && it.role !== 'centre').length; say.textContent = kind === 'r' || kind === 'p' ? L.sayOpenFam(kind === 'r' ? W.radicalOrder().groups[id].label + ' ' + W.radicalOrder().groups[id].name : label, c.count) : L.sayOpen(label + (!opt.caption && kind === 'w' && glossOf(id) ? ' (' + glossOf(id) + ')' : ''), hubs, nRel); }
      if (!retune && opt.onState) opt.onState({ open: true, kind, id, label });
    }
    function close() {
      if (!web.cur) return;
      let held = false;
      if (familyView) {
        held = familyView.dispose(); familyView = null;
        web.lines = []; web.taken.clear();
      } else for (const it of web.items.values()) { it.leavingAt = S.t; it.home = true; web.leaving.push(it); }
      web.takenG = new Set(); web.items = new Map(); for (const l of web.lines) web.linesOut.push(l); web.lines = []; fam.on = false; W.signFocus = -1; W.overFocus = -1; for (const cap of web.caps) cap.node.remove(); web.caps = []; web.cur = null; web.trail = []; if (web.fromStar) { web.fromStar = false; if (W.lens !== 'star' && W.star && W.star.ok) W.setLens('star'); } /* (builder 4: a family opened from its title among the stars closes back among the stars) */ drawTrail(); legend.classList.remove('on'); tools.classList.remove('away');
      reachSig = ''; refreshReach(true); say.textContent = L.sayBack;
      finishWallVisit();
      web.readingFoot?.back(held);
      if (opt.onState) opt.onState({ open: false });
    }
    function drawTrail() {
      const hadFocus = hand && trailEl.contains(trailEl.getRootNode().activeElement);
      const finish = () => {
        trailEl.classList.add('on');
        if (!hand) return;
        trailEl.scrollLeft = trailEl.scrollWidth;
        if (hadFocus) trailEl.querySelector('[aria-current]')?.focus({ preventScroll:true });
      };
      trailEl.textContent = '';
      if (!web.trail.length && W.lens === 'star' && W.star && W.star.ok && (W.star.trail.length || W.star.con1 >= 0)) {   // among the stars: the stars he has touched, in order; each is one step back, the first knot lets the sky go
        const st = W.star, home = el('button', '', L.sky); home.type = 'button'; home.title = L.back; home.addEventListener('click', (e) => { e.stopPropagation(); W.starLetGo(); }); trailEl.append(el('span', 'knot'), home);
        if (st.con1 >= 0 && !st.trail.length) { trailEl.append(el('span', 'sep')); const b = el('button', '', st.cons[st.con1].sign || st.cons[st.con1].label); b.type = 'button'; b.setAttribute('aria-current', 'true'); b.addEventListener('click', (e) => { e.stopPropagation(); W.starFrame(st.con1); }); trailEl.append(b); }
        st.trail.forEach((k,n) => {
          const isW = k != null && typeof k === 'object', place = st.places?.[n];
          // The route keeps the kanji by which this particular spelling was opened.
          const letter = isW && place?.w === k.w ? place.letter : -1;
          const label = isW ? W.starForm?.(k.w,letter) || String(W.D.words[k.w][0]).split(/[;；、(（]/)[0].trim()
            : W.D.kanji[k][0];
          const b = el('button','',label); b.type = 'button';
          if (n === st.trail.length - 1) b.setAttribute('aria-current','true');
          b.addEventListener('click',e => {
            e.stopPropagation();
            if (hand && (S.paused || S.dead || web.cur || W.lens !== 'star' || W.star !== st ||
                !trailEl.contains(b) || st.places?.[n] !== place)) return;
            if (isW) W.starWordOpen(k.w,{ back:n });
            else W.starGo(k, hand ? { back:n } : undefined);
          });
          trailEl.append(el('span','sep'),b);
        });
        finish(); return; }
      if (!web.trail.length) { trailEl.classList.remove('on'); return; }
      const home = el('button', '', L.sky); home.type = 'button'; home.title = L.back; home.addEventListener('click', (e) => { e.stopPropagation(); close(); }); trailEl.append(el('span', 'knot'), home);
      web.trail.forEach((t, n) => { trailEl.append(el('span', 'sep')); const b = el('button', '', t.label); b.type = 'button'; if (n === web.trail.length - 1) b.setAttribute('aria-current', 'true'); b.addEventListener('click', (e) => { e.stopPropagation(); open(t.kind, t.id); }); trailEl.append(b); });
      finish();
    }
    // The visible whole reading can differ from the old source row. Carry
    // that same reading through availability, activation and a late answer.
    const target = (kind, id) => kind === 'w'
      ? { kind: 'word', word: W.D.words[id][0], reading: rdS(id) }
      : kind === 'g' ? { kind: 'grammar' } : { kind: 'kanji', char: W.D.kanji[id][0] };
    function printedTarget(kind, id, term) {
      const entry = target(kind,id);
      if (kind === 'w' && term) entry.word = term;
      return entry;
    }
    function canOpen(kind, id, term) {
      if (kind !== 'w' && kind !== 'k') return false;
      return opt.canOpen ? !!opt.canOpen(printedTarget(kind,id,term)) : !!opt.onOpen;
    }
    function wordCaption(node, wi, visible, ready, text = W.D.words[wi][0]) {
      const reading = rdS(wi);
      if (!opt.caption) {
        const original = glossOf(wi);
        if (original) node.append(el('div', 'gl', original));
        return;
      }
      const slot = el('div', 'gl');
      slot.setAttribute('aria-live', 'polite');
      node.append(slot);
      return opt.caption(slot, text, reading, () => !S.dead && !S.paused && visible(), ready);
    }
    function stepInsideWord(button, wi, source, text = W.D.words[wi][0]) {
      if (S.dead || S.paused || button.disabled || !button.isConnected) return;
      const skyWord = source || { term: text, reading: rdS(wi), letters: [], origin: '' };
      button.dispatchEvent(new CustomEvent('bunki:sky-dive', {
        bubbles: true, composed: true, detail: { kind: 'word', text, skyWord },
      }));
    }
    function openPage(kind, id, term, current) {
      if (!canOpen(kind, id, term) || !opt.onOpen || current && !current()) return;
      const entry = printedTarget(kind,id,term);
      if (kind === 'w') {
        const page = web.cur, word = W.star?.wv, lens = W.lens;
        entry.current = () => !S.dead && web.cur === page && W.star?.wv === word &&
          W.lens === lens && rdS(id) === entry.reading && (!current || current());
      }
      opt.onOpen(entry);
    }
    web.isOpen = () => !!web.cur; web.open = open; web.close = close; web.famOpen = () => !!web.cur && fam.on;
    web.openFamily = (gi) => { if (W.tgt.ov > 0.5) W.setOver(false); open('r', gi); };   // from the chart: the eye comes down at the group's place, and its whole family opens
    /* a whole family opened: the wheel (or the arrow keys) flies in along the field, as far as its farthest row */
    web.fly = (d) => { if (familyView) return familyView.move(-d); if (!web.cur || !fam.on) return false; fam.zTo = clamp(fam.zTo + d * 0.9, 0, fam.zMax); if (S.reduced) { fam.z.x = fam.zTo; fam.z.v = 0; } return true; };
    let conTap = { ci: -1, t: 0 };
    web.tap = (h, event) => {
      if (!h) { hideWordCard(); if (web.cur) close(); else if (W.lens === 'star' && W.star && W.star.ok) { if (W.star.wv) W.starBack(); else W.starLetGo(); } return; }   // a touch on the empty sky lets go of what was touched (star6: with a word open it is one step back, as Escape is; round 2: not in the first 0.7 s after the word opened, not where the click that opened it landed, and never by the second click of a double click: sky-world.js wordHeld, onUp)
      if (h.t === 'vv') {
        if (!h.held && Number.isInteger(h.letter)) W.nightChart?.focusLetter?.(h.i,h.letter);
        return;
      }
      if (h.t === 'vw') { W.starWordOpen(h.i, { letter: h.letter }); return; }   // (star6) a word beside the open word: that word opens
      if (h.t === 'vk') { W.starWordKanji(h.i); return; }   // (star6) one of the open word's kanji: the eye goes to that kanji
      if (h.t === 's') { if (W.star.sel === h.i && W.star.selA > 0.9) { if (!W.starMore()) open('k', h.i); } else W.starGo(h.i); return; }   // a star: it is framed with the nearest layers of its words; touched again, its next layer comes; after the last, its character opens
      /* (star6, his note 77) A word of the touched kanji: ONE touch opens the word itself, in the middle of the view (W.starWordOpen). It used to take one touch to read it at the foot and a second to fly
       * along it to its other kanji, so the word never opened. Only the partner kanji written past a word is still a flight: it is a kanji, and a touch on a kanji goes to that kanji. */
      if (h.t === 'sw') { if (h.mate && h.k >= 0) { hideWordCard(); say.textContent = L.sayAlong(W.D.words[h.i][0], W.D.kanji[h.k][0]); W.starAlong(h.i, h.k); } else W.starWordOpen(h.i, { letter: W.star.sel }); return; }
      if (h.t === 'sa') { const cc = W.star.cons[h.i], gi = cc ? W.radicalOrder().groups.findIndex((g) => g.key === cc.key && !g.none) : -1; if (gi >= 0) { open('r', gi); web.fromStar = !!web.cur; } else W.starFrame(h.i); return; }   // (builder 4) "see all" in a family's title: the whole family, every kanji of the radical
      if (h.t === 'sc') { const now = performance.now(); if ((conTap.ci === h.i && now - conTap.t < 480) || (W.star.sel >= 0 && W.star.con[W.star.sel] === h.i)) { W.starFrame(h.i); conTap.ci = -1; } /* (with a star touched, the name of its own family is the door to its radical: one touch frames the whole figure) */ else { conTap = { ci: h.i, t: now }; W.starCon(h.i); } return; }   // the name of a constellation: it brightens; touched twice, the eye frames the whole figure
      if (h.t === 'w' && !web.cur && W.lens === 'star' && W.star && W.star.ok) { W.starWordOpen(h.i); return; }   // (star6) among the stars a word that floats opens at ONE touch, in the middle of the view (it used to take three: its line, a small card, the app's page)
      if (h.t === 'w') { if (!web.cur && W.lens === 'star' && W.star && W.star.ok && W.starWord(h.i)) { say.textContent = whyLine(h.i); starSeen = true; return; }   // among the stars a word's first touch lights its own line, both its stars and both their families, and says what it is made of; the second opens it
        open('w', h.i); return; }
      if (h.t === 'kw') return tapKana(h, event);
      if (h.t === 'g') { open('g', h.i); return; }
      if (h.t === 'r') { open('r', h.i); return; }   // the sign of a radical group
      if (h.t === 'h') { open('k', h.i); return; }   // the head of a family: its character
      if (h.t === 'i') { const it = h.item; if (it.role === 'centre') { if (it.kind === 'w' || it.kind === 'k') openPage(it.kind, it.id); return; } if (it.kind === 'x') return; open(it.kind, it.id); }
    };
    web.pick = (px, py, slop) => { if (familyView) return null; let best = null; for (const it of web.items.values()) { if (it.a.x < 0.5 || it.kind === 'a' || it.kind === 'l' || it.kind === 'x' && it.role !== 'centre') continue; if (Math.abs(px - it.x.x) <= it.w / 2 + slop && Math.abs(py - it.y.x) <= it.s.x * 0.62 + slop) { if (!best || it.zz < best.zz) best = it; } } return best ? { t: 'i', item: best, id: best.key } : null; };

    /* ---------------------------------------------------------------- frame */
    web.update = (dt) => {
      if (!W.ready) return;
      if (web.cur && web.cur.band !== W.studyBand) open(web.cur.kind, web.cur.id, true, true);
      if (familyView) { familyView.fit(); return; }
      const u = scaleU(), [cx, cy] = centreXY(), t = web.cur ? S.t - web.cur.t0 : 0, pk = 0.35 * S.F;
      const sway = S.reduced ? 0 : fam.on ? 0.22 : 1; spring(rot.yaw, rot.toYaw + sway * 0.05 * Math.sin(S.t * 0.33), 6, dt); spring(rot.pitch, rot.toPitch + sway * 0.022 * Math.sin(S.t * 0.26 + 1.1), 6, dt);
      const cyw = Math.cos(rot.yaw.x), syw = Math.sin(rot.yaw.x), cpt = Math.cos(rot.pitch.x), spt = Math.sin(rot.pitch.x), D0 = 1500;
      const famOn = fam.on && !!web.cur, pv = famOn ? fam.pivot - fam.z.x : 0; if (famOn) { if (S.reduced) { fam.z.x = fam.zTo; fam.z.v = 0; } else spring(fam.z, fam.zTo, 6, dt); }   // (a family turns about the middle of its depth, so its near rows and its far rows pass each other)
      for (const it of web.items.values()) {
        if (famOn) place1(it, fam.z.x, u, cx, cy); const flat = famOn && it.kind === 'a';   // (the family's name does not turn with its field)
        const dzr = it.dz - pv, x1 = flat ? it.tx : it.tx * cyw + dzr * syw, z1 = flat ? 0 : -it.tx * syw + dzr * cyw, y1 = flat ? it.ty : it.ty * cpt - z1 * spt, z2 = flat ? 0 : it.ty * spt + z1 * cpt + pv, k = D0 / (D0 + z2); it.zz = z2;
        const X = cx + x1 * k * u - S.parS.x.x * pk / it.depth, Y = cy + y1 * k * u + S.parS.y.x * pk / it.depth, Sz = it.kind === 'l' ? 11 : Math.max(it.size * u * k, it.role === 'centre' ? 30 : it.fx != null ? 8 : 12);
        if (!it.born) { const f = it.from, g = it.glyph; if (t < it.delay || (g && !g.of.born)) continue; it.born = true;
          if (S.reduced) { it.x.x = X; it.y.x = Y; it.s.x = Sz; }
          else if (g) { it.x.x = g.of.x.x + g.at * g.of.s.x; it.y.x = g.of.y.x; it.s.x = g.of.s.x * (g.k || 1); }   // on its own glyph inside the word
          else if (f) { it.x.x = f.x.x + (X - f.x.x) * 0.35; it.y.x = f.y.x + (Y - f.y.x) * 0.35; it.s.x = Sz * 0.9; } else { it.x.x = X; it.y.x = Y + 10; it.s.x = Sz * 0.94; } it.a.x = 0; }
        const om = it.glyph ? 6.2 : 7.5; spring(it.x, X, om, dt); spring(it.y, Y, om, dt); spring(it.s, Sz, om, dt); spring(it.a, it.out ? 0 : 1, it.out ? 10 : 6, dt); it.rest = Math.abs(it.x.v) + Math.abs(it.y.v) + Math.abs(it.s.v) < 0.6;
      }
      for (let n = web.leaving.length - 1; n >= 0; n -= 1) { const it = web.leaving[n]; let gone = false;
        if (S.reduced) { spring(it.a, 0, 14, dt); if (it.a.x < 0.03) gone = true; }
        else if (it.glyph && it.glyph.of && it.glyph.of.leavingAt) { const g = it.glyph, c = g.of; spring(it.x, c.x.x + g.at * c.s.x, 9.5, dt); spring(it.y, c.y.x, 9.5, dt); spring(it.s, c.s.x * (g.k || 1), 9.5, dt); spring(it.a, 0, 7.5, dt); if (it.a.x < 0.03) gone = true; }
        else if (it.from && it.from.leavingAt && it.kind !== 'w') { spring(it.x, it.from.x.x, 9, dt); spring(it.y, it.from.y.x, 9, dt); spring(it.a, 0, 9, dt); if (it.a.x < 0.03) gone = true; }
        else if (it.home && it.kind === 'w') { const p = W.project(it.id), on = p && p.x > -80 && p.x < S.W + 80 && p.y > -40 && p.y < S.H * S.hor; if (on) { spring(it.x, p.x, 8.2, dt); spring(it.y, p.y, 8.2, dt); spring(it.s, p.size, 8.2, dt); spring(it.a, 0.85, 5, dt); if (S.t - it.leavingAt > 0.75 && Math.abs(it.x.x - p.x) + Math.abs(it.y.x - p.y) < 2.5) gone = true; } else { spring(it.a, 0, 8, dt); spring(it.s, it.s.x * 0.9, 5, dt); if (it.a.x < 0.03) gone = true; } }
        else { spring(it.a, 0, 9, dt); if (it.a.x < 0.03) gone = true; }
        if (gone || S.t - it.leavingAt > 2.2) { web.leaving.splice(n, 1); if (it.kind === 'w' && !web.items.has(it.key)) web.taken.delete(it.id); } }
      for (const l of web.lines) spring(l.p, t >= l.delay && l.a.born && l.b.born ? 1 : 0, 5.2, dt);
      for (let n = web.linesOut.length - 1; n >= 0; n -= 1) { const l = web.linesOut[n]; spring(l.p, 0, 15, dt); if (l.p.x < 0.03) web.linesOut.splice(n, 1); }
      spring(wake.k, wake.i >= 0 && !web.cur ? 1 : 0, 8, dt); W.kinK = wake.k.x; if (wake.k.x < 0.01 && wake.i < 0) { W.kin = null; wake.lines = []; }
    };
    function edge(it, tx, ty, pad) { const dx = tx - it.x.x, dy = ty - it.y.x, hw = it.w / 2 + pad, hh = it.s.x * 0.58 + pad, k = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6); return k >= 1 ? [it.x.x, it.y.x] : [it.x.x + dx * k, it.y.x + dy * k]; }
    function drawItem(it) {
      if (it.kind === 'a') return;   // a pin: it only carries a note
      const pal = S.pal, D = W.D, px = it.size * scaleU() * S.dpr, rest = it.rest && !it.leavingAt;
      if (it.kind === 'l') {   // the name of a level beside its first row: a fine mark, not a legend; an empty level is a fine dashed rule, so the same distance means the same level in every family
        const sl = W.spriteFor('lv' + it.text, it.text, 'w', 11 * S.dpr, null, 1900, true), al = 0.62 * it.a.x; if (!sl) return; const bx = W.pushLabel(it.x.x, it.y.x, 11, sl, 0, pal.text, al, pal.mark, 0, 0, null, true); if (bx) it.w = bx.w - 24 * 11 / sl.px;
        if (it.empty && bx) dashed(it.x.x + it.w / 2 + 9, it.y.x, it.x.x + it.w / 2 + 9 + 170 * (it.kk || 1), it.y.x, pal.line, 0.55 * al, 1); return; }
      /* (2026-11-24) a radical's whole family opened: every character shows the part it shares, in the figure's own red (sky-world.js radMarks; nothing where KanjiVG names no such part) */
      const radOn = !it.marks && it.kind === 'k' && !!web.cur && web.cur.kind === 'r' && !!W.radMarks && W.figRed, rmk = radOn ? W.radMarks(it.id) : null;
      let sp = W.spriteFor(it.kind === 'w' ? it.id : it.key, it.text, it.font, px, rmk || it.marks, 2000 + it.size, true);
      const nbK = rmk && W.radNear ? W.radNear() : 0; if (nbK > 0) { radBody[0] = lerp(pal.text[0], pal.textFar[0], 0.55 * nbK); radBody[1] = lerp(pal.text[1], pal.textFar[1], 0.55 * nbK); radBody[2] = lerp(pal.text[2], pal.textFar[2], 0.55 * nbK); }   /* (2026-11-25) 朱 and 板: the shared part is white as the characters are, so the rest of each character steps back (sky-world.js radNear) */
      const col = nbK > 0 ? radBody : pal.text, a = it.a.x * (it.leavingAt ? 1 : it.fx != null ? lerp(1, 0.56, clamp(it.zz / 2000, 0, 1)) : lerp(1, 0.7, clamp(it.zz / 320, 0, 1)));   // (in a whole family brightness falls with depth: the common characters are the bright ones)
      if (it.ws && it.ws.length && it.s.x >= 35.5 && !it.leavingAt) { const kw = smooth(35.5, 39, it.s.x) * a, sz = clamp(it.s.x * 0.3, 11, 19);   // a near character of a whole family carries two of its own words beneath it
        it.ws.forEach((wi, j) => { const sw = W.spriteFor(wi, D.words[wi][0], 'w', sz * S.dpr, null, 300); if (sw || W.hasBase(wi)) W.pushLabel(it.x.x, it.y.x + it.s.x * 0.6 + 3 + sz * 0.66 + j * sz * 1.3, sz, sw, wi, pal.text, 0.74 * kw, pal.mark, 0, 0); }); }
      if (!sp && it.kind === 'w' && W.hasBase(it.id)) { const box = W.pushLabel(it.x.x, it.y.x, it.s.x, null, it.id, col, a, pal.mark, 0, 0); if (box) it.w = box.w - it.s.x * 0.5; return; }
      if (!sp) { it.w = Array.from(it.text).length * it.s.x; return; }
      if (it.s.x >= 15) W.pushLabel(it.x.x, it.y.x + it.s.x * 0.015, it.s.x * 1.035, sp, 0, pal.c[0], 0.66 * a, pal.c[0], 0.66 * a, 3.0);
      const box = W.pushLabel(it.x.x, it.y.x, it.s.x, sp, 0, col, a, rmk ? pal.cord : pal.mark, a, 0, null, rest); if (box) it.w = box.w - 24 * it.s.x / sp.px; void D;
    }
    web.draw = () => {
      if (familyView) return;
      const pal = S.pal;
      for (const it of web.leaving) drawItem(it);
      for (const l of web.linesOut.concat(web.lines)) { if (l.p.x < 0.01) continue; const A = l.a, B = l.b, al = Math.min(A.a.x, B.a.x);
        if (l.drop) { const U2 = scaleU(), top = B.y.x - B.s.x * 0.62, by = top - 20 * U2; W.pushLine(B.x.x, by, B.x.x, top - 5 * U2, 0, 1.5, pal.cord, 0.9 * al, l.p.x);   // a narrow screen, a character: one stem, one bar, one equal drop to each part
          if (l.span) { if (l.span[0] !== l.span[1]) W.pushLine(l.span[0].x.x, by, l.span[1].x.x, by, 0, 1.5, pal.cord, 0.9 * al, l.p.x); W.pushLine(A.x.x, by - 13 * U2, A.x.x, by, 0, 1.5, pal.cord, 0.9 * al, l.p.x); } continue; }
        const pad = l.kind === 'cord' ? 10 : B.role === 'kin' ? 3 : 7; let [x0, y0] = edge(A, B.x.x, B.y.x, pad); const [x1, y1] = edge(B, A.x.x, A.y.x, pad);
        if (A.capH && B.y.x > A.y.x + A.s.x * 0.5 && (l.under || (A.role === 'centre' && A.kind !== 'w' && l.kind === 'fam') || (A.role === 'hub' && l.kind === 'fam' && B.ty > A.ty + 100))) { const ux = A.x.x + clamp((B.x.x - A.x.x) * 0.22, -70, 70), uy = A.y.x + A.s.x * 0.56 + A.capH * scaleU(); if (uy <= y1 - 8) { x0 = ux; y0 = uy; } else if (A.role !== 'hub') continue; }   // start under the notes, never through them (where a character's note is too tall for that, the line keeps its plain course)
        if (l.kind === 'cord') W.pushLine(x0, y0, x1, y1, 0, 2.3, pal.cord, 0.95 * al, l.p.x);
        else if (l.kind === 'fam') W.pushLine(x0, y0, x1, y1, l.bend != null ? l.bend * scaleU() : (x1 - x0) * (y1 - y0) > 0 ? 9 : -9, 1.1, pal.line, 0.62 * al, l.p.x);
        else if (l.kind === 'bond') W.pushLine(A.x.x, A.y.x - A.s.x * 0.62, B.x.x, B.y.x - B.s.x * 0.62, l.bow * scaleU(), 1.2, pal.mark, 0.6 * al, l.p.x);
        else { if (A.role === 'centre' && B.y.x < A.y.x - A.s.x && !A.bondTop) { x0 = A.x.x + (B.x.x - A.x.x) * 0.16; y0 = A.y.x - A.s.x * 0.6 - 50 * scaleU(); if (y0 < y1 + 10) continue; }   // a link upward starts above the reading that stands over the word
          if (A.bondTop && B.y.x < A.y.x && Math.abs(B.x.x - A.x.x) < 90 * scaleU()) { x0 = A.x.x + (B.x.x - A.x.x) * 0.3; y0 = A.y.x - A.bondTop * scaleU(); if (y0 < y1 + 10) continue; } dashed(x0, y0, x1, y1, pal.text, 0.5 * al, l.p.x); } }
      const order = [...web.items.values()].filter((it) => it.born).sort((a, b) => b.zz - a.zz); for (const it of order) drawItem(it);
    };
    function dashed(x0, y0, x1, y1, col, a, prog) { const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / 11)); for (let q = 0; q < n; q += 2) { const t0 = q / n, t1 = Math.min(1, (q + 1) / n); if (t0 > prog) break; W.pushLine(lerp(x0, x1, t0), lerp(y0, y1, t0), lerp(x0, x1, t1), lerp(y0, y1, t1), 0, 1.0, col, a, 1); } }
    // Read the note after it wraps and the controls after they settle.
    // The moving anchor and world masks remain live between host passes.
    let tipRoom;
    function placeSkyTip(x, y, size, visible) {
      const st = W.lens === 'star' && W.star;
      if (st && (tipOn.t === 'w' || tipOn.t === 'sw')) {
        // A word may occur under several stars. Anchor to the actual hit,
        // not the alternate lens's last W.vis position for this word id.
        const rows = tipOn.t === 'w' ? [st.oHits,st.fHits] : [st.pHits,st.wHits];
        const pt = S.pointer;
        let hit;
        for (const row of rows) {
          for (const q of row || []) {
            if (q.wi !== tipOn.i || Math.abs(pt.x - q.x) > q.w/2 + 4 || Math.abs(pt.y - q.y) > q.h/2 + 4) continue;
            if (!hit || q.h > hit.h) hit = q;
          }
          if (hit) break;
        }
        visible = !!hit;
        if (hit) { x = hit.x; y = hit.y; size = hit.h / 1.24; }
      }
      const hasText = !!(tip.firstChild.textContent || tip.lastChild.textContent);
      if (!visible || !hasText) {
        tip.style.opacity = '0';
        tip.setAttribute('aria-hidden','true');
        return;
      }
      const chart = W.nightChart;
      const key = [S.maskBoxes,S.W,S.H,S.foot,S.look,W.fonts,marginKey,trailEl.firstElementChild,
        chart?.fanned,chart?.forked,st?.wv?.cap,wcardWi,frontBtn?.hidden];
      if (!tipRoom || key.some((v,i) => v !== tipRoom.key[i])) {
        const blocks = [];
        const origin = ui.getBoundingClientRect(), scale = origin.width ? S.W / origin.width : 1;
        const controls = '.trail.on,.hint.on,.legend.on,.wcard.on,.cap.wvcap,.nc-inlay:not([hidden]),' +
          '.nc-star-words:not([hidden]) :is(button,.nc-star-count),.star-reading-foot:not([hidden]),.tools:not(.away)';
        for (const el of ui.querySelectorAll(controls)) {
          if (el.style.visibility === 'hidden') continue;
          const r = el.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) continue;
          blocks.push([(r.left - origin.left + r.width/2)*scale,(r.top - origin.top + r.height/2)*scale,
            r.width/2*scale,r.height/2*scale]);
        }
        // The other lenses use only the first five host masks for drawing.
        if (!st) for (const [l,t,w,h] of (S.clear || []).slice(S.maskBoxes?.length || 0))
          blocks.push([l+w/2,t+h/2,w/2,h/2]);
        tipRoom = { key, blocks, top:6 + Math.max(0,trailEl.offsetTop - 58),
          w:tip.offsetWidth, h:tip.offsetHeight };
      }
      const seat = fitSkyTip(S, st, tipRoom, x, y, size, !tip.firstChild.textContent);
      // Keep the complete text available even when no visible slot remains.
      if (tip.getAttribute('aria-hidden') !== 'false') tip.setAttribute('aria-hidden','false');
      if (seat) tip.style.transform = 'translate(' + seat.left.toFixed(1) + 'px,' + seat.top.toFixed(1) + 'px)';
      tip.style.opacity = seat ? '1' : '0';
    }
    web.after = () => {
      const heldCaption = reachWord && reachWord !== W.star?.wv &&
        wvNodes.get(reachWord)?.node?.contains(reach.getRootNode().activeElement);
      const u = scaleU(); margin(); placeWordCard(); if (wvNodes.size) placeWordView();
      if (web.cur) { const tO = S.t - web.cur.t0; for (const row of legendRows) { let a = 0; if (row.k === 'turn') a = tO > 1.5 ? 1 : 0; else for (const l of web.lines) if (l.kind === row.k && l.p.x > a) a = l.p.x; row.node.style.opacity = a.toFixed(2); } }
      const overview = W.tgt?.ov > .5 ? W.lens : '';
      const st = hand && !web.cur && !overview && W.lens === 'star' && W.star?.ok ? W.star : null;
      const word = st?.wv || null, sel = st?.sel ?? -1, page = sel >= 0 ? st?.lay?.open || 0 : 0;
      const cap = word && wvNodes.get(word)?.node;
      const waiting = word && (!(word.capA > .5) || !cap || cap.inert || st.far || S.paused || S.dead);
      const pins = waiting ? 'waiting' : word ? st.vHits.map(wordHitKey).join('|') : '';
      const moved = reachWord !== word || reachSelection !== sel || reachPage !== page;
      const changed = moved || reachPins !== pins || reachBand !== (W.studyBand || 0) || reachOverview !== overview;
      // Hold focus on the visible trail until the new links or caption arrive.
      // A Tab away cancels the handover, even during a slow arrival.
      if (moved) reachSig = '';
      if (word !== reachWord || sel !== reachSelection) {
        reachFocus = null;
        if (st && (focused || heldCaption) && (word || reachWord)) {
          const anchor = trailEl.querySelector('[aria-current]');
          if (anchor) {
            anchor.focus({preventScroll:true});
            reachFocus = {anchor, key:reachWord ? 'sw' + reachWord.wi : ''};
          }
        }
      }
      if (reachFocus && (S.paused || S.dead || !st ||
          reach.getRootNode().activeElement !== reachFocus.anchor)) reachFocus = null;
      if (waiting) setReach([],L.reach);
      else if (!web.cur && (changed || reachFocus || S.frame % 45 === 3)) refreshReach(changed || !!reachFocus);
      if (reachFocus) {
        let target;
        if (word && !waiting) {
          target = cap.querySelector('button.act:not([hidden]):enabled');
        } else if (!word && sel >= 0 && st.selA > .9) {
          target = reachButtons.get(reachFocus.key) || reachButtons.get('s' + sel);
        }
        if (target) { reachFocus = null; target.focus({preventScroll:true}); }
      }
      reachBand = W.studyBand || 0; reachOverview = overview;
      reachWord = word; reachSelection = sel; reachPage = page; reachPins = pins;
      if (focused) { const q = focused.pos(); if (q) { ring.style.opacity = '1'; ring.style.width = (q.w + 14).toFixed(1) + 'px'; ring.style.height = (q.h + 8).toFixed(1) + 'px'; ring.style.transform = 'translate(' + (q.x - q.w / 2 - 7).toFixed(1) + 'px,' + (q.y - q.h / 2 - 4).toFixed(1) + 'px)'; } else ring.style.opacity = '0'; }
      if (frontBtn && W.tgt) { const g = W.tgt, away = W.lens === 'star' && W.star && W.star.ok ? !web.cur && W.starAway() : !web.cur && g.ov < 0.5 && (Math.abs(g.yaw) > 0.06 || Math.abs(g.pitch) > 0.06 || Math.abs(g.offY) > 25 || Math.abs(g.offZ) > 50); if (frontBtn.hidden === away) {
          const held = hand && !away && tools.getRootNode().activeElement === frontBtn;
          frontBtn.hidden = !away;
          if (held) (viewKey || lensBtn[W.lens] || overBtn)?.focus({ preventScroll:true });
        }
      }
      const tOpen = web.cur ? S.t - web.cur.t0 : 9;
      for (const cp of web.caps) { const it = cp.of, node = cp.node, a = it.born ? clamp((it.a.x - 0.35) / 0.65, 0, 1) * (cp.wait ? clamp((tOpen - cp.wait) / 0.24, 0, 1) : 1) : 0; node.style.opacity = a.toFixed(3); if (a <= 0) continue;
        if (a > .5) cp.caption?.();
        const x = it.x.x + (cp.dx || 0) * u, y = it.y.x + cp.dy * (it.s.x / (it.size * u || 1)) * u; node.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + (cp.left ? '' : ' translateX(-50%)') + (cp.up ? ' translateY(-100%)' : ''); }
      if (tipOn) { let x = 0, y = 0, s = 0, ok = false; if (tipOn.t === 's') { const st = W.star; if (st.ss[tipOn.i] > 0) { x = st.sx[tipOn.i] + st.dx[tipOn.i]; y = st.sy[tipOn.i] + st.dy[tipOn.i]; s = Math.max(12, st.cs[tipOn.i]); ok = true; } }   /* (where it is drawn: a family floats up to 21 px from where it rests, and the note stood that far beside its kanji) */ else if (tipOn.t === 'vk') { const q = (W.star.vHits || []).find((z) => z.t === 'vk' && z.i === tipOn.i && z.name); if (q && W.star.wv) { x = q.x; y = q.y; s = q.h / 1.24 + 6; ok = true; } } else if (tipOn.t === 'sw') { const q = W.star.wHits.find((z) => z.wi === tipOn.i); if (q) { x = q.x; y = q.y; s = q.h / 1.4; ok = true; } } else if (tipOn.t === 'kw') { const q = W.river && W.river.hits.find((z) => z.i === tipOn.i); if (q) { x = q.x; y = q.y; s = q.h / 1.3; ok = true; } } else if (tipOn.t === 'g') { const q = W.gHits.find((z) => z.i === tipOn.q.i); if (q) { x = q.x; y = q.y; s = q.s; ok = true; } } else if (tipOn.t === 'r') { const q = W.sHits.find((z) => z.gi === tipOn.i); if (q) { x = q.x; y = q.y + q.b; s = q.s; ok = true; } } else if (tipOn.t === 'h') { const q = W.hHits.find((z) => z.k === tipOn.i); if (q) { x = q.x; y = q.y; s = q.s; ok = true; } } else if (tipOn.t === 'w') { if (W.visAt[tipOn.i] >= S.frame - 1) { const o = tipOn.i * 5; x = W.vis[o]; y = W.vis[o + 1]; s = W.vis[o + 2]; ok = true; } } else { const it = tipOn.item; x = it.x.x; y = it.y.x; s = it.s.x; ok = web.items.has(it.key); }
        if (hand) placeSkyTip(x, y, s, ok);
        else if (ok) { tip.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; tip.firstChild.style.bottom = (s * 0.62 + 5) + 'px';
          /* A star's meaning stands under it, unless one of the words written there would lie under the meaning: then it stands above the reading, as a second line of the same note.
           * (Until the evening of 2026-11-25 it was always written below: on every star of the leading family that carries a word, the meaning lay across that word.) */
          let up = false; if (tipOn.t === 's') { if (tipOn.gw == null) tipOn.gw = tip.lastChild.offsetWidth || 60; const gy = y + s * 0.62 + 4, hw = tipOn.gw * 0.5 + 4; for (const hits of [W.star.fHits, W.star.wHits]) { if (!hits || up) continue; for (const q of hits) { if (Math.abs(q.x - x) < q.w * 0.5 + hw && q.y + q.h * 0.5 > gy - 2 && q.y - q.h * 0.5 < gy + 21) { up = true; break; } } } }   // (fHits: the words written under the stars of the sky at rest; wHits: a touched star's words)
          if (up) { tip.lastChild.style.top = 'auto'; tip.lastChild.style.bottom = (s * 0.62 + 5 + (tip.firstChild.textContent ? 22 : 0)) + 'px'; } else { tip.lastChild.style.bottom = 'auto'; tip.lastChild.style.top = (s * 0.62 + 4) + 'px'; }
          if (tipOn.t === 's') tip.classList.toggle('plate', up);   // (among a leading family's words, lines and written radical the note stands on a plate of the sky's own ink, as it does among the characters of a whole family)
          tip.style.opacity = '1'; } else tip.style.opacity = '0'; }
    };

    /* ---------------------------------------------------------------- waking a word by touch of the pointer */
    const wake = { i: -1, k: { x: 0, v: 0 }, lines: [] }; let tipOn = null;
    function setTip(h) {
      if (hand) { tipRoom = null; tip.setAttribute('aria-hidden','true'); tip.style.opacity = '0'; }
      tipOn = null; if (!h) { tip.style.opacity = '0'; return; } const D = W.D;
      if (h.t === 'g') { const g = W.gramById.get(h.i), q = W.gHits.find((x) => x.i === h.i); tip.firstChild.textContent = g.lvName; tip.lastChild.textContent = opt.lang === 'ja' && g.mJa ? g.mJa : g.mEn; tipOn = q ? { t: 'g', q } : null; return; }
      tip.classList.toggle('plate', h.t === 'i' && h.item.role === 'ring');   // among the many characters of a whole family the note stands on a plate of the sky's own ink
      if (h.t === 's') { const k = D.kanji[h.i]; if (W.star.sel === h.i) { tip.style.opacity = '0'; return; } tip.firstChild.textContent = kRd(h.i, k[2].slice(0, 2).join('・')); tip.lastChild.textContent = kGl(h.i); tipOn = h; return; }   // (truth round: as the line under the kanji says it)
      if (h.t === 'sw') { tip.classList.add('plate'); tip.firstChild.textContent = ''; tip.lastChild.textContent = (W.glossFix && W.glossFix[h.i]) || D.words[h.i][2] || ''; tipOn = h; return; }   // (builder 4: a word of a touched star already carries its reading above it; under the pointer it says what it means, on a plate of the sky's ink so it never prints over the word beneath)
      if (h.t === 'vk' && !h.more) { tip.classList.add('plate'); tip.firstChild.textContent = L.goTo(D.kanji[h.i][0]) + '  →'; tip.lastChild.textContent = ''; tipOn = h; return; }   // (round 2) a kanji's name beside an open word is the way to that kanji: under the pointer it says so, in one short note just over the name (where nothing else is written)
      if (h.t === 'sc' || h.t === 'sa' || h.t === 'vw' || h.t === 'vk' || h.t === 'vv') { tip.style.opacity = '0'; return; }   // (star6: in a word's own view everything is already written beside the word)
      if (h.t === 'kw') { const w = W.river && W.river.w[h.i]; if (!w) { tip.style.opacity = '0'; return; } tip.firstChild.textContent = ''; tip.lastChild.textContent = w[1] || ''; tipOn = h; return; }   // a kana word of the river: what it means (it is its own reading)
      if (h.t === 'r') { tip.firstChild.textContent = ''; tip.lastChild.textContent = L.seeFamily + '  →'; tipOn = h; return; }
      if (h.t === 'h') { const k = D.kanji[h.i]; tip.firstChild.textContent = kRd(h.i, k[2].slice(0, 2).join('・')); tip.lastChild.textContent = kGl(h.i); tipOn = h; return; }
      if (h.t === 'w') { tip.firstChild.textContent = rdS(h.i); tip.lastChild.textContent = glossOf(h.i); tipOn = h; }
      else if (h.t === 'i') { const it = h.item; if (it.role === 'centre' || it.role === 'hub' || it.role === 'sem' || it.role === 'homo') { tip.style.opacity = '0'; return; }
        if (it.kind === 'w') { tip.firstChild.textContent = rdS(it.id); tip.lastChild.textContent = glossOf(it.id); } else if (it.kind === 'k') { tip.firstChild.textContent = kRd(it.id, D.kanji[it.id][2].slice(0, 2).join('・')); tip.lastChild.textContent = kGl(it.id); } else { tip.firstChild.textContent = D.parts[it.id][1] || ''; tip.lastChild.textContent = D.parts[it.id][2] || ''; } tipOn = h; }
    }
    W.onHover = (h) => {
      setTip(h); if (web.cur) { wake.i = -1; return; }
      if (h && h.t === 'w') { wake.i = h.i; const D = W.D, kin = new Set(), lines = [], o = h.i * 5, hx = W.vis[o], hy = W.vis[o + 1];
        if (W.lens === 'sound') { for (const wi of (W.sameSound(h.i) ? W.byReading.get(W.rd[h.i]) || [] : [])) if (wi !== h.i && offers.word(wi) && W.sameSound(wi) && W.visAt[wi] >= S.frame - 1) { kin.add(wi); lines.push(wi); } }   /* (truth repair: W.sameSound) */
        else if (W.lens === 'mean' && W.mOrder) { const rm = W.mOrder.realmOf[h.i], near = []; for (const wi of W.hits) { if (wi === h.i || !offers.word(wi) || W.mOrder.realmOf[wi] !== rm) continue; const q = wi * 5; near.push([Math.hypot(W.vis[q] - hx, W.vis[q + 1] - hy), wi]); } near.sort((x, y) => x[0] - y[0]); for (const [, wi] of near.slice(0, 8)) { kin.add(wi); lines.push(wi); } }
        else if (W.lens === 'read' && W.rOrder) { const a = W.rOrder.home[h.i]; if (a >= 0) { const near = []; for (const wi of W.ctx.articleWords[a]) { if (wi === h.i || !offers.word(wi) || W.rOrder.home[wi] !== a || W.visAt[wi] < S.frame - 1) continue; const q = wi * 5; near.push([Math.hypot(W.vis[q] - hx, W.vis[q + 1] - hy), wi]); } near.sort((x, y) => x[0] - y[0]); for (const [, wi] of near.slice(0, 8)) { kin.add(wi); lines.push(wi); } } }
        else for (const k of D.words[h.i][4]) { const near = []; for (const wi of offers.words(k)) { if (wi === h.i || W.visAt[wi] < S.frame - 1 || W.vis[wi * 5 + 3] < 0.1) continue; const q = wi * 5; near.push([Math.hypot(W.vis[q] - hx, W.vis[q + 1] - hy), wi]); } near.sort((a, b) => a[0] - b[0]); for (const [d2, wi] of near.slice(0, 5)) { if (d2 > 440) break; if (!kin.has(wi)) { kin.add(wi); lines.push(wi); } } }   // only kin that stand near: a thread never runs across the whole sky
        W.kin = kin; wake.lines = lines; }
      else if (h && h.t === 'h' && W.mOrder) { const hd = W.mOrder.heads.find((x) => x.k === h.i), own = hd ? hd.words.filter((wi) => offers.word(wi) && W.visAt[wi] >= S.frame - 1 && !W.front[wi]) : []; if (own.length) { wake.i = own[0]; W.kin = new Set(own); wake.lines = []; } else wake.i = -1; }   // a head touched: its own words light up
      else wake.i = -1;
    };
    W.drawPath = () => {
      if (familyView) return;
      const wk = web.walk; if (wk.length < 1) return; const over = S.view ? S.view.over : 0, a0 = (0.34 + 0.4 * over) * (1 - 0.7 * S.dim.x), col = S.pal.cord; let prev = null, prevId = -1;
      for (const id of wk) { const p = W.project(id), on = p && p.z2 > 70 && p.x > -300 && p.x < S.W + 300 && p.y > -300 && p.y < S.H + 300 ? p : null;
        if (on && prev) { const dx = on.x - prev.x, dy = on.y - prev.y, box = (q, wid) => { const hw = (W.visAt[wid] >= S.frame - 1 ? W.vis[wid * 5 + 4] / 2 : q.size * 1.2) + 7, hh = q.size * 0.62 + 6; return 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6); }, k0 = over > 0.5 ? 0 : box(prev, prevId), k1 = over > 0.5 ? 0 : box(on, id);
          if (k0 + k1 < 0.95) W.pushLine(prev.x + dx * k0, prev.y + dy * k0, on.x - dx * k1, on.y - dy * k1, 0, 1.3, col, a0, 1); }
        if (on && over > 0.5) W.pushLabel(on.x, on.y, 3.4, null, 0, col, Math.min(1, a0 * 2.2), col, 0, 0, { u: 0, v: 0 });
        prev = on; prevId = id; }
    };
    W.drawWake = () => {
      if (familyView) return;
      if (wake.k.x < 0.02 || !wake.lines.length || wake.i < 0 && !W.kin) return; const i = wake.i >= 0 ? wake.i : wake.last; if (i == null || i < 0 || W.visAt[i] < S.frame - 1) return; wake.last = i;
      const o = i * 5, ax = W.vis[o], ay = W.vis[o + 1], aw = W.vis[o + 4] / 2, ah = W.vis[o + 2] * 0.6;
      for (const wi of wake.lines) { if (W.visAt[wi] < S.frame - 1) continue; const q = wi * 5, bx = W.vis[q], by = W.vis[q + 1], dx = bx - ax, dy = by - ay, k0 = 1 / Math.max(Math.abs(dx) / (aw + 6), Math.abs(dy) / (ah + 6), 1e-6), k1 = 1 / Math.max(Math.abs(dx) / (W.vis[q + 4] / 2 + 4), Math.abs(dy) / (W.vis[q + 2] * 0.6 + 4), 1e-6); if (k0 + k1 >= 1) continue;
        let cross = false; for (const fw of W.frontList) { if (fw === i || fw === wi || W.visAt[fw] < S.frame - 1) continue; const fo = fw * 5, fx = W.vis[fo], fy = W.vis[fo + 1], fhw = W.vis[fo + 4] / 2 + 8, fhh = W.vis[fo + 2] * 0.62 + 8; for (let t = 0.1; t < 0.95 && !cross; t += 0.1) if (Math.abs(ax + dx * t - fx) < fhw && Math.abs(ay + dy * t - fy) < fhh) cross = true; if (cross) break; }
        if (cross) continue;   // a thread never runs through one of his large words: that kin is lit without a thread
        W.pushLine(ax + dx * k0, ay + dy * k0, bx - dx * k1, by - dy * k1, dx * dy > 0 ? 7 : -7, 1.0, S.pal.line, 0.5 * wake.k.x, wake.k.x); }
    };
    /* a search or a door from the app arrives among the stars: at the character itself, or at the first star of the word (which then opens) */
    api.open = (word) => { const i = W.byWord.get(word); if (i != null && W.star && W.star.ok && W.starWordOpen && W.starWordOpen(i)) return true;   // (star6: among the stars a word arrives in its own view)
      if (i != null) { if (W.star && W.star.ok) { const k0 = W.D.words[i][4].find((k) => W.star.con[k] >= 0); if (k0 != null) W.starGo(k0); } open('w', i); } return i != null; };
    // Wall handoff begins
    /* (star7) The Wall asks for one exact word, or for a character, and may wait for the visit to end. A word is the row it is written with:
     * spelling exactly, and the kana reading when one is given (folded NFKC, katakana to hiragana with its voicing kept). A surface written
     * twice, or a reading that fits two rows, is not guessed at; nor is a row the stars keep hidden. One callback waits at a time: a newer
     * successful entry or teardown tells the old one false, a refusal tells nobody, and a real close tells the waiting one that it is done. */
    let wallPending = null, wallGen = 0;
    const wallAlive = () => !S.dead && !!W.ready;
    const wallHira = (text) => {
      const s0 = typeof text === 'string' ? text : String(text == null ? '' : text);
      const folded = s0.normalize ? s0.normalize('NFKC') : s0;
      return Array.from(folded).map((ch) => { const c = ch.codePointAt(0); return c >= 0x30a1 && c <= 0x30f6 ? String.fromCodePoint(c - 0x60) : ch; }).join('');
    };
    function wallWord(word, reading) {
      const D = W.D, hid = W.star && W.star.hid;
      if (!D || !D.words || typeof word !== 'string' || !word) return -1;
      const want = reading == null ? null : wallHira(reading);
      const hit = (row, i) => !(hid && hid.has && hid.has(i)) && !!row && row[0] === word && (want == null || wallHira(row[1]) === want);
      const first = D.words.findIndex(hit);
      return first < 0 || D.words.some((row, i) => i !== first && hit(row, i)) ? -1 : first;
    }
    const wallHere = (kind, id) => wallAlive() && !!web.cur && web.cur.kind === kind && web.cur.id === id;
    function wallSupersede() {
      const prev = wallPending; wallPending = null; wallGen += 1;
      if (prev) prev(false);
    }
    function wallInstall(onClose) {
      if (typeof onClose !== 'function') { wallSupersede(); return true; }
      const at = wallGen; wallSupersede();
      if (at + 1 !== wallGen) return false;   // a callback opened a newer visit while the old one was told
      wallPending = onClose; wallGen += 1; return true;
    }
    function finishWallVisit() {
      const prev = wallPending; wallPending = null; wallGen += 1;
      if (prev) prev();
    }
    api.openWord = (word, reading, onClose) => {
      if (!wallAlive()) return false;
      const i = wallWord(word, reading);
      if (i < 0) return false;
      open('w', i);
      if (!wallHere('w', i)) return false;
      if (typeof onClose !== 'function') { wallSupersede(); return wallHere('w', i); }
      if (!wallInstall(onClose)) return false;
      if (wallHere('w', i)) return true;
      wallSupersede(); return false;
    };
    api.openKanji = (ch, onClose) => {
      if (!wallAlive()) return false;
      const i = W.byKanji && W.byKanji.get ? W.byKanji.get(ch) : null;
      if (i == null || !W.D || !W.D.kanji || !W.D.kanji[i] || !W.D.kanji[i][0]) return false;
      if (typeof onClose === 'function') {
        open('k', i);
        if (!wallHere('k', i)) return false;
        if (!wallInstall(onClose)) return false;
        if (wallHere('k', i)) return true;
        wallSupersede(); return false;
      }
      const framed = !!(W.star && W.star.ok && W.starGo && W.starGo(i));
      if (!framed) open('k', i);
      if (framed || wallHere('k', i)) wallSupersede();
      return framed || wallHere('k', i);
    };
    const wallOpenBefore = api.open;
    if (typeof wallOpenBefore === 'function') api.open = function (word) {
      const before = web.cur, beforeWv = W.star && W.star.wv;
      const ok = wallOpenBefore.apply(this, arguments);
      if (ok && wallAlive() && (web.cur !== before || (W.star && W.star.wv) !== beforeWv)) wallSupersede();
      return ok;
    };
    const wallDestroyBefore = api.destroy;
    if (typeof wallDestroyBefore === 'function') api.destroy = function () {
      const prev = wallPending; wallPending = null; wallGen += 1;
      const out = wallDestroyBefore.apply(this, arguments);
      if (prev) prev(false);
      return out;
    };
    // Wall handoff ends
    /* the whole family of a radical: by its own glyph first (月 is the moon), then by a stored side form (氵), then by a form the characters carry (犭 for 犬).
     * 阝 is two radicals: say which with 'left' (阜, the hill) or 'right' (邑, the town); without that nothing is opened. */
    api.openFamily = (ch, side) => { const D = W.D, gs = W.radicalOrder().groups.filter((x) => !x.none); let g = gs.find((x) => x.key === ch) || gs.find((x) => x.formIds.some((p) => D.parts[p][0] === ch)) || null;
      if (!g) { const also = gs.filter((x) => x.also === ch); g = also.length === 1 ? also[0] : also.find((x) => (side === 'left' && x.key === '阜') || (side === 'right' && x.key === '邑')) || null; }
      if (g) { const before = web.cur; open('r', g.i); if (wallAlive() && web.cur !== before) wallSupersede(); } return !!g; };
    api.close = close;
  };
})();
