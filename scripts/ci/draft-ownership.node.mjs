// Detached Corridor bridge and real adapter, memory storage and invented data.
// No browser, service worker, account, disk journal or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import * as engine from '../../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import {renderStickyWordFooter,renderWordsInboxTabs} from '../../prototypes/corridor/modules/word-sheet.mjs';
import {createBunkiStudyAdapter,createStandaloneIntentJournal} from '../../prototypes/corridor/study-engine-adapter.mjs';

const read = path => readFileSync(new URL('../../prototypes/corridor/' + path,import.meta.url),'utf8');
const pin = JSON.parse(read('vendor/shared-study-engine/client/vendor/fsrs-pin.json'));
const src = read('corridor.js');
function declaration(name) {
  const a = src.indexOf('\nfunction ' + name + '(');
  const b = src.indexOf('\n}',a);
  assert.ok(a >= 0 && b > a,name);
  return src.slice(a,b+2);
}
const body = [
  "'use strict';",
  src.match(/^const nonEmptyString = .*$/m)[0],
  src.match(/^const KANA_VOWEL_ROWS = [^;]+;/m)[0],
  "const CORRIDOR_ENCOUNTERS_STORAGE_PREFIX = 'memory:', activeDraftJobs = new Map(), S = { taken: [] };",
  "const getBridgeStorageHandle = () => null, refreshBridgeUiSurfaces = () => {}, lookup = () => null;",
  "let recordEpoch = 0, recordDeparted = false, staleTab = false, storeSealed = false;",
  "const sharedHostState = {host:options.host,adapter:options.adapter,preview:false};",
  ...['assertSharedHostActive','isSharedHostClosed','buildReplicaCapturePayload','draftContentHash','normalizeMatchReading','kataToHira','kanaReadingKey',
    'isReplicaTaskKey','canonicalFallbackWordTaskKey','readAdapterCatalogEntries','resolveTargetTaskKeyDetailedFor',
    'resolveTargetTaskKeyFor','ownsActiveCardRequest','createBridgeForScope'].map(declaration),
  src.match(/^const pendingDraftChoices = .*$/m)?.[0] || '',
  src.includes('function savingDraftChoice(') ? declaration('savingDraftChoice') : "const savingDraftChoice=()=>null;",
  "const standaloneBridgeState = {}, sharedStudyOwnsIntents = () => !!globalThis.bunkiSharedStudyHost;",
  "const bridge = (options.adapter ? sharedHostState : standaloneBridgeState).bridge = createBridgeForScope(options);",
  "return {bridge, draftContentHash, replace: () => { sharedHostState.bridge = {...bridge}; }, saving: draft => savingDraftChoice(bridge,draft), displace: () => { sharedHostState.adapter = null; }, depart: () => { recordEpoch++; }};",
].join('\n');
const mount = compileFunction(body,['studyEngine','options','globalThis','document']);
const baseFields = {word:'齟齬',reading:'そご',meaning:'discrepancy',example:'意見に齟齬が生じた。',note:''};
const draftId = 'draft:sample', add = 'add-to-study', next = 'save-and-study-next';
const catalogKey = JSON.stringify(['catalog-1','vocabulary.read.v1','p-1']);
const catalog = [{taskKey:catalogKey,noteGuid:'catalog-1',contractId:'vocabulary.read.v1',passageId:'p-1',module:'n2',
  player:{deckId:'n2'},contentRevision:'r1',translationVerified:true,term:'開く',form:'開く',reading:'ひらく',
  meaning:'open',ja:'窓を開く。',en:'Open the window.'}];
const content = {pin,catalog,registry:{tasks:catalog,notes:[{noteGuid:'catalog-1',module:'n2'}],
  passages:[{passageId:'p-1',sourceJaSha256:'r1'}]}};
const settled = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return {promise,resolve}; };

