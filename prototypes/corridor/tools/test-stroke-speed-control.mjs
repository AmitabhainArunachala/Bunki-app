import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { parse as parseAcorn } from 'acorn';
import { readAuthoredCorridor } from './authored-corridor-source.mjs';

const authoredSource = readAuthoredCorridor(fileURLToPath(new URL('..', import.meta.url))).source;
const authoredAst = parseAcorn(authoredSource, { ecmaVersion: 'latest', sourceType: 'module' });
const declByName = new Map();
for (const node of authoredAst.body) {
  if (node.type === 'FunctionDeclaration' && node.id?.name) {
    declByName.set(node.id.name, authoredSource.slice(node.start, node.end));
  } else if (node.type === 'VariableDeclaration') {
    const slice = authoredSource.slice(node.start, node.end);
    for (const d of node.declarations) {
      if (d.id?.type === 'Identifier') declByName.set(d.id.name, slice);
    }
  }
}
const lift = (...names) =>
  names.map((name) => {
    const body = declByName.get(name);
    assert(body, `authored corridor carries ${name}`);
    return body;
  }).join('\n');

const speed = lift('STROKE_SPEED_KEY', 'STROKE_SPEED_DEFAULT', 'STROKE_SPEED_SLOW', 'STROKE_SPEED_STEPS', 'strokeSpeed', 'setStrokeSpeed');
const control = lift('strokeSpeedControl');
function fixture(stored) {
  const memory = new Map(stored == null ? [] : [['kairo-stroke-speed-v1', stored]]), retimes = [], fallback = [];
  const context = {
    S: {}, tx: (_ja, en) => en,
    localStorage: { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) },
    inkRoom: { handle: { setSpeed: value => retimes.push(value), rewrite: () => assert.fail('A rate change must not restart the character') } },
    strokeRetiming: { setSpeed: value => fallback.push(value) },
    startStrokeAnimation: page => fallback.push(page),
    el(tagName, className, textContent = '') {
      return { tagName, className, textContent, dataset: {}, children: [], attributes: {}, handlers: {},
        append(...children) { this.children.push(...children); },
        setAttribute(key, value) { this.attributes[key] = value; },
        addEventListener(type, handler) { this.handlers[type] = handler; } };
    },
  };
  vm.createContext(context);
  vm.runInContext(`${speed}\n${control}\nthis.control = strokeSpeedControl; this.speed = strokeSpeed;`, context);
  return { context, memory, retimes, fallback };
}

test('A fresh writing room has one three-position slider at Normal; both renderers obey changed speed', () => {
  const f = fixture();
  const page = { dataset: { living: 'on' } };
  f.context.inkRoom.page = page; f.context.strokeRetiming.page = page;
  const control = f.context.control(page), range = control.children.find(child => child.tagName === 'input');
  assert.equal(control.children.filter(child => child.tagName === 'input').length, 1);
  assert.equal(control.children.filter(child => child.tagName === 'button').length, 0);
  assert.equal(range.min, '0'); assert.equal(range.max, '2'); assert.equal(range.step, '1');
  assert.equal(range.value, '1'); assert.equal(range.attributes['aria-valuetext'], 'Normal');
  range.value = '0'; range.handlers.input();
  assert.equal(f.memory.get('kairo-stroke-speed-v1'), '0.55'); assert.equal(f.retimes[0], 0.55);
  page.dataset.living = 'fallback';
  range.value = '2'; range.handlers.input();
  assert.equal(f.memory.get('kairo-stroke-speed-v1'), '2.2'); assert.equal(range.attributes['aria-valuetext'], 'Fast');
  assert.equal(f.fallback.length, 1); assert.equal(f.fallback[0], 2.2);
});

test('Existing continuous preferences recover to the nearest speed; invalid storage recovers to Normal', () => {
  for (const [stored, expected, position] of [['0.4', 0.55, '0'], ['0.7', 0.55, '0'], ['1.0', 1.1, '1'], ['1.5', 2.2, '2'], ['1.6', 2.2, '2'], ['0.55', 0.55, '0'], ['2.2', 2.2, '2'], ['invalid', 1.1, '1']]) {
    const f = fixture(stored), control = f.context.control({ dataset: {} });
    assert.equal(f.context.speed(), expected);
    assert.equal(control.children.find(child => child.tagName === 'input').value, position);
  }
});

/* G4 · the stage's ink reads the same one slider (one-hand/G4/BRIEF.md). The ACTUAL authored definitions are lifted by
 * name across the G3 corridor/modules seams — the tempo, the ceremony by depth and the card depth — beside the speed
 * code above; the pinned FSRS engine (vendor/ts-fsrs.mjs) answers present recall. */
