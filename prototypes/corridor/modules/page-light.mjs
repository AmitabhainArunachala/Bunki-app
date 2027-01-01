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
    title: 'Page light', first: 'Read this line', back: 'Close',
    show: 'Compare lines', next: 'Next page', unavailable: 'This reading is not available just now.',
    align: 'Context position: before, the word, after', group: 'Choose where to look',
    stations: ['Before', 'Word', 'After'], zones: ['before the word', 'the word itself', 'after the word'],
    open: 'Open passage', hear: 'Hear line', origin: 'First passage', target: 'Second passage',
    relation: { contrast: 'Contrast', repeat: 'The same form', inflection: 'A different shape' },
  },
  ja: {
    title: '透かし読み', first: 'まずは一文', back: '閉じる',
    show: '読み比べる', next: '次のページ', unavailable: 'いまは開けません。',
    align: '文脈の位置：前・語・後ろ', group: '見る位置を選ぶ',
    stations: ['前', '語', '後ろ'], zones: ['前のことば', '語そのもの', '後のことば'],
    open: '本文を開く', hear: '一文を聞く', origin: '最初の本文', target: '次の本文',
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
// A state is restored only when it names this very intent and both current anchors.
export function restoredState(state, intent, leaves) {
  const id = state?.identity;
  if (!isObject(id) || id.intent !== intent || !Array.isArray(leaves)) return null;
  let index = -1;
  for (const [i, leaf] of leaves.entries()) {
    if (!validLeaf(leaf) || (id.key ?? null) !== (leaf.key ?? null) ||
        (id.relation ?? null) !== (leaf.relation ?? null) ||
        !sameAnchor(id.origin, leaf.origin) || !sameAnchor(id.target, leaf.target)) continue;
    if (index !== -1) return null;
    index = i;
  }
  return index < 0 ? null : { index, align: clampAlign(state.align), revealed: state.revealed === true };
}
/** Mount the private reading page. Every callback is optional. */
export function mountPageLight(host, options = {}) {
  const doc = host?.ownerDocument ?? globalThis.document;
  if (!host || !doc || typeof doc.createElement !== 'function') return { destroy() {}, syncListen() {} };
  const { language, leaves: rawLeaves, intent: rawIntent, state, focusId } = options ?? {};
  const { onChange, listen, stop, openOccurrence, openWord, onClose } = options ?? {};
  const english = language === 'en';
  const text = COPY[english ? 'en' : 'ja'];
  const intent = INTENTS.has(rawIntent) ? rawIntent : 'fresh';
  const offered = Array.isArray(rawLeaves) ? rawLeaves.filter(validLeaf) : [];
  const restored = restoredState(state, intent, offered);
  // Never attach a missing choice or an old disclosure to a replacement.
  const leaves = state != null && !restored ? [] : offered;
  let index = restored?.index ?? 0;
  let align = restored?.align ?? 50;
  let revealed = intent !== 'fresh' || !!restored?.revealed;
  let alive = true, generation = 0, unbinders = [], root = null, headingNode = null, range = null;
  let notice = null, stations = [], focused = false, focusables = new Map();
  let pointerId = null, activeField = null, announced = null;
  // A listen control is drawn only while its line can really be played (options.canListen); syncListen redraws them.
  let listenSlots = [];
  const safe = (fn, ...args) => { if (typeof fn !== 'function') return; try { fn(...args); } catch { /* A caller callback must not break the page. */ } };
  const emit = () => {
    if (alive && leaves.length > 0) safe(onChange, { index, align, revealed, identity: identityOf(intent, leaves[index]) });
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
      root.style.setProperty('--pl-shift', String((50 - align) / 50));
      root.setAttribute('data-light-region', REGIONS[zone]);
    }
    if (range) {
      range.value = String(align); range.setAttribute('value', String(align));
    }
    if (announced === zone) return;
    announced = zone;
    range?.setAttribute('aria-valuetext', text.zones[zone]);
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
    const line = make('p', 'pl-sentence');
    line.setAttribute('lang', 'ja');
    line.append(
      make('span', 'pl-before', anchor.quote.slice(0, anchor.offset)),
      make('mark', 'pl-mark', anchor.surface),
      make('span', 'pl-after', anchor.quote.slice(anchor.offset + anchor.surface.length)),
    );
    return line;
  };
  const leafBlock = (anchor, title, side, actual = anchor) => {
    const block = make('section', 'pl-leaf');
    const passageButton = (id, label, cls) => button(id, label, () => {
      safe(stop); if (alive) safe(openOccurrence, actual, id);
    }, cls);
    const citeId = 'page-light-cite-' + side;
    const cite = typeof openOccurrence === 'function'
      ? passageButton(citeId, title, 'pl-cite') : make('p', 'pl-cite', title);
    cite.setAttribute('id', citeId);
    cite.setAttribute('lang', 'ja');
    const order = make('span', 'pl-visually-hidden', text[side]);
    order.setAttribute('id', 'page-light-order-' + side);
    const description = 'page-light-order-' + side + ' ' + citeId;
    block.setAttribute('aria-labelledby', description);
    const gloss = typeof openWord === 'function'
      ? button('page-light-word-' + side, '', () => safe(openWord, actual, gloss), 'pl-gloss')
      : make('p', 'pl-gloss');
    gloss.setAttribute('lang', 'ja');
    if (typeof openWord === 'function') gloss.setAttribute('aria-describedby', description);
    gloss.append(make('span', 'pl-word', anchor.surface), make('span', 'pl-reading', '（' + anchor.reading + '）'));
    const source = make('div', 'pl-source');
    source.append(order, cite, gloss);
    block.append(source, sentence(anchor));
    // Keep the live playback button itself. The host can change its label or add a message beside it.
    const row = make('div', 'pl-actions');
    const add = node => {
      node.setAttribute('aria-describedby', description);
      row.appendChild(node);
    };
    if (typeof openOccurrence === 'function') add(passageButton('page-light-read-' + side, text.open));
    if (typeof listen === 'function') {
      listenSlots.push({ anchor: actual, id: 'page-light-listen-' + side, row, block, description, node: null, unbind: null });
    }
    if (typeof openOccurrence === 'function') block.appendChild(row);
    return block;
  };
  // Only the decorative extract is shortened. Grow a single flex line outwards from the
  // verified offset. Each grapheme fits wholly or wraps onto the next, non-painted line.
  const context = (value, before, segmenter) => {
    const box = make('span', before ? 'pl-wing pl-left' : 'pl-wing pl-right');
    const run = make('span', before ? 'pl-pre' : 'pl-post');
    const plain = /^[\u3000-\u3098\u309b-\u30ff\u3400-\u9fff\u0020-\u007e]*$/u;
    const pieces = segmenter
      ? Array.from(segmenter.segment(value), part => part.segment)
      : (plain.test(value) ? [...value] : []);
    // Enough for the widest page. Never reverse the source text, even on the left.
    const near = before ? pieces.slice(-32) : pieces.slice(0, 32);
    near.forEach((piece, i) => {
      const unit = make('span', 'pl-unit', piece);
      if (before) unit.style.setProperty('--pl-order', String(-i));
      run.appendChild(unit);
    });
    if (value === '') box.setAttribute('data-edge', '');
    box.appendChild(run);
    return box;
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
    let segmenter;
    try { segmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' }); }
    catch { /* Older readers still get plain Japanese and both complete sentences. */ }
    for (const [anchor, side] of [[leaf.origin, 'origin'], [leaf.target, 'target']]) {
      const strip = make('div', `pl-strip pl-strip-${side}`);
      strip.append(
        context(anchor.quote.slice(0, anchor.offset), true, segmenter),
        make('span', 'pl-glyph', anchor.surface),
        context(anchor.quote.slice(anchor.offset + anchor.surface.length), false, segmenter),
        make('span', 'pl-kana', anchor.reading),
      );
      field.appendChild(strip);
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
  const turn = (close, front) => {
    const row = make('div', 'pl-turn');
    row.appendChild(close);
    if (front) {
      row.appendChild(button('page-light-show', text.show, () => present(index, true, false), 'pl-show'));
    } else if (intent === 'fresh' ? index + 1 < leaves.length : leaves.length > 1) {
      row.appendChild(button('page-light-next', text.next, () => {
        safe(stop); if (!alive) return;
        present((index + 1) % leaves.length, intent !== 'fresh', true);
      }, 'pl-show'));
    }
    return row;
  };
  function present(at, show, reset) {
    const mark = generation;
    const commit = leaf => {
      if (!alive || mark !== generation || !validLeaf(leaf) ||
          !sameAnchor(leaf.origin, leaves[at].origin) || !sameAnchor(leaf.target, leaves[at].target) ||
          leaf.key !== leaves[at].key || leaf.relation !== leaves[at].relation) return;
      leaves[at] = leaf;
      index = at;
      if (reset) align = 50;
      revealed = show;
      render(true);
      emit();
    };
    if (typeof options.confirmPage === 'function') safe(options.confirmPage, at, commit);
    else commit(leaves[at]);
  }
  function render(moved = false) {
    generation += 1;
    endPointer();
    for (const unbind of unbinders) unbind();
    for (const slot of listenSlots) slot.unbind?.();
    unbinders = []; focusables = new Map(); listenSlots = []; headingNode = null; range = null; notice = null; stations = [];
    activeField = null; announced = null;
    const section = make('section', 'page-light');
    root = section;
    section.setAttribute('lang', english ? 'en' : 'ja');
    section.setAttribute('aria-labelledby', 'page-light-title');
    section.style.setProperty('--pl-light', `${align}%`);
    // Only the shown quote and highlight change. State and actions keep the verified anchors.
    const original = leaves[index];
    const leaf = original && typeof options.displayAnchor === 'function' ? {
      ...original, origin: options.displayAnchor(original.origin), target: options.displayAnchor(original.target),
    } : original;
    const open = !!leaf && revealed;
    section.setAttribute('data-page', !leaf ? 'empty' : open ? 'pair' : 'plain');
    if (open && (moved || (!state && !focusId))) section.setAttribute('data-light-entry', '');
    const pairTitle = open ? pickPair(leaf.title, english) : null;
    const relation = open && typeof text.relation[leaf.relation] === 'string' ? text.relation[leaf.relation] : null;
    const front = intent === 'fresh' && options.reread === true
      ? (english ? 'Read this line again' : 'この一文をもう一度') : text.first;
    const title = leaf && !open ? front : pairTitle || relation || text.title;
    const heading = make('h1', pairTitle ? 'pl-title pl-pair-title' : relation ? 'pl-title pl-relation' : 'pl-title', title);
    heading.setAttribute('id', 'page-light-title');
    heading.setAttribute('tabindex', '-1');
    headingNode = heading;
    const head = make('div', 'pl-head');
    head.appendChild(heading);
    if (pairTitle && relation) head.appendChild(make('p', 'pl-relation', relation));
    const close = button('page-light-back', text.back, () => {
      safe(stop); if (alive) safe(onClose);
    }, 'pl-back');
    section.appendChild(head);
    if (!leaf) {
      section.append(make('p', 'pl-unavailable', text.unavailable), close);
    } else if (!revealed) {
      const first = make('p', 'pl-first');
      first.setAttribute('lang', 'ja');
      first.setAttribute('tabindex', '-1');
      first.textContent = leaf.target.quote;
      section.append(first, turn(close, true));
    } else {
      section.append(device(leaf), tools());
      const note = pickPair(leaf.note, english);
      if (note) section.appendChild(make('p', 'pl-note', note));
      if (intent === 'fresh' && options.personalized === true) {
        const origin = leaf.evidence?.origin;
        const reason = origin === 'confused'
          ? (english ? 'You marked this word as unfamiliar or uncertain in the first text.' : '最初の文で「知らない」か「あやふや」を選んだことばです。')
          : origin === 'kept'
            ? (english ? 'You kept this word from the first passage.' : '最初の文からこのことばを保存しました。')
            : origin === 'seen'
              ? (english ? 'The first sentence is in your reading record.' : '最初の文は読書の記録に残っています。')
              : '';
        if (reason) section.appendChild(make('p', 'pl-invite pl-reason', reason));
      }
      section.append(
        leafBlock(leaf.origin, leaf.sourceTitle, 'origin', original.origin),
        leafBlock(leaf.target, leaf.targetTitle, 'target', original.target),
        turn(close, false),
      );
      paint();
      syncListen();
    }
    host.replaceChildren(section);
    if (moved) {
      const place = section.querySelector?.(revealed ? '.pl-sentence' : '.pl-first') ?? heading;
      place.setAttribute('tabindex', '-1');
      // A touch reveal opens on the comparison. Keyboard focus also needs its own visible line.
      // Restored source visits below retain the host's exact scroll and focus handshake.
      place.focus({ preventScroll: true });
      section.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      if (place.matches?.(':focus-visible')) place.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
    } else if (focusId && !focused) {
      focused = true;
      (focusables.get(focusId) ?? heading).focus({ preventScroll: true });
    }
  }
  // Draw or retire each listen control as its line becomes playable or stops being so (the voice module loads late).
  function syncListen() {
    if (!alive || !listenSlots.length) return;
    let lostFocus = false;
    const mark = generation;
    for (const slot of listenSlots) {
      const playable = () => !options.canListen || options.canListen(slot.anchor) === true;
      const ok = playable();
      if (ok && !slot.node) {
        const node = make('button', 'pl-action', text.hear);
        node.type = 'button';
        node.setAttribute('type', 'button');
        node.setAttribute('id', slot.id);
        node.setAttribute('data-excerpt-idle', text.hear);
        node.setAttribute('aria-describedby', slot.description);
        const handler = () => {
          if (!alive || mark !== generation) return;
          if (playable()) safe(listen, slot.anchor, node);
          else syncListen();
        };
        node.addEventListener('click', handler);
        slot.unbind = () => node.removeEventListener('click', handler);
        slot.node = node;
        focusables.set(slot.id, node);
        slot.row.appendChild(node);
        if (slot.row.parentNode !== slot.block) slot.block.appendChild(slot.row);
      } else if (!ok && slot.node) {
        if (doc.activeElement === slot.node) lostFocus = true;
        slot.unbind?.();
        slot.unbind = null;
        slot.node.remove();
        slot.node = null;
        focusables.delete(slot.id);
        if (!slot.row.childElementCount && slot.row.parentNode === slot.block) slot.row.remove();
      }
    }
    if (lostFocus) {
      (focusables.get('page-light-listen-origin') ?? focusables.get('page-light-listen-target') ??
        focusables.get('page-light-read-origin') ?? focusables.get('page-light-back') ?? headingNode)?.focus?.();
    }
  }
  render();
  emit();
  return {
    syncListen,
    destroy() {
      if (!alive) return;
      endPointer();
      alive = false; generation += 1; safe(stop);
      for (const unbind of unbinders) unbind();
      for (const slot of listenSlots) slot.unbind?.();
      unbinders = []; focusables.clear(); listenSlots = []; headingNode = null; host.replaceChildren();
    },
  };
}
