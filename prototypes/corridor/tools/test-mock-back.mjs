// The catalogue's real launches, back dispatcher, Escape and device Back.
// Only the surrounding screen, geometry, event targets and history are synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../corridor.js', import.meta.url), 'utf8');
function section(first, next) {
  const at = source.indexOf(first), end = source.indexOf(next, at + first.length);
  assert.ok(at >= 0 && end > at, first);
  return source.slice(at, end);
}
const fn = name => section('function ' + name + '(', '\n}') + '\n}';
const script = [
  'let assessmentDoor = null;',
  ...['back', 'barBack', 'keepScroll'].map(fn),
  section('function openAssessmentDoor(', 'function createAssessmentRoom('),
  section('let walkArmed = false;', '/** A test question'),
  '({ openAssessmentDoor, assessmentLeaveVisit, button: barBack("back", null, back) })',
].join('\n');

function room(places = false) {
  const listeners = {}, listen = (type, cb) => { listeners[type] = cb; };
  const S = { view: 'shelf', stack: [], navigationReturns: [], shelfScroll: 117 };
  const window = { innerHeight:844, innerWidth:390, scrollY:0, scrollTo(_, y){ this.scrollY = y; } };
  const history = { state:null, pushState(value){ this.state = value; } };
  const h = { S, window, screen:'.exam-levels', focus:null, top:208, exits:[] };
  const ctx = {
    S, window, history, addEventListener:listen, location:{href:'about:blank'},
    worldPickerEls:null, ladderVisit:null, ladderReturning:null, foldWordLadder:()=>false,
    receivedPracticeSelection:null, mockHistoryBrowse:false, mockPending:null, assessmentV2Pending:false,
    olderStartToken:null, roomTransitionUpdating:false, placesLayout:()=>places,
    recordEpoch:1, recordReady:n=>n===ctx.recordEpoch, keepNavigationReturn:destination=>{
      S.navigationReturns.push({ destination, view:S.view, y:window.scrollY });
    },
    returnFromNavigation(){
      const frame = S.navigationReturns.at(-1);
      if (frame?.destination !== S.view) return false;
      S.navigationReturns.pop(); S.view=frame.view; ctx.render(); window.scrollTo(0,frame.y);
      h.focus='reference'; return true;
    },
    leaveMockRun(){ h.exits.push('attempt'); },
    closePracticeHistory(){ h.exits.push('history'); },
    leaveReceivedPractice(){ h.exits.push('received'); },
    roomTransition(change){
      const apply=()=>{ctx.roomTransitionUpdating=true;try { change(); } finally {ctx.roomTransitionUpdating=false;}};
      if (h.defer) h.finish=apply;
      else apply();
    },
    document:{ addEventListener:listen, querySelector(q) {
      if (q.startsWith('dialog[')) return h.dialog;
      if (S.view==='mock') return !!h.screen && q.includes(h.screen);
      const target = S.view==='shelf' ? '#mock-link' : 'main [data-study-door="mock"]';
      assert.equal(q,target);
      return {
        focus(o){ assert.equal(o.preventScroll,true); h.focus=q; },
        getBoundingClientRect:()=>({top:h.top,bottom:h.top+48}),
      };
    }},
    biLabel:()=>({dataset:{},addEventListener:listen}),
    render(){window.scrollTo(0,0);h.focus=null;ctx.syncWalkSentinel();},
  };
  const api = runInNewContext(script,ctx,{timeout:1000});
  h.ctx=ctx;
  h.enter=(from,y=813)=>{
    S.view=from;window.scrollY=y;
    api.openAssessmentDoor({currentTarget:{getBoundingClientRect:()=>({top:208})}});
    assert.equal(S.view,'mock'); assert.equal(window.scrollY,0);
    return api.assessmentLeaveVisit();
  };
  h.run=(action,options={})=>{
    if(action==='button') listeners.click({detail:1});
    else if(action==='history'){history.state=null;listeners.popstate();}
    else {
      let prevented=false;
      listeners.keydown?.({key:'Escape',preventDefault(){prevented=true;},...options});
      return prevented;
    }
  };
  h.armed=()=>history.state?.bunkiWalk?.v;
  return h;
}

for (const [from,places] of [['dojo',false],['tests',true],['shelf',false],['shelf',true],['levels',false],['levels',true]]) {
  for (const action of ['button','history','Escape']) test([from,places?'places':'classic',action].join(' '),()=>{
    const h=room(places);
    h.enter(from);
    const used=h.run(action);
    assert.equal(h.S.view,from);
    assert.equal(h.window.scrollY,813);
    assert.equal(h.focus,from==='levels'?'reference':from==='shelf'?'#mock-link':'main [data-study-door="mock"]');
    assert.equal(h.S.navigationReturns.length,0);
    assert.equal(h.armed(),1);
    assert.deepEqual(h.exits,[]);
    if(action==='Escape') assert.equal(used,true);
  });
}

