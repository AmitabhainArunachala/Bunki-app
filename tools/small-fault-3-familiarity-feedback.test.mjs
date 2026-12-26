import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

test(
  'a familiarity tap with the study engine out of reach keeps the signal and says something',
  { timeout: 60_000 },
  () => {
    class FakeNode {
      constructor(tag = '', nodeType = 1) {
        this.tag = tag;
        this.nodeType = nodeType;
        this.children = [];
        this.dataset = {};
        this.attributes = {};
        this.listeners = {};
        this.className = '';
        this.textContent = '';
      }

      append(...nodes) {
        this.children.push(...nodes);
      }

      addEventListener(type, listener) {
        this.listeners[type] = listener;
      }

      setAttribute(name, value) {
        this.attributes[name] = String(value);
      }

      querySelector() {
        return null;
      }

      click() {
        this.listeners.click?.({ stopPropagation: () => {} });
      }

      get childElementCount() {
        return this.children.length;
      }
    }

    const bridgeSource = corridorDeclarations('corridor.js', ['createBridgeForScope']);
    const wordSource = corridorDeclarations('corridor.js', ['renderWordNode']);
    const sheetSource = corridorDeclarations('modules/word-sheet.mjs', [
      'WS_SIGNAL_LABELS',
      'WS_STATUS_LABELS',
      'WS_DURABILITY_LABELS',
      'wsEl',
      'wsTx',
      'wsDoc',
      'wsIsFsrsAdmitted',
      'wsFallbackDraftTaskKey',
      'renderStickyWordFooter',
      'appendCanonicalWordSheetLayers',
    ]);
    const blockStart = wordSource.indexOf(
      'if (!personalHost && typeof appendCanonicalWordSheetLayers',
    );
    assert(blockStart >= 0, 'Lift the real engine-unavailable WordSheet path');
    const canonicalBlock = wordSource.slice(blockStart).trimEnd().slice(0, -1);

    const document = {
      body: new FakeNode('body'),
      createElement: (tag) => new FakeNode(tag),
      createTextNode: (text) => new FakeNode(text, 3),
    };
    const sheet = new FakeNode('section');
    sheet.ownerDocument = document;
    const messages = [];
    const saidToo = []; // the same answer, said to the word's depth record (corridor.js alsoSayDepth)
    const intentJournal = {
      subscribe: () => () => {},
      readDrafts: () => [],
      readProjection: () => ({}),
    };
    const context = vm.createContext({
      CORRIDOR_ENCOUNTERS_STORAGE_PREFIX: 'synthetic-captures:',
      activeDraftJobs: new Map(),
      corridorCaptureSeq: 0,
      studyEngine: null,
      getBridgeStorageHandle: () => null,
      refreshBridgeUiSurfaces: () => {},
      buildCorridorFsrsProjection: () => ({}),
      buildCorridorCatalog: () => [],
      projectDraftsWithRecovery: () => [],
      projectDraftsWithIntent: () => [],
      resolveTargetTaskKeyFor: () => null,
      intentJournal,
      personalHost: false,
      unresolved: false,
      artEntries: null, // no word has an art entry here
      studySurfaceReady: () => true,
      D: { canonicalSheetLoaded: true },
      sheet,
      node: { id: '学校' },
      label: '学校',
      shownReading: 'がっこう',
      own: { m: ['school'] },
      leadExamples: [],
      moreExamples: [],
      ownSentenceExample: () => null,
      tx: (_ja, en) => en,
      bi: () => true,
      go: () => {},
      flowText: () => {},
      alsoSayDepth: (node, kind) => saidToo.push([node.id, kind]),
      toSources: () => {},
      showReaderToast: (message) => messages.push(message),
      launchUngradedPracticeOnce: () => {},
      ensureCanonicalSheetData: () => {},
      normalizeReadingKey: (value) =>
        String(value || '')
          .normalize('NFKC')
          .trim(),
      wsResolveWordLexical: () => ({ wordRel: null, officialIji: null }),
      renderWordNearSection: () => null,
      renderWordOfficialIjiFold: () => null,
      renderWordEncountersSection: () => null,
    });
    vm.runInContext(
      `${bridgeSource}\n${sheetSource}\nbridge = createBridgeForScope({ scopeKey: 'synthetic', intentJournal });`,
      context,
    );
    context.getCorridorStudyBridge = () => context.bridge;

    const draw = () => {
      sheet.children.length = 0;
      vm.runInContext(canonicalBlock, context);
    };
    context.refreshWordSheet = draw;
    draw();

    const footer = () => sheet.children.find((child) => child.dataset.wordSheetFooter === 'true');
    const knownButton = () =>
      footer()?.children[0]?.children.find((child) => child.dataset.familiarityTap === 'known');
    assert(knownButton(), 'The real WordSheet renders a Know it control');
    knownButton().click();

    const captures = context.bridge.readCaptures();
    assert.equal(
      captures.length,
      1,
      `The familiarity capture must not be lost; messages: ${JSON.stringify(messages)}`,
    );
    assert.equal(captures[0].kind, 'known');
    assert.equal(captures[0].surface, '学校');
    assert.deepEqual(
      saidToo,
      [['学校', 'known']],
      'one press is said once to the depth record too',
    );
    const pressed = knownButton()?.attributes['aria-pressed'];
    const said = messages.some((message) => String(message).trim());
    assert(
      pressed === 'true' || said,
      'After the tap, the learner needs visible feedback: a selected signal or a reader message',
    );
  },
);
