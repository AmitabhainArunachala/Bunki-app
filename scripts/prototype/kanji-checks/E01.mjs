/** E01 · one-entry. There is one way into the kanji module, `mountKanji({ root, host })`: whoever shows it, Bunki or a
 * page of its own, says where it goes and which app stands behind it.
 *
 * What a change must give this check: one script that exports a function named `mountKanji`, which takes one object with
 * `root` and `host` and uses both, inside a kanji folder (P01.mjs says which those are); and `bootKanjiPoster` in the
 * host, which imports that file and calls `mountKanji` with a `root` and the port.
 * How it could be true for nothing: an entry that nobody uses, or a second door beside it. So every import from outside
 * into the Wall's folder is read, and each has to point at the entry file. A screen that has moved out of the big file is
 * no door to the Wall and may be loaded by itself. That the Wall really stands in the `root` it is given is E03's. */
import {
  appScripts,
  declarationsOf,
  declaredIn,
  HOST,
  importsOf,
  inFolder,
  kanjiFolders,
  short,
  some,
  treeOf,
  walk,
  WALL,
} from './source.mjs';

export const ENTRY = 'mountKanji';
const names = (pattern) => (pattern?.properties ?? []).map((one) => one.key?.name);

/** The files that export the entry. */
export const entryFiles = (t) =>
  appScripts(t).filter((path) =>
    treeOf(t, path).body.some(
      (one) =>
        one.type === 'ExportNamedDeclaration' &&
        (one.declaration
          ? declarationsOf(t, path).some(
              ({ name, from }) => name === ENTRY && from === one.loc.start.line,
            )
          : !one.source && one.specifiers.some(({ exported }) => exported.name === ENTRY)),
    ),
  );

/** Whether a value is put to use: read here for more than handing it on, or handed to a function that reads it. */
function arrives(t, path, body, name) {
  let reads = 0;
  let handed = 0;
  let taken = 0;
  walk(body, (one, parent) => {
    if (one.type === 'Identifier' && one.name === name && parent.type !== 'Property') reads += 1;
    if (one.type !== 'CallExpression') return;
    one.arguments.forEach((argument, at) => {
      if (argument.type !== 'Identifier' || argument.name !== name) return;
      handed += 1;
      const next = one.callee.name && declaredIn(t, path, one.callee.name);
      if (!next) taken += 1; // not a function of the app's own top level: nothing more can be read here
      const parameter = next?.node.params?.[at];
      const known = parameter?.left?.name ?? parameter?.name;
      if (!known) return;
      let uses = 0;
      walk(next.node.body, (inner) => {
        if (inner.type === 'Identifier' && inner.name === known) uses += 1;
      });
      if (uses) taken += 1;
    });
  });
  return reads === 0 || reads > handed || taken > 0;
}

export const check = {
  id: 'E01',
  needs: 'source',
  async run(t) {
    const folders = kanjiFolders(t);
    const entries = entryFiles(t);
    const ways = appScripts(t)
      .filter((path) => !inFolder(folders, path) && !path.endsWith('/sw.js'))
      .flatMap((path) =>
        importsOf(t, path)
          .filter(({ target }) => target && (inFolder([WALL], target) || entries.includes(target)))
          .map(({ target, line }) => ({ path, target, line })),
      );
    if (!ways.length) throw new Error('nothing in the app starts the kanji module');
    const today = `the app starts the Wall at ${some(ways.map((one) => `${short(one.path)}:${one.line} with ${short(one.target)}`))}`;

    if (entries.length !== 1)
      return {
        ok: false,
        saw: entries.length
          ? `${entries.length} files export ${ENTRY}: ${some(entries.map(short))}`
          : `no file exports ${ENTRY}; ${today}`,
      };
    const [entry] = entries;
    const faults = [];
    if (!inFolder(folders, entry)) faults.push(`${short(entry)} is outside the kanji folders`);

    const { node } = declarationsOf(t, entry).find(({ name }) => name === ENTRY);
    const work = node.type === 'FunctionDeclaration' ? node : node.declarations[0].init;
    const [first] = work?.params ?? [];
    const taken = first?.type === 'AssignmentPattern' ? first.left : first;
    const used = new Set();
    walk(work?.body, (one) => {
      if (one.type === 'Identifier') used.add(one.name);
      if (one.type === 'VariableDeclarator' && one.init?.name === taken?.name)
        for (const name of names(one.id)) used.add(name);
    });
    for (const name of ['root', 'host'])
      if (
        (taken?.type === 'ObjectPattern' && !names(taken).includes(name)) ||
        !used.has(name) ||
        !arrives(t, entry, work.body, name)
      )
        faults.push(`${ENTRY} does not take ${name} and use it`);
    if (work?.params.length !== 1) faults.push(`${ENTRY} does not take one object`);

    const beside = ways.filter(({ target }) => target !== entry);
    if (beside.length)
      faults.push(
        `other ways in: ${some(beside.map((one) => `${short(one.path)}:${one.line} to ${short(one.target)}`))}`,
      );
    const boot = declaredIn(t, HOST, 'bootKanjiPoster');
    let handed = false;
    let port = false;
    walk(boot?.node, (one) => {
      if (one.type !== 'CallExpression') return;
      if ((one.callee.name ?? one.callee.property?.name) === ENTRY) {
        const given = names(one.arguments[0]);
        handed ||= given.includes('root') && given.includes('host');
      }
      port ||= one.callee.name === 'posterHost';
    });
    if (!handed || !port)
      faults.push(`bootKanjiPoster does not call ${ENTRY} with a root and the port`);
    return {
      ok: !faults.length,
      saw: faults.length
        ? faults.join('; ')
        : `${short(entry)} exports ${ENTRY}({ root, host }), and it is the only file the app starts the Wall with`,
    };
  },
};