async function fixture(t,fields=baseFields) {
  const disk = new Map();
  const at = Date.parse('2026-12-09T05:00:00Z');
  const identity = {learner:'test-bridge-demo',environment:'test-private',installation:'memory-1',mode:'fresh'};
  const calls = {created:0,writes:0,appended:[],sync:0};
  const block = {before:deferred(),after:deferred(),append:deferred(),update:deferred(),pause:false,
    waitAfter:false,waitAppend:false,waitUpdate:false,fail:false,closed:false};
  const storage = {
    getItem:key=>disk.get(key) ?? null,
    setItem(key,value) {
      if (block.fail && JSON.parse(value).entries.some(e=>e.type==='draft-confirm')) {
        block.fail = false; throw Error('simulated quota');
      }
      disk.set(key,String(value));
    },
  };
  let serial=0;
  const base=await createBunkiStudyAdapter({
    content,storage:engine.createMemoryAdapter(),intentStorage:storage,identity,now:()=>at,uuid:()=>'d-'+(++serial),
    initialize:async({store})=>{
      const event={v:4,id:'@server:1',learner:identity.learner,install:'@server',dseq:1,base:0,ts:at,
        epoch:0,policy:'nsrs-policy-v1',type:'permit-grant',data:{install:identity.installation,
          permitIds:['permit-1'],...engine.dayBounds(at,'Asia/Tokyo')}};
      await store.reconcile({events:[{seq:1,rt:at,authority:'server',event,bodyHash:engine.payloadHash(event)}],head:1});
    },
  });
  t.after(()=>base.backend.dispose());
  const journal=base.intentJournal;
  await base.backend.refresh();
  if (fields) await journal.updateDraftAsync(draftId,fields);
  const host={closed:()=>block.closed,requestCardDraft:async r=>({...baseFields,word:r.surface,reading:r.reading})};
  const window={bunkiSharedStudyHost:host};
  const intentJournal={
    ...journal,
    readDrafts() { return block.missing ? [] : journal.readDrafts(); },
    async updateDraftAsync(...args) {
      calls.writes++;
      if (block.waitUpdate) await block.update.promise;
      return journal.updateDraftAsync(...args);
    },
    async appendAsync(type,data) {
      calls.appended.push([type,data]);
      if (block.waitAppend) await block.append.promise;
      return journal.appendAsync(type,data);
    },
  };
  const backend={...base.backend,async createManualCard(fields) {
    calls.created++;
    if (block.pause) await block.before.promise;
    if (block.error) throw Error('manual rejected');
    const result=await base.backend.createManualCard(fields);
    if (block.waitAfter) await block.after.promise;
    return result;
  }};
  const adapter={...base,backend,intentJournal,platform:{...base.platform,syncIntents:()=>{calls.sync++;}}};
  const mounted=mount(engine,{scopeKey:'shared:test-private:test-bridge-demo',adapter,intentJournal,host},window,undefined);
  const bridge=mounted.bridge;
  const act=action=>bridge.dispatchIntentAction(action);
  const confirm=(disposition,id=draftId,extra={})=>act({type:'draft-confirm',draftId:id,disposition,...extra});
  const projection=()=>journal.readProjection();
  const raw=()=>journal.readDrafts().find(row=>row.draftId===draftId);
  const cards=()=>backend.catalogEntries().filter(e=>e.manual);
  const queue=()=>backend.queue().map(e=>e.taskKey);
  const commands=()=>journal.readEntries().filter(e=>e.type==='draft-confirm');
  const fsrs=()=>{
    const p=backend.readProjection();
    return JSON.stringify([p.introductions,p.permits,p.reviews,Object.values(p.tasks).filter(x=>x.card)]);
  };
  const before=fsrs();
  return {...mounted,adapter,backend,act,confirm,window,block,calls,journal,projection,raw,cards,queue,commands,
    checkFsrs:()=>assert.equal(fsrs(),before)};
}
for (const disposition of [add,next]) {
  test(disposition+' handles one physical creation and one command for overlapping presses',async t=>{
    const f=await fixture(t);
    f.block.pause=true;
    const first=f.confirm(disposition); await settled();
    const second=f.confirm(disposition); await settled();
    f.block.before.resolve();
    const [a,b]=await Promise.all([first,second]);
    assert.equal(f.calls.created,1);
    assert.equal(f.cards().length,1);
    assert.equal(f.commands().length,1);
    assert.equal(a.cmdId,b.cmdId);
    assert.equal(f.projection().drafts[draftId].disposition,disposition);
    f.checkFsrs();
  });
  for (const withdrawal of ['discard','save']) {
    test(withdrawal+' displaces '+disposition+' while creation is pending',async t=>{
      const f=await fixture(t);
      f.block.pause=true;
      const first=f.confirm(disposition); await settled();
      const last=f.confirm(withdrawal); await settled();
      const pending=f.commands().length;
      f.block.before.resolve();
      const [older,latest]=await Promise.all([first,last]);
      assert.equal(pending,0,'No success may precede the durable task key');
      const key=f.cards()[0].taskKey;
      assert.equal(f.projection().drafts[draftId].disposition,withdrawal);
      assert.equal(older,null);
      assert.equal(latest.data.taskKey,key);
      assert.equal(f.commands().length,1);
      assert.equal(f.calls.created,1);
      assert.equal(f.calls.sync,1);
      assert.ok(!f.queue().includes(key));
      assert.ok(!f.projection().pinnedTaskKeys.includes(key));
      f.checkFsrs();
    });
  }
  test(disposition+' retries a failed journal write without a second manual card',async t=>{
    const f=await fixture(t);
    f.block.fail=true;
    await assert.rejects(f.confirm(disposition),/simulated quota/);
    const key=f.cards()[0].taskKey;
    assert.ok(f.queue().includes(key));
    assert.equal(f.commands().length,0);
    const entry=await f.confirm(disposition);
    assert.equal(entry.data.taskKey,key);
    assert.equal(f.calls.created,1);
    assert.equal(f.commands().length,1);
    assert.deepEqual(f.projection().pinnedTaskKeys,disposition===next?[key]:[]);
    await f.act({type:'undo',targetCmdId:entry.cmdId});
    assert.equal(f.projection().drafts[draftId],undefined);
    assert.deepEqual(f.projection().pinnedTaskKeys,[]);
    f.checkFsrs();
  });
}

