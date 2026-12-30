/** study-host seam: split out of corridor.js (G3); now edited here directly. */
import { assessmentAttemptVisible, assessmentV2Module, D, DOJO_DECKS, INK_DEPTH, domainMasteryView, KAGAMI_CODE_BAND, KAGAMI_MODEL_VERSION, LEARN_STAGE_DECKS, LESSON_SIZE, MINI_INK, NEW_PER_DAY_DEFAULT, PARTICLES, REVIEWS_PER_DAY_DEFAULT, ROOM_NAMES, S, SRS_KINDS, SRS_PREF_LADDERS, SRS_PRESETS, allAssessmentEvidence, articleEnglish, bi, cardRecall, deckSummaries, el, enhanceJapaneseProse, ensureArchiveIndex, ensureArticle, ensureArticleEnglish, fetchData, finiteNumber, focusKanjiItem, guidedTaken, isLeech, jlptRank, kagamiBandFor, kagamiLevelOf, kanjiAnswerAvailable, kanjiDisplayRecord, kataToHira, keepDoorReturn, laneMembers, learnDeckSummary, learnStageFace, nonEmptyString, openDeck, openGuidedRoom, owns, placesLayout, plainRecord, proseWordRovers, render, renderReviewHall, renderStudyHall, retainedKanjiRecord, roomName, savedAnswerFor, srsDueItems, srsKey, srsParamsProblem, srsRoomBack, srsSchedulePolicy, srsDueNow, studyHallDoors, todayQueue, tx, validNewPerDay, validPauseEvery, validPreset, validRetention, validReviewsPerDay, withEn, startKanjiCourseUnit, biLabel, commitStorePatch, ensureBankExamples, recordEpoch, renderSentenceTokens, scheduler, startReview } from '../corridor.js';
import { kanjiLevelNumber, kankenLevelNumber, learnerLevel, levelDistance, meReviewPanel, nearLevelFirst } from './learner.mjs';
import { readerCaptureReasonText } from './capture.mjs';
import { appendJapaneseLookup, lookup, wordExamples } from './dictionary.mjs';
import { createLearningRoom } from './learning-room.mjs';
import { shapeLabelsFor } from './shape-labels.mjs';
import { notYetMarks, kagamiBand, kagamiEdge, kagamiNote, monthKey, monthLabel, startOfDay, todayDateline, todaySecondsPerCard } from './drift.mjs';
import { keepSentencePracticeFocusVisible } from './return.mjs';
import { endOfStudyDay, studyClock, studyDayKey, studyDayKeyBefore } from './study-day.mjs';
import { wordCaptureHeldText, wordCaptureState, wordPresentationKey } from './word-entry.mjs';
import { lessonWord, sameSense } from './word-guide.mjs';
import { GRAMMARS, joyoOnNote } from './worlds.mjs';
import { lessonKanji } from '../data/share_alike/kanji-labels.mjs';

function sharedStudyActive() {
  return !!window.bunkiSharedStudyHost || new URLSearchParams(location.search).get('sharedStudy') === 'preview';
}

function sharedStudyFence(main) {
  main.append(el('p','card-kind',tx('この練習にはカードがありません。','This practice has no cards.')));
}

function mockLengthsRow(entries) {
  // the lengths a mock comes in, with how many of each are ready — the catalog's own numbers
  const lengths = el('div', 'learn-lengths');
  for (const [mode, ja, en] of [['short', '短め', 'Short'], ['medium', '中', 'Medium'], ['full', '本番', 'Full']]) {
    const rows = entries.filter((entry) => entry.mode === mode);
    if (!rows.length) continue;
    const readyN = rows.filter((entry) => entry.availability?.ready).length;
    if (!readyN) continue;
    const minutes = rows.map((entry) => entry.durationMinutes).filter(Number.isFinite);
    const cell = el('p', 'learn-length');
    cell.dataset.mockMode = mode;
    cell.append(el('b', 'learn-length-t', tx(ja, en)));
    if (minutes.length) cell.append(el('span', 'learn-length-m', tx(`${Math.min(...minutes)} 分`, `${Math.min(...minutes)} min`)));
    cell.append(el('span', 'learn-length-n', tx(`${readyN} 組`, `${readyN} ready`)));
    lengths.append(cell);
  }
  return lengths.childNodes.length ? lengths : null;
}

function gradeTag(p) {
  const grade = p.readingFacets?.schoolGrade;
  if (!grade) return document.createTextNode('');
  // H2-fix (H2-8): plain words, not "Kanji secondary+". The measure: the school year by which nine in ten of the
  // story's kanji are taught (reading_facets.py), so "secondary" means more than one in ten come after elementary school
  const secondary = grade === 'secondary';
  const tag = el('span', 'grade-tag', secondary ? tx('中学以上の漢字', 'Kanji beyond elementary school') : tx(`漢字 小${grade}`, `Kanji grade ${grade}`));
  // a label, like the level beside it: not prose to look up
  tag.dataset.japaneseLookup = 'off';
  tag.title = secondary ? tx('小学校のあとで習う漢字が、1割より多く使われている', 'More than one in ten of its kanji are taught after elementary school')
    : tx(`漢字の9割は小学${grade}年までに習うもの`, `Nine in ten of its kanji are taught by school grade ${grade}`);
  return tag;
}

function focusProseWord(word, options = { preventScroll: true }) {
  // Back returns to a live Today action. Focusing its temporary chooser would
  // freeze that chooser before the actual deck and count can be published.
  // Only automatic return waits. A learner can still tab to or tap Choose.
  if (word?.id === 'today-study-deck') {
    const doc = word.ownerDocument, visit = S.navigationDepartures;
    const available = () => word.isConnected && S.view === 'tray' && !S.stack?.length &&
      S.navigationDepartures === visit && doc.getElementById(word.id) === word &&
      (!doc.activeElement || doc.activeElement === doc.body || doc.activeElement === doc.documentElement) &&
      !word.matches(':active,:focus') && !word.closest('[hidden],[inert]');
    if (!available()) return;
    if (!word._bunkiTodayReady) return word.focus(options);
    const intent = new AbortController();
    const withdraw = () => intent.abort();
    for (const type of ['pointerdown', 'touchstart', 'keydown', 'wheel', 'focusin', 'pagehide', 'visibilitychange']) {
      doc.defaultView.addEventListener(type, withdraw, { capture: true, passive: true, signal: intent.signal });
    }
    void word._bunkiTodayReady.then(() => {
      const place = !intent.signal.aborted && available();
      withdraw();
      if (place) word.focus(options);
    });
    return;
  }
  const block = word?.closest?.('[data-prose-roving]');
  const rover = block && proseWordRovers.get(block);
  if (rover && word.matches(rover.selector)) rover.focus(word, options);
  else word?.focus?.(options);
}

function cardInk(card) {
  const box = card.getBoundingClientRect(), range = document.createRange(), spans = [];
  const add = (r) => { if (r.width > 0.5 && r.height > 0.5) spans.push([r.top - box.top + card.scrollTop, r.bottom - box.top + card.scrollTop]); };
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const host = text.parentElement;
    if (!text.nodeValue.trim() || !host?.getClientRects().length || host.closest('.visually-hidden, [hidden]')) continue;
    const style = getComputedStyle(host);
    if (style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) add(r);
  }
  for (const node of card.querySelectorAll(MINI_INK)) if (node.getClientRects().length) add(node.getBoundingClientRect());
  spans.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [top, bottom] of spans) {
    const last = merged.at(-1);
    if (last && top <= last[1]) last[1] = Math.max(last[1], bottom);
    else merged.push([top, bottom]);
  }
  return merged;
}

function markCardMore(card) {
  const more = card.style.overflowY === 'auto' && card.scrollHeight - card.scrollTop - card.clientHeight > 1;
  if (card.dataset.more !== String(more)) card.dataset.more = String(more);
  if (!more) return;
  const box = card.getBoundingClientRect(), cut = box.top + card.clientHeight + card.scrollTop - 1;
  const band = [...card.children].find((node) => { const b = node.getBoundingClientRect(); return b.top + card.scrollTop <= cut && b.bottom + card.scrollTop > cut; });
  const ground = band ? getComputedStyle(band).backgroundColor : '';
  if (ground && ground !== 'transparent' && !/[,/]\s*0\)$/u.test(ground)) card.style.setProperty('--mini-more-ground', ground);
  else card.style.removeProperty('--mini-more-ground');
}

function focusReturnMarkOnce(mark) {
  const release = () => mark.removeAttribute('tabindex');
  mark.addEventListener('blur', release, { once: true });
  mark.addEventListener('pointerdown', release, { once: true, capture: true });
}

function srsPresetState(prefs = S.srsPrefs) {
  if (validPreset(prefs?.preset)) {
    return { base: prefs.preset.replace(/^custom:/u, ''), custom: prefs.preset.startsWith('custom:'), label: prefs.preset };
  }
  const std = SRS_PRESETS.standard;
  const custom = (validNewPerDay(prefs?.newPerDay) && prefs.newPerDay !== std.newPerDay) ||
    (validReviewsPerDay(prefs?.reviewsPerDay) && prefs.reviewsPerDay !== std.reviewsPerDay) ||
    (validRetention(prefs?.retention) && prefs.retention !== std.retention);
  return { base: 'standard', custom, label: custom ? 'custom:standard' : 'standard' };
}

function srsPrefValue(prefs, key) {
  if (key === 'newPerDay') return validNewPerDay(prefs?.newPerDay) ? prefs.newPerDay : NEW_PER_DAY_DEFAULT;
  if (key === 'reviewsPerDay') return validReviewsPerDay(prefs?.reviewsPerDay) ? prefs.reviewsPerDay : REVIEWS_PER_DAY_DEFAULT;
  return Number.isInteger(prefs?.pauseEvery) && validPauseEvery(prefs.pauseEvery) ? prefs.pauseEvery : null;
}

function srsPrefStep(key, value, direction) {
  const ladder = SRS_PREF_LADDERS[key];
  const rank = (v) => (v === null ? -1 : v);
  if (direction > 0) return ladder.find((v) => rank(v) > rank(value)) ?? value;
  const lower = ladder.filter((v) => rank(v) < rank(value));
  return lower.length ? lower[lower.length - 1] : value;
}

