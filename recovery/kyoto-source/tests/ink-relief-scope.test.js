import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const css=readFileSync(new URL('../src/ink-relief.css',import.meta.url),'utf8');
test('package selector grammar and original tracing exclusions including ancestor hold together',()=>{
 assert.doesNotMatch(css,/:(?:not|where|is)\([^{}]*,/u);
 assert.match(css,/\.has-ink-relief:not\(\.is-tracing\):not\(:where\(\.is-tracing \*\)\) > \.fw-hero-cv\s*\{\s*opacity:\s*0;\s*visibility:\s*hidden;/u);
 assert.match(css,/\.is-tracing > \.ink-relief,\s*\.is-tracing \.ink-relief\s*\{\s*display: none;/u);
});
