#!/usr/bin/env node
/* global AbortSignal, URL, console, fetch */
/**
 * A day's articles, made by hand: one folder in, one day out. Nothing here runs by itself or on a schedule, and no money
 * is spent unless --most names a sum and FAL_KEY is in the environment.
 *
 *   node tools/day-articles/day.mjs <work folder> --days <folder of a host>
 *        [--writer "<command>"] [--checker "<command>"] [--most <dollars>] [--python <python3>] [--again]
 *
 * The work folder is private and lies outside the repository:
 *   plan.json              { day, topics, count, articles: [{ id, topic, lane, level, kind: "own" | "real" }] }
 *   <id>/facts.json        the sources and the claims with their sources (rules.mjs, factsFaults)
 *   <id>/pages/*.txt       the text of the pages the claims rest on
 *   <id>/draft.json        the article and its easier version, or a publisher's whole text with its credit
 *   <id>/review.json       what a model of another family found
 *   words.json, readings.json, pictures/, voices/, robots/
 *
 * Each step hands on a plain file and only its test decides, so a file may come from any model or from a person: --writer
 * and --checker are commands that read a question and answer with one JSON object, and are only asked where the file is
 * missing. An article that fails twice is dropped and the day goes on with the others.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import { wholeDays } from '../../prototypes/corridor/modules/day-articles.mjs';
import { DAY_KIND, readDays } from '../../services/day-articles/node.mjs';
import { checkPrompt, writePrompt } from './prompts.mjs';
import { publishDay } from './publish.mjs';
import {
  digestOf,
  draftFaults,
  factsFaults,
  readLines,
  reviewFaults,
  robotsSays,
  sourceHosts,
  topicOrder,
} from './rules.mjs';
import { recordLines, spokenLines } from './voices.mjs';
import { readingFaults, wordFaults } from './words.mjs';

const readJson = (path, otherwise) => {
  if (!existsSync(path) && otherwise !== undefined) return otherwise;
  return JSON.parse(readFileSync(path, 'utf8'));
};
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 1)}\n`);

/** One question to a model given as a command; `by` in its answer's file says which it was. */
function askModel(command, question) {
  const run = spawnSync('/bin/sh', ['-c', command], {
    input: question,
    encoding: 'utf8',
    timeout: 15 * 60 * 1000,
    maxBuffer: 32 * 1024 * 1024,
  });
  const said = run.stdout || '';
  const from = said.indexOf('{');
  if (run.status !== 0 || from < 0)
    throw new Error(`the model gave no answer (${run.status ?? run.signal})`);
  return {
    ...JSON.parse(said.slice(from, said.lastIndexOf('}') + 1)),
    by: command.trim().split(/\s+/u)[0],
  };
}

