import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarSlots, calendarView, calendarPress, calendarMember } from '../modules/calendar-display.mjs';
import { resolveCalendarReadings } from '../modules/calendar-readings.mjs';
const tokens = ['2009', '年', '12', '月', '付'].map(s => ({ s, b: s, f: [{t:s}], c: true }));
const raw = JSON.stringify(tokens);
const plan = resolveCalendarReadings(tokens);
const kana = 'にせんきゅうねんじゅうにがつづけ';
function make(tag, cls, text) {
  return {
    tag, cls, text, children: [], dataset: {}, classList: { toggle() {} },
    append(child) { this.children.push(child); child.parent = this; },
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); },
  };
}
function mount(params = {}, options = {}, source = plan) {
  const view = calendarView(calendarSlots(source, tokens, params), { make, ...options });
  const members = tokens.map(t => make('span', 'tok', t.s));
  const out = members.map((n, i) => view.put(i, n, n)).filter(Boolean);
  return { members, out };
}
test('one attached reading only on request, same five nodes and no token mutation', () => {
  const { members, out } = mount();
  assert.equal(out.length, 1);
  const root = out[0];
  const same = () => members.every((m, i) => root.children[0].children[i] === m);
  assert.ok(same());
  assert.equal(root.children.length, 1);
  const action = calendarPress(members[3]);
  action.reveal();
  assert.equal(root.children.length, 2);
  assert.equal(root.children[1].children[0].textContent, kana);
  assert.equal(calendarPress(members[1]).readingVisible(), true);
  calendarPress(members[1]).reveal();
  assert.equal(root.children.length, 2);
  action.clearReveal();
  assert.ok(same());
  assert.equal(root.children.length, 1);
  assert.equal(JSON.stringify(tokens), raw);
  assert.equal(mount({}, {always:true}).out[0].children.length, 2);
});
test('reader repaint follows the actual occurrence, no hidden annotation after clear', () => {
  let current = null;
  const paint = new Map();
  const { members, out } = mount({}, {
    reader: true, isRevealed: i => i === current,
    reveal(i) { current = i; paint.get(i)(); },
    clear() { const old = current; current = null; paint.get(old)(); },
    register: (i, fn) => paint.set(i, fn),
  });
  const door = calendarPress(members[4]);
  door.reveal();
  assert.equal(current, 4);
  assert.equal(out[0].children[1].children[0].textContent, kana);
  door.clearReveal();
  assert.equal(out[0].children.length, 1);
});
test('guard and any sealed member suppress all reading routes, including Always', () => {
  for (const params of [{guard:true}, {sealed: (_t,i) => i === 2}, {annotations:new Set([5])}]) {
    const { members, out } = mount(params, { always:true });
    assert.equal(out.length, 5);
    for (const m of members) {
      assert.equal(calendarPress(m).reading, '');
      assert.equal(calendarPress(m).reveal, undefined);
      assert.equal(m.children.length, 0);
    }
  }
});
test('editions, cuts, glossary, changed spellings and author annotations keep their original route', () => {
  for (const options of [{author:true}, {breaks:new Set([1])}, {annotations:new Set([3])},
    {reserved: (_t,i) => i === 0}]) assert.equal(calendarSlots(plan, tokens, options).size, 0);
  assert.equal(calendarSlots(plan, tokens.slice(1)).size, 0);
  assert.equal(calendarSlots(plan, [...tokens.slice(0,4), {s:'書'}]).size, 0);
  const note = [...tokens, {s:'（' + kana + '）'}];
  assert.equal(calendarSlots(resolveCalendarReadings(note), note).get(0).span, null);
  const bare = [{s:'1'}, {s:'日'}];
  assert.equal(calendarSlots(resolveCalendarReadings(bare), bare).get(1).span, null);
});
import {calendarPlan, calendarExcerpt, bankAllowsWord, calendarAllowsWord} from '../modules/calendar-context.mjs';
const getTokens=pieces=>pieces.map(s=>({s,b:s,f:[{t:s}],c:true,p:'名詞'}));
function page(){
  const tokens=getTokens(['朝','は','2024','年','2','月','29','日','。','30','分','待つ','。']);
  return {id:'news',text:tokens.map(t=>t.s).join(''),tokens};
}
test('whole document facts govern exact, repeated and clipped token ranges',()=>{
  const p=page(), saved=structuredClone(p);
  const plan=calendarPlan(p);
  assert.equal(plan.valid,true);
  const range=(start,end)=>({tokens:structuredClone(p.tokens.slice(start,end)),start,passage:p.id});
  assert.equal(plan.byIndex[4].reading,'にせんにじゅうよねんにがつにじゅうくにち');
  assert.equal(calendarPlan(p),plan);
  const scene=calendarExcerpt(range(1,9),p);
  assert.equal(scene.spans.length,1);
  assert.equal(scene.spans[0].start,1);assert.equal(scene.spans[0].end,7);
  assert.equal(scene.byIndex[1],scene.byIndex[6]);
  assert.equal(scene.byIndex[2].reading,plan.byIndex[4].reading);
  for (const [lo,hi] of [[0,5],[4,8],[4,7],[7,9]]) {
    const part=calendarExcerpt(range(lo,hi),p);
    assert.equal(part.spans.length,0);assert.equal(part.withheld.length,1);
    assert.equal(part.withheld[0].reading,null);assert.equal(part.withheld[0].reason,'clipped-source');
    assert.equal(part.withheld[0].surface,p.tokens.slice(Math.max(2,lo),Math.min(8,hi)).map(t=>t.s).join(''));
    for(let i=lo;i<hi;i++)assert.equal(calendarAllowsWord(part,i-lo),calendarAllowsWord(plan,i));
  }
  const other=range(2,8);other.tokens[2].s='4';
  for(const bad of [other,{...range(2,8),passage:'old'}, {...range(2,8),start:1},
    {...range(2,8),start:null}, {...range(2,8),bank:true,sid:3,targetOffset:1}]){
    assert.equal(calendarExcerpt(bad,p),null);
  }
  assert.deepEqual(p,saved);
});
test('unreliable input, changed readings, text, boundaries and source authority cannot reuse a decision',()=>{
  const p=page();
  const original=calendarPlan(p);assert.equal(original.valid,true);
  p.paras=[4];const cut=calendarPlan(p);
  assert.notEqual(cut,original);
  assert.ok(!cut.spans.some(s=>s.start<4&&s.end>4));
  p.paras=[];p.tokens[4].sense=0;
  assert.equal(calendarPlan(p).byIndex[4].status,'withheld');
  delete p.tokens[4].sense;p.rubySource='markup';
  assert.equal(calendarPlan(p).byIndex[4].reason,'preserve-source-ruby');
  p.text+='違う';
  const invalid=calendarPlan(p);assert.equal(invalid.valid,false);
  assert.equal(calendarAllowsWord(invalid,8),false);
  assert.equal(calendarPlan({}),null);
  assert.equal(calendarPlan({text:'1日',tokens:[null]}),null);
});
test('bank, review fragments and shelf scopes cannot borrow one another’s readings',()=>{
  const tokens=getTokens(['2024','年','2','月','29','日','の','月']);
  const ex={bank:true,tokens,sid:0,targetOffset:7};
  assert.equal(calendarExcerpt(ex,null).spans[0].surface,'2024年2月29日');
  assert.equal(bankAllowsWord(tokens,3),false);assert.equal(bankAllowsWord(tokens,7),true);
  for (const bad of [{sid:-1},{targetOffset:8},{passage:'news'},{start:2},{bank:false},{sid:undefined}])
    assert.equal(calendarExcerpt({...ex,...bad},null),null);
});

