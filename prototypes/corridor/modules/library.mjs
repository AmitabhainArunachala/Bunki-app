/** library seam: split out of corridor.js (G3); now edited here directly. */
import { kanjiReferenceRows, D, kanjiLevelNumber, learnerLevel, levelDistance, nearLevelFirst, openPassage, MONTHS_EN, READER_KANA, READER_KANJI, S, bi, biLabel, controlsUnder, el, ensureArchiveIndex, ensureArticle, ensureReadingPositionModule, finiteNumber, frameFoot, glyphBox, go, kankenGradeLabel, kataToHira, layersMarkTop, openReferenceCollection, owns, readHelpReadable, readerReadingFits, readerSummaryFor, render, renderReferenceConnections, renderTextSourceContextSelection, resolveReaderChoice, tx, updateReadingPlaces, withEn } from '../corridor.js';
import { wordSenseRef } from './word-guide.mjs';
import { readerCaptureReason } from './capture.mjs';
import { dictionaryAnsweredForm, dictionaryHomographChoices, dictionaryQueryToken, dictionaryRowsForForm, ensureDictionaryRowsForForm, ensureSense, readerGlossMissText, readerJoinedToken, readingAsksIndex, readingToken, readingTokenEntry, readyTokenReading, tokenReading } from './dictionary.mjs';
import { byNewest, dayAge, dayKey } from './drift.mjs';
import { describeRadical, radicalStandsLeft } from './kanji-parts.mjs';
import { mountRadicalRoomHero, radicalRoomTileGlyph, renderRadicalRoomAlikes, renderRadicalRoomFold } from './radical-room.mjs';
import { markStripMore } from './word-entry.mjs';
import { classicalRadicalHits, joyoOnNote, kanjiFactsState, kanjiFactsStatus, kanjiReference, kanjiReferenceView, mainParts, renderKanjiClassifications, storyLevel } from './worlds.mjs';

/** One article of the older news, the same card wherever it stands. */
function archiveRow(a) {
  const row = el('button', 'archive-row shelf-row');
  row.type = 'button';
  row.dataset.passage = a.id;
  const head = el('div', 'archive-row-head');
  const lv = levelPhrase(a.grading);
  const meta = el('div', 'archive-row-meta shelf-row-meta');
  meta.append(el('span', 'level-chip', bi() ? lv.level : lv.ja));
  meta.append(el('span', null, `${a.date || ''} · ${a.chars}字${owns(S.readDone, a.id) ? ' · 読了' : ''}`));
  head.append(meta, el('span', 'archive-row-title shelf-title', a.title));
  if (bi() && a.titleEn) head.append(el('span', 'archive-row-title-en shelf-row-line', a.titleEn));
  row.append(head, el('i', 'shelf-row-chev'));
  row.addEventListener('click', () => openPassage(a.id));
  return row;
}

/** The slider's level for the readability band an older article's card names (the archive has no level of its own). */
const BAND_LEVEL = { 初級前半: 5, 初級後半: 4, 中級前半: 3, 中級後半: 2, 上級前半: 1, 上級後半: 1 };

/** Kept out of the row near the level: no swimsuit or gravure stories, no crimes against people, no bare result tables, and 45031 for its
 * coarse jokes; all of them stay in the list itself. */
const NOT_NEAR_LEVEL = new Set([45137, 45128, 45031, 45224, 45221, 45216, 45197, 45048, 45114, 7172].map((id) => `wikinews:${id}`));

/** The older articles near the level (M10): at most three, the nearest first, the newest first among the equally near.
 * None without a level, or where fewer than three stand within one step of it. */
function nearArchive(articles, level) {
  const step = (a) => BAND_LEVEL[a.grading?.signals?.jreadability?.band];
  const near = level ? articles.filter((a) => levelDistance(step(a), level) <= 1 && !NOT_NEAR_LEVEL.has(a.id)) : [];
  return near.length < 3 ? [] : nearLevelFirst(near.sort(byNewest), step, level).slice(0, 3);
}

