/**
 * Bunki's own voice route on a Node server (VOICE.NOPAIR): the local preview's half.
 *
 * services/voice/speak.mjs is the route; this file gives it a disk to keep clips on, a ledger of
 * what new clips cost, and a bridge from Node's request and response to the web's. The provider
 * key comes from the server process's own environment (FAL_KEY) and nowhere else.
 *
 *   const voice = voiceFromEnvironment();          // FAL_KEY, BUNKI_VOICE_CACHE, BUNKI_VOICE_LEDGER
 *   startStaticHost({ site, port, voice });         // prototypes/bunki-desktop/lib/static-host.cjs
 *
 * Clips are named by sha256 of [text, voice, model], the same name the Mac stand-in used, so
 * pointing BUNKI_VOICE_CACHE at its cache folder plays every clip it already made at no cost.
 */
/* global Request, Headers, Buffer, process */
import { appendFile, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  MAX_BODY,
  createLoopGuard,
  createSpeakRoute,
  isVoicePath,
  memoryClipStore,
} from './speak.mjs';

const KEY = /^[a-f0-9]{64}$/;

/** Clips on disk: `<dir>/<key>.mp3`, written whole or not at all. */
export function diskClipStore(dir) {
  return {
    async get(key) {
      if (!KEY.test(key)) return null;
      try {
        return {
          bytes: new Uint8Array(await readFile(join(dir, `${key}.mp3`))),
          contentType: 'audio/mpeg',
        };
      } catch {
        return null;
      }
    },
    async put(key, clip) {
      if (!KEY.test(key)) return;
      await mkdir(dir, { recursive: true });
      const path = join(dir, `${key}.mp3`);
      const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmp, clip.bytes);
      await rename(tmp, path);
    },
    async names() {
      const files = await readdir(dir).catch(() => []);
      return files
        .filter((file) => file.endsWith('.mp3') && KEY.test(file.slice(0, -4)))
        .map((file) => file.slice(0, -4));
    },
  };
}

/** The recordings a host serves as files are clips of the same making under the same names: one asked for by its very words
 * and in its voice is found there too. Read only: a new clip is kept with the others. */
export function withRecordings(store, dir) {
  const files = diskClipStore(dir);
  return { ...store, get: async (key) => (await store.get(key)) || files.get(key) };
}

/** The clips of the day folders (services/day-articles/node.mjs) stand with the host's own: found and named, never written. */
export function withDayClips(store, dirs) {
  const days = dirs.map(diskClipStore);
  return {
    ...store,
    async get(key) {
      const own = await store.get(key);
      if (own) return own;
      for (const day of days) {
        const clip = await day.get(key);
        if (clip) return clip;
      }
      return null;
    },
    async names() {
      if (!store.names) return null;
      const all = await Promise.all([store, ...days].map((one) => one.names()));
      return [...new Set(all.flat())];
    },
  };
}

/** One JSON line per new clip asked of fal: what it cost, never its text or the key. */
export function fileLedger(path) {
  return async (row) => {
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, `${JSON.stringify(row)}\n`);
  };
}

const PASSED = ['origin', 'content-type', 'content-length', 'sec-fetch-site'];

/** Node's request as a web Request, or null when its body is larger than the route takes. */
async function webRequest(req) {
  const headers = new Headers();
  for (const name of PASSED) {
    const value = req.headers[name];
    if (typeof value === 'string') headers.set(name, value);
  }
  const url = `http://${req.headers.host || 'localhost'}${req.url || '/'}`;
  if (req.method === 'GET' || req.method === 'HEAD') {
    req.resume();
    return new Request(url, { method: req.method, headers });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return new Request(url, { method: req.method, headers, body: Buffer.concat(chunks) });
}

async function sendWeb(response, req, res) {
  const body = req.method === 'HEAD' ? null : Buffer.from(await response.arrayBuffer());
  const headers = Object.fromEntries(response.headers);
  if (body) headers['content-length'] = String(body.length);
  res.writeHead(response.status, headers);
  res.end(body || undefined);
}

/**
 * The voice route for a Node server. `handles(req)` says whether a request is the route's;
 * `serve(req, res)` answers it (the speak route and /api/voice-route.json). `hosts`, when given, is the set of Host values the route answers
 * (the static host checks Host itself). `synthesize` stands in for fal in tests. `recordings`: the address of the list of
 * recordings the host serves as files, passed on in the route's answer; `recordingsDir`: the folder they lie in.
 * `dayArticles`, `dayClips`: the address of the host's day folders, passed on the same way, and the folders of their clips.
 */
export function createNodeVoice({
  falKey = null,
  cacheDir = null,
  ledgerPath = null,
  hosts = null,
  synthesize,
  fetch,
  guard = createLoopGuard(),
  recordings = null,
  recordingsDir = null,
  dayArticles = null,
  dayClips = [],
} = {}) {
  const own = cacheDir ? diskClipStore(cacheDir) : memoryClipStore();
  const kept = dayClips.length ? withDayClips(own, dayClips) : own;
  const route = createSpeakRoute({
    falKey: () => falKey,
    recordings,
    dayArticles,
    store: recordingsDir ? withRecordings(kept, recordingsDir) : kept,
    record: ledgerPath ? fileLedger(ledgerPath) : () => {},
    guard,
    ...(synthesize ? { synthesize } : {}),
    ...(fetch ? { fetch } : {}),
  });
  const json = (res, status, error) => {
    const body = Buffer.from(JSON.stringify({ error }));
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': body.length,
    });
    res.end(body);
  };
  return {
    keyLoaded: !!falKey,
    handles(req) {
      return isVoicePath(String(req.url || '/').split('?')[0]);
    },
    async serve(req, res) {
      res.on('error', () => {});
      req.on('error', () => {});
      if (hosts && !hosts.has(String(req.headers.host || '').toLowerCase())) {
        req.resume();
        return json(res, 403, 'origin');
      }
      const request = await webRequest(req);
      if (!request) return json(res, 413, 'speech-input-too-large');
      const response = await route(request);
      if (!response) return json(res, 404, 'not-found');
      if (res.destroyed || res.writableEnded) return undefined;
      return sendWeb(response, req, res);
    },
  };
}

/** The voice of a preview started by hand: FAL_KEY from this process's environment; clips and the
 * ledger under ~/.dharma/bunki/voice unless BUNKI_VOICE_CACHE and BUNKI_VOICE_LEDGER say where. */
export function voiceFromEnvironment(env = process.env, options = {}) {
  const home = join(homedir(), '.dharma', 'bunki', 'voice');
  return createNodeVoice({
    falKey: typeof env.FAL_KEY === 'string' && env.FAL_KEY.trim() ? env.FAL_KEY.trim() : null,
    cacheDir: env.BUNKI_VOICE_CACHE || join(home, 'clips'),
    ledgerPath: env.BUNKI_VOICE_LEDGER || join(home, 'ledger.jsonl'),
    ...options,
  });
}
