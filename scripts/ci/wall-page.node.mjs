import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildPosterData, PAPER_STOCKS } from '../../prototypes/corridor/poster/poster-data.mjs';

const source = file => readFileSync(new URL('../../prototypes/corridor/poster/' + file, import.meta.url), 'utf8');
const code = source('poster-canvas.mjs').replace(/^import .*$/gm, '').replace(/^export /gm, '')
  .replace('    isPaused: () => paused,', '    inspect: () => ({sheet,cam,hitTest,tileByChar}),');
const app = source('poster-app.mjs');
const noop = () => {};
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-6, x+' vs '+y);
const sizes = [[320,370],[320,582],[390,522],[390,739],[1280,624],[1280,746]];

// Exercise the actual layout, camera, hit test and text commands. No image,
// network, browser, styles or learner storage are involved.
function scene(width, height, count, colorMode='mono', trace=null) {
  const frame = {width,height}, pending = [], paint = [], headings = [];
  const gradient = () => ({addColorStop:noop});
  let canvasCount=0;
  function createElement(tag) {
    const front = tag==='canvas' && !canvasCount++;
    const ctx = new Proxy({
      createRadialGradient:gradient,createLinearGradient:gradient,
      measureText(s) {
        const em = trace?.measureFont && parseFloat(this.font?.split?.(' ')[1]);
        return {width:s.length*(em || 10)};
      },
      fillText(s,x,y) {
        if (front && trace) trace.push({s,x,y,alpha:this.globalAlpha,ink:this.fillStyle});
        if (front && (y===25 || y===38) && s.length>1) headings.push({s,x,align:this.textAlign});
        if (front && Array.from(s).length===1) paint.push({s,x,y,font:parseFloat(this.font.split(' ')[1])});
      },
    }, {get:(o,k)=>o[k]??noop});
    return {style:{},classList:{toggle:noop},append:noop,setAttribute:noop,addEventListener:noop,getContext:()=>ctx};
  }
  const ctor = runInNewContext(code+'\ncreatePosterCanvas;', {
    performance, document:{createElement}, window:{devicePixelRatio:2}, PAPER_STOCKS,
    isReducedMotionPreferred:()=>true,requestAnimationFrame:fn=>pending.push(fn)
  });
  const engine=ctor({append:noop,getBoundingClientRect:()=>frame},null);
  const items=Array.from({length:count},(_,i)=>({char:i===Math.floor(count*.81)?'文':String.fromCodePoint(0x4e00+i),
    freqRank:i+1,skillEvidence:{},on:[],kun:[],meaning:'',studyStatus:''}));
  const data={colorFor:()=>'', byChar:new Map(items.map(it=>[it.char,it]))};
  function layout(autoFit=true, reading=true, matchSet=null) {
    engine.setLayout({data,groups:[{items}],mode:'wall',colorMode,autoFit,reading,matchSet,
      titleJa:'漢字一覧表 · N2 · 4級 / 3級 / 準2級 × 地名',subtitle:'2,136 KANJI · SCHOOL GRADE · MONOCHROME INK'});
  }
  function draw(){
    paint.length=0;
    pending.shift()?.(performance.now());
    assert.equal(pending.length,0);
    return paint;
  }
  function resize(w,h){
    Object.assign(frame,{width:w,height:h});
    engine.resize();
    layout(false);
  }
  function search(){
    const selected={};
    const panel = {classList:{add:noop,contains:()=>true}};
    const detail = app.slice(app.indexOf('  function showDetail('), app.indexOf("    const det = el('detail');",app.indexOf('  function showDetail(')));
    const hit = app.slice(app.indexOf('  function applyAcHit('),app.indexOf('\n  }',app.indexOf('  function applyAcHit('))+4);
    runInNewContext(detail+'\n}\n'+hit+'\napplyAcHit({kind:"kanji",item:data.byChar.get("文")});',{
      canvasEngine:engine,el:()=>panel,acBox:panel,searchInput:{blur:noop},state:selected,data,
      document:{body:panel}, needsExactLayout:()=>false
    });
    assert.equal(selected.selectedChar,'文');
  }
  engine.setPaused(false);
  engine.resize();
  layout();
  return {engine,frame,items,layout,resize,draw,search,headings};
}

