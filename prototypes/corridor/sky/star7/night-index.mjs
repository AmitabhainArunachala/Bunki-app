// The night index: what the star chart can open, checked against the loaded world W.
// Pure: it changes nothing in W and keeps its visits in the instance (this is not Study).
// A family, character or word that W does not back in both directions is left out, not guessed.

const MARKS = [...'人言手水木糸宀一'];
const FIND_MAX = 24;
const RECENT_MAX = 8;

const { freeze } = Object;
const isText = s => typeof s === 'string' && s.trim() !== '';
const firstGrapheme = s => (isText(s) && s.trim().match(/^\P{M}\p{M}*/u)?.[0]) || '';
const signOf = c =>
  (c.ft?.key === c.key && firstGrapheme(c.ft?.sign)) || firstGrapheme(c.label) || firstGrapheme(c.key);

// For search keys only, never for display. Katakana becomes hiragana, the affix mark ～ goes,
// and every form in "足; 脚" or "朗らか(な)" gets a line of its own.
const fold = s => s.normalize('NFKC')
  .replace(/[\s~〜]+/g, '')
  .replace(/[ァ-ヶヽヾ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
  .replace(/[;、]/g, '\n')
  .replace(/^([^(\n]*)\(([^()\n]*)\)/gm, '$1\n$1$2')
  .trim();

const usable = W => {
  const st = W?.star;
  return st?.ok === true && st.hid instanceof Set
    && (ArrayBuffer.isView(st.con) || Array.isArray(st.con))
    && [st.realms, st.cons, st.words, W.rdS, W.D?.kanji, W.D?.words].every(a => Array.isArray(a));
};

export function makeNightIndex(W) {
  if (!usable(W)) return null;
  const { star: st, D } = W;

  const regionAt = new Map();
  for (const r of st.realms) {
    if (!Number.isInteger(r?.i) || regionAt.has(r.i)) continue;
    regionAt.set(r.i, { i: r.i, mark: r.mark || MARKS[r.i] || '', ja: r.ja ?? '', en: r.en ?? '', families: [] });
  }

  const families = new Map();
  const stars = new Map(); // k => {ci, text}, only for characters with a verified family
  for (const c of st.cons) {
    const region = regionAt.get(c?.realm);
    if (!region || !Number.isInteger(c.i) || families.has(c.i) || !Array.isArray(c.members)) continue;
    const sign = signOf(c);
    if (!sign) continue;
    const members = [];
    for (const k of c.members) {
      const text = D.kanji[k]?.[0];
      if (!Number.isInteger(k) || st.con[k] !== c.i || stars.has(k) || !isText(text)) continue;
      stars.set(k, { ci: c.i, text });
      members.push(k);
    }
    if (!members.length) continue;
    families.set(c.i, freeze({
      ci: c.i, region: region.i, sign, ja: c.nameJa ?? '', en: c.gloss ?? '', members: freeze(members),
    }));
    region.families.push(c.i);
  }
  if (!families.size) return null;
  const regions = freeze([...regionAt.values()]);
  for (const r of regions) { freeze(r.families); freeze(r); }

  // The lists behind the lazy records, as they were when the index was made.
  const words = D.words.slice();
  const readings = W.rdS.slice();
  const postings = st.words.slice();
  const hidden = new Set(st.hid);

  const memo = make => {
    const made = new Map();
    return id => {
      if (!made.has(id)) made.set(id, make(id));
      return made.get(id);
    };
  };

  const postedOn = memo(k => new Set(Array.isArray(postings[k]) ? postings[k] : []));

  const wordRecord = memo(wi => {
    const { 0: text, 4: members } = words[wi];
    const reading = readings[wi];
    if (!isText(text) || !isText(reading) || !Array.isArray(members) || !members.length) return null;
    if (new Set(members).size !== members.length) return null;
    const backed = k => stars.has(k) && postedOn(k).has(wi) && text.includes(stars.get(k).text);
    if (!members.every(backed)) return null;
    return freeze({ kind: 'word', id: wi, text, reading, members: freeze([...members]) });
  });
  // Keep the original record for auditing reciprocal links. A route to
  // one particular spelling must use only the letters actually in it.
  const word = (wi, letter) => {
    const source=Number.isInteger(wi) && words[wi] && !hidden.has(wi) ? wordRecord(wi) : null;
    if (!source || letter == null) return source;
    if (letter !== -1 && !source.members.includes(letter)) return null;
    const forms=source.text.split(/[;；、]/u).map(s=>s.split(/[(（]/u)[0].trim()).filter(Boolean);
    const glyph=stars.get(letter)?.text;
    const text=glyph ? forms.find(t=>t.includes(glyph)) : forms[0];
    if (!text || (W.starForm && W.starForm(wi,letter)!==text)) return null;
    if (source.text===text) return source;
    const members=source.members.filter(k=>text.includes(stars.get(k).text));
    if (!members.length) return null;
    return freeze({...source,text,members:freeze(members),letter:letter>=0 ? letter : members[0]});
  };

  const characterRecord = memo(k => freeze({
    kind: 'kanji', id: k, ...stars.get(k),
    words: freeze([...postedOn(k)].filter(wi => word(wi)?.members.includes(k))),
  }));
  const character = k => (stars.has(k) ? characterRecord(k) : null);

  // Built on the first search: each form stands between line breaks, so one includes() tells
  // a whole form from a prefix from a fragment.
  let keys = null;
  const searchKeys = () => (keys ??= {
    glyphs: new Map([...stars].map(([k, s]) => [fold(s.text), k])),
    words: words.map((w, wi) => (isText(w?.[0]) && isText(readings[wi])
      ? { text: `\n${fold(w[0])}\n`, reading: `\n${fold(readings[wi])}\n` } : null)),
  });

  const find = query => {
    const q = typeof query === 'string' ? fold(query) : '';
    if (!q) return [];
    const { glyphs, words: wordKeys } = searchKeys();
    const whole = `\n${q}\n`, start = `\n${q}`;
    const spelled = [], read = [], prefixed = [], containing = [];
    wordKeys.forEach((key, wi) => {
      if (!key || !(key.text.includes(q) || key.reading.includes(q))) return;
      if (key.text.includes(whole)) spelled.push(wi);
      else if (key.reading.includes(whole)) read.push(wi);
      else if (key.text.includes(start) || key.reading.includes(start)) prefixed.push(wi);
      else containing.push(wi);
    });
    const found = glyphs.has(q) ? [character(glyphs.get(q))] : [];
    for (const wi of [...spelled, ...read, ...prefixed, ...containing]) {
      if (found.length === FIND_MAX) break;
      const wholeEntry = word(wi);
      if (!wholeEntry) continue;
      if (!/[;；、]/u.test(wholeEntry.text)) { found.push(wholeEntry); continue; }
      const forms=wholeEntry.members.map(k=>word(wi,k)).filter(Boolean);
      const exact=forms.find(w=>fold(w.text)===q);
      const hit=exact || forms.find(w=>fold(w.text).includes(q)) || forms[0];
      if (hit) found.push(hit);
    }
    return found;
  };

  const visited = new Set(); // oldest visit first
  const visit = ci => {
    if (!families.has(ci)) return false;
    visited.delete(ci);
    visited.add(ci);
    return true;
  };
  const seen = ci => visited.has(ci);
  const recent = () => [...visited].slice(-RECENT_MAX).reverse();
  const count = region => (region === undefined
    ? visited.size : regionAt.get(region)?.families.filter(seen).length ?? 0);
  const next = region => regionAt.get(region)?.families.find(ci => !seen(ci)) ?? null;

  return { regions, families, character, word, find, visit, seen, recent, count, next,
    readFamilies: () => [...visited] };
}
