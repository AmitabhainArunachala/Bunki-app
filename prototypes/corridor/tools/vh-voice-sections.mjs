import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

// The exact source regions executed by the independent voice VM. No rewriting here.
const regions = {
  narration: [0, 'const readAloud =', '/* ------------------------------------------------ 収録の声'],
  recorded: [0, 'let recManifest;', '/** F · the listen door'],
  bar: [0, 'function buildListenRow(', '/* G5 · LAYERS'],
  prose: [0, 'function enhanceJapaneseProse(', '/* Save is one tap'],
  voice: [1, 'function voiceForRole(', 'function refreshListenRow('],
  word: [2, 'function wordClipKey(', 'function openSlip('],
};

function cut(source, from, to) {
  assert.equal(source.split(from).length, 2, `boundary must occur once: ${from}`);
  assert.equal(source.split(to).length, 2, `boundary must occur once: ${to}`);
  const start = source.indexOf(from);
  const end = source.indexOf(to);
  assert.ok(end > start, `end must follow start: ${to}`);
  return source.slice(start, end);
}

export function voiceSections(corridor, voice, word) {
  // Return { narration, recorded, bar, prose, voice, word }. The existing VM removes
  // the export from bindListenRow after validating these bytes.
  const sources = [corridor, voice, word];
  return Object.fromEntries(
    Object.entries(regions).map(([name, [i, from, to]]) => [name, cut(sources[i], from, to)]),
  );
}

export function sectionPins(sections) {
  return Object.fromEntries(
    Object.entries(sections).map(([name, text]) => [
      name,
      createHash('sha256').update(text, 'utf8').digest('hex'),
    ]),
  );
}
