/* global structuredClone */
/** A rejected terminal action may leave the record writable. A subsequent
 * Finish or Stop must never send the other decision to the host. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { fixtureDefinitions } from '../prototypes/corridor/tools/corridor-fixture-source.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const definitions = fixtureDefinitions(
  readFileSync(new URL('../prototypes/corridor/corridor.js', import.meta.url), 'utf8'),
  ['assessmentCommand', 'assessmentFinalizationRetry', 'performAssessmentV2'],
);

function trial(firstOutcome = 'refused') {
  const state = {
    epoch: 3,
    revision: 21,
    revisionId: 'rev-a',
    attemptId: 'first',
    scope: { accountId: 'a', learnerId: 'l' },
    clock: 'clock',
  };
  const calls = [];
  let writable = true,
    serial = 0,
    ms = 100;
  const current = () => ({
    status: 'active',
    snapshot: { revision: state.revision, identity: state.scope },
  });
  const recordApp = {
    current,
    async finalizeAssessment(meta, proposal) {
      const input = typeof proposal === 'function' ? proposal(current().snapshot) : proposal;
      calls.push(structuredClone({ meta, input }));
      if (calls.length === 1) {
        if (firstOutcome === 'uncertain')
          return { status: 'recovery-required', reason: 'ack-lost' };
        throw new Error('planning-refused');
      }
      return { status: 'active' };
    },
  };
  const currentAssessmentV2 = () => ({
    attempt: {
      attemptId: state.attemptId,
      revisionId: state.revisionId,
      scope: state.scope,
      status: 'in-progress',
    },
  });
  const deps = {
    state,
    recordApp,
    currentAssessmentV2,
    S: { view: 'mock' },
    assessmentV2Module: {
      commandAssessmentV2(_library, command) {
        return {
          attempt: {
            attemptId: command.attemptId,
            revisionId: 'finished',
            status: command.action.kind === 'abandon' ? 'abandoned' : 'submitted',
          },
        };
      },
      selectAssessmentV2: (preview) => preview,
    },
    practiceIdentity: () => 'command-' + ++serial,
    recordWritable: (epoch = state.epoch) => writable && epoch === state.epoch,
    recordReady: () => writable,
    recordFailure: (_reason, protect) => {
      if (protect) writable = false;
    },
    render: () => {},
    Date: class extends Date {
      static now() {
        return ++ms;
      }
    },
    performance: { now: () => ++ms },
  };
  const dispatch = new Function(
    ...Object.keys(deps),
    `
    "use strict";
    let assessmentV2Pending=false, recordEpoch, assessmentClockSession;
    ${definitions}
    return {
      press(action) {
        recordEpoch=state.epoch; assessmentClockSession=state.clock;
        return performAssessmentV2(action);
      },
      pending:()=>assessmentV2Pending,
    };
  `,
  )(...Object.values(deps));
  return { state, calls, ...dispatch };
}

async function exercise(trial, assert) {
  const clone = (value) => {
    if (Array.isArray(value)) return value.map(clone);
    if (value && typeof value === 'object') {
      const copy = {};
      for (const key of Object.keys(value)) copy[key] = clone(value[key]);
      return copy;
    }
    return value;
  };

  const snapshot = (state) => clone(state);

  const sameValue = (left, right) => {
    if (Object.is(left, right)) return true;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    for (const key of leftKeys) {
      if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
      if (!sameValue(left[key], right[key])) return false;
    }
    return true;
  };

  const sameIntent = (left, right) => {
    if (!left || !right || left.kind !== right.kind) return false;
    if (left.kind === 'close-block') return left.blockId === right.blockId;
    return true;
  };

  const checkCall = (call, action, expectedState, label) => {
    assert.ok(call, `${label}: expected a recorded call`);
    assert.ok(call.meta, `${label}: expected call.meta`);
    assert.ok(call.input, `${label}: expected call.input`);
    assert.deepEqual(
      call.input.action,
      action,
      `${label}: action must match the current requested action`,
    );
    assert.equal(
      call.input.attemptId,
      expectedState.attemptId,
      `${label}: attemptId must match the current attempt`,
    );
    assert.equal(
      call.input.expectedRevisionId,
      expectedState.revisionId,
      `${label}: expectedRevisionId must match the current store revisionId`,
    );
    assert.equal(
      call.input.expectedRevision,
      expectedState.revision,
      `${label}: expectedRevision must match the current store revision`,
    );
    assert.equal(
      call.input.clockSessionId,
      expectedState.clock,
      `${label}: clockSessionId must match the current clock session`,
    );
    assert.deepEqual(
      call.input.scope,
      expectedState.scope,
      `${label}: scope must match the current scope`,
    );
  };

  const replaceScopeFor = (learnerId) => (state) => {
    state.scope = { accountId: state.scope.accountId, learnerId };
  };

  const scenarios = [
    { name: 'submit then abandon', first: { kind: 'submit' }, second: { kind: 'abandon' } },
    { name: 'abandon then submit', first: { kind: 'abandon' }, second: { kind: 'submit' } },
    {
      name: 'close-block then abandon',
      first: { kind: 'close-block', blockId: 'b' },
      second: { kind: 'abandon' },
    },
    {
      name: 'abandon then close-block',
      first: { kind: 'abandon' },
      second: { kind: 'close-block', blockId: 'b' },
    },
    { name: 'unchanged submit', first: { kind: 'submit' }, second: { kind: 'submit' } },
    {
      name: 'unchanged close-block',
      first: { kind: 'close-block', blockId: 'b' },
      second: { kind: 'close-block', blockId: 'b' },
    },
    {
      name: 'changed block id',
      first: { kind: 'close-block', blockId: 'b' },
      second: { kind: 'close-block', blockId: 'c' },
    },
    {
      name: 'same submit with changed attemptId',
      first: { kind: 'submit' },
      second: { kind: 'submit' },
      mutate: (state) => {
        state.attemptId = `${state.attemptId}-next`;
      },
    },
    {
      name: 'same submit with changed revisionId',
      first: { kind: 'submit' },
      second: { kind: 'submit' },
      mutate: (state) => {
        state.revisionId = `${state.revisionId}-next`;
      },
    },
    {
      name: 'same submit with changed revision',
      first: { kind: 'submit' },
      second: { kind: 'submit' },
      mutate: (state) => {
        state.revision += 1;
      },
    },
    {
      name: 'same submit with changed clock',
      first: { kind: 'submit' },
      second: { kind: 'submit' },
      mutate: (state) => {
        state.clock = `${state.clock}-next`;
      },
    },
    {
      name: 'same submit with changed scope.learnerId',
      first: { kind: 'submit' },
      second: { kind: 'submit' },
      mutate: replaceScopeFor('l-next'),
    },
  ];

  for (const scenario of scenarios) {
    const game = trial();
    const state = game.state;
    const firstAction = { ...scenario.first };
    const beforeFirst = snapshot(state);

    assert.equal(game.calls.length, 0, `${scenario.name}: trial must start with no calls`);
    const firstResult = await game.press(firstAction);
    assert.equal(
      firstResult,
      false,
      `${scenario.name}: first press must resolve false after the precommit refusal`,
    );
    assert.equal(game.calls.length, 1, `${scenario.name}: refusal must leave exactly one call`);

    const firstCall = game.calls[0];
    checkCall(firstCall, firstAction, beforeFirst, `${scenario.name}: refused call`);
    assert.deepEqual(
      snapshot(state),
      beforeFirst,
      `${scenario.name}: precommit refusal must not change state`,
    );

    if (scenario.mutate) scenario.mutate(state);
    const secondAction = { ...scenario.second };
    const beforeSecond = snapshot(state);

    const secondResult = await game.press(secondAction);
    assert.equal(
      secondResult,
      true,
      `${scenario.name}: second press must resolve true after the retry`,
    );
    assert.equal(
      game.calls.length,
      2,
      `${scenario.name}: accepted retry must leave exactly two calls`,
    );

    const secondCall = game.calls[1];
    checkCall(secondCall, secondAction, beforeSecond, `${scenario.name}: accepted call`);

    const reused = firstCall.meta.changeId === secondCall.meta.changeId;
    const reusable = sameIntent(firstAction, secondAction) && sameValue(beforeFirst, beforeSecond);
    assert.equal(
      reused,
      reusable,
      `${scenario.name}: changeId must be reused only for the same intent with unchanged state`,
    );
  }
}

test('the current terminal command and authority select the retry after a planning refusal', async () => {
  await exercise(trial, assert);
});

test('an exact repeat keeps both time samples, operation identifier and payload', async () => {
  for (const action of [
    { kind: 'submit' },
    { kind: 'abandon' },
    { kind: 'close-block', blockId: 'last' },
  ]) {
    const f = trial();
    assert.equal(await f.press(action), false);
    assert.equal(f.pending(), false);
    assert.equal(await f.press({ ...action }), true);
    assert.equal(f.calls.length, 2);
    assert.deepEqual(f.calls[1], f.calls[0]);
    assert.equal(f.pending(), false);
  }
});

test('a new owner, account or changed decision cannot borrow a failed operation ID', async () => {
  for (const change of ['epoch', 'account', 'action', 'submit-vs-close']) {
    const f = trial();
    const action = { kind: 'submit' };
    assert.equal(await f.press(action), false);
    if (change === 'epoch') f.state.epoch++;
    if (change === 'account') f.state.scope.accountId = 'another';
    if (change === 'action') action.kind = 'abandon';
    const next = change === 'submit-vs-close' ? { kind: 'close-block', blockId: 'last' } : action;
    assert.equal(await f.press(next), true);
    assert.equal(f.calls.length, 2);
    assert.deepEqual(f.calls[1].input.action, next);
    assert.deepEqual(f.calls[1].input.scope, f.state.scope);
    assert.notEqual(f.calls[1].meta.changeId, f.calls[0].meta.changeId, change);
    assert.notEqual(f.calls[1].meta.occurredAt, f.calls[0].meta.occurredAt, change);
  }
});

test('uncertain acknowledgement locks both directions until recovery', async () => {
  for (const [first, second] of [
    ['submit', 'abandon'],
    ['abandon', 'submit'],
  ]) {
    const f = trial('uncertain');
    assert.equal(await f.press({ kind: first }), false);
    assert.equal(f.pending(), false);
    assert.equal(await f.press({ kind: second }), false);
    assert.equal(await f.press({ kind: first }), false);
    assert.equal(f.calls.length, 1);
  }
});
