#!/usr/bin/env node
/* global Buffer, console, fetch, process */
// The card studio's one tool. Run "node design/studio/studio.mjs" to see what it does.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { HOME, REPO, cardDir, chosen, kanjiOf, library } from './lib/store.mjs';
import { wordFacts } from './lib/words.mjs';
import { find, place, shelf } from './lib/shelf.mjs';
import { PER_SHEET, pick, sheet, tagCounts, wall } from './lib/wall.mjs';
import { lint, tend } from './lib/lint.mjs';
import { refsFor } from './lib/refs.mjs';
import { STATES, findings } from './lib/findings.mjs';
import { beforeLocks, carryOver, hashOf, missing, note, readRecord, writeCard } from './lib/record.mjs';

const [command, ...rest] = process.argv.slice(2);
const flags = {};
const args = [];
for (let i = 0; i < rest.length; i++)
  if (rest[i].startsWith('--')) flags[rest[i].slice(2)] = rest[i + 1]?.startsWith('--') || rest[i + 1] === undefined ? true : rest[++i];
  else args.push(rest[i]);
const say = (...lines) => console.log(lines.join('\n'));
const short = (path) => relative(REPO, path);
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
const cardNamed = (lib, id) => {
  const name = id?.normalize('NFC');
  return lib.cards.find((c) => c.id === name) ?? stop(`No card called "${id}". Start one with: node design/studio/studio.mjs new ${id ?? '<word>'}`);
};
/** Stops unless every step before this one is on the card's record. The seven older cards may still be drawn and checked. */
const gate = (card, before) => {
  const left = beforeLocks(card) && before !== 'judge' ? [] : missing(card, before);
  if (left.length) stop([`Not yet. Before "${before}", ${card.word} still needs:`, ...left.map((l) => `  ${l}`)].join('\n'));
};
/** Something was looked at. It counts for the word it was looked at for. */
const looked = (word, step, facts) => {
  if (typeof word === 'string' && note(word.normalize('NFC'), step, facts)) say(`On the record of ${word}.`);
  else say(`Not on any card's record. Making a card? Open the word with "context" first, then add: --for <word>`);
};
const pageOf = async (card, lib) => {
  gate(card, 'build');
  const { build } = await import('./lib/page.mjs');
  const state = hashOf(card);
  const path = build(card, lib);
  if (readRecord(card.id).rows.findLast((r) => r.step === 'build')?.state !== state) note(card.id, 'build', { state });
  return { path, state };
};
const withBrowser = async (work) => {
  const { openBrowser } = await import('./lib/browser.mjs');
  const browser = await openBrowser();
  try {
    return await work(browser);
  } finally {
    await browser.close();
  }
};

