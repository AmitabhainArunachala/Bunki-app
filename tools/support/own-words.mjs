/** The sentences the program can put on a screen, and which of them only talk about the app or about how a text was
 * made. Program text only: learning data has checks of its own. */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';

// Tools, other people's code, learning data and the word lists hold no screen text of the app.
const SKIPPED_FOLDERS =
  /^(?:tools|vendor|data|audio|fonts|contracts|word-entries|word-art|print|poster|sky\/kyoto)(?:\/|$)|node_modules/u;
const SKIPPED_FILES =
  /\.test\.m?js$|\.node\.m?js$|\.min\.js$|(?:^|\/)verify-|-core\.mjs$|^sw\.js$/u;

export function programFiles(root) {
  const found = [];
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      const name = relative(root, path);
      if (SKIPPED_FOLDERS.test(name)) continue;
      if (entry.isDirectory()) walk(path);
      else if (/\.(?:m?js|html)$/u.test(name) && !SKIPPED_FILES.test(name)) found.push(name);
    }
  };
  walk(root);
  return found.sort();
}

/** One wording for the same line: a value put in is "…", any number is "#", spaces are single. */
export const plainLine = (text) =>
  text
    .replace(/[0-9]+(?:[.,][0-9]+)*/gu, '#')
    .replace(/\s+/gu, ' ')
    .trim();

/** A program file taken apart, once: every check here reads the same files one after the other. */
const trees = new Map();
function treeOf(name, source) {
  const kept = trees.get(name);
  if (kept?.text === source) return kept;
  const tree = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  trees.set(name, tree);
  return tree;
}

/** Every text of one program file, with its line. Joined pieces ('a ' + 'b') are one text. */
export function textsOf(source, name = 'file.mjs') {
  if (name.endsWith('.html')) return textsOfPage(source);
  const tree = treeOf(name, source);
  const texts = [];
  const valueOf = (node) => {
    if (ts.isParenthesizedExpression(node)) return valueOf(node.expression);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node))
      return node.head.text + node.templateSpans.map((span) => `…${span.literal.text}`).join('');
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const [left, right] = [valueOf(node.left), valueOf(node.right)];
      return left === null && right === null ? null : `${left ?? '…'}${right ?? '…'}`;
    }
    return null;
  };
  function visitValues(node) {
    if (ts.isParenthesizedExpression(node)) visitValues(node.expression);
    else if (ts.isTemplateExpression(node))
      node.templateSpans.forEach((span) => visit(span.expression));
    else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      // A joined literal is one text, but a call such as label + ' ' + tx(ja, en) has its own texts.
      for (const child of [node.left, node.right]) {
        if (valueOf(child) === null) visit(child);
        else visitValues(child);
      }
    }
  }
  function visit(node) {
    const text = valueOf(node);
    if (text !== null) {
      const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
      texts.push({ line: line + 1, text });
      visitValues(node);
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return texts;
}

/** The texts of a page: what stands between its tags and in the attributes a reader meets, then its own scripts. */
function textsOfPage(page) {
  const lineAt = (index) => page.slice(0, index).split('\n').length;
  const found = [];
  const markup = page.replace(
    /<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/giu,
    (whole, tag, inner, index) => {
      if (tag.toLowerCase() === 'script' && !/^\s*[{[]/u.test(inner))
        for (const { line, text } of textsOf(inner))
          found.push({ line: lineAt(index) + line - 1, text });
      return whole.replace(/[^\n]/gu, ' ');
    },
  );
  const shown = /\b(?:title|alt|aria-label|placeholder|content)="([^"]*)"|>([^<]+)</gu;
  for (const { 0: whole, 1: attribute, 2: between, index } of markup.matchAll(shown)) {
    const text = attribute ?? between;
    if (text.trim()) found.push({ line: lineAt(index + whole.indexOf(text)), text });
  }
  return found;
}

const MADE = 'written|made|drawn|translated|authored|created|generated|checked|reviewed|verified';
const MADE_OR_CHECKED = [
  // "by AI", "by another AI", "by a separate model", "by two other models"; a model builder is a person
  new RegExp(
    `\\b(?:${MADE})\\b[^.!?]{0,40}\\bby (?:(?:an?|another|other|two|separate|different|second|the) )*(?:AI\\b|(?:AI |language )?models?(?=\\s*(?:[.,;:)!?]|$)|\\s(?:and|before|after|when)\\b))`,
    'iu',
  ),
  /\bAI[- ](?:written|made|authored|drafted|generated|reviewed|checked|translated)\b/iu,
  /\bAI review\b/iu,
  /\bauthored drafts?\b/iu,
  /\b(?:no|not)\b[^.!?]{0,40}\b(?:checked|reviewed|read)\b[^.!?]{0,20}\b(?:teacher|native speaker|person)\b/iu,
  /\bno (?:teacher|native speaker|person)\b[^.!?]{0,20}\b(?:checked|reviewed|read)\b/iu,
  /\beditorial(?:ly)? review/iu,
  /\b(?:question|audio)(?: and audio)? review in progress\b/iu,
  // done, or as a label: AIが書きました, AIが書き、…, AIで生成, AI翻訳済み. What AI does in general (AIが書く小説) is a subject.
  /AI(?:が|で|による|の)?[^。」]{0,12}(?:作成|書[いか])/u,
  /AI(?:が|で|による|の)?[^。」]{0,12}(?:校閲|審査|生成|確認|翻訳|確かめ|書き)(?:しました|した|ました|済み|され|です|[、。・）)]|$)/u,
  /(?:教師|専門家|ネイティブ|(?<!\p{Script=Han})人)の(?:確認|校閲)/u,
  /校閲(?:の記録|されて|は|中)/u,
  /日本語編集の検証/u,
];

