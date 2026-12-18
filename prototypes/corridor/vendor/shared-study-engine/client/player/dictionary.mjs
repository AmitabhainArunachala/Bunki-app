const V2_SHARDED_FORMAT='nsrs-offline-dictionary/v2-sharded';
const fail=message=>{throw Error(`Offline dictionary: ${message}`);};
const strings=value=>Array.isArray(value)&&value.every(s=>typeof s==='string'&&s.trim());
const hira=s=>(s||'').normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const hash=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const DEFAULT_MAX_PASSAGE_CACHE_BYTES=24*1024;
const MAX_RETAINED_PASSAGES=8;
const ACTIVE_ENTRY_LRU_LIMIT=64;
const encoder=new TextEncoder();
function compareCodepoints(a,b){
 if(a===b)return 0;
 let ia=0,ib=0;const la=a.length,lb=b.length;
 while(ia<la&&ib<lb){
  const ca=a.codePointAt(ia),cb=b.codePointAt(ib);
  if(ca!==cb)return ca<cb?-1:1;
  ia+=ca>0xffff?2:1;ib+=cb>0xffff?2:1;
 }
 return ia<la?1:ib<lb?-1:0;
}
function freezeExactDictionaryEntry(entry){return entry?Object.freeze({...entry,kind:'dictionary'}):null;}
// A published token and a phrase part can both name an exact indexed entry.
// Do not widen that witness to all same-spelling entries currently resident.
function exactIndexedWord(entry,surface,reading){
 if(!['JMdict','KANJIDIC2'].includes(entry?.source)||entry.lemma!==surface||hira(entry.reading)!==hira(reading))return null;
 return freezeExactDictionaryEntry(entry);
}

// Study records are keyed by task and field. Several tasks can have the
// same sentence with different token boundaries, senses or pronunciations.
// Pick the record by the same address for both rendering and late lookup.
// Unscoped searches, manual cards and auxiliary sheets keep text lookup.
// A grammar back renders examples from this lesson's other tasks, too.
// Match their immutable task addresses. A text-only lookup could fuse two
// lessons that used the same sentence with different senses.
function grammarSourceKeys(tasks) {
 const address=(guid,id)=>JSON.stringify([guid,id]);
 const examples=new Map();
 for(const e of tasks.values()){
  if(!e.noteGuid||!e.passageId||!e.ja)continue;
  const k=address(e.noteGuid,e.passageId);
  examples.set(k,examples.has(k)?null:e);
 }
 return (entry,context)=>{
  if(!context?.exampleId||!entry?.noteGuid)return null;
  const e=examples.get(address(entry.noteGuid,context.exampleId));
  return e?.taskKey&&e.ja===context.ja?e.taskKey+'|passage':null;
 };
}

function passageLookups(resolveFromContext,byKey,byText,exampleKey){
 const scoped=(entry,field)=>entry?.contractId==='vocabulary.read.v1'&&!entry.manual&&field==='passage';
 function recordFor(entry,text,field,source=null){
  const record=byKey(`${entry?.taskKey}|${field}`);
  if(scoped(entry,field)){
   if(typeof entry.taskKey!=='string'||!entry.taskKey||typeof text!=='string'||entry.ja!==text)return null;
   return record?.text===text?record:null;
  }
  if(entry?.contractId?.startsWith('grammar.')&&entry.grammarRecord&&!entry.manual&&
     (field==='definition'||field==='passage')&&(!source||source.recordRevision!=null)){
   if(!text||typeof text!=='string')return null;
   const candidates=field==='passage'?(entry.grammarRecord.examples||[]).filter(x=>
     x.ja===text&&(!source?.exampleId||source.exampleId===x.exampleId)):[];
   if(candidates.length>1)return null;
   const key=candidates.length===1?exampleKey(entry,candidates[0]):null;
   const own=key?byKey(key):record?.text===text?record:byKey('context:'+text);
   return own?.text===text?own:null;
  }
  return record&&record.text===text?record:byText(text);
 }
 function segments(entry,text,field,source=null){
  return recordFor(entry,text,field,source)?.tokens??null;
 }
 function resolve(info,entry){
  const text=info?.source?.context;
  if(entry?.contractId?.startsWith('grammar.')&&info?.source?.recordRevision!=null){
   const own=recordFor(entry,text,info.location,info.source);
   // An evicted example is not an unindexed field. The remaining forms
   // in memory may describe an entirely different use of this spelling.
   if(!own&&info.source.field==='example'&&Array.isArray(entry.grammarRecord?.examples)){
    const row=entry.grammarRecord.examples.find(ex=>ex.exampleId===info.source.exampleId);
    if(exampleKey(entry,row))return Object.freeze({kind:'pending',lemma:info.surface,reading:null});
   }
   return resolveFromContext(info,own);
  }
  if(!scoped(entry,info?.location))return resolveFromContext(info,byText(text));
  const record=recordFor(entry,text,info.location);
  // A missing, evicted or stale shard must not borrow another task's
  // evidence. The caller can still identify its own marked question.
  if(!record||(info.source?.field!=null&&info.source.field!==info.location))
   return Object.freeze({kind:'pending',lemma:info.surface,reading:null});
  return resolveFromContext(info,record);
 }
 return {resolve,segments};
}

