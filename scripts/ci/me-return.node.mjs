import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import test from 'node:test';
import { studyClock } from '../../prototypes/corridor/modules/study-day.mjs';

const file = (name) =>
  readFileSync(new URL('../../prototypes/corridor/' + name, import.meta.url), 'utf8');
const [me, main, drift] = ['modules/learner.mjs', 'corridor.js', 'modules/drift.mjs'].map(file);
function part(src, names) {
  return names
    .map((name) => {
      const start = src.indexOf('function ' + name + '(');
      assert.ok(start !== -1, name);
      return src.slice(start, src.indexOf('\n}', start) + 2);
    })
    .join('\n');
}
class Element {
  constructor(tag, cls = '', text = '') {
    Object.assign(this, {
      tag,
      cls,
      textContent: text,
      children: [],
      isConnected: true,
      dataset: {},
      classList: {
        add: (k) => {
          this.cls += ' ' + k;
        },
      },
      style: { setProperty() {} },
    });
  }
  addEventListener(name, f) {
    this[name] = f;
  }
  setAttribute(k, v) {
    this[k] = v;
  }
  append(...children) {
    this.children.push(...children);
  }
  nodes() {
    return [this, ...this.children.flatMap((el) => el?.nodes?.() || [])];
  }
  contents() {
    return this.nodes()
      .map((el) => el.textContent)
      .join(' ');
  }
}
function scene() {
  const context = {
    index: 245,
    title: '源の話',
    quote: '始まりの文。',
    sourceId: 'article',
    sourceKind: 'bundled-passage',
  };
  const S = {
    view: 'me',
    stack: [],
    sentencePractice: { entries: [{ context, plan: { id: 'p1' } }], responses: [] },
  };
  const calls = [];
  const d = {
    studyClock,
    S,
    context,
    tx: (_, en) => en,
    el: (...a) => new Element(...a),
    meDate: () => '',
    finiteNumber: Number.isFinite,
    recordEpoch: 6,
    recordReady: (t) => t === d.recordEpoch,
    dayKey: (t) => t.toDateString(),
    studyDayKey: (t) => t.toDateString(),
    meRevoked: () => new Set(),
    preserveVisibleDrafts: () => true,
    teacherSourceError: () => 'Try again',
    learningSourceCaller: (focusId) => ({ focusId }),
    resolveTeacherSource: async (c) => {
      assert.equal(c, context);
      return { p: { id: 'article' }, context: c };
    },
    openPassage: (...a) => calls.push(a),
    calls,
    meMonthBack: 0,
    ME_MONTHS_EN: [],
    bi: () => true,
    learnerModel: () => ({
      totals: { rows: 0 },
      unverifiedPractice: { rows: 0 },
      edges: [],
      frontier: [],
      leeches: [],
    }),
    ROOM_NAMES: { rooms: { kagami: ['記録', 'Progress'] } },
    meReadUnaided: () => ({ articles: 1 }),
  };
  vm.runInNewContext(
    [
      part(me, ['meDays', 'meCopiedLine', 'meSection', 'meLinePart']),
      part(main, ['attachMeSource', 'meSealsPart']),
      part(drift, ['renderKagami']),
    ].join('\n'),
    d,
  );
  return d;
}
const source = (section) => section.nodes().find((b) => b.id === 'me-read-original');
test('The saved sentence and the learner’s reply have different authors and one recoverable source', async () => {
  const d = scene(),
    { S } = d;
  const kept = d.meLinePart();
  assert.match(kept.contents(), /A line you kept.*始まりの文。.*from .*源の話/u);
  await source(kept).click();
  assert.equal(d.calls[0][0], 'article');
  assert.equal(d.calls[0][1].index, 245);
  assert.equal(d.calls[0][1].visit.focusId, 'me-read-original');
  S.sentencePractice.responses.push({
    entryId: 'p1',
    at: new Date().toISOString(),
    mode: 'production',
    text: '自分の言葉で書く。',
  });
  const mine = d.meLinePart();
  assert.match(
    mine.contents(),
    /A sentence you wrote.*自分の言葉で書く。.*Practised with .*源の話/u,
  );
  assert.doesNotMatch(mine.contents(), /by hand|from |書き写/u);
  await source(mine).click();
  assert.equal(d.calls[1][1].index, 245);
  S.sentencePractice.entries = [];
  assert.ok(!source(d.meLinePart()));
});
test('A late, stale or changed article cannot reopen from a different room or record', async () => {
  for (const change of [
    (d) => {
      d.S.view = 'other';
    },
    (d) => {
      d.recordEpoch++;
    },
    (d) => {
      d.S.stack.push('modal');
    },
  ]) {
    const d = scene(),
      b = source(d.meLinePart());
    const opening = b.click();
    change(d);
    await opening;
    assert.equal(d.calls.length, 0);
  }
  const d = scene(),
    sec = d.meLinePart(),
    b = source(sec);
  d.resolveTeacherSource = async () => {
    throw Error('source-changed');
  };
  await b.click();
  assert.match(sec.contents(), /Try again/);
  assert.equal(d.calls.length, 0);
  assert.equal(b.disabled, false);
});
test('Writing is a practised day, never a card grade. Real grades keep their seal.', () => {
  const d = scene(),
    S = d.S;
  S.sentencePractice.responses.push({
    entryId: 'p1',
    at: new Date().toISOString(),
    mode: 'production',
    text: '春。',
  });
  const seals = () => {
    const { days, first } = d.meDays([]);
    return d
      .meSealsPart(days, first)
      .nodes()
      .filter((e) => e.cls === 'me-seal')
      .map((e) => e.textContent);
  };
  assert.deepEqual(seals(), ['書']);
  S.revlog = [[Date.now(), 't', 2]];
  assert.deepEqual(seals(), ['習']);
  S.revlog = [];
  S.sentencePractice.responses[0].mode = 'listening';
  assert.deepEqual(seals(), ['練']);
  S.sentencePractice.responses = [];
  S.readDone = { article: Date.now() };
  assert.deepEqual(seals(), ['読']);
});
test('Reading is present in Progress before the first judged answer, with a real return path', () => {
  const d = scene(),
    root = new Element('main');
  d.renderKagami(root);
  assert.match(root.contents(), /You finished 1 article\./);
  assert.ok(source(root));
  assert.doesNotMatch(root.contents(), /Nothing here yet|judged answers|ability/u);
  d.S.sentencePractice = null;
  d.meReadUnaided = () => null;
  const empty = new Element('main');
  d.renderKagami(empty);
  assert.match(empty.contents(), /Start in Learn/u);
  assert.ok(!source(empty));
});
