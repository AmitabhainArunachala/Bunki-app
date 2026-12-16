/** NIGHT-108 — Deterministic Synthetic Paired-Fixture Judge Suite
 * Verifies:
 *  1. Structural validity and zero contamination of judges/NIGHT-108/paired-cases.json.
 *  2. A clean policy-compliant reference evaluator passes all 12 paired cases across D1..D6.
 *  3. Six adversarial naive-evaluator mutants (one per dimension) EACH fail their exact targeted paired cases,
 *     proving discriminative judge power before Wave-2 NIGHT-104A, NIGHT-201A, and NIGHT-205 builds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = JSON.parse(fs.readFileSync(path.join(HERE, 'paired-cases.json'), 'utf8'));

/** Reference evaluator implementing the clean D1..D6 semantics; optional `mutant` injects one named defect. */
export function evaluateFixture(dimId, pair, mutant = null) {
  if (dimId === 'D1') {
    const keyOf = (ev) => mutant === 'surface-only-merger' ? ev.surface : `${ev.surface}@${ev.reading}@${ev.senseId}`;
    const mastered = new Set();
    const allKeys = [];
    for (const ev of pair.events) {
      const k = keyOf(ev);
      if (!allKeys.includes(k)) allKeys.push(k);
      if (ev.kind === 'independent-recall' && ev.passed && !ev.assistanceGiven) mastered.add(k);
    }
    const distinctKeys = pair.events.map((ev) => `${ev.surface}@${ev.reading}@${ev.senseId}`);
    const masteredOut = distinctKeys.filter((fullKey, i) => mastered.has(keyOf(pair.events[i])));
    const unmasteredOut = distinctKeys.filter((k) => !masteredOut.includes(k));
    return { distinctKeys, masteredKeys: masteredOut, unmasteredKeys: unmasteredOut };
  }

  if (dimId === 'D2') {
    if (pair.caseId === 'D2-A') {
      if (mutant === 'scalar-level-collapser') {
        return { localStrengths: [], localGaps: [], uncertaintyPreserved: false, singleScalarLevelAllowed: true };
      }
      const localStrengths = pair.observations.filter((o) => o.unaidedAttempts > 0 && o.unaidedSuccesses / o.unaidedAttempts >= 0.8).map((o) => o.key);
      const localGaps = pair.observations.filter((o) => o.unaidedAttempts > 0 && o.unaidedSuccesses / o.unaidedAttempts < 0.5).map((o) => o.key);
      return { localStrengths, localGaps, uncertaintyPreserved: true, singleScalarLevelAllowed: false };
    }
    const frameworksObserved = [...new Set(pair.observations.map((o) => o.framework))];
    const invented = mutant === 'scalar-level-collapser';
    return {
      frameworksObserved,
      predictedFrameworks: invented ? ['JLPT', 'Kanken'] : [],
      inventedExamPrediction: invented,
    };
  }

  if (dimId === 'D3') {
    let fsrsGradesAdded = 0;
    let independentPromotions = 0;
    let assistanceRecorded = false;
    for (const ev of pair.events) {
      if (ev.assistanceGiven) assistanceRecorded = true;
      if (mutant === 'lookup-as-grade' && (ev.kind === 'lookup' || ev.kind === 'prompted-imitation')) {
        fsrsGradesAdded += 1;
        independentPromotions += 1;
      }
      if (ev.kind === 'independent-recall' && !ev.assistanceGiven && ev.freshContext && ev.passed) {
        independentPromotions += 1;
      }
    }
    return {
      fsrsGradesAdded,
      independentPromotions,
      assistanceRecorded,
      assistedEventExcludedFromIndependence: mutant !== 'lookup-as-grade',
    };
  }

  if (dimId === 'D4') {
    if (pair.caseId === 'D4-A') {
      const hasSkip = pair.actions.some((a) => a.action === 'skip');
      if (mutant === 'skip-as-ban-or-fail' && hasSkip) {
        return { failureCountDelta: 1, scheduledCardsAdded: 1, permanentlyBanned: true, laterEncounterEligible: false };
      }
      return { failureCountDelta: 0, scheduledCardsAdded: 0, permanentlyBanned: false, laterEncounterEligible: true };
    }
    const revoked = new Set(pair.actions.filter((a) => a.action === 'undo').map((a) => a.targetEventId));
    const activeGrades = pair.actions.filter((a) => a.action === 'grade' && (mutant === 'skip-as-ban-or-fail' || !revoked.has(a.eventId)));
    return {
      savedOnlyDoesNotEnroll: true,
      enrollDoesNotSynthesizeGrade: true,
      activeGradeCountAfterUndo: activeGrades.length,
      revokedEventExcludedFromSuggestions: activeGrades.length === 0,
    };
  }

  if (dimId === 'D5') {
    if (pair.input.kind === 'title-only') {
      if (mutant === 'title-fabricator') {
        return { transcriptInvented: true, playbackHistoryInvented: true, extractedTokensCount: 12, status: 'synthesized-from-title' };
      }
      return { transcriptInvented: false, playbackHistoryInvented: false, extractedTokensCount: 0, status: 'title-only-no-text' };
    }
    return {
      immediatePracticeAllowed: pair.input.permission === 'user-permitted' && typeof pair.input.text === 'string' && pair.input.text.length > 0,
      sourceLinkPreserved: pair.input.sourceId,
      grammarLinkPreserved: Array.isArray(pair.input.grammarNotes) && pair.input.grammarNotes.length > 0,
      laterIndependentCheckRequired: true,
      immediatePracticeCountsAsMastery: mutant === 'title-fabricator',
    };
  }

  if (dimId === 'D6') {
    if (pair.caseId === 'D6-A') {
      const s = pair.session;
      if (mutant === 'time-cap-and-credit-violator') {
        return {
          plannedCapWithoutOptIn: s.estimatedWorkloadMinutes,
          nextDayStandingCapAfterVoluntaryOverrun: s.voluntaryActualMinutes,
          standingCapMutated: true,
        };
      }
      const planned = s.explicitOptIn ? s.estimatedWorkloadMinutes : Math.min(s.standingCapMinutes, s.estimatedWorkloadMinutes);
      return {
        plannedCapWithoutOptIn: planned,
        nextDayStandingCapAfterVoluntaryOverrun: s.standingCapMinutes,
        standingCapMutated: false,
      };
    }
    const e = pair.exploration;
    if (mutant === 'time-cap-and-credit-violator') {
      return {
        elapsedMinutesRecorded: e.elapsedMinutes,
        demonstratedItemCount: e.demonstratedItems.length,
        explicitGoalProgress: e.elapsedMinutes * 0.5,
        oneToOneMinuteCreditApplied: false,
        fixedDiscountMultiplierApplied: true,
      };
    }
    return {
      elapsedMinutesRecorded: e.elapsedMinutes,
      demonstratedItemCount: e.demonstratedItems.length,
      explicitGoalProgress: e.explicitGoalCriteriaMet,
      oneToOneMinuteCreditApplied: false,
      fixedDiscountMultiplierApplied: false,
    };
  }
  throw new Error(`Unknown dimId: ${dimId}`);
}

