#!/usr/bin/env node
/**
 * Corridor Module-Graph Cycle Ratchet & AST Zero-Top-Level-TDZ Verifier (PR-6.5).
 *
 * Replaces the obsolete G3 pure-move freeze with three strict static invariants
 * over `prototypes/corridor/corridor.js` and `prototypes/corridor/modules/**`:
 *
 *   1. Sorted-Set Cycle Ratchet (`post ⊆ pre`, NEVER a scalar count):
 *      - Every directed cycle edge `"a -> b"` in the live graph must already be
 *        present in `seams-cycle-ratchet.json` (`cycleEdges`).
 *      - Every elementary directed cycle in the live graph must already be
 *        permitted by the baseline (`cycles` / exact edge-closure). Swapping
 *        one cycle edge for a different cycle edge (even when total count is
 *        unchanged or lower) FAILS with exit 2 and names exact offending edges
 *        and offending elementary cycles.
 *
 *   2. Zero-Import Leaf Enforcement (`zeroImportLeaves`):
 *      - Every pinned leaf module must exist and have ZERO static `import`,
 *        ZERO `export ... from`, and ZERO dynamic `import(...)` expressions.
 *
 *   3. AST Zero-Top-Level-TDZ Check:
 *      - For every module participating in a cycle, no top-level statement that
 *        executes during module evaluation (including IIFEs, class `extends`,
 *        static fields/blocks, computed property names, control-flow blocks,
 *        and default export expressions) may read a value-imported binding from
 *        another cyclic module (respecting lexical shadowing).
 *
 * Usage:
 *   node prototypes/corridor/modules/verify-seams.mjs
 *   node prototypes/corridor/modules/verify-seams.mjs --json
 *   node prototypes/corridor/modules/verify-seams.mjs --write-ratchet --shrink
 *   node prototypes/corridor/modules/verify-seams.mjs --write-ratchet --init
 *   node prototypes/corridor/modules/verify-seams.mjs --corridor <dir> --ratchet <file>
 */
/* global process, console */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

export const RATCHET_SCHEMA = 'bunki.corridor.cycle-ratchet/1';
export const MAX_EXPLICIT_CYCLES = 512;
export const REQUIRED_ZERO_IMPORT_LEAVES = Object.freeze([
  'modules/host.mjs',
  'modules/kanji-parts.mjs',
  'modules/lexical-relations.mjs',
  'modules/save-places.mjs',
  'modules/srs-ui-copy.mjs',
  'modules/voice-lines.mjs',
]);

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CORRIDOR = resolve(HERE, '..');
const DEFAULT_RATCHET = join(HERE, 'seams-cycle-ratchet.json');

const lexCompare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const toPosixRel = (base, target) => relative(base, target).split(sep).join('/');

function parseSourceFile(filePath, sourceText) {
  const kind = filePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, kind);
  if (sf.parseDiagnostics && sf.parseDiagnostics.length > 0) {
    const first = sf.parseDiagnostics[0];
    const msg = ts.flattenDiagnosticMessageText(first.messageText, '\n');
    throw new Error(`Failed to parse ${filePath}: ${msg}`);
  }
  return sf;
}

function walkJsFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  const entries = readdirSync(dir).sort(lexCompare);
  for (const name of entries) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkJsFiles(full, out);
    } else if (/\.(?:mjs|js)$/u.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function resolveRelativeTarget(fromFile, specifier, corridorDir) {
  const base = resolve(dirname(fromFile), specifier);
  const candidates = [base, `${base}.mjs`, `${base}.js`, join(base, 'index.mjs'), join(base, 'index.js')];
  const matched = candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
  return toPosixRel(corridorDir, matched || base);
}

/**
 * Extract all static imports, `export ... from` declarations, and dynamic `import(...)`
 * calls from a parsed TypeScript/JavaScript AST.
 */
function extractModuleImports(sf, filePath, corridorDir) {
  const internalTargets = new Set();
  const allImports = [];
  const valueImportBindings = []; // { localName, targetRel, line }

  const recordEdge = (specifier, kind, node, isTypeOnly) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    if (specifier.startsWith('.')) {
      const targetRel = resolveRelativeTarget(filePath, specifier, corridorDir);
      allImports.push({ kind, specifier, resolved: targetRel, line, isTypeOnly });
      if (!isTypeOnly) internalTargets.add(targetRel);
      return targetRel;
    }
    allImports.push({ kind, specifier, resolved: null, line, isTypeOnly });
    return null;
  };

  const visit = (node) => {
    if (ts.isImportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const isTypeOnly = Boolean(node.importClause?.isTypeOnly);
      const targetRel = recordEdge(node.moduleSpecifier.text, 'static-import', node, isTypeOnly);
      if (targetRel && node.importClause && !isTypeOnly) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        if (node.importClause.name) {
          valueImportBindings.push({ localName: node.importClause.name.text, targetRel, line });
        }
        const named = node.importClause.namedBindings;
        if (named && ts.isNamespaceImport(named)) {
          valueImportBindings.push({ localName: named.name.text, targetRel, line });
        } else if (named && ts.isNamedImports(named)) {
          for (const el of named.elements) {
            if (!el.isTypeOnly) {
              valueImportBindings.push({ localName: el.name.text, targetRel, line });
            }
          }
        }
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const isTypeOnly = Boolean(node.isTypeOnly);
      recordEdge(node.moduleSpecifier.text, 're-export', node, isTypeOnly);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      if (node.arguments.length >= 1 && ts.isStringLiteralLike(node.arguments[0])) {
        recordEdge(node.arguments[0].text, 'dynamic-import', node, false);
      } else {
        allImports.push({
          kind: 'dynamic-import-non-literal',
          specifier: node.getText(sf).slice(0, 120),
          resolved: null,
          line,
          isTypeOnly: false,
        });
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return {
    internalTargets: [...internalTargets].sort(lexCompare),
    allImports,
    valueImportBindings,
  };
}

/**
 * Compute all non-trivial Strongly Connected Components (Tarjan's algorithm):
 * any SCC with >= 2 vertices OR a single vertex with a self-loop.
 */
function computeCyclicSccs(nodes, adj) {
  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const cyclicSccs = [];

  function strongconnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongconnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const comp = [];
      for (;;) {
        const w = stack.pop();
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      comp.sort(lexCompare);
      if (comp.length > 1 || (adj.get(v) || []).includes(v)) {
        cyclicSccs.push(comp);
      }
    }
  }

  for (const node of nodes) {
    if (!indices.has(node)) strongconnect(node);
  }
  cyclicSccs.sort((a, b) => lexCompare(a[0], b[0]));
  return cyclicSccs;
}

export function formatCanonicalCycle(nodeSequence) {
  if (!nodeSequence.length) return '';
  let minIdx = 0;
  for (let i = 1; i < nodeSequence.length; i += 1) {
    if (lexCompare(nodeSequence[i], nodeSequence[minIdx]) < 0) minIdx = i;
  }
  const rotated = [...nodeSequence.slice(minIdx), ...nodeSequence.slice(0, minIdx), nodeSequence[minIdx]];
  return rotated.join(' -> ');
}

function shortestWitnessCycleForEdge(uIdx, vIdx, comp, g) {
  if (uIdx === vIdx) return formatCanonicalCycle([comp[uIdx]]);
  const prev = new Array(comp.length).fill(-1);
  const seen = new Array(comp.length).fill(false);
  const queue = [vIdx];
  seen[vIdx] = true;
  let head = 0;
  let found = false;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === uIdx) {
      found = true;
      break;
    }
    for (const nxt of g[cur]) {
      if (!seen[nxt]) {
        seen[nxt] = true;
        prev[nxt] = cur;
        queue.push(nxt);
      }
    }
  }
  if (!found) return null;
  const seq = [];
  for (let x = uIdx; x !== -1; x = prev[x]) seq.push(x);
  seq.reverse(); // [vIdx, ..., uIdx] -> closed by edge uIdx -> vIdx
  return formatCanonicalCycle(seq.map((idx) => comp[idx]));
}

/**
 * Enumerate elementary cycles of cyclic SCCs:
 * - Always computes exact `elementaryCycleCount` and exact `elementaryCyclesSha256`
 *   over the deterministic canonical stream of elementary cycles.
 * - When `elementaryCycleCount <= MAX_EXPLICIT_CYCLES`, stores ALL canonical
 *   sorted elementary cycles (`mode: 'exact'`).
 * - When `elementaryCycleCount > MAX_EXPLICIT_CYCLES`, stores the canonical sorted
 *   shortest witness cycle covering every cycle edge (`mode: 'edge-closure-with-witnesses'`).
 */
