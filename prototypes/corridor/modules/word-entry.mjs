import { shapeLabelsFor } from './shape-labels.mjs';
import { articleVocabulary } from './article-vocabulary-host.mjs';
/** word-entry seam: split out of corridor.js (G3); now edited here directly. */
import { $, barSavedVerb, domainMasteryView, savedInParts, savedPlace, AI_DEVICE_STORE, AI_KEY_STORE, D, DEPTH_OWNED_S, DEPTH_RECALLED_S, DEPTH_RECALL_R, GESTURE, NODE_KIND, NOTE_TEXT, PARTICLES, REPORT_RELAY_STORE, S, SAVE_PRESS_MS, SLIP_NODE, SLIP_OWN_MEANING, TODAY_SKY_MISS_DAYS, VOICE_LOCK, activateWordLadder, anchorBox, bi, biLabel, canonicalRecordJson, capturePending, closeSealStrip, commitCapture, commitStorePatch, deeperDepth, depthRank, depthRetrievability, dictionaryRowBySeq, dismissTutorCardRequest, diveFromSlip, el, encounterKey, ensureArchiveIndex, ensureArticle, entryKanaIndex, explicitWordSnapshot, finiteNumber, fitChromeKeep, glyphBox, go, heldWordCardNode, hideReaderToast, kanaReadingKey, kataToHira, metReadable, motionEase, motionMs, nonEmptyString, notYetReleased, noteEncounter, openPlainSaveMenu, openSealStrip, openVocabularyListPopover, owns, pageCutAllowed, placeFloating, plainRecord, recordWritable, relayServiceUrl, removeMini, render, revalidateTutorRequests, revealFloatingFocus, rubyNode, sameItem, sameWordIdentity, savedAnswerFor, setOwnRecordValue, shallowerDepth, sheetActionLine, sheetActionLineKeys, showMini, savedItemNeedsStart, srsKey, suppressAssessmentCards, tx, validInstant, wordCardIdentity, wordNodeIdentity, wordStudied } from '../corridor.js';
import { encounterIdentity, readerQuickRecord } from './capture.mjs';
import { dictionaryAnsweredForm, dictionaryFormHeadword, dictionaryRowsForForm, dictionaryRowsReadAs, ensureDictionaryRowsForForm, inlineWordReading, lookup, partGloss, readyTokenReading, senseNameHeldText, senseRecord, teFormRecord } from './dictionary.mjs';
let segmenter;
function segments(text) {
  if (!text) return [];
  if (segmenter === undefined) {
    try {
      segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
    } catch { segmenter = null; }
  }
  return segmenter ? [...segmenter.segment(text)].map((part) => part.segment).filter(Boolean) : [text];
}

/** The sentence's words with the touched occurrence carrying the entry's base form and reading (reviewTokenMatcher's
 * shape, checked against the target's own lemma reading and pos). Null when the sentence does not hold that form. */
export function roomContextTokens(sentence, { term = '', surface = '', reading = '', pos = '', offset } = {}) {
  const text = String(sentence || ''), lemma = String(term || ''), word = String(surface || '') || lemma;
  if (!text || !lemma) return null;
  let at = -1, needle = word;
  if (Number.isInteger(offset) && offset >= 0) {
    if (word && text.slice(offset, offset + word.length) === word) { at = offset; needle = word; }
    else if (lemma !== word && text.slice(offset, offset + lemma.length) === lemma) { at = offset; needle = lemma; }
  }
  if (at < 0) {
    const bounds = new Set([0]);
    let cursor = 0;
    for (const s of segments(text)) { cursor += s.length; bounds.add(cursor); }
    let bestScore = -1;
    for (const cand of word && lemma !== word ? [word, lemma] : [word || lemma]) {
      if (!cand) continue;
      for (let found = text.indexOf(cand); found >= 0; found = text.indexOf(cand, found + 1)) {
        const score = bounds.has(found) ? (bounds.has(found + cand.length) ? 3 : 2) : 0;
        if (score > bestScore) { bestScore = score; at = found; needle = cand; }
      }
      if (bestScore === 3) break;
    }
  }
  if (at < 0) return null;
  const lead = segments(text.slice(0, at)).map((s) => ({ s, b: s }));
  const rest = segments(text.slice(at + needle.length)).map((s) => ({ s, b: s }));
  const target = reading ? { s: needle, b: lemma, r: reading, c: reading, ...(pos ? { p: pos } : {}) } : { s: needle, b: lemma };
  return { tokens: [...lead, target, ...rest], targetOffset: lead.length };
}

/** The fields that carry a met sentence onto a saved row (captureStorePatch) or back onto its node (learningItemNode). */
export function roomContextSpread(record) {
  const contextSentence = typeof record?.contextSentence === 'string' ? record.contextSentence.trim() : '';
  if (!contextSentence) return {};
  const contextSurface = typeof record?.contextSurface === 'string' ? record.contextSurface.trim() : '';
  return { contextSentence, ...(contextSurface ? { contextSurface } : {}), ...(Number.isInteger(record?.contextOffset) && record.contextOffset >= 0 ? { contextOffset: record.contextOffset } : {}) };
}

/** The opener's rule: exact term in reading said at once, else the dictionary's own headword answer
 * (dictionaryFormHeadword) once its rows are asked for — never a reading that only looks alike. Only while the room is
 * still on show, no page stands yet, the box still stands and the dictionary answered in time. */
export function createRoomWordOpener({ D, S, kataToHira, ensureRows, rowsForForm, rowsReadAs, go, formHeadword, isViewOpen, now = () => Date.now(), maxWait = 6000 }) {
  const viewOpen = isViewOpen || ((view) => view === 'study-room' || view === 'deckplay');
  const hira = (s) => kataToHira(String(s || ''));
  // when no headword answer came (a lemma outside the core dictionary, or no helper passed): one conjugation match over
  // the entry's own listed readings for this spelling, never a prefix score.
  const fromRows = (term, said) => {
    const ROW = { う: 'わいえお', く: 'かきけこ', ぐ: 'がぎげご', す: 'さしせそ', つ: 'たちてと', ぬ: 'なにねの', ぶ: 'ばびべぼ', む: 'まみめも', る: 'らりれろ' };
    const ON = { う: 'っう', つ: 'っ', る: 'っ', ぬ: 'ん', ぶ: 'ん', む: 'ん', く: 'い', ぐ: 'い', す: 'し' };
    const fits = (kana, f) => {
      const L = hira(kana), stem = L.slice(0, -1), last = L.slice(-1), out = [];
      if (L === f) return true;
      if (last === 'い') out.push(...['', 'く', 'かっ', 'けれ', 'かろ', 'き', 'し', 'から', 'う'].map((e) => stem + e));
      if (/[すず]る$/.test(L)) { const root = L.slice(0, -2); out.push(...['じ', 'ざ', 'せ', 'し', 'さ', 'す', 'する', 'じよう', 'すれ', 'しろ', 'せよ', 'しよう'].map((e) => root + e)); }
      if (L === 'くる' || (L.endsWith('くる') && /来る$/.test(term))) out.push(...['こ', 'き', 'く', 'くる', 'くれ', 'こい', 'こよ', 'こよう', 'きた', 'きて'].map((e) => L.slice(0, -2) + e));
      if (ROW[last]) out.push(...[...ROW[last], last, ...(ON[last] || '')].map((k) => stem + k), `${stem}${ROW[last][3]}う`);
      if (/[いゆ]く$/.test(L)) out.push(`${stem}っ`);
      if (last === 'る') out.push(...['', 'れ', 'ろ', 'よ', 'よう', 'ん'].map((e) => stem + e));
      return out.includes(f);
    };
    const takes = (kana) => hira(kana) === said || [...said].some((_, n, all) => fits(kana, all.slice(0, n + 1).join('')));
    const matches = [];
    for (const row of rowsForForm(term)) for (const kana of row[5] || []) {
      if ((row[1] === term || row[4]?.includes?.(term) || hira(kana) === hira(term)) && takes(kana)) matches.push({ row, k: hira(kana) });
    }
    matches.sort((a, b) => Number(b.k === said) - Number(a.k === said));
    const r = matches[0]?.k;
    return r ? { t: 'word', id: term, reading: r, seq: String(matches[0].row[0]) } : null;
  };
  return async function openRoomWord(word, stands, closeBox) {
    const term = String(word?.term || '').trim(), said = hira(String(word?.reading || '')).replace(/^～/u, '');
    const asked = now();
    const stillOpen = () => typeof stands === 'function' && stands() && viewOpen(S.view) && !S.stack.length;
    const onTime = () => now() - asked <= maxWait;
    if (!term || !stillOpen() || !onTime()) return false;
    const exactNode = () => {
      const core = D.dict?.[term];
      if (!said) return core || rowsForForm(term).length ? { t: 'word', id: term } : null;
      if (core && hira(core.r) === said) return { t: 'word', id: term, reading: said };
      const row = rowsReadAs(term, said).find((r) => r[1] === term || r[4]?.includes?.(term));
      return row ? { t: 'word', id: term, reading: said, seq: String(row[0]) } : null;
    };
    let node = exactNode();
    if (!node) {
      try { await ensureRows(term); } catch { return false; }
      if (!stillOpen() || !onTime()) return false;
      node = exactNode();
    }
    if (!node && said) {
      const form = formHeadword ? await formHeadword(word?.formSurface || word?.surface || term, term, said).catch(() => null) : null;
      if (!stillOpen() || !onTime()) return false;
      if (form?.head && form?.r) {
        const r = hira(form.r), id = rowsReadAs(term, r).length || hira(D.dict?.[term]?.r) === r ? term : form.head;
        const row = rowsReadAs(id, r).find((x) => x[1] === id || x[4]?.includes?.(id));
        node = { t: 'word', id, reading: r, ...((form.seq || row) ? { seq: String(form.seq || row[0]) } : {}) };
      } else node = fromRows(term, said);
    }
    if (!node || !stillOpen() || !onTime()) return false;
    Object.assign(node, roomContextSpread({ contextSentence: word?.sentence || word?.contextSentence, contextSurface: word?.surface || word?.contextSurface, contextOffset: word?.offset ?? word?.contextOffset }), { roomWord: true });
    closeBox?.();
    go(node, { instant: true });
    return true;
  };
}

let roomWordOpener = null;
function openStudyRoomWord(word, stands, closeBox) {
  roomWordOpener ||= createRoomWordOpener({ D, S, kataToHira, ensureRows: ensureDictionaryRowsForForm, rowsForForm: dictionaryRowsForForm, rowsReadAs: dictionaryRowsReadAs, go, formHeadword: dictionaryFormHeadword });
  return roomWordOpener(word, stands, closeBox);
}
/** M12 · corridor.js hands it to shared-mount (takeWordDoor) for the room and a shared deck's own frame: { open, ready }. */
export const roomWordDoor = { open: openStudyRoomWord, ready: () => ensureDictionaryRowsForForm('').catch(() => {}) };
/** A8 · a word he does not know on a card back becomes a card by itself. In the room Unknown asked for one, and Not sure
 * did for a word no deck holds yet; the page that opens from the room asks for the same. */
export const roomWordWantsCard = (node, tap) => node?.roomWord === true &&
  (tap?.kind === 'unknown' || (tap?.kind === 'unsure' && !tap.targetTaskKey));
/** The sentence the word stood in, as the page's own leading example ({ tokens, targetOffset, own, source, passage, start }). */
export function roomWordExample(node) {
  // A saved row can supply the sentence, but only the card opener can identify this visit.
  if (node?.roomWord !== true || node.from?.passage) return null;
  const nodeSeq = node?.seq || node?.entrySeq || null;
  const saved = node?.id && typeof S !== 'undefined' ? S.taken?.find((row) => {
    if (row?.t !== 'word' || row.id !== node.id || !row.contextSentence) return false;
    if (row.entrySeq && nodeSeq && String(row.entrySeq) !== String(nodeSeq)) return false;
    // one entry can hold two readings (上手 うわて, かみて), and a page opened without one has the reading lookup gives it
    const savedReading = kanaReadingKey(row.cueReading || lookup(row.id, row.entrySeq || null)?.r);
    const nodeReading = kanaReadingKey(node.reading || lookup(node.id, nodeSeq)?.r);
    return !nodeReading || !savedReading || savedReading === nodeReading;
  }) : null;
  const own = node?.contextSentence || '', contextSentence = own || saved?.contextSentence || '';
  if (!contextSentence) return null;
  const contextSurface = (own ? node.contextSurface : saved?.contextSurface) || node?.contextSurface || '';
  const contextOffset = Number.isInteger(node?.contextOffset) ? node.contextOffset : own ? undefined : saved?.contextOffset;
  const reading = node.reading || lookup(node.id, nodeSeq)?.r || '';
  const built = roomContextTokens(contextSentence, { term: node.id, surface: contextSurface, reading, pos: D.dict?.[node.id]?.p || '', offset: contextOffset });
  return built ? { ...built, own: true, source: tx('SRS学習室', 'SRS Study Room'), passage: null, start: 0 } : null;
}
/** A saved word's own sentence as a review context (takenContext when item.ctx is absent): exact tokens with the saved
 * reading blanked, and only when `matches` still matches one of them. */
