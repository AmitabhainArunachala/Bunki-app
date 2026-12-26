/** What people decided about the texts of an entry. Shared by the build and the review desk, so both read a decision the same way. */
export const ACTIONS = Object.freeze(['approve', 'edit', 'lock', 'flag', 'reopen']);

/** The last decision on each text. The log only grows; nothing in it is ever rewritten. */
export function latest(reviews) {
  const last = {};
  for (const r of [...reviews].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) last[r.id] = r;
  return last;
}

/**
 * A person's decision over a draft. Their text always wins, on every rebuild. When the draft underneath has changed since
 * they looked, the entry keeps their text and carries the new draft beside it, so the review desk can show the difference.
 */
export function decide(claim, r) {
  if (!r || r.action === 'reopen') return claim;
  if (r.action === 'flag') return { ...claim, was: claim.source_type, source_type: 'community_flagged', confidence: 'low', reviewer_note: r.note || 'Questioned by a reader' };
  if (!ACTIONS.includes(r.action)) throw new Error(`unknown decision ${r.action} on ${r.id}`);
  const out = { ...claim, text: r.text, source_type: 'human_verified', confidence: 'high', reviewer_note: r.note || null };
  out.review = { by: r.by, at: r.at, action: r.action, locked: r.action === 'lock', stale: r.base !== claim.base };
  if (claim.text !== r.text) out.draft = claim.text;
  return out;
}

/** Texts a person may rewrite in place. A Japanese line carries word notes, readings and a recording, so a change to one is a request. */
export const rewritable = (claim) => claim.source_type === 'ai_draft' && !/^(phrase|answer|set phrase|sentence|old poem|pattern|definition in Japanese)$/u.test(claim.field);

/** Why a row from outside cannot be taken, or null. */
export function refuse(r, claims) {
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  if (!r || typeof r !== 'object') return 'not a decision';
  if (!ACTIONS.includes(r.action)) return `unknown decision ${r.action}`;
  const c = claims[r.id];
  if (!c) return `no text called ${r.id}`;
  if (!text(r.by) || r.by.length > 60) return 'no name';
  if (!text(r.at) || Number.isNaN(Date.parse(r.at))) return 'no date';
  if (!/^[0-9a-f]{8}$/u.test(r.base ?? '')) return 'no fingerprint of the draft that was read';
  if (r.note != null && (typeof r.note !== 'string' || r.note.length > 600)) return 'the note is too long';
  if (['approve', 'edit', 'lock'].includes(r.action)) {
    if (!text(r.text) || r.text.length > 2000) return 'no text';
    if (r.text !== c.text && !rewritable(c)) return `${c.field} cannot be rewritten here`;
  }
  return null;
}
