// Public article locations come from the catalogue. Neither a body nor a
// user's text may choose a new location, attribution or preview policy.
const previewScopes = new Map([
  ['aozorabunko-clean', 'preview-aozora'], ['bunki-original', 'preview-original'],
  ['globalvoices-ja', 'preview-globalvoices'], ['ja.wikipedia', 'preview-share-alike'],
]);
export const publicArticle = p => !!p && !p.private && !p.personal && !p.personalHost && !p.imported &&
  !p.userGenerated && !p.hidden && p.published !== false;
export const articleCredit = p => [p.source,p.pool,p.licence,p.attribution,p.url];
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