function summarizeElementaryCycles(cyclicSccs, adj) {
  const exactCycles = [];
  const witnessCycles = new Set();
  const streamHash = createHash('sha256');
  let totalCount = 0;
  let exceededExplicitCap = false;

  for (const comp of cyclicSccs) {
    const compSet = new Set(comp);
    const idxByName = new Map(comp.map((name, idx) => [name, idx]));
    const g = comp.map((u) => (adj.get(u) || []).filter((v) => compSet.has(v)).map((v) => idxByName.get(v)));

    for (let u = 0; u < comp.length; u += 1) {
      for (const v of g[u]) {
        const witness = shortestWitnessCycleForEdge(u, v, comp, g);
        if (witness) witnessCycles.add(witness);
      }
    }

    for (let s = 0; s < comp.length; s += 1) {
      const pathStack = [];
      const visited = new Array(comp.length).fill(false);

      const dfs = (v) => {
        visited[v] = true;
        pathStack.push(v);
        for (const w of g[v]) {
          if (w < s) continue;
          if (w === s) {
            totalCount += 1;
            const formatted = `${pathStack.map((i) => comp[i]).join(' -> ')} -> ${comp[s]}`;
            streamHash.update(`${formatted}\n`);
            if (!exceededExplicitCap) {
              if (exactCycles.length < MAX_EXPLICIT_CYCLES) {
                exactCycles.push(formatted);
              } else {
                exceededExplicitCap = true;
                exactCycles.length = 0;
              }
            }
          } else if (!visited[w]) {
            dfs(w);
          }
        }
        pathStack.pop();
        visited[v] = false;
      };

      dfs(s);
    }
  }

  if (!exceededExplicitCap) {
    exactCycles.sort(lexCompare);
    return {
      elementaryCyclesMode: 'exact',
      elementaryCycleCount: totalCount,
      elementaryCyclesSha256: streamHash.digest('hex'),
      cycles: exactCycles,
    };
  }
  return {
    elementaryCyclesMode: 'edge-closure-with-witnesses',
    elementaryCycleCount: totalCount,
    elementaryCyclesSha256: streamHash.digest('hex'),
    cycles: [...witnessCycles].sort(lexCompare),
  };
}

/**
 * Find concrete offending canonical elementary cycles in `post` that use at least
 * one edge in `offendingEdgeSet` (or are missing from `allowedExactCycles`).
 */
function findOffendingElementaryCycles(cyclicSccs, adj, offendingEdgeSet, allowedExactCycles, limit = 64) {
  const offending = new Set();

  for (const comp of cyclicSccs) {
    const compSet = new Set(comp);
    const idxByName = new Map(comp.map((name, idx) => [name, idx]));
    const g = comp.map((u) => (adj.get(u) || []).filter((v) => compSet.has(v)).map((v) => idxByName.get(v)));

    // 1. Always emit the shortest canonical elementary witness cycle for every offending edge
    for (let u = 0; u < comp.length; u += 1) {
      for (const v of g[u]) {
        const edgeStr = `${comp[u]} -> ${comp[v]}`;
        if (offendingEdgeSet.has(edgeStr)) {
          const witness = shortestWitnessCycleForEdge(u, v, comp, g);
          if (witness) offending.add(witness);
        }
      }
    }

    // 2. If baseline listed exact cycles, also scan elementary cycles directly
    if (allowedExactCycles && offending.size < limit) {
      for (let s = 0; s < comp.length && offending.size < limit; s += 1) {
        const pathStack = [];
        const visited = new Array(comp.length).fill(false);

        const dfs = (v) => {
          if (offending.size >= limit) return;
          visited[v] = true;
          pathStack.push(v);
          for (const w of g[v]) {
            if (offending.size >= limit) break;
            if (w < s) continue;
            if (w === s) {
              const formatted = `${pathStack.map((i) => comp[i]).join(' -> ')} -> ${comp[s]}`;
              if (!allowedExactCycles.has(formatted)) offending.add(formatted);
            } else if (!visited[w]) {
              dfs(w);
            }
          }
          pathStack.pop();
          visited[v] = false;
        };

        dfs(s);
      }
    }
  }

  return [...offending].sort(lexCompare);
}

// ============================================================================
// AST Zero-Top-Level-TDZ Check for Cyclic Modules
// ============================================================================

function unwrapParens(expr) {
  let current = expr;
  while (current && ts.isParenthesizedExpression(current)) {
    current = current.expression;
  }
  return current;
}

function collectBindingNames(nameNode, out) {
  if (!nameNode) return;
  if (ts.isIdentifier(nameNode)) {
    out.add(nameNode.text);
    return;
  }
  if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
    for (const el of nameNode.elements) {
      if (ts.isOmittedExpression(el)) continue;
      collectBindingNames(el.name, out);
    }
  }
}

