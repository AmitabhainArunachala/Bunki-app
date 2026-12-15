/** One return contract (G4; SPEC S9-R10, S9-R12, S9-R13).
 *
 * A return record is the one thing a surface hands over when the learner leaves it for a word entry, the voice room, a
 * world, the teacher or a search, and the one thing the destination hands back. It carries the origin surface, the object
 * (a G9 identity: entry, reading, sense, kanji, component occurrence or source occurrence), the exact anchor (token index,
 * UTF-16 offset, or media milliseconds), scroll, the focus target, open drafts and runs, and the learner's purpose. Every
 * field is required: a record missing any is refused by name, because a partial return is what the six legacy mechanisms
 * already do (returnScroll restores scroll only; returnFromNavigation restores the view and stack; history.back restores
 * nothing of the selection). Pure: no DOM, no clock, no I/O. The consumers (./stubs) restore exactly what the record says.
 */

export const PURPOSES = ['word-entry', 'voice', 'world', 'teacher', 'search', 'capture', 'study'];
export const ANCHOR_KINDS = ['token', 'utf16', 'media'];
export const REQUIRED_FIELDS = ['origin', 'object', 'anchor', 'scroll', 'focus', 'drafts', 'runs', 'purpose'];
/** object ids the contract accepts (S9-R12: word, sense, kanji or source occurrence), all from the G9 identity contract
 *  except the source occurrence, which is the capture record's own id */
const OBJECT_PREFIXES = ['entry:', 'reading:', 'kanji:', 'comp:', 'occ:'];
export const MEDIA_RETURN_TOLERANCE_MS = 250;

const filled = (v) => typeof v === 'string' && v.trim() !== '';
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int0 = (v) => Number.isInteger(v) && v >= 0;
class ReturnContractError extends TypeError { constructor(msg) { super(msg); this.name = 'ReturnContractError'; } }
const need = (ok, msg) => { if (!ok) throw new ReturnContractError(msg); };

export function isObjectId(id) {
  return filled(id) && OBJECT_PREFIXES.some((p) => id.startsWith(p)) && (id.includes('#s') || !id.startsWith('entry:') || id.split(':').length >= 3);
}

export function validateAnchor(anchor) {
  need(plain(anchor) && filled(anchor.kind), 'anchor: a typed anchor is required');
  need(ANCHOR_KINDS.includes(anchor.kind), `anchor: unknown anchor kind ${JSON.stringify(anchor.kind)} (token, utf16, media)`);
  if (anchor.kind === 'token') need(int0(anchor.index), 'anchor: a token anchor needs its index');
  if (anchor.kind === 'utf16') need(int0(anchor.offset), 'anchor: a utf16 anchor needs its offset');
  if (anchor.kind === 'media') need(int0(anchor.ms), 'anchor: media milliseconds must be a non-negative integer');
  return true;
}

/** validate a complete record; true or throws naming the first missing or malformed field */
export function validateReturnRecord(rec) {
  need(plain(rec), 'a return record must be an object');
  for (const f of REQUIRED_FIELDS) need(f in rec && rec[f] !== undefined && rec[f] !== null, `return record: ${f} is required`);
  need(plain(rec.origin) && filled(rec.origin.surface), 'origin: the origin surface is required');
  need(int0(rec.origin.paragraph), 'origin: the paragraph index is required');
  need(isObjectId(rec.object), 'object: a G9 identity (entry:, reading:, kanji:, comp:) or a source occurrence (occ:) is required');
  validateAnchor(rec.anchor);
  need(plain(rec.scroll) && Number.isFinite(rec.scroll.x) && Number.isFinite(rec.scroll.y), 'scroll: {x, y} is required');
  need(plain(rec.focus) && filled(rec.focus.target), 'focus: the focus target is required');
  need(Array.isArray(rec.drafts) && rec.drafts.every((d) => plain(d) && filled(d.id)), 'drafts: an array of open drafts (each with an id) is required');
  need(Array.isArray(rec.runs) && rec.runs.every((r) => plain(r) && filled(r.id)), 'runs: an array of open runs (each with an id) is required');
  need(plain(rec.purpose) && filled(rec.purpose.kind), 'purpose: the learner\'s purpose is required');
  need(PURPOSES.includes(rec.purpose.kind), `purpose: unknown purpose ${JSON.stringify(rec.purpose.kind)} (${PURPOSES.join(', ')})`);
  return true;
}

