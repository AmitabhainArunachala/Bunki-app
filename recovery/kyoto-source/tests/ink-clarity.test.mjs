import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {setPhrases} from '../src/ja-lines.js';

const world=readFileSync(new URL('../src/fractal-world.js',import.meta.url),'utf8');
function clip(start,end) {
  const i=world.indexOf(start),j=world.indexOf(end,i+start.length);
  assert.ok(i>=0&&j>i,start);
  return world.slice(i,j);
}
const escape=clip('function escHtml(s)', '// Reveal enough');
const fit=runInNewContext(clip('function fitReading(', 'function highlightChar(')+';fitReading');
const head=clip('    const marked = (s, i, count)', '    function returnToLine(');
const pair=clip('    const headword = item =>', '    const dictionary = ');
const plate=clip('    const plate = !context ?', '    const centre = addNode(');
function printed(context,ja=false) {
  return runInNewContext([escape,head,pair,"const dictionary = 'DIRECT'",plate,'plate'].join('\n'),{
    source:context?.left,context,articles:new Map(),setPhrases,
    say:(en,jp)=>ja?jp:en,note:s=>s||'',mean:s=>ja?'':s
  });
}
const first={text:'薬局',reading:'やっきょく',part:{kana:'やっ',at:0},ch:'薬',offset:0,gloss:'pharmacy, drugstore',
  line:{artId:-2,jaText:'一番近い薬局はどこにありますか。',start:4}};
const second={text:'薬品',reading:'やくひん',part:{kana:'やく',at:0},ch:'薬',offset:0,gloss:'medicine, chemical',
  line:{artId:-1,jaText:'薬品を棚に戻す。',start:0}};