function roomTakenContext(item, matches) {
  if (item?.t !== 'word' || !item.contextSentence) return null;
  const rec = lookup(item.id, item.entrySeq || null, item.cueReading || '');
  const reading = item.cueReading || rec?.r || D.dict?.[item.id]?.r || '';
  const built = roomContextTokens(item.contextSentence, { term: item.id, surface: item.contextSurface || '', reading, pos: D.dict?.[item.id]?.p || '', offset: item.contextOffset });
  if (!built || (typeof matches === 'function' && !built.tokens.some((token) => matches(token)))) return null;
  return { ...built, source: tx('SRS学習室', 'SRS Study Room'), start: 0, own: true };
}
import { dayKey, depthIdentityMatch, depthIndex, notYetMarks, todaySkyWhy } from './drift.mjs';
import { readRecordDrafts } from './learner.mjs';
import { learnerSourceLabel } from './article-source.mjs';
import { learningItemNode, markCardMore } from './study-host.mjs';
import { lessonWithdrawals } from './learning-map.mjs';
import { endOfStudyDay } from './study-day.mjs';
import { canonicalAiBaseUrl } from './teacher.mjs';
import { voiceForRole } from './voice.mjs';
import { kanjiSlipReading, mainParts, wwRecentre, wwSlipNode } from './worlds.mjs';

function keptWordProjection(record) {
  const words = new Map();
  const remember = row => {
    if (row?.t === 'word' && nonEmptyString(row.id) && !words.has(row.id)) words.set(row.id, row);
  };
  for (const row of record.taken || []) remember(row);
  for (const list of Object.values(record.lists || {})) for (const row of list || []) remember(row);
  // Hfix-2b · X-1 — the not-yet marks are gathered once for the whole shelf, not once per word
  const notYet = new Set(notYetMarks(record).map((mark) => mark.id));
  const reasons = {}; // share the log scan across this projection only
  const now = Date.now();
  return [...words.values()].map(row => {
    const identity = wordCardIdentity(record, row.id);
    const answer = savedAnswerFor({ t: 'word', id: row.id }, record);
    const key = JSON.stringify([row.id, identity.kind, identity.seq || null,
      identity.reading ?? null, identity.gloss ?? null]);
    const caption = D.wordCaption?.({ ...row, keptAnswer: answer });
    return { key, id: row.id, label: caption?.word || row.label || row.id, identity,
      reading: identity.reading || answer?.reading || '', status: answer?.status || 'unavailable', answer,
      // why this word's star stands in the 宙 sky; '' when the record holds no reason
      why: keptStarWhy(record, row.id, now, notYet, reasons) };
  }).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}

function noteText(kind) {
  return tx(...NOTE_TEXT[kind]);
}

function note(kind) {
  // a kind the house no longer says (the retired "ai" provenance line) draws nothing
  if (!NOTE_TEXT[kind]) return document.createDocumentFragment();
  const line = el('p', 'note', noteText(kind));
  line.dataset.kind = kind;
  return line;
}

function saveReaderPosition(articleId, position) {
  if (!articleId) return Promise.resolve(false);
  return commitStorePatch((latest) => ({ readerPos: { ...latest.readerPos, [articleId]: Math.max(0, position) } }));
}

function sheetDoorKey(target, sheet = $('.sheet')) {
  if (!target || !sheet?.contains(target)) return null;
  if (target.dataset?.wordGlyphAnchor) return { wordGlyphAnchor: target.dataset.wordGlyphAnchor };
  if (target.id) return { id: target.id };
  const signature = (item) => `${item.tagName}|${item.className}|${item.textContent}`;
  const value = signature(target);
  const matches = [...sheet.querySelectorAll('button, a, input, summary')].filter((item) => signature(item) === value);
  return { value, index: matches.indexOf(target) };
}

function findSheetDoor(sheet, key) {
  if (!key) return null;
  if (key.wordGlyphAnchor) {
    const rows = [...sheet.querySelectorAll('button[data-word-glyph-anchor]')]
      .filter(button => button.dataset.wordGlyphAnchor === key.wordGlyphAnchor);
    return rows.length === 1 ? rows[0] : null;
  }
  if (key.id) return sheet.querySelector(`#${CSS.escape(key.id)}`);
  return [...sheet.querySelectorAll('button, a, input, summary')].filter(
    (item) => `${item.tagName}|${item.className}|${item.textContent}` === key.value,
  )[key.index];
}

function rememberSheet(invoker = document.activeElement) {
  const parent = S.stack.at(-1);
  const sheet = $('.sheet');
  if (!parent || !sheet) return;
  parent.sheetScroll = sheet.scrollTop;
  parent.returnFocus = sheetDoorKey(invoker, sheet);
}

/** Back sets the page to the place it was left at before what stands above that place has its height (a kanji's strokes, its
 * parts). When it comes, the browser would hold the word on the screen and move the page: the place holds until a hand moves it. */
function holdRestoredPlace(sheet, ms = 1500) {
  sheet.style.overflowAnchor = 'none';
  const hands = ['wheel', 'pointerdown', 'keydown'];
  const release = () => {
    clearTimeout(timer);
    sheet.style.overflowAnchor = '';
    for (const hand of hands) sheet.removeEventListener(hand, release);
  };
  const timer = setTimeout(release, ms);
  for (const hand of hands) sheet.addEventListener(hand, release, { passive: true });
}

function wordRow(pairs, opts) {
  const row = el('span', 'tok-word');
  row.append(rubyNode(pairs, opts));
  return row;
}

function listeningField(form, id, label, value = '', multiline = false) {
  const wrap = el('div'), caption = el('label', '', label); caption.htmlFor = id;
  const input = el(multiline ? 'textarea' : 'input', 'chat-field'); input.id = id;
  if (!multiline) { input.type = 'text'; input.autocomplete = 'off'; }
  else { input.rows = 5; input.lang = 'ja'; }
  input.value = value; wrap.append(caption, input); form.append(wrap); return input;
}

function standingSlip() {
  return document.getElementById('mini');
}

function blankSlip(card) {
  card.replaceChildren();
  for (const { name } of [...card.attributes]) if (name !== 'id') card.removeAttribute(name);
  SLIP_NODE.delete(card);
  SLIP_OWN_MEANING.delete(card);
  return card;
}

function slipHeadword() {
  return standingSlip()?.querySelector('.mini-word') || null;
}

function paintWordSave(button, on) {
  // S · the one Save says its two words and nothing more (John, 2026-10-16: ":goes into review is excessive and 無駄");
  // a bar's Save names its word (the reader's keep: Save 総理 · Saved 総理 ✓)
  const word = button.dataset.saveWord || '';
  const all = button.dataset.saveAll || '';
  // Q · the reader's bar holds its Save on ONE line in the bar's own type, the verb and then the word it keeps (Save 総理).
  // It never cuts and never wraps (Grok's walk: SAVE / a word, 保存 / 語をタ…): fitChromeKeep sheds the word, then the
  // ✓, until the line fits the room the bar's doors leave; its accessible name always says the whole of it
  if (button.dataset.saveBar != null) {
    // one word on one line: set as plain text, never with the word rule's breaks (Chromium honours a <wbr> in a no-break label)
    // SAVE · painted in place, its spans kept: a repaint during a press (the bar's word put bare by the press itself) must
    // not take the element under the pointer out of the page, or the browser sends no click and the press is lost (seen
    // on a Mac at 1728: the first click on "Saved ✓ 産業" after touching the word did nothing, in the base build too)
    // P3-4 · saved, it names the place: "Review ✓ 産業", "旅 ✓ 産業" (barSavedVerb)
    const verbText = on ? barSavedVerb(button) : tx('保存', 'Save');
    const wordText = word || tx('語をタップ', 'a word');
    const verbNow = button.querySelector('.save-bar-verb'), nameNow = button.querySelector('.save-bar-word');
    if (verbNow && nameNow) {
      if (verbNow.textContent !== verbText) verbNow.textContent = verbText;
      if (nameNow.textContent !== wordText) nameNow.textContent = wordText;
      nameNow.classList.toggle('is-rest', !word);
    } else {
      const name = el('span', `save-bar-word${word ? '' : ' is-rest'}`);
      name.textContent = wordText;
      button.replaceChildren(el('span', 'save-bar-verb', verbText), document.createTextNode(' '), name);
    }
    button.classList.remove('is-verb-only', 'is-short');
    button.classList.toggle('taken', on);
    button.setAttribute('aria-pressed', String(on));
    if (!on && word) button.setAttribute('aria-label', tx(`「${word}」を保存`, `Save ${word}`));
    button.title = '';
    if (button.isConnected) fitChromeKeep(button);
    return;
  }
  // SAVE · a saved item's Save names the place it is in (John, 2026-11-11: "still don't know where it went?"): "Saved in
  // Review ✓", "Saved in 旅 ✓"; the place's name may be long, so it is its own span and the line ends it with an ellipsis
  const placed = on && typeof button.savePlaced === 'function' ? button.savePlaced() : null;
  if (placed && !all) {
    const [before, name, after] = savedInParts(placed);
    // one line, one flex item: the key's gap never falls between its words
    const said = el('span', 'save-place-said');
    const destination = el('span', 'save-place-label', name);
    // The sheet and the save menu both repaint this button. Its accessible name always names the full destination.
    if (button.dataset.sheetSaveAction) {
      said.append(el('span', 'sheet-save-detail', before), destination, el('span', 'sheet-save-detail', after));
      button.setAttribute('aria-label', `${said.textContent.replace(/ ✓$/u, '')} · ${button.dataset.sheetSaveName || button.saveOneLabel}`);
    } else said.append(before, destination, after);
    button.replaceChildren(said);
    button.title = `${before}${name}${after}`;
    button.classList.toggle('taken', on);
    button.setAttribute('aria-pressed', String(on));
    return;
  }
  button.textContent = all
    ? tx(`${all} 語をぜんぶ保存`, `Save all ${all}`)
    // the reader's keep before a word is touched: what it does, in words (never an unlabelled glyph)
    : button.dataset.saveRest != null && !word ? tx('語を保存', 'Save a word')
    : word
      ? (on ? tx(`「${word}」保存済み ✓`, `Saved ${word} ✓`) : tx(`「${word}」を保存`, `Save ${word}`))
      : (on ? tx('保存済み ✓', 'Saved ✓') : tx('保存', 'Save'));
  button.classList.toggle('taken', on);
  button.setAttribute('aria-pressed', String(on));
  if (button.dataset.sheetSaveAction) {
    button.setAttribute('aria-label', on ? `${button.textContent} · ${button.dataset.sheetSaveName || button.saveOneLabel}` : button.dataset.sheetSaveAction);
  }
  button.title = '';
}

