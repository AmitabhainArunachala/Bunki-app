/**
 * Build a single self-contained corridor-standalone.html — same surface, same
 * bytes of CSS/JS/data, with the bundles embedded instead of fetched. Exists so
 * the prototype can be handed over on a host that will not serve a directory
 * (and so it survives being emailed to a phone).
 *
 * Usage:
 *   node build-standalone.mjs [external-outfile] [--fragment] [--graph <out.json>]
 *   node build-standalone.mjs --graph <out.json> [--site <dir>]
 * Without KAIRO_SITE_DIR, a complete canonical runtime is prepared externally.
 * HTML output is always a fresh file under ~/.dharma or CI temporary storage.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, buildSync, version } from 'esbuild';
import ts from 'typescript';
import { externalPath } from '../../bunki-desktop/lib/paths.cjs';
import { resolveCorridorSite, resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { isMachineCheckedEntry } from './assessment/machine-checked-class.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(dirname(THIS_FILE), '../../..');
const CORRIDOR_SOURCE = resolve(dirname(THIS_FILE), '..');

// Bundle the app controllers together with the learner record. Independent
// bundles repeated the reading/feed/assessment cores several times; one module
// preserves their shared classes and state as well as carrying each byte once.
const controllerImports = new Map([
  ['READING_CONTROLLER', ['./reading-controller.mjs', 'readingController']],
  ['READING_POSITION', ['./reading-position.mjs', 'readingPosition']],
  ['TEACHER_CONTEXT', ['./teacher-context.mjs', 'teacherContext']],
  ['TEACHER_DRAFTS', ['./teacher-drafts.mjs', 'teacherDrafts']],
  ['TEACHER_DRAFT_CONTROLLER', ['./teacher-draft-controller.mjs', 'teacherDraftController']],
  ['SENTENCE_DRAFTS', ['./sentence-drafts.mjs', 'sentenceDrafts']],
  ['SENTENCE_DRAFT_CONTROLLER', ['./sentence-draft-controller.mjs', 'sentenceDraftController']],
  ['ASSESSMENT_CONTROLLER', ['./assessment-controller.mjs', 'assessmentController']],
  ['FEED_CONTROLLER', ['./feed-controller.mjs', 'feedController']],
  ['PUBLISHER_CONTROLLER', ['./publisher-controller.mjs', 'publisherController']],
  ['SOURCE_INBOX', ['./source-inbox.mjs', 'sourceInbox']],
  ['SENTENCE_PRACTICE', ['./sentence-practice.mjs', 'sentencePractice']],
  ['SOURCE_PROCESSING', ['./source-processing.mjs', 'sourceProcessing']],
]);
const recordImports = new Map([
  ['./record-controller.mjs', 'controller'],
  ['./record-binding.mjs', 'binding'],
  ['./record-app.mjs', 'app'],
  ['./record-sync.mjs', 'sync'],
  ['./modules/record-core.mjs', 'core'],
  // the one schedule owner, loaded beside ts-fsrs at boot
  ['./modules/srs-days.mjs', 'srsCore'],
  // the shared engine and its host adapter, which corridor.js asks for on first need (ensureStudyEngine)
  ['./vendor/shared-study-engine/client/engine.mjs', 'studyEngine'],
  ['./study-engine-adapter.mjs', 'studyEngineAdapter'],
  // HOOKS r8: the one review caller and W3's help-relevance rule, installed right after it
  ['./review-caller.mjs', 'reviewCaller'],
  ['./help-relevance.mjs', 'helpRelevance'],
  // HOOKS r8 rev 3.2 §7: the journey's lifecycle, switched by JOURNEY_WRITES
  ['./journey-lifecycle.mjs', 'journeyLifecycle'],
]);
// Device-local stores outside the portable record, which modules/device-copy.mjs opens. Backup adoption refuses while one
// holds learner activity, and a backup may bring collections with it, so the single file carries their store, their checks
// and their way of joining two histories (the collections stay hidden in the standalone; a backup does not lose them).
const deviceStoreImports = new Map([
  ['./decks/personal/store.mjs', 'personalStore'],
  ['./decks/personal/schema.mjs', 'personalSchema'],
  ['./decks/personal/engine.mjs', 'personalEngine'],
  ['./decks/personal/enrichment.mjs', 'personalEnrichment'],
  ['./shared-study-storage.mjs', 'sharedStudyStorage'],
]);

const STANDALONE_BUNDLES = {
  'proprietary_safe/kanken': 'data/proprietary_safe/kanken.json',
  'proprietary_safe/sem': 'data/proprietary_safe/sem.json',
  'share_alike/kanji': 'data/share_alike/kanji.json',
  'share_alike/words': 'data/share_alike/words.json',
  'share_alike/idioms': 'data/share_alike/idioms.json',
  'share_alike/dict': 'data/share_alike/dict.json',
  'share_alike/strokes': 'data/share_alike/strokes.json',
  'share_alike/radicals214': 'data/share_alike/radicals214.json',
  'share_alike/skip': 'data/share_alike/skip.json',
  'original/grammar-v11': 'data/original/grammar-v11.json',
  manifest: 'data/manifest.json',
  'fsrs-pin': 'data/fsrs-pin.json',
  'help-relevance-catalog': 'data/help-relevance-catalog.json',
  'share_alike/reference-extra': 'data/share_alike/reference-extra.json',
  'share_alike/kanji-structure': 'data/share_alike/kanji-structure.json',
  'share_alike/kanji-family': 'data/share_alike/kanji-family.json',
  'share_alike/kkld': 'data/share_alike/kkld.json',
  // PR-7 canonical KanjiSheet (5,477 Wall + Books & Dictionaries) & WordSheet (V14 Near + Official 文化庁)
  'sky/wall': 'sky/star7/wall.json',
  'share_alike/kanji-indexes': 'data/share_alike/kanji-indexes.json',
  'share_alike/near': 'data/share_alike/near.json',
  'share_alike/sky': 'data/share_alike/sky.json',
  'proprietary_safe/sky-sem': 'data/proprietary_safe/sky-sem.json',
  'gov_cc_by/iji-dokun/in-the-sky': 'data/gov_cc_by/iji-dokun/in-the-sky.json',
  'gov_cc_by/iji-dokun/entries': 'data/gov_cc_by/iji-dokun/entries.json',
  'sky/sky-stars': 'sky/star6/sky-stars.json',
};
const STANDALONE_EXTRA_ROOTS = [
  'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
  'print/ink-hoku-nami.png',
  'guided/samurai-sprites-v2.png',
  'guided/sets/index.json',
  'data/guided/index.json',
  'data/assessment/catalog.json',
  'data/assessment/sources.json',
  'data/articles/index.json',
  'data/articles/archive-index.json',
  'data/mock/index.json',
  'data/share_alike/dict-v2/index.json',
  'manifest.webmanifest',
];
const GRAPH_ENTRYPOINTS = [
  'index.html',
  'sw.js',
  'corridor.js',
  'sky/mount.mjs',
  'prototype.html',
  'decks/player/shared-frame.html',
  'decks/context-dense/standalone.html',
];
const ASSET_EXT_RE = /\.(?:mjs|js|cjs|css|html|json|gz|png|jpg|jpeg|webp|svg|woff2|m4a|wav|mp3|webmanifest)$/u;
const LITERAL_PATH_RE = /^(?:\.{1,2}\/)?[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*\.(?:mjs|js|cjs|css|html|json|gz|png|jpg|jpeg|webp|svg|woff2|m4a|wav|mp3|webmanifest)$/u;

function toPosix(path) {
  return path.split(sep).join('/');
}

function insideDir(parent, child) {
  const rel = relative(parent, child);
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

function resolveSiteFile(siteDir, fromRel, rawSpec, { preferSiteRoot = false } = {}) {
  if (typeof rawSpec !== 'string') return null;
  const cleaned = rawSpec.trim().split(/[?#]/u, 1)[0];
  if (!cleaned || cleaned === '.' || cleaned === '/' || /^(?:data|blob|https?|mailto|javascript):/iu.test(cleaned)) {
    return null;
  }
  const fromDir = fromRel ? dirname(resolve(siteDir, fromRel)) : siteDir;
  const candidates = [];
  if (cleaned.startsWith('/')) {
    candidates.push(resolve(siteDir, cleaned.slice(1)));
  } else if (cleaned.startsWith('./') || cleaned.startsWith('../')) {
    candidates.push(resolve(fromDir, cleaned));
  } else if (preferSiteRoot) {
    candidates.push(resolve(siteDir, cleaned), resolve(fromDir, cleaned));
  } else {
    candidates.push(resolve(fromDir, cleaned), resolve(siteDir, cleaned));
  }
  for (const abs of candidates) {
    if (!insideDir(siteDir, abs)) continue;
    if (existsSync(abs) && statSync(abs).isFile()) {
      return toPosix(relative(siteDir, abs));
    }
  }
  return null;
}

function extractHtmlRefs(siteDir, rel, text) {
  const refs = [];
  for (const match of text.matchAll(/<(?:script|img|iframe|source)\b[^>]*\bsrc\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/giu)) {
    const target = resolveSiteFile(siteDir, rel, match[1] || match[2]);
    if (target) refs.push({ to: target, kind: 'html-src' });
  }
  for (const match of text.matchAll(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/giu)) {
    const rawSet = match[1] ?? match[2] ?? match[3] ?? '';
    for (const candidate of rawSet.split(',')) {
      const urlToken = candidate.trim().split(/\s+/u, 1)[0];
      const target = resolveSiteFile(siteDir, rel, urlToken);
      if (target) refs.push({ to: target, kind: 'html-srcset' });
    }
  }
  for (const match of text.matchAll(/<link\b[^>]*\bhref\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/giu)) {
    const target = resolveSiteFile(siteDir, rel, match[1] || match[2]);
    if (target) refs.push({ to: target, kind: 'html-href' });
  }
  for (const match of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/giu)) {
    refs.push(...extractCssRefs(siteDir, rel, match[1]));
  }
  for (const match of text.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/giu)) {
    const cssText = match[1] ?? match[2] ?? '';
    if (/url\s*\(/iu.test(cssText)) refs.push(...extractCssRefs(siteDir, rel, cssText));
  }
  for (const match of text.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/giu)) {
    const inlineBody = match[1];
    for (const swMatch of inlineBody.matchAll(/serviceWorker\.register\(\s*['"]([^'"]+)['"]/gu)) {
      const target = resolveSiteFile(siteDir, rel, swMatch[1], { preferSiteRoot: true });
      if (target) refs.push({ to: target, kind: 'sw-register' });
    }
    if (/\b(?:import|URL)\b/u.test(inlineBody)) {
      refs.push(...extractJsRefs(siteDir, rel, inlineBody));
    }
  }
  return refs;
}

function collectJsonPathStrings(value, out) {
  if (typeof value === 'string') {
    if (LITERAL_PATH_RE.test(value)) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectJsonPathStrings(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collectJsonPathStrings(child, out);
  }
}

function extractJsonRefs(siteDir, rel, abs) {
  const refs = [];
  const addRef = (raw, kind = 'json-manifest-ref', { preferSiteRoot = true } = {}) => {
    const target = resolveSiteFile(siteDir, rel, raw, { preferSiteRoot });
    if (target && target !== rel) refs.push({ to: target, kind });
  };
  const addAssessmentRef = (raw, kind = 'json-manifest-ref') => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const normalized = raw.startsWith('data/assessment/') ? raw : `data/assessment/${raw}`;
    addRef(normalized, kind, { preferSiteRoot: true });
  };

  if (rel === 'data/share_alike/dict-v2/index.json') {
    const dir = dirname(abs);
    for (const file of readdirSync(dir).sort()) {
      if (file.endsWith('.json') && file !== 'index.json') {
        addRef(`data/share_alike/dict-v2/${file}`, 'json-manifest-ref');
      }
    }
    return refs;
  }

  if (rel === 'data/shared-study/dictionary-v2/manifest.json') {
    try {
      const v2 = JSON.parse(readFileSync(abs, 'utf8'));
      for (const chunk of v2?.core?.chunks || []) {
        if (typeof chunk?.path === 'string') {
          addRef(`data/shared-study/dictionary-v2/${chunk.path}`, 'json-manifest-ref');
        }
      }
      for (const shard of v2?.shards || []) {
        if (typeof shard?.path === 'string') {
          addRef(`data/shared-study/dictionary-v2/${shard.path}`, 'json-manifest-ref');
        }
      }
    } catch {
      return refs;
    }
    return refs;
  }

  const size = statSync(abs).size;
  const isStructuredManifest =
    rel === 'manifest.webmanifest' ||
    rel === 'data/manifest.json' ||
    rel === 'guided/sets/index.json' ||
    rel === 'data/guided/index.json' ||
    rel.startsWith('guided/sets/') ||
    rel.startsWith('data/guided/') ||
    rel === 'data/assessment/catalog.json' ||
    rel === 'data/assessment/sources.json' ||
    rel.startsWith('data/assessment/') ||
    rel === 'data/articles/index.json' ||
    rel === 'data/articles/archive-index.json' ||
    rel === 'data/mock/index.json' ||
    /^decks\/[^/]+\/deck\.json$/u.test(rel);

  if (!isStructuredManifest && size > 2 * 1024 * 1024) return refs;

  let data;
  try {
    data = JSON.parse(readFileSync(abs, 'utf8'));
  } catch {
    return refs;
  }

  if (/^decks\/[^/]+\/deck\.json$/u.test(rel)) {
    if (typeof data?.tokens === 'string') {
      addRef(data.tokens, 'json-manifest-ref', { preferSiteRoot: false });
    }
    return refs;
  }
  if (rel === 'manifest.webmanifest') {
    for (const icon of data?.icons || []) addRef(icon?.src, 'json-manifest-ref', { preferSiteRoot: false });
    return refs;
  }
  if (rel === 'data/manifest.json') {
    for (const [pool, files] of Object.entries(data?.pools || {})) {
      if (!Array.isArray(files)) continue;
      for (const file of files) addRef(`data/${pool}/${file}`, 'json-manifest-ref');
    }
    return refs;
  }
  if (rel === 'guided/sets/index.json' || rel === 'data/guided/index.json') {
    for (const entry of data?.sets || []) addRef(entry?.path, 'json-manifest-ref');
    return refs;
  }
  if (rel.startsWith('guided/sets/') || rel.startsWith('data/guided/')) {
    if (typeof data?.source?.formPath === 'string') addRef(data.source.formPath, 'json-manifest-ref');
    if (size > 2 * 1024 * 1024) return refs;
  }
  if (rel === 'data/assessment/catalog.json') {
    addRef('data/assessment/sources.json', 'json-manifest-ref');
    for (const entry of [...(data?.entries || []), ...(data?.archivedEntries || [])]) {
      addAssessmentRef(entry?.formPath, 'json-manifest-ref');
      addAssessmentRef(entry?.deliveryPath, 'json-manifest-ref');
      addAssessmentRef(entry?.review?.evidencePath, 'json-manifest-ref');
      for (const media of entry?.mediaAssets || []) {
        addAssessmentRef(typeof media === 'string' ? media : media?.path, 'json-media-ref');
      }
    }
    return refs;
  }
  if (rel.startsWith('data/assessment/')) {
    for (const asset of data?.assets || []) addAssessmentRef(asset?.path, 'json-media-ref');
    if (typeof data?.form?.path === 'string') addAssessmentRef(data.form.path, 'json-manifest-ref');
    return refs;
  }
  if (rel === 'data/articles/index.json') {
    for (const article of data?.articles || []) {
      if (typeof article?.file === 'string') addRef(`data/articles/${article.file}`, 'json-manifest-ref');
    }
    return refs;
  }
  if (rel === 'data/articles/archive-index.json') {
    for (const article of data?.articles || []) {
      if (typeof article?.file === 'string') {
        const prefix = article.file.startsWith('archive/') ? 'data/articles/' : 'data/articles/archive/';
        addRef(`${prefix}${article.file}`, 'json-manifest-ref');
      }
    }
    return refs;
  }
  if (rel === 'data/mock/index.json') {
    for (const entry of data?.sets || []) {
      if (typeof entry?.file === 'string') addRef(`data/mock/sets/${entry.file}`, 'json-manifest-ref');
    }
    return refs;
  }

  if (size > 2 * 1024 * 1024) return refs;
  const literals = [];
  collectJsonPathStrings(data, literals);
  for (const literal of literals) {
    addRef(literal, 'json-asset-ref', { preferSiteRoot: !literal.startsWith('.') });
  }
  return refs;
}

function extractCssRefs(siteDir, rel, text) {
  const refs = [];
  for (const match of text.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?/gu)) {
    const target = resolveSiteFile(siteDir, rel, match[1]);
    if (target) refs.push({ to: target, kind: 'css-import' });
  }
  for (const match of text.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gu)) {
    const target = resolveSiteFile(siteDir, rel, match[2]);
    if (target) refs.push({ to: target, kind: 'css-url' });
  }
  return refs;
}

function extractStringLiterals(node) {
  const out = [];
  const visit = (child) => {
    if (!child) return;
    if (ts.isStringLiteralLike(child)) out.push(child.text);
    ts.forEachChild(child, visit);
  };
  visit(node);
  return out;
}

function extractJsRefs(siteDir, rel, text) {
  const refs = [];
  const ast = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const baseUrlDirs = new Map();
  const relDir = dirname(rel);
  const joinDir = (base, sub) => {
    const abs = resolve(siteDir, base === '.' ? '' : base, sub);
    if (abs === siteDir) return '.';
    return insideDir(siteDir, abs) ? toPosix(relative(siteDir, abs)) : null;
  };
  const isImportMetaUrl = (expr) =>
    ts.isPropertyAccessExpression(expr) &&
    expr.name.text === 'url' &&
    ts.isMetaProperty(expr.expression);

  const collectBaseUrls = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isNewExpression(node.initializer) &&
      ts.isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'URL' &&
      node.initializer.arguments?.length === 2 &&
      ts.isStringLiteralLike(node.initializer.arguments[0]) &&
      isImportMetaUrl(node.initializer.arguments[1])
    ) {
      const resolvedDir = joinDir(relDir, node.initializer.arguments[0].text);
      if (resolvedDir) baseUrlDirs.set(node.name.text, resolvedDir);
    }
    ts.forEachChild(node, collectBaseUrls);
  };
  collectBaseUrls(ast);

  const isSw = rel === 'sw.js';
  const swPrecacheLists = new Set(['SHELL', 'BOOT_DATA', 'GUIDED_ROOM', 'SPEAK_ROOM']);

  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      if (ts.isStringLiteralLike(node.moduleSpecifier)) {
        const target = resolveSiteFile(siteDir, rel, node.moduleSpecifier.text);
        if (target) refs.push({ to: target, kind: ts.isImportDeclaration(node) ? 'static-import' : 'static-export' });
      }
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      for (const literal of extractStringLiterals(node.arguments[0])) {
        const target = resolveSiteFile(siteDir, rel, literal);
        if (target) refs.push({ to: target, kind: 'dynamic-import' });
      }
    } else if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'URL' &&
      node.arguments?.length === 2
    ) {
      const firstArg = node.arguments[0];
      const baseArg = node.arguments[1];
      let fromContext = rel;
      let preferSiteRoot = false;
      if (ts.isIdentifier(baseArg) && baseUrlDirs.has(baseArg.text)) {
        const mappedDir = baseUrlDirs.get(baseArg.text);
        fromContext = mappedDir === '.' ? 'index.html' : `${mappedDir}/_`;
      } else if (!isImportMetaUrl(baseArg) && !ts.isPropertyAccessExpression(baseArg)) {
        preferSiteRoot = true;
      }
      if (ts.isStringLiteralLike(firstArg)) {
        const target = resolveSiteFile(siteDir, fromContext, firstArg.text, { preferSiteRoot });
        if (target) refs.push({ to: target, kind: 'url-ref' });
      } else if (ts.isTemplateExpression(firstArg) && firstArg.head.text.endsWith('/')) {
        const dirPrefix = firstArg.head.text;
        const tailExt = firstArg.templateSpans.at(-1)?.literal.text || '';
        const fromDir = dirname(resolve(siteDir, fromContext));
        const dirCandidates = dirPrefix.startsWith('/')
          ? [resolve(siteDir, dirPrefix.slice(1))]
          : preferSiteRoot
            ? [resolve(siteDir, dirPrefix), resolve(fromDir, dirPrefix)]
            : [resolve(fromDir, dirPrefix), resolve(siteDir, dirPrefix)];
        for (const dirAbs of dirCandidates) {
          if (!insideDir(siteDir, dirAbs) || !existsSync(dirAbs) || !statSync(dirAbs).isDirectory()) continue;
          for (const entry of readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
            if (!entry.isFile()) continue;
            if (tailExt && !entry.name.endsWith(tailExt)) continue;
            if (!ASSET_EXT_RE.test(entry.name)) continue;
            refs.push({ to: toPosix(relative(siteDir, join(dirAbs, entry.name))), kind: 'dynamic-asset-dir' });
          }
          break;
        }
      }
    } else if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'Worker' || node.expression.text === 'SharedWorker') &&
      node.arguments?.length >= 1
    ) {
      for (const literal of extractStringLiterals(node.arguments[0])) {
        const target = resolveSiteFile(siteDir, rel, literal, { preferSiteRoot: true });
        if (target) refs.push({ to: target, kind: 'worker' });
      }
    } else if (
      isSw &&
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      swPrecacheLists.has(node.name.text) &&
      node.initializer &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      for (const element of node.initializer.elements) {
        if (ts.isStringLiteralLike(element)) {
          const target = resolveSiteFile(siteDir, rel, element.text, { preferSiteRoot: true });
          if (target) refs.push({ to: target, kind: 'sw-precache' });
        }
      }
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'load' || node.expression.text === 'json' || node.expression.text === 'here') &&
      node.arguments.length >= 1
    ) {
      for (const literal of extractStringLiterals(node.arguments[0])) {
        const target = resolveSiteFile(siteDir, rel, literal);
        if (target) refs.push({ to: target, kind: 'dynamic-load' });
      }
    } else if (ts.isTemplateExpression(node) && rel === 'sky/mount.mjs') {
      // Handle parameterized sky engine & context templates (e.g., `${enginePrefix}sky.js`, `../data/${pool}/sky-context.json`).
      const head = node.head.text;
      const tail = node.templateSpans.map((span) => span.literal.text).join('');
      if (ASSET_EXT_RE.test(tail)) {
        const prefixes = head === '' ? ['', 'star6/', 'star7/'] : ['share_alike', 'proprietary_safe', 'original'];
        for (const sub of prefixes) {
          const candidate = head === '' ? `${sub}${tail}` : `${head}${sub}${tail}`;
          const target = resolveSiteFile(siteDir, rel, candidate);
          if (target) refs.push({ to: target, kind: 'dynamic-load' });
        }
      }
    } else if (ts.isStringLiteralLike(node)) {
      const value = node.text;
      if (LITERAL_PATH_RE.test(value)) {
        const target = resolveSiteFile(siteDir, rel, value, { preferSiteRoot: !value.startsWith('.') });
        if (target && target !== rel) refs.push({ to: target, kind: 'asset-ref' });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return refs;
}

/**
 * Compute the complete runtime dependency graph of a Corridor site directory.
 * Walks HTML entrypoints, CSS urls/@imports, sw.js precache lists, JS/MJS static &
 * dynamic imports, URL/Worker references, and optional esbuild metafiles.
 */
