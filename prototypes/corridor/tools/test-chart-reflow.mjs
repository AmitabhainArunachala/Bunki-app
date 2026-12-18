import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { installNightChart } from '../sky/star7/night-chart.mjs';

// Use the same synthetic sky and element operations as the chart's CI suite.
// No browser, storage, time source or canvas pixels are involved.
const fixture = readFileSync(new URL('../../../scripts/ci/night-chart.node.mjs', import.meta.url), 'utf8');
const start = fixture.indexOf('class Element {'), end = fixture.indexOf("test('Within a view");
assert.ok(start >= 0 && end > start);
const { arrange, one, many } = runInNewContext(fixture.slice(start, end)
  + '\n({arrange,one,many})', { installNightChart, assert, Set });

function scene(ja = false) {
  const s = arrange(ja);
  const { S, star, W, ui, chart, sync } = s;
  Object.assign(star, { far:true, fzS:1 });
  W.nightPoint = (i, out) => {
    const a = i * Math.PI / 4 + S.angle;
    out[0] = S.px + 80 * Math.cos(a);
    out[1] = S.py + 80 * Math.sin(a);
    return true;
  };
  function size(w, h, foot, clear = [], angle = 0) {
    Object.assign(S, { W:w, H:h, foot, px:w / 2, py:(h - foot) / 2, clear, angle });
    sync();
    assert.ok(chart.ready);
  }
  return { ...s, size, root:one(ui, 'nc-chart'), pins:many(ui, 'nc-pin') };
}

test('All follows the available height in both directions without rewriting a steady heading', () => {
  const { root, size, chart, sync, calls } = scene();
  size(390, 536, 56);
  assert.equal(root.dataset.low, '0');
  const normal = chart.heading;
  size(390, 536, 66);
  assert.equal(root.dataset.low, '1');
  assert.notEqual(chart.heading, normal);
  const low = chart.heading;
  sync();
  assert.equal(chart.heading, low);
  size(390, 546, 66);
  assert.equal(root.dataset.low, '0');
  assert.equal(calls.length, 0);
  chart.destroy();
});

test('a held pin cannot open a different shelf after an orientation round trip', () => {
  const { size, pins, chart, ui, calls, sync } = scene();
  size(390, 844, 56);
  const pin = pins[4];
  pin.fire('pointermove', { pointerType:'mouse', buttons:0 });
  sync();
  assert.equal(pin.dataset.preview, '1');
  const grip = chart.takeRose(pin, {}, 100, 520, 5);
  size(844, 390, 56);
  assert.equal(pin.dataset.preview, undefined);
  size(390, 844, 56);
  grip.finish(true);
  pin.fire('click', { detail:1, pointerType:'touch' });
  const sheet = one(ui, 'nc-sheet');
  assert.equal(sheet.open, false);
  pin.click();
  assert.equal(sheet.open, true);
  assert.equal(one(sheet, 'nc-glyph').textContent, '木');
  assert.equal(calls.length, 0);
  chart.destroy();
});

test('the same horizontal movement gives the same turn at every destination and in open sky', () => {
  for (const [w,h,foot] of [[320,568,68], [390,844,56], [844,390,56], [1440,900,72]]) {
    const { size, pins, chart, S, ui, calls } = scene();
    const canvas = {};
    for (const reduced of [false,true]) {
      S.reduced = reduced;
      size(w,h,foot);
      for (const pin of [...pins,canvas]) {
        const [left,top] = pin === canvas ? [w/2,h/2] :
          pin.style.transform.split('(')[1].split(',').map(parseFloat);
        const x = left + (pin === canvas ? 0 : parseFloat(pin.style.width)/2);
        const y = top + (pin === canvas ? 0 : parseFloat(pin.style.height)/2);
        const grip = chart.takeRose(pin,canvas,x,y,5);
        assert.ok(grip);
        assert.equal(grip.move(x+2,y-1),null);
        const angle = 30 * Math.PI / w;
        assert.ok(Math.abs(grip.move(x+30,y) + angle) < 1e-8);
        assert.equal(grip.move(x+30,y-60),0);
        assert.ok(Math.abs(grip.move(x,y-20) - angle) < 1e-8);
        assert.equal(grip.finish(true),true);
        if (pin !== canvas) pin.fire('click',{detail:1,pointerType:'touch'});
        assert.equal(one(ui,'nc-sheet').open,false);
      }
    }
    assert.equal(calls.length,0);
    chart.destroy();
  }
});

