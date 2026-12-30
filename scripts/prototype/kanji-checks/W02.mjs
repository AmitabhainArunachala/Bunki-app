/** W02 · wall-does-not-reach-into-the-sky. The Wall asks the app for the sky instead of taking a global name, so it also
 * works where there is no sky; "Open in Sky" still flies to a kanji or a word, and the sky still rests behind the Wall.
 *
 * What a change must give this check: one method of posterHost() or more that reads `window.__SKY__` and carries out, or
 * hands over, the sky's three acts `setPaused`, `openWord` and `openKanji` (the method's name is free), and its use in
 * the kanji folders as `host.<name>`.
 * How it could be true for nothing: the calls go and the buttons with them, or the global is read under another spelling.
 * So the word `__SKY__` may stand nowhere in the code of a kanji file, not even in a string, and each of the three acts
 * has to be behind a method of the port that the Wall uses. */
import {
  kanjiScripts,
  namesBehind,
  portOf,
  short,
  some,
  treeOf,
  usesOfPort,
  walk,
} from './source.mjs';

const ACTS = ['setPaused', 'openWord', 'openKanji'];

/** Every name a file calls something by: `sky.openWord` speaks of openWord. */
const spokenIn = (t, path) => {
  const names = new Set();
  walk(treeOf(t, path), (node) => {
    if (node.type === 'MemberExpression' && !node.computed) names.add(node.property.name);
  });
  return names;
};

export const check = {
  id: 'W02',
  needs: 'source',
  async run(t) {
    const files = kanjiScripts(t);
    const places = files.flatMap((path) => {
      const lines = new Set();
      walk(treeOf(t, path), (node) => {
        const word =
          node.type === 'Identifier'
            ? node.name
            : node.type === 'Literal'
              ? String(node.value)
              : node.type === 'TemplateElement'
                ? node.value.raw
                : '';
        if (word.includes('__SKY__')) lines.add(node.loc.start.line);
      });
      return [...lines].map((line) => `${short(path)}:${line}`);
    });
    const doors = portOf(t)
      .map(([name, body, path]) => [name, namesBehind(t, body, path)])
      .filter(([name, names]) => names.has('__SKY__') && usesOfPort(t, files, name).length);
    const lost = ACTS.filter(
      (act) =>
        !doors.some(([, names]) => names.has(act)) &&
        !(doors.length && files.some((path) => spokenIn(t, path).has(act))),
    );
    return {
      ok: !places.length && !lost.length,
      saw:
        (places.length
          ? `${places.length} lines read window.__SKY__: ${some(places, 7)}`
          : 'no kanji file reads window.__SKY__') +
        (lost.length
          ? `; the Wall uses no method of the port for ${lost.join(', ')}`
          : '; the port gives the Wall the three acts of the sky'),
    };
  },
};
