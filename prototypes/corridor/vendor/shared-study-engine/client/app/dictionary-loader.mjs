const MAX_JSON=256*1024*1024,MAX_GZIP=64*1024*1024,MAX_MANIFEST=4*1024*1024,MAX_CORE_JSON=16*1024*1024,MAX_CORE_GZIP=8*1024*1024;
export const V2_SHARDED_FORMAT='nsrs-offline-dictionary/v2-sharded';
export const V2_CORE_CHUNK_FORMAT='nsrs-offline-dictionary-core-chunk/v2';
export const V2_SHARD_FORMAT='nsrs-offline-dictionary-shard/v2';
export const MAX_SHARD_JSON_BYTES=1500000;
export const MAX_CORE_CHUNK_JSON_BYTES=1200000;
const MAX_READ_HISTORY=128;
const HEX64=/^[a-f0-9]{64}$/;
const SAFE_ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SAFE_REL=p=>typeof p==='string'&&p.length>0&&p.length<=240&&!p.startsWith('/')&&!p.includes('\\')&&p.split('/').every(s=>s&&s!=='.'&&s!=='..'&&SAFE_ID.test(s));

export const dictionaryHash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');

export function compareCodepoints(a,b){
 if(a===b)return 0;
 let ia=0,ib=0;const la=a.length,lb=b.length;
 while(ia<la&&ib<lb){
  const ca=a.codePointAt(ia),cb=b.codePointAt(ib);
  if(ca!==cb)return ca<cb?-1:1;
  ia+=ca>0xffff?2:1;ib+=cb>0xffff?2:1;
 }
 return ia<la?1:ib<lb?-1:0;
}

/** Bounded streaming reader. When `expectedBytes` is supplied (every pinned core
 * chunk and passage shard), allocates ONE exact Uint8Array upfront and writes
 * chunks directly into it with zero intermediate chunks[] double-buffering. */
export async function readBounded(stream,max,expectedBytes=null){
 const reader=stream.getReader();
 if(Number.isSafeInteger(expectedBytes)&&expectedBytes>=0){
  if(expectedBytes>max){await reader.cancel().catch(()=>{});reader.releaseLock();throw Error('Offline dictionary byte limit exceeded');}
  const bytes=new Uint8Array(expectedBytes);
  let offset=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    if(offset+value.byteLength>expectedBytes)throw Error('Offline dictionary byte limit exceeded');
    bytes.set(value,offset);
    offset+=value.byteLength;
   }
  }catch(error){await reader.cancel().catch(()=>{});throw error;}
  finally{reader.releaseLock();}
  if(offset!==expectedBytes)throw Error('Offline dictionary byte length mismatch');
  return bytes;
 }
 const chunks=[];let total=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   total+=value.byteLength;
   if(total>max)throw Error('Offline dictionary byte limit exceeded');
   chunks.push(value);
  }
 }catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return bytes;
}

function decodeBase64Bytes(text){
 const cleaned=String(text||'').replace(/\s+/g,'');
 const binary=atob(cleaned);
 const out=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)out[i]=binary.charCodeAt(i);
 return out;
}

export function embeddedElementIdForPath(relPath,prefix='nsrs-dict-v2-'){
 if(relPath==='manifest.json')return `${prefix}manifest`;
 const coreMatch=/^core\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.json\.gz$/.exec(relPath);
 if(coreMatch)return `${prefix}core-${coreMatch[1]}`;
 const shardMatch=/^shards\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.json\.gz$/.exec(relPath);
 if(shardMatch)return `${prefix}shard-${shardMatch[1]}`;
 return null;
}

/** Lazily reads individually addressable inert blocks inside a standalone file:// HTML document. */
export function createEmbeddedDictionaryStore(doc=globalThis.document,{prefix='nsrs-dict-v2-'}={}){
 const recentReads=[];
 const uniquePaths=new Set();
 let readCount=0;
 const readBytes=async relPath=>{
  if(!SAFE_REL(relPath))throw Error(`Offline dictionary invalid embedded path: ${relPath}`);
  const id=embeddedElementIdForPath(relPath,prefix);
  if(!id||typeof doc?.getElementById!=='function')throw Error(`Offline dictionary embedded block missing: ${relPath}`);
  const node=doc.getElementById(id);
  if(!node)throw Error(`Offline dictionary embedded block missing: ${relPath}`);
  readCount++;
  uniquePaths.add(relPath);
  if(recentReads.length>=MAX_READ_HISTORY)recentReads.shift();
  recentReads.push(relPath);
  if(relPath.endsWith('.gz'))return decodeBase64Bytes(node.textContent||'');
  return new TextEncoder().encode(node.textContent||'');
 };
 return Object.freeze({
  kind:'embedded-dom',
  prefix,
  has:relPath=>{
   const id=embeddedElementIdForPath(relPath,prefix);
   return !!(id&&typeof doc?.getElementById==='function'&&doc.getElementById(id));
  },
  readBytes,
  stats:()=>Object.freeze({
   readCount,
   uniquePaths:Object.freeze([...uniquePaths]),
   reads:Object.freeze([...recentReads]),
  }),
 });
}

