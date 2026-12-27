/** The recordings a host carries as files are heard first, and a sentence nobody has recorded ends calmly while nothing new
 * can be made. The list's reader, the voice seam, the client and the route are the app's own; the provider, the player and
 * the network are stand-ins, so nothing sounds and nothing is paid for. */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNodeVoice } from '../services/voice/node.mjs';
import {
  NO_BALANCE_MS,
  ROUTE_PATH,
  SPEAK_PATH,
  VOICE_MODEL,
  VOICE_ROSTER,
  clipKey,
  createSpeakRoute,
  falSynthesize,
  memoryClipStore,
  voiceForSeed,
} from '../services/voice/speak.mjs';
import { silentMp3 } from '../services/voice/test-support.mjs';
import {
  appVoiceEndpoint,
  createRecordings,
  createVoiceClient,
} from '../prototypes/corridor/modules/voice-client.mjs';
import { deckFrontReads } from '../prototypes/corridor/modules/card-audio.mjs';
import { createVoiceSeam, spokenSentences } from '../prototypes/corridor/modules/voice-seam.mjs';
import { createStudyVoiceBridge } from '../prototypes/corridor/modules/shared-study-voice.mjs';
import { voiceLineOf } from '../prototypes/corridor/modules/voice-lines.mjs';
import { voiceSeed } from '../prototypes/corridor/modules/nihongo-speech/audio/speech-text.mjs';

/* global fetch, Request, Response, URL, structuredClone */

const APP = 'https://bunki.test';
const LIST = `${APP}/api/recordings/map.json`;
const nameOf = (spoken, voice) =>
  createHash('sha256')
    .update(JSON.stringify([spoken, VOICE_ROSTER[voice], VOICE_MODEL]))
    .digest('hex');
const own = async (key) => VOICE_ROSTER.indexOf(await voiceForSeed(voiceSeed(key)));
const KEYS = ['word:辛い', 'word:口', 'word:駅', 'word:決', 'word:科', 'word:雨', 'word:与'];
const voices = Object.fromEntries(
  await Promise.all(KEYS.map(async (key) => [key, await own(key)])),
);
const other = (voices['word:決'] + 1) % 4;
const RAIN = '雨が降っている。';
const MORNING = '今朝は雨だ。';
const BREATH = '秋だ。空が高い。';
const breathVoice = (voices['word:口'] + 1) % 4;
const list = {
  schemaVersion: 1,
  edition: 'test-1',
  model: VOICE_MODEL,
  voices: [...VOICE_ROSTER],
  rows: [
    '',
    '辛い|からい|からい、',
    '口|～くち|',
    '駅|えき|',
    '駅|エキ|=',
    `決|けつ|けつ、|${other}`,
    '科|か|=',
    '雨|あめ|',
    '〜に堪えない|にたえない|=',
    '〜前に／〜てから|前に、てから|=',
    '与|ヨ、あたえる|ヨ、与える',
    '与|ヨ、あたえる、くみする|=',
    '与|てん、てんてん|=',
    '',
  ].join('\n'),
  sentences: nameOf(RAIN, voices['word:雨']).slice(0, 8) + nameOf(BREATH, breathVoice).slice(0, 8),
  others: `\n${nameOf(MORNING, voices['word:雨']).slice(0, 8)}|0|2|けさ|\n`,
};
const book = createRecordings(list, LIST);

