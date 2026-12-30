/* global document, process, window */
// Row L02: the list of the twelve levels counts what the Wall's tiers hold already, and says nothing about a level.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const { test } = await import('vitest');
  test('the list of the levels in isolation', () => {
    execFileSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
      encoding: 'utf8',
    });
  });
} else {
  const { test } = await import('node:test');
  // the Wall itself on its invented page, without a browser
  await import('./poster-visit.test.mjs');
  const { KANKEN_LEVELS, buildPosterData } =
    await import('../prototypes/corridor/poster/poster-data.mjs');

  // Invented kanji and an invented answer about each: no learner's record.
  const DAY = 24 * 3600e3;
  const card = (days, until) => ({
    reps: 3,
    stability: days,
    scheduled_days: days,
    due: new Date(Date.now() + until * DAY).toISOString(),
  });
  const STANDS = {
    strong: { kept: true, started: true, servableDue: false, srs: card(60, 60) },
    growing: { kept: true, started: true, servableDue: false, srs: card(8, 8) },
    learning: { kept: true, started: true, servableDue: false, srs: card(1, 1) },
    due: { kept: true, started: true, servableDue: true, srs: card(60, -1) },
    // in Review and never answered, and resting: both stand among those that are being learned
    fresh: { kept: true, started: true, servableDue: false, srs: null },
    resting: { kept: true, started: true, servableDue: true, suspended: true, srs: card(60, -1) },
    // saved but not started, and never met: in no count but the total
    saved: { kept: true, started: false, srs: null },
    none: { kept: false, started: false, srs: null },
  };
  const COUNTED = { fresh: 'learning', resting: 'learning', saved: null, none: null };
  const kinds = Object.keys(STANDS);
  const kanji = [...'一七三上下中九二五人休先入八六円出力十千口右名四土夕大天女子字学小山'];
  const standing = new Map(
    kanji.map((ch, at) => [
      ch,
      { level: KANKEN_LEVELS[at % 5].id, kind: at % 5 === 4 ? 'strong' : kinds[at % kinds.length] },
    ]),
  );
  const data = buildPosterData({
    getAllKanji: () =>
      Object.fromEntries(
        kanji.map((c) => [
          c,
          { c, m: 'ink', rad: 1, st: 3, kr: 1, on: ['イチ'], parts: [], kk: standing.get(c).level },
        ]),
      ),
    getKanjiStanding: (ch) => STANDS[standing.get(ch).kind],
  });

  test('every number is a tally of what the app answers about each kanji', () => {
    data.syncSrs();
    const rows = data.levelCounts();
    assert.deepEqual(
      rows.map(({ id }) => id),
      ['10級', '9級', '8級', '7級', '6級', '5級', '4級', '3級', '準2級', '2級', '準1級', '1級'],
    );
    let met = 0;
    for (const { id, counts } of rows) {
      const truth = { total: 0, review: 0, due: 0, learning: 0, growing: 0, strong: 0 };
      for (const { level, kind } of standing.values()) {
        if (level !== id) continue;
        truth.total += 1;
        const tier = kind in COUNTED ? COUNTED[kind] : kind;
        if (!tier) continue;
        truth.review += 1;
        truth[tier] += 1;
      }
      assert.deepEqual(counts, truth, id);
      assert.equal(counts.due + counts.learning + counts.growing + counts.strong, counts.review);
      met += counts.review;
    }
    assert.ok(met > 10);
  });

  const root = document.body.children[0];
  const wall = window.__BUNKI_POSTER__;
  const list = () => root.querySelector('[data-el="levels"]');
  const open = () => root.querySelector('[data-act="open-levels"]').click();

  test('the list opens and closes by its button, and a press on a level shows that level alone', () => {
    wall.close();
    wall.open();
    wall.state.filterMode = 'highlight';
    open();
    assert.equal(list().classList.contains('is-hidden'), false);
    const rows = list().querySelectorAll('[data-level]');
    assert.equal(rows.length, 12);
    open();
    assert.equal(list().classList.contains('is-hidden'), true);
    open();
    list().querySelectorAll('[data-level]')[1].click();
    assert.equal(list().classList.contains('is-hidden'), true);
    assert.equal(wall.state.filterMode, 'isolate');
    assert.deepEqual(wall.state.filters, [
      { type: 'kanken', value: '9級', label: 'Kanken 9 (9級)' },
    ]);
    wall.clearFilters();
  });

  test('all levels are drawn alike, in both languages, without a bar, a percent or a verdict', () => {
    try {
      for (const lang of ['en', 'ja']) {
        document.body.classList.toggle('ui-bi', lang === 'en');
        open();
        const makes = new Set();
        for (const row of list().querySelectorAll('[data-level]')) {
          const words = row.innerHTML
            .replace(row.dataset.level, '')
            .replace(/>[\d,]+</gu, '><')
            .replace(/\s+/gu, ' ');
          makes.add(`${row.className} ${words}`);
          assert.doesNotMatch(words, /%|style=|fill|done|complete|passed|master|達成|合格|完了/iu);
        }
        assert.equal(makes.size, 1, lang);
        open();
      }
    } finally {
      document.body.classList.add('ui-bi');
      wall.close();
    }
  });
}
