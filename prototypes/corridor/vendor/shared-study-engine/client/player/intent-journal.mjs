/** Separate versioned synced Intent Journal (nsrs-intent-journal/v1).
 *
 * Carried alongside sync under capability 'intent-journal-v1' WITHOUT modifying
 * EventStoreV4, v4 wire events, or the frozen FSRS reducerSha256.
 *
 * Conflict & satisfaction laws:
 * - Study next (`queue-pin`) is a non-exclusive ordering hint; eligibility is
 *   dynamically re-checked against FSRS admission (`tasks[taskKey]?.card == null`).
 * - Pin satisfaction derives strictly from core FSRS admission (`tasks[taskKey]?.card != null`
 *   or `introductions[taskKey] != null`). FSRS state ALWAYS wins over unseen-queue Skip or Undo.
 * - Per-task unseen state (`default | pinned | skipped`) resolves LWW by `(serverSeq, cmdId)`,
 *   with deterministic local pending fallback `(createdAt, cmdId)` before sync.
 * - `undo(targetCmdId)` is strictly guarded compare-and-clear: clears ONLY if the active
 *   state/request was set by `targetCmdId` AND FSRS has not already admitted the card.
 * - Never repurposes legacy FSRS `known` (which sets `suspended`).
 * - Mixed-version peers preserve unknown intent entries and future payloads opaquely.
 */
import { canonicalStringify, sha256 } from '../schema/event.mjs';

export const INTENT_JOURNAL_FORMAT = 'nsrs-intent-journal/v1';
export const INTENT_JOURNAL_CAPABILITY = 'intent-journal-v1';
export const INTENT_TYPES = Object.freeze([
  'queue-pin',
  'queue-unpin',
  'new-skip',
  'new-unskip',
  'card-request',
  'draft-confirm',
  'undo',
]);
export const DRAFT_DISPOSITIONS = Object.freeze([
  'save',
  'add-to-study',
  'save-and-study-next',
  'discard',
]);

const KNOWN_TYPE_SET = new Set(INTENT_TYPES);
const DISPOSITION_SET = new Set(DRAFT_DISPOSITIONS);
const NONEMPTY_STRING = (v) => typeof v === 'string' && v.trim().length > 0;
const SAFE_NONNEG_INT = (v) => Number.isSafeInteger(v) && v >= 0;
const SAFE_POS_INT = (v) => Number.isSafeInteger(v) && v >= 1;

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

export function normalizeIntentText(text) {
  return typeof text === 'string' ? text.normalize('NFKC').trim() : '';
}

export function sentenceContextHash(sentence) {
  const normalized = normalizeIntentText(sentence);
  return normalized ? sha256(normalized) : '';
}

/** Deterministic idempotent request key from normalized (surface, reading, contextTaskKey|sentenceHash). */
export function cardRequestIdempotencyKey({
  surface = '',
  reading = '',
  contextTaskKey = null,
  sentenceHash = null,
  contextSentence = null,
} = {}) {
  const s = normalizeIntentText(surface);
  const r = normalizeIntentText(reading);
  const ctx =
    NONEMPTY_STRING(contextTaskKey)
      ? `task:${contextTaskKey.trim()}`
      : NONEMPTY_STRING(sentenceHash)
        ? `sent:${sentenceHash.trim()}`
        : NONEMPTY_STRING(contextSentence)
          ? `sent:${sentenceContextHash(contextSentence)}`
          : 'none';
  return sha256(canonicalStringify([s, r, ctx]));
}

export function intentEntryBodyHash(entry) {
  const { durability: _durability, serverSeq: _serverSeq, ...body } = entry;
  return sha256(canonicalStringify(body));
}

/** Preserve unknown entries/fields opaquely without stripping or mutating. */
export function preserveOpaqueIntentEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new TypeError('intent-entry-object-required');
  }
  return structuredClone(entry);
}

