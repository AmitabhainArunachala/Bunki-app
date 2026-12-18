// Hold to the light: a quiet, private page between two chapters.
// Caller supplies eligible readingLeaves results; nothing here loads, stores or grades.
const INTENTS = new Set(['fresh', 'compare', 'trace']);
const FIELDS = ['passage', 'quote', 'offset', 'surface', 'word', 'reading', 'nth', 'count'];
const REGIONS = ['before', 'word', 'after'];
const isObject = (value) => typeof value === 'object' && value !== null;
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const clampAlign = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : 50;
};
const pickPair = (value, english) =>
  Array.isArray(value) && isText(value[0]) && isText(value[1]) ? value[english ? 1 : 0] : null;
const COPY = {
  en: {
    title: 'Hold to the light', back: '← Back', invite: 'Read it first. Then hold it to the light.',
    show: 'Hold to the light', next: 'Next page', unavailable: 'This reading is not available just now.',
    align: 'Context position: before, the word, after', group: 'Choose where to look',
    stations: ['Before', 'The word', 'After'], zones: ['before the word', 'the word itself', 'after the word'],
    readOrigin: 'Open the first passage', readTarget: 'Open the second passage',
    listenOrigin: 'Hear the first passage', listenTarget: 'Hear the second passage',
    relation: { contrast: 'contrast', repeat: 'same form', inflection: 'a different shape' },
  },
  ja: {
    title: '透かし読み', back: '← 戻る', invite: 'まず読んで、それから光にかざしてみて。',
    show: '透かしてみる', next: '次のページ', unavailable: 'いまは開けません。',
    align: '文脈の位置：前・語・後ろ', group: '見る位置を選ぶ',
    stations: ['前', '語', '後ろ'], zones: ['前のことば', '語そのもの', '後のことば'],
    readOrigin: '最初の本文を開く', readTarget: '次の本文を開く',
    listenOrigin: '最初を聞く', listenTarget: '次を聞く',
    relation: { contrast: '対比', repeat: '同じ形', inflection: '形が変わる' },
  },
};
function validAnchor(a) {
  return isObject(a) && isText(a.passage) && isText(a.quote) && isCount(a.offset) &&
    isText(a.surface) && a.offset + a.surface.length <= a.quote.length &&
    a.quote.slice(a.offset, a.offset + a.surface.length) === a.surface &&
    isCount(a.index) && isText(a.reading);
}
const validLeaf = (leaf) => isObject(leaf) && validAnchor(leaf.origin) &&
  validAnchor(leaf.target) && isText(leaf.sourceTitle) && isText(leaf.targetTitle);
const copyAnchor = (a) => Object.fromEntries(FIELDS.map((key) => [key, a[key] ?? null]));
const sameAnchor = (a, b) => isObject(a) && isObject(b) &&
  FIELDS.every((key) => (a[key] ?? null) === (b[key] ?? null));
const identityOf = (intent, leaf) => ({ intent, key: leaf.key ?? null, relation: leaf.relation ?? null,
  origin: copyAnchor(leaf.origin), target: copyAnchor(leaf.target) });
const matches = (id, intent, leaf) => id?.intent === intent && id.key === (leaf.key ?? null) &&
  id.relation === (leaf.relation ?? null) && sameAnchor(id.origin, leaf.origin) && sameAnchor(id.target, leaf.target);

// A detour can change the order of the choices. Only one exact match can inherit a reveal.
function restoredState(state, intent, leaves) {
  const index = leaves.findIndex(leaf => matches(state?.identity, intent, leaf));
  if (index < 0 || leaves.slice(index + 1).some(leaf => matches(state.identity, intent, leaf))) return null;
  return { index, align: clampAlign(state.align), revealed: state.revealed === true,
    explained: state.explained === true };
}

