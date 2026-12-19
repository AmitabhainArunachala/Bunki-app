// Check every known same-lane alternate and resume the exact authored lesson.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFileSync(resolve(root,name),'utf8');
const words=JSON.parse(read('data/share_alike/dict.json')).words;
const course=createRequire(import.meta.url)(resolve(root,'kanji-course.js'));
const study=read('modules/study-host.mjs'),host=read('corridor.js');
function lift(source,name,indent=''){
  const start=source.indexOf('\n'+indent+'function '+name+'(')+1;
  const stop=source.indexOf('\n'+indent+'}',start);
  assert.ok(start>0&&stop>start,name);
  return source.slice(start,stop+indent.length+2);
}
const choices=Function('lookup','laneMembers','Math','run',[
  ...['lessonLaneIds','lessonGloss','lessonChoices'].map(n=>lift(study,n)),
  'return lessonChoices(run);'
].join('\n'));
const levels=Object.groupBy ? Object.groupBy(Object.keys(words),id=>words[id].jlpt)
  : Object.keys(words).reduce((d,id)=>{(d[words[id].jlpt]??=[]).push(id);return d;},{});
const tidy=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
function draw(table,pool,word,first,level){
  const run=Object.freeze({kind:'word',lvl:level,words:Object.freeze([word]),ix:0,picked:null,correct:0});
  const list=pool.filter(s=>s!==word);
  const at=list.indexOf(first);
  assert.ok(at>=0,first);
  let draws=0;
  const math=Object.create(Math);
  math.random=()=>{
    assert.ok(++draws<=list.length+3,'sampling cannot revisit a rejected choice forever');
    return draws===1?(at+0.5)/list.length:0;
  };
  const result=choices(s=>table[s],()=>({jlpt:{[level]:pool}}),math,run);
  assert.equal(result.right,table[word].m[0]);
  assert.equal(result.opts.filter(x=>x===result.right).length,1);
  assert.equal(new Set(result.opts.map(tidy)).size,result.opts.length);
  const acceptable=new Set(table[word].m.map(tidy));
  for(const other of result.opts)if(other!==result.right)assert.ok(!acceptable.has(tidy(other)),word+' cannot reject '+other);
  return result;
}
test('Force every attested same-lane collision first, including senses beyond the three taught',()=>{
  let targets=0,taughtTargets=0,allPairs=0,taughtPairs=0;
  for(const level of ['N5','N4','N3','N2','N1']){
    const list=Object.freeze((levels[level]||[]).slice().sort());
    const leads=new Map();
    for(const w of list){
      const gloss=words[w].m[0];
      if(!leads.has(gloss))leads.set(gloss,[]);
      leads.get(gloss).push(w);
    }
    for(const word of list){
      const m=words[word].m;
      const candidates=fields=>new Set(fields.filter(s=>s!==m[0]).flatMap(s=>leads.get(s)||[]));
      const all=candidates(m.slice(1)),taught=candidates(m.slice(1,3));
      if(all.size)targets++;
      if(taught.size)taughtTargets++;
      allPairs+=all.size;taughtPairs+=taught.size;
      for(const candidate of all)assert.equal(draw(words,list,word,candidate,level).opts.length,4);
    }
  }
  assert.deepEqual([targets,taughtTargets,allPairs,taughtPairs],[1098,726,1727,970]);
});
test('Case, whitespace, full-width characters, blanks and duplicates never become extra answers',()=>{
  const table={a:{m:['thanks','thank you']},b:{m:['THANK   YOU']},c:{m:['ＴＨＡＮＫＳ']},
    d:{m:['']},e:{m:['tree']},f:{m:[' tree ']}};
  const z=draw(table,Object.freeze(Object.keys(table)),'a','b','N0');
  assert.deepEqual(z.opts.map(tidy).sort(),['thanks','tree']);
});
const recorded=Function('course','unit','visit','S',
  lift(host,'recordedChecks','    ')+'\nreturn recordedChecks();');
