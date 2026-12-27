/** Bunki's client for the voice server, client contract v1 (speech team, 2026-11-10): one sentence a request, every
 * failure named by the contract's own code. It decides nothing about fallback; modules/voice-seam.mjs does.
 *
 * Where speech is asked (VOICE.NOPAIR, 2026-12-19; John: "this should not be a requirement at all... it should just
 * play no matter what or where"): the app's own origin, `POST /v1/audio/speak`, with no pairing and no token. The
 * server that serves the app holds the provider key (services/voice/: the local preview, the phone copy's Worker).
 * appVoiceEndpoint() names that place, and createVoiceClient({ endpoint }) asks it. Before its first sentence it reads
 * `api/voice-route.json` once: a server with the voice answers it; a host that only serves files serves the build's
 * own copy, `voice: false`, and the app stays quiet there with no failed request (under api/, so the service worker
 * always asks the network). The endpoint is the one interface a provider or an in-app sign-in replaces later:
 * `origin` is where the route is, `available()` whether it answers, `credential()` what an Authorization header would
 * carry (nothing today).
 *
 * That answer may also name the recordings the host carries as files ("recordings": the address of their list). They were
 * made with the same model in the same four voices, so the app plays a recording that fits before it asks for anything
 * (createRecordings below; voice-seam.mjs decides the order). A host with recordings and no voice says what they say.
 *
 * Without an endpoint the client below is the older token client (a pairing kept on this device); no screen of the
 * app reaches it any more.
 *
 * The request is built with the speech team's own functions, carried unchanged in ./nihongo-speech (SOURCE.json):
 * `createSpeechInput` computes the input key, `SPEAK_PROFILE` is the one approved profile, and the text and voice-key
 * rules are theirs. Nothing here chooses a voice.
 *
 * The server's address is not in this code: this repository is public and the Worker is the learner's own. The
 * address arrives with the pairing line the learner pastes ("… · server: https://….workers.dev") and is kept on this
 * device beside the token. Until then the client knows no server and can ask nothing of anyone.
 *
 * The token: it works on /v1/audio/speak and /v1/audio/budget only and does not expire; a 401 ends it. It is kept per
 * origin in IndexedDB, encrypted with a key this browser will not export, in a database of its own that no backup or
 * export of the learner record reads. It is never logged, shown, or returned by any function here. */
import { createSpeechInput } from './nihongo-speech/audio/speech-input.mjs';
import { SPEAK_PROFILE } from './nihongo-speech/audio/speak-keys.mjs';
import { MAX_DYNAMIC_CODEPOINTS, isJapaneseEnough, isVoiceKey, normaliseSpeechText, voiceSeed } from './nihongo-speech/audio/speech-text.mjs';
import { sha256 } from './nihongo-speech/schema/event.mjs';
import { hostOffline, hostRoutes } from './host.mjs';
import { VOICE_GAIN_DB } from './voice-level.mjs';

const CODE = /^[A-F0-9]{12}$/;
const LEARNER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const TOKEN = /^nsrs_prod_[A-Za-z0-9_-]{4,512}\.[a-f0-9]{64}$/;
const INSTALLATION = /^bunki-[a-f0-9]{32}$/;
const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
/** A voice server is a Cloudflare Worker's own https origin, no path; or a stand-in on this machine, for tests. */
const SERVER = new RegExp(`^(?:https://(?:${LABEL}\\.)+workers\\.dev|http://(?:127\\.0\\.0\\.1|localhost):\\d{1,5})$`);
export const isVoiceServer = (value) => typeof value === 'string' && value.length <= 200 && SERVER.test(value);

const PAIR_CODES = new Set(['invalid-pairing', 'authentication-required', 'installation-exists', 'authentication-rate-limit', 'pairing-unavailable']);
const SPEAK_CODES = new Set(['speech-input-invalid', 'speech-input-not-normal', 'japanese-only', 'profile-not-approved',
  'authentication-required', 'budget-exhausted', 'not-in-release', 'audio-cache-miss', 'speech-input-too-large', 'day-budget',
  'request-rate-limit', 'voice-unavailable', 'server-failed', 'upgrade-required']);
/** The code an answer carries when its body names none the contract knows: a 401 ends the pairing, a 426 asks for a newer
 * app (its line says to update, not to tap again), anything else is the server's failure. */
const STATUS_CODES = new Map([[401, 'authentication-required'], [426, 'upgrade-required']]);

export class VoiceError extends Error {
  constructor(code, status = 0) {
    super(code);
    this.name = 'VoiceError';
    this.code = code;
    this.status = status;
  }
}

/** What John gives: the 12-character code and his learner id, typed, or one pasted line that fills everything.
 * The line the pairing step of the speech team's "Bunki Voice" launcher prints is
 *   Bunki voice code: XXXXXXXXXXXX (10 minutes) · learner: <id> · server: https://<worker>.workers.dev
 * and "<learner> <code>" is taken too. The code is upper-cased; the learner id is taken as written. `server` is in
 * the answer only when the text carried one. */
