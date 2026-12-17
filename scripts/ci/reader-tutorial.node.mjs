import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../../prototypes/corridor/corridor.js',import.meta.url),'utf8');
const fn=n=>{let i=source.indexOf('function '+n+'(');assert.ok(i>=0);return source.slice(i,source.indexOf('\n}',i)+2)};
function reader(opts={}){
 let writes=0,looks=0;let timers=[];const door={quickLook:()=>looks++};
 let root={isConnected:true,querySelectorAll:()=>[{getBoundingClientRect:()=>({top:95,bottom:122})}]};
 let ctx={wordLadderDemoSeen:false,ladderVisit:null,WORD_LADDER_DEMO_KEY:'demo',readerTokenDoors:{get:()=>door},innerHeight:650,
 localStorage:{getItem(){},setItem(){writes++}},S:{view:'reader',passageId:'example',stack:[],scaleVisit:null},learningSourceVisit:null,
 readingVisits:3,targetedReadingVisit:-1,setTimeout:f=>timers.push(f),freshWordLadderRecord:()=>true,...opts};
 const demo=runInNewContext(fn('demonstrateWordLadder')+'\ndemonstrateWordLadder',ctx);
 demo(root);return {ctx,run(){for(let f of timers)f();return [looks,writes]}};
}
test('a visit directed to a source stays visible and does not spend the first-use lesson',()=>{
 for(let overrides of [{learningSourceVisit:{view:'paper-quest'}},{targetedReadingVisit:3},{learningSourceVisit:{view:'review'}},{learningSourceVisit:{view:'page-light'}}])assert.deepEqual(reader(overrides).run(),[0,0]);
 const c=reader();c.ctx.S.scaleVisit={passageId:'example'};assert.deepEqual(c.run(),[0,0]);
 const d=reader();d.ctx.readingVisits++;assert.deepEqual(d.run(),[0,0]);
 const e=reader();e.ctx.learningSourceVisit={view:'review'};assert.deepEqual(e.run(),[0,0]);
 assert.deepEqual(reader().run(),[1,1]);assert.deepEqual(reader({targetedReadingVisit:2}).run(),[1,1]);
});
test('the marker belongs to this exact reading, not a permanent setting',()=>{
 assert.match(source,/let targetedReadingVisit\s*=\s*-1/u);
 const open=fn('openPassage');
 assert.match(open,/readingVisits \+= 1;[\s\S]{0,160}targetedReadingVisit\s*=\s*sourceAnchor\s*\?\s*readingVisits\s*:\s*-1/u);
});
