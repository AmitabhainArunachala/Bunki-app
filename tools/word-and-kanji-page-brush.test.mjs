/* global document, getComputedStyle, window */
/** The written character on the kanji page and in the writing room (see word-and-kanji-page.test.mjs):
 *   1  the character at rest is one hand's work: no stroke breaks across, and the living brush's own texture is as it was;
 *   2  the writing room ends on that same character, in the same place and look, and writes again at a touch. */
import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { browser, onPage } from './word-and-kanji-page.mjs';

/** Runs in the page: how far the ink's darkness jumps, at worst, along any one stroke of the character at rest, as a
 * share of the way from bare paper to the fullest ink. Read across the stroke's whole width, on either side of each
 * point of its middle line, where no other stroke lies. `bare` first paints the living brush's own sprite as this page
 * showed it until 2026-12-16: the fault, kept as this reader's control. */
async function worstBreak({ char, bare }) {
  const { INK, player } = window.__BRUSH;
  const root = document.querySelector('#sheet .sp-root');
  const canvas = root.querySelector('canvas.sp-ink-canvas');
  const glyph = await player.resolveLbmGlyphSource(char);
  const strokes = glyph.animcjkGlyph
    ? INK.deriveStrokes(glyph.animcjkGlyph.strokes, glyph.animcjkGlyph.medians)
    : INK.strokesFromKanjiVG(glyph.paths);
  const size = canvas.width;
  const copy = document.createElement('canvas');
  copy.width = copy.height = size;
  const pen = copy.getContext('2d', { willReadFrequently: true });
  if (bare) {
    pen.fillStyle = '#f0e8d4';
    pen.fillRect(0, 0, size, size);
    strokes.forEach((stroke, i) => {
      const sprite = INK.buildSpriteCanvas(stroke, 7 + i * 977, size);
      const ink = sprite.getContext('2d');
      ink.globalCompositeOperation = 'source-in';
      ink.fillStyle = '#1f3766';
      ink.fillRect(0, 0, size, size);
      pen.globalAlpha = 0.94;
      pen.drawImage(sprite, 0, 0);
    });
  } else pen.drawImage(canvas, 0, 0);
  const px = pen.getImageData(0, 0, size, size).data;
  const light = (x, y) => {
    const i = (Math.round((y * size) / 1024) * size + Math.round((x * size) / 1024)) * 4;
    return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
  };
  const inside = pen.constructor.prototype.isPointInPath.bind(pen);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.lineWidth = 10;
  const shapes = strokes.map((stroke) => new window.Path2D(stroke.outline));
  const over = (own, x, y) =>
    shapes.some((s, i) => i !== own && (inside(s, x, y) || pen.isPointInStroke(s, x, y)));
  const STEP = 4;
  const runs = strokes.map((stroke, own) => {
    const run = [];
    for (let at = 0; at <= stroke.L; at += STEP) {
      const { p, dir } = INK.pointAt(stroke.medPts, stroke.cum, at / stroke.L);
      const seen = [];
      for (const side of [1, -1])
        for (let off = side === 1 ? 0 : 3; off < 120; off += 3) {
          const x = p[0] - dir[1] * off * side;
          const y = p[1] + dir[0] * off * side;
          if (!inside(shapes[own], x, y) || pen.isPointInStroke(shapes[own], x, y)) break;
          if (!over(own, x, y)) seen.push(light(x, y));
        }
      run.push(seen.length >= 5 ? seen.reduce((a, b) => a + b, 0) / seen.length : null);
    }
    return run;
  });
  const all = runs.flat().filter((v) => v !== null);
  const paper = light(40, 40);
  const full = all.reduce((a, b) => (Math.abs(b - paper) > Math.abs(a - paper) ? b : a), paper);
  let worst = { jump: 0 };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  runs.forEach((run, stroke) => {
    for (let i = 3; i < run.length - 3; i++) {
      const near = [run.slice(i - 3, i), run.slice(i + 1, i + 4)];
      if (near.flat().includes(null)) continue;
      const jump = Math.abs(mean(near[0]) - mean(near[1])) / Math.abs(full - paper);
      if (jump > worst.jump)
        worst = { jump: +jump.toFixed(3), stroke: stroke + 1, at: +(i / run.length).toFixed(2) };
    }
  });
  // and anywhere in a stroke: a flat patch the hairs never reached, beside full ink (squares of 12, set 24 apart)
  let patch = { step: 0 };
  shapes.forEach((shape, own) => {
    const cell = new Map();
    const at = (cx, cy) => {
      const key = cx * 100 + cy;
      if (!cell.has(key)) {
        const lit = [];
        for (let dx = 0; dx <= 12; dx += 3)
          for (let dy = 0; dy <= 12; dy += 3) {
            const x = cx * 12 + dx;
            const y = cy * 12 + dy;
            if (inside(shape, x, y) && !pen.isPointInStroke(shape, x, y) && !over(own, x, y))
              lit.push(light(x, y));
          }
        cell.set(key, lit.length === 25 ? mean(lit) : null);
      }
      return cell.get(key);
    };
    for (let cx = 0; cx < 83; cx++)
      for (let cy = 0; cy < 83; cy++) {
        if (at(cx, cy) === null) continue;
        for (const other of [at(cx + 2, cy), at(cx, cy + 2)]) {
          if (other === null) continue;
          const step = Math.abs(other - at(cx, cy)) / Math.abs(full - paper);
          if (step > patch.step)
            patch = { step: +step.toFixed(3), stroke: own + 1, at: [cx * 12, cy * 12] };
        }
      }
  });
  return {
    ...worst,
    patch,
    source: glyph.glyphSource,
    tier: root.dataset.tierActive,
    read: all.length,
    ink: +(Math.abs(mean(all) - paper) / Math.abs(full - paper)).toFixed(3),
  };
}