describe('which recording fits', () => {
  it('a word fits by its spelling and its reading together, and another reading never does', () => {
    const spicy = book.find({ text: 'からい', voiceKey: 'word:辛い' });
    expect(spicy.name).toBe(nameOf('からい、', voices['word:辛い']));
    expect(spicy.url).toBe(`${APP}/api/recordings/${spicy.name}.mp3`);
    expect(spicy.voiceId).toBe(VOICE_ROSTER[voices['word:辛い']]);
    expect(book.find({ text: 'つらい', voiceKey: 'word:辛い' })).toBe(null);
    expect(book.find({ text: '辛い', reading: 'つらい', voiceKey: 'word:辛い' })).toBe(null);
  });
  it('the written form is what was said where the list says nothing else, and both spellings of a sound are one', () => {
    expect(book.find({ text: '駅', reading: 'えき', voiceKey: 'word:駅' }).name).toBe(
      nameOf('駅', voices['word:駅']),
    );
    // two rows of one word: the one with exactly this reading comes first
    expect(book.find({ text: 'エキ', voiceKey: 'word:駅' }).name).toBe(
      nameOf('エキ', voices['word:駅']),
    );
    expect(book.find({ text: 'くち', voiceKey: 'word:口' }).name).toBe(
      nameOf('口', voices['word:口']),
    );
    expect(book.find({ text: 'カ', voiceKey: 'word:科' }).name).toBe(
      nameOf('か', voices['word:科']),
    );
  });
  it('a word its own voice said wrongly is heard in the voice it was recorded in only when it is said alone', () => {
    const ask = { text: 'けつ', voiceKey: 'word:決' };
    expect(book.find(ask)).toBe(null);
    expect(book.find({ ...ask, single: true }).voiceId).toBe(VOICE_ROSTER[other]);
    expect(book.find({ ...ask, any: true }).voiceId).toBe(VOICE_ROSTER[other]);
    expect(book.find({ ...ask, lone: true }).voiceId).toBe(VOICE_ROSTER[other]);
  });
  it('a sentence fits by its very words, and one said a little otherwise has the name of what was said', () => {
    expect(book.find({ text: RAIN, voiceKey: 'word:雨' }).name).toBe(
      nameOf(RAIN, voices['word:雨']),
    );
    expect(book.find({ text: '雨が降っていた。', voiceKey: 'word:雨' })).toBe(null);
    expect(book.find({ text: MORNING, voiceKey: 'word:雨' }).name).toBe(
      nameOf('けさは雨だ。', voices['word:雨']),
    );
    // inside a turn of another voice it is not heard; pressed by itself it is
    const elsewhere = KEYS.find((key) => voices[key] !== voices['word:雨']);
    expect(book.find({ text: RAIN, voiceKey: elsewhere })).toBe(null);
    expect(book.find({ text: RAIN, voiceKey: elsewhere, single: true }).voiceId).toBe(
      VOICE_ROSTER[voices['word:雨']],
    );
  });
  it('a grammar pattern fits by the words it is printed with, and nothing else on its page is taken for it', () => {
    const pattern = { voiceKey: 'word:〜に堪えない', single: true };
    expect(book.find({ ...pattern, text: 'に堪えない' }).name).toMatch(/^[0-9a-f]{64}$/u);
    expect(book.find({ ...pattern, text: '感謝の念に堪えない。' })).toBe(null);
    expect(book.find({ text: '前に／てから', voiceKey: 'word:〜前に／〜てから' })).not.toBe(null);
    // a plain word asked without its reading is still never guessed
    expect(book.find({ text: '辛い', voiceKey: 'word:辛い' })).toBe(null);
  });
  it('the readings of a character recorded in one breath are found where the page prints every one of them', () => {
    const printed = ['ヨ', 'あたえる', 'あずかる'];
    expect(book.together('word:与', printed)).toBe('ヨ、あたえる');
    expect(book.together('word:与', [...printed, 'くみする'])).toBe('ヨ、あたえる、くみする');
    expect(book.together('word:与', ['ヨ'])).toBe('');
    expect(book.together('word:雨', ['あめ', 'ウ'])).toBe('');
    expect(book.together('article:a', printed)).toBe('');
    expect(book.find({ text: 'ヨ、あたえる', voiceKey: 'word:与', any: true }).voiceId).toBe(
      VOICE_ROSTER[voices['word:与']],
    );
  });
  it('a list it does not know is no list', () => {
    expect(createRecordings({ ...list, schemaVersion: 2 }, LIST)).toBe(null);
    expect(createRecordings(null, LIST)).toBe(null);
  });
});

/** The app's own origin: its route file, its recordings and its voice, each counted. `speak(text)` answers a sentence. */
function host({
  catalogue = list,
  route = {},
  speak = () => new Response(null, { status: 503 }),
  files = true,
  store = null,
} = {}) {
  const asked = { route: 0, list: 0, files: [], speak: [] };
  const answer = async (url, init = {}) => {
    const at = new URL(url, `${APP}/`);
    if (at.pathname === ROUTE_PATH) {
      asked.route += 1;
      return Response.json({
        schemaVersion: 1,
        voice: true,
        recordings: '/api/recordings/map.json',
        ...route,
      });
    }
    if (at.href === LIST) {
      asked.list += 1;
      return Response.json(catalogue);
    }
    if (at.pathname.startsWith('/api/recordings/')) {
      asked.files.push(at.pathname.split('/').pop());
      return files
        ? new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } })
        : new Response('gone', { status: 404 });
    }
    const text = JSON.parse(init.body)
      .segments.map((one) => one.text)
      .join('');
    asked.speak.push(text);
    return speak(text);
  };
  const env = {
    location: { origin: APP, href: `${APP}/` },
    document: { baseURI: `${APP}/` },
    fetch: answer,
  };
  const endpoint = appVoiceEndpoint(env);
  const client = createVoiceClient({ endpoint, fetch: answer });
  const played = [];
  const player = {
    play: async (clip) => {
      played.push(clip.key);
      return 'ended';
    },
    stop() {},
    pause() {},
  };
  const seam = createVoiceSeam({
    client,
    player,
    store,
    recordings: endpoint.recordings,
    sleep: async () => {},
    online: () => true,
  });
  const read = (voiceKey, sentences) =>
    new Promise((resolve) => {
      seam.read({
        voiceKey,
        press: true,
        sentences: sentences.map((one) => (typeof one === 'string' ? { text: one } : one)),
        onState: (state, code) => {
          if (['done', 'error', 'stopped'].includes(state))
            resolve(code ? `${state}:${code}` : state);
        },
      });
    });
  return { asked, endpoint, client, seam, played, read, fetch: answer };
}
const clip = () => new Response(silentMp3(), { headers: { 'content-type': 'audio/mpeg' } });
const refusal = () =>
  Response.json({ error: 'voice-unavailable', reason: 'no-balance' }, { status: 503 });

