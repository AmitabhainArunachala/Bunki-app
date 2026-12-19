import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

test(
  'when Study next is refused, the learner hears about it and the existing queue is untouched',
  { timeout: 60_000 },
  async () => {
    const bridgeSource = corridorDeclarations('corridor.js', ['createBridgeForScope']);
    const wordSource = corridorDeclarations('corridor.js', ['renderWordNode']);
    const start = wordSource.indexOf('onIntentAction: (action) => {');
    const end = wordSource.indexOf('\n        onPracticeOnce:', start);
    assert(start >= 0 && end > start, 'Lift the real WordSheet intent callback');

    const appended = [];
    const journalEntries = [{ type: 'queue-pin', data: { taskKey: 'word:既存' } }];
    const before = JSON.parse(JSON.stringify(journalEntries));
    const messages = [];
    const intentJournal = {
      subscribe: () => () => {},
      readEntries: () => journalEntries,
      append: (type, data) => {
        appended.push({ type, data });
        journalEntries.push({ type, data });
        return { cmdId: 'synthetic-command' };
      },
    };
    const context = vm.createContext({
      CORRIDOR_ENCOUNTERS_STORAGE_PREFIX: 'synthetic-captures:',
      activeDraftJobs: new Map(),
      studyEngine: {},
      getBridgeStorageHandle: () => null,
      refreshBridgeUiSurfaces: () => {},
      resolveTargetTaskKeyFor: () => null,
      intentJournal,
      showReaderToast: (message) => messages.push(message),
      repaintSheetPreservingScroll: () => {},
      tx: (_ja, en) => en,
    });
    vm.runInContext(
      `${bridgeSource}\nbridge = createBridgeForScope({ scopeKey: 'synthetic', intentJournal });`,
      context,
    );
    vm.runInContext(
      `onIntentAction = ({ ${wordSource.slice(start, end)} }).onIntentAction;`,
      context,
    );

    await context.onIntentAction({ type: 'queue-pin', surface: '未収録語' });
    await Promise.resolve();
    await Promise.resolve();

    assert.deepEqual(appended, [], 'A refused action must not append a journal entry');
    assert.deepEqual(journalEntries, before, 'The learner’s existing queue must survive');
    assert.equal(
      messages.filter((message) => String(message).trim()).length,
      1,
      'A refused Study next action must produce visible feedback',
    );
  },
);
