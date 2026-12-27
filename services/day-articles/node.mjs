/**
 * The day folders of a host on this machine: the articles of a day, served beside a sealed build.
 *
 *   <folder>/2026-12-26/day.json            the day's rows, its words, and every file with its sha256; written last
 *   <folder>/2026-12-26/<article>.json      a body; its English in en/, its pictures in pictures/, its clips in voices/
 *   <folder>/answers.jsonl                  what a reader pressed or wrote under an article
 *
 * The folders are private and never part of the repository or a release. A day is served whole or not at all: day.json
 * comes last when a day is made (tools/day-articles/publish.mjs), so a folder still being filled has none; a day whose
 * files are not the ones it names is left out, with the reason. The page asks for nothing here unless the voice route's
 * answer names the list (services/voice/speak.mjs, `dayArticles`).
 */
/* global Buffer, URL */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, lstat, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export const DAY_PREFIX = '/api/day-articles/';
export const DAY_LIST = 'api/day-articles/index.json';
export const DAY_KIND = 'bunki-day-articles';
export const DAY_FILE = 'day.json';
const DAY = /^\d{4}-\d\d-\d\d$/;
const PATH =
  /^(?:(?:en|pictures|voices)\/)?[A-Za-z0-9][A-Za-z0-9_-]*\.(json|webp|png|jpe?g|avif|mp3)$/;
const TYPES = {
  json: 'application/json; charset=utf-8',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  avif: 'image/avif',
  mp3: 'audio/mpeg',
};
const KINDS = new Set(['more', 'not', 'remark', 'picture']);
const MAX_ANSWER = 20_000;
const MAX_VALUE = 4000;

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** One day as its folder holds it, or a throw that says what is not right. */
export async function readDay(dir, day) {
  const root = join(dir, day);
  let sheet;
  try {
    sheet = JSON.parse(await readFile(join(root, DAY_FILE), 'utf8'));
  } catch (error) {
    throw new Error(
      error.code === 'ENOENT' ? 'not finished: it has no day.json' : 'its day.json cannot be read',
      { cause: error },
    );
  }
  if (sheet?.schemaVersion !== 1 || sheet.kind !== DAY_KIND || sheet.day !== day)
    throw new Error('its day.json is not the sheet of this day');
  if (!Array.isArray(sheet.articles) || !sheet.articles.length)
    throw new Error('it names no article');
  const files = Object.entries(sheet.files || {});
  await Promise.all(
    files.map(async ([path, digest]) => {
      if (!PATH.test(path)) throw new Error(`${path} is no name for a file of a day`);
      const at = join(root, path);
      const stat = await lstat(at).catch(() => null);
      if (!stat?.isFile()) throw new Error(`${path} is missing`);
      if (sha256(await readFile(at)) !== digest)
        throw new Error(`${path} is not the file the day names`);
    }),
  );
  for (const row of sheet.articles) {
    const pictures = [row?.picture, ...(row?.day?.pictures || [])].filter(Boolean);
    for (const path of [row?.file, `en/${row?.file}`, ...pictures.map((pic) => pic.src)])
      if (!Object.hasOwn(sheet.files, String(path)))
        throw new Error(`${path} is not among its files`);
  }
  return { root, sheet };
}

/** Every day of a folder that is whole, the newest first, and why each other one is left out. */
export async function readDays(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const names = entries
    .filter((one) => one.isDirectory() && DAY.test(one.name))
    .map((one) => one.name);
  const days = [];
  const leftOut = [];
  for (const day of names.sort().reverse()) {
    try {
      days.push(await readDay(dir, day));
    } catch (error) {
      leftOut.push({ day, why: error.message });
    }
  }
  return { days, leftOut };
}

/** What the voice route has to know of the days: nothing where there is no whole one. */
export const dayVoice = ({ days }) =>
  days.length
    ? { dayArticles: DAY_LIST, dayClips: days.map(({ root }) => join(root, 'voices')) }
    : {};

async function smallBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_ANSWER) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * The day folders for the static host (prototypes/bunki-desktop/lib/static-host.cjs, its one `voice` place): answers the
 * days' own addresses and hands everything else to `voice`. The host checks Host before it asks. `now` stands in for the
 * clock in tests.
 */
export function createDayHost({ dir, days, voice = null, now = () => new Date() }) {
  const files = new Map();
  const ids = new Set();
  for (const { root, sheet } of days) {
    for (const path of Object.keys(sheet.files))
      files.set(`${sheet.day}/${path}`, { at: join(root, path), type: TYPES[PATH.exec(path)[1]] });
    for (const row of sheet.articles) ids.add(row.id);
  }
  const list = JSON.stringify({
    schemaVersion: 1,
    kind: DAY_KIND,
    days: days.map(({ sheet: { day, articles, words, ways } }) => ({ day, articles, words, ways })),
  });
  const send = (req, res, status, body, type = TYPES.json) => {
    const bytes = Buffer.from(body);
    res.writeHead(status, {
      'content-type': type,
      'content-length': bytes.length,
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  };
  const refuse = (req, res, status, error) => {
    req.resume();
    send(req, res, status, JSON.stringify({ error }));
  };
  async function takeAnswer(req, res) {
    if (req.method !== 'POST') return refuse(req, res, 405, 'method');
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== `http://${req.headers.host}`)
      return refuse(req, res, 403, 'origin');
    const raw = await smallBody(req);
    if (raw === null) return refuse(req, res, 413, 'answer-too-long');
    let answer = null;
    try {
      answer = JSON.parse(raw);
    } catch {
      /* refused below */
    }
    const { id, kind, value } = answer || {};
    if (
      !ids.has(id) ||
      !KINDS.has(kind) ||
      typeof value !== 'string' ||
      !value ||
      value.length > MAX_VALUE
    )
      return refuse(req, res, 400, 'answer-invalid');
    await appendFile(
      join(dir, 'answers.jsonl'),
      `${JSON.stringify({ at: now().toISOString(), id, kind, value })}\n`,
    );
    return send(req, res, 200, JSON.stringify({ kept: true }));
  }
  const pathOf = (req) => new URL(String(req.url || '/'), 'http://host').pathname;
  return {
    keyLoaded: voice?.keyLoaded === true,
    handles: (req) => pathOf(req).startsWith(DAY_PREFIX) || voice?.handles(req) === true,
    async serve(req, res) {
      const path = pathOf(req);
      if (!path.startsWith(DAY_PREFIX)) return voice.serve(req, res);
      const asked = path.slice(DAY_PREFIX.length);
      if (asked === 'answers') return takeAnswer(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(req, res, 405, 'method');
      if (asked === 'index.json') return send(req, res, 200, list);
      const file = files.get(asked);
      if (!file) return refuse(req, res, 404, 'not-found');
      const stat = await lstat(file.at).catch(() => null);
      if (!stat?.isFile()) return refuse(req, res, 404, 'not-found');
      res.writeHead(200, {
        'content-type': file.type,
        'content-length': stat.size,
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(file.at)
        .on('error', () => res.destroy())
        .pipe(res);
    },
  };
}
