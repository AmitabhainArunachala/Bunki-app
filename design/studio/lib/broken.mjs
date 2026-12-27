/* global document, getComputedStyle */
// Tests a judge before anybody trusts it: the same page with one fault put in on purpose, beside the clean one.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openCard } from './browser.mjs';
import { judgeSheets } from './shots.mjs';

/** Made for the 水面 page. Each `is` is what a judge should name. */
export const FAULTS = [
  { id: 'columns', is: 'on gold, two phrases have changed places and their English has not', run: () => {
    const [a, b] = [...document.querySelectorAll('#s2 .v')].filter((e) => e.offsetHeight > e.offsetWidth).sort((p, q) => p.offsetWidth - q.offsetWidth);
    [a.style.left, b.style.left] = [b.style.left, a.style.left];
  } },
  { id: 'soft', is: 'the waterfall is out of focus', css: '#s5 img{filter:blur(2.4px)}' },
  { id: 'readings', is: 'readings have slipped off their characters', css: '.v .rb{margin-top:.85em;margin-left:-.35em}' },
  { id: 'grounds', is: 'neighbouring sections share one ground, so the page stops breaking', css: '#s4c{background:#939392!important}#s3,#s4{background:#939392!important}' },
  { id: 'sizes', is: 'the large words have shrunk to the size of the rest', run: () => {
    for (const e of document.querySelectorAll('#s2 .v, #s3 .v'))
      if (Math.max(...[...e.querySelectorAll('i')].map((i) => parseFloat(getComputedStyle(i).fontSize))) > 66) {
        e.style.transform = 'scale(.5)';
        e.style.transformOrigin = 'top right';
      }
  } },
];

export async function broken(browser, card, path) {
  const out = join(card.dir, 'build/judge-test');
  rmSync(out, { recursive: true, force: true });
  const made = [];
  for (const fault of [{ id: 'clean' }, ...FAULTS]) {
    const dir = join(out, fault.id);
    mkdirSync(dir, { recursive: true });
    const { page } = await openCard(browser, path);
    if (fault.css) await page.addStyleTag({ content: fault.css });
    if (fault.run) await page.evaluate(fault.run);
    await page.waitForTimeout(200);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const files = [];
    for (let y = 0, n = 1; y < height; y += 844, n++) {
      const name = `page-${String(n).padStart(2, '0')}.jpg`;
      await page.screenshot({ path: join(dir, name), type: 'jpeg', quality: 88, fullPage: true, clip: { x: 0, y, width: 390, height: Math.min(844, height - y) } });
      files.push(name);
    }
    await page.close();
    await judgeSheets(browser, dir, files);
    made.push(dir);
  }
  writeFileSync(join(out, 'answers.json'), JSON.stringify(FAULTS.map(({ id, is }) => ({ id, is })), null, 1));
  return { out, made, bytes: readFileSync(join(out, 'answers.json')).length };
}
