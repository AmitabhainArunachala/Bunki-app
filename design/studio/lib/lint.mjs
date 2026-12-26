// Keeps the library honest: every record has its source, every name it points to exists, and nothing grows without limit.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, KINDS, picks } from './store.mjs';
import { checkRecord } from './check.mjs';
import { lintFindings } from './findings.mjs';
import { lintRecords, readRecord } from './record.mjs';
import { shelf } from './shelf.mjs';
import { WALL, wall } from './wall.mjs';

export const MOST_RULES = 40; // past this, agents read less of it, not more

const distinct = (list) => new Set(list).size;
export const earned = (lesson) => {
  const seen = lesson.seen ?? [];
  return (
    distinct(seen.map((s) => s.card)) >= 2 || seen.some((s) => s.by === 'owner' || s.judges >= 3)
  );
};

/** Cards made side by side may each bring the same work or person, as long as they say the same about it. */
// "Attributed to X" is the same credit whether the card points to X or to nobody.
const credited = (r) =>
  /^attributed to [^\d(（\p{Script=Han}]+/iu.exec(r.maker_as_given ?? '')?.[0].trim() ?? r.maker;
const AGREE = { works: ['number', 'holder', 'credit'], people: ['ja'] };
const sameRecord = (kind, a, b) =>
  Boolean(AGREE[kind]) &&
  [a, b].every((r) => r._at.startsWith('cards/')) &&
  AGREE[kind].every((k) => a[k] === b[k]) &&
  credited(a) === credited(b);

export function lint(lib) {
  const bad = [];
  for (const kind of KINDS) {
    const ids = new Map();
    for (const row of lib[kind]) {
      if (!row.id) bad.push(`${row._at}: no "id".`);
      const twin = ids.get(row.id);
      if (twin && !sameRecord(kind, twin, row))
        bad.push(`${row._at}: "${row.id}" is already at ${twin._at}. Point to that one.`);
      ids.set(row.id, twin ?? row);
      if (row.state === 'retired' && !(row.why_retired && row.retired))
        bad.push(
          `${row._at}: a retired record keeps its line and says "why_retired" and "retired" (the date).`,
        );
    }
  }
  for (const w of lib.works) {
    for (const field of [
      'title',
      'maker',
      'date',
      'holder',
      'number',
      'page',
      'terms',
      'credit',
      'state',
    ])
      if (!w[field]) bad.push(`${w._at}: work "${w.id}" has no "${field}".`);
    if (w.state !== 'refused' && !w.japanese)
      bad.push(`${w._at}: "japanese" must say why this passes the sourcing rule.`);
    if (w.state === 'refused' && !w.why)
      bad.push(`${w._at}: say "why" it was refused, so nobody tries it again.`);
    if (w.maker !== 'unknown' && !lib.by.people.has(w.maker))
      bad.push(`${w._at}: maker "${w.maker}" isn't in people.jsonl.`);
  }
  for (const t of lib.texts) {
    for (const field of ['author', 'original', 'source', 'state'])
      if (!t[field]) bad.push(`${t._at}: text "${t.id}" has no "${field}".`);
    if (t.author && !lib.by.people.has(t.author))
      bad.push(`${t._at}: author "${t.author}" isn't in people.jsonl.`);
  }
  for (const m of lib.moves) {
    for (const field of ['does', 'how', 'state'])
      if (!m[field]) bad.push(`${m._at}: move "${m.id}" has no "${field}".`);
    if (m.code && !existsSync(join(HOME, m.code.split('#')[0])))
      bad.push(`${m._at}: its code "${m.code}" isn't there.`);
  }
  for (const l of lib.lessons) {
    if (!l.rule || !l.why) bad.push(`${l._at}: a lesson needs a "rule" and a "why".`);
    if (!['trial', 'confirmed', 'retired'].includes(l.state))
      bad.push(`${l._at}: "state" is trial, confirmed or retired.`);
    if (!(l.seen ?? []).length)
      bad.push(`${l._at}: no "seen". A lesson nobody saw happen doesn't go in.`);
    if (l.state === 'confirmed' && !earned(l))
      bad.push(
        `${l._at}: "confirmed" needs two different cards, three judges at once, or the owner's word.`,
      );
    if (l.rule?.length > 220)
      bad.push(`${l._at}: the rule is ${l.rule.length} letters. Say it in 220.`);
  }
  // The repository is public. The owner's choices and what they taught belong here, his own words don't.
  for (const l of lib.lessons)
    if (l.seen?.some((s) => String(s.by).includes('owner') && s.said))
      bad.push(`${l._at}: "said" holds the owner's words. Leave it empty and put what was decided in "rule" and "why".`);
  for (const p of picks())
    if (p.said)
      bad.push(`${p._at}: "said" holds the owner's words. Keep the choice in "kept" and leave "said" empty.`);
  for (const p of picks())
    if (!(p.asks && p.a && p.b && p.if_a && p.if_b) || ![null, 'a', 'b', 'none'].includes(p.kept))
      bad.push(
        `${p._at}: a pick needs asks, a, b, what each would change (if_a, if_b), and kept: null, a, b or none.`,
      );
  bad.push(...lintShelf(), ...lintFindings());
  const active = lib.lessons.filter((l) => l.state !== 'retired').length;
  if (active > MOST_RULES)
    bad.push(
      `${active} active lessons, and the most is ${MOST_RULES}. Turn some into checks, join two, or retire the ones with least behind them.`,
    );
  for (const card of lib.cards)
    for (const message of checkRecord(card, lib)) bad.push(`cards/${card.id}: ${message}`);
  bad.push(...lintRecords(lib.cards, picks()));
  return bad;
}

/** The shelf holds works made in Japan, and everything on the wall is on the shelf with its picture. */
export function lintShelf() {
  const bad = [];
  const ids = new Set(shelf().map((r) => r.id));
  for (const line of readFileSync(join(HOME, 'shelf/left-out.tsv'), 'utf8')
    .split('\n')
    .slice(1)
    .filter(Boolean)) {
    const [id, , from] = line.split('\t');
    if (ids.has(id)) bad.push(`shelf/works.tsv: ${id} is back, and it was left out: ${from}.`);
  }
  for (const r of shelf())
    if (/\p{Script=Hangul}/u.test(r.title))
      bad.push(`shelf/works.tsv: ${r.id} has a Korean title. Check where it was made.`);
  for (const r of wall()) {
    if (!ids.has(r.id))
      bad.push(`shelf/wall.tsv: ${r.id} isn't on the shelf, so its terms and page are unknown.`);
    if (!existsSync(join(WALL, `${r.id}.webp`)))
      bad.push(`shelf/wall.tsv: ${r.id} has no picture.`);
    if (!r.does || !r.tags.length) bad.push(`shelf/wall.tsv: ${r.id} doesn't say what it does.`);
  }
  return bad;
}

/** A judge names each fault by a short tag first ("picture-twice: the bridge comes back in the last screen"), so that repeats can be counted. */
const tagOf = (fault) => /^([a-z][a-z-]+): /u.exec(fault)?.[1];

/** What the person tending the library should look at. It changes nothing. */
export function tend(lib) {
  const drafts = lib.cards.flatMap((c) => c.learned.map((d) => ({ ...d, card: c.id })));
  const byTag = new Map();
  for (const d of drafts.filter((x) => !x.settled))
    byTag.set(d.tag ?? 'untagged', [...(byTag.get(d.tag ?? 'untagged') ?? []), d]);
  const used = (kind, id) => lib.cards.filter((c) => (c[kind] ?? []).includes(id)).map((c) => c.id);
  const faults = lib.cards.flatMap((c) =>
    readRecord(c.id)
      .rows.flatMap((r) => r.answer?.faults ?? [])
      .map((fault) => ({ card: c.id, tag: tagOf(fault) })),
  );
  const gone = lib.works
    .concat(lib.texts, lib.moves, lib.lessons)
    .filter((r) => ['retired', 'refused'].includes(r.state));
  return {
    ready: [...byTag].filter(([, list]) => distinct(list.map((d) => d.card)) >= 2),
    waiting: [...byTag].filter(([, list]) => distinct(list.map((d) => d.card)) < 2),
    earnedTrials: lib.lessons.filter((l) => l.state === 'trial' && earned(l)),
    doubted: lib.lessons.filter(
      (l) =>
        l.state !== 'retired' && (l.against ?? []).length >= Math.max(1, (l.seen ?? []).length),
    ),
    couldBeChecks: lib.lessons.filter(
      (l) => l.state === 'confirmed' && !l.check && l.machine_can_see,
    ),
    repeats: [
      ...Map.groupBy(
        faults.filter((f) => f.tag),
        (f) => f.tag,
      ),
    ]
      .map(([tag, list]) => [tag, [...new Set(list.map((f) => f.card))]])
      .filter(([, cards]) => cards.length >= 3),
    crowded: lib.moves
      .map((m) => ({ id: m.id, cards: used('moves', m.id) }))
      .filter((m) => m.cards.length >= 4 && m.cards.length > lib.cards.length * 0.15),
    standingOnGone: gone.flatMap((r) =>
      ['works', 'texts', 'moves', 'lessons'].flatMap((k) =>
        used(k, r.id).map((c) => ({ card: c, on: r.id })),
      ),
    ),
  };
}
