/* global Image, document */
// Is this card too like one we have? Compares what the page looks like and what it does, against every other card.
import { openCard } from './browser.mjs';

/** The first three screens as an 8 by 36 field of colour, in a space where distance matches the eye. */
export async function look(browser, path) {
  const { page } = await openCard(browser, path, { scale: 1 });
  const shot = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width: 390, height: 844 * 3 }, type: 'png' }).catch(() => page.screenshot({ fullPage: true, type: 'png' }));
  const field = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = 8;
    cv.height = 36;
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    const step = document.createElement('canvas');
    step.width = 64;
    step.height = 288;
    const s = step.getContext('2d');
    s.imageSmoothingQuality = 'high';
    s.drawImage(img, 0, 0, 64, 288);
    g.drawImage(step, 0, 0, 8, 36);
    const d = g.getImageData(0, 0, 8, 36).data;
    const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const out = [];
    for (let i = 0; i < d.length; i += 4) {
      const [r, gr, b] = [lin(d[i]), lin(d[i + 1]), lin(d[i + 2])];
      const l = Math.cbrt(0.4122 * r + 0.5363 * gr + 0.0815 * b);
      const m = Math.cbrt(0.2119 * r + 0.6807 * gr + 0.1074 * b);
      const t = Math.cbrt(0.0883 * r + 0.2817 * gr + 0.63 * b);
      out.push(0.2105 * l + 0.7936 * m - 0.0041 * t, 1.978 * l - 2.4286 * m + 0.4506 * t, 0.0259 * l + 0.7828 * m - 0.8087 * t);
    }
    return out.map((v) => Math.round(v * 1000) / 1000);
  }, `data:image/png;base64,${shot.toString('base64')}`);
  await page.close();
  return field;
}

export const lookDistance = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 3) sum += Math.hypot(a[i] - b[i], 2 * (a[i + 1] - b[i + 1]), 2 * (a[i + 2] - b[i + 2]));
  return sum / (a.length / 3);
};

const overlap = (a = [], b = []) => {
  const shared = a.filter((x) => b.includes(x));
  return { shared, share: a.length || b.length ? shared.length / new Set([...a, ...b]).size : 0 };
};

export function doing(a, b) {
  const moves = overlap(a.moves, b.moves);
  const works = overlap(a.works, b.works);
  const grounds = overlap(a.grounds, b.grounds);
  return { moves: moves.shared, works: works.shared, grounds: grounds.shared, score: 0.5 * moves.share + 0.3 * works.share + 0.2 * grounds.share };
}