export function validateIntentEntry(entry, { allowOpaqueUnknown = true } = {}) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return { ok: false, opaque: false, reason: 'invalid-entry-object' };
  }
  if (!NONEMPTY_STRING(entry.cmdId) || entry.cmdId.length > 256) {
    return { ok: false, opaque: false, reason: 'invalid-cmd-id' };
  }
  // Preserve unknown future format envelopes opaquely BEFORE enforcing v1-only field rules
  // (future formats may extend durability/serverSeq/data schemas).
  const format = entry.format ?? INTENT_JOURNAL_FORMAT;
  if (format !== INTENT_JOURNAL_FORMAT) {
    return allowOpaqueUnknown
      ? { ok: true, opaque: true, reason: null }
      : { ok: false, opaque: true, reason: 'unsupported-intent-version-or-type' };
  }
  if (!NONEMPTY_STRING(entry.installId) || entry.installId.length > 128) {
    return { ok: false, opaque: false, reason: 'invalid-install-id' };
  }
  if (!NONEMPTY_STRING(entry.learner) || entry.learner.length > 128) {
    return { ok: false, opaque: false, reason: 'invalid-learner' };
  }
  if (!NONEMPTY_STRING(entry.type) || entry.type.length > 128) {
    return { ok: false, opaque: false, reason: 'invalid-type' };
  }
  if (!SAFE_NONNEG_INT(entry.createdAt)) {
    return { ok: false, opaque: false, reason: 'invalid-created-at' };
  }
  if (entry.durability !== 'pending' && entry.durability !== 'durable') {
    return { ok: false, opaque: false, reason: 'invalid-durability' };
  }
  if (entry.durability === 'pending' && entry.serverSeq !== null && entry.serverSeq !== undefined) {
    return { ok: false, opaque: false, reason: 'pending-entry-must-not-have-server-seq' };
  }
  if (entry.durability === 'durable' && !SAFE_POS_INT(entry.serverSeq)) {
    return { ok: false, opaque: false, reason: 'durable-entry-requires-server-seq' };
  }

  if (!KNOWN_TYPE_SET.has(entry.type)) {
    return allowOpaqueUnknown
      ? { ok: true, opaque: true, reason: null }
      : { ok: false, opaque: true, reason: 'unsupported-intent-version-or-type' };
  }

  const data = entry.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, opaque: false, reason: 'invalid-intent-data' };
  }
  if (['queue-pin', 'queue-unpin', 'new-skip', 'new-unskip'].includes(entry.type)) {
    if (!NONEMPTY_STRING(data.taskKey)) {
      return { ok: false, opaque: false, reason: 'intent-task-key-required' };
    }
  } else if (entry.type === 'card-request') {
    if (!NONEMPTY_STRING(data.surface)) {
      return { ok: false, opaque: false, reason: 'card-request-surface-required' };
    }
  } else if (entry.type === 'draft-confirm') {
    if (!NONEMPTY_STRING(data.draftId) || !DISPOSITION_SET.has(data.disposition)) {
      return { ok: false, opaque: false, reason: 'invalid-draft-confirm' };
    }
  } else if (entry.type === 'undo') {
    if (!NONEMPTY_STRING(data.targetCmdId)) {
      return { ok: false, opaque: false, reason: 'undo-target-cmd-id-required' };
    }
  }
  return { ok: true, opaque: false, reason: null };
}

export function createIntentEntry({
  cmdId,
  installId,
  learner,
  type,
  data,
  createdAt,
  durability = 'pending',
  serverSeq = null,
  format = INTENT_JOURNAL_FORMAT,
  extra = null,
} = {}) {
  const normalizedData =
    type === 'card-request' && data && typeof data === 'object'
      ? {
          ...structuredClone(data),
          surface: normalizeIntentText(data.surface),
          reading: normalizeIntentText(data.reading ?? ''),
          idempotencyKey:
            NONEMPTY_STRING(data.idempotencyKey)
              ? data.idempotencyKey.trim()
              : cardRequestIdempotencyKey(data),
        }
      : structuredClone(data);

  const entry = {
    ...(extra && typeof extra === 'object' && !Array.isArray(extra) ? structuredClone(extra) : {}),
    format,
    cmdId,
    installId,
    learner,
    type,
    data: normalizedData,
    createdAt,
    durability,
    serverSeq: durability === 'durable' ? serverSeq : null,
  };
  const checked = validateIntentEntry(entry, { allowOpaqueUnknown: true });
  if (!checked.ok) {
    throw new Error(`invalid-intent-entry:${checked.reason}`);
  }
  return deepFreeze(entry);
}

/**
 * Pure server-side acceptance helper (also shared with offline tests & Worker DO logic).
 * Assigns monotonically increasing per-learner serverSeq idempotently by cmdId and
 * preserves unknown future payloads opaquely.
 */