for (const count of [2136,5617]) test('Readable Wall at both densities and widths, '+count,()=>{
  for (const [w,h] of sizes) {
    const {engine,draw,items,headings}=scene(w,h,count);
    const {sheet,cam,hitTest}=engine.inspect();
    const glyphs=draw();
    assert.ok(glyphs.length>0 && glyphs.length<count, 'paint visible rows at device resolution');
    assert.ok(glyphs.every(g=>g.font*cam.zoom>=18));
    assert.equal(headings.length,2);
    for (const line of headings) {
      const edge=(line.x-cam.x)*cam.zoom+w/2, width=line.s.length*10*cam.zoom;
      assert.ok(line.align==='right'?edge<=w && edge-width>=0:edge>=0 && edge+width<=w);
    }
    assert.equal(hitTest((glyphs[0].x-cam.x)*cam.zoom+w/2,(glyphs[0].y-cam.y)*cam.zoom+h/2).tile.char,items[0].char);
    const right=(w/2)/cam.zoom+cam.x, step=sheet.cell+sheet.gap;
    const cols=(right-sheet.gridOffsetX+sheet.gap/2)/step;
    const rows=(h/(2*cam.zoom)+cam.y-sheet.padTop+sheet.gap/2)/step;
    near(cols,Math.round(cols));
    near(rows,Math.round(rows));
    const opening=cam.zoom;
    engine.fitToScreen(false);
    assert.ok(cam.zoom<opening);
    const overview=cam.zoom;
    engine.zoomBy(.5,w/2,h/2,true);
    assert.ok(cam.zoom<overview);
  }
});

test('Funky, empty and sparse sets preserve the page and all individual glyphs',()=>{
  for (const count of [0,1,8,20,5617]) {
    const {draw,engine}=scene(320,370,count,'funky');
    const {cam,hitTest}=engine.inspect();
    const glyphs=draw();
    assert.equal(engine.getVisibleCount(),count);
    if (count) assert.ok(glyphs.length && glyphs.every(g=>g.font*cam.zoom>=18));
    for(const g of glyphs.slice(0,8)) assert.equal(hitTest(160+(g.x-cam.x)*cam.zoom,185+(g.y-cam.y)*cam.zoom)?.tile.char,g.s);
    if (count===1) near(glyphs[0].x,cam.x);
  }
});

test('Search 文 retains its exact center across portrait, desktop, fullscreen and return',()=>{
  const {engine,search,resize,draw}=scene(320,370,2136);
  search();
  const saved=engine.getCamera(true);
  for(const [w,h] of [...sizes,[320,370]]) {
    resize(w,h);
    draw();
    const {cam,hitTest}=engine.inspect();
    assert.equal(hitTest(w/2,h/2)?.tile.char,'文');
    near(cam.zoom,saved.zoom);
    engine.setFullscreen(true);
    engine.resize();
    draw();
    assert.equal(hitTest(w/2,h/2)?.tile.char,'文');
    engine.fitToScreen(false);
    engine.setCamera(saved);
    assert.equal(hitTest(w/2,h/2)?.tile.char,'文');
    assert.deepEqual(Object.keys(engine.getCamera()),['x','y','zoom']);
  }
});

test('Manual pan and Fit survive reflow and arrow navigation stays on the Wall',()=>{
  const {engine,items,draw,resize}=scene(320,370,2136);
  draw();
  const {tileByChar,cam}=engine.inspect();
  const t=tileByChar.get(items[1001].char);
  engine.setCamera({x:t.tx+3.25,y:t.ty-5,zoom:1.37});
  resize(1280,624);
  near(cam.x,t.tx+3.25);
  near(cam.y,t.ty-5);
  near(cam.zoom,1.37);
  engine.fitToScreen(false);
  resize(320,370);
  const fit=engine.getCamera();
  engine.fitToScreen(false);
  assert.deepEqual(engine.getCamera(),fit);
  engine.setSelected(items[1001].char);
  const ch=engine.stepSelection('right');
  assert.equal(ch,items[1002].char);
  assert.ok(Math.abs(cam.ty-tileByChar.get(ch).ty)*cam.tZoom<185);
});

