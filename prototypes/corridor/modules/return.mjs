/** return seam: split out of corridor.js (G3); now edited here directly. */
import { kanjiReferenceRows, D, S, applyAssessmentV2, assessmentClockSession, biLabel, captureScaleVisit, clearReaderReadings, clearReaderSummons, clearWordLadder, currentAssessmentV2, el, finishPageTransition, gateFrame, goUniverse, passage, placesLayout, recordEpoch, removeMini, render, retireScaleReturn, returnToScaleBead, scaleIn, scaleNavigationAllowed, scaleOut, scalePassage, scaleThreadPath, scaleTokenFingerprint, sealCaption, stopSentenceListening, tx, skyHomeForVisit } from '../corridor.js';
import { lookup, readerTokenAtIndex } from './dictionary.mjs';
import { readerEntryNode } from './library.mjs';
import { stopReadAloud } from './voice.mjs';
import { mainParts } from './worlds.mjs';

function scaleName(node = S.stack.at(-1)) {
  if (node) return ({ radical: 'part', kanji: 'kanji', word: 'word', sent: 'sentence' })[node.t] || null;
  return ({ reader: 'article', shelf: 'shelf', archive: 'shelf', drift: 'sky' })[S.view] || null;
}

function scaleShelfView(article = passage()) {
  return String(article?.file || '').startsWith('archive/') ? 'archive' : 'shelf';
}

function scaleLabel(scale) {
  const names = { part: ['部品', 'part'], kanji: ['漢字', 'kanji'], word: ['語', 'word'],
    sentence: ['文', 'sentence'], article: ['記事', 'article'], shelf: ['本棚', 'shelf'], sky: ['宙', 'sky'] };
  return names[scale] ? tx(...names[scale]) : '';
}

function scaleSource(visit = S.scaleVisit) {
  const p = scalePassage(visit);
  if (!p || !Number.isInteger(visit.index)) return null;
  const token = p?.tokens?.[visit.index];
  return token && scaleTokenFingerprint(token) === visit.fingerprint ? { p, token } : null;
}

function scaleNodeFrom(node) {
  if (node?.from?.passage && Number.isInteger(node.from.index)) return node.from;
  const context = node?.sourceContext;
  return context?.sourceKind === 'bundled-passage' && Number.isInteger(context.index)
    ? { passage: context.sourceId, index: context.index } : null;
}

function scaleNodeBelongs(node, visit = S.scaleVisit) {
  if (!scaleSource(visit)) return false;
  if (node?.t === 'sent') return node.passage === visit.passageId && node.start === visit.sentence.start &&
    node.tokens.length === visit.sentence.tokens.length;
  const from = scaleNodeFrom(node);
  return from?.passage === visit.passageId && from.index >= visit.sentence.start &&
    from.index < visit.sentence.start + visit.sentence.tokens.length;
}

function scaleReaderIndex() {
  const p = passage();
  if (!p?.tokens || S.view !== 'reader' || S.stack.length) return null;
  const visible = (index) => {
    const token = readerTokenAtIndex(index);
    if (!token?.isConnected || !token.hasAttribute('data-para')) return false;
    const box = token.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight;
  };
  const selected = S.readerTake;
  if (selected?.p === p.id && visible(selected.index)) return selected.index;
  const focused = document.activeElement?.closest?.('#reader .tok[data-index]');
  if (focused && visible(Number(focused.dataset.index))) return Number(focused.dataset.index);
  const token = [...document.querySelectorAll('#reader .tok[data-index][data-para]')]
    .find(item => visible(Number(item.dataset.index)));
  return token ? Number(token.dataset.index) : null;
}

