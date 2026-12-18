// Real poster functions, bundled SKIP references, synthetic controls. No global store or fetch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createLearningLevel, gradesFor, levelPicker, STOPS } from '../prototypes/corridor/modules/learning-level.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const read = (file) =>
  readFileSync(new URL('../prototypes/corridor/' + file, import.meta.url), 'utf8');
const app = read('poster/poster-app.mjs');
const dataSrc = read('poster/poster-data.mjs');
function section(text, from, to) {
  const a = text.indexOf('  function ' + from + '('),
    b = text.indexOf('  function ' + to + '(', a + 1);
  assert.ok(a >= 0 && b > a, from);
  return text.slice(a, b);
}
const closeAt = app.indexOf('  function close(');
const closeEnd = app.indexOf('\n  }', closeAt);
assert.ok(closeAt >= 0 && closeEnd > closeAt);
const logic = new vm.Script(
  [
    section(app, 'activePool', 'toggleFullscreen'),
    levelPicker.toString(),
    section(app, 'buildScopeMenu', 'buildOrderMenu'),
    section(app, 'buildFilterMenu', 'syncCompatFilter'),
    section(app, 'syncCompatFilter', 'addFilter'),
    section(app, 'setFilter', 'renderRemixKey'),
    section(app, 'focusedLayout', 'showDetail'),
    section(app, 'open', 'close'),
    app.slice(closeAt, closeEnd + 4),
    '({renderPoster,buildScopeMenu,buildFilterMenu,open,activePool})',
  ].join('\n'),
);
const { matchesSingleFilter, matchesFilters } = vm.runInNewContext(
  section(dataSrc, 'matchesSingleFilter', 'suggestQueries') + '\n({matchesSingleFilter,matchesFilters})',
);
const wall = JSON.parse(read('sky/star7/wall.json')).wall;
const codes = new Map(
  JSON.parse(read('data/share_alike/skip.json')).entries.map((row) => [row.literal, row]),
);
const kkld = JSON.parse(read('data/share_alike/kkld.json')).entries;
const byNumber = new Map(Object.entries(kkld).map(([char, row]) => [row.ed2013, char]));
const tiers = new Map([...wall.chars].map((c, i) => [c, wall.tiers[i]]));
const loaded = [...new Set([...tiers.keys(), ...Object.keys(kkld)])].map((char) => {
  const record = codes.get(char);
  return {
    char,
    inWall: tiers.has(char),
    kk: wall.levels[tiers.get(char) - 1] || '',
    isJoyo: tiers.get(char) <= 10,
    inKkld: !!kkld[char],
    kkld: kkld[char]?.ed2013,
    skipCanonical: record?.canonical ?? [],
    skipAlts: record?.alternatives?.map((a) => a.code || a) ?? [],
  };
});
const noop = () => {};
const plain = (text) =>
  String(text)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
