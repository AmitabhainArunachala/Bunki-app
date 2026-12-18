/** library seam: split out of corridor.js (G3); now edited here directly. */
import { kanjiReferenceRows, D, MONTHS_EN, READER_KANA, READER_KANJI, S, bi, biLabel, controlsUnder, el, ensureArchiveIndex, ensureArticle, ensureReadingPositionModule, finiteNumber, frameFoot, glyphBox, go, kankenGradeLabel, kataToHira, layersMarkTop, openReferenceCollection, owns, readHelpReadable, readerReadingFits, readerSummaryFor, render, renderReferenceConnections, renderTextSourceContextSelection, resolveReaderChoice, tx, updateReadingPlaces, withEn } from '../corridor.js';
import { wordSenseRef } from './word-guide.mjs';
import { readerCaptureReason } from './capture.mjs';
import { dictionaryAnsweredForm, dictionaryHomographChoices, dictionaryQueryToken, dictionaryRowsForForm, partGloss, readerGlossMissText, readingAsksIndex, readingToken, tokenReading } from './dictionary.mjs';
import { dayAge, dayKey } from './drift.mjs';
import { describeRadical, radicalStandsLeft } from './kanji-parts.mjs';
import { groupRadicalMembers, isCoreN5ToN3, kanjiSemanticEquation, radicalConfusableTwins, radicalHeroStrokes, radicalOriginStages, radicalStrokeIndices, savedWordsByKanji } from './radical-anatomy.mjs';
import { markStripMore } from './word-entry.mjs';
import { classicalRadicalHits, joyoOnNote, kanjiFactsState, kanjiFactsStatus, kanjiReference, kanjiReferenceView, mainParts, renderKanjiClassifications, storyLevel } from './worlds.mjs';

function levelPhrase(grading) {
  const band = grading.signals.jreadability.band || '';
  const levelMap = {
    初級前半: 'Beginner',
    初級後半: 'Upper beginner',
    中級前半: 'Intermediate',
    中級後半: 'Upper intermediate',
    上級前半: 'Advanced',
    上級後半: 'Upper advanced',
  };
  const level = levelMap[band] || 'Ungraded';
  // vocabulary-load phrasing prefers the NINJAL pair where it was measured;
  // otherwise the live JLPT-lexicon coverage (substrate named in the hint)
  const ninjal = grading.signals.lexical_coverage?.coverage;
  const jlpt = grading.signals.jlpt_lexicon?.coverage;
  const cov = ninjal ?? jlpt;
  let vocabNote = '';
  let vocabNoteJa = '';
  if (cov != null && cov < 1) {
    // the number is THIS card's measured coverage, never a floor or an
    // average (the #42 law). Below one-in-two the ratio phrasing stops
    // being true — say plainly that most words fall outside instead.
    const oneIn = Math.round(1 / (1 - cov));
    const outside = ninjal != null ? 'the everyday core vocabulary' : 'the JLPT word lists';
    const outsideJa = ninjal != null ? '基本語彙の外' : 'JLPT語彙の外';
    if (oneIn < 2) {
      vocabNote = ` · most words are outside ${outside}`;
      vocabNoteJa = `・大半が${outsideJa}`;
    } else {
      vocabNote = ` · about 1 word in ${oneIn} is outside ${outside}`;
      vocabNoteJa = `・約${oneIn}語に1語が${outsideJa}`;
    }
  }
  return { level, ja: band, note: vocabNote, noteJa: vocabNoteJa };
}

function libraryVisibilityPolicy(raw) {
  if (raw == null) return null;
  const ids = value => Array.isArray(value) && value.every(id => typeof id === 'string' && id.length > 0) && new Set(value).size === value.length;
  if (raw.schema !== 1 || raw.kind !== 'bunki-library-visibility' || raw.id !== 'library-20261003-apply-cuts' ||
      typeof raw.active !== 'boolean' || !['hideIds', 'alreadyAbsentIds', 'keepIds', 'laterIds'].every(key => ids(raw[key]))) {
    throw new Error('Invalid library visibility policy');
  }
  if (raw.hideIds.some(id => raw.keepIds.includes(id) || raw.laterIds.includes(id) || raw.alreadyAbsentIds.includes(id))) {
    throw new Error('Library visibility dispositions overlap');
  }
  if (!raw.active) return null;
  const approval = raw.activationDecision;
  if (!approval || approval.authority !== 'John' || approval.synthetic !== false ||
      approval.policyId !== raw.id || !/^[0-9a-f]{64}$/.test(approval.evidenceSha256 || '') ||
      !/^[0-9a-f]{40}$/.test(approval.sourceParent || '') || !ids(approval.selectedIds) ||
      !Array.isArray(approval.hideIds) || JSON.stringify(approval.hideIds) !== JSON.stringify(raw.hideIds) ||
      !approval.textHashes || Object.keys(approval.textHashes).length !== approval.selectedIds.length ||
      approval.selectedIds.some(id => !/^[0-9a-f]{64}$/.test(approval.textHashes[id] || ''))) {
    throw new Error('Library activation decision missing or inconsistent');
  }
  return Object.freeze({ active: true, hiddenIds: Object.freeze([...raw.hideIds]) });
}

function libraryDiscoverable(row, policy) {
  return !policy?.active || !policy.hiddenIds.includes(row?.id);
}

function shelfStories(curated) {
  const standing = new Set(curated.map((p) => p.id));
  return curated.filter((p) => !(p.adaptation?.basedOn && standing.has(p.adaptation.basedOn)));
}

function shelfTallyText(list) {
  const glossary = list.filter((p) => p.source === 'isa-yasashii-glossary').length;
  if (!glossary) return tx(`読み物 ${list.length} 本`, `${list.length} articles`);
  return tx(`読み物 ${list.length} 本（うち用語集 ${glossary}）`, `${list.length} articles, ${glossary} of them short word definitions`);
}

function shelfDateline(day) {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return tx(`${y}年${m}月${d}日（${'日月火水木金土'[weekday]}）`,
    `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday]} ${d} ${MONTHS_EN[m - 1]} ${y}`);
}

function shelfCurrentDay() {
  let override = null;
  try { override = localStorage.getItem('kairo-shelf-day'); } catch { /* existing verifier seam */ }
  return /^\d{4}-\d{2}-\d{2}$/.test(override || '') && Number.isFinite(Date.parse(`${override}T00:00:00Z`))
    ? override : dayKey();
}

function shelfDailyOrder(stories, day) {
  const recent = stories.filter(p => p.source !== 'isa-yasashii-glossary').slice(0, 12);
  if (!recent.length) return stories;
  const ordinal = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
  const offset = ((ordinal * 3) % recent.length + recent.length) % recent.length;
  const leading = Array.from({ length: Math.min(3, recent.length) }, (_, i) => recent[(offset + i) % recent.length]);
  const heads = new Set(leading.map(p => p.id));
  return [...leading, ...stories.filter(p => !heads.has(p.id))];
}

function feedDate(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return tx('日付不明', 'date unavailable');
  return new Intl.DateTimeFormat(bi() ? 'en-GB' : 'ja-JP', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    timeZone: 'Asia/Tokyo', timeZoneName: 'short',
  }).format(new Date(value));
}

function publisherLink(label, url, className = '') {
  const link = el('a', className, label);
  link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}

function shelfDateLabel(day) {
  const [y, m, d] = day.split('-').map(Number);
  const age = dayAge(day);
  const when =
    age === 0 ? tx('今日', 'today') : age === 1 ? tx('昨日', 'yesterday') : age > 1 && age < 7 ? tx(`${age}日前`, `${age} days ago`) : '';
  const base = bi() ? `${d} ${MONTHS_EN[m - 1]} ${y}` : `${y}年${m}月${d}日`;
  return when ? `${base} · ${when}` : base;
}

function levelChip(p, extra = '') {
  const jlpt = p.readingFacets?.jlpt;
  const { level, authored, step } = storyLevel(p);
  const lv = levelPhrase(p.grading);
  const chip = el('span', `level-chip${extra ? ` ${extra}` : ''}`, level || (bi() ? lv.level : lv.ja));
  if (level) chip.dataset.level = step;
  chip.title = authored
    ? tx(`レベル ${authored} · 文の難しさ ${lv.ja}`, `Level ${authored} · sentences ${lv.level}`)
    : jlpt
      ? tx(`JLPT ${jlpt} 程度の語彙（目安）· 文の難しさ ${lv.ja}`, `JLPT ${jlpt} vocabulary (estimate) · sentences ${lv.level}`)
      : tx(`文の難しさ ${lv.ja}`, `sentences ${lv.level}`);
  return chip;
}