for (const [what,change] of Object.entries({
  'edited content': f=>f.journal.updateDraftAsync(draftId,{meaning:'another meaning'}),
  'replaced key': f=>f.journal.updateDraftAsync(draftId,{taskKey:catalogKey}),
  'new generation': f=>f.journal.updateDraftAsync(draftId,{status:'pending',requestCmdId:'replacement'}),
  'missing draft': f=>{ f.block.missing=true; },
  'different confirmation': f=>f.journal.appendAsync('draft-confirm',{draftId,disposition:'discard',taskKey:null,
    contentHash:engine.payloadHash({...baseFields,term:baseFields.word})}),
  'ended host': f=>{ f.block.closed=true; },
  'different host': f=>{ f.window.bunkiSharedStudyHost={}; },
  'displaced adapter': f=>f.displace(),
  'replaced bridge': f=>f.replace(),
  'different record': f=>f.depart(),
  'new journal': f=>{ f.adapter.intentJournal={}; },
  'rebound installation': f=>f.journal.rebindInstallation('memory-2'),
})) {
  test('no stale confirmation or draft write after '+what,async t=>{
    const f=await fixture(t);
    f.block.pause=true;
    const result=f.confirm(next); await settled();
    await change(f);
    const expected=[f.raw(),f.journal.readEntries()];
    f.block.before.resolve();
    const [done]=await Promise.allSettled([result]);
    if (done.status==='rejected') assert.match(done.reason.message,/shared-host-superseded/);
    else assert.equal(done.value,null);
    assert.equal(f.calls.created,1);
    assert.equal(f.calls.writes,0);
    assert.equal(f.calls.sync,0);
    assert.deepEqual(f.calls.appended,[]);
    assert.deepEqual([f.raw(),f.journal.readEntries()],expected);
    f.checkFsrs();
  });
}
for (const foreign of ['queue-pin','new-skip']) {
  test('a newer '+foreign+' controls a just-created manual card',async t=>{
    const f=await fixture(t);
    f.block.waitAfter=true;
    const result=f.confirm(next); await settled();
    const taskKey=f.cards()[0].taskKey;
    const claim=await f.journal.appendAsync(foreign,{taskKey});
    f.block.after.resolve();
    assert.equal(await result,null);
    assert.equal(await f.confirm('discard'),null);
    assert.equal(f.projection().taskStates[taskKey].cmdId,claim.cmdId);
    assert.equal(f.commands().length,0);
    assert.equal(f.calls.writes,0);
    f.checkFsrs();
  });
}
test('unrelated decisions remain independent while one creation is pending',async t=>{
  const f=await fixture(t);
  f.block.pause=true;
  const first=f.confirm(next); await settled();
  const other=await f.journal.appendAsync('queue-pin',{taskKey:catalogKey});
  f.block.before.resolve();
  const pin=await first;
  assert.equal(f.projection().taskStates[catalogKey].cmdId,other.cmdId);
  assert.equal(f.projection().taskStates[pin.data.taskKey].cmdId,pin.cmdId);
  f.checkFsrs();
});
test('real canceled generation cannot be confirmed by an older request',async t=>{
  const f=await fixture(t,null);
  const request=await f.act({type:'card-request',surface:baseFields.word,reading:baseFields.reading,
    contextSentence:baseFields.example});
  await f.bridge.whenDraftJobsIdle();
  const id='draft:'+request.cmdId;
  assert.equal(f.journal.readDrafts().find(row=>row.draftId===id)?.status,'ready');
  f.block.pause=true;
  const writes=f.calls.writes;
  const result=f.confirm(next,id); await settled();
  await f.journal.appendAsync('undo',{targetCmdId:request.cmdId});
  f.block.before.resolve();
  assert.equal(await result,null);
  assert.equal(await f.confirm(next,id),null);
  assert.equal(f.calls.created,1);
  assert.equal(f.commands().length,0);
  assert.equal(f.calls.writes,writes);
  f.checkFsrs();
});
test('duplicate rejected creates share their failure and allow a retry',async t=>{
  const f=await fixture(t);
  f.block.error=f.block.pause=true;
  const a=f.confirm(next), b=f.confirm(next);
  await settled();
  f.block.before.resolve();
  for (const result of await Promise.allSettled([a,b])) assert.match(result.reason.message,/manual rejected/);
  assert.equal(f.calls.created,1);
  assert.equal(f.commands().length,0);
  f.block.error=false;
  assert.ok((await f.confirm(next))?.cmdId);
  assert.equal(f.calls.created,2);
  assert.equal(f.cards().length,1);
  f.checkFsrs();
});
test('on retry after quota, a changed example belongs to a different manual card',async t=>{
  const f=await fixture(t);
  f.block.fail=true;
  await assert.rejects(f.confirm(add),/simulated quota/);
  const previous=f.cards()[0].taskKey;
  const example='両者の説明には齟齬がある。';
  await f.journal.updateDraftAsync(draftId,{example});
  const current=await f.confirm(next);
  assert.notEqual(current.data.taskKey,previous);
  assert.equal(f.cards().find(e=>e.taskKey===current.data.taskKey).ja,example);
  assert.deepEqual(f.projection().pinnedTaskKeys,[current.data.taskKey]);
  assert.equal(f.calls.created,2);
  f.checkFsrs();
});
test('unknown, duplicate, failed, and contradictory drafts fail closed',async t=>{
  const f=await fixture(t,null);
  assert.equal(await f.confirm(next),null);
  await f.journal.setDrafts([{...baseFields,draftId},{...baseFields,draftId,word:'別'}]);
  assert.equal(await f.confirm(next),null);
  await f.journal.setDrafts([{...baseFields,draftId,status:'failed'}]);
  assert.equal(await f.confirm(next),null);
  await f.journal.setDrafts([{...baseFields,draftId,contentHash:engine.payloadHash('other')}]);
  assert.equal(await f.confirm(next),null);
  assert.equal(f.calls.created,0);
  assert.equal(f.commands().length,0);
  f.checkFsrs();
});