function collectBlockDeclarations(statements, out) {
  for (const st of statements) {
    if (ts.isVariableStatement(st)) {
      for (const decl of st.declarationList.declarations) {
        collectBindingNames(decl.name, out);
      }
    } else if (ts.isFunctionDeclaration(st) && st.name) {
      out.add(st.name.text);
    } else if (ts.isClassDeclaration(st) && st.name) {
      out.add(st.name.text);
    }
  }
}

function isIdentifierReference(node) {
  if (!ts.isIdentifier(node)) return false;
  const p = node.parent;
  if (!p) return false;
  if (ts.isPropertyAccessExpression(p) && p.name === node) return false;
  if (ts.isPropertyAssignment(p) && p.name === node) return false;
  if (ts.isMethodDeclaration(p) && p.name === node) return false;
  if (ts.isGetAccessorDeclaration(p) && p.name === node) return false;
  if (ts.isSetAccessorDeclaration(p) && p.name === node) return false;
  if (ts.isPropertyDeclaration(p) && p.name === node) return false;
  if (ts.isBindingElement(p) && (p.propertyName === node || p.name === node)) return false;
  if (ts.isLabeledStatement(p) && p.label === node) return false;
  if ((ts.isBreakStatement(p) || ts.isContinueStatement(p)) && p.label === node) return false;
  if (ts.isImportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p)) return false;
  if (ts.isExportSpecifier(p)) return false;
  if (ts.isVariableDeclaration(p) && p.name === node) return false;
  if (ts.isParameter(p) && p.name === node) return false;
  if (ts.isFunctionDeclaration(p) && p.name === node) return false;
  if (ts.isFunctionExpression(p) && p.name === node) return false;
  if (ts.isClassDeclaration(p) && p.name === node) return false;
  if (ts.isClassExpression(p) && p.name === node) return false;
  if (ts.isCatchClause(p)) return false;
  if (ts.isMetaProperty(p)) return false;
  return true;
}

/**
 * Resolve an immediately-invoked function callee, including:
 *   (() => ...)()
 *   (function() {})()
 *   (() => ...).call(...) / .apply(...)
 */
function extractImmediateFunctionCallee(callOrNewExpr) {
  const callee = unwrapParens(callOrNewExpr.expression);
  if (!callee) return null;
  if (ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)) {
    return { fn: callee, extraArgNode: null };
  }
  if (
    ts.isCallExpression(callOrNewExpr) &&
    ts.isPropertyAccessExpression(callee) &&
    (callee.name.text === 'call' || callee.name.text === 'apply')
  ) {
    const inner = unwrapParens(callee.expression);
    if (ts.isArrowFunction(inner) || ts.isFunctionExpression(inner)) {
      return { fn: inner, extraArgNode: null };
    }
  }
  return null;
}

