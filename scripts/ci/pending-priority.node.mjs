// Read-only diagnostic of the BT consumer. No Study host or scheduler changes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const bt=fileURLToPath(new URL('../../prototypes/corridor/',import.meta.url));
const read=file=>readFileSync(file,'utf8');
const fn=(name,code)=>{
  const i=code.indexOf('function '+name+'('),end=code.indexOf('\n}',i);
  assert.ok(i>=0&&end>i,name);
  return code.slice(code.slice(i-6,i)==='async '?i-6:i,end+2);
};
const module=name=>import('../../prototypes/corridor/modules/'+name+'.mjs');
{
 const src=read(bt+'modules/study-host.mjs');
 const names=['nextDeckSitting','todayDeckDoor','renderLearnStage','levelSitting','deckSittingButton'];
 const lift=names.map(n=>fn(n,src)).join('\n');
 const {createLearningLevel}=await module('learning-level');
 const el=(tag,className='',textContent='')=>{
   const attrs=new Set(className.split(' ')),events={};
   return {tag,className,textContent,events,dataset:{},isConnected:true,children:[],
    get lastChild(){return this.children.at(-1);},
    classList:{add:k=>attrs.add(k),replace(a,b){attrs.delete(a);attrs.add(b);}},
    setAttribute(){},addEventListener(t,f){events[t]=f;},click(){events.click?.({detail:1});},
    append(...nodes){this.children.push(...nodes);},prepend(...nodes){this.children.unshift(...nodes);},
    insertBefore(n,r){this.children.splice(this.children.indexOf(r),0,n);},
    nodes(){return [this,...this.children.flatMap(c=>c.nodes())];},
    querySelector(s){return this.nodes().find(n=>n.className.split(' ').includes(s.slice(1)));},
   };
 };
 const blank=()=>({authority:'shared-v4',due:0,everyDue:0,total:0,fresh:0,pendingAttemptAt:0,lastReviewedAt:0});
 const pending=()=>({...blank(),pendingAttemptAt:122});
 const due=()=>({...blank(),due:2,everyDue:2,total:2});
 async function scene(surface,rows={},options={}){
   const level=createLearningLevel(null);level.choose(options.level??'N5');
   const asked=[],opened=[],decks=['n2','n1','senmon','kotoba-master',...(options.late?[]:['shared-grammar'])];
   const summary=id=>{asked.push(id);return rows[id]||blank();};
   const ctx=vm.createContext({recordEpoch:2,S:{view:surface},window:{},document:{createTextNode:s=>el('text','',s)},
      sharedStudyActive:()=>!options.local,localStorage:{'bunki-cloze:n1':'{}','bunki-cloze:n2':'{}'},placesLayout:()=>!!options.places,todayDateline:()=>'',el,todayQueue:()=>({order:[]}),
      learningLevel:level,levelPicker:()=>el('select'),render(){},roomName:()=>['学ぶ','Learn'],
      tx:(ja,en)=>options.ja?ja:en,DOJO_DECKS:decks.map(id=>({id,en:id,ja:id})),deckSummaries:options.cold?{}:rows,
      LEARN_STAGE_DECKS:decks.slice(0,3).map(id=>[id,id,id]),
      learnDeckSummary:summary,deckWordsBegun:()=>0,openDeck:(id,mode)=>opened.push([id,mode?.autoStart]),
   });
   vm.runInContext(lift,ctx);
   let node;
   if(surface==='Today'){
     node=ctx.todayDeckDoor(async()=>({summary}),()=>opened.push(['chooser']),null,level.value);
     await node._bunkiTodayReady;
   }else{
     const main=el('main');
     ctx.renderLearnStage(main,{review:el('button'),due:0});
     node=main.querySelector('.learn-go-deck');
   }
   const text=node?.nodes().map(n=>n.textContent).join(' ')??'';
   return {node,asked,opened,text};
 }
 for(const surface of ['Today','Learn']){
  test(surface+': N5 still offers the one valid pending N1 card',async()=>{
    const {node,opened,text}=await scene(surface,{n1:pending(),n2:due()});
    assert.match(text,/Resume/u);node.click();assert.deepEqual(opened,[['n1','resume']]);
  });
  test(surface+': stale or ambiguous summaries cannot identify the exact card',async()=>{
    for(const bad of [{n1:{...pending(),authority:'shared-v4-unbound'}},{n1:pending(),n2:pending()},
      {n1:{...pending(),pendingAttemptAt:'2'}},{n1:{...pending(),everyDue:null}},
      {n1:{...pending(),pendingAttemptAt:2.25}},{n1:{...pending(),due:2,everyDue:1}},
      {n1:{...pending(),authority:undefined}},{n1:{...pending(),pendingAttemptAt:Infinity}}]){
      const {text}=await scene(surface,bad);
      assert.doesNotMatch(text,/Resume/u,JSON.stringify(bad));
    }
  });
  test(surface+': a local row cannot claim a pending paired card',async()=>{
    const {node,text,opened}=await scene(surface,{n1:pending(),n2:due()},{local:true});
    assert.doesNotMatch(text,/Resume/u);node.click();assert.deepEqual(opened,[['n2','due']]);
  });
  test(surface+': a valid N5 filter keeps N1 due work and hides its new cards',async()=>{
    const fresh={...blank(),total:4,fresh:4,lastReviewedAt:7};
    const rows={n1:fresh,n2:{...fresh,lastReviewedAt:12}};
    for(const level of ['N5','N4','N3','N2','N1','all']){
      const {node}=await scene(surface,rows,{level});
      assert.equal(node?.dataset.stageDeck,({N2:'n2',N1:'n1',all:'n2'})[level]);
    }
    const {node,opened}=await scene(surface,{...rows,n1:due()},{level:'N5'});
    node.click();assert.deepEqual(opened,[['n1','due']]);
  });
  test(surface+': both languages and layouts retain the precise pending action',async()=>{
    for(const ja of [true,false])for(const places of [true,false]){
      const {node,text,opened}=await scene(surface,{n1:pending(),n2:due()},{ja,places});
      assert.match(text,ja?/途中のカード/u:/Resume/u);
      assert.doesNotMatch(text,/0 枚|0 cards|新規|Begin/);
      node.click();assert.deepEqual(opened,[['n1','resume']]);
    }
  });
  for(const mode of ['due','resume'])test(surface+': a visible '+mode+' intent stays pinned until activation',async()=>{
    const row=mode==='due'?due():pending();
    const {node,opened}=await scene(surface,{n1:row});
    assert.equal(node.dataset.stageDeck,'n1');
    Object.assign(row,blank());node.click();assert.deepEqual(opened,[['n1',mode]]);
  });
  for(const id of ['shared-grammar','kotoba-master'])test(surface+': first pending '+id+' wins before any prior grades',async()=>{
    const {asked,node,opened}=await scene(surface,{[id]:pending(),n2:due()},{cold:true,late:true});
    assert.ok(asked.includes(id),JSON.stringify(asked));
    assert.equal(node?.dataset.stageDeck,id);node.click();assert.deepEqual(opened,[[id,'resume']]);
  });
 }
}
