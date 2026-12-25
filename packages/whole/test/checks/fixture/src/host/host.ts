/** Planted offender: the host builds its own player instead of being handed one by the shell. */
import { player } from '../player/player';
import type { FixtureCall } from './types';

export interface FixtureHost {
  call: FixtureCall;
  playing: string;
}

export const host: FixtureHost = { call: { id: 'h' }, playing: player };