class Box {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.dataset = {};
    this.style = {};
    this.children = [];
    this.events = {};
    this.className = '';
    this.textContent = '';
    this.html = '';
    const tokens = new Set();
    this.classList = {
      contains: (s) => tokens.has(s),
      add: (s) => tokens.add(s),
      remove: (s) => tokens.delete(s),
      toggle: (s, b) => (b ? tokens.add(s) : tokens.delete(s)),
    };
  }
  append(...kids) {
    this.children.push(...kids);
  }
  appendChild(kid) {
    this.append(kid);
    return kid;
  }
  addEventListener(type, fn) {
    this.events[type] = fn;
  }
  setAttribute(k, v) {
    this[k] = String(v);
  }
  removeAttribute(k) {
    delete this[k];
  }
  focus() {
    this.focused = true;
  }
  get firstElementChild() {
    return this.children[0];
  }
  get innerHTML() {
    return this.html;
  }
  set innerHTML(value) {
    this.children = [];
    this.html = value;
    for (const name of ['kp-pop-scroll', 'kp-pop-body']) {
      if (value.includes('class="' + name + '"')) {
        const c = new Box();
        c.className = name;
        this.append(c);
      }
    }
    for (const match of value.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const key = match[1].match(/data-sk-sc="([^"]+)"/)?.[1];
      if (!key) continue;
      const b = new Box('button');
      b.dataset.skSc = key;
      b.textContent = plain(match[2]);
      b.attrs = match[1];
      this.append(b);
    }
  }
  all() {
    return [this, ...this.children.filter((c) => c instanceof Box).flatMap((c) => c.all())];
  }
  querySelectorAll(q) {
    return this.all().filter((n) =>
      q === '[data-sk-sc]'
        ? !!n.dataset.skSc
        : q === '[data-sk-sc="kkld"]'
          ? n.dataset.skSc === 'kkld'
          : q === '.kp-pop-body'
            ? n.className === 'kp-pop-body'
            : false,
    );
  }
  querySelector(q) {
    return this.querySelectorAll(q)[0] ?? new Box();
  }
}
function fixture({
  scope = 'joyo',
  items = loaded,
  full = true,
  english = true,
  width = 390,
  code = '1-5-5',
  alts = true,
  filters = [],
  learningLevel = createLearningLevel(),
} = {}) {
  const [pat = '', s1 = '', s2 = ''] = code.split('-');
  const state = {
    filters,
    filterMode: 'isolate',
    corpusScope: scope,
    includeBeyondJoyo: scope !== 'joyo',
    skipDraft: { pat, s1, s2 },
    filterTab: 'skip',
    skipIncludeAlts: alts,
  };
  const boxes = new Map();
  const el = (id) => {
    if (!boxes.has(id)) boxes.set(id, new Box());
    return boxes.get(id);
  };
  const body = new Box();
  if (english) body.classList.add('ui-bi');
  const page = { body, createElement: (t) => new Box(t), documentElement: new Box() };
  const poster = {};
  const data = {
    items,
    hasFullKanken: full,
    byChar: new Map(items.map(it => [it.char, it])),
    matchesSingleFilter,
    matchesFilters,
    syncSrs: noop,
    groupItems: list => {
      poster.chars = list.map(it => it.char);
      return [];
    },
    joyoCount: items.filter((x) => x.isJoyo).length,
    kkldCount: items.filter((x) => x.inKkld).length,
    kankenTotalCount: items.filter((x) => x.inKkld || x.inWall).length || items.length,
    totalCount: items.length,
    enrichCorpora: (fn) => {
      poster.ready = fn;
    },
  };
  const canvasEngine = {
    setPaused: noop,
    resize: noop,
    setLayout: (v) => {
      poster.title = v.titleJa;
    },
  };
  const api = logic.runInNewContext({
    STOPS,
    learningLevel,
    gradesFor,
    games: { isOpen: () => false, close: noop },
    bench: { reset: noop },
    strokeBox: { destroy: noop },
    practice: { close: noop },
    acBox: new Box(),
    stopEntryReturnWatch: noop,
    closeAllPops: noop,
    clearAcHits: noop,
    radicalVisit: null,
    onWallExit: null,
    document: page,
    window: { innerWidth: width, __SKY__: { setPaused: value => { poster.skyPaused = value; } } },
    root: new Box(),
    state,
    data,
    el,
    canvasEngine,
    syncPaperDom: noop,
    renderScaleBar: noop,
    renderRibbon: noop,
    renderMasteryJourney: noop,
    SKIP_SHAPES: [],
    ORDER_MODES: [{ label: 'grade' }],
    COLOR_MODES: [{ label: 'color' }],
  });
  const scopeMenu = el('pop-scope'),
    filter = el('pop-filter');
  const labels = () => filter.querySelectorAll('[data-sk-sc]');
  const offer = () => filter.all().find((n) => n.dataset.skMore === 'kkld');
  return { ...api, scopeMenu, filter, el, labels, offer, state, poster, data, page };
}
const fmt = (n) => n.toLocaleString('en-US');
const scoped = (header, name) => header.labels().find((label) => label.dataset.skSc === name);
function checkMenus(x, counts) {
  x.buildFilterMenu();
  x.buildScopeMenu();
  assert.equal(x.labels().length, 3);
  assert.deepEqual(
    x.labels().map((b) => b.textContent.match(/[\d,]+/)?.[0]),
    counts.map(fmt),
  );
  const options = x.scopeMenu.firstElementChild.children;
  assert.deepEqual(
    options.map((b) => plain(b.innerHTML).match(/[\d,]+$/)?.[0]),
    counts.map(fmt),
  );
}
test('bundled KKLD numbering, cross references and disclosures distinguish gaps from different classifications', () => {
  assert.equal(byNumber.size, 2904);
  assert.equal(3002 - byNumber.size, 98);
  assert.equal(byNumber.get(2017), '葛');
  assert.equal(byNumber.get(3001), '爾');
  assert.equal(byNumber.get(3002), '畿');
  assert.deepEqual(codes.get('葛').canonical, ['2-3-8']);
  assert.deepEqual(
    codes.get('葛').alternatives.map((a) => a.code || a),
    ['2-4-9'],
  );
  const absent = [];
  for (let i = 1060; i <= 1080; i++) {
    if (!byNumber.has(i)) absent.push(i);
    else assert.ok(codes.get(byNumber.get(i)).canonical.includes('1-5-5'));
  }
  assert.deepEqual(absent, [1068, 1069, 1070, 1071]);
  assert.equal(byNumber.has(2025), false);
  for (const id of [2024, 2026]) assert.ok(codes.get(byNumber.get(id)).canonical.includes('2-3-9'));
  for (const symbol of [
    '2,904',
    '3,002',
    '98',
    '1068',
    '1071',
    '1-5-5',
    '2025',
    '2-3-9',
    '2017',
    '葛',
    '2-3-8',
    '2-4-9',
    '3001',
    '爾',
    '3002',
    '畿',
  ]) {
    assert.ok(
      app
        .slice(app.indexOf("state.filterTab === 'kkld'"), app.indexOf('const jumpRow'))
        .includes(symbol),
      symbol,
    );
  }
});