function placeSealStrip(open) {
  const { strip, anchor } = open;
  const fixedEdge = (selector, edge) => {
    const node = document.querySelector(selector);
    if (!node || !['fixed', 'sticky'].includes(getComputedStyle(node).position)) return null;
    const box = node.getBoundingClientRect();
    return box.height ? box[edge] : null;
  };
  // the glass is the visual viewport (a zoomed-out or keyboard-shortened page shows less than its layout viewport)
  const vv = window.visualViewport;
  const glassTop = vv ? vv.offsetTop : 0, glassBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const glassLeft = vv ? vv.offsetLeft : 0, glassRight = vv ? vv.offsetLeft + vv.width : window.innerWidth;
  const onPage = !!anchor.closest('#sheet');
  const scroller = onPage ? anchor.closest('#sheet') : null;
  const ceiling = Math.max(glassTop + 8, frameFoot(onPage, fixedEdge) ?? 0);
  const view = vv?.height || window.innerHeight;
  // SAVE · the strip stays under 40 % of the glass while it asks too (G5: its chooser folds its older lists behind More
  // lists to fit); only a place's words (Show) may take more
  const share = strip.querySelector('#save-place-panel') ? 0.56 : 0.4;
  strip.style.maxHeight = `${Math.max(96, Math.floor(view * share))}px`;
  // Hfix-1A · measured without its own "more" fade: in Chromium the fade's sticky foot adds 4 px of overflow, so a strip
  // seated again while it showed measured as not fitting, was cut a row short, and kept its fade (markStripMore sets it
  // again once seated)
  delete strip.dataset.more;
  strip.style.left = '0px';
  strip.style.top = '0px';
  // as wide as the glass allows (a page wider than the phone's screen still shows the strip whole)
  strip.style.maxWidth = `${Math.floor(glassRight - glassLeft - 16)}px`;
  const w = strip.offsetWidth;
  const leftOf = (word) => Math.max(glassLeft + 8, Math.min(glassRight - w - 8, word.left + word.width / 2 - w / 2));
  let word = glyphBox(anchor) || anchor.getBoundingClientRect();
  let left = leftOf(word);
  const floorAt = (x) => Math.min(glassBottom, fixedEdge('.listen-row', 'top') ?? glassBottom, fixedEdge('#primary-tabs', 'top') ?? glassBottom,
    fixedEdge('.kp-grades', 'top') ?? glassBottom, layersMarkTop(x, w) ?? glassBottom) - 8;
  let floor = floorAt(left);
  const cap = Math.max(96, Math.floor(Math.min(view * share, floor - ceiling)));
  strip.style.maxHeight = `${cap}px`;
  const h = Math.min(strip.offsetHeight, cap);
  const rect = (top, tall) => ({ left, right: left + w, top, bottom: top + tall });
  const free = (s) => !controlsUnder(rect(s.top, s.tall), strip, anchor).length;
  const seatsNow = () => {
    const below = word.top + word.height + 10, above = word.top - 10, seats = [];
    if (below + h <= floor) seats.push({ top: below, tall: h, side: 'below' });
    if (above - h >= ceiling) seats.push({ top: above - h, tall: h, side: 'above' });
    return seats.find(free) || null;
  };
  // the reading moves only as far as the strip needs to stand wholly on the glass, and never so far the word leaves it
  const scrollRoom = () => (scroller
    ? { up: scroller.scrollTop, down: scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop }
    : { up: window.scrollY, down: document.documentElement.scrollHeight - window.innerHeight - window.scrollY });
  const scrollBy = (dy) => {
    if (scroller) scroller.scrollTop += dy;
    else window.scrollTo({ top: window.scrollY + dy, behavior: 'instant' });
  };
  const remeasure = () => { word = glyphBox(anchor) || anchor.getBoundingClientRect(); left = leftOf(word); floor = floorAt(left); };
  let seat = seatsNow();
  if (!seat) {
    const room = scrollRoom();
    const moves = [];
    const downBy = Math.ceil(word.top + word.height + 10 + h - floor);
    if (downBy > 0 && downBy <= room.down && word.top - downBy >= ceiling) moves.push(downBy);
    const upBy = Math.ceil(ceiling - (word.top - 10 - h));
    if (upBy > 0 && upBy <= room.up && word.top + word.height + upBy <= floor) moves.push(-upBy);
    for (const dy of moves.sort((a, b) => Math.abs(a) - Math.abs(b))) {
      scrollBy(dy);
      remeasure();
      seat = seatsNow();
      if (seat) break;
      scrollBy(-dy);
      remeasure();
    }
  }
  if (!seat) {
    // shortened to the room before the nearest control on either side, two rows at least
    const below = word.top + word.height + 10, above = word.top - 10;
    const room = (top, tall, side) => {
      const hits = controlsUnder(rect(top, tall), strip, anchor);
      if (side === 'below') {
        const edge = Math.min(floor, ...hits.map((box) => box.top)) - 6;
        return { top, tall: Math.min(tall, edge - top), side };
      }
      const edge = Math.max(ceiling, ...hits.map((box) => box.bottom)) + 6;
      return { top: Math.max(edge, top + tall - (above - edge)), tall: Math.min(tall, above - edge), side };
    };
    const tries = [room(below, Math.max(0, Math.min(h, floor - below)), 'below'), room(Math.max(ceiling, above - h), Math.min(h, above - ceiling), 'above')]
      .filter((s) => s.tall >= 104 && free(s))
      .sort((a, b) => b.tall - a.tall);
    seat = tries[0] || null;
  }
  const origin = scroller ? scroller.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
  const scrollTop = scroller ? scroller.scrollTop : 0, scrollLeft = scroller ? scroller.scrollLeft : 0;
  if (seat) {
    open.room?.remove();
    open.room = null;
    // a strip shortened to its room ends between two rows, never across a control; what is below it scrolls inside it
    const tall = Math.floor(seat.tall);
    let fit = tall;
    if (strip.scrollHeight > tall) {
      const bottoms = [...strip.querySelectorAll('button, input, .seal-strip-status')]
        .filter((node) => node.getClientRects().length && !node.closest('[hidden]')).map((node) => node.offsetTop + node.offsetHeight);
      const rows = bottoms.filter((bottom) => bottom + 6 <= tall);
      if (rows.length) fit = Math.max(...rows) + 6;
    }
    strip.style.maxHeight = `${fit}px`;
    strip.dataset.side = seat.side;
    if (seat.side === 'above') seat.top += tall - fit;
    strip.style.left = `${Math.round(left - origin.left + scrollLeft)}px`;
    strip.style.top = `${Math.round(seat.top - origin.top + scrollTop)}px`;
    markStripMore(strip);
    return seat;
  }
  // a room of its own under the word's paragraph: nothing is laid over a control; then the reading moves the least that
  // brings the whole strip onto the glass
  // Hfix-2e · a word in the word web's plate (its nodes stand at absolute places) takes its room under the whole plate,
  // never at the top of its layer over the plate's other nodes
  const block = anchor.closest('p, li, dd, blockquote, [data-reader-prose], [data-lookup-block], .example-ja, .sent-reader, .ww-plate') || anchor.parentElement;
  if (!open.room) {
    open.room = el('div', 'seal-strip-room');
    open.room.setAttribute('aria-hidden', 'true');
    block.after(open.room);
  }
  const tall = Math.floor(Math.min(h, cap, floor - ceiling));
  open.room.style.height = `${Math.ceil(tall) + 12}px`;
  let box = open.room.getBoundingClientRect();
  const past = box.top + 6 + tall - floor, before = ceiling - (box.top + 6);
  if (past > 0) scrollBy(Math.min(past, scrollRoom().down));
  else if (before > 0) scrollBy(-Math.min(before, scrollRoom().up));
  remeasure();
  box = open.room.getBoundingClientRect();
  const placed = scroller ? scroller.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
  const placedTop = scroller ? scroller.scrollTop : 0, placedLeft = scroller ? scroller.scrollLeft : 0;
  strip.dataset.side = 'room';
  strip.style.maxHeight = `${tall}px`;
  strip.style.left = `${Math.round(left - placed.left + placedLeft)}px`;
  strip.style.top = `${Math.round(box.top + 6 - placed.top + placedTop)}px`;
  markStripMore(strip);
  return { top: box.top + 6, tall, side: 'room' };
}

function readerReadingMissText(form = '') {
  if (dictionaryAnsweredForm(form) && dictionaryRowsForForm(form).length) return tx('この読みの辞書項目はありません。', 'No dictionary entry for this reading.');
  return readerGlossMissText(form);
}

async function resolveReadingPlace(anchor) {
  if (!anchor.source.sourceId.startsWith('bundled-reading:')) return null;
  const id = anchor.source.sourceId.slice('bundled-reading:'.length);
  let p = D.passages.find((entry) => entry.id === id);
  if (!p && !D.archive && window.__CORRIDOR_STANDALONE__ !== true) {
    await ensureArchiveIndex();
    p = D.passages.find((entry) => entry.id === id);
  }
  if (!p) return null;
  if (!p.tokens) await ensureArticle(p);
  const module = await ensureReadingPositionModule();
  const film = D.filmSources?.get(p);
  const original = film ? film.original() : p;
  const resolved = await module.resolveBundledReadingAnchor(original, anchor);
  if (!resolved) return null;
  if (!film) return { p, ...resolved };
  if (film.original(resolved.index) !== original) return null;
  const start = film.text(original.text.slice(0, resolved.start)).length;
  const surface = original.tokens[resolved.index].s;
  if (!p.text.startsWith(surface, start)) return null;
  return { p, index: resolved.index, start, end: start + surface.length };
}

function refreshReadingPlacesSurface() {
  const container = document.getElementById('record-reading-places');
  if (container?.isConnected) updateReadingPlaces(container);
}

function renderPublisherContextSelection(main, saved, body) {
  renderTextSourceContextSelection(main, saved, body, false);
}

function openReferenceEntry(entry, invoker) {
  const target = entry.canonicalTarget;
  const origin = S.stack.at(-1)?.from;
  go({ t: target ? target.type : 'reference', id: target ? target.id : entry.key,
    ...(target?.reading ? { reading: target.reading } : {}), ...(origin ? { from: origin } : {}),
    referenceEntry: entry }, { invoker });
}

function renderReferenceMetadata(container, entry) {
  if (entry.type === 'word' && entry.variants?.length) {
    for (const variant of entry.variants) {
      const text = [variant.reading, variant.meanings?.join('; ')].filter(Boolean).join(' — ');
      container.append(el('p', 'reference-source-sense', text));
      container.append(el('p', 'sense-pos', [variant.source, variant.sourceId, variant.level].filter(Boolean).join(' · ')));
    }
  }
  const grouped = new Map();
  const labels = { on: '音読み', kun: '訓読み', meanings: tx('意味', 'meanings'), completeMeanings: tx('辞書の全語義', 'complete dictionary meanings'),
    radicalSchemes: tx('辞書の部首分類', 'dictionary radical classifications'), strokeCount: tx('画数', 'stroke count'),
    readings: tx('すべての読み', 'every reading'), officialReadings: tx('常用漢字表の読み', 'Jōyō table readings') };
  for (const [field, credit] of Object.entries(entry.metadataSources || {})) {
    if (credit.source === 'kanji' || credit.source === 'kmeta') continue;
    const source = `${credit.source} · ${credit.sourceId}`;
    if (!grouped.has(source)) grouped.set(source, []);
    grouped.get(source).push(labels[field] || field);
  }
  for (const [source, fields] of grouped) container.append(el('p', 'sense-pos', `${fields.join('・')} · ${source}`));
}