export function acceptIntentEntries(existingDurableEntries, incomingEntries, { learner, installId = null } = {}) {
  const rows = (Array.isArray(existingDurableEntries) ? existingDurableEntries : []).map(preserveOpaqueIntentEntry);
  const byCmdId = new Map();
  let headServerSeq = 0;
  for (const row of rows) {
    byCmdId.set(row.cmdId, { row, hash: intentEntryBodyHash(row) });
    if (SAFE_POS_INT(row.serverSeq) && row.serverSeq > headServerSeq) headServerSeq = row.serverSeq;
  }

  const acks = [];
  const accepted = [];
  for (const raw of Array.isArray(incomingEntries) ? incomingEntries : []) {
    const entry = preserveOpaqueIntentEntry(raw);
    const checked = validateIntentEntry(entry, { allowOpaqueUnknown: true });
    if (!checked.ok) {
      throw Object.assign(new Error(checked.reason), { code: checked.reason, status: 400 });
    }
    if (learner && entry.learner !== learner) {
      throw Object.assign(new Error('scope-mismatch'), { code: 'scope-mismatch', status: 409 });
    }
    if (installId && entry.installId !== installId) {
      throw Object.assign(new Error('scope-mismatch'), { code: 'scope-mismatch', status: 409 });
    }
    const bodyHash = intentEntryBodyHash(entry);
    const existing = byCmdId.get(entry.cmdId);
    if (existing) {
      if (existing.hash !== bodyHash) {
        throw Object.assign(new Error('intent-id-body-conflict'), {
          code: 'intent-id-body-conflict',
          status: 409,
        });
      }
      acks.push({
        cmdId: existing.row.cmdId,
        serverSeq: existing.row.serverSeq,
        durability: 'durable',
        bodyHash,
      });
      continue;
    }
    headServerSeq += 1;
    const { durability: _ignoredDurability, serverSeq: _ignoredServerSeq, ...entryBody } = entry;
    const durableEntry = {
      ...entryBody,
      ...(learner ? { learner } : {}),
      ...(installId ? { installId } : {}),
      durability: 'durable',
      serverSeq: headServerSeq,
    };
    byCmdId.set(durableEntry.cmdId, { row: durableEntry, hash: bodyHash });
    rows.push(durableEntry);
    accepted.push(durableEntry);
    acks.push({
      cmdId: durableEntry.cmdId,
      serverSeq: headServerSeq,
      durability: 'durable',
      bodyHash,
    });
  }

  return deepFreeze({
    entries: rows,
    accepted,
    acks,
    headServerSeq,
  });
}

/** Check whether core FSRS has already admitted (introduced / scheduled) this task. */
export function isFsrsTaskAdmitted(taskKey, fsrsProjection) {
  if (!NONEMPTY_STRING(taskKey) || !fsrsProjection || typeof fsrsProjection !== 'object') return false;
  const task = fsrsProjection.tasks?.[taskKey];
  if (task && task.card != null) return true;
  if (fsrsProjection.introductions && fsrsProjection.introductions[taskKey] != null) return true;
  return false;
}

function compareJournalEntries(a, b) {
  const aDurable = a.durability === 'durable' && SAFE_POS_INT(a.serverSeq);
  const bDurable = b.durability === 'durable' && SAFE_POS_INT(b.serverSeq);
  if (aDurable !== bDurable) return aDurable ? -1 : 1;
  if (aDurable && bDurable) {
    if (a.serverSeq !== b.serverSeq) return a.serverSeq - b.serverSeq;
    return a.cmdId < b.cmdId ? -1 : a.cmdId > b.cmdId ? 1 : 0;
  }
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  return a.cmdId < b.cmdId ? -1 : a.cmdId > b.cmdId ? 1 : 0;
}

const DEFAULT_TASK_STATE = Object.freeze({
  state: 'default',
  cmdId: null,
  serverSeq: null,
  durability: null,
  createdAt: null,
  source: null,
  satisfiedByFsrs: false,
});

/**
 * Deterministic projection of the synced Intent Journal alongside an FSRS projection.
 * - Deduplicates by cmdId (durable copy replaces pending copy).
 * - Resolves unseen per-task state LWW by (serverSeq, cmdId), pending fallback (createdAt, cmdId).
 * - Pin satisfaction derives strictly from core FSRS admission; FSRS ALWAYS wins over Skip/Undo.
 * - Undo is guarded compare-and-clear.
 * - Preserves unknown entries opaquely in `opaqueEntries`.
 */
