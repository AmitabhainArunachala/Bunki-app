import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const city=readFileSync('src/city.js','utf8'),engine=readFileSync('src/kyoto-engine.js','utf8');
const part=city.slice(city.indexOf('function* streetMaterials()'),city.indexOf('export function createKyotoTokyoCity(')).replace('export async','async');
function fixture(stop=Infinity, fallback=false) {
 const owner=new Set(), signal={aborted:false}, calls=[];
 let t=0,n=0;
 function yieldTask(){n++;if(n===stop)signal.aborted=true;return Promise.resolve();}
 const make=(...args)=>{calls.push(args);return Object.fromEntries((args.length===1?['normalMap','roughnessMap']:['map','normalMap','roughnessMap','aoMap']).map(k=>[k,{tag:k}]));};
 const run=vm.runInNewContext(part+'\n;prepareStreetMaterials',{createPBRTextureSet:make,createRainGlassMaps:make,
  performance:{now:()=>t+=10},scheduler:fallback?undefined:{yield:yieldTask},setTimeout(fn){void yieldTask();fn();}});
 return {owner,signal,calls,yields:()=>n,run:()=>run(signal,owner)};
}
test('one set per recipe, all 46 textures owned before renderer creation',async()=>{
 const f=fixture();const prep=await f.run();
 assert.equal(f.calls.length,12);assert.equal(f.owner.size,46);
 assert.deepEqual(f.calls[0],['yakisugiCedar',512,11]);assert.deepEqual(f.calls[10],['paintedIron',256,127]);assert.deepEqual(f.calls[11],[256]);
 assert.equal(new Set(f.calls.map(k=>String(k))).size,12);
 for(const recipe of Object.values(prep)) for(const t of Object.values(recipe))assert.ok(f.owner.has(t));
 assert.match(city,/const surfaces = prepared \|\| Object.fromEntries\(streetMaterials\(\)\)/);
 assert.ok(f.yields()>=10);
 assert.match(engine,/Promise\.all\(\[\s*loadBunkiCorpus\(opt, sig\),\s*prepareStreetMaterials\(sig, gpuDisposables\.texs\),\s*lettersReady/);
 assert.match(engine,/destroyed \|\| !prepared/);
 assert.match(engine,/gpuDisposables\.texs\.delete\(texture\)/);
 assert.ok(engine.indexOf('gpuDisposables.texs.delete(texture)')>engine.indexOf('city = createKyotoTokyoCity('));
});
test('on Back, cancel after the set just completed, with or without scheduler',async()=>{
 for (const fallback of [true,false]){
  const f=fixture(3,fallback);
  assert.equal(await f.run(),null);
  assert.equal(f.calls.length,3);assert.equal(f.owner.size,12);
  const g=fixture();g.signal.aborted=true;assert.equal(await g.run(),null);assert.equal(g.calls.length,0);
 }
});
