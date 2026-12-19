/**
 * node --test prototypes/corridor/tools/test-shape-labels.mjs
 * Edition parity, alternate sources, exact form identity and real adapters.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { shapeHeadwordStrokes } from '../data/share_alike/shape-tails.mjs';
import { createShapeLabels, shapeLabelsFor, shapeHeading, shapeSearch } from '../modules/shape-labels.mjs';
import { projectHeadwords } from './build-shape-tails.mjs';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sha = text => createHash('sha256').update(text).digest('hex');
const D = JSON.parse(source('data/share_alike/kanji.json'));
D.radInfo = JSON.parse(source('data/share_alike/radicals214.json'));
const raw = source('data/share_alike/kanji-indexes.json');
const dictionary = JSON.parse(raw);
const labels = shapeLabelsFor(D);
const values = [...labels.values()];
const en = (_,value) => value;
const ja = value => value;
const find = q => [...shapeSearch(labels, q).keys()];

test('all exact families retain a filing route and the supplemental primary facts are complete', () => {
  assert.equal(sha(raw), 'ccb9e322a7a3fd09bd5356ab045c24bb45bcf9eb620a5824af36d6002b46df7c');
  assert.equal(labels.size, 926);
  assert(Object.isFrozen(shapeHeadwordStrokes));
  const wanted = {};
  for (const [c, r] of Object.entries(D.radicals)) {
    const label = labels.get(c);
    assert.equal(r.c, label.c);
    const own = D.kanji[c]?.st, head = dictionary.entries[c];
    if (head) assert.equal(head.character_form, c);
    const primary = head?.strokeCounts[0];
    if (primary && primary !== own) wanted[c] = primary;
    assert.equal(label.entry, primary ?? own ?? null, c);
    if (r.st) assert.deepEqual([label.kind,label.st], ['index',r.st], c);
    assert.equal(label.st == null, label.kind === 'shape', c);
    assert.equal(label.ticks, label.kind === 'form' ? label.st : 0, c);
    // The search token selects the exact chip, including low-frequency,
    // astral and compatibility forms. It never expands its family.
    assert.deepEqual(find(c), [c], c);
  }
  assert.equal(Object.keys(wanted).length, 49);
  assert.deepEqual(shapeHeadwordStrokes, wanted);
  assert.deepEqual({ ...projectHeadwords(D, dictionary) }, wanted);
  assert.deepEqual(['index','form','entry','shape'].map(k => values.filter(v => v.kind === k).length), [215,16,661,34]);
  const installed = source('sw.js').split('const SHELL = [')[1].split('];')[0];
  assert(installed.includes("'modules/shape-labels.mjs'"));
});

test('radical table, shape, headword and index conflicts are not flattened', () => {
  for (const [c, kind, st, entry, wheel] of [
    ['氵','form',3,3,3], ['亻','form',2,2,2], ['⺗','form',4,null,null],
    ['林','entry',8,8,8], ['舛','index',6,6,6], ['牙','index',4,5,4],
    ['臣','index',6,7,6], ['隺','entry',10,10,null], ['辶','index',3,4,3],
    ['⻌','index',3,null,3], ['艹','index',3,6,3], ['耂','form',4,6,4],
    ['覀','index',6,7,6], ['䒑','index',3,6,3], ['𠂉','index',2,null,2],
    ['㑒','shape',null,null,null],
  ]) {
    const p = labels.get(c);
    assert.deepEqual([p.kind,p.st,p.entry,p.wheel], [kind,st,entry,wheel], c);
  }
  assert.equal(D.kanji.舛.st, 7);
  assert.equal(D.kanji.隺.st, 11);
  assert.equal(labels.get('阝').ambiguous, true);
  assert.equal(labels.get('灬').name, 'れっか');
  assert.equal(labels.get('水').name, 'みず');
  assert.equal(shapeHeading(en,'index',1), 'Part index · 1 stroke');
  assert.equal(shapeHeading(ja,'entry',8), '単字の索引 · 8画');
  assert.equal(shapeHeading(en,'shape',null), 'By shape');
});

test('Japanese, English and numeric queries are only ways to find a part', () => {
  for (const q of ['さんずい','サンズイ','WATER','３画','3','3 strokes']) assert(find(q).includes('氵'), q);
  for (const q of ['はやし','ハヤシ','Grove','８','8画']) assert(find(q).includes('林'), q);
  assert(find('ちち').includes('父'));
  assert(find('きへん').includes('木'));
  assert(find('ごんべん').includes('言'));
  assert(find('くちへん').includes('口'));
  assert(find('にんべん').includes('亻'));
  assert(!find('にんべん').includes('人'));
  assert(!find('さんずい').includes('水'));
  assert(find('person').includes('亻'));
  assert(find('おおざと').includes('阝'));
  assert(find('こざとへん').includes('阝'));
  assert(!find('ひへん').includes('灬'));
  assert(!find('4').includes('氵'));
  assert(find('3').includes('辶') && find('4').includes('辶'));
  assert.equal(shapeSearch(labels,'4画').get('辶').kind, 'entry');
  assert.equal(shapeSearch(labels,'4画').get('辶').ticks, 0);
  assert.equal(labels.get('辶').st, 3);
  assert.equal(find('8').filter(c => c === '林').length, 1);
  assert(!find('12').includes('林'));
  for (const q of ['__proto__','0','8x','８画字','氵\uFE00','林林','\ud800','']) assert.deepEqual(find(q), []);
});

test('malformed, shifted, borrowed and disagreeing evidence never becomes visual proof', () => {
  const tiny = { radicals:{ 林:{ c:'林' } }, kanji:{} };
  const mock = { pool:'share_alike', licence:'CC BY-SA 4.0', schemaVersion:1, counts:{entries:1} };
  const primary = row => projectHeadwords(tiny, { ...mock,entries:{林:row} });
  for (const bad of [{character_form:'森',strokeCounts:[8]}, {character_form:'林',strokeCounts:[0,8]},
    {character_form:'林',strokeCounts:['8']}, {character_form:'林',strokeCounts:[]}]) {
    assert.throws(() => primary(bad), { code:'ERR_ASSERTION' });
  }
  assert.equal(primary({ character_form:'林',strokeCounts:[8,9] }).林, 8);
  const poisoned = { radicals:{ 氵:{ c:'氵',st:'3' },木:{c:'林',st:4} },
    kanji:{ 氵:{c:'水',st:4,m:'Water'},水:{c:'水',st:4} } };
  const none = { forms:[],headwords:Object.create({氵:4}),slots:{} };
  const only = createShapeLabels(poisoned, none);
  assert.equal(only.get('氵').kind, 'shape');
  assert(!only.has('木'));
  const form = { form:'氵',radicalGlyph:'水',name:'さんずい',visualStrokes:3,alternateVisualStrokes:[] };
  for (const forms of [[form,{...form,visualStrokes:4}], [{...form,alternateVisualStrokes:[4]}]]) {
    const result = createShapeLabels(poisoned, {...none,forms}).get('氵');
    assert.equal(result.kind, 'shape');
    assert.equal(result.ticks, 0);
  }
  assert.equal(shapeLabelsFor(D), labels);
  const next = { ...D, kanji:{ ...D.kanji,林:{...D.kanji.林,st:13} } };
  assert.equal(shapeLabelsFor(next).get('林').st, 13);
  assert.equal(shapeLabelsFor(D).get('林').st, 8);
});

function lift(file, names) {
  const ast = ts.createSourceFile(file, source(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(ast.parseDiagnostics.length, 0);
  const found = [];
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && names.includes(node.name?.text)) found.push(node.getText(ast));
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(found.length, names.length);
  return found.join('\n');
}

test('SKIP wheel keeps every old slot and never presents a family as a known side', () => {
  let mounted;
  const ctx = vm.createContext({
    D, shapeLabelsFor, window:{ BunkiSkipUI:{ mount:(_,o) => { mounted = o; } } },
    skipState:() => ({}), bi:() => true, el:() => ({}),
  });
  vm.runInContext(lift('corridor.js',['renderSkipLookup']), ctx);
  ctx.renderSkipLookup({ append(){} });
  const before = Object.keys(D.radicals).map(c => [c, mounted.partInfo(c)?.st]).filter(([,n]) => n);
  assert.equal(before.length, 274);
  assert.equal(sha(JSON.stringify(before)), 'f28f23fa6204975455b51aa4b78b1960666ed5e8be31b817c2c97364bd555442');
  const session = {parts:[1,3,9]};
  const wheel = vm.createContext({ session,withParts:true,partsOf:mounted.partsOf,partInfo:mounted.partInfo,
    text:(j,e,b) => b ? e : j, any:() => 'Any', bi:true });
  vm.runInContext(lift('skip-ui.js',['partOptions','partLabel']),wheel);
  const hits = ['温','湯','湿'].map(literal => ({literal}));
  const options = wheel.partOptions(hits);
  const water = options.find(o => o.value === '氵');
  assert.equal(water.sub, '3');
  assert.match(water.aria, /^氵 さんずい · part index 3 strokes/);
  assert(!options.some(o => o.value === '水'));
  for (const type of [1,2,3]) {
    session.parts[0]=type;
    wheel.bi=true;
    assert.equal(wheel.partLabel(), 'Parts · 3 strokes');
    wheel.bi=false;
    assert.equal(wheel.partLabel(), '部品索引 · 3画');
  }
  session.parts[0]=4;
  assert.equal(wheel.partOptions(hits).length, 1);
});

test('Word Web marks do not turn bare index slots into visible stroke ticks or pick a side of 阝', () => {
  const radByGlyph = {};
  for (const rad of Object.values(D.radInfo)) {
    radByGlyph[rad.c] = rad;
    if (rad.var) radByGlyph[rad.var] = rad;
  }
  const ctx = vm.createContext({
    D:{...D,radByGlyph}, shapeLabelsFor, shapeHeading, wwTrail:() => [], wwSpread:() => [],
    wwPartMembers:() => new Set(), partGloss:() => '', kankenGradeLabel:x => x, bi:() => true, tx:en,
  });
  vm.runInContext(lift('modules/worlds.mjs',['wwModel','wwPartName','wwPartCap']), ctx);
  const model = key => ctx.wwModel({type:'part',key},{kanji:new Set()});
  assert.equal(model('氵').centre.strokes, 3);
  assert.equal(model('水').centre.reading, 'みず');
  assert.equal(model('灬').centre.reading, 'れっか');
  for (const p of ['林','舛','辶','⻌','艹','㑒']) assert.equal(model(p).centre.strokes, 0, p);
  assert(model('林').marks.some(([a,b]) => a === 'Entry' && b === '8 strokes'));
  assert(!model('阝').marks.some(([title]) => title === 'Radical no.'));
  assert(model('阝').marks.some(([,name]) => name.includes('おおざと') && name.includes('こざとへん')));
});

test('the optional labels reuse exact names without adding a position to an ambiguous part', () => {
  const radByGlyph = {};
  for (const rad of Object.values(D.radInfo)) {
    radByGlyph[rad.c] = rad;
    if (rad.var) radByGlyph[rad.var] = rad;
  }
  const state = {taken:[]};
  const ctx = vm.createContext({
    D:{...D,radByGlyph}, S:state, shapeLabelsFor, tx:en, bi:() => false,
    mainParts:() => ['氵','阝'],
    el:(tag,cls,text='') => ({
      tag, cls, dataset:{}, text, children:[],
      append(...children) { this.children.push(...children); },
      setAttribute() {}, addEventListener() {},
    }),
  });
  const before = JSON.stringify(state);
  for (const [file,name] of [['drift','todayRadicalName'],['word-entry','miniKanjiWeb'],
    ['worlds','componentLabel'],['study-host','reviewBack']]) {
    vm.runInContext(lift('modules/' + file + '.mjs',[name]),ctx);
  }
  assert.equal(ctx.todayRadicalName('氵'), 'さんずい');
  assert.equal(ctx.todayRadicalName('灬'), 'れっか');
  assert.equal(ctx.todayRadicalName('水'), '');
  assert.equal(ctx.todayRadicalName('阝'), '');
  assert.equal(ctx.todayRadicalName('言'), 'ごんべん');
  const walk = root => [root,...root.children.flatMap(walk)];
  const slip = ctx.miniKanjiWeb('温',null);
  assert.deepEqual(walk(slip).filter(n => n.cls === 'mini-kanji-part-name').map(n => n.text), ['さんずい']);
  assert.equal(ctx.componentLabel('氵'), 'さんずい');
  assert.equal(ctx.componentLabel('林'), 'component — used in 11 kanji');
  const back = c => ctx.reviewBack({t:'radical',id:c}).senses[0];
  assert.equal(back('氵'),'さんずい');
  assert.equal(back('㑒'),'Shape in 5 kanji');
  ctx.tx = ja;
  assert.equal(back('林'),'この形を含む字は11字');
  assert.equal(JSON.stringify(state), before);
});
