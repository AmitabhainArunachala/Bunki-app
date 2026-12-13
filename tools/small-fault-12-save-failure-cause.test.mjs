import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

test(
  'a failed Save tells the learner to check free space, not merely to try again',
  { timeout: 60_000 },
  async () => {
    const source = corridorDeclarations('corridor.js', ['recordFailure', 'saveWord']);
    const messages = [];
    const context = vm.createContext({
      S: { storeError: null, storeReadOnly: false, storeFull: false },
      personalHost: null,
      recordWritable: () => true,
      showReaderToast: (message) => messages.push(message),
      tx: (_ja, en) => en,
      revalidateTutorRequests: () => {},
      safelySyncStoreAlert: () => {},
      refreshWordSaveControls: () => {},
    });
    vm.runInContext(source, context);
    context.keepWord = async () => {
      context.recordFailure('synthetic-quota-failure');
      return { status: 'failed' };
    };

    const saved = await context.saveWord({ t: 'word', id: '底' }, '底');
    assert.equal(saved, false);
    assert.match(context.S.storeError, /free space/i, 'The real failure cause is available');
    assert.equal(messages.length, 1);
    assert.match(messages[0], /could not save/i);
    assert.match(
      messages[0],
      /free space/i,
      'The Save toast itself must carry the actionable cause',
    );
    assert.doesNotMatch(messages[0], /quota|QuotaExceededError|synthetic-quota-failure/i);
  },
);
