// The wall: the works somebody has looked at, with a small picture of each, so an agent can choose by eye.
/* global document */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOME } from './store.mjs';

export const WALL = join(HOME, 'shelf/wall');
export const PER_SHEET = 12; // more than this and the pictures are too small to judge

let rows;
export function wall() {
  rows ??= readFileSync(join(HOME, 'shelf/wall.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((line) => {
    const [id, title, maker, date, tags, does, width, small] = line.split('\t');
    return { id, title, maker, date, tags: tags.split(' '), does, width: Number(width), small };
  });
  return rows;
}

/** Tags count most, then what the work does, then its title and maker. "-gold" leaves gold out. */
export function pick(words) {
  const wanted = words.filter((w) => !w.startsWith('-')).map((w) => w.toLowerCase());
  const not = words.filter((w) => w.startsWith('-')).map((w) => w.slice(1).toLowerCase());
  const holds = (text, w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[^\p{L}\p{N}-]/gu, '')}`, 'iu').test(text);
  return wall()
    .filter((r) => !not.some((n) => r.tags.includes(n)))
    .map((r) => {
      let score = 0;
      for (const w of wanted) score += r.tags.includes(w) ? 3 : holds(r.does, w) ? 2 : holds(`${r.title} ${r.maker}`, w) ? 1.5 : 0;
      return { ...r, score };
    })
    .filter((r) => r.score > 0 || !wanted.length)
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}

export function tagCounts() {
  const counts = new Map();
  for (const r of wall()) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

const escape = (s) => String(s).replace(/[&<>"]/gu, (c) => `&#${c.codePointAt(0)};`);

/** One labelled picture of up to twelve works, drawn large enough to see how each is made. */
export async function sheet(browser, list, to, { cols = 4 } = {}) {
  mkdirSync(join(to, '..'), { recursive: true });
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:16px;width:1928px;background:#777;font:500 20px/1.25 sans-serif;color:#fff;display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:16px;align-items:end}
    figure{margin:0}img{display:block;max-width:100%;max-height:470px;margin:0 auto}figcaption{margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style>
    ${list.map((r) => `<figure><img src="${pathToFileURL(join(WALL, `${r.id}.webp`)).href}"><figcaption>${escape(r.id)}<br>${escape(r.title)}</figcaption></figure>`).join('')}`;
  const file = `${to}.html`;
  writeFileSync(file, html);
  const page = await browser.newPage({ viewport: { width: 1960, height: 1000 } });
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await page.screenshot({ path: to, type: 'jpeg', quality: 82, fullPage: true });
  await page.close();
  return to;
}
