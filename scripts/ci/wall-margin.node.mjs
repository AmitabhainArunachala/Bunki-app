import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (file) =>
  readFileSync(new URL('../../prototypes/corridor/poster/' + file, import.meta.url), 'utf8');
const app = read('poster-app.mjs');
const css = read('poster.css');
const start = app.indexOf('function wallWorkbench(');
const end = app.indexOf('function ensureCss()', start);
assert.ok(start >= 0 && end > start);
const make = runInNewContext(app.slice(start, end) + '\nwallWorkbench;');

function fixture() {
  const listeners = {};
  const ownerDocument = {
    body: {},
    activeElement: null,
    querySelectorAll() {
      return [];
    },
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };
  const events = {};
  const bar = {
    ownerDocument,
    attrs: {},
    closest() {
      return null;
    },
    addEventListener(type, fn) {
      events[type] = fn;
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    style: {
      setProperty(k, v) {
        this[k] = v;
      },
    },
    contains(target) {
      return !!target?.inside;
    },
    getClientRects() {
      return [{}];
    },
    getBoundingClientRect() {
      return { top: 520 };
    },
  };
  function node(parent = null) {
    const active = new Set();
    return {
      parentElement: parent,
      inside: true,
      attrs: {},
      dataset: {},
      textContent: '',
      firstElementChild: {},
      lastElementChild: {},
      classList: {
        toggle(k, on) {
          if (on) active.add(k);
          else active.delete(k);
        },
        contains: (k) => active.has(k),
      },
      getClientRects() {
        return this.hidden ? [] : [{}];
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      getAttribute(k) {
        return this.attrs[k] ?? null;
      },
      hasAttribute(k) {
        return this.attrs[k] != null;
      },
      closest(s) {
        return s === 'button' ? this : parent;
      },
      focus() {
        ownerDocument.activeElement = this;
        listeners.focusin({ target: this });
        events.focusin({ target: this });
      },
      scrollIntoView() {
        this.scrolled = true;
      },
    };
  }
  function group() {
    const parent = { contains: (t) => t?.parentElement === parent };
    const opener = node(parent);
    parent.querySelector = () => opener;
    opener.setAttribute('aria-expanded', 'false');
    const list = [];
    opener.nextElementSibling = {
      querySelector: (s) =>
        s === 'button' ? list[0] : list.find((b) => b.attrs['aria-pressed'] === 'true'),
      querySelectorAll: () => list,
      setAttribute(k, v) {
        this[k] = v;
      },
    };
    return {
      opener,
      add() {
        const b = node(parent);
        list.push(b);
        return b;
      },
    };
  }
  const v = group(),
    t = group(),
    view = v.opener,
    tools = t.opener;
  const views = [0, 1, 2, 3].map((i) => {
    const b = v.add();
    b.setAttribute('data-alt', i);
    b.setAttribute('aria-pressed', i === 0);
    b.dataset.alt = String(i);
    return b;
  });
  const marks = t.add(),
    sound = t.add();
  const stocks = ['washi', 'ivory', 'indigo', 'sumi'].map((id, i) => ({
    id,
    label: id,
    ja: ['和紙', '生成', '藍図', '墨夜'][i],
  }));
  const papers = stocks.map((s) => {
    const b = t.add();
    b.setAttribute('data-paper-id', s.id);
    b.dataset.paperId = s.id;
    return b;
  });
  const others = {
    '.kp-magnification': node(),
    '.kp-paper-pills': node(),
    '[data-zoom="fit"]': node(),
    '[data-zoom="out"]': node(),
    '[data-zoom="in"]': node(),
    '[data-el="btn-marks"]': marks,
    '[data-el="btn-sound"]': sound,
    '.kp-distance .kp-open': view,
    '.kp-materials .kp-open': tools,
  };
  bar.querySelector = (s) => others[s];
  bar.querySelectorAll = (s) => (s === '[data-alt]' ? views : papers);
  const api = make(bar, stocks);
  api.sync(true, stocks[0], false, false);
  const click = (target) => {
    listeners.pointerdown({ target });
    target.focus();
    events.click({ target });
  };
  const key = (key, options = {}) => {
    const e = {
      key,
      target: ownerDocument.activeElement,
      ...options,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this.stopped = true;
      },
    };
    events.keydown(e);
    return e;
  };
  const outside = (target) => listeners.pointerdown({ target });
  return {
    api,
    bar,
    view,
    tools,
    views,
    marks,
    sound,
    papers,
    stocks,
    others,
    click,
    key,
    outside,
    tap: (b) => events.click({ target: b }),
    focus: () => ownerDocument.activeElement,
  };
}

test('the current camera and chosen paper alone mark their buttons in both languages', () => {
  const { api, bar, view, views, marks, sound, stocks, papers, others } = fixture();
  for (const english of [false, true])
    for (const i of [3, 1, 0, 2]) {
      api.camera(i);
      api.sync(english, stocks[(i + 1) % 4], i === 1, i === 2);
      assert.equal(bar.lang, english ? 'en' : 'ja');
      assert.equal(others['[data-zoom="fit"]'].textContent, english ? 'Fit' : '標準');
      assert.equal(
        views[i].textContent,
        (english ? ['Wall', 'Gloss', 'Cards', 'Microscope'] : ['一覧', '意味', 'カード', '細部'])[
          i
        ],
      );
      assert.ok(view.attrs['aria-label'].endsWith(views[i].textContent));
      assert.equal(views.filter((b) => b.attrs['aria-pressed'] === 'true').length, 1);
      assert.equal(views[i].attrs['aria-pressed'], 'true');
      assert.equal(papers.filter((b) => b.attrs['aria-pressed'] === 'true').length, 1);
      assert.equal(papers[(i + 1) % 4].attrs['aria-pressed'], 'true');
      assert.equal(marks.attrs['aria-pressed'], String(i === 1));
      assert.equal(sound.attrs['aria-pressed'], String(i === 2));
    }
});

test('the open group alone owns Escape and arrows. A deliberate selection returns focus', () => {
  const { api, bar, view, tools, views, marks, sound, papers, click, key, focus } = fixture();
  api.camera(2);
  click(view);
  assert.equal(focus(), views[2]);
  assert.equal(bar.style['--kp-room'], '512px');
  assert.ok(key('ArrowRight').stopped);
  assert.equal(focus(), views[3]);
  assert.ok(key('ArrowRight').defaultPrevented);
  assert.equal(focus(), views[0]);
  assert.ok(!key('Escape', { isComposing: true }).stopped);
  assert.equal(view.attrs['aria-expanded'], 'true');
  click(tools);
  assert.equal(view.attrs['aria-expanded'], 'false');
  assert.equal(focus(), marks);
  click(sound);
  assert.equal(tools.attrs['aria-expanded'], 'true');
  assert.ok(key('Escape').stopped);
  assert.equal(focus(), tools);
  assert.ok(!key('Escape').stopped, 'next Escape remains with the Wall');
  click(tools);
  click(papers[2]);
  assert.equal(tools.attrs['aria-expanded'], 'false');
  assert.equal(focus(), tools);
  click(view);
  click(views[1]);
  assert.equal(focus(), view);
  click(view);
  assert.ok(!key('f').stopped, 'retain Wall shortcuts');
  assert.equal(view.attrs['aria-expanded'], 'false');
});

test('resize recovers only hidden focus. No stale group survives a lift, an outside action or return', () => {
  const { api, view, views, tools, papers, click, outside, focus } = fixture();
  click(view);
  view.hidden = true;
  api.reflow();
  assert.equal(view.attrs['aria-expanded'], 'false');
  assert.equal(focus(), views[0]);
  view.hidden = false;
  views[0].hidden = true;
  api.reflow();
  assert.equal(focus(), view);
  click(tools);
  outside({});
  assert.equal(tools.attrs['aria-expanded'], 'false');
  const last = focus();
  last.hidden = true;
  api.reflow();
  assert.equal(focus(), last, 'outside action is not a request for focus');
  click(tools);
  papers[3].focus();
  api.reset();
  assert.equal(tools.attrs['aria-expanded'], 'false');
});

test('a short tray clears the active ear. Tapping the opener again restores focus even without pointer focus', () => {
  const { bar, tools, marks, click, tap, focus, api } = fixture();
  bar.getBoundingClientRect = () => ({ top: 211 });
  const voice = { width: 44, height: 44, top: 12, bottom: 56 };
  const hidden = { width: 0, height: 0, top: 0, bottom: 300 };
  bar.ownerDocument.querySelectorAll = (selector) => {
    assert.ok(selector.includes('#ginga-symbol + .ear-spot'));
    return [voice, hidden].map((box) => ({ getBoundingClientRect: () => box }));
  };
  click(tools);
  assert.equal(bar.style['--kp-room'], '147px');
  assert.equal(focus(), marks);
  tap(tools);
  assert.equal(focus(), tools);
  assert.equal(tools.attrs['aria-expanded'], 'false');
  bar.closest = (selector) => (selector === '[data-fullscreen="1"]' ? {} : null);
  click(tools);
  api.reflow();
  assert.equal(bar.style['--kp-room'], '203px');
});

test('one native action per choice, separated from canvas touches and the inspector', () => {
  const wall = app.slice(
    app.indexOf('root.innerHTML ='),
    app.indexOf('document.body.append(root)'),
  );
  const margin = wall.slice(wall.indexOf('data-el="workbench"'));
  assert.ok(wall.indexOf('data-el="workbench"') > wall.lastIndexOf('</aside>'));
  for (const key of ['fit', 'out', 'in'])
    assert.equal(wall.split('data-zoom="' + key + '"').length, 2);
  for (const key of [0, 1, 2, 3]) assert.equal(wall.split('data-alt="' + key + '"').length, 2);
  for (const key of ['toggle-sound', 'toggle-marks'])
    assert.equal(margin.split('data-act="' + key + '"').length, 2);
  for (const key of ['kp-optics', 'kp-print-tools']) {
    assert.ok(margin.includes('aria-controls="' + key + '"'));
    assert.ok(margin.includes('id="' + key + '" role="group"'));
  }
  assert.match(css, /\.kp-workbench button\s*\{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  assert.match(css, /\.kp-workbench\[lang='ja'\] button \{ font-size: max\(18px,/);
  assert.match(css, /\[data-elevated='1'\] \.kp-workbench \{ display: none/);
  assert.match(css, /\.kp-workbench button:focus-visible/);
  assert.ok(css.includes('@media (forced-colors: active)'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.doesNotMatch(
    app.slice(start, end),
    /localStorage|sessionStorage|setSoundEnabled|ensureAudio|enrollKanji|setTimeout|requestAnimationFrame/,
  );
});