function lessonLaneIds(kind, lvl) {
  return (kind === 'kanji' ? laneMembers().kanken[lvl] : laneMembers().jlpt[lvl]) || [];
}

function lessonPlan(kind, lvl) {
  const ids = lessonLaneIds(kind, lvl);
  const out = [];
  // K08 · a lane's last few items are a short lesson of their own (鹿 alone in 7級): never dropped, and the
  // lessons before keep their ids and items, so a kept score still names the same ten
  for (let i = 0; i < ids.length; i += LESSON_SIZE) {
    const words = ids.slice(i, i + LESSON_SIZE);
    out.push({ id: `${lvl}-${out.length + 1}`, lvl, kind, words });
  }
  return out;
}

function lessonMissedLast(lesson) {
  const done = S.lessonsDone?.[lesson.id];
  if (!done) return [];
  const kind = lesson.kind || 'word';
  const missed = new Set((S.obslog || [])
    .filter((row) => row[1] === 'lesson' && row[4] === lesson.id && row[0] === done.ts && row[3] === 1)
    .map((row) => row[2]));
  return lesson.words.filter((w) => missed.has(srsKey(kind, w)));
}

function lessonPreviousRuns() {
  const runs = new Map();
  for (const row of S.obslog || []) {
    if (row[1] !== 'lesson' || !S.lessonsDone?.[row[4]]) continue;
    const byTime = runs.get(row[4]) || new Map();
    const run = byTime.get(row[0]) || { score: 0, total: 0 };
    run.total += 1;
    if (row[3] === 3) run.score += 1;
    byTime.set(row[0], run);
    runs.set(row[4], byTime);
  }
  const previous = new Map();
  for (const [id, byTime] of runs) {
    const before = [...byTime.keys()].filter((ts) => ts < S.lessonsDone[id].ts).sort((a, b) => b - a)[0];
    if (before != null) previous.set(id, byTime.get(before));
  }
  return previous;
}

function lessonGloss(kind, id) {
  return kind === 'kanji' ? D.kanji[id]?.m || '' : lookup(id)?.m?.[0] || '';
}

function lessonChoices(run) {
  const word = run.words[run.ix];
  const right = lessonGloss(run.kind, word);
  const pool = lessonLaneIds(run.kind, run.lvl).filter((w) => w !== word);
  const wrong = new Set();
  // A second gloss of the target can also answer a context-free question.
  // Keep the taught lead and exact scoring. Remove ambiguous distractors
  // before the learner sees them, including target glosses below the fold.
  const key = value => typeof value === 'string'
    ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase() : '';
  const senses = run.kind === 'kanji' ? null : lookup(word)?.m;
  const used = new Set([key(right), ...(Array.isArray(senses) ? senses.map(key) : [])]);
  // Each draw shrinks the local pool, even for blank or duplicate meanings.
  while (wrong.size < 3 && pool.length > 0) {
    const i = Math.floor(Math.random() * pool.length);
    const cand = lessonGloss(run.kind, pool[i]);
    pool[i] = pool[pool.length - 1];
    pool.pop();
    const label = key(cand);
    if (label && !used.has(label)) { used.add(label); wrong.add(cand); }
  }
  const opts = [right, ...wrong];
  for (let i = opts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [opts[i], opts[j]] = [opts[j], opts[i]];
  }
  return { right, opts };
}

function learningEnrollHeldText(node) {
  if (node?.t !== 'word') return null;
  const state = wordCaptureState(node);
  return state === 'conflict' || state === 'unavailable' ? wordCaptureHeldText(node) : null;
}

function practiceIdentity(prefix) {
  if (!globalThis.crypto?.randomUUID) throw new Error('Practice identity unavailable');
  return `${prefix}:${globalThis.crypto.randomUUID()}`;
}

function mockSubjectKey(subject) {
  if (!nonEmptyString(subject)) return null;
  const cut = subject.indexOf(':');
  if (cut < 1) return null;
  const t = subject.slice(0, cut);
  const id = subject.slice(cut + 1);
  if (!id || !['word', 'kanji'].includes(t)) return null;
  const known = t === 'kanji' ? !!D.kanji?.[id] : !!lookup(id);
  if (!known && !S.taken.some((item) => item.t === t && item.id === id)) return null;
  return srsKey(t, id);
}

/** A mock row names its paper and the kind of question ("n4-01#form"). The
 * kind decides the band, because the same word can be asked about as a
 * reading, a spelling or a form. Rows written before the suffix existed
 * carry no '#' and fall back to the key's own band. */
const KAGAMI_MOCK_BAND = {
  'kanji-reading': 'readings',
  orthography: 'lexis',
  form: 'syntax',
  'passage-cloze': 'lexis',
  gist: 'lexis',
};
const kagamiMockBand = (setField, key) => {
  const cut = String(setField || '').indexOf('#');
  if (cut < 0) return kagamiBandFor(key);
  return KAGAMI_MOCK_BAND[String(setField).slice(cut + 1)] || kagamiBandFor(key);
};

function learnerModel() {
  const state = S;
  const bands = {
    lexis: kagamiBand(),
    readings: kagamiBand(),
    syntax: kagamiBand(),
    production: kagamiBand(),
  };
  const nodes = {};
  const pairs = new Map();
  const unverifiedPractice = { rows: 0, byBand: { lexis: 0, readings: 0, syntax: 0, production: 0 } };
  const touch = (key, right, measured, kind) => {
    const node = nodes[key] || (nodes[key] = { seen: 0, right: 0, measured: 0, observed: 0, kinds: {} });
    node.kinds[kind] = (node.kinds[kind] || 0) + 1;
    if (right === null) return;
    node.seen += 1;
    if (right) node.right += 1;
    if (measured) node.measured += 1;
    else node.observed += 1;
  };

  // A drill undo is a bare [t,'dojo',key,0] row that revokes the most recent
  // standing dojo grade for that key (review round 10). Counting it as a
  // failure AND keeping the grade it withdrew made undoing practice lower the
  // mirror twice over. Both rows are struck here, in append order, so
  // repeated grades and repeated undos unwind the way they were made.
  const obslog = state.obslog || [];
  const struck = new Set();
  const standing = new Map();
  obslog.forEach((row, ix) => {
    if (!Array.isArray(row) || row[1] !== 'dojo' || !nonEmptyString(row[2])) return;
    const stack = standing.get(row[2]) || [];
    if (row[3] === 0) {
      struck.add(ix);
      if (stack.length) struck.add(stack.pop());
    } else {
      stack.push(ix);
    }
    standing.set(row[2], stack);
  });

  obslog.forEach((row, ix) => {
    if (!Array.isArray(row) || struck.has(ix)) return;
    const kind = row[1];
    const key = row[2];
    if (kind === 'note' || !nonEmptyString(key)) return;
    const level = kagamiLevelOf(key);
    if (kind === 'probe') {
      touch(key, row[3] === 3, true, kind);
      kagamiNote(bands.readings, level, row[3] === 3, true);
    } else if (kind === 'mock') {
      // Legacy rows contain no immutable form/item revision, editorial
      // decision, attempt identity or assistance record. Keep the encounter
      // and its modality, but never infer measured recall from that key.
      touch(key, null, false, kind);
      unverifiedPractice.rows += 1;
      const dimension = kagamiMockBand(row[4], key);
      if (owns(unverifiedPractice.byBand, dimension)) unverifiedPractice.byBand[dimension] += 1;
    } else if (kind === 'lesson' || kind === 'dojo') {
      // Again alone is the miss: Hard is a recall that came hard, as Anki's
      // buttons mean it (review round 11); lesson and mock rows use 1|3 and
      // read the same either way.
      const right = row[3] >= 2;
      touch(key, right, true, kind);
      const band = bands[kagamiBandFor(key)];
      if (band) kagamiNote(band, level, right, true);
    } else if (kind === 'sensei') {
      const right = row[3] === 3;
      const band = bands[KAGAMI_CODE_BAND[row[4]]];
      touch(key, right, false, kind);
      if (band) kagamiNote(band, level, right, false);
    } else if (kind === 'confuse') {
      const other = row[3];
      if (!nonEmptyString(other) || other === key) return;
      touch(key, null, false, kind);
      touch(other, null, false, kind);
      const pair = key < other ? `${key}\u0000${other}` : `${other}\u0000${key}`;
      pairs.set(pair, (pairs.get(pair) || 0) + 1);
    } else {
      // tap · reveal · drift — encounters and friction, never a verdict
      touch(key, null, true, kind);
    }
  });

  // Real reviews are the heaviest measured evidence there is. A revocation
  // names the row it undoes ([t, key, 0, revokedIndex]), so an undone grade
  // is not counted — the mirror shows what stands, not what was withdrawn.
  const revlog = state.revlog || [];
  const revoked = new Set();
  for (const row of revlog) if (Array.isArray(row) && row[2] === 0) revoked.add(row[3]);
  revlog.forEach((row, ix) => {
    if (!Array.isArray(row) || row[2] === 0 || revoked.has(ix)) return;
    const key = row[1];
    if (!nonEmptyString(key)) return;
    const right = row[2] >= 2;
    touch(key, right, true, 'review');
    const band = bands[kagamiBandFor(key)];
    if (band) kagamiNote(band, kagamiLevelOf(key), right, true);
  });

  for (const band of Object.values(bands)) band.edge = kagamiEdge(band);

  const edges = [...pairs.entries()]
    .map(([pair, n]) => {
      const [a, b] = pair.split('\u0000');
      return { a, b, n };
    })
    .sort((x, y) => y.n - x.n || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0))
    .slice(0, 12);

  // the frontier: nodes the learner has met and not yet settled — mixed or
  // failing evidence, hardest-looking first. These are the doors the drift
  // and the custom papers will pull from; here they are only shown.
  const frontier = Object.entries(nodes)
    .filter(([, node]) => node.seen >= 2 && node.right < node.seen)
    .map(([key, node]) => ({ key, seen: node.seen, right: node.right }))
    .sort(
      (x, y) =>
        x.right / x.seen - y.right / y.seen ||
        y.seen - x.seen ||
        (x.key < y.key ? -1 : x.key > y.key ? 1 : 0),
    )
    .slice(0, 12);

  const leeches = (state.taken || [])
    .filter((item) => isLeech(item))
    .map((item) => srsKey(item.t, item.id))
    .sort();

  const totals = Object.values(bands).reduce(
    (acc, band) => ({
      rows: acc.rows + band.evidence,
      measured: acc.measured + band.measured,
      observed: acc.observed + band.observed,
    }),
    { rows: 0, measured: 0, observed: 0 },
  );

  const assessments = allAssessmentEvidence(state);
  const assessmentEdges = [];
  for (const focus of assessments.focus) {
    if (!/^(word|kanji|grammar|particle):/u.test(focus.subject)) continue;
    const node = nodes[focus.subject] ||= { seen: 0, right: 0, measured: 0, observed: 0, kinds: {} };
    node.assessment = { misses: focus.misses, evidenceIds: [...focus.evidenceIds] };
    for (const evidenceId of focus.evidenceIds.slice(-8))
      assessmentEdges.push({ from: evidenceId, to: focus.subject, kind: 'assessment-miss', modality: 'observed' });
  }
  // Re-encounter suggestions remain a separate modality. In particular, a
  // provisional answer key cannot increment measured/observed right or seen.
  for (const target of assessments.priorities.targets) {
    if (target.suppressed || !/^(word|kanji|grammar|particle):/u.test(target.subject)) continue;
    const node = nodes[target.subject] ||= { seen: 0, right: 0, measured: 0, observed: 0, kinds: {} };
    node.practicePriority = { misses: target.misses, provisionalMisses: target.provisionalMisses,
      evidenceIds: target.evidence.map(row => row.evidenceId) };
    for (const evidence of target.evidence.slice(-8)) assessmentEdges.push({
      from: evidence.evidenceId, to: target.subject, kind: 'practice-reencounter',
      modality: evidence.provisional ? 'provisional' : 'practice',
    });
  }
  const model = { modelVersion: KAGAMI_MODEL_VERSION, admissionPolicyVersion: 'kagami-admission/2',
    bands, nodes, edges, frontier, leeches, totals, unverifiedPractice,
    assessments, assessmentEdges };
  return model;
}

