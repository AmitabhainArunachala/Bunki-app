const V2_SHARDED_FORMAT='nsrs-offline-dictionary/v2-sharded';
const fail=message=>{throw Error(`Offline dictionary: ${message}`);};
const strings=value=>Array.isArray(value)&&value.every(s=>typeof s==='string'&&s.trim());
const hira=s=>(s||'').normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const hash=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const DEFAULT_MAX_PASSAGE_CACHE_BYTES=256*1024;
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
 function resolveExact(surface,reading){
  if(typeof surface!=='string'||!surface||typeof reading!=='string'||!reading)return null;
  const entry=choose(forms.get(surface)?.filter(entry=>entry.source!=='deck'),reading);
  return entry?Object.freeze({...entry,kind:'dictionary'}):null;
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

async function prepareShardedDictionary(input,catalog,options={}){
 if(!input.manifest||!Array.isArray(input.manifest.shards)||!input.entries||!input.kanji||!input.attribution||typeof input.loadShard!=='function')fail('missing sharded manifest or loader');
 const core=buildCoreIndexes(input,catalog);
 const shards=input.manifest.shards;
 const shardById=new Map(shards.map(s=>[s.id,s]));
 const extraTextIndex=input.manifest.extraTextIndex&&typeof input.manifest.extraTextIndex==='object'?input.manifest.extraTextIndex:{};
 for(const e of catalog){
  if(e.ja&&!binarySearchShard(shards,`${e.taskKey}|passage`))fail(`missing passage ${e.taskKey}`);
 }

 const maxPassageCacheBytes=Number.isSafeInteger(options.maxPassageCacheBytes)&&options.maxPassageCacheBytes>=0?options.maxPassageCacheBytes:DEFAULT_MAX_PASSAGE_CACHE_BYTES;
 const coreJsonBytes=Number.isSafeInteger(input.coreJsonBytes)&&input.coreJsonBytes>0?input.coreJsonBytes:encoder.encode(JSON.stringify({entries:input.entries,kanji:input.kanji,attribution:input.attribution})).byteLength;
 let activeShard=null,activeShardId=null,activeShardJsonBytes=0,decodeScratchBytes=0;
 let shardLoads=0,shardEvictions=0,evictedBeforeLoadCount=0;
 let passageCacheBytes=0;
 // Small bounded LRU of individual validated passages (<= 256 KiB) so cards
 // straddling a shard boundary keep passage/definition/collocations together
 // while activeShard strictly obeys maxActiveShards === 1 (evict-before-load).
 const passageCache=new Map();
 const passageCacheByText=new Map();
 const bootDecodePeakBytes=Number.isSafeInteger(input.bootDecodePeakBytes)&&input.bootDecodePeakBytes>0?input.bootDecodePeakBytes:coreJsonBytes;
 const coreChunkCount=Number.isSafeInteger(input.coreChunkCount)?input.coreChunkCount:(Array.isArray(input.manifest.core?.chunks)?input.manifest.core.chunks.length:1);
 let peakDecodedDictionaryBytes=Math.max(coreJsonBytes,bootDecodePeakBytes);
 let lastDecodePeakBytes=0;
 const recordPeak=()=>{
  const current=coreJsonBytes+activeShardJsonBytes+passageCacheBytes+decodeScratchBytes;
  if(current>peakDecodedDictionaryBytes)peakDecodedDictionaryBytes=current;
 };
 recordPeak();

 function rebuildPassageCacheByText(){
  passageCacheByText.clear();
  for(const item of passageCache.values())passageCacheByText.set(item.record.text,item.record);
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
  while(passageCache.size>0&&passageCacheBytes+size>maxPassageCacheBytes){
   const oldestKey=passageCache.keys().next().value;
   const oldest=passageCache.get(oldestKey);
   passageCache.delete(oldestKey);
   passageCacheBytes-=oldest.bytes;
  }
  passageCache.set(key,{record,bytes:size});
  passageCacheBytes+=size;
  rebuildPassageCacheByText();
  recordPeak();
 }

 function evictActiveShard(){
  if(!activeShard)return false;
  activeShard.passages.clear();
  activeShard.byText.clear();
  activeShard=null;
  activeShardId=null;
  activeShardJsonBytes=0;
  shardEvictions++;
  return true;
 }

 // Serialize shard loads so two shards are NEVER decoded simultaneously.
 let loadChain=Promise.resolve();
 function ensureShard(shardId){
  if(!shardById.has(shardId))return Promise.reject(Error(`Offline dictionary: unknown shard ${shardId}`));
  const task=loadChain.then(async()=>{
   if(activeShard&&activeShard.id===shardId)return activeShard;
   const meta=shardById.get(shardId);
   // STRICT EVICT-BEFORE-LOAD: release previous shard before fetching/decoding the next.
   if(evictActiveShard())evictedBeforeLoadCount++;
   // Account honestly for full transient peak during gunzip (gzip + Uint8Array) or JSON.parse (Uint8Array + decoded UTF-8 string).
   const estimatedDecodePeak=Math.max(meta.gzipBytes+meta.jsonBytes,meta.jsonBytes*2);
   decodeScratchBytes=estimatedDecodePeak;
   recordPeak();
   try{
    const raw=await input.loadShard(shardId);
    const actualDecodePeak=Number.isSafeInteger(raw.decodePeakBytes)&&raw.decodePeakBytes>0?raw.decodePeakBytes:estimatedDecodePeak;
    lastDecodePeakBytes=actualDecodePeak;
    decodeScratchBytes=actualDecodePeak;
    recordPeak();
    // Raw decode buffers are released; count parsed JSON object + compiled shard map concurrently during compilation.
    decodeScratchBytes=raw.jsonBytes;
    activeShardJsonBytes=raw.jsonBytes;
    recordPeak();
    const entriesList=Object.entries(raw.passages);
    const uniqueTexts=new Set();
    for(const [key,record] of entriesList){
     const expectedText=core.sources.get(key);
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
    for(const [key,record] of entriesList){
     const digest=record.sourceSha256||record.source_sha256;
     const text=core.sources.get(key)??record.sourceText;
     const compiled=compilePassageRecord(key,record,text,digest,digests.get(text),core);
     shardPassages.set(key,compiled);
     shardByText.set(compiled.text,compiled);
    }
    activeShard={id:shardId,jsonBytes:raw.jsonBytes,passages:shardPassages,byText:shardByText};
    activeShardId=shardId;
    activeShardJsonBytes=raw.jsonBytes;
    shardLoads++;
    return activeShard;
   }catch(error){
    activeShard=null;activeShardId=null;activeShardJsonBytes=0;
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
  const candidateKeys=core.textToKeys.get(text)||[];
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

 function resolve(info){
  const context=info?.source?.context?lookupByText(info.source.context):null;
  return core.resolveFromContext(info,context);
 }

 function segments(e,text,field){
  const record=lookupPassage(`${e.taskKey}|${field}`);
  if(record?.text===text)return record.tokens;
  return lookupByText(text)?.tokens||null;
 }

 function memoryStats(){
  return Object.freeze({
   format:V2_SHARDED_FORMAT,
   coreJsonBytes,
   coreChunkCount,
   bootDecodePeakBytes,
   lastDecodePeakBytes,
   activeShardId,
   activeShardJsonBytes,
   passageCacheBytes,
   passageCacheCount:passageCache.size,
   decodeScratchBytes,
   currentDecodedDictionaryBytes:coreJsonBytes+activeShardJsonBytes+passageCacheBytes+decodeScratchBytes,
   peakDecodedDictionaryBytes,
   maxShardJsonBytes:input.manifest.maxShardJsonBytes,
   shardLoads,
   shardEvictions,
   evictedBeforeLoadCount,
   totalShards:shards.length,
  });
 }

 return Object.freeze({
  format:V2_SHARDED_FORMAT,
  resolve,
  resolveKanji:core.resolveKanji,
  resolveExact:core.resolveExact,
  segments,
  findShardForKey,
  ensureShard,
  ensurePassage,
  ensurePassageByText,
  ensureCardPassages,
  ensurePassages,
  hasCardPassages,
  hasPassageByText,
  evictActiveShard,
  memoryStats,
  manifest:input.manifest,
  attribution:Object.freeze(structuredClone(input.attribution)),
  entryCount:core.entries.size,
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
  resolve:info=>core.resolveFromContext(info,byText.get(info?.source?.context)),
  resolveKanji:core.resolveKanji,
  resolveExact:core.resolveExact,
  segments:(e,text,field)=>{const record=passages.get(`${e.taskKey}|${field}`);return record?.text===text?record.tokens:byText.get(text)?.tokens||null;},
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
