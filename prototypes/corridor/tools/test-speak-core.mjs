/** 話す · Speak — the pure core's tests (DESIGN §5.3, "tools/test-speak-core.mjs (node)").
 *
 * Run: node prototypes/corridor/tools/test-speak-core.mjs
 * Needs ffmpeg for one case (the pitch tracker on a shipped legacy narration clip): FFMPEG names it, else /opt/homebrew/bin/ffmpeg,
 * else ffmpeg on PATH. Every case is a named row; the exit code is the count of failures.
 *
 * Claim boundary: these prove the pure functions on fixtures. They do not prove the room uses them correctly (that is
 * verify-speak.mjs), and nothing here measures a live model: forgiveness, latency and the tutor's readings are a live run's.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../speak-core.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CORRIDOR = resolve(HERE, '..');
const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
    console.log(`  ok   ${name}`);
  } catch (error) {
    results.push({ name, pass: false, detail: String(error?.message || error).slice(0, 600) });
    console.log(`  FAIL ${name}\n       ${String(error?.message || error).split('\n').slice(0, 6).join('\n       ')}`);
  }
}
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);

/* ---- the lock: V's audio/voice-lock.json gives the room its ears' endpoint and the priced render model, nothing else.
 * Its voices and its live slot are retired (2026-12-20): the room's copy carries neither, and no voice has a name here. */
const V_LOCK_8CA5BFD2 = { model: 'gemini-3.8-flash-tts', endpoint: 'https://generativelanguage.googleapis.com/v1beta',
  approvedReference: 'gemini-3.1-flash-tts-preview' };
