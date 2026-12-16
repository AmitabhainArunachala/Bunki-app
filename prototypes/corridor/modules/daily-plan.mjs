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

// Minutes are summed in decimal rather than binary so a full budget cannot
// leave a spendable floating-point sliver behind.
function decimalParts(value) {
  let text = String(value);
  let exponent = 0;
  const eIndex = text.indexOf('e');
  if (eIndex !== -1) {
    exponent = Number(text.slice(eIndex + 1));
    text = text.slice(0, eIndex);
  }
  const dotIndex = text.indexOf('.');
  if (dotIndex !== -1) {
    exponent -= text.length - dotIndex - 1;
    text = text.slice(0, dotIndex) + text.slice(dotIndex + 1);
  }
  text = text.replace(/^0+/, '') || '0';
  return { coefficient: BigInt(text), exponent };
}

function commonExponent(partsList) {
  let exponent = 0;
  for (const parts of partsList) {
    if (parts.exponent < exponent) exponent = parts.exponent;
  }
  return exponent;
}

function unitsAt(parts, exponent) {
  return parts.coefficient * 10n ** BigInt(parts.exponent - exponent);
}

function minutesFromUnits(units, exponent) {
  if (units === 0n) return 0;
  const digits = units.toString();
  if (exponent >= 0) return Number(`${digits}${'0'.repeat(exponent)}`);
  const point = digits.length + exponent;
  if (point <= 0) return Number(`0.${'0'.repeat(-point)}${digits}`);
  return Number(`${digits.slice(0, point)}.${digits.slice(point)}`);
}

function sumMinutes(values) {
  const partsList = values.map(decimalParts);
  const exponent = commonExponent(partsList);
  let units = 0n;
  for (const parts of partsList) units += unitsAt(parts, exponent);
  return minutesFromUnits(units, exponent);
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

function explicitTag(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function explicitTags(value) {
  const source = Array.isArray(value) ? value : [value];
  return source.filter((tag) => explicitTag(tag) !== null);
}

function itemTags(item) {
  return explicitTags(item.tags);
}

function goalWeaknessTags(goal) {
  return explicitTags(goal.weaknessTags);
}

function matchItemToGoal(item, goal) {
  const idMatch = usableId(item.goalId) && usableId(goal.id) && item.goalId === goal.id;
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

  const limitParts = decimalParts(effectiveLimitMinutes);
  const minuteParts = [limitParts];
  for (const entry of dueEntries) {
    entry.minuteParts = entry.minutes === null ? null : decimalParts(entry.minutes);
    if (entry.minuteParts !== null) minuteParts.push(entry.minuteParts);
  }
  const minuteExponent = commonExponent(minuteParts);
  const limitUnits = unitsAt(limitParts, minuteExponent);
  let estimatedUnits = 0n;
  for (const entry of dueEntries) {
    if (entry.minuteParts !== null) estimatedUnits += unitsAt(entry.minuteParts, minuteExponent);
  }
  const estimatedTotalMinutes = minutesFromUnits(estimatedUnits, minuteExponent);

  const priority = dueEntries.slice().sort((a, b) => {
    if (a.overlap !== b.overlap) return a.overlap ? -1 : 1;
    if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
    return a.index - b.index;
  });

  const selectedEntries = new Set();
  let remainingUnits = limitUnits;
  if (effectiveLimitMinutes > 0) {
    for (const entry of priority) {
      if (entry.minuteParts === null) continue;
      const costUnits = unitsAt(entry.minuteParts, minuteExponent);
      if (costUnits > remainingUnits) continue;
      selectedEntries.add(entry);
      remainingUnits -= costUnits;
    }
  }

  const selected = [];
  const unfinishedDue = [];
  let selectedUnits = 0n;

  for (const entry of priority) {
    if (!selectedEntries.has(entry)) continue;
    const selectedItem = cloneDeep(entry.item);
    selectedItem.reason = selectionReason(entry);
    selected.push(selectedItem);
    selectedUnits += unitsAt(entry.minuteParts, minuteExponent);
  }

  for (const entry of dueEntries) {
    if (!selectedEntries.has(entry)) unfinishedDue.push(cloneDeep(entry.item));
  }

  const selectedMinutes = minutesFromUnits(selectedUnits, minuteExponent);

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
    completedTodayMinutes: sumMinutes([baseline, extraMinutes === null ? 0 : extraMinutes]),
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
