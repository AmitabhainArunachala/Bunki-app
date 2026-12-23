#!/usr/bin/env node
/* global Buffer, console, fetch, process */
// The card studio's one tool. Run "node design/studio/studio.mjs" to see what it does.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { HOME, REPO, cardDir, kanjiOf, library } from './lib/store.mjs';
import { wordFacts } from './lib/words.mjs';
import { find, place, shelf } from './lib/shelf.mjs';
import { PER_SHEET, pick, sheet, tagCounts, wall } from './lib/wall.mjs';
import { lint, tend } from './lib/lint.mjs';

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
  context(lib) {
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

    out.push('', '## Lessons');
    for (const l of lib.lessons.filter((x) => x.state === 'confirmed')) out.push(`- ${l.id}: ${l.rule}`);
    const trial = lib.lessons.filter((x) => x.state === 'trial');
    if (trial.length) out.push('On trial (seen once; doubt them and say if they were wrong):', ...trial.map((l) => `- ${l.id}: ${l.rule}`));

    out.push('', '## Next', `Look first: studio.mjs see <what it should do>   (${wall().length} works with pictures, chosen by eye: see with no words lists the tags)`, `Then search: studio.mjs find "<what the picture would show>"   (${shelf().length.toLocaleString('en')} open Japanese works, by title only)`);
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
      sections: [{ id: 'open', role: '', leads: '', ground: '', text: [], layout: '', moves: '' }],
      claims: [{ says: '', source: '', kind: 'fact' }],
      wanted: [{ id: '', for: '', must_show: '' }], changed: '', not_checked: [], adds: { people: [], works: [], texts: [], moves: [] }, cost: {},
    };
    writeFileSync(join(dir, 'card.json'), `${JSON.stringify(card, null, 2)}\n`);
    say(`Started ${short(dir)}/card.json. Fill it in before you draw anything.`, `${lib.cards.filter((c) => c.idea).length} cards have an idea so far.`);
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
    const page = await withBrowser((b) => checkPage(b, card, build(card, lib), lib));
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
    '  find "<picture>"      search every open Japanese work on the shelf by title',
    '  links <id or name>    one record in full and everything joined to it',
    '  new <word>            start the card folder',
    '  fetch <word> <id>     bring a museum picture into the card’s raw folder',
    '  cut <from> <to>       crop, size, turn one brushed character red, lift ink',
    '  plan <word>           is the record whole, before drawing',
    '  build <word>          one page you can open',
    '  shot <word>           the pictures a judge looks at',
    '  check <word>          what a machine can be sure of',
    '  same [word]           is it too like another card',
    '',
    'To look after the library',
    '  ideas                 every idea taken',
    '  lint                  is every record whole and sourced',
    '  tend                  what to promote, turn into a check, rest or retire',
  );
  if (command) process.exitCode = 1;
} else await commands[command](library());
