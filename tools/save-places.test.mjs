/**
 * Where a saved word goes is his choice, and the app always names it (John on his iPhone, 2026-11-11: "where it goes
 * should be a conscious choice"; "still don't know where it went? do i have ZERO lists now?"). These tests hold the
 * pure part of that: his lists in the order he last used them, the one place a saved word is named by, a move from one
 * place to another, today's saved words with their places, the count of times a word's box was opened, and the record
 * root that remembers the last two, read strictly at its version and kept whole at any later one.
 */
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';

import {
  SAVE_MEMORY_VERSION,
  emptySaveMemory,
  listsByRecency,
  listsHolding,
  memoryOf,
  moveLists,
  placeOf,
  savedBetween,
  timesOpened,
  validSaveMemory,
  withBoxOpened,
  withListDropped,
  withListRenamed,
  withListUsed,
} from '../prototypes/corridor/modules/save-places.mjs';

const word = (id, extra = {}) => ({ t: 'word', id, label: id, ts: 1, ...extra });
const T = Date.UTC(2026, 10, 11, 3, 0, 0);

describe('the record root that remembers saving', () => {
  it('is absent on an older record, and an older record reads as an empty memory', () => {
    expect(validSaveMemory(undefined)).toBe(true);
    expect(validSaveMemory(null)).toBe(true);
    expect(memoryOf({ taken: [], lists: {} })).toEqual(emptySaveMemory());
    expect(emptySaveMemory()).toEqual({ version: SAVE_MEMORY_VERSION, listUsed: {}, opened: {} });
  });

  it('reads its own version strictly', () => {
    expect(
      validSaveMemory({ version: 1, listUsed: { 仕事: T }, opened: { 'word:自動車': 3 } }),
    ).toBe(true);
    expect(validSaveMemory({ version: 1, listUsed: {}, opened: {}, extra: 1 })).toBe(false);
    expect(validSaveMemory({ version: 1, listUsed: { 仕事: -1 }, opened: {} })).toBe(false);
    expect(validSaveMemory({ version: 1, listUsed: {}, opened: { 'word:a': 1.5 } })).toBe(false);
    expect(validSaveMemory({ version: 1, listUsed: {}, opened: { '': 1 } })).toBe(false);
    expect(validSaveMemory({ version: 0, listUsed: {}, opened: {} })).toBe(false);
    expect(validSaveMemory([])).toBe(false);
  });

  it('keeps a later version exactly as it is and never writes over it', () => {
    const later = { version: 2, somethingNew: { deep: [1, 2] } };
    expect(validSaveMemory(later)).toBe(true);
    const record = { saveMemory: later };
    expect(memoryOf(record)).toEqual(emptySaveMemory());
    expect(withListUsed(record.saveMemory, '仕事', T)).toBe(null);
    expect(withBoxOpened(record.saveMemory, 'word:a')).toBe(null);
  });

  it('holds a list named "__proto__" as data, never as the object prototype', () => {
    const memory = withListUsed(emptySaveMemory(), '__proto__', T);
    expect(Object.prototype.hasOwnProperty.call(memory.listUsed, '__proto__')).toBe(true);
    expect(memory.listUsed.__proto__).toBe(T);
    expect(validSaveMemory(JSON.parse(JSON.stringify(memory)))).toBe(true);
  });
});

describe('his lists, most recently used first', () => {
  const lists = { 旅: [], 仕事: [], 料理: [], 経済: [] };
  it('without any use yet, the record order', () => {
    expect(listsByRecency(lists, emptySaveMemory())).toEqual(['旅', '仕事', '料理', '経済']);
  });
  it('a list used later comes first; unused lists follow in the record order', () => {
    let memory = withListUsed(emptySaveMemory(), '料理', T);
    memory = withListUsed(memory, '経済', T + 1000);
    expect(listsByRecency(lists, memory)).toEqual(['経済', '料理', '旅', '仕事']);
  });
  it('a name the memory knows but the lists no longer hold is not offered', () => {
    const memory = withListUsed(emptySaveMemory(), '消えた', T);
    expect(listsByRecency(lists, memory)).not.toContain('消えた');
  });
  it('a rename carries the time; a deleted list is forgotten', () => {
    let memory = withListUsed(emptySaveMemory(), '仕事', T);
    memory = withListRenamed(memory, '仕事', '会社');
    expect(memory.listUsed).toEqual({ 会社: T });
    expect(withListDropped(memory, '会社').listUsed).toEqual({});
  });
});

