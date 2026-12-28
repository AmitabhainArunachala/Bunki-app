/* global AbortController, URL, process, structuredClone */
// Non-pinned routes must not load the paired-only module into an ordinary frame.
// Exact activation, attempt, and source identity remain covered by reader-pinned-study.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const read = (f) => readFileSync(new URL('../prototypes/corridor/' + f, import.meta.url), 'utf8');
const root = read('corridor.js'),
  frame = read('decks/player/shared-frame.mjs'),
  helper = read('modules/pinned-word-study.mjs');
const body = (s, a, b) => {
  const i = s.indexOf(a),
    j = s.indexOf(b, i + a.length);
  assert.ok(i !== -1 && j > i, a);
  return s.slice(i, j);
};
const imports = (s) =>
  [...s.matchAll(/^import\s+[^;]+?\s+from\s*["']([^"']+)["']/gm)].map((m) => m[1]);
test('paired reader module stays in the supported static corridor closure', () => {
  assert.deepEqual(imports(helper), ['./lexical-relations.mjs']);
  assert.ok(imports(root).includes('./shared-study-content.mjs'));
  assert.ok(imports(root).includes('./modules/pinned-word-study.mjs'));
  assert.ok(!/\bimport\s*\(/.test(helper));
});
// The seventh, Study's interface-language module, draws the SRS Study Room's own lines; it is not paired-only. The eighth
// keeps a key pressed under a layer from the room's card; every other frame links it and never calls it. The ninth takes
// the lines on how a grammar card's back was made off that back.
test('unpaired frame still links against its nine entry dependencies', () => {
  assert.deepEqual(
    imports(frame).sort(),
    [
      '../../vendor/shared-study-engine/client/app/app.mjs',
      '../../vendor/shared-study-engine/client/app/interface-language.mjs',
      '../../vendor/shared-study-engine/client/grammar/renderer.mjs',
      '../../vendor/shared-study-engine/client/app/dictionary-loader.mjs',
      '../../vendor/shared-study-engine/client/player/dictionary.mjs',
      '../../shared-study-presentation.mjs',
      '../../shared-study-content.mjs',
      './card-keys.mjs',
      '../../modules/article-source.mjs',
    ].sort(),
  );
});
function action({ bridge = {}, node = { id: '学校' }, ...deps } = {}) {
  const field = body(root, 'onStudyPinned:', 'ensureEnrichmentData:');
  return runInNewContext('({' + field + '}).onStudyPinned', { bridge, node, ...deps });
}
test('adapter-free familiarity cannot resolve a paired reader helper', () => {
  assert.ok(!action({ node: { id: '学校', from: { passage: 'sample', index: 3 } } }));
  assert.ok(!action({ bridge: { adapter: null } }));
});
test('a non-reader node in a paired host has no reader-specific dependencies', () => {
  assert.ok(!action({ bridge: { adapter: {} } }));
});
test('ordinary saved return needs no pairing or paired module, and keeps the sheet', () => {
  const home = {
    view: 'reader',
    stack: [{ t: 'word' }],
    destination: 'deckplay',
    scroll: 705,
    passageId: 'p',
  };
  const S = { navigationReturns: [home], stack: [], view: 'deckplay', passageId: 'p' };
  const noop = () => {};
  let restored = 0;
  const vm = {
    S,
    readerTicket: null,
    learningSourceVisit: null,
    pendingReferenceCollection: null,
    readerTicketReturned: noop,
    render: noop,
    window: {
      scrollTo: (_x, y) => {
        restored = y;
      },
    },
  };
  const src = body(root, 'function returnFromNavigation()', '\n}') + '\n}';
  assert.equal(runInNewContext(src + '\nreturnFromNavigation()', vm), true);
  assert.equal(S.view, 'reader');
  assert.equal(S.stack, home.stack);
  assert.equal(restored, 705);
  assert.equal(S.navigationReturns.length, 0);
});
test('a stale pinned frame is discarded and never reopens the prior owner', () => {
  const home = {
    view: 'reader',
    stack: [{ t: 'word' }],
    destination: 'deckplay',
    pinnedReturn: () => false,
  };
  const S = { navigationReturns: [home], stack: [], view: 'deckplay' };
  const vm = { S, readerTicket: null, validPinnedReturn: (frame) => frame.pinnedReturn() };
  const src = body(root, 'function returnFromNavigation()', '\n}') + '\n}';
  assert.equal(runInNewContext(src + '\nreturnFromNavigation()', vm), false);
  assert.equal(S.view, 'deckplay');
  assert.equal(S.navigationReturns.length, 0);
  assert.equal(S.stack.length, 0);
});
const request = /await\s+import\(\s*['"]\.\.\/\.\.\/modules\/pinned-word-study\.mjs['"]\s*\)/g;
async function bootstrap(kind) {
  const prefix = body(frame, 'const pinnedCurrent=', 'openingStatus(');
  assert.equal((prefix.match(request) || []).length, 1, 'one lazy import at pinned frame entry');
  let current = kind !== 'absent',
    fetches = 0;
  const adapter = {},
    port = { adapter };
  if (kind !== 'ordinary') port.pinnedStudy = { deckId: 'n1', isCurrent: () => current };
  const vm = {
    adapter,
    port,
    window: { frameElement: { bunkiStudyPort: port } },
    root: { isConnected: true },
    params: { get: () => 'n1' },
    async importFixture() {
      fetches++;
      if (kind === 'late') current = false;
      return { startPinnedStudy() {} };
    },
  };
  const src = prefix.replace(request, 'await importFixture()');
  let refused = false;
  try {
    await runInNewContext('(async()=>{' + src + '})()', vm);
  } catch (e) {
    assert.match(e.message, /pinned-study-unavailable/);
    refused = true;
  }
  return { fetches, refused };
}
for (const [name, fetches, refused] of [
  ['ordinary', 0, false],
  ['absent', 0, true],
  ['late', 1, true],
  ['ready', 1, false],
]) {
  test('frame import gate for ' + name, async () =>
    assert.deepEqual(await bootstrap(name), { fetches, refused }),
  );
}

// A held auto-request can otherwise be released by a settings click or an unrelated key.
function mountVoice(voicePort, { paired = true, pinned = true } = {}) {
  const voice = body(frame, '  // ENGINE-ONE.6:', "  // Bunki's origin serves none"),
    window = {};
  const port = { voice: paired ? voicePort : null, ...(pinned ? { pinnedStudy: {} } : {}) };
  runInNewContext(voice, {
    window,
    port,
    structuredClone,
    platform: {},
    AbortController,
    document: { addEventListener() {} },
    root: { addEventListener() {} },
  });
  return window.nihongoSpeak;
}
test('a pin does not defer or replay voice to an arbitrary later gesture', () => {
  assert.equal(
    /\b(?:firstInput|voiceWait|withInput)\b/.test(frame),
    false,
    'no gesture replay queue',
  );
  assert.match(
    frame,
    /if\s*\(\s*port\.pinnedStudy\s*===\s*undefined\s*&&\s*typeof adapter\.ensureAudioPreparation/,
  );
  assert.equal(mountVoice(null, { paired: false }), undefined);
});
test('ordinary and pinned voice retain immediate delivery, raw view, and the complete API', async () => {
  for (const pinned of [false, true]) {
    const logs = [],
      bytes = Uint8Array.of(3, 1, 4, 1, 5).subarray(1, 4);
    const original = { text: '一文。' },
      reply = () => ({ ok: true, rawBytes: bytes });
    const voice = {};
    for (const k of ['speak', 'local', 'verifyCached', 'prefetch', 'has', 'forget']) {
      voice[k] = (key, input, options) => {
        assert.notEqual(input, original);
        logs.push([k, key, input.text, options]);
        return reply();
      };
    }
    const api = mountVoice(Object.freeze(voice), { pinned });
    assert.ok(Object.isFrozen(api));
    assert.equal(api.web, true);
    assert.deepEqual(Object.keys(api).sort(), ['web', ...Object.keys(voice)].sort());
    assert.deepEqual(logs, []);
    for (const k of Object.keys(voice)) {
      const result = api[k]('card:example', original, 'flag');
      assert.deepEqual(logs.at(-1), [
        k,
        'card:example',
        '一文。',
        k === 'prefetch' ? 'flag' : undefined,
      ]);
      if (['speak', 'local'].includes(k)) {
        const res = await result;
        assert.deepEqual(Array.from(res.rawBytes), [1, 4, 1]);
        assert.equal(Object.keys(res).includes('rawBytes'), false);
      }
    }
    assert.equal(logs.length, 6);
  }
});
test('manual speech requires a literal immutable own opt-in, never a default or a mutable getter', () => {
  const speak = () => {};
  const cases = [
    Object.freeze({ speak }),
    Object.freeze({ speak, web: true }),
    { speak, manualPassage: true },
    Object.freeze({ speak, manualPassage: 'true' }),
    Object.freeze({ speak, manualPassage: false }),
    Object.freeze(Object.assign(Object.create({ manualPassage: true }), { speak })),
    Object.freeze({
      speak,
      get manualPassage() {
        throw new Error('must not read a getter');
      },
    }),
  ];
  for (const port of cases)
    assert.equal(mountVoice(port, { pinned: false }).manualPassage, undefined);
  for (const pinned of [true, false])
    assert.equal(
      mountVoice(Object.freeze({ speak, web: true, manualPassage: true }), { pinned })
        .manualPassage,
      true,
    );
});
test('pinned Study selects manual passage on immutable web only, without authorizing an unpaired fallback', () => {
  const speak = () => {},
    web = Object.freeze({ speak, web: true });
  assert.equal(mountVoice(web).manualPassage, true);
  assert.equal(mountVoice(web, { pinned: false }).manualPassage, undefined);
  for (const port of [
    { speak, web: true },
    Object.freeze({ speak, web: 'true' }),
    Object.freeze({ speak }),
    Object.freeze({ speak, web: false }),
    Object.freeze(Object.assign(Object.create({ web: true }), { speak })),
    Object.freeze({
      speak,
      get web() {
        throw new Error('must not read a getter');
      },
    }),
  ])
    assert.equal(mountVoice(port).manualPassage, undefined);
});
// Study's speak-on-reveal choice: the reader's and a deck's frame never names it, reads it or takes it from the host.
// Only the SRS Study Room does, and there only through the port that Bunki's own switch stands behind (M16).
test('a reader or deck frame has no speak-on-reveal choice of its own and never asks the host for one', () => {
  const KEY = 'nihongo.speak-on-reveal.v1';
  assert.equal(frame.split('nihongo.speak-on-reveal').length - 1, 1, 'the key is named once');
  assert.ok(frame.includes(`const ROOM_HOST_VOICE_KEY='${KEY}';`));
  assert.ok(
    frame.includes(
      "const hostVoice=room&&typeof port.voiceOnReveal?.read==='function'?port.voiceOnReveal:null;",
    ),
  );
  const roomBranch = body(frame, 'const preferences=room?{', '  }:{\n');
  const uses = (s) => s.split('ROOM_HOST_VOICE_KEY').length - 1;
  assert.equal(uses(frame) - 1, uses(roomBranch), 'and used in the room’s preferences alone');
  assert.equal(
    roomBranch.split('hostVoice&&key===ROOM_HOST_VOICE_KEY').length - 1,
    uses(roomBranch),
  );
  const code = body(frame, 'const hostVoice=', 'const corpus=');
  const open = (room) => {
    const asked = [],
      styles = [],
      stored = new Map();
    const preferences = runInNewContext(
      `const ROOM_HOST_VOICE_KEY='${KEY}',ROOM_PREFIX='room:',ROOM_OWN_KEYS=new Set(),prefix='deck:';` +
        `let sessionLanguage=null,sessionTheme=null;${code};preferences`,
      {
        room,
        port: {
          voiceOnReveal: {
            read: () => (asked.push('read'), true),
            write: (on) => asked.push(on),
          },
        },
        document: {
          createElement: () => ({ dataset: {} }),
          head: { append: (style) => styles.push(style.textContent) },
        },
        localStorage: {
          getItem: (key) => stored.get(key) ?? null,
          setItem: (key, value) => stored.set(key, value),
        },
      },
    );
    return { preferences, asked, styles, stored };
  };
  const deck = open(false);
  assert.equal(deck.preferences.getItem(KEY), null);
  assert.deepEqual(deck.asked, []);
  assert.deepEqual(deck.styles, [], 'and its screen keeps every row');
  const studyRoom = open(true);
  assert.equal(studyRoom.preferences.getItem(KEY), 'true');
  studyRoom.preferences.setItem(KEY, 'false');
  assert.deepEqual(studyRoom.asked, ['read', false]);
  assert.equal(studyRoom.stored.size, 0, 'the room keeps no choice of its own');
  assert.deepEqual(studyRoom.styles, [
    'label:has(> input[data-speak-on-reveal]){display:none!important}',
  ]);
});
// One language for the whole app: the Study Room is in the language Bunki is in, reads it through its port, and gives
// a change made in the room back to Bunki. A reader's or a deck's frame keeps the language it was opened with.
test('the Study Room is in the language Bunki is in, and a change made in the room is given back', () => {
  const KEY = 'nihongo.interface-language.v1';
  const follows = runInNewContext(`${body(frame, 'const roomFollows=', ';\n')};roomFollows`);
  assert.deepEqual(
    [
      follows('ja', null),
      follows('ja', 'en'),
      follows('ja', 'both'),
      follows('en', null),
      follows('en', 'ja'),
      follows('en', 'both'),
    ],
    ['ja', 'ja', 'ja', 'en', 'en', 'both'],
    'Japanese in Bunki is Japanese in the room; English is English, or both where the learner chose both there',
  );
  assert.ok(
    frame.includes("roomLanguage=roomFollows(params.get('bunki')==='en'?'en':'ja',stored);"),
    'the first lines of the room follow the same rule',
  );
  const code = body(frame, 'const hostVoice=', 'const corpus=');
  // Study's own control writes its choice the way a learner's hand does: the room's follow goes through it
  const follow = body(frame, 'const followHostLanguage=', 'const unfollowHostLanguage=');
  const open = (room, bunki, kept = null) => {
    const told = [],
      stored = new Map(kept ? [['room:' + KEY, kept]] : []);
    const { preferences, followHostLanguage } = runInNewContext(
      `const ROOM_HOST_VOICE_KEY='nihongo.speak-on-reveal.v1',ROOM_PREFIX='room:',ROOM_OWN_KEYS=new Set(['${KEY}']),prefix='deck:';` +
        `let sessionLanguage=null,sessionTheme=null,roomKept=${JSON.stringify(kept)},roomLanguage=${JSON.stringify(room ? follows(bunki, kept) : null)};` +
        `const applyHostAppearance=next=>preferences.setItem('${KEY}',next.language);${code};${follow};({preferences,followHostLanguage})`,
      {
        roomFollows: follows,
        room,
        port: {
          language: {
            read: () => bunki,
            write: (value) => {
              told.push(value);
              bunki = value;
            },
          },
        },
        document: { createElement: () => ({ dataset: {} }), head: { append: () => {} } },
        localStorage: {
          getItem: (key) => stored.get(key) ?? null,
          setItem: (key, value) => stored.set(key, value),
        },
      },
    );
    const host = (value) => {
      bunki = value;
      followHostLanguage();
    };
    return { preferences, told, stored, host };
  };
  const studyRoom = open(true, 'en');
  studyRoom.stored.set('room:' + KEY, 'ja');
  assert.equal(
    studyRoom.preferences.getItem(KEY),
    'en',
    'Bunki is in English: an older choice kept by the room does not turn it Japanese',
  );
  studyRoom.preferences.setItem(KEY, 'ja');
  assert.deepEqual(studyRoom.told, ['ja'], 'a change in the room is Bunki’s change');
  assert.equal(studyRoom.preferences.getItem(KEY), 'ja');
  studyRoom.preferences.setItem(KEY, 'both');
  assert.deepEqual(studyRoom.told, ['ja', 'en'], 'both side by side is English to Bunki');
  studyRoom.preferences.setItem(KEY, 'en');
  assert.deepEqual(
    studyRoom.told,
    ['ja', 'en'],
    'and is told once, not at every change that is none to Bunki',
  );
  assert.equal(studyRoom.stored.get('room:' + KEY), 'en');
  const sideBySide = open(true, 'en', 'both');
  assert.equal(sideBySide.preferences.getItem(KEY), 'both');
  sideBySide.host('ja');
  assert.equal(sideBySide.preferences.getItem(KEY), 'ja', 'the room follows Bunki into Japanese');
  assert.equal(
    sideBySide.stored.get('room:' + KEY),
    'both',
    'and following does not write over what the learner kept in the room',
  );
  sideBySide.host('en');
  assert.equal(
    sideBySide.preferences.getItem(KEY),
    'both',
    'back in English it is side by side again',
  );
  assert.deepEqual(sideBySide.told, [], 'a follow tells Bunki nothing');
  const deck = open(false, 'en');
  deck.stored.set('deck:' + KEY, 'ja');
  assert.equal(deck.preferences.getItem(KEY), 'ja');
  deck.preferences.setItem(KEY, 'en');
  assert.deepEqual(deck.told, [], 'a deck’s frame never writes Bunki’s language');
});
// The row that rule puts out of sight is the vendored screen's own: a label that directly holds the control.
test('the Study screen still draws its speak-on-reveal row as a label around the control', () => {
  const app = read('vendor/shared-study-engine/client/app/app.mjs');
  assert.match(
    app,
    /revealSpeakToggle\?h\('label',\{class:'swipe-grading-setting'\},revealSpeakToggle,/u,
  );
  assert.match(app, /'data-speak-on-reveal':''/u);
});