function revisit(unitId,obslog,lessonsDone={},visit={}){
  return recorded(course,course.getUnit(unitId),{stage:'intro',...visit},{obslog,lessonsDone});
}
function answered(unitId,picks){
  let run=course.createRun(unitId,{mode:'preview'});
  while(!run.complete){
    const prompt=course.currentPrompt(run);
    const answer=picks[prompt.id];
    run=answer===undefined?course.skip(run):answer===null?course.reveal(run):course.answer(run,answer);
  }
  return run;
}
test('Only an acknowledged wrong answer survives a fresh visit, independent of a full score',()=>{
  const unit='word-readings',id=unit+'/生/reading';
  const after=answered(unit,{[id]:'せいきる',[unit+'/行/reading']:'ゆく',[unit+'/生/meaning']:null});
  const kept=course.toLessonEvidence(after,1100);
  assert.deepEqual(kept.lessonsDone,{});
  assert.equal(kept.obslog.length,2);
  assert.equal(JSON.stringify(kept).includes('せいきる'),false);
  assert.equal(revisit(unit,[]),null);
  const reentered=revisit(unit,JSON.parse(JSON.stringify(kept.obslog)));
  assert.equal(reentered.mode,'repair');
  assert.deepEqual(reentered.promptIds,[id]);
  assert.equal(reentered.cursor,0);assert.deepEqual(reentered.responses,[]);
  assert.equal(course.currentPrompt(reentered).wordKey,'生きる');
  const now=course.toLessonEvidence(course.answer(reentered,'イキル'),2200);
  assert.deepEqual(now.lessonsDone,{});
  assert.deepEqual(now.obslog,[[2200,'lesson','word:生きる',3,course.lessonId(unit,'reading')+':missed']]);
  assert.equal(revisit(unit,[...now.obslog,...kept.obslog]),null);
  assert.equal(revisit(unit,kept.obslog,{[course.lessonId(unit,'reading')]:{score:4,total:4,ts:2300}}),null);
});
test('Separate units, channels, families, revisions, stale visits and timestamp ties',()=>{
  const unit='shapes',reading=course.lessonId(unit,'reading'),meaning=course.lessonId(unit,'meaning');
  const miss=[100,'lesson','word:木',1,reading], ok=[100,'lesson','word:木',3,reading+':missed'];
  assert.equal(revisit(unit,[miss,ok]),null);
  assert.equal(revisit(unit,[ok,miss]),null);
  assert.equal(revisit(unit,[miss],{},{stage:'teach'}),null);
  assert.equal(revisit(unit,[miss],{},{room:'reading'}),null);
  assert.equal(revisit(unit,[miss],{},{run:{}}),null);
  assert.equal(revisit('shiki-shoku',[[1,'lesson','word:職業',1,course.lessonId('shiki-shoku','reading')]]),null);
  assert.equal(course.retryRecorded('shiki-shoku',['shiki-shoku/職/reading']),null);
  assert.equal(course.retryRecorded(unit,['shapes/木/reading','shapes/木/reading']),null);
  assert.equal(course.retryRecorded(unit,['shapes/木/reading','outlines/人/reading']),null);
  assert.equal(revisit(unit,[
    [3,'lesson','word:木',1,'N5-1'], [9,'lesson','word:木',1,meaning],
    [12,'lesson','kanji:木',1,reading],[7,'lesson','word:木',1,reading+':assisted'],
    [8,'lesson','word:木',1,reading.replace(/:r\d+:/,':r99:')],[9,'tap','word:木',1,reading],
    ['10','lesson','word:木',1,reading],[1,'lesson','word:unknown',1,reading]]),null);
  const mixed=revisit(unit,[miss,[101,'lesson','kanji:本',1,meaning],[100,'lesson','kanji:木',1,meaning]]);
  assert.deepEqual(mixed.promptIds,['shapes/木/meaning','shapes/木/reading','shapes/本/meaning']);
});
test('All ordinary authored checks can re-enter without manufacturing a stored response or rewriting unit scores',()=>{
  let count=0;
  for(const unit of course.listUnits().filter(u=>u.id!=='shiki-shoku')){
    for(const target of unit.targets){
      for(const kind of ['meaning','reading']){
        const id=unit.id+'/'+target.id+'/'+kind;
        const key=kind==='meaning'?'kanji:'+target.kanji:'word:'+target.wordKey;
        const run=revisit(unit.id,[[300,'lesson',key,1,course.lessonId(unit.id,kind)]]);
        const prompt=course.currentPrompt(run);
        assert.equal(prompt.id,id);
        const correct=course.answer(run,prompt.acceptedAnswers[0]);
        assert.equal(course.summary(correct).correct,1);
        assert.deepEqual(course.toLessonEvidence(correct,500).lessonsDone,{});
        count++;
      }
    }
  }
  assert.equal(count,96);
});
test('Reentry retains the course’s deliberately accepted alternate readings',()=>{
  for(const [unit,id,answer] of [['outlines','入','いる'],['marks','末','つきずえ'],
      ['numbers','三','みつ'],['numbers','四','よつ'],['word-readings','行','ユク']]){
    const prompt=unit+'/'+id+'/reading';
    const run=course.retryRecorded(unit,[prompt]);
    const result=course.summary(course.answer(run,answer)).results[0];
    assert.equal(result.status,'correct');
    assert.ok(result.correctAnswer.split(' / ').includes(course.normalizeKana(answer)));
    assert.equal(course.summary(course.answer(run,'ちがう')).results[0].status,'wrong');
    assert.equal(course.summary(course.skip(run)).results[0].status,'skipped');
  }
  assert.equal(course.catalog().sourceTransfer.enabled,false);
  assert.equal(course.catalog().explanations.enabled,false);
});
