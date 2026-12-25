/** Planted offenders: a room that builds its own host, borrows a type of the player, takes a package, reaches out of the
 *  app, and looks at the clock. */
import { sep } from 'node:path';
// @ts-expect-error nothing lies there in the fixture; the check reads the path
import { cards } from '../../../../domain/src/index';
import { host } from '../../host/host';
import type { player } from '../../player/player';

interface Receipt {
  savedAt: number;
}

export const own: [string, unknown, typeof host, typeof player | null] = [sep, cards, host, null];
export const now = (): number => Date.now();
export const when = (receipt: Receipt): number => receipt.savedAt;
