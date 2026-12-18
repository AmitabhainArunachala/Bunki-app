// Bunki originals. A bookmark belongs to one visible sentence and its single はし.
const coda = 'しかし、違う場所で何度も会うと、その言葉は少しずつ道になります。';
const scenes = [
  {
    id: 'bunki-graded-n4-bookshop',
    title: '雨の日の古本屋',
    name: ['古本屋', 'Bookshop'],
    word: '端',
    gloss: ['ページのふち', 'the edge of a page'],
    line: '前の持ち主が、ページの端に短い言葉を書いていました。',
    ask: ['前の人の言葉は、どこに残っている？', 'Where did the previous owner leave a note?'],
    actions: [
      ['余白を読む', 'Read the margin'],
      ['小さな印をたどる', 'Follow the little marks'],
    ],
    fits: 0,
    aside: '分からない言葉には小さな印をつけました。',
    clue: [
      '印をつけたのは、あとから読んだ「私」。前の人が書いた言葉は？',
      'The narrator made those marks later. Where are the earlier reader’s words?',
    ],
    reveal: '「ここへもう一度行きたい」「この景色は朝がいい」。',
    ending: coda,
  },
  {
    id: 'bunki-graded-n3-river',
    title: '川沿いの道',
    name: ['川沿い', 'Riverside'],
    word: '橋',
    gloss: ['川の両岸をつなぐもの', 'a bridge'],
    line: 'ある朝、橋の下に小さな看板を見つけた。',
    ask: ['この場所の昔を、どうやって知ろう？', 'How could we learn what used to be here?'],
    actions: [
      ['渡し船を待つ', 'Wait for the ferry'],
      ['看板を読み返す', 'Read the sign again'],
    ],
    fits: 1,
    aside: '昔ここに渡し船があったと書いてある。',
    clue: [
      '「昔」とある。今も船が来るかどうかは、この文からは分からない。',
      '昔 puts the ferry in the past. The line leaves today’s service open.',
    ],
    reveal: '「渡し場」という言葉は、それまで小説の中でしか見たことがなかった。',
  },
  {
    id: 'bunki-graded-n3-nakaima-diary',
    title: '「中今」を感じる一日',
    name: ['昼ご飯', 'Lunch'],
    word: '箸',
    gloss: ['食べるときに使う二本の道具', 'chopsticks'],
    before: '十二時半。友達と昼ご飯を食べた。',
    line: '友達に「聞いてる？」と言われて、私は謝った。そして、箸を置いて話を聞き直した。',
    ask: ['今、耳を傾けたいのは？', 'What needs your attention right now?'],
    actions: [
      ['宿題の返事を待つ', 'Wait for a reply about homework'],
      ['友達の声を聞く', 'Listen to your friend'],
    ],
    fits: 1,
    aside: '話を聞きながらも、頭の半分では宿題の返事を待っていた。',
    clue: [
      '返事を待っていたのは「私」。目の前で話していたのは誰？',
      'The narrator was waiting for a reply. Who was speaking at the table?',
    ],
    reveal:
      '友達の表情や食堂のにぎやかな声に気づくと、その時まで目の前の人を見ていなかったことが分かった。',
  },
];