function learningContextRef(item) {
  return item.sourceContextRef || S.taken.find((row) => row.t === item.t && row.id === item.id)?.sourceContextRef || null;
}

function learningItemNode(item) {
  const saved = S.taken.find((row) => row.t === item.t && row.id === item.id) || item;
  const sourceContextRef = learningContextRef(item);
  const context = S.teacherContexts?.entries.find((entry) => entry.id === sourceContextRef);
  return { t: item.t, id: item.id, from: saved.from || null,
    ...(saved.entrySeq ? { seq: saved.entrySeq } : {}),
    ...(saved.cueReading ? { reading: saved.cueReading } : {}),
    ...(context ? { sourceContext: context, sourceContextRef } : {}) };
}

function focusSentencePracticeTarget(id, state = S.sentencePracticeView) {
  requestAnimationFrame(() => {
    if (S.view !== 'sentence-practice' || S.sentencePracticeView !== state) return;
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true }); keepSentencePracticeFocusVisible(target);
  });
}

function srsLearnerPolicy() {
  if (!D.pin) return null;
  const fitted = S.srsPrefs?.fsrs;
  const policy = srsSchedulePolicy(D.pin);
  return { w: fitted !== undefined && !srsParamsProblem(fitted) ? fitted.w.slice() : null, retention: policy.retention, learningSteps: policy.learningSteps };
}

function srsWhen(item) {
  if (S.suspended[srsKey(item.t, item.id)]) return tx('休み中', 'resting');
  const rec = S.srs[srsKey(item.t, item.id)];
  // an unstarted row tells the truth: it holds no card and owes no review
  if (!rec) return finiteNumber(item.started) ? tx('新規', 'new') : tx('未着手', 'not started');
  const now = new Date();
  const due = new Date(rec.due);
  const ms = due.getTime() - now.getTime();
  if (ms <= 0 || srsDueNow(rec, now)) return tx('いま', 'due now');
  const mins = Math.round(ms / 60000);
  if (mins < 60) return tx(`${mins} 分後`, `in ${mins} min`);
  // days are study days, 04:00 to 04:00, the days the scheduler counts
  const dayGap = Math.round((startOfDay(studyClock(due)) - startOfDay(studyClock(now))) / 86400000);
  if (dayGap === 0) return tx(`${Math.round(mins / 60)} 時間後`, `in ${Math.round(mins / 60)} h`);
  if (dayGap === 1) return tx('明日', 'tomorrow');
  return tx(`${dayGap} 日後`, `in ${dayGap} d`);
}

function srsForecast(now = new Date()) {
  const f = { today: 0, tomorrow: 0, week: 0, fresh: 0, unstarted: 0 };
  const DAY = 86400000;
  // Study-day buckets, the days the queue opens cards by: everything due before
  // this study day ends (04:00) is TODAY (a card due in three hours is not
  // 明日), tomorrow is the study day after, and the week is the six after that.
  const endToday = endOfStudyDay(now) + 1;
  const endTomorrow = endToday + DAY;
  const endWeek = endToday + 7 * DAY;
  for (const item of S.taken) {
    const key = srsKey(item.t, item.id);
    if (S.suspended[key]) continue;
    const rec = S.srs[key];
    if (!rec) {
      if (finiteNumber(item.started)) f.fresh += 1;
      else f.unstarted += 1;
      continue;
    }
    const due = new Date(rec.due).getTime();
    if (due < endToday) f.today += 1;
    else if (due < endTomorrow) f.tomorrow += 1;
    else if (due < endWeek) f.week += 1;
  }
  return f;
}

function reviewAnswerAvailable(item, record = S) {
  return item.t === 'word' ? savedAnswerFor(item, record)?.status === 'available' : kanjiAnswerAvailable(item, record);
}

/** A kanji card's readings as its answer prints them; `one` where the whole set is a single kana reading. */
function reviewKanjiReadings(item) {
  const display = kanjiDisplayRecord(item.id) || retainedKanjiRecord(item.id);
  const all = [...new Set([...(display?.on || []), ...(display?.kun || [])])];
  return { all, one: display?.readingsState === 'complete' && all.length === 1 && /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(all[0]) ? all[0] : '' };
}

/** The readings of one kind, each with the ways it is written in the lists. な and -な are read the same: the hyphen only
 * says that a word stands beside them. The form without a hyphen is the one to print. */
function readingsOnce(readings) {
  const ways = new Map();
  for (const reading of readings) {
    const plain = reading.replace(/[-‐－]/gu, '');
    const forms = ways.get(plain) || [];
    ways.set(plain, reading === plain ? [reading, ...forms] : [...forms, reading]);
  }
  return [...ways.values()];
}

/** The lines of readings on the back of a kanji card, with what is said about them. A kind the kanji has no reading of
 * gets no line. */
function kanjiReadingLines(item) {
      const display = kanjiDisplayRecord(item.id) || retainedKanjiRecord(item.id);
      const lesson = D.kanji[item.id] || {};
      const readings = el('div', 'review-reading');
      readings.dataset.kanjiReadings = display?.readingsState || 'listed';
      for (const [kind, label] of [['on', tx('音読み', 'On readings')], ['kun', tx('訓読み', 'Kun readings')]]) {
        const selected = display?.[kind === 'on' ? 'lessonOn' : 'lessonKun'] || lesson[kind] || [];
        const ways = readingsOnce(display?.[kind] || []);
        if (!ways.length) continue;
        const line = el('p', 'review-kanji-readings');
        line.append(el('span', 'sense-pos', label + ' · '));
        for (const [i, forms] of ways.entries()) {
          const [reading] = forms;
          if (i) line.append(document.createTextNode(' · '));
          const value = el('span', 'review-kanji-reading', reading);
          value.dataset.reading = reading;
          value.lang = 'ja';
          if (forms.some((form) => selected.includes(form))) {
            value.dataset.lessonSelection = 'true';
            value.append(el('small', 'sense-pos', tx('（レッスン）', ' (lesson)')));
          }
          if (forms.some((form) => display?.officialReadings?.includes(form))) value.append(document.createTextNode('*'));
          line.append(value);
        }
        readings.append(line);
      }
      if (readings.querySelector('[data-lesson-selection]')) readings.append(el('p', 'sense-pos review-kanji-note', tx('「レッスン」は、このレッスンで扱う読みです。', '“Lesson” marks the readings selected for this lesson.')));
      if (display?.officialReadings?.length) readings.append(el('p', 'sense-pos review-kanji-note', tx('＊ 常用漢字表にある読み。', '* Reading supplied by the Jōyō Kanji Table.')));
      const tableStatus = joyoOnNote(item.id, display?.on, 'p', 'sense-pos review-kanji-note');
      if (tableStatus) readings.append(tableStatus);
      if (display?.readingsState !== 'complete') readings.append(el('p', 'sense-pos review-kanji-status', display?.readingsState === 'pending'
        ? tx('全ての読みを読み込み中…', 'Loading the complete reading set…')
        : tx('全ての読みは現在表示できません。確認できる読みを表示しています。', 'The complete reading set is unavailable. Showing the available readings.')));
      return readings;
}

function reviewCardBack(item, answer = null) {
  if (item.t !== 'word') return reviewBack(item);
  const resolved = answer || savedAnswerFor(item);
  return resolved?.status === 'available' ? { reading: resolved.reading, senses: resolved.meanings.slice(0, 4) } : null;
}

function presentReviewAnswer(rv, record = S) {
  const item = rv?.queue?.[rv.ix];
  if (!rv?.revealed || item?.t !== 'word') return null;
  const answer = savedAnswerFor(item, record);
  if (answer?.status !== 'available') return { state: 'unavailable', answer };
  const key = wordPresentationKey(item, answer);
  const bound = rv.presented;
  if (!bound || bound.item !== item || bound.ix !== rv.ix) {
    rv.presented = { item, ix: rv.ix, key };
    return { state: 'shown', answer };
  }
  return { state: bound.key === key ? 'shown' : 'changed', answer };
}