export function projectIntentJournal(entries = [], fsrsProjection = null) {
  const byCmd = new Map();
  for (const raw of Array.isArray(entries) ? entries : []) {
    if (!raw || typeof raw !== 'object' || !NONEMPTY_STRING(raw.cmdId)) continue;
    const prev = byCmd.get(raw.cmdId);
    if (!prev) {
      byCmd.set(raw.cmdId, preserveOpaqueIntentEntry(raw));
      continue;
    }
    const prevDurable = prev.durability === 'durable' && SAFE_POS_INT(prev.serverSeq);
    const nextDurable = raw.durability === 'durable' && SAFE_POS_INT(raw.serverSeq);
    if (!prevDurable && nextDurable) {
      byCmd.set(raw.cmdId, preserveOpaqueIntentEntry(raw));
    }
  }

  const ordered = [...byCmd.values()].sort(compareJournalEntries);
  const taskStates = Object.create(null);
  const previousTaskStateByCmd = new Map();
  const cmdTargetTask = new Map();
  const cardRequests = Object.create(null);
  const cmdTargetRequest = new Map();
  const drafts = Object.create(null);
  const previousDraftByCmd = new Map();
  const cmdTargetDraft = new Map();
  const undoneCmdIds = new Set();
  const opaqueEntries = [];
  let headServerSeq = 0;
  let pendingCount = 0;

  const getTaskState = (taskKey) => taskStates[taskKey] ?? { ...DEFAULT_TASK_STATE };

  for (const entry of ordered) {
    if (SAFE_POS_INT(entry.serverSeq)) {
      if (entry.serverSeq > headServerSeq) headServerSeq = entry.serverSeq;
    }
    if (entry.durability === 'pending') {
      pendingCount += 1;
    }

    const checked = validateIntentEntry(entry, { allowOpaqueUnknown: true });
    if (!checked.ok) continue;
    if (checked.opaque) {
      opaqueEntries.push(entry);
      continue;
    }

    const { cmdId, type, data, createdAt, durability, serverSeq, installId } = entry;

    if (type === 'queue-pin') {
      const { taskKey } = data;
      const prior = getTaskState(taskKey);
      if (isFsrsTaskAdmitted(taskKey, fsrsProjection)) {
        taskStates[taskKey] = {
          ...prior,
          state: 'default',
          satisfiedByFsrs: true,
        };
        continue;
      }
      previousTaskStateByCmd.set(cmdId, { ...prior });
      cmdTargetTask.set(cmdId, taskKey);
      taskStates[taskKey] = {
        state: 'pinned',
        cmdId,
        serverSeq: durability === 'durable' ? serverSeq : null,
        durability,
        createdAt,
        source: 'queue-pin',
        satisfiedByFsrs: false,
      };
    } else if (type === 'queue-unpin') {
      const { taskKey } = data;
      const prior = getTaskState(taskKey);
      if (isFsrsTaskAdmitted(taskKey, fsrsProjection)) continue;
      previousTaskStateByCmd.set(cmdId, { ...prior });
      cmdTargetTask.set(cmdId, taskKey);
      if (prior.state === 'pinned') {
        taskStates[taskKey] = {
          state: 'default',
          cmdId,
          serverSeq: durability === 'durable' ? serverSeq : null,
          durability,
          createdAt,
          source: 'queue-unpin',
          satisfiedByFsrs: false,
        };
      }
    } else if (type === 'new-skip') {
      const { taskKey } = data;
      if (isFsrsTaskAdmitted(taskKey, fsrsProjection)) {
        // Core FSRS admission ALWAYS wins over unseen-queue Skip.
        continue;
      }
      const prior = getTaskState(taskKey);
      previousTaskStateByCmd.set(cmdId, { ...prior });
      cmdTargetTask.set(cmdId, taskKey);
      taskStates[taskKey] = {
        state: 'skipped',
        cmdId,
        serverSeq: durability === 'durable' ? serverSeq : null,
        durability,
        createdAt,
        source: 'new-skip',
        satisfiedByFsrs: false,
      };
    } else if (type === 'new-unskip') {
      const { taskKey } = data;
      if (isFsrsTaskAdmitted(taskKey, fsrsProjection)) continue;
      const prior = getTaskState(taskKey);
      previousTaskStateByCmd.set(cmdId, { ...prior });
      cmdTargetTask.set(cmdId, taskKey);
      if (prior.state === 'skipped') {
        taskStates[taskKey] = {
          state: 'default',
          cmdId,
          serverSeq: durability === 'durable' ? serverSeq : null,
          durability,
          createdAt,
          source: 'new-unskip',
          satisfiedByFsrs: false,
        };
      }
    } else if (type === 'card-request') {
      const idempotencyKey = NONEMPTY_STRING(data.idempotencyKey)
        ? data.idempotencyKey.trim()
        : cardRequestIdempotencyKey(data);
      const existing = cardRequests[idempotencyKey];
      if (!existing || existing.status === 'cancelled') {
        cardRequests[idempotencyKey] = {
          idempotencyKey,
          cmdId,
          serverSeq: durability === 'durable' ? serverSeq : null,
          durability,
          createdAt,
          installId,
          surface: normalizeIntentText(data.surface),
          reading: normalizeIntentText(data.reading ?? ''),
          contextTaskKey: data.contextTaskKey ?? null,
          sentenceHash: data.sentenceHash ?? (data.contextSentence ? sentenceContextHash(data.contextSentence) : null),
          contextSentence: data.contextSentence ?? null,
          status: 'requested',
          duplicateCmdIds: existing?.duplicateCmdIds ? [...existing.duplicateCmdIds] : [],
        };
        cmdTargetRequest.set(cmdId, idempotencyKey);
      } else {
        existing.duplicateCmdIds = [...existing.duplicateCmdIds, cmdId];
      }
    } else if (type === 'draft-confirm') {
      const { draftId, disposition, taskKey = null, contentHash = null } = data;
      const priorDraft = drafts[draftId] ? { ...drafts[draftId] } : null;
      previousDraftByCmd.set(cmdId, priorDraft);
      cmdTargetDraft.set(cmdId, draftId);
      drafts[draftId] = {
        draftId,
        disposition,
        taskKey,
        contentHash,
        cmdId,
        serverSeq: durability === 'durable' ? serverSeq : null,
        durability,
        createdAt,
      };
      if (NONEMPTY_STRING(taskKey) && !isFsrsTaskAdmitted(taskKey, fsrsProjection)) {
        const priorTask = getTaskState(taskKey);
        previousTaskStateByCmd.set(cmdId, { ...priorTask });
        cmdTargetTask.set(cmdId, taskKey);
        if (disposition === 'save-and-study-next') {
          taskStates[taskKey] = {
            state: 'pinned',
            cmdId,
            serverSeq: durability === 'durable' ? serverSeq : null,
            durability,
            createdAt,
            source: 'draft-confirm',
            satisfiedByFsrs: false,
          };
        } else if (disposition === 'add-to-study') {
          taskStates[taskKey] = {
            state: 'default',
            cmdId,
            serverSeq: durability === 'durable' ? serverSeq : null,
            durability,
            createdAt,
            source: 'draft-confirm',
            satisfiedByFsrs: false,
          };
        } else if (disposition === 'save' || disposition === 'discard') {
          taskStates[taskKey] = {
            state: disposition === 'save' ? 'draft-saved' : 'draft-discarded',
            cmdId,
            serverSeq: durability === 'durable' ? serverSeq : null,
            durability,
            createdAt,
            source: 'draft-confirm',
            satisfiedByFsrs: false,
          };
        }
      }
    } else if (type === 'undo') {
      const targetCmdId = data.targetCmdId;
      let applied = false;
      const targetTaskKey = cmdTargetTask.get(targetCmdId);
      if (targetTaskKey) {
        // Guarded compare-and-clear: ONLY clear to 'default' if FSRS has NOT admitted this card
        // AND the active task state was set by targetCmdId. NEVER resurrect a superseded skip/pin.
        if (!isFsrsTaskAdmitted(targetTaskKey, fsrsProjection) && taskStates[targetTaskKey]?.cmdId === targetCmdId) {
          taskStates[targetTaskKey] = { ...DEFAULT_TASK_STATE };
          applied = true;
        }
      }
      const targetDraftId = cmdTargetDraft.get(targetCmdId);
      if (targetDraftId) {
        const activeDraft = drafts[targetDraftId];
        const blockedByFsrs = activeDraft?.taskKey && isFsrsTaskAdmitted(activeDraft.taskKey, fsrsProjection);
        if (!blockedByFsrs && activeDraft?.cmdId === targetCmdId) {
          delete drafts[targetDraftId];
          applied = true;
        }
      }
      const targetReqKey = cmdTargetRequest.get(targetCmdId);
      if (targetReqKey && cardRequests[targetReqKey]?.cmdId === targetCmdId && cardRequests[targetReqKey].status === 'requested') {
        cardRequests[targetReqKey] = { ...cardRequests[targetReqKey], status: 'cancelled' };
        applied = true;
      }
      if (applied) undoneCmdIds.add(targetCmdId);
    }
  }

  // Final FSRS admission pass: pin satisfaction derives strictly from core FSRS admission.
  const pinnedList = [];
  const skippedTaskKeys = [];
  const excludedTaskKeys = [];
  for (const [taskKey, state] of Object.entries(taskStates)) {
    if (isFsrsTaskAdmitted(taskKey, fsrsProjection)) {
      taskStates[taskKey] = {
        ...state,
        state: 'default',
        satisfiedByFsrs: true,
      };
      continue;
    }
    if (state.state === 'pinned') {
      pinnedList.push({ taskKey, ...state });
    } else if (state.state === 'skipped') {
      skippedTaskKeys.push(taskKey);
      excludedTaskKeys.push(taskKey);
    } else if (state.state === 'draft-saved' || state.state === 'draft-discarded') {
      excludedTaskKeys.push(taskKey);
    }
  }

  // Tier 1 pinned unseen tasks ordered FIFO by accepted serverSeq (pending after durable).
  pinnedList.sort((a, b) => {
    const aSeq = SAFE_POS_INT(a.serverSeq);
    const bSeq = SAFE_POS_INT(b.serverSeq);
    if (aSeq !== bSeq) return aSeq ? -1 : 1;
    if (aSeq && bSeq && a.serverSeq !== b.serverSeq) return a.serverSeq - b.serverSeq;
    if (a.createdAt !== b.createdAt) return (a.createdAt ?? 0) - (b.createdAt ?? 0);
    return (a.cmdId ?? '') < (b.cmdId ?? '') ? -1 : (a.cmdId ?? '') > (b.cmdId ?? '') ? 1 : 0;
  });

  return deepFreeze({
    format: INTENT_JOURNAL_FORMAT,
    capability: INTENT_JOURNAL_CAPABILITY,
    taskStates,
    pinnedTaskKeys: pinnedList.map((row) => row.taskKey),
    skippedTaskKeys: skippedTaskKeys.sort(),
    excludedTaskKeys: excludedTaskKeys.sort(),
    cardRequests,
    drafts,
    undoneCmdIds: [...undoneCmdIds].sort(),
    opaqueEntries,
    headServerSeq,
    pendingCount,
    entryCount: ordered.length,
  });
}