const commands = {
  /** One word, everything a maker needs to start, and no more. */
  async context(lib) {
    const word = args[0] ?? stop('Which word? context <word>');
    const f = wordFacts(word);
    const out = [`# ${word}  ${f.reading ?? '(no reading in the dictionary)'}`];
    out.push(`${f.kind ?? 'kind unknown'} · ${f.level ?? 'no level'} · ${f.inSky ? 'in the sky' : 'not in the sky, which holds words with kanji only'}`);
    out.push(`Means: ${f.meanings.join('; ') || 'nothing in the dictionary. Find a dictionary entry you can cite.'}`);
    for (const u of f.usage ?? [])
      out.push(`How it is used: ${u.advice}`, ...u.phrases.map((p) => `  ${p}`), ...u.near.map((n) => `  not the same: ${n}`));
    for (const k of f.kanji)
      out.push(`${k.c}  ${k.means ?? ''}  on ${k.on?.join('、') || '-'}  kun ${k.kun?.join('、') || '-'}  parts ${k.parts?.join(' ') || '-'}`, `  also in: ${k.words.join(' · ') || 'nothing else in the sky'}`);
    out.push(`Sentences holding it: ${f.sentences.total}`, ...f.sentences.best.map((s) => `  ${s.ja}${s.en ? ` ${s.en}` : ''} [${s.from}, sentence ${s.id}]`));

    const chars = new Set(kanjiOf(word));
    const near = lib.cards.filter((c) => c.id !== word && kanjiOf(c.word).some((k) => chars.has(k)));
    out.push('', '## Ideas already taken. Yours must be a different idea, not a new coat on one of these.');
    const listed = lib.cards.filter((c) => c.id !== word.normalize('NFC') && c.idea);
    for (const c of [...near, ...listed.filter((x) => !near.includes(x))].slice(0, 24))
      out.push(`- ${c.word} [${c.tier}; ${(c.moves ?? []).join(', ')}] ${c.idea}`);
    if (listed.length > 24) out.push(`(${listed.length - 24} more: studio.mjs ideas)`);

    const count = (id) => lib.cards.filter((c) => (c.moves ?? []).includes(id)).length;
    out.push('', '## Moves that have worked. A start, not a menu: a word that needs a new one should get a new one.');
    for (const m of lib.moves.filter((x) => x.state !== 'retired').sort((a, b) => count(a.id) - count(b.id)))
      out.push(`- ${m.id} (on ${count(m.id)}): ${m.does}`);

    // Choices between two real screens say more about the owner's eye than any rule we wrote.
    if (chosen().length) out.push('', '## What the owner chose. This outranks every lesson below.', ...chosen().map((p) => `- ${p.asks}: ${p[p.kept]}. ${p[`if_${p.kept}`]}`));
    out.push('', '## Lessons');
    for (const l of lib.lessons.filter((x) => x.state === 'confirmed')) out.push(`- ${l.id}: ${l.rule}`);
    const trial = lib.lessons.filter((x) => x.state === 'trial');
    if (trial.length) out.push('On trial (seen once; doubt them and say if they were wrong):', ...trial.map((l) => `- ${l.id}: ${l.rule}`));

    // What other makers wrote down and nobody has confirmed yet. Without this a lesson waits for the tender before anyone hears it.
    const fresh = lib.cards.filter((c) => c.id !== word.normalize('NFC')).flatMap((c) => c.learned.filter((l) => !l.settled && l.kind !== 'against').map((l) => ({ ...l, card: c.word, tier: c.tier })));
    if (fresh.length) out.push('', '## Seen once by another maker. Not proven. If it helps you or misleads you, say so under the same tag in learned.jsonl.', ...fresh.slice(-10).map((l) => `- [${l.tag}, ${l.card}] ${l.rule}`));

    const { handsFor, handsForWord, spells } = await import('./lib/brush.mjs');
    if (f.kanji.length) {
      const whole = handsForWord(word).filter((h) => h.whole).map((h) => h.hand);
      const none = f.kanji.map((k) => k.c).filter((c) => !handsFor(c).some(spells));
      out.push('', '## Masters who wrote it', whole.length ? `The whole word in one hand, in shapes a learner knows: ${whole.join(', ')}.` : `No copybook has the whole word.${none.length ? ` Missing: ${none.join('')}.` : ' Every letter is there, in different hands.'}`, `See them side by side: studio.mjs hands ${word}`);
    }
    out.push('', '## What the owner likes and turns down', 'Look at both before you plan: liked.webp and turned-down.webp in ~/.dharma/bunki/taste. His words, by subject: README.md there. They are private: no quote of his goes into this repository.');
    out.push('', '## Next', `Write four directions of your own first. Then: studio.mjs refs ${word}   (what to look at, chosen for this word)`, `Look first: studio.mjs see <what it should do>   (${wall().length} works with pictures, chosen by eye: see with no words lists the tags)`, `Then search: studio.mjs find "<what the picture would show>"   (${shelf().length.toLocaleString('en')} open Japanese works, by title only)`);
    out.push('Checked works, texts and one record in full: studio.mjs links <id, name, kanji or word>');
    note(word.normalize('NFC'), 'context');
    say(...out);
  },

  ideas(lib) {
    say(...lib.cards.map((c) => `${c.word}\t${c.tier}\t${c.state}\t${(c.moves ?? []).join(', ')}\t${c.idea ?? ''}`));
  },

  find(lib) {
    const query = args.join(' ') || stop('Find what? find "evening shower bridge" [--n 12]');
    const used = new Map(lib.cards.flatMap((c) => (c.works ?? []).map((w) => [w, c.word])));
    const hits = find(query, Number(flags.n ?? 12));
    if (!hits.length) return say('Nothing. Try the thing itself in plain English: an object, animal, plant, place, weather, or a maker’s name.');
    for (const h of hits)
      say(`${h.id}  ${h.title.slice(0, 130)}`, `   ${[h.maker, h.date, h.kind, h.width && `${h.width} px wide`].filter(Boolean).join(' · ')}${h.subjects ? `\n   ${h.subjects.slice(0, 150)}` : ''}${used.has(h.id) ? `\n   ALREADY ON ${used.get(h.id)}` : ''}`);
  },

  /** Pictures, twelve to a sheet. Words can be a mood, a thing, a season or a maker; -word leaves one out. */
  async see(lib) {
    if (!args.length && !flags.all)
      return say(`${wall().length} works, each with a picture. Ask for what the picture should do:`, tagCounts().filter(([, n]) => n > 2).map(([t, n]) => `${t} ${n}`).join(' · '), '', 'see rain run      see empty bird -gold      see hiroshige bridge --page 2');
    const used = new Map(lib.cards.flatMap((c) => (c.works ?? []).map((w) => [w, c.word])));
    const all = pick(args);
    if (!all.length) return say('Nothing on the wall. Try a plainer word, or search the whole shelf: studio.mjs find');
    const at = Number(flags.page ?? 1);
    const list = all.slice((at - 1) * PER_SHEET, at * PER_SHEET);
    if (!list.length) stop(`There are only ${Math.ceil(all.length / PER_SHEET)} pages.`);
    const name = `${args.join('-').replace(/[^\p{L}\p{N}-]/gu, '') || 'all'}-${at}.jpg`;
    const made = await withBrowser((b) => sheet(b, list, join(HOME, 'shelf/sheets', name)));
    say(`Look at ${short(made)}   (${list.length} of ${all.length}, best match first)`, ...list.map((r) => `${r.id}  ${r.title.slice(0, 80)} · ${r.maker || 'maker unknown'} · ${r.date} · ${r.width} px\n   ${r.does}${used.has(r.id) ? `   ALREADY ON ${used.get(r.id)}` : ''}`));
    looked(flags.for, 'see', { asked: args.join(' '), works: list.map((r) => r.id) });
  },

  /** What to look at, once there are ideas to look with. */
  async refs(lib) {
    const card = cardNamed(lib, args[0]);
    if ((card.directions ?? []).filter((d) => d.idea?.length > 20).length < 4)
      stop('Write four directions of your own in card.json first. People who saw examples before they had ideas copied them.');
    const { near, far, not } = refsFor(card.word, lib, wordFacts(card.word).meanings);
    const made = await withBrowser((b) => sheet(b, far, join(card.dir, 'raw/far.jpg'), { cols: 2 }));
    say(
      `Open these. They are for how, not for what.`,
      '', `1. A detail of a page that works: ${short(join(HOME, near.file))}`, `   take: ${near.take}`, `   leave: ${near.leave}`,
      '', `2 and 3. Two works far from your word: ${short(made)}`, ...far.map((r) => `   ${r.id}  ${r.title.slice(0, 80)}. ${r.does}`), '   In card.json, "refs.far": what you take from each (an arrangement, a crop, a rhythm) and what you leave.',
      '', `Not like this: ${short(join(HOME, not.file))}`, `   ${not.leave}`,
    );
  },

  /** The three plans of the page, drawn small, side by side. */
  async strip(lib) {
    const { strips } = await import('./lib/strip.mjs');
    const card = cardNamed(lib, args[0]);
    if (!(card.strips ?? []).length) stop('card.json has no "strips" yet. plan.md says what goes in one.');
    const { to, missing } = await withBrowser((b) => strips(b, card));
    say(`Look at ${short(to)}. Red bars are strength. Ask of each: would you scroll on? Where does it go quiet twice? Which one could only be this word?`);
    if (missing.length) say(`No picture here for ${missing.join(', ')}. Fetch them first: studio.mjs fetch ${card.word} <id>`);
  },

  /** Twelve ways to frame one work. */
  async crops(lib) {
    const { crops } = await import('./lib/strip.mjs');
    const card = cardNamed(lib, args[0]);
    const made = await withBrowser((b) => crops(b, card, args[1] ?? stop('crops <word> <work id>')));
    if (!made) stop(`No picture of ${args[1]} here. studio.mjs fetch ${card.word} ${args[1]}`);
    say(`Look at ${short(made.to)}. The work is ${made.w} by ${made.h}${made.fromWall ? ', the small one from the wall, so fetch the real one before you cut' : ''}.`, ...made.list.map((c, i) => `  ${i + 1}  ${c.name}  --box ${c.box.join(',')}`));
    note(card.id, 'crops', { work: args[1] });
  },

  /** The approved page with one fault put in at a time, to test a judge or a new model before trusting it. */
  async judgetest(lib) {
    const { build } = await import('./lib/page.mjs');
    const { FAULTS, broken } = await import('./lib/broken.mjs');
    const card = cardNamed(lib, '水面');
    const { out } = await withBrowser((b) => broken(b, card, build(card, lib)));
    say(`In ${short(out)}: clean, and ${FAULTS.map((f) => f.id).join(', ')}.`, 'Give a fresh judge judge-pair.md with clean and one other, in names that say nothing, and the broken one first every second time.', 'A judge that keeps the broken page more than once in five is not fit to choose.');
  },

  findings() {
    const list = findings();
    const asked = args[0];
    if (asked) {
      const hits = list.filter((f) => f.state === asked || f.id === asked || JSON.stringify(f).toLowerCase().includes(asked.toLowerCase()));
      return say(...hits.map((f) => `${f.id} [${f.state}; read ${f.read}; ${f.kind}]\n   ${f.finding}\n   so: ${f.change}\n   ${f.where ?? f.why}\n   ${f.who}. ${f.url}`));
    }
    const by = (key) => Map.groupBy(list, (f) => f[key]);
    const pages = new Map(list.map((f) => [f.url, f.read]));
    say(`${list.length} findings from ${pages.size} sources, ${new Set(list.filter((f) => f.read === 'whole').map((f) => f.url)).size} of them read whole.`, ...Object.entries(STATES).map(([s, what]) => `  ${String(by('state').get(s)?.length ?? 0).padStart(3)}  ${s}: ${what}`), 'One kind or one record: studio.mjs findings <state, id or word>');
  },

  /** A record in full, or everything joined to a name, a kanji, a word or a season. */
  links(lib) {
    const q = args[0]?.normalize('NFC') ?? stop('Links of what? An id, a maker, a kanji, a word or a season.');
    const all = ['people', 'works', 'texts', 'moves', 'lessons'].flatMap((kind) => lib[kind].map((row) => ({ kind, row })));
    const exact = all.filter(({ row }) => row.id === q);
    const show = ({ kind, row }) => {
      const { _at, ...record } = row;
      say(`[${kind.slice(0, -1)}] ${JSON.stringify(record, null, 1)}`, `  at ${_at}`);
    };
    exact.forEach(show);
    const touching = all.filter(({ row }) => row.id !== q && JSON.stringify(row).includes(q));
    if (touching.length) say(`\nJoined to ${q}:`, ...touching.map(({ kind, row }) => `  ${kind.slice(0, -1)} ${row.id}: ${row.title ?? row.name ?? row.rule ?? row.does ?? row.sense ?? ''}`));
    const cards = lib.cards.filter((c) => JSON.stringify([c.word, c.works, c.texts, c.moves, c.lessons, c.season, c.idea]).includes(q));
    if (cards.length) say(...cards.map((c) => `  card ${c.word} (${c.state}): ${c.idea ?? ''}`));
    const row = shelf().find((r) => r.id === q);
    if (row) say('On the shelf:', JSON.stringify({ ...row, ...place(row) }, null, 1));
    if (!exact.length && !touching.length && !cards.length && !row) say(`Nothing is joined to ${q} yet. Try: studio.mjs find "${q}"`);
  },

  new(lib) {
    const word = args[0]?.normalize('NFC') ?? stop('Which word? new <word>');
    const dir = cardDir(word);
    if (existsSync(join(dir, 'card.json'))) stop(`${short(dir)} is already started.`);
    if (!readRecord(word).rows.length) stop(`Read what is known first: studio.mjs context ${word}`);
    mkdirSync(join(dir, 'art'), { recursive: true });
    const f = wordFacts(word);
    const card = {
      word, reading: f.reading, made_by: typeof flags.by === 'string' ? flags.by : '', tier: '', state: 'planned', idea: '', acts: '',
      directions: [{ idea: '', expected: 0, chosen: false, why: '' }],
      moves: [], grounds: [], season: '', works: [], texts: [], lessons: [],
      refs: { far: [{ id: '', take: '', leave: '' }] },
      openings: [{ work: '', hand: '', chosen: false, why: '' }],
      sections: [{ id: 'open', role: '', works: [], text: [] }],
      claims: [{ says: '', source: '', kind: 'fact' }],
      wanted: [{ id: '', for: '', must_show: '' }], changed: '', not_checked: [], adds: { people: [], works: [], texts: [], moves: [] }, cost: {},
    };
    writeFileSync(join(dir, 'card.json'), `${JSON.stringify(card, null, 2)}\n`);
    carryOver(word);
    say(`Started ${short(dir)}/card.json. Fill it in before you draw anything.`, `${lib.cards.filter((c) => c.idea).length} cards have an idea so far.`);
  },

  /**
   * The characters Japanese masters wrote. hands <word>: who wrote them, and one picture of every version.
   * hands <word> --list: the names alone, without a picture.
   * hands <word> --take <hand> [--to <folder>]: that master's letters as cut-outs, ready to lay on a picture.
   */
  async hands(lib) {
    if (flags['no-hand']) {
      if (typeof flags['no-hand'] !== 'string') stop('Say why no hand is used: --no-hand "why"');
      return looked(flags.for ?? args.join(''), 'hands', { none: flags['no-hand'] });
    }
    const { BRUSH, FORMS, compare, handsFor, handsForWord, reach, spells, take, written } = await import('./lib/brush.mjs');
    const text = args.join('').normalize('NFC');
    const wanted = [...new Set([...text].filter((c) => c.trim()))];
    const rows = lib.hands;
    const name = new Map(rows.map((r) => [r.id, r]));
    if (!wanted.length) {
      const { skyWords } = await import('./lib/words.mjs');
      const r = reach(skyWords().map((w) => w[0]));
      say(`${rows.length} hands. ${new Set(written().map((w) => w.hand)).size} of them wrote whole copybooks, ${written().length} characters, in ${short(join(BRUSH, 'sheets'))}.`);
      say(`They can letter ${r.lettered} of Bunki's ${r.words} words with kanji, ${r.inOneHand} of those in a single hand.`, `The single cut-outs on one sheet: ${short(join(HOME, 'library/hands/sheet.webp'))}`);
      for (const h of rows) say(`  ${h.id}: ${h.name} ${h.ja}, ${h.style}, ${h.feel}${written().some((w) => w.hand === h.id) ? '. A whole copybook' : `: ${Object.keys(h.chars).join('')}`}`);
      return;
    }
    const kanji = wanted.filter((c) => /\p{Script=Han}/u.test(c));
    if (flags.take) {
      if (!name.has(flags.take)) stop(`No hand "${flags.take}". Run "hands ${text}" to see who wrote it.`);
      const to = flags.to ?? join(BRUSH, 'out');
      await withBrowser(async (b) => {
        for (const c of kanji) {
          const row = handsFor(c).find((r) => r.hand === flags.take);
          if (!row) {
            say(`${c}: not in this copybook.`);
            continue;
          }
          const file = join(to, `${row.hand}-${c}.webp`);
          const grown = await take(b, row, file, flags.size ? { size: Number(flags.size) } : {});
          say(`${short(file)}${row.form === 'same' ? '' : `  ${FORMS[row.form]}`}${grown > 2.2 ? `  Enlarged ${grown.toFixed(1)} times: look at it at 3x for softness.` : ''}`);
        }
      });
      say('', `Credit on the page: put "${flags.take}" in "hands" in card.json. The name, work, holder and number come from library/hands.jsonl.`);
      return;
    }
    for (const c of wanted) {
      const has = rows.filter((r) => r.chars[c]);
      const books = handsFor(c);
      const same = books.filter(spells);
      say(has.length + books.length ? `${c}: ${has.length} cut out already, ${same.length} more in the copybooks${books.length > same.length ? `, and ${books.length - same.length} in a shape a learner may not know` : ''}.` : `${c}: nobody yet. Look for it, or use a licensed brush typeface.`);
      for (const r of has) say(`  ${short(join(HOME, `library/hands/${r.id}-${c}.webp`))}  ${r.name}, ${r.style}, ${r.feel}${{ soft: ' (hard to read alone)', small: ' (small: not for an opening)', 'old form': ` (the old form ${r.old_forms?.[c] ?? ''}: not for a word’s own letters)` }[r.chars[c]] ?? ''}`);
    }
    const whole = kanji.length ? handsForWord(text).filter((h) => h.whole) : [];
    if (!flags.list && kanji.some((c) => handsFor(c).length)) {
      const to = join(HOME, 'shelf/sheets', `hands-${kanji.join('')}.webp`);
      try {
        await withBrowser((b) => compare(b, kanji, new Map(rows.map((r) => [r.id, r.ja])), to));
        say('', `Look at them all side by side: ${short(to)}`);
      } catch (e) {
        say('', `No picture of them side by side: ${String(e.message ?? e).split('\n')[0]}`);
      }
      say(whole.length ? `The whole word in one hand: ${whole.map((h) => h.hand).join(', ')}.` : 'No single copybook has the whole word in shapes a learner knows. Two hands that sit well together will do.');
      say(`Then take one: node design/studio/studio.mjs hands ${text} --take ${whole[0]?.hand ?? 'HAND'} --to ${short(join(HOME, 'cards', text || 'WORD', 'art'))}`);
    }
    say('', 'Credit the hand on the page: name, work, holder and number are in library/hands.jsonl.');
    looked(flags.for ?? args.join(''), 'hands', { asked: wanted.join(''), hands: rows.filter((r) => wanted.some((c) => r.chars[c] || handsFor(c).some((h) => h.hand === r.id))).map((r) => r.id) });
  },

  /** Puts a museum's picture in the card's raw folder, which git leaves out. */
  async fetch(lib) {
    const [word, id] = args;
    if (!id) stop('fetch <word> <work id>');
    if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) {
      // A cloud computer reaches the museums through its proxy, and Node only uses one when told to before it starts.
      const { spawnSync } = await import('node:child_process');
      const again = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' } });
      process.exit(again.status ?? 1);
    }
    const card = cardNamed(lib, word);
    const known = lib.by.works.get(id);
    const row = shelf().find((r) => r.id === id);
    let url = known?.image ?? (row && place(row).image);
    const out = join(card.dir, 'raw');
    mkdirSync(out, { recursive: true });
    const to = join(out, `${id}.jpg`);
    const byHand = (why) => stop(`${why}\nOpen ${url ?? row?.id ?? id} in a browser you are allowed to use, and save the picture as ${short(to)}.\nIf the site turns the browser away too, choose another work. Don't go round it.`);
    try {
      if (!url && id.startsWith('met-')) {
        const answer = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id.slice(4)}`);
        const object = await answer.json();
        if (!object.isPublicDomain) stop(`${id} is no longer marked public domain. Choose another.`);
        url = object.primaryImage;
      }
      if (!url) stop(`No picture address is known for ${id}. Its page: ${known?.page ?? (row && place(row).page) ?? 'unknown'}`);
      const answer = await fetch(url, { headers: { 'user-agent': 'card-studio' } });
      if (!answer.ok) byHand(`The museum answered ${answer.status}.`);
      writeFileSync(to, Buffer.from(await answer.arrayBuffer()));
    } catch (error) {
      byHand(`Couldn't reach the museum from here (${error.cause?.code ?? error.message}).`);
    }
    const { trueColour } = await import('./lib/cut.mjs');
    const profile = await withBrowser((b) => trueColour(b, to));
    note(card.id, 'fetch', { work: id });
    say(`${short(to)}, ${(statSync(to).size / 1e6).toFixed(1)} MB.${profile ? ` Turned from ${profile} into sRGB, so any crop keeps its colour.` : ''}`);
  },

  /** cut <from> <to.webp> --box x,y,w,h --width 1170 [--quality .84] [--red x,y,w,h --dark 60 --light 170] [--ink 60,170] */
  async cut() {
    const [from, to] = args;
    if (!to) stop('cut <from> <to.webp> --box x,y,w,h --width 1170 [--quality .84] [--red x,y,w,h --dark 60 --light 170] [--ink 60,170]');
    const { cut } = await import('./lib/cut.mjs');
    const list = (v) => v?.split(',').map(Number);
    const ink = list(flags.ink);
    const made = await withBrowser((b) =>
      cut(b, from, to, {
        box: list(flags.box),
        width: flags.width && Number(flags.width),
        quality: flags.quality && Number(flags.quality),
        red: flags.red && { box: list(flags.red), dark: Number(flags.dark ?? 60), light: Number(flags.light ?? 170) },
        ink: ink && { dark: ink[0], light: ink[1] },
      }),
    );
    say(`${to}: ${made.width} by ${made.height}, ${Math.round(made.bytes / 1024)} KB${made.enlarged > 1.05 ? `. Enlarged ${made.enlarged.toFixed(1)} times, so look at it at 3x for softness.` : ''}`);
  },

  /** lay <picture> <to.jpg> <hand-character,x,y,width>…   Letters from library/hands over a picture, for a rough opening. */
  async lay() {
    const [from, to, ...letters] = args;
    if (!letters.length) stop('lay <picture> <to.jpg> <hand>-<character>,x,y,width …   x, y and width in phone units: the picture is 390 across. "hands" lists them.');
    const { lay } = await import('./lib/cut.mjs');
    const placed = letters.map((l) => {
      const [name, x, y, width] = l.split(',');
      const path = [join(HOME, `library/hands/${name}.webp`), name].find((p) => existsSync(p)) ?? stop(`No letter called ${name} in library/hands.`);
      return { path, x: Number(x), y: Number(y), width: Number(width) };
    });
    await withBrowser((b) => lay(b, from, to, placed));
    say(`Look at ${to}.`);
  },

  /** The openings that were tried. No page is built before three real ones have stood side by side. */
  async opening(lib) {
    const card = cardNamed(lib, args[0]);
    const pictures = args.slice(1);
    const chosen = Number(flags.chosen);
    if (pictures.length < 3) stop(`opening ${card.word} <three pictures or more> --chosen <number> [--why "…"]`);
    if (!pictures[chosen - 1]) stop(`Which one was chosen? --chosen 1 to ${pictures.length}`);
    for (const p of pictures) if (!existsSync(p)) stop(`No picture at ${p}`);
    const { openings } = await import('./lib/opening.mjs');
    const made = await withBrowser((b) => openings(b, card, pictures, chosen));
    if (made.same.length) stop(`${made.same.map(([a, b]) => `${a} and ${b}`).join(', ')} are the same picture. Three openings means three different ones.`);
    note(card.id, 'opening', { pictures: made.pictures, chosen, why: typeof flags.why === 'string' ? flags.why : '' });
    say(`Look at ${short(made.to)}. The approved page comes first. If you'd rather stop for that one, look for another work.`);
  },

  /** The record alone, before anything is drawn. */
  async plan(lib) {
    const { checkRecord } = await import('./lib/check.mjs');
    const card = cardNamed(lib, args[0]);
    const bad = [...(beforeLocks(card) ? [] : missing(card, 'plan')), ...checkRecord(card, lib)];
    if (bad.length) process.exitCode = 1;
    note(card.id, 'plan', { ok: !bad.length, faults: bad.length, state: hashOf(card) });
    say(...(bad.length ? bad.map((b) => `  fix: ${b}`) : [`The plan for ${card.word} is whole.`]));
  },

  async build(lib) {
    say(`Open ${short((await pageOf(cardNamed(lib, args[0]), lib)).path)}`);
  },

  async shot(lib) {
    const { shots } = await import('./lib/shots.mjs');
    const card = cardNamed(lib, args[0]);
    const { path, state } = await pageOf(card, lib);
    const made = await withBrowser((b) => shots(b, card, path));
    note(card.id, 'shot', { pictures: made.files.filter((f) => f.startsWith('page-')), height: made.height, state });
    say(`${made.height} px tall at 390 wide. Look at every one of these in ${short(made.out)}:`, ...made.files.map((f) => `  ${f}`), ...made.errors.map((e) => `Page error: ${e}`));
  },

  /** What the card says, in which voice, and what has no recording yet. With --record, buys what is missing. */
  async voice(lib) {
    const { costOf, linesOf, missing, record, voiceOf } = await import('./lib/voice.mjs');
    const card = cardNamed(lib, args[0]);
    const html = readFileSync((await pageOf(card, lib)).path, 'utf8');
    const left = missing(card.word, html);
    const written = flags.written ? JSON.parse(readFileSync(flags.written, 'utf8')) : {};
    const cost = costOf(left, written);
    say(`${voiceOf(card.word).name} reads ${card.word}. ${linesOf(html).length} lines, ${left.length} without a recording.`, ...left.map((s) => `  ${s}${written[s] ? `   sent as ${written[s]}` : ''}`));
    if (!left.length) return;
    if (!flags.record) return say(`To record them (about $${cost.toFixed(3)}, on the owner's fal account): voice ${card.word} --record --written <file.json>, with FAL_KEY in the environment.`, 'The file holds {"line": "the same line in kanji"}. Bare kana often gets a wrong accent.');
    if (!process.env.FAL_KEY) stop('FAL_KEY is not in the environment. Never write it in a file here.');
    if (cost > Number(flags.max ?? 0.1)) stop(`That is $${cost.toFixed(2)}. Say --max ${(cost + 0.01).toFixed(2)} if the owner has agreed to it.`);
    say(`Kept in ${short(await record(card.word, left, written))}. Listen to every line before you go on.`);
  },

  /** Every button and every word that speaks, pressed. */
  async press(lib) {
    const { press } = await import('./lib/press.mjs');
    const card = cardNamed(lib, args[0]);
    const { path, state } = await pageOf(card, lib);
    const { bad, said } = await withBrowser((b) => press(b, path));
    note(card.id, 'press', { ok: !bad.length, faults: bad, said, state });
    say(...said.map((s) => `  ${s.press}: ${s.heard ?? 'nothing heard'}`), ...bad.map((b) => `  fix: ${b}`), bad.length ? '' : `${said.length} pressed, and every one answers.`);
    if (bad.length) process.exitCode = 1;
  },

  async check(lib) {
    const { checkRecord, checkPage } = await import('./lib/check.mjs');
    const card = cardNamed(lib, args[0]);
    if (!existsSync(join(card.dir, 'card.html'))) stop(`${card.word} has no card.html yet. To check the plan alone: studio.mjs plan ${card.word}`);
    const record = checkRecord({ ...card, state: card.state === 'planned' ? 'made' : card.state }, lib);
    const { measureCraft } = await import('./lib/measure.mjs');
    const { path, state } = await pageOf(card, lib);
    const page = await withBrowser(async (b) => {
      const [one, two] = await Promise.all([checkPage(b, card, path, lib), measureCraft(b, card, path)]);
      return { ...one, bad: [...one.bad, ...two.bad], note: [...one.note, ...two.note] };
    });
    const known = (card.known ?? []).filter((k) => k.has && k.why);
    const all = [...record, ...page.bad];
    const bad = all.filter((b) => !known.some((k) => b.includes(k.has)));
    say(`${card.word}: ${page.sections} sections, ${page.height} px tall, pictures ${page.mb.toFixed(2)} MB.`);
    page.note.forEach((n) => say(`  look: ${n}`));
    if (all.length > bad.length) say(`  known and allowed: ${all.length - bad.length}, each with its reason in card.json`);
    note(card.id, 'check', { ok: !bad.length, faults: bad, set_aside: all.filter((b) => !bad.includes(b)), state });
    if (!bad.length && card.state === 'planned') writeCard(card, { state: 'made' });
    if (!bad.length) return say('Every machine check passes. That says it isn’t broken. It doesn’t say it’s good.');
    say(...bad.map((b) => `  fix: ${b}`));
    process.exitCode = 1;
  },

  async same(lib) {
    const { build } = await import('./lib/page.mjs');
    const { look, lookDistance, doing } = await import('./lib/same.mjs');
    const drawn = lib.cards.filter((c) => existsSync(join(c.dir, 'card.html')));
    const fields = await withBrowser(async (b) => {
      const list = [];
      for (const c of drawn) list.push(await look(b, build(c, lib)));
      return list;
    });
    const wanted = args[0] ? [cardNamed(lib, args[0])] : drawn;
    for (const card of wanted) {
      const i = drawn.findIndex((c) => c.id === card.id);
      if (i < 0) stop(`${card.id} has no card.html yet.`);
      const ranked = drawn
        .map((c, j) => ({ c, far: lookDistance(fields[i], fields[j]), does: doing(card, c) }))
        .filter(({ c }) => c.id !== card.id)
        .sort((a, b) => a.far - b.far);
      say(`${card.word}, nearest in looks first (0 is identical):`);
      for (const { c, far, does } of ranked.slice(0, 5))
        say(`  ${c.word}  looks ${far.toFixed(3)}  shares ${[...does.moves, ...does.works, ...does.grounds].join(', ') || 'nothing'}`);
      if (args[0] && ranked.length) note(card.id, 'same', { nearest: ranked[0].c.id, far: Number(ranked[0].far.toFixed(3)), state: hashOf(card) });
      if (ranked[0]?.far < 0.09) say(`  Too close to ${ranked[0].c.word}. Change the idea or the grounds, not the colours.`);
    }
  },

  /** judge <word> --pack makes what a judge opens. judge <word> --by <name> --from <answer.json> takes the answer. */
  async judge(lib) {
    const card = cardNamed(lib, args[0]);
    const { answered, pack, refuse } = await import('./lib/judge.mjs');
    gate(card, 'judge');
    if (flags.pack) {
      const state = hashOf(card);
      const { out, token } = await withBrowser((b) => pack(b, card, lib));
      note(card.id, 'pack', { token, state });
      return say(`Give a fresh judge ${short(out)} with judge-design.md, and another the same folder with judge-facts.md.`, `Their answers must bring back the token ${token}. Any change to the card makes it useless.`);
    }
    if (typeof flags.from !== 'string') stop(`judge ${card.word} --pack, then judge ${card.word} --by <agent name> --from <answer.json>`);
    let answer;
    try {
      answer = Object(JSON.parse(readFileSync(flags.from, 'utf8')));
    } catch (error) {
      stop(`${flags.from} isn't JSON that can be read: ${error.message}`);
    }
    const by = typeof flags.by === 'string' ? flags.by : '';
    const bad = refuse(card, by, answer);
    if (bad.length) stop(['This answer can’t be taken:', ...bad.map((b) => `  ${b}`)].join('\n'));
    note(card.id, 'judge', { by, token: answer.token, answer: answered(answer), state: hashOf(card) });
    say(`Taken from ${by}.`, ...missing(card).map((m) => `  ${m}`));
  },

  /** The only way to "ready". It says everything that is missing at once. */
  async ready(lib) {
    const { checkRecord } = await import('./lib/check.mjs');
    const card = cardNamed(lib, args[0]);
    if (typeof flags['no-hand'] === 'string') note(card.id, 'hands', { none: flags['no-hand'] });
    const left = [...missing(card), ...checkRecord({ ...card, state: 'ready' }, lib)];
    if (left.length) stop([`${card.word} isn't ready:`, ...left.map((l) => `  ${l}`)].join('\n'));
    note(card.id, 'ready', { state: hashOf(card) });
    writeCard(card, { state: 'ready' });
    say(`${card.word} is ready for the owner. Only the owner approves it.`);
  },

  hold(lib) {
    const card = cardNamed(lib, args[0]);
    const why = args.slice(1).join(' ').replace(/\s+/gu, ' ').trim() || stop(`Say why: hold ${card.word} "why"`);
    note(card.id, 'hold', { why, state: hashOf(card) });
    writeCard(card, { state: `held back: ${why}` });
    say(`${card.word} is held back: ${why}`);
  },

  /** What the card has cost so far, all of it. A number given again takes the place of the one before. */
  cost(lib) {
    const card = cardNamed(lib, args[0]);
    const given = Object.fromEntries(['tokens', 'minutes', 'tries'].filter((k) => k in flags).map((k) => [k, flags[k] === true ? NaN : Number(flags[k])]));
    if (!Object.keys(given).length || Object.values(given).some((n) => !(n >= 0))) stop(`cost ${card.word} --tokens N --minutes N --tries N   (the whole cost so far)`);
    writeCard(card, { cost: { ...card.cost, ...given } });
    say(`${card.word}: ${Object.entries({ ...card.cost, ...given }).filter(([, n]) => typeof n === 'number').map(([k, n]) => `${n.toLocaleString('en')} ${k}`).join(', ')}.`);
  },

  async counts(lib) {
    const { counts } = await import('./lib/counts.mjs');
    const c = counts(lib);
    const n = (v, digits = 0) => (v === null ? '-' : v.toLocaleString('en', { maximumFractionDigits: digits }));
    say('word\ttries\ttokens\tminutes\tstate\twhy', ...c.rows.map((r) => [r.word, n(r.tries), n(r.tokens), n(r.minutes, 1), r.state, r.why].join('\t')));
    say('', c.counted ? `Average of the ${c.counted} with all three numbers: ${n(c.mean.tries, 1)} tries, ${n(c.mean.tokens)} tokens, ${n(c.mean.minutes, 1)} minutes.` : 'No card has all three numbers yet: studio.mjs cost <word> --tokens N --minutes N --tries N');
  },

  /** Where the plan stands, so that anybody can pick it up. */
  async queue(lib) {
    const { PLAN, queue } = await import('./lib/counts.mjs');
    const q = queue(lib);
    if (!q) return say(`There is no plan yet. It goes in ${short(PLAN)}, one word a line.`);
    say(Object.entries(q).map(([is, rows]) => `${rows.length} ${is}`).join(', '));
    for (const [is, rows] of Object.entries(q))
      if (rows.length) say('', `${is}:`, ...rows.map((r) => `  ${[r.n, r.word, r.reading, r.kind, r.level, r.batch && `batch ${r.batch}`, r.state ?? r.idea].filter(Boolean).join(' · ')}`));
  },

  lint(lib) {
    const bad = lint(lib);
    if (bad.length) {
      say(...bad);
      process.exitCode = 1;
    } else say(`Library is sound: ${lib.cards.length} cards, ${lib.works.length} works, ${lib.texts.length} texts, ${lib.moves.length} moves, ${lib.lessons.length} lessons.`);
  },

  tend(lib) {
    const t = tend(lib);
    const part = (title, list, line) => say(`\n${title}: ${list.length || 'none'}`, ...list.map((x) => `  ${line(x)}`));
    part('Seen on two or more words, ready to weigh as a lesson', t.ready, ([tag, l]) => `${tag}: ${l.map((d) => `[${d.card}] ${d.rule}`).join(' | ')}`);
    part('Seen once, leave it where it is', t.waiting, ([tag, l]) => `${tag}: ${l.map((d) => `[${d.card}] ${d.rule}`).join(' | ')}`);
    part('On trial and now earned', t.earnedTrials, (l) => l.id);
    part('Doubted as often as seen', t.doubted, (l) => `${l.id}: ${l.rule}`);
    part('Could become a check and stop being a sentence', t.couldBeChecks, (l) => `${l.id}: ${l.rule}`);
    part('repeats: make it a check or say why not', t.repeats, ([tag, cards]) => `${tag}: judges named it on ${cards.join(' ')}`);
    part('Moves on too many cards, rest them', t.crowded, (m) => `${m.id}: ${m.cards.join(' ')}`);
    part('Cards standing on something retired or refused, judge again', t.standingOnGone, (s) => `${s.card} on ${s.on}`);
  },
};