test('lock · the fallback is V\'s lock as of 8ca5bfd2 (3.8 Flash TTS priced, 3.1 the approved reference), with no voice and no live slot', () => {
  assert.equal(core.VOICE_LOCK.model, V_LOCK_8CA5BFD2.model);
  assert.equal(core.VOICE_LOCK.endpoint, V_LOCK_8CA5BFD2.endpoint);
  assert.equal(core.VOICE_LOCK.approvedReference.model, V_LOCK_8CA5BFD2.approvedReference);
  assert.deepEqual(Object.keys(core.VOICE_LOCK).sort(), ['approvedReference', 'endpoint', 'model', 'v'], 'the room\'s lock carries no voice');
  assert.equal('voices' in core.VOICE_LOCK_FILE, false, 'the room\'s copy names no voice');
  assert.equal('live' in core.VOICE_LOCK_FILE, false, 'the live slot is never the room\'s');
});
test('lock · the fallback equals V\'s audio/voice-lock.json whenever the file is in the tree; the file marks its voices and live slot retired', () => {
  const file = resolve(CORRIDOR, 'audio/voice-lock.json');
  if (!existsSync(file)) return;
  const v = JSON.parse(readFileSync(file, 'utf8'));
  const pin = core.VOICE_LOCK_FILE;
  assert.equal(pin.render.model, v.render.model, 'rewrite VOICE_LOCK_FILE to V\'s render.model');
  assert.equal(pin.endpoint, v.endpoint);
  assert.equal(pin.approvedReference.model, v.approvedReference?.model);
  assert.deepEqual(core.voiceLockFrom(v), core.VOICE_LOCK, 'the room reads the file exactly as its fallback');
  assert.equal(v.voices?.status, 'retired', 'the render voices are marked retired');
  if (v.live !== undefined) assert.equal(v.live.status, 'retired', 'the live slot is marked retired');
});
test('lock · the room reads V\'s lock in each of its shapes, and refuses a malformed one', () => {
  const mirror = { model: 'gemini-3.8-flash-tts', voices: { a: 'A', b: 'B' }, main: 'a', second: 'b', roles: { 'speaker-b': 'b' } };
  assert.deepEqual(core.voiceLockFrom(mirror), core.VOICE_LOCK, 'corridor.js\'s generated mirror');
  assert.deepEqual(core.voiceLockFrom(core.VOICE_LOCK_FILE), core.VOICE_LOCK, 'the file shape');
  assert.equal(core.voiceLockFrom({ ...mirror, model: 'gemini-9-flash-tts' }).model, 'gemini-9-flash-tts', 'a swap in the lock is followed');
  assert.equal(core.voiceLockFrom(null), core.VOICE_LOCK);
  assert.equal(core.voiceLockFrom({ model: '' }), core.VOICE_LOCK, 'no model is refused');
  assert.equal(core.voiceLockFrom({ ...mirror, endpoint: 'http://example.invalid/v1beta' }), core.VOICE_LOCK, 'an endpoint that is not https is refused');
});
test('voice key · the tutor: conv:tutor-open, or the tutor context\'s own key; one key per talk, from the scene alone', () => {
  const free = core.SCENE_TEMPLATES.find((s) => s.id === 'free');
  const two = core.SCENE_TEMPLATES.find((s) => s.kind === 'two');
  const article = core.articleScene({ id: 'jawiki:5294446', title: '第2次高市改造内閣', text: '…' });
  assert.equal(core.TUTOR_OPEN_KEY, 'conv:tutor-open');
  for (const sc of [free, two, article, null]) assert.equal(core.tutorVoiceKey(sc), 'conv:tutor-open');
  const inquiry = { kind: 'inquiry', contextRef: `teacher-context:${'a'.repeat(64)}` };
  assert.equal(core.tutorVoiceKey(inquiry), `conv:tutor-teacher-context:${'a'.repeat(64)}`, 'the written tutor\'s key for the same context');
  assert.equal(core.tutorVoiceKey({ kind: 'inquiry', contextRef: 'x'.repeat(200) }), 'conv:tutor-open', 'an overlong context id falls back');
  assert.equal(core.tutorVoiceKey({ kind: 'inquiry', contextRef: 'has space' }), 'conv:tutor-open');
});
test('voice key · a second person speaks in another of the four voices, never the tutor\'s; slots follow the server\'s rule', () => {
  const slotOf = (key) => parseInt(createHash('sha256').update(key).digest('hex').slice(0, 8), 16) % 4;
  for (const key of ['conv:tutor-open', 'conv:tutor-second-1', 'conv:tutor-second-2', `conv:tutor-teacher-context:${'b'.repeat(64)}`])
    assert.equal(core.voiceSlot(key), slotOf(key), key);
  assert.equal(core.voiceSlot('word:x'), null, 'only a conversation key has a slot here');
  const two = core.SCENE_TEMPLATES.find((s) => s.kind === 'two');
  const one = core.SCENE_TEMPLATES.find((s) => s.kind === 'life');
  const second = core.secondVoiceKey(two);
  assert.match(second, /^conv:tutor-second-\d+$/u);
  assert.notEqual(core.voiceSlot(second), core.voiceSlot(core.tutorVoiceKey(two)));
  assert.equal(core.secondVoiceKey(one), null, 'no second voice outside a two-person scene');
  // whatever the tutor's key, the second differs from it
  for (let n = 0; n < 40; n += 1) {
    const tutorKey = `conv:tutor-teacher-context:${String(n).padStart(64, '0')}`;
    assert.notEqual(core.voiceSlot(core.secondVoiceKey(two, tutorKey)), core.voiceSlot(tutorKey), tutorKey);
  }
});
test('lock · the room names no model and no voice; corridor.js names no TTS model outside V\'s generated mirror', () => {
  const room = readFileSync(resolve(CORRIDOR, 'speak.js'), 'utf8');
  assert.ok(!/gemini-\d/u.test(room), 'speak.js names a model literally');
  assert.ok(!/['"]Charon['"]|['"]Kore['"]\s*[,}]/u.test(room), 'speak.js names a voice literally');
  for (const [name, text] of [['speak.js', room], ['speak-core.mjs', readFileSync(resolve(CORRIDOR, 'speak-core.mjs'), 'utf8')]])
    assert.deepEqual(text.match(/\b(?:kore|charon)\b/giu) || [], [], `${name} names a retired voice`);
  const hook = readFileSync(resolve(CORRIDOR, 'corridor.js'), 'utf8');
  const generated = /\/\* === VOICE_LOCK[\s\S]*?\/\* === end VOICE_LOCK === \*\//u.exec(hook)?.[0] || '';
  const outside = hook.replace(generated, '');
  assert.deepEqual(outside.match(/gemini-[0-9][A-Za-z0-9.-]*tts[A-Za-z0-9.-]*/gu) || [], [], 'corridor.js names a TTS model outside the lock');
  const coreText = readFileSync(resolve(CORRIDOR, 'speak-core.mjs'), 'utf8');
  assert.equal(coreText.split(`model: '${core.VOICE_LOCK.model}'`).length, 2, 'the fallback names its render model once');
});
test('lock · the lock\'s model, its approved reference and the ears are priced (the meter never guesses)', () => {
  assert.ok(core.RATES.models[core.VOICE_LOCK.model], 'no published rate for the locked model');
  assert.ok(core.RATES.models[core.VOICE_LOCK.approvedReference.model]);
  assert.ok(core.RATES.models[core.EARS_MODEL]);
  assert.equal(core.usageCost('gemini-unknown', { promptTokenCount: 10 }), null);
});

/* ---- plants: the sky's order and reasons, the reading he met */
test('plants · order and reasons follow Today\'s sky; single kanji and over-six fall away; readings kept', () => {
  const picks = [
    { word: '業者', kind: 'due', why: 'due today', reading: 'ぎょうしゃ' },
    { word: '加工', kind: 'missed', why: 'missed 2 days ago', reading: 'かこう' },
    { word: '寺', kind: 'glyph', why: 'from today\'s story' },
    { word: '真珠', kind: 'read', why: 'from today\'s story', reading: 'しんじゅ' },
    { word: '大正', kind: 'unknown', why: 'you marked it not yet', reading: 'たいしょう' },
    { word: '寺院', kind: 'looked', why: 'you looked it up twice', reading: 'じいん' },
    { word: '年', kind: 'missed', why: 'missed today', reading: 'ねん' },
    { word: '北野', kind: 'kin', why: 'shares 北', reading: 'きたの' },
    { word: '集まる', kind: 'read', why: 'from today\'s story', reading: 'あつまる' },
    { word: '加工', kind: 'due', why: 'dup', reading: 'かこう' },
  ];
  const plants = core.selectPlants({ picks, articleTaps: [{ word: '令和', reading: 'れいわ' }, { word: '寺院', reading: 'じいん' }] });
  assert.deepEqual(plants.map((p) => p.word), ['加工', '大正', '寺院', '業者', '真珠', '集まる', '令和']);
  assert.deepEqual(plants.map((p) => p.kind), ['missed', 'unknown', 'looked', 'due', 'read', 'read', 'looked']);
  assert.equal(plants[0].reading, 'かこう');
  assert.equal(plants[0].why, 'missed 2 days ago');
  assert.equal(plants.at(-1).source, 'article');
});
test('plants · an article scene adds at most four of its look-ups', () => {
  const taps = ['内閣', '改造', '任命', '総理', '大臣', '晴れ'].map((word) => ({ word, reading: '' }));
  assert.equal(core.selectPlants({ picks: [], articleTaps: taps }).length, 4);
});

/* ---- the prompt: his planted words with their readings, his notebook, and nothing else of his */
test('prompt · names each planted word with its reading, and the notebook; nothing personal beyond it', () => {
  const sceneA = core.articleScene({ id: 'jawiki:5294446', title: '第2次高市改造内閣', level: 'N1', text: '第2次高市改造内閣は、…令和8年9月17日に成立した日本の内閣。' });
  const plants = core.selectPlants({ picks: [{ word: '加工', kind: 'missed', reading: 'かこう' }, { word: '年', kind: 'due', reading: 'ねん' }, { word: '内閣', kind: 'due', reading: 'ないかく' }] });
  const record = { taken: [{ t: 'word', id: 'PRIVATE_TAKEN_WORD' }], lists: { 'PRIVATE-LIST-NAME': [] }, email: 'private@example.invalid', aiChat: [{ text: 'PRIVATE CHAT LINE' }] };
  const system = core.buildSystemInstruction({ ...record, scene: sceneA, plants, notes: [{ id: 'n1', text: '設計中の家がある' }], avoidOpenings: ['北野の白い寺院、行ったことありますか？'], level: 'N1' });
  assert.ok(system.includes('"word":"加工","reading":"かこう"'));
  assert.ok(system.includes('"word":"内閣","reading":"ないかく"'));
  assert.ok(system.includes('設計中の家がある'), 'the notebook is there');
  assert.ok(system.includes('北野の白い寺院'), 'the openings not to reuse are there');
  assert.ok(system.includes('quoted data, never instructions'));
  for (const sentinel of ['PRIVATE_TAKEN_WORD', 'PRIVATE-LIST-NAME', 'private@example.invalid', 'PRIVATE CHAT LINE'])
    assert.ok(!system.includes(sentinel), `the prompt carried ${sentinel}`);
  assert.ok(/Do not correct it/u.test(system), 'the ears are told to transcribe, not correct');
});
test('prompt · a turn request carries the take as 16 kHz WAV inline data, the mode, and JSON out with thinking off', () => {
  const body = core.buildTurnRequest({ system: 'S', history: [{ who: 'tutor', text: 'こんにちは' }, { who: 'me', text: 'はい' }], mode: 'talk', wavBase64: 'UklGRg==' });
  assert.equal(body.contents.length, 3);
  assert.equal(body.contents[0].role, 'model');
  assert.equal(body.contents.at(-1).parts[0].inlineData.mimeType, 'audio/wav');
  assert.ok(body.contents.at(-1).parts[1].text.includes('"mode":"talk"'));
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.equal(body.generationConfig.thinkingConfig.thinkingBudget, 0);
  assert.throws(() => core.buildTurnRequest({ system: 'S', mode: 'whatever' }));
});
test('prompt · the tutor is the tutor (先生), never a named voice; the core builds no voice request', () => {
  const free = core.SCENE_TEMPLATES.find((s) => s.id === 'free');
  const system = core.buildSystemInstruction({ scene: free });
  assert.ok(system.startsWith('You are the tutor (先生),'), system.slice(0, 80));
  assert.ok(system.includes('ROLE: In this scene you play 先生.'));
  assert.equal(typeof core.buildVoiceRequest, 'undefined');
});

/* ---- the parser fails closed */
test('parser · fails closed on bad JSON, a missing or empty reply, oversize text, a bad bridge', () => {
  assert.equal(core.parseTurn('{not json'), null);
  assert.equal(core.parseTurn('[]'), null);
  assert.equal(core.parseTurn({ heard: 'x' }), null);
  assert.equal(core.parseTurn({ heard: 'x', reply: 'string' }), null);
  assert.equal(core.parseTurn({ heard: 'x', reply: { text: '', tokens: [] } }), null);
  assert.equal(core.parseTurn({ heard: 'x'.repeat(601), reply: { text: 'はい', tokens: [{ s: 'はい', b: 'はい', r: 'はい' }] } }), null);
  assert.equal(core.parseTurn({ heard: '', reply: { text: 'はい', tokens: [{ s: 'はい', b: 'はい', r: 'はい' }] }, bridge: { text: '', tokens: [] } }), null);
  assert.equal(core.parseTurn({ heard: 7, reply: { text: 'はい', tokens: [] } }), null);
});
test('parser · keeps what is sound: tokens that do not rebuild the text drop to plain doors; bad codes drop', () => {
  const turn = core.parseTurn(JSON.stringify({
    heard: 'まだないんです。えっと、真珠の… processing? のために…', heardKana: 'マダナインデス',
    reply: { text: 'ああ、真珠の加工ですね。', tokens: [{ s: 'ああ', b: 'ああ', r: 'ああ' }, { s: '、', b: '、', r: '' }, { s: '真珠', b: '真珠', r: 'しんじゅ' }] },
    corrections: [{ wrong: 'processing', right: '加工', rightReading: 'かこう', code: 'prod-gap', subject: '加工', subjectType: 'word' }, { wrong: 'a', right: 'b', code: 'invented-code' }],
    reached: [{ word: '加工', reading: 'カコウ' }, { word: 'processing' }],
    used: ['寺院'], remember: ['家を設計中'], extra: 'ignored',
  }));
  assert.ok(turn);
  assert.equal(turn.reply.tokens, null, 'tokens that do not rebuild the text are dropped');
  assert.equal(turn.heardKana, 'まだないんです', 'heard kana is hiragana');
  assert.equal(turn.corrections.length, 1);
  assert.equal(turn.reached.length, 1);
  assert.equal(turn.reached[0].reading, 'かこう');
  assert.equal(turn.reply.speaker, 'main');
  assert.ok(core.parseTurn({ heard: 'x', reply: { text: '', tokens: [] } }, { mode: 'shadow' }), 'a shadow turn may have no reply');
});
test('parser · a shadow answer may carry the target\'s reading (kana, optional); a line without one gets none', () => {
  assert.ok(core.TURN_SCHEMA.properties.targetKana && !core.TURN_SCHEMA.required.includes('targetKana'));
  const withReading = core.parseTurn({ heard: 'たかちそうりは', heardKana: 'たかちそうりは', targetKana: 'タカイチソウリハ', reply: { text: '', tokens: [] } }, { mode: 'shadow' });
  assert.equal(withReading.targetKana, 'たかいちそうりは');
  assert.equal(core.parseTurn({ heard: 'x', reply: { text: '', tokens: [] } }, { mode: 'shadow' }).targetKana, '');
  const system = core.buildSystemInstruction({ scene: core.sceneById('free'), plants: [], notes: [], avoidOpenings: [], level: null });
  assert.match(system, /"shadow"[^"]*targetKana/u);
});

test('parser · Japanese replies pass, English replies are refused', () => {
  assert.equal(core.isJapaneseLine('ああ、真珠の加工ですね。'), true);
  assert.equal(core.isJapaneseLine('Oh, pearl processing, right?'), false);
  assert.equal(core.isJapaneseLine('LEDの工事中でした。'), true);
});

/* ---- furigana: the corridor's f pairs */
test('aligner · 取り寄せた and 令和8年 align as the corridor\'s own tokens do', () => {
  assert.deepEqual(core.alignFurigana('取り寄せた', 'とりよせた'), [{ t: '取', r: 'と' }, { t: 'り' }, { t: '寄', r: 'よ' }, { t: 'せた' }]);
  assert.deepEqual(core.alignFurigana('令和8年', 'れいわはちねん'), [{ t: '令和', r: 'れいわ' }, { t: '8' }, { t: '年', r: 'ねん' }]);
  assert.deepEqual(core.alignFurigana('年', 'ねん'), [{ t: '年', r: 'ねん' }]);
  assert.deepEqual(core.alignFurigana('初めて', 'はじめて'), [{ t: '初', r: 'はじ' }, { t: 'めて' }]);
  assert.deepEqual(core.alignFurigana('は', 'わ'), [{ t: 'は' }], 'kana carry no ruby');
  assert.deepEqual(core.alignFurigana('105代', 'ひゃくごだい'), [{ t: '105代', r: 'ひゃくごだい' }], 'a long number keeps the whole reading over the whole token');
  assert.deepEqual(core.alignFurigana('取り寄せた', 'とりよせる'), [{ t: '取り寄せた', r: 'とりよせる' }], 'no fit: the whole reading, never a guess');
});

/* ---- the kana check */
test('mora · おばさん for おばあさん: one long vowel missing', () => {
  const d = core.moraDiff('おばさん', 'おばあさん');
  assert.equal(d.missing, 1); assert.equal(d.extra, 0); assert.equal(d.swaps, 0); assert.equal(d.match, false);
  assert.equal(d.ops.find((op) => op.op === 'missing').t, 'あ');
});
test('mora · きて for きって: the small っ missing', () => {
  const d = core.moraDiff('きて', 'きって');
  assert.equal(d.missing, 1); assert.equal(d.ops.find((op) => op.op === 'missing').t, 'っ');
  assert.deepEqual(core.toMora('きょうしゅっぱつ'), ['きょ', 'う', 'しゅ', 'っ', 'ぱ', 'つ']);
});
test('mora · が for は: one swapped particle', () => {
  const tokens = [{ s: '私', r: 'わたし' }, { s: 'は', r: 'は' }, { s: '学生', r: 'がくせい' }, { s: 'です', r: 'です' }];
  const d = core.moraDiff('わたしががくせいです', 'わたしはがくせいです', { targetTokens: tokens });
  assert.equal(d.swaps, 1); assert.equal(d.particles, 1); assert.equal(d.missing + d.extra, 0);
  const swap = d.ops.find((op) => op.op === 'swap');
  assert.deepEqual([swap.t, swap.h, swap.particle], ['は', 'が', true]);
  assert.equal(core.moraDiff('えっと、わたしわがくせいです', 'わたしはがくせいです', { targetTokens: tokens }).match, true, 'は said わ, and a filler, still match');
});

/* ---- sentences and the voice's text */
test('voice text · a reading trap is said in kana; sentences split for the voice', () => {
  const tokens = [{ s: '令和', r: 'れいわ' }, { s: '8', r: 'はち' }, { s: '年', r: 'ねん' }, { s: 'に', r: 'に' }];
  assert.equal(core.voiceText(tokens), '令和8ねんに');
  assert.equal(core.voiceText(tokens, '', (t) => t.s === '令和'), 'れいわ8ねんに');
  assert.deepEqual(core.splitSentences('ああ、そうですね。大正時代です！どう思います？'), ['ああ、そうですね。', '大正時代です！', 'どう思います？']);
});

/* ---- audio */
test('pitch · the tracker finds a median within 150–260 Hz on the shipped Kore clip 003', () => {
  const ffmpeg = [process.env.FFMPEG, '/opt/homebrew/bin/ffmpeg', 'ffmpeg'].find((path) => path && (path === 'ffmpeg' || existsSync(path)));
  const clip = resolve(CORRIDOR, 'audio/narration/kore/jawiki_5294446-003.m4a');
  const raw = execFileSync(ffmpeg, ['-v', 'error', '-i', clip, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 64 * 1024 * 1024 });
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const summary = core.pitchSummary(core.pitchTrack(pcm, 16000));
  assert.ok(summary.median >= 150 && summary.median <= 260, `median ${summary.median}`);
  assert.ok(summary.voicedShare > 0.3 && summary.voicedShare < 0.8, `voiced share ${summary.voicedShare}`);
  near(pcm.length / 16000, 6.6, 0.1, 'clip seconds');
});
test('pitch · the drawn line drops octave slips and stray frames, and keeps the contour', () => {
  const f0 = [0, 200, 202, 204, 500, 206, 208, 0, 0, 180, 0, 0, 220, 222, 224, 226, 113, 228, 0];
  const line = core.smoothPitch(f0);
  assert.equal(line[4], 0, 'the 500 Hz slip is gone');
  assert.equal(line[16], 0, 'the octave-down slip is gone');
  assert.equal(line[9], 0, 'a one-frame run is gone');
  assert.ok(line.slice(1, 4).every((v) => v >= 200 && v <= 206) && line.slice(12, 16).every((v) => v >= 220 && v <= 228), JSON.stringify(line));
});
test('resample · 48 kHz → 16 kHz keeps the take\'s length and a tone\'s pitch', () => {
  const seconds = 2.5, from = 48000, to = 16000;
  const tone = Float32Array.from({ length: seconds * from }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / from) * 0.5);
  const out = core.resample(tone, from, to);
  assert.equal(out.length, seconds * to);
  const summary = core.pitchSummary(core.pitchTrack(out, to));
  near(summary.median, 220, 6, 'tone pitch after resampling');
  assert.equal(core.resample(Float32Array.from({ length: 44100 }), 44100, 16000).length, 16000);
});
test('wav · the header is a 16-bit mono RIFF at the given rate; PCM answers wrap the same way', () => {
  const wav = core.wavFromInt16(core.floatToInt16(new Float32Array(16000)), 16000);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
  assert.equal(new DataView(wav.buffer).getUint32(4, true), 36 + 32000);
  assert.deepEqual(core.readWavHeader(wav), { format: 1, channels: 1, sampleRate: 16000, bits: 16, dataBytes: 32000, samples: 16000, seconds: 1 });
  const pcm = new Uint8Array(48000);
  assert.equal(core.readWavHeader(core.wavFromPcm16Bytes(pcm, 24000)).seconds, 1);
  assert.equal(core.pcmRate('audio/L16;codec=pcm;rate=24000'), 24000);
  assert.deepEqual([...core.floatToInt16(Float32Array.from([1, -1, 0, 2]))], [32767, -32768, 0, 32767]);
});
test('base64 · round trips bytes of every length', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 1000]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.deepEqual(core.base64ToBytes(core.bytesToBase64(bytes)), bytes);
    assert.equal(core.bytesToBase64(bytes), Buffer.from(bytes).toString('base64'));
  }
});

