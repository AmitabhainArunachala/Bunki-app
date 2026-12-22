// Keeps the library honest: every record has its source, every name it points to exists, and nothing grows without limit.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, KINDS } from './store.mjs';
import { checkRecord } from './check.mjs';

export const MOST_RULES = 40; // past this, agents read less of it, not more

const distinct = (list) => new Set(list).size;
export const earned = (lesson) => {
  const seen = lesson.seen ?? [];
  return distinct(seen.map((s) => s.card)) >= 2 || seen.some((s) => s.by === 'owner' || s.judges >= 3);
};

export function lint(lib) {
  const bad = [];
  for (const kind of KINDS) {
    const ids = new Map();
    for (const row of lib[kind]) {
      if (!row.id) bad.push(`${row._at}: no "id".`);
      if (ids.has(row.id)) bad.push(`${row._at}: "${row.id}" is already at ${ids.get(row.id)}. Point to that one.`);
      ids.set(row.id, row._at);
      if (row.state === 'retired' && !(row.why_retired && row.retired))
        bad.push(`${row._at}: a retired record keeps its line and says "why_retired" and "retired" (the date).`);
    }
  }
  for (const w of lib.works) {
    for (const field of ['title', 'maker', 'date', 'holder', 'number', 'page', 'terms', 'credit', 'state'])
      if (!w[field]) bad.push(`${w._at}: work "${w.id}" has no "${field}".`);
    if (w.state !== 'refused' && !w.japanese) bad.push(`${w._at}: "japanese" must say why this passes the sourcing rule.`);
    if (w.state === 'refused' && !w.why) bad.push(`${w._at}: say "why" it was refused, so nobody tries it again.`);
    if (w.maker !== 'unknown' && !lib.by.people.has(w.maker)) bad.push(`${w._at}: maker "${w.maker}" isn't in people.jsonl.`);
  }
  for (const t of lib.texts) {
    for (const field of ['author', 'original', 'source', 'state']) if (!t[field]) bad.push(`${t._at}: text "${t.id}" has no "${field}".`);
    if (t.author && !lib.by.people.has(t.author)) bad.push(`${t._at}: author "${t.author}" isn't in people.jsonl.`);
  }
  for (const m of lib.moves) {
    for (const field of ['does', 'how', 'state']) if (!m[field]) bad.push(`${m._at}: move "${m.id}" has no "${field}".`);
    if (m.code && !existsSync(join(HOME, m.code.split('#')[0]))) bad.push(`${m._at}: its code "${m.code}" isn't there.`);
  }
  for (const l of lib.lessons) {
    if (!l.rule || !l.why) bad.push(`${l._at}: a lesson needs a "rule" and a "why".`);
    if (!['trial', 'confirmed', 'retired'].includes(l.state)) bad.push(`${l._at}: "state" is trial, confirmed or retired.`);
    if (!(l.seen ?? []).length) bad.push(`${l._at}: no "seen". A lesson nobody saw happen doesn't go in.`);
    if (l.state === 'confirmed' && !earned(l)) bad.push(`${l._at}: "confirmed" needs two different cards, three judges at once, or the owner's word.`);
    if (l.rule?.length > 220) bad.push(`${l._at}: the rule is ${l.rule.length} letters. Say it in 220.`);
  }
  const active = lib.lessons.filter((l) => l.state !== 'retired').length;
  if (active > MOST_RULES) bad.push(`${active} active lessons, and the most is ${MOST_RULES}. Turn some into checks, join two, or retire the ones with least behind them.`);
  for (const card of lib.cards) for (const message of checkRecord(card, lib)) bad.push(`cards/${card.id}: ${message}`);
  return bad;
}

/** What the person tending the library should look at. It changes nothing. */
export function tend(lib) {
  const drafts = lib.cards.flatMap((c) => c.learned.map((d) => ({ ...d, card: c.id })));
  const byTag = new Map();
  for (const d of drafts.filter((x) => !x.settled)) byTag.set(d.tag ?? 'untagged', [...(byTag.get(d.tag ?? 'untagged') ?? []), d]);
  const used = (kind, id) => lib.cards.filter((c) => (c[kind] ?? []).includes(id)).map((c) => c.id);
  const gone = lib.works.concat(lib.texts, lib.moves, lib.lessons).filter((r) => ['retired', 'refused'].includes(r.state));
  return {
    ready: [...byTag].filter(([, list]) => distinct(list.map((d) => d.card)) >= 2),
    waiting: [...byTag].filter(([, list]) => distinct(list.map((d) => d.card)) < 2),
    earnedTrials: lib.lessons.filter((l) => l.state === 'trial' && earned(l)),
    doubted: lib.lessons.filter((l) => l.state !== 'retired' && (l.against ?? []).length >= Math.max(1, (l.seen ?? []).length)),
    couldBeChecks: lib.lessons.filter((l) => l.state === 'confirmed' && !l.check && l.machine_can_see),
    crowded: lib.moves.map((m) => ({ id: m.id, cards: used('moves', m.id) })).filter((m) => m.cards.length >= 4 && m.cards.length > lib.cards.length * 0.15),
    standingOnGone: gone.flatMap((r) => ['works', 'texts', 'moves', 'lessons'].flatMap((k) => used(k, r.id).map((c) => ({ card: c, on: r.id })))),
  };
}
