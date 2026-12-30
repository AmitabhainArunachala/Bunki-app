/* global TextDecoder, TextEncoder */
import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import {
  besideNote,
  importGuide,
  refusalNote,
} from '../prototypes/corridor/modules/device-copy.mjs';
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

// Run the real file-selection listener and record protection, with a fake DOM
// and a controlled answer from the record host after a valid confirmation.
const importSource = corridorDeclarations('corridor.js', [
  'recordFailure',
  'recordPortBusy',
  'readRecordFile',
  'renderPortRow',
]);
async function runImport(lang, result, reject = false) {
  const controls = new Map();
  function node() {
    return {
      isConnected: true,
      addEventListener(name, action) {
        this[name] = action;
        controls.set(this.id, this);
      },
      append(...nodes) {
        for (const row of nodes) if (row.id) controls.set(row.id, row);
      },
      setAttribute() {},
    };
  }
  const noOp = () => {};
  const state = { storeReadOnly: false };
  let calls = 0,
    protections = 0;
  const drawer = node();
  const context = vm.createContext({
    S: state,
    el: node,
    biLabel: node,
    tx: (ja, en) => (lang === 'bi' ? en : ja),
    window: { confirm: () => true },
    ArrayBuffer,
    TextDecoder,
    recordEpoch: 1,
    recordWritable: () => true,
    recordExportable: () => true,
    storeSealed: false,
    IMPORT_MAX_BYTES: 1024,
    recordApp: {
      snapshot: async () => ({ status: 'active', snapshot: { revision: 5, record: {} } }),
      async restore(_file, { expectedRevision }) {
        calls++;
        assert.equal(expectedRevision, 5);
        if (reject) throw result;
        return result;
      },
    },
    besideNote,
    importGuide,
    recordBindingModule: {},
    recordInstallation: { policy: {} },
    refusalNote,
    recordControllerModule: { readDriftState: noOp },
    plainRecord: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
    owns: Object.hasOwn,
    recordSha256: async () => 'synthetic',
    backupCounts: () => ({}),
    teacherDraftModule: { parseTeacherDrafts: () => ({ entries: [] }) },
    sentenceDraftModule: { parseSentenceDrafts: () => ({ entries: [] }) },
    boundedImportValue: () => true,
    flushRecordDrafts: async () => true,
    recordDraftsSettled: () => true,
    buildImportPlan: async () => ({ recordText: '{"v":2,"taken":[]}', evidence: [] }),
    refreshTeacherDraftSurface: noOp,
    refreshSentenceDraftSurfaces: noOp,
    renderUnavailableSentenceDrafts: noOp,
    assessmentRoom: null,
    invalidateRecordNoteViews: noOp,
    closeRecordSync: () => {
      protections++;
    },
    revalidateTutorRequests: noOp,
    safelySyncStoreAlert: noOp,
  });
  vm.runInContext(importSource, context);
  context.renderPortRow(drawer);
  const input = controls.get('import-file');
  const bytes = new TextEncoder().encode('{"format":"kairo-backup"}');
  input.files = [{ size: bytes.byteLength, arrayBuffer: async () => bytes.buffer }];
  await input.change();
  assert.equal(calls, 1);
  assert.equal(protections, 1);
  assert.equal(state.storeReadOnly, true);
  assert.equal(context.storeSealed, false);
  assert.equal(state.lastRecordFailure.message, state.storeError);
  return [state.storeError, controls.get('record-portability-status').textContent];
}
const messages = {
  bi: {
    stale: [
      'Your record changed during import. Reload to see the latest changes.',
      'Import stopped to keep your newer changes.',
    ],
    saved: [
      'The imported record was saved. Reload to check it.',
      'Keep your backup until you’ve checked the saved record.',
    ],
    uncertain: [
      'We couldn’t confirm the import. Reload to check your record.',
      'Import could not finish. Keep your backup file.',
    ],
  },
  ja: {
    stale: [
      '読み込み中に記録が更新された。再読み込みして最新の記録を確認する。',
      '新しい変更を残すため、読み込みを中止した。',
    ],
    saved: [
      '読み込んだ記録は保存された。再読み込みして内容を確認する。',
      '保存した記録を確認するまで、バックアップを残しておく。',
    ],
    uncertain: [
      '読み込み結果を確認できなかった。再読み込みして記録を確認する。',
      '読み込みを完了できなかった。バックアップを残しておく。',
    ],
  },
};
const receipt = { outcome: 'committed', committedRevision: 6 };
const stale = { status: 'recovery-required', reason: 'restore-superseded' };
const unknown = { status: 'recovery-required', reason: 'storage-or-source-failure' };
for (const lang of ['bi', 'ja']) {
  for (const [name, expected, result, reject] of [
    ['newer edit before replacement', 'stale', stale],
    [
      'stored with a native receipt but readback failed',
      'saved',
      { ...unknown, targetCommitDurable: true, targetReceipt: receipt },
    ],
    [
      'stored but publishing the snapshot failed',
      'saved',
      { ...unknown, targetCommitDurable: true, receipt: { ...receipt, type: 'host.restore/1' } },
    ],
    [
      'journal saved but publishing the snapshot failed',
      'saved',
      { ...unknown, targetCommitDurable: true, receipt: { ...receipt, type: 'host.restore/2' } },
    ],
    [
      'other published command at the same revision',
      'uncertain',
      { ...unknown, targetCommitDurable: true, receipt: { ...receipt, type: 'host.archive/1' } },
    ],
    ['unknown storage result', 'uncertain', unknown],
    ['a thrown error after confirmation', 'uncertain', { code: 'ownership-mismatch' }, true],
    ['flag without a receipt', 'uncertain', { ...unknown, targetCommitDurable: true }],
    ['receipt without confirmation', 'uncertain', { ...unknown, targetReceipt: receipt }],
    [
      'the receipt is for a different revision',
      'uncertain',
      {
        ...unknown,
        targetCommitDurable: true,
        targetReceipt: { ...receipt, committedRevision: 7 },
      },
    ],
    [
      'supersession with unexpected receipt evidence',
      'uncertain',
      { ...stale, targetReceipt: receipt },
    ],
    [
      'conflicting supersession and write evidence',
      'uncertain',
      { ...stale, targetCommitDurable: true, targetReceipt: receipt },
    ],
    [
      'duplicate is not proof of this replacement',
      'uncertain',
      {
        ...unknown,
        targetCommitDurable: true,
        targetReceipt: { ...receipt, outcome: 'duplicate' },
      },
    ],
    [
      'unconfirmed status carrying an unrelated error code',
      'uncertain',
      { ...unknown, reason: 'stale-ui-patch' },
    ],
  ]) {
    test(`Import protection (${lang}): ${name}`, async () => {
      assert.deepEqual(await runImport(lang, result, reject), messages[lang][expected]);
    });
  }
}