/** Texts that name how something was made and are right where they stand. Each has its reason; none is added without one. */
export const MAY_STAY = [
  {
    file: 'assessment-cloze.mjs',
    text: 'KAIRO original practice · AI authored',
    why: 'stored with a card and part of its number; shownAttribution leaves the second half out',
  },
  {
    file: 'kanji-course.js',
    text: 'Requires exact source revalidation and qualified editorial review.',
    why: 'a note in the course record, on no screen',
  },
];

/** Decided on 16 October 2026 and again on 26 December: no line in the learner's app says that a text was made or
 * checked by AI, or that nobody has checked it. Where a text comes from is a credit and stays. */
export const saysHowItWasMade = (text) => {
  const line = plainLine(text);
  const sentence = /\s/u.test(line) || /[ぁ-んァ-ヶ一-龠]/u.test(line);
  return sentence && MADE_OR_CHECKED.some((pattern) => pattern.test(line));
};

/** The lines of a build folder or of the source that say so, without the ones that may stay. */
export function linesAboutMaking(root) {
  return programFiles(root).flatMap((file) =>
    textsOf(readFileSync(join(root, file), 'utf8'), file)
      .filter(({ text }) => saysHowItWasMade(text))
      .map(({ line, text }) => ({ file, line, text: plainLine(text) }))
      .filter(
        (row) => !MAY_STAY.some((may) => may.file === row.file && plainLine(may.text) === row.text),
      ),
  );
}

/** The fields a credit is stored in. */
const CREDIT = /^(?:attribution|sourceLabel)$/u;
const DOOR = /^(?:shownAttribution|learnerSourceLabel)$/u;

/** Every place of a program file that takes a stored credit without the door that leaves the making out: a read
 * (x.attribution, x['attribution'], source.label), a value taken apart ({ attribution }), and the bare name of the field. `text` is the
 * expression it stands in, so that a place keeps its name when the lines move. */
export function creditsPastTheDoor(source, name = 'file.mjs') {
  const tree = treeOf(name, source);
  const found = [];
  const takes = (node) =>
    (ts.isPropertyAccessExpression(node) &&
      (CREDIT.test(node.name.text) ||
        (node.name.text === 'label' && /(?:^|\.)source$/iu.test(node.expression.getText(tree))))) ||
    (ts.isStringLiteralLike(node) && CREDIT.test(node.text)) ||
    (ts.isBindingElement(node) && CREDIT.test((node.propertyName ?? node.name).getText(tree))) ||
    (ts.isShorthandPropertyAssignment(node) && CREDIT.test(node.name.text));
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      DOOR.test(node.expression.text)
    )
      return;
    if (ts.isFunctionDeclaration(node) && DOOR.test(node.name?.text ?? '')) return;
    if (takes(node)) {
      let around = node.parent;
      while (ts.isPropertyAccessExpression(around) || ts.isParenthesizedExpression(around))
        around = around.parent;
      const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
      const text = around.getText(tree).replace(/\s+/gu, ' ');
      found.push({ line: line + 1, text: text.length > 90 ? `${text.slice(0, 90)}…` : text });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  const seen = new Set();
  return found.filter(
    ({ line, text }) => !seen.has(`${line} ${text}`) && seen.add(`${line} ${text}`),
  );
}

