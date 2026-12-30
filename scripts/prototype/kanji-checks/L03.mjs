/** L03 · marks-stay-here-line. A learner who practises in the Atelier reads, in one plain sentence, that the marks are kept
 * on this device. They are not in the copy a learner can take along, and nobody told the learner.
 *
 * What a change must give this check: a sentence that can be seen in one of the four steps of the Atelier. In English it
 * speaks of marks, practice or results and of `this device` or `this phone`; in Japanese it speaks of 練習, 記録 or 印 and
 * of この端末, この機器, このスマホ or このデバイス.
 * How it could be true for nothing: a sentence that is not so. So the practice marks still have to be missing from the copy
 * by scripts/ci/learner-places.mjs, and a mark that was just made has to lie on the device and nowhere in the study record,
 * which the copy holds. That list names a part of the copy which Export does not write yet, so the check asks the list what
 * is missing, as the wall does, and does not read it off the place's own line. */
/* global document */
import { execFile } from 'node:child_process';
import process from 'node:process';
import { promisify } from 'node:util';
import { changedRoots, openAtelier, openWall, PRACTICE_KEY, study, wallLearner } from './wall.mjs';

/** Asked in the checkout under test, and by a program of its own: it reads the whole app, and a page waits meanwhile. */
const WHAT_THE_COPY_LEAVES_OUT = `
  import { filesHere } from './scripts/ci/app-source.mjs';
  import { missingFromCopy } from './scripts/ci/learner-places.mjs';
  console.log(JSON.stringify(missingFromCopy(filesHere()).map(({ what }) => what)));`;
const leftOut = async (root) => {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['--input-type=module', '-e', WHAT_THE_COPY_LEAVES_OUT],
    { cwd: root, maxBuffer: 16 * 1024 * 1024 },
  );
  return JSON.parse(stdout);
};

const HERE = {
  en: [/\bthis (?:device|phone|browser)\b/iu, /\b(?:marks?|practi[cs]e|results?)\b/iu],
  ja: [/この(?:端末|機器|スマホ|スマートフォン|デバイス|ブラウザ)/u, /練習|記録|印|しるし/u],
};

/** Runs in the page: the sentences a learner can read in one step, element by element. */
function sentences() {
  const atelier = document.querySelector('.kp-at-overlay');
  const found = new Set();
  const walker = document.createTreeWalker(atelier, 4);
  while (walker.nextNode()) {
    const block = walker.currentNode.parentElement.closest(
      'p, li, div, small, footer, section, h2, label',
    );
    if (block.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      for (const one of block.innerText.split(/(?<=[.!?。！？])\s*|\n+/u))
        if (one.trim()) found.add(one.trim());
  }
  return [...found];
}

/** Presses a button of the Atelier once it can be seen. */
async function pressed(page, selector) {
  const button = page.locator(selector).first();
  await button.waitFor({ state: 'visible' });
  await button.evaluate((node) => node.click());
}

export const check = {
  id: 'L03',
  needs: 'browser',
  async run(t) {
    const { LEARNER_PLACES } = await t.load('scripts/ci/learner-places.mjs');
    const place = LEARNER_PLACES.find(({ keys }) => keys.includes(PRACTICE_KEY));
    const faults = [];
    if (!place) faults.push('the list of learner places does not name the practice marks');
    else if (!(await leftOut(t.root)).some((what) => what.startsWith(`${PRACTICE_KEY} (`)))
      faults.push('the practice marks are in the copy now, so the sentence would not be so');
    const said = {};
    const look = async (lang) => {
      const { page } = await openWall(t, {
        lang,
        record: wallLearner({ due: '音', growing: '一' }),
      });
      const before = lang === 'en' ? await study(page) : null;
      await openAtelier(page, '音');
      const lines = new Set();
      for (const step of ['reading', 'strokes', 'writing', 'summary']) {
        await pressed(page, `.kp-at-steps [data-at-step="${step}"]`);
        for (const one of await page.evaluate(sentences))
          if (HERE[lang].every((word) => word.test(one))) lines.add(one);
      }
      said[lang] = [...lines];
      if (!lines.size)
        faults.push(
          `no sentence in ${lang === 'en' ? 'English' : 'Japanese'} says where the marks are kept`,
        );
      else if (lines.size > 1)
        faults.push(`${lines.size} sentences say it: ${[...lines].join(' / ')}`);
      if (lang === 'ja') return;
      await t.shot(page);
      await pressed(page, '.kp-at-steps [data-at-step="reading"]');
      await pressed(page, '.kp-at-overlay [data-at="read-reveal"]');
      const kept = await page.evaluate(
        (key) => globalThis.localStorage.getItem(key)?.includes('"target":"音"'),
        PRACTICE_KEY,
      );
      if (!kept) faults.push('a mark that was made does not lie on the device');
      const after = await study(page);
      if (changedRoots(before, after).length || JSON.stringify(after).includes('atelier'))
        faults.push('the marks lie in the study record, which the copy holds');
    };
    await Promise.all([look('en'), look('ja')]);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `“${said.en[0]}” and 「${said.ja[0]}」, and it is so`,
    };
  },
};