const tempo = lift('INK_TEMPO', 'inkStrokeMs');
const depth = lift('INK_DEPTH', 'cardRecall', 'cardDepth', 'inkCeremony');
async function inkContext({ stored = null, srs = {}, taken = [], reduced = false, brush = 'first' } = {}) {
  const fsrsApi = await import(new URL('../vendor/shared-study-engine/client/vendor/ts-fsrs.mjs', import.meta.url));
  const memory = new Map(stored == null ? [] : [['kairo-stroke-speed-v1', stored]]);
  const context = {
    S: { srs, taken }, localStorage: { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) },
    scheduler: fsrsApi.fsrs(fsrsApi.generatorParameters({ enable_fuzz: false })),
    srsKey: (t, id) => `${t}:${id}`, plainRecord: value => !!value && typeof value === 'object' && !Array.isArray(value),
    owns: (value, key) => Object.prototype.hasOwnProperty.call(value, key), nonEmptyString: value => typeof value === 'string' && value.length > 0,
    kataToHira: text => String(text).replace(/[ァ-ヶ]/gu, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)),
    srsSchedulerInstant: (card, now) => (card.last_review && card.last_review.getTime() > now.getTime() ? new Date(card.last_review.getTime()) : now),
    strokeReduced: () => reduced, wordBrush: () => brush,
  };
  vm.createContext(context);
  vm.runInContext(`${speed}\n${tempo}\n${depth}\nthis.inkStrokeMs = inkStrokeMs; this.inkCeremony = inkCeremony; this.cardDepth = cardDepth; this.strokeSpeed = strokeSpeed;`, context);
  return context;
}

test('G4 tempo: min(110, 1400 ÷ strokes) a stroke, never under 45 ms, at the middle step; slow and fast scale it, in order', async () => {
  const middle = await inkContext();
  assert.equal(middle.strokeSpeed(), 1.1);
  const at = (n) => middle.inkStrokeMs(n);
  assert.equal(at(0), 0);
  assert.equal(at(1), 110); assert.equal(at(12), 110); assert.equal(at(13), 1400 / 13);
  assert.equal(at(25), 56); assert.equal(at(25) * 25, 1400, '総理 (25 strokes) writes in 1.4 s at the middle step');
  for (let n = 13; n <= 31; n++) assert(at(n) * n <= 1400 + 1e-9, `${n} strokes write within 1.4 s at the middle step`);
  assert.equal(at(32), 45); assert.equal(at(32) * 32, 1440, '32 strokes truthfully take 1.44 s under the 45 ms floor');
  assert.equal(at(40), 45, 'never under 45 ms a stroke at the middle step');
  const slow = await inkContext({ stored: '0.7' }), fast = await inkContext({ stored: '1.6' });
  for (const n of [1, 7, 25, 31, 32, 40]) {
    assert(slow.inkStrokeMs(n) > at(n) && at(n) > fast.inkStrokeMs(n), `${n} strokes: slow > middle > fast`);
    assert.equal(slow.inkStrokeMs(n), at(n) * 2);
    assert.equal(fast.inkStrokeMs(n), at(n) / 2);
  }
});

test('G4 starts every stroke and the reading on the frame remembered for redraw, even if playback starts late', async () => {
  const { context } = fixture();
  const timeline = { currentTime: 1000 };
  const animate = (_frames, timing) => ({
    timing, startTime: null, finished: new Promise(() => {}), cancel() { this.cancelled = true; },
  });
  Object.assign(context, {
    window: { addEventListener() {}, removeEventListener() {} },
    document: { timeline, createElementNS: (_, tag) => ({ ...context.el(tag), animate }) },
    D: { strokes: { 一: ['M0 0L1 1'], 二: ['M0 0L2 0', 'M0 1L2 1'] } },
  });
  const code = lift('SVG_NS', 'STROKE_VIEWBOX', 'strokePathsFor', 'stageInk', 'inkOwners', 'writeWord');
  vm.runInContext(`${tempo}\n${code}\nthis.write = writeWord;`, context);
  for (const elapsed of [0, 120]) {
    const word = { ...context.el('span', 'mini-word', '一二'), animate, isConnected: true,
      replaceChildren() {}, querySelector() { return null; } };
    const reading = { ...context.el('span', 'mini-reading'), animate };
    const ink = context.write(word, { reading, after: Promise.resolve(), elapsed });
    assert.equal(ink.anims.length, 0, 'wait for the arriving word');
    await Promise.resolve();
    const start = timeline.currentTime;
    assert.equal(ink.startedAt, start - elapsed);
    assert.equal(ink.anims.length, 4);
    // An unanchored Web Animation takes its start time from the next
    // rendering opportunity, here 75 ms later than the arrival.
    timeline.currentTime += 75;
    for (const a of ink.anims) a.startTime ??= timeline.currentTime;
    for (const [i, animation] of ink.anims.entries()) {
      const offset = i < 3 ? i * ink.per : ink.total * 0.6;
      assert.equal(animation.startTime + animation.timing.delay, ink.startedAt + offset);
    }
    ink.end('input');
    assert(ink.anims.every(a => a.cancelled));
  }
});