/** Where a stored credit is taken without the door, and why nothing of it reaches the page there. One entry a place. */
export const KEPT_AS_STORED = {
  'assessment-view.mjs': {
    why: 'another field of the same name: whether help can be tied to a question',
    places: ["independence?.attribution === 'unknown'"],
  },
  'corridor.js': {
    why: 'kept with a question, a source or an example, or compared with what was kept; shown later through the door',
    places: [
      'attribution: index.source.attribution',
      'p.attribution || p.sourceLabel',
      'context.attribution !== article.source.attribution',
      '[sourceKind, personal ? entry.id : entry.receiptSha256, article.body.text, article.body.co…',
      'attribution: article.source.attribution',
      'attribution: source.attribution',
      "context.attribution !== (p.attribution || p.sourceLabel || '')",
      'p.attribution || p.sourceLabel',
      'context.attribution !== article.source.attribution',
      'p.attribution || learnerSourceLabel(p)',
      'credit.attribution}|${',
      'attribution: src.attribution',
    ],
  },
  'guided-session-content.mjs': {
    why: 'the check that a question and the dictionary name their source',
    places: ['text(raw.dictionary.attribution)', 'text(q.source.label)'],
  },
  'kanji-course.js': {
    why: 'the course record itself',
    places: [
      '"attribution": "Tanaka Corpus / Tatoeba Project（EDRDG examples.utf）"',
      '"attribution": "Tanaka Corpus / Tatoeba Project（EDRDG examples.utf）"',
      '"attribution": "Tanaka Corpus / Tatoeba Project（EDRDG examples.utf）"',
    ],
  },
  'kanji-family.js': {
    why: 'the check that an example carries its source',
    places: ["['url', 'licence', 'attribution']"],
  },
  'modules/article-source.mjs': {
    why: 'part of an article’s identity',
    places: ['[p.source,p.pool,p.licence,p.attribution,p.url]'],
  },
  'modules/day-articles.mjs': {
    why: 'the check that an article names its source',
    places: ['dayText(row.attribution)'],
  },
  'modules/rooms/films/index.mjs': {
    why: 'kept with a film’s sentence and compared when the card leads back; shown later through the door',
    places: ['attribution: article.source.attribution'],
  },
  'modules/example-evidence.mjs': {
    why: 'the check that an example names its source',
    places: ['typeof source?.attribution', 'source.attribution.trim()'],
  },
  'modules/example-library.mjs': {
    why: 'handed on to learnerSourceLabel and to creditSources',
    places: ['sourceLabel:article.sourceLabel', 'attribution:src.attribution'],
  },
  'modules/further-english.mjs': {
    why: 'part of an edition’s identity',
    places: ['[id,row[0],row[2],source.name,source.licence,source.attribution,source.url]'],
  },
  'modules/kanji-sheet.mjs': {
    why: 'one official list, whose credit has no such words; this file may not import the door',
    places: ["firstIji.attribution || ''"],
  },
  'modules/lexical-relations.mjs': {
    why: 'the same official list, handed on',
    places: [
      'doc.attribution || src.attribution',
      'attribution: meta.attribution',
      'attribution: meta.attribution',
      'attribution: meta.attribution',
      'attribution: officialIjiDokun.attribution',
      'attribution: sIji.attribution',
    ],
  },
  'modules/shelf-evidence.mjs': {
    why: 'the check that a row names its source, and part of its identity',
    places: [
      'text(row.attribution)',
      "[p.id, p.file, p.pool, p.source, p.licence, p.attribution, p.url || '', p.title, p.text, p…",
    ],
  },
  'modules/word-examples.mjs': {
    why: 'part of an article’s identity',
    places: [
      '[article.id,article.file,article.title,article.pool, article.source,article.attribution,ar…',
    ],
  },
  'modules/word-sheet.mjs': {
    why: 'one official list, whose credit has no such words; this file may not import the door',
    places: ["officialIji.attribution || '文化庁「異字同訓」の漢字の使い分け例'"],
  },
  'modules/worlds.mjs': {
    why: 'the author’s name in a credit from Aozora, and the key a source is found by',
    places: [
      "p?.attribution || ''",
      'if (source.attribution) { const key = `attr:${source.url || source.attribution}`; if (pare…',
      'source.url || source.attribution',
    ],
  },
  'sentence-practice.mjs': {
    why: 'kept with a practice, or compared with what was kept',
    places: [
      'attribution: context.attribution',
      "entry.context.attribution !== (p.attribution || p.sourceLabel || '')",
      'p.attribution || p.sourceLabel',
      'p.attribution || p.sourceLabel',
    ],
  },
  'source-inbox.mjs': {
    why: 'the learner’s own text: the record of where it came from',
    places: [
      'attribution: SOURCE.attribution',
      "{ id: 'learner-file', name: 'Personal file', attribution }",
      "{ sourceId: 'learner-file', sourceVersion: file.sha256, sourceUrl: null, attribution, lice…",
      'attribution: observation.attribution',
    ],
  },
  'teacher-context.mjs': {
    why: 'the record of a question: part of its number',
    places: [
      "[ 'version', 'id', 'sourceKind', 'sourceId', 'sourceDigest', 'unit', 'start', 'end', 'inde…",
      "boundedText(raw.attribution, 'attribution', 1000)",
    ],
  },
};