function scaleLineTop(anchor) {
  const walker = document.createTreeWalker(anchor, NodeFilter.SHOW_TEXT,
    { acceptNode: (node) => (node.parentElement?.closest('rt, rp') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let top = Infinity;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const box of range.getClientRects()) if (box.width > 0 && box.height > 0) top = Math.min(top, box.top);
  }
  return Number.isFinite(top) ? top : anchor.getBoundingClientRect().top;
}

function refreshScaleOrigin() {
  const index = scaleReaderIndex();
  if (index != null) captureScaleVisit(index);
}

function requestScaleReturn(visit) {
  if (S.scaleVisit !== visit || !scaleSource(visit)) return false;
  visit.returnRequest = {};
  visit.returnJob = null;
  const reader = document.getElementById('reader');
  if (reader) {
    delete reader.dataset.scaleReturnIndex;
    delete reader.dataset.scaleReturnDelta;
  }
  return true;
}

function scaleWordKanji(node) {
  if (node?.t !== 'word') return [];
  if (Object.hasOwn(node, 'keptAnswer')) return [...node.id].filter(ch => D.kanji[ch]);
  const rec = lookup(node.id, node.seq, node.reading, node.matchedGloss);
  return (rec?.k?.length ? rec.k : [...node.id]).filter(ch => D.kanji[ch]);
}

function scaleKanjiParts(node) {
  if (node?.t !== 'kanji') return [];
  const parts = mainParts(node.id).filter(ch => D.radicals[ch]);
  const rad = D.radInfo?.[kanjiReferenceRows()?.classical?.get(node.id)]?.c;
  if (rad && D.radicals[rad] && !parts.includes(rad)) parts.push(rad);
  return parts;
}

function scaleParentIndex() {
  const node = S.stack.at(-1), scale = scaleName(node);
  for (let index = S.stack.length - 2; index >= 0; index -= 1) {
    const parent = S.stack[index];
    if (scale === 'part' && parent.t === 'kanji' && scaleKanjiParts(parent).includes(node.id)) return index;
    if (scale === 'kanji' && parent.t === 'word' && scaleWordKanji(parent).includes(node.id)) return index;
    if (scale === 'word' && parent.t === 'sent' && scaleNodeBelongs(parent) && scaleNodeBelongs(node)) return index;
  }
  return -1;
}

function adjacentScaleOutTarget() {
  const scale = scaleName(), node = S.stack.at(-1);
  if (scale === 'part' || scale === 'kanji') return scaleParentIndex() >= 0 ? (scale === 'part' ? 'kanji' : 'word') : null;
  if (scale === 'word') return scaleNodeBelongs(node) ? 'sentence' : null;
  if (scale === 'sentence') return scaleNodeBelongs(node) ? 'article' : null;
  if (scale === 'article') return 'shelf';
  if (scale === 'shelf') return 'sky';
  return null;
}

function scaleFallbackOut() {
  if (!S.stack.length) return null;
  if (S.stack.length > 1) {
    const index = S.stack.length - 2, node = S.stack[index];
    return { index, node, scale: scaleName(node) || 'entry' };
  }
  return { view: S.view, scale: ({ reader: 'article', shelf: 'shelf', archive: 'shelf', drift: 'sky' })[S.view] || 'room' };
}

function scaleOutTarget() {
  return adjacentScaleOutTarget() || scaleFallbackOut()?.scale ||
    (S.view === 'drift' && !S.stack.length && S.driftDepth > 0 ? 'sky' : null);
}

function retireScaleDestination(view = S.view) {
  // Explicitly leaving this destination abandons this one detour. Its older,
  // unrelated review/source callers keep their own canonical frames.
  if (S.navigationReturns.at(-1)?.destination === view) S.navigationReturns.pop();
}

function scaleInTarget() {
  const scale = scaleName(), node = S.stack.at(-1), visit = S.scaleVisit;
  if (scale === 'sky') return 'shelf';
  if (scale === 'shelf') return scalePassage(visit) ? 'article' : null;
  if (scale === 'article') return passage()?.tokens?.length ? 'sentence' : null;
  if (scale === 'sentence' && scaleNodeBelongs(node)) {
    const source = scaleSource(visit), view = node.readerView || visit.sentence?.readerView;
    const word = visit.word || (view ? view.entry : readerEntryNode(source.token, visit.index, source.p));
    return word?.t === 'word' ? 'word' : null;
  }
  // Hfix-1A (round 1, H-hakuu-09, H-nami-08: a trailing "kanji ›" on 総理's page, a level he had not entered): a word's
  // rail offers its way in only back to the kanji entered from it in this visit; the first way in is the page's own kanji
  // rows, which name each kanji
  if (scale === 'word') return node?.enteredKanji && scaleWordKanji(node).includes(node.enteredKanji) ? 'kanji' : null;
  if (scale === 'kanji') return scaleKanjiParts(node).length ? 'part' : null;
  return null;
}

function retireScaleTransients() {
  retireScaleReturn();
  finishPageTransition();
  removeMini();
  clearWordLadder();
  clearReaderReadings();
  clearReaderSummons();
  // a move between the scales of one article (word, kanji, sentence) leaves its read going: only pause stops it (M7).
  // Leaving the article ends it where it is left: openPassage for another passage, render for another room
  stopReadAloud({ keepArticle: S.view === 'reader' });
  stopSentenceListening();
}

function scaleThread() {
  const scale = scaleName() || (S.stack.length ? 'entry' : null);
  if (!scale) return null;
  // Hfix-1A · a word remembers the kanji entered from it in this visit (its rail's way back in goes there, and only there)
  const shown = S.stack.at(-1), under = S.stack.at(-2);
  if (shown?.t === 'kanji' && under?.t === 'word' && scaleWordKanji(under).includes(shown.id)) under.enteredKanji = shown.id;
  const thread = el('nav', 'scale-thread');
  thread.dataset.scale = scale;
  thread.setAttribute('aria-label', tx('ことばの道すじ', 'The way through the text'));
  thread.setAttribute('data-drift-chrome', '');
  const visit = S.scaleVisit;
  if (scaleSource(visit)) {
    thread.dataset.passageId = visit.passageId;
    thread.dataset.tokenIndex = String(visit.index);
    thread.dataset.sentenceStart = String(visit.sentence.start);
    thread.dataset.sentenceEnd = String(visit.sentence.start + visit.sentence.tokens.length);
  }
  const path = scaleThreadPath(), top = S.stack.at(-1), view = S.view;
  for (const [index, bead] of path.entries()) {
    const current = index === path.length - 1;
    const button = el(current && !bead.out ? 'span' : 'button',
      bead.out ? 'scale-out' : current ? 'scale-current' : 'scale-bead');
    // a bead is one ellipsized line (white-space: nowrap), so its label is set as text, never through the word rule's
    // <wbr>: Blink and WebKit break at a <wbr> even in a nowrap line (Q × G6, the merge: the article's title stood three
    // lines tall in the room's rail, and the reader under it jumped when the rail settled to one line)
    button.textContent = bead.label;
    // M13, A64 · 宙 shows its name under it in the interface's language: a phone has no hover title
    if (bead.out) sealCaption(button, 'sky');
    if (button.tagName === 'BUTTON') button.type = 'button';
    button.dataset.scaleBead = bead.scale;
    button.title = bead.description || bead.label;
    if (current) button.setAttribute('aria-current', 'step');
    if (bead.node) {
      button.dataset.node = `${bead.node.t}:${bead.node.id}`;
      button.dataset.stackIndex = String(bead.index);
      button.dataset.reading = bead.node.reading || '';
      button.dataset.uiContentValue = [bead.label, bead.node.reading].filter(Boolean).join('|');
      if (bead.node.seq != null) button.dataset.seq = String(bead.node.seq);
    }
    if (bead.out) {
      // 宙 is home: one press from any depth, never one step at a time (Back takes the steps)
      const away = S.view !== 'drift' || S.stack.length > 0 || S.driftDepth > 0;
      button.dataset.scaleOut = ''; button.dataset.scaleTarget = away ? 'sky' : '';
      button.disabled = !away || !scaleNavigationAllowed();
      button.setAttribute('aria-label', away ? tx('宙へ戻る', 'Home, the universe') : tx('宙 · いちばん外側', 'Sky · outermost scale'));
      button.addEventListener('click', event => {
        event.stopPropagation();
        if (button.isConnected && S.view === view && S.stack.at(-1) === top) goUniverse();
      });
    } else {
      if (!current) button.disabled = !scaleNavigationAllowed();
      const label = bead.description || bead.label;
      button.setAttribute('aria-label', current ? tx(`現在 · ${label}`, `Current · ${label}`)
        : tx(`${label}へ戻る`, `Return to ${label}`));
      if (!current) button.addEventListener('click', event => {
        event.stopPropagation();
        if (button.isConnected && S.view === view && S.stack.at(-1) === top) returnToScaleBead(bead);
      });
    }
    thread.append(button);
    if (bead.out && scale !== 'sky' && scale !== 'shelf') {
      const home = skyHomeForVisit();
      if (!home) continue;
      const door = el('button', 'scale-home', tx('空へ', 'Home'));
      door.dataset.scaleHome = '';
      door.type = 'button';
      door.lang = tx('ja', 'en');
      door.setAttribute('aria-label', tx('空へ戻る', 'Home · return to the sky'));
      door.addEventListener('click', event => {
        event.stopPropagation();
        if (door.isConnected && !door.closest('[inert], [hidden], [aria-hidden="true"]')) home({ keyboard: event.detail === 0 });
      });
      thread.append(door);
    }
  }
  const inside = scaleInTarget();
  if (inside) {
    const enter = el('button', 'scale-in');
    enter.textContent = `${scaleLabel(inside)} ›`; // one nowrap line, as a bead (above)
    enter.type = 'button'; enter.dataset.scaleIn = ''; enter.dataset.scaleTarget = inside;
    enter.disabled = !scaleNavigationAllowed();
    enter.setAttribute('aria-label', tx(`ひとつ内へ · ${scaleLabel(inside)}`, `One scale in · ${scaleLabel(inside)}`));
    enter.addEventListener('click', event => {
      event.stopPropagation();
      if (enter.isConnected && S.view === view && S.stack.at(-1) === top) scaleIn();
    });
    thread.append(enter);
  }
  return thread;
}

function threadRest(thread, target = thread.scrollLeft) {
  const outside = thread.querySelector(':scope > [data-scale-out]');
  if (!outside || !thread.isConnected) return target;
  const port = thread.getBoundingClientRect().left + thread.clientLeft;
  const gap = parseFloat(getComputedStyle(thread).columnGap) || 0;
  const home = thread.querySelector(':scope > [data-scale-home]');
  const reserve = Math.round((home || outside).getBoundingClientRect().right - port + gap);
  if (thread.style.getPropertyValue('--thread-reserve') !== `${reserve}px`) thread.style.setProperty('--thread-reserve', `${reserve}px`);
  // the rail's own end padding, read once before any room is added to it
  thread.dataset.threadPad ??= String(parseFloat(getComputedStyle(thread).paddingInlineEnd) || 0);
  const pad = Number(thread.dataset.threadPad), added = Math.max(0, (parseFloat(getComputedStyle(thread).paddingInlineEnd) || 0) - pad);
  if (thread.scrollWidth <= thread.clientWidth + 1) return 0;
  const beads = [...thread.children].filter((node) => node !== outside && node !== home && node.getClientRects().length);
  const rests = beads.map((node) => node.getBoundingClientRect().left - port + thread.scrollLeft - reserve).filter((x) => x >= -0.5);
  const end = thread.scrollWidth - thread.clientWidth - added;
  const furthest = rests.filter((x) => x >= end - 0.5).sort((a, b) => a - b)[0];
  // a rest a fraction past the end is no rest in either engine (they snap back to the start): a pixel's slack
  const room = furthest > end - 0.5 ? Math.ceil(furthest - end + 1) : 0;
  if (room !== Math.round(added)) {
    thread.style.paddingInlineEnd = room ? `${pad + room}px` : '';
    // laid out now, so the snap positions a scroll set in this task is measured against include the new end
    void thread.scrollWidth;
  }
  return Math.max(0, Math.ceil(rests.filter((x) => x >= target - 0.5).sort((a, b) => a - b)[0] ?? furthest ?? target));
}

// One window listener for all visits. It holds no references to replaced sheets.
// Mobile address bars and keyboards change height without changing the available trail.
function refitSheetThread() {
  const thread = document.querySelector('#sheet > .scale-thread[data-thread-width]');
  if (!thread?.clientWidth || thread.clientWidth === Number(thread.dataset.threadWidth) || thread.matches(':active')) return;
  revealMountedScaleCurrent(thread, true);
}

function revealMountedScaleCurrent(thread, refit = false) {
  const parent = thread?.parentElement;
  const current = thread?.querySelector(':scope > [aria-current="step"]');
  const outside = thread?.querySelector(':scope > [data-scale-out]');
  if (!parent || !current || current === outside) return;
  const track = parent.id === 'sheet' && ['kanji', 'part'].includes(thread.dataset.scale);
  if (track && !refit) window.addEventListener('resize', refitSheetThread, { passive: true });
  // the offset this code last left the rail at: any other move is the learner's, and the rail is then theirs
  let initialLeft = thread.scrollLeft;
  let cancelled = false, observer = null, queued = false;
  // Give the reader control as soon as a finger, wheel or key takes the rail.
  // Late fonts, chrome reservations and width changes may otherwise finish
  // after first paint. Observe a room's rail alone until the learner takes over;
  // a sheet's kanji and part rails refit on a resize instead (refitSheetThread).
  const events = ['pointerdown', 'wheel', 'keydown'];
  const cleanup = () => {
    observer?.disconnect();
    for (const type of events) thread.removeEventListener(type, cancel, true);
  };
  const cancel = () => { cancelled = true; cleanup(); };
  for (const type of events) thread.addEventListener(type, cancel, { capture: true, passive: true });
  const reveal = () => {
    queued = false;
    if (!observer) cleanup();
    // Hfix-1A · the rail's rests are set whoever moves it next (this reveal, or a finger); a finger's move is judged on
    // the offset before they are set (setting them may re-snap the rail)
    const left0 = thread.scrollLeft;
    const attached = thread.isConnected && thread.parentElement === parent && current.parentElement === thread &&
      current.getAttribute('aria-current') === 'step';
    const untouched = !cancelled && attached && left0 === initialLeft && !thread.closest('[inert], [hidden], [aria-hidden="true"]');
    if (observer && !untouched) {
      // A hidden rail may show again; a moved or replaced one is no longer this mount's to place.
      if (!cancelled && (!attached || left0 !== initialLeft)) cancel();
      return;
    }
    if (refit) {
      if (!untouched || !thread.clientWidth || thread.matches(':active') || thread.clientWidth === Number(thread.dataset.threadWidth)) return;
      // Discard the previous width's extra room. The sheet can also have a new CSS gutter.
      thread.style.paddingInlineEnd = '';
      delete thread.dataset.threadPad;
    }
    // The scrollport can shrink after a late-arriving tool claims its cell.
    if (untouched && getComputedStyle(thread).flexDirection === 'column') {
      if (thread.dataset.threadPad != null) {
        thread.style.paddingInlineEnd = '';
        delete thread.dataset.threadPad;
      }
      return;
    }
    if (track) thread.dataset.threadWidth = String(thread.clientWidth);
    const rest = thread.isConnected ? threadRest(thread, thread.scrollLeft) : thread.scrollLeft;
    initialLeft = thread.scrollLeft;
    const focus = document.activeElement;
    const other = thread.contains(focus) && focus !== outside && focus !== current;
    if (!untouched || (other && !refit)) return;
    const rect = thread.getBoundingClientRect(), bead = (other ? focus : current).getBoundingClientRect();
    if (!rect.width || !rect.height || !bead.width || !bead.height || thread.scrollWidth <= thread.clientWidth) return;
    let left = Math.max(0, rect.left + thread.clientLeft);
    let right = Math.min(document.documentElement.clientWidth, rect.left + thread.clientLeft + thread.clientWidth);
    // Reserve the sticky control's actual occupied edge, without assuming a
    // positive scrollLeft or a particular inline direction.
    const inner = thread.querySelector(':scope > [data-scale-home]') || outside;
    const out = inner?.getBoundingClientRect();
    if (out?.width && out.right > left && out.left < right) {
      // The centre of the second button can be beyond half of a 320px
      // phone's available space. The first button tells us which side.
      const first = outside?.getBoundingClientRect() || out;
      // Match the same measured stop used by threadRest. Stopping at the
      // button's edge alone asks for a point inside the gap and snaps the
      // active label behind both sticky controls on the reverse journey.
      const gap = parseFloat(getComputedStyle(thread).columnGap) || 0;
      if (first.left + first.width / 2 <= (left + right) / 2) left = Math.max(left, out.right + gap);
      else right = Math.min(right, out.left - gap);
    }
    if (bead.width > right - left) return;
    // Browsers clamp scrollLeft to the old end as a rail widens. Even a fully visible
    // current bead can then leave the preceding label halfway under 宙.
    if (refit) {
      thread.scrollLeft = threadRest(thread, Math.max(0, thread.scrollLeft + bead.right - right));
      initialLeft = thread.scrollLeft;
      return;
    }
    const delta = bead.right > right ? Math.ceil(bead.right - right)
      : bead.left < left ? Math.floor(bead.left - left) : 0;
    // Hfix-1A · the least move that shows the current bead, carried on to the next rest: no bead left half under 宙
    if (delta) thread.scrollLeft = threadRest(thread, thread.scrollLeft + delta);
    else if (rest > thread.scrollLeft + 1 && bead.left - (rest - thread.scrollLeft) >= left - 1)
      thread.scrollLeft = rest;
    initialLeft = thread.scrollLeft;
  };
  const schedule = () => {
    if (queued || cancelled) return;
    queued = true;
    requestAnimationFrame(reveal);
  };
  // The actual sheet is untransformed; only its separate cut-word animates.
  // Read this mount's layout once, after layer law and before any later use.
  schedule();
  if (!track && !refit && typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(schedule);
    observer.observe(thread);
    // Preceding label widths can move the current one without changing its size.
    for (const bead of thread.children) observer.observe(bead);
  }
}

function paintRoomScaleThread(root) {
  const old = root.querySelector(':scope > .scale-thread');
  // Only the uncovered room determines whether this row takes up space.
  // A fixed sheet has its own path. Inserting a duplicate in a room without
  // one displaces the opener, then scroll anchoring moves it again on Back.
  // Where a room does have a path, keep repainting its inert counterpart.
  const room = scaleName(null);
  const bareSky = room === 'sky' && !(S.driftDepth > 0);
  const bareShelf = room === 'shelf' && gateFrame() && !placesLayout();
  const thread = room && !bareSky && !bareShelf ? scaleThread() : null;
  slipArrives(thread, room);
  if (!thread) { old?.remove(); return; }
  thread.dataset.scaleRoom = '';
  if (old) old.replaceWith(thread);
  else {
    const chrome = root.querySelector(':scope > .chrome');
    if (chrome) chrome.after(thread);
    else root.prepend(thread);
  }
  revealMountedScaleCurrent(thread);
}

/** The room's slip drops in from the top margin when its room is entered (depth.css: the desk moves once), and only
 * then. The room is drawn again whenever its data moves (the record arriving, the library loading), and each drawing
 * mounts a new slip: one drawn again while the first is still falling carries on that fall where it was, and one drawn
 * after it has landed stands. A room left (no slip) is entered afresh next time. The fall is timed from its own start,
 * once the browser has told it, not from the moment the slip is made nor from the frame that draws it: on a slow machine
 * the room can be drawn again right after that frame, and the clock would then call the fall over before the learner saw
 * it. Until the start is told, a room drawn again falls from the top. */
const SLIP_DROP_MS = 480; // depth.css, desk-slip-drop
let roomSlipArrival = null;
function slipArrives(thread, room) {
  if (!thread) { roomSlipArrival = null; return; }
  const key = [room, S.view, S.passageId ?? ''].join('|');
  if (roomSlipArrival?.key !== key) roomSlipArrival = { key, at: null };
  const arrival = roomSlipArrival, { at } = arrival;
  const fallen = at == null ? 0 : performance.now() - at;
  if (fallen >= SLIP_DROP_MS) return;
  thread.dataset.slipArrives = '';
  if (at == null) thread.addEventListener('animationstart', ({ target, animationName }) => {
    if (target !== thread || animationName !== 'desk-slip-drop') return;
    // the start is told a frame late, or much later on a slow machine: the fall's own clock says when it was
    const fall = thread.getAnimations().find((a) => a.animationName === animationName);
    arrival.at ??= Number(fall?.startTime ?? performance.now());
  });
  if (fallen > 0) thread.style.animationDelay = `${-Math.round(fallen)}ms`;
}

function backupCounts(record, turns, journal) {
  return { archiveTurns: turns.length, chatTurns: record.aiChat?.length || 0,
    readingVersions: (record.aiReadings?.length || 0) + (record.aiReading ? 1 : 0),
    ...(journal ? { syncOperations: journal.operations.length } : {}) };
}

async function resumeAssessmentV2() {
  const selected = currentAssessmentV2();
  if (!selected || selected.attempt.status !== 'in-progress' ||
      (selected.attempt.clock.sessionId === assessmentClockSession && !selected.attempt.clock.interrupted)) return true;
  return applyAssessmentV2({ kind: 'resume' });
}

function retryMockLoad(main, key, start) {
  const again = biLabel('button', 'chip', 'もう一度', 'try again');
  again.type = 'button';
  again.id = 'mock-retry';
  again.addEventListener('click', () => {
    D.mockFailed?.delete(key);
    start();
    render();
  });
  main.append(again);
}

export function focusReviewResponse(rv) {
  requestAnimationFrame(() => {
    if (S.view !== 'review' || S.review !== rv || rv.pending || rv.sentenceSourceChecking) return;
    const target = document.getElementById('kanji-reading-review-status')?.textContent
      ? document.getElementById('kanji-reading-review-status')
      : document.getElementById('sentence-recall-answer') || document.getElementById('kanji-reading-response-feedback') ||
        document.getElementById('zen-wait-skip') || document.querySelector('.close-doors .take');
    if (!target) return;
    target.focus({ preventScroll: true });
    const rect = target.getBoundingClientRect();
    if (rect.top < 60 || rect.bottom > window.innerHeight) target.scrollIntoView({ block: 'center' });
  });
}

function keepSentencePracticeFocusVisible(target) {
  if (!target?.isConnected || S.view !== 'sentence-practice') return;
  const rect = target.getBoundingClientRect();
  if (rect.top < 80 || rect.bottom > window.innerHeight) target.scrollIntoView({ block: 'center' });
}

function scalePathData(d, frac, centre = 512) {
  if (/[^MLCQZmlcqz0-9.,\s-]/.test(d) || /[mlcqz]/.test(d)) return null;
  return d.replace(
    /-?\d*\.?\d+/g,
    (tok) => String(Math.round((centre + (Number(tok) - centre) * frac) * 10) / 10),
  );
}

function revealFocusedChromeDoor(event) {
  const bar = event.currentTarget, door = event.target;
  if (!(door instanceof Element) || !door.matches(':focus-visible') || bar.scrollWidth <= bar.clientWidth) return;
  const rect = bar.getBoundingClientRect(), box = door.getBoundingClientRect();
  const left = rect.left + bar.clientLeft, right = left + bar.clientWidth;
  if (!box.width || box.width > right - left) return;
  const delta = box.right > right ? Math.ceil(box.right - right) : box.left < left ? Math.floor(box.left - left) : 0;
  if (delta) bar.scrollLeft += delta;
}

/* ---------------------------------------------- the reader's place, given back
 * Back owes the reader the line, not a number of pixels: a notice laid above the text, or a picture that gets its height
 * late, moves the words under the same number, while a word's page covers them or after it has gone. */

/** The article as the reader leaves it: one of its words, and how high that word's line stands on the glass. `scroll` is
 * the number that goes with it: a place given to the reader since then (another number) is never overruled by this line.
 * The word is kept by its place in the text, never as an element: the way back is kept for the whole visit, and an
 * element would keep its whole old article in memory with it. */
function readerLine(scroll) {
  const index = scaleReaderIndex(), token = index == null ? null : readerTokenAtIndex(index);
  return token ? { passageId: S.passageId, scroll, index, y: scaleLineTop(token) } : null;
}
/** How far the page has to go for that line to stand where it stood; null when it says nothing about this place. */
function readerLineAway(line) {
  if (!line || S.view !== 'reader' || S.passageId !== line.passageId || S.readerScroll !== line.scroll) return null;
  const token = readerTokenAtIndex(line.index);
  return token?.getClientRects().length ? scaleLineTop(token) - line.y : null;
}
/** Gives the article its line back, and keeps it there until the reader's next touch, key or wheel. */
function returnToReaderLine() {
  const line = S.readerLine, away = () => readerLineAway(line);
  if (away() == null) return false;
  holdPlace(away);
  return true;
}

let letPlaceGo = null;
/** Moves the page by what `away` says is missing, and again each time the page changes its height, until the reader moves
 * or the room does. `settle`, `expiry`: end it that long after it stands right, or in any case (ms). */
function holdPlace(away, { settle = 0, expiry = 0, now = true } = {}) {
  letPlaceGo?.();
  const root = document.querySelector('#app main');
  if (!root?.isConnected) return;
  const view = S.view, visit = S.stack, passageId = S.passageId, epoch = recordEpoch, departures = S.navigationDepartures;
  const width = window.innerWidth; // a phone turned on its side has no such height any more
  const events = new AbortController();
  let resize, frame, late, settled, prior = window.scrollY, extent = document.documentElement.scrollHeight;
  const cancel = letPlaceGo = () => {
    if (events.signal.aborted) return;
    events.abort();
    resize?.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(late);
    clearTimeout(settled);
    if (letPlaceGo === cancel) letPlaceGo = null;
  };
  // Native scroll anchoring may move the viewport as a row gains height. Outside a layout change, a different position
  // belongs to the reader, or to whatever else has moved the page since.
  const moved = () => document.documentElement.scrollHeight === extent && Math.abs(window.scrollY - prior) > 1;
  const place = () => {
    if (events.signal.aborted) return;
    if (document.hidden || !root.isConnected || S.view !== view || S.stack !== visit || visit.length ||
        S.passageId !== passageId || epoch !== recordEpoch || S.navigationDepartures !== departures ||
        S.navOpen || window.innerWidth !== width || moved()) return cancel();
    const missing = away();
    if (missing == null) return cancel();
    extent = document.documentElement.scrollHeight;
    if (Math.abs(missing) > 1) window.scrollTo(0, Math.max(0, Math.round(window.scrollY + missing)));
    prior = window.scrollY;
    clearTimeout(settled);
    if (settle && Math.abs(away()) <= 1) settled = setTimeout(cancel, settle);
  };
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'pagehide', 'visibilitychange'])
    window.addEventListener(type, cancel, { capture: true, passive: true, signal: events.signal });
  window.addEventListener('scroll', () => { if (moved()) cancel(); }, { passive: true, signal: events.signal });
  if (expiry) late = setTimeout(cancel, expiry);
  if (now) place(); else frame = requestAnimationFrame(place);
  if (typeof ResizeObserver === 'function' && !events.signal.aborted) {
    resize = new ResizeObserver(place);
    resize.observe(root);
    // The bar and its notice stand beside main, and body keeps the window's height: only #app is as tall as the page.
    resize.observe(document.getElementById('app'));
  }
}
// The word web can gain examples above the four tools while a finger is aiming, or while the learner is away.
// Keep the tool's position on the glass. The old page offset alone can put the right focus behind the tabs.
export function wordDoorKey(door, box = door.getBoundingClientRect()) {
  return { kind: 'id', id: door.id, wordDoorY: box.top + box.height / 2, width: window.innerWidth };
}

