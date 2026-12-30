/** W01 · wall-does-not-load-the-host. The Wall no longer pulls the whole app in behind its back, so it can stand in a
 * page of its own; "Quiet Writing Room" on a kanji still opens the writing room, through the port.
 *
 * What a change must give this check: a method of posterHost() that opens the writing room (its name is free;
 * `openWritingRoom` is the name in the papers), and its use in the kanji folders as `host.<name>`.
 * How it could be true for nothing: the import goes and the writing room with it, or the import moves one file on. So a
 * method of the port has to reach the stroke page and be used by the Wall, and the way from every kanji file through
 * everything it imports is followed. */
import {
  HOST,
  importsOf,
  kanjiScripts,
  namesBehind,
  portOf,
  reached,
  short,
  some,
  usesOfPort,
} from './source.mjs';

const ROOM = ['openStrokePage', 'renderStrokePage'];

export const check = {
  id: 'W01',
  needs: 'source',
  async run(t) {
    const files = kanjiScripts(t);
    const direct = files.flatMap((path) =>
      importsOf(t, path)
        .filter((one) => one.target === HOST || one.target === null)
        .map((one) => `${short(path)}:${one.line} imports ${one.late ? 'late ' : ''}${one.spec}`),
    );
    const way = reached(t, files).get(HOST);
    const doors = portOf(t).filter(([, body, path]) => {
      const names = namesBehind(t, body, path);
      return ROOM.some((name) => names.has(name));
    });
    const used = doors.flatMap(([name]) =>
      usesOfPort(t, files, name).map((at) => `${name} at ${at}`),
    );
    const faults = [];
    if (direct.length) faults.push(some(direct));
    else if (way) faults.push(`the host is still loaded by way of ${way.map(short).join(' > ')}`);
    if (!doors.length) faults.push('no method of the port opens the writing room');
    else if (!used.length) faults.push(`the Wall never uses host.${doors[0][0]}`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `none of ${files.length} kanji scripts reaches corridor.js; the writing room opens through host.${used[0]}`,
    };
  },
};