export function computeCorridorDependencyGraph(siteDir = CORRIDOR_SOURCE, { esbuildMetafiles = [] } = {}) {
  assert(typeof siteDir === 'string' && siteDir.trim().length > 0, 'Corridor site directory must be a non-empty path');
  const root = resolve(siteDir);
  assert(existsSync(root) && statSync(root).isDirectory(), `Corridor site directory does not exist: ${root}`);
  const entrypoints = GRAPH_ENTRYPOINTS.filter((entry) => existsSync(resolve(root, entry)) && statSync(resolve(root, entry)).isFile());
  assert(entrypoints.length > 0, `No Corridor entrypoints found in site directory: ${root}`);
  const visited = new Set();
  const referencedSet = new Set(entrypoints);
  const reverseRefsMap = new Map();
  const edgeKeys = new Set();
  const edges = [];
  const queue = [...entrypoints];

  const recordEdge = (from, to, kind) => {
    if (!to || from === to) return;
    referencedSet.add(to);
    if (!reverseRefsMap.has(to)) reverseRefsMap.set(to, new Set());
    reverseRefsMap.get(to).add(from);
    const key = `${from}\0${to}\0${kind}`;
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push({ from, to, kind });
    }
    if (!visited.has(to)) queue.push(to);
  };

  for (const relPath of [...Object.values(STANDALONE_BUNDLES), ...STANDALONE_EXTRA_ROOTS]) {
    const target = resolveSiteFile(root, 'corridor.js', relPath, { preferSiteRoot: true });
    if (target) recordEdge('corridor.js', target, 'standalone-embedded');
  }

  for (const { from, metafile } of esbuildMetafiles) {
    for (const inputPath of Object.keys(metafile?.inputs || {})) {
      const abs = resolve(root, inputPath);
      if (insideDir(root, abs) && existsSync(abs) && statSync(abs).isFile()) {
        const target = toPosix(relative(root, abs));
        if (target !== from) recordEdge(from, target, 'esbuild-metafile');
      }
    }
  }

  while (queue.length > 0) {
    const current = queue.shift();
    if (visited.has(current)) continue;
    visited.add(current);
    const abs = resolve(root, current);
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    const ext = extname(current).toLowerCase();
    let refs = [];
    if (ext === '.html') {
      refs = extractHtmlRefs(root, current, readFileSync(abs, 'utf8'));
    } else if (ext === '.css') {
      refs = extractCssRefs(root, current, readFileSync(abs, 'utf8'));
    } else if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      refs = extractJsRefs(root, current, readFileSync(abs, 'utf8'));
    } else if (ext === '.json' || ext === '.webmanifest') {
      refs = extractJsonRefs(root, current, abs);
    }
    for (const ref of refs) recordEdge(current, ref.to, ref.kind);
  }

  const referencedFiles = [...referencedSet].sort();
  const reverseRefs = Object.fromEntries(
    [...reverseRefsMap.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([target, callers]) => [target, [...callers].sort()]),
  );
  edges.sort((a, b) => (a.from !== b.from ? (a.from < b.from ? -1 : 1) : a.to !== b.to ? (a.to < b.to ? -1 : 1) : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));

  return {
    schemaVersion: 1,
    site: root,
    entrypoints,
    referencedFiles,
    reverseRefs,
    edges,
  };
}