describe('the character at rest', () => {
  // Measured 2026-12-17: the repaired character 0.14 at most, the old one 0.34 at least.
  const BREAK = 0.2;
  // The corner of 匕 in 傾, left as bare body: 0.22 by day and 0.33 in gold; turned through: 0.13 and 0.23.
  const PATCH = { '': 0.17, yoru: 0.28 };
  for (const look of ['', 'yoru'])
    it.each(['運', '傾', '一', '鬱'])(
      `%s in the ${look || 'day'} look: no stroke breaks across`,
      async (char) => {
        await onPage({ kind: 'kanji', id: char, look }, async (page) => {
          await page.waitForSelector('#sheet .sp-root[data-tier-active="lbm-still"]');
          // a string, so that the test runner leaves the page's own import alone
          await page.evaluate(
            `Promise.all([import('/corridor-ink.js'), import('/modules/stroke-player.mjs')]).then(
              ([INK, player]) => { window.__BRUSH = { INK, player }; })`,
          );
          const found = await page.evaluate(worstBreak, { char, bare: false });
          const control = await page.evaluate(worstBreak, { char, bare: true });
          expect(control.jump).toBeGreaterThan(BREAK);
          expect(found.read).toBeGreaterThan(40);
          expect(found.jump).toBeLessThan(BREAK);
          expect(found.patch.step).toBeLessThan(PATCH[look]);
        });
      },
      60000,
    );

  it("leaves the living brush's texture as it was, call for call", async () => {
    const INK = await import('../prototypes/corridor/corridor-ink.js');
    const strokes = INK.strokesFromKanjiVG([
      'M10 50C40 46 70 46 99 50',
      'M20 12C30 20 34 28 35 36',
      'M50 10L50 99C50 99 48 90 40 84',
    ]);
    const calls = (...args) => {
      const said = [];
      const pen = new Proxy(
        {},
        {
          get:
            (_, name) =>
            (...a) => {
              said.push([name, ...a.map((v) => v?.outline ?? v)]);
            },
          set: (_, name, v) => said.push([`${String(name)}=`, v]) > 0,
        },
      );
      const before = [globalThis.document, globalThis.Path2D];
      globalThis.document = { createElement: () => ({ getContext: () => pen }) };
      globalThis.Path2D = class {
        constructor(outline) {
          this.outline = outline;
        }
      };
      try {
        INK.buildSpriteCanvas(...args);
      } finally {
        [globalThis.document, globalThis.Path2D] = before;
      }
      return createHash('sha256').update(JSON.stringify(said)).digest('hex').slice(0, 16);
    };
    expect([
      calls(strokes[0], 7, 1024),
      calls(strokes[1], 984, 1024),
      calls(strokes[2], 1961, 800),
      calls(strokes[0], 123456789, 800),
    ]).toEqual(['29562756d2fed784', '590490063ba70a75', 'c8004b39c3d68b48', '6b4de29b3028fe65']);
    expect(calls(strokes[0], 7, 1024, { still: true })).not.toBe('29562756d2fed784');
  });
});

