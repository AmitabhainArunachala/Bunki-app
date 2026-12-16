/**
 * NIGHT-201AR Standalone Red Judge (for Wave-2 NIGHT-201A — Goal ordering within a firm learner limit).
 *
 * Scoped strictly to new pure module `prototypes/corridor/modules/daily-plan.mjs` (zero DOM, zero
 * storage, zero FSRS/schedule writes, zero invented exam forecasts).
 *
 * Proves PLAN Step 6 & BOARD row NIGHT-201A:
 *   1. Firm learner limit: 20 minutes offered vs 30 minutes estimated -> selected stays <= 20 min,
 *      unfinished due items stay visible in `unfinishedDue`, Just review remains available, decline
 *      or silence keeps 20 min; explicit signalled opt-in increase works separately.
 *   2. Voluntary extra study beyond 20 min NEVER raises the standing daily limit.
 *   3. Goal ordering: due items overlapping an exam weakness rank ahead of non-overlapping due items
 *      (with readable explanation), nearer deadlines rank higher, non-overlapping due items stay
 *      preserved, no-goal & zero-time cases degrade cleanly.
 *   4. Q16 self-directed exploration (e.g. 因果 -> 因 -> 事故の原因を調べる。 + later unaided 原因):
 *      distinguishes time spent, demonstrated skill, and goal progress with ZERO fixed
 *      minute-for-minute credit or automatic review discount.
 *   5. Pure & read-only: never mutates caller inputs, never writes schedules (`scheduleWrites: 0`),
 *      automatic additions & schedule adaptation remain disabled (`autoAdd: false`), zero pass claims.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const PLAN_PATH = resolve(ROOT, 'prototypes/corridor/modules/daily-plan.mjs');

async function loadPlanModule() {
  assert.ok(existsSync(PLAN_PATH), 'prototypes/corridor/modules/daily-plan.mjs must exist');
  return import(pathToFileURL(PLAN_PATH).href);
}

const DUE_ITEMS = [
  { id: 'word:一般', minutes: 10, due: true, tags: ['general'], weaknessOverlap: false },
  { id: 'word:組織', minutes: 10, due: true, tags: ['n2-reading', 'weakness'], weaknessOverlap: true, goalId: 'goal-n2' },
  { id: 'word:意識', minutes: 10, due: true, tags: ['n2-reading', 'weakness'], weaknessOverlap: true, goalId: 'goal-n2' },
];

test('NIGHT-201A RED ON BASE: 20 min offered vs 30 min estimated stays at 20, prioritizes goal overlap, and keeps unfinished due visible', async () => {
  const mod = await loadPlanModule();
  assert.equal(typeof mod.buildDailyPlan, 'function', 'daily-plan.mjs must export buildDailyPlan');

  const input = {
    standingLimitMinutes: 20,
    offeredMinutes: 20,
    dueItems: structuredClone(DUE_ITEMS),
    goals: [{ id: 'goal-n2', label: 'N2 reading weakness', daysUntilDeadline: 14, weaknessTags: ['n2-reading'] }],
  };
  const before = JSON.stringify(input);

  const plan = mod.buildDailyPlan(input);
  assert.equal(JSON.stringify(input), before, 'caller input must never be mutated');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.selected) && Object.isFrozen(plan.unfinishedDue));

  // Firm 20-minute cap when 30 minutes estimated
  assert.equal(plan.estimatedTotalMinutes, 30);
  assert.equal(plan.effectiveLimitMinutes, 20);
  assert.ok(plan.selectedMinutes <= 20, `selectedMinutes ${plan.selectedMinutes} must not exceed firm 20-min limit`);
  assert.equal(plan.selected.length, 2);
  assert.deepEqual(
    plan.selected.map((x) => x.id),
    ['word:組織', 'word:意識'],
    'due items overlapping exam weakness must be preferred inside the 20-minute budget',
  );
  assert.ok(plan.selected.every((x) => typeof x.reason === 'string' && x.reason.length > 0), 'explain proposed ordering');
  assert.deepEqual(
    plan.unfinishedDue.map((x) => x.id),
    ['word:一般'],
    'unfinished due items must remain explicitly visible, never hidden or dropped',
  );
  assert.equal(plan.justReviewAvailable, true);
  assert.equal(plan.scheduleWrites, 0);
  assert.equal(plan.autoAdd, false);
  assert.equal(plan.standingLimitMinutes, 20);

  // Decline or silence keeps 20; explicit opt-in increase allows 30 for today only without raising standing limit
  const declined = mod.buildDailyPlan({ ...input, limitDecision: 'decline' });
  assert.equal(declined.effectiveLimitMinutes, 20);
  const optedIn = mod.buildDailyPlan({ ...input, limitDecision: 'increase-today', optInMinutes: 30 });
  assert.equal(optedIn.effectiveLimitMinutes, 30);
  assert.equal(optedIn.selected.length, 3);
  assert.equal(optedIn.unfinishedDue.length, 0);
  assert.equal(optedIn.standingLimitMinutes, 20, 'today opt-in increase must not raise standing limit silently');
});

test('NIGHT-201A RED ON BASE: no overlap, deadline ordering, no goal, zero time, and voluntary extra study never raises standing limit', async () => {
  const mod = await loadPlanModule();
  assert.equal(typeof mod.buildDailyPlan, 'function');
  assert.equal(typeof mod.applyVoluntaryExtraStudy, 'function', 'daily-plan.mjs must export applyVoluntaryExtraStudy');

  // Deadline ordering between two goals
  const deadlinePlan = mod.buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 10,
    dueItems: [
      { id: 'word:遠期', minutes: 10, due: true, tags: ['g-far'], goalId: 'g-far' },
      { id: 'word:近急', minutes: 10, due: true, tags: ['g-near'], goalId: 'g-near' },
    ],
    goals: [
      { id: 'g-far', label: 'Far goal', daysUntilDeadline: 60, weaknessTags: ['g-far'] },
      { id: 'g-near', label: 'Near goal', daysUntilDeadline: 5, weaknessTags: ['g-near'] },
    ],
  });
  assert.deepEqual(deadlinePlan.selected.map((x) => x.id), ['word:近急']);
  assert.deepEqual(deadlinePlan.unfinishedDue.map((x) => x.id), ['word:遠期']);

  // No overlap -> still schedules due items cleanly within limit
  const noOverlap = mod.buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 20,
    dueItems: [{ id: 'word:日常', minutes: 8, due: true, tags: ['daily'] }],
    goals: [{ id: 'g-n1', label: 'N1', daysUntilDeadline: 20, weaknessTags: ['n1-grammar'] }],
  });
  assert.deepEqual(noOverlap.selected.map((x) => x.id), ['word:日常']);

  // No goal -> still works cleanly
  const noGoal = mod.buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 20,
    dueItems: [{ id: 'word:基本', minutes: 6, due: true, tags: [] }],
    goals: [],
  });
  assert.deepEqual(noGoal.selected.map((x) => x.id), ['word:基本']);

  // Zero time offered -> zero selected, all due items visible in unfinishedDue
  const zeroTime = mod.buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 0,
    dueItems: structuredClone(DUE_ITEMS),
    goals: [],
  });
  assert.equal(zeroTime.selected.length, 0);
  assert.equal(zeroTime.unfinishedDue.length, 3);

  // Voluntary extra study NEVER raises standing limit
  const afterExtra = mod.applyVoluntaryExtraStudy({
    standingLimitMinutes: 20,
    voluntaryExtraMinutes: 15,
  });
  assert.ok(Object.isFrozen(afterExtra));
  assert.equal(afterExtra.standingLimitMinutes, 20, 'voluntary extra study must NEVER raise standing limit');
  assert.equal(afterExtra.completedTodayMinutes, 35);
});

test('NIGHT-201A RED ON BASE: Q16 exploration separates time spent, ability, and goal relevance with zero automatic minute-for-minute credit', async () => {
  const mod = await loadPlanModule();
  assert.equal(typeof mod.accountExploration, 'function', 'daily-plan.mjs must export accountExploration');

  // Bridge: 因果 -> 因 -> 事故の原因を調べる。 (exploration only, no unaided check yet)
  const exploredOnly = mod.accountExploration({
    standingDueMinutes: 20,
    explorationMinutes: 12,
    path: ['因果', '因', '事故の原因を調べる。'],
    laterUnaidedChecks: [],
    relevantGoalIds: ['goal-n2'],
  });
  assert.ok(Object.isFrozen(exploredOnly));
  assert.equal(exploredOnly.timeSpentMinutes, 12);
  assert.equal(exploredOnly.fixedMinuteCredit, 0, 'Q16: zero fixed minute-for-minute credit');
  assert.equal(exploredOnly.remainingDueMinutes, 20, 'exploration must NOT automatically discount due review minutes');
  assert.equal(exploredOnly.demonstratedSkill.verifiedCount, 0);
  assert.deepEqual([...exploredOnly.goalRelevance.goalIds], ['goal-n2']);
  assert.equal(exploredOnly.scheduleWrites, 0);

  // Later unaided reading of 原因 records demonstrated skill separately from exploration time!
  const withUnaided = mod.accountExploration({
    standingDueMinutes: 20,
    explorationMinutes: 12,
    path: ['因果', '因', '事故の原因を調べる。'],
    laterUnaidedChecks: [{ target: '原因', unaided: true, succeeded: true }],
    relevantGoalIds: ['goal-n2'],
  });
  assert.equal(withUnaided.timeSpentMinutes, 12);
  assert.equal(withUnaided.fixedMinuteCredit, 0);
  assert.equal(withUnaided.demonstratedSkill.verifiedCount, 1);
  assert.deepEqual([...withUnaided.demonstratedSkill.verifiedTargets], ['原因']);
  assert.equal(withUnaided.scheduleWrites, 0);
});
