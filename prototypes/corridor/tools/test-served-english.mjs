import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {bindArticleBody} from '../modules/article-source.mjs';
import {registerFurtherEditions} from '../modules/further-english.mjs';
import {registerEnglishEditions, hasEnglishEdition, alignEnglish, loadEnglish, lineEnglish, englishByParagraph} from '../modules/reader-english.mjs';
const read=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const data=n=>JSON.parse(read('data/'+n));
function controlled(){
  const fetched=[];
  globalThis.fetch=async(path,options)=>{
    assert.match(path,/^data\/(?:articles\/library-candidates\/editions\/preview-aozora|editions\/archive)(?:-\d{3})?\.json$/u);
    assert.deepEqual(options,{credentials:'omit',referrerPolicy:'no-referrer',...(path.includes('/preview-')?{cache:'no-store'}:{})});
    fetched.push(path);
    return new Response(read(path));
  };
  return fetched;
}
function archive(n) {
  const p=data('articles/archive-index.json').articles.find(row=>row.id==='wikinews:'+n);
  registerFurtherEditions([p],'archive');
  assert.equal(hasEnglishEdition(p),false);
  return bindArticleBody(p,data('articles/'+p.file));
}
const segment=(p,start,end)=>({passage:p.id,start,tokens:p.tokens.slice(start,end)});
test('archive lines are bound to the issued article and never to user data or a different edition',async()=>{
  const files=controlled(),p=archive(4584);
  assert.ok(hasEnglishEdition(p));
  const lines=await loadEnglish(p);
  assert.deepEqual(files,['data/editions/archive.json','data/editions/archive-033.json']);
  assert.equal(await alignEnglish(p,{[p.id]:{lines}}),null);
  assert.ok(Object.isFrozen(lines)&&lines.every(Object.isFrozen));
  const full=segment(p,44,109),beforeQuote=segment(p,44,108),afterQuote=segment(p,108,142);
  const text=lines.find(l=>l.start===44&&l.end===109).text;
  assert.match(text,/According to Nikkan Sports/);
  assert.equal(p.tokens[108].s,'」');
  assert.equal(lineEnglish(p,lines,full),text);
  assert.equal(lineEnglish(p,lines,beforeQuote),text);
  assert.equal(lineEnglish(p,lines,afterQuote),lines.find(l=>l.start===109).text);
  for (const q of [segment(p,44,99),segment(p,52,109),segment(p,108,109),{...full,passage:'elsewhere'}])
    assert.equal(lineEnglish(p,lines,q),'');
  const clone=archive(4584);
  assert.equal(lineEnglish(clone,lines,full),'');
  assert.equal(lineEnglish(p,structuredClone(lines),full),'');
  assert.equal(hasEnglishEdition({...p}),false);
  p.private=true;
  assert.equal(hasEnglishEdition(p),false);assert.equal(await loadEnglish(p),null);
  assert.equal(lineEnglish(p,lines,full),'');delete p.private;
  p.text+='!';
  assert.equal(lineEnglish(p,lines,full),'');assert.equal(await loadEnglish(p),null);
  assert.equal(files.length,2);
});
test('a compound reader range joins only intact headings and sentences in source order',async()=>{
  controlled();const p=archive(3555),lines=await loadEnglish(p);
  const begin=lines.find(l=>l.start===390),body=lines.find(l=>l.start===394);
  assert.equal(begin.text,'Situation of the victims');
  assert.equal(body.end,422);
  assert.equal(lineEnglish(p,lines,segment(p,390,422)),begin.text+' '+body.text);
  assert.equal(lineEnglish(p,lines,segment(p,390,410)),'');
  assert.equal(lineEnglish(p,lines,segment(p,394,422)),body.text);
  assert.deepEqual(englishByParagraph([{start:0,end:2,text:'A'},{start:2,end:3,text:''},
    {start:3,end:6,text:'B'}],[3,6]),['A','B']);
  p.attribution+='!';assert.equal(lineEnglish(p,lines,segment(p,394,422)),'');
});
test('pending library texts remain outside install and lose access on source or policy changes',async()=>{
  const fetched=controlled();
  const p=data('articles/library-candidates/index.json').candidateRows.find(p=>p.file==='aozora-004719.json');
  p.file='library-candidates/'+p.file;
  registerFurtherEditions([p],'preview');
  bindArticleBody(p,data('articles/'+p.file));const copy=structuredClone(p);
  registerEnglishEditions([copy]);
  assert.equal(hasEnglishEdition(copy),false);
  assert.equal(await loadEnglish(copy),null);
  const lines=await loadEnglish(p);
  assert.ok(lines.length&&lines.some(l=>l.text));
  assert.match(p.file,/^library-candidates\//);
  assert.equal(p.libraryCandidate.installable,false);
  assert.deepEqual(fetched,['data/articles/library-candidates/editions/preview-aozora.json','data/articles/library-candidates/editions/preview-aozora-004.json']);
  p.libraryCandidate.installable=true;
  assert.equal(await loadEnglish(p),null);assert.equal(fetched.length,2);
});
test('the normal host registers each catalogue at its point of entry without prefetching edition data',()=>{
  const host=read('corridor.js');
  for(const [key,group] of [['libraryCandidates','preview'],['archive','archive']]){
    const registration=host.indexOf("registerFurtherEditions(D."+key+", '"+group+"')");
    const publish=host.indexOf('D.passages.push(...D.'+key+')');
    assert.ok(registration>0&&registration<publish&&registration>host.lastIndexOf('D.'+key+' = ',publish));
  }
  const start=host.indexOf('async function ensureArticle(p)'),end=host.indexOf('\n}',start);
  assert.ok(start>=0&&end>start);
  const hydrate=host.slice(start,end+2);
  assert.ok(hydrate.includes('} else bindArticleBody(p, body);'));
  assert.ok(hydrate.includes('bindArticleBody(p, body)'));
  assert.ok(!hydrate.includes('Object.assign(p, body)'));
  const sw=read('sw.js'),build=read('../../scripts/build-corridor-site.mjs');
  for(const n of ['article-source','further-english','kanji-context','example-library','example-evidence','shelf-evidence']){
    for(const src of [sw,build])assert.ok(src.includes("'modules/"+n+".mjs'"),n);
  }
  assert.ok(!sw.includes('library-candidates/editions/preview-'));
});
