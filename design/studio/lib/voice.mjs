/* global AbortSignal, URL, fetch, process */
// The voice of the cards. All Japanese speech comes from recordings in four chosen ElevenLabs voices. A word keeps one voice for its
// whole card, picked by the same rule as in the app (services/voice/speak.mjs). A line with no recording is silent: a card never
// falls back to the voice of a phone or a browser.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './store.mjs';

export const MODEL = 'elevenlabs/tts/eleven-v4';
export const ROSTER = [
  ['Sakura', 'EGPLqH9Wz2tNLu58EJVR'],
  ['Asahi', 'GKDaBI8TKSBJVhsCLD6n'],
  ['Aki', 'ngvNHfiCrXLPAHcTrZK1'],
  ['Takumi', 'hV5AJXCCNGT56GPYPLiG'],
];
const PRICE = 0.08 / 1000; // dollars for each character
const RATE = 24000;

export function voiceOf(word) {
  const [name, id] = ROSTER[Number.parseInt(createHash('sha256').update(`word:${word.normalize('NFC')}`).digest('hex').slice(0, 8), 16) % ROSTER.length];
  return { name, id };
}

/** A comma set on its own is not something to say. */
export const speaks = (text) => /[\p{L}\p{N}]/u.test(text);

const plain = (s) => s.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
/** Every line the page can say. */
export const linesOf = (html) => [...new Set([...html.matchAll(/\bdata-say="([^"]*)"/gu)].map(([, s]) => plain(s)))].filter(speaks);

const fileOf = (word) => join(HOME, 'voice', `${word.normalize('NFC')}.json`);
export function recordings(word) {
  const { name } = voiceOf(word);
  const empty = { word: word.normalize('NFC'), voice: name, model: MODEL, lines: {} };
  return existsSync(fileOf(word)) ? JSON.parse(readFileSync(fileOf(word), 'utf8')) : empty;
}
export const missing = (word, html) => {
  const { lines } = recordings(word);
  return linesOf(html).filter((s) => !lines[s]);
};

/** What the page carries: {line: mp3 in base64}. Lines the page no longer has are left out. */
export function pageVoice(word, html) {
  const { lines } = recordings(word);
  return Object.fromEntries(linesOf(html).filter((s) => lines[s]).map((s) => [s, lines[s].mp3]));
}

export function save(word, lines) {
  mkdirSync(join(HOME, 'voice'), { recursive: true });
  const { voice, model } = recordings(word);
  const rows = Object.entries(lines).map(([say, clip]) => `    ${JSON.stringify(say)}: ${JSON.stringify(clip)}`);
  writeFileSync(fileOf(word), `{\n  "word": ${JSON.stringify(word.normalize('NFC'))},\n  "voice": ${JSON.stringify(voice)},\n  "model": ${JSON.stringify(model)},\n  "lines": {\n${rows.join(',\n')}\n  }\n}\n`);
  return fileOf(word);
}

/** Silence off both ends, every line equally loud, small enough for a page. Needs ffmpeg. */
function tidy(mp3) {
  const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 1 << 28 });
  const raw = ffmpeg(['-i', '-', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], mp3);
  const wave = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const peak = wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  if (peak < 0.01) throw new Error('the recording is silent');
  const loud = (v) => Math.abs(v) > peak * 0.03;
  const from = Math.max(0, wave.findIndex(loud) - RATE * 0.06);
  const cut = wave.slice(from, wave.findLastIndex(loud) + RATE * 0.16);
  const voiced = cut.filter((v) => Math.abs(v) > peak * 0.1);
  const level = Math.min(0.12 / Math.sqrt(voiced.reduce((sum, v) => sum + v * v, 0) / voiced.length), 0.89 / peak);
  const fade = RATE * 0.02;
  const out = cut.map((v, i) => v * level * Math.min(1, (cut.length - i) / fade));
  return ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '56k', '-f', 'mp3', '-'], Buffer.from(out.buffer));
}

async function speak(text, id) {
  const answer = await fetch(`https://fal.run/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice: id, language_code: 'ja' }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!answer.ok) throw new Error(`the voice service answered ${answer.status} for "${text}"`);
  const url = new URL((await answer.json()).audio.url);
  if (url.protocol !== 'https:' || !/^(?:v[a-z0-9]+\.)?fal\.media$/u.test(url.hostname)) throw new Error('the recording came from an unknown address');
  const file = await fetch(url, { signal: AbortSignal.timeout(90_000) });
  if (!file.ok) throw new Error(`the recording of "${text}" did not load`);
  return Buffer.from(await file.arrayBuffer());
}

export const costOf = (says, written = {}) => says.reduce((sum, s) => sum + (written[s] ?? s).length, 0) * PRICE;

/** Buys the recordings of these lines. `written` gives a line's kanji form, which is read with a truer accent than bare kana. */
export async function record(word, says, written = {}) {
  const { id } = voiceOf(word);
  const { lines } = recordings(word);
  for (const s of says) {
    const sent = written[s] ?? s;
    lines[s] = { sent, mp3: tidy(await speak(sent, id)).toString('base64') };
    save(word, lines); // after each one, so that nothing paid for is lost
  }
  return fileOf(word);
}
