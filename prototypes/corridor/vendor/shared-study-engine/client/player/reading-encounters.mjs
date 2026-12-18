/** Shared Reading Encounters projection, Word Action Eligibility, and
 * Historical Out-of-Library Capture Preview.
 *
 * Owned once in the shared engine and used identically across Mac, iPhone, and Bunki.
 * Zero storage, network, DOM, or FSRS mutation.
 */
import {
  cardRequestIdempotencyKey,
  isFsrsTaskAdmitted,
  normalizeIntentText,
  sentenceContextHash,
} from './intent-journal.mjs';

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

const SIGNAL_PRIORITY = Object.freeze({
  lookup: 1,
  known: 2,
  unsure: 3,
  unknown: 4,
});

function isoDateUtc(ts) {
  if (!Number.isFinite(ts) || ts < 0) return '';
  return new Date(ts).toISOString().slice(0, 10);
}

// A capture carries three facts (printed surface, headword and lexical
// sound). A practice prompt or local draft can carry only two. Never pair
// the headword's sound with a clipped stem such as 泳い.
function dictionaryHead(cap, surface, lemma, reading) {
  return !!reading && lemma && lemma !== surface && !cap.targetTaskKey &&
    cap.resolution?.status === 'dictionary' && cap.resolution?.source === 'JMdict'
    ? { surface: lemma, reading } : null;
}

// A displayed batch selection follows this exact source, even through
// reordering or arrival of a new event with the same written form.
export function historicalChoice(item) {
  return JSON.stringify([item.surface, item.lemma, item.reading, item.contextTaskKey,
    item.contextSentence, item.latestTimestamp, item.latestSignal, item.readingHeld === true]);
}

// Saved words and factory rows use the same rule as the source capture.
export function captureReadingHeld(cap, lemma = normalizeIntentText(cap?.lemma ?? cap?.surface)) {
  if (!cap?.resolution?.status || !['passage', 'definition', 'sheet'].includes(cap.location)) return false;
  return !normalizeIntentText(cap.reading) || (cap.resolution.status === 'catalog-exact' &&
    !cap.source?.tap && normalizeIntentText(cap.surface) !== lemma);
}

// The practice heading stays the same when a second sentence is opened.
// Only offer a transfer with that spelling and reading. Distinct candidate
// notes are ambiguous unless an existing catalog identity names the owner.
export function findTransferSentence({ targetTaskKey, surface, reading, contextTaskKey, contextSentence, catalog }) {
  if (!Array.isArray(catalog) || !catalog.length) return null;
  const name = normalizeIntentText(surface);
  const fold = value => normalizeIntentText(value).replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96));
  const sound = fold(reading);
  if (!name || !/^[\p{Script=Hiragana}\p{M}ー]+$/u.test(sound)) return null;
  const original = normalizeIntentText(contextSentence);
  const target = targetTaskKey ? catalog.find(item => item?.taskKey === targetTaskKey) : null;
  if (targetTaskKey && (!target?.noteGuid || target.contractId !== 'vocabulary.read.v1')) return null;
  let owner = target?.noteGuid ?? null, candidate = null;
  for (const entry of catalog) {
    if (!entry?.noteGuid || entry.contractId !== 'vocabulary.read.v1' || entry.contentReady === false ||
        !entry.taskKey || (target && entry.noteGuid !== target.noteGuid) ||
        normalizeIntentText(entry.term) !== name || fold(entry.reading) !== sound) continue;
    if (owner && entry.noteGuid !== owner) return null;
    owner = entry.noteGuid;
    if (candidate || contextTaskKey === entry.taskKey) continue;
    const line = normalizeIntentText(entry.ja);
    if (!line || line === original || !line.includes(name)) continue;
    candidate = { taskKey: entry.taskKey, ja: entry.ja, en: entry.en ?? '',
      term: entry.term, reading: entry.reading };
    if (target) break;
  }
  return candidate;
}

