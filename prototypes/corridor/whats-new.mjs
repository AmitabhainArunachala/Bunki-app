/** What is new in this build: the list behind "New in this build" (prototype-layer.mjs), and nothing older.
 *
 * It answers one question: what changed since the last build the owner was shown? So when a build has been shown,
 * SINCE moves to it and every row leaves. A row is one change a person can open, in plain words, with what to try there.
 *
 *   go      this page's address from its `?` on. `pl=<id>` runs the row's `arrive` once the page is up.
 *   arrive  what the Go still has to press or open to stand on the changed thing itself.
 *   land    what must be on the screen then. scripts/prototype/preview-gate.mjs presses every Go on the built site
 *           and looks for it. `room` says the thing is inside the Study Room's own page.
 *   needs   'voice' where the address must have a voice server. Without one the row is not offered as something to try;
 *           the panel says so instead.
 *
 * scripts/prototype/whats-new.mjs ties each row to the commits it describes, and fails when a change a person can see
 * has no row, or a row has no change. Pure data: no DOM, no imports. */

export const SINCE = Object.freeze({
  sha: 'c192800838c648be3547939c2502bbf3b2fe133e',
  date: '2026-12-21',
});

export const ROWS = Object.freeze([
  {
    id: 'study-room',
    ja: '湖の学習室',
    en: 'The Study Room by the lake',
    lineJa: '「学習を始める」を押してください。画面には大きくなった文字のカードだけが残ります。左上の「×」で今日の画面に戻り、その左上の「Bunki」で出られます。',
    lineEn: 'Press Study now: only the card stays on the screen, in larger, heavier type. The × at the top left puts the card aside and shows Today; Bunki, at the top left there, takes you back.',
    go: '?room=study-room',
    land: { room: true, see: '.today-plan' },
  },
  {
    id: 'trial-cards',
    ja: '毎日の新しいカード',
    en: 'New cards every day',
    lineJa: 'この試作版では学習日ごとに新しいカードが出ます。数は設定で変えられ、はじめは20枚です。学ぶものがない日は、理由と次に押すものが一つ出ます。',
    lineEn: 'This test copy gives you new cards each study day: 20 to begin with, and Settings changes the number. When there is nothing to study, it says why and gives you one thing to press.',
    go: '?room=study-room',
    land: { room: true, see: '.today-plan [data-start], .today-plan [data-room-empty], .today-plan [data-show-all-decks]' },
  },
  {
    id: 'extra-practice',
    ja: '追加練習のあと、元のカードに戻る',
    en: 'Back to your card after extra practice',
    lineJa: '学習の途中で右上の ⋯ から「記録」を開き、カードの「追加練習」を押してください。終えると、途中だったカードに同じ残り枚数で戻ります。',
    lineEn: 'During a session, open ⋯ at the top right, then Record, and press Extra practice on a card. Finish it and you are back on the card you left, with the same number to go.',
    go: '?room=study-room',
    land: { room: true, see: '.room-menu' },
  },
  {
    id: 'fast-answers',
    ja: '右で「正解」、左で「もう一度」',
    en: 'Swipe right for Good, left for Again',
    lineJa: 'カードを開いてから、右へスワイプするか右はしを押すと「正解」、左なら「もう一度」です。四つのボタンもそのままあります。',
    lineEn: 'Turn the card. Then swipe right, or tap its right edge, for Good; swipe or tap left for Again. The four buttons are still there.',
    go: '?deck=n2&pl=fast-answers',
    arrive: { press: '#kp-start' },
    land: { see: '.kp-study' },
  },
  {
    id: 'whole-backs',
    ja: 'カードの裏に全部',
    en: 'The whole answer on the back',
    lineJa: 'カードを開くと、文章全体の英語と、聞かれた文の印、ことばの説明が出ます。裏のことばは押すと開きます。',
    lineEn: 'Turn the card: the whole passage is there in English, with the sentence you were asked marked, and an explanation of the word. Tap any word on the back to open it.',
    go: '?deck=n2&pl=whole-backs',
    arrive: { press: '#kp-start' },
    land: { see: '.kp-study' },
  },
  {
    id: 'word-families',
    ja: 'ことばの家族',
    en: 'Word families in the sky',
    lineJa: 'ことばを押し、その下の「言葉の家族」を押してください。漢字ごとに、同じ字のことばが開きます。何もない空を押すと一つ戻ります。',
    lineEn: 'Tap a word, then Word families under it: each of its kanji opens its own words. A tap on the empty sky goes back one step.',
    go: '?skydir=star7',
    land: { see: '#bunki-sky' },
  },
  {
    id: 'study-day',
    ja: '一日の始まりは午前4時',
    en: 'The day starts at 4 AM',
    lineJa: '復習の間隔は Anki と同じ計算です。夜ふけの学習は前の日に数え、今日のカードは一日じゅう待っています。学習室だけは、まだ0時に変わります。',
    lineEn: 'Cards are spaced as Anki spaces them. Late-night study counts for the day before, and a card due today waits all day. The Study Room alone still turns over at midnight.',
    go: '?room=tray',
    land: { see: 'main' },
  },
  {
    id: 'four-choices',
    ja: '4択は練習だけ',
    en: 'Four choices are practice only',
    lineJa: '「答え方」で「4択」を選ぶと、選んでも予定は変わりません。正解なら自動で次へ進みます。',
    lineEn: 'Under how you answer, pick Multiple choice. A pick leaves your schedule as it was, and a right one moves on by itself.',
    go: '?deck=n2&pl=four-choices',
    arrive: { press: '#kp-to-settings' },
    land: { see: '[data-pref="mode:choice"]' },
  },
  {
    id: 'wall-level',
    ja: 'あなたのレベルで開く漢字の壁',
    en: 'The kanji Wall at your level',
    lineJa: '壁は、選んだレベルの字に明かりをつけて開きます。レベルは星の空の左はしで選べます。',
    lineEn: 'The Wall opens with the kanji of your level lit and every other one in its place. Choose your level at the left edge of the star sky.',
    go: '?skydir=star7&pl=wall-level',
    arrive: { open: 'wall' },
    land: { see: ':root[data-poster-open] #bunki-poster-root' },
  },
  {
    id: 'speaker-only',
    ja: '押したときだけ話す',
    en: 'Silent until you press a speaker',
    lineJa: '声は自動では出ません。スピーカーの印を押したときだけ読みます。耳の印はなくなりました。',
    lineEn: 'Nothing plays by itself any more. A voice reads only when you press a speaker, and the ear mark is gone.',
    go: '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD',
    land: { see: '#sheet' },
    needs: 'voice',
  },
  {
    id: 'even-voices',
    ja: '同じ大きさの声、正しい高低',
    en: 'Even voices, the right pitch',
    lineJa: '四人の声の大きさがそろい、ことばは書かれたとおりに読まれるので高低も正しくなりました。飴と雨、橋と箸を聞きくらべてください。',
    lineEn: 'The four voices are equally loud, and a word is spoken from its writing, so it keeps its pitch. Compare 飴 with 雨, or 橋 with 箸.',
    go: '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD',
    land: { see: '#sheet' },
    needs: 'voice',
  },
  {
    id: 'read-aloud',
    ja: '読みものを全部聞く',
    en: 'Whole texts read aloud',
    lineJa: '「聞く」を押すと、保存した文章や貼り付けた文章も最後まで読みます。穴のあるカードは、穴で間を置きます。',
    lineEn: 'Press Listen and saved or pasted texts are read to the end too. A card with a hole in it pauses at the hole.',
    go: '?read=bunki-essay-n1-city',
    land: { see: '.reader' },
    needs: 'voice',
  },
  {
    id: 'quiet-pictures',
    ja: '静かな絵に戻した記事',
    en: 'Quieter pictures on eight articles',
    lineJa: '強すぎた八枚の絵を、前の静かな絵に戻しました。これはその一つです。',
    lineEn: 'Eight pictures that were too loud are back to the calmer ones. This is one of them.',
    go: '?read=bunki-read-n2-icecube-nobel',
    land: { see: '.reader' },
  },
  {
    id: 'word-lines',
    ja: '読み直した言葉の意味',
    en: 'Checked word meanings',
    lineJa: '宙の言葉およそ四千二百の意味を読み直し、よく使う意味を先にしました。口は「mouth」です。意味がなかった四百九十ほどの言葉にも、意味が入りました。',
    lineEn: 'In the sky some 4,200 words now say their main sense first: 口 is “mouth”, no longer “job opening”. About 490 that had no meaning have one.',
    go: '?skydir=star7',
    land: { see: '#bunki-sky' },
  },
  {
    id: 'small-repairs',
    ja: '小さな直し',
    en: 'Small repairs',
    lineJa: '画面の印に、選んだ言語の名前がつきました。ことばの紙は一度だけ落ちてきます。「元に戻す」は押しやすくなりました。文脈札の画面やデッキの設定で違う記録を読み込んでも、前の記録に戻せます。大きな画面で星の言葉を開いて漢字の枝に入ると、左右に八つずつ言葉が並びます。本文がまだ端末にない記事は、どうすれば読めるかを伝えます。アプリの新しい版ができると、次にひらいたとき自分で切り替わります。',
    lineEn: 'Each stamp on the screen has its name in your language, a word’s slip drops in once instead of several times, and Undo is easier to press. If you load the wrong record on the Context cards page or in a deck’s settings, you can put the earlier one back. On a large screen, a word’s branches in the sky show eight words on each side. An article whose text is not on your device yet says what to do. And when a newer version of the app is ready, it opens by itself the next time you come back.',
    go: '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD',
    land: { see: '#sheet' },
  },
  {
    id: 'mended-cards',
    ja: 'カードの誤りを直しました',
    en: 'Faulty study cards mended',
    lineJa: '「隔てる」の意味、「摩る・取り分け・兆し」の見出し、二枚の英語に出ていた記号、五枚のふりがなを直しました。復習の予定は変わりません。',
    lineEn: 'The meaning of 隔てる, the spelling of 摩る, 取り分け and 兆し, raw code in two English lines, and missing readings on five cards are right now. No review date moves.',
    go: '?deck=n2',
    land: { see: '#kp-start' },
  },
  {
    id: 'article-readings',
    ja: '記事の読みがなを直しました',
    en: 'Readings in the articles put right',
    lineJa: '97本の記事で、まちがっていた読みがなを587か所直しました。「ごん狐」を開いてみてください。兵十は「ひょうじゅう」、小狐は「こぎつね」です。',
    lineEn: 'Wrong readings over the kanji are right now: 587 of them, in 97 articles. Open ごん狐: 兵十 reads ひょうじゅう and 小狐 reads こぎつね.',
    go: '?read=aozora%3A000628',
    land: { see: '.reader' },
  },
]);
