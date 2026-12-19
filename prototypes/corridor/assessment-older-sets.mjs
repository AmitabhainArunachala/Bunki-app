/** The 25 older practice sets on the version-2 exam engine. Pure: the caller supplies every
 * identity and time and saves what is returned. This module reads no storage, holds no state and
 * never changes the version-1 library it is shown.
 *
 * An older set runs on a practice form of its own. Items, passages and sections are the ones
 * `adaptLegacySet` makes, so every pinned item reference of a version-1 attempt stays exact. All
 * sections share ONE timing block, because a version-1 sitting moved freely across sections and
 * the engine never reopens a closed block. The adapter's own form and its pinned hashes stay as
 * they are; the practice form records which adapter form it was made from.
 */
import { adaptLegacySet, createFormVersion } from './modules/assessment-core.mjs';
import { parseLibrary } from './assessment-controller.mjs';
import {
  commandAssessmentV2,
  parseAssessmentLibraryV2,
  startAssessmentV2,
} from './assessment-v2-controller.mjs';

const PRACTICE = 'older-set-practice';
// The carried attempt's own record of the exact version-1 revision it continues. The link is the
// caller's to keep outside the library; this lets a link be checked against the attempt it names.
const carriedFrom = (source) => `carried-from-v1:${source.sha256}`;
const START_FIELDS = ['scope', 'attemptId', 'now', 'clockSessionId'];
const LINK_IDS = ['sourceAttemptId', 'sourceRevisionId', 'sourceSha256', 'targetAttemptId'];

class OlderSetPracticeError extends Error {
  constructor(code) {
    super(`Older set practice ${code}`);
    this.name = 'OlderSetPracticeError';
    this.code = code;
  }
}
const fail = (code) => {
  throw new OlderSetPracticeError(code);
};
function plain(value, required, optional, code) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
    Object.getOwnPropertySymbols(value).length
  )
    fail(code);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Object.keys(descriptors);
  if (
    required.some((key) => !keys.includes(key)) ||
    keys.some((key) => !required.includes(key) && !optional.includes(key)) ||
    keys.some((key) => !('value' in descriptors[key]) || !descriptors[key].enumerable)
  )
    fail(code);
  return value;
}
const sameRef = (a, b) => a.id === b.id && a.revisionId === b.revisionId && a.sha256 === b.sha256;
const unreviewed = () => ({ status: 'unreviewed', policyVersion: null, decisionRevisionIds: [] });

/** Takes what `adaptLegacySet` returns. The engine assigns the practice form's own revision. */
function practiceForm({ form: adapter, original }) {
  const { revisionId, sha256, ...payload } = adapter;
  const { setId } = original;
  return createFormVersion({
    ...payload,
    id: `${PRACTICE}-form:${setId}`,
    // A sentence kept from a set prints this as its source, so it is the name on the set's own door.
    title: original.title.en,
    provenance: { ...adapter.provenance, processRef: `${revisionId}@${sha256}` },
    timingBlocks: [
      {
        id: `${PRACTICE}-timing:${setId}`,
        sectionIds: adapter.sections.map((section) => section.id),
        durationMs: adapter.timingBlocks.reduce((total, block) => total + block.durationMs, 0),
        clock: 'active-only',
        authority: {
          kind: 'authoring-rule',
          ruleId: 'legacy-reported-durations-summed-unverified/v1',
        },
      },
    ],
    authoring: { ...adapter.authoring, policyVersion: `${PRACTICE}/v1:${setId}` },
  });
}

export function olderSetPracticeForm(set) {
  return practiceForm(adaptLegacySet(set));
}

/** Always unreviewed, untimed practice: a caller cannot choose the mode or the editorial state. */
export function startOlderSetPractice(library, set, options) {
  plain(options, START_FIELDS, ['monotonicMs', 'priorExposure'], 'invalid-options');
  return startAssessmentV2(library, olderSetPracticeForm(set), {
    ...options,
    mode: 'practice',
    editorialAtStart: unreviewed(),
  });
}

function linkOf(scope, source, targetAttemptId) {
  return Object.freeze({
    scope: Object.freeze({ accountId: scope.accountId, learnerId: scope.learnerId }),
    sourceAttemptId: source.attemptId,
    sourceRevisionId: source.revisionId,
    sourceSha256: source.sha256,
    targetAttemptId,
  });
}

/** A link is answered with its own target, in progress or ended, and nothing is built. The set
 * file of today is not consulted: a set corrected after the carry must not strand the attempt the
 * carry already made. */
