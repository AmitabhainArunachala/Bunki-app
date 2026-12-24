/* global Image, NodeFilter, document, getComputedStyle, innerWidth, scrollY */
// The checks a machine can make for certain. Every message says what to do about it. Taste is not checked here.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { openCard, pieces } from './browser.mjs';
import { shelf } from './shelf.mjs';
import { checkCraft } from './craft.mjs';
import { beforeLocks } from './record.mjs';

const TIERS = ['picture', 'letter', 'plain'];

/** The record: is the idea stated, was more than one tried, and does every claim and work have a source? */
export function checkRecord(card, lib) {
  const bad = [];
  const need = (ok, message) => ok || bad.push(message);
  need(card.word && card.reading, 'card.json needs "word" and "reading".');
  need(card.made_by || beforeLocks(card), '"made_by" must name the agent that makes this card, so that somebody else judges it.');
  need(TIERS.includes(card.tier), `"tier" must be one of ${TIERS.join(', ')}.`);
  if (card.tier !== 'plain') {
    need(card.idea?.length > 20, '"idea" must say in one sentence what happens on the page that is what the word means.');
    const d = card.directions ?? [];
    need(d.length >= 4, '"directions" needs at least four really different ideas, not just the one you used.');
    need(d.filter((x) => x.chosen).length === 1, 'Exactly one direction must have "chosen": true.');
    need(d.every((x) => typeof x.expected === 'number'), 'Each direction needs "expected": 0 to 1, how likely another designer would be to have it.');
    need((card.moves ?? []).length, '"moves" must name what the page does. Use ids from moves.jsonl, or add a new one under adds.moves.');
  }
  for (const kind of ['works', 'texts', 'moves', 'lessons'])
    for (const id of card[kind] ?? [])
      need(lib.by[kind].has(id), `${kind.slice(0, -1)} "${id}" doesn't exist. Add it under "adds.${kind}" or fix the id.`);
  for (const id of card.works ?? []) {
    const w = lib.by.works.get(id);
    if (!w) continue;
    for (const field of ['title', 'maker', 'date', 'holder', 'number', 'page', 'terms', 'credit', 'japanese'])
      need(w[field], `Work ${id} has no "${field}".`);
    need(w.state !== 'refused', `Work ${id} was refused: ${w.why ?? 'see its record'}. Choose another.`);
  }
  for (const id of card.hands ?? []) {
    const h = lib.hands.find((row) => row.id === id);
    need(h, `Hand "${id}" isn't in library/hands.jsonl.`);
    for (const field of ['holder', 'terms', 'credit']) need(!h || h[field], `Hand ${id} has no "${field}".`);
  }
  for (const id of card.texts ?? []) {
    const t = lib.by.texts.get(id);
    if (!t) continue;
    for (const field of ['author', 'original', 'reading', 'sense', 'source', 'japanese'])
      need(t[field], `Text ${id} has no "${field}".`);
    need(t.state !== 'refused', `Text ${id} was refused: ${t.why ?? 'see its record'}.`);
  }
  for (const claim of card.claims ?? [])
    need(claim.says && claim.source && ['fact', 'story', 'reading'].includes(claim.kind), `Claim "${String(claim.says).slice(0, 50)}" needs a "source", and "kind": fact, story or reading.`);
  for (const k of card.known ?? [])
    need(k.why && (k.has?.length >= 12 || beforeLocks(card)), `"known" sets aside "${k.has}". Name the one message it means, in 12 letters or more, and why.`);
  need(card.tier === 'plain' || (card.claims ?? []).length, '"claims" is empty. List each fact the page states, with where it came from.');
  const open = new Set(shelf().map((row) => row.id));
  for (const w of card.adds?.works ?? [])
    if (/^(?:cma|met|nmaa)-/u.test(w.id) && !open.has(w.id))
      bad.push(`Work ${w.id} is not on the shelf of open works, so its terms are not known to be open. Check its page.`);
  bad.push(...checkCraft(card));
  return bad;
}

