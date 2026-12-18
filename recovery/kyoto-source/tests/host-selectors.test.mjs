import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
test('Kyoto can scope each interaction and each comparison under the host by splitting selector lists',()=>{
  const css=readFileSync(new URL('../src/app.css', import.meta.url),'utf8').replace(/\/\*[^]*?\*\//g,'');
  const groups=[...css.matchAll(/([^{}]+)\{/g)].map(m=>m[1].trim()).filter(s=>s.includes('.is-flow'));
  assert.ok(groups.length>=40);
  const all=groups.flatMap(g=>g.split(',').map(s=>s.trim()));
  for (const selector of all) assert.ok(selector.includes('.is-flow') && !/:(?:is|where|has|not)\([^)]*$/.test(selector), selector);
  for(const part of ['button:focus-visible','summary:focus-visible','[tabindex]:focus-visible','.fw-pill-btn[data-fw-step]','.fw-pill-btn[data-fw-trace]', '.fw-pair .fw-in-reading', '.fw-pair .fw-in-word', '.fw-pair.has-change .is-other .fw-heard','.fw-pair.has-change .fw-pair-preview .fw-heard','.is-first .fw-pill-btn:active','.is-first .fw-pill-btn:focus-visible','.is-first .fw-pill-btn:hover','.is-first .fw-pill-btn[data-open-native]','.is-first .fw-pill-btn[data-fw-rest]']) assert.ok(all.some(s=>s.endsWith(part)), part);
});
