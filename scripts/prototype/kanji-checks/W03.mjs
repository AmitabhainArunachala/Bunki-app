/** W03 · wall-imports-stay-inside-the-boundary. Everything the Wall loads is its own or stands on a short list of shared
 * files, so the module can be lifted out of the app without surprises.
 *
 * Read are all imports, early and late, and all addresses the scripts of the kanji folders build or fetch: `fetch(…)`,
 * `new URL('…', …)`, a text that reaches `fetch` by a name, and any other text that names a file which is there. An address
 * made with `import.meta.url` is counted from the script, every other one from the page, prototypes/corridor/, as the
 * browser does. It may point at a file in the kanji folders, at a file of `files`, or at a file of `shared` in the
 * boundary paper (its shape is in P01.mjs); an address where no file is lies outside.
 * How it could be true for nothing: a paper that lists the host as shared. The host and the modules in the ring with it
 * can never be shared; an address that is worked out while the app runs is a fault, because nobody can check it. */
import { dirname, posix } from 'node:path';
import {
  APP,
  boundary,
  importsOf,
  inFolder,
  isFile,
  kanjiFolders,
  kanjiScripts,
  short,
  some,
  treeOf,
  walk,
} from './source.mjs';

const isText = (node) =>
  (node?.type === 'Literal' && typeof node.value === 'string') ||
  (node?.type === 'TemplateLiteral' && !node.expressions.length);
const textOf = (node) => (node.type === 'Literal' ? node.value : node.quasis[0].value.cooked);
const OTHER_SITE = /^(?:[a-z][\w+.-]*:|\/\/|#)/iu;

/** Every address in a file that is not an import: [path from the top of the repository, or null, line]. */
function addressesOf(t, path) {
  const found = new Map();
  const program = treeOf(t, path);
  const line = (node) => node.loc.start.line;
  const unread = (node) => found.set(`? ${line(node)}`, [null, line(node)]);
  const from = (folder, address) =>
    posix.normalize(posix.join(folder, address.replace(/[?#].*$/u, '')));
  const add = (target, node) => found.set(`${target} ${line(node)}`, [target, line(node)]);

  // const HERE = import.meta.url; const wallUrl = new URL('…', HERE).href; const pageUrl = 'data/…'
  const known = new Map();
  walk(program, (node) => {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init)
      known.set(node.id.name, node.init);
  });
  const has = (node, test, depth = 0) => {
    let yes = false;
    walk(node, (one) => {
      yes ||= test(one);
      if (!yes && one.type === 'Identifier' && depth < 3 && known.has(one.name))
        yes = has(known.get(one.name), test, depth + 1);
      return !yes;
    });
    return yes;
  };
  const own = (node) => has(node, (one) => one.type === 'MetaProperty');
  const isUrl = (one) => one.type === 'NewExpression' && one.callee.name === 'URL';
  const folderOf = (base) => (base && own(base) ? dirname(path) : APP);

  const taken = new Set(); // texts that have been read as an address already
  const text = (node, folder) => {
    taken.add(node);
    const address = textOf(node);
    if (address && address !== '.' && !OTHER_SITE.test(address)) add(from(folder, address), node);
  };
  walk(program, (node) => {
    if (isUrl(node)) {
      const [first, base] = node.arguments;
      const named = first?.type === 'Identifier' ? known.get(first.name) : first;
      if (isText(named)) text(named, folderOf(base));
      else if (!own(first)) unread(node);
    }
    if (
      node.type === 'CallExpression' &&
      (node.callee.name ?? node.callee.property?.name) === 'fetch'
    ) {
      const [first] = node.arguments;
      const named = first?.type === 'Identifier' ? known.get(first.name) : first;
      if (isText(named)) {
        if (!taken.has(named)) text(named, APP);
      } else if (!named || !has(named, isUrl)) unread(node);
    }
  });
  walk(program, (node) => {
    if (/^(?:Import|ExportNamed|ExportAll)Declaration$/u.test(node.type)) return !node.source;
    if (node.type === 'ImportExpression') return false;
    if (!isText(node) || taken.has(node)) return true;
    const address = textOf(node);
    if (!/^[\w@./-]*\/[\w@.-]+\.\w+(?:[?#]\S*)?$/u.test(address) || OTHER_SITE.test(address))
      return true;
    // nobody can see here from where it will be counted: from the page when a file is there, else from the script
    const target = [APP, dirname(path)]
      .map((one) => from(one, address))
      .find((one) => isFile(t, one));
    if (target) add(target, node);
    else if (/^\.{1,2}\//u.test(address)) add(from(APP, address), node);
    return true;
  });
  return [...found.values()];
}

export const check = {
  id: 'W03',
  needs: 'source',
  async run(t) {
    const folders = kanjiFolders(t);
    const paper = boundary(t);
    const ring = t
      .json(`${APP}modules/seams-cycle-ratchet.json`)
      .cycleNodes.map((path) => APP + path);
    const may = new Set([...(paper?.files ?? []), ...(paper?.shared ?? [])]);
    let count = 0;
    const outside = new Map();
    for (const path of kanjiScripts(t))
      for (const [target, line] of [
        ...importsOf(t, path).map((one) => [one.target, one.line]),
        ...addressesOf(t, path),
      ]) {
        count += 1;
        const at = `${short(path)}:${line}`;
        if (target === null) outside.set(`an address nobody can read at ${at}`, true);
        else if (!isFile(t, target)) outside.set(`${short(target)}, where no file is`, true);
        else if (!inFolder(folders, target) && (!may.has(target) || ring.includes(target)))
          outside.set(short(target), true);
      }
    if (count < 10) throw new Error(`only ${count} imports and addresses found in the Wall`);
    const list = [...outside.keys()].sort();
    return {
      ok: paper !== null && !list.length,
      saw:
        `${paper ? '' : 'no boundary paper; '}` +
        (list.length
          ? `of ${count} imports and addresses these leave the kanji folders${paper ? ' and are not on the paper' : ''}: ${some(list, 10)}`
          : `all ${count} imports and addresses stay inside the boundary or point at a shared file`),
    };
  },
};
