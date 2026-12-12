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

import type { DomainEvent } from '../events/catalog.ts';
import { replay } from '../replay/replay.ts';

export const DEPTH_ORDER = Object.freeze(['unmet', 'met', 'again', 'recalled', 'owned'] as const);

export type MasteryDepth = (typeof DEPTH_ORDER)[number];

export const DEPTH_RECALL_R = 0.9;
export const DEPTH_RECALLED_S = 7;
export const DEPTH_OWNED_S = 30;
export const FSRS6_DEFAULT_DECAY = 0.1542;

const MS_PER_DAY = 86_400_000;

export const DEPTH_NAMES: Readonly<Record<MasteryDepth, readonly [string, string]>> = Object.freeze(
  {
    unmet: Object.freeze(['はじめて', 'New to you'] as const),
    met: Object.freeze(['出会った', 'Met'] as const),
    again: Object.freeze(['再会', 'Seen again'] as const),
    recalled: Object.freeze(['思い出せる', 'Recalled'] as const),
    owned: Object.freeze(['なじみ', 'Familiar'] as const),
  },
);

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
  readonly effectiveRating?: number;
  readonly rawRating?: number;
  readonly undoneAt?: string | number | null;
  readonly ts?: string | number | null;
  readonly occurredAt?: string | number | null;
  readonly at?: string | number | null;
}

export interface MasteryDomainGateDecisionLike {
  readonly eventId?: string;
  readonly type?: string;
  readonly contractId?: string | null;
  readonly admitted?: boolean;
  readonly reason?: string | null;
  readonly effectiveGrade?: string | null;
  readonly at?: string | number | null;
  readonly occurredAt?: string | number | null;
}

export interface MasteryDomainObservationLike {
  readonly eventId?: string;
  readonly type?: string;
  readonly tier?: string | null;
  readonly at?: string | number | null;
  readonly contractId?: string | null;
  readonly superseded?: boolean;
  readonly targetId?: string | null;
  readonly targetRef?: { readonly targetType?: string; readonly targetId?: string } | null;
  readonly componentIds?: readonly string[] | null;
  readonly surface?: string | null;
  readonly reading?: string | null;
}

export interface MasteryDomainContractLike {
  readonly contractId?: string;
  readonly targetComponentId?: string;
  readonly skill?: string;
}

export interface MasteryDomainEventLike {
  readonly eventId?: string;
  readonly type?: string;
  readonly contractId?: string | null;
  readonly targetComponentId?: string | null;
  readonly skill?: string | null;
  readonly responseModality?: string | null;
  readonly acceptedAnswers?: readonly string[] | null;
  readonly rubricId?: string | null;
  readonly rubricVersion?: string | null;
  readonly hintPolicy?: { readonly hintsAllowed?: boolean; readonly maxHints?: number } | null;
  readonly tier?: string | null;
  readonly grade?: string | null;
  readonly effectiveGrade?: string | null;
  readonly userConfirmedEasy?: boolean;
  readonly revealedBeforeRecall?: boolean;
  readonly supersededEventId?: string;
  readonly threadId?: string | null;
  readonly text?: string | null;
  readonly span?: { readonly start?: number; readonly end?: number } | null;
  readonly to?: string | null;
  readonly occurredAt?: string | number | null;
  readonly ts?: string | number | null;
  readonly targetRef?: { readonly targetType?: string; readonly targetId?: string } | null;
  readonly componentIds?: readonly string[] | null;
  readonly surface?: string | null;
  readonly reading?: string | null;
}

export interface MasterySharedCaptureRowLike {
  readonly targetTaskKey?: string | null;
  readonly contractId?: string | null;
  readonly surface?: string | null;
  readonly reading?: string | null;
  readonly ts?: string | number | null;
  readonly occurredAt?: string | number | null;
  readonly at?: string | number | null;
  readonly createdAt?: string | number | null;
}