function reuse(rawLibrary, scope, source, link) {
  plain(link, ['scope', ...LINK_IDS], [], 'invalid-link');
  plain(link.scope, ['accountId', 'learnerId'], [], 'invalid-link');
  if (LINK_IDS.some((key) => typeof link[key] !== 'string')) fail('invalid-link');
  const library = parseAssessmentLibraryV2(rawLibrary, { scope });
  if (
    link.scope.accountId !== library.scope.accountId ||
    link.scope.learnerId !== library.scope.learnerId
  )
    fail('scope-mismatch');
  if (
    link.sourceAttemptId !== source.attemptId ||
    link.sourceRevisionId !== source.revisionId ||
    link.sourceSha256 !== source.sha256
  )
    fail('link-mismatch');
  const target = library.attempts.find((entry) => entry.attemptId === link.targetAttemptId);
  // The target can be absent after a restore. Only the caller can see the operation journal, so
  // it decides whether a new carry is allowed; this module never makes a second target itself.
  if (!target) fail('link-target-missing');
  const reason = carriedFrom(source);
  if (!target.events.some((event) => event.kind === 'interruption' && event.detail === reason))
    fail('link-mismatch');
  return Object.freeze({ library, link: linkOf(library.scope, source, target.attemptId) });
}

/** Carries the unfinished version-1 attempt of `v1Library` into a version-2 practice attempt on
 * the set's practice form and returns `{ library, link }`. The caller saves both in one write and
 * passes the saved link on every later call; this module cannot know of a link it is not given. */
export function carryOlderSetPractice(library, set, v1Library, options, link = null) {
  plain(options, START_FIELDS, ['monotonicMs'], 'invalid-options');
  const archive = parseLibrary(v1Library, { scope: options.scope });
  const source = archive.attempts.find((entry) => entry.attemptId === archive.activeAttemptId);
  if (!source || source.status !== 'in-progress') fail('no-unfinished-attempt');
  if (link !== null) return reuse(library, options.scope, source, link);

  const adaptation = adaptLegacySet(set);
  if (!sameRef(adaptation.form, source.form)) fail('form-mismatch');
  if (source.cursor.itemId === null) fail('missing-cursor');
  // Exact or not at all. Version 2 can hold a shown question, the latest response and dictionary
  // help bound to one question. Any other recorded fact (a hint, a shown answer) has no exact
  // place there, and dropping it would make the carried attempt look more independent than it was.
  const shown = new Set();
  const lookedUp = new Set();
  for (const fact of source.facts) {
    if (fact.kind === 'exposure' && fact.content === 'prompt') shown.add(fact.item.id);
    else if (fact.kind === 'assistance' && fact.assistance === 'dictionary')
      lookedUp.add(fact.item.id);
    else if (fact.kind !== 'response' && fact.kind !== 'interruption')
      fail('unsupported-source-fact');
  }
  const practice = practiceForm(adaptation);
  const saved = practice.items.map((item) => {
    const answer = source.answers.find((row) => row.item.id === item.id);
    if (!answer || !sameRef(answer.item, item)) fail('form-mismatch');
    return { itemId: item.id, response: answer.response };
  });

  const clock = {
    scope: options.scope,
    attemptId: options.attemptId,
    now: options.now,
    clockSessionId: options.clockSessionId,
    ...(Object.hasOwn(options, 'monotonicMs') ? { monotonicMs: options.monotonicMs } : {}),
  };
  // Every step carries the caller's one instant, so the new attempt starts its clock at zero. The
  // time spent in version 1 stays in the version-1 attempt, which the link names.
  let next = startAssessmentV2(library, practice, {
    ...clock,
    mode: 'practice',
    editorialAtStart: unreviewed(),
    priorExposure: source.priorExposure,
  });
  const target = () => next.attempts.find((entry) => entry.attemptId === options.attemptId);
  const send = (action) => {
    next = commandAssessmentV2(next, { ...clock, expectedRevisionId: target().revisionId, action });
  };
  // The engine marks the question under the cursor as shown, the first one from the start. Version
  // 1 displayed its first question too, without recording that until an answer or a move back.
  const visit = (itemId) => {
    if (target().cursor.itemId !== itemId) send({ kind: 'visit', itemId });
  };
  for (const { itemId, response } of saved) {
    const answered = response.kind !== 'unanswered';
    if (!answered && !shown.has(itemId) && !lookedUp.has(itemId)) continue;
    visit(itemId);
    if (lookedUp.has(itemId)) send({ kind: 'dictionary-lookup', itemId });
    if (answered) send({ kind: 'answer', itemId, response });
  }
  visit(source.cursor.itemId);
  send({ kind: 'interruption', reason: carriedFrom(source) });
  return Object.freeze({ library: next, link: linkOf(next.scope, source, options.attemptId) });
}
