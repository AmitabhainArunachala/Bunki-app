import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const mod = await import(pathToFileURL(resolve(process.cwd(), 'prototypes/corridor/modules/daily-plan.mjs')).href);
const { buildDailyPlan, applyVoluntaryExtraStudy, accountExploration } = mod;

test('NIGHT-201A hostile: exact 3 exports only, pure & zero caller mutation/freezing', () => {
  assert.deepEqual(Object.keys(mod).sort(), [
    'accountExploration',
    'applyVoluntaryExtraStudy',
    'buildDailyPlan',
  ]);
  const dueItems = [
    { id: 'd1', due: true, minutes: 12, tags: ['reading'] },
    { id: 'd2', due: true, minutes: 5, tags: ['vocab'] },
  ];
  const goals = [{ id: 'g1', weaknessTags: ['reading'], daysUntilDeadline: 3 }];
  const input = { standingLimitMinutes: 20, offeredMinutes: 15, goals, dueItems };
  const snap = JSON.stringify(input);
  const plan = buildDailyPlan(input);
  assert.equal(JSON.stringify(input), snap);
  assert.equal(Object.isFrozen(input), false);
  assert.equal(Object.isFrozen(dueItems), false);
  assert.equal(Object.isFrozen(dueItems[0]), false);
  assert.equal(Object.isFrozen(plan), true);
  assert.equal(Object.isFrozen(plan.selected), true);
  assert.equal(Object.isFrozen(plan.unfinishedDue), true);
});

test('NIGHT-201A hostile: zero time, negative/invalid budgets, opt-in consent boundary, overflow & smaller fitting item', () => {
  const dueItems = [
    { id: 'big', due: true, minutes: 15, goalId: 'g1' },
    { id: 'small', due: true, minutes: 6, tags: ['other'] },
    { id: 'not-due', due: false, minutes: 2, goalId: 'g1' },
    { id: 'big', due: true, minutes: 1, goalId: 'g1' }, // duplicate id -> ignored
    { id: '', due: true, minutes: 1 }, // blank id -> ignored
  ];
  // Zero minutes budget
  const zero = buildDailyPlan({ standingLimitMinutes: 20, offeredMinutes: 0, dueItems });
  assert.equal(zero.effectiveLimitMinutes, 0);
  assert.equal(zero.selected.length, 0);
  assert.equal(zero.unfinishedDue.length, 2);
  assert.equal(zero.justReviewAvailable, true);
  assert.equal(zero.scheduleWrites, 0);

  // Offered 10 < standing 20: 'big' (15m) overflows 10m, 'small' (6m) still selected, 'big' stays visible in unfinishedDue!
  const fit = buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 10,
    goals: [{ id: 'g1', daysUntilDeadline: 2 }],
    dueItems,
  });
  assert.equal(fit.effectiveLimitMinutes, 10);
  assert.deepEqual(fit.selected.map((x) => x.id), ['small']);
  assert.deepEqual(fit.unfinishedDue.map((x) => x.id), ['big']);

  // Larger optInMinutes WITHOUT exact limitDecision === 'increase-today' NEVER raises budget!
  for (const decision of [undefined, null, 'keep', 'decline', true, 1, 'INCREASE-TODAY']) {
    const refused = buildDailyPlan({
      standingLimitMinutes: 20,
      offeredMinutes: 20,
      optInMinutes: 35,
      limitDecision: decision,
      dueItems,
    });
    assert.equal(refused.effectiveLimitMinutes, 20, `decision ${JSON.stringify(decision)} must not raise cap`);
  }

  // Exact limitDecision === 'increase-today' raises today's budget ONLY while standingLimitMinutes stays 20!
  const opted = buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 20,
    optInMinutes: 35,
    limitDecision: 'increase-today',
    dueItems,
  });
  assert.equal(opted.effectiveLimitMinutes, 35);
  assert.equal(opted.standingLimitMinutes, 20);
  assert.deepEqual(opted.selected.map((x) => x.id), ['big', 'small']);

  // Negative/NaN/Infinity optInMinutes ignored conservatively
  for (const badOpt of [-10, Number.NaN, Infinity, '40']) {
    const res = buildDailyPlan({
      standingLimitMinutes: 20,
      optInMinutes: badOpt,
      limitDecision: 'increase-today',
      dueItems,
    });
    assert.equal(res.effectiveLimitMinutes, 20);
  }
});

test('NIGHT-201A hostile: no-goal ordering, voluntary extra study, and strict exploration skill independence', () => {
  const noGoal = buildDailyPlan({
    standingLimitMinutes: 15,
    dueItems: [
      { id: 'a', due: true, minutes: 5 },
      { id: 'b', due: true, minutes: 5 },
    ],
  });
  assert.deepEqual(noGoal.selected.map((x) => x.id), ['a', 'b']);

  const extra = applyVoluntaryExtraStudy({
    standingLimitMinutes: 20,
    completedTodayMinutes: 20,
    voluntaryExtraMinutes: 15,
  });
  assert.equal(extra.standingLimitMinutes, 20);
  assert.equal(extra.completedTodayMinutes, 35);
  assert.equal(Object.isFrozen(extra), true);

  // Negative extra minutes never decrease completed minutes
  const negExtra = applyVoluntaryExtraStudy({
    standingLimitMinutes: 20,
    completedTodayMinutes: 20,
    voluntaryExtraMinutes: -10,
  });
  assert.equal(negExtra.completedTodayMinutes, 20);

  // Exploration accounting: only literal unaided===true && succeeded===true with nonempty string target, deduplicated
  const exp = accountExploration({
    explorationMinutes: 45,
    standingDueMinutes: 20,
    relevantGoalIds: ['g-n2', 'g-n2', '', null, 'g-school'],
    laterUnaidedChecks: [
      { target: '組織', unaided: true, succeeded: true },
      { target: '組織', unaided: true, succeeded: true }, // duplicate
      { target: '市場', unaided: false, succeeded: true }, // assisted -> excluded
      { target: '意識', unaided: true, succeeded: false }, // failed -> excluded
      { target: '職業', unaided: 'true', succeeded: true }, // non-boolean -> excluded
      { target: '   ', unaided: true, succeeded: true }, // blank -> excluded
    ],
  });
  assert.equal(Object.isFrozen(exp), true);
  assert.equal(exp.timeSpentMinutes, 45);
  assert.equal(exp.fixedMinuteCredit, 0);
  assert.equal(exp.remainingDueMinutes, 20);
  assert.equal(exp.demonstratedSkill.verifiedCount, 1);
  assert.deepEqual(exp.demonstratedSkill.verifiedTargets, ['組織']);
  assert.deepEqual(exp.goalRelevance.goalIds, ['g-n2', 'g-school']);
  assert.equal(exp.scheduleWrites, 0);
});
