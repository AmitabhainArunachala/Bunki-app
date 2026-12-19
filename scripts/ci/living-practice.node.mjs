import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const src = readFileSync('prototypes/corridor/living-world/lw-modal.mjs', 'utf8');
const css = readFileSync('prototypes/corridor/living-world/lw.css', 'utf8');
const sync = src.match(/^ {2}function syncTargets\(\) \{[^]*?^ {2}}/m)[0];
test('the reading sheet follows the chosen light through every practice step without diorama cues', () => {
  for (const woodblock of [true, false])
    for (const step of [1, 2, 3, 4]) {
      const dialog = { dataset: {} },
        anim = {};
      vm.runInNewContext('(' + sync + ')()', {
        dialog,
        anim,
        woodblock,
        view: 'master',
        cur: { hasScene: true },
        step,
      });
      assert.equal(dialog.dataset.theme, woodblock ? 'day' : 'night');
      if (step >= 3) assert.equal(anim.targetDioramaMix, 0);
    }
  assert.match(css, /data-theme="night"\] \.lw-cta-ink/);
  assert.match(css, /\.lw-passage\s*\{\s*font-size: clamp\(28px/);
});
test('hear only on request and never offer simulated sounds', () => {
  assert.doesNotMatch(src, /press:\s*false|audio\.play(?:Koto|Woodblock|Cue)|audio\.setEnabled/);
  for (const line of src
    .split('\n')
    .filter((x) => x.includes('speakWithNotice(') && !x.includes('function ')))
    assert.match(line, /press: true/);
});
test('plain practice precedes any review status and has one labelled input', () => {
  assert.doesNotMatch(
    src,
    /real review schedule|Bunki FSRS-6|s3-mean|s3-en|recorded locally|FSRS hook not attached/,
  );
  assert.match(src, /data-el="s3-input" aria-label=/);
  assert.match(
    src,
    /data-el="s3-fb"><span data-el="s3-status" role="status" aria-live="polite"><\/span><\/div>/,
  );
  assert.match(
    src,
    /el\('s3-status'\)\.innerHTML = wrapJaHtml\(tx\('別の読みを試してください。', 'Try another reading\.'/,
  );
  assert.match(src, /el\('s3-fb'\)\.append\(retry\);/);
  assert.doesNotMatch(src, /el\('s3-status'\)\.append\(retry\)/);
  assert.match(src, /readingPrompt = plainReadingPrompt/);
  assert.match(src, /data-el="s3-word" lang="ja"/);
  assert.equal(src.match(/data-el="s3-word"/g)?.length, 1);
});
