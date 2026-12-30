/** V02 · row-starts-the-existing-sitting. The row "Kanji - N waiting" starts the kanji-only sitting that Learn has
 * today: the same cards, and an answer there counts as the same answer.
 *
 * What a change must give this check: the row of V01. The sitting is known by its clock, `#focus-clock`.
 * How it could be true for nothing, and what stands against that: the row could start a sitting of its own that looks the
 * same. So one invented learner goes in by Learn and the same learner goes in by the row; both answer the same number of
 * cards, and the cards and what the study record then holds of them have to be the same. The row says how many kanji
 * wait: those come first, and one that the learner let rest does not come. The scheduler's one door is kept
 * by counting: no file more than today may take in srs-days.mjs or ts-fsrs.mjs, and none may compare a due date itself. */
/* global document */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { answerCards, comes, openReviewHome, startKanjiSitting, waitingKanjiRows } from './lib.mjs';
import { learner } from './learner.mjs';

/** The files that may take in the scheduler, as tools/srs-one-engine.test.mjs pins them. */
const DOORS = {
  'srs-days.mjs': [
    'corridor.js',
    'decks/context-dense/engine.js',
    'decks/personal/engine.mjs',
    'decks/personal/mount.mjs',
    'decks/player/engine.js',
  ],
  'ts-fsrs.mjs': [
    'corridor.js',
    'decks/context-dense/mount.js',
    'decks/personal/mount.mjs',
    'decks/player/mount.js',
  ],
};
const APART = ['vendor', 'data', 'tools', 'contracts', 'node_modules'];

/** What a second engine or a second rule for "due" would look like in the app's own files. */
function secondEngines(corridor) {
  const found = [];
  let compared = 0;
  const look = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const rel = relative(corridor, path);
      if (APART.includes(rel)) continue;
      if (statSync(path).isDirectory()) {
        look(path);
        continue;
      }
      if (!/\.m?js$/u.test(name) || /\.test\.|(?:^|\/)verify-/u.test(rel)) continue;
      const text = readFileSync(path, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//gu, '')
        .replace(/(^|\s)\/\/[^\n]*/gu, '$1');
      for (const [module, allowed] of Object.entries(DOORS))
        if (
          new RegExp(`(?:from|import\\()\\s*['"][^'"]*${module.replace('.', '\\.')}['"]`, 'u').test(
            text,
          ) &&
          !allowed.includes(rel)
        )
          found.push(`${rel} takes in ${module}`);
      compared += (
        text.match(
          /(?:new Date|Date\.parse)\([\w.?[\]]+\.due\)(?:\.getTime\(\))?\s*<=?\s*(?:now|Date)/gu,
        ) || []
      ).length;
    }
  };
  look(corridor);
  // the one rule itself, in corridor.js, for the moment before the scheduler has loaded
  if (compared > 1) found.push(`${compared - 1} more place(s) compare a due date with the clock`);
  return found;
}

const SAVED = '日月火水木金土';
/** The kanji the row counts: those whose day has come and the new one. They come before any other. */
const WAITING = '日月火金';
const RESTING = '山';

/** A row of the review log without the days since the last answer: they are kept to a thousandth, a minute and a half. */
const timeless = (row) => row.filter((_, i) => i !== 4);

export const check = {
  id: 'V02',
  needs: 'browser',
  async run(t) {
    const record = learner({
      ...{ due: '日月火', later: '水木', fresh: '金', saved: '土', resting: RESTING },
      dueWords: ['学校', '先生'],
    });
    const { readAppRecord } = await t.load('prototypes/corridor/tools/record-test-support.mjs');

    const byRow = await t.open({ go: '?room=dojo', record });
    await openReviewHome(byRow.page);
    const row = waitingKanjiRows(byRow.page).first();
    if (!(await row.count()))
      return { ok: false, saw: 'the Review home has no row for waiting kanji that could start it' };
    await row.tap();
    if (
      !(await comes(
        byRow.page,
        () => document.querySelector('#focus-clock') && document.querySelector('#reveal'),
        null,
        10_000,
      ))
    )
      return { ok: false, saw: 'the row for waiting kanji does not start the timed kanji sitting' };
    await t.shot(byRow.page);
    const byLearn = await t.open({ go: '?room=dojo', record });
    await startKanjiSitting(byLearn.page);

    const n = [...SAVED].length;
    const cards = async ({ page }) => {
      const fronts = await answerCards(page, n);
      if (fronts.length < n) throw new Error(`the sitting ended after ${fronts.length} cards`);
      const { srs = {}, revlog = [], obslog = [] } = await readAppRecord(page);
      // everything but the clock times, which differ by the seconds between the two sittings
      const kept = Object.entries(srs)
        .filter(([key]) => key.startsWith('kanji:'))
        .map(([key, card]) => [key, card.state, card.reps, card.lapses, card.scheduled_days]);
      const rows = (log) =>
        log
          .filter((one) => one.some((part) => String(part).startsWith('kanji:')))
          .map((one) => one.filter((part) => typeof part === 'string' || part < 1e6).join(' '))
          .sort();
      return {
        fronts,
        kept: JSON.stringify([kept.sort(), rows(revlog.map(timeless)), rows(obslog)]),
        revlog,
      };
    };
    const here = await cards(byRow);
    // one card more than are saved and awake: a resting kanji may not be the one that fills the sitting up
    const all = [...here.fronts, ...(await answerCards(byRow.page, 1))];
    const early = all.slice(0, WAITING.length);
    if (all.includes(RESTING))
      return { ok: false, saw: `the row's sitting serves ${RESTING}, which the learner let rest` };
    if ([...early].sort().join('') !== [...WAITING].sort().join(''))
      return {
        ok: false,
        saw: `${WAITING} wait, and the row's sitting begins with ${early.join('')}`,
      };
    const there = await cards(byLearn);
    const set = (list) => [...new Set(list)].sort().join('');
    if (!there.revlog.length) throw new Error('the existing sitting left no answer in the record');
    if (set(here.fronts) !== set(there.fronts))
      return {
        ok: false,
        saw: `the row's sitting shows ${here.fronts.join('')}, the one in Learn ${there.fronts.join('')}`,
      };
    if (here.kept !== there.kept)
      return { ok: false, saw: 'the same answers leave another record behind than in Learn' };
    const second = secondEngines(t.file('prototypes/corridor'));
    if (second.length) return { ok: false, saw: second.join('; ') };
    return {
      ok: true,
      saw: `the row starts the sitting of Learn: the same ${n} kanji, the same ${there.revlog.length} graded answers in the record, one scheduler`,
    };
  },
};
