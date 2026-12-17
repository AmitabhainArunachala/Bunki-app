import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const c=src('corridor.js'),e=src('modules/word-entry.mjs');
function block(name,source=c){
  const start=source.indexOf('\nfunction '+name+'(');
  const end=source.indexOf('\n}',start);
  assert.ok(start>=0&&end>start,name);
  return source.slice(start,end+2);
}
const evalBlocks=(env,names,source)=>vm.runInNewContext(names.map(n=>block(n,source)).join('\n'),env);
test('Back returns to the same repeated glyph across new translations and changing labels',()=>{
  const buttons=[0,1].map(i=>({dataset:{wordGlyphAnchor:'雨'+i},tagName:'BUTTON',className:'letter',textContent:'雨'}));
  const sheet={contains:t=>buttons.includes(t),querySelectorAll:()=>buttons};
  const ctx={};
  evalBlocks(ctx,['sheetDoorKey','findSheetDoor'],e);
  const key=ctx.sheetDoorKey(buttons[1],sheet);
  buttons.reverse();
  buttons[0].textContent='あめ rain';
  assert.equal(ctx.findSheetDoor(sheet,key),buttons[0]);
  buttons.push({...buttons[0]});
  assert.equal(ctx.findSheetDoor(sheet,key),null);
  buttons.splice(0,3);
  assert.equal(ctx.findSheetDoor(sheet,key),null);
});
test('two redraws only carry a pending glyph within its own word and leave explicit targets alone',()=>{
  const node={t:'word'},S={stack:[node]},sheet={scrollTop:71,contains:n=>n?.mine};
  const document={getElementById:()=>sheet,body:{}};
  const ctx={S,document,wordGlyphMounts:new WeakMap([[sheet,{node,pending:'二'}]])};
  evalBlocks(ctx,['carryMountedWordGlyph']);
  document.activeElement=document.body;
  ctx.carryMountedWordGlyph();
  assert.equal(S.sheetActionFocus.wordGlyphAnchor,'二');
  assert.equal(S.sheetScrollRestore,71);
  S.sheetActionFocus=null;
  document.activeElement={mine:true,dataset:{wordGlyphAnchor:'一'}};
  S.sheetScrollRestore=0;
  ctx.carryMountedWordGlyph();
  assert.equal(S.sheetActionFocus.wordGlyphAnchor,'一');
  assert.equal(S.sheetScrollRestore,0);
  S.sheetActionFocus=null; S.sheetFocus='manual';
  ctx.carryMountedWordGlyph();assert.equal(S.sheetActionFocus,null);
  S.sheetFocus=null;S.stack=[{t:'word'}];
  ctx.carryMountedWordGlyph();assert.equal(S.sheetActionFocus,null);
  S.stack=[node];document.activeElement={mine:false,dataset:{wordGlyphAnchor:'other'}};
  ctx.carryMountedWordGlyph();assert.equal(S.sheetActionFocus,null);
});
test('a late response beneath a child retires just the stale parent',()=>{
  const first={t:'word'},child={t:'kanji'},sibling={t:'word'};
  const ctx={S:{stack:[first,child]},keptPages:new Map([[first,1],[child,2],[sibling,3]]),pagePrebuilt:null};
  evalBlocks(ctx,['refreshWordSheet']);
  ctx.refreshWordSheet(first);
  assert.deepEqual([...ctx.keptPages.keys()],[child,sibling]);
});
test('a focus change before paint owns the screen even with a sticky study strip',()=>{
  const node={t:'word'},S={stack:[node]},button={isConnected:true,dataset:{wordGlyphAnchor:'旅'},
    getBoundingClientRect:()=>({top:490,bottom:560,height:70})};
  const sheet={contains:()=>true,closest:()=>null,scrollTop:20,
    getBoundingClientRect:()=>({top:0,bottom:620}),
    querySelector:k=>k.includes('data-word-sheet-footer')?{getBoundingClientRect:()=>({top:475,height:145})}:null};
  const document={activeElement:button};let next;
  const ctx={S,document,innerHeight:640,requestAnimationFrame:fn=>next=fn};
  evalBlocks(ctx,['exposeWordGlyph']);
  ctx.exposeWordGlyph(sheet,node,button);document.activeElement={};next();assert.equal(sheet.scrollTop,20);
  document.activeElement=button;ctx.exposeWordGlyph(sheet,node,button);next();assert.ok(sheet.scrollTop>110);
});
function place(){
  const anchor={isConnected:true,dataset:{}},card={_kept:{anchor},_mayGlide:true},scaleVisit={origin:'reader',passageId:'a',index:2,indexEnd:2,recordEpoch:4};
  const S={view:'reader',stack:[],passageId:'a',navigationDepartures:7,scaleVisit};
  const log=[],window={innerWidth:351,innerHeight:700,scrollY:298,scrollTo(o){log.push(o.top);this.scrollY=o.top}};
  const readerGlide={from:351,to:298,last:351,passage:'a',width:351,height:700,departures:7,epoch:4};
  const ctx={S,window,ladderVisit:{rung:'stage',anchor,readerGlide},scaleSource:()=>true,readerTokenAtIndex:()=>anchor,
    scaleLineTop:()=>95,standingSlip:()=>card,miniAnchor:anchor,scaleReadingInput:false,recordEpoch:4,
    removeMini(){ctx.ladderVisit=null}};
  evalBlocks(ctx,['releaseReaderGlide','checkReaderGlide','foldWordLadder']);
  return {ctx,log,S,readerGlide,window,scaleVisit};
}
test('only an explicit fold of a settled card gives the exact line its unshifted position',()=>{
  const {ctx,log,S,scaleVisit}=place();
  assert.ok(ctx.foldWordLadder());assert.deepEqual(log,[351]);
  assert.equal(S.readerScroll,351);assert.equal(scaleVisit.viewportY,95);
  assert.equal(ctx.foldWordLadder(),false);
  const second=place();second.scaleVisit.indexEnd=3;
  assert.ok(second.ctx.foldWordLadder());assert.equal(second.scaleVisit.viewportY,undefined);
});
test('unsettled motion, scroll even back to same place, rotation, navigation, and new owners prevent a jump',()=>{
  for(const change of [
    a=>a.window.scrollY=312,
    a=>{a.ctx.scaleReadingInput=true;a.window.scrollY=311;a.ctx.checkReaderGlide();a.ctx.scaleReadingInput=false;a.window.scrollY=298},
    a=>a.window.innerHeight=720,a=>a.S.view='other',a=>a.S.passageId='b',a=>a.ctx.recordEpoch++,
    a=>a.S.navigationDepartures++,a=>a.S.stack.push({}),a=>a.ctx.miniAnchor={},a=>a.ctx.ladderVisit.anchor.isConnected=false
  ]) {const a=place();change(a);assert.ok(a.ctx.foldWordLadder());assert.deepEqual(a.log,[])}
});
test('both release lists carry the lookup module exactly once',()=>{
  for(const path of ['sw.js','../../scripts/build-corridor-site.mjs'])
    assert.equal(src(path).split("'modules/lookup-rows.mjs'").length,2);
});