function holdWordDoor(key) {
  const door = document.getElementById(key.id);
  if (!door?.getClientRects().length) return false;
  holdPlace(() => {
    const box = door.getBoundingClientRect();
    if (!box.height) return null;
    const top = document.querySelector('#app > .chrome')?.getBoundingClientRect().bottom || 0;
    const bottom = document.getElementById('primary-tabs')?.getBoundingClientRect().top || window.innerHeight;
    // A preview can open a tool that was off screen. Give Back a reachable point in that case, or after rotation.
    const here = key.width === window.innerWidth && key.wordDoorY > top && key.wordDoorY < bottom;
    return box.top + box.height / 2 - (here ? key.wordDoorY : (top + bottom) / 2);
  });
  return true;
}

// Capture before the example promise can replace the button. Touch may never
// focus it. Keep its plate through the click that follows pointerup.
const wordOpenPress = new WeakMap();
export function guardWordOpen(down) {
  // The ordinary hold clears its flag on pointerup. Protect the layer through
  // the following click too, even when new data will move or replace the word.
  const button = down.target?.classList?.contains('ww-open') ? down.target :
    down.target?.closest?.('.ww-node, .ww-c-glyph')?.parentElement;
  if (!button || down.button !== 0 || down.isPrimary === false) return;
  wordOpenPress.get(button)?.abort();
  const press = new AbortController();
  wordOpenPress.set(button, press);
  button.dataset.wwHolding = '1';
  const release = (up) => {
    if (up.type === 'blur' && up.target !== window) return;
    if (up.pointerId != null && up.pointerId !== down.pointerId) return;
    press.abort();
    requestAnimationFrame(() => {
      if (wordOpenPress.get(button) !== press) return;
      wordOpenPress.delete(button);
      delete button.dataset.wwHolding;
    });
  };
  for (const type of ['pointerup', 'pointercancel', 'blur', 'pagehide'])
    window.addEventListener(type, release, { signal: press.signal, capture: true });
}

