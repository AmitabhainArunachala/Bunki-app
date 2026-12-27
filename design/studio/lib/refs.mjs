// What a maker looks at before drawing: one detail of a page that works, two far works nobody has used, and one thing not to do.
// A different set for each word, so that pages don't all grow from the same picture.
import { join } from 'node:path';
import { HOME, readLines } from './store.mjs';
import { wall } from './wall.mjs';

const number = (text) => [...text].reduce((n, c) => (Math.imul(n, 31) + c.codePointAt(0)) >>> 0, 7);

export function refsFor(word, lib, meanings = []) {
  const rows = readLines(join(HOME, 'library/refs.jsonl'));
  const near = rows.filter((r) => r.kind === 'near');
  const seed = number(word.normalize('NFC'));
  const used = new Set(lib.cards.filter((c) => c.id !== word.normalize('NFC')).flatMap((c) => [...(c.works ?? []), ...(c.refs?.far ?? []).map((r) => r.id)]));
  // Far means it has nothing to do with the word. Rare means its tags are ones few works share.
  const about = new Set(meanings.join(' ').toLowerCase().match(/[a-z]{3,}/gu) ?? []);
  const count = new Map();
  for (const r of wall()) for (const t of r.tags) count.set(t, (count.get(t) ?? 0) + 1);
  const pool = wall()
    .filter((r) => !used.has(r.id) && ![...r.tags, ...r.does.toLowerCase().split(/\W+/u)].some((t) => about.has(t)))
    .map((r) => ({ ...r, common: r.tags.reduce((n, t) => n + count.get(t), 0) / r.tags.length }))
    .sort((a, b) => a.common - b.common || (a.id < b.id ? -1 : 1))
    .slice(0, 160);
  const first = pool[seed % pool.length];
  const second = pool.filter((r) => r.id !== first.id && !r.tags.some((t) => first.tags.includes(t)))[(seed >>> 8) % 120 % Math.max(1, pool.length - 40)] ?? pool.find((r) => r.id !== first.id);
  return { near: near[seed % near.length], far: [first, second], not: rows.find((r) => r.kind === 'not') };
}
