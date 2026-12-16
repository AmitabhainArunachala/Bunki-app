import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';

// Run from the candidate root. Exercise only that pure, self-contained module.
const file = resolve('prototypes/corridor/modules/daily-plan.mjs');
assert.equal(realpathSync(file), file);
const source = readFileSync(file);
const { buildDailyPlan, applyVoluntaryExtraStudy } = await import(
  'data:text/javascript;base64,' + source.toString('base64')
);
const due = (id, minutes, extra = {}) => ({ id, due: true, minutes, ...extra });
const ids = (rows) => rows.map((row) => row.id);

test('a shorter offer survives silence or refusal and voluntary work is separate', () => {
  const dueItems = [due('large', 20), due('small', 5), due('later', 5)];
  for (const limitDecision of [undefined, 'decline', 'increase-today']) {
    const plan = buildDailyPlan({
      standingLimitMinutes: 20,
      offeredMinutes: 5,
      optInMinutes: 30,
      limitDecision,
      dueItems,
    });
    const raised = limitDecision === 'increase-today';
    assert.equal(plan.effectiveLimitMinutes, raised ? 30 : 5);
    assert.equal(plan.standingLimitMinutes, 20);
    assert.deepEqual(ids(plan.selected), raised ? ['large', 'small', 'later'] : ['small']);
    assert.deepEqual(ids(plan.unfinishedDue), raised ? [] : ['large', 'later']);
    assert.equal(plan.scheduleWrites, 0);
    assert.equal(plan.autoAdd, false);
    assert.equal(plan.justReviewAvailable, true);
  }
  const extra = applyVoluntaryExtraStudy({
    standingLimitMinutes: 20,
    completedTodayMinutes: 0,
    voluntaryExtraMinutes: 15,
  });
  assert.equal(extra.completedTodayMinutes, 15);
  assert.equal(extra.standingLimitMinutes, 20);
});

for (const field of ['tag', 'id']) {
  for (const value of ['valid', null, '', '  ', false]) {
    test(`explicit evidence only • ${field} ${JSON.stringify(value)}`, () => {
      const tag = field === 'tag';
      const goals = [tag ? { id: 'exam', weaknessTags: [value] } : { id: value }];
      const dueItems = [
        due('first', 5),
        due('second', 5, tag ? { tags: [value] } : { goalId: value }),
      ];
      const plan = buildDailyPlan({ standingLimitMinutes: 5, goals, dueItems });
      const promoted = value === 'valid';
      assert.deepEqual(ids(plan.selected), [promoted ? 'second' : 'first']);
      assert.deepEqual(ids(plan.unfinishedDue), [promoted ? 'first' : 'second']);
    });
  }
}

for (const [limit, costs] of [
  [1, [1]],
  [0.3, [0.1, 0.2]],
]) {
  test(`a full ${limit}-minute plan admits no further positive cost`, () => {
    const fit = costs.map((cost, i) => due('fit' + i, cost));
    const overflow = Array.from({ length: 25 }, (_, i) => due('extra' + i, 1e-15));
    const plan = buildDailyPlan({ standingLimitMinutes: limit, dueItems: [...fit, ...overflow] });
    assert.deepEqual(ids(plan.selected), ids(fit));
    assert.deepEqual(ids(plan.unfinishedDue), ids(overflow));
    assert.equal(plan.selectedMinutes, limit);
  });
}

test('an explicit 35 minutes fits exactly 100 estimates of 21 seconds', () => {
  const fit = Array.from({ length: 100 }, (_, i) => due('row' + i, 21 / 60));
  const plan = buildDailyPlan({
    standingLimitMinutes: 20,
    offeredMinutes: 20,
    limitDecision: 'increase-today',
    optInMinutes: 35,
    dueItems: [...fit, due('over', 1 / 60)],
  });
  assert.equal(plan.standingLimitMinutes, 20);
  assert.equal(plan.effectiveLimitMinutes, 35);
  assert.equal(plan.selected.length, fit.length);
  assert.deepEqual(ids(plan.selected), ids(fit));
  assert.deepEqual(ids(plan.unfinishedDue), ['over']);
  assert.equal(plan.selectedMinutes, 35);
});

test('the module on disk still matches the bytes tested', () => {
  assert.equal(realpathSync(file), file);
  assert.deepEqual(readFileSync(file), source);
});
