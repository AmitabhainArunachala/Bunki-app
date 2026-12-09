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
 *   4. Enforces AST ZERO-TOP-LEVEL-TDZ on every file participating in a cycle using an
 *      explicitly **sound conservative (over-approximating) static contract**:
 *      - Tracks lexical environments (`declEnv`) for module-level AND block-local functions,
 *        arrows, classes, and may-point-to generator iterator sets (`Set<{ node, declEnv, started }>`).
 *      - Evaluates called functions/arrows in their DECLARATION scope (never masked by caller shadows).
 *      - Follows IIFEs, comma-expression IIFEs `(0, () => cyclic)()`, `.call`/`.apply`,
 *        local sync calls, computed property keys, class `extends` / static fields / static blocks,
 *        and default exports.
 *      - Class instantiation (`new C()`, `new Sub()`, `new class { x = cyclic }()`):
 *        - Any derived class with no explicit constructor (implicit `super()`) or any `super`
 *          keyword anywhere inside its constructor subtree (parameters, binding patterns, body,
 *          or nested arrows, excluding nested classes) conservatively walks superclass instance
 *          fields & constructor.
 *        - An explicit derived constructor with ZERO `super` keyword anywhere inside it
 *          (e.g., `constructor() { return {}; }`) skips superclass instance fields & constructor.
 *      - Generators & iterators (sound whole-body over-approximation — no fragile yield-step simulation):
 *        - Variable bindings map to may-point-to sets; redeclarations (`var`) and assignments
 *          (`=`, `??=`, `||=`, `&&=`) UNION targets (never erasing targets from untaken branches),
 *          loops iterate to a fixed point (statement before incrementor), iterator arguments
 *          propagate into called function/generator parameters, and `receiver.next/return(args)`
 *          snapshots the receiver's may-point-to set BEFORE walking call arguments.
 *        - Built-in iterator consumers (`Array.from`, `new Set`, `new Map`) check shadowing across
 *          all scopes including module top-level declarations.
 *        - Deferred (body NOT walked): uninvoked functions/arrows/classes, uniterated generator
 *          creation (`const it = g()` — checks parameter defaults with provably-non-undefined
 *          literal skipping, skips body), and fresh unstarted `g().return()` / `g().throw()` /
 *          `const [] = unstartedIt`.
 *        - Consumed (ENTIRE generator body conservatively walked in full — all branches,
 *          `try`/`catch`/`finally`, all `yield` and `yield*` expressions, without re-checking
 *          already-evaluated creation parameters): ANY `.next()`, `[...g()]`, `for..of`,
 *          non-empty array destructuring `[x] = g()` / `const [x] = g()`, `Array.from(g())`,
 *          `new Set(g())`, `new Map(g())`, or `.return()` / `[] = it` on a started iterator.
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

function createScopeEnv(parent = null, { isVarScope = false } = {}) {
  return {
    parent,
    isVarScope,
    shadowed: new Set(),
    functions: new Map(), // name -> { node, declEnv }
    classes: new Map(), // name -> { node, declEnv }
    generators: new Map(), // local iterator variable -> Set<{ key, node, declEnv, paramGenerators, started }>
  };
}

function isNameShadowed(env, name) {
  for (let cur = env; cur; cur = cur.parent) {
    if (cur.shadowed.has(name)) return true;
  }
  return false;
}

function lookupLocalFunction(env, name) {
  for (let cur = env; cur; cur = cur.parent) {
    if (cur.functions.has(name)) return cur.functions.get(name);
    if (cur.shadowed.has(name)) return null;
  }
  return null;
}

function lookupLocalClass(env, name) {
  for (let cur = env; cur; cur = cur.parent) {
    if (cur.classes.has(name)) return cur.classes.get(name);
    if (cur.shadowed.has(name)) return null;
  }
  return null;
}

function lookupLocalGeneratorSet(env, name) {
  for (let cur = env; cur; cur = cur.parent) {
    if (cur.generators.has(name)) return cur.generators.get(name);
    if (cur.shadowed.has(name)) return null;
  }
  return null;
}

