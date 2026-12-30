/** M01 · writing-room-page-moves-out. The writing room looks and works exactly as before, and its page no longer stands in
 * the big file.
 *
 * What a change must give this check: `renderStrokePage` and `setStrokeChrome` under these names in a script of the app
 * that corridor.js loads. `openStrokePage` is read from corridor.js, where it stands at the ground.
 * How it could be true for nothing: a page that was rebuilt in the move. So the room of three kanji, asleep, awake and in
 * the fuller mode, is read from the built site and compared with the record of the ground (writing-room.mjs says what is
 * read), and then the room's own verifier, `npm run verify:writing-room`, is run. It takes about a minute, and only runs
 * once the rest is true. The record proves the move. Once the row is settled the room may be made better, so only the
 * move and the room's own verifier are asked for. */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { moveOf } from './blocks.mjs';
import { git, some } from './source.mjs';
import { changesFrom, readRooms } from './writing-room.mjs';

/** The room's own verifier takes a built site only when it was built from the very commit that is judged, and builds one
 * of its own otherwise. */
async function verify(t) {
  const env = { ...process.env };
  const identity = join(t.site, 'build-identity.json');
  const built = existsSync(identity) && JSON.parse(readFileSync(identity, 'utf8'));
  if (built?.gitSha === git(t, 'rev-parse', 'HEAD').trim() && !built.sourceDirty)
    env.KAIRO_SITE_DIR = t.site;
  else
    for (const name of [
      'KAIRO_SITE_DIR',
      'KAIRO_ARTIFACT_SHA256',
      'KAIRO_VERIFIED_ARTIFACT_SHA256',
    ])
      delete env[name];
  try {
    const { stdout } = await promisify(execFile)('npm', ['run', '-s', 'verify:writing-room'], {
      cwd: t.root,
      env,
      timeout: 600_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { ok: true, said: /\d+\/\d+ checks passed/u.exec(stdout)?.[0] ?? '' };
  } catch (error) {
    const failed = (error.stdout ?? '').split('\n').filter((line) => line.startsWith(' FAIL'));
    if (!failed.length) throw error;
    return {
      ok: false,
      said: some(
        failed.map((line) => line.trim().slice(0, 160)),
        2,
      ),
    };
  }
}

export const check = {
  id: 'M01',
  needs: 'browser',
  async run(t) {
    const { moved, saw } = moveOf(t, 'M01');
    if (t.settled('M01')) {
      const { ok, said } = moved ? await verify(t) : { ok: false, said: 'not asked' };
      return { ok, saw: `${saw}; verify:writing-room ${ok ? 'passes' : 'fails'}: ${said}` };
    }
    const { changes, rooms } = changesFrom(await readRooms(t.open));
    const page = changes.length
      ? `the room is not the ground's: ${some(changes, 2)}`
      : `the room is the ground's in all ${rooms} views of three kanji`;
    if (!moved || changes.length) return { ok: false, saw: `${saw}; ${page}` };
    const { ok, said } = await verify(t);
    return { ok, saw: `${saw}; ${page}; verify:writing-room ${ok ? 'passes' : 'fails'}: ${said}` };
  },
};
