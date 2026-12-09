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
export const INTENT_JOURNAL_MAX_PUSH_BATCH = 200;
export const INTENT_JOURNAL_MAX_PUSH_BYTES = 192 * 1024;
export const INTENT_JOURNAL_MAX_ENTRY_BYTES = 64 * 1024;
export const INTENT_CARD_REQUEST_MAX_SURFACE = 256;
export const INTENT_CARD_REQUEST_MAX_READING = 256;
export const INTENT_CARD_REQUEST_MAX_CONTEXT_TASK_KEY = 512;
export const INTENT_CARD_REQUEST_MAX_CONTEXT_SENTENCE_CHARS = 4000;
export const INTENT_CARD_REQUEST_MAX_CONTEXT_SENTENCE_BYTES = 16000;
const UTF8_ENCODER = new TextEncoder();
// Exact Worker sync/worker/ledger.mjs:311 cmdId string/length rule (<= 256 chars)
const VALID_CMD_ID = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const PROCESS_BOOT_ENTROPY = `${Math.random().toString(36).slice(2)}:${Math.random().toString(36).slice(2)}:${
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0
}`;
let fallbackNonceSeq = 0;

function randomNonceHex(byteCount = 6, instanceEntropy = '') {
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteCount);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, byteCount * 2);
  }
  // Fallback when WebCrypto is unavailable: mix per-tab boot entropy, per-instance entropy,
  // high-resolution timer, sequence, and per-call Math.random() so two fresh tabs in the
  // exact same millisecond never generate colliding cmdIds.
  fallbackNonceSeq += 1;
  const hr = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0;
  return sha256(
    `nsrs-nonce:${PROCESS_BOOT_ENTROPY}:${instanceEntropy}:${Date.now()}:${hr}:${fallbackNonceSeq}:${Math.random()}:${Math.random()}`,
  ).slice(0, byteCount * 2);
}

function entryBodyHash(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return '';
  const { durability: _d, serverSeq: _s, ...body } = entry;
  return sha256(canonicalStringify(body));
}

function entryUnscopedBodyHash(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return '';
  const { durability: _d, serverSeq: _s, learner: _l, installId: _i, ...body } = entry;
  return sha256(canonicalStringify(body));
}