export function replaceWordWeb(section, next) {
  let anchor;
  if (window.scrollY > 0 && S.view === 'search' && !S.stack.length && !S.navOpen) {
    for (const door of section.parentElement.querySelectorAll('.words-index .foundation-door')) {
      const r = door.getBoundingClientRect();
      if (r.height && door.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) {
        anchor = wordDoorKey(door, r);
        break;
      }
    }
  }
  // A late example can arrive between mouseup and click. Keep the controls
  // that are already under a finger on this same web, including their listeners.
  const sameWeb = () => {
    const selector = '.ww-node:not(.ww-n-passage, .ww-n-grammar)';
    const nodes = section.querySelectorAll(selector);
    const fresh = next.querySelectorAll(selector);
    return nodes.length === fresh.length && [...nodes].every((node, i) => node.isEqualNode(fresh[i]));
  };
  if (next.dataset?.wwCentre && next.dataset.wwCentre === section.dataset.wwCentre &&
      next.querySelector('.ww-n-passage') && !section.querySelector('.ww-n-passage') && sameWeb()) {
    section.classList.add('ww-quiet');
    const layer = section.querySelector('.ww-nodes');
    const grammar = layer.querySelector('.ww-n-grammar');
    const fresh = next.querySelector('.ww-n-grammar');
    if (grammar && fresh && grammar.dataset.wwKey === fresh.dataset.wwKey) {
      // The same grammar may now be on the right, with a sheet still referring to it.
      grammar.style.cssText = fresh.style.cssText;
      grammar.before(...next.querySelectorAll('.ww-n-passage'));
    } else {
      grammar?.remove();
      layer.append(...next.querySelectorAll('.ww-n-passage, .ww-n-grammar'));
    }
    for (const part of ['.ww-wires', '.ww-legend']) {
      section.querySelector(part).replaceWith(next.querySelector(part));
    }
    const rows = next.querySelectorAll('.ww-detail > .ww-sub, .ww-detail > .ww-sub ~ :not(.ww-actions)');
    section.querySelector('.ww-actions').before(...rows);
  } else {
    section.replaceWith(next);
  }
  if (anchor) holdWordDoor(anchor);
}