function assertOutsideCheckout(targetPath, label) {
  const fromCheckout = relative(REPO_ROOT, resolve(targetPath));
  assert(
    fromCheckout === '..' || fromCheckout.startsWith('..' + sep) || isAbsolute(fromCheckout),
    `${label} must be outside the checkout`,
  );
}

const MAX_EMBEDDED_SHARD_JSON_BYTES = 1500000;
const MAX_EMBEDDED_CORE_CHUNK_JSON_BYTES = 1200000;

/**
 * Emit individually addressable inert DOM blocks for a v2-sharded offline
 * dictionary (`manifest.json` + split `core/c-*.json.gz` + every `shards/p-*.json.gz`).
 * Each compressed chunk/shard is stored as its own `<script type="application/gzip+base64">`
 * block so standalone `file://` HTML lazily base64-decodes and gunzips only the
 * active passage shard on demand with zero `fetch('file://')` calls.
 */
export function embedSharedDictionaryV2Blocks(shardedDir, { prefix = 'nsrs-dict-v2-' } = {}) {
  const root = resolve(shardedDir);
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const manifestBytes = readFileSync(join(root, 'manifest.json'));
  const manifestSha256 = sha(manifestBytes);
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  assert.equal(manifest?.format, 'nsrs-offline-dictionary/v2-sharded', 'Expected v2-sharded dictionary manifest');
  assert.equal(manifest?.version, 2, 'Expected v2-sharded dictionary manifest version 2');
  assert(
    Number.isSafeInteger(manifest.maxShardJsonBytes) && manifest.maxShardJsonBytes <= MAX_EMBEDDED_SHARD_JSON_BYTES,
    `Manifest maxShardJsonBytes exceeds ${MAX_EMBEDDED_SHARD_JSON_BYTES}`,
  );
  assert(Array.isArray(manifest.core?.chunks) && manifest.core.chunks.length > 0, 'Expected split core chunks');
  assert(Array.isArray(manifest.shards) && manifest.shards.length > 0, 'Expected at least one passage shard');

  const safeRel = (rel) =>
    typeof rel === 'string' &&
    rel.length > 0 &&
    !rel.startsWith('/') &&
    !rel.includes('\\') &&
    !rel.split('/').some((part) => !part || part === '.' || part === '..');

  const blocks = [
    `<script type="application/json" id="${prefix}manifest">${manifestBytes.toString('utf8').replace(/</g, '\\u003c')}</script>`,
  ];
  for (const chunk of manifest.core.chunks) {
    assert(safeRel(chunk?.path), `Invalid core chunk path: ${chunk?.id}`);
    assert(
      Number.isSafeInteger(chunk.jsonBytes) && chunk.jsonBytes > 0 && chunk.jsonBytes <= MAX_EMBEDDED_CORE_CHUNK_JSON_BYTES,
      `Core chunk ${chunk?.id} exceeds ${MAX_EMBEDDED_CORE_CHUNK_JSON_BYTES} uncompressed JSON bytes`,
    );
    const chunkBytes = readFileSync(join(root, chunk.path));
    assert.equal(chunkBytes.length, chunk.gzipBytes, `Core chunk ${chunk.id} byte length mismatch`);
    assert.equal(sha(chunkBytes), chunk.gzipSha256, `Core chunk ${chunk.id} SHA-256 mismatch`);
    blocks.push(`<script type="application/gzip+base64" id="${prefix}core-${chunk.id}">${chunkBytes.toString('base64')}</script>`);
  }
  for (const shard of manifest.shards) {
    assert(safeRel(shard?.path), `Invalid shard path: ${shard?.id}`);
    assert(
      Number.isSafeInteger(shard.jsonBytes) && shard.jsonBytes > 0 && shard.jsonBytes <= MAX_EMBEDDED_SHARD_JSON_BYTES,
      `Shard ${shard?.id} exceeds ${MAX_EMBEDDED_SHARD_JSON_BYTES} uncompressed JSON bytes`,
    );
    const shardBytes = readFileSync(join(root, shard.path));
    assert.equal(shardBytes.length, shard.gzipBytes, `Shard ${shard.id} byte length mismatch`);
    assert.equal(sha(shardBytes), shard.gzipSha256, `Shard ${shard.id} SHA-256 mismatch`);
    blocks.push(`<script type="application/gzip+base64" id="${prefix}shard-${shard.id}">${shardBytes.toString('base64')}</script>`);
  }

  return {
    html: blocks.join('\n'),
    manifestSha256,
    contentHash: manifest.contentHash,
    coreChunkCount: manifest.core.chunks.length,
    shardCount: manifest.shards.length,
    blockCount: blocks.length,
    prefix,
  };
}

