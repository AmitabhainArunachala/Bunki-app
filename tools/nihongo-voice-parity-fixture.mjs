/**
 * Writes tools/fixtures/nihongo-voice-parity.json: the voice Nihongo Study's own Worker answers for each of 280
 * requests, produced by EXECUTING its code at a pinned commit, never by restating its rule.
 *
 *   node tools/nihongo-voice-parity-fixture.mjs --repo <a nihongo-srs checkout> [--commit <sha>] [--check]
 *
 * The checkout is only read: `git archive <commit> sync/worker client` is unpacked into a temporary folder, one
 * export line is appended to that copy of sync/worker/speak-audio.mjs (its internal parseSpeakRequest), and every
 * request is a real Request through that function with the production vars of sync/worker/wrangler.prod.jsonc
 * (NSRS_AUDIO_PROFILE, NSRS_AUDIO_VOICES). The voice it returns is the voice Nihongo Study speaks that request in.
 * --check rebuilds and compares with the kept fixture instead of writing it.
 *
 * Bunki's route must agree on every row: tools/voice-four.test.mjs.
 */
/* global process, Request, URL, console */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const DEFAULT_COMMIT = '84d2ad08d27d042871bddc7f7ec67e689ce1be42';
const FIXTURE = fileURLToPath(new URL('./fixtures/nihongo-voice-parity.json', import.meta.url));
const arg = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : null;
};
const repo = arg('--repo');
const commit = arg('--commit') || DEFAULT_COMMIT;
if (!repo || !/^[0-9a-f]{40}$/.test(commit)) {
  console.error(
    'usage: node tools/nihongo-voice-parity-fixture.mjs --repo <nihongo-srs checkout> [--commit <sha>] [--check]',
  );
  process.exit(2);
}

/** A seeded stream of hex, so the same commit always yields the same fixture. */
function* stream(seed) {
  let state = seed;
  for (;;) {
    state = createHash('sha256').update(state).digest('hex');
    yield state;
  }
}
const hexes = stream('bunki-four-voices-parity');
const hex = (n) => {
  let out = '';
  while (out.length < n) out += hexes.next().value;
  return out.slice(0, n);
};
// a card id with at least one letter: twelve digits alone read like a pairing code to the pre-push scan
const cardHex = () => {
  for (;;) {
    const id = hex(12);
    if (/[a-f]/u.test(id)) return id;
  }
};

const WORDS = [
  '猫',
  '犬',
  '電話',
  '勉強',
  '図書館',
  '雨',
  '桜',
  '新幹線',
  '約束',
  '景色',
  '経済',
  '選挙',
  '内閣',
  '天気',
  '朝ご飯',
  '自転車',
  '大学',
  '映画',
  '友達',
  '季節',
];
const SENTENCES = [
  '今日はいい天気ですね。',
  '駅まで歩いて十分です。',
  '新しい内閣が発足した。',
  '雨が降りそうだ。',
  '彼は毎朝ジョギングをする。',
  '図書館で本を借りました。',
  '桜が満開になった。',
  '明日は早く起きなければならない。',
  '電車が遅れている。',
  'この店のラーメンは美味しい。',
];

function cases() {
  const rows = [];
  const letters = 'vgwkr';
  // 80 card GUIDs sent as cardGuid (the shape Nihongo Study's card player sends)
  for (let i = 0; i < 80; i += 1)
    rows.push({ kind: 'card-guid', cardGuid: `nsrs-${letters[i % letters.length]}-${cardHex()}` });
  // 40 card voice keys: card:<guid> seeds from the bare GUID
  for (let i = 0; i < 40; i += 1)
    rows.push({
      kind: 'card-key',
      voiceKey: `card:nsrs-${letters[(i + 2) % letters.length]}-${cardHex()}`,
    });
  // the four GUIDs of Nihongo Study's own test table (one per roster slot)
  for (const guid of [
    'nsrs-v-a4c123b1612d',
    'nsrs-v-216fdaeeb975',
    'nsrs-v-d272d1371c17',
    'nsrs-v-149d439536b3',
  ])
    rows.push({ kind: 'card-guid', cardGuid: guid });
  // voice keys of every other kind, in the shapes Bunki sends
  for (const word of WORDS) rows.push({ kind: 'word-key', voiceKey: `word:${word}` });
  for (let i = 0; i < 20; i += 1)
    rows.push({ kind: 'word-key', voiceKey: `word:card.${hex(7)}.${hex(6)}` });
  for (let i = 0; i < 10; i += 1)
    rows.push({ kind: 'word-key', voiceKey: `word:ear.reader.${hex(10)}` });
  for (const id of [
    'jawiki:5294446',
    'bunki-read-n3-honda-quarter',
    'bunki-read-n3-transistor-class',
  ])
    rows.push({ kind: 'article-key', voiceKey: `article:${id}` });
  for (let i = 0; i < 27; i += 1)
    rows.push({ kind: 'article-key', voiceKey: `article:jawiki:${parseInt(hex(7), 16)}` });
  for (let i = 0; i < 10; i += 1) rows.push({ kind: 'conv-key', voiceKey: `conv:tutor-${hex(8)}` });
  rows.push({ kind: 'record-key', voiceKey: 'record:selection' });
  for (let i = 0; i < 5; i += 1) rows.push({ kind: 'record-key', voiceKey: `record:${hex(16)}` });
  // 60 plain requests: no voice key and no card, so the input key is the seed
  for (let i = 0; i < 60; i += 1) {
    const text =
      i < SENTENCES.length ? SENTENCES[i] : `${WORDS[i % WORDS.length]}について${i}回話した。`;
    rows.push({ kind: 'plain', text });
  }
  return rows;
}

