import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8')
    .replace(/\/\*[^]*?\*\//g, '')
    .replace(/\s+/g, ' ');
const source = css('editorial.css');
test('ordinary phone pages share the reading paper without blanketing an immersive canvas', () => {
  const key = '--phone-page: var(--ed-paper, var(--ground-0));';
  const start = source.lastIndexOf('@media (max-width: 520px)', source.indexOf(key));
  const end = source.indexOf('@media (min-width: 521px)', start);
  assert.ok(start >= 0 && end > start);
  const rules = source.slice(start, end);
  const paper = rules.slice(0, rules.indexOf(key));
  assert.ok(paper.includes("html[data-live-depth='1'] body[data-view]:not(.zen"));
  for (const v of ['entry', 'reader', 'drift', 'personaldeck'])
    assert.ok(paper.includes("[data-view='" + v + "']"));
  assert.ok(!paper.includes('source-reader'));
  assert.ok(paper.includes('#app > main:where(:not(.review-complete, :has('));
  for (const v of [
    '.kp',
    '.me-book',
    '#shelf-body',
    '[data-shared-study]',
    '.cd-room',
    '#paper-quest-host .paper-quest',
    '#page-light-host .page-light',
  ])
    assert.ok(paper.includes('> ' + v), v);
  assert.ok(rules.includes('background: var(--phone-page, transparent); border-radius: 0;'));
  // of the context deck only the landing is a composed scene; its cards, contents and close lie on the paper
  assert.ok(
    rules.includes(
      "body[data-view='contextdeck'] #app > main:has(> .cd-room:not(.cd-home)) { " + key + ' }',
    ),
  );
  assert.equal((source.match(/--phone-page:/g) || []).length, 3);
});
test('after review the local sheet carries its own contrast through all looks', () => {
  const rule = css('rooms/today.css').match(
    /html\[data-room='review'\] #app > main\.review-complete \{([^{}]+)\}/,
  );
  assert.ok(rule);
  for (const prop of [
    '--ed-paper: var(--color-card-ground);',
    'color: var(--color-card-ink);',
    'background: var(--color-card-ground);',
  ])
    assert.ok(rule[1].includes(prop), prop);
  assert.match(source, /main\.review-complete \{ --phone-page: var\(--color-card-ground\); \}/);
});