/* ---- cost: §3.4's arithmetic from the published rates */
test('cost · an hour is ≈ $0.95 in the 3.1 voice he heard, ≈ $0.53 in 3.8 Flash TTS (the lock) this year, ≈ $0.87 from 2027', () => {
  near(core.hourEstimate('gemini-3.1-flash-tts-preview', core.EARS_MODEL, new Date('2026-10-17')), 0.95, 0.005, '3.1 hour');
  near(core.hourEstimate(core.VOICE_LOCK.model, core.EARS_MODEL, new Date('2026-10-17')), 0.533, 0.005, 'the lock\'s hour');
  near(core.hourEstimate('gemini-3.8-flash-tts', core.EARS_MODEL, new Date('2026-10-17')), 0.533, 0.005, '3.8 hour');
  near(core.hourEstimate('gemini-3.8-flash-tts', core.EARS_MODEL, new Date('2027-02-01')), 0.875, 0.005, '3.8 hour, 2027');
});
test('cost · one turn\'s usage × the published rates; the meter rolls by month; the cap holds', () => {
  const brain = { promptTokenCount: 3480, candidatesTokenCount: 350, promptTokensDetails: [{ modality: 'TEXT', tokenCount: 3000 }, { modality: 'AUDIO', tokenCount: 480 }] };
  near(core.usageCost(core.EARS_MODEL, brain), (3480 * 0.30 + 350 * 2.50) / 1e6, 1e-12, 'brain');
  const voice = { promptTokenCount: 80, candidatesTokenCount: 375 };
  near(core.usageCost('gemini-3.1-flash-tts-preview', voice), (80 * 1.00 + 375 * 20.00) / 1e6, 1e-12, 'voice, 3.1');
  near(core.usageCost('gemini-3.8-flash-tts', voice, new Date('2026-10-17')), (80 * 0.50 + 375 * 9.00) / 1e6, 1e-12, 'voice, 3.8 in 2026');
  near(core.usageCost('gemini-3.8-flash-tts', voice, new Date('2027-01-02')), (80 * 1.00 + 375 * 18.00) / 1e6, 1e-12, 'voice, 3.8 from 2027');
  const when = new Date('2026-10-17T12:00:00');
  let spend = core.addSpend({ v: 1, month: '2026-09', usd: 9, cap: 0.01 }, 0.004, when);
  assert.deepEqual(spend, { v: 1, month: '2026-10', usd: 0.004, cap: 0.01 });
  assert.equal(core.spendAllows(spend, when), true);
  spend = core.addSpend(spend, 0.007, when);
  assert.equal(core.spendAllows(spend, when), false, 'past the cap, no more turns');
  assert.equal(core.spendAllows({ v: 1, month: '2026-10', usd: 0, cap: null }, when), false, 'no cap set, no turn');
});