function reviewBack(item) {
  if (item.t === 'word') {
    const rec = lookup(item.id);
    if (rec) return { reading: rec.r || '', senses: (rec.m || []).slice(0, 4) };
  }
  if (item.t === 'kanji') {
    const k = retainedKanjiRecord(item.id) || D.kanji[item.id];
    if (k)
      return {
        reading: [...(k.on || []), ...(k.kun || [])].slice(0, 6).join('・'),
        senses: [k.m].filter(Boolean),
      };
  }
  if (item.t === 'radical') {
    const r = D.radicals[item.id];
    if (r) {
      const name = shapeLabelsFor(D).get(item.id)?.name;
      const n = r.kanjiCount;
      const family = Number.isSafeInteger(n) && n > 0
        ? tx('この形を含む字は' + n + '字', 'Shape in ' + n + ' kanji') : tx('部品', 'Part');
      return { reading: '', senses: [name || family] };
    }
  }
  if (item.t === 'idiom') {
    const i = D.idioms[item.id];
    if (i) return { reading: i.r || '', senses: (i.g || []).slice(0, 3) };
  }
  if (item.t === 'grammar') {
    const g = GRAMMARS().find((x) => x.id === item.id);
    if (g) {
      const ex = g.ex?.[0];
      return {
        reading: g.form || '',
        senses: [bi() ? g.mEn : g.mJa || g.mEn, ...(ex ? [`${ex.ja} — ${ex.en}`] : [])],
      };
    }
  }
  if (item.t === 'particle') {
    const pt = PARTICLES.find((x) => x.id === item.id);
    if (pt) {
      const ex = pt.ex?.[0];
      return {
        reading: pt.r && pt.r !== pt.p ? pt.r : '',
        senses: [bi() ? pt.role : pt.roleJa || pt.role, ...(ex ? [`${ex.ja} — ${ex.en}`] : [])],
      };
    }
  }
  return { reading: '', senses: [tx('まだ何もありません。', 'Nothing here yet.')], unrecorded: true };
}

/** Must M11: the back carries the English of the whole front. The example bank's sentences hold their own; an
 * article's comes from the article's own English, fetched once when a back first shows it. */
function appendReviewEnglish(face, example) {
  const line = el('p', 'review-english reveal r-1');
  line.lang = 'en';
  const p = example.passage && example.passage !== 'bank' ? D.passages.find((row) => row.id === example.passage) : null;
  const english = () => example.en || (p && Number.isInteger(example.start) ? articleEnglish(p, example.start, example.tokens.length) : '');
  line.textContent = english();
  line.hidden = !line.textContent;
  face.append(line);
  if (!line.hidden || !p?.file) return;
  let again = null;
  const load = async () => {
    await ensureArticleEnglish(p);
    if (!line.isConnected) return;
    if (p.englishMissed && !p.englishAbsent && !p.english) {
      // the connection dropped: the back says so and asks again on a press, as the word pages do
      if (again) again.textContent = tx('英訳を読み込めませんでした。もう一度', 'English didn’t load. Try again');
      else {
        again = el('button', 'dictionary-retry english-retry', tx('英訳をもう一度読み込む', 'Retry English'));
        again.type = 'button';
        again.lang = bi() ? 'en' : 'ja';
        again.addEventListener('click', (event) => {
          event.stopPropagation();
          if (again.getAttribute('aria-disabled') === 'true') return;
          again.setAttribute('aria-disabled', 'true');
          again.textContent = tx('英訳を読み込み中…', 'Loading English…');
          void load();
        });
        line.append(again);
      }
      again.removeAttribute('aria-disabled');
      line.hidden = false;
      return;
    }
    const pressed = again && document.activeElement === again;
    line.textContent = english() || (again ? tx('この文には英訳がありません。', 'No English is available for this sentence.') : '');
    line.hidden = !line.textContent;
    // focus left on the body would let the next Enter grade the card
    if (pressed) { line.tabIndex = -1; line.focus({ preventScroll: true }); }
  };
  void load();
}

/** Must M11: a saved word's Japanese definition and explanation, from the words the decks define
 * (decks/word-notes.json). Asked for once, when the first back shows; a word no deck defines shows neither. */
let deckWordNotes = null;
function ensureDeckWordNotes() {
  if (window.__CORRIDOR_BUNDLE__ || window.__CORRIDOR_STANDALONE__ === true) return Promise.resolve(null);
  return (deckWordNotes ||= fetchData('decks/word-notes.json')
    .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
    .then((file) => new Map(file.rows.map(([word, reading, defJa, note]) => [`${word}|${reading}`, { defJa, note }])))
    .catch(() => { deckWordNotes = null; return null; }));
}
/** An explanation is English when two Latin words stand side by side in it, wherever its Japanese examples stand
 * ("Used as 一向に with a negative verb"); 「x座標」 inside a Japanese one is no English. */
const noteLanguage = (note) => (/[A-Za-z]{2,}[^ぁ-んァ-ヶ一-龠]{0,3}\s+[A-Za-z]{2,}/u.test(note) ? 'en' : 'ja');
function appendReviewNotes(face, item, reading) {
  const box = el('div', 'review-notes reveal r-2');
  box.hidden = true;
  face.append(box);
  void ensureDeckWordNotes().then((notes) => {
    const row = notes?.get(`${item.id}|${reading || ''}`);
    if (!row || !box.isConnected) return;
    if (row.defJa) { const line = el('p', 'review-def-ja', row.defJa); line.lang = 'ja'; box.append(line); }
    if (row.note) { const line = el('p', 'review-note', row.note); line.lang = noteLanguage(row.note); box.append(line); }
    box.hidden = !box.childNodes.length;
    // later than the room's own pass: until these words are doors too, a tap on one near the card's edge is an answer
    enhanceJapaneseProse(box);
  });
}
/** Must M11 on the cards that aren't words. A saved sentence turns over with the article's own English for it, once the
 * article shows that it still says that sentence there. A grammar point adds the definition the face doesn't show (its
 * first sense is in the language of the screen) and its explanation. A saved kanji has neither text in our data yet. */
function appendSavedNotes(face, item, practice) {
  if (item.t === 'sentence') {
    const context = practice?.selectSentencePractice(S.sentencePractice, item.id)?.context;
    if (context?.sourceKind !== 'bundled-passage') return;
    const place = document.createTextNode(''); // the line's place on the back; without English it takes no room
    face.append(place);
    const load = async () => {
      const article = () => D.passages.find((row) => row.id === context.sourceId);
      // an archive article is known only once the archive's list has been read
      if (!article() && !D.archive && window.__CORRIDOR_STANDALONE__ !== true) await ensureArchiveIndex();
      const p = await ensureArticle(article());
      const tokens = p?.tokens?.slice(context.start, context.end);
      if (!place.isConnected || tokens?.map((token) => token.s).join('') !== context.quote) return;
      const back = document.createDocumentFragment();
      appendReviewEnglish(back, { passage: p.id, start: context.start, tokens });
      place.replaceWith(back);
    };
    load().catch(() => {}); // offline without the article: the back stands as it did
    return;
  }
  const g = item.t === 'grammar' ? GRAMMARS().find((row) => row.id === item.id) : null;
  if (!g) return;
  const box = el('div', 'review-notes reveal r-2');
  const other = bi() ? g.mJa : g.mJa && g.mEn;
  if (other) { const line = el('p', bi() ? 'review-def-ja' : 'review-english', other); line.lang = bi() ? 'ja' : 'en'; box.append(line); }
  if (g.note) { const line = el('p', 'review-note', g.note); line.lang = noteLanguage(g.note); box.append(line); }
  if (box.childNodes.length) face.append(box);
}

function srsCardKind(item) {
  const rec = S.srs[srsKey(item.t, item.id)];
  if (!rec || !rec.state) return 'new';
  return rec.state === 2 ? 'due' : 'learn';
}

function reviewCounts(rv) {
  const n = { new: 0, learn: 0, due: 0 };
  for (const item of rv.queue.slice(rv.ix)) n[srsCardKind(item)] += 1;
  const current = rv.queue[rv.ix] ? srsCardKind(rv.queue[rv.ix]) : null;
  const box = el('div', 'anki-counts');
  box.id = 'review-counts';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-label', tx(`残り — 新規 ${n.new}・学習中 ${n.learn}・復習 ${n.due}`,
    `left — ${n.new} new, ${n.learn} learning, ${n.due} to review`));
  for (const [kind, ja, en] of SRS_KINDS) {
    const c = el('span', `c-${kind}${current === kind ? ' now' : ''}`, String(n[kind]));
    c.title = tx(ja, en);
    box.append(c);
  }
  return box;
}

function deckCounts(today) {
  const n = { new: today.new.length, learn: today.learn.length, due: today.review.length };
  const row = el('div', 'deck-counts');
  row.id = 'deck-counts';
  for (const [kind, ja, en] of SRS_KINDS) {
    const cell = el('div', `deck-count c-${kind}`);
    cell.append(el('span', 'deck-count-n', String(n[kind])));
    cell.append(el('span', 'deck-count-l', tx(ja, en)));
    row.append(cell);
  }
  return row;
}