function saveOne({ id = '', cls = '', label = '', saved, keep, review = null, node = null, more = () => [], place = null,
  held = false, word = '', all = 0, data = {}, home = null, remove = undefined, show = null } = {}) {
  const button = el('button', `save-one btn-primary${cls ? ` ${cls}` : ''}`);
  button.type = 'button';
  if (id) button.id = id;
  button.dataset.saveOne = '';
  button.dataset.saveMenu = 'true';
  if (word) button.dataset.saveWord = word;
  // a batch (a lesson's or a test's words, all at once) keeps them in one press; its rows hold each word's own menu
  if (all) button.dataset.saveAll = String(all);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  // a surface's own hooks (data-enroll, data-airead-take, data-feed-save, data-save-bar) ride the dataset
  Object.assign(button.dataset, data);
  // SAVE · where the item is, once it is saved: a word-like item's place in the record (Review, or the list it is on), a
  // plain item's home (the tutor page). The Save names it; Show, Move… and Remove act on it (paintPlaceLine)
  // a bar's Save names whatever word is under the finger now: its node is asked for at the press (a function)
  const nodeNow = () => (typeof node === 'function' ? node() : node);
  Object.defineProperty(button, 'saveOneNode', { configurable: true, get: nodeNow });
  button.saveOneLabel = label;
  button.savePlaced = () => { const now = nodeNow(); return now ? savedPlace(now) : home ? { kind: 'home', names: home } : null; };
  paintWordSave(button, !!saved());
  if (held) {
    button.disabled = true;
    button.classList.add('reader-capture-held');
  }
  let pressedAt = -Infinity;
  const openMenu = ({ keyboard = false } = {}) => {
    const now = nodeNow();
    if (now) return openVocabularyListPopover(now, label, button, { menu: true, review: review || { saved, toggle: keep }, keep, remove, more: more(), place, keyboard });
    // a bar's Save with no word it can keep says why, as it always did (its keep's own toast)
    if (typeof node === 'function' && !home) return keep();
    return openPlainSaveMenu(button, { more: more(), place, home, keep, saved, label, show, remove, keyboard });
  };
  button.saveOneOpen = openMenu;
  button.saveOneRemove = node ? (remove === undefined ? null : remove) : remove || null;
  button.saveOnePaint = () => paintWordSave(button, !!saved());
  // SAVE · ask first, save second (the program lead's ruling, 2026-11-11, on John's "it happens too fast ... where it
  // goes should be a conscious choice"): a press opens the chooser and keeps nothing; the item is kept only when he picks
  // a place in it (openSaveChooser, openPlainSaveMenu). On a saved item a press opens the same chooser to move it
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (button.disabled || button.getAttribute('aria-busy') === 'true' || Date.now() - pressedAt < SAVE_PRESS_MS) return undefined;
    pressedAt = Date.now();
    // a key press takes the keyboard into the chooser; a finger or a pointer leaves it where it pressed
    return openMenu({ keyboard: event.detail === 0 });
  });
  return button;
}

function reopenSaveMenu(match) {
  try {
    const fresh = [...document.querySelectorAll('#app button.save-one')].find(match);
    fresh?.saveOneOpen?.();
  } catch { /* nothing to reopen: the press already did its keep */ }
}

function saveDrawerScroller(kind) {
  return kind === 'sheet' ? document.getElementById('sheet') : document.scrollingElement || document.documentElement;
}

function setSaveDrawerPush(kind, px) {
  const root = document.documentElement;
  const scroller = saveDrawerScroller(kind);
  const top = scroller ? scroller.scrollTop : 0;
  if (px == null) {
    delete root.dataset.saveDrawer;
    root.style.removeProperty('--save-drawer-push');
  } else {
    root.dataset.saveDrawer = kind;
    root.style.setProperty('--save-drawer-push', `${Math.ceil(px)}px`);
  }
  if (scroller && scroller.scrollTop !== top) scroller.scrollTop = top;
}

/* S · a bar's Save hangs its menu from the bar as a drawer, and while it is open the page under that bar steps down by the
 * drawer's height (the brief: "never covering another control"): the bar's own margin grows (editorial.css,
 * html[data-save-drawer]) and its scroller keeps its offset, so what stood under the bar stands under the drawer. Both
 * engines anchor scrolling, which would hold the page still and slide it beneath the drawer; the offset kept undoes that.
 * The drawer lives on <body>, so a render under it keeps it; the margin is a rule on <html>, so a render keeps that too. */
let endDrawerWatch = null;
function holdPageUnderDrawer(pop, kind) {
  if (!kind || !document.documentElement?.dataset) return;
  pop.dataset.drawerFor = kind;
  let last = pop.offsetHeight, frame = 0;
  setSaveDrawerPush(kind, last);
  endDrawerWatch?.();
  // a new list's row, a status line: the page keeps stepping down by exactly the drawer's height
  const step = () => {
    if (!pop.isConnected || pop.offsetHeight === last) return;
    last = pop.offsetHeight;
    setSaveDrawerPush(kind, last);
  };
  // L · the step resizes the page, and a size changed inside a ResizeObserver's own callback raises a page error (as in
  // keepFloatingBeside below): the drawer's own content steps the page before the frame paints, any other size in the next
  const grow = typeof MutationObserver === 'function' ? new MutationObserver(step) : null;
  grow?.observe(pop, { childList: true, subtree: true, characterData: true, attributes: true });
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; step(); });
  }) : null;
  watch?.observe(pop);
  endDrawerWatch = () => { grow?.disconnect(); watch?.disconnect(); cancelAnimationFrame(frame); endDrawerWatch = null; };
}
function releasePageUnderDrawer(pop) {
  const kind = pop?.dataset?.drawerFor;
  if (!kind) return;
  endDrawerWatch?.();
  setSaveDrawerPush(kind, null);
}

function keepMenuInCard(pop, target = null) {
  const card = pop.closest?.('#mini');
  if (!card || !(card.scrollHeight > card.clientHeight + 1) || typeof pop.getBoundingClientRect !== 'function') return;
  // SAVE · a chooser opens without moving the Save under his finger: the card scrolls only if its first place (Review) is
  // out of sight, and then only as far as that place; the rest of the chooser is a scroll of his own away
  const shown = target || (pop.classList?.contains('is-chooser') ? pop.querySelector('.save-place') || pop : pop);
  const box = shown.getBoundingClientRect(), view = card.getBoundingClientRect();
  const top = view.top + card.clientTop, foot = top + card.clientHeight;
  const lift = Math.min(box.bottom - foot, box.top - top);
  if (lift > 0) card.scrollTop += Math.ceil(lift);
}

function placeSaveMenu(pop, invoker, place = null) {
  // single selectors only: the corridor's own fake DOM (test-word-saved-answer) reads one selector at a time
  const where = place || (invoker?.closest?.('#mini') || invoker?.closest?.('[data-save-row]') ? 'inline' : 'popover');
  if (where === 'inline') {
    pop.classList.add('is-inline');
    (invoker.closest('.mini-actions') || invoker.closest('[data-save-row]') || invoker).after(pop);
    keepMenuInCard(pop);
  } else if (where === 'drawer') {
    pop.classList.add('is-inline', 'is-drawer');
    const bar = invoker?.closest?.('[data-bar]');
    const bottom = bar ? bar.getBoundingClientRect().bottom : 0;
    pop.style.setProperty('--drawer-top', `${Math.max(0, Math.round(bottom))}px`);
    document.body.append(pop);
    if (bar) holdPageUnderDrawer(pop, bar.dataset.bar);
  } else {
    document.body.append(pop);
    const anchor = invoker?.getBoundingClientRect();
    const box = pop.getBoundingClientRect();
    if (anchor) {
      const below = anchor.bottom + 6;
      const top = below + box.height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - box.height - 6);
      pop.style.left = `${Math.max(8, Math.min(window.innerWidth - box.width - 8, anchor.left))}px`;
      pop.style.top = `${top}px`;
      // a phone lays the list popover out as a sheet at the foot; Save ▾'s menu keeps this place (CSS)
      pop.style.setProperty('--pop-left', pop.style.left);
      pop.style.setProperty('--pop-top', pop.style.top);
    }
  }
  // one selector at a time, as above: the first enabled box, else the first enabled button, else the menu
  (pop.querySelector('input[type="checkbox"]:not(:disabled)') || [...pop.querySelectorAll('button')].find((button) => !button.disabled) || pop)
    .focus({ preventScroll: true });
}

function wordSaveFacts(token, { reader = false, from = null, record, sourceContext = null } = {}) {
  if (token.readerPending && from) {
    const node = { t: 'word', id: token.b, from, ctxScope: 'sent', readerPending: token.readerPending,
      ...(sourceContext ? { sourceContext } : {}) };
    const state = wordCaptureState(node);
    return { g: null, held: false, node, state, identityHeld: state === 'conflict' || state === 'unavailable' };
  }
  // a caller that already chose the entry (the shared lookup door) hands it over as is
  // N2 · a te-form auxiliary's card leads with its senses for the te-form, however its entry is looked up (teFormRecord)
  const g = record !== undefined ? record : reader ? readerQuickRecord(token)
    : senseRecord(teFormRecord(lookup(token.b, token.seq, token.r), token.te), token.sense);
  // R3 · a name in this text, or a reading the text quotes, is held: it is not a word to review (V-07)
  const special = g?.senseName ? (g.senseKind || (token?.sense?.reading ? 'reading' : 'name')) : null;
  const held = !!special || (reader && !D.dict[token.b]) || !g?.m?.some(meaning => typeof meaning === 'string' && meaning.trim());
  const node = { t: 'word', id: token.b, ...(token.seq ? { seq: token.seq, reading: token.r || g?.r } : {}),
    ...(from ? { from, ctxScope: 'sent' } : {}), ...(sourceContext ? { sourceContext } : {}) };
  // R · a reading of its own the core does not carry, with no entry named yet, rides the node, so its Save waits
  // (wordCaptureState) instead of saving the core's word for a reading the core does not have
  const own = !token.b || token.b === token.s ? String(token.r || '') : '';
  if (!token.seq && D.dict[token.b] && own && kataToHira(own) !== kataToHira(String(D.dict[token.b].r || ''))) node.reading = own;
  const state = held ? null : wordCaptureState(node);
  return { g, held, node, state, identityHeld: state === 'conflict' || state === 'unavailable', heldReason: special ? senseNameHeldText(special) : null };
}

/** Save, Add to study and Save & study next on a checked card, where no shared study holds the cards: Review serves only
 * the saved words, so the word is kept first, by the reader's one keep, and only then is the wish written. `draft` names
 * it by spelling and reading: the core's word, else the dictionary's own entry read that way, as the word's page saves it.
 * A word that was not kept is an error (`say`: why, in the learner's words), so no wish is written for it. `start` begins
 * a word that was kept before and never started. Returns the card's key and what this press added, for its Undo: a card, or
 * the start of one; nothing where another press was first. */
async function keepDraftWord(draft, keep, start = null) {
  const id = draftWord(draft), reading = String(draft?.reading || '').trim();
  const refused = (say = '') => Object.assign(new Error('draft-word-not-kept'), { say });
  if (!id) throw refused();
  let node = wordSaveFacts({ s: id, b: id, r: reading, ...(draft.entrySeq ? { seq: draft.entrySeq } : {}) }).node;
  if (!draft.entrySeq && (!D.dict[id] || node.reading)) {
    const row = (await ensureDictionaryRowsForForm(id).catch(() => null)) && dictionaryRowsReadAs(id, reading)[0];
    // a dictionary that has not answered (offline) is no word without a meaning
    if (!row && !dictionaryAnsweredForm(id)) throw refused();
    node = { t: 'word', id, ...(reading ? { reading } : {}), ...(row ? { seq: String(row[0]) } : {}) };
  }
  const { status, key, addition = null } = await keep(node, id);
  if (status === 'held') throw refused(wordCaptureHeldText(node, { route: false }));
  if (status !== 'created' && status !== 'already-kept') throw refused();
  const row = start && S.taken.find((entry) => entry.t === 'word' && entry.id === id);
  if (!row || !savedItemNeedsStart(row)) return { key, addition };
  let begun = null;
  if (!(await start(row, (change) => { begun = change; }))) throw refused();
  return { key, addition: begun };
}

/** What a save or a start changes, noted inside its write from the record it is written on, for its Undo: the row it leaves
 * (`item`), the row that was there before (`was`), the word's own answer, and the card's `schedule` then: a word removed
 * and saved again has its old one, and an Undo is refused only where it has changed since. Null: it changed no row. */
function captureAddition(latest, patch, { t, id }) {
  const its = (row) => row.t === t && row.id === id;
  const item = patch.taken?.find(its), was = latest.taken.find(its);
  // the card's rest: set by this press (paused), or one from before that it ended (rested, the time it began)
  const key = srsKey(t, id), before = latest.suspended?.[key], paused = !!patch.suspended?.[key];
  return item ? {
    item, ...(was ? { was } : {}), paused, ...(patch.suspended && before !== undefined && !paused ? { rested: before } : {}), schedule: latest.srs[key] ?? null,
    answer: patch.deepWords ? { before: latest.deepWords[id], after: patch.deepWords[id] } : null,
  } : null;
}

/** The word a card to check keeps (keepDraftWord). Several cards to check can name one word, and it has one card. */
const draftWord = (draft) => String(draft?.surface || draft?.word || '').trim();

/** What a press is at work on: the word, so that a Save on one card and the Undo of another wait for one another. */
function pressOn(journal, { draftId, targetCmdId }) {
  const id = draftId || (targetCmdId && journal.readEntries().find((entry) => entry.type === 'draft-confirm' && entry.cmdId === targetCmdId)?.data?.draftId);
  return (id && draftWord(journal.readDrafts().find((draft) => draft?.draftId === id))) || id || targetCmdId;
}

