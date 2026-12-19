/**
 * Additional English editions are local read-only companions to specific
 * texts. A store or a filename alone can never make an article eligible.
 * The address comes from a trusted catalogue, never from the reader.
 */
import { articleCredit, articlePointer, articleScope } from './article-source.mjs';

const roots = Object.freeze({
  "archive": "023405f13eb969f2cdfcf5c4ad40a9d3c4a4969f5e25b7f3a7e8d4d1b0173bca",
  "preview-aozora": "edb666fcdf95768ae422064796fd90912971ba85e67702703d812ff3be43802c",
  "preview-original": "833c8a6c4e587fdd84ef367bca9b2ad0fbfd877d60b4d0336ebb1d974633469e",
  "preview-globalvoices": "0caee0b28fcd6939a0bfa4d2d00b73a4164e576cefd281312a4d27553b692309",
  "preview-share-alike": "d975dde37c82e0494dcf4f17a2530c84dfa212b91566a5201b02f638605e9c9a",
  "examples": "08f7a9678500c8103198761651733255111eb81fec0a5a2f1527f02020622987"
});
const bytes = new TextEncoder();
const digest = async data => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
  x => x.toString(16).padStart(2,'0')).join('');
const stamp = data => digest(bytes.encode(JSON.stringify(data)));
const format = p => [p.id,p.title,p.text,p.tokens.map(t=>[t.s,t.b||'']),p.paras||[]];
const englishOwn = (row,key) => row && Object.hasOwn(row,key);
const issued = new WeakMap(), cache = new Map();

export function registerFurtherEditions(articles, group) {
  for(const p of articles || []) {
    const scope=articleScope(p,group);
    if (scope && !issued.has(p)) issued.set(p, { scope, group, identity:articlePointer(p) });
  }
}
export function furtherEdition(p) {
  const ticket=issued.get(p);
  return ticket && ticket.scope===articleScope(p,ticket.group) && ticket.identity===articlePointer(p) ? ticket.scope : null;
}
function get(name, hash, len) {
  let job=cache.get(name);
  if (!job) {
    job=(async()=>{
      const path=name.startsWith('preview-') ? 'data/articles/library-candidates/editions/' : 'data/editions/';
      const res=await fetch(path+name+'.json',{credentials:'omit',referrerPolicy:'no-referrer',
        ...(name.startsWith('preview-') ? {cache:'no-store'} : {})});
      if (!res.ok) throw new Error('Edition unavailable');
      const raw=await res.arrayBuffer();
      if ((len!=null && raw.byteLength!==len) || await digest(raw)!==hash) throw new Error('Edition changed');
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    })();
    job.catch(()=>{ if(cache.get(name)===job)cache.delete(name); });
  }
  cache.delete(name);
  cache.set(name,job);
  if (cache.size>14) cache.delete(cache.keys().next().value);
  return job;
}
async function item(scope, id) {
  if (!englishOwn(roots,scope)) return null;
  const root=await get(scope,roots[scope]);
  if(root?.v!==1 || root.scope!==scope) return null;
  const index=scope==='examples'
    ? (root.per===2000 ? String(Math.floor(id/root.per)).padStart(2,'0') : null)
    : (englishOwn(root.index,id) ? root.index[id] : null);
  if(!index || !/^[0-9]{2,3}$/u.test(index) || !englishOwn(root.shards,index)) return null;
  const [hash,len,count]=root.shards[index];
  const page=await get(scope+'-'+index,hash,len);
  if(page?.v!==1 || page.scope!==scope || page.key!==index || !englishOwn(page.rows,id) ||
    Object.keys(page.rows).length!==count) return null;
  return page.rows[id];
}

export async function exampleEnglish(id, row, source) {
  if(!Number.isSafeInteger(id)||id<0 || !Array.isArray(row) || row[1]!=='' ||
      row[2]!==2 || source?.name!=='ja.wikinews') return '';
  const address=()=>[id,row[0],row[2],source.name,source.licence,source.attribution,source.url];
  const original=JSON.stringify(address());
  const pair=await item('examples',id);
  if (!pair || typeof pair[1]!=='string' || !pair[1].trim() ||
      await digest(bytes.encode(original))!==pair[0] || original!==JSON.stringify(address()) || row[1]!=='') return '';
  return pair[1];
}

// The catalogue has explicit half-open token ranges. A line need not end
// at a single punctuation token. Keep separators in their original places.
export async function loadFurtherEnglish(p) {
  const scope=furtherEdition(p), tokens=p?.tokens;
  if (!scope || !Array.isArray(tokens) || !tokens.length) return null;
  const captured=format(p), source=JSON.stringify(captured);
  const record=await item(scope,p.id);
  if(!record || record.id!==p.id || record.file!==p.file ||
      JSON.stringify(record.origin)!==JSON.stringify(articleCredit(p)) || !Array.isArray(record.lines) ||
      !record.lines.length || record.seal!==await stamp(captured)) return null;
  if (scope!=='archive' && await digest(bytes.encode(p.text))!==p.libraryCandidate?.admittedTextSha256) return null;
  if (tokens!==p.tokens || furtherEdition(p)!==scope || JSON.stringify(format(p))!==source) return null;
  let cursor=0;
  const lines=[];
  function gap(end) {
    if (end===cursor) return true;
    const run=tokens.slice(cursor,end).map(t=>t.s).join('');
    if (!/^[\s×…―？！。「」〔〕]+$/u.test(run)) return false;
    lines.push({start:cursor,end,text:''});
    return true;
  }
  for(const [start,end,text] of record.lines) {
    if (!Number.isInteger(start)||!Number.isInteger(end)||start<cursor||end<=start||end>tokens.length||
        typeof text!=='string'||!text.trim()||!gap(start)) return null;
    lines.push({start,end,text});cursor=end;
  }
  return gap(tokens.length) ? lines : null;
}
