/** Collect the authored declarations the corridor actually loads.
 *
 * The corridor is split across `corridor.js` and its `./modules/*.mjs` seams.
 * This helper follows that static, relative import closure once, strips the
 * import/export wiring, and returns the declaration source together with the
 * exact identity of every contributing file. The returned source is for the
 * existing AST/VM declaration lifts in the verifiers; it is deliberately not a
 * runtime, a module loader or a second copy of any application algorithm.
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { parse } from 'acorn';

const MODULES = 'modules';
const CORRIDOR = 'corridor.js';

const slash = (value) => value.split(sep).join('/');
const inside = (root, target) => {
  const path = relative(root, target);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
};
const patternNames = (node, names = []) => {
  if (!node) return names;
  if (node.type === 'Identifier') names.push(node.name);
  else if (node.type === 'ObjectPattern') for (const property of node.properties) patternNames(property.type === 'RestElement' ? property.argument : property.value, names);
  else if (node.type === 'ArrayPattern') for (const element of node.elements) patternNames(element, names);
  else if (node.type === 'RestElement') patternNames(node.argument, names);
  else if (node.type === 'AssignmentPattern') patternNames(node.left, names);
  return names;
};
const declarationNames = (declaration) => declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration'
  ? [declaration.id?.name]
  : declaration.type === 'VariableDeclaration' ? declaration.declarations.flatMap((entry) => patternNames(entry.id)) : [];
const declared = (statement) => {
  if (statement.type === 'ExportNamedDeclaration') return statement.declaration ? [statement.declaration] : [];
  if (statement.type === 'ExportDefaultDeclaration' && /Declaration$/u.test(statement.declaration.type)) return [statement.declaration];
  return [statement];
};
const moduleName = (node) => (node?.type === 'Literal' ? node.value : node?.name);
const identifierName = (node) => (node?.type === 'Identifier' ? node.name : null);

export function readAuthoredCorridor(directory) {
  const root = resolve(directory);
  const corridorPath = resolve(root, CORRIDOR);
  const modulesRoot = resolve(root, MODULES);
  let realRoot;
  try { realRoot = realpathSync(root); } catch (error) {
    throw new Error(`Missing authored corridor root ${slash(root)}: ${error.message}`);
  }
  const realCorridorPath = resolve(realRoot, CORRIDOR);
  const realModulesRoot = resolve(realRoot, MODULES);
  const visited = new Set();
  const records = new Map();
  const files = [];
  const owners = new Map();
  // These two statically imported leaves live outside modules/. They
  // are part of the proof, never arbitrary siblings of the checkout.
  const label = (path) => slash(relative(root, path));
  const leaf = (path) => ['data/share_alike/shape-tails.mjs', 'shared-study-content.mjs'].includes(label(path));

  const parseFile = (path, realPath) => {
    let text;
    try { text = readFileSync(realPath, 'utf8'); } catch (error) {
      throw new Error(`Missing authored corridor source ${label(path)}: ${error.message}`);
    }
    try { return { text, ast: parse(text, { ecmaVersion: 'latest', sourceType: 'module' }) }; } catch (error) {
      throw new Error(`Unparseable authored corridor source ${label(path)}: ${error.message}`);
    }
  };
  const sourceOf = (text, ast, path) => {
    const pieces = [];
    for (const statement of ast.body) {
      if (statement.type === 'ImportDeclaration') continue;
      if (statement.type === 'ExportAllDeclaration') {
        throw new Error(`Unsupported star or namespace export ${moduleName(statement.exported ?? statement.source)} in authored corridor source ${label(path)}: only directly bound named exports are lifted`);
      }
      if (statement.type === 'ExportNamedDeclaration') {
        if (statement.declaration) pieces.push(text.slice(statement.declaration.start, statement.declaration.end));
        continue;
      }
      if (statement.type === 'ExportDefaultDeclaration')
        throw new Error(`Unsupported default export in authored corridor source ${label(path)}: only named declarations are lifted`);
      pieces.push(text.slice(statement.start, statement.end));
    }
    return pieces.join('\n\n');
  };
  const recordOf = (path, realPath, ast) => {
    const record = { path: label(path), realPath, ast, declarations: new Set(), aliases: new Map(), names: new Map(), localExports: new Set(), forwardExports: [], imports: [] };
    const exportNames = new Set();
    for (const statement of ast.body) {
      if (statement.type === 'ExportDefaultDeclaration')
        throw new Error(`Unsupported default export in authored corridor source ${record.path}: only named declarations are lifted`);
      if (statement.type === 'ExportAllDeclaration')
        throw new Error(`Unsupported star or namespace export ${moduleName(statement.exported ?? statement.source)} in authored corridor source ${record.path}: only directly bound named exports are lifted`);
      for (const declaration of declared(statement)) {
        for (const name of declarationNames(declaration)) {
          if (!name) continue;
          if (record.declarations.has(name)) throw new Error('Duplicate authored declaration ' + name);
          record.declarations.add(name);
          if (!owners.has(name)) owners.set(name, []);
          owners.get(name).push(record);
        }
      }
      if (statement.type !== 'ExportNamedDeclaration') continue;
      for (const name of statement.declaration ? declarationNames(statement.declaration) : []) {
        if (!name) continue;
        if (exportNames.has(name)) throw new Error(`Ambiguous authored export ${name} in ${record.path}`);
        exportNames.add(name);
        record.localExports.add(name);
      }
      for (const specifier of statement.specifiers) {
        const local = identifierName(specifier.local);
        const exported = identifierName(specifier.exported);
        const approved = !statement.source && record.path === 'modules/article-source.mjs' &&
          ['printable:publicArticle','credit:articleCredit','pointer:articlePointer','identify:articleScope'].includes(local+':'+exported);
        if (specifier.type !== 'ExportSpecifier' || !local || !exported || (local !== exported && !approved) || exported === 'default')
          throw new Error(`Unsupported export alias ${moduleName(specifier.exported)} in authored corridor source ${record.path}: only directly bound named exports are lifted`);
        if (exportNames.has(exported)) throw new Error(`Ambiguous authored export ${exported} in ${record.path}`);
        exportNames.add(exported);
        if (statement.source) record.forwardExports.push({ name: exported, source: statement.source.value, target: null });
        else {
          if (exported !== local) record.aliases.set(exported, local);
          record.localExports.add(exported);
        }
      }
    }
    return record;
  };
  const follow = (path, specifier, relativePath, dataName) => {
    if (!specifier || /[%:?#\\\s]/u.test(specifier)) throw new Error('Unsupported authored import path ' + specifier);
    if (isAbsolute(specifier)) throw new Error(`Authored corridor import escapes its source root: ${specifier} from ${relativePath}`);
    if (!specifier.startsWith('.')) {
      if (path === corridorPath) return null;
      throw new Error('Unsupported external authored import ' + specifier);
    }
    const target = resolve(dirname(path), specifier);
    if (path === corridorPath && !specifier.startsWith(`./${MODULES}/`) && !leaf(target)) {
      if (inside(modulesRoot,target)) throw new Error('Unsupported noncanonical authored path ' + specifier);
      return null;
    }
    if (target === corridorPath) return visit(corridorPath);
    if (!inside(modulesRoot, target) && !leaf(target)) throw new Error(`Authored corridor import escapes ${MODULES}/: ${specifier} from ${relativePath}`);
    const stat = statSync(target, { throwIfNoEntry: false });
    if (!stat?.isFile()) throw new Error(`Missing authored corridor source ${slash(relative(root, target))} imported by ${relativePath}`);
    return visit(target, dataName);
  };
  const visit = (path, dataName) => {
    let realPath;
    try { realPath = realpathSync(path); } catch (error) {
      throw new Error(`Missing authored corridor source ${label(path)}: ${error.message}`);
    }
    if (path === corridorPath) {
      if (!inside(realRoot, realPath) || realPath !== realCorridorPath)
        throw new Error(`Authored corridor source ${label(path)} resolves outside its selected root: ${slash(realPath)}`);
    } else if (realPath !== resolve(realRoot, label(path)) || (!inside(realModulesRoot, realPath) && !leaf(path))) {
      throw new Error(`Authored corridor source ${label(path)} resolves outside ${MODULES}/: ${slash(realPath)}`);
    }
    if (visited.has(realPath)) return records.get(realPath) || null;
    visited.add(realPath);
    let info;
    try { info = statSync(realPath); } catch (error) {
      throw new Error(`Missing authored corridor source ${label(path)}: ${error.message}`);
    }
    if (!info.isFile()) throw new Error(`Missing authored corridor source ${label(path)}: not a file`);
    const parsed = parseFile(path, realPath);
    const { text } = parsed;
    let { ast } = parsed;
    let body = text;
    // A single literal JSON array is data. No expressions, getters, functions,
    // secondary declarations, named imports or namespace escapes are accepted.
    if (label(path) === 'modules/article-vocabulary-index.mjs' && dataName === 'exclusions' && ast.body.length === 1 && ast.body[0].type === 'ExportDefaultDeclaration' &&
        ast.body[0].declaration.type === 'ArrayExpression') {
      const value = ast.body[0].declaration;
      const json = text.slice(value.start, value.end);
      const rows = JSON.parse(json), ids = new Set();
      const uint = n => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 3 || typeof row[0] !== 'string' ||
            !/^[a-z0-9][a-z0-9:_-]*$/u.test(row[0]) || ids.has(row[0]) || !uint(row[1]) ||
            !Array.isArray(row[2]) || !row[2].every((v,i,a) => uint(v) && (!i || v > a[i-1])))
          throw new Error('Unsupported default export in ' + label(path));
        ids.add(row[0]);
      }
      body = 'export const ' + dataName + ' = ' + json + ';';
      ast = parse(body, { ecmaVersion: 'latest', sourceType: 'module' });
    }
    if (label(path) === 'modules/article-vocabulary-index.mjs' && body === text)
      throw new Error('Only the reviewed default JSON table can occupy ' + label(path));
    const record = recordOf(path, realPath, ast);
    records.set(realPath, record);
    const relativePath = label(path);
    files.push({ path: relativePath, sha256: createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text) });
    record.dataName = body === text ? null : dataName;
    record.source = sourceOf(body, ast, path);
    for (const statement of ast.body) {
      if (statement.type === 'ImportDeclaration') {
        const specifier = statement.source?.value;
        const single = statement.specifiers.length === 1 ? statement.specifiers[0] : null;
        const dataName = single?.type === 'ImportDefaultSpecifier' ? single.local.name : null;
        const target = follow(path, specifier, relativePath, dataName);
        if (target?.dataName && (target.dataName !== dataName || relativePath !== 'modules/article-vocabulary-host.mjs'))
          throw new Error('Unsupported import of JSON data from ' + target.path);
        for (const entry of statement.specifiers || []) {
          if (!target) {
            // Host stubs remain external. Stripping a new alias or shadow of a
            // runtime global would silently run a different function in the VM.
            const name = identifierName(entry.local);
            const from = identifierName(entry.imported);
            const device = specifier === './device-voice.mjs';
            const approved = device
              ? (from === 'createDeviceVoice' && name === from) || (from === 'REASONS' && name === 'DEVICE_VOICE_REASONS')
              : !Object.hasOwn(globalThis, name) && (entry.type !== 'ImportSpecifier' || name === from);
            if (!name || !approved) throw new Error('Unsupported external binding ' + name);
            record.imports.push({ name, target: null });
            continue;
          }
          if (dataName && target.dataName === dataName) {
            record.imports.push({ name: dataName, imported: dataName, target });
            continue;
          }
          if (entry.type === 'ImportDefaultSpecifier')
            throw new Error(`Unsupported default import ${entry.local?.name || ''} in authored corridor source ${relativePath}: only directly bound named imports are followed`);
          if (entry.type === 'ImportNamespaceSpecifier')
            throw new Error(`Unsupported namespace import ${entry.local?.name || ''} in authored corridor source ${relativePath}: only directly bound named imports are followed`);
          const imported = identifierName(entry.imported);
          const local = identifierName(entry.local);
          const approved = relativePath === CORRIDOR ? [
            'modules/second-encounter.mjs:makeOccurrence:makeSheetOccurrence',
            'modules/encounter-library.mjs:copyOriginal:copySheetOriginal',
            'modules/encounter-library.mjs:provenStem:printedStem',
            'modules/encounter-library.mjs:isOriginalId:isSheetOriginalId',
          ].includes(target.path+':'+imported+':'+local) : relativePath === 'modules/further-english.mjs' &&
            target.path === 'modules/article-source.mjs' && ['credit','pointer','identify'].includes(local) &&
            target.aliases.get(imported) === local;
          if (!imported || !local || (imported !== local && !approved) || imported === 'default')
            throw new Error(`Unsupported import alias ${moduleName(entry.imported)} in authored corridor source ${relativePath}: only directly bound named imports are followed`);
          record.imports.push({ name: local, imported, target });
        }
        continue;
      }
      if (statement.type === 'ExportNamedDeclaration' && statement.source) {
        const target = follow(path, statement.source.value, relativePath);
        if (!target || target.dataName) throw new Error(`Unsupported external reexport in authored corridor source ${relativePath}: only same-name named reexports are followed`);
        for (const forwarded of record.forwardExports) {
          if (forwarded.source === statement.source.value) forwarded.target = target;
        }
      }
    }
    return record;
  };
  visit(corridorPath);
  const exported = new Map([...records.values()].map((record) => [record, new Set()]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const record of records.values()) {
      const names = exported.get(record);
      const add = (name) => { if (!names.has(name)) { names.add(name); changed = true; } };
      for (const name of record.localExports) {
        if (record.declarations.has(record.aliases.get(name) ?? name)) { add(name); continue; }
        const imported = record.imports.find((entry) => entry.name === name);
        if (imported?.target && exported.get(imported.target)?.has(imported.imported)) add(name);
      }
      for (const forwarded of record.forwardExports) {
        if (forwarded.target && exported.get(forwarded.target)?.has(forwarded.name)) add(forwarded.name);
      }
    }
  }
  for (const record of records.values()) {
    for (const name of record.localExports) {
      if (!exported.get(record).has(name))
        throw new Error(`Unsupported authored export ${name} in ${record.path}: no grounded declaration or same-name export`);
    }
    for (const forwarded of record.forwardExports) {
      if (!forwarded.target || !exported.get(record).has(forwarded.name))
        throw new Error(`Unsupported reexport ${forwarded.name} in ${record.path}: ${moduleName(forwarded.source)} does not export it`);
    }
    for (const imported of record.imports) {
      if (!imported.target) continue;
      if (!exported.get(imported.target).has(imported.imported))
        throw new Error(`Unsupported import ${imported.imported} in ${record.path}: ${imported.target.path} does not export it`);
    }
  }
  // Only module-private names can coincide. Keep all such definitions
  // lexically inside their own module, including closed-over references.
  // The original bytes and declaration order are preserved in the block.
  // A plus sign denotes the sole allowed public owner. All other listed
  // declarations are private. No new file or spelling inherits this exception.
  const overlap = new Map([
    ['LEVELS', ['+learning-level', 'second-encounter', 'encounter-library']],
    ['signature', ['calendar-context', 'reader-english']],
    ['one', ['calendar-readings', 'shape-labels']],
    ['members', ['calendar-display', 'shape-families']],
    ['EMPTY', ['article-vocabulary', 'radical-index']],
    ['HAN', ['second-encounter', 'kanji-context', 'cloze-annotation-guard']],
    ['isObject', ['second-encounter', '+encounter-library']],
    ['tokenReading', ['second-encounter', '+dictionary']],
    ['text', ['kanji-context', 'shape-labels', 'pinned-word-study']],
    ['own', ['kanji-context', 'shape-labels', 'radical-index', 'further-english']],
    ['sequence', ['kanji-context', 'pinned-word-study']],
    ['hira', ['kanji-context', 'word-examples']],
    ['cached', ['shape-labels', 'radical-room', 'shape-families']],
    ['scalar', ['radical-index', 'shape-families']],
    ['owns', ['+host', 'shape-families']],
  ]);
  const scopes = new Set();
  for (const [name, claims] of owners) {
    if (claims.length < 2) continue;
    if (claims.some(r => !overlap.get(name)?.some(owner =>
      r.path === 'modules/' + owner.replace(/^\+/u, '') + '.mjs' &&
      owner.startsWith('+') === r.localExports.has(name))))
      throw new Error('Duplicate authored declaration ' + name);
    for (const claim of claims) if (!claim.localExports.has(name)) scopes.add(claim);
  }
  const aliases = new Map();
  function reserve(record, name, local) {
    if (!record.declarations.has(local) || owners.get(local)?.length !== 1 || (owners.has(name) && name !== local))
      throw new Error('Unsupported authored export alias ' + name + ' in ' + record.path);
    if (name === local) return;
    const prior = aliases.get(name);
    if (prior && (prior !== record || record.names.get(name) !== local))
      throw new Error('Ambiguous authored export alias ' + name);
    aliases.set(name, record);
    record.names.set(name, local);
  }
  for (const record of records.values()) {
    for (const [name, local] of record.aliases) reserve(record, name, local);
    for (const entry of record.imports) {
      if (!entry.target || entry.name === entry.imported) continue;
      reserve(entry.target, entry.name, entry.target.aliases.get(entry.imported) ?? entry.imported);
    }
  }
  // A declaration lifted from a sibling must never supply a missing
  // import. The generated data table stays local to its sole importer.
  // A flat declaration is visible everywhere in the lift. Reject even a
  // typeof reference from a sibling that did not bind that name in ESM.
  const wrapped = row => row.names.size || scopes.has(row) || row.imports.some(({name, imported, target}) =>
    target && (target.dataName || (name !== imported && row.path !== CORRIDOR)));
  const guarded = new Set(aliases.keys()), delayed = new Set(aliases.keys());
  for (const record of records.values()) {
    if (record.dataName) continue;
    for (const name of record.localExports) {
      guarded.add(name);
      if (wrapped(record)) delayed.add(name);
    }
    if (!wrapped(record)) for (const name of record.declarations) guarded.add(name);
  }
  // Wrapping turns hoisted functions into const bindings. These are the
  // only reviewed early uses. Emit their providers before the callers.
  const early = new Map([
    ['corridor.js:createRadicalVisits', 'modules/radical-room.mjs'],
    ['modules/article-vocabulary-host.mjs:createArticleVocabulary', 'modules/article-vocabulary.mjs'],
    ['modules/article-vocabulary-host.mjs:calendarPlan', 'modules/calendar-context.mjs'],
  ]);
  const providers = new Set(early.values());
  const declarations = [];
  for (const record of records.values()) {
    if (record.dataName) continue; // The generated table is private to its one importer.
    const { source, names } = record;
    const prelude = [], late = new Set();
    const forbidden = new Set([...guarded].filter(k => !record.declarations.has(k)));
    for (const {name,imported,target} of record.imports) {
      if (!target && (owners.has(name) || aliases.has(name))) throw new Error('External binding conflict ' + name);
      if (target && (target.dataName || imported !== name) && record.localExports.has(name))
        throw new Error('Unsupported reexport of private import ' + name);
      if (target) forbidden.delete(name);
      if (target && delayed.has(name) && !(imported === name &&
          early.get(record.path + ':' + name) === target.path && target.ast.body.some(stmt =>
            declared(stmt).some(d => d.type === 'FunctionDeclaration' && d.id?.name === name)))) late.add(name);
      if (target?.dataName) prelude.push(target.source);
      else if (target && imported !== name && record.path !== CORRIDOR) prelude.push('const ' + name + ' = ' + imported + ';');
    }
    // New spellings must never capture a use from an unrelated module.
    const importedNames = new Set(record.imports.map(entry => entry.name));
    // Follow only statically named local calls from initializers. A local
    // helper must not conceal a read of a binding that the block delayed.
    const pending = new Set(), functions = new Map();
    if (late.size) for (const stmt of record.ast.body) for (const d of declared(stmt)) {
      if (d.type === 'FunctionDeclaration') functions.set(d.id.name,d);
      if (d.type === 'VariableDeclaration') for (const v of d.declarations)
        if (v.id.type === 'Identifier' && v.init?.params) functions.set(v.id.name,v.init);
    }
    function checkUse(node, shadows = new Set(), immediate = true, invoked = false) {
      if (!node?.type || node.type === 'ImportDeclaration' || node.type === 'ExportSpecifier') return;
      const loop = node.type === 'ForStatement' ? node.init :
        (node.type === 'ForOfStatement' || node.type === 'ForInStatement') ? node.left : null;
      const own = loop?.type === 'VariableDeclaration' && loop.kind !== 'var' ? declarationNames(loop) :
        node.type === 'BlockStatement' ? node.body.flatMap(declarationNames) :
        node.params ? [node.id?.name, ...node.params.flatMap(p => patternNames(p))] : [];
      if (own.some(n => importedNames.has(n) || forbidden.has(n))) shadows = new Set([...shadows,...own]);
      const write = node.type === 'UpdateExpression' ? node.argument :
        ['AssignmentExpression','ForOfStatement','ForInStatement'].includes(node.type) ? node.left : null;
      if (write && patternNames(write).some(name => importedNames.has(name) && !shadows.has(name))) throw new Error('Reassigned authored import in ' + record.path);
      if (node.type === 'Identifier' && forbidden.has(node.name) && !shadows.has(node.name)) throw new Error('Unbound authored alias ' + node.name + ' in ' + record.path);
      if (immediate && node.type === 'Identifier' && late.has(node.name) && !shadows.has(node.name))
        throw new Error('Unsupported eager binding ' + node.name + ' in ' + record.path);
      if (immediate && late.size && (node.callee || node.tag)) {
        const call = node.callee ?? node.tag;
        const fn = ['call','apply'].includes(call.property?.name) ? call.object : call;
        if (functions.has(fn.name)) pending.add(fn.name);
      }
      const now = immediate && (!node.params || invoked);
      for (const child of Object.values(node)) {
        if (node.type === 'MemberExpression' && !node.computed && child === node.property) continue;
        if (node.type === 'Property' && !node.computed && !node.shorthand && child === node.key) continue;
        if (Array.isArray(child)) child.forEach(part => checkUse(part,shadows,now));
        else if (child?.type) checkUse(child,shadows,now,child === node.callee || child === node.tag || (invoked && child === node.object));
      }
    }
    if (forbidden.size || importedNames.size) checkUse(record.ast);
    for (const name of pending) checkUse(functions.get(name), new Set(), true, true);
    const privateScope = prelude.length || names.size || scopes.has(record);
    if (!privateScope && !names.size) { declarations.push(source); continue; }
    const direct = [...record.declarations].filter(name => record.localExports.has(name));
    const exposed = new Set([...direct, ...names.values()]);
    for (const statement of record.ast.body) for (const d of declared(statement)) {
      if (d.type === 'VariableDeclaration' && d.kind !== 'const' && declarationNames(d).some(n => exposed.has(n)))
        throw new Error('Unsupported mutable lifted export in ' + record.path);
    }
    // Snapshotting a live export would give the VM a stale value.
    // Refuse writes, including destructuring, even beneath a function.
    function immutable(node) {
      if (!node || typeof node.type !== 'string') return;
      const target = node.type === 'UpdateExpression' ? node.argument
        : ['AssignmentExpression', 'ForOfStatement', 'ForInStatement'].includes(node.type) ? node.left : null;
      if (patternNames(target).some(n => exposed.has(n)) ||
          (node.type === 'CallExpression' && node.callee?.name === 'eval'))
        throw new Error('Unsupported mutable lifted export in ' + record.path);
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) child.forEach(immutable);
        else immutable(child);
      }
    }
    immutable(record.ast);
    if (privateScope) {
      const keys = [...direct, ...record.aliases.keys()].join(', ');
      const body = [...prelude,source,...Array.from(record.aliases,([n,v]) => 'const '+n+' = '+v+';')].join('\n');
      const block = 'const { ' + keys + ' } = (() => {\n' + body + '\nreturn { ' + keys + ' };\n})();';
      if (record.aliases.size || providers.has(record.path)) declarations.unshift(block);
      else declarations.push(block);
    } else declarations.push(source);
    for (const [name, local] of names) if (!record.aliases.has(name)) declarations.push('const ' + name + ' = ' + local + ';');
  }
  return { source: declarations.join('\n\n'), files };
}
