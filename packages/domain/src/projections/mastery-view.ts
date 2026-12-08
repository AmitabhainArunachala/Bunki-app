/**
 * Unified Mastery View (`深さ` / G2 depth) — single pure projection across
 * `@bunki/domain`, Bunki Corridor (`wordDepth` / `cardDepth`), and shared study.
 *
 * Non-negotiable invariants:
 * - Five-level scale: `'unmet' | 'met' | 'again' | 'recalled' | 'owned'`.
 *   Never `'mastered'` (human label caps at `'なじみ'` / `'Familiar'`).
 * - `EncounterEvidence` (lookups / reading encounters) is strictly separate from
 *   `ScheduledRecallEvidence` (FSRS scheduled reviews). Encounters alone reach
 *   at most `'again'` (2+ distinct days), never `'recalled'` or `'owned'`.
 * - Scheduled recall requires exact lexical identity (`match === 'same'`),
 *   Review state (`state === 2` / `phase === 'review'`), FSRS-6 retrievability
 *   `>= 0.9` at the backward-clamped instant, and stability `>= 7` (`'recalled'`)
 *   or `>= 30` (`'owned'`).
 * - `"I know this"` (`said.value === 'known'`) lifts at most to `'again'`.
 * - `"Not yet"` (`said.value === 'not-yet'`) caps at `'again'` until an
 *   unrevoked Good (`3`) or Easy (`4`) scheduled review appears after
 *   `said.cursor`.
 * - Unresolved or mismatched lexical identity (`identity.kind === 'unresolved'`
 *   or `match === 'other'`) caps at `'met'` with `kept: false` (never rings).
 *
 * Pure kernel module: zero ambient clock/RNG/Date/platform imports.
 */

export const DEPTH_ORDER = Object.freeze([
  'unmet',
  'met',
  'again',
  'recalled',
  'owned',
] as const);

export type MasteryDepth = (typeof DEPTH_ORDER)[number];

export const DEPTH_RECALL_R = 0.9;
export const DEPTH_RECALLED_S = 7;
export const DEPTH_OWNED_S = 30;
export const FSRS6_DEFAULT_DECAY = 0.1542;

const MS_PER_DAY = 86_400_000;

export const DEPTH_NAMES: Readonly<Record<MasteryDepth, readonly [string, string]>> = Object.freeze({
  unmet: Object.freeze(['はじめて', 'New to you'] as const),
  met: Object.freeze(['出会った', 'Met'] as const),
  again: Object.freeze(['再会', 'Seen again'] as const),
  recalled: Object.freeze(['思い出せる', 'Recalled'] as const),
  owned: Object.freeze(['なじみ', 'Familiar'] as const),
});

export type MasteryIdentityKind = 'seq' | 'core' | 'text' | 'unresolved' | 'kanji' | 'task';
export type MasteryIdentityMatch = 'same' | 'compatible' | 'other' | 'unknown' | 'none';
export type MasteryCap = 'not-yet' | 'identity' | null;
export type MasterySaidValue = 'known' | 'not-yet';

export interface MasteryIdentity {
  readonly id: string;
  readonly kind: MasteryIdentityKind;
  readonly seq: string | null;
  readonly reading: string | null;
}

export interface MasterySaidRecord {
  readonly value: MasterySaidValue;
  readonly at?: number | string | null;
  readonly cursor: number;
}

export interface MasteryEncounterEntry {
  readonly days: number;
  readonly first?: number | null;
  readonly last?: number | null;
  readonly said?: MasterySaidRecord | null;
}

export interface MasteryCardLike {
  readonly state?: number | null;
  readonly phase?: 'new' | 'learning' | 'review' | 'relearning' | null;
  readonly stability?: number | null;
  readonly due?: string | number | null;
  readonly dueAt?: string | number | null;
  readonly last_review?: string | number | null;
  readonly lastReviewedAt?: string | number | null;
  readonly schedulerAnchorAt?: string | number | null;
}

export interface MasteryTakenRowLike {
  readonly t?: string;
  readonly id?: string;
  readonly cueReading?: string | null;
  readonly entrySeq?: string | null;
}

export interface MasterySharedReviewRowLike {
  readonly taskKey?: string;
  readonly rating?: number;
  readonly undoneAt?: string | number | null;
}