/**
 * Exact New-Card Queue Tiers:
 * - Tier 1: Pinned unseen tasks (`Study next` + confirmed `Save & study next`), FIFO by accepted serverSeq.
 * - Tier 2: Regular pool (`Add to study` + ordinary deck order).
 * - Excluded: `Save`-only / `Discard` drafts + `Skip` unseen cards.
 * Note: Pinned cards consume a daily new-card slot ONLY at actual introduction in core FSRS.
 */
export function orderNewCardQueue(candidates = [], intentProjection = null, fsrsProjection = null) {
  const pinnedOrder = new Map(
    (intentProjection?.pinnedTaskKeys ?? []).map((taskKey, index) => [taskKey, index]),
  );
  const excludedSet = new Set(intentProjection?.excludedTaskKeys ?? []);

  const tier1 = [];
  const tier2 = [];
  const excluded = [];

  for (const item of Array.isArray(candidates) ? candidates : []) {
    const taskKey = typeof item === 'string' ? item : item?.taskKey;
    if (!NONEMPTY_STRING(taskKey)) continue;
    if (isFsrsTaskAdmitted(taskKey, fsrsProjection)) continue;
    if (excludedSet.has(taskKey)) {
      excluded.push(item);
    } else if (pinnedOrder.has(taskKey)) {
      tier1.push(item);
    } else {
      tier2.push(item);
    }
  }

  tier1.sort((a, b) => {
    const ka = typeof a === 'string' ? a : a.taskKey;
    const kb = typeof b === 'string' ? b : b.taskKey;
    return (pinnedOrder.get(ka) ?? Infinity) - (pinnedOrder.get(kb) ?? Infinity);
  });

  return deepFreeze({
    tier1,
    tier2,
    excluded,
    ordered: [...tier1, ...tier2],
  });
}