test('G4 ceremony by depth: new and met write at a deliberate arrival, per 筆; seen again arrives written; recalled and owned arrive bare', async () => {
  const table = [];
  for (const brush of ['first', 'always', 'never']) for (const reduced of [false, true]) {
    const context = await inkContext({ brush, reduced });
    for (const depthName of ['unmet', 'met', 'again', 'recalled', 'owned']) for (const deliberate of [true, false]) {
      const plan = context.inkCeremony(depthName, deliberate);
      const writes = deliberate && !reduced && (brush === 'always' || (brush === 'first' && (depthName === 'unmet' || depthName === 'met')));
      assert.equal(plan.write, writes, `${brush}/${reduced ? 'reduced' : 'full'}/${depthName}/${deliberate ? 'his tap' : 'no tap'} writes: ${writes}`);
      assert.equal(plan.bare, depthName === 'recalled' || depthName === 'owned', `${depthName} stands bare only when recalled or owned`);
      assert.equal(plan.depth, depthName);
      table.push(plan.write);
    }
  }
  assert(table.some(Boolean) && table.some((value) => !value), 'the table holds both outcomes');
});

test('G4 card depth: no card unmet, kept met, never reviewed met, learning again, review recalled at 7 days and owned at 30 with recall ≥ 0.9, another reading met', async () => {
  const T = Date.now(), iso = (ms) => new Date(ms).toISOString(), day = 86400000;
  const card = (fields) => ({ difficulty: 5, elapsed_days: 0, scheduled_days: 0, reps: 0, lapses: 0, learning_steps: 0, ...fields });
  const srs = {
    'word:新': card({ due: iso(T), stability: 0, state: 0 }),
    'word:学': card({ due: iso(T + 600000), last_review: iso(T - 600000), stability: 0.4, reps: 1, state: 1, learning_steps: 1 }),
    'word:再': card({ due: iso(T), last_review: iso(T - 600000), stability: 2, reps: 3, lapses: 1, state: 3 }),
    'word:想': card({ due: iso(T + 9 * day), last_review: iso(T - day), stability: 10, reps: 4, state: 2 }),
    'word:弱': card({ due: iso(T + 4 * day), last_review: iso(T - day), stability: 6.9, reps: 4, state: 2 }),
    'word:主': card({ due: iso(T + 58 * day), last_review: iso(T - 2 * day), stability: 60, reps: 7, state: 2 }),
    'word:忘': card({ due: iso(T - 200 * day), last_review: iso(T - 300 * day), stability: 30, reps: 7, state: 2 }),
    'word:年': card({ due: iso(T + 58 * day), last_review: iso(T - 2 * day), stability: 60, reps: 7, state: 2 }),
    'kanji:海': card({ due: iso(T + 58 * day), last_review: iso(T - 2 * day), stability: 40, reps: 7, state: 2 }),
  };
  const taken = [{ t: 'word', id: '持' }, { t: 'word', id: '新' }, { t: 'word', id: '年', cueReading: 'とし' }];
  const context = await inkContext({ srs, taken });
  const of = (id, extra = {}) => context.cardDepth({ t: 'word', id, ...extra }, T);
  assert.equal(of('無'), 'unmet');
  assert.equal(of('持'), 'met', 'kept without a card is met');
  assert.equal(of('新'), 'met', 'a card never reviewed is met');
  assert.equal(of('学'), 'again'); assert.equal(of('再'), 'again', 'learning and relearning are seen again');
  assert.equal(of('想'), 'recalled', 'in review, recall ≥ 0.9 and stability ≥ 7 days');
  assert.equal(of('弱'), 'again', 'stability just under 7 days is seen again');
  assert.equal(of('主'), 'owned', 'stability ≥ 30 days with present recall');
  assert.equal(of('忘'), 'again', 'a strong card he has not seen in 300 days is not recalled now: recall < 0.9');
  assert.equal(of('年', { reading: 'とし' }), 'owned');
  assert.equal(of('年', { reading: 'ねん' }), 'met', 'a reading unlike the one he keeps is at most met — help, never owned');
  assert.equal(context.cardDepth({ t: 'kanji', id: '海' }, T), 'owned', 'a kanji reads its own card');
  assert.equal(context.cardDepth({ t: 'particle', id: 'wa' }, T), 'unmet');
});

