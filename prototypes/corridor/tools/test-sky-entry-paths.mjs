// Historical links and fresh visits always lead to the same working sky.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const mount=read('sky/mount.mjs'), root=read('index.html');
const choice=mount.slice(mount.indexOf('function engineChoice()'),mount.indexOf('/** Renderers that draw'));
const world=read('sky/star7/sky-world.js');
function engine(search,preferred,webdriver,document={documentElement:{dataset:{}}}){
  return runInNewContext(choice+'\nengineChoice()',{
    URLSearchParams,location:{search},visitChoice:()=>preferred,navigator:{webdriver},document
  });
}
test('Legacy sky addresses use the same current renderer across browsers and preferred streets',()=>{
  for (const preferred of ['star7','kyoto',null]) for(const webdriver of [false,true]) {
    for (const s of ['one','star6','sky-star6','star7','sky-star7','sky','v3']) {
      assert.equal(engine('?look=next&skydir='+s,preferred,webdriver),'star7');
    }
    assert.equal(engine('?skydir=kyoto',preferred,webdriver),'kyoto');
    assert.equal(engine('',preferred,webdriver),preferred==='kyoto'?'kyoto':'star7');
  }
  assert.doesNotMatch(root,/data-bunki-sky-engine/);
  assert.doesNotMatch(mount,/load\(['"](?:star6\/)?sky-world\.js/);
  assert.match(mount,/load\('star7\/sky-world\.js'\)/);
});
test('The standalone frame probe explicitly opts in before the loader runs',()=>{
  const probe=read('tools/verify-webkit-shell-smoke.mjs');
  const boot=probe.slice(probe.indexOf('const requestOne ='),probe.indexOf('const origRaf ='));
  for (const ready of [true,false]) {
    let init;
    const doc={documentElement:ready?{dataset:{}}:null,
      addEventListener:(event,fn,options)=>{
        assert.equal(event,'readystatechange'); assert.ok(options.once); init=fn;
      }};
    runInNewContext(boot,{document:doc});
    if(!ready){doc.documentElement={dataset:{}};init();}
    assert.equal(engine('?skydir=one','star7',true,doc),'one');
    assert.equal(engine('?skydir=star7','star7',true,doc),'star7');
  }
  assert.match(probe,/beforePause\.engine, 'one'/);
});
test('A stored movement preference cannot paint over the reading or add a second horizon',()=>{
  assert.doesNotMatch(world,/\bseal7\b|\bwashStroke\(|\bstarHorizon\(|\bwash\.draw\(/);
  assert.doesNotMatch(world,/W\.figRed\s*=\s*true/);
  assert.match(world,/reliefType\.fit\(/);
  assert.match(world,/reliefType\.open\(/);
});
