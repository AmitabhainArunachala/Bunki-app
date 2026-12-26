/**
 * facts (the app's own entry) + notes (written for the page) + found (real sentences and counts) + reviews (what teachers
 * decided) -> one entry in the bunki.entry/2 format. Pure: the same input always gives the same entry.
 */
import { createHash } from 'node:crypto';
import { decide, latest } from './review.mjs';
import { SCHEMA } from './schema.mjs';

export { decide, latest };

export const fingerprint = (t) => createHash('sha256').update(t).digest('hex').slice(0, 8);

const JMDICT = { source_type: 'primary_reference', source: 'jmdict', confidence: 'high' };
const KANJIDIC = { source_type: 'primary_reference', source: 'kanjidic', confidence: 'high' };
const WIKTIONARY = { source_type: 'primary_reference', source: 'wiktionary', confidence: 'high' };
const BUNKACHO = { source_type: 'primary_reference', source: 'bunkacho', confidence: 'high' };
const ai = (reviewer_note = null, confidence = 'low') => ({ source_type: 'ai_draft', source: 'bunki_ai', confidence, reviewer_note });

/** What each kind of text counts as, so the label comes from the source and not from a guess. */
const KIND_OF = { tanaka: ['everyday'], snow: ['everyday'], wikinews: ['news'], wikipedia: ['news'], wikisource: ['literary'], aozora: ['literary'], bunki_ai: ['news'] };

