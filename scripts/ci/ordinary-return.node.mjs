// Only synthetic pages, geometry and a fake history sink. No browser or profile.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {originalVisit} from '../../prototypes/corridor/modules/encounter-library.mjs';
const source = path => readFileSync(new URL('../../prototypes/corridor/'+path,import.meta.url),'utf8');
const app = source('corridor.js'), drift = source('modules/drift.mjs');
const fn = (name,s=app) => {
  const start=s.indexOf('function '+name+'('), end=s.indexOf('\n}',start);
  assert.ok(start>=0 && end>start,name);
  return s.slice(start,end+2);
};
const branch = fn('back');
const left = branch.indexOf("    if (S.view === 'reader' && S.readerReturn?.today &&");
const right = branch.indexOf('    // an archive article returns to its stack',left);
assert.ok(left>0 && right>left);
const extract = ['todayPoint','restoreTodayPoint','rememberTodayReader','restoreTodayReader','openPassage']
  .map(name=>fn(name)).join('\n')+'\n'+fn('todayUnfinished',drift)+
  '\nfunction step(){\n'+branch.slice(left,right)+'\n}\n({openPassage,step,todayUnfinished,restoreTodayPoint})';

function harness(sentinel=false) {
  const A={id:'A',tokens:[{s:'前の文'}]}, B={id:'B',tokens:[{s:'今の文'}]};
  const D={passages:[A,B],libraryDiscoverable:r=>!r.withdrawn};
  const S={view:'tray', stack:[], readerScroll:437, readerPos:{A:9,B:278},
    revealed:new Set([4]),glossed:new Set([6]),readerTake:{p:'A',i:0},passageId:'A',
    readerReturn:{view:'shelf',passageId:'A'},trayFrom:sentinel?'reader':{view:'reader',scroll:437}};
  const body={}, doc={body,activeElement:body}, calls=[], listeners={}, motions=[];
  const win={scrollY:203,scrollTo(x,y){this.scrollY=typeof x==='object'?x.top:y},
    addEventListener(k,f){listeners[k]=f}};
  const card={todayReading:{row:B,place:'title'},isConnected:true,
    getBoundingClientRect(){return {top:this.top-win.scrollY}},top:289,
    getClientRects(){return [{}]},focus(o){assert.equal(o.preventScroll,true);doc.activeElement=this}};
  const other={...card,todayReading:{row:B,place:'picture'}};
  const hero={isConnected:true,querySelectorAll:()=>[other,card],querySelector:q=>
    q==='.today-fresh'?{}:q==='#page-light-fresh'?hero.fresh:null};
  doc.querySelector=()=>hero;
  const noop=()=>{};
  let resize=noop;
  const ctx={S,D,window:win,document:doc,AbortController,recordEpoch:12,pageEpoch:0,readingVisits:0,
    roomTransitionUpdating:true,readingSourceVisit:null,learningSourceVisit:null,targetedReadingVisit:-1,
    ResizeObserver:class {constructor(f){resize=f} observe(){} disconnect(){}},
    keepScroll:noop,stopReadAloud:noop,readerPosTimer:1,render(){doc.activeElement=body},
    requestAnimationFrame(f){return motions.push(f)},cancelAnimationFrame:noop,clearTimeout:noop,setTimeout:noop,
    saveReaderPosition(id,y){calls.push({id,y})}, passage:()=>D.passages.find(r=>r.id===S.passageId),
    plainRecord:x=>!!x&&typeof x==='object',owns:Object.hasOwn};
  const api=runInNewContext(extract,ctx);
  const open=()=>api.openPassage('B',{todayDoor:card,returnView:'tray'});
  return {A,B,S,D,ctx,api,doc,win,card,other,calls,listeners,hero,open,
    flush(){for(const f of motions.splice(0))f()},resize(){resize()}};
}
for (const sentinel of [false,true]) test('A, Today, B, Back, Back using '+(sentinel?'bookmark':'menu offset'),()=>{
  const {S,win,open,flush,card,doc,api,calls,resize}=harness(sentinel);
  const oldTake=S.readerTake;
  open();flush();assert.equal(S.passageId,'B');assert.equal(win.scrollY,278);
  assert.equal(S.revealed.size,0);win.scrollY=918;card.top+=74;
  api.step();flush();assert.equal(S.view,'tray');assert.equal(doc.activeElement,card);
  assert.deepEqual(calls,[{id:'B',y:918}]);assert.equal(card.getBoundingClientRect().top,86);
  card.top+=38;resize();assert.equal(card.getBoundingClientRect().top,86);
  api.step();resize();assert.equal(S.view,'reader');assert.equal(S.passageId,'A');
  assert.equal(S.readerTake,oldTake);assert.equal(S.readerReturn.passageId,'A');
  assert.ok(S.revealed.has(4)&&S.glossed.has(6));assert.equal(win.scrollY,437);
});
test('a removed origin or owner cannot come back through an old detour',()=>{
  for (const loss of ['tokens','replaced','hidden','withdrawn','epoch']){
    const {A,S,D,ctx,open,api,calls,flush}=harness();
    open();flush();
    if(loss==='tokens')A.tokens=[...A.tokens];
    else if(loss==='replaced')D.passages[0]={...A};
    else if(loss==='epoch')ctx.recordEpoch++;
    else A[loss]=true;
    api.step();flush();
    if(loss==='epoch')assert.deepEqual(calls,[]);
    else api.step();
    assert.equal(S.view,'shelf',loss);
  }
});
test('a delayed click rechecks exact catalog membership and owner',()=>{
  for(const loss of ['detached','replaced','owner','room']){
    const {ctx,card,D,S,open}=harness();
    let go;ctx.roomTransitionUpdating=false;ctx.roomTransition=f=>{go=f};
    open();assert.equal(typeof go,'function');ctx.roomTransitionUpdating=true;
    if(loss==='detached')card.isConnected=false;
    if(loss==='replaced')D.passages[1]={...D.passages[1]};
    if(loss==='owner')ctx.recordEpoch++;
    if(loss==='room')S.view='shelf';
    assert.equal(go(),false);assert.equal(S.passageId,'A');assert.equal(ctx.readingVisits,0);
  }
});
test('a late fresh button regains its own place unless the learner already moved',()=>{
  for(const action of ['none','keydown','pointerdown','wheel','focus','owner','sheet','hidden']){
    const {api,ctx,doc,card,win,S,hero,flush,listeners,resize}=harness();
    api.restoreTodayPoint({epoch:12,y:60,scroll:203});flush();
    if(action==='focus')doc.activeElement={};
    if(action==='owner')ctx.recordEpoch++;
    if(action==='sheet')S.stack.push({});if(action==='hidden')doc.hidden=true;
    listeners[action]?.();
    hero.fresh=card;resize();
    assert.equal(doc.activeElement===card,action==='none',action);
    assert.equal(win.scrollY,action==='none'?229:203,action);
  }
});
test('the latest real tap wins even after a merge, without admitting retired or duplicate texts',()=>{
  const {A,B,S,D,api}=harness();
  D.passages.push({id:'C',withdrawn:true},{id:'D',private:true},{id:'E',hidden:true},
    {id:'F'},{id:'F'},{id:'G',published:false},{id:'H'});
  for(const row of D.passages)S.readerPos[row.id]=512;
  const tap=(id,ts)=>[ts,'tap',0,0,id];
  S.obslog=[tap('A',50),tap('B',40),tap('A',20),tap('C',65),tap('D',70),tap('E',80),
    tap('F',90),tap('G',100),tap('H',500),tap('B',Infinity)];
  S.readDone={H:100};
  assert.equal(api.todayUnfinished(),A);S.readDone.A=90;assert.equal(api.todayUnfinished(),B);
  S.readerPos.B=300;assert.equal(api.todayUnfinished(),null);
});