// These are optional readings from the same three books. No new requests.
const secondLook = [
  {
    context: '分からない言葉には小さな印をつけました。',
    ask: ['本にあとから加わったのは、どちら？', 'Which was added to the book later?'],
    actions: [['「私」がつけた印', 'The narrator’s marks'], ['前の持ち主の言葉', 'The previous owner’s words']],
    aside: '知らない人の記憶が、本の中に残っていたのです。',
    clue: ['「私」が本を開いたとき、もう書いてあったのは？', 'What was already there when the narrator opened the book?'],
    reveal: '家に帰ってから調べると、同じ言葉が別の記事にも出てきました。',
    deeper: '私は北海道のページを開きました。',
  },
  {
    context: '家から駅まで、二つの道がある。一つは大通りで、五分早く着く。もう一つは川沿いの道で、遠回りになる。',
    ask: ['駅へ急いでいる。どちらを通ろう？', 'You’re in a hurry to get to the station. Which way?'],
    actions: [['川沿いを歩く', 'Follow the river'], ['大通りを歩く', 'Take the main road']],
    aside: '私はたいてい川のほうを選ぶ。',
    clue: ['いつも選ぶ道と、早く着く道は同じかな。', 'Is the usual route the quicker one?'],
    reveal: '川沿いには、季節の変化がはっきり出る。',
    deeper: 'あの看板を読んでから、私は「渡る」という動詞を前より少し重く感じるようになった。',
  },
  {
    context: 'それでも今日は、お茶の温度、友達の声、雨のにおいを覚えている。',
    ask: ['夜の日記に、覚えていると書いたのは？', 'Which voice does the writer remember that night?'],
    actions: [['食堂のざわめき', 'The chatter in the cafeteria'], ['「聞いてる？」と尋ねた人の声', 'The voice asking “Are you listening?”']],
    aside: scenes[2].reveal,
    clue: ['食堂で気づいたことと、夜まで心に残ったことを読み比べよう。', 'Compare the sounds noticed at lunch with the ones remembered that night.'],
    reveal: '二十二時。宿題には、まだ返事がなく、不安も消えなかった。',
    deeper: '昨日出した宿題の返事はまだ来ていない。',
  },
];