test('only the owning draft can withdraw a pin whose catalog entry has gone',async t=>{
  const taskKey=JSON.stringify(['removed','vocabulary.read.v1','missing']);
  const f=await fixture(t,{...baseFields,taskKey});
  const prior=await f.journal.appendAsync('draft-confirm',{draftId,taskKey,disposition:next,
    contentHash:engine.payloadHash({...baseFields,term:baseFields.word})});
  assert.deepEqual(f.projection().pinnedTaskKeys,[taskKey]);
  const saved=await f.confirm('save');
  assert.notEqual(saved.cmdId,prior.cmdId);
  assert.deepEqual(f.projection().pinnedTaskKeys,[]);
  assert.deepEqual(f.projection().excludedTaskKeys,[taskKey]);
  assert.equal(f.calls.created,0);
  f.checkFsrs();
});
test('the same dropped tuple without a preceding confirmation cannot exclude a task',async t=>{
  const taskKey=JSON.stringify(['removed','vocabulary.read.v1','missing']);
  const {example,...fields}=baseFields;
  const f=await fixture(t,{...fields,taskKey,passage:{ja:example},sentenceJa:'別の文。'});
  const entry=await f.confirm('save');
  assert.deepEqual(entry.data,{draftId,disposition:'save',taskKey:null,
    contentHash:engine.payloadHash({...baseFields,term:baseFields.word})});
  assert.deepEqual(f.projection().excludedTaskKeys,[]);
  assert.equal(f.calls.created,0);
  f.checkFsrs();
});
test('existing catalog, zero creations, Undo and terminal Discard',async t=>{
  const {term:word,reading,meaning,ja:example}=catalog[0];
  const f=await fixture(t,{word,reading,meaning,example});
  const saved=await f.confirm('save');
  assert.equal(saved.data.taskKey,catalogKey);
  assert.ok(!f.queue().includes(catalogKey));
  await f.act({type:'undo',targetCmdId:saved.cmdId});
  assert.ok(f.queue().includes(catalogKey));
  const discarded=await f.confirm('discard');
  await f.act({type:'undo',targetCmdId:discarded.cmdId});
  assert.equal(f.projection().drafts[draftId].disposition,'discard');
  assert.equal(await f.confirm(next),null);
  assert.equal(f.calls.created,0);
  f.checkFsrs();
});
test('an unrelated tuple in the button cannot replace the draft reading',async t=>{
  const f=await fixture(t);
  const saved=await f.confirm(add,draftId,{taskKey:catalogKey});
  assert.notEqual(saved.data.taskKey,catalogKey);
  assert.equal(f.cards()[0].reading,baseFields.reading);
  assert.equal(f.calls.created,1);
  f.checkFsrs();
});
test('a delayed confirmation cannot replace an independent pin or skip already on the task',async t=>{
  const f=await fixture(t,{word:catalog[0].term,reading:catalog[0].reading});
  await f.confirm(next);
  const other=await f.journal.appendAsync('new-skip',{taskKey:catalogKey});
  assert.equal(await f.confirm('discard'),null);
  assert.equal(f.projection().taskStates[catalogKey].cmdId,other.cmdId);
  assert.equal(f.commands().length,1);
  f.checkFsrs();
});
for (const [start,finish] of [[next,'discard'],['save',next],[add,next],[next,add]]) {
  test('a late '+finish+' while '+start+' is in immutable journal persistence',async t=>{
    const f=await fixture(t);
    f.block.waitAppend=true;
    const old=f.confirm(start); await settled();
    const final=f.confirm(finish); await settled();
    const submissions=f.calls.appended.length;
    f.block.append.resolve();
    const [a,b]=await Promise.all([old,final]);
    assert.equal(submissions,1);
    assert.equal(a,null);
    assert.equal(b.cmdId,f.projection().drafts[draftId].cmdId);
    assert.equal(f.projection().drafts[draftId].disposition,finish);
    assert.equal(f.commands().length,2);
    assert.equal(f.calls.created,1);
    assert.equal(f.calls.sync,1);
    assert.deepEqual(f.projection().pinnedTaskKeys,finish===next?[b.data.taskKey]:[]);
    f.checkFsrs();
  });
}

