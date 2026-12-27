/* global Image, document */
// The openings that were tried: at least three that really differ, on one sheet beside the approved page's first screen.
import { mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { dataUrl } from './cut.mjs';
import { HOME } from './store.mjs';
import { sha } from './record.mjs';

/** The whole approved page in one tall picture. Its first screen is the top of it. */
export const APPROVED = join(HOME, 'cards/水面/stills/whole.webp');
const LEAST = 2.5; // of 255, averaged over a small copy. The same picture saved again or resized differs by under 1.

/** Says which pictures are the same one twice, or draws the sheet. */
export async function openings(browser, card, paths, chosen) {
  const list = paths.map((path) => ({ path, name: basename(path), sha: sha(readFileSync(path)), src: dataUrl(path) }));
  const page = await browser.newPage({ viewport: { width: 316 * (list.length + 1) + 16, height: 740 } });
  const small = await page.evaluate(
    (all) =>
      Promise.all(
        all.map(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const half = document.createElement('canvas');
          [half.width, half.height] = [195, 422];
          half.getContext('2d').drawImage(img, 0, 0, 195, 422);
          const cv = document.createElement('canvas');
          [cv.width, cv.height] = [39, 84];
          const g = cv.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(half, 0, 0, 39, 84);
          return [...g.getImageData(0, 0, 39, 84).data];
        }),
      ),
    list.map((o) => o.src),
  );
  const same = [];
  for (const [i, a] of small.entries())
    for (const [j, b] of small.entries())
      if (i < j && (list[i].sha === list[j].sha || a.reduce((n, v, k) => n + Math.abs(v - b[k]), 0) / (a.length * 0.75) < LEAST)) same.push([i + 1, j + 1]);
  if (!same.length) {
    const screen = (src, name, line = '#777') => `<figure><div style="outline:6px solid ${line}"><img src="${src}"></div><figcaption>${name}</figcaption></figure>`;
    await page.setContent(`<style>body{margin:16px;background:#777;color:#fff;font:18px sans-serif;display:flex;gap:16px}figure{margin:0}div{width:300px;height:649px;overflow:hidden}img{width:300px;display:block}figcaption{margin-top:10px}</style>${screen(dataUrl(APPROVED), 'the approved page')}${list.map((o, i) => screen(o.src, `${i + 1}${i + 1 === chosen ? ', chosen' : ''}`, i + 1 === chosen ? '#fff' : '#777')).join('')}`);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    mkdirSync(join(card.dir, 'stills'), { recursive: true });
    await page.screenshot({ path: join(card.dir, 'stills/openings.jpg'), type: 'jpeg', quality: 80 });
  }
  await page.close();
  return { same, to: join(card.dir, 'stills/openings.jpg'), pictures: list.map(({ name, sha: hash }) => ({ name, sha: hash })) };
}
