const MAX_JSON=256*1024*1024,MAX_GZIP=64*1024*1024,MAX_MANIFEST=4*1024*1024,MAX_CORE_JSON=16*1024*1024,MAX_CORE_GZIP=8*1024*1024,MAX_ALLOWED_SHARD_JSON=2*1024*1024;
export const V2_SHARDED_FORMAT='nsrs-offline-dictionary/v2-sharded';
export const V2_CORE_FORMAT='nsrs-offline-dictionary-core/v2';
export const V2_SHARD_FORMAT='nsrs-offline-dictionary-shard/v2';
export const MAX_SHARD_JSON_BYTES=1572864;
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

export async function readBounded(stream,max){
 const reader=stream.getReader(),chunks=[];let total=0;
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
 if(relPath==='core.json.gz')return `${prefix}core`;
 const match=/^shards\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.json\.gz$/.exec(relPath);
 if(match)return `${prefix}shard-${match[1]}`;
 return null;
}

/** Lazily reads individually addressable inert blocks inside a standalone file:// HTML document. */
export function createEmbeddedDictionaryStore(doc=globalThis.document,{prefix='nsrs-dict-v2-'}={}){
 const reads=[];
 const readBytes=async relPath=>{
  if(!SAFE_REL(relPath))throw Error(`Offline dictionary invalid embedded path: ${relPath}`);
  const id=embeddedElementIdForPath(relPath,prefix);
  if(!id||typeof doc?.getElementById!=='function')throw Error(`Offline dictionary embedded block missing: ${relPath}`);
  const node=doc.getElementById(id);
  if(!node)throw Error(`Offline dictionary embedded block missing: ${relPath}`);
  reads.push(relPath);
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
  stats:()=>Object.freeze({reads:[...reads]}),
 });
}