function populateScopeDeclarations(statements, scopeEnv, { shadowNames = true } = {}) {
  for (const st of statements) {
    if (ts.isFunctionDeclaration(st) && st.name) {
      if (shadowNames) scopeEnv.shadowed.add(st.name.text);
      scopeEnv.functions.set(st.name.text, { node: st, declEnv: scopeEnv });
    } else if (ts.isClassDeclaration(st) && st.name) {
      if (shadowNames) scopeEnv.shadowed.add(st.name.text);
      scopeEnv.classes.set(st.name.text, { node: st, declEnv: scopeEnv });
    } else if (ts.isVariableStatement(st)) {
      const isLexical = (st.declarationList.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0;
      for (const decl of st.declarationList.declarations) {
        if (shadowNames) {
          if (isLexical) {
            collectBindingNames(decl.name, scopeEnv.shadowed);
          } else {
            let varEnv = scopeEnv;
            while (varEnv.parent && !varEnv.isVarScope) varEnv = varEnv.parent;
            if (varEnv.parent) collectBindingNames(decl.name, varEnv.shadowed);
          }
        }
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const { callee } = unwrapCalleeWithSideEffects(decl.initializer);
          if (callee && (ts.isArrowFunction(callee) || ts.isFunctionExpression(callee))) {
            scopeEnv.functions.set(decl.name.text, { node: callee, declEnv: scopeEnv });
          } else if (callee && ts.isClassExpression(callee)) {
            scopeEnv.classes.set(decl.name.text, { node: callee, declEnv: scopeEnv });
          }
        }
      }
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
 * Resolve a callable target for a CallExpression in lexical environment `env`:
 *   - inline arrow/function IIFEs (declEnv = caller `env`)
 *   - comma-expression IIFEs `(0, () => ...)()`
 *   - `.call` / `.apply`
 *   - statically known local functions/arrows in module OR nested block scopes
 *     (returns their original `declEnv` so caller shadows never hide closure reads!)
 */
function resolveCallTarget(callExpr, env) {
  const { callee, sideEffects } = unwrapCalleeWithSideEffects(callExpr.expression);
  if (!callee) return { entry: null, sideEffects };

  if (ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)) {
    return { entry: { node: callee, declEnv: env }, sideEffects };
  }
  if (ts.isIdentifier(callee)) {
    const found = lookupLocalFunction(env, callee.text);
    if (found) return { entry: found, sideEffects };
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
      return { entry: { node: inner.callee, declEnv: env }, sideEffects: mergedSide };
    }
    if (inner.callee && ts.isIdentifier(inner.callee)) {
      const found = lookupLocalFunction(env, inner.callee.text);
      if (found) return { entry: found, sideEffects: mergedSide };
    }
  }
  return { entry: null, sideEffects };
}

/**
 * Returns true ONLY when the argument at `paramIndex` (with no preceding `...spread`)
 * is a provably non-`undefined` expression (literal, null, object/array literal,
 * function/arrow/class expression, `new` expression, or unary numeric/boolean/bitwise op).
 * Any identifier (e.g. `let arg; g(arg)`), member access, call expression, or `undefined`
 * conservatively returns `false` so `param.initializer` IS walked!
 */
function isProvablyNonUndefinedArg(callArgs, paramIndex) {
  if (!Array.isArray(callArgs) || paramIndex >= callArgs.length) return false;
  for (let i = 0; i <= paramIndex; i += 1) {
    if (ts.isSpreadElement(callArgs[i])) return false;
  }
  const { callee } = unwrapCalleeWithSideEffects(callArgs[paramIndex]);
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

function isGeneratorAssignmentOp(op) {
  return (
    op === ts.SyntaxKind.EqualsToken ||
    op === ts.SyntaxKind.QuestionQuestionEqualsToken ||
    op === ts.SyntaxKind.BarBarEqualsToken ||
    op === ts.SyntaxKind.AmpersandAmpersandEqualsToken
  );
}

function captureParamGenerators(fn, callArgs, callerEnv, fnDeclEnv) {
  const paramMap = new Map();
  if (!fn || !fn.parameters?.length) return paramMap;
  const hasArgs = Array.isArray(callArgs);
  let seenSpread = false;
  for (let idx = 0; idx < fn.parameters.length; idx += 1) {
    const param = fn.parameters[idx];
    if (param.dotDotDotToken) break;
    if (hasArgs && idx < callArgs.length && ts.isSpreadElement(callArgs[idx])) {
      seenSpread = true;
    }
    if (ts.isIdentifier(param.name)) {
      const targets = [];
      if (hasArgs && !seenSpread && idx < callArgs.length && callerEnv) {
        targets.push(...resolveGeneratorTargets(callArgs[idx], callerEnv));
      }
      if (param.initializer && !isProvablyNonUndefinedArg(callArgs, idx)) {
        targets.push(...resolveGeneratorTargets(param.initializer, fnDeclEnv));
      }
      if (targets.length > 0) {
        paramMap.set(param.name.text, new Set(targets));
      }
    }
  }
  return paramMap;
}

/**
 * Resolve the conservative may-point-to set of generator iterator states produced by `expr`:
 *   - direct generator calls (`g()` / `(function*(){})()`) -> `{ key, node, declEnv, paramGenerators, started: false }`
 *   - tracked local iterator variables (`it`) -> all elements in its may-point-to `Set`
 *   - conditionals (`cond ? a : b`), logical expressions (`a || b`, `a ?? b`, `a && b`),
 *     sequence expressions (`(0, expr)`), and assignments (`=`, `??=`, `||=`, `&&=`) -> union of targets.
 */
function resolveGeneratorTargets(expr, env) {
  if (!expr) return [];
  if (ts.isParenthesizedExpression(expr)) {
    return resolveGeneratorTargets(expr.expression, env);
  }
  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind;
    if (op === ts.SyntaxKind.CommaToken || op === ts.SyntaxKind.EqualsToken) {
      return resolveGeneratorTargets(expr.right, env);
    }
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.AmpersandAmpersandToken ||
      op === ts.SyntaxKind.QuestionQuestionEqualsToken ||
      op === ts.SyntaxKind.BarBarEqualsToken ||
      op === ts.SyntaxKind.AmpersandAmpersandEqualsToken
    ) {
      return [
        ...new Set([
          ...resolveGeneratorTargets(expr.left, env),
          ...resolveGeneratorTargets(expr.right, env),
        ]),
      ];
    }
    return [];
  }
  if (ts.isConditionalExpression(expr)) {
    return [
      ...new Set([
        ...resolveGeneratorTargets(expr.whenTrue, env),
        ...resolveGeneratorTargets(expr.whenFalse, env),
      ]),
    ];
  }
  if (ts.isCallExpression(expr)) {
    const { entry } = resolveCallTarget(expr, env);
    if (entry && isGeneratorFunction(entry.node)) {
      const unwrapped = unwrapCalleeWithSideEffects(expr.expression);
      const isDotCall =
        unwrapped.callee &&
        ts.isPropertyAccessExpression(unwrapped.callee) &&
        unwrapped.callee.name.text === 'call';
      const isDotApply =
        unwrapped.callee &&
        ts.isPropertyAccessExpression(unwrapped.callee) &&
        unwrapped.callee.name.text === 'apply';
      const callArgs = isDotApply
        ? null
        : isDotCall
          ? [...(expr.arguments || [])].slice(1)
          : [...(expr.arguments || [])];
      const paramGenerators = captureParamGenerators(entry.node, callArgs, env, entry.declEnv);
      const paramSig = [...paramGenerators.entries()]
        .map(
          ([k, s]) =>
            `${k}=[${[...s]
              .map((t) => t.key)
              .sort()
              .join(',')}]`,
        )
        .sort()
        .join(';');
      const key = `${expr.pos}:${entry.node.pos}:${entry.node.end}:${paramSig}`;
      return [
        {
          key,
          node: entry.node,
          declEnv: entry.declEnv,
          paramGenerators,
          started: false,
        },
      ];
    }
    return [];
  }
  if (ts.isIdentifier(expr)) {
    const set = lookupLocalGeneratorSet(env, expr.text);
    return set ? [...set] : [];
  }
  return [];
}

