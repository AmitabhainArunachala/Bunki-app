/* global Blob, DOMException, TextDecoder, TextEncoder, process, queueMicrotask */
// Local import and export integrity. Synthetic state and a controlled DOM only. Does not run the app or create a backup file.
import assert from 'node:assert/strict';
import vm from 'node:vm';
// `npm test` collects this file through vitest, which finds no suite in node:test calls; `node --test` still runs it.
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
import { corridorDeclarations } from './corridor-declarations.mjs';
import * as deviceCopy from '../prototypes/corridor/modules/device-copy.mjs';
import * as srsCore from '../prototypes/corridor/modules/srs-days.mjs';
import { setImmediate as turn } from 'node:timers/promises';

const source = corridorDeclarations('corridor.js', [
  'IMPORT_MAX_BYTES',
  'IMPORT_MAX_NODES',
  'boundedImportValue',
  'recordPortBusy',
  'readRecordFile',
  'devicePorts',
  'renderPortRow',
]);

const own = JSON.stringify({ format: 'kairo-backup', synthetic: '町' });
function storage(rows) {
  const all = new Map(Object.entries(rows));
  return {
    get length() {
      return all.size;
    },
    key: (i) => [...all.keys()][i] ?? null,
    getItem: (key) => all.get(key) ?? null,
    setItem: (key, text) => void all.set(key, text),
  };
}
function fixture({
  ja = false,
  tray = false,
  native,
  reader = 'ok',
  metadata = true,
  beside = {},
  writes = true,
} = {}) {
  const metrics = {
    reads: 0,
    drafts: 0,
    saves: 0,
    downloads: 0,
    files: [],
    windows: 0,
    revoked: 0,
    reloads: 0,
    restores: [],
    confirms: [],
    writes: [],
    plans: 0,
    failures: [],
  };
  const tx = (jp, en) => (ja ? jp : en);
  const drawer = { open: true };
  const noop = () => {};
  const ui = {
    reader,
    allow: true,
    writable: true,
    draftOK: true,
    revision: 6,
    accept: false,
    export: { text: own },
  };
  let byId = new Map();
  function node(tag, cls, text = '') {
    const events = new Map();
    return {
      tag,
      cls,
      textContent: text,
      isConnected: true,
      disabled: false,
      attrs: {},
      children: [],
      setAttribute(key, val) {
        this.attrs[key] = val;
      },
      addEventListener(type, handler) {
        events.set(type, handler);
      },
      fire(type) {
        return events.get(type)?.();
      },
      click() {
        return this.fire('click');
      },
      closest() {
        return tray && drawer.open ? drawer : null;
      },
      append(...children) {
        for (const child of children) {
          this.children.push(child);
          if (child.id) byId.set(child.id, child);
        }
      },
    };
  }
  class FakeReader {
    readAsArrayBuffer(file) {
      metrics.reads++;
      const mode = ui.reader;
      const finish = () => {
        if (mode === 'abort') return this.onabort();
        if (mode === 'error') {
          this.error = new DOMException('PRIVATE-PATH', 'NotReadableError');
          return this.onerror();
        }
        this.result = mode === 'short' ? file.buf.slice(0, -1) : file.buf;
        this.onload();
      };
      if (mode === 'throw') throw new Error('PRIVATE-PATH');
      if (mode === 'held') ui.release = finish;
      else queueMicrotask(finish);
    }
  }
  const app = {
    snapshot: async () => ({
      status: 'active',
      snapshot: { revision: ui.revision, record: { taken: [{}, {}, {}] } },
    }),
    restore: async (file, { expectedRevision }) => {
      metrics.restores.push([expectedRevision, file.record.taken.length]);
      return { status: 'active' };
    },
  };
  const window = {
    confirm: (text) => {
      metrics.confirms.push(text);
      return ui.accept;
    },
    ...(native
      ? {
          kairoFiles: {
            save: async (payload) => {
              metrics.saves++;
              return native(payload);
            },
          },
        }
      : {}),
  };
  const localStorage = storage(beside);
  const context = vm.createContext({
    // the real part of a backup beside the record, over this device's own storage
    ...deviceCopy,
    addDevicePart: (text, ports) => deviceCopy.addDevicePart(text, ports, writes),
    personalPort: () => ({ list: async () => [], check: async (row) => row, put: noop }),
    roomPort: { read: async () => null, put: noop },
    fsrsApi: null,
    srsCore,
    D: {},
    localStorage,
    recordFailure: (...told) => metrics.failures.push(told),
    window,
    Blob,
    FileReader: reader === 'fallback' ? undefined : FakeReader,
    TextDecoder,
    ArrayBuffer,
    URL: {
      createObjectURL(blob) {
        metrics.files.push(blob);
        metrics.windows++;
        return 'blob:synthetic';
      },
      revokeObjectURL() {
        metrics.revoked++;
      },
    },
    document: {
      createElement(tag) {
        assert.equal(tag, 'a');
        return {
          click() {
            metrics.downloads++;
            if (ui.anchorFails) throw Error('PRIVATE-PATH');
          },
        };
      },
    },
    setTimeout: (fn) => fn(),
    dayKey: () => '2030-01-01',
    el: node,
    biLabel: (tag, cls, jp, en) => node(tag, cls, tx(jp, en)),
    tx,
    recordEpoch: 5,
    recordApp: app,
    storeSealed: false,
    recordWritable: (epoch = context.recordEpoch) =>
      ui.writable && ui.allow && epoch === context.recordEpoch && !context.storeSealed,
    recordExportable: (epoch = context.recordEpoch) =>
      ui.allow && epoch === context.recordEpoch && !context.storeSealed,
    buildExportRecord: async () => ui.export,
    declineWrite: (reason) => new Error(reason),
    commitStorePatch: async (producer) => {
      if (!metadata) return false;
      if (ui.shiftBeforeWrite) ui.revision++;
      const patch = producer({ stats: { preserved: 2 }, srsPrefs: {} }, { revision: ui.revision });
      metrics.writes.push(patch);
      return true;
    },
    finiteNumber: Number.isFinite,
    plainRecord: (x) => !!x && typeof x === 'object' && !Array.isArray(x),
    owns: Object.hasOwn,
    nonEmptyString: (s) => typeof s === 'string' && s.length > 0,
    srsParamsProblem: () => false,
    flushRecordDrafts: async () => {
      metrics.drafts++;
      return ui.draftOK;
    },
    recordDraftsSettled: () => ui.draftOK,
    recordInstallation: { policy: {} },
    recordControllerModule: { readDriftState: noop },
    recordBindingModule: {},
    teacherDraftModule: { parseTeacherDrafts: () => ({ entries: [] }) },
    sentenceDraftModule: { parseSentenceDrafts: () => ({ entries: [] }) },
    recordSha256: async () => 'synthetic',
    backupCounts: () => ({}),
    buildImportPlan: async (value) => {
      // Stub only the fully independent validator and database. Exercise the real UI before and after them.
      metrics.plans++;
      if (value?.format !== 'kairo-backup' || value.synthetic !== '町') throw Error('rejected');
      if (value.foreign) throw Object.assign(Error('PRIVATE-PATH'), { code: 'ownership-mismatch' });
      return {
        recordText: JSON.stringify({ taken: [{}], aiEvidenceIncomplete: !!value.partial }),
        evidence: [],
        device: await deviceCopy.readDevicePart(value.device, {
          personal: context.personalPort(),
          sha256: context.recordSha256,
        }),
      };
    },
    refreshTeacherDraftSurface: noop,
    refreshSentenceDraftSurfaces: noop,
    renderUnavailableSentenceDrafts: noop,
    clearPendingReview: noop,
    discardRadicalVisits: noop,
    revalidateTutorRequests: noop,
    assessmentRoom: null,
    location: {
      reload() {
        metrics.reloads++;
      },
    },
  });
  vm.runInContext(source, context);
  function render() {
    byId = new Map();
    const host = node('section');
    context.renderPortRow(host, { importNote: !tray });
    const get = (id) => byId.get(id);
    const input = get('import-file');
    return {
      input,
      host,
      exp: get('export-store'),
      imp: get('import-store'),
      note: get('record-portability-status'),
      guide: get('settings-import-guide'),
      async select(value = own, size) {
        const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
        input.value = 'PRIVATE-PATH';
        input.files = [
          {
            buf: bytes.buffer,
            size: size ?? bytes.byteLength,
            arrayBuffer: async () => {
              metrics.reads++;
              return bytes.buffer;
            },
          },
        ];
        return input.fire('change');
      },
    };
  }
  return { ...render(), render, ui, drawer, metrics, context, localStorage };
}
function noImport(f) {
  assert.equal(
    f.metrics.restores.length +
      f.metrics.reloads +
      f.metrics.confirms.length +
      f.metrics.writes.length,
    0,
  );
  assert.equal(f.input.value, '');
  assert.equal(f.imp.disabled, false);
  assert.doesNotMatch(f.note.textContent, /PRIVATE|NotReadableError|blob:|町/);
}
for (const tray of [true, false])
  for (const ja of [true, false]) {
    const name = (tray ? 'drawer' : 'settings') + (ja ? ' ja' : ' en');
    test(name + ' distinguishes browser dispatch from native proof in both rooms', async () => {
      const f = fixture({ tray, ja });
      assert.equal(f.host.children[0], f.guide);
      assert.equal(f.imp.attrs['aria-describedby'], f.guide.id);
      assert.match(f.guide.textContent, ja ? /置き換わる.*デッキ/ : /replace.*Separate deck/);
      assert.equal(f.note.attrs.role, 'status');
      assert.equal(f.note.attrs['aria-atomic'], 'true');
      await f.exp.click();
      assert.match(f.note.textContent, ja ? /ダウンロード先/ : /Check your downloads/);
      assert.doesNotMatch(f.note.textContent, /Backup saved|保存しました/);
      assert.equal(f.metrics.downloads, 1);
      assert.equal(f.metrics.revoked, 1);
      assert.equal(f.metrics.writes.length, 1);
      assert.equal(f.metrics.writes[0].stats.preserved, 2);
      assert.ok(Number.isSafeInteger(f.metrics.writes[0].stats.lastExportTs));
      const g = fixture({ tray, ja, native: async () => true });
      await g.exp.click();
      assert.match(g.note.textContent, ja ? /控えを保存しました/ : /Backup saved/);
      assert.equal(g.metrics.writes.length, 1);
      assert.equal(g.metrics.downloads, 0);
    });
    test(name + ' partial, paused and combined recovery never reset the reminder', async () => {
      for (const [paused, partial] of [
        [true, false],
        [true, true],
        [false, true],
      ]) {
        const f = fixture({ tray, ja });
        f.ui.export = {
          text: own,
          paused,
          warning: partial ? 'historical-evidence-incomplete' : 'saving-paused',
        };
        f.ui.writable = !paused;
        await f.exp.click();
        assert.match(f.note.textContent, ja ? /ダウンロード先/ : /Check your downloads/);
        if (paused) assert.match(f.note.textContent, ja ? /保存が止まって/ : /as last saved/);
        if (partial)
          assert.match(f.note.textContent, ja ? /会話履歴/ : /history may be incomplete/);
        assert.equal(f.exp.disabled, false);
        assert.equal(f.metrics.writes.length, 0);
      }
    });
    test(
      name + ' one read per selection and fresh confirmation even on same-file retry',
      async () => {
        const f = fixture({ tray, ja });
        for (const reader of ['error', 'abort', 'throw', 'short']) {
          f.ui.reader = reader;
          const prior = f.metrics.reads;
          await f.imp.click();
          await f.select();
          assert.equal(f.metrics.reads, prior + 1);
          assert.match(
            f.note.textContent,
            ja ? /読み取れませんでした.*端末/ : /couldn’t read.*this device/,
          );
          assert.equal(f.metrics.plans, 0);
          noImport(f);
        }
        f.ui.reader = 'ok';
        await f.imp.click();
        await f.select('\ufeff' + own);
        assert.equal(f.metrics.confirms.length, 1);
        assert.match(f.metrics.confirms[0], ja ? /3 件.*1 件/ : /3 here.*1 in this file/);
        assert.equal(f.metrics.restores.length, 0);
        assert.equal(f.note.textContent, '');
        await f.select(JSON.stringify({ ...JSON.parse(own), partial: true }));
        assert.match(f.metrics.confirms[1], ja ? /会話履歴が一部/ : /history may be incomplete/);
        assert.equal(f.metrics.restores.length, 0);
        f.ui.accept = true;
        await f.select(own);
        assert.deepEqual(f.metrics.restores, [[6, 1]]);
        assert.equal(f.metrics.reloads, 1);
        assert.equal(f.metrics.writes.length, 0);
      },
    );
  }
