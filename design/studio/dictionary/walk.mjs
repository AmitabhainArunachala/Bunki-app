/* global document, getComputedStyle, NodeFilter, CSS, requestAnimationFrame */
/**
 * What a browser must find true of an entry, whatever the word. Used by check.mjs on the real words and by the test on an
 * invented one. Every function returns a list of faults in plain words; an empty list is a pass.
 */

/** Luminance contrast of two [r, g, b] colours, as WCAG counts it. */
export const contrast = (a, b) => {
  const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The ink on every paper band, from tokens.json alone. */
export const paperFaults = (tokens) => Object.entries(tokens.bands).flatMap(([band, paper]) => {
  const c = contrast(rgb(tokens.ink), rgb(paper));
  return c >= tokens.floor ? [] : [`${band}: ink on paper is ${c.toFixed(2)}:1, under ${tokens.floor}:1`];
});

/** Runs in the page. `floor` is what ink must reach on paper; any other colour of text must reach 4.5. */
export function survey(floor) {
  const out = [];
  const host = [...document.querySelectorAll('*')].find((e) => e.shadowRoot?.querySelector('.hall'));
  if (!host) return ['no entry on the page'];
  const at = host.shadowRoot;
  const hall = at.querySelector('.hall');
  const entry = at.getElementById('entry');
  const W = hall.clientWidth;
  const wide = W >= 760;
  const open = hall.classList.contains('entry-open');
  const whole = hall.classList.contains('whole');
  const numbers = (c) => (c.match(/[\d.]+/gu) ?? []).map(Number);
  const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const seen = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden';
  };
  if (open) {
    const ink = numbers(getComputedStyle(entry).color).slice(0, 3).join();
    const done = new Set();
    const walk = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const e = walk.currentNode.parentElement;
      if (!walk.currentNode.data.trim() || done.has(e) || !seen(e)) continue;
      done.add(e);
      const front = numbers(getComputedStyle(e).color);
      let q = e;
      let back = null;
      while (q && !back) {
        const c = numbers(getComputedStyle(q).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) > 0.99) back = c;
        q = q.parentElement;
      }
      if (!back) {
        out.push(`no paper behind “${walk.currentNode.data.trim().slice(0, 20)}”`);
        continue;
      }
      const need = front.slice(0, 3).join() === ink && (front[3] ?? 1) > 0.99 ? floor : 4.5;
      const c = ratio(front, back);
      if (c < need) out.push(`“${walk.currentNode.data.trim().slice(0, 20)}” is ${c.toFixed(1)}:1 on its paper, under ${need}:1`);
    }
    if (entry.scrollWidth > entry.clientWidth + 1) out.push(`the entry is ${entry.scrollWidth - entry.clientWidth} px wider than its sheet`);
    const edge = entry.getBoundingClientRect();
    for (const b of entry.querySelectorAll('.band')) {
      const r = b.getBoundingClientRect();
      if (r.height && (r.left > edge.left + 1 || r.right < edge.right - 20)) out.push(`the paper of ${b.id || b.className} does not reach the edges`);
    }
    for (const m of entry.querySelectorAll('.band .m')) {
      if (!seen(m)) continue;
      const ruler = document.createElement('div');
      ruler.style.cssText = 'position:absolute;visibility:hidden;width:70ch';
      m.append(ruler);
      const most = ruler.getBoundingClientRect().width;
      ruler.remove();
      const css = getComputedStyle(m);
      const width = m.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      if (width > most + 1) out.push(`a line in ${m.parentElement.id || m.parentElement.className} may run ${Math.round((width / most) * 70)} letters, over 70`);
    }
    // a small mark may answer a finger over a larger box of its own (its ::after)
    const reach = (b) => {
      const more = getComputedStyle(b, '::after');
      return Math.max(b.getBoundingClientRect().height, more.position === 'absolute' ? parseFloat(more.height) || 0 : 0);
    };
    const small = [...entry.querySelectorAll('button, summary, select')].filter((b) => seen(b) && !b.closest('p, li, td') && reach(b) < 43.5);
    if (small.length) out.push(`too low for a finger: ${small.slice(0, 4).map((b) => `“${(b.textContent.trim() || b.getAttribute('aria-label') || b.className).slice(0, 18)}”`).join(', ')}`);
  }
  if (!(open && (whole || !wide))) {
    for (const s of at.querySelectorAll('.sc')) {
      const r = s.getBoundingClientRect();
      if (!r.height) continue;
      if (wide && r.width < 339) out.push(`the print ${s.id} is only ${Math.round(r.width)} px wide`);
      if (r.left < hall.getBoundingClientRect().left - 1 || r.right > hall.getBoundingClientRect().right + 1) out.push(`the print ${s.id} runs over the edge`);
    }
    for (const i of at.querySelectorAll('.sc > img')) {
      const r = i.getBoundingClientRect();
      if (!r.height || !i.naturalWidth || getComputedStyle(i).objectFit === 'cover') continue;
      const off = r.width / r.height / (i.naturalWidth / i.naturalHeight);
      if (off > 1.02 || off < 0.98) out.push(`the picture ${i.getAttribute('src').split('/').pop()} is pulled out of shape by ${Math.round(Math.abs(off - 1) * 100)} percent`);
    }
  }
  for (const a of at.querySelectorAll('a[href^="#"]')) if (!at.querySelector(`#${CSS.escape(a.getAttribute('href').slice(1))}`)) out.push(`the link ${a.getAttribute('href')} leads nowhere`);
  for (const i of at.querySelectorAll('img')) if (i.complete && !i.naturalWidth && i.getAttribute('src')) out.push(`the picture ${i.getAttribute('src')} did not load`);
  return [...new Set(out)];
}

