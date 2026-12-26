/* global Request */
/**
 * The recordings of a day: every line of an article in the article's one agreed voice, made through the app's own voice
 * route (services/voice/speak.mjs) and kept under the names the app asks for. Nothing is made without a key, nor above the
 * sum given; what would be needed is always said first.
 */
import { join } from 'node:path';

import { SPEAK_PROFILE } from '../../prototypes/corridor/modules/nihongo-speech/audio/speak-keys.mjs';
import {
  spokenSentences,
  spokenText,
  voiceKeyOf,
} from '../../prototypes/corridor/modules/voice-seam.mjs';
import { diskClipStore, fileLedger } from '../../services/voice/node.mjs';
import { clipKey, createSpeakRoute, voiceForRequest } from '../../services/voice/speak.mjs';

const DOLLARS_A_SIGN = 0.08 / 1000;
const ORIGIN = 'http://127.0.0.1';

/** A reading printed in brackets behind its word, as the app looks for one (dictionary.mjs, phoneticAnnotationCandidates). */
const PRINTED =
  /([\p{Script=Han}々〆ヶ][\p{Script=Hiragana}\p{Script=Katakana}ー]*)[（(][\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+[）)]/gu;

/**
 * The paragraphs of a body as its page reads them out. The app reads each by itself: a heading without 。 is its own line. It
 * leaves out a printed reading it can tell for one, and what it can tell depends on the names it has loaded; so a paragraph
 * with one is given both ways, and neither is without its recording.
 */
const paragraphsOf = ({ tokens, paras }) => {
  const starts = [...new Set([0, ...paras])]
    .filter((at) => at < tokens.length)
    .sort((a, b) => a - b);
  return starts.flatMap((at, i) => {
    const text = tokens
      .slice(at, starts[i + 1])
      .map(({ s }) => s)
      .join('');
    return [...new Set([text, text.replace(PRINTED, '$1')])];
  });
};

/** Every line of the bodies once a voice, with the name of its clip. */
export async function spokenLines(bodies) {
  const lines = new Map();
  for (const body of bodies) {
    const { id } = body;
    const voiceKey = voiceKeyOf('article', id);
    const voice = await voiceForRequest({ voiceKey });
    for (const one of paragraphsOf(body).flatMap(spokenSentences)) {
      const say = spokenText(one.text);
      const key = await clipKey(say, voice);
      if (say && !lines.has(key)) lines.set(key, { id, say, voiceKey, key });
    }
  }
  return [...lines.values()];
}

/**
 * Makes what is missing, up to `most` dollars. `quiet`: lines the voice's maker refused before; they are not asked again.
 * { lines, missing, quiet, dollars, spent }: `missing` is what still has no recording and is not quiet.
 */
export async function recordLines(
  bodies,
  { dir, falKey = null, most = 0, quiet = [], synthesize } = {},
) {
  const store = diskClipStore(dir);
  const refused = new Set(quiet);
  const lines = await spokenLines(bodies);
  const missing = [];
  for (const line of lines)
    if (!refused.has(line.say) && !(await store.get(line.key))) missing.push(line);
  const cost = (some) => some.reduce((sum, { say }) => sum + [...say].length, 0) * DOLLARS_A_SIGN;
  const dollars = cost(missing);
  if (!falKey || !missing.length || dollars > most)
    return { lines, missing, quiet: [...refused], dollars, spent: 0 };
  const writes = [];
  const route = createSpeakRoute({
    falKey: () => falKey,
    store,
    guard: { allows: () => true },
    record: fileLedger(join(dir, 'ledger.jsonl')),
    // the route answers before the clip is on disk: every write is waited for below
    waitUntil: (promise) => void writes.push(promise),
    ...(synthesize ? { synthesize } : {}),
  });
  const queue = [...missing];
  const made = [];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let line = queue.shift(); line; line = queue.shift()) {
        const response = await route(
          new Request(`${ORIGIN}/v1/audio/speak`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: ORIGIN },
            body: JSON.stringify({
              profile: SPEAK_PROFILE,
              segments: [{ language: 'ja', text: line.say, pronunciationDirectives: [] }],
              voiceKey: line.voiceKey,
            }),
          }),
        );
        if (response.ok) made.push(line);
        else if ((await response.json().catch(() => null))?.reason === 'sentence-refused')
          refused.add(line.say);
      }
    }),
  );
  await Promise.allSettled(writes);
  const left = [];
  for (const line of missing)
    if (!refused.has(line.say) && !(await store.get(line.key))) left.push(line);
  return { lines, missing: left, quiet: [...refused], dollars, spent: cost(made) };
}