function buildCoreIndexes(input,catalog){
 const entries=new Map(),forms=new Map(),decks=new Map();
 for(const [key,raw] of Object.entries(input.entries)){
  if(typeof raw.lemma!=='string'||!raw.lemma||typeof raw.reading!=='string'||!strings(raw.glosses)||!['JMdict','KANJIDIC2','deck'].includes(raw.source))fail('invalid JMdict entry');
  const entry=Object.freeze({...raw,glosses:Object.freeze([...raw.glosses])});entries.set(key,entry);
  for(const form of new Set([entry.lemma,...(entry.forms||[])])){if(typeof form!=='string')fail('invalid dictionary form');const list=forms.get(form)||[];list.push(entry);forms.set(form,list);}
 }
 for(const card of catalog.filter(e=>e.contractId==='vocabulary.read.v1')){
  for(const form of new Set([card.term,card.form].filter(Boolean))){
   const list=decks.get(form)||[];
   if(!list.some(e=>e.noteGuid===card.noteGuid))list.push(card);
   decks.set(form,list);
  }
 }
 const sources=new Map(),grammarTasks=new Map(),textToKeys=new Map();
 const registerSource=(key,text)=>{
  if(typeof text!=='string')return;
  sources.set(key,text);
  const list=textToKeys.get(text);
  if(list){if(!list.includes(key))list.push(key);}else textToKeys.set(text,[key]);
 };
 for(const e of catalog){
  if(typeof e.contractId==='string'&&e.contractId.startsWith('grammar.')&&!grammarTasks.has(e.taskKey))grammarTasks.set(e.taskKey,e);
  for(const [field,text] of [['passage',e.ja],['definition',e.defJa]])registerSource(`${e.taskKey}|${field}`,text);
  if(Array.isArray(e.collocations)){
   for(let i=0;i<e.collocations.length;i++)registerSource(`${e.taskKey}|collocation|${i}`,e.collocations[i]);
  }
  if(e.grammarRecord){
   for(const text of [e.grammarRecord.pattern,e.grammarRecord.meaning,e.grammarRecord.formation,e.grammarRecord.nuance,...(e.grammarRecord.examples||[]).map(x=>x.ja)]){
    registerSource(`context:${text}`,text);
   }
  }
 }
 const kanji=new Map();
 for(const [glyph,raw] of Object.entries(input.kanji)){
  if([...glyph].length===1&&strings(raw.meanings)&&strings(raw.readings))kanji.set(glyph,Object.freeze({...raw,source:'KANJIDIC2'}));
 }
 function choose(list,reading){if(!list?.length)return null;const exact=reading?list.filter(e=>hira(e.reading)===hira(reading)):list;return exact.length===1?exact[0]:null;}
 function chooseDeck(lemma,reading){return choose(decks.get(lemma),reading);}
 // Explicit reviewed compounds bypass morphological chunks only when the bound
 // dictionary has one exact form/reading match. Ambiguous senses stay unresolved.
 function resolveExact(surface,reading,entryKey=undefined){
  if(typeof surface!=='string'||!surface||typeof reading!=='string'||!reading)return null;
  if(entryKey!==undefined)return exactIndexedWord(entries.get(entryKey),surface,reading);
  const entry=choose(forms.get(surface)?.filter(entry=>entry.source!=='deck'),reading);
  return freezeExactDictionaryEntry(entry);
 }
 // Character facts are an exact lookup, independent of JMdict word-sense priority.
 function resolveKanji(glyph){
  if(typeof glyph!=='string'||[...glyph].length!==1||!/^\p{Script=Han}$/u.test(glyph)||['々','〻'].includes(glyph))return null;
  const value=kanji.get(glyph);return value?Object.freeze({...value,kind:'kanji',lemma:glyph}):null;
 }
 function resolveFromContext(info,context){
  const tokens=context?.tokens,validSpan=info.source?.context?.slice(info.span?.start,info.span?.end)===info.surface,token=validSpan?tokens?.find(t=>t.start<=info.span.start&&t.end>=info.span.end):null;
  const chunk=validSpan?context?.chunks.find(c=>c.start<=info.span.start&&c.end>=info.span.end):null;
  if(chunk){const entry=entries.get(chunk.entryKey),deck=entry?chooseDeck(entry.lemma,entry.reading):chooseDeck(chunk.surface,null);return Object.freeze({kind:'chunk',...chunk,lemma:chunk.surface,reading:chunk.reading||null,glosses:chunk.contextGloss?[chunk.contextGloss]:chunk.glosses||entry?.glosses||[],deck});}
  const entry=token?.entryKey?entries.get(token.entryKey):choose(forms.get(token?.lemma||info.surface),token?.reading||info.reading);
  const lemma=token?.lemma||entry?.lemma||info.surface,reading=entry?.reading||token?.reading||info.reading;
  const deck=choose(decks.get(lemma),reading)||choose(decks.get(info.surface),reading);
  if(deck)return Object.freeze({kind:'deck',lemma:deck.term,reading:deck.reading,glosses:[deck.meaning],deck,entry});
  const glyph=kanji.get(info.surface);if(glyph&&(!entry||entry.source==='KANJIDIC2'))return Object.freeze({kind:'kanji',lemma:info.surface,...glyph});
  if(entry&&entry.source!=='deck')return Object.freeze({kind:'dictionary',...entry});
  return Object.freeze({kind:'pending',lemma,reading:reading||null});
 }
 return {entries,forms,decks,sources,grammarTasks,textToKeys,kanji,choose,chooseDeck,resolveExact,resolveKanji,resolveFromContext};
}

function compilePassageRecord(key,record,text,digest,computedDigest,{entries,grammarTasks,chooseDeck}){
 if(typeof text!=='string'||!Array.isArray(record.tokens)||!digest||computedDigest!==digest)fail(`source mismatch ${key}`);
 const cp=[...text],boundaries=[0];for(const c of cp)boundaries.push(boundaries.at(-1)+c.length);
 let previous=0;const tokens=[];
 for(const token of record.tokens){
  if(!Number.isInteger(token.start)||!Number.isInteger(token.end)||token.start<previous||token.end<=token.start||token.end>cp.length||cp.slice(token.start,token.end).join('')!==token.surface||token.entryKey&&!entries.has(token.entryKey))fail(`invalid token ${key}`);
  const start=boundaries[token.start],end=boundaries[token.end];
  tokens.push(Object.freeze({...token,start,end,unit:'utf16-code-unit',isWord:/[\p{L}\p{N}]/u.test(token.surface)}));
  previous=token.end;
 }
 const chunks=[];let chunkEnd=0;
 for(const chunk of record.chunks||[]){
  if(!Number.isInteger(chunk.start)||!Number.isInteger(chunk.end)||chunk.start<chunkEnd||chunk.end<=chunk.start||chunk.end>cp.length||cp.slice(chunk.start,chunk.end).join('')!==chunk.surface||chunk.entryKey&&!entries.has(chunk.entryKey))fail(`invalid chunk ${key}`);
  chunkEnd=chunk.end;
  const parts=(chunk.parts||[]).map(part=>{const source=entries.get(part.entryKey);if(part.entryKey&&!source)fail(`missing chunk part ${key}`);return Object.freeze({...part,...(source?{glosses:source.glosses,source:source.source}:{}),deck:chooseDeck(part.lemma,source?.reading||part.reading)});});
  const grammar=chunk.grammarTaskKey?grammarTasks.get(chunk.grammarTaskKey):null;if(chunk.grammarTaskKey&&!grammar)fail(`missing chunk grammar ${key}`);
  chunks.push(Object.freeze({...chunk,start:boundaries[chunk.start],end:boundaries[chunk.end],parts:Object.freeze(parts),grammar}));
 }
 return Object.freeze({text,tokens:Object.freeze(tokens),chunks:Object.freeze(chunks)});
}