// A loose page starts with the new sentence alone. Only a deliberate second look opens a question.
const loosePages = [
  {
    to: 1, word: '道', reading: 'みち', origin: coda,
    line: 'もう一つは川沿いの道で、遠回りになる。',
    ask: ['この道を通ると、どうなる？', 'What happens if you take this route?'],
    choices: [['道のりが長くなる', 'You cover more ground'], ['近道になる', 'You take a shortcut']],
    fits: 0,
    hint: ['「遠回り」は、近道の反対。', '遠回り is the opposite of a shortcut.'],
    note: ['川沿いの道は、歩く道。古本屋の話では、何度も出会う言葉が道になる。', 'One path runs by the river. In the bookshop story, a word becomes a path.'],
  },
  {
    to: 2, word: '駅', reading: 'えき', origin: '家から駅まで、二つの道がある。',
    line: '駅の売店で傘を買い、ぬれた靴を家で乾かした。',
    ask: ['駅の売店では、何をした？', 'What did the writer do at the station kiosk?'],
    choices: [['靴を乾かした', 'Dried the shoes'], ['傘を買った', 'Bought an umbrella']],
    fits: 1,
    hint: ['靴を乾かしたのは、買い物のあと。', 'The shoes were dried after the purchase.'],
    note: ['「駅まで」は行き先。「駅の売店で」は、傘を買った場所。', '駅まで gives the destination. 駅の売店で tells where the umbrella was bought.'],
  },
  {
    to: 0, word: '家', reading: 'いえ', origin: '駅の売店で傘を買い、ぬれた靴を家で乾かした。',
    line: secondLook[0].reveal,
    ask: ['調べたのはいつ？', 'When did the reader look it up?'],
    choices: [['家に帰ったあと', 'After getting home'], ['まだ店にいたとき', 'While still in the shop']],
    fits: 0,
    hint: ['「てから」で、二つの出来事の順番をたどろう。', 'Follow the order of events in てから.'],
    note: ['「家で」は靴を乾かした場所。「家に帰ってから」は、調べたのがいつかを伝えている。', '家で tells where the shoes were dried. 家に帰ってから tells when the reader looked up the word.'],
  },
  // A choice made on a side path opens its own investigation after the ending.
  {
    to: 2, word: '言葉', reading: 'ことば', origin: scenes[0].aside,
    lead: ['小さな印を追う', 'Follow the little marks'],
    clue: ['開いたページへ', 'Which page did the narrator open?'],
    discovery: ['余白には前の持ち主の言葉。小さな印は、今の読み手のもの。', 'The earlier reader left the words in the margin. The little marks belong to the new reader.'],
    line: '動画の読み方と本文の言葉をノートの左右に分けて書くと、境界が見やすくなった。',
    ask: ['ノートの左右で、何を分けた？', 'What did the writer put on opposite sides?'],
    choices: [['昨日のことと明日のこと', 'Yesterday and tomorrow'], ['動画の解釈と原文', 'A video’s interpretation and the original text']],
    fits: 1,
    hint: ['「と」の前と後ろを読み比べよう。', 'Compare the two phrases joined by と.'],
    note: ['旅の本では、分からない言葉に印をつけた。日記では、本文の言葉と人の解釈を分けた。どちらも、あとで見分けるための工夫。', 'One reader marks unfamiliar words. The other gives the original words their own side of the notebook. Both make a distinction visible.'],
  },
  {
    to: 0, word: '中', reading: 'なか', origin: scenes[1].reveal,
    lead: ['渡し船の跡を追う', 'Follow the ferry’s trace'],
    clue: ['看板を読んだその後へ', 'What changed after the sign?'],
    discovery: ['看板が伝えるのは、ここに船があったころのこと。', 'The sign tells us about the time when a ferry crossed here.'],
    line: '知らない人の記憶が、本の中に残っていたのです。',
    ask: ['本に残っていたのは、誰の記憶？', 'Whose memory was left in the book?'],
    choices: [['見知らぬ人の記憶', 'A stranger’s'], ['今読んでいる人の記憶', 'The current reader’s']],
    fits: 0,
    hint: ['「の」を一つずつたどると、持ち主が見えてくる。', 'Follow each の back to the person.'],
    note: ['本の中には、誰かの記憶が残る。小説の中でしか見なかった「渡し場」という言葉が、今度は川辺の風景と結びつく。', 'One reader finds a stranger’s memory inside a book. The other connects 渡し場, a word seen only in novels, to a real riverbank.'],
  },
  {
    to: 0, word: '人', reading: 'ひと', origin: scenes[2].reveal,
    lead: ['聞き逃した声を追う', 'Follow the voice at lunch'],
    clue: ['朝までさかのぼる', 'Go back to that morning'],
    discovery: ['宿題の返事を待つ間にも、目の前で友達が話していた。', 'While the writer was waiting for news about homework, a friend was speaking right there.'],
    line: '入口は狭く、初めて見る人は通り過ぎてしまうかもしれません。',
    ask: ['誰かが通り過ぎた、と言い切れる？', 'Can we be sure someone walked past?'],
    choices: [['実際にあったことだ', 'It happened'], ['そうなる可能性がある', 'It could happen']],
    fits: 1,
    hint: ['文末の「かもしれません」に耳を傾けよう。', 'Read through to the ending, かもしれません.'],
    note: ['目の前の人を見ていなかったことには、あとで気づいた。店の前を人が通り過ぎるのは、まだ可能性の話。', 'At lunch the writer realized what had happened. Outside the shop, かもしれません leaves it a possibility.'],
  },
  // Second readings turn a detail from the changed question into a new passage.
  {
    to: 1, word: '言葉', reading: 'ことば', origin: secondLook[0].context,
    line: '言葉というのは、意味を知っているだけでは自分のものにならないらしい。',
    ask: ['意味を知れば、それで十分？', 'Is knowing the meaning enough here?'],
    choices: [['それだけでは足りない', 'It takes more'], ['意味さえ知ればいい', 'The meaning is enough']],
    fits: 0,
    hint: ['「だけでは」のあと、文はどう終わる？', 'How does the sentence end after だけでは?'],
    note: ['片方は、まだ分からない言葉に印をつける。もう片方は、分かることと自分のものになることを分けている。', 'One reader marks unfamiliar words. The other draws a line between knowing a word’s meaning and making it your own.'],
  },
  {
    to: 0, word: '季節', reading: 'きせつ', origin: secondLook[1].reveal,
    line: '説明を全部読むことはできませんでしたが、地名と季節の言葉は分かりました。',
    ask: ['読み手に分かったのは？', 'What did the reader understand?'],
    choices: [['説明のすべて', 'The whole description'], ['地名と季節の言葉', 'Place names and seasonal words']],
    fits: 1,
    hint: ['「が」の前と後ろで、できたことが変わる。', 'Compare what the reader could do on either side of が.'],
    note: ['川沿いで目に映る季節の変化。旅行記の中では、季節を表す言葉が読めた。', 'Along the river, the changing seasons are visible. In the travel book the reader can make out the words for them.'],
  },
  {
    to: 0, word: '雨', reading: 'あめ', origin: secondLook[2].context,
    line: '私は雨の日に、その店へ入りました。',
    ask: ['「雨の日に」で分かるのは？', 'What does the rain tell us about this visit?'],
    choices: [['店に入った理由', 'Why the reader went in'], ['店に入った日', 'When the reader went in']],
    fits: 1,
    hint: ['「雨の日に」を「雨だから」と読み比べよう。', 'Compare 雨の日に with 雨だから.'],
    note: ['日記の雨には、においの記憶がある。古本屋の「雨の日に」は時を示し、理由までは語らない。', 'In the diary rain is a remembered smell. 雨の日に tells us when the visit happened, leaving the reason open.'],
  },
];

