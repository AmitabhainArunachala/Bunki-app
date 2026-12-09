#!/usr/bin/env node
/**
 * Corridor Module-Graph Cycle Ratchet & AST Zero-Top-Level-TDZ Verifier (PR-6.5).
 *
 * Enforces three strict static invariants over `prototypes/corridor/corridor.js`
 * and `prototypes/corridor/modules/**`:
 *
 *   1. Sorted-Set Cycle Ratchet (`post ⊆ pre`, NEVER a scalar count):
 *      - Resolves relative ESM specifiers with real URL semantics (stripping `?query`
 *        and `#hash`, decoding percent-escapes) and fails closed on unresolved internal
 *        relative imports.
 *      - Computes SCCs and `post.cycleEdges` in O(V + E) FIRST; rejects any new cycle
 *        edge immediately with shortest witness cycles without exponential blowup.
 *      - Validates baseline schema strictly (sorted/unique edges, complete witness
 *        coverage, required zero-import leaves, valid SHA-256 digest); `--init` fails
 *        closed (`EEXIST`) if a ratchet file already exists; optional `--base-ratchet`
 *        enforces monotonic shrinkage (`post ⊆ base`).
 *
 *   2. Zero-Import Leaf Enforcement (`zeroImportLeaves`):
 *      - Every pinned leaf module must exist and have ZERO static `import`,
 *        ZERO `export ... from`, and ZERO dynamic `import(...)` expressions.
 *
 *   3. AST Zero-Top-Level-TDZ Check:
 *      - For every module participating in a cycle, no top-level evaluation path may
 *        read a value-imported binding from another cyclic module (respecting lexical
 *        shadowing): direct initializers, expression/control-flow statements, computed
 *        property names, class `extends` & static fields/blocks, default exports,
 *        direct/comma-expression IIFEs, statically resolvable local synchronous function
 *        calls (excluding uniterated generator bodies), and immediately constructed
 *        local/anonymous class instance fields & constructors.
 *
 * Usage:
 *   node prototypes/corridor/modules/verify-seams.mjs
 *   node prototypes/corridor/modules/verify-seams.mjs --json
 *   node prototypes/corridor/modules/verify-seams.mjs --write-ratchet --shrink
 *   node prototypes/corridor/modules/verify-seams.mjs --write-ratchet --init
 *   node prototypes/corridor/modules/verify-seams.mjs --base-ratchet <base.json>
 *   node prototypes/corridor/modules/verify-seams.mjs --corridor <dir> --ratchet <file>
 */
/* global process, console, URL */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

export const RATCHET_SCHEMA = 'bunki.corridor.cycle-ratchet/1';
export const MAX_EXPLICIT_CYCLES = 512;
export const MAX_ENUMERATION_STEPS = 2_000_000;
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
const SHA256_HEX_RE = /^[0-9a-f]{64}$/u;

const lexCompare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const toPosixRel = (base, target) => relative(base, target).split(sep).join('/');

function isInsideDir(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}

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

/**
 * Resolve a relative ESM specifier using real URL semantics:
 *   - resolves relative to `pathToFileURL(fromFile)`
 *   - strips `?search` and `#hash`
 *   - decodes percent-encoded path characters via `fileURLToPath`
 *   - reports whether the target lies inside the scanned corridor scope (`corridor.js` or `modules/**`)
 *     and whether it exists as a regular file on disk.
 */
function resolveEsmRelativeTarget(fromFile, specifier, corridorDir) {
  const baseUrl = pathToFileURL(resolve(fromFile));
  const resolvedUrl = new URL(specifier, baseUrl);
  resolvedUrl.search = '';
  resolvedUrl.hash = '';
  const absBase = fileURLToPath(resolvedUrl);

  const candidates = [
    absBase,
    `${absBase}.mjs`,
    `${absBase}.js`,
    join(absBase, 'index.mjs'),
    join(absBase, 'index.js'),
  ];
  const matched = candidates.find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
  const finalAbs = matched || absBase;
  const rel = toPosixRel(corridorDir, finalAbs);
  const modulesDir = join(corridorDir, 'modules');
  const corridorEntry = join(corridorDir, 'corridor.js');
  const inScannedScope =
    finalAbs === corridorEntry ||
    isInsideDir(modulesDir, finalAbs) ||
    rel === 'corridor.js' ||
    rel.startsWith('modules/');
  const inCorridor = isInsideDir(corridorDir, finalAbs);
  return {
    targetRel: rel,
    exists: Boolean(matched),
    inCorridor,
    inScannedScope,
  };
}

/**
 * Extract all static imports, `export ... from` declarations, and dynamic `import(...)`
 * calls from a parsed TypeScript/JavaScript AST.
 */