export function checkTopLevelTdzForFile(sf, relPath, valueImportBindings, cyclicNodeSet) {
  const cyclicImports = new Map();
  for (const binding of valueImportBindings) {
    if (cyclicNodeSet.has(binding.targetRel)) {
      cyclicImports.set(binding.localName, binding.targetRel);
    }
  }
  if (cyclicImports.size === 0) return [];

  const violations = [];

  function walkBindingPatternExtras(nameNode, shadowed) {
    if (!nameNode) return;
    if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
      for (const el of nameNode.elements) {
        if (ts.isOmittedExpression(el)) continue;
        if (el.propertyName && ts.isComputedPropertyName(el.propertyName)) {
          walk(el.propertyName.expression, shadowed);
        }
        walkBindingPatternExtras(el.name, shadowed);
        if (el.initializer) walk(el.initializer, shadowed);
      }
    }
  }

  function walkImmediateFunction(fn, shadowed) {
    const fnShadow = new Set(shadowed);
    if (ts.isFunctionExpression(fn) && fn.name) {
      fnShadow.add(fn.name.text);
    }
    for (const param of fn.parameters) {
      walkBindingPatternExtras(param.name, fnShadow);
      if (param.initializer) walk(param.initializer, fnShadow);
      collectBindingNames(param.name, fnShadow);
    }
    if (ts.isBlock(fn.body)) {
      walkBlock(fn.body, fnShadow);
    } else {
      walk(fn.body, fnShadow);
    }
  }

  function walkBlock(blockNode, outerShadow) {
    const blockShadow = new Set(outerShadow);
    collectBlockDeclarations(blockNode.statements, blockShadow);
    for (const st of blockNode.statements) {
      walk(st, blockShadow);
    }
  }

  function walk(node, shadowed) {
    if (!node) return;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isFunctionDeclaration(node)) return;
    if (ts.isFunctionExpression(node) || ts.isArrowFunction(node)) return;
    if (ts.isTypeNode(node)) return;

    if (
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node) ||
      ts.isConstructorDeclaration(node)
    ) {
      if (node.name && ts.isComputedPropertyName(node.name)) {
        walk(node.name.expression, shadowed);
      }
      return;
    }

    if (ts.isPropertyAssignment(node)) {
      if (ts.isComputedPropertyName(node.name)) {
        walk(node.name.expression, shadowed);
      }
      walk(node.initializer, shadowed);
      return;
    }

    if (ts.isShorthandPropertyAssignment(node)) {
      walk(node.name, shadowed);
      if (node.objectAssignmentInitializer) walk(node.objectAssignmentInitializer, shadowed);
      return;
    }

    if (ts.isVariableDeclaration(node)) {
      walkBindingPatternExtras(node.name, shadowed);
      if (node.initializer) walk(node.initializer, shadowed);
      return;
    }

    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      if (node.heritageClauses) {
        for (const hc of node.heritageClauses) {
          if (hc.token === ts.SyntaxKind.ExtendsKeyword) {
            for (const typeExpr of hc.types) {
              walk(typeExpr.expression, shadowed);
            }
          }
        }
      }
      const classShadow = new Set(shadowed);
      if (node.name) classShadow.add(node.name.text);
      for (const member of node.members) {
        if (member.name && ts.isComputedPropertyName(member.name)) {
          walk(member.name.expression, classShadow);
        }
        const isStatic = Boolean(member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword));
        if (ts.isClassStaticBlockDeclaration(member)) {
          walkBlock(member.body, classShadow);
        } else if (isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
          walk(member.initializer, classShadow);
        }
      }
      return;
    }

    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const iife = extractImmediateFunctionCallee(node);
      if (iife) {
        for (const arg of node.arguments || []) walk(arg, shadowed);
        walkImmediateFunction(iife.fn, shadowed);
        return;
      }
    }

    if (ts.isTaggedTemplateExpression(node)) {
      const tag = unwrapParens(node.tag);
      if (ts.isArrowFunction(tag) || ts.isFunctionExpression(tag)) {
        walk(node.template, shadowed);
        walkImmediateFunction(tag, shadowed);
        return;
      }
    }

    if (ts.isBlock(node)) {
      walkBlock(node, shadowed);
      return;
    }

    if (ts.isForStatement(node)) {
      const loopShadow = new Set(shadowed);
      if (node.initializer && ts.isVariableDeclarationList(node.initializer)) {
        for (const decl of node.initializer.declarations) collectBindingNames(decl.name, loopShadow);
      }
      if (node.initializer) walk(node.initializer, loopShadow);
      if (node.condition) walk(node.condition, loopShadow);
      if (node.incrementor) walk(node.incrementor, loopShadow);
      walk(node.statement, loopShadow);
      return;
    }

    if (ts.isForInStatement(node) || ts.isForOfStatement(node)) {
      const loopShadow = new Set(shadowed);
      if (ts.isVariableDeclarationList(node.initializer)) {
        for (const decl of node.initializer.declarations) collectBindingNames(decl.name, loopShadow);
      }
      walk(node.expression, shadowed);
      walk(node.initializer, loopShadow);
      walk(node.statement, loopShadow);
      return;
    }

    if (ts.isCatchClause(node)) {
      const catchShadow = new Set(shadowed);
      if (node.variableDeclaration) {
        walkBindingPatternExtras(node.variableDeclaration.name, catchShadow);
        collectBindingNames(node.variableDeclaration.name, catchShadow);
      }
      walkBlock(node.block, catchShadow);
      return;
    }

    if (ts.isSwitchStatement(node)) {
      walk(node.expression, shadowed);
      const switchShadow = new Set(shadowed);
      for (const clause of node.caseBlock.clauses) {
        collectBlockDeclarations(clause.statements, switchShadow);
      }
      for (const clause of node.caseBlock.clauses) {
        if (ts.isCaseClause(clause)) walk(clause.expression, switchShadow);
        for (const st of clause.statements) walk(st, switchShadow);
      }
      return;
    }

    if (ts.isIdentifier(node)) {
      if (isIdentifierReference(node) && cyclicImports.has(node.text) && !shadowed.has(node.text)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        violations.push({
          file: relPath,
          line,
          identifier: node.text,
          source: cyclicImports.get(node.text),
        });
      }
      return;
    }

    ts.forEachChild(node, (child) => walk(child, shadowed));
  }

  for (const st of sf.statements) {
    walk(st, new Set());
  }

  return violations;
}

// ============================================================================
// Graph Analysis & Ratchet Enforcement
// ============================================================================

