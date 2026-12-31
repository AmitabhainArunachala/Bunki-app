import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import test from 'node:test';
import { studyClock, studyDayKey } from '../../prototypes/corridor/modules/study-day.mjs';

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
    studyDayKey,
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
      part(drift, ['dayKey', 'renderKagami']),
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
const at = (instant) =>
  class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [instant]));
    }
  };
test('Writing is a practised day, never a card grade. Real grades keep their seal.', () => {
  const d = scene(),
    S = d.S,
    instant = new Date(2027, 0, 1, 0, 40);
  d.Date = at(instant);
  S.sentencePractice.responses.push({
    entryId: 'p1',
    at: instant.toISOString(),
    mode: 'production',
    text: '春。',
  });
  const seals = () => {
    const { days, first } = d.meDays([]);
    assert.deepEqual([...days.keys()], ['2026-12-31']);
    assert.equal(first.getTime(), instant.getTime());
    return d
      .meSealsPart(days, first)
      .nodes()
      .filter((e) => e.cls === 'me-seal')
      .map((e) => e.textContent);
  };
  assert.deepEqual(seals(), ['書']);
  S.revlog = [[instant.getTime(), 't', 2]];
  assert.deepEqual(seals(), ['習']);
  S.revlog = [];
  S.sentencePractice.responses[0].mode = 'listening';
  assert.deepEqual(seals(), ['練']);
  S.sentencePractice.responses = [];
  S.readDone = { article: instant.getTime() };
  assert.deepEqual(seals(), ['読']);
});
test('The first seal remains reachable when the study month turns at 04:00', () => {
  for (const [time, key] of [
    ['2026-12-31T23:59:59', '2026-12-31'],
    ['2027-01-01T00:00:00', '2026-12-31'],
    ['2027-01-01T03:59:59', '2026-12-31'],
    ['2027-01-01T04:00:00', '2027-01-01'],
  ]) {
    const d = scene();
    d.S.sentencePractice.responses.push({ at: new Date(time).toISOString(), mode: 'production' });
    d.Date = at('2027-01-01T04:00:00');
    const { days, first } = d.meDays([]);
    assert.deepEqual([...days.keys()], [key], time);
    assert.equal(first.getTime(), Date.parse(time));
    let month = d.meSealsPart(days, first);
    const back = () => month.nodes().find((node) => node.cls === 'me-turn me-turn-back');
    const marked = () =>
      month
        .nodes()
        .filter((cell) =>
          cell.children.some((node) => node.cls === 'me-seal' && node.textContent === '書'),
        )
        .map((cell) => cell.children[0].textContent);
    const earlier = key === '2026-12-31';
    assert.equal(back().disabled, !earlier, time);
    assert.deepEqual(marked(), earlier ? [] : ['1'], time);
    if (earlier) {
      month.replaceWith = (next) => {
        month = next;
        month.querySelector = () => null;
      };
      back().click();
      assert.deepEqual(marked(), ['31'], time);
      assert.equal(back().disabled, true);
    }
  }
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
