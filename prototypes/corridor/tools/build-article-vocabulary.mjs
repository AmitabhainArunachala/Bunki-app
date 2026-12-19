/** Print a deterministic ESM table to stdout. Private staging only. */
import { resolve } from 'node:path';
import { packagedShelfInputs } from './build-shelf-evidence.mjs';
import { shelfArticleAllowed } from '../modules/shelf-evidence.mjs';
import { catalogExclusions } from '../modules/article-vocabulary.mjs';
import { bindArticleBody } from '../modules/article-source.mjs';
import { calendarPlan } from '../modules/calendar-context.mjs';

if (process.argv.length !== 3) throw new Error('provide the packaged corridor directory');
const { index, archive, readArticle } = packagedShelfInputs(resolve(process.argv[2]));
const hidden = new Set();
for (const catalog of [index, archive]) {
  const rule = catalog.libraryVisibility;
  if (rule == null) continue;
  if (rule.schema !== 1 || rule.kind !== 'bunki-library-visibility' || rule.id !== 'library-20261003-apply-cuts' ||
      typeof rule.active !== 'boolean' || !Array.isArray(rule.hideIds)) throw new Error('unknown visibility policy');
  if (rule.active) for (const id of rule.hideIds) hidden.add(id);
}
const seen = new Set(), rows = [];
for (const catalog of [index, archive]) {
  const archived = catalog === archive, local = new Set();
  for (const meta of catalog.articles) {
    if (local.has(meta.id)) throw new Error('duplicate catalog id');
    local.add(meta.id);
    if (seen.has(meta.id)) continue;
    seen.add(meta.id);
    if (hidden.has(meta.id) || meta.hidden || meta.published === false || meta.libraryCandidate ||
        !meta.readingFacets?.forms?.length) continue;
    if (!shelfArticleAllowed(meta, archived)) throw new Error('unadmitted row');
    const body = readArticle(meta);
    if (!shelfArticleAllowed(body, archived) ||
        ['id', 'file', 'source', 'pool', 'title', 'licence', 'attribution'].some(k => body[k] !== meta[k]) ||
        (body.url || '') !== (meta.url || '')) throw new Error('unadmitted body');
    const article = bindArticleBody({ ...meta }, body);
    rows.push(catalogExclusions(meta, article, calendarPlan(article)));
  }
}
process.stdout.write('export default ' + JSON.stringify(rows) + ';\n');