const clockTokens = () => [['六','ろく'],['時','じ'],['半','はん']].map(([s,r],i) =>
  ({ s, b:s, r, c:i!==0, p:'名詞', f:[{ t:s, r }] }));
test('Always may keep the original ruby on a proved clock without giving any piece study credit', () => {
  const tokens = clockTokens(), saved = structuredClone(tokens);
  const plan = calendarPlan({ id:'diary', text:'六時半', tokens });
  assert.equal(plan.byIndex[1].reading,'ろくじはん');
  const slots = calendarSlots(plan,tokens,{nativeClock:true});
  const view = calendarView(slots,{make,reader:true,always:true});
  for (const [index, token] of tokens.entries()) {
    const node = make('span','tok',token.s);
    assert.equal(slots.has(index),false);
    assert.equal(view.put(index,node,node),node);
    assert.equal(calendarPress(node),undefined);
    assert.equal(calendarMember(node),true);
    assert.equal(calendarAllowsWord(plan,index),false);
  }
  assert.deepEqual(tokens,saved);
});
test('a mismatched ruby, irregular hour, date, guard or other dial cannot use the native clock path', () => {
  const tokens = clockTokens(), plan = resolveCalendarReadings(tokens);
  assert.equal(calendarSlots(plan,tokens).get(1).span.reading,'ろくじはん');
  const native = (ts,options={}) => calendarSlots(resolveCalendarReadings(ts),ts,{nativeClock:true,...options});
  assert.equal(native(tokens,{allKana:true}).get(1).label,'じ');
  for (const options of [{guard:true},{sealed:(_t,i)=>i===1},{annotations:new Set([3])}])
    assert.equal(native(tokens,options).get(1).span,null);
  for (const patch of [{r:'とき'},{f:[]},{f:[{t:'時',r:'とき'}]}]) {
    const changed = clockTokens();
    Object.assign(changed[1],patch);
    assert.equal(native(changed).get(1).span.reading,'ろくじはん');
  }
  const mismatch = clockTokens();
  mismatch[1].f = [{t:'字',r:'じ'}];
  assert.equal(native(mismatch).get(1).span,null);
  const four = [{s:'四',r:'よん',f:[{t:'四',r:'よん'}]},tokens[1]];
  assert.equal(native(four).get(1).span.reading,'よじ');
  const date = [['六','ろく'],['月','がつ'],['三','みっ'],['日','か']].map(([s,r])=>({s,r,f:[{t:s,r}]}));
  assert.equal(native(date).get(1).span.reading,'ろくがつみっか');
});