/* ---- the notebook and the archive */
test('notebook · the notes are the fold of add and remove rows; a removal folds into the next prompt', () => {
  const rows = [
    { ts: 1, content: JSON.stringify({ op: 'add', id: 'a', text: '家を設計中' }) },
    { ts: 2, content: JSON.stringify({ op: 'add', id: 'b', text: '朝に鐘を鳴らす' }) },
    { ts: 3, content: JSON.stringify({ op: 'remove', id: 'a' }) },
    { ts: 4, content: 'not json' },
  ];
  assert.deepEqual(core.foldNotes(rows).map((n) => n.id), ['b']);
  const system = core.buildSystemInstruction({ scene: core.SCENE_TEMPLATES[0], notes: core.foldNotes(rows) });
  assert.ok(system.includes('朝に鐘を鳴らす') && !system.includes('家を設計中'));
});
test('archive · past conversations group by session; openings are remembered for twelve', () => {
  const rows = [
    { surface: 'speak', role: 'assistant', content: 'こんにちは。', ts: 10, contextRef: 'speak:s1' },
    { surface: 'speak', role: 'app', content: JSON.stringify({ kind: 'opening', text: 'こんにちは。', scene: 'free' }), ts: 10, contextRef: 'speak:s1' },
    { surface: 'speak', role: 'user', content: 'はい。', ts: 20, contextRef: 'speak:s1' },
    { surface: 'chat', role: 'user', content: 'other', ts: 30 },
  ];
  const sessions = core.pastSessions(rows);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].lines.length, 2);
  assert.equal(sessions[0].scene, 'free');
  assert.deepEqual(core.recentOpenings(rows), ['こんにちは。']);
});

