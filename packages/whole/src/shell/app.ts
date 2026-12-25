import type { Id } from '../core/types';
import { createParts } from '../parts/index';
import type { Parts, Ports } from '../parts/index';
import type { SharedEngine } from '../study/index';
import { createRoomList } from './rooms';
import { startShell } from './shell';
import type { Shell } from './shell';
import { roomOfAddress } from './way';

export interface AppOptions {
  document: Document;
  ports?: Ports;
  engine?: Promise<SharedEngine>;
  /** where to open, `#/tea`; an address nobody knows opens the first room */
  address?: string;
  onAddress?(address: string): void;
}

export interface App {
  shell: Shell;
  parts: Parts;
  /** every room that has an address, in the order of the bar */
  rooms: Id[];
  /** goes to the room of an address; one that nobody knows changes nothing */
  visit(address: string): Promise<void>;
}

/** The whole app for one invented learner: the parts, every room, and the shell round them. */
export function startApp(options: AppOptions): App {
  const { document, ports, engine, address, onAddress } = options;
  const parts = createParts({
    ...(ports ? { ports } : {}),
    ...(engine ? { engine } : {}),
  });
  const rooms = createRoomList(parts);
  const ids = rooms.list.map((room) => room.manifest.id);
  const start = roomOfAddress(address ?? '', ids);
  const shell = startShell({
    document,
    parts,
    rooms: rooms.list,
    behind: [rooms.word],
    open: rooms.open,
    ...(start === null ? {} : { start }),
    ...(onAddress ? { onAddress } : {}),
  });
  return {
    shell,
    parts,
    rooms: ids,
    visit(to) {
      const room = roomOfAddress(to, ids);
      return room === null ? shell.settled() : shell.go(room);
    },
  };
}