/**
 * Lightweight capability-gated HTTP client for `/v1/intents`.
 * Keeps existing v4 `/v1/events` completely untouched for v4-only peers.
 */
export function createIntentSyncClient({
  origin,
  scope,
  getCredential,
  compatibilityHeaders = {},
  fetch: request = globalThis.fetch,
} = {}) {
  const baseHeaders = async (hasBody) => {
    const credential = await getCredential();
    return {
      ...compatibilityHeaders,
      Authorization: 'Bearer ' + credential,
      'X-NSRS-Capabilities': INTENT_JOURNAL_CAPABILITY,
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    };
  };

  return Object.freeze({
    capability: INTENT_JOURNAL_CAPABILITY,
    async pull({ after = 0, limit = 500 } = {}) {
      const response = await request(
        `${origin}/v1/intents?after=${after}&limit=${limit}`,
        {
          method: 'GET',
          headers: await baseHeaders(false),
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error',
        },
      );
      if (response.status === 404 || response.status === 501) {
        return { supported: false, entries: [], headServerSeq: after };
      }
      if (!response.ok) throw new Error(`intent-sync-pull-failed:${response.status}`);
      const payload = await response.json();
      const entries = Array.isArray(payload.entries) ? payload.entries : [];
      const headServerSeq = payload.headServerSeq ?? after;
      const lastReturnedSeq = entries.reduce((max, e) => (SAFE_POS_INT(e?.serverSeq) && e.serverSeq > max ? e.serverSeq : max), after);
      return {
        supported: true,
        entries,
        headServerSeq,
        hasMore: payload.hasMore === true || (entries.length > 0 && lastReturnedSeq < headServerSeq),
      };
    },
    async push(entries) {
      if (!Array.isArray(entries) || entries.length === 0) {
        return { supported: true, acks: [], headServerSeq: 0 };
      }
      const response = await request(`${origin}/v1/intents`, {
        method: 'POST',
        headers: await baseHeaders(true),
        body: JSON.stringify({
          format: INTENT_JOURNAL_FORMAT,
          capability: INTENT_JOURNAL_CAPABILITY,
          scope,
          entries,
        }),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
      });
      if (response.status === 404 || response.status === 501) {
        return { supported: false, acks: [], headServerSeq: 0 };
      }
      if (!response.ok) throw new Error(`intent-sync-push-failed:${response.status}`);
      const payload = await response.json();
      return {
        supported: true,
        acks: Array.isArray(payload.acks) ? payload.acks : [],
        headServerSeq: payload.headServerSeq ?? 0,
      };
    },
  });
}