export function checkTopLevelTdzForFile(sf, relPath, valueImportBindings, cyclicNodeSet) {
  const cyclicImports = new Map();
  for (const binding of valueImportBindings) {
    if (cyclicNodeSet.has(binding.targetRel)) {
      cyclicImports.set(binding.localName, binding.targetRel);
    }
  }
  if (cyclicImports.size === 0) return [];

  // Track all module-level declared or imported bindings so shadowed globals
  // (`const Array = ...`, `class Set {}`, `const Map = ...`) are never misclassified
  // as built-in iterator consumers.
  const moduleDeclaredNames = new Set();
  for (const binding of valueImportBindings) {
    moduleDeclaredNames.add(binding.localName);
  }
  for (const st of sf.statements) {
    if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) {
      moduleDeclaredNames.add(st.name.text);
    } else if (ts.isVariableStatement(st)) {
      for (const decl of st.declarationList.declarations) {
        collectBindingNames(decl.name, moduleDeclaredNames);
      }
    }
  }

  const rootEnv = createScopeEnv(null, { isVarScope: true });
  populateScopeDeclarations(sf.statements, rootEnv, { shadowNames: false });

  const violations = [];
  const violationKeys = new Set();
  const activeInvocations = new Set();
  let stateVersion = 0;

  function isGlobalBuiltinShadowed(env, name) {
    return cyclicImports.has(name) || moduleDeclaredNames.has(name) || isNameShadowed(env, name);
  }

  function findVarScopeEnv(env) {
    let cur = env;
    while (cur.parent && !cur.isVarScope) {
      cur = cur.parent;
    }
    return cur;
  }

  function findAssignmentTargetEnv(env, name) {
    let targetEnv = env;
    while (targetEnv.parent && !targetEnv.shadowed.has(name) && !targetEnv.generators.has(name)) {
      targetEnv = targetEnv.parent;
    }
    return targetEnv;
  }

  function unionGeneratorTargets(targetEnv, name, targets) {
    if (!targets || targets.length === 0) return;
    let genSet = targetEnv.generators.get(name);
    if (!genSet) {
      genSet = new Set();
      targetEnv.generators.set(name, genSet);
    }
    for (const t of targets) {
      let matched = null;
      for (const existing of genSet) {
        if (existing === t || existing.key === t.key) {
          matched = existing;
          break;
        }
      }
      if (!matched) {
        genSet.add(t);
        stateVersion += 1;
      } else if (t.started && !matched.started) {
        matched.started = true;
        stateVersion += 1;
      }
    }
  }

  function runLoopFixpoint(walkIteration) {
    const MAX_PASSES = 8;
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      const before = stateVersion;
      walkIteration();
      if (stateVersion === before) break;
    }
  }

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

  function walkBindingPatternExtras(nameNode, env) {
    if (!nameNode) return;
    if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
      for (const el of nameNode.elements) {
        if (ts.isOmittedExpression(el)) continue;
        if (el.propertyName && ts.isComputedPropertyName(el.propertyName)) {
          walk(el.propertyName.expression, env);
        }
        walkBindingPatternExtras(el.name, env);
        if (el.initializer) walk(el.initializer, env);
      }
    }
  }

  /**
   * Sound syntactic `super` over-approximation for derived class constructors:
   *   - Returns `true` if `ctor` is absent (implicit `super()`) OR if ANY `super` keyword
   *     appears anywhere inside the constructor subtree (parameters, binding patterns, body,
   *     local arrows such as `const init = () => super(); init();`), excluding nested classes.
   *   - Returns `false` ONLY when an explicit constructor has ZERO `super` keywords anywhere
   *     inside it (e.g. `constructor() { return {}; }`).
   */
  function constructorInvokesSuper(ctor) {
    if (!ctor || !ctor.body) return true;
    let found = false;
    const scan = (n) => {
      if (found || !n) return;
      if (ts.isClassDeclaration(n) || ts.isClassExpression(n)) return;
      if (n.kind === ts.SyntaxKind.SuperKeyword) {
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
   * Walk synchronous execution of `fn` in its DECLARATION scope `declEnv`:
   *   - Walks parameter computed destructuring & default initializers synchronously
   *     unless `skipParams === true` (already checked at generator creation) or the
   *     positional argument is provably non-`undefined`.
   *   - Propagates iterator may-point-to targets from call arguments (`callerEnv`) or
   *     captured generator-creation parameter bindings (`boundParamGenerators`) into `fnEnv`.
   *   - For generator functions:
   *       - `consumeGeneratorBody === false`: skips body (uniterated iterator).
   *       - `consumeGeneratorBody === true`: conservatively walks the ENTIRE generator
   *         body in full (all branches, `try`/`catch`/`finally`, all `yield`/`yield*`).
   */
  function walkExecutedFunction(
    fn,
    declEnv,
    {
      consumeGeneratorBody = false,
      callArgs = null,
      callerEnv = null,
      boundParamGenerators = null,
      skipParams = false,
    } = {},
  ) {
    if (!fn || !fn.body) return;
    const paramSig = boundParamGenerators
      ? [...boundParamGenerators.entries()]
          .map(
            ([k, s]) =>
              `${k}=[${[...s]
                .map((t) => t.key)
                .sort()
                .join(',')}]`,
          )
          .sort()
          .join(';')
      : '';
    const invocationKey = `${consumeGeneratorBody ? 'gen' : 'fn'}:${skipParams ? 's' : 'p'}:${fn.pos}:${fn.end}:${Array.isArray(callArgs) ? callArgs.length : 'u'}:${paramSig}`;
    if (activeInvocations.has(invocationKey)) return;
    activeInvocations.add(invocationKey);
    try {
      const fnEnv = createScopeEnv(declEnv, { isVarScope: true });
      if ((ts.isFunctionExpression(fn) || ts.isFunctionDeclaration(fn)) && fn.name) {
        fnEnv.shadowed.add(fn.name.text);
        fnEnv.functions.set(fn.name.text, { node: fn, declEnv });
      }
      if (boundParamGenerators) {
        for (const [paramName, targetSet] of boundParamGenerators.entries()) {
          unionGeneratorTargets(fnEnv, paramName, [...targetSet]);
        }
      }
      let seenSpread = false;
      for (let idx = 0; idx < fn.parameters.length; idx += 1) {
        const param = fn.parameters[idx];
        if (Array.isArray(callArgs) && idx < callArgs.length && ts.isSpreadElement(callArgs[idx])) {
          seenSpread = true;
        }
        if (
          !param.dotDotDotToken &&
          ts.isIdentifier(param.name) &&
          Array.isArray(callArgs) &&
          callerEnv &&
          !seenSpread &&
          idx < callArgs.length
        ) {
          const argTargets = resolveGeneratorTargets(callArgs[idx], callerEnv);
          unionGeneratorTargets(fnEnv, param.name.text, argTargets);
        }
        if (!skipParams) {
          walkBindingPatternExtras(param.name, fnEnv);
          if (param.initializer && !isProvablyNonUndefinedArg(callArgs, idx)) {
            walk(param.initializer, fnEnv);
            if (ts.isIdentifier(param.name)) {
              unionGeneratorTargets(
                fnEnv,
                param.name.text,
                resolveGeneratorTargets(param.initializer, fnEnv),
              );
            }
          }
        }
        collectBindingNames(param.name, fnEnv.shadowed);
      }
      if (isGeneratorFunction(fn) && !consumeGeneratorBody) {
        return;
      }
      if (ts.isBlock(fn.body)) {
        walkBlock(fn.body, fnEnv);
      } else {
        walk(fn.body, fnEnv);
      }
    } finally {
      activeInvocations.delete(invocationKey);
    }
  }

  /**
   * Walk runtime construction of a class (`new C()`, `new Sub()`, `new class { x = cyclic }()`):
   *   - For derived classes (`extends`), only walks superclass instance fields & constructor
   *     (and derived instance fields) if `Sub` has NO explicit constructor (implicit `super()`)
   *     OR its constructor synchronously invokes `super(...)` (including in parameter defaults
   *     or immediately-invoked arrows!).
   */
  function walkClassInstantiation(cls, declEnv, callArgs = null, callerEnv = null) {
    if (!cls || activeInvocations.has(cls)) return;
    activeInvocations.add(cls);
    try {
      const hasExtends = Boolean(
        cls.heritageClauses?.some((hc) => hc.token === ts.SyntaxKind.ExtendsKeyword),
      );
      const ctor = cls.members.find((m) => ts.isConstructorDeclaration(m));
      const invokesSuper = constructorInvokesSuper(ctor);

      if (hasExtends && invokesSuper) {
        for (const hc of cls.heritageClauses) {
          if (hc.token !== ts.SyntaxKind.ExtendsKeyword) continue;
          for (const typeExpr of hc.types) {
            const { callee } = unwrapCalleeWithSideEffects(typeExpr.expression);
            if (!callee) continue;
            if (ts.isClassExpression(callee)) {
              walkClassInstantiation(callee, declEnv, null, null);
            } else if (ts.isIdentifier(callee)) {
              const superClass = lookupLocalClass(declEnv, callee.text);
              if (superClass) {
                walkClassInstantiation(superClass.node, superClass.declEnv, null, null);
              }
            }
          }
        }
      }

      const clsEnv = createScopeEnv(declEnv);
      if (cls.name) {
        clsEnv.shadowed.add(cls.name.text);
        clsEnv.classes.set(cls.name.text, { node: cls, declEnv });
      }
      if (!hasExtends || invokesSuper) {
        for (const member of cls.members) {
          const isStatic = Boolean(
            member.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.StaticKeyword),
          );
          if (!isStatic && ts.isPropertyDeclaration(member) && member.initializer) {
            walk(member.initializer, clsEnv);
          }
        }
      }
      if (ctor && ctor.body) {
        const ctorEnv = createScopeEnv(clsEnv, { isVarScope: true });
        let seenSpread = false;
        for (let idx = 0; idx < ctor.parameters.length; idx += 1) {
          const param = ctor.parameters[idx];
          if (
            Array.isArray(callArgs) &&
            idx < callArgs.length &&
            ts.isSpreadElement(callArgs[idx])
          ) {
            seenSpread = true;
          }
          if (
            !param.dotDotDotToken &&
            ts.isIdentifier(param.name) &&
            Array.isArray(callArgs) &&
            callerEnv &&
            !seenSpread &&
            idx < callArgs.length
          ) {
            unionGeneratorTargets(
              ctorEnv,
              param.name.text,
              resolveGeneratorTargets(callArgs[idx], callerEnv),
            );
          }
          walkBindingPatternExtras(param.name, ctorEnv);
          if (param.initializer && !isProvablyNonUndefinedArg(callArgs, idx)) {
            walk(param.initializer, ctorEnv);
            if (ts.isIdentifier(param.name)) {
              unionGeneratorTargets(
                ctorEnv,
                param.name.text,
                resolveGeneratorTargets(param.initializer, ctorEnv),
              );
            }
          }
          collectBindingNames(param.name, ctorEnv.shadowed);
        }
        walkBlock(ctor.body, ctorEnv);
      }
    } finally {
      activeInvocations.delete(cls);
    }
  }

  function walkBlock(blockNode, parentEnv) {
    const blockEnv = createScopeEnv(parentEnv);
    populateScopeDeclarations(blockNode.statements, blockEnv, { shadowNames: true });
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
    const clsEnv = createScopeEnv(env);
    if (node.name) {
      clsEnv.shadowed.add(node.name.text);
      clsEnv.classes.set(node.name.text, { node, declEnv: env });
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

  /**
   * Sound conservative whole-body consumption of snapshotted generator targets:
   *   - `onlyIfStarted: true` (for `.return()` and empty destructuring `[] = it`):
   *     fresh unstarted generators never run their body; started generators conservatively
   *     walk their entire body in full.
   *   - `onlyIfStarted: false` (for `.next()`, `[...g()]`, `for..of`, `[x] = g()`,
   *     `Array.from(g())`, `new Set(g())`, `new Map(g())`, `yield* g()`): marks every target
   *     `started = true` and conservatively walks its entire body in full (without re-checking
   *     creation-time parameter defaults).
   */
  function consumeGeneratorTargets(targets, { onlyIfStarted = false } = {}) {
    for (const target of targets) {
      if (onlyIfStarted && !target.started) continue;
      if (!target.started) {
        target.started = true;
        stateVersion += 1;
      }
      walkExecutedFunction(target.node, target.declEnv, {
        consumeGeneratorBody: true,
        boundParamGenerators: target.paramGenerators,
        skipParams: true,
      });
    }
  }

  function walk(node, env) {
    if (!node) return;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isFunctionDeclaration(node)) return;
    if (ts.isFunctionExpression(node) || ts.isArrowFunction(node)) return;
    if (ts.isTypeNode(node)) return;

    if (ts.isYieldExpression(node)) {
      if (node.expression) {
        walk(node.expression, env);
        if (node.asteriskToken) {
          consumeGeneratorTargets(resolveGeneratorTargets(node.expression, env), {
            onlyIfStarted: false,
          });
        }
      }
      return;
    }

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
        const initTargets = resolveGeneratorTargets(node.initializer, env);
        if (ts.isIdentifier(node.name) && initTargets.length > 0) {
          const declFlags = node.parent?.flags || 0;
          const isVarDecl =
            (declFlags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0 &&
            ts.isVariableDeclarationList(node.parent);
          const bindEnv = isVarDecl ? findVarScopeEnv(env) : env;
          unionGeneratorTargets(bindEnv, node.name.text, initTargets);
        }
        // Array destructuring (`const [x = it.next()] = outer()`): consume RHS iterator
        // BEFORE walking LHS binding defaults!
        if (ts.isArrayBindingPattern(node.name)) {
          consumeGeneratorTargets(initTargets, {
            onlyIfStarted: node.name.elements.length === 0,
          });
        }
        walkBindingPatternExtras(node.name, env);
      } else {
        walkBindingPatternExtras(node.name, env);
      }
      return;
    }

    // Reassignment (`=`, `??=`, `||=`, `&&=`) UNIONS targets into `alias`'s may-point-to set
    // (never erases prior targets from untaken branches!).
    if (
      ts.isBinaryExpression(node) &&
      isGeneratorAssignmentOp(node.operatorToken.kind) &&
      ts.isIdentifier(node.left)
    ) {
      walk(node.left, env);
      walk(node.right, env);
      const targets = resolveGeneratorTargets(node.right, env);
      if (targets.length > 0) {
        const targetEnv = findAssignmentTargetEnv(env, node.left.text);
        unionGeneratorTargets(targetEnv, node.left.text, targets);
      }
      return;
    }

    // Array destructuring assignment `[x = it.next()] = outer()` / `[] = it`:
    // evaluate & consume RHS iterator BEFORE walking LHS destructuring defaults!
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isArrayLiteralExpression(node.left)
    ) {
      walk(node.right, env);
      const rhsTargets = resolveGeneratorTargets(node.right, env);
      consumeGeneratorTargets(rhsTargets, {
        onlyIfStarted: node.left.elements.length === 0,
      });
      walk(node.left, env);
      return;
    }

    if (ts.isSpreadElement(node)) {
      walk(node.expression, env);
      consumeGeneratorTargets(resolveGeneratorTargets(node.expression, env), {
        onlyIfStarted: false,
      });
      return;
    }

    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      walkClassDefinition(node, env);
      return;
    }

    if (ts.isCallExpression(node)) {
      const unwrapped = unwrapCalleeWithSideEffects(node.expression);
      // `.next()` / `.return()`: snapshot receiver may-point-to set BEFORE walking call arguments!
      if (
        unwrapped.callee &&
        ts.isPropertyAccessExpression(unwrapped.callee) &&
        (unwrapped.callee.name.text === 'next' || unwrapped.callee.name.text === 'return')
      ) {
        const method = unwrapped.callee.name.text;
        for (const se of unwrapped.sideEffects) walk(se, env);
        walk(unwrapped.callee.expression, env);
        const receiverTargets = resolveGeneratorTargets(unwrapped.callee.expression, env);
        for (const arg of node.arguments || []) walk(arg, env);
        consumeGeneratorTargets(receiverTargets, {
          onlyIfStarted: method === 'return',
        });
        return;
      }

      // Detect `Array.from(g())` / `Array.from(it)` synchronous iterator consumption
      if (
        unwrapped.callee &&
        ts.isPropertyAccessExpression(unwrapped.callee) &&
        ts.isIdentifier(unwrapped.callee.expression) &&
        unwrapped.callee.expression.text === 'Array' &&
        unwrapped.callee.name.text === 'from' &&
        node.arguments?.length >= 1
      ) {
        walk(unwrapped.callee.expression, env);
        for (const se of unwrapped.sideEffects) walk(se, env);
        walk(node.arguments[0], env);
        const argTargets = resolveGeneratorTargets(node.arguments[0], env);
        for (let i = 1; i < node.arguments.length; i += 1) walk(node.arguments[i], env);
        if (!isGlobalBuiltinShadowed(env, unwrapped.callee.expression.text)) {
          consumeGeneratorTargets(argTargets, { onlyIfStarted: false });
        }
        return;
      }

      const target = resolveCallTarget(node, env);
      if (target.entry) {
        for (const se of target.sideEffects) walk(se, env);
        for (const arg of node.arguments || []) walk(arg, env);
        const isDotCall =
          unwrapped.callee &&
          ts.isPropertyAccessExpression(unwrapped.callee) &&
          unwrapped.callee.name.text === 'call';
        const isDotApply =
          unwrapped.callee &&
          ts.isPropertyAccessExpression(unwrapped.callee) &&
          unwrapped.callee.name.text === 'apply';
        const callArgs = isDotApply
          ? null
          : isDotCall
            ? [...(node.arguments || [])].slice(1)
            : [...(node.arguments || [])];
        walkExecutedFunction(target.entry.node, target.entry.declEnv, {
          consumeGeneratorBody: false,
          callArgs,
          callerEnv: env,
        });
        return;
      }
    }

    if (ts.isNewExpression(node)) {
      const { callee, sideEffects } = unwrapCalleeWithSideEffects(node.expression);
      if (callee) {
        // `new Set(g())` / `new Map(g())`: ONLY treat as built-in iterator consumer when unshadowed
        // (including module top-level declarations); shadowed/cyclic bindings fall through below!
        if (
          ts.isIdentifier(callee) &&
          (callee.text === 'Set' || callee.text === 'Map') &&
          node.arguments?.length >= 1 &&
          !isGlobalBuiltinShadowed(env, callee.text)
        ) {
          walk(callee, env);
          for (const se of sideEffects) walk(se, env);
          walk(node.arguments[0], env);
          const argTargets = resolveGeneratorTargets(node.arguments[0], env);
          for (let i = 1; i < node.arguments.length; i += 1) walk(node.arguments[i], env);
          consumeGeneratorTargets(argTargets, { onlyIfStarted: false });
          return;
        }
        if (ts.isClassExpression(callee)) {
          for (const se of sideEffects) walk(se, env);
          walkClassDefinition(callee, env);
          for (const arg of node.arguments || []) walk(arg, env);
          walkClassInstantiation(callee, env, [...(node.arguments || [])], env);
          return;
        }
        if (ts.isIdentifier(callee)) {
          const clsEntry = lookupLocalClass(env, callee.text);
          if (clsEntry) {
            for (const se of sideEffects) walk(se, env);
            for (const arg of node.arguments || []) walk(arg, env);
            walkClassInstantiation(
              clsEntry.node,
              clsEntry.declEnv,
              [...(node.arguments || [])],
              env,
            );
            return;
          }
          const fnEntry = lookupLocalFunction(env, callee.text);
          if (fnEntry) {
            for (const se of sideEffects) walk(se, env);
            for (const arg of node.arguments || []) walk(arg, env);
            walkExecutedFunction(fnEntry.node, fnEntry.declEnv, {
              consumeGeneratorBody: false,
              callArgs: [...(node.arguments || [])],
              callerEnv: env,
            });
            return;
          }
        }
        if (ts.isFunctionExpression(callee)) {
          for (const se of sideEffects) walk(se, env);
          for (const arg of node.arguments || []) walk(arg, env);
          walkExecutedFunction(callee, env, {
            consumeGeneratorBody: false,
            callArgs: [...(node.arguments || [])],
            callerEnv: env,
          });
          return;
        }
      }
    }

    if (ts.isTaggedTemplateExpression(node)) {
      const { callee, sideEffects } = unwrapCalleeWithSideEffects(node.tag);
      if (callee) {
        const entry =
          ts.isArrowFunction(callee) || ts.isFunctionExpression(callee)
            ? { node: callee, declEnv: env }
            : ts.isIdentifier(callee)
              ? lookupLocalFunction(env, callee.text)
              : null;
        if (entry) {
          for (const se of sideEffects) walk(se, env);
          walk(node.template, env);
          walkExecutedFunction(entry.node, entry.declEnv, {
            consumeGeneratorBody: false,
            callArgs: null,
          });
          return;
        }
      }
    }

    if (ts.isBlock(node)) {
      walkBlock(node, env);
      return;
    }

    if (ts.isForStatement(node)) {
      const loopEnv = createScopeEnv(env);
      if (node.initializer && ts.isVariableDeclarationList(node.initializer)) {
        const isLexical = (node.initializer.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0;
        if (isLexical) {
          for (const decl of node.initializer.declarations) {
            collectBindingNames(decl.name, loopEnv.shadowed);
          }
        }
      }
      if (node.initializer) walk(node.initializer, loopEnv);
      runLoopFixpoint(() => {
        if (node.condition) walk(node.condition, loopEnv);
        walk(node.statement, loopEnv);
        if (node.incrementor) walk(node.incrementor, loopEnv);
      });
      return;
    }

    if (ts.isWhileStatement(node)) {
      runLoopFixpoint(() => {
        walk(node.expression, env);
        walk(node.statement, env);
      });
      return;
    }

    if (ts.isDoStatement(node)) {
      runLoopFixpoint(() => {
        walk(node.statement, env);
        walk(node.expression, env);
      });
      return;
    }

    if (ts.isForInStatement(node) || ts.isForOfStatement(node)) {
      const loopEnv = createScopeEnv(env);
      if (ts.isVariableDeclarationList(node.initializer)) {
        const isLexical = (node.initializer.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0;
        if (isLexical) {
          for (const decl of node.initializer.declarations) {
            collectBindingNames(decl.name, loopEnv.shadowed);
          }
        }
      }
      walk(node.expression, env);
      if (ts.isForOfStatement(node) && !node.awaitModifier) {
        consumeGeneratorTargets(resolveGeneratorTargets(node.expression, env), {
          onlyIfStarted: false,
        });
      }
      runLoopFixpoint(() => {
        walk(node.initializer, loopEnv);
        walk(node.statement, loopEnv);
      });
      return;
    }

    if (ts.isCatchClause(node)) {
      const catchEnv = createScopeEnv(env);
      if (node.variableDeclaration) {
        walkBindingPatternExtras(node.variableDeclaration.name, catchEnv);
        collectBindingNames(node.variableDeclaration.name, catchEnv.shadowed);
      }
      walkBlock(node.block, catchEnv);
      return;
    }

    if (ts.isSwitchStatement(node)) {
      walk(node.expression, env);
      const switchEnv = createScopeEnv(env);
      for (const clause of node.caseBlock.clauses) {
        populateScopeDeclarations(clause.statements, switchEnv, { shadowNames: true });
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
  process.exit(runCli());
}
