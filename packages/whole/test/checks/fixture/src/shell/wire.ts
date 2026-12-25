/** Fixture: the shell may take every part in its hands. */
import { host } from '../host/host';
import { player } from '../player/player';
import { rows } from '../record/rows';
import { name } from '../rooms/b/room';

export const wired = [host.playing, player, name, ...rows];
