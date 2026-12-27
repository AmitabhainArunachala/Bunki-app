/* global Image, NodeFilter, document, getComputedStyle, scrollY */
// What a machine can measure about craft on the finished page. For newer cards a miss fails the check, for older ones it is a note.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openCard, pieces } from './browser.mjs';

const ART = /\.(?:webp|jpe?g|png)$/iu;

export async function measureCraft(browser, card, path) {
  const bad = [];
  const note = [];
  const { page } = await openCard(browser, path, { scale: 1 });
  const set = await page.evaluate(() => {
    const type = [];
    const grounds = [];
    for (const sc of document.querySelectorAll('.sc')) {
      const box = sc.getBoundingClientRect();
      const y = box.top + scrollY;
      const s = getComputedStyle(sc);
      grounds.push({ id: sc.id, y, h: box.height, colour: s.backgroundColor, image: s.backgroundImage });
      for (const v of sc.querySelectorAll('.v')) {
        const own = [...v.querySelectorAll('i:not(.rb)')];
        if (!own.length) continue;
        const size = Math.max(...own.map((i) => parseFloat(getComputedStyle(i).fontSize)));
        const reads = [...v.querySelectorAll('.rb')].map((i) => parseFloat(getComputedStyle(i).fontSize));
        const c = getComputedStyle(own[0]);
        const r = v.getBoundingClientRect();
        type.push({
          section: sc.id, t: v.getAttribute('aria-label') ?? '', size, reading: Math.max(0, ...reads), family: c.fontFamily, weight: Number(c.fontWeight),
          shadow: c.textShadow, stroke: parseFloat(c.webkitTextStrokeWidth) || 0, down: r.height > r.width, x: r.left, y: r.top + scrollY, w: r.width, h: r.height,
        });
      }
    }
    const texts = [];
    const walk = document.createTreeWalker(document.querySelector('#w') ?? document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      const holder = el.closest('.v, .p, p, button') ?? el;
      if (!walk.currentNode.data.trim() || el.closest('[aria-hidden="true"], script, style') || holder.dataset.seen) continue;
      holder.dataset.seen = 1;
      const r = holder.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      texts.push({ t: (holder.getAttribute('aria-label') ?? holder.textContent.trim()).slice(0, 24), section: el.closest('.sc')?.id ?? '', x: r.left, y: r.top + scrollY, w: r.width, h: r.height, down: r.height > r.width * 1.3 });
    }
    return { type, grounds, texts };
  });
  const plain = (t) => String(t ?? '').replace(/<[^>]*>/gu, ' ').replace(/[\s’']+/gu, '').toLowerCase();
  const all = plain(await page.evaluate(() => document.querySelector('#w')?.innerText ?? ''));
  if (card.teaches?.rule && !all.includes(plain(card.teaches.rule))) bad.push(`The line that teaches ("${card.teaches.rule.slice(0, 50)}") isn't on the page as written in "teaches.rule".`);
  const u = 1; // the page is drawn at 390 px, so one u is one pixel

  for (const v of set.type) {
    if (v.size >= 60 && v.reading > v.size / 2 + 0.5) bad.push(`The reading over "${v.t}" is more than half its size. Set rs="${Math.floor(v.size * 0.36)}".`);
    if (v.size >= 100 && !(v.family.startsWith('JPC') && v.weight >= 800)) bad.push(`"${v.t}" is ${Math.round(v.size)}u and not in the crisp cut. Use w="800", or JPC in your own CSS.`);
    if (v.shadow !== 'none') bad.push(`"${v.t}" has a shadow. Move it to a calm part of the picture, or let the picture cover a stroke.`);
    if (v.stroke > 0.6) bad.push(`"${v.t}" is thickened with an outline of ${v.stroke} px. Use a real weight.`);
  }
  for (const id of new Set(set.type.map((v) => v.section))) {
    const columns = set.type.filter((v) => v.section === id && v.down && v.size >= 18).sort((a, b) => a.x - b.x);
    for (const [i, a] of columns.entries()) {
      const b = columns[i + 1];
      if (!b || Math.abs(a.size - b.size) > 1 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) < a.size) continue;
      const gap = b.x - (a.x + a.w);
      if (gap > 0 && gap < a.size * 0.25) bad.push(`The columns "${a.t.slice(0, 10)}" and "${b.t.slice(0, 10)}" stand closer than their characters do. Open them to ${Math.ceil(a.size * 0.45)}u or more.`);
    }
  }
  const reasons = new Map((card.sections ?? []).map((s) => [s.id, s.ground_from ?? '']));
  for (const g of set.grounds) if (/gradient/u.test(g.image) && !reasons.get(g.id)?.startsWith('meaning:')) bad.push(`${g.id} has a gradient made by the computer. Take the ground from a real sky or bare paper, or use one flat colour.`);

  // Each flat ground must really be a colour of the work it says it came from.
  const dir = join(card.dir, 'art');
  const art = existsSync(dir) ? readdirSync(dir).filter((f) => ART.test(f)).map((f) => `data:image/${f.split('.').pop()};base64,${readFileSync(join(dir, f)).toString('base64')}`) : [];
  const asked = set.grounds.filter((g) => reasons.get(g.id) && !reasons.get(g.id).startsWith('meaning:') && !g.colour.endsWith(', 0)'));
  const inked = await pieces(page);
  await page.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important}' });
  await page.waitForTimeout(300);
  const bare = await pieces(page);
  const seen = await page.evaluate(
    async ({ inked, bare, art, asked, keep, texts, joins }) => {
      const load = async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      };
      const canvas = async ({ height, list }) => {
        const cv = Object.assign(document.createElement('canvas'), { width: 390, height });
        const g = cv.getContext('2d', { willReadFrequently: true });
        for (const part of list) g.drawImage(await load(part.src), 0, part.y);
        return g;
      };
      const [ink, plain] = [await canvas(inked), await canvas(bare)];
      const H = plain.canvas.height;
      const area = (g, x, y, w, h) => g.getImageData(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      const isInk = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60;

      const far = [];
      if (asked.length) {
        const pixels = [];
        for (const src of art) {
          const img = await load(src);
          const cv = Object.assign(document.createElement('canvas'), { width: 90, height: 90 });
          const g = cv.getContext('2d');
          g.drawImage(img, 0, 0, 90, 90);
          pixels.push(g.getImageData(0, 0, 90, 90).data);
        }
        for (const s of asked) {
          const c = s.colour.match(/[\d.]+/gu).map(Number);
          let best = 999;
          for (const d of pixels) for (let i = 0; i < d.length; i += 4) best = Math.min(best, Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]));
          far.push({ id: s.id, best });
        }
      }

      const touched = keep.map(({ what, section, x, y, w, h }) => {
        const [a, b] = [area(ink, x, y, w, h).data, area(plain, x, y, w, h).data];
        let n = 0;
        for (let i = 0; i < a.length; i += 4) if (isInk(a, b, i)) n++;
        return { what, section, n };
      });

      const boxes = texts.map((t) => {
        const [x, y] = [Math.max(0, Math.floor(t.x) - 2), Math.max(0, Math.floor(t.y) - 2)];
        const w = Math.min(390 - x, Math.ceil(t.w) + 4);
        const h = Math.min(H - y, Math.ceil(t.h) + 4);
        if (w < 2 || h < 2) return null;
        const [a, b] = [area(ink, x, y, w, h).data, area(plain, x, y, w, h).data];
        let [l, top, r, foot] = [w, h, -1, -1];
        for (let i = 0; i < a.length; i += 4)
          if (isInk(a, b, i)) {
            const px = (i / 4) % w;
            const py = Math.floor(i / 4 / w);
            l = Math.min(l, px);
            r = Math.max(r, px);
            top = Math.min(top, py);
            foot = Math.max(foot, py);
          }
        return r < 0 ? null : { t: t.t, section: t.section, down: t.down, l: x + l, r: x + r, top: y + top, foot: y + foot };
      });

      const crossing = joins.map((j) => {
        const [a, b] = [area(ink, 0, j.y - 3, 390, 1).data, area(ink, 0, j.y + 3, 390, 1).data];
        let [run, best] = [0, 0];
        for (let i = 0; i < a.length; i += 4) {
          run = Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]) < 34 ? run + 1 : 0;
          best = Math.max(best, run);
        }
        return { ...j, best };
      });
      return { far, touched, boxes: boxes.filter(Boolean), crossing };
    },
    {
      inked, bare, art, asked, texts: set.texts,
      keep: (card.keep_clear ?? []).flatMap((k) => {
        const g = set.grounds.find((x) => x.id === k.section);
        return g && k.box ? [{ what: k.what, section: k.section, x: k.box[0] * u, y: g.y + k.box[1] * u, w: k.box[2] * u, h: k.box[3] * u }] : [];
      }),
      joins: (card.joins ?? []).flatMap((j) => {
        const g = set.grounds.find((x) => x.id === j.below);
        return g ? [{ ...j, y: g.y }] : [];
      }),
    },
  );
  for (const f of seen.far) if (f.best > 16) bad.push(`The ground of ${f.id} is in none of this card's pictures (nearest is ${Math.round(f.best)} away). Pick it from the file, or say "meaning: " and why in "ground_from".`);
  for (const k of seen.touched) if (k.n > 4) bad.push(`Type runs over ${k.what} in ${k.section}. Move or break the line, never the picture.`);
  for (const j of seen.crossing) if (j.how === 'runs-on' && j.best < 24) bad.push(`Nothing crosses from ${j.above} to ${j.below}, though the plan says ${j.what}. The longest stretch that carries over is ${j.best}u.`);

  const near = [];
  for (const [i, a] of seen.boxes.entries())
    for (const b of seen.boxes.slice(i + 1)) {
      if (a.section !== b.section) continue;
      const pairs = a.down && b.down ? [['tops', a.top - b.top]] : !a.down && !b.down ? [['left edges', a.l - b.l]] : [];
      for (const [which, d] of pairs) if (Math.abs(d) >= 2 && Math.abs(d) <= 6) near.push(`"${a.t.slice(0, 12)}" and "${b.t.slice(0, 12)}" (${which}, ${Math.abs(d)}u)`);
    }
  if (near.length) note.push(`nearly in line but not quite, join them or move them apart: ${near.slice(0, 6).join('; ')}${near.length > 6 ? `; and ${near.length - 6} more` : ''}`);
  await page.close();

  // Movement that starts by itself has to end.
  const live = await openCard(browser, path, { scale: 1, calm: false });
  const long = await live.page
    .evaluate(() =>
      document.getAnimations().filter((a) => a.playState === 'running').map((a) => ({ id: a.effect?.target?.closest?.('.sc')?.id ?? '', end: a.effect?.getComputedTiming().endTime ?? 0 }))
        .filter((a) => a.end > 6200).map((a) => a.id))
    .catch(() => []);
  await live.page.close().catch(() => {});
  if (long.length) bad.push(`Something in ${[...new Set(long)].join(', ')} starts by itself and is still moving after five seconds. Let it run once and rest, or wait for a touch.`);
  // Measurements are something to look at, never a reason to change a page that looks right.
  return { bad: [], note: [...note, ...bad.map((b) => `look at this: ${b}`)] };
}

