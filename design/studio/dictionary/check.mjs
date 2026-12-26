/* global process, console, fetch, URL, AbortSignal */
/**
 * node check.mjs [slug …] [--links] [--browser]
 * Everything a finished word must pass. Without a flag it reads files only and takes a second.
 *   --links    asks every museum and source for its page
 *   --browser  opens each word at every width in Chromium, WebKit and Firefox and listens for a sound (it needs room for browsers)
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERE, OUT, entryFor, slugs } from './build.mjs';
import { faults } from './schema.mjs';
import { paperFaults, silent, soundFaults, widthFaults } from './walk.mjs';

const MB = 1024 * 1024;
const MOST = 1.5 * MB; // one word, its pictures and its text, before any sound
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

/** What the built files of one word say about themselves. */
export function fileFaults(slug, site = join(OUT, 'site'), lines = join(OUT, 'lines', `${slug}.lines.json`)) {
  const out = [];
  const at = join(site, slug);
  const word = json(join(at, 'entry.json'));
  const pictures = readdirSync(join(at, 'art'));
  const used = new Set([...word.html.matchAll(/art\/([\w-]+\.webp)/gu)].map((m) => m[1]));
  for (const p of used) if (!pictures.includes(p)) out.push(`the picture ${p} is missing`);
  for (const p of pictures) if (!used.has(p)) out.push(`the picture ${p} is not used`);
  for (const p of Object.values(word.data.pictures)) if (!existsSync(join(site, 'works', `${p.work}.webp`))) out.push(`the whole work ${p.work} is missing`);
  const size = statSync(join(at, 'entry.json')).size + [...used].filter((p) => pictures.includes(p)).reduce((n, p) => n + statSync(join(at, 'art', p)).size, 0);
  if (size > MOST) out.push(`${(size / MB).toFixed(2)} MB of pictures and text, over ${MOST / MB} MB`);
  const files = new Set(existsSync(join(at, 'voice')) ? readdirSync(join(at, 'voice')) : []);
  for (const [t, id] of Object.entries(word.voice)) if (!files.has(`${id}.mp3`)) out.push(`the recording of ${t} is missing`);
  const quiet = silent(word, json(lines).lines);
  return { out, quiet, size };
}

export async function linkFaults(urls, ask = fetch) {
  const one = async (url) => {
    for (const method of ['HEAD', 'GET']) {
      try {
        const r = await ask(url, { method, redirect: 'follow', signal: AbortSignal.timeout(15000) });
        if (r.ok) return null;
        if (method === 'GET') return [404, 410].includes(r.status) ? `gone (${r.status}): ${url}` : { unsure: `${r.status} ${url}` };
      } catch (e) {
        if (method === 'GET') return { unsure: `${e.name} ${url}` };
      }
    }
    return null;
  };
  const got = await Promise.all([...new Set(urls)].map(one));
  return { out: got.filter((q) => typeof q === 'string'), unsure: got.filter((q) => q?.unsure).map((q) => q.unsure) };
}

/** Serves folders, the first that has a file winning, with the byte ranges that Safari asks for before it plays a sound. */
export async function serve(...folders) {
  const server = createServer((req, res) => {
    const asked = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const path = folders.map((f) => normalize(join(f, asked))).find((p, i) => p.startsWith(folders[i] + sep) && existsSync(p) && statSync(p).isFile());
    if (!path) {
      res.writeHead(404);
      res.end();
      return;
    }
    const body = readFileSync(path);
    const type = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/u.exec(req.headers.range ?? '');
    if (!range) {
      res.writeHead(200, { ...type, 'content-length': body.length });
      res.end(body);
      return;
    }
    const from = Number(range[1]);
    const to = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1);
    res.writeHead(206, { ...type, 'content-range': `bytes ${from}-${to}/${body.length}`, 'content-length': to - from + 1 });
    res.end(body.subarray(from, to + 1));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((ok) => server.close(ok)) };
}

async function browse(which, floor) {
  const engines = await import('playwright-core');
  const site = await serve(join(OUT, 'site'));
  const out = [];
  for (const name of ['chromium', 'webkit', 'firefox']) {
    const browser = await engines[name].launch();
    for (const slug of which) {
      const page = await browser.newPage();
      page.on('pageerror', (e) => out.push(`${slug}, ${name}: ${e.message}`));
      await page.goto(`${site.origin}/${slug}/index.html`);
      const faulty = [...(await soundFaults(page)), ...(await widthFaults(page, floor))];
      out.push(...faulty.map((t) => `${slug}, ${name}, ${t}`));
      await page.close();
    }
    await browser.close();
  }
  await site.close();
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const which = named.length ? named : slugs();
  const tokens = json(join(HERE, 'tokens.json'));
  const all = paperFaults(tokens);
  const urls = [];
  for (const slug of which) {
    const entry = entryFor(slug);
    const files = fileFaults(slug);
    all.push(...faults(entry).map((t) => `${entry.word}: ${t}`), ...files.out.map((t) => `${entry.word}: ${t}`));
    const word = json(join(OUT, 'site', slug, 'entry.json'));
    urls.push(...Object.values(word.works).map((w) => w.url), ...Object.values(entry.sources).map((s) => s.url), ...Object.values(entry.claims).map((c) => c.url));
    console.log(`${entry.word}: ${(files.size / MB).toFixed(2)} MB before sound; ${files.quiet.length} lines without a recording${files.quiet.length ? `: ${files.quiet.join('、')}` : ''}`);
  }
  if (flags.includes('--links')) {
    const links = await linkFaults(urls.filter(Boolean));
    all.push(...links.out);
    console.log(`${new Set(urls.filter(Boolean)).size} links asked; ${links.unsure.length} would not say${links.unsure.length ? `:\n  ${links.unsure.join('\n  ')}` : ''}`);
  }
  if (flags.includes('--browser')) all.push(...(await browse(which, tokens.floor)));
  console.log(all.length ? `\n${all.length} faults:\n  ${all.join('\n  ')}` : '\nno faults');
  process.exitCode = all.length ? 1 : 0;
}