function archiveNear(articles) {
  const level = learnerLevel(), near = nearArchive(articles, level);
  if (!near.length) return null;
  const sec = el('section', 'shelf-sec'), head = el('div', 'shelf-sec-head'), sheet = el('div', 'shelf-sheet');
  sec.dataset.nearLevel = level;
  head.append(el('h2', 'eyebrow shelf-sec-title', tx('選んだレベルに近い記事', 'Near your level')));
  sheet.append(...near.map(archiveRow));
  sec.append(head, sheet);
  return sec;
}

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

/** The six readings of a day, drawn from the shelf by the date alone, so they are the same on every device and others
 * tomorrow: only reviewed readings, nothing awaiting verification, no news older than three years, never the lead, at most
 * three from one difficulty band. With a level chosen (M10) the draw leans to it, nearest first, the day's own order among
 * the equally near; no N5 or N4 reading is marked reviewed, so those with no review open are drawn too. Drawn from the
 * folded stories: an easier rewrite never stands apart from its original. */
function shelfDailySix(stories, { day, lead = null, level = null }) {
  const step = (p) => Number(storyLevel(p).step.slice(1)) || null;
  const year = Number(day.slice(0, 4));
  const stale = (p) => /wikinews/u.test(p.source || '') && Number(String(p.date || '').slice(0, 4)) < year - 3;
  const reviewed = (p) => p.review === 'approved' || (level && !p.review && !p.libraryCandidate && step(p) >= 4);
  const pool = stories.filter((p) => p.source !== 'isa-yasashii-glossary' && reviewed(p) && !p.pendingVerification && !stale(p) && p.id !== lead?.id);
  let seed = 0;
  for (const ch of day) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  // a seeded permutation of the whole pool, then the band cap: every candidate is considered once
  let x = seed || 1;
  for (let i = pool.length - 1; i > 0; i -= 1) {
    x = (x * 1103515245 + 12345) >>> 0;
    const j = x % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picks = [];
  const perBand = new Map();
  for (const p of nearLevelFirst(pool, step, level)) {
    if (picks.length >= 6) break;
    const band = p.grading?.signals?.jreadability?.band || 'unbanded';
    if ((perBand.get(band) || 0) >= 3) continue;
    perBand.set(band, (perBand.get(band) || 0) + 1);
    picks.push(p);
  }
  return picks;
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

/** The chooser's older lists step behind "More lists" until the strip shows all it asks without a scroll of its own. Asked
 * again once the strip stands on the page: before that nothing can be measured, and with his own lists the first strip
 * stood cut, its Full entry, Save the sentence and Copy below its fold. */
function fitSealLists(open, chooser) {
  const { strip } = open;
  if (!chooser || !strip.isConnected) return;
  const before = strip.getBoundingClientRect().height;
  chooser.fold(() => strip.scrollHeight > strip.clientHeight + 1);
  if (strip.getBoundingClientRect().height !== before || strip.scrollHeight <= strip.clientHeight + 1) placeSealStrip(open);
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
  // what stands over the foot: on a word's page the frame's own lower edge (under it is the page's dock: Unknown, Not sure,
  // Know it, Make a card), in a room the row Saved today stands in, which floats over the stations
  const page = onPage ? document.querySelector('#sheet[data-sheet-frame]') : null;
  const pageFloor = page?.clientTop ? page.getBoundingClientRect().top + page.clientTop + page.clientHeight : glassBottom;
  const savedRow = onPage ? null : document.getElementById('saved-row')?.getBoundingClientRect();
  const rowFloor = savedRow?.height ? savedRow.top : glassBottom;
  const floorAt = (x) => Math.min(glassBottom, pageFloor, rowFloor, fixedEdge('.listen-row', 'top') ?? glassBottom, fixedEdge('#primary-tabs', 'top') ?? glassBottom,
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
  // a strip that has taken a room of its own keeps it until it closes: a seat measured while the room stands is free only
  // because of the room, and taking the room away slid the page's buttons under the strip once the pick was made
  if (open.room && !open.room.isConnected) open.room = null;
  let seat = open.room ? null : seatsNow();
  if (!seat && !open.room) {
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
  if (!seat && !open.room) {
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
  // the strip's place inside a page counts from the page's padding edge: its frame's borders hold the bar and the dock
  // (mountSheetFrame), and left out of the sum they set the strip a bar's height too low, on buttons and behind the dock
  const originOf = () => {
    if (!scroller) return { left: -window.scrollX, top: -window.scrollY };
    const box = scroller.getBoundingClientRect();
    return { left: box.left + scroller.clientLeft, top: box.top + scroller.clientTop };
  };
  const origin = originOf();
  const scrollTop = scroller ? scroller.scrollTop : 0, scrollLeft = scroller ? scroller.scrollLeft : 0;
  if (seat) {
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
    // a word's page sets its sections in an order of their own (rooms/words.css): the room keeps its paragraph's place in it
    open.room.style.order = getComputedStyle(block).order;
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
  const placed = originOf();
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
    'これはまだ学習に追加できません。',
    'This one can’t be added to My Study yet.',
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
  const glyph = el('span', 'cat-glyph', c);
  if (typeof radicalRoomTileGlyph === 'function') radicalRoomTileGlyph(glyph, c, node, D.strokes);
  cell.append(glyph);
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
  const summary = el('summary', '', tx(`字典で全${rows.length}字を見る`, `Full dictionary · ${rows.length} kanji`));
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

/** The glyph a classical radical's page shows: the form its door named, else the radical's usual form as a part. */
function radicalPageGlyph(rad, node) {
  const atFoot = rad.foot && node.form === rad.foot.form;
  return atFoot ? rad.foot.form : rad.form ? node.form || rad.form : rad.glyph;
}

/** M6 · what a classical radical's page saves: the radical as a part card, under the glyph the page shows when the
 * parts record names it, else under another of its forms the record names. Null when the record names none of them. */
function radicalPageCard(node) {
  const row = D.radInfo?.[node?.value];
  const rad = describeRadical(row);
  if (!rad) return null;
  const id = [radicalPageGlyph(rad, node), rad.glyph, row.c, row.var].find((glyph) => glyph && D.radicals?.[glyph]);
  return id ? { t: 'radical', id } : null;
}

function renderRadicalPage(sheet, node) {
  const row = D.radInfo?.[node.value];
  const rad = describeRadical(row);
  if (!rad) { sheet.append(el('div', 'sem-empty', tx('この部首はこの層にない。', 'This radical is not in this layer.'))); return; }
  sheet.classList.add('radical-page');
  const hero = el('div', 'radical-hero');
  const atFoot = rad.foot && node.form === rad.foot.form;
  const shown = radicalPageGlyph(rad, node);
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
  if (D.kanji[rad.glyph]) {
    const self = el('button', 'chip radical-self', tx(`「${rad.glyph}」の字を見る ›`, `${rad.glyph} as a kanji of its own ›`));
    self.type = 'button';
    self.addEventListener('click', () => go({ t: 'kanji', id: rad.glyph, from: node.from }, { invoker: self }));
    names.append(self);
  }
  hero.append(glyph, names);
  sheet.append(hero);
  if (typeof mountRadicalRoomHero === 'function') {
    mountRadicalRoomHero(glyph, shown, D.strokes, tx(`${shown}の書き順`, `${shown} stroke order`));
  }
  const alikeSlot = el('div', 'radical-alikes');
  sheet.append(alikeSlot);
  if (typeof renderRadicalRoomAlikes === 'function') {
    renderRadicalRoomAlikes(alikeSlot, node, shown, tx, go, (num) => {
      const r = describeRadical(D.radInfo?.[num]);
      return r ? radicalPageGlyph(r, { value: num }) : '';
    }, (num) => D.radInfo?.[num]?.name || '');
  }

  const state = kanjiFactsState();
  kanjiFactsStatus(sheet, state, 'catalog-facts-retry', () => { if (sheet.isConnected) render(); });
  if (state !== 'complete') return;
  const members = classicalRadicalHits(node.value);
  const chars = members.filter((c) => c !== rad.glyph);
  if (D.referenceExtra) radicalDictionary(sheet, node, members);
  // The finder counts the radical itself when it is a member. Its own button sits above the groups.
  if (chars.length) {
    const count = members.length === chars.length
      ? tx(`全${members.length}字`, `${members.length} kanji`)
      : tx(`全${members.length}字（${rad.glyph}とほか${chars.length}字）`,
        `${members.length} kanji · ${rad.glyph} and ${chars.length} ${chars.length === 1 ? 'other' : 'others'}`);
    names.append(el('p', 'radical-place radical-total', tx('字引 · ', 'Finder · ') + count));
  }
  const rank = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const level = (c) => D.kmeta?.[c]?.jlpt || '';
  // M10 · in each group the kanji nearest the learner's level (by Kanken grade) come first; nothing is removed
  const learner = typeof learnerLevel === 'function' ? learnerLevel() : null;
  const far = (c) => (learner ? levelDistance(kanjiLevelNumber(c), learner) : 0);
  const order = (a, b) => far(a) - far(b) || (rank[level(a)] ?? 9) - (rank[level(b)] ?? 9) || (D.kanji[a]?.kr || 9999) - (D.kanji[b]?.kr || 9999) ||
    (D.kanji[a]?.st ?? 99) - (D.kanji[b]?.st ?? 99) || (a < b ? -1 : 1);
  const sections = [];
  const section = (ja, en, list, id) => {
    if (!list.length) return;
    const head = withEn(el('p', 'eyebrow', ja), en, 'en-inline');
    head.dataset.sec = id;
    head.dataset.uiContentValue = [rad.name, rad.base, rad.glyph, rad.form, rad.foot?.form, rad.foot?.name].filter(Boolean).join('|');
    const sorted = [...list].sort(order);
    sections.push({ head, id, list: sorted, tiles: sorted.map((c) => kanjiTile(c, node, { reading: true })) });
  };
  const everyday = chars.filter((c) => rank[level(c)] !== undefined && D.kanji[c]);
  const rest = chars.filter((c) => !everyday.includes(c));
  // へん is the name of a part standing on the left; the same part under 堂 or inside 圧 is called by its plain name
  const left = everyday.filter((c) => radicalAt(c) === true);
  const foot = rad.foot ? everyday.filter((c) => radicalInKanji(c)?.form === rad.foot.form) : [];
  const elsewhere = everyday.filter((c) => !left.includes(c) && !foot.includes(c));
  if (rad.base && left.length && elsewhere.length) {
    section(`${rad.name}（左がわ）— ${left.length}字`, `${rad.name} · on the left · ${left.length}`, left, 'radical-everyday');
    if (foot.length) section(`${rad.foot.name}（下）— ${foot.length}字`, `${rad.foot.form} ${rad.foot.name} · along the bottom · ${foot.length}`, foot, 'radical-foot');
    section(`${rad.base}（ほかの場所）— ${elsewhere.length}字`, `${rad.base} · anywhere else · ${elsewhere.length}`, elsewhere, 'radical-elsewhere');
  } else section(`${rad.name}の漢字 — ${everyday.length}字`, `Kanji with ${rad.name} · ${everyday.length}`, everyday, 'radical-everyday');
  section(`ほかの${rad.name}の漢字 — ${rest.length}字`, `Less common · ${rest.length}`, rest, 'radical-rest');
  const filed = new Set([...chars, rad.glyph, rad.form]);
  const inside = [...new Set([rad.glyph, rad.form].flatMap((part) => D.radicals?.[part]?.kanji || []))]
    .filter((c) => !filed.has(c) && D.kanji[c]);
  section(`${rad.glyph}が中にある漢字 — ${inside.length}字`, `${rad.glyph} inside other kanji · ${inside.length}`, inside, 'radical-inside');
  if (typeof renderRadicalRoomFold === 'function') {
    // A page opened by its sign is drawn from a copy of its frame; the folds stay with the frame itself.
    const top = S.stack.at(-1);
    const frame = top?.t === node.t && top?.id === node.id ? top : node;
    renderRadicalRoomFold(sheet, frame, sections, tx, kanjiLevelNumber, learner ? Number(String(learner).slice(1)) : null);
  } else {
    for (const { head, tiles } of sections) {
      const grid = el('div', 'cat-grid radical-grid');
      grid.append(...tiles);
      sheet.append(head, grid);
    }
  }
  const sources = el('details', 'entry-sources');
  sources.id = 'entry-sources';
  sources.dataset.japaneseLookup = 'off';
  sources.append(el('summary', '', tx('出典', 'Sources')));
  const credit = el('p', 'dictionary-credit');
  const creditLink = el('a', '', 'KanjiVG — Ulrich Apel · CC BY-SA 3.0');
  creditLink.href = 'https://kanjivg.tagaini.net/';
  creditLink.target = '_blank';
  creditLink.rel = 'noopener noreferrer';
  credit.append(el('span', '', tx('部首の画: ', 'Radical strokes: ')), creditLink);
  sources.append(credit);
  sheet.append(sources);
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
  // Track the page itself. A later explicit choice can share its sentence address.
  if (p.tokens?.[index] === token && !D.senseSidecar)
    (D.waitingReaderSenses ||= new WeakMap()).set(node, token);
  const own = tokenReading(door);
  if (door.readerPending) node.readerPending = door.readerPending;
  if (door.seq) return Object.assign(node, { seq: door.seq, reading: door.r || own });
  // R2 · an unfit door (a verb read like the quick dictionary's noun) never opens that noun's page: it is matched like a
  // word the quick dictionary lacks (D11), by its reading
  if (D.dict[door.b] && readingAsksIndex(door.b, own) && !door.unfit) return Object.assign(node, { reading: own });
  if (D.dict[door.b] && !door.unfit) return node;
  node.readerChoice = { passage: p.id, index, s: token.s, b: token.b, r: token.r || '', state: 'pending',
    ...(token.readerSourceEnd === undefined ? {} : { end: token.readerSourceEnd }), ...(door !== token ? { form: door.b, reading: own } : {}) };
  return node;
}

/** Only a reviewed compound can change after the first paint. Use the same word builder,
 * leaving paragraphs, unrelated doors, sentence playback and the return stack mounted. */
function repaintReaderJoins(reader, p, rows, {
  drawWord, painters, doors, rovers, visit, gloss, moveSlip, ladderPages, heroSource, afterPress,
}) {
  const joins = new Map();
  const changes = rows.filter(({ index, token }) => token.c && token.readerSourceEnd > index && !reader.sentenceGroups.has(index));
  if (!changes.length) return joins;
  const paint = (pending) => {
    if (!reader.isConnected || S.view !== 'reader' || S.passageId !== p.id) return;
    const selection = window.getSelection?.();
    const held = [];
    let anchor = window.scrollY > 0 && [...reader.querySelectorAll('.tok[data-index]')]
      .find(node => node.getBoundingClientRect().bottom > 0);
    const top = anchor && anchor.getBoundingClientRect().top;
    for (const { index, token } of pending) {
      const pieces = [];
      for (let at = index; at <= token.readerSourceEnd; at++) {
        const node = reader.querySelector(`.tok[data-index="${at}"]`);
        if (node) pieces.push(node);
      }
      if (pieces.length !== token.readerSourceEnd - index + 1 || pieces.some(node => !node.closest('.token-door'))) continue;
      // Never replace a native selection's endpoints. Retry just the held words when it moves.
      if (selection && !selection.isCollapsed && pieces.some(node => selection.containsNode(node, true))) {
        held.push({ index, token });
        continue;
      }
      const marked = S.readerTake;
      if (marked?.p === p.id && marked.index >= index && marked.index <= token.readerSourceEnd)
        S.readerTake = { ...marked, index, id: token.b };
      for (const node of pieces) {
        const at = Number(node.dataset.index);
        painters.delete(at);
        if (S.revealed?.delete(at)) S.revealed.add(index);
        if (S.glossed?.delete(at)) S.glossed.add(index);
      }
      const { rendered, span } = drawWord(token, index, pieces[0].dataset.para);
      if (pieces.includes(anchor)) anchor = span;
      const focused = pieces.includes(document.activeElement);
      if (pieces.some(node => node.hasAttribute('data-speaking'))) span.dataset.speaking = '';
      const door = doors.get(span);
      for (const [offset, node] of pieces.entries()) {
        // A lookup can still be waiting on its first dictionary request.
        const old = doors.get(node);
        if (old) old.followJoin = (modality, options) => {
          const active = visit()?.anchor;
          if (!active || active === span) return door.quickLook(modality, options);
        };
        const wrapper = node.closest('.token-door');
        if (offset) wrapper.remove();
        else wrapper.replaceWith(rendered);
      }
      rovers.get(span.closest('[data-prose-roving]'))?.retire(span);
      if (focused) span.focus({ preventScroll: true });
      // A dive parks the visit on the page. Back uses that very visit's anchor and openStage.
      const current = [visit(), ...S.stack.map(page => ladderPages.get(page))]
        .find(owner => pieces.includes(owner?.anchor));
      for (const page of S.stack) if (pieces.includes(heroSource.get(page))) heroSource.set(page, span);
      if (S.dialogInvoker?.kind === 'reader-lookup' && pieces.some(node => node.dataset.index === S.dialogInvoker.index))
        S.dialogInvoker = { kind: 'reader-token', index: span.dataset.index, targetKind: 'word' };
      if (!current) continue;
      current.anchor = span;
      current.surface = token.s;
      current.reading = token.r;
      span.dataset.ladderRung = current.rung;
      if (current.clearGloss) current.clearGloss = gloss(index);
      const reopen = () => door.quickLook('programmatic', { restore: true, redo: true });
      if (current.rung === 'page') current.openStage = reopen;
      else if (current.rung === 'stage') {
        moveSlip(span);
        reopen();
      }
    }
    if (held.length) document.addEventListener('selectionchange', () => paint(held), { once: true });
    if (anchor?.isConnected) {
      const delta = anchor.getBoundingClientRect().top - top;
      if (Math.abs(delta) > 0.5) window.scrollBy({ top: delta, behavior: 'instant' });
    }
  };
  for (const row of changes)
    for (let at = row.index; at <= row.token.readerSourceEnd; at++) joins.set(p.tokens[at], row);
  // Let the current click land on the same element that received the press.
  if (afterPress) afterPress(() => paint(changes));
  else paint(changes);
  return joins;
}

/** A late article answer can correct a general reading without opening a second page. */
async function restoreReaderSense(node, refresh, joins) {
  const token = D.waitingReaderSenses.get(node);
  if (!token || (node.readerChoice && (!node.readerPending || node.readerChoice.requested)) || node.t !== 'word') return;
  const { passage, index } = node.from;
  const p = D.passages.find((item) => item.id === passage);
  const current = () => S.stack.at(-1) === node && S.view === 'reader' && S.passageId === passage && p?.tokens?.[index] === token;
  const joined = joins?.get(token);
  if (joined && current()) {
    const named = readerEntryNode(joined.token, joined.index, p);
    for (const key of ['readerPending', 'readerChoice', 'seq', 'reading', 'dictionaryResolvedSeq', 'sense']) delete node[key];
    Object.assign(node, named);
    refresh(node);
    return;
  }
  const row = D.senseSidecar[passage]?.[index];
  if (!current() || (!node.readerPending && !Array.isArray(row))) return;
  try { await ensureSense(token, readingTokenEntry(token)); } catch { return; }
  if (!current()) return;
  const named = readerEntryNode(token, index, p);
  if (named.readerChoice || !named.seq || (row && (named.sense?.seq !== String(row[0]) || named.sense.k !== Number(row[1])))) return;
  delete node.readerPending;
  delete node.readerChoice;
  delete node.seq;
  delete node.reading;
  delete node.dictionaryResolvedSeq;
  Object.assign(node, named);
  refresh(node);
}

/** Only a new unresolved capture has this mark. Recheck the original token,
 * even after the reader has left the article or the shelf has been updated. */
function readerSaveToken(item) {
  const { passage, index } = item.from || {};
  const token = D.passages?.find(p => p.id === passage)?.tokens?.[index];
  const mark = item.readerPending;
  return token && mark && token.b === item.id && token.b === mark.b && token.s === mark.s &&
    (token.r || '') === mark.r ? token : null;
}

function readerSaveEntry(item) {
  const token = readerSaveToken(item);
  if (!token || !D.senseSidecar) return null;
  const door = readingToken(token);
  const row = D.senseSidecar[item.from.passage]?.[item.from.index];
  if (door.b !== item.id || !door.seq || (Array.isArray(row) && String(row[0]) !== String(door.seq))) return null;
  return { t: 'word', id: item.id, seq: String(door.seq), reading: door.r || tokenReading(door) };
}

async function prepareReaderSave(token) {
  await readyTokenReading(token);
  await ensureSense(token, readingTokenEntry(token));
}

/** A later visit may start in Review before the article has been prefetched. */
function warmReaderCards() {
  for (const row of S.taken || []) {
    if (!row.readerPending || row.entrySeq) continue;
    const p = D.passages?.find(item => item.id === row.from?.passage);
    if (!p) continue;
    ensureArticle(p).then(() => {
      const token = readerSaveToken(row);
      if (token) return prepareReaderSave(token);
    }).catch(() => {});
  }
}

const readerChoicePassage = (choice) => D.passages?.find((p) => p.id === choice.passage);

/** The word a choice was opened from, as the reader draws it: one token, or the pieces it joined (エゾ|マツ, 大学|院). */
function readerChoiceToken(choice) {
  const tokens = readerChoicePassage(choice)?.tokens;
  return !tokens || choice.end === undefined ? tokens?.[choice.index]
    : readerJoinedToken(tokens.slice(choice.index, choice.end + 1), choice.end);
}

/** The rows a waiting page is matched with, and everything the small card asks for at that place: a printed form may stand
 * for another word (スーペル|リーガ, 一神|教, 読み取れる → 読み取る), and the text may name one of several entries (注意がいる: 要る). */
async function readerChoiceRows(choice) {
  const rows = await ensureDictionaryRowsForForm(choice.form || choice.b || choice.s);
  const token = readerChoiceToken(choice);
  if (token) {
    await readyTokenReading(token);
    await ensureSense(token, readingTokenEntry(token)).catch(() => {});
  }
  return rows;
}

/** A page opened before the dictionary had answered becomes the page it would have been a moment later: the word its
 * place names now. False where it names none. */
function readerChoiceNamed(node) {
  const choice = node.readerChoice;
  const named = readerEntryNode(readerChoiceToken(choice), choice.index, readerChoicePassage(choice));
  if (named.readerPending) {
    node.readerPending = named.readerPending;
    choice.state = 'waiting';
    return true;
  }
  delete node.readerPending;
  if (named.t !== 'word' || !named.seq) return false;
  delete node.readerChoice;
  Object.assign(node, named);
  return true;
}

function readerChoiceTokenHolds(choice) {
  if (S.view !== 'reader' || S.passageId !== choice.passage) return false;
  const token = readerChoiceToken(choice);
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
  } else if (choice.state === 'waiting') {
    // Just the printed word and its reading until this sentence can be checked.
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
            by: choice.by, key: choice.key, state: 'chosen', ...(choice.end === undefined ? {} : { end: choice.end }),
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
  if (!node.readerPending) box.append(readerCaptureReason(node));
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
        url,
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」に映る森を歩くつもりで、木々の間の光や水の音に注目してみよう。',
        en: 'Follow the light between the trees and listen for water in Ise Jingu’s short film “Musuhi Digest”.',
      };
    case 'bunki-graded-n3-musubi-visual':
      return {
        url,
        ja: '伊勢神宮の映像「産霊（むすひ）ダイジェスト」では、木々の間の空、流れる水、祈る人の手がどうつながるだろう。',
        en: 'What connects the sky between the trees, flowing water and hands at prayer in Ise Jingu’s short film “Musuhi Digest”?',
      };
    case 'bunki-essay-n2-feel-jingu-musubi':
      return {
        url,
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」は、水の流れや人の手の動きで、命が生まれる力をどう表すのだろう。',
        en: 'How can flowing water and hands at work suggest the power to bring life into being? Look for both in Ise Jingu’s short film “Musuhi Digest”.',
      };
    case 'bunki-essay-n2-prayer-on-screen':
      return {
        url,
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」で、人がお辞儀をする場面を見てみよう。そのしぐさから、祈る人の心はどこまで伝わるだろう。',
        en: 'Watch the bows and pauses in Ise Jingu’s short film “Musuhi Digest”. How much can a camera tell us about a person at prayer?',
      };
    case 'bunki-essay-n1-sacred-media':
      return {
        url,
        ja: '伊勢神宮の映像「産霊（むすひ）ダイジェスト」で、水面の光や木の揺れをカメラが追う時間に注目したい。何がその場を神聖に感じさせるのか。',
        en: 'How long does the camera linger on light reflected in water? This essay explores how Ise Jingu’s film “Musuhi Digest” creates a sense of the sacred.',
      };
    case 'bunki-essay-n1-ise-time':
      return {
        url,
        ja: '伊勢神宮の短編映像「産霊（むすひ）ダイジェスト」に何度も現れる水の流れや手の動きから、神宮に流れる時間を考える。',
        en: 'Look for the recurring images of flowing water and hands at work in Ise Jingu’s film “Musuhi Digest”. How do they change your sense of time?',
      };
    default: return null;
  }
}

/** The kana row an idiom's reading stands in (が is か's), for the heads of a list in reading order. */
const YOJI_ROWS = [['あ', 'あいうえお'], ['か', 'かきくけこ'], ['さ', 'さしすせそ'], ['た', 'たちつてと'], ['な', 'なにぬねの'], ['は', 'はひふへほ'], ['ま', 'まみむめも'], ['や', 'やゆよ'], ['ら', 'らりるれろ'], ['わ', 'わゐゑをん']];
function yojiRow(reading) {
  const base = String(reading || '').charAt(0).normalize('NFD').replace(/[\u3099\u309a]/g, '').normalize('NFC');
  const row = YOJI_ROWS.find(([, set]) => set.includes(base));
  return row ? row[0] : '';
}

export { repaintReaderJoins, archiveNear, archiveRow, kanjiPartsDeep, radicalInKanji, radicalDictionaryEntries, radicalPageCard, renderRadicalPage, levelPhrase, libraryVisibilityPolicy, libraryDiscoverable, shelfStories, shelfTallyText, shelfDateline, shelfCurrentDay, shelfDailyOrder, shelfDailySix, feedDate, publisherLink, shelfDateLabel, levelChip, placeSealStrip, fitSealLists, readerReadingMissText, resolveReadingPlace, refreshReadingPlacesSurface, renderPublisherContextSelection, openReferenceEntry, renderReferenceMetadata, referenceCollectionChip, renderReferenceNode, shelfBodyToken, searchRowShownByCore, catalogLabel, catalogEn, catalogMatch, catalogChip, renderCatalogNode, articleFingerprint, articleReadChars, readerChoiceMatch, readerChoiceNamed, readerChoiceRows, readerEntryNode, restoreReaderSense, readerSaveEntry, warmReaderCards, readerChoiceTokenHolds, renderReaderChoice, renderReaderChoiceNote, catalogFilmDisplay, jinguFilm, yojiRow };