function referenceCollectionChip(label, collectionId) {
  const translated = collectionId.startsWith('kanken:') ? `Kanji Kentei ${kankenGradeLabel(collectionId.slice(7))}` : label;
  const shown = tx(label, translated);
  const chip = el('button', 'pool-tag cat-chip', shown);
  chip.type = 'button';
  chip.dataset.referenceDoor = collectionId;
  chip.setAttribute('aria-label', tx(`${label} の参考書庫をひらく`, `open ${shown} in the reference library`));
  chip.addEventListener('click', () => openReferenceCollection(collectionId, chip));
  return chip;
}

function renderReferenceNode(sheet, node) {
  const entry = node.referenceEntry;
  sheet.append(withEn(el('p', 'eyebrow', '収録資料の項目'), 'reference-only source record', 'en-inline'));
  sheet.append(el('h2', 'headword', entry.missingGlyph
    ? tx(`字形未収録 (${entry.id})`, `Glyph not supplied (${entry.id})`)
    : entry.text || entry.id));
  const displayReadings = entry.displayReadings || entry.readings;
  sheet.append(el('p', 'reading', displayReadings?.length
    ? displayReadings.join('・')
    : entry.reading || tx('読みなし', 'No reading')));
  const meanings = entry.type === 'kanji' ? entry.completeMeanings || entry.meanings : entry.meanings;
  sheet.append(el('p', 'gloss', meanings?.length
    ? meanings.join('; ')
    : tx('意味未収録', 'Meaning not supplied')));
  if (entry.type === 'kanji') {
    const readings = el('dl', 'kv');
    readings.append(el('dt', null, '音読み'), el('dd', null, (entry.displayOn || entry.on)?.join('・') || tx('未収録', 'Not supplied')), el('dt', null, '訓読み'), el('dd', null, (entry.displayKun || entry.kun)?.join('・') || tx('未収録', 'Not supplied')));
    sheet.append(readings);
    const tableStatus = joyoOnNote(entry.id, entry.displayOn || entry.on);
    if (tableStatus) sheet.append(tableStatus);
    if (entry.strokeCount != null) sheet.append(el('p', 'sense-pos', tx(`${entry.strokeCount} 画`, `${entry.strokeCount} strokes`)));
    renderKanjiClassifications(sheet, entry.id, node);
  }
  renderReferenceMetadata(sheet, entry);
  renderReferenceConnections(sheet, entry);
  sheet.append(el('p', 'sense-pos', (entry.levelSources || []).map((source) => `${source.source}: ${/級/u.test(source.level) ? tx(source.level, kankenGradeLabel(source.level)) : source.level}`).join(' · ')));
  for (const source of entry.sourceRecords || []) {
    const info = el('p', 'sense-pos', `${source.sourceId} · ${source.form || ''} · ${source.level || ''}`);
    // Consult the source only on an explicit link. No glyph images or
    // dictionaries are fetched in the reference browsing path.
    if (source.url && /^https:\/\//.test(source.url)) {
      const link = el('a', null, tx(' 出典の項目を開く', ' Open source record'));
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      info.append(link);
    }
    sheet.append(info);
  }
  sheet.append(el('p', 'note', tx(
    'この項目は参考資料にはありますが、学習用の項目データは未収録です。My Study への登録はまだできません。読み・意味などの未収録情報は推測で補っていません。',
    'This source record is available for reference, but its study-entry data is not bundled. It cannot yet be added to My Study. Missing readings or meanings have not been guessed.',
  )));
}

function shelfBodyToken() {
  return `${S.query?.trim() || ''}\u0000${dictionaryQueryToken(S.query)}\u0000${JSON.stringify(S.shelfFilters || null)}\u0000${S.shelfShownDefs || 0}\u0000${shelfCurrentDay()}`;
}

function searchRowShownByCore(e, core) {
  if (!core || !e?.seq || core.w !== e.w || core.r !== e.r || core.g !== e.g) return false;
  return dictionaryHomographChoices(core.id).some(
    (choice) => choice.enabledOnCore && String(choice.row[0]) === String(e.seq) && choice.summary[0] === e.reading,
  );
}

function catalogLabel(by, value) {
  if (by === 'classical-radical') return `${D.radInfo?.[value]?.c || value} ${D.radInfo?.[value]?.name || ''}`.trim();
  if (by === 'strokes') return tx(`${value} 画`, `${value} strokes`);
  if (by === 'kanken') return tx(`漢検 ${value}`, `Kanji Kentei ${kankenGradeLabel(value)}`);
  if (by === 'jlpt') return `JLPT ${value}`;
  return String(value);
}

function catalogEn(by, value) {
  if (by === 'classical-radical') return 'KANJIDIC2 dictionary classification';
  if (by === 'strokes') return `${value}-stroke kanji`;
  if (by === 'kanken') return `Kanji Kentei ${kankenGradeLabel(value)} kanji`;
  if (by === 'jlpt') return `JLPT ${value} kanji`;
  return '';
}

function catalogMatch(by, value) {
  if (by === 'classical-radical') return classicalRadicalHits(value);
  const out = [];
  for (const [c, k] of Object.entries(D.kanji)) {
    const hit =
      by === 'strokes'
        ? k.st === value
        : by === 'kanken'
          ? k.kk === value
          : by === 'jlpt'
            ? D.kmeta?.[c]?.jlpt === value
            : false;
    if (hit) out.push(c);
  }
  out.sort(
    (a, b) =>
      (D.kanji[a].kr || 9999) - (D.kanji[b].kr || 9999) || D.kanji[a].st - D.kanji[b].st || a.localeCompare(b),
  );
  return out;
}

function catalogChip(ja, en, by, value, from) {
  // Level categories share one exhaustive collection; other categories
  // retain their existing canonical catalog (for example stroke count).
  if (by === 'kanken') return referenceCollectionChip(ja, `kanken:${value}`);
  if (by === 'jlpt') return referenceCollectionChip(ja, `jlpt-kanji:${value}`);
  const chip = el('button', 'pool-tag cat-chip', bi() && en ? en : ja);
  chip.type = 'button';
  chip.setAttribute('aria-label', tx(`${ja} の漢字をすべて見る`, `see every ${en} kanji`));
  chip.addEventListener('click', () => go({ t: 'catalog', id: `${by}:${value}`, by, value, from }, { invoker: chip }));
  return chip;
}

function renderCatalogNode(sheet, node) {
  const { by, value } = node;
  if (by === 'classical-radical') { renderRadicalPage(sheet, node); return; }
  const chars = catalogMatch(by, value);
  sheet.append(withEn(el('h1', 'view-title', catalogLabel(by, value)), catalogEn(by, value), 'en-inline'));
  sheet.append(
    el('p', 'gloss', tx(`このくくりの漢字 — 全 ${chars.length} 字`, `every kanji in this group — all ${chars.length}`)),
  );
  if (!chars.length) {
    sheet.append(el('div', 'sem-empty', tx('この層に該当する字がない。', 'No kanji in this layer match.')));
    return;
  }
  const grid = el('div', 'cat-grid');
  for (const c of chars) grid.append(kanjiTile(c, node));
  sheet.append(grid);
}

/** One kanji in a list of kanji: the character, how it is read, what it means. */
function kanjiTile(c, node, { reading = false } = {}) {
  const record = D.kanji[c] || kanjiReference(c);
  const cell = el('button', 'cat-cell');
  cell.type = 'button';
  cell.dataset.kanji = c;
  cell.append(el('span', 'cat-glyph', c));
  if (reading) {
    const said = [...(record?.on || []).slice(0, 1), ...(record?.kun || []).slice(0, 1)]
      .map((r) => String(r).replace(/[.．-]/gu, '')).filter(Boolean).join('・');
    if (said) { const line = el('span', 'cat-read', said); line.lang = 'ja'; cell.append(line); }
  }
  cell.append(el('span', 'cat-mean', reading ? shortMeaning(c, record) : kanjiReferenceView(c, record).meanings.join('; ')));
  cell.addEventListener('click', () => go({ t: 'kanji', id: c, from: node.from }, { invoker: cell }));
  return cell;
}

