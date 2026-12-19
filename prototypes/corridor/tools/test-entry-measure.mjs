import {strict as assert} from 'node:assert';
import test from 'node:test';
import {readFileSync} from 'node:fs';
// Geometry in a browser is tested separately on the packaged site, across both engines.
// These are source contracts for the shared components used by every such route.
const css=f=>readFileSync(new URL('../rooms/'+f+'.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\s+/g,' ');
const words=css('words'), motion=css('motion');
test('intrinsic rows leave an independent track and status line for speech in both renderers',()=>{
  assert.match(words,/\.kj-hero dl\.kv dd:has\(> \.voice-say\)\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) 44px;/);
  assert.doesNotMatch(words,/\.kj-hero dl\.kv dd\s*\{[^}]*grid-template-columns:[^}]*44px/);
  assert.match(words,/dl\.kv dd > \.voice-note\s*\{[^}]*grid-column:\s*1 \/ -1/);
  assert.match(words,/\.kj-hero:not\(\.has-brush\) \{[^}]*flex-wrap: wrap/);
  assert.match(words,/\.kj-hero dl\.kv dd > \.on \{[^}]*flex-wrap: wrap/);
  assert.match(words,/\.kj-hero dl\.kv \.reading-item \{[^}]*max-width: 100%;[^}]*white-space: normal;[^}]*overflow-wrap: break-word;/);
  assert.match(words,/@container kj-list \([^{]+\) \{[^{}]+:is\(dt, dd\) \{ grid-column: 1 \/ -1/);
  assert.match(motion,/\.sheet \.kj-hero dl\.kv, \.sheet \.kj-hero \.kj-mean,/);
});
test('stroke player tracks support six targets without shrinking to thin strips',()=>{
  const rules=[...words.matchAll(/\.kj-stroke-player-mount \.sp-ctrls \{ grid-template-columns: repeat\((\d+), minmax\(0, 1fr\)\)/g)];
  assert.deepEqual(rules.map(m=>Number(m[1])),[3,6]);
  const threshold=Number(words.match(/@container kj-player \(min-width: (\d+)px\)/)?.[1]);
  assert.ok(threshold>=6*44+5*4);
  for(let width=160;width<480;width++){
    const tracks=width>=threshold?Number(rules[1][1]):Number(rules[0][1]);
    assert.ok((width-(tracks-1)*4)/tracks>=44);
    assert.equal(6%tracks,0);
  }
});
test('unvoiced and voiced dictionary words share type scale and leave room for late status',()=>{
  assert.match(words,/font: 800 max\(28px, var\(--type-hero\)\)/);
  assert.match(words,/\[data-voice-say='entry-headword'\] \+ \.voice-note \{[^}]*grid-column: 1 \/ -1;/);
});
