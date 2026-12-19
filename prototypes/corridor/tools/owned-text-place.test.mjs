// Source checks run with the two generated Bunki core modules. The site check
// compares their identities and also runs these cases against the sealed build.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const site=resolve(process.env.KAIRO_SITE_DIR || 'prototypes/corridor');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const api = await import(pathToFileURL(resolve(site, 'source-inbox.mjs')));
const [a,b,c] = [1,2,3].map(n => '80000000-0000-4000-8000-00000000000' + n);
const now = '2026-12-18T03:00:00.000Z';
const file = { name:'港.pdf', sha256:'d'.repeat(64), bytes:3072, mimeType:'application/pdf', kind:'pdf', pageCount:9 };
const obs = (start, ...texts) => ({ version:1, file, pages:texts.map((text,i) => ({
  page:start+i, width:800, height:600, rotation:0, coordinateSpace:'normalized-top-left-unrotated-media-box',
  unit:'utf16-code-unit', provider:'apple-pdfkit-text', revision:null, text, regions:[]
})) });
const old = obs(3, '港で会う。','古い港。'), edited = '⛵港で会う。港で会う。';
const reviewed = { file, title:'港', sourceId:null, observation:old,
  reviewedPages:[{page:3,text:old.pages[0].text}, {page:4,text:edited}] };