function extractModuleImports(sf, filePath, relPath, corridorDir) {
  const internalTargets = new Set();
  const allImports = [];
  const unresolvedImports = [];
  const valueImportBindings = []; // { localName, targetRel, line }

  const recordEdge = (specifier, kind, node, isTypeOnly) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    if (specifier.startsWith('.')) {
      let resolved;
      try {
        resolved = resolveEsmRelativeTarget(filePath, specifier, corridorDir);
      } catch (err) {
        unresolvedImports.push({
          file: relPath,
          line,
          kind,
          specifier,
          reason: `invalid ESM URL (${err.message})`,
        });
        allImports.push({ kind, specifier, resolved: null, line, isTypeOnly });
        return null;
      }
      allImports.push({ kind, specifier, resolved: resolved.targetRel, line, isTypeOnly });
      if (!resolved.exists && resolved.inCorridor && !isTypeOnly) {
        // Generated compiled cores (modules/{reading,feed,assessment,learning,record}-core.mjs) exist only after build-corridor-site.mjs
        const isGeneratedBuildCore =
          /^modules\/(?:reading|feed|assessment|learning|record)-core\.mjs$/u.test(
            resolved.targetRel,
          );
        if (!isGeneratedBuildCore) {
          unresolvedImports.push({
            file: relPath,
            line,
            kind,
            specifier,
            resolved: resolved.targetRel,
            reason: 'target file does not exist',
          });
        }
      }
      if (!isTypeOnly && resolved.exists) {
        internalTargets.add(resolved.targetRel);
      }
      return resolved.targetRel;
    }
    allImports.push({ kind, specifier, resolved: null, line, isTypeOnly });
    return null;
  };

  const visit = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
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
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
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
    unresolvedImports,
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
  const rotated = [
    ...nodeSequence.slice(minIdx),
    ...nodeSequence.slice(0, minIdx),
    nodeSequence[minIdx],
  ];
  return rotated.join(' -> ');
}

function cycleEdgesOfFormattedCycle(cycleStr) {
  const parts = String(cycleStr || '').split(' -> ');
  if (parts.length < 2 || parts[0] !== parts[parts.length - 1]) return [];
  const edges = [];
  for (let i = 0; i < parts.length - 1; i += 1) {
    edges.push(`${parts[i]} -> ${parts[i + 1]}`);
  }
  return edges;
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
  seq.reverse();
  return formatCanonicalCycle(seq.map((idx) => comp[idx]));
}

/**
 * Polynomial O(E * (V + E)) witness computation: shortest canonical elementary
 * witness cycle covering every cycle edge in the cyclic SCCs.
 */
function computeShortestWitnessCycles(cyclicSccs, adj) {
  const witnessCycles = new Set();
  for (const comp of cyclicSccs) {
    const compSet = new Set(comp);
    const idxByName = new Map(comp.map((name, idx) => [name, idx]));
    const g = comp.map((u) =>
      (adj.get(u) || []).filter((v) => compSet.has(v)).map((v) => idxByName.get(v)),
    );
    for (let u = 0; u < comp.length; u += 1) {
      for (const v of g[u]) {
        const witness = shortestWitnessCycleForEdge(u, v, comp, g);
        if (witness) witnessCycles.add(witness);
      }
    }
  }
  return [...witnessCycles].sort(lexCompare);
}

/**
 * Bounded elementary-cycle enumeration.
 * - If `exactOnly` is true, aborts as soon as `totalCount > MAX_EXPLICIT_CYCLES`
 *   (so verification of large graphs stays strictly O(V + E) / sub-millisecond!).
 * - When `exactOnly` is false (e.g. `--write-ratchet`), bounds total DFS steps by
 *   `MAX_ENUMERATION_STEPS` so an adversarial dense SCC can NEVER hang the process;
 *   if the step budget is exceeded, falls back deterministically to the witness-set
 *   digest (`elementaryCyclesMode: 'edge-closure-with-witnesses'`).
 */