/** The page itself, drawn in a real browser. */
export async function checkPage(browser, card, path, lib) {
  const bad = [];
  const note = [];
  const { page, errors, outside } = await openCard(browser, path, { scale: 1 });
  for (const e of errors) bad.push(`The page throws: ${e}`);
  if (outside.length) bad.push(`The page loads from the internet: ${outside[0]}. Keep every file in the card folder.`);

  const facts = await page.evaluate(() => {
    const seen = (el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.width > 0 && r.height > 0;
    };
    const texts = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const t = walk.currentNode;
      const el = t.parentElement;
      if (!t.data.trim() || ['SCRIPT', 'STYLE'].includes(el.tagName) || !seen(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const s = getComputedStyle(el);
      const r = (s.writingMode.startsWith('vertical') ? el : range).getBoundingClientRect();
      texts.push({
        t: t.data.trim().slice(0, 40), x: r.left, y: r.top + scrollY, w: r.width, h: r.height,
        size: parseFloat(s.fontSize), color: s.color, reading: Boolean(el.closest('.rb, rt')), credit: Boolean(el.closest('#credits')),
        hidden: Boolean(el.closest('[aria-hidden="true"]')),
      });
    }
    const small = [...document.querySelectorAll('button, a')].filter(seen).map((el) => {
      const r = el.getBoundingClientRect();
      return { t: el.textContent.trim(), w: r.width, h: r.height };
    });
    return {
      texts, small, scale: Math.min(innerWidth, 430) / 390,
      wide: document.documentElement.scrollWidth > innerWidth + 1,
      height: document.documentElement.scrollHeight,
      noAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
      sections: [...document.querySelectorAll('.sc')].map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id, y: r.top + scrollY, h: r.height };
      }),
      all: document.body.innerText.replace(/\s+/gu, ''),
      labels: [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' '),
    };
  });
  const words = facts.all + facts.labels.replace(/\s+/gu, '');
  if (facts.wide) bad.push('Something is wider than the phone. The page scrolls sideways at 390 px.');
  if (facts.noAlt) bad.push(`${facts.noAlt} picture(s) without alt text.`);
  if (facts.sections.length < (card.tier === 'plain' ? 1 : 4)) bad.push(`Only ${facts.sections.length} sections with class "sc". A full card has at least four.`);
  if (!words.includes(card.word)) bad.push(`The word ${card.word} never appears in printed form.`);

  const tooSmall = facts.texts.filter((t) => !t.reading && !t.credit && !t.hidden && t.size < 17.5 * facts.scale);
  if (tooSmall.length) bad.push(`Text under 18: ${tooSmall.slice(0, 4).map((t) => `"${t.t}" at ${t.size.toFixed(1)}`).join('; ')}.`);
  const tiny = facts.texts.filter((t) => t.reading && t.size < 11.9 * facts.scale);
  if (tiny.length) bad.push(`Readings under 12: "${tiny[0].t}" at ${tiny[0].size.toFixed(1)}.`);
  for (const t of facts.small.filter((b) => b.h < 43.5)) bad.push(`"${t.t}" is ${Math.round(t.h)} px high. A finger needs 44.`);
  const cut = facts.texts.filter((t) => !t.hidden && (t.x < -1 || t.x + t.w > 391));
  if (cut.length) bad.push(`Text runs off the side: "${cut[0].t}".`);
  const read = facts.texts.filter((t) => t.reading && t.t.length > 1);
  for (const [i, t] of read.entries()) {
    const o = read.slice(i + 1).find((p) => Math.abs(p.y - t.y) < 4 && p.x < t.x + t.w - 1 && t.x < p.x + p.w - 1 && !p.hidden && !t.hidden);
    if (o) bad.push(`The readings "${t.t}" and "${o.t}" run into each other at ${Math.round(t.y)} px down. Make them smaller, or the characters larger.`);
  }
  const first = facts.texts.filter((t) => t.y < 844 * 1.15 && !t.reading);
  if (!first.some((t) => /[a-z]{3}/iu.test(t.t))) bad.push('The meaning is not in the first screen or just under it.');

  // Contrast where the ink really is: draw the page with its letters and without, and look only where the two differ.
  const inked = await pieces(page);
  await page.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important;-webkit-text-stroke-color:transparent!important;caret-color:transparent!important}' });
  await page.waitForTimeout(400);
  const bare = await pieces(page);
  const measured = await page.evaluate(
    async ({ inked, bare, texts, sections }) => {
      const canvas = async ({ height, list }) => {
        const cv = document.createElement('canvas');
        cv.width = 390;
        cv.height = height;
        const g = cv.getContext('2d', { willReadFrequently: true });
        for (const part of list) {
          const img = new Image();
          img.src = part.src;
          await img.decode();
          g.drawImage(img, 0, part.y);
        }
        return g;
      };
      const [ink, g] = [await canvas(inked), await canvas(bare)];
      const { width, height } = g.canvas;
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const lum = (r, gr, b) => 0.2126 * lin(r) + 0.7152 * lin(gr) + 0.0722 * lin(b);
      const ratio = (p, q) => (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
      const low = [];
      for (const t of texts) {
        const [r, gr, b, a = 1] = t.color.match(/[\d.]+/gu).map(Number);
        const x = Math.max(0, Math.floor(t.x));
        const y = Math.max(0, Math.floor(t.y));
        const w = Math.min(width - x, Math.ceil(t.w));
        const h = Math.min(height - y, Math.ceil(t.h));
        if (w < 2 || h < 2) continue;
        const d = g.getImageData(x, y, w, h).data;
        const e = ink.getImageData(x, y, w, h).data;
        const gap = (i) => Math.abs(d[i] - e[i]) + Math.abs(d[i + 1] - e[i + 1]) + Math.abs(d[i + 2] - e[i + 2]);
        let most = 0;
        for (let i = 0; i < d.length; i += 4) most = Math.max(most, gap(i));
        const ratios = [];
        for (let i = 0; i < d.length; i += 4) {
          if (gap(i) < Math.max(12, most * 0.5)) continue;
          const back = lum(d[i], d[i + 1], d[i + 2]);
          // A second, hidden copy of the letters may be the one on show, so take the colour that is there.
          const front = t.hidden || t.twin ? lum(e[i], e[i + 1], e[i + 2]) : lum(r * a + d[i] * (1 - a), gr * a + d[i + 1] * (1 - a), b * a + d[i + 2] * (1 - a));
          ratios.push(ratio(back, front));
        }
        if (ratios.length < 6) continue;
        ratios.sort((p, q) => p - q);
        low.push({ t: t.t, y: t.y, size: t.size, ratio: ratios[Math.floor(ratios.length * 0.12)] });
      }
      const row = (y) => {
        const d = g.getImageData(0, Math.max(0, Math.min(height - 1, Math.round(y))), width, 1).data;
        const c = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) c[k] += d[i + k] / width;
        return c;
      };
      const joins = sections.slice(1).map((s, i) => {
        const [p, q] = [row(s.y - 3), row(s.y + 3)];
        return { above: sections[i].id, below: s.id, step: Math.hypot(...p.map((v, k) => v - q[k])) };
      });
      // How much of each phone screen is plain colour: small squares with nothing going on in them, letters included.
      const flat = [];
      for (let y = 0; y + 420 < height; y += 844) {
        const h = Math.min(844, height - y);
        const d = ink.getImageData(0, y, width, h).data;
        let still = 0;
        let all = 0;
        for (let by = 0; by + 13 <= h; by += 13)
          for (let bx = 0; bx + 13 <= width; bx += 13) {
            let lo = 765;
            let hi = 0;
            for (let py = 0; py < 13; py += 2)
              for (let px = 0; px < 13; px += 2) {
                const i = ((by + py) * width + bx + px) * 4;
                const v = d[i] + d[i + 1] + d[i + 2];
                if (v < lo) lo = v;
                if (v > hi) hi = v;
              }
            all++;
            if (hi - lo < 12) still++;
          }
        flat.push(Math.round((100 * still) / all));
      }
      return { low, joins, flat };
    },
    {
      inked, bare, sections: facts.sections,
      texts: facts.texts
        .filter((t) => !t.hidden || t.size >= 24)
        .map((t) => ({ ...t, twin: facts.texts.some((o) => o !== t && o.hidden !== t.hidden && o.t === t.t && Math.abs(o.x - t.x) < 2 && Math.abs(o.y - t.y) < 2) })),
    },
  );
  for (const t of measured.low) {
    const floor = t.size >= 24 ? 3 : 4.5;
    if (t.ratio < floor - 0.05) bad.push(`"${t.t}" at ${Math.round(t.y)} px down is hard to read: ${t.ratio.toFixed(1)} to 1 against what is behind it, and it needs ${floor}.`);
  }
  note.push(`plain colour, screen by screen: ${measured.flat.map((n) => `${n}%`).join(' ')}`);
  const bare2 = measured.flat.map((n, i) => [i + 1, n]).filter(([, n]) => n > 62);
  if (card.tier === 'picture' && bare2.length > 1)
    note.push(`Screens ${bare2.map(([i]) => i).join(', ')} are mostly plain colour. The approved page has none past 62%. One may rest. Give the others a work or a layout that carries them.`);
  const sizes = [...new Set(facts.texts.filter((t) => !t.reading && !t.credit && !t.hidden).map((t) => Math.round(t.size)))].sort((a, b) => b - a);
  note.push(`sizes of type, largest first: ${sizes.join(' ')}`);
  for (const j of measured.joins)
    if (j.step < 18) note.push(`${j.above} and ${j.below} meet softly (step ${j.step.toFixed(0)}). If they are different places, give them different grounds.`);

  const reds = facts.texts.filter((t) => {
    const [r, g, b] = t.color.match(/[\d.]+/gu).map(Number);
    return !t.credit && r > 140 && g < 95 && b < 80;
  });
  const parts = new Set([...card.word, ...(card.also_red ?? []).join('')]); // other written forms of the same word
  const stray = reds.filter((t) => ![...t.t].some((c) => parts.has(c)));
  if (stray.length) bad.push(`Red is for the word being studied and nothing else, but "${stray[0].t}" is red.`);
  if (card.tier !== 'plain' && !reds.length) note.push('No red type found. Fine if the red is in a picture.');

  const art = join(card.dir, 'art');
  const weigh = (dir) => (existsSync(dir) ? readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0) : 0);
  const mb = (weigh(art) + weigh(join(card.dir, 'tex'))) / 1e6;
  if (mb > 2.05) bad.push(`The pictures weigh ${mb.toFixed(1)} MB. Keep the whole page near 2 MB.`);
  for (const id of card.works ?? []) {
    const w = lib.by.works.get(id);
    if (w && !facts.all.includes(String(w.number).replace(/\s+/gu, ''))) bad.push(`${w.title} (${w.number}) isn't credited on the page. Put <credits></credits> at the end of card.html.`);
  }
  await page.close();
  return { bad, note, height: facts.height, sections: facts.sections.length, mb };
}