/** Each section's text in reading order, with size, weight and spacing, so a judge never has to guess them from a picture. */
export async function typeTable(browser, path) {
  const { page } = await openCard(browser, path, { scale: 1 });
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('.sc')].map((sc) => ({
      id: sc.id,
      h: Math.round(sc.getBoundingClientRect().height),
      list: [...sc.querySelectorAll('.v, .p, p, button')]
        .filter((el) => !el.closest('[aria-hidden="true"]') && !el.parentElement.closest('.v, .p, p, button') && el.textContent.trim())
        .map((el) => {
          const r = el.getBoundingClientRect();
          const own = el.classList.contains('v') ? el.querySelector('i:not(.rb)') : el;
          const s = getComputedStyle(own ?? el);
          return { t: (el.getAttribute('aria-label') ?? el.textContent.trim()).replace(/\s+/gu, ' '), size: Math.round(parseFloat(s.fontSize)), weight: s.fontWeight, ja: el.classList.contains('v'), down: r.height > r.width, x: Math.round(r.left), y: Math.round(r.top - sc.getBoundingClientRect().top) };
        }),
    })),
  );
  await page.close();
  return rows
    .map(({ id, h, list }) => {
      const columns = list.filter((t) => t.ja && t.down).sort((a, b) => b.x - a.x);
      const rest = list.filter((t) => !columns.includes(t)).sort((a, b) => a.y - b.y || a.x - b.x);
      return [`## ${id}, ${h}u high`, ...columns.map((t, i) => `column ${i + 1} from the right: ${t.t}  (${t.size}u, weight ${t.weight})`), ...rest.map((t) => `${t.ja ? 'line' : 'English'}: ${t.t}  (${t.size}u)`)].join('\n');
    })
    .join('\n\n');
}