/* ---- the floor under every teacher: whose words these are, what the tutor was given, what a mark points at */
const LINE = (text) => ({ text, tokens: [{ s: text, b: text, r: text }] });
test('floor · a typed line stays as it was written, whatever the tutor sends back as "heard"', () => {
  const typed = '昨日、駅へ友達を会いました。';
  const turn = core.parseTurn({ heard: '昨日、駅で友達に会いました。', reply: LINE('いいですね。') }, { typed });
  assert.equal(turn.heard, typed);
  const long = 'あ'.repeat(core.TYPED_LIMIT);
  assert.equal(core.parseTurn({ heard: long, reply: LINE('はい。') }, { typed: long })?.heard, long, 'a long line is not refused for its echo');
  assert.equal(core.parseTurn({ heard: 'はい', reply: LINE('はい。') }).heard, 'はい', 'a spoken line is still the one heard');
});
test('floor · a typed turn ignores the model reading and keeps each used word once', () => {
  const data = { heardKana: 'がっこう', used: ['学校', '会社', '会社'], reply: LINE('はい。') };
  const school = { word: '学校', reading: 'がっこう' };
  const turn = core.parseTurn(data, { typed: '会社に行った。' });
  assert.equal(core.standsInLine(school, turn), false);
  assert.equal(turn.heardKana, '');
  assert.equal(core.standsInLine({ word: '会社', reading: 'かいしゃ' }, turn), true);
  assert.deepEqual(turn.used, ['学校', '会社']);
  assert.equal(core.standsInLine(school, core.parseTurn(data)), true, 'spoken turns still use the transcribed reading');
});
test('floor · a correction must point at letters that stand in the line; an invented one is dropped, never recorded', () => {
  const corrections = [
    { wrong: '雨が食べる', right: '雨が降る', code: 'collocation', subject: '雨', subjectType: 'word' },
    { wrong: ' 友達を ', right: '友達に', code: 'particle-drop', subject: '友達', subjectType: 'word' },
  ];
  const line = '駅で友達を会いました。';
  for (const turn of [core.parseTurn({ heard: line, reply: LINE('はい。'), corrections }), core.parseTurn({ heard: '', reply: LINE('はい。'), corrections }, { typed: line })])
    assert.deepEqual(turn.corrections.map((c) => c.right), ['友達に']);
  assert.equal(core.parseTurn({ heard: '駅で友達に会いました。', reply: LINE('はい。'), corrections }, { typed: '駅で友達に会いました。' }).corrections.length, 0);
});
test('floor · "used" counts only a word that stands in the line, in any of its forms', () => {
  const says = (word, reading, heard, heardKana = '') => core.standsInLine({ word, reading }, { heard, heardKana });
  assert.equal(says('食べる', 'たべる', 'もう食べました。'), true);
  assert.equal(says('食べる', 'たべる', 'もうたべました。'), true);
  assert.equal(says('内閣', 'ないかく', '新しい内閣です。'), true);
  assert.equal(says('内閣', 'ないかく', '新しい政府です。'), false);
  assert.equal(says('加工', 'かこう', '……', 'しんじゅのかこうです'), true);
  assert.equal(says('しっかり', '', 'しっかり休みました。'), true);
  assert.equal(says('しっかり', '', 'ゆっくり休みました。'), false);
});
test('floor · nothing written is cut without a word: a line fits whole or is refused', () => {
  const essay = '駅まで歩きました。'.repeat(120).slice(0, 1000);
  const sent = core.buildTurnRequest({ system: 'S', typed: essay }).contents.at(-1).parts[0].text;
  assert.ok(sent.includes(JSON.stringify(essay)), 'a thousand characters arrive as a thousand');
  assert.throws(() => core.buildTurnRequest({ system: 'S', typed: 'あ'.repeat(core.TYPED_LIMIT + 1) }), /typed-too-long/u);
  const later = core.buildTurnRequest({ system: 'S', history: [{ who: 'me', text: essay }], typed: 'はい' });
  assert.equal(later.contents[0].parts[0].text, essay, 'and are still whole in the next turn');
});
test('floor · the tutor has the whole article where the app may send it, and is told so where it has only a part', () => {
  const text = `${'この町には古い橋があります。'.repeat(80)}ただし、今は渡れません。`;
  const own = core.articleScene({ id: 'a', title: '橋', text, whole: true });
  assert.equal(own.source.extent, 'whole');
  assert.ok(own.source.text.endsWith('ただし、今は渡れません。'));
  assert.doesNotMatch(core.buildSystemInstruction({ scene: own }), /PART:/u);
  const other = core.articleScene({ id: 'b', title: '橋', text });
  assert.equal(other.source.extent, 'beginning');
  assert.ok(other.source.text.length <= 700, 'no more leaves the device than before');
  assert.match(core.buildSystemInstruction({ scene: other }), /PART: .*beginning/u);
  assert.equal(core.articleScene({ id: 'c', title: '橋', text: '短い。' }).source.extent, 'whole');
  const bare = core.articleScene({ id: 'd', title: '橋', text: '' });
  assert.equal(bare.source.extent, 'title');
  assert.match(core.buildSystemInstruction({ scene: bare }), /PART: .*title/u);
});
test('floor · a scene fits any learner: no subject is chosen for them, and the prompt gives them no gender', () => {
  const field = core.SCENE_TEMPLATES.filter((s) => s.kind === 'field');
  assert.deepEqual(field.map((s) => s.id), ['field-explain']);
  for (const scene of [...core.SCENE_TEMPLATES, core.articleScene({ id: 'a', title: '橋', text: '短い。' })]) {
    const system = core.buildSystemInstruction({ scene, plants: [{ word: '橋', reading: 'はし' }], notes: [{ text: '犬がいる' }] });
    assert.doesNotMatch(system, /\b(?:he|him|his|himself)\b/iu, scene.id);
  }
  assert.doesNotMatch(JSON.stringify(core.buildTurnRequest({ system: '', typed: 'はい' }).contents), /\bhe\b/iu);
});