let serial = 0;
/** build and freeze a return record; refuses a record missing any field (S9-R12) */
export function createReturnRecord(input) {
  need(plain(input), 'a return record must be built from an object');
  const rec = {
    id: `return:${(serial += 1)}`,
    origin: input.origin, object: input.object, anchor: input.anchor, scroll: input.scroll, focus: input.focus,
    drafts: input.drafts, runs: input.runs, purpose: input.purpose,
    // what the learner was investigating, so the return can use changed understanding rather than only restore an offset
    distinction: input.distinction ?? null, assistance: input.assistance ?? null, unresolved: input.unresolved ?? null,
  };
  validateReturnRecord(rec);
  return Object.freeze({ ...rec, origin: Object.freeze({ ...rec.origin }), anchor: Object.freeze({ ...rec.anchor }), scroll: Object.freeze({ ...rec.scroll }),
    focus: Object.freeze({ ...rec.focus }), drafts: Object.freeze(rec.drafts.map((d) => Object.freeze({ ...d }))), runs: Object.freeze(rec.runs.map((r) => Object.freeze({ ...r }))),
    purpose: Object.freeze({ ...rec.purpose }) });
}

/** the restore a consumer must perform, written once: paragraph, selection, focus, scroll, then owned media */
export function restorePlan(rec) {
  validateReturnRecord(rec);
  const plan = { paragraph: rec.origin.paragraph, focus: rec.focus.target, scroll: { x: rec.scroll.x, y: rec.scroll.y }, selection: null, mediaMs: null };
  if (rec.anchor.kind === 'media') plan.mediaMs = rec.anchor.ms;
  return plan;
}

// ---- parked review-attempt snapshots -------------------------------------------------------------------------------
// A return record restores a surface. An attempt snapshot parks the due card itself: the learner can leave for a nested
// study detour, receive help or be interrupted, and come back to the same ungraded attempt. It is plain versioned data so
// the whole context survives a reload; restoration validates the nested state and refuses a corrupted or graded claim.
const ATTEMPT_SCHEMA_VERSION = 1;
const ATTEMPT_KIND = 'attempt-return';
const ATTEMPT_KEYS = new Set(['schemaVersion', 'kind', 'attemptId', 'cardKey', 'object', 'origin', 'task', 'queue',
  'focus', 'scroll', 'drafts', 'runs', 'directReview', 'answerExposed', 'graded', 'help', 'detours', 'failures',
  'interruptions', 'interrupted']);
const isBool = (v) => typeof v === 'boolean';
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
/** Only these documented event kinds are failures. Other interruption kinds (including dismiss, permission-granted and
 *  interrupted) remain ordinary interruptions: no substring or language guessing decides whether an event failed. */
const ATTEMPT_FAILURE_KINDS = Object.freeze(['failed-load']);
const ANSWER_REVEAL_KIND = 'answer-reveal';
const isFailureKind = (kind) => ATTEMPT_FAILURE_KINDS.includes(kind);
const failureEvents = (interruptions) => Array.isArray(interruptions)
  ? interruptions.filter((event) => plain(event) && isFailureKind(event.kind))
  : [];

/** copy only plain JSON data into a fresh, deeply frozen object (never freezes the caller's value) */
function copyAttemptData(value, path, seen = new WeakSet()) {
  if (value === null) return null;
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return value;
  if (type === 'number') { need(Number.isFinite(value), `${path}: a finite number is required`); return value; }
  need(type === 'object', `${path}: plain JSON data is required`);
  need(!seen.has(value), `${path}: cyclic data is not allowed`);
  seen.add(value);
  if (Array.isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i += 1) {
      need(value[i] !== undefined, `${path}[${i}]: undefined is not plain data`);
      out.push(copyAttemptData(value[i], `${path}[${i}]`, seen));
    }
    seen.delete(value);
    return Object.freeze(out);
  }
  const proto = Object.getPrototypeOf(value);
  need(proto === Object.prototype || proto === null, `${path}: a plain object is required`);
  const out = {};
  for (const key of Object.keys(value)) {
    if (value[key] === undefined) continue;
    out[key] = copyAttemptData(value[key], `${path}.${key}`, seen);
  }
  seen.delete(value);
  return Object.freeze(out);
}

