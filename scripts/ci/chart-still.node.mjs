// Local Node fixtures. Exercise the production candidate via its public controls and host seam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stillIndex, presentChart } from '../../prototypes/corridor/sky/star7/chart-still.mjs';
import { createLearningLevel } from '../../prototypes/corridor/modules/learning-level.mjs';

const synthetic=()=>{
  const D={kanji:[['沸'],['湯'],['騰'],['丐']],words:[
    ['沸騰','bad','',1,[0,2]],['湯','ゆ','',1,[1]],['沸; 湯','ふつ','',1,[0]],
    ['沸いた','わいた','',1,[0]],['沸湯','ふっとう','',1,[0,1]],['沸','ふつ','',1,[0]],
    ['騰','とう','',1,[2]],['逆','さか','',1,[0]],['湯湯','ゆ','',1,[1,1]]
  ]};
  const stars={
    realms:[{i:0,name:'people and the body',mark:'人'},{i:1,name:'speech, heart and mind',mark:'言'}],
    constellations:[
      {i:0,key:'水',nameJa:'さんずい',gloss:'water',realm:0,label:'水'},
      {i:1,key:'馬',nameJa:'うま',gloss:'horse',realm:1,label:'馬'},
      {i:2,key:'古',nameJa:'ふるい',gloss:'old',realm:1,label:'古'}],
    stars:[[0,0,0,0,0,2],[0,1,0,0,0,1],[1,0,0,0,0,2],[2,0,0,0,0,3]],
    wordsOf:[[0,2,3,4,5,7],[1,8],[0,6],[]],hide:[3],
    familyTitles:{rows:[{key:'水',sign:'氵'},{key:'違',sign:'偽'}]}
  };
  const readings={'沸騰':'ふっとう','湯':'ゆ','沸; 湯':'ふつ','沸いた':'わいた','沸湯':'ふっとう','沸':'ふつ; わく','騰':'','逆':'さか','湯湯':'ゆ'};
  const host={hasGlyph:g=>g!=='丐',reading:k=>readings[k]};
  return {index:stillIndex(D,stars,host),D,stars,host};
};
test('hidden, malformed, one-way, wrong character, unverified family and ambiguous rows cannot open',()=>{
  const {D,stars,host,index}=synthetic();
  assert.equal(index.families.size,2);
  assert.equal(index.families.get(0).sign,'氵');
  assert.equal(index.families.get(1).sign,'馬');
  assert.deepEqual(index.families.get(0).members,[0,1]);
  assert.equal(index.character(3),null);
  assert.equal(index.word(0).reading,'ふっとう');
  for(const n of [2,3,4,5,6,7,8])assert.equal(index.word(n),null,'word '+n);
  assert.equal(index.find('フットウ')[0].text,'沸騰');
  assert.equal(stillIndex(D,{...stars,stars:[]},host),null);
  assert.equal(stillIndex(D,{...stars,hide:null},host),null);
  assert.equal(stillIndex(null,stars,host),null);
  const broken=structuredClone(stars);broken.constellations[1].i=0;
  assert.equal(stillIndex(D,broken,host).character(2),null);
});