function optionalPages(articles) {
  const originals = articles.map((p) =>
    p.pool === 'original' && p.licence === 'Bunki original' && p.file === p.id + '.json' &&
    ['bunki-v11-reading-catalog', 'bunki-wp9b-reading-catalog', 'bunki-original-reading-catalog'].includes(p.source) &&
    p.truncated === false && p.lane === 'graded' && !p.libraryCandidate && !p.private && !p.personal && !p.imported &&
    !p.personalHost && !p.userGenerated && !p.hidden && p.published !== false &&
    [undefined, 'approved'].includes(p.review) ? p.tokens.map((t) => t.s).join('') : '');
  const once = (i, quote) => originals[i].includes(quote) &&
    originals[i].indexOf(quote) === originals[i].lastIndexOf(quote);
  const replay = secondLook.every((row, i) =>
    [row.context, row.aside, row.reveal, row.deeper].every((line) => once(i, line)));
  const extra = loosePages.map(({to, word, reading, origin, line}, slot) => {
    const i = slot % scenes.length;
    if (to === i || !once(i, origin) || !once(to, line)) return null;
    const anchor = (page, quote) => resolvePage({ ...scenes[page], line: quote, word }, articles[page], reading);
    const from = anchor(i, origin), target = anchor(to, line);
    return from && target ? { from, target } : null;
  });
  return { replay, extra };
}

function resolvePage(scene, article, reading = 'はし') {
  if (article?.id !== scene.id || article.title !== scene.title || !Array.isArray(article.tokens))
    return null;
  const tokens = article.tokens;
  if (tokens.some((t) => typeof t?.s !== 'string' || !t.s)) return null;
  const text = tokens.map((t) => t.s).join('');
  const start = text.indexOf(scene.line);
  if (start < 0 || start !== text.lastIndexOf(scene.line)) return null;
  if (![scene.before, scene.reveal, scene.aside, scene.ending].every((s) => !s || text.includes(s)))
    return null;
  const wanted = start + scene.line.indexOf(scene.word);
  let offset = 0;
  for (const [index, token] of tokens.entries()) {
    if (offset === wanted && token.s === scene.word && token.r === reading &&
        token.c === true && token.b === scene.word && Array.isArray(token.f) &&
        token.f.every(part => typeof part?.t === 'string' && part.t &&
          (part.r === undefined || (typeof part.r === 'string' && part.r))) &&
        token.f.map(part => part.t).join('') === token.s &&
        token.f.map(part => part.r ?? part.t).join('') === token.r)
      return { id: scene.id, index };
    offset += token.s.length;
  }
  return null;
}

