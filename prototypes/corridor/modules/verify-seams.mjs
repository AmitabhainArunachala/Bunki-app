#!/usr/bin/env node
/**
 * Corridor Static Seam & Sorted-Set Cycle Ratchet Verifier (PR-6.5).
 *
 * Replaces the obsolete G3 pure-move freeze (`seams-baseline.json`) with a
 * strict static module-graph gate backed by `seams-cycle-ratchet.json`:
 *
 *   1. Parses `corridor.js` and every `.mjs`/`.js` under `modules/` (recursively)
 *      via TypeScript's AST parser (`ts.createSourceFile`), resolving relative static
 *      `import` / `export ... from` declarations and static-literal dynamic `import(...)`
 *      using strict ESM URL semantics (stripping `?search` and `#hash`, NO extension or
 *      `/index` probing, and failing closed on unresolved internal relative imports).
 *   2. Enforces STRICT SORTED-SET SUBSET RATIFICATION (`post ⊆ pre`, NEVER scalar count):
 *      - Computes SCCs and `post.cycleEdges ⊆ pre.cycleEdges` in O(V+E) FIRST, so dense
 *        regressions (e.g. K_15) fail immediately in polynomial time without exponential DFS.
 *      - Any edge in `post.cycleEdges \ pre.cycleEdges` -> FAIL (exit 2) with shortest witness.
 *      - Any elementary cycle in `post.cycles \ pre.cycles` (exact mode) -> FAIL (exit 2).
 *      - Swapping one cycle edge for a different edge (same count) -> FAIL (exit 2).
 *   3. Enforces the pinned ZERO-IMPORT LEAF LIST (`zeroImportLeaves`):
 *      - Every listed leaf must have 0 static imports, 0 `export ... from`, 0 dynamic `import()`.
 *   4. Enforces AST ZERO-TOP-LEVEL-TDZ on every file participating in a cycle using a
 *      **sound conservative 0-CFA top-level call-graph contract**:
 *      - Uses persistent per-AST-declaration 0-CFA binding buckets (`bindingStore`) for local
 *        functions, arrows, classes, and object literals (`var` hoists for shadowing/binding
 *        only — never pre-installing initializers before execution; redeclarations and
 *        `=` / `??=` / `||=` / `&&=` assignments union targets, never erasing untaken branches).
 *      - Loops (`for` statement-before-incrementor, `while`, `do-while`, `for-in`, `for-of`)
 *        iterate to a true finite-lattice fixed point over persistent buckets (failing closed
 *        if the theoretical lattice upper bound is ever exceeded).
 *      - Deferred (body NOT walked):
 *        - Uninvoked `function`, `async function`, `function*`, arrow functions, and uninstantiated
 *          `class` instance fields/methods/constructors.
 *        - Superclass instance fields & constructors of a derived class whose explicit constructor
 *          contains ZERO `super(...)` call expression (e.g. `constructor() { return {}; }` or
 *          `constructor() { void super.m; return {}; }`).
 *      - Walked IN FULL during module evaluation (in declaration scope `declEnv`, never masked by
 *        caller shadows, with exact JS evaluation order: callee expression before snapshot before
 *        arguments, RHS before LHS destructuring defaults, explicit `super(...)` at call site):
 *        - Every top-level statement/expression, `await`, IIFE, comma-IIFE `(0, () => ...)()`,
 *          `.call`/`.apply` (unwrapping static array-literal spreads/apply args), tagged template,
 *          directly invoked object-literal methods (`o.run()`, `o['run']()`), returned callables
 *          (`make()()`), computed property key, class `extends`, class static fields/blocks,
 *          default export expression, and `new Class(...)` instantiation (forwarding implicit
 *          `super(...args)` and explicit `super(...)` args).
 *        - Every synchronously invoked local function, arrow, `async function`, or `function*`
 *          generator (`f()`, `g()`, `const it = g()`, `outer(g())`, `f.call(...)`, `f.apply(...)`)
 *          — evaluates non-suppressed parameter defaults BEFORE body recursion guards (skipping
 *          `param.initializer` only for provably non-`undefined` positional args with no prior
 *          unknown spread) AND walks its entire body.
 *   5. CLI modes:
 *      - default: verify current graph against ratchet (exit 0 pass, exit 2 fail)
 *      - `--base-ratchet <path>` / `--base-git-ref <ref>`: enforce monotonic shrinkage vs base
 *        in BOTH verify and `--shrink` modes (fails closed on missing/invalid `--base-ratchet`).
 *      - `--write-ratchet --init`: create initial ratchet atomically (`flag: 'wx'`, fails
 *        closed with `EEXIST` if ratchet already exists).
 *      - `--write-ratchet --shrink`: check O(V+E) `post ⊆ pre` FIRST, then update ratchet.
 *      - `--json`: machine-readable JSON report on stdout.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CORRIDOR = resolve(HERE, '..');
const DEFAULT_RATCHET = join(HERE, 'seams-cycle-ratchet.json');
const RATCHET_SCHEMA = 'bunki.corridor.cycle-ratchet/1';
const MAX_EXPLICIT_CYCLES = 512;
const MAX_ENUMERATION_STEPS = 2_000_000;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/u;

// Build-generated compiled core modules produced by `scripts/build-corridor-site.mjs`
// outside the raw source tree (not authored under `prototypes/corridor/modules/`).
const BUILD_GENERATED_CORRIDOR_MODULES = new Set([
  'modules/reading-core.mjs',
  'modules/feed-core.mjs',
  'modules/assessment-core.mjs',
  'modules/learning-core.mjs',
  'modules/record-core.mjs',
]);

// Core zero-import leaves that must always remain pinned in the repo ratchet.
const REQUIRED_ZERO_IMPORT_LEAVES = Object.freeze([
  'modules/host.mjs',
  'modules/kanji-parts.mjs',
  'modules/lexical-relations.mjs',
  'modules/save-places.mjs',
  'modules/srs-ui-copy.mjs',
  'modules/study-day.mjs',
  'modules/voice-lines.mjs',
]);

const lexCompare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const toPosixRel = (root, absPath) => relative(root, absPath).split(sep).join('/');

function isInsideDir(parent, target) {
  const rel = relative(parent, target);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function parseSourceFile(filePath, sourceText) {
  const sf = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  if (sf.parseDiagnostics && sf.parseDiagnostics.length > 0) {
    const first = sf.parseDiagnostics[0];
    const msg = ts.flattenDiagnosticMessageText(first.messageText, '\n');
    throw new Error(`Parse error in ${filePath}: ${msg}`);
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
 * Resolve a relative ESM specifier using strict browser/Node ESM URL semantics:
 *   - resolves relative to `pathToFileURL(fromFile)`
 *   - strips `?search` and `#hash`
 *   - decodes percent-encoded path characters via `fileURLToPath`
 *   - NO extension or `/index` fallback probing: exact target file must exist!
 */
