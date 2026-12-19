// Reviewable draft. No I/O or runtime data. Inputs must be admitted first.
import { createHash } from 'node:crypto';
export const sha = (x) => createHash('sha256').update(x).digest('hex');
export const digest = (value) => sha(JSON.stringify(value));
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const unique = (a) => new Set(a).size === a.length;
export const hex = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const kana = (s) => typeof s === 'string' && /^[ぁ-ゖー]{1,24}$/u.test(s);
const yes = (x) => x?.status === 'allowed';
export const usable = (x) =>
  x?.provenance?.kind === 'original-ai' && yes(x.rights?.display) && yes(x.rights?.adapt);
const plain = (s) => s.replace(/[【】\s]/gu, '');
const asHira = (s) =>
  s.normalize('NFKC').replace(/[ァ-ヶ]/gu, (c) => String.fromCodePoint(c.codePointAt(0) - 96));
export function question(item) {
  if (
    !usable(item) ||
    item.skill !== 'vocabulary' ||
    item.task !== 'kanji-reading' ||
    item.response?.kind !== 'selected' ||
    typeof item.prompt !== 'string'
  )
    return null;
  const marked = [...item.prompt.matchAll(/【([^【】]+)】/gu)]
    .map((m) => m[1])
    .filter((s) => s.trim());
  if (
    marked.length !== 1 ||
    !/^[\p{Script=Han}ぁ-ゖ々]{1,20}$/u.test(marked[0]) ||
    /[【】]/u.test(item.prompt.replace(/【[^【】]*】/gu, ''))
  )
    return null;
  const term = marked[0],
    { options, answerOptionId } = item.response;
  if (
    !Array.isArray(options) ||
    options.length < 2 ||
    !options.every((o) => o?.id && kana(o.text)) ||
    !unique(options.map((o) => o.id)) ||
    !unique(options.map((o) => o.text))
  )
    return null;
  const key = options.find((o) => o.id === answerOptionId);
  if (!key) return null;
  return {
    term,
    key,
    others: options.filter((o) => o !== key),
    item,
    literal: item.subjects?.length === 1 && item.subjects[0] === 'word:' + term,
  };
}
// The compact index is an accelerator. Detail rows alone carry all restrictions.
// Only one unrestricted entry with one unrestricted, unqualified sense can
// produce an automatic sibling. No gloss, translation or sense is generated.
function unrestricted(scope) {
  return Array.isArray(scope) && scope.length === 1 && scope[0] === '*';
}
function applicable(scope, word) {
  return (
    unrestricted(scope) || (Array.isArray(scope) && !scope.includes('*') && scope.includes(word))
  );
}
const none = (a) => Array.isArray(a) && !a.length;
const clean = (s, w, r) =>
  Array.isArray(s) &&
  s.length === 11 &&
  Array.isArray(s[0]) &&
  s[0].length > 0 &&
  unrestricted(s[1]) &&
  unrestricted(s[2]) &&
  applicable(s[1], w) &&
  applicable(s[2], r) &&
  none(s[5]) &&
  none(s[6]) &&
  none(s[7]) &&
  none(s[8]) &&
  Array.isArray(s[10]) &&
  s[10].length > 0 &&
  s[10].every((g) => typeof g?.[0] === 'string' && g[0] && g[1] === null && g[2] === null);
