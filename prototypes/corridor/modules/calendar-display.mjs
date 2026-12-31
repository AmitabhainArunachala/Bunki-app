// A face, never a source of readings. Consume the exact proved transcript,
// retaining the source cuts. Native unsplittable days (20|日 = はつか)
// and unexpected tokenizations keep one whole ruby over the original.
// Decimal fields keep their typography. Four positional year digits can
// use the same decimal convention without claiming 〇 means せん.
const digits = '〇一二三四五六七八九';
const numeral = /^[0-9０-９〇一二三四五六七八九十]+$/u;
const kanaOnly = /^[ぁ-ゖァ-ヺー]+$/u;
const units = new Map([
  ['年', /ねん/u], ['月', /がつ/u], ['日', /にち/u],
  ['時', /じ(?!ゅ)/u], ['分', /[ふぷ]ん/u],
]);

function kanaFace(item, part) {
  const { reading } = item;
  if (!kanaOnly.test(reading) || /[（()）]/u.test(item.surface)) return null;
  if (part.length === 1) return [reading];
  const natural = part.map(t => t.f?.length
    ? t.f.map(p => p.r || p.t).join('') : t.r || t.s);
  if (!part.some(t => numeral.test(t.s)) && natural.every(s => kanaOnly.test(s)) && natural.join('') === reading) return natural;
  let rest = reading;
  const face = [];
  for (let i = 0; i < part.length;) {
    if (!numeral.test(part[i].s)) {
      const text = item.kind === 'weekday' && part[i].s === '日' && i === part.length - 1
        ? 'び' : natural[i];
      if (!kanaOnly.test(text) || !rest.startsWith(text)) return null;
      face.push(text);
      rest = rest.slice(text.length);
      i++;
      continue;
    }
    let j = i + 1;
    while (j < part.length && numeral.test(part[j].s)) j++;
    const unit = part[j]?.s;
    const mark = units.get(unit)?.exec(rest);
    if (!mark?.index) return null;
    const number = rest.slice(0, mark.index);
    const pieces = part.slice(i, j).map(t => t.s);
    if (pieces.every(s => /^[0-9０-９]+$/u.test(s))) face.push(...pieces);
    else if (pieces.length === 1) face.push(number);
    else if (unit === '年' && /^[〇一二三四五六七八九]{4}$/u.test(pieces.join(''))) {
      face.push(...pieces.map(s => [...s].map(c => digits.indexOf(c)).join('')));
    } else if (natural.slice(i, j).every(s => kanaOnly.test(s)) &&
        natural.slice(i, j).join('') === number) face.push(...natural.slice(i, j));
    else return null;
    face.push(mark[0]);
    rest = rest.slice(mark.index + mark[0].length);
    i = j + 1;
  }
  return !rest && face.length === part.length &&
    part.every((t, i) => !t.rs || t.r === face[i]) ? face : null;
}

// Evidence belongs to the occurrence, including a clipped or reserved
// rendering. A label or an adopted spelling is never a vocabulary owner.
const coverage = new WeakMap();
const members = new WeakSet();
export const calendarMember = anchor => members.has(anchor);

// One verified local byIndex view per original stream or excerpt.
// A missing entry means "leave the native renderer alone". A null span
// means no per-token annotation. All-kana labels may already read aloud.
export function calendarSlots(plan, tokens, {
  nativeClock = false, allKana = false, author = false, guard = false, breaks = new Set(), annotations = new Set(), reserved = () => false, sealed = () => false,
} = {}) {
  const slots = new Map();
  if (!plan?.valid || plan.byIndex?.length !== tokens.length) return slots;
  coverage.set(slots, plan.byIndex);
  if (author) return slots;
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
          t.rs === 'markup' || (t.rs && status !== 'proved' &&
            !(item.reason === 'clipped-source' && ['lexicon', 'segment'].includes(t.rs))) ||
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
    // An always-visible clock whose original ruby already gives the exact
    // transcript needs no replacement. Keep the token's own reading and
    // English ladder. The coverage map still excludes it from study evidence.
    if (nativeClock && show && !allKana && item.kind === 'time' &&
        part.every(t => t.r && t.f?.length && t.f.map(p => p.t).join('') === t.s &&
          t.f.map(p => p.r || p.t).join('') === t.r) &&
        part.map(t => t.r).join('') === reading) continue;
    const face = show && allKana ? kanaFace(item, part) : null;
    const flat = face && face.join('') === reading;
    for (let i = start; i < end; i++) slots.set(i, {
      span: show && !flat ? item : null,
      ...(allKana ? { label: face?.[i - start] ?? tokens[i].s } : {}),
    });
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
    const source = coverage.get(slots);
    if (anchor && source) {
      const raw = anchor.dataset.indexEnd;
      const end = raw === undefined ? index : Number(raw);
      // An invalid joined range cannot prove an independent vocabulary tap.
      if ((raw !== undefined && !/^\d+$/.test(raw)) || !Number.isSafeInteger(index) ||
          index < 0 || !Number.isSafeInteger(end) || end < index || end >= source.length) {
        members.add(anchor);
      } else {
        for (let i = index; i <= end; i++) {
          if (source[i]) { members.add(anchor); break; }
        }
      }
    }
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
        ...(slot.label ? { surface: slot.label } : {}),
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
  return { put, has: index => slots.has(index), surface: index => slots.get(index)?.span?.surface,
    label: (index, original) => slots.get(index)?.label ?? original };
}