export function analyzeCorridorGraph(corridorDir = DEFAULT_CORRIDOR) {
  const absCorridor = resolve(corridorDir);
  const corridorEntry = join(absCorridor, 'corridor.js');
  const modulesDir = join(absCorridor, 'modules');
  const rawFiles = [
    ...(existsSync(corridorEntry) ? [corridorEntry] : []),
    ...walkJsFiles(modulesDir),
  ].filter((absPath) => toPosixRel(absCorridor, absPath) !== 'modules/verify-seams.mjs');

  const filesByRel = new Map();
  for (const absPath of rawFiles) {
    filesByRel.set(toPosixRel(absCorridor, absPath), absPath);
  }
  const nodes = [...filesByRel.keys()].sort(lexCompare);
  const nodeSet = new Set(nodes);

  const parsed = new Map();
  const adj = new Map();
  const allImportsByFile = new Map();
  const valueBindingsByFile = new Map();

  for (const rel of nodes) {
    const absPath = filesByRel.get(rel);
    const sourceText = readFileSync(absPath, 'utf8');
    const sf = parseSourceFile(absPath, sourceText);
    const info = extractModuleImports(sf, absPath, absCorridor);
    parsed.set(rel, sf);
    adj.set(
      rel,
      info.internalTargets.filter((target) => nodeSet.has(target)).sort(lexCompare),
    );
    allImportsByFile.set(rel, info.allImports);
    valueBindingsByFile.set(rel, info.valueImportBindings);
  }

  const cyclicSccs = computeCyclicSccs(nodes, adj);
  const cycleNodeSet = new Set();
  const cycleEdgeSet = new Set();

  for (const comp of cyclicSccs) {
    const compSet = new Set(comp);
    for (const u of comp) {
      cycleNodeSet.add(u);
      for (const v of adj.get(u) || []) {
        if (compSet.has(v)) cycleEdgeSet.add(`${u} -> ${v}`);
      }
    }
  }

  const cycleNodes = [...cycleNodeSet].sort(lexCompare);
  const cycleEdges = [...cycleEdgeSet].sort(lexCompare);
  const cycleSummary = summarizeElementaryCycles(cyclicSccs, adj);

  const discoveredZeroImportLeaves = nodes
    .filter((rel) => rel.startsWith('modules/') && (allImportsByFile.get(rel) || []).length === 0)
    .sort(lexCompare);

  const tdzViolations = [];
  for (const rel of cycleNodes) {
    const hits = checkTopLevelTdzForFile(
      parsed.get(rel),
      rel,
      valueBindingsByFile.get(rel) || [],
      cycleNodeSet,
    );
    tdzViolations.push(...hits);
  }

  return {
    corridorDir: absCorridor,
    scannedFiles: nodes,
    adj,
    allImportsByFile,
    cyclicSccs,
    cycleNodes,
    cycleEdges,
    cycles: cycleSummary.cycles,
    elementaryCyclesMode: cycleSummary.elementaryCyclesMode,
    elementaryCycleCount: cycleSummary.elementaryCycleCount,
    elementaryCyclesSha256: cycleSummary.elementaryCyclesSha256,
    discoveredZeroImportLeaves,
    tdzViolations,
  };
}

export function buildRatchetDocument(analysis, pinnedLeaves = null) {
  const zeroImportLeaves = [...new Set(pinnedLeaves || analysis.discoveredZeroImportLeaves)].sort(lexCompare);
  return {
    schema: RATCHET_SCHEMA,
    corridor: 'prototypes/corridor',
    cycleNodes: analysis.cycleNodes,
    cycleEdges: analysis.cycleEdges,
    elementaryCyclesMode: analysis.elementaryCyclesMode,
    elementaryCycleCount: analysis.elementaryCycleCount,
    elementaryCyclesSha256: analysis.elementaryCyclesSha256,
    cycles: analysis.cycles,
    zeroImportLeaves,
  };
}