// The nine published lines have fixed slots. Only masks travel between visits
// by the same reader in this app session. No quotes or answers in the snapshot.
const count = scenes.length;
const seen = (mask, index) => Boolean(mask & (1 << index));
function history(data) {
  const mask = (value, bits) => Number.isInteger(value) && value >= 0 && value < 2 ** bits ? value : 0;
  return { trails: mask(data?.trails, count), shown: mask(data?.shown, loosePages.length) };
}
function initial(state) {
  const validBits = (n) => Number.isInteger(n) && n >= 0 && n < 8;
  if (
    state?.version === 1 &&
    [0, 1, 2].includes(state.page) &&
    validBits(state.fit) &&
    validBits(state.aside) &&
    !(state.fit & state.aside)
  ) {
    const prior = history(state);
    const second = state.second === true;
    const slot = state.slot ?? state.page; // Earlier snapshots had one loose page per book.
    const trail = Number.isInteger(slot) && slot >= count && slot < 2 * count;
    const allowed = trail ? seen(prior.trails, slot - count) :
      slot === state.page || (second && slot === state.page + 2 * count);
    const loose = allowed && state.fit === 7 && [1, 2, 3, 4].includes(state.loose) ? state.loose : 0;
    return {
      version: 1, page: state.page, fit: state.fit, aside: state.aside,
      second, deeper: validBits(state.deeper) ? state.deeper & state.aside : 0,
      trails: prior.trails | state.aside, shown: prior.shown,
      loose, slot: loose ? slot : -1, again: !!loose && state.again === true,
      origin: loose === 4 && state.origin === true,
    };
  }
  return { version: 1, page: 0, fit: 0, aside: 0, second: false, deeper: 0,
    trails: 0, shown: 0, loose: 0, slot: -1, again: false, origin: false };
}

