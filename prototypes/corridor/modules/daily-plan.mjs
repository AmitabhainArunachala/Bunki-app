/**
 * Pure daily-plan helpers.
 *
 * Every function reads only the signals it is given and returns frozen data.
 */

function asObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function nonNegativeMinutes(value) {
  const minutes = finiteNumber(value);
  return minutes === null ? null : Math.max(0, minutes);
}

function itemMinutes(value) {
  const minutes = finiteNumber(value);
  return minutes === null || minutes < 0 ? null : minutes;
}

function cloneDeep(value, seen = new WeakMap()) {
  if (Array.isArray(value)) {
    const copy = [];
    seen.set(value, copy);
    for (const entry of value) copy.push(cloneDeep(entry, seen));
    return copy;
  }
  if (value !== null && typeof value === 'object') {
    if (seen.has(value)) return seen.get(value);
    const copy = {};
    seen.set(value, copy);
    for (const key of Object.keys(value)) copy[key] = cloneDeep(value[key], seen);
    return copy;
  }
  return value;
}

function deepFreeze(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Object.keys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function usableId(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  return typeof value === 'number' && Number.isFinite(value);
}

function itemTags(item) {
  if (Array.isArray(item.tags)) return item.tags;
  return typeof item.tags === 'string' ? [item.tags] : [];
}

function goalWeaknessTags(goal) {
  if (Array.isArray(goal.weaknessTags)) return goal.weaknessTags;
  return typeof goal.weaknessTags === 'string' ? [goal.weaknessTags] : [];
}

function matchItemToGoal(item, goal) {
  const idMatch =
    item.goalId !== undefined && item.goalId !== null && item.goalId === goal.id;
  const weaknessTags = goalWeaknessTags(goal);
  const matchedTags = [];
  for (const tag of itemTags(item)) {
    if (weaknessTags.includes(tag) && !matchedTags.includes(tag)) matchedTags.push(tag);
  }
  return {
    matched: idMatch || matchedTags.length > 0,
    idMatch,
    matchedTags,
  };
}

function minuteTolerance(limit) {
  return Math.min(1e-9, Number.EPSILON * Math.max(1, Math.abs(limit)) * 8);
}

function deadlineValue(value) {
  return value !== null && value !== undefined && typeof value === 'number' && Number.isFinite(value)
    ? value
    : Infinity;
}

function selectionReason(entry) {
  const parts = ['Due now'];
  if (entry.overlap) {
    if (entry.matchedGoalIds.length > 0) {
      parts.push(`matches goal ${entry.matchedGoalIds.map((value) => String(value)).join(', ')}`);
    }
    if (entry.matchedTags.length > 0) {
      parts.push(
        `matches goal weakness tag ${entry.matchedTags.map((value) => String(value)).join(', ')}`,
      );
    }
    if (Number.isFinite(entry.deadline)) {
      parts.push(
        entry.deadline === 0
          ? 'deadline is today'
          : `deadline in ${entry.deadline} day${entry.deadline === 1 ? '' : 's'}`,
      );
    }
  } else {
    parts.push('no explicit goal-weakness overlap');
  }
  parts.push('fits the remaining time');
  return `${parts.join('; ')}.`;
}

export function buildDailyPlan(input = {}) {
  const source = asObject(input);
  const standingLimit = nonNegativeMinutes(source.standingLimitMinutes);
  const offeredLimit = nonNegativeMinutes(source.offeredMinutes);

  let effectiveLimitMinutes;
  if (offeredLimit === null) {
    effectiveLimitMinutes = standingLimit === null ? 0 : standingLimit;
  } else if (standingLimit === null) {
    effectiveLimitMinutes = offeredLimit;
  } else {
    effectiveLimitMinutes = Math.min(offeredLimit, standingLimit);
  }

  if (source.limitDecision === 'increase-today') {
    const optInMinutes = nonNegativeMinutes(source.optInMinutes);
    if (optInMinutes !== null && optInMinutes > effectiveLimitMinutes) {
      effectiveLimitMinutes = optInMinutes;
    }
  }

  const goals = [];
  if (Array.isArray(source.goals)) {
    for (const goal of source.goals) {
      if (goal !== null && typeof goal === 'object' && !Array.isArray(goal)) goals.push(goal);
    }
  }

  const dueEntries = [];
  const seenIds = new Set();
  if (Array.isArray(source.dueItems)) {
    for (let index = 0; index < source.dueItems.length; index += 1) {
      const item = source.dueItems[index];
      if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
      if (item.due !== true) continue;
      const id = item.id;
      if (!usableId(id) || seenIds.has(id)) continue;
      seenIds.add(id);

      const matchedGoalIds = [];
      const matchedTags = [];
      let overlap = false;
      let deadline = Infinity;
      for (const goal of goals) {
        const match = matchItemToGoal(item, goal);
        if (!match.matched) continue;
        overlap = true;
        if (match.idMatch && !matchedGoalIds.includes(goal.id)) matchedGoalIds.push(goal.id);
        for (const tag of match.matchedTags) {
          if (!matchedTags.includes(tag)) matchedTags.push(tag);
        }
        const candidateDeadline = deadlineValue(goal.daysUntilDeadline);
        if (candidateDeadline < deadline) deadline = candidateDeadline;
      }

      dueEntries.push({
        item,
        index,
        minutes: itemMinutes(item.minutes),
        overlap,
        deadline,
        matchedGoalIds,
        matchedTags,
      });
    }
  }

  const estimatedTotalMinutes = dueEntries.reduce(
    (total, entry) => total + (entry.minutes === null ? 0 : entry.minutes),
    0,
  );

  const priority = dueEntries.slice().sort((a, b) => {
    if (a.overlap !== b.overlap) return a.overlap ? -1 : 1;
    if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
    return a.index - b.index;
  });

  const tolerance = minuteTolerance(effectiveLimitMinutes);
  const selectedEntries = new Set();
  let remainingMinutes = effectiveLimitMinutes;
  for (const entry of priority) {
    if (entry.minutes === null) continue;
    if (effectiveLimitMinutes <= 0) continue;
    if (entry.minutes - remainingMinutes > tolerance) continue;
    selectedEntries.add(entry);
    remainingMinutes = Math.max(0, remainingMinutes - entry.minutes);
  }

  const selected = [];
  const unfinishedDue = [];
  let selectedMinutes = 0;

  for (const entry of priority) {
    if (!selectedEntries.has(entry)) continue;
    const selectedItem = cloneDeep(entry.item);
    selectedItem.reason = selectionReason(entry);
    selected.push(selectedItem);
    selectedMinutes += entry.minutes;
  }

  for (const entry of dueEntries) {
    if (!selectedEntries.has(entry)) unfinishedDue.push(cloneDeep(entry.item));
  }

  if (
    selectedMinutes > effectiveLimitMinutes &&
    selectedMinutes - effectiveLimitMinutes <= tolerance
  ) {
    selectedMinutes = effectiveLimitMinutes;
  }

  return deepFreeze({
    effectiveLimitMinutes,
    standingLimitMinutes: standingLimit === null ? 0 : standingLimit,
    estimatedTotalMinutes,
    selectedMinutes,
    selected,
    unfinishedDue,
    justReviewAvailable: true,
    scheduleWrites: 0,
    autoAdd: false,
  });
}

export function applyVoluntaryExtraStudy(input = {}) {
  const source = asObject(input);
  const standingLimit = nonNegativeMinutes(source.standingLimitMinutes);
  const extraMinutes = nonNegativeMinutes(source.voluntaryExtraMinutes);
  const completedToday = nonNegativeMinutes(source.completedTodayMinutes);
  const completedMinutes = nonNegativeMinutes(source.completedMinutes);

  const baseline =
    completedToday !== null
      ? completedToday
      : completedMinutes !== null
        ? completedMinutes
        : standingLimit === null
          ? 0
          : standingLimit;

  return deepFreeze({
    standingLimitMinutes: standingLimit === null ? 0 : standingLimit,
    completedTodayMinutes: baseline + (extraMinutes === null ? 0 : extraMinutes),
  });
}

export function accountExploration(input = {}) {
  const source = asObject(input);
  const timeSpentMinutes = nonNegativeMinutes(source.explorationMinutes);
  const standingDueMinutes = nonNegativeMinutes(source.standingDueMinutes);

  const verifiedTargets = [];
  const seenTargets = new Set();
  if (Array.isArray(source.laterUnaidedChecks)) {
    for (const check of source.laterUnaidedChecks) {
      if (check === null || typeof check !== 'object' || Array.isArray(check)) continue;
      if (check.unaided !== true || check.succeeded !== true) continue;
      if (typeof check.target !== 'string' || check.target.trim().length === 0) continue;
      if (seenTargets.has(check.target)) continue;
      seenTargets.add(check.target);
      verifiedTargets.push(check.target);
    }
  }

  const goalIds = [];
  const seenGoalIds = new Set();
  if (Array.isArray(source.relevantGoalIds)) {
    for (const goalId of source.relevantGoalIds) {
      if (!usableId(goalId) || seenGoalIds.has(goalId)) continue;
      seenGoalIds.add(goalId);
      goalIds.push(goalId);
    }
  }

  return deepFreeze({
    timeSpentMinutes: timeSpentMinutes === null ? 0 : timeSpentMinutes,
    fixedMinuteCredit: 0,
    remainingDueMinutes: standingDueMinutes === null ? 0 : standingDueMinutes,
    demonstratedSkill: {
      verifiedCount: verifiedTargets.length,
      verifiedTargets,
    },
    goalRelevance: {
      goalIds,
    },
    scheduleWrites: 0,
  });
}