export function verifyAgainstRatchet(analysis, ratchet) {
  if (!ratchet || ratchet.schema !== RATCHET_SCHEMA) {
    throw new Error(`Invalid cycle ratchet schema: expected ${RATCHET_SCHEMA}`);
  }
  if (!Array.isArray(ratchet.cycleEdges) || !Array.isArray(ratchet.cycles) || !Array.isArray(ratchet.zeroImportLeaves)) {
    throw new Error('Cycle ratchet missing required sorted arrays (cycleEdges, cycles, zeroImportLeaves)');
  }

  const preCycleEdgeSet = new Set(ratchet.cycleEdges);
  const postCycleEdgeSet = new Set(analysis.cycleEdges);

  const offendingCycleEdges = analysis.cycleEdges.filter((edge) => !preCycleEdgeSet.has(edge));
  const retiredCycleEdges = ratchet.cycleEdges.filter((edge) => !postCycleEdgeSet.has(edge));

  const offendingEdgeSet = new Set(offendingCycleEdges);
  const allowedExactCycles = ratchet.elementaryCyclesMode === 'exact' ? new Set(ratchet.cycles) : null;

  let offendingCycles = [];
  if (allowedExactCycles && analysis.elementaryCyclesMode === 'exact') {
    offendingCycles = analysis.cycles.filter((cycle) => !allowedExactCycles.has(cycle));
  } else if (offendingEdgeSet.size > 0 || allowedExactCycles) {
    offendingCycles = findOffendingElementaryCycles(
      analysis.cyclicSccs,
      analysis.adj,
      offendingEdgeSet,
      allowedExactCycles,
    );
  }

  const scannedSet = new Set(analysis.scannedFiles);
  const leafViolations = [];
  for (const leaf of ratchet.zeroImportLeaves) {
    if (!scannedSet.has(leaf)) {
      leafViolations.push({ leaf, reason: 'missing', imports: [] });
      continue;
    }
    const imports = analysis.allImportsByFile.get(leaf) || [];
    if (imports.length > 0) {
      leafViolations.push({
        leaf,
        reason: 'has-imports',
        imports: imports.map((imp) => `${imp.kind} ${imp.specifier} (line ${imp.line})`),
      });
    }
  }

  const ok =
    offendingCycleEdges.length === 0 &&
    offendingCycles.length === 0 &&
    leafViolations.length === 0 &&
    analysis.tdzViolations.length === 0;

  return {
    ok,
    schema: RATCHET_SCHEMA,
    scannedFileCount: analysis.scannedFiles.length,
    baseline: {
      cycleNodeCount: (ratchet.cycleNodes || []).length,
      cycleEdgeCount: ratchet.cycleEdges.length,
      elementaryCycleCount: ratchet.elementaryCycleCount,
      elementaryCyclesMode: ratchet.elementaryCyclesMode,
      zeroImportLeafCount: ratchet.zeroImportLeaves.length,
    },
    current: {
      cycleNodeCount: analysis.cycleNodes.length,
      cycleEdgeCount: analysis.cycleEdges.length,
      elementaryCycleCount: analysis.elementaryCycleCount,
      elementaryCyclesMode: analysis.elementaryCyclesMode,
      elementaryCyclesSha256: analysis.elementaryCyclesSha256,
      cycleWitnessCount: analysis.cycles.length,
    },
    offendingCycleEdges,
    retiredCycleEdges,
    offendingCycles,
    leafViolations,
    tdzViolations: analysis.tdzViolations,
  };
}