class Element {
  constructor(tag,doc){
    this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attrs={};this.listeners={};
    this.dataset={};this.className='';this.value='';this.text='';this.open=false;this.scrollTop=0;this.scrollLeft=0;
    this.classList={add:s=>this.className+=' '+s,toggle:(s,b)=>{const c=new Set(this.className.split(/\s+/));b?c.add(s):c.delete(s);this.className=[...c].join(' ')}};
  }
  get firstElementChild(){return this.children[0]}
  get isConnected(){return this===this.ownerDocument.body||!!this.parentNode?.isConnected}
  append(...nodes){for(const n of nodes){n.parentNode=this;this.children.push(n)}}
  appendChild(n){this.append(n);return n}
  replaceChildren(...nodes){for(const n of this.children)n.parentNode=null;this.children=[];this.text='';this.append(...nodes)}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  get textContent(){return this.text+this.children.map(c=>c.textContent).join('')}
  set textContent(t){this.replaceChildren();this.text=String(t)}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f)}
  removeEventListener(k,f){this.listeners[k]=this.listeners[k]?.filter(x=>x!==f)}
  fire(k,v={}){const e={target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...v};for(const f of this.listeners[k]||[])f(e)}
  click(){this.focus();this.fire('click')}
  remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null}
  focus(){if(this.isConnected)this.ownerDocument.activeElement=this}
  showModal(){assert.ok(!this.open);this.open=true}
  close(){if(this.open){this.open=false;this.fire('close')}}
}
const all=el=>[el,...el.children.flatMap(all)];
const many=(el,c)=>all(el).filter(e=>e.className.split(/\s+/).includes(c));
function withDocument(doc,fn) {
  const previous=globalThis.document;
  globalThis.document=doc;
  try { return fn(); }
  finally { if(previous===undefined)delete globalThis.document;else globalThis.document=previous; }
}
function setup(ja=false,{kana,...options}={}){
  const state={calls:[],sheet:null,owner:true,misses:0};
  const {index}=synthetic();
  const doc={createElement:tag=>new Element(tag,doc),getElementById:id=>id==='sheet'?state.sheet:null};
  const previous=globalThis.MutationObserver;
  globalThis.MutationObserver=class {constructor(fn){state.changed=fn}observe(){}disconnect(){state.gone=true}};
  const body=doc.body=doc.createElement('body'),gate=doc.createElement('button');
  doc.addEventListener=body.addEventListener.bind(body);
  doc.removeEventListener=body.removeEventListener.bind(body);
  doc.querySelector=selector=>selector==='dialog[open]' && (state.foreign || all(body).find(el=>el.open)) || null;
  doc.querySelectorAll=selector=>selector==='select.learning-level'?many(body,'learning-level'):[];
  body.append(gate);
  const host={
    ...options,
    current:()=>state.owner,ja,gate:()=>gate,miss:()=>state.misses++,
    open:(hit,current)=>{
      state.calls.push(hit);
      if(state.throw)throw Error('blocked');
      return state.wait ? state.wait(current) : !state.refuse;
    }
  };
  const dispose=withDocument(doc,()=>presentChart(doc,index,host,undefined,kana));
  if(previous===undefined)delete globalThis.MutationObserver;else globalThis.MutationObserver=previous;
  const one=cls=>{const e=many(body,cls)[0];assert.ok(Boolean(e),cls);return e};
  const row=()=>one('nc-row');
  const query=one('nc-query'), dialog=one('nc-sheet'),list=one('nc-list'),nav=one('nc-regions');
  const search=s=>{query.value=s;query.fire('input')};
  const chooseLevel=value=>withDocument(doc,()=>{
    const pick=one('learning-level');
    pick.focus();pick.value=value;pick.fire('change');
    assert.equal(doc.activeElement,pick);
  });
  return {state,index,doc,body,gate,dispose,one,row,dialog,query,list,nav,search,chooseLevel};
}
const riverWords=[['いま','now'],['そっと','gently'],['コーヒー','coffee'],['あいつ','that person']];
const gradeOf=text=>({'湯':'N5','沸騰':'N2','いま':'N5','そっと':'N2'})[text]||'';
function riverSetup({kana=riverWords,ja=false}={}){
  const control=createLearningLevel();
  const screen=setup(ja,{kana,control,grade:gradeOf,primaryReading:w=>w==='あいつ'?'':w});
  return {control,...screen};
}
test('the still chart owns a live, shared picker, even inside a family, with exact search and no focus loss',()=>{
  const {control,chooseLevel,one,query,list,row,search,dispose,index}=riverSetup();
  const glyphs=()=>many(list,'nc-glyph').map(el=>el.textContent);
  chooseLevel('N5');
  assert.equal(control.value,'N5');
  row().click();
  assert.deepEqual(glyphs(),['湯']);
  control.preview('N2');
  assert.deepEqual(glyphs(),['湯']);
  control.cancel();
  chooseLevel('N2');
  assert.deepEqual(glyphs(),['沸']);
  one('nc-family-back').click();
  assert.doesNotMatch(list.textContent,/湯/);
  assert.deepEqual(index.recent(),[0]);
  search('湯');
  const entry=row();
  control.suggest({level:'N5'});
  chooseLevel('auto');
  const picker=one('learning-level');
  assert.equal(query.value,'湯');
  assert.equal(row(),entry);
  assert.equal(control.value,'N5');
  assert.equal(picker.children[0].textContent,'Auto · N5');
  control.choose('N2');
  assert.equal(picker.value,'N2');
  dispose();
  control.choose('all');
  assert.equal(picker.value,'N2','closed chart unsubscribed');
});
test('one river, direct search at any stop, honest N1 empty and silent unverified rows',()=>{
  const {one,row,chooseLevel,state,doc,index,list,query,dialog,search,control,dispose}=riverSetup();
  const toggle=one('nc-river-toggle');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-pressed'),'true');
  assert.equal(many(list,'nc-kana').length,4);
  const silent=many(list,'nc-kana')[3];
  assert.equal(silent.tagName,'DIV');
  assert.match(silent.textContent,/Meaning only/);
  silent.click();
  chooseLevel('N5');
  assert.match(row().textContent,/いま.*N5/);
  const stale=row();
  chooseLevel('N2');
  assert.equal(many(list,'nc-kana').length,1);
  assert.match(row().textContent,/そっと.*N2/);
  stale.click();
  assert.equal(state.calls.length,0);
  chooseLevel('N1');
  assert.equal(many(list,'nc-kana').length,0);
  assert.match(list.textContent,/N1.*No kana words/);
  search('こーひー');
  assert.equal(row().children[0].textContent,'コーヒー');
  list.scrollTop=18;row().click();
  assert.equal(dialog.open,false);
  assert.deepEqual(state.calls,[{kind:'word',text:'コーヒー',reading:'コーヒー'}]);
  state.sheet={dataset:{node:'word:コーヒー'}};state.changed();
  state.sheet=null;state.changed();
  assert.equal(query.value,'こーひー');
  assert.equal(list.scrollTop,18);
  assert.equal(doc.activeElement,row());
  assert.equal(control.value,'N1');
  assert.equal(index.count(),0);
  search('');
  assert.match(list.textContent,/No kana words/);
  one('nc-mark').click();
  assert.equal(toggle.getAttribute('aria-pressed'),'false');
  dispose();
});
test('changing level retires a pending kana lookup even if the old level returns',async()=>{
  const {control,chooseLevel,state,row,dialog,one,dispose}=riverSetup();
  chooseLevel('N5');one('nc-river-toggle').click();
  let resolve,valid;
  state.wait=current=>new Promise(done=>{valid=current;resolve=done;});
  row().click();
  assert.ok(valid());
  control.choose('N2');
  assert.equal(valid(),false);
  assert.ok(dialog.open);
  assert.match(row().textContent,/そっと/);
  control.choose('N5');
  assert.equal(valid(),false);
  resolve(false);
  await Promise.resolve();
  assert.equal(state.misses,0);
  assert.match(row().textContent,/いま/);
  dispose();
});
test('a late optional river preserves the active dialog and a deep return, and never revives a closed owner',async()=>{
  let accept;
  const deferred=new Promise(resolve=>{accept=resolve;});
  const {list,doc,one,body,state,dispose}=riverSetup({kana:deferred,ja:true});
  assert.equal(many(body,'nc-river-toggle').length,0);
  const rows=Array.from({length:45},(_,i)=>['かな'+String.fromCharCode(0x3041+i),'word']);
  accept(rows);await Promise.resolve();
  one('nc-river-toggle').click();
  assert.ok(many(list,'nc-kana').length<rows.length);
  one('nc-river-more').click();
  assert.equal(many(list,'nc-kana').length,rows.length);
  const target=many(list,'nc-kana').at(-1);
  list.scrollTop=925;target.click();
  assert.equal(state.calls[0].text,rows.at(-1)[0]);
  state.sheet={dataset:{node:'word:'+rows.at(-1)[0]}};state.changed();
  state.sheet=null;state.changed();
  assert.equal(list.scrollTop,925);
  assert.equal(doc.activeElement,many(list,'nc-kana').at(-1));
  dispose();
  const closed=riverSetup({kana:Promise.resolve(rows)});
  closed.dispose();await Promise.resolve();
  assert.equal(many(closed.dialog,'nc-river-toggle').length,0);
});
test('A family is an actual member list. A nested page carries the same focus, membership and return',async()=>{
  const {state,index,doc,one,row,dialog,nav,list,gate}=setup(true);
  assert.equal(dialog.getAttribute('aria-label'),'星図');
  assert.equal(index.count(),0);
  list.scrollTop=22;nav.scrollLeft=30;row().click();
  assert.equal(index.count(),1);
  assert.equal(state.calls.length,0);
  assert.equal(dialog.open,true);assert.match(list.textContent,/仲間の一覧/u);
  assert.deepEqual(many(list,'nc-glyph').map(el=>el.textContent),['沸','湯']);
  const target=many(list,'nc-row')[2];
  list.scrollTop=19;target.click();assert.equal(dialog.open,false);
  assert.deepEqual(state.calls.map(r=>[r.kind,r.text]),[['kanji','湯']]);
  state.sheet={dataset:{node:'kanji:湯'}};state.changed();
  state.sheet={dataset:{node:'word:湯'}};state.changed();
  assert.equal(dialog.open,false);
  state.sheet=null;state.changed();assert.ok(dialog.open);
  assert.equal(doc.activeElement.textContent,'湯漢字');assert.equal(list.scrollTop,19);
  target.click();assert.equal(state.calls.length,1);
  dialog.fire('keydown',{key:'Escape'});assert.ok(dialog.open);assert.equal(list.scrollTop,22);assert.equal(nav.scrollLeft,30);
  assert.ok(doc.activeElement.textContent.includes('さんずい'));
  one('nc-close').click();await Promise.resolve();
  assert.equal(state.gone,true);assert.ok(doc.activeElement===gate);
});
test('Exact reading survives Refusal, an exception and a second attempt. Empty or stale results cannot open',async()=>{
  const {state,doc,dialog,query,list,nav,row,search,dispose}=setup();
  assert.equal(dialog.getAttribute('aria-label'),'Star chart');
  search('フットウ');const old=row();search('missing');old.click();
  assert.equal(state.calls.length,0);assert.ok(dialog.open);
  search('ふっとう');list.scrollTop=87;nav.scrollLeft=21;
  state.refuse=true;row().click();await Promise.resolve();
  assert.equal(state.misses,1);assert.ok(dialog.open);assert.equal(query.value,'ふっとう');
  state.refuse=false;state.throw=true;row().click();assert.equal(state.misses,2);assert.ok(dialog.open);
  state.throw=false;row().click();assert.equal(dialog.open,false);
  state.sheet={dataset:{node:'word:沸騰'}};state.changed();state.sheet=null;state.changed();await Promise.resolve();
  assert.equal(dialog.open,true);assert.equal(query.value,'ふっとう');assert.equal(list.scrollTop,87);assert.equal(nav.scrollLeft,21);
  assert.equal(doc.activeElement.textContent,'沸騰Word · ふっとう');
  assert.equal(state.calls.at(-1).text,'沸騰');assert.equal(state.calls.at(-1).reading,'ふっとう');
  dispose();dispose();assert.equal(state.gone,true);
});
test('Superseded opening, a foreign page and late dismissal cannot reopen a shelf',()=>{
  for(const departure of ['new owner','wrong page']){
    const {state,dialog,row,search,body}=setup();search('沸騰');row().click();
    if(departure==='new owner')state.owner=false;
    else state.sheet={dataset:{node:'word:違う'}};
    state.changed();state.sheet=null;state.changed();
    assert.equal(state.gone,true);assert.equal(dialog.open,false);
    assert.equal(many(body,'nc-sheet').length,0);
  }
});
test('Read-only shelf may always be dismissed, and the next scene keeps its own controls',async()=>{
  const {state,dialog,row,gate,doc}=setup();
  const stale=row();dialog.fire('cancel');await Promise.resolve();stale.click();
  assert.equal(state.gone,true);assert.equal(state.calls.length,0);assert.ok(doc.activeElement===gate);
});