export interface MasterySharedCaptureRowLike {
  readonly targetTaskKey?: string | null;
  readonly surface?: string | null;
  readonly reading?: string | null;
  readonly at?: string | number | null;
  readonly createdAt?: string | number | null;
}

export interface MasteryRecordLike {
  readonly met?: {
    readonly v?: number;
    readonly entries?: Readonly<Record<string, MasteryEncounterEntry | null | undefined>>;
  } | null;
  readonly srs?: Readonly<Record<string, MasteryCardLike | null | undefined>> | null;
  readonly taken?: readonly MasteryTakenRowLike[] | null;
  readonly revlog?: readonly (readonly unknown[])[] | null;
  readonly tasks?: Readonly<Record<string, { readonly card?: MasteryCardLike | null } | null | undefined>> | null;
  readonly reviews?: readonly MasterySharedReviewRowLike[] | null;
  readonly captures?: readonly MasterySharedCaptureRowLike[] | null;
  readonly memoryStates?: Readonly<Record<string, MasteryCardLike | null | undefined>> | null;
}

export interface MasteryTarget {
  readonly t?: 'word' | 'kanji' | 'task';
  readonly kind?: 'word' | 'kanji' | 'task';
  readonly id?: string;
  readonly taskKey?: string;
  readonly contractId?: string;
  readonly seq?: string | number | null;
  readonly reading?: string | null;
  readonly identity?: MasteryIdentity | null;
  readonly cardIdentity?: MasteryIdentity | null;
  readonly match?: MasteryIdentityMatch;
  readonly key?: string;
  readonly skey?: string;
  readonly stored?: MasteryCardLike | null;
  readonly keptRow?: boolean;
  readonly hasTakenRow?: boolean;
  readonly held?: boolean;
  readonly met?: MasteryEncounterEntry | null;
  readonly retrievability?: number | null;
}

export interface MasteryViewParams {
  readonly recallThreshold?: number;
  readonly recalledStability?: number;
  readonly ownedStability?: number;
  readonly decay?: number;
  readonly w?: readonly number[];
}

export interface MasteryReviewSummary {
  readonly state: number;
  readonly stability: number;
  readonly r: number | null;
}

export interface MasteryViewResult {
  readonly depth: MasteryDepth;
  readonly kept: boolean;
  readonly otherKept: boolean;
  readonly match: MasteryIdentityMatch;
  readonly identity: MasteryIdentity;
  readonly key: string;
  readonly days: number;
  readonly first: number | null;
  readonly last: number | null;
  readonly said: MasterySaidValue | null;
  readonly review: MasteryReviewSummary | null;
  readonly cap: MasteryCap;
}

export function depthRank(depth: MasteryDepth): number {
  return DEPTH_ORDER.indexOf(depth);
}

export function deeperDepth(a: MasteryDepth, b: MasteryDepth): MasteryDepth {
  return depthRank(a) >= depthRank(b) ? a : b;
}

export function shallowerDepth(a: MasteryDepth, b: MasteryDepth): MasteryDepth {
  return depthRank(a) <= depthRank(b) ? a : b;
}

function ownsKey(obj: unknown, key: string): boolean {
  return obj !== null && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function roundTo(num: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

/** Pure katakana-to-hiragana conversion for lexical reading comparison. */
export function kataToHira(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out += code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : text[i] ?? '';
  }
  return out;
}

const ISO_DAYS_IN_MONTH: readonly number[] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ISO_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|([+-])(\d{2}):?(\d{2}))$/u;

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function monthDays(year: number, month: number): number {
  if (month === 2 && isLeap(year)) return 29;
  return ISO_DAYS_IN_MONTH[month - 1] ?? 0;
}

/** Proleptic Gregorian civil date to days since 1970-01-01 (Howard Hinnant). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

/**
 * Pure ISO-8601 / epoch-ms parser with zero ambient `Date` construction.
 * Returns UTC epoch milliseconds or `null` on invalid input.
 */