/** The site's rules for programs, read once a day and before any page of it. The request says nothing about us. */
async function siteRules(work, host) {
  const path = join(work, 'robots', `${host}.txt`);
  if (!existsSync(path)) {
    const response = await fetch(`https://${host}/robots.txt`, {
      headers: { 'user-agent': 'feed-check/1.0' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok && response.status !== 404 && response.status !== 410)
      return { open: false, why: `its rules answer ${response.status}` };
    mkdirSync(join(work, 'robots'), { recursive: true });
    writeFileSync(path, response.ok ? await response.text() : '');
  }
  return robotsSays(readFileSync(path, 'utf8'));
}

const ownRow = (article, draft, facts, day, easy) => ({
  id: easy ? `adapt-n3:${article.id}` : article.id,
  title: easy ? draft.easyTitle : draft.title,
  titleEn: easy ? draft.easyTitleEn : draft.titleEn,
  titleEnSource: 'translation, cross-checked',
  source: 'bunki-original-reading-catalog',
  sourceLabel: `${easy ? 'やさしい版 · ' : ''}${article.lane === 'news' ? 'ニュース' : 'コラム'} · Bunki`,
  pool: 'original',
  licence: 'Bunki original',
  attribution: `Bunki original text. 参考：${[...new Set(facts.sources.map((one) => one.who))].join('、')}`,
  url: '',
  date: day,
  addedAt: day,
  authorLevel: easy ? 'N3' : article.level,
  lane: article.lane,
  topic: article.topic,
  ...(article.heroKanji ? { heroKanji: article.heroKanji } : {}),
  ...(easy
    ? {
        adaptation: {
          basedOn: article.id,
          level: 'N3',
          by: 'bunki',
          note: 'the same story in easier Japanese',
        },
      }
    : {}),
});
const realRow = (article, draft, day) => ({
  id: article.id,
  title: draft.title,
  titleEn: draft.titleEn,
  titleEnSource: `publisher: ${draft.englishUrl}`,
  source: draft.source,
  sourceLabel: draft.sourceLabel,
  pool: draft.pool,
  licence: draft.licence,
  licenceUrl: draft.licenceUrl,
  attribution: draft.attribution,
  url: draft.url,
  date: draft.date,
  addedAt: day,
  lane: article.lane,
  topic: article.topic,
});

/** The app's own cutter: takes texts.json and a folder, writes the bodies there and returns their rows. */
const pythonCut = (python) => (texts, out) => {
  const mint = spawnSync(
    python || 'python3',
    [fileURLToPath(new URL('./mint.py', import.meta.url)), texts, out],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (mint.status !== 0)
    throw new Error((mint.stderr || String(mint.error)).trim().split('\n').pop());
  return JSON.parse(mint.stdout);
};

/** Runs the steps; `say` gets one line for each. Returns { day, dropped, steps, dollars, spent }. */
export async function makeDay(work, options, say = () => {}) {
  const plan = readJson(join(work, 'plan.json'));
  const steps = [];
  const dropped = [];
  const tell = (step, ok, line) => {
    steps.push({ step, ok, line });
    say(`${ok ? 'ok  ' : 'FAIL'} ${step}: ${line}`);
  };
  const stop = (step, faults) => {
    for (const fault of faults) say(`       ${fault}`);
    throw new Error(`${step}: ${faults.length} to mend`);
  };
  let articles = plan.articles.map((article) => ({ ...article, dir: join(work, article.id) }));
  const drop = (article, step, faults) => {
    dropped.push({ id: article.id, step, faults });
    articles = articles.filter((one) => one.id !== article.id);
    tell(step, false, `${article.id} is dropped`);
    for (const fault of faults) say(`       ${fault}`);
  };

  // 1 · which sites may be opened at all
  for (const article of articles) article.facts = readJson(join(article.dir, 'facts.json'));
  const rules = new Map(
    Object.entries(plan.settledHosts || {}).map(([host, why]) => [host, { open: true, why }]),
  );
  const hosts = [...new Set(articles.flatMap((article) => sourceHosts(article.facts)))];
  await Promise.all(
    hosts
      .filter((host) => !rules.has(host))
      .map(async (host) =>
        rules.set(
          host,
          await siteRules(work, host).catch((error) => ({ open: false, why: error.message })),
        ),
      ),
  );
  const shut = hosts.filter((host) => !rules.get(host).open);
  tell(
    'sources',
    !shut.length,
    `${hosts.length - shut.length} of ${hosts.length} sites may be opened`,
  );
  for (const host of shut) say(`       ${host}: ${rules.get(host).why}`);

  // 2 · the choice, in the order the reader's answers put the topics
  const topicOf = (id) => plan.articles.find((one) => one.id === id)?.topic ?? plan.before?.[id];
  const answers = existsSync(join(options.days, 'answers.jsonl'))
    ? readFileSync(join(options.days, 'answers.jsonl'), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];
  const order = topicOrder(plan.topics, answers, topicOf);
  writeJson(join(work, 'topics.json'), order);
  tell(
    'choice',
    true,
    order
      .map((one) => `${one.topic}${one.score ? ` (${one.score > 0 ? '+' : ''}${one.score})` : ''}`)
      .join(', '),
  );
  for (const article of [...articles])
    if (!plan.topics.includes(article.topic))
      drop(article, 'choice', [`${article.topic} is not among the topics`]);
  const place = new Map(order.map((one, at) => [one.topic, at]));
  articles = articles
    .sort((a, b) => place.get(a.topic) - place.get(b.topic))
    .slice(0, plan.count || articles.length);

  // 3 · the file of facts; 4 · the text; 5 · the check by another family. One rewrite each, then the article goes
  for (const article of [...articles]) {
    const { dir, facts } = article;
    const at = (name) => join(dir, name);
    if (article.kind === 'real') {
      article.draft = readJson(at('draft.json'));
      const missing = [
        'title',
        'titleEn',
        'text',
        'english',
        'source',
        'pool',
        'date',
        'attribution',
        'url',
        'licence',
        'licenceUrl',
        'englishUrl',
      ].filter((key) => !article.draft[key]);
      const shutHere = sourceHosts(facts).filter((host) => !rules.get(host).open);
      const faults = [
        ...missing.map((key) => `its ${key} is missing`),
        ...shutHere.map((host) => `${host} may not be opened`),
      ];
      if (faults.length) drop(article, 'real article', faults);
      else tell('real article', true, `${article.id}, whole, ${article.draft.licence}`);
      continue;
    }
    const faults = factsFaults(facts, (host) => rules.get(host)?.open === true);
    if (faults.length) {
      drop(article, 'facts', faults);
      continue;
    }
    const pages = existsSync(at('pages'))
      ? readdirSync(at('pages')).map((name) => readFileSync(join(at('pages'), name), 'utf8'))
      : [];
    const write = (extra = {}) => {
      if (!options.writer) throw new Error(`${article.id}: no draft.json, and no --writer to ask`);
      // what was found in an earlier text says nothing about the new one
      if (existsSync(at('review.json')))
        renameSync(at('review.json'), at(`review.${Date.now()}.old.json`));
      writeJson(
        at('draft.json'),
        askModel(options.writer, writePrompt({ article, facts, ...extra })),
      );
    };
    const check = () => {
      if (!options.checker)
        throw new Error(`${article.id}: no review.json, and no --checker to ask`);
      const draft = readJson(at('draft.json'));
      writeJson(at('review.json'), {
        ...askModel(options.checker, checkPrompt({ facts, draft })),
        of: digestOf(draft),
      });
    };
    if (!existsSync(at('draft.json'))) write();
    let wrong = draftFaults(readJson(at('draft.json')), facts, pages);
    if (wrong.length && options.writer) {
      write({ faults: wrong, draft: readJson(at('draft.json')) });
      wrong = draftFaults(readJson(at('draft.json')), facts, pages);
    }
    if (wrong.length) {
      drop(article, 'text', wrong);
      continue;
    }
    if (!existsSync(at('review.json'))) check();
    let open = reviewFaults(readJson(at('review.json')), readJson(at('draft.json')));
    if (open.length && options.writer && options.checker) {
      write({ faults: open, draft: readJson(at('draft.json')) });
      wrong = draftFaults(readJson(at('draft.json')), facts, pages);
      if (!wrong.length) check();
      open = wrong.length
        ? wrong
        : reviewFaults(readJson(at('review.json')), readJson(at('draft.json')));
    }
    if (open.length) {
      drop(article, 'check', open);
      continue;
    }
    article.draft = readJson(at('draft.json'));
    tell(
      'text',
      true,
      `${article.id}, written by ${article.draft.by}, checked by ${readJson(at('review.json')).by}`,
    );
  }
  if (!articles.length) throw new Error('no article is left for this day');

  // 6 · words and readings, with the app's own cutter and checks
  const own = readJson(join(work, 'readings.json'), {});
  const texts = articles.flatMap(({ draft, facts, ...article }) => {
    if (article.kind === 'real')
      return [
        {
          row: realRow(article, draft, plan.day),
          text: draft.text,
          lines: draft.lines,
          english: draft.english,
        },
      ];
    return [false, true].map((easy) => ({
      row: ownRow(article, draft, facts, plan.day, easy),
      ...readLines(easy ? draft.easyLines : draft.lines),
    }));
  });
  const out = join(work, 'out');
  mkdirSync(out, { recursive: true });
  writeJson(join(work, 'texts.json'), {
    readings: own.entries,
    segments: own.segments,
    articles: texts,
  });
  const cut = options.cut || pythonCut(options.python);
  let rows;
  try {
    rows = cut(join(work, 'texts.json'), out);
  } catch (error) {
    stop('readings', [error.message]);
  }
  const bodies = rows.map((row) => readJson(join(out, row.file)));
  const { words = [], ways = [], settled = [] } = readJson(join(work, 'words.json'), {});
  // the page keeps the words of all its days in one list
  const others = (await readDays(options.days)).days.filter(({ sheet }) => sheet.day !== plan.day);
  const taken = new Map(others.flatMap(({ sheet }) => sheet.words.map(([id, word]) => [id, word])));
  const wrong = [
    ...words
      .filter(([id, word]) => taken.has(id) && taken.get(id) !== word)
      .map(([id, word]) => `${word}: the number ${id} is ${taken.get(id)} on another day`),
    ...readingFaults(bodies, settled),
    ...wordFaults(bodies, { own: words, ways }),
  ];
  if (wrong.length) stop('readings and words', wrong);
  const ease = (row) => row.grading.signals.jreadability.score;
  for (const row of rows.filter((one) => one.adaptation))
    if (ease(row) <= ease(rows.find((one) => one.id === row.adaptation.basedOn)))
      stop('level', [`${row.id} is no easier than its original`]);
  tell('readings and words', true, `${rows.length} texts, every word opens`);

  // 8 · the voices. A day waits for its recordings; only what the voice's maker refuses stays silent
  const dir = join(work, 'voices');
  mkdirSync(dir, { recursive: true });
  const quietAt = join(work, 'quiet.json');
  const voice = await recordLines(bodies, {
    dir,
    falKey: options.falKey,
    most: options.most,
    quiet: readJson(quietAt, []),
    synthesize: options.synthesize,
  });
  writeJson(quietAt, voice.quiet);
  if (voice.missing.length)
    stop('voices', [
      `${voice.missing.length} of ${voice.lines.length} lines have no recording; about ${voice.dollars.toFixed(3)} dollars, allowed ${options.most || 0}`,
    ]);
  const silent = voice.lines.filter((line) => voice.quiet.includes(line.say));
  // by the article: a line that stands in two of them is silent in both
  const hushed = new Map();
  for (const body of bodies)
    hushed.set(
      body.id,
      (await spokenLines([body]))
        .map(({ say: line }) => line)
        .filter((l) => voice.quiet.includes(l)),
    );
  tell(
    'voices',
    true,
    `${voice.lines.length - silent.length} lines, ${silent.length} silent, ${voice.spent.toFixed(3)} dollars now`,
  );

  // 9 · pictures, where there are any; without one the article stands with its character, as the shelf does
  const files = {};
  const drawn = readJson(join(work, 'pictures', 'pictures.json'), []);
  const sheet = rows.map((row) => {
    files[row.file] = join(out, row.file);
    files[`en/${row.file}`] = join(out, 'en', row.file);
    const id = row.adaptation?.basedOn || row.id;
    const { facts, draft } = articles.find((one) => one.id === id);
    const pictures = drawn
      .filter((one) => one.id === id)
      .map(({ kind, file, alt, w, h }) => {
        files[`pictures/${file}`] = join(work, 'pictures', file);
        return { kind, src: `pictures/${file}`, alt, w, h };
      });
    const [first] = pictures;
    return {
      ...row,
      // the level a text was written for is the one level it shows, on its chip and on the switch to its other version
      ...(row.authorLevel
        ? { readingFacets: { ...row.readingFacets, jlpt: row.authorLevel } }
        : {}),
      ...(first ? { picture: { src: first.src, alt: first.alt, w: first.w, h: first.h } } : {}),
      day: {
        ...(draft.note ? { note: draft.note } : {}),
        ...(draft.englishBy ? { englishBy: draft.englishBy } : {}),
        sources: facts.sources.map((one) => [one.title, one.who, one.url]),
        pictures,
        silent: hushed.get(row.id),
      },
    };
  });
  for (const line of voice.lines)
    if (!voice.quiet.includes(line.say))
      files[`voices/${line.key}.mp3`] = join(dir, `${line.key}.mp3`);
  tell(
    'pictures',
    true,
    `${drawn.length} for ${new Set(drawn.map((one) => one.id)).size} articles`,
  );

  // 10 · onto the shelf, if the page's own rule would take it
  if (
    !wholeDays({
      schemaVersion: 1,
      kind: DAY_KIND,
      days: [{ day: plan.day, articles: sheet, words, ways }],
    }).length
  )
    stop('shelf', ['the page would leave this day out: a row or a word of it is not whole']);
  await publishDay({
    to: options.days,
    day: plan.day,
    articles: sheet,
    words,
    ways,
    files,
    again: options.again,
  });
  tell('shelf', true, `${plan.day} with ${sheet.length} texts`);
  const result = { day: plan.day, dropped, steps, dollars: voice.dollars, spent: voice.spent };
  writeJson(join(work, 'run.json'), result);
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [work, ...rest] = process.argv.slice(2);
  const options = {
    most: 0,
    falKey: process.env.FAL_KEY?.trim() || null,
    python: process.env.BUNKI_PYTHON,
  };
  const usage =
    'Usage: day.mjs <work folder> --days <folder> [--writer "…"] [--checker "…"] [--most <dollars>] [--python <python3>] [--again]';
  try {
    for (let i = 0; i < rest.length; i++) {
      const name = rest[i].replace(/^--/u, '');
      if (name === 'again') options.again = true;
      else if (['days', 'writer', 'checker', 'most', 'python'].includes(name) && rest[i + 1])
        options[name] = rest[++i];
      else throw new Error(usage);
    }
    options.most = Number(options.most);
    if (!work || !options.days || !(options.most >= 0)) throw new Error(usage);
    options.days = resolve(options.days);
    await makeDay(resolve(work), options, (line) => console.log(line));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
