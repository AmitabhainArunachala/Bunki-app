import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readBrush } from '../sky/star7/brush-cuts.mjs';

const file = name => readFileSync(new URL('../'+name,import.meta.url));
const data = name => JSON.parse(file(name));
const asset = file('sky/star7/brush-cuts.json');
const atlas = data('data/share_alike/strokes.json').strokes;
const sky = data('data/share_alike/sky.json');
const stars = data('sky/star6/sky-stars.json');
const masks = data('sky/star6/sky-radmask.json');
const source = async url => {
  assert.equal(url.href,new URL('../sky/star7/brush-cuts.json',import.meta.url).href);
  return new Response(asset);
};
const prepare = () => readBrush(source,async () => atlas);

test('The same Japanese strokes underlie the player, the cut and the sky family', async () => {
  const brush = await prepare();
  let proofs = 0, missing = 0;
  for (const [i,[ch]] of sky.kanji.entries()) {
    const family = stars.constellations[stars.stars[i][0]].key;
    const cut = brush(ch,family);
    assert.equal(brush(ch,'·'),null);
    assert.equal(brush(ch+'々',family),null);
    if (!cut) { missing++; continue; }
    proofs++;
    assert.notEqual(masks.m[i],'1',ch);
    assert.ok(masks.m[i],ch);
    assert.equal(cut.family,family);
    assert.deepEqual(cut.paths,atlas[ch]);
    assert.notEqual(cut.paths,atlas[ch]);
    assert.ok(Object.isFrozen(cut) && Object.isFrozen(cut.paths));
    assert.ok(cut.mask>0 && cut.mask<2**cut.paths.length-1);
    assert.equal(brush(ch,family),cut);
  }
  assert.equal(proofs,1726);
  assert.equal(missing,309);
});

test('Joined, separated and surrounding groups keep their printed stroke numbers',async () => {
  const brush = await prepare();
  const cases = [
    ['機','木',[1,2,3,4]], ['来','木',[4,5,6,7]], ['海','水',[1,2,3]],
    ['街','行',[1,2,3,10,11,12]], ['部','邑',[9,10,11]],
    ['織','糸',[1,2,3,4,5,6]], ['組','糸',[1,2,3,4,5,6]],
    ['傾','人',[1,2]], ['町','田',[1,2,3,4,5]],
  ];
  for (const [ch,family,numbers] of cases) {
    const cut=brush(ch,family);
    assert.ok(cut,ch);
    assert.deepEqual(cut.paths.flatMap((_,i)=>cut.mask & (1<<i) ? [i+1] : []),numbers,ch);
  }
  for (const [ch,family] of [['組','戠'],['木','木'],['部','阜'],['全','入'],['王','玉'],['機','机'],['き','木']])
    assert.equal(brush(ch,family),null,ch);
});

test('Missing, substituted, swapped or differently ordered sources cannot light a cut',async () => {
  const tampered = JSON.parse(asset);
  tampered.cuts.機[2] = 1<<9;
  await assert.rejects(readBrush(async()=>new Response(JSON.stringify(tampered)),async()=>atlas),/edition/);
  await assert.rejects(readBrush(async()=>new Response(null,{status:404}),async()=>atlas),/Unavailable/);
  const live={...atlas,機:[...atlas.機]};
  const brush=await readBrush(source,async()=>live);
  assert.equal(Object.isFrozen(live.機),false);
  live.機.reverse();
  assert.deepEqual(brush('機','木').paths,atlas.機);
  await assert.rejects(readBrush(source,async()=>live),/edition/);
  await assert.rejects(readBrush(source,async()=>({...atlas,町:atlas.町.slice(1)})),/Missing/);
  await assert.rejects(readBrush(source,async()=>({...atlas,街:null})),/Missing/);
});
