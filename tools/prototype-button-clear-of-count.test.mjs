/** The prototype's 試 button stood on the study card's count ("1/15" read "試5"), at 390 and at 1728 px (owed-2
 * repair 1, 2026-11-10): where the report bug stands at the top, place() set the button directly left of it. It now
 * steps left past an element of the app that has its own text there, or is a control. The actual placement code is
 * lifted from the prototype layer and run in a silent page with its own stylesheet, over the study card's top bar as it
 * stands in the app at both widths (geometry measured on the screen): the card's front, and its back, where the
 * card's text has scrolled up under the opaque bar. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { openCorridorSourcePage } from './corridor-source-page.mjs';

const source = corridorDeclarations(
  'prototype-layer.mjs',
  ['fixedChrome', 'appUnder', 'place'],
  ['appUnder'],
);
// bug: the report bug's left edge as measured (390: 342; 1728: 1152); the count stands 4 px left of it
const scene = ({ bug, back }) => `(() => {
  document.body.innerHTML = \`
    <header class="bar" style="position: fixed; top: 0; left: 0; right: 0; height: 44px; background: #1b2638; z-index: 5">
      <button id="back" style="position: absolute; left: 8px; top: 0; width: 44px; height: 44px">‹</button>
      <div class="progress" style="position: absolute; left: 64px; top: 21px; height: 2px; width: ${bug - 100}px; background: #aaa"></div>
      <span class="kp-count" style="position: absolute; left: ${bug - 32}px; top: 13px; width: 28px; text-align: right; font: 15px/19px sans-serif; color: #eee">1/15</span>
    </header>
    ${back ? `<p class="card-text" style="position: absolute; top: 16px; left: ${bug - 120}px; margin: 0; font: 22px/30px serif; z-index: 1">何を聞いても答えてくれ</p>` : ''}
    <div id="bunki-reports-root"><button class="br-rail" style="position: fixed; top: 0; left: ${bug}px; width: 44px; height: 44px; z-index: 6">虫</button></div>
    <div id="bunki-prototype-root"><div class="pl-rail"><button class="pl-open" id="prototype-open">試</button></div></div>\`;
  const root = document.getElementById('bunki-prototype-root');
  const rail = root.querySelector('.pl-rail');
  const opener = root.querySelector('.pl-open');
  ${source}
  place();
  const pl = opener.getBoundingClientRect();
  const count = document.querySelector('.kp-count');
  const range = document.createRange();
  range.selectNodeContents(count.firstChild);
  const text = range.getBoundingClientRect();
  const meets = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
  // what of the app is under the button's face: any control at all
  const controls = [];
  for (const fy of [0.2, 0.5, 0.8]) for (const fx of [0.2, 0.5, 0.8]) {
    for (const n of document.elementsFromPoint(pl.left + pl.width * fx, pl.top + pl.height * fy)) {
      if (root.contains(n)) continue;
      const control = n.closest('button, a[href], [role="button"], input, select, textarea, summary');
      if (control) controls.push(control.id || control.className);
    }
  }
  return { width: innerWidth, pl: { left: pl.left, right: pl.right, top: pl.top }, countText: meets(pl, text), controls: [...new Set(controls)] };
})()`;

for (const { width, height, bug } of [
  { width: 390, height: 844, bug: 342 },
  { width: 1728, height: 1050, bug: 1152 },
]) {
  describe(`the 試 button over the study card's top bar at ${width} px`, () => {
    let host;
    beforeAll(async () => {
      host = await openCorridorSourcePage({
        stylesheets: ['prototype-layer.css'],
        viewport: { width, height },
      });
    }, 60000);
    afterAll(async () => {
      await host?.close();
    });
    for (const back of [false, true]) {
      test(`card ${back ? 'back' : 'front'}: 試 is clear of the count's text and covers no control`, async () => {
        const seen = await host.page.evaluate(scene({ bug, back }));
        expect(seen.width).toBe(width);
        expect(seen.countText).toBe(false);
        expect(seen.controls).toEqual([]);
        // it still stands at the top, beside the bar, on the screen
        expect(seen.pl.top).toBe(0);
        expect(seen.pl.left).toBeGreaterThan(0);
        expect(seen.pl.right).toBeLessThanOrEqual(bug);
      }, 60000);
    }
  });
}

// The writing room's palette open at 390 px (2026-11-22, the lean sweep on GitHub: 試 stood on the 殻 stone and its
// first-open note's OK on 金): the stones fill the top beside the report bug, so every step left lands on another stone.
// 試 then stands at the foot and covers no stone. Geometry from the sweep's screenshot of the open palette.
const stones = (top, xs, names) =>
  xs
    .map(
      (x, i) =>
        `<button class="world-stone" style="position: fixed; top: ${top}px; left: ${x}px; width: 44px; height: 44px">${names[i]}</button>`,
    )
    .join('');
const palette = `(() => {
  document.body.innerHTML = \`
    <div class="world-picker" style="position: fixed; top: 62px; left: 25px; width: 355px; height: 213px; background: #fdf8ee; z-index: 7">
      ${stones(95, [45, 95, 145, 195, 245, 295], [...'墨朱柿藍赤板'])}
      ${stones(173, [45, 95, 145, 195, 245], [...'漆金殻浪雷'])}
    </div>
    <div id="bunki-reports-root"><button class="br-rail" style="position: fixed; top: 86px; left: 342px; width: 44px; height: 44px; z-index: 8">虫</button></div>
    <div id="bunki-prototype-root"><div class="pl-rail"><button class="pl-open" id="prototype-open">試</button></div></div>\`;
  const root = document.getElementById('bunki-prototype-root');
  const rail = root.querySelector('.pl-rail');
  const opener = root.querySelector('.pl-open');
  ${source}
  place();
  const pl = opener.getBoundingClientRect();
  const controls = [];
  for (const fy of [0.2, 0.5, 0.8]) for (const fx of [0.2, 0.5, 0.8]) {
    for (const n of document.elementsFromPoint(pl.left + pl.width * fx, pl.top + pl.height * fy)) {
      if (root.contains(n)) continue;
      const control = n.closest('button, a[href], [role="button"], input, select, textarea, summary');
      if (control) controls.push(control.textContent);
    }
  }
  return { at: rail.dataset.plAt || '', pl: { top: pl.top, bottom: pl.bottom }, height: innerHeight, controls: [...new Set(controls)] };
})()`;

describe('the 試 button beside an open chooser that fills the top (the writing room palette, 390 px)', () => {
  let host;
  beforeAll(async () => {
    host = await openCorridorSourcePage({
      stylesheets: ['prototype-layer.css'],
      viewport: { width: 390, height: 844 },
    });
  }, 60000);
  afterAll(async () => {
    await host?.close();
  });
  test('three steps left still land on stones, so 試 stands at the foot and covers no stone', async () => {
    const seen = await host.page.evaluate(palette);
    expect(seen.controls).toEqual([]);
    expect(seen.at).toBe('');
    expect(seen.pl.top).toBeGreaterThan(seen.height / 2);
    expect(seen.pl.bottom).toBeLessThanOrEqual(seen.height);
  }, 60000);
});

test('On phones the kanji and radical controls leave the right edge of every row free', async () => {
  const host = await openCorridorSourcePage({
    stylesheets: [
      'fonts.css',
      'corridor.css',
      'editorial.css',
      'rooms/words.css',
      'tighten.css',
      'depth.css',
      'maintenance/report-client.css',
      'prototype-layer.css',
    ],
  });
  try {
    for (const width of [320, 375, 390, 430, 599]) {
      await host.page.setViewportSize({ width, height: 844 });
      for (const radical of [false, true]) {
        const layout = await host.page.evaluate(`(() => {
          document.documentElement.dataset.prototype='everything-on';
          const radical=${radical};
          document.body.innerHTML='<section id="sheet" class="sheet '+(radical?'radical-page':'')+'">'+
            '<nav class="scale-thread" style="position:fixed;box-sizing:border-box;left:0;top:45px;width:100vw;margin:0">'+
            '<button data-scale-out>宙</button><button class="scale-bead">地</button><span class="scale-current" aria-current="step">土 つちへん</span></nav>'+
            (radical?'<button class="cat-cell">場</button>':'<div class="kj-hero">地</div>')+'</section>'+
            '<button id="bunki-look-seal" style="position:fixed;right:12px;width:44px;height:44px;top:'+(radical?0:51)+'px">金</button>'+
            '<div id="bunki-reports-root"><div class="br-rail"><button class="br-bug" id="bunki-report-bug"></button></div></div>'+
            '<div id="bunki-prototype-root"><div class="pl-rail"><button class="pl-open" id="prototype-open">試</button></div></div>';
          const nav=document.querySelector('#sheet > .scale-thread');
          const bounds=['#bunki-report-bug','#prototype-open','#bunki-look-seal'].map(s=>{
            const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];
          });
          return {end: nav.clientWidth, current:nav.querySelector('.scale-current').getBoundingClientRect().right,bounds};
        })()`);
        expect(layout.end).toBe(width - 148);
        expect(layout.current).toBeLessThanOrEqual(layout.end + 0.5);
        expect(layout.bounds).toEqual([
          [width - 146, 45, width - 102, 89],
          [width - 100, 45, width - 56, 89],
          [width - 56, 45, width - 12, 89],
        ]);
      }
    }
  } finally {
    await host.close();
  }
}, 60000);

test('the theme seal clears the Save button on the first frame after narrowing the reader', async () => {
  const host = await openCorridorSourcePage({
    viewport: { width: 1400, height: 900 },
    html: `<div id="app"><header class="chrome" style="position:fixed;inset:0 0 auto;height:46px">
      <button id="reader-take" style="position:absolute;right:max(8px, 50vw - 540px);width:120px;height:44px">Save 時間</button>
    </header></div>`,
  });
  try {
    const { page } = host;
    await page.evaluate(
      `Object.assign(document.body.dataset, { ready: '1', view: 'reader' }) && true`,
    );
    await page.addScriptTag({ url: '/look-seal.js' });
    await page.locator('#bunki-look-seal').waitFor({ state: 'visible' });
    // Let the initial app mount settle. Observe the first resized frame, before any polling fallback.
    await page.waitForTimeout(220);
    for (const width of [1024, 1400, 1024]) {
      await page.evaluate(`void (window.firstFrame = new Promise(resolve => {
        window.addEventListener('resize', () => requestAnimationFrame(() => {
          const save = document.getElementById('reader-take').getBoundingClientRect();
          const seal = document.getElementById('bunki-look-seal').getBoundingClientRect();
          resolve({
            width: innerWidth,
            target: document.elementFromPoint(save.x + save.width * .91, save.y + save.height / 2)?.id,
            clear: seal.x >= save.right || seal.y >= save.bottom,
            below: seal.y >= save.bottom,
          });
        }), { once: true });
      }))`);
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate('window.firstFrame')).toEqual({
        width,
        target: 'reader-take',
        clear: true,
        below: width === 1024,
      });
    }
  } finally {
    await host.close();
  }
}, 60000);