describe('the writing ends in the character at rest', () => {
  /** A player on the open page with the real still painter and a brush the test drives: `finish` is the engine's own
   * last word. */
  const mount = (page) =>
    page.evaluate(
      `(async () => {
        const [INK, player] = await Promise.all([
          import('/corridor-ink.js'), import('/modules/stroke-player.mjs')]);
        const box = document.createElement('div');
        box.id = 'settle-box';
        box.style.cssText = 'position:fixed;left:0;top:0;width:300px;z-index:99999';
        document.body.append(box);
        const brush = {
          ...INK,
          paintStillFor: (...args) => {
            if (window.__noStill) throw new Error('no still');
            INK.paintStillFor(...args);
          },
          startInk: async (canvas, spec) => {
            const write = () => spec.onPhase('writing');
            window.__finish = () => spec.onPhase('done');
            write();
            return { kind: 'test', setSpeed() {}, pause() {}, resume() {}, stop() {}, rewrite: write };
          },
        };
        window.__box = player.mountStrokePlayer(box, { char: '運', tier: 'lbm', inkModule: brush });
        await window.__box.ready;
        window.__box.play();
      })()`,
    );
  const ready = (page) =>
    page.waitForFunction(
      () => document.querySelector('#settle-box .sp-root')?.dataset.tierActive === 'lbm',
    );
  const finish = (page) => page.evaluate(() => window.__finish());
  const stands = (page) =>
    page.evaluate(() => {
      const rect = (n) => {
        const { x, y, width, height } = n.getBoundingClientRect();
        return [x, y, width, height].map(Math.round).join(' ');
      };
      const stills = [...document.querySelectorAll('#settle-box .sp-ink-settled')];
      const ink = [...document.querySelectorAll('#settle-box .sp-ink-canvas')];
      return {
        stills: stills.length,
        ink: ink.length,
        samePlace: stills.length === 1 && ink.length === 1 && rect(stills[0]) === rect(ink[0]),
        above: !!stills[0] && stills[0].previousElementSibling === ink[0],
        opacity: stills[0] ? Number(getComputedStyle(stills[0]).opacity) : null,
        tier: document.querySelector('#settle-box .sp-root').dataset.tierActive,
      };
    });
  const withBrush = (use) =>
    onPage({ kind: 'kanji', id: '傾' }, async (page) => {
      await mount(page);
      await ready(page);
      await use(page);
    });

  it(
    'comes up over the last frame, in its place and size, and keeps both when the box changes',
    () =>
      withBrush(async (page) => {
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1 });
        await finish(page);
        const early = await stands(page);
        expect(early).toMatchObject({ stills: 1, ink: 1, samePlace: true, above: true });
        expect(early.opacity).toBeLessThan(0.9);
        await page.waitForTimeout(750);
        expect((await stands(page)).opacity).toBe(1);
        await page.evaluate(() => {
          document.getElementById('settle-box').style.width = '190px';
        });
        expect(await stands(page)).toMatchObject({ stills: 1, samePlace: true });
      }),
    60000,
  );

  it(
    'is gone the moment the brush writes again, and one stands after two quick plays',
    () =>
      withBrush(async (page) => {
        await finish(page);
        await page.evaluate(() => window.__box.replay());
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1 });
        await finish(page);
        await page.evaluate(() => {
          window.__box.play();
          window.__box.play();
        });
        expect((await stands(page)).stills).toBe(0);
        await finish(page);
        await finish(page);
        expect(await stands(page)).toMatchObject({ stills: 1, ink: 1, samePlace: true });
      }),
    60000,
  );

  it(
    'leaves with a step, with another kanji, and with Reduce Motion',
    () =>
      withBrush(async (page) => {
        await finish(page);
        await page.evaluate(() => window.__box.stepPrev());
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 0, tier: 'svg' });
        await page.evaluate(() => window.__box.setKanji('傾', true));
        await ready(page);
        await finish(page);
        expect((await stands(page)).stills).toBe(1);
        await page.evaluate(() => window.__box.setKanji('一', true));
        await ready(page);
        expect((await stands(page)).stills).toBe(0);
        await finish(page);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForFunction(
          () => document.querySelector('#settle-box .sp-root').dataset.tierActive === 'lbm-still',
        );
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1 });
      }),
    60000,
  );

  it(
    'leaves the last frame standing, and throws nothing, when the still cannot be painted',
    () =>
      withBrush(async (page) => {
        await page.evaluate(() => {
          window.__noStill = true;
        });
        await finish(page);
        expect(await stands(page)).toMatchObject({ stills: 0, ink: 1, tier: 'lbm' });
      }),
    60000,
  );

  /** Runs in the page: the plate on top, read at a bare corner and at its fullest ink. */
  const plate = () => {
    const top = [...document.querySelectorAll('#sheet .sp-stage canvas')].at(-1);
    const copy = document.createElement('canvas');
    copy.width = copy.height = 200;
    const pen = copy.getContext('2d');
    pen.drawImage(top, 0, 0, 200, 200);
    const px = pen.getImageData(0, 0, 200, 200).data;
    const light = [];
    for (let i = 0; i < px.length; i += 4)
      light.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
    const ground = light[200 * 8 + 8];
    return {
      ground: ground > 128 ? 'light' : 'dark',
      ink: light.some((v) => Math.abs(v - ground) > 90),
      stills: document.querySelectorAll('#sheet .sp-ink-settled').length,
      tier: document.querySelector('#sheet .sp-root').dataset.tierActive,
    };
  };
  const wear = async (page, seal) => {
    await page.locator('#bunki-look-seal').click();
    await page.locator('.world-stone', { hasText: seal }).click();
  };

  it(
    'takes the ink and the ground of another look, at rest and after the writing',
    () =>
      onPage({ kind: 'kanji', id: '傾' }, async (page) => {
        const rest = () =>
          page.waitForSelector(
            '#sheet .sp-root[data-tier-active="lbm-still"] canvas.sp-ink-canvas',
          );
        await rest();
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'light', ink: true });
        await wear(page, '金');
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'yoru');
        await rest();
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'dark', ink: true });
        await page.locator('#sheet [data-sp-act="speed"]').click();
        await page.locator('#sheet [data-sp-act="replay"]').click();
        // the replay is paced by the processor: a loaded runner took over 45 s (16× slowed, 48 s)
        await page.waitForSelector('#sheet .sp-ink-settled', { timeout: 120000 });
        await page.waitForTimeout(700);
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'dark', ink: true, stills: 1 });
        await wear(page, '藍');
        await page.waitForFunction(() => !document.documentElement.dataset.theme);
        await rest();
        expect(await page.evaluate(plate)).toMatchObject({ ground: 'light', ink: true, stills: 0 });
      }),
    180000,
  );
});

