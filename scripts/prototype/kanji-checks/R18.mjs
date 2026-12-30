/** R18 · checks-see-the-real-first-screen. The learner walk looks at the first screen a person gets, not at the older one
 * the app keeps for driven browsers, so a fault on the real first screen can be found before a learner finds it.
 *
 * What a change must give this check: the walk has a step for it that can be run alone,
 *   node scripts/prototype/learner-walk.mjs --base <address> --only first-screen --shots <dir>
 * and that writes one row with `check: 'first-screen'` into results.json. The row's `detail` names the engine the step saw,
 * by the app's own name for it (`window.__bunkiSkyApp.engine`, today star7).
 * The ordinary walk takes the step too: `mainWalk` holds it, or calls the function that does (`firstScreen…`).
 * How it could be true for nothing, and what stands against that: the step could ask for one engine by its address, or
 * print a fixed name. So the walk is run a second time against the same site served with another engine for people. The
 * step then has to fail or to name that other engine. */
/* global URL, fetch */
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { realFirstScreen, skyEngine } from './lib.mjs';

const STEP = 'first-screen';
/** Engines the app can draw the sky with; the one a person does not get today serves as the other. */
const ENGINES = ['star7', 'star6'];

/** Runs the one step and gives its row, or null when the walk has no such step. */
async function walk(t, base) {
  const shots = mkdtempSync(join(tmpdir(), 'kanji-first-screen-'));
  try {
    await new Promise((done) => {
      execFile(
        process.execPath,
        [
          t.file('scripts/prototype/learner-walk.mjs'),
          ...['--base', base, '--only', STEP, '--shots', shots],
        ],
        { cwd: t.root, timeout: 120_000 },
        done, // it exits 1 when a step fails; what it wrote is what counts
      );
    });
    const file = join(shots, 'results.json');
    if (!existsSync(file)) throw new Error('the learner walk wrote no results');
    const { results } = JSON.parse(readFileSync(file, 'utf8'));
    return results.find((row) => row.check === STEP) || null;
  } finally {
    rmSync(shots, { recursive: true, force: true });
  }
}

/** The same site at another address, where a person gets another engine. */
async function altered(origin, engine, other) {
  let changed = 0;
  const server = createServer(async (request, response) => {
    const headers = Object.fromEntries(
      Object.entries(request.headers).filter(([name]) => !['host', 'connection'].includes(name)),
    );
    const answer = await fetch(new URL(request.url, origin), { headers });
    let body = Buffer.from(await answer.arrayBuffer());
    if (/\/sky\/mount\.mjs(?:\?|$)/u.test(request.url)) {
      const [head, rest] = body.toString().split('function engineChoice() {');
      const end = rest?.indexOf('\n}');
      const choice = rest?.slice(0, end);
      const at = choice?.lastIndexOf(`'${engine}'`) ?? -1;
      if (at > 0) {
        changed += 1;
        body = Buffer.from(
          `${head}function engineChoice() {${choice.slice(0, at)}'${other}'${choice.slice(at + engine.length + 2)}${rest.slice(end)}`,
        );
      }
    }
    const kept = Object.fromEntries(
      [...answer.headers].filter(
        ([name]) => !/^(?:content-(?:length|encoding)|connection|transfer-encoding)$/u.test(name),
      ),
    );
    response.writeHead(answer.status, kept).end(body);
  });
  await new Promise((done) => server.listen(0, 'localhost', done));
  return {
    address: `http://localhost:${server.address().port}/`,
    changed: () => changed,
    close: () => (server.closeAllConnections(), server.close()),
  };
}

export const check = {
  id: 'R18',
  needs: 'browser',
  async run(t) {
    const row = await walk(t, t.origin);
    if (!row)
      return { ok: false, saw: `the learner walk has no step that looks at the real first screen` };
    const main = /function mainWalk\([\s\S]*?\n\}\n/u.exec(
      t.read('scripts/prototype/learner-walk.mjs'),
    )?.[0];
    if (!main) throw new Error('mainWalk was not found in the learner walk');
    if (!/first-?screen/iu.test(main.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/gu, '')))
      return {
        ok: false,
        saw: `the walk has the step "${STEP}", but the ordinary walk leaves it out`,
      };
    const { page, context } = await t.open({ go: '', init: realFirstScreen });
    const engine = await skyEngine(page);
    await t.shot(page);
    await context.close();
    if (!row.pass)
      return {
        ok: false,
        saw: `the walk's step "${STEP}" fails: ${String(row.detail).slice(0, 160)}`,
      };
    if (!String(row.detail).includes(engine))
      return {
        ok: false,
        saw: `a person gets ${engine}; the walk's step says "${String(row.detail).slice(0, 120)}"`,
      };
    const other = ENGINES.find((one) => one !== engine);
    const site = await altered(t.origin, engine, other);
    try {
      const again = await walk(t, site.address);
      if (!site.changed())
        throw new Error('the choice of the engine was not found in sky/mount.mjs');
      const sees = again && (!again.pass || String(again.detail).includes(other));
      return {
        ok: !!sees,
        saw: sees
          ? `the walk's step sees ${engine}, the engine a person gets, and notices when another one is served`
          : `the walk's step says ${engine} also where a person gets ${other}`,
      };
    } finally {
      site.close();
    }
  },
};