export function parsePairing(input) {
  const bad = { error: 'invalid-pairing' };
  if (!input || typeof input !== 'object') return bad;
  let code = typeof input.code === 'string' ? input.code : '';
  let learner = typeof input.learner === 'string' ? input.learner.trim() : '';
  let both = `${learner} ${code}`;
  let server = null;
  const address = /server:\s*(\S+)/i.exec(both);
  if (address) {
    server = address[1].replace(/[·,;.)\]]+$/u, '').replace(/\/+$/u, '');
    if (!isVoiceServer(server)) return bad;
    both = both.replace(address[0], ' ');
    learner = learner.replace(address[0], ' ').trim();
    code = code.replace(address[0], ' ');
  }
  const printed = /learner:\s*([A-Za-z0-9][A-Za-z0-9._-]*)/i.exec(both);
  if (printed) {
    learner = printed[1];
    code = /(?:^|[^A-Za-z0-9])([A-Fa-f0-9]{12})(?![A-Za-z0-9])/.exec(both.replace(printed[0], ' '))?.[1] || '';
  } else {
    const line = /^(\S+)\s+(\S.*)$/.exec(learner);
    if (line && !code.trim()) { learner = line[1]; code = line[2]; }
  }
  code = code.replace(/[\s-]+/gu, '').toUpperCase();
  if (!CODE.test(code) || !LEARNER.test(learner) || /^nsrs_/i.test(learner)) return bad;
  return server ? { code, learner, server } : { code, learner };
}

/** The voice link (LEAN, 2026-11-22): `<bunki origin>/#voice-connect=<payload>`, the payload base64url of the JSON
 * {"v":1,"code","learner","server"}. The learner's own "Bunki Voice" opens it or hands it to him; nobody types it.
 * shared-study-boot.mjs takes it out of the address before anything else runs, and the payload is held in memory only. */
export const VOICE_CONNECT_FRAGMENT = 'voice-connect';
const LINK_FIELDS = 'code,learner,server,v';
/** Read a voice link's payload under the pairing line's own rules: the code's form, the learner id and the server's
 * form. Resolves { code, learner, server } or { error: 'invalid-link' } for anything that is not a whole payload of
 * version 1. */
export function parseVoiceConnect(text) {
  const bad = { error: 'invalid-link' };
  if (typeof text !== 'string' || text.length > 2000 || !/^[A-Za-z0-9_-]+={0,2}$/.test(text)) return bad;
  let value;
  try {
    const plain = text.replace(/=+$/u, '').replace(/-/g, '+').replace(/_/g, '/');
    value = JSON.parse(atob(plain.padEnd(Math.ceil(plain.length / 4) * 4, '=')));
  } catch { return bad; }
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== 1 || Object.keys(value).sort().join() !== LINK_FIELDS) return bad;
  const code = typeof value.code === 'string' ? value.code.replace(/[\s-]+/gu, '').toUpperCase() : '';
  const { learner } = value;
  const server = typeof value.server === 'string' ? value.server.replace(/\/+$/u, '') : '';
  if (!CODE.test(code) || typeof learner !== 'string' || !LEARNER.test(learner) || /^nsrs_/i.test(learner) || !isVoiceServer(server)) return bad;
  return { code, learner, server };
}
/** What the one field under Settings takes: a voice link, for the home-screen app, which cannot be handed one (the
 * whole address, or anything from `#voice-connect=` on); or the line an older "Bunki Voice" prints. */
export function voicePairingInput(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  const mark = `#${VOICE_CONNECT_FRAGMENT}=`;
  const at = value.indexOf(mark);
  return at >= 0 ? { link: value.slice(at + mark.length) } : { learner: value, code: '' };
}

/** A store that lasts as long as the page: for tests, and for a browser that offers nothing better.
 * read() answers { server, token, scope, ended } with nulls for what is not kept; write() keeps a pairing; clear() drops
 * the token (he removed it) and keeps the address; end(marker) drops the token because the server ended the pairing and
 * keeps `marker` ({ ended: true, at }) where a store can keep it. This one cannot keep a pairing past the page
 * (durable false), so it keeps no marker either: the client knows it for this page only. */
export function createMemoryTokenStore() {
  let kept = { server: null, token: null, scope: null };
  return {
    durable: false,
    async read() { return { server: kept.server, token: kept.token, scope: kept.scope ? { ...kept.scope } : null, ended: null }; },
    async write(value) { kept = { server: value.server, token: value.token, scope: { ...value.scope } }; },
    async clear() { kept = { server: kept.server, token: null, scope: null }; },
    async end() { kept = { server: kept.server, token: null, scope: null }; },
  };
}

/** The device store: IndexedDB database `bunki-voice`, the token encrypted with a non-extractable AES-GCM key that is
 * kept beside it. Another page of this origin could still use it; a copy of the stored bytes alone cannot. The server's
 * address is kept in the same place, in the clear: it is an address, not a credential.
 * A pairing the server ended (a 401) leaves a plain marker under a key of its own, `ended`: { ended: true, at } and
 * nothing else (never the token, the learner, the installation or the address). A fresh page reads it, so the cause
 * still reads "pair again"; pairing again or his own removal deletes it. An older build reads only `speak` and
 * `server`, so it neither trips on the marker nor loses anything. */