function resolveEsmRelativeTarget(fromFile, specifier, corridorDir) {
  const baseUrl = pathToFileURL(resolve(fromFile));
  const resolvedUrl = new URL(specifier, baseUrl);
  resolvedUrl.search = '';
  resolvedUrl.hash = '';
  const finalAbs = fileURLToPath(resolvedUrl);

  let exists = false;
  try {
    exists = existsSync(finalAbs) && statSync(finalAbs).isFile();
  } catch {
    exists = false;
  }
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
    exists,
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
          reason: `invalid-url: ${err.message}`,
        });
        allImports.push({ kind, specifier, targetRel: null, line, isTypeOnly });
        return null;
      }

      if (!resolved.exists) {
        if (resolved.inCorridor && !BUILD_GENERATED_CORRIDOR_MODULES.has(resolved.targetRel)) {
          unresolvedImports.push({
            file: relPath,
            line,
            kind,
            specifier,
            targetRel: resolved.targetRel,
            reason: 'missing-target-file',
          });
        }
        allImports.push({ kind, specifier, targetRel: null, line, isTypeOnly });
        return null;
      }

      const targetRel = resolved.inScannedScope ? resolved.targetRel : null;
      allImports.push({ kind, specifier, targetRel, line, isTypeOnly });
      if (targetRel && !isTypeOnly) {
        internalTargets.add(targetRel);
      }
      return targetRel;
    }

    allImports.push({ kind, specifier, targetRel: null, line, isTypeOnly });
    return null;
  };

  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      const specNode = node.moduleSpecifier;
      if (ts.isStringLiteralLike(specNode)) {
        const isTypeOnly = Boolean(node.importClause?.isTypeOnly);
        const targetRel = recordEdge(specNode.text, 'static-import', node, isTypeOnly);
        if (targetRel && !isTypeOnly && node.importClause) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          if (node.importClause.name) {
            valueImportBindings.push({
              localName: node.importClause.name.text,
              targetRel,
              line,
            });
          }
          const nb = node.importClause.namedBindings;
          if (nb && ts.isNamespaceImport(nb)) {
            valueImportBindings.push({
              localName: nb.name.text,
              targetRel,
              line,
            });
          } else if (nb && ts.isNamedImports(nb)) {
            for (const el of nb.elements) {
              if (!el.isTypeOnly) {
                valueImportBindings.push({
                  localName: el.name.text,
                  targetRel,
                  line,
                });
              }
            }
          }
        }
      }
      return;
    }

    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const specNode = node.moduleSpecifier;
      if (ts.isStringLiteralLike(specNode)) {
        const isTypeOnly = Boolean(node.isTypeOnly);
        recordEdge(specNode.text, 're-export', node, isTypeOnly);
      }
      return;
    }

    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const arg = node.arguments[0];
      if (arg && ts.isStringLiteralLike(arg)) {
        recordEdge(arg.text, 'dynamic-import', node, false);
      } else if (arg && ts.isNoSubstitutionTemplateLiteral(arg)) {
        recordEdge(arg.text, 'dynamic-import', node, false);
      } else {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        allImports.push({
          kind: 'dynamic-import-non-literal',
          specifier: arg ? arg.getText(sf) : '<empty>',
          targetRel: null,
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

// ============================================================================
// Tarjan SCC + Bounded Elementary Cycle Analysis
// ============================================================================

function computeCyclicSccs(nodes, adj) {
  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const cyclicSccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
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
      if (comp.length > 1) {
        cyclicSccs.push(comp);
      } else if (comp.length === 1) {
        const only = comp[0];
        if ((adj.get(only) || []).includes(only)) {
          cyclicSccs.push(comp);
        }
      }
    }
  }

  for (const node of nodes) {
    if (!indices.has(node)) strongConnect(node);
  }
  cyclicSccs.sort((a, b) => lexCompare(a[0], b[0]));
  return cyclicSccs;
}

function canonicalizeCycleNodes(cycleNodes) {
  let minIdx = 0;
  for (let i = 1; i < cycleNodes.length; i += 1) {
    if (lexCompare(cycleNodes[i], cycleNodes[minIdx]) < 0) minIdx = i;
  }
  const rotated = [...cycleNodes.slice(minIdx), ...cycleNodes.slice(0, minIdx)];
  rotated.push(rotated[0]);
  return rotated.join(' -> ');
}

function cycleEdgesOfFormattedCycle(formatted) {
  const parts = String(formatted || '').split(' -> ');
  if (parts.length < 2 || parts[0] !== parts[parts.length - 1]) return [];
  const vertices = parts.slice(0, -1);
  if (vertices.some((v) => !v)) return [];
  // Strict elementary (simple) cycle check: every vertex visited AT MOST ONCE!
  if (new Set(vertices).size !== vertices.length) return [];
  // Canonical rotation check: first vertex must be lexicographically smallest.
  for (let i = 1; i < vertices.length; i += 1) {
    if (lexCompare(vertices[0], vertices[i]) >= 0) return [];
  }
  const edges = [];
  for (let i = 0; i < vertices.length; i += 1) {
    edges.push(`${parts[i]} -> ${parts[i + 1]}`);
  }
  return edges;
}

function shortestWitnessCycleForEdge(uIdx, vIdx, comp, g) {
  if (uIdx === vIdx) return canonicalizeCycleNodes([comp[uIdx]]);
  const parent = new Int32Array(comp.length).fill(-1);
  const visited = new Uint8Array(comp.length);
  const queue = [vIdx];
  visited[vIdx] = 1;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === uIdx) break;
    for (const nxt of g[cur]) {
      if (!visited[nxt]) {
        visited[nxt] = 1;
        parent[nxt] = cur;
        queue.push(nxt);
      }
    }
  }

  if (!visited[uIdx]) return null;
  const path = [];
  let cur = uIdx;
  while (cur !== -1) {
    path.push(comp[cur]);
    cur = parent[cur];
  }
  path.reverse();
  return canonicalizeCycleNodes(path);
}

function computeShortestWitnessCycles(cyclicSccs, adj) {
  const witnessSet = new Set();
  for (const comp of cyclicSccs) {
    const compSet = new Set(comp);
    const idxByName = new Map(comp.map((name, idx) => [name, idx]));
    const g = comp.map((u) =>
      (adj.get(u) || []).filter((v) => compSet.has(v)).map((v) => idxByName.get(v)),
    );
    for (let u = 0; u < comp.length; u += 1) {
      for (const v of g[u]) {
        const witness = shortestWitnessCycleForEdge(u, v, comp, g);
        if (witness) witnessSet.add(witness);
      }
    }
  }
  return [...witnessSet].sort(lexCompare);
}

/**
 * Enumerate canonical elementary cycles in sorted cyclic SCCs with hard caps.
 *
 * Honesty guarantee:
 *   - Small graphs (`<= MAX_EXPLICIT_CYCLES` cycles, uncapped):
 *     `elementaryCyclesMode: 'exact'`, exact `elementaryCycleCount === cycles.length`, exact SHA-256.
 *   - Medium graphs (`> MAX_EXPLICIT_CYCLES` cycles, within `MAX_ENUMERATION_STEPS`):
 *     `elementaryCyclesMode: 'edge-closure-with-witnesses'`, exact `elementaryCycleCount`,
 *     streaming SHA-256 over all elementary cycles, shortest witness list covering every edge.
 *   - Huge/dense graphs (hits `MAX_ENUMERATION_STEPS`):
 *     `elementaryCyclesMode: 'edge-closure-with-witnesses'`, `elementaryCycleCount: null`,
 *     `elementaryCyclesSha256: null` (NEVER writes witness count as elementaryCycleCount!),
 *     shortest witness list covering every edge.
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

  if (exceededStepCap || exactOnly) {
    return {
      elementaryCyclesMode: 'edge-closure-with-witnesses',
      elementaryCycleCount: null,
      elementaryCyclesSha256: null,
      cycles: witnessCycles,
    };
  }

  return {
    elementaryCyclesMode: 'edge-closure-with-witnesses',
    elementaryCycleCount: totalCount,
    elementaryCyclesSha256: streamHash.digest('hex'),
    cycles: witnessCycles,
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
// AST Zero-Top-Level-TDZ Check with Lexical Scope Environments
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

function createScopeEnv(parent = null, { isVarScope = false, ownerKey = 'module' } = {}) {
  return {
    parent,
    isVarScope,
    ownerKey,
    shadowed: new Set(),
    bindings: new Map(), // local identifier name -> persistent bindingKey in bindingStore
  };
}

function isNameShadowed(env, name) {
  for (let cur = env; cur; cur = cur.parent) {
    if (cur.shadowed.has(name)) return true;
  }
  return false;
}

function lookupBindingKey(env, name) {
  for (let cur = env; cur; cur = cur.parent) {
    if (cur.bindings.has(name)) return cur.bindings.get(name);
    if (cur.shadowed.has(name)) return null;
  }
  return null;
}

function findVarScopeEnv(env) {
  let cur = env;
  while (cur.parent && !cur.isVarScope) {
    cur = cur.parent;
  }
  return cur;
}

function makeTargetEntry(kind, node, declEnv) {
  return { kind, key: `${kind}:${node.pos}:${node.end}`, node, declEnv };
}

function dedupeTargetEntries(entries) {
  const seen = new Map();
  for (const e of entries) {
    if (!seen.has(e.key)) seen.set(e.key, e);
  }
  return [...seen.values()];
}

function collectBindingIdentifiers(nameNode, out) {
  if (!nameNode) return;
  if (ts.isIdentifier(nameNode)) {
    out.push(nameNode);
    return;
  }
  if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
    for (const el of nameNode.elements) {
      if (ts.isOmittedExpression(el)) continue;
      collectBindingIdentifiers(el.name, out);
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

function isValueAssignmentOp(op) {
  return (
    op === ts.SyntaxKind.EqualsToken ||
    op === ts.SyntaxKind.QuestionQuestionEqualsToken ||
    op === ts.SyntaxKind.BarBarEqualsToken ||
    op === ts.SyntaxKind.AmpersandAmpersandEqualsToken
  );
}

function getStaticPropertyKey(nameNode) {
  if (!nameNode) return null;
  if (ts.isIdentifier(nameNode)) return nameNode.text;
  if (
    ts.isStringLiteral(nameNode) ||
    ts.isNoSubstitutionTemplateLiteral(nameNode) ||
    ts.isNumericLiteral(nameNode)
  ) {
    return nameNode.text;
  }
  if (ts.isComputedPropertyName(nameNode)) {
    const { callee } = unwrapCalleeWithSideEffects(nameNode.expression);
    if (
      callee &&
      (ts.isStringLiteral(callee) ||
        ts.isNoSubstitutionTemplateLiteral(callee) ||
        ts.isNumericLiteral(callee))
    ) {
      return callee.text;
    }
  }
  return null;
}

/**
 * Expand static non-nested `SpreadElement` over an `ArrayLiteralExpression` (`...[a, b]` -> `[a, b]`).
 * Any non-literal spread becomes `{ unknownSpread: true }`, which conservatively prevents skipping
 * subsequent parameter defaults and stops positional value binding past that spread.
 */
function flattenCallArgs(argNodes) {
  if (!Array.isArray(argNodes)) return null;
  const flat = [];
  for (const arg of argNodes) {
    if (ts.isSpreadElement(arg)) {
      const { callee } = unwrapCalleeWithSideEffects(arg.expression);
      if (callee && ts.isArrayLiteralExpression(callee)) {
        for (const el of callee.elements) {
          if (ts.isSpreadElement(el)) {
            flat.push({ unknownSpread: true });
          } else if (ts.isOmittedExpression(el)) {
            flat.push({ omitted: true });
          } else {
            flat.push({ expr: el });
          }
        }
      } else {
        flat.push({ unknownSpread: true });
      }
    } else {
      flat.push({ expr: arg });
    }
  }
  return flat;
}

/**
 * Returns true ONLY when the flattened argument at `paramIndex` (with no preceding unknown spread)
 * is a provably non-`undefined` expression (literal, null, object/array literal,
 * function/arrow/class expression, `new` expression, or unary numeric/boolean/bitwise op).
 * Any identifier (e.g. `let arg; g(arg)`), member access, call expression, hole, or `undefined`
 * conservatively returns `false` so `param.initializer` IS walked!
 */
