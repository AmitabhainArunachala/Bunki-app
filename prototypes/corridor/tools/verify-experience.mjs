/** Whole-user QA: clean context, visible controls, no internal mutators or HTTP mocks.
 * node prototypes/corridor/tools/verify-experience.mjs
 * KAIRO_SITE_DIR=/verified/site KAIRO_EVIDENCE_DIR=/external/evidence node ...
 * A bounded regression walk; this is not one of the 36 persistent full-product journeys.
 * --require-skip / EXPERIENCE_REQUIRE_SKIP=1 makes combined SKIP coverage required.
 * Evaluation is READ ONLY: storage/DOM observations, never application interaction.
 */
import { todayControl, visitRecord } from './navigation-runtime-support.mjs';
import { entryCloseSelector } from './sheet-navigation-support.mjs';
import { openShelfTools } from './shelf-tools-support.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { silenceBrowserAudio } from './browser-audio-silence.mjs';
import { readAppRecord, waitForAppRecord } from './record-test-support.mjs';
const ROOT=resolveCorridorSite();
const { selectPractice } = await import(pathToFileURL(resolve(ROOT, 'assessment-controller.mjs')).href);
const OUT=resolveCorridorEvidence();
const REQUIRE_SKIP=process.argv.includes('--require-skip')||process.env.EXPERIENCE_REQUIRE_SKIP==='1';
mkdirSync(resolve(OUT,'screenshots'),{recursive:true});
const started=new Date().toISOString();
const runId=started.replace(/[^0-9]/g,'').slice(0,14);
const checks=[],shots=[],errors=[],requests=[],observations=[];
const result={started,root:ROOT,method:'One clean primary context; normal Playwright input only. Read-only evaluate for evidence. No state staging. No fake HTTP responses.',checks,screenshots:shots,pageErrors:errors,observations,requiredSkip:REQUIRE_SKIP};
const identity=JSON.parse(readFileSync(resolve(ROOT,'build-identity.json'),'utf8'));
Object.assign(result,{revision:identity.gitSha,sourceDirty:identity.sourceDirty,artifactSha256:identity.artifactSha256,sourceAssetSha256:identity.sourceAssetSha256});
const trackedAssets=['index.html','corridor.js','corridor.css','drift-layer.js','drift-layer.css','reference-ui.js','reference-ui.css','reference-core.js','data/share_alike/reference-extra.json'];
result.assetHashes=Object.fromEntries(trackedAssets.map(f=>[f,createHash('sha256').update(readFileSync(resolve(ROOT,f))).digest('hex')]));
let server;
let base;
if(!base){const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'};
server=createServer((req,res)=>{const clean=decodeURIComponent((req.url||'/').split('?')[0]);const f=resolve(ROOT,'.'+(clean==='/'?'/index.html':clean));if(!f.startsWith(ROOT+sep)||!existsSync(f)){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});res.end(readFileSync(f));});await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}/`;}
result.url=base;
const executablePath=[process.env.CHROMIUM_PATH,'/home/user/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome','/opt/pw-browsers/chromium-1194/chrome-linux/chrome','/usr/bin/chromium'].filter(Boolean).find(existsSync);
const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,acceptDownloads:true});
await silenceBrowserAudio(context);
const page=await context.newPage();page.setDefaultTimeout(6500);
page.on('pageerror',e=>errors.push({at:new Date().toISOString(),error:String(e)}));
page.on('request',r=>{if(/anthropic|openai|generativelanguage/.test(r.url()))requests.push({url:r.url(),method:r.method()});});
page.on('dialog',async d=>{observations.push({type:'native-dialog',message:d.message()});if(!/^Restore saved words, lists, notes, learning records and /u.test(d.message())) await d.dismiss();});
let serial=0;
const sleep=ms=>page.waitForTimeout(ms);
const visible=async s=>await page.locator(s).first().isVisible().catch(()=>false);
// a door inside a closed menu, or inside the shelf's 学習ツール panel, is reached the way a learner reaches it: open the menu or
// the panel's one Tools button (shared helper), then the door
const click=async s=>{const target=page.locator(s).first();const where=await target.evaluate(n=>{const menu=n.closest('details');if(menu&&!menu.open)menu.querySelector(':scope > summary')?.click();return n.closest('#shelf-tools-panel')?'tools':'';});if(where==='tools')await openShelfTools(page);await target.click();await sleep(280);};
const role=async name=>{await page.getByRole('button',{name}).first().click();await sleep(280);};
const text=()=>page.locator('body').innerText();
const state=async()=>{const s=await readAppRecord(page);return Object.fromEntries(['taken','srs','revlog','obslog','lessonsDone','mockDone','assessmentLibrary','lists','suspended'].map(k=>[k,s[k]??(k==='taken'||k.endsWith('log')?[]:{})]));};
const submittedAttempts=s=>(s.assessmentLibrary?.attempts||[]).filter(attempt=>attempt.status==='submitted');
const debt=s=>JSON.stringify({taken:s.taken,srs:s.srs,revlog:s.revlog,suspended:s.suspended});
const flush=()=>writeFileSync(resolve(OUT,'results.json'),JSON.stringify({...result,updated:new Date().toISOString()},null,2)+'\n');
function note(id,status,expected,observed,extra={}){const c={id,status,expected,observed,...extra};checks.push(c);console.log(`${status.toUpperCase()} ${id}: ${observed}`);flush();return c;}
async function check(id,expected,fn){try{const obs=await fn();note(id,'pass',expected,typeof obs==='string'?obs:'Observed expected outcome');return true;}catch(e){note(id,'fail',expected,String(e).split('\n').slice(0,8).join('\n'));return false;}}
async function shot(name,expected,observed='Captured actual visible state; visual review pending',status='recorded'){
 const file=`screenshots/${runId}-${String(++serial).padStart(2,'0')}-${name}.png`;await page.screenshot({path:resolve(OUT,file),fullPage:false});
 const info=await page.evaluate(()=>({viewport:{width:innerWidth,height:innerHeight},documentWidth:document.documentElement.scrollWidth,scrollY,theme:document.documentElement.dataset.theme||'hokusai',view:document.body.dataset.view||document.body.className,focus:{id:document.activeElement?.id,tag:document.activeElement?.tagName,text:document.activeElement?.textContent?.slice(0,60)}}));
 shots.push({file,name,expected,observed,status,...info});flush();return file;
}
async function segment(id,fn){try{await fn();}catch(e){note(id,'fail','Journey segment completes through actual UI',String(e));await shot(`failure-${id}`,'Usable intended segment',String(e),'failure').catch(()=>{});writeFileSync(resolve(OUT,`failure-${id}.txt`),await page.locator('body').ariaSnapshot().catch(()=>''));page.setDefaultTimeout(6500);await recoverShelf();}}
async function recoverShelf(){
 for(let i=0;i<10;i++){
  if(await visible('#stroke-page')){await page.keyboard.press('Escape');await sleep(400);continue;}
  if(await visible('.world-picker')){await page.keyboard.press('Escape');await sleep(300);continue;}
  if(await visible('.sheet')){await click(await entryCloseSelector(page));await sleep(650);continue;}
  if(await visible('#shelf-tools-toggle')){await openShelfTools(page);if(await page.locator('#search').inputValue())await page.locator('#search').fill('');return;}
  if(await visible('#tab-read')){await click('#tab-read');await sleep(600);continue;}
  if(await page.getByRole('button',{name:'leave the session',exact:true}).isVisible().catch(()=>false)){await role('leave the session');continue;}
  if(await visible('#back')){await click('#back');continue;}break;
 }
}
async function closeSheet(){await sleep(800);await click(await entryCloseSelector(page));await sleep(350);}
async function sheetHop(name){await role(name);await sleep(850);}
// 81480a673 (2026-11-10): the look's seal left the room's bar for the gate's menu; its Look row (#nav-look, which carries #theme-seal)
// opens the same stones. The menu stands open under the stones, so after the choice it is closed the way any menu is, with Escape.
async function openLook(){await click('#bar-gate');await click('#gate-menu #nav-look');await page.locator('.world-picker').waitFor();}
async function pickLook(seal,pause){await page.locator('.world-picker .world-stone',{hasText:seal}).click();await sleep(pause);if(await visible('#gate-menu')){await page.keyboard.press('Escape');await page.locator('#gate-menu').waitFor({state:'detached'});}}
async function noOverflow(id){await check(id,'No horizontal document overflow',async()=>{const d=await page.evaluate(()=>({w:innerWidth,sw:document.documentElement.scrollWidth}));assert.ok(d.sw<=d.w+1,JSON.stringify(d));return JSON.stringify(d);});}
let initial,captured,afterReview,lessonBefore,mockBefore,savedMockAttempt;
try{
 await page.goto(base,{waitUntil:'load'});await page.waitForSelector('#drift-layer.active',{timeout:30000});await sleep(1600);initial=await state();
 await check('E01-clean','Primary starts with zero saved, scheduled or reviewed items',()=>{assert.equal(initial.taken.length,0);assert.equal(Object.keys(initial.srs).length,0);assert.equal(initial.revlog.length,0);return 'Clean actual app, no init scripts or staged store';});
 await check('E01-closed-radoc','Closed radical explanation is absent from the accessibility tree',async()=>{assert.ok(!(await page.locator('body').ariaSnapshot()).includes('THE SHAPES A KANJI IS FILED UNDER'));});await shot('drift-clean','Fresh default landing with discoverable navigation');
 await click('.nav-symbol');await shot('drift-navigation','Expanded normal navigation reveals shelf door');
 await click('.nav-symbol');await click('#tab-read');await page.locator('.shelf-open').first().waitFor();await shot('shelf-mobile','Bilingual shelf doors and real texts are legible at 390px');
 await segment('E02-search',async()=>{
  await openShelfTools(page);await page.locator('#search').fill('意見');await page.locator('.search-syn .sem-row').first().waitFor();await shot('search-synonyms','Word hits plus semantic neighbors');
  await click('.search-syn .sem-row');await sleep(900);await check('E02-neighbor','Semantic-neighbor result opens full entry',async()=>{assert.ok(await visible('.sheet .headword'));return await page.locator('.sheet .headword').innerText();});await closeSheet();
  await openShelfTools(page);await page.locator('#search').fill('<img src=x onerror=alert(1)>');await sleep(600);await shot('search-literal-empty','Malformed-looking input is harmless literal text with honest no-results feedback');
  await check('E02-literal','Search treats markup-looking text literally',async()=>{
   const images=await page.locator('main img').evaluateAll(nodes=>nodes.map(n=>({className:n.className,src:n.getAttribute('src'),alt:n.getAttribute('alt'),width:n.getAttribute('width'),height:n.getAttribute('height'),hidden:n.getAttribute('aria-hidden'),parent:n.parentElement?.className})));
   const owned=images.filter(n=>n.className==='shelf-art'&&n.src==='print/ink-hoku-nami.png'&&n.alt===''&&n.width==='640'&&n.height==='640'&&n.hidden==='true'&&n.parent==='shelf-mast-name');
   assert.equal(owned.length,1,'The only allowed image is the exact owned fixed masthead decoration');
   assert.equal(images.length-owned.length,0,'No unexpected or input-created image may enter main');
   assert.equal(await page.locator('#search').inputValue(),'<img src=x onerror=alert(1)>');return (await text()).slice(-700);
  });
  await openShelfTools(page);await page.locator('#search').fill('森林');await sleep(650);await click('main .entry-row');await sleep(850);await shot('word-entry','Correct 森林 full entry, readings, kanji and semantic/provenance content');
 });
 await segment('E03-recursive',async()=>{
  // fae5875a8 (2026-12-17): the word page's kanji row also says the kanji's reading in this word and its dictionary keyword
  await sheetHop('森 シン Dictionary keyword woods forest ›');await shot('kanji-mori','森 kanji detail includes readings, components and compounds');
  // 5a16f6f77 (2026-12-09), the canonical kanji page: a component is a tile of the page's parts row, found by the part it opens
  await page.locator('.sheet .kj-part-tile[data-component="林"]').click();await sleep(1130);await shot('component-hayashi','A component is a traversable node, not a dead label');
  await page.getByRole('button',{name:'林 view as a kanji',exact:true}).click();await sleep(850);await shot('component-to-kanji','Containing-kanji door returns to canonical kanji detail');
  await page.locator('.sheet .compound').first().click();await sleep(850);await shot('kanji-to-compound','A compound reopens full word entry through the same sheet');
  await check('E03-browse-no-debt','Recursive browsing does not enroll or grade',async()=>{assert.equal(debt(await state()),debt(initial));});
  await closeSheet();await openShelfTools(page);await page.locator('#search').fill('森林');await sleep(500);await click('main .entry-row');await sleep(850);await sheetHop('森 シン Dictionary keyword woods forest ›');
 });
 await segment('E04-writing',async()=>{
  page.setDefaultTimeout(20000);await click('#strokes-door');await page.locator('#stroke-page').waitFor();await sleep(1100);await shot('writing-dormant','Current writing room, live glyph, usable return; constitutional/control policy mismatch recorded separately');
  observations.push({type:'writing-room-governance',note:'Constitution §6 kanji+ellipsis differs from later inline operator redirects dated 2026-08-15 and 2026-08-24: visible back, world seal and corner controls. Main directs testing usability, not declaring a definitive bug from older constitution.',controls:await page.locator('#stroke-page button:visible').allTextContents()});
  const wakeStart=Date.now();const wakeBox=await page.locator('.stroke-chrome-trigger').boundingBox();await page.mouse.click(wakeBox.x+wakeBox.width/2,wakeBox.y+wakeBox.height/2);await page.locator('.stroke-chrome-trigger[aria-expanded="true"]').waitFor();observations.push({type:'writing-wake-latency',milliseconds:Date.now()-wakeStart,note:'Headless software-rendered living ink; diagnostic, not physical-device latency signoff'});await shot('writing-awake','Awake room exposes complete readings and controls');
  await click('#stroke-world-seal');await check('E04-palette-roster','Eleven public palettes: the day row, then the night row (D2)',async()=>{const seals=(await page.locator('.world-picker .world-stone').allTextContents()).map(x=>x.trim());assert.deepEqual(seals,['墨','朱','柿','藍','赤','板','漆','金','殻','浪','雷']);return seals.join(' ');});
  await page.locator('.world-picker .world-stone',{hasText:'金'}).click();await sleep(600);
  const numbers=page.locator('#stroke-numbers');if(await numbers.count()){await numbers.click();}else{await page.getByRole('button',{name:/stroke numbers|筆順の番号|numbers/}).first().click();}await sleep(500);
  await shot('writing-dark-numbers','Dark world, readable glyph and working number control');
  await page.keyboard.press('Escape');await sleep(350);await page.keyboard.press('Escape');await sleep(600);
  await check('E04-return','Two Escapes return from awake room to originating 森 sheet',async()=>{assert.equal(await page.locator('.sheet .hero-glyph').innerText(),'森');assert.equal(await page.locator('#stroke-page').count(),0);});
  await shot('writing-return-context','Original kanji restored rather than generic home');page.setDefaultTimeout(6500);await closeSheet();
  await openLook();await pickLook('藍',400);await openShelfTools(page);await page.locator('#search').fill('');
 });
 await segment('E05-reader-capture',async()=>{
  await click('.details-toggle');await shot('shelf-source-details','Source and difficulty detail disclosure stays distinct from mastery');
  await page.locator('.shelf-item:not([data-recommendation]) .shelf-open').filter({hasText:'静かな朝'}).click();await page.locator('.reader .tok.content').first().waitFor();await sleep(900);await shot('reader-initial','Actual Japanese text, reading controls, and clear return');
  await role(/text settings/);await click('[data-dial="spacing:1"]');await click('[data-dial="furigana:2"]');await click('[data-dial="kanji:2"]');await shot('reader-settings','Independent kanji, furigana and spacing settings all accept deliberate input');await click('[data-dial="kanji:0"]');await click('[data-dial="furigana:1"]');await click('[data-dial="spacing:0"]');await role(/text settings/);
  // The tap ladder (40405d4b4 and eda6461c1, 2026-10-17; 1ba66d315, 2026-10-19): a word's first tap shows its reading, the second its
  // English under the word, the third opens the box. The box is no longer one tap away, and the English under the word is the second
  // rung, so each rung is read as it is reached and the box is held to what it was held to before.
  const token=page.locator('.reader .tok.content').first();
  const rungNow=async()=>({rung:await token.getAttribute('data-ladder-rung'),box:await page.locator('#mini').count(),under:await page.locator('.reader .tok-en').count(),sheet:await page.locator('#sheet').count()});
  const climb=async wanted=>{await token.click();await page.waitForFunction(wanted=>wanted.includes(document.querySelector('.reader .tok.content')?.dataset.ladderRung),wanted);if(await token.getAttribute('data-ladder-rung')==='stage')await page.locator('#mini').waitFor();await sleep(350);return rungNow();};
  const ladder=[await climb(['reading','gloss','stage'])];
  if(ladder.at(-1).rung==='reading')ladder.push(await climb(['gloss','stage']));
  if(ladder.at(-1).rung==='gloss')ladder.push(await climb(['stage']));
  await page.locator('#mini .mini-gloss').waitFor();await sleep(350);await shot('reader-word-popup','The third tap shows the word, its reading and its meaning in a popup, without opening the full entry');
  await check('E05-tap-ladder-meaning','The taps climb reading, then meaning under the word, then the box with reading and meaning together, with Save ▾ and the band as the door into the full entry; no rung opens the full entry and only the tapped word has English under it',async()=>{
   assert.deepEqual(ladder,[{rung:'reading',box:0,under:0,sheet:0},{rung:'gloss',box:0,under:1,sheet:0},{rung:'stage',box:1,under:1,sheet:0}],JSON.stringify(ladder));
   const p=await page.evaluate(()=>({reading:document.querySelector('#mini .mini-reading')?.textContent||'',gloss:document.querySelector('#mini .mini-gloss')?.textContent||'',save:document.querySelector('#mini #mini-take')?.textContent,door:document.querySelector('#mini button.mini-word[data-action="entry.open"]')?.getAttribute('aria-label'),entryButton:!!document.querySelector('#mini .mini-entry'),under:document.querySelectorAll('.reader .tok-en').length,underOthers:document.querySelectorAll('.reader .tok:not([data-ladder-rung]) .tok-en').length,sheet:!!document.querySelector('#sheet')}));assert.ok(p.reading&&p.gloss&&p.save==='Save'&&p.door==='Open the full entry'&&!p.entryButton&&p.under===1&&p.underOthers===0&&!p.sheet,JSON.stringify(p));return JSON.stringify({ladder,box:p});});
  await click('#mini button.mini-word');await sleep(850);
  await check('E06-pre-capture-no-debt','Passive reading/lookups create no review debt',async()=>{assert.equal(debt(await state()),debt(initial));});
  await page.locator('#sheet-take').waitFor();const label=await page.locator('#sheet-take').getAttribute('aria-label');
  await check('E06-explicit-enrollment-label','The chosen take control says Save — the one verb the slip and the menu use — with aria-pressed carrying its state',()=>{assert.equal(label,'Save');return `User explicitly chose ${label}: one verb for one act on this sheet.`;});
  // SAVE (2026-11-11): Save asks where the word goes first (a drawer under the bar); Review, the study queue, is picked
  // 5a2e2e367 (2026-12-20) and cab9c6108 (2026-12-21): a saved word is a card at once. Picking Review on a page's Save keeps the word
  // as a started card; the start that used to be a second step on Today is part of this Save, and E06-capture holds Save to it.
  await click('#sheet-take');await click('#vocabulary-list-popover.is-drawer #mini-review');await sleep(600);captured=await state();await shot('reader-explicit-memorize','The entry shows the saved word and offers list filing');
  await check('E06-capture','Save retains the word and its source and starts its review at once, before any grade',()=>{assert.equal(captured.taken.length,1);assert.ok(Number.isFinite(captured.taken[0].started),'Save starts the card');assert.ok(captured.taken[0].from?.passage);assert.equal(captured.revlog.length,0);assert.equal(Object.keys(captured.srs).length,0);return `One saved item: ${captured.taken[0].id}; started by Save; no FSRS grade yet`;});
  await closeSheet();await page.mouse.wheel(0,350);await sleep(950);await shot('reader-resumed','Reader context and learner mark remain after entry close');
  // 40405d4b4 (2026-10-17): the ladder is reversible. Closing the entry puts the word's box back, where the entry was opened from, and
  // Back folds that box before it leaves the article; the second Back is the one that returns to the shelf.
  await page.locator('#mini').waitFor();await click('#back');await page.locator('#mini').waitFor({state:'detached'});await page.locator('.reader .tok.content').first().waitFor();await click('#back');await sleep(350);
 });
 await segment('E07-study-review',async()=>{
  await click(todayControl);
  // 5a2e2e367 (2026-12-20): Save started the card, so Today has no start of its own to press for it. Its row carries no start button
  // (that button remains for rows that arrive unstarted, such as an import) and the review door is open at once.
  await check('E07-study-visible','Today shows the saved word as a card waiting, with no separate start action left to take',async()=>{assert.ok((await text()).includes(captured.taken[0].id));assert.equal(await page.locator('main [data-srs-start]').count(),0);assert.equal(await page.getByRole('button',{name:`start learning ${captured.taken[0].label}`,exact:true}).count(),0);assert.equal(await page.locator('#review-start').isEnabled(),true);});
  await page.locator('#review-start:not([disabled])').waitFor();
  await check('E07-promoted','The start made by Save enables review while preserving provenance and leaving FSRS awaiting the first response',async()=>{
   const current=await state();assert(Number.isFinite(current.taken[0].started));assert.deepEqual(current.taken[0],captured.taken[0]);assert.deepEqual(current.srs,captured.srs);assert.deepEqual(current.revlog,captured.revlog);
  });
  await shot('my-study-enrolled','Today offers the one word explicitly started for review');
  await click('#list-maker-make');await check('E07-list-empty-validation','Empty list name rejected without creating a list',async()=>{assert.equal(await page.locator('#list-maker-field').getAttribute('aria-invalid'),'true');assert.deepEqual((await state()).lists,{});});
  await page.locator('#list-maker-field').fill('Evening Japanese');await page.locator('#list-maker-field').press('Enter');await sleep(350);
  await check('E07-list-create','Normal typed list creation persists an empty named list',async()=>{assert.deepEqual((await state()).lists['Evening Japanese'],[]);});
  await page.getByRole('button',{name:'rename Evening Japanese',exact:true}).click();await sleep(250);await page.getByRole('textbox',{name:'new name',exact:true}).fill('Uncommitted rename');await page.getByRole('textbox',{name:'new name',exact:true}).press('Escape');await sleep(250);await check('E07-list-cancel','Escape cancels rename without saving typed draft',async()=>{assert.equal(await page.getByRole('textbox',{name:'new name',exact:true}).count(),0);assert.ok(Object.hasOwn((await state()).lists,'Evening Japanese'));assert.ok(!Object.hasOwn((await state()).lists,'Uncommitted rename'));});
  await shot('my-study-list-created','Named list created, rename canceled safely');
  await click('#review-start');await page.locator('#reveal').waitFor();await shot('review-recall','Review shows the front with one Show answer, like Anki');
  await click('#reveal');await page.locator('.grade.g-good').waitFor();await sleep(1600);await shot('review-revealed-grade','Answer and explicit grade control precede FSRS scheduling');await click('.grade.g-good');let gradeActions=1;
  // b00e5e93d (2026-10-19): a word still in a learning step no longer comes straight back; the close pauses on it ("review it now, early,
  // or it will wait for you") and offers the step early (#review-ahead). The walk takes that offer and grades every step, as it graded
  // the short-learning repeats before, so the summary measured below is the session's completion and not its pause.
  for(let i=0;i<12;i++){
   await page.locator('#reveal, .review-summary').first().waitFor();
   if(await visible('#review-ahead')){await click('#review-ahead');await page.locator('#reveal').waitFor();}
   else if(await visible('.review-summary'))break;
   await click('#reveal');await click('.grade.g-good');gradeActions++;
  }
  await page.locator('.review-summary').waitFor();assert.equal(await page.locator('#review-pause, #review-ahead').count(),0,'The measured close is the completed session, with no learning step left waiting');
  await check('E07-summary-surface','Completion restores matching day/night paper and readable heading',async()=>{
   const measured=await page.evaluate(async()=>{
    const rgb=value=>(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
    const ground=rgb(getComputedStyle(document.body).backgroundColor);
    const ink=rgb(getComputedStyle(document.querySelector('main .view-title')).color);
    const luminance=color=>color.map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[0.2126,0.7152,0.0722][i],0);
    const paper=getComputedStyle(document.documentElement).getPropertyValue('--paper-url').trim();
    let pixel=ground;
    const match=paper.match(/^url\(["']?(.*?)["']?\)$/);
    if(match){
     const image=new Image();image.src=match[1];await image.decode();
     const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;
     const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,1,1);
     pixel=Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
    }
    const a=luminance(ink),b=luminance(pixel);
    return {ground,paperAverage:pixel,ink,contrast:(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05),zen:document.body.classList.contains('zen')};
   });
   assert.equal(measured.zen,false);
   assert.ok(measured.ground.every((v,i)=>Math.abs(v-measured.paperAverage[i])<32),JSON.stringify(measured));
   assert.ok(measured.contrast>=4.5,JSON.stringify(measured));
   return JSON.stringify(measured);
  });
  await shot('review-summary','Explicit review produces visible completion summary on correctly restored paper');
  afterReview=await state();await check('E07-review-record','Every explicit grade produces a durable outcome; only the chosen item is scheduled',()=>{assert.equal(afterReview.revlog.length,gradeActions);assert.equal(Object.keys(afterReview.srs).length,1);return `${gradeActions} deliberate grades, including short-learning repeats, on one explicitly enrolled word`;});
  await role(/back to lists|リストへ|Back to Today|今日へ/);await visitRecord(page);await check('E07-review-trace','Return to study displays review trace',async()=>{assert.ok(await visible('.srs-trace'));return await page.locator('.srs-trace').innerText();});
  const dlPromise=page.waitForEvent('download');await click('#export-store');const dl=await dlPromise;const path=resolve(OUT,'learner-export.json');await dl.saveAs(path);const exported=JSON.parse(readFileSync(path,'utf8'));result.export={filename:dl.suggestedFilename(),file:'learner-export.json',keys:Object.keys(exported)};
  await check('E15-export','Export downloads parseable real learner envelope',()=>{assert.ok(exported&&Object.keys(exported).length);return JSON.stringify(result.export);});
  await shot('study-export-trace','Study after real export: durable trace and export control');await click('#back');
 });
 await segment('E08-lesson',async()=>{
  lessonBefore=await state();await click('#lessons-link');await shot('lesson-catalog','Lessons are separate from reference catalog and personal study');await click('.lesson-row');await page.locator('#lesson-next').waitFor();await shot('lesson-learning','Lesson teaches one word at a time');
  for(let i=0;i<12&&!await visible('.lesson-option');i++)await click('#lesson-next');await page.locator('.lesson-option').first().waitFor();await shot('lesson-quiz','Quiz requires an explicit answer');
  for(let i=0;i<12&&!await visible('#lesson-enroll-all');i++){await click('.lesson-option:not([disabled])');await click('#lesson-next');}
  await page.locator('#lesson-enroll-all').waitFor();await shot('lesson-complete-not-enrolled','Completion honestly reports practice and offers optional enrollment');
  await check('E08-no-auto-enrollment','Completing a real lesson changes practice evidence, not deck/schedule',async()=>{const s=await state();assert.equal(debt(s),debt(lessonBefore));assert.ok(Object.keys(s.lessonsDone).length>Object.keys(lessonBefore.lessonsDone).length);return `Deck=${s.taken.length}; lessons=${Object.keys(s.lessonsDone).length}; no enrollment button clicked`;});
  await role(/back to lessons|レッスン一覧/);await click('#back');
 });
 await segment('E09-mock',async()=>{
  mockBefore=await state();await click('#mock-link');
  await page.locator('.assessment-room #exam-legacy').waitFor();await click('.assessment-room #exam-legacy');
  await page.locator('button[data-mock-set="n5-01"]').waitFor();await shot('mock-catalog','Bundled mock papers clearly separate score evidence from scheduling');await click('button[data-mock-set="n5-01"]');
  await page.locator('[data-mock-opt]').first().waitFor();
  const pinned=selectPractice((await readAppRecord(page)).assessmentLibrary);
  assert.equal(pinned?.status,'in-progress');assert.equal(pinned.run.setId,'n5-01');
  assert.equal(pinned.run.ix,0);assert.equal(pinned.flat.length,18);
  const currentPractice=record=>{
   const current=selectPractice(record.assessmentLibrary);
   assert.equal(current?.attemptId,pinned.attemptId);
   assert.deepEqual(current.attempt.form,pinned.attempt.form);
   return current;
  };
  const waitQuestion=async(index,answered=false)=>{
   await waitForAppRecord(page,record=>{
    const current=currentPractice(record);
    return current.status==='in-progress'&&current.run.ix===index&&(!answered||current.run.answers[index]===0);
   },{description:`saved practice question ${index+1}${answered?' answer':''}`});
   await page.waitForFunction(({setId,index,total,optionCount})=>{
    const main=document.querySelector('main[data-mock-set]');
    if(main?.dataset.mockSet!==setId)return false;
    const choices=[...main.querySelectorAll('[data-mock-opt]')];
    const position=[...main.querySelectorAll('.card-kind')].some(node=>
     node.textContent.endsWith(`Question ${index+1} of ${total}`)||node.textContent.endsWith(`${index+1} / ${total} 問`));
    return position&&choices.length===optionCount&&choices.every(choice=>{
     const rect=choice.getBoundingClientRect();
     return !choice.disabled&&rect.width>0&&rect.height>0&&getComputedStyle(choice).visibility==='visible';
    });
   },{setId:pinned.run.setId,index,total:pinned.flat.length,optionCount:pinned.flat[index].item.opts.length});
  };
  await waitQuestion(0);await shot('mock-question','Paper starts with unselected answer and next disabled');
  await check('E09-requires-answer','Cannot advance without choosing an answer',async()=>assert.equal(await page.locator('#mock-next').isDisabled(),true));
  await click('[data-mock-opt="0"]');await waitQuestion(0,true);await shot('mock-selected-answer','Selection is visible and still editable; no instant correctness');
  await click('#mock-next');await waitQuestion(1);await click('#mock-prev');await waitQuestion(0,true);
  await check('E09-answer-persists-back','Previous returns to original chosen answer',async()=>assert.equal(await page.locator('[data-mock-opt="0"]').getAttribute('aria-pressed'),'true'));
  for(let index=0;index<pinned.flat.length;index++){
   // The first answer was already saved before exercising Next and Previous.
   if(index>0){await click('[data-mock-opt="0"]');await waitQuestion(index,true);}
   await click('#mock-next');
   if(index+1<pinned.flat.length)await waitQuestion(index+1);
   else await waitForAppRecord(page,record=>currentPractice(record).status==='submitted',
    {description:'submitted pinned practice attempt'});
  }
  await page.locator('#mock-done').waitFor();await shot('mock-results','Submitted paper has score, explanations and deliberate optional enrollment');
  await check('E09-no-auto-enrollment','Paper submission retains a complete unreviewed practice attempt without altering deck or scheduler',async()=>{
   const s=await waitForAppRecord(page,record=>submittedAttempts(record).length===submittedAttempts(mockBefore).length+1);
   assert.equal(debt(s),debt(mockBefore));assert.deepEqual(s.mockDone,mockBefore.mockDone,'Legacy score summaries are preserved, not overwritten');
   savedMockAttempt=submittedAttempts(s).at(-1);assert.ok(savedMockAttempt.answers.length>0);
   assert.equal(savedMockAttempt.attemptId,pinned.attemptId);assert.deepEqual(savedMockAttempt.form,pinned.attempt.form);
   assert.ok(savedMockAttempt.answers.every(answer=>answer.response.kind!=='unanswered'&&answer.lastResponseFactId));
   const storedForm=s.assessmentLibrary.forms.find(entry=>entry.form.revisionId===savedMockAttempt.form.revisionId)?.form;
   assert.ok(storedForm);assert.equal(storedForm.sha256,savedMockAttempt.form.sha256);
   assert.equal(savedMockAttempt.editorialAtStart.status,'unreviewed');
   return `Deck remains ${s.taken.length}; ${savedMockAttempt.answers.length} responses and exact form retained in ${submittedAttempts(s).length} submitted practice attempt`;
  });await click('#mock-done');
  const dismissed=await waitForAppRecord(page,record=>record.assessmentLibrary?.activeAttemptId===null,
   {description:'dismissed submitted practice attempt'});
  assert.deepEqual(submittedAttempts(dismissed).find(attempt=>attempt.attemptId===pinned.attemptId),
   savedMockAttempt,'Done preserves the exact submitted practice attempt');
  await page.locator('main button[data-mock-set]').first().waitFor();
  await click('#back');await page.locator('#levels-link').waitFor({ state: 'attached' });
 });
 await segment('E10-reference',async()=>{
  const before=await state();await click('#levels-link');await page.locator('#reference-library').waitFor();await shot('reference-overview','Reference includes complete bundled level collections independently of lessons');
  await click('[data-reference-collection="jlpt:N1"]');await shot('reference-n1','N1 vocabulary is reachable from reference even when lesson inventory differs');
  await click('#reference-page-next');await page.locator('[data-entry-id]').nth(6).click();await sleep(850);await shot('reference-detail','Canonical reference entry opens without enrollment');await closeSheet();
  await check('E10-reference-return','Detail close preserves reference page',async()=>assert.equal(await page.locator('#reference-results-count').getAttribute('data-page'),'2'));
  await page.locator('#reference-search').fill('not-a-bunki-entry-zzzzz');await shot('reference-empty','Reference empty search explains recovery');await click('#reference-empty-clear');await click('#reference-back');await click('[data-reference-collection="jlpt:N3"]');await shot('reference-n3','N3 remains independently reachable');
  await click('#reference-back');await click('#reference-tab-kanji');await click('[data-reference-collection="kanken:1級"]');await shot('reference-kentei-advanced','Advanced Kentei is an honest reference collection, not a personal-study level');
  await page.locator('[data-entry-id]').first().click();await sleep(850);await shot('advanced-reference-detail','Supplementary source entry exposes honest detail or canonical sheet without invented mastery');await closeSheet();
  await page.setViewportSize({width:320,height:844});await page.keyboard.press('Control+Home');await sleep(350);await noOverflow('E19-reference-320');await shot('reference-320','Dense reference remains readable and operable at 320px');
  await page.setViewportSize({width:1280,height:900});await noOverflow('E19-reference-1280');await shot('reference-1280','Desktop reference respects line length and hierarchy');
  await page.setViewportSize({width:390,height:844});await check('E10-browse-no-enrollment','Reference browsing changes no deck, FSRS or review record',async()=>assert.equal(debt(await state()),debt(before)));await click('#reference-back');await click('#back');
 });
 await segment('E11-additional-rooms',async()=>{
  await click('#grammar-link');await page.locator('[data-grammar]').first().waitFor();await shot('grammar-index','Grammar is reachable with useful named entries');await click('[data-grammar]');await sleep(850);await shot('grammar-entry','Grammar detail has explanation, examples and same close/back model');await closeSheet();await click('#back');
  await click('#thesaurus-link');await page.locator('.thes-block').first().waitFor();await shot('thesaurus','Semantic differences can be compared side by side');await click('#back');
  await click('#yoji-link');await page.locator('[data-yoji]').first().waitFor();await click('[data-yoji]');await sleep(850);await shot('idiom-entry','Four-character idiom has a real recursive detail door');await closeSheet();await click('#back');
  await click('#kanjidex-link');await page.locator('[data-kdx-part="木"]').click();await role('by strokes');await click('[data-kdx-st="8"]');await role('by its parts');await shot('shape-wood-eight','Current parts+strokes flow finds 林 without relying on stale controls');
  await check('E13-current-shape-flow','木 and eight total strokes find 林 through actual lenses',async()=>{assert.ok(await visible('[data-kdx-hit="林"]'));return 'Legacy journey omitted the by-strokes lens; selector exists there. Returned to parts for actual combined filter.';});await click('[data-kdx-hit="林"]');await sleep(850);assert.equal(await page.locator('.sheet .hero-glyph').innerText(),'林');await closeSheet();
  await click('#chrome-search');
  const skip=page.locator('[data-search-lens=skip]');
  if(await skip.count()){
   const s=await state();await skip.click();await page.locator('.skip-hit').first().waitFor();await shot('skip-integrated','SKIP is a normal shape-finder lens within the same journey');
   await page.locator('.skip-hit').first().click();await sleep(850);await click('#sheet-search');await page.locator('#nav-search-input').fill('1-3-8');await page.locator('.skip-code').waitFor();await sleep(350);await shot('skip-code-search','Typed SKIP code gives real candidates');
   assert.equal((await page.locator('.skip-code').innerText()).trim(),'1-3-8');await page.locator('.skip-hit').first().click();await sleep(850);await click('#sheet-back');await sleep(350);await check('E13-skip-context','SKIP detail Back retains typed code and no learning side effects',async()=>{assert.equal(await page.locator('#nav-search-input').inputValue(),'1-3-8');assert.equal(debt(await state()),debt(s));});await recoverShelf();
  }else{note('E13-skip',REQUIRE_SKIP?'fail':'skipped','SKIP integrated lens when combined build is required','Reference-only branch has no SKIP lens; optional here, mandatory with --require-skip');await click('#back');}
  await click('#kagami-link');await shot('learner-mirror','Mirror reflects honest practice/retrieval dimensions without assigning false level');
  // 90f6b033c (2026-12-17): the mirror's opening sentence ("What follows is the record itself. It does not name your level …") became
  // "See how you answered questions at each level."; the line that still tells evidence from a verdict is its ledger line: the judged
  // answers, measured against merely observed. That line, in the mirror itself, is what is required now.
  await check('E14-mirror','Mirror explicitly distinguishes evidence from qualification',async()=>{const mirror=await page.locator('main').innerText();assert.match(mirror,/\d+ judged answers — \d+ measured · \d+ observed|記録 \d+ 件 — 測定 \d+ · 観察 \d+/);return mirror.slice(0,1200);});await click('#back');
 });
 await segment('E16-settings',async()=>{
  await openLook();await shot('world-picker','Exactly eleven public worlds, day row then night row');await pickLook('金',450);await shot('shelf-dark','Dark world changes the whole shelf with legible controls');
  // 81480a673 (2026-11-10): the language is one button that names the language in use (data-lang, its text), and a press changes it;
  // there is no second segment to press and no aria-pressed, so the cycle is read from that one button at each of its three states
  const langButton=page.locator('#lang button[data-lang]');const langNow=async()=>({count:await langButton.count(),lang:await langButton.getAttribute('data-lang'),text:(await langButton.innerText()).trim(),title:await page.locator('.shelf-mast-title .view-title').innerText()});
  const langCycle=[await langNow()];await click('#lang button[data-lang]');langCycle.push(await langNow());await shot('shelf-japanese','Japanese-only chrome is deliberate and reversible');await click('#lang button[data-lang]');langCycle.push(await langNow());
  await check('E16-language-cycle','EN → 日本語 → EN preserves usable shelf',async()=>{assert.deepEqual(langCycle.map(({count,lang,text})=>({count,lang,text})),[{count:1,lang:'bi',text:'EN'},{count:1,lang:'ja',text:'日本語'},{count:1,lang:'bi',text:'EN'}]);assert.notEqual(langCycle[1].title,'Bookshelf');assert.equal(await page.locator('.shelf-mast-title .view-title').innerText(),'Bookshelf');assert.equal(await langButton.getAttribute('aria-label'),'EN — switch to 日本語');return JSON.stringify(langCycle);});
  await page.keyboard.press('Tab');await shot('keyboard-focus-dark','Keyboard focus remains perceivable in dark palette');await page.setViewportSize({width:1280,height:900});await shot('shelf-desktop-dark','Desktop dark shelf has coherent hierarchy');await noOverflow('E19-shelf-desktop');await page.setViewportSize({width:390,height:844});
  await page.reload({waitUntil:'load'});await sleep(1200);await check('E18-palette-reload','Chosen dark world survives reload',async()=>assert.equal(await page.locator('html').getAttribute('data-theme'),'yoru'));await recoverShelf();await click(todayControl);await shot('study-reloaded','Personal evidence and cards survive normal reload');
  await check('E18-state-reload','Review, lesson, exact submitted practice attempt and chosen card persist',async()=>{const s=await state();assert.equal(s.taken.length,1);assert.equal(s.revlog.length,afterReview.revlog.length);assert.ok(Object.keys(s.lessonsDone).length);assert.ok(savedMockAttempt);assert.deepEqual(submittedAttempts(s).find(attempt=>attempt.attemptId===savedMockAttempt.attemptId),savedMockAttempt);return `1 chosen item, ${s.revlog.length} review, ${Object.keys(s.lessonsDone).length} lesson, ${submittedAttempts(s).length} exact submitted practice attempt`;});await click('#back');
 });
 await segment('E17-tutor-offline',async()=>{
  await click('#bar-gate');await click('#gate-menu .bubble-sensei');await shot('tutor-unconfigured','No key means honest setup, not a fabricated conversation');const before=await state();await click('#ai-key-save');await check('E17-empty-key','Empty tutor-key action cannot enable AI or alter learning state',async()=>{assert.equal(debt(await state()),debt(before));assert.ok(await visible('#ai-key-save'));assert.equal(await page.locator('#ai-key-input').inputValue(),'');assert.equal(await page.locator('#chat-send').isDisabled(),true);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('kairo-ai-provider-v1')).credential.key),'');assert.equal(await page.evaluate(()=>localStorage.getItem('kairo-ai-key')),null);assert.equal(requests.length,0);return 'Device settings save returns to the tutor with an empty bound credential; no provider request or fabricated response';});
  await context.setOffline(true);await click('#ai-key-save');await shot('tutor-offline-no-key','Offline/unconfigured tutor stays safe; no provider reliability claim');await check('E17-offline-safe','No-key offline tutor action leaves canonical state unchanged',async()=>{assert.equal(debt(await state()),debt(before));assert.equal(await page.locator('#ai-key-input').inputValue(),'');assert.equal(await page.locator('#chat-send').isDisabled(),true);assert.equal(requests.length,0);});await click('#back');
  await click('#levels-link');await click('[data-reference-collection="jlpt:N3"]');await page.locator('#reference-search').fill('water');await shot('offline-reference-warm','Warm loaded reference remains usable while network is disabled');await check('E18-warm-offline','Reference search works offline from already loaded assets',async()=>assert.ok(await visible('#reference-results-count')));
  await context.setOffline(false);await click('#reference-back');await click('#back');await openLook();await pickLook('藍',400);
  await page.setViewportSize({width:320,height:844});await noOverflow('E19-shelf-320');await shot('shelf-narrow-final','Narrow header retains 44px controls and unwrapped language labels');
  // 81480a673 (2026-11-10): EN | 日本語 became one button that names the language in use, so there is one segment to measure
  await check('E19-header-44','At 320px the language control has a 44px touch height and a single line',async()=>{const dims=await page.locator('#lang button').evaluateAll(es=>es.map(e=>({text:e.textContent,h:e.getBoundingClientRect().height,whiteSpace:getComputedStyle(e).whiteSpace})));assert.ok(dims.length===1);for(const d of dims){assert.ok(d.h>=44);assert.equal(d.whiteSpace,'nowrap');}return JSON.stringify(dims);});await page.setViewportSize({width:390,height:844});await click('#back');await page.locator('#drift-layer.active').waitFor();await shot('home-return','Whole continuous journey closes at Drift with personal state retained');await check('E18-home','Return home succeeds after learning/reference/settings/offline work',async()=>assert.ok(await visible('#drift-layer.active')));
 });
 await check('E20-no-page-errors','No uncaught JavaScript errors during whole journey',()=>{assert.deepEqual(errors,[]);return 'No uncaught page exceptions';});
 result.finalState=await state();result.providerRequests=requests;
}catch(e){note('HARNESS','fail','Harness finishes and records evidence',String(e));}
finally{
 result.assetHashesAtEnd=Object.fromEntries(Object.keys(result.assetHashes).map(f=>[f,createHash('sha256').update(readFileSync(resolve(ROOT,f))).digest('hex')]));result.assetsChangedDuringRun=JSON.stringify(result.assetHashes)!==JSON.stringify(result.assetHashesAtEnd);
 note('E20-frozen-assets',result.assetsChangedDuringRun?'fail':'pass','All nine tracked runtime/data assets stay unchanged throughout signoff',result.assetsChangedDuringRun?'Runtime assets changed; this run cannot sign off a frozen build':'Nine runtime/data hashes identical before and after journey');
 result.finished=new Date().toISOString();result.summary={passed:checks.filter(x=>x.status==='pass').length,failed:checks.filter(x=>x.status==='fail').length,skipped:checks.filter(x=>x.status==='skipped').length,screenshots:shots.length};
 flush();console.log(JSON.stringify(result.summary));await browser.close();if(server)await new Promise(r=>server.close(r));
}
process.exitCode=result.summary.failed?1:0;
