import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarPlan, calendarExcerpt, calendarAllowsWord } from '../modules/calendar-context.mjs';
import { calendarSlots, calendarView, calendarMember, calendarPress } from '../modules/calendar-display.mjs';
import { articleVocabulary } from '../modules/article-vocabulary-host.mjs';
import { articleVocabularyIndex as rows } from '../modules/article-vocabulary-index.mjs';

const t = (s,r='',extra={}) => ({ s,b:s,r,p:'名詞', c:true, f:[r?{t:s,r}:{t:s}], ...extra });
const clock = () => [t('七','しち',{c:false}),t('時','じ'),t('五十','ごじゅう',{c:false}),t('分','ふん')];
const sept = () => [t('9'),t('月','がつ',{rs:'lexicon'}),t('17'),t('日','か',{p:'接尾辞',c:false})];
const article = tokens => ({id:'fixture',tokens,text:tokens.map(t=>t.s).join('')});
const make = (tag,cls) => ({
  tag,cls,dataset:{},children:[],classList:{toggle(){}},
  append(child) { this.children.push(child); child.parent=this; },
  remove() { this.parent.children.splice(this.parent.children.indexOf(this),1); },
});
function paint(tokens, options={}, plan=calendarPlan(article(tokens)), {always=true,reader=false}={}) {
  const before=JSON.stringify(tokens);
  const slots=calendarSlots(plan,tokens,{allKana:true,...options});
  let chosen=null;
  const paintAt=new Map();
  const view=calendarView(slots,{make,always,reader,isRevealed:i=>i===chosen,
    register:(i,cb)=>paintAt.set(i,cb),
    reveal:i=>{chosen=i;paintAt.get(i)();},
    clear:()=>{const i=chosen;chosen=null;paintAt.get(i)();},
  });
  const anchors=tokens.map((tok,i)=>{
    const a=make('span','tok');
    a.dataset.index=String(i);
    a.dataset.proseLabel=tok.s;
    a.textContent=view.label(i,tok.s);
    return a;
  });
  const out=anchors.map((a,i)=>view.put(i,a,a)).filter(Boolean);
  const labels=anchors.map(a=>a.textContent);
  assert.equal(JSON.stringify(tokens),before);
  assert.deepEqual(anchors.map(a=>a.dataset.proseLabel),tokens.map(t=>t.s));
  assert.deepEqual(anchors.map(a=>a.dataset.index),tokens.map((_,i)=>String(i)));
  return { anchors,out,labels,plan,slots,view,selected:()=>chosen };
}
test('all-kana split and merged station readings use the complete transcript only once',()=>{
  for(const reader of [false,true]) for(const always of [false,true]) {
    const tokens=clock();
    const result=paint(tokens,{},undefined,{reader,always});
    assert.equal(result.plan.byIndex[0]?.reading,'しちじごじゅっぷん');
    assert.deepEqual(result.labels,['しち','じ','ごじゅっ','ぷん']);
    assert.equal(result.out.length,4);
    for (const [i,a] of result.anchors.entries()) {
      assert.equal(a,result.out[i]);
      assert.equal(calendarAllowsWord(result.plan,i),false);
      assert.equal(calendarMember(a),true);
      const press=calendarPress(a);
      assert.equal(press.surface,result.labels[i]);
      assert.equal(press.reading,'');
      assert.equal(press.readingVisible(),true);
      assert.equal(press.reveal,undefined);
      assert.equal(press.gloss,undefined);
    }
    assert.equal(tokens[3].r,'ふん');
  }
  assert.deepEqual(paint([t('七時五十分','しちじごじゅうふん')]).labels,['しちじごじゅっぷん']);
});
test('a digit date keeps its original reader nodes and one touch annotation, even after folding',()=>{
  const tokens=sept();
  const {labels,out,anchors,selected}=paint(tokens,{},undefined,{reader:true,always:false});
  assert.deepEqual(labels,['9','がつ','17','にち']);
  assert.equal(out.length,1);
  const root=out[0];
  assert.equal(root.tag,'ruby');
  assert.equal(root.children.length,1);
  for(const i of [1,3]) {
    const press=calendarPress(anchors[i]);
    press.reveal();
    assert.equal(selected(),i);
    assert.equal(root.children.length,2);
    assert.equal(root.children[1].children[0].textContent,'くがつじゅうしちにち');
    assert.ok(anchors.every((a,k)=>root.children[0].children[k]===a));
    press.clearReveal();
    assert.equal(root.children.length,1);
    assert.equal(selected(),null);
  }
  assert.deepEqual(paint(tokens,{allKana:false}).labels,['9','月','17','日']);
});
test('positional years have no isolated せん or れい, weekday 日 has the right voicing',()=>{
  const date=[t('二','に'),t('〇','れい',{f:[{t:'〇'}]}),t('二','に'),t('六','ろく'),t('年','ねん'),
    t('八','はち'),t('月','がつ'),t('十','じゅう'),t('二','に'),t('日','にち')];
  const {labels,out}=paint(date);
  assert.deepEqual(labels,['2','0','2','6','ねん','はち','がつ','じゅう','に','にち']);
  assert.equal(out[0].children[1].children[0].textContent,'にせんにじゅうろくねんはちがつじゅうににち');
  assert.deepEqual(paint([t('月曜','げつよう'),t('日','ひ')]).labels,['げつよう','び']);
});
test('sealed, guarded and ambiguous units stay written even under Always',()=>{
  for(const options of [{guard:true},{sealed:(_,i)=>i===1}]) {
    const {labels,out,anchors}=paint(clock(),options);
    assert.deepEqual(labels,['七','時','五十','分']);
    assert.equal(out.length,4);
    for(const member of anchors) {
      assert.equal(calendarPress(member).reading,'');
      assert.equal(calendarPress(member).reveal,undefined);
      assert.ok(calendarMember(member));
    }
  }
  const held=paint([t('1'),t('日','ひ')]);
  assert.equal(held.plan.byIndex[1].status,'withheld');
  assert.deepEqual(held.labels,['1','日']);
  assert.equal(calendarPress(held.anchors[1]).reading,'');
  const native=paint([t('9'),t('月','がつ'),t('20'),t('日','か')]);
  assert.deepEqual(native.labels,['9','月','20','日']);
  assert.equal(native.out[0].children[1].children[0].textContent,'くがつはつか');
});
test('a clipped reviewed source cannot re-infer 17日, and a complete example keeps the source offsets',()=>{
  const source=article([t('。'),...sept(),t('。')]);
  for(const start of [1,2,3]) {
    const tokens=source.tokens.slice(start,5);
    const plan=calendarExcerpt({passage:source.id,start,tokens},source);
    const {out,anchors,labels}=paint(tokens,{},plan);
    assert.ok(anchors.every(calendarMember));
    if(start>1) {
      assert.equal(plan.byIndex[0].reason,'clipped-source');
      assert.deepEqual(labels,tokens.map(t=>t.s));
      assert.equal(out.length,tokens.length);
      assert.ok(anchors.every(a=>calendarPress(a).reading===''));
    } else assert.deepEqual(labels,['9','がつ','17','にち']);
    assert.equal(source.tokens[start],tokens[0]);
  }
});
test('bank provenance, free neighbor, unsplit joined anchor and authored or reserved text',()=>{
  const tokens=[t('時計','とけい'),t('。'),...clock()];
  const plan=calendarExcerpt({bank:true,sid:12,targetOffset:0,tokens});
  const {labels,anchors}=paint(tokens,{sealed:(_,i)=>i===0},plan);
  assert.deepEqual(labels.slice(2),['しち','じ','ごじゅっ','ぷん']);
  assert.equal(calendarMember(anchors[0]),false);
  assert.equal(calendarPress(anchors[0]),undefined);
  assert.ok(anchors.slice(2).every(calendarMember));
  const reserved=paint(tokens,{reserved:(_,i)=>i===2},plan);
  assert.equal(reserved.slots.size,0);
  const joined=make('span','tok');
  joined.dataset.indexEnd='2';
  assert.equal(reserved.view.put(1,joined,joined),joined);
  assert.equal(calendarMember(joined),true);
  assert.equal(calendarPress(joined),undefined);
  const authored=paint(tokens,{author:true},plan);
  assert.equal(authored.slots.size,0);
  assert.equal(calendarPress(authored.anchors[2]),undefined);
  assert.equal(paint(tokens,{},null).anchors.some(calendarMember),false);
});
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
test('the cold catalog matches the public edition and both offline entry lists', () => {
  assert.equal(rows.length, 156);
  assert.equal(new Set(rows.map(row => row[0])).size, rows.length);
  assert.equal(rows.reduce((n,row) => n+row[2].length,0),236);
  assert.equal(createHash('sha256').update(read('../modules/article-vocabulary-index.mjs')).digest('hex'),
    '9552f24d7b66baf0b8b3a0ebb4e04f0a13e910acce394e105c33320432e163a3');
  for (const host of [read('../sw.js'),read('../../../scripts/build-corridor-site.mjs')])
    for (const file of ['article-vocabulary','article-vocabulary-index','article-vocabulary-host'])
      assert.equal(host.split("'modules/"+file+".mjs'").length,2);
});
test('a calendar never stands in for a vocabulary encounter, including clipped or joined entries', () => {
  const tokens=[...sept(),t('。','',{c:false}),t('月','つき'),t('時計','とけい')];
  const p={...article(tokens),title:'記事',file:'fixture.json',pool:'original',readingFacets:{forms:['月','日','時計']},paras:[]};
  const before=JSON.stringify(p);
  const v=articleVocabulary(p);
  assert.deepEqual(v.forms,['月','時計']);
  assert.deepEqual(v.exact('月'),[]);
  assert.deepEqual(v.exact('時計'),[tokens[6]]);
  for(let i=0;i<4;i++)assert.equal(v.allows(i),false);
  assert.equal(v.allows(5,6),true);
  assert.equal(v.allows(3,6),false);
  assert.equal(v.allows(5,7),false);
  assert.equal(JSON.stringify(p),before);
  for(const file of ['../corridor.js','../modules/drift.mjs','../modules/worlds.mjs','../modules/word-entry.mjs'])
    assert.match(read(file),/import \{ articleVocabulary \} from .*article-vocabulary-host\.mjs/);
});

