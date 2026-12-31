import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindArticleBody} from '../modules/article-source.mjs';
import {registerFurtherEditions,furtherEdition,loadFurtherEnglish,exampleEnglish} from '../modules/further-english.mjs';

const read = n => readFileSync(new URL('../'+n,import.meta.url));
const data = file => JSON.parse(read('data/'+file));
const previewName='aozora-004719.json', archiveName='archive/wikinews-1483.json';
const make=(group,name)=>{
  const preview=group==='preview';
  const row=preview
    ? data('articles/library-candidates/index.json').candidateRows.find(p=>p.file===name)
    : data('articles/archive-index.json').articles.find(p=>p.file===name);
  if(preview)row.file='library-candidates/'+row.file;
  registerFurtherEditions([row],group);
  return {row,body:data('articles/'+row.file)};
};
const calls=[];
let damage='', before;
const original=globalThis.fetch;
globalThis.fetch=async (path,opts)=>{
  const preview=path.includes('/library-candidates/');
  assert.deepEqual(opts,{credentials:'omit',referrerPolicy:'no-referrer',...(preview?{cache:'no-store'}:{})});
  assert.match(path,/^data\/(?:articles\/library-candidates\/editions\/preview-[a-z-]+|editions\/(?:archive|examples))(?:-\d{2,3})?\.json$/u);
  calls.push(path);
  const bytes=read(path);
  if(damage===path)bytes[3]^=1;
  if(before)before(path);
  return new Response(bytes);
};
test.after(()=>{globalThis.fetch=original;});

test('do not alter identity at a trusted archive or preview address',()=>{
  for(const args of [['preview',previewName],['archive',archiveName]]){
    const {row,body}=make(...args);
    const original=JSON.stringify(row), file=row.file;
    for(const bad of [{id:'unrelated'},{file:'../redirect'},{private:true},{source:'other'},{attribution:''},
      {tokens:[]},{libraryCandidate:{installable:true}}]){
      assert.throws(()=>bindArticleBody(row,{...body,...bad}));
      assert.equal(JSON.stringify(row),original);
    }
    assert.equal(bindArticleBody(row,body),row);
    assert.equal(row.file,file);
    assert.ok(furtherEdition(row));
    assert.equal(furtherEdition({...row}),null);
  }
  assert.deepEqual(calls,[]);
});
test('a broken manifest is retried, ranges cover exact tokens and later policy still wins',async()=>{
  const {row,body}=make('archive',archiveName);
  bindArticleBody(row,body);
  damage='data/editions/archive.json';
  await assert.rejects(loadFurtherEnglish(row),/Edition changed/);
  damage='';
  const first=await loadFurtherEnglish(row);
  assert.ok(first.length);
  let next=0;for(const {start,end,text} of first){
    assert.equal(start,next);assert.ok(end>start);
    if(!text)assert.match(row.tokens.slice(start,end).map(t=>t.s).join(''),/^[\s×…―？！。「」〔〕]+$/u);
    next=end;
  }
  assert.equal(next,row.tokens.length);
  assert.equal(calls.filter(p=>p.endsWith('/archive.json')).length,2);
  first[0].text='changed in the caller';
  assert.notEqual((await loadFurtherEnglish(row))[0].text,first[0].text);
  const pending=loadFurtherEnglish(row);
  row.hidden=true;
  assert.equal(await pending,null);delete row.hidden;
  row.tokens[2].s='改';
  assert.equal(await loadFurtherEnglish(row),null);
});
test('the preview stays transient, bound to admission, credit and actual text',async()=>{
  const {row,body}=make('preview',previewName);
  bindArticleBody(row,body);
  const privacy=()=>{row.personalHost=true;before=null;};before=privacy;
  assert.equal(await loadFurtherEnglish(row),null);delete row.personalHost;
  assert.ok((await loadFurtherEnglish(row)).some(l=>l.text.length>0));
  assert.equal(calls.filter(p=>p.includes('preview-')).length,2);
  const n=calls.length;
  for(const bad of [{private:true},{imported:true},{published:false},{userGenerated:true},{url:'elsewhere'}]){
    const p=make('preview',previewName);bindArticleBody(p.row,p.body);
    Object.assign(p.row,bad);
    assert.equal(await loadFurtherEnglish(p.row),null);
  }
  row.libraryCandidate.installable=true;
  assert.equal(await loadFurtherEnglish(row),null);
  assert.equal(calls.length,n);
});
test('both translation batches use exact local tokens, position and attribution',async()=>{
  const pack=data('proprietary_safe/examples/s-17.json');
  const src=data('proprietary_safe/examples/manifest.json').sources[2];
  const a=35019,b=35016;
  const issued=data('proprietary_safe/examples/manifest.json').sources[3];
  assert.equal(issued.name,'ja.wikinews+bunki-en');
  const original=new Map();
  for(const [sid,text] of [[a,"I've never been tossed into the air like that before."],[b,"Source for the knockout tournament"]]){
    const row=pack[sid%2000];
    assert.equal(row[1],text);
    assert.equal(row[2],3);
    assert.equal(await exampleEnglish(sid,row,issued),'');
    // The issued pack carries its translation. Exercise the original untranslated
    // address too, bound to the same tokens by the hash-checked English shard.
    original.set(sid,[row[0],'',2]);
  }
  assert.equal(calls.filter(p=>p.includes('/examples')).length,0);
  const line=sid=>original.get(sid);
  const [enA,enB]=await Promise.all([a,b].map(sid=>exampleEnglish(sid,line(sid),src)));
  assert.ok(enA.trim()&&enB.trim()&&enA!==enB);
  assert.equal(enA,"I've never been tossed into the air like that before.");
  assert.equal(enB,"Source for the knockout tournament");
  assert.equal(calls.filter(p=>p.endsWith('examples-17.json')).length,1);
  assert.equal(await exampleEnglish(a,line(b),src),'');
  assert.equal(await exampleEnglish(a,line(a),{...src,licence:'unknown'}),'');
  const changed=structuredClone(line(a));changed[0][0][2]='ちがう';
  assert.equal(await exampleEnglish(a,changed,src),'');
  const pending=exampleEnglish(a,line(a),src);
  line(a)[1]='Already translated';
  assert.equal(await pending,'');
});
test('a literary divider belongs to neither neighbouring line, an altered shard and unapproved text cannot open',async()=>{
  const {row,body}=make('preview','aozora-000095-p1.json');
  bindArticleBody(row,body);
  const path='data/articles/library-candidates/editions/preview-aozora-000.json';
  damage=path;
  await assert.rejects(loadFurtherEnglish(row),/Edition changed/);
  damage='';
  const aligned=await loadFurtherEnglish(row);
  assert.equal(aligned[0].text,'It happened one evening when a passing rain was falling.');
  const empty=aligned.filter(x=>!x.text);
  assert.deepEqual(empty,[{start:2280,end:2303,text:''}]);
  assert.equal(row.tokens.slice(2280,2303).map(t=>t.s).join('').trim().replace(/\s/gu,''),'×××');
  assert.equal(calls.filter(p=>p===path).length,2);
  row.text+='。';
  assert.equal(await loadFurtherEnglish(row),null);
  row.text=body.text;
  row.libraryCandidate.admittedTextSha256='0'.repeat(64);
  row.libraryCandidate.sourceTextSha256='0'.repeat(64);
  assert.equal(await loadFurtherEnglish(row),null);
});