describe('the host may still list a retired voice', () => {
  const voiceKey = 'word:雨';
  const first = voices[voiceKey];
  const next = (first + 1) % VOICE_ROSTER.length;
  const last = (first + 2) % VOICE_ROSTER.length;
  const ask = { voiceKey, text: RAIN };
  const prefix = async (id) => (await clipKey(RAIN, id)).slice(0, 8);

  it('preserves the original file name for every index in the current list', () => {
    expect(VOICE_ROSTER).toHaveLength(4);
    for (const [i, voiceId] of VOICE_ROSTER.entries()) {
      const rows = '\n雨|あめ|=|' + i;
      const map = createRecordings({ ...list, rows }, LIST);
      expect(map.find({ voiceKey, text: 'あめ', single: true })).toMatchObject({
        voiceId,
        name: nameOf('あめ', i),
      });
    }
  });

  it.each(['ami', 'f1'])(
    'treats a word recorded by %s as missing and continues to the voice',
    async (id) => {
      const app = host({ catalogue: { ...list, voices: [id] }, speak: clip });
      expect(await app.read('word:辛い', ['からい'])).toBe('done');
      expect(app.asked.files).toEqual([]);
      expect(app.asked.speak).toEqual(['からい']);
      expect(app.played).toHaveLength(1);
    },
  );

  it.each(['ami', 'f1'])('rejects a kept clip in %s even with a matching name', async (id) => {
    const kept = (await clipKey('雪だ。', id)).slice(0, 8);
    const app = host({ route: { newClips: false, kept, voices: [id], model: VOICE_MODEL } });
    await app.endpoint.recordings.ready();
    expect(app.endpoint.recordings.kept('雪だ。', voiceKey)).toBe(false);
    expect(app.seam.known('雪だ。', voiceKey)).toBe(false);
  });

  it.each(['ami', 'f1'])('continues past %s only when another voice is allowed', async (id) => {
    const mixed = [...VOICE_ROSTER];
    mixed[first] = id;
    const sentences = (await prefix(id)) + (await prefix(mixed[next]));
    const map = createRecordings({ ...list, voices: mixed, sentences }, LIST);
    expect(map.find(ask)).toBe(null);
    expect(map.find({ ...ask, any: true }).name).toBe(nameOf(RAIN, next));
  });

  it('moves on when the correction points to a retired voice', async () => {
    const mixed = [...VOICE_ROSTER];
    mixed[next] = 'ami';
    const others = '\n' + (await prefix(mixed[first])) + '|0|1|あめ|' + next;
    const sentences = await prefix(mixed[last]);
    const map = createRecordings({ ...list, voices: mixed, sentences, others }, LIST);
    expect(map.find({ ...ask, single: true }).name).toBe(nameOf(RAIN, last));
  });

  it('keeps original row numbers and ignores a longer group nobody can play', () => {
    const readings = ['シチ', 'ななつ', 'なの'];
    const rows = '\n七|シチ、ななつ、なの|=|0\n七|シチ、ななつ|=|1';
    const map = createRecordings({ ...list, rows, voices: ['ami', VOICE_ROSTER[1]] }, LIST);
    expect(map.together('word:七', readings)).toBe('シチ、ななつ');
    const word = { voiceKey: 'word:七', single: true };
    expect(map.find({ ...word, text: readings.join('、') })).toBe(null);
    expect(map.find({ ...word, text: 'シチ、ななつ' }).name).toBe(nameOf('シチ、ななつ', 1));
    const implicit = createRecordings(
      { ...list, rows: '\n七|シチ、ななつ|=', voices: ['f1'] },
      LIST,
    );
    expect(implicit.together('word:七', readings)).toBe('');
  });

  it('never treats an inherited name or an array as a voice ID', () => {
    for (const id of ['constructor', 'toString', [VOICE_ROSTER[0]]]) {
      const map = createRecordings({ ...list, voices: [id] }, LIST);
      expect(map.find({ voiceKey, text: 'あめ' })).toBe(null);
    }
  });
});

