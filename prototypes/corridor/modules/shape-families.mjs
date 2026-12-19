// Exact shape families for the Parts finder. Classical radicals, positional
// variants and individual character decompositions have independent indexes.
const familyOwns = (table, key) => table != null && Object.hasOwn(table, key);
const familyScalar = c => typeof c === 'string' && [...c].length === 1 && !/[\ud800-\udfff]/u.test(c);

// Quick mismatch check across a display prefix and its extension. Actual
// integrity is the package SHA-256 check and source reconstruction at build.
export function shapeCheck(part, chars) {
  let value = 2166136261;
  for (const c of [part, ...chars]) value = Math.imul(value ^ c.codePointAt(0), 16777619);
  return value >>> 0;
}

function familyMembers(kanji, part, record, tails) {
  if (!familyScalar(part) || record?.c !== part || !Array.isArray(record.kanji) ||
      !Number.isInteger(record.kanjiCount) || record.kanjiCount < 0) return null;
  const chars = [...record.kanji];
  const needsTail = record.kanjiCount > chars.length;
  if (needsTail !== familyOwns(tails, part)) return null;
  const row = needsTail ? tails[part] : null;
  if (needsTail) {
    if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string') return null;
    chars.push(...row[0]);
  }
  if (chars.length !== record.kanjiCount || new Set(chars).size !== chars.length ||
      chars.some(c => !familyScalar(c) || !familyOwns(kanji, c) || kanji[c]?.c !== c ||
        !Number.isInteger(kanji[c].st) || kanji[c].st < 1)) return null;
  if (needsTail && row[1] !== shapeCheck(part, chars)) return null;
  return chars;
}

export function createShapeIndex({ kanji, radicals }, tails) {
  const rows = new Map(), containing = new Map(), uncertain = new Set();
  for (const [part, record] of Object.entries(radicals || {})) {
    const chars = familyMembers(kanji, part, record, tails);
    if (!chars) { uncertain.add(part); continue; }
    rows.set(part, new Set(chars));
    for (const c of chars) {
      if (!containing.has(c)) containing.set(c, []);
      containing.get(c).push(part);
    }
  }

  // A missing family is different from an empty intersection. Leave an
  // uncertain next choice available so it can explain its own failure.
  return (parts, strokes = null) => {
    if (!Array.isArray(parts) || parts.some(p => !rows.has(p)) ||
        (strokes != null && (!Number.isInteger(strokes) || strokes < 1))) return null;
    if (!parts.length && strokes == null) return { hits: [], coPresent: null, counts: new Map() };
    const sets = parts.map(p => rows.get(p)).sort((a,b) => a.size - b.size);
    const hits = [], counts = new Map(), coPresent = new Set([...parts, ...uncertain]);
    for (const c of sets[0] || Object.keys(kanji)) {
      if (!sets.every(set => set.has(c))) continue;
      const n = kanji[c].st;
      counts.set(n, (counts.get(n) || 0) + 1);
      if (strokes != null && n !== strokes) continue;
      hits.push(c);
      for (const p of containing.get(c) || []) coPresent.add(p);
    }
    hits.sort((a,b) => kanji[a].st - kanji[b].st || a.codePointAt(0) - b.codePointAt(0));
    return { hits, coPresent, counts };
  };
}

let familyCached;
export function shapeIndexFor(data, tails) {
  const { kanji, radicals } = data;
  if (!familyCached || familyCached.kanji !== kanji || familyCached.radicals !== radicals || familyCached.tails !== tails) {
    familyCached = { kanji, radicals, tails, query: createShapeIndex(data, tails) };
  }
  return familyCached.query;
}
