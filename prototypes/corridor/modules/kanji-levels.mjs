/** Which kanji belongs to which level of the Kanken, by one list: the Wall's (sky/star7/wall.json), with its
 * twelve levels, 10級 first. Whoever asks hands in what the file holds (`D.wall`), and gets null while it is not
 * there: then nothing is said about levels, and nothing is guessed. Pure: no page, no imports.
 *
 * The lessons are cut from another table (`D.kanken`), and the ones a learner has kept are numbered by it. They do not
 * ask here. */
const read = new WeakMap();

/** The list, or null before the Wall's file is there.
 *   levels         the twelve names, 10級 first
 *   total          how many kanji there are on them
 *   has(kanji)     whether it is on one of them
 *   levelOf(kanji) its level, or null
 *   kanjiOf(level) the kanji of a level, in the file's order; none for a name that is no level */
export function kankenList(file) {
  const wall = file?.wall;
  if (!wall?.chars || !wall.tiers || !wall.levels) return null;
  const known = read.get(wall);
  if (known) return known;
  const levels = Object.freeze([...wall.levels]);
  const levelOf = new Map();
  const kanjiOf = new Map(levels.map((level) => [level, []]));
  [...wall.chars].forEach((kanji, at) => {
    const level = levels[wall.tiers[at] - 1];
    if (!level) return;
    levelOf.set(kanji, level);
    kanjiOf.get(level).push(kanji);
  });
  const list = Object.freeze({
    levels,
    total: levelOf.size,
    has: (kanji) => levelOf.has(kanji),
    levelOf: (kanji) => levelOf.get(kanji) ?? null,
    kanjiOf: (level) => kanjiOf.get(level) ?? [],
  });
  read.set(wall, list);
  return list;
}