describe('the order: the recording, then a kept clip, then the voice', () => {
  it('a word with a recording is heard from its file and nobody is asked to speak', async () => {
    const app = host({ speak: clip });
    expect(await app.read('word:辛い', ['からい'])).toBe('done');
    expect(app.asked.speak).toEqual([]);
    expect(app.asked.files).toEqual([`${nameOf('からい、', voices['word:辛い'])}.mp3`]);
    // pressed again: from this page's memory, with no request at all
    expect(await app.read('word:辛い', ['からい'])).toBe('done');
    expect(app.asked).toMatchObject({ list: 1, speak: [] });
    expect(app.asked.files).toHaveLength(1);
    expect(app.played).toHaveLength(2);
  });
  it('a card says its recorded word and asks the voice for the passage', async () => {
    const app = host({ speak: clip });
    expect(await app.read('word:辛い', ['からい', 'このカレーは辛い。'])).toBe('done');
    expect(app.asked.speak).toEqual(['このカレーは辛い。']);
    expect(app.played).toHaveLength(2);
  });
  it('a file that cannot be had falls through to the voice', async () => {
    const app = host({ speak: clip, files: false });
    expect(await app.read('word:辛い', ['からい'])).toBe('done');
    expect(app.asked.speak).toEqual(['からい']);
  });
  it('an example of two sentences recorded in one breath: what is looked up is what is played', async () => {
    const app = host({ speak: clip });
    await app.endpoint.recordings.ready();
    // looked up without a reading, as the page does it, and played as the one sentence it then is
    expect(app.seam.recorded(BREATH, 'word:口')).toBe(true);
    expect(app.seam.recorded('秋だ。', 'word:口')).toBe(false);
    expect(await app.read('word:口', [{ text: BREATH }])).toBe('done');
    expect(app.asked.files).toEqual([`${nameOf(BREATH, breathVoice)}.mp3`]);
    expect(app.asked.speak).toEqual([]);
  });
  it('what stands on the screen is brought near in silence: a few recordings, and the voice is never asked', async () => {
    const app = host({ speak: clip });
    await app.endpoint.available();
    const wanted = ['からい', '一。', '二。', '三。', '四。', '五。'].map((text) => ({
      text,
      voiceKey: 'word:辛い',
    }));
    await app.seam.ahead(wanted);
    expect(app.asked.files).toHaveLength(1);
    expect(app.asked.speak).toEqual([]);
    expect(app.played).toEqual([]);
    expect(await app.read('word:辛い', ['からい'])).toBe('done');
    expect(app.asked.files).toHaveLength(1);
  });
});

describe('no credit for new recordings', () => {
  afterEach(() => vi.useRealTimers());
  it('the press ends with one short line, and the same press asks nobody again', async () => {
    const app = host({
      speak: refusal,
    });
    expect(await app.read('word:雨', ['雨は嫌いだ。'])).toBe('error:no-recording');
    expect(app.asked.speak).toEqual(['雨は嫌いだ。']);
    expect(await app.read('word:雨', ['雨は嫌いだ。'])).toBe('error:no-recording');
    expect(app.asked.speak).toHaveLength(1);
    // another sentence is asked for once: the host may have kept it
    expect(await app.read('word:雨', ['雨は好きだ。'])).toBe('error:no-recording');
    expect(app.asked.speak.at(-1)).toBe('雨は好きだ。');
    expect(app.played).toEqual([]);
    expect(voiceLineOf('no-recording')).toEqual(['まだ録音がない', 'No recording yet']);
    expect(app.seam.known('雨は嫌いだ。', 'word:雨')).toBe(false);
    expect(app.seam.known('あめ', 'word:雨')).toBe(true);
  });
  it('a card still says all that is recorded of it, and says so at its end', async () => {
    const app = host({
      speak: refusal,
    });
    expect(await app.read('word:雨', ['あめ', '雨は嫌いだ。', RAIN, '雨は好きだ。'])).toBe(
      'done:no-recording',
    );
    expect(app.played).toHaveLength(2);
    // even a word recorded in another of the voices: nothing else can be had
    expect(await app.read('word:決', ['けつ', '決を採る。'])).toBe('done:no-recording');
    expect(app.played).toHaveLength(3);
  });
  it('clips the server keeps are still heard, and a text read through stops where nothing is recorded', async () => {
    const app = host({
      route: { newClips: false },
      speak: (text) => (text === '一。' ? clip() : refusal()),
    });
    expect(await app.read('article:a', ['一。', '二。', '三。'])).toBe('error:no-recording');
    expect(app.played).toEqual(['article:a|一。']);
  });
  describe("a sentence the voice's maker refuses", () => {
    const never = () =>
      Response.json({ error: 'voice-unavailable', reason: 'sentence-refused' }, { status: 502 });
    const but = (...refused) => ({ speak: (text) => (refused.includes(text) ? never() : clip()) });
    it('is passed over: the text is read to its end, and the end says so', async () => {
      const app = host(but('二。'));
      expect(await app.read('article:a', ['一。', '二。', '三。', '四。'])).toBe(
        'done:sentence-left-out',
      );
      expect(app.played).toEqual(['article:a|一。', 'article:a|三。', 'article:a|四。']);
      expect(voiceLineOf('sentence-left-out')).toEqual([
        '声にできない文をとばしました。',
        'A sentence with no voice was passed over.',
      ]);
      // heard again: what was refused is not asked for a second time
      await app.read('article:a', ['一。', '二。', '三。', '四。']);
      expect(app.asked.speak.filter((text) => text === '二。')).toHaveLength(1);
    });
    it('read alone, it ends the read with a reason no second tap is offered for', async () => {
      const app = host(but('二。'));
      expect(await app.read('article:a', ['二。'])).toBe('error:sentence-refused');
      expect(voiceLineOf('sentence-refused')).toEqual([
        '読み上げられませんでした。',
        "This couldn't be read aloud.",
      ]);
    });
    it('is no way through a voice that refuses everything', async () => {
      const app = host({ speak: never });
      const all = ['一。', '二。', '三。', '四。', '五。', '六。', '七。', '八。'];
      expect(await app.read('article:a', all)).toBe('error:sentence-refused');
      expect(app.played).toEqual([]);
      expect(app.asked.speak.length).toBeLessThan(all.length);
    });
    it('a voice that is only busy still ends the read, as before', async () => {
      const app = host({
        speak: (text) => (text === '二。' ? new Response('{}', { status: 503 }) : clip()),
      });
      expect(await app.read('article:a', ['一。', '二。', '三。'])).toMatch(/^error:/u);
      expect(app.played).toEqual(['article:a|一。']);
    });
  });
  it('what the host keeps is known beforehand, so a speaker can show that it has nothing to say yet', async () => {
    const snow = await clipKey('雪だ。', await voiceForSeed('word:雨'));
    const app = host({
      route: { newClips: false, kept: snow.slice(0, 8), voices: VOICE_ROSTER, model: VOICE_MODEL },
      speak: refusal,
    });
    expect(app.seam.known('雪だ。', 'word:雨')).toBe(null);
    await app.endpoint.recordings.ready();
    expect(app.seam.known('雪だ。', 'word:雨')).toBe(true);
    expect(app.seam.known(RAIN, 'word:雨')).toBe(true);
    expect(app.seam.known('風だ。', 'word:雨')).toBe(false);
    expect(app.asked.speak).toEqual([]);
  });
  it('a fault of the device’s own store is never the page’s: what is known is still told', async () => {
    const closed = () => {
      throw new Error('closed');
    };
    const app = host({
      speak: refusal,
      store: { has: closed, get: async () => null, put: async () => {}, isReady: () => true },
    });
    await app.endpoint.recordings.ready();
    expect(app.seam.known('雨は嫌いだ。', 'word:雨')).toBe(null);
    expect(app.seam.known(RAIN, 'word:雨')).toBe(true);
    expect(await app.read('word:雨', ['雨は嫌いだ。'])).toBe('error:no-recording');
    expect(app.seam.known('雨は嫌いだ。', 'word:雨')).toBe(false);
  });
  it('after ten minutes it asks again, first for the host’s own answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let credit = false;
    const app = host({
      speak: () => (credit ? clip() : refusal()),
    });
    expect(await app.read('word:雨', ['雨は嫌いだ。'])).toBe('error:no-recording');
    credit = true;
    expect(await app.read('word:雨', ['雨は嫌いだ。'])).toBe('error:no-recording');
    const before = app.asked.route;
    vi.setSystemTime(Date.now() + 10 * 60 * 1000 + 1);
    expect(await app.read('word:雨', ['雨は嫌いだ。'])).toBe('done');
    expect(app.asked.route).toBe(before + 1);
    expect(app.asked.speak).toEqual(['雨は嫌いだ。', '雨は嫌いだ。']);
  });
});