export function attest(q, details) {
  const { term, key, others } = q;
  const entries = details.filter((d) => d[1].some((k) => k[0] === term));
  const permitted = (d, r) =>
    d[2].some((v) => v[0] === r && applicable(v[3], term)) &&
    d[3].some((s) => applicable(s[1], term) && applicable(s[2], r));
  const candidates = entries.filter((d) => permitted(d, key.text));
  const strong = (d, r) => {
    if (!d || d[3].length !== 1 || !clean(d[3][0], term, r)) return false;
    const ws = d[1].filter((w) => w[0] === term),
      rs = d[2].filter((k) => k[0] === r);
    return (
      ws.length === 1 &&
      none(ws[0][2]) &&
      rs.length === 1 &&
      none(rs[0][2]) &&
      unrestricted(rs[0][3])
    );
  };
  const single =
    entries.length === 1 && candidates.length === 1 && strong(candidates[0], key.text)
      ? candidates[0]
      : null;
  const choices = others.map((o) => {
    const listed = entries.filter((d) => permitted(d, o.text));
    const shared = single && listed.length === 1 && listed[0] === single && strong(single, o.text);
    const state = !q.literal
      ? 'surface-only'
      : shared
        ? 'shared'
        : listed.length
          ? 'review'
          : entries.some((d) => d[2].some((v) => v[0] === o.text))
            ? 'restricted'
            : 'unlisted';
    return { id: o.id, state, ...(state === 'shared' ? { seq: single[0] } : {}) };
  });
  // No semantic equivalence is claimed, even for an unquestioned second reading.
  const uniqueNoun = !!(
    q.literal &&
    single &&
    entries.length === 1 &&
    single[1].length === 1 &&
    single[2].length === 1 &&
    single[3][0][0].includes('n')
  );
  return { literal: q.literal, keyEntries: candidates.length, uniqueNoun, choices };
}
// Walk complete text left to right. Token indexes and UTF-16 offsets survive
// repeated windows and surrogate pairs. A whitespace gap is never silently
// spliced into an excerpt. Paragraph indexes are token boundaries.
export function windows(body, allowed) {
  const { tokens, text, paras = [] } = body;
  if (!Array.isArray(tokens) || !tokens.length || typeof text !== 'string' || !Array.isArray(paras))
    return [];
  const cuts = new Set(paras),
    rows = [];
  let start = 0,
    at = 0,
    from = 0,
    dirty = false;
  for (let i = 0; i < tokens.length; i++) {
    const s = tokens[i]?.s;
    if (typeof s !== 'string' || !s) return [];
    const before = at;
    while (at < text.length && /\s/u.test(text[at]) && !text.startsWith(s, at)) at++;
    if (!text.startsWith(s, at)) return [];
    if (cuts.has(i) || /[\r\n]/u.test(text.slice(before, at))) {
      start = i;
      from = at;
      dirty = false;
    } else if (before !== at) {
      if (start === i) from = at;
      else dirty = true;
    }
    if (start === i) from = at;
    at += s.length;
    if (!/[。！？\n\r]/u.test(s)) continue;
    const sentence = text.slice(from, at);
    if (
      !dirty &&
      s === '。' &&
      /^[^。！？\s]+。$/u.test(sentence) &&
      [...sentence].length >= 6 &&
      [...sentence].length <= 54 &&
      !/[「」『』【】〈〉《》()（）[\]…\p{Cc}\p{Cf}]/u.test(sentence) &&
      tokens
        .slice(start, i + 1)
        .map((t) => t.s)
        .join('') === sentence
    ) {
      for (let j = start; j < i; j++) {
        const token = tokens[j];
        if (token.c !== true || !kana(token.r) || token.s !== token.b || !allowed(j)) continue;
        if (
          !Array.isArray(token.f) ||
          !token.f.length ||
          token.f.map((z) => z.t).join('') !== token.s ||
          token.f.map((z) => z.r || z.t).join('') !== token.r
        )
          continue;
        if (sentence.indexOf(token.s) !== sentence.lastIndexOf(token.s)) continue;
        rows.push({ token: j, start, end: i + 1, from, to: at, sentence });
      }
    }
    start = i + 1;
    from = at;
    dirty = false;
  }
  return text.slice(at).trim() ? [] : rows;
}
export function exact(q, body, w) {
  const { term, key, item, literal } = q,
    t = body.tokens[w.token];
  if (
    !literal ||
    t.s !== term ||
    t.b !== term ||
    t.r !== key.text ||
    typeof body.title !== 'string' ||
    !body.title.trim() ||
    body.title.length > 160
  )
    return false;
  const text = asHira(w.sentence);
  return (
    !item.response.options.some((o) => text.includes(o.text)) &&
    !plain(item.prompt).includes(plain(w.sentence)) &&
    !plain(w.sentence).includes(plain(item.prompt.split('\n').at(-1))) &&
    !/[\p{Cc}\p{Cf}]/u.test(body.title)
  );
}
export function pinMatches(pin, q, a, w) {
  return (
    pin.formSha256 === q.form.sha256 &&
    pin.itemRevision === q.item.revisionId &&
    pin.sourceSha256 === a.hash &&
    pin.article === a.body.id &&
    pin.token === w.token &&
    pin.fromToken === w.start &&
    pin.throughExclusive === w.end &&
    pin.term === q.term &&
    pin.reading === q.key.text &&
    pin.sourceTitle === a.body.title &&
    pin.questionLevel === q.form.exam.track &&
    pin.sourceLevel === a.body.authorLevel &&
    pin.sentence === w.sentence
  );
}
export function strictCandidate(q, proof, body, w) {
  if (
    !proof.uniqueNoun ||
    body.tokens[w.token].p !== '名詞' ||
    !/^N[1-5]$/u.test(body.authorLevel) ||
    !/^N[1-5]$/u.test(q.form.exam.track) ||
    Number(body.authorLevel[1]) < Number(q.form.exam.track[1])
  )
    return false;
  const ts = body.tokens.slice(w.start, w.end);
  return (
    ts.length >= 5 &&
    [...w.sentence].length <= 37 &&
    ts.some((t) => t.p === '助詞') &&
    ts.some((t) => t.p === '動詞' || t.p === '助動詞' || t.p === '形容詞') &&
    !/^[、。！？・；：]/u.test(w.sentence) &&
    !/[A-Za-z0-9０-９]/u.test(w.sentence)
  );
}
export function choose(rows) {
  return (
    [...rows].sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        a.distance - b.distance ||
        [...a.text].length - [...b.text].length ||
        cmp(a.article, b.article) ||
        a.token - b.token,
    )[0] || null
  );
}