test('a level change retires previews, holds and delayed clicks, even through a round trip', () => {
  for (const path of ['hover','keyboard','drag','press','released','before paint','band only']) {
    const { size, pins, chart, W, ui, sync, calls } = scene();
    W.lvl = [5];
    W.studyCode = '';
    W.studyBand = 0;
    size(390,844,56);
    const pin = pins[4], sheet = one(ui,'nc-sheet');
    const tap = () => pin.fire('click',{detail:1,pointerType:'touch'});
    const press = () => chart.takeRose(pin,{},111,514,5);
    if (path === 'keyboard') pin.fire('focus');
    else pin.fire('pointermove',{pointerType:'mouse',buttons:0});
    const hold = press();
    if (path === 'drag') hold.move(155,518);
    sync();
    assert.equal(pin.dataset.preview,'1');
    if (path === 'released') hold.finish(true);
    W.studyBand = 5;
    if (path !== 'band only') W.studyCode = 'N5';
    if (path === 'before paint') {
      assert.equal(hold.move(140,515),null);
      hold.finish(true);
      tap();
      assert.equal(sheet.open,false);
    }
    sync();
    assert.equal(pin.dataset.preview,undefined);
    assert.equal(one(ui,'nc-tally').textContent,'0/2');
    assert.equal(one(ui,'nc-member').textContent,'水');
    W.studyCode = '';
    W.studyBand = 0;
    sync();
    assert.equal(one(ui,'nc-tally').textContent,'0/8');
    assert.equal(pin.dataset.preview,undefined);
    assert.equal(hold.move(173,514),null);
    if (path !== 'released' && path !== 'before paint') hold.finish(true);
    tap();
    assert.equal(sheet.open,false);
    assert.equal(calls.length,0);
    // Fresh presses still belong to their own region.
    const fresh = press();
    fresh.finish(true);
    tap();
    assert.ok(sheet.open);
    assert.equal(one(one(sheet,'nc-row'),'nc-glyph').textContent,'木');
    chart.destroy();
  }
});

test('a close-up gives up its old hit area on rotation and restores the same word and return', () => {
  const { size, pins, chart, star, S, ui, calls, sync } = scene();
  size(390,844,56);
  pins[3].click();
  one(ui, 'nc-row').click();
  Object.assign(star, { far:false, fzS:0 });
  const lay = { W:S.W, H:S.H, nar:true, wi:0, text:'水木', capY:208, groups:[],
    glyphs:[{k:3,ch:'水'},{k:4,ch:'木'}] };
  const held = star.wv = { wi:0, a:1, lay, cap:{h:98,w:200} };
  sync();
  assert.equal(chart.forked, held);
  Object.assign(S, { W:844, H:390 });
  sync();
  assert.equal(chart.forked, null);
  assert.equal(one(ui, 'nc-inlay').hidden, true);
  Object.assign(S, { W:390, H:844 });
  sync();
  assert.equal(chart.forked, held);
  star.wv = null;
  sync();
  one(ui, 'nc-prior').click();
  sync();
  assert.equal(one(ui, 'nc-prior').hidden, true);
  assert.equal(JSON.stringify(calls), '[["frame",3],"back"]');
  chart.destroy();
});