describe('the one place a saved word is named by', () => {
  it('nowhere when it is not saved', () => {
    expect(placeOf({ t: 'word', id: '犬' }, { taken: [], lists: {} })).toBe(null);
  });
  it('Review when it is saved and on no list', () => {
    expect(placeOf({ t: 'word', id: '犬' }, { taken: [word('犬')], lists: { 旅: [] } })).toEqual({
      kind: 'review',
    });
  });
  it('its list when it is on one', () => {
    const record = { taken: [word('犬')], lists: { 旅: [word('犬')], 仕事: [] } };
    expect(placeOf({ t: 'word', id: '犬' }, record)).toEqual({ kind: 'list', name: '旅' });
    expect(listsHolding({ t: 'word', id: '犬' }, record.lists)).toEqual(['旅']);
  });
  it('the list he used last when it is on two (an older record)', () => {
    const record = {
      taken: [word('犬')],
      lists: { 旅: [word('犬')], 仕事: [word('犬')] },
      saveMemory: withListUsed(emptySaveMemory(), '仕事', T),
    };
    expect(placeOf({ t: 'word', id: '犬' }, record)).toEqual({ kind: 'list', name: '仕事' });
  });
  it('a kanji is told apart from a word with the same id', () => {
    const record = { taken: [{ t: 'kanji', id: '犬', ts: 1 }], lists: {} };
    expect(placeOf({ t: 'word', id: '犬' }, record)).toBe(null);
    expect(placeOf({ t: 'kanji', id: '犬' }, record)).toEqual({ kind: 'review' });
  });
});

describe('a move takes the word off every list and puts it in the one he picked', () => {
  const row = word('犬');
  it('to a list: off the old one, onto the new one, other words untouched', () => {
    const lists = { 旅: [word('猫'), row], 仕事: [word('魚')] };
    const next = moveLists(lists, row, { kind: 'list', name: '仕事' });
    expect(next).toEqual({ 旅: [word('猫')], 仕事: [word('魚'), row] });
    expect(lists.旅).toHaveLength(2);
  });
  it('to Review: off every list, the lists themselves stay', () => {
    expect(moveLists({ 旅: [row], 仕事: [row] }, row, { kind: 'review' })).toEqual({
      旅: [],
      仕事: [],
    });
  });
  it('to a new list: the list is made', () => {
    expect(moveLists({}, row, { kind: 'list', name: '新しい' })).toEqual({ 新しい: [row] });
  });
  it('to the list it is already on: the same lists', () => {
    const lists = { 旅: [word('猫'), row] };
    expect(moveLists(lists, row, { kind: 'list', name: '旅' })).toEqual(lists);
  });
});

describe("today's saved words, each with its place", () => {
  const day = (h) => Date.UTC(2026, 10, 11, h);
  const record = {
    taken: [
      word('昨日', { ts: day(-2) }),
      word('犬', { ts: day(1) }),
      word('猫', { ts: day(5) }),
      { t: 'kanji', id: '学', ts: day(2) },
    ],
    lists: { 旅: [word('猫', { ts: day(5) })] },
  };
  it('newest first, with the place each one went', () => {
    const rows = savedBetween(record, day(0), day(24));
    expect(rows.map((row) => [row.item.id, row.place])).toEqual([
      ['猫', { kind: 'list', name: '旅' }],
      ['学', { kind: 'review' }],
      ['犬', { kind: 'review' }],
    ]);
  });
  it('counts a repeated card once and keeps a different kind with the same label', () => {
    const cat = word('猫', { ts: day(1) });
    const taken = [cat, { ...cat }, { ...cat, t: 'kanji' }];
    expect(savedBetween({ taken }, day(0), day(24))).toHaveLength(2);
    expect(taken).toHaveLength(3);
  });
  it('nothing outside the day', () => {
    expect(savedBetween(record, day(24), day(48))).toEqual([]);
  });
});

describe("each time a word's box is opened is counted, in the record, shown nowhere", () => {
  it('counts up from nothing, per word', () => {
    let memory = emptySaveMemory();
    memory = withBoxOpened(memory, 'word:自動車');
    memory = withBoxOpened(memory, 'word:自動車');
    memory = withBoxOpened(memory, 'kanji:車');
    expect(timesOpened({ saveMemory: memory }, 'word:自動車')).toBe(2);
    expect(timesOpened({ saveMemory: memory }, 'kanji:車')).toBe(1);
    expect(timesOpened({ saveMemory: memory }, 'word:犬')).toBe(0);
    expect(timesOpened({}, 'word:犬')).toBe(0);
    expect(validSaveMemory(memory)).toBe(true);
  });
  it('never changes the memory it was given', () => {
    const memory = emptySaveMemory();
    withBoxOpened(memory, 'word:a');
    withListUsed(memory, '旅', T);
    expect(memory).toEqual(emptySaveMemory());
  });
});

