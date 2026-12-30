/** The Wall on a phone, view by view, for rows R13 and R14: a walk that opens what a learner can open, and what can be read
 * off each view. */
/* global document, getComputedStyle, CanvasRenderingContext2D, devicePixelRatio */
import { openWall } from './wall.mjs';

const ROOT = '#bunki-poster-root';

/** Runs in the page before the app: remembers what is written on the Wall's canvas, with its size in the window. The
 * Wall writes its sheet once on a canvas that is kept aside and then lays that on the one that is seen, so the words are
 * followed from the one to the other. */
function remember() {
  const pen = CanvasRenderingContext2D.prototype;
  const { fillText, drawImage } = pen;
  const aside = new WeakMap();
  const seen = (canvas) => canvas.classList.contains('kp-canvas');
  globalThis.__written = [];
  /** The scale and the place of a context's present state. */
  const now = (context) => {
    const { a, b, d, e, f } = context.getTransform();
    return { scale: Math.hypot(a, b), a, d, e, f };
  };
  const keep = (text, size, x, y, alpha) => {
    if (globalThis.__written.length < 30_000)
      globalThis.__written.push({
        text,
        size: size / devicePixelRatio,
        x: x / devicePixelRatio,
        y: y / devicePixelRatio,
        alpha,
      });
  };
  pen.fillText = function write(text, x, y, ...rest) {
    const { scale, a, d, e, f } = now(this);
    const size = parseFloat(/([\d.]+)px/u.exec(this.font)?.[1]) * scale;
    if (seen(this.canvas)) keep(String(text), size, a * x + e, d * y + f, this.globalAlpha);
    else if (!this.canvas.isConnected) {
      const wide = `${this.canvas.width}x${this.canvas.height}`;
      let list = aside.get(this.canvas);
      if (list?.wide !== wide || list.laid) aside.set(this.canvas, (list = { wide, words: [] }));
      list.words.push([String(text), size, a * x + e, d * y + f, this.globalAlpha]);
    }
    return fillText.call(this, text, x, y, ...rest);
  };
  pen.drawImage = function lay(image, x, y, wide, high, ...rest) {
    const list = aside.get(image);
    if (list && seen(this.canvas) && wide && !rest.length) {
      list.laid = true;
      const { scale, a, d, e, f } = now(this);
      const [across, down] = [wide / image.width, high / image.height];
      for (const [text, size, left, top, alpha] of list.words)
        keep(
          text,
          size * across * scale,
          a * (x + left * across) + e,
          d * (y + top * down) + f,
          alpha,
        );
    }
    return drawImage.apply(this, arguments);
  };
}

/** Waits until the sheet stands still, and has it drawn once more so that all its words are remembered. */
export const settle = (page) =>
  page.evaluate(async () => {
    const wall = globalThis.__BUNKI_POSTER__;
    const frame = () => new Promise((done) => globalThis.requestAnimationFrame(done));
    for (let still = 0, was = ''; still < 2;) {
      await frame();
      const now = JSON.stringify(wall.getCamera());
      still = now === was ? still + 1 : 0;
      was = now;
    }
    globalThis.__written = [];
    wall.setCamera(wall.getCamera(), false);
    await frame();
    await frame();
  });

/** Opens the Wall and calls `visit(name)` on each view. The two rails of a preview build, which stand over every screen of
 * the app, are taken away first. */
