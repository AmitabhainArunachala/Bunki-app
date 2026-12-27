/* global document, scrollTo, scrollY */
// The pictures a judge looks at: phone screens in order, a 3x zoom of each section, and the page shrunk to 120 px in grey.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openCard, pieces } from './browser.mjs';
import { typeTable } from './measure.mjs';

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
  // A card with no script and no animation in its looks can't move, so it isn't waited for.
  const source = (name) => (existsSync(join(card.dir, name)) ? readFileSync(join(card.dir, name), 'utf8') : '');
  const still = !source('card.js').trim() && !/@keyframes|animation|transition/u.test(source('card.css') + source('card.html'));
  const live = await openCard(browser, path, { scale: 1, calm: still });
  const frame = () => live.page.screenshot({ type: 'jpeg', quality: 80, timeout: 5000 }).catch(() => null);
  for (const { id, y } of still ? [] : boxes) {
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
  files.push(...(await judgeSheets(browser, out, files)));
  writeFileSync(join(out, 'judge/text.md'), `${await typeTable(browser, path)}\n`);
  files.push('judge/text.md');
  // For the maker alone: each screen upside down and in negative, where weight shows and words don't.
  const turned = await browser.newPage({ viewport: { width: 1600, height: 600 } });
  await turned.setContent(`<body style="margin:0;background:#777;display:flex;flex-wrap:wrap;gap:12px">${files.filter((f) => f.startsWith('page-')).map((f) => `<img style="width:300px;transform:rotate(180deg);filter:invert(1)" src="data:image/jpeg;base64,${readFileSync(join(out, f)).toString('base64')}">`).join('')}`);
  await turned.waitForFunction(() => [...document.images].every((i) => i.complete));
  await turned.screenshot({ path: join(out, 'turned.jpg'), type: 'jpeg', quality: 82, fullPage: true });
  await turned.close();
  files.push('turned.jpg');
  return { out, files, height, errors };
}

/** What a judge opens: the same pictures on five or six large sheets, so one look costs one turn. */
export async function judgeSheets(browser, folder, files) {
  mkdirSync(join(folder, 'judge'), { recursive: true });
  const named = (start) => files.filter((f) => f.startsWith(start));
  const sheets = [];
  const screens = named('page-');
  for (let i = 0; i < screens.length; i += 3) sheets.push({ list: screens.slice(i, i + 3), wide: 740 }); // a wider sheet would be shrunk before a judge sees it
  const near = named('zoom-').filter((f) => !f.endsWith('-lower.jpg'));
  for (let i = 0; i < near.length; i += 6) sheets.push({ list: near.slice(i, i + 6), wide: 740 });
  if (files.includes('grey-120.png')) sheets.push({ list: ['grey-120.png', ...named('moving-')], wide: 390 });
  const made = [];
  for (const [n, { list, wide }] of sheets.entries()) {
    const page = await browser.newPage({ viewport: { width: Math.max(1, Math.min(wide === 390 ? 5 : 3, list.length)) * (wide + 24) - 24, height: 600 } });
    const src = (f) => `data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${readFileSync(join(folder, f)).toString('base64')}`;
    await page.setContent(`<body style="margin:0;background:#777;display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start">${list.map((f) => `<img style="${f.startsWith('grey') ? 'width:120px' : `width:${wide}px`}" src="${src(f)}">`).join('')}`);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    const name = `judge/${n + 1}.jpg`;
    await page.screenshot({ path: join(folder, name), type: 'jpeg', quality: 88, fullPage: true });
    await page.close();
    made.push(name);
  }
  return made;
}