describe('backup preview digest agrees with the host digest', () => {
  const stored = (value) => JSON.parse(JSON.stringify(value));
  const lists = (...names) => Object.fromEntries(names.map((name) => [name, [word('語')]]));
  let lifted;
  const lift = async () => {
    const { webcrypto } = await import('node:crypto');
    const { TextEncoder } = await import('node:util');
    const { encodeLocalJson } = await import('../packages/persistence/src/replication/json.ts');
    const source = [
      await corridorDeclarations('corridor.js', ['plainRecord', 'canonicalRecordJson']),
      await corridorDeclarations('modules/voice.mjs', ['recordSha256']),
    ].join('\n');
    const build = new Function('crypto', 'TextEncoder', `${source}\nreturn recordSha256;`);
    return { recordSha256: build(webcrypto, TextEncoder), encodeLocalJson };
  };
  const digests = async (value) => {
    lifted ??= lift();
    const { recordSha256, encodeLocalJson } = await lifted;
    return {
      preview: await recordSha256(stored(value)),
      host: encodeLocalJson(stored(value)).sha256,
    };
  };
  const agreed = async (value) => {
    const { preview, host } = await digests(value);
    expect(preview).toBe(host);
    return host;
  };
  const agrees = async (_name, value) => {
    await agreed(value);
  };

  const failing = [
    ['lists named "2" and "10"', lists('2', '10')],
    ['numeric names nested under other keys', { decks: { daily: lists('2', '10') } }],
    ['index names mixed with other names', lists('#1', '01', '2', '10', 'verbs')],
  ];
  const green = [
    ['a single numeric list name', lists('2')],
    ['ordinary list names', lists('verbs', 'nouns')],
    ['Japanese list names', lists('語彙', 'かな')],
    ['tabs and newlines inside a word', { notes: [word('一\t二\n三')] }],
  ];
  const orderMatters = async () => {
    const forward = await agreed({ verbs: [word('語'), word('犬')] });
    expect(await agreed({ verbs: [word('犬'), word('語')] })).not.toBe(forward);
  };
  const protoKept = async () => {
    const kept = await agreed(lists('__proto__', 'constructor', 'verbs'));
    expect(kept).not.toBe(await agreed(lists('verbs')));
  };
  const editInvalidates = async () => {
    const edited = lists('2', '10');
    edited['10'][0].label = '言葉';
    const before = await digests(lists('2', '10'));
    const after = await digests(edited);
    expect([after.preview, after.host]).not.toContain(before.preview);
    expect([after.preview, after.host]).not.toContain(before.host);
  };

  it.each(failing)('failing control: preview and host agree on %s', agrees, 30000);
  it.each(green)('green control: preview and host agree on %s', agrees, 30000);
  it('green control: word order inside a list changes the agreed digest', orderMatters, 30000);
  it('a list named __proto__ is kept as data by both digests', protoKept, 30000);
  it('green control: editing a word invalidates the original digest', editInvalidates, 30000);
});