const root = mkdtempSync(join(tmpdir(), 'nihongo-voice-parity-'));
try {
  const archive = execFileSync(
    'git',
    ['-C', repo, 'archive', '--format=tar', commit, 'sync/worker', 'client'],
    {
      maxBuffer: 512 * 1024 * 1024,
    },
  );
  execFileSync('tar', ['-x', '-C', root], { input: archive });
  const worker = join(root, 'sync/worker/speak-audio.mjs');
  appendFileSync(worker, '\nexport { parseSpeakRequest as __parseSpeakRequest };\n');
  const { __parseSpeakRequest } = await import(pathToFileURL(worker).href);
  const { createSpeechInput } = await import(
    pathToFileURL(join(root, 'client/audio/speech-input.mjs')).href
  );
  const { SPEAK_PROFILE } = await import(
    pathToFileURL(join(root, 'client/audio/speak-keys.mjs')).href
  );
  const jsonc = readFileSync(join(root, 'sync/worker/wrangler.prod.jsonc'), 'utf8').replace(
    /^\s*\/\/.*$/gmu,
    '',
  );
  const vars = JSON.parse(jsonc).vars;
  const env = {
    NSRS_AUDIO_PROFILE: vars.NSRS_AUDIO_PROFILE,
    NSRS_AUDIO_VOICES: vars.NSRS_AUDIO_VOICES,
  };
  const roster = JSON.parse(vars.NSRS_AUDIO_VOICES);

  const rows = [];
  for (const row of cases()) {
    const text = row.text || '今日はいい天気ですね。';
    const input = createSpeechInput({
      segments: [{ language: 'ja', text, pronunciationDirectives: [] }],
      profile: SPEAK_PROFILE,
    });
    const body = {
      format: input.format,
      version: input.version,
      inputKey: input.inputKey,
      segments: input.segments,
      profile: input.profile,
    };
    if (row.voiceKey) body.voiceKey = row.voiceKey;
    if (row.cardGuid) body.cardGuid = row.cardGuid;
    const url = new URL('https://nihongo.example/v1/audio/speak');
    const request = new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const parsed = await __parseSpeakRequest(request, url, env);
    if (parsed.error)
      throw new Error(`Nihongo Study refused ${JSON.stringify(row)}: ${parsed.error.status}`);
    rows.push({
      ...row,
      ...(row.kind === 'plain' ? { inputKey: input.inputKey } : {}),
      voice: parsed.voiceId,
    });
  }
  const fixture = {
    format: 'bunki-nihongo-voice-parity/v1',
    source: {
      repository: 'nihongo-srs',
      commit,
      path: 'sync/worker/speak-audio.mjs',
      function: 'parseSpeakRequest (voiceFor), executed through a real Request',
      vars: 'sync/worker/wrangler.prod.jsonc NSRS_AUDIO_PROFILE, NSRS_AUDIO_VOICES',
    },
    roster,
    profileVoice: JSON.parse(vars.NSRS_AUDIO_PROFILE).voice,
    rows,
  };
  const text = `${JSON.stringify(fixture, null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const kept = readFileSync(FIXTURE, 'utf8');
    if (kept !== text) {
      console.error('the kept fixture differs from what Nihongo Study answers at this commit');
      process.exit(1);
    }
    console.log(`fixture matches: ${rows.length} rows`);
  } else {
    writeFileSync(FIXTURE, text);
    const seen = Object.fromEntries(
      roster.map((voice) => [voice, rows.filter((row) => row.voice === voice).length]),
    );
    console.log(`wrote ${rows.length} rows`, seen);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