export function compile({ facts: f, notes: x, steps, found, reviews = [], sources }) {
  const claims = {};
  const last = latest(reviews);
  const say = (id, field, text, prov) => {
    if (claims[id]) throw new Error(`two records called ${id}`);
    if (!text?.trim()) throw new Error(`${id}: nothing to say`);
    const { url, ...p } = prov;
    const draft = { field, text, reviewer_note: null, license: sources[p.source].license, ...p, base: fingerprint(text) };
    if (url) draft.url = url;
    claims[id] = decide(draft, last[id]);
    return { $: id };
  };
  const know = (w) => ({ r: x.read?.[w] ?? '', m: [], ...f.peek?.[w], ...x.peek?.[w] });
  const words = (t) => {
    const l = steps[t];
    if (!l) throw new Error(`no word notes for ${t}`);
    return l.map(({ w, r, m, of }) => ({ w, r, m, of }));
  };
  const phrases = new Map();
  const phrase = (ja, en, { pic = null, prov = ai(), field = 'phrase' } = {}) => {
    if (!phrases.has(ja)) phrases.set(ja, { ja: say(`phrase.${ja}`, field, ja, prov), en: say(`phrase.${ja}.en`, `${field}, English`, en, prov), words: words(ja) });
    return { ...phrases.get(ja), pic };
  };

  /* meanings: the dictionary's own text is always kept; the shorter list written for the page stands beside it */
  let pos = '';
  const senses = f.entries.flatMap((e) => e.senses).map((s) => {
    pos = s.pos || pos;
    const n = Number(s.n);
    const shorter = x.senses?.[n];
    return {
      n,
      pos,
      voice: /intransitive/u.test(pos) ? '自' : /transitive/u.test(pos) ? '他' : null,
      full: say(`sense.${n}`, 'meaning', s.m.join(', '), JMDICT),
      short: shorter && shorter.join(', ') !== s.m.join(', ') ? say(`sense.${n}.short`, 'meaning, shortened', shorter.join(', '), ai('Shortened from the dictionary’s list', 'medium')) : null,
      tags: [
        ...(s.usage ? [say(`sense.${n}.usage`, 'register', s.usage.replace(' language', ''), JMDICT)] : []),
        ...(x.tags?.[n]?.register ? [say(`sense.${n}.register`, 'register', x.tags[n].register, ai())] : []),
        ...(x.tags?.[n]?.domain ? [say(`sense.${n}.domain`, 'where it is used', x.tags[n].domain, ai())] : []),
      ],
      notes: s.notes.map((q, i) => say(`sense.${n}.note.${i + 1}`, 'dictionary note', x.noteFix?.[q] ?? q, JMDICT)),
      rel: s.rel.map((r) => ({ kind: r.title, words: r.words.map((w) => ({ w, ...know(w) })) })),
      phrases: (x.under?.[n] ?? []).map(([ja, en, pic]) => phrase(ja, en, { pic })),
      pic: x.to?.[n] ?? null,
      thumb: x.thumbs?.[n] ?? null,
      start: !x.start || x.start.includes(n),
    };
  });

  /* sentences: from the corpora first; the label comes from where the sentence was published */
  const own = (list, t) => list?.[Object.keys(list ?? {}).find((q) => t.startsWith(q))];
  const rows = [...f.examples.lead, ...f.examples.folds.flatMap((q) => q.rows)].map((r) => ({ ja: r.line.map(([t]) => t).join(''), en: r.en, line: r.line }));
  for (const s of x.sentences ?? []) rows.push(s);
  const sentences = rows.map((s) => {
    const hit = found.sentences[s.ja] ?? s.from;
    if (!hit) throw new Error(`where is this from? ${s.ja}`);
    const id = `ex.${fingerprint(s.ja)}`;
    const human = hit.source !== 'bunki_ai';
    const mine = own(x.en, s.ja);
    const given = hit.en ?? s.en;
    const sense = own(x.sense, s.ja);
    const base = human ? { source_type: 'corpus', source: hit.source, confidence: 'high', url: hit.url } : ai('From a text AI wrote for Bunki', 'low');
    return {
      ja: say(id, 'sentence', s.ja, base),
      en: mine || (given && hit.enBy !== 'bunki_ai') ? (mine ? say(`${id}.en`, 'English', mine, ai(given ? 'Replaces the corpus’s own English' : null)) : say(`${id}.en`, 'English', given, base)) : say(`${id}.en`, 'English', given, ai('AI translation of a real sentence')),
      enSource: mine && given && hit.enBy !== 'bunki_ai' ? say(`${id}.en.source`, 'English in the corpus', given, base) : null,
      sense: sense ?? null,
      kinds: own(x.kinds, s.ja) ?? KIND_OF[hit.source],
      from: hit.title ?? sources[hit.source].name,
      first: (x.firsts ?? []).some((q) => s.ja.startsWith(q)),
      order: (x.firsts ?? []).findIndex((q) => s.ja.startsWith(q)),
      line: s.line ?? null,
      words: words(s.ja),
    };
  });
  sentences.sort((a, b) => (a.order < 0 ? 99 : a.order) - (b.order < 0 ? 99 : b.order));
  for (const s of sentences) delete s.order;

  const near = [...f.mixups.map((m) => [m.w, m.r, m.how]), ...(x.compare ?? [])];
  const opposite = [...new Set(f.entries.flatMap((e) => e.senses.flatMap((s) => s.rel.filter((r) => r.title === 'opposites').flatMap((r) => r.words))))];
  const level = f.facts.find((q) => q.startsWith('JLPT'));
  const note = x.useNoteNew ?? f.use?.note ?? x.useNote;
  const placed = new Set([...phrases.keys()]);
  const list = [...(f.use?.phrases ?? []).map((p) => [p.ja, p.en, x.where?.[p.ja]?.[1]]), ...(x.phrases ?? [])].filter(([t]) => !placed.has(t));
  const count = found.frequency;

  const entry = {
    schema: SCHEMA,
    word: f.word,
    reading: f.reading,
    slug: x.slug,
    lead: say('lead', 'short meaning', x.lead ?? f.lead, { ...JMDICT, confidence: 'medium' }),
    head: x.head ?? null,
    stem: { w: x.stemOf ?? f.word.slice(0, -1), r: x.stem ?? f.reading.slice(0, -1) },
    status: f.status,
    ...(x.hot ? { hot: x.hot } : {}), // other spellings of the word, set in red as it is
    checked: x.checked ?? null, // { by, on } once other AI models have read every AI text, and their finds are mended
    level: level ? { t: say('level', 'JLPT level', level, { ...JMDICT, source: 'jlpt', confidence: 'medium', reviewer_note: 'There is no official JLPT word list' }), n: level.replace('JLPT ', '') } : null,
    also: [...new Set([...f.entries[0].spellings.split('・').filter((w) => w !== f.word), ...f.entries[0].readings.split('・').filter((w) => w !== f.reading)].filter(Boolean))].map((w) => ({ w, r: x.read?.[w] ?? know(w).r })),
    alsoLine: x.alsoLine ? say('also', 'other readings', x.alsoLine, JMDICT) : x.also ? say('also', 'other spellings', x.also, ai()) : null,
    pitch: x.pitch && {
      n: x.pitch.n,
      t: say('pitch', 'pitch accent', `${f.reading} [${x.pitch.n}]`, { ...WIKTIONARY, reviewer_note: x.pitch.note ?? null }),
      forms: x.pitch.forms.map(([w, r, n, en, src]) => ({ w, r, n, en, t: say(`pitch.${w}`, `pitch accent, ${en}`, `${r} [${n}]`, src === 'rule' ? { ...WIKTIONARY, source: 'unidic', confidence: 'medium', reviewer_note: 'Worked out from UniDic’s compound rule, not looked up as a word' } : WIKTIONARY) })),
    },
    count: count && {
      ...count,
      t: say('count', 'how often it turns up', `${count.hits} of ${count.sentences.toLocaleString('en-US')} sentences`, { source_type: 'corpus', source: 'counted', confidence: 'medium', reviewer_note: 'Counted by program, not by hand' }),
      note: say('count.note', 'about the count', x.countNote, { source_type: 'primary_reference', source: 'ninjal', confidence: 'high' }),
    },
    define: f.define ? { ja: say('define', 'definition in Japanese', x.definex?.[0] ?? f.define.ja, ai('From Bunki’s own N2 deck')), en: x.definex ? say('define.en', 'definition, English', x.definex[1], ai()) : null, words: steps[f.define.ja] ? words(f.define.ja) : [] } : null,
    core: x.core ? say('core', 'core image', x.core, ai()) : null,
    groups: x.groups ?? null,
    senses,
    pair: x.pair ? { ...x.pair, t: say('pair', '自動詞 and 他動詞', `${x.pair.self.w} ⇄ ${x.pair.other.w}`, { ...WIKTIONARY, reviewer_note: null }), note: x.pair.note ? say('pair.note', 'about the pair', x.pair.note, ai()) : null } : null,
    use: {
      frame: x.frame ?? null,
      frameEnd: x.frameEnd ?? f.word,
      frameNote: x.frame ? say('frame', 'pattern', `${x.frame.map((q) => (Array.isArray(q) ? `［${q[0]}］` : q)).join('')}${x.frameEnd ?? f.word}`, ai()) : null,
      note: note ? say('use.note', 'how it is used', [note, x.usePlus].filter(Boolean).join(' '), ai()) : null,
      matrix: x.matrix ? { heads: x.matrix.heads, note: x.matrix.note ? say('matrix.note', 'about the particles', x.matrix.note, ai()) : null, rows: x.matrix.rows.map(([p, ...cells]) => ({ p, cells: cells.map((c, i) => (c ? { role: say(`matrix.${p}.${i + 1}`, 'particle', c[0], ai()), ...phrase(c[1], c[2]) } : null)) })) } : null,
      phrases: list.map(([ja, en, pic]) => phrase(ja, en, { pic })),
      idiomHead: x.idiomHead ?? null,
      idioms: (x.idioms ?? []).map(([ja, en, pic]) => phrase(ja, en, { pic, field: 'set phrase' })),
    },
    forms: f.forms.map((q) => ({ w: q.form, en: q.en, ja: q.ja })),
    formsNote: !f.forms.length ? null : say('forms', 'forms', `${f.forms.length} forms`, { ...WIKTIONARY, source: x.formsFrom ?? 'wiktionary', confidence: x.formsFrom ? 'medium' : 'high', reviewer_note: x.formsNote ?? null }),
    kanji: f.kanji.map((c) => ({
      c: c.c,
      t: say(`kanji.${c.c}`, 'kanji', [c.m.toLowerCase(), c.sense && c.sense !== c.m.toLowerCase() ? c.sense : ''].filter(Boolean).join(', '), KANJIDIC),
      here: c.sound || x.here?.[c.c] || '',
      kun: x.kun?.[c.c] ?? c.kun,
      on: c.on,
      strokes: c.st,
      parts: x.parts?.[c.c] ? say(`kanji.${c.c}.parts`, 'what the kanji is made of', x.parts[c.c], ai(null, 'medium')) : say(`kanji.${c.c}.parts`, 'what the kanji is made of', c.parts.join(' '), KANJIDIC),
      kin: c.kin.map((q) => ({ w: q.w, ...know(q.w) })),
      phrases: x.kanjiPhrases && c.c === x.kanjiAt ? x.kanjiPhrases.map(([ja, en, , pic]) => phrase(ja, en, { pic })) : [],
    })),
    history: x.history ? { rows: x.history.map((h, i) => ({ w: h.w, r: h.r ?? null, when: h.when ?? null, pic: h.pic ?? null, t: say(`history.${i + 1}`, 'history', h.t, { ...WIKTIONARY, confidence: h.confidence ?? 'high', reviewer_note: h.note ?? null }) })), poem: x.poem ? { ja: say('poem', 'old poem', x.poem.ja, { source_type: 'corpus', source: 'wikisource', confidence: 'high', url: x.poem.url }), en: say('poem.en', 'old poem, English', x.poem.en, ai()), by: x.poem.by, say: x.poem.say } : null } : null,
    near: [
      ...near.map(([w, r, how]) => ({ w, r, t: say(`near.${w}`, 'a word close to it', [how, x.howPlus?.[w]].filter(Boolean).join(' '), ai()) })),
      ...opposite.map((w) => ({ w, r: know(w).r, opposite: true, t: say(`near.${w}`, 'opposite', know(w).m.join(', '), JMDICT) })),
    ],
    builtHead: x.builtHead ?? null,
    built: [...f.built.map((q) => [q.w, q.r, (know(q.w).m.length ? know(q.w).m : [q.g]).slice(0, 2).join(', ')]), ...(x.built ?? [])].map(([w, r, g]) => ({ w, r, t: say(`built.${w}`, 'longer word', g, JMDICT) })),
    spelling: f.spelling
      ? {
          title: f.spelling.title,
          meta: f.spelling.meta,
          cards: f.spelling.cards.map((c, i) => {
            const y = x.spellx?.[i];
            const plain = (t) => t.replace(/\[([^|\]]+)\|([^\]]+)\]/gu, '$1');
            if (y && (plain(y.w) !== c.w || plain(y.note) !== c.note || `${y.ex.map(([t]) => plain(t)).join('。')}。` !== c.ex)) throw new Error(`the notes on ${c.w} differ from the source`);
            return { w: y?.w ?? c.w, t: say(`spell.${i + 1}`, 'which kanji', y?.note ?? c.note, BUNKACHO), en: x.spell?.[i] ? say(`spell.${i + 1}.en`, 'which kanji, English', x.spell[i], ai()) : null, ex: (y?.ex ?? []).map(([ja, en], j) => ({ ja, en: say(`spell.${i + 1}.ex.${j + 1}`, 'example, English', en, ai()) })), plain: y ? null : c.ex };
          }),
          foot: say('spell.foot', 'which kanji', x.footx?.[0] ?? f.spelling.foot.join(''), BUNKACHO),
          footEn: x.footx ? say('spell.foot.en', 'which kanji, English', x.footx[1], ai()) : null,
        }
      : null,
    sentences,
    ask: (x.ask ?? []).map((a, i) => ({ q: a.q, try: Boolean(a.try), t: a.p ? say(`ask.${i + 1}`, 'answer', a.p, ai()) : null, list: (a.list ?? []).map(([ja, en]) => phrase(ja, en, { field: 'answer' })) })),
    check: (x.check ?? []).map((q, i) => ({ id: q.id ?? `q${i + 1}`, tag: q.tag, t: q.t, en: q.en, o: q.o, ok: q.ok, sense: q.sense ?? null, why: say(`check.${i + 1}`, 'practice', q.why, ai()) })),
    pictures: Object.fromEntries(Object.entries(x.pictures ?? {}).map(([k, p]) => [k, { ...p, why: p.why ? say(`picture.${k}`, 'why this picture', p.why, ai()) : null }])),
    voiceBy: x.voiceBy,
    peek: Object.fromEntries(Object.entries({ ...f.peek, ...x.peek }).map(([w, v]) => [w, { r: x.read?.[w] ?? v.r, m: v.m }])),
    claims,
  };
  const used = new Set([...Object.values(claims).map((c) => c.source), 'jmdict', 'elevenlabs']);
  entry.sources = Object.fromEntries(Object.entries(sources).filter(([k]) => used.has(k)));
  return JSON.parse(JSON.stringify(entry, (k, v) => (v === undefined ? null : v)));
}
