import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
const source = path => readFileSync(new URL('../sky/' + path, import.meta.url), 'utf8');
const web = source('star6/sky-web.js'), mount = source('mount.mjs');
const cut = (src, first, last) => {
  const start=src.indexOf(first), end=src.indexOf(last,start+first.length);
  assert.ok(start>=0 && end>start, first);
  return src.slice(start,end);
};

test('The colour picker may conceal the tabs without reselecting a star or dropping controls through the floor',()=>{
  let hasTabs=true, rect=null, bottom=844;
  const document={
    body:{classList:{contains:name=>hasTabs && name==='has-primary-tabs'}},
    querySelector:name=>name==='.primary-tabs' && rect ? {getBoundingClientRect:()=>rect} : null,
  };
  const host={getBoundingClientRect:()=>({bottom})};
  const block=cut(mount, '    foot: () => {', "    /* the app's own buttons");
  const measure=runInNewContext("let dock=0; ({"+block+"}).foot",{document,host});
  assert.equal(measure(),0);
  rect={height:60,top:784};assert.equal(measure(),60);
  rect={height:0,top:0};assert.equal(measure(),60);
  rect=null;assert.equal(measure(),60);
  rect={height:94,top:750};assert.equal(measure(),94);
  bottom=812;assert.equal(measure(),62);
  bottom=640;assert.equal(measure(),0);
  rect={height:57,top:583};assert.equal(measure(),57);
  rect=null;hasTabs=false;assert.equal(measure(),0);
  hasTabs=true;assert.equal(measure(),0);
});

test('Every illustrated action preserves the button, its name, and its clickable area',()=>{
  const make=(ns,tag)=>({ns,tag,attrs:{},children:[],
    setAttribute(k,v){this.attrs[k]=v},append(...els){this.children.push(...els)}});
  const illustrate=runInNewContext(cut(web,'  const bearings = {','  window.BunkiSkyWeb =')+
    'drawBearing',{document:{createElementNS:make}});
  for(const data of '景壁俯表正'){
    let icon;
    const caption={textContent:'index'};
    const node={firstChild:{data,replaceWith(n){icon=n}},querySelector:key=>key==='.nm'?caption:null};
    illustrate(node);
    assert.equal(icon.tag,'svg');
    assert.equal(icon.attrs['aria-hidden'],'true');
    assert.equal(icon.attrs.focusable,'false');
    assert.equal(icon.children[0].textContent,data);
    assert.equal(icon.children.filter(child=>child.tag==='path' && child.attrs.d.startsWith('M')).length,2);
    assert.equal(node.querySelector('.nm'),caption);
  }
  for(const data of '部形音読星彩文') {
    illustrate({firstChild:{data,replaceWith(){assert.fail('Do not obscure a lens character')}}});
  }
  assert.match(web,/if \(hand && opt.lang !== 'ja'\) \{\s*web\.drawBearing/);
});
