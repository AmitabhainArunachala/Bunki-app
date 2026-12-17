// The chart shelf: a reusable, bilingual dialog for browsing the eight regions
// and searching the night index. It reads the index and never records a visit;
// opening a family, kanji or word is left to the caller's choose().

const isText = s => typeof s === 'string' && s.trim() !== '';

export function makeChartShelf(root, { index, ja, choose, pages = false } = {}) {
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
  const links = pages ? new WeakMap() : null;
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
  const familyAt = ci => (typeof familyMap?.get === 'function' ? familyMap.get(ci) : null);

  const dialog = node('dialog', 'nc-sheet');
  attr(dialog, 'aria-label', words.title);
  const panel = node('div', 'nc-panel');
  const head = node('header', 'nc-head');
  const title = node('h2', '', words.title);
  const closeButton = node('button', 'nc-close', '×');
  attr(closeButton, 'type', 'button');
  attr(closeButton, 'aria-label', words.close);
  head.append(title, closeButton);

  const find = node('div', 'nc-find');
  const query = node('input', 'nc-query');
  attr(query, 'type', 'search');
  attr(query, 'aria-label', words.find);
  attr(query, 'placeholder', words.hint);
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
      currentRegion = region.i;
      browseOrder = null;
      family = null;
      query.value = '';
      render();
    };
    mark.addEventListener('click', onMark);
    markHandlers.set(region.i, onMark);
    markButtons.set(region.i, mark);
    nav.append(mark);
  });

  // The new suggestion belongs to the next choice of region. Back must
  // return to the exact row, including a family from Recent.
  let browseOrder = null;
  const list = node('div', 'nc-list');
  attr(list, 'aria-live', 'polite');
  attr(list, 'aria-label', words.results);
  panel.append(head, find, nav, list);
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
      const ci = typeof index?.next === 'function' ? index.next(region.i) : null;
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
    if (typeof familyMap?.values === 'function') {
      for (const family of familyMap.values()) {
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
      const count = typeof index?.count === 'function' ? index.count(region.i) : 0;
      seen = Number.isFinite(count) ? Math.max(0, Math.min(total, count)) : 0;
    } catch {
      seen = 0;
    }
    const heading = [textOf(region, 'mark'), localized(region, 'ja', 'en')].filter(Boolean).join(' · ');
    return `${heading || textOf(region, 'mark') || region.i} — ${words.explored(seen, total)}`;
  }

  function addHeading(text) {
    const heading = node('h3', '', text);
    list.append(heading);
  }

  function addFamily(ci, token) {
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
    const mini = node('span', 'nc-mini', glyphs.length ? `${name} · ${glyphs.slice(0, 3).join(' ')}` : name);
    row.append(glyph, mini);
    links?.set(row, 'family:' + ci);
    if (glyphs.length > 3) {
      row.append(node('span', 'nc-tally', `+${glyphs.length - 3}`));
    }
    row.addEventListener('click', () => {
      if (destroyed || dialog.open !== true || token !== renderToken || row.isConnected === false) return;
      activate('family', ci);
    });
    list.append(row);
  }

  function renderBrowse() {
    const region = regions.find(r => r.i === currentRegion) || regions[0];
    if (!region) return;
    currentRegion = region.i;
    const saved = pages && browseOrder?.region === region.i ? browseOrder : null;
    const ids = saved ? saved.ids : regionFamilies(region);
    addHeading(regionTitle(region, ids.length));
    ids.forEach(ci => addFamily(ci, renderToken));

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

  function addResult(record, token) {
    const found = searchRecord(record);
    if (!found) return false;
    const id = found.id;
    if (found.kind === 'kanji' && !Number.isInteger(id)) return false;
    if (found.kind === 'word' && !Number.isInteger(id)) return false;
    const glyph = node('span', 'nc-glyph', textOf(found, 'text'));
    let miniText = found.kind === 'kanji' ? words.kanji : words.word;
    if (found.kind === 'word' && isText(found.reading)) miniText = words.reading(found.reading);
    const row = node('button', 'nc-row');
    attr(row, 'type', 'button');
    row.append(glyph, node('span', 'nc-mini', miniText));
    links?.set(row, found.kind + ':' + id);
    row.addEventListener('click', () => {
      if (destroyed || dialog.open !== true || token !== renderToken || row.isConnected === false) return;
      activate(found.kind, id);
    });
    list.append(row);
    return true;
  }

  function renderSearch(value) {
    addHeading(words.results);
    let hits = [];
    try {
      hits = typeof index?.find === 'function' ? index.find(value) : [];
    } catch {
      hits = [];
    }
    if (!Array.isArray(hits) || !hits.length) {
      list.append(node('p', 'nc-empty', words.empty));
      return;
    }
    let shown = 0;
    hits.forEach(record => {
      if (addResult(record, renderToken)) shown += 1;
    });
    if (!shown) list.append(node('p', 'nc-empty', words.empty));
  }

  // The flat chart keeps the same shelf, query and selected row across an ordinary page visit.
  function remember(kind, id) {
    const top = list.scrollTop, x = nav.scrollLeft;
    return () => {
      const target = Array.from(list.children).find(el => links.get(el) === kind + ':' + id);
      (target || query).focus({ preventScroll: true });
      list.scrollTop = top;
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
      if (!destroyed && token === renderToken && dialog.open) leaveFamily();
    });
    list.append(back);
    addHeading(localized(selected, 'ja', 'en') || selected.sign);
    for (const k of selected.members) {
      const ch = index.character(k);
      if (ch?.ci === family.id) addResult(ch, token);
    }
  }

  function render() {
    if (destroyed) return;
    renderToken += 1;
    list.replaceChildren();
    for (const [ci, mark] of markButtons) {
      attr(mark, 'aria-pressed', ci === currentRegion ? 'true' : 'false');
    }
    if (pages) list.classList.toggle('nc-members', !!family);
    if (family) renderFamily();
    else if (isText(query.value)) renderSearch(query.value);
    else renderBrowse();
  }

  function restoreFocus() {
    const target = invoker;
    invoker = null;
    if (target && target.isConnected !== false && typeof target.focus === 'function') target.focus();
  }

  function close() {
    if (destroyed) return;
    renderToken += 1;
    if (dialog.open) dialog.close();
    restoreFocus();
  }

  function activate(kind, id) {
    if (destroyed || !dialog.open) return;
    if (pages) {
      const back = remember(kind, id);
      if (kind === 'family') {
        family = { id, back };
        render();
        list.scrollTop = 0;
        list.firstElementChild?.focus({ preventScroll: true });
        choose(kind, id);
        return;
      }
      close();
      choose(kind, id, from => {
        if (destroyed || dialog.open) return;
        invoker = from;
        render();
        dialog.showModal();
        back();
      });
      return;
    }
    close();
    choose?.(kind, id);
  }

  function show(regionIndex, from) {
    if (destroyed) return;
    if (from) invoker = from;
    else if (!dialog.open) invoker = doc.activeElement || invoker;
    const requested = regions.find(r => r.i === regionIndex)
      || (Number.isInteger(regionIndex) ? regions[regionIndex] : null)
      || regions.find(r => r.i === currentRegion)
      || regions[0];
    if (requested) currentRegion = requested.i;
    browseOrder = null;
    family = null;
    query.value = '';
    render();
    if (!dialog.open) dialog.showModal();
  }

  const onInput = () => {
    browseOrder = null;
    family = null;
    if (!destroyed) render();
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
    if (destroyed || (pages && dialog.open)) return;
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

  return {
    dialog,
    show,
    close,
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
      restoreFocus();
      if (typeof dialog.remove === 'function') dialog.remove();
      invoker = null;
    },
  };
}
