import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogExclusions, createArticleVocabulary } from '../modules/article-vocabulary.mjs';
import { resolveCalendarReadings } from '../modules/calendar-readings.mjs';

const resolve = p => resolveCalendarReadings(p.tokens, { text: p.text, breaks: p.paras, rubySource: p.rubySource });
const token = (s, c = true) => ({ s, b: s, c, r: '', p: '名詞', f: [{ t: s }] });
function fixture() {
  const meta = { id: 'fixture', title: '空', file: 'fixture.json', pool: 'original',
    readingFacets: { forms: ['月', '日', '四月一日', '時間', '時限', '夜', '20', '30'] } };
  const tokens = [token('夜'), token('9'), token('月'), token('20'), token('日'), token('。', false),
    token('2'), token('月'), token('30'), token('日'), token('。', false), token('月'),
    token('。', false), token('四月一日'), token('1'), token('時限'), token('。', false),
    token('３'), token('時間'), token('。', false), token('空')];
  const article = { ...meta, tokens, text: tokens.map(t => t.s).join(''), paras: [] };
  return { meta, article };
}
test('cold and loaded facets agree, keeping a free homograph, class and surname in catalog order', () => {
  const { meta, article } = fixture(), before = JSON.stringify(article);
  const plan = resolve(article);
  assert.deepEqual(plan.spans.map(x => x.surface), ['9月20日', '３時間']);
  assert.deepEqual(plan.withheld.map(x => x.surface), ['2月30日']);
  let calls = 0;
  const vocabulary = createArticleVocabulary(p => { calls++; return resolve(p); }, [catalogExclusions(meta, article, plan)]);
  const expected = ['月', '四月一日', '時限', '夜'];
  assert.deepEqual(vocabulary(meta).forms, expected);
  assert.equal(vocabulary(meta).allows(2), false);
  assert.equal(calls, 0);
  const p = Object.assign(meta, article);
  const view = vocabulary(p);
  assert.deepEqual(view.forms, expected);
  assert.equal(view.allows(0), true);
  assert.equal(view.allows(0, 1), false);
  assert.equal(view.allows(11), true);
  for (const i of [1,2,3,4,6,7,8,9,17,18,-1,0.5,21]) assert.equal(view.allows(i), false, String(i));
  assert.equal(view.allows(11,10), false);
  assert.deepEqual(view.exact('月'), []);
  assert.deepEqual(view.exact('日'), []);
  assert.strictEqual(view.exact('夜')[0], article.tokens[0]);
  for (let i = 0; i < 100; i++) assert.strictEqual(vocabulary(p), view);
  assert.equal(calls, 1);
  assert.equal(JSON.stringify(article), before);
  p.tokens = [...article.tokens];
  assert.notStrictEqual(vocabulary(p), view);
  assert.equal(calls, 2);
});
test('missing plan can recover, stale catalog ordering and unaligned article cannot authorize a pick', () => {
  const { meta, article } = fixture();
  const cold = catalogExclusions(meta, article, resolve(article));
  let ready = false;
  const vocabulary = createArticleVocabulary(p => ready ? resolve(p) : null, [cold]);
  assert.deepEqual(vocabulary({ ...meta, readingFacets: { forms: ['日', '月'] } }).forms, []);
  assert.deepEqual(vocabulary(article).forms, []);
  ready = true;
  assert.equal(vocabulary(article).allows(11), true);
  const changed = { ...article, text: '別' };
  assert.deepEqual(vocabulary(changed).forms, []);
  assert.equal(vocabulary(changed).allows(11), false);
  assert.throws(() => catalogExclusions(meta, changed, resolve(changed)), /unaligned/);
});
test('authored reading, disputed source and unbound 月 remain intact', () => {
  const { article } = fixture();
  article.rubySource = 'markup';
  article.tokens[2] = { ...token('月'), r: 'がつ', f: [{ t: '月', r: 'がつ' }], rs: 'markup' };
  const before = JSON.stringify(article);
  const view = createArticleVocabulary(resolve)(article);
  assert.equal(view.allows(2), false);
  assert.equal(view.allows(11), true);
  assert.ok(view.forms.includes('月'));
  assert.equal(JSON.stringify(article), before);
});
