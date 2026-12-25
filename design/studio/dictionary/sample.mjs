/* global Buffer, URL, structuredClone */
/**
 * One word for the checks. The word is a plain one; every text about it is made up, so nothing here is copied from a
 * dictionary and nothing here may be shown to a learner. `sample()` is a rich entry, `sample({ bare: true })` has only
 * what an entry cannot do without.
 */
import { readFileSync } from 'node:fs';
import { compile } from './compile.mjs';

export const SEQ = '1258330';
const real = JSON.parse(readFileSync(new URL('./sources.json', import.meta.url), 'utf8'));
const SOURCES = Object.fromEntries(Object.keys(real).map((k) => [k, { name: `Invented source ${k}`, by: 'Made up for a check', license: 'None needed', url: 'https://example.org/', for: 'A check' }]));

const w = (t, r, m, of = '') => ({ w: t, r, m, of });
const INU = w('犬', 'いぬ', 'dog');
const steps = {
  犬がいる: [INU, w('が', '', 'subject'), w('いる', '', 'to be')],
  白い犬: [w('白い', 'しろい', 'white'), INU],
  犬と歩く: [INU, w('と', '', 'with'), w('歩く', 'あるく', 'to walk')],
  '犬は犬である。': [INU, w('は', '', 'topic'), INU, w('である', '', 'to be')],
  '庭に犬がいる。': [w('庭', 'にわ', 'garden'), w('に', '', 'place'), INU, w('が', '', 'subject'), w('いる', '', 'to be')],
};
const line = (ja) => [...steps[ja].map((q) => [q.w, q.r, q.w === '犬']), ...(ja.endsWith('。') ? [['。', '', false]] : [])];
const fact = {
  word: '犬',
  reading: 'いぬ',
  lead: 'dog',
  facts: ['Noun', 'JLPT N5'],
  status: 'New to you',
  entries: [
    {
      spellings: '',
      readings: '',
      senses: [
        { n: '1', pos: 'noun', usage: '', m: ['dog', 'an invented first meaning', 'made up for a check'], notes: [], rel: [] },
        { n: '2', pos: 'noun', usage: 'colloquial language', m: ['an invented second meaning'], notes: ['invented note'], rel: [] },
      ],
    },
  ],
  kanji: [{ c: '犬', sound: 'いぬ', sense: 'dog', kin: [], on: ['ケン'], kun: ['いぬ'], m: 'Dog', st: 4, parts: ['大', '丶'] }],
  forms: [],
  use: null,
  examples: { lead: [{ line: line('犬は犬である。'), en: 'A dog is a dog. Invented.' }], folds: [{ title: 'More', rows: [{ line: line('庭に犬がいる。'), en: 'A dog is in the garden. Invented.' }] }] },
  mixups: [],
  built: [],
  spelling: null,
  peek: { 猫: { r: 'ねこ', m: ['cat'] } },
  define: null,
};
const found = {
  sentences: {
    '犬は犬である。': { source: 'tanaka', en: 'A dog is a dog. Invented.', enBy: 'tanaka' },
    '庭に犬がいる。': { source: 'bunki_ai', en: 'A dog is in the garden. Invented.', enBy: 'bunki_ai' },
  },
  frequency: { hits: 3, sentences: 100, by: { tanaka: 2, wikinews: 1 }, of: { tanaka: 60, wikinews: 40 }, rank: 7, words: 50 },
};
const notes = {
  slug: 'inu',
  voiceBy: 'Sakura',
  lead: 'an invented dog',
  senses: { 1: ['dog', 'invented'] },
  tags: { 1: { register: 'plain', domain: 'home' } },
  under: { 1: [['犬がいる', 'there is a dog'], ['白い犬', 'a white dog']] },
  to: { 1: 'open' },
  core: 'Four legs and a tail, invented for a check.',
  frame: [['もの', 'a thing'], 'と'],
  frameEnd: '歩く',
  useNote: 'An invented note on how it is used.',
  phrases: [['犬と歩く', 'to walk with a dog']],
  matrix: { heads: ['犬'], note: 'One invented row.', rows: [['が', ['who', '犬がいる', 'there is a dog']]] },
  pitch: { n: 2, note: 'Invented.', forms: [['犬', 'いぬ', 2, 'plain'], ['子犬', 'こいぬ', 0, 'longer word']] },
  compare: [['猫', 'ねこ', 'An invented difference.']],
  countNote: 'An invented note on counting.',
  history: [{ w: 'いぬ', when: 'long ago', t: 'An invented line of history.' }],
  ask: [{ q: 'An invented question?', p: 'An invented answer.' }],
  check: [{ id: 'who', tag: 'particle', t: ['犬', 'いる。'], en: 'There is a dog.', o: ['が', 'を'], ok: 0, why: 'Invented: が marks who is there.' }],
  pictures: { open: { work: 'made-1', alt: 'A disc over a dark strip', why: 'It is only here to be measured.' } },
};

export const works = { 'made-1': { title: 'A disc', maker: 'Nobody', date: '2026', museum: 'No museum', number: '1', license: 'Made for a check', url: 'https://example.org/work', w: 390, h: 650 } };
const page = `<div id="w"><div class="row" style="--h:614;--g:#14243a"><div class="col">
<section class="sc" id="open"><img src="art/open.webp" alt="A disc over a dark strip"><div id="word" role="button" tabindex="0" lang="ja" data-say="いぬ" aria-label="犬" style="position:absolute;left:120u;top:40u;font-size:150u;color:#fff"><span class="boku">犬</span></div></section>
</div><div class="col"><section class="sc" id="meaning"><jh t="犬" r="いぬ" size="80" x="18" y="16" w="300" rs="21"></jh><en x="150" y="40" size="27" lh="32">an invented dog</en></section></div></div>
<credits></credits></div>
<entry></entry>`;

/** The pieces one entry is compiled from. `change` may alter a copy of them before they are used. */
export function sample({ bare = false, reviews = [], change = (q) => q } = {}) {
  const q = structuredClone({ facts: fact, notes, steps, found });
  if (bare) {
    q.notes = { slug: 'inu', voiceBy: 'Sakura' };
    q.found = { sentences: {} };
    Object.assign(q.facts, { status: '', facts: [], kanji: [], examples: { lead: [], folds: [] }, peek: {} });
    q.facts.entries[0].senses.length = 1;
  }
  change(q);
  return compile({ ...q, reviews, sources: SOURCES });
}
/** What pack() needs beside the entry. The recordings are named after their lines, so every line has one. */
export const packing = (says) => ({
  slug: 'inu',
  page,
  style: '#open { height: 614u; background: #28466e; } #open img { position: absolute; left: 0; top: 0; width: 390u; } #meaning { height: 300u; background: #f7f3e9; }',
  steps,
  works,
  sizes: { open: [390, 650] },
  levels: { 庭: { jlpt: 'N4' }, 犬: { jlpt: 'N5' } },
  voice: Object.fromEntries((says ?? []).map((t) => [t, Buffer.from(t).toString('hex').slice(0, 24)])),
});
export const indexOf = (entry) => ({ v: 1, entries: [{ seq: SEQ, word: entry.word, reading: entry.reading, sole: false, slug: 'inu', sound: { model: 'fal elevenlabs/tts/eleven-v4', voice: 'sakura' } }] });

/** A third of a second of one tone, and a disc over a dark strip. */
export const TONE = Buffer.from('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', 'base64');
export const DISC = Buffer.from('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', 'base64');