/** The card a checked card's wish kept, as that wish's Undo takes it back, or null: a card that was there before the wish,
 * one the learner has changed or answered since, or one that is gone already is not the wish's to take. Nor is it while
 * another wish for the same word holds, from this card to check or another: the last of them takes what the first one kept,
 * if that one still held when this wish was made. A word it found there from longer ago stays.
 * This wish's own Undo may be written already, where it was cut off before it reached the card. */
function draftKeepToUndo(journal, cmdId) {
  const entries = journal.readEntries(), drafts = journal.readDrafts();
  const undoneAt = (id) => entries.findIndex((entry) => entry.type === 'undo' && entry.data?.targetCmdId === id);
  const wishes = entries.filter((entry) => entry.type === 'draft-confirm' && entry.data?.draftId && entry.data.disposition !== 'discard');
  const wish = wishes.find((entry) => entry.cmdId === cmdId);
  if (!wish) return null;
  const draftOf = ({ data }) => drafts.find((draft) => draft?.draftId === data.draftId);
  const id = draftWord(draftOf(wish));
  const mates = wishes.filter((entry) => entry.data.draftId === wish.data.draftId || (id && draftWord(draftOf(entry)) === id));
  if (mates.some((entry) => entry !== wish && undoneAt(entry.cmdId) < 0)) return null;
  const same = (a, b) => canonicalRecordJson(a ?? null) === canonicalRecordJson(b ?? null);
  for (const draft of mates.filter((entry) => entry === wish || undoneAt(entry.cmdId) > entries.indexOf(wish) || entry.data.draftId === wish.data.draftId).map(draftOf)) {
    const addition = draft?.addition, row = addition && S.taken.find((entry) => entry.t === 'word' && entry.id === addition.item.id);
    if (row && same(row, addition.item) && same(S.srs[srsKey('word', row.id)], addition.schedule)) return { draftId: draft.draftId, addition };
  }
  return null;
}

/** Undo of a checked card's wish. The record is asked first whether the card may go (`take` with true), then the journal
 * takes the wish back, and only then the card goes: a journal that cannot write changes nothing, and an Undo that is cut
 * off leaves the card. Its draft still knows the card then, so the same Undo, or a new Save and its Undo, finishes it. */
async function undoDraftWish(journal, cmdId, append, take, refresh) {
  const asked = draftKeepToUndo(journal, cmdId);
  const taken = async (addition, ask) => {
    if (!(await take(addition, ask))) throw new Error('card-not-taken-back');
  };
  if (asked) await taken(asked.addition, true);
  const entry = journal.readEntries().find((row) => row.type === 'undo' && row.data?.targetCmdId === cmdId) || await append();
  // looked up again: another window's wish may have come in with that write, or an answer since
  const kept = asked && draftKeepToUndo(journal, cmdId);
  if (kept) {
    await taken(kept.addition);
    refresh(kept.addition);
    // only tidiness: a card that is gone is no longer the row the draft names
    await journal.updateDraftAsync(kept.draftId, { addition: null }).catch(() => {});
  }
  return entry;
}

/** A press on the Words room's cards: what it does (`run`), then the room as it is now (`settled`). One that failed says why
 * where the reason is known (`say` of the error: a word that could not be kept), else that it was not saved. */
function wordsPress(run, settled, tell) {
  return (...press) => void (async () => run(...press))().then(() => settled(), (error) => {
    tell(error?.say || tx('変更を保存できませんでした。もう一度試してください。', 'Could not save that change. Please try again.'));
    settled();
  });
}

function slipAllowed(anchor) {
  const top = document.getElementById('stroke-page') || document.getElementById('sheet');
  // a word of the designed word page stands in a tree of its own inside the page
  return !top || !!top.contains?.(anchor) || !!top.contains?.(anchor?.getRootNode?.()?.host);
}

function miniKanjiWeb(word, anchor, wordReading = '', sourceFrom = null, context = null) {
  const letters = context ? context.rows.map(row => row.char) : [...String(word || '')];
  const chars = [...new Set(letters.filter(c => D.kanji?.[c]))].slice(0, 3);
  if (!chars.length) return null;
  const box = el('div', 'mini-web');
  box.dataset.japaneseLookup = 'off';
  // a kanji row (or a card word) opens its page from its own glyph; the slip leaves inside the cut (enterWord)
  const open = (node) => (event) => {
    event.stopPropagation();
    const row = event.currentTarget;
    go(node, { invoker: anchor, from: row?.querySelector?.('.mini-kanji-glyph') || row || null });
  };
  // the band's head names it, so its tiles read as the word's kanji, not as more words; the door into the
  // word's web stands at the head's end, the way a list's "See all" does
  const top = el('div', 'mini-band-head');
  top.append(el('p', 'mini-band-label', tx('漢字', 'Kanji')));
  box.append(top);
  const list = el('div', 'mini-kanji');
  for (const c of chars) {
    const k = D.kanji[c];
    const row = el('button', 'mini-kanji-row');
    row.type = 'button';
    row.dataset.kanji = c;
    const glyph = el('span', 'mini-kanji-glyph', c);
    glyph.lang = 'ja'; glyph.dataset.uiContent = 'learning';
    row.append(glyph);
    const what = el('span', 'mini-kanji-what');
    if (context) {
      // The card groups repeated glyphs. Never borrow one occurrence's
      // sound for another. Keep structural parts and the original doors.
      const matches = context.rows.filter(item => item.char === c);
      const sound = matches[0]?.sound?.label;
      if (sound && matches.every(item => item.sound?.label === sound)) {
        const line = el('span', 'mini-kanji-readings word-kanji-sound', sound);
        line.lang = 'ja'; line.dataset.uiContent = 'learning';
        what.append(line);
      }
    } else if (word === c) {
      if (bi() && k.m) what.append(el('span', 'mini-kanji-meaning', k.m));
      const own = String(wordReading || '').trim();
      const readings = own ? [own]
        : [...(k.on || []).slice(0, 2), ...(k.kun || []).slice(0, 1).map(kun => String(kun).replace('.', ''))].filter(Boolean);
      if (readings.length) {
        const line = el('span', 'mini-kanji-readings', readings.join(' · '));
        line.lang = 'ja'; line.dataset.uiContent = 'learning';
        what.append(line);
      }
    }
    const parts = mainParts(c).filter((part) => part !== c);
    if (parts.length) {
      const set = el('span', 'mini-kanji-parts');
      parts.forEach((part, i) => {
        if (i) { const plus = el('span', 'mini-kanji-plus', '+'); plus.setAttribute('aria-hidden', 'true'); set.append(plus); }
        const piece = el('span', 'mini-kanji-part', part);
        piece.lang = 'ja'; piece.dataset.uiContent = 'learning';
        set.append(piece);
        // the part's name follows the page's language (review round 2 #7): in English its meaning, from
        // the kanji data; in 日本語 its reading, from the radical names. A part with neither shows none.
        if (bi()) {
          const meaning = partGloss(c, part);
          if (meaning) set.append(el('span', 'mini-kanji-part-name mini-kanji-part-meaning', meaning));
        } else {
          const info = shapeLabelsFor(D).get(part);
          const name = D.radicals?.[part]?.name ||
            (info?.kind === 'form' && !info.ambiguous ? info.name : '');
          if (name) { const n = el('span', 'mini-kanji-part-name', name); n.lang = 'ja'; n.dataset.uiContent = 'learning'; set.append(n); }
        }
      });
      what.append(set);
    }
    row.append(what);
    row.addEventListener('click', open({ t: 'kanji', id: c, ...(sourceFrom ? { from: sourceFrom } : {}) }));
    list.append(row);
  }
  box.append(list);
  // also in your cards: saved words that share a kanji with this one
  const kin = [];
  for (const t of S.taken) {
    if (t.t !== 'word' || t.id === word || kin.includes(t.id)) continue;
    if (chars.some((c) => String(t.id).includes(c))) kin.push(t.id);
    if (kin.length >= 4) break;
  }
  if (kin.length) {
    const cards = el('p', 'mini-cards');
    cards.append(el('span', 'mini-cards-label', tx('あなたのカードにも', 'Also in your cards')));
    for (const w of kin) {
      const b = el('button', 'mini-card-word', w);
      b.type = 'button'; b.lang = 'ja'; b.dataset.uiContent = 'learning';
      b.addEventListener('click', open({ t: 'word', id: w }));
      cards.append(b);
    }
    box.append(cards);
  }
  // the web: the Words room's word web when it is there, otherwise the first kanji's own entry (its
  // parts and family). The door says what it shows, in plain words (John T5: "Open the web?? what does
  // that even mean."): the words related to this one through its kanji.
  const web = el('button', 'mini-web-open');
  web.type = 'button';
  web.append(el('span', 'mini-web-label', tx('関連語', 'Related words')));
  const chevron = el('span', 'mini-entry-chevron', '›');
  chevron.setAttribute('aria-hidden', 'true');
  web.append(chevron);
  web.addEventListener('click', (event) => {
    event.stopPropagation();
    if (typeof window.openWordWeb === 'function') { removeMini(); window.openWordWeb(word); return; }
    open({ t: 'kanji', id: chars[0], ...(sourceFrom ? { from: sourceFrom } : {}) })(event);
  });
  top.append(web);
  return box;
}

function keepFloatingBeside(card, anchor, { follow = false } = {}) {
  // Hfix-1A (19) · a slip drawn again in place keeps its wiring (below): it is only seated again from what it now says
  if (card._kept?.anchor === anchor) { card._kept.again(); return; }
  let watch = null, watched = [], last = 0, lastContent = 0;
  card._kept = { anchor, again: () => {
    placeFloating(card, anchorBox(anchor));
    if (watch) { for (const band of watched) watch.unobserve(band); watched = [...card.children]; for (const band of watched) watch.observe(band); }
    last = card.getBoundingClientRect().height;
    lastContent = card.scrollHeight;
  } };
  placeFloating(card, anchorBox(anchor));
  card.addEventListener('scroll', () => markCardMore(card), { passive: true });
  card.addEventListener('focusin', () => {
    requestAnimationFrame(() => { if (card.isConnected) revealFloatingFocus(card); });
  });
  // a word that moves (the sky's words glide as a family blooms and the camera settles) keeps its slip beside it
  if (follow) {
    let was = anchor.getBoundingClientRect();
    const tick = setInterval(() => {
      if (!card.isConnected || !anchor.isConnected) { clearInterval(tick); return; }
      const now = anchor.getBoundingClientRect();
      if (Math.abs(now.left - was.left) < 1 && Math.abs(now.top - was.top) < 1) return;
      was = now;
      placeFloating(card, anchorBox(anchor));
    }, 120);
  }
  if (typeof ResizeObserver !== 'function') return;
  // Hfix-1A · a card cut to its room keeps its box when what is inside it grows (the sense arriving after "…"), so its
  // content's own height is watched too: the cut is chosen again on the rows as they now stand
  last = card.getBoundingClientRect().height;
  lastContent = card.scrollHeight;
  let grow = null, frame = 0;
  const seat = () => {
    if (!card.isConnected || !anchor.isConnected) { watch?.disconnect(); grow?.disconnect(); return; }
    if (Math.abs(card.getBoundingClientRect().height - last) < 1 && Math.abs(card.scrollHeight - lastContent) < 1) return;
    placeFloating(card, anchorBox(anchor));
    last = card.getBoundingClientRect().height;
    lastContent = card.scrollHeight;
  };
  // L · seating the card resizes the very element the ResizeObserver watches (maxHeight), and a size changed inside
  // its own callback is left undelivered in that frame (WebKit raises it as a page error: Save ▾'s menu unfolding grew
  // #mini 476 → 399 inside one callback). So the ResizeObserver never writes: a change of the card's own content (the
  // menu unfolding or folding, a reason line, Save's note) is seated by a MutationObserver before the frame paints, and
  // a size that changes with no content change (a late font) is seated in the next frame
  if (typeof MutationObserver === 'function') {
    grow = new MutationObserver(seat);
    grow.observe(card, { childList: true, subtree: true, characterData: true });
  }
  watch = new ResizeObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; seat(); });
  });
  watch.observe(card);
  watched = [...card.children];
  for (const band of watched) watch.observe(band);
}

