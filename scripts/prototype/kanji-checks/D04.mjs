/** D04 · seal-clear-of-report-button. On the first screen the seal that opens the Wall and the button that reports a
 * fault stand apart, and each is big enough for a finger.
 *
 * What a change must give this check: nothing new. The report button is `#bunki-report-bug`. The seal is found in the sky
 * by what it says (表, or "poster", "Wall", 一覧表) and is only believed when a press on it opens the Wall.
 * How it could be true for nothing, and what stands against that: the first screen a driven browser gets has no seal at
 * all, so the check asks for the screen a person gets; and a hidden button overlaps nothing, so both have to be seen. */
/* global MutationObserver, document, getComputedStyle, setTimeout, window */
import { overlap, realFirstScreen, skyEngine } from './lib.mjs';

const SIZE = 44;

/** Runs in the page, in one go: a sky without a graphics card leaves little time between two pictures. It measures every
 * button of the sky that may be the Wall's seal and presses them until the app sets out for the Wall. They are pressed
 * from the page and not by a finger: today the other button lies over the seal. The Wall itself is not waited for. */
async function findSeal() {
  const boxOf = (node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    const hidden = getComputedStyle(node).visibility === 'hidden' || !width || !height;
    return hidden ? null : { x, y, width, height };
  };
  const saysOf = (node) =>
    [node.title, node.getAttribute('aria-label'), node.textContent].join(' ').trim();
  // the sky has a wall of its own as well, so the seal that says poster or 表 comes first
  const rank = (says) => (/poster|表/iu.test(says) ? 0 : /\bwall\b/iu.test(says) ? 1 : 2);
  // the sky keeps its buttons in a tree of its own
  const within = (root) =>
    [...root.querySelectorAll('*')].flatMap((node) => [
      ...(node.matches('button, [role="button"]') ? [node] : []),
      ...(node.shadowRoot ? within(node.shadowRoot) : []),
    ]);
  const sky = document.querySelector('#bunki-sky');
  const likely = [...within(sky), ...(sky.shadowRoot ? within(sky.shadowRoot) : [])]
    .map((node) => ({ node, box: boxOf(node), rank: rank(saysOf(node)) }))
    .filter((one) => one.box && one.rank < 2)
    .sort((one, two) => one.rank - two.rank);
  const report = document.querySelector('#bunki-report-bug');
  const other = report && boxOf(report);
  for (const { node, box } of likely) {
    const leads = await new Promise((done) => {
      const root = document.documentElement;
      new MutationObserver(() => root.hasAttribute('data-poster-open') && done(true)).observe(
        root,
        { attributes: true },
      );
      window.addEventListener('bunki:open-poster', () => done(true), { once: true });
      setTimeout(() => done(false), 8_000);
      node.click();
    });
    if (leads) return { box, other, tried: likely.length };
  }
  return { box: null, other, tried: likely.length };
}

export const check = {
  id: 'D04',
  needs: 'browser',
  async run(t) {
    const { page } = await t.open({ go: '', init: realFirstScreen });
    const engine = await skyEngine(page);
    await page.locator('#bunki-report-bug').waitFor({ state: 'visible', timeout: 30_000 });
    await page
      .locator('#bunki-sky')
      .locator('button, [role="button"]')
      .first()
      .waitFor({ state: 'attached', timeout: 30_000 });
    await t.shot(page);
    const { box, other, tried } = await page.evaluate(findSeal);
    if (!other) return { ok: false, saw: 'the report button cannot be seen on the first screen' };
    if (!box) {
      if (tried) throw new Error('the Wall seal was found and no Wall opened after a press');
      return { ok: false, saw: `the first screen (${engine}) has no seal that leads to the Wall` };
    }
    const size = ({ width, height }) => `${Math.round(width)}x${Math.round(height)}`;
    const apart = !overlap(box, other);
    const small = [box, other].some((b) => b.width < SIZE - 0.01 || b.height < SIZE - 0.01);
    const across = Math.min(box.x + box.width, other.x + other.width) - Math.max(box.x, other.x);
    const down = Math.min(box.y + box.height, other.y + other.height) - Math.max(box.y, other.y);
    return {
      ok: apart && !small,
      saw:
        `on the first screen (${engine}) the Wall seal is ${size(box)}, the report button ${size(other)}; ` +
        (apart ? 'they stand apart' : `they share ${Math.round(across)}x${Math.round(down)}`),
    };
  },
};