// A line of Japanese is fitted to its column after it is drawn (fitJaWords: a short quoted phrase wider than the column
// goes back to its words, which gives a headline a line more). That waited for the next frame, while a place is put
// back in the frame the page is drawn in, so every row below such a headline stood a line too high after Back. The
// page's own drawing fits now before it measures (render: flushFit); the frame stays for what is set outside it.
let fitWaiting = null;
let fitWith = null;
export function queueFit(node, fit) {
  if (!fitWaiting) {
    fitWaiting = new Set();
    requestAnimationFrame(flushFit);
  }
  fitWith = fit;
  fitWaiting.add(node);
}
export function flushFit() {
  const nodes = fitWaiting;
  fitWaiting = null;
  if (nodes) fitWith(nodes);
}

/** Ladder · D7 · how much of a card must show: down to the foot of its last band before the sentence's (its meaning, Save and
 * its menu, every kanji row), measured with the card whole; a card with nothing but that shows whole. */
export function mustShowHeight(card) {
  const box = card.getBoundingClientRect();
  let foot = 0;
  for (const band of card.children) {
    if (band.classList.contains('mini-sentence-wrap') || !band.getClientRects().length) continue;
    foot = Math.max(foot, band.getBoundingClientRect().bottom - box.top + card.scrollTop);
  }
  return foot ? Math.ceil(foot) + 1 : box.height;
}

