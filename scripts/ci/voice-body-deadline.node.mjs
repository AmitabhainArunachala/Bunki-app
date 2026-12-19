/* global AbortController, Headers, ReadableStream, Response */
/** Offline QA only. A controlled clock, synthetic memory store and deferred transport. */
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { setImmediate as turn } from 'node:timers/promises';
import { test } from 'node:test';
import { createVoiceClient, VoiceError } from '../../prototypes/corridor/modules/voice-client.mjs';

const text = '雨の日は本を読む。',
  voiceKey = 'article:a1';
const budget = {
  capCents: 99,
  spentCents: 3,
  reservedCents: 2,
  remainingCents: 94,
  daySpentCents: 2,
  dayCapCents: 45,
};
const packet = {
  token: 'nsrs_prod_syntheticfixture.' + '0'.repeat(64),
  scope: { environment: 'prod', learner: 'sample', installation: 'bunki-' + '1'.repeat(32) },
};
const media = Uint8Array.of(3, 5, 7);
const payload = {
  speech: media.buffer,
  refusal: { error: 'day-budget', dayCapCents: 45, capCents: 99 },
  budget,
  pairing: packet,
  pairRefusal: { error: 'pairing-unavailable' },
};
const afterTurn = async () => {
  await turn();
  await turn();
};
function make(kind, { status, stream = false } = {}) {
  const pair = ['pairing', 'pairRefusal'].includes(kind);
  const endpoint = pair
    ? '/v1/pair/redeem-speak'
    : kind === 'budget'
      ? '/v1/audio/budget'
      : '/v1/audio/speak';
  const server = 'http://127.0.0.1:9';
  const codes = { refusal: 429, pairRefusal: 503 };
  const head = Promise.withResolvers(),
    body = Promise.withResolvers();
  const calls = [],
    effects = [],
    timers = [];
  let now = 0,
    reads = 0,
    control,
    native,
    state = { kind: 'pending' };
  const outer = new AbortController();
  const store = {
    read: async () => (pair ? null : { ...packet, server }),
    write: async () => {
      effects.push('write');
    },
    end: async () => {
      effects.push('end');
    },
    clear: async () => {
      effects.push('clear');
    },
  };
  const client = createVoiceClient({
    store,
    timeoutMs: 100,
    after: (delay, run) => {
      const t = { at: now + delay, run, done: 0, fired: false };
      timers.push(t);
      return () => {
        t.done++;
      };
    },
    fetch: (url, init) => {
      calls.push({ correct: url === server + endpoint, signal: init.signal });
      return head.promise;
    },
  });
  const p = pair
    ? client.pair({ learner: 'sample', code: '0'.repeat(12) + ' server: ' + server })
    : kind === 'budget'
      ? client.budget({ signal: outer.signal })
      : client.speak({ text, voiceKey, signal: outer.signal });
  p.then(
    (value) => {
      state = { kind: 'fulfilled', value };
    },
    (error) => {
      state = { kind: 'rejected', error };
    },
  );
  function headers() {
    const mime = kind === 'speech' ? 'audio/mpeg' : 'application/json';
    const init = {
      status: status ?? codes[kind] ?? 200,
      headers: { 'Content-Type': mime, 'X-NSRS-Audio-Voice-Id': 'synthetic' },
    };
    if (stream) {
      const bytes = new ReadableStream({
        start(c) {
          control = c;
          c.enqueue(Uint8Array.of(9));
        },
      });
      native = new Response(bytes, init);
      head.resolve(native);
    } else {
      const read = () => {
        reads++;
        return body.promise;
      };
      head.resolve({
        status: init.status,
        headers: new Headers(init.headers),
        arrayBuffer: read,
        json: read,
      });
    }
  }
  const tick = async (at) => {
    await afterTurn(); // let the real client finish its async ready() at the prior clock time
    now = at;
    for (const t of [...timers])
      if (!t.done && !t.fired && t.at <= now) {
        t.fired = true;
        t.run();
      }
    await afterTurn();
  };
  const late = async () => {
    if (stream) {
      try {
        control.close();
      } catch {
        /* closed by consumer */
      }
    } else body.resolve(payload[kind]);
    await afterTurn();
  };
  async function pendingBody() {
    await tick(79);
    headers();
    await tick(99);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].correct, true);
    assert.equal(stream ? native.bodyUsed : reads === 1, true, 'body started');
    assert.equal(state.kind, 'pending');
  }
  function clean() {
    assert.equal(calls.length, 1, 'no retry');
    assert.equal(calls[0].correct, true);
    assert.deepEqual(
      timers.map((t) => [t.at, t.done]),
      [[100, 1]],
      'one deadline from start, canceled once',
    );
    assert.equal(
      getEventListeners(outer.signal, 'abort').length,
      0,
      'caller stop listener removed',
    );
  }
  function assertExpired() {
    if (pair)
      assert.deepEqual(state, { kind: 'fulfilled', value: { ok: false, code: 'voice-timeout' } });
    else {
      assert.equal(state.kind, 'rejected', 'must settle at the original deadline');
      assert.ok(state.error instanceof VoiceError);
      assert.equal(state.error.code, 'voice-timeout');
    }
    assert.equal(calls[0].signal.aborted, true, 'transport canceled');
    clean();
  }
  return {
    calls,
    outer,
    tick,
    headers,
    body,
    pendingBody,
    clean,
    assertExpired,
    late,
    effects,
    client,
    state: () => state,
    reads: () => reads,
  };
}

