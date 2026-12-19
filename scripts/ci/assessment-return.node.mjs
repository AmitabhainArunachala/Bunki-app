// Exercise the production pause boundary against isolated synthetic callers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const corridor = join(process.cwd(), 'prototypes', 'corridor');
const source = readFileSync(join(corridor, 'corridor.js'), 'utf8');
const view = readFileSync(join(corridor, 'assessment-view.mjs'), 'utf8');
const navigation = readFileSync(join(corridor, 'modules/return.mjs'), 'utf8');
function fn(s, name, indent = '') {
  const start = s.search(new RegExp('^' + indent + '(?:async )?function ' + name + '\\(', 'm'));
  assert.notEqual(start, -1, 'Missing ' + name + ' in the patched source');
  const end = s.indexOf('\n' + indent + '}', start);
  assert.ok(end > start, name);
  return s.slice(start, end + indent.length + 2);
}
function pending() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function build() {
  const root = { view: 'reader', destination: 'levels', untouched: true };
  const S = { view: 'shelf', stack: [], navigationReturns: [root], shelfScroll: 981 };
  const state = {
    calls: [],
    stops: 0,
    focus: null,
    nearest: 0,
    rect: { top: 200, bottom: 254 },
    result: true,
    paused: null,
  };
  const window = {
    scrollY: 0,
    innerHeight: 800,
    scrollTo(x, y) {
      assert.equal(x, 0);
      this.scrollY = y;
    },
  };
  const document = {
    activeElement: { id: 'not-the-tapped-button' },
    querySelector(selector) {
      if (state.missing) return null;
      const correct = S.view === 'shelf' ? '#mock-link' : 'main [data-study-door="mock"]';
      assert.equal(selector, correct, 'Only the current room’s door may be focused');
      return {
        focus(o) {
          assert.equal(o.preventScroll, true);
          state.focus = selector;
        },
        getBoundingClientRect: () => state.rect,
        scrollIntoView(o) {
          assert.equal(o.block, 'nearest');
          state.nearest++;
        },
      };
    },
  };
  function render() {
    window.scrollY = 0;
    state.focus = null;
    state.calls.push('render ' + S.view);
  }
  function keepScroll() {
    if (S.view === 'shelf') S.shelfScroll = window.scrollY;
  }
  function keepNavigationReturn(destination, button) {
    assert.equal(S.view, 'levels', 'A direct launch must leave navigation history untouched');
    assert.equal(button.id, 'reference-mock', 'Pointer focus need not follow a tap');
    S.navigationReturns.push({
      view: S.view,
      destination,
      focus: button.id,
      scroll: window.scrollY,
    });
  }
  function returnFromNavigation() {
    const frame = S.navigationReturns.pop();
    assert.equal(frame.destination, 'mock');
    S.view = frame.view;
    render();
    window.scrollTo(0, frame.scroll);
    state.focus = frame.focus;
    return true;
  }
  let leave;
  async function command(action) {
    assert.equal(action.kind, 'interruption');
    assert.equal(action.reason, 'user-pause');
    state.calls.push('save');
    state.paused?.resolve();
    return state.result;
  }
  const ctx = {
    S,
    window,
    document,
    keepScroll,
    keepNavigationReturn,
    returnFromNavigation,
    render,
    recordEpoch: 8,
    recordReady: (epoch) => epoch === ctx.recordEpoch,
    mockPending: false,
    practiceSelection: () => ({ status: 'in-progress' }),
    applyPractice: (method, options) => {
      assert.equal(method, 'interruptPractice');
      return command({ kind: 'interruption', ...options });
    },
    node: () => ({ append() {} }),
    tx: (_, en) => en,
    button: (_, id, handler) => {
      if (id === 'exam-leave') leave = handler;
    },
    suspendAudio: () => state.audio?.promise,
    stopAudio() {
      state.stops++;
    },
    command,
  };
  const code = [
    'let assessmentDoor=null, resumeOnEntry=false;',
    ...['openAssessmentDoor', 'assessmentLeaveVisit', 'leaveAssessmentDoor', 'leaveMockRun'].map(
      (name) => fn(source, name),
    ),
    fn(view, 'renderLeaveControls', '  '),
    fn(navigation, 'retireScaleDestination'),
    'const host={leaveVisit:assessmentLeaveVisit,leave:leaveAssessmentDoor};',
    'renderLeaveControls(node());',
    '({openAssessmentDoor,assessmentLeaveVisit,leaveAssessmentDoor,leaveMockRun})',
  ].join('\n');
  const api = runInNewContext(code, ctx, { timeout: 1000 });
  function enter(from, scroll) {
    S.view = from;
    window.scrollY = scroll;
    api.openAssessmentDoor({
      currentTarget: {
        id: from === 'levels' ? 'reference-mock' : from === 'shelf' ? 'mock-link' : '',
      },
    });
    assert.equal(S.view, 'mock');
    assert.equal(window.scrollY, 0);
    return api.assessmentLeaveVisit();
  }
  function intact() {
    assert.equal(S.navigationReturns.length, 1);
    assert.equal(S.navigationReturns[0], root);
  }
  return { ctx, state, S, window, enter, leave, intact, ...api };
}

