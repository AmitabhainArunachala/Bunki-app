import type { Id, Line, Ms } from '../core/types';
import type { Ear, Judge, Voice } from '../host/talk';
import type { Said, Thinker } from './types';
import type { Clock } from './waves';

/** Stand-ins for the providers. No network, no key, no sound: they answer what they were given, after a set time. */

export function standInThinker(id: Id, lines: Line[], after: Ms, clock: Clock): Thinker {
  return {
    id,
    async think(): Promise<Said> {
      await clock.wait(after);
      return { lines };
    },
  };
}

export function brokenThinker(id: Id): Thinker {
  return { id, think: () => Promise.reject(new Error('no line to the provider')) };
}

export const standInEar: Ear = {
  async *hear() {
    yield { words: [], final: true };
  },
};

export const standInJudge: Judge = { look: () => Promise.resolve([]) };

export const standInVoice: Voice = {
  async *say(_line, who) {
    yield { sound: { ref: `sound:stand-in-${who}@0`, voice: who }, words: [] };
  },
};

/** A clock moved by hand, so that a test of ten seconds takes none. */
export function handClock(): Clock & { advance(ms: Ms): Promise<void> } {
  let now = 0;
  let waiting: { at: Ms; done: () => void }[] = [];
  const settle = async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  };
  return {
    now: () => now,
    wait: (ms) => new Promise((done) => waiting.push({ at: now + ms, done })),
    async advance(ms) {
      const end = now + ms;
      await settle();
      for (;;) {
        const next = waiting.filter((w) => w.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        waiting = waiting.filter((w) => w !== next);
        now = next.at;
        next.done();
        await settle();
      }
      now = end;
    },
  };
}
