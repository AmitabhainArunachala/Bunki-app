import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const {test}=await import('vitest');
  test('Atlas details and controls in isolation',()=>{
    execFileSync(process.execPath,['--test',fileURLToPath(import.meta.url)],{encoding:'utf8'});
  });
} else {
  const {test}=await import('node:test');
  // Reuse the isolated synthetic host and its real mounted Wall, including the six round-trip tests.
  await import('./poster-visit.test.mjs');
  const { RADICAL_REALMS, buildPosterData }=await import('../prototypes/corridor/poster/poster-data.mjs');
  const root=document.body.children[0], wall=window.__BUNKI_POSTER__;
  const el=k=>root.querySelector('[data-el="'+k+'"]'), act=k=>root.querySelector('[data-act="'+k+'"]');
  const app=readFileSync(new URL('../prototypes/corridor/poster/poster-app.mjs',import.meta.url),'utf8');
  const css=readFileSync(new URL('../prototypes/corridor/poster/poster.css',import.meta.url),'utf8');
  const start=()=>{
    wall.close();window.__SKY__={openKanji:()=>false,openWord:()=>false};
    wall.open();act('toggle-fullscreen').click();wall.setColorBy('mono');
  };
  test('one search input remains with fullscreen controls and the phone has usable space',()=>{
    start();
    assert.equal(root.querySelectorAll('[data-el="search"]').length,1);
    const head=app.split('<header class="kp-head">')[1].split('</header>')[0];
    assert.equal(/data-el="fs-pill"/.test(head),true);
    assert.equal(/aria-label=/.test(head),true);
    assert.equal(/\[data-fullscreen=['"]1['"]\]\s+\.kp-head\s*\{[^}]*display:\s*none/.test(css),false);
    assert.equal(/safe-area-inset-top/.test(css),true);
    assert.equal(/\[data-elevated=['"]1['"]\][^{]*\.kp-detail\b[^{}]*\{[^}]*display:\s*none/.test(css),true);
    assert.equal(/\.kp-wf-card\b[^{}]*\{[^}]*max-height:/.test(css),true);
    assert.equal(/\.kp-cousin-btn\b[^{}]*\{[^}]*min-height:\s*44px/.test(css),true);
  });

  test('Remix key closes before the whole-word sheet or the fullscreen Wall',()=>{
    start();act('quick-funky').click();
    const input=el('search');
    input.value='沸騰';
    input.fire('input');input.fire('keydown',{key:'Enter'});
    const key=el('remix-key'), summary=key.querySelector('summary');
    const word=wall.state.wordFocus;
    assert.equal(word.word,'沸騰');
    key.open=true;summary.focus();
    const pose=wall.getCamera();
    window.fire('keydown',{key:'Escape',target:summary});
    assert.equal(wall.state.wordFocus?.word,'沸騰');
    assert.equal(key.open,false);
    assert.equal(wall.state.fullscreen,true);
    assert.ok(document.activeElement===summary);
    assert.deepEqual(wall.getCamera(),pose);
    key.open=true;
    const body=key.querySelector('.kp-rk-body');
    assert.equal(body.tabIndex,0);
    assert.equal(body.getAttribute('aria-label'),summary.getAttribute('aria-label'));
    body.focus();
    let intercepted=false;
    window.fire('keydown',{key:'ArrowDown',target:body,preventDefault(){intercepted=true;}});
    assert.equal(intercepted,false);
    assert.equal(wall.state.wordFocus?.word,'沸騰');
    window.fire('keydown',{key:'Escape',target:body,isComposing:true});
    assert.equal(key.open,true);
    window.fire('keydown',{key:'Escape',target:body});
    assert.ok(document.activeElement===summary);
    window.fire('keydown',{key:'Escape',target:summary});
    assert.equal(wall.state.wordFocus,null);
    key.open=true;summary.focus();
    window.fire('keydown',{key:'Escape',target:summary});
    assert.equal(key.open,false);
    assert.equal(wall.state.fullscreen,true);
    key.open=true;
    document.fire('click',{target:input});
    assert.equal(key.open,false);
    assert.match(css,/\.kp-rk-name\s*\{[^}]*font-size:\s*max\(.*rem\)/u);
    assert.match(css,/\.kp-rk-body\s*>\s*\*\s*\{[^}]*flex:\s*none/u);
  });

  test('Funky Remix explains the live eight hues, including speech and heart for 文',()=>{
    start();act('quick-funky').click();
    const key=el('remix-key');assert.ok(key);assert.equal(key.localName,'details');
    assert.ok(key.querySelector('summary'));assert.ok(!key.classList.contains('is-hidden'));
    assert.match(key.textContent,/radical/i);assert.match(key.textContent,/rank/i);
    assert.match(key.textContent,/review/i);assert.equal(key.querySelectorAll('[data-realm]').length,RADICAL_REALMS.length);
    for(const realm of RADICAL_REALMS){
      const row=key.querySelector('[data-realm="'+realm.id+'"]');
      assert.ok(row.textContent.includes(realm.name));assert.ok(row.textContent.includes(realm.mark));
      assert.equal(row.style['--sw'],wall.data.colorFor({realm},'funky',true));
    }
    key.open=true;act('quick-funky').click();assert.ok(key.classList.contains('is-hidden'));assert.equal(key.open,false);
    document.body.classList.remove('ui-bi');
    wall.setColorBy('funky');assert.match(key.textContent,/部首/);document.body.classList.add('ui-bi');
  });

  test('focus-specific readings are visible and do not make bridges into an implied family',()=>{
    start();
    const records={
      戠:{on:['ショク','シキ'],parts:[]},職:{on:['ショク'],parts:['耳','戠']},
      識:{on:['シキ'],parts:['言','戠']},織:{on:['ショク','シキ'],parts:['糸','戠']}
    };
    const subset=buildPosterData({getAllKanji:()=>Object.fromEntries(Object.entries(records)
      .map(([c,r])=>[c,{c,kr:5,m:'ink',st:9,...r}]))});
    subset.syncSrs();
    for(const [c,it] of subset.byChar)wall.data.byChar.set(c,it);
    wall.data.phoneticSeriesMap.set('戠',subset.phoneticSeriesMap.get('戠'));
    wall.showDetail('職');
    assert.match(el('d-cousins').textContent,/織/);assert.match(el('d-cousins').textContent,/しょく/);
    assert.doesNotMatch(el('d-cousins').textContent,/識|しき/);
    assert.doesNotMatch(el('d-rels').textContent,/しき/);
    wall.showDetail('織');
    const peers=el('d-cousins').querySelectorAll('button').map(b=>b.textContent);
    assert.ok(peers.some(t=>t.includes('職')&&t.includes('しょく')&&!t.includes('しき')));
    assert.ok(peers.some(t=>t.includes('識')&&t.includes('しき')&&!t.includes('しょく')));
    wall.showDetail('文');assert.ok(el('sec-cousins').classList.contains('is-hidden'));
    const words=el('d-rels').querySelector('[data-rel-lens="words"]');
    words.click();assert.equal(root.dataset.elevated,'1');el('elev-bar').querySelector('[data-ev="down"]').click();
    assert.notEqual(root.dataset.elevated,'1');
    assert.equal(/data\.phoneticSeriesMap\.get\(|% On.yomi match|Verified Keisei|音符/.test(app),false);
  });

  test('an unavailable entry, or a sky visit that already returned, cannot strand the learner',()=>{
    start();wall.showDetail('文');
    const pose={x:42,y:100,zoom:1.25};wall.setCamera(pose);
    window.__SKY__.openKanji=(_ch,returned)=>{returned();return true};
    act('open-in-sky').click();assert.ok(wall.isOpen());assert.deepEqual(wall.getCamera(),pose);
    const input=el('search');input.value='沸騰';input.fire('input');input.fire('keydown',{key:'Enter'});
    const page=act('open-word-page');
    if(page && !page.disabled)page.click();
    assert.ok(wall.isOpen());assert.equal(wall.state.wordFocus?.word,'沸騰');
  });
}
