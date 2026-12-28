import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const key = 'article:spring';
const lines = [{ text: '花が咲きました。' }, { text: '川へ行こう。' }];
const inventory = lines.map(({ text }) => ({
  key,
  textHash: sha256(text),
  chars: [...text].length,
}));
const testVoice = () =>
  vm.runInNewContext(
    corridorDeclarations('modules/voice-layer.mjs', ['previewRecordingAvailable']) +
      ';previewRecordingAvailable',
    { sha256 },
  );
test('unpaired stored preview only, exact key, hash, code point count and complete sentence coverage', () => {
  const ok = testVoice();
  assert(ok(true, inventory, key, lines));
  assert(ok(true, inventory, key, [lines[1]]));
  assert(!ok(true, inventory, 'word:spring', lines));
  assert(!ok(true, inventory, key, [{ text: '桜が咲きました。' }, lines[1]]));
  assert(!ok(true, inventory.slice(1), key, lines));
  assert(
    !ok(
      true,
      inventory.map((row) => ({ ...row, chars: 1 })),
      key,
      lines,
    ),
  );
  assert(!ok(true, [], key, lines));
  assert(!ok(true, [null], key, lines));
  assert(!ok(true, inventory, key, []));
  assert(!ok(true, inventory, key, [{}]));
  const base = [{ text: '見本', recorded: { src: 'data/recorded/approved.m4a' } }];
  assert(ok(true, [], key, base));
  assert(!ok(true, [], key, base.concat(lines)));
  assert(ok(false, [], key, lines));
  assert(ok(false, inventory, 'word:spring', lines));
  assert(ok(true, undefined, 'word:spring', lines));
  assert(ok(true, null, key, lines));
});
test('missing recordings have no inert play icon or auto word request, and an article can declare the gap', () => {
  const layer = corridorDeclarations('modules/voice-layer.mjs', ['installVoiceLayer']);
  const marks = layer.slice(
    layer.indexOf('function mountMarks('),
    layer.indexOf('function sayLine('),
  );
  assert.match(
    layer,
    /const isStoredPreview = manualPassage && Array\.isArray\(host\.previewRecordings\)/u,
  );
  assert.match(
    layer,
    /const hasRecording = \(key, sentences\) => previewRecordingAvailable\(manualPassage, host\.previewRecordings, key, sentences\)/u,
  );
  assert.match(marks, /const storedControl = isStoredPreview;/u);
  const guard = marks.indexOf('if (storedControl && !hasRecording(plan.voiceKey, plan.sentences))');
  const mount = marks.indexOf('makeMark(');
  assert(guard >= 0 && guard < mount);
  assert.match(marks.slice(guard, mount), /dropMark\(have\);[\s\S]*continue;/u);
  assert(marks.indexOf('!hasRecording(now?.voiceKey, now?.sentences)', mount) > mount);
  assert.match(marks, /tx\('録音はありません', 'No recording'\)/u);
  assert.match(layer, /previewMissing/u);
  assert.match(corridorDeclarations('corridor.js', ['buildListenRow']), /previewMissing/u);
});