async function gunzipBounded(gzip,maxJsonBytes,expectedJsonBytes=null){
 if(typeof DecompressionStream!=='function')throw Error('Offline dictionary decompression unavailable');
 return readBounded(new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip')),maxJsonBytes,expectedJsonBytes);
}

async function readResourceBytes(relPath,maxBytes,{base,request,embeddedStore,expectedBytes=null}){
 if(!SAFE_REL(relPath))throw Error(`Offline dictionary invalid resource path: ${relPath}`);
 if(embeddedStore){
  const raw=await embeddedStore.readBytes(relPath);
  const bytes=raw instanceof Uint8Array?raw:new Uint8Array(raw);
  if(bytes.byteLength>maxBytes)throw Error('Offline dictionary byte limit exceeded');
  if(expectedBytes!==null&&bytes.byteLength!==expectedBytes)throw Error('Offline dictionary byte length mismatch');
  return bytes;
 }
 const url=base+relPath;
 const response=await request(url,{cache:'no-store'});
 if(!response?.ok)throw Error(`Offline dictionary artifact missing: ${relPath}`);
 if(!response.body||typeof response.body.getReader!=='function'){
  const buf=new Uint8Array(await response.arrayBuffer());
  if(buf.byteLength>maxBytes)throw Error('Offline dictionary byte limit exceeded');
  if(expectedBytes!==null&&buf.byteLength!==expectedBytes)throw Error('Offline dictionary byte length mismatch');
  return buf;
 }
 return readBounded(response.body,maxBytes,expectedBytes);
}

function normalizeManifest(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Offline dictionary manifest invalid');
 if(raw.format!==V2_SHARDED_FORMAT||raw.version!==2)throw Error('Offline dictionary unsupported sharded format');
 const maxShardJsonBytes=raw.maxShardJsonBytes;
 if(!Number.isSafeInteger(maxShardJsonBytes)||maxShardJsonBytes<512||maxShardJsonBytes>MAX_SHARD_JSON_BYTES)throw Error('Offline dictionary shard byte bound invalid');
 const c=raw.core;
 if(!c||typeof c!=='object'||!Array.isArray(c.chunks)||!c.chunks.length)throw Error('Offline dictionary core metadata invalid');
 const maxCoreChunkJsonBytes=c.maxChunkJsonBytes;
 if(!Number.isSafeInteger(maxCoreChunkJsonBytes)||maxCoreChunkJsonBytes<512||maxCoreChunkJsonBytes>MAX_CORE_CHUNK_JSON_BYTES)throw Error('Offline dictionary core chunk byte bound invalid');
 const coreChunks=[],seenCoreIds=new Set();
 let coreTotalGzip=0,coreTotalJson=0,kanjiChunkCount=0;
 for(const chunk of c.chunks){
  if(!chunk||typeof chunk!=='object'||!SAFE_ID.test(chunk.id||'')||seenCoreIds.has(chunk.id)||!['entries','kanji'].includes(chunk.kind)||!SAFE_REL(chunk.path)||!Number.isSafeInteger(chunk.gzipBytes)||chunk.gzipBytes<1||chunk.gzipBytes>MAX_CORE_GZIP||!HEX64.test(chunk.gzipSha256||'')||!Number.isSafeInteger(chunk.jsonBytes)||chunk.jsonBytes<1||chunk.jsonBytes>maxCoreChunkJsonBytes||!HEX64.test(chunk.jsonSha256||'')||!Number.isSafeInteger(chunk.count)||chunk.count<0)throw Error('Offline dictionary core chunk metadata invalid');
  seenCoreIds.add(chunk.id);
  coreTotalGzip+=chunk.gzipBytes;
  coreTotalJson+=chunk.jsonBytes;
  if(chunk.kind==='kanji')kanjiChunkCount++;
  coreChunks.push(Object.freeze({id:chunk.id,kind:chunk.kind,path:chunk.path,gzipBytes:chunk.gzipBytes,gzipSha256:chunk.gzipSha256,jsonBytes:chunk.jsonBytes,jsonSha256:chunk.jsonSha256,count:chunk.count}));
 }
 if(kanjiChunkCount!==1||coreTotalGzip>MAX_CORE_GZIP||coreTotalJson>MAX_CORE_JSON)throw Error('Offline dictionary core totals invalid');
 if(!Array.isArray(raw.shards))throw Error('Offline dictionary shards list missing');
 const shards=[],seenIds=new Set();
 let prevLast=null;
 for(const s of raw.shards){
  if(!s||typeof s!=='object'||!SAFE_ID.test(s.id||'')||seenIds.has(s.id)||!SAFE_REL(s.path)||!Number.isSafeInteger(s.gzipBytes)||s.gzipBytes<1||s.gzipBytes>MAX_GZIP||!HEX64.test(s.gzipSha256||'')||!Number.isSafeInteger(s.jsonBytes)||s.jsonBytes<1||s.jsonBytes>maxShardJsonBytes||!HEX64.test(s.jsonSha256||'')||!Number.isSafeInteger(s.passageCount)||s.passageCount<1||typeof s.firstKey!=='string'||!s.firstKey||typeof s.lastKey!=='string'||!s.lastKey)throw Error('Offline dictionary shard metadata invalid');
  if(compareCodepoints(s.firstKey,s.lastKey)>0)throw Error(`Offline dictionary shard key range inverted: ${s.id}`);
  if(prevLast!==null&&compareCodepoints(prevLast,s.firstKey)>=0)throw Error(`Offline dictionary shard ranges overlap or out of order: ${s.id}`);
  prevLast=s.lastKey;seenIds.add(s.id);
  shards.push(Object.freeze({id:s.id,path:s.path,gzipBytes:s.gzipBytes,gzipSha256:s.gzipSha256,jsonBytes:s.jsonBytes,jsonSha256:s.jsonSha256,passageCount:s.passageCount,firstKey:s.firstKey,lastKey:s.lastKey}));
 }
 if(!HEX64.test(raw.contentHash||''))throw Error('Offline dictionary contentHash missing');
 return {
  core:Object.freeze({maxChunkJsonBytes:maxCoreChunkJsonBytes,totalGzipBytes:coreTotalGzip,totalJsonBytes:coreTotalJson,chunks:Object.freeze(coreChunks)}),
  shards:Object.freeze(shards),
 };
}

export async function computeShardedManifestContentHash(manifest){
 const {core,shards}=normalizeManifest(manifest);
 const payload=JSON.stringify({format:V2_SHARDED_FORMAT,version:2,core:{chunks:core.chunks},shards});
 return dictionaryHash(new TextEncoder().encode(payload));
}

export async function loadOfflineDictionaryV2({fetch:request=globalThis.fetch,build=null,base='./qa/',manifestPath=null,embeddedStore=null}={}){
 const relManifest=manifestPath||build?.dictionaryManifestPath||'dictionary-v2/manifest.json';
 if(!SAFE_REL(relManifest))throw Error('Offline dictionary manifest path invalid');
 if(build?.release3FullCorpus){
  if(build.dictionaryFormat!==V2_SHARDED_FORMAT||!HEX64.test(build.dictionaryManifestSha256||'')||build.files?.[relManifest]!==build.dictionaryManifestSha256)throw Error('Pinned full-corpus sharded dictionary manifest required');
  if(build.dictionaryContentHash!==undefined&&!HEX64.test(build.dictionaryContentHash))throw Error('Pinned full-corpus sharded dictionary contentHash invalid');
 }
 const slash=relManifest.lastIndexOf('/');
 const dictSubdir=slash>=0?relManifest.slice(0,slash+1):'';
 const manifestFile=slash>=0?relManifest.slice(slash+1):relManifest;
 const dictBase=base+dictSubdir;
 const expectedManifestBytes=Number.isSafeInteger(build?.dictionaryManifestBytes)?build.dictionaryManifestBytes:null;
 const manifestBytes=await readResourceBytes(manifestFile,MAX_MANIFEST,{base:dictBase,request,embeddedStore,expectedBytes:expectedManifestBytes});
 const manifestSha256=await dictionaryHash(manifestBytes);
 if(build?.dictionaryManifestSha256&&manifestSha256!==build.dictionaryManifestSha256)throw Error('Offline dictionary manifest hash mismatch');
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(manifestBytes));
 const {core:coreMeta,shards:shardList}=normalizeManifest(manifest);
 const actualContentHash=await computeShardedManifestContentHash(manifest);
 if(actualContentHash!==manifest.contentHash)throw Error('Offline dictionary manifest contentHash mismatch');
 if(build?.dictionaryContentHash&&manifest.contentHash!==build.dictionaryContentHash)throw Error('Offline dictionary contentHash mismatch');
 if(build?.dictionaryShardCount!==undefined&&shardList.length!==build.dictionaryShardCount)throw Error('Offline dictionary shard count mismatch');
 if(build?.dictionaryCoreChunkCount!==undefined&&coreMeta.chunks.length!==build.dictionaryCoreChunkCount)throw Error('Offline dictionary core chunk count mismatch');

 // Boot loads ONLY core chunks sequentially (each <= 1.2 MB JSON, zero chunks[] double-buffering).
 // Zero passage shards are fetched at boot.
 const entries={},kanji={};
 let attribution=null,source=null,jmdictPin=null;
 let coreLoadedJsonBytes=0,bootDecodePeakBytes=0;
 const decoder=new TextDecoder('utf-8',{fatal:true});

 for(const chunk of coreMeta.chunks){
  let chunkGzip=await readResourceBytes(chunk.path,chunk.gzipBytes,{base:dictBase,request,embeddedStore,expectedBytes:chunk.gzipBytes});
  if(chunkGzip.byteLength!==chunk.gzipBytes||await dictionaryHash(chunkGzip)!==chunk.gzipSha256)throw Error(`Offline dictionary core compressed hash mismatch: ${chunk.id}`);
  let chunkJsonBytes=await gunzipBounded(chunkGzip,chunk.jsonBytes,chunk.jsonBytes);
  bootDecodePeakBytes=Math.max(bootDecodePeakBytes,coreLoadedJsonBytes+chunk.gzipBytes+chunk.jsonBytes);
  chunkGzip=null;
  if(chunkJsonBytes.byteLength!==chunk.jsonBytes||await dictionaryHash(chunkJsonBytes)!==chunk.jsonSha256)throw Error(`Offline dictionary core JSON hash mismatch: ${chunk.id}`);
  // Account honestly for concurrent Uint8Array + decoded UTF-8 string during JSON.parse.
  let chunkText=decoder.decode(chunkJsonBytes);
  bootDecodePeakBytes=Math.max(bootDecodePeakBytes,coreLoadedJsonBytes+chunk.jsonBytes*2);
  const parsed=JSON.parse(chunkText);
  chunkJsonBytes=null;
  chunkText=null;
  if(parsed?.format!==V2_CORE_CHUNK_FORMAT||parsed.version!==2||parsed.chunkId!==chunk.id||parsed.kind!==chunk.kind)throw Error(`Offline dictionary core payload invalid: ${chunk.id}`);
  if(chunk.kind==='entries'){
   if(!parsed.entries||typeof parsed.entries!=='object'||Array.isArray(parsed.entries)||Object.keys(parsed.entries).length!==chunk.count)throw Error(`Offline dictionary core entries invalid: ${chunk.id}`);
   for(const [k,v] of Object.entries(parsed.entries))entries[k]=v;
  }else{
   if(!parsed.kanji||typeof parsed.kanji!=='object'||Array.isArray(parsed.kanji)||Object.keys(parsed.kanji).length!==chunk.count||!parsed.attribution)throw Error(`Offline dictionary core kanji invalid: ${chunk.id}`);
   for(const [k,v] of Object.entries(parsed.kanji))kanji[k]=v;
   attribution=parsed.attribution;
   source=parsed.source??manifest.source??null;
   jmdictPin=parsed.jmdictPin??manifest.jmdictPin??null;
  }
  coreLoadedJsonBytes+=chunk.jsonBytes;
  bootDecodePeakBytes=Math.max(bootDecodePeakBytes,coreLoadedJsonBytes);
 }
 if(!attribution)throw Error('Offline dictionary core attribution missing');

 const shardById=new Map(shardList.map(s=>[s.id,s]));
 async function loadShard(shardId){
  const meta=shardById.get(shardId);
  if(!meta)throw Error(`Offline dictionary unknown shard: ${shardId}`);
  let gzip=await readResourceBytes(meta.path,meta.gzipBytes,{base:dictBase,request,embeddedStore,expectedBytes:meta.gzipBytes});
  if(gzip.byteLength!==meta.gzipBytes||await dictionaryHash(gzip)!==meta.gzipSha256)throw Error(`Offline dictionary shard compressed hash mismatch: ${shardId}`);
  let jsonBytes=await gunzipBounded(gzip,meta.jsonBytes,meta.jsonBytes);
  const gunzipPeakBytes=meta.gzipBytes+meta.jsonBytes;
  gzip=null;
  if(jsonBytes.byteLength!==meta.jsonBytes||await dictionaryHash(jsonBytes)!==meta.jsonSha256)throw Error(`Offline dictionary shard JSON hash mismatch: ${shardId}`);
  let text=decoder.decode(jsonBytes);
  const parsePeakBytes=meta.jsonBytes*2;
  const parsed=JSON.parse(text);
  jsonBytes=null;
  text=null;
  if(parsed?.format!==V2_SHARD_FORMAT||parsed.shardId!==shardId||!parsed.passages||typeof parsed.passages!=='object'||Array.isArray(parsed.passages))throw Error(`Offline dictionary shard payload invalid: ${shardId}`);
  if(Object.keys(parsed.passages).length!==meta.passageCount)throw Error(`Offline dictionary shard passage count mismatch: ${shardId}`);
  return {
   shardId,
   meta,
   passages:parsed.passages,
   gzipBytes:meta.gzipBytes,
   jsonBytes:meta.jsonBytes,
   decodePeakBytes:Math.max(gunzipPeakBytes,parsePeakBytes),
  };
 }

 return Object.freeze({
  format:V2_SHARDED_FORMAT,
  version:2,
  manifest:Object.freeze({...manifest,core:coreMeta,shards:shardList}),
  manifestSha256,
  entries,
  kanji,
  attribution,
  source,
  jmdictPin,
  coreChunkCount:coreMeta.chunks.length,
  coreGzipBytes:coreMeta.totalGzipBytes,
  coreJsonBytes:coreMeta.totalJsonBytes,
  bootDecodePeakBytes,
  loadShard,
 });
}

