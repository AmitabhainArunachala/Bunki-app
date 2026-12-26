#!/usr/bin/env node
// One command says whether a finished whole build (scripts/whole.mjs, scripts/build-whole.mjs) is good.
//
//   node scripts/whole-check.mjs <folder> [--no-walk] [--via "<command>"] [--port <n>] [--out <folder>] [--names <a,b>]
//
// files     every file is there with the size and the hash that whole-identity.json gives it, and no other file
// size      no file is larger than 25 MiB, the most a static host takes
// private   no key and no home folder path in anything that would be shipped. What stands word for word in this public
//           repository already is counted, not refused; so are names (--names, and that of this computer's account),
//           because a dictionary and its sentences are full of them.
// offline   the build's own offline worker accepts its list, and everything it keeps for a visit without a network is there
// opening   every file that the page asks for in its first seconds is there, and a page that asks for the mark of the
//           new sky (data-new-sky on its html element) carries it
// walk      scripts/whole-walk.mjs at both sizes in both engines, on the folder served here. --via puts a command in front
//           of each of the four (a queue that starts one browser at a time); it is handed URL=…, SIZE=…, ENGINE=… and the
//           command to run. --out keeps the pictures.
//
// One line for each, then one last line. Exit code 0 good, 1 not good, 2 not a whole build.
import { spawn } from 'node:child_process';
import { createHash, webcrypto } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { userInfo } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { APART } from './build-whole.mjs';

const PUBLIC = fileURLToPath(new URL('../prototypes/corridor/', import.meta.url));
const WALK = fileURLToPath(new URL('./whole-walk.mjs', import.meta.url));
const LARGEST = 25 * 2 ** 20;
const IDENTITY = 'whole-identity.json';
const OFFLINE = 'whole-offline.json';
const LIST = 'build-identity.json';
const TEXT = /\.(?:mjs|js|cjs|mts|css|html|json|webmanifest|map|txt|md|svg|tsv)$|^[^.]+$/u;
const PRIVATE = {
  'a home folder path':
    /\/Users\/[\w.-]+|\/home\/[a-z][\w.-]*\/|\/Volumes\/[\w.-]+|\/private\/(?:tmp|var)\//gu,
  'a key':
    /\b(?:sk-(?:ant-|proj-|or-)?[\w-]{20,}|AIza[\w-]{35}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,}|xai-[A-Za-z0-9]{40,}|AKIA[0-9A-Z]{16}|xox[abprs]-[\w-]{10,}|glpat-[\w-]{20,})|-----BEGIN [A-Z ]*PRIVATE KEY/gu,
  'a private address':
    /\b[a-z0-9-]+\.ts\.net\b|\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b|\b192\.168\.\d{1,3}\.\d{1,3}\b/gu,
};
const digest = (body) => createHash('sha256').update(body).digest('hex');
const some = (list, n = 5) =>
  `${list.slice(0, n).join(', ')}${list.length > n ? ` and ${list.length - n} more` : ''}`;

/** Read every file once: what is missing, changed or too many, and what stands in its text. */
async function readAll(folder, identity, names, repository) {
  const listed = new Map(identity.files.map((f) => [f.path, f]));
  const own = new Set([IDENTITY, OFFLINE]);
  const more = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) => join(e.parentPath, e.name).slice(folder.length + 1))
    .filter((path) => !listed.has(path) && !own.has(path));
  const wrong = more.map((path) => `${path} is in no list`);
  const found = []; // [what, path, whether this public repository carries the same file]
  const named = names.length && new RegExp(`\\b(?:${names.join('|')})\\b`, 'u');
  const rows = [...identity.files];
  const hand = async () => {
    for (let f = rows.pop(); f; f = rows.pop()) {
      const body = await readFile(join(folder, f.path)).catch(() => null);
      if (!body) {
        wrong.push(`${f.path} is missing`);
        continue;
      }
      if (body.length !== f.bytes || digest(body) !== f.sha256)
        wrong.push(`${f.path} is not the file that was built`);
      if (!TEXT.test(f.path)) continue;
      const text = body.toString('utf8');
      const here = join(repository, f.path);
      const known = () =>
        f.part === 'site' && existsSync(here) && digest(readFileSync(here)) === f.sha256;
      for (const [what, shape] of Object.entries(PRIVATE))
        if (text.search(shape) >= 0) found.push([what, f.path, known()]);
      if (named && named.test(text)) found.push(['a name', f.path, true]);
    }
  };
  await Promise.all(Array.from({ length: 24 }, hand));
  const root = createHash('sha256');
  for (const f of identity.files) root.update(f.path).update('\0').update(f.sha256).update('\0');
  if (root.digest('hex') !== identity.rootSha256)
    wrong.push('the root hash is not that of the list');
  return { wrong: wrong.sort(), found };
}