function assertAttemptHelp(help) {
  need(Array.isArray(help), 'attempt return: help must be an array');
  for (let i = 0; i < help.length; i += 1) {
    const h = help[i];
    need(plain(h), `attempt help[${i}]: an entry must be an object`);
    need(filled(h.kind), `attempt help[${i}]: kind is required`);
    need(filled(h.target), `attempt help[${i}]: target is required`);
    need(h.kind !== ANSWER_REVEAL_KIND || h.exposedAnswer === true, `attempt help[${i}]: an answer-reveal must expose the answer`);
    need(isBool(h.exposedAnswer), `attempt help[${i}]: exposedAnswer must be a boolean`);
    need(filled(h.source), `attempt help[${i}]: source is required`);
    if (h.at !== undefined) need(isFiniteNumber(h.at), `attempt help[${i}]: at must be a finite number`);
  }
}

function assertAttemptDetours(detours) {
  need(Array.isArray(detours), 'attempt return: detours must be an array');
  for (let i = 0; i < detours.length; i += 1) {
    const d = detours[i];
    need(plain(d), `attempt detour[${i}]: an entry must be an object`);
    need(filled(d.surface), `attempt detour[${i}]: surface is required`);
    need(filled(d.target), `attempt detour[${i}]: target is required`);
    need(filled(d.kind), `attempt detour[${i}]: kind is required`);
    if (d.focusPart !== undefined) need(filled(d.focusPart), `attempt detour[${i}]: focusPart must be a non-empty string`);
    if (d.at !== undefined) need(isFiniteNumber(d.at), `attempt detour[${i}]: at must be a finite number`);
  }
}

function assertAttemptEvents(events, name) {
  need(Array.isArray(events), `attempt return: ${name} must be an array`);
  for (let i = 0; i < events.length; i += 1) {
    const e = events[i];
    need(plain(e), `attempt ${name}[${i}]: an entry must be an object`);
    need(filled(e.kind), `attempt ${name}[${i}]: kind is required`);
    need(filled(e.reason), `attempt ${name}[${i}]: reason is required`);
    if (e.target !== undefined) need(filled(e.target), `attempt ${name}[${i}]: target must be a non-empty string`);
    if (e.surface !== undefined) need(filled(e.surface), `attempt ${name}[${i}]: surface must be a non-empty string`);
    if (e.at !== undefined) need(isFiniteNumber(e.at), `attempt ${name}[${i}]: at must be a finite number`);
  }
}

