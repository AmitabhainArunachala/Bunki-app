/**
 * One made-up card answered the same way on every Bunki surface, in the time zone this process runs in, printed as JSON for
 * tools/srs-one-engine.test.mjs. Each surface is the product's own code: the saved-word review's scheduler and due rule are
 * lifted from corridor.js, the deck player, the context deck and your own texts are their own engines. No learner record.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import process from 'node:process';
import ts from 'typescript';
import * as player from '../../prototypes/corridor/decks/player/engine.js';
import * as context from '../../prototypes/corridor/decks/context-dense/engine.js';
import { createEngine } from '../../prototypes/corridor/decks/personal/engine.mjs';
import { fixture } from '../../prototypes/corridor/tools/personal-fixture.mjs';
import * as srsCore from '../../prototypes/corridor/modules/srs-days.mjs';
import * as fsrsApi from '../../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';

const read = (path) =>
  readFileSync(new globalThis.URL(`../../prototypes/corridor/${path}`, import.meta.url), 'utf8');
const pin = JSON.parse(read('data/fsrs-pin.json'));

/** the named definitions of corridor.js and whatever they lean on, run against a made-up record */
function liftReview(wanted, record) {
  const source = ts.createSourceFile(
    'corridor.js',
    read('corridor.js'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const names = new Set(wanted);
  for (;;) {
    const program = source.statements
      .filter((statement) =>
        (ts.isFunctionDeclaration(statement)
          ? [statement.name?.text]
          : ts.isVariableStatement(statement)
            ? statement.declarationList.declarations.map((d) => d.name.getText(source))
            : []
        ).some((name) => names.has(name)),
      )
      .map((statement) => statement.getText(source))
      .join('\n');
    const box = {
      S: record,
      D: { pin, dict: {} },
      fsrsApi,
      srsCore,
      studyDayKey: srsCore.dayOf,
      scheduler: null,
      srsParams: null,
      srsCustom: null,
      Date,
    };
    try {
      vm.runInNewContext(`${program}\n;globalThis.lifted = { ${wanted.join(', ')} };`, box);
      box.lifted.buildSrsScheduler(pin);
      box.lifted.todayQueue(new Date());
      return { box, scheduler: box.scheduler, ...box.lifted };
    } catch (error) {
      const missing = /(\w+) is not defined/u.exec(error.message)?.[1];
      if (!missing || names.has(missing)) throw error;
      names.add(missing);
    }
  }
}

const record = {
  taken: [{ t: 'word', id: '検証', label: '検証', ts: 1, started: 1 }],
  srs: {},
  suspended: {},
  stats: {},
  srsPrefs: {},
  revlog: [],
};
const review = liftReview(
  ['buildSrsScheduler', 'srsSchedulerInstant', 'srsDueNow', 'todayQueue'],
  record,
);
const personal = createEngine(await fixture(), fsrsApi, pin);
const deck = {
  id: 'made-up',
  groups: [{ id: 'g' }],
  words: [{ id: 'w', group: 'g', cards: [{ id: 'c', lv: 1 }] }],
};
const contextDeck = { id: 'made-up', cards: [{ id: 'c' }], newPerDay: 5 };

/** the seven answers, each at an hour the day count used to get wrong: around 09:00, late evening, past midnight, 04:00 */
const RATINGS = [3, 3, 3, 1, 3, 2, 4, 3];
const CLOCK = [
  [8, 52],
  [9, 3],
  [4, 0],
  [23, 50],
  [0, 1],
  [27, 58],
  [9, 0],
  [8, 59],
];
const schedulers = {
  deck: player.createScheduler(fsrsApi, pin),
  context: context.createScheduler(fsrsApi, pin),
};
let deckState = player.emptyState('made-up');
let contextState = context.emptyState('made-up');
let ledger = personal.fresh('made-up');
ledger.settings.newLimit = 60;
const own = personal.queue(ledger, Date.parse('2027-01-12T08:52:00+09:00')).next.id;
let card = null;
const rows = [];
const gates = [];
const at = (day, [hour, minute]) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 30);
let now = at(new Date(2027, 0, 12), CLOCK[0]);
RATINGS.forEach((rating, i) => {
  if (i > 0) {
    const due = new Date(card.due);
    if (card.state === 2) {
      // a known card: open on every surface from the first minute of its study day, and on none a minute earlier
      const [year, month, date] = srsCore.dayOf(due).split('-').map(Number);
      const opens = new Date(year, month - 1, date, 4, 0, 0).getTime();
      const asks = [opens - 60_000, opens].map((ms) => {
        const when = new Date(ms);
        record.srs['word:検証'] = card;
        return [
          review.srsDueNow(card, when),
          review.todayQueue(when).order.length === 1,
          player.buildQueue(deck, deckState, when, 5).due.length === 1,
          context.studyQueue(contextDeck, contextState, when).due.length === 1,
          personal.queue(ledger, ms).due.length === 1,
        ];
      });
      gates.push(asks);
      now = at(new Date(year, month - 1, date), CLOCK[i]);
      if (now.getTime() < opens) now = new Date(now.getTime() + 86_400_000);
    } else now = new Date(Math.max(due.getTime(), now.getTime() + 60_000));
  }
  const price = review.scheduler.next(
    card
      ? { ...card, due: new Date(card.due), last_review: new Date(card.last_review) }
      : fsrsApi.createEmptyCard(now),
    review.srsSchedulerInstant(card ? { last_review: new Date(card.last_review) } : {}, now),
    rating,
  ).card;
  card = { ...price, due: price.due.toISOString(), last_review: price.last_review.toISOString() };
  deckState = player.grade(fsrsApi, schedulers.deck, deckState, 'c', rating, now);
  contextState = context.grade(fsrsApi, schedulers.context, contextState, 'c', rating, now);
  ledger = personal.grade(ledger, own, rating, `made-up-${i}`, 0, now.getTime());
  rows.push({
    review: card.due,
    deck: deckState.cards.c.due,
    context: contextState.cards.c.due,
    personal: personal.derive(ledger).states.get(own).due.toISOString(),
    days: card.state === 2 ? card.scheduled_days : 0,
  });
});

/** answers your own texts already kept, before the study day: replayed, their dates must not move */
const raw =
  await import('../../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs');
const old = raw.createScheduler(fsrsApi, pin);
let kept = personal.fresh('made-up-earlier');
kept.settings.newLimit = 60;
let before = null;
const moved = [];
let when = Date.parse('2026-11-02T08:52:00+09:00');
[3, 3, 3, 2, 1, 3, 3, 4].forEach((rating, i) => {
  kept = personal.grade(kept, own, rating, `earlier-${i}`, 0, when);
  delete kept.events.at(-1).day;
  before = old.next(before ?? fsrsApi.createEmptyCard(new Date(when)), new Date(when), rating).card;
  const now = personal.derive(kept).states.get(own).due.getTime();
  if (now !== before.due.getTime())
    moved.push([i, new Date(now).toISOString(), before.due.toISOString()]);
  when = Math.max(before.due.getTime(), when + 660_000);
});

process.stdout.write(JSON.stringify({ zone: process.env.TZ, rows, gates, moved }));