function binarySearchShard(shards,key){
 let lo=0,hi=shards.length-1;
 while(lo<=hi){
  const mid=(lo+hi)>>>1,shard=shards[mid];
  if(compareCodepoints(key,shard.firstKey)<0)hi=mid-1;
  else if(compareCodepoints(key,shard.lastKey)>0)lo=mid+1;
  else return shard;
 }
 return null;
}

function keysForCatalogEntry(entry){
 if(!entry||typeof entry!=='object')return [];
 const keys=[];
 if(typeof entry.taskKey==='string'&&entry.taskKey){
  if(typeof entry.ja==='string'&&entry.ja)keys.push(`${entry.taskKey}|passage`);
  if(typeof entry.defJa==='string'&&entry.defJa)keys.push(`${entry.taskKey}|definition`);
  if(Array.isArray(entry.collocations)){
   for(let i=0;i<entry.collocations.length;i++){
    if(typeof entry.collocations[i]==='string'&&entry.collocations[i])keys.push(`${entry.taskKey}|collocation|${i}`);
   }
  }
 }
 if(entry.grammarRecord){
  for(const text of [entry.grammarRecord.pattern,entry.grammarRecord.meaning,entry.grammarRecord.formation,entry.grammarRecord.nuance,...(entry.grammarRecord.examples||[]).map(x=>x.ja)]){
   if(typeof text==='string'&&text)keys.push(`context:${text}`);
  }
 }
 return keys;
}

function estimateRecordBytes(key,record){
 return encoder.encode(key).byteLength+encoder.encode(record.text).byteLength+record.tokens.length*112+record.chunks.length*192+64;
}

function validateEntry(raw){
 if(!raw||typeof raw!=='object'||typeof raw.lemma!=='string'||!raw.lemma||typeof raw.reading!=='string'||!strings(raw.glosses)||!['JMdict','KANJIDIC2','deck'].includes(raw.source))fail('invalid JMdict entry');
 if(raw.forms!==undefined&&(!Array.isArray(raw.forms)||!raw.forms.every(f=>typeof f==='string')))fail('invalid dictionary form');
 Object.freeze(raw.glosses);
 if(Array.isArray(raw.forms))Object.freeze(raw.forms);
 return Object.freeze(raw);
}

function addFormKey(map,form,entryKey){
 const existing=map.get(form);
 if(existing===undefined)map.set(form,entryKey);
 else if(typeof existing==='string'){if(existing!==entryKey)map.set(form,[existing,entryKey]);}
 else if(!existing.includes(entryKey))existing.push(entryKey);
}

function addEntryForms(formsMap,entryKey,entry){
 for(const form of new Set([entry.lemma,...(entry.forms||[])])){
  if(typeof form!=='string')fail('invalid dictionary form');
  const existing=formsMap.get(form);
  if(existing===undefined)formsMap.set(form,[entryKey,entry]);
  else if(Array.isArray(existing)&&typeof existing[0]==='string'){
   if(existing[0]!==entryKey)formsMap.set(form,new Map([[existing[0],existing[1]],[entryKey,entry]]));
  }else existing.set(entryKey,entry);
 }
}

function collectFormMatches(formsMap,surface,out){
 const hit=formsMap.get(surface);
 if(!hit)return;
 if(Array.isArray(hit))out.set(hit[0],hit[1]);
 else for(const [k,v] of hit)out.set(k,v);
}

function binarySearchEntryChunk(entryChunks,key){
 let lo=0,hi=entryChunks.length-1;
 while(lo<=hi){
  const mid=(lo+hi)>>>1,chunk=entryChunks[mid];
  if(!chunk.firstKey||!chunk.lastKey)return null;
  if(compareCodepoints(key,chunk.firstKey)<0)hi=mid-1;
  else if(compareCodepoints(key,chunk.lastKey)>0)lo=mid+1;
  else return chunk;
 }
 return null;
}

function compileShardedPassageRecord(key,record,text,digest,computedDigest,{hasEntry,getEntry,grammarTasks,chooseDeck}){
 if(typeof text!=='string'||!Array.isArray(record.tokens)||!digest||computedDigest!==digest)fail(`source mismatch ${key}`);
 const cp=[...text],boundaries=[0];for(const c of cp)boundaries.push(boundaries.at(-1)+c.length);
 let previous=0;const tokens=record.tokens;
 for(let i=0;i<tokens.length;i++){
  const token=tokens[i];
  if(!Number.isInteger(token.start)||!Number.isInteger(token.end)||token.start<previous||token.end<=token.start||token.end>cp.length||cp.slice(token.start,token.end).join('')!==token.surface||token.entryKey&&!hasEntry(token.entryKey))fail(`invalid token ${key}`);
  previous=token.end;
  token.start=boundaries[token.start];
  token.end=boundaries[token.end];
  token.unit='utf16-code-unit';
  token.isWord=/[\p{L}\p{N}]/u.test(token.surface);
  Object.freeze(token);
 }
 Object.freeze(tokens);
 const rawChunks=Array.isArray(record.chunks)?record.chunks:[];
 let chunkEnd=0;
 for(let i=0;i<rawChunks.length;i++){
  const chunk=rawChunks[i];
  if(!Number.isInteger(chunk.start)||!Number.isInteger(chunk.end)||chunk.start<chunkEnd||chunk.end<=chunk.start||chunk.end>cp.length||cp.slice(chunk.start,chunk.end).join('')!==chunk.surface||chunk.entryKey&&!hasEntry(chunk.entryKey))fail(`invalid chunk ${key}`);
  chunkEnd=chunk.end;
  const parts=(chunk.parts||[]).map(part=>{
   const source=part.entryKey?getEntry(part.entryKey):null;
   if(part.entryKey&&!source)fail(`missing chunk part ${key}`);
   return Object.freeze({...part,...(source?{glosses:source.glosses,source:source.source}:{}),deck:chooseDeck(part.lemma,source?.reading||part.reading)});
  });
  const grammar=chunk.grammarTaskKey?grammarTasks.get(chunk.grammarTaskKey):null;
  if(chunk.grammarTaskKey&&!grammar)fail(`missing chunk grammar ${key}`);
  chunk.start=boundaries[chunk.start];
  chunk.end=boundaries[chunk.end];
  chunk.parts=Object.freeze(parts);
  chunk.grammar=grammar;
  Object.freeze(chunk);
 }
 Object.freeze(rawChunks);
 return Object.freeze({text,tokens,chunks:rawChunks});
}

