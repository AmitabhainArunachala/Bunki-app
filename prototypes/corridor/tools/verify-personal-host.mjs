// Real packaged dictionary and shared host store, synthetic public passage.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium,webkit} from 'playwright-core';
import { openToday } from './navigation-runtime-support.mjs';
import {fixture,enrichmentFixture} from './personal-fixture.mjs';
import {waitForAppRecord} from './record-test-support.mjs';
import {resolveCorridorEvidence,resolveCorridorSite} from '../../../scripts/resolve-corridor-site.mjs';
const root=resolveCorridorSite();
const evidence=resolveCorridorEvidence(),runId=process.env.KAIRO_GATE_RUN_ID||randomUUID();
const identity=JSON.parse(readFileSync(path.join(root,'build-identity.json')));
let receiptResult=null,receiptError=null,browser;
const browserName=process.env.PERSONAL_HOST_BROWSER||'chromium';
let releaseDictionary;
let dictionaryPending=false;
const dictionaryWait=new Promise(resolve=>{releaseDictionary=resolve;});
const server=createServer(async(req,res)=>{try{
 const requestPath=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const f=path.resolve(root,'.'+(requestPath.endsWith('/')?requestPath+'index.html':requestPath));
 if(!f.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 if(requestPath.endsWith('/dict-v2/index.json')){dictionaryPending=true;await dictionaryWait;}
 const data=await readFile(f);
 res.setHeader('Content-Type',({'.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(f)]||'application/octet-stream');
 res.end(data);
}catch{res.writeHead(404);res.end('missing');}});
try {
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`;
assert(['chromium','webkit'].includes(browserName),'Unknown host browser');
browser=await (browserName==='webkit'?webkit:chromium).launch({headless:true,...(browserName==='chromium'&&process.env.PERSONAL_CHROMIUM?{executablePath:process.env.PERSONAL_CHROMIUM}:{})});
// Read committed rows independently of the host's in-memory publication. The
// legacy localStorage record is no longer the shared learner write target.
async function sharedRecord(page) {
 return JSON.parse(await page.evaluate(async()=>{
  const binding=JSON.parse(localStorage.getItem('kairo-local-record-binding-v1'));
  if(!binding?.databaseName)throw new Error('The shared learner installation has not opened');
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open(binding.databaseName);
   request.onupgradeneeded=()=>{request.transaction.abort();reject(new Error('Expected an existing shared learner database'));};
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  try {
   const rows=await new Promise((resolve,reject)=>{
    const tx=db.transaction('kairo_replication_rows','readonly');
    const request=tx.objectStore('kairo_replication_rows').getAll();
    tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);
   });
   const document=rows.filter(row=>row.kind==='document').map(row=>JSON.parse(row.text))
    .find(row=>row.collection==='learner-record'&&row.id==='current');
   if(!document)throw new Error('No committed shared learner record');
   return JSON.stringify(document.value);
  } finally {db.close();}
 }));
}
 const page=await browser.newPage({viewport:{width:390,height:844}}), errors=[],reqs=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>reqs.push({url:r.url(),method:r.method()}));
 await page.goto(origin+'/?deck=personal');
 const data=await fixture();data.enrichment=await enrichmentFixture(data);
 await page.locator('.pc-file').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await page.locator('[data-action="confirm-import"]').click();await page.locator('[data-card]').waitFor();
 assert.equal(reqs.filter(r=>/\/data\/share_alike\/(dict\.json|dict-v2\/)/u.test(r.url)).length,0,'the assessment front loads no dictionary');
 assert.equal(dictionaryPending,false,'the assessment front starts no full-dictionary worker request');
 const before=await page.evaluate(async id=>{window.privateRoot=document.querySelector('.pc');const {openStore}=await import('./decks/personal/store.mjs');let s=await openStore();let r=await s.get(id);s.close();return {id:document.querySelector('[data-card]').dataset.card,progress:JSON.stringify(r.progress)};},data.id);
 await page.locator('[data-action="reveal"]').click();await page.locator('.pc-japanese [data-lookup]').first().waitFor();
 await page.locator('.pc-answer-tools [data-lookup]').filter({hasText:'図書館'}).first().click();await page.locator('#sheet').waitFor();
 assert.equal(await page.locator('#sheet .headword').innerText(),'図書館');
 assert.equal(await page.locator('#sheet .gloss').first().isVisible(),false);
 await page.locator('.personal-dictionary-meaning > summary').click();assert((await page.locator('#sheet .senses').innerText()).includes('library'));
 assert.equal((await sharedRecord(page)).taken.length,0,'dictionary lookup does not enroll a card');
 // S · the page keeps through its one Save in the bar (#sheet-take), its menu a drawer under the bar; it pinned the foot's #take
 // and a list popover that opened only on request. SAVE (2026-11-11, ask first, save second): the press opens the chooser
 // (Review, his lists, New list…) and keeps nothing; the pick of Review keeps the word and closes it
 await page.locator('#sheet-take').click();
 await page.locator('#vocabulary-list-popover.is-drawer.is-chooser').waitFor();
 assert.equal((await sharedRecord(page)).taken.length,0,'the press alone keeps nothing');
 assert.equal(await page.locator('#take-chooser, #take-save, #take').count(),0,'the page has one Save, and its chooser is the one menu');
 await page.locator('#vocabulary-list-popover.is-drawer #mini-review').click();
 await page.locator('#sheet-take[aria-pressed="true"]').waitFor();
 await page.locator('#vocabulary-list-popover').waitFor({state:'detached'});
 const savedWord=(await sharedRecord(page)).taken.find(t=>t.t==='word'&&t.id==='図書館');
 assert(savedWord,'one tap saves the canonical word to the shared learner record');
 assert.equal(savedWord.started,undefined,'the host dictionary saves without starting reviews');
 assert.equal(savedWord.from,null);assert.equal(savedWord.ctx,undefined);assert.equal(savedWord.sourceContextRef,undefined);
 // S · the lists live in the one Save's menu (it pinned the foot's "Add to list…", #personal-add-list): Saved ✓ opens it,
 // and its New list… asks the name once (after the Save's breath, SAVE_PRESS_MS: a second press within it is the same press)
 await page.waitForTimeout(650);
 await page.locator('#sheet-take').click();
 await page.locator('#vocabulary-list-popover.is-drawer #vocabulary-list-new').click();
 await page.locator('#vocabulary-list-name').fill('Synthetic host list');
 await page.locator('#sheet .dictionary-opening').waitFor();
 assert(dictionaryPending,'the full dictionary is still loading when the list draft is entered');
 releaseDictionary();await page.locator('#sheet .dictionary-opening').waitFor({state:'detached'});
 assert.equal(await page.locator('#vocabulary-list-name').inputValue(),'Synthetic host list','a background dictionary refresh must preserve the typed list name');
 // SAVE (2026-11-11): New list… makes the list and moves the saved word onto it in one act; the Save names the place
 await page.locator('#vocabulary-list-create').click();
 await page.waitForFunction(()=>!document.getElementById('vocabulary-list-popover')||/\S/u.test(document.querySelector('#vocabulary-list-popover .vocabulary-list-status')?.textContent||''));
 assert.equal(await page.locator('#vocabulary-list-popover').count(),0,`the pick makes the list and closes the chooser: ${await page.locator('#vocabulary-list-popover .vocabulary-list-status').textContent().catch(()=>'')}`);
 for(let i=0;i<120&&!((await sharedRecord(page)).lists?.['Synthetic host list']||[]).some(t=>t.id==='図書館');i++)await page.waitForTimeout(250);
 const canonical=await sharedRecord(page);
 assert(canonical.taken.some(t=>t.id==='図書館'));assert(canonical.lists['Synthetic host list'].some(t=>t.id==='図書館'));
 assert.equal(canonical.taken.filter(t=>t.t==='word'&&t.id==='図書館').length,1,'adding a list does not duplicate the saved card');
 assert.deepEqual(canonical.taken.find(t=>t.t==='word'&&t.id==='図書館'),savedWord,'list membership preserves the saved card');
 assert.deepEqual(canonical.srs,{});assert.deepEqual(canonical.revlog,[]);
 // S · this pressed Escape in the old popover's always-open name field. SAVE (2026-11-11): the pick closes the chooser and
 // gives the keyboard back to the Save that asked
 await page.locator('#vocabulary-list-popover').waitFor({state:'detached'});
 await page.waitForFunction(()=>document.activeElement?.id==='sheet-take');
 await page.locator('[data-kanjirow="図"]').click();await page.locator('#sheet[data-node="kanji:図"]').waitFor();await page.locator('#sheet-back').click();await page.locator('#sheet[data-node="word:図書館"]').waitFor();
 await page.goBack();await page.locator('#sheet').waitFor({state:'detached'});
 assert.equal(new URL(page.url()).searchParams.get('deck'),'personal');
 const after=await page.evaluate(async id=>{const {openStore}=await import('./decks/personal/store.mjs');let s=await openStore();let r=await s.get(id);s.close();return {sameRoot:window.privateRoot===document.querySelector('.pc'),id:document.querySelector('[data-card]').dataset.card,progress:JSON.stringify(r.progress),inert:document.querySelector('.pc').inert};},data.id);
 assert(after.sameRoot);assert.equal(after.id,before.id);assert.equal(after.progress,before.progress);assert.equal(after.inert,false);
 await page.locator('.pc-answer-tools [data-lookup]').filter({hasText:'にあたって'}).first().click();await page.locator('#sheet[data-node^=\"grammar:\"]').waitFor();
 const grammarId=(await page.locator('#sheet').getAttribute('data-node')).slice('grammar:'.length);
 // S · the lists live in the one Save's menu (it pinned #personal-add-list). SAVE (2026-11-11): the press opens the chooser
 // and keeps nothing; the pick of the list keeps the point and puts it there in one act, and the Save names the place
 await page.locator('#sheet-take').click();
 await page.locator('#vocabulary-list-popover.is-drawer').waitFor();await page.locator('#vocabulary-list-popover .save-place[data-list="Synthetic host list"]').click();
 await page.locator('#sheet-take[aria-pressed="true"]').waitFor();
 for(let i=0;i<120&&!((await sharedRecord(page)).lists?.['Synthetic host list']||[]).some(t=>t.t==='grammar'&&t.id===grammarId);i++)await page.waitForTimeout(250);
 const grammarSaved=await sharedRecord(page);
 const grammarCard=grammarSaved.taken.find(t=>t.t==='grammar'&&t.id===grammarId);
 assert(grammarCard);assert.equal(grammarCard.started,undefined);assert.equal(grammarCard.from,null);
 assert(grammarSaved.lists['Synthetic host list'].some(t=>t.t==='grammar'&&t.id===grammarId));
 assert.deepEqual(grammarSaved.srs,{});assert.deepEqual(grammarSaved.revlog,[]);
 // SAVE (2026-11-11): the pick closed the chooser and the keyboard is back on the Save (the name field was never opened)
 await page.locator('#vocabulary-list-popover').waitFor({state:'detached'});
 await page.waitForFunction(()=>document.activeElement?.id==='sheet-take');
 await page.setViewportSize({width:1440,height:900});
 // S · the one Save toggles its own menu (it pinned #personal-add-list's popover): a press on Saved ✓ opens it, the next press
 // folds it — after the Save's breath (SAVE_PRESS_MS: a second press within it is the same press)
 await page.locator('#sheet-take').click();await page.locator('#vocabulary-list-popover').waitFor();
 await page.waitForTimeout(650);
 await page.locator('#sheet-take').click();
 assert.equal(await page.locator('#vocabulary-list-popover').count(),0,'pressing Save again folds its own menu');
 assert.equal(await page.locator('#sheet-take').getAttribute('aria-expanded'),'false');
 await page.setViewportSize({width:390,height:844});
 await page.locator('#sheet').press('Escape');await page.locator('#sheet').waitFor({state:'detached'});
 const finalProgress=await page.evaluate(async id=>{const {openStore}=await import('./decks/personal/store.mjs');const store=await openStore();try{return JSON.stringify((await store.get(id)).progress);}finally{store.close();}},data.id);
 assert.equal(finalProgress,before.progress,'word, grammar and list capture leave personal assessment history unchanged');
 assert.equal(reqs.filter(r=>/\/data\/articles\/index\.json$/u.test(new URL(r.url).pathname)).length,0,'the private deck loads no article index');
 // Start and grade the shared word through Today, then revisit the private collection.
 await page.goto(origin+'/?entry=shelf&ui=bi');
 await page.waitForFunction(()=>document.body.dataset.ready==='1');
 if(await page.locator('#ginga-symbol').isVisible()){
  await page.locator('#ginga-symbol').press('Enter');await page.locator('.bubble-shelf').click();
 }
 await openToday(page);
 await page.locator('[data-srs-start="word:図書館"]').first().click();
 await page.locator('#review-start:not([disabled])').click();
 await page.locator('#reveal').click();await page.locator('.grade.g-easy').click();
 const graded=await waitForAppRecord(page,r=>r.revlog.length===1);
 const word=graded.taken.find(row=>row.id==='図書館');
 await page.goto(origin+'/?deck=personal');
 await page.locator(`[data-open=${JSON.stringify(data.id)}]`).click();
 await page.locator('[data-action="reveal"]').click();
 await page.locator('.pc-answer-tools [data-lookup]').filter({hasText:'図書館'}).first().click();
 await page.locator('#sheet-take[aria-pressed="true"]').click();
 await page.locator('#vocabulary-list-popover.is-drawer #save-chooser-remove').click();
 await waitForAppRecord(page,r=>!r.taken.some(row=>row.id==='図書館'));
 await page.locator('#reader-toast-action').evaluate(button=>{button.click();button.click();});
 const restored=await waitForAppRecord(page,r=>r.taken.some(row=>row.id==='図書館'));
 await page.waitForFunction(()=>document.querySelector('#reader-toast')?.textContent.includes('Undone'));
 assert.deepEqual(restored.taken.find(row=>row.id==='図書館'),word,'Undo restores the exact original card');
 assert.deepEqual(restored.srs,graded.srs);assert.deepEqual(restored.revlog,graded.revlog);assert.deepEqual(restored.suspended,graded.suspended);
 await page.waitForTimeout(650);
 await page.locator('#sheet-take[aria-pressed="true"]').click();
 await page.locator('#vocabulary-list-popover.is-drawer #save-chooser-remove').click();
 const removed=await waitForAppRecord(page,r=>!r.taken.some(row=>row.id==='図書館'));
 await page.waitForTimeout(650);
 await page.locator('#sheet-take[aria-pressed="false"]').click();
 await page.locator('#vocabulary-list-popover.is-drawer #mini-review').click();
 const resaved=await waitForAppRecord(page,r=>r.taken.some(row=>row.id==='図書館'));
 assert.equal(resaved.taken.find(row=>row.id==='図書館').started,undefined);
 assert(Number.isFinite(resaved.suspended['word:図書館']),'An ordinary re-save keeps the retained schedule rested');
 assert.deepEqual(resaved.srs,graded.srs);assert.deepEqual(resaved.revlog,graded.revlog);
 await page.locator('#reader-toast-action').click();
 const undoResave=await waitForAppRecord(page,r=>!r.taken.some(row=>row.id==='図書館'));
 assert.deepEqual(undoResave.taken,removed.taken);
 assert.deepEqual(undoResave.suspended,removed.suspended,'Undo of Save clears the pause added by that Save');
 assert.deepEqual(undoResave.deepWords,removed.deepWords);
 assert.deepEqual(undoResave.srs,removed.srs);assert.deepEqual(undoResave.revlog,removed.revlog);
 assert(reqs.every(r=>r.method==='GET'));assert(reqs.every(r=>r.url.startsWith(origin)||r.url.startsWith('data:')));assert.deepEqual(errors,[]);
 receiptResult={status:'PASS',realCoreDictionary:true,sharedRememberAndNamedList:true,oneTapSave:true,optionalListPopover:true,addToListPointerToggle:true,dictionaryRefreshPreservesListDraft:true,saveLeavesReviewUnstarted:true,undoRestoresPriorSchedule:true,resaveLeavesPriorScheduleRested:true,recursiveKanjiBack:true,privateRootAndAssessmentPreserved:true,englishDeliberateReveal:true,frontLoadsNoDictionary:true,requestsAllSameOriginGet:true,deviceBackClosesHost:true,sharedGrammarCapture:true,errors};
}catch(error){receiptError=String(error.stack||error);process.exitCode=1;}finally{
 const receipt={...receiptResult,schemaVersion:2,runId,status:receiptError?'FAIL':receiptResult?.status||'FAIL',error:receiptError,completed:!!receiptResult&&!receiptError,
  engine:browserName,browserVersion:browser?.version()||null,artifactSha256:identity.artifactSha256,gitSha:identity.gitSha,
  verifierSha256:createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex')};
 writeFileSync(path.join(evidence,'personal-host.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt,null,2));
 releaseDictionary();await browser?.close();if(server.listening)await new Promise(r=>server.close(r));
}