/**
 * Build a self-contained single-file `file://` HTML harness embedding a
 * v2-sharded offline dictionary and the canonical loader/preparer modules as
 * Blob module URLs. Never issues `fetch('file://')`.
 */
export function buildStandaloneSharedDictionaryHtml({
  shardedDir,
  engineDir = resolve(CORRIDOR_SOURCE, 'vendor/shared-study-engine'),
  prefix = 'nsrs-dict-v2-',
  title = 'Bunki Standalone Sharded Dictionary',
} = {}) {
  const embedded = embedSharedDictionaryV2Blocks(shardedDir, { prefix });
  const loaderB64 = readFileSync(join(resolve(engineDir), 'client/app/dictionary-loader.mjs')).toString('base64');
  const dictB64 = readFileSync(join(resolve(engineDir), 'client/player/dictionary.mjs')).toString('base64');
  const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${title.replace(/</g, '&lt;')}</title>
</head>
<body>
${embedded.html}
<script type="module">
const fromB64 = (b64) => URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'text/javascript' }));
const loader = await import(fromB64(${JSON.stringify(loaderB64)}));
const dictMod = await import(fromB64(${JSON.stringify(dictB64)}));
const store = loader.createEmbeddedDictionaryStore(document, { prefix: ${JSON.stringify(prefix)} });
window.__NSRS_STANDALONE_DICT_V2__ = Object.freeze({
  manifestSha256: ${JSON.stringify(embedded.manifestSha256)},
  contentHash: ${JSON.stringify(embedded.contentHash)},
  shardCount: ${embedded.shardCount},
  store,
  async open(catalog = []) {
    const loaded = await loader.loadOfflineDictionary({
      build: { dictionaryManifestSha256: ${JSON.stringify(embedded.manifestSha256)} },
      embeddedStore: store,
    });
    return dictMod.prepareOfflineDictionary(loaded, catalog);
  },
});
</script>
</body>
</html>
`;
  return { ...embedded, html };
}

function parseCliArgs(argv) {
  let outArg = null;
  let fragment = false;
  let graphOut = null;
  let siteArg = null;
  let embedSharedDictionaryV2 = false;
  const usage = 'Usage: build-standalone.mjs [external-outfile] [--fragment] [--embed-shared-dictionary-v2] [--graph <out.json>] [--site <dir>]';
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--fragment') {
      fragment = true;
    } else if (arg === '--embed-shared-dictionary-v2') {
      embedSharedDictionaryV2 = true;
    } else if (arg === '--graph') {
      assert(i + 1 < argv.length, usage);
      const val = argv[++i];
      assert(typeof val === 'string' && val.trim().length > 0 && !val.startsWith('--'), usage);
      graphOut = val;
    } else if (arg.startsWith('--graph=')) {
      const val = arg.slice('--graph='.length);
      assert(val.trim().length > 0 && !val.startsWith('--'), usage);
      graphOut = val;
    } else if (arg === '--site') {
      assert(i + 1 < argv.length, usage);
      const val = argv[++i];
      assert(typeof val === 'string' && val.trim().length > 0 && !val.startsWith('--'), usage);
      siteArg = val;
    } else if (arg.startsWith('--site=')) {
      const val = arg.slice('--site='.length);
      assert(val.trim().length > 0 && !val.startsWith('--'), usage);
      siteArg = val;
    } else if (arg.startsWith('--')) {
      assert.fail(usage);
    } else {
      assert(outArg === null && arg.trim().length > 0, usage);
      outArg = arg;
    }
  }
  assert(!(siteArg !== null && (outArg !== null || fragment || graphOut === null)), '--site may only be used with graph-only --graph <out.json>');
  return { outArg, fragment, graphOut, siteArg, embedSharedDictionaryV2 };
}

function canonicalPathKey(targetPath) {
  const abs = resolve(targetPath);
  const parts = [];
  let probe = abs;
  while (!existsSync(probe)) {
    const parent = dirname(probe);
    if (parent === probe) break;
    parts.unshift(basename(probe));
    probe = parent;
  }
  const realBase = existsSync(probe) ? realpathSync(probe) : probe;
  const canonical = parts.length > 0 ? join(realBase, ...parts) : realBase;
  return process.platform === 'darwin' || process.platform === 'win32'
    ? canonical.toLowerCase()
    : canonical;
}

function validateGraphDestination(graphOut, forbiddenPaths = []) {
  if (!graphOut || graphOut === '-') return null;
  const dest = resolve(graphOut);
  assertOutsideCheckout(dest, 'Dependency graph output');
  const destKey = canonicalPathKey(dest);
  for (const forbidden of forbiddenPaths) {
    assert(
      destKey !== canonicalPathKey(forbidden),
      'Dependency graph output must be distinct from standalone HTML and build receipt.',
    );
  }
  assert(!existsSync(dest), 'Dependency graph output already exists; choose a fresh output.');
  return dest;
}

function writeGraphFile(graphOut, graph, forbiddenPaths = []) {
  if (graphOut === '-') {
    process.stdout.write(`${JSON.stringify(graph, null, 2)}\n`);
    return;
  }
  const dest = validateGraphDestination(graphOut, forbiddenPaths);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, `${JSON.stringify(graph, null, 2)}\n`, { flag: 'wx' });
}

async function runCli(argv) {
  const { outArg, fragment, graphOut, siteArg, embedSharedDictionaryV2 } = parseCliArgs(argv);

  // Graph-only mode: compute and emit the complete Corridor dependency graph without building HTML.
  if (graphOut !== null && outArg === null && !fragment) {
    validateGraphDestination(graphOut);
    const graphSite = siteArg !== null ? resolve(siteArg) : process.env.KAIRO_SITE_DIR ? resolveCorridorSite() : CORRIDOR_SOURCE;
    const graph = computeCorridorDependencyGraph(graphSite);
    writeGraphFile(graphOut, graph);
    if (graphOut !== '-') {
      console.log(`${resolve(graphOut)}  (${graph.referencedFiles.length} referenced files, ${graph.edges.length} edges)`);
    }
    return;
  }

  const out = externalPath(outArg || join(resolveCorridorEvidence(), 'corridor-standalone.html'), { fresh: true });
  assertOutsideCheckout(out, 'Standalone output');
  assert(!existsSync(out + '.build.json'), 'Standalone receipt already exists; choose a fresh output.');
  if (graphOut) validateGraphDestination(graphOut, [out, out + '.build.json']);
  const CORRIDOR = resolveCorridorSite();
  const read = (p) => readFileSync(resolve(CORRIDOR, p), 'utf8');

  const assessmentImports = new Map([
    ['./assessment-v2-controller.mjs', 'assessmentV2'],
    ['./assessment-learning.mjs', 'assessmentLearning'],
    ...(existsSync(resolve(CORRIDOR, 'assessment-question-practice.mjs')) ? [
      ['./assessment-question-practice.mjs', 'assessmentQuestionPractice'],
      ['./assessment-question-view.mjs', 'assessmentQuestionView'],
      ['./assessment-question-source.mjs', 'assessmentQuestionSource'],
    ] : []),
    ['./assessment-view.mjs', 'assessmentView'],
    ['./assessment-delivery.mjs', 'assessmentDelivery'],
    ['./assessment-received.mjs', 'assessmentReceived'],
  ]);

  const recordRuntimeBuild = buildSync({
    absWorkingDir: CORRIDOR,
    stdin: {
      contents: [...recordImports, ...assessmentImports, ...deviceStoreImports, ...controllerImports.values()].map(([specifier, name]) =>
        `export * as ${name} from ${JSON.stringify(specifier)};`).join('\n'),
      resolveDir: CORRIDOR,
      sourcefile: 'standalone-record-entry.mjs',
      loader: 'js',
    },
    outfile: 'standalone-record-runtime.mjs',
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['safari17', 'chrome120'],
    charset: 'utf8',
    minify: true,
    legalComments: 'inline',
    metafile: true,
    write: false,
  });
  assert.equal(recordRuntimeBuild.outputFiles.length, 1);
  assert.deepEqual(Object.values(recordRuntimeBuild.metafile.outputs)[0].imports, [], 'Standalone record runtime must have no external imports');
  const recordRuntimeBytes = Buffer.from(recordRuntimeBuild.outputFiles[0].contents);
  const recordRuntimeBase64 = recordRuntimeBytes.toString('base64');

  const inkBuild = buildSync({
    absWorkingDir: CORRIDOR,
    entryPoints: ['corridor-ink.js'],
    outfile: 'standalone-ink.mjs',
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['safari17', 'chrome120'],
    charset: 'utf8',
    minify: true,
    legalComments: 'inline',
    metafile: true,
    write: false,
  });
  assert.equal(inkBuild.outputFiles.length, 1);
  assert.deepEqual(Object.values(inkBuild.metafile.outputs)[0].imports, [], 'Standalone writing engine must have no external imports');
  const inkBytes = Buffer.from(inkBuild.outputFiles[0].contents);
  const inkUrl = 'data:text/javascript;base64,' + inkBytes.toString('base64');

  // 案内つきの稽古 — the guided session travels whole: its module (engine and content inlined), its
  // moments, both stylesheets, the sets its index lists and the sprite sheet. A served build loads
  // these as siblings; a blob: module resolves no sibling, so each gets its own URL at boot.
  const guidedModule = (entry) => {
    const built = buildSync({
      absWorkingDir: CORRIDOR,
      entryPoints: [entry],
      outfile: `standalone-${entry}`,
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: ['safari17', 'chrome120'],
      charset: 'utf8',
      minify: true,
      legalComments: 'inline',
      metafile: true,
      write: false,
    });
    assert.equal(built.outputFiles.length, 1);
    assert.deepEqual(Object.values(built.metafile.outputs)[0].imports, [], `Standalone ${entry} must have no external imports`);
    return { bytes: Buffer.from(built.outputFiles[0].contents), metafile: built.metafile };
  };
  const guidedSessionBuilt = guidedModule('guided-session.mjs');
  const guidedMomentsBuilt = guidedModule('guided-moments.mjs');
  const guidedSessionBytes = guidedSessionBuilt.bytes;
  const guidedMomentsBytes = guidedMomentsBuilt.bytes;

  const GUIDED_SPRITE_REF = "url('guided/samurai-sprites-v2.png')";
  const guidedStyles = { session: read('guided-session.css'), moments: read('guided-moments.css') };
  assert.equal(guidedStyles.moments.split(GUIDED_SPRITE_REF).length - 1, 1, 'Standalone moments sprite reference changed');
  assert(!/url\(/u.test(guidedStyles.session), 'Standalone guided stylesheet gained a sibling reference');
  const guidedSprite = readFileSync(resolve(CORRIDOR, 'guided/samurai-sprites-v2.png'));

  // A data: URI is self-contained (the design pass's washi textures); any other url() names a sibling
  // file the single-file build would not carry.
  const cssSiblingRefs = (css) => [...css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gu)].map((match) => match[2])
    .filter((ref) => !ref.startsWith('data:'));

  // Keep every bundled face and its original style, variable weight and Unicode
  // range. Only the local source address changes: a handoff has no font siblings.
  const fontAssets = new Map();
  const fontStyles = read('fonts.css').replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gu, (_match, _quote, path) => {
    assert(/^fonts\/[a-zA-Z0-9_-]+\.woff2$/u.test(path), 'Standalone fonts must name bundled local WOFF2 bytes');
    if (!fontAssets.has(path)) {
      const bytes = readFileSync(resolve(CORRIDOR, path));
      fontAssets.set(path, {
        bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        dataUrl: 'data:font/woff2;base64,' + bytes.toString('base64'),
      });
    }
    return `url('${fontAssets.get(path).dataUrl}')`;
  });
  assert(fontAssets.size > 0, 'Standalone must carry the bundled fonts');
  assert.deepEqual(cssSiblingRefs(fontStyles), [], 'Standalone fonts must have no sibling references');
  assert.deepEqual(cssSiblingRefs(read('editorial.css')), [], 'Standalone editorial stylesheet gained a sibling reference');
  // print/*.webp plates are served-build only (standalone forbids WebP payloads). Replace those
  // served plate URLs with a transparent CSS image layer so offline file:// documents never attempt
  // blocked local sibling loads in WebKit. A room stylesheet names the same plates one folder up.
  const withoutServedPlates = (css, prefix) => css.replace(
    new RegExp(String.raw`url\(\s*['"]?${prefix}print\/[a-zA-Z0-9_-]+\.webp['"]?\s*\)`, 'gu'),
    'linear-gradient(transparent, transparent)',
  );
  const roomStyles = {};
  for (const room of ['today', 'read', 'learn', 'words', 'me', 'cards', 'motion']) {
    roomStyles[room] = withoutServedPlates(read(`rooms/${room}.css`), String.raw`\.\.\/`);
    assert.deepEqual(cssSiblingRefs(roomStyles[room]), [], `Standalone room stylesheet ${room} gained a sibling reference`);
  }
  const depthStyles = withoutServedPlates(read('depth.css'), '');
  assert.deepEqual(cssSiblingRefs(depthStyles), [], 'Standalone depth stylesheet gained an unhandled sibling reference');
  const shelfArt = readFileSync(resolve(CORRIDOR, 'print/ink-hoku-nami.png'));

  function moduleUrlExpression(dataUrl) {
    const prefix = 'data:text/javascript;base64,';
    assert(dataUrl.startsWith(prefix), 'Standalone modules must contain inline JavaScript bytes');
    return `standaloneModuleUrl(${JSON.stringify(dataUrl.slice(prefix.length))})`;
  }

  // Bundle corridor.js and its real static ESM import graph via esbuild instead of regex-folding
  // a hardcoded seam list. Dynamic imports stay external so runtime hooks keep sharing the single
  // blob record runtime and writing engine, while served-only lazy doors stay uninlined.
  const corridorEntryAbs = resolve(CORRIDOR, 'corridor.js');
  const appBuild = await build({
    absWorkingDir: CORRIDOR,
    entryPoints: ['corridor.js'],
    outfile: 'standalone-corridor.mjs',
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['safari17', 'chrome120'],
    charset: 'utf8',
    minify: false,
    legalComments: 'inline',
    metafile: true,
    write: false,
    plugins: [
      {
        name: 'corridor-standalone-runtime',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /.*/ }, (resolveArgs) => {
            // The kanji page brings the stroke player into this bundle; the writing room's lazy doors open that same one.
            // Lessons need the dictionary's alternate readings even when opened from a single file.
            if (resolveArgs.kind === 'dynamic-import' &&
                resolveArgs.importer === resolve(CORRIDOR, 'modules/study-host.mjs') &&
                resolveArgs.path === '../data/share_alike/other-readings.mjs') return null;
            if (resolveArgs.kind === 'dynamic-import' && !/\/stroke-player\.mjs$/u.test(resolveArgs.path)) {
              return { path: resolveArgs.path, external: true };
            }
            return null;
          });
          pluginBuild.onLoad({ filter: /corridor\.js$/ }, (loadArgs) => {
            if (resolve(loadArgs.path) !== corridorEntryAbs) return null;
            let source = readFileSync(corridorEntryAbs, 'utf8');
            assert(source.includes('window.__KAIRO_SHELF_ART_URL__'), 'Standalone shelf art requires the application asset URL hook');
            for (const [specifier, name] of [...recordImports, ...assessmentImports]) {
              const original = `import('${specifier}')`;
              assert.equal(source.split(original).length - 1, 1, `Standalone runtime import changed: ${specifier}`);
              source = source.replace(original, `import(window.__KAIRO_RECORD_RUNTIME_URL__).then(module => module.${name})`);
            }
            for (const [hook, [specifier, name]] of controllerImports) {
              const original = `import(window.__KAIRO_${hook}_URL__ || '${specifier}')`;
              assert.equal(source.split(original).length - 1, 1, `Standalone controller import changed: ${specifier}`);
              source = source.replace(original, `import(window.__KAIRO_RECORD_RUNTIME_URL__).then(module => module.${name})`);
            }
            assert.equal(source.split("import('./corridor-ink.js')").length - 1, 1, 'Standalone writing import changed');
            source = source.replace("import('./corridor-ink.js')", 'import(window.__KAIRO_INK_URL__)');
            return { contents: source, loader: 'js', resolveDir: CORRIDOR };
          });
          pluginBuild.onLoad({ filter: /device-copy\.mjs$/ }, (loadArgs) => {
            let source = readFileSync(loadArgs.path, 'utf8');
            for (const [specifier, name] of deviceStoreImports) {
              const original = `import('.${specifier}')`;
              assert(source.includes(original), `Standalone device store import changed: ${specifier}`);
              source = source.replaceAll(original, `import(window.__KAIRO_RECORD_RUNTIME_URL__).then(module => module.${name})`);
            }
            assert(!/import\('\./u.test(source), 'Standalone device store gained an import this file does not carry');
            return { contents: source, loader: 'js', resolveDir: dirname(loadArgs.path) };
          });
          // The stroke player paints with the brush this file carries. The AnimCJK outlines stay with the served build, so
          // here no character is approved for them and the approval list is never asked for: every glyph is drawn from KanjiVG.
          pluginBuild.onLoad({ filter: /stroke-player\.mjs$/ }, (loadArgs) => {
            let source = readFileSync(loadArgs.path, 'utf8');
            for (const [original, embedded] of [
              ["import('../corridor-ink.js')", 'import(window.__KAIRO_INK_URL__)'],
              ['export function loadAnimcjkEquivalence(options = {}) {',
                'export function loadAnimcjkEquivalence() {\n  return Promise.resolve(new Set());\n}\nfunction servedAnimcjkEquivalence(options = {}) {'],
            ]) {
              assert.equal(source.split(original).length - 1, 1, `Standalone stroke player changed: ${original}`);
              source = source.replace(original, embedded);
            }
            return { contents: source, loader: 'js', resolveDir: dirname(loadArgs.path) };
          });
        },
      },
    ],
  });
  assert.equal(appBuild.outputFiles.length, 1);
  const appMetaOutput = Object.values(appBuild.metafile.outputs)[0];
  const staticAppExternals = appMetaOutput.imports.filter((imp) => imp.kind !== 'dynamic-import');
  assert.deepEqual(staticAppExternals, [], 'Standalone application must have no unresolved static sibling imports');
  const inlinedAppModules = Object.keys(appBuild.metafile.inputs).sort();
  assert(inlinedAppModules.includes('corridor.js'), 'Standalone application bundle must include corridor.js');
  const readings = 'data/share_alike/other-readings.mjs';
  assert(appMetaOutput.inputs[readings]?.bytesInOutput > 0, 'Standalone lessons must carry alternate readings');
  assert(!appMetaOutput.imports.some(({ path }) => path.endsWith(readings)), 'Standalone lessons must not fetch alternate readings');
  const appScript = appBuild.outputFiles[0].text;
  assert(!/^import\b[^\n]*\bfrom\s*['"]\.{1,2}\//mu.test(appScript), 'Standalone application still imports a sibling module');
  assert(!/<\/script/iu.test(appScript), 'Standalone application contains </script sequence');

  let driftScript = read('drift-layer.js');
  assert.equal(driftScript.split('import("./record-controller.mjs")').length - 1, 1, 'Standalone Drift record import changed');
  driftScript = driftScript.replace(
    'import("./record-controller.mjs")',
    'import(window.__KAIRO_RECORD_RUNTIME_URL__).then(module => module.controller)',
  );

  const bundle = {};
  for (const [key, path] of Object.entries(STANDALONE_BUNDLES)) bundle[key] = JSON.parse(read(path));

  // the article shelf: index + one entry per article file, keyed articles/<slug>
  // (the standalone build embeds what the served build fetches lazily)
  const articlesDir = resolve(CORRIDOR, 'data/articles');
  for (const file of readdirSync(articlesDir).sort()) {
    if (!file.endsWith('.json')) continue;
    // the newspaper archive (archive/ + its index) stays served-build only:
    // embedding the index without its 694 bodies would advertise a stack the
    // single file cannot open, and embedding the bodies would add ~28 MB
    if (file === 'archive-index.json') continue;
    const key = file === 'index.json' ? 'articles/index' : `articles/${file.replace(/\.json$/, '')}`;
    bundle[key] = JSON.parse(read(`data/articles/${file}`));
  }

  // 模試 — the papers travel with the single file (~500 KB against 43 MB): a
  // mock room that could not open in the handoff build would be a door onto
  // nothing, and the sets are exactly the kind of thing a frozen artifact
  // should still be able to sit
  const mockDir = resolve(CORRIDOR, 'data/mock');
  if (existsSync(mockDir)) {
    bundle['mock/index'] = JSON.parse(read('data/mock/index.json'));
    for (const file of readdirSync(resolve(mockDir, 'sets')).sort()) {
      if (!file.endsWith('.json')) continue;
      bundle[`mock/sets/${file.replace(/\.json$/, '')}`] = JSON.parse(read(`data/mock/sets/${file}`));
    }
  }

  // 案内つきの稽古's sets, keyed by path without .json — the room reads them through its host
  const guidedIndex = JSON.parse(read('guided/sets/index.json'));
  bundle['guided/sets/index'] = guidedIndex;
  for (const entry of guidedIndex.sets) {
    const set = JSON.parse(read(entry.path));
    bundle[entry.path.replace(/\.json$/u, '')] = set;
    // a set built from the bank reads its questions from the reviewed form, so the form travels too
    if (set.questions.some((question) => question.bank)) bundle[set.source.formPath.replace(/\.json$/u, '')] = JSON.parse(read(set.source.formPath));
  }

  // Only assets admitted into the public catalog travel with the handoff. The
  // private authoring/review workspaces are never searched or embedded here.
  const assessmentAssets = new Map();
  const publicDigest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  function assessmentPath(raw) {
    const path = raw?.startsWith('data/assessment/') ? raw : `data/assessment/${raw}`;
    assert(
      /^data\/assessment\/[a-zA-Z0-9_./-]+$/u.test(path) &&
        path.split('/').every((part) => part && part !== '.' && part !== '..'),
      'Invalid public assessment path',
    );
    return path;
  }
  function packAssessment(path, mimeType = 'application/json') {
    path = assessmentPath(path);
    if (!assessmentAssets.has(path)) {
      const bytes = readFileSync(resolve(CORRIDOR, path));
      assessmentAssets.set(path, { mimeType, base64: bytes.toString('base64'), bytes: bytes.length, sha256: publicDigest(bytes) });
    }
    return assessmentAssets.get(path);
  }
  packAssessment('catalog.json');
  packAssessment('sources.json');
  const assessmentCatalog = JSON.parse(read('data/assessment/catalog.json'));
  for (const entry of [...assessmentCatalog.entries, ...(assessmentCatalog.archivedEntries || [])]) {
    if (!entry.availability?.ready) continue;
    assert(entry.review?.status === 'ai-reviewed' || isMachineCheckedEntry(entry), 'Only admitted public assessments may be embedded');
    packAssessment(entry.formPath);
    packAssessment(entry.deliveryPath);
    const form = JSON.parse(read(assessmentPath(entry.formPath)));
    const delivery = JSON.parse(read(assessmentPath(entry.deliveryPath)));
    assert.equal(form.sha256, entry.formSha256, 'Public form identity changed');
    assert.equal(delivery.form.sha256, form.sha256, 'Public delivery identity changed');
    for (const asset of delivery.assets) {
      const packed = packAssessment(asset.path, asset.mimeType);
      assert.equal(packed.sha256, asset.bytesSha256, 'Public assessment media changed');
    }
  }
  const assessmentPack = Object.fromEntries([...assessmentAssets].map(([path, asset]) =>
    [path, { mimeType: asset.mimeType, base64: asset.base64 }]));
  const tsfsrs = read('vendor/shared-study-engine/client/vendor/ts-fsrs.mjs').replace(/\/\/# sourceMappingURL=.*$/m, '');
  const EXPORTS = ['fsrs', 'generatorParameters', 'createEmptyCard', 'Rating'];

  // The expanded dictionary stays JSON-inert until search or a full entry asks
  // for it. This keeps the handoff self-contained without allocating the 70k
  // JS object graph at boot; each node is removed by corridor.js after its JSON
  // is parsed, so raw text and live objects are never both retained.
  const dictionaryDir = resolve(CORRIDOR, 'data/share_alike/dict-v2');
  const dictionaryScripts = readdirSync(dictionaryDir)
    .filter((file) => file.endsWith('.json'))
    .sort((a, b) => (a === 'index.json' ? -1 : b === 'index.json' ? 1 : a.localeCompare(b)))
    .map((file) => {
      const id = file.replace(/\.json$/, '');
      const json = read(`data/share_alike/dict-v2/${file}`).replace(/</g, '\\u003c');
      return `<script type="application/json" id="corridor-dictionary-${id}">${json}</script>`;
    })
    .join('\n');

  const embeddedSharedDictionaryV2 = embedSharedDictionaryV2
    ? (() => {
        const blocks = embedSharedDictionaryV2Blocks(resolve(CORRIDOR, 'data/shared-study/dictionary-v2'));
        const loaderB64 = readFileSync(resolve(CORRIDOR, 'vendor/shared-study-engine/client/app/dictionary-loader.mjs')).toString('base64');
        const preparerB64 = readFileSync(resolve(CORRIDOR, 'vendor/shared-study-engine/client/player/dictionary.mjs')).toString('base64');
        const sharedContent = JSON.parse(read('data/shared-study-content.json'));
        const grammarTasks = (sharedContent.grammar || []).map((item) => {
          const [noteGuid, contractId] = JSON.parse(item.taskKey);
          return {
            taskKey: item.taskKey,
            noteGuid,
            contractId,
            module: 'grammar',
            term: item.term,
            form: item.form,
            reading: item.reading || '',
            meaning: item.meaning || '',
          };
        });
        const grammarTasksJson = JSON.stringify(grammarTasks).replace(/</g, '\\u003c');
        return { ...blocks, loaderB64, preparerB64, grammarTasksJson, grammarTaskCount: grammarTasks.length };
      })()
    : null;
  const embeddedSharedDictionaryRuntimeScripts = embeddedSharedDictionaryV2
    ? `<script type="application/octet-stream" id="standalone-shared-dict-loader">${embeddedSharedDictionaryV2.loaderB64}</script>\n<script type="application/octet-stream" id="standalone-shared-dict-preparer">${embeddedSharedDictionaryV2.preparerB64}</script>\n<script type="application/json" id="standalone-shared-dict-grammar-tasks">${embeddedSharedDictionaryV2.grammarTasksJson}</script>`
    : '';
  const embeddedSharedDictionaryBootCode = embeddedSharedDictionaryV2
    ? `// Production lazy v2-sharded dictionary runtime for standalone file:// HTML (zero fetch('file://')).
{
  const dictLoaderNode = document.getElementById('standalone-shared-dict-loader');
  const dictPreparerNode = document.getElementById('standalone-shared-dict-preparer');
  const dictLoaderUrl = standaloneModuleUrl(dictLoaderNode.textContent);
  const dictPreparerUrl = standaloneModuleUrl(dictPreparerNode.textContent);
  dictLoaderNode.remove();
  dictPreparerNode.remove();
  let modulesPromise = null;
  let embeddedGrammarTasks = null;
  const loadModules = () => (modulesPromise ||= Promise.all([import(dictLoaderUrl), import(dictPreparerUrl)]));
  const readEmbeddedGrammarTasks = () => {
    if (embeddedGrammarTasks) return embeddedGrammarTasks;
    const node = document.getElementById('standalone-shared-dict-grammar-tasks');
    embeddedGrammarTasks = node ? JSON.parse(node.textContent || '[]') : [];
    node?.remove();
    return embeddedGrammarTasks;
  };
  const api = Object.freeze({
    manifestSha256: ${JSON.stringify(embeddedSharedDictionaryV2.manifestSha256)},
    contentHash: ${JSON.stringify(embeddedSharedDictionaryV2.contentHash)},
    coreChunkCount: ${embeddedSharedDictionaryV2.coreChunkCount},
    shardCount: ${embeddedSharedDictionaryV2.shardCount},
    grammarTaskCount: ${embeddedSharedDictionaryV2.grammarTaskCount},
    prefix: ${JSON.stringify(embeddedSharedDictionaryV2.prefix)},
    async open(catalog = []) {
      const [loaderMod, dictMod] = await loadModules();
      const store = loaderMod.createEmbeddedDictionaryStore(document, { prefix: ${JSON.stringify(embeddedSharedDictionaryV2.prefix)} });
      const loaded = await loaderMod.loadOfflineDictionary({
        build: { dictionaryManifestSha256: ${JSON.stringify(embeddedSharedDictionaryV2.manifestSha256)} },
        embeddedStore: store,
      });
      const merged = Array.isArray(catalog) ? [...catalog] : [];
      const seenTaskKeys = new Set(merged.map((item) => item?.taskKey).filter(Boolean));
      for (const task of readEmbeddedGrammarTasks()) {
        if (!seenTaskKeys.has(task.taskKey)) {
          merged.push(task);
          seenTaskKeys.add(task.taskKey);
        }
      }
      const dictionary = await dictMod.prepareOfflineDictionary(loaded, merged);
      return { dictionary, store };
    },
  });
  window.__KAIRO_SHARED_DICTIONARY_V2__ = api;
  window.__NSRS_STANDALONE_DICT_V2__ = api;
}`
    : '';

  // the drift layer self-mounts and sleeps until the corridor wakes it; its
  // emitter asserts the file carries no "</script" sequence, so inlining is safe
  const BODY = `<div id="app"></div>
<script>
${read('maintenance/report-client.js')}
</script>
<script>
${read('reference-core.js')}
${read('kanji-structure.js')}
${read('kanji-family.js')}
${read('kanji-course.js')}
${read('reference-ui.js')}
</script>
<script type="application/json" id="corridor-bundle">${JSON.stringify(bundle).replace(/</g, '\\u003c')}</script>
${dictionaryScripts}
${embeddedSharedDictionaryV2 ? embeddedSharedDictionaryV2.html : ''}
<script>
${driftScript}
</script>
<script>
${read('skip-core.js')}
${read('skip-ui.js')}
</script>
<script type="module">
${tsfsrs}
window.__TSFSRS__ = { ${EXPORTS.join(', ')} };
</script>
<script type="application/octet-stream" id="standalone-record-module">${recordRuntimeBase64}</script>
${embeddedSharedDictionaryRuntimeScripts}
<script type="application/json" id="standalone-assessment-assets">${JSON.stringify(assessmentPack).replace(/</g, '\\u003c')}</script>
<script type="application/octet-stream" id="standalone-guided-sprite">${guidedSprite.toString('base64')}</script>
<script type="application/octet-stream" id="standalone-shelf-art">${shelfArt.toString('base64')}</script>
<script type="application/json" id="standalone-guided-styles">${JSON.stringify(guidedStyles).replace(/</g, '\\u003c')}</script>
<script type="module">
// Local module URLs avoid the Chromium full-page boot/reload crashes seen
// with large data URLs. Isolated data-URL imports pass; no general URL-size
// limit is asserted. Each URL lives for this document's module lifetime.
function standaloneModuleUrl(base64) {
  return URL.createObjectURL(new Blob([
    Uint8Array.from(atob(base64), character => character.charCodeAt(0)),
  ], { type: 'text/javascript' }));
}
window.__CORRIDOR_STANDALONE__ = true;
const corridorBundleNode = document.getElementById('corridor-bundle');
window.__CORRIDOR_BUNDLE__ = JSON.parse(corridorBundleNode.textContent);
corridorBundleNode.remove();
// The public forms remain part of the handoff, including archived versions
// referenced by saved work. Leave their JSON inert until assessment is used.
let assessmentPack;
function standaloneAssessmentPack() {
  if (!assessmentPack) {
    const node = document.getElementById('standalone-assessment-assets');
    assessmentPack = new Map(Object.entries(JSON.parse(node.textContent)).map(([path, value]) =>
      [new URL(path, document.baseURI).href, value]));
    node.remove();
  }
  return assessmentPack;
}
const assessmentAddress = input => new URL(typeof input === 'string' || input instanceof URL ? input : input.url, document.baseURI).href;
window.__KAIRO_ASSESSMENT_FETCH__ = async (input, init) => {
  const entry = standaloneAssessmentPack().get(assessmentAddress(input));
  if (!entry || (init?.method || input?.method || 'GET') !== 'GET') return fetch(input, init);
  const bytes = Uint8Array.from(atob(entry.base64), character => character.charCodeAt(0));
  return new Response(bytes, { headers: { 'Content-Type': entry.mimeType } });
};
// CacheStorage does not accept file:// requests. The immutable public pack is
// already durable in this HTML; this document-local cache only saves decoding.
const assessmentCaches = new Map();
window.__KAIRO_ASSESSMENT_CACHE__ = {
  async open(name) {
    if (!assessmentCaches.has(name)) assessmentCaches.set(name, new Map());
    const entries = assessmentCaches.get(name);
    return {
      async match(input) { return entries.get(assessmentAddress(input))?.clone(); },
      async put(input, response) { entries.set(assessmentAddress(input), response.clone()); },
    };
  },
};
// App and Drift share one record module identity, including its classes/state.
const standaloneRecordData = document.getElementById('standalone-record-module');
window.__KAIRO_RECORD_RUNTIME_URL__ = standaloneModuleUrl(standaloneRecordData.textContent);
standaloneRecordData.remove();
window.__KAIRO_INK_URL__ = ${moduleUrlExpression(inkUrl)};
// 案内つきの稽古: one sprite blob, shared by the moments' stylesheet and their preload
const guidedSpriteNode = document.getElementById('standalone-guided-sprite');
const guidedSpriteUrl = URL.createObjectURL(new Blob([
  Uint8Array.from(atob(guidedSpriteNode.textContent), character => character.charCodeAt(0)),
], { type: 'image/png' }));
guidedSpriteNode.remove();
const shelfArtNode = document.getElementById('standalone-shelf-art');
window.__KAIRO_SHELF_ART_URL__ = URL.createObjectURL(new Blob([
  Uint8Array.from(atob(shelfArtNode.textContent), character => character.charCodeAt(0)),
], { type: 'image/png' }));
shelfArtNode.remove();
const guidedStylesNode = document.getElementById('standalone-guided-styles');
const guidedStyles = JSON.parse(guidedStylesNode.textContent);
guidedStylesNode.remove();
const guidedStyleUrl = (css) => URL.createObjectURL(new Blob([css], { type: 'text/css' }));
window.__KAIRO_GUIDED_SESSION_URL__ = ${moduleUrlExpression('data:text/javascript;base64,' + guidedSessionBytes.toString('base64'))};
window.__KAIRO_GUIDED_MOMENTS_URL__ = ${moduleUrlExpression('data:text/javascript;base64,' + guidedMomentsBytes.toString('base64'))};
window.__KAIRO_GUIDED_STYLE_URL__ = guidedStyleUrl(guidedStyles.session);
window.__KAIRO_GUIDED_MOMENTS_STYLE_URL__ = guidedStyleUrl(
  guidedStyles.moments.split(${JSON.stringify(GUIDED_SPRITE_REF)}).join("url('" + guidedSpriteUrl + "')"));
window.__KAIRO_GUIDED_SPRITE_URL__ = guidedSpriteUrl;
${embeddedSharedDictionaryBootCode}
${appScript}
</script>`;

  // Fragment mode: style + body content only, for hosts that supply the document
  // skeleton themselves.
  const fragmentHtml = `<title>回廊 KAIRO</title>
<style>
${fontStyles}
${read('corridor.css')}
${read('reference-ui.css')}
${read('drift-layer.css')}
${read('skip-ui.css')}
${read('register.css')}
${read('maintenance/report-client.css')}
${read('editorial.css')}
${roomStyles.today}
${roomStyles.read}
${roomStyles.learn}
${roomStyles.words}
${roomStyles.me}
${roomStyles.cards}
${roomStyles.motion}
${read('tighten.css')}
${depthStyles}
</style>
${BODY}
`;

  const FAVICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3' fill='%239e2b25'/%3E%3Ctext x='8' y='12' font-size='11' text-anchor='middle' fill='%23fcfbf6' font-family='serif'%3E回%3C/text%3E%3C/svg%3E`;

  const html = `<!doctype html>
<html lang="ja" data-live-depth="1">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light">
<link rel="icon" href="${FAVICON}">
<title>回廊 KAIRO</title>
<style>
${fontStyles}
${read('corridor.css')}
${read('reference-ui.css')}
${read('drift-layer.css')}
${read('skip-ui.css')}
${read('register.css')}
${read('maintenance/report-client.css')}
${read('editorial.css')}
${roomStyles.today}
${roomStyles.read}
${roomStyles.learn}
${roomStyles.words}
${roomStyles.me}
${roomStyles.cards}
${roomStyles.motion}
${read('tighten.css')}
${depthStyles}
</style>
</head>
<body>
${BODY}
</body>
</html>
`;

  const emitted = fragment ? fragmentHtml : html;
  // story pictures are served-build only (storyPictureSource), so a WebP in the single file is dead weight
  assert(!/data:image\/webp|UklGR[A-Za-z0-9+/]{6}XRUJQ/u.test(emitted), 'Standalone must carry no WebP payload');

  const fullGraph = computeCorridorDependencyGraph(CORRIDOR, {
    esbuildMetafiles: [
      { from: 'corridor.js', metafile: appBuild.metafile },
      { from: 'corridor.js', metafile: recordRuntimeBuild.metafile },
      { from: 'corridor-ink.js', metafile: inkBuild.metafile },
      { from: 'guided-session.mjs', metafile: guidedSessionBuilt.metafile },
      { from: 'guided-moments.mjs', metafile: guidedMomentsBuilt.metafile },
    ],
  });
  const dependencyGraph = {
    entrypoints: fullGraph.entrypoints,
    referencedFiles: fullGraph.referencedFiles,
    reverseRefs: fullGraph.reverseRefs,
  };

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, emitted, { flag: 'wx' });
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  writeFileSync(
    out + '.build.json',
    JSON.stringify(
      {
        status: 'passed',
        site: CORRIDOR,
        artifactSha256: JSON.parse(read('build-identity.json')).artifactSha256,
        output: out,
        standaloneSha256: digest(readFileSync(out)),
        inlinedAppModules,
        inlinedControllerModules: [...controllerImports.values()].map(([specifier]) => specifier),
        recordRuntimeSha256: digest(recordRuntimeBytes),
        inlinedRecordModules: [...recordImports.keys()],
        inlinedAssessmentModules: [...assessmentImports.keys()],
        inlinedDeviceStoreModules: [...deviceStoreImports.keys()],
        assessmentAssets: [...assessmentAssets].map(([path, { bytes, sha256 }]) => ({ path, bytes, sha256 })),
        recordModuleTransport: 'blob',
        inlinedModuleTransport: 'blob',
        driftSharesRecordRuntime: true,
        inkModuleSha256: digest(inkBytes),
        builderSha256: digest(readFileSync(THIS_FILE)),
        guidedSessionSha256: digest(guidedSessionBytes),
        guidedMomentsSha256: digest(guidedMomentsBytes),
        fontStyleSha256: digest(read('fonts.css')),
        embeddedFontStyleSha256: digest(fontStyles),
        fontAssets: [...fontAssets].map(([path, { bytes, sha256 }]) => ({ path, bytes, sha256 })),
        motionStyleSha256: digest(read('rooms/motion.css')),
        editorialStyleSha256: digest(read('editorial.css')),
        shelfArtSha256: digest(shelfArt),
        guidedSets: guidedIndex.sets.map((entry) => entry.path),
        ...(embeddedSharedDictionaryV2
          ? {
              embeddedSharedDictionaryV2: {
                manifestSha256: embeddedSharedDictionaryV2.manifestSha256,
                contentHash: embeddedSharedDictionaryV2.contentHash,
                coreChunkCount: embeddedSharedDictionaryV2.coreChunkCount,
                shardCount: embeddedSharedDictionaryV2.shardCount,
                blockCount: embeddedSharedDictionaryV2.blockCount,
                prefix: embeddedSharedDictionaryV2.prefix,
                wiredRuntime: true,
              },
            }
          : {}),
        dependencyGraph,
        compiler: { name: 'esbuild', version },
        selfContainedController: true,
        scope: 'Standalone corpus, shared controllers, durable record and writing engine; no live-provider, native account or whole-audio-library claim.',
      },
      null,
      2,
    ) + '\n',
    { flag: 'wx' },
  );
  if (graphOut) writeGraphFile(graphOut, fullGraph, [out, out + '.build.json']);
  console.log(`${out}  ${(statSync(out).size / 1024 / 1024).toFixed(2)} MB`);
}

if (process.argv[1] && resolve(process.argv[1]) === THIS_FILE) {
  await runCli(process.argv.slice(2));
}
