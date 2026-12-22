/**
 * EVERYTHING-ON PROTOTYPE (integrate/everything-on-20261110): the prototype layer inside the app.
 *
 * John, 2026-11-10: the prototype is the app itself, with the new builds marked and a place to say what is off.
 * This module is that layer and nothing else:
 *   - one line on the first open, dismissed once;
 *   - a prototype button on every screen (it follows the app into an open dialog, as the report entry does);
 *   - a sheet with two tabs: "New in this build" (each new thing, one line, Go) and "Tell me what's off"
 *     (a note with the screen, its heading, the build, the viewport, and optionally one pointed-at element);
 *   - the language of the 新 / new mark, which prototype-layer.css draws on the new doors and screens;
 *   - 糸 depth, a trial that is off until its switch in the sheet is on (the section "糸 depth" below).
 * It reads the app's state and never writes the learner record. Its own three keys in localStorage hold "the line was
 * dismissed", an unsent note, and "the 糸 depth trial is on". Notes go to the same-origin /__feedback of the Mac prototype's server; where that
 * endpoint is missing the box says so and keeps the text.
 *
 * corridor.js touches this file once (one import beside the app); the single-file build has no such file.
 */
const ROOT_ID = 'bunki-prototype-root';
const INTRO_KEY = 'bunki-prototype:intro-dismissed:v1';
const DRAFT_KEY = 'bunki-prototype:note-draft:v1';
const POLL_MS = 15000;

let host = null;
let root, rail, intro, opener, sheet, tabs, body, pointer;
let active = 'new';
let context = null; // what stood under the sheet when it opened
let target = null; // the pointed-at element of the note being written
let notes = null; // null = not loaded
let endpoint = 'unknown'; // 'ok' | 'missing' | 'unknown'
let notice = '';
let busy = false;
let pollTimer = null;
let placeTimer = null;
let pointing = false;

const t = (ja, en) => host.tx(ja, en);
const lang = () => (host.state?.lang === 'ja' ? 'ja' : 'en');
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* this visit only */ } };