const firstItems = Array.from({ length: 2576 }, (_, i) => ({
  char: String(i),
  isJoyo: i < 2133,
  inWall: false,
  inKkld: false,
}));
const sample = (char, isJoyo, inKkld, inWall = true, skipCanonical = ['1-5-5'], skipAlts = []) => ({
  char,
  isJoyo,
  inKkld,
  inWall,
  skipCanonical,
  skipAlts,
});
test('neutral unloaded scope control and real counts including a zero KKLD', () => {
  const initial = app.match(/<button[^>]+data-el="btn-ext"[^>]*>[^<]*<\/button>/)?.[0];
  assert.ok(initial);
  assert.doesNotMatch(initial, /[0-9],[0-9]{3}/);
  checkMenus(fixture({ items: firstItems, full: false }), [2133, 0, 2576]);
});
test('partial availability never borrows totals from absent parts of the index', () => {
  checkMenus(
    fixture({
      items: [
        sample('A', true, false),
        sample('B', false, false),
        sample('C', false, false, false),
      ],
    }),
    [1, 0, 2],
  );
  checkMenus(
    fixture({
      items: [
        sample('A', true, false, false),
        sample('B', false, true, false),
        sample('C', false, false, false),
      ],
      full: false,
    }),
    [1, 1, 3],
  );
  checkMenus(fixture({ items: [], full: false }), [0, 0, 0]);
});
test('the full menu preserves the Kanken and KKLD-only breakdown and the mapped coverage', () => {
  const x = fixture();
  checkMenus(x, [2136, 2904, 5617]);
  const captions = x.scopeMenu.firstElementChild.children.map((n) => plain(n.innerHTML)).join(' ');
  for (const number of ['5,477', '140', '2,904', '3,002', '98'])
    assert.ok(captions.includes(number), number);
});
for (const width of [320, 390, 1480, 1728]) {
  test('the button and poster title use the effective loaded pool at ' + width + 'px', () => {
    for (const english of [false, true]) {
      for (const [scope, total] of [
        ['all', 5617],
        ['kkld', 2904],
        ['joyo', 2136],
      ]) {
        const x = fixture({ scope, width, english });
        x.renderPoster();
        const button = x.el('btn-ext');
        assert.ok(button.textContent.includes(fmt(total)), button.textContent);
        assert.ok(button.title?.includes(fmt(total)), button.title);
        if (scope !== 'joyo') assert.ok(x.poster.title.includes(fmt(total)), x.poster.title);
      }
    }
  });
}
test('a filter widening the active pool remains authoritative', () => {
  for (const [filter, total] of [
    [{ type: 'kkldRange', value: 'all' }, 2904],
    [{ type: 'grade', value: 'ext' }, 5617],
    [{ type: 'kanken', value: '1級' }, 5617],
  ]) {
    const x = fixture({ filters: [filter] });
    x.renderPoster();
    x.buildFilterMenu();
    assert.ok(x.el('btn-ext').textContent.includes(fmt(total)));
    assert.equal(x.offer(), undefined);
  }
});

