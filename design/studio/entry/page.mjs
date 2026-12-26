/* global process, console */
// Builds a word's whole dictionary page from the facts read.mjs wrote. One layout for every word; art is an extra on top.
//   node design/studio/entry/page.mjs --facts <folder> --out <folder> [--brush YujiBoku.woff2] 上がる 傾く
// Without --brush the word is set in the page's printed face. The app's files are needed: see BUNKI_APP_FILES in README.md.
// A word with a finished card in cards/<word>/ gets its pictures. Every other word acts itself out in type (moves.mjs).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { credits } from '../lib/page.mjs';
import { HOME, REPO, library } from '../lib/store.mjs';
import { setType } from '../lib/type.mjs';

const HERE = join(HOME, 'entry');
const DATA = ['', process.env.BUNKI_APP_FILES ?? ''].map((base) => join(base || REPO, 'prototypes/corridor')).find((p) => existsSync(join(p, 'data/share_alike/sky.json')));
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/"/gu, '&quot;');
const units = (s) => s.replace(/(-?\d*\.?\d+)u\b/gu, 'calc($1*var(--u))');
const KANJI = /[\u3400-\u9fff々]/u;
const hira = (s) => s.replace(/[ァ-ヶ]/gu, (c) => String.fromCodePoint(c.codePointAt(0) - 0x60));
const quote = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/** Puts a reading over its own kanji: 値段が上がる + ねだんがあがる gives 値段 ねだん, が, 上 あ, がる. */
export function align(text, kana) {
  const runs = text.match(/[\u3400-\u9fff々]+|[^\u3400-\u9fff々]+/gu) ?? [];
  const hit = hira(kana).match(new RegExp(`^${runs.map((r) => (KANJI.test(r) ? '(.+?)' : quote(hira(r)))).join('')}$`, 'u'));
  if (!hit) return [[text, KANJI.test(text) ? kana : '']];
  let n = 0;
  return runs.map((r) => [r, KANJI.test(r) ? hit[(n += 1)] : '']);
}
const ruby = (t, r) => (r ? `<ruby>${esc(t)}<rt>${esc(r)}</rt></ruby>` : esc(t));
const set = (text, kana) => align(text, kana).map(([t, r]) => ruby(t, r)).join('');
/** Japanese inside an English sentence, in the Japanese face. */
const mixed = (s) => esc(s).replace(/[\u3000-\u30ff\u3400-\u9fff々～]+/gu, (m) => `<span class="jp" lang="ja">${m}</span>`);

/** The sound each kanji has in this word. Where the app shows none, it follows from the kana around it, if only one is open. */
export function sounds(word, reading, kanji) {
  const known = [...kanji];
  let open = 0;
  const pattern = [...word].map((c) => {
    if (!KANJI.test(c)) return quote(hira(c));
    const k = known.shift();
    const sound = k?.sound.replace(/（.*$/u, '');
    if (sound) return quote(hira(sound));
    open += 1;
    return '(.+)';
  }).join('');
  const hit = open === 1 && hira(reading).match(new RegExp(`^${pattern}$`, 'u'));
  return kanji.map((k) => k.sound || (hit ? hit[1] : ''));
}

const each = (list) => list.split('・').map((x) => `<span class="jp" lang="ja">${esc(x)}</span>`).join('・');
const button = (cls, text, attrs = '') => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
const hear = (say, label = 'Hear it') => button('hear', label, `data-say="${esc(say)}"`);
const door = (w, peek, inner = `<span class="jp" lang="ja">${esc(w)}</span>`) =>
  button('door', inner, `data-peek="${esc(w)}" data-r="${esc(peek?.[w]?.r ?? '')}" data-m="${esc((peek?.[w]?.m ?? []).join(', '))}"`);

const stepList = (steps) => (steps?.length
  ? `<div class="steps" hidden>${steps.map((s) => `<span class="step"><span class="sr" lang="ja">${esc(s.r) || '&nbsp;'}</span><span class="sw" lang="ja">${esc(s.w)}</span><span class="sm">${mixed(s.m)}${s.of ? `<small>${mixed(s.of)}</small>` : ''}</span></span>`).join('')}</div>`
  : '');
