import type { SharedEngine } from './types';

/** The only line in the whole app that names the shared study engine's file. */
const FRONT_DOOR = '../../../../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';

const loaded = new Map<string, Promise<SharedEngine>>();

/** `where`: the address of the engine's file in a built folder; left out, the one in this repository. */
export function sharedEngine(
  where = new URL(FRONT_DOOR, import.meta.url).href,
): Promise<SharedEngine> {
  const there = loaded.get(where) ?? open(where);
  loaded.set(where, there);
  // a file that didn't come is asked for again next time
  there.catch(() => loaded.delete(where));
  return there;
}

async function open(where: string): Promise<SharedEngine> {
  const engine = (await import(/* @vite-ignore */ where)) as {
    ENGINE_METADATA: { api: string; policyId: string };
    dayBounds: SharedEngine['dayBounds'];
    studyDayAllowance: SharedEngine['studyDayAllowance'];
  };
  return {
    api: engine.ENGINE_METADATA.api,
    policy: engine.ENGINE_METADATA.policyId,
    dayBounds: engine.dayBounds,
    studyDayAllowance: engine.studyDayAllowance,
  };
}