test('fresh poster visits use the same grade pairs as the sky on every stop', () => {
  const control = createLearningLevel();
  const x = fixture({ learningLevel: control });
  const cases = [
    ['N5', 1, 240], ['N4', 3, 402], ['N3', 5, 384], ['N2', 7, 597], ['N1', 9, 513],
  ];
  for (const [code, first, size] of cases) {
    control.choose(code);
    x.state.filterMode = 'highlight';
    x.open();
    const target = [...tiers.keys()].filter(c => [first, first + 1].includes(tiers.get(c)));
    assert.equal(x.poster.chars.length, size);
    assert.deepEqual(x.poster.chars, target);
    assert.equal(x.state.filters.length, 1);
    assert.equal(x.state.filters[0].value, code);
    assert.ok(x.poster.title.includes(code));
    assert.ok(x.el('count').textContent.includes(fmt(size)));
    x.poster.ready();
    assert.deepEqual(x.poster.chars, target);
  }
  control.choose('all');
  x.open();
  assert.equal(x.state.filters.length, 0);
  assert.equal(x.poster.chars.length, 2136);
  x.buildScopeMenu();
  const select = x.scopeMenu.all().find(b => b.tagName === 'SELECT');
  assert.equal(select.value, 'all');
  select.value = 'N4';
  select.events.change();
  assert.equal(control.value, 'N4');
  assert.equal(x.poster.chars.length, 402);
  assert.equal(x.el('btn-ext').focused, true);
});

test('failed first layout returns the sky and preserves the original error for retry', () => {
  const control = createLearningLevel();
  control.choose('N2');
  const x = fixture({ learningLevel: control });
  const fail = new Error('first layout failed');
  const group = x.data.groupItems;
  x.data.groupItems = () => { throw fail; };
  assert.throws(() => x.open(), e => e === fail);
  assert.equal(x.state.open, false);
  assert.equal(x.poster.skyPaused, false);
  assert.equal(x.page.documentElement['data-poster-open'], undefined);
  x.data.groupItems = group;
  x.open();
  assert.equal(x.state.open, true);
  assert.equal(x.poster.skyPaused, true);
  assert.equal(x.poster.chars.length, 597);
  assert.equal(control.value, 'N2');
});