function slipScroller(anchor) {
  if (!anchor?.isConnected || !anchor.matches?.('#reader .tok, .japanese-lookup-word, .sentence-tok, .wd')) return null;
  for (let n = anchor.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    if (n.id === 'mini') return null;
    const style = getComputedStyle(n);
    if (/(auto|scroll|overlay)/.test(style.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
    if (style.position === 'fixed') return null;
  }
  return 'window';
}

/** A card in a scrolling page moves as its word does: its scroller has moved. */
export function pageMoved(scroller) {
  const card = standingSlip();
  if (card?._seat?.scroller === scroller) travelSlip(card);
}
// a scroll inside a page (any scroller but the window, whose cards ride in its own layer) carries its word's card along
if (typeof document !== 'undefined') document.addEventListener('scroll', (event) => pageMoved(event.target), { capture: true, passive: true });

function travelSlip(card) {
  const seat = card._seat, anchor = card._kept?.anchor;
  if (!seat || !card.isConnected || !anchor?.isConnected) return;
  const now = anchor.getBoundingClientRect();
  const top = seat.top + (now.top - seat.anchor.top), left = seat.left + (now.left - seat.anchor.left);
  card.style.top = `${top}px`;
  card.style.left = `${left}px`;
  card.dataset.floatingTop = String(top);
  const box = card.getBoundingClientRect();
  const cutTop = Math.max(0, seat.frame.top - box.top), cutBottom = Math.max(0, box.bottom - seat.frame.bottom);
  card.style.clipPath = cutTop || cutBottom ? `inset(${cutTop}px 0 ${cutBottom}px 0)` : '';
}

function keptState(node) {
  if (node.t === 'word') return wordCaptureState(node);
  return S.taken.some((row) => row.t === node.t && row.id === node.id) ? 'taken' : 'take';
}

function listsWithout(latest, node) {
  const same = sameItem(node), lists = { ...latest.lists }, memberships = [];
  for (const name of Object.keys(latest.lists || {})) {
    const rows = latest.lists[name];
    if (!Array.isArray(rows) || !rows.some(same)) continue;
    rows.forEach((row, index) => { if (same(row)) memberships.push({ name, index, row }); });
    setOwnRecordValue(lists, name, rows.filter((row) => !same(row)));
  }
  return { lists, memberships };
}

async function unsaveEverywhere(node) {
  const key = srsKey(node.t, node.id);
  if (capturePending.has(key) || !recordWritable()) return null;
  capturePending.add(key);
  try {
    const same = sameItem(node);
    // D23: the removal names the card this control stood for when it was painted; another entry's card is never touched
    const expected = node.t === 'word' ? wordNodeIdentity(node, S) : null;
    const expectedRows = canonicalRecordJson(S.taken.filter(same));
    const holds = (record) => {
      if (canonicalRecordJson(record.taken.filter(same)) !== expectedRows) {
        throw Object.assign(new Error('stale-ui-patch'), { code: 'stale-ui-patch' });
      }
      if (expected && !sameWordIdentity(expected, wordCardIdentity(record, node.id))) {
        throw Object.assign(new Error('word-identity-conflict'), { code: 'word-identity-conflict' });
      }
    };
    const capture = (latest) => ({
      rows: latest.taken.map((row, index) => ({ row, index })).filter(({ row }) => same(row)),
      answer: node.t === 'word' ? canonicalRecordJson(latest.deepWords?.[node.id] ?? null) : null,
    });
    let took = null;
    if (S.assessmentLearning && ['word', 'kanji', 'grammar', 'particle', 'sentence', 'question'].includes(node.t)) {
      // Bind the inverse to the same queued snapshot the host removes from.
      const remember = (latest) => {
        holds(latest);
        took = {
          ...capture(latest), assessment: true, memberships: listsWithout(latest, node).memberships,
          hadPriorSuppression: latest.assessmentLearning.suppressions.some((row) => row.key === key),
        };
      };
      const removed = await suppressAssessmentCards({ kind: 'remove', key, removeFromLists: true },
        remember, (entry) => { took.removedSuppression = entry; });
      return removed ? took : null;
    }
    const ok = await commitStorePatch((latest) => {
      holds(latest);
      const out = listsWithout(latest, node);
      took = { ...capture(latest), assessment: false, memberships: out.memberships };
      return { taken: latest.taken.filter((row) => !same(row)), ...(out.memberships.length ? { lists: out.lists } : {}) };
    });
    return ok ? took : null;
  } catch { return null; }
  finally { capturePending.delete(key); }
}

function holdRing(x, y) {
  const ring = el('span', 'hold-ring');
  ring.setAttribute('aria-hidden', 'true');
  const track = el('span', 'hold-ring-track');
  const right = el('span', 'hold-ring-half is-right');
  const left = el('span', 'hold-ring-half is-left');
  const rightArc = el('span', 'hold-ring-arc');
  const leftArc = el('span', 'hold-ring-arc');
  right.append(rightArc);
  left.append(leftArc);
  ring.append(track, right, left);
  ring.style.left = `${Math.round(x)}px`;
  ring.style.top = `${Math.round(y)}px`;
  document.body.append(ring);
  const runs = [];
  if (pageCutAllowed()) {
    const half = (GESTURE.MENU_MS - GESTURE.RING_MS) / 2;
    const turn = [{ transform: 'rotate(-135deg)' }, { transform: 'rotate(45deg)' }];
    runs.push(rightArc.animate(turn, { duration: half, easing: 'linear', fill: 'both', id: 'kairo-hold-ring' }));
    runs.push(leftArc.animate(turn, { duration: half, delay: half, easing: 'linear', fill: 'both', id: 'kairo-hold-ring-2' }));
  } else ring.classList.add('is-whole');
  let gone = false;
  const leave = (cls, ms) => {
    if (gone) return;
    gone = true;
    ring.classList.add(cls);
    setTimeout(() => ring.remove(), ms);
  };
  return {
    cancel() { for (const run of runs) run.cancel(); leave('is-leaving', 160); },
    settle(kept) {
      for (const run of runs) { try { run.finish(); } catch { /* already done */ } }
      leave(kept ? 'is-kept' : 'is-leaving', 220);
    },
  };
}

function sealTarget() {
  // SAVE · a fresh save's seal lands on Saved today, where he will find the word again
  for (const id of ['saved-today', 'tray', 'tab-review', 'tab-today']) {
    const node = document.getElementById(id);
    const box = node?.getBoundingClientRect();
    if (box?.width && box.height && getComputedStyle(node).visibility !== 'hidden') return node;
  }
  return null;
}

function flySeal(anchor, { countFrom = null } = {}) {
  const word = glyphBox(anchor) || anchor.getBoundingClientRect();
  if (!word?.width || !word.height) return null;
  const size = 26;
  const flight = el('span', 'seal-flight');
  flight.setAttribute('aria-hidden', 'true');
  const rise = el('span', 'seal-rise');
  const stamp = el('span', 'seal-stamp', '印');
  stamp.lang = 'ja';
  rise.append(stamp);
  flight.append(rise);
  // pressed at the word's upper right shoulder, over its last glyph's corner, never over the whole word
  const x = Math.round(word.left + word.width - size * 0.4);
  const y = Math.round(word.top - size * 0.45);
  flight.style.left = `${x}px`;
  flight.style.top = `${y}px`;
  document.body.append(flight);
  const done = () => flight.remove();
  if (!pageCutAllowed()) {
    flight.classList.add('is-still');
    setTimeout(done, 700);
    return null;
  }
  const press = stamp.animate([
    { transform: 'scale(1.6) rotate(-9deg)', opacity: 0 },
    { transform: 'scale(0.94) rotate(-9deg)', opacity: 1, offset: 0.72 },
    { transform: 'scale(1) rotate(-9deg)', opacity: 1 },
  ], { duration: motionMs('--motion-fast', 180), easing: motionEase('--ease-enter'), fill: 'both', id: 'kairo-seal-press' });
  const target = sealTarget();
  const count = target?.querySelector('.tray-count');
  const truth = count?.textContent;
  if (count && countFrom != null) count.textContent = String(countFrom);
  if (!target) {
    press.finished.then(() => stamp.animate([{ opacity: 1 }, { opacity: 0 }],
      { duration: motionMs('--motion-quick', 160), delay: motionMs('--motion-long', 400), fill: 'both' }).finished).then(done, done);
    return press;
  }
  const to = target.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (x + size / 2), dy = to.top + to.height / 2 - (y + size / 2);
  const wait = motionMs('--motion-fast', 180) + motionMs('--motion-ma', 120);
  const travel = motionMs('--motion-long', 400);
  const across = flight.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(${dx}px, 0, 0)` }],
    { duration: travel, delay: wait, easing: motionEase('--ease-ink'), fill: 'both', id: 'kairo-seal' });
  rise.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(0, ${dy}px, 0)` }],
    { duration: travel, delay: wait, easing: motionEase('--ease-enter'), fill: 'both', id: 'kairo-seal-rise' });
  stamp.animate([
    { transform: 'scale(1) rotate(-9deg)', opacity: 1 },
    { transform: 'scale(0.62) rotate(0deg)', opacity: 1, offset: 0.82 },
    { transform: 'scale(0.4) rotate(0deg)', opacity: 0 },
  ], { duration: travel, delay: wait, easing: 'linear', fill: 'forwards', composite: 'replace', id: 'kairo-seal-shrink' });
  across.finished.then(() => {
    if (count?.isConnected && countFrom != null && count.textContent === String(countFrom)) count.textContent = truth;
    if (target.isConnected) {
      target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
        { duration: motionMs('--motion-quick', 160), easing: motionEase('--ease-standard'), id: 'kairo-seal-land' });
    }
  }, () => { if (count?.isConnected && truth != null) count.textContent = truth; }).finally(done);
  return across;
}

function markStripMore(strip) {
  const more = strip.scrollHeight - strip.scrollTop - strip.clientHeight > 1;
  if (strip.dataset.more !== String(more)) strip.dataset.more = String(more);
}

function sealHostedWord(node, label, anchor, { created = false, keyboard = false } = {}) {
  if (!anchor?.isConnected || !closeSealStrip()) return;
  if (!standingSlip()?.contains(anchor)) removeMini();
  hideReaderToast();
  const facts = { g: null, held: false, node, state: keptState(node), identityHeld: false };
  const door = { label, copyText: label, entryAvailable: true, save: () => facts,
    openEntry: (mode) => go(node, { invoker: anchor, instant: mode === 'keyboard' }) };
  const countFrom = S.taken.length - (created ? 1 : 0);
  openSealStrip(anchor, door, facts, { status: created ? 'created' : keptState(node) === 'taken' ? 'already-kept' : 'failed' }, { keyboard });
  if (created) requestAnimationFrame(() => { if (anchor.isConnected) flySeal(anchor, { countFrom }); });
}

function wordClipKey(surface, reading) {
  return surface && reading ? `${surface}|${reading}` : null;
}

/** Manifest v2 only: { v:2, lock:{model}, words:{ "<surface>|<reading>": {...} } }. A v1 manifest
 * is legacy — readable, but it declares no approved clips, because its keys are spellings and a
 * spelling cannot choose between 年 ねん and 年 とし. A manifest whose lock names another model is
 * refused outright: that is how an unauditioned voice would otherwise slip in. */
function approvedWordManifest(m) {
  if (!m || typeof m !== 'object') return null;
  if (m.v !== 2) return { v: 1, legacy: true, words: {} };
  if (m.lock?.model !== VOICE_LOCK.model) return { v: 1, legacy: true, words: {} };
  return m && m.words && typeof m.words === 'object' ? m : { v: 1, legacy: true, words: {} };
}

function wordClipFor(m, surface, reading, role = 'word', entrySeq = null) {
  m = approvedWordManifest(m);
  const key = wordClipKey(surface, reading);
  if (!m || m.legacy || !key) return null;
  const entry = m.words?.[key];
  if (!entry || typeof entry.src !== 'string') return null;
  const wanted = voiceForRole(role);
  // the role law, enforced at the point of play: the second voice is not a fallback
  if (entry.voice !== wanted) return null;
  // identity is stated, never defaulted: the clip names the very role it is asked for, and the
  // locked model; a clip with no role or no model is not an approved clip
  if (entry.speakerRole !== role || entry.model !== VOICE_LOCK.model) return null;
  // the clip must live in its own voice's folder: a path is a claim and it is checked
  if (!new RegExp(`^audio/w/${entry.voice}/[a-zA-Z0-9_-]+\\.(?:m4a|mp3|wav|ogg)$`, 'u').test(entry.src)) return null;
  if (entrySeq && entry.entrySeq && String(entry.entrySeq) !== String(entrySeq)) return null;
  return entry;
}

