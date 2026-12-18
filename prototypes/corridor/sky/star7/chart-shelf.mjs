// The chart shelf: a reusable, bilingual dialog for browsing the eight regions
// and searching the night index. It reads the index and never records a visit;
// opening a family, kanji or word is left to the caller's choose().

const isText = s => typeof s === 'string' && s.trim() !== '';

// Browsing is a projection of the verified index. Its numbering, direct
// search, visit records and history remain those of the entire sky.
export function chartAtLevel(index, band, levelOf) {
  if (!band) return index;
  const families = new Map(), characters = new Map();
  for (const [ci, family] of index.families) {
    const members = [];
    for (const k of family.members) {
      const member = index.character(k);
      if (member?.ci !== ci) continue;
      const words = member.words.filter(wi => levelOf(wi) === band);
      if (!words.length) continue;
      characters.set(k, { ...member, words });
      members.push(k);
    }
    if (members.length) families.set(ci, { ...family, members });
  }
  const regions = index.regions.map(r => ({ ...r, families: r.families.filter(ci => families.has(ci)) }));
  const ids = region => regions.find(r => r.i === region)?.families || [];
  const next = region => ids(region).find(ci => !index.seen(ci)) ?? null;
  const count = region => {
    let total = 0;
    for (const ci of region === undefined ? families.keys() : ids(region)) if (index.seen(ci)) total++;
    return total;
  };
  return { ...index, families, regions, character: k => characters.get(k) ?? null, next, count };
}

// A region seal names a place. It is not evidence that the next family
// contains that character. Prefer the actual point of departure, then a
// family bearing the seal. This is a reading order, never a new position,
// relation, visit or grade. Both the preview and the open shelf use it.
export function chartLandmarks(index, letter, origin = () => null) {
  const families = new Map(), gates = new Map();
  for (const r of index.regions) gates.set(r.i, r.mark);
  for (const [ci, family] of index.families) {
    const { members, sign } = family;
    const at = members.findIndex(k => letter(k) === sign);
    families.set(ci, at > 0 ? { ...family,
      members: [members[at], ...members.slice(0, at), ...members.slice(at + 1)] } : family);
  }
  const seals = new Map();
  for (const [ci, f] of families) if (f.sign === gates.get(f.region) && !seals.has(f.region))
    seals.set(f.region, ci);
  const next = region => {
    const ci = origin();
    if (families.get(ci)?.region === region && !index.seen(ci)) return ci;
    const gate = seals.get(region);
    return gate !== undefined && !index.seen(gate) ? gate : index.next(region);
  };
  return { ...index, families, next };
}

