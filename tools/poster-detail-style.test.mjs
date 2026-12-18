import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {test}=await import(process.env.VITEST==='true'&&!process.env.NODE_TEST_CONTEXT?'vitest':'node:test');
const css=readFileSync(new URL('../prototypes/corridor/poster/poster.css',import.meta.url),'utf8').replace(/\/\*[^]*?\*\//g,'');
// Authored layout contracts and sizing budgets. The separate visual walkthrough must verify actual layout.
const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([,s,b])=>[s.trim(),b.trim()]);
function has(selector,prop){
  const ok=rules.some(([sel,body])=>sel.includes(selector)&&prop.test(body));
  assert.ok(ok,selector+' needs '+prop);
}
function pixels(selector,prop){
  const values=rules.flatMap(([sel,body])=>
    sel.split(',').some(s=>s.trim()===selector)?[...body.matchAll(new RegExp('(?:^|;)\\s*'+prop+':\\s*(\\d+)px','g'))].map(m=>Number(m[1])):[]);
  assert.ok(values.length,selector+' needs '+prop+' in px');return values.at(-1);
}
test('reading hierarchy and tactile minimums in the close reading drawer',()=>{
  has('.kp-d-top',/display:\s*grid/);has('.kp-stroke-ctrls',/grid-column:\s*1\s*\/\s*-1/);
  has('.kp-read-row',/display:\s*(grid|flex)/);
  for(const role of ['.kp-read-kana','.kp-chip-k','.kp-w-ja','.kp-rk-mark'])
    has(role,/font-size:\s*(?:1[89]|[2-9]\d)px/);
  has('.kp-d-mean',/font-size:\s*2\dpx/);
  has('.kp-d-reference',/summary|border/);has('.kp-detail',/outline:/);
  for(const role of ['.kp-stroke-btn','.kp-rel-btn','.kp-d-x','.kp-chip-btn','.kp-gt-back','.kp-word-btn','.kp-cta-enroll','.kp-cta-sec','.kp-search-clr','.kp-smode-btn','.kp-d-reference'])
    has(role,/(?:min-)?height:\s*44px/);
  has('.kp-d-rels',/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  has('.kp-rel-btn',/white-space:\s*normal/);
  has('.kp-w-en',/white-space:\s*normal/);
  has('.kp-wf-meaning',/color:\s*var\(--kp-ink\)/);
  has('.kp-wf-actions',/display:\s*grid/);
});
test('320px fullscreen has room for two 18px glyphs with mode, clear, exit, FUNKY and key visible',()=>{
  const full="#bunki-poster-root[data-fullscreen='1'] ",wrap='.kp-search-wrap';
  const input=wrap+' .kp-search.has-smode';
  has('#bunki-poster-root *',/box-sizing:\s*border-box/);
  has(wrap,/display:\s*flex/);has(input,/flex:\s*1 1 0/);
  for(const button of ['.kp-smode-btn','.kp-search-clr']){
    has(wrap+' '+button,/position:\s*static/);
    has(wrap+' '+button,/flex:\s*none/);
  }
  // The controls are fixed-width siblings. Deduct both and the input's
  // own horizontal padding. With Clear visible :has wins over mobile
  // padding-inline unless overridden by the more specific fullscreen ID.
  const override=rules.some(([sel])=>sel===full+input);
  const pad=override?full+input:input;
  has(pad,/padding-inline:\s*\d+px\s*(?:;|$)/);
  const inset=pixels(pad,'padding-inline');
  const end=override?inset:pixels(wrap+':has(.kp-search-clr:not(.is-hidden)) .kp-search.has-smode','padding-right');
  const mode=pixels('.kp-smode-btn','width'),clear=pixels(wrap+' .kp-search-clr','width');
  const left=mode+inset,right=clear+end;
  const funky=pixels('.kp-fs-pill .kp-btn-funky','width');
  const exit=pixels('.kp-fs-pill .kp-btn','width'),key=pixels('.kp-rk-summary','width');
  assert.ok(mode>=44 && clear>=44 && funky>=44 && left>=mode && right>=clear);
  assert.ok(exit>=44 && key>=44);
  const gaps=2*pixels(full+'.kp-wing-l','gap')+pixels('.kp-fs-pill','gap');
  const glyph=pixels(input,'font-size'),border=pixels('.kp-search','border');
  assert.ok(glyph>=18);
  for(const side of ['left','right'])
    has(full+'.kp-head',new RegExp('padding-'+side+':[^;]+[+] 8px'));
  for(const w of [320,344,375,390,414,768]){
    // 8px outer gutters on a phone without a horizontal safe-area inset.
    const usable=w-16-gaps-exit-key-funky-left-right-2*border;
    assert.ok(usable>=36 && usable>=2*glyph,'search text area '+usable+' at '+w);
  }
  has('.kp-funky-short',/display:\s*(inline|block|flex)/);
  has('.kp-btn-funky',/var\(--kp-ink\)/);
});
test('every paper keeps the strong reading ink legible, with a clear active lens',()=>{
  const themes=rules.filter(([s,b])=>s.startsWith('#bunki-poster-root')&&b.includes('--kp-card:'));
  assert.equal(themes.length,4);
  function luminance(hex){
    const [r,g,b]=hex.match(/../g).map(pair=>parseInt(pair,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
    return 0.2126*r+0.7152*g+0.0722*b;
  }
  for(const [s,b] of themes){
    const color=name=>luminance(b.match(new RegExp('--kp-'+name+':\\s*#([a-f0-9]{6})','i'))[1]);
    const ink=color('ink');
    for(const paper of [color('paper'),color('card')])
      assert.ok((Math.max(ink,paper)+0.05)/(Math.min(ink,paper)+0.05)>=7,s);
  }
  has('.kp-read-kana',/color:\s*var\(--kp-ink\)/);
  has('.kp-rel-btn.is-active',/background:\s*var\(--kp-ink\)/);
});
