/* global URL, document, process, window */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
if (process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT) {
  const { test } = await import('vitest');
  test('Wall reading drawer in isolation', () => {
    execFileSync(process.execPath, ['--test', fileURLToPath(import.meta.url)], {
      encoding: 'utf8',
    });
  });
} else {
  const { test } = await import('node:test');
  await import('./poster-query.test.mjs');
  const wall = window.__BUNKI_POSTER__,
    root = document.body.children[0];
  const el = (k) => root.querySelector('[data-el="' + k + '"]'),
    act = (k) => root.querySelector('[data-act="' + k + '"]');
  const lens = (k) => el('d-rels').querySelector('[data-rel-lens="' + k + '"]');
  const start = () => {
    wall.close();
    window.__SKY__ = { openKanji: () => false, openWord: () => false };
    document.body.classList.add('ui-bi');
    wall.open();
    wall.clearFilters();
    act('close-detail').click();
    act('clear-search').click();
    wall.showDetail('文');
  };
  test('reading types remain separate, including the tails of long lists and literal text', () => {
    start();
    const it = wall.data.byChar.get('文'),
      { on, kun } = it;
    try {
      it.on = ['ぶん', 'もん', 'A', 'B'];
      it.kun = ['ふみ', 'あや', '<ruby>末</ruby>'];
      wall.showDetail('文');
      const rows = el('d-read').querySelectorAll('.kp-read-row');
      assert.equal(rows.length, 2);
      assert.match(rows[0].textContent, /On.*ぶん.*もん.*A.*B/i);
      assert.match(rows[1].textContent, /Kun.*ふみ.*あや.*<ruby>末<\/ruby>/i);
      assert.ok(!el('d-read').querySelector('ruby'));
      it.on = [];
      wall.showDetail('文');
      assert.equal(el('d-read').querySelectorAll('.kp-read-row').length, 1);
      assert.doesNotMatch(el('d-read').textContent, /On/i);
      it.kun = [];
      wall.showDetail('文');
      assert.equal(el('d-read').textContent, '—');
    } finally {
      Object.assign(it, { on, kun });
    }
  });
  test('relationships precede anatomy and folded reference numbers without losing metadata', () => {
    start();
    const it = wall.data.byChar.get('文'),
      { freqRank, skipCode, kkld } = it;
    try {
      Object.assign(it, { freqRank: 190, skipCode: '2-2-2', kkld: 1708 });
      wall.showDetail('文');
      const ref = el('d-reference'),
        sections = el('detail').children;
      assert.ok(ref && ref.localName === 'details' && !ref.open && ref.querySelector('summary'));
      assert.match(ref.querySelector('summary').textContent, /Reference/);
      assert.match(el('d-relwrap').textContent, /Connections/);
      assert.doesNotMatch(el('d-lev').textContent, /Compounding leverage|everyday/i);
      assert.ok(ref.contains(el('d-tags')) && ref.contains(el('d-lev')));
      assert.ok(
        sections.indexOf(el('d-relwrap')) >= 0 &&
          sections.indexOf(el('d-relwrap')) < sections.indexOf(el('d-anat')),
      );
      assert.ok(sections.indexOf(el('d-anat')) < sections.indexOf(ref));
      const s = el('d-tags').textContent;
      for (const term of [/Rank\s*#?190/i, /SKIP 2-2-2/, /KKLD #?1708/, /Kanken/, /Est/i])
        assert.match(s, term);
      assert.doesNotMatch(s, /Freq/);
      assert.match(lens('words').textContent, /Words/);
      assert.equal(lens('words').getAttribute('aria-pressed'), 'false');
      lens('words').click();
      assert.equal(lens('words').getAttribute('aria-pressed'), 'true');
      assert.equal(
        el('elev-bar').querySelector('[data-ev-lens="words"]').getAttribute('aria-pressed'),
        'true',
      );
      el('elev-bar').querySelector('[data-ev="down"]').click();
    } finally {
      Object.assign(it, { freqRank, skipCode, kkld });
    }
  });
  test('changing glyph starts at the top while returning restores the open reference and scroll', () => {
    start();
    const ref = el('d-reference'),
      detail = el('detail');
    assert.ok(ref);
    ref.open = true;
    detail.scrollTop = 137;
    wall.showDetail('文');
    assert.ok(ref.open);
    assert.equal(detail.scrollTop, 137);
    const snap = wall.captureWallSnapshot();
    wall.showDetail('化');
    assert.equal(Boolean(ref.open), false);
    assert.equal(detail.scrollTop, 0);
    wall.restoreWallSnapshot(snap);
    assert.equal(wall.state.selectedChar, '文');
    assert.ok(ref.open);
    assert.equal(detail.scrollTop, 137);
    ref.open = false;
    const folded = wall.captureWallSnapshot();
    ref.open = true;
    wall.restoreWallSnapshot(folded);
    assert.equal(Boolean(ref.open), false);
  });
  test('Japanese reading, controls and relationship labels follow the current language', () => {
    start();
    const it = wall.data.byChar.get('文'),
      prev = it.freqRank;
    it.freqRank = 190;
    document.body.classList.remove('ui-bi');
    try {
      wall.showDetail('文');
      assert.match(el('d-read').textContent, /音.*ぶん/);
      for (const term of ['漢検', '推定', '順位'])
        assert.ok(el('d-tags').textContent.includes(term), term);
      assert.match(el('d-reference').querySelector('summary').textContent, /[一-龠]/);
      assert.match(lens('words').textContent, /熟語|単語|言葉/);
      assert.doesNotMatch(el('d-rels').textContent, /Clean|Words|Parts|Radical|Clear/);
      for (const key of ['replay-strokes', 'toggle-stroke-nums', 'open-brush', 'close-detail'])
        assert.match(act(key).getAttribute('aria-label') || '', /[一-龠ぁ-ん]/);
      lens('words').click();
      assert.doesNotMatch(el('elev-bar').textContent, /Words|Parts|Settle|Click|Radical/);
      el('elev-bar').querySelector('[data-ev="down"]').click();
    } finally {
      it.freqRank = prev;
      document.body.classList.add('ui-bi');
    }
  });
  test('named brush controls and visible FUNKY switch retain the selected character', () => {
    start();
    for (const key of ['replay-strokes', 'toggle-stroke-nums', 'open-brush'])
      assert.match(act(key).getAttribute('aria-label') || '', /[a-z]{3}/i);
    const b = act('quick-funky');
    assert.match(b.textContent, /FUNKY/);
    for (let i = 0; i < 3; i++) {
      assert.equal(b.getAttribute('aria-pressed'), String(wall.state.colorBy === 'funky'));
      b.click();
      assert.equal(wall.state.selectedChar, '文');
    }
  });
  test('stroke-number control follows both playback snapshots and the player fallback, in both languages', () => {
    start();
    const src = readFileSync(
      new URL('../prototypes/corridor/poster/poster-app.mjs', import.meta.url),
      'utf8',
    );
    const from = src.indexOf('const syncStrokeNumBtn ='),
      to = src.indexOf('const strokeBox =', from);
    assert.ok(from > 0 && to > from);
    const state = {},
      button = el('btn-snums');
    const sync = vm.runInNewContext(
      src.slice(from, to) + '\nsyncStrokeNumBtn',
      { document, el, state, strokeBox: { getState: () => ({ showNumbers: true }) } },
      { timeout: 500 },
    );
    for (const flag of [false, true, undefined]) {
      sync(flag == null ? undefined : { showNumbers: flag });
      const on = flag ?? true;
      assert.equal(state.strokeNumbers, on);
      assert.equal(button.getAttribute('aria-pressed'), String(on));
      assert.equal(button.classList.contains('is-active'), on);
      assert.match(button.title || button.getAttribute('title') || '', on ? /hide/i : /show/i);
    }
    document.body.classList.remove('ui-bi');
    try {
      sync({ showNumbers: true });
      assert.match(button.title || button.getAttribute('title') || '', /隠す|非表示|消す/);
    } finally {
      document.body.classList.add('ui-bi');
    }
  });
  test('word labels count example records, keeping different readings and senses of one spelling', () => {
    start();
    const old = wall.data.getCompoundPartners;
    const entry = (char, reading, meaning) =>
      Object.freeze({ char, word: '文化祭', reading, meaning });
    const partners = Object.freeze([
      entry('化', 'a', 'sense 1'),
      entry('祭', 'a', 'sense 1'),
      entry('化', 'a', 'sense 2'),
      entry('祭', 'b', 'sense 1'),
    ]);
    try {
      wall.data.getCompoundPartners = () => partners;
      wall.showDetail('文');
      assert.match(lens('words').textContent, /Words\s*\(3\)/);
      lens('words').click();
      assert.match(el('elev-bar').textContent, /Words\s*\(3\)/);
      el('elev-bar').querySelector('[data-ev="down"]').click();
      document.body.classList.remove('ui-bi');
      wall.showDetail('文');
      assert.match(lens('words').textContent, /熟語\s*[（(]3[）)]/);
      assert.equal(partners.length, 4);
    } finally {
      document.body.classList.add('ui-bi');
      wall.data.getCompoundPartners = old;
    }
  });
}
