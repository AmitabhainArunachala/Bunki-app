// Invocation root is the candidate Bunki checkout, including a filtered runner tree.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setImmediate } from 'node:timers';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
export const root = resolve('prototypes/corridor');
export const load = (name) => import(pathToFileURL(resolve(root, name)));
export const { createStudyVoiceBridge, clipKeyForSpeak, openBunkiStudyVoice } = await load(
  'modules/shared-study-voice.mjs',
);
export const { createClipStore, createMemoryClipStorage } = await load(
  'modules/voice-clip-store.mjs',
);
const { speechInputFor, SPEAK_PROFILE } = await load('modules/nihongo-speech/audio/speak-keys.mjs');
export const input = (text) => speechInputFor(text, SPEAK_PROFILE);
export const guid = 'nsrs-v-000000000001',
  voice = 'card:' + guid;
export const a = input('青い空です。'),
  b = input('山が見えます。'),
  c = input('朝です。');
export const key = (q) => clipKeyForSpeak(guid, q);
export const bytes = (n) => Uint8Array.of(n, 2, 3);
export const clip = (n) => ({ bytes: bytes(n), contentType: 'audio/mpeg', voiceId: 'fixture' });
export const tick = () => new Promise((r) => setImmediate(r));
export function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
export function between(s, start, end) {
  const i = s.indexOf(start),
    j = s.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i && s.lastIndexOf(start) === i, 'review closure boundary: ' + start);
  return s.slice(i, j);
}
const source = readFileSync(resolve(root, 'decks/player/shared-frame.mjs'), 'utf8');
const install = between(source, '  const voicePort=', '  const app=mountStudyApp(');
export function frame(parent) {
  // Keep a different Uint8Array realm. Test the actual installed wrapper, including raw byte conversion.
  const window = {};
  const view = runInNewContext(
    install + '\nUint8Array;',
    {
      port: { voice: parent },
      window,
      structuredClone,
      room: false,
      grammar: {},
      prepared: { records: [] },
    },
    { filename: 'shared-frame.mjs', timeout: 1000 },
  );
  return { api: window.nihongoSpeak, view };
}
export function machine({
  storage = createMemoryClipStorage(),
  clips = createClipStore({ storage }),
  online = true,
  reply = () =>
    new globalThis.Response(bytes(1), {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg', 'X-NSRS-Audio-Cache': 'miss' },
    }),
  storeWaitMs = 30,
} = {}) {
  const log = { posts: 0, auth: 0, stops: 0 };
  const parent = createStudyVoiceBridge({
    origin: 'http://127.0.0.1:1',
    clips,
    online: () => online,
    storeWaitMs,
    getCredential: async () => {
      log.auth++;
      return 'fixture';
    },
    onBeforeSpeak: () => {
      log.stops++;
    },
    fetch: async (_url, opts) => {
      log.posts++;
      return reply(opts);
    },
  });
  return { storage, clips, parent, log, ...frame(parent) };
}