const count=(s,re)=>[...s.matchAll(re)].length;
const visibleText=s=>s.replace(/<[^>]+>/g,'').replace(/\s+/g,'');
const bold=world.includes('class="fw-carried-word"');
test('The exact source and one alternative. No second source gloss, repeated source reading or duplicate return action.',()=>{
  const html=printed({left:first,right:second});
  assert.equal(count(html,/data-fw-source/g),1);
  assert.equal(count(html,/pharmacy, drugstore/g),1);
  assert.equal(count(html,/medicine, chemical/g),1);
  assert.equal(count(html,/class="fw-paired-line"/g),2);
  const lines=[...html.matchAll(/<p[^>]*class="fw-paired-line">(.*?)<\/p>/gs)].map(m=>visibleText(m[1]));
  assert.deepEqual(lines,[first.line.jaText,second.line.jaText]);
  const text=visibleText(html);
  assert.equal(count(text,/やっきょく/g),1);
  assert.equal(count(html,/class="fw-pair-sources"/g),1);
  assert.match(html,/田中|Tanaka Corpus/);
  assert.doesNotMatch(html,/>Word</);
  if(bold) {
    assert.match(html,/class="fw-pair has-change"/);
    assert.match(html,/Different kana for/);
    assert.doesNotMatch(html,/Same kana for/);
  }
  const ja=printed({left:first,right:second},true);
  assert.doesNotMatch(visibleText(ja),/[A-Z]/i);
  assert.match(visibleText(ja),/やっきょく/);
});
test('Only witnessed spans can say same or different. Keep an unpaired sentence and a whole word honest.',()=>{
  const left={...first,offset:1,ch:'局',part:{kana:'きょく',at:2}};
  const right={text:'結局',reading:'けっきょく',ch:'局',offset:1,part:{at:2,kana:'きょく'},line:null,gloss:'in the end'};
  const same=printed({left,right});
  assert.equal(count(same,/class="fw-paired-line"/g),1);
  if(bold) {
    assert.match(same,/class="fw-pair has-match"/);
    assert.match(same,/Same kana for/);
    assert.doesNotMatch(same,/Different kana for/);
  }
  const whole=printed({left:{text:'明日',reading:'あした',ch:'日',offset:1,part:null,gloss:'tomorrow',
    line:{artId:-1,jaText:'明日は休みだ。',start:0}},right:null});
  assert.match(whole,/Whole word reading/);
  assert.doesNotMatch(whole,/has-change|has-match|fw-pair-preview|Compare|>した<\/u>|>あし<\/u>/);
  assert.equal(count(whole,/class="fw-paired-line"/g),1);
  assert.equal(printed(null),'DIRECT');
  const orphan=printed({left:{...left,line:{...left.line,artId:4}},right:null});
  assert.doesNotMatch(orphan,/class="fw-pair"/);
  assert.match(orphan,/data-fw-source/);
});
test('The supplied offset wins even with a repeated glyph and a repeated headword',()=>{
  const item={text:'日曜日',reading:'にちようび',ch:'日',offset:2,part:{kana:'び',at:4},gloss:'Sunday',
    line:{artId:-1,jaText:'日曜日から日曜日まで。',start:5}};
  const html=printed({left:item,right:null});
  const paragraph=html.match(/<p[^>]*class="fw-paired-line">(.*?)<\/p>/s)[1];
  assert.equal(visibleText(paragraph),item.line.jaText);
  assert.equal(visibleText(paragraph.split('<b>')[0]),'日曜日から');
  assert.match(paragraph,/日曜<u class="fw-heard">日<\/u>/);
  assert.match(html,/にちよう<u class="fw-heard">び<\/u>/);
  assert.equal(count(html,/Sunday/g),1);
});
function rect(top,height){return {getBoundingClientRect:()=>({top,height,bottom:top+height})};}
function panel(y=10,h=200,n=200){return {...rect(y,h),offsetHeight:n,scrollTop:30};}
test('Reveal within this scrollport only. Respect scaled hosts and never push the source out for a long sentence.',()=>{
  const p=panel();
  assert.equal(fit(p,rect(100,44),rect(150,51)),null);
  assert.equal(p.scrollTop,30);
  const q=fit(p,rect(100,44),rect(150,80));
  assert.deepEqual([q.from,q.to,p.scrollTop],[30,58,58]);
  const tall=panel();
  fit(tall,rect(90,44),rect(170,460));
  assert.equal(tall.scrollTop,104);
  const scaled=panel(30,200,100);
  fit(scaled,rect(58,44),rect(110,172));
  assert.equal(scaled.scrollTop,38);
  assert.equal(fit(panel(10,0,0),rect(30,44),rect(70,80)),null);
  assert.equal(fit(panel(),rect(251,44),rect(310,80)),null);
  assert.equal(fit(panel(),rect(-100,44),rect(-56,300)),null);
});
test('A manual scroll after opening wins. A dead owner and nested Sources cannot scroll a replacement page.',()=>{
  const bind=clip("    const sourceDoor = centre.el.querySelector('[data-fw-source]')", '    const stageBox = centre.el.querySelector');
  let toggle;
  const p=panel(),visit={},parent={},state={trail:[parent,visit]};
  const door={...rect(100,44),addEventListener(){}};
  const sheet={...rect(150,80),isConnected:true,open:true,addEventListener(type,f){assert.equal(type,'toggle');toggle=f;}};
  const centre={el:{querySelector:s=>s==='.fw-pair'?sheet:door}};
  runInNewContext(bind,{centre,fitReading:fit,nodesEl:p,state,parent,visit,sig:{aborted:false},returnToLine(){}});
  const fire=open=>{sheet.open=open;toggle({target:sheet});};
  fire(true);assert.equal(p.scrollTop,58);fire(false);assert.equal(p.scrollTop,30);
  fire(true);p.scrollTop=120;fire(false);assert.equal(p.scrollTop,120);
  toggle({target:{}});assert.equal(p.scrollTop,120);
  sheet.isConnected=false;fire(true);assert.equal(p.scrollTop,120);
  sheet.isConnected=true;state.trail=[parent,{}];fire(true);assert.equal(p.scrollTop,120);
});
test('The trail keeps a true close and every visit, including a repeated character',()=>{
  const steps=[{kind:'k',id:4,label:'薬'},{kind:'w',id:2,label:'薬局',sentIdx:1},{kind:'k',id:4,label:'薬'}];
  const calls=[];let handler;
  const state={cur:steps.at(-1),trail:steps.slice()};
  const trailEl={classList:{add(){},remove(){}},addEventListener(type,fn){assert.equal(type,'click');handler=fn;}};
  const body=clip('  function renderTrail() {','  // The centre and all of its controls');
  runInNewContext(escape+body+';renderTrail()',{
    state,trailEl,sig:{},callbacks:{getOriginLabel:()=> 'Street · 薬局'},say:x=>x,
    close:()=>calls.push(['close']),open:(type,id,opts)=>calls.push([type,id,opts.sentIdx,opts.earlierVisit])
  });
  const html=trailEl.innerHTML;
  assert.equal(count(html,/aria-current="location"/g),1);
  assert.match(html,/data-ft-idx="2" aria-current="location"/);
  assert.equal(count(html,/data-ft-close/g),1);
  assert.deepEqual([...html.matchAll(/data-ft-idx="(\d+)"/g)].map(m=>m[1]),['0','1','2']);
  const click=i=>handler({stopPropagation(){},target:{closest:s=>s==='[data-ft-close]'?(i<0?{}:null):{dataset:{ftIdx:i}}}});
  click(1);assert.deepEqual(calls[0],['w',2,1,true]);assert.equal(state.trail.length,2);
  click(0);assert.deepEqual(calls[1],['k',4,0,true]);assert.equal(state.trail.length,1);
  click(-1);assert.deepEqual(calls[2],['close']);
});