test('a malformed joined endpoint cannot log a tap as an isolated word',()=>{
  const tokens=[...clock(),t('。'),t('机','つくえ')];
  const {view}=paint(tokens);
  for(const [i,raw] of [[0,'broken'],[2,'-1'],[5,'8'],[5,'4'],[5,''],[5,'5.3']]) {
    const box=make('span','tok');
    box.dataset.indexEnd=raw;
    view.put(i,box,box);
    assert.ok(calendarMember(box),raw);
  }
  const free=make('span','tok');
  view.put(5,free,free);
  assert.equal(calendarMember(free),false);
});
test('every exclusion is a unique, sorted facet position and the regenerated wire format is canonical',()=>{
  assert.equal(rows.filter(row=>row[2].length).length,106);
  let omitted=0;
  for(const [id,h,omit] of rows){
    assert.ok(id && Number.isInteger(h) && h>=0 && h<2**32);
    for(const [i,k] of omit.entries()){
      assert.ok(Number.isSafeInteger(k)&&k>=0&&(i===0||omit[i-1]<k));
      omitted++;
    }
  }
  assert.equal(omitted,236);
  const raw=read('../modules/article-vocabulary-index.mjs');
  assert.equal(raw,'export const articleVocabularyIndex = '+JSON.stringify(rows)+';\n');
  console.log(JSON.stringify({rows:rows.length,omitted,sha256:createHash('sha256').update(raw).digest('hex')}));
});