test('local poster filters intersect a level once, and a deliberate drill wins', () => {
  const control = createLearningLevel();
  control.choose('N2');
  const single = { type: 'kanken', value: '4級', label: '4級' };
  const x = fixture({ learningLevel: control, filters: [single] });
  control.preview('N5');
  x.open();
  assert.equal(x.state.filters[0], single);
  assert.equal(x.state.filters[1].value, 'N2');
  assert.equal(x.activePool().length, 597);
  assert.equal(x.poster.chars.length, 313);
  x.state.filterMode = 'highlight';
  x.renderPoster();
  assert.equal(x.poster.chars.length, 597);
  x.state.filterMode = 'isolate';
  x.open({ filter: { type: 'kanken', value: '10級', label: '10級' } });
  assert.equal(x.poster.chars.length, 80);
  assert.equal(control.value, 'N2');
});
for (const [code, alts, extra, total] of [
  ['1-5-5', true, 5, 17],
  ['2-3-9', true, 10, 26],
  ['2-3-9', false, 10, 22],
]) {
  test(
    'KKLD expands ' + code + ' with cross references ' + alts + ' preserving draft and focus',
    () => {
      for (const english of [true, false]) {
        const x = fixture({ code, alts, english });
        x.buildFilterMenu();
        const b = x.offer();
        assert.equal(b?.tagName, 'BUTTON');
        assert.equal(b.type, 'button');
        assert.ok(b.textContent.includes(String(extra)));
        assert.match(b.textContent, english ? /Kodansha/i : /講談社/);
        const d = JSON.stringify(x.state.skipDraft);
        let stopped = false;
        b.events.click({
          stopPropagation() {
            stopped = true;
          },
          preventDefault: noop,
        });
        assert.ok(stopped);
        assert.equal(x.state.corpusScope, 'kkld');
        assert.equal(x.state.skipIncludeAlts, alts);
        assert.equal(JSON.stringify(x.state.skipDraft), d);
        assert.deepEqual(x.state.filters, []);
        const tab = scoped(x, 'kkld');
        assert.ok(tab.focused);
        assert.ok(tab.attrs.includes('aria-pressed="true"') || tab['aria-pressed'] === 'true');
        assert.equal(x.offer(), undefined);
        const result = x.filter.all().find((n) => n.className === 'kp-skip-preview');
        assert.equal(result.innerHTML.match(/data-sk-jump=/g)?.length, total);
      }
    },
  );
}
test('additional count is a set difference, including optional cross references only when enabled', () => {
  const items = [
    sample('A', true, false),
    sample('B', true, true),
    sample('C', false, true),
    sample('D', false, true, false, ['2-3-9'], ['1-5-5']),
  ];
  for (const alts of [true, false]) {
    const x = fixture({ items, alts });
    x.buildFilterMenu();
    assert.ok(x.offer()?.textContent.includes(alts ? '2' : '1'));
  }
});
test('no expansion for a partial code, missing matches or an already expanded scope', () => {
  for (const config of [
    { code: '1-5' },
    { code: '1' },
    { scope: 'all' },
    { scope: 'kkld' },
    { items: [] },
    { items: [sample('A', true, true)] },
  ]) {
    const x = fixture(config);
    x.buildFilterMenu();
    assert.equal(x.offer(), undefined);
  }
});
test('enrichment refreshes a mounted SKIP menu or scope popup without reopening closed panels', () => {
  const x = fixture({ items: firstItems, full: false });
  x.scopeMenu.classList.add('is-hidden');
  x.buildFilterMenu();
  x.open();
  assert.equal(x.offer(), undefined);
  Object.assign(x.data, {
    items: loaded,
    hasFullKanken: true,
    kkldCount: 2904,
    kankenTotalCount: 5617,
    joyoCount: 2136,
    totalCount: loaded.length,
  });
  x.poster.ready();
  assert.ok(x.offer());
  assert.ok(x.scopeMenu.classList.contains('is-hidden'));
  assert.equal(x.scopeMenu.children.length, 0);
  const y = fixture({ items: firstItems, full: false });
  y.filter.classList.add('is-hidden');
  y.buildScopeMenu();
  y.open();
  Object.assign(y.data, {
    items: loaded,
    hasFullKanken: true,
    kkldCount: 2904,
    kankenTotalCount: 5617,
    joyoCount: 2136,
    totalCount: loaded.length,
  });
  y.poster.ready();
  assert.ok(y.scopeMenu.firstElementChild.children.at(-1).innerHTML.includes('5,617'));
  assert.equal(y.filter.children.length, 0);
});