/**
 * Durable local Intent Journal controller shared across Mac, iPhone PWA, and Bunki.
 *
 * - Persists entries, `lastPulledSeq`, local drafts, and one-time historical preview
 *   dismissal in dedicated learner-scoped storage OUTSIDE `appearance.mjs`.
 * - Strictly separates `lastPulledSeq` (updated ONLY from `GET /v1/intents` pages)
 *   from push-ack `serverSeq`, so pushing a local command NEVER skips unread commands
 *   from another device on partial pages.
 * - Never swallows storage persistence errors silently: records `lastPersistError`
 *   and rethrows so callers/tests detect broken storage immediately.
 */
export function createLocalIntentJournal({
  storage = null,
  storageKey = null,
  learner,
  installId,
  syncClient = null,
  syncIntents = null,
  getFsrsProjection = () => null,
  now = Date.now,
  initialEntries = null,
  initialDrafts = null,
  onEntry = null,
} = {}) {
  if (!NONEMPTY_STRING(learner)) throw new TypeError('intent-journal-learner-required');
  if (!NONEMPTY_STRING(installId)) throw new TypeError('intent-journal-install-required');

  const key = NONEMPTY_STRING(storageKey) ? storageKey : `nihongo.intent-journal.v1:${learner}`;
  let entries = [];
  let lastPulledSeq = 0;
  let drafts = [];
  let historicalPreviewDismissed = false;
  let seqLocal = 0;
  let lastPersistError = null;
  const listeners = new Set();

  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(); } catch { /* observer isolation */ }
    }
  };

  // Load persisted state cleanly (supports both v1 structured envelope and legacy array snapshot).
  if (storage && typeof storage.getItem === 'function') {
    const raw = storage.getItem(key);
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        entries = parsed.filter((e) => e && typeof e === 'object' && NONEMPTY_STRING(e.cmdId)).map(preserveOpaqueIntentEntry);
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.entries)) {
          entries = parsed.entries.filter((e) => e && typeof e === 'object' && NONEMPTY_STRING(e.cmdId)).map(preserveOpaqueIntentEntry);
        }
        if (SAFE_NONNEG_INT(parsed.lastPulledSeq)) {
          lastPulledSeq = parsed.lastPulledSeq;
        }
        if (Array.isArray(parsed.drafts)) {
          drafts = structuredClone(parsed.drafts);
        }
        if (parsed.historicalPreviewDismissed === true) {
          historicalPreviewDismissed = true;
        }
      }
    }
  }

  if (Array.isArray(initialEntries) && initialEntries.length > 0) {
    const byCmd = new Map(entries.map((e) => [e.cmdId, e]));
    for (const raw of initialEntries) {
      if (!raw || typeof raw !== 'object' || !NONEMPTY_STRING(raw.cmdId)) continue;
      if (!byCmd.has(raw.cmdId)) byCmd.set(raw.cmdId, preserveOpaqueIntentEntry(raw));
    }
    entries = [...byCmd.values()];
  }
  if (Array.isArray(initialDrafts) && initialDrafts.length > 0 && drafts.length === 0) {
    drafts = structuredClone(initialDrafts);
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') return;
    const payload = JSON.stringify({
      version: 1,
      format: INTENT_JOURNAL_FORMAT,
      learner,
      lastPulledSeq,
      entries,
      drafts,
      historicalPreviewDismissed,
    });
    try {
      const result = storage.setItem(key, payload);
      lastPersistError = null;
      if (result && typeof result.catch === 'function') {
        result.catch((error) => {
          lastPersistError = error;
        });
      }
    } catch (error) {
      lastPersistError = error;
      throw error;
    }
  }

  function append(type, data) {
    const entry = createIntentEntry({
      cmdId: `${installId}:intent:${now()}:${++seqLocal}`,
      installId,
      learner,
      type,
      data,
      createdAt: now(),
      durability: 'pending',
      serverSeq: null,
    });
    entries = [...entries, entry];
    persist();
    try { onEntry?.(entry); } catch { /* observer only */ }
    notify();
    return entry;
  }

  function mergeRemoteEntries(remoteEntries) {
    if (!Array.isArray(remoteEntries) || remoteEntries.length === 0) return 0;
    const byCmd = new Map(entries.map((e) => [e.cmdId, e]));
    let maxReturnedSeq = lastPulledSeq;
    for (const raw of remoteEntries) {
      if (!raw || typeof raw !== 'object' || !NONEMPTY_STRING(raw.cmdId)) continue;
      const cloned = preserveOpaqueIntentEntry(raw);
      byCmd.set(cloned.cmdId, cloned);
      if (SAFE_POS_INT(cloned.serverSeq) && cloned.serverSeq > maxReturnedSeq) {
        maxReturnedSeq = cloned.serverSeq;
      }
    }
    entries = [...byCmd.values()];
    return maxReturnedSeq;
  }

  function applyAcks(acks) {
    if (!Array.isArray(acks) || acks.length === 0) return;
    const ackByCmd = new Map(acks.filter((a) => a && NONEMPTY_STRING(a.cmdId) && SAFE_POS_INT(a.serverSeq)).map((a) => [a.cmdId, a]));
    if (ackByCmd.size === 0) return;
    entries = entries.map((e) => {
      const ack = ackByCmd.get(e.cmdId);
      return ack ? { ...e, durability: 'durable', serverSeq: ack.serverSeq } : e;
    });
  }

  async function sync({ limit = 500, maxPages = 20 } = {}) {
    if (!syncClient && typeof syncIntents !== 'function') {
      return readProjection();
    }
    const pending = entries.filter((e) => e.durability === 'pending');

    if (syncClient) {
      // 1. Push pending local commands; NEVER advance lastPulledSeq from push acks!
      if (pending.length > 0) {
        const pushed = await syncClient.push(pending);
        if (pushed?.supported === false) return readProjection();
        applyAcks(pushed?.acks);
        persist();
      }
      // 2. Pull strictly from lastPulledSeq across partial pages until caught up.
      for (let page = 0; page < maxPages; page += 1) {
        const pulled = await syncClient.pull({ after: lastPulledSeq, limit });
        if (pulled?.supported === false) break;
        const pageEntries = Array.isArray(pulled?.entries) ? pulled.entries : [];
        if (pageEntries.length === 0) break;
        const nextPulled = mergeRemoteEntries(pageEntries);
        if (nextPulled <= lastPulledSeq) break;
        lastPulledSeq = nextPulled;
        persist();
        if (!pulled.hasMore && lastPulledSeq >= (pulled.headServerSeq ?? lastPulledSeq)) break;
      }
      notify();
      return readProjection();
    }

    // Legacy / custom syncIntents adapter: keep push acks separate from pull cursor!
    for (let page = 0; page < maxPages; page += 1) {
      const batchPending = page === 0 ? pending : [];
      const result = await syncIntents({ entries: batchPending, after: lastPulledSeq, limit });
      if (result?.supported === false) break;
      applyAcks(result?.acks);
      const pageEntries = Array.isArray(result?.entries) ? result.entries : [];
      if (pageEntries.length > 0) {
        const nextPulled = mergeRemoteEntries(pageEntries);
        if (nextPulled > lastPulledSeq) lastPulledSeq = nextPulled;
      }
      persist();
      const head = result?.headServerSeq ?? lastPulledSeq;
      if (pageEntries.length === 0 || (!result?.hasMore && lastPulledSeq >= head)) break;
    }
    notify();
    return readProjection();
  }

  function readProjection(fsrsOverride = undefined) {
    const fsrs = fsrsOverride === undefined ? getFsrsProjection?.() ?? null : fsrsOverride;
    return projectIntentJournal(entries, fsrs);
  }

  function readDrafts() {
    return drafts.map((d) => structuredClone(d));
  }

  function setDrafts(nextDrafts) {
    drafts = Array.isArray(nextDrafts) ? structuredClone(nextDrafts) : [];
    persist();
    notify();
    return readDrafts();
  }

  function updateDraft(draftId, patch) {
    let updated = null;
    drafts = drafts.map((draft) => {
      if (!draft || draft.draftId !== draftId) return draft;
      updated = { ...draft, ...structuredClone(patch) };
      return updated;
    });
    if (updated) {
      persist();
      notify();
    }
    return updated ? structuredClone(updated) : null;
  }

  function dismissHistoricalPreview() {
    historicalPreviewDismissed = true;
    persist();
    notify();
  }

  return Object.freeze({
    storageKey: key,
    readProjection,
    readEntries: () => entries.map(preserveOpaqueIntentEntry),
    readLastPulledSeq: () => lastPulledSeq,
    getPersistError: () => lastPersistError,
    append,
    sync,
    readDrafts,
    setDrafts,
    updateDraft,
    isHistoricalPreviewDismissed: () => historicalPreviewDismissed,
    dismissHistoricalPreview,
    subscribe(listener) {
      if (typeof listener === 'function') listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  });
}
