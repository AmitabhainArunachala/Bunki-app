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

function resolvePage(scene, article) {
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
    if (offset === wanted && token.s === scene.word && token.r === 'はし')
      return { id: scene.id, index };
    offset += token.s.length;
  }
  return null;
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
    return { version: 1, page: state.page, fit: state.fit, aside: state.aside };
  }
  return { version: 1, page: 0, fit: 0, aside: 0 };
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
      if (active && revision === ticket && shell.parentNode === root) run();
    });
    return node;
  }
  function announce(pair) {
    status.replaceChildren();
    say(status, pair);
  }
  function change(next) {
    if (!active) return;
    const finish = state.fit !== 7 && next.fit === 7;
    const fresh = Boolean(next.fit & ~state.fit);
    state = next;
    render(fresh);
    onChange?.(snapshot());
    if (active && finish) onFinish?.(links.map((loc) => ({ ...loc })));
  }
  function render(fresh = false) {
    revision++;
    const focusFirst = firstLoad;
    firstLoad = false;
    const { page, fit, aside } = state;
    const scene = scenes[page],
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
    if (page === 1) leaf.append(ja(scene.aside, 'p', 'pq-context'));
    if (solved) {
      announce(['しおりが戻りました。', 'The bookmark is back in its book.']);
      const caption = el('p', 'pq-gloss');
      caption.append(ja(scene.word + '（はし）', 'strong'));
      leaf.append(say(caption, scene.gloss));
      leaf.append(ja(scene.reveal, 'blockquote', 'pq-reveal'));
      const source = button('source', 'pq-source', () => {
        onChange?.(snapshot());
        if (active && shell.parentNode === root) openOccurrence?.({ ...links[page] });
      });
      source.id = 'paper-quest-source';
      say(source, ['本文で読む', 'Read in context']);
      source.append(ja(scene.title, 'cite'));
      leaf.append(source);
      if (focusFirst && options.focusSource === true) target = source;
    } else {
      announce([
        '三枚とも「はし」。場面をたどって、しおりを本に戻そう。',
        'Each bookmark reads はし. Follow the scene to return it to its book.',
      ]);
      if (side) {
        if (page !== 1) leaf.append(ja(scene.aside, 'blockquote', 'pq-reveal'));
        target = say(el('p', 'pq-hint'), scene.clue);
        leaf.append(target);
      }
      leaf.append(say(el('p', 'pq-ask'), scene.ask));
      const actions = el('div', 'pq-actions');
      scene.actions.forEach((pair, index) => {
        const action = button('pick-' + index, 'pq-action', () =>
          change(
            index === scene.fits
              ? { ...state, fit: fit | bit, aside: aside & ~bit }
              : { ...state, aside: aside | bit },
          ),
        );
        actions.append(say(action, pair));
      });
      leaf.append(actions);
    }
    sheet.replaceChildren(nav, leaf);
    if (fit === 7) {
      const end = el('div', 'pq-end');
      end.append(ja(coda, 'blockquote'), ja('『' + scenes[0].title + '』', 'cite'));
      end.append(
        say(
          button('again', 'pq-again', () => {
            change(initial());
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
    const ticket = ++revision;
    sheet.replaceChildren();
    announce(['本を開いています。', 'Opening the books.']);
    try {
      const pages = await Promise.all(
        scenes.map(async (scene) => resolvePage(scene, await getArticle(scene.id))),
      );
      if (!active || ticket !== revision || shell.parentNode !== root) return;
      if (pages.some((page) => !page)) throw new Error();
      links = pages;
    } catch {
      if (!active || ticket !== revision || shell.parentNode !== root) return;
      announce(['このページを開けませんでした。', 'The page couldn’t open.']);
      sheet.append(say(button('retry', 'pq-again', load), ['もう一度開く', 'Try again']));
      status.focus();
      return;
    }
    render();
  }
  load();
  return { snapshot, destroy };
}