export async function walkWall(t, lang, visit) {
  const { page } = await openWall(t, { lang, init: remember });
  // the same screens without the glide from one to the next, which takes a slow machine seconds each time
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addStyleTag({
    content: '#bunki-reports-root, #bunki-prototype-root { display: none !important }',
  });
  const wall = (selector) => page.locator(`${ROOT} ${selector}`).first();
  const see = async (name) => {
    await settle(page);
    await visit(name, page);
  };

  await settle(page);
  await page.evaluate(() => {
    globalThis.__firstCamera = { ...globalThis.__BUNKI_POSTER__.getCamera() };
  });
  await see('the Wall as it opens');
  for (const [pop, name] of [
    ['order', 'the menu of orders'],
    ['color', 'the menu of colours'],
    ['scope', 'the menu of sets'],
    ['smode', 'the menu of searches'],
    ['filter', 'the index'],
  ]) {
    await wall(`[data-pop="${pop}"]`).tap();
    await wall(`[data-el="pop-${pop}"]`).waitFor({ state: 'visible' });
    await see(name);
    await page.evaluate(() => document.body.click());
    await wall(`[data-el="pop-${pop}"]`).waitFor({ state: 'hidden' });
  }
  for (const [tray, name] of [
    ['kp-optics', 'the tray of views'],
    ['kp-print-tools', 'the tray of tools'],
  ]) {
    await wall(`[aria-controls="${tray}"]`).tap();
    await wall(`#${tray}`).waitFor({ state: 'visible' });
    await see(name);
    await wall(`[aria-controls="${tray}"]`).tap();
    await wall(`#${tray}`).waitFor({ state: 'hidden' });
  }
  const search = wall('[data-el="search"]');
  await search.tap();
  await search.fill('青');
  await wall('[data-el="ac"]').waitFor({ state: 'visible' });
  await see('a search');
  await search.fill('');
  await search.blur();
  await page.evaluate(() => document.body.click());

  await page.evaluate(() =>
    globalThis.__BUNKI_POSTER__.setFilter({ type: 'kanken', value: '9級', label: '9級' }),
  );
  await wall('.kp-drill-btn').waitFor({ state: 'visible' });
  await see('one level alone');
  await wall('.kp-drill-btn').tap();
  await wall('[data-el="drill-card"]').waitFor({ state: 'visible' });
  await see('the quick practice');
  await wall('[data-act="close-drill"]').tap();
  await wall('[data-el="drill-card"]').waitFor({ state: 'hidden' });
  await page.evaluate(() => globalThis.__BUNKI_POSTER__.clearFilters());

  await page.evaluate(() => globalThis.__BUNKI_POSTER__.showDetail('青'));
  await wall('[data-el="detail"]').waitFor({ state: 'visible' });
  await see('one kanji');
  // its panel is longer than the window: once more from its end
  await page.evaluate((root) => {
    const panel = document.querySelector(`${root} [data-el="detail"]`);
    panel.querySelector('details')?.setAttribute('open', '');
    for (let at = panel; at && at !== document.body; at = at.parentElement)
      at.scrollTop = at.scrollHeight;
  }, ROOT);
  await see('one kanji, further down');
  await wall('[data-act="close-detail"]').evaluate((node) => node.click());
  await wall('[data-el="detail"]').waitFor({ state: 'hidden' });
  return page;
}

/** Runs in the page: the controls of the Wall in this view that lie outside the window, are cut off or covered, lie over
 * each other, or show a kanji that is too small. */
export function measure() {
  const root = document.querySelector('#bunki-poster-root');
  const [wide, high] = [document.documentElement.clientWidth, globalThis.innerHeight];
  const shown = (node) =>
    node.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
      contentVisibilityAuto: true,
    });
  const cut = (box, edge) => ({
    left: Math.max(box.left, edge.left),
    top: Math.max(box.top, edge.top),
    right: Math.min(box.right, edge.right),
    bottom: Math.min(box.bottom, edge.bottom),
  });
  const some = (box) => box.right - box.left > 1 && box.bottom - box.top > 1;
  const name = (node) =>
    (node.getAttribute('aria-label') || node.innerText || node.title || node.localName)
      .replace(/\s+/gu, ' ')
      .trim()
      .slice(0, 40);
  const controls = [];
  const faults = [];
  const PRESSED =
    'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"]';
  for (const node of root.querySelectorAll(PRESSED)) {
    if (!shown(node)) continue;
    let box = node.getBoundingClientRect();
    if (!some(box)) continue;
    const whole = box;
    let gone = false;
    for (
      let up = node.parentElement;
      up && up !== document.documentElement;
      up = up.parentElement
    ) {
      const style = getComputedStyle(up);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      const part = cut(box, up.getBoundingClientRect());
      // each direction for itself: the Wall as a whole can be swiped down and not across
      const swiped = (way) => /auto|scroll/u.test(way);
      if (
        (!swiped(style.overflowX) && part.right - part.left < box.right - box.left - 1) ||
        (!swiped(style.overflowY) && part.bottom - part.top < box.bottom - box.top - 1)
      ) {
        faults.push(`“${name(node)}” is cut off`);
        gone = true;
        break;
      }
      box = part;
      if (!some(box)) {
        gone = true; // further along in a list that can be swiped
        break;
      }
    }
    if (gone) continue;
    if (box.left < -1 || box.top < -1 || box.right > wide + 1 || box.bottom > high + 1) {
      faults.push(
        `“${name(node)}” lies outside the window (${Math.round(whole.left)} to ${Math.round(whole.right)} across, ${Math.round(whole.top)} to ${Math.round(whole.bottom)} down)`,
      );
      continue;
    }
    controls.push({ node, box });
  }
  /** A panel that was opened over the rest: a ground of its own, between the one and the other. */
  const panelOver = (upper, lower) => {
    for (
      let up = upper.parentElement;
      up && up !== root && !up.contains(lower);
      up = up.parentElement
    ) {
      const style = getComputedStyle(up);
      if (
        /absolute|fixed|sticky/u.test(style.position) &&
        !/(?:, 0\)|transparent)$/u.test(style.backgroundColor)
      )
        return true;
    }
    return false;
  };
  const covered = new Set();
  controls.forEach(({ node, box }, at) => {
    for (const { node: other, box: second } of controls.slice(at + 1)) {
      if (node.contains(other) || other.contains(node)) continue;
      const both = cut(box, second);
      if (!some(both)) continue;
      const stack = document.elementsFromPoint(
        (both.left + both.right) / 2,
        (both.top + both.bottom) / 2,
      );
      const [first, next] = [node, other].map((one) =>
        stack.findIndex((part) => one.contains(part)),
      );
      const [upper, lower] =
        next >= 0 && (first < 0 || next < first) ? [other, node] : [node, other];
      if (panelOver(upper, lower)) covered.add(lower);
      else faults.push(`“${name(upper)}” lies over “${name(lower)}”`);
    }
  });
  for (const { node, box } of controls) {
    if (covered.has(node)) continue;
    const top = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
    if (!top || root.contains(top)) continue;
    faults.push(`“${name(node)}” lies under another part of the app`);
  }
  const small = [];
  const kanji = [];
  for (const { node } of controls) {
    const walker = document.createTreeWalker(node, 4);
    while (walker.nextNode()) {
      const text = walker.currentNode.data.trim();
      if (!/^\p{Script=Han}$/u.test(text) || !shown(walker.currentNode.parentElement)) continue;
      const size = parseFloat(getComputedStyle(walker.currentNode.parentElement).fontSize);
      kanji.push(text);
      if (size < 17.95) small.push(`${text} at ${Math.round(size * 10) / 10}px in “${name(node)}”`);
    }
  }
  return { controls: controls.length, faults, small, kanji: kanji.length };
}

