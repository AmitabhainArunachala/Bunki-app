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
    window: { scrollY: 137, addEventListener() {}, removeEventListener() {} },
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
test('capture the line while leaving, even before a delayed position save or an inert snapshot', () => {
  const a = context();
  const frame = a.roomTransition(() => {
    a.canSee = false;
    return a.sourceLineView.frame();
  });
  assert.deepEqual(JSON.parse(JSON.stringify(frame)), {
    id: 'one',
    epoch: 1,
    contentSha256: 'source',
    point: a.point,
  });
  assert.equal(a.reads, 1);
  assert.equal(a.writes, 0);
  assert.deepEqual(a.sourceLineView.sample(137), a.point);
  a.window.scrollY++;
  assert.equal(a.sourceLineView.frame(), null);
});
test('sample current scroll once and do not reuse after another scroll, edit or owner change', () => {
  const a = context();
  const first = a.roomTransition(() => a.sourceLineView.frame());
  assert.deepEqual(first.point, a.point);
  assert.equal(a.reads, 1);
  a.point = { token: { index: 0, length: 1 }, band: 284 };
  a.window.scrollY = 201;
  const second = a.roomTransition(() => {
    a.canSee = false;
    return a.sourceLineView.frame();
  });
  assert.deepEqual(second.point, a.point);
  assert.equal(a.reads, 2);
  a.body.textContent = '違う';
  assert.equal(a.sourceLineView.frame(), null);
  a.body.textContent = '朝の港';
  a.recordEpoch++;
  assert.equal(a.sourceLineView.frame(), null);
  assert.equal(a.writes, 0);
});
test('unrelated rooms, open sheets, detached text and missing caret do not become bookmarks', () => {
  for (const alter of [
    (a) => {
      a.S.view = 'lessons';
    },
    (a) => {
      a.S.stack = [{}];
    },
    (a) => {
      a.body.isConnected = false;
    },
    (a) => {
      a.recordApp = {};
    },
  ]) {
    const a = context();
    alter(a);
    assert.equal(
      a.roomTransition(() => a.sourceLineView.frame()),
      null,
    );
    assert.equal(a.reads, 0);
    assert.equal(a.writes, 0);
  }
  const a = context();
  a.visibleSourceLine = () => {
    throw Error('no caret');
  };
  assert.equal(
    a.roomTransition(() => a.sourceLineView.frame()),
    null,
  );
  assert.equal(a.writes, 0);
});