// Task-level deduplication can combine different examples. Only an equal,
// internally consistent sentence may cancel a request from this word.
// Empty on both sides still identifies a legacy task-only or bare lookup.
function requestSentence({ contextSentence, sentenceHash }) {
  if ((contextSentence != null && typeof contextSentence !== 'string') ||
      (sentenceHash != null && typeof sentenceHash !== 'string')) return null;
  const computed = sentenceContextHash(contextSentence);
  const supplied = sentenceHash?.trim() || '';
  if (supplied && !/^[a-f0-9]{64}$/u.test(supplied)) return null;
  return computed && supplied && computed !== supplied ? null : computed || supplied;
}

// Only agreeing source fields describe an occurrence. A default lesson
// sentence is no evidence that the learner touched that example.
function encounterSource(cap) {
  const source = cap.source;
  const text = [cap.contextSentence, source?.context].filter(v => v != null);
  const supplied = [cap.sentenceHash, source?.sentenceHash].filter(v => v != null);
  const lines = new Set(text.map(normalizeIntentText));
  const hashes = new Set(supplied.map(value => typeof value === 'string' ? value.trim() : ''));
  const contextSentence = lines.size === 1 ? [...lines][0] : '';
  const computed = sentenceContextHash(contextSentence);
  const digest = [...hashes][0] || '';
  const invalid = source != null && (typeof source !== 'object' || Array.isArray(source)) ||
    text.some(v => typeof v !== 'string') || lines.size > 1 ||
    supplied.some(v => typeof v !== 'string') || hashes.size > 1 ||
    digest && (!/^[a-f0-9]{64}$/u.test(digest) || computed && digest !== computed);
  return invalid ? null : { contextSentence, hash: computed || digest };
}

/**
 * Single shared action eligibility helper used identically across Mac, iPhone, and Bunki.
 * Drives the sticky word-sheet footer and Reading Encounters action controls.
 */