if (!commands[command]) {
  say(
    'node design/studio/studio.mjs <command>',
    '',
    'To make a card, in this order. The tool writes each step in the card’s record.jsonl, and a later step refuses until the ones before it are there.',
    '  context <word>        what is known, what is taken, what works: read this first',
    '  see <words> --for <word>    look at works that do something: see rain run --for 夕立',
    '  hands <word>          every Japanese master who wrote it, side by side (--list: the names alone). None used: hands --for <word> --no-hand "why"',
    '  hands <word> --take <hand> [--to <folder>]    that master\'s letters, cut out',
    '  new <word> --by <you> start the card folder',
    '  opening <word> <picture> <picture> <picture> --chosen N    the openings you tried, beside the approved page',
    '  plan <word>           is the record whole, before drawing',
    '  build <word>          one page you can open',
    '  check <word>          what a machine can be sure of',
    '  shot <word>           the pictures of the page',
    '  voice <word>          who reads the card, and the lines with no recording (--record buys them)',
    '  press <word>          press everything that speaks or is a button',
    '  same [word]           is it too like another card',
    '  judge <word> --pack   what a judge opens: the card beside the approved page',
    '  judge <word> --by <judge> --from <answer.json>    take the answer',
    '  ready <word>          only when nothing is missing. It says what is',
    '  hold <word> "why"     not good enough, and why. Always allowed',
    '',
    'To help on the way',
    '  refs <word>           what to look at, once you have four directions',
    '  find "<picture>"      search every open Japanese work on the shelf by title',
    '  links <id or name>    one record in full and everything joined to it',
    '  fetch <word> <id>     bring a museum picture into the card’s raw folder',
    '  crops <word> <id>     twelve ways to frame one work',
    '  cut <from> <to>       crop, size, turn one brushed character red, lift ink',
    '  lay <picture> <to> <hand-character,x,y,width> …    brushed letters over a picture, for a rough opening',
    '  strip <word>          plans of the page, drawn small, side by side (optional)',
    '',
    'To run a batch',
    '  queue                 the plan: what is done, in work, held back and left',
    '  cost <word> --tokens N --minutes N --tries N    what the card has cost so far',
    '  counts                every card’s cost and end, and the averages',
    '',
    'To look after the library',
    '  ideas                 every idea taken',
    '  findings [word]       what we read about craft, and what became of each',
    '  lint                  is every record whole and sourced',
    '  judgetest             the approved page with planted faults, to test a judge',
    '  tend                  what to promote, turn into a check, rest or retire',
  );
  if (command) process.exitCode = 1;
} else await commands[command](library());
