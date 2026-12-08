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

function findTransferSentence({ targetTaskKey, surface, lemma, reading, contextTaskKey, contextSentence, catalog }) {
  if (!Array.isArray(catalog) || !catalog.length) return null;
  const normSurface = normalizeIntentText(surface);
  const normLemma = normalizeIntentText(lemma);
  const normReading = normalizeIntentText(reading);
  const normContext = normalizeIntentText(contextSentence);
  const targetEntry = targetTaskKey ? catalog.find((entry) => entry?.taskKey === targetTaskKey) : null;

  for (const entry of catalog) {
    if (!entry || typeof entry.ja !== 'string' || !entry.ja.trim()) continue;
    if (contextTaskKey && entry.taskKey === contextTaskKey) continue;
    if (normContext && normalizeIntentText(entry.ja) === normContext) continue;

    // Prefer a different sentence teaching the exact same lexeme/note or term+reading.
    const sameNote = targetEntry?.noteGuid && entry.noteGuid === targetEntry.noteGuid;
    const sameTerm =
      (normLemma && normalizeIntentText(entry.term) === normLemma) ||
      (normSurface && normalizeIntentText(entry.term) === normSurface);
    const readingCompatible =
      !normReading || !entry.reading || normalizeIntentText(entry.reading) === normReading;

    if (sameNote || (sameTerm && readingCompatible)) {
      return {
        taskKey: entry.taskKey,
        ja: entry.ja,
        en: entry.en ?? '',
        term: entry.term ?? '',
        reading: entry.reading ?? '',
      };
    }
  }
  return null;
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

  const existingRequest =
    (idempotencyKey && intentProjection?.cardRequests?.[idempotencyKey]?.status === 'requested'
      ? intentProjection.cardRequests[idempotencyKey]
      : null) ??
    Object.values(intentProjection?.cardRequests ?? {}).find(
      (req) =>
        req?.status === 'requested' &&
        normalizeIntentText(req.surface) === normSurface &&
        (!normReading || !req.reading || normalizeIntentText(req.reading) === normReading),
    ) ??
    null;

  const draftList = Array.isArray(drafts)
    ? drafts
    : drafts && typeof drafts === 'object'
      ? Object.values(drafts)
      : [];
  const existingDraft =
    draftList.find(
      (d) =>
        d &&
        d.disposition !== 'discard' &&
        ((targetTaskKey && d.taskKey === targetTaskKey) ||
          (normSurface &&
            normalizeIntentText(d.word ?? d.term ?? d.surface ?? '') === normSurface &&
            (!normReading || !d.reading || normalizeIntentText(d.reading) === normReading))),
    ) ?? null;

  const canStudyNext = inLibrary && !fsrsAdmitted && effectiveState !== 'pinned';
  const canUnpin = inLibrary && !fsrsAdmitted && effectiveState === 'pinned';
  const canSkip = inLibrary && !fsrsAdmitted && effectiveState !== 'skipped';
  const canUnskip = inLibrary && !fsrsAdmitted && effectiveState === 'skipped';
  const canPracticeOnce = Boolean(normSurface || targetTaskKey);
  const canMakeCard = Boolean(!inLibrary && normSurface && !existingRequest && !existingDraft);

  let canUndo = false;
  let undoTargetCmdId = null;
  let durability = null;

  if (inLibrary && !fsrsAdmitted && rawTaskState?.cmdId && ['pinned', 'skipped'].includes(rawTaskState.state)) {
    canUndo = true;
    undoTargetCmdId = rawTaskState.cmdId;
    durability = rawTaskState.durability ?? 'pending';
  } else if (!inLibrary && existingRequest?.cmdId) {
    canUndo = true;
    undoTargetCmdId = existingRequest.cmdId;
    durability = existingRequest.durability ?? 'pending';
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
 * Deduplicates repeat taps of the same word inside the same passage
 * `(contextTaskKey || sentenceHash, normalizedSurface, normalizedReading)` into ONE context row.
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
    const contextEntry = contextTaskKey ? catalogByKey.get(contextTaskKey) : null;
    const contextSentence =
      normalizeIntentText(cap.source?.context ?? '') ||
      normalizeIntentText(contextEntry?.ja ?? '');
    const sentHash = sentenceContextHash(contextSentence);

    const targetTaskKey = cap.targetTaskKey ?? null;
    const targetEntry = targetTaskKey ? catalogByKey.get(targetTaskKey) : null;
    const lemma = normalizeIntentText(cap.lemma ?? targetEntry?.term ?? surface) || surface;
    const resolvedDict =
      !cap.reading && !targetEntry?.reading && typeof dictionary?.resolve === 'function'
        ? dictionary.resolve({ surface, lemma })
        : null;
    const reading = normalizeIntentText(cap.reading ?? targetEntry?.reading ?? resolvedDict?.reading ?? '');

    const dedupeKey = JSON.stringify([contextTaskKey || sentHash || '', surface, reading]);
    const ts = Number.isFinite(cap.ts) ? cap.ts : 0;
    const signal = cap.kind || 'lookup';

    const existing = groups.get(dedupeKey);
    if (!existing) {
      groups.set(dedupeKey, {
        id: cap.id ?? dedupeKey,
        dedupeKey,
        timestamp: ts,
        firstTimestamp: ts,
        date: isoDateUtc(ts),
        surface,
        lemma,
        reading,
        signal,
        signalTs: ts,
        contextTaskKey,
        sentenceHash: sentHash || null,
        contextSentence,
        targetTaskKey,
        count: 1,
        captureIds: cap.id ? [cap.id] : [],
      });
    } else {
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
    const eligibility = wordActionEligibility({
      targetTaskKey: row.targetTaskKey,
      surface: row.surface,
      lemma: row.lemma,
      reading: row.reading,
      contextTaskKey: row.contextTaskKey,
      sentenceHash: row.sentenceHash,
      contextSentence: row.contextSentence,
      intentProjection,
      fsrsProjection,
      drafts,
      catalog,
    });
    const transferSentence = findTransferSentence({
      targetTaskKey: row.targetTaskKey,
      surface: row.surface,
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
      targetTaskKey: row.targetTaskKey,
      status: eligibility.status,
      eligibility,
      count: row.count,
      canPracticeOnce: eligibility.canPracticeOnce,
      transferSentence,
      captureIds: row.captureIds,
    });
  }

  rows.sort((a, b) => b.timestamp - a.timestamp || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return deepFreeze(rows);
}

/**
 * One-time selectable Historical Out-of-Library Captures Preview.
 * Identifies historical out-of-library capture events (`targetTaskKey == null`, not in catalog,
 * 0 existing factory requests), deduplicated by distinct normalized surface (e.g., 73 captures -> 65 distinct surfaces).
 */
export function projectHistoricalCapturePreview({
  captures = [],
  existingRequests = [],
  intentProjection = null,
  catalog = [],
  dismissed = false,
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

  const knownSurfaces = new Set();
  for (const cap of Array.isArray(captures) ? captures : []) {
    if (cap?.kind === 'known' && typeof cap.surface === 'string') {
      const s = normalizeIntentText(cap.surface);
      if (s) knownSurfaces.add(s);
    }
  }

  const requestedSurfaces = new Set();
  const requestedCaptureIds = new Set();
  for (const req of Array.isArray(existingRequests) ? existingRequests : []) {
    if (!req || typeof req !== 'object') continue;
    if (typeof req.surface === 'string') requestedSurfaces.add(normalizeIntentText(req.surface));
    if (typeof req.lemma === 'string') requestedSurfaces.add(normalizeIntentText(req.lemma));
    if (typeof req.captureEventId === 'string') requestedCaptureIds.add(req.captureEventId);
  }
  for (const req of Object.values(intentProjection?.cardRequests ?? {})) {
    if (req?.status === 'requested' && typeof req.surface === 'string') {
      requestedSurfaces.add(normalizeIntentText(req.surface));
    }
  }

  const bySurface = new Map();
  let totalOutOfLibraryCaptures = 0;

  for (const cap of Array.isArray(captures) ? captures : []) {
    if (!cap || typeof cap !== 'object') continue;
    // Only explicit unknown/unsure epistemic captures qualify as historical out-of-library card candidates.
    // Bare 'lookup', 'known', and 'correction' events are never auto-suggested for card creation.
    if (cap.kind !== 'unknown' && cap.kind !== 'unsure') continue;
    if (cap.targetTaskKey != null) continue;
    if (cap.id && requestedCaptureIds.has(cap.id)) continue;

    const surface = normalizeIntentText(cap.surface);
    const lemma = normalizeIntentText(cap.lemma ?? '');
    if (!surface) continue;
    if (catalogTerms.has(surface) || (lemma && catalogTerms.has(lemma))) continue;
    if (knownSurfaces.has(surface) || (lemma && knownSurfaces.has(lemma))) continue;
    if (requestedSurfaces.has(surface) || (lemma && requestedSurfaces.has(lemma))) continue;

    totalOutOfLibraryCaptures += 1;
    const ts = Number.isFinite(cap.ts) ? cap.ts : 0;
    const contextSentence = normalizeIntentText(cap.source?.context ?? '');
    const existing = bySurface.get(surface);
    if (!existing) {
      bySurface.set(surface, {
        surface,
        lemma: lemma || surface,
        reading: normalizeIntentText(cap.reading ?? ''),
        count: 1,
        latestTimestamp: ts,
        latestDate: isoDateUtc(ts),
        latestSignal: cap.kind,
        contextTaskKey: cap.contextTaskKey ?? null,
        contextSentence,
        captureIds: cap.id ? [cap.id] : [],
        selected: false,
      });
    } else {
      existing.count += 1;
      if (cap.id && !existing.captureIds.includes(cap.id)) existing.captureIds.push(cap.id);
      if (ts >= existing.latestTimestamp) {
        existing.latestTimestamp = ts;
        existing.latestDate = isoDateUtc(ts);
        if (cap.kind) existing.latestSignal = cap.kind;
        if (contextSentence) existing.contextSentence = contextSentence;
        if (cap.contextTaskKey) existing.contextTaskKey = cap.contextTaskKey;
      }
      if (!existing.reading && cap.reading) existing.reading = normalizeIntentText(cap.reading);
    }
  }

  const items = [...bySurface.values()].sort(
    (a, b) => b.latestTimestamp - a.latestTimestamp || (a.surface < b.surface ? -1 : a.surface > b.surface ? 1 : 0),
  );

  return deepFreeze({
    totalCaptures: totalOutOfLibraryCaptures,
    distinctSurfaces: items.length,
    dismissed: false,
    items,
  });
}