const deck = 'bunki-cloze:n2';
const answers = JSON.stringify({ format: 'bunki-cloze-state', deckId: 'n2', cards: { a: {} } });
test('until Export writes the part beside the record, the file is the one it always was', async () => {
  const writes = deviceCopy.writesPart();
  assert.equal(writes, false);
  const f = fixture({ beside: { [deck]: answers }, writes });
  await f.exp.click();
  assert.deepEqual(JSON.parse(await f.metrics.files[0].text()), JSON.parse(own));
  assert.doesNotMatch(f.note.textContent, /deck|Study Room|collection/i);
  assert.equal(f.metrics.writes.length, 1, 'the day of the backup is kept as before');
});
test('what stands beside the record leaves with it, and is back before the page opens anew', async () => {
  const saved = [];
  const g = fixture({ beside: { [deck]: answers }, native: async (file) => saved.push(file) > 0 });
  await g.exp.click();
  const f = fixture({ beside: { [deck]: answers, 'kairo-secret': 'PRIVATE' } });
  await f.exp.click();
  const text = await f.metrics.files[0].text();
  assert.equal(saved[0].text, text);
  assert.doesNotMatch(text, /PRIVATE|kairo-secret/);
  const { device, ...record } = JSON.parse(text);
  assert.deepEqual(record, JSON.parse(own));
  assert.deepEqual(device.local, { [deck]: answers });

  const there = fixture();
  there.ui.accept = true;
  await there.select(text);
  assert.match(there.metrics.confirms[0], /Also: 1 study deck/);
  assert.equal(there.localStorage.getItem(deck), answers);
  assert.deepEqual([there.metrics.restores.length, there.metrics.reloads], [1, 1]);

  // a device that is full: the record is in place, and the page says what is not
  const full = fixture();
  full.ui.accept = true;
  full.localStorage.setItem = () => {
    throw new DOMException('PRIVATE-PATH', 'QuotaExceededError');
  };
  await full.select(text);
  assert.deepEqual([full.metrics.restores.length, full.metrics.reloads], [1, 0]);
  assert.match(full.note.textContent, /Your record is restored, but some study decks/);
  assert.equal(full.metrics.failures.length, 1);
});
test('non-text data is distinct from unreadable storage, including a single malformed UTF-8 byte in a valid JSON string', async () => {
  const bad = new TextEncoder().encode(own.replace('町', 'X'));
  bad[bad.indexOf('X'.charCodeAt())] = 0xfe;
  for (const value of [bad, '{', '']) {
    const f = fixture();
    await f.select(value);
    assert.equal(f.metrics.reads, 1);
    assert.equal(f.metrics.plans, 0);
    assert.match(f.note.textContent, /JSON/);
    assert.doesNotMatch(f.note.textContent, /storage warning/);
    noImport(f);
  }
  const foreign = fixture();
  await foreign.select(JSON.stringify({ ...JSON.parse(own), foreign: true }));
  assert.match(foreign.note.textContent, /different learner/);
  assert.doesNotMatch(foreign.note.textContent, /Nothing was changed/);
  noImport(foreign);
  const fallback = fixture({ reader: 'fallback' });
  await fallback.select();
  assert.equal(fallback.metrics.confirms.length, 1);
  assert.equal(fallback.metrics.reads, 1);
});