export function createDeviceTokenStore(env = globalThis) {
  const idb = env.indexedDB, subtle = env.crypto?.subtle;
  const memory = createMemoryTokenStore();
  if (!idb || !subtle || typeof env.crypto.getRandomValues !== 'function') return memory;
  const NAME = 'bunki-voice', STORE = 'pairing', KEY = 'speak', ADDRESS = 'server', ENDED = 'ended';
  const markerOf = (row) => (row && row.ended === true && Number.isFinite(row.at) ? { ended: true, at: row.at } : null);
  const open = () => new Promise((resolve, reject) => {
    const request = idb.open(NAME, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
  const run = async (mode, work) => {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const out = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(Array.isArray(out) ? out.map((request) => request.result) : out?.result);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error('aborted'));
      });
    } finally { db.close(); }
  };
  let broken = false;
  return {
    get durable() { return !broken; },
    async read() {
      if (broken) return memory.read();
      try {
        // a device that was never paired keeps nothing, not even an empty database (where the browser can tell)
        if (typeof idb.databases === 'function' && !(await idb.databases()).some((db) => db.name === NAME)) return { server: null, token: null, scope: null, ended: null };
        const [row, server, ended] = await run('readonly', (store) => [store.get(KEY), store.get(ADDRESS), store.get(ENDED)]);
        const address = typeof server === 'string' ? server : null;
        if (!row) return { server: address, token: null, scope: null, ended: markerOf(ended) };
        const plain = await subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, row.key, row.data);
        return { server: address, token: new TextDecoder().decode(plain), scope: { ...row.scope }, ended: null };
      } catch { broken = true; return memory.read(); }
    },
    async write(value) {
      if (!broken) {
        try {
          const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
          const iv = env.crypto.getRandomValues(new Uint8Array(12));
          const data = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(value.token));
          await run('readwrite', (store) => [store.put({ key, iv, data, scope: { ...value.scope } }, KEY), store.put(value.server, ADDRESS), store.delete(ENDED)]);
          return;
        } catch { broken = true; }
      }
      await memory.write(value);
    },
    async clear() {
      await memory.clear();
      if (broken) return;
      try { await run('readwrite', (store) => [store.delete(KEY), store.delete(ENDED)]); } catch { broken = true; }
    },
    /** The server ended the pairing: the token goes and the plain marker stays in its place, in one step. A store that
     * could not keep the pairing keeps no marker either. */
    async end(marker) {
      await memory.end();
      if (broken) return;
      const kept = markerOf(marker);
      try { await run('readwrite', (store) => (kept ? [store.delete(KEY), store.put(kept, ENDED)] : [store.delete(KEY)])); } catch { broken = true; }
    },
  };
}

/* ------------------------------------------------------------------ the recordings a host carries as files */
// Host lists may outlive a voice. Keep their indices intact for both the seed and numbered rows.
const recordingVoice = (id) => typeof id === 'string' && Object.hasOwn(VOICE_GAIN_DB, id);
const SIDES = /[〜～…\s]+/gu;
/** A reading as it sounds: コピー and こぴー are one, and so are ～そく and そく. */
const sounds = (text) => text.replace(SIDES, '').replace(/[ァ-ヶ]/gu, (one) => String.fromCharCode(one.charCodeAt(0) - 96));
/** A word as it was said from its spelling: the first of several, without what stands for the rest of the phrase. */
const asWritten = (label) => label.split(/[;、]/u)[0].replace(/[〜～…\s]+|[(（][^)）]*[)）]/gu, '');
/** A grammar pattern, by the signs only a pattern is printed with, and its words without them. */
const PATTERN = /[〜～／（・\s]/u;
const bare = (text) => text.replace(/[〜～…\s]+/gu, '');

/** Whether a name stands in a run of names of eight signs each. */
const named = (run, name) => {
  for (let k = run.indexOf(name); k >= 0; k = run.indexOf(name, k + 1)) if (k % 8 === 0) return true;
  return false;
};

/** The reader of a host's list of recordings, or null for a list it does not know. `at`: the list's own address; each
 * recording lies beside it as `<name>.mp3`, named as the voice server names its clips (sha256 of text, voice, model:
 * services/voice/speak.mjs, clipKey).
 *   rows       a line a word: its spelling | its reading (empty: the same) | what was said (empty: the spelling, "=":
 *              the reading, else the very words) | another of the voices, where the word's own did not say it rightly
 *   sentences  the first eight signs of the name of every recorded sentence, run together
 *   others     a line a sentence that was said a little otherwise: its eight signs | from | how many signs | the kana
 *              said there | another of the voices
 *
 * find({ text, reading, voiceKey, word, single, any, lone }) → { name, url, voiceId, key } or null, and it never guesses:
 *   - a word (`voiceKey` word:<spelling>, or `word` beside another key) fits by its spelling and its reading together;
 *     a grammar pattern, which has no other reading, by the words it is printed with (〜に堪えない, asked as に堪えない);
 *   - a sentence fits by its very words;
 *   - the voice is the one the key speaks with. What is said by itself (`single`) may be in the one of the voices it was
 *     recorded in, looked for from its own on. `any`: the same for every sentence of a turn, for a host with no voice; `lone`: for its
 *     word only, while the host makes nothing new.
 * together(voiceKey, readings) → the readings of one character that were recorded in one breath (「ヨ、あたえる」), as the
 * list writes them, where every one of them is among `readings`; else ''. find() then takes them as the reading. */
