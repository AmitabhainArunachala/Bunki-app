/* global URL, document, process, window */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const { test } = await import('vitest');
  test('Atlas details and controls in isolation', () => {
    execFileSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
      encoding: 'utf8',
    });
  });
} else {
  const { test } = await import('node:test');
  // Reuse the isolated synthetic host and its real mounted Wall, including the six round-trip tests.
  await import('./poster-visit.test.mjs');
  const { KANKEN_LEVELS, RADICAL_REALMS, buildPosterData } =
    await import('../prototypes/corridor/poster/poster-data.mjs');
  const root = document.body.children[0],
    wall = window.__BUNKI_POSTER__;
  const el = (k) => root.querySelector('[data-el="' + k + '"]'),
    act = (k) => root.querySelector('[data-act="' + k + '"]');
  const app = readFileSync(
    new URL('../prototypes/corridor/poster/poster-app.mjs', import.meta.url),
    'utf8',
  );
  const css = readFileSync(
    new URL('../prototypes/corridor/poster/poster.css', import.meta.url),
    'utf8',
  );
  const start = () => {
    wall.close();
    window.__SKY__ = { openKanji: () => false, openWord: () => false };
    wall.open();
    act('toggle-fullscreen').click();
    wall.setColorBy('mono');
  };
  test('one search input remains with fullscreen controls and the phone has usable space', () => {
    start();
    assert.equal(root.querySelectorAll('[data-el="search"]').length, 1);
    const head = app.split('<header class="kp-head">')[1].split('</header>')[0];
    assert.equal(/data-el="fs-pill"/.test(head), true);
    assert.equal(/aria-label=/.test(head), true);
    assert.equal(
      /\[data-fullscreen=['"]1['"]\]\s+\.kp-head\s*\{[^}]*display:\s*none/.test(css),
      false,
    );
    assert.equal(/safe-area-inset-top/.test(css), true);
    assert.equal(
      /\[data-elevated=['"]1['"]\][^{]*\.kp-detail\b[^{}]*\{[^}]*display:\s*none/.test(css),
      true,
    );
    assert.equal(/\.kp-wf-card\b[^{}]*\{[^}]*max-height:/.test(css), true);
    assert.equal(/\.kp-cousin-btn\b[^{}]*\{[^}]*min-height:\s*44px/.test(css), true);
  });

  test('Funky Remix explains the live eight hues, including speech and heart for 文', () => {
    start();
    act('quick-funky').click();
    const key = el('remix-key');
    assert.ok(key);
    assert.equal(key.localName, 'details');
    assert.ok(key.querySelector('summary'));
    assert.ok(!key.classList.contains('is-hidden'));
    assert.match(key.textContent, /radical/i);
    assert.match(key.textContent, /rank/i);
    assert.match(key.textContent, /review/i);
    assert.equal(key.querySelectorAll('[data-realm]').length, RADICAL_REALMS.length);
    for (const realm of RADICAL_REALMS) {
      const row = key.querySelector('[data-realm="' + realm.id + '"]');
      assert.ok(row.textContent.includes(realm.name));
      assert.ok(row.textContent.includes(realm.mark));
      assert.equal(row.style['--sw'], wall.data.colorFor({ realm }, 'funky', true));
    }
    key.open = true;
    act('quick-funky').click();
    assert.ok(key.classList.contains('is-hidden'));
    assert.equal(key.open, false);
    document.body.classList.remove('ui-bi');
    wall.setColorBy('funky');
    assert.match(key.textContent, /部首/);
    document.body.classList.add('ui-bi');
  });

  test('focus-specific readings are visible and do not make bridges into an implied family', () => {
    start();
    const records = {
      戠: { on: ['ショク', 'シキ'], parts: [] },
      職: { on: ['ショク'], parts: ['耳', '戠'] },
      識: { on: ['シキ'], parts: ['言', '戠'] },
      織: { on: ['ショク', 'シキ'], parts: ['糸', '戠'] },
    };
    const subset = buildPosterData({
      getAllKanji: () =>
        Object.fromEntries(
          Object.entries(records).map(([c, r]) => [c, { c, kr: 5, m: 'ink', st: 9, ...r }]),
        ),
    });
    subset.syncSrs();
    for (const [c, it] of subset.byChar) wall.data.byChar.set(c, it);
    wall.data.phoneticSeriesMap.set('戠', subset.phoneticSeriesMap.get('戠'));
    wall.showDetail('職');
    assert.match(el('d-cousins').textContent, /織/);
    assert.match(el('d-cousins').textContent, /しょく/);
    assert.doesNotMatch(el('d-cousins').textContent, /識|しき/);
    assert.doesNotMatch(el('d-rels').textContent, /しき/);
    wall.showDetail('織');
    const peers = el('d-cousins')
      .querySelectorAll('button')
      .map((b) => b.textContent);
    assert.ok(peers.some((t) => t.includes('職') && t.includes('しょく') && !t.includes('しき')));
    assert.ok(peers.some((t) => t.includes('識') && t.includes('しき') && !t.includes('しょく')));
    wall.showDetail('文');
    assert.ok(el('sec-cousins').classList.contains('is-hidden'));
    const words = el('d-rels').querySelector('[data-rel-lens="words"]');
    words.click();
    assert.equal(root.dataset.elevated, '1');
    el('elev-bar').querySelector('[data-ev="down"]').click();
    assert.notEqual(root.dataset.elevated, '1');
    assert.equal(
      /data\.phoneticSeriesMap\.get\(|% On.yomi match|Verified Keisei|音符/.test(app),
      false,
    );
  });

  test('an unavailable entry, or a sky visit that already returned, cannot strand the learner', () => {
    start();
    wall.showDetail('文');
    const pose = { x: 42, y: 100, zoom: 1.25 };
    wall.setCamera(pose);
    window.__SKY__.openKanji = (_ch, returned) => {
      returned();
      return true;
    };
    act('open-in-sky').click();
    assert.ok(wall.isOpen());
    assert.deepEqual(wall.getCamera(), pose);
    const input = el('search');
    input.value = '沸騰';
    input.fire('input');
    input.fire('keydown', { key: 'Enter' });
    const page = act('open-word-page');
    if (page && !page.disabled) page.click();
    assert.ok(wall.isOpen());
    assert.equal(wall.state.wordFocus?.word, '沸騰');
  });

  // Row L02: the list of the twelve levels counts what the Wall's tiers hold already, and says nothing about a level.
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
    // the day of these has come: each keeps the step it had, and is counted as due beside it
    due: { kept: true, started: true, servableDue: true, srs: card(60, -1) },
    dueGrowing: { kept: true, started: true, servableDue: true, srs: card(8, -1) },
    dueLearning: { kept: true, started: true, servableDue: true, srs: card(1, -1) },
    // in Review and never answered: it is being learned. At rest: it keeps the step it has reached, and is never due
    fresh: { kept: true, started: true, servableDue: false, srs: null },
    resting: { kept: true, started: true, servableDue: true, suspended: true, srs: card(60, -1) },
    // saved but not started, and never met: in no count but the total
    saved: { kept: true, started: false, srs: null },
    none: { kept: false, started: false, srs: null },
  };
  const COUNTED = {
    due: 'strong',
    dueGrowing: 'growing',
    dueLearning: 'learning',
    fresh: 'learning',
    resting: 'strong',
    saved: null,
    none: null,
  };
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
        if (kind.startsWith('due')) truth.due += 1;
      }
      assert.deepEqual(counts, truth, id);
      assert.equal(counts.learning + counts.growing + counts.strong, counts.review);
      met += counts.review;
    }
    assert.ok(met > 10);
  });

  test('when days pass without an answer, only the number of those that are due changes', () => {
    // the app's own answer, given on a later day: a kanji can be served once its day has come
    let today = Date.now();
    const later = buildPosterData({
      getAllKanji: () =>
        Object.fromEntries(
          kanji.map((c) => [
            c,
            { c, m: 'ink', rad: 1, st: 3, kr: 1, on: ['イチ'], parts: [], kk: '9級' },
          ]),
        ),
      getKanjiStanding: (ch) => {
        const one = STANDS[standing.get(ch).kind];
        const due = one.started && !one.suspended && Date.parse(one.srs?.due) <= today;
        return { ...one, servableDue: due };
      },
    });
    const counted = () => {
      later.syncSrs();
      return later.levelCounts().find(({ id }) => id === '9級').counts;
    };
    const { due, ...steps } = counted();
    today += 90 * DAY;
    const { due: dueLater, ...stepsLater } = counted();
    assert.deepEqual(stepsLater, steps);
    assert.ok(steps.strong > 0 && steps.growing > 0);
    assert.ok(dueLater > due, `${dueLater} after ${due}`);
  });

  const list = () => el('levels');
  const open = () => act('open-levels').click();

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