function assertAttemptReturn(snapshot, label = 'attempt return') {
  need(plain(snapshot), `${label}: an object is required`);
  need(snapshot.schemaVersion === ATTEMPT_SCHEMA_VERSION, `${label}: schemaVersion ${JSON.stringify(snapshot.schemaVersion)} is not supported (expected ${ATTEMPT_SCHEMA_VERSION})`);
  need(snapshot.kind === ATTEMPT_KIND, `${label}: schemaVersion/version kind is not supported`);
  need(filled(snapshot.attemptId), 'attempt return: attemptId is required');
  need(filled(snapshot.cardKey), 'attempt return: cardKey is required');
  need(isObjectId(snapshot.object), 'attempt object: a G9 identity or source occurrence is required');
  need(plain(snapshot.origin), 'attempt origin: an origin is required');
  need(filled(snapshot.origin.surface), 'attempt origin: surface is required');
  need(int0(snapshot.origin.paragraph), 'attempt origin: paragraph must be a non-negative integer');
  need(plain(snapshot.task), 'attempt task: a task is required');
  need(filled(snapshot.task.taskId), 'attempt task: taskId is required');
  need(filled(snapshot.task.prompt), 'attempt task: prompt is required');
  need(filled(snapshot.task.modality), 'attempt task: modality is required');
  need(isBool(snapshot.task.revealed), 'attempt task: revealed must be a boolean');
  need(plain(snapshot.queue), 'attempt queue: a queue is required');
  need(int0(snapshot.queue.index), 'attempt queue: index must be a non-negative integer');
  need(Array.isArray(snapshot.queue.ids) && snapshot.queue.ids.length > 0, 'attempt queue: ids must be a non-empty array');
  need(snapshot.queue.ids.every(filled), 'attempt queue: every id must be a non-empty string');
  need(snapshot.queue.index < snapshot.queue.ids.length, 'attempt queue: index is outside the queue');
  need(snapshot.queue.ids[snapshot.queue.index] === snapshot.cardKey, 'attempt queue: the active queue slot must identify the parked cardKey');
  need(plain(snapshot.focus), 'attempt focus: a focus is required');
  need(filled(snapshot.focus.target), 'attempt focus: target is required');
  need(plain(snapshot.scroll), 'attempt scroll: a scroll is required');
  need(isFiniteNumber(snapshot.scroll.x) && isFiniteNumber(snapshot.scroll.y), 'attempt scroll: x and y must be finite numbers');
  need(Array.isArray(snapshot.drafts) && snapshot.drafts.every((d) => plain(d) && filled(d.id)), 'attempt drafts: an array of drafts (each with an id) is required');
  need(Array.isArray(snapshot.runs) && snapshot.runs.every((r) => plain(r) && filled(r.id)), 'attempt runs: an array of runs (each with an id) is required');
  need(isBool(snapshot.directReview), 'attempt return: directReview must be a boolean');
  need(isBool(snapshot.answerExposed), 'attempt return: answerExposed must be a boolean');
  need(snapshot.graded === false, 'attempt return: graded must be false');
  assertAttemptHelp(snapshot.help);
  assertAttemptDetours(snapshot.detours);
  assertAttemptEvents(snapshot.failures, 'failures');
  assertAttemptEvents(snapshot.interruptions, 'interruptions');
  // failures are exactly the failed-load events inside interruptions, in order and with their full structure intact
  need(sameAttemptData(snapshot.failures, failureEvents(snapshot.interruptions)),
    'attempt return: failures must exactly match the failure events in interruptions');
  const exposed = snapshot.task.revealed === true || snapshot.help.some((h) => h.exposedAnswer === true);
  need(snapshot.answerExposed === exposed, 'attempt return: answerExposed is inconsistent with task.revealed and help exposure (exposed answers cannot be reset)');
  if (snapshot.directReview === true && (snapshot.help.length > 0 || snapshot.detours.length > 0)) {
    throw new ReturnContractError('attempt return: directReview is inconsistent with recorded help or detours');
  }
  need(isBool(snapshot.interrupted), 'attempt return: interrupted must be a boolean');
  if (snapshot.failures.length > 0 || snapshot.interruptions.length > 0) {
    need(snapshot.interrupted === true, 'attempt return: failures or interruptions must set interrupted true');
  }
  if (snapshot.interrupted === true) {
    need(snapshot.interruptions.length > 0, 'attempt return: interrupted true requires at least one interruption entry');
  }
}

function buildAttempt(source) {
  const snapshot = {
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    kind: ATTEMPT_KIND,
    attemptId: source.attemptId,
    cardKey: source.cardKey,
    object: source.object,
    origin: copyAttemptData(source.origin, 'attempt return origin'),
    task: copyAttemptData(source.task, 'attempt return task'),
    queue: copyAttemptData(source.queue, 'attempt return queue'),
    focus: copyAttemptData(source.focus, 'attempt return focus'),
    scroll: copyAttemptData(source.scroll, 'attempt return scroll'),
    drafts: copyAttemptData(source.drafts, 'attempt return drafts'),
    runs: copyAttemptData(source.runs, 'attempt return runs'),
    directReview: source.directReview,
    answerExposed: source.answerExposed,
    graded: source.graded,
    help: copyAttemptData(source.help, 'attempt return help'),
    detours: copyAttemptData(source.detours, 'attempt return detours'),
    failures: copyAttemptData(source.failures, 'attempt return failures'),
    interruptions: copyAttemptData(source.interruptions, 'attempt return interruptions'),
    interrupted: source.interrupted,
  };
  for (const key of Object.keys(source)) {
    if (!ATTEMPT_KEYS.has(key)) snapshot[key] = copyAttemptData(source[key], `attempt return ${key}`);
  }
  assertAttemptReturn(snapshot);
  return Object.freeze(snapshot);
}