export const WIDTHS = [320, 360, 390, 430, 600, 759, 760, 900, 1024, 1280, 1440, 1728, 2200];
const inside = (page, fn, arg) => page.evaluate(`(${fn})((() => { const h = [...document.querySelectorAll('*')].find((e) => e.shadowRoot?.querySelector('.hall')); return h.shadowRoot; })(), ${JSON.stringify(arg ?? null)})`);

/** From a phone to a very wide window, with the entry shut and open, and at each of its three widths. */
export async function widthFaults(page, floor, widths = WIDTHS) {
  const out = [];
  const settle = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const look = async (name) => out.push(...(await page.evaluate(survey, floor)).map((t) => `${name}: ${t}`));
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 760 ? 844 : 1000 });
    const isOpen = await inside(page, (at) => at.querySelector('.hall').classList.contains('entry-open'));
    if (isOpen) await page.locator('#full').click();
    await settle();
    await look(`${width} px, pictures`);
    await page.locator('#full').click();
    await page.waitForTimeout(400); // the sheet slides in
    for (const pane of width < 760 ? ['side'] : ['side', 'half', 'full']) {
      if (width >= 760) await page.locator(`[data-pane="${pane}"]`).click();
      await settle();
      await look(`${width} px, ${width < 760 ? 'entry' : pane}`);
    }
    if (width >= 760) await page.locator('[data-pane="side"]').click();
  }
  return out;
}

/** Presses the first line that speaks and waits until a sound has really run. `player` finds the page's one audio element. */
export async function soundFaults(page, player = 'ENTRY_VIEW.player') {
  await inside(page, (at) => at.querySelector('#entry h1[data-say]').click());
  const ran = await page.waitForFunction(`${player}.currentTime > 0 || ${player}.ended`, null, { timeout: 8000 }).then(() => true, () => false);
  if (ran) return [];
  return [`no sound ran: ${await page.evaluate(`JSON.stringify({ src: ${player}.src.split('/').pop(), error: ${player}.error?.message ?? null, ready: ${player}.readyState })`)}`];
}

/** Lines an entry offers to say for which there is no recording. */
export const silent = (word, says) => Object.keys(says).filter((t) => !word.voice[t]);