function openSlip(node, { anchor, from = 'lookup', host = null, look = null, note = null, sentence = null, focus = false,
  onClose = null, entry, key = null, redo = false, why = '', reveal = null, clearReveal = null, readingVisible = null, onStage = null,
  gloss = null } = {}) {
  if (!anchor?.isConnected) return null;
  if (!redo && diveFromSlip(anchor)) return null;
  const kind = node?.t === 'kanji' ? 'kanji' : node?.t === 'particle' ? 'particle' : node?.t === 'grammar' ? 'grammar' : 'word';
  let token;
  let record = null;
  let save = host ? 'host' : 'default';
  let kanji = true;
  let entryAvailable = entry !== false;
  if (!node) {
    const label = look?.label || look?.surface || '';
    token = { s: look?.surface || label, b: label, r: look?.reading || '', c: false };
    save = 'none';
    entryAvailable = typeof entry === 'function';
  } else if (kind === 'word') {
    // G2 · a kept word's door names its entry: when the dictionary cannot (cold, offline), its card's own answer speaks
    record = lookup(node.id, node.seq ?? null, node.reading || '') || savedNodeRecord(node);
    token = { s: look?.surface || node.id, b: node.id, r: node.reading || record?.r || look?.reading || '', c: !!record,
      ...(node.seq != null && node.seq !== '' ? { seq: node.seq } : {}) };
    // R · a reading of its own the quick dictionary does not carry asks the full dictionary now: its entry sheet
    // resolves it, and the next look at the word stands for the entry read that way
    void readyTokenReading(token);
    if (entry === undefined) entryAvailable = !!record;
  } else if (kind === 'kanji') {
    const k = D.kanji?.[node.id];
    token = { s: node.id, b: node.id, r: look?.reading || kanjiSlipReading(k), c: !!k };
    look = { ...(look || {}), ...(!String(look?.gloss || '').trim() && String(k?.m || '').trim()
      ? { gloss: String(k.m).toLowerCase(), glossLang: 'en' } : {}) };
    kanji = false;
    if (entry === undefined) entryAvailable = !!k;
  } else if (kind === 'particle') {
    token = { s: look?.surface || look?.label || node.id, b: look?.label || node.id, r: look?.reading || '' };
    save = 'none';
    kanji = false;
  } else {
    token = { s: look?.surface || look?.label || node.id, b: look?.label || node.id, r: look?.reading || '' };
    kanji = false;
  }
  const onEntry = (modality) => {
    if (typeof entry === 'function') {
      removeMini();
      entry(modality);
    } else if (node) go(node, { invoker: anchor, from: slipHeadword() || anchor, instant: modality === 'keyboard' }); // the slip leaves inside the cut (enterWord)
  };
  // Ladder · a caller whose word stands in a line of text passes its English rung (`gloss`); the sky, the Words room and
  // the deck pass none and keep reading → stage
  return activateWordLadder(anchor, { surface: token.s, reading: look?.reading || token.r, reveal, clearReveal, readingVisible, redo, from,
    ...(gloss ? { gloss } : {}),
    openStage: () => {
      const stage = showMini(anchor, token, onEntry, { focusEntry: focus, record, entryAvailable, sentence, look, kind, save, host, note,
        source: from, key, kanji, onClose, follow: from === 'drift' || from === 'sky', nodeFor: node && kind !== 'word' ? { t: node.t, id: node.id } : null,
        entryNode: typeof entry === 'function' ? null : node, why });
      if (stage) onStage?.(stage);
      return stage;
    } });
}

/** A part of a usage example that says what it means there. It is not a word to save; a particle keeps its page. */
function guidePartMenu(span, token) {
  if (!token.guideNote) return null;
  const pt = token.p === '助詞' && PARTICLES.find(item => item.p === token.s);
  const page = pt ? { t: 'particle', id: pt.id } : null;
  const quickLook = mode => openSlip(page, { anchor: span, focus: mode === 'keyboard', key: '',
    look: { label: token.s, reading: token.r, gloss: tx(...token.guideNote), glossLang: bi() ? 'en' : 'ja' } });
  return { target: { kind: page ? 'particle' : 'phrase', id: page?.id || token.s }, label: token.s, entryAvailable: !!page,
    save: null, quickLook, openEntry: page ? mode => go(page, { invoker: span, instant: mode === 'keyboard' }) : quickLook };
}

function savedRecordNoteDraft(key) {
  const drafts = readRecordDrafts(); const text = drafts[key];
  if (typeof text !== 'string') return null;
  let basis;
  try { basis = JSON.parse(drafts[`${key}:basis`] || 'null'); } catch { /* A saved draft never supplies authority. */ }
  return { text, expected: basis?.expected || null, generation: basis?.generation || null,
    baselineText: typeof basis?.baselineText === 'string' ? basis.baselineText : null };
}

function keptStarWhy(record, id, now = Date.now(), notYet = null, reasons = {}) {
  if (!nonEmptyString(id)) return '';
  const skey = srsKey('word', id);
  const since = now - TODAY_SKY_MISS_DAYS * 86400000;
  // 1 · missed lately: the review log's Again, and a practice or test answer wrong
  let miss = null;
  const later = (row, test) => { if (!miss || row[0] > miss.at) miss = { at: row[0], test }; };
  reasons.withdrawals ??= lessonWithdrawals(record.revlog || [], record.obslog || []);
  const { undone, struck } = reasons.withdrawals;
  for (const [i, row] of (record.revlog || []).entries()) {
    if (Array.isArray(row) && !undone.has(i) && row[1] === skey && row[2] === 1 && row[0] >= since) later(row, false);
  }
  for (const [i, row] of (record.obslog || []).entries()) {
    if (!Array.isArray(row) || struck.has(i) || row[0] < since || !['probe', 'dojo', 'lesson', 'mock'].includes(row[1])) continue;
    if (row[3] === 1 && row[2] === skey) later(row, row[1] === 'mock');
  }
  if (miss) return todaySkyWhy('missed', miss);
  // 2 · his own "Not yet", the same read X-9 gives Today's sky
  const marked = notYet || new Set(notYetMarks(record).map((mark) => mark.id));
  if (marked.has(id)) return todaySkyWhy('unknown');
  // 3 · looked up on two or more occasions, ten minutes apart
  const times = [];
  for (const row of record.obslog || []) {
    if (!Array.isArray(row) || row[1] !== 'tap' || row[3] < 2 || row[2] !== skey) continue;
    if (!times.length || row[0] - times[times.length - 1] >= 10 * 60000) times.push(row[0]);
  }
  if (times.length >= 2) return todaySkyWhy('looked', { times: times.length });
  // 4 · due today, by the card's own instant
  const card = plainRecord(record.srs) && owns(record.srs, skey) && plainRecord(record.srs[skey]) ? record.srs[skey] : null;
  if (card && validInstant(card.due) && Date.parse(card.due) <= endOfStudyDay(new Date(now))) return todaySkyWhy('due');
  return '';
}

function sheetTakeLabel(saved = false) {
  return saved ? tx('保存済み ✓', 'Saved ✓') : tx('保存', 'Save');
}

function listReading(item) {
  if (item.t !== 'word') return '';
  const answer = savedAnswerFor(item);
  return answer?.status === 'available' ? answer.reading : '';
}

function listGloss(item) {
  if (item.t !== 'word') return '';
  const answer = savedAnswerFor(item);
  return answer?.status === 'available' ? answer.meanings[0] : '';
}

function listToMarkdown(name, items) {
  const lines = [`# ${name} — Bunki`, '', `${items.length} 件 · ${dayKey()}`, ''];
  for (const item of items) {
    const reading = listReading(item);
    const caption = D.wordCaption?.(item, reading);
    const r = caption?.reading || reading;
    const g = listGloss(item);
    const kind = item.t !== 'word' ? `［${item.kind || NODE_KIND[item.t]?.[0] || item.t}］` : '';
    lines.push(`- ${caption?.word || item.label}${r ? `（${r}）` : ''}${kind}${g ? ` — ${g}` : ''}`);
  }
  return lines.join('\n') + '\n';
}

function openWordWebLadder(item, section, anchor, keyboard = false, redo = false) {
  const node = wwSlipNode(item);
  if (!node) { wwRecentre({ type: item.type, key: item.key }, section, anchor); return; }
  const reading = node.t === 'kanji' ? kanjiSlipReading(D.kanji?.[node.id]) : lookup(node.id)?.r || '';
  const glyph = anchor.querySelector('.ww-g') || anchor.querySelector('span') || anchor;
  openSlip(node, { anchor, from: 'lookup', focus: keyboard, redo,
    reveal: () => inlineWordReading(glyph, reading),
    readingVisible: () => !!reading && !bi() && kataToHira(anchor.querySelector('.ww-cap')?.textContent || '') === kataToHira(reading),
    onStage(stage) {
      const follow = stage.querySelector('.mini-web-open') || el('button', 'mini-web-open');
      if (!follow.isConnected) { follow.type = 'button'; stage.append(follow); }
      // Replace the generic Related words callback with this exact typed node.
      const action = follow.cloneNode(false);
      action.dataset.action = 'word-web.centre';
      action.textContent = tx('この語を中心に', 'Centre the web here');
      action.addEventListener('click', event => { event.stopPropagation(); wwRecentre({ type: item.type, key: item.key }, section, anchor); });
      follow.replaceWith(action);
    },
  });
}

function takenContext(item, matches = null, previousSentence = false, example = null) {
  // A word without a captured passage can have shown an admitted article example.
  // Use only that live row, and only if the old sentence had a single possible answer.
  if (example) {
    const { passage: p, start, targetOffset: k, tokens, index } = example;
    if (!previousSentence || !matches || item.ctx != null || item.from || item.sourceContextRef || !p || example.bank ||
        !Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(k) || k < 0 || !Array.isArray(tokens) ||
        !matches(tokens[k]) || (index != null && index !== start + k)) return null;
    const source = { ctx: { p, i: start + k, scope: 'sent' } };
    const now = takenContext(source, matches);
    if (!now || now.start !== start || now.tokens.length !== tokens.length) return null;
    const old = takenContext(source, matches, true);
    return old?.tokens.filter(matches).length === 1 ? old : null;
  }
  const ctx = item.ctx;
  if (!ctx) return roomTakenContext(item, matches);
  const p = D.passages.find((x) => x.id === ctx.p);
  if (!p) {
    // an archive capture on a fresh boot: pull the stack's index in quietly
    if (!D.archive && !D.archiveLoading && window.__CORRIDOR_STANDALONE__ !== true) {
      ensureArchiveIndex()
        .then(() => {
          if (S.view === 'review') render();
        })
        .catch(() => {});
    }
    return null;
  }
  if (!p.tokens) {
    ensureArticle(p)
      .then(() => {
        if (S.view === 'review') render();
      })
      .catch(() => {});
    return null;
  }
  // An upgraded article can have fewer tokens or a different word at this
  // position. Keep the saved row intact and use the ordinary word prompt.
  const token = p.tokens[ctx.i];
  if (!Number.isInteger(ctx.i) || !token || (matches && !matches(token))) return null;
  let start = 0;
  let end = p.tokens.length;
  // A heading or list entry can end without punctuation. Both scopes stop there.
  const paragraphs = Array.isArray(p.paras) && p.paras.length;
  // Only an old sentence lock can ask for punctuation-only bounds. New faces always respect paragraphs.
  if (previousSentence && (ctx.scope !== 'sent' || !paragraphs)) return null;
  if (paragraphs && !previousSentence) {
    for (const ps of p.paras) {
      if (!Number.isInteger(ps) || ps < 0 || ps > p.tokens.length) continue;
      if (ps <= ctx.i) start = Math.max(start, ps);
      else end = Math.min(end, ps);
    }
  }
  if (ctx.scope !== 'para' || !paragraphs) {
    for (let k = ctx.i - 1; k >= start; k--) {
      if (['。', '！', '？'].includes(p.tokens[k].s)) {
        start = k + 1;
        break;
      }
    }
    for (let k = ctx.i; k < end; k++) {
      if (['。', '！', '？'].includes(p.tokens[k].s)) {
        end = k + 1;
        break;
      }
    }
  }
  // Old locks did not store targetOffset. A later picker change can point to the other matching copy.
  const at = item.from?.index;
  if (previousSentence && matches && item.from?.passage === p.id && Number.isInteger(at) &&
      at !== ctx.i && at >= start && at < end && matches(p.tokens[at])) return null;
  return { tokens: p.tokens.slice(start, end), source: learnerSourceLabel(p), passage: p.id, start, targetOffset: ctx.i - start };
}

/** What two identities establish about each other, for held copy only; it never decides
 * identity (sameWordIdentity does). `node` is the identity a door stands for
 * (wordNodeIdentity), `card` the one the record's card claims (wordCardIdentity).
 *   other-entry    both name entries, and the numbers differ.
 *   other-reading  both name the same entry, with two different known readings.
 *   unestablished  anything else: the core record beside an entry (上手 beside 上手#1353320),
 *                  saved text, unknown, or a reading nothing records. */