function summarizeElementaryCycles(cyclicSccs, adj, { exactOnly = false } = {}) {
  const witnessCycles = computeShortestWitnessCycles(cyclicSccs, adj);
  const exactCycles = [];
  const streamHash = createHash('sha256');
  let totalCount = 0;
  let exceededExplicitCap = false;
  let exceededStepCap = false;
  let steps = 0;

  for (const comp of cyclicSccs) {
    if (exceededStepCap || (exactOnly && exceededExplicitCap)) break;
    const compSet = new Set(comp);
    const idxByName = new Map(comp.map((name, idx) => [name, idx]));
    const g = comp.map((u) =>
      (adj.get(u) || []).filter((v) => compSet.has(v)).map((v) => idxByName.get(v)),
    );

    for (let s = 0; s < comp.length; s += 1) {
      if (exceededStepCap || (exactOnly && exceededExplicitCap)) break;
      const pathStack = [];
      const visited = new Array(comp.length).fill(false);

      const dfs = (v) => {
        if (exceededStepCap || (exactOnly && exceededExplicitCap)) return;
        steps += 1;
        if (steps > MAX_ENUMERATION_STEPS) {
          exceededStepCap = true;
          return;
        }
        visited[v] = true;
        pathStack.push(v);
        for (const w of g[v]) {
          if (exceededStepCap || (exactOnly && exceededExplicitCap)) break;
          if (w < s) continue;
          if (w === s) {
            totalCount += 1;
            const formatted = `${pathStack.map((i) => comp[i]).join(' -> ')} -> ${comp[s]}`;
            if (!exactOnly) streamHash.update(`${formatted}\n`);
            if (!exceededExplicitCap) {
              if (exactCycles.length < MAX_EXPLICIT_CYCLES) {
                exactCycles.push(formatted);
              } else {
                exceededExplicitCap = true;
                exactCycles.length = 0;
                if (exactOnly) break;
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

  if (!exceededExplicitCap && !exceededStepCap) {
    exactCycles.sort(lexCompare);
    const exactHash = createHash('sha256');
    for (const cyc of exactCycles) exactHash.update(`${cyc}\n`);
    return {
      elementaryCyclesMode: 'exact',
      elementaryCycleCount: totalCount,
      elementaryCyclesSha256: exactHash.digest('hex'),
      cycles: exactCycles,
    };
  }

  const digest =
    exceededStepCap || exactOnly
      ? createHash('sha256').update(witnessCycles.join('\n')).digest('hex')
      : streamHash.digest('hex');

  return {
    elementaryCyclesMode: 'edge-closure-with-witnesses',
    elementaryCycleCount: exceededStepCap || exactOnly ? witnessCycles.length : totalCount,
    elementaryCyclesSha256: digest,
    cycles: witnessCycles,
    countIsExact: !exceededStepCap && !exactOnly,
  };
}

/**
 * Find concrete offending canonical elementary cycles in `post` that use at least
 * one edge in `offendingEdgeSet` (in polynomial time!) or are absent from an
 * exact baseline cycle list.
 */
function findOffendingElementaryCycles(
  cyclicSccs,
  adj,
  offendingEdgeSet,
  allowedExactCycles,
  limit = 64,
) {
  const offending = new Set();

  for (const comp of cyclicSccs) {
    const compSet = new Set(comp);
    const idxByName = new Map(comp.map((name, idx) => [name, idx]));
    const g = comp.map((u) =>
      (adj.get(u) || []).filter((v) => compSet.has(v)).map((v) => idxByName.get(v)),
    );

    for (let u = 0; u < comp.length; u += 1) {
      for (const v of g[u]) {
        const edgeStr = `${comp[u]} -> ${comp[v]}`;
        if (offendingEdgeSet.has(edgeStr)) {
          const witness = shortestWitnessCycleForEdge(u, v, comp, g);
          if (witness) offending.add(witness);
        }
      }
    }

    if (allowedExactCycles && offending.size < limit) {
      let steps = 0;
      for (
        let s = 0;
        s < comp.length && offending.size < limit && steps < MAX_ENUMERATION_STEPS;
        s += 1
      ) {
        const pathStack = [];
        const visited = new Array(comp.length).fill(false);

        const dfs = (v) => {
          if (offending.size >= limit || steps >= MAX_ENUMERATION_STEPS) return;
          steps += 1;
          visited[v] = true;
          pathStack.push(v);
          for (const w of g[v]) {
            if (offending.size >= limit || steps >= MAX_ENUMERATION_STEPS) break;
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
// AST Zero-Top-Level-TDZ Check for Cyclic Modules (with Local Call & Class Following)
// ============================================================================

/**
 * Unwrap parentheses and comma/sequence expressions (`(0, fn)` → `fn`), collecting
 * any discarded left-hand subexpressions so they are also walked for side-effect reads.
 */
function unwrapCalleeWithSideEffects(expr) {
  const sideEffects = [];
  let current = expr;
  for (;;) {
    if (!current) break;
    if (ts.isParenthesizedExpression(current)) {
      current = current.expression;
      continue;
    }
    if (ts.isBinaryExpression(current) && current.operatorToken.kind === ts.SyntaxKind.CommaToken) {
      sideEffects.push(current.left);
      current = current.right;
      continue;
    }
    break;
  }
  return { callee: current, sideEffects };
}

function isGeneratorFunction(node) {
  return Boolean(node && node.asteriskToken);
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
 * Collect top-level statically resolvable local functions and classes so top-level
 * calls (`f()`) and instantiations (`new C()`) are followed accurately.
 */
function collectModuleLocalDefinitions(sf) {
  const localFunctions = new Map(); // name -> FunctionDeclaration | FunctionExpression | ArrowFunction
  const localClasses = new Map(); // name -> ClassDeclaration | ClassExpression

  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.name) {
      localFunctions.set(st.name.text, st);
    } else if (ts.isClassDeclaration(st) && st.name) {
      localClasses.set(st.name.text, st);
    } else if (ts.isVariableStatement(st)) {
      for (const decl of st.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        const { callee } = unwrapCalleeWithSideEffects(decl.initializer);
        if (!callee) continue;
        if (ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)) {
          localFunctions.set(decl.name.text, callee);
        } else if (ts.isClassExpression(callee)) {
          localClasses.set(decl.name.text, callee);
        }
      }
    }
  }
  return { localFunctions, localClasses };
}

/**
 * Resolve an immediately-invoked or statically-named callable target for a CallExpression,
 * including direct IIFEs, comma-expression IIFEs `(0, () => ...)()`, `.call`/`.apply`,
 * and top-level local functions (`const f = () => cyclic; f();`).
 */
function resolveCallTarget(callExpr, shadowed, localFunctions) {
  const { callee, sideEffects } = unwrapCalleeWithSideEffects(callExpr.expression);
  if (!callee) return { fn: null, sideEffects };

  if (ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)) {
    return { fn: callee, sideEffects };
  }
  if (ts.isIdentifier(callee) && !shadowed.has(callee.text) && localFunctions.has(callee.text)) {
    return { fn: localFunctions.get(callee.text), sideEffects };
  }
  if (
    ts.isPropertyAccessExpression(callee) &&
    (callee.name.text === 'call' || callee.name.text === 'apply')
  ) {
    const inner = unwrapCalleeWithSideEffects(callee.expression);
    const mergedSide = [...sideEffects, ...inner.sideEffects];
    if (
      inner.callee &&
      (ts.isArrowFunction(inner.callee) || ts.isFunctionExpression(inner.callee))
    ) {
      return { fn: inner.callee, sideEffects: mergedSide };
    }
    if (
      inner.callee &&
      ts.isIdentifier(inner.callee) &&
      !shadowed.has(inner.callee.text) &&
      localFunctions.has(inner.callee.text)
    ) {
      return { fn: localFunctions.get(inner.callee.text), sideEffects: mergedSide };
    }
  }
  return { fn: null, sideEffects };
}

export function checkTopLevelTdzForFile(sf, relPath, valueImportBindings, cyclicNodeSet) {
  const cyclicImports = new Map();
  for (const binding of valueImportBindings) {
    if (cyclicNodeSet.has(binding.targetRel)) {
      cyclicImports.set(binding.localName, binding.targetRel);
    }
  }
  if (cyclicImports.size === 0) return [];

  const { localFunctions, localClasses } = collectModuleLocalDefinitions(sf);
  const violations = [];
  const violationKeys = new Set();
  const activeInvocations = new Set();

  function recordViolation(node, source) {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    const key = `${line}:${node.text}:${source}`;
    if (violationKeys.has(key)) return;
    violationKeys.add(key);
    violations.push({
      file: relPath,
      line,
      identifier: node.text,
      source,
    });
  }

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

  /**
   * Walk a synchronous function body executed at top level.
   * - Uniterated generator functions (`function* g()`) do NOT execute their body on call — skip!
   * - Async functions execute synchronously up to the first `await` expression (whose operand
   *   itself executes synchronously); statements after an `await` run in a microtask.
   */
  function walkExecutedFunction(fn, outerShadow) {
    if (!fn || !fn.body) return;
    if (isGeneratorFunction(fn)) return; // Calling a generator returns an iterator without running body!
    if (activeInvocations.has(fn)) return;
    activeInvocations.add(fn);
    try {
      const fnShadow = new Set(outerShadow);
      if ((ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn)) && fn.name) {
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
    } finally {
      activeInvocations.delete(fn);
    }
  }

  /**
   * Walk runtime construction of a class (`new C()` or `new class { x = cyclic }()`):
   * executes instance property initializers AND constructor body synchronously!
   */
  function walkClassInstantiation(cls, outerShadow) {
    if (!cls || activeInvocations.has(cls)) return;
    activeInvocations.add(cls);
    try {
      const clsShadow = new Set(outerShadow);
      if (cls.name) clsShadow.add(cls.name.text);
      for (const member of cls.members) {
        const isStatic = Boolean(
          member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword),
        );
        if (!isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
          walk(member.initializer, clsShadow);
        }
      }
      const ctor = cls.members.find((m) => ts.isConstructorDeclaration(m));
      if (ctor && ctor.body) {
        const ctorShadow = new Set(clsShadow);
        for (const param of ctor.parameters) {
          walkBindingPatternExtras(param.name, ctorShadow);
          if (param.initializer) walk(param.initializer, ctorShadow);
          collectBindingNames(param.name, ctorShadow);
        }
        walkBlock(ctor.body, ctorShadow);
      }
    } finally {
      activeInvocations.delete(cls);
    }
  }

  function walkBlock(blockNode, outerShadow) {
    const blockShadow = new Set(outerShadow);
    collectBlockDeclarations(blockNode.statements, blockShadow);
    for (const st of blockNode.statements) {
      walk(st, blockShadow);
    }
  }

  function walkClassDefinition(node, shadowed) {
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
      const isStatic = Boolean(
        member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword),
      );
      if (ts.isClassStaticBlockDeclaration(member)) {
        walkBlock(member.body, classShadow);
      } else if (isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
        walk(member.initializer, classShadow);
      }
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
      walkClassDefinition(node, shadowed);
      return;
    }

    if (ts.isCallExpression(node)) {
      const target = resolveCallTarget(node, shadowed, localFunctions);
      if (target.fn) {
        for (const se of target.sideEffects) walk(se, shadowed);
        for (const arg of node.arguments || []) walk(arg, shadowed);
        walkExecutedFunction(target.fn, shadowed);
        return;
      }
    }

    if (ts.isNewExpression(node)) {
      const { callee, sideEffects } = unwrapCalleeWithSideEffects(node.expression);
      if (callee) {
        if (ts.isClassExpression(callee)) {
          for (const se of sideEffects) walk(se, shadowed);
          walkClassDefinition(callee, shadowed);
          for (const arg of node.arguments || []) walk(arg, shadowed);
          walkClassInstantiation(callee, shadowed);
          return;
        }
        if (
          ts.isIdentifier(callee) &&
          !shadowed.has(callee.text) &&
          localClasses.has(callee.text)
        ) {
          for (const se of sideEffects) walk(se, shadowed);
          for (const arg of node.arguments || []) walk(arg, shadowed);
          walkClassInstantiation(localClasses.get(callee.text), shadowed);
          return;
        }
        if (ts.isFunctionExpression(callee)) {
          for (const se of sideEffects) walk(se, shadowed);
          for (const arg of node.arguments || []) walk(arg, shadowed);
          walkExecutedFunction(callee, shadowed);
          return;
        }
        if (
          ts.isIdentifier(callee) &&
          !shadowed.has(callee.text) &&
          localFunctions.has(callee.text)
        ) {
          for (const se of sideEffects) walk(se, shadowed);
          for (const arg of node.arguments || []) walk(arg, shadowed);
          walkExecutedFunction(localFunctions.get(callee.text), shadowed);
          return;
        }
      }
    }

    if (ts.isTaggedTemplateExpression(node)) {
      const { callee, sideEffects } = unwrapCalleeWithSideEffects(node.tag);
      if (callee) {
        const fn =
          ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)
            ? callee
            : ts.isIdentifier(callee) && !shadowed.has(callee.text)
              ? localFunctions.get(callee.text) || null
              : null;
        if (fn) {
          for (const se of sideEffects) walk(se, shadowed);
          walk(node.template, shadowed);
          walkExecutedFunction(fn, shadowed);
          return;
        }
      }
    }

    if (ts.isBlock(node)) {
      walkBlock(node, shadowed);
      return;
    }

    if (ts.isForStatement(node)) {
      const loopShadow = new Set(shadowed);
      if (node.initializer && ts.isVariableDeclarationList(node.initializer)) {
        for (const decl of node.initializer.declarations) {
          collectBindingNames(decl.name, loopShadow);
        }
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
        for (const decl of node.initializer.declarations) {
          collectBindingNames(decl.name, loopShadow);
        }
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
        recordViolation(node, cyclicImports.get(node.text));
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
// Ratchet Schema Validation & Graph Analysis
// ============================================================================

function isSortedUniqueStringArray(arr) {
  if (!Array.isArray(arr)) return false;
  for (let i = 0; i < arr.length; i += 1) {
    if (typeof arr[i] !== 'string' || arr[i].length === 0) return false;
    if (i > 0 && lexCompare(arr[i - 1], arr[i]) >= 0) return false;
  }
  return true;
}

export function validateRatchetDocument(ratchet, { requireCoreLeaves = false } = {}) {
  const errors = [];
  if (!ratchet || typeof ratchet !== 'object' || Array.isArray(ratchet)) {
    return ['ratchet must be a JSON object'];
  }
  if (ratchet.schema !== RATCHET_SCHEMA) {
    errors.push(`invalid schema: expected '${RATCHET_SCHEMA}', got '${String(ratchet.schema)}'`);
  }
  if (!isSortedUniqueStringArray(ratchet.cycleEdges)) {
    errors.push('cycleEdges must be a sorted, duplicate-free array of non-empty strings');
  }
  if (!isSortedUniqueStringArray(ratchet.cycles)) {
    errors.push('cycles must be a sorted, duplicate-free array of non-empty strings');
  }
  if (!isSortedUniqueStringArray(ratchet.zeroImportLeaves)) {
    errors.push('zeroImportLeaves must be a sorted, duplicate-free array of non-empty strings');
  }
  if (
    ratchet.elementaryCyclesMode !== 'exact' &&
    ratchet.elementaryCyclesMode !== 'edge-closure-with-witnesses'
  ) {
    errors.push(
      `elementaryCyclesMode must be 'exact' or 'edge-closure-with-witnesses' (got '${String(ratchet.elementaryCyclesMode)}')`,
    );
  }
  if (!Number.isInteger(ratchet.elementaryCycleCount) || ratchet.elementaryCycleCount < 0) {
    errors.push('elementaryCycleCount must be a non-negative integer');
  }
  if (
    typeof ratchet.elementaryCyclesSha256 !== 'string' ||
    !SHA256_HEX_RE.test(ratchet.elementaryCyclesSha256)
  ) {
    errors.push('elementaryCyclesSha256 must be a 64-character lowercase hex SHA-256');
  }

  if (Array.isArray(ratchet.cycleEdges) && Array.isArray(ratchet.cycles)) {
    if (ratchet.cycleEdges.length === 0) {
      if (ratchet.cycles.length !== 0) errors.push('cycles must be empty when cycleEdges is empty');
      if (ratchet.elementaryCycleCount !== 0) {
        errors.push('elementaryCycleCount must be 0 when cycleEdges is empty');
      }
    } else {
      if (ratchet.cycles.length === 0) {
        errors.push('cycles must be non-empty when cycleEdges is non-empty');
      }
      if (ratchet.elementaryCycleCount <= 0) {
        errors.push('elementaryCycleCount must be positive when cycleEdges is non-empty');
      }
      // Every declared cycle edge must be covered by at least one witness/exact cycle in `cycles`
      const coveredEdges = new Set();
      for (const cyc of ratchet.cycles) {
        const edges = cycleEdgesOfFormattedCycle(cyc);
        if (edges.length === 0) {
          errors.push(`malformed cycle entry: '${cyc}'`);
        }
        for (const edge of edges) coveredEdges.add(edge);
      }
      for (const edge of ratchet.cycleEdges) {
        if (!coveredEdges.has(edge)) {
          errors.push(`cycleEdge '${edge}' is not covered by any cycle in ratchet.cycles`);
        }
      }
    }
  }

  if (requireCoreLeaves && Array.isArray(ratchet.zeroImportLeaves)) {
    const leafSet = new Set(ratchet.zeroImportLeaves);
    for (const req of REQUIRED_ZERO_IMPORT_LEAVES) {
      if (!leafSet.has(req)) {
        errors.push(`required zero-import leaf missing from ratchet.zeroImportLeaves: ${req}`);
      }
    }
  }

  return errors;
}

export function analyzeCorridorGraph(
  corridorDir = DEFAULT_CORRIDOR,
  { enumerateAllCycles = false } = {},
) {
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
  const unresolvedImports = [];

  for (const rel of nodes) {
    const absPath = filesByRel.get(rel);
    const sourceText = readFileSync(absPath, 'utf8');
    const sf = parseSourceFile(absPath, sourceText);
    const info = extractModuleImports(sf, absPath, rel, absCorridor);
    parsed.set(rel, sf);
    adj.set(rel, info.internalTargets.filter((target) => nodeSet.has(target)).sort(lexCompare));
    allImportsByFile.set(rel, info.allImports);
    valueBindingsByFile.set(rel, info.valueImportBindings);
    unresolvedImports.push(...info.unresolvedImports);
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

  // Only perform full bounded cycle enumeration when explicitly writing a ratchet;
  // verification checks O(V+E) edge subset FIRST and never hangs on dense regressions!
  const cycleSummary = enumerateAllCycles
    ? summarizeElementaryCycles(cyclicSccs, adj, { exactOnly: false })
    : null;

  return {
    corridorDir: absCorridor,
    scannedFiles: nodes,
    adj,
    allImportsByFile,
    unresolvedImports,
    cyclicSccs,
    cycleNodes,
    cycleEdges,
    cycles: cycleSummary?.cycles ?? null,
    elementaryCyclesMode: cycleSummary?.elementaryCyclesMode ?? null,
    elementaryCycleCount: cycleSummary?.elementaryCycleCount ?? null,
    elementaryCyclesSha256: cycleSummary?.elementaryCyclesSha256 ?? null,
    discoveredZeroImportLeaves,
    tdzViolations,
  };
}

export function buildRatchetDocument(analysis, pinnedLeaves = null) {
  const summary =
    analysis.cycles !== null
      ? {
          elementaryCyclesMode: analysis.elementaryCyclesMode,
          elementaryCycleCount: analysis.elementaryCycleCount,
          elementaryCyclesSha256: analysis.elementaryCyclesSha256,
          cycles: analysis.cycles,
        }
      : summarizeElementaryCycles(analysis.cyclicSccs, analysis.adj, { exactOnly: false });

  const zeroImportLeaves = [...new Set(pinnedLeaves || analysis.discoveredZeroImportLeaves)].sort(
    lexCompare,
  );

  return {
    schema: RATCHET_SCHEMA,
    corridor: 'prototypes/corridor',
    cycleNodes: analysis.cycleNodes,
    cycleEdges: analysis.cycleEdges,
    elementaryCyclesMode: summary.elementaryCyclesMode,
    elementaryCycleCount: summary.elementaryCycleCount,
    elementaryCyclesSha256: summary.elementaryCyclesSha256,
    cycles: summary.cycles,
    zeroImportLeaves,
  };
}

export function verifyAgainstRatchet(
  analysis,
  ratchet,
  { requireCoreLeaves = false, baseRatchet = null } = {},
) {
  const schemaErrors = validateRatchetDocument(ratchet, { requireCoreLeaves });
  if (schemaErrors.length > 0) {
    return {
      ok: false,
      schema: RATCHET_SCHEMA,
      scannedFileCount: analysis.scannedFiles.length,
      schemaErrors,
      baseRatchetViolations: [],
      unresolvedImports: analysis.unresolvedImports,
      offendingCycleEdges: [],
      retiredCycleEdges: [],
      offendingCycles: [],
      leafViolations: [],
      tdzViolations: analysis.tdzViolations,
    };
  }

  const baseRatchetViolations = [];
  if (baseRatchet) {
    const baseErrors = validateRatchetDocument(baseRatchet, { requireCoreLeaves: false });
    if (baseErrors.length > 0) {
      baseRatchetViolations.push(...baseErrors.map((e) => `base ratchet invalid: ${e}`));
    } else {
      const baseEdges = new Set(baseRatchet.cycleEdges);
      for (const edge of ratchet.cycleEdges) {
        if (!baseEdges.has(edge)) {
          baseRatchetViolations.push(`ratchet widened cycleEdge vs base: + ${edge}`);
        }
      }
      const nextLeaves = new Set(ratchet.zeroImportLeaves);
      for (const leaf of baseRatchet.zeroImportLeaves) {
        if (!nextLeaves.has(leaf)) {
          baseRatchetViolations.push(`ratchet dropped zeroImportLeaf vs base: - ${leaf}`);
        }
      }
    }
  }

  // O(V + E) cycle-edge subset check FIRST — immediately rejects dense regressions without exponential DFS!
  const preCycleEdgeSet = new Set(ratchet.cycleEdges);
  const postCycleEdgeSet = new Set(analysis.cycleEdges);

  const offendingCycleEdges = analysis.cycleEdges.filter((edge) => !preCycleEdgeSet.has(edge));
  const retiredCycleEdges = ratchet.cycleEdges.filter((edge) => !postCycleEdgeSet.has(edge));
  const offendingEdgeSet = new Set(offendingCycleEdges);

  let offendingCycles = [];
  let currentSummary = null;

  if (offendingEdgeSet.size > 0) {
    // Fast polynomial witness extraction for every offending edge (never exponential!)
    offendingCycles = findOffendingElementaryCycles(
      analysis.cyclicSccs,
      analysis.adj,
      offendingEdgeSet,
      null,
    );
    currentSummary = {
      elementaryCyclesMode: 'edge-closure-with-witnesses',
      elementaryCycleCount: null,
      elementaryCyclesSha256: null,
      cycles: computeShortestWitnessCycles(analysis.cyclicSccs, analysis.adj),
    };
  } else if (ratchet.elementaryCyclesMode === 'exact') {
    // Exact mode: enumerate strictly up to MAX_EXPLICIT_CYCLES and verify cycle-by-cycle subset
    currentSummary = summarizeElementaryCycles(analysis.cyclicSccs, analysis.adj, {
      exactOnly: true,
    });
    const allowedExactCycles = new Set(ratchet.cycles);
    if (currentSummary.elementaryCyclesMode === 'exact') {
      offendingCycles = currentSummary.cycles.filter((cyc) => !allowedExactCycles.has(cyc));
    } else {
      offendingCycles = findOffendingElementaryCycles(
        analysis.cyclicSccs,
        analysis.adj,
        offendingEdgeSet,
        allowedExactCycles,
      );
    }
  } else {
    // Mathematical edge-subset theorem: post.cycleEdges ⊆ pre.cycleEdges => ElementaryCycles(post) ⊆ ElementaryCycles(pre).
    // If post.cycleEdges == pre.cycleEdges we already know exact count/digest match baseline; otherwise compute fast witnesses.
    const unchanged = retiredCycleEdges.length === 0;
    const witnesses = computeShortestWitnessCycles(analysis.cyclicSccs, analysis.adj);
    currentSummary = {
      elementaryCyclesMode: 'edge-closure-with-witnesses',
      elementaryCycleCount: unchanged ? ratchet.elementaryCycleCount : null,
      elementaryCyclesSha256: unchanged ? ratchet.elementaryCyclesSha256 : null,
      cycles: witnesses,
    };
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
    baseRatchetViolations.length === 0 &&
    analysis.unresolvedImports.length === 0 &&
    offendingCycleEdges.length === 0 &&
    offendingCycles.length === 0 &&
    leafViolations.length === 0 &&
    analysis.tdzViolations.length === 0;

  return {
    ok,
    schema: RATCHET_SCHEMA,
    scannedFileCount: analysis.scannedFiles.length,
    schemaErrors: [],
    baseRatchetViolations,
    unresolvedImports: analysis.unresolvedImports,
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
      elementaryCycleCount: currentSummary.elementaryCycleCount,
      elementaryCyclesMode: currentSummary.elementaryCyclesMode,
      elementaryCyclesSha256: currentSummary.elementaryCyclesSha256,
      cycleWitnessCount: currentSummary.cycles.length,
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
    baseRatchet: null,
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
    else if (arg === '--base-ratchet' && argv[i + 1]) opts.baseRatchet = resolve(argv[++i]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

function formatFailureReport(result) {
  const lines = ['verify-seams: FAIL'];
  if (result.schemaErrors?.length > 0) {
    lines.push(`  INVALID RATCHET SCHEMA (${result.schemaErrors.length}):`);
    for (const err of result.schemaErrors) lines.push(`    - ${err}`);
  }
  if (result.baseRatchetViolations?.length > 0) {
    lines.push(`  BASE RATCHET MONOTONICITY VIOLATIONS (${result.baseRatchetViolations.length}):`);
    for (const err of result.baseRatchetViolations) lines.push(`    - ${err}`);
  }
  if (result.unresolvedImports?.length > 0) {
    lines.push(`  UNRESOLVED INTERNAL RELATIVE IMPORTS (${result.unresolvedImports.length}):`);
    for (const u of result.unresolvedImports) {
      lines.push(`    - ${u.file}:${u.line} ${u.kind} '${u.specifier}' (${u.reason})`);
    }
  }
  if (result.offendingCycleEdges?.length > 0) {
    lines.push(`  NEW CYCLE EDGES (${result.offendingCycleEdges.length}, violates post ⊆ pre):`);
    for (const edge of result.offendingCycleEdges) lines.push(`    + ${edge}`);
  }
  if (result.offendingCycles?.length > 0) {
    lines.push(`  NEW ELEMENTARY CYCLES (${result.offendingCycles.length}, violates post ⊆ pre):`);
    for (const cyc of result.offendingCycles) lines.push(`    + ${cyc}`);
  }
  if (result.leafViolations?.length > 0) {
    lines.push(`  ZERO-IMPORT LEAF VIOLATIONS (${result.leafViolations.length}):`);
    for (const v of result.leafViolations) {
      if (v.reason === 'missing') lines.push(`    - ${v.leaf}: missing file`);
      else lines.push(`    - ${v.leaf}: forbidden imports [${v.imports.join('; ')}]`);
    }
  }
  if (result.tdzViolations?.length > 0) {
    lines.push(`  TOP-LEVEL CYCLIC TDZ VIOLATIONS (${result.tdzViolations.length}):`);
    for (const v of result.tdzViolations) {
      lines.push(
        `    - ${v.file}:${v.line} reads cyclic binding '${v.identifier}' from ${v.source}`,
      );
    }
  }
  return lines.join('\n');
}

export function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);

  if (opts.shrink && opts.init) {
    console.error('verify-seams: FAIL --shrink and --init are mutually exclusive');
    return 2;
  }

  const writing = opts.writeRatchet || opts.shrink;
  const analysis = analyzeCorridorGraph(opts.corridor, { enumerateAllCycles: writing });

  if (writing) {
    if (analysis.unresolvedImports.length > 0 || analysis.tdzViolations.length > 0) {
      const failPayload = {
        ok: false,
        action: 'write-ratchet',
        unresolvedImports: analysis.unresolvedImports,
        tdzViolations: analysis.tdzViolations,
      };
      if (opts.json) console.log(JSON.stringify(failPayload, null, 2));
      else console.error(formatFailureReport(failPayload));
      return 2;
    }

    if (opts.init) {
      if (existsSync(opts.ratchet)) {
        const msg = `verify-seams: FAIL --init refused (EEXIST): ratchet already exists at ${opts.ratchet}`;
        if (opts.json)
          console.log(
            JSON.stringify(
              { ok: false, action: 'init-refused', code: 'EEXIST', ratchet: opts.ratchet },
              null,
              2,
            ),
          );
        else console.error(msg);
        return 2;
      }
      const requiredPresent = REQUIRED_ZERO_IMPORT_LEAVES.filter((leaf) =>
        analysis.scannedFiles.includes(leaf),
      );
      const badRequired = requiredPresent.filter(
        (leaf) => (analysis.allImportsByFile.get(leaf) || []).length > 0,
      );
      if (badRequired.length > 0) {
        console.error(
          `verify-seams: FAIL --init refused; required zero-import leaves have imports: ${badRequired.join(', ')}`,
        );
        return 2;
      }
      const doc = buildRatchetDocument(analysis, analysis.discoveredZeroImportLeaves);
      writeFileSync(opts.ratchet, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
      if (opts.json) {
        console.log(
          JSON.stringify({ ok: true, action: 'init', ratchet: opts.ratchet, doc }, null, 2),
        );
      } else {
        console.log(
          `verify-seams: INIT · ${doc.cycleEdges.length} cycle edges (${doc.cycleNodes.length} nodes, ${doc.elementaryCycleCount} elementary cycles, ${doc.cycles.length} ${doc.elementaryCyclesMode === 'exact' ? 'exact' : 'witness'} cycles) · ${doc.zeroImportLeaves.length} zero-import leaves → ${opts.ratchet}`,
        );
      }
      return 0;
    }

    if (!existsSync(opts.ratchet)) {
      console.error(
        `verify-seams: FAIL ratchet file not found (${opts.ratchet}); pass --init to create one`,
      );
      return 2;
    }
    const existing = JSON.parse(readFileSync(opts.ratchet, 'utf8'));
    const requireCoreLeaves = opts.corridor === DEFAULT_CORRIDOR;
    const check = verifyAgainstRatchet(analysis, existing, { requireCoreLeaves });
    if (!check.ok) {
      if (opts.json) console.log(JSON.stringify({ ...check, action: 'shrink-refused' }, null, 2));
      else console.error(`verify-seams: REFUSED to widen ratchet\n${formatFailureReport(check)}`);
      return 2;
    }
    const nextLeaves = [
      ...new Set([...existing.zeroImportLeaves, ...analysis.discoveredZeroImportLeaves]),
    ].sort(lexCompare);
    const shrunk = buildRatchetDocument(analysis, nextLeaves);
    writeFileSync(opts.ratchet, `${JSON.stringify(shrunk, null, 2)}\n`, 'utf8');
    if (opts.json) {
      console.log(
        JSON.stringify({ ...check, action: 'shrink', ratchet: opts.ratchet, doc: shrunk }, null, 2),
      );
    } else {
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
  let ratchet;
  try {
    ratchet = JSON.parse(readFileSync(opts.ratchet, 'utf8'));
  } catch (err) {
    console.error(`verify-seams: FAIL invalid JSON in ratchet ${opts.ratchet}: ${err.message}`);
    return 2;
  }
  let baseRatchet = null;
  if (opts.baseRatchet) {
    if (!existsSync(opts.baseRatchet)) {
      console.error(`verify-seams: FAIL missing base ratchet ${opts.baseRatchet}`);
      return 2;
    }
    try {
      baseRatchet = JSON.parse(readFileSync(opts.baseRatchet, 'utf8'));
    } catch (err) {
      console.error(
        `verify-seams: FAIL invalid JSON in base ratchet ${opts.baseRatchet}: ${err.message}`,
      );
      return 2;
    }
  }

  const requireCoreLeaves = opts.corridor === DEFAULT_CORRIDOR;
  const result = verifyAgainstRatchet(analysis, ratchet, { requireCoreLeaves, baseRatchet });
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (!result.ok) {
    console.error(formatFailureReport(result));
  } else {
    const cycLabel =
      result.current.elementaryCycleCount === null
        ? `subset-of-${result.baseline.elementaryCycleCount}`
        : String(result.current.elementaryCycleCount);
    console.log(
      `verify-seams: PASS · ${result.scannedFileCount} files · cycleEdges ${result.current.cycleEdgeCount}/${result.baseline.cycleEdgeCount} (retired ${result.retiredCycleEdges.length}) · elementaryCycles ${cycLabel} · zeroImportLeaves ${result.baseline.zeroImportLeafCount} · tdz 0`,
    );
  }
  return result.ok ? 0 : 2;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  process.exit(runCli(process.argv.slice(2)));
}