describe('Saved and the deck menu share Remove and Undo', () => {
  const source = [
    // Let the previous implementation run too, so the count assertions catch its stale view.
    corridorDeclarations(
      'corridor.js',
      [
        'deckHost',
        'sameItem',
        'removeKept',
        'restoreKept',
        'personalCapturePatchAllowed',
        'showReaderToast',
        'hideReaderToast',
        'refreshSavedCounts',
        'plainRecord',
        'canonicalRecordJson',
      ],
      ['refreshSavedCounts'],
    ),
    corridorDeclarations('modules/word-entry.mjs', [
      'keptState',
      'unsaveEverywhere',
      'listsWithout',
    ]),
  ].join('\n');
  function removal({ personal = false, assessment = false, ja = false } = {}) {
    const cat = word('猫', { started: 7 });
    const second = { ...cat, ts: 8, started: 9 };
    const dog = word('犬');
    const S = {
      taken: [cat, dog, second],
      lists: { Trip: [dog, cat, second], Work: [cat] },
      srs: { 'word:猫': { due: 42, state: 2 } },
      suspended: {},
      revlog: [{ rating: 3 }],
      ...(assessment ? { assessmentLearning: { suppressions: [] } } : {}),
    };
    const initial = JSON.stringify(S);
    const toast = {
      hidden: true,
      dataset: {},
      children: [],
      listeners: {},
      setAttribute() {},
      addEventListener(type, fn) {
        this.listeners[type] = fn;
      },
      replaceChildren(...nodes) {
        this.children = nodes;
      },
      append(node) {
        this.children.push(node);
      },
      contains(node) {
        return this.children.includes(node);
      },
    };
    const timers = new Set();
    const writes = [];
    const notices = [];
    const ctx = {
      S,
      Set,
      recordEpoch: 1,
      fail: false,
      recordWritable: (epoch = ctx.recordEpoch) => epoch === ctx.recordEpoch,
      personalHost: personal ? { captureAccess: () => () => true } : null,
      srsKey: (kind, id) => `${kind}:${id}`,
      capturePending: new Set(),
      wordCaptureState: () => (S.taken.some((r) => r.id === cat.id) ? 'taken' : 'take'),
      wordNodeIdentity: (node) => node.id,
      wordCardIdentity: (record, id) => record.taken.find((r) => r.id === id)?.id,
      sameWordIdentity: (a, b) => a === b,
      owns: Object.hasOwn,
      setOwnRecordValue: (map, key, value) => {
        map[key] = value;
      },
      tx: (jp, en) => (ja ? jp : en),
      refreshWordSaveControls() {},
      saySaveNews: (text, action) => notices.push({ text, action }),
      document: { getElementById: () => (toast.id ? toast : null), body: { append() {} } },
      el: (tag, cls, textContent) =>
        tag === 'div'
          ? toast
          : {
              tag,
              cls,
              textContent,
              listeners: {},
              addEventListener(type, fn) {
                this.listeners[type] = fn;
              },
            },
      readerToastTimer: null,
      READER_TOAST_MS: 4000,
      setTimeout(fn) {
        timers.add(fn);
        return fn;
      },
      clearTimeout(fn) {
        timers.delete(fn);
      },
      async commitStorePatch(produce, _archive, options = {}) {
        writes.push('patch');
        try {
          const patch = produce(S);
          if (
            personal &&
            !api.personalCapturePatchAllowed(
              S,
              patch,
              options.restoringCapture,
              options.undoingCapture,
              options.restoringSuppression,
            )
          )
            return false;
          if (ctx.fail) return false;
          Object.assign(S, patch);
          return true;
        } catch (error) {
          if (error.code !== 'stale-ui-patch') throw error;
          return false;
        }
      },
      async suppressAssessmentCards(command, guard, committed) {
        writes.push('suppress');
        guard(S);
        // Refuse the write that includes lists. A preceding card-only write would leak.
        if (command.removeFromLists && ctx.fail) return false;
        const suppression = { key: command.key, reason: 'removed', at: 12 };
        S.assessmentLearning.suppressions.push(suppression);
        S.taken = S.taken.filter((row) => row.id !== cat.id);
        if (command.removeFromLists) S.lists = moveLists(S.lists, cat, { kind: 'review' });
        committed(suppression);
        return true;
      },
    };
    const api = runInNewContext(
      source + '\n({removeKept,personalCapturePatchAllowed,showReaderToast})',
      ctx,
    );
    const remove = () => api.removeKept(cat, cat.id);
    const undo = () => notices[0].action[1]();
    const click = (button) => button.listeners.click({ stopPropagation() {} });
    return { S, ctx, initial, remove, undo, toast, notices, writes, timers, api, click };
  }

  it.each([false, true])(
    'Undo skips a deleted list and explains what returned (Japanese %s)',
    async (ja) => {
      const h = removal({ ja });
      expect(await h.remove()).toBe(true);
      delete h.S.lists.Work;
      expect(await h.undo()).toBe(true);
      const original = JSON.parse(h.initial);
      delete original.lists.Work;
      expect(h.S).toEqual(original);
      expect(h.notices.at(-1).text).toBe(
        ja
          ? '復習に戻しました。削除したリストは元に戻していません。'
          : 'Restored to Review. Deleted lists stayed deleted.',
      );
    },
  );

  it('removes an assessment card and its lists in one write or leaves both intact', async () => {
    const h = removal({ assessment: true });
    h.ctx.fail = true;
    expect(await h.remove()).toBe(false);
    expect(JSON.stringify(h.S)).toBe(h.initial);
    expect(h.toast.children[0].textContent).toContain('Could not remove');
    h.ctx.fail = false;
    expect(await h.remove()).toBe(true);
    expect(h.S.taken).toEqual([word('犬')]);
    expect(h.S.lists).toEqual({ Trip: [word('犬')], Work: [] });
    expect(h.writes).toEqual(['suppress', 'suppress']);
  });

  it('keeps the keyboard on the page for both messages and only holds a retry open', () => {
    const { api, toast, timers } = removal();
    for (const retry of [true, false]) {
      api.showReaderToast('Removed', ['Undo', vi.fn(), retry ? 'Dismiss' : null]);
      const preventDefault = vi.fn();
      toast.onmousedown({ preventDefault });
      expect(preventDefault).toHaveBeenCalledOnce();
      toast.listeners.pointerenter();
      toast.listeners.pointerleave();
      expect(timers.size).toBe(retry ? 0 : 1);
      for (const hide of timers) hide();
      expect(toast.hidden).toBe(!retry);
    }
  });

  it('keeps Undo available after failed writes until success or dismissal', async () => {
    const h = removal();
    expect(await h.remove()).toBe(true);
    const { text, action } = h.notices[0];
    h.api.showReaderToast(text, action);
    h.ctx.fail = true;
    const button = () => h.toast.children.find((n) => n.id === 'reader-toast-action');
    const first = button();
    h.click(first);
    await vi.waitFor(() => expect(h.toast.hidden).toBe(false));
    expect(button()?.textContent).toBe('Undo');
    h.toast.listeners.pointerleave();
    h.toast.listeners.focusout();
    expect(h.timers.size).toBe(0);
    h.click(first);
    h.ctx.fail = false;
    await h.click(button());
    await vi.waitFor(() => expect(JSON.stringify(h.S)).toBe(h.initial));
    expect(h.writes).toHaveLength(3);
    expect(h.toast.hidden).toBe(true);
  });

  it('keeps the retry button while writes are paused or the retry is still pending', async () => {
    const h = removal();
    await h.remove();
    h.ctx.fail = true;
    expect(await h.undo()).toBe(false);
    const retry = h.toast.children.find((n) => n.id === 'reader-toast-action');
    const writable = h.ctx.recordWritable;
    h.ctx.recordWritable = () => false;
    await h.click(retry);
    expect(h.toast.hidden).toBe(false);
    expect(h.writes).toHaveLength(2);
    h.ctx.recordWritable = writable;
    const save = h.ctx.commitStorePatch;
    const pending = Promise.withResolvers();
    h.ctx.commitStorePatch = async (...args) => {
      await pending.promise;
      return save(...args);
    };
    h.ctx.fail = false;
    const done = h.click(retry);
    expect(h.toast.hidden).toBe(false);
    pending.resolve();
    await done;
    expect(h.toast.hidden).toBe(true);
    expect(JSON.stringify(h.S)).toBe(h.initial);
  });

  it('a personal Undo grants no exception to other cards or an existing schedule', () => {
    const { S, api } = removal({ personal: true });
    const cat = S.taken[0];
    const bird = word('鳥', { started: 40 });
    const permit = new Set([cat, bird]);
    const record = { ...S, taken: [] };
    expect(api.personalCapturePatchAllowed(record, { taken: [cat, bird] }, permit)).toBe(false);
    expect(
      api.personalCapturePatchAllowed(
        { ...record, taken: [{ ...cat, started: 99 }] },
        { taken: [cat] },
        permit,
      ),
    ).toBe(false);
  });

  it('lets the learner dismiss a failed Undo without writing', async () => {
    const h = removal();
    await h.remove();
    h.ctx.fail = true;
    expect(await h.undo()).toBe(false);
    const close = h.toast.children.find((n) => n.textContent === 'Dismiss');
    expect(close).toBeDefined();
    h.click(close);
    expect(h.toast.hidden).toBe(true);
    expect(h.writes).toHaveLength(2);
  });

  it('restores both started rows on a personal host without changing grades or dates', async () => {
    const h = removal({ personal: true });
    expect(await h.remove()).toBe(true);
    expect(await h.undo()).toBe(true);
    expect(JSON.stringify(h.S)).toBe(h.initial);
  });

  it('rechecks the latest rows on retry of the same assessment Remove command', async () => {
    const h = removal({ assessment: true });
    const attempts = [];
    const ctx = {
      ...h.ctx,
      assessmentSuppressionRetries: new Map(),
      practiceIdentity: () => 'synthetic',
      queueAssessmentWork: (work) => work(),
      recordApp: {
        async suppressAssessmentLearning(meta, produce) {
          const input =
            typeof produce === 'function'
              ? produce({ revision: 7, identity: { accountId: 'a', learnerId: 'b' }, record: h.S })
              : produce;
          attempts.push({ meta, input });
          if (attempts.length === 1) throw new Error('synthetic refusal');
          return { status: 'active', learningSuppression: { remaining: 0 } };
        },
      },
    };
    const suppress = runInNewContext(
      corridorDeclarations('corridor.js', [
        'suppressAssessmentCards',
        'performAssessmentSuppression',
      ]) + '\nsuppressAssessmentCards',
      ctx,
    );
    const guard = vi.fn();
    const remove = () => suppress({ kind: 'remove', key: 'word:猫', removeFromLists: true }, guard);
    expect(await remove()).toBe(false);
    expect(await remove()).toBe(true);
    expect(attempts[0]).toEqual(attempts[1]);
    expect(guard).toHaveBeenCalledTimes(2);
  });

  function withAssessmentHost(h, suppressAssessmentLearning) {
    let serial = 0;
    h.ctx.suppressAssessmentCards = runInNewContext(
      corridorDeclarations('corridor.js', [
        'assessmentSuppressionRetries',
        'suppressAssessmentCards',
        'performAssessmentSuppression',
      ]) + '\nsuppressAssessmentCards',
      {
        ...h.ctx,
        practiceIdentity: () => 'remove-' + ++serial,
        queueAssessmentWork: (work) => work(),
        recordApp: { suppressAssessmentLearning },
        recordFailure(_reason, protect) {
          if (protect) h.ctx.recordWritable = () => false;
        },
      },
    );
  }

  it.each([
    ['stale-revision', false],
    ['stale-revision', true],
    ['assessment-store-superseded', true],
  ])(
    'retries Remove against the other window’s save after %s (thrown %s)',
    async (reason, thrown) => {
      const h = removal({ assessment: true });
      const commit = h.ctx.suppressAssessmentCards;
      const identity = { accountId: 'a', learnerId: 'b' };
      const attempts = [];
      const bird = word('鳥');
      let revision = 7;
      withAssessmentHost(h, async (meta, produce) => {
        const input = produce({ revision, identity, record: h.S });
        attempts.push({ meta, input });
        if (attempts.length === 1) {
          h.S.taken.push(bird);
          h.S.lists.Work.push(bird);
          revision++;
        }
        if (input.expectedRevision !== revision) {
          if (thrown) throw Object.assign(new Error(reason), { code: reason });
          return { status: 'recovery-required', reason };
        }
        await commit(
          input,
          () => {},
          () => {},
        );
        return { status: 'active', learningSuppression: { remaining: 0 } };
      });
      expect(await h.remove()).toBe(false);
      const saved = JSON.parse(h.initial);
      saved.taken.push(bird);
      saved.lists.Work.push(bird);
      expect(h.S).toEqual(saved);
      expect(h.writes).toHaveLength(0);
      expect(h.ctx.recordWritable()).toBe(true);
      expect(await h.remove()).toBe(true);
      expect(attempts.map((a) => a.input.expectedRevision)).toEqual([7, 8]);
      expect(attempts[1].meta.changeId).not.toBe(attempts[0].meta.changeId);
      expect(h.writes).toEqual(['suppress']);
      expect(h.S.taken).toEqual([word('犬'), bird]);
      expect(h.S.lists).toEqual({ Trip: [word('犬')], Work: [bird] });
    },
  );

  it.each([
    { reason: 'storage-or-source-failure' },
    { reason: 'stale-revision', targetCommitDurable: true },
    { reason: 'stale-revision', targetReceipt: { committedRevision: 8 } },
  ])('does not write twice after a lost Remove reply ($reason, case %#)', async (failure) => {
    const h = removal({ assessment: true });
    const writable = h.ctx.recordWritable;
    const commit = h.ctx.suppressAssessmentCards;
    const attempts = [];
    const receipts = new Set();
    withAssessmentHost(h, async (meta, produce) => {
      const input = produce({
        revision: 7 + h.writes.length,
        identity: { accountId: 'a', learnerId: 'b' },
        record: h.S,
      });
      attempts.push({ meta, input });
      if (!receipts.has(meta.changeId)) {
        await commit(
          input,
          () => {},
          () => {},
        );
        receipts.add(meta.changeId);
        return { status: 'recovery-required', ...failure };
      }
      return { status: 'active', learningSuppression: { remaining: 0 } };
    });
    expect(await h.remove()).toBe(false);
    expect(h.ctx.recordWritable()).toBe(false);
    expect(h.writes).toEqual(['suppress']);
    // Recovery can see the same rows again. Only the original command can claim its receipt.
    Object.assign(h.S, JSON.parse(h.initial));
    h.ctx.recordWritable = writable;
    expect(await h.remove()).toBe(true);
    expect(attempts[1]).toEqual(attempts[0]);
    expect(h.writes).toEqual(['suppress']);
    expect(JSON.stringify(h.S)).toBe(h.initial);
  });

  it('Undo refuses a newer save of the same word in the latest record', async () => {
    const h = removal();
    await h.remove();
    h.S.taken.push(word('猫', { ts: 90 }));
    const newer = JSON.stringify(h.S);
    expect(await h.undo()).toBe(false);
    expect(JSON.stringify(h.S)).toBe(newer);
  });

  it('Undo cannot write into a new writable record epoch', async () => {
    const h = removal();
    await h.remove();
    h.ctx.recordEpoch++;
    expect(await h.undo()).toBe(false);
    expect(h.writes).toEqual(['patch']);
  });

  it.each(['saved', 'deck'])(
    '%s restores every list position including repeated rows and refreshes the counts',
    async (route) => {
      const [dog, cat, bird] = ['犬', '猫', '鳥'].map((id) => word(id));
      const S = {
        view: 'saved',
        stack: [],
        taken: [dog, cat, bird],
        lists: { Trip: [dog, cat], Hard: [cat, bird], Older: [cat, dog, { ...cat, ts: 2 }] },
      };
      const before = JSON.stringify(S);
      const counts = [];
      let remove, undo;
      const { deckHost, removeKept } = runInNewContext(source + '\n({deckHost, removeKept})', {
        S,
        personalHost: null,
        recordEpoch: 1,
        recordWritable: () => true,
        deckHostModule: { createHost: (callbacks) => callbacks },
        deckHostAdapter: null,
        tokenReading: () => {},
        readyTokenReading: () => {},
        openVocabularyListPopover: (_node, _label, _button, options) => {
          remove = options.more.find((row) => row.id === 'kp-take-unsave').run;
        },
        srsKey: (kind, id) => `${kind}:${id}`,
        capturePending: new Set(),
        wordCaptureState: () => (S.taken.includes(cat) ? 'taken' : 'take'),
        wordNodeIdentity: (node) => node.id,
        wordCardIdentity: (record, id) => record.taken.find((row) => row.id === id)?.id,
        sameWordIdentity: (a, b) => a === b,
        owns: Object.hasOwn,
        setOwnRecordValue: (map, key, value) => {
          map[key] = value;
        },
        commitStorePatch: async (produce) => {
          Object.assign(S, produce(S));
          return true;
        },
        tx: (_ja, en) => en,
        refreshWordSaveControls: () => {},
        render: () => counts.push([S.taken.length, S.lists.Trip.length, S.lists.Hard.length]),
        saySaveNews: (_text, action) => {
          if (action) undo = action[1];
        },
      });
      if (route === 'deck') deckHost().addToList(cat, cat.id, null, { menu: true });
      else remove = () => removeKept(cat, cat.id);
      await remove();
      expect(S.lists).toEqual({ Trip: [dog], Hard: [bird], Older: [dog] });
      await undo();
      expect(JSON.stringify(S)).toBe(before);
      expect(counts).toEqual([
        [2, 1, 1],
        [3, 2, 2],
      ]);
    },
  );

  it('refuses to remove a newer copy of the same word during the write', async () => {
    const cat = word('猫');
    const newer = word('猫', { ts: cat.ts + 1 });
    const latest = { taken: [newer], lists: { Trip: [newer] } };
    const pending = new Set();
    let refusal;
    const remove = runInNewContext(source + '\nunsaveEverywhere', {
      S: { taken: [cat] },
      capturePending: pending,
      srsKey: (kind, id) => `${kind}:${id}`,
      recordWritable: () => true,
      wordNodeIdentity: (node) => node.id,
      wordCardIdentity: (_record, id) => id,
      sameWordIdentity: (a, b) => a === b,
      setOwnRecordValue: (map, key, value) => {
        map[key] = value;
      },
      commitStorePatch: async (produce) => {
        try {
          Object.assign(latest, produce(latest));
          return true;
        } catch (error) {
          refusal = error.code;
          return false;
        }
      },
    });
    expect(await remove(cat)).toBeNull();
    expect(refusal).toBe('stale-ui-patch');
    expect(latest).toEqual({ taken: [newer], lists: { Trip: [newer] } });
    expect(pending.size).toBe(0);
  });
});