export interface MasteryRecordLike {
  readonly met?: {
    readonly version?: number;
    readonly v?: number;
    readonly entries?: Readonly<Record<string, MasteryEncounterEntry | null | undefined>>;
  } | null;
  readonly srs?: Readonly<Record<string, MasteryCardLike | null | undefined>> | null;
  readonly taken?: readonly MasteryTakenRowLike[] | null;
  readonly revlog?: readonly (readonly unknown[])[] | null;
  readonly tasks?: Readonly<
    Record<string, { readonly card?: MasteryCardLike | null } | null | undefined>
  > | null;
  readonly reviews?: readonly MasterySharedReviewRowLike[] | null;
  readonly captures?: readonly MasterySharedCaptureRowLike[] | null;
  readonly memoryStates?:
    | readonly (MasteryCardLike & { readonly contractId?: string })[]
    | Readonly<Record<string, MasteryCardLike | null | undefined>>
    | null;
  readonly contracts?: readonly MasteryDomainContractLike[] | null;
  readonly gateDecisions?: readonly MasteryDomainGateDecisionLike[] | null;
  readonly observations?: readonly MasteryDomainObservationLike[] | null;
  readonly events?: readonly MasteryDomainEventLike[] | null;
}

export interface MasteryTarget {
  readonly t?: 'word' | 'kanji' | 'task';
  readonly kind?: 'word' | 'kanji' | 'task';
  readonly id?: string;
  readonly taskKey?: string;
  readonly contractId?: string;
  readonly componentId?: string;
  readonly targetComponentId?: string;
  readonly lexemeId?: string;
  readonly wordId?: string;
  readonly kanjiId?: string;
  readonly threadId?: string;
  readonly surface?: string;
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
    out += code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : (text[i] ?? '');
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
    days * MS_PER_DAY + ((hour * 60 + minute - offsetMinutes) * 60 + second) * 1000 + ms;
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

  const stability =
    typeof card.stability === 'number' && Number.isFinite(card.stability) ? card.stability : 0;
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

function findMemoryState(
  memoryStates: MasteryRecordLike['memoryStates'],
  contractId: string | undefined,
): MasteryCardLike | null {
  if (!memoryStates || !isNonEmptyString(contractId)) return null;
  if (Array.isArray(memoryStates)) {
    for (const row of memoryStates) {
      if (row && row.contractId === contractId) return row;
    }
    return null;
  }
  if (isPlainRecord(memoryStates) && ownsKey(memoryStates, contractId)) {
    const candidate = memoryStates[contractId];
    return isPlainRecord(candidate) ? (candidate as MasteryCardLike) : null;
  }
  return null;
}

/**
 * `"Not yet"` holds until an unrevoked Good (`3` / `'good'`) or Easy (`4` / `'easy'`)
 * scheduled review for the same key is appended after `said`:
 * - Corridor `revlog` compares by array index `>= cursor` (exact Corridor parity).
 * - Shared-study `reviews` and `@bunki/domain` `gateDecisions` / `events` are separate
 *   logs and compare strictly by timestamp (`occurredAt > saidAt`), NEVER indexing them
 *   with Corridor's `revlog` cursor.
 * - Domain evidence requires gate admission (`admitted === true`); unconfirmed `easy`
 *   (rejected by `gate.ts:323`) or reveal-forced reviews NEVER release `"Not yet"`.
 */
export function notYetReleased(
  record: MasteryRecordLike | null | undefined,
  skey: string,
  cursor: number,
  taskKey?: string | null,
  contractId?: string | null,
  saidAt?: number | string | null,
): boolean {
  if (!record) return false;
  const start = Math.max(0, Number.isFinite(cursor) ? Math.floor(cursor) : 0);
  const saidAtMs = parseInstantToEpochMs(saidAt);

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
    const revStart = saidAtMs !== null ? 0 : start;
    for (let at = revStart; at < record.reviews.length; at += 1) {
      const row = record.reviews[at];
      const grade = row?.effectiveRating ?? row?.rating;
      if (row && row.taskKey === matchKey && (grade === 3 || grade === 4) && !row.undoneAt) {
        const rowTs = parseInstantToEpochMs(row.ts ?? row.occurredAt ?? row.at);
        if (saidAtMs === null) {
          return true;
        }
        // Item 7: Never use array position (`at >= start`) to guess temporal order for undated
        // shared-study rows against a timestamped "Not yet"; require a valid timestamp strictly after `saidAt`.
        if (rowTs !== null && rowTs > saidAtMs) {
          return true;
        }
      }
    }
  }

