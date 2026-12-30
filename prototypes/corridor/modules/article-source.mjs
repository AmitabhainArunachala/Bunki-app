// Public article locations come from the catalogue. Neither a body nor a
// user's text may choose a new location, attribution or preview policy.
const previewScopes = new Map([
  ['aozorabunko-clean', 'preview-aozora'], ['bunki-original', 'preview-original'],
  ['globalvoices-ja', 'preview-globalvoices'], ['ja.wikipedia', 'preview-share-alike'],
]);
export const publicArticle = p => !!p && !p.private && !p.personal && !p.personalHost && !p.imported &&
  !p.userGenerated && !p.hidden && p.published !== false;
export const articleCredit = p => [p.source,p.pool,p.licence,p.attribution,p.url];
/** An article's source as the learner reads it: the catalogue's label without the desk's own marks. */
export function learnerSourceLabel(p) {
  return String(p.sourceLabel || '').replace(/\s*·\s*検収前/gu, '').replace(/^N3書き換え\s*·\s*/u, '').trim();
}
export const articlePointer = p => JSON.stringify([p.id,p.file,p.title,articleCredit(p),p.libraryCandidate?.admittedTextSha256]);
export function articleScope(p, group) {
  if (!publicArticle(p) || !p.id || !p.file) return null;
  if (group === 'archive') {
    return !p.libraryCandidate && p.source === 'ja.wikinews' && p.pool === 'proprietary_safe' &&
      /^archive\/[a-z0-9_-]+\.json$/u.test(p.file) ? 'archive' : null;
  }
  const c=p.libraryCandidate;
  if (group !== 'preview' || !c || c.schema !== 1 || c.installable !== false || c.admission !== 'pending' ||
      !/^[a-f0-9]{64}$/u.test(c.admittedTextSha256) || c.sourceTextSha256 !== c.admittedTextSha256 ||
      !/^library-candidates\/[a-z0-9_-]+\.json$/u.test(p.file)) return null;
  return previewScopes.get(p.source) || null;
}
// Preserve the address that was actually fetched. Preview files store
// their own basename, while the catalogue and every consumer use a path
// rooted at data/articles/. Never let hydration reclassify a preview.
export function bindArticleBody(article, body) {
  if (!article || !body || !article.id || !article.file || !Array.isArray(body.tokens) ||
      !body.tokens.length || typeof body.text !== 'string') throw new Error('Missing article');
  const preview = article.libraryCandidate;
  if (!preview && !body?.libraryCandidate && !String(article?.file).startsWith('library-candidates/')) {
    if (articlePointer(article) !== articlePointer(body) || publicArticle(article) !== publicArticle(body)) {
      throw new Error('Article identity changed');
    }
    return Object.assign(article, body);
  }
  const self = body?.libraryCandidate;
  if (!self || !preview || !/^[a-z0-9_-]+\.json$/u.test(body.file) ||
      'library-candidates/' + body.file !== article.file || article.id !== body.id ||
      !articleScope(article, 'preview') || !articleScope({ ...body, file: article.file }, 'preview') ||
      articlePointer({ ...body, file: article.file }) !== articlePointer(article)) throw new Error('Preview identity changed');
  return Object.assign(article, body, { file: article.file });
}

// The word cutter drops the space between two Latin words, so "Rapyuta Robotics" was drawn as one. The article's own text
// has it. It comes back where the page is drawn; the words, their numbers and all that is bound to them stay.
const LATIN = /[!-~\p{Script=Latin}]/u;
/** The numbers of the words that have such a space before them. */
export function latinGaps(text, tokens) {
  const gaps = [];
  let at = 0;
  for (const [i, { s }] of (tokens || []).entries()) {
    if (!s) continue;
    let start = at;
    while (!text.startsWith(s, start) && /\s/u.test(text[start] || '')) start += 1;
    if (!text.startsWith(s, start)) break; // the words go their own way from here
    if (start > at && at && !text.slice(at, start).trim() && !/\n/u.test(text.slice(at, start)) &&
        LATIN.test(text[at - 1]) && LATIN.test(text[start])) gaps.push(i);
    at = start + s.length;
  }
  return gaps;
}
/** Puts them on a drawn page: between two boxes, so that a line may break there and no word grows. */
export function latinSpaces(reader, p) {
  for (const i of latinGaps(p.text || '', p.tokens)) {
    let box = reader.querySelector(`.tok[data-index="${i}"]`);
    if (!box) continue; // drawn within the word before it
    while (box.parentElement !== reader && !box.previousSibling) box = box.parentElement;
    box.before(' ');
  }
  return reader;
}

/** A stored credit as the learner reads it: the source, without how the text was made or checked. What is stored stays
 * whole: a card's number is made from its credit. */
const MAKING_AFTER = /\s*·\s*(?:検収前(?:（）)?|AI authored|AI作成・AI校閲（ネイティブ未確認）)(?:\s*·\s*$)?/gu;
const MAKING_FIRST = /^(?:検収前(?:（）)?|AI authored|AI作成・AI校閲（ネイティブ未確認）)(?:\s*·\s*|$)/u;
export const shownAttribution = (credit) => {
  const source = String(credit || '').replace(MAKING_FIRST, '').replace(MAKING_AFTER, '');
  return source === 'KAIRO original practice' ? "Bunki's own practice" : source;
};