const stepDoor = (steps) => (steps?.length ? button('more', 'Word by word', 'aria-expanded="false" data-steps') : '');

/** A sentence from the app: the reading over each kanji, the studied word in red, and lines that break between phrases. */
function sentence(line, word, reading) {
  const own = align(word, reading);
  const bits = line.flatMap(([t, r, hit]) => {
    if (r) return [[t, r, hit]];
    if (!hit || !KANJI.test(t)) return (t.match(/[ぁ-ゖ]+|[、。！？」]+|[^ぁ-ゖ、。！？」]+/gu) ?? []).map((x) => [x, '', hit]);
    // the app gives no reading inside the studied word: take it from the word itself
    const out = [];
    let left = t;
    for (const [piece, sound] of own) {
      if (sound && left.startsWith(piece)) { out.push([piece, sound, hit]); left = left.slice(piece.length); continue; }
      const differs = [...piece].findIndex((c, i) => c !== left[i]);
      const n = sound ? 0 : differs < 0 ? piece.length : differs;
      if (n) out.push([left.slice(0, n), '', hit]);
      left = left.slice(n);
    }
    return left ? [...out, [left, '', hit]] : out;
  });
  const phrases = [];
  let last = ['', '', false];
  for (const bit of bits) {
    const [t, , hit] = bit;
    const kana = /^[ぁ-ゖ]+$/u.test(last[0]);
    const joined = kana && last[0].length === 1 && !/[はがをにのでともへや]/u.test(last[0]); // 切り詰める stays whole
    const opens = !phrases.length || /[、。！？」]$/u.test(last[0]) || (hit && !last[2]) || (!hit && !/^[ぁ-ゖ、。！？」]/u.test(t) && kana && !joined);
    if (opens) phrases.push([]);
    phrases.at(-1).push(bit);
    last = bit;
  }
  return phrases.map((bitsOf) => {
    const html = bitsOf.map(([t, r, hit]) => (hit ? `<b>${ruby(t, r)}</b>` : ruby(t, r))).join('').replaceAll('</b><b>', '');
    return bitsOf.reduce((n, [t]) => n + [...t].length, 0) < 10 ? `<span class="ph">${html}</span>` : html;
  }).join('<wbr>');
}
const spoken = (line) => line.map(([t, r]) => r || t).join('');

/** How each kanji is written: the brush shapes the app has checked against Japanese stroke order, or plain stroke lines. */
function hand(c, lines) {
  const list = join(DATA, 'data/original/animcjk-equivalence.json');
  if (existsSync(list) && json(list).approved.includes(c))
    for (const shard of readdirSync(join(DATA, 'data/arphic_copyleft/animcjk'))) {
      if (!shard.endsWith('.json')) continue;
      const glyph = json(join(DATA, 'data/arphic_copyleft/animcjk', shard)).entries[c];
      if (glyph) return { strokes: glyph.strokes, medians: glyph.medians };
    }
  return lines[c] ? { lines: lines[c] } : null;
}

let index;
/** The app's dictionary by spelling: [id, word, reading, gloss, spellings, readings, glosses, , common]. */
const dictionary = () => (index ??= json(join(DATA, 'data/share_alike/dict-v2/index.json')).entries);
let glossary;
function glossOf(word, kana) {
  if (!glossary) {
    glossary = new Map();
    for (const e of dictionary()) for (const w of new Set([e[1], ...e[4], ...(e[4].length ? [] : e[5])])) glossary.set(w, [...(glossary.get(w) ?? []), e]);
  }
  const rows = glossary.get(word) ?? [];
  // read the same way as in the sentence, or at least starting the same way
  const fits = (e) => (hira(e[2]) === kana ? 2 : Number(hira(e[2])[0] === kana[0]));
  return [...rows].sort((a, b) => fits(b) - fits(a) || b[8] - a[8])[0]?.[6].slice(0, 2).join(', ');
}

