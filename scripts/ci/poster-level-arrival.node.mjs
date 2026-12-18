import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createLearningLevel,gradesFor} from '../../prototypes/corridor/modules/learning-level.mjs';

const read=file=>readFileSync(new URL('../../prototypes/corridor/poster/'+file,import.meta.url),'utf8');
function declaration(text,name){
 const start=text.indexOf('  function '+name+'('),end=text.indexOf('\n  }',start);
 assert.ok(start>=0&&end>start,name);
 return text.slice(start,end+4);
}
const app=read('poster-app.mjs');
const catalogue=JSON.parse(read('../data/share_alike/kanji.json')).kanji;
const script='showWall restoreWallSnapshot copyWordFocus applyStudyLevel activePool effectiveScope syncCompatFilter'.split(' ')
 .map(name=>declaration(app,name)).join('\n');
const matchesSingleFilter=vm.runInNewContext('('+declaration(read('poster-data.mjs'),'matchesSingleFilter')+')');
const noop=()=>{};
function scene(){
 const learningLevel=createLearningLevel(null);
 learningLevel.choose('N2');
 const items=Array.from('介京日伸事',char=>({char,kk:catalogue[char].kk,inWall:true,isJoyo:true}));
 const state={wallEpoch:0,open:false,filters:[],returnSnapshot:{
  filters:[{type:'studyLevel',value:'N2',grades:gradesFor('N2')}],
  corpusScope:'all',focusedAct:'back',camera:{zoom:6},query:'かな',
 }};
 const frames=[],cameras=[],focused=[],draws=[];
 const part=()=>({classList:{add:noop,toggle:noop,remove:noop},dataset:{},focus:o=>focused.push(o)});
 const control=new Map(),el=id=>{if(!control.has(id))control.set(id,part());return control.get(id);};
 let finish;
 const data={items,byChar:new Map(items.map(i=>[i.char,i])),matchesSingleFilter,
   enrichCorpora(f){finish=f;}};
 const ctx=vm.createContext({state,el,data,learningLevel,gradesFor,root:{...part(),querySelectorAll:()=>[],querySelector:el},
   games:{isOpen:()=>false},canvasEngine:{setPaused:noop,resize:noop,setRelationLens:noop,setSelected:noop,
    setElevated:noop,setFullscreen:noop,setCamera:c=>cameras.push(c)},
   window:{},document:{documentElement:{setAttribute:noop}},requestAnimationFrame:fn=>frames.push(fn),
   renderPoster:opts=>draws.push([opts.autoFit,glyphs()]),renderRelationBar:noop,clearWordFocusDom:noop,renderElevatedBar:noop,
   clearAcHits:noop,SEARCH_MODES:[],refreshScopePopup:noop,buildScopeMenu:noop,showDetail:noop,
 });
 vm.runInContext(script,ctx);
 function glyphs(){return Array.from(ctx.activePool(),i=>i.char).join('');}
 ctx.showWall({restoreSnapshot:true});
 return {ctx,state,frames,cameras,focused,draws,glyphs,el,learningLevel,finish:()=>finish(),
   flush(){while(frames.length) frames.shift()();}};
}
test('A returned Wall receives the saved filters and exactly one camera and focus restore',()=>{
 const x=scene();assert.equal(x.glyphs(),'介伸');
 x.flush();x.finish();x.flush();
 assert.equal(x.glyphs(),'介伸');assert.equal(x.focused.length,1);assert.equal(x.cameras.length,1);
 assert.equal(x.draws.length,2);assert.equal(x.draws.at(-1)[0],false);
});
for(const code of ['N5','N4','N1','all']){
 test('Late return enrichment preserves a newer '+code+' map, local filter, search, focus and camera',()=>{
   const x=scene();assert.equal(x.glyphs(),'介伸');
   x.learningLevel.choose(code);x.ctx.applyStudyLevel();
   x.state.filters.push({type:'grade',value:'g1'});
   x.el('search').value='あ';
   const expected=({N5:'京日',N4:'事',N1:'',all:'介京日伸事'})[code];
   assert.equal(x.glyphs(),expected);x.finish();x.flush();
   assert.equal(x.glyphs(),expected);assert.equal(x.el('search').value,'あ');
   assert.equal(x.state.filters.at(-1).value,'g1');
   assert.equal(x.cameras.length,0);assert.equal(x.focused.length,0);
   assert.equal(x.learningLevel.value,code==='all'?'':code);
   assert.equal(x.draws.at(-1)[1],expected);
 });
}
for(const reason of ['close','later visit','Hunt','drill']){
 test('A pending return cannot reclaim the Wall after '+reason,()=>{
   const x=scene();
   if(reason==='close')x.state.open=false;
   if(reason==='later visit')x.state.wallEpoch++;
   if(reason==='Hunt')x.state.huntSavedState={};
   if(reason==='drill')x.state.drill={};
   x.finish();x.flush();
   assert.equal(x.cameras.length,0);assert.equal(x.focused.length,0);
   assert.equal(x.draws.length,1);
 });
}

test('Delayed catalog paint can land once after a drill has relinquished the map',()=>{
 const x=scene();x.state.drill={};x.finish();x.flush();
 assert.equal(x.draws.length,1);assert.equal(x.cameras.length,0);
 assert.equal(typeof x.state.enrichAfterDrill,'function');
 x.state.drill=null;x.state.enrichAfterDrill();
 assert.equal(x.draws.length,2);assert.equal(x.state.enrichAfterDrill,null);
 assert.equal(x.focused.length,0);assert.equal(x.glyphs(),'介伸');
});
test('Changing only the search text also retires pending camera and focus work',()=>{
 const x=scene();x.el('search').value='漢字';x.finish();x.flush();
 assert.equal(x.el('search').value,'漢字');
 assert.equal(x.focused.length,0);assert.equal(x.cameras.length,0);
});
