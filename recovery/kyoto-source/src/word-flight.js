// Verify the one displayed occurrence. A missing or ambiguous witness can
// support a flight to the word's own stars, but never a substitute sentence.
export function wordFlight(wi, selected, { wordRows, sentByWord, sentences, starRecords, kanjiByChar, hideWordSet }) {
  if (!Number.isInteger(wi) || wi < 0 || hideWordSet?.has(wi)) return null;
  const word = wordRows[wi];
  if (!word?.[0] || !Array.isArray(word[4])) return null;
  const text = word[0], stars = [];
  const isReal = (ki, ch) => Number.isInteger(ki) && ki >= 0 && starRecords[ki]?.ch === ch;
  for (const ch of text) {
    const ki = kanjiByChar.get(ch);
    if (ki == null) continue;
    if (!isReal(ki, ch) || !word[4].includes(ki)) return null;
    if (!stars.includes(ki)) stars.push(ki);
  }
  if (!stars.length || !word[4].every(k => stars.includes(k))) return null;
  const route = { wi, text, stars, sentence: null };
  const choices = sentByWord.get(wi);
  if (!choices?.length || !Number.isInteger(selected)) return route;
  const at = ((selected % choices.length) + choices.length) % choices.length;
  const link = choices[at], row = link && sentences.get(link.sid);
  if (!row || row[0] !== link.sid || typeof row[2] !== 'string') return route;
  const jaText = row[2];
  let start = link.pos;
  if (start === -1) {
    start = jaText.indexOf(text);
    if (start < 0 || start !== jaText.lastIndexOf(text)) return route;
  }
  const len = link.len || text.length;
  if (!Number.isInteger(start) || start < 0 || len !== text.length ||
      jaText.slice(start, start + len) !== text) return route;
  const seq = [];
  // The corpus stores UTF-16 offsets. Keep them while iterating whole glyphs.
  let i = 0;
  for (const ch of jaText) {
    const ki = kanjiByChar.get(ch);
    if (isReal(ki, ch)) seq.push({ ki, ch, charIndex: i });
    i += ch.length;
  }
  const end = start + len;
  if (new Set(seq.map(s => s.ki)).size < 2) return route;
  if (!stars.every(k => seq.some(s => s.ki === k && s.charIndex >= start && s.charIndex < end))) return route;
  // The existing geometry has room for ten successive characters. Never
  // announce more animated stops than the actual beam contains.
  const first = seq.findIndex(s => s.charIndex >= start && s.charIndex < end);
  const stop = seq.findIndex(s => s.charIndex >= end);
  const after = stop < 0 ? seq.length : stop;
  if (first < 0 || after - first > 10) return route;
  const from = Math.max(0, Math.min(first, seq.length - 10));
  route.sentence = { sid: link.sid, artId: row[1], jaText, enText: row[3] || '',
    seq: seq.slice(from, from + 10), focus: { wi, start, end, text } };
  return route;
}