function renderChoices(f) {
  const doc={createElement:tag=>({
    tag,ownerDocument:doc,children:[],dataset:{},attrs:{},events:{},
    get childElementCount(){return this.children.length;},
    setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;},
    append(...items){this.children.push(...items);},addEventListener(k,cb){this.events[k]=cb;},
  })};
  const flatten=el=>[el,...el.children.flatMap(flatten)];
  const draft={...f.raw(),status:'ready'};
  const state={drafts:[draft],intentProjection:f.projection(),activeTab:'drafts'};
  const deps={savingDraftChoice:f.saving,onIntentAction:f.act};
  const inbox=renderWordsInboxTabs(doc.createElement('section'),state,deps);
  const footer=renderStickyWordFooter(doc,{...state,surface:draft.word,reading:draft.reading,
    eligibility:{existingDraftId:draftId}},deps);
  const nodes=[...flatten(inbox),...flatten(footer)];
  return {status:nodes.filter(el=>el.attrs.role==='status').map(el=>el.textContent),
    buttons:nodes.filter(el=>el.dataset.draftDisposition||el.dataset.wordAction?.startsWith('draft-'))};
}
test('the inbox and footer show the same pending choice, no early success and no reversal of Discard',async t=>{
  const f=await fixture(t);
  f.block.pause=true;
  const first=f.confirm(add); await settled();
  const initial=renderChoices(f);
  const last=f.confirm('discard'); await settled();
  const pending=renderChoices(f);
  const late=f.confirm(next);
  f.block.before.resolve();
  const [old,success,refused]=await Promise.all([first,last,late]);
  assert.deepEqual(initial.status,['Adding to study…','Adding to study…']);
  assert.ok(initial.buttons.some(button=>button.dataset.draftDisposition==='discard'));
  assert.deepEqual(pending.status,['Discarding…','Discarding…']);
  assert.equal(pending.buttons.length,0);
  assert.equal(old,null);
  assert.equal(refused,null);
  assert.equal(success.data.disposition,'discard');
  assert.equal(f.saving(f.raw()),null);
  assert.equal(f.commands().length,1);
  f.checkFsrs();
});

