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
    ja: { sky: '宙', sealName: { star: 'ほし', form: 'かたち', sound: 'おと', mean: 'ぶしゅ', read: 'よみ', gram: 'ぶんぽう', far: 'ぜんたい', near: 'ちかく', over: 'うえから', down: 'おりる', front: 'しょうめん' }, lensStar: '星：漢字は星、部首の家族は星座、言葉は星と星を結ぶ線', hintStar: '星に触れると、その字の言葉が灯る　・　二本指かドラッグで空を動かす　・　ピンチで近づく', hintStarTouch: '星に触れると、その字の言葉が灯る　・　なぞって空を動かす　・　ピンチで近づく', starOwn: '金の線はあなたの言葉', starLit: (ch, n, all, more) => ch + ' の言葉 ' + (n < all ? n + ' / ' + all : all) + (more ? '　・　星にもう一度触れると続きが出る' : '') + '　・　言葉に触れると、その言葉が開く', wordFoot: (ks, where, rows, touch) => (ks.length ? ({ side: '横の ', sides: '左右の ', around: 'まわりの ', under: '下の ' })[where] + ks.join('・') + ' に触れるとその字へ　・　' : '') + (rows ? 'ほかの言葉に触れると、その言葉が開く　・　' : '') + (touch ? '空に触れると一つ戻る' : 'Esc で一つ戻る'), goTo: (ch) => ch + ' の星へ', starKey: ['赤：部首の筆の線', '金：二つの漢字を結ぶ言葉'], sayStar: (ch, m, n) => ch + (m ? '、' + m : '') + '、言葉 ' + n, sayAlong: (w, ch) => w + '：' + ch + ' の星へ', starFar: '星座の全体を見る', starNear: '近くへ戻る', open: 'ページを開く', more: (n) => 'ほか ' + n, hint: '二本指かドラッグで空を動かす　・　ピンチで奥へ　・　言葉に触れると開く', hintOver: '輪に触れると、そこへ降りる。横に引くと回り、縦に引くと傾く。', hintOverTouch: '輪に触れると降りる。横になぞると回り、縦で傾く。', lensMean: '部：部首の家族（部首は多くの場合、字の意味の手がかり）', hubMean: ['部首の家族', '多くの場合、字の意味の手がかり'], headLegend: '筆書きの一字は、その字が最初の漢字である言葉の見出し', famFly: 'スクロールで奥の字へ　・　ドラッグで回す', famChars: (c) => c + '字', famCount: (c, w, s) => 'これらの字をもつ言葉 ' + w + '語' + (s ? '　·　うち ' + s + '語がここに立つ' : ''), carriers: (c) => 'この部品をもつ字 ' + c + '字', door: (k, n) => n + '字のうち ' + k + '字　·　家族をすべて見る', doorAll: (n) => '全' + n + '字　·　家族をすべて見る', doorPart: (k, n) => n + '字のうち ' + k + '字　·　すべて見る', doorShort: (n) => '全' + n + '字', radOf: (r, name, n) => '部首 ' + r + (name ? '（' + name + '）' : '') + '　·　' + n + '字　·　家族をすべて見る', radLone: (r, name) => '部首 ' + r + (name ? '（' + name + '）' : '') + '　·　この部首の字はこの一字', isRad: (n) => 'この字は部首　·　' + n + '字　·　家族をすべて見る', place: '宙のその場所へ', noLevel: '級なし', seeFamily: '家族をすべて見る', sayFamily: (name, n) => name + '：' + n + '字。家族をすべて見る', sayOpenFam: (name, n) => name + ' の家族を開いた。' + n + '字。', overNames: '縁の名前に触れると、その部首の家族がすべて見える。', asRad: (name, n) => '部首「' + name + '」として ' + n + '字　·　家族をすべて見る', moonOrFlesh: 'つき、または にくづき（体）', ownLegend: 'いちばん大きな言葉はあなたの言葉。いつもそばにある', pathLegend: '赤い糸は、開いた言葉の道', overLegend: '赤い線は、立っていた場所と、そこから見えていた範囲。', legendParts: 'この字の部品', legendOwn: 'この字をもつ言葉と、同じ部品をもつ字', legendEx: '例文の言葉', legendCarry: 'この部品をもつ字', skyLabel: '言葉の宙。Tab で見えている言葉へ進む。', reach: '見えているもの', reachOver: '降りる場所', sayOpen: (w, parts, n) => w + ' を開いた。' + (parts ? '字：' + parts + '。' : '') + (n ? 'つながる言葉 ' + n + '。' : ''), sayBack: '宙へ戻った。', sayDown: (w) => w + ' のあたりへ降りる', hintTouch: 'なぞって見回す　・　指を広げて奥へ　・　言葉に触れると開く', hintTurn: 'ドラッグで回す　・　宙か空に触れると放す', over: '上から見る', down: '中へ降りる', front: '正面へ戻る', lensForm: '形：字の家族の順', gram: '文法を見上げる', gramWords: 'この例文の言葉', ctxMore: '次の文', seenIn: '出典', lensSound: '音：よみの順', lensRead: '読：出会った文章ごと', out: 'この字は字の表にまだありません', both: (p) => 'どちらも「' + p + '」をもつ', sound: '音', rad: '部首', homo: '同じ音', legendCord: 'この言葉の字', legendFam: '同じ字をもつ言葉', legendSem: '意味のつながり', legendTurn: 'ドラッグで回す', words: (n) => n + ' 語', strokes: (n) => n + ' 画', back: '宙へ戻る',
      rel: { syn: '類義', ant: '対義', reg: '語感', fam: '同族', col: '共起', thm: '主題' } },
    en: { sky: '宙', sealName: { star: 'stars', form: 'form', sound: 'sound', mean: 'radicals', read: 'reading', gram: 'grammar', far: 'all', near: 'near', over: 'above', down: 'down', front: 'front' }, lensStar: '星: every kanji is a star, a constellation is a radical family, a word is the line between its stars', hintStar: 'Touch a star and its words light up　・　move the sky with two fingers, or drag it　・　pinch to come nearer', hintStarTouch: 'Touch a star and its words light up　・　drag to move the sky　・　pinch to come nearer', starOwn: 'gold lines are your own words', starLit: (ch, n, all, more) => (n < all ? n + ' of ' + all + ' words with ' + ch : all + (all === 1 ? ' word with ' : ' words with ') + ch) + (more ? '　・　touch the star again for more' : '') + '　・　touch a word to open it', wordFoot: (ks, where, rows, touch) => (ks.length ? 'touch ' + (ks.length > 1 ? ks.slice(0, -1).join(', ') + ' or ' + ks[ks.length - 1] : ks[0]) + ({ side: ' at the side', sides: ' at the sides', around: ' beside the word', under: ' under the word' })[where] + ' to go to that kanji　・　' : '') + (rows ? 'touch another word to open it　・　' : '') + (touch ? 'touch the empty sky to step back' : 'Esc steps back'), goTo: (ch) => 'go to ' + ch, starKey: ['red: the radical, as it is written', 'gold: a word joining two kanji'], sayStar: (ch, m, n) => ch + (m ? ': ' + m : '') + ', ' + n + (n === 1 ? ' word' : ' words'), sayAlong: (w, ch) => w + ': to the star ' + ch, starFar: 'See all the constellations', starNear: 'Come back near', open: 'Open the page', more: (n) => n + ' more', hint: 'Move the sky with two fingers, or drag it　・　pinch to go deeper　・　touch a word to open it', hintOver: 'Touch the ring to come down there. Drag sideways to turn it, up or down to tilt it.', hintOverTouch: 'Touch the ring to come down. Drag sideways to turn it, up or down to tilt it.', lensMean: 'Radical families: the radical usually hints at the meaning', hubMean: ['Radical families', 'the radical usually hints at the meaning'], headLegend: 'a brush-written character heads the words whose first kanji it is', famFly: 'scroll to fly in among them　・　drag to turn', famChars: (c) => pl(c, 'character', 'characters'), famCount: (c, w, s) => pl(w, 'word uses', 'words use') + (c === 1 ? ' it' : ' one of them') + (s ? '　·　' + s + (s === 1 ? ' begins' : ' begin') + ' here' : ''), carriers: (c) => pl(c, 'character carries', 'characters carry') + ' this part', door: (k, n) => k + ' of ' + n + '　·　see the whole family', doorAll: (n) => 'all ' + n + ' characters　·　see the whole family', doorPart: (k, n) => k + ' of ' + n + '　·　see all', doorShort: (n) => 'all ' + n, radOf: (r, name, n) => 'radical ' + r + (name ? ' ' + name : '') + '　·　' + pl(n, 'character', 'characters') + '　·　see the whole family', radLone: (r, name) => 'radical ' + r + (name ? ' ' + name : '') + '　·　the only character of its radical', isRad: (n) => 'this character is a radical　·　' + pl(n, 'character', 'characters') + '　·　see the whole family', place: 'Go to its place in the sky', noLevel: 'no level', seeFamily: 'see the whole family', sayFamily: (name, n) => name + ': ' + pl(n, 'character', 'characters') + '. See the whole family', sayOpenFam: (name, n) => 'Opened the family of ' + name + '. ' + pl(n, 'character', 'characters') + '.', overNames: 'Touch a name on the rim to see its whole family.', asRad: (name, n) => 'as the radical ' + name + ': ' + pl(n, 'character', 'characters') + '　·　see the whole family', moonOrFlesh: 'moon, or flesh written 月', ownLegend: 'the largest words are your own and stay near you', pathLegend: 'the red thread joins the words you opened', overLegend: 'The red lines show where you stood and what you saw from there.', legendParts: 'the parts of this character', legendOwn: 'words that carry it, and characters that share a part', legendEx: 'words in its examples', legendCarry: 'characters that carry this part', skyLabel: 'The sky of words. Tab reaches the words in view.', reach: 'In view', reachOver: 'Places to come down', sayOpen: (w, parts, n) => 'Opened ' + w + '. ' + (parts ? 'Characters: ' + parts + '. ' : '') + (n ? pl(n, 'related word', 'related words') + ' shown.' : ''), sayBack: 'Back in the sky.', sayDown: (w) => 'Come down near ' + w, hintTouch: 'Drag to look around　・　spread two fingers to go deeper　・　touch a word', hintTurn: 'Drag to turn it　・　touch 宙 or the sky to let go', over: 'See it from above', down: 'Come down', front: 'Face front again', lensForm: 'Form: by families of characters', gram: 'Look up at the grammar', gramWords: 'words in these examples', ctxMore: 'next sentence', seenIn: 'from', lensSound: 'Sound: by reading', lensRead: 'Read: by the article each word comes from', out: 'This character is not in the character table yet', both: (p) => 'Both carry ' + p, sound: 'sound', rad: 'radical', homo: 'same sound', legendCord: 'the characters of this word', legendFam: 'words that carry the same character', legendSem: 'linked by meaning', legendTurn: 'drag to turn it', words: (n) => n + ' words', strokes: (n) => n + ' strokes', back: 'Back to the sky',
      rel: { syn: 'near in meaning', ant: 'opposite', reg: 'same sense, other tone', fam: 'same family', col: 'goes with', thm: 'same theme' } },
  };
  const REL_ORDER = { syn: 0, ant: 1, reg: 2, col: 3, fam: 4, thm: 5 };
  /* (sky search and entering, 19 Dec 2026, John: "a search button inside the universe ... live navigate"; "every major area ... clickable and enter"; the family list "lock in place and ... zoom")
   * A whole family now zooms under the hand (pinch, wheel, two fingers on glass) and moves with two fingers or a drag; a click in it never lets it go. The search field lives in the sky. */
  Object.assign(TXT.ja, { famFly: 'ピンチかホイールで近づくと、字ごとの言葉がすべて出る　・　二本指かドラッグで動かす', findTip: '宙の中をさがす（/）', findPh: '言葉・よみ・意味・部首', findNone: '見つからない', kind: { w: '言葉', k: '漢字', r: '部首', p: '部品' }, enterCon: (n) => n + ' の家族へ入る', famBack: '一つ戻る' });
  Object.assign(TXT.en, { famFly: 'pinch or scroll to come nearer: every word of each character appears　・　two fingers or drag to move', findTip: 'Search the sky (/)', findPh: 'a word, a reading, a meaning or a radical', findNone: 'nothing found', kind: { w: 'word', k: 'kanji', r: 'radical', p: 'part' }, enterCon: (n) => 'enter the family of ' + n, famBack: 'one step back' });
  TXT.ja.sealName.find = 'さがす'; TXT.en.sealName.find = 'search';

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
  .cap.hub.short .pt, .cap.hub.short .kin { display: none; } .cap.hub.yo1 .kw, .cap.hub.yo1 .yo { display: inline; } .cap.hub.yo1 .yo { margin-left: 9px; }   /* (fix 2) a short wide screen: the kanji's meaning and readings; its parts and sound family wait for the steps beyond */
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
  /* a narrow view: the names pass over the stars for a few seconds, so each stands on the sky's own dark */
  @media (max-width: 719px) { .sky:not(.hand-seals) .tools button .nm { padding: 5px 8px 6px; border-radius: 9px; background: color-mix(in srgb, var(--sky-deep) 88%, transparent); } .tools.named button .nm { opacity: 1; } }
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
  /* a narrow view: each of the three moves has a line of its own */
  @media (max-width: 719px) { .hint.line.star.rows { white-space: pre-line; width: max-content; max-width: calc(100% - 84px); padding: 5px 14px 6px; } }
  /* (star7, 17 Dec 2026) THE PAGE-EDGE INDEX. In the seventh engine's look the names no longer stand beside the seals, where "every kanji" and
   * "reading" reached across the wall and over a kanji. Each seal is a typographic entry in a vertical index at the right edge, its gloss below
   * it and both inside the one tap target. A pale column of the sky's own ink falls away to the left under the type; the chosen seal keeps a
   * luminous tick. No boxes, no pills, no pointer tooltips, no transforms of the flow. */
  .sky.hand-seals .tools { position: absolute; right: 6px; top: auto; bottom: calc(var(--sky-foot, 0px) + var(--bars-sign-room, 0px) + 6px); transform: none; display: flex; flex-direction: column; align-items: stretch; gap: 0; box-sizing: border-box; width: 60px; max-width: 60px; max-height: calc(100% - 158px); padding: 2px 0 4px; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; touch-action: pan-y; scrollbar-width: none; border-radius: 0; background: linear-gradient(to left, color-mix(in srgb, var(--sky-deep) 88%, transparent), color-mix(in srgb, var(--sky-deep) 46%, transparent) 54%, transparent); z-index: 4; }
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
  /* wordLayout scales a desktop caption by 0.78 through 1. The 57px
     minimum still measures over 44px at the lowest scale. */
  @media (min-width: 900px) {
    .sky.hand-seals .ui .cap.wvcap > div:last-child {
      width: 100%; max-width: 100%; flex-wrap: nowrap !important;
    }
    .sky.hand-seals .ui .cap.wvcap .act {
      box-sizing: border-box; flex: 1 1 0; align-self: stretch;
      min-width: 57px; min-height: 57px; margin-top: 8px; padding: 5px 6px;
      font-size: max(18px, 1.125rem); line-height: 1.25; letter-spacing: .01em;
      white-space: normal; text-wrap: balance; overflow-wrap: anywhere;
    }
    .sky.hand-seals .ui .cap.wvcap .act:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
  }
  .sky.hand-seals .hint:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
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
     the measured foot as well as the 6px gap below this scrolling rail,
     and the room of the host's report sign, which stands under the rail.
     The old 96px cap assumed a 30px header when the tabs took 60px. */
  .sky.hand-seals .tools {
    --rail-free: calc(100% - var(--sky-foot, 0px) - var(--bars-sign-room, 0px) - 70px - env(safe-area-inset-top, 0px));
    max-height: min(calc(100% - 158px), var(--rail-free));
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .sky.hand-seals .tools { max-height: var(--rail-free); }
  }
  /* A phone's browser with its bars showing leaves about 664px of height. Eleven seals of 48px did not fit above the
     report sign there, and the last one, the way to the Wall, went under the column's edge. So each is 44px high. */
  @media (max-height: 700px) {
    .sky.hand-seals .tools button { padding-block: 3px; }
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
  /* Keep the first trail button out of the host's 44px prototype seat
     during a resize too. The mobile rule above used to start it at 52px. */
  .sky.hand-seals .trail { top: calc(58px + env(safe-area-inset-top, 0px)); }
  .sky.hand-seals .trail:not(.on) { visibility: hidden; }
  /* The trail in a phone fan ends at y=84. Its family control is 44px
     tall. Keep its bottom at 130, before the first word at y>=132. */
  .sky.hand-seals .ui[data-star-words] .trail button { line-height: 18px; }
  .sky.hand-seals .ui[data-star-words] .nc-star-family { margin-top: 4px; }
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
  .sky.hand-seals .ui[data-star-words]:has(.nc-star-words:not([hidden]) .nc-family-aside) .trail button {
    min-height:44px;
  }
  /* (19 Dec) the search field inside the sky: the look of the word card (.wcard), the sky's own type; its final look is for the design queue */
  .sfind { position: absolute; left: 50%; top: 62px; transform: translateX(-50%); width: min(520px, 92vw); box-sizing: border-box; color: var(--sky-text); background: color-mix(in srgb, var(--sky-deep) 92%, transparent); border: 1px solid color-mix(in srgb, var(--sky-text) 26%, transparent); border-radius: 3px; box-shadow: 0 6px 26px color-mix(in srgb, var(--sky-deep) 70%, transparent); pointer-events: auto; z-index: 3; }
  .sfind[hidden] { display: none; }
  .sfind input { display: block; width: 100%; box-sizing: border-box; font: 500 16px/1.4 'Shippori Mincho B1', 'Noto Serif JP', serif; letter-spacing: 0.06em; color: var(--sky-text); background: transparent; border: 0; border-bottom: 1px solid color-mix(in srgb, var(--sky-text) 18%, transparent); padding: 11px 16px 10px; outline: none; }
  .sfind input::placeholder { color: color-mix(in srgb, var(--sky-text) 52%, transparent); }
  .sfind input::-webkit-search-cancel-button { display: none; }
  .sfind .sres { max-height: min(54vh, 430px); overflow-y: auto; }
  .sfind .sres button { display: flex; align-items: baseline; gap: 12px; width: 100%; box-sizing: border-box; text-align: left; cursor: pointer; font: inherit; color: inherit; background: none; border: 0; padding: 7px 16px 8px; }
  .sfind .sres button[aria-selected='true'], .sfind .sres button:hover { background: color-mix(in srgb, var(--sky-text) 12%, transparent); }
  .sfind .sres b { font-family: 'Yuji Syuku', 'Shippori Mincho B1', serif; font-weight: 400; font-size: 22px; letter-spacing: 0.04em; min-width: 2.2em; }
  .sfind .sres .rd { font-size: 13px; letter-spacing: 0.1em; opacity: 0.88; }
  .sfind .sres .gl { font-family: 'Noto Serif', 'Shippori Mincho B1', serif; font-style: italic; font-size: 14px; opacity: 0.9; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sfind .sres .tag { flex: none; }
  .sfind .snone { padding: 9px 16px 11px; font-size: 13px; letter-spacing: 0.08em; opacity: 0.7; }
  @media (max-width: 719px) { .sfind { top: 54px; } .sfind .sres b { font-size: 19px; } .sfind .sres button { padding: 9px 14px 10px; } }
  `);
  window.BunkiSky.css(`
  .deep { position: absolute; inset: 0; z-index: 3; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; pointer-events: auto; touch-action: pan-y; cursor: default; color: #FFF8E8; opacity: 0; transition: opacity 280ms ease-out;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; -webkit-user-select: none; user-select: none; }
  .deepbg { position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: 0; transition: opacity 280ms ease-out;
    background: linear-gradient(180deg, rgba(4, 13, 34, 0.95) 0%, rgba(4, 13, 34, 0.94) 80%, rgba(4, 13, 34, 0.8) 91%, rgba(4, 13, 34, 0.5) 100%); }
  .deepbg[hidden] { display: none; }
  .deepbg.on { opacity: 1; }
  .deep::-webkit-scrollbar { display: none; }
  .deep[hidden] { display: none; }
  .deep.on { opacity: 1; }
  .deep.stream { inset: auto; }
  .ui.deep-on .trail { z-index: 5; }
  @media (max-width: 719px), (pointer: coarse) { .ui.deep-on .trail button { min-height: 44px; min-width: 44px; } }
  .ui.deep-on .sfind { z-index: 6; }
  .ui.deep-on > .cap, .ui.deep-on > .tip, .ui.deep-on > .hint, .ui.deep-on > .legend, .ui.deep-on > .ring, .ui.deep-on > .wcard, .ui.deep-on > .skey { visibility: hidden !important; }
  .deep .dp { position: relative; width: 100%; min-height: 100%; pointer-events: none; --k: 1; }
  .deep .dp * { pointer-events: none; }
  .deep .dp button, .deep .dp .ink { pointer-events: auto; }
  .deep .dp button * { pointer-events: none; }
  .deep button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; text-align: inherit; -webkit-tap-highlight-color: transparent; }
  .deep button:focus-visible { outline: 1.5px solid #FFDA8C; outline-offset: 5px; border-radius: 2px; }
  .deep .dk, .deep .dw { font-family: 'Shippori Mincho B1', 'Noto Serif JP', serif; font-weight: 800; color: #FFF8E8; line-height: 1.1; white-space: nowrap; }
  .deep .dr { font-family: 'Noto Serif JP', 'Shippori Mincho B1', serif; color: #CBDCEF; letter-spacing: 0.12em; line-height: 1.3; white-space: nowrap; }
  .deep .dw b, .deep .dk b, .deep .dr b, .deep .jp b { font-weight: inherit; color: #FFDA8C; }
  .deep .dg { font-family: 'Noto Serif', 'Shippori Mincho B1', serif; color: #FFF8E8; line-height: 1.25; }
  .deep .gl { font-size: calc(18px * var(--k)); line-height: 1.3; color: #FFF8E8; opacity: 0.94; white-space: normal; overflow-wrap: normal; }
  .deep svg.dl { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
  .deep svg.dl path, .deep svg.dl circle { fill: none; }
  .deep svg.dl .stem { stroke: #FF6343; stroke-width: 2.5; stroke-linecap: round; }
  .deep svg.dl .gold { stroke: #FFCF77; stroke-width: 1.05; opacity: 0.8; }
  .deep svg.dl .gold.on { stroke: #FFDA8C; stroke-width: 2.1; opacity: 1; }
  .deep svg.dl .jade { stroke: #8CF4CF; stroke-width: 1.4; stroke-dasharray: 7 6; }
  .deep svg.dl .glacier { stroke: #9BCEFF; stroke-width: 1.7; stroke-dasharray: 0.1 5; stroke-linecap: round; }
  .deep svg.dl .pair { stroke: #FFF8E8; stroke-width: 1.2; stroke-dasharray: 3 5; opacity: 0.7; }
  .deep svg.dl .sp { fill: #FFF4D8; stroke: none; }
  .deep svg.dl .sp.dim { fill: #FFCF77; opacity: 0.9; }
  .deep svg.dl .dot { fill: #FFCF77; stroke: none; }
  .deep .lab { font-size: calc(16px * var(--k)); font-weight: 600; letter-spacing: 0.01em; white-space: nowrap; }
  .deep .lab.jade { color: #8CF4CF; } .deep .lab.glacier { color: #9BCEFF; } .deep .lab.pair { color: #FFF8E8; }
  .deep .sem .dw.jade { color: #8CF4CF; } .deep .sem .dw.glacier { color: #9BCEFF; }
  .deep .da { display: inline-flex; align-items: center; gap: 9px; font-size: calc(17px * var(--k)); font-weight: 600; padding: 6px 4px 9px; border-bottom: 1px solid rgba(255, 248, 232, 0.72); white-space: nowrap; }
  .deep .da.gold { color: #FFDA8C; border-bottom-color: rgba(255, 218, 140, 0.8); }
  .deep .da .ja { font-family: 'Shippori Mincho B1', serif; font-weight: 800; }
  .deep .da svg { width: 1em; height: 1em; stroke: currentColor; fill: none; stroke-width: 1.6; }
  .deep .lk { font-size: calc(17px * var(--k)); font-weight: 600; color: #FFDA8C; white-space: nowrap; display: inline-flex; align-items: center; gap: 8px; }
  .deep .lk .ja { font-family: 'Shippori Mincho B1', serif; font-weight: 800; font-size: 1.15em; }
  .deep .lk.plain { color: #FFF8E8; }
  .deep .ds { text-align: center; }
  .deep .ds .jp { font-family: 'Shippori Mincho B1', 'Noto Serif JP', serif; font-weight: 600; margin: 0; line-height: 1.45; pointer-events: auto; }
  .deep .ds .en { font-family: 'Noto Serif', serif; margin: 0; line-height: 1.4; color: #FFF8E8; opacity: 0.95; pointer-events: auto; }
  .deep .ds .reg { margin: 6px 0 0; font-size: 12.5px; letter-spacing: 0.08em; color: #CBDCEF; opacity: 0.85; font-style: italic; pointer-events: auto; }   /* (fix 2: the register of the sample, beside it, out of the drawing) */
  .deep .ds .pg { display: inline-flex; align-items: center; gap: 18px; font-size: 15px; font-weight: 600; color: #CBDCEF; }
  .deep .ds .pg button { font-size: 20px; padding: 2px 10px; color: #CBDCEF; min-width: 44px; min-height: 44px; }
  .deep .tabs { display: flex; gap: 22px; justify-content: center; }
  .deep .tabs button { font-size: calc(16px * var(--k)); font-weight: 600; color: #CBDCEF; padding: 4px 2px 8px; border-bottom: 2px solid transparent; }
  .deep .tabs button[aria-pressed='true'] { color: #FFDA8C; border-bottom-color: #FFDA8C; }
  .deep .row { display: grid; align-items: center; column-gap: calc(22px * var(--k)); }
  .deep .row .stk { display: flex; flex-direction: column; }
  .deep .row.on .dw { text-decoration: underline 2px #FFDA8C; text-underline-offset: 7px; }
  .deep .hd { display: flex; align-items: baseline; gap: calc(10px * var(--k)); white-space: nowrap; }
  .deep .hd .hl { font-size: calc(18px * var(--k)); font-weight: 600; }
  .deep .hd .hn { font-size: calc(15px * var(--k)); color: #CBDCEF; font-weight: 600; }
  .deep .mac .abs { position: absolute; }
  .deep .mac .fs3 { pointer-events: auto; position: absolute; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, #FFF8E8 30%, transparent) transparent; }
  .deep .mac .fs3.below { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 34px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 34px), transparent); }   /* (fix 2: more of the family below; the column scrolls) */
  .deep .mac .fs3 .fsend { position: absolute; left: 0; width: 1px; height: 1px; }
  .deep .mac .row.L { grid-template-columns: auto var(--sw, auto); }
  .deep .mac .row.L .stk { align-items: flex-end; text-align: right; }
  .deep .mac .row.L .gl { text-align: right; }
  .deep .mac .row.R { grid-template-columns: var(--sw, auto) auto; }
  .deep .mac .row.R .stk { align-items: flex-start; }
  .deep .mac .row .dr { font-size: calc(17px * var(--k)); }
  .deep .mac .row .dw { font-size: calc(30px * var(--k)); }
  .deep .mac .dh, .deep .mac .dc, .deep .mac .dtop { display: flex; flex-direction: column; align-items: center; transform: translateX(-50%); }
  .deep .mac .dh .dr { font-size: calc(19px * var(--k)); height: calc(52px * var(--k)); display: flex; align-items: flex-end; }
  .deep .mac .dh .dk { font-size: calc(91px * var(--k)); line-height: 1; margin-top: calc(8px * var(--k)); }
  .deep .mac .dh .dg, .deep .mac .dc .dg, .deep .mac .dtop .dg { font-size: calc(26px * var(--k)); margin-top: calc(16px * var(--k)); }
  .deep .mac .dc .dr { font-size: calc(22px * var(--k)); height: calc(40px * var(--k)); display: flex; align-items: flex-end; }
  .deep .mac .dc .dw { font-size: calc(111px * var(--k)); line-height: 1; margin-top: calc(10px * var(--k)); color: #FFDA8C; }
  .deep .mac .dtop .dk { font-size: calc(111px * var(--k)); line-height: 1; color: #FFDA8C; }
  .deep .mac .mid { transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; text-align: center; }
  .deep .mac .mid .ds .jp { font-size: calc(28px * var(--k)); }
  .deep .mac .mid .ds .en { font-size: calc(20px * var(--k)); margin-top: calc(18px * var(--k)); }
  .deep .mac .mid .ds .pg { margin-top: calc(20px * var(--k)); }
  .deep .mac .acts { display: flex; gap: calc(36px * var(--k)); justify-content: center; }
  .deep .mac .sems { display: flex; justify-content: center; gap: calc(150px * var(--k)); }
  .deep .mac .sem { display: flex; flex-direction: column; align-items: center; min-width: calc(150px * var(--k)); }
  .deep .mac .sem .dr { font-size: calc(18px * var(--k)); margin-top: calc(30px * var(--k)); }
  .deep .mac .sem .dw { font-size: calc(46px * var(--k)); }
  .deep .mac .sem .gl { margin-top: calc(6px * var(--k)); }
  .deep .mac .dsel { display: flex; flex-direction: column; align-items: center; }
  .deep .mac .dsel .dr { font-size: calc(23px * var(--k)); }
  .deep .mac .dsel .dw { font-size: calc(68px * var(--k)); }
  .deep .mac .dsel .dg { font-size: calc(26px * var(--k)); margin-top: calc(6px * var(--k)); }
  .deep .cmp { font-family: 'Shippori Mincho B1', 'Noto Serif JP', serif; font-weight: 600; display: inline-flex; gap: 0.8em; align-items: flex-end; white-space: nowrap; }
  .deep .cmp .rf ruby { ruby-position: over; }
  .deep .cmp .rf rt { font-family: 'Noto Serif JP', serif; font-weight: 500; font-size: 0.5em; letter-spacing: 0.08em; color: #CBDCEF; }
  .deep .cmp .ar { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-weight: 400; color: #CBDCEF; align-self: center; }
  .deep .cmp b { color: #FFDA8C; font-weight: inherit; }
  .deep .cmp rt b { color: #FFDA8C; }
  .deep .mac .cmp { font-size: calc(26px * var(--k)); }
  .deep .mac .hd .hk { font-family: 'Shippori Mincho B1', serif; font-weight: 800; font-size: calc(46px * var(--k)); line-height: 1; }
  .deep .mac .hd .hk.small { font-size: calc(30px * var(--k)); }
  .deep .mac .sub { font-size: calc(15px * var(--k)); color: #CBDCEF; font-weight: 600; white-space: nowrap; }
  .deep .pairtop { display: flex; align-items: center; gap: calc(28px * var(--k)); transform: translateX(-50%); }
  .deep .pairtop .one { display: flex; flex-direction: column; align-items: center; }
  .deep .pairtop .dw { font-size: calc(64px * var(--k)); }
  .deep .pairtop .dr { font-size: calc(19px * var(--k)); }
  .deep .pairtop .rel { display: flex; flex-direction: column; align-items: center; gap: 6px; max-width: calc(220px * var(--k)); text-align: center; }
  .deep .pairtop .rel .nt { font-family: 'Noto Serif', serif; font-style: italic; font-size: calc(16px * var(--k)); opacity: 0.9; white-space: normal; }
  /* (fix 1) the stream: the steps laid out down one scroll between the bars the app keeps (its trail, the docked street button, the level rail, the side seals, the tab bar) */
  .deep .ph { padding: 4px 10px 28px; box-sizing: border-box; display: flex; flex-direction: column; align-items: stretch; min-height: 0; }
  .deep .ph button { min-height: 44px; }
  .deep .ph .pc { display: flex; flex-direction: column; align-items: center; align-self: center; }
  .deep .ph .pc .dr { font-size: 15px; }
  .deep .ph .pc .dw { font-size: 54px; color: #FFDA8C; line-height: 1.05; }
  .deep .ph .pc .dg { font-size: 19px; margin-top: 2px; }
  .deep .ph .two { display: grid; grid-template-columns: 1fr 1fr; column-gap: 28px; }
  .deep .ph .two > * { min-width: 0; }
  .deep .ph .dh { display: flex; flex-direction: column; align-items: center; margin-top: 10px; }
  .deep .ph .dh .dr { font-size: 14px; }
  .deep .ph .dh .dk { font-size: 41px; line-height: 1.05; }
  .deep .ph .dh .dg { font-size: 16px; }
  .deep .ph .col { display: flex; flex-direction: column; align-items: stretch; margin-top: 18px; gap: 8px; }
  .deep .ph .col .row { display: flex; flex-direction: column; align-items: center; text-align: center; }
  .deep .ph .col .row .dr { font-size: 14px; }
  .deep .ph .col .row .dw { font-size: 24px; }
  .deep .ph .col .row .gl { font-size: 14px; }
  .deep .ph .col .lk { align-self: center; font-size: 14px; }
  .deep .ph .lk { min-height: 44px; flex-wrap: wrap; justify-content: center; align-content: center; row-gap: 0; line-height: 1.3; white-space: normal; text-align: center; }
  .deep .ph .sems { margin-top: 18px; }
  .deep .ph .sem { display: flex; flex-direction: column; align-items: center; text-align: center; padding-top: 6px; }
  .deep .ph .sem .lab { font-size: 14px; }
  .deep .ph .sem .dr { font-size: 14px; margin-top: 2px; }
  .deep .ph .sem .dw { font-size: 24px; }
  .deep .ph .sem .gl { font-size: 14px; }
  .deep .ph .acts { display: flex; justify-content: center; column-gap: 26px; margin-top: 12px; flex-wrap: wrap; }
  .deep .ph .da { font-size: 15px; border-bottom: 0; padding: 0 4px; min-height: 44px; }
  .deep .ph .ds { margin-top: 12px; }
  .deep .ph .ds .jp { font-size: 21px; }
  .deep .ph .ds .en { font-size: 16px; margin-top: 8px; }
  .deep .ph .ds .pg { margin-top: 2px; }
  .deep .ph .tabs { margin-top: 0; }
  .deep .ph .tabs button { font-size: 15px; display: inline-flex; align-items: center; padding: 0 4px; border-bottom-width: 2px; }
  .deep .ph .dsel { display: flex; flex-direction: column; align-items: center; margin-top: 12px; }
  .deep .ph .dsel .dr { font-size: 16px; }
  .deep .ph .dsel .dw { font-size: 48px; }
  .deep .ph .dsel .dg { font-size: 19px; margin-top: 2px; }
  .deep .ph .cmp { font-size: 21px; align-self: center; margin-top: 22px; margin-bottom: 8px; padding: 4px 0; }   /* (fix 2: a little more room about the change of sound) */
  .deep .ph .grp { display: flex; justify-content: center; column-gap: 22px; margin-top: 16px; flex-wrap: wrap; }
  .deep .ph .grp button { font-size: 15px; font-weight: 600; color: #CBDCEF; display: inline-flex; gap: 6px; align-items: center; padding: 0 2px; border-bottom: 2px solid transparent; }
  .deep .ph .grp button .ja { font-family: 'Shippori Mincho B1', serif; font-weight: 800; font-size: 16px; }
  .deep .ph .grp button[aria-pressed='true'] { color: #FFDA8C; border-bottom-color: #FFDA8C; }
  .deep .ph .grp button[aria-pressed='true']::before { content: '✓'; font-size: 13px; margin-right: 2px; }
  .deep .ph .rows { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding-left: 26px; }
  .deep .ph .rows .row { grid-template-columns: var(--sw, auto) 1fr; column-gap: 20px; }
  .deep .ph .rows .row .stk { align-items: flex-start; }
  .deep .ph .rows .row .dr { font-size: 14px; }
  .deep .ph .rows .row .dw { font-size: 23px; }
  .deep .ph .rows .row .gl { font-size: 14px; text-align: left; }
  .deep .ph.narrow .rows .row { display: flex; flex-direction: column; align-items: flex-start; }
  .deep .ph.narrow .rows .row .gl { margin-top: 1px; }
  .deep .ph .lk.end { align-self: center; margin-top: 10px; font-size: 15px; }
  .deep .ph .pair { display: flex; justify-content: center; align-items: baseline; gap: 10px; flex-wrap: wrap; font-size: 15px; margin-top: 12px; }
  .deep .ph .pair .dw { font-size: 20px; }
  .deep .ph .pair .nt { font-family: 'Noto Serif', serif; font-style: italic; opacity: 0.9; }
  .deep .ph .top3 { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; column-gap: 28px; }
  .deep .ph .top3 .dh { margin-top: 0; }
  .deep .ph .top3 .dh, .deep .ph .two > .dh { justify-self: center; min-width: 44px; padding-left: 6px; padding-right: 6px; }   /* (fix 2, the re-review's item 4: a head is as wide as its reading, its character and its meaning; the rest of its column is empty sky) */
  .deep .ph.wide .two.cols3 { grid-template-columns: 1fr var(--mid, 160px) 1fr; column-gap: 0; }
  .deep .ph .split { display: grid; grid-template-columns: 1fr 1fr; column-gap: 32px; align-items: start; margin-top: 4px; }
  .deep .ph .split > * { min-width: 0; display: flex; flex-direction: column; align-items: stretch; }
  .deep .dp.fwd { animation: deepIn 300ms cubic-bezier(0.2, 0.7, 0.2, 1); }
  @keyframes deepIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .deep, .deep .dp.fwd { transition: none; animation: none; } }
  `);

  // Shape evidence only. The app owns its record, answer, example and review.
  function skyWordPrint(S, W, v, wrap) {
    const st = W.star;
    if (!v || st?.wv !== v || W.lens !== 'star' || !st.ok || S.dead || S.paused) return null;
    const lay = v.lay, word = W.D.words[v.wi];
    if (!lay || !word || !(v.capA > .5) || lay.wi !== v.wi) return null;
    const letters = new Set();
    let origin = '';
    if (word[0] === lay.text && lay.glyphs.map(g => g.ch).join('') === lay.text) {
      for (const { k, ch } of lay.glyphs) {
        if (!(k >= 0) || W.D.kanji[k]?.[0] !== ch || !word[4]?.includes(k) ||
            !st.words[k]?.includes(v.wi)) continue;
        letters.add(ch);
        if (k === v.letter) origin = ch;
      }
    }
    const result = { term: word[0], reading: lay.rd?.whole || '', letters: [...letters], origin };
    // Do not extrapolate a moving caption or animate from a guessed instance.
    if (letters.size && !S.reduced && v.a === 1 && lay.W === S.W && lay.H === S.H && wrap) {
      const box = wrap.getBoundingClientRect();
      if (Math.round(box.width) === S.W && Math.round(box.height) === S.H)
        result.frame = { left: box.left, top: box.top, width: box.width, height: box.height,
          y: lay.wy, size: lay.G, glyphs: lay.glyphs.map(({ ch, x }) => ({ ch, x })) };
    }
    return result;
  }

  window.BunkiSkyWeb = function (api, opt) {
    const { S, wrap, ui } = api, W = api.W, L = TXT[opt.lang === 'ja' ? 'ja' : 'en'];
    if (typeof W.next === 'boolean') wrap.classList.add('hand-seals');   // (star7) the seventh engine's look turns the column into a page-edge index
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const web = W.web = { taken: new Set(), items: new Map(), leaving: [], lines: [], linesOut: [], caps: [], cur: null, trail: [], page: 0, walk: [], wsHits: [], pend: null };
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
      legend.textContent = ''; legendRows = []; if (kind === 'w' && (S.W < 720 || shortWide())) return;   /* (fix 2, the re-review's item 1: on a phone or a short wide screen the key gives its room to the words) */ const has = (k) => lines.some((l) => l.kind === k), rows = [];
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
    const deep = { stack: [], t0: -9, wheelAt: -9, sig: '', down: null, lines: null };   // (21 Dec) the steps of the deeper word view over an open word: see THE DEEPER WORD VIEW
    let reachSig = '', focused = null;
    const rdS = (i) => (W.rdS || W.rd)[i] || '';   // (round 2) the reading that is shown for a word: composed from the checked table where it can be, never the stored reading of an inflected form (sky-world.js readShown)
    const glossOf = (i) => (W.glossFix && W.glossFix[i]) || W.D.words[i][2] || '';   // (truth round) a word's meaning: the corrected one where the file has one (sky-stars.json gloss), as the open word and the ring show it
    /* (truth round) a kanji's readings and meaning as the line under it says them (W.kanjiSay, sky-world.js); where the file has no table, what each place printed before */
    const kRd = (k, old) => { const ks = W.kanjiSay && W.kanjiSay(k); return ks ? ks.rd : old; }, kGl = (k) => { const ks = W.kanjiSay && W.kanjiSay(k); return ks ? ks.gl1 : W.D.kanji[k][1] || ''; };
    const wordLabel = (i) => { const w = W.D.words[i], g = glossOf(i); return w[0] + (rdS(i) ? '、' + rdS(i) : '') + (g ? ': ' + g : ''); };
    function setReach(list, label) {
      const sig = label + '#' + list.map((x) => x.key).join('|'); if (sig === reachSig) return; const had = !!focused; if (focused && focused.blur) focused.blur(); reachSig = sig; focused = null; W.kbFocus = false; ring.style.opacity = '0'; reach.textContent = ''; reach.setAttribute('aria-label', label);   // (the entry that held the focus is told it has lost it: its button is about to be removed and would never say so itself)
      for (const x of list) { const b = el('button', '', x.label); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); x.act(); }); b.addEventListener('focus', () => { focused = x; W.kbFocus = true; if (x.focus) x.focus(); }); b.addEventListener('blur', () => { if (x.blur) x.blur(); if (focused === x) { focused = null; W.kbFocus = false; ring.style.opacity = '0'; } }); reach.append(b); }
      if (had && reach.firstChild) reach.firstChild.focus();
    }
    function refreshReach(force) {
      if (!W.ready) return;
      if (web.cur) { const order = { centre: 0, hub: 1, fam: 2, own: 2, sem: 3, homo: 4, kin: 5, ring: 5 }, its = [...web.items.values()].filter((it) => it.kind !== 'a' && it.kind !== 'l' && !(it.kind === 'x')).sort((a, b) => order[a.role] - order[b.role] || (a.delay - b.delay));
        setReach(its.map((it) => ({ key: it.key + ':' + it.role, label: it.kind === 'w' ? wordLabel(it.id) : it.kind === 'k' ? W.D.kanji[it.id][0] + (kGl(it.id) ? ': ' + kGl(it.id) : '') : it.kind === 'g' ? it.text : it.kind === 'r' ? it.text + ': ' + L.seeFamily : it.text + (W.D.parts[it.id] ? ': ' + (W.D.parts[it.id][2] || W.D.parts[it.id][1] || '') : ''), act: () => web.tap({ t: 'i', item: it }), pos: () => (web.items.get(it.key) === it && it.born ? { x: it.x.x, y: it.y.x, w: it.w || it.s.x, h: it.s.x * 1.24 } : null) })), L.reach); return; }
      if (focused && !force) return;   // the list never changes under the focus (letting a family go is the one exception: the focus moves to the nearest word)
      if (W.tgt && W.tgt.ov > 0.5 && W.lens === 'mean' && W.mOrder) {   // the radical groups from above: each realm is a place to come down; each group that carries a sign is a door to its whole family. The wheel turns to bring the one in focus to the top, where its name always shows
        const mo = W.mOrder, fresh = (b) => (b && b.f >= S.frame - 1 ? b : null), list = mo.realms.filter((rm) => rm.th0 != null).map((rm) => ({ key: 'realm' + rm.i, label: L.sayDown(rm.mark + ' ' + rm.name), act: () => { const g0 = mo.live.find((g) => g.realm === rm.i); W.cam.aTo = g0 ? g0.mid : rm.th0; W.setOver(false); }, focus: () => { W.cam.aTo = rm.mid; }, pos: () => fresh(rm.box) }));
        for (const g of mo.groups) if (g.big && g.words.length && !g.none) list.push({ key: 'grp' + g.i, label: L.sayFamily(g.label + ' ' + g.name, g.chars.length), act: () => web.openFamily(g.i), focus: () => { W.cam.aTo = g.mid; W.overFocus = g.i; }, blur: () => { if (W.overFocus === g.i) W.overFocus = -1; }, pos: () => fresh(g.box) });
        setReach(list, L.reachOver); return; }
      if (W.tgt && W.tgt.ov > 0.5) { setReach(W.sectors().filter((s) => s.name !== '…').map((s) => ({ key: 'sec' + s.name, label: L.sayDown(s.name + (s.sub ? ' ' + s.sub : '')), act: () => { W.cam.aTo = s.th; W.setOver(false); }, pos: () => null })), L.reachOver); return; }
      if (W.lens === 'star' && W.star && W.star.ok && W.star.wv) { const st = W.star, list = [], seen = new Set();   // (star6) a word is open: its kanji, then the words beside it
        for (const h of st.vHits) { if (h.t === 'vv') continue; const key = h.t + h.i; if (seen.has(key)) continue; seen.add(key); const k = h.t === 'vk' ? W.D.kanji[h.i] : null;
          list.push({ key, label: k ? L.sayStar(k[0], kGl(h.i), (st.words[h.i] || []).length) : wordLabel(h.i), act: () => web.tap({ t: h.t, i: h.i, letter: h.letter }), pos: () => { const q = st.vHits.find((z) => z.t === h.t && z.i === h.i); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } }); }
        setReach(list, L.reach); return; }
      if (W.lens === 'star' && W.star && W.star.ok) { const st = W.star, list = [];   // among the stars: the words of the touched star, then the largest stars in view, then the constellations named in view
        for (const h of (st.aHits || [])) { const c = st.cons[h.ci]; list.push({ key: 'sa' + h.ci, label: L.sayFamily((c.sign || c.label) + ' ' + c.name, c.cnt), act: () => web.tap({ t: 'sa', i: h.ci }), pos: () => { const q = st.aHits.find((z) => z.ci === h.ci); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } }); }   // (the door in the leading family's title)
        for (const h of st.wHits.slice(0, 40)) list.push({ key: 'sw' + h.wi, label: wordLabel(h.wi), act: () => web.tap({ t: 'sw', i: h.wi, k: h.k }), pos: () => { const q = st.wHits.find((z) => z.wi === h.wi); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } });
        for (const k of st.hits.slice().sort((a, b) => st.cs[b] - st.cs[a]).slice(0, 14)) list.push({ key: 's' + k, label: L.sayStar(W.D.kanji[k][0], kGl(k), (st.words[k] || []).length), act: () => web.tap({ t: 's', i: k }), pos: () => (st.ss[k] > 0 ? { x: st.sx[k], y: st.sy[k], w: Math.max(14, st.cs[k]) * 1.1, h: Math.max(14, st.cs[k]) * 1.24 } : null) });
        for (const h of st.nHits.slice(0, 10)) { const c = st.cons[h.ci]; list.push({ key: 'sc' + h.ci, label: L.sayFamily((c.sign || c.label) + ' ' + c.name, c.cnt), act: () => W.starFrame(h.ci), pos: () => { const q = st.nHits.find((z) => z.ci === h.ci); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } }); }
        if (W.river && W.river.ok) for (const h of W.river.hits.slice().sort((a, b) => b.h - a.h).slice(0, 8)) { const w = W.river.w[h.i]; list.push({ key: 'kw' + h.i, label: w[0] + (w[1] ? ', ' + w[1] : ''), act: () => web.tap({ t: 'kw', i: h.i }), pos: () => { const q = W.river.hits.find((z) => z.i === h.i); return q ? { x: q.x, y: q.y, w: q.w, h: q.h } : null; } }); }   // and the largest words of the river of kana that are written in view
        setReach(list, L.reach); return; }
      const top = W.hits.slice().sort((a, b) => W.vis[b * 5 + 2] - W.vis[a * 5 + 2]).slice(0, 14);
      const list = top.map((i) => ({ key: 'w' + i, label: wordLabel(i), act: () => open('w', i), pos: () => (W.visAt[i] >= S.frame - 1 ? { x: W.vis[i * 5], y: W.vis[i * 5 + 1], w: W.vis[i * 5 + 4], h: W.vis[i * 5 + 2] * 1.3 } : null) }));
      if (W.lens === 'mean' && W.mOrder && W.sHits) for (const h of W.sHits) { if (h.gi == null || !h.on || !h.big || h.nd || list.some((x) => x.key === 'sign' + h.gi)) continue; const g = W.mOrder.groups[h.gi];   // the names of the radical groups on the horizon: each a door to its whole family
        list.push({ key: 'sign' + g.i, label: L.sayFamily(g.label + ' ' + g.name, g.chars.length), act: () => open('r', g.i), focus: () => { W.signFocus = g.i; }, blur: () => { if (W.signFocus === g.i) W.signFocus = -1; }, pos: () => { const q = W.sHits.find((z) => z.gi === g.i); return q ? { x: q.x, y: q.y + q.b / 2, w: q.w, h: q.s * 1.5 + q.b } : null; } }); }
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
    /* a word of the river of kana: the word and what it means (its reading is the word itself) */
    const kanaLine = (i) => { const w = W.river && W.river.w[i]; return w ? w[0] + (w[1] ? '　' + w[1] : '') + '　·　' + (opt.lang === 'ja' ? '天の川 · 仮名で書く言葉' : 'the river of kana · written in kana only') : ''; };
    /* (round 2) the foot line of an open word says what is true of THIS word: which kanji can be gone to and where their names stand ("touch 沸 or 騰 at the sides to go to that kanji"),
     * that another word opens when there is one beside it, and the way back. A click on the large word itself does nothing, so the line no longer says "touch one of its kanji". */
    const wordFootOf = (v) => { const st = W.star, gs = v.lay.groups.filter((g) => st.con[g.k] >= 0), ks = gs.map((g) => g.ch), where = gs.some((g) => g.slot === 'N') ? 'under' : gs.some((g) => g.up) ? 'around' : gs.length > 1 ? 'sides' : 'side';
      const line = L.wordFoot(ks, where, v.lay.groups.some((g) => g.rows.length > 0), coarse);
      if (!hand) return line;
      // The way back stays in view even when the list of kanji needs more than two lines.
      const cut = line.lastIndexOf('　・　');
      return cut < 0 ? line : line.slice(cut + 3) + '　・　' + line.slice(0, cut); };
    function margin() {
      const over = S.view ? S.view.over : 0, above = W.tgt && W.tgt.ov > 0.5, wide = S.W >= 720; let text = '', cls = '';
      const page = W.nightChart?.enteringWords || W.nightChart?.fanned;
      { const on = !page && !web.cur && W.lens === 'star' && W.star && W.star.ok && W.star.sel >= 0 && W.star.fzS < 0.25; if (skey.classList.contains('on') !== on) skey.classList.toggle('on', on); if (S.look !== skeyLook) keyWords(); }
      if (web.cur || page) text = '';
      else if (W.lens === 'star' && W.star && W.star.ok) { const st = W.star; if (st.kk > 0.9 && W.fonts && st.fzS < 0.25) {   // the stars: one short line that says what a touch does, until he has touched a star in this visit; with a star touched, what its lines are; with a line touched, what that word is made of
          if (st.wv) { text = wordFootOf(st.wv); cls = 'line'; }   /* (star6) a word is open: the word itself is told in the middle of the view; the foot says what a touch does from here (round 2: it names the kanji and says where their names stand, because the large word itself is no door) */
          else if (st.sel >= 0 && st.why >= 0) { text = whyLine(st.why); cls = 'line'; } else if (st.sel >= 0) { const cn = W.starCount(); text = L.starLit(W.D.kanji[st.sel][0], cn[0], cn[1], cn[2]); cls = 'line'; } else if (st.word >= 0) { text = whyLine(st.word); cls = 'line'; } else if (W.river && W.river.sel >= 0) { text = kanaLine(W.river.sel); cls = 'line'; } else if (!starSeen && !hinted) {   /* (the line that says how to move leaves at his first drag, scroll, key or touch and does not come back in this visit: he has acted) */ text = hand && W.hintStar ? W.hintStar(opt.lang, coarse) : coarse ? L.hintStarTouch : W.hintStar ? W.hintStar(opt.lang === 'ja' ? 'ja' : 'en') : L.hintStar; cls = hand && W.namedHint ? 'line star named' : 'line'; if (!wide && cls === 'line') text = text.split('　・　').join('\n'); } } }
      else if (above) { if (over > 0.84) { text = (coarse || !wide ? L.hintOverTouch : L.hintOver) + (W.lens === 'mean' ? ' ' + L.overNames : '') + (wide ? ' ' + L.overLegend : ''); cls = 'top'; } }
      else if (over < 0.12 && W.fieldAlpha && W.fieldAlpha() > 0.9 && S.view.fwd[1] > -0.2 && S.view.fwd[1] < 0.05 && Math.abs(S.view.eye[1]) < 130) {   // only while the paper margin is what lies at the foot of the view
        /* from the first moment: what the order is and which words are his; until the first touch, also how to move */
        let line = GLYPH[W.lens] + '　' + W.lensCaption(W.lens).replace(/^.[：:]\s*/, ''); if (wide) { if (W.lens === 'mean' && S.W >= 1500) line += '　・　' + L.headLegend; line += '　・　' + L.ownLegend; if (web.walk.length > 1) line += '　・　' + L.pathLegend; }
        if (!hinted) { text = wide ? HINT + '\n' + line : HINT; } else { text = line; cls = 'line'; }
      }
      if (hand && text && cls === 'line' && skey.classList.contains('on') &&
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
        text = text.replace(/　・　/g, '\n').replace(/　/g, ' ') + '\n' +
          skeyT.map(node => node.nodeValue.replace(/　/g, ' ')).join('\n');
      }
      const key = cls + '|' + text; if (key === marginKey) return; marginKey = key;
      if (text) {
        if (hand && hint.hasAttribute('tabindex')) hint.scrollTop = 0;
        if (hand && cls === 'line star named' && W.namedBase) {
          const action = el('span', 'action'), ch = W.D.kanji[W.star.guideK]?.[0];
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
        hint.className = 'hint on' + (cls ? ' ' + cls : '') + (W.lens === 'star' && cls === 'line' ? ' star' : '') + (cls === 'line' && text.includes('\n') ? ' rows' : '');
      } else hint.classList.remove('on');
    }
    /* (builder 4) the key: while a kanji is touched, one small note at the foot says what the two kinds of line are. No other kind of line is drawn among the stars. */
    const skey = el('div', 'skey'), skeyT = L.starKey.map((t, q) => { const row = el('div', ''), tx = document.createTextNode(t); row.append(el('i', q ? 'g' : ''), tx); skey.append(row); return tx; }); ui.append(skey);
    /* (star6) the key names each line by the colour this look draws it in (S.say, from LINE_SAY in sky.js): the words before the colon are the look's, the rest is the line's own */
    let skeyLook = ''; const keyWords = () => { skeyLook = S.look; const say = S.say || {}; L.starKey.forEach((t, q) => { const nm = q ? say.mark : say.cord, cut = t.search(/[:：]/); skeyT[q].nodeValue = nm && cut > 0 ? nm[L === TXT.ja ? 1 : 0] + t.slice(cut) : t; }); };
    /* (builder 4) a word touched a second time where it floats among the stars (one of his own, or a word of the touched kanji that has no partner to fly to): a small card beside it with its reading, its
     * meaning (the corrected gloss where the file has one), the true line of what it is made of, a sentence of his own reading if the context holds one, and the door to its full page. Nothing is dimmed. */
    const wcard = el('div', 'wcard'); ui.append(wcard); let wcardWi = -1;
    function showWordCard(wi) { const w = W.D.words[wi], line = whyLine(wi), cut = line.indexOf('　·　'), gl = (W.glossFix && W.glossFix[wi]) || w[2] || '';
      wcard.textContent = ''; const head = el('div', 'hd'); head.append(el('b', '', w[0]), el('span', 'rd', rdS(wi))); wcard.append(head); if (gl) wcard.append(el('div', 'gl', gl)); if (cut >= 0) wcard.append(el('div', 'mk', line.slice(cut + 3)));
      sentenceBlock(wcard, wi); const row = el('div'); row.style.cssText = 'display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;'; if (canOpen('w', wi)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('w', wi); }); row.append(b); } const lw = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →'); lw.type = 'button'; lw.addEventListener('click', (e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { text: w[0] } })); }); row.append(lw); wcard.append(row);
      wcardWi = wi; wcard.classList.add('on'); say.textContent = line; }
    function hideWordCard() { if (wcardWi < 0) return; wcardWi = -1; wcard.classList.remove('on'); }
    function placeWordCard() { if (wcardWi < 0) return; const st = W.star, h = st.fHits.find((z) => z.wi === wcardWi) || st.wHits.find((z) => z.wi === wcardWi); if (!h || (st.word !== wcardWi && st.why !== wcardWi) || web.cur) { hideWordCard(); return; }
      const cw = wcard.offsetWidth, ch = wcard.offsetHeight, thin = S.W < 720, right = h.x + h.w / 2 + 18 + cw < S.W - 70, x = thin ? clamp(h.x - cw / 2, 8, S.W - cw - 8) : right ? h.x + h.w / 2 + 18 : h.x - h.w / 2 - 18 - cw, y = thin ? Math.min(h.y + h.h / 2 + 14, S.H - S.foot - ch - 50) : clamp(h.y - ch / 2, 70, S.H - S.foot - ch - 60);
      wcard.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
    /* (star6) THE WORD'S OWN VIEW, the part that is type outside the canvas. When a word opens (W.onWordView, called by wordOpen in sky-world.js) one block is set under it: its meaning (the
     * corrected one where the file has one), its level, the line that says how it is made exactly as whyLine gives it, a sentence of his own reading where the context holds one, and the
     * small door to the app's page. It comes in and leaves on the view's own clock (see web.after); its box is told to the world (v.cap), which lays the ground of ink under it. */
    const wvNodes = new Map();
    W.onWordView = (wi) => { const st = W.star, v = st.wv; if (!v) return; const w = W.D.words[wi], line = whyLine(wi), cut = line.indexOf('　·　'), gl = (W.glossFix && W.glossFix[wi]) || w[2] || '', node = el('div', 'cap wvcap');
      if (gl) node.append(el('div', 'gl', gl));
      const mk = el('div', 'mk'); if (w[3]) mk.append(el('span', 'tag', 'N' + w[3])); if (cut >= 0) mk.append(document.createTextNode(line.slice(cut + 3))); if (mk.firstChild) node.append(mk);   // (truth round: a word with no level carries no tag at all, where a boxed "no level" stood; a word with neither a level nor a line of how it is made has no such line)
      sentenceBlock(node, wi);
      const actRow = el('div'); actRow.style.cssText = 'display:inline-flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;';
      if (canOpen('w', wi)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('w', wi); }); actRow.append(b); }
      const lwBtn = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →');
      lwBtn.type = 'button';
      if (hand) v.inside = lwBtn;
      lwBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (!hand) {
          window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { text: w[0] } }));
          return;
        }
        const skyWord = skyWordPrint(S, W, v, wrap);
        if (!skyWord || v.inside !== lwBtn || lwBtn.disabled || !lwBtn.isConnected) return;
        lwBtn.dispatchEvent(new CustomEvent('bunki:sky-dive', {
          bubbles: true, composed: true, detail: { text: w[0], skyWord },
        }));
      });
      actRow.append(lwBtn);
      node.append(actRow);
      node.style.opacity = '0'; node.style.visibility = 'hidden'; ui.insertBefore(node, reach); wvNodes.set(v, node); hideWordCard(); hinted = true; starSeen = true; say.textContent = wordLabel(wi) + (cut >= 0 ? '　·　' + line.slice(cut + 3) : ''); };   // (said aloud: the word, the reading the engine keeps (none where it has blanked it), its meaning, how it is made)
    function placeWordView() { const st = W.star;
      for (const [v, node] of wvNodes) { const cur = v === st.wv; if (!cur && v !== st.wvOut) { node.remove(); wvNodes.delete(v); continue; }
        const lay = v.lay, a = (1 - smooth(0, 0.5, st.fzS)) * (W.lens === 'star' ? clamp(st.kk, 0, 1) : 0) * (cur ? smooth(0.45, 0.98, v.a) : Math.min(v.capA || 0, v.a)); if (cur) v.capA = a;   // (it goes with the word: away in the farthest view, and in another order of the sky)
        const sc = lay.capS || 1; if (v.capW !== lay.capW || v.capX !== lay.cx || v.capY !== lay.capY) { v.capW = lay.capW; v.capX = lay.cx; v.capY = lay.capY; node.style.width = (lay.capW / sc).toFixed(1) + 'px'; node.style.transform = 'translate(' + (lay.cx - lay.capW / 2).toFixed(1) + 'px,' + lay.capY.toFixed(1) + 'px)' + (sc < 1 ? ' scale(' + sc.toFixed(3) + ')' : ''); v.cap = null; }
        if (!v.cap || S.frame % 20 === 7) { let w = 0; const rg = document.createRange(); for (const c of node.children) { rg.selectNodeContents(c); for (const q of rg.getClientRects()) w = Math.max(w, q.width); } w = Math.ceil(w); const h = Math.ceil(node.offsetHeight * sc); if (!v.cap || v.cap.w !== w || v.cap.h !== h) v.cap = { w, h }; }   // (its box: as wide as its widest line of type, as it stands on the screen)   // (looked at again a few times a second: the sentence can be changed for the next one)
        node.style.opacity = a.toFixed(3); node.style.visibility = a < 0.04 ? 'hidden' : 'visible'; node.style.pointerEvents = cur && a > 0.5 ? '' : 'none'; if (!cur) for (const b of node.querySelectorAll('button')) b.disabled = true; } }
    /* seals on the right edge: the orders of the sky, the view from above, the way back to the front */
    const tools = el('div', 'tools'); ui.append(tools);
    const NM = L.sealName || {}; let nameT = 0;
    const nameShow = (ms) => { tools.classList.add('named'); clearTimeout(nameT); nameT = setTimeout(() => tools.classList.remove('named'), ms); };   // (a narrow view: the names stay this long, see the style)
    const nameRoom = () => { if (wrap.classList.contains('hand-seals')) { tools.dataset.room = '0'; return; } let w = 0; for (const n of tools.querySelectorAll('.nm')) if (n.parentNode && !n.parentNode.hidden) w = Math.max(w, n.offsetWidth); tools.dataset.room = w ? String(Math.round(w * 0.55) + 6) : '0'; };   // (how much room is kept for the names beside the seals: a little over half the longest, since writing already thins out toward the column, see S.toolsBox and S.mask; the full width took five written kanji from the family at the right; in the seventh engine's index the names sit under their own glyph, so no room is kept beside the column)
    const sealName = (b, name) => { if (!b || !name) return; let n = b.querySelector('.nm'); if (!n) { n = el('span', 'nm', ''); n.setAttribute('aria-hidden', 'true'); b.append(n); } if (n.textContent !== name) { n.textContent = name; nameRoom(); } };
    const seal = (glyph, tip, fn, name) => { const b = el('button', '', glyph); b.type = 'button'; b.dataset.tip = tip; b.setAttribute('aria-label', tip); b.addEventListener('click', (e) => { e.stopPropagation(); nameShow(4200); fn(); }); tools.append(b); sealName(b, name); return b; };
    const lensBtn = {}; if (W.setLens) { lensBtn.star = seal('星', L.lensStar, () => W.setLens('star'), NM.star); lensBtn.star.hidden = true; lensBtn.form = seal('形', L.lensForm, () => W.setLens('form'), NM.form); lensBtn.sound = seal('音', L.lensSound, () => W.setLens('sound'), NM.sound); lensBtn.mean = seal('部', L.lensMean, () => W.setLens('mean'), NM.mean); lensBtn.read = seal('読', L.lensRead, () => W.setLens('read'), NM.read); (lensBtn[W.lens] || lensBtn.form).setAttribute('aria-pressed', 'true'); lensBtn.sound.hidden = true; lensBtn.mean.hidden = true; lensBtn.read.hidden = true; tools.append(el('div', 'gap')); }
    W.lensCaption = (name) => ({ star: L.lensStar, form: L.lensForm, sound: L.lensSound, read: L.lensRead, mean: L.lensMean })[name] || '';
    W.hubLines = (name) => (name === 'mean' ? L.hubMean : null);   // the same caption in two short lines, for the hub of the chart
    const overBtn = W.setOver ? seal('俯', L.over, () => W.setOver(W.lens === 'star' && W.star && W.star.ok ? !W.star.far : !(W.tgt.ov > 0.5)), NM.over) : null;
    seal('表', opt.lang === 'ja' ? '漢字一覧表 — 学年・漢検・部首・SRS' : 'Kanji Poster — grades, Kanken, radicals & SRS', () => window.dispatchEvent(new CustomEvent('bunki:open-poster')), opt.lang === 'ja' ? 'いちらん' : 'poster');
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
    W.onOver = (on) => { if (overBtn) { const inStar = W.lens === 'star' && W.star && W.star.ok; overBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); overBtn.dataset.tip = inStar ? (on ? L.starNear : L.starFar) : on ? L.down : L.over; overBtn.setAttribute('aria-label', overBtn.dataset.tip); sealName(overBtn, inStar ? (on ? NM.near : NM.far) : on ? NM.down : NM.over); } };
    let gramBtn = null; W.onContext = () => { if (!gramBtn && W.gram && W.gram.length) { gramBtn = seal('文', L.gram, () => W.lookUp(), NM.gram); tools.insertBefore(gramBtn, overBtn); gramBtn.hidden = W.lens === 'star'; } };   // (the grammar stands in the sky of the other orders; among the stars its seal is put away)
    if (W.gram && W.gram.length) W.onContext();
    W.onLens = (name) => { for (const k of Object.keys(lensBtn)) lensBtn[k].setAttribute('aria-pressed', k === name ? 'true' : 'false'); if (gramBtn) gramBtn.hidden = name === 'star'; if (W.onOver && W.tgt) W.onOver(name === 'star' ? !!(W.star && W.star.far) : W.tgt.ov > 0.5); if (!web.cur) drawTrail(); reachSig = ''; };
    W.onStar = () => { if (!web.cur) drawTrail(); reachSig = ''; if (tip) { tip.style.opacity = '0'; tipOn = null; }   /* (builder 4: the note under the pointer leaves the moment a star is touched) */ if (W.star.sel >= 0) { starSeen = true; const k = W.D.kanji[W.star.sel]; say.textContent = L.sayStar(k[0], kGl(W.star.sel), (W.star.words[W.star.sel] || []).length); hinted = true; } };
    W.lensReady = (name) => { if (lensBtn[name]) lensBtn[name].hidden = false; nameRoom(); };
    nameShow(7000); nameRoom(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(nameRoom).catch(() => {});
    if (hand) {
      tools.setAttribute('role', 'group');
      tools.setAttribute('aria-label', opt.lang === 'ja' ? '空の表示と移動' : 'Sky views and navigation');
      const buttons = () => [...tools.querySelectorAll('button:not([hidden]):enabled')];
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

    /* ---------------------------------------------------------------- (19 Dec) THE SEARCH INSIDE THE SKY
     * John, 19 Dec 22:22 JST: "a search button inside the universe. I should be able to type any word into a search bar and it live navigate to the correlating word or section in the living sky."
     * One seal (探) or "/" opens a field at the top of the sky. As he types, the matches change: a kanji, a word as written, its reading in kana or in romaji, its meaning in English, a radical
     * by its form or its name ("mouth", 口, 氵), a part. When he stops typing on a sure match, the eye already flies there behind the field; choosing a match (Enter, a click) flies the eye
     * through the sky to it and lands it in the middle: a kanji as its star with its words lit, a word in its own view, a radical or a part as its whole family. Escape, or an empty field, leaves
     * the sky where it is. The app's own search page (#ginga-search) is left as it is. */
    const find = el('div', 'sfind'); find.hidden = true; find.setAttribute('role', 'search');
    const fin = el('input'); fin.type = 'search'; fin.placeholder = L.findPh; fin.setAttribute('aria-label', L.findTip); fin.autocomplete = 'off'; fin.spellcheck = false; fin.setAttribute('enterkeyhint', 'go'); fin.setAttribute('autocapitalize', 'off');
    const fres = el('div', 'sres'); fres.setAttribute('role', 'listbox'); fres.setAttribute('aria-label', L.findTip); find.append(fin, fres); ui.append(find);
    for (const t of ['pointerdown', 'pointerup', 'wheel', 'click']) find.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    const findBtn = seal('探', L.findTip, () => (find.hidden ? findOpen() : findClose()), NM.find); tools.insertBefore(findBtn, tools.firstChild); nameRoom();
    let fList = [], fSel = 0, fPeek = '', fPeekT = 0, fIdx = null;
    const HIRA = (t) => String(t || '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    const KR = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゔ: 'vu', ゎ: 'wa' };
    function romaji(kana) { const t = Array.from(HIRA(kana).replace(/[.\-・]/g, '')); let out = '', dbl = false;
      for (let i = 0; i < t.length; i += 1) { const c = t[i]; if (c === 'っ') { dbl = true; continue; } if (c === 'ー') { out += out.slice(-1); continue; } let r = KR[c]; if (!r) continue; const sm = { ゃ: 'a', ゅ: 'u', ょ: 'o' }[t[i + 1]];
        if (sm && r.length > 1 && r.endsWith('i')) { const st = r.slice(0, -1); r = (/(sh|ch|j)$/.test(st) ? st : st + 'y') + sm; i += 1; } if (dbl) { r = (r.startsWith('ch') ? 't' : r[0]) + r; dbl = false; } out += r; }
      return out; }
    /* a reading in letters, loosely: shi = si, chi = ti, tsu = tu, fu = hu, ji = zi, sha = sya, cha = tya, ja = zya (kyo and ko stay apart), a long vowel written once or twice or with a macron, m before b and p = n */
    const canon = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '').replace(/sh(?=[auo])/g, 'sy').replace(/sh/g, 's').replace(/ch(?=[auo])/g, 'ty').replace(/ch/g, 't').replace(/j(?=[auo])/g, 'zy').replace(/j/g, 'z').replace(/ts/g, 't').replace(/f/g, 'h').replace(/m(?=[bp])/g, 'n').replace(/ou/g, 'o').replace(/([aeiou])\1/g, '$1');
    const words = (t) => String(t || '').toLowerCase().split(/[^a-z0-9']+/).filter(Boolean);
    function findIndex() { if (fIdx) return fIdx; const D = W.D, ro = W.radicalOrder(), st = W.star;
      const bare = (t) => String(t || '').toLowerCase().replace(/^(a|an|the|to)\s+/, '');
      const wd = D.words.map((w, i) => { const g = bare(glossOf(i)), r = HIRA(rdS(i) || w[1] || ''); return { i, w: w[0], r, c: canon(romaji(r)), g, gw: words(g), lv: w[3] || 0, hid: !!(st && st.hid && st.hid.has(i)) }; });
      const kj = D.kanji.map((k, i) => { const ks = W.kanjiSay ? W.kanjiSay(i) : null, gl = String((ks && ks.gl) || k[1] || '').toLowerCase(), rs = k[2].concat(k[3]).map((x) => HIRA(String(x).replace(/[.\-]/g, ''))).filter(Boolean); return { i, ch: k[0], g: gl, gw: words(gl), rs, cs: rs.map((x) => canon(romaji(x))), n: (W.fam[i] || []).length }; });
      const rd = ro.groups.filter((g) => !g.none && g.chars.length).map((g) => { const forms = new Set([g.key, g.ch, ...String(g.label || '').split(/\s+/), ...(g.formIds || []).map((p) => D.parts[p][0]), g.also].filter(Boolean)); const names = [g.name, g.gloss].filter(Boolean).map((x) => String(x).toLowerCase()), ja = [g.nameJa, g.hintJa].filter(Boolean).map(HIRA); return { gi: g.i, g, forms, names, nw: names.flatMap(words), ja, jc: ja.map((x) => canon(romaji(x))) }; });
      const rForms = new Set(rd.flatMap((x) => [...x.forms])), pt = []; D.parts.forEach((p, i) => { if (rForms.has(p[0]) || (p[3] >= 0 && p[3] < D.kanji.length) || !partKanji || (partKanji[i] || []).length < 2) return; const nm = [p[1], p[2]].filter(Boolean).map((x) => String(x).toLowerCase()); pt.push({ p: i, ch: p[0], nm, nw: nm.flatMap(words) }); });
      fIdx = { wd, kj, rd, pt }; return fIdx; }
    /* how well one text answers the query: exact, then from its start, then a whole word of it, then anywhere */
    const fit = (t, q, ex, pre, inw, any) => (!t || !q ? 0 : t === q ? ex : t.startsWith(q) ? pre - Math.min(9, t.length - q.length) * 0.5 : inw && inw.includes(q) ? pre - 6 : any && q.length >= 2 && t.includes(q) ? any : 0);
    function findMatch(raw) { const q0 = String(raw || '').trim(); if (!q0) return []; const X = findIndex(), q = q0.toLowerCase(), qh = HIRA(q0), latin = /^[a-z\s'\-āīūēōâîûêô]+$/i.test(q0), qc = latin ? canon(q0) : '', out = [], cjk = HAN.test(q0);
      for (const r of X.rd) { let s = Math.max(r.forms.has(q0) ? 112 : 0, ...r.names.map((t) => fit(t, q, 104, 74, r.nw, 0)), ...r.ja.map((t) => fit(t, qh, 96, 66, null, 0)), latin && qc.length >= 3 ? Math.max(...r.jc.map((t) => fit(t, qc, 90, 58, null, 0))) : 0); if (s) out.push({ t: 'r', id: r.gi, s: s + Math.min(4, r.g.chars.length / 20) }); }
      for (const k of X.kj) { let s = Math.max(k.ch === q0 ? 110 : 0, latin ? fit(k.g, q, 86, 60, k.gw, 30) : 0, ...k.rs.map((t) => fit(t, qh, 84, 50, null, 0)), latin && qc ? Math.max(0, ...k.cs.map((t) => fit(t, qc, 82, 48, null, 0))) : 0); if (s) out.push({ t: 'k', id: k.i, s: s + Math.min(5, k.n / 12) }); }
      for (const w of X.wd) { if (w.hid) continue; let s = Math.max(fit(w.w, q0, 108, 72, null, cjk ? 40 : 0), fit(w.r, qh, 94, 64, null, 0), latin && qc ? fit(w.c, qc, 92, 62, null, 0) : 0, latin ? fit(w.g, q, 88, 70, w.gw, 34) : 0); if (s) out.push({ t: 'w', id: w.i, s: s + w.lv * 0.9 - Math.min(4, Array.from(w.w).length * 0.4) }); }
      for (const p of X.pt) { let s = Math.max(p.ch === q0 ? 100 : 0, ...p.nm.map((t) => fit(t, q, 78, 52, p.nw, 0))); if (s) out.push({ t: 'p', id: p.p, s }); }
      out.sort((a, b) => b.s - a.s); return out.slice(0, 40); }
    function findRow(m) { const D = W.D, b = el('button', ''); b.type = 'button'; b.setAttribute('role', 'option'); let g = '', rd = '', gl = '', tag = '';
      if (m.t === 'w') { g = D.words[m.id][0]; rd = rdS(m.id); gl = glossOf(m.id); tag = L.kind.w + (D.words[m.id][3] ? ' N' + D.words[m.id][3] : ''); }
      else if (m.t === 'k') { g = D.kanji[m.id][0]; rd = kRd(m.id, [D.kanji[m.id][2].slice(0, 2).join('・'), D.kanji[m.id][3].slice(0, 1).join('・')].filter(Boolean).join('　')); gl = kGl(m.id); tag = L.kind.k; }
      else if (m.t === 'r') { const gg = W.radicalOrder().groups[m.id]; g = gg.label; rd = gg.nameJa || ''; gl = (opt.lang === 'ja' ? gg.hintJa : gg.gloss || gg.name) || ''; tag = L.kind.r + ' · ' + L.famChars(gg.chars.length); }
      else { const p = D.parts[m.id]; g = p[0]; rd = p[1] || ''; gl = p[2] || ''; tag = L.kind.p + ' · ' + L.famChars((partKanji[m.id] || []).length); }
      b.append(el('b', '', g), el('span', 'rd', rd), el('span', 'gl', gl), el('span', 'tag', tag)); b.setAttribute('aria-label', [g, rd, gl, tag].filter(Boolean).join('、'));
      b.addEventListener('click', (e) => { e.stopPropagation(); findGo(m); }); return b; }
    function findShow() { fres.textContent = ''; fList.slice(0, 8).forEach((m, q) => { const b = findRow(m); b.setAttribute('aria-selected', q === fSel ? 'true' : 'false'); b.id = 'sfind-' + q; fres.append(b); });
      if (fin.value.trim() && !fList.length) fres.append(el('div', 'snone', L.findNone)); fin.setAttribute('aria-activedescendant', fList.length ? 'sfind-' + fSel : ''); }
    function findInput() { fList = findMatch(fin.value); fSel = 0; findShow(); clearTimeout(fPeekT); const m = fList[0];
      if (m && m.s >= 84 && !web.cur) fPeekT = setTimeout(() => { if (!find.hidden && fList[0] === m) findPeek(m); }, 650); }   // a sure match, and he has stopped typing: the eye goes there already
    function findTarget(m) { const D = W.D, st = W.star; if (!st || !st.ok) return null;
      if (m.t === 'k') return st.con[m.id] >= 0 ? { k: m.id } : null;
      if (m.t === 'w') { const k0 = D.words[m.id][4].find((k) => st.con[k] >= 0); return k0 != null ? { k: k0 } : null; }
      if (m.t === 'r') { const key = W.radicalOrder().groups[m.id].key, ci = st.cons.findIndex((c) => c.key === key); return ci >= 0 ? { ci } : null; }
      const c0 = (partKanji[m.id] || []).find((k) => st.con[k] >= 0); return c0 != null ? { k: c0 } : null; }
    function findPeek(m) { const key = m.t + m.id; if (fPeek === key) return; fPeek = key; const g = findTarget(m); if (!g) return; if (g.k != null) { if (W.star.sel !== g.k) W.starGo(g.k); } else if (W.star.con1 !== g.ci) W.starFrame(g.ci); }
    let fRet = null;
    function findGo(m) { if (!m) return; const ret = fRet || retNow(), g = findTarget(m); fRet = null; findClose(); web.pend = null; hideWordCard(); if (web.cur) close(); web.retNext = ret;   /* (21 Dec) the view the search leaves: see retNow */
      if (m.t === 'k') { if (!(g && W.starGo(m.id))) open('k', m.id); }
      else if (m.t === 'w') { const ow = () => { if (!(W.starWordOpen && W.starWordOpen(m.id))) open('w', m.id); }; if (g && W.starGo(g.k)) web.pend = { t0: S.t, fn: ow }; else ow(); }
      else if (m.t === 'r') { if (g) enterCon(g.ci); else open('r', m.id); }
      else { const op = () => open('p', m.id); if (g && W.starGo(g.k)) web.pend = { t0: S.t, fn: op }; else op(); }
      if (!web.pend) web.retNext = null;   /* (a kanji the search flew to is a touched star: its own way back is the stars' trail) */
      const sel = fres.querySelector('[aria-selected="true"]'); say.textContent = sel ? sel.getAttribute('aria-label') || '' : ''; }
    function findOpen() { if (!W.ready) return; fRet = retNow();   /* (21 Dec: before a sure match flies the eye there while he types, findPeek) */ find.hidden = false; findBtn.setAttribute('aria-pressed', 'true'); fPeek = ''; fin.value = ''; fList = []; findShow(); fin.focus(); }
    function findClose() { clearTimeout(fPeekT); if (find.hidden) return; find.hidden = true; findBtn.setAttribute('aria-pressed', 'false'); fin.blur(); }
    fin.addEventListener('input', findInput);
    fin.addEventListener('keydown', (e) => { e.stopPropagation();   // (the app's own keys never see what is typed here)
      if (e.key === 'Escape') { e.preventDefault(); findClose(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = Math.min(8, fList.length); if (n) { fSel = (fSel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; findShow(); } return; }
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (fin.value.trim()) findGo(fList[fSel]); else findClose(); } });
    const onSlash = (e) => { if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || S.paused || !wrap.isConnected || wrap.getClientRects().length === 0) return; const root = wrap.getRootNode(), sae = root.activeElement; if (sae === fin) return;
      const ae = document.activeElement; if (ae && ae !== document.body && ae !== document.documentElement && ae !== root.host && ae.closest && ae.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return; e.preventDefault(); e.stopPropagation(); findOpen(); };
    window.addEventListener('keydown', onSlash, true);
    { const unbind = S.unbind; S.unbind = () => { window.removeEventListener('keydown', onSlash, true); unbind?.(); }; }   // (a key left on the window keeps the whole sky that was taken down in memory)
    web.find = { open: findOpen, close: findClose, match: findMatch, go: findGo, canon, romaji };

    /* ---------------------------------------------------------------- data helpers */
    let partKanji = null;
    web.onData = () => { const D = W.D; partKanji = Array.from({ length: D.parts.length }, () => []); D.kanji.forEach((k, ki) => { for (const p of k[5]) partKanji[p].push(ki); if (k[6] >= 0 && !k[5].includes(k[6])) partKanji[k[6]].push(ki); }); for (const a of partKanji) a.sort((x, y) => D.kanji[y][9] - D.kanji[x][9]); };
    if (W.D) web.onData();
    const scaleU = () => clamp(Math.min(S.W / 1728, S.H / 1084), 0.5, 1.14);
    const centreXY = () => (S.W < 720 ? [S.W / 2, Math.max(150, S.H * 0.2)] : [S.W / 2, S.H * 0.44]);
    /* (fix 2, the design lead's re-review of 53f784db5, item 1) a wide screen too short for the wide word view (844 x 390): the word in the middle, each of its kanji beside it with
     * its words in a column under it (narrow), as many as stand whole above the app's bars, and the rest in the nearer layer */
    const shortWide = () => S.W >= 720 && S.H - (S.foot || 0) < 560;
    /* (fix 2) the room the app's bars leave a word, in px of the view: its sides (the level rail, the side seals of a wide screen) and every bar that stands over the sky (the app's
     * buttons and the street button, the trail, the rails) as boxes; colTop and colFoot say where a column between x0 and x1 may begin and must end */
    function roomNow() {
      const wb = wrap.getBoundingClientRect(), rel = (q) => [q.left - wb.left, q.top - wb.top, q.right - wb.left, q.bottom - wb.top], obs = []; let l = 8, r = S.W - 8;
      for (const q of opt.rails ? opt.rails() || [] : []) { const b = [q[0], q[1], q[0] + q[2], q[1] + q[3]]; obs.push(b); if (b[0] < S.W / 2) l = Math.max(l, b[2] + 6); else r = Math.min(r, b[0] - 6); }
      if (S.W >= 720) { const q = rel(tools.getBoundingClientRect()); if (q[2] - q[0] > 1 && q[3] - q[1] > 1) { obs.push(q); r = Math.min(r, q[0] - 8); } }
      for (const q of S.clear || []) if (Array.isArray(q)) obs.push([q[0], q[1], q[0] + q[2], q[1] + q[3]]);
      { const t = rel(trailEl.getBoundingClientRect()); let x1 = t[0] + 170, y1 = t[1] + 30; for (const n of trailEl.querySelectorAll('button')) { const q = rel(n.getBoundingClientRect()); if (q[2] > q[0]) { x1 = Math.max(x1, q[2]); y1 = Math.max(y1, q[3]); } } obs.push([t[0], t[1], x1, y1]); }   /* (the trail is drawn after the word is laid out: its row is kept for it) */
      return { l, r, f: S.H - (S.foot || 0) - 8, obs };
    }
    const colTop = (B, x0, x1) => { let t = 8; for (const b of B.obs) if (b[1] < S.H * 0.4 && b[0] < x1 && b[2] > x0) t = Math.max(t, b[3] + 6); return t; };
    const colFoot = (B, x0, x1) => { let f = B.f; for (const b of B.obs) if (b[1] >= S.H * 0.4 && b[0] < x1 && b[2] > x0) f = Math.min(f, b[1] - 8); return f; };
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
    /* (20 Dec, "N more unfolds into every word ring after ring") THE REST OF A KANJI'S WORDS, about the kanji. Places grow with the nearness k and writing only by its square root, so a
     * place too tight at rest has room once the eye is near. Each folded word, in the family's order, takes the place about its kanji that has room soonest (nearest the kanji when two
     * are alike), clear of every piece of writing already there (the word, its readings and meaning, the notes, the fans, the doors, the red cords), and unfolds at that nearness. A place
     * counts only if, with the fingers on the kanji, it is still on the screen at that nearness and a while past it; a word with no such place takes the one that has room soonest. All of
     * it is worked out on the screen at rest, relative to the word (D0 and the depths as in web.update), then written back as places. */
    function ringPlace(items, folded, centre) {
      if (!folded.length) return; const u = scaleU(), [cx, cy] = centreXY(), kp = (dz) => 1500 / (1500 + dz), H = S.H - (S.foot || 0), wide = S.W >= 900, boxes = [], mine = new Set(folded);
      /* a piece of writing: its anchor (a, moved by the nearness k) and its offset from it (o, moved, like its half sizes w and h, by √k: readings, meanings and notes are writing) */
      const put = (ax, ay, ox, oy, w, h, k) => boxes.push({ ax, ay, ox, oy, w, h, k: k || 1 });
      const wordBox = (n, s) => { const rs = clamp(s * 0.46, 10, 15), gs = clamp(s * 0.56, 11.5, 16), top = s * 0.6 + rs * 1.3, bot = s * 0.6 + gs * 1.5; return { off: (bot - top) / 2, w: Math.max(n * s * 0.52, S.W < 720 ? 50 : 64), h: (top + bot) / 2 }; };   /* (w: room for a short meaning; a longer one is cut to the room it finds) */
      const at = (it) => { const p = kp(it.dz); return [it.tx * p * u, it.ty * p * u, it.size * u * p]; };
      for (const it of items) {
        if (mine.has(it) || it.kind === 'l') continue; const [x, y, s] = at(it), n = [...(it.text || '')].length, k0 = it.kIn > 0 ? it.kIn : 1;   /* (a note that itself comes nearer stands from its own k) */
        if (it.role === 'centre') { const bh = it.capH ? it.capH * u : 192; put(x, y, 0, -12, n * s * 0.52 + 14, s * 0.6 + 26); put(x, y, 0, s * 0.6 + 10 * u + bh / 2, Math.min(222, (S.W - 28) / 2), bh / 2); if (it.bondTop) put(x, y, 0, -(s * 0.6 + 96 * u) - 8, 180, 16); continue; }   // the word with its readings, its type under it, the note of what both kanji carry
        if (it.role === 'hub') { put(x, y, 0, 0, s * 0.56, s * 0.56); if (it.up) put(x, y, s * 0.6 + 116, -s * 0.46 + 52, 110, 62); else if (S.W < 720) put(x, y, 0, s * 0.58 + 22, 56, 20); else put(x, y, 0, s * 0.58 + 66, 116, 64); continue; }   /* (on a phone its note is its meaning alone) */   // the kanji and its note
        if (it.kind === 'a') { put(x, y, 0, -8 * u, 100, 18); continue; }   // a fan's "N more"
        if (it.kind === 'w') { const b = wordBox(n, s); put(x, y, 0, b.off, b.w, b.h, k0); if (it.role === 'sem' || it.role === 'homo') put(x, y, 0, it.ty < 0 ? -42 : 42, 110, 22, k0); }
      }
      for (const hb of items) if (hb.role === 'hub') { const [hx, hy, hs] = at(hb), L = Math.hypot(hx, hy); for (let d = hs * 0.7; d < L - 60; d += 26) put(hx * (1 - d / L), hy * (1 - d / L), 0, 0, 5, 5); }   // the red cord
      /* the least √k from which two pieces stand clear on one axis: |da·√k + do| >= W, and stays so as k grows */
      const tAxis = (da, dO, W) => (da > 0 ? (W - dO) / da : da < 0 ? (W + dO) / -da : Math.abs(dO) >= W ? 0 : 1e9);
      const wb = wrap.getBoundingClientRect(), fixedR = (S.clear || []).filter(Array.isArray).map((c) => [c[0], c[1], c[0] + c[2], c[1] + c[3]]);
      for (const n of [...trailEl.children, ui.querySelector('.tools')]) { const r = n && shown(n) && n.getBoundingClientRect(); if (r && r.width > 0) fixedR.push([r.left - wb.left, r.top - wb.top, r.right - wb.left, r.bottom - wb.top]); }
      const room = (x, y) => x > 24 && x < S.W - (wide ? 96 : 24) && y > 76 && y < H - 24 && !fixedR.some((c) => x > c[0] - 56 && x < c[2] + 56 && y > c[1] - 26 && y < c[3] + 26);   // on the screen, clear of the controls that stay put (the app's buttons, the trail, the side tools)
      for (const it of folded) {
        const hub = it.hub, [hx, hy, hs] = at(hub), p = kp(it.dz), s = it.size * u * p, n = [...it.text].length, b = wordBox(n, s), hX = cx + hx, hY = cy + hy;
        let best = null, mid = null, any = null; const better = (c, o) => !o || c.k < o.k - 0.02 || (Math.abs(c.k - o.k) <= 0.02 && c.r < o.r);
        const kAt = (x, y) => { let k = 1.28; for (const o of boxes) { const t = Math.min(tAxis(x - o.ax, -o.ox, b.w + o.w + 6), tAxis(y - o.ay, b.off - o.oy, b.h + o.h + 4)), kp2 = Math.max(0, t) ** 2; if (kp2 > o.k && kp2 > k) k = kp2; if (k > 60) break; } return k; };   /* both stand from max(k, o.k) */
        const g = Math.min(1, u * 1.2); for (let r = hs * 0.78; r < 660; r += 28 * g) { const step = Math.max(0.1, 60 * g / r); for (let a = -Math.PI; a < Math.PI - 1e-6; a += step) {   /* (places sampled finer on a smaller screen, where the room about a kanji is smaller) */
          const x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r * 0.82, k = kAt(x, y);
          if (k > 60) continue; const cand = { x, y, k, r }, seen = (kk) => room(hX + (x - hx) * kk, hY + (y - hy) * kk);
          if (seen(k)) { if (seen(Math.min(WZ_MAX, Math.max(k * 1.3, 2.4)))) { if (better(cand, best)) best = cand; } else if (better(cand, mid)) mid = cand; } else if (!any || r * k < any.r * any.k) any = cand; } }   /* on the screen when it comes and on through the nearer layer (to about 2.4) or a while after; else when it comes; else nearest the kanji on the screen */
        if (!best && !mid && S.W < 720) for (let y = hy + hs; y < hy + 8000; y += 26) { const k = kAt(hx, y); if (k <= 1.6) { any = { x: hx, y, k, r: y - hy }; break; } }   /* (a phone has room about a kanji for a few: the rest go on down its own column, under its notes, to be reached by a drag) */
        const c = best || mid || any || { x: hx, y: hy - hs, k: WZ_MAX * 0.96 }; it.kIn = Math.min(c.k, WZ_MAX * 0.96); it.tx = c.x / (p * u); it.ty = c.y / (p * u); put(c.x, c.y, 0, b.off, b.w, b.h, it.kIn);
      }
    }
    function fanSlots(hx, hy, dir, up) { return up ? UPW.map(([x, y, sz]) => [hx + x, hy + y, sz]) : SIDE.map(([x, y, sz]) => [hx + (Math.cos(dir) < 0 ? -x : x), hy + y, sz]); }
    /* an opened family is a thing in space: each piece has its own depth, and the hand can turn the whole of it */
    const DZ = { centre: 0, hub: -70, fam: 70, sem: 120, homo: 130, kin: 140, own: 95 };
    const rot = { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, toYaw: 0, toPitch: 0 };
    web.turn = (dx, dy) => { if (web.wordPan && web.wordPan(dx, dy)) return; /* (20 Dec) a nearer word moves under the hand */ if (fam.on && web.cur && web.pan) { web.pan(dx, dy); return; }   /* (19 Dec) a drag moves a whole family under the hand (with its zoom); a word or a character still turns */ const ly = fam.on ? 0.17 : 0.52, lp = fam.on ? 0.09 : 0.32; rot.toYaw = clamp(rot.toYaw + dx * (fam.on ? 0.0016 : 0.0046), -ly, ly); rot.toPitch = clamp(rot.toPitch - dy * (fam.on ? 0.0012 : 0.0036), -lp, lp); };   // (a whole family is deep: a small turn already carries its near rows far past its far ones, and no character leaves the screen)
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
        /* (20 Dec) its reading is written over each of its kanji on the canvas (see centreWord); under it, the type of the column view: meaning, level, how it is made, the doors, a sentence */
        caps.push({ of: centre, part: 'body', dy: cs * 0.60 + 10, cls: 'cap wvcap wvmap', wait: 0.46, build: (n2) => wordBody(n2, id) });
        /* linked by meaning: the stored relation and its note */
        const sem = (W.sem.get(id) || []).filter((e) => e.w !== id && okWord(e.w)).sort((a, b) => REL_ORDER[a.rel] - REL_ORDER[b.rel]).slice(0, 5), semSlots = n >= 3 ? BOT : TOP;   /* (fix 2, the re-review's item 3: at the learner's level, as every step counts them) */
        sem.forEach((e, q) => { const it = add({ key: 'w' + e.w, kind: 'w', id: e.w, text: D.words[e.w][0], font: 'w', role: 'sem', q, tx: semSlots[q][0], ty: semSlots[q][1], size: 24, depth: 640, delay: 0.62 + q * 0.05, from: centre });
          lines.push({ a: centre, b: it, kind: 'sem', delay: 0.60 + q * 0.05 });
          caps.push({ of: it, dy: semSlots === TOP ? -27 : 27, up: semSlots === TOP, cls: 'cap note', wait: 0.9 + q * 0.05, build: (n2) => { n2.append(el('span', 'tag', L.rel[e.rel])); if (e.note) n2.append(el('span', 'nt', e.note)); } }); });   // above the word when the word stands above: its line arrives from below and never crosses the note
        /* its characters, each with its own family */
        const hubItems = [], folded = [];
        hubsCh.slice(0, 4).forEach((ch, h) => { const ki = W.byKanji.get(ch), [hx, hy] = HUBS[n][h], dir = DIRS[n][h], up = Math.abs(Math.sin(dir)) > 0.6, hs = [98, 98, 84, 76][n - 1];
          const hub = add({ key: (ki != null ? 'k' + ki : 'x' + ch), kind: ki != null ? 'k' : 'x', id: ki != null ? ki : ch, text: ch, font: 'k', role: 'hub', tx: hx, ty: hy, size: hs, depth: 470, delay: 0.24 + h * 0.07, glyph: { of: centre, at: chars.indexOf(ch) - (chars.length - 1) / 2 } }); hub.up = up; hubItems.push(hub);
          lines.push({ a: centre, b: hub, kind: 'cord', delay: 0.24 + h * 0.07 });
          if (ki == null) { caps.push({ of: hub, dy: hs * 0.58 + 4, cls: 'cap hub', wait: 0.62 + h * 0.07, build: (n2) => n2.append(el('div', 'yo', L.out)) }); return; }
          caps.push(up ? { of: hub, dx: hs * 0.60 + 6, dy: -hs * 0.46, left: true, cls: 'cap hub side', wait: 0.62 + h * 0.07, build: (n2) => hubCaption(n2, ki) } : { of: hub, dy: hs * 0.58 + 2, cls: 'cap hub', wait: 0.62 + h * 0.07, build: (n2) => hubCaption(n2, ki) });
          const pool = famList(ki, id), fam = pickOrder(id, ki, pool.filter((wi) => !used.has(wi)), pool.length), slots = fanSlots(hx, hy, dir, up), shown = fam.slice(0, slots.length);   /* (fix 2, the re-review's item 3) ONE FAMILY on both sides of the step: the character's words at the learner's level with a whole meaning (famList, as step 2's lobes and every count), first the ones a lobe would choose, so however few stand at rest they are its first */
          shown.forEach((wi, q) => { const it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'fam', q, tx: slots[q][0], ty: slots[q][1], size: slots[q][2], depth: 610, marks: wordMarks(wi, ch), delay: 0.52 + h * 0.06 + q * 0.04, from: hub });
            lines.push({ a: hub, b: it, kind: 'fam', delay: 0.50 + h * 0.06 + q * 0.04 }); });
          const restW = fam.slice(shown.length);   /* (20 Dec) the rest of the kanji's words, folded until the eye comes near; ringPlace gives each its place and its nearness */
          restW.forEach((wi, r) => { folded.push(add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'fam', q: shown.length + r, qq: shown.length + r, kIn: 9, col: null, tx: hx, ty: hy, size: 20, depth: 610, marks: wordMarks(wi, ch), delay: 0.3, from: hub, hub })); });
          shown.forEach((wi, q) => { const it = items.find((o) => o.key === 'w' + wi); if (it) { it.hub = hub; it.qq = q; } });
          if (fam.length) { const r = 392, pin = add({ key: 'a' + h, kind: 'a', id: h, text: '', font: 'w', role: 'fam', tx: hx + (up ? 300 : Math.cos(dir) * r), ty: hy + (up ? -150 : Math.sin(dir) * r - 8), size: 12, depth: 610, delay: 0.9, mo: { all: fam.length, shown: shown.length, ch, hub, fan: fam, pool } }); caps.push({ of: pin, dy: -8, cls: 'cap more', build: (n2) => { const b = el('button', ''); moreSet(b, pin.mo, moreLeft(pin.mo, pin.mo.shown)); pin.mo.btn = b; b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); if (!deepDoor(ki, true)) open('k', ki); }); n2.append(b); } }); } });   /* (21 Dec) "more": straight to that character's family (step 3) */
        /* two characters of one word that share a meaning part: say so */
        for (let a = 0; a < hubItems.length; a += 1) for (let b = a + 1; b < hubItems.length; b += 1) { const A = hubItems[a], B = hubItems[b]; if (A.kind !== 'k' || B.kind !== 'k') continue; const ro = W.radicalOrder(), gi = ro.groupOfK[A.id]; if (gi !== ro.groupOfK[B.id] || ro.groups[gi].none) continue; const ca = W.radForm(A.id), cb = W.radForm(B.id);   // (the same radical group, each in the form the character carries)
          lines.push({ a: A, b: B, kind: 'bond', delay: 0.5, bow: -150 }); centre.bondTop = cs * 0.60 + 112; const g = opt.lang === 'ja' ? ro.groups[gi].nameJa : ro.groups[gi].gloss; caps.push({ of: centre, dy: -cs * 0.60 - 96, cls: 'cap bond', build: (n2) => n2.append(document.createTextNode(L.both(ca === cb ? ca : ca + ' ・ ' + cb) + (g ? '　·　' + g : ''))) }); }
        /* the same sound, another word */
        if (n <= 2) { const homo = (W.sameSound(id) ? W.byReading.get(W.rd[id]) || [] : []).filter((wi) => wi !== id && !used.has(wi) && W.sameSound(wi) && okWord(wi)).slice(0, 3);   /* (truth repair: only by the reading the sky shows, W.sameSound) */
          homo.forEach((wi, q) => { const it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'homo', tx: BOT[q][0], ty: BOT[q][1] + 26 + (W.ctx && W.ctx.wordSent && W.ctx.wordSent[id] ? 78 : 0), size: 21, depth: 660, delay: 0.78 + q * 0.05, from: centre });
            lines.push({ a: centre, b: it, kind: 'homo', delay: 0.76 + q * 0.05 });
            caps.push({ of: it, dy: 25, cls: 'cap note', build: (n2) => { n2.append(el('span', 'tag', L.homo)); if (glossOf(wi)) n2.append(el('span', 'nt', glossOf(wi))); } }); }); }
        ringPlace(items, folded, centre);
      } else if (kind === 'k') {
        const k = D.kanji[id], ro = W.radicalOrder(), grp = ro.groups[ro.groupOfK[id]], rpI = W.radPart[id], thin = S.W < 720, ja = opt.lang === 'ja', lone = grp.chars.length < 2;
        /* one radical, one name, one door. The stored part that is this character's radical stands for it: 月 beside a flesh character is the flesh radical,
         * 肉 beside a moon character is the moon. A second stored part that is the same radical is left out. The radical is drawn in the form the character carries. */
        const isRadP = (p) => !grp.none && (p === rpI || (grp.key === '肉' && D.parts[p][0] === '月') || (grp.key === '月' && D.parts[p][0] === '肉')), radP = k[5].find(isRadP), parts = k[5].filter((p) => p === radP || !isRadP(p)).slice(0, 4), n = parts.length;
        const form = W.radForm(id), rName = ja ? grp.nameJa + (grp.hintJa ? '（' + grp.hintJa + '）' : '') : grp.gloss;
        const ownDoor = radP == null && !grp.none;   // its radical is not among the parts shown beside it (or it is a radical itself): the door to the whole family stands under the character
        const ownRows = !ownDoor ? 0 : lone && grp.words.length ? 2 : 1;
        const centre = add({ key: 'k' + id, kind: 'k', id, text: k[0], font: 'k', role: 'centre', tx: 0, ty: -4, size: 132, depth: 520, capH: 58 + (canOpen('k', id) ? 46 : 0) + ownRows * 26 });
        caps.push({ of: centre, dy: 132 * 0.56 + 2, cls: 'cap', build: (n2) => { n2.append(el('div', 'gl', [kGl(id), k[4] ? L.strokes(k[4]) : ''].filter(Boolean).join('  ·  ')));   /* (truth repair: no leading dot where the kanji prints no meaning, 阿) */ n2.append(el('div', 'rd small', kRd(id, [k[2].slice(0, 3).join('・'), k[3].slice(0, 2).map(kun).join('・')].filter(Boolean).join('　'))));   /* (truth round: as the kanji's line says it) */ if (ownDoor && lone) { n2.append(el('div', 'door', L.radLone(form, thin ? '' : rName))); if (grp.words.length) n2.append(doorRow(L.place, () => { W.goRadical(grp.i); close(); })); }   // (a radical with one character has no family to show: its place in the sky instead)
          else if (ownDoor) n2.append(doorRow(thin ? L.rad + ' ' + form + '　·　' + L.doorShort(grp.chars.length) : form === k[0] ? L.isRad(grp.chars.length) : L.radOf(form, rName, grp.chars.length), () => open('r', grp.i))); const row = el('div'); row.style.cssText = 'display:inline-flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;'; if (canOpen('k', id)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('k', id); }); row.append(b); } const lw = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →'); lw.type = 'button'; lw.addEventListener('click', (e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { text: k[0] } })); }); row.append(lw); n2.append(row); } });
        const famAll = W.fam[id], page = web.page % Math.max(1, Math.ceil(famAll.length / 10)), mine = famAll.slice(page * 10, page * 10 + 10), slots = TOP.concat(BOT);
        mine.forEach((wi, q) => { const it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'own', q, tx: slots[q][0] * 1.06, ty: slots[q][1] + (q < 5 ? -16 : 40), size: 25, depth: 610, marks: wordMarks(wi, k[0]), delay: 0.40 + q * 0.04, from: centre });
          lines.push({ a: centre, b: it, kind: 'fam', delay: 0.38 + q * 0.04 }); });
        if (famAll.length > 10) caps.push({ of: centre, dx: 0, dy: mine.length > 5 ? 428 : 132 * 0.56 + 62 + (canOpen('k', id) ? 46 : 0) + ownRows * 26, cls: 'cap more', wait: 0.9, build: (n2) => { const b = el('button', '', L.words(famAll.length) + '  ·  ' + (page + 1) + ' / ' + Math.ceil(famAll.length / 10) + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); web.page += 1; open('k', id, true); }); n2.append(b); } });
        parts.forEach((p, h) => { const part = D.parts[p], isRad = p === radP, asK = isRad ? -1 : part[3], [hx, hy] = (n === 1 ? [[-470, 0]] : n === 2 ? [[-470, 0], [470, 0]] : n === 3 ? [[-480, -150], [480, -30], [-480, 180]] : [[-480, -150], [480, -150], [-480, 180], [480, 180]])[h], out = hx < 0 ? -1 : 1;
          /* beside its radical stand characters of that radical's group (the ones written with the same form first); beside any other part, characters that carry the part. Where more exist than are shown, the count says so and a door leads to all of them */
          const pool = isRad ? grp.chars.filter((x) => W.radPart[x] === rpI).concat(grp.chars.filter((x) => W.radPart[x] !== rpI)) : partKanji[p] || [], spare = pool.filter((x) => x !== id && !items.some((it) => it.kind === 'k' && it.id === x)), sib = spare.slice(0, n >= 3 ? 3 : 4), all = pool.length, shown = sib.length + (pool.includes(id) ? 1 : 0);   // (the count of those shown includes the opened character where it is one of them)
          const hub = add({ key: asK >= 0 ? 'k' + asK : isRad ? 'r' + grp.i : 'p' + p, kind: asK >= 0 ? 'k' : isRad ? 'r' : 'p', id: asK >= 0 ? asK : isRad ? grp.i : p, text: isRad ? form : part[0], sayAs: isRad ? rName : ja ? part[1] || part[2] || '' : part[2] || part[1] || '', font: 'k', role: 'hub', tx: hx, ty: hy, size: 66, depth: 470, delay: 0.24 + h * 0.07, glyph: { of: centre, at: 0, k: 0.5 } });
          lines.push({ a: centre, b: hub, kind: 'cord', delay: 0.24 + h * 0.07 });
          caps.push({ of: hub, dy: 66 * 0.58 + 2, cls: 'cap hub', wait: 0.62 + h * 0.07, build: (n2) => { const row = el('div', 'pt'); if (p === k[6]) row.append(el('span', 'tag', L.sound + ' ' + k[7])); if (isRad) row.append(el('span', 'tag', L.rad)); row.append(el('i', '', hub.sayAs)); n2.append(row);
            if (isRad) { if (!lone) n2.append(doorRow(thin ? L.doorShort(all) : sib.length ? L.door(shown, all) : L.doorAll(all), () => open('r', grp.i))); } else if (spare.length > (thin ? 0 : sib.length)) n2.append(doorRow(thin ? L.doorShort(all) : L.doorPart(shown, all), () => open('p', p))); } });
          sib.forEach((x, q) => { const ang = [78, 46, 14, 110][q] * Math.PI / 180, it = add({ key: 'k' + x, kind: 'k', id: x, text: D.kanji[x][0], font: 'k', role: 'kin', tx: hx + out * Math.sin(ang) * 190, ty: hy - Math.cos(ang) * 168, size: 38, depth: 640, delay: 0.56 + h * 0.06 + q * 0.045, from: hub });
            lines.push({ a: hub, b: it, kind: 'fam', delay: 0.54 + h * 0.06 + q * 0.045 }); }); });
      } else if (kind === 'g') {
        const g = W.gramById.get(id), len = Array.from(g.p).length, cs = len <= 5 ? 62 : len <= 9 ? 46 : 34;
        const centre = add({ key: 'g' + id, kind: 'g', id, text: g.p, font: 'w', role: 'centre', tx: 0, ty: -150, size: cs, depth: 520, capH: 150 });
        caps.push({ of: centre, dy: -cs * 0.6 - 28, cls: 'cap', build: (n2) => { n2.append(el('span', 'tag', g.lvName)); n2.append(el('span', 'gl', opt.lang === 'ja' && g.mJa ? g.mJa : g.mEn)); } });
        caps.push({ of: centre, dy: cs * 0.6 + 6, cls: 'cap gram', build: (n2) => { if (g.form) n2.append(el('div', 'fm', g.form)); for (const ex of g.ex.slice(0, 2)) { const row = el('div', 'exj'), linked = g.words.slice(0, 8).map((wi) => D.words[wi][0]).filter((w2) => ex[0].includes(w2)).sort((a, b) => b.length - a.length); let rest = ex[0];   // the words the lines lead to are marked where they stand in the sentence
            while (rest) { let at = -1, hit = ''; for (const w2 of linked) { const k = rest.indexOf(w2); if (k >= 0 && (at < 0 || k < at)) { at = k; hit = w2; } } if (at < 0) { row.append(document.createTextNode(rest)); break; } if (at > 0) row.append(document.createTextNode(rest.slice(0, at))); row.append(el('b', '', hit)); rest = rest.slice(at + hit.length); }
            n2.append(row); if (ex[1]) n2.append(el('div', 'exe', ex[1])); } } });
        g.words.slice(0, 8).forEach((wi, q) => { const x = (q - (Math.min(8, g.words.length) - 1) / 2) * 150, it = add({ key: 'w' + wi, kind: 'w', id: wi, text: D.words[wi][0], font: 'w', role: 'own', q, tx: x, ty: 250 + (q % 2) * 46, size: 23, depth: 610, delay: 0.14 + q * 0.04 }); lines.push({ a: centre, b: it, kind: 'fam', delay: 0.1 + q * 0.04, under: true }); });
      } else return family(kind, id, add, items, lines, caps);
      if ((S.W < 720 && kind !== 'g') || (kind === 'w' && shortWide())) return narrow(kind, { kind, id, items, lines, caps });   /* (fix 2: a short wide screen takes the columns too, beside the word) */
      /* a line between a character and one of its words bends round any other word that stands in its way */
      { const boxes = items.filter((it) => it.kind !== 'a' && !(it.kIn > 0)).map((it) => ({ it, x: it.tx, y: it.ty, hw: (it.kind === 'w' || it.kind === 'g' ? Array.from(it.text).length * it.size * 0.52 : it.size * 0.56) + 7, hh: it.size * 0.62 + 6 }));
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
        /* (fix 2, the design lead's re-review of 53f784db5, item 1) THE ROOM THE APP'S BARS LEAVE (roomNow): the level rail on the left, the side seals on the right of a wide screen,
         * the trail and the top seals above, the street button and the tab bar below. The word, its kanji and their columns keep inside it, and each column ends above whatever
         * stands under it. On a phone the kanji stand in a row under the word; on a short wide screen (shortWide, 844 x 390) each stands beside the word with its column under
         * it. A column holds as many words as stand whole; the rest wait in the nearer layer and its "N more" counts them. Places are set on the screen (PX, PY undo the depth). */
        const short = S.W >= 720, B = roomNow(), [cx0, cy0] = centreXY(), K = (dz) => (1500 + (dz || 0)) / 1500, PX = (x, dz) => (x - cx0) * K(dz) / U, PY = (y, dz) => (y - cy0) * K(dz) / U;
        const cs0 = centre.size >= 70 ? 52 : centre.size >= 58 ? 44 : 36, cs = short ? Math.round(cs0 * 0.85) : cs0, nch = Array.from(centre.text).length, wordW = cs * nch;
        const tight = !short && S.H - (S.foot || 0) < 640, hs = short ? 40 : tight ? [46, 46, 42, 38][Math.max(0, n - 1)] : [60, 60, 50, 42][Math.max(0, n - 1)], fs = short ? 18 : [19, 19, 17, 15][Math.max(0, n - 1)], gap = short ? 22 : 12, side = short ? Math.min(2, n) : n, midX = (B.l + B.r) / 2;
        const colW = short ? clamp(Math.floor((B.r - B.l - Math.max(250, wordW + 40) - 2 * gap) / 2), 130, 230) : Math.floor((B.r - B.l - (n - 1) * gap) / Math.max(1, n));
        const xs = short ? [B.l + colW / 2, B.r - colW / 2] : hubs.map((_, h) => B.l + colW / 2 + h * (colW + gap)), bodyW = short ? Math.max(220, B.r - B.l - 2 * (colW + gap)) : B.r - B.l;
        if (short && n === 1) xs[0] = B.l + colW / 2;
        centre.size = P(cs); centre.tx = PX(midX); centre.ty = 0; centre.capH = P(92);
        for (const cp of capOf(centre)) if (cp.part === 'body') cp.dy = P(cs * 0.6 + 8);   /* (20 Dec) the reading stands over each kanji on the canvas; the type of the column view under the word */
        const FR = short ? 54 : 58;   /* (20 Dec) a word in a column carries its reading over it and its meaning under it */
        hubs.forEach((hub, h) => { hub.size = P(hs); hub.dz = -40; hub.capH = P(74); for (const cp of capOf(hub)) { cp.dy = P(hs * 0.58 + 2); cp.dx = 0; cp.left = false; cp.cls = 'cap hub' + (n >= 3 || short ? ' tight' : '') + (short || tight ? ' short' : '') + (short ? ' yo1' : ''); } });   /* (fix 2: where the room is short, the kanji's meaning and readings stand on one line) */
        for (const it of c.items) {
          if (it.kind === 'a') { if (!hubs[it.id]) drop.add(it); else it.dz = 110; }
          else if (it.role === 'fam') { const qq = it.qq != null ? it.qq : it.q; it.size = P(fs); it.dz = 50 + Math.min(qq, 6) * 16; it.col = null; it.kIn = 1.5; }
          else if (it.role === 'sem') { if (it.q > 1) { drop.add(it); continue; } it.size = P(19); it.dz = 100; for (const cp of capOf(it)) { cp.dy = P(15); cp.up = false; cp.cls = 'cap note wrap'; } }   /* (20 Dec) under the word: a note drawn upward lay over it */
          else if (it.role === 'homo') drop.add(it);
        }
        c.fit = () => { const bc = capOf(centre).find((cp) => cp.part === 'body'), hOf = (it) => { const cp = capOf(it)[0]; return cp && cp.node ? cp.node.offsetHeight : 0; };
          if (bc && bc.node) bc.node.style.width = Math.round(bodyW) + 'px';
          for (const hub of hubs) for (const cp of capOf(hub)) if (cp.node) cp.node.style.width = Math.round(Math.min(224, colW)) + 'px';
          const bh = bc && bc.node ? bc.node.offsetHeight : 120;
          const wy = Math.min(short ? 1e9 : cy0, colTop(B, midX - wordW / 2 - 14, midX + wordW / 2 + 14) + cs * 0.6 + clamp(cs * 0.27, 11, 26) * 1.3 + 4), rows = [];   /* (fix 2: the word as high as its reading stands clear of the bars above) */
          const hubY = short ? Math.max(wy, ...xs.slice(0, side).map((x) => colTop(B, x - colW / 2, x + colW / 2) + hs * 0.62)) : wy + cs * 0.6 + 8 + bh + (tight ? 16 : 26) + hs * 0.58;
          centre.tx = PX(midX); centre.ty = PY(wy); centre.capH = P(bh + 16);   /* (20 Dec) the ties start under the type under the word */
          hubs.forEach((hub, h) => { const out = h >= side, x = out ? midX + (h - side - (n - side - 1) / 2) * hs * 1.7 : xs[h], y = out ? wy + cs * 0.6 + 8 + bh + 12 + hs * 0.6 : hubY;
            hub.tx = PX(x, hub.dz); hub.ty = PY(y, hub.dz); const ch2 = hOf(hub), capB = y + hs * 0.58 + 2 + ch2; hub.capH = P(ch2 + 10);
            const x0 = x - colW * 0.36, x1 = x + colW * 0.36, foot = colFoot(B, x0, x1), pin = c.items.find((it) => it.kind === 'a' && it.id === h), pinH = pin ? hOf(pin) || 22 : 0, y0 = capB + 28;   /* (the column's middle: a word whose own writing reaches what stands beside it folds, see fitCull) */
            let nr = 0; if (!out) while (nr < 3 && y0 + nr * FR + 28 + (pin ? 4 + pinH : 0) <= foot) nr += 1;   /* (at most three at rest, as before; nearer brings the rest) */
            for (const it of c.items) if (it.role === 'fam' && it.kind === 'w' && it.from === hub) { const qq = it.qq != null ? it.qq : it.q; it.tx = PX(x, it.dz); it.ty = PY(y0 + Math.min(qq, Math.max(0, nr - 1)) * FR, it.dz); it.kIn = qq < nr ? null : Math.min(4, 1 + 0.12 * (qq - nr + 1)); }
            if (pin) { const top = nr ? y0 + (nr - 1) * FR + 32 : capB + 4; pin.tx = PX(x, pin.dz); pin.ty = PY(top + 8 * U, pin.dz); if (pin.mo) pin.mo.shown = Math.min(pin.mo.all, nr); rows.push({ x, low: top + pinH, foot }); } else rows.push({ x, low: nr ? y0 + (nr - 1) * FR + 28 : capB, foot }); });
          for (const cp of c.caps) { const pin = cp.of; if (pin.kind === 'a' && pin.mo && cp.node) { const b = cp.node.querySelector('button'); if (b) moreSet(b, pin.mo, moreLeft(pin.mo, pin.mo.shown)); } }
          /* (20 Dec) on a phone the words come first: the words linked by meaning stand at rest under the columns only where they stand whole above what is under them; else they come with the nearer layer */
          const sems = c.items.filter((it) => it.role === 'sem'), low = Math.max(...rows.map((r) => r.low), hubY), semY = low + 44;
          const semRest = !short && sems.length && sems.every((it) => { const x = it.q ? xs[xs.length - 1] : xs[0]; return semY + 70 <= colFoot(B, x - 60, x + 60); });
          sems.forEach((it) => { const x = it.q ? xs[xs.length - 1] : xs[0]; it.tx = PX(x, it.dz); it.ty = PY(semY, it.dz); it.kIn = semRest ? null : 1.5; });
          ringPlace(c.items, c.items.filter((it) => it.role === 'fam' && it.kind === 'w' && it.kIn > 0), c.items.find((it) => it.role === 'centre')); };   /* nearer, the rest of each kanji's words about it, as on a wide screen (its rows stand at rest) */
        c.lines = c.lines.filter((l) => l.kind === 'cord');   // under each character its words hang in a plain column: the place says the tie, no line is needed
        for (const l of c.lines) l.under = !short;
      } else if (kind === 'k') {
        const HX = { 1: [0], 2: [-80, 80], 3: [-110, 0, 110], 4: [-132, -44, 44, 132] }[n] || [0], top = 214, row0 = top + 40 * 0.58 + 52 + 40;
        centre.size = P(96); centre.tx = 0; centre.ty = 0; let cc = capOf(centre); if (!cc[1] && W.fam[c.id] && W.fam[c.id].length) { const cnt = W.fam[c.id].length; c.caps.push({ of: centre, dy: 0, cls: 'cap count', wait: 0.9, build: (n2) => n2.append(document.createTextNode(L.words(cnt))) }); cc = capOf(centre); }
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
    /* (19 Dec, John: "lock in place and that screen be navigable via the zoom in and out on the trackpad or mouse or screen") THE FAMILY UNDER THE HAND. A whole family has a zoom of
     * its own on the screen: fz.k about the corner, moved by fz.ox, fz.oy. A pinch (pad or glass) is applied in the event itself, to every piece's place now and to where it is going, so
     * what lies under the fingers stays under them and nothing trails behind the hand; a notch of a mouse wheel is spread over about 70 ms. Two fingers on the pad, or a drag, move the
     * zoomed family. Past either end (smaller than the whole, or beyond its edge) the hand meets a soft resistance, never a wall, and the family comes back when the hand rests.
     * A character grows with the zoom up to GCAP and then keeps its size while the room round it grows: that room is where every word of the character is listed (famWords). */
    const fz = { k: 1, ox: 0, oy: 0, at: -9, q: 0, qx: 0, qy: 0 };
    const FZ_MAX = 16, GCAP = () => (S.W < 720 ? 92 : 150);
    const famSz = (base, it) => (it.kind === 'l' ? 11 : Math.min(base * Math.pow(fz.k, 0.65), Math.max(base, GCAP())));   // (a character grows more slowly than the gaps between them, so coming nearer makes room for its words)
    function fzReset() { fz.k = 1; fz.ox = 0; fz.oy = 0; fz.q = 0; }
    function fzMove(f, px, py, dx, dy) {   // the zoom's frame changes by f about (px, py) and then by (dx, dy): every piece's present place changes with it
      fz.k *= f; fz.ox = px + (fz.ox - px) * f + dx; fz.oy = py + (fz.oy - py) * f + dy;
      const mv = (it) => { it.x.x = px + (it.x.x - px) * f + dx; it.y.x = py + (it.y.x - py) * f + dy; it.x.v *= f; it.y.v *= f; if (it.base) { it.s.x = famSz(it.base, it); it.s.v = 0; } else it.s.x *= f; };
      for (const it of web.items.values()) mv(it); for (const it of web.leaving) mv(it); }
    const fzSoft = (f) => { const k1 = fz.k * f; if (f < 1 && k1 < 1) return Math.pow(f, fz.k < 1 ? 0.28 : 0.5); if (f > 1 && k1 > FZ_MAX) return Math.pow(f, 0.25); return f; };   // (past the ends the hand is still followed, at a quarter or half of its way)
    const fzBound = (axis) => { const span = axis ? S.H : S.W, k = Math.max(1, fz.k), lo = span - k * span, o = axis ? fz.oy : fz.ox; return o > 0 ? -o : o < lo ? lo - o : 0; };   // how far the zoomed family lies past its edge on one axis (0 inside)
    web.zoom = (dz, x, y, kind) => { if (!web.cur || !fam.on || !dz) return false; fz.at = S.t;
      if (kind === 'mouse' && !S.reduced) { fz.q += dz; fz.qx = x; fz.qy = y; return true; }
      fzMove(fzSoft(Math.exp(dz)), x, y, 0, 0); return true; };
    web.pan = (dx, dy) => { if (!web.cur || !fam.on) return false; fz.at = S.t; const rx = fzBound(0), ry = fzBound(1); fzMove(1, 0, 0, dx * (rx && Math.sign(dx) !== Math.sign(rx) ? 0.35 : 1), dy * (ry && Math.sign(dy) !== Math.sign(ry) ? 0.35 : 1)); return true; };
    web.famZoom = () => ({ k: fz.k, ox: fz.ox, oy: fz.oy });
    function fzStep(dt) {   // once a frame while a family is open: the rest of a wheel's notch, and the way back from past either end once the hand has rested
      if (fz.q) { let st = fz.q * (1 - Math.exp(-dt / 0.06)); if (Math.abs(fz.q) < 3e-3) st = fz.q; fz.q -= st; fzMove(fzSoft(Math.exp(st)), fz.qx, fz.qy, 0, 0); }
      if (S.t - fz.at < 0.16 || S.pointer.down) return; const e = S.reduced ? 1 : 1 - Math.exp(-dt * 11);
      if (fz.k < 1) fzMove(Math.exp(-Math.log(fz.k) * e), S.W / 2, S.H * 0.5, 0, 0); else if (fz.k > FZ_MAX) fzMove(Math.exp(-Math.log(fz.k / FZ_MAX) * e), fz.qx || S.W / 2, fz.qy || S.H / 2, 0, 0);
      const bx = fzBound(0), by = fzBound(1); if (bx || by) fzMove(1, 0, 0, Math.abs(bx) < 0.3 ? bx : bx * e, Math.abs(by) < 0.3 ? by : by * e); }
    function family(kind, id, add, items, lines, caps) {
      const D = W.D, ro = W.radicalOrder(), g = kind === 'r' ? ro.groups[id] : null, part = g ? null : D.parts[id], ja = opt.lang === 'ja', U = scaleU(), [cx, cy] = centreXY(), thin = S.W < 720;
      const members = g ? g.chars : (partKanji[id] || []).slice().sort(ro.common), bands = []; for (const l of [5, 4, 3, 2, 1, 0]) { const m = members.filter((x) => ro.kLvl[x] === l); if (m.length || l > 0) bands.push({ l, m }); }
      const lvName = (l) => (l ? 'N' + l : L.noLevel), N = members.length;
      /* the family's name at the far end of the field: its forms, its name, what its numbers count, and its doors */
      const flesh = !g && part[0] === '月' ? ro.groups.find((x) => x.key === '肉') : null, rads = g ? [] : ro.groups.filter((x) => !x.none && (x.formIds.includes(id) || x === flesh));
      const head = (n2) => { const t = el('div', 'ttl'); t.append(el('b', g ? 'rad' : '', g ? g.label : part[0]));   /* (2026-11-24: a radical's sign stands in the figure's red, as the part it names does in every character below) */
        const nm = g ? (ja ? g.nameJa + (g.hintJa ? '（' + g.hintJa + '）' : '') : [g.nameJa, g.gloss].filter(Boolean).join('  ·  ')) : flesh ? (ja ? L.moonOrFlesh : [part[1], L.moonOrFlesh].filter(Boolean).join('  ·  ')) : ja ? part[1] || part[2] || '' : [part[1], part[2]].filter(Boolean).join('  ·  ');
        t.append(el('span', ja ? 'nm' : 'nm it', nm)); n2.append(t);
        const cnt = g ? [L.famChars(N)].concat(L.famCount(N, g.carry, g.words.length).split('　·　')) : [L.carriers(N)]; if (thin) { n2.append(el('div', 'cnt', cnt.slice(0, 2).join('　·　'))); if (cnt[2]) n2.append(el('div', 'cnt', cnt[2])); } else n2.append(el('div', 'cnt', cnt.join('　·　')));   // (what each number counts; on a narrow screen the second count has a line of its own)
        if (g && g.words.length) n2.append(doorRow(L.place, () => { W.goRadical(g.i); close(); }));
        for (const x of rads) n2.append(doorRow(L.asRad(x.ch + ' ' + (ja ? x.nameJa : x.gloss), x.chars.length), () => open('r', x.i))); };
      /* the room: from under the name to just above the sea of clouds (a phone: above the app's own corner buttons), between the two sides */
      const topY = thin ? 82 : 66, footY = thin ? (S.clear || []).reduce((y, q) => (q[1] > S.H * 0.6 && q[1] - 10 < y ? q[1] - 10 : y), S.H - S.foot - 18) : Math.min(S.H - S.foot - 22, S.H * 0.855) - 30, lab = thin ? 40 : 50, hw = Math.max(60, thin ? (S.W - 24 - lab) / 2 : Math.min(cx - 46 - lab, S.W - 72 - cx)), xc = thin ? cx + lab / 2 - 2 : cx;
      const centre = add({ key: 'f' + kind + id, kind: 'a', id, text: '', font: 'k', role: 'centre', tx: 0, ty: (topY - cy) / U, size: 12, depth: 620, dz: 0 }); caps.push({ of: centre, dy: 0, cls: 'cap fam', first: true, build: head });
      const pieces = new Map(members.map((x) => [x, add({ key: 'k' + x, kind: 'k', id: x, text: D.kanji[x][0], font: 'k', role: 'ring', tx: 0, ty: 0, size: 30, depth: 620, dz: 0, fx: 0, dz0: 0, delay: 0.1, ws: ((g ? W.fam[x].filter((wi) => ro.homeK[wi] === x) : []).concat(W.fam[x])).filter((wi, q, a) => a.indexOf(wi) === q), wsAll: null })]));
      for (const it of pieces.values()) { it.wsAll = it.ws; it.ws = it.ws.slice(0, 2); }   // (19 Dec) every word that carries the character, those that begin with it first: two at rest, all of them as the zoom makes room (famWords)   // (beneath a character: two of its words, those that begin with it first)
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
          row.m.forEach((x, j) => { const it = pieces.get(x); it.fx = small ? (at - (N - 1) / 2) * spread : (j - (c - 1) / 2) * p0 + off; it.pu = small ? spread : p0; if (j === 0) x0 = it.fx; it.dz0 = dz0; it.size = f.s0 / U; it.row = q; it.delay = 0.10 + q * 0.035 + j * 0.0008; at += 1; });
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
    function sentenceBlock(node, id) {
      const C = W.ctx, all = C && C.wordSent ? C.wordSent[id] : null; if (!all || !all.length) return;
      const skip = W.sentSkip && W.sentSkip[id], keep = all.map((x, q) => q).filter((q) => !(skip && skip.includes(all[q]))), list = keep.map((q) => all[q]); if (!list.length) return;   // (lead, 11-14) a sentence that reads the word otherwise is left out (一行: the party, いっこう)
      const w = W.D.words[id][0], box = el('div', 'cx'); let at = 0;
      const marksAll = C.wordSentAt ? C.wordSentAt[id] : null, marks = marksAll ? keep.map((q) => marksAll[q]) : null;
      const show = () => { box.textContent = ''; const row = C.sentences[list[at]], text = row[1], m = marks && marks[at], k = m ? m[0] : text.indexOf(w), len = m ? m[1] : w.length;   // the stored place of the word, so a bent form (持って for 持つ) is marked too
        if (k < 0) box.append(document.createTextNode(text)); else box.append(document.createTextNode(text.slice(0, k)), el('b', '', text.slice(k, k + len)), document.createTextNode(text.slice(k + len)));
        if (row[2] && row[0] !== -1) box.append(el('span', 'en', row[2]));   // one source stores its English in pieces and lower case: left out rather than shown badly
        const art = row[0] >= 0 ? C.articles[row[0]] : null, src = el('span', 'src', L.seenIn + '　' + (art ? art[1] : ({ '-1': 'SNOW T15 / T23', '-2': 'Tanaka Corpus', '-3': 'ja.wikinews' })[String(row[0])] || '')); if (list.length > 1) { const b = el('button', '', (at + 1) + ' / ' + list.length + '  →'); b.type = 'button'; b.title = L.ctxMore; b.addEventListener('click', (e) => { e.stopPropagation(); at = (at + 1) % list.length; show(); }); src.append(b); } box.append(src); };
      show(); node.append(box);
    }
    function hubCaption(node, ki) {
      const D = W.D, k = D.kanji[ki];
      node.append(el('div', 'kw', kGl(ki)));   // (truth round: as the kanji's line says it)
      node.append(el('div', 'yo', kRd(ki, [k[2].slice(0, 2).join('・'), k[3].slice(0, 1).map(kun).join('・')].filter(Boolean).join('　'))));
      if (k[5].length) { const row = el('div', 'pt'); k[5].slice(0, 4).forEach((p, n) => { if (n) row.append(el('span', 'plus', '＋')); const part = D.parts[p]; row.append(el('b', '', part[0]), el('i', '', part[2] || part[1] || '')); }); node.append(row); }
      const si = W.soundOf.get(ki); if (si != null && k[6] >= 0) { const fam = D.sound[si], row = el('div', 'kin'); row.append(el('span', 'tag', L.sound + ' ' + fam[1])); for (const x of fam[2]) { if (x === ki) continue; const b = el('button', '', D.kanji[x][0]); b.type = 'button'; b.title = kGl(x); b.addEventListener('click', (e) => { e.stopPropagation(); open('k', x); }); row.append(b); } node.append(row); }
    }

    /* ---------------------------------------------------------------- opening, moving on, letting go */
    function start(it, prev) {
      if (web.from && web.from.key === it.key && !S.reduced) { it.x.x = web.from.x; it.y.x = web.from.y; it.s.x = web.from.s; it.a.x = 1; it.born = true; web.from = null; return; }   // (19 Dec) opened from where it was clicked: it travels from there
      const old = prev && prev.get(it.key);
      if (web.from && it.role === 'centre' && !old) { const f = web.from; it.x.x = f.x; it.y.x = f.y; it.s.x = f.size || f.s || 24; it.a.x = 0.6; it.born = true; return; }   /* (20 Dec) a word opened from where it was touched (a word of the inlay, of a star's words): it grows from there */
      if (old) { it.x.x = old.x.x; it.y.x = old.y.x; it.s.x = old.s.x; it.a.x = old.a.x; it.born = true; return; }
      if (it.kind === 'w' && !(it.kIn > 0) && W.visAt[it.id] >= S.frame - 2) { const o = it.id * 5; it.x.x = W.vis[o]; it.y.x = W.vis[o + 1]; it.s.x = W.vis[o + 2]; it.a.x = Math.min(1, W.vis[o + 3] + 0.2); it.born = true; }
    }
    /* what is open keeps its view in its own step of the trail, for the way back to it: (19 Dec) a family its zoom; (21 Dec, design handoff: "A return restores the precise view and
     * selected word") a word its nearness, its place under the hand and its turn */
    function keepView() {
      const tc = web.cur && web.trail[web.trail.length - 1]; if (!tc || tc.kind !== web.cur.kind || tc.id !== web.cur.id) return;
      if (fam.on) tc.fz = { k: fz.k, ox: fz.ox, oy: fz.oy, z: fam.zTo };
      else if (wordView()) { tc.wz = wz.back ? { k: 1, ox: 0, oy: 0, yaw: rot.toYaw, pitch: rot.toPitch } : { k: wz.k, ox: wz.ox, oy: wz.oy, yaw: rot.toYaw, pitch: rot.toPitch }; tc.deep = deepSnap(); }   /* (21 Dec) and the steps of the deeper view over it, for "This word's sky" and one step back */
    }
    /* (21 Dec) A RETURN ADDRESS FOR THE SEARCH. A word (a family, a part) reached by the search flies the sky away first, and one step back from it used to close it where the search had
     * flown. Before the search goes, the view it leaves is kept: the sky's eye, its nearness, its turn and the touched star (sky-world.js W.starSnap), and whatever was open, with its own
     * view (keepView). The first step of what the search opens carries it (web.retNext, taken by open), and one step back from that step goes there (back, goRet). */
    function retNow() { const r = { star: W.starSnap ? W.starSnap() : null, trail: null }; if (web.cur) { keepView(); r.trail = web.trail.map((t) => Object.assign({}, t)); } return r; }
    function goRet(r) { if (r.star && W.starRestore) W.starRestore(r.star); const t = r.trail; if (!t || !t.length) return; const last = t[t.length - 1]; web.trail = t; web.backing = true; try { open(last.kind, last.id); } finally { web.backing = false; } }
    function open(kind, id, samePlace) {
      if (!W.ready) return;
      keepView(); if (deepOn()) { deep.stack = []; deepDraw(false, null, true); }
      if (kind === 'r') { const g = W.radicalOrder().groups[id]; if (!g || g.none) return;   // (the arc of words with no character, or of characters with no radical, is not a family)
        if (g.chars.length === 1) { kind = 'k'; id = g.chars[0]; }   // a family of one is its one character
        else if (g.words.length && !(web.cur && web.cur.kind === 'r' && web.cur.id === id)) W.goRadical(id); }   // a family is a place: the eye goes there, and the family opens in its own light
      const prev = web.items; if (!samePlace) { if (!(web.cur && web.cur.kind === kind && web.cur.id === id)) web.page = 0; }
      rot.toYaw = 0; rot.toPitch = 0; W.signFocus = -1; W.overFocus = -1; if (wz.k !== 1 || wz.ox || wz.oy) { wzReset(); wz.back = false; }   /* (20 Dec) a word opened from a zoomed one starts whole; the one it was keeps its place on the screen and the new one grows from there */
      const c = build(kind, id), next = new Map(); fam.on = !!c.fam; if (c.fam) W.famG = kind === 'r' ? id : -1;
      { const sv = c.fam && web.backing ? (web.trail.find((t) => t.kind === kind && t.id === id) || {}).fz : null; fzReset(); if (sv) { fz.k = sv.k; fz.ox = sv.ox; fz.oy = sv.oy; fam.z.x = fam.zTo = sv.z; fam.z.v = 0; } }   // (19 Dec) back in a family: as he left it
      const deepBackTo = kind === 'w' && !c.fam && web.backing ? (web.trail.find((t) => t.kind === kind && t.id === id) || {}).deep : null;
      { const sv = kind === 'w' && !c.fam && web.backing ? (web.trail.find((t) => t.kind === kind && t.id === id) || {}).wz : null; if (sv) { wz.k = sv.k; wz.ox = sv.ox; wz.oy = sv.oy; wz.at = S.t; rot.toYaw = sv.yaw; rot.toPitch = sv.pitch; } }   /* (21 Dec) back in a word: as he left it */
      for (const it of c.items) { start(it, prev); next.set(it.key, it); }
      for (const [key, it] of prev) if (!next.has(key)) { it.leavingAt = S.t; web.leaving.push(it); }
      for (const cap of web.caps) cap.node.remove();
      web.caps = c.caps.map((cp) => { const node = el('div', cp.cls); cp.build(node); if (cp.first) ui.insertBefore(node, reach); else ui.append(node); return Object.assign(cp, { node }); });   // (a family's name and its doors come before the list of its characters for the keyboard)
      if (c.fit) c.fit(); tools.classList.toggle('away', S.W < 720);
      for (const l of web.lines) if (!next.has(l.a.key) || !next.has(l.b.key) || next.get(l.a.key) !== l.a) web.linesOut.push(l);
      web.items = next; web.lines = c.lines.map((l) => Object.assign(l, { p: { x: 0, v: 0 } })); web.cur = { kind, id, t0: S.t };
      web.taken = new Set(); for (const it of next.values()) if (it.kind === 'w') web.taken.add(it.id); for (const it of web.leaving) if (it.kind === 'w') web.taken.add(it.id);
      web.takenG = new Set(); for (const it of next.values()) if (it.kind === 'g') web.takenG.add(it.id);
      if (kind === 'w' && web.walk[web.walk.length - 1] !== id) { web.walk.push(id); if (web.walk.length > 60) web.walk.shift(); }
      const label = kind === 'w' ? W.D.words[id][0] : kind === 'k' ? W.D.kanji[id][0] : kind === 'g' ? W.gramById.get(id).p : kind === 'r' ? W.radicalOrder().groups[id].ch : W.D.parts[id][0], at = web.trail.findIndex((t) => t.kind === kind && t.id === id);
      if (at >= 0) web.trail.length = at + 1; else web.trail.push(Object.assign({ kind, id, label }, !web.trail.length && web.retNext ? { ret: web.retNext } : null)); web.retNext = null; if (web.trail.length > 7) web.trail.splice(0, web.trail.length - 7);
      drawTrail(); buildLegend(kind, c.lines); legend.classList.add('on'); hinted = true; setTip(null);
      for (const cp of web.caps) if (cp.of.role === 'hub' && !cp.left && S.W >= 720) cp.of.capH = cp.node.offsetHeight / scaleU() + 6;   // a line to a word below a character starts under that character's note, never through it
      refreshReach(); { const hubs = c.items.filter((it) => it.role === 'hub').map((it) => it.text + (it.sayAs ? ' ' + it.sayAs : it.kind === 'k' && kGl(it.id) ? ' ' + kGl(it.id) : '')).join(', '), nRel = c.items.filter((it) => it.kind === 'w' && it.role !== 'centre').length; say.textContent = kind === 'r' || kind === 'p' ? L.sayOpenFam(kind === 'r' ? W.radicalOrder().groups[id].label + ' ' + W.radicalOrder().groups[id].name : label, c.count) : L.sayOpen(label + (kind === 'w' && glossOf(id) ? ' (' + glossOf(id) + ')' : ''), hubs, nRel); }
      if (opt.onState) opt.onState({ open: true, kind, id, label });
      if (deepBackTo && deepBackTo.length) { deep.stack = deepBackTo.map((e) => Object.assign({}, e)); deep.t0 = S.t; deepDraw(false, null, true); }
    }
    /* (19 Dec, John: "currently, when you click you just get pushed back out to a previous layer") ONE LAYER PER STEP. Escape, or a click on the empty sky of a word or a character, goes
     * back one step along the trail: from a character opened out of a whole family, to that family as he left it (its zoom kept); from the first layer, back to the sky. */
    function back() { if (!web.cur) return false; web.pend = null; if (deepBack()) return true; const n = web.trail.length; if (n > 1) { const t = web.trail[n - 2]; web.backing = true; try { open(t.kind, t.id); } finally { web.backing = false; } return true; } const r = web.trail[0] && web.trail[0].ret; close(); if (r) goRet(r); return true; }   /* (21 Dec) the first step of what the search opened goes back to the view from before the search */
    /* (19 Dec) Enter a constellation from the sky: the eye flies to frame it (starFrame), and when it has come there, its whole family opens, laid out in the middle of the view. */
    function enterCon(ci) { const st = W.star, c = st && st.ok ? st.cons[ci] : null; if (!c) return false; const gi = W.radicalOrder().groups.findIndex((g) => g.key === c.key && !g.none);
      hideWordCard(); if (web.cur) close(); W.starFrame(ci); if (gi >= 0) web.pend = { t0: S.t, fn: () => { open('r', gi); web.fromStar = !!web.cur; } }; return true; }
    web.enterCon = enterCon;
    function close() {
      if (!web.cur) return; deepShut(); wzReset(); wz.back = false; for (const it of web.items.values()) { it.leavingAt = S.t; it.home = true; web.leaving.push(it); }
      web.takenG = new Set(); web.items = new Map(); for (const l of web.lines) web.linesOut.push(l); web.lines = []; fam.on = false; fzReset(); web.pend = null; W.signFocus = -1; W.overFocus = -1; for (const cap of web.caps) cap.node.remove(); web.caps = []; web.cur = null; web.trail = []; if (web.fromStar) { web.fromStar = false; if (W.lens !== 'star' && W.star && W.star.ok) W.setLens('star'); } /* (builder 4: a family opened from its title among the stars closes back among the stars) */ drawTrail(); legend.classList.remove('on'); tools.classList.remove('away');
      reachSig = ''; refreshReach(true); say.textContent = L.sayBack;
      finishWallVisit();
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
        st.trail.forEach((k, n) => { trailEl.append(el('span', 'sep')); const isW = k != null && typeof k === 'object', b = el('button', '', isW ? String(W.D.words[k.w][0]).split(/[;；、(（]/)[0].trim() : W.D.kanji[k][0]); b.type = 'button'; if (n === st.trail.length - 1) b.setAttribute('aria-current', 'true'); b.addEventListener('click', (e) => { e.stopPropagation(); if (isW) W.starWordOpen(k.w, { back: n }); else W.starGo(k); }); trailEl.append(b); });   // (star6: the way he came holds the words he opened as well as the kanji he went to; each is one step back to that place)
        finish(); return; }
      if (!web.trail.length) { trailEl.classList.remove('on'); return; }
      const home = el('button', '', L.sky); home.type = 'button'; home.title = L.back; home.addEventListener('click', (e) => { e.stopPropagation(); close(); }); trailEl.append(el('span', 'knot'), home);
      const dsteps = deepOn() ? deep.stack.map((e, q) => ({ e, q })).filter((x) => x.e.step === 3) : [];
      web.trail.forEach((t, n) => { trailEl.append(el('span', 'sep')); const b = el('button', '', t.label), last = n === web.trail.length - 1; b.type = 'button'; if (last && !dsteps.length) b.setAttribute('aria-current', 'true'); b.addEventListener('click', (e) => { e.stopPropagation(); if (last && deepOn()) { deepBack(); return; } web.pend = null; web.backing = true; try { open(t.kind, t.id); } finally { web.backing = false; } }); trailEl.append(b); });
      dsteps.forEach(({ e, q }, n) => { trailEl.append(el('span', 'sep')); const b = el('button', '', e.pair ? W.D.words[e.pair.w2][0] : W.D.kanji[e.ki][0]); b.type = 'button'; if (n === dsteps.length - 1) b.setAttribute('aria-current', 'true'); b.addEventListener('click', (ev) => { ev.stopPropagation(); deepTo(q + 1); }); trailEl.append(b); });   /* (21 Dec) the deeper view's step 3 has its crumb (言語 > 言, as the design draws it); step 2 lies under the word's own */   /* (21 Dec) an earlier step of the trail comes back as he left it, a family with its zoom, a word with its nearness and turn (keepView), as one step back does */
      finish();
    }
    const target = (kind, id) => (kind === 'g' ? { kind: 'grammar' } : kind === 'w' ? { kind: 'word', word: W.D.words[id][0], reading: W.D.words[id][1] } : { kind: 'kanji', char: W.D.kanji[id][0] });
    function canOpen(kind, id) { if (kind !== 'w' && kind !== 'k') return false; return opt.canOpen ? !!opt.canOpen(target(kind, id)) : !!opt.onOpen; }
    function openPage(kind, id) { if (!canOpen(kind, id)) return; const D = W.D; if (opt.onOpen) opt.onOpen(kind === 'w' ? { kind: 'word', word: D.words[id][0], reading: D.words[id][1] } : { kind: 'kanji', char: D.kanji[id][0] }); }
    web.isOpen = () => !!web.cur; web.open = open; web.close = close; web.back = back; web.famOpen = () => !!web.cur && fam.on;
    web.openFamily = (gi) => { if (W.tgt.ov > 0.5) W.setOver(false); open('r', gi); };   // from the chart: the eye comes down at the group's place, and its whole family opens
    /* a whole family opened: the wheel (or the arrow keys) flies in along the field, as far as its farthest row */
    web.fly = (d) => { if (!web.cur || !fam.on) return false; fam.zTo = clamp(fam.zTo + d * 0.9, 0, fam.zMax); if (S.reduced) { fam.z.x = fam.zTo; fam.z.v = 0; } return true; };
    let conTap = { ci: -1, t: 0 };
    web.tap = (h, e) => {
      web.pend = null; web.retNext = null;   // (19 Dec) a touch of his own ends a way the search or an entered family was still to finish (and the search's return address with it)
      if (!h) { hideWordCard(); if (web.cur) { if (wordView()) { wordEmpty(e); return; } /* (21 Dec) the empty sky of an open word: one step back, as Escape is (see wordEmpty) */ if (fam.on) { famEmpty(e); return; } /* (21 Dec) and of a whole family too (see famEmpty) */ back(); } else if (W.lens === 'star' && W.star && W.star.ok) { if (W.star.wv) W.starBack(); else W.starLetGo(); } return; }   // (19 Dec, John: "when you click you just get pushed back out to a previous layer with zero connection at all to the click") (21 Dec: a click on the truly empty sky of a whole family is one step back too, see famEmpty; a click on its writing leaves it where it is.) In a word or a character opened from it, it is one step back, to the family as he left it   // a touch on the empty sky lets go of what was touched (star6: with a word open it is one step back, as Escape is; round 2: not in the first 0.7 s after the word opened, not where the click that opened it landed, and never by the second click of a double click: sky-world.js wordHeld, onUp)
      if (h.t === 'fw') { web.from = { key: 'w' + h.i, x: h.x, y: h.y, s: h.s }; open('w', h.i); return; }   // (19 Dec) a word listed under a character of a whole family opens where it stood: it grows from there into the middle
      if (h.t === 'sb') { enterCon(h.i); return; }   // (19 Dec) the body of a constellation: enter it
      if (h.t === 'vv') return;   // (star6) the open word itself: no door (its page is opened by the small door under it)
      if (h.t === 'vw') { W.starWordOpen(h.i, { letter: h.letter }); return; }   // (star6) a word beside the open word: that word opens
      if (h.t === 'vk') { W.starWordKanji(h.i); return; }   // (star6) one of the open word's kanji: the eye goes to that kanji
      if (h.t === 's') { if (W.star.sel === h.i && W.star.selA > 0.9) { if (!W.starMore()) open('k', h.i); } else W.starGo(h.i); return; }   // a star: it is framed with the nearest layers of its words; touched again, its next layer comes; after the last, its character opens
      /* (star6, his note 77) A word of the touched kanji: ONE touch opens the word itself, in the middle of the view (W.starWordOpen). It used to take one touch to read it at the foot and a second to fly
       * along it to its other kanji, so the word never opened. Only the partner kanji written past a word is still a flight: it is a kanji, and a touch on a kanji goes to that kanji. */
      if (h.t === 'sw') { if (h.mate && h.k >= 0) { hideWordCard(); say.textContent = L.sayAlong(W.D.words[h.i][0], W.D.kanji[h.k][0]); W.starAlong(h.i, h.k); } else W.starWordOpen(h.i, { letter: W.star.sel }); return; }
      if (h.t === 'sa') { const cc = W.star.cons[h.i], gi = cc ? W.radicalOrder().groups.findIndex((g) => g.key === cc.key && !g.none) : -1; if (gi >= 0) { open('r', gi); web.fromStar = !!web.cur; } else W.starFrame(h.i); return; }   // (builder 4) "see all" in a family's title: the whole family, every kanji of the radical
      if (h.t === 'sc') { enterCon(h.i); void conTap; return; }   // (19 Dec, John: "every major area in the sky should be able to be clickable and enter that area ... organized and front and center") the name of a constellation: one touch flies to it and opens its whole family, laid out (it used to brighten, and frame the figure at a second touch)
      if (h.t === 'w' && !web.cur && W.lens === 'star' && W.star && W.star.ok) { W.starWordOpen(h.i); return; }   // (star6) among the stars a word that floats opens at ONE touch, in the middle of the view (it used to take three: its line, a small card, the app's page)
      if (h.t === 'w') { if (!web.cur && W.lens === 'star' && W.star && W.star.ok && W.starWord(h.i)) { say.textContent = whyLine(h.i); starSeen = true; return; }   // among the stars a word's first touch lights its own line, both its stars and both their families, and says what it is made of; the second opens it
        open('w', h.i); return; }
      if (h.t === 'kw') { if (W.starKana && W.starKana(h.i)) { say.textContent = kanaLine(h.i); starSeen = true; } return; }   // a word of the river of kana: it says what it means in the line at the foot, and nothing more
      if (h.t === 'g') { open('g', h.i); return; }
      if (h.t === 'r') { open('r', h.i); return; }   // the sign of a radical group
      if (h.t === 'h') { open('k', h.i); return; }   // the head of a family: its character
      if (h.t === 'i') { const it = h.item; if (it.role === 'centre') { if (it.kind === 'w' || it.kind === 'k') openPage(it.kind, it.id); return; } if (it.kind === 'x') return; if (it.role === 'hub' && it.kind === 'k' && deepDoor(it.id)) return; /* (21 Dec) a character of the open word: both its families (the deeper view's step 2), that side first */ open(it.kind, it.id); }
    };
    web.pick = (px, py, slop) => { if (deepOn()) return null; if (fam.on && web.cur) for (const h of web.wsHits) if (Math.abs(px - h.x) <= h.w / 2 + Math.min(slop, 4) && Math.abs(py - h.y) <= h.h / 2 + Math.min(slop, 2)) return { t: 'fw', i: h.wi, x: h.x, y: h.y, s: h.s, id: 'fw' + h.wi };   // (19 Dec) a word listed under a character of a whole family
      let best = null; for (const it of web.items.values()) { if (it.a.x < 0.5 || it.kind === 'a' || it.kind === 'l' || it.kind === 'x' && it.role !== 'centre') continue; if (Math.abs(px - it.x.x) <= it.w / 2 + slop && Math.abs(py - it.y.x) <= it.s.x * 0.62 + slop) { if (!best || it.zz < best.zz) best = it; } } return best ? { t: 'i', item: best, id: best.key } : null; };

    /* ---------------------------------------------------------------- frame */
    web.update = (dt) => {
      if (!W.ready) return;
      if (deepOn() && deep.sig !== S.W + 'x' + S.H) deepDraw(false, null, true);
      if (web.pend && (!W.star || !W.star.fly || S.t - web.pend.t0 > 2.8)) { const f = web.pend.fn; web.pend = null; f(); }   /* (19 Dec) what was to follow a flight (an entered family, a found word): once the eye has come there */
      const u = scaleU(), [cx, cy] = centreXY(), t = web.cur ? S.t - web.cur.t0 : 0, pk = 0.35 * S.F;
      const wv = wordView() && !fam.on, wzOn = wv && wz.k > 1.02; if (wv) { wzStep(dt); wz.x0 = Infinity; wz.x1 = -Infinity; wz.y0 = Infinity; wz.y1 = -Infinity; } if (wzOn) { rot.toYaw = 0; rot.toPitch = 0; }   /* (20 Dec) the word's own zoom (wz); while it is nearer it does not turn and does not sway */
      const sway = S.reduced || fam.on || wzOn ? 0 : 1;   /* (19 Dec, "lock in place": a whole family no longer sways; it stays where it is and the hand alone moves it) */ spring(rot.yaw, rot.toYaw + sway * 0.05 * Math.sin(S.t * 0.33), 6, dt); spring(rot.pitch, rot.toPitch + sway * 0.022 * Math.sin(S.t * 0.26 + 1.1), 6, dt);
      const cyw = Math.cos(rot.yaw.x), syw = Math.sin(rot.yaw.x), cpt = Math.cos(rot.pitch.x), spt = Math.sin(rot.pitch.x), D0 = 1500;
      const cyR = Math.cos(rot.toYaw), syR = Math.sin(rot.toYaw), cpR = Math.cos(rot.toPitch), spR = Math.sin(rot.toPitch), restZ = (it) => it.ty * spR + (it.dz * cyR - it.tx * syR) * cpR;   /* (25 Dec) the same turn with the sway taken out of it */
      const famOn = fam.on && !!web.cur, pv = famOn ? fam.pivot - fam.z.x : 0; if (famOn) { if (S.reduced) { fam.z.x = fam.zTo; fam.z.v = 0; } else spring(fam.z, fam.zTo, 6, dt); }   // (a family turns about the middle of its depth, so its near rows and its far rows pass each other)
      if (famOn) fzStep(dt);
      for (const it of web.items.values()) {
        if (famOn) place1(it, fam.z.x, u, cx, cy); const flat = famOn && it.kind === 'a';   // (the family's name does not turn with its field)
        const dzr = it.dz - pv, x1 = flat ? it.tx : it.tx * cyw + dzr * syw, z1 = flat ? 0 : -it.tx * syw + dzr * cyw, y1 = flat ? it.ty : it.ty * cpt - z1 * spt, z2 = flat ? 0 : it.ty * spt + z1 * cpt + pv, k = D0 / (D0 + z2); it.zz = z2;
        const parK = famOn || wzOn ? 0 : pk / it.depth;   /* (19 Dec) and nothing of it drifts with the pointer resting over it */
        let X = cx + x1 * k * u - S.parS.x.x * parK, Y = cy + y1 * k * u + S.parS.y.x * parK, Sz = it.kind === 'l' ? 11 : Math.max(it.size * u * k, it.role === 'centre' ? 30 : it.fx != null ? 8 : 12);
        if (famOn) { it.base = Sz; X = X * fz.k + fz.ox; Y = Y * fz.k + fz.oy; Sz = famSz(Sz, it); } else it.base = 0;   // (19 Dec) the family's zoom: see fz
        if (wv) { if (it.kIn != null) it.out = wz.k < it.kIn; if (!it.out && it.kind !== 'a') { wz.x0 = Math.min(wz.x0, X - 90); wz.x1 = Math.max(wz.x1, X + 90); wz.y0 = Math.min(wz.y0, Y - 50); wz.y1 = Math.max(wz.y1, Y + 50); } X = X * wz.k + wz.ox; Y = Y * wz.k + wz.oy; Sz = wzSz(Sz); }   /* places by the zoom, writing by its square root; a folded word stands once the eye is near enough */
        if (wv) { const X0 = cx + it.tx * cyR * D0 / (D0 + restZ(it)) * u + dzr * syR * D0 / (D0 + restZ(it)) * u, Y0 = cy + (it.ty * cpR - (dzr * cyR - it.tx * syR) * spR) * D0 / (D0 + restZ(it)) * u; it.xr = X0 * wz.k + wz.ox; it.yr = Y0 * wz.k + wz.oy; it.sr = wzSz(Math.max(it.size * u * D0 / (D0 + restZ(it)), it.role === 'centre' ? 30 : it.fx != null ? 8 : 12)); } else it.xr = null;   /* (25 Dec) its place without the sway: famType measures there */
        if (!it.born) { const f = it.from, g = it.glyph; if (t < it.delay || (g && !g.of.born)) continue; it.born = true;
          if (S.reduced) { it.x.x = X; it.y.x = Y; it.s.x = Sz; }
          else if (g) { it.x.x = g.of.x.x + g.at * g.of.s.x; it.y.x = g.of.y.x; it.s.x = g.of.s.x * (g.k || 1); }   // on its own glyph inside the word
          else if (f) { it.x.x = f.x.x + (X - f.x.x) * 0.35; it.y.x = f.y.x + (Y - f.y.x) * 0.35; it.s.x = Sz * 0.9; } else { it.x.x = X; it.y.x = Y + 10; it.s.x = Sz * 0.94; } it.a.x = 0; }
        const om = it.glyph ? 6.2 : 7.5; spring(it.x, X, om, dt); spring(it.y, Y, om, dt); spring(it.s, Sz, om, dt); spring(it.a, it.out ? 0 : 1, it.out ? 10 : 6, dt); it.rest = Math.abs(it.x.v) + Math.abs(it.y.v) + Math.abs(it.s.v) < 0.6;
      }
      if (wv) for (const it of web.items.values()) { const m = it.mo; if (!m || it.kind !== 'a') continue; let vis = 0; if (!m.seen) m.seen = new Set(); m.seen.clear(); for (const o of web.items.values()) if (o.hub === m.hub && o.role === 'fam' && !o.out) { vis += 1; m.seen.add(o.id); } m.vis = vis; it.out = vis >= m.all; }   /* each fan's "more" says what is still to come, and goes once all has unfolded */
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
    function edge(it, tx, ty, pad) { const dx = tx - it.x.x, dy = ty - it.y.x, hw = it.w / 2 + pad, hh = (dy < 0 ? it.tT || it.s.x * 0.58 : it.tB || it.s.x * 0.58) + pad, k = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6); return k >= 1 ? [it.x.x, it.y.x] : [it.x.x + dx * k, it.y.x + dy * k]; }
    /* (19 Dec, John: "show all words in that constellation") The words beneath a character of a whole family. At rest two, as before. Zoomed in, every word that carries the character,
     * those that begin with it first, in as many rows as the room down to the next nearer row allows and in as many columns as the room beside it allows; where they still do not all fit,
     * the last place says how many more there are, and coming nearer shows them. Each word drawn is a door: a click opens it (web.pick, 'fw'). */
    const famMore = [];   /* (21 Dec) where each list's "+N" stands this frame: writing, not empty sky (famWriting) */
    function famWords(it, a) {
      const D = W.D, pal = S.pal, all = it.wsAll || it.ws, kw = smooth(35.5, 39, it.s.x) * a, sz = clamp(it.s.x * 0.3, 11, fam.on && fz.k > 1.02 ? 24 : 19), lh = sz * 1.3, y0 = it.y.x + it.s.x * 0.6 + 3 + sz * 0.66;
      let n = Math.min(2, all.length), cols = 1, more = 0;
      if (fam.on) {
        const pitch = (it.pu || it.s.x * 1.42) * (it.kk || 1) * fz.k;
        /* the room is down to the nearest character standing below in the same column, whatever row it is in (on a narrow screen one level runs over several lines); with nothing below,
         * the list runs on past the screen's edge, and the hand brings it up. At rest as near: no word is written over another character */
        let below = Infinity; for (const o of web.items.values()) { if (o === it || o.kind !== 'k' || o.out || o.a.x < 0.3 || o.y.x <= it.y.x + 1 || Math.abs(o.x.x - it.x.x) > pitch * 0.5 + o.s.x * 0.45) continue; below = Math.min(below, o.y.x - o.s.x * 0.62); }
        const fit = below === Infinity ? all.length : Math.max(0, Math.floor((below - y0 - 2) / lh));
        if (fz.k <= 1.02 || all.length <= 2) n = Math.min(n, fit);
        else {
          let wm = 0; for (let q = 0; q < Math.min(all.length, 60); q += 1) wm = Math.max(wm, Array.from(D.words[all[q]][0]).length); cols = clamp(Math.floor((pitch - 8) / (wm * sz * 1.04 + sz * 0.9)), 1, 6);
          const cap = fit * cols; if (cap >= all.length) n = all.length; else if (cap <= 0) n = 0; else { n = cap - 1; more = all.length - n; } } }
      const cw = cols > 1 ? ((it.pu || it.s.x * 1.42) * (it.kk || 1) * fz.k) / cols : 0;
      for (let j = 0; j < n + (more ? 1 : 0); j += 1) { const r = Math.floor(j / cols), c = j % cols, x = it.x.x + (c - (cols - 1) / 2) * cw, y = y0 + r * lh; if (y > S.H + lh) break;
        if (j === n) { const t = '＋' + more, sp = W.spriteFor('fwmore' + more, t, 'w', sz * 0.82 * S.dpr, null, 300); if (sp) { W.pushLabel(x, y, sz * 0.82, sp, 0, pal.text, 0.5 * kw, pal.mark, 0, 0); if (kw > 0.3) famMore.push({ x, y, w: t.length * sz * 0.9, h: sz * 1.25 }); } break; }
        const wi = all[j], sw = W.spriteFor(wi, D.words[wi][0], 'w', sz * S.dpr, null, 300); if (!sw && !W.hasBase(wi)) continue;
        const bx = W.pushLabel(x, y, sz, sw, wi, pal.text, 0.74 * kw, pal.mark, 0, 0); if (kw > 0.5 && y > -lh && y < S.H) web.wsHits.push({ wi, x, y, w: bx ? bx.w - (sw ? 24 * sz / sw.px : sz * 0.5) : Array.from(D.words[wi][0]).length * sz, h: sz * 1.25, s: sz, k: it.id }); }
    }
    /* (20 Dec, John: "I like the design of the first one but need the depth and fullness of the second one") THE WORD'S ONE VIEW is this map, with the type of the column view set into it:
     * the word in its gold, its reading over each of its kanji, and under it its meaning, its level, how it is made, its doors and a sentence (wordBody, the same type as the column view's,
     * so the door to the living strokes is the same door); each word fanned out from one of its kanji carries its reading over it and its meaning under it (famType); each fan ends in how
     * many more words there are and where they all are. TB: where each piece of type stands this frame, so a test can see that no writing lies over other writing. */
    const goldC = [1, 1, 1], dimC = [1, 1, 1], TB = [], TBp = [], capR = [], uiR = []; let tbMute = false, tbX = 0, tbY = 0;
    /* (20 Dec) a nearer word passes under the controls that stay put (the trail, the app's buttons, the side tools): what lies under one steps back to a trace, so no writing stands over theirs */
    const shown = (n) => { if (!n) return false; const cs = getComputedStyle(n); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.1; };   /* (a control hidden while a word is open is no control: the phone's side tools) */
    const uiHush = (it) => { if (!uiR.length || !wordView() || wz.k <= 1.02) return 1; const s = it.s.x, hw = Math.max(it.w || 0, s * 2, 110) / 2, x0 = Math.min(it.x.x - hw, it.gb ? it.gb[0] : Infinity), x1 = Math.max(it.x.x + hw, it.gb ? it.gb[1] : -Infinity), y0 = it.y.x - s * 0.6 - 18, y1 = it.y.x + s * 0.6 + 24; for (const r of uiR) if (x1 > r.x0 && x0 < r.x1 && y1 > r.y0 && y0 < r.y1) return 0.1; return 1; };   /* (its meaning as far as it reached last frame) */
    const wordView = () => !!web.cur && web.cur.kind === 'w';
    const moreLeft = (m, n) => (m.pool ? m.pool.filter((x) => !(m.seen ? m.seen.has(x) : m.fan.indexOf(x) >= 0 && m.fan.indexOf(x) < n)).length : Math.max(0, m.all - n));   // (fix 2: the words it shows are those standing now, wherever they are in its order: a word folded for want of room is one more)   // (fix 1) of the character's family at the learner's level (the pool its own steps count), the words its fan does not yet show (the fan shows its first n)
    const moreGo = (n, ch) => (opt.lang === 'ja' ? (n > 0 ? 'ほか ' + n + '語' : ch + ' へ') + '  \u203a' : (n > 0 ? n + ' more' : 'go to ' + ch) + '  \u203a');   // (fix 2, the design lead's re-review item 1: the two totals short; the level is said once, on the door to the families, see wordBody)
    const moreSay = (n, ch, lv) => (opt.lang === 'ja' ? ch + 'の言葉 ほか ' + n + '語' + (lv ? '（N' + lv + '）' : '') : n + ' more with ' + ch + (lv ? ' at N' + lv : '') + ', go to ' + ch);
    function moreSet(b, m, n) { b.textContent = moreGo(n, m.ch); const say = moreSay(n, m.ch, lvSel()); b.setAttribute('aria-label', say); b.title = say; b.dataset.ch = m.ch; b.dataset.n = String(n); }
    const tb = (x, y, w, h, k, id) => { if (tbMute || TB.length >= 600) return null; const b = { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2, k, id, sx: tbX, sy: tbY }; TB.push(b); return b; };
    web.typeBoxes = () => TB.slice();
    function wordBody(node, wi) {
      const w = W.D.words[wi], line = whyLine(wi), cut = line.indexOf('　·　'), gl = glossOf(wi);
      node.style.width = Math.round(Math.min(430, S.W - 28)) + 'px';   /* as wide as the column view's type (its capW), so its doors stand side by side */
      if (gl) node.append(el('div', 'gl', gl));
      const mk = el('div', 'mk'); if (w[3]) mk.append(el('span', 'tag', 'N' + w[3])); if (cut >= 0) mk.append(document.createTextNode(line.slice(cut + 3))); if (mk.firstChild) node.append(mk);   // (a word with no level carries no tag; one with no line of how it is made has no such line)
      const row = el('div'); row.style.cssText = 'display:inline-flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;';
      if (canOpen('w', wi)) { const b = el('button', 'act', L.open + '  →'); b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); openPage('w', wi); }); row.append(b); }
      if (deepKs(wi).length) { const lv = lvSel(), fb = el('button', 'act', (opt.lang === 'ja' ? '言葉の家族' + (lv ? '（N' + lv + '）' : '') : 'Word families' + (lv ? ' at N' + lv : '')) + '  →');   /* (fix 2: the learner's level, said once, on the door to the families it filters; the totals beside each kanji are short) */ fb.type = 'button'; fb.dataset.door = 'families'; fb.addEventListener('click', (e) => { e.stopPropagation(); deepDoor(null); }); row.append(fb); }   /* (21 Dec) the named door into the deeper view */
      const lw = el('button', 'act', opt.lang === 'ja' ? '中に入る  →' : 'Step inside  →'); lw.type = 'button';
      lw.addEventListener('click', (e) => { e.stopPropagation(); const skyWord = hand ? mapWordPrint(wi) : null;   /* (D's hand-off, kept: the letters of the word the sky holds, the one it was entered through, and where they stand) */
        if (skyWord) lw.dispatchEvent(new CustomEvent('bunki:sky-dive', { bubbles: true, composed: true, detail: { text: w[0], skyWord } })); else window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { text: w[0] } })); });
      row.append(lw); if (!shortWide()) sentenceBlock(node, wi); node.append(row);   /* (fix 2: on a short wide screen the sentence waits for the families, where it is shown) */   /* (the doors last, as under the column view: the look's own rules for them, a thumb's height on a phone, hold) */
    }
    /* the same evidence as skyWordPrint, read from the map: the kanji of the word that are stars and carry it, the one it was entered through, and the frame they stand in when it is at rest */
    function mapWordPrint(wi) {
      const c = wordView() && web.cur.id === wi ? web.items.get('w' + wi) : null, word = W.D.words[wi]; if (!c || !word || S.dead || S.paused) return null;
      const text = String(word[0]), chars = Array.from(text), st = W.star, letters = new Set(); let origin = '';
      for (const ch of chars) { const k = W.byKanji.get(ch); if (k == null || !(word[4] || []).includes(k) || (st && st.words && !(st.words[k] || []).includes(wi))) continue; letters.add(ch); if (k === web.letter) origin = ch; }
      const out = { term: text, reading: (W.readShown ? W.readShown(wi).whole : rdS(wi)) || '', letters: [...letters], origin };
      if (letters.size && !S.reduced && c.rest && c.a.x > 0.98) { const box = wrap.getBoundingClientRect(); if (Math.round(box.width) === S.W && Math.round(box.height) === S.H) out.frame = { left: box.left, top: box.top, width: box.width, height: box.height, y: c.y.x, size: c.s.x, glyphs: chars.map((ch, i) => ({ ch, x: c.x.x + (i - (chars.length - 1) / 2) * c.s.x })) }; }
      return out;
    }
    /* the open word: each kanji in the gold of the column view (its own word in the full mark colour), kana in the colour of the type; its reading over each kanji, or one across it */
    function centreWord(it, a) {
      const pal = S.pal, tc = pal.text, mk = pal.mark, tf = pal.textFar, wi = it.id, chars = Array.from(it.text), n = chars.length, s = it.s.x, d = S.dpr, px = it.size * scaleU() * d, own = W.front && W.front[wi] === 1, kc = own ? 1 : 0.62, rest = it.rest && !it.leavingAt;
      goldC[0] = lerp(tc[0], mk[0], kc); goldC[1] = lerp(tc[1], mk[1], kc); goldC[2] = lerp(tc[2], mk[2], kc); dimC[0] = lerp(tc[0], tf[0], 0.3); dimC[1] = lerp(tc[1], tf[1], 0.3); dimC[2] = lerp(tc[2], tf[2], 0.3);
      const sps = chars.map((ch) => W.spriteFor('wg' + ch, ch, 'w', Math.min(px, 226), null, 2500, true)); if (sps.some((sp) => !sp)) return false;
      for (let i = 0; i < n; i += 1) { const x = it.x.x + (i - (n - 1) / 2) * s, sp = sps[i], col = HAN.test(chars[i]) ? goldC : tc;
        if (s >= 15) W.pushLabel(x, it.y.x + s * 0.015, s * 1.035, sp, 0, pal.c[0], 0.66 * a, pal.c[0], 0.66 * a, 3.0);
        W.pushLabel(x, it.y.x, s, sp, 0, col, a, mk, 0, 0, null, rest); }
      it.w = n * s; if (it.a.x > 0.5) tb(it.x.x, it.y.x, n * s, s * 0.92, 'word', wi);
      const rd = W.readShown ? W.readShown(wi) : { kind: rdS(wi) ? 'plain' : 'none', whole: rdS(wi), per: [] }, rs = clamp(s * 0.27, 11, 26), rsPx = clamp(it.size * scaleU() * 0.27, 11, 26) * d, y = it.y.x - s * 0.6 - rs * 0.72, ra = 0.95 * a * smooth(0.45, 0.95, it.a.x);
      if (ra < 0.02) return true;
      const one = (key, text, x) => { const sr = W.spriteFor(key, text, 'w', rsPx, null, 700, true); if (!sr) return; if (W.pushKno) W.pushKno(x, y, rs, sr, ra); W.pushLabel(x, y, rs, sr, 0, dimC, ra, mk, 0, 0); if (it.a.x > 0.5) tb(x, y, W.spW ? W.spW(sr, rs) : text.length * rs, rs * 0.9, 'rd', wi); };
      if (rd.kind === 'split') { let f = 1; for (let q = 0; q + 1 < rd.per.length; q += 1) { const A = rd.per[q], B = rd.per[q + 1], need = (A.text.length + B.text.length) * rs / 2, room = (B.i - A.i) * s - 6; if (need > room) f = Math.min(f, room / need); }
        if (f >= 0.999) { for (const p of rd.per) one('wmr' + wi + '.' + p.i, p.text, it.x.x + (p.i - (n - 1) / 2) * s); return true; } }
      if (rd.whole) { one('wmr' + wi, rd.whole, it.x.x); if (rd.kind === 'whole') { const x0 = it.x.x - n * s / 2 + s * 0.06, x1 = it.x.x + n * s / 2 - s * 0.06, yl = y + rs * 0.62 + 2; W.pushLine(x0, yl, x1, yl, 0, 0.9, dimC, 0.5 * ra, 1); W.pushLine(x0, yl, x0, yl + 6, 0, 0.9, dimC, 0.5 * ra, 1); W.pushLine(x1, yl, x1, yl + 6, 0, 0.9, dimC, 0.5 * ra, 1); } }
      return true;
    }
    /* a word fanned out from one of its kanji: its reading over it, its meaning under it. At rest the meaning is quiet; coming nearer (fz.k, the zoom of the word view) brings it up */
    function famType(it, a) {
      const pal = S.pal, wi = it.id, s = it.s.x, d = S.dpr, u = scaleU(), near = wordNear(), rs = clamp(s * 0.46, 10, 15), gs = clamp(s * 0.56, 11.5, 16), rd = rdS(wi), base = it.size * u * (near > 0 ? 1 : 1);
      if (it.a.x > 0.5) tb(it.x.x, it.y.x, it.w, s * 0.92, 'word', wi);
      if (rd) { const sr = W.spriteFor('war' + wi, rd, 'w', clamp(base * 0.46, 10, 15) * d, null, 540, true); if (sr) { const y = it.y.x - s * 0.6 - rs * 0.62; if (W.pushKno) W.pushKno(it.x.x, y, rs, sr, 0.9 * a); W.pushLabel(it.x.x, y, rs, sr, 0, dimC, 0.9 * a, pal.mark, 0, 0); if (it.a.x > 0.5) tb(it.x.x, y, W.spW ? W.spW(sr, rs) : rd.length * rs, rs * 0.9, 'rd', wi); it.tT = s * 0.6 + rs * 1.2; } }
      const sides = (x, y0, y1, still) => { let L = 8, R = S.W - (S.W < 720 ? 8 : 70);
        for (const bs of [TBp, capR]) for (const b of bs) { if (b.id === wi && (b.k === 'gl' || b.k === 'word' || b.k === 'rd')) continue; const sx = still ? b.sx || 0 : 0, sy = still ? b.sy || 0 : 0; if (b.y1 - sy < y0 || b.y0 - sy > y1) continue; const mid = b.k === 'gl' && b.wx != null ? (b.wx - sx + x) / 2 : null;   /* another meaning on the same line: each has half the way between their words */
          if (mid != null) { if (b.wx - sx <= x) L = Math.max(L, mid + 4); else R = Math.min(R, mid - 4); } else if (b.x1 - sx <= x) L = Math.max(L, b.x1 - sx); else if (b.x0 - sx >= x) R = Math.min(R, b.x0 - sx); }
        return [L, R]; };
      const X = it.x.x, gy0 = it.y.x + s * 0.6, [L0, R0] = sides(X, gy0, gy0 + gs * 1.4, false);
      /* (25 Dec) What a meaning has room for is measured where its word stands at rest, not at this moment of the sway: a meaning that only just fits is written out or is not, and
       * its word does not fold away some seconds after it came. */
      const Xr = X - tbX, sr = it.xr == null ? s : it.sr, gr = clamp(sr * 0.56, 11.5, 16), yr = it.y.x - tbY + sr * 0.6, [Lr, Rr] = sides(Xr, yr, yr + gr * 1.4, true);
      const ww = Math.max(it.w || 0, s), room = Math.max(44, Math.min(Rr - Lr - 12, 2 * Math.min(Xr - Lr, Rr - Xr) - 12 + ww)), g = W.wordGloss ? W.wordGloss(wi, gr, room) : glossOf(wi); it.cutG = /\u2026$/.test(g || '');   /* (fix 2: a meaning cut short is no whole meaning: fitCull folds its word) */   /* (it may slide toward the free side as far as it still stands under its word) */
      if (g) { let sg = W.spriteFor('wvg' + wi + ':' + g.length, g, 'e', clamp(base * 0.56, 11.5, 16) * d, null, 520, true); if (sg) it.sgL = sg; else sg = it.sgL;   /* (until the picture of a meaning cut to new room is drawn, the last one stands) */
        if (sg) { const y = it.y.x + s * 0.6 + gs * 0.7, ga = a * lerp(0.62, 0.95, near), gw = W.spW ? W.spW(sg, gs) : g.length * gs * 0.5, slide = Math.max(0, (gw - ww) / 2), gx = clamp(clamp(X, L0 + 6 + gw / 2, R0 - 6 - gw / 2), X - slide, X + slide);
        if (W.pushKno) W.pushKno(gx, y, gs, sg, ga); W.pushLabel(gx, y, gs, sg, 0, near > 0.5 ? pal.text : dimC, ga, pal.mark, 0, 0); if (it.a.x > 0.5) { const gb = tb(gx, y, gw, gs * 0.95, 'gl', wi); if (gb) gb.wx = X; } it.tB = s * 0.6 + gs * 1.3; it.gb = [gx - gw / 2, gx + gw / 2]; } }
    }
    /* (20 Dec, John: "offer two layers of depth") THE WORD UNDER THE HAND. An open word has a zoom of its own on the screen, wz.k about the corner, moved by wz.ox, wz.oy, as a whole
     * family has (the same hand: a pinch on the pad or on glass is applied in the event itself, so what lies under the fingers stays there; a notch of a mouse wheel is spread over
     * about 60 ms; two fingers on the pad or a drag move it). Places grow with the zoom and writing grows only by its square root, so coming nearer makes room: the meanings come up to
     * full, and each fan's "N more" unfolds into every word of that kanji, column after column (row after row on a phone), each one a door that opens from where it stands. Going back
     * out, they fold away again. Zoomed in, the hand moves the word instead of turning it (turning and zooming would fight; the zoom wins). Escape goes back one layer at a time. */
    const wz = { k: 1, ox: 0, oy: 0, at: -9, q: 0, qx: 0, qy: 0, x0: 0, x1: 0, y0: 0, y1: 0 };
    const WZ_MAX = 5;
    const wzSz = (sz) => sz * Math.sqrt(Math.max(1, wz.k)) * (wz.k < 1 ? wz.k : 1);
    const wordNear = () => (wordView() && wz.k > 1 ? clamp((wz.k - 1) / 1, 0, 1) : 0);
    function wzReset() { wz.k = 1; wz.ox = 0; wz.oy = 0; wz.q = 0; }
    function wzMove(f, px, py, dx, dy) { const k0 = wz.k; wz.k *= f; wz.ox = px + (wz.ox - px) * f + dx; wz.oy = py + (wz.oy - py) * f + dy; const g = Math.sqrt(Math.max(1, wz.k)) / Math.sqrt(Math.max(1, k0));
      const mv = (it) => { it.x.x = px + (it.x.x - px) * f + dx; it.y.x = py + (it.y.x - py) * f + dy; it.x.v *= f; it.y.v *= f; if (it.kind !== 'l') it.s.x *= g; };
      for (const it of web.items.values()) mv(it); }
    const wzSoft = (f) => { const k1 = wz.k * f; if (f < 1 && k1 < 1) return Math.pow(f, wz.k < 1 ? 0.28 : 0.5); if (f > 1 && k1 > WZ_MAX) return Math.pow(f, 0.25); return f; };
    const wzBound = (axis) => { const span = axis ? S.H : S.W, lo = axis ? wz.y0 : wz.x0, hi = axis ? wz.y1 : wz.x1, k = Math.max(1, wz.k), o = axis ? wz.oy : wz.ox, m = 40, a = lo * k + o, b = hi * k + o;   /* how far the zoomed word lies past where its writing ends, on one axis (0 inside) */
      if (b - a <= span - 2 * m) return 0; return a > m ? m - a : b < span - m ? span - m - b : 0; };
    web.wordZoom = (dz, x, y, kind) => { if (!wordView() || !dz) return false; wz.at = S.t;
      if (kind === 'mouse' && !S.reduced) { wz.q += dz; wz.qx = x; wz.qy = y; return true; }
      wz.qx = x; wz.qy = y; wzMove(wzSoft(Math.exp(dz)), x, y, 0, 0); return true; };   /* (past the nearest it springs back about the hand, not the middle) */
    web.wordPan = (dx, dy) => { if (!wordView() || wz.k <= 1.02) return false; wz.at = S.t; const rx = wzBound(0), ry = wzBound(1); wzMove(1, 0, 0, dx * (rx && Math.sign(dx) !== Math.sign(rx) ? 0.35 : 1), dy * (ry && Math.sign(dy) !== Math.sign(ry) ? 0.35 : 1)); return true; };
    web.wordBack = () => { if (deepOn()) return deepBack(); if (!wordView() || wz.k <= 1.02) return false; wz.back = true; wz.at = -9; return true; };   /* Escape: from nearer back to the whole word first; once there, the next one closes it */
    web.wordZoomed = () => ({ k: wz.k, ox: wz.ox, oy: wz.oy });
    /* (21 Dec, John: "clicking empty sky no longer closes open a word. There's no reason to not keep that. We should always be able to click and open sky and go back to an open word, or
     * go back one layer at any point ... Escape also as an option is great, but to click out of it also is great") THE EMPTY SKY OF AN OPEN WORD IS ONE STEP BACK, as Escape is: from nearer
     * to the whole word, from the whole word one step along the trail, from the first word to the sky. On 20 Dec a click there did nothing, for the reason of 19 Dec ("when you click you
     * just get pushed back out to a previous layer with zero connection at all to the click": a click on writing the sky could not pick counted as empty sky). So only the empty sky is a
     * way back: a click on any of the word's writing (its words and kanji, a reading or a meaning on the canvas, a note, the key, the hint) leaves it where it is; a drag, a pinch or the
     * wheel is no click, nor is the second click of a double click, nor the spot whose click opened the word (sky-world.js onUp); and for 0.7 s after a word opens or a step is taken the
     * empty sky waits, so two quick clicks take one step. */
    let emptyT = -9;
    function onWriting(x, y, m) {
      const inB = (b) => x >= b.x0 - m && x <= b.x1 + m && y >= b.y0 - m && y <= b.y1 + m;
      for (const b of TB) if (inB(b)) return true; for (const b of TBp) if (inB(b)) return true;   /* the canvas's type, this frame and the one before */
      return domWriting(x, y, m);
    }
    function domWriting(x, y, m) {
      const inB = (b) => x >= b.x0 - m && x <= b.x1 + m && y >= b.y0 - m && y <= b.y1 + m, wb = wrap.getBoundingClientRect(), inR = (r) => r.width > 0 && inB({ x0: r.left - wb.left, y0: r.top - wb.top, x1: r.right - wb.left, y1: r.bottom - wb.top });
      for (const cp of web.caps) { if (!cp.node.isConnected || +cp.node.style.opacity < 0.3) continue; for (const c of (cp.part === 'body' ? cp.node.children : [cp.node])) if (inR(c.getBoundingClientRect())) return true; }   /* the notes */
      const lit = (n) => shown(n) && +getComputedStyle(n).opacity > 0.3 && !!n.textContent.trim();
      if (lit(legend)) for (const n of legend.children) if (lit(n) && inR(n.getBoundingClientRect())) return true; if (lit(hint) && inR(hint.getBoundingClientRect())) return true;   /* the key and the hint */
      return false;
    }
    /* (21 Dec, John: "We should always be able to click and open sky and go back to an open word, or go back one layer at any point") THE EMPTY SKY OF A WHOLE FAMILY IS ONE STEP BACK as
     * well: to the word or the piece it was opened from, or from the first layer to the sky. On 19 Dec a click there was taken out ("currently, when you click you just get pushed back out
     * to a previous layer with zero connection at all to the click"): clicks on its writing counted as empty sky. So only the truly empty sky is a way back: not a character, not a word
     * listed under one, not a level's name or the "+N" that ends a list, not its name and doors, the key or the hint, and not within 0.7 s of its opening (the same rules as wordEmpty). */
    function famWriting(x, y, m) {
      const inB = (x0, y0, x1, y1) => x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;
      for (const it of web.items.values()) { if (it.out || it.a.x < 0.3 || it.kind === 'a') continue; const hw = Math.max(it.w || 0, it.kind === 'l' ? 0 : it.s.x) / 2, hh = it.kind === 'l' ? 9 : it.s.x * 0.62; if (inB(it.x.x - hw, it.y.x - hh, it.x.x + hw, it.y.x + hh)) return true; }
      for (const h of web.wsHits.concat(famMore)) if (inB(h.x - h.w / 2, h.y - h.h / 2, h.x + h.w / 2, h.y + h.h / 2)) return true;
      return domWriting(x, y, m);
    }
    function famEmpty(e) {
      if (!fam.on || !web.cur || S.t - Math.max(web.cur.t0, emptyT) < 0.7) return false;
      if (e && Number.isFinite(e.clientX)) { const r = wrap.getBoundingClientRect(); if (famWriting(e.clientX - r.left, e.clientY - r.top, e.pointerType === 'touch' ? 10 : 5)) return false; }
      emptyT = S.t; back(); return true;
    }
    function wordEmpty(e) {
      if (!wordView() || S.t - Math.max(web.cur.t0, emptyT) < 0.7) return false;
      if (e && Number.isFinite(e.clientX)) { const r = wrap.getBoundingClientRect(); if (onWriting(e.clientX - r.left, e.clientY - r.top, e.pointerType === 'touch' ? 10 : 5)) return false; }   /* (where the lift came, as sky-world.js local reads it) */
      emptyT = S.t; if (web.wordBack && web.wordBack()) return true; back(); return true;
    }
    function wzStep(dt) {
      if (wz.q) { let st = wz.q * (1 - Math.exp(-dt / 0.06)); if (Math.abs(wz.q) < 3e-3) st = wz.q; wz.q -= st; wzMove(wzSoft(Math.exp(st)), wz.qx, wz.qy, 0, 0); }
      if (wz.back) { const e = S.reduced ? 1 : 1 - Math.exp(-dt * 9); wzMove(Math.exp(-Math.log(wz.k) * e), 0, 0, -wz.ox * e, -wz.oy * e); if (wz.k < 1.003 && Math.abs(wz.ox) + Math.abs(wz.oy) < 0.5) { wzMove(1 / wz.k, 0, 0, -wz.ox, -wz.oy); wz.back = false; } return; }
      if (S.t - wz.at < 0.16 || (S.pointer && S.pointer.down)) return; const e = S.reduced ? 1 : 1 - Math.exp(-dt * 11);
      if (wz.k < 1) { const e2 = S.reduced || wz.k > 0.995 ? 1 : e; wzMove(Math.exp(-Math.log(wz.k) * e2), 0, 0, -wz.ox * e2, -wz.oy * e2); } else if (wz.k > WZ_MAX) wzMove(Math.exp(-Math.log(wz.k / WZ_MAX) * e), wz.qx || S.W / 2, wz.qy || S.H / 2, 0, 0);
      const bx = wzBound(0), by = wzBound(1); if (bx || by) wzMove(1, 0, 0, Math.abs(bx) < 0.3 ? bx : bx * e, Math.abs(by) < 0.3 ? by : by * e); }
    /* (20 Dec) ONE VIEW OF A WORD from every way in (sky-world.js W.starWordOpen asks for it too): o.letter, the kanji it was entered through; o.from, where on the screen it was touched */
    function wordAt(wi, o) {
      if (wi == null || !W.D || !W.D.words[wi]) return false; const st = W.star; if (st && st.wv && W.starWordShut) W.starWordShut();
      web.letter = o && Number.isInteger(o.letter) ? o.letter : -1; web.from = o && o.from && Number.isFinite(o.from.x) && Number.isFinite(o.from.y) ? o.from : null;
      open('w', wi); web.from = null; return !!(web.cur && web.cur.kind === 'w' && web.cur.id === wi);
    }
    web.word = wordAt; web.wordOpen = wordView;
    web.fanWords = () => [...web.items.values()].filter((it) => it.role === 'fam' && it.kind === 'w').map((it) => ({ id: it.id, out: !!it.out, folded: it.kIn > 0, a: it.a.x, cut: !!it.cutG }));
    web.wordsShown = () => [...web.items.values()].filter((it) => it.kind === 'w').map((it) => ({ id: it.id, role: it.role, out: !!it.out, a: it.a.x, cut: !!it.cutG }));   /* (fix 2, for the walks: every word the open word offers, at rest or in its nearer layer) */   /* (for the walks: the words fanned from each kanji, and the open word's place) */
    web.centreAt = () => { for (const it of web.items.values()) if (it.role === 'centre') return { x: it.x.x, y: it.y.x, s: it.s.x }; return null; };
    function drawItem(it) {
      if (it.kind === 'a') return;   // a pin: it only carries a note
      if (it.out && it.a.x < 0.01) return;
      tbX = it.xr == null ? 0 : it.x.x - it.xr; tbY = it.xr == null ? 0 : it.y.x - it.yr;
      const pal = S.pal, D = W.D, px = it.size * scaleU() * S.dpr, rest = it.rest && !it.leavingAt;
      if (it.kind === 'l') {   // the name of a level beside its first row: a fine mark, not a legend; an empty level is a fine dashed rule, so the same distance means the same level in every family
        const sl = W.spriteFor('lv' + it.text, it.text, 'w', 11 * S.dpr, null, 1900, true), al = 0.62 * it.a.x; if (!sl) return; const bx = W.pushLabel(it.x.x, it.y.x, 11, sl, 0, pal.text, al, pal.mark, 0, 0, null, true); if (bx) it.w = bx.w - 24 * 11 / sl.px;
        if (it.empty && bx) dashed(it.x.x + it.w / 2 + 9, it.y.x, it.x.x + it.w / 2 + 9 + 170 * (it.kk || 1), it.y.x, pal.line, 0.55 * al, 1); return; }
      /* (2026-11-24) a radical's whole family opened: every character shows the part it shares, in the figure's own red (sky-world.js radMarks; nothing where KanjiVG names no such part) */
      const radOn = !it.marks && it.kind === 'k' && !!web.cur && web.cur.kind === 'r' && !!W.radMarks && W.figRed, rmk = radOn ? W.radMarks(it.id) : null;
      /* (19 Dec) in a family brought near, a character's type is cut at the next size up on a ladder of quarter octaves and drawn down to its own size: each cut of a new height takes a shelf
       * of its own on the sheets (sky-world.js alloc), and with every row growing at its own size the sheets filled and characters dropped out; one quite off the screen is not cut at all */
      const fzOn = fam.on && fz.k > 1.02 && it.kind === 'k', offG = fzOn && (it.x.x < -it.s.x || it.x.x > S.W + it.s.x || it.y.x < -it.s.x || it.y.x > S.H + it.s.x), pxS = fzOn ? Math.pow(2, Math.ceil(Math.log2(px) * 4) / 4) : px;
      let sp = offG ? null : W.spriteFor(it.kind === 'w' ? it.id : it.key, it.text, it.font, pxS, rmk || it.marks, 2000 + it.size, true);
      const nbK = rmk && W.radNear ? W.radNear() : 0; if (nbK > 0) { radBody[0] = lerp(pal.text[0], pal.textFar[0], 0.55 * nbK); radBody[1] = lerp(pal.text[1], pal.textFar[1], 0.55 * nbK); radBody[2] = lerp(pal.text[2], pal.textFar[2], 0.55 * nbK); }   /* (2026-11-25) 朱 and 板: the shared part is white as the characters are, so the rest of each character steps back (sky-world.js radNear) */
      const hu = (it.hu = uiHush(it)), col = nbK > 0 ? radBody : pal.text, a = hu * it.a.x * (it.leavingAt ? 1 : it.fx != null ? lerp(1, 0.56, clamp(it.zz / 2000, 0, 1)) : lerp(1, 0.7, clamp(it.zz / 320, 0, 1)));   // (in a whole family brightness falls with depth: the common characters are the bright ones)
      tbMute = hu < 0.5;
      if (it.kind === 'w' && it.role === 'centre' && centreWord(it, a)) return;   /* (20 Dec) the open word in the column view's type */
      if (it.ws && it.ws.length && it.s.x >= 35.5 && !it.leavingAt) famWords(it, a);   // a near character of a whole family carries its own words beneath it: two at rest, more as the zoom makes room (19 Dec)
      if (!sp && it.kind === 'w' && W.hasBase(it.id)) { const box = W.pushLabel(it.x.x, it.y.x, it.s.x, null, it.id, col, a, pal.mark, 0, 0); if (box) it.w = box.w - it.s.x * 0.5; return; }
      if (!sp) { it.w = Array.from(it.text).length * it.s.x; return; }
      if (it.s.x >= 15) W.pushLabel(it.x.x, it.y.x + it.s.x * 0.015, it.s.x * 1.035, sp, 0, pal.c[0], 0.66 * a, pal.c[0], 0.66 * a, 3.0);
      const box = W.pushLabel(it.x.x, it.y.x, it.s.x, sp, 0, col, a, rmk ? pal.cord : pal.mark, a, 0, null, rest); if (box) it.w = box.w - 24 * it.s.x / sp.px; void D;
      if (it.kind === 'w' && wordView() && !it.leavingAt) { if (it.role === 'fam') famType(it, a); else if (it.a.x > 0.5) tb(it.x.x, it.y.x, it.w, it.s.x * 0.92, 'word', it.id); } else if (it.kind === 'k' && wordView() && !it.leavingAt && it.a.x > 0.5) tb(it.x.x, it.y.x, it.s.x * 0.94, it.s.x * 0.94, 'kanji', it.id);
    }
    /* ---------------------------------------------------------------- (21 Dec, design handoff "言語 · A fork, then a change of sound") THE DEEPER WORD VIEW
     * Two steps beyond the open word, and no more (the designer: "I would stop at three depths"). 2, both families: the word between its two characters, a column of
     * each character's words (the reading over the word, its meaning beside it), the word's sentence, and its links by meaning, each named. 3, one family: the character
     * in the middle, its words on two sides by where it stands in them (or by its reading, or by level), one word chosen with the change of its sound in gold and a sentence
     * that uses it. Both lie over the sky as one more layer: a click on their empty sky, Escape, the trail's previous step or "Back" closes the uppermost only, and what
     * was under it comes back as he left it (the open word behind them is never touched). The words are the sky's own (W.star.words: the stars' lists, without the hidden
     * and the doubled), at the learner's level (its stored N1 to N5; with none, every word), with a meaning that is whole: a gloss the data cut short is left out, never
     * shown cut. A reading is split over a character only where the data splits it (W.readShown); otherwise it is written whole and nothing is gilded. */
    const DJ = opt.lang === 'ja';
    const DT = DJ ? { fam: '言葉の家族', all: (n, ch) => ch + 'の言葉 ' + n + '語', backSky: '宙へ戻る', backTo: (w) => w + ' へ戻る', dict: '辞書', inside: (w) => w + ' の中へ', sky: 'この言葉の宙', tabs: ['位置', '読み', 'レベル'], none: 'このレベルの言葉はまだありません', prev: '前の文', next: '次の文', view: '言葉の家族',
      starts: ['', 'で始まる'], ends: ['', 'で終わる'], mid: ['', 'が中ほど'], read: ['読み', ''], whole: ['一語の読み', ''], lv: ['', ''] }
      : { fam: 'Word families', all: (n, ch) => 'All ' + n + ' with ', backSky: 'Back to the sky', backTo: (w) => 'Back to ', dict: 'Dictionary', inside: (w) => 'Inside ', sky: 'This word\u2019s sky', tabs: ['Position', 'Reading', 'Level'], none: 'No words at this level yet', prev: 'Previous sentence', next: 'Next sentence', view: 'Word families',
      starts: ['Starts with', ''], ends: ['Ends in', ''], mid: ['Middle', ''], read: ['Read', ''], whole: ['Read as a whole', ''], lv: ['', ''] };
    const relName = (r) => { const s = L.rel[r] || r; return DJ ? s : s.charAt(0).toUpperCase() + s.slice(1); };
    const REL_TONE = { syn: 'jade', reg: 'jade', thm: 'glacier', col: 'glacier', fam: 'glacier', ant: 'pair' };
    const SVGNS = 'http://www.w3.org/2000/svg', SRC = { '-1': 'SNOW T15 / T23', '-2': 'Tanaka Corpus', '-3': 'ja.wikinews' };
    function deepOn() { return deep.stack.length > 0; }
    function deepTop() { return deep.stack[deep.stack.length - 1]; }
    const dbg = el('div', 'deepbg'); dbg.hidden = true; ui.prepend(dbg);   // (fix 1) the dark field under the steps, the whole screen; the steps themselves keep to the room the app's bars leave
    const dv = el('div', 'deep'); dv.hidden = true; dv.setAttribute('role', 'region'); dv.setAttribute('aria-label', DT.view); ui.prepend(dv);
    function lvSel() { try { const m = /^N([1-5])$/.exec(localStorage.getItem('kairo-exam-level-v1') || ''); return m ? +m[1] : 0; } catch (_) { return 0; } }
    function glShort(wi) { const g = String(glossOf(wi) || '').trim(); if (!g || g.indexOf('\u2026') >= 0 || g.indexOf('...') >= 0) return ''; const a = g.split(/\s*;\s*/)[0]; if (a.length <= 24) return a; const c = a.split(/,\s*(?![^()]*\))/)[0].trim(); return c.length <= 24 ? c : c.replace(/\s*\([^()]*\)$/, '') || c; }   // (25 Dec: "message (passed on to someone)" is "message" in a row; the word's own page says the rest)
    function okWord(wi) { const w = W.D.words[wi], sel = lvSel(); return !!w && (!sel || w[3] >= sel) && !!glShort(wi); }
    /* a character's words: the root left out, each word once (its form and reading together: 言付ける and 言い付ける are two), the easier first, else in the sky's own order */
    function famList(ki, root) { const D = W.D, seen = new Set(), out = []; for (const wi of (W.star && W.star.words && W.star.words[ki]) || W.fam[ki] || []) { if (wi === root || !okWord(wi)) continue; const key = D.words[wi][0] + '|' + D.words[wi][1]; if (seen.has(key)) continue; seen.add(key); out.push(wi); }
      return out.map((wi, n) => [wi, n]).sort((a, b) => (D.words[b[0]][3] || 0) - (D.words[a[0]][3] || 0) || a[1] - b[1]).map((x) => x[0]); }
    /* (fix 1, the review's item 3) the words a lobe shows when it has room for only n: first the very word its head would choose (firstNew), then by ease, by where the character
     * stands (first, last, between: one of each before a second), by completeness (a reading over the character, a sentence); a bare bound form such as ～語 only when nothing else is
     * left (it stays in All). The family's own order is kept. No word is special-cased. */
    const boundForm = (wi) => /^[～〜]|[～〜]$/.test(W.D.words[wi][0]);
    function preview(wi, ki, list, n) {
      if (list.length <= n) return list.slice();
      const out = pickOrder(wi, ki, list, n);
      return list.filter((x) => out.includes(x));
    }
    /* (fix 2) the same choice in the order it is made: the open word's fans show as many as stand whole, and these first */
    function pickOrder(wi, ki, list, n) {
      const D = W.D, ch = D.kanji[ki][0], pos = (x) => { const a = Array.from(D.words[x][0]); return a[0] === ch ? 's' : a[a.length - 1] === ch ? 'e' : 'm'; };
      const score = (x) => (boundForm(x) ? -100 : 0) + (D.words[x][3] || 0) * 2 + (kanaAt(x, ch) ? 3 : 0) + (sentList(x).length ? 3 : 0);
      const pick = firstNew(wi, ki, list), out = pick >= 0 && list.includes(pick) ? [pick] : [];
      const rest = list.filter((x) => !out.includes(x)).map((x, q) => [x, q]).sort((a, b) => score(b[0]) - score(a[0]) || a[1] - b[1]).map((x) => x[0]);
      while (out.length < n && rest.length) { const have = new Set(out.map(pos)); let j = rest.findIndex((x) => !have.has(pos(x)) && !boundForm(x)); if (j < 0) j = 0; out.push(rest.splice(j, 1)[0]); }
      return out;
    }
    /* a bound form's row says what it is, with a real word of the family that carries it */
    function boundNote(wi, ki) { if (!boundForm(wi)) return ''; const D = W.D, w = D.words[wi][0], ch = D.kanji[ki][0], suf = /^[～〜]/.test(w), ex = famList(ki, wi).find((x) => !boundForm(x) && (suf ? Array.from(D.words[x][0]).pop() === ch : Array.from(D.words[x][0])[0] === ch));
      return (DJ ? (suf ? '接尾語' : '接頭語') : suf ? 'suffix' : 'prefix') + (ex != null ? (DJ ? '　例 ' : ', as in ') + D.words[ex][0] : ''); }
    const deepKs = (wi) => { const out = []; for (const c of Array.from(W.D.words[wi][0])) { const k = W.byKanji.get(c); if (k != null && !out.includes(k) && W.fam[k]) out.push(k); } return out; };
    /* the kana over each character, only where the data splits the reading and the pieces make the whole again */
    function kanaOf(wi) { const r = W.readShown ? W.readShown(wi) : null; if (!r || !r.whole) return null; if (r.kind !== 'split') return { whole: r.whole, parts: null }; const parts = []; let ok = true;
      Array.from(W.D.words[wi][0]).forEach((c, i) => { const p = r.per.find((q) => q.i === i); if (p) parts.push({ t: p.text, ch: c }); else if (HAN.test(c)) ok = false; else parts.push({ t: c, ch: null }); });
      return ok && parts.map((p) => p.t).join('') === r.whole ? { whole: r.whole, parts } : { whole: r.whole, parts: null }; }
    const kanaAt = (wi, ch) => { const k = kanaOf(wi), p = k && k.parts ? k.parts.find((q) => q.ch === ch) : null; return p ? p.t : ''; };
    const kindAt = (wi, ch) => { const r = W.readIn && W.readIn[wi], p = r && r[1] ? r[1].find((q) => q[0] === ch) : null; return p ? p[2] : ''; };
    function wordEl(wi, ch, cls) { const n = el('span', cls || 'dw'); for (const c of Array.from(W.D.words[wi][0])) { if (ch && c === ch) n.append(el('b', '', c)); else n.append(document.createTextNode(c)); } return n; }
    function readEl(wi, ch) { const n = el('span', 'dr'), k = kanaOf(wi); if (!k) return n; if (!ch || !k.parts) { n.textContent = k.whole; return n; } for (const p of k.parts) { if (p.ch === ch) n.append(el('b', '', p.t)); else n.append(document.createTextNode(p.t)); } return n; }
    /* the first word of a family worth choosing: one whose reading of the character is new (the same kind of reading first: 言 of 言語 is げん, so 伝言, ごん) */
    function firstNew(wi, ki, list) { const ch = W.D.kanji[ki][0], mine = kanaAt(wi, ch), kind = kindAt(wi, ch); if (!list.length) return -1; if (!mine) return list[0]; const diff = list.filter((x) => { const t = kanaAt(x, ch); return t && t !== mine; }), same = diff.find((x) => kindAt(x, ch) === kind); return same != null ? same : diff.length ? diff[0] : list[0]; }
    function semOf(wi) { return (W.sem.get(wi) || []).filter((x) => x.w !== wi && okWord(x.w)).slice().sort((a, b) => REL_ORDER[a.rel] - REL_ORDER[b.rel]); }
    /* a sentence of the app's reading that holds the word, in its own order, less the ones that read it otherwise; first the one where it does work of its own (not after an honorific お or ご) */
    function sentList(wi) { const C = W.ctx, all = C && C.wordSent ? C.wordSent[wi] : null; if (!all || !all.length) return []; const skip = W.sentSkip && W.sentSkip[wi], at = C.wordSentAt ? C.wordSentAt[wi] : null, out = []; all.forEach((si, q) => { const row = C.sentences[si]; if (row && !(skip && skip.includes(si))) out.push({ row, m: at ? at[q] : null }); }); return out; }
    function sentFirst(list, w) { const works = (s) => { const t = s.row[1], p = s.m ? s.m[0] : t.indexOf(w); return p >= 0 && !/[おご御]$/.test(t.slice(0, p)); }, polite = (s) => /(です|ます|ません|ました|ましょう|でした|ください)か?[。？！?!」』]*$/.test(s.row[1].trim());
      let n = list.findIndex((s) => works(s) && polite(s)); if (n < 0) n = list.findIndex(works); return n >= 0 ? n : 0; }   // (fix 1, the review's item 4: a usable first sample; a polite line where the word does its own work comes first, then any such line, in the source's order)
    /* (fix 2, the re-review: "a short register cue still belongs beside a forceful example") a plain line that pushes (an exclamation, ぞ or ぜ, さえない, a command) is marked
     * "casual, forceful"; any other plain line "casual"; a polite line nothing. The cue stands under the sentence, never in the drawing */
    function regOf(t) { const s = String(t || '').trim(); if (!s || /(です|ます|ません|ました|ましょう|でした|でしょう|ください|ございます)(か|ね|よ)?[。？！?!」』]*$/.test(s)) return '';
      const strong = /[!！]|[ぞぜ][。！!」』]*$|さえない|もんか|ものか|じゃねえ|(しろ|やれ|やめろ|来い|こい|黙れ|なさい)[。！!」』]*$/.test(s);
      return opt.lang === 'ja' ? (strong ? 'くだけた言い方・強め' : 'くだけた言い方') : strong ? 'casual, forceful' : 'casual'; }
    function enTidy(s) { let t = String(s || '').replace(/\s+/g, ' ').trim(); if (!t) return ''; t = t.replace(/\s+([?.!,;:%])/g, '$1').replace(/\s+(n't|'s|'re|'m|'ll|'ve|'d)\b/gi, '$1').replace(/(^|[\s"(])i(?=[\s.,?!']|$)/g, '$1I'); return t.charAt(0).toUpperCase() + t.slice(1); }   // (one source keeps its English in lower case, in pieces: put together as written, never reworded)
    function sentEl(wi, e) { const list = sentList(wi); if (!list.length) return null; const box = el('div', 'ds'), w = W.D.words[wi][0]; if (e.sentAt == null || e.sentAt >= list.length) e.sentAt = sentFirst(list, w);
      const show = () => { box.textContent = ''; const s = list[e.sentAt], t = s.row[1], k = s.m ? s.m[0] : t.indexOf(w), len = s.m ? s.m[1] : w.length, jp = el('p', 'jp ink');
        if (k < 0) jp.textContent = t; else jp.append(document.createTextNode(t.slice(0, k)), el('b', '', t.slice(k, k + len)), document.createTextNode(t.slice(k + len)));
        const art = s.row[0] >= 0 && W.ctx.articles ? W.ctx.articles[s.row[0]] : null; jp.title = L.seenIn + '　' + (art ? art[1] : SRC[String(s.row[0])] || ''); box.append(jp); const en = enTidy(s.row[2]); if (en) { const p = el('p', 'en ink', en); p.title = String(s.row[2]); box.append(p); } const rg = regOf(t); if (rg) box.append(el('p', 'reg ink', rg));
        if (list.length > 1) { const pg = el('div', 'pg'), a = el('button', '', '\u2039'), b = el('button', '', '\u203a'); a.type = b.type = 'button'; a.setAttribute('aria-label', DT.prev); b.setAttribute('aria-label', DT.next);
          a.addEventListener('click', (ev) => { ev.stopPropagation(); e.sentAt = (e.sentAt + list.length - 1) % list.length; show(); deepRelines(); }); b.addEventListener('click', (ev) => { ev.stopPropagation(); e.sentAt = (e.sentAt + 1) % list.length; show(); deepRelines(); }); pg.append(a, el('span', '', (e.sentAt + 1) + ' / ' + list.length), b); box.append(pg); } };
      show(); return box; }
    function dive(wi, btn) { const w = W.D.words[wi], skyWord = hand ? mapWordPrint(wi) : null; if (skyWord) btn.dispatchEvent(new CustomEvent('bunki:sky-dive', { bubbles: true, composed: true, detail: { text: w[0], skyWord } })); else window.dispatchEvent(new CustomEvent('bunki:sky-dive', { detail: { text: w[0] } })); }
    const BOOK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7.5a1.5 1.5 0 0 1 1.5 1.5v9.5H4.5A1.5 1.5 0 0 1 3 12z"/><path d="M3 12a1.5 1.5 0 0 1 1.5-1.5H12"/></svg>';
    function btn(cls, kids, fn, key) { const b = el('button', cls); b.type = 'button'; for (const k of [].concat(kids)) if (k) b.append(typeof k === 'string' ? document.createTextNode(k) : k); if (key) b.dataset.k = key; b.addEventListener('click', (ev) => { ev.stopPropagation(); if (S.t - deep.t0 < 0.05) return; fn(b); }); return b; }
    function jaSpan(t) { return el('span', 'ja', t); }
    function actsFor(wi, second, phone) { const row = el('div', 'acts'), w = W.D.words[wi][0];
      if (canOpen('w', wi)) { const b = btn('da', [], () => openPage('w', wi), 'dict'); b.insertAdjacentHTML('beforeend', phone ? '' : BOOK); b.append(document.createTextNode(DT.dict + (phone ? '  \u2197' : ''))); row.append(b); }
      if (second === 'in') row.append(btn('da gold', DJ ? [jaSpan(w), ' の中へ  \u2197'] : [DT.inside(w), jaSpan(w), '  \u2197'], (b) => dive(wi, b), 'inside'));
      else row.append(btn('da gold', [DT.sky + (phone ? '  \u2192' : '  \u2197')], () => deepReroot(wi), 'sky'));
      return row; }
    const semLab = (r) => (r === 'ant' ? '\u21c4 ' : '') + relName(r);   // (a genuine opposite: a labelled pair with opposing arrows, not another hue)
    function semBtn(wi, x) { const tone = REL_TONE[x.rel] || 'glacier', b = btn('sem', [el('span', 'lab ' + tone, semLab(x.rel)), readEl(x.w, null), wordEl(x.w, null, 'dw ' + tone), el('span', 'gl', glShort(x.w))], () => deepPush({ step: 3, wi, ki: -1, pair: { w2: x.w, rel: x.rel, note: x.note || '' }, group: 'rel', sel: x.w, pick: -1, sentAt: null, scroll: 0 }, 'sem:' + x.w), 'sem:' + x.w);
      b.dataset.rel = x.rel; b.dataset.wi = String(x.w); if (x.note) b.title = x.note; return b; }
    function allLink(n, ki, fn, key) { const ch = W.D.kanji[ki][0], lv = lvSel(); return btn('lk', DJ ? [jaSpan(ch), 'の言葉 ' + n + '語' + (lv ? '（N' + lv + '）' : '') + '  \u203a'] : [DT.all(n, ch), jaSpan(ch), (lv ? ' at N' + lv : '') + '  \u203a'], fn, key); }   // (fix 1: the pool it counts, the learner's level, is said; the open word's "more" counts the same pool)

    /* the steps: 2 { wi, ks, side }, 3 { wi, ki, group, sel } or, from a link by meaning, 3 { wi, pair: { w2, rel, note }, sel } */
    function s3(wi, ki, sel) { const list = famList(ki, wi); return { step: 3, wi, ki, pair: null, group: 'pos', sel: sel != null ? sel : firstNew(wi, ki, list), pick: -1, sentAt: null, scroll: 0 }; }
    function deepDoor(ki, direct) { if (!wordView() || fam.on || !web.cur) return false; const wi = web.cur.id, ks = deepKs(wi); if (!ks.length) return false; if (ki == null) ki = ks[0]; else if (!ks.includes(ki)) return false;
      hideWordCard(); setTip(null); if (direct || ks.length !== 2) deepPush(s3(wi, ki), null); else deepPush({ step: 2, wi, ks: ks.slice(0, 2), side: ks.indexOf(ki), mark: -1, sentAt: null, sent: false, scroll: 0 }, null); return true; }
    function deepPush(e, from) { const t = deepTop(); if (t) { t.scroll = dv.scrollTop; t.from = from || null; } deep.stack.push(e); deep.t0 = S.t; deepDraw(true); }
    function deepBack() { if (!deepOn()) return false; const was = deep.stack.pop(); const t = deepTop(); if (t && t.step === 2 && was.step === 3 && was.sel >= 0) t.mark = was.sel; deep.t0 = S.t; deepDraw(false, was); return true; }
    function deepTo(n) { while (deep.stack.length > n) deepBack(); }
    function deepShut() { if (!deepOn()) return; deep.stack = []; deepDraw(false); }
    function deepSnap() { if (!deepOn()) return null; deepTop().scroll = dv.scrollTop; return deep.stack.map((e) => Object.assign({}, e, { ks: e.ks ? e.ks.slice() : e.ks, pair: e.pair ? Object.assign({}, e.pair) : null })); }
    function deepReroot(wi) { if (!deepOn()) return; deepTop().scroll = dv.scrollTop; open('w', wi); }   // (the steps are kept in the trail's step of the word they lie over: keepView; one step back comes back to them)
    /* a change in place (a tab, a chosen word, the other family): no new step */
    function deepSet(fn) { const e = deepTop(); if (!e) return; e.scroll = dv.scrollTop; fn(e); deepDraw(false, null, true); }

    /* (fix 1, the design lead's review of build d460a4c5c, items 1 and 2) THE ROOM THE STEPS HAVE. The app keeps its bars: the trail, the seals along the top, the level rail on the
     * left, the side seals, the tab bar, and the way to the Kyoto street. While a step is open that way waits in one place outside the reading, at the trail's height on the right
     * (or just under the trail where the trail leaves no room), and when the last step closes it goes back to exactly where it stood (mount.mjs dock). The stream (the phone's
     * layout, and any screen too short for the fork) is one scroll between those bounds; the fork (the wide layout) stays only where it is measured to fit. */
    function deepPlace() {
      const wb = wrap.getBoundingClientRect(), rel = (r) => [r.left - wb.left, r.top - wb.top, r.right - wb.left, r.bottom - wb.top];
      const tr = [...trailEl.querySelectorAll('button')].map((b) => rel(b.getBoundingClientRect())).filter((r) => r[2] > r[0] && r[3] > r[1]);
      const trailR = tr.length ? Math.max(...tr.map((r) => r[2])) : 0, trailT = tr.length ? Math.min(...tr.map((r) => r[1])) : 58, trailB = tr.length ? Math.max(...tr.map((r) => r[3])) : 0;
      const topBar = (S.clear || []).filter((q) => Array.isArray(q) && q[1] < 40).reduce((y, q) => Math.max(y, q[1] + q[3]), 0);
      let right = 0, tl = null; if (!tools.classList.contains('away') && +getComputedStyle(tools).opacity > 0.05) { const r = rel(tools.getBoundingClientRect()); if (r[2] > r[0]) { tl = r; right = S.W - r[0] + 8; } }
      let left = 0; for (const q of opt.rails ? opt.rails() || [] : []) if (q[0] < S.W / 2) left = Math.max(left, q[0] + q[2] + 4);
      let top = Math.max(topBar + 6, trailT), dock = null; const dockR = (y) => (tl && tl[1] < y + 52 && tl[3] > y ? right : 12);
      if (opt.dock) { dock = opt.dock({ top, right: dockR(top) }); if (dock && dock[0] < trailR + 10) { top = Math.max(trailB, topBar) + 6; dock = opt.dock({ top, right: dockR(top) }); } }
      return { top: Math.max(trailB, topBar, dock ? dock[1] + dock[3] : 0) + 6, left, right, bottom: S.foot || 0, dock, tl, trail: tr, topBar };
    }
    /* does the fork fit? no two of its pieces over each other, none over the app's bars or past the screen's sides, in what shows before any scroll */
    function deepFits(pg, B) {
      const wb = wrap.getBoundingClientRect(), H = S.H - (S.foot || 0), box = (n) => { const r = n.getBoundingClientRect(); return [r.left - wb.left, r.top - wb.top, r.right - wb.left, r.bottom - wb.top]; };
      const shows = (n) => { const r = box(n), f = n.closest('.fs3'); if (!f) return r; const q = box(f); return [Math.max(r[0], q[0]), Math.max(r[1], q[1]), Math.min(r[2], q[2]), Math.min(r[3], q[3])]; };   /* (fix 2: of a row in a scrolling column, what the column shows) */
      const units = [...pg.querySelectorAll('button')].filter((n) => !n.parentElement.closest('button')).concat([...pg.querySelectorAll('.ink')].filter((n) => !n.closest('button') && !n.querySelector('button'))).map(shows).filter((r) => r[2] - r[0] > 1 && r[3] - r[1] > 1 && r[1] < H);
      const fixed = B.trail.concat(B.dock ? [[B.dock[0], B.dock[1], B.dock[0] + B.dock[2], B.dock[1] + B.dock[3]]] : [], B.tl ? [B.tl] : [], (opt.rails ? opt.rails() || [] : []).map((q) => [q[0], q[1], q[0] + q[2], q[1] + q[3]]), (S.clear || []).filter((q) => Array.isArray(q) && q[1] < 40).map((q) => [q[0], q[1], q[0] + q[2], q[1] + q[3]]));
      const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;
      for (let i = 0; i < units.length; i += 1) { const u = units[i]; if (u[0] < -1 || u[2] > S.W + 1 || u[1] < B.topBar) return false; for (const f of fixed) if (over(u, f)) return false; for (let j = i + 1; j < units.length; j += 1) if (over(u, units[j])) return false; }
      return true;
    }
    function deepDraw(fwd, was, inPlace) {
      const e = deepTop(); deep.down = null;
      if (!e) { dv.classList.remove('on'); dv.hidden = true; dv.textContent = ''; deep.lines = null; dbg.classList.remove('on'); dbg.hidden = true; ui.classList.remove('deep-on'); if (opt.dock) opt.dock(null); drawTrail(); if (web.cur && web.trail.length) say.textContent = web.trail[web.trail.length - 1].label; return; }
      const ae = dv.getRootNode().activeElement, keep = inPlace && ae && dv.contains(ae) ? ae.dataset.k : null, inUi = !!(ae && ui.contains(ae));
      ui.classList.add('deep-on'); dv.hidden = false; dbg.hidden = false; drawTrail();
      const sig = S.W + 'x' + S.H, B = deepPlace(), stream = S.W < 720 || S.H - (S.foot || 0) < 560 || deep.streamAt === sig;
      if (stream) { dv.classList.add('stream'); dv.style.top = B.top + 'px'; dv.style.bottom = B.bottom + 'px'; dv.style.left = B.left + 'px'; dv.style.right = B.right + 'px'; } else { dv.classList.remove('stream'); for (const side of ['top', 'bottom', 'left', 'right']) dv.style.removeProperty(side); }
      const room = S.W - (stream ? B.left + B.right : 0), o = { wide: stream && room >= 560, narrow: stream && room < 300 };
      const pg = el('div', 'dp ' + (stream ? 'ph' + (o.wide ? ' wide' : '') + (o.narrow ? ' narrow' : '') : 'mac') + (fwd && !S.reduced ? ' fwd' : ''));
      const k = stream ? 1 : clamp(Math.min(S.W / 1728, (S.H - (S.foot || 0)) / 1050), 0.72, 1.15); pg.style.setProperty('--k', String(k));
      const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'dl'); pg.append(svg); dv.textContent = ''; dv.append(pg);
      const draw = (stream ? (e.step === 2 ? ph2 : ph3) : (e.step === 2 ? mac2 : mac3))(e, pg, k, o);
      deep.lines = () => { if (!pg.isConnected) return false; fitCols(pg, stream, o); if (!stream && !deepFits(pg, B)) { deep.streamAt = sig; deep.lines = null; deepDraw(fwd, was, inPlace); return false; }
        svg.textContent = ''; const b = pg.getBoundingClientRect(); svg.setAttribute('width', String(Math.round(b.width))); svg.setAttribute('height', String(Math.round(pg.scrollHeight)));
        const at = (n) => { const a = n.getBoundingClientRect(); return { x0: a.left - b.left, y0: a.top - b.top, x1: a.right - b.left, y1: a.bottom - b.top, cx: (a.left + a.right) / 2 - b.left, cy: (a.top + a.bottom) / 2 - b.top }; }; draw(svg, at); return true; };
      if (!deep.lines()) return;   // (the fork did not fit: the stream was drawn instead)
      dv.scrollTop = e.scroll || 0; requestAnimationFrame(() => { if (deep.lines) deep.lines(); dv.scrollTop = e.scroll || 0; }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (deep.lines && pg.isConnected) deep.lines(); });
      if (!dv.classList.contains('on')) requestAnimationFrame(() => { dv.classList.add('on'); dbg.classList.add('on'); });
      deep.sig = sig;
      if (keep) { const f = pg.querySelector('[data-k="' + keep + '"]'); if (f) f.focus({ preventScroll: true }); }
      if (!inPlace) { const key = was ? e.from : null, f = key ? pg.querySelector('[data-k="' + key + '"]') : pg.querySelector('[data-first]'); if (f && (was || inUi)) f.focus({ preventScroll: true });
        const D = W.D; say.textContent = e.step === 2 ? D.words[e.wi][0] + ': ' + e.ks.map((x) => D.kanji[x][0] + ' ' + famList(x, e.wi).length).join(', ') : e.pair ? D.words[e.wi][0] + ' \u00b7 ' + D.words[e.pair.w2][0] : D.kanji[e.ki][0] + ' \u00b7 ' + (e.sel >= 0 ? D.words[e.sel][0] : ''); }
    }
    function deepRelines() { if (deep.lines) requestAnimationFrame(() => deep.lines && deep.lines()); }
    /* the widest word of a column sets where every meaning of that column ends, so they stand in one line */
    function fitCols(pg, phone, o) { if (phone) { const rows = pg.querySelectorAll('.rows .row'); let m = 0; for (const r of rows) r.style.removeProperty('--sw'); if (!o || !o.narrow) for (const r of rows) { const st = r.querySelector('.stk'); if (st) m = Math.max(m, st.getBoundingClientRect().width); } for (const r of rows) if (m) r.style.setProperty('--sw', Math.ceil(m) + 'px'); return; }   // (fix 1: the English of a family's rows starts in one column, 20 px past the widest word)
      for (const side of ['L', 'R']) { const rows = pg.querySelectorAll('.row.' + side); let m = 0; for (const r of rows) { const s = r.querySelector('.stk'); if (s) { s.style.width = ''; m = Math.max(m, s.getBoundingClientRect().width); } } for (const r of rows) r.style.setProperty('--sw', Math.ceil(m) + 'px'); }
      let bottom = 0; for (const n of pg.children) { if (n.tagName === 'svg') continue; const r = n.getBoundingClientRect(); if (r.height) bottom = Math.max(bottom, r.bottom - pg.getBoundingClientRect().top); } pg.style.height = Math.max(S.H, Math.ceil(bottom + (pg.querySelector('.fs3') ? 10 : 40) + (S.foot || 0))) + 'px'; }   // (fix 2: with a scrolling column the page holds still)
    const put = (n, x, y, anchor) => { n.classList.add('abs'); n.style.top = Math.round(y) + 'px'; if (anchor === 'right') n.style.right = Math.round(S.W - x) + 'px'; else n.style.left = Math.round(x) + 'px'; return n; };
    function spark(svg, x, y, r, cls) { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`); p.setAttribute('class', 'sp ' + (cls || '')); svg.append(p); }
    function dot(svg, x, y, r) { const c = document.createElementNS(SVGNS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('class', 'dot'); svg.append(c); }
    function path(svg, d, cls, key) { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); if (key) p.dataset.k = key; svg.append(p); return p; }
    /* a row: one target that holds the word, its reading over it and its meaning beside it */
    function rowEl(wi, ch, side, opts) { const o = opts || {}, b = btn('row ' + side + (o.on ? ' on' : ''), [], o.fn, 'row:' + wi), stk = el('span', 'stk'); b.dataset.wi = String(wi); b.dataset.side = side;
      stk.append(readEl(wi, o.gold ? ch : null), wordEl(wi, ch)); const bn = o.ki != null ? boundNote(wi, o.ki) : '', g = el('span', 'gl', glShort(wi) + (bn ? ' (' + bn + ')' : '')); b.title = W.D.words[wi][0] + '　' + (W.D.words[wi][1] || '') + '　' + String(glossOf(wi) || '');
      if (side === 'L') b.append(g, stk); else b.append(stk, g); return b; }

    /* ---- 2 on a wide screen: the plate 02-fork-mac at 1728 x 1117 ---- */
    function mac2(e, pg, k) {
      const D = W.D, wi = e.wi, Hd = S.H - (S.foot || 0), Y = (v) => v * Hd / 1045, X = (f) => f * S.W, ks = e.ks, chs = ks.map((x) => D.kanji[x][0]);
      const sems = semOf(wi).slice(0, 2), semW = sems.map((x) => x.w), fams = ks.map((x) => famList(x, wi)), nRows = Math.max(3, Math.min(8, Math.floor((Y(905) - Y(367)) / (75 * k)) + 1));
      const cw = el('div', 'dc ink'); cw.append(readEl(wi, null), wordEl(wi, null), el('span', 'dg', glShort(wi) || glossOf(wi) || '')); put(cw, X(0.5), Y(78)); 
      let railL = 24; for (const q of opt.rails ? opt.rails() || [] : []) if (q[0] < S.W / 2) railL = Math.max(railL, q[0] + q[2] + 8);   // a row ends before the level rail
      const heads = [], cols = [[], []], order = e.side === 1 ? [1, 0] : [0, 1];
      for (const h of order) { const ki = ks[h], ch = chs[h], side = h === 0 ? 'L' : 'R', hb = btn('dh', [el('span', 'dr', kanaAt(wi, ch)), el('span', 'dk', ch), el('span', 'dg', kGl(ki))], () => deepPush(s3(wi, ki), 'head:' + h), 'head:' + h); if (h === order[0]) hb.dataset.first = '1';
        put(hb, X(h === 0 ? 0.275 : 0.725), Y(96)); heads[h] = hb; pg.append(hb);
        const list = preview(wi, ki, fams[h].filter((x) => !semW.includes(x)), nRows), inner = X(h === 0 ? 0.232 : 0.768);
        list.forEach((x, q) => { const r = rowEl(x, ch, side, { gold: x === e.mark, on: x === e.mark, fn: () => deepPush(s3(wi, ki, x), 'row:' + x) }); put(r, inner, Y(367) + q * 75 * k - 36 * k, side === 'L' ? 'right' : 'left'); if (side === 'R') r.style.maxWidth = Math.round(S.W - 86 - inner) + 'px'; else r.style.maxWidth = Math.round(inner - railL) + 'px'; cols[h].push(r); pg.append(r); });
        if (!list.length) { const none = el('div', 'gl ink', DT.none); put(none, inner + (side === 'L' ? -260 : 20) * k, Y(360)); pg.append(none); }
        const lk = allLink(fams[h].length, ki, () => deepPush(s3(wi, ki), 'all:' + h), 'all:' + h); put(lk, X(h === 0 ? 0.167 : 0.833), Y(932)); lk.style.transform = 'translateX(-50%)'; pg.append(lk); }
      pg.append(cw);
      const mid = el('div', 'mid'); put(mid, X(0.5), Y(383)); mid.style.width = Math.round(X(0.36)) + 'px'; const se = sentEl(wi, e); if (se) mid.append(se);
      const acts = actsFor(wi, 'in', false); acts.style.marginTop = Math.round(56 * k) + 'px'; mid.append(acts);
      let semEls = []; if (sems.length) { const row = el('div', 'sems'); row.style.marginTop = Math.round(104 * k) + 'px'; semEls = sems.map((x) => { const b = semBtn(wi, x); row.append(b); return b; }); mid.append(row); }
      pg.append(mid);
      const bk = btn('lk plain', [DT.backSky + '  \u2197'], () => deepBack(), 'back'); put(bk, X(0.488), Y(940)); bk.style.transform = 'translateX(-50%)'; pg.append(bk);
      return (svg, at) => {
        const c = at(cw.querySelector('.dw'));
        for (const h of [0, 1]) { const hk = at(heads[h].querySelector('.dk')), L0 = h === 0, x0 = L0 ? c.x0 - 18 * k : c.x1 + 18 * k, y0 = c.cy + 4 * k, x1 = L0 ? hk.x1 + 26 * k : hk.x0 - 26 * k, y1 = hk.cy;
          path(svg, `M${x0} ${y0}C${(x0 * 2 + x1) / 3} ${y0 - 6 * k} ${(x0 + x1 * 2) / 3} ${y1 - 14 * k} ${x1} ${y1}`, 'stem'); spark(svg, x0, y0, 7 * k); spark(svg, x1, y1, 8 * k);
          const hg = at(heads[h].querySelector('.dg')), bx = hg.cx, by = hg.y1 + 12 * k, n = cols[h].length, sgn = L0 ? 1 : -1;
          cols[h].forEach((r, q) => { const s = at(r.querySelector('.stk')), dx = L0 ? s.x1 + 23 * k : s.x0 - 23 * k, dy = at(r.querySelector('.dw')).cy, t = n > 1 ? q / (n - 1) : 0, d = 170 * k * (0.32 + 0.68 * t);
            path(svg, `M${bx} ${by}C${bx + sgn * d * 0.35} ${by + (dy - by) * 0.42} ${dx + sgn * d} ${dy - (dy - by) * 0.08} ${dx} ${dy}`, 'gold' + (r.classList.contains('on') ? ' on' : ''));
            if (q === 0 || q === n - 1 || r.classList.contains('on')) spark(svg, dx, dy, 7 * k); else dot(svg, dx, dy, 2.6 * k); }); }
        if (semEls.length) { const m = at(semEls[0]).y0 - 66 * k, cx = c.cx; spark(svg, cx, m, 9 * k, 'dim'); semEls.forEach((b) => { const lb = at(b.querySelector('.lab')), tone = REL_TONE[b.dataset.rel] || 'glacier', ex = lb.cx, ey = lb.y0 - 24 * k, left = ex < cx;
          path(svg, `M${cx + (left ? -26 : 26) * k} ${m + 4 * k}C${cx + (left ? -90 : 90) * k} ${m} ${ex} ${m + 8 * k} ${ex} ${ey}`, tone, 'sem:' + b.dataset.wi); dot(svg, ex, ey, 2.6 * k); }); }
      };
    }

    /* the groups of step 3: by where the character stands, by its reading, by level; from a link by meaning, the second word's own links, by their names */
    function groupsOf(e) { const D = W.D;
      if (e.pair) { const by = new Map(); for (const x of semOf(e.pair.w2)) { if (x.w === e.wi) continue; if (!by.has(x.rel)) by.set(x.rel, []); if (!by.get(x.rel).includes(x.w)) by.get(x.rel).push(x.w); } return [...by.entries()].map(([r, m]) => ({ key: r, pre: relName(r), big: '', post: '', tone: REL_TONE[r], members: m })); }
      const ch = D.kanji[e.ki][0], list = famList(e.ki, e.wi), G = (key, lab, big, members) => ({ key, pre: lab[0], big, post: lab[1], members });
      if (e.group === 'read') { const by = new Map(), whole = []; for (const wi of list) { const t = kanaAt(wi, ch); if (!t) { whole.push(wi); continue; } if (!by.has(t)) by.set(t, []); by.get(t).push(wi); } const out = [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([t, m]) => G('r:' + t, DT.read, t, m)); if (whole.length) out.push(G('whole', DT.whole, '', whole)); return out; }
      if (e.group === 'lv') { const out = []; for (const l of [5, 4, 3, 2, 1, 0]) { const m = list.filter((wi) => (D.words[wi][3] || 0) === l); if (m.length) out.push(G('lv:' + l, DT.lv, l ? 'N' + l : L.noLevel, m)); } return out; }
      const st = [], en = [], mi = []; for (const wi of list) { const a = Array.from(D.words[wi][0]); if (a[0] === ch) st.push(wi); else if (a[a.length - 1] === ch) en.push(wi); else mi.push(wi); }
      return [G('st', DT.starts, ch, st), G('en', DT.ends, ch, en), G('mi', DT.mid, ch, mi)].filter((g) => g.members.length); }
    function headEl(g, cls) { const n = el('div', 'hd ink ' + (cls || '')); if (g.pre) n.append(el('span', 'hl', g.pre)); if (g.big) n.append(el('span', 'hk' + (g.big.length > 2 ? ' small' : ''), g.big)); if (g.post) n.append(el('span', 'hl', g.post)); n.append(el('span', 'hn', String(g.members.length))); return n; }
    function selBlock(e, cls) { const D = W.D, s = e.sel, ch = e.ki >= 0 ? D.kanji[e.ki][0] : null, box = el('div', 'dsel ink ' + (cls || '')); if (s < 0) return box; box.append(readEl(s, ch), wordEl(s, ch), el('span', 'dg', glShort(s))); box.title = String(glossOf(s) || ''); return box; }
    /* (fix 1, the review's item 4) one form with its own whole reading as ruby; the character and the kana that read it are marked only where the data splits the reading (kanaOf):
     * otherwise the whole reading stands over the whole word, unmarked */
    function rubyForm(wi, ch) { const n = el('span', 'rf'), k = kanaOf(wi), w = W.D.words[wi][0]; n.dataset.wi = String(wi);
      if (!k) { n.textContent = w; return n; }
      if (!k.parts) { const r = document.createElement('ruby'); r.append(document.createTextNode(w), el('rt', '', k.whole)); n.append(r); return n; }
      for (const p of k.parts) { if (p.ch == null) { n.append(document.createTextNode(p.t)); continue; } const r = document.createElement('ruby'), mark = !!ch && p.ch === ch, rt = el('rt'); r.append(mark ? el('b', '', p.ch) : document.createTextNode(p.ch)); if (mark) rt.append(el('b', '', p.t)); else rt.textContent = p.t; r.append(rt); n.append(r); }
      return n; }
    function cmpEl(e) { const D = W.D; if (e.pair || e.sel < 0 || e.sel === e.wi) return null; const ch = D.kanji[e.ki][0], a = kanaOf(e.wi), b = kanaOf(e.sel); if (!a || !b) return null; const sure = !!(a.parts && b.parts && kanaAt(e.wi, ch) && kanaAt(e.sel, ch));
      const n = el('div', 'cmp ink'); n.append(rubyForm(e.wi, sure ? ch : null), el('span', 'ar', '\u2192'), rubyForm(e.sel, sure ? ch : null)); n.setAttribute('aria-label', D.words[e.wi][0] + ' ' + a.whole + ' \u2192 ' + D.words[e.sel][0] + ' ' + b.whole); return n; }
    function otherFam(e) { if (e.pair) return null; const ks = deepKs(e.wi); if (ks.length < 2) return null; return ks[(ks.indexOf(e.ki) + 1) % ks.length]; }
    function pairTop(e, k) { const D = W.D, p = e.pair, tone = REL_TONE[p.rel] || 'glacier', n = el('div', 'pairtop ink'), one = (wi) => { const o = el('div', 'one'); o.append(readEl(wi, null), wordEl(wi, null, 'dw' + (wi === p.w2 ? ' ' + tone : ''))); return o; }, rel = el('div', 'rel');
      rel.append(el('span', 'lab ' + tone, semLab(p.rel))); if (p.note) rel.append(el('span', 'nt', p.note)); n.append(one(e.wi), rel, one(p.w2)); return n; }

    /* (fix 2) a family too long for its side: its rows and their group names move into a column of their own that scrolls between top and bottom, its place kept in the
     * step (e.fs) so a choice in it leaves the list where it was; a line to a row runs only while the row shows (inFs); deepFits and the walks read what the column shows */
    function fsBox(e, pg, subs, bottom, xs) {
      const was = e.fs || [0, 0], boxes = [];
      ['L', 'R'].forEach((side, h) => { const items = [...pg.children].filter((n) => (n.classList.contains('row') && n.dataset.side === side) || subs.some((x) => x.el === n && x.side === side)); if (!items.length) return;
        const top0 = Math.min(...items.map((n) => parseFloat(n.style.top) || 0)) - 8, [x0, x1] = xs[h], box = el('div', 'fs3 ' + side); box.style.top = Math.round(top0) + 'px'; box.style.left = Math.round(x0) + 'px'; box.style.width = Math.round(x1 - x0) + 'px'; box.style.height = Math.max(80, Math.round(bottom - top0)) + 'px';
        let low = 0; for (const n of items) { const t = parseFloat(n.style.top) || 0; n.style.top = Math.round(t - top0) + 'px'; if (side === 'L') n.style.right = Math.round((parseFloat(n.style.right) || 0) - (S.W - x1)) + 'px'; else n.style.left = Math.round((parseFloat(n.style.left) || 0) - x0) + 'px'; box.append(n); low = Math.max(low, t - top0 + n.offsetHeight); }
        const end = el('div', 'fsend'); end.style.top = Math.round(low + 20) + 'px'; box.append(end); pg.append(box); box.scrollTop = was[h] || 0; boxes[h] = box;
        const edge = () => box.classList.toggle('below', box.scrollTop + box.clientHeight < box.scrollHeight - 2);
        box.addEventListener('scroll', () => { e.fs = boxes.map((b) => (b ? b.scrollTop : 0)); if (deep.down) deep.down.moved = true; edge(); deepRelines(); }, { passive: true }); edge(); });
    }
    const inFs = (n) => { const b = n && n.closest && n.closest('.fs3'); if (!b) return true; const r = n.getBoundingClientRect(), q = b.getBoundingClientRect(), cy = (r.top + r.bottom) / 2; return cy >= q.top + 4 && cy <= q.bottom - 4; };
    /* ---- 3 on a wide screen: the plate 03-voice-mac ---- */
    function mac3(e, pg, k) {
      const D = W.D, wi = e.wi, Hd = S.H - (S.foot || 0), Y = (v) => v * Hd / 1045, X = (f) => f * S.W, groups = groupsOf(e), ch = e.ki >= 0 ? D.kanji[e.ki][0] : null;
      if (!e.pair) { const all = groups.flatMap((g) => g.members); if (!all.includes(e.sel)) e.sel = all.length ? firstNew(wi, e.ki, all) : -1; }
      let top; if (e.pair) { top = pairTop(e, k); put(top, X(0.5), Y(92)); } else { top = el('div', 'dtop ink'); top.append(el('span', 'dk', ch), el('span', 'dg', kGl(e.ki))); put(top, X(0.5), Y(98)); }
      pg.append(top);
      const sides = [[groups[0]].filter(Boolean), [groups[1]].filter(Boolean)]; for (const g of groups.slice(2)) { const n0 = sides[0].reduce((t, x) => t + x.members.length + 1, 0), n1 = sides[1].reduce((t, x) => t + x.members.length + 1, 0); sides[n1 < n0 ? 1 : 0].push(g); }
      const heads = [null, null], rowsBy = new Map(), subs = []; let lowest = Y(880);
      [0, 1].forEach((h) => { const side = h === 0 ? 'L' : 'R', inner = X(h === 0 ? 0.236 : 0.764), gs = sides[h]; if (!gs.length) return;
        const hd = headEl(gs[0], h === 0 ? 'hdL' : 'hdR'); put(hd, X(h === 0 ? 0.275 : 0.722), Y(176) - 20 * k); hd.style.transform = 'translateX(-50%)'; if (gs[0].tone) hd.classList.add(gs[0].tone); heads[h] = hd; pg.append(hd);
        const slots = gs.reduce((t, g, q) => t + g.members.length + (q ? 1 : 0), 0), pitch = slots <= 7 ? 85 * k : Math.max(72 * k, (Y(880) - Y(330)) / Math.max(1, slots - 1)); let q = 0;
        gs.forEach((g, gi) => { if (gi) { const sb = headEl(g, 'sub'); put(sb, inner, Y(330) + q * pitch - 14 * k, side === 'L' ? 'right' : 'left'); subs.push({ el: sb, side, g }); pg.append(sb); q += 1; }
          for (const x of g.members) { const r = rowEl(x, ch, side, { ki: e.ki >= 0 ? e.ki : null, gold: x === e.sel, on: x === e.sel, fn: () => deepSet((t) => { t.sel = x; t.sentAt = null; }) }); put(r, inner, Y(330) + q * pitch - 36 * k, side === 'L' ? 'right' : 'left'); r.style.maxWidth = Math.round(side === 'L' ? inner - 24 : S.W - 86 - inner) + 'px'; r.dataset.g = g.key; if (x === e.sel) r.dataset.first = '1'; rowsBy.set(r, gi ? subs[subs.length - 1].el : hd); pg.append(r); lowest = Math.max(lowest, Y(330) + q * pitch + 40 * k); q += 1; } }); });
      if (!groups.length) { const none = el('div', 'gl ink', DT.none); put(none, X(0.5), Y(400)); none.style.transform = 'translateX(-50%)'; pg.append(none); }
      if (!e.pair) { const tabs = el('div', 'tabs'); ['pos', 'read', 'lv'].forEach((g, q) => { const b = btn('', [DT.tabs[q]], () => deepSet((t) => { t.group = g; t.fs = null; }), 'tab:' + g); b.setAttribute('aria-pressed', String(e.group === g)); tabs.append(b); }); put(tabs, X(0.5), Y(282)); tabs.style.transform = 'translateX(-50%)'; pg.append(tabs); }
      const mid = el('div', 'mid'); put(mid, X(0.5), Y(e.pair ? 300 : 362)); mid.style.width = Math.round(X(0.36)) + 'px'; mid.append(selBlock(e));
      const cm = cmpEl(e); if (cm) { cm.style.marginTop = Math.round(46 * k) + 'px'; mid.append(cm); }   // (fix 2, the re-review: more of the room about the example goes to the change of sound)
      if (e.sel >= 0) { const se = sentEl(e.sel, e); if (se) { se.style.marginTop = Math.round((cm ? 58 : 64) * k) + 'px'; mid.append(se); } const a = actsFor(e.sel, 'sky', false); a.style.marginTop = Math.round(64 * k) + 'px'; mid.append(a); }
      pg.append(mid);
      /* (fix 2, the design lead's re-review of 53f784db5, item 2) BOTH WAYS OUT ON THE SCREEN AT REST: the links stand wholly above the tab bar, and when a family is too long to
       * stand above them, its rows scroll inside their own column (fsBox), between the tabs and the links; the page itself does not move, so the character stays where it is */
      const bk = btn('lk', DJ ? [jaSpan(D.words[wi][0]), ' へ戻る  \u2197'] : [DT.backTo(), jaSpan(D.words[wi][0]), '  \u2197'], () => deepBack(), 'back'); put(bk, X(0.165), 0); bk.style.transform = 'translateX(-50%)'; pg.append(bk);
      const lkH = Math.max(44, bk.offsetHeight), yMax = Hd - 14 - lkH; let yb = Math.max(Y(945), lowest + 24 * k);
      if (yb > yMax) { yb = yMax; fsBox(e, pg, subs, yb - 18 * k, [[0, X(0.32) - 14], [X(0.68) + 14, S.W - 80]]); }
      bk.style.top = Math.round(yb) + 'px';
      const ok2 = otherFam(e); if (ok2 != null) { const lk = allLink(famList(ok2, wi).length, ok2, () => deepSet((t) => { const n = s3(wi, ok2); t.ki = ok2; t.sel = n.sel; t.group = 'pos'; t.sentAt = null; t.scroll = 0; t.fs = null; }), 'other'); put(lk, X(0.83), yb); lk.style.transform = 'translateX(-50%)'; pg.append(lk); }
      return (svg, at) => {
        const c = at(top.querySelector(e.pair ? '.rel' : '.dk'));
        [0, 1].forEach((h) => { if (!heads[h]) return; const hk = at(heads[h].querySelector('.hk') || heads[h]), L0 = h === 0, x0 = L0 ? c.x0 - 22 * k : c.x1 + 22 * k, y0 = c.cy, x1 = L0 ? at(heads[h]).x1 + 34 * k : at(heads[h]).x0 - 34 * k, y1 = hk.cy;
          path(svg, `M${x0} ${y0}C${(x0 * 2 + x1) / 3} ${y0 - 4 * k} ${(x0 + x1 * 2) / 3} ${y1 + 2 * k} ${x1} ${y1}`, e.pair ? 'stem' : 'stem'); spark(svg, x0, y0, 7 * k); spark(svg, x1, y1, 8 * k); });
        const bySide = { L: [], R: [] }; for (const [r] of rowsBy) bySide[r.dataset.side].push(r);
        for (const side of ['L', 'R']) { const rs = bySide[side], L0 = side === 'L', sgn = L0 ? 1 : -1; rs.forEach((r) => { const src = rowsBy.get(r), sib = rs.filter((x) => rowsBy.get(x) === src), q = sib.indexOf(r), n = sib.length; if (!inFs(r) || !inFs(src)) return; const a = at(src.querySelector('.hk') || src), bx = src.classList.contains('sub') ? (L0 ? a.x1 + 14 * k : a.x0 - 14 * k) : a.cx, by = src.classList.contains('sub') ? a.cy : a.y1 + 16 * k;
            const s = at(r.querySelector('.stk')), w = at(r.querySelector('.dw')), dx = L0 ? s.x1 + 23 * k : s.x0 - 23 * k, dy = w.cy, t = n > 1 ? q / (n - 1) : 0, d = (src.classList.contains('sub') ? 60 : 170) * k * (0.32 + 0.68 * t), on = r.classList.contains('on');
            path(svg, `M${bx} ${by}C${bx + sgn * d * 0.35} ${by + (dy - by) * 0.42} ${dx + sgn * d} ${dy - (dy - by) * 0.08} ${dx} ${dy}`, 'gold' + (on ? ' on' : '')); if (q === 0 || q === n - 1 || on) spark(svg, dx, dy, (on ? 9 : 7) * k, on ? '' : 'dim'); else dot(svg, dx, dy, 2.6 * k); }); }
      };
    }

    /* ---- 2 in the stream: the plate 02-fork-phone, between the app's bars; on a wide short screen the heads stand beside the word, as on the fork ---- */
    function ph2(e, pg, k, o) {
      const D = W.D, wi = e.wi, ks = e.ks, chs = ks.map((x) => D.kanji[x][0]), sems = semOf(wi).slice(0, 2), semW = sems.map((x) => x.w), fams = ks.map((x) => famList(x, wi));
      const cw = btn('pc', [readEl(wi, null), wordEl(wi, null), el('span', 'dg', glShort(wi) || glossOf(wi) || '')], () => deepSet((t) => { t.sent = !t.sent; }), 'centre');
      const heads = [], cols = [[], []], colEls = [], cr = el('div', 'two' + (o.wide ? ' cols3' : ''));
      [0, 1].forEach((h) => { const ki = ks[h], ch = chs[h], hb = btn('dh', [el('span', 'dr', kanaAt(wi, ch)), el('span', 'dk', ch), el('span', 'dg', kGl(ki))], () => deepPush(s3(wi, ki), 'head:' + h), 'head:' + h); if (h === e.side) hb.dataset.first = '1'; heads[h] = hb;
        const col = el('div', 'col'); for (const x of preview(wi, ki, fams[h].filter((y) => !semW.includes(y)), 3)) { const bn = boundNote(x, ki), r = btn('row ' + (h ? 'R' : 'L') + (x === e.mark ? ' on' : ''), [readEl(x, x === e.mark ? ch : null), wordEl(x, ch), el('span', 'gl', glShort(x) + (bn ? ' (' + bn + ')' : ''))], () => deepPush(s3(wi, ki, x), 'row:' + x), 'row:' + x); r.dataset.wi = String(x); r.dataset.side = h ? 'R' : 'L'; col.append(r); cols[h].push(r); }
        if (!cols[h].length) col.append(el('div', 'gl ink', DT.none)); col.append(allLink(fams[h].length, ki, () => deepPush(s3(wi, ki), 'all:' + h), 'all:' + h)); colEls[h] = col; cr.append(col); if (o.wide && !h) cr.append(el('div', 'gut')); });
      if (o.wide) { const t3 = el('div', 'top3'); t3.append(heads[0], cw, heads[1]); pg.append(t3); } else pg.append(cw);
      if (e.sent) { const se = sentEl(wi, e); if (se) pg.append(se); }
      if (!o.wide) { const hr = el('div', 'two'); hr.append(heads[0], heads[1]); pg.append(hr); }
      pg.append(cr);
      let semEls = []; if (sems.length) { const sr = el('div', 'two sems'); semEls = sems.map((x) => { const b = semBtn(wi, x); sr.append(b); return b; }); pg.append(sr); }
      pg.append(actsFor(wi, 'in', true));
      return (svg, at) => { if (o.wide) cr.style.setProperty('--mid', Math.round(at(cw).x1 - at(cw).x0 + 56) + 'px'); const c = at(cw.querySelector('.dw')), mx = at(pg).x1 / 2;
        [0, 1].forEach((h) => { const hk = at(heads[h].querySelector('.dk')), L0 = h === 0, sg = L0 ? 1 : -1;
          if (o.wide) { const x0 = L0 ? c.x0 - 12 : c.x1 + 12, y0 = c.cy, x1 = L0 ? hk.x1 + 16 : hk.x0 - 16, y1 = hk.cy; path(svg, `M${x0} ${y0}C${(x0 * 2 + x1) / 3} ${y0 - 4} ${(x0 + x1 * 2) / 3} ${y1 - 10} ${x1} ${y1}`, 'stem'); spark(svg, x0, y0, 5); spark(svg, x1, y1, 6); }
          else { const x0 = L0 ? c.x0 - 8 : c.x1 + 8, y0 = c.cy, x1 = hk.cx + (L0 ? 22 : -22), y1 = hk.y0 - 4; path(svg, `M${x0} ${y0}C${x0 + (L0 ? -14 : 14)} ${y0 + 20} ${x1 + (L0 ? 14 : -14)} ${y1 - 30} ${x1} ${y1}`, 'stem'); spark(svg, x0, y0, 5); spark(svg, x1, y1, 5); }
          /* the gold veins: a fine bundle from under the head down the inner edge of its own column (never across the middle: the two sides keep the gutter between them as air),
           * each strand turning in to its word with the tip 9 px from the word itself (fix 1, the review's item 5) */
          const hg = at(heads[h].querySelector('.dg')), bx = hg.cx + sg * Math.min(14, (hg.x1 - hg.x0) * 0.3), by = hg.y1 + 4, cb = at(colEls[h]), inner = L0 ? cb.x1 : cb.x0;
          let edge = L0 ? -1e9 : 1e9; for (const r of cols[h]) for (const n of r.children) { const a = at(n); edge = L0 ? Math.max(edge, a.x1) : Math.min(edge, a.x0); }
          const trunk = L0 ? Math.min(inner - 4, edge + 12) : Math.max(inner + 4, edge - 12);   // (just past the column's widest writing, never past its own edge)
          cols[h].forEach((r, q) => { const w = at(r.querySelector('.dw')), dx = L0 ? w.x1 + 9 : w.x0 - 9, dy = w.cy, gx = trunk + sg * (cols[h].length - 1 - q) * 3, y2 = Math.max(by + 30, dy - 16);
            path(svg, `M${bx} ${by}C${bx} ${by + 14} ${gx} ${by + 8} ${gx} ${Math.min(by + 30, y2)}L${gx} ${y2}Q${gx} ${dy} ${dx} ${dy}`, 'gold' + (r.classList.contains('on') ? ' on' : '')); spark(svg, dx, dy, 4); }); });
        if (semEls.length) { const t0 = at(semEls[0]).y0 - 2; semEls.forEach((b) => { const lb = at(b.querySelector('.lab')), tone = REL_TONE[b.dataset.rel] || 'glacier', L0 = lb.cx < mx; path(svg, `M${mx + (L0 ? -10 : 10)} ${t0}Q${(mx + lb.cx) / 2} ${t0 - 6} ${lb.cx} ${lb.y0 - 4}`, tone, 'sem:' + b.dataset.wi); dot(svg, lb.cx, lb.y0 - 4, 2); }); }
      };
    }
    /* ---- 3 in the stream: the plate 03-voice-phone; on a wide short screen the chosen word and its sentence stand beside the family ---- */
    function ph3(e, pg, k, o) {
      const D = W.D, wi = e.wi, groups = groupsOf(e), ch = e.ki >= 0 ? D.kanji[e.ki][0] : null;
      if (!e.pair && (e.sel < 0 || !groups.some((g) => g.members.includes(e.sel)))) { const all = groups.flatMap((g) => g.members); e.sel = all.length ? firstNew(wi, e.ki, all) : -1; }
      if (!e.pair) { const tabs = el('div', 'tabs'); ['pos', 'read', 'lv'].forEach((g, q) => { const b = btn('', [DT.tabs[q]], () => deepSet((t) => { t.group = g; t.pick = -1; }), 'tab:' + g); b.setAttribute('aria-pressed', String(e.group === g)); tabs.append(b); }); pg.append(tabs); }
      else { const p = el('div', 'pair ink'), tone = REL_TONE[e.pair.rel] || 'glacier'; p.append(wordEl(wi, null), el('span', 'lab ' + tone, semLab(e.pair.rel)), wordEl(e.pair.w2, null, 'dw ' + tone)); if (e.pair.note) p.append(el('span', 'nt', e.pair.note)); pg.append(p); }
      let A = pg, Bx = pg; if (o.wide) { const sp = el('div', 'split'); A = el('div', 'sa'); Bx = el('div', 'sb'); sp.append(A, Bx); pg.append(sp); }
      A.append(selBlock(e)); const cm = cmpEl(e); if (cm) A.append(cm);
      if (e.sel >= 0) { const se = sentEl(e.sel, e); if (se) A.append(se); A.append(actsFor(e.sel, 'sky', true)); }
      const pick = e.pick >= 0 && e.pick < groups.length ? e.pick : Math.max(0, groups.findIndex((g) => g.members.includes(e.sel)));
      const gr = el('div', 'grp'); groups.forEach((g, q) => { const b = btn('', [g.pre ? g.pre + ' ' : '', g.big ? jaSpan(g.big) : '', g.post ? g.post + ' ' : '', '  ' + g.members.length], () => deepSet((t) => { t.pick = q; }), 'grp:' + g.key); b.setAttribute('aria-pressed', String(q === pick)); if (g.tone) b.classList.add(g.tone); gr.append(b); }); Bx.append(gr);
      const rows = el('div', 'rows'), rs = []; for (const x of (groups[pick] ? groups[pick].members : []).filter((y) => y !== e.sel)) { const r = rowEl(x, ch, 'P', { ki: e.ki >= 0 ? e.ki : null, fn: () => deepSet((t) => { t.sel = x; t.sentAt = null; }) }); r.dataset.g = groups[pick].key; r.classList.remove('P'); rows.append(r); rs.push(r); } Bx.append(rows);
      if (!groups.length) Bx.append(el('div', 'gl ink', DT.none));
      const ok2 = otherFam(e); if (ok2 != null) { const lk = allLink(famList(ok2, wi).length, ok2, () => deepSet((t) => { const n = s3(wi, ok2); t.ki = ok2; t.sel = n.sel; t.group = 'pos'; t.pick = -1; t.sentAt = null; t.scroll = 0; }), 'other'); lk.classList.add('end'); Bx.append(lk); }
      return (svg, at) => { if (!rs.length) return; const pts = rs.map((r) => { const w = at(r.querySelector('.dw')), st = at(r.querySelector('.stk')); return [st.x0 - 14, w.cy]; }); const x0 = pts[0][0];
        for (let q = 0; q + 1 < pts.length; q += 1) { const [ax, ay] = pts[q], [bx2, by2] = pts[q + 1]; path(svg, `M${ax} ${ay}C${x0 - 9} ${ay + (by2 - ay) * 0.3} ${x0 - 9} ${ay + (by2 - ay) * 0.7} ${bx2} ${by2}`, 'gold'); } pts.forEach(([x, y]) => dot(svg, x, y, 3)); };
    }

    /* the empty sky of a step: one clean click (or tap) closes it, as Escape does; never a drag, a second finger, the wheel, a double click, or in its first 0.7 s */
    const voidAt = (t) => t === dv || (t && t.classList && (t.classList.contains('dp') || t.classList.contains('fs3')));   // (fix 2: the empty part of a scrolling column is the empty sky too)
    dv.addEventListener('pointerdown', (ev) => { if (deep.down && deep.down.id !== ev.pointerId) { deep.down.multi = true; return; } deep.down = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, type: ev.pointerType, empty: voidAt(ev.target), moved: false, multi: false }; });
    dv.addEventListener('pointermove', (ev) => { const d = deep.down; if (!d || ev.pointerId !== d.id) return; const s = d.type === 'touch' ? 10 : d.type === 'pen' ? 6 : 4; if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > s) d.moved = true; });
    dv.addEventListener('pointercancel', () => { if (deep.down) deep.down.moved = true; });
    dv.addEventListener('scroll', () => { if (deep.down) deep.down.moved = true; }, { passive: true });
    /* (fix 2, the design lead's re-review of 53f784db5, item 4) AN HONEST EMPTY SKY: a touch browser moves a tap that lands near a control onto it (Chromium did so from 8.7 px
     * outside a head at 844 x 390, and 伝言's family opened). Where the finger came down on the empty sky more than 6 px from the control the click was given to, the click
     * is the empty sky's: it goes back one step, as any tap there does */
    dv.addEventListener('click', (ev) => { const d = deep.down, b = ev.target && ev.target.closest ? ev.target.closest('button') : null; if (!d || !b || !dv.contains(b)) return;
      const r = b.getBoundingClientRect(), off = Math.hypot(Math.max(r.left - d.x, 0, d.x - r.right), Math.max(r.top - d.y, 0, d.y - r.bottom)); if (off <= 6) return;
      if (!voidAt(dv.getRootNode().elementFromPoint(d.x, d.y))) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); deep.down = null; if (ev.detail > 1 || d.moved || d.multi || performance.now() - deep.wheelAt < 350 || S.t - deep.t0 < 0.7) return; deepBack(); }, true);
    dv.addEventListener('click', (ev) => { const d = deep.down; deep.down = null; if (!d || ev.detail > 1 || d.moved || d.multi || !d.empty || !voidAt(ev.target)) return; if (performance.now() - deep.wheelAt < 350 || S.t - deep.t0 < 0.7) return; deepBack(); });
    dv.addEventListener('wheel', (ev) => { deep.wheelAt = performance.now(); if (deep.down) deep.down.moved = true; ev.stopPropagation(); const col = ev.target && ev.target.closest ? ev.target.closest('.fs3') : null; if (ev.ctrlKey || (dv.scrollHeight <= dv.clientHeight + 1 && !(col && col.scrollHeight > col.clientHeight + 1))) ev.preventDefault(); }, { passive: false });
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) dv.addEventListener(g, (ev) => { ev.preventDefault(); ev.stopPropagation(); deep.wheelAt = performance.now(); });
    web.deep = () => ({ depth: deep.stack.length, steps: deep.stack.map((e) => ({ step: e.step, wi: e.wi, ki: e.ki, sel: e.sel, pair: e.pair ? e.pair.w2 : -1, group: e.group, mark: e.mark, side: e.side })), scroll: dv.scrollTop });
    web.deepOpen = deepOn; web.deepBack = deepBack;
    web.draw = () => {
      const pal = S.pal; web.wsHits.length = 0; famMore.length = 0; TBp.length = 0; for (const b of TB) TBp.push(b); TB.length = 0; tbMute = false;
      if (deepOn() && S.t - deep.t0 > 0.3) return;   // (21 Dec) under the deeper word view the open word waits, unseen and untouched, as he left it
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
    const fitMoving = (it) => Math.abs(it.x.v) + Math.abs(it.y.v) + Math.abs(it.s.v) > 30;
    /* (fix 2, the design lead's re-review of 53f784db5, item 1) A WORD SHOWN STANDS WHOLE AND CLEAR. At rest, a word beside the open word whose writing (the word, its reading, its
     * meaning; for a word linked by meaning, its note too) would lie over any other writing of the view, over a bar the app keeps, under the tab bar or past the screen's edge, or
     * whose meaning would have to be cut short, folds into the nearer layer (it comes back nearer, and its kanji's "N more" counts it). Of two, the later in its fan folds. */
    // A note measured in flight can briefly shorten a meaning. Wait for a settled sample before folding it for good.
    function fitCull() {
      if (!wordView() || deepOn() || fam.on || wz.k > 1.003 || Math.abs(wz.ox) + Math.abs(wz.oy) > 1 || wz.back) { web.fitAt = S.t; return; }   /* (only the word's own rest: at its whole size and in its own place; a view the hand has moved is not the layout) */
      if (S.t - Math.max(web.cur.t0 + 0.25, web.fitAt || 0) < 0.8 || S.frame % 5 !== 2) return;   /* (once the word has stood 0.8 s at its whole size: never while it comes back from nearer) */
      const its = [...web.items.values()].filter((it) => it.kind === 'w' && it.role !== 'centre' && !it.out);
      if (!its.length || capR.some((box) => box.moving) || its.some((it) => !it.born || it.a.x < 0.9 || fitMoving(it))) return;   /* (and every word in its place: the sway alone moves them, slowly) */   /* (once every word has come; the sway is slow and a fold is for good, so a word that meets another at any moment of it folds) */
      const wb = wrap.getBoundingClientRect(), rel = (q) => [q.left - wb.left, q.top - wb.top, q.right - wb.left, q.bottom - wb.top], H = S.H - (S.foot || 0);
      const fixed = [[-1e4, H, 1e4, 1e4], [-1e4, -1e4, 0, 1e4], [S.W, -1e4, 1e4, 1e4]];
      for (const q of S.clear || []) if (Array.isArray(q)) fixed.push([q[0], q[1], q[0] + q[2], q[1] + q[3]]);
      for (const q of opt.rails ? opt.rails() || [] : []) fixed.push([q[0], q[1], q[0] + q[2], q[1] + q[3]]);
      if (shown(tools) && !tools.classList.contains('away')) { const q = rel(tools.getBoundingClientRect()); if (q[2] > q[0]) fixed.push(q); }
      if (shown(trailEl)) for (const n of trailEl.querySelectorAll('button')) { const q = rel(n.getBoundingClientRect()); if (q[2] > q[0]) fixed.push(q); }
      if (shown(legend)) for (const n of legend.children) if (+getComputedStyle(n).opacity > 0.3) { const q = rel(n.getBoundingClientRect()); if (q[2] > q[0]) fixed.push(q); }
      const ink = (node) => { const out = []; const tw = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) { if (!t.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(t); for (const q of rg.getClientRects()) if (q.width >= 1 && q.height >= 1) out.push(rel(q)); } for (const b of node.querySelectorAll('button')) { const q = rel(b.getBoundingClientRect()); if (q[2] > q[0]) out.push(q); } return out; };
      const capsOf = new Map(), placed = fixed.slice();
      for (const cp of web.caps) { if (!cp.node.isConnected || +cp.node.style.opacity < 0.3) continue; const list = ink(cp.node); if (cp.of && cp.of.kind === 'w' && cp.of.role !== 'centre') capsOf.set(cp.of, (capsOf.get(cp.of) || []).concat(list)); else for (const q of list) placed.push(q); }
      const mine = new Set(its.map((it) => it.id));
      const cId = web.cur.id; for (const b of TB) if (b.k === 'kanji' || (b.id === cId && !mine.has(b.id))) placed.push([b.x0, b.y0, b.x1, b.y1]);   /* (the open word, its readings and its kanji; a word folding away is no longer there) */
      const over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1.5;
      const rank = (it) => (it.role === 'fam' ? 0 : it.role === 'sem' ? 1 : 2) * 1e4 + (it.hub ? [...web.items.values()].filter((o) => o.role === 'hub').indexOf(it.hub) : 0) * 100 + (it.qq != null ? it.qq : it.q || 0);
      let folded = 0;
      for (const it of its.sort((a, b) => rank(a) - rank(b))) {
        const pcs = TB.filter((b) => b.id === it.id && b.k !== 'kanji').map((b) => [b.x0, b.y0, b.x1, b.y1]).concat(capsOf.get(it) || []);
        if (!pcs.length) continue;
        if (it.cutG || pcs.some((q) => placed.some((f) => over(q, f)))) { it.kIn = Math.max(1.5, it.kIn || 0); it.out = true; folded += 1; continue; }
        for (const q of pcs) placed.push(q);
      }
      if (folded) web.culled = (web.culled || 0) + folded;
    }
    web.after = () => {
      const u = scaleU(); margin(); placeWordCard(); if (wvNodes.size) placeWordView();
      fitCull();
      if (web.cur) { const tO = S.t - web.cur.t0; for (const row of legendRows) { let a = 0; if (row.k === 'turn') a = tO > 1.5 ? 1 : 0; else for (const l of web.lines) if (l.kind === row.k && l.p.x > a) a = l.p.x; if (wordView() && wz.k > 1.02) a = 0; row.node.style.opacity = a.toFixed(2); } }   /* (a nearer word: the key steps aside for the words unfolding under it, and "drag to turn it" is no longer so) */
      if (!web.cur && S.frame % 45 === 3) refreshReach();
      if (focused) { const q = focused.pos(); if (q) { ring.style.opacity = '1'; ring.style.width = (q.w + 14).toFixed(1) + 'px'; ring.style.height = (q.h + 8).toFixed(1) + 'px'; ring.style.transform = 'translate(' + (q.x - q.w / 2 - 7).toFixed(1) + 'px,' + (q.y - q.h / 2 - 4).toFixed(1) + 'px)'; } else ring.style.opacity = '0'; }
      if (frontBtn && W.tgt) { const g = W.tgt, away = W.lens === 'star' && W.star && W.star.ok ? !web.cur && W.starAway() : !web.cur && g.ov < 0.5 && (Math.abs(g.yaw) > 0.06 || Math.abs(g.pitch) > 0.06 || Math.abs(g.offY) > 25 || Math.abs(g.offZ) > 50); if (frontBtn.hidden === away) {
          const held = hand && !away && tools.getRootNode().activeElement === frontBtn;
          frontBtn.hidden = !away;
          if (held) (lensBtn[W.lens] || overBtn)?.focus({ preventScroll:true });
        }
      }
      const tOpen = web.cur ? S.t - web.cur.t0 : 9;
      if (wordView()) for (const it of web.items.values()) { const m = it.mo; if (m && m.btn && m.vis != null) { const key = m.seen ? [...m.seen].join(',') : String(m.vis); if (m.said !== key) { m.said = key; moreSet(m.btn, m, moreLeft(m, m.vis)); } } }
      if (wordView() && S.frame % 12 === 5) { capR.length = 0; uiR.length = 0; const wb = wrap.getBoundingClientRect(), rel = (r) => ({ x0: r.left - wb.left, y0: r.top - wb.top, x1: r.right - wb.left, y1: r.bottom - wb.top });
        if (wz.k > 1.02) { for (const c of trailEl.children) { const r = c.getBoundingClientRect(); if (r.width > 0 && shown(trailEl)) uiR.push(rel(r)); } const tl = ui.querySelector('.tools'); if (shown(tl)) { const r = tl.getBoundingClientRect(); if (r.width > 0) uiR.push(rel(r)); } for (const c of S.clear || []) if (Array.isArray(c)) uiR.push({ x0: c[0], y0: c[1], x1: c[0] + c[2], y1: c[1] + c[3] }); }
        for (const cp of web.caps) if (cp.node.isConnected) { cp.w = cp.node.offsetWidth; cp.h = cp.node.offsetHeight; }   /* (each note's size, for where it passes under a control: see the notes below) */
        for (const cp of web.caps) { if (!cp.node.isConnected || cp.hush || +cp.node.style.opacity < 0.3) continue; for (const c of (cp.part === 'body' ? cp.node.children : [cp.node])) { const r = c.getBoundingClientRect(); if (r.width > 0) capR.push({ ...rel(r), moving: fitMoving(cp.of) }); } } }   /* (20 Dec) where the notes stand, so a meaning under a word never runs into one */
      for (const cp of web.caps) { const it = cp.of, node = cp.node, a = it.born ? clamp((it.a.x - 0.35) / 0.65, 0, 1) * (cp.wait ? clamp((tOpen - cp.wait) / 0.24, 0, 1) : 1) : 0;
        cp.hush = !!(uiR.length && wz.k > 1.02 && wordView() && cp.lx != null && cp.w) && (() => { const x0 = cp.left ? cp.lx : cp.lx - cp.w / 2, y0 = cp.up ? cp.ly - cp.h : cp.ly; return uiR.some((q) => x0 + cp.w > q.x0 && x0 < q.x1 && y0 + cp.h > q.y0 && y0 < q.y1); })();   /* a note under a control that stays put steps back to a trace (where it stood last frame) */
        node.style.opacity = (cp.hush ? 0.1 * a : a).toFixed(3); if (a <= 0) continue;
        const sk = it.s.x / (it.size * u || 1), x = it.x.x + (cp.dx || 0) * sk * u, y = it.y.x + cp.dy * sk * u; cp.lx = x; cp.ly = y; node.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + (cp.left ? '' : ' translateX(-50%)') + (cp.up ? ' translateY(-100%)' : ''); }
      if (tipOn) { let x = 0, y = 0, s = 0, ok = false; if (tipOn.t === 's') { const st = W.star; if (st.ss[tipOn.i] > 0) { x = st.sx[tipOn.i] + st.dx[tipOn.i]; y = st.sy[tipOn.i] + st.dy[tipOn.i]; s = Math.max(12, st.cs[tipOn.i]); ok = true; } }   /* (where it is drawn: a family floats up to 21 px from where it rests, and the note stood that far beside its kanji) */ else if (tipOn.t === 'vk') { const q = (W.star.vHits || []).find((z) => z.t === 'vk' && z.i === tipOn.i && z.name); if (q && W.star.wv) { x = q.x; y = q.y; s = q.h / 1.24 + 6; ok = true; } } else if (tipOn.t === 'sw') { const q = W.star.wHits.find((z) => z.wi === tipOn.i); if (q) { x = q.x; y = q.y; s = q.h / 1.4; ok = true; } } else if (tipOn.t === 'kw') { const q = W.river && W.river.hits.find((z) => z.i === tipOn.i); if (q) { x = q.x; y = q.y; s = q.h / 1.3; ok = true; } } else if (tipOn.t === 'g') { const q = W.gHits.find((z) => z.i === tipOn.q.i); if (q) { x = q.x; y = q.y; s = q.s; ok = true; } } else if (tipOn.t === 'r') { const q = W.sHits.find((z) => z.gi === tipOn.i); if (q) { x = q.x; y = q.y + q.b; s = q.s; ok = true; } } else if (tipOn.t === 'h') { const q = W.hHits.find((z) => z.k === tipOn.i); if (q) { x = q.x; y = q.y; s = q.s; ok = true; } } else if (tipOn.t === 'w') { if (W.visAt[tipOn.i] >= S.frame - 1) { const o = tipOn.i * 5; x = W.vis[o]; y = W.vis[o + 1]; s = W.vis[o + 2]; ok = true; } } else { const it = tipOn.item; x = it.x.x; y = it.y.x; s = it.s.x; ok = web.items.has(it.key); }
        if (ok) { tip.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; tip.firstChild.style.bottom = (s * 0.62 + 5) + 'px';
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
        if (W.lens === 'sound') { for (const wi of (W.sameSound(h.i) ? W.byReading.get(W.rd[h.i]) || [] : [])) if (wi !== h.i && W.sameSound(wi) && W.visAt[wi] >= S.frame - 1) { kin.add(wi); lines.push(wi); } }   /* (truth repair: W.sameSound) */
        else if (W.lens === 'mean' && W.mOrder) { const rm = W.mOrder.realmOf[h.i], near = []; for (const wi of W.hits) { if (wi === h.i || W.mOrder.realmOf[wi] !== rm) continue; const q = wi * 5; near.push([Math.hypot(W.vis[q] - hx, W.vis[q + 1] - hy), wi]); } near.sort((x, y) => x[0] - y[0]); for (const [, wi] of near.slice(0, 8)) { kin.add(wi); lines.push(wi); } }
        else if (W.lens === 'read' && W.rOrder) { const a = W.rOrder.home[h.i]; if (a >= 0) { const near = []; for (const wi of W.ctx.articleWords[a]) { if (wi === h.i || W.rOrder.home[wi] !== a || W.visAt[wi] < S.frame - 1) continue; const q = wi * 5; near.push([Math.hypot(W.vis[q] - hx, W.vis[q + 1] - hy), wi]); } near.sort((x, y) => x[0] - y[0]); for (const [, wi] of near.slice(0, 8)) { kin.add(wi); lines.push(wi); } } }
        else for (const k of D.words[h.i][4]) { const near = []; for (const wi of W.fam[k]) { if (wi === h.i || W.visAt[wi] < S.frame - 1 || W.vis[wi * 5 + 3] < 0.1) continue; const q = wi * 5; near.push([Math.hypot(W.vis[q] - hx, W.vis[q + 1] - hy), wi]); } near.sort((a, b) => a[0] - b[0]); for (const [d2, wi] of near.slice(0, 5)) { if (d2 > 440) break; if (!kin.has(wi)) { kin.add(wi); lines.push(wi); } } }   // only kin that stand near: a thread never runs across the whole sky
        W.kin = kin; wake.lines = lines; }
      else if (h && h.t === 'h' && W.mOrder) { const hd = W.mOrder.heads.find((x) => x.k === h.i), own = hd ? hd.words.filter((wi) => W.visAt[wi] >= S.frame - 1 && !W.front[wi]) : []; if (own.length) { wake.i = own[0]; W.kin = new Set(own); wake.lines = []; } else wake.i = -1; }   // a head touched: its own words light up
      else wake.i = -1;
    };
    W.drawPath = () => {
      const wk = web.walk; if (wk.length < 1) return; const over = S.view ? S.view.over : 0, a0 = (0.34 + 0.4 * over) * (1 - 0.7 * S.dim.x), col = S.pal.cord; let prev = null, prevId = -1;
      for (const id of wk) { const p = W.project(id), on = p && p.z2 > 70 && p.x > -300 && p.x < S.W + 300 && p.y > -300 && p.y < S.H + 300 ? p : null;
        if (on && prev) { const dx = on.x - prev.x, dy = on.y - prev.y, box = (q, wid) => { const hw = (W.visAt[wid] >= S.frame - 1 ? W.vis[wid * 5 + 4] / 2 : q.size * 1.2) + 7, hh = q.size * 0.62 + 6; return 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh, 1e-6); }, k0 = over > 0.5 ? 0 : box(prev, prevId), k1 = over > 0.5 ? 0 : box(on, id);
          if (k0 + k1 < 0.95) W.pushLine(prev.x + dx * k0, prev.y + dy * k0, on.x - dx * k1, on.y - dy * k1, 0, 1.3, col, a0, 1); }
        if (on && over > 0.5) W.pushLabel(on.x, on.y, 3.4, null, 0, col, Math.min(1, a0 * 2.2), col, 0, 0, { u: 0, v: 0 });
        prev = on; prevId = id; }
    };
    W.drawWake = () => {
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
