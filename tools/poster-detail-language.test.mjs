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
  const speak = (lang) => {
    document.body.classList.toggle('ui-bi', lang === 'en');
    wall.setColorBy(wall.state.colorBy);
  };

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

  test('the words around the sheet follow the app’s language, and the English comes back letter for letter', () => {
    const places = [
      ['[data-el="search"]', 'aria-label'],
      ['[data-el="search"]', 'placeholder'],
      ['[data-el="btn-smode"]', 'title'],
      ['[data-el="btn-filter"]', 'title'],
      ['[data-el="btn-games"]', 'title'],
      ['[data-el="btn-fs"]', 'aria-label'],
      ['[data-sheet="wall"]', 'text'],
      ['[data-sheet="grouped"]', 'text'],
      ['[data-sheet="scale"]', 'text'],
      ['[data-sheet="scale"]', 'title'],
      ['[data-el="lbl-order"]', 'text'],
      ['[data-el="lbl-color"]', 'text'],
      ['[data-el="count"]', 'text'],
      ['[data-el="detail"]', 'aria-label'],
      ['[data-act="open-page"]', 'text'],
      ['[data-act="open-in-sky"]', 'text'],
    ];
    const read = () =>
      places.map(([where, what]) => {
        const node = root.querySelector(where);
        assert.ok(node, where);
        return what === 'text'
          ? node.textContent
          : what === 'title' || what === 'placeholder'
            ? node[what] || node.getAttribute(what)
            : node.getAttribute(what);
      });
    wall.close();
    speak('en');
    wall.open();
    const english = read();
    assert.equal(english[5], 'Fullscreen Wall');
    assert.equal(english[13], 'Kanji specimen inspector');
    wall.close();
    document.body.classList.remove('ui-bi');
    wall.open();
    try {
      for (const [at, text] of read().entries()) {
        assert.ok(text, places[at].join(' '));
        assert.ok(!isEnglish(text), `${places[at].join(' ')}: ${text}`);
      }
    } finally {
      wall.close();
      document.body.classList.add('ui-bi');
      wall.open();
    }
    assert.deepEqual(read(), english);
  });

  test('the way out to the sky says へ戻る as large as kanji that can be pressed have to be', () => {
    const out = () => root.querySelector('[data-el="out-name"]');
    const large = () => out().classList.contains('kp-back-k'); // 18 px in the head, like the mark beside it
    wall.close();
    wall.open();
    assert.deepEqual([out().textContent, large()], ['Sky', false]);
    wall.close();
    document.body.classList.remove('ui-bi');
    wall.open();
    try {
      assert.deepEqual([out().textContent, large()], ['へ戻る', true]);
    } finally {
      wall.close();
      document.body.classList.add('ui-bi');
      wall.open();
    }
  });

  test('a filter is shown in Japanese and keeps the English name that a practice mark is kept under', () => {
    try {
      speak('ja');
      wall.setFilter({ type: 'kanken', value: '10級', label: 'Kanken 10 (10級)' });
      assert.equal(root.querySelector('.kp-chip').children[0].textContent, '漢検10級');
      assert.deepEqual(
        wall.state.filters.map(({ label }) => label),
        ['Kanken 10 (10級)'],
      );
      speak('en');
      assert.equal(root.querySelector('.kp-chip').children[0].textContent, 'Kanken 10 (10級)');
    } finally {
      document.body.classList.add('ui-bi');
      wall.clearFilters();
    }
    const name = wall.data.filterNameJa;
    for (const [filter, ja] of [
      [{ type: 'grade', value: 'g3' }, '小学3年'],
      [{ type: 'jlpt', value: 'N2' }, 'JLPT N2（推定）'],
      [{ type: 'strokes', value: '7' }, '7画'],
      [{ type: 'strokes', value: '3-5' }, '3〜5画'],
      [{ type: 'strokes', value: '<4' }, '4画未満'],
      [{ type: 'strokes', value: '>20' }, '20画超'],
      [{ type: 'strokes', value: 's5' }, '17画以上'],
      [{ type: 'freq', value: 300 }, '出現頻度 上位300字'],
      [{ type: 'srs', value: 'frontier' }, '次のおすすめ'],
      [{ type: 'part', value: '青' }, '「青」を含む漢字'],
      [{ type: 'text', value: 'みず', label: '"みず"' }, '「みず」'],
      [
        { type: 'skip', value: '1-5-5', label: 'SKIP 1-5-5 (⿰ Left–Right)' },
        'SKIP 1-5-5（⿰ 左右）',
      ],
      [{ type: 'skip', value: '3', label: 'SKIP 3 (⿴)' }, 'SKIP 3（⿴ 囲み）'],
    ])
      assert.equal(name(filter), ja);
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

  test('the two doors to the room that shows the strokes are named for what it shows, in both languages', () => {
    try {
      for (const [lang, name] of [
        ['en', 'See the stroke order'],
        ['ja', '筆順を見る'],
      ]) {
        document.body.classList.toggle('ui-bi', lang === 'en');
        wall.showDetail('文');
        const door = act('open-brush');
        assert.equal(door.getAttribute('aria-label'), name);
        assert.equal(door.title, name);
      }
    } finally {
      document.body.classList.add('ui-bi');
    }
  });

  test('a group with nothing in it says in Japanese what would stand there', () => {
    const says = (value) => {
      wall.setFilter({ type: 'srs', value, label: value });
      return el('empty-sub').textContent;
    };
    try {
      document.body.classList.remove('ui-bi');
      assert.match(says('wordSeen'), /^学んだことばに出てくる漢字が/u);
      assert.match(says('practiced'), /^練習した漢字が/u);
      assert.match(says('due'), /^漢字を開いて復習に入れると/u);
    } finally {
      document.body.classList.add('ui-bi');
      wall.clearFilters();
    }
  });
}