export async function loadOfflineDictionary({fetch:request=globalThis.fetch,build=null,base='./qa/',embeddedStore=null,manifestPath=null}={}){
 if(embeddedStore||build?.dictionaryFormat===V2_SHARDED_FORMAT||build?.dictionaryManifestSha256||build?.dictionaryManifestPath||manifestPath){
  return loadOfflineDictionaryV2({fetch:request,build,base,manifestPath,embeddedStore});
 }
 if(build?.release3FullCorpus&&(!HEX64.test(build.dictionarySha256||'')||!HEX64.test(build.dictionaryJSONSha256||'')||!Number.isSafeInteger(build.dictionaryJSONBytes)||build.dictionaryJSONBytes<1||build.dictionaryJSONBytes>MAX_JSON||build.files?.['dictionary.json.gz']!==build.dictionarySha256))throw Error('Pinned full-corpus dictionary manifest required');
 const compressed=await request(base+'dictionary.json.gz',{cache:'no-store'});let bytes;
 if(compressed.ok){const gzip=await readBounded(compressed.body,MAX_GZIP);if(build?.dictionarySha256&&await dictionaryHash(gzip)!==build.dictionarySha256)throw Error('Offline dictionary compressed hash mismatch');if(typeof DecompressionStream!=='function')throw Error('Offline dictionary decompression unavailable');bytes=await readBounded(new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip')),MAX_JSON);}
 else{if(build?.dictionarySha256)throw Error('Offline dictionary compressed artifact missing');const plain=await request(base+'dictionary.json',{cache:'no-store'});if(!plain.ok)throw Error('Offline dictionary artifact missing');bytes=await readBounded(plain.body,MAX_JSON);}
 if(build?.dictionaryJSONBytes!==undefined&&bytes.byteLength!==build.dictionaryJSONBytes)throw Error('Offline dictionary JSON byte count mismatch');
 if(build?.dictionaryJSONSha256&&await dictionaryHash(bytes)!==build.dictionaryJSONSha256)throw Error('Offline dictionary JSON hash mismatch');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
