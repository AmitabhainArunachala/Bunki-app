/* global document, scrollTo, scrollY */
// The pictures a judge looks at: phone screens in order, a 3x zoom of each section, and the page shrunk to 120 px in grey.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openCard, pieces } from './browser.mjs';

export async function shots(browser, card, path, folder = 'build/shots') {
  const out = join(card.dir, folder);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const { page, errors } = await openCard(browser, path);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const files = [];
  const save = async (name, clip, target = page) => {
    await target.screenshot({ path: join(out, name), type: 'jpeg', quality: 86, clip, fullPage: true });
    files.push(name);
  };
  const step = 844;
  for (let y = 0, n = 1; y < height; y += step, n++)
    await save(`page-${String(n).padStart(2, '0')}.jpg`, { x: 0, y, width: 390, height: Math.min(step, height - y) });
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('.sc')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id, y: r.top + scrollY, h: r.height };
    }),
  );
  const zoom = await openCard(browser, path, { scale: 3, calm: true });
  for (const { id, y, h } of boxes)
    for (const [n, at] of (h > 640 ? [0.22, 0.7] : [0.45]).entries())
      await save(`zoom-${id || 'section'}${n ? '-lower' : ''}.jpg`, { x: 0, y: y + Math.min(Math.max(0, h * at - 150), Math.max(0, h - 300)), width: 390, height: Math.min(300, h) }, zoom.page);
  // Movement: each section as it comes into view and three seconds on, kept only if something changed.
  // A moving shader can be too slow to photograph without a graphics chip, so a frame that takes too long is given up.
  const live = await openCard(browser, path, { scale: 1, calm: false });
  const frame = () => live.page.screenshot({ type: 'jpeg', quality: 80, timeout: 5000 }).catch(() => null);
  for (const { id, y } of boxes) {
    await live.page.evaluate((top) => scrollTo(0, top), y);
    await live.page.waitForTimeout(250);
    const one = await frame();
    if (!one) break;
    await live.page.waitForTimeout(3000);
    const two = await frame();
    if (!two) break;
    if (one.equals(two)) continue;
    for (const [n, shot] of [one, two].entries()) {
      const name = `moving-${id || 'section'}-${n + 1}.jpg`;
      writeFileSync(join(out, name), shot);
      files.push(name);
    }
  }
  errors.push(...live.errors);
  await live.page.close().catch(() => {});
  const small = await browser.newPage({ viewport: { width: 120, height: 400 } });
  const { list } = await pieces(page, { type: 'jpeg', step: 844 });
  await small.setContent(`<body style="margin:0;filter:grayscale(1)">${list.map((p) => `<img style="width:120px;display:block" src="${p.src}">`).join('')}`);
  await small.waitForFunction(() => [...document.images].every((i) => i.complete));
  await small.screenshot({ path: join(out, 'grey-120.png'), fullPage: true });
  files.push('grey-120.png');
  await Promise.all([page.close(), zoom.page.close(), small.close()]);
  return { out, files, height, errors };
}