test('standalone draft retains the same fallback key, restores after Undo and refuses paired takeover',async t=>{
  const storage=new Map();
  const intentJournal=createStandaloneIntentJournal({
    storage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},storageKey:'test-standalone',
    learner:'test-standalone',installId:'test-device',now:()=>Date.parse('2026-12-09T05:00:00Z'),
  });
  t.after(()=>intentJournal.dispose());
  const window={};
  const {bridge}=mount(engine,{scopeKey:'standalone:test-standalone',intentJournal},window,undefined);
  const fields={draftId,word:'邂逅',reading:'かいこう',meaning:'chance encounter',sentenceJa:'思わぬ邂逅に胸が躍った。',status:'ready'};
  intentJournal.setDrafts([fields]);
  const taskKey='word:邂逅|かいこう';
  for (const disposition of [next,'save',add]){
    const data={type:'draft-confirm',draftId,taskKey,disposition};
    const [first,second]=await Promise.all([bridge.dispatchIntentAction(data),bridge.dispatchIntentAction(data)]);
    assert.equal(first.cmdId,second.cmdId);
    assert.equal(first.data.taskKey,taskKey);
    assert.equal(intentJournal.readProjection().drafts[draftId].disposition,disposition);
    await bridge.dispatchIntentAction({type:'undo',targetCmdId:first.cmdId});
    assert.equal(intentJournal.readProjection().drafts[draftId],undefined);
  }
  const before=intentJournal.readEntries();
  const pending=bridge.dispatchIntentAction({type:'draft-confirm',draftId,disposition:'discard',taskKey});
  window.bunkiSharedStudyHost={};
  assert.equal(await pending,null);
  assert.deepEqual(intentJournal.readEntries(),before);
});