function isProvablyNonUndefinedArg(flatArgs, paramIndex) {
  if (!Array.isArray(flatArgs) || paramIndex >= flatArgs.length) return false;
  for (let i = 0; i <= paramIndex; i += 1) {
    if (flatArgs[i].unknownSpread) return false;
  }
  if (flatArgs[paramIndex].omitted || !flatArgs[paramIndex].expr) return false;
  const { callee } = unwrapCalleeWithSideEffects(flatArgs[paramIndex].expr);
  if (!callee) return false;
  if (
    ts.isNumericLiteral(callee) ||
    ts.isStringLiteral(callee) ||
    ts.isNoSubstitutionTemplateLiteral(callee) ||
    ts.isTemplateExpression(callee) ||
    ts.isBigIntLiteral(callee) ||
    ts.isRegularExpressionLiteral(callee) ||
    callee.kind === ts.SyntaxKind.TrueKeyword ||
    callee.kind === ts.SyntaxKind.FalseKeyword ||
    callee.kind === ts.SyntaxKind.NullKeyword ||
    ts.isObjectLiteralExpression(callee) ||
    ts.isArrayLiteralExpression(callee) ||
    ts.isArrowFunction(callee) ||
    ts.isFunctionExpression(callee) ||
    ts.isClassExpression(callee) ||
    ts.isNewExpression(callee)
  ) {
    return true;
  }
  if (
    ts.isPrefixUnaryExpression(callee) &&
    (callee.operator === ts.SyntaxKind.MinusToken ||
      callee.operator === ts.SyntaxKind.PlusToken ||
      callee.operator === ts.SyntaxKind.ExclamationToken ||
      callee.operator === ts.SyntaxKind.TildeToken)
  ) {
    return true;
  }
  return false;
}

function countFileLatticeBounds(sf) {
  let bindingCount = 0;
  let defCount = 0;
  const count = (n) => {
    if (
      ts.isFunctionDeclaration(n) ||
      ts.isFunctionExpression(n) ||
      ts.isArrowFunction(n) ||
      ts.isMethodDeclaration(n) ||
      ts.isClassDeclaration(n) ||
      ts.isClassExpression(n) ||
      ts.isObjectLiteralExpression(n)
    ) {
      defCount += 1;
    }
    if (
      ts.isVariableDeclaration(n) ||
      ts.isParameter(n) ||
      ts.isFunctionDeclaration(n) ||
      ts.isClassDeclaration(n)
    ) {
      bindingCount += 1;
    }
    ts.forEachChild(n, count);
  };
  count(sf);
  return Math.max(64, Math.max(1, bindingCount) * Math.max(1, defCount) + 4);
}

