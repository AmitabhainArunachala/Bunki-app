/**
 * The voice route's per-client lock (VOICE.RATE, 2026-12-20). The phone copy's Worker (services/voice/speak.mjs) asks
 * `env.VOICE_RATE.limit({ key })` before it pays for a new clip, and makes the clip only when the answer is
 * `{ success: true }`. A classic Pages project cannot hold a Rate Limiting binding itself (wrangler refuses
 * "ratelimits" in a Pages config, and the Pages project API has no such field), so the binding lives in this small
 * Worker, which the Pages project reaches over a service binding named VOICE_RATE and calls by RPC.
 *
 * The numbers (how many new clips per client in how many seconds) live in ./wrangler.jsonc, beside the binding.
 * Kept clips are never counted: the route asks only before it makes a new one.
 *
 * The lock fails closed: with no binding, a binding that throws or an answer that is not a plain yes, the answer is
 * no. The route then answers 429 and the app waits 60 s before it asks for a new clip again.
 */
/* global Response */

/** The Rate Limiting binding's name in ./wrangler.jsonc. */
export const RATE_BINDING = 'CLIENT_RATE';
const MAX_KEY = 256;

/** One client's turn: `{ success }`, and nothing else crosses back. */
export async function clientLimit(env, options) {
  const binding = env?.[RATE_BINDING];
  if (!binding || typeof binding.limit !== 'function') return { success: false };
  const given = options && typeof options.key === 'string' ? options.key.trim() : '';
  const key = given.slice(0, MAX_KEY) || 'anyone';
  try {
    const answer = await binding.limit({ key });
    return { success: answer?.success === true };
  } catch {
    return { success: false };
  }
}

/** The Worker's entrypoint, given the runtime's WorkerEntrypoint (worker.mjs passes it; tests pass a stand-in). */
export function voiceRateEntrypoint(Base) {
  return class VoiceRate extends Base {
    /** RPC from the voice route: `{ key }` names the client (its address). */
    async limit(options) {
      return clientLimit(this.env, options);
    }

    /** No public address answers anything. */
    async fetch() {
      return new Response('not found', { status: 404 });
    }
  };
}