// Execute the actual SVG fallback with a controlled display clock. Retiming
// preserves the current stroke; replay is a separate operation.
test('SVG fallback retimes the current stroke without clearing it or moving backwards', () => {
  const run = lift('startStrokeAnimation');
  let now = 0, pending, latest;
  const path = () => ({ dataset: {}, style: {}, getTotalLength: () => 100 });
  const paths = [path(), path()], bleeds = [path(), path()];
  const page = { dataset: {}, querySelectorAll: selector => selector === '.stroke-ink path' ? paths : bleeds };
  const context = { S: { strokes: {} }, strokeFrame: null, strokeRetiming: null,
    performance: { now: () => now }, strokeReduced: () => false,
    strokeSpeed: () => 1.1, STROKE_SPEED_DEFAULT: 1.1,
    cancelStrokeAnimation: () => { pending = null; },
    requestAnimationFrame: fn => { pending = fn; return 1; },
    paintStrokes: (_page, stroke, fraction) => { latest = { stroke, fraction }; },
  };
  vm.createContext(context); vm.runInContext(run + '\nthis.start = startStrokeAnimation;', context);
  context.start(page);
  const tick = (time, rafTime = time) => { now = time; const frame = pending; pending = null; frame(rafTime); };
  tick(225); assert.equal(latest.fraction, 0.25);
  context.strokeRetiming.setSpeed(2.2);
  tick(450, 200); assert.equal(latest.fraction, 0.75, 'a stale rAF timestamp must not rewind the stroke after input');
  context.strokeRetiming.setSpeed(0.55);
  tick(630); assert.equal(latest.fraction, 0.85, 'slow change keeps progress and advances at half rate');
  assert.equal(latest.stroke, 1);
  tick(3100); assert.equal(latest.stroke, 2); assert.equal(latest.fraction, 1);
  assert.equal(page.dataset.state, 'done'); assert.equal(context.strokeRetiming, null);
});

// Run each real backend frame and setter, with rendering stubbed. A delayed rAF
// timestamp can predate the input event even though its callback executes later.
const inkSource = readFileSync(new URL('../corridor-ink.js', import.meta.url), 'utf8');
for (const [index, backend] of ['gpu', 'gl2'].entries()) {
  test(`${backend} advances monotonically when a queued frame predates the speed input`, () => {
    const frames = [...inkSource.matchAll(/  function frame\(now\) \{[\s\S]*?\n  \}\n  const handle = \{/gu)];
    assert.equal(frames.length, 2);
    const match = frames[index], frame = match[0].slice(0, match[0].indexOf('\n  const handle'));
    const setterAt = inkSource.indexOf('    setSpeed(speed) {', match.index);
    const setter = inkSource.slice(setterAt, inkSource.indexOf('    rewrite(opts)', setterAt));
    let now = 0; const positions = [], noop = () => {};
    const context = {
      performance: { now: () => now }, alive: true, dead: false, writing: true, looping: true,
      writeSpeed: 0.55, wallAnchor: 0, virtualAnchor: 0, seed: 1, spec: {},
      requestAnimationFrame: noop, uploadSprite: noop, render: noop, blit: noop, splat: noop, step: noop,
      engine: { frameStep: noop, reset: () => assert.fail('Retiming must not clear the sheet') },
      writer: { advance: value => { positions.push(value); return { splats: [], beginStroke: null, finished: false }; },
        start: () => assert.fail('Retiming must not restart the writer') },
    };
    vm.createContext(context);
    vm.runInContext(`${frame}\nthis.frame = frame; this.handle = {${setter}};`, context);
    now = 100; context.frame(100);
    now = 120; context.handle.setSpeed(2.2);
    now = 125; context.frame(110);
    now = 140; context.handle.setSpeed(0.55);
    now = 150; context.frame(130);
    const expected = [55, 77, 115.5];
    assert.equal(positions.length, expected.length);
    positions.forEach((value, i) => assert(Math.abs(value - expected[i]) < 1e-8, `${backend} sample${i}: ${value} must equal ${expected[i]}`));
    assert(positions.every((value, i) => !i || value >= positions[i - 1]));
  });
}
