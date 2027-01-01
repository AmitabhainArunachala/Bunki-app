#!/usr/bin/env node
// One whole build: this repository's site, the private new sky and the new Kyoto street, as ONE static folder.
//
//   node scripts/build-whole.mjs --site <site build> --sky <private sky folder> [--street <folder>] [--entries <folder>]
//                                [--journal <folder>] --out <new folder> [--link] [--limit-gib 6]
//
// --site    a build made by scripts/build-corridor-site.mjs (it carries sky/night-door.mjs, the one switch)
// --sky     the private sky's folder: owners/, recordings/ (map.json and the clips) and voice-route.json
// --street  the new street's bundle (kyoto.mjs, kyoto.css, assets/), laid in place of the app's own at /sky/kyoto/,
//           where the app and the new sky load it from (left out: the app's own street stands)
// --entries the finished word entries (index.json, shared/, works/, one folder a word), laid at /word-entries/ over the
//           empty list that stands there, where modules/art-entry.mjs looks (left out: every word opens its page as before)
// --journal the journal's page (scripts/build-journal.mjs), laid at /journal/ in place of the shut door that stands there,
//           where modules/study-doors.mjs looks (left out: the app shows no way to it). The page and nothing else: a book
//           somebody wrote in never goes into a build
// --link    hard links in place of copies where the disk allows (for a proof; a packed app wants copies)
//
// The private files are laid beside the site (/_night/, /api/recordings/, /api/voice-route.json) and the switch in
// sky/night-door.mjs is written on. The page's one empty place gets the sky's first moment (its first-light files, by
// value), so that a visit that opens in the sky is night from the first paint and not paper until the sky stands.
// The clips under audio/w/ and audio/s/ in a voice that the site's own lock (audio/voice-lock.json) does not agree to stay
// out: the app refuses to play them, and they are two fifths of all its files. Tools and tests here still read them.
// Nothing here goes back into this repository, and no page is patched when served: a plain web server with the folder at the top of the origin serves the whole app, over http here and over https.
// If the private sky carries a design for the rooms (owners/rooms/rooms.json), the two pages wear it: dress() below.
// Over https the site's service worker (sw.js) takes over from the second visit on and serves only what
// build-identity.json names with the same hash. So both are made again for the whole folder, as the site builder
// makes them: the opened door, /_night/ and the new street are named. /api/ (the clips) never passes through the worker.
// Refused, with nothing left behind: a part that is missing, a file of a kind no web server would name, a folder
// that already stands, a folder inside a repository (the result holds private files), a result above the size limit.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { copyFile, link as linkFile, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';

export const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.bin': 'application/octet-stream',
  // lists and type notes the site build carries beside its data; no page asks for them
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.mts': 'text/plain; charset=utf-8',
  '': 'text/plain; charset=utf-8', // SHA256SUMS
};
// what the private server served out of owners/, by kind
const NIGHT_KIND = /\.(?:mjs|css|json|webp|woff2|bin|avif|jpg|png)$/u;
const DOOR = {
  bridge: 'bridge/bridge.mjs',
  styles: [
    'bridge/bridge.css',
    'field/field.css',
    'field/palette.css',
    'field/atlas.css',
    'folio/folio.css',
    'words/more.css',
    'folio/space.css',
    'places/places.css',
    'bridge/atelier.css',
  ],
  modules: ['voice/say.mjs', 'bridge/atelier.mjs'],
  pictures: ['yama', 'karasawa', 'azusa', 'vein', 'getsu', 'oku', 'veil', 'kasumi'].map(
    (n) => `air/${n}.webp`,
  ),
  // the new street's opening picture, for a wide and for a tall screen: it stands while the street loads
  street: { wide: 'bridge/seat.webp', tall: 'bridge/seat-tall.webp' },
};
const FIRST = 'bridge/wave.json';

