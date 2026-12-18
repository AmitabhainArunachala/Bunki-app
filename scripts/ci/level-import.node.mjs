// Exercise the real exam room with inert file tokens and delayed results.
// No device storage, imported content, network or assessment writes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAssessmentView} from '../../prototypes/corridor/assessment-view.mjs';
import {createLearningLevel} from '../../prototypes/corridor/modules/learning-level.mjs';

const publicCatalog = JSON.parse(readFileSync(new URL('../../prototypes/corridor/data/assessment/catalog.json',import.meta.url),'utf8'));
const settle = () => new Promise(resolve => setImmediate(resolve));
function element(name) {
  const events = {}, attrs = {};
  return {
    name, dataset:{}, children:[], classList:{add(){}}, style:{setProperty(){}},
    get firstChild() { return this.children[0]; },
    append(...nodes) { for (const n of nodes) if (typeof n === 'object') { n.parent = this; this.children.push(n); } },
    prepend(n) { n.parent = this; this.children.unshift(n); },
    replaceWith(n) { n.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this),1,n); },
    setAttribute(k,v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    addEventListener(k,fn) { events[k] = fn; },
    fire(k) { return events[k]({ currentTarget:this }); },
    click() { return this.fire('click'); },
    focus() { document.activeElement = this; },
    all() { return [this,...this.children.flatMap(n => n.all())]; },
    querySelectorAll(s) { return this.all().filter(n => n.name === s); },
  };
}

async function room(t, code = 'N2') {
  const old = globalThis.document;
  t.after(() => { if (old === undefined) Reflect.deleteProperty(globalThis,'document'); else globalThis.document = old; });
  const rail = createLearningLevel(null);
  rail.choose(code);
  const remembered = [];
  let live = true, active = null, root, redraws = 0, imports = 0, rows = [];
  const find = id => root.all().find(n => n.id === id);
  const tagged = key => root.all().filter(n => n.dataset[key] !== undefined);
  const card = value => tagged('examLevel').find(n => n.dataset.examLevel === value);
  globalThis.document = {
    createElement:element, createDocumentFragment:() => element('fragment'), createTextNode:() => element('text'),
    querySelector:s => card(s.match(/"([^"]+)"/u)?.[1]),
  };
  let finish;
  const delayed = new Promise(resolve => { finish = resolve; });
  function render() {
    redraws++;
    if (active || !live) return;
    if (root) for (const n of root.all()) n.isConnected = false;
    root = element('main');
    view.render(root);
  }
  const view = createAssessmentView({
    render, english:() => true, initialLevel:() => rail.value, learningLevel:() => rail.value,
    rememberLevel:value => { remembered.push(value); rail.choose(value); },
    catalog:async() => ({ ...publicCatalog, entries:[...publicCatalog.entries,...rows] }),
    importPrivatePack:files => { assert.equal(files.length,1); imports++; return delayed; },
    selection:() => active, olderSets:() => ({state:'ready',sets:[]}),
    owned:() => live, notice:() => null, pending:() => false, library:() => ({attempts:[],forms:[]}),
  });
  render();
  await settle();
  return {
    view, rail, card, tagged, find, render, remembered,
    draws:() => redraws, imports:() => imports,
    revoke:() => { live = false; },
    start:() => { active = { attempt:{status:'in-progress'} }; },
    begin() {
      const input = find('exam-official-file');
      input.files = [Object.freeze({})];
      return input.fire('change');
    },
    finish(value) {
      if (!value) return finish({ok:false,code:'private-pack-format'});
      const entry = {id:'synthetic-'+value, sourceClass:'official-private', level:value,
        titleEn:'Practice '+value, questionCount:1, durationMinutes:12, packId:'mock-'+value,
        review:{label:'Synthetic'}, availability:{ready:true}};
      rows = [entry];
      finish({ok:true,entry});
    },
    check(value) {
      assert.equal(rail.value,value);
      assert.deepEqual(tagged('examLevel').filter(n => n.getAttribute('aria-pressed') === 'true').map(n => n.dataset.examLevel),[value]);
      assert.equal(tagged('examOfficial')[0].dataset.examOfficial,value);
      assert.ok(find('exam-legacy').textContent.includes(value));
      const shown = tagged('examForm');
      assert.ok(shown.length);
      for (const n of shown) assert.equal([...publicCatalog.entries,...rows].find(e => e.id === n.dataset.examForm).level,value);
    },
  };
}

test('delayed paper import keeps the newer choice and offers a deliberate jump',async t => {
  const r = await room(t);
  const done = r.begin();
  r.card('N5').click();
  r.check('N5');
  r.finish('N1'); await done; await settle();
  r.check('N5');
  assert.deepEqual(r.remembered,['N5']);
  assert.equal(r.tagged('officialForm').length,0);
  const button = r.find('exam-show-import');
  assert.ok(button.textContent.includes('N1'));
  button.focus(); button.click();
  r.check('N1');
  assert.deepEqual(r.remembered,['N5','N1']);
  assert.equal(document.activeElement,r.card('N1'));
  assert.equal(r.tagged('officialForm')[0].dataset.officialForm,'synthetic-N1');
  assert.equal(r.find('exam-show-import'),undefined);
  r.card('N2').click();
  button.click();
  r.check('N2');
});

test('same-level import presents the paper without writing the rail',async t => {
  const r = await room(t,'N1');
  const done = r.begin();
  r.finish('N1'); await done; await settle();
  r.check('N1');
  assert.equal(r.tagged('officialForm')[0].dataset.officialForm,'synthetic-N1');
  assert.equal(r.find('exam-show-import'),undefined);
  assert.deepEqual(r.remembered,[]);
});

test('storage refresh and rejected imports keep the visible level',async t => {
  const r = await room(t);
  const done = r.begin();
  r.rail.choose('N3'); r.render();
  r.finish(null); await done; await settle();
  r.check('N3');
  assert.equal(r.find('exam-show-import'),undefined);
  assert.equal(r.tagged('officialForm').length,0);
  assert.deepEqual(r.remembered,[]);
});

for (const edge of ['question','confirmation','disposed','revoked']) {
  test('late import cannot repaint a '+edge+' visit',async t => {
    const r = await room(t);
    const done = r.begin();
    if (edge === 'question') r.start();
    if (edge === 'confirmation') r.tagged('examStart')[0].click();
    if (edge === 'disposed') r.view.dispose();
    if (edge === 'revoked') r.revoke();
    const old = r.draws(), title = r.find('exam-confirm-title');
    r.finish('N1'); await done; await settle();
    assert.equal(r.draws(),old);
    assert.deepEqual(r.remembered,[]);
    if (edge === 'confirmation') {
      assert.ok(title);
      assert.equal(r.find('exam-confirm-title'),title);
      r.find('exam-confirm-back').click(); await settle();
      r.check('N2');
      assert.ok(r.find('exam-show-import'));
    }
  });
}