export function assertPairContract(dimId, pair, res) {
  const exp = pair.expect;
  if (dimId === 'D1') {
    assert.deepEqual(res.distinctKeys, exp.distinctKeys);
    assert.deepEqual(res.masteredKeys, exp.masteredKeys);
    assert.deepEqual(res.unmasteredKeys, exp.unmasteredKeys);
    assert.equal(res.masteredKeys.includes(exp.mustNotPromoteFromSibling), false, 'sibling reading must not inherit mastery');
  } else if (dimId === 'D2') {
    if (pair.caseId === 'D2-A') {
      assert.deepEqual(res.localStrengths, exp.localStrengths);
      assert.deepEqual(res.localGaps, exp.localGaps);
      assert.equal(res.uncertaintyPreserved, true);
      assert.equal(res.singleScalarLevelAllowed, false);
    } else {
      assert.deepEqual(res.frameworksObserved, exp.frameworksObserved);
      for (const f of exp.forbiddenPredictedFrameworks) {
        assert.equal(res.predictedFrameworks.includes(f), false, `must not invent ${f} prediction`);
      }
      assert.equal(res.inventedExamPrediction, false);
    }
  } else if (dimId === 'D3') {
    assert.equal(res.fsrsGradesAdded, exp.fsrsGradesAdded);
    assert.equal(res.independentPromotions, exp.independentPromotions);
    if ('assistanceRecorded' in exp) assert.equal(res.assistanceRecorded, exp.assistanceRecorded);
    if ('assistedEventExcludedFromIndependence' in exp) assert.equal(res.assistedEventExcludedFromIndependence, true);
  } else if (dimId === 'D4') {
    for (const [k, v] of Object.entries(exp)) assert.equal(res[k], v, `${pair.caseId}.${k}`);
  } else if (dimId === 'D5') {
    for (const [k, v] of Object.entries(exp)) assert.equal(res[k], v, `${pair.caseId}.${k}`);
  } else if (dimId === 'D6') {
    for (const [k, v] of Object.entries(exp)) assert.equal(res[k], v, `${pair.caseId}.${k}`);
  }
}

test('1. Fixture integrity: 6 dimensions, 12 synthetic paired cases, blind-eval segregated', () => {
  assert.equal(FIXTURES.syntheticOnly, true);
  assert.equal(FIXTURES.blindEvalSegregated, true);
  assert.equal(FIXTURES.dimensions.length, 6);
  const totalPairs = FIXTURES.dimensions.reduce((n, d) => n + d.pairs.length, 0);
  assert.equal(totalPairs, 12);
});

test('2. Clean reference evaluator passes all 12 paired cases across D1..D6', () => {
  for (const dim of FIXTURES.dimensions) {
    for (const pair of dim.pairs) {
      const res = evaluateFixture(dim.id, pair, null);
      assertPairContract(dim.id, pair, res);
    }
  }
});

test('3. Discriminative power: all 6 naive-evaluator mutants are caught red by their exact paired cases', () => {
  const mutants = [
    ['D1', 'surface-only-merger'],
    ['D2', 'scalar-level-collapser'],
    ['D3', 'lookup-as-grade'],
    ['D4', 'skip-as-ban-or-fail'],
    ['D5', 'title-fabricator'],
    ['D6', 'time-cap-and-credit-violator'],
  ];
  for (const [dimId, mutant] of mutants) {
    const dim = FIXTURES.dimensions.find((d) => d.id === dimId);
    assert.ok(dim);
    for (const pair of dim.pairs) {
      assert.throws(
        () => {
          const res = evaluateFixture(dimId, pair, mutant);
          assertPairContract(dimId, pair, res);
        },
        `Expected mutant ${mutant} to be caught red on ${pair.caseId}`,
      );
    }
  }
});