export function createRecordings(list, at) {
  const { rows, voices, model, sentences = '', others = '', edition = '' } = list || {};
  if (list?.schemaVersion !== 1 || typeof rows !== 'string' || typeof model !== 'string' || !Array.isArray(voices) || !voices.length) return null;
  const voiceOf = (voiceKey) => parseInt(sha256(voiceSeed(voiceKey)).slice(0, 8), 16) % voices.length;
  const rowVoice = (row) => row[2] ? Number(row[2]) : null;
  const file = (spoken, voice) => {
    if (!recordingVoice(voices[voice])) return null;
    const name = sha256(JSON.stringify([spoken, voices[voice], model]));
    return { name, url: new URL(`${name}.mp3`, at).href, voiceId: voices[voice], key: `recording ${edition}|${name}` };
  };
  // a voice key holds no spaces (voice-seam.mjs, voiceKeyOf); the few spellings printed with one are found without it
  const spaced = new Map((rows.match(/^[^|\n]*[^\S\n][^|\n]*(?=\|)/gmu) || []).map((label) => [label.replace(/\s+/gu, ''), label]));
  /** The rows of a spelling. They are searched as they came. */
  const rowsAt = (label) => rows.split(`\n${label}|`).slice(1).map((rest) => rest.slice(0, (rest.indexOf('\n') + 1 || rest.length + 1) - 1).split('|'));
  /** The row of a spelling with this reading: { spoken, voice } or null. */
  function rowOf(key, reading) {
    const label = spaced.get(key) ?? key, mine = rowsAt(label);
    const said = (row) => row[0] || label;
    const row = mine.find((one) => said(one) === reading) || mine.find((one) => sounds(said(one)) === sounds(reading)) ||
      (mine.length === 1 && PATTERN.test(label) && bare(label) === bare(reading) ? mine[0] : null);
    return row ? { spoken: row[1] === '=' ? said(row) : row[1] || asWritten(label), voice: rowVoice(row) } : null;
  }
  function sentenceOf(text, own, every) {
    for (let i = 0; i < (every ? voices.length : 1); i += 1) {
      const voice = (own + i) % voices.length, plain = file(text, voice);
      if (!plain) continue;
      const start = plain.name.slice(0, 8);
      const line = others.indexOf(`\n${start}|`);
      if (line >= 0) {
        const [, from, many, kana, other] = others.slice(line + 1, (others.indexOf('\n', line + 1) + 1 || others.length + 1) - 1).split('|');
        const whose = other ? Number(other) : voice;
        if (whose === own || every) {
          const corrected = file(from ? text.slice(0, from) + kana + text.slice(Number(from) + Number(many)) : text, whose);
          if (corrected) return corrected;
        }
        continue;
      }
      if (named(sentences, start)) return plain;
    }
    return null;
  }
  return Object.freeze({
    edition,
    together(voiceKey, readings) {
      if (!isVoiceKey(voiceKey) || !voiceKey.startsWith('word:')) return '';
      const printed = new Set(readings.map(sounds)), own = voiceOf(voiceKey);
      const fits = rowsAt(voiceKey.slice(5)).filter((row) => recordingVoice(voices[rowVoice(row) ?? own]))
        .map((row) => row[0]).filter((said) => said.includes('、') && said.split('、').every((one) => printed.has(sounds(one))));
      return fits.sort((a, b) => b.split('、').length - a.split('、').length)[0] || '';
    },
    find({ text, reading = '', voiceKey, word = '', single = false, any = false, lone = false } = {}) {
      if (!text || !isVoiceKey(voiceKey)) return null;
      const own = voiceOf(voiceKey), label = word || (voiceKey.startsWith('word:') ? voiceKey.slice(5) : '');
      const row = label ? rowOf(label, reading || text) : null;
      if (row) {
        const voice = row.voice ?? (word ? voiceOf(`word:${word}`) : own);
        return row.spoken && (voice === own || single || any || lone) ? file(row.spoken, voice) : null;
      }
      return sentenceOf(text, own, any || single || text === label);
    },
  });
}

/** What a page knows of its host's recordings, one for all who ask on that page: the app's own layer, the Study Room and
 * the star sky read one list, once. */
const shelves = new WeakMap();
const newShelf = () => ({ list: '', book: null, opening: null, noneUntil: 0, kept: null });
/** How long a visit remembers that its host makes no new clips (no credit, or no key) before it asks again. */
const NONE_NEW_MS = 10 * 60 * 1000;
const shelfOf = (page) => {
  if (!page || typeof page !== 'object') return newShelf();
  if (!shelves.has(page)) shelves.set(page, newShelf());
  return shelves.get(page);
};

export const VOICE_ROUTE_FILE = 'api/voice-route.json';

/** Where this page's speech is made: its own origin, or null where the page has no http(s) origin (a file, the
 * single-file build), which has no server to ask. { origin, available, known, credential, recordings }: available()
 * resolves whether the origin has the voice (asked once; a lost connection is asked again next time), known() is that
 * answer or null before it, credential() the Authorization value a server wants, or null (none does today).
 * makesNew(): whether the host makes new clips now, as far as this visit knows: it says so in its answer (`newClips: false`)
 * or by refusing one for want of credit (noneNew()), and either is remembered for ten minutes for the whole page.
 * recordings: ready() resolves when the host's list is read, or there is none (`elsewhere`: where to look when the
 * host's answer names no list); find() and together() are createRecordings' own, empty before that; load(file) brings one. */