function collectRecordEntryKeys(record,out){
 for(const t of record.tokens)if(t.entryKey)out.add(t.entryKey);
 for(const c of record.chunks){
  if(c.entryKey)out.add(c.entryKey);
  for(const p of c.parts||[])if(p.entryKey)out.add(p.entryKey);
 }
}

async function prepareShardedDictionary(input,catalog,options={}){
 if(!input.manifest||!Array.isArray(input.manifest.shards)||(!input.kanjiPacked&&!input.kanji)||!input.attribution||typeof input.loadShard!=='function')fail('missing sharded manifest or loader');
 const shards=input.manifest.shards;
 const shardById=new Map(shards.map(s=>[s.id,s]));
 const entryChunks=Array.isArray(input.entryChunks)?input.entryChunks:(Array.isArray(input.manifest.core?.chunks)?input.manifest.core.chunks.filter(c=>c.kind==='entries'):[]);
 const lazyEntries=typeof input.loadEntryChunk==='function'&&entryChunks.length>0;
 const extraTextIndex=input.manifest.extraTextIndex&&typeof input.manifest.extraTextIndex==='object'?input.manifest.extraTextIndex:{};

 // Lean catalog index: avoids duplicating 31,445 passage strings into two giant Maps at boot.
 const byTaskKey=new Map(),grammarTasks=new Map(),decks=new Map(),grammarContextTexts=new Set();
 for(const e of catalog){
  if(typeof e.taskKey==='string'&&e.taskKey)byTaskKey.set(e.taskKey,e);
  if(typeof e.contractId==='string'&&e.contractId.startsWith('grammar.')&&!grammarTasks.has(e.taskKey))grammarTasks.set(e.taskKey,e);
  if(e.contractId==='vocabulary.read.v1'){
   const t=e.term,f=e.form;
   const pair=t&&f&&t!==f?[t,f]:t?[t]:f?[f]:[];
   for(const form of pair){
    const prev=decks.get(form);
    if(prev===undefined)decks.set(form,e);
    else if(Array.isArray(prev)){if(!prev.some(x=>x.noteGuid===e.noteGuid))prev.push(e);}
    else if(prev.noteGuid!==e.noteGuid)decks.set(form,[prev,e]);
   }
  }
  if(e.grammarRecord){
   for(const text of [e.grammarRecord.pattern,e.grammarRecord.meaning,e.grammarRecord.formation,e.grammarRecord.nuance,...(e.grammarRecord.examples||[]).map(x=>x.ja)]){
    if(typeof text==='string')grammarContextTexts.add(text);
   }
  }
  if(e.ja&&!binarySearchShard(shards,`${e.taskKey}|passage`))fail(`missing passage ${e.taskKey}`);
 }

 // Use packed kanji map from loadOfflineDictionaryV2 directly so 2,400 nested
 // kanji objects are never inflated onto the V8 heap at boot.
 const kanjiPacked=input.kanjiPacked instanceof Map?input.kanjiPacked:null;
 const kanjiRaw=kanjiPacked?null:Object.create(null);
 if(!kanjiPacked){
  for(const [glyph,raw] of Object.entries(input.kanji)){
   if([...glyph].length===1&&strings(raw.meanings)&&strings(raw.readings))kanjiRaw[glyph]=raw;
  }
 }
 const lookupKanji=glyph=>{
  if(kanjiPacked){
   const packed=kanjiPacked.get(glyph);
   return packed?JSON.parse(packed):null;
  }
  return kanjiRaw[glyph]||null;
 };

 // Boot reviewedEntries (or legacy eager input.entries when loadEntryChunk is not provided).
 const reviewedEntries=new Map(),reviewedForms=new Map();
 const initialEntries=lazyEntries?(input.reviewedEntries||{}):(input.entries||input.reviewedEntries||{});
 for(const [key,raw] of Object.entries(initialEntries)){
  const entry=validateEntry(raw);
  reviewedEntries.set(key,entry);
  addEntryForms(reviewedForms,key,entry);
 }
 const authenticatedEntryCount=Number.isSafeInteger(input.totalEntriesCount)&&input.totalEntriesCount>=0
  ?input.totalEntriesCount
  :(entryChunks.length>0?entryChunks.reduce((sum,c)=>sum+(Number.isSafeInteger(c.count)?c.count:0),0):reviewedEntries.size);

 // Pack active shard JMdict entries as compact JSON strings (plus a lean form->entryKey
 // index and tiny 64-entry parsed LRU) so large shards never retain ~1,500 full JS entry objects.
 const activeEntriesPacked=new Map();
 const activeFormKeys=new Map();
 const activeEntryLru=new Map();
 const pinnedEntries=new Map();
 const pinnedEntryRefCounts=new Map();
 const hasEntry=key=>activeEntriesPacked.has(key)||reviewedEntries.has(key)||pinnedEntries.has(key);
 function getEntry(key){
  const reviewed=reviewedEntries.get(key);
  if(reviewed)return reviewed;
  const pinned=pinnedEntries.get(key);
  if(pinned)return pinned;
  const cached=activeEntryLru.get(key);
  if(cached)return cached;
  const packed=activeEntriesPacked.get(key);
  if(!packed)return null;
  const parsed=validateEntry(JSON.parse(packed));
  if(activeEntryLru.size>=ACTIVE_ENTRY_LRU_LIMIT){
   activeEntryLru.delete(activeEntryLru.keys().next().value);
  }
  activeEntryLru.set(key,parsed);
  return parsed;
 }
 function putActiveEntry(entryKey,entry){
  activeEntriesPacked.set(entryKey,JSON.stringify(entry));
  addFormKey(activeFormKeys,entry.lemma,entryKey);
  if(Array.isArray(entry.forms)){
   for(const f of entry.forms)addFormKey(activeFormKeys,f,entryKey);
  }
 }
 const getDeckList=form=>{const v=decks.get(form);return v===undefined?null:Array.isArray(v)?v:[v];};
 function choose(list,reading){if(!list?.length)return null;const exact=reading?list.filter(e=>hira(e.reading)===hira(reading)):list;return exact.length===1?exact[0]:null;}
 function chooseDeck(lemma,reading){return choose(getDeckList(lemma),reading);}
 function matchesForm(entry,surface){
  if(entry.lemma===surface)return true;
  if(Array.isArray(entry.forms))return entry.forms.includes(surface);
  return false;
 }
 function getFormEntries(surface){
  const merged=new Map();
  collectFormMatches(reviewedForms,surface,merged);
  const activeHit=activeFormKeys.get(surface);
  if(typeof activeHit==='string'){
   const e=getEntry(activeHit);
   if(e)merged.set(activeHit,e);
  }else if(Array.isArray(activeHit)){
   for(const ek of activeHit){
    const e=getEntry(ek);
    if(e)merged.set(ek,e);
   }
  }
  for(const [k,v] of pinnedEntries)if(matchesForm(v,surface))merged.set(k,v);
  return merged.size?[...merged.values()]:null;
 }
 function resolveExact(surface,reading,entryKey=undefined){
  if(typeof surface!=='string'||!surface||typeof reading!=='string'||!reading)return null;
  if(entryKey!==undefined)return exactIndexedWord(getEntry(entryKey),surface,reading);
  const list=getFormEntries(surface)?.filter(entry=>entry.source!=='deck');
  const entry=choose(list,reading);
  return freezeExactDictionaryEntry(entry);
 }
 function resolveKanji(glyph){
  if(typeof glyph!=='string'||[...glyph].length!==1||!/^\p{Script=Han}$/u.test(glyph)||['々','〻'].includes(glyph))return null;
  const value=lookupKanji(glyph);
  return value?Object.freeze({...value,source:'KANJIDIC2',kind:'kanji',lemma:glyph}):null;
 }
 function resolveFromContext(info,context){
  const tokens=context?.tokens,validSpan=info.source?.context?.slice(info.span?.start,info.span?.end)===info.surface,token=validSpan?tokens?.find(t=>t.start<=info.span.start&&t.end>=info.span.end):null;
  const chunk=validSpan?context?.chunks.find(c=>c.start<=info.span.start&&c.end>=info.span.end):null;
  if(chunk){const entry=chunk.entryKey?getEntry(chunk.entryKey):null,deck=entry?chooseDeck(entry.lemma,entry.reading):chooseDeck(chunk.surface,null);return Object.freeze({kind:'chunk',...chunk,lemma:chunk.surface,reading:chunk.reading||null,glosses:chunk.contextGloss?[chunk.contextGloss]:chunk.glosses||entry?.glosses||[],deck});}
  const entry=token?.entryKey?getEntry(token.entryKey):choose(getFormEntries(token?.lemma||info.surface),token?.reading||info.reading);
  const lemma=token?.lemma||entry?.lemma||info.surface,reading=entry?.reading||token?.reading||info.reading;
  const deck=choose(getDeckList(lemma),reading)||choose(getDeckList(info.surface),reading);
  if(deck)return Object.freeze({kind:'deck',lemma:deck.term,reading:deck.reading,glosses:[deck.meaning],deck,entry});
  const glyph=lookupKanji(info.surface);if(glyph&&(!entry||entry.source==='KANJIDIC2'))return Object.freeze({kind:'kanji',lemma:info.surface,...glyph,source:'KANJIDIC2'});
  if(entry&&entry.source!=='deck')return Object.freeze({kind:'dictionary',...entry});
  return Object.freeze({kind:'pending',lemma,reading:reading||null});
 }

 function expectedTextForKey(key){
  if(key.startsWith('context:')){
   const text=key.slice(8);
   return grammarContextTexts.has(text)?text:undefined;
  }
  if(key.endsWith('|passage')){
   const e=byTaskKey.get(key.slice(0,-8));
   return typeof e?.ja==='string'?e.ja:undefined;
  }
  if(key.endsWith('|definition')){
   const e=byTaskKey.get(key.slice(0,-11));
   return typeof e?.defJa==='string'?e.defJa:undefined;
  }
  const colIdx=key.lastIndexOf('|collocation|');
  if(colIdx>0){
   const e=byTaskKey.get(key.slice(0,colIdx));
   const idx=Number(key.slice(colIdx+13));
   if(Number.isInteger(idx)&&Array.isArray(e?.collocations)&&typeof e.collocations[idx]==='string')return e.collocations[idx];
  }
  return undefined;
 }

 function findCatalogKeysForText(text){
  const out=[];
  for(const e of catalog){
   if(e.ja===text)out.push(`${e.taskKey}|passage`);
   if(e.defJa===text)out.push(`${e.taskKey}|definition`);
   if(Array.isArray(e.collocations)){
    for(let i=0;i<e.collocations.length;i++)if(e.collocations[i]===text)out.push(`${e.taskKey}|collocation|${i}`);
   }
  }
  if(grammarContextTexts.has(text))out.push(`context:${text}`);
  return out;
 }

 const maxPassageCacheBytes=Number.isSafeInteger(options.maxPassageCacheBytes)&&options.maxPassageCacheBytes>=0?options.maxPassageCacheBytes:DEFAULT_MAX_PASSAGE_CACHE_BYTES;
 const coreBootJsonBytes=Number.isSafeInteger(input.coreBootJsonBytes)&&input.coreBootJsonBytes>0
  ?input.coreBootJsonBytes
  :encoder.encode(JSON.stringify({kanji:input.kanji,reviewedEntries:initialEntries,attribution:input.attribution})).byteLength;
 const coreJsonBytes=Number.isSafeInteger(input.coreJsonBytes)&&input.coreJsonBytes>0?input.coreJsonBytes:coreBootJsonBytes;
 let activeShard=null,activeShardId=null,activeShardJsonBytes=0,activeEntriesJsonBytes=0,decodeScratchBytes=0;
 let shardLoads=0,entryChunkLoads=0,shardEvictions=0,evictedBeforeLoadCount=0;
 let passageCacheBytes=0;
 const passageCache=new Map();
 const passageCacheByText=new Map();
 const bootDecodePeakBytes=Number.isSafeInteger(input.bootDecodePeakBytes)&&input.bootDecodePeakBytes>0?input.bootDecodePeakBytes:coreBootJsonBytes;
 const coreChunkCount=Number.isSafeInteger(input.coreChunkCount)?input.coreChunkCount:(Array.isArray(input.manifest.core?.chunks)?input.manifest.core.chunks.length:1);
 let peakDecodedDictionaryBytes=Math.max(coreBootJsonBytes,bootDecodePeakBytes);
 let lastDecodePeakBytes=0;
 const recordPeak=()=>{
  const current=coreBootJsonBytes+activeShardJsonBytes+activeEntriesJsonBytes+passageCacheBytes+decodeScratchBytes;
  if(current>peakDecodedDictionaryBytes)peakDecodedDictionaryBytes=current;
 };
 recordPeak();

 function clearPassageCache(keepKeys=null){
  if(!keepKeys||keepKeys.size===0){
   passageCache.clear();
   passageCacheByText.clear();
   pinnedEntries.clear();
   pinnedEntryRefCounts.clear();
   passageCacheBytes=0;
   return;
  }
  for(const [k,item] of [...passageCache.entries()]){
   if(keepKeys.has(k))continue;
   passageCache.delete(k);
   passageCacheBytes-=item.bytes;
   for(const ek of item.entryKeys){
    const next=(pinnedEntryRefCounts.get(ek)??0)-1;
    if(next<=0){pinnedEntryRefCounts.delete(ek);pinnedEntries.delete(ek);}
    else pinnedEntryRefCounts.set(ek,next);
   }
  }
  passageCacheByText.clear();
  for(const item of passageCache.values())passageCacheByText.set(item.record.text,item.record);
 }

 function evictOldestPinnedPassage(){
  const oldestKey=passageCache.keys().next().value;
  if(oldestKey===undefined)return;
  const oldest=passageCache.get(oldestKey);
  passageCache.delete(oldestKey);
  passageCacheBytes-=oldest.bytes;
  for(const ek of oldest.entryKeys){
   const next=(pinnedEntryRefCounts.get(ek)??0)-1;
   if(next<=0){pinnedEntryRefCounts.delete(ek);pinnedEntries.delete(ek);}
   else pinnedEntryRefCounts.set(ek,next);
  }
 }

 function pinPassage(key,record){
  if(!record||maxPassageCacheBytes<=0)return;
  const existing=passageCache.get(key);
  if(existing){
   passageCache.delete(key);
   passageCache.set(key,existing);
   passageCacheByText.set(record.text,record);
   return;
  }
  const size=estimateRecordBytes(key,record);
  if(size>maxPassageCacheBytes)return;
  while(passageCache.size>0&&(passageCache.size>=MAX_RETAINED_PASSAGES||passageCacheBytes+size>maxPassageCacheBytes)){
   evictOldestPinnedPassage();
  }
  const entryKeys=new Set();
  collectRecordEntryKeys(record,entryKeys);
  const trackedKeys=new Set();
  for(const ek of entryKeys){
   if(reviewedEntries.has(ek))continue;
   const e=getEntry(ek);
   if(e){
    trackedKeys.add(ek);
    pinnedEntries.set(ek,e);
    pinnedEntryRefCounts.set(ek,(pinnedEntryRefCounts.get(ek)??0)+1);
   }
  }
  passageCache.set(key,{record,bytes:size,entryKeys:trackedKeys});
  passageCacheBytes+=size;
  passageCacheByText.clear();
  for(const item of passageCache.values())passageCacheByText.set(item.record.text,item.record);
  recordPeak();
 }

 function evictActiveShard(){
  if(!activeShard)return false;
  activeShard.passages.clear();
  activeShard.byText.clear();
  activeEntriesPacked.clear();
  activeFormKeys.clear();
  activeEntryLru.clear();
  activeShard=null;
  activeShardId=null;
  activeShardJsonBytes=0;
  activeEntriesJsonBytes=0;
  shardEvictions++;
  return true;
 }

 // Serialize shard loads so two shards (or entry chunks) are NEVER decoded simultaneously.
 let loadChain=Promise.resolve();
 function ensureShard(shardId){
  if(!shardById.has(shardId))return Promise.reject(Error(`Offline dictionary: unknown shard ${shardId}`));
  const task=loadChain.then(async()=>{
   if(activeShard&&activeShard.id===shardId)return activeShard;
   const meta=shardById.get(shardId);
   // STRICT EVICT-BEFORE-LOAD: release previous shard & active entries before fetching/decoding the next.
   if(evictActiveShard())evictedBeforeLoadCount++;
   const estimatedDecodePeak=Math.max(meta.gzipBytes+meta.jsonBytes,meta.jsonBytes*2);
   decodeScratchBytes=estimatedDecodePeak;
   recordPeak();
   try{
    const raw=await input.loadShard(shardId);
    const actualDecodePeak=Number.isSafeInteger(raw.decodePeakBytes)&&raw.decodePeakBytes>0?raw.decodePeakBytes:estimatedDecodePeak;
    lastDecodePeakBytes=actualDecodePeak;
    decodeScratchBytes=actualDecodePeak;
    recordPeak();
    decodeScratchBytes=0;
    activeShardJsonBytes=raw.jsonBytes;
    recordPeak();

    const entriesList=Object.entries(raw.passages);
    // Stream ONLY the entry chunks containing keys referenced by this shard, one chunk at a time.
    // ALWAYS populate activeEntries for every key referenced by this shard (reusing already-frozen
    // objects from pinnedEntries when available) so passageCache eviction can NEVER drop an entry
    // still referenced by the currently active shard.
    if(lazyEntries){
     const neededKeys=new Set();
     let retainedEntryBytes=0;
     const requireKey=ek=>{
      if(!ek||reviewedEntries.has(ek)||activeEntriesPacked.has(ek))return;
      const pinned=pinnedEntries.get(ek);
      if(pinned){putActiveEntry(ek,pinned);retainedEntryBytes+=256;return;}
      neededKeys.add(ek);
     };
     for(const [,record] of entriesList){
      for(const t of record.tokens||[])requireKey(t.entryKey);
      for(const c of record.chunks||[]){
       requireKey(c.entryKey);
       for(const p of c.parts||[])requireKey(p.entryKey);
      }
     }
     const byChunk=new Map();
     for(const ek of neededKeys){
      const chunkMeta=binarySearchEntryChunk(entryChunks,ek);
      if(!chunkMeta)fail(`missing dictionary entry ${ek}`);
      let list=byChunk.get(chunkMeta.id);
      if(!list){list=[];byChunk.set(chunkMeta.id,list);}
      list.push(ek);
     }
     activeEntriesJsonBytes=retainedEntryBytes;
     for(const [chunkId,keys] of byChunk){
      const chunkMeta=entryChunks.find(c=>c.id===chunkId);
      const chunkEstPeak=Math.max(chunkMeta.gzipBytes+chunkMeta.jsonBytes,chunkMeta.jsonBytes*2);
      decodeScratchBytes=chunkEstPeak;
      recordPeak();
      const chunkRaw=await input.loadEntryChunk(chunkId);
      entryChunkLoads++;
      decodeScratchBytes=Math.max(chunkEstPeak,chunkRaw.decodePeakBytes||0);
      recordPeak();
      for(const ek of keys){
       if(!Object.hasOwn(chunkRaw.entries,ek))fail(`missing dictionary entry ${ek}`);
       const entry=validateEntry(chunkRaw.entries[ek]);
       putActiveEntry(ek,entry);
       retainedEntryBytes+=256;
      }
      activeEntriesJsonBytes=retainedEntryBytes;
      decodeScratchBytes=0;
      recordPeak();
     }
    }

    const uniqueTexts=new Set();
    for(const [key,record] of entriesList){
     const expectedText=expectedTextForKey(key);
     if(expectedText!==undefined){
      if(typeof record.sourceText==='string'&&record.sourceText!==expectedText)fail(`source mismatch ${key}`);
      uniqueTexts.add(expectedText);
     }else if(typeof record.sourceText==='string'){
      uniqueTexts.add(record.sourceText);
     }
    }
    const textList=[...uniqueTexts],digests=new Map();
    for(let i=0;i<textList.length;i+=64){
     await Promise.all(textList.slice(i,i+64).map(async text=>{digests.set(text,await hash(text));}));
    }
    const shardPassages=new Map(),shardByText=new Map();
    const compileCtx={hasEntry,getEntry,grammarTasks,chooseDeck};
    for(const [key,record] of entriesList){
     const digest=record.sourceSha256||record.source_sha256;
     const text=expectedTextForKey(key)??record.sourceText;
     const compiled=compileShardedPassageRecord(key,record,text,digest,digests.get(text),compileCtx);
     shardPassages.set(key,compiled);
     shardByText.set(compiled.text,compiled);
    }
    activeShard={id:shardId,jsonBytes:raw.jsonBytes,passages:shardPassages,byText:shardByText};
    activeShardId=shardId;
    activeShardJsonBytes=raw.jsonBytes;
    shardLoads++;
    recordPeak();
    return activeShard;
   }catch(error){
    activeEntriesPacked.clear();
    activeFormKeys.clear();
    activeEntryLru.clear();
    activeShard=null;activeShardId=null;activeShardJsonBytes=0;activeEntriesJsonBytes=0;
    throw error;
   }finally{
    decodeScratchBytes=0;
   }
  });
  loadChain=task.catch(()=>{});
  return task;
 }

 const findShardForKey=key=>binarySearchShard(shards,key)?.id??null;
 const lookupPassage=key=>passageCache.get(key)?.record??activeShard?.passages.get(key)??null;
 const lookupByText=text=>passageCacheByText.get(text)??activeShard?.byText.get(text)??null;

 async function ensurePassage(key){
  if(typeof key!=='string'||!key)return null;
  const cached=lookupPassage(key);
  if(cached){pinPassage(key,cached);return cached;}
  const shardId=findShardForKey(key);
  if(!shardId)return null;
  const shard=await ensureShard(shardId);
  const record=shard.passages.get(key)??null;
  if(record)pinPassage(key,record);
  return record;
 }

 async function ensurePassageByText(text){
  if(typeof text!=='string'||!text)return null;
  const cached=lookupByText(text);
  if(cached)return cached;
  const candidateKeys=findCatalogKeysForText(text);
  for(const key of candidateKeys){
   const record=await ensurePassage(key);
   if(record&&record.text===text)return record;
  }
  const contextKey=`context:${text}`;
  if(findShardForKey(contextKey)){
   const record=await ensurePassage(contextKey);
   if(record&&record.text===text)return record;
  }
  if(Object.keys(extraTextIndex).length>0){
   const digest=await hash(text);
   const shardIds=extraTextIndex[digest]||[];
   for(const shardId of shardIds){
    const shard=await ensureShard(shardId);
    const record=shard.byText.get(text);
    if(record){
     for(const [k,v] of shard.passages){if(v===record){pinPassage(k,v);break;}}
     return record;
    }
   }
  }
  return null;
 }

 function hasCardPassages(entry){
  const keys=keysForCatalogEntry(entry);
  for(const key of keys){
   if(!findShardForKey(key))continue;
   if(!lookupPassage(key))return false;
  }
  return true;
 }

 function hasPassageByText(text){
  if(typeof text!=='string'||!text)return true;
  return !!lookupByText(text);
 }

 async function ensureCardPassages(entry){
  const keys=keysForCatalogEntry(entry);
  // Drop stale prior-card passages so passageCache retains only the active card's
  // passages (supporting cross-shard cards without accumulating old cards in heap).
  clearPassageCache(new Set(keys));
  const byShard=new Map();
  for(const key of keys){
   const cached=lookupPassage(key);
   if(cached){pinPassage(key,cached);continue;}
   const shardId=findShardForKey(key);
   if(!shardId)continue;
   const list=byShard.get(shardId);
   if(list)list.push(key);else byShard.set(shardId,[key]);
  }
  // Load active shard's needed keys first (0 eviction), then any straddling shard sequentially.
  const ordered=[...byShard.keys()].sort((a,b)=>a===activeShardId?-1:b===activeShardId?1:compareCodepoints(a,b));
  for(const shardId of ordered){
   const shard=await ensureShard(shardId);
   for(const key of byShard.get(shardId)){
    const record=shard.passages.get(key);
    if(record)pinPassage(key,record);
   }
  }
  return true;
 }

 async function ensurePassages(target){
  if(!target)return false;
  if(typeof target==='string')return !!(await ensurePassage(target));
  if(Array.isArray(target)){
   for(const item of target){
    if(typeof item==='string')await ensurePassage(item);
    else if(item&&typeof item==='object')await ensureCardPassages(item);
   }
   return true;
  }
  if(typeof target==='object')return ensureCardPassages(target);
  return false;
 }

 const exampleKey=grammarSourceKeys(grammarTasks);
 // Most taps share the card cache. A grammar page can also display a
 // sibling exercise. Fetch that exact record only on demand, even if a
 // matching string from another lesson is already warm.
 function exampleAddress(entry,info){
  const source=info?.source,record=entry?.grammarRecord;
  if(!record||source?.field!=='example'||info.location!=='passage'||entry.manual||
     !entry.contractId?.startsWith('grammar.')||!source.exampleId||
     !record.contentRevision||record.contentRevision!==source.recordRevision||
     record.guid!==entry.noteGuid||!Array.isArray(record.examples))return null;
  const matches=record.examples.filter(ex=>ex.exampleId===source.exampleId&&ex.ja===source.context);
  return matches.length===1?exampleKey(entry,matches[0]):null;
 }
 function hasLookupPassage(entry,info){
  const key=exampleAddress(entry,info);
  return key?lookupPassage(key)?.text===info.source.context:hasPassageByText(info?.source?.context);
 }
 async function ensureLookupPassage(entry,info){
  const key=exampleAddress(entry,info);
  if(!key)return ensurePassageByText(info?.source?.context);
  const record=await ensurePassage(key);
  return record?.text===info.source.context?record:null;
 }
 const {resolve,segments}=passageLookups(resolveFromContext,lookupPassage,text=>text?lookupByText(text):null,exampleKey);

 function memoryStats(){
  return Object.freeze({
   format:V2_SHARDED_FORMAT,
   coreBootJsonBytes,
   coreJsonBytes,
   coreChunkCount,
   bootDecodePeakBytes,
   lastDecodePeakBytes,
   activeShardId,
   activeShardJsonBytes,
   activeEntriesCount:activeEntriesPacked.size,
   reviewedEntriesCount:reviewedEntries.size,
   activeEntriesJsonBytes,
   passageCacheBytes,
   passageCacheCount:passageCache.size,
   decodeScratchBytes,
   currentDecodedDictionaryBytes:coreBootJsonBytes+activeShardJsonBytes+activeEntriesJsonBytes+passageCacheBytes+decodeScratchBytes,
   peakDecodedDictionaryBytes,
   maxShardJsonBytes:input.manifest.maxShardJsonBytes,
   shardLoads,
   entryChunkLoads,
   shardEvictions,
   evictedBeforeLoadCount,
   totalShards:shards.length,
  });
 }

 return Object.freeze({
  format:V2_SHARDED_FORMAT,
  resolve,
  resolveKanji,
  resolveExact,
  segments,
  findShardForKey,
  ensureShard,
  ensurePassage,
  ensurePassageByText,
  ensureCardPassages,
  ensurePassages,
  hasCardPassages,
  hasPassageByText,
  ownsLookupPassage:(entry,info)=>!!exampleAddress(entry,info),
  hasLookupPassage,
  ensureLookupPassage,
  evictActiveShard,
  memoryStats,
  manifest:input.manifest,
  attribution:Object.freeze(structuredClone(input.attribution)),
  entryCount:authenticatedEntryCount,
 });
}

