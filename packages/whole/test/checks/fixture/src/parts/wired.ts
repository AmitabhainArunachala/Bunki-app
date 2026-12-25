/** Planted offender: the parts may wire what lies further in, but they know no room. */
import { player } from '../player/player';
import { rows } from '../record/rows';
import type { call } from '../rooms/b/room';

export const wired: [string, string[], typeof call | null] = [player, rows, null];