test('active callers use one implementation and restore paths do not inherit old doors', () => {
  assert.match(source, /mock\.addEventListener\('click', openAssessmentDoor\)/);
  assert.match(source, /Earlier practice exercises'\), openAssessmentDoor\]/);
  assert.match(source, /onMock: openAssessmentDoor,/);
  assert.match(
    fn(source, 'createAssessmentRoom'),
    /leaveVisit: assessmentLeaveVisit, leave: leaveAssessmentDoor/,
  );
  for (const name of ['restoreRetryRoute', 'openAssessmentSource', 'openAssessmentResult'])
    assert.match(fn(source, name), /assessmentDoor = null/);
});

test('each new entry replaces the prior caller, even if the same paper is open', async () => {
  const h = build();
  for (const [from, y] of [
    ['dojo', 1221],
    ['shelf', 856],
    ['tests', 0],
    ['dojo', 315],
  ]) {
    const visit = h.enter(from, y);
    h.intact();
    await h.leave();
    assert.equal(h.S.view, from);
    assert.equal(h.window.scrollY, y);
    assert.equal(h.state.focus, from === 'shelf' ? '#mock-link' : 'main [data-study-door="mock"]');
    assert.equal(h.leaveAssessmentDoor(visit), false, 'A second callback must do nothing');
    h.intact();
  }
  assert.equal(h.state.stops, 4);
  assert.equal(h.state.nearest, 0);
});

test('reference returns consume exactly the reference frame and use its actual button', async () => {
  const h = build();
  h.enter('levels', 1495);
  assert.equal(h.S.navigationReturns.length, 2);
  const home = h.S.navigationReturns.at(-1);
  h.S.navigationReturns.push({ view: 'dojo', destination: 'mock' });
  await h.leave();
  assert.equal(h.S.view, 'mock');
  assert.equal(h.S.navigationReturns.length, 3);
  assert.ok(
    !h.state.calls.includes('save'),
    'A different frame cannot be dismissed by the old visit',
  );
  h.S.navigationReturns.pop();
  assert.equal(h.S.navigationReturns.at(-1), home);
  await h.leave();
  assert.equal(h.S.view, 'levels');
  assert.equal(h.window.scrollY, 1495);
  assert.equal(h.state.focus, 'reference-mock');
  h.intact();
});

test('a fresh entry after a tab switch retires only the abandoned reference visit', async () => {
  const h = build(),
    old = h.enter('levels', 223);
  h.enter('dojo', 384);
  h.intact();
  assert.equal(h.leaveAssessmentDoor(old), false);
  await h.leave();
  assert.equal(h.S.view, 'dojo');
  assert.equal(h.window.scrollY, 384);
  h.intact();
  const older = { view: 'reader', destination: 'mock' };
  h.S.navigationReturns.push(older);
  h.enter('shelf', 277);
  await h.leave();
  assert.equal(h.S.navigationReturns.at(-1), older);
});

test('a refused save leaves the attempt and its caller intact for retry', async () => {
  const h = build(),
    visit = h.enter('dojo', 217);
  h.state.result = false;
  await h.leave();
  assert.equal(h.S.view, 'mock');
  assert.equal(h.assessmentLeaveVisit(), visit);
  assert.equal(h.state.stops, 0);
  h.state.result = true;
  await h.leave();
  assert.equal(h.S.view, 'dojo');
  h.intact();
});

test('leaving while audio is suspending cannot interrupt a newly opened paper', async () => {
  const h = build();
  h.enter('dojo', 170);
  h.state.audio = pending();
  const leaving = h.leave();
  const newest = h.enter('shelf', 440);
  h.state.audio.resolve();
  await leaving;
  assert.equal(h.assessmentLeaveVisit(), newest);
  assert.ok(!h.state.calls.includes('save'));
  assert.equal(h.state.stops, 0);
  h.intact();
});

test('a delayed save cannot navigate a new visit, an overlay, another room or a new record', async () => {
  for (const change of ['reopen', 'sheet', 'room', 'record']) {
    const h = build();
    h.enter('dojo', 880);
    const pause = pending();
    h.state.paused = pending();
    h.state.result = pause.promise;
    const leaving = h.leave();
    await h.state.paused.promise;
    if (change === 'reopen') h.enter('shelf', 171);
    if (change === 'sheet') h.S.stack.push({ id: '入る' });
    if (change === 'room') h.S.view = 'search';
    if (change === 'record') h.ctx.recordEpoch++;
    const before = h.S.view,
      owner = h.assessmentLeaveVisit();
    pause.resolve(true);
    await leaving;
    assert.equal(h.S.view, before, change);
    assert.equal(h.assessmentLeaveVisit(), owner);
    assert.equal(h.state.stops, 0);
    h.intact();
  }
});

test('older Later honours its save too, including a resized window or missing door', async () => {
  const h = build();
  h.enter('tests', 192);
  h.state.result = false;
  assert.equal(await h.leaveMockRun(), false);
  assert.equal(h.S.view, 'mock');
  h.state.rect = { top: 900, bottom: 944 };
  h.state.result = true;
  assert.equal(await h.leaveMockRun(), true);
  assert.equal(h.S.view, 'tests');
  assert.equal(h.state.nearest, 1);
  h.enter('shelf', 88);
  h.state.missing = true;
  assert.equal(await h.leaveMockRun(), true);
  assert.equal(h.state.focus, null);
  assert.equal(h.window.scrollY, 88);
  h.intact();
});

test('no current caller means the existing shelf fallback, without fabricating focus', async () => {
  const h = build();
  h.S.view = 'mock';
  await h.leave();
  assert.equal(h.S.view, 'shelf');
  assert.equal(h.window.scrollY, 981);
  assert.equal(h.state.focus, null);
  h.intact();
});

test('the shelf keeps the same button under the eye while the books above it settle', async () => {
  const h = build();
  h.window.scrollY = 33707;
  h.openAssessmentDoor({
    currentTarget: {
      id: 'mock-link',
      getBoundingClientRect: () => ({ top: 393.97, bottom: 449.97 }),
    },
  });
  h.state.rect = { top: 368.78, bottom: 424.78 };
  await h.leave();
  assert.equal(h.window.scrollY, 33682);
  assert.equal(h.state.focus, '#mock-link');
  h.intact();
  h.openAssessmentDoor({
    currentTarget: { id: 'mock-link', getBoundingClientRect: () => ({ top: 394, bottom: 450 }) },
  });
  h.window.innerHeight = 610;
  await h.leave();
  assert.equal(
    h.window.scrollY,
    33682,
    'a smaller viewport must not reuse stale screen coordinates',
  );
  h.intact();
});