/** Build-time morphological spans are accepted only for their exact hashed source. */
export async function prepareOfflineDictionary(input,catalog,options={}){
 if(input?.format===V2_SHARDED_FORMAT)return prepareShardedDictionary(input,catalog,options);
 if(input?.format!=='nsrs-offline-dictionary/v1'||!input.entries||!input.passages||!input.kanji||!input.attribution)fail('missing index or provenance');
 const core=buildCoreIndexes(input,catalog);
 const byText=new Map(),passages=new Map();
 // Index only catalog texts for digest-only legacy records. Explicit sourceText
 // records can supply additional texts; their bytes still need authentication.
 const catalogTexts=new Set(core.sources.values()),uniqueTexts=new Set(catalogTexts);
 for(const [key,record] of Object.entries(input.passages)){
  if(!core.sources.has(key)&&typeof record.sourceText==='string')uniqueTexts.add(record.sourceText);
 }
 const sourceTexts=[...uniqueTexts],digests=new Map(),texts=new Map();
 // Bound concurrent WebCrypto jobs on phones and avoid one async boundary per
 // passage in the validation loop. Digests are computed from exact source text.
 for(let i=0;i<sourceTexts.length;i+=128){
  await Promise.all(sourceTexts.slice(i,i+128).map(async text=>{
   const digest=await hash(text);
   digests.set(text,digest);
   if(catalogTexts.has(text))texts.set(digest,text);
  }));
 }
 for(const [key,record] of Object.entries(input.passages)){
  const digest=record.sourceSha256||record.source_sha256,text=core.sources.get(key)??record.sourceText??texts.get(digest);
  const recordOut=compilePassageRecord(key,record,text,digest,digests.get(text),core);
  passages.set(key,recordOut);byText.set(text,recordOut);
 }
 for(const e of catalog)if(e.ja&&!passages.has(`${e.taskKey}|passage`))fail(`missing passage ${e.taskKey}`);
 return Object.freeze({
  format:'nsrs-offline-dictionary/v1',
  ...passageLookups(core.resolveFromContext,key=>passages.get(key),text=>byText.get(text),grammarSourceKeys(core.grammarTasks)),
  resolveKanji:core.resolveKanji,
  resolveExact:core.resolveExact,
  ensureShard:async()=>null,
  ensurePassage:async key=>passages.get(key)??null,
  ensurePassageByText:async text=>byText.get(text)??null,
  ensureCardPassages:async()=>true,
  ensurePassages:async()=>true,
  hasCardPassages:()=>true,
  hasPassageByText:()=>true,
  attribution:Object.freeze(structuredClone(input.attribution)),
  entryCount:core.entries.size,
 });
}