function wordIdentityRelation(node, card) {
  if (node?.kind !== 'seq' || card?.kind !== 'seq') return 'unestablished';
  if (node.seq !== card.seq) return 'other-entry';
  if (nonEmptyString(node.reading) && nonEmptyString(card.reading) && node.reading !== card.reading) return 'other-reading';
  return 'unestablished';
}

function entryCueReading(node) {
  if (node?.seq == null || node.seq === '' || !nonEmptyString(node.reading)) return node?.reading;
  const row = dictionaryRowBySeq(node.seq);
  if (!Array.isArray(row) || String(row[0]) !== String(node.seq)) return node.reading;
  const kana = entryKanaIndex(row, node.reading, node.id);
  return kana >= 0 ? row[5][kana] : node.reading;
}

function wordDepth(node, record = S, now = Date.now()) {
  const identity = encounterIdentity(node);
  if (!identity) return null;
  const key = encounterKey(identity);
  const met = metReadable(record.met) && owns(record.met.entries, key) && plainRecord(record.met.entries[key]) ? record.met.entries[key] : null;
  const index = depthIndex(record);
  const skey = srsKey('word', identity.id);
  const stored = plainRecord(record.srs) && owns(record.srs, skey) && plainRecord(record.srs[skey]) ? record.srs[skey] : null;
  const row = index.takenRows.get(identity.id) || null;
  const listed = index.listed.has(identity.id);
  const held = !!row || listed || !!stored || index.reviewed.has(skey);
  const match = held ? depthIdentityMatch(identity, wordCardIdentity(record, identity.id)) : 'none';
  if (typeof domainMasteryView === 'function') {
    const unified = domainMasteryView({
      t: 'word',
      id: identity.id,
      identity,
      match,
      key,
      skey,
      stored,
      keptRow: !!row || listed,
      hasTakenRow: !!row,
      held,
      met,
      ...(match === 'same' && stored ? { retrievability: depthRetrievability(stored, now) } : {}),
    }, record, undefined, now);
    if (unified) return unified;
  }
  const days = met ? met.days : 0;
  let depth = days >= 2 ? 'again' : days >= 1 ? 'met' : 'unmet';
  let review = null;
  if (match === 'same' && stored) {
    const state = Number.isInteger(stored.state) ? stored.state : 0;
    const stability = finiteNumber(stored.stability) ? stored.stability : 0;
    const r = depthRetrievability(stored, now);
    review = { state, stability, r };
    const recalling = state === 2 && r !== null && r >= DEPTH_RECALL_R;
    depth = deeperDepth(depth, recalling && stability >= DEPTH_OWNED_S ? 'owned'
      : recalling && stability >= DEPTH_RECALLED_S ? 'recalled' : state >= 1 ? 'again' : 'met');
  } else if (match === 'same' && row) depth = deeperDepth(depth, 'met');
  const said = met && plainRecord(met.said) ? met.said : null;
  if (said?.value === 'known') depth = deeperDepth(depth, 'again');
  let cap = null;
  if (said?.value === 'not-yet' && !(match === 'same' && notYetReleased(record, skey, said.cursor))) {
    if (depthRank(depth) > depthRank('again')) cap = 'not-yet';
    depth = shallowerDepth(depth, 'again');
  }
  if (identity.kind === 'unresolved' || match === 'other') {
    if (depthRank(depth) > depthRank('met')) cap = 'identity';
    depth = shallowerDepth(depth, 'met');
  }
  const keptRow = !!row || listed;
  return { depth, kept: keptRow && (match === 'same' || match === 'compatible'), otherKept: keptRow && match === 'other',
    match, identity, key, days, first: met?.first ?? null, last: met?.last ?? null, said: said?.value || null, review, cap };
}

function noteSlipDepth(mini, token, kind, { arriving = true, from = null } = {}) {
  if (kind !== 'word' || !nonEmptyString(token?.b)) return;
  const node = { t: 'word', id: token.b, ...(token.seq != null && token.seq !== '' ? { seq: String(token.seq) } : {}),
    reading: String(token.r || ''), ...(from ? { from } : {}), ...(token.s ? { surface: token.s } : {}) };
  mini.dataset.depthNode = JSON.stringify({ id: node.id, ...(node.seq ? { seq: node.seq } : {}), reading: node.reading });
  if (mini.dataset.demo === 'true') return;
  const identity = encounterIdentity(node);
  if (identity?.kind === 'unresolved' && !dictionaryAnsweredForm(node.id) && D.dictionaryState !== 'error') return;
  if (!arriving && identity?.kind === 'unresolved') return;
  if (from?.passage && Number.isSafeInteger(from.index)) {
    const source = D.passages?.find(p => p.id === from.passage);
    if (source && !articleVocabulary(source).allows(from.index, token.readerSourceEnd)) return;
  }
  void noteEncounter(node, { article: from?.passage && from.passage === S.passageId ? from.passage : null, from });
}

function savedNodeRecord(node, record = S) {
  if (node?.t !== 'word' || node.seq == null || node.seq === '') return null;
  const answer = savedAnswerFor({ t: 'word', id: node.id }, record);
  if (answer?.status !== 'available' || String(answer.seq || '') !== String(node.seq)) return null;
  if (nonEmptyString(node.reading) && nonEmptyString(answer.reading) && kanaReadingKey(answer.reading) !== kanaReadingKey(node.reading)) return null;
  const head = nonEmptyString(answer.head) ? answer.head : node.id;
  return { seq: String(node.seq), head, r: answer.reading, m: answer.meanings, k: [...head].filter((c) => /[一-鿌々]/.test(c)), saved: true };
}

function keptItemNode(t, id) {
  return S.taken.some((row) => row.t === t && row.id === id) ? learningItemNode({ t, id }) : { t, id };
}

function wordArchiveRef(node, rec) {
  const id = node.id;
  const reading = kanaReadingKey(nonEmptyString(rec?.r) ? rec.r : node.reading || '') || '';
  if (rec?.seq != null && rec.seq !== '') return `word:${id}${JSON.stringify({ seq: String(rec.seq), r: reading })}`;
  const core = D.dict?.[id];
  if (core && Array.isArray(rec?.m) && rec.m.length && reading === (kanaReadingKey(core.r || '') || '')) return `word:${id}`;
  return `word:${id}${JSON.stringify({ r: reading })}`;
}

function sheetActionVisitHolds(visit) {
  return !!visit && S.stack.length > 0 && !S.strokes && visit.view === S.view && visit.passageId === S.passageId &&
    visit.stack === S.stack && visit.path.length === S.stack.length && visit.path.every((node, index) => node === S.stack[index]);
}

function drawSheetActionLine(note, key) {
  sheetActionLineKeys.set(note, key);
  note.textContent = sheetActionLine(key);
}

async function toggleTaken(node, label, options) {
  const key = srsKey(node.t, node.id);
  if (capturePending.has(key)) return false;
  capturePending.add(key);
  try {
    const taking = !S.taken.some((entry) => entry.t === node.t && entry.id === node.id);
    if (taking) return options?.expectedRemoval ? false : await commitCapture(node, label, Date.now(), options);
    // D23: a word's removal names the card this control stood for when it was painted.
    // The latest record must still hold that card, or nothing is removed or suppressed:
    // a stale door, or another entry's door on the same spelling (the core mini on a
    // 上手#1580400 card).
    const expected = node.t === 'word' ? wordNodeIdentity(node, S) : null;
    const holds = (record) => {
      if (options?.expectedRemoval) {
        const row = record.taken.find((entry) => entry.t === node.t && entry.id === node.id);
        if (!row || canonicalRecordJson(row) !== canonicalRecordJson(options.expectedRemoval)) {
          throw Object.assign(new Error('stale-ui-patch'), { code: 'stale-ui-patch' });
        }
      }
      if (expected && !sameWordIdentity(expected, wordCardIdentity(record, node.id))) {
        throw Object.assign(new Error('word-identity-conflict'), { code: 'word-identity-conflict' });
      }
    };
    if (S.assessmentLearning && ['word', 'kanji', 'grammar', 'particle', 'sentence', 'question'].includes(node.t)) {
      const hadPriorSuppression = (S.assessmentLearning.suppressions || []).some((row) => row.key === key);
      const notify = (committed) => {
        options?.onSuppression?.({ suppression: committed, hadPriorSuppression });
      };
      if (options?.expectedRemoval) return await suppressAssessmentCards({ kind: 'remove', key }, holds, notify);
      return await suppressAssessmentCards({ kind: 'remove', key }, expected ? holds : null);
    }
    return await commitStorePatch((latest) => {
      holds(latest);
      return { taken: latest.taken.filter((entry) => entry.t !== node.t || entry.id !== node.id) };
    });
  } finally { capturePending.delete(key); }
}

async function replaceWordCard(node, label) {
  const key = srsKey(node.t, node.id);
  if (capturePending.has(key)) return false;
  capturePending.add(key);
  try {
    const replaced = S.taken.find((row) => row.t === node.t && row.id === node.id);
    return await commitCapture(node, label, Date.now(), { replace: true, promote: Number.isFinite(replaced?.started) });
  } finally { capturePending.delete(key); }
}

function wordCaptureState(node, record = S) {
  const row = (record.taken || []).some((entry) => entry.t === node.t && entry.id === node.id);
  if (node.t !== 'word') return row ? 'taken' : 'take';
  const explicit = node.seq != null && node.seq !== '';
  // R · a door on a core spelling carrying a reading the core does not, and naming no entry yet, is not the core's
  // word: its answer stays unconfirmed until the entry read that way is known (readingToken), so it saves nothing
  if (!explicit && node.reading && D.dict?.[node.id] &&
    kataToHira(String(node.reading)) !== kataToHira(String(D.dict[node.id].r || ''))) return 'unavailable';
  if (!row && !wordStudied(record, node.id)) return explicit && !explicitWordSnapshot(node, record) ? 'unavailable' : 'take';
  if (!sameWordIdentity(wordNodeIdentity(node, record), wordCardIdentity(record, node.id))) return 'conflict';
  if (row) return 'taken';
  return explicit && !explicitWordSnapshot(node, record) ? 'unavailable' : 'take';
}

function wordCaptureReadingMismatch(node) {
  if (node?.seq == null || node.seq === '' || !nonEmptyString(node.reading)) return null;
  const row = dictionaryRowBySeq(node.seq);
  if (!Array.isArray(row) || String(row[0]) !== String(node.seq) || !Array.isArray(row[5]) || entryKanaIndex(row, node.reading) >= 0) return null;
  return { here: node.reading, dictionary: row[5][0] || row[1] };
}

function wordCaptureHeldText(node, { route = true } = {}) {
  if (wordCaptureState(node) === 'unavailable') {
    // glance pass 2026-10-01: a learner reads why in plain words, never "the entry's answer"
    const mismatch = wordCaptureReadingMismatch(node);
    if (mismatch) {
      return tx(`この語は保存できない。記事の読み「${mismatch.here}」が辞書の読み「${mismatch.dictionary}」と一致しないため。`,
        `Can’t save this word: the article reads it ${mismatch.here}, the dictionary ${mismatch.dictionary}.`);
    }
    return tx('この項目の答えをまだ確かめられないため、覚えられない。', 'This entry’s answer cannot be confirmed yet, so it cannot be memorized.');
  }
  const relation = wordIdentityRelation(wordNodeIdentity(node, S), wordCardIdentity(S, node.id));
  if (wordCaptureBasis(S, node.id) === 'history') {
    if (relation === 'other-entry') {
      return tx(`「${node.id}」には別の項目の以前のカードの記録が残っているため、ここでは覚える・やめるができない。`,
        `${node.id} keeps history from an earlier card for another entry, so it cannot be memorized or stopped here.`);
    }
    if (relation === 'other-reading') {
      return tx(`「${node.id}」には別の読みの以前のカードの記録が残っているため、ここでは覚える・やめるができない。`,
        `${node.id} keeps history from an earlier card for another reading, so it cannot be memorized or stopped here.`);
    }
    return tx(`「${node.id}」には以前のカードの復習の記録が残っているため、ここでは覚える・やめるができない。`,
      `${node.id} keeps review history from an earlier card, so it cannot be memorized or stopped here.`);
  }
  if (relation === 'other-entry') {
    return tx(`「${node.id}」には別の項目のカードがあるため、ここでは覚える・やめるができない。`,
      `${node.id} holds a card for another entry, so it cannot be memorized or stopped here.`);
  }
  if (relation === 'other-reading') {
    return tx(`「${node.id}」には別の読みのカードがあるため、ここでは覚える・やめるができない。`,
      `${node.id} holds a card for another reading, so it cannot be memorized or stopped here.`);
  }
  if (!route) {
    return tx(`「${node.id}」には保存済みのカードがあるため、ここでは覚える・やめるができない。`,
      `A saved card exists for ${node.id}, so it cannot be memorized or stopped here.`);
  }
  return tx(`「${node.id}」には保存済みのカードがある。管理するには、そのカードを開く。`,
    `A saved card exists for ${node.id}. Open that card to manage it.`);
}