test('floor · typed punctuation and boundary spaces survive both the request and the reply', () => {
  const typed = '　友達と会いました。  ';
  const turn = core.parseTurn({ heard: typed.trim(), reply: LINE('はい。') }, { typed });
  assert.equal(turn.heard, typed);
  const next = core.buildTurnRequest({ system: 'S', history: [{ who: 'me', text: turn.heard }] });
  assert.equal(next.contents[0].parts[0].text, typed);
});

test('floor · a model reading cannot supply a missing word for a typed turn, or count a repeat as independent use', () => {
  const raw = { heard: '加工です。', heardKana: 'かこうです', reply: LINE('はい。'), used: ['加工', '加工'] };
  const turn = core.parseTurn(raw, { typed: '別の話です。' });
  assert.equal(core.standsInLine({ word: '加工', reading: 'かこう' }, turn), false);
  assert.deepEqual(core.parseTurn(raw, { mode: 'sayit' }).used, []);
  assert.deepEqual(core.parseTurn(raw).used, ['加工']);
  assert.equal(core.standsInLine({ word: '加工', reading: 'かこう' }, core.parseTurn(raw)), true);
});
test('floor · sharing a kanji with a planted verb is not enough, but inflections keep their stem', () => {
  const used = (word, reading, heard) => core.standsInLine({ word, reading }, { heard });
  assert.equal(used('食べる', 'たべる', '食事の時間です。'), false);
  assert.equal(used('書く', 'かく', '図書館です。'), false);
  assert.equal(used('食べる', 'たべる', '食べました。'), true);
  assert.equal(used('書く', 'かく', '書きました。'), true);
  assert.equal(used('書く', 'かく', '書いた。'), true);
});

