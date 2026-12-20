/* global process, URL, Request, Response, Buffer, setTimeout */
/**
 * The four voices (2026-12-20). The owner agreed on four voices for all Japanese speech, Sakura, Asahi, Aki and
 * Takumi, each thing always in the same one, and asked: "isn't the whole point that the SRS Nihongo study engine is the
 * SAME ENGINE AND SRS SETUP verbatim, in the Nihongo study app as it is in Bunki??" These checks prove that Bunki's own
 * voice route (services/voice/speak.mjs) chooses the voice exactly as Nihongo Study's Worker does:
 *  - parity: 280 requests whose voices were produced by EXECUTING Nihongo Study's own code at a pinned commit
 *    (tools/nihongo-voice-parity-fixture.mjs writes tools/fixtures/nihongo-voice-parity.json); the route agrees on
 *    every one, and a route with two voices swapped, or another hash, disagrees (planted faults);
 *  - each kind of request: the key it sends, and one voice for everything said in one thing;
 *  - no clip in the wrong voice: a clip kept before (all Sakura) is never the answer for another voice, on the server
 *    and in the browser's store;
 *  - nothing names or uses a voice outside the four; the lock lists the same four, in the same order.
 * The provider is always a stand-in: nothing here reaches fal, reads a key or makes a sound.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import * as speak from '../services/voice/speak.mjs';
import { silentMp3 } from '../services/voice/test-support.mjs';
import { createSpeechInput } from '../prototypes/corridor/modules/nihongo-speech/audio/speech-input.mjs';
import { SPEAK_PROFILE } from '../prototypes/corridor/modules/nihongo-speech/audio/speak-keys.mjs';
import {
  isVoiceKey as nihongoIsVoiceKey,
  voiceSeed as nihongoVoiceSeed,
} from '../prototypes/corridor/modules/nihongo-speech/audio/speech-text.mjs';
import { voiceKeyOf } from '../prototypes/corridor/modules/voice-seam.mjs';
import { cardVoiceKey } from '../prototypes/corridor/modules/voice-layer.mjs';
import {
  appVoiceEndpoint,
  createVoiceClient,
} from '../prototypes/corridor/modules/voice-client.mjs';
import { createStudyVoiceBridge } from '../prototypes/corridor/modules/shared-study-voice.mjs';
import { CLIP_DB, CLIP_STORE_VERSION } from '../prototypes/corridor/modules/voice-clip-store.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const fixture = JSON.parse(read('tools/fixtures/nihongo-voice-parity.json'));
const lock = JSON.parse(read('prototypes/corridor/audio/voice-lock.json'));
const narration = JSON.parse(read('prototypes/corridor/audio/article-narration.json'));
const APP = 'https://test.example.workers.dev';
const NAMES = ['Sakura', 'Asahi', 'Aki', 'Takumi'];
const nameOf = (voice) => NAMES[speak.VOICE_ROSTER.indexOf(voice)] || `outside:${voice}`;
const noNetwork = () => {
  throw new Error('a check reached the network');
};

/** A stand-in for fal that records the voice each new clip was asked in. */
function provider() {
  const asked = [];
  return {
    asked,
    synthesize: async (text, { key, voice } = {}) => {
      asked.push({ text, voice, keyGiven: typeof key === 'string' && key.length > 0 });
      return { bytes: silentMp3(200), contentType: 'audio/mpeg' };
    },
  };
}
const routeOf = (mod = speak, options = {}) => {
  const stand = provider();
  const route = mod.createSpeakRoute({
    falKey: () => 'stand-in-not-a-key-0000',
    synthesize: stand.synthesize,
    fetch: noNetwork,
    ...options,
  });
  return { route, asked: stand.asked };
};
const post = (body) =>
  new Request(`${APP}${speak.SPEAK_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: APP },
    body: JSON.stringify(body),
  });
/** A request body as Bunki's clients build it: Nihongo Study's createSpeechInput and approved profile. */
function bodyFor({ text = '今日はいい天気ですね。', voiceKey, cardGuid } = {}) {
  const input = createSpeechInput({
    segments: [{ language: 'ja', text, pronunciationDirectives: [] }],
    profile: SPEAK_PROFILE,
  });
  return {
    format: input.format,
    version: input.version,
    inputKey: input.inputKey,
    segments: input.segments,
    profile: input.profile,
    ...(voiceKey ? { voiceKey } : {}),
    ...(cardGuid ? { cardGuid } : {}),
  };
}
const voiceOf = async (route, body) => {
  const response = await route(post(body));
  assert.equal(
    response.status,
    200,
    `the route refused ${JSON.stringify(body.voiceKey || body.cardGuid)}`,
  );
  return response.headers.get('x-nsrs-audio-voice-id');
};

/** Every fixture row through a route of `mod`: the rows whose answered voice is not Nihongo Study's. */
async function parityMisses(mod) {
  const { route, asked } = routeOf(mod);
  const misses = [];
  for (const row of fixture.rows) {
    const body = bodyFor(row);
    if (row.kind === 'plain')
      assert.equal(body.inputKey, row.inputKey, 'Bunki builds the input key Nihongo Study built');
    const before = asked.length;
    const response = await route(post(body));
    const answered = response.headers.get('x-nsrs-audio-voice-id');
    // a new clip is made in the voice answered; a kept one was made in it before (its name carries the voice)
    const made = asked.length > before ? asked.at(-1).voice : answered;
    if (response.status !== 200 || answered !== row.voice || made !== row.voice)
      misses.push({ row, status: response.status, answered, made });
  }
  return misses;
}

/** speak.mjs with one planted fault, written beside nothing (it imports nothing) and imported fresh. */
async function mutant(from, to) {
  const source = read('services/voice/speak.mjs');
  assert.equal(
    source.split(from).length,
    2,
    `the planted fault's anchor is in speak.mjs once: ${from}`,
  );
  const dir = mkdtempSync(join(tmpdir(), 'voice-four-mutant-'));
  const file = join(dir, 'speak.mjs');
  writeFileSync(file, source.replace(from, to));
  try {
    return await import(`${pathToFileURL(file).href}?${Date.now()}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ parity with Nihongo Study */

test('the fixture was produced by Nihongo Study at a pinned commit: 280 rows, every kind of seed, all four voices', () => {
  assert.equal(fixture.format, 'bunki-nihongo-voice-parity/v1');
  assert.match(fixture.source.commit, /^[0-9a-f]{40}$/);
  assert.equal(fixture.source.commit, '84d2ad08d27d042871bddc7f7ec67e689ce1be42');
  assert.equal(fixture.source.path, 'sync/worker/speak-audio.mjs');
  assert.ok(fixture.rows.length >= 200);
  const kinds = new Set(fixture.rows.map((row) => row.kind));
  for (const kind of [
    'card-guid',
    'card-key',
    'word-key',
    'article-key',
    'conv-key',
    'record-key',
    'plain',
  ])
    assert.ok(kinds.has(kind), kind);
  for (const voice of fixture.roster)
    assert.ok(
      fixture.rows.filter((row) => row.voice === voice).length >= 40,
      `few rows in ${voice}`,
    );
  // the four GUIDs of Nihongo Study's own test table land on its four roster slots, in order
  const table = [
    'nsrs-v-a4c123b1612d',
    'nsrs-v-216fdaeeb975',
    'nsrs-v-d272d1371c17',
    'nsrs-v-149d439536b3',
  ];
  assert.deepEqual(
    table.map((guid) => fixture.rows.find((row) => row.cardGuid === guid)?.voice),
    fixture.roster,
  );
});

test('the route is Nihongo Study: same roster, same order, same profile voice, the same voice for all 280 requests', async () => {
  assert.deepEqual([...speak.VOICE_ROSTER], fixture.roster);
  assert.equal(speak.VOICE_ID, fixture.profileVoice);
  const misses = await parityMisses(speak);
  assert.deepEqual(misses, []);
});

test('planted faults: two voices swapped in the roster, or another hash, and the parity check fails', async () => {
  const swapped = await mutant(
    "  'GKDaBI8TKSBJVhsCLD6n',\n  'ngvNHfiCrXLPAHcTrZK1',",
    "  'ngvNHfiCrXLPAHcTrZK1',\n  'GKDaBI8TKSBJVhsCLD6n',",
  );
  const swappedMisses = await parityMisses(swapped);
  assert.ok(swappedMisses.length > 50, `a swapped roster missed only ${swappedMisses.length}`);
  const rehashed = await mutant(
    'parseInt(hash.slice(0, 8), 16)',
    'parseInt(hash.slice(8, 16), 16)',
  );
  const rehashedMisses = await parityMisses(rehashed);
  assert.ok(rehashedMisses.length > 50, `another hash missed only ${rehashedMisses.length}`);
  // and a card key that seeds from itself instead of its bare GUID
  const seeded = await mutant("key.startsWith('card:') ? key.slice('card:'.length) : key", 'key');
  const seededMisses = await parityMisses(seeded);
  assert.ok(seededMisses.length >= 20 && seededMisses.every(({ row }) => row.kind === 'card-key'));
});

test("the voice key check and the seed are Nihongo Study's own, key for key", () => {
  const keys = [
    'card:nsrs-v-a4c123b1612d',
    'card:nsrs-v-A4C123B1612D',
    'card:x',
    'word:猫',
    'word:',
    ':猫',
    'word:a b',
    'article:jawiki:5294446',
    'conv:tutor-open',
    'record:selection',
    'other:x',
    `word:${'あ'.repeat(120)}`,
    `word:${'あ'.repeat(121)}`,
    `word:${'a'.repeat(124)}`,
    'word:\u0007',
    'article:jawiki 1',
    42,
    null,
    '',
  ];
  for (const key of keys) {
    assert.equal(speak.isVoiceKey(key), nihongoIsVoiceKey(key), String(key));
    if (nihongoIsVoiceKey(key)) assert.equal(speak.voiceSeed(key), nihongoVoiceSeed(key));
  }
});

test('a body Nihongo Study refuses has no voice here either: a malformed key or card, both at once, no input key', async () => {
  const { route, asked } = routeOf();
  for (const extra of [
    { voiceKey: 'word: x' },
    { voiceKey: 'nope' },
    { cardGuid: 'card-one' },
    { voiceKey: 'word:猫', cardGuid: 'nsrs-v-a4c123b1612d' },
  ]) {
    const response = await route(post({ ...bodyFor(), ...extra }));
    assert.deepEqual(
      [response.status, (await response.json()).error],
      [400, 'speech-input-invalid'],
    );
  }
  const { inputKey, ...keyless } = bodyFor();
  assert.ok(inputKey);
  assert.equal((await route(post(keyless))).status, 400);
  // the client still may not choose the voice: the profile must be the approved one
  const chosen = await route(
    post({
      ...bodyFor({ voiceKey: 'word:猫' }),
      profile: { ...SPEAK_PROFILE, voice: speak.VOICE_ROSTER[1] },
    }),
  );
  assert.deepEqual([chosen.status, (await chosen.json()).error], [400, 'profile-not-approved']);
  assert.equal(asked.length, 0, 'nothing was asked of the provider');
});

/* ------------------------------------------------------------------ each kind of request */

test('an article: every sentence and a word tapped in it send article:<id>, one voice; twelve articles show all four', async () => {
  const { route } = routeOf();
  const voicesSeen = new Set();
  const sentences = [
    '新しい内閣が発足した。',
    '首相は記者会見を開いた。',
    '閣僚の顔ぶれが発表された。',
    '内閣',
  ];
  for (let n = 0; n < 12; n += 1) {
    const id = `jawiki:${1000 + n * 7}`;
    const key = voiceKeyOf('article', id);
    assert.equal(key, `article:${id}`);
    const voices = new Set();
    for (const text of sentences)
      voices.add(await voiceOf(route, bodyFor({ text, voiceKey: key })));
    assert.equal(voices.size, 1, `article ${id} spoke in ${[...voices].map(nameOf)}`);
    voicesSeen.add([...voices][0]);
  }
  assert.deepEqual([...voicesSeen].map(nameOf).sort(), [...NAMES].sort());
  // the reader reads with the article's key, and the ear gives a word tapped in the reader the same key
  const layer = read('prototypes/corridor/modules/voice-layer.mjs');
  assert.match(
    layer,
    /seam\.read\(\{\s*sentences: reader\.sentences, voiceKey: voiceKeyOf\('article', p\.id\)/u,
  );
  assert.match(
    layer,
    /articleOf: \(node\) => \(host\.view\(\) === 'reader' && node\?\.closest\?\.\('#reader'\) \? host\.passage\(\)\?\.id/u,
  );
  const ear = read('prototypes/corridor/modules/ear.mjs');
  assert.match(
    ear,
    /function keyOf\(\{ node, word, paragraph \}, context\) \{\s*let article = null;\s*try \{ article = context\.articleOf\?\.\(node\) \|\| null; \} catch \{[^}]*\}\s*if \(article\) return voiceKeyOf\('article', article\);/u,
  );
});

test('the article with a recording keeps the recording’s voice for everything in it', async () => {
  const { route } = routeOf();
  const recorded = Object.entries(narration.articles).filter(([, article]) => article.clips.length);
  assert.ok(recorded.length >= 1);
  assert.deepEqual(
    Object.keys(speak.RECORDED_VOICES).sort(),
    recorded.map(([id]) => `article:${id}`).sort(),
  );
  for (const [id, article] of recorded) {
    const voices = new Set(article.clips.map((clip) => clip.voice));
    assert.equal(voices.size, 1);
    const voiceId = lock.narration.voices[[...voices][0]].voiceId;
    assert.equal(speak.RECORDED_VOICES[`article:${id}`], voiceId);
    for (const text of ['続きの文です。', '内閣'])
      assert.equal(await voiceOf(route, bodyFor({ text, voiceKey: `article:${id}` })), voiceId);
  }
  // a recording's voice wins over the rule: a pinned key in another voice is answered in the pinned one
  const other = speak.VOICE_ROSTER.find(
    (voice) => voice !== speak.RECORDED_VOICES['article:jawiki:5294446'],
  );
  const pinned = routeOf(speak, { recorded: { 'article:jawiki:1': other } });
  assert.equal(await voiceOf(pinned.route, bodyFor({ voiceKey: 'article:jawiki:1' })), other);
  // a pin outside the four is never used
  const stray = routeOf(speak, { recorded: { 'article:jawiki:1': 'not-a-voice' } });
  assert.ok(
    speak.VOICE_ROSTER.includes(
      await voiceOf(stray.route, bodyFor({ voiceKey: 'article:jawiki:1' })),
    ),
  );
});

test('a deck card: its front, its back and its sentence send one key, word:<its dictionary form>, one voice', async () => {
  const { route } = routeOf();
  const layer = read('prototypes/corridor/modules/voice-layer.mjs');
  // the answer side and the question side (both of the deck card's front controls) take the word's dictionary form
  assert.match(
    layer,
    /const key = manualPassage \? cardVoiceKey\(card\) : voiceKeyOf\('word', term \|\| card\.dataset\.card \|\| 'card'\);/u,
  );
  assert.match(
    layer,
    /voiceKeyOf\('word', \(host\.deckWordTerm \? term : shownText\(card\.querySelector\('\.kp-sentence \.kp-target'\)\)\) \|\| id\)/u,
  );
  const voices = new Map();
  for (const term of ['森', '経済', '約束', '景色', '選挙', '桜', '雨', '電話']) {
    const key = voiceKeyOf('word', term);
    const said = new Set();
    for (const text of ['もり。', '森の中を歩いた。', '木がたくさん生えている所。'])
      said.add(await voiceOf(route, bodyFor({ text, voiceKey: key })));
    assert.equal(said.size, 1, `${term} spoke in ${[...said].map(nameOf)}`);
    voices.set(term, [...said][0]);
  }
  assert.ok(new Set(voices.values()).size >= 3, 'deck cards spread over the voices');
  // the private preview keeps one opaque key per card for every face (cardVoiceKey), so one voice there too
  const card = { closest: () => face, nodeType: 1 };
  const face = {
    classList: { contains: (name) => name === 'kp-card' },
    dataset: { card: 'go:森' },
  };
  const opaque = cardVoiceKey(card);
  assert.match(opaque, /^word:card\.[0-9a-z]+\.[0-9a-z]+$/u);
  const preview = new Set();
  for (const text of ['もり。', '森の中を歩いた。'])
    preview.add(await voiceOf(route, bodyFor({ text, voiceKey: opaque })));
  assert.equal(preview.size, 1);
});

test('a word page: the word and its example sentences send word:<entry id>, one voice', async () => {
  const { route } = routeOf();
  const layer = read('prototypes/corridor/modules/voice-layer.mjs');
  assert.match(
    layer,
    /if \(type === 'word' \|\| type === 'kanji' \|\| type === 'idiom'\) return voiceKeyOf\('word', id\);/u,
  );
  for (const rule of ['entry-headword', 'example', 'phrase'])
    assert.match(
      layer,
      new RegExp(`id: '${rule}'[\\s\\S]{0,400}?voiceKey: sheetKey\\(node\\)`, 'u'),
    );
  for (const id of ['1358280', '1590780', '1467640', '2028920']) {
    const key = voiceKeyOf('word', id);
    const said = new Set();
    for (const text of ['ねこ', '猫が好きです。', '猫を飼っている。'])
      said.add(await voiceOf(route, bodyFor({ text, voiceKey: key })));
    assert.equal(said.size, 1);
  }
});

test('a Study Room card: the bridge sends its GUID (or card:<GUID>) and the voice is Nihongo Study’s for that card', async () => {
  const { route } = routeOf();
  const bodies = [];
  const bridge = createStudyVoiceBridge({
    origin: APP,
    credentialRequired: false,
    hasVoice: async () => true,
    online: () => true,
    fetch: async (url, init) => {
      bodies.push(JSON.parse(init.body));
      return route(
        new Request(url, {
          method: init.method,
          body: init.body,
          headers: { ...init.headers, origin: APP },
        }),
      );
    },
  });
  const cards = fixture.rows.filter((row) => row.kind === 'card-guid').slice(0, 24);
  for (const row of cards) {
    const input = createSpeechInput({
      segments: [{ language: 'ja', text: '本を読む。', pronunciationDirectives: [] }],
      profile: SPEAK_PROFILE,
    });
    for (const target of [row.cardGuid, `card:${row.cardGuid}`]) {
      const reply = await bridge.speak(target, input);
      assert.equal(reply.ok, true, JSON.stringify(reply));
      assert.equal(
        reply.voice,
        row.voice,
        `${target} answered ${nameOf(reply.voice)}, Nihongo Study says ${nameOf(row.voice)}`,
      );
    }
  }
  assert.deepEqual(bodies[0].cardGuid, cards[0].cardGuid);
  assert.deepEqual(bodies[1].voiceKey, `card:${cards[0].cardGuid}`);
  assert.equal(new Set(cards.map((row) => row.voice)).size, 4);
});

test('the app’s client sends the key it is given and reads the voice the route answered', async () => {
  const { route } = routeOf();
  const env = {
    location: { origin: APP, href: `${APP}/` },
    fetch: async (url, init = {}) => {
      if (String(url).endsWith('/api/voice-route.json'))
        return new Response('{"schemaVersion":1,"voice":true}');
      return route(
        new Request(url, {
          method: init.method,
          body: init.body,
          headers: { ...init.headers, origin: APP },
        }),
      );
    },
  };
  const client = createVoiceClient({ endpoint: appVoiceEndpoint(env), fetch: env.fetch });
  const row = fixture.rows.find((one) => one.kind === 'word-key');
  const reply = await client.speak({ text: '猫が好きです。', voiceKey: row.voiceKey });
  assert.equal(reply.voiceId, row.voice);
});

/* ------------------------------------------------------------------ no clip in the wrong voice */

test('a clip kept before the four voices (Sakura) is never the answer for another voice; for Sakura it still plays free', async () => {
  const store = speak.memoryClipStore();
  const text = '猫が好きです。';
  const old = silentMp3(900);
  await store.put(await speak.clipKey(text), { bytes: old, contentType: 'audio/mpeg' });
  const { route, asked } = routeOf(speak, { store });
  const sakuraKey = fixture.rows.find(
    (row) => row.kind === 'word-key' && row.voice === speak.VOICE_ROSTER[0],
  ).voiceKey;
  const otherKey = fixture.rows.find(
    (row) => row.kind === 'word-key' && row.voice === speak.VOICE_ROSTER[2],
  ).voiceKey;
  const kept = await route(post(bodyFor({ text, voiceKey: sakuraKey })));
  assert.equal(kept.headers.get('x-nsrs-audio-cache'), 'hit');
  assert.deepEqual(Buffer.from(await kept.arrayBuffer()), Buffer.from(old));
  assert.equal(asked.length, 0);
  const fresh = await route(post(bodyFor({ text, voiceKey: otherKey })));
  assert.equal(fresh.headers.get('x-nsrs-audio-cache'), 'miss');
  assert.equal(fresh.headers.get('x-nsrs-audio-voice-id'), speak.VOICE_ROSTER[2]);
  assert.notDeepEqual(Buffer.from(await fresh.arrayBuffer()), Buffer.from(old));
  assert.deepEqual(
    asked.map((one) => one.voice),
    [speak.VOICE_ROSTER[2]],
  );
  // the clip's name carries its voice
  assert.notEqual(await speak.clipKey(text, speak.VOICE_ROSTER[2]), await speak.clipKey(text));
  assert.equal(store.size(), 2, 'the old clip is kept beside the new one');
});

test("the browser's clip store moved to a new version, so a clip kept in the one-voice set is never read again", () => {
  assert.equal(CLIP_STORE_VERSION, 2);
  assert.equal(CLIP_DB, 'bunki-voice-clips-v2');
});

/* ------------------------------------------------------------------ the four and no other */

test('the lock lists the same four voices as the route, in the same order, with their names', () => {
  const listed = Object.values(lock.narration.voices);
  assert.deepEqual(
    listed.map((voice) => voice.voiceId),
    [...speak.VOICE_ROSTER],
  );
  assert.deepEqual(
    listed.map((voice) => voice.name),
    NAMES,
  );
  // the generated block in corridor.js carries the same names
  const corridor = read('prototypes/corridor/corridor.js');
  assert.match(
    corridor,
    /"narration": \{\s*"model": "fal elevenlabs\/tts\/eleven-v4",\s*"voices": \{\s*"sakura": "Sakura",\s*"asahi": "Asahi",\s*"aki": "Aki",\s*"takumi": "Takumi"\s*\}/u,
  );
});

test('nothing names or uses a voice outside the four', async () => {
  const source = read('services/voice/speak.mjs');
  const ids = new Set(source.match(/'[A-Za-z0-9]{20}'/gu).map((quoted) => quoted.slice(1, -1)));
  assert.deepEqual([...ids].sort(), [...speak.VOICE_ROSTER].sort());
  // fal is asked in the voice chosen, and in nothing else
  const posted = [];
  const fakeFal = async (url, init = {}) => {
    posted.push(String(url).startsWith('https://fal.run/') ? JSON.parse(init.body) : null);
    return String(url).startsWith('https://fal.run/')
      ? new Response(JSON.stringify({ audio: { url: 'https://v3.fal.media/files/x.mp3' } }))
      : new Response(silentMp3(200), { headers: { 'content-type': 'audio/mpeg' } });
  };
  for (const voice of speak.VOICE_ROSTER)
    await speak.falSynthesize('猫', { key: 'stand-in', voice, fetch: fakeFal });
  assert.deepEqual(
    posted.filter(Boolean).map((one) => one.voice),
    [...speak.VOICE_ROSTER],
  );
  await assert.rejects(
    speak.falSynthesize('猫', { key: 'stand-in', voice: '21m00Tcm4TlvDq8ikWAM', fetch: noNetwork }),
    (error) => {
      assert.equal(error.billed, false);
      return true;
    },
  );
  const { route } = routeOf();
  const routeFile = await (await route(new Request(`${APP}${speak.ROUTE_PATH}`))).json();
  assert.deepEqual(routeFile.voices, [...speak.VOICE_ROSTER]);
  assert.equal(routeFile.voiceId, speak.VOICE_ID);
});

test('the reader row names the recorded article’s own voice from the lock’s list', () => {
  const corridor = read('prototypes/corridor/corridor.js');
  assert.match(
    corridor,
    /narrationVoiceName: \(p\) => narrationVoiceName\('narrator', p \|\| null\),/u,
  );
  assert.match(
    corridor,
    /const own = new Set\(\(p \? narrationClips\(p\) : \[\]\)\.map\(clip => clip\.voice\)\);/u,
  );
  const layer = read('prototypes/corridor/modules/voice-layer.mjs');
  assert.match(
    layer,
    /else if \(narrated\) note = host\.narrationVoiceName\?\.\(p\) \|\| tx\(\.\.\.VOICE_SOURCES\.recorded\);/u,
  );
});

test(
  'the parity fixture is checked against Nihongo Study where its checkout is at hand (otherwise the kept rows stand)',
  { timeout: 120000 },
  async () => {
    const repo = process.env.NIHONGO_SRS_REPO;
    if (!repo) return;
    const { execFileSync } = await import('node:child_process');
    const out = execFileSync(
      process.execPath,
      [
        new URL('nihongo-voice-parity-fixture.mjs', import.meta.url).pathname,
        '--repo',
        repo,
        '--check',
      ],
      { encoding: 'utf8' },
    );
    assert.match(out, /fixture matches: 280 rows/u);
    await new Promise((resolve) => setTimeout(resolve, 0));
  },
);
