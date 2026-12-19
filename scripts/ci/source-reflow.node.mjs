import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('../../prototypes/corridor/corridor.js', import.meta.url), 'utf8');
const excerpt = (a, b) => {
  const start = src.indexOf(a),
    end = src.indexOf(b, start + 1);
  assert(start >= 0 && end > start);
  return src.slice(start, end);
};
const bind = excerpt('function bindSourceLine(', 'async function saveSourcePosition(');
const start = excerpt(
  'function roomTransition(change)',
  '  if (!S.ready || document.hidden) return withoutRoomTransition(change);',
);
const context = () => {
  const same = {
    id: 'one',
    candidate: { article: { body: { text: '朝の港', contentSha256: 'source' } } },
  };
  const app = {
    window: {
      scrollY: 137,
      addEventListener(kind, callback) {
        if (kind === 'resize') this.resize = callback;
      },
      removeEventListener() {},
    },
    point: { token: { index: 2, length: 1 }, band: 380 },
    canSee: true,
    reads: 0,
    writes: 0,
    recordInstallation: { databaseName: 'test', assertCurrent: () => true },
    recordEpoch: 1,
    recordApp: {},
    recordOwner: true,
    recordRecovered: true,
    recordDeparted: false,
    staleTab: false,
    storeSealed: false,
    body: { isConnected: true, textContent: '朝の港' },
    same,
    S: { stack: [], view: 'source-reader', sourceCaptureId: 'one', sourceInbox: {}, readerPos: {} },
    localStorage: {},
    roomTransitionUpdating: false,
    retireCardSpeech() {},
    sourceLineView: null,
  };
  app.sourceInboxModule = {
    selectSourceCapture: () => same,
    sourceReadingPlace() {
      return {
        save() {
          app.writes++;
        },
      };
    },
  };
  app.visibleSourceLine = () => {
    app.reads++;
    return app.canSee ? app.point : null;
  };
  runInNewContext(
    excerpt('function recordReady(epoch', '/** K · a complete copy') +
      bind +
      '\n' +
      start +
      ' return change(); }\n bindSourceLine(body,same,null);',
    app,
  );
  return app;
};

test('a later frame quantizing a subpixel scroll does not separate the reader from their line', () => {
  const a = context();
  a.document = {};
  a.innerHeight = 810;
  const moves = [];
  let top = 2477.695,
    pending = 0;
  a.sourceLetterRect = () => ({
    top: top - a.window.scrollY - 11,
    bottom: top - a.window.scrollY + 11,
  });
  function move({ top, behavior }) {
    assert.equal(behavior, 'instant');
    moves.push(top);
    a.window.scrollY = Math.trunc(top);
    pending = Math.round(top);
  }
  a.window.scrollTo = move;
  a.window.scrollBy = (options) => move({ ...options, top: a.window.scrollY + options.top });
  const frame = a.sourceLineView.frame();
  const resize = () => {
    a.window.scrollY = pending;
    a.innerHeight = 900;
    top = 2942.328;
    a.window.resize();
  };
  assert.equal(a.sourceLineView.resume(137, frame), true);
  resize();
  assert.equal(moves.length, 2);
  assert.ok(Math.abs(top - a.window.scrollY - 342) < 1);
  assert.equal(a.writes, 0);
  a.window.scrollY += 1;
  top += 175;
  a.window.resize();
  assert.equal(
    moves.length,
    2,
    'one pixel of deliberate travel still preempts automatic alignment',
  );
  assert.equal(a.writes, 0);
});