function srsDecks() {
  const buckets = new Map();
  for (const item of S.taken) {
    const key = monthKey(item.ts || 0);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  return [
    ...Object.entries(S.lists).map(([name, items]) => ({ name, items })),
    ...[...buckets.entries()].map(([name, items]) => ({ name, label: monthLabel(name), items })),
  ];
}

function renderSrsStats(main, shared = null) {
  // the page is one sheet of paper, like the Me book: small caps labels, hairlines, quiet figures in the headword serif
  main.append(el('p', 'eyebrow me-kicker', tx('私', 'Me')));
  main.append(el('h1', 'view-title', tx(...ROOM_NAMES.rooms['srs-stats'])));
  if (shared) {
    meReviewPanel(main, shared, 'stats');
    if (!S.taken.length && !S.revlog?.length && !Object.values(S.stats || {}).some(row => row?.n > 0)) return;
  }
  main.append(el('h2', 'eyebrow list-head stats-saved', tx('この端末で保存した札', 'Saved cards on this device')));
  const sheet = el('div', 'stats-sheet');
  main.append(sheet);
  const DAY = 86400000;
  const now = new Date();
  const today = S.stats[studyDayKey(now)] || {};
  const todayN = today.n || 0;
  const todayAgain = today.again || 0;
  sheet.append(el('p', 'stats-today', todayN
    ? tx(`今日の自己評価 ${todayN} 回 · もう一度 ${todayAgain} 回`,
      `Today · ${todayN} grade${todayN === 1 ? '' : 's'} · Again ${todayAgain}`)
    : tx('今日は保存した札の復習はまだありません。', 'No saved-card reviews today.')));
  const counts = { new: 0, learn: 0, young: 0, mature: 0, rest: 0, unstarted: 0 };
  for (const item of S.taken) {
    const key = srsKey(item.t, item.id);
    const rec = S.srs[key];
    if (S.suspended[key]) counts.rest += 1;
    else if (!rec || !rec.state) counts[finiteNumber(item.started) ? 'new' : 'unstarted'] += 1;
    else if (rec.state === 1 || rec.state === 3) counts.learn += 1;
    else if ((rec.scheduled_days || 0) >= 21) counts.mature += 1;
    else counts.young += 1;
  }
  const standing = el('div', 'stats-standing');
  for (const [kind, ja, en] of [['new', '新規', 'New'], ['learn', '学習中', 'Learning'], ['young', '若い', 'Young'], ['mature', '定着', 'Mature'], ['rest', '休み中', 'Resting'], ['unstarted', '未着手', 'Not started']]) {
    if (!counts[kind]) continue;
    const cell = el('div', `stats-cell s-${kind}`);
    cell.append(el('span', 'stats-n', String(counts[kind])), el('span', 'stats-l', tx(ja, en)));
    standing.append(cell);
  }
  sheet.append(withEn(el('p', 'eyebrow list-head', '札の状態'), 'where your cards stand', 'en-inline'));
  sheet.append(standing.childElementCount ? standing
    : el('p', 'stats-empty', tx('札を保存すると、ここに状態が並ぶ。', 'Save words as you read and where each card stands will appear here.')));
  const bars = (title, en, values, labels, cls, empty) => {
    sheet.append(withEn(el('p', 'eyebrow list-head', title), en, 'en-inline'));
    if (!values.some(Boolean)) {
      sheet.append(el('p', 'stats-empty', empty));
      return;
    }
    const chart = el('div', `stats-bars ${cls}`);
    const max = Math.max(1, ...values);
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', tx(`${title}: 合計 ${values.reduce((a, v) => a + v, 0)}、最大 ${Math.max(...values)}`,
      `${en}: ${values.reduce((a, v) => a + v, 0)} in all, at most ${Math.max(...values)} a day`));
    values.forEach((v, i) => {
      const col = el('div', 'stats-col');
      col.title = `${labels[i]}: ${v}`;
      const bar = el('i');
      bar.style.height = `${Math.round((v / max) * 100)}%`;
      col.append(bar);
      chart.append(col);
    });
    sheet.append(chart);
    sheet.append(el('p', 'fine stats-axis', `${labels[0]} … ${labels[labels.length - 1]} · ${tx('最大', 'max')} ${max}`));
  };
  // calendar days, never fixed 24-hour blocks: where the clocks change a day is 23 or 25 hours,
  // and stepping by 24 h skipped a day (or showed one twice); a DST-free zone is unchanged
  // each is a study day, 04:00 to 04:00, as the counts were filed
  const studyDate = studyClock(now);
  const pastDays = [];
  const pastLabels = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(studyDate.getFullYear(), studyDate.getMonth(), studyDate.getDate() - i);
    pastDays.push(S.stats[studyDayKeyBefore(i, now)]?.n || 0);
    pastLabels.push(`${d.getMonth() + 1}/${d.getDate()}`);
  }
  bars('この30日', 'reviews, last 30 days', pastDays, pastLabels, 'past', tx('この30日、復習はまだない。', 'No reviews in the last 30 days.'));
  const ahead = new Array(14).fill(0);
  const aheadLabels = [];
  const base = startOfDay(studyDate);
  for (let i = 0; i < 14; i++) {
    const d = new Date(studyDate.getFullYear(), studyDate.getMonth(), studyDate.getDate() + i);
    aheadLabels.push(`${d.getMonth() + 1}/${d.getDate()}`);
  }
  for (const item of S.taken) {
    const key = srsKey(item.t, item.id);
    const rec = S.srs[key];
    if (!rec || S.suspended[key]) continue;
    // two midnights can be 23 or 25 hours apart: round, as srsWhen does — floor put a card due the
    // day after spring-forward one day early
    const i = Math.max(0, Math.round((startOfDay(studyClock(new Date(rec.due))) - base) / DAY));
    if (i < 14) ahead[i] += 1;
  }
  bars('これから14日', 'due, next 14 days', ahead, aheadLabels, 'ahead', tx('これから14日に期日の札はない。', 'Nothing is due in the next 14 days.'));
  const revoked = new Set();
  for (const row of S.revlog || []) if (row[2] === 0 && Number.isInteger(row[3])) revoked.add(row[3]);
  let reviewed = 0;
  let remembered = 0;
  const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime();
  (S.revlog || []).forEach((row, i) => {
    if (revoked.has(i) || ![1, 2, 3, 4].includes(row[2]) || !finiteNumber(row[0]) ||
      row[0] < since || row[0] > now.getTime() || row[3] !== 2) return;
    reviewed += 1;
    if (row[2] > 1) remembered += 1;
  });
  if (reviewed) {
    sheet.append(withEn(el('p', 'eyebrow list-head', '復習での自己評価'), 'review grades', 'en-inline'));
    sheet.append(el('p', 'stats-retention', tx(
      `過去30日間、学習済みの札の復習 ${reviewed} 回のうち「もう一度」は ${reviewed - remembered} 回。`,
      `In the past 30 days you chose Again on ${reviewed - remembered} of ${reviewed} review${reviewed === 1 ? '' : 's'} of learned cards.`)));
  }
}

function focusPool(mode, today = []) {
  if (mode === 'kanji') {
    const seen = new Set();
    const out = [];
    // a kanji the learner has put to rest takes no answer, so it is never asked here
    const rests = (id) => S.suspended?.[srsKey('kanji', id)];
    // the kanji that wait today come first, in the order of today's queue; then the other saved ones as they were saved
    for (const i of [...today, ...S.taken]) {
      if (i.t === 'kanji' && !seen.has(i.id) && !rests(i.id)) { seen.add(i.id); out.push(i); }
    }
    // M10 · the drill starts at the learner's level's Kanken grades and goes outward from them; with no level chosen, at 一
    const level = learnerLevel();
    const far = (k) => levelDistance(kanjiLevelNumber(k.c), level);
    const deck = Object.values(D.kanji)
      .filter((k) => D.kmeta?.[k.c]?.jlpt)
      .sort((a, b) => far(a) - far(b) || jlptRank(D.kmeta[a.c].jlpt) - jlptRank(D.kmeta[b.c].jlpt) || a.st - b.st);
    for (const k of deck) {
      if (!seen.has(k.c) && !rests(k.c)) { seen.add(k.c); out.push(focusKanjiItem(k.c)); }
    }
    return out;
  }
  // Typed source clozes use the bounded recall room; the rapid drill has no typed-response contract.
  return srsDueItems().filter((item) => !['sentence', 'question'].includes(item.t));
}

function guidedCardStatus(node) {
  const word = node.t === 'word';
  const state = word ? wordCaptureState(node) : guidedTaken(node) ? 'taken' : 'take';
  if (state === 'taken') return { state: 'taken' };
  if (word && !D.dict?.[node.id]) return { state: 'held', reason: readerCaptureReasonText(node.id) };
  if (word && state !== 'take') return { state: 'held', reason: wordCaptureHeldText(node, { route: false }) };
  if (node.t === 'grammar' && !GRAMMARS().some((g) => g.id === node.id))
    return { state: 'held', reason: tx('この文型のカードはまだありません。', 'No card for this pattern yet.') };
  if (!word && node.t !== 'grammar') return { state: 'held', reason: tx('この種類の札は、ここでは覚えられない。', 'This kind of card can’t be memorized here.') };
  return { state: 'take' };
}

function guidedDoorInJlptRoom(main) {
  const lengths = main.querySelector('.exam-lengths');
  if (!lengths || main.querySelector('[data-guided-door]')) return;
  const row = el('div', 'study-hall guided-entry');
  const door = el('button', 'study-door');
  door.type = 'button';
  door.dataset.guidedDoor = 'mock';
  door.append(withEn(el('span', 'study-door-t', '案内つきの練習'), 'Guided test practice', 'en-inline'));
  door.append(el('span', 'study-door-sub', guidedDoorLine()));
  door.addEventListener('click', () => openGuidedRoom('mock'));
  row.append(door);
  lengths.after(row);
}

function learnHead(n, ja, en, count) {
  const head = el('header', 'learn-head');
  const num = el('span', 'learn-n', n);
  num.setAttribute('aria-hidden', 'true');
  head.append(num, el('h2', 'learn-h', tx(ja, en)));
  if (count) head.append(el('span', 'learn-count', count));
  return head;
}

// Each summary already applies its own scheduler, limits and authority. Navigation
// only ranks eligible sittings: due work first, then the learner's last graded deck; between decks this learner has
// graded equally lately (a learner who has graded none), the deck of the test they are working toward (Me); then the
// most due, then the most new.
function nextDeckSitting(rows, goalDeck = '') {
  return rows.filter(([, , sum]) => sum?.total > 0).sort((a, b) =>
    Number(b[2].due > 0) - Number(a[2].due > 0) ||
    (b[2].lastReviewedAt || 0) - (a[2].lastReviewedAt || 0) ||
    Number(b[0] === goalDeck) - Number(a[0] === goalDeck) ||
    b[2].due - a[2].due || b[2].fresh - a[2].fresh)[0];
}

