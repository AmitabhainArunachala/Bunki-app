/**
 * Reference shelves over the committed corpus, not a second study system.
 * This controller owns only disposable navigation state. The corridor owns
 * entry sheets, explicit enrollment, history, and the existing learner store.
 */
(function (global) {
  'use strict';

  // 100 to a page, as before the night (verify-reference reads each collection's first and last page by that size)
  const PAGE_SIZE = 100;
  const number = (value) => Number(value).toLocaleString('en-US');
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  };
  const button = (id, text, action, className = 'reference-button') => {
    const element = node('button', className, text);
    element.type = 'button';
    if (id) element.id = id;
    element.addEventListener('click', action);
    return element;
  };

  function create({ catalog, tx, onChange, onOpen, onExit, onStudy, onMock, onSearch, getReturnLabel, getTaken, note, roomName, wordCaption }) {
    // the one honest note (contract §5), from the host; without one the element is drawn without its words
    const honest = (kind) => { if (note) return note(kind); const line = node('p', 'note'); line.dataset.kind = kind; return line; };
    /** A row's readings: every reading (Kanji-trust K01); one only the official 2010 table gives is starred. */
    const readingCell = (entry) => {
      const cell = node('span', 'reference-entry-reading');
      const readings = entry.displayReadings || entry.readings;
      if (!readings?.length) {
        cell.textContent = entry.reading || tx('読みなし', 'No reading');
        return cell;
      }
      const official = new Set(entry.officialReadings || []);
      readings.forEach((reading, index) => {
        if (index) cell.append('・');
        cell.append(reading);
        if (official.has(reading)) {
          const mark = node('sup', 'reference-reading-official', '*');
          mark.title = tx('常用漢字表（2010年）にある読み', 'a reading from the official Jōyō kanji table (2010)');
          cell.append(mark);
        }
      });
      if (entry.outsideJoyoOn?.length) cell.append(node('span', 'reference-reading-outside-joyo',
        ' — ' + tx('常用漢字表外の音読み', 'On readings outside the jōyō table') + ': ' + entry.outsideJoyoOn.join('・')));
      return cell;
    };
    const state = {
      collectionId: null,
      jlptKind: 'word',
      query: '',
      page: 1,
      sort: 'reading',
      scroll: 0,
      overviewScroll: 0,
      overviewFocus: null,
      provenanceOpen: false,
      jlptInfoOpen: false,
      kankenInfoOpen: false,
    };
    const collections = catalog.collections;
    const entriesByKey = new Map();
    const entriesByPrinted = new Map();
    for (const collection of collections) {
      for (const entry of collection.entries) {
        const type = entry.type || collection.kind;
        const key = `${type}:${entry.key ?? entry.id}`;
        entriesByKey.set(key, entry);
        const printed = `${type}:${entry.id}`;
        if (!entriesByPrinted.has(printed)) entriesByPrinted.set(printed, new Map());
        entriesByPrinted.get(printed).set(key, entry);
      }
    }
    const headwordOrder = new Map();
    const current = () => collections.find((item) => item.id === state.collectionId);
    const entryType = (entry, collection) => entry.type || collection.kind;
    const studySet = () => getTaken();
    const isInStudy = (entry, taken) => {
      const target = entry.canonicalTarget;
      if (!target) return false;
      return taken.some((item) => item.t === target.type && item.id === target.id
        && (target.type !== 'word' || ((!item.cueReading || item.cueReading === target.reading)
          && (!item.entrySeq || (entry.dictionaryLinks || []).some((link) =>
            link.reading === target.reading && link.candidates.includes(String(item.entrySeq)))))));
    };
    const inStudy = (collection, taken) =>
      collection.entries.filter((entry) => isInStudy(entry, taken)).length;
    const focus = (id) => {
      requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }));
    };
    const levelName = value => value === 'unknown' ? tx('級未設定', 'No level given')
      : tx(value, value === '配当外' ? 'Outside assigned grades' : String(value).includes('級')
        ? `Grade ${String(value).replaceAll('準', 'pre-').replaceAll('級', '')}` : value);
    const collectionName = (collection) => {
      const level = levelName(collection.level);
      if (collection.family === 'kanken') return `${tx('漢検', 'Kanji Kentei')} · ${level}`;
      return `JLPT · ${level} · ${collection.kind === 'kanji' ? tx('漢字', 'Kanji') : tx('語彙', 'Vocabulary')}`;
    };

    function openCollection(collection, invoker) {
      state.overviewScroll = window.scrollY;
      state.overviewFocus = invoker.id;
      state.collectionId = collection.id;
      state.query = '';
      state.page = 1;
      state.scroll = 0;
      onChange();
      window.scrollTo(0, 0);
      focus('reference-title');
    }

    function back() {
      if (!state.collectionId) return false;
      state.collectionId = null;
      state.query = '';
      state.page = 1;
      onChange();
      window.scrollTo(0, state.overviewScroll);
      focus(state.overviewFocus);
      return true;
    }

    /** A short, plain explainer that unfolds under its own family, with the official page. */
    function explainer(key, question, paragraphs, links) {
      const details = node('details', 'reference-explainer');
      details.open = state[key];
      details.append(node('summary', null, question));
      details.addEventListener('toggle', () => { if (details.isConnected) state[key] = details.open; });
      for (const text of paragraphs) details.append(node('p', null, text));
      const row = node('p', 'reference-explainer-links');
      for (const [text, href] of links) {
        const link = node('a', null, text);
        link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
        row.append(link);
      }
      details.append(row);
      return details;
    }
    const jlptExplainer = () => explainer('jlptInfoOpen', tx('JLPT とは？', 'What is the JLPT?'), [
      tx('日本語能力試験（JLPT）は、日本語を母語としない人のための試験です。語彙・文法・読解・聴解を測ります。N5 がいちばんやさしく、N1 がいちばん難しい級です。',
        'The Japanese-Language Proficiency Test (JLPT) is the standard test for people learning Japanese. It checks vocabulary, grammar, reading and listening. N5 is the easiest level; N1 is the hardest.'),
      tx('ここでの級は、辞書についている級の目安です。試験にはここにない語や漢字も出ます。',
        'The levels here come from the level labels in our dictionaries: a guide to what each level uses. The real exam can include words and kanji that are not listed.'),
    ], [
      [tx('jlpt.jp：各レベルの目安', 'jlpt.jp · what each level means'), 'https://www.jlpt.jp/e/about/levelsummary.html'],
      [tx('jlpt.jp：試験の科目と時間', 'jlpt.jp · test sections and timing'), 'https://www.jlpt.jp/e/guideline/testsections.html'],
    ]);
    const kankenExplainer = () => explainer('kankenInfoOpen', tx('漢検とは？', 'What is Kanji Kentei?'), [
      tx('日本漢字能力検定（漢検）は、漢字の読み・書き・意味を測る日本の検定です。10級がいちばんやさしく、1級がいちばん難しい級です。「準2級」「準1級」は、その級の一つ手前の段階です。',
        'The Japan Kanji Aptitude Test (Kanji Kentei) checks reading, writing and the meaning of kanji. Grade 10 is the easiest and grade 1 the hardest. A pre-grade is one step before that grade: pre-1 comes just before grade 1.'),
      tx('10級から5級は、日本の小学1年生から6年生で習う漢字にあたります。JLPT とは別の検定で、級どうしは対応しません。',
        'Grades 10 to 5 match the kanji taught in Japanese elementary school, years 1 to 6. It is a separate test from the JLPT, and the two sets of levels do not line up.'),
    ], [
      [tx('kanken.or.jp：各級の程度と漢字の数', 'kanken.or.jp · each grade and its kanji'), 'https://www.kanken.or.jp/kanken/grades/overview/'],
    ]);

    function provenance() {
      const details = node('details', 'reference-provenance');
      details.id = 'reference-provenance';
      details.open = state.provenanceOpen;
      details.append(node('summary', null, tx('この一覧はどこから', 'Where these lists come from')));
      details.addEventListener('toggle', () => {
        // A detached disclosure can emit a delayed toggle after a full render.
        if (details.isConnected) state.provenanceOpen = details.open;
      });
      const body = node('div', 'reference-source-body');
      body.append(honest('guide'));
      body.append(
        node('p', null, tx(
          '「マイ学習」は保存した数です。',
          '“In My Study” counts what you saved.',
        )),
        node('p', null, tx(
          'レベルは辞書の表示です。JLPTは公式の一覧を出していません。',
          'Levels come from the dictionaries. The JLPT publishes no official list.',
        )),
      );
      const jlptLink = node('a', null, tx('jlpt.jp のガイドブック · Q7–Q8', 'The JLPT guidebook (jlpt.jp) · Q7–Q8'));
      jlptLink.href = 'https://www.jlpt.jp/e/reference/pdf/guidebook_s_e.pdf';
      jlptLink.target = '_blank';
      jlptLink.rel = 'noopener noreferrer';
      body.append(jlptLink);
      const kankenLink = node('a', null, tx('kanken.or.jp · 各級の概要', 'kanken.or.jp · the grades'));
      kankenLink.href = 'https://www.kanken.or.jp/kanken/grades/overview/';
      kankenLink.target = '_blank';
      kankenLink.rel = 'noopener noreferrer';
      body.append(kankenLink);
      body.append(node('p', 'reference-source-files', tx(
        'Kotobako・Drift・EDRDG（JMdict・KANJIDIC2、改変あり）',
        'Kotobako · Drift · EDRDG (JMdict and KANJIDIC2, adapted)',
      )));
      const credits = node('p', 'reference-source-credits');
      for (const [label, url] of [
        ['Kentei facts · mimneko/kanji-data · CC0', 'https://github.com/mimneko/kanji-data'],
        ['Dictionary metadata · EDRDG', 'https://www.edrdg.org/'],
        ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
      ]) {
        const link = node('a', null, label);
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        credits.append(link, document.createTextNode(' '));
      }
      body.append(credits);
      details.append(body);
      return details;
    }

    function navigation() {
      const nav = node('nav', 'reference-navigation');
      nav.setAttribute('aria-label', tx('参考書庫の移動', 'Reference navigation'));
      nav.append(button('reference-back', getReturnLabel?.() || (state.collectionId
        ? tx('← 参考書庫', '← Library')
        : tx('← 本棚', '← Bookshelf')), onExit, 'reference-text-button'));
      const others = node('div', 'reference-other-rooms');
      others.append(
        button('reference-global-search', tx('辞書で検索 →', 'Dictionary search →'), () => onSearch(state.query), 'reference-text-button'),
        button('reference-study', tx('My Study →', 'My Study →'), onStudy, 'reference-text-button'),
        button('reference-mock', tx('JLPT の練習 →', 'JLPT practice →'), onMock, 'reference-text-button'),
      );
      nav.append(others);
      return nav;
    }

    function levelCard(collection, index, taken) {
      const card = button(`reference-collection-${index}`, null, () => openCollection(collection, card), 'reference-level');
      card.dataset.referenceCollection = collection.id;
      card.dataset.count = String(collection.count);
      if (collection.level === 'unknown') card.classList.add('reference-level-unknown');
      // the level's own colour (shared with the JLPT room): N5 green → N1 crimson
      if (/^N[1-5]$/u.test(collection.level)) card.dataset.level = collection.level;
      const name = levelName(collection.level);
      const heading = node('span', 'reference-level-name', name);
      const count = node('span', 'reference-level-count', number(collection.count));
      count.append(node('span', 'reference-count-unit', collection.kind === 'kanji' ? tx('件', 'kanji') : tx('語', 'words')));
      const saved = inStudy(collection, taken);
      card.dataset.studyCount = String(saved);
      card.append(
        heading,
        count,
        node('span', 'reference-level-study', tx(`My Study に登録 ${number(saved)}`, `${number(saved)} in My Study`)),
        node('span', 'reference-level-arrow', '›'),
      );
      card.setAttribute('aria-label', `${collectionName(collection)}; ${number(collection.count)} ${collection.kind === 'kanji' ? tx('件', 'kanji') : tx('語', 'words')}; ${number(saved)} ${tx('My Study に登録', 'in My Study')}`);
      return card;
    }

    function overview(root) {
      const head = node('header', 'reference-heading');
      head.append(node('p', 'reference-eyebrow', tx('参考書庫', 'REFERENCE')));
      const title = node('h1', 'reference-title', roomName?.() ?? tx('JLPT と 漢検の参考書庫', 'Reference library'));
      title.id = 'reference-title';
      title.tabIndex = -1;
      head.append(title, node('p', 'reference-intro', tx(
        '級を選んで、語彙と漢字を探せます。項目を開くと、読み方・意味・使い方がわかります。',
        'Choose a level to explore Japanese words and kanji. Open an entry for its reading, meaning and connections.',
      )));
      root.append(head);
      const taken = studySet();
      const jlpt = node('section', 'reference-family');
      jlpt.setAttribute('aria-labelledby', 'reference-jlpt-heading');
      const jlptHead = node('div', 'reference-family-heading');
      const heading = node('h2', null, 'JLPT');
      heading.id = 'reference-jlpt-heading';
      jlptHead.append(heading, node('span', 'reference-family-note', tx('N5 基礎 → N1 上級', 'N5 basics → N1 advanced')));
      jlpt.append(jlptHead, jlptExplainer());
      const tabs = node('div', 'reference-tabs');
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', tx('JLPT の資料', 'JLPT collection type'));
      for (const [kind, id, label] of [
        ['word', 'vocabulary', tx('語彙', 'Vocabulary')],
        ['kanji', 'kanji', tx('漢字', 'Kanji')],
      ]) {
        const tab = button(`reference-tab-${id}`, label, () => {
          state.jlptKind = kind;
          onChange();
          focus(`reference-tab-${id}`);
        }, 'reference-tab');
        tab.setAttribute('aria-pressed', String(state.jlptKind === kind));
        tabs.append(tab);
      }
      jlpt.append(tabs);
      const grid = node('div', 'reference-level-grid reference-jlpt-grid');
      const family = state.jlptKind === 'kanji' ? 'jlpt-kanji' : 'jlpt';
      // a level with nothing in it has no list to open; a line says so instead
      const empty = [];
      collections.forEach((collection, index) => {
        if (collection.family !== family) return;
        if (collection.count) grid.append(levelCard(collection, index, taken));
        else if (collection.level !== 'unknown') empty.push(levelName(collection.level));
      });
      jlpt.append(grid);
      if (empty.length) jlpt.append(node('p', 'reference-footnote', state.jlptKind === 'kanji'
        ? tx(`辞書で ${empty.join('・')} とされている漢字はありません。`, `Our dictionaries give no kanji the level ${empty.join(' or ')}.`)
        : tx(`辞書で ${empty.join('・')} とされている語はありません。`, `Our dictionaries give no word the level ${empty.join(' or ')}.`)));
      jlpt.append(node('p', 'reference-footnote', tx(
        '辞書についている級の目安です。試験にはここにない語や漢字も出ます。',
        'These groups follow the level labels in our dictionaries. The exam may include other words and kanji.',
      )));
      root.append(jlpt);

      const kanken = node('section', 'reference-family');
      kanken.setAttribute('aria-labelledby', 'reference-kanken-heading');
      const kankenHead = node('div', 'reference-family-heading');
      const kankenTitle = node('h2', null, tx('漢検', 'Kanji Kentei'));
      kankenTitle.id = 'reference-kanken-heading';
      kankenHead.append(kankenTitle, node('span', 'reference-family-note', tx('10級から1級へ', 'Explore from introductory to advanced')));
      kanken.append(kankenHead, kankenExplainer(), node('p', 'reference-footnote', tx(
        `級で探せる漢字は ${number(catalog.stats.families.kanken.uniqueLabelled)} 件。古い字体や表示できない字も含みます。試験に出る字をすべて収めているとは限りません。`,
        `${number(catalog.stats.families.kanken.uniqueLabelled)} kanji, grouped by Kanji Kentei level. A few are old or variant forms. The exam may include characters not listed here.`,
      )));
      const grades = node('div', 'reference-level-grid reference-kanken-grid');
      collections.forEach((collection, index) => {
        if (collection.family === 'kanken' && collection.count) grades.append(levelCard(collection, index, taken));
      });
      kanken.append(grades);
      root.append(kanken, node('p', 'reference-quiet-note', tx(
        '覚えるときは、項目のページから。',
        'Memorize from an entry’s own page.',
      )), provenance());
    }

    function queryCollection(collection) {
      const core = global.BunkiReferenceCore;
      let ordered = collection;
      if (state.sort === 'headword') {
        if (!headwordOrder.has(collection.id)) {
          headwordOrder.set(collection.id, {
            ...collection,
            entries: [...collection.entries].sort((a, b) =>
              a.text < b.text ? -1 : a.text > b.text ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
          });
        }
        ordered = headwordOrder.get(collection.id);
      }
      const result = core.search(ordered, state.query, {
        page: state.page,
        pageSize: PAGE_SIZE,
      });
      return { ...result, totalPages: Math.max(1, result.pageCount) };
    }

    function refreshResults({ moveFocus = false } = {}) {
      const collection = current();
      const old = document.getElementById('reference-results');
      if (!collection || !old) return;
      old.replaceWith(results(collection));
      const clear = document.getElementById('reference-search-clear');
      if (clear) clear.disabled = !state.query;
      if (moveFocus) {
        document.getElementById('reference-results-count')?.scrollIntoView({ block: 'start' });
        focus('reference-results-count');
      }
    }

    function changePage(page) {
      state.page = page;
      refreshResults({ moveFocus: true });
      state.scroll = window.scrollY;
    }

    function clearSearch() {
      state.query = '';
      state.page = 1;
      const input = document.getElementById('reference-search');
      if (input) input.value = '';
      refreshResults();
      focus('reference-search');
    }

    function pager(result, bottom = false) {
      const nav = node('nav', 'reference-pagination');
      nav.setAttribute('aria-label', bottom ? tx('下部のページ移動', 'Bottom pagination') : tx('ページ移動', 'Pagination'));
      const prefix = bottom ? 'reference-bottom' : 'reference-page';
      const controls = node('div', 'reference-page-controls');
      for (const [id, label, page, disabled] of [
        ['first', tx('最初', 'First'), 1, result.page <= 1],
        ['prev', tx('← 前', '← Previous'), result.page - 1, result.page <= 1],
        ['next', tx('次 →', 'Next →'), result.page + 1, result.page >= result.totalPages],
        ['last', tx('最後', 'Last'), result.totalPages, result.page >= result.totalPages],
      ]) {
        const control = button(`${prefix}-${id}`, label, () => changePage(page));
        control.disabled = !result.total || disabled;
        controls.append(control);
      }
      nav.append(controls);
      if (bottom) {
        nav.append(node('span', 'reference-page-label', tx(
          `${number(result.page)} / ${number(result.totalPages)} ページ`,
          `Page ${number(result.page)} of ${number(result.totalPages)}`,
        )));
      } else {
        const form = node('form', 'reference-jump');
        const label = node('label', null, tx('ページ', 'Page'));
        label.htmlFor = 'reference-page-jump';
        const input = node('input');
        input.id = 'reference-page-jump';
        input.type = 'number';
        input.inputMode = 'numeric';
        input.min = '1';
        input.max = String(result.totalPages);
        input.step = '1';
        input.value = String(result.page);
        input.disabled = !result.total;
        input.required = true;
        const go = button('reference-page-go', tx('移動', 'Go'), () => {});
        go.type = 'submit';
        go.disabled = !result.total;
        form.append(label, input, node('span', null, `/ ${number(result.totalPages)}`), go);
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          if (!form.reportValidity()) return;
          changePage(Number(input.value));
        });
        nav.append(form);
      }
      return nav;
    }

    function results(collection) {
      const result = queryCollection(collection);
      state.page = result.page;
      const wrap = node('div');
      wrap.id = 'reference-results';
      const count = node('p', 'reference-results-count', result.total
        ? tx(
          `${number(result.start)}–${number(result.end)} / ${number(result.total)} 件${state.query ? `（全 ${number(collection.count)} 件から検索）` : ''}`,
          `${number(result.start)}–${number(result.end)} of ${number(result.total)}${state.query ? ` matches · ${number(collection.count)} in this collection` : ''}`,
        )
        : tx(`0 件 / 全 ${number(collection.count)} 件`, `0 matches · ${number(collection.count)} entries in this collection`));
      count.id = 'reference-results-count';
      count.tabIndex = -1;
      count.setAttribute('role', 'status');
      count.setAttribute('aria-live', 'polite');
      count.dataset.total = String(result.total);
      count.dataset.page = String(result.page);
      count.dataset.totalPages = String(result.totalPages);
      const resultHead = node('div', 'reference-results-header');
      const sortGroup = node('div', 'reference-sort-group');
      const sortLabel = node('label', 'reference-field-label', tx('順序', 'Sort'));
      sortLabel.htmlFor = 'reference-sort';
      const sort = node('select');
      sort.id = 'reference-sort';
      for (const [value, label] of [['reading', tx('読み', 'Reading')], ['headword', tx('見出し', 'Headword')]]) {
        const option = node('option', null, label);
        option.value = value;
        sort.append(option);
      }
      sort.value = state.sort;
      sort.addEventListener('change', () => {
        state.sort = sort.value;
        state.page = 1;
        refreshResults();
        focus('reference-sort');
      });
      sortGroup.append(sortLabel, sort);
      resultHead.append(count, sortGroup);
      wrap.append(resultHead, pager(result));
      const list = node('div', 'reference-list');
      list.id = 'reference-list';
      list.setAttribute('role', 'list');
      list.setAttribute('aria-label', collectionName(collection));
      const taken = studySet();
      result.entries.forEach((entry, index) => {
        const type = entryType(entry, collection);
        const item = node('div', 'reference-list-item');
        item.setAttribute('role', 'listitem');
        const row = button(`reference-entry-${encodeURIComponent(collection.id)}-${encodeURIComponent(entry.key ?? entry.id)}`, null, () => {
          state.scroll = window.scrollY;
          onOpen({ ...entry, type }, row);
        }, 'reference-entry');
        row.dataset.entryId = entry.id;
        row.dataset.referenceKey = entry.key ?? entry.id;
        row.dataset.entryType = type;
        row.append(node('span', 'reference-entry-number', number(result.start + index)));
        const content = node('span', 'reference-entry-content');
        const caption = type === 'word' && wordCaption?.(entry);
        const head = node('span', 'reference-entry-headword', entry.missingGlyph
          ? tx(`字形未収録 (${entry.id})`, `Glyph not supplied (${entry.id})`) : caption?.first || entry.text || entry.id);
        if (caption?.other) head.append(node('span', 'headword-alt', '／' + caption.other));
        content.append(
          head,
          readingCell(caption || entry),
          node('span', 'reference-entry-meaning', (entry.completeMeanings || entry.meanings)?.length
            ? (entry.completeMeanings || entry.meanings).join('; ')
            : tx('意味未収録', 'Meaning not supplied')),
        );
        if (entry.conflicts?.[collection.family] || (entry.conflict && !entry.conflicts)) {
          content.append(node('span', 'reference-entry-source', `${tx('級タグに相違', 'Level tags differ')} · ${(entry.levelSources || []).filter((source) => !source.family || source.family === collection.family).map((source) => `${source.source}: ${source.level}`).join(' · ')}`));
        }
        if (isInStudy(entry, taken)) {
          content.append(node('span', 'reference-entry-saved', tx('My Study に登録', 'In My Study')));
        }
        const arrow = node('span', 'reference-entry-arrow', '›');
        arrow.setAttribute('aria-hidden', 'true');
        row.append(content, arrow);
        item.append(row);
        list.append(item);
      });
      if (!result.total) {
        const empty = node('div', 'reference-empty');
        empty.append(
          node('h2', null, state.query ? tx('一致する項目がありません', 'No matching entries') : tx('この区分に収録はありません', 'Nothing in this group yet')),
        );
        if (state.query) {
          empty.append(node('p', null, tx(
            'この区分の全件を検索しました。字・かな・英語の意味で、別の語をお試しください。',
            'Searched the entire collection. Try another headword, kana reading, or English meaning.',
          )));
          empty.append(button('reference-empty-clear', tx('検索をクリア', 'Clear search'), clearSearch));
          empty.append(button('reference-empty-global-search', tx('辞書全体で検索 →', 'Search the whole dictionary →'), () => onSearch(state.query)));
        }
        list.append(empty);
      }
      wrap.append(list);
      if (result.entries.length) wrap.append(pager(result, true));
      return wrap;
    }

    function collectionView(root, collection) {
      const head = node('header', 'reference-heading');
      const title = node('h1', 'reference-title', collectionName(collection));
      title.id = 'reference-title';
      title.tabIndex = -1;
      const saved = inStudy(collection, studySet());
      head.append(title, node('p', 'reference-collection-meta', tx(
        `${number(collection.count)} 件収録 · My Study に登録 ${number(saved)}`,
        `${number(collection.count)} ${collection.kind === 'kanji' ? 'kanji' : 'words'} · ${number(saved)} in My Study`,
      )));
      head.append(honest('guide'));
      root.append(head);
      const toolbar = node('div', 'reference-toolbar');
      const searchGroup = node('div', 'reference-search-group');
      const searchLabel = node('label', 'reference-field-label', tx('この区分の全件を検索', 'Search this entire collection'));
      searchLabel.htmlFor = 'reference-search';
      const searchLine = node('div', 'reference-search-line');
      const search = node('input');
      search.id = 'reference-search';
      search.type = 'search';
      search.placeholder = tx('字・かな・英語の意味', 'Headword, kana, or English meaning');
      search.autocomplete = 'off';
      search.spellcheck = false;
      search.value = state.query;
      search.setAttribute('aria-controls', 'reference-results');
      search.addEventListener('input', (event) => {
        state.query = search.value;
        state.page = 1;
        if (!event.isComposing) refreshResults();
      });
      search.addEventListener('compositionend', () => {
        state.query = search.value;
        state.page = 1;
        refreshResults();
      });
      const clear = button('reference-search-clear', tx('クリア', 'Clear'), clearSearch);
      clear.disabled = !state.query;
      searchLine.append(search, clear);
      searchGroup.append(searchLabel, searchLine);
      toolbar.append(searchGroup);
      root.append(toolbar, results(collection), node('p', 'reference-search-hint', tx(
        `${PAGE_SIZE} 件ずつ表示。詳しい語釈は各項目へ。「覚える」は学習用データがある項目で使えます。`,
        `${PAGE_SIZE} per page. Open one for its details; some also have a Memorize button.`,
      )), collection.family === 'kanken' ? kankenExplainer() : jlptExplainer(), provenance());
    }

    return {
      state,
      back,
      entry: (type, key) => {
        const exact = entriesByKey.get(`${type}:${key}`);
        if (exact) return exact;
        const matches = entriesByPrinted.get(`${type}:${key}`);
        return matches?.size === 1 ? matches.values().next().value : null;
      },
      locationName: () => current() ? collectionName(current()) : (roomName?.() ?? tx('参考書庫', 'Reference library')),
      open(id) {
        const collection = collections.find((item) => item.id === id);
        if (!collection) return false;
        state.collectionId = id;
        state.query = '';
        state.page = 1;
        state.scroll = 0;
        onChange();
        window.scrollTo(0, 0);
        focus('reference-title');
        return true;
      },
      reset() {
        state.collectionId = null;
        state.query = '';
        state.page = 1;
        state.scroll = 0;
        state.overviewScroll = 0;
        state.overviewFocus = null;
      },
      keepScroll() {
        state.scroll = window.scrollY;
      },
      returnScroll() {
        window.scrollTo(0, state.scroll);
      },
      render(main) {
        const root = node('div', 'reference-library');
        root.id = 'reference-library';
        root.dataset.view = current() ? 'collection' : 'overview';
        root.append(navigation());
        if (current()) collectionView(root, current());
        else overview(root);
        main.append(root);
      },
    };
  }

  global.BunkiReferenceUI = Object.freeze({ create });
})(window);
