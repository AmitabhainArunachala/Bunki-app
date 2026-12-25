import type { Id, Line, Ms } from '../core/types';
import { checkLine, type Fill } from './gaps';
import type { Thinker, Told } from './types';

/** How long after the touch each wave may still arrive. */
export const WAVE_MS = { own: 333, quick: 2_000, deep: 10_000 } as const;
export type WaveName = keyof typeof WAVE_MS;
const ORDER: WaveName[] = ['own', 'quick', 'deep'];

export interface Wave {
  wave: WaveName;
  by: Id;
  lines: Line[];
  took: Ms;
}
export interface Missed {
  wave: WaveName;
  why: 'nobody there' | 'late' | 'overtaken' | 'failed' | 'nothing to show';
}

export interface Clock {
  now(): Ms;
  wait(ms: Ms): Promise<void>;
}

export const realClock: Clock = {
  now: () => Date.now(),
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
};

/**
 * One answer in three waves. Each is shown as it comes, if it comes within its limit and passes the wall.
 * A later wave replaces an earlier one, so an earlier one that arrives after it is dropped.
 */
export async function answer(
  told: Told,
  by: Partial<Record<WaveName, Thinker>>,
  show: (wave: Wave) => void,
  tools: { clock: Clock; fill: Fill },
): Promise<{ shown: Wave[]; missed: Missed[] }> {
  const start = tools.clock.now();
  const shown: Wave[] = [];
  const missed: Missed[] = [];
  let reached = -1;

  const one = async (wave: WaveName, rank: number): Promise<void> => {
    const thinker = by[wave];
    if (!thinker) return void missed.push({ wave, why: 'nobody there' });
    const stop = new AbortController();
    const late = tools.clock.wait(WAVE_MS[wave]).then(() => 'late' as const);
    const said = thinker.think(told, stop.signal).catch(() => 'failed' as const);
    const got = await Promise.race([said, late]);
    if (got === 'late' || got === 'failed') {
      stop.abort();
      return void missed.push({ wave, why: got });
    }
    const took = tools.clock.now() - start;
    if (took > WAVE_MS[wave]) return void missed.push({ wave, why: 'late' });
    if (rank < reached) return void missed.push({ wave, why: 'overtaken' });
    const lines = got.lines
      .map((line) => checkLine(line, tools.fill))
      .filter((line): line is Line => line !== null);
    if (lines.length === 0) return void missed.push({ wave, why: 'nothing to show' });
    reached = rank;
    const out: Wave = { wave, by: thinker.id, lines, took };
    shown.push(out);
    show(out);
  };

  await Promise.all(ORDER.map(one));
  return { shown, missed };
}