function todayDeckDoor(loadPlayer, choose, onQuiet) {
  const button = el('button', 'today-deck-door');
  button.id = 'today-study-deck';
  button.type = 'button';
  const watchesView = typeof onQuiet === 'function' && typeof S !== 'undefined';
  const ownerView = watchesView ? S.view : undefined;
  const current = () => button.isConnected && (!watchesView || (typeof S !== 'undefined' && S.view === ownerView));
  const quiet = () => {
    if (typeof onQuiet !== 'function' || !current()) return;
    try { onQuiet(); } catch { /* the room's own callback must not break the door */ }
  };
  const label = el('span', 'today-deck-label', tx('デッキを選ぶ', 'Choose a study deck'));
  button.append(label, el('i', 'today-arrow'));
  // A late summary may promote the chooser. Keep the action and its position
  // stable for a focused button or an in-progress pointer gesture.
  let sitting = null, offer = null, choosing = false;
  const publish = () => {
    if (!offer || !current() || button.matches?.(':focus,:active')) return;
    const paint = offer;
    offer = null;
    paint();
  };
  button.addEventListener('blur', publish);
  button.addEventListener('pointerdown', (event) => {
    if (event.isPrimary !== false) choosing = !sitting;
  });
  button.addEventListener('pointercancel', () => { choosing = false; publish(); });
  button.addEventListener('pointerleave', publish);
  button.addEventListener('click', (event) => {
    if (!current()) return;
    // In particular, a delayed touch click can arrive after :active ended.
    const choseDecks = choosing && event?.detail > 0;
    choosing = false;
    if (!sitting || choseDecks) { choose(); return; }
    openDeck(sitting[0], { autoStart: sitting[2].pendingAttemptAt > 0 ? 'resume' : sitting[2].due > 0 ? 'due' : true });
  });
  // A new local learner has no deck to resume. Opening Today should not download
  // untouched deck files. Paired installations read only the shared projection.
  let candidates = DOJO_DECKS;
  if (!sharedStudyActive()) {
    try { candidates = candidates.filter(({ id }) => Object.hasOwn(localStorage, `bunki-cloze:${id}`)); }
    catch { candidates = []; }
  } else if (!candidates.some(({ id }) => id === 'shared-grammar')) {
    // The deck list is built once, when the page starts. A host bound later still owns the grammar deck.
    candidates = [...candidates, { id: 'shared-grammar', ja: '文法・意味と穴埋め', en: 'Grammar · meaning and recall' }];
  }
  if (!candidates.length) {
    // There is no summary to wait for; offer the quiet line only once the button is attached.
    const defer = typeof queueMicrotask === 'function' ? queueMicrotask : (fn) => Promise.resolve().then(fn);
    defer(quiet);
  } else if (window.__CORRIDOR_STANDALONE__ !== true) {
    button._bunkiTodayReady = loadPlayer().then(async player => {
      const rows = await Promise.all(candidates.map(async ({ id, ja, en }) => {
        try { return [id, tx(ja, en), await player.summary(id)]; }
        catch { return [id, '', null]; }
      }));
      if (!current()) return;
      const valid = (sum) =>
        !!sum && typeof sum === 'object' && !Array.isArray(sum) &&
        Number.isInteger(sum.due) && sum.due >= 0 &&
        (sum.everyDue === undefined || (Number.isInteger(sum.everyDue) && sum.everyDue >= 0)) &&
        (sum.pendingAttemptAt === undefined || (Number.isFinite(sum.pendingAttemptAt) && sum.pendingAttemptAt >= 0));
      const allQuiet = rows.length > 0 && rows.every(([, , sum]) => valid(sum) &&
        !(sum.pendingAttemptAt > 0 || sum.due > 0 || sum.everyDue > 0));
      const confirmed = rows.filter(([, , sum]) => valid(sum));
      const pending = confirmed.find(([, , sum]) => sum.pendingAttemptAt > 0);
      const candidate = pending || nextDeckSitting(confirmed.filter(([, , sum]) => sum.lastReviewedAt > 0));
      offer = () => {
        sitting = candidate;
        if (!sitting) { if (allQuiet) quiet(); return; }
        const [id, title, sum] = sitting;
        button.dataset.stageDeck = id;
        label.textContent = pending
          ? tx('途中のカードに戻る', 'Resume the unfinished card')
          : tx('デッキを続ける', 'Continue studying');
        const name = el('span', 'today-deck-title', title);
        button.insertBefore(name, button.lastChild);
        // The sitting starts in this deck and then walks the whole queue; the engine's own count names both.
        if (sum.due) name.append(el('small', 'today-deck-due', sum.everyDue > sum.due
          ? tx(`復習 ${sum.due} 枚・全デッキで ${sum.everyDue} 枚`, `${sum.due} due · ${sum.everyDue} in all decks`) : tx(`復習 ${sum.due} 枚`, `${sum.due} due`)));
        if (allQuiet) quiet();
      };
      publish();
    }).catch(() => {}).finally(() => { delete button._bunkiTodayReady; });
  }
  return button;
}

function renderLearnStage(main, doors) {
  const stage = el('section', 'learn-stage');
  stage.setAttribute('aria-labelledby', 'learn-stage-title');
  // the day, the stage's name, the first job; the room's own name stands in its tab, not again here (tighten pass)
  const places = placesLayout();
  const head = el('header', 'learn-stage-head');
  head.append(el('p', 'learn-stage-eyebrow', todayDateline()));
  const title = el('h1', 'view-title', tx(...roomName('dojo')));
  title.id = 'learn-stage-title';
  head.append(title);
  stage.append(head);

  const due = doors.due;
  // one practice, one home: Today's queue is reviewed on Today. When it holds cards and a deck
  // has a sitting ready, the stage belongs to that deck (the one with the most due, then new),
  // and the review stays one quiet line pointing home
  const sums = LEARN_STAGE_DECKS.map(([id, ja, en]) => [id, tx(ja, en), learnDeckSummary(id)]);
  const loaded = sums.filter(([, , sum]) => sum);
  // the deck at the learner's level (M10: the slider's level; before any choice, the test he is working toward on Me)
  const goalLevel = learnerLevel();
  const goalDeck = LEARN_STAGE_DECKS.find(([, , level]) => level === goalLevel)?.[0] || '';
  const otherStudied = DOJO_DECKS.filter(deck => !LEARN_STAGE_DECKS.some(([id]) => id === deck.id)
    && deckSummaries[deck.id]?.lastReviewedAt > 0).map(deck => [deck.id, tx(deck.ja, deck.en), deckSummaries[deck.id]]);
  const sitting = nextDeckSitting([...loaded, ...otherStudied], goalDeck);
  // A learner working toward a test below the levels the decks reach (N5, N4, N3), with nothing due and no deck begun,
  // is offered the next unit of the kanji course, the app's path from the first characters, instead of N2 cards
  const lessonUnit = !due && goalLevel && !goalDeck && !LEARN_STAGE_DECKS.some(([id]) => deckWordsBegun(id)) ? nextCourseUnit() : null;
  // Review is every card's home in the layout under test: the learner's own saved words lead when
  // they wait (the founding need: "I don't want to lose it"), else the deck with a sitting ready
  const deckStage = !lessonUnit && (places ? !due && !!sitting : !!sitting);
  const order = due && !deckStage ? todayQueue().order : [];
  const face = deckStage ? { item: null } : due ? learnStageFace(order) : { item: null };
  const fan = el('div', 'learn-fan');
  for (const k of [0, 1]) {
    const ghost = el('span', `learn-ghost g${k}`);
    ghost.setAttribute('aria-hidden', 'true');
    fan.append(ghost);
  }
  const card = el('div', 'learn-card');
  const meta = el('p', 'learn-card-meta');
  const text = el('p', 'learn-card-text');
  if (lessonUnit) {
    meta.textContent = tx('次の一課 · 字', 'next lesson · characters');
    text.classList.add('is-word');
    text.lang = 'ja';
    text.dataset.uiContent = 'learning';
    text.textContent = lessonUnit.targets.map((target) => target.kanji).join('');
  } else if (deckStage) {
    const deck = DOJO_DECKS.find((d) => d.id === sitting[0]);
    meta.textContent = sitting[2].lastReviewedAt ? tx('続きのデッキ', 'Continue studying') : tx('次の一席 · デッキ', 'next sitting · deck');
    text.classList.add('is-deck');
    text.textContent = deck ? tx(deck.ja, deck.en) : sitting[1];
  } else if (face?.parts) {
    meta.textContent = tx('次の札 · 保存した文から', 'next card · your sentence');
    text.lang = 'ja';
    text.dataset.uiContent = 'learning';
    for (const part of face.parts) {
      if (part.text) text.append(document.createTextNode(part.text));
      if (part.at >= 0) {
        const gap = el('span', 'learn-gap', '　　');
        gap.setAttribute('aria-label', tx('空欄', 'blank'));
        text.append(gap);
      }
    }
  } else if (face?.label) {
    meta.textContent = face.item.t === 'kanji' ? tx('次の札 · 漢字', 'next card · kanji') : tx('次の札 · 語', 'next card · word');
    text.classList.add('is-word');
    text.lang = 'ja';
    text.dataset.uiContent = 'learning';
    text.textContent = face.label;
  } else if (due) {
    meta.textContent = tx('次の札', 'next card');
    text.classList.add('is-quiet');
    text.textContent = face === null ? tx('文を開いています…', 'Opening its sentence…') : tx('札はリストで待っている。', 'Your cards wait on the list.');
  } else {
    meta.textContent = tx('今日', 'today');
    text.classList.add('is-quiet');
    text.textContent = tx('復習を待つ札はまだない。', 'No saved words to review yet.');
  }
  card.prepend(meta);
  card.append(text);
  fan.append(card);
  stage.append(fan);


  // The ready deck's primary starts its sitting. Today's saved cards keep their own
  // quiet door; without a deck sitting, that review door leads the stage.
  if (lessonUnit) {
    const go = el('button', 'learn-go learn-go-lesson');
    go.type = 'button';
    go.dataset.stageUnit = lessonUnit.id;
    go.append(el('span', 'learn-go-t', tx('この課を始める', 'Begin this lesson')));
    go.addEventListener('click', () => startKanjiCourseUnit(lessonUnit.id));
    stage.append(go);
    main.append(stage);
    return;
  }
  const review = doors.review;
  review.classList.add('learn-go');
  if (due && !deckStage && places) {
    // the saved words' Begin, with the minutes the learner's own pace gives (gate 3)
    review.id = 'review-start';
    review.querySelector('.study-door-t').textContent = tx(`はじめる · ${due} 枚`, `Begin · ${due} card${due === 1 ? '' : 's'}`);
    const perCard = todaySecondsPerCard();
    const minutes = perCard ? Math.max(1, Math.round((due * perCard) / 60)) : 0;
    review.querySelector('.study-door-sub').textContent = minutes
      ? tx(`保存した語 · 約 ${minutes} 分`, `Your saved words · about ${minutes} min`)
      : tx('保存した語', 'Your saved words');
    stage.append(review);
  } else if (due && !deckStage) {
    review.querySelector('.study-door-t').textContent = tx(`${due} 枚を復習する`, `Review ${due} card${due === 1 ? '' : 's'}`);
    review.querySelector('.study-door-sub').textContent = tx('今日のリストから始める', 'starts from today’s list');
    stage.append(review);
  } else if (places) {
    if (sitting) stage.append(deckSittingButton(sitting));
    // no saved word waits: the door stays, quiet and closed, saying so
    review.classList.replace('learn-go', 'learn-go-quiet');
    review.disabled = true;
    if (due) stage.append(review);
  } else {
    if (sitting) {
      stage.append(deckSittingButton(sitting));
      review.classList.replace('learn-go', 'learn-go-quiet');
      if (due) {
        // Today's queue keeps its one home; here it is a line that points there
        review.classList.add('learn-go-home');
        review.querySelector('.study-door-t').textContent = tx(`今日に ${due} 枚が待っている`, `${due} card${due === 1 ? '' : 's'} waiting on Today`);
        review.querySelector('.study-door-sub').textContent = '';
      }
    }
    if (due) stage.append(review);
  }
  main.append(stage);
}