/** The build's own offline worker, outside a browser: does it accept its list (it asks for every file it keeps itself),
 * and does that list, and the build's own offline list, name every file of the app? */
async function offline(folder, identity) {
  const read = (path) => readFileSync(join(folder, path));
  const wrong = [];
  const lacking = (what, rows, files) => {
    const hashes = new Map(rows);
    const lacks = files.filter((f) => hashes.get(f.path) !== f.sha256).map((f) => f.path);
    if (lacks.length) wrong.push(`${what} lacks ${some(lacks)}`);
  };
  try {
    const text = read(OFFLINE);
    if (digest(text) !== identity.offline.sha256)
      wrong.push(`${OFFLINE} is not the one that was built`);
    lacking(
      OFFLINE,
      JSON.parse(text).shell,
      identity.files.filter((f) => !APART[f.part]),
    );
    lacking(
      LIST,
      JSON.parse(read(LIST)).files.map((f) => [f.path, f.sha256]),
      identity.files.filter((f) => !f.path.startsWith('api/') && f.path !== LIST),
    );
    const { Headers, Request, Response, TextDecoder, TextEncoder } = globalThis;
    const worker = vm.createContext({
      self: { registration: { scope: 'https://whole.test/' }, addEventListener() {} },
      crypto: webcrypto,
      ...{ Headers, Request, Response, TextDecoder, TextEncoder, URL },
    });
    vm.runInContext(read('sw.js').toString(), worker);
    await worker.validateRelease(new Response(read(LIST)), new Response(read('sw.js')));
  } catch (error) {
    wrong.push(`the worker refuses: ${error.message}`);
  }
  return wrong;
}

/** What the start page names for its first seconds, and what the open door names, must all be there; and the mark by
 * which a page's first lines know that this build carries the new sky must stand where they look for it. */
function opening(folder, identity) {
  const files = new Set(identity.files.map((f) => `/${f.path}`));
  const page = readFileSync(join(folder, 'index.html'), 'utf8');
  const wave = /window\.__bunkiFirstWave = (\{.*\});/u.exec(page)?.[1];
  const { bridge, styles, modules, pictures, base } = identity.door;
  const named = [
    ...[bridge, ...styles, ...modules, ...pictures].map((p) => base + p),
    ...Object.values(JSON.parse(wave || '{}')).flat(),
  ];
  const unmarked = ['index.html', '404.html'].filter((name) => {
    const text = files.has(`/${name}`) ? readFileSync(join(folder, name), 'utf8') : '';
    return /data-new-sky|newSky/u.test(text) && !/<html\b[^>]*\sdata-new-sky\b/u.test(text);
  });
  return [
    ...named.filter((address) => !files.has(address.split('?')[0])),
    ...unmarked.map((name) => `the mark of the new sky in ${name}`),
  ];
}

/** A plain static server for the folder, on this computer only. */
function serve(folder, types, port) {
  const server = createServer((request, answer) => {
    const path = decodeURIComponent(new URL(request.url, 'http://whole').pathname);
    const file = normalize(join(folder, path.endsWith('/') ? `${path}index.html` : path));
    const size = file.startsWith(`${folder}/`) && statSync(file, { throwIfNoEntry: false });
    if (!size || !size.isFile())
      return answer.writeHead(404, { 'content-type': 'text/plain' }).end('not here');
    const head = {
      'content-type': types[extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
      'accept-ranges': 'bytes',
    };
    const [, from, to] = /^bytes=(\d+)-(\d*)$/u.exec(request.headers.range || '') || [];
    const start = Number(from || 0);
    const end = to ? Math.min(Number(to), size.size - 1) : size.size - 1;
    if (from) head['content-range'] = `bytes ${start}-${end}/${size.size}`;
    answer.writeHead(from ? 206 : 200, {
      ...head,
      'content-length': size.size ? end - start + 1 : 0,
    });
    if (request.method === 'HEAD' || !size.size) return answer.end();
    return createReadStream(file, { start, end }).pipe(answer);
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)));
}

