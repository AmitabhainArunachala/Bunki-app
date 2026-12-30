/* global document, process, window */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const { test } = await import('vitest');
  test('Wall control language in isolation', () => {
    execFileSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
      encoding: 'utf8',
    });
  });
} else {
  const { test } = await import('node:test');
  await import('./poster-detail.test.mjs');
  const wall = window.__BUNKI_POSTER__,
    root = document.body.children[0];
  const el = (k) => root.querySelector('[data-el="' + k + '"]');
  const act = (k) => root.querySelector('[data-act="' + k + '"]');
  test('reading labels and stroke-order numbers use their own language, without confusing total strokes', () => {
    wall.close();
    document.body.classList.add('ui-bi');
    wall.open();
    wall.clearFilters();
    const record = wall.data.byChar.get('文'),
      { on, kun } = record;
    try {
      Object.assign(record, { on: ['ぶん', 'もん'], kun: ['ふみ', 'あや'] });
      for (const lang of ['ja', 'en', 'ja']) {
        document.body.classList.toggle('ui-bi', lang === 'en');
        wall.showDetail('文');
        const kinds = el('d-read').querySelectorAll('.kp-read-kind');
        assert.equal(kinds.length, 2);
        for (const k of kinds) assert.equal(k.lang, lang);
        for (const kana of el('d-read').querySelectorAll('.kp-read-kana'))
          assert.equal(kana.lang, 'ja');
        const control = el('btn-snums');
        if (lang === 'ja') {
          assert.match(control.getAttribute('aria-label'), /筆順|書き順/);
          assert.match(control.title, /筆順|書き順/);
          assert.doesNotMatch(control.title, /画数/);
          assert.match(el('btn-spark').textContent, /読み/);
          assert.doesNotMatch(el('d-tags').textContent, /Grade|Kanken/);
        } else {
          assert.match(control.getAttribute('aria-label'), /stroke numbers/i);
          assert.match(el('btn-spark').textContent, /Quick Check/);
        }
      }
    } finally {
      Object.assign(record, { on, kun });
      document.body.classList.add('ui-bi');
    }
  });
  test('the 52px phone button carries exactly one short FUNKY label and an explicit local name', () => {
    const b = act('quick-funky');
    assert.equal(b.querySelector('.kp-funky-short').textContent, 'FUNKY');
    try {
      for (const lang of ['ja', 'en']) {
        document.body.classList.toggle('ui-bi', lang === 'en');
        wall.setColorBy('funky');
        assert.equal(b.getAttribute('aria-pressed'), 'true');
        assert.match(b.getAttribute('aria-label'), lang === 'ja' ? /色|配色/ : /color/i);
        assert.equal(el('remix-key').classList.contains('is-hidden'), false);
        wall.setColorBy('mono');
        assert.equal(b.getAttribute('aria-pressed'), 'false');
      }
    } finally {
      document.body.classList.add('ui-bi');
    }
  });

  // Names and codes that are written so in Japanese as well.
  const NAMES = /\b(?:JLPT|N[1-5]|SKIP|KKLD|BUNKI|Esc|Shift)\b/gu;
  const isEnglish = (text) => /[a-z]{2}/iu.test(String(text).replace(NAMES, ''));
  const tables = await import('../prototypes/corridor/poster/poster-data.mjs');

  test('every row of the Wall’s tables that names something in English names it in Japanese', () => {
    let rows = 0;
    for (const name of [
      'RADICAL_REALMS',
      'SCHOOL_GRADES',
      'KANKEN_LEVELS',
      'JLPT_LEVELS',
      'SKIP_SHAPES',
      'RADICAL_POSITIONS',
      'SRS_TIERS',
      'FREQ_BANDS',
      'STROKE_BANDS',
      'ORDER_MODES',
      'COLOR_MODES',
      'SCALE_METRICS',
    ])
      for (const row of tables[name])
        for (const key of ['name', 'label', 'desc'])
          if (row[key]) {
            rows += 1;
            const ja = row[`${key}Ja`];
            assert.ok(ja, `${name} ${row.id}: ${key}`);
            assert.ok(!isEnglish(ja), `${name} ${row.id}: ${ja}`);
          }
    assert.ok(rows > 90, `${rows}`);
  });

  test('in every order each group on the sheet has a Japanese heading beside its English one', () => {
    const items = wall.data.items.slice(0, 400);
    for (const { id } of tables.ORDER_MODES) {
      const groups = wall.data.groupItems(items, id);
      assert.ok(groups.length, id);
      for (const group of groups) {
        for (const text of [group.titleJa, group.subJa, group.shortMarkJa])
          assert.ok(!isEnglish(text), `${id}: ${text}`);
        assert.ok(group.titleJa, `${id}: ${group.title}`);
      }
    }
  });
}