function coldVisit() {
  const h=setup(), requests=[];
  h.state.wait=current=>new Promise((resolve,reject)=>requests.push({current,resolve,reject}));
  h.search('ふっとう');
  h.list.scrollTop=43;
  h.row().click();
  assert.equal(h.dialog.open,false);
  assert.equal(requests[0].current(),true);
  return {...h,requests};
}
test('A cold refusal restores the exact result and focus promptly. A successful visit waits for Back',async()=>{
  for(const rejected of [false,true]){
    const {requests,doc,dialog,row,state,query,list,dispose}=coldVisit();
    if(rejected) requests[0].reject(Error('offline'));else requests[0].resolve(false);
    await Promise.resolve();
    assert.equal(requests[0].current(),false);
    assert.equal(dialog.open,true);assert.equal(state.misses,1);
    assert.equal(query.value,'ふっとう');assert.equal(list.scrollTop,43);
    assert.equal(doc.activeElement,row());
    row().click();
    assert.equal(requests[1].current(),true);
    requests[1].resolve(true);await Promise.resolve();
    assert.equal(dialog.open,false);
    state.sheet={dataset:{node:'word:沸騰'}};state.changed();
    assert.equal(requests[1].current(),false);
    state.sheet=null;state.changed();
    assert.equal(dialog.open,true);assert.equal(doc.activeElement,row());
    assert.equal(state.misses,1);dispose();
  }
});
test('A timed-out answer remains invalid after a retry or dismissal, even for the same result',async t=>{
  const timers=[];
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{if(ms===3500)timers.push(fn)});
  const {requests,state,dialog,row,one}=coldVisit();
  assert.equal(timers.length,1);
  timers[0]();
  assert.equal(dialog.open,true);assert.equal(state.misses,1);
  assert.equal(requests[0].current(),false);
  row().click();
  timers[0]();requests[0].resolve(false);await Promise.resolve();
  assert.equal(requests[1].current(),true);assert.equal(requests[0].current(),false);
  assert.equal(dialog.open,false);assert.equal(state.misses,1);
  timers[1]();one('nc-close').click();await Promise.resolve();
  assert.equal(requests[1].current(),false);assert.equal(state.gone,true);
  requests[1].resolve(true);await Promise.resolve();
  assert.equal(dialog.open,false);assert.equal(state.misses,2);
});
test('A newer gesture, owner or modal wins over a late reading. Escape returns without a false error',async()=>{
  for(const action of ['pointerdown','click','keydown','Escape','owner','modal']){
    const {requests,body,dialog,state,doc,row,dispose}=coldVisit();
    if(action==='owner'){state.owner=false;state.changed()}
    else if(action==='modal'){state.foreign=true;state.changed();state.foreign=false}
    else if(action==='Escape')body.fire('keydown',{key:'Escape'});
    else body.fire(action);
    assert.equal(requests[0].current(),false,action);
    requests[0].reject(Error('late'));await Promise.resolve();
    assert.equal(state.misses,0);assert.equal(dialog.open,action==='Escape');
    if(action==='Escape')assert.equal(doc.activeElement,row());
    else assert.equal(state.gone,true);
    for(const key of ['pointerdown','keydown','click'])assert.equal(body.listeners[key].length,0);
    dispose();
  }
});