describe('the Study Room', () => {
  const GUID = 'nsrs-v-00000000abcd';
  const input = (text) => ({
    format: 'nsrs-speech-input',
    version: 1,
    inputKey: `key:${text}`,
    segments: [{ language: 'ja', text, pronunciationDirectives: [] }],
    profile: {},
  });
  const room = (options) => {
    const app = host(options);
    const kept = new Map();
    const bridge = createStudyVoiceBridge({
      origin: APP,
      credentialRequired: false,
      hasVoice: () => app.endpoint.available(),
      clips: {
        peek: (key) => kept.get(key) ?? null,
        has: (key) => kept.has(key),
        isReady: () => true,
        get: async (key) => kept.get(key) ?? null,
        put: async (key, one) => void kept.set(key, one),
      },
      fetch: app.fetch,
      online: () => true,
      recordings: app.endpoint.recordings,
      makesNew: app.endpoint.makesNew,
      noneNew: app.endpoint.noneNew,
      recheck: app.endpoint.recheck,
    });
    return { ...app, bridge };
  };
  it('a looked-up word is heard from its recording by the reading its box prints, and never by a guess', async () => {
    const study = room({ speak: clip });
    const spicy = await study.bridge.speak('word:辛い', input('辛い'), { reading: 'からい' });
    expect(spicy).toMatchObject({
      ok: true,
      cache: 'local',
      voice: VOICE_ROSTER[voices['word:辛い']],
    });
    expect(study.asked.files).toEqual([`${nameOf('からい、', voices['word:辛い'])}.mp3`]);
    expect(study.asked.speak).toEqual([]);
    // another reading, or none printed: the voice is asked, as before
    expect((await study.bridge.speak('word:辛い', input('辛い'), { reading: 'つらい' })).ok).toBe(
      true,
    );
    expect(study.asked.files).toHaveLength(1);
    expect(study.asked.speak).toEqual(['辛い']);
  });
  it('the studied word itself keeps its card’s voice while a new clip can be made, and takes the recording when none can', async () => {
    const cardVoice = await own(`card:${GUID}`);
    const word = KEYS.find(
      (key) => voices[key] !== cardVoice && ['word:辛い', 'word:口'].includes(key),
    );
    const [term, reading, spoken] =
      word === 'word:辛い' ? ['辛い', 'からい', 'からい、'] : ['口', 'くち', '口'];
    const rich = room({ speak: clip });
    await rich.bridge.speak(GUID, input(term), { reading });
    expect(rich.asked.files).toEqual([]);
    const poor = room({ route: { newClips: false }, speak: refusal });
    await poor.endpoint.available();
    expect((await poor.bridge.speak(GUID, input(term), { reading })).ok).toBe(true);
    expect(poor.asked.files).toEqual([`${nameOf(spoken, voices[word])}.mp3`]);
  });
  it('a sentence without a recording ends with the study screen’s own calm line, and is asked for once', async () => {
    const study = room({ speak: refusal });
    const first = await study.bridge.speak(GUID, input('風が吹く。'));
    expect(first).toEqual({ ok: false, error: 'recording-missing' });
    expect(await study.bridge.speak(GUID, input('風が吹く。'))).toEqual(first);
    expect(study.asked.speak).toEqual(['風が吹く。']);
    await study.bridge.speak(GUID, input('雪が降る。'));
    expect(study.asked.speak.at(-1)).toBe('雪が降る。');
  });
  it('a clip the server keeps is heard while nothing new is made', async () => {
    const study = room({
      route: { newClips: false },
      speak: (text) => (text === '風が吹く。' ? clip() : refusal()),
    });
    expect((await study.bridge.speak(GUID, input('風が吹く。'))).ok).toBe(true);
    expect(study.asked.speak).toEqual(['風が吹く。']);
  });
});