function h(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function button(cls, text, onClick) {
  const node = h('button', cls, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** the new things, in a learner's words; `go` is this same page's address from its `?` on, or a call. Empty: nothing is listed for this build. */
/* New in this build: first what changed by 2026-12-17, then the night of 2026-11-23, then the trials that were listed before
 * it. Every line is something that can be opened and seen; "Go" opens it. */
const NEW = [
  { id: 'voice-1217', ja: '記事を声で聞く', en: 'An article read aloud',
    lineJa: '題の下の「聞く」を押し、次に再生を押します。声が一文ずつ続けて読み、読んでいる文に色がつきます。はじめてのときはことばのカードが開いています。紙を押すと閉じます。',
    lineEn: 'Press Listen under the title, then Play. The voice reads on, sentence by sentence, and the one being read is lit. The first time, a word’s card is open; tap the paper to close it.',
    go: '?read=bunki-read-n2-japan-us-chip-fab' },
  { id: 'today-1217', ja: '今日', en: 'Today',
    lineJa: '今日の記事とことばの下に、つぎに学ぶものが出ます。待っているカードがないときは、そう書いてあります。',
    lineEn: 'Below today’s article and its word, Today says what to study next. When no card is due, it says so.',
    go: '?room=tray' },
  { id: 'practice-1217', ja: '1回だけ練習', en: 'Practice once',
    lineJa: 'ことばのページで「1回だけ練習」を押します。予定は変わりません。録音がある文は、答えを見たあとに聞けます。',
    lineEn: 'On a word’s page, press Practice once. Your schedule does not change. If there’s a recording, you can listen after you show the answer.',
    go: '?read=bunki-read-n2-japan-us-chip-fab&word=%E9%81%8B%E5%96%B6' },
  { id: 'kyoto-1217', ja: '京都の通り', en: 'A street in Kyoto',
    lineJa: '夜の通りです。看板を押すとことばが開きます。「星の空へ」でいつもの空に戻ります。',
    lineEn: 'A street at night. Press a sign to open its word. Star sky brings back the sky you know.',
    go: '?skydir=kyoto' },
  { id: 'brush-1217', ja: '字を書く筆', en: 'The brush',
    lineJa: '字のページで▶を押すと、筆が書き順どおりに書きます。',
    lineEn: 'On a character’s page, press ▶ and the brush writes it in stroke order.',
    go: '?room=search&kanji=%E5%82%BE' },
  { id: 'me-1217', ja: '二つのアプリの記録', en: 'One record for both apps',
    lineJa: 'Nihongo Study とつなぐと、そこで学んだカードも「私」に数えます。',
    lineEn: 'Once Bunki is connected to Nihongo Study, the cards you study there count on Me too.',
    go: '?room=me' },
  { rule: ['11月23日の夜に変わったもの', 'Changed on the night of 23 November'] },
  { id: 'universe7', ja: '手で動かす宇宙', en: 'The sky under the hand',
    lineJa: '開くと、空のほうから近づいてきます。二本の指で空を運び、つまむと指を開いたぶんだけ近づきます。勢いよく離すと、そのまま少し滑って止まります。字に近づくと読みと意味とことばが並び、さらに開くとその字のページに入ります。Option と二本指で、つかんだ所を軸に空が回ります。空を運んで手を離すと、いま真ん中にある部首の家族が手前に出てきて、両わきの家族も並びます。部首の家族はそれぞれの奥行きにあり、ゆっくり漂います。右の印「壁」「彩」は 5,477 字の壁です。',
    lineEn: 'The sky comes to meet you when you open it. Two fingers carry it, and a pinch comes nearer by exactly what your fingers spread; let go at speed and it glides on a little and settles. Near a kanji its reading, meaning and words gather round it; spread on and you enter its page. Option and two fingers swing the sky about what you hold. Wherever you carry the sky and let go, the family now in the middle steps forward to meet you, with a family on either side. Each family of kanji stands at its own depth and drifts slowly. The seals 壁 and 彩 are the wall of 5,477 kanji, plain and in colour.',
    go: '?skydir=star7' },
  { id: 'me-goal', ja: 'あなたの目標', en: 'Your own goal',
    lineJa: '「自分」で、目指す試験とその回を選ぶと、その日までの日数を数えます。並ぶのは、始めたデッキと分野だけです。',
    lineEn: 'On Me, choose the test and the sitting you are working toward and the page counts the days. Only the decks and fields you have begun are listed.',
    go: '?room=me' },
  { id: 'word-page', ja: 'ことばのページ', en: 'A word',
    lineJa: 'ことばと読みが一つの面にあり、意味、用例、漢字、練習の順に続きます。',
    lineEn: 'The word and its reading on one dark block, then its meaning, examples, kanji and practice.',
    go: '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD' },
  { id: 'kanji-page', ja: '字のページ', en: 'A character',
    lineJa: '字と読みが一つの面にあり、なりたち、この字を含む語、練習の順に続きます。',
    lineEn: 'The character and its readings on one dark block, then how it is built, its words and practice.',
    go: '?room=search&kanji=%E8%81%B7' },
  { id: 'lens', ja: '部品と練習', en: 'Parts and practice',
    lineJa: '字のページで「部品と練習」を押します。織・職・識と「組織」には描かれた場所があります。「しくみ」では字を部品に分けて見ます。',
    lineEn: 'On a character’s page, press Parts and practice. 織, 職, 識 and the word 組織 each have a painted place. How it’s built takes the character apart.',
    go: '?room=search&kanji=%E7%B9%94' },
  { id: 'reader', ja: '読みもの', en: 'An article',
    lineJa: '短い表紙、道具は一列、あとは本文です。',
    lineEn: 'A short cover, one row of tools, then the text.',
    go: '?read=bunki-essay-n1-city' },
  { id: 'learn', ja: '学ぶ', en: 'Learn',
    lineJa: '次にすることが一つ、大きく。デッキ、練習、テスト、資料は紙の上の行です。',
    lineEn: 'One next thing, large. Decks, practice, tests and reference are rows on paper.',
    go: '?room=dojo' },
  { id: 'words', ja: 'ことば', en: 'Words',
    lineJa: '検索が先頭です。文法、四字熟語、形で探す、ことばの網は、同じ本のページになりました。',
    lineEn: 'Search leads. Grammar, four-character idioms, kanji by shape and the word web are pages of the same book.',
    go: '?room=search' },
  // the trials listed here before the night of 2026-11-23, as they were: each is still in the build and opens from here
  { rule: ['それより前からある試作', 'Trials from before that night'] },
  { id: 'quests', ja: 'クエスト', en: 'Quests',
    lineJa: '読んでいる文の「職業」からクエストをつくり、三つのことばの読みを答えて確かめます。',
    lineEn: 'Make a quest from 職業 in a sentence you are reading: answer three readings and check each.',
    go: '?read=bunki-essay-n1-city&word=%E8%81%B7%E6%A5%AD' },
  { id: 'worldcraft', ja: '字を組み立てる', en: 'Build a character',
    lineJa: '職のページで「部品と練習」を押し、次に「練習」を選びます。部品から字を組み立てます。',
    lineEn: 'On the page of 職, press Parts and practice, then Practice, and put the character together from its parts.',
    go: '?room=search&kanji=%E8%81%B7' },
  { id: 'library', ja: '候補の読みもの 107', en: '107 candidate readings',
    lineJa: '本棚の終わりに、候補の読みものが107あります。選ばれるのを待っています。',
    lineEn: '107 more things to read at the end of the bookshelf, each tagged candidate, waiting for your choice.',
    go: '?entry=shelf&pl=candidates' },
  { id: 'sakura', ja: 'さくらの声で聞く記事', en: 'An article in Sakura’s voice',
    lineJa: '一つの記事を、さくらの声で聞けます。スピーカーの印を押し、次に再生を押します。',
    lineEn: 'One article is read aloud in Sakura’s voice: press the speaker mark, then Play.',
    go: '?read=jawiki%3A5294446' },
  { id: 'shared-study', ja: '新しい学習画面', en: 'New study screen',
    lineJa: 'Nihongo Study の学習画面を、Bunki の中で使えます。ここでの記録は、ふだんの記録とは別です。',
    lineEn: 'The study screen of the Nihongo Study app, inside Bunki. What you do there is kept apart from your record.',
    go: '?deck=n2&sharedStudy=preview' },
  { id: 'grammar', ja: '文法デッキ', en: 'Grammar deck',
    lineJa: '文法を、意味と想起で練習するデッキです。新しい学習画面の中にあります。',
    lineEn: 'Grammar points, by meaning and by recall. It lives inside the new study screen.',
    go: '?deck=shared-grammar&sharedStudy=preview' },
  { id: 'rajomon', ja: '羅城門 · 五つの字から', en: 'Rajōmon from five more kanji',
    lineJa: '門の風景に、間・聞・問・開・閉のページからも入れます。',
    lineEn: 'The gate scene now opens from 間, 聞, 問, 開 and 閉 as well as from 門.',
    go: '?room=search&kanji=%E9%96%93' },
  { id: 'places', ja: '五つの場所', en: 'Five places',
    lineJa: 'アプリ全体の別の並べ方です。もとに戻すには、この一覧の「いつもの並びへ」を押します。',
    lineEn: 'Another arrangement of the whole app: Review, Bookshelf, Dictionary, Tests, Progress.',
    go: '?layout=places&entry=shelf', back: '?layout=current&entry=shelf' },
];
const NOT_YET = [
  ['ワンタップの不具合報告：中継先とその鍵が必要です。', 'One-tap problem reports: they need a relay and its key.'],
  ['先生・クイズ・AIの読みもの・会話：この端末に自分の鍵を入れると動きます。', 'Tutor, quiz, AI reading and Speak: each works once your own key is on this device.'],
  ['ニュースの見出し・ファイルの取り込み・端末間の同期：Mac アプリの中だけで動きます。', 'News headlines, file intake and device sync: inside the Mac desktop app only.'],
  ['オフラインとホーム画面への追加：https のアドレスが必要です。', 'Offline use and home-screen install: they need an https address.'],
  ['門のほかの字の風景：字ごとに、その字の練習と絵が必要です。', 'A scene for any kanji other than 門: each needs its own lesson and picture.'],
  ['ほかの字の描かれた場所：字ごとに、絵とその奥行きの図が必要です。', 'A painted place for other characters: each needs its own painting and its depth map.'],
  ['道のり（職から織まで七つの字をたどる）：11月に字のページから外しました。', 'Passage, the seven stops from 職 to 織: taken off the character pages in November.'],
  ['試験の目標：この端末にだけ保存され、まだバックアップには入りません。', 'Your test goal: kept on this device only, and not in the backup file yet.'],
  ['八つの契約モジュール：テストはありますが、アプリにつながっていません。', 'Eight contract modules: tested, and connected to nothing in the app.'],
  ['本棚を57に絞る案：あなたの決定の記録が必要です。', 'Showing 57 of the 156 shelf articles: it needs your recorded decision.'],
  ['Nihongo Study との同期：この版はまだつながっていません。つなぐまで、記録はここだけに残ります。', 'Sync with Nihongo Study: this build is not connected yet. Until it is, its record stays here only.'],
  ['聴解つきの N2 テスト：問題と録音がこの版にありません。', 'N2 tests with listening: the questions and recordings are not in this build.'],
];
const STATUS = {
  received: ['受け取りました', 'Received'],
  working: ['対応中', 'Being worked on'],
  done: ['対応しました', 'Done'],
  wont: ['変更しません', 'Won’t change'],
};

// ----------------------------------------------------------------------------------------------------- the screen under
const seen = (node) => { const r = node.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight; };
function hostDialogs() {
  return [...document.querySelectorAll('dialog[open]')].filter((d) => !root.contains(d) && !d.closest('#bunki-reports-root'));
}
function visibleHeading(dialog) {
  // the screen's own name before any section's
  const pick = (scope) => scope && ['h1, .headword, .view-title, .hero-mean', 'h2, [role="heading"]']
    .map((names) => [...scope.querySelectorAll(names)].find((n) => !root.contains(n) && seen(n))).find(Boolean);
  const found = pick(dialog) || pick(document.querySelector('#sheet')) || pick(document.querySelector('#app')) || pick(document.body);
  if (!found) return '';
  // a kanji page is named by its character and its meaning
  const glyph = found.classList.contains('hero-mean') ? found.closest('.hero')?.querySelector('.hero-glyph')?.textContent.trim() : '';
  return `${glyph ? `${glyph} · ` : ''}${found.textContent.replace(/\s+/g, ' ').trim()}`.slice(0, 120);
}
function snapshot() {
  const state = host.state || {};
  const top = Array.isArray(state.stack) ? state.stack.at(-1) : null;
  const dialog = hostDialogs().at(-1) || null;
  const parts = [`view=${document.body.dataset.view || state.view || ''}`];
  if (state.view === 'reader' && state.passageId) parts.push(`reading=${state.passageId}`);
  if (top?.t) parts.push(`page=${top.t}:${top.id}`);
  if (dialog) parts.push(`dialog=${dialog.id || dialog.className || 'dialog'}`);
  if (document.documentElement.dataset.layout) parts.push(`layout=${document.documentElement.dataset.layout}`);
  parts.push(`address=${location.pathname}${location.search}${location.hash}`);
  return { route: parts.join(' '), heading: visibleHeading(dialog), viewport: { w: innerWidth, h: innerHeight }, lang: lang(),
    focus: document.activeElement && document.activeElement !== document.body && !root.contains(document.activeElement) ? document.activeElement : null };
}
function cssPath(node) {
  const parts = [];
  for (let n = node; n && n.nodeType === 1 && parts.length < 8; n = n.parentElement) {
    if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
    let part = n.tagName.toLowerCase() + [...n.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
    const same = n.parentElement ? [...n.parentElement.children].filter((s) => s.tagName === n.tagName) : [];
    if (same.length > 1) part += `:nth-of-type(${same.indexOf(n) + 1})`;
    parts.unshift(part);
  }
  return parts.join(' > ');
}
function describe(node, offset = { x: 0, y: 0 }, prefix = '') {
  const r = node.getBoundingClientRect();
  const text = (node.getAttribute('aria-label') || node.innerText || node.textContent || node.getAttribute('alt') || node.value || '')
    .replace(/\s+/g, ' ').trim().slice(0, 160);
  return { text, path: prefix + cssPath(node),
    rect: { x: Math.round(r.left + offset.x), y: Math.round(r.top + offset.y), w: Math.round(r.width), h: Math.round(r.height) } };
}
/** the element at a point, under this layer; one step into a same-origin frame (the study frame) */
function elementAt(x, y) {
  let node = document.elementsFromPoint(x, y).find((n) => !root.contains(n));
  if (!node) return null;
  // an icon or a bare shape says nothing: the nearest thing with words (its button, its label) is what was meant
  for (let up = node, hops = 0; up && hops < 4; up = up.parentElement, hops += 1) {
    if ((up.getAttribute('aria-label') || up.innerText || '').trim()) { node = up; break; }
  }
  if (node.tagName === 'IFRAME') {
    try {
      const box = node.getBoundingClientRect();
      const inner = node.contentDocument?.elementFromPoint(x - box.left, y - box.top);
      if (inner) return describe(inner, { x: box.left, y: box.top }, `${cssPath(node)} >>> `);
    } catch { /* another origin: the frame itself is the answer */ }
  }
  return describe(node);
}

// ------------------------------------------------------------------------------------------------------------ the rail
const practiceOnceOpen = () => Boolean(document.querySelector('[data-practice-once-modal="true"]'));
/** Native modals make everything outside them inert, so the button moves into the open one, as the report entry does. */
function keepReachable() {
  if (!root || sheet.open || pointing) return;
  if (placeTimer) { clearTimeout(placeTimer); placeTimer = null; }
  if (practiceOnceOpen()) {
    clearFramePins();
    if (rail.hasAttribute('popover') && rail.matches(':popover-open')) {
      try { rail.hidePopover(); } catch { /* already closed */ }
    }
    rail.hidden = true;
    return;
  }
  rail.hidden = false;
  const dialogs = hostDialogs();
  const focused = document.activeElement?.closest?.('dialog[open]');
  const destination = (dialogs.includes(focused) ? focused : dialogs.at(-1)) || document.querySelector('#stroke-page:not([inert])') || document.body;
  if (root.parentElement !== destination) destination.append(root);
  if (rail.hasAttribute('popover') && !rail.matches(':popover-open')) {
    try { rail.showPopover(); } catch { rail.removeAttribute('popover'); }
  }
  document.documentElement.dataset.plLang = lang();
  // Hiding the line shrinks the rail without a mutation the page observer watches.
  if (placeFramePins()) return;
  const raisedForIntro = place();
  if (raisedForIntro) introEvents.signal.addEventListener('abort', schedule, { once: true });
}
// The shell owns the physical slots. Each client keeps its original button,
// modal, localization, activation, notes and focus-return behavior.
const CELL = 44;

/** Geometry only. A bar gap must be at least a whole target. A path's end
 * border is not scrollable. If neither has room, expand the frame itself.
 * Coordinates include the viewport's actual scrollbar and the safe insets. */
function toolLayout({ left, right, top, occupied, tools, path, compact = false }) {
  if (!(right - left >= CELL * tools.length) || top < 0) return null;
  const slots = [], pending = [...tools], targets = {};
  let edge = left;
  if (!compact) {
    const row = occupied.filter(r => r.right > left && r.left < right && r.bottom > top && r.top < top + CELL)
      .sort((a, b) => a.left - b.left);
    for (const rect of [...row, { left: right, right }]) {
      const width = Math.min(right, rect.left) - edge;
      const count = Math.min(tools.length, Math.floor(width / CELL));
      for (let i = 0; i < count; i++) slots.push(edge + (width - count * CELL) / 2 + i * CELL);
      edge = Math.max(edge, rect.right);
    }
    // Keep the prototype stamp on the left of the gate and Colour on the right where possible.
    while (slots.length && pending.length) {
      const key = pending.shift();
      targets[key] = { row: 'bar', x: key === 'trial' ? slots.shift() : slots.pop(), y: top };
    }
  }
  let reserve = 0, bead = 100, extra = false;
  if (pending.length) {
    const end = Math.min(right, path?.right ?? right) - 12;
    const start = end - pending.length * CELL;
    const available = path && Math.floor(start - path.left - path.gutter - 2 * CELL - 3 * path.gap);
    // Keep two 44px sticky controls and a whole, possibly ellipsized, current step.
    const onPath = !compact && available >= CELL && path.top >= top + CELL && start >= left;
    extra = !onPath;
    if (onPath) {
      reserve = Math.ceil(path.right - start);
      bead = Math.min(100, available);
    }
    const x = onPath ? start : right - 4 - pending.length * CELL;
    if (x < left + (compact ? 80 : 0)) return null;
    const y = onPath ? path.top : top + CELL;
    pending.forEach((key, i) => { targets[key] = { row: onPath ? 'path' : 'extra', x: x + i * CELL, y }; });
  }
  return { targets, reserve, bead, extra };
}

let framePins = null;
function clearFramePins() {
  if (!framePins) return;
  framePins.observer?.disconnect();
  for (const el of framePins.cells) {
    delete el.dataset.plCell;
    el.style.removeProperty('--pl-x');
    el.style.removeProperty('--pl-y');
  }
  framePins = null;
}

/** Only the foreground room/page supplies space. Native dialogs and exclusive
 * surfaces keep their own host, as do both study players and the sky. */
function placeFramePins() {
  const page = document.querySelector('#sheet');
  const html = document.documentElement, body = document.body;
  if (root.parentElement !== body || body.classList.contains('zen') ||
      document.querySelector('dialog[open], #gate-menu, #stroke-page:not([inert]), .world-picker, .nav-scrim') ||
      html.hasAttribute('data-lens-open') || html.dataset.posterOpen === '1' ||
      (!page && (body.dataset.view === 'drift' || html.dataset.room === 'deckplay')) ||
      (!intro.hidden && intro.offsetHeight)) return clearFramePins();
  const host = page || document.getElementById('app');
  const bar = host?.querySelector(page ? ':scope > .sheet-bar[data-bar="sheet"]' : ':scope > .chrome[data-bar="room"]');
  if (!bar || bar.closest('[inert], [hidden]') || !bar.querySelector(':scope > .bar-gate')) return clearFramePins();
  if (!bar.hasAttribute('data-pl-bar')) bar.setAttribute('data-pl-bar', '');
  const frame = bar.getBoundingClientRect(), css = getComputedStyle(bar);
  if (!fixedChrome(bar, frame) || frame.height < CELL || css.visibility !== 'visible') return clearFramePins();

  const viewport = html.clientWidth || innerWidth;
  const safe = getComputedStyle(rail);
  const left = Math.max(frame.left, parseFloat(safe.getPropertyValue('--pl-safe-start')) || 0);
  const right = Math.min(frame.right, viewport - (parseFloat(safe.getPropertyValue('--pl-safe-end')) || 0));
  const top = frame.top + (parseFloat(css.paddingTop) || 0);
  const cells = { trial: rail };
  const look = document.querySelector('body > #bunki-look-seal');
  if (look) cells.look = look;
  const report = document.querySelector('body > #bunki-reports-root > .br-rail');
  // The live tab bar already reserves the report button's target.
  const tabs = !page && document.querySelector('#primary-tabs');
  if (report && !report.hidden && report.getBoundingClientRect().width &&
      !(tabs && !tabs.inert && tabs.getBoundingClientRect().height >= CELL)) cells.report = report;

  const thread = host.querySelector(':scope > .scale-thread');
  let path = null;
  if (thread && !thread.inert && html.dataset.plIto !== 'on') {
    const box = thread.getBoundingClientRect(), style = getComputedStyle(thread);
    if (box.height >= CELL && style.flexDirection === 'row' && style.visibility === 'visible' &&
        fixedChrome(thread, box)) {
      // paddingInlineEnd may include scroll-snap slack added by threadRest.
      const gutter = (parseFloat(style.paddingInlineStart) || 0) * 2;
      path = { left: box.left, right: box.right, top: box.top - (bar.hasAttribute('data-pl-extra') ? CELL : 0),
        gutter, gap: parseFloat(style.columnGap) || 0 };
    }
  }
  // Keep hidden Save's real footprint. It returns to the same place after lookup.
  const controls = [...bar.querySelectorAll('button, a[href], [role="button"], input, select, textarea, summary, .crumb, .sheet-depth, .chrome-level')];
  const occupied = controls.map(el => el.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
  const compact = viewport < 320;
  if (bar.scrollWidth > bar.clientWidth + 1) occupied.push(frame);
  const plan = toolLayout({ left, right, top, occupied, tools: Object.keys(cells), path, compact });
  if (!plan) return clearFramePins();
  const nodes = Object.values(cells);
  const ear = bar.querySelector('.ear-spot')?.getBoundingClientRect();
  const narrow = viewport <= 640;
  const arcs = ear?.width && [...occupied, ...Object.values(plan.targets).filter(t => t.row === 'bar')
      .map(t => ({ left: t.x, right: t.x + CELL }))].some(r =>
    narrow ? r.right <= ear.left && r.right > ear.left - 21 : r.left >= ear.right && r.left < ear.right + 21);
  bar.toggleAttribute('data-pl-small-arcs', !!arcs || compact);
  if (!framePins || framePins.bar !== bar || framePins.thread !== thread ||
      framePins.controls.length !== controls.length || controls.some((node, i) => node !== framePins.controls[i]) ||
      framePins.cells.length !== nodes.length || nodes.some((node, i) => node !== framePins.cells[i])) {
    clearFramePins();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    framePins = { bar, thread, controls, cells: nodes, observer };
    for (const el of [bar, ...controls]) observer?.observe(el);
  }
  const set = (node, key, px) => {
    const value = px + 'px';
    if (node.style.getPropertyValue(key) !== value) node.style.setProperty(key, value);
  };
  bar.toggleAttribute('data-pl-extra', plan.extra);
  if (thread) {
    thread.toggleAttribute('data-pl-edge', !!path);
    set(thread, '--pl-edge', plan.reserve);
    set(thread, '--pl-bead', plan.bead);
  }
  for (const [key, cell] of Object.entries(cells)) {
    const pin = plan.targets[key];
    if (cell.dataset.plCell !== pin.row) cell.dataset.plCell = pin.row;
    set(cell, '--pl-x', pin.x);
    set(cell, '--pl-y', pin.y);
  }
  delete rail.dataset.plAt;
  return true;
}

let pinsQueued = false;
function scheduleFramePins() {
  if (pinsQueued) return;
  pinsQueued = true;
  requestAnimationFrame(() => { pinsQueued = false; keepReachable(); });
}

/** part of the app's fixed chrome (a floating control, a bar), as against the page that scrolls under this button */
function fixedChrome(node, frame) {
  const style = getComputedStyle(node);
  return style.position === 'fixed' || (style.position === 'sticky' && frame.top === parseFloat(style.top));
}
/** Probe the corners, edges and middle. Only the frontmost app element can take the tap. */
function appUnder(box, controlSelector) {
  const right = box.left + box.width, bottom = box.top + box.height;
  const overlaps = (r) => r.width && r.height && r.right > box.left && r.left < right && r.bottom > box.top && r.top < bottom;
  // The frontmost app node, looking through accessible shadow roots to the real control or text under the tap.
  const probe = (x, y) => {
    let node = (document.elementsFromPoint(x, y) || []).find((n) => n && !root.contains(n));
    for (let depth = 0; node && depth < 8; depth += 1) {
      const shadow = node.shadowRoot;
      if (!shadow || typeof shadow.elementFromPoint !== 'function') break;
      let inner = null;
      try { inner = shadow.elementFromPoint(x, y); } catch { break; }
      if (!inner || inner === node) break;
      if (root.contains(inner)) return null; // the seal itself, not the page under it
      node = inner;
    }
    return node;
  };
  for (const y of [box.top, box.top + box.height / 2, bottom - 0.01]) {
    for (const x of [box.left, box.left + box.width / 2, right - 0.01]) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const top = probe(x, y);
      if (!top || top === document.body || top === document.documentElement) continue;
      const control = top.closest?.(controlSelector);
      if (control && control !== document.body) {
        const rect = control.getBoundingClientRect();
        if (overlaps(rect)) return rect;
        continue;
      }
      for (const t of top.childNodes || []) {
        if (t.nodeType !== Node.TEXT_NODE || !t.data.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(t);
        const r = range.getBoundingClientRect();
        if (overlaps(r)) return r;
      }
    }
  }
  return null;
}
/** On Today, keep 試 off the sentence by using a free stretch of the pinned bar's control row. */
function placeInTodayBar(controlSelector, size) {
  if (document.documentElement.dataset.room !== 'tray' || root.parentElement !== document.body ||
      document.querySelector('dialog[open], #gate-menu, #sheet')) return false;
  const bar = document.querySelector('#app > .chrome');
  if (!bar || bar.inert) return false;
  const frame = bar.getBoundingClientRect();
  if (!fixedChrome(bar, frame)) return false;

  const rects = [...bar.querySelectorAll(controlSelector)]
    .filter((node) => getComputedStyle(node).visibility !== 'hidden')
    .map((node) => node.getBoundingClientRect())
    .filter((r) => r.width && r.height && r.bottom > frame.top && r.top < frame.bottom)
    .sort((a, b) => a.left - b.left);
  if (!rects.length) return false;
  // The safe area can be inside the bar, above its buttons.
  const top = Math.max(0, frame.top, Math.min(...rects.map((r) => r.top)));
  if (top + size > Math.min(frame.bottom, innerHeight)) return false;

  let left = Math.max(0, frame.left);
  const end = Math.min(innerWidth, frame.right), gaps = [];
  for (const rect of [...rects, { left: end, right: end }]) {
    const width = Math.min(rect.left, end) - left;
    if (width >= size) gaps.push({ left: left + (width - size) / 2, width });
    left = Math.max(left, rect.right);
  }
  for (const gap of gaps.sort((a, b) => b.width - a.width || b.left - a.left)) {
    if (appUnder({ left: gap.left, top, width: size, height: size }, controlSelector)) continue;
    rail.dataset.plAt = 'top';
    rail.style.setProperty('--pl-top', `${top}px`);
    rail.style.setProperty('--pl-right', `${innerWidth - gap.left - size}px`);
    return true;
  }
  return false;
}
/** Stand beside the upper report entry or above the lower one, clear of the app's controls and text. */
function place() {
  const controlSelector = 'button, a[href], [role="button"], [role="link"], input, select, textarea, summary';
  const size = Math.max(44, opener.getBoundingClientRect().width);
  const bug = document.querySelector('#bunki-reports-root .br-rail')?.getBoundingClientRect();
  // On the drift sky, a free top-left corner keeps the seal off the tools and the captions. The native landing has
  // no #bunki-sky; its visible #ginga-symbol marks it.
  const driftSky = document.querySelector('#bunki-sky');
  const skyOn = driftSky && !driftSky.hidden;
  const nativeMark = skyOn ? null : document.querySelector('#ginga-symbol');
  if (document.body?.dataset?.view === 'drift' && (skyOn || (nativeMark && !nativeMark.hidden)) &&
      root.parentElement === document.body &&
      !document.querySelector('dialog[open], #gate-menu, #sheet') &&
      !(bug && bug.height && bug.top < innerHeight / 2)) {
    const left = 8, top = 12;
    if (!appUnder({ left, top, width: size, height: size }, controlSelector)) {
      rail.dataset.plAt = 'sky';
      rail.style.setProperty('--pl-top', `${top}px`);
      rail.style.setProperty('--pl-right', `${innerWidth - left - size}px`);
      return;
    }
  }
  // Step left past the study count. If the chooser still fills the row after three moves, use the foot.
  if (bug && bug.height && bug.top < innerHeight / 2) {
    const top = Math.max(0, Math.min(bug.top, innerHeight - size));
    let right = Math.max(4, innerWidth - bug.left + 4);
    for (let step = 0; step <= 3 && right + size <= innerWidth; step += 1) {
      const hit = appUnder({ left: innerWidth - right - size, top, width: size, height: size }, controlSelector);
      if (hit) {
        right = Math.ceil(innerWidth - hit.left + 4);
        continue;
      }
      rail.dataset.plAt = 'top';
      rail.style.setProperty('--pl-top', `${top}px`);
      rail.style.setProperty('--pl-right', `${right}px`);
      return;
    }
  } else if (placeInTodayBar(controlSelector, size)) return;
  delete rail.dataset.plAt;
  const low = bug && bug.height && bug.top >= innerHeight / 2;
  const base = low ? Math.max(8, innerHeight - bug.top + 6) : 64;
  let right = Math.min(innerWidth - size, low ? Math.max(4, innerWidth - bug.right) : 14);
  rail.style.setProperty('--pl-right', `${right}px`);

  // The sky switch marks the whole street row, including the lanes beside it.
  const noticeHeight = typeof intro !== 'undefined' && !intro.hidden ? intro.offsetHeight : 0;
  const sky = document.querySelector('#bunki-sky-switch');
  const style = sky && noticeHeight && !sky.hidden && getComputedStyle(sky);
  const sw = style && style.display !== 'none' && style.visibility === 'visible' && style.opacity !== '0'
    ? sky.getBoundingClientRect() : null;
  const rowInset = sw?.width && sw.height && sw.right > 0 && sw.left < innerWidth &&
    sw.top >= innerHeight / 2 && sw.top < innerHeight
    ? Math.ceil(innerHeight - sw.top + 8) : 0;
  const height = Math.max(size, noticeHeight), width = noticeHeight && rail.offsetWidth || size;
  const start = Math.min(innerHeight - height, Math.max(base, rowInset));
  let bottom = start;
  // A scrolling list can put another row immediately above the one we just cleared.
  for (let step = 0; step < 16; step += 1) {
    const hit = appUnder({ left: innerWidth - right - width, top: innerHeight - bottom - height, width, height }, controlSelector);
    if (!hit) break;
    const above = Math.ceil(innerHeight - hit.top + 8);
    if (above + height <= innerHeight) {
      bottom = above;
      continue;
    }
    // If a tall control reaches the top, try the foot beside it.
    if (noticeHeight || hit.left < width + 8) break;
    right = Math.ceil(innerWidth - hit.left + 8);
    rail.style.setProperty('--pl-right', `${right}px`);
    bottom = start;
  }
  rail.style.setProperty('--pl-bottom', `${bottom}px`);
  return !!noticeHeight && bottom > base;
}
function schedule() {
  if (placeTimer) return;
  placeTimer = setTimeout(() => { placeTimer = null; keepReachable(); }, 120);
}

// ------------------------------------------------------------------------------------------------------------ the line
/** Leaving the landing hides the hint for this visit. Only OK and the sheet remember the choice. */
const introEvents = new AbortController();
function hideIntro() {
  intro.hidden = true;
  introEvents.abort();
}
function watchIntro() {
  intro.hidden = read(INTRO_KEY) === '1' || !!(location.search || location.hash);
  if (intro.hidden) return;
  const options = { capture: true, passive: true, signal: introEvents.signal };
  const interact = (event) => {
    if (root.contains(event.target) || ['Tab', 'Shift', 'Alt', 'Control', 'Meta'].includes(event.key)) return;
    hideIntro();
  };
  for (const type of ['pointerdown', 'click', 'keydown', 'wheel']) document.addEventListener(type, interact, options);
  for (const type of ['popstate', 'hashchange']) window.addEventListener(type, hideIntro, options);
}
function dismissIntro() {
  if (intro.contains(document.activeElement)) opener.focus({ preventScroll: true });
  hideIntro();
  if (read(INTRO_KEY) !== '1') write(INTRO_KEY, '1');
}

// ----------------------------------------------------------------------------------------------------------- the sheet
function openSheet(tab = active) {
  dismissIntro();
  if (sheet.open) return;
  context = snapshot();
  active = tab;
  notice = '';
  if (rail.hasAttribute('popover') && rail.matches(':popover-open')) rail.hidePopover();
  render();
  sheet.showModal();
  tabs.querySelector('[aria-current="page"]')?.focus();
  if (active === 'notes') loadNotes();
}
function closeSheet() { if (sheet.open) sheet.close(); }
function onSheetClosed() {
  if (sheet.open || pointing) return; // closed to point at something: the sheet comes back by itself
  keepReachable(); // the button shows again before it takes the focus back
  opener.focus({ preventScroll: true });
}
function setTab(name) {
  active = name;
  render();
  if (name === 'notes') loadNotes();
  tabs.querySelector('[aria-current="page"]')?.focus();
}
function render() {
  sheet.querySelector('#pl-title').textContent = t('試作版', 'Prototype');
  sheet.querySelector('.pl-close').textContent = t('閉じる', 'Close');
  tabs.replaceChildren();
  for (const [name, ja, en] of [['new', 'この版の新しいもの', 'New in this build'], ['notes', '気になるところを書く', 'Tell me what’s off']]) {
    const tab = button('', t(ja, en), () => setTab(name));
    tab.dataset.plTab = name;
    if (name === active) tab.setAttribute('aria-current', 'page');
    tabs.append(tab);
  }
  body.replaceChildren();
  if (active === 'new') renderNew(); else renderNotes();
}
/** Rows a page script hands the sheet (lean pass, 2026-11-22): the design layer's 深 depth switch, once a button floating
 * over the page, stands here. A script pushes { id, name: [ja, en], on(), set(on) } onto window.__bunkiPrototypeRows; the
 * root's data-pl-rows says this layer draws them. With no such script, as on the phone copy, nothing is drawn. */
function pageRows() {
  const rows = Array.isArray(window.__bunkiPrototypeRows) ? window.__bunkiPrototypeRows : [];
  return rows.filter((row) => row && row.id && Array.isArray(row.name) && typeof row.on === 'function' && typeof row.set === 'function')
    .map((row) => {
      const line = h('div', 'pl-page-row');
      line.id = `pl-row-${row.id}`;
      const name = h('p', 'pl-item-name', t(...row.name));
      name.id = `pl-row-${row.id}-name`;
      const pair = h('div', 'pl-seg');
      pair.setAttribute('role', 'group');
      pair.setAttribute('aria-labelledby', name.id);
      const paint = () => {
        for (const choice of pair.children) choice.setAttribute('aria-pressed', String((choice.dataset.plValue === 'on') === !!row.on()));
      };
      for (const [value, ja, en] of [['on', 'オン', 'On'], ['off', 'オフ', 'Off']]) {
        const choice = button('', t(ja, en), () => { row.set(value === 'on'); paint(); });
        choice.dataset.plValue = value;
        pair.append(choice);
      }
      paint();
      line.append(name, pair);
      return line;
    });
}
function mark() { const seal = h('span', 'pl-new', t('新', 'new')); seal.setAttribute('aria-hidden', 'true'); return seal; }
function renderNew() {
  body.append(renderTrial(), ...pageRows(), h('p', 'pl-note', t('この版でつくられた、またはつながったものです。アプリの中で入口になるものには「新」の印がついています。',
    'Built or connected in this build. Where one has a door in the app, the door carries the mark.')));
  const list = h('ul', 'pl-list');
  for (const item of NEW) {
    // a line that only names the group of rows after it
    if (item.rule) { list.append(h('li', 'pl-rule pl-list-rule', t(...item.rule))); continue; }
    const row = h('li', 'pl-item');
    row.dataset.plItem = item.id;
    const text = h('div', 'pl-item-text');
    const name = h('p', 'pl-item-name', t(item.ja, item.en));
    name.append(mark());
    text.append(name, h('p', 'pl-item-line', t(item.lineJa, item.lineEn)));
    const actions = h('div', 'pl-item-go');
    const go = button('pl-go', t('行く', 'Go'), () => travel(item.go));
    go.dataset.plGo = item.id;
    go.setAttribute('aria-label', `${t('行く', 'Go')}: ${t(item.ja, item.en)}`);
    actions.append(go);
    if (item.back && document.documentElement.dataset.layout === 'places') {
      const back = button('pl-go pl-go-quiet', t('いつもの並びへ', 'Usual layout'), () => travel(item.back));
      back.dataset.plGo = `${item.id}-back`;
      actions.append(back);
    }
    row.append(text, actions);
    list.append(row);
  }
  body.append(list, h('h3', 'pl-rule', t('まだつながっていないもの', 'Not connected yet')));
  const rest = h('ul', 'pl-rest');
  for (const [ja, en] of NOT_YET) rest.append(h('li', '', t(ja, en)));
  body.append(rest);
}
function travel(go) {
  closeSheet();
  if (typeof go === 'function') { Promise.resolve().then(go).catch(() => {}); return; }
  // the page as it was opened, with another question: './' is a folder, and a plain file host (the candidate previews)
  // answers a folder with 404
  location.assign(new URL(go, location.href).href);
}

// ----------------------------------------------------------------------------------------------------------- the notes
const feedbackUrl = (path = '__feedback') => new URL(path, document.baseURI).href;
/** the list; a page under the app's service worker gets its own GETs answered by the worker, except under api/ */
async function readNotes() {
  for (const path of ['__feedback', 'api/__feedback']) {
    try {
      const response = await fetch(feedbackUrl(path), { cache: 'no-store', headers: { accept: 'application/json' } });
      const data = response.ok ? await response.json() : null;
      if (Array.isArray(data?.items)) return data.items;
    } catch { /* the next address */ }
  }
  throw new Error('no-endpoint');
}
async function loadNotes() {
  try {
    notes = await readNotes();
    endpoint = 'ok';
  } catch {
    if (endpoint !== 'ok') endpoint = 'missing'; // one failed refresh of a working endpoint keeps the list it had
  }
  if (sheet.open && active === 'notes') renderNoteList();
}
/** one clock for the whole visit: it asks only while the sheet is open on the notes, so no close or reopen can stop it */
function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(() => { if (sheet.open && active === 'notes') loadNotes(); }, POLL_MS);
}
async function send() {
  const box = body.querySelector('#pl-text');
  const text = box.value.trim();
  if (!text || busy) return;
  busy = true; notice = ''; renderNoteForm();
  let build = 'unknown';
  try { const served = await host.served(); if (served?.git_sha) build = served.git_sha; } catch { /* unknown */ }
  try {
    const response = await fetch(feedbackUrl(), { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ text, route: context.route, heading: context.heading, build, viewport: context.viewport, target, lang: context.lang }) });
    const data = response.ok ? await response.json() : null;
    if (data?.ok !== true) throw new Error(response.status === 404 || response.status === 405 ? 'no-endpoint' : 'refused');
    endpoint = 'ok'; target = null; write(DRAFT_KEY, null);
    notice = t('送りました。返事はこの下に出ます。', 'Sent. The reply will show below.');
    busy = false; renderNoteForm('');
    await loadNotes();
    return;
  } catch (error) {
    if (error.message === 'no-endpoint' || endpoint === 'missing') endpoint = 'missing';
    else notice = t('送れませんでした。書いた文は残っています。もう一度送ってください。', 'It could not be sent. Your text is kept; send it again.');
  }
  busy = false; renderNoteForm();
}
function renderNotes() {
  body.append(h('div', 'pl-form'), h('h3', 'pl-rule', t('これまでのメモ', 'Your notes')), h('div', 'pl-notes'));
  renderNoteForm();
  renderNoteList();
}
function renderNoteForm(value) {
  const form = body.querySelector('.pl-form');
  if (!form) return;
  const kept = value ?? form.querySelector('#pl-text')?.value ?? read(DRAFT_KEY) ?? '';
  form.replaceChildren();
  const label = h('label', 'pl-field');
  label.append(h('span', '', t('何が気になりますか。', 'What is off?')));
  const box = h('textarea');
  box.id = 'pl-text'; box.rows = 4; box.value = kept;
  box.placeholder = t('例：この扉の文が長すぎる。', 'For example: the wording on this door is too long.');
  box.addEventListener('input', () => write(DRAFT_KEY, box.value || null));
  label.append(box);
  form.append(label);
  const about = h('p', 'pl-note pl-context');
  about.textContent = `${t('いっしょに送るもの', 'Sent with it')}: ${context.heading ? `“${context.heading}” · ` : ''}${context.route.split(' address=')[0]} · ${context.viewport.w}×${context.viewport.h}`;
  form.append(about);
  if (target) {
    const pointed = h('p', 'pl-target');
    pointed.append(h('span', '', `${t('指したもの', 'Pointing at')}: “${target.text.slice(0, 80) || target.path}”`));
    const drop = button('pl-link', t('外す', 'Remove'), () => { target = null; renderNoteForm(); });
    drop.dataset.plAction = 'unpoint';
    pointed.append(drop);
    form.append(pointed);
  }
  if (endpoint === 'missing') {
    const only = h('p', 'pl-notice', t('メモは Mac の試作版でだけ送れます。書いた文はここに残ります。', 'Notes work on the Mac prototype only. Your text is kept here.'));
    only.setAttribute('role', 'status'); only.dataset.plNotice = 'missing';
    form.append(only);
  } else if (notice) {
    const line = h('p', 'pl-notice', notice);
    line.setAttribute('role', 'status');
    form.append(line);
  }
  const actions = h('div', 'pl-actions');
  const point = button('pl-quiet', target ? t('指し直す', 'Point again') : t('指して示す', 'Point at it'), startPointing);
  point.dataset.plAction = 'point';
  const submit = button('pl-primary', busy ? t('送っています…', 'Sending…') : t('送る', 'Send'), send);
  submit.dataset.plAction = 'send';
  submit.disabled = busy || endpoint === 'missing';
  actions.append(point, submit);
  form.append(actions);
}
function clock(ts) {
  const date = new Date(ts);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(lang() === 'ja' ? 'ja-JP' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function renderNoteList() {
  const list = body.querySelector('.pl-notes');
  if (!list) return;
  if (endpoint === 'missing' && body.querySelector('[data-pl-action="send"]') && !body.querySelector('[data-pl-notice="missing"]')) renderNoteForm();
  list.replaceChildren();
  if (endpoint === 'missing') return;
  if (!notes) { list.append(h('p', 'pl-note', t('読み込み中…', 'Loading…'))); return; }
  if (!notes.length) { list.append(h('p', 'pl-note', t('まだメモはありません。', 'No notes yet.'))); return; }
  const rows = h('ul', 'pl-note-list');
  for (const note of notes) {
    const row = h('li', 'pl-note-row');
    row.dataset.plNote = String(note.id);
    const head = h('p', 'pl-note-head');
    const status = h('span', 'pl-status', t(...(STATUS[note.status] || [note.status, note.status])));
    status.dataset.plStatus = note.status;
    head.append(status, h('span', 'pl-date', clock(note.ts)));
    row.append(head, h('p', 'pl-note-text', note.text));
    const where = [note.heading && `“${note.heading}”`, note.target?.text && `${t('指したもの', 'pointing at')} “${String(note.target.text).slice(0, 60)}”`].filter(Boolean).join(' · ');
    if (where) row.append(h('p', 'pl-note pl-note-where', where));
    if (note.reply) {
      const reply = h('p', 'pl-reply');
      reply.append(h('strong', '', t('返事', 'Reply')), document.createTextNode(` ${note.reply}`));
      if (note.replyTs) reply.append(h('span', 'pl-date', clock(note.replyTs)));
      row.append(reply);
    }
    rows.append(row);
  }
  list.append(rows);
}

// ------------------------------------------------------------------------------------------------------- point at it
function startPointing() {
  const text = body.querySelector('#pl-text')?.value ?? '';
  write(DRAFT_KEY, text || null);
  pointing = true;
  closeSheet();
  pointer.querySelector('.pl-point-hint').textContent = t('気になるところを押してください。Esc でやめます。', 'Tap the thing that is off. Esc cancels.');
  try { pointer.showPopover(); } catch { /* no top layer: the layer is fixed and still catches the tap */ pointer.dataset.open = '1'; }
  pointer.focus({ preventScroll: true });
}
function stopPointing(picked) {
  if (!pointing) return;
  pointing = false;
  delete pointer.dataset.open;
  try { if (pointer.matches(':popover-open')) pointer.hidePopover(); } catch { /* already closed */ }
  if (picked) target = picked;
  const kept = context;
  openSheet('notes');
  context = kept; // the note is still about the screen it was started on
  renderNoteForm();
}

// ----------------------------------------------------------------------------------------------------------- arrivals
/** a Go that lands on a long page: bring the new thing into view (the candidates stand after the shelf's own 150) */
function arrive() {
  const wanted = new URLSearchParams(location.search).get('pl');
  if (wanted !== 'candidates') return;
  let tries = 0;
  const timer = setInterval(() => {
    const first = document.querySelector('.shelf-item .library-candidate-tag');
    tries += 1;
    if (first) { clearInterval(timer); first.closest('.shelf-item').scrollIntoView({ block: 'start' }); window.scrollBy(0, -96); }
    else if (tries > 60) clearInterval(timer);
  }, 250);
}

// ------------------------------------------------------------------------------------------------- 糸 depth · a trial
/** 糸 depth (lead, 2026-11-10 evening). Off until its switch in the sheet is on; the switch is kept under ITO_KEY, this
 * layer's own key. The app is one zoom, from the sky of words down into the inside of a character, and two things make
 * that felt:
 *   the light  the look follows the level the app's own trail names: the learner's look down to a sentence, dusk on a
 *              word, night on a kanji or a part, and the learner's look again on the way up;
 *   the cord   a red cord with one bead per level of that trail: down the left edge of the glass on a narrow screen,
 *              down the left edge of the page's column from 900 px, where it is one line with the red edge the depth
 *              stylesheets give the heads of pages. The app's breadcrumb row is hidden while the trial is on, and a
 *              bead presses that row's own control, so every move is the app's own.
 * Both are read from the app's trail row (`.scale-thread`, modules/return.mjs). The look is put on the root the way
 * setKairoTheme puts it, and the learner's saved choice is never written: this file has no write to `kairo-theme`. */
const ITO_KEY = 'bunki-prototype:ito-depth:v1';
const CORD_ID = 'bunki-prototype-cord';
const NIGHT_LOOKS = ['rokusho', 'yoru', 'nami', 'hakuu', 'kaku']; // the app's own night list (setKairoTheme)
const DUSK = 'akafuji', DUSK_TOO = 'iwa', NIGHT = 'yoru', DEEP_NIGHT = 'kaku';
const SVG = 'http://www.w3.org/2000/svg';
const CORD_EASE = 'cubic-bezier(.2,.8,.2,1)';
const ito = {
  on: false,
  actual: null, // the depth look on the root now; null = the learner's own
  wanted: null, // the look asked for (a cross-fade puts it on the root one frame later)
  home: null, // the learner's look as the app set it, held while a depth look stands
  held: false, // the learner chose a look by hand on this page: the light waits for the next level
  level: '', sig: '', watch: null, fades: 0, asked: false,
  stirred: 0, // counts the changes the app makes to the screen: the light waits for a still page
  fade: null, // the cross-fade on the glass now
  press: null, // a mouse press that ended a fade: where its click is owed
  cord: null, thread: null, ghost: null, holes: null, knots: [], length: 0, shape: '', left: null,
};
const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

/** The app's trail row for the screen on the glass; none in a room with its own light (a world's dialog, the writing
 * room). The cord shows where the app would show that row and nowhere else: a row the app, or a stylesheet over it,
 * takes off the glass (display: none) carries no cord. This trial hides the row another way (prototype-layer.css), so
 * that test stays true while the trial is on. */
function trailRow() {
  if (hostDialogs().length || document.querySelector('#stroke-page')) return null;
  const rows = [...document.querySelectorAll('#sheet > .scale-thread, #app > .scale-thread')].filter((row) => !row.closest('[inert]'));
  const row = rows.find((item) => item.parentElement.id === 'sheet') || rows[0] || null;
  return row && getComputedStyle(row).display !== 'none' ? row : null;
}
function readTrail(row) {
  return [...row.children].map((node, index) => {
    const into = node.hasAttribute('data-scale-in'), out = node.hasAttribute('data-scale-out');
    const label = node.textContent.replace(/\s*›\s*$/, '').trim();
    return { index, kind: into ? 'in' : out ? 'out' : 'bead', scale: (into ? node.dataset.scaleTarget : node.dataset.scaleBead) || 'entry',
      current: node.getAttribute('aria-current') === 'step', label, name: node.getAttribute('aria-label') || label,
      off: node.tagName !== 'BUTTON' || node.disabled };
  });
}
/** The look a level wears, from the learner's own. A word is dusk: akafuji (lead, 2026-11-10 21:55: its warm rose is a
 * dusk sky after the day page, where iwa turned the whole of a wide window persimmon); a learner whose own look is
 * akafuji gets iwa, and one on iwa stays there. A kanji or a part is night: yoru. A learner on a night look is already
 * past dusk, so a word keeps that look and the night is the phosphor night, kaku. */
function lookFor(scale) {
  if (!ito.on || ito.held) return null;
  const home = ito.actual === null ? document.documentElement.getAttribute('data-theme') || 'hokusai' : ito.home.id;
  const night = NIGHT_LOOKS.includes(home);
  const dusk = home === DUSK ? DUSK_TOO : home === DUSK_TOO ? home : DUSK;
  const look = scale === 'word' ? (night ? home : dusk) : scale === 'kanji' || scale === 'part' ? (night ? DEEP_NIGHT : NIGHT) : home;
  return look === home ? null : look;
}
/** the phone's own bar follows the frame drawn, as the app's syncThemeColor has it; on a page that frame is the page's bar */
function paintBarColour() {
  const meta = document.querySelector('meta[name="theme-color"]');
  const bar = document.querySelector('#sheet > .sheet-bar') || document.querySelector('#app > .chrome');
  if (!meta || !bar) return;
  const raw = getComputedStyle(bar).backgroundColor, nums = raw.match(/-?[0-9.]+/g)?.map(Number) || [];
  if (nums.length < 3 || (nums.length > 3 && nums[3] === 0)) return;
  const scale = raw.startsWith('color(') ? 255 : 1;
  const hex = `#${nums.slice(0, 3).map((n) => Math.round(Math.max(0, Math.min(255, n * scale))).toString(16).padStart(2, '0')).join('')}`;
  if (meta.getAttribute('content') !== hex) meta.setAttribute('content', hex);
}
/** Put a look on the root as setKairoTheme does: the attribute, the colour scheme and its meta. The saved choice is not
 * touched. The app regrows its paper whenever the body's own ground changes (syncPaper), and that paper is the writing
 * room's ground; so while a depth look stands the body keeps the learner's ground colour (prototype-layer.css). The body
 * is under its own ::before layer and under the page, so that colour is never on the glass. */
function writeLook(look) {
  if (look === ito.actual) return;
  const top = document.documentElement, meta = document.querySelector('meta[name="color-scheme"]');
  if (ito.actual === null) {
    const theme = top.getAttribute('data-theme');
    ito.home = { theme, id: theme || 'hokusai', scheme: top.style.colorScheme, meta: meta ? meta.getAttribute('content') : null,
      ground: getComputedStyle(document.body).backgroundColor };
  }
  if (look === null) {
    if (ito.home.theme === null) top.removeAttribute('data-theme'); else top.setAttribute('data-theme', ito.home.theme);
    top.style.colorScheme = ito.home.scheme;
    if (meta && ito.home.meta !== null) meta.setAttribute('content', ito.home.meta);
    delete top.dataset.plItoLook;
    top.style.removeProperty('--pl-ito-home-ground');
  } else {
    const night = NIGHT_LOOKS.includes(look);
    top.setAttribute('data-theme', look);
    top.style.colorScheme = night ? 'dark' : 'light';
    meta?.setAttribute('content', night ? 'dark' : 'light');
    top.style.setProperty('--pl-ito-home-ground', ito.home.ground);
    top.dataset.plItoLook = look;
  }
  ito.actual = look;
  ito.watch?.takeRecords(); // these writes are this layer's own, not the learner's hand
  paintBarColour();
}
/** One change of the whole glass: the browser holds the screen as it stands, the look changes under it, and the two are
 * cross-faded (the timing is in prototype-layer.css). Nothing is laid out again, so no bar or line can move. The held
 * picture is a still one, so the fade starts once the arriving page stands still: its headword has landed (the app
 * flies it home for a third of a second, `.cut-word`) and its late lines are in; anything still moving would stand
 * double in the fade. With no such transition in the browser, or where the system asks for less motion, the look
 * changes at once, with the page. */
function setLook(look, atOnce = false) {
  if (atOnce) {
    // a room with its own light takes its colours as it is built (the writing room reads its ink for the guide glyph):
    // the learner's look is on the root before that, with no fade to wait for
    ito.wanted = look;
    ito.fade?.skipTransition();
    writeLook(look);
    return;
  }
  if (look === ito.wanted) return;
  ito.wanted = look;
  if (ito.asked) return; // the fade already asked for puts the newest look on the root
  if (still() || typeof document.startViewTransition !== 'function' || document.hidden) { writeLook(look); return; }
  ito.asked = true;
  const asked = performance.now();
  let seen = ito.stirred, quiet = 0;
  const wait = () => {
    const now = performance.now();
    if (ito.stirred === seen) quiet += 1; else { seen = ito.stirred; quiet = 0; }
    if ((quiet >= 2 && now - asked >= 90 && !document.querySelector('.cut-word')) || now - asked > 800) startFade();
    else requestAnimationFrame(wait);
  };
  requestAnimationFrame(wait);
}
function startFade() {
  const top = document.documentElement, look = ito.wanted;
  if (look === ito.actual || !ito.on && look !== null) { ito.asked = false; return; }
  const turn = ++ito.fades;
  top.dataset.plItoFade = '';
  let fade = null;
  try { fade = document.startViewTransition(() => { ito.asked = false; writeLook(ito.wanted); }); } catch { fade = null; }
  if (!fade) { ito.asked = false; writeLook(look); delete top.dataset.plItoFade; return; }
  ito.fade = fade;
  const done = () => { if (turn === ito.fades) { delete top.dataset.plItoFade; ito.fade = null; } };
  fade.finished.then(done, done);
  fade.ready.catch(() => {}); // skipped by a newer change: the look is on the root all the same
}
/** The light never blocks the hand. While the browser holds the glass for a cross-fade the page under it takes no taps
 * (the app keeps its root out of its own transitions for this reason, rooms/motion.css). So the first touch ends the
 * fade at once: the look is already on the root, and the tap lands on the page. A mouse press is the one case where the
 * browser has by then given the press to the root; its click is handed to the thing under the pointer. */
function onFadePress(event) {
  if (!ito.fade) return;
  ito.fade.skipTransition();
  ito.press = event.pointerType === 'mouse' && event.button === 0 ? { x: event.clientX, y: event.clientY, at: performance.now() } : null;
}
function onFadeClick(event) {
  const press = ito.press;
  ito.press = null;
  if (!press || event.target !== document.documentElement || !event.isTrusted || performance.now() - press.at > 900 ||
      Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) return;
  const under = document.elementFromPoint(event.clientX, event.clientY);
  if (!under || under === document.documentElement) return;
  under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
    clientX: event.clientX, clientY: event.clientY, screenX: event.screenX, screenY: event.screenY, button: 0 }));
}
/** On a narrow screen a bead is small, so its box is 40 by 40: a tap that lands in that box on the page's bare ground is
 * the bead's. Nothing of the page loses a tap to it: a word, a control, a picture or any text under the finger keeps its
 * own, and so does a tap within 12 px of one (a finger that slips off the first word of a line is still reading, and a
 * bead taken by mistake would carry the learner out of the text). So beside running text a bead is reached in its
 * 16 px lane at the edge of the glass, and beside open ground in the whole box. */
const PAGE_TAKES = '.tok, .japanese-lookup-word, .ja-unit, button, a[href], input, select, textarea, summary, label, [role="button"], [role="link"], [data-action], [contenteditable], img, canvas, svg, video, ruby';
function pageTakes(x, y) {
  const under = document.elementsFromPoint(x, y).find((node) => !ito.cord.contains(node) && !root.contains(node));
  return !under || !!under.closest(PAGE_TAKES) || [...under.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim());
}
function onNearKnot(event) {
  const cord = ito.cord, target = event.target, x = event.clientX, y = event.clientY;
  if (!cord || cord.hidden || cord.dataset.plCord === 'column' || !event.isTrusted || event.button !== 0 || x > 40) return;
  if (!(target instanceof Element) || cord.contains(target) || root.contains(target)) return;
  if (pageTakes(x, y) || pageTakes(x, y - 12) || pageTakes(x, y + 12) || pageTakes(x + 12, y)) return;
  const knot = ito.knots.find((item) => !item.disabled && item.dataset.plKnot !== 'now' &&
    Math.abs(item.getBoundingClientRect().top + item.offsetHeight / 2 - y) <= 20);
  if (!knot) return;
  event.preventDefault();
  event.stopPropagation();
  pressKnot(Number(knot.dataset.plKnotAt), event);
}
/** the learner's hand: a look chosen in the app while a depth look stands is theirs, and stays until the next level */
function onRootLook(records) {
  // the lead's depth switch went on or off: the cord takes its other shape, now and once its stylesheet has arrived
  if (records?.some((record) => record.attributeName === 'data-live-depth')) {
    syncIto(true);
    for (const wait of [400, 1600]) setTimeout(() => syncIto(true), wait);
  }
  const now = document.documentElement.getAttribute('data-theme');
  if (ito.actual === null || now === ito.actual) return;
  const top = document.documentElement;
  delete top.dataset.plItoLook;
  top.style.removeProperty('--pl-ito-home-ground');
  ito.actual = null; ito.wanted = null; ito.home = null; ito.held = true;
}

// the cord: where it stands, where each bead stands, and the thread through them
/** the left edge of the column the screen is set in: a page's text column with its 20 px gutter (where the depth
 * stylesheets draw the red edge of a word's head and of a kanji's hero), else the room's own column (the article's sheet) */
function columnEdge() {
  const page = [...document.querySelectorAll('#sheet')].find((item) => !item.closest('[inert]'));
  if (page) return Math.round(page.getBoundingClientRect().left + (parseFloat(getComputedStyle(page).paddingLeft) || 0) - 20);
  const main = document.querySelector('#app > main');
  return main ? Math.round(main.getBoundingClientRect().left) : 0;
}
/** Three shapes. From 900 px ("column"): a straight 3 px line on the left edge of the page's column, the beads small tabs
 * on its outer side with their names beside them where the margin has room; it is the same line as the red edge of the
 * page heads under the depth stylesheets, and stands in the same place without them. Under 900 px with those stylesheets
 * on ("edge"): that same 3 px line at the edge of the glass, tabs on its inner side (two red lines three pixels apart
 * fought). Under 900 px without them ("slim"): a swaying thread 6 px from the edge with ring beads, inside the gutter.
 * The numbers are the ones prototype-layer.css draws the beads with. */
function cordShape(count) {
  let shape;
  const column = innerWidth >= 900 ? Math.max(0, columnEdge()) : -1;
  if (column >= 16) {
    const margin = Math.min(column, 168);
    shape = { mode: 'column', left: column - margin, width: margin + 3, cx: margin + 1.5, first: 24, step: 32, sway: 0, ring: 0, now: 6.5, names: margin >= 112 };
  } else if (column >= 0 || document.documentElement.getAttribute('data-live-depth') === '1') {
    shape = { mode: 'edge', left: Math.max(0, column), width: 16, cx: 1.5, first: 30, step: 40, sway: 0, ring: 0, now: 5.5, names: false };
  } else shape = { mode: 'slim', left: 0, width: 16, cx: 6, first: 30, step: 40, sway: 1.2, ring: 3.5, now: 4.5, names: false };
  // the thread comes out from under the top bar; on the sky, which has no bar, from above the glass
  shape.from = document.body.dataset.view === 'drift' && !document.querySelector('#sheet') ? -64 : 0;
  const space = innerHeight - 45 - shape.first - (shape.mode === 'column' ? 56 : 156);
  shape.step = Math.max(26, Math.min(shape.step, Math.floor(space / Math.max(1, count - 0.4))));
  return shape;
}
const knotY = (shape, index) => shape.first + index * shape.step;
/** the thread from its start down to `to`, swaying, and through the middle of every bead; its length comes back with it */
function threadPath(shape, to) {
  const x = (y) => shape.cx + shape.sway * Math.sin((Math.PI * (y - shape.first)) / shape.step);
  let d = '', length = 0, px = 0, py = 0;
  for (let y = shape.from; ; y = Math.min(y + 2, to)) {
    const nx = Math.round(x(y) * 100) / 100;
    if (d) length += Math.hypot(nx - px, y - py);
    d += `${d ? 'L' : 'M'}${nx} ${y}`;
    px = nx; py = y;
    if (y >= to) break;
  }
  return { d, length };
}
function buildCord() {
  const cord = h('div'); // a plain box with the navigation role: no rule the app has for <nav> reaches it
  cord.id = CORD_ID;
  cord.setAttribute('role', 'navigation');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  const defs = document.createElementNS(SVG, 'defs'), mask = document.createElementNS(SVG, 'mask');
  mask.id = 'pl-cord-holes'; mask.setAttribute('maskUnits', 'userSpaceOnUse');
  for (const [name, value] of [['x', '-40'], ['y', '-80'], ['width', '400'], ['height', '4000']]) mask.setAttribute(name, value);
  defs.append(mask);
  ito.holes = mask;
  ito.thread = document.createElementNS(SVG, 'path');
  ito.thread.setAttribute('class', 'pl-cord-thread'); ito.thread.setAttribute('mask', 'url(#pl-cord-holes)');
  ito.ghost = document.createElementNS(SVG, 'path');
  ito.ghost.setAttribute('class', 'pl-cord-ghost');
  svg.append(defs, ito.thread, ito.ghost);
  cord.append(svg);
  cord.addEventListener('keydown', onCordKey);
  ito.cord = cord; ito.knots = []; ito.length = 0; ito.shape = '';
  root.prepend(cord);
}
/** The cord stands where the row it carries stands: right after that row, in the page or the room. So it is on the same
 * keyboard ring as the row was (a page keeps Tab inside itself), and it leaves with its screen. With no trail it waits
 * in this layer's root. */
function placeCord(row) {
  const cord = ito.cord;
  if (!cord) return;
  if (!row) { if (cord.parentElement !== root) root.prepend(cord); return; }
  if (cord.previousElementSibling !== row) row.after(cord);
  // the app's one-live-layer law marks everything beside an open page; the cord has by now moved into that page
  if (cord.inert) cord.inert = false;
  if (cord.hasAttribute('aria-hidden')) cord.removeAttribute('aria-hidden');
}
function dropCord() {
  ito.cord?.remove();
  ito.cord = ito.thread = ito.ghost = ito.holes = null; ito.knots = []; ito.length = 0; ito.shape = ''; ito.left = null;
}
function drawCord(trail) {
  if (!trail.length) { if (ito.cord) ito.cord.hidden = true; return; }
  const cord = ito.cord, fresh = cord.hidden || !ito.knots.length, shape = cordShape(trail.length);
  const key = `${shape.mode}:${shape.step}:${shape.from}:${shape.names}`, moved = key !== ito.shape, calm = still() || fresh || moved;
  // from one column to another (an article's sheet to a page) the cord glides to its new edge
  const slide = !calm && shape.mode === 'column' && ito.left !== null ? ito.left - (shape.left + shape.width) : 0;
  ito.shape = key; ito.left = shape.mode === 'column' ? shape.left + shape.width : null;
  cord.hidden = false;
  cord.dataset.plCord = shape.mode;
  cord.toggleAttribute('data-pl-names', shape.names);
  cord.setAttribute('aria-label', t('ことばの道すじ', 'The way through the text'));
  cord.style.setProperty('--pl-cord-step', `${shape.step}px`);
  cord.style.left = shape.mode === 'column' || shape.left ? `${shape.left}px` : '';
  cord.style.width = shape.mode === 'column' ? `${shape.width}px` : '';
  cord.style.height = `${knotY(shape, trail.length - 1) + shape.step}px`;
  if (slide) cord.animate([{ transform: `translateX(${slide}px)` }, { transform: 'none' }], { duration: 360, easing: CORD_EASE });

  // the beads: one per place on the trail, kept by its place so a bead that stays never moves
  for (const [index, bead] of trail.entries()) {
    let knot = ito.knots[index];
    if (!knot) {
      knot = button('pl-knot', '', (event) => pressKnot(index, event));
      knot.append(h('span', 'pl-knot-n'), h('span', 'pl-knot-o'), h('span', 'pl-knot-tip'));
      knot.dataset.plKnotAt = String(index);
      ito.knots[index] = knot;
      cord.append(knot);
      if (!calm) knot.animate([{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: CORD_EASE });
    }
    knot.dataset.plKnot = bead.kind === 'in' ? 'in' : bead.current ? 'now' : 'bead';
    knot.dataset.plScale = bead.scale;
    knot.style.top = `${knotY(shape, index)}px`;
    knot.children[0].textContent = bead.kind === 'in' ? `${bead.label} ›` : bead.label; // its name, as the app's row has it
    knot.children[2].textContent = bead.kind === 'bead' ? bead.label : bead.name;
    knot.setAttribute('aria-label', bead.name);
    if (bead.current) knot.setAttribute('aria-current', 'step'); else knot.removeAttribute('aria-current');
    // the bead of the place the learner stands at goes nowhere; the app's own row draws it as text, not as a control
    knot.disabled = bead.off && !bead.current;
    if (bead.current && bead.off) knot.setAttribute('aria-disabled', 'true'); else knot.removeAttribute('aria-disabled');
  }
  for (const knot of ito.knots.splice(trail.length)) {
    if (calm) { knot.remove(); continue; }
    knot.disabled = true;
    knot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out' }).finished.then(() => knot.remove(), () => knot.remove());
  }

  // the thread ends in the bead of this place; past it, a dotted way further in where the app offers one
  const at = Math.max(0, trail.findIndex((bead) => bead.current));
  const end = knotY(shape, at), next = trail.find((bead) => bead.kind === 'in');
  const path = threadPath(shape, end), before = ito.length;
  // the swaying thread does not cross the inside of a ring
  const cut = (tag, values) => { const node = document.createElementNS(SVG, tag); for (const [name, value] of Object.entries(values)) node.setAttribute(name, String(value)); return node; };
  ito.holes.replaceChildren(cut('rect', { x: -40, y: -80, width: 400, height: 4000, fill: '#fff' }));
  if (shape.ring) {
    for (const [index, bead] of trail.entries()) {
      if (!bead.current) ito.holes.append(cut('circle', { cx: shape.cx, cy: knotY(shape, index), r: bead.kind === 'in' ? shape.ring - 1 : shape.ring, fill: '#000' }));
    }
  }
  for (const running of ito.thread.getAnimations()) running.cancel();
  const settle = () => {
    ito.thread.setAttribute('d', path.d);
    ito.thread.style.strokeDasharray = `${path.length} ${path.length}`;
  };
  if (calm || !before || Math.abs(path.length - before) < 1) settle();
  else if (path.length > before) {
    settle();
    ito.thread.animate([{ strokeDashoffset: path.length - before }, { strokeDashoffset: 0 }], { duration: 520, easing: CORD_EASE });
  } else {
    // drawn back up along the thread that was there, then cut to the shorter one
    const gone = before - path.length;
    ito.thread.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: gone }], { duration: 380, easing: CORD_EASE }).finished.then(settle, () => {});
  }
  ito.length = path.length;
  const tail = next ? knotY(shape, next.index) - Math.max(0, shape.ring - 1) - 3 : trail[at].scale === 'part' ? 0 : end + shape.now + 3 + shape.step * 0.55;
  ito.ghost.setAttribute('d', tail ? `M${shape.cx} ${end + shape.now + 4}L${shape.cx} ${tail}` : '');
  if (!calm && tail) ito.ghost.animate([{ opacity: 0 }, { opacity: 0.5 }], { duration: 520, easing: 'ease-out' });
}
/** a bead pressed: the app's own control in its own row does the moving */
function pressKnot(index, event) {
  const row = trailRow(), control = row?.children[index];
  if (!control || control.tagName !== 'BUTTON' || control.disabled) return;
  const byKey = event.detail === 0;
  control.click();
  syncIto();
  // the app hands the keyboard to its row, which is not on the glass now: the cord takes it
  if (byKey) (ito.knots.find((knot) => knot.dataset.plKnot === 'in' && !knot.disabled) || ito.knots.filter((knot) => !knot.disabled && knot.dataset.plKnot === 'bead').at(-1))?.focus({ preventScroll: true });
}
function onCordKey(event) {
  const step = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[event.key];
  if (!step) return;
  const open = ito.knots.filter((knot) => !knot.disabled && knot.isConnected);
  const from = open.indexOf(document.activeElement);
  if (from < 0 || !open.length) return;
  event.preventDefault();
  event.stopPropagation();
  open[Math.max(0, Math.min(open.length - 1, from + step))].focus({ preventScroll: true });
}