/** Runs in the page: every piece of text of this view that a learner sees or is read, and that is not Japanese. Meanings
 * are what the learner studies, not labels: a piece is left out when it is the meaning of a kanji or word beside it. */
export function foreignWords() {
  const root = document.querySelector('#bunki-poster-root');
  const { data } = globalThis.__BUNKI_POSTER__;
  // names and codes that are written so in Japanese as well
  const NAMES =
    /\b(?:JLPT|N[1-5]|SKIP|KKLD|Kodansha|KanjiVG|KANJIDIC2?|FSRS|SRS|Bunki|A|Z|Shift|Esc|F|P|px|kg)\b/giu;
  const split = (text) =>
    String(text)
      .split(/[;,·:/()（）“”"「」『』—–→←›▶▾\n]+/u)
      .map((one) => one.replace(/…$/u, '').trim().toLowerCase())
      .filter(Boolean);
  if (!globalThis.__meanings) {
    const meanings = (globalThis.__meanings = new Map());
    const add = (key, meaning) => {
      for (const piece of split(meaning ?? ''))
        meanings.set(piece, (meanings.get(piece) ?? new Set()).add(key));
    };
    for (const item of data.items) {
      add(item.char, item.meaning);
      for (const idiom of item.idioms ?? []) add(idiom.word, idiom.meaning);
    }
    for (const [key, row] of Object.entries(data.wordsMap))
      for (const one of [row.g, ...[row.m ?? []].flat()]) if (one) add(row.w ?? key, one);
  }
  const meanings = globalThis.__meanings;
  const found = new Map();
  let labels = 0;
  const judge = (text, beside, where) => {
    if (!text.trim()) return;
    labels += 1;
    for (const piece of split(text)) {
      if (!/[a-z]{2}/iu.test(piece.replace(NAMES, ''))) continue;
      const near = beside();
      const own = [...(meanings.get(piece) ?? [])];
      if (own.some((one) => near.includes(one))) continue;
      const cutShort =
        /…/u.test(text) &&
        [...meanings].some(
          ([one, of]) => one.startsWith(piece) && [...of].some((key) => near.includes(key)),
        );
      if (!cutShort) found.set(text.replace(/\s+/gu, ' ').trim().slice(0, 60), where);
    }
  };
  const shown = (node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const around = (node) => () => {
    let up = node;
    for (let steps = 0; steps < 3 && up.parentElement && up.parentElement !== root; steps += 1)
      up = up.parentElement;
    // the panel of one kanji gives its meaning far from the kanji itself
    const open =
      node.closest('[data-el="detail"]') && globalThis.__BUNKI_POSTER__.state.selectedChar;
    return `${up.textContent} ${open || ''}`;
  };
  const walker = document.createTreeWalker(root, 5);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === 3) {
      if (!/style|script/u.test(node.parentElement.localName) && shown(node.parentElement))
        judge(node.data, around(node.parentElement), 'seen');
    } else if (shown(node))
      for (const one of ['title', 'aria-label', 'placeholder'])
        if (node.hasAttribute(one)) judge(node.getAttribute(one), around(node), one);
  }
  const drawn = globalThis.__written.filter(({ alpha }) => alpha > 0.05);
  const together = drawn.map(({ text }) => text).join('\n');
  for (const text of new Set(drawn.map((one) => one.text))) judge(text, () => together, 'drawn');
  const nameless = [...root.querySelectorAll('button')].filter(
    (one) => shown(one) && !`${one.textContent}${one.title}${one.ariaLabel ?? ''}`.trim(),
  ).length;
  return { labels, nameless, found: [...found] };
}