test('when eight full targets cannot fit, the chart still opens the right shelf', () => {
  const { size, ui, chart, S, sync, calls } = scene();
  size(390,844,56);
  Object.assign(S, { W:280, H:300, px:140, py:122, clear:[[70,134,136,44]] });
  sync();
  assert.equal(chart.ready, false);
  assert.equal(one(ui, 'nc-rose').hidden, true);
  assert.equal(one(ui, 'nc-chart').hidden, false);
  one(ui, 'nc-map').click();
  assert.equal(one(ui, 'nc-sheet').open, true);
  assert.equal(one(ui, 'nc-glyph').textContent, '水');
  assert.equal(calls.length, 0);
  chart.destroy();
});

function box(pin) {
  const [, x, y] = pin.style.transform.match(/translate3d\(([.\d]+)px,([.\d]+)px,0\)/);
  return [+x, +y, parseFloat(pin.style.width), parseFloat(pin.style.height)];
}
function letterCentre(pin,ja) {
  const [x,y,w,h] = box(pin);
  const lift = pin.dataset.named !== '1' ? 0 : (4+(ja ? 18*1.1 : 13*1.15))/2;
  return [x+w*.5, y+h*.5-lift, parseFloat(pin.style.fontSize)];
}

test('a real departing sign reaches its own region without jumping at either crossing', () => {
  for (const ja of [false,true]) {
    const { W, star, chart, calls, sync, size, pins } = scene(ja);
    W.nightAxis = () => .2;
    const ci = 3;
    const mark = { ci, x:172, y:474, size:28 };
    W.nightDeparture = () => mark;
    size(390,844,68,[[0,228,56,388],[132,696,170,44]]);
    const far = letterCentre(pins[ci],ja);
    star.fzS = .152;
    sync();
    assert.equal(chart.ready, false);
    star.fzS = .16;
    sync();
    assert.equal(chart.ready, true);
    const start = letterCentre(pins[ci],ja);
    assert.ok(Math.hypot(start[0]-mark.x,start[1]-mark.y)<.6, String(start));
    assert.equal(start[2],28);
    assert.ok(pins.every((p,i)=>p.hidden === (i!==ci)));
    W.nightDeparture = () => null;
    const path = [];
    for (const step of [.19,.26,.33,.44,.49999,.5]) {
      star.fzS = step; sync();
      path.push(letterCentre(pins[ci],ja));
    }
    assert.deepEqual(path.at(-1),far);
    assert.ok(Math.hypot(...path.at(-2).map((x,i) => x-far[i])) < 1);
    assert.ok(pins.every(p=>!p.hidden));
    for (const step of [.49999,.44,.33,.26,.19]) {
      star.fzS=step; sync();
      path.pop();
      assert.deepEqual(letterCentre(pins[ci],ja),path.at(-1));
    }
    star.fzS=.16; sync();
    assert.deepEqual(letterCentre(pins[ci],ja),start);
    assert.equal(calls.length,0);
    chart.destroy();
  }
});

test('departure geometry expires on resize, reduced motion, or a different origin', () => {
  const { W, star, chart, pins, size, S, sync, calls } = scene();
  W.nightAxis = () => .05;
  let mark = { ci:3, x:210, y:498, size:28 };
  W.nightDeparture = () => mark;
  star.fzS = .12; sync();
  star.fzS = .16; size(390,844,68);
  const old = letterCentre(pins[3],false);
  mark = null;
  size(844,390,68);
  size(390,844,68);
  assert.notDeepEqual(letterCentre(pins[3],false),old);
  mark = { ci:1, x:210, y:498, size:28 };
  star.fzS=.13; sync(); star.fzS=.16; sync();
  assert.notDeepEqual(letterCentre(pins[3],false),old);
  mark.ci=3;
  star.fzS=.13; sync();
  S.reduced=true; star.fzS=.16; sync();
  const still = letterCentre(pins[3],false);
  star.fzS=.5; sync();
  assert.deepEqual(letterCentre(pins[3],false),still);
  assert.equal(calls.length,0);
  chart.destroy();
});

function separate([x,y,w,h], [a,b,c,d]) {
  return x+w <= a || a+c <= x || y+h <= b || b+d <= y;
}