test('the older list also returns to the exact opener after a layout shift',()=>{
  const h=room();h.screen='select.learning-level';h.enter('dojo');h.top+=18;
  h.run('button');assert.equal(h.S.view,'dojo');assert.equal(h.window.scrollY,831);
});

test('a stale transition cannot walk out of a different launch, record, sheet or confirmation',()=>{
  for(const replace of [h=>h.enter('shelf'),h=>h.ctx.recordEpoch++,h=>h.S.stack.push({}),h=>h.screen='.exam-confirm']){
    const h=room();h.enter('dojo');h.defer=true;h.run('button');replace(h);h.finish();
    assert.equal(h.S.view,'mock');assert.equal(h.focus,null);
  }
});

test('active and completed attempts, history and received records own their exits',()=>{
  for(const [route,expected] of [['active','attempt'],['done','attempt'],['past','history'],['received','received']]){
    const h=room();h.enter('dojo');
    if (route==='active') h.S.assessmentLibrary={activeAttemptId:'x'};
    if (route==='done') h.S.mockHistoryAttemptId='x';
    if (route==='past') h.ctx.mockHistoryBrowse=true;
    if (route==='received') h.ctx.receivedPracticeSelection={};
    assert.equal(h.run('Escape'),false);
    h.run('button');assert.deepEqual(h.exits,[expected]);assert.equal(h.focus,null);
  }
  for (const screen of ['.exam-confirm','.exam-question','.exam-result','.exam-history']){
    const h=room();h.enter('dojo');h.screen=screen;
    assert.equal(h.run('Escape'),false);assert.equal(h.S.view,'mock');
    h.run('button');assert.equal(h.focus,null);
  }
});

// A mounted, dormant studio must never own another room's Back.
const studioSource = readFileSync(new URL('../poster/poster-practice.mjs', import.meta.url),'utf8');
test('An abandoned stroke load cannot cover the catalogue or steal a reader return', async () => {
  const take = (a,b) => {
    const begin = studioSource.indexOf(a), end = studioSource.indexOf(b, begin+a.length);
    assert.ok(begin > 0 && end > begin, a);
    return studioSource.slice(begin,end);
  };
  const calls=[], loads=[], attrs=new Map(), overlay={
    classList:{add(){},remove(){}},
    setAttribute:(key,v)=>attrs.set(key,v), removeAttribute:key=>attrs.delete(key),
  };
  const harness = [
    'let strict10Only=false;',
    take('  const overlay = document.createElement(', '  let openState ='),
    take('  let openState =',';')+';',
    take("  async function open(ch = ", '  return {\n    open,'),
    '({open, close})',
  ].join('\n');
  const studio = runInNewContext(harness, {
    root:{append(){}},document:{createElement:()=>overlay}, data:{byChar:new Set(['文','空'])},
    loadStrokeAtlas:()=>new Promise(ok=>loads.push(ok)),clearTimers(){},
    resetKanjiSession:k=>calls.push(k),render(){}, onPracticeMutated(){},
  });
  const closed = () => {
    assert.equal(overlay.hidden,true);
    assert.equal(attrs.has('aria-modal'),false);
  };
  closed();
  const first=studio.open('文');studio.close();loads.shift()();await first;
  closed();assert.deepEqual(calls,[]);
  const second=studio.open('文'), last=studio.open('空');
  loads.pop()();await last;
  assert.equal(overlay.hidden,false);
  assert.equal(attrs.get('aria-modal'),'true');
  loads.shift()();await second;
  assert.deepEqual(calls,['空']);
  studio.close();closed();
});

test('Both modal guards ignore hidden dialogs and honor visible dialogs', () => {
  const handoff = fn('readerTicketOverlay');
  const mock = section('function assessmentCatalogueVisit()', 'function createAssessmentRoom(');
  for (const source of [handoff,mock])
    assert.ok(source.includes('[role="dialog"][aria-modal="true"]:not([hidden]):not([aria-hidden="true"])'));
});

test('never swallow a native, layered, reserved or unowned Escape',()=>{
  for(const change of [h=>h.dialog=true,h=>h.S.navOpen=true,h=>h.ctx.recordEpoch++,h=>h.ctx.mockPending=true,
    h=>h.ctx.olderStartToken={},h=>h.ctx.assessmentV2Pending=true,h=>h.S.assessmentLibraryV2={activeAttemptId:'a'}]){
    const h=room();h.enter('dojo');change(h);
    assert.equal(h.run('Escape'),false);assert.equal(h.S.view,'mock');
  }
  const h=room();h.enter('dojo');
  for(const event of [{isComposing:true},{repeat:true},{defaultPrevented:true},{target:{closest:()=>true}}])
    assert.equal(h.run('Escape',event),false);
  assert.equal(h.S.view,'mock');
  const direct=room();direct.S.view='mock';
  assert.equal(direct.run('Escape'),false);direct.run('button');
  assert.equal(direct.S.view,'shelf');assert.equal(direct.focus,null);
});