// written new for the whole folder, never linked: a link would change the site build it came from
const PAGES = ['index.html', '404.html'];
const REMADE = new Set([...PAGES, 'sky/night-door.mjs', 'sw.js', 'build-identity.json']);
const LIGHT = {
  place: /^ *<!-- first moment of the new sky: empty here\..*-->$/mu,
  parts: [
    ['bridge/first-light.css', 'style'],
    ['bridge/first-light.mjs', 'script'],
  ],
};
/** The mark on a page's html element by which its first lines know, before the first paint, that this build carries
 * the new sky (prototypes/corridor/index.html reads data-new-sky, as look-seal.js and modules/learner.mjs do). */
export const withSkyMark = (html) => html.replace(/<html\b/u, '<html data-new-sky');
const STREET = 'sky/kyoto/';
// the rooms' design, if the sky carries one: its own list says what the page wears, and every file stays in the sky
const ROOMS = 'rooms/';
const WORN = /^[a-z0-9][a-z0-9/-]*\.(?:css|mjs)$/u;
// a module's own imports by address, as they stand in its text
const IMPORTS =
  /(?:^|[;}\s*/])(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?(['"])((?:\.{1,2}\/|\/)[^'"\s]+)\1/gu;
const VOICE_ROUTE = 'api/voice-route.json';
const ENTRIES = 'word-entries/';
const JOURNAL = 'journal/';
const JOURNAL_PAGE = ['door.json', 'index.html', 'page.css', 'page.js'];
/** The parts fetched one by one when they are asked for: no visit without a network keeps them, so they are only counted. */
export const APART = { recordings: 'api/recordings/', entries: ENTRIES };
const digest = (body) => createHash('sha256').update(body).digest('hex');
const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

class Refusal extends Error {}
const refuse = (why) => {
  throw new Refusal(why);
};
const kindOf = (path) => /\.[a-z0-9]+$/u.exec(path.toLowerCase())?.[0] ?? '';

function filesUnder(root, keep = () => true) {
  const out = [];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const rel = join(entry.parentPath, entry.name)
      .slice(root.length + 1)
      .split('\\')
      .join('/');
    if (keep(rel)) out.push(rel);
  }
  return out.sort();
}

/** Whether a file of the site is a clip in a voice that nobody hears any more. */
function retiredClips(site) {
  const lock = join(site, 'audio/voice-lock.json');
  const agreed = existsSync(lock) && JSON.parse(readFileSync(lock, 'utf8')).narration?.voices;
  return (rel) => {
    const voice = agreed && /^audio\/[ws]\/([^/]+)\//u.exec(rel)?.[1];
    return !!voice && !Object.hasOwn(agreed, voice);
  };
}

function commitOf(folder) {
  try {
    const git = (...a) =>
      execFileSync('git', ['-C', folder, ...a], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    return {
      commit: git('rev-parse', 'HEAD'),
      dirty: git('status', '--porcelain', '--', '.') !== '',
    };
  } catch {
    return { commit: null, dirty: null };
  }
}

/** What the opening on the sky asks for at once: the names in the sky's wave.json and, after each group, everything they
 * import, nearest first. A name of the sky's own that is not there stops the build, so that the list cannot go stale
 * unseen; one of the app's that is gone is left out and said. `fileOf(address)` is the file laid there, or undefined. */
export function firstWave(names, styles, fileOf) {
  const lacks = ['app', 'sky', 'boot', 'data', 'pictures'].filter((k) => !Array.isArray(names[k]));
  if (lacks.length) refuse(`the new sky’s ${FIRST} has no list for: ${lacks.join(', ')}`);
  const night = (name) => `/_night/${name}`;
  const gone = [...names.sky, ...names.pictures].filter((name) => !fileOf(night(name)));
  if (gone.length) refuse(`the new sky’s ${FIRST} names what is not there: ${gone.join(', ')}`);
  const missing = [...names.app, ...names.boot, ...names.data].filter(
    (address) => !fileOf(address),
  );
  const modules = new Set();
  for (const group of [names.app, names.boot, names.sky.map(night)]) {
    const row = [...group];
    for (const at of row) {
      const file = modules.has(at) ? null : fileOf(at);
      if (!file) continue;
      modules.add(at);
      for (const [, , to] of readFileSync(file, 'utf8').matchAll(IMPORTS))
        row.push(new URL(to, `http://site${at}`).pathname);
    }
  }
  return {
    missing,
    wave: {
      modules: [...modules],
      styles: styles.map(night),
      data: names.data.filter((address) => fileOf(address)),
      pictures: names.pictures.map(night),
    },
  };
}

/** The page wearing the design of the rooms. A private sky may carry a list, owners/rooms/rooms.json: the words written
 * on <html data-weave>, a title, and the style sheets and modules of that folder (served as /_night/rooms/). The page
 * gets addresses and nothing else, so no part of the design enters this repository. The same page and the same folder
 * give the same page. No sky, a sky without the list, or a page that already wears it: the page comes back as it was.
 * A list that names what is not there, or a page without one place for each part, is refused. */
export function dress(html, { sky = null } = {}) {
  const folder = sky ? join(sky, 'owners', ROOMS) : null;
  if (!folder || !existsSync(join(folder, 'rooms.json'))) return html;
  if (/<html\b[^>]*\sdata-weave=/u.test(html)) return html;
  const list = JSON.parse(readFileSync(join(folder, 'rooms.json'), 'utf8'));
  const words = list.weave ?? [];
  const files = [...(list.styles ?? []), ...(list.modules ?? [])];
  if (!Array.isArray(words) || !words.length || words.some((w) => !/^[a-z]+$/u.test(w)))
    refuse('the rooms’ list names no plain words for the page');
  for (const name of files)
    if (!WORN.test(name) || !lstatSync(join(folder, name), { throwIfNoEntry: false })?.isFile())
      refuse(`the rooms’ list names what is not there: ${name}`);
  if (
    (list.styles ?? []).some((n) => !n.endsWith('.css')) ||
    (list.modules ?? []).some((n) => !n.endsWith('.mjs'))
  )
    refuse('the rooms’ list mixes style sheets and modules');
  const at = (name) => `/_night/${ROOMS}${name}`;
  const styles = (list.styles ?? []).map((n) => `    <link rel="stylesheet" href="${at(n)}" />\n`);
  const modules = (list.modules ?? []).map(
    (n) => `    <script type="module" src="${at(n)}"></script>\n`,
  );
  const once = (text, mark, to, what) =>
    text.split(mark).length === 2
      ? text.replace(mark, () => to)
      : refuse(`the page has no single place for the rooms’ ${what}`);
  let page = once(
    html,
    /<html(?=[\s>])/u.exec(html)?.[0] ?? '<html',
    `<html data-weave="${words.join(' ')}"`,
    'words',
  );
  if (typeof list.title === 'string' && list.title && !/[<>&]/u.test(list.title)) {
    const title = /<title>[^<]*<\/title>/u.exec(page)?.[0];
    if (title) page = once(page, title, `<title>${list.title}</title>`, 'title');
  }
  page = once(page, '  </head>', `${styles.join('')}  </head>`, 'style sheets');
  return once(page, '  </body>', `${modules.join('')}  </body>`, 'modules');
}

/** The words the entries' list names. The app asks for a word's text, its recordings and the shared files by these names:
 * one that is not there would open an empty page, so it stops the build. */
function entryWords(folder, need, { entryDisagrees }) {
  const read = (path, what) => JSON.parse(readFileSync(need(join(folder, path), what), 'utf8'));
  const list = read('index.json', 'the word entries’ list');
  if (list.v !== 1 || !Array.isArray(list.entries) || !list.entries.length)
    refuse('the word entries’ list names no word');
  for (const name of ['mount.mjs', 'entry.css', 'fonts.css'])
    need(join(folder, 'shared', name), `the word entries’ shared/${name}`);
  const disagree = [];
  const words = list.entries.map(({ word, reading, seq, slug }) => {
    if (!word || !reading || !seq || !/^[a-z0-9-]+$/u.test(slug ?? ''))
      refuse(`the word entries’ list has a row without its word, reading, number or folder`);
    const { voice = {}, html = '' } = read(`${slug}/entry.json`, `the entry of ${word}`);
    disagree.push(...entryDisagrees({ word, reading, seq, html }));
    for (const clip of new Set(Object.values(voice)))
      need(join(folder, slug, 'voice', `${clip}.mp3`), `a recording of ${word}`);
    return word;
  });
  if (disagree.length)
    refuse(
      `word pages and the app disagree, ${disagree.length} times: ${disagree.slice(0, 12).join('; ')}`,
    );
  return words;
}

/** The files of the journal's page. Anything beside them stops the build: the folder may be the wrong one. */
function journalPage(folder, need) {
  for (const name of JOURNAL_PAGE) need(join(folder, name), `the journal’s ${name}`);
  if (JSON.parse(readFileSync(join(folder, 'door.json'), 'utf8')).open !== true)
    refuse('the journal’s door.json does not open its door');
  // (what the Finder leaves behind is nobody's page and nobody's book)
  return filesUnder(folder, (rel) => !/(?:^|\/)\.DS_Store$/u.test(rel)).map((rel) =>
    JOURNAL_PAGE.includes(rel) || /^img\/[a-z0-9-]+\.webp$/u.test(rel)
      ? rel
      : refuse(`the journal’s folder holds more than its page: ${rel}`),
  );
}

const AT_ONCE = 40; // files laid at the same time: there are tens of thousands of small ones

/** Whether a folder that need not stand yet would lie inside a git work tree. */
function insideRepository(folder) {
  let near = folder;
  while (!existsSync(near)) near = dirname(near);
  try {
    execFileSync('git', ['-C', near, 'rev-parse', '--show-toplevel'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** `link`: true for every file, or the names of the parts whose files may be linked. `streetSource`: the folder the
 * street was built from, when `street` itself is in no repository. */
export async function buildWhole({
  site,
  sky,
  street = null,
  streetSource = street,
  entries = null,
  journal = null,
  out,
  link = false,
  limitGiB = 6,
  now = new Date(),
}) {
  for (const [name, path] of Object.entries({
    site,
    sky,
    out,
    ...(street && { street }),
    ...(entries && { entries }),
    ...(journal && { journal }),
  }))
    if (typeof path !== 'string' || !isAbsolute(path)) refuse(`--${name} wants an absolute folder`);
  if (existsSync(out)) refuse('the output folder already stands; choose a new one');
  if (insideRepository(out))
    refuse('the output folder lies inside a repository; choose one outside');
  const need = (path, what) =>
    lstatSync(path, { throwIfNoEntry: false })?.isFile()
      ? path
      : refuse(`missing: ${what} (${path})`);

  // the site: a finished build of this repository, with the door in it
  const siteIdentity = JSON.parse(
    readFileSync(need(join(site, 'build-identity.json'), 'the site build’s identity'), 'utf8'),
  );
  const pages = PAGES.map((name) => [
    name,
    readFileSync(need(join(site, name), `the site’s page ${name}`), 'utf8'),
  ]);
  for (const [name, text] of pages)
    if (!LIGHT.place.test(text)) refuse(`no place for the sky’s first moment in ${name}`);
  const workerText = readFileSync(need(join(site, 'sw.js'), 'the site’s offline worker'), 'utf8');
  const stamp = /^self\.KAIRO_ASSET_VERSION = "[0-9a-f]{64}";\n/u.exec(workerText)?.[0];
  if (!stamp)
    refuse('the site’s offline worker carries no stamp; build the site with its own builder');
  need(join(site, 'sky/mount.mjs'), 'the site’s sky mount');
  const doorFile = need(
    join(site, 'sky/night-door.mjs'),
    'the door for the new sky; the site build is older than the door',
  );
  if (!/^export const NIGHT = null;$/mu.test(readFileSync(doorFile, 'utf8')))
    refuse('the site’s door is not the shut door of this repository');

  // the private sky
  const owners = join(sky, 'owners');
  const recordings = join(sky, 'recordings');
  for (const name of [DOOR.bridge, ...DOOR.styles.slice(0, 1), ...DOOR.modules.slice(0, 1)])
    need(join(owners, name), `the new sky’s ${name}`);
  const light = LIGHT.parts
    .map(([name, tag]) => {
      const text = readFileSync(need(join(owners, name), `the new sky’s ${name}`), 'utf8');
      if (/<\/(?:script|style)/iu.test(text)) refuse(`${name} would end its own place in the page`);
      return `    <${tag}>\n${text}    </${tag}>`;
    })
    .join('\n');
  need(join(recordings, 'map.json'), 'the recordings’ map');
  need(join(sky, 'voice-route.json'), 'the voice route');
  const present = (name) => existsSync(join(owners, name));
  const door = {
    base: '/_night/',
    bridge: DOOR.bridge,
    styles: DOOR.styles.filter(present),
    modules: DOOR.modules.filter(present),
    pictures: DOOR.pictures.filter(present),
    ...(Object.values(DOOR.street).every(present) && { street: DOOR.street }),
  };

  // what goes where: [address in the build, file it comes from, part]
  const plan = new Map();
  const put = (to, from, part) =>
    plan.has(to) && part !== 'door'
      ? refuse(`two files for one address: ${to}`)
      : plan.set(to, { from, part });
  // (the check reads the app's dictionary, which a build without word entries does without)
  const words = entries ? entryWords(entries, need, await import('./word-entries-agree.mjs')) : [];
  if (entries && !existsSync(join(site, `${ENTRIES}index.json`)))
    refuse('the site build is older than its place for word entries');
  const journalFiles = journal ? journalPage(journal, need) : [];
  if (journal && !existsSync(join(site, `${JOURNAL}door.json`)))
    refuse('the site build is older than its door to the journal');
  // what the whole build brings itself takes the place of the site's own: its street, its empty list of word entries,
  // its shut door to the journal and its answer "no voice here"
  const retired = retiredClips(site);
  let leftOut = 0;
  for (const rel of filesUnder(site))
    if (retired(rel)) leftOut += 1;
    else if (
      rel !== VOICE_ROUTE &&
      !(street && rel.startsWith(STREET)) &&
      !(entries && rel.startsWith(ENTRIES)) &&
      !(journal && rel.startsWith(JOURNAL))
    )
      put(rel, join(site, rel), 'site');
  for (const rel of filesUnder(owners, (r) => NIGHT_KIND.test(r)))
    put(`_night/${rel}`, join(owners, rel), 'sky');
  const clips = filesUnder(recordings, (r) => r === 'map.json' || /^[0-9a-f]{64}\.mp3$/u.test(r));
  if (clips.length < 2) refuse('missing: the recordings (only the map is there)');
  for (const rel of clips) put(`api/recordings/${rel}`, join(recordings, rel), 'recordings');
  put(VOICE_ROUTE, join(sky, 'voice-route.json'), 'sky');
  if (street) {
    if (!lstatSync(street, { throwIfNoEntry: false })?.isDirectory())
      refuse(`missing: the street’s folder (${street})`);
    for (const name of ['kyoto.mjs', 'kyoto.css']) need(join(street, name), `the street’s ${name}`);
    const laid = filesUnder(street, (r) => !r.startsWith('.') && !r.includes('/.'));
    for (const rel of laid) put(`${STREET}${rel}`, join(street, rel), 'street');
  }
  // (what lies beside the folders is a note for the people who make them)
  if (entries)
    for (const rel of filesUnder(entries, (r) => /^(?:index\.json$|[a-z0-9-]+\/)/u.test(r)))
      if (!rel.includes('/.')) put(`${ENTRIES}${rel}`, join(entries, rel), 'entries');
  for (const rel of journalFiles) put(`${JOURNAL}${rel}`, join(journal, rel), 'journal');
  for (const to of plan.keys()) if (!CONTENT_TYPES[kindOf(to)]) refuse(`no content type for ${to}`);
  for (const reserved of ['whole-identity.json', 'whole-offline.json'])
    if (plan.has(reserved)) refuse(`the address ${reserved} is taken`);

  // the list of what the opening asks for at once stands before the sky's first moment, which reads it
  const first = existsSync(join(owners, FIRST))
    ? firstWave(
        JSON.parse(readFileSync(join(owners, FIRST), 'utf8')),
        door.styles,
        (address) => plan.get(address.slice(1))?.from,
      )
    : null;
  const opening = first
    ? `    <script>\n      window.__bunkiFirstWave = ${JSON.stringify(first.wave)};\n    </script>\n${light}`
    : light;
  // the two pages as they will stand, made before anything is laid: a refusal here leaves nothing behind
  const made = pages.map(([name, text]) => [
    name,
    dress(
      text.replace(LIGHT.place, () => opening),
      { sky },
    ),
  ]);
  const wears = made.some(
    ([, text], i) => text.length !== pages[i][1].replace(LIGHT.place, () => opening).length,
  );

  const stage = `${out}.making-${process.pid}`;
  try {
    mkdirSync(stage, { recursive: true });
    const files = [];
    let bytes = 0;
    const record = (to, part, body) => {
      bytes += body.length;
      if (bytes > limitGiB * 1024 ** 3) refuse(`the build passes the limit of ${limitGiB} GiB`);
      files.push({
        path: to,
        part,
        bytes: body.length,
        sha256: digest(body),
      });
    };
    for (const folder of new Set([...plan.keys()].map((to) => dirname(join(stage, to)))))
      mkdirSync(folder, { recursive: true });
    const rows = [...plan].filter(([to]) => !REMADE.has(to));
    let at = 0;
    const lay = async () => {
      try {
        while (at < rows.length) {
          const [to, { from, part }] = rows[at++];
          const target = join(stage, to);
          // another disk, or one without links: copy
          const linked =
            (link === true || (link && link.includes(part))) &&
            (await linkFile(from, target).then(
              () => true,
              () => false,
            ));
          if (!linked) await copyFile(from, target);
          record(to, part, await readFile(target));
        }
      } catch (error) {
        at = rows.length; // the others stop too, before what stands is taken away
        throw error;
      }
    };
    const hands = await Promise.allSettled(Array.from({ length: AT_ONCE }, lay));
    const failed = hands.find((one) => one.status === 'rejected');
    if (failed) throw failed.reason;
    // the sky's first moment, in the page's one empty place
    for (const [name, text] of made) {
      const page = Buffer.from(withSkyMark(text));
      writeFileSync(join(stage, name), page);
      record(name, 'door', page);
    }
    // the one switch, written on
    const doorText = [
      '// Written by scripts/build-whole.mjs: this build carries the new sky. The shut door stands in the repository.',
      `export const NIGHT = ${JSON.stringify(door, null, 2)};`,
      readFileSync(doorFile, 'utf8').replace(/^[\s\S]*?^export const NIGHT = null;\n/mu, ''),
    ].join('\n');
    writeFileSync(join(stage, 'sky/night-door.mjs'), doorText);
    record('sky/night-door.mjs', 'door', Buffer.from(doorText));

    // the offline worker's stamp and its list of what belongs to this build (scripts/build-corridor-site.mjs)
    const named = files
      .filter((f) => !f.path.startsWith('api/'))
      .map(({ path, bytes, sha256 }) => ({ path, bytes, sha256 }));
    const plainWorker = Buffer.from(workerText.slice(stamp.length));
    const inputs = [...named, { path: 'sw.js', sha256: digest(plainWorker) }]
      .filter((f) => f.path !== '404.html')
      .map(({ path, sha256 }) => ({ path, sha256 }))
      .sort(byPath);
    const version = digest(JSON.stringify(inputs));
    const worker = Buffer.concat([
      Buffer.from(`self.KAIRO_ASSET_VERSION = ${JSON.stringify(version)};\n`),
      plainWorker,
    ]);
    writeFileSync(join(stage, 'sw.js'), worker);
    record('sw.js', 'door', worker);
    named.push({ path: 'sw.js', bytes: worker.length, sha256: digest(worker) });
    named.sort(byPath);
    const list = Buffer.from(
      `${JSON.stringify(
        {
          ...siteIdentity,
          sourceAssetSha256: version,
          artifactSha256: digest(JSON.stringify(named)),
          files: named,
        },
        null,
        2,
      )}\n`,
    );
    if (list.length > 16 * 1024 ** 2)
      refuse('the worker’s list passes 16 MiB, the most it reads (MAX_MANIFEST_BYTES in sw.js)');
    writeFileSync(join(stage, 'build-identity.json'), list);
    record('build-identity.json', 'door', list);
    files.sort(byPath);

    // the offline list: everything the app needs with no network, and the large parts counted apart
    const apart = (part) => ({
      folder: APART[part],
      files: files.filter((f) => f.part === part).length,
    });
    const offline = {
      schema: 'bunki-whole-offline-v1',
      shell: files.filter((f) => !APART[f.part]).map((f) => [f.path, f.sha256]),
      recordings: { ...apart('recordings'), map: 'api/recordings/map.json' },
      ...(entries && { entries: apart('entries') }),
    };
    const offlineText = JSON.stringify(offline);
    writeFileSync(join(stage, 'whole-offline.json'), offlineText);
    const parts = {};
    for (const f of files) {
      parts[f.part] ??= { files: 0, bytes: 0 };
      parts[f.part].files += 1;
      parts[f.part].bytes += f.bytes;
    }
    const hashOf = (path) => files.find((f) => f.path === path).sha256;
    const root = createHash('sha256');
    for (const f of files) root.update(f.path).update('\0').update(f.sha256).update('\0');
    const identity = {
      schema: 'bunki-whole-build-v1',
      builtAt: now.toISOString(),
      site: {
        gitSha: siteIdentity.gitSha ?? null,
        buildId: siteIdentity.buildId ?? null,
        sourceDirty: siteIdentity.sourceDirty ?? null,
        clipsLeftOut: leftOut,
      },
      sky: commitOf(sky),
      street: street ? commitOf(streetSource) : null,
      // none of these is in a repository, so the build says which ones it carries
      recordings: { clips: clips.length - 1, mapSha256: hashOf('api/recordings/map.json') },
      voiceRouteSha256: hashOf(VOICE_ROUTE),
      entries: entries && { words, listSha256: hashOf(`${ENTRIES}index.json`) },
      journal: journal && { files: journalFiles.length, pageSha256: hashOf(`${JOURNAL}page.js`) },
      door,
      first: first && {
        files: Object.values(first.wave).flat().length,
        missing: first.missing,
      },
      rooms: wears ? '/_night/rooms/rooms.json' : null,
      serve:
        'a static web server with this folder at the top of the origin, over http on this computer or over https',
      contentTypes: CONTENT_TYPES,
      parts,
      bytes,
      rootSha256: root.digest('hex'),
      offline: {
        path: 'whole-offline.json',
        sha256: digest(offlineText),
      },
      files,
    };
    writeFileSync(join(stage, 'whole-identity.json'), JSON.stringify(identity));
    renameSync(stage, out);
    return identity;
  } catch (error) {
    rmSync(stage, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = {};
  for (let i = 0; i < args.length; i++) {
    const name = args[i];
    if (name === '--link') opt.link = true;
    else if (/^--(?:site|sky|street|entries|journal|out|limit-gib)$/u.test(name) && args[i + 1])
      opt[name.slice(2)] = args[++i];
    else opt.bad = name;
  }
  if (opt.bad || !opt.site || !opt.sky || !opt.out) {
    console.error(
      'Usage: node scripts/build-whole.mjs --site <site build> --sky <private sky folder> [--street <folder>] [--entries <folder>] [--journal <folder>] --out <new folder> [--link] [--limit-gib 6]',
    );
    process.exit(2);
  }
  try {
    const id = await buildWhole({
      site: opt.site,
      sky: opt.sky,
      street: opt.street ?? null,
      entries: opt.entries ?? null,
      journal: opt.journal ?? null,
      out: opt.out,
      link: !!opt.link,
      limitGiB: Number(opt['limit-gib'] ?? 6),
    });
    console.log(
      `whole build: ${id.files.length} files, ${(id.bytes / 1024 ** 2).toFixed(0)} MiB, site ${id.site.gitSha}, sky ${id.sky.commit}, ${id.entries?.words.length ?? 0} word entries, ${id.journal ? 'with' : 'without'} the journal, root ${id.rootSha256}`,
    );
    if (id.first?.missing.length)
      console.log(
        `left out of the first wave, no longer in the app: ${id.first.missing.join(', ')}`,
      );
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(`Refused: ${error.message}`);
    process.exit(1);
  }
}
