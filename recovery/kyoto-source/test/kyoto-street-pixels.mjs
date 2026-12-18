import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const code=readFileSync('src/pbr-materials.js','utf8');
const fake=`let calls=0;
export const hashCount=()=>calls;
const THREE={DataTexture:class {constructor(data,width,height) {this.image={data,width,height};} dispose(){} }};
`;
const part=code.slice(code.indexOf('\n'),code.indexOf('export function createKyotoNightEnvMap')).replace(/(function hash2\([^)]*\)\s*\{)/,'$1 calls++;');
const m=await import('data:text/javascript;base64,'+Buffer.from(fake+part).toString('base64'));
const recipes = [
  ['yakisugiCedar', 512, 11], ['naturalCedar', 512, 23], ['shikkuiPlaster', 512, 37],
  ['darkCeramicTile', 512, 47], ['pharmacyTile', 512, 59], ['kawaraTile', 512, 71],
  ['wetGranite', 256, 83], ['weatheredConcrete', 512, 97], ['shutterSteel', 256, 107],
  ['agedBrass', 256, 113], ['paintedIron', 256, 127], ['rainGlass', 256],
];
const build = (module, kind, size, seed) => kind === 'rainGlass'
  ? module.createRainGlassMaps(size)
  : module.createPBRTextureSet(kind, size, seed);


let maps = 0;
function series(input){
 const h=createHash('sha256');
 for (const [kind,size,seed] of input){
  const textures=build(m,kind,size,seed);
  for (const key of Object.keys(textures).sort()){
   const item=textures[key],{data,width,height}=item.image;
   assert.equal(width,size);assert.equal(height,size);assert.equal(data.byteLength,size*size*4);
   h.update([kind,size,seed,key].join('/')+'\n');h.update(data);item.dispose();maps++;
  }
 }
 return h.digest('hex');
}
const main=series(recipes),n=m.hashCount();
const alternate=series(recipes.flatMap(([k,_,s])=>[1,17,67].map(t=>[k,t,(s??0)+211])));
assert.equal(maps,184);
console.log({main,alternate,n,maps});
assert.equal(main,'01758c062c0383092959a83f1e4d35de9ca9431b5ee06bea81c3f0be20c25914');
assert.equal(alternate,'07e07890ed044e3c7bf206d503a2cd27f8183dc5eec94341f9126d1aaaa26a95');
assert.ok(n>0 && n<=125000, 'The street should compute a grid once, not per texel');