export function parseInstantToEpochMs(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = ISO_DATETIME_RE.exec(trimmed);
  if (match === null) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > monthDays(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const fracRaw = match[7] ?? '';
  const msText = fracRaw.length >= 3 ? fracRaw.slice(0, 3) : fracRaw.padEnd(3, '0');
  const ms = Number(msText);

  let offsetMinutes = 0;
  const tz = match[8];
  if (tz && tz !== 'Z') {
    const sign = match[9] === '-' ? -1 : 1;
    const tzH = Number(match[10]);
    const tzM = Number(match[11]);
    if (tzH > 23 || tzM > 59) return null;
    offsetMinutes = sign * (tzH * 60 + tzM);
  }

  const days = daysFromCivil(year, month, day);
  const utcMs =
    days * MS_PER_DAY +
    ((hour * 60 + minute - offsetMinutes) * 60 + second) * 1000 +
    ms;
  return Number.isFinite(utcMs) ? utcMs : null;
}

function normalizedCardState(card: MasteryCardLike): number {
  if (typeof card.state === 'number' && Number.isInteger(card.state)) return card.state;
  switch (card.phase) {
    case 'new':
      return 0;
    case 'learning':
      return 1;
    case 'review':
      return 2;
    case 'relearning':
      return 3;
    default:
      return 0;
  }
}

/**
 * Exact FSRS-6 present retrievability matching `ts-fsrs@5.4.1` `get_retrievability`,
 * with backward-clock clamp (`asOf < last_review` clamps to `last_review`).
 */
export function computeFsrsRetrievability(
  card: MasteryCardLike | null | undefined,
  asOf: number | string,
  params?: MasteryViewParams,
): number | null {
  if (!card) return null;
  const dueRaw = card.due ?? card.dueAt;
  const lastRaw = card.last_review ?? card.schedulerAnchorAt ?? card.lastReviewedAt;
  if (lastRaw == null || dueRaw == null) return null;

  const dueMs = parseInstantToEpochMs(dueRaw);
  const lastMs = parseInstantToEpochMs(lastRaw);
  const asOfMs = parseInstantToEpochMs(asOf);
  if (dueMs === null || lastMs === null || asOfMs === null) return null;

  const state = normalizedCardState(card);
  if (state === 0) return 0;

  const stability = typeof card.stability === 'number' && Number.isFinite(card.stability)
    ? card.stability
    : 0;
  if (stability <= 0) return null;

  const clampedMs = asOfMs < lastMs ? lastMs : asOfMs;
  const elapsedDays = Math.max(Math.floor((clampedMs - lastMs) / MS_PER_DAY), 0);

  const w20 =
    Array.isArray(params?.w) && typeof params.w[20] === 'number' && Number.isFinite(params.w[20])
      ? params.w[20]
      : typeof params?.decay === 'number' && Number.isFinite(params.decay)
        ? params.decay
        : FSRS6_DEFAULT_DECAY;
  const decay = -w20;
  const factor = roundTo(Math.exp(Math.pow(decay, -1) * Math.log(0.9)) - 1, 8);
  const roundedS = Number(stability.toFixed(8));
  if (roundedS <= 0) return null;
  const r = roundTo(Math.pow(1 + (factor * elapsedDays) / roundedS, decay), 8);
  return Number.isFinite(r) ? r : null;
}

/**
 * `"Not yet"` holds until an unrevoked Good (`3`) or Easy (`4`) scheduled review
 * for the same key is appended at or after `cursor`.
 * Hard (`2`), Again (`1`), revoked reviews, and ungraded drills release nothing.
 */
export function notYetReleased(
  record: MasteryRecordLike | null | undefined,
  skey: string,
  cursor: number,
  taskKey?: string | null,
): boolean {
  if (!record) return false;
  const start = Math.max(0, Number.isFinite(cursor) ? Math.floor(cursor) : 0);

  if (Array.isArray(record.revlog)) {
    const revoked = new Set<number>();
    for (const row of record.revlog) {
      if (Array.isArray(row) && row[1] === skey && row[2] === 0 && typeof row[3] === 'number') {
        revoked.add(row[3]);
      }
    }
    for (let at = start; at < record.revlog.length; at += 1) {
      const row = record.revlog[at];
      if (
        Array.isArray(row) &&
        row[1] === skey &&
        (row[2] === 3 || row[2] === 4) &&
        !revoked.has(at)
      ) {
        return true;
      }
    }
  }

  if (Array.isArray(record.reviews) && (taskKey || skey)) {
    const matchKey = taskKey || skey;
    for (let at = start; at < record.reviews.length; at += 1) {
      const row = record.reviews[at];
      if (
        row &&
        row.taskKey === matchKey &&
        (row.rating === 3 || row.rating === 4) &&
        !row.undoneAt
      ) {
        return true;
      }
    }
  }

  return false;
}

function defaultEncounterKey(identity: MasteryIdentity): string {
  return JSON.stringify([1, 'word', identity.id, identity.kind, identity.seq, identity.reading]);
}

function compareIdentity(
  node: MasteryIdentity,
  card: MasteryIdentity | null,
): MasteryIdentityMatch {
  if (node.kind === 'unresolved') return 'unknown';
  if (!card || card.kind === 'unresolved') return 'unknown';
  if (node.kind === 'seq' && card.kind === 'seq') {
    if (node.seq !== card.seq) return 'other';
    if (node.reading && card.reading && kataToHira(node.reading) !== kataToHira(card.reading)) {
      return 'other';
    }
    return 'same';
  }
  if (node.kind === 'core' && card.kind === 'core') {
    if (node.reading && card.reading && kataToHira(node.reading) !== kataToHira(card.reading)) {
      return 'other';
    }
    return 'same';
  }
  if (node.reading && card.reading) {
    return kataToHira(node.reading) === kataToHira(card.reading) ? 'compatible' : 'other';
  }
  return 'unknown';
}

function deriveCaptureEncounter(
  record: MasteryRecordLike | null | undefined,
  taskKey: string | null,
  surface: string | null,
  reading: string | null,
): MasteryEncounterEntry | null {
  if (!Array.isArray(record?.captures) || record.captures.length === 0) return null;
  const readingNorm = reading ? kataToHira(reading) : null;
  const dayOrdinals: number[] = [];
  for (const cap of record.captures) {
    if (!cap) continue;
    const matchesTask = taskKey !== null && cap.targetTaskKey === taskKey;
    const matchesSurface =
      surface !== null &&
      cap.surface === surface &&
      (!readingNorm || !cap.reading || kataToHira(cap.reading) === readingNorm);
    if (!matchesTask && !matchesSurface) continue;
    const ms = parseInstantToEpochMs(cap.at ?? cap.createdAt);
    if (ms !== null) {
      dayOrdinals.push(Math.floor(ms / MS_PER_DAY));
    }
  }
  if (dayOrdinals.length === 0) return null;
  const uniqueDays = [...new Set(dayOrdinals)].sort((a, b) => a - b);
  return {
    days: uniqueDays.length,
    first: uniqueDays[0] ?? null,
    last: uniqueDays[uniqueDays.length - 1] ?? null,
    said: null,
  };
}

/**
 * Pure, deterministic mastery/depth projection (`深さ`) across all surfaces.
 *
 * Accepts:
 * - Corridor word/kanji nodes (pre-resolved or raw) + Corridor record
 * - Shared-study task keys + canonical FSRS projection (`tasks`, `reviews`, `captures`)
 * - `@bunki/domain` contract IDs + `memoryStates`
 */
export function masteryView(
  target: MasteryTarget | null | undefined,
  record: MasteryRecordLike | null | undefined,
  params?: MasteryViewParams,
  asOf: number | string = 0,
): MasteryViewResult | null {
  if (!target) return null;

  const recallR =
    typeof params?.recallThreshold === 'number' && Number.isFinite(params.recallThreshold)
      ? params.recallThreshold
      : DEPTH_RECALL_R;
  const recalledS =
    typeof params?.recalledStability === 'number' && Number.isFinite(params.recalledStability)
      ? params.recalledStability
      : DEPTH_RECALLED_S;
  const ownedS =
    typeof params?.ownedStability === 'number' && Number.isFinite(params.ownedStability)
      ? params.ownedStability
      : DEPTH_OWNED_S;

  const targetKind = target.t ?? target.kind ?? (target.taskKey ? 'task' : 'word');

  // --- Kanji path (unifies Corridor `cardDepth` for kanji under the same law) ---
  if (targetKind === 'kanji') {
    const id = isNonEmptyString(target.id) ? target.id : '';
    if (!id) return null;
    const skey = target.skey ?? `kanji:${id}`;
    const stored =
      target.stored !== undefined
        ? target.stored
        : isPlainRecord(record?.srs) && ownsKey(record.srs, skey) && isPlainRecord(record.srs[skey])
          ? (record.srs[skey] as MasteryCardLike)
          : target.taskKey && record?.tasks && ownsKey(record.tasks, target.taskKey)
            ? record.tasks[target.taskKey]?.card ?? null
            : target.contractId && record?.memoryStates && ownsKey(record.memoryStates, target.contractId)
              ? record.memoryStates[target.contractId] ?? null
              : null;
    const takenRow =
      (Array.isArray(record?.taken)
        ? record.taken.find((row) => row?.t === 'kanji' && row.id === id)
        : null) ?? null;
    const keptRow = target.keptRow !== undefined ? target.keptRow : takenRow !== null;
    const identity: MasteryIdentity = target.identity ?? {
      id,
      kind: 'kanji',
      seq: target.seq != null && String(target.seq) !== '' ? String(target.seq) : null,
      reading: isNonEmptyString(target.reading) ? kataToHira(target.reading) : null,
    };
    const key = target.key ?? JSON.stringify([1, 'kanji', id, identity.seq, identity.reading]);

    const shownReading = isNonEmptyString(target.reading) ? kataToHira(target.reading) : '';
    const identityMismatch =
      (shownReading !== '' &&
        isNonEmptyString(takenRow?.cueReading) &&
        kataToHira(takenRow.cueReading) !== shownReading) ||
      (target.seq != null &&
        String(target.seq) !== '' &&
        isNonEmptyString(takenRow?.entrySeq) &&
        takenRow.entrySeq !== String(target.seq));

    if (!stored) {
      return {
        depth: keptRow ? 'met' : 'unmet',
        kept: keptRow && !identityMismatch,
        otherKept: keptRow && identityMismatch,
        match: keptRow ? (identityMismatch ? 'other' : 'same') : 'none',
        identity,
        key,
        days: 0,
        first: null,
        last: null,
        said: null,
        review: null,
        cap: null,
      };
    }

    const state = normalizedCardState(stored);
    const stability =
      typeof stored.stability === 'number' && Number.isFinite(stored.stability)
        ? stored.stability
        : 0;
    const r =
      target.retrievability !== undefined
        ? target.retrievability
        : computeFsrsRetrievability(stored, asOf, params);

    if (identityMismatch) {
      return {
        depth: 'met',
        kept: false,
        otherKept: keptRow,
        match: 'other',
        identity,
        key,
        days: 0,
        first: null,
        last: null,
        said: null,
        review: null,
        cap: 'identity',
      };
    }

    let depth: MasteryDepth;
    if (state === 0) {
      depth = 'met';
    } else if (state !== 2) {
      depth = 'again';
    } else if (r === null || r < recallR) {
      depth = 'again';
    } else if (stability >= ownedS) {
      depth = 'owned';
    } else if (stability >= recalledS) {
      depth = 'recalled';
    } else {
      depth = 'again';
    }

    return {
      depth,
      kept: keptRow,
      otherKept: false,
      match: 'same',
      identity,
      key,
      days: 0,
      first: null,
      last: null,
      said: null,
      review: { state, stability, r },
      cap: null,
    };
  }

  // --- Word / Shared-Study Task path (exact G2 `深さ` law) ---
  const id = isNonEmptyString(target.identity?.id)
    ? target.identity.id
    : isNonEmptyString(target.id)
      ? target.id
      : isNonEmptyString(target.taskKey)
        ? target.taskKey
        : isNonEmptyString(target.contractId)
          ? target.contractId
          : '';
  if (!id) return null;

  const taskKey = isNonEmptyString(target.taskKey) ? target.taskKey : null;
  const identity: MasteryIdentity = target.identity ?? {
    id,
    kind:
      target.seq != null && String(target.seq) !== ''
        ? 'seq'
        : taskKey
          ? 'task'
          : isNonEmptyString(target.reading)
            ? 'text'
            : 'core',
    seq: target.seq != null && String(target.seq) !== '' ? String(target.seq) : null,
    reading: isNonEmptyString(target.reading) ? kataToHira(target.reading) : null,
  };

  const key = target.key ?? defaultEncounterKey(identity);
  const skey = target.skey ?? (taskKey ?? `word:${identity.id}`);

  const stored =
    target.stored !== undefined
      ? target.stored
      : isPlainRecord(record?.srs) && ownsKey(record.srs, skey) && isPlainRecord(record.srs[skey])
        ? (record.srs[skey] as MasteryCardLike)
        : taskKey && record?.tasks && ownsKey(record.tasks, taskKey)
          ? record.tasks[taskKey]?.card ?? null
          : target.contractId &&
              record?.memoryStates &&
              ownsKey(record.memoryStates, target.contractId)
            ? record.memoryStates[target.contractId] ?? null
            : null;

  const takenRow =
    Array.isArray(record?.taken)
      ? record.taken.find((row) => row?.t === 'word' && row.id === identity.id) ?? null
      : null;
  const hasTakenRow = target.hasTakenRow !== undefined ? target.hasTakenRow : takenRow !== null;
  const keptRow =
    target.keptRow !== undefined ? target.keptRow : hasTakenRow || Boolean(taskKey && stored);
  const held =
    target.held !== undefined ? target.held : keptRow || stored !== null;

  let match: MasteryIdentityMatch;
  if (target.match !== undefined) {
    match = target.match;
  } else if (!held) {
    match = 'none';
  } else if (target.cardIdentity !== undefined) {
    match = compareIdentity(identity, target.cardIdentity);
  } else if (takenRow) {
    const shownReading = identity.reading ? kataToHira(identity.reading) : '';
    const readingMismatch =
      shownReading !== '' &&
      isNonEmptyString(takenRow.cueReading) &&
      kataToHira(takenRow.cueReading) !== shownReading;
    const seqMismatch =
      identity.seq !== null &&
      isNonEmptyString(takenRow.entrySeq) &&
      takenRow.entrySeq !== identity.seq;
    match = readingMismatch || seqMismatch ? 'other' : 'same';
  } else {
    match = identity.kind === 'unresolved' ? 'unknown' : 'same';
  }

  let met: MasteryEncounterEntry | null;
  if (target.met !== undefined) {
    met = target.met;
  } else if (
    record?.met &&
    (record.met.v === undefined || record.met.v === 1) &&
    isPlainRecord(record.met.entries) &&
    ownsKey(record.met.entries, key) &&
    isPlainRecord(record.met.entries[key])
  ) {
    met = record.met.entries[key] as MasteryEncounterEntry;
  } else if (
    record?.met &&
    (record.met.v === undefined || record.met.v === 1) &&
    isPlainRecord(record.met.entries) &&
    ownsKey(record.met.entries, skey) &&
    isPlainRecord(record.met.entries[skey])
  ) {
    met = record.met.entries[skey] as MasteryEncounterEntry;
  } else {
    met = deriveCaptureEncounter(record, taskKey, identity.id, identity.reading);
  }

  const days =
    met && typeof met.days === 'number' && Number.isFinite(met.days) && met.days > 0
      ? Math.floor(met.days)
      : 0;
  let depth: MasteryDepth = days >= 2 ? 'again' : days >= 1 ? 'met' : 'unmet';
  let review: MasteryReviewSummary | null = null;

  if (match === 'same' && stored) {
    const state = normalizedCardState(stored);
    const stability =
      typeof stored.stability === 'number' && Number.isFinite(stored.stability)
        ? stored.stability
        : 0;
    const r =
      target.retrievability !== undefined
        ? target.retrievability
        : computeFsrsRetrievability(stored, asOf, params);
    review = { state, stability, r };
    const recalling = state === 2 && r !== null && r >= recallR;
    const scheduledDepth: MasteryDepth =
      recalling && stability >= ownedS
        ? 'owned'
        : recalling && stability >= recalledS
          ? 'recalled'
          : state >= 1
            ? 'again'
            : 'met';
    depth = deeperDepth(depth, scheduledDepth);
  } else if (match === 'same' && hasTakenRow) {
    depth = deeperDepth(depth, 'met');
  }

  const said = met && isPlainRecord(met.said) ? (met.said as MasterySaidRecord) : null;
  if (said?.value === 'known') {
    depth = deeperDepth(depth, 'again');
  }

  let cap: MasteryCap = null;
  if (
    said?.value === 'not-yet' &&
    !(match === 'same' && notYetReleased(record, skey, said.cursor, taskKey))
  ) {
    if (depthRank(depth) > depthRank('again')) cap = 'not-yet';
    depth = shallowerDepth(depth, 'again');
  }

  if (identity.kind === 'unresolved' || match === 'other') {
    if (depthRank(depth) > depthRank('met')) cap = 'identity';
    depth = shallowerDepth(depth, 'met');
  }

  return {
    depth,
    kept: keptRow && (match === 'same' || match === 'compatible'),
    otherKept: keptRow && match === 'other',
    match,
    identity,
    key,
    days,
    first: met?.first ?? null,
    last: met?.last ?? null,
    said: said?.value ?? null,
    review,
    cap,
  };
}