// Prefer the first unseen pair in the resolver's order, then the least recently read.
function nextComparison(leaves, recent) {
  if (!leaves.length || !recent?.length) return 0;
  const ages = leaves.map(leaf => recent.findLastIndex(id => matches(id, 'compare', leaf)));
  return ages.indexOf(Math.min(...ages));
}
/** Mount the private reading page. Every callback is optional. */
export function mountPageLight(host, options = {}) {
  const doc = host?.ownerDocument ?? globalThis.document;
  if (!host || !doc || typeof doc.createElement !== 'function') return { destroy() {}, syncListen() {} };
  const { language, leaves: rawLeaves, intent: rawIntent, state, focusId } = options ?? {};
  const { onChange, listen, stop, openOccurrence, onClose } = options ?? {};
  const english = language === 'en';
  const text = COPY[english ? 'en' : 'ja'];
  const intent = INTENTS.has(rawIntent) ? rawIntent : 'fresh';
  const comparing = intent === 'compare';
  const offered = Array.isArray(rawLeaves) ? rawLeaves.filter(validLeaf) : [];
  const restored = restoredState(state, intent, offered);
  const leaves = state != null && !restored ? [] : offered;
  let index = restored?.index ?? (comparing ? nextComparison(leaves, options.recent) : 0);
  let align = restored?.align ?? 50;
  let revealed = intent !== 'fresh' || !!restored?.revealed;
  let explained = !!restored?.explained;
  let alive = true, generation = 0, unbinders = [], root = null, headingNode = null, range = null;
  let notice = null, stations = [], focused = false, focusables = new Map();
  let actionRow = null, nextButton = null, staticBefore = [], listenSlots = [];
  let pointerId = null, activeField = null;
  const safe = (fn, ...args) => { if (typeof fn !== 'function') return; try { fn(...args); } catch { /* A caller callback must not break the page. */ } };
  const emit = (selected = false) => {
    if (alive && leaves.length > 0) safe(onChange, { index, align, revealed, explained, identity: identityOf(intent, leaves[index]) }, selected);
  };
  const bind = (node, type, handler) => {
    const mark = generation;
    const wrapped = (event) => { if (alive && mark === generation) handler(event); };
    node.addEventListener(type, wrapped);
    unbinders.push(() => node.removeEventListener(type, wrapped));
  };
  const make = (tag, className, content) => {
    const node = doc.createElement(tag);
    if (className) node.setAttribute('class', className); if (content !== undefined) node.textContent = content;
    return node;
  };
  // Release a captured pointer without ever applying a final coordinate.
  const endPointer = (release = true) => {
    if (pointerId === null) return;
    const id = pointerId, field = activeField;
    pointerId = null;
    if (!release || !field) return;
    try { field.releasePointerCapture(id); } catch { /* The capture may already be gone. */ }
  };
  const paint = () => {
    const zone = align < 34 ? 0 : align < 67 ? 1 : 2;
    if (root) {
      root.style.setProperty('--pl-light', `${align}%`);
      if (comparing) root.style.setProperty('--pl-pan', String(Math.min(1, Math.max(-1, (50 - align) / 35))));
      root.setAttribute('data-light-region', REGIONS[zone]);
    }
    if (range) {
      range.value = String(align); range.setAttribute('value', String(align)); range.setAttribute('aria-valuetext', text.zones[zone]);
    }
    if (notice) notice.textContent = text.zones[zone];
    for (const station of stations) station.button.setAttribute('aria-pressed', String(station.zone === zone));
  };
  const button = (id, label, handler, className = 'pl-action') => {
    const node = make('button', className, label);
    node.type = 'button';
    node.setAttribute('type', 'button');
    if (id) { node.setAttribute('id', id); focusables.set(id, node); }
    bind(node, 'click', handler);
    return node;
  };
  const sentence = (anchor) => {
    const line = make('p', 'pl-sentence'); line.setAttribute('lang', 'ja');
    line.append(doc.createTextNode(anchor.quote.slice(0, anchor.offset)), make('mark', 'pl-mark', anchor.surface), doc.createTextNode(anchor.quote.slice(anchor.offset + anchor.surface.length)));
    return line;
  };
  const leafBlock = (anchor, title) => {
    const block = make('section', 'pl-leaf');
    const cite = make('p', 'pl-cite', title);
    cite.setAttribute('lang', 'ja');
    block.append(cite, sentence(anchor));
    if (comparing) {
      if (english && options.englishLine) {
        const line = make('p', 'pl-english');
        line.hidden = true;
        block.appendChild(line);
        safe(options.englishLine, line, anchor);
      }
      return block;
    }
    const gloss = make('p', 'pl-gloss'); gloss.setAttribute('lang', 'ja');
    gloss.append(make('span', 'pl-word', anchor.surface), make('span', 'pl-reading', `（${anchor.reading}）`));
    block.appendChild(gloss);
    return block;
  };
  // Decorative only: the real sentences above stay whole and selectable.
  const alignAt = (event, field) => {
    let rect;
    try { rect = field.getBoundingClientRect(); } catch { return null; }
    const width = Number(rect?.width), left = Number(rect?.left), x = Number(event?.clientX);
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(left) || !Number.isFinite(x)) return null;
    return Math.min(100, Math.max(0, Math.round(((x - left) / width) * 100)));
  };
  const device = (leaf) => {
    const wrap = make('div', 'pl-device');
    wrap.setAttribute('aria-hidden', 'true');
    const field = make('div', 'pl-field');
    field.setAttribute('lang', 'ja');
    for (const [anchor, side] of [[leaf.origin, 'origin'], [leaf.target, 'target']]) {
      const strip = make('div', `pl-strip pl-strip-${side}`);
      const glyph = make('span', 'pl-glyph', anchor.surface);
      if (comparing) glyph.appendChild(make('span', 'pl-kana', anchor.reading));
      strip.append(
        make('span', 'pl-pre', anchor.quote.slice(0, anchor.offset)),
        glyph,
        make('span', 'pl-post', anchor.quote.slice(anchor.offset + anchor.surface.length)),
      );
      field.appendChild(strip);
    }
    // Each sentence has its own length. Measure only when the type or the
    // window changes, so dragging can bring either end fully into the light.
    if (comparing && doc.defaultView?.ResizeObserver) {
      const strips = [...field.children];
      const measure = new doc.defaultView.ResizeObserver(() => {
        for (const strip of strips) {
          const [pre, , post] = strip.children, width = strip.clientWidth, edge = width * 0.08;
          strip.style.setProperty('--pl-left', `${Math.max(0, edge - pre.offsetLeft)}px`);
          strip.style.setProperty('--pl-right', `${Math.max(0, post.offsetLeft + post.offsetWidth + edge - width)}px`);
        }
      });
      for (const strip of strips) {
        measure.observe(strip);
        for (const part of strip.children) measure.observe(part);
      }
      unbinders.push(() => measure.disconnect());
    }
    field.appendChild(make('span', 'pl-aperture'));
    const at = (event) => alignAt(event, field);
    bind(field, 'pointerdown', (event) => {
      if (pointerId !== null || !event?.isPrimary || event.button !== 0) return;
      const value = at(event);
      if (value === null) return;
      pointerId = event.pointerId; activeField = field;
      try { field.setPointerCapture?.(pointerId); } catch { /* Capture is an enhancement. */ }
      align = value; paint(); emit();
    });
    bind(field, 'pointermove', (event) => {
      if (pointerId === null || event?.pointerId !== pointerId) return;
      const value = at(event);
      if (value === null) return;
      align = value; paint(); emit();
    });
    bind(field, 'pointerup', (event) => {
      if (pointerId === null || event?.pointerId !== pointerId) return;
      const value = at(event);
      if (value !== null) { align = value; paint(); emit(); }
      endPointer();
    });
    bind(field, 'pointercancel', (event) => {
      if (pointerId === null || event?.pointerId !== pointerId) return;
      endPointer();
    });
    bind(field, 'lostpointercapture', (event) => {
      if (pointerId === null || event?.pointerId !== pointerId) return;
      endPointer(false);
    });
    wrap.appendChild(field);
    return wrap;
  };
  const tools = () => {
    const box = make('section', 'pl-tools');
    const label = make('label', 'pl-label pl-visually-hidden', text.align);
    label.setAttribute('for', 'page-light-align');
    label.setAttribute('id', 'page-light-align-label');
    range = make('input', 'pl-range');
    range.type = 'range';
    for (const [key, value] of [
      ['type', 'range'], ['id', 'page-light-align'], ['min', '0'], ['max', '100'],
      ['step', '1'], ['aria-label', text.align],
    ]) range.setAttribute(key, value);
    range.value = String(align);
    range.setAttribute('value', String(align));
    bind(range, 'input', () => { align = clampAlign(range.value); paint(); emit(); });
    notice = make('p', 'pl-notice pl-visually-hidden');
    notice.setAttribute('id', 'page-light-align-notice');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    range.setAttribute('aria-describedby', 'page-light-align-notice');
    const group = make('div', 'pl-stations');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', text.group);
    stations = [15, 50, 85].map((value, zone) => {
      const station = button(null, text.stations[zone], () => { align = value; paint(); emit(); }, 'pl-station');
      group.appendChild(station);
      return { button: station, zone };
    });
    box.append(label, range, notice, group);
    return box;
  };
  // Leave the Japanese in sight. One native disclosure opens the reason and
  // the two translations. A reader detour restores it only for this exact pair.
  const question = (title, note) => {
    const fold = make('details', 'pl-question');
    const summary = make('summary', 'pl-prompt');
    const prompt = make('span', 'pl-pair-title');
    for (const part of title[0].split(/(?<=[、。？])/u)) prompt.appendChild(make('span', '', part));
    prompt.setAttribute('lang', 'ja');
    summary.appendChild(prompt);
    if (english) summary.appendChild(make('span', 'pl-hint', title[1]));
    summary.appendChild(make('span', 'pl-explain', english ? 'Explain' : '解説'));
    fold.append(summary, make('p', 'pl-note', note));
    fold.open = explained;
    bind(fold, 'toggle', () => {
      if (fold.open === explained) return;
      explained = fold.open;
      if (explained) fold.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
      emit();
    });
    return fold;
  };
  const turn = () => {
    safe(stop); if (!alive) return;
    index = (index + 1) % leaves.length;
    align = 50;
    revealed = intent !== 'fresh';
    explained = false;
    render(true); emit(true);
  };
  const actions = (leaf) => {
    const row = make('div', 'pl-actions');
    actionRow = row;
    staticBefore = [];
    listenSlots = [];
    nextButton = null;
    if (typeof openOccurrence === 'function') {
      for (const [anchor, id, label] of [
        [leaf.origin, 'page-light-read-origin', text.readOrigin],
        [leaf.target, 'page-light-read-target', text.readTarget],
      ]) {
        const node = button(id, label, () => {
          safe(stop); if (alive) safe(openOccurrence, anchor, id);
        });
        staticBefore.push(node);
        row.appendChild(node);
      }
    }
    if (typeof listen === 'function') {
      for (const [anchor, id, label] of [
        [leaf.origin, 'page-light-listen-origin', text.listenOrigin],
        [leaf.target, 'page-light-listen-target', text.listenTarget],
      ]) {
        const playable = () => !options.canListen || options.canListen(anchor) === true;
        listenSlots.push({ anchor, id, label, playable, node: null, unbind: null });
      }
    }
    if (!comparing && leaves.length > 1) {
      nextButton = button('page-light-next', text.next, turn);
      row.appendChild(nextButton);
    }
    syncListen();
    return row;
  };
  function render(moved = false) {
    generation += 1;
    endPointer();
    for (const unbind of unbinders) unbind();
    for (const slot of listenSlots) slot.unbind?.();
    unbinders = []; focusables = new Map(); actionRow = null; nextButton = null; staticBefore = []; listenSlots = []; headingNode = null; range = null; notice = null; stations = [];
    activeField = null;
    const section = make('section', 'page-light');
    root = section;
    section.setAttribute('lang', english ? 'en' : 'ja');
    section.setAttribute('aria-labelledby', 'page-light-title');
    section.style.setProperty('--pl-light', `${align}%`);
    const pair = comparing && leaves[index];
    const heading = make('h1', 'pl-title', pair ? pair.origin.surface : text.title);
    if (pair) {
      section.setAttribute('data-comparison', '');
      heading.setAttribute('lang', 'ja');
      if (pair.origin.surface !== pair.origin.reading)
        heading.appendChild(make('span', 'pl-reading', pair.origin.reading));
    }
    heading.setAttribute('id', 'page-light-title');
    heading.setAttribute('tabindex', '-1');
    headingNode = heading;
    const head = make('div', 'pl-head');
    head.appendChild(heading);
    const back = button('page-light-back', text.back, () => {
      safe(stop); if (alive) safe(onClose);
    }, 'pl-back');
    if (pair && leaves.length > 1) {
      const next = button('page-light-next', '', turn, 'pl-turn');
      next.append(make('span', 'pl-number', `${index + 1} / ${leaves.length}`),
        make('span', '', english ? 'Next →' : '次へ →'));
      head.appendChild(next);
    } else head.appendChild(back);
    section.appendChild(head);
    if (leaves.length === 0) {
      section.appendChild(make('p', 'pl-unavailable', text.unavailable));
    } else {
      // Only the shown quote and highlight change. State and actions keep the verified anchors.
      const original = leaves[index];
      const leaf = typeof options.displayAnchor === 'function' ? {
        ...original, origin: options.displayAnchor(original.origin, original.phrases?.[0]),
        target: options.displayAnchor(original.target, original.phrases?.[1]),
      } : original;
      if (!revealed) {
        const first = make('p', 'pl-first');
        first.setAttribute('lang', 'ja');
        first.textContent = leaf.target.quote;
        section.append(
          first,
          make('p', 'pl-invite', text.invite),
          button('page-light-show', text.show, () => { revealed = true; render(true); emit(); }, 'pl-show'),
        );
      } else {
        const pairTitle = pickPair(leaf.title, english);
        const relation = text.relation[leaf.relation];
        if (!comparing) {
          if (pairTitle) section.appendChild(make('p', 'pl-pair-title', pairTitle));
          if (typeof relation === 'string') section.appendChild(make('p', 'pl-relation', relation));
        }
        section.append(device(leaf), tools());
        const note = pickPair(leaf.note, english);
        if (comparing && pairTitle && note) section.appendChild(question(leaf.title, note));
        else {
          if (comparing && pairTitle) section.appendChild(make('p', 'pl-pair-title', pairTitle));
          if (note) section.appendChild(make('p', 'pl-note', note));
        }
        const spread = comparing ? make('div', 'pl-spread') : section;
        spread.append(leafBlock(leaf.origin, leaf.sourceTitle), leafBlock(leaf.target, leaf.targetTitle));
        if (comparing) section.appendChild(spread);
        section.appendChild(actions(original));
        if (comparing && leaves.length > 1) section.appendChild(back);
        paint();
      }
    }
    host.replaceChildren(section);
    if (moved) {
      heading.focus({ preventScroll: true });
      doc.defaultView?.scrollTo({ top: 0, behavior: 'instant' });
    } else if ((focusId || comparing) && !focused) {
      focused = true;
      (focusables.get(focusId) ?? heading).focus({ preventScroll: true });
    }
  }
  function syncListen() {
    if (!alive || !actionRow || !listenSlots.length) return;
    let lostFocus = false;
    let revealedAny = false;
    const mark = generation;
    for (let i = 0; i < listenSlots.length; i += 1) {
      const slot = listenSlots[i];
      const ok = slot.playable();
      if (ok && !slot.node) {
        const node = make('button', 'pl-action', slot.label);
        node.type = 'button';
        node.setAttribute('type', 'button');
        node.setAttribute('id', slot.id);
        node.setAttribute('data-excerpt-idle', slot.label);
        const handler = () => {
          if (!alive || mark !== generation) return;
          if (slot.playable()) safe(listen, slot.anchor, node);
          else syncListen();
        };
        node.addEventListener('click', handler);
        slot.unbind = () => node.removeEventListener('click', handler);
        slot.node = node;
        focusables.set(slot.id, node);
        if (typeof actionRow.insertBefore === 'function') {
          let before = nextButton;
          for (let j = i + 1; j < listenSlots.length; j += 1) {
            if (listenSlots[j].node) { before = listenSlots[j].node; break; }
          }
          if (before) actionRow.insertBefore(node, before);
          else actionRow.appendChild(node);
        } else {
          revealedAny = true;
        }
      } else if (!ok && slot.node) {
        if (doc.activeElement === slot.node) lostFocus = true;
        slot.unbind?.();
        slot.unbind = null;
        slot.node.remove();
        slot.node = null;
        focusables.delete(slot.id);
      }
    }
    if (revealedAny) {
      actionRow.replaceChildren();
      for (const child of [
        ...staticBefore,
        ...listenSlots.map((slot) => slot.node).filter(Boolean),
        ...(nextButton ? [nextButton] : []),
      ]) {
        actionRow.appendChild(child);
      }
    }
    if (lostFocus) {
      (focusables.get('page-light-listen-origin') ?? focusables.get('page-light-listen-target') ??
        focusables.get('page-light-read-origin') ?? focusables.get('page-light-back') ?? headingNode)?.focus?.();
    }
  }
  render();
  if (comparing) emit(!restored);
  return {
    syncListen,
    destroy() {
      if (!alive) return;
      endPointer();
      alive = false; generation += 1; safe(stop);
      for (const unbind of unbinders) unbind();
      for (const slot of listenSlots) slot.unbind?.();
      unbinders = []; focusables.clear(); actionRow = null; nextButton = null; staticBefore = []; listenSlots = []; headingNode = null; host.replaceChildren();
    },
  };
}