export function chunkIntentPushBatches(
  pending,
  {
    maxCount = INTENT_JOURNAL_MAX_PUSH_BATCH,
    maxBytes = INTENT_JOURNAL_MAX_PUSH_BYTES,
    maxEntryBytes = INTENT_JOURNAL_MAX_ENTRY_BYTES,
    scope = null,
    learner = undefined,
    installId = undefined,
    installation = undefined,
    environment = undefined,
    envelopeOverheadBytes = undefined,
    onOversized = null,
  } = {},
) {
  const list = Array.isArray(pending) ? pending : [];
  if (list.length === 0) return [];
  const countCap = Math.max(1, Math.min(INTENT_JOURNAL_MAX_PUSH_BATCH, SAFE_POS_INT(maxCount) ? maxCount : INTENT_JOURNAL_MAX_PUSH_BATCH));
  // Honor caller's exact maxBytes (never clamp small maxBytes like 1500 up to 4096).
  const byteCap = Math.min(INTENT_JOURNAL_MAX_PUSH_BYTES, SAFE_POS_INT(maxBytes) ? maxBytes : INTENT_JOURNAL_MAX_PUSH_BYTES);
  const entryCap = Math.min(INTENT_JOURNAL_MAX_ENTRY_BYTES, SAFE_POS_INT(maxEntryBytes) ? maxEntryBytes : INTENT_JOURNAL_MAX_ENTRY_BYTES);
  let overhead;
  if (SAFE_NONNEG_INT(envelopeOverheadBytes)) {
    overhead = envelopeOverheadBytes;
  } else {
    let resolvedScope = scope && typeof scope === 'object' ? scope : null;
    if (!resolvedScope) {
      let inferredLearner = NONEMPTY_STRING(learner) ? learner : '';
      let inferredInstall = NONEMPTY_STRING(installId)
        ? installId
        : (NONEMPTY_STRING(installation) ? installation : '');
      if (!inferredLearner || !inferredInstall) {
        for (const item of list) {
          if (!inferredLearner && NONEMPTY_STRING(item?.learner)) inferredLearner = item.learner;
          if (!inferredInstall && NONEMPTY_STRING(item?.installId)) inferredInstall = item.installId;
          if (inferredLearner && inferredInstall) break;
        }
      }
      resolvedScope = {
        environment: NONEMPTY_STRING(environment) ? environment : 'standalone-local',
        learner: inferredLearner,
        installation: inferredInstall,
      };
    }
    // Exact serialized UTF-8 byte length of the POST /v1/intents envelope with empty entries:[]
    // so even 128-char learner + 128-char installation IDs stay strictly <= maxBytes on the wire.
    overhead = UTF8_ENCODER.encode(
      JSON.stringify({
        format: INTENT_JOURNAL_FORMAT,
        capability: INTENT_JOURNAL_CAPABILITY,
        scope: resolvedScope,
        entries: [],
      }),
    ).byteLength;
  }
  const maxBatchEntryBytes = Math.max(0, byteCap - overhead);
  const effectiveSingleEntryCap = Math.min(entryCap, maxBatchEntryBytes);
  const chunks = [];
  let current = [];
  let currentBytes = overhead;
  for (const entry of list) {
    const rawEntryBytes = UTF8_ENCODER.encode(JSON.stringify(entry)).byteLength;
    // Enforce BOTH INTENT_JOURNAL_MAX_ENTRY_BYTES (64 KiB) AND exact wire POST body <= maxBytes
    // on every entry (including the first entry of a chunk, where no leading comma is added).
    if (rawEntryBytes > entryCap || overhead + rawEntryBytes > byteCap) {
      if (typeof onOversized === 'function') {
        onOversized(entry, rawEntryBytes, effectiveSingleEntryCap);
      }
      continue;
    }
    const addedBytes = current.length === 0 ? rawEntryBytes : rawEntryBytes + 1;
    if (current.length > 0 && (current.length >= countCap || currentBytes + addedBytes > byteCap)) {
      chunks.push(current);
      current = [];
      currentBytes = overhead;
    }
    currentBytes += current.length === 0 ? rawEntryBytes : rawEntryBytes + 1;
    current.push(entry);
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}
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
  // Preserve unknown future format envelopes opaquely BEFORE enforcing ANY v1-only field rules
  // (including v1 cmdId/durability/serverSeq/data rules — future formats may evolve identifiers).
  const format = entry.format ?? INTENT_JOURNAL_FORMAT;
  if (format !== INTENT_JOURNAL_FORMAT) {
    return allowOpaqueUnknown
      ? { ok: true, opaque: true, reason: null }
      : { ok: false, opaque: true, reason: 'unsupported-intent-version-or-type' };
  }
  if (!NONEMPTY_STRING(entry.cmdId) || entry.cmdId.length > 256) {
    return { ok: false, opaque: false, reason: 'invalid-cmd-id' };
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
    if (data.surface.length > INTENT_CARD_REQUEST_MAX_SURFACE) {
      return { ok: false, opaque: false, reason: 'card-request-field-too-large' };
    }
    if (data.reading !== undefined && data.reading !== null && (typeof data.reading !== 'string' || data.reading.length > INTENT_CARD_REQUEST_MAX_READING)) {
      return { ok: false, opaque: false, reason: 'card-request-field-too-large' };
    }
    if (
      data.contextTaskKey !== undefined &&
      data.contextTaskKey !== null &&
      (typeof data.contextTaskKey !== 'string' || data.contextTaskKey.length > INTENT_CARD_REQUEST_MAX_CONTEXT_TASK_KEY)
    ) {
      return { ok: false, opaque: false, reason: 'card-request-field-too-large' };
    }
    if (
      data.contextSentence !== undefined &&
      data.contextSentence !== null &&
      (typeof data.contextSentence !== 'string' ||
        data.contextSentence.length > INTENT_CARD_REQUEST_MAX_CONTEXT_SENTENCE_CHARS ||
        UTF8_ENCODER.encode(data.contextSentence).byteLength > INTENT_CARD_REQUEST_MAX_CONTEXT_SENTENCE_BYTES)
    ) {
      return { ok: false, opaque: false, reason: 'card-request-field-too-large' };
    }
  } else if (entry.type === 'draft-confirm') {
    if (!NONEMPTY_STRING(data.draftId) || !DISPOSITION_SET.has(data.disposition)) {
      return { ok: false, opaque: false, reason: 'invalid-draft-confirm' };
    }
    if (data.disposition === 'save-and-study-next' && !NONEMPTY_STRING(data.taskKey)) {
      return { ok: false, opaque: false, reason: 'draft-confirm-task-key-required' };
    }
  } else if (entry.type === 'undo') {
    if (!NONEMPTY_STRING(data.targetCmdId)) {
      return { ok: false, opaque: false, reason: 'undo-target-cmd-id-required' };
    }
  }
  if (UTF8_ENCODER.encode(JSON.stringify(entry)).byteLength > INTENT_JOURNAL_MAX_ENTRY_BYTES) {
    return { ok: false, opaque: false, reason: 'intent-entry-too-large' };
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
    const rowHash = intentEntryBodyHash(row);
    const rowKey = VALID_CMD_ID(row.cmdId) ? row.cmdId : `opaque:${rowHash}`;
    byCmdId.set(rowKey, { row, hash: rowHash });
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
    // Enforce learner & installId scope checks consistently across ALL formats
    // (including future formats — omitted scope MUST NEVER bypass scope checks).
    if (learner && entry.learner !== learner) {
      throw Object.assign(new Error('scope-mismatch'), { code: 'scope-mismatch', status: 409 });
    }
    if (installId && entry.installId !== installId) {
      throw Object.assign(new Error('scope-mismatch'), { code: 'scope-mismatch', status: 409 });
    }
    const { durability: _ignoredDurability, serverSeq: _ignoredServerSeq, ...entryBody } = entry;
    const storedBody = {
      ...entryBody,
      ...(learner ? { learner } : {}),
      ...(installId ? { installId } : {}),
    };
    const bodyHash = sha256(canonicalStringify(storedBody));
    const hasCmdId = VALID_CMD_ID(entry.cmdId);
    const storageKey = hasCmdId ? entry.cmdId : `opaque:${bodyHash}`;
    const existing = byCmdId.get(storageKey);
    if (existing) {
      if (existing.hash !== bodyHash) {
        throw Object.assign(new Error('intent-id-body-conflict'), {
          code: 'intent-id-body-conflict',
          status: 409,
        });
      }
      acks.push({
        ...(hasCmdId ? { cmdId: existing.row.cmdId } : {}),
        serverSeq: existing.row.serverSeq,
        durability: 'durable',
        bodyHash,
      });
      continue;
    }
    headServerSeq += 1;
    const durableEntry = {
      ...storedBody,
      durability: 'durable',
      serverSeq: headServerSeq,
    };
    byCmdId.set(storageKey, { row: durableEntry, hash: bodyHash });
    rows.push(durableEntry);
    accepted.push(durableEntry);
    acks.push({
      ...(hasCmdId ? { cmdId: durableEntry.cmdId } : {}),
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
  const opaqueNoCmd = [];
  for (const raw of Array.isArray(entries) ? entries : []) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    if (!VALID_CMD_ID(raw.cmdId)) {
      const format = raw.format ?? INTENT_JOURNAL_FORMAT;
      if (format !== INTENT_JOURNAL_FORMAT) {
        opaqueNoCmd.push(preserveOpaqueIntentEntry(raw));
      }
      continue;
    }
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
  const discardCmdIds = new Set();
  const undoneCmdIds = new Set();
  const opaqueEntries = [...opaqueNoCmd];
  let headServerSeq = 0;
  let pendingCount = 0;

  for (const opaque of opaqueNoCmd) {
    if (opaque.durability === 'durable' && SAFE_POS_INT(opaque.serverSeq)) {
      if (opaque.serverSeq > headServerSeq) headServerSeq = opaque.serverSeq;
    }
    if (opaque.durability === 'pending') {
      pendingCount += 1;
    }
  }

  const getTaskState = (taskKey) => taskStates[taskKey] ?? { ...DEFAULT_TASK_STATE };

  for (const entry of ordered) {
    if (entry.durability === 'durable' && SAFE_POS_INT(entry.serverSeq)) {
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
      if (disposition === 'discard') discardCmdIds.add(cmdId);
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
      const targetDraftId = cmdTargetDraft.get(targetCmdId);
      // Block undo whenever the target command ITSELF is a terminal discard (even if a later
      // discard command superseded it on drafts[draftId]), keeping its task state discarded.
      const isTerminalDiscardUndo = discardCmdIds.has(targetCmdId);
      const targetTaskKey = cmdTargetTask.get(targetCmdId);
      if (targetTaskKey && !isTerminalDiscardUndo) {
        // Guarded compare-and-clear: ONLY clear to 'default' if FSRS has NOT admitted this card
        // AND the active task state was set by targetCmdId. NEVER resurrect a superseded skip/pin
        // or undo a terminal discard.
        if (!isFsrsTaskAdmitted(targetTaskKey, fsrsProjection) && taskStates[targetTaskKey]?.cmdId === targetCmdId) {
          taskStates[targetTaskKey] = { ...DEFAULT_TASK_STATE };
          applied = true;
        }
      }
      if (targetDraftId && !isTerminalDiscardUndo) {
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
    entryCount: ordered.length + opaqueNoCmd.length,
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
    scope,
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
        hasMore:
          typeof payload.hasMore === 'boolean'
            ? payload.hasMore
            : entries.length > 0 && lastReturnedSeq < headServerSeq,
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
  loadError = null,
  locks = undefined,
  eventTarget = undefined,
  randomHex = null,
  onEntry = null,
  onPersistError = null,
} = {}) {
  if (!NONEMPTY_STRING(learner)) throw new TypeError('intent-journal-learner-required');
  if (!NONEMPTY_STRING(installId)) throw new TypeError('intent-journal-install-required');

  const key = NONEMPTY_STRING(storageKey) ? storageKey : `nihongo.intent-journal.v1:${learner}`;
  const activeLocks = locks === undefined ? globalThis.navigator?.locks ?? null : locks;
  const activeEventTarget =
    eventTarget === undefined
      ? (storage && storage === globalThis.localStorage ? globalThis : null)
      : eventTarget;
  const instanceEntropy = `${Math.random().toString(36).slice(2)}:${Math.random().toString(36).slice(2)}`;
  const nextNonce = typeof randomHex === 'function' ? () => String(randomHex()) : () => randomNonceHex(6, instanceEntropy);
  let activeInstallId = installId;
  let entries = [];
  let lastPulledSeq = 0;
  let drafts = [];
  let historicalPreviewDismissed = false;
  let dismissedHistoricalKeys = [];
  let seqLocal = 0;
  let quarantinedError = loadError ? (loadError instanceof Error ? loadError : new Error(String(loadError))) : null;
  let lastPersistError = quarantinedError;
  let writeChain = Promise.resolve();
  let mutationChain = Promise.resolve();
  let pendingWriteOps = [];
  let quarantinedOversizedEntries = [];
  const locallyCreatedKeys = new Set();
  const locallyDismissedKeys = new Set();
  const dirtyDraftIds = new Set();
  const listeners = new Set();

  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(); } catch { /* observer isolation */ }
    }
  };

  function entryIdentityKey(entry) {
    if (VALID_CMD_ID(entry?.cmdId)) return `cmd:${entry.cmdId}`;
    const bodyHash = entryBodyHash(entry);
    // Isolate pending scopeless opaque rows from legacy unscoped durable rows so an unscoped
    // durable row (missing installId) can NEVER collide on byKey and drop a pending Mac row!
    if (!isDurableEntry(entry) && (!NONEMPTY_STRING(entry?.learner) || !NONEMPTY_STRING(entry?.installId))) {
      return `opaque-pending:${NONEMPTY_STRING(entry?.installId) ? entry.installId : activeInstallId}:${bodyHash}`;
    }
    return `opaque:${bodyHash}`;
  }

  function isDurableEntry(entry) {
    return entry?.durability === 'durable' && SAFE_POS_INT(entry?.serverSeq);
  }

  function mergeEntryLists(baseList, incomingList, { preferIncomingPending = false } = {}) {
    const byKey = new Map();
    const byServerSeq = new Map();
    const durableOpaqueByUnscoped = new Map();
    const pendingScopelessOpaqueByUnscoped = new Map();
    const isScopelessOpaque = (entry) =>
      !VALID_CMD_ID(entry?.cmdId) && (!NONEMPTY_STRING(entry?.learner) || !NONEMPTY_STRING(entry?.installId));
    const ingest = (raw, isIncoming) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
      const format = raw.format ?? INTENT_JOURNAL_FORMAT;
      if (format === INTENT_JOURNAL_FORMAT && !VALID_CMD_ID(raw.cmdId)) return;
      // Reject foreign-learner rows from ever merging into this learner's journal.
      if (raw.learner !== undefined && raw.learner !== learner) return;
      const cloned = preserveOpaqueIntentEntry(raw);
      const id = entryIdentityKey(cloned);
      const nextDurable = isDurableEntry(cloned);
      const hasValidCmdId = VALID_CMD_ID(cloned.cmdId);
      const unscopedHash = hasValidCmdId ? null : entryUnscopedBodyHash(cloned);
      // Strictly require a non-empty explicit installId on durable rows before matching any pending row.
      const installScopedUnscopedKey = unscopedHash
        ? (nextDurable
            ? (NONEMPTY_STRING(cloned.installId) ? `${cloned.installId}:${unscopedHash}` : null)
            : `${NONEMPTY_STRING(cloned.installId) ? cloned.installId : activeInstallId}:${unscopedHash}`)
        : null;

      // If this is a stale pending scopeless cmdId-less opaque row whose durable server-bound
      // counterpart FOR THIS SAME INSTALLATION is already present, drop the pre-scope pending duplicate.
      // Never drop this installation's pending entry because a different device (e.g. iPhone) has a durable copy!
      if (
        !nextDurable &&
        installScopedUnscopedKey &&
        isScopelessOpaque(cloned) &&
        durableOpaqueByUnscoped.has(installScopedUnscopedKey)
      ) {
        return;
      }

      // If this is a durable cmdId-less opaque row, remove any pre-scope pending copies from
      // the SAME installation that share the same unscoped body so push+pull yields 1 durable row.
      if (nextDurable && installScopedUnscopedKey) {
        const stalePendingKeys = pendingScopelessOpaqueByUnscoped.get(installScopedUnscopedKey);
        if (stalePendingKeys) {
          for (const staleKey of stalePendingKeys) {
            if (staleKey !== id) byKey.delete(staleKey);
          }
          pendingScopelessOpaqueByUnscoped.delete(installScopedUnscopedKey);
        }
        durableOpaqueByUnscoped.set(installScopedUnscopedKey, id);
      }

      if (nextDurable) {
        const existingSeqKey = byServerSeq.get(cloned.serverSeq);
        if (existingSeqKey && existingSeqKey !== id) {
          // Coalesce duplicate durable entries sharing the same serverSeq into one canonical row.
          // Rank scope completeness by BOTH learner AND installId so a fully scoped copy
          // (learner + installId, score 2) ALWAYS wins over a half-scoped (learner only, score 1)
          // or unscoped (score 0) legacy row regardless of load order.
          const existingEntry = byKey.get(existingSeqKey);
          const scopeScore = (e) =>
            (NONEMPTY_STRING(e?.learner) ? 1 : 0) + (NONEMPTY_STRING(e?.installId) ? 1 : 0);
          const existingScopeScore = scopeScore(existingEntry);
          const nextScopeScore = scopeScore(cloned);
          const shouldReplace =
            !existingEntry ||
            nextScopeScore > existingScopeScore ||
            (nextScopeScore === existingScopeScore && isIncoming);
          if (shouldReplace) {
            byKey.delete(existingSeqKey);
            byKey.set(id, cloned);
            byServerSeq.set(cloned.serverSeq, id);
          }
          return;
        }
      }
      const prev = byKey.get(id);
      if (!prev) {
        byKey.set(id, cloned);
        if (nextDurable) {
          byServerSeq.set(cloned.serverSeq, id);
        } else if (installScopedUnscopedKey && isScopelessOpaque(cloned)) {
          let set = pendingScopelessOpaqueByUnscoped.get(installScopedUnscopedKey);
          if (!set) {
            set = new Set();
            pendingScopelessOpaqueByUnscoped.set(installScopedUnscopedKey, set);
          }
          set.add(id);
        }
        return;
      }
      const prevDurable = isDurableEntry(prev);
      if (!prevDurable && nextDurable) {
        byKey.set(id, cloned);
        byServerSeq.set(cloned.serverSeq, id);
      } else if (prevDurable && nextDurable) {
        const scopeScore = (e) =>
          (NONEMPTY_STRING(e?.learner) ? 1 : 0) + (NONEMPTY_STRING(e?.installId) ? 1 : 0);
        const prevScopeScore = scopeScore(prev);
        const nextScopeScore = scopeScore(cloned);
        if (
          (nextScopeScore > prevScopeScore && cloned.serverSeq >= prev.serverSeq) ||
          (nextScopeScore === prevScopeScore && isIncoming && cloned.serverSeq >= prev.serverSeq)
        ) {
          if (prev.serverSeq !== cloned.serverSeq && byServerSeq.get(prev.serverSeq) === id) {
            byServerSeq.delete(prev.serverSeq);
          }
          byKey.set(id, cloned);
          byServerSeq.set(cloned.serverSeq, id);
        }
      } else if (!prevDurable && !nextDurable && isIncoming && preferIncomingPending) {
        byKey.set(id, cloned);
      }
    };
    for (const item of Array.isArray(baseList) ? baseList : []) ingest(item, false);
    for (const item of Array.isArray(incomingList) ? incomingList : []) ingest(item, true);
    return [...byKey.values()];
  }

  function mergeDraftLists(storedDrafts, localDrafts, extraDirtyIds = null) {
    const byId = new Map();
    for (const d of Array.isArray(storedDrafts) ? storedDrafts : []) {
      if (d && typeof d === 'object' && NONEMPTY_STRING(d.draftId)) {
        byId.set(d.draftId, structuredClone(d));
      }
    }
    for (const d of Array.isArray(localDrafts) ? localDrafts : []) {
      if (!d || typeof d !== 'object' || !NONEMPTY_STRING(d.draftId)) continue;
      const prev = byId.get(d.draftId);
      if (!prev) {
        byId.set(d.draftId, structuredClone(d));
        continue;
      }
      const prevTs = Number.isFinite(prev.updatedAt) ? prev.updatedAt : 0;
      const nextTs = Number.isFinite(d.updatedAt) ? d.updatedAt : 0;
      const isDirty = dirtyDraftIds.has(d.draftId) || (extraDirtyIds ? extraDirtyIds.has(d.draftId) : false);
      if (nextTs > prevTs || (nextTs === prevTs && isDirty)) {
        byId.set(d.draftId, structuredClone(d));
      }
    }
    return [...byId.values()];
  }

  function parseStoredRaw(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return { entries: parsed };
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('intent-journal-storage-invalid-envelope');
    }
    return parsed;
  }

  function mergeStateWithParsed(state, parsed, extraDirtyIds = null) {
    if (!parsed) return state;
    const next = {
      entries: Array.isArray(parsed.entries)
        ? mergeEntryLists(parsed.entries, state.entries, { preferIncomingPending: true })
        : state.entries,
      lastPulledSeq:
        SAFE_NONNEG_INT(parsed.lastPulledSeq) && parsed.lastPulledSeq > state.lastPulledSeq
          ? parsed.lastPulledSeq
          : state.lastPulledSeq,
      drafts: Array.isArray(parsed.drafts)
        ? mergeDraftLists(parsed.drafts, state.drafts, extraDirtyIds)
        : state.drafts,
      historicalPreviewDismissed:
        state.historicalPreviewDismissed || parsed.historicalPreviewDismissed === true,
      dismissedHistoricalKeys: state.dismissedHistoricalKeys,
    };
    if (Array.isArray(parsed.dismissedHistoricalKeys)) {
      const merged = new Set(state.dismissedHistoricalKeys);
      for (const item of parsed.dismissedHistoricalKeys) {
        if (NONEMPTY_STRING(item)) merged.add(normalizeIntentText(item));
      }
      next.dismissedHistoricalKeys = [...merged].sort();
    }
    return next;
  }

  function syncSeqLocalFromEntries(list) {
    if (!Array.isArray(list)) return;
    for (const e of list) {
      if (typeof e?.cmdId !== 'string') continue;
      const m = /:intent:\d+:(\d+):/.exec(e.cmdId);
      if (!m) continue;
      const parsed = Number(m[1]);
      if (Number.isSafeInteger(parsed) && parsed > seqLocal && parsed < Number.MAX_SAFE_INTEGER) {
        seqLocal = parsed;
      }
    }
  }

  function mergeFromParsedSnapshot(parsed) {
    if (!parsed) return;
    const merged = mergeStateWithParsed(
      { entries, lastPulledSeq, drafts, historicalPreviewDismissed, dismissedHistoricalKeys },
      parsed,
    );
    entries = merged.entries;
    lastPulledSeq = merged.lastPulledSeq;
    drafts = merged.drafts;
    historicalPreviewDismissed = merged.historicalPreviewDismissed;
    dismissedHistoricalKeys = merged.dismissedHistoricalKeys;
    syncSeqLocalFromEntries(entries);
  }

  function mergeFromStorageSnapshot() {
    if (!storage || typeof storage.getItem !== 'function') return null;
    const raw = storage.getItem(key);
    const parsed = parseStoredRaw(raw);
    mergeFromParsedSnapshot(parsed);
    return parsed;
  }

  function rebindPendingOutboxToActiveInstall() {
    let changed = false;
    entries = entries.map((e) => {
      if (
        e &&
        e.durability === 'pending' &&
        (e.serverSeq === null || e.serverSeq === undefined) &&
        e.learner === learner &&
        e.installId !== activeInstallId
      ) {
        changed = true;
        return { ...e, installId: activeInstallId };
      }
      return e;
    });
    return changed;
  }

  // Load persisted state cleanly (fail-closed read-only if startup read or parse fails,
  // so subsequent edits can NEVER overwrite prior offline commands on disk).
  if (!quarantinedError) {
    try {
      mergeFromStorageSnapshot();
    } catch (error) {
      quarantinedError = error instanceof Error ? error : new Error(String(error || 'intent-journal-load-failed'));
      lastPersistError = quarantinedError;
    }
  }

  if (Array.isArray(initialEntries) && initialEntries.length > 0) {
    entries = mergeEntryLists(entries, initialEntries, { preferIncomingPending: false });
  }
  syncSeqLocalFromEntries(entries);
  if (Array.isArray(initialDrafts) && initialDrafts.length > 0 && drafts.length === 0) {
    drafts = structuredClone(initialDrafts);
  }
  if (!quarantinedError) {
    rebindPendingOutboxToActiveInstall();
  }

  function assertWritable() {
    if (quarantinedError) {
      throw quarantinedError;
    }
  }

  function snapshotState() {
    return {
      entries: entries.map(preserveOpaqueIntentEntry),
      lastPulledSeq,
      drafts: drafts.map((d) => structuredClone(d)),
      historicalPreviewDismissed,
      dismissedHistoricalKeys: [...dismissedHistoricalKeys],
    };
  }

  function restoreState(snap) {
    entries = snap.entries;
    lastPulledSeq = snap.lastPulledSeq;
    drafts = snap.drafts;
    historicalPreviewDismissed = snap.historicalPreviewDismissed;
    dismissedHistoricalKeys = snap.dismissedHistoricalKeys;
  }

  function serializeStateObject(state) {
    return JSON.stringify({
      version: 1,
      format: INTENT_JOURNAL_FORMAT,
      learner,
      lastPulledSeq: state.lastPulledSeq,
      entries: state.entries,
      drafts: state.drafts,
      historicalPreviewDismissed: state.historicalPreviewDismissed,
      dismissedHistoricalKeys: state.dismissedHistoricalKeys,
    });
  }

  function serializeState() {
    return serializeStateObject({
      entries,
      lastPulledSeq,
      drafts,
      historicalPreviewDismissed,
      dismissedHistoricalKeys,
    });
  }

  function trackWritePromise(promise) {
    const record = { promise: null, error: null };
    const settled = Promise.resolve(promise).then(
      () => {
        lastPersistError = null;
        // Release completed write records immediately so idle/long-lived sessions never retain heap.
        const idx = pendingWriteOps.indexOf(record);
        if (idx !== -1) pendingWriteOps.splice(idx, 1);
      },
      (error) => {
        const err = error instanceof Error ? error : new Error(String(error || 'intent-journal-persist-failed'));
        record.error = err;
        lastPersistError = err;
        try { onPersistError?.(err); } catch { /* observer isolation */ }
      },
    );
    // Store the void-resolving settled promise so payload snapshots returned by mutations are never retained.
    record.promise = settled;
    pendingWriteOps.push(record);
    const nextWriteChain = writeChain.then(() => settled);
    writeChain = nextWriteChain;
    nextWriteChain.then(() => {
      if (writeChain === nextWriteChain) writeChain = Promise.resolve();
    });
    return promise;
  }

  function enqueueLockedReconcile() {
    if (!activeLocks || typeof activeLocks.request !== 'function' || !storage || typeof storage.setItem !== 'function') {
      return null;
    }
    const lockOp = activeLocks.request(`nsrs-intent-journal:${key}`, async () => {
      if (quarantinedError) throw quarantinedError;
      const beforeRaw = typeof storage.getItem === 'function' ? storage.getItem(key) : null;
      mergeFromParsedSnapshot(parseStoredRaw(beforeRaw));
      const mergedPayload = serializeState();
      if (mergedPayload !== beforeRaw) {
        await Promise.resolve(storage.setItem(key, mergedPayload));
      }
    });
    return trackWritePromise(lockOp);
  }

  function persist({ skipLockedReconcile = false } = {}) {
    assertWritable();
    if (!storage || typeof storage.setItem !== 'function') return null;
    // When navigator.locks is available, put EVERY localStorage read-modify-union-write
    // (including the very first write!) strictly INSIDE the lock so a tab with a stale
    // snapshot can NEVER clobber another tab's newly saved commands or drafts.
    if (!skipLockedReconcile && activeLocks && typeof activeLocks.request === 'function') {
      return enqueueLockedReconcile();
    }
    // Fallback without Web Locks (e.g. Node unit tests or native file-backed bridge):
    // re-read current stored snapshot and union-merge before writing.
    mergeFromStorageSnapshot();
    const payload = serializeState();
    try {
      const result = storage.setItem(key, payload);
      lastPersistError = null;
      if (result && typeof result.then === 'function') {
        return trackWritePromise(Promise.resolve(result));
      }
      return null;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error || 'intent-journal-persist-failed'));
      lastPersistError = err;
      try { onPersistError?.(err); } catch { /* observer isolation */ }
      throw err;
    }
  }

  const onStorageEvent = (event) => {
    if (!event || event.key !== key || quarantinedError) return;
    let remoteParsed = null;
    let diskRawBefore = null;
    try {
      if (storage && typeof storage.getItem === 'function') {
        diskRawBefore = storage.getItem(key);
      }
      remoteParsed = typeof event.newValue === 'string' ? parseStoredRaw(event.newValue) : mergeFromStorageSnapshot();
      if (typeof event.newValue === 'string') mergeFromParsedSnapshot(remoteParsed);
    } catch {
      return;
    }
    // Check if an interleaved write or delayed storage event dropped any command, dismissal, or draft,
    // OR brought in remote entries/drafts missing from current storage.
    const remoteEntryKeys = new Set(
      (Array.isArray(remoteParsed?.entries) ? remoteParsed.entries : []).map((e) => entryIdentityKey(e)),
    );
    const remoteDismissed = new Set(
      (Array.isArray(remoteParsed?.dismissedHistoricalKeys) ? remoteParsed.dismissedHistoricalKeys : []).map((k) =>
        normalizeIntentText(k),
      ),
    );
    const remoteDraftById = new Map(
      (Array.isArray(remoteParsed?.drafts) ? remoteParsed.drafts : [])
        .filter((d) => d && typeof d === 'object' && NONEMPTY_STRING(d.draftId))
        .map((d) => [d.draftId, d]),
    );
    let needsPersist = false;
    for (const id of locallyCreatedKeys) {
      if (!remoteEntryKeys.has(id)) {
        needsPersist = true;
        break;
      }
    }
    if (!needsPersist) {
      for (const dk of locallyDismissedKeys) {
        if (!remoteDismissed.has(dk)) {
          needsPersist = true;
          break;
        }
      }
    }
    if (!needsPersist) {
      for (const draftId of dirtyDraftIds) {
        const localDraft = drafts.find((d) => d && d.draftId === draftId);
        if (!localDraft) continue;
        const remoteDraft = remoteDraftById.get(draftId);
        const localTs = Number.isFinite(localDraft.updatedAt) ? localDraft.updatedAt : 0;
        const remoteTs = Number.isFinite(remoteDraft?.updatedAt) ? remoteDraft.updatedAt : -1;
        if (!remoteDraft || localTs > remoteTs) {
          needsPersist = true;
          break;
        }
      }
    }
    if (!needsPersist && typeof diskRawBefore === 'string' && serializeState() !== diskRawBefore) {
      needsPersist = true;
    }
    if (needsPersist) {
      try {
        persist();
      } catch {
        /* surfaced via lastPersistError / onPersistError */
      }
    }
    notify();
  };

  if (activeEventTarget && typeof activeEventTarget.addEventListener === 'function') {
    activeEventTarget.addEventListener('storage', onStorageEvent);
  }

  async function flush() {
    assertWritable();
    let firstError = null;
    for (let pass = 0; pass < 16; pass += 1) {
      let drained = null;
      while (drained !== mutationChain) {
        drained = mutationChain;
        await drained;
      }
      await writeChain;
      const ops = pendingWriteOps;
      pendingWriteOps = [];
      if (ops.length > 0) {
        const settled = await Promise.allSettled(ops.map((op) => op.promise));
        for (let i = 0; i < settled.length; i += 1) {
          const outcome = settled[i];
          if (outcome.status === 'rejected' && !firstError) {
            firstError = outcome.reason instanceof Error ? outcome.reason : new Error(String(outcome.reason));
          } else if (!firstError && ops[i].error) {
            firstError = ops[i].error;
          }
        }
      }
      if (storage && typeof storage.flush === 'function') {
        try {
          await storage.flush();
        } catch (error) {
          if (!firstError) firstError = error instanceof Error ? error : new Error(String(error));
        }
      }
      if (drained === mutationChain && pendingWriteOps.length === 0) break;
    }
    if (firstError) {
      lastPersistError = firstError;
      throw firstError;
    }
    if (lastPersistError) {
      throw lastPersistError;
    }
  }

  function enqueueAsyncMutation(buildMutation) {
    const run = mutationChain.then(async () => {
      assertWritable();
      const execute = async () => {
        assertWritable();
        const base = snapshotState();
        const diskRaw = storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null;
        const mergedBase = mergeStateWithParsed(base, parseStoredRaw(diskRaw));
        const planned = buildMutation(mergedBase);
        if (!planned) return null;
        const {
          nextState,
          result,
          skipPersist = false,
          addedCreatedKeys = [],
          addedDismissedKeys = [],
          addedDirtyDraftIds = [],
          createdEntries = [],
        } = planned;
        if (!skipPersist && storage && typeof storage.setItem === 'function') {
          const payload = serializeStateObject(nextState);
          await Promise.resolve(storage.setItem(key, payload));
        }
        // Commit strictly AFTER durable persistence succeeds (zero phantom pins on ENOSPC or concurrent rejections).
        entries = nextState.entries;
        lastPulledSeq = nextState.lastPulledSeq;
        drafts = nextState.drafts;
        historicalPreviewDismissed = nextState.historicalPreviewDismissed;
        dismissedHistoricalKeys = nextState.dismissedHistoricalKeys;
        for (const idKey of addedCreatedKeys) locallyCreatedKeys.add(idKey);
        for (const dk of addedDismissedKeys) locallyDismissedKeys.add(dk);
        for (const dId of addedDirtyDraftIds) dirtyDraftIds.add(dId);
        if (!skipPersist) lastPersistError = null;
        for (const created of createdEntries) {
          try { onEntry?.(created); } catch { /* observer only */ }
        }
        if (!skipPersist) notify();
        return result;
      };
      try {
        if (activeLocks && typeof activeLocks.request === 'function' && storage && typeof storage.setItem === 'function') {
          return await trackWritePromise(activeLocks.request(`nsrs-intent-journal:${key}`, execute));
        }
        return await trackWritePromise(execute());
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error || 'intent-journal-persist-failed'));
        lastPersistError = err;
        try { onPersistError?.(err); } catch { /* observer isolation */ }
        throw err;
      }
    });
    const nextMutationChain = run.then(() => {}, () => {});
    mutationChain = nextMutationChain;
    nextMutationChain.then(() => {
      if (mutationChain === nextMutationChain) mutationChain = Promise.resolve();
    });
    return run;
  }

  function rebindInstallation(nextInstallId) {
    if (!NONEMPTY_STRING(nextInstallId)) throw new TypeError('intent-journal-install-required');
    assertWritable();
    activeInstallId = nextInstallId;
    if (rebindPendingOutboxToActiveInstall()) {
      const prev = snapshotState();
      try {
        persist();
      } catch (error) {
        restoreState(prev);
        throw error;
      }
      notify();
    }
    return activeInstallId;
  }

  function buildLocalEntry(type, data, baseEntries = entries) {
    // Guarantee strictly monotonic createdAt across all valid v1 pending entries (clamping at
    // Number.MAX_SAFE_INTEGER instead of wrapping back to wall-clock if an earlier valid v1
    // pending entry reached MAX_SAFE_INTEGER), while still ignoring non-v1 opaque entries.
    let maxPendingTs = -1;
    let maxCmdAtCeil = null;
    const existingCmdIds = new Set();
    if (Array.isArray(baseEntries)) {
      for (const e of baseEntries) {
        if (typeof e?.cmdId === 'string') existingCmdIds.add(e.cmdId);
        if (
          e &&
          (e.format == null || e.format === INTENT_JOURNAL_FORMAT) &&
          e.durability === 'pending' &&
          Number.isSafeInteger(e.createdAt) &&
          e.createdAt >= 0 &&
          e.createdAt <= Number.MAX_SAFE_INTEGER
        ) {
          if (e.createdAt > maxPendingTs) maxPendingTs = e.createdAt;
          if (e.createdAt === Number.MAX_SAFE_INTEGER && typeof e.cmdId === 'string') {
            if (maxCmdAtCeil === null || e.cmdId > maxCmdAtCeil) {
              maxCmdAtCeil = e.cmdId;
            }
          }
        }
      }
    }
    const rawTs = now();
    let ts;
    if (maxPendingTs >= Number.MAX_SAFE_INTEGER) {
      ts = Number.MAX_SAFE_INTEGER;
    } else if (rawTs > maxPendingTs && rawTs <= Number.MAX_SAFE_INTEGER) {
      ts = rawTs;
    } else {
      ts = Math.min(Number.MAX_SAFE_INTEGER, maxPendingTs + 1);
    }
    syncSeqLocalFromEntries(baseEntries);
    const seqStr = String(++seqLocal).padStart(8, '0');
    const nonce = nextNonce();
    let cmdId = `${activeInstallId}:intent:${ts}:${seqStr}:${nonce}`;
    if (ts === Number.MAX_SAFE_INTEGER && maxCmdAtCeil !== null && cmdId <= maxCmdAtCeil) {
      // At timestamp ceiling saturation (seq >= 99,999,999, z-old -> a-new rebind, or 256-char BMP cmdId),
      // derive a unique, non-colliding <= 256 UTF-16 code-unit successor strictly > maxCmdAtCeil in JS UTF-16 order.
      const installHash4 = sha256(activeInstallId).slice(0, 4);
      const installXor = Number.parseInt(installHash4, 16);
      const nextRand16 = (attempt) => {
        if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
          const buf = new Uint16Array(1);
          globalThis.crypto.getRandomValues(buf);
          return buf[0] ^ installXor;
        }
        const h = sha256(`${activeInstallId}:${seqStr}:${nonce}:${attempt}:${instanceEntropy}:${Math.random()}`);
        return Number.parseInt(h.slice(0, 4), 16) ^ installXor;
      };
      const isUnsafeStepUnit = (code) =>
        code <= 0x0020 ||
        (code >= 0x007f && code <= 0x00a0) ||
        (code >= 0xd800 && code <= 0xdfff) ||
        code === 0x1680 ||
        (code >= 0x2000 && code <= 0x200a) ||
        code === 0x2028 ||
        code === 0x2029 ||
        code === 0x202f ||
        code === 0x205f ||
        code === 0x3000 ||
        code === 0xfeff ||
        code >= 0xfffe;

      const bumpRangeForChar = (c) => {
        if (c < 0xd7ff) return { base: c + 1, rangeTop: 0xd7ff };
        if (c < 0xe000) return { base: 0xe000, rangeTop: 0xfffd };
        if (c < 0xfffd) return { base: c + 1 === 0xfeff ? 0xff00 : c + 1, rangeTop: 0xfffd };
        return null;
      };
      const isOrphanLowSurrogate = (idx) => {
        if (idx <= 0) return false;
        const prevCode = maxCmdAtCeil.charCodeAt(idx - 1);
        return prevCode >= 0xd800 && prevCode <= 0xdbff;
      };
      const makeTail = (tailLen, attempt) => {
        const nLen = tailLen - 4;
        const tailNonce = attempt === 0 && nLen <= nonce.length
          ? nonce.slice(0, nLen)
          : randomNonceHex(Math.ceil(nLen / 2), instanceEntropy).slice(0, nLen);
        return `${installHash4}${tailNonce}`;
      };
      const tryExtend = (tailLen) => {
        if (tailLen < 8 || maxCmdAtCeil.length + 1 + tailLen > 256) return null;
        for (let attempt = 0; attempt < 64; attempt += 1) {
          const cand = `${maxCmdAtCeil}~${makeTail(tailLen, attempt)}`;
          if (cand.length <= 256 && cand.trim().length > 0 && cand > maxCmdAtCeil && !existingCmdIds.has(cand)) {
            return cand;
          }
        }
        return null;
      };
      const tryBumpAt = (idx) => {
        const room = 256 - (idx + 1);
        if (room < 8 || isOrphanLowSurrogate(idx)) return null;
        const range = bumpRangeForChar(maxCmdAtCeil.charCodeAt(idx));
        if (!range) return null;
        const span = Math.min(4096, range.rangeTop - range.base + 1);
        for (let attempt = 0; attempt < 64; attempt += 1) {
          const nextCode = range.base + (nextRand16(attempt) % span);
          if (isUnsafeStepUnit(nextCode)) continue;
          const prefix = maxCmdAtCeil.slice(0, idx) + String.fromCharCode(nextCode);
          const cand = `${prefix}${makeTail(room, attempt)}`;
          if (cand.length <= 256 && cand.trim().length > 0 && cand > maxCmdAtCeil && !existingCmdIds.has(cand)) {
            return cand;
          }
        }
        return null;
      };

      let chosen = null;
      // Step 1: Prefer >= 12 full chars of installHash4 + nonce entropy (extend if len <= 243,
      // else bump rightmost bumpable index in 0..243).
      if (maxCmdAtCeil.length <= 243) {
        chosen = tryExtend(12);
      } else {
        for (let i = 243; i >= 0 && chosen === null; i -= 1) {
          chosen = tryBumpAt(i);
        }
      }
      // Step 2: If 0..243 are all saturated at U+FFFD, maximize remaining tail entropy (>= 8 chars)
      // across extension (len <= 247) and leftmost bumpable indices in 244..247.
      if (chosen === null) {
        const step2 = [];
        if (maxCmdAtCeil.length <= 247) {
          const extendTail = 256 - maxCmdAtCeil.length - 1;
          if (extendTail >= 8) step2.push({ tail: extendTail, run: () => tryExtend(extendTail) });
        }
        const bumpMax = Math.min(247, maxCmdAtCeil.length - 1);
        for (let i = 244; i <= bumpMax; i += 1) {
          if (isOrphanLowSurrogate(i) || !bumpRangeForChar(maxCmdAtCeil.charCodeAt(i))) continue;
          const bumpTail = 256 - (i + 1);
          if (bumpTail >= 8) step2.push({ tail: bumpTail, run: () => tryBumpAt(i) });
        }
        step2.sort((a, b) => b.tail - a.tail);
        for (const opt of step2) {
          chosen = opt.run();
          if (chosen !== null) break;
        }
      }
      // Step 3: Genuine exhaustion (0..247 all U+FFFD and len >= 248 -> fail closed rather than emit a colliding ID).
      if (chosen === null) {
        throw new Error('intent-journal-ceiling-cmd-id-exhausted');
      }
      cmdId = chosen;
    }
    return createIntentEntry({
      cmdId,
      installId: activeInstallId,
      learner,
      type,
      data,
      createdAt: ts,
      durability: 'pending',
      serverSeq: null,
    });
  }

  function append(type, data) {
    assertWritable();
    const prev = snapshotState();
    const entry = buildLocalEntry(type, data, entries);
    entries = [...entries, entry];
    const idKey = entryIdentityKey(entry);
    locallyCreatedKeys.add(idKey);
    try {
      persist();
    } catch (error) {
      locallyCreatedKeys.delete(idKey);
      restoreState(prev);
      throw error;
    }
    try { onEntry?.(entry); } catch { /* observer only */ }
    notify();
    return entry;
  }

  function appendAsync(type, data) {
    return enqueueAsyncMutation((base) => {
      const entry = buildLocalEntry(type, data, base.entries);
      const idKey = entryIdentityKey(entry);
      return {
        nextState: {
          ...base,
          entries: [...base.entries, entry],
        },
        result: entry,
        addedCreatedKeys: [idKey],
        createdEntries: [entry],
      };
    });
  }

  function appendBatch(items, { dismissHistoricalKeys: extraDismissKeys = null } = {}) {
    assertWritable();
    const list = Array.isArray(items) ? items : [];
    const prev = snapshotState();
    const created = [];
    const createdKeys = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const entry = buildLocalEntry(item.type, item.data, created.length > 0 ? [...entries, ...created] : entries);
      created.push(entry);
      const idKey = entryIdentityKey(entry);
      createdKeys.push(idKey);
      locallyCreatedKeys.add(idKey);
    }
    if (created.length > 0) {
      entries = [...entries, ...created];
    }
    if (Array.isArray(extraDismissKeys)) {
      historicalPreviewDismissed = true;
      const merged = new Set(dismissedHistoricalKeys);
      for (const item of extraDismissKeys) {
        if (NONEMPTY_STRING(item)) {
          const norm = normalizeIntentText(item);
          merged.add(norm);
          locallyDismissedKeys.add(norm);
        }
      }
      dismissedHistoricalKeys = [...merged].sort();
    }
    try {
      persist();
    } catch (error) {
      for (const k of createdKeys) locallyCreatedKeys.delete(k);
      restoreState(prev);
      throw error;
    }
    for (const entry of created) {
      try { onEntry?.(entry); } catch { /* observer only */ }
    }
    notify();
    return created;
  }

  function appendBatchAsync(items, { dismissHistoricalKeys: extraDismissKeys = null } = {}) {
    const list = Array.isArray(items) ? items : [];
    return enqueueAsyncMutation((base) => {
      const created = [];
      const addedCreatedKeys = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const entry = buildLocalEntry(item.type, item.data, created.length > 0 ? [...base.entries, ...created] : base.entries);
        created.push(entry);
        addedCreatedKeys.push(entryIdentityKey(entry));
      }
      let nextDismissedFlag = base.historicalPreviewDismissed;
      let nextDismissedKeys = base.dismissedHistoricalKeys;
      const addedDismissedKeys = [];
      if (Array.isArray(extraDismissKeys)) {
        nextDismissedFlag = true;
        const merged = new Set(base.dismissedHistoricalKeys);
        for (const item of extraDismissKeys) {
          if (NONEMPTY_STRING(item)) {
            const norm = normalizeIntentText(item);
            merged.add(norm);
            addedDismissedKeys.push(norm);
          }
        }
        nextDismissedKeys = [...merged].sort();
      }
      return {
        nextState: {
          ...base,
          entries: created.length > 0 ? [...base.entries, ...created] : base.entries,
          historicalPreviewDismissed: nextDismissedFlag,
          dismissedHistoricalKeys: nextDismissedKeys,
        },
        result: created,
        addedCreatedKeys,
        addedDismissedKeys,
        createdEntries: created,
      };
    });
  }

  function rebindEntriesList(list) {
    let changed = false;
    const next = list.map((e) => {
      if (
        e &&
        e.durability === 'pending' &&
        (e.serverSeq === null || e.serverSeq === undefined) &&
        e.learner === learner &&
        e.installId !== activeInstallId
      ) {
        changed = true;
        return { ...e, installId: activeInstallId };
      }
      return e;
    });
    return { entries: next, changed };
  }

  function mergeRemoteEntriesIntoList(baseEntries, remoteEntries, prevLastPulledSeq) {
    if (!Array.isArray(remoteEntries) || remoteEntries.length === 0) {
      return { entries: baseEntries, maxReturnedSeq: prevLastPulledSeq };
    }
    let maxReturnedSeq = prevLastPulledSeq;
    const validRemote = [];
    for (const raw of remoteEntries) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const format = raw.format ?? INTENT_JOURNAL_FORMAT;
      if (format === INTENT_JOURNAL_FORMAT && !NONEMPTY_STRING(raw.cmdId)) continue;
      // Enforce learner scope consistently on pulled rows too; reject mismatched learners
      // and bind scopeless future rows to the authenticated learner scope.
      if (raw.learner !== undefined && raw.learner !== learner) continue;
      const cloned = preserveOpaqueIntentEntry(raw);
      if (cloned.learner === undefined) {
        cloned.learner = learner;
      }
      validRemote.push(cloned);
      if (cloned.durability === 'durable' && SAFE_POS_INT(cloned.serverSeq) && cloned.serverSeq > maxReturnedSeq) {
        maxReturnedSeq = cloned.serverSeq;
      }
    }
    return {
      entries: mergeEntryLists(baseEntries, validRemote, { preferIncomingPending: false }),
      maxReturnedSeq,
    };
  }

  function applyAcksToEntryList(baseEntries, acks) {
    if (!Array.isArray(acks) || acks.length === 0) return baseEntries;
    const ackByCmd = new Map();
    const ackByBodyHash = new Map();
    for (const a of acks) {
      if (!a || !SAFE_POS_INT(a.serverSeq)) continue;
      if (NONEMPTY_STRING(a.cmdId)) ackByCmd.set(a.cmdId, a);
      if (NONEMPTY_STRING(a.bodyHash)) ackByBodyHash.set(a.bodyHash, a);
      if (NONEMPTY_STRING(a.clientBodyHash)) ackByBodyHash.set(a.clientBodyHash, a);
    }
    if (ackByCmd.size === 0 && ackByBodyHash.size === 0) return baseEntries;
    const updated = baseEntries.map((e) => {
      // ONLY apply push acks to pending entries; NEVER rewrite an already-durable row
      // (e.g. an iPhone seq-1 row sharing the same scopeless body hash as a new Mac push).
      if (!e || e.durability === 'durable' || (e.serverSeq !== null && e.serverSeq !== undefined)) {
        return e;
      }
      const ack =
        (VALID_CMD_ID(e?.cmdId) ? ackByCmd.get(e.cmdId) : null) ??
        (ackByBodyHash.size > 0 ? ackByBodyHash.get(entryBodyHash(e)) : null);
      if (!ack) return e;
      return {
        ...e,
        ...(e.learner === undefined && NONEMPTY_STRING(ack.learner) ? { learner: ack.learner } : {}),
        ...(e.installId === undefined && NONEMPTY_STRING(ack.installId) ? { installId: ack.installId } : {}),
        durability: 'durable',
        serverSeq: ack.serverSeq,
      };
    });
    return mergeEntryLists(updated, [], { preferIncomingPending: false });
  }

  async function sync({
    limit = 500,
    maxPages = 20,
    pushBatchSize = INTENT_JOURNAL_MAX_PUSH_BATCH,
    maxPushBytes = INTENT_JOURNAL_MAX_PUSH_BYTES,
    syncClient: overrideSyncClient = null,
    syncIntents: overrideSyncIntents = null,
  } = {}) {
    assertWritable();
    const activeClient = overrideSyncClient ?? syncClient;
    const activeSyncFn = overrideSyncIntents ?? syncIntents;
    if (!activeClient && typeof activeSyncFn !== 'function') {
      return readProjection();
    }
    // Serialize initial storage absorption & install rebind through mutationChain so
    // overlapping native appends and sync pulls NEVER clobber each other without Web Locks.
    const filterPending = (list) =>
      list.filter(
        (e) =>
          e &&
          e.durability === 'pending' &&
          (e.serverSeq === null || e.serverSeq === undefined) &&
          (!e.learner || e.learner === learner),
      );
    const initialSnapshot = await enqueueAsyncMutation((base) => {
      const rebound = rebindEntriesList(base.entries);
      if (!rebound.changed) {
        return {
          nextState: base,
          skipPersist: true,
          result: { pending: filterPending(base.entries), lastPulledSeq: base.lastPulledSeq },
        };
      }
      return {
        nextState: { ...base, entries: rebound.entries },
        result: { pending: filterPending(rebound.entries), lastPulledSeq: base.lastPulledSeq },
      };
    });
    const pending = initialSnapshot.pending;
    const oversizedThisSync = [];
    const pushChunks = chunkIntentPushBatches(pending, {
      maxCount: pushBatchSize,
      maxBytes: maxPushBytes,
      scope: activeClient?.scope ?? null,
      learner,
      installId: activeInstallId,
      onOversized: (entry, bytes, maxSingleBytes) => {
        oversizedThisSync.push({
          cmdId: NONEMPTY_STRING(entry?.cmdId) ? entry.cmdId : null,
          bodyHash: entryBodyHash(entry),
          bytes,
          maxBytes: maxSingleBytes,
          reason: 'intent-entry-exceeds-push-byte-cap',
        });
      },
    });
    quarantinedOversizedEntries = oversizedThisSync;

    if (activeClient) {
      let pushError = null;
      let serverUnsupported = false;
      // 1. Push pending local commands in chunks bounded by BOTH count <= 200 AND UTF-8 bytes <= 192 KiB;
      //    NEVER advance lastPulledSeq from push acks!
      if (pushChunks.length > 0) {
        try {
          for (const chunk of pushChunks) {
            const pushed = await activeClient.push(chunk);
            if (pushed?.supported === false) {
              serverUnsupported = true;
              break;
            }
            if (Array.isArray(pushed?.acks) && pushed.acks.length > 0) {
              await enqueueAsyncMutation((base) => ({
                nextState: {
                  ...base,
                  entries: applyAcksToEntryList(base.entries, pushed.acks),
                },
                result: null,
              }));
            }
          }
        } catch (error) {
          pushError = error;
        }
      }
      // 2. Always pull strictly from lastPulledSeq across partial pages even if a push batch failed!
      if (!serverUnsupported) {
        for (let page = 0; page < maxPages; page += 1) {
          const cursorBefore = lastPulledSeq;
          const pulled = await activeClient.pull({ after: cursorBefore, limit });
          if (pulled?.supported === false) break;
          const pageEntries = Array.isArray(pulled?.entries) ? pulled.entries : [];
          if (pageEntries.length === 0) break;
          const commitResult = await enqueueAsyncMutation((base) => {
            const merged = mergeRemoteEntriesIntoList(base.entries, pageEntries, base.lastPulledSeq);
            const nextCursor = merged.maxReturnedSeq > base.lastPulledSeq ? merged.maxReturnedSeq : base.lastPulledSeq;
            return {
              nextState: {
                ...base,
                entries: merged.entries,
                lastPulledSeq: nextCursor,
              },
              result: { nextPulled: merged.maxReturnedSeq, nextCursor },
            };
          });
          if (pulled.hasMore === false) break;
          if (commitResult.nextPulled <= cursorBefore && pulled.hasMore !== true) break;
          if (pulled.hasMore !== true && commitResult.nextCursor >= (pulled.headServerSeq ?? commitResult.nextCursor)) break;
        }
      }
      notify();
      if (pushError) throw pushError;
      return readProjection();
    }

    // Legacy / custom syncIntents adapter: chunk push by count & bytes AND serialize commits on mutationChain!
    let pushError = null;
    let chunkIndex = 0;
    for (let page = 0; page < maxPages; page += 1) {
      const batchPending = !pushError && chunkIndex < pushChunks.length ? pushChunks[chunkIndex++] : [];
      const cursorBefore = lastPulledSeq;
      let result;
      try {
        result = await activeSyncFn({ entries: batchPending, after: cursorBefore, limit });
      } catch (error) {
        if (batchPending.length > 0) {
          pushError = error;
          // Retry pull-only once even when push failed.
          result = await activeSyncFn({ entries: [], after: cursorBefore, limit });
        } else {
          throw error;
        }
      }
      if (result?.supported === false) break;
      const pageEntries = Array.isArray(result?.entries) ? result.entries : [];
      const acks = Array.isArray(result?.acks) ? result.acks : [];
      if (acks.length > 0 || pageEntries.length > 0) {
        await enqueueAsyncMutation((base) => {
          let nextEntries = applyAcksToEntryList(base.entries, acks);
          let nextCursor = base.lastPulledSeq;
          if (pageEntries.length > 0) {
            const merged = mergeRemoteEntriesIntoList(nextEntries, pageEntries, base.lastPulledSeq);
            nextEntries = merged.entries;
            if (merged.maxReturnedSeq > nextCursor) nextCursor = merged.maxReturnedSeq;
          }
          return {
            nextState: {
              ...base,
              entries: nextEntries,
              lastPulledSeq: nextCursor,
            },
            result: null,
          };
        });
      }
      const moreToPush = !pushError && chunkIndex < pushChunks.length;
      const head = result?.headServerSeq ?? lastPulledSeq;
      const moreToPull = result?.hasMore === true || (result?.hasMore !== false && pageEntries.length > 0 && lastPulledSeq < head);
      if (!moreToPush && !moreToPull) break;
    }
    notify();
    if (pushError) throw pushError;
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
    assertWritable();
    const prev = snapshotState();
    const stampedAt = now();
    drafts = Array.isArray(nextDrafts)
      ? nextDrafts.map((d) => {
          const copy = structuredClone(d);
          if (copy && NONEMPTY_STRING(copy.draftId)) {
            dirtyDraftIds.add(copy.draftId);
            if (!Number.isFinite(copy.updatedAt)) copy.updatedAt = stampedAt;
          }
          return copy;
        })
      : [];
    try {
      persist();
    } catch (error) {
      restoreState(prev);
      throw error;
    }
    notify();
    return readDrafts();
  }

  function updateDraft(draftId, patch) {
    assertWritable();
    const prev = snapshotState();
    let updated = null;
    const stampedAt = now();
    const exists = drafts.some((d) => d && d.draftId === draftId);
    if (exists) {
      drafts = drafts.map((draft) => {
        if (!draft || draft.draftId !== draftId) return draft;
        updated = { ...draft, ...structuredClone(patch), updatedAt: stampedAt };
        return updated;
      });
    } else if (NONEMPTY_STRING(draftId) && patch && typeof patch === 'object') {
      updated = { draftId, ...structuredClone(patch), updatedAt: stampedAt };
      drafts = [...drafts, updated];
    }
    if (updated) {
      dirtyDraftIds.add(draftId);
      try {
        persist();
      } catch (error) {
        restoreState(prev);
        throw error;
      }
      notify();
    }
    return updated ? structuredClone(updated) : null;
  }

  function updateDraftAsync(draftId, patch) {
    return enqueueAsyncMutation((base) => {
      let updated = null;
      const stampedAt = now();
      let nextDrafts = base.drafts;
      const exists = base.drafts.some((d) => d && d.draftId === draftId);
      if (exists) {
        nextDrafts = base.drafts.map((draft) => {
          if (!draft || draft.draftId !== draftId) return draft;
          updated = { ...draft, ...structuredClone(patch), updatedAt: stampedAt };
          return updated;
        });
      } else if (NONEMPTY_STRING(draftId) && patch && typeof patch === 'object') {
        updated = { draftId, ...structuredClone(patch), updatedAt: stampedAt };
        nextDrafts = [...base.drafts, updated];
      }
      if (!updated) return null;
      return {
        nextState: {
          ...base,
          drafts: nextDrafts,
        },
        result: structuredClone(updated),
        addedDirtyDraftIds: [draftId],
      };
    });
  }

  function dismissHistoricalPreview(keys = []) {
    assertWritable();
    const prev = snapshotState();
    historicalPreviewDismissed = true;
    const added = [];
    if (Array.isArray(keys) && keys.length > 0) {
      const merged = new Set(dismissedHistoricalKeys);
      for (const item of keys) {
        if (NONEMPTY_STRING(item)) {
          const norm = normalizeIntentText(item);
          merged.add(norm);
          locallyDismissedKeys.add(norm);
          added.push(norm);
        }
      }
      dismissedHistoricalKeys = [...merged].sort();
    }
    try {
      persist();
    } catch (error) {
      for (const k of added) locallyDismissedKeys.delete(k);
      restoreState(prev);
      throw error;
    }
    notify();
  }

  function dismissHistoricalPreviewAsync(keys = []) {
    return enqueueAsyncMutation((base) => {
      const merged = new Set(base.dismissedHistoricalKeys);
      const addedDismissedKeys = [];
      if (Array.isArray(keys) && keys.length > 0) {
        for (const item of keys) {
          if (NONEMPTY_STRING(item)) {
            const norm = normalizeIntentText(item);
            merged.add(norm);
            addedDismissedKeys.push(norm);
          }
        }
      }
      return {
        nextState: {
          ...base,
          historicalPreviewDismissed: true,
          dismissedHistoricalKeys: [...merged].sort(),
        },
        result: true,
        addedDismissedKeys,
      };
    });
  }

  function dispose() {
    if (activeEventTarget && typeof activeEventTarget.removeEventListener === 'function') {
      activeEventTarget.removeEventListener('storage', onStorageEvent);
    }
    listeners.clear();
  }

  return Object.freeze({
    storageKey: key,
    getInstallId: () => activeInstallId,
    rebindInstallation,
    readProjection,
    readEntries: () => entries.map(preserveOpaqueIntentEntry),
    readLastPulledSeq: () => lastPulledSeq,
    getLoadError: () => quarantinedError,
    isReadOnly: () => quarantinedError !== null,
    getPersistError: () => lastPersistError,
    getOversizedEntries: () => quarantinedOversizedEntries.map((item) => ({ ...item })),
    flush,
    append,
    appendAsync,
    appendBatch,
    appendBatchAsync,
    sync,
    readDrafts,
    setDrafts,
    updateDraft,
    updateDraftAsync,
    isHistoricalPreviewDismissed: () => historicalPreviewDismissed,
    readDismissedHistoricalKeys: () => [...dismissedHistoricalKeys],
    dismissHistoricalPreview,
    dismissHistoricalPreviewAsync,
    dispose,
    subscribe(listener) {
      if (typeof listener === 'function') listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  });
}
