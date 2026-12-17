// One verified local byIndex view per original stream or excerpt.
// A missing entry means "leave the native renderer alone". A null span
// means retain the original glyphs without guessing a member reading.
export function calendarSlots(plan, tokens, {
  author = false, guard = false, breaks = new Set(), annotations = new Set(), reserved = () => false, sealed = () => false,
} = {}) {
  const slots = new Map();
  if (author || !plan?.valid || plan.byIndex?.length !== tokens.length) return slots;
  const seen = new Set();
  for (let at = 0; at < tokens.length; at++) {
    const item = plan.byIndex[at];
    if (!item || seen.has(item)) continue;
    seen.add(item);
    const { start, end, surface, status, reading } = item;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start !== at || end <= start || end > tokens.length) continue;
    const part = tokens.slice(start, end);
    if (part.some((t, i) => plan.byIndex[start + i] !== item || !t?.s ||
          (i > 0 && breaks.has(start + i)) || annotations.has(start + i) || reserved(t, start + i) ||
          t.rs === 'markup' || (t.rs && status !== 'proved') ||
          t.sense != null || t.seq != null) ||
        part.map(t => t.s).join('') !== surface) continue;
    // A written-out pronunciation already following this span wins even
    // if the old token readings failed to identify the annotation.
    let note = '';
    if (/^[（(]/u.test(tokens[end]?.s || '')) {
      for (let j = end; j < tokens.length && note.length <= 64 && !breaks.has(j); j++) {
        note += tokens[j].s;
        if (/[）)]/u.test(note)) break;
      }
    }
    const supplied = /^[（(]([ぁ-ゖァ-ヺー]+)[）)]/u.exec(note)?.[1];
    const kana = s => s.replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96));
    const show = !(supplied && typeof reading === 'string' && kana(supplied) === kana(reading)) && !guard && status === 'proved' && typeof reading === 'string' && !!reading &&
      !annotations.has(end) && !part.some((t, i) => sealed(t, start + i));
    for (let i = start; i < end; i++) slots.set(i, { span: show ? item : null });
  }
  return slots;
}

// Weak keys are the actual word anchors, never spelling or token identity.
// A re-render creates new anchors and cannot reveal the previous occurrence.
const presses = new WeakMap();
export const calendarPress = anchor => presses.get(anchor);
let nextAnnotation = 0;

export function calendarView(slots, {
  always, reader = false, isRevealed, reveal, clear, register, make,
}) {
  const groups = new Map();
  function groupFor(item) {
    if (groups.has(item)) return groups.get(item);
    const host = make('ruby', 'calendar-reading');
    const base = make('span', 'calendar-base');
    host.append(base);
    const members = [];
    let annotation = null;
    const sync = (requested = false) => {
      const show = always || (reader ? members.some(m => isRevealed(m.index)) : requested);
      if (show && !annotation) {
        annotation = make('rt');
        annotation.id = 'cal-reading-' + (++nextAnnotation);
        const kana = make('span', 'calendar-kana');
        kana.textContent = item.reading;
        annotation.append(kana);
        host.append(annotation);
        if (!reader && !always) host.dataset.r = ''; // existing touch seating, no second copy
      } else if (!show && annotation) {
        annotation.remove();
        annotation = null;
        delete host.dataset.r;
      }
      for (const { anchor, index, help } of members) {
        if (reader) anchor.classList.toggle('lit', isRevealed(index));
        const ids = [help, annotation?.id].filter(Boolean).join(' ');
        if (ids) anchor.dataset.proseDescription = ids;
        else delete anchor.dataset.proseDescription;
        if (anchor.dataset.proseSelected === 'true') {
          if (ids) anchor.setAttribute('aria-describedby', ids);
          else anchor.removeAttribute('aria-describedby');
        }
      }
    };
    const view = { host, base, members, sync, visible: () => !!annotation };
    groups.set(item, view);
    return view;
  }

  // Receives the original node or text. Only the leading node participates
  // in external punctuation glue. Listeners and token coordinates stay put.
  function put(index, node, anchor = null) {
    const slot = slots.get(index);
    if (!slot) return node;
    const item = slot.span;
    const group = item && groupFor(item);
    if (anchor) {
      // Do not let the old per-token repaint inject a second ruby after a
      // reveal. The only word-specific help we replace is its kana state.
      const help = (anchor.dataset.proseDescription || '').split(/\s+/u)
        .filter(id => id && !id.startsWith('tok-state-')).join(' ');
      if (reader) {
        node.querySelector?.(':scope > .tok-state')?.remove();
        anchor.dataset.proseDescription = help;
        register(index, group ? () => group.sync() : () => {});
      }
      if (group) group.members.push({ anchor, index, help });
      presses.set(anchor, {
        // The next deliberate activation still opens the original lookup.
        // No inline English for a month inferred from the moon's entry.
        gloss: undefined,
        reading: item?.reading || '',
        readingVisible: group ? group.visible : () => true,
        reveal: group ? () => reader ? reveal(index) : group.sync(true) : undefined,
        clearReveal: group ? () => reader ? clear() : group.sync(false) : undefined,
      });
    }
    if (!group) return node;
    group.base.append(node);
    if (index + 1 === item.end) group.sync();
    return index === item.start ? group.host : null;
  }
  return { put, has: index => slots.has(index), surface: index => slots.get(index)?.span?.surface };
}