test('Readability is scoped to everyday prints. Hunts, drills and explicit Fit keep their overview',()=>{
  assert.match(app,/reading:\s*state\.sheetMode === 'wall' && !state\.huntSavedState && !state\.drill/);
  assert.match(app,/canvasEngine\.atOpening\?\.\(\) !== false/);
  const {engine,layout,draw}=scene(390,522,2136);
  assert.equal(engine.atOpening(),true);
  layout(true,false);
  assert.equal(engine.atOpening(),false);
  const overview=engine.getCamera();
  engine.setHuntRadar('文');
  engine.fitToScreen(false);
  draw();
  assert.deepEqual(engine.getCamera(),overview);
});

test('Highlight keeps a distant 文 in view without reordering its neighbours',()=>{
  const {engine,items,layout,draw,resize}=scene(1280,624,2136);
  layout(true,true,new Set(['文']));
  draw();
  const {tileByChar,cam}=engine.inspect();
  const t=tileByChar.get('文');
  assert.ok((Math.abs(cam.x-t.tx)+14)*cam.zoom<=640.001);
  assert.ok((Math.abs(cam.y-t.ty)+14)*cam.zoom<=312.001);
  const before=items.findIndex(it=>it.char==='文')-1;
  assert.equal(engine.getVisibleChars()[before],items[before].char);
  engine.setSelected('文');
  engine.setCamera({x:t.tx-200,y:t.ty-115,zoom:1.4});
  resize(320,370);
  assert.ok((Math.abs(cam.x-t.tx)+14)*cam.zoom<=160.001);
  assert.ok((Math.abs(cam.y-t.ty)+14)*cam.zoom<=185.001);
  const pan=tileByChar.get(items[241].char);
  engine.setCamera({x:pan.tx,y:pan.ty,zoom:2});
  resize(1280,624);
  near(cam.x,pan.tx);
  near(cam.y,pan.ty);
});

test('A tap at the edge of the opening page survives the move to a phone',()=>{
  const {engine,items,resize,draw}=scene(1280,624,2136);
  draw();
  const {sheet,cam,tileByChar}=engine.inspect();
  const ch=items[sheet.cols*12+31].char;
  const t=tileByChar.get(ch);
  assert.ok((Math.abs(cam.x-t.tx)+14)*cam.zoom<640);
  assert.ok((Math.abs(cam.y-t.ty)+14)*cam.zoom<312);
  engine.setSelected(ch);
  resize(320,370);
  assert.ok((Math.abs(cam.x-t.tx)+14)*cam.zoom<=160);
  assert.ok((Math.abs(cam.y-t.ty)+14)*cam.zoom<=185);
});

test('Scale in fullscreen Remix paints each target once through Gloss, Cards and Microscope',()=>{
  const rows = {
    文:{c:'文',kr:1,kk:'10級',st:4,on:['ブン'],m:'sentence'},
    沸:{c:'沸',kr:7,kk:'準2級',st:8,on:['フツ'],m:'boil'},
    騰:{c:'騰',kr:7,kk:'準2級',st:20,on:['トウ'],m:'rise'},
  };
  const data = buildPosterData({getAllKanji:()=>rows});
  for (const [w,h] of [[320,370],[1280,624]]) {
    const trace = [], {engine,draw} = scene(w,h,0,'funky',trace);
    engine.setLayout({data,groups:[{title:'学年',items:data.items}],mode:'scale',scaleMetric:'grade',
      paperStock:PAPER_STOCKS[0],colorMode:'funky',autoFit:true,animate:false});
    engine.setFullscreen(true);
    const {tileByChar,cam,hitTest} = engine.inspect();
    const target = tileByChar.get('文');
    assert.ok(target.size > tileByChar.get('沸').size);
    for (const px of [90,107,108,109,209,210,264]) {
      trace.length = 0;
      engine.setCamera({x:target.x,y:target.y,zoom:px/target.size});
      draw();
      for (const ch of '文沸騰') {
        const t=tileByChar.get(ch), x=w/2+(t.x-cam.x)*cam.zoom, y=h/2+(t.y-cam.y)*cam.zoom;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        assert.equal(hitTest(x,y)?.tile.char,ch);
        assert.equal(trace.filter(p=>p.s===ch).length,1,ch+' at '+px);
      }
      if (px>=108) assert.ok(trace.some(p=>p.s==='ぶん' && p.ink!==PAPER_STOCKS[0].accentShu),px);
    }
  }
});

