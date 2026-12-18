// Exercise the actual private corridor.js hunk, replacing the two lazy imports with explicit fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {levelCode} from '../../prototypes/corridor/modules/learning-level.mjs';
const app=readFileSync(new URL('../../prototypes/corridor/corridor.js',import.meta.url),'utf8');
const start=app.indexOf('let posterReady = null;');
const end=app.indexOf("if (typeof window !== 'undefined' && !window.__CORRIDOR_BUNDLE__) {",start);
assert.ok(start>=0&&end>start);
function declaration(prefix) {
  const a=app.indexOf(prefix), b=app.indexOf('\n}',a);
  assert.ok(a>=0 && b>a,prefix);
  return app.slice(a,b+2);
}
const source=[declaration('const KATA_TO_HIRA_OFFSET ='),declaration('const KANA_VOWEL_ROWS ='),
  declaration('function discoveryWordGrade('),app.slice(start,end)].join('\n');
assert.match(app,/if \(!over && stillHome\(\)\) \{[\s\S]{1,280}navStation\('nav-chart'[\s\S]{1,280}navStation\('nav-wall'/u);
function host(lang='bi'){
  const log=[], initial={isConnected:true}, S={ready:true,lang,view:'drift',stack:[],navigationDepartures:0};
  const D={kanji:{文:{}},dict:{沸騰:{r:'ふっとう'},文:{r:'ふみ',jlpt:2}},words:{文:{r:'ぶん',jlpt:4},入口:{r:'いりぐち'}}};
  const entries=[];
  const context={
    levelCode,entries,
    S,D,recordEpoch:1,window:{__bunkiSkyApp:{state:'gave-back'},__SKY__:null,
      __BUNKI_OPEN_ENTRY:{has:(kind,text)=>!!D.kanji[text]||!!D.dict[text],open:(kind,key,reading,current)=>{
        entries.push({kind,key,reading,current});
        return log.push(kind+' '+key);
      }}},
    document:{getElementById:()=>initial,documentElement:{hasAttribute:()=>false},querySelector:()=>null},
    closeGateMenu:()=>{S.navOpen=false;log.push('close')},
    bi:()=>S.lang==='bi',tx:(ja,en)=>S.lang==='bi'?en:ja,showReaderToast:s=>log.push(s),
    lookup:key=>D.dict[key],posterHost:()=>({}),
    load:async id=>{
      log.push(id);
      if(id==='wall')return{mountKanjiPoster:()=>({open:()=>log.push('wall open')})};
      if(context.blocked)throw Error('fixture refused');
      return{showStillChart:async o=>{context.chart=o;log.push('chart open')}};
    }
  };
  const isolated=source.replace("import('./poster/poster-app.mjs')","load('wall')").replace("import('./sky/star7/chart-still.mjs')","load('chart')");
  assert.equal(isolated.includes('import('),false);
  vm.runInNewContext(isolated,context,{timeout:300});
  return {S,context,log,initial};
}
test('No chart or Wall door on working 3D, unrelated room, active page or frozen bundle',async()=>{
  for(const mutate of [
    h=>h.context.window.__SKY__={},h=>h.context.window.__bunkiSkyApp.state='mounted',
    h=>h.context.window.__bunkiSkyApp.state='loading',h=>h.context.window.__CORRIDOR_BUNDLE__=true,
    h=>h.S.view='reader',h=>h.S.view='tray',h=>h.S.stack.push({}),h=>h.S.ready=false]){
    const h=host();mutate(h);assert.equal(h.context.stillHome(),false);
    await h.context.openStillDoor('chart');await h.context.openStillDoor('wall');assert.equal(h.log.length,0);
  }
});
test('Wall reuses its mount. Opening the chart alone imports the chart, in the selected language',async()=>{
  for(const lang of ['ja','bi']){
    const {context:c,log}=host(lang);assert.ok(c.stillHome());
    await c.bootKanjiPoster();await c.openStillDoor('wall');
    assert.deepEqual(log,['wall','close','wall open']);
    await c.openStillDoor('chart');assert.equal(c.chart.ja,lang==='ja');
    assert.equal(c.chart.reading('入口'),'いりぐち');assert.equal(c.chart.reading('文'),'ふみ');
    assert.equal(c.chart.grade('文','ふみ'),'N2');assert.equal(c.chart.grade('文','ぶん'),'N4');
    assert.equal(c.chart.grade('文','もじ'),'');
    assert.equal(c.chart.open({kind:'word',text:'文',reading:'ぶん'}),false);
    assert.equal(c.entries.length,0);
    assert.equal(c.chart.open({kind:'word',text:'沸騰',reading:'ふっとう'}),true);
    assert.equal(c.entries[0].reading,'ふっとう');
    assert.equal(c.entries[0].current,c.chart.current);
    assert.equal(c.chart.open({kind:'kanji',text:'文'}),true);
    assert.equal(c.chart.open({kind:'kanji',text:'丐'}),false);
    assert.deepEqual(log.slice(-2),['word 沸騰','kanji 文']);
  }
});
test('Delayed import cannot visit after changing owner, room, theme language, gate, serial or detour',async()=>{
  for(const mutate of [h=>h.context.recordEpoch++,h=>h.S.view='reader',h=>h.S.lang='ja',h=>h.initial.isConnected=false,
    h=>h.S.wordEntrySerial=1,h=>h.S.navigationDepartures++,h=>h.S.navOpen=true,h=>h.context.window.__SKY__={}]) {
    const h=host();const pending=h.context.openStillDoor('chart');mutate(h);await pending;
    assert.equal(h.log.includes('chart open'),false);
  }
});
test('The fallback passes the live visit into a cold dictionary request and preserves its refusal',async()=>{
  const {context:c}=host();
  await c.openStillDoor('chart');
  let waiting=true,calls=0;
  const active=()=>waiting && c.chart.current();
  c.window.__BUNKI_OPEN_ENTRY.open=async (kind,key,reading,current)=>{
    ++calls;
    assert.equal(current,active);
    assert.equal(current(),true);
    await Promise.resolve();
    return current();
  };
  const hit={kind:'word',text:'沸騰',reading:'ふっとう'};
  const pending=c.chart.open(hit,active);
  waiting=false;
  assert.equal(await pending,false);
  assert.equal(c.chart.open(hit,active),false);
  assert.equal(calls,1);
});
test('Failed lazy imports provide a localized return to Search and never draw a fake surface',async()=>{
  const {context,log}=host('ja');context.blocked=true;await context.openStillDoor('chart');
  assert.ok(log.at(-1).includes('検索'));
  assert.equal(context.chart,undefined);
});
