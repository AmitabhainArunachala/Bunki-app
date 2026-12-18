import { wordFlight } from './word-flight.js';

// The star table carries dictionary readings AND the kana covered in this spelling.
// Never infer those boundaries by slicing the reading or matching the first kana.
const wholeOnly = new Set(['日本', '天皇']); // same exceptions as Star 7 readShown
const kana = /^[ぁ-ゖァ-ヶー]+$/u;
const han = /^\p{Script=Han}$/u;

export function wordPieces(wi, data) {
  const { wordRows, readIn, staleReadings, hideWordSet, kanjiByChar, starRecords, wordsOf } = data;
  if (!Number.isInteger(wi) || wi < 0 || !readIn || !staleReadings || staleReadings.has(wi) ||
      hideWordSet?.has(wi) || !Object.hasOwn(readIn, wi)) return null;
  const row = wordRows[wi], table = readIn[wi];
  if (!Array.isArray(row) || !Array.isArray(row[4]) || !Array.isArray(table) || !Array.isArray(table[1])) return null;
  const [text, reading] = row, [kind, pieces] = table;
  if (typeof text !== 'string' || typeof reading !== 'string' || !kana.test(reading) ||
      /[々〻]/u.test(text) || text === '何' || text === '阿礼') return null;
  const ids = new Set(), parts = [];
  let n = 0, composed = '', offset = 0;
  for (const ch of text) {
    if (han.test(ch)) {
      const ki = kanjiByChar.get(ch);
      if (!Number.isInteger(ki) || ki < 0 || starRecords[ki]?.ch !== ch ||
          !row[4].includes(ki) || !wordsOf[ki]?.includes(wi)) return null;
      ids.add(ki);
      if (kind !== 'word') {
        const p = pieces[n++];
        if (!Array.isArray(p) || p[0] !== ch || typeof p[1] !== 'string' || !p[1] ||
            !['on', 'kun'].includes(p[2]) || (kind !== 'mixed' && p[2] !== kind) ||
            typeof p[3] !== 'string' || !kana.test(p[3])) return null;
        parts.push({ ch, offset, at: composed.length, kana: p[3] });
        composed += p[3];
      }
    } else if (kana.test(ch)) composed += ch;
    else return null;
    offset += ch.length;
  }
  if (!ids.size || !row[4].every(id => ids.has(id))) return null;
  if (kind === 'word') {
    const p = pieces[0];
    if (pieces.length !== 1 || !Array.isArray(p) || p[2] !== 'whole' || p[3] !== reading) return null;
    return { text, reading, parts: [] };
  }
  if (!['on', 'kun', 'mixed'].includes(kind) || n !== pieces.length || composed !== reading) return null;
  return { text, reading, parts: wholeOnly.has(text) ? [] : parts };
}

// The selected occurrence is owned by the immediately preceding word visit.
// A glyph elsewhere in that same line, a star tap, or an older visit is insufficient.
export function sourceReading(parent, child, data) {
  const visit = child?.source, captured = visit?.sentence;
  if (parent?.kind !== 'w' || child?.kind !== 'k' || !captured?.focus ||
      parent.id !== captured.focus.wi || !Number.isInteger(parent.sentIdx) ||
      !Number.isInteger(visit.at)) return null;
  const current = wordFlight(parent.id, parent.sentIdx, data)?.sentence;
  if (!current || current.sid !== captured.sid || current.artId !== captured.artId ||
      current.jaText !== captured.jaText || current.focus.text !== captured.focus.text ||
      current.focus.start !== captured.focus.start || current.focus.end !== captured.focus.end) return null;
  const { start, end } = current.focus;
  if (visit.at < start || visit.at >= end || !current.seq.some(s =>
      s.charIndex === visit.at && s.ki === child.id && s.ch === visit.ch)) return null;
  const word = wordPieces(parent.id, data);
  if (!word || word.reading !== visit.reading || Array.from(word.text).filter(c => han.test(c)).length < 2) return null;
  const offset = visit.at - start;
  const part = word.parts.find(p => p.offset === offset && p.ch === visit.ch);
  if (word.parts.length && !part) return null;
  return { ...word, offset, part, ch: visit.ch };
}

// Compare the selected occurrence with one word on this actual page. The
// returned kana are spelling spans in two words, never a pronunciation rule
// or evidence that the two words share a sense.
export function readingContext(parent, child, page, data) {
  const chosen = sourceReading(parent, child, data);
  if (!chosen) return null;
  const gloss = wi => typeof data.wordRows[wi]?.[2] === 'string' ? data.wordRows[wi][2].trim() : '';
  const { sid, artId, jaText, focus } = child.source.sentence;
  const left = { ...chosen, wi: parent.id, gloss: gloss(parent.id),
    line: { sid, artId, jaText, start: focus.start } };
  const pair = { left, right: null };
  if (!chosen.part || !Array.isArray(page)) return pair;

  // sentByWord has already applied the headword-specific exclusions. Insist
  // on a stored position for a second sentence, even if the spelling occurs
  // only once. A single kanji sentence needs no second star to be readable.
  function otherLine(wi, text) {
    const links = data.sentByWord.get(wi);
    if (!Array.isArray(links)) return null;
    for (const link of links.slice(0, 6)) {
      if (!Number.isInteger(link?.sid) || link.sid === sid ||
          !Number.isInteger(link.pos) || link.pos < 0 || link.len !== text.length) continue;
      const row = data.sentences.get(link.sid);
      if (!Array.isArray(row) || row[0] !== link.sid || !Number.isInteger(row[1]) ||
          typeof row[2] !== 'string' || row[2] === jaText ||
          row[2].slice(link.pos, link.pos + link.len) !== text ||
          row[2].includes(chosen.text)) continue;
      if (row[1] < -3 || (row[1] >= 0 && data.articles?.get(row[1])?.[0] !== row[1])) continue;
      return { sid: link.sid, artId: row[1], jaText: row[2], start: link.pos };
    }
    return null;
  }

  let best = -1;
  for (const wi of page.slice(0, 6)) {
    if (wi === parent.id) continue;
    const word = wordPieces(wi, data);
    if (!word || word.text === chosen.text || word.text.includes(chosen.text)) continue;
    const same = word.parts.filter(p => p.ch === chosen.ch);
    if (same.length !== 1) continue;
    const part = same[0];
    const line = otherLine(wi, word.text);
    const others = data.wordRows[wi][4].filter(k => k !== child.id);
    const familiar = others.length && others.every(k => data.starRecords[k]?.masteryStage === 1);
    // Prefer a second sentence, a changed spelling of the reading, then
    // already familiar companions. Ties keep the order seen on the page.
    const score = (line ? 4 : 0) + (part.kana !== chosen.part.kana ? 2 : 0) + (familiar ? 1 : 0);
    if (score <= best) continue;
    best = score;
    pair.right = { ...word, wi, ch: chosen.ch, offset: part.offset, part, gloss: gloss(wi), line };
  }
  return pair;
}