/** the level on the glass now: its beads on the cord, its look on the root */
function syncIto(redraw = false, records = null) {
  if (!ito.on) return;
  // the app's own changes to the screen (this layer's root and the cord's inside are not the app's)
  if (records?.some((record) => !root.contains(record.target) && !ito.cord?.contains(record.target))) ito.stirred += 1;
  const row = trailRow(), trail = row ? readTrail(row) : [];
  const scale = row?.dataset.scale || '';
  const level = `${scale}|${trail.map((bead) => `${bead.kind}:${bead.scale}:${bead.label}`).join('|')}`;
  const sig = `${level}|${trail.map((bead) => `${bead.current ? 1 : 0}${bead.off ? 1 : 0}`).join('')}|${lang()}`;
  if (level !== ito.level) { ito.level = level; ito.held = false; }
  if (trail.length && !ito.cord) buildCord();
  placeCord(trail.length ? row : null); // first to its place, so what is drawn and set moving is drawn where it stands
  if (redraw || sig !== ito.sig) { ito.sig = sig; drawCord(trail); }
  // a world's dialog or the writing room is on the glass: the learner's look, at once
  if (!row && (hostDialogs().length || document.querySelector('#stroke-page'))) setLook(null, true);
  else setLook(lookFor(scale));
}
function setIto(on) {
  const top = document.documentElement;
  ito.on = !!on;
  write(ITO_KEY, ito.on ? '1' : null);
  if (ito.on) {
    top.dataset.plIto = 'on';
    if (!ito.watch) {
      ito.watch = new MutationObserver(onRootLook);
      ito.watch.observe(top, { attributes: true, attributeFilter: ['data-theme', 'data-live-depth'] });
      window.addEventListener('pointerdown', onFadePress, { capture: true, passive: true });
      window.addEventListener('click', onFadeClick, true);
      window.addEventListener('click', onNearKnot, true);
    }
    ito.sig = ''; ito.level = '';
    syncIto();
  } else {
    setLook(null);
    ito.watch?.disconnect(); ito.watch = null;
    window.removeEventListener('pointerdown', onFadePress, { capture: true });
    window.removeEventListener('click', onFadeClick, true);
    window.removeEventListener('click', onNearKnot, true);
    dropCord();
    delete top.dataset.plIto;
    ito.held = false; ito.sig = ''; ito.level = '';
  }
  const control = sheet?.querySelector('#pl-ito-switch');
  if (control) control.setAttribute('aria-checked', String(ito.on));
}
/** the switch, at the head of "New in this build" */
function renderTrial() {
  const row = h('div', 'pl-trial');
  const text = h('div', 'pl-item-text');
  const name = h('p', 'pl-item-name', t('糸 深さ · 試し', '糸 Depth · trial'));
  name.id = 'pl-ito-name';
  name.append(mark());
  text.append(name, h('p', 'pl-item-line', t('深くもぐるほど光が変わります。ことばで夕暮れ、字の中で夜。左の赤い糸が道すじです。',
    'The light follows how deep you are: dusk on a word, night inside a character. The red cord on the left is the way back up.')));
  const control = button('pl-switch', '', () => setIto(!ito.on));
  control.id = 'pl-ito-switch';
  control.setAttribute('role', 'switch');
  control.setAttribute('aria-checked', String(ito.on));
  control.setAttribute('aria-labelledby', 'pl-ito-name');
  control.append(h('span', 'pl-switch-dot'));
  row.append(text, control);
  return row;
}