export function wordActionEligibility({
  targetTaskKey = null,
  surface = '',
  lemma = '',
  reading = '',
  contextTaskKey = null,
  sentenceHash = null,
  contextSentence = null,
  intentProjection = null,
  fsrsProjection = null,
  drafts = null,
  catalog = null,
} = {}) {
  const normSurface = normalizeIntentText(surface || lemma);
  const normReading = normalizeIntentText(reading);

  const inLibrary = Boolean(
    targetTaskKey &&
      (fsrsProjection?.tasks?.[targetTaskKey] != null ||
        (Array.isArray(catalog) && catalog.some((entry) => entry?.taskKey === targetTaskKey))),
  );
  const fsrsAdmitted = Boolean(targetTaskKey && isFsrsTaskAdmitted(targetTaskKey, fsrsProjection));
  const rawTaskState = targetTaskKey ? intentProjection?.taskStates?.[targetTaskKey] ?? null : null;
  const effectiveState = fsrsAdmitted ? 'scheduled' : rawTaskState?.state ?? 'default';

  const idempotencyKey = normSurface
    ? cardRequestIdempotencyKey({
        surface: normSurface,
        reading: normReading,
        contextTaskKey,
        sentenceHash,
        contextSentence,
      })
    : null;

  // Keep the existing shared key and validate the actual body, including
  // requests indexed under a custom key by an older producer.
  const sentence = requestSentence({ contextSentence, sentenceHash });
  const sameGroup = req => !!idempotencyKey && req?.status === 'requested' &&
    normalizeIntentText(req.surface) === normSurface &&
    normalizeIntentText(req.reading) === normReading &&
    cardRequestIdempotencyKey(req) === idempotencyKey;
  const indexed = idempotencyKey ? intentProjection?.cardRequests?.[idempotencyKey] : null;
  let existingRequest = sameGroup(indexed) ? indexed : null;
  const ownsLine = req => {
    return sentence !== null && requestSentence(req) === sentence;
  };
  let undoRequest = existingRequest && ownsLine(existingRequest) ? existingRequest : null;
  if (idempotencyKey) {
    for (const req of Object.values(intentProjection?.cardRequests ?? {})) {
      if (req === indexed || !sameGroup(req)) continue;
      existingRequest ??= req;
      if (!ownsLine(req)) continue;
      // Never guess between two independent custom commands.
      if (undoRequest && req.cmdId !== undoRequest.cmdId) { undoRequest = null; break; }
      undoRequest = req;
    }
    if (undoRequest) existingRequest = undoRequest;
  }

  const draftList = Array.isArray(drafts)
    ? drafts
    : drafts && typeof drafts === 'object'
      ? Object.values(drafts)
      : [];
  // The local factory may lag the journal. The request command, never
  // spelling alone, binds a generated draft and its eventual confirmation.
  const ownerId = undoRequest?.cmdId;
  const expected = ownerId ? 'draft:' + ownerId : null;
  const related = draftList.filter(d => d && ownerId &&
    (d.requestCmdId === ownerId || d.draftId === expected));
  const conflict = related.length > 1 || related.some(d =>
    typeof d.draftId !== 'string' || !d.draftId.trim() || d.draftId !== d.draftId.trim() ||
    d.draftId !== expected && Object.hasOwn(intentProjection?.drafts ?? {}, expected) ||
    d.requestCmdId != null && d.requestCmdId !== ownerId ||
    d.draftId.startsWith('draft:') && d.draftId !== expected);
  const linked = conflict ? null : related[0] ?? null;
  const draftId = linked?.draftId ?? expected;
  const disposition = draftId && Object.hasOwn(intentProjection?.drafts ?? {}, draftId)
    ? intentProjection.drafts[draftId] : null;
  const draftKey = disposition?.taskKey || linked?.taskKey;
  const draftClosed = conflict || linked?.discardPendingSync === true || linked?.disposition === 'discard' ||
    disposition?.disposition === 'discard' || (draftKey && isFsrsTaskAdmitted(draftKey,fsrsProjection)) ||
    (disposition && (disposition.draftId !== draftId || !disposition.cmdId));
  const state = draftKey ? intentProjection?.taskStates?.[draftKey] : null;
  const hasLaterAction = state?.cmdId && state.cmdId !== disposition?.cmdId &&
    ['pinned','skipped'].includes(state.state);
  // An unlinked older draft is actionable on its own exact task or bare word.
  // A line inside a different lesson cannot borrow it.
  const legacy = !ownerId && !existingRequest && !contextTaskKey && !sentence ?
    draftList.filter(d => typeof d?.draftId === 'string' && d.draftId.trim() && !d.requestCmdId && d.disposition !== 'discard' &&
      !String(d.draftId).startsWith('draft:') &&
      (targetTaskKey ? d.taskKey === targetTaskKey : normSurface &&
        normalizeIntentText(d.word ?? d.term ?? d.surface) === normSurface &&
        normalizeIntentText(d.reading) === normReading)) : [];
  const existingDraft = draftClosed || hasLaterAction ? null :
    linked ?? (legacy.length === 1 ? legacy[0] : null);

  const canStudyNext = inLibrary && !fsrsAdmitted && effectiveState !== 'pinned';
  const canUnpin = inLibrary && !fsrsAdmitted && effectiveState === 'pinned';
  const canSkip = inLibrary && !fsrsAdmitted && effectiveState !== 'skipped';
  const canUnskip = inLibrary && !fsrsAdmitted && effectiveState === 'skipped';
  const canPracticeOnce = Boolean(normSurface || targetTaskKey);
  const canMakeCard = Boolean(!inLibrary && normSurface && sentence !== null &&
    indexed?.status !== 'requested' && !existingRequest && !existingDraft && !legacy.length);

  let canUndo = false;
  let undoTargetCmdId = null;
  let durability = null;

  // Saving to the library can also pin a task. Undo would roll back
  // the entire confirmation, so it still belongs to the requesting line.
  // A later explicit task pin or skip has its own command.
  if (inLibrary && rawTaskState?.source === 'draft-confirm') {
    if (!fsrsAdmitted && !draftClosed && !hasLaterAction && ownerId && disposition?.taskKey === targetTaskKey &&
        disposition.cmdId === rawTaskState.cmdId) {
      canUndo = true;
      undoTargetCmdId = disposition.cmdId;
      durability = disposition.durability ?? 'pending';
    }
  } else if (inLibrary && !fsrsAdmitted && rawTaskState?.cmdId && ['pinned', 'skipped'].includes(rawTaskState.state)) {
    canUndo = true;
    undoTargetCmdId = rawTaskState.cmdId;
    durability = rawTaskState.durability ?? 'pending';
  } else if (!inLibrary && existingRequest?.cmdId) {
    const chosen = !ownerId || draftClosed || hasLaterAction ? null : disposition || undoRequest;
    canUndo = !!chosen?.cmdId;
    undoTargetCmdId = chosen?.cmdId ?? null;
    durability = (chosen || existingRequest).durability ?? 'pending';
  }

  let status = 'not-in-library';
  if (fsrsAdmitted) status = 'scheduled';
  else if (effectiveState === 'pinned') status = 'pinned';
  else if (effectiveState === 'skipped') status = 'skipped';
  else if (effectiveState === 'draft-saved') status = 'draft-saved';
  else if (inLibrary) status = 'in-library-unseen';
  else if (existingDraft) status = 'draft-ready';
  else if (existingRequest) status = 'requested';

  return deepFreeze({
    inLibrary,
    fsrsAdmitted,
    status,
    canStudyNext,
    canUnpin,
    canSkip,
    canUnskip,
    canPracticeOnce,
    canMakeCard,
    canUndo,
    undoTargetCmdId,
    durability,
    idempotencyKey,
    existingRequestId: existingRequest?.cmdId ?? null,
    existingDraftId: existingDraft?.draftId ?? null,
  });
}