const body = (text, voiceKey) =>
  JSON.stringify({
    format: 'nsrs-speech-input',
    version: 1,
    inputKey: 'x',
    segments: [{ language: 'ja', text, pronunciationDirectives: [] }],
    profile: {
      model: VOICE_MODEL,
      providerRoute: 'fal',
      settings: { language_code: 'ja' },
      voice: VOICE_ROSTER[0],
    },
    voiceKey,
  });

describe('the route', () => {
  const ask = (route, text, search = '') =>
    route(
      new Request(`${APP}${SPEAK_PATH}${search}`, {
        method: 'POST',
        headers: { origin: APP, 'content-type': 'application/json' },
        body: bodyOf(text),
      }),
    );
  const bodyOf = (text) => {
    const input = JSON.parse(body(text, 'word:雨'));
    return JSON.stringify(input);
  };
  it('its answer names the list of recordings, and says when nothing new is made', async () => {
    const answer = async (options) =>
      (await createSpeakRoute(options)(new Request(`${APP}${ROUTE_PATH}`))).json();
    expect(
      await answer({ falKey: () => 'k', recordings: '/api/recordings/map.json' }),
    ).toMatchObject({
      voice: true,
      recordings: '/api/recordings/map.json',
    });
    expect(await answer({ falKey: () => 'k' })).not.toHaveProperty('recordings');
    expect(await answer({ falKey: () => 'k' })).not.toHaveProperty('newClips');
    expect((await answer({ falKey: () => null })).newClips).toBe(false);
  });
  it('an account without credit is asked once in ten minutes, and kept clips play on', async () => {
    let clock = 1_000_000;
    let asked = 0;
    const store = memoryClipStore();
    const rows = [];
    const route = createSpeakRoute({
      falKey: () => 'k',
      store,
      now: () => clock,
      record: (row) => rows.push(row),
      synthesize: (text, options) =>
        falSynthesize(text, {
          ...options,
          fetch: async () => {
            asked += 1;
            return Response.json(
              { detail: 'User is locked. Reason: Exhausted balance.' },
              { status: 403 },
            );
          },
        }),
    });
    const key = await clipKey('雨。', await voiceForSeed('word:雨'));
    await store.put(key, { bytes: new Uint8Array(silentMp3()), contentType: 'audio/mpeg' });
    const first = await ask(route, '風。');
    expect([first.status, await first.json()]).toEqual([
      503,
      { error: 'voice-unavailable', reason: 'no-balance' },
    ]);
    expect((await ask(route, '風。')).status).toBe(503);
    expect((await ask(route, '雪。')).status).toBe(503);
    expect(asked).toBe(1);
    expect(rows).toEqual([]);
    expect((await ask(route, '雨。')).status).toBe(200);
    expect((await (await route(new Request(`${APP}${ROUTE_PATH}`))).json()).newClips).toBe(false);
    clock += NO_BALANCE_MS + 1;
    expect((await ask(route, '風。')).status).toBe(503);
    expect(asked).toBe(2);
  });
  it('another refusal of the provider is no word about credit', async () => {
    const route = createSpeakRoute({
      falKey: () => 'k',
      synthesize: (text, options) =>
        falSynthesize(text, { ...options, fetch: async () => new Response('no', { status: 403 }) }),
    });
    expect((await ask(route, '風。')).status).toBe(502);
  });
  it('a text the provider will not take is named so, and nothing else is', async () => {
    const route = createSpeakRoute({
      falKey: () => 'k',
      synthesize: (text, options) =>
        falSynthesize(text, {
          ...options,
          fetch: async () => new Response('no', { status: text === '風。' ? 422 : 500 }),
        }),
    });
    const wind = await ask(route, '風。');
    expect([wind.status, await wind.json()]).toEqual([
      502,
      { error: 'voice-unavailable', reason: 'sentence-refused' },
    ]);
    const rain = await ask(route, '雨。');
    expect([rain.status, await rain.json()]).toEqual([502, { error: 'voice-unavailable' }]);
  });
  it('on a Node server the recordings’ own folder answers too, by the very words and the voice', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bunki-recordings-'));
    const files = join(dir, 'recordings');
    const snow = await clipKey('雪だ。', await voiceForSeed('word:雨'));
    mkdirSync(files);
    mkdirSync(join(dir, 'cache'));
    writeFileSync(join(dir, 'cache', `${snow}.mp3`), silentMp3());
    writeFileSync(
      join(files, `${await clipKey(RAIN, await voiceForSeed('word:雨'))}.mp3`),
      silentMp3(),
    );
    const voice = createNodeVoice({
      cacheDir: join(dir, 'cache'),
      recordings: '/api/recordings/map.json',
      recordingsDir: files,
    });
    const server = createServer((req, res) => void voice.serve(req, res));
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const post = (text) =>
      fetch(`${origin}${SPEAK_PATH}`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: bodyOf(text),
      });
    try {
      // it makes nothing new without a key: its answer says so, and which clips it keeps besides the recordings
      expect(await (await fetch(`${origin}${ROUTE_PATH}`)).json()).toMatchObject({
        recordings: '/api/recordings/map.json',
        newClips: false,
        kept: snow.slice(0, 8),
      });
      for (const text of [RAIN, '雪だ。']) {
        const kept = await post(text);
        expect(kept.status).toBe(200);
        expect(Buffer.from(await kept.arrayBuffer()).length).toBe(silentMp3().length);
      }
      expect((await post('風だ。')).status).toBe(503);
    } finally {
      await new Promise((done) => server.close(done));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('an article at an address without a voice', () => {
  it('is looked at again once the device’s own index has been read', () => {
    const source = readFileSync(
      new URL('../prototypes/corridor/modules/voice-layer.mjs', import.meta.url),
      'utf8',
    );
    const from = source.indexOf('  const canRead = new WeakMap();');
    const to = source.indexOf('  const readerApi = {', from);
    expect(from).toBeGreaterThan(0);
    expect(to).toBeGreaterThan(from);
    let ready = false,
      looks = 0;
    const heard = runInNewContext(`${source.slice(from, to)}\narticleHeard`, {
      voiceless: () => true,
      endpoint: { recordings: { edition: 'test-1' } },
      clips: { isReady: () => ready },
      wholeHeard: () => {
        looks += 1;
        return ready;
      },
    });
    const article = {},
      plan = [{ text: '一。' }, { text: '二。' }];
    expect(heard(article, plan, 'article:a')).toBe(false);
    expect(heard(article, plan, 'article:a')).toBe(false);
    expect(looks).toBe(1);
    ready = true;
    expect(heard(article, plan, 'article:a')).toBe(true);
    expect(heard(article, plan, 'article:a')).toBe(true);
    expect(looks).toBe(2);
  });
});

describe('the front of a card whose passage nobody has recorded', () => {
  it('a kanji card reads its passage whole, sentence by sentence, and nothing without it', () => {
    const front = { kind: 'ji', pieces: ['彼は', '産を持つ。家も広い。'] };
    expect(
      deckFrontReads({ ...front, whole: '彼は財産を持つ。家も広い。' }, spokenSentences),
    ).toEqual([{ text: '彼は財産を持つ。' }, { text: '家も広い。' }]);
    expect(deckFrontReads(front, spokenSentences)).toBe(null);
  });
  /** The layer's own press, lifted from its source; `answers` says how each read it starts ends. */
  function presser(answers) {
    const source = readFileSync(
      new URL('../prototypes/corridor/modules/voice-layer.mjs', import.meta.url),
      'utf8',
    );
    const from = source.indexOf('  function speakFrom(button, request) {');
    const to = source.indexOf('  /** The word the read yielded to has ended', from);
    expect(from).toBeGreaterThan(0);
    expect(to).toBeGreaterThan(from);
    const reads = [],
      lines = [];
    const press = runInNewContext(`let spoken = null; ${source.slice(from, to)}\nspeakFrom`, {
      inOneBreath: (sentences) => sentences,
      audible: (sentences) => sentences,
      manualPassage: false,
      dropLine() {},
      tapLoading: () => false,
      tapSpeaking: () => false,
      standLine: (onNote, line) => onNote?.(line),
      silenceLine: (why) => why,
      readerBusy: () => false,
      prime() {},
      reader: { justStopped: null, rate: 1 },
      anchorOf: () => null,
      host: {},
      yieldEnded() {},
      barChanged() {},
      standing: null,
      seam: {
        read(asked) {
          reads.push(asked);
          const [state, code] = answers.shift();
          if (state === 'done') asked.onSource();
          asked.onState(state, code);
          return { state };
        },
      },
    });
    const button = {
      isConnected: true,
      dataset: {},
      classList: { toggle() {} },
      setAttribute() {},
      removeAttribute() {},
    };
    return {
      reads,
      lines,
      press: (request) => press(button, { onNote: (l) => lines.push(l), ...request }),
    };
  }
  const passage = [{ text: '長い文だ。' }, { text: '次の文だ。' }];

  it("says the card's word instead, once, and no line stands", () => {
    const { reads, lines, press } = presser([['error', 'no-recording'], ['done']]);
    press({ sentences: passage, voiceKey: 'word:交渉', instead: [{ text: 'こうしょう' }] });
    expect(reads.map((read) => read.sentences.map((one) => one.text))).toEqual([
      ['長い文だ。', '次の文だ。'],
      ['こうしょう'],
    ]);
    expect(reads[1].voiceKey).toBe('word:交渉');
    expect(lines.filter(Boolean)).toEqual([]);
  });

  it('says why when the word is not recorded either, and never asks a third time', () => {
    const { reads, lines, press } = presser([
      ['error', 'no-recording'],
      ['error', 'no-recording'],
    ]);
    press({ sentences: passage, voiceKey: 'word:交渉', instead: [{ text: 'こうしょう' }] });
    expect(reads).toHaveLength(2);
    expect(lines).toEqual(['no-recording']);
  });

  it('leaves every other silence, and a front that hides its word, as they are', () => {
    const other = presser([['error', 'offline']]);
    other.press({ sentences: passage, voiceKey: 'word:交渉', instead: [{ text: 'こうしょう' }] });
    expect(other.reads).toHaveLength(1);
    const hidden = presser([['error', 'no-recording']]);
    hidden.press({ sentences: passage, voiceKey: 'word:交渉', instead: null });
    expect(hidden.reads).toHaveLength(1);
    expect(hidden.lines).toEqual(['no-recording']);
  });
});

describe('a Study card whose passage nobody has recorded', () => {
  const cards = [
    { guid: 'a', term: '交渉', reading: 'こうしょう', ja: '長い交渉だ。次の文だ。' },
    { noteGuid: 'g', term: '〜前に／〜てから', reading: '', ja: '寝る前に読む。' },
  ];
  /** The frame's own bridge, lifted from its source; `reply(target, text)` is the parent's answer. */
  function room(reply, { back = true } = {}) {
    const source = readFileSync(
      new URL('../prototypes/corridor/decks/player/shared-frame.mjs', import.meta.url),
      'utf8',
    );
    const from = source.indexOf('    const printedReading=(input)=>{');
    const to = source.indexOf('  // Bunki', from);
    const asked = [];
    const window = {
      document: {
        querySelector: (css) =>
          back && css.includes('section.study[data-study="back"]') ? {} : null,
      },
    };
    const voicePort = {
      speak: async (target, input, options) => {
        asked.push([target, input.segments[0].text, options?.reading ?? '']);
        return reply(target, input.segments[0].text);
      },
    };
    const body = source.slice(from, to).replace(/\}\s*$/u, '');
    runInNewContext(body, {
      window,
      voicePort,
      port: {},
      catalog: cards,
      attachRaw: (one) => one,
      structuredClone,
    });
    const say = (target, text) => window.nihongoSpeak.speak(target, { segments: [{ text }] });
    return { asked, say };
  }
  const missing = { ok: false, error: 'recording-missing' };
  const words = (target) => (target.startsWith('word:') ? { ok: true, cache: 'local' } : missing);

  it('says its word where the passage begins, and the next sentence ends the read as before', async () => {
    const { asked, say } = room(words);
    expect(await say('card:a', '長い交渉だ。')).toMatchObject({ ok: true });
    expect(await say('card:a', '次の文だ。')).toEqual(missing);
    expect(asked).toEqual([
      ['card:a', '長い交渉だ。', ''],
      ['word:交渉', '交渉', 'こうしょう'],
      ['card:a', '次の文だ。', ''],
    ]);
    // the engine names the card by its GUID alone where it asks for one clip
    expect(await say('a', '長い交渉だ。')).toMatchObject({ ok: true });
  });

  it('a grammar card says its pattern, which is asked for as it is printed', async () => {
    const { asked, say } = room(words);
    expect(await say('card:g', '前に、てから')).toMatchObject({ ok: true });
    expect(asked[1]).toEqual(['word:〜前に／〜てから', '前に／てから', '']);
  });

  it('nothing is said in its place on the question side, after another refusal, or without the word', async () => {
    const front = room(words, { back: false });
    expect(await front.say('a', '長い交渉だ。')).toEqual(missing);
    expect(front.asked).toHaveLength(1);
    const offline = room(() => ({ ok: false, error: 'network-failed' }));
    expect(await offline.say('a', '長い交渉だ。')).toEqual({ ok: false, error: 'network-failed' });
    expect(offline.asked).toHaveLength(1);
    const none = room(() => missing);
    expect(await none.say('a', '長い交渉だ。')).toEqual(missing);
  });
});