describe('a word is not saved until the write finishes', () => {
  const source =
    corridorDeclarations('modules/save-places.mjs', ['savedCards'], ['savedCards']) +
    '\n' +
    corridorDeclarations('corridor.js', [
      'CHOOSER_IDS',
      'CHOOSER_LISTS_SHOWN',
      'placeWords',
      'placeFailureWords',
      'buildPlaceChooser',
    ]);

  afterEach(() => {
    vi.useRealTimers();
  });
  it.each([
    ['menu', true],
    ['menu', false],
    ['strip', true],
    ['strip', false],
  ])('%s announces saving at once and keeps failures visible (English %s)', (kind, english) => {
    vi.useFakeTimers();
    const chooser = runInNewContext(
      source + '\nbuildPlaceChooser({node, label: node.id, current: null, kind})',
      {
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
        wordCaptureHeldText: () => 'Held',
        node: word('庭'),
        kind,
        S: { taken: [], lists: { Garden: [] } },
        listsByRecency,
        bi: () => english,
        tx: (ja, en) => (english ? en : ja),
        recordWritable: () => true,
        attachRecordDraft() {},
        el: () => ({
          children: [],
          dataset: {},
          textContent: '',
          append(...nodes) {
            this.children.push(...nodes);
          },
          setAttribute(name, value) {
            this[name] = value;
          },
          addEventListener() {},
        }),
      },
    );
    const { notice, create, field, choices } = chooser;
    const buttons = [create, ...choices];
    const saving = english ? 'Saving…' : '保存しています…';
    const failure = english
      ? 'Could not save. Please try again.'
      : '保存できませんでした。もう一度試してください。';
    const progress =
      chooser.head.children
        .flatMap((node) => node.children)
        .find((node) => node.role === 'status') || notice;
    const start = () => {
      chooser.paint(true);
      expect(buttons.every((button) => button.disabled)).toBe(true);
      expect(field.readOnly).toBe(true);
      expect(progress.role).toBe('status');
      expect(progress.textContent).toBe(saving);
      expect(notice.textContent).toBe('');
    };
    const finish = (status, expected) => {
      chooser.paint(false, status);
      expect(buttons.every((button) => !button.disabled)).toBe(true);
      expect(field.readOnly).toBe(false);
      expect(progress.textContent).toBe('');
      expect(notice.textContent).toBe(expected);
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(600);
      expect(notice.textContent).toBe(expected);
    };
    chooser.paint(false);
    expect(notice.role).toBe('status');
    expect(notice.textContent).toBe('');
    for (const [result, message] of [
      ['ok', ''],
      ['failed', failure],
      ['held', 'Held'],
    ]) {
      start();
      vi.advanceTimersByTime(100);
      expect(progress.textContent).toBe(saving);
      expect(notice.textContent).toBe('');
      finish(result, message);
    }
    for (const [result, message] of [
      ['ok', ''],
      ['failed', failure],
    ]) {
      start();
      vi.advanceTimersByTime(249);
      expect(progress.textContent).toBe(saving);
      expect(notice.textContent).toBe('');
      vi.advanceTimersByTime(1);
      expect(progress.textContent).toBe(saving);
      vi.advanceTimersByTime(350);
      expect(progress.textContent).toBe(saving);
      finish(result, message);
    }
  });

  /* global window, document, process, getComputedStyle */
  // Measure the real chooser with its stylesheet. Keep the clock still between observations.
  if (process.env.CI || process.env.BUNKI_BROWSER) {
    it.each(['chromium', 'webkit'])(
      '%s keeps the box still on a quick save',
      async (engine) => {
        const { [engine]: driver } = await import('playwright-core');
        const browser = await driver.launch({ headless: true });
        try {
          const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
          await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
          await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
          await page.setContent(
            '<!doctype html><html><body><section style="display:flow-root"></section></body></html>',
          );
          await page.addStyleTag({ path: 'prototypes/corridor/tighten.css' });
          await page.addScriptTag({
            content:
              source +
              `
          const S = {taken: [], lists:{Garden:[]}}, listsByRecency = Object.keys;
          const bi = () => true, tx = (ja,en) => en, recordWritable = () => true;
          function attachRecordDraft() {}
          function el(tag, className, label = '') {
            const node = document.createElement(tag);
            node.className = className;
            node.textContent = label;
            return node;
          }
          const c = buildPlaceChooser({node:{t:'word',id:'庭'},label:'庭',current:null});
          document.querySelector('section').append(c.head,c.places,c.notice);
          window.paintChooser = (busy,status) => c.paint(busy,status);
        `,
          });
          const paint = (busy, status) =>
            page.evaluate(
              ([active, result]) => window.paintChooser(active, result),
              [busy, status],
            );
          const box = () =>
            page.evaluate(() => {
              const status = document.querySelector('.save-chooser-status');
              const progress = document.querySelector('.save-chooser-progress');
              const word = document.querySelector('.save-chooser-word').getBoundingClientRect();
              return {
                height: document.querySelector('section').getBoundingClientRect().height,
                word: [word.left, word.top],
                progress: progress.innerText,
                visible:
                  !!progress.getClientRects().length &&
                  getComputedStyle(progress).visibility === 'visible',
                text: status.textContent,
                shown: getComputedStyle(status).display !== 'none',
              };
            });
          await paint(false);
          const initial = await box();
          expect(initial.height).toBeGreaterThan(0);
          expect(initial.shown).toBe(false);
          const saving = { ...initial, progress: 'Saving…', visible: true };
          await paint(true);
          expect(await box()).toEqual(saving);
          await page.clock.runFor(100);
          expect(await box()).toEqual(saving);
          await paint(false, 'ok');
          await page.clock.runFor(500);
          expect(await box()).toEqual(initial);
          await paint(true);
          await page.clock.runFor(600);
          expect(await box()).toEqual(saving);
          await paint(false, 'ok');
          expect(await box()).toEqual(initial);
          await paint(true);
          await page.clock.runFor(100);
          await paint(false, 'failed');
          const failure = await box();
          expect(failure).toMatchObject({ text: 'Could not save. Please try again.', shown: true });
          await page.clock.runFor(600);
          expect(await box()).toEqual(failure);
        } finally {
          await browser.close();
        }
      },
      60_000,
    );
  }
});