function shortMeaning(c, record) {
  return String(kanjiReferenceView(c, record).meanings[0] || '').split(/[;,]/u)[0].replace(/\s*\(.*$/u, '').trim();
}

/** The one page of a radical: every 土 in the app opens it. Its name as a learner says it (つちへん, 土偏), what it
 * means, where it stands; then every kanji filed under it, the everyday ones first, then the other kanji it is a part of. */
/** Whether this kanji's own radical stands on its left; null when its strokes cannot say. */
function radicalAt(c) {
  const number = kanjiReferenceRows()?.classical?.get(c);
  return radicalStandsLeft(D.radInfo?.[number], D.strokes?.[c], mainParts(c)[0] || '');
}

/** Every part a kanji is written with, and the parts of those parts. */
function kanjiPartsDeep(c) {
  const all = new Set();
  const walk = (ch) => {
    for (const part of [...(D.kanji?.[ch]?.parts || []), ...mainParts(ch)]) if (!all.has(part) && part !== c) { all.add(part); walk(part); }
  };
  walk(c);
  return all;
}

/** How a kanji's radical is called where it stands in that kanji: { number, glyph, form, name, english, count }. */
function radicalInKanji(c) {
  const row = D.radInfo?.[kanjiReferenceRows()?.classical?.get(c)];
  const rad = describeRadical(row);
  if (!rad || rad.glyph === c) return null;
  const written = kanjiPartsDeep(c);
  const left = radicalAt(c) === true;
  const atFoot = !!rad.foot && !left && written.has(rad.foot.form);
  const form = atFoot ? rad.foot.form : rad.form && (written.has(rad.form) || left) ? rad.form : rad.glyph;
  const plain = rad.form ? form === rad.glyph : radicalAt(c) === false;
  // A dictionary classification need not be a separate visible shape. Ask only about a part that shows.
  const visible = left || written.has(form) || written.has(rad.glyph);
  return { ...rad, form, name: atFoot ? rad.foot.name : plain && rad.base ? rad.base : rad.name, left, visible,
    // Match Finder and the family page. The separate button for the radical is still one member.
    count: classicalRadicalHits(rad.number).length };
}

// Keep a search with its open sheet, including a trip into a kanji and Back.
// No search text, scroll position or view choice goes into a learner record.
const radicalBrowseState = new WeakMap();

function radicalDictionaryEntries(number) {
  const classical = kanjiReferenceRows()?.classical;
  if (!classical) return [];
  return D.referenceExtra.kanjiFacts.filter(([c]) => classical.get(c) === number);
}

function radicalEntryMatches([c, meanings], query) {
  const key = query.trim().toLowerCase();
  return !key || c === key || meanings.some((m) => m.toLowerCase().includes(key));
}

function radicalDictionary(sheet, node, members) {
  const rows = radicalDictionaryEntries(node.value);
  if (!rows.length) return;
  const state = radicalBrowseState.get(node) || { open: !!node.dictionary, query: '' };
  radicalBrowseState.set(node, state);
  const panel = el('details', 'radical-dictionary');
  const summary = el('summary', '', tx(`漢和字典の全${rows.length}字を見る`, `Extended Kangxi dictionary · ${rows.length} kanji`));
  panel.append(summary);
  sheet.append(panel);
  let mounted = false;
  const mount = () => {
    if (mounted) return;
    mounted = true;
    // Lead with the same characters as Finder, then the rest of the dictionary.
    const first = new Map(members.map((c, i) => [c, i]));
    rows.sort(([a], [b]) => (first.get(a) ?? first.size) - (first.get(b) ?? first.size));
    const tools = el('div', 'radical-filter');
    const input = el('input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.placeholder = tx('漢字か英語の意味を入力', 'Kanji or English meaning');
    input.setAttribute('aria-label', tx('部首内で漢字か英語の意味を検索', 'Filter this radical by kanji or English meaning'));
    input.value = state.query;
    const count = el('span', 'radical-matches');
    count.setAttribute('role', 'status');
    tools.append(input, count);
    const grid = el('div', 'radical-characters');
    const buttons = rows.map(([c, meanings]) => {
      const button = el('button', 'radical-character', c);
      button.type = 'button';
      button.id = 'radical-entry-' + c.codePointAt(0);
      button.dataset.kanji = c;
      button.title = meanings.join('; ');
      button.setAttribute('aria-label', c + ' · ' + button.title);
      button.addEventListener('click', () => go({ t: 'kanji', id: c, from: node.from }, { invoker: button }));
      grid.append(button);
      return button;
    });
    const filter = () => {
      state.query = input.value;
      let found = 0;
      for (const [i, row] of rows.entries()) {
        buttons[i].hidden = !radicalEntryMatches(row, state.query);
        if (!buttons[i].hidden) found++;
      }
      count.textContent = found
        ? tx(`${found}字`, found === 1 ? '1 match' : `${found} matches`)
        : tx('該当なし', 'No matches');
    };
    input.addEventListener('input', filter);
    filter();
    panel.append(tools, grid);
  };
  panel.addEventListener('toggle', () => {
    state.open = panel.open;
    if (panel.open) mount();
  });
  // Back restores scroll and the initiating character before the next toggle event.
  if (state.open) { panel.open = true; mount(); }
}

const RADICAL_SVG_NS = 'http://www.w3.org/2000/svg';

function radicalSvgNode(tag, attrs = {}) {
  const svgEl = document.createElementNS(RADICAL_SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) svgEl.setAttribute(key, String(value));
  return svgEl;
}

function buildRadicalCardSvg(c, paths, targetIndices) {
  const svg = radicalSvgNode('svg', {
    class: 'rad-svg',
    viewBox: '0 0 109 109',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const targetSet = new Set(targetIndices || []);
  // Paint non-radical strokes first, then target radical strokes on top so
  // vermilion radical lines stay unbroken across crossings.
  paths.forEach((d, idx) => {
    if (targetSet.has(idx)) return;
    const p = radicalSvgNode('path', { d, class: 'rad-stroke rad-stroke-rest' });
    p.dataset.strokeIndex = String(idx);
    p.dataset.radicalStroke = 'false';
    svg.append(p);
  });
  paths.forEach((d, idx) => {
    if (!targetSet.has(idx)) return;
    const p = radicalSvgNode('path', { d, class: 'rad-stroke rad-stroke-target' });
    p.dataset.strokeIndex = String(idx);
    p.dataset.radicalStroke = 'true';
    svg.append(p);
  });
  svg.dataset.kanji = c;
  svg.dataset.highlighted = String(targetSet.size);
  return svg;
}

function appendEquationText(container, text, targetGlyph, cousinGlyph) {
  const glyphs = [targetGlyph, cousinGlyph].filter(Boolean);
  if (!glyphs.length) {
    container.textContent = text;
    return;
  }
  const arrowIdx = text.indexOf('→');
  const lhs = arrowIdx >= 0 ? text.slice(0, arrowIdx) : text;
  const rhs = arrowIdx >= 0 ? text.slice(arrowIdx) : '';
  const appendHighlighted = (segment) => {
    let cursor = 0;
    for (let i = 0; i < segment.length; i++) {
      const ch = segment[i];
      if (ch === targetGlyph || (cousinGlyph && ch === cousinGlyph)) {
        if (i > cursor) container.append(document.createTextNode(segment.slice(cursor, i)));
        const mark = el('span', ch === targetGlyph ? 'rad-eq-target' : 'rad-eq-cousin', ch);
        mark.lang = 'ja';
        container.append(mark);
        cursor = i + 1;
      }
    }
    if (cursor < segment.length) container.append(document.createTextNode(segment.slice(cursor)));
  };
  appendHighlighted(lhs);
  if (rhs) {
    const out = el('span', 'rad-eq-result', rhs);
    container.append(out);
  }
}

function buildRadicalCard(c, node, rad, { cluster, savedEntry, isCore, isClassical }) {
  const record = D.kanji[c] || kanjiReference(c);
  const cell = el('button', 'cat-cell radical-card');
  cell.type = 'button';
  cell.dataset.kanji = c;
  cell.dataset.core = String(Boolean(isCore));
  cell.dataset.saved = String(Boolean(savedEntry));
  if (cluster?.kind) cell.dataset.clusterKind = cluster.kind;

  const paths = D.strokes?.[c] || radicalHeroStrokes(c, null, D.strokes);
  const standsLeft = isClassical ? radicalAt(c) === true : false;
  const atFoot = Boolean(isClassical && rad.foot && radicalInKanji(c)?.form === rad.foot.form);
  if (Array.isArray(paths) && paths.length) {
    const targetIndices = radicalStrokeIndices(c, paths, rad, { isClassical, standsLeft, atFoot });
    cell.dataset.renderMode = 'svg';
    cell.dataset.highlightedStrokes = targetIndices.join(',');
    cell.append(buildRadicalCardSvg(c, paths, targetIndices));
  } else {
    cell.dataset.renderMode = 'glyph';
    const fallback = el('span', 'cat-glyph', c);
    fallback.lang = 'ja';
    cell.append(fallback);
  }

  const said = [...(record?.on || []).slice(0, 1), ...(record?.kun || []).slice(0, 1)]
    .map((r) => String(r).replace(/[.．-]/gu, ''))
    .filter(Boolean)
    .join('・');
  if (said) {
    const line = el('span', 'cat-read', said);
    line.lang = 'ja';
    cell.append(line);
  }
  const meanText = shortMeaning(c, record);
  if (meanText) cell.append(el('span', 'cat-mean', meanText));

  const eq = kanjiSemanticEquation(c, rad, {
    kanjiMap: D.kanji,
    mainPartsFn: mainParts,
    partGlossFn: partGloss,
    shortMeaningFn: shortMeaning,
    lang: bi() ? 'en' : 'ja',
  });
  if (eq?.text) {
    const anatomy = el('span', 'rad-anatomy');
    appendEquationText(anatomy, eq.text, rad.glyph, cluster?.cousinGlyph || '');
    cell.append(anatomy);
  }

  if (savedEntry) {
    const primaryWord = savedEntry.words?.[0] || '';
    const extraCount = savedEntry.words?.length > 1 ? savedEntry.words.length - 1 : 0;
    const tagText = primaryWord
      ? extraCount
        ? `${primaryWord} +${extraCount}`
        : primaryWord
      : tx('保存済み', 'Saved');
    const tag = el('span', 'rad-saved-tag', tagText);
    if (primaryWord) tag.lang = 'ja';
    tag.dataset.savedWord = primaryWord || c;
    cell.append(tag);
  }

  const ariaParts = [c, said, meanText];
  if (savedEntry?.words?.[0]) ariaParts.push(tx(`保存語 ${savedEntry.words[0]}`, `in saved word ${savedEntry.words[0]}`));
  cell.setAttribute('aria-label', ariaParts.filter(Boolean).join(' · '));
  cell.addEventListener('click', () => go({ t: 'kanji', id: c, from: node.from }, { invoker: cell }));
  return cell;
}

function buildRadicalHeroStage(glyphEl, namesEl, node, rad, shown, browseState) {
  const stages = radicalOriginStages(rad.number, rad);
  const heroPaths = radicalHeroStrokes(rad.glyph, shown, D.strokes);
  const hasOrigin = Array.isArray(stages) && stages.length > 1;
  const hasStroke = Array.isArray(heroPaths) && heroPaths.length > 0;
  if (!hasOrigin && !hasStroke) return;

  glyphEl.classList.add('has-micro-toggles');
  const stageBox = el('div', 'radical-stage');
  stageBox.lang = 'ja';
  const stageGlyph = el('span', 'radical-stage-glyph', shown);
  stageBox.append(stageGlyph);

  // Replace raw text content of glyphEl with structured stage + micro-toggles.
  glyphEl.textContent = '';
  glyphEl.append(stageBox);

  let originNoteEl = null;
  if (hasOrigin) {
    originNoteEl = el('p', 'radical-origin-note');
    originNoteEl.hidden = true;
    originNoteEl.setAttribute('role', 'status');
  }

  let originIndex = Number.isInteger(browseState.originIndex) ? browseState.originIndex % (stages?.length || 1) : 0;
  let strokeTimer = null;
  let strokeBtn = null;
  let originBtn = null;

  const stopStrokeTimer = () => {
    if (strokeTimer) {
      clearTimeout(strokeTimer);
      strokeTimer = null;
    }
    if (strokeBtn) strokeBtn.setAttribute('aria-pressed', 'false');
    delete glyphEl.dataset.strokeAnim;
  };

  const renderOriginStage = (idx, announce = false) => {
    stopStrokeTimer();
    originIndex = stages ? idx % stages.length : 0;
    browseState.originIndex = originIndex;
    const current = stages?.[originIndex];
    stageBox.replaceChildren();
    if (!current || current.id === 'modern') {
      glyphEl.dataset.originStage = 'modern';
      stageBox.append(el('span', 'radical-stage-glyph', shown));
      if (originBtn) {
        originBtn.setAttribute('aria-pressed', 'false');
        originBtn.textContent = tx('由来', 'Origin');
        originBtn.setAttribute('aria-label', tx('甲骨文・小篆の成り立ちを見る', 'Cycle glyph origin: Oracle Bone, Seal, Modern'));
      }
      if (originNoteEl) {
        if (announce && current) {
          originNoteEl.textContent = tx(current.noteJa, current.noteEn);
          originNoteEl.hidden = false;
        } else {
          originNoteEl.hidden = true;
        }
      }
      return;
    }
    glyphEl.dataset.originStage = current.id;
    const svg = radicalSvgNode('svg', {
      class: 'radical-origin-svg',
      viewBox: current.viewBox || '0 0 100 100',
      role: 'img',
      'aria-label': tx(`${shown} の${current.labelJa}`, `${shown} in ${current.labelEn} script`),
    });
    for (const d of current.paths || []) {
      svg.append(radicalSvgNode('path', { d, class: `radical-origin-path is-${current.id}` }));
    }
    stageBox.append(svg);
    if (originBtn) {
      originBtn.setAttribute('aria-pressed', 'true');
      originBtn.textContent = tx(current.labelJa, current.id === 'oracle' ? 'Oracle' : 'Seal');
      originBtn.setAttribute('aria-label', tx(`現在：${current.labelJa}。クリックして次へ`, `Showing ${current.labelEn}. Click to cycle`));
    }
    if (originNoteEl) {
      originNoteEl.textContent = tx(current.noteJa, current.noteEn);
      originNoteEl.hidden = false;
    }
  };

  const playHeroStrokes = () => {
    if (!hasStroke) return;
    stopStrokeTimer();
    originIndex = 0;
    browseState.originIndex = 0;
    glyphEl.dataset.originStage = 'modern';
    if (originBtn) {
      originBtn.setAttribute('aria-pressed', 'false');
      originBtn.textContent = tx('由来', 'Origin');
    }
    if (originNoteEl) originNoteEl.hidden = true;

    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const svg = radicalSvgNode('svg', {
      class: 'radical-hero-svg',
      viewBox: '0 0 109 109',
      role: 'img',
      'aria-label': tx(`${shown} の筆順（${heroPaths.length}画）`, `Stroke order animation for ${shown} (${heroPaths.length} strokes)`),
    });
    const ghost = radicalSvgNode('g', { class: 'radical-hero-ghost' });
    const ink = radicalSvgNode('g', { class: 'radical-hero-ink' });
    const stepMs = 360;
    const drawMs = 400;
    heroPaths.forEach((d, i) => {
      ghost.append(radicalSvgNode('path', { d }));
      const p = radicalSvgNode('path', {
        d,
        pathLength: '100',
        class: reduced ? 'radical-hero-stroke is-instant' : 'radical-hero-stroke',
      });
      if (!reduced) {
        p.style.animationDuration = `${drawMs}ms`;
        p.style.animationDelay = `${i * stepMs}ms`;
      }
      ink.append(p);
    });
    svg.append(ghost, ink);
    stageBox.replaceChildren(svg);
    glyphEl.dataset.strokeAnim = reduced ? 'done' : 'playing';
    if (strokeBtn) strokeBtn.setAttribute('aria-pressed', 'true');
    if (!reduced) {
      const totalMs = heroPaths.length * stepMs + drawMs + 680;
      strokeTimer = setTimeout(() => {
        strokeTimer = null;
        if (!glyphEl.isConnected) return;
        delete glyphEl.dataset.strokeAnim;
        stageBox.replaceChildren(el('span', 'radical-stage-glyph', shown));
        if (strokeBtn) strokeBtn.setAttribute('aria-pressed', 'false');
      }, totalMs);
    }
  };

  if (hasOrigin) {
    originBtn = el('button', 'radical-micro-toggle radical-origin-toggle', tx('由来', 'Origin'));
    originBtn.type = 'button';
    originBtn.dataset.radicalToggle = 'origin';
    originBtn.setAttribute('aria-pressed', 'false');
    originBtn.setAttribute('aria-label', tx('甲骨文・小篆の成り立ちを見る', 'Cycle glyph origin: Oracle Bone, Seal, Modern'));
    originBtn.addEventListener('click', () => renderOriginStage((originIndex + 1) % stages.length, true));
    glyphEl.append(originBtn);
  }
  if (hasStroke) {
    strokeBtn = el('button', 'radical-micro-toggle radical-stroke-toggle', tx('筆順', 'Stroke'));
    strokeBtn.type = 'button';
    strokeBtn.dataset.radicalToggle = 'stroke';
    strokeBtn.setAttribute('aria-pressed', 'false');
    strokeBtn.setAttribute('aria-label', tx(`${shown} の書き順を再生（${heroPaths.length}画）`, `Play ${heroPaths.length}-stroke draw animation for ${shown}`));
    strokeBtn.addEventListener('click', () => playHeroStrokes());
    glyphEl.append(strokeBtn);
  }

  if (hasOrigin && originIndex > 0) renderOriginStage(originIndex, false);
  return { originNoteEl };
}

function buildRadicalTwinsRow(node, rad) {
  const twins = radicalConfusableTwins(rad.number, D.radInfo);
  if (!twins.length) return null;
  const row = el('div', 'radical-twins');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', tx('まぎらわしい部首', 'Often confused with'));
  row.append(el('span', 'radical-twins-label', tx('まぎらわしい部首', 'Often confused with')));
  for (const twin of twins) {
    const btn = el('button', 'radical-twin');
    btn.type = 'button';
    btn.dataset.twinRadical = String(twin.number);
    btn.dataset.twinGlyph = twin.glyph;
    const glyphSpan = el('span', 'radical-twin-glyph', twin.glyph);
    glyphSpan.lang = 'ja';
    const metaSpan = el('span', 'radical-twin-meta', tx(twin.hintJa, twin.hintEn));
    btn.append(glyphSpan, metaSpan);
    btn.setAttribute('aria-label', tx(`${twin.glyph}（${twin.hintJa}）の部首ページを開く`, `Open radical ${twin.glyph} (${twin.hintEn})`));
    btn.addEventListener('click', () => {
      go({ t: 'catalog', id: `classical-radical:${twin.number}`, by: 'classical-radical', value: twin.number, from: node.from }, { invoker: btn });
    });
    row.append(btn);
  }
  return row;
}

function renderRadicalPage(sheet, node) {
  const row = D.radInfo?.[node.value];
  const rad = describeRadical(row);
  if (!rad) { sheet.append(el('div', 'sem-empty', tx('この部首はこの層にない。', 'This radical is not in this layer.'))); return; }
  sheet.classList.add('radical-page');
  const richView = typeof groupRadicalMembers === 'function' && typeof document === 'object' && typeof document.createElementNS === 'function';
  const browseState = richView
    ? (radicalBrowseState.get(node) || { open: !!node.dictionary, query: '', lens: 'all', showAnatomy: false, originIndex: 0, collapsed: {} })
    : null;
  if (browseState) {
    browseState.lens ||= 'all';
    browseState.collapsed ||= {};
    radicalBrowseState.set(node, browseState);
  }
  const hero = el('div', 'radical-hero');
  const atFoot = rad.foot && node.form === rad.foot.form;
  const shown = atFoot ? rad.foot.form : rad.form ? node.form || rad.form : rad.glyph;
  const glyph = el('div', 'radical-glyph', shown);
  glyph.lang = 'ja';
  const names = el('div', 'radical-names');
  const title = el('h1', 'view-title radical-name', atFoot ? rad.foot.name : rad.name);
  title.lang = 'ja';
  title.dataset.uiContent = 'learning';
  names.append(title);
  const writtenName = atFoot ? rad.foot.written : rad.written;
  if (writtenName) { const written = el('p', 'radical-written', writtenName); written.lang = 'ja'; written.dataset.uiContent = 'learning'; names.append(written); }
  const english = rad.english ? `${rad.english[0].toUpperCase()}${rad.english.slice(1)}` : '';
  const explainLeft = row.posEn === 'left' && rad.base && !atFoot;
  let place = rad.placeEn ? tx(`漢字の${rad.placeJa}部首。`, `The part that ${rad.placeEn} of a kanji.`) : '';
  if (explainLeft) {
    const base = `${rad.glyph}（${rad.base}）`;
    place = rad.form
      ? tx(`${base}は左側では「${rad.form}」と書き、「${rad.name}」と呼ぶ。`, `On the left, ${base} is written ${rad.form} and called ${rad.name}.`)
      : tx(`${base}は左側では「${rad.name}」と呼ばれる。`, `On the left, ${base} is called ${rad.name}.`);
  }
  names.append(el('p', 'radical-meaning', bi() ? `${english} radical` : tx(english, english)));
  if (place && !atFoot) names.append(el('p', 'radical-place', place));
  if (!explainLeft && rad.form && rad.form !== rad.glyph) {
    names.append(el('p', 'radical-place', tx(`もとの形は${rad.glyph}。部首では${rad.form}と書く。`, `A form of ${rad.glyph}, written ${rad.form} as a part.`)));
  }
  if (rad.foot) {
    names.append(el('p', 'radical-place', tx(`字の下では${rad.foot.form}と書き、${rad.foot.name}という。`, `Along the bottom it is written ${rad.foot.form} and called ${rad.foot.name}.`)));
  }
  const heroStage = richView ? buildRadicalHeroStage(glyph, names, node, rad, shown, browseState) : null;
  if (heroStage?.originNoteEl) names.append(heroStage.originNoteEl);
  const twinsRow = richView ? buildRadicalTwinsRow(node, rad) : null;
  if (twinsRow) names.append(twinsRow);
  if (D.kanji[rad.glyph]) {
    const self = el('button', 'chip radical-self', tx(`「${rad.glyph}」の字を見る ›`, `${rad.glyph} as a kanji of its own ›`));
    self.type = 'button';
    self.addEventListener('click', () => go({ t: 'kanji', id: rad.glyph, from: node.from }, { invoker: self }));
    names.append(self);
  }
  hero.append(glyph, names);
  sheet.append(hero);

  const state = kanjiFactsState();
  kanjiFactsStatus(sheet, state, 'catalog-facts-retry', () => { if (sheet.isConnected) render(); });
  if (state !== 'complete') return;
  const members = classicalRadicalHits(node.value);
  const chars = members.filter((c) => c !== rad.glyph);
  // In legacy minimal mode, keep the Finder total & top dictionary order for existing unit contracts.
  if (!richView && D.referenceExtra) radicalDictionary(sheet, node, members);
  if (!richView && chars.length) {
    const count = members.length === chars.length
      ? tx(`全${members.length}字`, `${members.length} kanji`)
      : tx(`全${members.length}字（${rad.glyph}とほか${chars.length}字）`,
        `${members.length} kanji · ${rad.glyph} and ${chars.length} ${chars.length === 1 ? 'other' : 'others'}`);
    names.append(el('p', 'radical-place radical-total', tx('字引 · ', 'Finder · ') + count));
  }
  const rank = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const level = (c) => D.kmeta?.[c]?.jlpt || '';
  const order = (a, b) => (rank[level(a)] ?? 9) - (rank[level(b)] ?? 9) || (D.kanji[a]?.kr || 9999) - (D.kanji[b]?.kr || 9999) ||
    (D.kanji[a]?.st ?? 99) - (D.kanji[b]?.st ?? 99) || (a < b ? -1 : 1);
  const everyday = chars.filter((c) => rank[level(c)] !== undefined && D.kanji[c]);
  const rest = chars.filter((c) => !everyday.includes(c));
  // へん is the name of a part standing on the left; the same part under 堂 or inside 圧 is called by its plain name
  const left = everyday.filter((c) => radicalAt(c) === true);
  const foot = rad.foot ? everyday.filter((c) => radicalInKanji(c)?.form === rad.foot.form) : [];
  const elsewhere = everyday.filter((c) => !left.includes(c) && !foot.includes(c));
  const filed = new Set([...chars, rad.glyph, rad.form]);
  const inside = [...new Set([rad.glyph, rad.form].flatMap((part) => D.radicals?.[part]?.kanji || []))]
    .filter((c) => !filed.has(c) && D.kanji[c]);

  if (!richView) {
    const section = (ja, en, list, id) => {
      if (!list.length) return;
      const head = withEn(el('p', 'eyebrow', ja), en, 'en-inline');
      head.dataset.sec = id;
      const grid = el('div', 'cat-grid radical-grid');
      for (const c of [...list].sort(order)) grid.append(kanjiTile(c, node, { reading: true }));
      sheet.append(head, grid);
    };
    if (rad.base && left.length && elsewhere.length) {
      section(`${rad.name}（左がわ）— ${left.length}字`, `${rad.name} · on the left · ${left.length}`, left, 'radical-everyday');
      if (foot.length) section(`${rad.foot.name}（下）— ${foot.length}字`, `${rad.foot.form} ${rad.foot.name} · along the bottom · ${foot.length}`, foot, 'radical-foot');
      section(`${rad.base}（ほかの場所）— ${elsewhere.length}字`, `${rad.base} · anywhere else · ${elsewhere.length}`, elsewhere, 'radical-elsewhere');
    } else section(`${rad.name}の漢字 — ${everyday.length}字`, `Kanji with ${rad.name} · ${everyday.length}`, everyday, 'radical-everyday');
    section(`ほかの${rad.name}の漢字 — ${rest.length}字`, `Less common · ${rest.length}`, rest, 'radical-rest');
    section(`${rad.glyph}が中にある漢字 — ${inside.length}字`, `${rad.glyph} inside other kanji · ${inside.length}`, inside, 'radical-inside');
    return;
  }

  const classicalMap = kanjiReferenceRows()?.classical || null;
  const clusters = groupRadicalMembers({
    rad, chars, everyday, rest, inside, left, foot, elsewhere,
    kanjiMap: D.kanji || {}, classicalMap,
  });
  const savedMap = typeof S === 'object' && S ? savedWordsByKanji(S) : new Map();
  const classicalSet = new Set(chars);

  const allCards = [];
  const clusterViews = [];
  let totalCount = 0;
  let coreCount = 0;
  let savedCount = 0;

  for (const cluster of clusters) {
    const sorted = [...cluster.chars].sort(order);
    if (!sorted.length) continue;
    const panel = el('details', 'radical-cluster');
    panel.dataset.clusterId = cluster.id;
    panel.dataset.clusterKind = cluster.kind;
    panel.open = browseState.collapsed[cluster.id] !== true && cluster.defaultOpen !== false;
    panel.addEventListener('toggle', () => {
      browseState.collapsed[cluster.id] = !panel.open;
    });

    const summary = el('summary', 'radical-cluster-head');
    summary.dataset.sec = cluster.id;
    const labelSpan = el('span', 'radical-cluster-title', tx(cluster.titleJa, cluster.titleEn));
    const countSpan = el('span', 'radical-cluster-count', String(sorted.length));
    summary.append(labelSpan, countSpan);
    panel.append(summary);

    if (cluster.noteEn || cluster.noteJa) {
      panel.append(el('p', 'radical-cluster-note', tx(cluster.noteJa || '', cluster.noteEn || '')));
    }

    const grid = el('div', 'cat-grid radical-grid');
    const cards = [];
    for (const c of sorted) {
      const isCore = isCoreN5ToN3(c, D);
      const savedEntry = savedMap.get(c) || null;
      totalCount++;
      if (isCore) coreCount++;
      if (savedEntry) savedCount++;
      const card = buildRadicalCard(c, node, rad, {
        cluster,
        savedEntry,
        isCore,
        isClassical: classicalSet.has(c),
      });
      grid.append(card);
      cards.push({ card, isCore, hasSaved: Boolean(savedEntry) });
      allCards.push(card);
    }
    panel.append(grid);
    clusterViews.push({ panel, countSpan, total: sorted.length, cards });
  }

  // Learner Lens Filter Bar + Progressive Meaning Breakdown Toggle
  const toolbar = el('div', 'radical-toolbar');
  const lensBar = el('div', 'radical-lens-bar');
  lensBar.setAttribute('role', 'group');
  lensBar.setAttribute('aria-label', tx('表示する漢字を絞り込む', 'Filter kanji'));
  const lensDefs = [
    { id: 'all', ja: 'すべて', en: 'All', count: totalCount },
    { id: 'core', ja: 'N5–N3 基礎', en: 'N5–N3 Core', count: coreCount },
    { id: 'saved', ja: '保存した語', en: 'My Saved Words', count: savedCount },
  ];
  const lensButtons = new Map();
  const emptyNote = el('div', 'radical-lens-empty');
  emptyNote.hidden = true;
  const emptyText = el('p', 'radical-lens-empty-text');
  const resetLens = el('button', 'chip radical-lens-reset', tx('すべて表示', 'Show all'));
  resetLens.type = 'button';
  emptyNote.append(emptyText, resetLens);

  const applyLens = (lens) => {
    browseState.lens = lens;
    sheet.dataset.radicalLens = lens;
    for (const [id, btn] of lensButtons) {
      const active = id === lens;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    }
    let visibleTotal = 0;
    for (const cv of clusterViews) {
      let visibleInCluster = 0;
      for (const item of cv.cards) {
        const show = lens === 'all' || (lens === 'core' ? item.isCore : item.hasSaved);
        item.card.hidden = !show;
        if (show) visibleInCluster++;
      }
      cv.panel.hidden = visibleInCluster === 0;
      cv.countSpan.textContent = lens === 'all' ? String(cv.total) : `${visibleInCluster} / ${cv.total}`;
      visibleTotal += visibleInCluster;
    }
    emptyNote.hidden = visibleTotal > 0;
    if (visibleTotal === 0) {
      emptyText.textContent = lens === 'saved'
        ? tx(`「${rad.glyph}」を含む保存済みの語はまだありません。読み物や辞書で保存した語がここに並びます。`,
          `No saved words use ${rad.glyph} yet. Words you save while reading or looking up appear here.`)
        : tx(`「${rad.glyph}」に該当する N5–N3 の基本漢字はありません。`,
          `No N5–N3 core kanji appear under ${rad.glyph}.`);
    }
  };

  for (const def of lensDefs) {
    const btn = el('button', 'radical-lens-pill');
    btn.type = 'button';
    btn.dataset.radicalLens = def.id;
    btn.append(el('span', 'radical-lens-label', tx(def.ja, def.en)), el('span', 'radical-lens-count', String(def.count)));
    btn.addEventListener('click', () => applyLens(def.id));
    lensButtons.set(def.id, btn);
    lensBar.append(btn);
  }
  resetLens.addEventListener('click', () => applyLens('all'));

  const anatomyToggle = el('button', 'radical-anatomy-toggle');
  anatomyToggle.type = 'button';
  anatomyToggle.dataset.radicalAnatomyToggle = '';
  anatomyToggle.textContent = tx('成り立ちを表示', 'Show Meaning Breakdown');
  const applyAnatomy = (on) => {
    browseState.showAnatomy = Boolean(on);
    sheet.dataset.showAnatomy = String(browseState.showAnatomy);
    anatomyToggle.setAttribute('aria-pressed', String(browseState.showAnatomy));
    anatomyToggle.classList.toggle('is-active', browseState.showAnatomy);
  };
  anatomyToggle.addEventListener('click', () => applyAnatomy(!browseState.showAnatomy));
  toolbar.append(lensBar, anatomyToggle);

  if (allCards.length) sheet.append(toolbar);
  for (const cv of clusterViews) sheet.append(cv.panel);
  sheet.append(emptyNote);
  // Place extended Kangxi dictionary cleanly at the foot as a reference appendix
  // (reclaims fold height and avoids contradicting [All N] counts above the clusters).
  if (D.referenceExtra) radicalDictionary(sheet, node, members);

  applyAnatomy(browseState.showAnatomy);
  applyLens(browseState.lens);
}

function articleFingerprint(p) {
  const text = (p?.tokens || []).map((token) => String(token?.s || '')).join('');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
  const level = storyLevel(p).step;
  return { src: hash.toString(16).padStart(8, '0'), chars: [...text].filter((ch) => !/\s/u.test(ch)).length,
    level: /^N[1-5]$/u.test(level) ? level : null };
}

function articleReadChars(articleId, record = S, p = null) {
  const root = readHelpReadable(record.readHelp) ? record.readHelp : null;
  const row = root && owns(root.articles, articleId) ? root.articles[articleId] : null;
  if (row && owns(row, 'done') && finiteNumber(row.chars)) return row.chars;
  const passage = p || D.passages?.find((entry) => entry.id === articleId) || null;
  if (passage?.tokens?.length) return articleFingerprint(passage).chars;
  return finiteNumber(passage?.chars) ? passage.chars : null;
}

function readerChoiceMatch(choice, rows) {
  // R2 · an inflected token is matched as its dictionary form read the text's way (choice.form, choice.reading)
  const base = choice.form || choice.b || '';
  const spelled = READER_KANJI.test(base);
  const key = (spelled || READER_KANA.test(base) ? base : choice.r) || '';
  const reading = spelled ? '' : kataToHira(key);
  const by = spelled ? 'spelling' : 'reading';
  if (!key || (!spelled && !reading)) return { by, key, rows: [] };
  const collect = (fits) => {
    const found = [];
    for (const row of rows) {
      const k = row[5].findIndex((kana, index) => fits(row, kana, index));
      if (k < 0) continue;
      // a kana match is shown under a spelling its own reading permits (垂れ for だれ,
      // not the entry's kana head たれ), or as itself when it is kana only (ダレ)
      const head = spelled ? base : row[4].find((form) => readerReadingFits(row, k, form)) || row[5][k];
      found.push({ seq: String(row[0]), head, reading: row[5][k], gloss: readerSummaryFor(row, k, head)[2] });
    }
    return found;
  };
  if (!spelled) return { by, key, rows: collect((row, kana) => kataToHira(kana) === reading) };
  const written = (row, kana, index) => readerReadingFits(row, index, base);
  // an uninflected token's own reading is evidence: 産 read さん in 産巣日 is not ウブ.
  // An inflected one (分かっ for 分かる) says nothing about the dictionary form's reading by itself; R2: the reading
  // derived from it (choice.reading) is the dictionary form's
  const surface = choice.form ? kataToHira(choice.reading || '') : choice.s === base ? kataToHira(choice.r || '') : '';
  if (!surface) return { by, key, rows: collect(written) };
  const matching = collect((row, kana, index) => written(row, kana, index) && kataToHira(kana) === surface);
  if (matching.length) return { by, key, rows: matching };
  // no entry of this spelling carries the text's reading (the tokenizer may be wrong, or the word a
  // fragment): its entries are offered as explicit candidates under their own readings — never opened
  // for the learner, never called absent (産 is listed, as うぶ). With no entry at all, it is absent.
  const offered = collect(written);
  return offered.length ? { by, key, rows: offered, mismatch: (choice.form ? choice.reading : choice.r) || surface } : { by, key, rows: [] };
}

function readerEntryNode(token, index, p) {
  // R · the entry the token's own reading names, as its slip showed it (readingToken): 年 read ねん opens ねん's
  // entry; before the full dictionary answers, a core spelling carries the reading and its sheet resolves it.
  // R2 · the page is the door's: an inflected word's dictionary form read the text's way (its entry, or its D11 choice
  // matched by that reading), a sound change's entry by the entry's own reading, a lone kanji's page
  const door = readingToken(token);
  if (door.kanjiOnly) return { t: 'kanji', id: door.b, from: { passage: p.id, index } };
  // R3 · the page marks the sense its text uses (senseDoor)
  const node = { t: 'word', id: door.b, from: { passage: p.id, index }, ctxScope: 'sent',
    ...(door.sense?.seq ? { sense: wordSenseRef(door.sense) } : {}) };
  const own = tokenReading(door);
  if (door.seq) return { ...node, seq: door.seq, reading: door.r || own };
  // R2 · an unfit door (a verb read like the quick dictionary's noun) never opens that noun's page: it is matched like a
  // word the quick dictionary lacks (D11), by its reading
  if (D.dict[door.b] && readingAsksIndex(door.b, own) && !door.unfit) return { ...node, reading: own };
  if (D.dict[door.b] && !door.unfit) return node;
  node.readerChoice = { passage: p.id, index, s: token.s, b: token.b, r: token.r || '', state: 'pending',
    ...(door !== token ? { form: door.b, reading: own } : {}) };
  return node;
}

function readerChoiceTokenHolds(choice) {
  if (S.view !== 'reader' || S.passageId !== choice.passage) return false;
  const token = D.passages?.find((p) => p.id === choice.passage)?.tokens?.[choice.index];
  return !!token && token.s === choice.s && token.b === choice.b && (token.r || '') === choice.r;
}

function renderReaderChoice(sheet, node) {
  const choice = node.readerChoice;
  const head = el('h2', 'headword');
  head.append(document.createTextNode(node.id));
  sheet.append(head);
  // R2 · an inflected word's page reads as its dictionary form is read in the text (おい → おく), never the surface's ruby
  const shownReading = choice.form ? choice.reading : choice.r;
  if (shownReading) sheet.append(el('p', 'reading', shownReading));
  const box = el('div', 'reader-choice');
  box.id = 'reader-choice';
  box.dataset.state = choice.state;
  if (choice.by) box.dataset.by = choice.by;
  if (choice.state === 'pending') {
    // the existing opening line: the index opens off the main thread
    box.append(el('p', 'dictionary-opening', tx('語義と用法をひらいています…', 'Opening complete senses and usage…')));
    queueMicrotask(() => resolveReaderChoice(node));
  } else if (choice.state === 'unavailable') {
    const warning = el('p', 'dictionary-warning', tx(
      '全辞書をひらけないため、この語に合う項目を選べない。読み物と簡易辞書はそのまま使える。',
      'The full dictionary could not be opened, so no entry can be matched to this word. The reader and its quick dictionary still work.',
    ));
    warning.id = 'reader-choice-unavailable';
    const retry = biLabel('button', 'dictionary-retry', 'もう一度ひらく', 'try the full dictionary again');
    retry.type = 'button';
    retry.id = 'reader-choice-retry';
    retry.addEventListener('click', () => {
      if (S.stack.at(-1) !== node || choice.state !== 'unavailable') return;
      choice.state = 'pending';
      render();
    });
    box.append(warning, retry);
  } else if (choice.state === 'moved') {
    const moved = el('p', 'dictionary-warning', tx(
      '辞書をひらく間に本文が変わったため、この語は照合していない。本文からもう一度ひらいてください。',
      'The text changed while the dictionary opened, so this word was not matched. Open it again from the text.',
    ));
    moved.id = 'reader-choice-moved';
    box.append(moved);
  } else if (choice.state === 'none') {
    // name what was actually missing: no entry for the form at all; a listed spelling no reading is
    // permitted for (田ぼ, Codex D11 r4 review); or no entry read the way a kana base is
    const none = el('p', 'gloss absent', !choice.formRows
      ? tx('この語は辞書にない。', 'This word is not in the dictionary.')
      : choice.by === 'spelling'
        ? tx('辞書にこの書き方は載っているが、この書き方で読める項目はない。', 'The dictionary lists this spelling, but no entry permits a reading for it.')
      : choice.key
        ? tx(`辞書に、読み「${choice.key}」の項目はない。`, `No dictionary entry is read ${choice.key}.`)
        : tx('この語には読みがないため、辞書の項目と照合できない。', 'This word carries no reading, so it cannot be matched to a dictionary entry.'));
    none.id = 'reader-choice-none';
    box.append(none);
  } else if (choice.state === 'choose') {
    const title = withEn(
      el('p', 'reader-choice-title', '候補から選ぶ（この文での意味は確かめてください）'),
      'Choose the word — check it fits this sentence',
      'en-inline',
    );
    title.id = 'reader-choice-title';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-labelledby', title.id);
    box.append(title);
    if (choice.mismatch) {
      const mismatch = el('p', 'dictionary-warning', tx(
        `辞書に、この書き方で読み「${choice.mismatch}」の項目はない。別の読みの項目：`,
        `No entry with this spelling is read ${choice.mismatch}. Entries with other readings:`,
      ));
      mismatch.id = 'reader-choice-mismatch';
      box.append(mismatch);
    }
    for (const candidate of choice.candidates) {
      const button = el('button', 'reader-choice-row');
      button.type = 'button';
      button.id = `reader-choice-${candidate.seq}`;
      button.dataset.readerChoice = candidate.seq;
      button.setAttribute('aria-label', [candidate.head, candidate.reading, candidate.gloss].filter(Boolean).join(' · '));
      const stack = el('span', 'row-stack');
      const word = el('span', 'row-word');
      word.append(document.createTextNode(candidate.head), el('span', 'row-reading', candidate.reading));
      stack.append(word);
      if (candidate.gloss) stack.append(el('span', 'row-gloss', candidate.gloss));
      const arrow = el('span', 'row-go', '›');
      arrow.setAttribute('aria-hidden', 'true');
      button.append(stack, arrow);
      button.addEventListener('click', () => {
        if (S.stack.at(-1) !== node) return;
        // the article token keeps its identity (id, from); the chosen entry
        // rides only as seq/reading, exactly as a homograph door opens one
        go({
          t: 'word', id: node.id, seq: candidate.seq, reading: candidate.reading, matchedHead: candidate.head,
          matchedGloss: candidate.gloss || null,
          from: node.from, ctxScope: 'sent',
          readerChoice: {
            passage: choice.passage, index: choice.index, s: choice.s, b: choice.b, r: choice.r,
            by: choice.by, key: choice.key, state: 'chosen',
          },
        }, { invoker: button });
      });
      box.append(button);
    }
    if (choice.total > choice.candidates.length) {
      box.append(el('p', 'reader-choice-more', tx(
        `候補 ${choice.total} 件のうち ${choice.candidates.length} 件を表示`,
        `Showing ${choice.candidates.length} of ${choice.total} candidates`,
      )));
    }
  }
  box.append(readerCaptureReason(node));
  sheet.append(box);
}

function renderReaderChoiceNote(sheet, node) {
  const choice = node.readerChoice;
  const note = el('div', 'reader-choice-note');
  note.id = 'reader-choice-note';
  note.dataset.seq = String(node.seq);
  note.dataset.state = choice.state;
  if (choice.by) note.dataset.by = choice.by;
  const single = choice.by === 'spelling'
    ? tx(`表記「${choice.key}」の項目はこれ一つ（この文での意味は確かめてください）`, `The one entry written ${choice.key} — check it fits this sentence`)
    : tx(`読み「${choice.key}」の項目はこれ一つ（この文での意味は確かめてください）`, `The one entry read ${choice.key} — check it fits this sentence`);
  note.append(el('p', null, choice.state === 'single'
    ? single
    : tx('候補から選んだ項目（この文での意味は確かめてください）', 'Chosen from the candidates — check it fits this sentence')));
  note.append(readerCaptureReason(node));
  sheet.append(note);
}

/** Keep the catalogue's film references readable without moving any saved token positions. */
function catalogFilmDisplay(p) {
  if (p?.source !== 'bunki-original-reading-catalog' || !/^bunki-essay-n[12]-/u.test(p.id)) return p;
  const changes = {};
  const embedded = (left = '', right = '') => /[\p{Script=Latin}\d_]$/u.test(left) || /^[\p{Script=Latin}\d_]/u.test(right);
  for (const field of ['text', 'snippet']) {
    if (typeof p[field] !== 'string') continue;
    const line = p[field].replace(/(動画|映像)（V[1-5]）/gu, '$1').replace(/V[1-5]/gu, (code, i, text) => {
      if (embedded(text[i - 1], text[i + 2])) return code;
      if (text.slice(i - 2, i) === '動画') return '';
      return text[i - 1] === 'の' ? '動画' : 'この映像';
    });
    if (line !== p[field]) changes[field] = line;
  }

  const empty = () => ({ s: '', b: '', f: [], p: '補助記号', r: '', c: false });
  const noun = (s, r) => ({ s, b: s, f: [{ t: s, r }], p: '名詞', r, c: false });
  const tokens = p.tokens || [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].s !== 'V' || !/^[1-5]$/u.test(tokens[i + 1]?.s)) continue;
    const before = tokens[i - 1]?.s, after = tokens[i + 2]?.s;
    if (embedded(before, after)) continue;
    const next = changes.tokens ??= tokens.slice();
    if (before === '（' && after === '）' && ['動画', '映像'].includes(tokens[i - 2]?.s)) {
      for (let at = i - 1; at <= i + 2; at += 1) next[at] = empty();
    } else if (before === '動画' || before === 'の') {
      next[i] = before === 'の' ? noun('動画', 'どうが') : empty();
      next[i + 1] = empty();
    } else {
      next[i] = { s: 'この', b: 'この', f: [{ t: 'この' }], p: '連体詞', r: 'この', c: false };
      next[i + 1] = noun('映像', 'えいぞう');
    }
  }
  return Object.keys(changes).length ? { ...p, ...changes } : p;
}

/* These six readings discuss the same short film. Keep the editorial source code off the page. */
function jinguFilm(id) {
  const url = 'https://www.youtube.com/watch?v=IprA5aUY9oI';
  switch (id) {
    case 'bunki-graded-n3-feel-jingu-forest':
      return {
        url, titleEn: 'A Walk Through the Forest of Ise Jingu',
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」に映る森を歩くつもりで、木々の間の光や水の音に注目してみよう。',
        en: 'Follow the light between the trees and listen for water in Ise Jingu’s short film “Musuhi Digest”.',
      };
    case 'bunki-graded-n3-musubi-visual':
      return {
        url, titleEn: 'Sky, Earth and Prayer at Ise Jingu',
        ja: '伊勢神宮の映像「産霊（むすひ）ダイジェスト」では、木々の間の空、流れる水、祈る人の手がどうつながるだろう。',
        en: 'What connects the sky between the trees, flowing water and hands at prayer in Ise Jingu’s short film “Musuhi Digest”?',
      };
    case 'bunki-essay-n2-feel-jingu-musubi':
      return {
        url, titleEn: 'Musuhi in Ise Jingu’s Film of Forest, Water and Prayer',
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」は、水の流れや人の手の動きで、命が生まれる力をどう表すのだろう。',
        en: 'How can flowing water and hands at work suggest the power to bring life into being? Look for both in Ise Jingu’s short film “Musuhi Digest”.',
      };
    case 'bunki-essay-n2-prayer-on-screen':
      return {
        url, titleEn: 'How Ise Jingu Films a Prayer',
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」で、人がお辞儀をする場面を見てみよう。そのしぐさから、祈る人の心はどこまで伝わるだろう。',
        en: 'Watch the bows and pauses in Ise Jingu’s short film “Musuhi Digest”. How much can a camera tell us about a person at prayer?',
      };
    case 'bunki-essay-n1-sacred-media':
      return {
        url, titleEn: 'How Ise Jingu Makes a Place Feel Sacred on Film',
        ja: '伊勢神宮の映像「産霊（むすひ）ダイジェスト」で、水面の光や木の揺れをカメラが追う時間に注目したい。何がその場を神聖に感じさせるのか。',
        en: 'How long does the camera linger on light reflected in water? This essay explores how Ise Jingu’s film “Musuhi Digest” creates a sense of the sacred.',
      };
    case 'bunki-essay-n1-ise-time':
      return {
        url, titleEn: 'The Rhythm of Time at Ise Jingu',
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」に何度も現れる水の流れや手の動きから、神宮に流れる時間を考える。',
        en: 'Look for the recurring images of flowing water and hands at work in Ise Jingu’s film “Musuhi Digest”. How do they change your sense of time?',
      };
    default: return null;
  }
}

export { kanjiPartsDeep, radicalInKanji, radicalDictionaryEntries, renderRadicalPage, levelPhrase, libraryVisibilityPolicy, libraryDiscoverable, shelfStories, shelfTallyText, shelfDateline, shelfCurrentDay, shelfDailyOrder, feedDate, publisherLink, shelfDateLabel, levelChip, placeSealStrip, readerReadingMissText, resolveReadingPlace, refreshReadingPlacesSurface, renderPublisherContextSelection, openReferenceEntry, renderReferenceMetadata, referenceCollectionChip, renderReferenceNode, shelfBodyToken, searchRowShownByCore, catalogLabel, catalogEn, catalogMatch, catalogChip, renderCatalogNode, articleFingerprint, articleReadChars, readerChoiceMatch, readerEntryNode, readerChoiceTokenHolds, renderReaderChoice, renderReaderChoiceNote, catalogFilmDisplay, jinguFilm };