export function checkTopLevelTdzForFile(sf, relPath, valueImportBindings, cyclicNodeSet) {
  const cyclicImports = new Map();
  for (const binding of valueImportBindings) {
    if (cyclicNodeSet.has(binding.targetRel)) {
      cyclicImports.set(binding.localName, binding.targetRel);
    }
  }
  if (cyclicImports.size === 0) return [];

  // Persistent per-AST-declaration 0-CFA value store: bindingKey -> Map<targetKey, ValueEntry>.
  const bindingStore = new Map();
  const violations = [];
  const violationKeys = new Set();
  const activeBodies = new Set();
  const activeParamInits = new Set();
  const superContextStack = [];
  const maxLoopFixpointPasses = countFileLatticeBounds(sf);
  let stateVersion = 0;

  function getBucketEntries(bindingKey) {
    const bucket = bindingStore.get(bindingKey);
    return bucket ? [...bucket.values()] : [];
  }

  function unionValues(bindingKey, entries) {
    if (!bindingKey || !entries || entries.length === 0) return;
    let bucket = bindingStore.get(bindingKey);
    if (!bucket) {
      bucket = new Map();
      bindingStore.set(bindingKey, bucket);
    }
    for (const entry of entries) {
      if (!bucket.has(entry.key)) {
        bucket.set(entry.key, entry);
        stateVersion += 1;
      }
    }
  }

  function registerHoistedScopeDeclarations(
    statements,
    scopeEnv,
    { shadowNames = true, hoistFuncValues = true } = {},
  ) {
    const varEnv = findVarScopeEnv(scopeEnv);
    for (const st of statements) {
      if (ts.isFunctionDeclaration(st) && st.name) {
        const key = `lex:${scopeEnv.ownerKey}:${st.name.text}`;
        if (shadowNames) scopeEnv.shadowed.add(st.name.text);
        scopeEnv.bindings.set(st.name.text, key);
        if (hoistFuncValues) {
          unionValues(key, [makeTargetEntry('fn', st, scopeEnv)]);
        }
      } else if (ts.isClassDeclaration(st) && st.name) {
        const key = `lex:${scopeEnv.ownerKey}:${st.name.text}`;
        if (shadowNames) scopeEnv.shadowed.add(st.name.text);
        scopeEnv.bindings.set(st.name.text, key);
      } else if (ts.isVariableStatement(st)) {
        const isLexical =
          (st.declarationList.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0;
        const targetEnv = isLexical ? scopeEnv : varEnv;
        for (const decl of st.declarationList.declarations) {
          const idents = [];
          collectBindingIdentifiers(decl.name, idents);
          for (const id of idents) {
            const key = isLexical
              ? `lex:${scopeEnv.ownerKey}:${id.text}`
              : `var:${varEnv.ownerKey}:${id.text}`;
            // Hoist `var` names for shadowing & persistent binding keys ONLY — NEVER pre-install
            // `var` initializers before execution actually reaches the VariableDeclaration!
            if (shadowNames) {
              if (isLexical) {
                scopeEnv.shadowed.add(id.text);
              } else if (varEnv.parent) {
                varEnv.shadowed.add(id.text);
              }
            }
            if (!targetEnv.bindings.has(id.text)) {
              targetEnv.bindings.set(id.text, key);
            }
          }
        }
      }
    }
  }

  function hoistNestedVarBindings(nodeOrStatements, varEnv, { shadowNames = true } = {}) {
    const isSeparateBodyEnv = varEnv.ownerKey.startsWith('body:');
    const visit = (n) => {
      if (!n) return;
      if (
        ts.isFunctionDeclaration(n) ||
        ts.isFunctionExpression(n) ||
        ts.isArrowFunction(n) ||
        ts.isMethodDeclaration(n) ||
        ts.isGetAccessorDeclaration(n) ||
        ts.isSetAccessorDeclaration(n) ||
        ts.isConstructorDeclaration(n) ||
        ts.isClassStaticBlockDeclaration(n) ||
        ts.isClassDeclaration(n) ||
        ts.isClassExpression(n)
      ) {
        return;
      }
      if (
        ts.isVariableDeclarationList(n) &&
        (n.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0
      ) {
        for (const decl of n.declarations) {
          const idents = [];
          collectBindingIdentifiers(decl.name, idents);
          for (const id of idents) {
            const key = `var:${varEnv.ownerKey}:${id.text}`;
            if (shadowNames && varEnv.parent) {
              varEnv.shadowed.add(id.text);
            }
            if (!varEnv.bindings.has(id.text)) {
              varEnv.bindings.set(id.text, key);
              // ECMA-262 §10.2.11 step 28: in a separate body VariableEnvironment, a body
              // `var` redeclaring a parameter gets its OWN binding key initialized with the
              // parameter's current value (so later body writes never mutate the param!).
              if (isSeparateBodyEnv && varEnv.parent?.bindings.has(id.text)) {
                const paramKey = varEnv.parent.bindings.get(id.text);
                unionValues(key, getBucketEntries(paramKey));
              }
            }
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    if (Array.isArray(nodeOrStatements)) {
      for (const st of nodeOrStatements) visit(st);
    } else {
      visit(nodeOrStatements);
    }
  }

  const rootEnv = createScopeEnv(null, { isVarScope: true, ownerKey: 'module' });
  registerHoistedScopeDeclarations(sf.statements, rootEnv, { shadowNames: false });
  hoistNestedVarBindings(sf.statements, rootEnv, { shadowNames: false });

  function recordViolation(node, source, identifierOverride = null) {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    const ident = identifierOverride || node.text;
    const key = `${line}:${ident}:${source}`;
    if (violationKeys.has(key)) return;
    violationKeys.add(key);
    violations.push({
      file: relPath,
      line,
      identifier: ident,
      source,
    });
  }

  function runLoopFixpoint(loopNode, walkIteration) {
    for (let pass = 0; pass < maxLoopFixpointPasses; pass += 1) {
      const before = stateVersion;
      walkIteration();
      if (stateVersion === before) return;
    }
    const [firstIdent, firstSource] = cyclicImports.entries().next().value;
    recordViolation(loopNode, firstSource, firstIdent);
  }

  function resolveObjectPropertyValues(objEntries, propName, visitedReturnFns, visitedObjs) {
    if (!propName || objEntries.length === 0) return [];
    const results = [];
    for (const objEntry of objEntries) {
      const visitKey = `${objEntry.key}#${propName}`;
      if (objEntry.kind !== 'obj' || visitedObjs.has(visitKey)) continue;
      visitedObjs.add(visitKey);
      for (const prop of objEntry.node.properties) {
        if (ts.isSpreadAssignment(prop)) {
          const nested = resolveValueTargets(
            prop.expression,
            objEntry.declEnv,
            visitedReturnFns,
            visitedObjs,
          ).filter((e) => e.kind === 'obj');
          results.push(
            ...resolveObjectPropertyValues(nested, propName, visitedReturnFns, visitedObjs),
          );
          continue;
        }
        const key = getStaticPropertyKey(prop.name);
        if (key !== propName) continue;
        if (ts.isMethodDeclaration(prop)) {
          results.push(makeTargetEntry('fn', prop, objEntry.declEnv));
        } else if (ts.isPropertyAssignment(prop)) {
          results.push(
            ...resolveValueTargets(
              prop.initializer,
              objEntry.declEnv,
              visitedReturnFns,
              visitedObjs,
            ),
          );
        } else if (ts.isShorthandPropertyAssignment(prop)) {
          results.push(
            ...resolveValueTargets(prop.name, objEntry.declEnv, visitedReturnFns, visitedObjs),
          );
        }
      }
    }
    return dedupeTargetEntries(results);
  }

  function collectReturnedValues(fnEntry, visitedReturnFns, visitedObjs) {
    if (visitedReturnFns.has(fnEntry.key) || !fnEntry.node?.body) return [];
    visitedReturnFns.add(fnEntry.key);
    const fn = fnEntry.node;
    const fnEnv = createScopeEnv(fnEntry.declEnv, {
      isVarScope: true,
      ownerKey: `${fn.pos}:${fn.end}`,
    });
    if ((ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn)) && fn.name) {
      fnEnv.shadowed.add(fn.name.text);
      fnEnv.bindings.set(fn.name.text, `self:${fn.pos}:${fn.end}`);
    }
    for (const param of fn.parameters || []) {
      const idents = [];
      collectBindingIdentifiers(param.name, idents);
      for (const id of idents) {
        fnEnv.shadowed.add(id.text);
        fnEnv.bindings.set(id.text, `param:${id.pos}:${id.end}`);
      }
    }
    if (!ts.isBlock(fn.body)) {
      return resolveValueTargets(fn.body, fnEnv, visitedReturnFns, visitedObjs);
    }
    const bodyVarEnv = createBodyVarEnv(fnEnv, fn);
    hoistNestedVarBindings(fn.body, bodyVarEnv, { shadowNames: true });
    const returned = [];
    const scanBlock = (blockNode, parentEnv) => {
      const bEnv = createScopeEnv(parentEnv, { ownerKey: `${blockNode.pos}:${blockNode.end}` });
      registerHoistedScopeDeclarations(blockNode.statements, bEnv, {
        shadowNames: true,
        hoistFuncValues: false,
      });
      const scanNode = (n) => {
        if (!n) return;
        if (
          ts.isFunctionDeclaration(n) ||
          ts.isFunctionExpression(n) ||
          ts.isArrowFunction(n) ||
          ts.isMethodDeclaration(n) ||
          ts.isGetAccessorDeclaration(n) ||
          ts.isSetAccessorDeclaration(n) ||
          ts.isConstructorDeclaration(n) ||
          ts.isClassDeclaration(n) ||
          ts.isClassExpression(n)
        ) {
          return;
        }
        if (ts.isReturnStatement(n)) {
          if (n.expression) {
            returned.push(
              ...resolveValueTargets(n.expression, bEnv, visitedReturnFns, visitedObjs),
            );
          }
          return;
        }
        if (ts.isBlock(n)) {
          scanBlock(n, bEnv);
          return;
        }
        ts.forEachChild(n, scanNode);
      };
      for (const st of blockNode.statements) scanNode(st);
    };
    scanBlock(fn.body, bodyVarEnv);
    return dedupeTargetEntries(returned);
  }

  function resolveValueTargets(expr, env, visitedReturnFns = new Set(), visitedObjs = new Set()) {
    if (!expr) return [];
    if (ts.isParenthesizedExpression(expr)) {
      return resolveValueTargets(expr.expression, env, visitedReturnFns, visitedObjs);
    }
    if (ts.isBinaryExpression(expr)) {
      const op = expr.operatorToken.kind;
      if (op === ts.SyntaxKind.CommaToken || op === ts.SyntaxKind.EqualsToken) {
        return resolveValueTargets(expr.right, env, visitedReturnFns, visitedObjs);
      }
      if (
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken ||
        op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.QuestionQuestionEqualsToken ||
        op === ts.SyntaxKind.BarBarEqualsToken ||
        op === ts.SyntaxKind.AmpersandAmpersandEqualsToken
      ) {
        return dedupeTargetEntries([
          ...resolveValueTargets(expr.left, env, visitedReturnFns, visitedObjs),
          ...resolveValueTargets(expr.right, env, visitedReturnFns, visitedObjs),
        ]);
      }
      return [];
    }
    if (ts.isConditionalExpression(expr)) {
      return dedupeTargetEntries([
        ...resolveValueTargets(expr.whenTrue, env, visitedReturnFns, visitedObjs),
        ...resolveValueTargets(expr.whenFalse, env, visitedReturnFns, visitedObjs),
      ]);
    }
    if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) {
      return [makeTargetEntry('fn', expr, env)];
    }
    if (ts.isClassExpression(expr)) {
      return [makeTargetEntry('cls', expr, env)];
    }
    if (ts.isObjectLiteralExpression(expr)) {
      return [makeTargetEntry('obj', expr, env)];
    }
    if (ts.isIdentifier(expr)) {
      const key = lookupBindingKey(env, expr.text);
      return key ? getBucketEntries(key) : [];
    }
    if (ts.isPropertyAccessExpression(expr)) {
      const objTargets = resolveValueTargets(
        expr.expression,
        env,
        visitedReturnFns,
        visitedObjs,
      ).filter((e) => e.kind === 'obj');
      return resolveObjectPropertyValues(objTargets, expr.name.text, visitedReturnFns, visitedObjs);
    }
    if (ts.isElementAccessExpression(expr)) {
      const { callee: keyExpr } = unwrapCalleeWithSideEffects(expr.argumentExpression);
      const staticKey =
        keyExpr &&
        (ts.isStringLiteral(keyExpr) ||
          ts.isNoSubstitutionTemplateLiteral(keyExpr) ||
          ts.isNumericLiteral(keyExpr))
          ? keyExpr.text
          : null;
      if (!staticKey) return [];
      const objTargets = resolveValueTargets(
        expr.expression,
        env,
        visitedReturnFns,
        visitedObjs,
      ).filter((e) => e.kind === 'obj');
      return resolveObjectPropertyValues(objTargets, staticKey, visitedReturnFns, visitedObjs);
    }
    if (ts.isCallExpression(expr)) {
      const callTarget = resolveCallTargets(expr, env, visitedReturnFns, visitedObjs);
      const returned = [];
      for (const fnEntry of callTarget.entries) {
        returned.push(...collectReturnedValues(fnEntry, visitedReturnFns, visitedObjs));
      }
      return dedupeTargetEntries(returned);
    }
    return [];
  }

  function resolveCallTargets(
    callExpr,
    env,
    visitedReturnFns = new Set(),
    visitedObjs = new Set(),
  ) {
    const { callee } = unwrapCalleeWithSideEffects(callExpr.expression);
    if (!callee) return { entries: [], mode: 'direct' };

    if (
      ts.isPropertyAccessExpression(callee) &&
      (callee.name.text === 'call' || callee.name.text === 'apply')
    ) {
      const innerEntries = resolveValueTargets(
        callee.expression,
        env,
        visitedReturnFns,
        visitedObjs,
      ).filter((e) => e.kind === 'fn');
      if (innerEntries.length > 0) {
        return { entries: innerEntries, mode: callee.name.text };
      }
    }
    return {
      entries: resolveValueTargets(callee, env, visitedReturnFns, visitedObjs).filter(
        (e) => e.kind === 'fn',
      ),
      mode: 'direct',
    };
  }

  function extractCallArgsForCall(node, mode) {
    const rawArgs = [...(node.arguments || [])];
    if (mode === 'apply') {
      if (rawArgs.length < 2) return [];
      const { callee } = unwrapCalleeWithSideEffects(rawArgs[1]);
      if (callee && ts.isArrayLiteralExpression(callee)) {
        return flattenCallArgs([...callee.elements]);
      }
      return null;
    }
    if (mode === 'call') {
      return flattenCallArgs(rawArgs.slice(1));
    }
    return flattenCallArgs(rawArgs);
  }

  function walkBindingPatternExtras(nameNode, env) {
    if (!nameNode) return;
    if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
      for (const el of nameNode.elements) {
        if (ts.isOmittedExpression(el)) continue;
        if (el.propertyName && ts.isComputedPropertyName(el.propertyName)) {
          walk(el.propertyName.expression, env);
        }
        if (el.initializer) walk(el.initializer, env);
        walkBindingPatternExtras(el.name, env);
      }
    }
  }

  /**
   * Sound syntactic `super(...)` call detector for derived class constructors:
   *   - Returns `true` if `ctor` is absent (implicit `super()`) OR if ANY `super(...)`
   *     call expression appears inside the constructor's parameters, binding patterns,
   *     body, or nested arrow functions.
   *   - Stops at nested classes and non-arrow functions (neither can invoke the outer
   *     constructor's `super(...)`), and ignores non-call `super.prop` / `super[k]` reads.
   */
  function constructorInvokesSuper(ctor) {
    if (!ctor || !ctor.body) return true;
    let found = false;
    const scan = (n) => {
      if (found || !n) return;
      if (
        ts.isClassDeclaration(n) ||
        ts.isClassExpression(n) ||
        ts.isFunctionDeclaration(n) ||
        ts.isFunctionExpression(n)
      ) {
        return;
      }
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.SuperKeyword) {
        found = true;
        return;
      }
      ts.forEachChild(n, scan);
    };
    for (const param of ctor.parameters || []) scan(param);
    scan(ctor.body);
    return found;
  }

  /**
   * ECMA-262 §10.2.11 `ContainsExpression(FormalParameters)`: returns true iff any parameter
   * has a default initializer, nested binding-pattern default, or computed property name
   * (bare `...rest` or destructuring without defaults/computed keys does NOT create a
   * separate body VariableEnvironment).
   */
  function hasParameterExpressions(fn) {
    if (!fn?.parameters?.length) return false;
    let found = false;
    const scanPattern = (node) => {
      if (found || !node) return;
      if (ts.isObjectBindingPattern(node) || ts.isArrayBindingPattern(node)) {
        for (const el of node.elements) {
          if (ts.isOmittedExpression(el)) continue;
          if (el.initializer || (el.propertyName && ts.isComputedPropertyName(el.propertyName))) {
            found = true;
            return;
          }
          scanPattern(el.name);
        }
      }
    };
    for (const param of fn.parameters) {
      if (param.initializer) return true;
      scanPattern(param.name);
      if (found) return true;
    }
    return false;
  }

  /**
   * ECMA-262 §10.2.11: When `ContainsExpression(FormalParameters)` is true, body `var`
   * declarations hoist into a child VariableEnvironment separate from the parameter scope
   * so parameter-default closures never see body `var`s (and body `var` redeclaring a param
   * gets its own key initialized from the param's current value in `hoistNestedVarBindings`).
   */
  function createBodyVarEnv(paramEnv, fn) {
    if (!hasParameterExpressions(fn)) return paramEnv;
    return createScopeEnv(paramEnv, {
      isVarScope: true,
      ownerKey: `body:${fn.pos}:${fn.end}`,
    });
  }

  function captureSuppliedArgTargets(flatArgs, callerEnv) {
    if (!Array.isArray(flatArgs) || !callerEnv) return null;
    const captured = [];
    let seenUnknownSpread = false;
    for (let i = 0; i < flatArgs.length; i += 1) {
      if (flatArgs[i].unknownSpread) {
        seenUnknownSpread = true;
        captured.push([]);
        continue;
      }
      if (!seenUnknownSpread && flatArgs[i].expr) {
        captured.push(resolveValueTargets(flatArgs[i].expr, callerEnv));
      } else {
        captured.push([]);
      }
    }
    return captured;
  }

  function bindCallableParameters(
    fn,
    targetEnv,
    flatArgs,
    callerEnv,
    preCapturedArgTargets = null,
  ) {
    let seenUnknownSpread = false;
    const paramBucketSigs = [];
    for (let idx = 0; idx < fn.parameters.length; idx += 1) {
      const param = fn.parameters[idx];
      if (Array.isArray(flatArgs) && idx < flatArgs.length && flatArgs[idx].unknownSpread) {
        seenUnknownSpread = true;
      }
      const idents = [];
      collectBindingIdentifiers(param.name, idents);
      if (
        !param.dotDotDotToken &&
        ts.isIdentifier(param.name) &&
        Array.isArray(flatArgs) &&
        !seenUnknownSpread &&
        idx < flatArgs.length &&
        flatArgs[idx].expr
      ) {
        const paramKey = `param:${param.name.pos}:${param.name.end}`;
        const suppliedTargets = Array.isArray(preCapturedArgTargets)
          ? preCapturedArgTargets[idx]
          : callerEnv
            ? resolveValueTargets(flatArgs[idx].expr, callerEnv)
            : [];
        unionValues(paramKey, suppliedTargets);
      }
      const initGuardKey = `init:${param.pos}:${param.end}`;
      if (
        param.initializer &&
        !isProvablyNonUndefinedArg(flatArgs, idx) &&
        !activeParamInits.has(initGuardKey)
      ) {
        activeParamInits.add(initGuardKey);
        try {
          walk(param.initializer, targetEnv);
          if (ts.isIdentifier(param.name)) {
            const paramKey = `param:${param.name.pos}:${param.name.end}`;
            unionValues(paramKey, resolveValueTargets(param.initializer, targetEnv));
          }
        } finally {
          activeParamInits.delete(initGuardKey);
        }
      }
      const patGuardKey = `pat:${param.pos}:${param.end}`;
      if (!activeParamInits.has(patGuardKey)) {
        activeParamInits.add(patGuardKey);
        try {
          walkBindingPatternExtras(param.name, targetEnv);
        } finally {
          activeParamInits.delete(patGuardKey);
        }
      }
      for (const id of idents) {
        const paramKey = `param:${id.pos}:${id.end}`;
        targetEnv.shadowed.add(id.text);
        targetEnv.bindings.set(id.text, paramKey);
        paramBucketSigs.push(
          `${paramKey}=[${getBucketEntries(paramKey)
            .map((e) => e.key)
            .sort()
            .join(',')}]`,
        );
      }
    }
    return paramBucketSigs.join(';');
  }

  /**
   * Walk synchronous execution of ANY invoked local function, arrow, method, `async function`,
   * or `function*` generator in its DECLARATION scope `declEnv`:
   *   - ALWAYS binds arguments into persistent param buckets & walks non-suppressed parameter
   *     defaults BEFORE checking the body recursion guard (catches recursive default reads
   *     like `function f(x = bVal) { if (x === 1) f(); } f(1)`!).
   *   - Conservatively walks the ENTIRE body in full (including invoked generator bodies).
   */
  function walkExecutedFunction(fn, declEnv, { flatArgs = null, callerEnv = null } = {}) {
    if (!fn || !fn.body) return;
    const fnEnv = createScopeEnv(declEnv, { isVarScope: true, ownerKey: `${fn.pos}:${fn.end}` });
    if ((ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn)) && fn.name) {
      const selfKey = `self:${fn.pos}:${fn.end}`;
      fnEnv.shadowed.add(fn.name.text);
      fnEnv.bindings.set(fn.name.text, selfKey);
      unionValues(selfKey, [makeTargetEntry('fn', fn, declEnv)]);
    }
    const paramSig = bindCallableParameters(fn, fnEnv, flatArgs, callerEnv);
    const bodyVarEnv = createBodyVarEnv(fnEnv, fn);
    hoistNestedVarBindings(fn.body, bodyVarEnv, { shadowNames: true });
    const bodyKey = `fn:${fn.pos}:${fn.end}:${paramSig}`;
    if (activeBodies.has(bodyKey)) return;
    activeBodies.add(bodyKey);
    try {
      if (ts.isBlock(fn.body)) {
        walkBlock(fn.body, bodyVarEnv);
      } else {
        walk(fn.body, bodyVarEnv);
      }
    } finally {
      activeBodies.delete(bodyKey);
    }
  }

  function runSuperAndDerivedFields(ctx, superFlatArgs, superCallerEnv) {
    ctx.walked = true;
    const { cls, declEnv, clsEnv } = ctx;
    for (const hc of cls.heritageClauses || []) {
      if (hc.token !== ts.SyntaxKind.ExtendsKeyword) continue;
      for (const typeExpr of hc.types) {
        const superTargets = resolveValueTargets(typeExpr.expression, declEnv).filter(
          (e) => e.kind === 'cls',
        );
        for (const superClass of superTargets) {
          walkClassInstantiation(
            superClass.node,
            superClass.declEnv,
            superFlatArgs,
            superCallerEnv,
          );
        }
      }
    }
    for (const member of cls.members) {
      const isStatic = Boolean(
        member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword),
      );
      if (!isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
        walk(member.initializer, clsEnv);
      }
    }
  }

  function walkClassInstantiation(cls, declEnv, flatArgs = null, callerEnv = null) {
    if (!cls) return;
    const hasExtends = Boolean(
      cls.heritageClauses?.some((hc) => hc.token === ts.SyntaxKind.ExtendsKeyword),
    );
    const ctor = cls.members.find((m) => ts.isConstructorDeclaration(m));
    const clsEnv = createScopeEnv(declEnv, { ownerKey: `cls:${cls.pos}:${cls.end}` });
    if (cls.name) {
      const selfKey = `self:${cls.pos}:${cls.end}`;
      clsEnv.shadowed.add(cls.name.text);
      clsEnv.bindings.set(cls.name.text, selfKey);
      unionValues(selfKey, [makeTargetEntry('cls', cls, declEnv)]);
    }

    // ECMA-262 §10.2.2: Base classes (`!hasExtends`) evaluate caller arguments BEFORE
    // entering `[[Construct]]`, then initialize base instance fields BEFORE evaluating
    // constructor parameter defaults and constructor body!
    if (!hasExtends) {
      const preCapturedArgTargets = captureSuppliedArgTargets(flatArgs, callerEnv);
      const fieldsKey = `clsfields:${cls.pos}:${cls.end}`;
      if (!activeBodies.has(fieldsKey)) {
        activeBodies.add(fieldsKey);
        try {
          for (const member of cls.members) {
            const isStatic = Boolean(
              member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword),
            );
            if (!isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
              walk(member.initializer, clsEnv);
            }
          }
        } finally {
          activeBodies.delete(fieldsKey);
        }
      }
      if (ctor && ctor.body) {
        const ctorEnv = createScopeEnv(clsEnv, {
          isVarScope: true,
          ownerKey: `${ctor.pos}:${ctor.end}`,
        });
        const paramSig = bindCallableParameters(
          ctor,
          ctorEnv,
          flatArgs,
          callerEnv,
          preCapturedArgTargets,
        );
        const ctorBodyVarEnv = createBodyVarEnv(ctorEnv, ctor);
        hoistNestedVarBindings(ctor.body, ctorBodyVarEnv, { shadowNames: true });
        const bodyKey = `cls:${cls.pos}:${cls.end}:${paramSig}`;
        if (activeBodies.has(bodyKey)) return;
        activeBodies.add(bodyKey);
        try {
          walkBlock(ctor.body, ctorBodyVarEnv);
        } finally {
          activeBodies.delete(bodyKey);
        }
      }
      return;
    }

    const ctx = { cls, declEnv, clsEnv, walked: false };
    let ctorBodyVarEnv = null;
    let paramSig = '';
    if (ctor && ctor.body) {
      superContextStack.push(ctx);
    }
    try {
      if (ctor && ctor.body) {
        const ctorEnv = createScopeEnv(clsEnv, {
          isVarScope: true,
          ownerKey: `${ctor.pos}:${ctor.end}`,
        });
        paramSig = bindCallableParameters(ctor, ctorEnv, flatArgs, callerEnv);
        ctorBodyVarEnv = createBodyVarEnv(ctorEnv, ctor);
        hoistNestedVarBindings(ctor.body, ctorBodyVarEnv, { shadowNames: true });
      }
      const bodyKey = `cls:${cls.pos}:${cls.end}:${paramSig}`;
      if (activeBodies.has(bodyKey)) return;
      activeBodies.add(bodyKey);
      try {
        if (!ctor || !ctor.body) {
          // Implicit `constructor(...args) { super(...args); }`: forward args directly to Base!
          runSuperAndDerivedFields(ctx, flatArgs, callerEnv);
          return;
        }

        // Explicit derived constructor: trigger superclass ctor + fields at actual `super(...)`
        // call site so statements before `super()` execute first; fall back conservatively if
        // syntactic `super(...)` exists inside a pattern not directly executed during the walk.
        walkBlock(ctor.body, ctorBodyVarEnv);
        if (!ctx.walked && constructorInvokesSuper(ctor)) {
          runSuperAndDerivedFields(ctx, null, null);
        }
      } finally {
        activeBodies.delete(bodyKey);
      }
    } finally {
      if (ctor && ctor.body) {
        superContextStack.pop();
      }
    }
  }

  function walkBlock(blockNode, parentEnv) {
    const blockEnv = createScopeEnv(parentEnv, { ownerKey: `${blockNode.pos}:${blockNode.end}` });
    registerHoistedScopeDeclarations(blockNode.statements, blockEnv, { shadowNames: true });
    for (const st of blockNode.statements) {
      walk(st, blockEnv);
    }
  }

  function walkClassDefinition(node, env) {
    if (node.heritageClauses) {
      for (const hc of node.heritageClauses) {
        if (hc.token === ts.SyntaxKind.ExtendsKeyword) {
          for (const typeExpr of hc.types) {
            walk(typeExpr.expression, env);
          }
        }
      }
    }
    if (ts.isClassDeclaration(node) && node.name) {
      const bindingKey = lookupBindingKey(env, node.name.text);
      if (bindingKey) {
        unionValues(bindingKey, [makeTargetEntry('cls', node, env)]);
      }
    }
    const clsEnv = createScopeEnv(env, { ownerKey: `clsdef:${node.pos}:${node.end}` });
    if (node.name) {
      const selfKey = `self:${node.pos}:${node.end}`;
      clsEnv.shadowed.add(node.name.text);
      clsEnv.bindings.set(node.name.text, selfKey);
      unionValues(selfKey, [makeTargetEntry('cls', node, env)]);
    }
    for (const member of node.members) {
      if (member.name && ts.isComputedPropertyName(member.name)) {
        walk(member.name.expression, clsEnv);
      }
      const isStatic = Boolean(
        member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword),
      );
      if (ts.isClassStaticBlockDeclaration(member)) {
        walkBlock(member.body, clsEnv);
      } else if (isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
        walk(member.initializer, clsEnv);
      }
    }
  }

  function walk(node, env) {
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
        walk(node.name.expression, env);
      }
      return;
    }

    if (ts.isPropertyAssignment(node)) {
      if (ts.isComputedPropertyName(node.name)) {
        walk(node.name.expression, env);
      }
      walk(node.initializer, env);
      return;
    }

    if (ts.isShorthandPropertyAssignment(node)) {
      walk(node.name, env);
      if (node.objectAssignmentInitializer) {
        walk(node.objectAssignmentInitializer, env);
      }
      return;
    }

    if (ts.isVariableDeclaration(node)) {
      if (node.initializer) {
        walk(node.initializer, env);
        if (ts.isIdentifier(node.name)) {
          const declFlags = node.parent?.flags || 0;
          const isVarDecl =
            (declFlags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0 &&
            ts.isVariableDeclarationList(node.parent);
          const bindEnv = isVarDecl ? findVarScopeEnv(env) : env;
          let bindingKey = bindEnv.bindings.get(node.name.text);
          if (!bindingKey) {
            bindingKey = isVarDecl
              ? `var:${bindEnv.ownerKey}:${node.name.text}`
              : `lex:${bindEnv.ownerKey}:${node.name.text}`;
            bindEnv.bindings.set(node.name.text, bindingKey);
          }
          unionValues(bindingKey, resolveValueTargets(node.initializer, env));
        }
        walkBindingPatternExtras(node.name, env);
      } else {
        walkBindingPatternExtras(node.name, env);
      }
      return;
    }

    // Destructuring assignment (`[x = f()] = rhs` / `({ a = f() } = rhs)`):
    // evaluate RHS FIRST, then LHS defaults!
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      (ts.isArrayLiteralExpression(node.left) || ts.isObjectLiteralExpression(node.left))
    ) {
      walk(node.right, env);
      walk(node.left, env);
      return;
    }

    // Reassignment (`=`, `??=`, `||=`, `&&=`) UNIONS local targets into the variable's
    // persistent 0-CFA bucket (never erases targets from untaken branches!).
    if (
      ts.isBinaryExpression(node) &&
      isValueAssignmentOp(node.operatorToken.kind) &&
      ts.isIdentifier(node.left)
    ) {
      walk(node.left, env);
      walk(node.right, env);
      const targets = resolveValueTargets(node.right, env);
      if (targets.length > 0) {
        let bindingKey = lookupBindingKey(env, node.left.text);
        if (!bindingKey) {
          const varEnv = findVarScopeEnv(env);
          bindingKey = `var:${varEnv.ownerKey}:${node.left.text}`;
          varEnv.bindings.set(node.left.text, bindingKey);
        }
        unionValues(bindingKey, targets);
      }
      return;
    }

    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      walkClassDefinition(node, env);
      return;
    }

    if (ts.isCallExpression(node)) {
      // Explicit `super(...)` inside a derived constructor: evaluate args, then immediately
      // run superclass constructor (with forwarded args) and derived instance fields!
      if (node.expression.kind === ts.SyntaxKind.SuperKeyword) {
        for (const arg of node.arguments || []) walk(arg, env);
        if (superContextStack.length > 0) {
          const ctx = superContextStack[superContextStack.length - 1];
          runSuperAndDerivedFields(ctx, flattenCallArgs([...(node.arguments || [])]), env);
        }
        return;
      }

      // Exact JS evaluation order:
      //   1. Evaluate callee expression (e.g. `(f = () => bVal, f)()`)
      //   2. Snapshot callee targets BEFORE walking call arguments (`safe(safe = () => bVal)`)
      //   3. Evaluate call arguments
      //   4. Invoke snapshotted targets
      walk(node.expression, env);
      const target = resolveCallTargets(node, env);
      for (const arg of node.arguments || []) walk(arg, env);
      if (target.entries.length > 0) {
        const flatArgs = extractCallArgsForCall(node, target.mode);
        for (const entry of target.entries) {
          walkExecutedFunction(entry.node, entry.declEnv, {
            flatArgs,
            callerEnv: env,
          });
        }
      }
      return;
    }

    if (ts.isNewExpression(node)) {
      walk(node.expression, env);
      const targets = resolveValueTargets(node.expression, env);
      for (const arg of node.arguments || []) walk(arg, env);
      const flatArgs = flattenCallArgs([...(node.arguments || [])]);
      for (const entry of targets) {
        if (entry.kind === 'cls') {
          walkClassInstantiation(entry.node, entry.declEnv, flatArgs, env);
        } else if (entry.kind === 'fn') {
          walkExecutedFunction(entry.node, entry.declEnv, {
            flatArgs,
            callerEnv: env,
          });
        }
      }
      return;
    }

    if (ts.isTaggedTemplateExpression(node)) {
      walk(node.tag, env);
      const fnTargets = resolveValueTargets(node.tag, env).filter((e) => e.kind === 'fn');
      walk(node.template, env);
      for (const fnEntry of fnTargets) {
        walkExecutedFunction(fnEntry.node, fnEntry.declEnv, {
          flatArgs: null,
          callerEnv: env,
        });
      }
      return;
    }

    if (ts.isBlock(node)) {
      walkBlock(node, env);
      return;
    }

    if (ts.isForStatement(node)) {
      const loopEnv = createScopeEnv(env, { ownerKey: `for:${node.pos}:${node.end}` });
      if (node.initializer && ts.isVariableDeclarationList(node.initializer)) {
        const isLexical = (node.initializer.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0;
        const bindEnv = isLexical ? loopEnv : findVarScopeEnv(loopEnv);
        for (const decl of node.initializer.declarations) {
          const idents = [];
          collectBindingIdentifiers(decl.name, idents);
          for (const id of idents) {
            const key = isLexical
              ? `lex:${loopEnv.ownerKey}:${id.text}`
              : `var:${bindEnv.ownerKey}:${id.text}`;
            if (isLexical) {
              loopEnv.shadowed.add(id.text);
            } else if (bindEnv.parent) {
              bindEnv.shadowed.add(id.text);
            }
            if (!bindEnv.bindings.has(id.text)) {
              bindEnv.bindings.set(id.text, key);
            }
          }
        }
      }
      if (node.initializer) walk(node.initializer, loopEnv);
      runLoopFixpoint(node, () => {
        if (node.condition) walk(node.condition, loopEnv);
        walk(node.statement, loopEnv);
        if (node.incrementor) walk(node.incrementor, loopEnv);
      });
      return;
    }

    if (ts.isWhileStatement(node)) {
      runLoopFixpoint(node, () => {
        walk(node.expression, env);
        walk(node.statement, env);
      });
      return;
    }

    if (ts.isDoStatement(node)) {
      runLoopFixpoint(node, () => {
        walk(node.statement, env);
        walk(node.expression, env);
      });
      return;
    }

    if (ts.isForInStatement(node) || ts.isForOfStatement(node)) {
      const loopEnv = createScopeEnv(env, { ownerKey: `forx:${node.pos}:${node.end}` });
      if (ts.isVariableDeclarationList(node.initializer)) {
        const isLexical = (node.initializer.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0;
        const bindEnv = isLexical ? loopEnv : findVarScopeEnv(loopEnv);
        for (const decl of node.initializer.declarations) {
          const idents = [];
          collectBindingIdentifiers(decl.name, idents);
          for (const id of idents) {
            const key = isLexical
              ? `lex:${loopEnv.ownerKey}:${id.text}`
              : `var:${bindEnv.ownerKey}:${id.text}`;
            if (isLexical) {
              loopEnv.shadowed.add(id.text);
            } else if (bindEnv.parent) {
              bindEnv.shadowed.add(id.text);
            }
            if (!bindEnv.bindings.has(id.text)) {
              bindEnv.bindings.set(id.text, key);
            }
          }
        }
      }
      walk(node.expression, env);
      runLoopFixpoint(node, () => {
        walk(node.initializer, loopEnv);
        walk(node.statement, loopEnv);
      });
      return;
    }

    if (ts.isCatchClause(node)) {
      const catchEnv = createScopeEnv(env, { ownerKey: `catch:${node.pos}:${node.end}` });
      if (node.variableDeclaration) {
        walkBindingPatternExtras(node.variableDeclaration.name, catchEnv);
        const idents = [];
        collectBindingIdentifiers(node.variableDeclaration.name, idents);
        for (const id of idents) {
          catchEnv.shadowed.add(id.text);
          catchEnv.bindings.set(id.text, `lex:${catchEnv.ownerKey}:${id.text}`);
        }
      }
      walkBlock(node.block, catchEnv);
      return;
    }

    if (ts.isSwitchStatement(node)) {
      walk(node.expression, env);
      const switchEnv = createScopeEnv(env, { ownerKey: `switch:${node.pos}:${node.end}` });
      for (const clause of node.caseBlock.clauses) {
        registerHoistedScopeDeclarations(clause.statements, switchEnv, { shadowNames: true });
      }
      for (const clause of node.caseBlock.clauses) {
        if (ts.isCaseClause(clause)) walk(clause.expression, switchEnv);
        for (const st of clause.statements) {
          walk(st, switchEnv);
        }
      }
      return;
    }

    if (ts.isIdentifier(node)) {
      if (
        isIdentifierReference(node) &&
        cyclicImports.has(node.text) &&
        !isNameShadowed(env, node.text)
      ) {
        recordViolation(node, cyclicImports.get(node.text));
      }
      return;
    }

    ts.forEachChild(node, (child) => {
      walk(child, env);
    });
  }

  for (const st of sf.statements) {
    walk(st, rootEnv);
  }

  return violations;
}