function parseCliArgs(argv) {
  const opts = {
    corridor: DEFAULT_CORRIDOR,
    ratchet: DEFAULT_RATCHET,
    writeRatchet: false,
    init: false,
    shrink: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--write-ratchet') opts.writeRatchet = true;
    else if (arg === '--init') opts.init = true;
    else if (arg === '--shrink') opts.shrink = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--corridor' && argv[i + 1]) opts.corridor = resolve(argv[++i]);
    else if (arg === '--ratchet' && argv[i + 1]) opts.ratchet = resolve(argv[++i]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function formatFailureReport(result) {
  const lines = ['verify-seams: FAIL'];
  if (result.offendingCycleEdges.length > 0) {
    lines.push(`  NEW CYCLE EDGES (${result.offendingCycleEdges.length}, violates post ⊆ pre):`);
    for (const edge of result.offendingCycleEdges) lines.push(`    + ${edge}`);
  }
  if (result.offendingCycles.length > 0) {
    lines.push(`  NEW ELEMENTARY CYCLES (${result.offendingCycles.length}, violates post ⊆ pre):`);
    for (const cyc of result.offendingCycles) lines.push(`    + ${cyc}`);
  }
  if (result.leafViolations.length > 0) {
    lines.push(`  ZERO-IMPORT LEAF VIOLATIONS (${result.leafViolations.length}):`);
    for (const v of result.leafViolations) {
      if (v.reason === 'missing') lines.push(`    - ${v.leaf}: missing file`);
      else lines.push(`    - ${v.leaf}: forbidden imports [${v.imports.join('; ')}]`);
    }
  }
  if (result.tdzViolations.length > 0) {
    lines.push(`  TOP-LEVEL CYCLIC TDZ VIOLATIONS (${result.tdzViolations.length}):`);
    for (const v of result.tdzViolations) {
      lines.push(`    - ${v.file}:${v.line} reads cyclic binding '${v.identifier}' from ${v.source}`);
    }
  }
  return lines.join('\n');
}

export function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);
  const analysis = analyzeCorridorGraph(opts.corridor);

  if (opts.shrink && opts.init) {
    console.error('verify-seams: FAIL --shrink and --init are mutually exclusive');
    return 2;
  }

  if (opts.writeRatchet || opts.shrink) {
    if (analysis.tdzViolations.length > 0) {
      const msg = formatFailureReport({
        offendingCycleEdges: [],
        offendingCycles: [],
        leafViolations: [],
        tdzViolations: analysis.tdzViolations,
      });
      if (opts.json) console.log(JSON.stringify({ ok: false, action: 'write-ratchet', tdzViolations: analysis.tdzViolations }, null, 2));
      else console.error(msg);
      return 2;
    }

    if (opts.init) {
      const requiredPresent = REQUIRED_ZERO_IMPORT_LEAVES.filter((leaf) => analysis.scannedFiles.includes(leaf));
      const badRequired = requiredPresent.filter((leaf) => (analysis.allImportsByFile.get(leaf) || []).length > 0);
      if (badRequired.length > 0) {
        console.error(`verify-seams: FAIL --init refused; required zero-import leaves have imports: ${badRequired.join(', ')}`);
        return 2;
      }
      const doc = buildRatchetDocument(analysis, analysis.discoveredZeroImportLeaves);
      writeFileSync(opts.ratchet, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
      if (opts.json) console.log(JSON.stringify({ ok: true, action: 'init', ratchet: opts.ratchet, doc }, null, 2));
      else {
        console.log(
          `verify-seams: INIT · ${doc.cycleEdges.length} cycle edges (${doc.cycleNodes.length} nodes, ${doc.elementaryCycleCount} elementary cycles, ${doc.cycles.length} ${doc.elementaryCyclesMode === 'exact' ? 'exact' : 'witness'} cycles) · ${doc.zeroImportLeaves.length} zero-import leaves → ${opts.ratchet}`,
        );
      }
      return 0;
    }

    if (!existsSync(opts.ratchet)) {
      console.error(`verify-seams: FAIL ratchet file not found (${opts.ratchet}); pass --init to create one`);
      return 2;
    }
    const existing = JSON.parse(readFileSync(opts.ratchet, 'utf8'));
    const check = verifyAgainstRatchet(analysis, existing);
    if (!check.ok) {
      if (opts.json) console.log(JSON.stringify({ ...check, action: 'shrink-refused' }, null, 2));
      else console.error(`verify-seams: REFUSED to widen ratchet\n${formatFailureReport(check)}`);
      return 2;
    }
    const nextLeaves = [...new Set([...existing.zeroImportLeaves, ...analysis.discoveredZeroImportLeaves])].sort(lexCompare);
    const shrunk = buildRatchetDocument(analysis, nextLeaves);
    writeFileSync(opts.ratchet, `${JSON.stringify(shrunk, null, 2)}\n`, 'utf8');
    if (opts.json) console.log(JSON.stringify({ ...check, action: 'shrink', ratchet: opts.ratchet, doc: shrunk }, null, 2));
    else {
      console.log(
        `verify-seams: SHRUNK · cycleEdges ${existing.cycleEdges.length} → ${shrunk.cycleEdges.length} (retired ${check.retiredCycleEdges.length}) · elementaryCycles ${existing.elementaryCycleCount} → ${shrunk.elementaryCycleCount} · leaves ${shrunk.zeroImportLeaves.length}`,
      );
    }
    return 0;
  }

  if (!existsSync(opts.ratchet)) {
    console.error(`verify-seams: FAIL missing ratchet baseline ${opts.ratchet}`);
    return 2;
  }
  const ratchet = JSON.parse(readFileSync(opts.ratchet, 'utf8'));
  const result = verifyAgainstRatchet(analysis, ratchet);
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (!result.ok) {
    console.error(formatFailureReport(result));
  } else {
    console.log(
      `verify-seams: PASS · ${result.scannedFileCount} files · cycleEdges ${result.current.cycleEdgeCount}/${result.baseline.cycleEdgeCount} (retired ${result.retiredCycleEdges.length}) · elementaryCycles ${result.current.elementaryCycleCount} · zeroImportLeaves ${result.baseline.zeroImportLeafCount} · tdz 0`,
    );
  }
  return result.ok ? 0 : 2;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  process.exit(runCli(process.argv.slice(2)));
}