/**
 * Project Reading Encounters from canonical/local capture events.
 * Repeat taps collapse inside one sentence. Different sentences in one
 * article or activity must retain the source that can undo its own request.
 */
export function projectReadingEncounters({
  captures = [],
  intentProjection = null,
  fsrsProjection = null,
  catalog = [],
  dictionary = null,
  drafts = null,
} = {}) {
  const catalogByKey = new Map(
    (Array.isArray(catalog) ? catalog : []).filter((e) => e?.taskKey).map((e) => [e.taskKey, e]),
  );
  const groups = new Map();

  for (const cap of Array.isArray(captures) ? captures : []) {
    if (!cap || typeof cap !== 'object') continue;
    if (cap.kind === 'correction') continue;
    const surface = normalizeIntentText(cap.surface);
    if (!surface) continue;

    const contextTaskKey = cap.contextTaskKey ?? null;
    const source = encounterSource(cap);
    const contextSentence = source?.contextSentence ?? '';
    const sentHash = source?.hash ?? '';

    const targetTaskKey = cap.targetTaskKey ?? null;
    const targetEntry = targetTaskKey ? catalogByKey.get(targetTaskKey) : null;
    const lemma = normalizeIntentText(cap.lemma ?? targetEntry?.term ?? surface) || surface;
    // A new passage capture may deliberately lack a reading. A global
    // form lookup or the headword on a different surface cannot fill it.
    // Keep legacy events without these fields on their existing path.
    const held = captureReadingHeld(cap, lemma);
    const resolvedDict =
      !held && !cap.reading && !targetEntry?.reading && typeof dictionary?.resolve === 'function'
        ? dictionary.resolve({ surface, lemma })
        : null;
    const reading = held ? '' : normalizeIntentText(cap.reading ?? targetEntry?.reading ?? resolvedDict?.reading ?? '');

    const lexical = dictionaryHead(cap, surface, lemma, reading);
    // Sibling examples in a grammar task are different passages. A second
    // answer in the same example still updates its original row.
    const origin = !source ? ['unverified',contextTaskKey,cap.id] :
      cap.source?.recordRevision && cap.source?.field
      ? [contextTaskKey, cap.source.recordRevision, cap.source.field, cap.source.exampleId, sentHash]
      : contextTaskKey && sentHash ? [contextTaskKey, sentHash] : contextTaskKey || sentHash || '';
    const dedupeKey = JSON.stringify([origin, surface, reading, lexical?.surface]);
    const ts = Number.isFinite(cap.ts) ? cap.ts : 0;
    const signal = cap.kind || 'lookup';

    const existing = groups.get(dedupeKey);
    if (!existing) {
      groups.set(dedupeKey, {
        id: cap.id ?? dedupeKey,
        lexical,
        dedupeKey,
        timestamp: ts,
        firstTimestamp: ts,
        date: isoDateUtc(ts),
        surface,
        lemma,
        reading,
        held,
        signal,
        signalTs: ts,
        contextHeld: !source,
        contextTaskKey,
        sentenceHash: sentHash || null,
        contextSentence,
        targetTaskKey,
        count: 1,
        captureIds: cap.id ? [cap.id] : [],
      });
    } else {
      existing.held ||= held;
      existing.count += 1;
      if (cap.id && !existing.captureIds.includes(cap.id)) existing.captureIds.push(cap.id);
      if (ts < existing.firstTimestamp) existing.firstTimestamp = ts;
      if (ts >= existing.timestamp) {
        existing.timestamp = ts;
        existing.date = isoDateUtc(ts);
      }
      if (!existing.targetTaskKey && targetTaskKey) existing.targetTaskKey = targetTaskKey;
      if (!existing.contextSentence && contextSentence) existing.contextSentence = contextSentence;
      // Prefer newer explicit epistemic signal; if same timestamp, prefer stronger familiarity signal over bare lookup.
      const existingIsExplicit = existing.signal !== 'lookup';
      const incomingIsExplicit = signal !== 'lookup';
      if (
        (incomingIsExplicit && !existingIsExplicit) ||
        (incomingIsExplicit === existingIsExplicit &&
          (ts > existing.signalTs ||
            (ts === existing.signalTs &&
              (SIGNAL_PRIORITY[signal] ?? 0) >= (SIGNAL_PRIORITY[existing.signal] ?? 0))))
      ) {
        existing.signal = signal;
        existing.signalTs = ts;
      }
    }
  }

  const rows = [];
  for (const row of groups.values()) {
    // Keep an existing card's queue actions. An unresolved display has
    // no request pair and must not expose another reading's Undo either.
    const head = row.held && row.targetTaskKey ? catalogByKey.get(row.targetTaskKey) : null;
    const practiceHead = head && normalizeIntentText(head.term) === row.lemma && head.reading
      ? { surface: head.term, reading: head.reading } : row.lexical;
    const eligibility = wordActionEligibility({
      targetTaskKey: row.targetTaskKey,
      surface: row.held || row.contextHeld ? '' : row.lexical?.surface || row.surface,
      lemma: row.held || row.contextHeld ? '' : row.lemma,
      reading: row.reading,
      contextTaskKey: row.contextTaskKey,
      sentenceHash: row.sentenceHash,
      contextSentence: row.contextSentence,
      intentProjection,
      fsrsProjection,
      drafts,
      catalog,
    });
    const transferSentence = row.held ? null : findTransferSentence({
      targetTaskKey: row.targetTaskKey,
      surface: row.lexical?.surface || row.surface,
      lemma: row.lemma,
      reading: row.reading,
      contextTaskKey: row.contextTaskKey,
      contextSentence: row.contextSentence,
      catalog,
    });
    rows.push({
      id: row.id,
      date: row.date,
      timestamp: row.timestamp,
      surface: row.surface,
      lemma: row.lemma,
      reading: row.reading,
      signal: row.signal,
      contextTaskKey: row.contextTaskKey,
      contextSentence: row.contextSentence,
      ...(!row.contextSentence && row.sentenceHash ? { sentenceHash: row.sentenceHash } : {}),
      targetTaskKey: row.targetTaskKey,
      status: eligibility.status,
      eligibility,
      count: row.count,
      ...(row.held ? { readingHeld: true } : {}),
      canPracticeOnce: eligibility.canPracticeOnce && (!row.held || !!practiceHead),
      ...(practiceHead ? { practiceHead } : {}),
      ...(row.lexical ? { dictionaryHead: row.lexical } : {}),
      transferSentence,
      captureIds: row.captureIds,
    });
  }

  rows.sort((a, b) => b.timestamp - a.timestamp || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return deepFreeze(rows);
}

/**
 * One-time selectable Historical Out-of-Library Captures Preview.
 * Identifies historical out-of-library capture events (`targetTaskKey == null`,
 * 0 existing factory requests), deduplicated by distinct normalized surface
 * (e.g., 73 historical iPhone captures -> 65 distinct surfaces on real profile).
 */
export function projectHistoricalCapturePreview({
  captures = [],
  existingRequests = [],
  intentProjection = null,
  catalog = [],
  dismissed = false,
  dismissedKeys = [],
  installFilter = null,
  currentInstallId = null,
} = {}) {
  if (dismissed === true) {
    return deepFreeze({
      totalCaptures: 0,
      distinctSurfaces: 0,
      dismissed: true,
      items: [],
    });
  }
  const catalogTerms = new Set();
  for (const entry of Array.isArray(catalog) ? catalog : []) {
    if (!entry || typeof entry !== 'object') continue;
    if (entry.contractId && entry.contractId !== 'vocabulary.read.v1') continue;
    if (typeof entry.term === 'string' && entry.term.trim()) catalogTerms.add(normalizeIntentText(entry.term));
    if (typeof entry.form === 'string' && entry.form.trim()) catalogTerms.add(normalizeIntentText(entry.form));
  }

  // Track latest unknown/unsure timestamp vs latest known timestamp per surface so an
  // earlier 'known' mark superseded by a later 'unknown'/'unsure' does NOT hide the word.
  const latestKnownTsBySurface = new Map();
  const latestUnknownTsBySurface = new Map();
  for (const cap of Array.isArray(captures) ? captures : []) {
    if (!cap || typeof cap !== 'object' || typeof cap.surface !== 'string') continue;
    const s = normalizeIntentText(cap.surface);
    if (!s) continue;
    const ts = Number.isFinite(cap.ts) ? cap.ts : 0;
    if (cap.kind === 'known') {
      if (ts >= (latestKnownTsBySurface.get(s) ?? -Infinity)) latestKnownTsBySurface.set(s, ts);
    } else if (cap.kind === 'unknown' || cap.kind === 'unsure') {
      if (ts >= (latestUnknownTsBySurface.get(s) ?? -Infinity)) latestUnknownTsBySurface.set(s, ts);
    }
  }
  const supersededByKnown = (surface) => {
    const knownTs = latestKnownTsBySurface.get(surface);
    if (knownTs === undefined) return false;
    const unknownTs = latestUnknownTsBySurface.get(surface);
    return unknownTs === undefined || knownTs > unknownTs;
  };

  const dismissedSet = new Set();
  for (const item of Array.isArray(dismissedKeys) ? dismissedKeys : []) {
    if (typeof item === 'string' && item.trim()) dismissedSet.add(normalizeIntentText(item));
  }

  const requestedSurfaces = new Set();
  const requestedCaptureIds = new Set();
  for (const req of Array.isArray(existingRequests) ? existingRequests : []) {
    if (!req || typeof req !== 'object') continue;
    if (typeof req.surface === 'string' && req.surface.trim()) requestedSurfaces.add(normalizeIntentText(req.surface));
    if (typeof req.lemma === 'string' && req.lemma.trim()) requestedSurfaces.add(normalizeIntentText(req.lemma));
    if (typeof req.captureEventId === 'string' && req.captureEventId.trim()) requestedCaptureIds.add(req.captureEventId);
    if (typeof req.id === 'string' && req.id.trim()) requestedCaptureIds.add(req.id);
  }
  for (const req of Object.values(intentProjection?.cardRequests ?? {})) {
    if (req?.status === 'requested' && typeof req.surface === 'string' && req.surface.trim()) {
      requestedSurfaces.add(normalizeIntentText(req.surface));
    }
  }

  const matchesInstall = (cap) => {
    if (!installFilter) return true;
    const inst = typeof cap.install === 'string' && cap.install
      ? cap.install
      : typeof cap.id === 'string' && cap.id.includes(':')
        ? cap.id.split(':')[0]
        : '';
    if (typeof installFilter === 'function') return installFilter(inst, cap) === true;
    if (installFilter === 'iphone') return inst.startsWith('iphone-');
    if (installFilter === 'other-installs' && typeof currentInstallId === 'string' && currentInstallId) {
      return !inst || inst !== currentInstallId;
    }
    if (typeof installFilter === 'string') return inst.startsWith(installFilter);
    return true;
  };

  const bySurface = new Map();
  let totalOutOfLibraryCaptures = 0;

  for (const cap of Array.isArray(captures) ? captures : []) {
    if (!cap || typeof cap !== 'object') continue;
    // Only explicit unknown/unsure epistemic captures qualify as historical out-of-library card candidates.
    // Bare 'lookup', 'known', and 'correction' events are never auto-suggested for card creation.
    if (cap.kind !== 'unknown' && cap.kind !== 'unsure') continue;
    if (cap.targetTaskKey != null) continue;
    if (!matchesInstall(cap)) continue;
    if (cap.id && requestedCaptureIds.has(cap.id)) continue;

    const surface = normalizeIntentText(cap.surface);
    const lemma = normalizeIntentText(cap.lemma ?? '');
    if (!surface) continue;
    if (dismissedSet.has(surface) || (lemma && dismissedSet.has(lemma))) continue;
    // If the capture already carries a canonical v4 resolution with targetTaskKey == null,
    // the v4 resolver already confirmed it is out-of-library (e.g. a compound like 摂氏零度
    // whose sub-token 摂氏 is in catalog, or an unresolved homograph). Only apply bare
    // catalog-term exclusion when no v4 resolution object is present.
    const hasCanonicalOutOfLibraryResolution = cap.resolution != null && typeof cap.resolution === 'object';
    if (!hasCanonicalOutOfLibraryResolution && (catalogTerms.has(surface) || (lemma && catalogTerms.has(lemma)))) continue;
    if (supersededByKnown(surface) || (lemma && supersededByKnown(lemma))) continue;
    if (requestedSurfaces.has(surface) || (lemma && requestedSurfaces.has(lemma))) continue;

    totalOutOfLibraryCaptures += 1;
    const ts = Number.isFinite(cap.ts) ? cap.ts : 0;
    const source = encounterSource(cap);
    const contextSentence = source?.contextSentence ?? '';
    const owner = lemma || surface;
    const held = !source || !!source.hash && !contextSentence || captureReadingHeld(cap, owner);
    const reading = held ? '' : normalizeIntentText(cap.reading ?? '');
    const head = !held && dictionaryHead(cap, surface, owner, reading);
    const evidence = {
      lemma: owner, reading, dictionaryHead: head || null, readingHeld: held,
      contextTaskKey: cap.contextTaskKey ?? null, contextSentence,
      latestTimestamp: ts, latestDate: isoDateUtc(ts), latestSignal: cap.kind,
    };
    const existing = bySurface.get(surface);
    if (!existing) {
      bySurface.set(surface, {
        surface, ...evidence, count: 1,
        captureIds: cap.id ? [cap.id] : [], selected: false,
      });
    } else {
      existing.count += 1;
      if (cap.id && !existing.captureIds.includes(cap.id)) existing.captureIds.push(cap.id);
      // Context, lemma and sound belong to a single capture. Empty is
      // meaningful. A newer withheld reading retires the previous sound.
      if (ts > existing.latestTimestamp) Object.assign(existing, evidence);
      else if (ts === existing.latestTimestamp) {
        if (existing.lemma !== owner || existing.reading !== reading ||
            existing.readingHeld !== held || existing.contextSentence !== contextSentence ||
            existing.contextTaskKey !== evidence.contextTaskKey ||
            !!existing.dictionaryHead !== !!head) {
          Object.assign(existing, { lemma: surface, reading: '', readingHeld: true,
            dictionaryHead: null, contextSentence: '', contextTaskKey: null });
        }
        if (SIGNAL_PRIORITY[cap.kind] > SIGNAL_PRIORITY[existing.latestSignal]) existing.latestSignal = cap.kind;
      }
    }
  }

  // This is the request picker. Unconfirmed observations remain in
  // Reading Encounters and are never passed to a batch action.
  const withheld = [...bySurface.values()].filter(item => item.readingHeld);
  const items = [...bySurface.values()].filter(item => !item.readingHeld).sort(
    (a, b) => b.latestTimestamp - a.latestTimestamp || (a.surface < b.surface ? -1 : a.surface > b.surface ? 1 : 0),
  );

  return deepFreeze({
    totalCaptures: totalOutOfLibraryCaptures - withheld.reduce((n, item) => n + item.count, 0),
    distinctSurfaces: items.length,
    ...(withheld.length ? { withheld } : {}),
    dismissed: false,
    items,
  });
}
