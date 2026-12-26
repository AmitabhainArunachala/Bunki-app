/* global queueMicrotask */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
const src = (...names) => corridorDeclarations('corridor.js', names);
test('Recheck recorded-only article availability once the current reader actually has its prose, without updating a replacement page or the live voice path', async () => {
  const reader = src('renderReader');
  const placed = reader.indexOf('main.append(readerHelp(), reader)');
  assert(placed >= 0 && reader.indexOf('refreshRecordedReader(', placed) > placed);
  const line = src('refreshRecordedReader');
  const calls = [];
  const refresh = vm.runInNewContext(line + ';refreshRecordedReader', {
    queueMicrotask,
    refreshListenRow: () => calls.push('refresh'),
  });
  const row = { isConnected: true, dataset: { recordedPreview: 'true' } };
  const prose = { isConnected: true };
  const run = async () => new Promise((resolve) => queueMicrotask(resolve));
  refresh({ ...row, dataset: {} }, prose);
  await run();
  assert.equal(calls.length, 0);
  refresh(row, prose);
  prose.isConnected = false;
  await run();
  assert.equal(calls.length, 0);
  prose.isConnected = true;
  refresh(row, prose);
  row.isConnected = false;
  await run();
  assert.equal(calls.length, 0);
  row.isConnected = true;
  refresh(row, prose);
  await run();
  assert.equal(calls.length, 1);
  // At an address without a voice the row is built hidden: before the prose there is no text its recordings could cover.
  refresh({ isConnected: true, hidden: true, dataset: {} }, prose);
  await run();
  assert.equal(calls.length, 2);
});
test('A silent article gets a readable status without inheriting the floating player. Empty plans do not offer play', () => {
  const layer = corridorDeclarations('modules/voice-layer.mjs', ['installVoiceLayer']);
  assert.match(layer, /recordedPreview\s*:\s*true/u);
  const start = layer.indexOf('const previewMissing =');
  assert(start > 0);
  assert.doesNotMatch(layer.slice(start, layer.indexOf(';', start)), /plan\.length\s*>\s*0/u);
  const make = src('buildListenRow');
  const el = (tag, className, text) => ({
    tag,
    className,
    text,
    dataset: {},
    nodes: [],
    append(...args) {
      this.nodes.push(...args);
    },
    classList: { remove() {} },
  });
  const build = vm.runInNewContext(make + ';buildListenRow', {
    el,
    tx: (_, en) => en,
    narrationClips: () => [],
    voiceLayer: {
      reader: {
        state: () => ({ recordedPreview: true, previewMissing: true, active: false, total: 0 }),
      },
    },
  });
  const row = build({ id: 'missing' });
  assert.equal(row.dataset.recordedPreview, 'true');
  assert.equal(row.dataset.passage, 'missing');
  assert.equal(row.nodes.length, 1);
  assert.equal(row.nodes[0].tag, 'span');
  assert.equal(row.nodes[0].text, 'No recording in this preview');
  assert.equal(row.nodes[0].dataset.japaneseLookup, 'off');
  assert.match(row.className, /listen-row/u);
});
test('The dark title panel uses its own light ink for context, film text and link both beside a cover and with the text tools open', async () => {
  const { readFileSync } = await import('node:fs');
  const { CORRIDOR } = await import('./corridor-declarations.mjs');
  const { URL } = await import('node:url');
  const depth = readFileSync(new URL('depth.css', CORRIDOR), 'utf8');
  const scopes = depth
    .split('}')
    .filter((part) => part.includes('.reader-film') && /color:\s*var\(--dp-star\)/u.test(part));
  const joined = scopes.join('\n');
  assert.match(joined, /\.reader-hero\s*\+\s*\.reader-card/u);
  assert.match(joined, /main:has\(> \.dials\)/u);
  assert.match(joined, /\.reader-context/u);
  assert.match(joined, /\.reader-film-link/u);
});