/** What the app knows and its entry leaves out. Only an empty part is filled, and only from the app's own data. */
function fill(word, f) {
  const same = (w) => hira(w) === hira(word);
  const added = [];
  const twins = dictionary().filter((e) => [...e[4], ...e[5]].includes(word));
  const read = json(join(HERE, 'read-by-hand.json'))[word]?.sentences;
  if (!f.examples.lead.length && !f.examples.folds.length) {
    const bank = join(DATA, 'data/proprietary_safe/examples');
    const { sources, sharding } = json(join(bank, 'manifest.json'));
    const rows = [];
    for (const file of readdirSync(bank).filter((x) => /^s-\d+\.json$/u.test(x)).sort())
      json(join(bank, file)).forEach((row, i) => {
        const id = Number(file.slice(2, -5)) * sharding.sentsPerShard + i;
        // the app's own marks: x and w are doubtful, g is grim; a news line can be a fragment
        if (!row?.[0]?.some?.((t) => same(t[1])) || !row[1] || row[3] || /wikinews/u.test(sources[row[2]]?.name)) return;
        if (twins.length > 1 && !read?.includes(id)) return;
        rows.push(row);
      });
    if (!rows.length && twins.length > 1) console.log(`${word}: ${twins.length} words share this spelling. Read its sentences and list them in read-by-hand.json.`);
    const size = (row) => row[0].reduce((n, t) => n + [...t[0]].length, 0);
    const all = rows.sort((a, b) => size(a) - size(b)).filter((row) => size(row) <= 40).map(([tokens, en, source]) => ({
      source,
      line: tokens.flatMap((t) => t[5].map(([text, kana]) => [text, kana ?? '', same(t[1])])),
      en,
      steps: tokens.reduce((out, t) => {
        // a verb keeps its endings: 間に合っ + た
        const before = out.at(-1);
        const ending = (t[4] === '助動詞' && before?.open) || (t[1] === 'する' && before?.noun);
        if (t[1] === 'する' && before?.noun) { before.open = true; before.verb = `${before.base}する`; }
        if (ending) { out.at(-1).w += t[0]; out.at(-1).r += t[2]; } else out.push({ w: t[0], r: t[2], base: t[1], kana: t[2], noun: t[4] === '名詞', show: t[3] === 1, open: ['動詞', '形容詞'].includes(t[4]) });
        return out;
      }, []).filter((t) => t.show).map((t) => ({ w: t.w, r: hira(t.w) === t.r ? '' : t.r, m: same(t.base) ? f.lead : glossOf(t.base, t.kana) ?? 'no entry in the app yet', of: t.w === t.base || same(t.base) ? '' : `from ${t.verb ?? t.base}` })),
    }));
    const known = (ex) => Number(ex.steps.some((t) => t.m.startsWith('no entry')));
    all.sort((a, b) => known(a) - known(b)); // sentences the app can explain in full come first
    if (all.length) { f.examples = { lead: all.slice(0, 3), folds: all.length > 3 ? [{ title: 'More examples', rows: all.slice(3) }] : [] };
      for (const at of new Set(all.map((ex) => ex.source))) {
        const { attribution, licence, url } = sources[at];
        f.sources.push({ text: `${attribution} · ${licence}`, links: url ? [[attribution, url]] : [] });
      }
      added.push('examples');
    }
  }
  if (!f.built.length) {
    const longer = dictionary().filter((e) => [...e[4], ...e[5]].some((w) => w.startsWith(word) && w !== word));
    if (longer.length) {
      f.built = longer.slice(0, 8).map((e) => ({ w: [...e[4], ...e[5]].find((w) => w.startsWith(word)), r: e[2], g: e[6][0].replace(/ \((?:e\.g|by a).*$/u, ''), all: e[6] }));
      added.push('longer words');
    }
  }
  for (const h of f.homographs) h.all = twins.find((e) => e[3] === h.g)?.[6].slice(1) ?? [];
  if (added.length) console.log(`${word}: ${added.join(' and ')} added from the app's data`);
}

/** Words whose letters stand on or against real gold leaf. Only where gold says something: a step, a wall. */
const GOLD = new Set(['値上げ', 'ぎりぎり']);

function build(word, folder, lib) {
  const f = json(join(folder, `${word}.json`));
  if (DATA) fill(word, f);
  const strokes = DATA ? json(join(DATA, 'data/share_alike/strokes.json')).strokes : {};
  const sky = DATA ? json(join(DATA, 'data/share_alike/sky.json')).words : [];
  const card = lib.cards.find((c) => c.word === word && existsSync(join(c.dir, 'card.html')));
  const hands = Object.fromEntries(f.kanji.map((k) => [k.c, DATA ? hand(k.c, strokes) : null]));
  const said = sounds(word, f.reading, f.kanji);
  const senses = f.entries.flatMap((e) => e.senses);
  const tabs = [];
  const parts = [];
  const add = (id, name, ground, body, tab = name) => { if (tab) tabs.push([id, tab]); parts.push(`<section id="s-${id}" class="part ${ground}" data-part="${id}"><h2>${name}</h2>${body}</section>`); };

  if (f.kanji.length) {
    const seen = new Set([word, ...f.built.map((b) => b.w)]);
    add('kanji', 'Kanji in this word', 'paper', f.kanji.map((k, i) => {
      k.kin.forEach((w) => seen.add(w.w));
      const more = sky
        .filter((row) => row[0].includes(k.c) && !row[0].includes(';') && !/^--|…/u.test(row[2]) && !seen.has(row[0]) && [...row[0]].filter((c) => KANJI.test(c)).length > 1)
        .sort((a, b) => b[3] - a[3]).slice(0, 4);
      more.forEach((row) => seen.add(row[0]));
      const kun = k.kun.map((r) => `<span>${esc(r.replace(/\.(.+)$/u, '（$1）'))}</span>`).join('');
      return `<article class="glyph"><div class="ink" data-ink="${k.c}" role="button" tabindex="0" aria-label="${k.c}. Touch to see it written"><span lang="ja">${k.c}</span></div>
        <div class="about"><p class="sound" lang="ja">${esc(said[i])}</p><p class="sense">${esc(k.sense || k.m.toLowerCase())}</p>
        <dl><div><dt>on</dt><dd lang="ja">${k.on.map((x) => `<span>${esc(x)}</span>`).join('')}</dd></div><div><dt>kun</dt><dd lang="ja">${kun}</dd></div>${k.st ? `<div><dt>strokes</dt><dd class="num">${k.st}</dd></div>` : ''}${k.parts?.length ? `<div><dt>parts</dt><dd lang="ja">${k.parts.map((x) => `<span>${esc(x)}</span>`).join('')}</dd></div>` : ''}</dl></div>
        ${k.kin.length || more.length ? `<ul class="kin">${k.kin.map((w) => `<li>${door(w.w, f.peek, `<span class="jp" lang="ja">${set(w.w, f.peek[w.w]?.r ?? '')}</span> <span>${esc(w.g)}</span>`)}</li>`).join('')}${more.map(([w, r, g]) => `<li>${door(w, { [w]: { r, m: [g] } }, `<span class="jp" lang="ja">${set(w, r)}</span> <span>${esc(g.split(/[,;]/u)[0])}</span>`)}</li>`).join('')}</ul>` : ''}</article>`;
    }).join(''), 'Kanji');
  }

  const others = f.homographs.length > 1 ? f.homographs : [];
  const spelled = f.entries.map((e) => [e.spellings, e.readings].filter(Boolean));
  let was = '';
  const senseRow = (s, first) => {
    const kind = [s.usage, s.pos].filter(Boolean).join(' · ');
    const say = kind && kind !== was ? `<p class="kind">${esc(kind)}</p>` : '';
    if (s.pos) was = kind;
    const [lead, ...rest] = s.m;
    return `<li${first ? ' class="first"' : ''}><span class="n">${esc(s.n || 1)}</span><div>${say}<p class="gloss"><strong>${mixed(lead)}</strong>${rest.length ? `<span class="rest">${rest.map(mixed).join(', ')}</span>` : ''}</p>${s.notes.map((n) => `<p class="note">${mixed(n)}</p>`).join('')}${s.rel.map((r) => `<p class="rel">${esc(r.title === 'opposites' ? 'opposite' : r.title === 'related words' ? 'related' : r.title)} ${r.words.map((w) => door(w, f.peek)).join(' ')}</p>`).join('')}</div></li>`;
  };
  add('meaning', 'Meaning', 'pale', `${f.define ? `<p class="define" lang="ja">${esc(f.define.ja)}</p>` : ''}
    ${f.entries.map((e) => e.about.map((a) => `<p class="kind">${esc(a)}</p>`).join('')).join('')}
    <ol class="senses${senses.length > 8 ? ' many' : ''}">${senses.map((s, i) => senseRow(s, i === 0)).join('')}</ol>
    ${spelled.some((s) => s.length) || f.homographs[0]?.also ? `<p class="spelled">${spelled.map(([a, b]) => `${a ? `Written ${each(a)}. ` : ''}${b ? `Read ${each(b)}.` : ''}`).join(' ')}</p>` : ''}
    ${others.length ? `<div class="same"><h3>Two words are written this way</h3>${others.map((h) => `<p><span class="jp" lang="ja">${esc(h.w)}</span> ${esc([h.g, ...h.all].join(', '))}${h.also ? ` <small>also <span class="jp" lang="ja">${esc(h.also)}</span></small>` : ''}</p>`).join('')}</div>` : ''}`);

  if (f.forms.length) {
    // the part that never changes is quiet, the part that does is bright
    let stem = f.forms[0].form;
    for (const { form } of f.forms) while (!form.startsWith(stem)) stem = stem.slice(0, -1);
    add('forms', 'Conjugation', 'navy', `<dl class="forms" style="--n:${Math.max(...f.forms.map((x) => [...x.form].length))}">${f.forms.map((x) => `<div><dt>${esc(x.en)} <span class="jp" lang="ja">${esc(x.ja)}</span></dt><dd lang="ja"><i>${esc(stem)}</i>${esc(x.form.slice(stem.length))}</dd></div>`).join('')}</dl>`, 'Forms');
  }

  if (f.use) {
    add('use', 'How it is used', 'gold', `<div class="phrases">${f.use.phrases.map((p) => {
      const at = p.ja.indexOf(word);
      let here = 0;
      const text = align(p.ja, p.r).map(([t, r]) => {
        const from = here;
        here += t.length;
        if (at < 0 || from + t.length <= at || from >= at + word.length) return ruby(t, r);
        const cut = Math.max(0, at - from); // が|上がる: only the word is red
        return cut ? `${esc(t.slice(0, cut))}<b>${esc(t.slice(cut))}</b>` : `<b>${ruby(t, r)}</b>`;
      }).join('').replaceAll('</b><b>', '');
      return `<figure><p class="down" lang="ja" role="button" tabindex="0" data-say="${esc(p.r)}" style="--n:${[...p.ja].length}">${text}</p><figcaption>${esc(p.en)}${stepDoor(p.steps)}</figcaption>${stepList(p.steps)}</figure>`;
    }).join('')}</div><p class="say-how">${mixed(f.use.note)}</p>`, 'Usage');
  }

  const example = (ex) => `<div class="ex">${ex.reading ? `<p class="kind" lang="ja">${esc(ex.reading)}</p>` : ''}<p class="line" lang="ja">${sentence(ex.line, word, f.reading)}</p>${ex.en ? `<p class="en">${esc(ex.en)}</p>` : ''}<p class="acts">${hear(spoken(ex.line))}${stepDoor(ex.steps)}</p>${stepList(ex.steps)}</div>`;
  const { lead, folds } = f.examples;
  if (lead.length || folds.length) {
    // the shortest of the first three stands up, as large as the page allows
    const long = (ex) => ex.line.reduce((n, [t]) => n + [...t].length, 0);
    const tall = [...lead].sort((a, b) => long(a) - long(b))[0];
    const stand = tall && !card && long(tall) <= 16 ? tall : null; // a finished card's picture already carries one
    add('examples', 'Examples', 'paper', `${stand ? `<div class="stand" style="--n:${long(stand)}"><p class="down" lang="ja">${sentence(stand.line, word, f.reading)}</p><div><p class="en">${esc(stand.en)}</p><p class="acts">${hear(spoken(stand.line))}${stepDoor(stand.steps)}</p>${stepList(stand.steps)}${lead.filter((ex) => ex !== stand).map(example).join('')}</div></div>` : `<div class="exs">${lead.map(example).join('')}</div>`}
      ${folds.map((fold) => `<details class="fold"${fold.sensitive ? ' data-sensitive' : ''}><summary>${esc(fold.title)} (${fold.rows.length})</summary><div class="exs">${fold.rows.map(example).join('')}</div></details>`).join('')}`);
  }

  if (f.mixups.length || f.built.length) {
    const red = (w, r) => set(w, r).replace(word, `<b>${word}</b>`);
    // the word itself is red inside each longer word
    const inside = (b) => {
      const at = b.w.indexOf(word);
      const front = b.r.endsWith(f.reading) ? b.r.slice(0, -f.reading.length) : '';
      return at > 0 && front ? `${set(b.w.slice(0, at), front)}<b>${set(word, f.reading)}</b>` : red(b.w, b.r);
    };
    const mix = f.mixups.map((m) => `<article class="mix" style="--n:${Math.max(...f.mixups.map((x) => [...x.w].length))}"><p class="big" lang="ja" role="button" tabindex="0" data-say="${esc(m.r)}">${set(m.w, m.r)}</p><p class="how">${mixed(m.how)}</p></article>`).join('');
    const longer = f.built.length ? `${f.mixups.length ? `<h3>Longer words with <span class="jp" lang="ja">${esc(word)}</span></h3>` : ''}<ul class="built" style="--n:${Math.max(...f.built.map((b) => [...b.w].length))}">${f.built.map((b) => `<li>${door(b.w, { [b.w]: { r: b.r, m: f.peek[b.w]?.m ?? b.all ?? [b.g] } }, `<span class="jp" lang="ja">${inside(b)}</span><span>${esc(b.g)}</span>`)}</li>`).join('')}</ul>` : '';
    add('compare', f.mixups.length ? 'Easily confused with' : `Longer words with <span class="jp" lang="ja">${esc(word)}</span>`, 'ink-ground', mix + longer, 'Compare');
  }
  if (f.spelling) {
    const g = f.spelling;
    parts.push(`<section id="s-spelling" class="part pale" data-part="compare"><h2>${esc(g.sub)}</h2><div class="which">${g.cards.map((c) => {
      return `<article${c.now ? ' class="now"' : ''}><p class="head-kanji" lang="ja">${esc([...c.w][0])}</p><p class="jp kind-ja" lang="ja">${esc(c.w)}${c.okurigana ? ` <small>${esc(c.okurigana)}</small>` : ''}</p><p class="jp tell" lang="ja">${esc(c.note)}</p><ul lang="ja">${c.ex.split(/(?<=。)/u).filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></article>`;
    }).join('')}</div>${g.foot.map((x) => `<p class="foot jp" lang="ja">${esc(x)}</p>`).join('')}<p class="cite"><span class="jp" lang="ja">${esc(g.title)}</span> <span class="jp" lang="ja">${esc(g.meta)}</span></p></section>`);
  }

  const materials = [
    '<li><b>The paper.</b> Grown from the bare sky in <cite>The Whirlpools of Awa</cite> by Utagawa Hiroshige, 1857. Cleveland Museum of Art, 1930.183. Public domain.</li>',
    f.use || (!card && GOLD.has(word)) ? '<li><b>The gold.</b> Bare gold leaf from <cite>Poem papers and roses</cite>. National Museum of Asian Art, Smithsonian, F1905.260. CC0.</li>' : '',
    Object.values(hands).some((h) => h?.strokes) ? '<li><b>The writing.</b> Brush shapes and stroke order from AnimCJK by François Mizessyn, Arphic Public License.</li>' : '',
    Object.values(hands).some((h) => h?.lines) ? '<li><b>The writing.</b> Stroke order from KanjiVG by Ulrich Apel, CC BY-SA 3.0.</li>' : '',
    card ? '' : '<li><b>The brush letters.</b> Yuji Boku, a typeface by Kinuta Font Factory, SIL Open Font License.</li>',
  ].join('');
  const source = (s) => { let t = esc(s.text); for (const [name, href] of s.links) t = t.replace(esc(name), `<a href="${esc(href)}" target="_blank" rel="noreferrer">${esc(name)}</a>`); return `<li>${t}</li>`; };

  let art = '';
  let artCss = '';
  let artJs = '';
  if (card) {
    const where = { open: 'open', boat: 'meaning', kanji: 'kanji', grass: 'use', sun: 'examples', ear: 'compare', stage: 'story' };
    const source = readFileSync(join(card.dir, 'card.html'), 'utf8');
    const html = units(setType(source, card.spacing));
    for (const m of html.matchAll(/<section class="sc" id="(\w+)">[\s\S]*?<\/section>/gu)) if (where[m[1]]) art += `<div class="plate" data-plate="${where[m[1]]}">${m[0].replace(/<img /gu, m[1] === 'open' ? '<img ' : '<img loading="lazy" ')}</div>`;
    artCss = readFileSync(join(card.dir, 'card.css'), 'utf8').split('\n').filter((l) => !/^(html|body|#meaning|\.say|#credits)/u.test(l)).join('\n');
    artJs = readFileSync(join(card.dir, 'card.js'), 'utf8');
    // on a phone the picture says it; beside a still picture the same words are set in the part itself
    const last = source.match(/<section class="sc" id="stage">[\s\S]*?<\/section>/u)?.[0] ?? '';
    const big = [...last.matchAll(/<jh t="([^"]+)" r="([^"]*)"/gu)].at(-1);
    const told = last.match(/<en [^>]*>([\s\S]*?)<\/en>/u)?.[1].replace(/<br>/gu, ' ') ?? '';
    parts.push(`<section id="s-story" class="part story" data-part="story"><h2>Where kabuki comes from</h2><div class="told"><p class="big" lang="ja">${[...big[1]].map((c, i) => ruby(c, big[2].split('|')[i])).join('')}</p><p class="how">${told}</p></div></section>`);
    tabs.push(['story', 'Story']);
  }

  const lead0 = f.lead;
  // the first screen names every other way to write or say it, a する use, and the other word with this spelling
  const also = [...new Set([f.also, ...f.homographs.filter((h) => h.g === f.lead).map((h) => h.also)])].filter((x) => x && x !== word);
  const kinds = f.facts.map((x) => (x === 'Noun' && senses.some((g) => /suru verb/u.test(g.pos ?? '')) ? 'Noun, suru verb' : x));
  const twin = f.homographs.find((h) => h.g !== f.lead && h.w === word);
  const face = card
    ? '<div class="stage art" id="plates"></div>'
    : `<div class="stage${GOLD.has(word) ? ' leaf' : ''}${f.kanji.length ? '' : ' low'}" data-word="${esc(word)}"><h1 class="word" lang="ja">${[...word].map((c, i) => `<span class="c" data-i="${i}">${c}</span>`).join('')}</h1></div>`;
  const css = units(readFileSync(join(HOME, 'lib/base.css'), 'utf8').replaceAll('FONTS', '../fonts')) + units(artCss) + units(readFileSync(join(HERE, 'page.css'), 'utf8'));
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${word}</title><style>${css}</style></head>
<body${card ? ' class="has-art"' : ''}><main id="entry"><aside id="face">${face}
<header class="head">${card ? `<h1 class="printed" lang="ja">${esc(word)}</h1>` : `<p class="printed" lang="ja">${esc(word)}</p>`}<p class="read" lang="ja">${f.reading === word ? '' : esc(f.reading)}</p>${hear(f.reading)}<p class="lead">${esc(lead0)}</p><p class="facts">${[...kinds, ...(also.length ? [`also ${also.map((x) => `<span class="jp" lang="ja">${esc(x)}</span>`).join(', ')}`] : []), esc(f.status), ...(twin ? [`another word: ${esc(twin.g)}`] : [])].map((x) => `<span>${x}</span>`).join('')}</p></header>
<div class="study" role="group" aria-label="How familiar is this word?"><div class="know">${['Unknown', 'Not sure', 'Know it'].map((t) => button('', t, 'aria-pressed="false"')).join('')}</div><div class="keep"><span id="told" role="status">No card yet</span>${button('make', 'Make a card')}${button('once', 'Practice once')}</div></div></aside>
<div id="facts"><nav class="tabs" aria-label="Parts of this page">${tabs.map(([id, t]) => `<a href="#s-${id}" data-to="${id}">${t}</a>`).join('')}</nav>${art ? `<div id="art">${art}</div>` : ''}${parts.join('\n')}
<footer class="part navy end"><details class="fold"><summary>Study progress</summary><p>${esc(f.status)}. No card yet.</p></details><details class="fold"><summary>Sources</summary><ul class="sources">${f.sources.map(source).join('')}${f.define ? `<li>The Japanese definition comes from Bunki’s own ${f.define.deck.toUpperCase()} study deck.</li>` : ''}${materials}</ul>${card ? credits({ ...card, texts: [] }, lib).replace('<h2>The hands in this page</h2>', '<h2>The pictures</h2>') : ''}</details></footer></div></main>
<div id="peek" hidden role="status"></div>
<script type="application/json" id="strokes">${JSON.stringify(hands)}</script>
<script type="module" src="../page.js"></script>${artJs ? `<script type="module">${artJs}</script>` : ''}</body></html>`;
  return { page, card };
}

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
const from = flag('--facts');
const out = flag('--out');
const brush = flag('--brush');
if (from && out) {
  const lib = library();
  mkdirSync(join(out, 'fonts'), { recursive: true });
  mkdirSync(join(out, 'ground'), { recursive: true });
  for (const file of ['page.js', 'moves.mjs']) copyFileSync(join(HERE, file), join(out, file));
  if (DATA) copyFileSync(join(DATA, 'corridor-ink.js'), join(out, 'ink.js'));
  copyFileSync(join(HOME, 'cards/水面/art/paper.webp'), join(out, 'ground/paper.webp'));
  copyFileSync(join(HOME, 'cards/同じ/art/gold-deep.webp'), join(out, 'ground/gold.webp'));
  for (const file of readdirSync(join(HOME, 'fonts'))) if (file.endsWith('.woff2') && !existsSync(join(out, 'fonts', file))) copyFileSync(join(HOME, 'fonts', file), join(out, 'fonts', file));
  if (brush) copyFileSync(brush, join(out, 'fonts/yuji-boku.woff2'));
  for (const word of args) {
    const { page, card } = build(word, from, lib);
    mkdirSync(join(out, word, 'art'), { recursive: true });
    if (card) for (const file of readdirSync(join(card.dir, 'art'))) copyFileSync(join(card.dir, 'art', file), join(out, word, 'art', file));
    writeFileSync(join(out, word, 'index.html'), page);
    console.log(`${word}: ${(page.length / 1024).toFixed(0)} KB`);
  }
}