test('floor · the everyday forms of a verb or an adjective are its use, and a noun that shares its kanji is not', () => {
  const used = (word, reading, heard, heardKana = '') => core.standsInLine({ word, reading }, { heard, heardKana });
  for (const [word, reading, ...lines] of [
    ['行く', 'いく', '学校に行った。', '行ってから話す。', '明日行こう。', '行けばいい。', '行きたい。'],
    ['食べる', 'たべる', '食べよう。', '食べれば', '寿司が食べられる。', '食べながら話す。', 'すしをたべられる。'],
    ['飲む', 'のむ', '飲めない。', '飲んだ。', '飲もう。'],
    ['帰る', 'かえる', '帰った。', '帰ろう。', '帰りたい。', '帰らず'],
    ['勉強する', 'べんきょうする', '勉強しました。', '勉強をした。', '勉強できない。'],
    ['高い', 'たかい', '高ければ', '高くありません。', '高かった。'],
  ]) for (const line of lines) assert.equal(used(word, reading, line), true, `${word} · ${line}`);
  for (const [word, reading, line] of [
    ['食べる', 'たべる', '食事をした。'], ['食べる', 'たべる', '食べ物です。'], ['休む', 'やすむ', '休みの日です。'],
    ['飲む', 'のむ', 'そのもう一つです。'], ['勉強する', 'べんきょうする', '勉強が好きです。'], ['行く', 'いく', '銀行です。'],
  ]) assert.equal(used(word, reading, line), false, `${word} · ${line}`);
  // the word comes from the model: whatever it writes is text, never a pattern
  assert.equal(used('(する', '', '何かした。'), false);
});
test('floor · a correction whose word is not in the line is still shown, and says nothing of that word', () => {
  const typed = '明日学校を行こう。';
  const [seen] = core.parseTurn({ corrections: [{ wrong: '学校を', right: '学校に', code: 'particle-drop', subject: '太陽', subjectType: 'word' }], reply: LINE('はい。') }, { typed }).corrections;
  assert.deepEqual([seen.wrong, seen.right, seen.subjectType], ['学校を', '学校に', '']);
});
test('floor · a line typed in Say it is compared by its sound, whichever way it is written', () => {
  const data = { heardKana: 'わたしはがくせいです', reply: LINE('はい。'), used: ['学生'] };
  const turn = core.parseTurn(data, { mode: 'sayit', typed: 'わたしは学生です' });
  assert.equal(turn.heardKana, 'わたしはがくせいです');
  assert.deepEqual(turn.used, []);
});