  const domainContractId = contractId ?? taskKey ?? skey;
  if (isNonEmptyString(domainContractId)) {
    const supersededIds = new Set<string>();
    const timeByEventId = new Map<string, number>();
    if (Array.isArray(record.observations)) {
      for (const obs of record.observations) {
        if (!obs || !isNonEmptyString(obs.eventId)) continue;
        if (obs.superseded === true) supersededIds.add(obs.eventId);
        const ms = parseInstantToEpochMs(obs.at);
        if (ms !== null) timeByEventId.set(obs.eventId, ms);
      }
    }
    if (Array.isArray(record.events)) {
      for (const ev of record.events) {
        if (!ev) continue;
        if (ev.type === 'EvidenceSuperseded' && isNonEmptyString(ev.supersededEventId)) {
          supersededIds.add(ev.supersededEventId);
        }
        if (isNonEmptyString(ev.eventId)) {
          const ms = parseInstantToEpochMs(ev.occurredAt ?? ev.ts);
          if (ms !== null && !timeByEventId.has(ev.eventId)) {
            timeByEventId.set(ev.eventId, ms);
          }
        }
      }
    }

    const hasAdmittedReviewDecision = (
      decisions: readonly {
        readonly eventId?: string | null;
        readonly type?: string | null;
        readonly contractId?: string | null;
        readonly admitted?: boolean | null;
        readonly effectiveGrade?: string | null;
        readonly occurredAt?: string | number | null;
        readonly at?: string | number | null;
      }[],
      obsTimeByEventId: Map<string, number>,
      obsSupersededIds: Set<string>,
    ): boolean => {
      for (const dec of decisions) {
        if (
          !dec ||
          dec.type !== 'ReviewGraded' ||
          dec.admitted !== true ||
          dec.contractId !== domainContractId ||
          (dec.effectiveGrade !== 'good' && dec.effectiveGrade !== 'easy')
        ) {
          continue;
        }
        if (isNonEmptyString(dec.eventId) && obsSupersededIds.has(dec.eventId)) continue;
        const decMs =
          parseInstantToEpochMs(dec.occurredAt ?? dec.at) ??
          (isNonEmptyString(dec.eventId) ? (obsTimeByEventId.get(dec.eventId) ?? null) : null);
        if (saidAtMs === null || (decMs !== null && decMs > saidAtMs)) {
          return true;
        }
      }
      return false;
    };

    // When domain gateDecisions are present, the evidence gate is authoritative:
    // ONLY admitted Good/Easy decisions (never rejected/unconfirmed Easy) release "Not yet".
    if (Array.isArray(record.gateDecisions)) {
      return hasAdmittedReviewDecision(record.gateDecisions, timeByEventId, supersededIds);
    }

    // Events-only path when gateDecisions were not supplied: delegate directly to real `replay()`
    // so "Not yet" release agrees 100% with the authoritative evidence gate (thread capture &
    // promotion-skill activation, whole-text capture without span, contract validation,
    // tier-A requirement, revealedBeforeRecall, unconfirmed Easy, and supersession).
    if (Array.isArray(record.events)) {
      try {
        const replayed = replay(record.events as readonly DomainEvent[]);
        const replayedSuperseded = new Set<string>(supersededIds);
        const replayedTimes = new Map<string, number>(timeByEventId);
        for (const obs of replayed.observations) {
          if (obs.superseded) replayedSuperseded.add(obs.eventId);
          const ms = parseInstantToEpochMs(obs.at);
          if (ms !== null) replayedTimes.set(obs.eventId, ms);
        }
        return hasAdmittedReviewDecision(replayed.gateDecisions, replayedTimes, replayedSuperseded);
      } catch {
        // Fail closed if the supplied event log is incomplete or fails replay invariants.
        return false;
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
  const nodeReading = isNonEmptyString(node.reading) ? kataToHira(node.reading) : null;
  const cardReading = isNonEmptyString(card.reading) ? kataToHira(card.reading) : null;
  const readings: 'same' | 'other' | 'unknown' =
    nodeReading && cardReading ? (nodeReading === cardReading ? 'same' : 'other') : 'unknown';
  if (readings === 'other') return 'other';
  if (node.kind === 'seq' && card.kind === 'seq') {
    if (node.seq !== card.seq) return 'other';
    // Mirrors Corridor `depthIdentityMatch` (drift.mjs:940): matching seq with a missing reading
    // is 'compatible' (never 'same'), so scheduled review stays capped until reading is established.
    return readings === 'same' ? 'same' : 'compatible';
  }
  if (node.kind === 'core' && card.kind === 'core') {
    return 'same';
  }
  if (node.kind === 'text' && card.kind === 'text') {
    return readings === 'same' ? 'same' : 'unknown';
  }
  if (readings !== 'same') return 'unknown';
  return 'compatible';
}

function deriveCaptureEncounter(
  record: MasteryRecordLike | null | undefined,
  taskKey: string | null,
  contractId: string | null,
  surface: string | null,
  reading: string | null,
  target?: MasteryTarget | null,
  identity?: MasteryIdentity | null,
): MasteryEncounterEntry | null {
  const readingNorm = reading ? kataToHira(reading) : null;
  const dayOrdinals: number[] = [];

  if (Array.isArray(record?.captures) && record.captures.length > 0) {
    for (const cap of record.captures) {
      if (!cap) continue;
      const matchesTask = taskKey !== null && cap.targetTaskKey === taskKey;
      const matchesContract = contractId !== null && cap.contractId === contractId;
      const matchesSurface =
        surface !== null &&
        cap.surface === surface &&
        (!readingNorm || !cap.reading || kataToHira(cap.reading) === readingNorm);
      if (!matchesTask && !matchesContract && !matchesSurface) continue;
      const ms = parseInstantToEpochMs(cap.ts ?? cap.occurredAt ?? cap.at ?? cap.createdAt);
      if (ms !== null) {
        dayOrdinals.push(Math.floor(ms / MS_PER_DAY));
      }
    }
  }

  // Collect typed canonical identifiers so real `@bunki/domain`
  // `LookupFrictionLogged` & `ExposureLogged` observations (which carry `contractId: null`
  // per replay.ts:381,399) match BOTH targetType AND targetId cleanly — ensuring e.g.
  // a kanji lookup `{ targetType: 'kanji', targetId: '日' }` NEVER credits word `日`/`ひ`.
  const targetIds = new Set<string>();
  const componentTargetIds = new Set<string>();
  const threadTargetIds = new Set<string>();
  const addId = (value: unknown) => {
    if (isNonEmptyString(value)) targetIds.add(value);
  };
  const addComponentId = (value: unknown) => {
    if (isNonEmptyString(value)) {
      componentTargetIds.add(value);
    }
  };
  const addThreadId = (value: unknown) => {
    if (isNonEmptyString(value)) {
      threadTargetIds.add(value);
    }
  };
  addId(surface);
  // Build lookup entity targetIds strictly from explicit entity fields (NEVER adding contractId or taskKey,
  // and NEVER stripping an explicit target.id or lexical target.identity.id whose value equals contractId!).
  // Exclude only synthetic non-lexical identities ('task' | 'unresolved'); 'seq' now ONLY represents
  // genuine lexical entity IDs since bare { contractId, seq } emits kind: 'task'.
  const isNonLexicalIdentityKind = (k: unknown): boolean => k === 'task' || k === 'unresolved';
  if (target?.identity && !isNonLexicalIdentityKind(target.identity.kind)) {
    addId(target.identity.id);
  }
  if (isNonEmptyString(identity?.seq)) {
    targetIds.add(identity.seq);
    targetIds.add(`jmdict:${identity.seq}`);
  }
  addId(target?.id);
  addId(target?.surface);
  addComponentId(target?.componentId);
  addComponentId(target?.targetComponentId);
  addId(target?.lexemeId);
  addId(target?.wordId);
  addId(target?.kanjiId);
  addThreadId(target?.threadId);
  if (contractId !== null && Array.isArray(record?.contracts)) {
    for (const c of record.contracts) {
      if (c && c.contractId === contractId) {
        addComponentId(c.targetComponentId);
      }
    }
  }

  // Only accept explicit entity kinds ('kanji' | 'word' | 'grammar'); treat 'task' (which
  // masteryView itself emits on result.identity.kind when contractId is present!) identically
  // to an omitted kind -> default 'word', guaranteeing idempotency across `{ ...t, identity: direct.identity }`.
  const explicitEntityKind = (k: unknown): 'kanji' | 'word' | 'grammar' | null =>
    k === 'kanji' || k === 'word' || k === 'grammar' ? k : null;
  const normalizedKind: 'kanji' | 'word' | 'grammar' =
    explicitEntityKind(target?.t) ??
    explicitEntityKind(target?.kind) ??
    explicitEntityKind(target?.identity?.kind) ??
    'word';
  const isKanjiTarget = normalizedKind === 'kanji';
  const isWordTarget = normalizedKind === 'word';
  const matchesTargetRef = (
    ref: { readonly targetType?: string; readonly targetId?: string } | null | undefined,
  ): boolean => {
    if (!ref || !isNonEmptyString(ref.targetId) || !isNonEmptyString(ref.targetType)) {
      return false;
    }
    const refType = ref.targetType;
    const refId = ref.targetId;
    if (refType === 'thread') {
      return threadTargetIds.has(refId);
    }
    if (refType === 'component') {
      return componentTargetIds.has(refId);
    }
    if (isKanjiTarget) {
      return refType === 'kanji' && (targetIds.has(refId) || componentTargetIds.has(refId));
    }
    if (isWordTarget) {
      // Strictly isolate kanji and grammar lookups from word targets; match lexeme/sense/expression/reading
      // strictly against entity IDs (never unrelated threadId or componentId).
      if (refType === 'kanji' || refType === 'grammar_construction') {
        return false;
      }
      return (
        (refType === 'lexeme' ||
          refType === 'sense' ||
          refType === 'expression' ||
          refType === 'reading') &&
        targetIds.has(refId)
      );
    }
    // Grammar target: strictly isolate kanji lookups from grammar targets.
    return refType === 'grammar_construction' && targetIds.has(refId);
  };

  const eventById = new Map<string, MasteryDomainEventLike>();
  const supersededIds = new Set<string>();
  if (Array.isArray(record?.events)) {
    for (const ev of record.events) {
      if (!ev) continue;
      if (isNonEmptyString(ev.eventId)) eventById.set(ev.eventId, ev);
      if (ev.type === 'EvidenceSuperseded' && isNonEmptyString(ev.supersededEventId)) {
        supersededIds.add(ev.supersededEventId);
      }
    }
  }

  const matchesDomainEncounterPayload = (
    item:
      | {
          readonly contractId?: string | null;
          readonly targetId?: string | null;
          readonly targetRef?: { readonly targetType?: string; readonly targetId?: string } | null;
          readonly componentIds?: readonly string[] | null;
          readonly surface?: string | null;
          readonly reading?: string | null;
        }
      | null
      | undefined,
  ): boolean => {
    if (!item) return false;
    if (contractId !== null && item.contractId === contractId) return true;
    if (item.targetRef) {
      return matchesTargetRef(item.targetRef);
    }
    if (isNonEmptyString(item.targetId) && targetIds.has(item.targetId)) return true;
    if (
      Array.isArray(item.componentIds) &&
      item.componentIds.some((cid) => componentTargetIds.has(cid) || targetIds.has(cid))
    ) {
      return true;
    }
    if (
      surface !== null &&
      item.surface === surface &&
      (!readingNorm || !item.reading || kataToHira(item.reading) === readingNorm)
    ) {
      return true;
    }
    return false;
  };

  const seenObsEvents = new Set<string>();
  if (Array.isArray(record?.observations)) {
    for (const obs of record.observations) {
      if (!obs || obs.superseded === true) continue;
      if (obs.type !== 'LookupFrictionLogged' && obs.type !== 'ExposureLogged') continue;
      if (isNonEmptyString(obs.eventId) && supersededIds.has(obs.eventId)) continue;
      const linkedEvent = isNonEmptyString(obs.eventId) ? eventById.get(obs.eventId) : undefined;
      const matched =
        matchesDomainEncounterPayload(obs) || matchesDomainEncounterPayload(linkedEvent);
      if (!matched) continue;
      const ms = parseInstantToEpochMs(obs.at ?? linkedEvent?.occurredAt ?? linkedEvent?.ts);
      if (ms !== null) {
        dayOrdinals.push(Math.floor(ms / MS_PER_DAY));
        if (isNonEmptyString(obs.eventId)) seenObsEvents.add(obs.eventId);
      }
    }
  }

  if (Array.isArray(record?.events)) {
    for (const ev of record.events) {
      if (!ev) continue;
      if (ev.type !== 'LookupFrictionLogged' && ev.type !== 'ExposureLogged') continue;
      if (
        isNonEmptyString(ev.eventId) &&
        (supersededIds.has(ev.eventId) || seenObsEvents.has(ev.eventId))
      ) {
        continue;
      }
      if (!matchesDomainEncounterPayload(ev)) continue;
      const ms = parseInstantToEpochMs(ev.occurredAt ?? ev.ts);
      if (ms !== null) {
        dayOrdinals.push(Math.floor(ms / MS_PER_DAY));
      }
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
            ? (record.tasks[target.taskKey]?.card ?? null)
            : findMemoryState(record?.memoryStates, target.contractId);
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

    const kanjiEncounter = deriveCaptureEncounter(
      record,
      null,
      null,
      id,
      identity.reading,
      target,
      identity,
    );
    const kanjiDays = kanjiEncounter?.days ?? 0;

    if (!stored) {
      const depth: MasteryDepth = keptRow
        ? 'met'
        : kanjiDays >= 2
          ? 'again'
          : kanjiDays >= 1
            ? 'met'
            : 'unmet';
      return {
        depth,
        kept: keptRow && !identityMismatch,
        otherKept: keptRow && identityMismatch,
        match: keptRow ? (identityMismatch ? 'other' : 'same') : 'none',
        identity,
        key,
        days: kanjiDays,
        first: kanjiEncounter?.first ?? null,
        last: kanjiEncounter?.last ?? null,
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
  // Exclude only synthetic non-lexical identities ('task' | 'unresolved') when resolving explicitEntityId
  // so genuine lexical `{ id: '橋', kind: 'seq', seq: 's1' }` and kind-less `identity.id` resolve normally,
  // while bare `{ contractId: '123', seq: '999' }` emits `kind: 'task'` and standalone task identities
  // still resolve stored task-key encounter days (never returning null).
  const isNonLexicalIdentityKind = (k: unknown): boolean => k === 'task' || k === 'unresolved';
  const explicitEntityId =
    target.identity &&
    !isNonLexicalIdentityKind(target.identity.kind) &&
    isNonEmptyString(target.identity.id)
      ? target.identity.id
      : isNonEmptyString(target.id)
        ? target.id
        : isNonEmptyString(target.lexemeId)
          ? target.lexemeId
          : isNonEmptyString(target.wordId)
            ? target.wordId
            : isNonEmptyString(target.kanjiId)
              ? target.kanjiId
              : isNonEmptyString(target.surface)
                ? target.surface
                : null;
  const id =
    explicitEntityId ??
    (isNonEmptyString(target.taskKey)
      ? target.taskKey
      : isNonEmptyString(target.contractId)
        ? target.contractId
        : isNonEmptyString(target.identity?.id)
          ? target.identity.id
          : '');
  if (!id) return null;

  const taskKey = isNonEmptyString(target.taskKey) ? target.taskKey : null;
  const contractId = isNonEmptyString(target.contractId) ? target.contractId : null;
  const identity: MasteryIdentity = target.identity ?? {
    id,
    kind:
      explicitEntityId === null && (taskKey || contractId)
        ? 'task'
        : target.seq != null && String(target.seq) !== ''
          ? 'seq'
          : taskKey || contractId
            ? 'task'
            : isNonEmptyString(target.reading)
              ? 'text'
              : 'core',
    seq: target.seq != null && String(target.seq) !== '' ? String(target.seq) : null,
    reading: isNonEmptyString(target.reading) ? kataToHira(target.reading) : null,
  };

  const key = target.key ?? defaultEncounterKey(identity);
  const skey = target.skey ?? taskKey ?? contractId ?? `word:${identity.id}`;

  const stored =
    target.stored !== undefined
      ? target.stored
      : isPlainRecord(record?.srs) && ownsKey(record.srs, skey) && isPlainRecord(record.srs[skey])
        ? (record.srs[skey] as MasteryCardLike)
        : taskKey && record?.tasks && ownsKey(record.tasks, taskKey)
          ? (record.tasks[taskKey]?.card ?? null)
          : findMemoryState(record?.memoryStates, contractId ?? undefined);

  const takenRow = Array.isArray(record?.taken)
    ? (record.taken.find((row) => row?.t === 'word' && row.id === identity.id) ?? null)
    : null;
  const hasTakenRow = target.hasTakenRow !== undefined ? target.hasTakenRow : takenRow !== null;
  const keptRow =
    target.keptRow !== undefined
      ? target.keptRow
      : hasTakenRow || Boolean((taskKey || contractId) && stored);
  const held = target.held !== undefined ? target.held : keptRow || stored !== null;

  let match: MasteryIdentityMatch;
  if (target.match !== undefined) {
    match = target.match;
  } else if (!held) {
    match = 'none';
  } else if (target.cardIdentity !== undefined) {
    match = compareIdentity(identity, target.cardIdentity);
  } else if (takenRow) {
    const takenCardIdentity: MasteryIdentity = {
      id: identity.id,
      kind: isNonEmptyString(takenRow.entrySeq)
        ? 'seq'
        : isNonEmptyString(takenRow.cueReading)
          ? 'text'
          : 'core',
      seq: isNonEmptyString(takenRow.entrySeq) ? String(takenRow.entrySeq) : null,
      reading: isNonEmptyString(takenRow.cueReading) ? kataToHira(takenRow.cueReading) : null,
    };
    match = compareIdentity(identity, takenCardIdentity);
  } else {
    match = identity.kind === 'unresolved' ? 'unknown' : 'same';
  }

  let met: MasteryEncounterEntry | null;
  const metVersionOk =
    Boolean(record?.met) &&
    (record?.met?.version === undefined || record?.met?.version === 1) &&
    (record?.met?.v === undefined || record?.met?.v === 1) &&
    isPlainRecord(record?.met?.entries);
  if (target.met !== undefined) {
    met = target.met;
  } else if (
    metVersionOk &&
    ownsKey(record!.met!.entries, key) &&
    isPlainRecord(record!.met!.entries![key])
  ) {
    met = record!.met!.entries![key] as MasteryEncounterEntry;
  } else if (
    metVersionOk &&
    ownsKey(record!.met!.entries, skey) &&
    isPlainRecord(record!.met!.entries![skey])
  ) {
    met = record!.met!.entries![skey] as MasteryEncounterEntry;
  } else {
    const entitySurface = isNonEmptyString(target.surface) ? target.surface : explicitEntityId;
    met = deriveCaptureEncounter(
      record,
      taskKey,
      contractId,
      entitySurface,
      identity.reading,
      target,
      identity,
    );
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
    !(match === 'same' && notYetReleased(record, skey, said.cursor, taskKey, contractId, said.at))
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