for (const kind of Object.keys(payload)) {
  test(
    kind + ' stalled body resolves at the original deadline, ignoring late bytes and late state',
    async () => {
      const r = make(kind);
      await r.pendingBody();
      await r.tick(100);
      r.assertExpired();
      const outcome = r.state();
      r.outer.abort();
      await r.late();
      assert.equal(r.state(), outcome);
      assert.deepEqual(r.effects, []);
      assert.equal(r.client.paired(), !kind.toLowerCase().startsWith('pair'));
      r.clean();
    },
  );
  test(kind + ' prompt body retains the original response contract', async () => {
    const r = make(kind);
    await r.pendingBody();
    await r.late();
    const { value, error } = r.state();
    if (kind === 'speech') {
      assert.deepEqual(value.bytes, media);
      assert.equal(value.contentType, 'audio/mpeg');
      assert.equal(value.voiceId, 'synthetic');
      assert.ok(value.inputKey);
    } else if (kind === 'refusal') {
      assert.equal(error.code, 'day-budget');
      assert.equal(error.status, 429);
      assert.deepEqual(error.figures, { capCents: 99, dayCapCents: 45 });
    } else if (kind === 'budget') assert.deepEqual(value, budget);
    else if (kind === 'pairing')
      assert.deepEqual(value, { ok: true, installation: packet.scope.installation });
    else assert.deepEqual(value, { ok: false, code: 'pairing-unavailable' });
    assert.deepEqual(r.effects, kind === 'pairing' ? ['write'] : []);
    r.clean();
    r.outer.abort();
    await r.tick(100);
    assert.equal(r.calls[0].signal.aborted, false, 'completed transport detached');
  });
}
for (const kind of ['speech', 'refusal', 'budget']) {
  test(kind + ' caller stop while blocked wins and late rejection is consumed', async () => {
    const r = make(kind);
    await r.pendingBody();
    r.outer.abort();
    await afterTurn();
    const outcome = r.state();
    assert.equal(outcome.kind, 'rejected');
    assert.equal(outcome.error.name, 'AbortError');
    assert.equal(r.calls[0].signal.aborted, true);
    r.clean();
    await r.tick(100);
    r.body.reject(new Error('late synthetic failure'));
    await afterTurn();
    assert.equal(r.state(), outcome);
    assert.deepEqual(r.effects, []);
    r.clean();
  });
  test(kind + ' timeout still wins with a real partially read uncooperative stream', async () => {
    const r = make(kind, { stream: true });
    await r.pendingBody();
    await r.tick(100);
    r.assertExpired();
    await r.late();
    r.assertExpired();
    assert.deepEqual(r.effects, []);
  });
}
test('a transport ignoring abort before headers does not start a body after timeout', async () => {
  const r = make('speech');
  await r.tick(100);
  r.assertExpired();
  r.headers();
  await afterTurn();
  assert.equal(r.reads(), 0);
  r.assertExpired();
  assert.deepEqual(r.effects, []);
});
test('caller abort wins before headers even with a non-cooperative transport', async () => {
  const r = make('speech');
  await r.tick(15);
  r.outer.abort();
  await afterTurn();
  assert.equal(r.state().error?.name, 'AbortError');
  r.clean();
  r.headers();
  await r.tick(100);
  assert.equal(r.reads(), 0);
  assert.equal(r.state().error?.name, 'AbortError');
});
for (const [kind, code] of [
  ['speech', 'network-failed'],
  ['budget', 'invalid-response'],
  ['refusal', 'speak-failed'],
]) {
  test(kind + ' failed body preserves ordinary non-timeout mapping', async () => {
    const r = make(kind);
    await r.pendingBody();
    r.body.reject(new Error('synthetic failure'));
    await afterTurn();
    assert.equal(r.state().error?.code, code);
    r.clean();
  });
}
test('ordinary refusal retains the original end-of-pairing behavior', async () => {
  const r = make('refusal', { status: 401 });
  await r.pendingBody();
  r.body.resolve({ error: 'authentication-required' });
  await afterTurn();
  assert.equal(r.state().error?.code, 'authentication-required');
  assert.equal(r.client.paired(), false);
  assert.ok(r.client.ended());
  assert.deepEqual(r.effects, ['end']);
  r.clean();
});
test('a refused budget request still uses the status directly and needs no body', async () => {
  const r = make('budget', { status: 503 });
  await r.tick(80);
  r.headers();
  await afterTurn();
  assert.equal(r.state().error?.code, 'budget-unavailable');
  assert.equal(r.reads(), 0);
  r.clean();
});
test('a cooperative body abort remains an AbortError, not a response error', async () => {
  const r = make('speech');
  await r.pendingBody();
  r.calls[0].signal.addEventListener('abort', () => r.body.reject(new Error('transport stopped')), {
    once: true,
  });
  r.outer.abort();
  await afterTurn();
  assert.equal(r.state().error?.name, 'AbortError');
  r.clean();
});
test('late pair refusal body cannot change the already timed-out decision', async () => {
  const r = make('pairRefusal');
  await r.pendingBody();
  await r.tick(100);
  r.assertExpired();
  r.body.reject(new Error('delayed read'));
  await afterTurn();
  r.assertExpired();
  assert.deepEqual(r.effects, []);
});
test('a deadline during the final byte wins even if the transport rejects on abort', async () => {
  const r = make('speech');
  await r.pendingBody();
  r.calls[0].signal.addEventListener('abort', () => r.body.reject(new Error('transport stopped')), {
    once: true,
  });
  await r.tick(100);
  r.assertExpired();
});
test('empty audio is still refused without another request', async () => {
  const r = make('speech');
  await r.pendingBody();
  r.body.resolve(new ArrayBuffer(0));
  await afterTurn();
  assert.equal(r.state().error?.code, 'invalid-response');
  r.clean();
});
test('malformed budget JSON still fails validation', async () => {
  const r = make('budget');
  await r.pendingBody();
  r.body.resolve({ capCents: -1 });
  await afterTurn();
  assert.equal(r.state().error?.code, 'invalid-response');
  r.clean();
});
