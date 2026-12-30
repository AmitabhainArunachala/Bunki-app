// The app's source as the walls read it: the files of one version (a commit, or the checkout), and
// each script as a syntax tree. A file that is the same in both versions is read once.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

export const APP = 'prototypes/corridor/';
const NOT_SHIPPED = /(^|\/)(tools|tests?|__tests__)\/|\.test\.|\/verify-|\/standalone\.html$/u;
const SCRIPT = /\.(?:js|mjs|html)$/u;

/** The files the walls look at: the app's scripts, pages and stylesheets, and the packages built into it. */
export const watched = (path) =>
  !NOT_SHIPPED.test(path) &&
  ((path.startsWith(APP) && (SCRIPT.test(path) || path.endsWith('.css'))) ||
    /^packages\/[^/]+\/src\/.*\.ts$/u.test(path));

const git = (args, input) =>
  execFileSync('git', args, {
    input,
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'inherit'],
  });

/** Every watched file of a commit: Map of path to text. */
export function filesAt(commit) {
  const listed = git(['ls-tree', '-r', '-z', '--name-only', commit]).toString('utf8').split('\0');
  const paths = listed.filter(watched);
  const out = git(['cat-file', '--batch'], paths.map((path) => `${commit}:${path}\n`).join(''));
  const files = new Map();
  let at = 0;
  for (const path of paths) {
    const end = out.indexOf(10, at);
    const size = Number(out.subarray(at, end).toString('utf8').split(' ')[2]);
    if (!Number.isInteger(size)) throw new Error(`git could not read ${path} at ${commit}`);
    files.set(path, out.subarray(end + 1, end + 1 + size).toString('utf8'));
    at = end + size + 2;
  }
  return files;
}

/** One file of a commit, or no text where the commit doesn't have it. */
export const fileAt = (commit, path) =>
  git(['ls-tree', '--name-only', commit, '--', path]).length
    ? git(['show', `${commit}:${path}`]).toString('utf8')
    : '';

/** The same for the checkout as it stands: files git knows, and new ones it does not ignore. */
export function filesHere() {
  const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
  const files = new Map();
  for (const path of new Set(listed.toString('utf8').split('\0'))) {
    if (!watched(path)) continue;
    try {
      files.set(path, readFileSync(path, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return files;
}

export const mergeBase = (target) => git(['merge-base', 'HEAD', target]).toString('utf8').trim();

/** A page's own scripts at the places they stand, everything else blank, so line numbers hold. */
function scriptsOf(html) {
  const blank = (text) => text.replace(/[^\n]/gu, ' ');
  let out = '';
  let at = 0;
  for (const found of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/giu)) {
    const start = found.index + found[0].indexOf('>') + 1;
    out += `${blank(html.slice(at, start))}${found[1]}`;
    at = start + found[1].length;
  }
  return out + blank(html.slice(at));
}

const trees = new Map();
export function treeOf(path, text) {
  const key = `${path.endsWith('.html')}\0${text}`;
  if (!trees.has(key)) {
    const source = path.endsWith('.html') ? scriptsOf(text) : text;
    const kind = path.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    trees.set(key, ts.createSourceFile('source', source, ts.ScriptTarget.Latest, true, kind));
  }
  return trees.get(key);
}

export const lineOf = (node) => {
  const source = node.getSourceFile();
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
};

/** The name a function goes by: its own, or that of the variable or property it is put in. */
export function functionName(node) {
  if (!ts.isFunctionLike(node) || !node.body) return null;
  if (node.name) return node.name.getText();
  const { parent } = node;
  if (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent))
    return parent.name.getText();
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken)
    return parent.left.getText();
  return null;
}

/** Walks a tree and hands each node over with the named function it stands directly in. */
export function walkFunctions(tree, visit) {
  const go = (node, owner) => {
    const name = functionName(node);
    const inside = name ? { name, node } : owner;
    visit(node, inside);
    ts.forEachChild(node, (child) => go(child, inside));
  };
  go(tree, undefined);
}

/** Every function of this name in a tree. */
export function functionsNamed(tree, name) {
  const found = [];
  walkFunctions(tree, (node) => {
    if (functionName(node) === name) found.push(node);
  });
  return found;
}