test('size, draft and picker guards fire before touching the file', async () => {
  const size = fixture();
  await size.select(own, 32 * 1024 * 1024 + 1);
  noImport(size);
  assert.equal(size.metrics.reads + size.metrics.drafts, 0);
  assert.match(size.note.textContent, /32 MiB/);
  const blocked = fixture();
  blocked.ui.draftOK = false;
  await blocked.select();
  noImport(blocked);
  assert.match(blocked.note.textContent, /draft/);
  assert.equal(blocked.metrics.reads, 0);
  const picker = fixture();
  await picker.imp.click();
  picker.context.recordEpoch++;
  await picker.select();
  noImport(picker);
  assert.equal(picker.metrics.reads + picker.metrics.drafts, 0);
});

test('in-flight selection cannot cross a drawer close, redraw, learner, revision or file change', async () => {
  for (const change of [
    (f) => {
      f.drawer.open = false;
    },
    (f) => {
      f.input.isConnected = false;
    },
    (f) => {
      f.context.recordEpoch++;
    },
    (f) => {
      f.ui.writable = false;
    },
    (f) => {
      f.context.recordApp = { ...f.context.recordApp };
    },
    (f) => {
      f.input.files = [];
    },
    (f) => {
      f.input.files[0] = { ...f.input.files[0] };
    },
  ]) {
    const f = fixture({ reader: 'held', tray: true });
    const pending = f.select();
    await turn();
    assert.ok(f.exp.disabled && f.imp.disabled);
    const newRow = f.render();
    await newRow.exp.click();
    assert.equal(f.metrics.downloads, 0);
    assert.match(newRow.note.textContent, /wait/i);
    change(f);
    f.ui.release();
    await pending;
    noImport(f);
    assert.equal(f.metrics.plans, 0);
  }
  // Exercise only the supersession gate. Independent scheduler validation is stubbed here.
  const f = fixture();
  f.ui.shiftBeforeWrite = true;
  await f.select(JSON.stringify({ candidatePin: { algorithm: 'FSRS-6', w: [] } }));
  noImport(f);
  assert.equal(f.metrics.plans, 0);
  assert.match(f.note.textContent, /could not finish|couldn’t confirm/);
});
test('the export reminder belongs to the current owner and cannot manufacture a receipt', async () => {
  for (const native of [
    async () => false,
    async () => undefined,
    async () => 1,
    async () => {
      throw Error('PRIVATE-PATH');
    },
  ]) {
    const f = fixture({ native });
    await f.exp.click();
    assert.equal(f.metrics.writes.length + f.metrics.downloads, 0);
    assert.equal(f.metrics.saves, 1);
    assert.doesNotMatch(f.note.textContent, /PRIVATE|Backup saved|Recovery file saved/);
    assert.match(f.note.textContent, /cancelled|could not be confirmed/);
    assert.equal(f.exp.disabled, false);
  }
  const lost = fixture({ metadata: false });
  await lost.exp.click();
  assert.match(lost.note.textContent, /Check your downloads.*export date could not be confirmed/);
  const fail = fixture();
  fail.ui.anchorFails = true;
  await fail.exp.click();
  assert.equal(fail.metrics.revoked, 1);
  assert.equal(fail.metrics.writes.length, 0);
  assert.match(fail.note.textContent, /could not be confirmed/);
  let resolve;
  const f = fixture({
    native: () =>
      new Promise((done) => {
        resolve = done;
      }),
  });
  const pending = f.exp.click();
  await turn();
  assert.equal(f.metrics.saves, 1);
  const redrawn = f.render();
  await redrawn.select();
  assert.equal(f.metrics.reads, 0);
  assert.equal(redrawn.input.value, '');
  f.context.recordEpoch++;
  resolve(true);
  await pending;
  assert.equal(f.metrics.writes.length, 0);
  assert.doesNotMatch(f.note.textContent, /saved/i);
  const g = fixture({ tray: true });
  const departure = g.exp.click();
  g.drawer.open = false;
  await departure;
  assert.equal(g.metrics.downloads + g.metrics.writes.length, 0);
});