function wordCaptureNoteText(relation, basis, id, shown, studied) {
  if (basis === 'history') {
    if (relation === 'other-entry') {
      return tx(`「${id}」には別の項目の以前のカード（${shown}）の復習の記録が残っている。この入り口はその記録を表していない。表記一つにカード一枚なので、そのまま残す。`,
        `${id} keeps review history from an earlier card for another entry (${shown}). This door doesn't stand for it. One spelling holds one card, so it stays as it is.`);
    }
    if (relation === 'other-reading') {
      return tx(`「${id}」には別の読みの以前のカード（${shown}）の復習の記録が残っている。この入り口はその記録を表していない。表記一つにカード一枚なので、そのまま残す。`,
        `${id} keeps review history from an earlier card for another reading (${shown}). This door doesn't stand for it. One spelling holds one card, so it stays as it is.`);
    }
    return tx(`「${id}」には以前のカード（${shown}）の復習の記録が残っている。この入り口はその記録を表していない。表記一つにカード一枚なので、そのまま残す。`,
      `${id} keeps review history from an earlier card (${shown}). This door doesn't stand for it. One spelling holds one card, so it stays as it is.`);
  }
  if (relation === 'other-entry') {
    return studied
      ? tx(`「${id}」には別の項目（${shown}）のカードと復習の記録があります。表記一つにカード一枚なので、そのまま残します。`,
        `${id} already has a card, with review history, for another entry (${shown}). One spelling holds one card, so it stays as it is.`)
      : tx(`「${id}」には、まだ復習していない別の項目（${shown}）のカードがあります。そのままにすると、いまのカードが残ります。`,
        `${id} has a card for another entry (${shown}) that has not been reviewed yet. Leaving it keeps that card.`);
  }
  if (relation === 'other-reading') {
    return studied
      ? tx(`「${id}」には別の読み（${shown}）のカードと復習の記録があります。表記一つにカード一枚なので、そのまま残します。`,
        `${id} already has a card, with review history, for another reading (${shown}). One spelling holds one card, so it stays as it is.`)
      : tx(`「${id}」には、まだ復習していない別の読み（${shown}）のカードがあります。そのままにすると、いまのカードが残ります。`,
        `${id} has a card for another reading (${shown}) that has not been reviewed yet. Leaving it keeps that card.`);
  }
  return studied
    ? tx(`「${id}」には保存済みのカード（${shown}）と復習の記録がある。この入り口はそのカードを表していない。表記一つにカード一枚なので、そのまま残す。`,
      `A saved card exists for ${id} (${shown}), with review history. This door doesn't stand for it. One spelling holds one card, so it stays as it is.`)
    : tx(`「${id}」には、まだ復習していない保存済みのカード（${shown}）がある。この入り口はそのカードを表していない。そのままにすると、いまのカードが残る。`,
      `A saved card exists for ${id} (${shown}) that has not been reviewed yet. This door doesn't stand for it. Leaving it keeps that card.`);
}

function wordCaptureBasis(record, id) {
  return (record.taken || []).some((entry) => entry.t === 'word' && entry.id === id) ? 'card' : 'history';
}

function wordCaptureOpenLabel(basis) {
  return basis === 'history' ? ['その項目を開く', 'open that entry'] : ['そのカードを開く', 'open that card'];
}

function renderWordCaptureNote(container, node, label = node.id) {
  if (node?.t !== 'word') return;
  const state = wordCaptureState(node);
  if (state !== 'conflict' && state !== 'unavailable') return;
  const note = el('div', 'word-capture-note');
  note.id = 'word-capture-note';
  note.setAttribute('role', 'status');
  if (state === 'unavailable') {
    note.append(el('p', null, wordCaptureReadingMismatch(node) ? wordCaptureHeldText(node)
      : tx('この項目の答えをまだ確かめられないため、ここでは覚えられない。',
        'This entry’s answer cannot be confirmed yet, so it cannot be memorized here.')));
    container.append(note);
    return;
  }
  const card = savedAnswerFor({ t: 'word', id: node.id });
  const shown = card?.status === 'available'
    ? `${card.head}〔${card.reading}〕${card.meanings[0] ? ` ${card.meanings[0]}` : ''}`
    : node.id;
  const studied = wordStudied(S, node.id);
  const enrolled = S.taken.some((entry) => entry.t === 'word' && entry.id === node.id);
  const relation = wordIdentityRelation(wordNodeIdentity(node, S), wordCardIdentity(S, node.id));
  const basis = wordCaptureBasis(S, node.id);
  note.append(el('p', null, wordCaptureNoteText(relation, basis, node.id, shown, studied)));
  const actions = el('div', 'teacher-actions');
  if (!studied && enrolled) {
    const replace = biLabel('button', 'chip', 'この項目に置き換える', 'replace it with this entry');
    replace.type = 'button';
    replace.id = 'word-capture-replace';
    replace.disabled = !recordWritable();
    replace.addEventListener('click', async () => {
      if (replace.disabled) return;
      replace.disabled = true;
      const saved = await replaceWordCard(node, label);
      replace.disabled = false;
      if (saved) render();
    });
    actions.append(replace);
  }
  const open = biLabel('button', 'chip', ...wordCaptureOpenLabel(basis));
  open.type = 'button';
  open.id = 'word-capture-open';
  open.addEventListener('click', () => go(heldWordCardNode(S, node.id)));
  actions.append(open);
  note.append(actions);
  container.append(note);
}

function wordPresentationKey(item, answer) {
  return JSON.stringify([srsKey('word', item.id), answer.seq ? 'seq' : answer.source, answer.seq, answer.head,
    answer.reading, answer.meanings.slice(0, 4)]);
}

function saveAiDeviceConfig(baseUrl, model, key) {
  const canonical = canonicalAiBaseUrl(baseUrl);
  if (!canonical || !nonEmptyString(model) || model.length > 200 || typeof key !== 'string' || key.length > 8192 ||
      ['\r', '\n', '\0'].some((character) => key.includes(character))) return false;
  try {
    localStorage.setItem(AI_DEVICE_STORE, JSON.stringify({
      v: 1, baseUrl: canonical, model, configId: crypto.randomUUID(),
      credential: { origin: new URL(canonical).origin, key },
    }));
  } catch {
    return false;
  }
  // The atomic settings write is authoritative even if legacy cleanup fails.
  // A key removal saves an empty credential rather than reviving this fallback.
  try { localStorage.removeItem(AI_KEY_STORE); } catch { /* inert legacy bytes */ }
  dismissTutorCardRequest();
  revalidateTutorRequests();
  return true;
}

function foldEntryForms(box) {
  const head = box.querySelector(':scope > .is-entry-head .dictionary-homograph');
  const forms = box.querySelector(':scope > .dictionary-entry > .dictionary-forms');
  if (!head || !forms) return;
  const word = head.querySelector('.row-word');
  const spellings = forms.querySelector('.dictionary-spellings')?.textContent || '';
  if (word?.firstChild?.nodeType === 3 && spellings) word.firstChild.textContent = spellings;
  const reading = head.querySelector('.row-reading')?.textContent || '';
  const others = (forms.querySelector('.dictionary-readings')?.textContent || '').split('・').filter((r) => r && kataToHira(r) !== kataToHira(reading));
  if (others.length && word && !word.querySelector('.row-also')) {
    const more = el('span', 'row-also', tx('ほかに ', 'also '));
    const kana = el('span', null, others.join(tx('、', ', ')));
    kana.lang = 'ja';
    more.append(kana);
    word.append(more);
  }
  forms.remove();
}

function saveReportRelay(address, key) {
  try {
    if (address === 'off') { localStorage.removeItem(REPORT_RELAY_STORE); return 'off'; }
    const url = relayServiceUrl(address, key);
    if (url) { localStorage.setItem(REPORT_RELAY_STORE, JSON.stringify({ url })); return 'saved'; }
  } catch { /* An unusable link changes nothing. */ }
  return '';
}

function saveReportRelayLink(text) {
  let params;
  try { params = new URL(String(text).trim()).searchParams; } catch { return ''; }
  return params.has('report-relay') ? saveReportRelay(params.get('report-relay') || '', params.get('report-key') || '') : '';
}

/* SAVE · a wide window keeps an empty margin beside the page: there the chooser (and a place's words) stands beside the
 * box, as tall as it needs, covering no text and no control (P2-6: at 1728 a word near the top with eight lists showed
 * its chooser scrolled inside a box with no room). Narrower windows and phones keep it inside the box. */
const BESIDE_WIDTH = 340;
function besideBox(card, invoker = null) {
  if (!card || typeof window === 'undefined' || window.innerWidth < 1000) return null;
  const page = document.querySelector('#app > main')?.getBoundingClientRect();
  if (!page || !page.width) return null;
  // the margin is free only outside both the page's column and the box (a box near the column's edge reaches into it)
  const box = card.getBoundingClientRect();
  const leftEdge = Math.min(page.left, box.left), rightEdge = Math.max(page.right, box.right);
  const leftRoom = leftEdge - 32, rightRoom = window.innerWidth - rightEdge - 32;
  const width = Math.min(BESIDE_WIDTH, Math.max(leftRoom, rightRoom));
  if (width < 300) return null;
  // the side of the control that asked (Saved today's own end of the bar), else the box's side
  const from = invoker?.getBoundingClientRect?.();
  const preferLeft = (from?.width ? from.left + from.width / 2 : box.left + box.width / 2) < window.innerWidth / 2;
  const side = (preferLeft && leftRoom >= width) || rightRoom < width ? 'left' : 'right';
  return { side, width, left: side === 'left' ? Math.round(leftEdge - 16 - width) : Math.round(rightEdge + 16) };
}
function placeBeside(panel, card, invoker) {
  const room = besideBox(card, invoker);
  if (!room) return false;
  panel.classList.add('is-beside');
  panel.dataset.side = room.side;
  document.body.append(panel);
  const chrome = document.querySelector('#app > .chrome')?.getBoundingClientRect();
  const ceiling = Math.max(8, chrome?.bottom || 0) + 12;
  const bar = document.getElementById('primary-tabs');
  const barTop = bar?.getClientRects().length ? bar.getBoundingClientRect().top : window.innerHeight;
  const floor = barTop - 12;
  const anchorTop = (invoker?.getBoundingClientRect?.() || card.getBoundingClientRect()).top;
  panel.style.left = `${room.left}px`;
  panel.style.width = `${room.width}px`;
  panel.style.maxHeight = `${Math.max(160, floor - ceiling)}px`;
  const height = Math.min(panel.getBoundingClientRect().height, floor - ceiling);
  panel.style.top = `${Math.round(Math.max(ceiling, Math.min(anchorTop, floor - height)))}px`;
  return true;
}

export { keptWordProjection, noteText, note, saveReaderPosition, sheetDoorKey, findSheetDoor, rememberSheet, holdRestoredPlace, wordRow, listeningField, standingSlip, blankSlip, slipHeadword, paintWordSave, saveOne, reopenSaveMenu, saveDrawerScroller, keepMenuInCard, placeSaveMenu, wordSaveFacts, captureAddition, keepDraftWord, undoDraftWish, pressOn, wordsPress, slipAllowed, miniKanjiWeb, keepFloatingBeside, slipScroller, keptState, listsWithout, unsaveEverywhere, holdRing, sealTarget, flySeal, markStripMore, sealHostedWord, wordClipKey, wordClipFor, openSlip, guidePartMenu, savedRecordNoteDraft, keptStarWhy, sheetTakeLabel, listReading, listGloss, listToMarkdown, openWordWebLadder, takenContext, wordIdentityRelation, entryCueReading, wordDepth, noteSlipDepth, savedNodeRecord, keptItemNode, wordArchiveRef, sheetActionVisitHolds, drawSheetActionLine, toggleTaken, replaceWordCard, wordCaptureState, wordCaptureReadingMismatch, wordCaptureHeldText, wordCaptureNoteText, wordCaptureBasis, wordCaptureOpenLabel, renderWordCaptureNote, wordPresentationKey, saveAiDeviceConfig, foldEntryForms, saveReportRelay, saveReportRelayLink, holdPageUnderDrawer, releasePageUnderDrawer, placeBeside };