function rebuildAttempt(snapshot, changes = {}) {
  const source = {
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    kind: ATTEMPT_KIND,
    attemptId: snapshot.attemptId,
    cardKey: snapshot.cardKey,
    object: snapshot.object,
    origin: snapshot.origin,
    task: snapshot.task,
    queue: snapshot.queue,
    focus: snapshot.focus,
    scroll: snapshot.scroll,
    drafts: snapshot.drafts,
    runs: snapshot.runs,
    directReview: snapshot.directReview,
    answerExposed: snapshot.answerExposed,
    graded: snapshot.graded,
    help: snapshot.help,
    detours: snapshot.detours,
    failures: snapshot.failures,
    interruptions: snapshot.interruptions,
    interrupted: snapshot.interrupted,
    ...changes,
  };
  for (const key of Object.keys(snapshot)) {
    if (!ATTEMPT_KEYS.has(key)) source[key] = snapshot[key];
  }
  return buildAttempt(source);
}

const sameAttemptData = (a, b) => {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => sameAttemptData(v, b[i]));
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  return ak.length === bk.length && ak.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameAttemptData(a[k], b[k]));
};

/** An answer-reveal is intrinsically exposing: an omitted exposure is promoted, while an explicit false is refused.
 *  An ordinary hint without an exposure flag stays unexposed, matching the append path. */
function normalizeCreatedHelp(help) {
  if (!Array.isArray(help)) return help;
  return help.map((entry) => {
    if (!plain(entry) || entry.exposedAnswer !== undefined) return entry;
    return { ...entry, exposedAnswer: entry.kind === ANSWER_REVEAL_KIND };
  });
}

/** park one existing due attempt; the queue's active slot is the cardKey and every caller value is copied, not aliased */
export function createAttemptReturn(input) {
  need(plain(input), 'a return attempt must be built from an object');
  need(input.graded === undefined || input.graded === false, 'attempt return: a graded attempt cannot be created');
  need(plain(input.task), 'attempt task: a task is required');
  const help = normalizeCreatedHelp(input.help ?? []);
  const detours = input.detours ?? [];
  // Derive only an absent half of the history. If both arrays are supplied, including an empty one, use them exactly:
  // validation below refuses a mismatch rather than repairing one side.
  let failures;
  let interruptions;
  if (input.failures === undefined && input.interruptions === undefined) {
    failures = [];
    interruptions = [];
  } else if (input.failures === undefined) {
    interruptions = input.interruptions;
    failures = failureEvents(interruptions);
  } else if (input.interruptions === undefined) {
    failures = input.failures;
    interruptions = input.failures;
  } else {
    failures = input.failures;
    interruptions = input.interruptions;
  }
  const exposedByHelp = Array.isArray(help) && help.some((h) => plain(h) && h.exposedAnswer === true);
  const directReview = input.directReview === undefined
    ? (!Array.isArray(help) || help.length === 0) && (!Array.isArray(detours) || detours.length === 0)
    : input.directReview;
  const interrupted = input.interrupted === undefined
    ? (Array.isArray(failures) && failures.length > 0) || (Array.isArray(interruptions) && interruptions.length > 0)
    : input.interrupted;
  const source = {
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    kind: ATTEMPT_KIND,
    attemptId: input.attemptId,
    cardKey: input.cardKey,
    object: input.object,
    origin: input.origin,
    task: input.task,
    queue: input.queue,
    focus: input.focus,
    scroll: input.scroll,
    drafts: input.drafts,
    runs: input.runs,
    directReview,
    answerExposed: input.answerExposed === undefined ? (input.task.revealed === true || exposedByHelp) : input.answerExposed,
    graded: input.graded === undefined ? false : input.graded,
    help,
    detours,
    failures,
    interruptions,
    interrupted,
  };
  for (const key of Object.keys(input)) {
    if (!ATTEMPT_KEYS.has(key)) source[key] = input[key];
  }
  return buildAttempt(source);
}

