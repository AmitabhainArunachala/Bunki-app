/**
 * node --test prototypes/corridor/tools/test-shape-families.mjs
 * Source, package ownership and event contracts. No browser or learner state.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { createShapeIndex, shapeIndexFor } from '../modules/shape-families.mjs';
import { shapeLabelsFor, shapeHeading, shapeSearch } from '../modules/shape-labels.mjs';
import { shapeTails } from '../data/share_alike/shape-tails.mjs';
import { radicalIndexFor, radicalDestination } from '../modules/radical-room.mjs';
import { buildShapeTails, projectTails } from './build-shape-tails.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const sha = text => createHash('sha256').update(text).digest('hex');
const raw = read('data/share_alike/kanji.json');
const data = JSON.parse(raw), { kanji, radicals } = data;
const extra = JSON.parse(read('data/share_alike/reference-extra.json'));
const rows = { joyoOn: new Map(extra.joyoOn), joyoKun: new Map(extra.joyoKun) };
const added = new Map(extra.kanjiRecords.map(([c,,st]) => [c, { st }]));
const driftLine = read('drift-layer.js').split(/\r?\n/).find(s => s.startsWith('const RADKDATA='));
const source = JSON.parse(driftLine.slice('const RADKDATA='.length, -1)).RADK;
const query = createShapeIndex(data, shapeTails);
const glyphs = Object.keys(kanji);
const order = (a,b) => kanji[a].st - kanji[b].st || a.codePointAt(0) - b.codePointAt(0);
const byCount = entries => [...entries].sort((a,b) => a[0] - b[0]);
const sorted = values => [...values].sort();
const members = p => Object.hasOwn(source, p)
  ? Array.from(source[p]).filter(c => Object.hasOwn(kanji, c))
  : glyphs.filter(c => kanji[c].parts.includes(p));
const all = new Map(Object.keys(radicals).map(p => [p, members(p)]));
const inverse = new Map(glyphs.map(c => [c, []]));
for (const [p, chars] of all) for (const c of chars) inverse.get(c).push(p);
const expected = (parts, st = null) => all.get(parts[0])
  .filter(c => (st == null || kanji[c].st === st) && parts.every(p => inverse.get(c).includes(p))).sort(order);

test('edition, regenerated suffix bytes, share-alike ownership and install list', () => {
  assert.equal(sha(raw), '8ce7ad0151a2bf487bda72c384460eca908fc1bdc2a4073042b9e3db7342d2ce');
  assert.equal(sha(JSON.stringify(source)), '1eb5c4d5cefa1b79c02b32e9024b4af55c009ac059cf8a99e76ca6dbc9d19391');
  const manifest = JSON.parse(read('data/manifest.json'));
  const bytes = read('data/share_alike/shape-tails.mjs');
  assert.equal(bytes, buildShapeTails());
  assert(bytes.startsWith('/*! @license'), 'standalone bundling preserves legal comments');
  assert.equal(manifest.caps.radicalKanjiCap, 80);
  assert.deepEqual(manifest.poolFileDigests.share_alike['shape-tails.mjs'],
    { bytes: Buffer.byteLength(bytes), sha256: sha(bytes) });
  for (const credit of ['KanjiVG', 'Ulrich Apel', 'Electronic Dictionary Research and Development Group',
    'RADKFILE/KRADFILE', 'CC BY-SA 3.0', 'CC BY-SA 4.0']) assert(bytes.includes(credit), credit);
  const shell = read('sw.js').split('const SHELL = [')[1]?.split('];')[0];
  for (const file of ['modules/shape-families.mjs', 'data/share_alike/shape-tails.mjs']) {
    assert(shell?.includes("'" + file + "'"), 'cold install missing ' + file);
  }
});

test('every exact family, page prefix, next choice and total-stroke slice', () => {
  let links = 0, missing = 0, blind = 0;
  const lost = new Set();
  assert.equal(Object.keys(source).length, 592);
  assert.equal(all.size, 926);
  assert.equal(glyphs.length, 2582);
  assert.equal(Object.keys(shapeTails).length, 28);
  for (const [p, chars] of all) {
    const preview = radicals[p].kanji;
    assert.deepEqual(preview, chars.slice(0, 80), p);
    assert.equal(chars.length, radicals[p].kanjiCount, p);
    assert.equal(new Set(chars).size, chars.length, p);
    assert.equal(Object.hasOwn(shapeTails, p), chars.length > 80, p);
    if (chars.length > 80) assert.deepEqual([...preview, ...shapeTails[p][0]], chars, p);
    links += chars.length;
    missing += chars.length - preview.length;
    for (const c of chars.slice(80)) lost.add(c);
    const counts = new Map();
    for (const c of chars) counts.set(kanji[c].st, (counts.get(kanji[c].st) || 0) + 1);
    for (const st of [null, ...counts.keys(), 30]) {
      const want = expected([p], st);
      const result = query([p], st);
      assert.deepEqual(result.hits, want, p + ' ' + st);
      assert.deepEqual(byCount(result.counts), byCount(counts), p);
      const choices = new Set([p, ...want.flatMap(c => inverse.get(c))]);
      assert.deepEqual(sorted(result.coPresent), sorted(choices), p);
      if (st && want.length && !preview.some(c => kanji[c].st === st)) blind++;
    }
    // Every reachable second part, in both input orders.
    const options = new Set(chars.flatMap(c => inverse.get(c)));
    for (const q of options) {
      const want = expected([p,q]);
      assert.deepEqual(query([p,q]).hits, want, p + q);
      assert.deepEqual(query([q,p]).hits, want, q + p);
    }
  }
  assert.deepEqual([links, missing, lost.size, blind], [11169, 2581, 1256, 214]);
  assert.equal(JSON.stringify(data), JSON.stringify(JSON.parse(raw)), 'mutated the shared dictionary');
});

test('held-out combinations, impossible totals and distinct writing forms', () => {
  assert.equal(query(['木'], 12).hits.length, 20);
  assert.deepEqual(query(['木','林'], 12).hits, ['森']);
  assert.equal(query(['木'], 8).hits.length, 22);
  assert(!query(['木'], 8).coPresent.has('林'));
  assert.deepEqual(query(['氵','日'], 12).hits, ['温','湯','湿']);
  assert.equal(query(['口','言']).hits.length, 70);
  assert.equal(query(['金','口']).hits.length, 6);
  assert.deepEqual(query(['⻌','木']).hits, ['述','透','速']);
  assert.equal(query(['𠂉'], 12).hits.length, 5);
  assert.equal(query(['父']).hits.length, 7);
  assert(!query(['父']).hits.includes('狡'), 'individual decomposition was substituted');
  assert.deepEqual(query(['木'], 1).hits, []);
  assert.equal(query(['木'], '12'), null);
  assert.equal(query(['木'], 0), null);
  assert.equal(query(['toString']), null);
  assert.equal(query(['木\uFE00']), null);
  assert.equal(query(['林','木'], 12).hits[0], '森');
});

test('a corrupt row cannot return a false zero or poison another row', () => {
  const [suffix, check] = shapeTails.木;
  const other = glyphs.find(c => !all.get('木').includes(c));
  const swapped = [...suffix];
  [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  for (const fault of [null, [suffix, check + 1], [swapped.join(''), check],
    [suffix.replace('森', other), check], [suffix.replace('森', '林'), check],
    [suffix.replace('森', '◆'), check], [suffix.replace('森', ''), check]]) {
    const broken = shapeIndexFor(data, { ...shapeTails, 木: fault });
    assert.equal(broken(['木'], 12), null);
    assert.equal(broken(['林','木']), null);
    assert(broken(['林']).coPresent.has('木'));
    assert.equal(broken(['父']).hits.length, 7);
    assert.equal(broken(['言','口']).hits.length, 70);
  }
  assert.equal(shapeIndexFor(data, shapeTails)(['木'], 12).hits.length, 20);
  const stale = { ...data, radicals: { ...radicals, 木: { ...radicals.木, kanji: [...radicals.木.kanji].reverse() } } };
  assert.equal(shapeIndexFor(stale, shapeTails)(['木']), null);
  assert.throws(() => projectTails(stale, source), { code: 'ERR_ASSERTION' });
  assert.throws(() => projectTails(data, { ...source, 木: source.木.replace('森','') }), { code: 'ERR_ASSERTION' });
  assert.throws(() => projectTails({ ...data, pool: 'original' }, source), { code: 'ERR_ASSERTION' });
  // Even a valid-length, self-consistent malicious replacement is refused
  // by the independent source oracle, without trusting the quick check.
  const edited = { ...source, 木: source.木.replace('森', other) };
  const poisoned = createShapeIndex(data, projectTails(data, edited));
  assert.throws(() => assert.deepEqual(poisoned(['木']).hits, expected(['木'])), { code: 'ERR_ASSERTION' });
});

test('a future long fallback gets a suffix without hand-picking family names', () => {
  const tiny = { pool: data.pool, sources: data.sources, kanji: {}, radicals: {} };
  const chars = glyphs.slice(0, 81);
  for (const c of chars) tiny.kanji[c] = { c, st: 6, parts: ['𠂉'] };
  tiny.radicals['𠂉'] = { c: '𠂉', kanji: chars.slice(0,80), kanjiCount: 81 };
  const tail = projectTails(tiny, {});
  assert.equal(tail['𠂉'][0], chars[80]);
  assert.equal(createShapeIndex(tiny, tail)(['𠂉'], 6).hits.length, 81);
});

// Lift the actual renderers as in test-visual-handover-fixes.mjs. The small
// fixture exercises callbacks and identity only. Geometry needs a browser.
const ast = ts.createSourceFile('shape.js', read('corridor.js') + '\n' + read('modules/worlds.mjs'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
assert.equal(ast.parseDiagnostics.length, 0);
const declarations = ['kdxGridShown','kdxPartHits','renderKdxGrid','renderKdxParts',
  'renderKdxShapeGrid','kdxPartGrid','chipsFor','renderRadicalNode'].map(name => {
  const found = ast.statements.filter(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.equal(found.length, 1, name);
  return found[0].getText(ast);
}).join('\n');
const radInfo = JSON.parse(read('data/share_alike/radicals214.json'));
const walk = element => [element, ...element.children.flatMap(walk)];
const ui = (kdx, { tails = shapeTails, table = rows, live = false, english = true, load = async () => null } = {}) => {
  const hops = [];
  const S = { view:'search', navigationReturns:[], kdx, stack:[], taken:[{ t:'kanji', id:'湯' }] };
  const D = { kanji, radicals, radInfo, kanken:{} };
  class Element {
    constructor(tag, cls = '', text = '') {
      this.tag = tag; this.className = cls; this.children = []; this.dataset = {};
      this.handlers = {}; this.attributes = {}; this.text = text; this.parent = null;
    }
    set textContent(value) { this.replaceChildren(); this.text = value; }
    get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
    get isConnected() { return this === root || !!this.parent?.isConnected; }
    append(...values) { for (const v of values) { v.parent = this; this.children.push(v); } }
    replaceChildren(...values) {
      for (const c of this.children) c.parent = null;
      this.children = []; this.text = ''; this.append(...values);
    }
    beside(offset, item) {
      this.parent.children.splice(this.parent.children.indexOf(this) + offset, 0, item);
      item.parent = this.parent;
    }
    before(item) { this.beside(0,item); }
    after(item) { this.beside(1,item); }
    remove() { this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; }
    setAttribute(k,v) { this.attributes[k] = String(v); }
    removeAttribute(k) { delete this.attributes[k]; }
    hasAttribute(k) { return Object.hasOwn(this.attributes, k); }
    addEventListener(k,handler) { this.handlers[k] = handler; }
    click(detail = 0) { assert(!this.disabled); return this.handlers.click({ detail }); }
    focus() { document.activeElement = this; }
    scrollIntoView(options) { this.scrollRequest = options; }
  }
  const root = new Element('main');
  const find = predicate => walk(root).find(predicate);
  const id = name => find(el => el.id === name);
  const field = (name, value) => find(el => el.dataset[name] === value);
  const cls = name => find(el => el.className.split(' ').includes(name));
  const hit = c => field('kdxHit', c);
  const chars = () => walk(root).map(el => el.dataset.kdxHit).filter(Boolean);
  const document = {
    getElementById:id, activeElement:null,
    querySelector: () => cls('kdx-chosen')?.children[0] || id('kdx-partfilter'),
  };
  function render() { root.replaceChildren(); ctx.renderKdxParts(root); }
  const ctx = vm.createContext({
    S, D, document, window: { scrollTo() {} }, render, shapeIndexFor, shapeTails:tails,
    shapeLabelsFor, shapeHeading, shapeSearch, kdxLevelsUnder: () => {},
    tx: (ja,en) => english ? en : ja,
    withEn: (node, en) => { if (english) node.textContent = en; return node; },
    el: (...args) => new Element(...args), kdxGlyphName: (c,r) => [c,r].filter(Boolean).join(' '),
    kanjiFamilyLiveVisit: () => live, kanjiReferenceRows: () => table,
    kanjiFinderUniverse: () => [...glyphs,...added.keys()], kanjiReference: c => added.get(c),
    loadReferenceExtra: async () => { table = await load(); return table; },
    radicalIndexFor, radicalDestination, renderStudyFold() {},
    go: (node, opts) => hops.push({ node, invoker:opts?.invoker }),
    keepNavigationReturn: (destination, invoker) => {
      S.navigationReturns.push({ destination, invoker, stack:S.stack, kdx:S.kdx });
      S.stack = [];
    },
  });
  vm.runInContext(declarations, ctx);
  render();
  return { root, id, field, cls, hit, chars, document, render, S, hops,
    sheet: node => { S.stack = [node]; root.replaceChildren(); ctx.renderRadicalNode(root, node); } };
};

test('the rendered finder enables the exact next part, clears both constraints and keeps keyboard identity', () => {
  const app = ui({ parts:['木'] });
  const selector = app.id('kdx-shape-strokes');
  assert.equal(app.chars().length, 160);
  assert.equal(selector.children.find(item => item.value === '12').textContent, '12 strokes · 20');
  selector.value = '12';
  selector.handlers.change();
  assert.equal(app.S.kdx.st, 12);
  assert.equal(app.chars().length, 20);
  assert.equal(app.document.activeElement, app.field('kdxRemoveSt', '12'));
  const filter = app.id('kdx-partfilter');
  filter.value = '林'; filter.handlers.input();
  app.field('kdxPart','林').click();
  assert.equal(app.document.activeElement, app.field('kdxPart','林'));
  assert.equal(app.document.activeElement.scrollRequest.block, 'nearest');
  assert.deepEqual(app.chars(), ['森']);
  assert.equal(app.field('kdxPart','林').attributes['aria-pressed'], 'true');
  assert.equal(app.id('kdx-partfilter').value, '林');
  app.hit('森').click();
  assert.equal(app.hops[0].invoker, app.hit('森'));
  assert.equal(app.hops[0].node.id, '森');
  app.field('kdxRemoveSt','12').click();
  assert.equal(app.S.kdx.st, null);
  assert.deepEqual([...app.S.kdx.parts], ['木','林']);
  app.cls('kdx-clear').click();
  assert.equal(app.S.kdx.parts.length, 0);
  assert.equal(app.id('kdx-partfilter').value, '');
  assert.equal(app.cls('kdx-chosen'), undefined);
  app.id('kdx-all-parts').click();
  assert.equal(walk(app.root).filter(el => el.dataset.kdxPart != null).length, all.size);
  app.id('kdx-all-parts').click();
  assert(walk(app.root).filter(el => el.dataset.kdxPart != null).length < all.size);
  const mismatch = ui({ parts:['木'], st:8, partq:'林' });
  assert.equal(mismatch.field('kdxPart','林').disabled, true);
  assert(ui({ parts:[], st:5 }).chars().includes('𠮟'));
  const official = ui({ parts:[], st:10 });
  if (official.cls('kdx-more')) official.cls('kdx-more').click();
  assert(official.chars().includes('剝'));
});

test('readings are a reversible view of the full intersection, with exact saved glyphs only', async () => {
  const app = ui({ parts:['氵','日'], st:12 });
  const toggle = app.id('kdx-shape-readings');
  assert.deepEqual(app.chars(), ['温','湯','湿']);
  assert.equal(app.cls('shape-on'), undefined);
  await toggle.click();
  assert.equal(toggle.attributes['aria-pressed'], 'true');
  assert.deepEqual(app.chars(), ['温','湯','湿']);
  const on = c => walk(app.hit(c)).find(el => el.className === 'shape-on')?.textContent;
  assert.deepEqual(app.chars().map(on), ['オン','トウ','シツ']);
  assert.equal(app.hit('湯').dataset.shapeSaved, 'true');
  assert.equal(app.hit('温').dataset.shapeSaved, undefined);
  const invoker = app.hit('湿');
  assert.match(invoker.attributes['aria-label'], /シツ/);
  assert.doesNotMatch(invoker.attributes['aria-label'], /シュウ/);
  invoker.click();
  assert.equal(app.hops[0].invoker, invoker);
  const targetId = invoker.id;
  app.render();
  assert.equal(app.hit('湿').id, targetId);
  assert.equal(app.id('kdx-shape-readings').attributes['aria-pressed'], 'true');
  await app.id('kdx-shape-readings').click();
  assert.equal(app.cls('shape-on'), undefined);
  assert.deepEqual(app.chars(), ['温','湯','湿']);
  assert.deepEqual(app.S.taken, [{ t:'kanji', id:'湯' }]);
  const second = ui({ parts:['口','言'], st:13 }, { english:false });
  await second.id('kdx-shape-readings').click();
  assert.equal(second.hit('試').textContent, '試シこころみる・ためす');
  assert.equal(second.hit('詩').textContent, '詩シ');
  assert.equal(ui({ parts:['木'] }, { live:true }).id('kdx-shape-readings'), undefined);
});

test('a reading failure, retry or late reply never changes membership or a subsequent query', async () => {
  let tries = 0;
  const app = ui({ parts:['木'] }, { table:null, load:async () => ++tries > 1 ? rows : null });
  app.cls('kdx-more').click();
  const before = app.chars();
  assert.equal(before.length, 200);
  assert.equal(app.document.activeElement, app.hit(before[160]));
  await app.id('kdx-shape-readings').click();
  assert.match(app.root.textContent, /Readings unavailable/);
  assert.deepEqual(app.chars(), before);
  await app.id('kdx-shape-readings').click();
  assert.equal(app.id('kdx-shape-readings').attributes['aria-pressed'], 'true');
  assert.deepEqual(app.chars(), before);
  let done;
  const late = ui({ parts:['木'] }, { table:null, load:() => new Promise(resolve => { done = resolve; }) });
  const old = late.id('kdx-shape-readings').click();
  late.S.kdx = { parts:['父'] };
  late.render();
  done(rows); await old;
  assert.equal(late.cls('shape-on'), undefined);
  assert.deepEqual(late.chars(), expected(['父']));
  const broken = ui({ parts:['木'], st:12 }, { tails:{} });
  assert(broken.field('kdxParts', 'unavailable'));
  assert.equal(broken.field('kdxCount','0'), undefined);
});

test('a component page preserves the preview and has a distinct route into each clipped family', () => {
  const prior = { parts:['月'], st:8, partq:'月' };
  const app = ui(prior);
  for (const [part, row] of Object.entries(radicals)) {
    app.sheet({ t:'radical', id:part, from:'source' });
    assert.equal(!!app.field('shapeFamily', part), row.kanjiCount > 80, part);
  }
  app.sheet({ t:'radical', id:'木', from:'source' });
  assert(app.field('classicalRadical','75'));
  assert.match(app.root.textContent, /showing 80 of 200/);
  const door = app.field('shapeFamily','木');
  door.click();
  assert.equal(app.S.view, 'kanjidex');
  assert.deepEqual(app.chars(), expected(['木']));
  assert.equal(app.S.navigationReturns[0].invoker, door);
  assert.equal(app.S.navigationReturns[0].kdx, prior);
  assert.deepEqual(prior, { parts:['月'], st:8, partq:'月' });
  const last = app.hit('鬱');
  last.click();
  assert.equal(app.hops[0].node.id, '鬱');
  assert.equal(app.hops[0].node.from, 'source');
  assert.equal(app.hops[0].invoker, last);
});

test('one typed match shows its usable name and the right kind of count in either UI language', async () => {
  for (const english of [true, false]) {
    const app = ui({parts:['氵','日'],st:12,partq:'氵'}, {english});
    const part = app.field('kdxPart','氵');
    assert.equal(part.attributes['aria-pressed'], 'true');
    assert.equal(part.attributes['aria-label'], '氵 さんずい');
    assert.equal(app.cls('kdx-part-caption').textContent, 'さんずい');
    assert.equal(app.id(part.attributes['aria-describedby']).textContent,
      english ? 'This form · 3 strokes' : 'この形で3画');
    assert.equal(app.field('kdxRemoveSt','12').textContent, english ? '12 total ×' : '総12画 ×');
    await app.id('kdx-shape-readings').click();
    const input = app.id('kdx-partfilter');
    const set = value => { input.value = value; input.handlers.input(); };
    for (const q of ['サンズイ','water','３画','3 strokes']) {
      set(q);
      assert.equal(app.field('kdxPart','氵').attributes['aria-pressed'], 'true', q);
      assert.deepEqual(app.chars(), ['温','湯','湿']);
      assert.equal(app.id('kdx-shape-readings').attributes['aria-pressed'], 'true');
      assert.equal(app.S.kdx.st, 12);
    }
    set('林');
    assert.equal(app.field('kdxPart','林').disabled, true);
    assert.equal(app.cls('kdx-sthead').textContent, english ? 'Character entry · 8 strokes' : '単字の索引 · 8画');
    assert.equal(app.cls('kdx-part-caption').textContent, 'はやし');
    set('辶');
    assert.equal(app.cls('kdx-sthead').textContent, english ? 'Part index · 3 strokes' : '部品索引 · 3画');
    assert.equal(app.cls('kdx-part-entry').textContent, english ? 'Character entry · 4 strokes' : '単字の索引 · 4画');
    set('4画');
    const viaEntry = app.field('kdxPart','辶');
    assert.equal(app.id(viaEntry.attributes['aria-describedby']).textContent,
      english ? 'Character entry · 4 strokes' : '単字の索引 · 4画');
    assert.equal(walk(app.root).filter(n => n.dataset.kdxPart === '辶').length, 1);
    assert.equal(app.field('kdxPart','氵'), undefined);
    set('㑒');
    assert.equal(app.cls('kdx-sthead').textContent, english ? 'By shape' : '形で探す');
    assert(app.field('kdxPart','㑒'));
    set('𠂉');
    assert(app.field('kdxPart','𠂉'));
    set('');
    assert.equal(app.S.kdx.partq, '');
    assert.deepEqual(app.chars(), ['温','湯','湿']);
  }
});

test('all part pages avoid missing-name notices and unsupported position claims', () => {
  const app = ui({parts:[]});
  for (const p of Object.keys(radicals)) {
    app.sheet({t:'radical',id:p});
    assert.doesNotMatch(app.root.textContent, /uncounted|an unnamed part|no name in|画数のない部品|名称のない部品/i, p);
  }
  app.sheet({t:'radical',id:'氵'});
  assert.equal(app.cls('hero-mean').textContent,'さんずい');
  assert.equal(app.cls('shape-count').textContent,'This form · 3 strokes');
  app.sheet({t:'radical',id:'灬'});
  assert.equal(app.cls('hero-mean').textContent,'れっか');
  assert.doesNotMatch(app.root.textContent, /ひへん|· left/);
  app.sheet({t:'radical',id:'林'});
  assert.equal(app.cls('hero-mean').textContent,'はやし');
  assert.equal(app.cls('shape-count').textContent,'Character entry · 8 strokes');
  app.sheet({t:'radical',id:'㑒'});
  assert.equal(app.cls('shape-count'), undefined);
  app.sheet({t:'radical',id:'阝'});
  assert(app.field('classicalRadical','163'));
  assert(app.field('classicalRadical','170'));
});