// Two identical words. At the new width the old pixel offset would land on the first.
function continuedBook() {
  const h = harness(), { B:p, ctx, win, doc, S, card } = h;
  const id = 'bunki-graded-n2-test';
  const word = () => ({ s:'運営',b:'運営',r:'うんえい',c:true });
  Object.assign(p, { id, file:id+'.json', title:'二つの場所', source:'bunki-original-reading-catalog',
    lane:'graded', pool:'original', authorLevel:'N2', licence:'Bunki original', truncated:false,
    text:'前の運営。後の運営。', tokens:[{s:'前の'},word(),{s:'。後の'},word(),{s:'。'}] });
  const reader = { isConnected:true };
  const glyph = (i, y) => ({ dataset:{index:String(i)}, isConnected:true, y,
    getBoundingClientRect() { return {width:36,height:24,top:this.y-win.scrollY,bottom:this.y-win.scrollY+24}; },
    getClientRects() { return [this.getBoundingClientRect()]; } });
  const old = glyph(3,906), first = glyph(1,906), second = glyph(3,1606);
  let attached = old;
  doc.getElementById = () => reader;
  Object.assign(S, { view:'reader', passageId:id, readerScroll:617, readerPos:{[id]:617},
    readerTake:{p:id,index:3,id:'運営'}, stack:[], navigationReturns:[], readDone:{} });
  Object.assign(ctx, { readerTicket:null, readerTicketArrival:null, readerTicketGeneration:0, innerHeight:844, innerWidth:390,
    readerTicketOwner:()=>ctx.recordEpoch, readerTicketOwns:owner=>owner===ctx.recordEpoch,
    readerTicketOrdinary:()=>true, readerTicketRetireFeedback(){}, reviewExitUi(){},
    invokerKey:()=>null, teacherSentence:()=>({start:2,end:5}), originalVisit,
    readerTokenAtIndex:i=>i===3?attached:i===1?first:null, scaleLineTop:t=>t.getBoundingClientRect().top });
  const helpers = app.slice(app.indexOf('function restoreTodayReader('),app.indexOf('function openPassage('));
  const api = runInNewContext(helpers+['readerTicketCapture','readerTicketDeparture','readerTicketSourceValid',
    'readerTicketValid','readerTicketRoomAllowed','readerTicketRoute','readerTicketRouteEqual',
    'readerTicketFramesEqual','readerTicketCopy','scaleTokenFingerprint']
    .map(name=>fn(name)).join('\n')+'\n({readerTicketDeparture})',ctx);
  win.scrollY = 617;
  const leave = () => {
    const ticket = api.readerTicketDeparture('tray');
    assert.equal(ticket?.source.index,3);
    S.trayFrom = {view:'reader',scroll:617};
    S.view = 'tray';
    win.scrollY = 0; old.isConnected = false; attached = second;
    card.todayReading = {row:p,place:'continue',resume:true};
  };
  const resume = () => h.api.openPassage(id,{todayDoor:card,returnView:'tray'});
  return { ...h, p, reader, first, second, leave, resume };
}
test('Continue restores the actual second occurrence and follows settling fonts until the next input',()=>{
  for(const place of ['continue','title']){
    const {S,ctx,win,leave,resume,card,flush,resize,first,second,listeners,calls} = continuedBook();
    leave();card.todayReading.place=place;ctx.innerWidth=320;
    resume();flush();
    assert.equal(second.getBoundingClientRect().top,289);
    assert.ok(first.getBoundingClientRect().bottom<0);
    second.y+=90;resize();assert.equal(second.getBoundingClientRect().top,289);
    listeners.wheel();win.scrollY=112;second.y+=110;resize();assert.equal(win.scrollY,112);
    assert.equal(S.readerPos[S.passageId],617);assert.deepEqual(calls,[]);
  }
  assert.match(drift,/on\.todayReading = .*resume: true/u);
  assert.match(drift,/then\.todayReading = .*resume: unfinished\?\.id === read\.passage\.id/u);
});
test('a shorter viewport restores the same proportion, then retires on text or owner changes',()=>{
  for(const reason of ['text','removed','another visit','another owner','finger','one pixel','new offset']){
    const {p,ctx,second,leave,resume,win,flush,resize,listeners}=continuedBook();
    leave();ctx.innerHeight=422;resume();flush();
    assert.equal(second.getBoundingClientRect().top,144.5);
    if(reason==='text') p.text+='新';
    if(reason==='removed') p.hidden=true;
    if(reason==='another visit') ctx.readingVisits++;
    if(reason==='another owner') ctx.recordEpoch++;
    if(reason==='finger') listeners.touchstart();
    if(reason==='one pixel') win.scrollY++;
    if(reason==='new offset') win.scrollY=84;
    const y=win.scrollY;
    second.y+=480;resize();assert.equal(win.scrollY,y,reason);
  }
});
test('Continue rejects missing, changed and stale evidence and never undoes an intentional scroll',()=>{
  for(const reason of ['absent','changed','new tokens','wrong reading','gone','done','private','gesture',
    'intentional','old visit','owner','other door','range','different root','overlay','detached']){
    const h=continuedBook(), {S,p,ctx,card,reader,second,win} = h;
    if(reason==='private')p.private=true;
    h.leave();
    if(reason==='absent')ctx.readerTicket=null;
    if(reason==='changed')p.text+='改';
    if(reason==='new tokens')p.tokens=p.tokens.slice();
    if(reason==='wrong reading')p.tokens[3].r='えい';
    if(reason==='gone')p.hidden=true;
    if(reason==='done')S.readDone[p.id]=1;
    if(reason==='old visit')ctx.readingVisits++;
    if(reason==='owner')ctx.recordEpoch++;
    if(reason==='other door')card.todayReading.resume=false;
    if(reason==='range')second.dataset.indexEnd='4';
    const result=h.resume();
    if(reason==='gone'){assert.equal(result,false);assert.equal(S.view,'tray');continue;}
    if(reason==='gesture')h.listeners.keydown?.();
    if(reason==='intentional')win.scrollY=212;
    if(reason==='different root')ctx.pageEpoch++;
    if(reason==='overlay')S.stack.push({});
    if(reason==='detached')reader.isConnected=false;
    h.flush();h.resize();
    assert.equal(win.scrollY,reason==='intentional'?212:617,reason);
  }
});