test('Remix highlights the whole 沸騰 preview on the compact Wall and clears it cleanly',()=>{
  const trace=[], {engine,draw}=scene(320,370,0,'funky',trace);
  const items=[...'文沸騰'].map(char=>({char,meaning:'',freqRank:1}));
  engine.setLayout({data:{colorFor:()=>'#00e5ff'},groups:[{items}],mode:'wall',
    colorMode:'funky',autoFit:true,reading:true,animate:false});
  engine.setSearchPreview(['沸','騰'],null);
  draw();
  const alpha=ch=>trace.find(p=>p.s===ch).alpha;
  assert.equal(alpha('沸'),1); assert.equal(alpha('騰'),1);
  assert.ok(alpha('文') < alpha('沸'));
  trace.length=0;
  engine.setSearchPreview(null);
  draw();
  assert.equal(alpha('文'),1);
});

test('the enlarged example follows each Wall visit and never borrows an unverified word',()=>{
  const first=app.indexOf('    const subtitle =',app.indexOf('  function renderPoster('));
  const end=app.indexOf('\n    });',app.indexOf('    canvasEngine.setLayout({',first));
  assert.ok(first>0 && end>first);
  const bind=app.slice(first,end+8);
  const rows={文:{c:'文',kr:1,kk:'10級',st:4,on:['ブン'],m:'sentence'}};
  const data=buildPosterData({
    getAllKanji:()=>rows,
    getAllWords:()=>({作文:{w:'作文',k:['作','文'],r:'さくぶん',g:'composition',jlpt:5}})
  });
  const all=data.getTopWords('文',1)[0];
  assert.equal(all.word,'作文');
  for (const colorBy of ['mono','funky']) {
    const trace=[], {engine,draw}=scene(320,370,0,colorBy,trace);
    trace.measureFont=true;
    const state={filters:[],sheetMode:'wall',colorBy};
    const seen=[];
    const host={getWordsForKanji(ch,n,code) {
      assert.equal(ch,'文'); assert.equal(n,1);
      seen.push(code);
      if (code==='N2') return [];
      if (code==='N3') return [{...all,jlpt:'N5'}];
      return [{word:'原文',reading:'げんぶん',meaning:'original',jlpt:'N1'}];
    }};
    const layout=runInNewContext('(()=>{'+bind+'})',{
      state,host,canvasEngine:engine,data,groups:[{items:data.items}],matchSet:null,renderList:data.items,
      paper:PAPER_STOCKS[0],modeTag:'Wall',colMeta:{label:'Ink'},titleJa:'一覧',animate:false,autoFit:true,
    });
    const {tileByChar}=engine.inspect();
    const level=code=>{
      state.filters=code ? [{type:'studyLevel',value:code}] : [];
      layout();
    };
    function print(px) {
      trace.length=0;
      const t=tileByChar.get('文');
      engine.setCamera({x:t.x,y:t.y,zoom:px/t.size});
      draw();
      return trace.map(r=>r.s).filter(s=>/作文|原文/.test(s));
    }
    level('N1');
    assert.deepEqual(print(216),[]);
    assert.deepEqual(seen,[]);
    assert.deepEqual(print(232),['原文 げんぶん']);
    assert.deepEqual(print(240),['原文 げんぶん']);
    assert.deepEqual(seen,['N1']);
    for (const code of ['N2','N3']) {
      level(code);
      assert.deepEqual(print(232),[]);
      assert.deepEqual(print(240),[]);
    }
    level('');
    assert.deepEqual(print(232),['作文 さくぶん']);
    level('N1');
    assert.deepEqual(print(232),['原文 げんぶん']);
    assert.deepEqual(seen,['N1','N2','N3','N1']);
    assert.equal(data.getTopWords('文',1)[0],all);
  }
});