describe('the writing room ends in the character at rest', () => {
  const inRoom = ({ width, height, look = '', reduced = false }, use) =>
    onPage({ kind: 'kanji', id: '運', width, height, look }, async (page) => {
      if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => window.localStorage.setItem('kairo-stroke-speed-v1', '2.2'));
      await page.locator('#strokes-door').click();
      await page.waitForSelector(`#stroke-page[data-living="${reduced ? 'still' : 'on'}"]`);
      await use(page);
    });
  const written = (page) =>
    page.waitForFunction(
      () =>
        document.querySelectorAll('.stroke-nums-lift .stroke-guide path:not(.is-written)')
          .length === 0,
      null,
      { timeout: 45000 },
    );
  const stands = (page) =>
    page.evaluate(() => {
      const rect = (n) => {
        const { x, y, width, height } = n.getBoundingClientRect();
        return [x, y, width, height].map(Math.round).join(' ');
      };
      const [ink, ...over] = document.querySelectorAll('#stroke-page .stroke-stage canvas');
      return {
        over: over.length,
        samePlace: over.length === 1 && rect(over[0]) === rect(ink),
        opacity: over[0] ? Number(getComputedStyle(over[0]).opacity) : null,
      };
    });
  /** The stage as it is seen, with the still and with the brush's last frame bare: how much of the finished character lies
   * inside the wet ink (which spreads past the outline, so never the other way round), how far the paper beside them
   * differs, and how far the ink. */
  const jump = async (page) => {
    const clip = await page.locator('#stroke-page .stroke-stage').boundingBox();
    const seen = async (visibility) => {
      await page.evaluate((v) => {
        const still = document.querySelectorAll('#stroke-page .stroke-stage canvas')[1];
        if (still) still.style.visibility = v;
      }, visibility);
      return (await page.screenshot({ clip })).toString('base64');
    };
    const pair = [await seen('hidden'), await seen('visible')];
    const lab = await browser.newPage();
    try {
      return await lab.evaluate(async (pair) => {
        const light = async (png) => {
          const img = new window.Image();
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          const copy = document.createElement('canvas');
          copy.width = copy.height = 300;
          const pen = copy.getContext('2d');
          pen.drawImage(img, 0, 0, 300, 300);
          const px = pen.getImageData(0, 0, 300, 300).data;
          return Array.from(
            { length: 90000 },
            (_, i) => 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2],
          );
        };
        const [brush, still] = [await light(pair[0]), await light(pair[1])];
        const paper = brush.slice(300 * 6 + 30, 300 * 6 + 60).reduce((a, b) => a + b) / 30;
        let both = 0,
          rest = 0,
          off = 0,
          bare = 0;
        const depth = [0, 0];
        for (let i = 0; i < 90000; i++) {
          const a = Math.abs(brush[i] - paper) > 50,
            b = Math.abs(still[i] - paper) > 50;
          if (b) rest += 1;
          if (!a && !b) {
            bare += 1;
            off += Math.abs(brush[i] - still[i]);
          }
          if (a && b) {
            both += 1;
            depth[0] += Math.abs(brush[i] - paper);
            depth[1] += Math.abs(still[i] - paper);
          }
        }
        return {
          ground: paper > 128 ? 'light' : 'dark',
          ink: both / 90000,
          inside: both / rest,
          paperOff: off / bare,
          depthOff: Math.abs(depth[0] - depth[1]) / both,
        };
      }, pair);
    } finally {
      await lab.close();
    }
  };

  for (const [width, height] of [
    [1728, 1080],
    [390, 844],
  ])
    for (const look of ['', 'yoru'])
      it(
        `at ${width} in the ${look || 'day'} look: over the last frame, with no jump`,
        () =>
          inRoom({ width, height, look }, async (page) => {
            expect((await stands(page)).over).toBe(0);
            await written(page);
            await page.waitForSelector('#stroke-page .sp-ink-settled');
            await page.waitForTimeout(750);
            expect(await stands(page)).toEqual({ over: 1, samePlace: true, opacity: 1 });
            const seen = await jump(page);
            expect(seen.ground).toBe(look ? 'dark' : 'light');
            expect(seen.ink).toBeGreaterThan(0.03);
            expect(seen.inside).toBeGreaterThan(0.97);
            // The dark paper's light fibres come out a little differently in the brush's GPU frame and the still's 2D
            // paint: 1.2 to 1.6 on an idle Mac, 2.1 to 2.4 on a busy one and on the Linux runner. Day paper: 1.0 to 1.3.
            expect(seen.paperOff).toBeLessThan(look ? 3 : 2);
            // The still has one tone; the gold the brush lays varies by 25 from one writing to the next.
            expect(seen.depthOff).toBeLessThan(45);
          }),
        90000,
      );

  it(
    'takes another look inside the room: written again in it, and at rest in it',
    () =>
      inRoom({ width: 390, height: 844 }, async (page) => {
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        await page.locator('#stroke-world-seal').click();
        await page.locator('.world-stone', { hasText: '金' }).click();
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'yoru');
        await page.waitForFunction(() => !document.querySelector('#stroke-page .sp-ink-settled'));
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        await page.waitForTimeout(750);
        expect(await stands(page)).toEqual({ over: 1, samePlace: true, opacity: 1 });
        const seen = await jump(page);
        expect(seen.ground).toBe('dark');
        expect(seen.inside).toBeGreaterThan(0.97);
        // dark paper: see the limit above
        expect(seen.paperOff).toBeLessThan(3);
      }),
    120000,
  );

  it(
    'writes again at a touch on the finished character, and ends on one again',
    () =>
      inRoom({ width: 390, height: 844 }, async (page) => {
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        await page.locator('#stroke-page .stroke-stage').click();
        expect((await stands(page)).over).toBe(0);
        expect(
          await page.locator('.stroke-nums-lift .stroke-guide path:not(.is-written)').count(),
        ).toBeGreaterThan(0);
        await page.waitForSelector('#stroke-page .sp-ink-settled', { timeout: 45000 });
        expect(await stands(page)).toMatchObject({ over: 1, samePlace: true });
      }),
    120000,
  );

  it(
    'shows the finished character at once, with no brush and no fade, under Reduce Motion',
    () =>
      inRoom({ width: 390, height: 844, reduced: true }, async (page) => {
        expect(await stands(page)).toEqual({ over: 0, samePlace: false, opacity: null });
        const seen = await jump(page);
        expect(seen).toMatchObject({ ground: 'light', inside: 1 });
        expect(seen.ink).toBeGreaterThan(0.03);
      }),
    60000,
  );
});
