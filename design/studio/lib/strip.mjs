// The three plans of a page, drawn small and side by side with the real pictures and blocks for type, before any CSS.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WALL } from './wall.mjs';
import { HOME } from './store.mjs';

const dark = (hex) => [1, 3, 5].reduce((n, i) => n + Number.parseInt(hex.slice(i, i + 2), 16), 0) < 330;
const esc = (s) => String(s).replace(/[&<>"]/gu, (c) => `&#${c.codePointAt(0)};`);
const data = (path) => `data:image/${path.endsWith('webp') ? 'webp' : 'jpeg'};base64,${readFileSync(path).toString('base64')}`;

/** A small picture of a work: the one on the wall, or the file fetched for this card. */
const small = (card, id) => [join(WALL, `${id}.webp`), join(card.dir, 'raw', `${id}.jpg`)].find((p) => existsSync(p));

export async function strips(browser, card) {
  const out = join(card.dir, 'build');
  mkdirSync(out, { recursive: true });
  const missing = new Set();
  const k = 0.62; // 390u drawn 242 px wide: large enough to see a crop, too small to polish one
  const section = (x) => {
    const ink = dark(x.ground) ? '#f0ead9' : '#17181a';
    const path = x.work && small(card, x.work);
    if (x.work && !path) missing.add(x.work);
    const [bx = 0, by = 0, bw = 1, bh = 1] = x.box ?? [];
    const picture = path
      ? `<div style="position:absolute;inset:0;overflow:hidden"><img src="${data(path)}" style="position:absolute;width:${100 / bw}%;left:${(-100 * bx) / bw}%;top:${(-by / bh) * 100}%"></div>`
      : x.work ? `<div style="position:absolute;inset:0;background:repeating-linear-gradient(45deg,#8886 0 6px,transparent 6px 14px)"></div>` : '';
    const size = Math.min(x.size, 330) * k;
    const type = ['giant', 'picture-and-type', 'column', 'old-writing', 'quiet'].includes(x.kind)
      ? `<div lang="ja" style="position:absolute;${x.left === undefined ? 'right:14px' : `left:${x.left * k}px`};top:${(x.top ?? 30) * k}px;font:800 ${size}px/1.04 G;${x.across ? '' : 'writing-mode:vertical-rl;'}max-height:${x.height * k - 10}px;color:${x.ink ?? ink}">${esc(x.lead)}</div>` : '';
    const bars = Array.from({ length: x.lines ?? 0 }, (_, i) => `<i style="display:block;height:4px;margin-top:6px;width:${i % 3 === 2 ? 50 : 82}px;background:${ink}"></i>`).join('');
    return `<div style="position:relative;height:${x.height * k}px;background:${x.ground};overflow:hidden">${picture}${type}<div style="position:absolute;left:12px;bottom:12px;opacity:.75">${bars}</div></div>`;
  };
  const column = (strip, i) =>
    `<div style="width:270px"><p><b>${i + 1}${strip.chosen ? ' chosen' : ''}</b> ${esc(strip.name ?? '')}</p><div style="display:grid;grid-template-columns:242px 16px;gap:0 8px"><div>${(strip.sections ?? []).map(section).join('')}</div><div>${(strip.sections ?? [])
      .map((x) => `<div style="height:${x.height * k}px;border-top:1px solid #000"><i style="display:block;width:14px;height:${x.strength * 20}%;background:#a81503"></i></div>`).join('')}</div></div></div>`;
  const page = await browser.newPage({ viewport: { width: 300 * Math.max(1, card.strips.length) + 20, height: 900 } });
  await page.setContent(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${readFileSync(join(HOME, 'fonts/shippori-crisp-800.woff2')).toString('base64')})}p{font:15px/1.2 sans-serif;height:36px;margin:0 0 6px;overflow:hidden}</style><body style="margin:14px;background:#ddd;display:flex;gap:28px;align-items:flex-start">${card.strips.map(column).join('')}`);
  await page.evaluate(() => globalThis.document.fonts.ready);
  await page.waitForTimeout(200);
  const to = join(out, 'strips.jpg');
  await page.screenshot({ path: to, type: 'jpeg', quality: 88, fullPage: true });
  await page.close();
  return { to, missing: [...missing] };
}

/** Twelve ways to crop one work, some off its edges, so the first framing isn't the only one anybody looked at. */
export async function crops(browser, card, id, shape = 390 / 640) {
  const path = [join(card.dir, 'raw', `${id}.jpg`), join(WALL, `${id}.webp`)].find((p) => existsSync(p));
  if (!path) return null;
  const page = await browser.newPage({ viewport: { width: 1240, height: 900 } });
  await page.setContent(`<img src="${data(path)}">`);
  await page.waitForFunction(() => globalThis.document.images[0].complete);
  const [w, h] = await page.evaluate(() => [globalThis.document.images[0].naturalWidth, globalThis.document.images[0].naturalHeight]);
  const fit = (part) => {
    const cw = Math.min(w, h * shape) * part;
    return [cw, cw / shape];
  };
  const list = [];
  const add = (part, fx, fy, name) => {
    const [cw, ch] = fit(part);
    list.push({ name, box: [(w - cw) * fx, (h - ch) * fy, cw, ch].map(Math.round) });
  };
  add(1, 0.5, 0.5, 'whole height or width');
  for (const [fx, fy, name] of [[0, 0.5, 'left edge'], [1, 0.5, 'right edge'], [0.5, 0, 'top edge'], [0.5, 1, 'bottom edge']]) add(0.62, fx, fy, name);
  for (const [fx, fy, name] of [[0.33, 0.33, 'upper left'], [0.67, 0.33, 'upper right'], [0.33, 0.67, 'lower left'], [0.67, 0.67, 'lower right']]) add(0.42, fx, fy, name);
  for (const [fx, fy, name] of [[0.5, 0.5, 'close, middle'], [0.15, 0.85, 'close, low left'], [0.85, 0.15, 'close, high right']]) add(0.24, fx, fy, name);
  const cw = 190;
  await page.setContent(`<body style="margin:12px;background:#777;color:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(6,${cw}px);gap:12px">${list
    .map((c, i) => `<div><div style="position:relative;overflow:hidden;width:${cw}px;height:${cw / shape}px"><img src="${data(path)}" style="position:absolute;width:${(w * cw) / c.box[2]}px;left:${(-c.box[0] * cw) / c.box[2]}px;top:${(-c.box[1] * cw) / c.box[2]}px"></div>${i + 1} ${c.name}<br>${c.box.join(',')}</div>`).join('')}`);
  await page.waitForTimeout(200);
  mkdirSync(join(card.dir, 'raw'), { recursive: true });
  const to = join(card.dir, 'raw', `${id}-crops.jpg`);
  await page.screenshot({ path: to, type: 'jpeg', quality: 86, fullPage: true });
  await page.close();
  return { to, w, h, list, fromWall: path.endsWith('.webp') };
}