// ============================================================================
// Strict Ratchet Schema Validation & Graph Analysis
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
  if (!isSortedUniqueStringArray(ratchet.cycleNodes)) {
    errors.push('cycleNodes must be a sorted, duplicate-free array of non-empty strings');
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

  // Bidirectional consistency: cycleNodes MUST equal exact sorted set of endpoints in cycleEdges
  if (Array.isArray(ratchet.cycleEdges) && Array.isArray(ratchet.cycleNodes)) {
    const endpointSet = new Set();
    for (const edge of ratchet.cycleEdges) {
      const parts = typeof edge === 'string' ? edge.split(' -> ') : [];
      if (parts.length !== 2 || !parts[0] || !parts[1]) {
        errors.push(`malformed cycleEdge: '${String(edge)}'`);
      } else {
        endpointSet.add(parts[0]);
        endpointSet.add(parts[1]);
      }
    }
    const expectedNodes = [...endpointSet].sort(lexCompare);
    if (
      ratchet.cycleNodes.length !== expectedNodes.length ||
      ratchet.cycleNodes.some((n, idx) => n !== expectedNodes[idx])
    ) {
      errors.push('cycleNodes must equal the exact sorted set of endpoints in cycleEdges');
    }
  }

  // Validate elementaryCyclesMode / elementaryCycleCount / elementaryCyclesSha256 consistency
  if (ratchet.elementaryCyclesMode === 'exact') {
    if (!Number.isInteger(ratchet.elementaryCycleCount) || ratchet.elementaryCycleCount < 0) {
      errors.push("elementaryCycleCount must be a non-negative integer in 'exact' mode");
    } else if (
      Array.isArray(ratchet.cycles) &&
      ratchet.elementaryCycleCount !== ratchet.cycles.length
    ) {
      errors.push(
        `elementaryCycleCount (${ratchet.elementaryCycleCount}) must equal cycles.length (${ratchet.cycles.length}) in 'exact' mode`,
      );
    }
    if (
      typeof ratchet.elementaryCyclesSha256 !== 'string' ||
      !SHA256_HEX_RE.test(ratchet.elementaryCyclesSha256)
    ) {
      errors.push("elementaryCyclesSha256 must be a 64-char hex SHA-256 in 'exact' mode");
    } else if (Array.isArray(ratchet.cycles)) {
      const exactHash = createHash('sha256');
      for (const cyc of ratchet.cycles) exactHash.update(`${cyc}\n`);
      const expectedSha = exactHash.digest('hex');
      if (ratchet.elementaryCyclesSha256 !== expectedSha) {
        errors.push("elementaryCyclesSha256 does not match ratchet.cycles in 'exact' mode");
      }
    }
  } else if (ratchet.elementaryCyclesMode === 'edge-closure-with-witnesses') {
    const bothNull =
      ratchet.elementaryCycleCount === null && ratchet.elementaryCyclesSha256 === null;
    if (!bothNull) {
      if (!Number.isInteger(ratchet.elementaryCycleCount) || ratchet.elementaryCycleCount <= 0) {
        errors.push(
          "elementaryCycleCount must be a positive integer or null (capped) in 'edge-closure-with-witnesses' mode",
        );
      } else if (
        Array.isArray(ratchet.cycles) &&
        ratchet.elementaryCycleCount < ratchet.cycles.length
      ) {
        errors.push(
          `elementaryCycleCount (${ratchet.elementaryCycleCount}) cannot be smaller than witness cycles.length (${ratchet.cycles.length})`,
        );
      }
      if (
        typeof ratchet.elementaryCyclesSha256 !== 'string' ||
        !SHA256_HEX_RE.test(ratchet.elementaryCyclesSha256)
      ) {
        errors.push(
          'elementaryCyclesSha256 must be a 64-char hex SHA-256 when elementaryCycleCount is non-null (or both null if capped)',
        );
      }
    }
  }

  if (Array.isArray(ratchet.cycleEdges) && Array.isArray(ratchet.cycles)) {
    if (ratchet.cycleEdges.length === 0) {
      if (ratchet.cycles.length !== 0) errors.push('cycles must be empty when cycleEdges is empty');
      if (ratchet.elementaryCycleCount !== 0) {
        errors.push('elementaryCycleCount must be 0 when cycleEdges is empty');
      }
      if (ratchet.elementaryCyclesMode !== 'exact') {
        errors.push("elementaryCyclesMode must be 'exact' when cycleEdges is empty");
      }
    } else {
      if (ratchet.cycles.length === 0) {
        errors.push('cycles must be non-empty when cycleEdges is non-empty');
      }
      const edgeSet = new Set(ratchet.cycleEdges);
      const coveredEdges = new Set();
      for (const cyc of ratchet.cycles) {
        const edges = cycleEdgesOfFormattedCycle(cyc);
        if (edges.length === 0) {
          errors.push(`malformed cycle entry: '${cyc}'`);
          continue;
        }
        for (const edge of edges) {
          coveredEdges.add(edge);
          if (!edgeSet.has(edge)) {
            errors.push(`cycle '${cyc}' references edge '${edge}' absent from ratchet.cycleEdges`);
          }
        }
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
  { requireCoreLeaves = false, baseRatchet = null, hasBaseRatchet = false } = {},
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
  if (hasBaseRatchet || baseRatchet !== null) {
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
  const ratchetIntegrityErrors = [];

  if (offendingEdgeSet.size > 0) {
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
    currentSummary = summarizeElementaryCycles(analysis.cyclicSccs, analysis.adj, {
      exactOnly: true,
    });
    const allowedExactCycles = new Set(ratchet.cycles);
    if (currentSummary.elementaryCyclesMode === 'exact') {
      offendingCycles = currentSummary.cycles.filter((cyc) => !allowedExactCycles.has(cyc));
      if (
        currentSummary.elementaryCycleCount !== currentSummary.cycles.length ||
        currentSummary.elementaryCycleCount > ratchet.elementaryCycleCount
      ) {
        ratchetIntegrityErrors.push(
          `exact elementaryCycleCount mismatch (live=${currentSummary.elementaryCycleCount}, baseline=${ratchet.elementaryCycleCount})`,
        );
      }
      if (
        retiredCycleEdges.length === 0 &&
        (currentSummary.elementaryCycleCount !== ratchet.elementaryCycleCount ||
          currentSummary.elementaryCyclesSha256 !== ratchet.elementaryCyclesSha256)
      ) {
        ratchetIntegrityErrors.push(
          `exact baseline digest/count mismatch on unchanged cycleEdges (live=${currentSummary.elementaryCycleCount}/${currentSummary.elementaryCyclesSha256}, baseline=${ratchet.elementaryCycleCount}/${ratchet.elementaryCyclesSha256})`,
        );
      }
    } else {
      offendingCycles = findOffendingElementaryCycles(
        analysis.cyclicSccs,
        analysis.adj,
        offendingEdgeSet,
        allowedExactCycles,
      );
    }
  } else {
    const unchanged = retiredCycleEdges.length === 0;
    if (unchanged) {
      // ALWAYS run bounded live enumeration on unchanged cycleEdges (even if checked-in
      // ratchet claims null count/digest!) so tampering count/digest to null fails on uncapped
      // graphs while truly capped graphs (K_15 -> live null/null) still pass cleanly!
      const liveSummary = summarizeElementaryCycles(analysis.cyclicSccs, analysis.adj, {
        exactOnly: false,
      });
      currentSummary = liveSummary;
      if (
        liveSummary.elementaryCycleCount !== ratchet.elementaryCycleCount ||
        liveSummary.elementaryCyclesSha256 !== ratchet.elementaryCyclesSha256
      ) {
        ratchetIntegrityErrors.push(
          `ratchet elementaryCycleCount/digest mismatch on unchanged cycleEdges (live=${liveSummary.elementaryCycleCount}/${liveSummary.elementaryCyclesSha256}, baseline=${ratchet.elementaryCycleCount}/${ratchet.elementaryCyclesSha256})`,
        );
      }
    } else {
      const witnesses = computeShortestWitnessCycles(analysis.cyclicSccs, analysis.adj);
      currentSummary = {
        elementaryCyclesMode: 'edge-closure-with-witnesses',
        elementaryCycleCount: null,
        elementaryCyclesSha256: null,
        cycles: witnesses,
      };
    }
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
    ratchetIntegrityErrors.length === 0 &&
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
    schemaErrors: ratchetIntegrityErrors,
    baseRatchetViolations,
    unresolvedImports: analysis.unresolvedImports,
    baseline: {
      cycleNodeCount: ratchet.cycleNodes.length,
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

function loadStrictBaseRatchet(opts) {
  if (opts.baseRatchet && opts.baseGitRef) {
    return {
      error: '--base-ratchet and --base-git-ref are mutually exclusive',
      baseRatchet: null,
      hasBaseRatchet: false,
    };
  }

  if (opts.baseRatchet) {
    if (!existsSync(opts.baseRatchet)) {
      return {
        error: `missing base ratchet ${opts.baseRatchet}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(opts.baseRatchet, 'utf8'));
    } catch (err) {
      return {
        error: `invalid JSON in base ratchet ${opts.baseRatchet}: ${err.message}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    const baseErrors = validateRatchetDocument(parsed, { requireCoreLeaves: false });
    if (baseErrors.length > 0) {
      return {
        error: `invalid base ratchet ${opts.baseRatchet}: ${baseErrors.join('; ')}`,
        baseRatchet: parsed,
        hasBaseRatchet: true,
      };
    }
    return { error: null, baseRatchet: parsed, hasBaseRatchet: true };
  }

  if (opts.baseGitRef) {
    let gitRoot;
    try {
      gitRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: dirname(opts.ratchet),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch (err) {
      return {
        error: `failed to resolve git repository for --base-git-ref: ${err.message}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    let commitSha;
    try {
      commitSha = execFileSync(
        'git',
        ['rev-parse', '--verify', '--quiet', `${opts.baseGitRef}^{commit}`],
        {
          cwd: gitRoot,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      ).trim();
    } catch {
      return {
        error: `git ref '${opts.baseGitRef}' does not resolve to a commit`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    if (!commitSha) {
      return {
        error: `git ref '${opts.baseGitRef}' resolved to empty commit SHA`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    const realGitRoot = realpathSync(gitRoot);
    const realRatchetDir = realpathSync(dirname(opts.ratchet));
    const realRatchetPath = join(realRatchetDir, basename(opts.ratchet));
    if (!isInsideDir(realGitRoot, realRatchetPath)) {
      return {
        error: `ratchet path ${opts.ratchet} lies outside git repository ${realGitRoot}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    const repoRel = toPosixRel(realGitRoot, realRatchetPath);
    // Strict two-step check: `git ls-tree` MUST exit 0 (never swallow git I/O errors as "absent")!
    let lsOut;
    try {
      lsOut = execFileSync('git', ['ls-tree', '--name-only', commitSha, '--', repoRel], {
        cwd: realGitRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch (err) {
      return {
        error: `git ls-tree failed for ${commitSha}:${repoRel}: ${err.message}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    if (lsOut.length === 0) {
      // Confirmed exit 0 + empty stdout: ratchet did not yet exist at commitSha (initial migration).
      return {
        error: null,
        baseRatchet: null,
        hasBaseRatchet: false,
        initialMigrationAbsent: true,
      };
    }
    let rawBase;
    try {
      rawBase = execFileSync('git', ['show', `${commitSha}:${repoRel}`], {
        cwd: realGitRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      return {
        error: `failed to read ${commitSha}:${repoRel}: ${err.message}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawBase);
    } catch (err) {
      return {
        error: `invalid JSON in ${opts.baseGitRef}:${repoRel}: ${err.message}`,
        baseRatchet: null,
        hasBaseRatchet: true,
      };
    }
    const baseErrors = validateRatchetDocument(parsed, { requireCoreLeaves: false });
    if (baseErrors.length > 0) {
      return {
        error: `invalid base ratchet at ${opts.baseGitRef}:${repoRel}: ${baseErrors.join('; ')}`,
        baseRatchet: parsed,
        hasBaseRatchet: true,
      };
    }
    return { error: null, baseRatchet: parsed, hasBaseRatchet: true };
  }

  return { error: null, baseRatchet: null, hasBaseRatchet: false };
}

function parseCliArgs(argv) {
  const opts = {
    corridor: DEFAULT_CORRIDOR,
    ratchet: DEFAULT_RATCHET,
    baseRatchet: null,
    baseGitRef: null,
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
    else if (arg === '--base-git-ref' && argv[i + 1]) opts.baseGitRef = argv[++i];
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

  // Always load & strictly validate --base-ratchet / --base-git-ref BEFORE verify or --shrink!
  const baseLoad = loadStrictBaseRatchet(opts);
  if (baseLoad.error) {
    const payload = { ok: false, baseRatchetViolations: [baseLoad.error] };
    if (opts.json) console.log(JSON.stringify(payload, null, 2));
    else console.error(`verify-seams: FAIL ${baseLoad.error}`);
    return 2;
  }

  const writing = opts.writeRatchet || opts.shrink;
  // NEVER enumerate all cycles before checking O(V+E) edge subset on --shrink or verify!
  const analysis = analyzeCorridorGraph(opts.corridor, { enumerateAllCycles: false });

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
      // Atomic O_CREAT | O_EXCL creation prevents TOCTOU overwrite races!
      try {
        writeFileSync(opts.ratchet, `${JSON.stringify(doc, null, 2)}\n`, {
          encoding: 'utf8',
          flag: 'wx',
        });
      } catch (err) {
        if (err && err.code === 'EEXIST') {
          const msg = `verify-seams: FAIL --init refused (EEXIST): ratchet already exists at ${opts.ratchet}`;
          if (opts.json) {
            console.log(
              JSON.stringify(
                { ok: false, action: 'init-refused', code: 'EEXIST', ratchet: opts.ratchet },
                null,
                2,
              ),
            );
          } else {
            console.error(msg);
          }
          return 2;
        }
        throw err;
      }
      if (opts.json) {
        console.log(
          JSON.stringify({ ok: true, action: 'init', ratchet: opts.ratchet, doc }, null, 2),
        );
      } else {
        const countLabel =
          doc.elementaryCycleCount === null ? 'capped' : String(doc.elementaryCycleCount);
        console.log(
          `verify-seams: INIT · ${doc.cycleEdges.length} cycle edges (${doc.cycleNodes.length} nodes, ${countLabel} elementary cycles, ${doc.cycles.length} ${doc.elementaryCyclesMode === 'exact' ? 'exact' : 'witness'} cycles) · ${doc.zeroImportLeaves.length} zero-import leaves → ${opts.ratchet}`,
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
    let existing;
    try {
      existing = JSON.parse(readFileSync(opts.ratchet, 'utf8'));
    } catch (err) {
      console.error(`verify-seams: FAIL invalid JSON in ratchet ${opts.ratchet}: ${err.message}`);
      return 2;
    }
    const requireCoreLeaves = opts.corridor === DEFAULT_CORRIDOR;
    // Polynomial O(V+E) check FIRST — never enumerates cycles when graph widened!
    const check = verifyAgainstRatchet(analysis, existing, {
      requireCoreLeaves,
      baseRatchet: baseLoad.baseRatchet,
      hasBaseRatchet: baseLoad.hasBaseRatchet,
    });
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
        `verify-seams: SHRUNK · cycleEdges ${existing.cycleEdges.length} → ${shrunk.cycleEdges.length} (retired ${check.retiredCycleEdges.length}) · elementaryCycles ${existing.elementaryCycleCount ?? 'capped'} → ${shrunk.elementaryCycleCount ?? 'capped'} · leaves ${shrunk.zeroImportLeaves.length}`,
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

  const requireCoreLeaves = opts.corridor === DEFAULT_CORRIDOR;
  const result = verifyAgainstRatchet(analysis, ratchet, {
    requireCoreLeaves,
    baseRatchet: baseLoad.baseRatchet,
    hasBaseRatchet: baseLoad.hasBaseRatchet,
  });
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (!result.ok) {
    console.error(formatFailureReport(result));
  } else {
    const cycLabel =
      result.current.elementaryCycleCount === null
        ? `subset-of-${result.baseline.elementaryCycleCount ?? 'capped'}`
        : String(result.current.elementaryCycleCount);
    console.log(
      `verify-seams: PASS · ${result.scannedFileCount} files · cycleEdges ${result.current.cycleEdgeCount}/${result.baseline.cycleEdgeCount} (retired ${result.retiredCycleEdges.length}) · elementaryCycles ${cycLabel} · zeroImportLeaves ${result.baseline.zeroImportLeafCount} · tdz 0`,
    );
  }
  return result.ok ? 0 : 2;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exitCode = runCli();
}