test('measured Kyoto control and rail leave all eight live buttons clear across orientations', () => {
  for (const ja of [false,true]) {
    const { size, pins, calls, chart } = scene(ja);
    for (const [w,h,f] of [[320,568,56],[390,844,56],[568,320,56],[667,375,56],
      [844,390,56],[932,430,90],[1280,844,56],[390,844,90]]) {
      const rail = [0, h*.25, 56, h*.5];
      const width = ja ? 154 : 130;
      const button = [w-74-width, h-f-(w<=820 ? 66 : 14)-44, width, 44];
      size(w,h,f,[rail]);
      for (const a of [0, .9, Math.PI, -1.2]) {
        size(w,h,f,[rail,button],a);
        const boxes = pins.map(box);
        assert.equal(boxes.length, 8);
        for (const [i,r] of boxes.entries()) {
          const where = w+'×'+h+' pin '+i+' at '+r.join();
          assert.ok(r[2]>=44 && r[3]>=44 && r[1]>=0 && r[1]+r[3]<=h-f, where);
          assert.ok(separate(r,button) && separate(r,rail), where);
          for (const other of boxes.slice(0,i)) assert.ok(separate(r,other), where);
        }
      }
    }
    assert.equal(calls.length, 0);
    chart.destroy();
  }
});

const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const drift = source('drift-layer.css');
const ink = drift.slice(drift.indexOf("/* The sky's edge."), drift.indexOf('#drift-layer #grain { opacity: calc'));
test('sky controls keep their own hit areas, keyboard indication and system colours', () => {
  assert.ok(ink.length > 0);
  for (const line of ink.split('\n')) {
    if (!/^[ ]*html/.test(line)) continue;
    assert.match(line, /\[data-bunki-sky="1"\]:not\(\[data-bunki-street\]\).*body\[data-view="drift"\]/);
  }
  assert.match(ink, /#ginga-theme-seal\.ginga-seal \{[^}]*width: 44px; height: 44px;[^}]*background: transparent/);
  assert.match(ink, /#ginga-theme-seal\.ginga-seal::after \{ content: none/);
  assert.match(ink, /#lvl\[role="slider"\] \{\s*width: 56px/);
  assert.match(ink, /\.lvlab:is\(:first-child, :last-child\):not\(\.ui-bi \*\) \{\s*font-size: max\(var\(--type-lead, 18px\)/);
  assert.match(ink, /:focus-visible \{ outline: 2px solid/);
  assert.match(ink, /@media \(forced-colors: active\)[\s\S]*#lvlHandle \{ background: Highlight/);
  assert.doesNotMatch(ink, /var\(--red|pointer-events: none|!important/);
});

function luminance(hex) {
  const c = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255);
  return c.reduce((y,v,i) => y + [.2126,.7152,.0722][i] *
    (v <= .04045 ? v / 12.92 : ((v+.055)/1.055) ** 2.4), 0);
}
function contrast(a,b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}

test('rail and chooser pigments contrast against the eleven sky top colours and paper', () => {
  const palettes = [...ink.matchAll(/--rail-silver: (#[\da-f]+);\s*--rail-pearl: (#[\da-f]+);\s*--rail-deep: (#[\da-f]+);\s*--rail-rim: (#[\da-f]+);/gi)];
  assert.equal(palettes.length, 2);
  const tops = [...source('sky/star6/sky.js').matchAll(/(\w+): \{ c: \['(#[\da-f]{6})'/gi)];
  assert.ok(tops.length >= 11);
  for (const [,name,colour] of [...tops, ['', 'paper', palettes[1][3]]]) {
    const [,silver,pearl,,rim] = palettes[Number(name === 'paper')];
    assert.ok(contrast(silver, colour) >= 4.5, name + ' label');
    assert.ok(contrast(pearl, colour) >= 4.5, name + ' thumb');
    assert.ok(contrast(rim, colour) >= 3, name + ' track');
  }
});