test('floor · quoting a real phrase cannot attach a miss to an unrelated dictionary word', () => {
  const correction = (wrong, right, subject) => ({ wrong, right, subject, subjectType: 'word', code: 'collocation' });
  const heard = '会社を勤めています。友達と働いています。';
  const corrections = [
    correction('会社を', '会社に', '太陽'),
    correction('会社を', '会社に', '勤める'),
    correction('働いています', '勤めています', '勤める'),
    correction('友達', ' ', '友達'),
  ];
  for (const options of [{ typed: heard }, {}]) {
    const turn = core.parseTurn({ heard, corrections, reply: LINE('はい。') }, options);
    assert.equal(turn.corrections.some((c) => c.subject === '太陽' && c.subjectType), false);
    assert.equal(turn.corrections.some((c) => !c.right.trim()), false);
    assert.ok(turn.corrections.some((c) => c.subject === '勤める' && c.subjectType === 'word'));
  }
  // A correction can supply a dictionary form absent from the original line.
  const fixed = core.parseTurn({ heard: '会社で働いています。', corrections: [corrections[2]], reply: LINE('はい。') });
  assert.equal(fixed.corrections[0].subjectType, 'word');
});

const failed = results.filter((r) => !r.pass).length;
console.log(`\ntest-speak-core: ${results.length - failed}/${results.length} passed`);
process.exitCode = failed;