// One mounted visit. The host decides which visit, if any, may restore this snapshot.
export function mountPaperQuest(root, options) {
  const { language, getArticle, openOccurrence, onClose, onFinish, onChange } = options;
  const doc = root.ownerDocument;
  function el(tag, className = '', text) {
    const item = doc.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  }
  function ja(text, tag = 'span', cls = '') {
    const node = el(tag, cls, text);
    node.lang = 'ja';
    return node;
  }
  function say(parent, [jp, en]) {
    if (language !== 'en') parent.append(ja(jp));
    if (language === 'en' || language === 'bi') {
      const text = el('span', 'pq-en', en);
      text.lang = 'en';
      parent.append(text);
    }
    return parent;
  }

  let state = initial(options.state);
  const slip = options.slip;
  const past = history(slip);
  state.trails |= past.trails;
  state.shown |= past.shown;
  let optional;
  // Observe actual Japanese on the page, including a quote embedded in a longer
  // passage and both sides of a comparison. Merely loading a book counts for nothing.
  function remember() {
    const visible = sheet.textContent;
    loosePages.forEach(({ line }, slot) => {
      if (visible.includes(line)) state.shown |= 1 << slot;
    });
    if (slip) Object.assign(slip, history(state));
  }
  const snapshot = () => ({ ...state });
  let active = true,
    revision = 0,
    links,
    firstLoad = true;
  const shell = el('section', 'paper-quest');
  shell.setAttribute('aria-label', language === 'en' ? 'Three Lost Bookmarks' : '三枚のしおり');
  const head = el('div', 'pq-head');
  const title = say(el('h2'), ['三枚のしおり', 'Three Lost Bookmarks']);
  const close = say(el('button', 'pq-close'), ['閉じる', 'Close']);
  close.type = 'button';
  close.dataset.pq = 'close';
  const sheet = el('div', 'pq-sheet');
  const status = el('p', 'pq-status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  status.tabIndex = -1;
  head.append(title, close);
  shell.append(head, status, sheet);
  root.replaceChildren(shell);
  function destroy() {
    if (!active) return;
    active = false;
    close.removeEventListener('click', leave);
    if (shell.parentNode === root) shell.remove();
  }
  function leave() {
    if (!active || shell.parentNode !== root) return;
    destroy();
    onChange?.(snapshot());
    onClose?.();
  }
  close.addEventListener('click', leave);
  function button(key, cls, run) {
    const ticket = revision;
    const node = el('button', cls);
    node.type = 'button';
    node.dataset.pq = key;
    node.addEventListener('click', () => {
      if (!active || revision !== ticket || shell.parentNode !== root) return;
      if (key === 'retry' || confirm(ticket)) run();
    });
    return node;
  }
  function announce(pair) {
    status.replaceChildren();
    say(status, pair);
  }
  function unavailable() {
    revision++;
    links = null;
    announce(['このページを開けませんでした。', 'The page couldn’t open.']);
    sheet.replaceChildren(say(button('retry', 'pq-again', load), ['もう一度開く', 'Try again']));
    status.focus();
  }
  function confirm(ticket) {
    if (!active || ticket !== revision || shell.parentNode !== root || !links) return false;
    if (options.verify && !options.verify()) { unavailable(); return false; }
    return true;
  }
  function change(next) {
    if (!active) return;
    const finish = state.fit !== 7 && next.fit === 7;
    const fresh = Boolean(next.fit & ~state.fit);
    const refocus = state.loose && !next.loose ? state.slot : -1;
    state = next;
    render(fresh, refocus);
    onChange?.(snapshot());
    if (active && finish) onFinish?.(links.map((loc) => ({ ...loc })));
  }
  let jumps = 0;
  function sourceButton(link, title, origin = false) {
    const node = button(origin ? 'origin' : 'source', 'pq-source', () => {
      const ticket = revision, turn = ++jumps;
      if (state.loose) state.origin = origin;
      const accepts = () => turn === jumps && confirm(ticket);
      onChange?.(snapshot());
      if (accepts()) openOccurrence?.({ ...link }, accepts);
    });
    if (origin === state.origin) node.id = 'paper-quest-source';
    say(node, origin ? ['もう一冊の本文へ', 'Read the other passage'] : ['本文で読む', 'Read in context']);
    node.append(ja(title, 'cite'));
    return node;
  }
  function loosePage(focusFirst) {
    const { slot, loose } = state;
    const next = loosePages[slot];
    const leaf = el('div', 'pq-leaf');
    const line = ja(next.line, 'p', 'pq-line');
    leaf.append(line);
    const go = (step) => change({ ...state, loose: step, slot: step ? slot : -1,
      again: !!step && (state.again || step === 1), origin: false });
    let target = line;
    if (loose === 1) {
      announce(state.again ? ['もう一度、この一文を。', 'Read this line again.'] :
        ['まず、自分で読んでみよう。', 'Read the line on your own first.']);
      leaf.append(say(button('reread', 'pq-again', () => go(2)), ['問いを開く', 'Show the question']));
    } else if (loose < 4) {
      announce(['もう一度、文をたどろう。', 'Read the sentence once more.']);
      const ask = say(el('p', 'pq-ask'), next.ask);
      leaf.append(ask);
      target = ask;
      if (loose === 3) {
        target = say(el('p', 'pq-hint'), next.hint);
        leaf.append(target);
      }
      const actions = el('div', 'pq-actions');
      next.choices.forEach((pair, i) => {
        actions.append(say(button('detail-' + i, 'pq-action', () => go(i === next.fits ? 4 : 3)), pair));
      });
      leaf.append(actions);
      if (loose === 3)
        leaf.append(say(button('retry-detail', 'pq-again', () => go(1)), ['文に戻る', 'Read again']));
    } else {
      announce(['二つの本を読み比べよう。', 'Read the two books side by side.']);
      const { from, target: link } = optional.extra[slot];
      const source = sourceButton(link, scenes[next.to].title);
      const origin = sourceButton(from, scenes[slot % count].title, true);
      leaf.append(source, ja(next.origin, 'blockquote', 'pq-reveal'), origin);
      leaf.append(say(el('p', 'pq-gloss'), next.note));
      if (focusFirst && options.focusSource === true) target = state.origin ? origin : source;
    }
    leaf.append(say(button('return', 'pq-again', () => go(0)), ['三枚のしおりに戻る', 'Back to the bookmarks']));
    sheet.replaceChildren(leaf);
    remember();
    if (target.tagName !== 'BUTTON') target.tabIndex = -1;
    target.focus();
  }
  function conclusion(end, refocus) {
    const { page, second, shown, trails } = state;
    const current = second && optional.extra[page + 2 * count] ? page + 2 * count : page;
    // Prefer this bookmark's lead. If its route was direct, carry an earlier
    // detour to the ending, even when another bookmark was the last to fit.
    const opened = scenes.map((_, i) => count + (page + i) % count)
      .filter(slot => seen(trails, slot - count) && optional.extra[slot]);
    const follow = opened.includes(refocus) ? refocus :
      opened.find(slot => slot === page + count || !seen(shown, slot)) ?? opened[0];
    const offers = [follow, current].filter(slot => optional.extra[slot]);
    if (offers.length > 1 && seen(shown, offers[0]) && !seen(shown, offers[1])) offers.reverse();
    let target = null;
    for (const slot of offers) {
      const lead = loosePages[slot].lead;
      const again = seen(shown, slot);
      const label = lead ? (again ? [lead[0] + '（再読）', lead[1] + ' again'] : lead) :
        again ? ['この一文を読み返す', 'Read this line again'] : ['別の本から一文', 'A line from another book'];
      const next = button(lead ? 'trail' : 'loose', 'pq-again',
        () => change({ ...state, loose: 1, slot, again, origin: false }));
      end.append(say(next, label));
      if (slot === refocus) target = next;
    }
    return target;
  }
  function render(fresh = false, refocus = -1) {
    revision++;
    const focusFirst = firstLoad;
    firstLoad = false;
    const { page, fit, aside } = state;
    if (state.loose) return loosePage(focusFirst);
    const scene = state.second ? { ...scenes[page], ...secondLook[page] } : scenes[page],
      bit = 1 << page;
    const solved = Boolean(fit & bit);
    const side = Boolean(aside & bit);
    const nav = el('div', 'pq-tabs');
    for (const [index, entry] of scenes.entries()) {
      const found = Boolean(fit & (1 << index));
      const slip = fresh && found && index === page;
      const tab = button(
        'tab-' + index,
        'pq-tab' + (found ? ' pq-fitted' : '') + (slip ? ' pq-slip' : ''),
        () => change({ ...state, page: index }),
      );
      tab.setAttribute('aria-pressed', String(page === index));
      tab.append(ja(found ? entry.word : 'はし', 'strong'));
      say(tab, entry.name);
      nav.append(tab);
    }
    const leaf = el('div', 'pq-leaf');
    const line = ja('', 'p', 'pq-line');
    let target = line;
    const [before, after] = scene.line.split(scene.word);
    line.append(
      before,
      ja(solved ? scene.word : 'はし', 'strong', solved ? 'pq-ink' : 'pq-gap'),
      after,
    );
    if (scene.before) leaf.append(ja(scene.before, 'p', 'pq-context'));
    leaf.append(line);
    if (state.second) leaf.append(ja(scene.context, 'blockquote', 'pq-context'));
    else if (page === 1) leaf.append(ja(scene.aside, 'p', 'pq-context'));
    if (solved) {
      const trace = !state.second && seen(state.trails, page) && optional.extra[page + count];
      announce(trace ? loosePages[page + count].discovery :
        ['しおりが戻りました。', 'The bookmark is back in its book.']);
      const caption = el('p', 'pq-gloss');
      caption.append(ja(scene.word + '（はし）', 'strong'));
      leaf.append(say(caption, scene.gloss));
      leaf.append(ja(scene.reveal, 'blockquote', 'pq-reveal'));
      const source = sourceButton(links[page], scene.title);
      leaf.append(source);
      if (focusFirst && options.focusSource === true) target = source;
    } else {
      if (state.second) announce(['同じ三冊。今度は別の手がかりを探そう。', 'Find new clues in the same three books.']);
      else announce([
        '三枚とも「はし」。場面をたどって、しおりを本に戻そう。',
        'Each bookmark reads はし. Follow the scene to return it to its book.',
      ]);
      if (side) {
        if (page !== 1 || state.second) leaf.append(ja(scene.aside, 'blockquote', 'pq-reveal'));
        target = say(el('p', 'pq-hint'), scene.clue);
        leaf.append(target);
        if (optional.replay && (state.deeper & bit)) {
          target = ja(secondLook[page].deeper, 'blockquote', 'pq-reveal');
          leaf.append(target);
        }
      }
      leaf.append(say(el('p', 'pq-ask'), scene.ask));
      const actions = el('div', 'pq-actions');
      // Keep the choice IDs tied to their actions. Replay changes the investigation and reading order.
      for (const index of state.second ? [1, 0] : [0, 1]) {
        const explore = optional.replay && side && index !== scene.fits;
        const pair = explore
          ? (state.deeper & bit) ? ['手がかりに戻る', 'Back to the clue'] : loosePages[page + count].clue
          : scene.actions[index];
        const action = button('pick-' + index, 'pq-action', () => {
          if (explore) change({ ...state, deeper: state.deeper ^ bit });
          else if (index === scene.fits) change({ ...state, fit: fit | bit, aside: aside & ~bit, deeper: state.deeper & ~bit });
          else change({ ...state, aside: aside | bit, trails: state.trails | bit });
        });
        actions.append(say(action, pair));
      }
      leaf.append(actions);
      if (side) leaf.append(say(button('retry-path', 'pq-again',
        () => change({ ...state, aside: aside & ~bit, deeper: state.deeper & ~bit })),
        ['もう一度選ぶ', 'Choose again']));
    }
    sheet.replaceChildren(nav, leaf);
    remember();
    if (fit === 7) {
      const end = el('div', 'pq-end');
      end.append(ja(coda, 'blockquote'), ja('『' + scenes[0].title + '』', 'cite'));
      target = conclusion(end, refocus) || target;
      end.append(
        say(
          button('again', 'pq-again', () => {
            change({ ...initial(), ...history(state), second: optional.replay && !state.second });
            // A replay starts at the title; bring it clear of the sticky chrome.
            if (active && shell.parentNode === root)
              head.scrollIntoView?.({ block: 'center', behavior: 'instant' });
          }),
          ['もう一度', 'Play again'],
        ),
      );
      sheet.append(end);
    }

    line.tabIndex = -1;
    if (target !== line && target.tagName !== 'BUTTON') target.tabIndex = -1;
    target.focus();
  }
  async function load() {
    if (!active || shell.parentNode !== root) return;
    if (options.current && !options.current()) { unavailable(); return; }
    const ticket = ++revision;
    sheet.replaceChildren();
    announce(['本を開いています。', 'Opening the books.']);
    try {
      const articles = await Promise.all(scenes.map((scene) => getArticle(scene.id)));
      const pages = scenes.map((scene, i) => resolvePage(scene, articles[i]));
      if (!active || ticket !== revision || shell.parentNode !== root) return;
      if (pages.some((page) => !page) || (options.verify && !options.verify())) throw new Error();
      links = pages;
      optional = optionalPages(articles);
      if (!optional.replay) state = { ...state, second: false, deeper: 0 };
      if (state.loose && (!optional.extra[state.slot] || (!optional.replay && state.slot >= 2 * count)))
        state = { ...state, loose: 0, slot: -1, again: false, origin: false };
    } catch {
      if (!active || ticket !== revision || shell.parentNode !== root) return;
      unavailable();
      return;
    }
    render();
  }
  load();
  return { snapshot, destroy };
}
