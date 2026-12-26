/* global process, console, URL */
/**
 * node gather.mjs <facts.json> <notes.json> <out.json>
 * Where each sentence of an entry was published, and how often the word turns up in the app's open sentences.
 * Reads the app's own data (prototypes/corridor/data). Sentences AI wrote for Bunki are never counted.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../../prototypes/corridor/data/', import.meta.url));
const NAME = { 'tanaka-corpus': 'tanaka', 'snow-t15-t23': 'snow', 'ja.wikinews': 'wikinews', 'ja.wikinews+bunki-en': 'wikinews', 'bunki-learning-originals': 'bunki_ai' };
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function gather(facts, notes) {
  const dir = `${DATA}proprietary_safe/examples/`;
  const names = read(`${dir}manifest.json`).sources.map((s) => s.name);
  const wanted = new Set([...facts.examples.lead, ...facts.examples.folds.flatMap((f) => f.rows)].map((r) => r.line.map(([t]) => t).join('')));
  for (const s of notes.sentences ?? []) if (!s.from) wanted.add(s.ja);
  const sentences = {};
  const tally = new Map();
  const by = {};
  const of = {};
  let total = 0;
  for (const file of readdirSync(dir).filter((f) => /^s-\d+\.json$/u.test(f)))
    for (const [tokens, en, src] of read(dir + file)) {
      const source = NAME[names[src]];
      const ja = tokens.map((t) => t[0]).join('');
      if (wanted.has(ja) && !sentences[ja]) sentences[ja] = { source, en, enBy: names[src] === 'ja.wikinews+bunki-en' ? 'bunki_ai' : source };
      if (source === 'bunki_ai') continue;
      total += 1;
      of[source] = (of[source] ?? 0) + 1;
      for (const lemma of new Set(tokens.filter((t) => t[3]).map((t) => t[1]))) {
        tally.set(lemma, (tally.get(lemma) ?? 0) + 1);
        if (lemma === facts.word) by[source] = (by[source] ?? 0) + 1;
      }
    }
  for (const r of [...facts.examples.lead, ...facts.examples.folds.flatMap((f) => f.rows)]) {
    const ja = r.line.map(([t]) => t).join('');
    if (sentences[ja] || !r.passage) continue;
    const id = r.passage.replace(':', '-');
    const at = [`${DATA}articles/${id}.json`, `${DATA}articles/archive/${id}.json`].find(existsSync);
    const a = at ? read(at) : {};
    const source = id.startsWith('wikinews') ? 'wikinews' : id.startsWith('aozora') ? 'aozora' : 'bunki_ai';
    sentences[ja] = { source, url: a.url || undefined, title: a.title && source !== 'bunki_ai' ? `${a.title}` : undefined };
  }
  const hits = tally.get(facts.word) ?? 0;
  const above = [...tally.values()].filter((n) => n > hits).length;
  return { sentences, frequency: { hits, sentences: total, by, of, rank: above + 1, words: tally.size } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [factsAt, notesAt, out] = process.argv.slice(2);
  const found = gather(read(factsAt), read(notesAt));
  writeFileSync(out, `${JSON.stringify(found, null, 1)}\n`);
  console.log(factsAt.split('/').at(-1), JSON.stringify(found.frequency), Object.entries(found.sentences).filter(([, s]) => s.source === 'bunki_ai').length, 'sentences written by AI');
}
