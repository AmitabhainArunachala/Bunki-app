import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const P="prototypes/corridor/";
const {resolveOccurrenceReading:r}=await import(resolve(P+"contracts/identity/identity.mjs"));
for(const file of ['bunki-graded-n4-market','global-voices-2026-07-28-65374'])test("N2 all distinct attested surfaces in "+file,()=>{
 const tokens=[];
 const scan=o=>{if(o&&typeof o==='object'){if(typeof o.s==='string'&&typeof o.b==='string'&&typeof o.r==='string'&&o.r.trim()&&o.b.trim()&&o.s.trim())tokens.push(o);else Object.values(o).forEach(scan)}};
 scan(JSON.parse(readFileSync(P+'data/articles/'+file+'.json')));
 const input=structuredClone(tokens);let checked=0,unique=new Set(),only=new Set(),attested=0;
 for(const [i,t] of tokens.entries()){
  if(t.s===t.b) continue;
  const norm=x=>x.replace(/[ァ-ヶ]/gu,c=>String.fromCharCode(c.charCodeAt(0)-96));
  const query=(word,arr,j)=>r({word,tokens:arr,...(j===undefined?{}:{occurrence:{tokenIndex:j}})});
  const literal=query(t.s,tokens,i);assert.equal(literal.status,'exact');assert.equal(literal.reading,norm(t.r));
  for(const idx of [undefined,0])assert.equal(query(t.b,[t],idx).reading,null);
  const allowed=new Set(tokens.filter(x=>x.s===t.b).map(x=>norm(x.r)));
  for(const idx of [undefined,i]){
   const out=query(t.b,tokens,idx);
   if(out.reading!==null){assert.ok(allowed.has(out.reading));attested++}
   assert.ok(out.status!=='exact');assert.ok(Object.isFrozen(out)&&Object.isFrozen(out.readings));
  }
  checked++;unique.add(t.b);if(!allowed.size)only.add(t.b);
 }
 console.log('N2',file,{checked,lemmas:unique.size,noLiteralMatch:only.size,otherAttestation:attested}); assert.ok(checked>5);assert.deepEqual(input,tokens);assert.ok(!Object.isFrozen(tokens));
});
test("N2 preserve legacy absent s but abstain on explicit invalid s, untrusted reading or conflicting evidence",()=>{
 const word="歩く", b={b:word,r:"アルク"},t={...b,s:word};
 for(const malformed of [null,"","  ",0,false,undefined,{},[]])for(const i of [0,undefined])assert.equal(r({word,tokens:[{...b,s:malformed}],occurrence:{tokenIndex:i}}).reading,null);
 assert.equal(r({word,tokens:[b]}).reading,"あるく");
 for(const malformed of [null,"","  ",0,false,undefined,{},[]])assert.equal(r({word,tokens:[{...t,r:malformed}]}).reading,null);
 const q=r({word,tokens:[t],occurrence:{tokenIndex:0,reading:"あゆむ"}});assert.equal(q.status,"ambiguous");assert.equal(q.reading,null);
});