/** The four walks, one after another. Resolves to how many did not end well. */
async function walks(folder, identity, { via, port, out }) {
  const server = await serve(folder, identity.contentTypes, port);
  const url = `http://127.0.0.1:${server.address().port}/`;
  let failed = 0;
  for (const size of ['393x659', '1716x930'])
    for (const engine of ['webkit', 'chromium']) {
      const [command, ...args] = [...via, `URL=${url}`, `SIZE=${size}`, `ENGINE=${engine}`];
      if (out) args.push(`OUT=${out}`);
      const child = spawn(command, [...args, process.execPath, WALK], {
        stdio: ['ignore', 'inherit', 'inherit'],
      });
      const code = await new Promise((done) => child.on('error', done).on('close', done));
      if (code !== 0) failed += 1;
    }
  server.closeAllConnections();
  server.close();
  return failed;
}

export async function checkWhole(
  folder,
  {
    walk = true,
    via = ['env'],
    port = 0,
    out = null,
    names = [],
    repository = PUBLIC,
    say = console.log,
  } = {},
) {
  folder = resolve(folder);
  const identity = JSON.parse(readFileSync(join(folder, IDENTITY), 'utf8'));
  if (identity.schema !== 'bunki-whole-build-v1') throw new Error(`${IDENTITY} is of another kind`);
  const bad = [];
  const line = (what, wrong, good) => {
    if (wrong.length) bad.push(what);
    say(wrong.length ? `NO  ${what}: ${some(wrong)}` : `ok  ${what}: ${good}`);
  };
  const plain = names
    .map((name) => name.trim().replace(/[^\p{L}\p{N} _-]/gu, ''))
    .filter((name) => name.length > 2);
  const { wrong, found } = await readAll(folder, identity, plain, repository);
  line(
    'files',
    wrong,
    `${identity.files.length} files as they were built, root ${identity.rootSha256}`,
  );
  const large = [...identity.files].sort((a, b) => b.bytes - a.bytes);
  const mib = (f) => `${f.path} (${(f.bytes / 2 ** 20).toFixed(1)} MiB)`;
  line('size', large.filter((f) => f.bytes > LARGEST).map(mib), `the largest is ${mib(large[0])}`);
  const count = (what) => found.filter((f) => f[0] === what && f[2]).length;
  const already = [...Object.keys(PRIVATE), 'a name']
    .filter(count)
    .map((what) => `${what} in ${count(what)} files`);
  line(
    'private',
    found.filter((f) => !f[2]).map(([what, path]) => `${what} in ${path}`),
    already.length ? `nothing new; to know: ${already.join(', ')}` : 'nothing',
  );
  line(
    'offline',
    await offline(folder, identity),
    'the offline worker accepts its list and finds all it keeps',
  );
  line('opening', opening(folder, identity), 'all that the first seconds ask for is there');
  if (walk) {
    const failed = await walks(folder, identity, { via, port, out });
    line(
      'walk',
      failed ? [`${failed} of 4 did not end well (their lines stand above)`] : [],
      'all four end well',
    );
  }
  const of = `site ${identity.site.gitSha?.slice(0, 12)}, sky ${identity.sky.commit?.slice(0, 12)}, street ${identity.street?.commit?.slice(0, 12)}`;
  say(
    bad.length
      ? `NOT GOOD (${bad.join(', ')}): ${folder}, ${of}`
      : `GOOD${walk ? '' : ', but nobody has walked it'}: ${folder}, ${of}`,
  );
  return bad;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [folder, ...args] = process.argv.slice(2);
  const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] || '' : '');
  if (!folder || !existsSync(join(folder, IDENTITY))) {
    console.error(
      'Usage: node scripts/whole-check.mjs <finished whole build> [--no-walk] [--via "<command>"] [--port <n>] [--out <folder>] [--names <a,b>]',
    );
    process.exit(2);
  }
  const bad = await checkWhole(folder, {
    walk: !args.includes('--no-walk'),
    via: value('--via') ? value('--via').split(/\s+/u) : ['env'],
    port: Number(value('--port') || 0),
    out: value('--out') && resolve(value('--out')),
    names: [userInfo().username, ...value('--names').split(',')],
  });
  process.exit(bad.length ? 1 : 0);
}