export function appVoiceEndpoint(env = globalThis) {
  let origin = '';
  try { origin = String(env.location?.origin || ''); } catch { origin = ''; }
  if (!/^https?:\/\/[^/\s]+$/u.test(origin)) return null;
  let base = `${origin}/`;
  try { base = new URL('.', env.document?.baseURI || env.location?.href || base).href; } catch { /* the origin's root */ }
  if (!base.startsWith(`${origin}/`)) base = `${origin}/`;
  const fetchFn = typeof env.fetch === 'function' ? env.fetch.bind(env) : null;
  const get = (address, options = {}) => fetchFn(address, { credentials: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', ...options });
  let known = null;
  let asking = null;
  const available = (refresh = false) => {
    if (known !== null) return Promise.resolve(known);
    if (!fetchFn || hostOffline(env)) return Promise.resolve(false);
    return (asking ||= (async () => {
      try {
        const body = await hostRoutes(env, new URL(VOICE_ROUTE_FILE, base).href, refresh);
        if (typeof body?.recordings === 'string') shelf.list = body.recordings;
        if (body?.newClips === false) {
          shelf.noneUntil = Date.now() + NONE_NEW_MS;
          shelf.kept = typeof body.kept === 'string' && Array.isArray(body.voices) && body.voices.length ? { names: body.kept, voices: body.voices, model: body.model } : null;
        }
        known = body?.voice === true;
      } catch { /* a lost connection says nothing about the host: asked again next time */ }
      finally { asking = null; }
      return known === true;
    })());
  };
  const shelf = shelfOf(env.document);
  /** The host refused a new clip for want of credit. Its own answer then says which clips it keeps. */
  const noneNew = () => {
    shelf.noneUntil = Date.now() + NONE_NEW_MS;
    if (shelf.kept) return;
    known = null;
    void available(true);
  };
  const makesNew = () => shelf.noneUntil <= Date.now();
  /** The ten minutes are over: the host's own answer (free) is read again before a new clip is asked for. */
  const recheck = async () => {
    if (!shelf.noneUntil || !makesNew()) return;
    shelf.noneUntil = 0;
    known = null;
    await available(true);
  };
  const recordings = Object.freeze({
    ready: (elsewhere = '') => {
      if (shelf.book || !fetchFn) return Promise.resolve(shelf.book);
      return (shelf.opening ||= (async () => {
        try {
          await available();
          const address = shelf.list || elsewhere;
          const at = address ? new URL(address, base) : null;
          if (at?.origin === origin) {
            // the browser keeps the list and only asks whether it is still the same
            const response = await get(at.href, { cache: 'no-cache' });
            if (response.ok) shelf.book = createRecordings(await response.json(), at.href);
          }
        } catch { /* no list to be had now: asked again next time */ }
        finally { shelf.opening = null; }
        return shelf.book;
      })());
    },
    get edition() { return shelf.book?.edition ?? null; },
    find: (ask) => shelf.book?.find(ask) ?? null,
    together: (voiceKey, readings) => shelf.book?.together(voiceKey, readings) ?? '',
    /** Whether the host keeps the clip of these words, or null where it did not say (it says so only while it makes none). */
    kept(text, voiceKey) {
      if (!shelf.kept || makesNew()) return null;
      const { names, voices, model } = shelf.kept, voice = voices[parseInt(sha256(voiceSeed(voiceKey)).slice(0, 8), 16) % voices.length];
      return recordingVoice(voice) && named(names, sha256(JSON.stringify([text, voice, model])).slice(0, 8));
    },
    /** One recording's bytes. A recording that was corrected keeps its name, so the browser asks whether it is the same. */
    async load(file, { signal } = {}) {
      const response = await get(file.url, { cache: 'no-cache', signal });
      const contentType = response.headers.get('Content-Type') || '';
      const bytes = response.ok && !/^(?:text\/|application\/json)/iu.test(contentType) ? new Uint8Array(await response.arrayBuffer()) : null;
      if (!bytes?.length) throw new VoiceError('recording-missing', response.status);
      return { bytes, contentType: /^audio\//iu.test(contentType) ? contentType : 'audio/mpeg', voiceId: file.voiceId };
    },
  });
  return Object.freeze({ origin, available, known: () => known, credential: async () => null, makesNew, noneNew, recheck, recordings });
}

/** The answers that mean "this origin has no voice route" (a host whose api/voice-route.json said otherwise): asked once,
 * then the page stops asking (the seam's not-in-release keeps the server off for the page). */
const NO_ROUTE = new Set([404, 405, 501]);

/** The client of an endpoint: always ready, nothing to pair, nothing kept. The same shape as the token client, so the
 * seam and the screens need no second path. */
function createEndpointClient({ endpoint, fetchFn, timeoutMs, after }) {
  const origin = endpoint.origin;
  async function ask(path, init, signal) {
    if (typeof fetchFn !== 'function') throw new VoiceError('server-missing');
    const controller = new AbortController();
    const stop = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener('abort', stop, { once: true });
    let late = false;
    const cancel = after(timeoutMs, () => { late = true; controller.abort(); });
    try {
      return await fetchFn(`${origin}${path}`, { ...init, signal: controller.signal, credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer' });
    } catch {
      if (signal?.aborted && !late) { const aborted = new Error('aborted'); aborted.name = 'AbortError'; throw aborted; }
      throw new VoiceError(late ? 'voice-timeout' : 'network-failed');
    } finally {
      cancel();
      signal?.removeEventListener('abort', stop);
    }
  }
  // a host that said it has no voice is not asked (the line says no voice server answers this copy)
  const hasVoice = async () => (typeof endpoint.available === 'function' ? endpoint.available() : true);
  return {
    configured: () => endpoint.known?.() !== false,
    origin: () => origin,
    ready: () => Promise.resolve(),
    /** Asks whether this origin has the voice (Settings asks as it is drawn); resolves the answer. */
    discover: hasVoice,
    /** True: the voice needs no pairing (the seam asks this before it asks the server). */
    paired: () => true,
    ended: () => false,
    scope: () => null,
    durable: () => true,
    forget: async () => {},
    check: async () => ({ ok: false, code: 'not-needed' }),
    pair: async () => ({ ok: false, code: 'not-needed' }),
    /** Whether a sentence nobody has recorded can be had now (false: only what is kept can be heard). */
    makesNew: () => endpoint.makesNew?.() !== false,
    /** `reading`: how a word is read, sent beside it in the contract's own place for that. While the host makes nothing new
     * a sentence it does not keep is 'no-recording'. */
    async speak({ text, voiceKey, signal, reading = '' } = {}) {
      let normal = null;
      try { normal = normaliseSpeechText(text); } catch { /* not a string */ }
      if (!normal || normal !== text || !isJapaneseEnough(normal) || [...normal].length > MAX_DYNAMIC_CODEPOINTS || !isVoiceKey(voiceKey))
        throw new VoiceError('not-speakable');
      // a host that said no is not asked; one not reached yet (offline) is a lost connection, not "no server"
      if (!(await hasVoice())) throw new VoiceError(endpoint.known?.() === false ? 'not-configured' : 'network-failed');
      await endpoint.recheck?.();
      const input = createSpeechInput({ segments: [{ language: 'ja', text: normal,
        pronunciationDirectives: reading ? [{ start: 0, end: [...normal].length, reading }] : [] }], profile: SPEAK_PROFILE });
      const headers = { 'Content-Type': 'application/json' };
      let credential = null;
      try { credential = await endpoint.credential?.(); } catch { credential = null; }
      if (typeof credential === 'string' && credential) headers.Authorization = credential;
      const response = await ask('/v1/audio/speak', { method: 'POST', headers,
        body: JSON.stringify({ format: input.format, version: input.version, inputKey: input.inputKey, segments: input.segments, profile: input.profile, voiceKey }) }, signal);
      if (response.status !== 200) {
        // a host with no voice route; a refusal of this request (no pairing exists to end, so a 401 or 403 is the
        // server's refusal, never "pair again"); otherwise the contract's own code
        const fallback = NO_ROUTE.has(response.status) ? 'not-in-release' : response.status === 426 ? 'upgrade-required' : 'speak-failed';
        let code = fallback, body = null;
        if (!NO_ROUTE.has(response.status) && response.status !== 401 && response.status !== 403) {
          try { body = await response.json(); } catch { /* not JSON */ }
          if (typeof body?.error === 'string' && SPEAK_CODES.has(body.error) && body.error !== 'authentication-required') code = body.error;
        }
        // nothing kept of it, and no credit (or no key) for a new one
        if (body?.reason === 'no-balance') endpoint.noneNew?.();
        if (body?.reason === 'no-balance' || (code === 'voice-unavailable' && endpoint.makesNew?.() === false)) code = 'no-recording';
        // the voice's maker will not say this one text, however often it is asked: no matter of being busy
        else if (body?.reason === 'sentence-refused') code = 'sentence-refused';
        throw new VoiceError(code, response.status);
      }
      const contentType = response.headers.get('Content-Type') || '';
      let bytes;
      try { bytes = new Uint8Array(await response.arrayBuffer()); } catch {
        if (signal?.aborted) { const aborted = new Error('aborted'); aborted.name = 'AbortError'; throw aborted; }
        throw new VoiceError('network-failed');
      }
      if (!/^audio\//i.test(contentType) || !bytes.length) throw new VoiceError('invalid-response', 200);
      return { bytes, contentType, voiceId: response.headers.get('X-NSRS-Audio-Voice-Id') || null, inputKey: input.inputKey };
    },
    /** No ceiling (John, 2026-12-19: "this can be unlimited"): there is no budget to read. */
    async budget() { throw new VoiceError('budget-unavailable'); },
    toJSON: () => ({ configured: endpoint.known?.() !== false, paired: true }),
  };
}

/** `after(ms, run)` is the clock of the request's deadline (timeoutMs) and returns a cancel; the reader's page gives one
 * that a hidden page's held timers cannot hold (reader-pocket.mjs, pageTimer; L1 fix round 1). `endpoint`
 * (appVoiceEndpoint) asks that place with no pairing; without one, the older token client. */
export function createVoiceClient({ fetch: fetchFn = globalThis.fetch?.bind(globalThis), store = createMemoryTokenStore(), timeoutMs = 20000,
  after = (ms, run) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer); }, endpoint = null } = {}) {
  if (endpoint && typeof endpoint.origin === 'string' && /^https?:\/\/[^/\s]+$/u.test(endpoint.origin))
    return createEndpointClient({ endpoint, fetchFn, timeoutMs, after });
  let server = '';  // the voice server's origin, once a pairing line has brought it
  let pairing;      // undefined = not read yet · null = unpaired · { token, scope }
  let reading = null;
  // the server ended the pairing (a 401), whoever asked: the dropped token keeps its reason until a new pairing, so a
  // later tap and Settings say "the voice server ended this pairing", not "not paired" (the combine's I13); a device
  // that keeps its pairing keeps that too, as a plain marker, so a fresh page says so as well (the first review's C1)
  let ended = false;
  const ready = () => {
    if (pairing !== undefined) return Promise.resolve();
    reading ||= Promise.resolve().then(() => store.read()).catch(() => null).then((kept) => {
      if (pairing !== undefined) return;
      server = isVoiceServer(kept?.server) ? kept.server : '';
      pairing = server && TOKEN.test(kept?.token || '') && INSTALLATION.test(kept?.scope?.installation || '')
        ? { token: kept.token, scope: kept.scope } : null;
      if (!pairing && kept?.ended?.ended === true) ended = true;
    });
    return reading;
  };
  /** He removes the pairing himself: not paired (C1), and no marker of an ended pairing is left. */
  const forget = async () => { pairing = null; ended = false; try { await store.clear(); } catch { /* nothing kept */ } };
  const endedByServer = async () => {
    pairing = null;
    ended = true;
    // that it ended, and when: nothing else (never the token, the learner, the installation or the address)
    // (a device that could not keep its pairing keeps no marker either)
    const keeps = store.durable !== false && typeof store.end === 'function';
    try { await (keeps ? store.end({ ended: true, at: Date.now() }) : store.clear()); } catch { /* this page knows */ }
  };

  const readJson = async (response) => {
    try { return await response.json(); } catch { return null; }
  };
  const readSpeech = async (response) => {
    if (response.status !== 200) return readJson(response);
    try { return new Uint8Array(await response.arrayBuffer()); } catch { throw new VoiceError('network-failed'); }
  };
  const readBudget = (response) => response.status === 200 ? readJson(response) : null;
  /** One deadline through the body read. Only the caller of ask may act on the completed response. */
  async function ask(origin, path, init, signal, read = readJson) {
    if (!isVoiceServer(origin) || typeof fetchFn !== 'function') throw new VoiceError('server-missing');
    const controller = new AbortController();
    let rejectStop;
    const stopped = new Promise((_, reject) => { rejectStop = reject; });
    const interrupt = (error) => {
      if (controller.signal.aborted) return;
      rejectStop(error);  // keep the first cause even if abort immediately rejects the fetch or body read
      controller.abort();
    };
    const stop = () => interrupt(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
    const cancel = after(timeoutMs, () => interrupt(new VoiceError('voice-timeout')));
    async function receive() {
      if (controller.signal.aborted) return;
      let response;
      try {
        response = await fetchFn(`${origin}${path}`, { ...init, signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      } catch { throw new VoiceError('network-failed'); }
      if (controller.signal.aborted) return;
      return { status: response.status, headers: response.headers, body: await read(response) };
    }
    try {
      return await Promise.race([stopped, receive()]);
    } finally {
      cancel();
      signal?.removeEventListener('abort', stop);
    }
  }
  /** A refusal's code, and any ceiling it names in whole cents (`figures`: dayCapCents, capCents). The Worker sends no
   * figure with a refusal today; one that does is taken as it says, and nothing is ever made up. */
  const refusal = (body, known, fallback) => {
    const code = typeof body?.error === 'string' && known.has(body.error) ? body.error : fallback;
    const figures = {};
    for (const name of ['dayCapCents', 'capCents']) if (Number.isSafeInteger(body?.[name]) && body[name] >= 0) figures[name] = body[name];
    return { code, figures };
  };
  /** The checks that send nothing: the input's form and, for a voice link, this device. A link is refused on a device
   * that is paired already (a new pairing would replace this one and never revoke its install), and when it names
   * another server than the one this device is set up for: its own voice server, else `known` (the study server it
   * keeps). The code is a secret for ten minutes: it goes to that server, or nowhere. */
  async function vet(input, known) {
    const link = !!input && typeof input === 'object' && Object.hasOwn(input, 'link');
    const parsed = link ? parseVoiceConnect(input.link) : parsePairing(input);
    if (parsed.error) return { ok: false, code: parsed.error };
    await ready();
    if (link && pairing) return { ok: false, code: 'already-paired' };
    const configured = server || (typeof known === 'string' ? known : '');
    if (link && configured && parsed.server !== configured) return { ok: false, code: 'server-mismatch' };
    const target = parsed.server || server;
    if (!target) return { ok: false, code: 'server-missing' };
    return { ok: true, parsed, target };
  }

  return {
    /** True once this device has been given a voice server's address. */
    configured: () => !!server,
    /** Server origin (never the token), for advisory preconnect hints. */
    origin: () => server || null,
    ready,
    paired: () => !!pairing,
    /** Whether the server ended this device's pairing (a 401) since it was last paired. */
    ended: () => ended && !pairing,
    /** What may be shown: which install this is. Never the token. */
    scope: () => (pairing ? { installation: pairing.scope.installation, learner: pairing.scope.learner } : null),
    durable: () => store.durable !== false,
    forget,

    /** Whether a pairing could go ahead, with nothing sent and nothing kept. Resolves { ok: true, host } (the server's
     * host name, to show) or { ok: false, code }. */
    async check(input, { known = null } = {}) {
      const vetted = await vet(input, known);
      return vetted.ok ? { ok: true, host: new URL(vetted.target).host } : { ok: false, code: vetted.code };
    },
    /** Redeem a pairing code: the pairing line ({ learner, code }) or a voice link's payload ({ link }), each checked
     * as check() does first. Resolves { ok: true, installation } or { ok: false, code }. */
    async pair(input, { known = null } = {}) {
      const vetted = await vet(input, known);
      if (!vetted.ok) return { ok: false, code: vetted.code };
      const { parsed, target } = vetted;
      let response;
      try {
        response = await ask(target, '/v1/pair/redeem-speak', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: parsed.code, environment: 'prod', learner: parsed.learner }) });
      } catch (error) { return { ok: false, code: error instanceof VoiceError ? error.code : 'network-failed' }; }
      if (response.status !== 200) return { ok: false, code: refusal(response.body, PAIR_CODES, 'pairing-failed').code };
      const body = response.body;
      const scope = body?.scope;
      if (typeof body?.token !== 'string' || !TOKEN.test(body.token) || scope?.environment !== 'prod' ||
          typeof scope.learner !== 'string' || !INSTALLATION.test(scope.installation || '')) return { ok: false, code: 'invalid-response' };
      server = target;
      pairing = { token: body.token, scope: { environment: 'prod', learner: scope.learner, installation: scope.installation } };
      ended = false;
      try { await store.write({ server, token: pairing.token, scope: pairing.scope }); } catch { /* paired for this page only */ }
      return { ok: true, installation: scope.installation };
    },

    /** One sentence. Resolves { bytes, contentType, voiceId, inputKey }; rejects with a VoiceError code or an AbortError.
     * `cacheOnly` asks the server's read-only lookup and never becomes a synthesis: a miss is the distinct
     * 'audio-cache-miss', and this request is not retried as a regular one. */
    async speak({ text, voiceKey, signal, cacheOnly = false } = {}) {
      await ready();
      if (!pairing) throw new VoiceError('not-paired');
      let normal = null;
      try { normal = normaliseSpeechText(text); } catch { /* not a string */ }
      if (!normal || normal !== text || !isJapaneseEnough(normal) || [...normal].length > MAX_DYNAMIC_CODEPOINTS || !isVoiceKey(voiceKey))
        throw new VoiceError('not-speakable');
      const input = createSpeechInput({ segments: [{ language: 'ja', text: normal, pronunciationDirectives: [] }], profile: SPEAK_PROFILE });
      const response = await ask(server, cacheOnly ? '/v1/audio/speak?cache=only' : '/v1/audio/speak', { method: 'POST',
        headers: { Authorization: `Bearer ${pairing.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ format: input.format, version: input.version, inputKey: input.inputKey, segments: input.segments, profile: input.profile, voiceKey }) }, signal, readSpeech);
      if (response.status !== 200) {
        const { code, figures } = refusal(response.body, SPEAK_CODES, STATUS_CODES.get(response.status) || 'speak-failed');
        if (response.status === 401) await endedByServer();
        throw Object.assign(new VoiceError(code, response.status), { figures });
      }
      const contentType = response.headers.get('Content-Type') || '';
      const bytes = response.body;
      if (!/^audio\//i.test(contentType) || !bytes.length) throw new VoiceError('invalid-response', 200);
      return { bytes, contentType, voiceId: response.headers.get('X-NSRS-Audio-Voice-Id') || null, inputKey: input.inputKey };
    },

    /** The shared budget: { capCents, spentCents, reservedCents, remainingCents } and, when the server sends them,
     * { dayCapCents, daySpentCents }. */
    async budget({ signal } = {}) {
      await ready();
      if (!pairing) throw new VoiceError('not-paired');
      const response = await ask(server, '/v1/audio/budget', { method: 'GET', headers: { Authorization: `Bearer ${pairing.token}` } }, signal, readBudget);
      if (response.status !== 200) {
        if (response.status === 401) await endedByServer();
        throw new VoiceError(response.status === 401 ? 'authentication-required' : 'budget-unavailable', response.status);
      }
      const body = response.body;
      const fields = ['capCents', 'spentCents', 'reservedCents', 'remainingCents'];
      if (!fields.every((name) => Number.isSafeInteger(body?.[name]))) throw new VoiceError('invalid-response', 200);
      const budget = Object.fromEntries(fields.map((name) => [name, body[name]]));
      // the day's own figures, once the server sends them (the speech team's next build); until then the total only
      for (const name of ['dayCapCents', 'daySpentCents']) if (Number.isSafeInteger(body[name]) && body[name] >= 0) budget[name] = body[name];
      return budget;
    },

    toJSON: () => ({ configured: !!server, paired: !!pairing }),
  };
}
