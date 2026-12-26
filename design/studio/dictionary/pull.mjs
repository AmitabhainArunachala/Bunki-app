/* global process, console */
/** node pull.mjs <rows.jsonl> : adds decisions made on the review desk to words/<slug>/reviews.jsonl. Rows already there are skipped; a row that cannot be right is refused and named. */
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERE, entryFor, reviewsOf, slugs } from './build.mjs';
import { refuse } from './review.mjs';

const known = new Set(slugs());
const uid = (r) => `${r.id}|${r.at}|${r.by}`;
const seen = {};
const claims = {};
let [added, there, refused] = [0, 0, 0];
for (const line of readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(line);
  if (!known.has(r.slug)) {
    refused += 1;
    console.log(`refused: no entry called ${r.slug}`);
    continue;
  }
  claims[r.slug] ??= entryFor(r.slug, []).claims;
  seen[r.slug] ??= new Set(reviewsOf(r.slug).map(uid));
  const no = refuse(r, claims[r.slug]);
  if (no) {
    refused += 1;
    console.log(`refused: ${no}`);
  } else if (seen[r.slug].has(uid(r))) there += 1;
  else {
    seen[r.slug].add(uid(r));
    const { id, action, text, by, at, note, base } = r;
    appendFileSync(join(HERE, 'words', r.slug, 'reviews.jsonl'), `${JSON.stringify({ id, action, text, by, at, note: note ?? null, base })}\n`);
    added += 1;
  }
}
console.log(`${added} added, ${there} already there, ${refused} refused`);