/** append one explicit help entry; exposure is monotonic and help never changes the task's original reveal state */
export function recordAttemptHelp(snapshot, helpInput) {
  assertAttemptReturn(snapshot);
  need(plain(helpInput), 'attempt help: an explicit help entry is required');
  const entry = {};
  for (const key of Object.keys(helpInput)) {
    if (helpInput[key] !== undefined) entry[key] = helpInput[key];
  }
  if (entry.kind === ANSWER_REVEAL_KIND) {
    need(entry.exposedAnswer === undefined || entry.exposedAnswer === true, 'attempt help: an answer-reveal must expose the answer');
    entry.exposedAnswer = true;
  } else if (entry.exposedAnswer === undefined) {
    entry.exposedAnswer = false;
  }
  return rebuildAttempt(snapshot, {
    help: [...snapshot.help, entry],
    answerExposed: snapshot.answerExposed === true || entry.exposedAnswer === true,
    directReview: false,
  });
}

/** push one detour; the parked attempt, queue, focus, scroll, drafts and runs stay exactly where they were */
export function enterAttemptDetour(snapshot, detourInput) {
  assertAttemptReturn(snapshot);
  need(plain(detourInput), 'attempt detour: a detour entry is required');
  const entry = {};
  for (const key of Object.keys(detourInput)) {
    if (detourInput[key] !== undefined) entry[key] = detourInput[key];
  }
  return rebuildAttempt(snapshot, { detours: [...snapshot.detours, entry], directReview: false });
}

/** pop exactly one detour for Back or a scene exit; Back at the parked root is a harmless no-op */
export function exitAttemptDetour(snapshot, options = {}) {
  assertAttemptReturn(snapshot);
  need(plain(options), 'attempt detour exit: options must be an object');
  if (snapshot.detours.length === 0) return snapshot;
  if (options.reason !== undefined) need(filled(options.reason), 'attempt detour exit: reason must be a non-empty string');
  return rebuildAttempt(snapshot, { detours: snapshot.detours.slice(0, -1) });
}

/** record a failed load or interruption; it is never a grade, an extra due card, enrollment or answer exposure */
export function recordAttemptInterruption(snapshot, input) {
  assertAttemptReturn(snapshot);
  need(plain(input), 'attempt interruption: an explicit interruption entry is required');
  const event = {};
  for (const key of Object.keys(input)) {
    if (input[key] !== undefined) event[key] = input[key];
  }
  const failed = isFailureKind(event.kind);
  return rebuildAttempt(snapshot, {
    failures: failed ? [...snapshot.failures, event] : snapshot.failures,
    interruptions: [...snapshot.interruptions, event],
    interrupted: true,
  });
}

/** serialize exactly the validated, versioned plain snapshot */
export function serializeAttemptReturn(snapshot) {
  assertAttemptReturn(snapshot);
  return JSON.stringify(buildAttempt(snapshot));
}

/** restore a reloaded snapshot; malformed JSON, wrong versions, graded claims and inconsistent flags are refused */
export function restoreAttemptReturn(wire) {
  need(typeof wire === 'string', 'attempt return: JSON text is required');
  let data;
  try { data = JSON.parse(wire); } catch { throw new ReturnContractError('attempt return: invalid JSON'); }
  need(plain(data), 'attempt return: JSON must contain a plain object');
  need(data.schemaVersion === ATTEMPT_SCHEMA_VERSION, `attempt return: schemaVersion ${JSON.stringify(data.schemaVersion)} is not supported (expected ${ATTEMPT_SCHEMA_VERSION})`);
  need(data.kind === ATTEMPT_KIND, 'attempt return: schemaVersion/version kind is not supported');
  need(data.graded === false, 'attempt return: graded attempts cannot be restored');
  const source = {
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    kind: ATTEMPT_KIND,
    attemptId: data.attemptId,
    cardKey: data.cardKey,
    object: data.object,
    origin: data.origin,
    task: data.task,
    queue: data.queue,
    focus: data.focus,
    scroll: data.scroll,
    drafts: data.drafts,
    runs: data.runs,
    directReview: data.directReview,
    answerExposed: data.answerExposed,
    graded: data.graded,
    help: data.help,
    detours: data.detours,
    failures: data.failures,
    interruptions: data.interruptions,
    interrupted: data.interrupted,
  };
  for (const key of Object.keys(data)) {
    if (!ATTEMPT_KEYS.has(key)) source[key] = data[key];
  }
  return buildAttempt(source);
}