/** M10 · the ids of the kanji course's units whose kanji are all easier than the learner's level, at N3 and up; none
 * below N3, with no level chosen, or when that would be every unit (the pilot course reaches N3 at most). */
function kanjiCourseEasier(units, level = learnerLevel()) {
  const want = Number(String(level || '').slice(1));
  if (!want || want > 3) return new Set();
  const easier = units.filter((unit) => unit.targets.every((target) => {
    const n = kanjiLevelNumber(target.kanji);
    return n != null && n > want;
  }));
  return easier.length < units.length ? new Set(easier.map((unit) => unit.id)) : new Set();
}

/** M10 · the order of the lessons page: each group's lanes nearest the learner's level first, and the group that comes
 * nearest the level first (the kanji course reaches N3, the word lessons N2, the kanji lessons N1). Lanes with no lesson
 * count for nothing. With no level chosen: the course, the words from N5, the kanji from 10級. */
function lessonOrder(level = learnerLevel()) {
  const jlpt = (lane) => Number(lane.slice(1));
  const { jlpt: words, kanken } = laneMembers();
  const filled = (lanes) => Object.keys(lanes).filter((lane) => lanes[lane].length);
  const word = nearLevelFirst(filled(words), jlpt, level);
  const kanji = nearLevelFirst(filled(kanken), kankenLevelNumber, level);
  const course = (window.BunkiKanjiCourse?.listUnits() || []).flatMap((unit) => unit.targets.map((t) => kanjiLevelNumber(t.kanji)));
  const near = {
    course: Math.min(9, ...course.map((n) => levelDistance(n, level))),
    word: levelDistance(word.length ? jlpt(word[0]) : null, level),
    kanji: levelDistance(kanji.length ? kankenLevelNumber(kanji[0]) : null, level),
  };
  const groups = ['course', 'word', 'kanji'].sort((a, b) => near[a] - near[b]);
  // the old heading stands only where every lane is where it was; a page whose lanes were moved says so
  const moved = groups[0] !== 'course' || word.join() !== filled(words).join() || kanji.join() !== filled(kanken).join();
  const title = moved ? [`${level}に近い順に`, `Nearest ${level} first`] : ['入り口から、順に', 'From the entrance, in order'];
  return { groups, word, kanji, title };
}

/** The line under Guided test practice. Its one set is N2: with another level chosen (M10) the line says so. */
function guidedDoorLine() {
  const level = learnerLevel();
  return level && level !== 'N2'
    ? tx('今はN2だけ・解説と語の意味つき', 'N2 only for now · explanations as you go')
    : tx('解説と語の意味つき', 'Explanations and word meanings as you go');
}

/** M10 · the study decks with the one nearest the learner's level first (they reach N2 and N1); those with no level keep
 * their places after them. */
function decksInOrder() {
  return nearLevelFirst(DOJO_DECKS, (deck) => Number(/^n([1-5])$/u.exec(deck.id)?.[1]) || null);
}

/** M10 · no study deck lies below N2: at N5, N4 and N3 the deck list leads with that level's words as the app has them,
 * in short lessons. `row` is the list's own. */
function lessonsDeckRow(row) {
  const level = learnerLevel();
  const words = ['N5', 'N4', 'N3'].includes(level) ? lessonLaneIds('word', level).length : 0;
  if (!words) return;
  row('lessons', tx(`${level}の語・短いレッスンで`, `${level} words · in short lessons`), tx(`${words.toLocaleString('ja-JP')} 語`, `${words.toLocaleString('en-US')} words`), (event) => {
    keepDoorReturn('lessons', event?.currentTarget, { late: true });
    S.view = 'lessons';
    render();
    // the level's own lane, its head clear of the bar above
    const lane = document.querySelector(`[data-lesson-section="word:${level}"]`);
    const bar = document.querySelector('#app > .chrome')?.getBoundingClientRect().bottom || 0;
    window.scrollTo(0, lane ? lane.getBoundingClientRect().top + window.scrollY - bar - 12 : 0);
  });
}

/** The first unit of the kanji course that still has a lesson not done, or null (no course here, or all of it done).
 * At N3 (M10) the units with a kanji at the level come before the easier ones. */
function nextCourseUnit() {
  const course = window.BunkiKanjiCourse;
  if (!course) return null;
  const units = course.listUnits(), easier = kanjiCourseEasier(units);
  return [...units].sort((a, b) => easier.has(a.id) - easier.has(b.id)).find((unit) => ['meaning', 'reading'].some((kind) => !S.lessonsDone?.[course.lessonId(unit.id, kind)])) || null;
}

function deckSittingButton([id, short, sum]) {
  const go = el('button', 'learn-go learn-go-deck');
  go.type = 'button';
  go.dataset.stageDeck = id;
  const total = sum.total;
  const label = sum.lastReviewedAt
    ? tx(`${total} 枚を続ける`, `Continue · ${total} card${total === 1 ? '' : 's'}`)
    : sum.due
      ? tx(`${short}の ${total} 枚を始める`, `Begin ${total} ${short} card${total === 1 ? '' : 's'}`)
      : tx(`${short}の新規 ${total} 枚を始める`, `Begin ${total} new ${short} card${total === 1 ? '' : 's'}`);
  go.append(el('span', 'learn-go-t', label));
  go.addEventListener('click', () => openDeck(id, { autoStart: sum.due > 0 ? 'due' : true }));
  return go;
}

function deckWordsBegun(id) {
  if (sharedStudyActive() && ['n2','n1','senmon','kotoba-master','shared-grammar'].includes(id)) return deckSummaries[id]?.begun || 0;
  try {
    const raw = JSON.parse(localStorage.getItem(`bunki-cloze:${id}`) || 'null');
    const ids = raw && typeof raw.cards === 'object' && raw.cards ? Object.keys(raw.cards) : [];
    return new Set(ids.map((cardId) => cardId.replace(/-[^-]+$/, ''))).size;
  } catch {
    return 0;
  }
}

function renderFocus(main) {
  const doors = studyHallDoors();
  renderLearnStage(main, doors);
  if (placesLayout()) renderReviewHall(main);
  else renderStudyHall(main, doors);
}

function cardDepth(node, now = Date.now()) {
  if (!node?.id || (node.t !== 'word' && node.t !== 'kanji')) return 'unmet';
  const key = srsKey(node.t, node.id);
  const card = plainRecord(S.srs) && owns(S.srs, key) && plainRecord(S.srs[key]) ? S.srs[key] : null;
  const kept = (Array.isArray(S.taken) ? S.taken : []).find((row) => row?.t === node.t && row.id === node.id) || null;
  if (!card) return kept ? 'met' : 'unmet';
  if (typeof domainMasteryView === 'function') {
    const unified = domainMasteryView({
      t: node.t,
      id: node.id,
      seq: node.seq ?? null,
      reading: node.reading ?? null,
      skey: key,
      stored: card,
      keptRow: !!kept,
      hasTakenRow: !!kept,
      met: null,
      retrievability: cardRecall(card, now),
    }, S, undefined, now);
    if (unified) return unified.depth;
  }
  const shown = nonEmptyString(node.reading) ? kataToHira(node.reading) : '';
  if ((shown && nonEmptyString(kept?.cueReading) && kataToHira(kept.cueReading) !== shown) ||
    (node.seq != null && node.seq !== '' && nonEmptyString(kept?.entrySeq) && kept.entrySeq !== String(node.seq))) return 'met';
  const state = Number.isInteger(card.state) ? card.state : 0;
  if (state === 0) return 'met';
  if (state !== 2) return 'again';
  const recall = cardRecall(card, now);
  const stability = Number.isFinite(card.stability) ? card.stability : 0;
  if (recall === null || recall < INK_DEPTH.recall) return 'again';
  return stability >= INK_DEPTH.owned ? 'owned' : stability >= INK_DEPTH.recalled ? 'recalled' : 'again';
}

/** The learning loop (learning-loop.mjs) on this learner's own record and Bunki's own dictionary: what lies behind the
 * misses, asked and taught in the lessons room, and told to Today's sky and to Speak. It writes lesson rows and nothing
 * else, so no review date ever moves by it. */