test('page identity survives range movement, retained deletions, and repeated extraction', () => {
  const frozen = JSON.stringify(reviewed), raw = obs(4, '港の誤読。','五。');
  const result = api.reextractFileDraft(reviewed,raw);
  assert.deepEqual(result.reviewedPages,[{page:4,text:edited},{page:5,text:'五。'}]);
  assert.deepEqual(result.observation,raw);
  assert.equal(JSON.stringify(reviewed), frozen);
  assert.deepEqual(api.reextractFileDraft(result,raw),result);
  const refresh = api.reextractFileDraft(reviewed,obs(3,'三。','四。'));
  assert.equal(refresh.reviewedPages[0].text,'三。');
  const empty = structuredClone(reviewed); empty.reviewedPages[1].text = '';
  assert.equal(api.reextractFileDraft(empty,raw).reviewedPages[0].text,'');
  assert.throws(() => api.reextractFileDraft(reviewed,obs(5,'五。')), {code:'file-edits-outside-range'});
  assert.throws(() => api.reextractFileDraft(reviewed,{...raw,file:{...file,sha256:'a'.repeat(64)}}), {code:'file-mismatch'});
  assert.equal(JSON.stringify(reviewed), frozen);
});
test('the second occurrence on a corrected page points to its own page and has no invented regions or rights', () => {
  const document = api.reviewFileText(old,reviewed.reviewedPages);
  const inbox = api.addFileCapture(null,{id:a,capturedAt:now,title:reviewed.title,sourceId:null,file,document});
  const capture = api.selectSourceCapture(inbox,a), draft = {revision:a,input:reviewed};
  const start = edited.lastIndexOf('港'), point = {revision:a,field:'file-page-text-4',start,end:start+1};
  const mark = api.sourceDraftMark(draft,point,capture,document);
  assert.deepEqual(mark,{sourceId:a,sourceDigest:sha(document.body),start:document.body.lastIndexOf('港'),end:document.body.lastIndexOf('港')+1,quote:'港'});
  const {sourceId,...range}=mark;
  assert.deepEqual(api.selectFileTextRange(inbox,sourceId,range),{pages:[{page:4,changed:true,regions:[]}]});
  for (const op of ['sync-body','ai-transform','synthesize-audio']) assert.equal(capture.candidate.article.capabilities[op].status,'unknown');
  assert.equal(api.sourceDraftMark(draft,point,capture,{...document,bodySha256:sha('different')}),null);
  assert.equal(api.sourceDraftMark(draft,{...point,field:'file-page-text-9'},capture,document),null);
});
test('recovery rejects stale replacements without clobbering another draft or stale consumption', () => {
  let raw=null, live=true, quota=false;
  const storage = {getItem:()=>raw, setItem:(_,v)=>{ if (quota) throw Error('quota');raw=v; }, removeItem:()=>{raw=null;}};
  const recovery = api.createFileCaptureRecovery({storage,databaseName:'synthetic',installationText:'heldout',assertCurrent:()=>live});
  recovery.edit(reviewed,a,now,null);
  const first = raw;
  assert.throws(()=>recovery.edit(reviewed,b,now,null), {code:'draft-changed'});
  assert.equal(raw,first);
  const newer = {...reviewed,title:'修正後'};
  recovery.edit(newer,b,now,a);
  const saved = raw;
  assert.throws(()=>recovery.edit(reviewed,c,now,a), {code:'draft-changed'});
  assert.equal(recovery.consume(a),false);
  assert.equal(raw,saved);
  quota=true;
  assert.throws(()=>recovery.edit(reviewed,c,now,b),/quota/);
  assert.equal(raw,saved);quota=false;live=false;
  assert.throws(()=>recovery.edit(reviewed,c,now,b),{code:'capture-owner-changed'});
  assert.equal(raw,saved);live=true;
  for (const bad of ['{',JSON.stringify({...JSON.parse(saved),installation:'other'})]) {
    raw=bad;
    assert.throws(()=>recovery.edit(reviewed,c,now,b),{code:'capture-recovery-unreadable'});
    assert.equal(raw,bad);
  }
  raw=saved;
  assert.deepEqual(recovery.read().input,newer);
  assert.equal(recovery.consume(b),true);
  assert.equal(raw,null);
});
test('a mark is an exact UTF-16 span on the submitted revision, never a best match', () => {
  const text='🔖港で会う。\nか\u3099っこうの港で会う。', input={text,url:'',title:'海'};
  const capture=api.createSourceCapture({id:a,capturedAt:now,...input}), draft={revision:a,input};
  const start=text.lastIndexOf('港'), point={revision:a,field:'source-capture-text',start,end:start+1};
  assert.deepEqual(api.sourceDraftMark(draft,point,capture),{sourceId:a,sourceDigest:sha(text),start,end:start+1,quote:'港'});
  const kana=text.indexOf('か');
  for (const change of [{revision:b},{field:'transcript-import-text'},{end:start},{start:-1},{end:text.length+1},
    {start:1,end:2},{start:kana,end:kana+1},{start:kana+1,end:kana+2}]) {
    assert.equal(api.sourceDraftMark(draft,{...point,...change},capture),null);
  }
  assert.equal(api.sourceDraftMark({...draft,input:{...input,text:text+'。'}},point,capture),null);
  assert.equal(api.sourceDraftMark(draft,point,{...capture,id:b}),null);
});
test('a paste either fits as a whole or leaves the editor untouched', () => {
  const full={selectionStart:0,selectionEnd:0,maxLength:120000,value:'海'.repeat(120000)};
  assert.equal(api.fitsSourcePaste(full,'海'),false);
  assert.equal(api.fitsSourcePaste({...full,selectionEnd:1},'🔖'),false);
  assert.equal(api.fitsSourcePaste({...full,selectionEnd:2},'🔖'),true);
  assert.equal(api.fitsSourcePaste({...full,selectionEnd:2},'\r\n海'),true);
  assert.equal(api.fitsSourcePaste({...full,selectionEnd:2},'\r\n海港'),false);
  assert.equal(api.fitsSourcePaste({...full,selectionEnd:120000},'港'.repeat(120001)),false);
  const page={value:'海',selectionStart:1,selectionEnd:1,maxLength:12};
  assert.equal(api.fitsSourcePaste(page,'港',8+2),true);
  assert.equal(api.fitsSourcePaste(page,'港。',8+2),false);
  assert.equal(full.value.length,120000);
});
