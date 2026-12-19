/* global structuredClone */
/** An Undo retry can follow a durable Back. Never send a stale request in a new revision,
 * lose a previous request on an uncertain outcome or dispatch after the room locks. */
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
  ['assessmentSuppressionRetries', 'performAssessmentSuppression'],
);

function trial(mode) {
  const state = { revision: 4, blockOnEntry: false },
    calls = [];
  let owned = true,
    serial = 0;
  const snapshot = () => ({
    revision: state.revision,
    identity: { accountId: 'a', learnerId: 'l' },
    record: {},
  });
  const recordApp = {
    current: () => ({ status: 'active', snapshot: snapshot() }),
    async suppressAssessmentLearning(meta, producer) {
      if (state.blockOnEntry) owned = false;
      const input = typeof producer === 'function' ? producer(snapshot()) : producer;
      calls.push(structuredClone({ meta, input }));
      if (calls.length === 1) {
        if (mode === 'protected')
          return { status: 'recovery-required', reason: 'storage-or-source-failure' };
        throw Object.assign(new Error('synthetic'), { code: mode });
      }
      if (input.expectedRevision !== state.revision)
        throw Object.assign(new Error('superseded'), { code: 'assessment-store-superseded' });
      return { status: 'active', learningSuppression: { remaining: 0 } };
    },
  };
  const run = new Function(
    'recordApp',
    'recordWritable',
    'recordFailure',
    'practiceIdentity',
    'const recordEpoch=1;\n' + definitions + '\nreturn performAssessmentSuppression;',
  )(
    recordApp,
    (epoch) => owned && epoch === 1,
    (_reason, protectedState) => {
      if (protectedState) owned = false;
    },
    () => 'retry-' + ++serial,
  );
  return { state, calls, press: () => run({ kind: 'undo', followupId: 'one' }) };
}

async function exercise(trial, assert) {
  const shape = (call, revision) => {
    assert.deepEqual(Object.keys(call).sort(), ['input', 'meta']);
    assert.deepEqual(Object.keys(call.meta).sort(), ['changeId', 'occurredAt']);
    assert.equal(typeof call.meta.changeId, 'string');
    assert.equal(typeof call.meta.occurredAt, 'string');
    assert.equal(Number.isFinite(Date.parse(call.meta.occurredAt)), true);
    assert.deepEqual(call.input, {
      kind: 'undo',
      followupId: 'one',
      expectedRevision: revision,
      scope: { accountId: 'a', learnerId: 'l' },
    });
  };

  const fresh = (mode) => {
    const t = trial(mode);
    assert.deepEqual(t.state, { revision: 4, blockOnEntry: false });
    assert.deepEqual(t.calls, []);
    return t;
  };

  const first = async (t) => {
    assert.equal(await t.press(), false);
    assert.equal(t.calls.length, 1);
    shape(t.calls[0], 4);
    return t.calls[0];
  };

  {
    // Validation refusal at the current revision: retry with the same identity.
    const t = fresh('invalid-record');
    const original = await first(t);
    assert.equal(await t.press(), true);
    assert.equal(t.calls.length, 2);
    assert.deepEqual(t.calls[1], original);
    assert.deepEqual(t.state, { revision: 4, blockOnEntry: false });
  }

  {
    // Back advanced the page: the retry needs a fresh identity at the new revision.
    const t = fresh('invalid-record');
    const original = await first(t);
    t.state.revision += 1;
    assert.deepEqual(t.state, { revision: 5, blockOnEntry: false });
    assert.equal(await t.press(), true);
    assert.equal(t.calls.length, 2);
    shape(t.calls[1], t.state.revision);
    assert.notEqual(t.calls[1].meta.changeId, original.meta.changeId);
  }

  {
    // Superseded snapshot is refused before commit; retry at the new revision.
    const t = fresh('assessment-store-superseded');
    const original = await first(t);
    t.state.revision += 1;
    assert.deepEqual(t.state, { revision: 5, blockOnEntry: false });
    assert.equal(await t.press(), true);
    assert.equal(t.calls.length, 2);
    shape(t.calls[1], t.state.revision);
    assert.notEqual(t.calls[1].meta.changeId, original.meta.changeId);
  }

  {
    // Storage outcome is unknown after dispatch: never retry the host call.
    const t = fresh('protected');
    await first(t);
    assert.equal(await t.press(), false);
    assert.equal(t.calls.length, 1);
    assert.deepEqual(t.state, { revision: 4, blockOnEntry: false });
  }

  {
    // The page becomes nonwritable while waiting, before host handoff.
    const t = fresh('invalid-record');
    await first(t);
    t.state.blockOnEntry = true;
    assert.deepEqual(t.state, { revision: 4, blockOnEntry: true });
    assert.equal(await t.press(), false);
    assert.equal(t.calls.length, 1);
  }

  {
    // An unclassified throw at the current revision keeps the original identity.
    const t = fresh('unclassified');
    const original = await first(t);
    assert.equal(await t.press(), true);
    assert.equal(t.calls.length, 2);
    assert.deepEqual(t.calls[1], original);
    assert.deepEqual(t.state, { revision: 4, blockOnEntry: false });
  }
}

test('Undo after Back renews only a known refusal and cannot write from a protected room', async () => {
  await exercise(trial, assert);
});