let learningRoomHere = null;
/** A sentence that prints its word's reading beside it (拙速（せっそく）な) answers its own question. */
const printsReading = ({ ja, at }, id) => {
  const said = kataToHira(lessonWordOf(id)?.r || lookup(id)?.r || '');
  if (!said || said === kataToHira(id)) return false;
  const [before, after] = [ja.slice(0, at), ja.slice(at + id.length)].map(kataToHira);
  // a short sound is met by chance (うし in うしろ), so it counts only in brackets: 丑（うし）, うし（丑）
  const [, inside] = /^[（(《〈［【]([^）)》〉］】]*)/u.exec(after) || [];
  return inside?.trim() === said || (/[（(《〈［【]$/u.test(before) && before.slice(0, -1).endsWith(said)) || ([...said].length > 2 && `${before} ${after}`.includes(said));
};
let otherReadingsHere = null;
let otherMeaningsHere = null;
/** a word of the quick dictionary is worked out once: a question looks at hundreds of them */
let lessonWordsHere = { dict: null, kept: new Map() };
function lessonWordOf(id) {
  if (!D.dict || !Object.hasOwn(D.dict, id)) return lessonWord(id, lookup(id), D);
  if (lessonWordsHere.dict !== D.dict) lessonWordsHere = { dict: D.dict, kept: new Map() };
  const { kept } = lessonWordsHere;
  if (!kept.has(id)) kept.set(id, lessonWord(id, D.dict[id], D));
  return kept.get(id);
}
/** the word in the reading the lessons ask for: ひと, whatever entry of 人 the quick dictionary holds */
function lessonNode(id) {
  const reading = lessonWordOf(id)?.r;
  return { t: 'word', id, ...(reading && { reading }) };
}
function learningRoom() {
  return learningRoomHere ||= createLearningRoom({
    tx, el,
    button: (ja, en, onPress, id) => {
      const b = biLabel('button', id === 'cause-done' ? 'chip' : 'take', ja, en);
      b.type = 'button'; b.id = id;
      b.addEventListener('click', onPress);
      return b;
    },
    // A removed attempt and an accepted alternative cannot supply a weakness.
    // If the answer checker failed to load, leave the test out until it returns.
    record: () => {
      const { revlog, obslog, assessmentLearning } = S;
      if (!assessmentLearning || !assessmentV2Module) return { revlog, obslog };
      const followups = assessmentLearning.followups.filter((sat) => assessmentAttemptVisible(sat.attemptId))
        .map((sat) => ({ ...sat, evidence: sat.evidence.filter((e) => e.outcome !== 'incorrect' ||
          !assessmentV2Module.assessmentListedReading(sat.form, e.item, e.response)) }));
      return { revlog, obslog, assessmentLearning: { ...assessmentLearning, followups } };
    },
    notYet: () => notYetMarks(S),
    openWord: (node, id, { kind, block, mark, reading }) => {
      // 人 taught as ひと opens ひと, though the quick dictionary leads with じん
      const bare = (r) => kataToHira(String(r || '')).replace(/～|\([^)]*\)/gu, '');
      // 日 にち leads with Sunday, 切れ ぎれ and 口 ぐち are not listed: these open their own row, whose meaning fits
      const own = bare(reading) && bare(reading) !== bare(lookup(id)?.r) && !['～日', '～切れ', '～口'].includes(id);
      // the dictionary lists 月 がつ, never ～月: the mark stands beside the door
      const [, before, word, after] = (own && /^(～?)(.+?)(～|\([^)]*\))?$/u.exec(id)) || [id, '', id];
      if (before) node.append(before);
      appendJapaneseLookup(node, word, { block, whole: true, kanjiOnly: kind === 'kanji', ...(own && { reading: bare(reading) }) });
      if (after) node.append(after);
      if (!mark) return;
      const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), parts = [];
      while (walk.nextNode()) parts.push(walk.currentNode);
      for (const part of parts) part.replaceWith(...part.data.split(mark).flatMap((rest, i) => (i ? [el('span', 'cause-mark', mark), rest] : [rest])).filter(Boolean));
    },
    openSentence: (node, { ex }) => {
      renderSentenceTokens(node, ex.tokens, { example: ex, targetLive: true, matches: (token) => token === ex.tokens[ex.targetOffset],
        contextId: ex.passage || 'bank', start: ex.start });
      node.querySelector('.example-hit')?.classList.replace('example-hit', 'cause-mark');
    },
    // A durable write can lose its acknowledgement. Compare the complete
    // immutable lesson row inside the queued producer before retrying it.
    save: (rows) => commitStorePatch((latest) => {
      const obslog = [...(latest.obslog || [])];
      for (const row of rows) {
        if (!obslog.some((old) => old?.[0] === row[0] && old.length === row.length &&
          row.every((value, i) => old[i] === value))) obslog.push(row);
      }
      return { obslog };
    }),
    epoch: () => recordEpoch,
    redraw: () => { if (S.view === 'lessons') render(); },
    turn: (page) => { S.lessonPage = page; },
    leave: () => { render(); window.scrollTo(0, S.lessonsScroll || 0); }, // the list where the learner left it
    word: lessonWordOf,
    kanji: () => lessonKanji(D.kanji),
    words: () => Object.entries(D.dict || {}).filter(([w, rec]) => rec.k?.length && !/[;；、]/u.test(w)).map(([w, rec]) => [w, Number(rec.jlpt?.slice(1)) || 0])
      .sort((a, b) => b[1] - a[1]).map(([w]) => w),
    // the ones with an English line first, then the shorter: the English stands there only once the answer is given
    // only those that use the word as it is taught (sameSense), and where it stands by itself: ビルディング in ブック・ビルディング is no building
    sentences: (id) => {
      const word = lessonWordOf(id);
      return wordExamples(lessonNode(id), { bankLimit: 12 })
        .filter((ex) => !ex.grim && Array.isArray(ex.tokens) && ex.tokens[ex.targetOffset]?.s === id && sameSense(word?.m[0], ex.en) &&
          ![ex.tokens[ex.targetOffset - 1]?.s, ex.tokens[ex.targetOffset + 1]?.s].includes('・'))
        .map((ex) => {
          const cut = ex.tokens.map((token) => token.s);
          return { ex, cut, ja: cut.join(''), en: ex.en || '', at: cut.slice(0, ex.targetOffset).join('').length };
        })
        .filter((ex) => ex.ja.length <= 80 && !printsReading(ex, id))
        .sort((a, b) => a.ja.length - b.ja.length);
    },
    fetch: (id) => ensureBankExamples(id, lessonNode(id)),
    online: () => navigator.onLine !== false,
    // a word of the core dictionary that the list does not name has no other reading; '' says the list does not know
    prepare: () => import('../data/share_alike/other-readings.mjs').then((list) => { otherReadingsHere = list.otherReadings; otherMeaningsHere = list; }),
    alsoMeans: (id, kind) => ((kind === 'kanji' ? otherMeaningsHere?.otherLabels : otherMeaningsHere?.otherMeanings)?.[id] || '').split('|').filter(Boolean),
    others: (id) => (!otherReadingsHere || !Object.hasOwn(D.dict || {}, id) || otherReadingsHere[id] === '' ? null : (otherReadingsHere[id] || '').split(' ').filter(Boolean)),
    dayOf: (at) => {
      if (!Number.isFinite(at)) return at;
      const day = studyClock(new Date(at));
      return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86400000;
    },
    now: () => Date.now(),
    roll: Math.random,
    // a job that has begun goes on after one turn of the page: idle moments come only about twenty times a second
    whenIdle: (fn, begun) => (begun ? setTimeout(fn) : window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 400)),
  });
}
/** The first row of the lessons when there is something to find out; nothing at all when there is not. */
function renderCauseDoor(main) {
  const door = learningRoom().door();
  if (!door) return;
  const lane = el('section', 'learn-section lesson-lane cause-lane');
  const title = tx('まちがいのもと', 'What’s behind your misses');
  lane.append(learnHead('', title, title, ''));
  const row = el('button', 'entry-row lesson-row');
  row.type = 'button';
  row.id = 'cause-start';
  row.append(el('span', 'row-main', door.words.join('・')));
  if (door.cause) row.append(el('span', 'lesson-score', tx(`どれにも「${door.cause}」`, `${door.cause} is in each`)));
  row.append(el('span', 'row-go', '›'));
  row.addEventListener('click', () => { S.lessonsScroll = window.scrollY; learningRoom().begin(); window.scrollTo(0, 0); });
  lane.append(row);
  main.append(lane);
}
/** The decks: named lists above the months that fill themselves — the lists page's own sections. */
function renderDeckTable(main, today) {
  const now = new Date();
  const table = el('div', 'deck-table');
  table.id = 'deck-table';
  const head = el('div', 'deck-row deck-head');
  head.setAttribute('aria-hidden', 'true');
  head.append(el('span', 'd-name', tx('デッキ', 'Deck')));
  for (const [kind, ja, en] of [['new', '新規', 'New'], ['learn', '学習', 'Learn'], ['due', '復習', 'Due']]) {
    head.append(el('span', `c-${kind}`, tx(ja, en)));
  }
  table.append(head);
  for (const deck of [{ name: tx('すべての札', 'All cards'), items: null }, ...srsDecks()]) {
    const label = deck.label || deck.name;
    // a deck row is todayQueue scoped to that deck, under the same day's room — the session it opens
    const q = deck.items ? todayQueue(now, deck.items) : today;
    const n = { new: q.new.length, learn: q.learn.length, due: q.review.length };
    const total = n.new + n.learn + n.due;
    // All cards is the summary of Begin above, rather than a second Begin.
    const row = el(deck.items ? 'button' : 'div', 'deck-row' + (deck.items ? '' : ' deck-all deck-total'));
    if (deck.items) { row.type = 'button'; row.disabled = !total || !scheduler; }
    row.dataset.deck = deck.items ? deck.name : '*';
    row.setAttribute('aria-label', tx(`${label} — 新規 ${n.new}・学習 ${n.learn}・復習 ${n.due}`,
      `${label} — ${n.new} new, ${n.learn} learning, ${n.due} due`));
    row.append(el('span', 'd-name', label));
    for (const kind of ['new', 'learn', 'due']) row.append(el('span', `c-${kind}${n[kind] ? '' : ' zero'}`, String(n[kind])));
    if (deck.items) row.addEventListener('click', () => startReview(deck.items));
    table.append(row);
  }
  main.append(table);
}
export { learningRoom, renderCauseDoor, renderDeckTable, todayDeckDoor, sharedStudyActive, sharedStudyFence, gradeTag, focusProseWord, cardInk, markCardMore, focusReturnMarkOnce, srsPresetState, srsPrefValue, srsPrefStep, lessonLaneIds, lessonPlan, lessonMissedLast, lessonPreviousRuns, lessonGloss, lessonChoices, learningEnrollHeldText, practiceIdentity, mockLengthsRow, mockSubjectKey, learnerModel, learningContextRef, learningItemNode, focusSentencePracticeTarget, srsLearnerPolicy, srsWhen, srsForecast, reviewAnswerAvailable, reviewCardBack, reviewKanjiReadings, presentReviewAnswer, reviewBack, appendReviewEnglish, appendReviewNotes, appendSavedNotes, srsCardKind, reviewCounts, deckCounts, srsDecks, renderSrsStats, focusPool, guidedCardStatus, guidedDoorInJlptRoom, kanjiCourseEasier, guidedDoorLine, lessonOrder, decksInOrder, lessonsDeckRow, learnHead, renderLearnStage, deckSittingButton, deckWordsBegun, renderFocus, cardDepth, kanjiReadingLines };
