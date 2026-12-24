#!/usr/bin/env node
/* global Buffer, console, fetch, process */
// The card studio's one tool. Run "node design/studio/studio.mjs" to see what it does.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { HOME, REPO, cardDir, chosen, kanjiOf, library, readLines } from './lib/store.mjs';
import { wordFacts } from './lib/words.mjs';
import { find, place, shelf } from './lib/shelf.mjs';
import { PER_SHEET, pick, sheet, tagCounts, wall } from './lib/wall.mjs';
import { lint, tend } from './lib/lint.mjs';
import { refsFor } from './lib/refs.mjs';
import { STATES, findings } from './lib/findings.mjs';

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

    const { handsFor, handsForWord } = await import('./lib/brush.mjs');
    if (f.kanji.length) {
      const whole = handsForWord(word).filter((h) => h.whole).map((h) => h.hand);
      const none = f.kanji.map((k) => k.c).filter((c) => !handsFor(c).some((r) => r.form === 'same'));
      out.push('', '## Masters who wrote it', whole.length ? `The whole word in one hand, in shapes a learner knows: ${whole.join(', ')}.` : `No copybook has the whole word.${none.length ? ` Missing: ${none.join('')}.` : ' Every letter is there, in different hands.'}`, `See them side by side: studio.mjs hands ${word}`);
    }
    out.push('', '## What the owner likes and turns down', 'Look at both before you plan: design/taste/liked.webp and design/taste/turned-down.webp. His words, by subject: design/taste/README.md');
    out.push('', '## Next', `Write four directions of your own first. Then: studio.mjs refs ${word}   (what to look at, chosen for this word)`, `Look first: studio.mjs see <what it should do>   (${wall().length} works with pictures, chosen by eye: see with no words lists the tags)`, `Then search: studio.mjs find "<what the picture would show>"   (${shelf().length.toLocaleString('en')} open Japanese works, by title only)`);
    out.push('Checked works, texts and one record in full: studio.mjs links <id, name, kanji or word>');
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
    mkdirSync(join(dir, 'art'), { recursive: true });
    const f = wordFacts(word);
    const card = {
      word, reading: f.reading, tier: '', state: 'planned', idea: '', acts: '',
      directions: [{ idea: '', expected: 0, chosen: false, why: '' }],
      moves: [], grounds: [], season: '', works: [], texts: [], lessons: [],
      refs: { far: [{ id: '', take: '', leave: '' }] },
      openings: [{ work: '', hand: '', chosen: false, why: '' }],
      sections: [{ id: 'open', role: '', works: [], text: [] }],
      claims: [{ says: '', source: '', kind: 'fact' }],
      wanted: [{ id: '', for: '', must_show: '' }], changed: '', not_checked: [], adds: { people: [], works: [], texts: [], moves: [] }, cost: {},
    };
    writeFileSync(join(dir, 'card.json'), `${JSON.stringify(card, null, 2)}\n`);
    say(`Started ${short(dir)}/card.json. Fill it in before you draw anything.`, `${lib.cards.filter((c) => c.idea).length} cards have an idea so far.`);
  },

  /**
   * The characters Japanese masters wrote. hands <word>: who wrote them, and one picture of every version.
   * hands <word> --list: the names alone, without a picture.
   * hands <word> --take <hand> [--to <folder>]: that master's letters as cut-outs, ready to lay on a picture.
   */
  async hands() {
    const { BRUSH, FORMS, compare, handsFor, handsForWord, reach, take, written } = await import('./lib/brush.mjs');
    const text = args.join('').normalize('NFC');
    const wanted = [...new Set([...text].filter((c) => c.trim()))];
    const rows = readLines(join(HOME, 'library/hands.jsonl'));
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
      const same = books.filter((r) => r.form === 'same');
      say(has.length + books.length ? `${c}: ${has.length} cut out already, ${same.length} more in the copybooks${books.length > same.length ? `, and ${books.length - same.length} in a shape a learner may not know` : ''}.` : `${c}: nobody yet. Look for it, or use a licensed brush typeface.`);
      for (const r of has) say(`  ${short(join(HOME, `library/hands/${r.id}-${c}.webp`))}  ${r.name}, ${r.style}, ${r.feel}${{ soft: ' (hard to read alone)', small: ' (small: not for an opening)' }[r.chars[c]] ?? ''}`);
    }
    const whole = kanji.length ? handsForWord(text).filter((h) => h.whole) : [];
    if (!flags.list && kanji.some((c) => handsFor(c).length)) {
      const to = join(HOME, 'shelf/sheets', `hands-${kanji.join('')}.webp`);
      await withBrowser((b) => compare(b, kanji, new Map(rows.map((r) => [r.id, r.ja])), to));
      say('', `Look at them all side by side: ${short(to)}`);
      say(whole.length ? `The whole word in one hand: ${whole.map((h) => h.hand).join(', ')}.` : 'No single copybook has the whole word in shapes a learner knows. Two hands that sit well together will do.');
      say(`Then take one: node design/studio/studio.mjs hands ${text} --take ${whole[0]?.hand ?? 'HAND'} --to ${short(join(HOME, 'cards', text || 'WORD', 'art'))}`);
    }
    say('', 'Credit the hand on the page: name, work, holder and number are in library/hands.jsonl.');
  },

  /** Puts a museum's picture in the card's raw folder, which git leaves out. */
  async fetch(lib) {
    const [word, id] = args;
    if (!id) stop('fetch <word> <work id>');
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
    say(`${short(to)}, ${(statSync(to).size / 1e6).toFixed(1)} MB.`);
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

  /** The record alone, before anything is drawn. */
  async plan(lib) {
    const { checkRecord } = await import('./lib/check.mjs');
    const card = cardNamed(lib, args[0]);
    const bad = checkRecord(card, lib);
    if (bad.length) process.exitCode = 1;
    say(...(bad.length ? bad.map((b) => `  fix: ${b}`) : [`The plan for ${card.word} is whole.`]));
  },

  async build(lib) {
    const { build } = await import('./lib/page.mjs');
    say(`Open ${short(build(cardNamed(lib, args[0]), lib))}`);
  },

  async shot(lib) {
    const { build } = await import('./lib/page.mjs');
    const { shots } = await import('./lib/shots.mjs');
    const card = cardNamed(lib, args[0]);
    const made = await withBrowser((b) => shots(b, card, build(card, lib)));
    say(`${made.height} px tall at 390 wide. Look at every one of these in ${short(made.out)}:`, ...made.files.map((f) => `  ${f}`), ...made.errors.map((e) => `Page error: ${e}`));
  },

  async check(lib) {
    const { build } = await import('./lib/page.mjs');
    const { checkRecord, checkPage } = await import('./lib/check.mjs');
    const card = cardNamed(lib, args[0]);
    if (!existsSync(join(card.dir, 'card.html'))) stop(`${card.word} has no card.html yet. To check the plan alone: studio.mjs plan ${card.word}`);
    const record = checkRecord(card, lib);
    const { measureCraft } = await import('./lib/measure.mjs');
    const path = build(card, lib);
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
      if (ranked[0]?.far < 0.09) say(`  Too close to ${ranked[0].c.word}. Change the idea or the grounds, not the colours.`);
    }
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
    part('Moves on too many cards, rest them', t.crowded, (m) => `${m.id}: ${m.cards.join(' ')}`);
    part('Cards standing on something retired or refused, judge again', t.standingOnGone, (s) => `${s.card} on ${s.on}`);
  },
};

if (!commands[command]) {
  say(
    'node design/studio/studio.mjs <command>',
    '',
    'To make a card',
    '  context <word>        what is known, what is taken, what works: read this first',
    '  see <words>           look at works that do something: see rain run',
    '  hands <word>          every Japanese master who wrote it, side by side: hands 夕立 (--list for the names alone)',
    '  hands <word> --take <hand> [--to <folder>]   that master\'s letters, cut out',
    '  refs <word>           what to look at, once you have four directions',
    '  find "<picture>"      search every open Japanese work on the shelf by title',
    '  links <id or name>    one record in full and everything joined to it',
    '  new <word>            start the card folder',
    '  fetch <word> <id>     bring a museum picture into the card’s raw folder',
    '  cut <from> <to>       crop, size, turn one brushed character red, lift ink',
    '  crops <word> <id>     twelve ways to frame one work',
    '  strip <word>          plans of the page, drawn small, side by side (optional)',
    '  plan <word>           is the record whole, before drawing',
    '  build <word>          one page you can open',
    '  shot <word>           the pictures a judge looks at',
    '  check <word>          what a machine can be sure of',
    '  same [word]           is it too like another card',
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