function build() {
  root = h('div');
  root.id = ROOT_ID;
  root.dataset.plRows = '1';
  rail = h('div', 'pl-rail');
  if (typeof rail.showPopover === 'function') rail.setAttribute('popover', 'manual');
  intro = h('div', 'pl-intro');
  const label = h('p', 'pl-intro-text');
  label.setAttribute('aria-hidden', 'true'); // the seal already names both actions
  intro.append(label, button('pl-intro-ok', '', dismissIntro));
  watchIntro();
  opener = button('pl-open', '試', () => openSheet());
  opener.id = 'prototype-open';
  rail.append(intro, opener);

  sheet = h('dialog', 'pl-sheet');
  sheet.id = 'prototype-sheet';
  sheet.setAttribute('aria-labelledby', 'pl-title');
  const heading = h('header', 'pl-heading');
  const title = h('h2', '', '');
  title.id = 'pl-title';
  heading.append(title, button('pl-close', '', closeSheet));
  tabs = h('nav', 'pl-nav');
  body = h('div', 'pl-body');
  sheet.append(heading, tabs, body);
  sheet.addEventListener('close', onSheetClosed);

  pointer = h('div', 'pl-point');
  pointer.tabIndex = -1;
  if (typeof pointer.showPopover === 'function') pointer.setAttribute('popover', 'manual');
  pointer.append(h('p', 'pl-point-hint', ''));
  pointer.addEventListener('click', (event) => {
    event.preventDefault(); event.stopPropagation();
    const { clientX, clientY } = event;
    try { if (pointer.matches(':popover-open')) pointer.hidePopover(); } catch { /* closed */ }
    delete pointer.dataset.open;
    stopPointing(elementAt(clientX, clientY));
  });
  pointer.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); stopPointing(null); }
    // with the keyboard: Enter marks the control that held the focus when the sheet was opened
    if (event.key === 'Enter' && context?.focus?.isConnected) { event.preventDefault(); stopPointing(describe(context.focus)); }
  });

  root.append(rail, sheet, pointer);
  document.body.append(root);
  paintWords();
}
/** the words that follow the interface language outside the sheet */
function paintWords() {
  intro.querySelector('.pl-intro-text').textContent = t('試作版・新着とメモ', 'Prototype · New & notes');
  const ok = intro.querySelector('.pl-intro-ok');
  ok.textContent = t('わかった', 'OK');
  ok.setAttribute('aria-label', t('わかった、案内を閉じる', 'OK, dismiss hint'));
  opener.setAttribute('aria-label', t('試作版：新しいものの一覧と、気になるところのメモ', 'Prototype: what is new, and your notes'));
  opener.title = t('試作版', 'Prototype');
  // M13 · in the English interface the seal shows its English under its tile: a phone has no hover title
  let caption = opener.querySelector(':scope > .seal-en');
  if (lang() === 'ja') caption?.remove();
  else if (!caption) { caption = h('span', 'seal-en', 'Notes'); opener.append(caption); }
}

export function installPrototypeLayer(options) {
  if (typeof document === 'undefined' || document.getElementById(ROOT_ID)) return;
  host = { state: options.state, tx: options.tx, served: options.served };
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.id = 'prototype-layer-styles';
  link.href = new URL('./prototype-layer.css', import.meta.url).href;
  link.addEventListener('load', scheduleFramePins, { once: true });
  document.fonts?.ready?.then(scheduleFramePins);
  document.head.append(link);
  document.documentElement.dataset.prototype = 'everything-on';
  build();
  let spoken = lang();
  new MutationObserver((records) => {
    if (lang() !== spoken) { spoken = lang(); paintWords(); if (sheet.open) render(); }
    if (practiceOnceOpen() || rail.hidden) keepReachable();
    else if (records.some(r => r.target === document.body || r.target.id === 'app' ||
        r.attributeName === 'open' || r.target.hasAttribute?.('data-bar'))) scheduleFramePins();
    else schedule();
    syncIto(false, records);
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'inert', 'data-view', 'data-lang'] });
  window.addEventListener('resize', scheduleFramePins);
  window.addEventListener('resize', () => syncIto(true));
  startPolling();
  keepReachable();
  if (read(ITO_KEY) === '1') setIto(true);
  arrive();
}