async function gunzipBounded(gzip,maxJsonBytes){
 if(typeof DecompressionStream!=='function')throw Error('Offline dictionary decompression unavailable');
 return readBounded(new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip')),maxJsonBytes);
}

async function readResourceBytes(relPath,maxBytes,{base,request,embeddedStore}){
 if(!SAFE_REL(relPath))throw Error(`Offline dictionary invalid resource path: ${relPath}`);
 if(embeddedStore){
  const raw=await embeddedStore.readBytes(relPath);
  const bytes=raw instanceof Uint8Array?raw:new Uint8Array(raw);
  if(bytes.byteLength>maxBytes)throw Error('Offline dictionary byte limit exceeded');
  return bytes;
 }
 const url=base+relPath;
 const response=await request(url,{cache:'no-store'});
 if(!response?.ok)throw Error(`Offline dictionary artifact missing: ${relPath}`);
 if(!response.body||typeof response.body.getReader!=='function'){
  const buf=new Uint8Array(await response.arrayBuffer());
  if(buf.byteLength>maxBytes)throw Error('Offline dictionary byte limit exceeded');
  return buf;
 }
 return readBounded(response.body,maxBytes);
}

function normalizeManifest(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Offline dictionary manifest invalid');
 if(raw.format!==V2_SHARDED_FORMAT||raw.version!==2)throw Error('Offline dictionary unsupported sharded format');
 const maxShardJsonBytes=raw.maxShardJsonBytes;
 if(!Number.isSafeInteger(maxShardJsonBytes)||maxShardJsonBytes<512||maxShardJsonBytes>MAX_ALLOWED_SHARD_JSON)throw Error('Offline dictionary shard byte bound invalid');
 const c=raw.core;
 if(!c||typeof c!=='object'||!SAFE_REL(c.path)||!Number.isSafeInteger(c.gzipBytes)||c.gzipBytes<1||c.gzipBytes>MAX_CORE_GZIP||!HEX64.test(c.gzipSha256||'')||!Number.isSafeInteger(c.jsonBytes)||c.jsonBytes<1||c.jsonBytes>MAX_CORE_JSON||!HEX64.test(c.jsonSha256||''))throw Error('Offline dictionary core metadata invalid');
 if(!Array.isArray(raw.shards))throw Error('Offline dictionary shards list missing');
 const core={path:c.path,gzipBytes:c.gzipBytes,gzipSha256:c.gzipSha256,jsonBytes:c.jsonBytes,jsonSha256:c.jsonSha256};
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
 return {core,shards};
}

export async function computeShardedManifestContentHash(manifest){
 const {core,shards}=normalizeManifest(manifest);
 const payload=JSON.stringify({format:V2_SHARDED_FORMAT,version:2,core,shards});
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
 const manifestBytes=await readResourceBytes(manifestFile,MAX_MANIFEST,{base:dictBase,request,embeddedStore});
 const manifestSha256=await dictionaryHash(manifestBytes);
 if(build?.dictionaryManifestSha256&&manifestSha256!==build.dictionaryManifestSha256)throw Error('Offline dictionary manifest hash mismatch');
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(manifestBytes));
 const {core:coreMeta,shards:shardList}=normalizeManifest(manifest);
 const actualContentHash=await computeShardedManifestContentHash(manifest);
 if(actualContentHash!==manifest.contentHash)throw Error('Offline dictionary manifest contentHash mismatch');
 if(build?.dictionaryContentHash&&manifest.contentHash!==build.dictionaryContentHash)throw Error('Offline dictionary contentHash mismatch');
 if(build?.dictionaryShardCount!==undefined&&shardList.length!==build.dictionaryShardCount)throw Error('Offline dictionary shard count mismatch');

 // Boot loads ONLY core.json.gz (entries + kanji + attribution). Zero passage shards are fetched at boot.
 let coreGzip=await readResourceBytes(coreMeta.path,coreMeta.gzipBytes,{base:dictBase,request,embeddedStore});
 if(coreGzip.byteLength!==coreMeta.gzipBytes||await dictionaryHash(coreGzip)!==coreMeta.gzipSha256)throw Error('Offline dictionary core compressed hash mismatch');
 let coreJsonBytes=await gunzipBounded(coreGzip,coreMeta.jsonBytes);
 const bootDecodePeakBytes=coreGzip.byteLength+coreJsonBytes.byteLength;
 coreGzip=null;
 if(coreJsonBytes.byteLength!==coreMeta.jsonBytes||await dictionaryHash(coreJsonBytes)!==coreMeta.jsonSha256)throw Error('Offline dictionary core JSON hash mismatch');
 const core=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(coreJsonBytes));
 coreJsonBytes=null;
 if(core?.format!==V2_CORE_FORMAT||core.version!==2||!core.entries||!core.kanji||!core.attribution)throw Error('Offline dictionary core payload invalid');

 const shardById=new Map(shardList.map(s=>[s.id,s]));
 async function loadShard(shardId){
  const meta=shardById.get(shardId);
  if(!meta)throw Error(`Offline dictionary unknown shard: ${shardId}`);
  let gzip=await readResourceBytes(meta.path,meta.gzipBytes,{base:dictBase,request,embeddedStore});
  if(gzip.byteLength!==meta.gzipBytes||await dictionaryHash(gzip)!==meta.gzipSha256)throw Error(`Offline dictionary shard compressed hash mismatch: ${shardId}`);
  let jsonBytes=await gunzipBounded(gzip,meta.jsonBytes);
  const gzipByteLength=gzip.byteLength;
  gzip=null;
  if(jsonBytes.byteLength!==meta.jsonBytes||await dictionaryHash(jsonBytes)!==meta.jsonSha256)throw Error(`Offline dictionary shard JSON hash mismatch: ${shardId}`);
  const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(jsonBytes));
  const jsonByteLength=jsonBytes.byteLength;
  jsonBytes=null;
  if(parsed?.format!==V2_SHARD_FORMAT||parsed.shardId!==shardId||!parsed.passages||typeof parsed.passages!=='object'||Array.isArray(parsed.passages))throw Error(`Offline dictionary shard payload invalid: ${shardId}`);
  if(Object.keys(parsed.passages).length!==meta.passageCount)throw Error(`Offline dictionary shard passage count mismatch: ${shardId}`);
  return {shardId,meta,passages:parsed.passages,gzipBytes:gzipByteLength,jsonBytes:jsonByteLength};
 }

 return Object.freeze({
  format:V2_SHARDED_FORMAT,
  version:2,
  manifest:Object.freeze({...manifest,core:Object.freeze({...coreMeta}),shards:Object.freeze(shardList)}),
  manifestSha256,
  entries:core.entries,
  kanji:core.kanji,
  attribution:core.attribution,
  source:core.source??manifest.source??null,
  jmdictPin:core.jmdictPin??manifest.jmdictPin??null,
  coreGzipBytes:coreMeta.gzipBytes,
  coreJsonBytes:coreMeta.jsonBytes,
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