export function makeChartShelf(root, { index, ja, choose, pages = false, browse = () => index, exampleFor, ui, picker, home } = {}) {
  const doc = root?.ownerDocument;
  const familyMap = index?.families;
  const regions = Array.isArray(index?.regions) ? index.regions.filter(r => r && Number.isInteger(r.i)) : [];
  const words = (ja ? {
    title: '星図',
    close: '星図を閉じる',
    find: '漢字・言葉・読みで探す',
    hint: '漢字・言葉・読み',
    regions: '八つの領域',
    recent: '最近の仲間',
    results: '漢字・言葉',
    kanji: '漢字',
    word: '言葉',
    reading: reading => `読み ${reading}`,
    empty: '一致する漢字や言葉はありません。別の書き方や読みでお試しください。',
    explored: (seen, total) => `この訪問で ${seen}/${total} 探索済み`,
  } : {
    title: 'Star chart',
    close: 'Close star chart',
    find: 'Find a kanji or word by spelling or reading',
    hint: 'Kanji, word or reading',
    regions: 'Regions',
    recent: 'Recent families',
    results: 'Kanji and words',
    kanji: 'Kanji',
    word: 'Word',
    reading: reading => `Word · ${reading}`,
    empty: 'No kanji or word matches. Try another spelling or reading.',
    explored: (seen, total) => `${seen} of ${total} explored this visit`,
  });

  let destroyed = false;
  let renderToken = 0;
  let currentRegion = regions[0]?.i ?? 0;
  let invoker = null;
  let family = null;
  // Only the still chart has a local level picker and a river of its own.
  const pageSize = 36;
  let river = null, riverButton = null, riverOpen = false, riverLimit = pageSize;
  const links = new WeakMap();
  let markButtons = new Map();
  const markHandlers = new Map();

  const node = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) {
      el.className = className;
      el.setAttribute('class', className);
    }
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const attr = (el, key, value) => el.setAttribute(key, String(value));
  const textOf = (record, key) => {
    const value = record?.[key];
    return isText(value) ? value : '';
  };
  const localized = (record, jaKey, enKey) => {
    const first = ja ? textOf(record, jaKey) : textOf(record, enKey);
    return first || (ja ? textOf(record, enKey) : textOf(record, jaKey));
  };
  // A recent visit can be outside the active grade and is still a real
  // destination. Only the current region's browsing rows are constrained.
  const familyAt = ci => browse()?.families?.get?.(ci) ?? familyMap?.get?.(ci) ?? null;

  // The still home is a section under the normal navigation, never a modal.
  const dialog = node(home ? 'section' : 'dialog', 'nc-sheet');
  const visible = () => home ? !destroyed : dialog.open === true;
  attr(dialog, 'aria-label', words.title);
  const panel = node('div', 'nc-panel');
  const head = node('header', 'nc-head');
  const title = node('h2', '', words.title);
  const levelName = home ? node('span', 'nc-level') : null;
  if (home) title.append(levelName);
  const closeButton = node('button', 'nc-close', '×');
  attr(closeButton, 'type', 'button');
  attr(closeButton, 'aria-label', words.close);
  if (home) {
    const wall = node('button', 'nc-wall', ja ? '漢字一覧' : 'Kanji Wall');
    attr(wall, 'type', 'button');
    wall.addEventListener('click', () => { if (visible()) home.wall(wall); });
    closeButton.textContent = ja ? '言葉の空へ' : 'Drift';
    attr(closeButton, 'aria-label', ja ? '言葉の空へ戻る' : 'Return to Drift');
    head.append(title, wall, closeButton);
  } else if (pages && picker) head.append(title, picker, closeButton);
  else head.append(title, closeButton);

  const find = node('div', 'nc-find');
  const query = node('input', 'nc-query');
  attr(query, 'type', 'search');
  attr(query, 'aria-label', words.find);
  attr(query, 'placeholder', home ? (ja ? '言葉を探す' : 'Search') : words.hint);
  attr(query, 'autocomplete', 'off');
  find.append(query);

  const nav = node('nav', 'nc-regions');
  attr(nav, 'aria-label', words.regions);
  regions.forEach(region => {
    const mark = node('button', 'nc-mark', textOf(region, 'mark') || String(region.i));
    attr(mark, 'type', 'button');
    const name = localized(region, 'ja', 'en');
    attr(mark, 'aria-label', name ? `${textOf(region, 'mark') || region.i} — ${name}` : String(textOf(region, 'mark') || region.i));
    attr(mark, 'aria-pressed', 'false');
    const onMark = () => {
      if (destroyed) return;
      if (!pages) preview = null;
      currentRegion = region.i;
      riverOpen = false;
      browseOrder = null;
      family = null;
      query.value = '';
      render();
      revealRegion();
    };
    mark.addEventListener('click', onMark);
    markHandlers.set(region.i, onMark);
    markButtons.set(region.i, mark);
    nav.append(mark);
  });

  // The new suggestion belongs to the next choice of region. Back must
  // return to the exact row, including a family from Recent.
  let browseOrder = null;
  // In the still sky a single scrolling surface owns both the arrival
  // and the map. Never crop an alphabet of eight regions into a second,
  // partially visible scrolling window. The marks stay mounted when
  // choosing another region, so keyboard focus stays with the learner.
  const port = node('div', 'nc-list');
  const landing = home ? node('div', 'nc-landing') : null;
  const list = home ? node('div', 'nc-entries') : port;
  const progress = home ? node('div','nc-survey') : null;
  const targets = () => landing
    ? [...landing.children, ...list.children] : Array.from(list.children);
  attr(port, 'aria-live', home ? 'off' : 'polite');
  attr(port, 'aria-label', words.results);
  if (home) {
    panel.append(head, find, port);
    port.append(landing, nav, progress, list);
  } else panel.append(head, find, nav, list);
  dialog.append(panel);
  root.appendChild(dialog);
  const safeSeen = ci => {
    try {
      return typeof index?.seen === 'function' && !!index.seen(ci);
    } catch {
      return false;
    }
  };
  const safeNext = region => {
    try {
      const ci = browse()?.next?.(region.i);
      return Number.isInteger(ci) ? ci : null;
    } catch {
      return null;
    }
  };
  const safeRecent = () => {
    try {
      const recent = typeof index?.recent === 'function' ? index.recent() : null;
      return Array.isArray(recent) ? recent : [];
    } catch {
      return [];
    }
  };

  function regionFamilies(region) {
    const projected = browse()?.families;
    const seen = new Set();
    const ids = [];
    const add = ci => {
      if (!Number.isInteger(ci) || seen.has(ci)) return;
      const family = familyAt(ci);
      if (!family) return;
      const listed = Array.isArray(region.families) && region.families.includes(ci);
      if (!listed && family.region !== region.i) return;
      seen.add(ci);
      ids.push(ci);
    };
    add(safeNext(region));
    if (Array.isArray(region.families)) region.families.forEach(add);
    if (typeof projected?.values === 'function') {
      for (const family of projected.values()) {
        if (family?.region === region.i) add(Number.isInteger(family.ci) ? family.ci : family.id);
      }
    }
    return ids;
  }

  function familyGlyphs(family) {
    const seen = new Set();
    const glyphs = [];
    const members = Array.isArray(family?.members) ? family.members : [];
    for (const k of members) {
      let text = '';
      try {
        text = textOf(typeof index?.character === 'function' ? index.character(k) : null, 'text');
      } catch {
        text = '';
      }
      if (text && !seen.has(text)) {
        seen.add(text);
        glyphs.push(text);
      }
    }
    return glyphs;
  }

  function regionTitle(region, total) {
    let seen = 0;
    try {
      const count = browse()?.count?.(region.i) ?? 0;
      seen = Number.isFinite(count) ? Math.max(0, Math.min(total, count)) : 0;
    } catch {
      seen = 0;
    }
    const heading = [textOf(region, 'mark'), localized(region, 'ja', 'en')].filter(Boolean).join(' · ');
    const name = heading || textOf(region, 'mark') || region.i;
    if (progress) {
      progress.textContent = words.explored(seen,total);
      return name;
    }
    return `${name} — ${words.explored(seen, total)}`;
  }

  function addHeading(text, group = list) {
    const heading = node('h3', '', text);
    group.append(heading);
  }

  function addFamily(ci, token, shown = '') {
    const family = familyAt(ci);
    if (!family) return;
    const glyphs = familyGlyphs(family);
    const row = node('button', 'nc-row');
    attr(row, 'type', 'button');
    if (safeSeen(ci)) {
      row.dataset.seen = 'true';
      attr(row, 'data-seen', 'true');
    }
    const glyph = node('span', 'nc-glyph', textOf(family, 'sign') || glyphs[0] || '');
    const name = localized(family, 'ja', 'en') || textOf(family, 'sign') || '';
    // Let the row show an actual word that opens on the next page.
    // Its seal names the family and need not be the character in this word.
    const sample = home?.guide(ci, shown);
    const mini = node('span', 'nc-mini', sample ? '' :
      glyphs.length ? `${name} · ${glyphs.slice(0, 3).join(' ')}` : name);
    if (sample) {
      const example = node('span', 'nc-sample');
      example.lang = 'ja';
      // A family gloss beside a word looks like its translation. Show
      // only the shared letter, leaving the name on the family page.
      const letter = index.character(sample.letter).text;
      for (const ch of sample.text) example.append(node('span', ch === letter ? 'nc-shared' : '', ch));
      mini.append(example);
      attr(row, 'aria-label', ja
        ? `${glyph.textContent}の仲間、${glyphs.length}字。例、${sample.text}の${letter}`
        : `${glyph.textContent} family, ${glyphs.length} kanji. ${letter} in ${sample.text}`);
    }
    row.append(glyph, mini);
    links.set(row, 'family:' + ci);
    if (sample) {
      const count = node('span', 'nc-tally', glyphs.length + '字');
      attr(count, 'aria-label', ja ? count.textContent : glyphs.length + ' kanji');
      row.append(count);
    } else if (glyphs.length > 3) {
      row.append(node('span', 'nc-tally', `+${glyphs.length - 3}`));
    }
    row.addEventListener('click', () => {
      if (destroyed || !visible() || token !== renderToken || row.isConnected === false) return;
      activate('family', ci, sample && shown ? { shown } : undefined);
    });
    list.append(row);
  }

  // The region seal and the shared kanji are different things. Carry the
  // actual underlined character, spelling and reading across the threshold.
  function addExample(region, ci, token) {
    if (pages || !invoker || !exampleFor || safeNext(region) !== ci) return;
    const family = familyAt(ci);
    if (family?.region !== region.i) return;
    const offer = exampleFor(family);
    if (!offer) return;
    const { word, member } = offer;
    const at = word.text.indexOf(member.text);
    const button = node('button', 'nc-offer');
    attr(button, 'type', 'button');
    attr(button, 'aria-label', ja ? '「' + word.text + '」（' + word.reading + '）を開く'
      : 'Open word ' + word.text + ' · ' + word.reading);
    const ink = node('span', 'nc-offer-ink');
    ink.lang = 'ja';
    const term = node('span', 'nc-offer-term');
    term.append(word.text.slice(0, at), node('span', 'nc-offer-member', member.text),
      word.text.slice(at + member.text.length));
    ink.append(term, node('span', 'nc-offer-reading', word.reading));
    const arrow = node('span', 'nc-offer-arrow', '→');
    attr(arrow, 'aria-hidden', 'true');
    button.append(ink, arrow);
    links.set(button, 'example:' + ci + ':' + member.id + ':' + word.id);
    button.addEventListener('click', () => {
      if (destroyed || !dialog.open || token !== renderToken || button.isConnected === false
        || isText(query.value) || region.i !== currentRegion || safeNext(region) !== ci
        || exampleFor(familyAt(ci)) !== offer) return;
      const route = { letter: member.id };
      // A clipped or wrapped term has no single visible centre to fly from.
      const box = term.getBoundingClientRect?.(), host = ui?.getBoundingClientRect?.();
      const port = list.getBoundingClientRect?.();
      const edge = list.firstElementChild?.getBoundingClientRect?.()?.bottom ?? -Infinity;
      const size = parseFloat(doc.defaultView?.getComputedStyle?.(term)?.fontSize);
      if (box?.width > 0 && box.height > 0 && size > 0 && box.height < 1.6 * size && host && port
          && box.left >= Math.max(host.left, port.left) && box.right <= Math.min(host.right, port.right)
          && box.top >= Math.max(edge, port.top, host.top) && box.bottom <= Math.min(port.bottom, host.bottom)) {
        route.from = { x: box.left + box.width / 2 - host.left,
          y: box.top + box.height / 2 - host.top, size };
      }
      activate('word', word.id, route);
    });
    list.append(button);
  }

  function renderBrowse() {
    const source = browse();
    const available = source === index ? regions : source?.regions ?? regions;
    const region = available.find(r => r.i === currentRegion) || available[0];
    if (!region) return;
    currentRegion = region.i;
    const saved = pages && browseOrder?.region === region.i ? browseOrder : null;
    const ids = saved ? saved.ids : regionFamilies(region);
    addHeading(regionTitle(region, ids.length), landing || list);
    const leadWord = home ? addGuide(ids[0]) : '';
    ids.forEach((ci, position) => {
      addFamily(ci, renderToken, position ? '' : leadWord);
      if (!position) addExample(region, ci, renderToken);
    });

    const shown = new Set(ids);
    const recent = [];
    for (const ci of saved ? saved.recent : safeRecent()) {
      if (!Number.isInteger(ci) || shown.has(ci) || recent.includes(ci)) continue;
      if (familyAt(ci)) recent.push(ci);
    }
    if (pages && !saved) browseOrder = { region: region.i, ids, recent };
    if (recent.length) {
      addHeading(words.recent);
      recent.forEach(ci => addFamily(ci, renderToken));
    }
  }

  function searchRecord(record) {
    if (!record || (record.kind !== 'kanji' && record.kind !== 'word')) return null;
    let found = record;
    if (!isText(found.text)) {
      try {
        found = found.kind === 'kanji'
          ? (typeof index?.character === 'function' ? index.character(found.id) : null)
          : (typeof index?.word === 'function' ? index.word(found.id) : null);
      } catch {
        found = null;
      }
    }
    return found && (found.kind === 'kanji' || found.kind === 'word') ? found : null;
  }

  function addResult(record, token, guide = false) {
    const found = searchRecord(record);
    if (!found) return false;
    const id = found.id;
    if (found.kind === 'kanji' && !Number.isInteger(id)) return false;
    if (found.kind === 'word' && !Number.isInteger(id)) return false;
    const glyph = node('span', 'nc-glyph', textOf(found, 'text'));
    let miniText = found.kind === 'kanji' ? words.kanji : words.word;
    if (found.kind === 'word' && isText(found.reading)) miniText = guide ? found.reading : words.reading(found.reading);
    const row = node('button', 'nc-row');
    attr(row, 'type', 'button');
    row.append(glyph, node('span', 'nc-mini', miniText));
    links.set(row, found.kind + ':' + id);
    row.addEventListener('click', () => {
      if (destroyed || !visible() || token !== renderToken || row.isConnected === false) return;
      const route=found.kind==='word' && Number.isInteger(found.letter)
        ? { letter:found.letter } : undefined;
      activate(found.kind, id, route);
    });
    (guide && landing ? landing : list).append(row);
    if (guide) row.classList.add('nc-guide');
    return true;
  }

  function addGuide(ci, shown) {
    const hit = home.guide(ci, shown) || (shown && home.guide(ci));
    if (!hit || !addResult(hit, renderToken, true)) return '';
    return hit.text;
  }

  function addKana(hit, token) {
    const row = node(hit.available ? 'button' : 'div', 'nc-row nc-kana');
    const glyph = node('span', 'nc-glyph', hit.text);
    glyph.lang = 'ja';
    const detail = [hit.grade, hit.gloss, hit.available ? '' : ja ? '意味のみ' : 'Meaning only'].filter(Boolean);
    row.append(glyph, node('span', 'nc-mini', detail.join(' · ')));
    if (hit.available) {
      attr(row, 'type', 'button');
      links.set(row, 'kana:' + hit.id);
      row.addEventListener('click', () => {
        if (destroyed || !visible() || token !== renderToken || !row.isConnected) return;
        activate('kana', hit.id);
      });
    } else attr(row, 'aria-disabled', 'true');
    list.append(row);
  }

  function offerKana(source) {
    if (!pages || destroyed || river || !source) return;
    river = source;
    riverButton = node('button', 'nc-river-toggle', ja ? '仮名の川' : 'Kana river');
    attr(riverButton, 'type', 'button');
    attr(riverButton, 'aria-pressed', 'false');
    riverButton.addEventListener('click', () => {
      if (destroyed || !visible()) return;
      riverOpen = !riverOpen || isText(query.value);
      riverLimit = pageSize;
      family = browseOrder = null;
      query.value = '';
      render();
      port.scrollTop = 0;
    });
    find.append(riverButton);
    // A late optional load must not dislodge a focused search result.
    if (visible() && isText(query.value) && doc.activeElement === query) render();
  }

  function renderRiver() {
    const rows = river.browse(), token = renderToken;
    addHeading([riverButton.textContent, river.level, rows.length].filter(x => x !== '').join(' · '));
    if (!rows.length) {
      list.append(node('p', 'nc-empty', ja
        ? 'このレベルの仮名語はありません。検索では全レベルの言葉を探せます。'
        : 'No kana words at this level. Search covers all levels.'));
      return;
    }
    rows.slice(0, riverLimit).forEach(hit => addKana(hit, token));
    if (rows.length <= riverLimit) return;
    const more = node('button', 'nc-river-more', ja ? '続きを見る' : 'Show more');
    attr(more, 'type', 'button');
    more.addEventListener('click', () => {
      if (destroyed || !visible() || token !== renderToken) return;
      const start = riverLimit + 1, top = port.scrollTop;
      riverLimit += pageSize;
      render();
      port.scrollTop = top;
      const next = list.children[start];
      if (next?.tagName !== 'BUTTON' && next) next.tabIndex = -1;
      next?.focus();
    });
    list.append(more);
  }

  function renderSearch(value) {
    addHeading(words.results);
    let hits = [];
    try {
      hits = typeof index?.find === 'function' ? index.find(value) : [];
    } catch {
      hits = [];
    }
    const kana = river?.find(value) || [];
    let shown = kana.length;
    // A prefix may suggest a word, but must not bury an exact sheet or
    // a kanji found by its reading below a page of suggestions.
    for (const hit of kana) if (river.exact(hit, value)) addKana(hit, renderToken);
    if (Array.isArray(hits)) hits.forEach(record => {
      if (addResult(record, renderToken)) shown += 1;
    });
    for (const hit of kana) if (!river.exact(hit, value)) addKana(hit, renderToken);
    if (!shown) list.append(node('p', 'nc-empty', words.empty));
  }

  // The flat chart keeps the same shelf, query and selected row across an ordinary page visit.
  function remember(kind, id) {
    const top = port.scrollTop, x = nav.scrollLeft;
    return () => {
      const target = targets().find(el => links.get(el) === kind + ':' + id);
      (target || query).focus({ preventScroll: true });
      port.scrollTop = top;
      nav.scrollLeft = x;
    };
  }

  function leaveFamily() {
    const prior = family;
    family = null;
    render();
    prior.back();
  }

  function renderFamily() {
    const selected = familyAt(family.id);
    const back = node('button', 'nc-row nc-family-back', ja ? '← 仲間の一覧' : '← Families');
    attr(back, 'type', 'button');
    const token = renderToken;
    back.addEventListener('click', () => {
      if (!destroyed && token === renderToken && visible()) leaveFamily();
    });
    if (home) links.set(back, 'back:' + family.id);
    (landing || list).append(back);
    const name = localized(selected, 'ja', 'en') || selected.sign;
    addHeading(home && selected.sign && selected.sign !== name ? selected.sign + ' · ' + name : name,
      landing || list);
    if (home) addGuide(family.id, family.shown);
    for (const k of selected.members) {
      const ch = index.character(k);
      if (ch?.ci === family.id) addResult(ch, token);
    }
  }

  // This strip alone may need to move on a narrow phone. Back retains
  // the exact earlier scroll position instead of calling this routine.
  function revealRegion() {
    port.scrollTop = 0;
    if (!visible()) return;
    const mark = markButtons.get(currentRegion);
    const strip = nav.getBoundingClientRect?.(), seal = mark?.getBoundingClientRect?.();
    if (!strip?.width || !seal?.width) return;
    const shift = seal.left < strip.left ? seal.left - strip.left : Math.max(0, seal.right - strip.right);
    if (shift) nav.scrollLeft += shift;
  }

  function render() {
    if (destroyed) return;
    renderToken += 1;
    if (progress) progress.textContent = '';
    landing?.replaceChildren();
    list.replaceChildren();
    for (const [ci, mark] of markButtons) {
      attr(mark, 'aria-pressed', !riverOpen && ci === currentRegion ? 'true' : 'false');
    }
    if (riverButton) attr(riverButton, 'aria-pressed', riverOpen && !isText(query.value));
    if (home) levelName.textContent = home.label();
    if (pages) list.classList.toggle('nc-members', !!family);
    if (family) renderFamily();
    else if (isText(query.value)) renderSearch(query.value);
    else if (riverOpen) renderRiver();
    else renderBrowse();
  }

  function restoreFocus() {
    const target = invoker;
    invoker = null;
    if (target && target.isConnected !== false && typeof target.focus === 'function') target.focus();
  }

  function close() {
    if (destroyed) return;
    if (home) return home.exit();
    renderToken += 1;
    if (dialog.open) dialog.close();
    restoreFocus();
  }

  function activate(kind, id, route) {
    if (destroyed || !visible()) return;
    if (pages) {
      const back = remember(kind, id);
      if (kind === 'family') {
        family = { id, back, shown:route?.shown };
        render();
        port.scrollTop = 0;
        (landing || list).firstElementChild?.focus({ preventScroll: true });
        choose(kind, id);
        return;
      }
      if (home) {
        // The native sheet covers home. Its existing row remains the return target.
        choose(kind, id, () => { if (!destroyed) back(); }, { ...route, browse:!isText(query.value) });
        return;
      }
      close();
      choose(kind, id, from => {
        if (destroyed || dialog.open) return;
        invoker = from;
        render();
        dialog.showModal();
        back();
      }, route);
      return;
    }
    close();
    if (route) choose?.(kind, id, route);
    else choose?.(kind, id);
  }

  function show(regionIndex, from) {
    if (destroyed) return;
    if (!pages) preview = null;
    if (from) invoker = from;
    else if (!visible()) invoker = doc.activeElement || invoker;
    const requested = regions.find(r => r.i === regionIndex)
      || (Number.isInteger(regionIndex) ? regions[regionIndex] : null)
      || regions.find(r => r.i === currentRegion)
      || regions[0];
    if (requested) currentRegion = requested.i;
    riverOpen = false;
    browseOrder = null;
    family = null;
    query.value = '';
    render();
    if (!visible()) dialog.showModal();
    revealRegion();
  }

  const onInput = () => {
    preview = null;
    browseOrder = null;
    family = null;
    if (!destroyed) {
      render();
      port.scrollTop = 0;
    }
  };
  const onClick = event => {
    if (!destroyed && event?.target === dialog && dialog.open) close();
  };
  const onCancel = event => {
    if (destroyed) return;
    if (typeof event?.preventDefault === 'function') event.preventDefault();
    if (family) return leaveFamily();
    close();
  };
  const onKeydown = event => {
    if (destroyed || event?.isComposing || event?.keyCode === 229) return;
    if (event?.key === 'Escape' || event?.key === 'Esc') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (pages) event.stopPropagation?.();
      if (family) return leaveFamily();
      close();
    }
  };
  const stop = event => {
    if (typeof event?.stopPropagation === 'function') event.stopPropagation();
  };
  const onCloseEvent = () => {
    if (destroyed || dialog.open) return; // A queued close can arrive after reopening.
    renderToken += 1;
    restoreFocus();
  };

  query.addEventListener('input', onInput);
  closeButton.addEventListener('click', close);
  dialog.addEventListener('click', onClick);
  dialog.addEventListener('cancel', onCancel);
  dialog.addEventListener('keydown', onKeydown);
  dialog.addEventListener('close', onCloseEvent);
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'].forEach(type => {
    dialog.addEventListener(type, stop);
    panel.addEventListener(type, stop);
  });

  render();

  let preview = null;
  return {
    dialog,
    show,
    close,
    offerKana,
    refresh(state) {
      if (pages && (picker || home)) {
        if (home) levelName.textContent = home.label();
        if (!visible() || isText(query.value)) return;
        if (home && state?.preview && !preview) {
          preview = { value:state.value, family, browseOrder, riverLimit, top:port.scrollTop, region:currentRegion,
            riverOpen, focus:links.get(doc.activeElement) };
        }
        const old = preview;
        if (home && !state?.preview) preview = null;
        const same = old && old.region === currentRegion && old.riverOpen === riverOpen;
        const restore = same && !state?.preview && state?.value === old.value;
        if (same) family = old.family;
        if (family && !browse().families.has(family.id) && !restore) family = null;
        browseOrder = restore ? old.browseOrder : null;
        riverLimit = restore ? old.riverLimit : pageSize;
        render();
        port.scrollTop = restore ? old.top : 0;
        // A canceled preview can have disconnected the selected row. Never
        // take focus from the level rail, a search input or a newer room.
        if (restore && old.focus && (!doc.activeElement?.isConnected || doc.activeElement === doc.body)) {
          targets().find(row => links.get(row) === old.focus)?.focus({ preventScroll:true });
        }
        return;
      }
      // Do not move a learner's explicit lookup or recently opened page.
      if (!dialog.open || family || isText(query.value)) return;
      // The mounted sky lives in a shadow root. Its document's active
      // element can be the host rather than the row about to be replaced.
      const active = dialog.getRootNode?.()?.activeElement || doc.activeElement;
      const held = preview && preview.anchor === active && preview.value === state?.value
        && preview.region === currentRegion ? preview : null;
      const key = held?.key || (active && list.contains?.(active) && links.get(active));
      const top = held?.top ?? port.scrollTop;
      preview = null;
      browseOrder = null;
      render();
      if (!key) return;
      const row = targets().find(item => links.get(item) === key);
      // Never let a keyboard release select the next row by position.
      const anchor = row || markButtons.get(currentRegion);
      if (row) port.scrollTop = top;
      anchor?.focus({ preventScroll: true });
      if (!row) revealRegion();
      if (anchor && state?.preview && state.level !== state.value) {
        preview = { anchor, key, top, value: state.value, region: currentRegion };
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      renderToken += 1;
      query.removeEventListener('input', onInput);
      closeButton.removeEventListener('click', close);
      dialog.removeEventListener('click', onClick);
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('keydown', onKeydown);
      dialog.removeEventListener('close', onCloseEvent);
      ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'].forEach(type => {
        dialog.removeEventListener(type, stop);
        panel.removeEventListener(type, stop);
      });
      for (const [ci, mark] of markButtons) {
        const onMark = markHandlers.get(ci);
        if (onMark) mark.removeEventListener('click', onMark);
      }
      markButtons = new Map();
      markHandlers.clear();
      if (dialog.open) {
        try {
          dialog.close();
        } catch {
          dialog.open = false;
        }
      }
      if (!home) restoreFocus();
      if (typeof dialog.remove === 'function') dialog.remove();
      invoker = null;
    },
  };
}
