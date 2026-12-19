import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readingTitle} from '../modules/reader-english.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const catalog=JSON.parse(read('data/articles/index.json')).articles;
test('a display title never detaches from a cited Japanese original and its translation',()=>{
 const row={id:'untested',title:'音',titleEn:'Sound'};
 const h={...row,ja:'雨の音',en:'The Sound of Rain'};
 assert.equal(readingTitle(row),row.title);
 const example={...row,editorialHeading:h};assert.equal(readingTitle(example),h.ja);
 assert.equal(readingTitle(example,true),h.en);
 for (const edit of [{id:'second'},{title:'水'},{titleEn:'Music'},{editorialHeading:{...h,en:' '}},{editorialHeading:null}]){
   const p={...example,...edit};assert.equal(readingTitle(p),p.title);assert.equal(readingTitle(p,true),p.titleEn);
 }
 assert.equal(readingTitle(),undefined);
 assert.equal(catalog.length,156);
 const before=JSON.stringify(catalog);let changes=0;
 for(const p of catalog){
  const h=p.editorialHeading;
  assert.equal(readingTitle(p),h?.ja || p.title);
  assert.equal(readingTitle(p,true),h?.en || p.titleEn);
  if(h){changes++;assert.equal(p.id,h.id);assert.equal(h.title,p.title);assert.equal(h.titleEn,p.titleEn);}
  if(p.id==='bunki-essay-n2-feel-jingu-musubi'){assert.match(readingTitle(p),/伊勢神宮/);assert.match(readingTitle(p,true),/Ise Shrine/);}
 }
 assert.ok(changes>=4);assert.equal(JSON.stringify(catalog),before);
 assert.match(read('tools/build_articles.py'),/^CURATED_ROW_FIELDS = .*"editorialHeading"/m);
 const logic=read('modules/reader-english.mjs');
 for (const row of catalog)assert.ok(!logic.includes("'"+row.id+"'"),row.id);
});
test('the same title is available at other entrances and adjacent controls own their hitboxes',()=>{
 const s=read('corridor.js');
 assert.match(s,/label: readingTitle\(passage\(\)\)/);
 assert.match(s,/parts\.push\(readingTitle\(passage\(\)\)\)/);
 assert.match(s,/review-next-title', readingTitle\(read\.passage\)/);
 assert.match(read('modules/drift.mjs'),/readingTitle\(unfinished\)/);
 assert.match(read('modules/learner.mjs'),/readingTitle\(story\)/);
 assert.match(read('modules/voice-layer.mjs'),/reader\.title = String\(readingTitle\(p\)/);
 assert.match(read('rooms/read.css'),/\.reader-hero:first-child\s*\{\s*margin-top: calc\(-1/);
});