/** Ladder · D7 · how far the text must rise (+) or fall (−) so a seat beside the word holds a card of each height in turn
 * (the whole card, then what it must show): the least move over the two sides, within what its scroller can scroll, with the
 * word and its reading staying on the glass between the frame and the floor. When no height can be had, the move that gives
 * the most room, if it gives more; else 0. */
export function roomForCard(r, ceiling, floor, scroller, heights, at = scroller === 'window' ? window.scrollY : scroller.scrollTop, belowOnly = false, controls = null) {
  // The first line and its controls rise together. Keep both controls below the frame
  // when the required rows still fit. As in fadeCut, the fade may sit on blank row padding.
  if (belowOnly && controls && controls.top >= ceiling) {
    const rise = Math.floor(controls.top - ceiling);
    const room = Math.floor(floor - r.bottom - 10 + rise);
    const { must, fade } = controls;
    if (room >= Math.min(...heights) || (fade && room >= must - fade &&
        controls.ink().every(([top, bottom]) => top >= must || bottom <= room - 1 - fade))) {
      ceiling = Math.max(ceiling, r.top - rise);
    }
  }
  const win = scroller === 'window';
  const max = win ? document.documentElement.scrollHeight - window.innerHeight : scroller.scrollHeight - scroller.clientHeight;
  for (const h of heights) {
    let best = null;
    // above the word: its card stays under the frame and the word over the floor; below it: the card ends over the floor and
    // the word stays under the frame
    const seats = [[r.bottom + 10 + h - floor, r.top - ceiling]];
    if (!belowOnly) seats.unshift([r.bottom - floor, r.top - 10 - h - ceiling]);
    for (const [low, high] of seats) {
      const lo = Math.max(low, -at), hi = Math.min(high, max - at);
      if (lo > hi) continue;
      const s = Math.min(Math.max(0, lo), hi);
      // Ladder R2 · D7 · in whole px and never short of the room it is for: away from 0 while that stays inside [lo, hi]
      // (rounding to the nearest px gave back up to half a px: at 320×568 a box missed its fade by 0.2 px)
      const whole = s < 0 ? Math.floor(s) : Math.ceil(s);
      const move = whole >= lo && whole <= hi ? whole : Math.round(s);
      if (best == null || Math.abs(move) < Math.abs(best)) best = move;
    }
    if (best != null && Math.abs(best) >= 1) return best;
  }
  // no height can be had beside the word wherever the text stands (a glass shorter than the card's must-show and its word:
  // 390×520): the move that gives the card the most room, its word still on the glass, when that is more than it has.
  // Standing still there cut it to what the word's middle left (131 px of 339: not one kanji row)
  const sinks = Math.max(r.bottom - floor, -at), rises = Math.min(r.top - ceiling, max - at);
  const roomAbove = (s) => belowOnly ? -Infinity : r.top - s - 10 - ceiling, roomBelow = (s) => floor - (r.bottom - s) - 10;
  const now = Math.max(roomAbove(0), roomBelow(0));
  const [move, room] = roomAbove(sinks) >= roomBelow(rises) ? [sinks, roomAbove(sinks)] : [rises, roomBelow(rises)];
  return room > now + 1 && Math.abs(move) >= 1 ? Math.round(move) : 0;
}

// A shelf, illustration, or deck summary may still be shorter than it was on departure, and a browser silently clamps
// scrollTo to the current document. Restore only the missing distance and yield immediately to the next action.
function finishClampedReturn(goal, key) {
  if (Number.isFinite(key?.wordDoorY) && S.view === 'search' && holdWordDoor(key)) return;
  if (!Number.isFinite(goal) || goal <= window.scrollY + 1) return;
  holdPlace(() => goal - window.scrollY, { settle: 240, expiry: 3000, now: false });
}

export { finishClampedReturn, readerLine, returnToReaderLine, scaleName, scaleShelfView, scaleLabel, scaleSource, scaleNodeFrom, scaleNodeBelongs, scaleReaderIndex, scaleLineTop, refreshScaleOrigin, requestScaleReturn, scaleWordKanji, scaleKanjiParts, scaleParentIndex, adjacentScaleOutTarget, scaleFallbackOut, scaleOutTarget, retireScaleDestination, scaleInTarget, retireScaleTransients, scaleThread, threadRest, revealMountedScaleCurrent, paintRoomScaleThread, backupCounts, resumeAssessmentV2, retryMockLoad, keepSentencePracticeFocusVisible, scalePathData, revealFocusedChromeDoor };