/** compare an uninterrupted direct review with an assisted one without pretending either was graded */
export function compareDirectReview(direct, assisted) {
  assertAttemptReturn(direct);
  assertAttemptReturn(assisted);
  const sameAttempt = direct.attemptId === assisted.attemptId;
  const directAssisted = !direct.directReview || direct.help.length > 0 || direct.detours.length > 0;
  const returnedAssisted = sameAttempt && assisted.detours.length === 0 && (!assisted.directReview || assisted.help.length > 0);
  return Object.freeze({
    sameAttempt,
    sameTask: sameAttemptData(direct.task, assisted.task),
    sameQueue: sameAttemptData(direct.queue, assisted.queue),
    sameFocus: sameAttemptData(direct.focus, assisted.focus),
    sameScroll: sameAttemptData(direct.scroll, assisted.scroll),
    ungradedBoth: direct.graded === false && assisted.graded === false,
    directAssisted,
    returnedAssisted,
    helpCountDelta: assisted.help.length - direct.help.length,
    answerExposureChanged: direct.answerExposed !== assisted.answerExposed,
  });
}

/** classify one reply without awarding a grade: prompt-supplied target is prompted, a reply-only use is independent,
 *  and a conversationally valid answer that leaves the target unmentioned is unmeasured (never a failure).
 *
 * Trusted-caller boundary: the texts provide mention evidence only (targetInPrompt / targetInReply); they never establish
 * the semantic role of a mention. The caller must explicitly attest conversational success and whether the tutor supplied
 * the target, and should pass the optional targetUsed boolean whenever use of the target is ambiguous. An omitted
 * targetUsed preserves the earlier caller contract (a successful, unprompted reply that mentions the target); an explicit
 * false or an invalid targetUsed never grants target credit. Measurement always requires the literal target in the reply:
 * a positive targetUsed cannot supply an absent mention or attest a different form, and no quote, name, morphology,
 * script, boundary or alternative-form heuristic is applied. */
export function classifyAttemptResponse(input) {
  need(plain(input), 'attempt response: an object is required');
  const targetWord = typeof input.targetWord === 'string' ? input.targetWord : '';
  const promptText = typeof input.promptText === 'string' ? input.promptText : '';
  const replyText = typeof input.replyText === 'string' ? input.replyText : '';
  const validTarget = filled(targetWord);
  const validPrompt = filled(promptText);
  const validReply = filled(replyText);
  const success = input.conversationalSuccess === true;
  const tutorProvenance = typeof input.tutorSuppliedTarget === 'boolean';
  const tutorSuppliedTarget = input.tutorSuppliedTarget === true;
  const targetUsedDeclared = Object.prototype.hasOwnProperty.call(input, 'targetUsed');
  const targetUsedValid = !targetUsedDeclared || typeof input.targetUsed === 'boolean';
  const targetInPrompt = validTarget && validPrompt && promptText.includes(targetWord);
  const targetInReply = validTarget && validReply && replyText.includes(targetWord);
  const targetUsed = targetUsedDeclared ? input.targetUsed : targetInReply;
  const prompted = validTarget && (tutorSuppliedTarget || targetInPrompt);
  // Credit needs every explicit attestation, real prompt/reply text, an actual literal mention in the reply, and no caller
  // signal ruling out target use. A positive targetUsed cannot replace the absent mention.
  const measured = validTarget && validPrompt && validReply && targetInReply === true && success && tutorProvenance &&
    targetUsedValid && targetUsed === true;
  const independent = measured && !prompted && !tutorSuppliedTarget;
  return Object.freeze({
    evidenceKind: independent ? 'independent' : measured ? 'prompted' : 'unmeasured',
    targetMeasured: measured,
    independentEvidence: independent,
    prompted,
    targetInPrompt,
    targetInReply,
    conversationalSuccess: success,
    countsAsFailure: false,
    createsGrade: false,
  });
}
